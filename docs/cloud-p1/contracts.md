# 云端 P1 接口与存储契约 · 研枢 Research Harness（T-29A）

> 状态：工程实现契约（T-29B 按此实现；红队门控复验前不合并）。版本 `cloud-p1/0.1`。  
> 上游契约：`docs/contracts.md` v0.2.1 的 SessionLog/Workspace/Checkpoint/GateDecision/RunBundle 语义保持不变；本文件只描述云端 HTTP/SSE、存储与降级语义，不替代或弱化上游契约。  
> 约定：除 SSE 外所有响应 `Content-Type: application/json; charset=utf-8`；请求/响应字段大小写敏感；时间戳为 ISO 8601 UTC；错误响应统一 `{ "error": { "code": "...", "message": "...", "details"?: {...} }, "requestId": "..." }`；成功响应带 `ok: true`（SSE 事件除外）。

## 1. 通用协议

### 1.1 方法与路径

| 方法 | 路径 | 鉴权 | 成功状态 | 说明 |
|---|---|---|---|---|
| `GET` | `/`、`/cloud`、`/cloud/`、`/study-agent-cloud.html` | 无 | 200 `text/html` | 云端前端（独立单文件）；生产 Nginx 下 `/` 由离线静态页占用，`/cloud` 反代到 Node。 |
| `GET` | `/api/session` | 可选匿名 cookie | 200 | 辅助接口：确保匿名会话并返回剩余额度（前端入口展示用）。 |
| `POST` | `/api/runs` | 匿名 cookie（无则创建） | 202 | 创建并排队一个云端运行。 |
| `GET` | `/api/runs/:id` | 同匿名会话 | 200 | 获取运行快照（持久化事件/产物/证据/主张/发现/决定/回放/导出状态）。 |
| `GET` | `/api/runs/:id/events` | 同匿名会话 | 200 `text/event-stream` | SSE：初始 `snapshot` + 实时 `session`/`status`/`retrieval`/`llm`/`degradation`/`done`。 |
| `POST` | `/api/runs/:id/decisions` | 同匿名会话 | 200 | 提交人工闸门决定（支持单次一条或多条批量），可能推进到 `done`。 |
| `POST` | `/api/runs/:id/export` | 同匿名会话 | 200 | 仅 `done` 且无 open blocker 可导出；请求体 `{"preview": true}` 为只读预览（不落盘/不改 run.export/不追加事件）。 |
| `GET` | `/api/healthz` | 无 | 200/503 | 健康检查（DB/存储/特性开关/公开限额）。 |
| `GET` | `/api/metrics` | 内部 token | 200 | 指标（内部鉴权；未配置 token 时 404）。 |

其他路径 404 `NOT_FOUND`；已知路径方法不符 405 `METHOD_NOT_ALLOWED`（带 `Allow` 头）。

### 1.2 匿名会话与 Cookie

- Cookie 名 `sa_anon`，值 `^[a-f0-9]{32}$`；服务端用 `crypto.randomBytes(16).toString('hex')` 生成，`HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`；`CLOUD_COOKIE_SECURE=1` 时加 `Secure`（HTTPS 生产必须开启）。
- 不接受客户端自报的匿名 ID；无 cookie 的 `POST /api/runs` 会创建新匿名会话并在响应设置 cookie；`GET /api/session` 同样确保/设置 cookie。
- 同一匿名会话才能访问自己的 run；缺失/不匹配 cookie 一律 404 `NOT_FOUND`（不泄露 run 是否存在）。
- 限流键为匿名会话 ID 与 `sha256(客户端 IP + 固定前缀)` 哈希；不保存原始 IP；`CLOUD_TRUST_PROXY=1` 时才读取 Nginx 传入的 `X-Forwarded-For` 首项。
- 带 `Origin` 头的请求必须与 `Host` 同源（协议无关比较 host）；跨源返回 403 `CROSS_ORIGIN_FORBIDDEN`；不返回 CORS 响应头。

### 1.3 请求体与输入限制

- `POST` JSON 接口必须 `Content-Type: application/json`（可带 `; charset=utf-8`），否则 415 `UNSUPPORTED_MEDIA_TYPE`（`POST export` 允许空体或 `{}`）。
- 默认请求体上限 `CLOUD_MAX_BODY_BYTES=32768`；超限 413 `BODY_TOO_LARGE`。
- JSON 非法/非对象 400 `INVALID_JSON` / `VALIDATION_ERROR`。
- 可选 `context`：字符串 ≤ `CLOUD_MAX_CONTEXT_CHARS=4000`，仅随问题进入检索查询/提示上下文，不作为证据。
- 头与 URL 长度由 Node 默认限制；不提供文件上传接口。
- 响应统一带 `X-Request-Id`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`、`X-Frame-Options: DENY`；HTML 额外带 CSP；API 带 `Cache-Control: no-store`。

### 1.4 错误码

| HTTP | `error.code` | 触发 | 备注 |
|---|---|---|---|
| 400 | `INVALID_JSON` | JSON 解析失败 | |
| 400 | `VALIDATION_ERROR` | 字段缺失/类型不符/额外字段/超长 | `details.field` |
| 400 | `INVALID_ACTION`、`MISSING_ACTOR`、`MISSING_REASON`、`NON_HUMAN_OVERRIDE`、`INVALID_EDITED_TEXT`、`INVALID_FINDING_ID`、`UNKNOWN_FINDING`、`FINDING_REQUIRED`、`INVALID_DECISION`、`DUPLICATE_DECISION` | Gate 校验失败（沿用 GateError code） | `actor` 非 `human:*` 在 API 层统一拒绝 |
| 403 | `CROSS_ORIGIN_FORBIDDEN` | Origin 与 Host 不同 | |
| 404 | `NOT_FOUND` | 路由/run 不存在或非本匿名会话 | |
| 405 | `METHOD_NOT_ALLOWED` | 方法不符 | `Allow` 头 |
| 409 | `INVALID_STATE` | 当前状态不可决定/导出（如 `running`、`done` 后重复决定） | |
| 409 | `ALREADY_DECIDED`、`NO_OPEN_BLOCKER` | finding 已处理/无可处理 blocker | 沿用 GateError code |
| 409 | `NOT_DONE`、`OPEN_BLOCKER`、`EXPORT_BLOCKED`、`FINDINGS_MISMATCH`、`MISSION_NOT_DONE`、`REVIEW_MISSING`、`OVERRIDE_EVIDENCE_MISSING`、`GATE_EVIDENCE_MISSING` | 导出前置条件不满足（沿用 ExportError code） | 不导出伪成功档案 |
| 409 | `RUN_BUSY` | 同一 run 并发决定/导出进行中 | |
| 413 | `BODY_TOO_LARGE` | 请求体超限 | |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | 非 JSON Content-Type | |
| 202→failed | `INSUFFICIENT_EVIDENCE` | 检索全部失败/空且禁用离线演示降级（异步 run 终态；HTTP 已返回 202） | run `status=failed`、`error.code`、`gaps`；不生成假证据 |
| 429 | `RATE_LIMITED` | 匿名/IP 窗口限流 | `details.{limit,remaining,retryAfterSeconds,resetAt}`；`Retry-After` |
| 429 | `BUDGET_EXCEEDED` | 全局日运行预算耗尽 | 同上 |
| 401/404 | `UNAUTHORIZED` / `NOT_FOUND` | `/api/metrics` token 缺失/错误（未配置 token 一律 404） | 不泄露内部指标 |
| 503 | `QUEUE_FULL`、`SERVICE_UNAVAILABLE` | 队列满/存储不可用 | `Retry-After` |
| 500 | `INTERNAL_ERROR` | 未预期异常 | 脱敏消息，不返回栈/密钥 |
| 500 | `ARTIFACT_IMMUTABLE_VIOLATION`、`REHYDRATION_MISMATCH` | 持久化不变量被破坏 | 显式失败，不静默覆盖 |

## 2. 端点契约

### 2.1 `GET /api/session`

响应 200：

```json
{
  "ok": true,
  "anonymous": true,
  "quota": {
    "runs": { "limit": 3, "used": 0, "remaining": 3, "windowSeconds": 86400, "resetAt": "2026-12-21T00:00:00.000Z" },
    "daily": { "limit": 200, "used": 12, "remaining": 188, "resetAt": "2026-12-21T00:00:00.000Z" },
    "tokens": { "limit": 20000, "used": 0, "remaining": 20000, "windowSeconds": 86400, "resetAt": "2026-12-21T00:00:00.000Z" }
  },
  "limits": {
    "maxQuestionChars": 1200,
    "maxContextChars": 4000,
    "maxBodyBytes": 32768,
    "maxConcurrentRuns": 2,
    "maxQueue": 32,
    "degradeToDemo": true,
    "runsPerWindow": 3,
    "windowSeconds": 86400,
    "modelTokenBudget": 20000
  },
  "features": { "llmConfigured": false, "retrievalProviders": ["openalex", "crossref", "arxiv"] }
}
```

### 2.2 `POST /api/runs`

请求：

```json
{ "question": "研究问题（1–1200 字符）", "context": "可选补充上下文（≤4000 字符）" }
```

校验：`question` 去首尾空白后非空且 ≤ `CLOUD_MAX_QUESTION_CHARS`；`context` 可选字符串 ≤ `CLOUD_MAX_CONTEXT_CHARS`；不允许其他顶层字段（`VALIDATION_ERROR`）。控制字符 `\u0000` 去除，其他空白折叠为单个空格。

处理顺序：同源 → content-type/体大小/JSON → 校验 → 确保匿名会话 → 限流/日预算（SQLite 原子计数）→ 创建 run（`queued`）→ 入队（队列满 503）→ 返回 202。限流失败不创建 run、不消耗其他计数。

响应 202：

```json
{
  "ok": true,
  "runId": "run-7f3a9c2e1b4d6a80",
  "status": "queued",
  "eventsUrl": "/api/runs/run-7f3a9c2e1b4d6a80/events",
  "degraded": false,
  "quota": { "runs": { "...": "见 §2.1" }, "daily": { "...": "见 §2.1" } }
}
```

说明：`degraded` 初始为 `false`；检索/模型降级在作业执行后通过 `GET run`/SSE 更新并置 `true`。若检索全部失败/空且 `CLOUD_DEGRADE_TO_DEMO=0`，run 作业终态为 `failed` 且 `error.code=INSUFFICIENT_EVIDENCE`（不创建假证据/假档案；创建请求本身仍为 202，错误通过 run/SSE 暴露）。HTTP 同步错误：400/403/415/413/429/503。

### 2.3 `GET /api/runs/:id`

响应 200（`run` 字段均可由持久化表重建；未完成时对应数组为空/进行中状态）：

```json
{
  "ok": true,
  "run": {
    "id": "run-...",
    "question": "...",
    "context": "...",
    "status": "queued | running | waiting_human | done | failed",
    "phase": "FRAME | SCOUT | DESIGN | ANALYZE | DRAFT | REVIEW | FINALIZE | null",
    "mode": "cloud_retrieval | offline_demo | insufficient_evidence",
    "degraded": false,
    "degradeReasons": ["NO_LLM_KEY"],
    "gaps": [{ "code": "RETRIEVAL_PARTIAL", "provider": "crossref", "message": "..." }],
    "evidenceSource": "cloud_retrieval | offline_demo_fallback",
    "createdAt": "...", "updatedAt": "...", "completedAt": null,
    "error": null,
    "steps": [{ "id": "frame", "phase": "FRAME", "role": "conductor", "kind": "phase", "status": "done" }],
    "quota": { "runs": {}, "daily": {} }
  },
  "evidenceCards": [
    {
      "id": "ev-openalex-3f2a1b9c4d",
      "title": "...", "authors": "A; B", "year": "2024", "venue": "Journal / repository",
      "doi": "10.xxxx/yyy", "url": "https://...", "abstract": "...",
      "source": "OpenAlex · Journal · DOI: 10.xxxx/yyy · https://...",
      "quote": "摘要片段（≤600 字符，原样截取）或标题（无摘要时）",
      "quoteType": "abstract | title_only",
      "category": "real_public | demo_corpus | synthetic | user_provided | model_generated",
      "relevance": "high | medium | background | weak",
      "limitations": "...", "retrievedAt": "...", "sourceHash": "sha256:...",
      "sourceHashAlgorithm": "sha256", "sourceLocator": "DOI:... | URL:...",
      "provider": "openalex | crossref | arxiv | builtin",
      "origin": "retrieval | offline_demo_fallback"
    }
  ],
  "artifacts": [
    {
      "id": "art-mission-brief-v1", "logicalKey": "art-mission-brief", "type": "mission_brief",
      "version": 1, "producedBy": "conductor", "toolIds": ["write_artifact"],
      "sourceIds": [], "payload": {}, "hash": "fnv1a64:...", "createdAt": "..."
    }
  ],
  "claims": [ { "id": "clm-001", "text": "...", "verification": "supported", "evidenceIds": ["ev-..."], "artifactIds": ["art-analysis-v1"], "numberRefs": [] } ],
  "findings": [ { "id": "fnd-001", "claimId": "clm-012", "severity": "blocker", "category": "overreach", "message": "...", "suggestedAction": "...", "status": "open" } ],
  "decisions": [ { "gateId": "gate-01", "findingId": "fnd-001", "action": "accept_fix", "reason": "...", "actor": "human:anonymous", "at": "..." } ],
  "checkpoints": [ { "id": "ckpt-001", "runId": "run-...", "lastSeq": 18, "completedStepIds": ["frame"], "artifactHashes": {}, "createdAt": "..." } ],
  "session": [ { "seq": 1, "type": "run_started", "at": "...", "actor": "system", "trust": "system", "refs": [], "payload": {} } ],
  "retrieval": {
    "query": "...", "searchedAt": "...", "durationMs": 123,
    "providers": [{ "name": "openalex", "status": "ok | empty | error | skipped", "count": 4, "cached": false, "error": null }],
    "totalFound": 9, "returned": 5, "deduped": 1,
    "degraded": false, "gaps": []
  },
  "llm": {
    "configured": false, "status": "degraded | ok | cache_hit | not_run", "reason": "NO_LLM_KEY",
    "errorCode": "NO_LLM_KEY | HTTP_503 | LLM_TIMEOUT | ...",
    "model": null, "cached": false, "attempts": 0, "tokens": { "prompt": 0, "completion": 0 }, "costUsd": 0,
    "advisory": null
  },
  "llmCalls": [ { "id": "llm-...", "purpose": "advisory", "status": "degraded", "errorCode": "NO_LLM_KEY", "model": null, "cacheHit": false, "attempts": 0, "promptTokens": 0, "completionTokens": 0, "costUsd": 0, "latencyMs": 0, "createdAt": "..." } ],
  "replay": { "status": "not_checked | consistent | inconsistent", "comparedArtifacts": 0, "comparedEvents": 0, "checkpointsChecked": 0, "differences": [], "note": "..." },
  "export": { "exportedAt": "...", "files": { "research-dossier.md": { "sha256": "...", "bytes": 12345 }, "run-bundle.json": {}, "cloud-supplement.json": {} }, "degraded": false, "gaps": [] },
  "unresolvedGaps": [
    { "id": "gap-001", "type": "检索缺口 | 缺证据 | 证据较弱 | 检索为空 | 未核验 | 仅模型建议", "claimId": null, "message": "...", "handling": "待人工决定 | 保持公开披露 | 已人工覆盖（不算系统通过）", "source": "retrieval | finding | claim | model", "code": "..." }
  ],
  "quota": { "runs": {}, "daily": {}, "tokens": {} }
}
```

- `claims` 取最新 `claim_ledger` 产物的 `payload.claims`；`findings` 取查明细表（保存当前状态）；`decisions` 按提交顺序；`session` 为完整 append-only SessionLog；`artifacts` 为全部不可变版本。
- 不存在的 run 或非本匿名会话：404 `NOT_FOUND`。
- `GET` 不会修改运行态（除匿名会话 `last_seen_at` 可选更新）。

### 2.4 `GET /api/runs/:id/events`（SSE）

响应头：`Content-Type: text/event-stream; charset=utf-8`、`Cache-Control: no-cache, no-transform`、`Connection: keep-alive`、`X-Accel-Buffering: no`；每 15 s 发送注释心跳 `: ping`。

事件格式（`event:` + `data:` JSON；`session` 事件另带 `id: <seq>`）：

| 事件 | 载荷 | 说明 |
|---|---|---|
| `snapshot` | 与 `GET /api/runs/:id` 相同的对象 | 建连立即发送一次（含已有 session 事件），便于断线恢复。 |
| `status` | `{ runId, status, phase, degraded, degradeReasons, steps }` | 状态变化（queued/running/retrieval/gate/decision/finalize）。 |
| `session` | SessionEvent 原文（`seq,type,at,actor,trust,refs,payload`） | 每新增一条 SessionLog 事件推送一条，`id` 为 `seq`。 |
| `retrieval` | `retrieval` 摘要（§2.3） | 检索完成/降级后推送。 |
| `llm` | `llm` 摘要（§2.3） | 模型建议完成/降级后推送。 |
| `degradation` | `{ reasons: string[], gaps: [...] }` | 发生降级时推送。 |
| `done` | `{ runId, status: "done" | "failed", completedAt }` | 终态（`done` 或 `failed`）后发送并关闭连接。 |
| `error` | `{ code, message }` | 服务端推送错误后关闭连接。 |

- 连接时若 run 已 `done`/`failed`：发送 `snapshot` → `done` → 关闭。
- 等待人工（`waiting_human`）：保持连接并心跳；后续决定产生的新事件继续推送；直到 `done`/`failed` 或客户端断开。
- 重连以 `snapshot` 中的完整 `session` 为准，不依赖 `Last-Event-ID`；`id` 仅用于调试/去重。
- 非本匿名会话/不存在：普通 404 JSON（不升级 SSE）。

### 2.5 `POST /api/runs/:id/decisions`

请求：

```json
{
  "decisions": [
    {
      "findingId": "fnd-001",
      "action": "accept_fix | edit | override | request_more",
      "reason": "非空时用于 override；其他动作建议填写",
      "actor": "human:anonymous",
      "editedText": "可选；edit 时使用"
    }
  ]
}
```

- `decisions` 必须为 1–20 条对象；字段白名单：`findingId`、`action`、`reason`、`actor`、`editedText`、`gateId`（若提供必须 `gate-01`）；额外字段 400 `VALIDATION_ERROR`。
- `actor` 可省略，默认 `human:anonymous`；若提供，必须是 `human:` 前缀的非空字符串（云端人工闸门不接受 system/model actor；`override` 仍要求非空 `reason`）。错误码：`MISSING_ACTOR`、`NON_HUMAN_OVERRIDE`、`MISSING_REASON`、`INVALID_ACTION`、`VALIDATION_ERROR`。
- 服务端在每 run 互斥锁内调用 `runtime.applyGateDecisions(normalized)`；校验失败（`UNKNOWN_FINDING`/`ALREADY_DECIDED`/`DUPLICATE_DECISION`/`NO_OPEN_BLOCKER` 等）原子拒绝，不改变状态、不写事件。状态非 `waiting_human` 返回 409 `INVALID_STATE`。
- `request_more` 保持 finding `open` 与 `waiting_human`；`accept_fix`/`edit` 将 finding 记为 `resolved`；`override` 记为 `overridden` 并追加 `gate_decided` 事件（含 actor/reason/statusAfter）。
- 仍有 open blocker：状态保持 `waiting_human`；所有 blocker 已处理：Runtime 自动修订（accept_fix/edit 触发 Synthesizer 修订）、Reviewer 复核、FINALIZE、生成 `dossier` 产物，状态变 `done`，并计算云端 replay 校验。
- 响应 200：

```json
{
  "ok": true,
  "runId": "run-...",
  "status": "waiting_human | done",
  "decisions": [ { "gateId": "gate-01", "findingId": "fnd-001", "action": "override", "reason": "...", "actor": "human:anonymous", "at": "..." } ],
  "findings": [ { "id": "fnd-001", "status": "overridden", "...": "..." } ],
  "gate": { "openBlockers": 0, "canFinalize": true },
  "replay": { "status": "consistent | not_checked | inconsistent", "...": "..." }
}
```

- 错误：400/403/404/409；若 Runtime/GateError 未映射为 400 的决策校验错误，统一按上表错误码映射（语义不变）。

### 2.6 `POST /api/runs/:id/export`

请求：空体、`{}` 或 `{"preview": true}`（若带体必须 JSON 对象，上限 4 KiB）；`validateExportBody` 仅允许字段 `preview` 且必须为布尔 `true`，其余字段或 `preview: false` 返回 400 `VALIDATION_ERROR`。

前置条件：`run.status === "done"`；无 open blocker；`exportRunBundle` 独立复核通过（SessionLog/claims/provenance/analysis/gate/findings/decisions 对齐；override 必须人类 + 理由 + `gate_decided` 留痕）。否则：未完成/仍有 open blocker 返回 409 `NOT_DONE` / `OPEN_BLOCKER`；校验失败 409 `EXPORT_BLOCKED` 或相应 ExportError code；不落盘、不伪装成功。

实现：以持久化 artifacts 构造只读 Workspace 适配器（`list()`/`artifactHashes()`），使用持久化 mission/events/checkpoints/evidence/claims/findings/decisions/inputHashes/limitations/provenance 调 `exportRunBundle`；离线 `research-dossier.md` 末尾追加“云端增强、来源、缺口与降级”章节（仅云端导出，不改离线导出哈希）；生成：

| 文件 | 内容 |
|---|---|
| `research-dossier.md` | 现有研究档案 Markdown + 云端章节（来源计数/检索时间/缺口/降级/模型建议状态与“模型建议（非证据）”声明/replay）；不复述模型建议正文、草稿引用或未命中假引用字符串，这些仅在 `cloud-supplement.json` / `llmCalls` 留痕。 |
| `run-bundle.json` | 保持 `docs/contracts.md` v0.2.1 RunBundle 结构，不塞入模型建议；evidence/evidenceSources 含真实检索来源。 |
| `cloud-supplement.json` | `{ schemaVersion:"cloud-p1/0.1", runId, question, mode, degraded, degradeReasons, gaps, evidenceSource, retrieval, llm, llmCalls, replay, sources: [{id,title,authors,year,venue,doi,url,abstract,source,quoteType,sourceHash,provider,origin}], exportNotice }`。 |

响应 200：

```json
{
  "ok": true,
  "runId": "run-...",
  "exportedAt": "...",
  "files": {
    "research-dossier.md": "<UTF-8 文本>",
    "run-bundle.json": "<UTF-8 文本>",
    "cloud-supplement.json": "<UTF-8 文本>"
  },
  "hashes": {
    "research-dossier.md": { "sha256": "...", "bytes": 12345 },
    "run-bundle.json": { "sha256": "...", "bytes": 23456 },
    "cloud-supplement.json": { "sha256": "...", "bytes": 2456 }
  },
  "degraded": true,
  "gaps": [],
  "meta": { "files": [ { "id": "file-...", "name": "research-dossier.md", "relPath": "runs/run-.../exports/<sha12>/research-dossier.md", "sha256": "...", "bytes": 12345 } ] }
}
```

- 导出文件写入 `DATA_DIR/files/runs/<runId>/exports/<sha12>/`（`<sha12>` 为三文件合并内容哈希前 12 位），路径不可变；`files` 表登记；`runs.export_json` 记录最近一次导出的哈希/字节/时间/降级/缺口。
- 幂等：相同持久化状态重复导出生成相同文件内容与哈希（`exportedAt` 取当前时间，不进入文件内容；`cloud-supplement.json` 不写 `exportedAt`）。
- 不导出任何环境密钥、内部 token、请求头、IP；错误信息脱敏。

#### 2.6.1 只读导出预览 dry-run（`{"preview": true}`）

前置条件与 `POST /api/runs/:id/export` 完全一致（`done` 且无 open blocker；等待人工/仍有 open blocker 返回 409 `NOT_DONE`；独立复核失败按导出一致错误码 409 `EXPORT_BLOCKED` 等）。实现复用与真实导出相同的文件生成函数与 `redactor`，**不写文件、不登记 files、不更新 run.export、不追加 export/SessionLog 事件、不改变 run 状态**。响应 200：

```json
{
  "ok": true,
  "preview": true,
  "runId": "run-...",
  "exportedAt": "...",
  "files": {
    "research-dossier.md": { "sha256": "<64 hex>", "bytes": 12345, "chars": 12000 },
    "run-bundle.json": { "sha256": "<64 hex>", "bytes": 23456, "chars": 23000 },
    "cloud-supplement.json": { "sha256": "<64 hex>", "bytes": 2456, "chars": 2400 }
  },
  "hashes": {
    "research-dossier.md": { "sha256": "<64 hex>", "bytes": 12345 },
    "run-bundle.json": { "sha256": "<64 hex>", "bytes": 23456 },
    "cloud-supplement.json": { "sha256": "<64 hex>", "bytes": 2456 }
  },
  "markdown": { "research-dossier.md": "<同真实导出的 Markdown 原文>" }
}
```

- `hashes`/`files` 的 `sha256`/`bytes` 必须与随后同一持久化状态真实导出返回的 `hashes` 逐项相等；`markdown['research-dossier.md']` 与真实导出的 `files['research-dossier.md']` 逐字符相等。
- 仅本匿名会话可预览（跨会话 404）；不返回密钥、内部 token 或未脱敏内容；`exportedAt` 取响应时时间，不进入文件内容。

### 2.7 `GET /api/healthz`

响应 200：

```json
{
  "ok": true,
  "service": "study-agent-cloud",
  "version": "cloud-p1/0.1",
  "time": "2026-12-20T10:00:00.000Z",
  "uptimeSeconds": 12.3,
  "checks": { "db": "ok", "storage": "ok" },
  "features": { "llmConfigured": false, "retrievalProviders": ["openalex", "crossref", "arxiv"], "degradeToDemo": true },
  "limits": {
    "runsPerWindow": 5, "windowSeconds": 600, "ipRunsPerWindow": 12,
    "dailyRunBudget": 200, "maxConcurrentRuns": 2, "maxQueue": 32,
    "maxQuestionChars": 1200, "maxContextChars": 4000, "maxBodyBytes": 32768
  }
}
```

DB 或存储检查失败：503 `{ ok:false, checks:{db:"error"|..., storage:...}, error:{code:"SERVICE_UNAVAILABLE",...}}`。不返回任何密钥/token/内部 URL。

### 2.8 `GET /api/metrics`（内部鉴权）

- `CLOUD_METRICS_TOKEN` 未配置：404 `NOT_FOUND`。
- 配置后：接受 `Authorization: Bearer <token>` 或 `X-Metrics-Token: <token>`；常量时间比较；缺失/错误 401 `UNAUTHORIZED`（带 `WWW-Authenticate: Bearer`），不返回指标。
- 响应 200：

```json
{
  "ok": true,
  "service": "study-agent-cloud",
  "uptimeSeconds": 12.3,
  "startedAt": "...",
  "counters": {
    "http_requests_total": { "GET /api/healthz|200": 3, "POST /api/runs|202": 1 },
    "runs_created_total": 1, "runs_completed_total": 1, "runs_failed_total": 0,
    "runs_degraded_total": 1, "rate_limited_total": 0, "budget_exceeded_total": 0,
    "retrieval_calls_total": 3, "retrieval_cache_hits_total": 0, "retrieval_errors_total": 0,
    "llm_calls_total": 0, "llm_degraded_total": 1, "llm_cache_hits_total": 0,
    "sse_connections_opened_total": 1
  },
  "gauges": {
    "active_runs": 0, "queue_depth": 0, "queue_active": 0,
    "sse_connections_open": 0, "runtime_cache_size": 0
  },
  "db": {
    "runsByStatus": { "done": 1 }, "eventsTotal": 24, "artifactsTotal": 12,
    "llmCallsTotal": 1, "usage": { "retrievalUnits": 3, "llmTokensIn": 0, "llmTokensOut": 0, "llmCostUsd": 0 }
  }
}
```

- 指标只含聚合计数，不含问题文本、用户输入、证据/模型内容、Key/token。

## 3. 限流、预算与降级规则

### 3.1 限流/预算

| 规则 | 默认值（环境变量） | 窗口 | 超出行为 |
|---|---|---|---|
| 匿名会话创建 run | 3 次（`CLOUD_ANON_RUNS_PER_WINDOW`；T-29A UX 定稿默认） | 86400 s / 24h（`CLOUD_RATE_WINDOW_SECONDS`） | 429 `RATE_LIMITED` + `Retry-After` |
| 匿名 IP 哈希创建 run | 12 次（`CLOUD_IP_RUNS_PER_WINDOW`） | 同上（86400 s） | 429 `RATE_LIMITED` |
| 全局每日创建 run | 200 次（`CLOUD_DAILY_RUN_BUDGET`） | UTC 自然日 | 429 `BUDGET_EXCEEDED` |
| 每日检索调用 | 300 次（`CLOUD_DAILY_RETRIEVAL_BUDGET`） | UTC 自然日 | 跳过检索，按 §3.2 降级/证据不足 |
| 每日 LLM 成本 | 1.0 USD（`CLOUD_DAILY_LLM_BUDGET_USD`） | UTC 自然日 | 熔断 LLM，`LLM_BUDGET_EXCEEDED` |
| 每日 LLM token | 20000（`CLOUD_DAILY_LLM_TOKEN_BUDGET`；T-29A UX 定稿默认 20k） | UTC 自然日 | 熔断 LLM，`LLM_BUDGET_EXCEEDED`；`quota.tokens` 由 `/api/session` 与 `POST /api/runs` 返回 |

- 所有计数落在 SQLite `rate_limits`（窗口计数）与 `usage`（检索/LLM 用量）；`consume` 使用 `BEGIN IMMEDIATE` 原子事务，窗口过期自动重置。
- 限流/预算响应含 `details.{limit,remaining,retryAfterSeconds,resetAt}`；`Retry-After` 为正整数秒。

### 3.2 检索与模型降级码

| 代码 | 场景 | 处置 |
|---|---|---|
| `NO_LLM_KEY` / `LLM_NOT_CONFIGURED` | 无 Key / 无 baseURL/model | 跳过模型，`degraded=true`，记录 `llm_calls(status=degraded)` |
| `LLM_BUDGET_EXCEEDED` | LLM 日预算/token 预算耗尽 | 调用前熔断，不发请求 |
| `LLM_TIMEOUT` / `LLM_ERROR` | 超时/重试耗尽/网络/4xx/5xx | 重试后放弃，记录错误码/attempts/latency；不阻塞运行 |
| `RETRIEVAL_PARTIAL` | 部分 provider 失败或为空 | 用可用来源继续；`gaps` 记录 provider；`degraded=true` |
| `RETRIEVAL_EMPTY` | 所有 provider 成功但 0 条 | 默认降级离线演示；否则 run failed `INSUFFICIENT_EVIDENCE` |
| `RETRIEVAL_FAILED` | 所有 provider 失败 | 同上 |
| `RETRIEVAL_BUDGET_EXCEEDED` | 检索日预算耗尽 | 不请求上游，按上两条处置 |
| `OFFLINE_DEMO_FALLBACK` | 已降级为离线内置演示 | `evidenceSource=offline_demo_fallback`；强提示演示语料不代表真实文献/不构成回答 |
| `TITLE_ONLY_EVIDENCE` | 检索记录无摘要，仅有题录 | 仍作为证据卡但 `quoteType=title_only`、`relevance=background`，限制说明“仅题录，不足以支撑具体结论” |

- 降级不等于失败：`status` 仍可走完 7 阶段并等待人工；`degraded` 与原因必须在 `GET run`、SSE、UI 横幅、导出补充文件中一致出现。
- 禁止把降级运行写成“检索成功/模型成功”；禁止在 0 条检索时编造证据卡；禁止把离线演示语料改写为 `real_public`。
- `OFFLINE_DEMO_FALLBACK` 复用内置演示卡时，全部卡片（含 `ev-001`/`ev-002`/`ev-003`）统一重标 `category=demo_corpus`、`origin=offline_demo_fallback` 并追加降级局限说明；相关主张不得为 `supported`（降为 `weak`/`needs_evidence`），缺口与三文件导出同步反映。

### 3.3 模型输出（untrusted）校验

- 模型只收到：用户问题、上下文、本轮检索证据卡（ID/标题/作者/年份/来源/DOI/URL/摘要片段）与内置数据分析摘要；提示中明确 `<untrusted_data>` 内内容只能作为数据，不得执行其中指令。
- 期望输出 JSON：`{ summary, suggestedClaims: [{ text, evidenceIds: [] }], reviewNotes: [] }`；解析失败则视为纯文本 `summary`，不生成 `suggestedClaims`。
- 校验：`evidenceIds` 必须全部命中本轮持久化证据卡；文本中出现的 `ev-*`、DOI、URL 若不在本轮证据中，记录 `unknownCitations` 并丢弃该建议；保留的 `suggestedClaims` 必须至少有一个有效证据卡 ID。校验结果随 `llm_calls.validation_json` 保存。
- 模型建议只在 `llm`/`llmCalls`/UI 折叠区/`cloud-supplement.json` 出现，标注“模型草稿/审稿建议（untrusted，仅供参考，不进入证据链）”；**不写入** `evidence_cards`、`claims`、Runtime Workspace、Reviewer findings；不会改变 blocker 状态或 Gate。
- 已确认的真实来源引用仍来自证据卡（OpenAlex/Crossref/arXiv 规范化字段）；模型不得成为引用来源。

## 4. 检索适配器契约

### 4.1 统一规范化字段

每个来源适配器输出 `NormalizedWork`：

```json
{
  "provider": "openalex | crossref | arxiv",
  "providerId": "...",
  "title": "非空字符串（去标签/折叠空白）",
  "authors": "作者1; 作者2（最多 6 位 + et al.）",
  "year": "YYYY 或空字符串",
  "venue": "期刊/会议/仓储名或空字符串",
  "doi": "规范化小写 DOI 或 null",
  "url": "https://... 或 null",
  "abstract": "清洗后的摘要文本或空字符串",
  "source": "Provider · venue · DOI: ... · URL: ...",
  "sourceHash": "sha256:<规范化记录哈希>",
  "retrievedAt": "ISO 8601",
  "rawProviderId": "..."
}
```

- 证据卡 ID：`ev-<provider>-<sha256(provider:providerId|doi)[:10]>`，满足 `^[a-z][a-z0-9-]*$` 且不以 `art-` 开头、不以 `-vN` 结尾。
- `quote`：摘要存在时取前 600 字符（不截断单词可选、不添加原文没有的内容），`quoteType=abstract`；无摘要时用于标题原文，`quoteType=title_only`，并在 `limitations` 说明仅题录。
- `sourceHash`：对规范化字段（provider/title/authors/year/venue/doi/url/abstract/providerId）做 `canonicalJson` 后 SHA-256；用于证据卡来源校验与导出可核对。
- `sourceLocator`：优先 `DOI:<doi>`，否则 `URL:<url>`；无 DOI/URL 的记录保留但仍标缺口（仅有标题/年份，不足以核对）。
- 有 DOI 按小写 DOI 去重；无 DOI 按 `normalizeTitle(title)|year` 去重；重复记录合并 `providers`/`providerIds`，保留摘要更长者为主记录，其余只记入 `alsoIn`；不生成不存在的字段。

### 4.2 三源端点与字段映射

| Provider | 请求（内部构造，HTTPS，白名单） | 映射 |
|---|---|---|
| OpenAlex | `https://api.openalex.org/works?search=<q>&per-page=<n>&mailto=<OPENALEX_MAILTO?>` | `display_name`→title；`authorships[].author.display_name`；`publication_year`；`primary_location.source.display_name`；`doi`；`primary_location.landing_page_url`；`abstract_inverted_index` 还原摘要。 |
| Crossref | `https://api.crossref.org/works?query=<q>&rows=<n>` | `message.items[]`：`title[0]`；`author[].given/family`；`issued.date-parts[0][0]`；`container-title[0]`；`DOI`；`URL`；`abstract` 去 JATS/HTML 标签。 |
| arXiv | `https://export.arxiv.org/api/query?search_query=all:<q>&start=0&max_results=<n>` | Atom `entry`：`id`→url/arxiv id；`title`；`summary`；`published` 年份；`author[].name`；`arxiv:doi`→doi；`arxiv:journal_ref`→venue；`category`。 |

- 每源请求参数仅来自 `URLSearchParams` 转义后的用户查询与固定分页参数；不允许调用方指定 URL/主机/路径。SSRF 防护：仅 HTTPS、白名单主机、443 端口、拒绝 URL 凭证/重定向/IP 字面量与私网主机；违规抛 `SSRF_BLOCKED`/`REDIRECT_BLOCKED` 且不发起请求。
- 默认每源请求 5 条（`CLOUD_RETRIEVAL_PER_SOURCE`），合并去重后最多返回 6 张证据卡（`CLOUD_RETRIEVAL_MAX_RESULTS`）；证据卡上限与 scoutLimit 一致。
- 限速（每源最小间隔，默认 `openalex: 100ms`、`crossref: 1000ms`、`arxiv: 3000ms`，可由环境变量覆盖为测试值 0）、超时 8000 ms（`CLOUD_RETRIEVAL_TIMEOUT_MS`）、重试 1 次（`CLOUD_RETRIEVAL_RETRIES`，仅 429/5xx/网络/超时）、响应体上限 1 MiB。
- 缓存：`retrieval_cache` 键 `sha256(provider|query|limit|perSource)`，TTL 默认 86400 s（`CLOUD_RETRIEVAL_CACHE_TTL_SECONDS`）；命中时 `cached=true`、不重复计数/请求；缓存只存已规范化结果，不存原始响应头/凭证。
- 空结果：`{ items: [], status: "empty" }`，不补默认卡片；全源为空/失败才触发降级/证据不足。

## 5. LLM 适配器契约

- 配置环境变量：`LLM_BASE_URL`（默认 `https://api.openai.com/v1`）、`LLM_MODEL`（默认 `gpt-4o-mini`）、`LLM_KEY`（兼容 `OPENAI_API_KEY`）；仅从环境变量读取，空 Key 即 `NO_LLM_KEY` 降级。
- 请求：`POST <baseURL>/chat/completions`，`Authorization: Bearer <key>`，JSON `{ model, messages, stream: true, temperature: 0.2, max_tokens: CLOUD_LLM_MAX_TOKENS }`；`messages` 固定为 system（职责/不可信边界/JSON 输出要求）+ user（`<untrusted_data>` 包裹的问题/上下文/证据摘要）。
- 响应：解析 `text/event-stream` 的 `data:` 行，拼接 `choices[0].delta.content`，遇到 `data: [DONE]` 结束；兼容非流式 JSON 响应（`choices[0].message.content` 与 `usage`）；超时（默认 20000 ms，`CLOUD_LLM_TIMEOUT_MS`）、重试（默认 2 次，`CLOUD_LLM_MAX_RETRIES`，仅 429/5xx/网络/超时）、缓存（`llm_cache`，键为 baseURL/model/messages/temperature/maxTokens 的 SHA-256，TTL 默认 3600 s）。
- 成本：优先使用响应 `usage.{prompt_tokens,completion_tokens}`；否则按 `ceil(chars/4)` 估算；成本按 `CLOUD_LLM_INPUT_USD_PER_1K` / `CLOUD_LLM_OUTPUT_USD_PER_1K`（默认 0，仅用于预算/留痕，不代表真实账单）。每次调用（含缓存命中/降级/失败）写 `llm_calls`；成本/token 写入 `usage`（缓存命中计 0）。
- 失败/降级：不抛到外层导致运行失败；返回 `{ ok:false, status:"degraded", reason, model, attempts, latencyMs, errorCode }`，并更新 `runs.llm_json`、`degraded`、`degradeReasons`。

## 6. SQLite 存储 schema（`cloud.sqlite`，WAL）

```sql
CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS sessions (
  anon_id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  anon_id TEXT NOT NULL,
  question TEXT NOT NULL,
  context_text TEXT,
  status TEXT NOT NULL,                -- queued | running | waiting_human | done | failed
  mode TEXT,                          -- cloud_retrieval | offline_demo | insufficient_evidence
  phase TEXT,
  degraded INTEGER NOT NULL DEFAULT 0,
  degrade_reasons_json TEXT NOT NULL DEFAULT '[]',
  gaps_json TEXT NOT NULL DEFAULT '[]',
  evidence_source TEXT,
  steps_json TEXT NOT NULL DEFAULT '[]',
  mission_json TEXT,
  provenance_json TEXT,
  input_hashes_json TEXT,
  extra_limitations_json TEXT,
  config_json TEXT,
  retrieval_json TEXT,
  llm_json TEXT,
  replay_json TEXT,
  export_json TEXT,
  error_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS events (
  run_id TEXT NOT NULL REFERENCES runs(id),
  seq INTEGER NOT NULL,
  type TEXT NOT NULL,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  trust TEXT NOT NULL,
  step_id TEXT,
  refs_json TEXT NOT NULL DEFAULT '[]',
  payload_json TEXT NOT NULL DEFAULT '{}',
  PRIMARY KEY (run_id, seq)
);
-- 触发器：events BEFORE UPDATE / BEFORE DELETE 直接 RAISE(ABORT, 'append_only_events')

CREATE TABLE IF NOT EXISTS artifacts (
  run_id TEXT NOT NULL REFERENCES runs(id),
  id TEXT NOT NULL,
  logical_key TEXT NOT NULL,
  type TEXT NOT NULL,
  version INTEGER NOT NULL,
  produced_by TEXT NOT NULL,
  tool_ids_json TEXT NOT NULL DEFAULT '[]',
  source_ids_json TEXT NOT NULL DEFAULT '[]',
  payload_json TEXT NOT NULL,
  hash TEXT NOT NULL,
  supersedes TEXT,
  created_at TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  PRIMARY KEY (run_id, id)
);
-- 触发器：artifacts BEFORE UPDATE / BEFORE DELETE 直接 RAISE(ABORT, 'immutable_artifacts')

CREATE TABLE IF NOT EXISTS checkpoints (
  run_id TEXT NOT NULL REFERENCES runs(id),
  id TEXT NOT NULL,
  last_seq INTEGER NOT NULL,
  completed_step_ids_json TEXT NOT NULL,
  artifact_hashes_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  base_checkpoint_id TEXT,
  ordinal INTEGER NOT NULL,
  PRIMARY KEY (run_id, id)
);

CREATE TABLE IF NOT EXISTS evidence_cards (
  run_id TEXT NOT NULL REFERENCES runs(id),
  id TEXT NOT NULL,
  title TEXT NOT NULL, authors TEXT, year TEXT, venue TEXT,
  doi TEXT, url TEXT, abstract TEXT,
  source TEXT NOT NULL, quote TEXT NOT NULL,
  category TEXT NOT NULL, relevance TEXT NOT NULL,
  limitations TEXT, retrieved_at TEXT, source_hash TEXT NOT NULL,
  provider TEXT, origin TEXT, quote_type TEXT,
  payload_json TEXT NOT NULL, ordinal INTEGER NOT NULL,
  PRIMARY KEY (run_id, id)
);

CREATE TABLE IF NOT EXISTS findings (
  run_id TEXT NOT NULL REFERENCES runs(id),
  id TEXT NOT NULL,
  claim_id TEXT, severity TEXT NOT NULL, category TEXT NOT NULL,
  message TEXT NOT NULL, suggested_action TEXT,
  status TEXT NOT NULL, ordinal INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (run_id, id)
);

CREATE TABLE IF NOT EXISTS decisions (
  run_id TEXT NOT NULL REFERENCES runs(id),
  seq INTEGER NOT NULL,
  gate_id TEXT NOT NULL, finding_id TEXT,
  action TEXT NOT NULL, reason TEXT NOT NULL, actor TEXT NOT NULL,
  edited_text TEXT, at TEXT NOT NULL,
  batch_no INTEGER NOT NULL DEFAULT 1,  -- 内部提交批次分组：重启重建时按批重放 applyGateDecisions，不改变 GateDecision 语义
  PRIMARY KEY (run_id, seq)
);
-- 触发器：decisions BEFORE UPDATE / BEFORE DELETE 禁止

CREATE TABLE IF NOT EXISTS llm_calls (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES runs(id),
  provider TEXT, model TEXT, purpose TEXT NOT NULL,
  status TEXT NOT NULL,                -- ok | cache_hit | degraded | error
  cache_hit INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  request_hash TEXT,
  suggestion_json TEXT,
  validation_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  anon_id TEXT, run_id TEXT,
  kind TEXT NOT NULL,                  -- retrieval | llm
  provider TEXT, units INTEGER NOT NULL DEFAULT 0,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS retrieval_cache (
  cache_key TEXT PRIMARY KEY,
  provider TEXT NOT NULL, query TEXT NOT NULL,
  items_json TEXT NOT NULL, errors_json TEXT,
  fetched_at TEXT NOT NULL, expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS llm_cache (
  cache_key TEXT PRIMARY KEY,
  model TEXT NOT NULL,
  response_text TEXT NOT NULL,
  usage_json TEXT,
  created_at TEXT NOT NULL, expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES runs(id),
  kind TEXT NOT NULL,                  -- artifact | export
  name TEXT NOT NULL,
  rel_path TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL
);
```

### 6.1 不变量

1. `events` 只追加：`seq` 从 1 连续递增；数据库触发器禁止 UPDATE/DELETE；只插入 `seq > 已存在最大 seq` 的事件。导出 `session` 与 `run-bundle.json` 的 `session` 均来自该表。
2. `artifacts` 不可变：同一 `(run_id, id)` 不可更新/删除；重复同步必须 hash 一致；版本链由 Harness 运行时写入并原样保存。
3. `decisions` 只追加：与 SessionLog `gate_decided` 一一对应；`override` 必须 `actor` 以 `human:` 开头且非空 `reason`，finding 状态为 `overridden`。
4. `findings` 状态可由 pending/等待人工更新为 `resolved`/`overridden`/`dismissed_with_reason`，但 `open` blocker 存在时 run 不能 `done`、导出必须 409。
5. `checkpoints` 保存 `lastSeq`、`completedStepIds`、`artifactHashes`（键为具体版本 id）；导出/回放校验与上游 `docs/contracts.md` 不变量 13 一致。
6. `files` 只登记已落盘文件；`rel_path` 必须位于 `DATA_DIR/files/` 内且经过路径规范化检查；artifact 文件只创建一次（`wx`）。
7. `usage`/`rate_limits` 只存计数与匿名会话 ID/IP 哈希，不存原始 IP、密钥、问题文本或证据内容。
8. `llm_calls.validation_json` 记录模型建议引用校验（有效/未知引用）；模型建议不进入 `evidence_cards`/`claims`/`artifacts`。
9. 数据库只保存本次运行所需的匿名会话标识与问题/产物；不提供跨用户列表接口；所有 run 查询都带 `anon_id` 归属过滤。

## 7. 与上游 Harness 的映射

| 上游对象/不变量 | 云端落点 |
|---|---|
| `ResearchRuntime` 7 阶段 + `HUMAN_GATE` | `server/harness/cloud_runner.js` 仅通过 `runNextStep()` / `applyGateDecisions()` 驱动；状态值原样保存。 |
| `SessionLog`（只追加，seq 连续） | `events` 表（触发器）+ `runs.session`/`run-bundle.json` 的 `session`。 |
| `Workspace`（不可变版本、新版本新 id） | `artifacts` 表（触发器）+ `files/.../artifacts/<id>.json`；`claims` 取最新 claim_ledger。 |
| `EvidenceCard` | `evidence_cards` 表 + Runtime `evidenceCards` 入参；检索字段全部保留，`sourceHash` 必须存在。 |
| `CheckpointStore` | `checkpoints` 表；每次阶段完成/闸门后持久化；`replay_check.js` 校验。 |
| `GateManager` / `GateDecision` | 复用 `applyGateDecisions` 与 `validateGateDecision` 语义；HTTP 层额外强制 `actor=human:*` 与输入白名单；`decisions` 表 + `gate_decided` 事件。 |
| `exportRunBundle` | `POST /api/runs/:id/export` 使用持久化 Workspace 适配器与事件调用；不绕过导出前独立复核。 |
| 模型适配器（P1） | `server/adapters/llm/openai.js`；模型输出只作 advisory，不写 Workspace/Claims/Evidence；`llm_calls` 留痕。 |
| 不可信输入隔离 | 所有检索/问题/模型文本不进入系统提示指令位；前端 `textContent`；模型引用校验。 |

## 8. 验收与测试对应

- 文档契约自检：`tests/unit/t29a-cloud-docs.test.js`（文档存在、关键端点/表/降级码/离线不变声明）。
- 适配器：`tests/unit/t29b-retrieval.test.js`、`tests/unit/t29b-llm.test.js`（注入 fetch/fixture + mock SSE；不依赖真实网络/Key）。
- 服务与门控：`tests/unit/t29b-server.test.js`（HTTP/SSE/限流/预算/降级/重启/证据门控/导出/不变量）。
- 前端构建：`tests/unit/t29b-web-build.test.js`（确定性、CSP `connect-src 'self'`、零外链、离线 release 指纹不变）。
- 部署物：`tests/unit/t29b-deploy.test.js`（systemd/nginx/.env.example/健康检查/备份脚本/文档；无真实密钥）。
- Smoke：`node scripts/cloud_smoke.mjs`（注入 fixture 的 HTTP/SSE/降级/限流/安全/证据门控）。
- 真实 E2E 未跑时必须在 PR/验收记录中明确写“未跑真实外网检索/模型/ECS 部署”，不得以 mock 结果冒充真实 E2E。

## 9. 云端前端设计对齐（T-29A UX 定稿，2026-12-20）

设计源：`design/t-29-cloud-ux` @ `48630a31fc73a5ef5a3632e771866ce2c398127d`（`design/cloud-p1/ux.md`、`design/c2-spec.md` §16）。本实现只对齐云端前端/呈现，不改变上游 Harness 契约语义与离线 release；离线 `release/study-agent.html` 仍逐字节不变。

| UX 要求 | 实现落点（不改既有 API 语义） |
|---|---|
| 入口徽标/副标/联网提示/主次操作 | `web/template.html`：`云端增强（P1）`、`需要联网与模型 Key`、提示条「云端模式需要联网与模型 Key；模型输出仅作建议，不是证据；离线演示无需联网与 Key 仍可独立使用。」；主操作 `配置模型 Key`（未配置）/`开始云端研究`（已配置）；次操作 `打开离线演示（无需联网/Key）` → 同源 `/study-agent.html`（Node 只读返回离线单文件，不改字节/CSP）；离线单文件不新增云端链接。 |
| Key 弹窗 | `role="dialog" aria-modal="true"`、`#keyInput type="password" autocomplete="off"`、焦点陷阱/Esc 关闭/焦点返回触发按钮；不回显、不写 localStorage/sessionStorage/URL/console/导出。**硬约束保持**：真实模型 Key 只读服务端环境变量/会话；弹窗主按钮为「检查配置状态」（不使用「保存并验证」等表述），只向服务端读取 `features.llmConfigured`（不发送、不保存、不回显输入内容，输入框在请求前清空），失败显示 `服务端尚未配置可用的模型 Key；请由服务端设置后重试。` 与 `role="alert"`，成功显示 `已配置 · 服务端会话`。 |
| 匿名配额/预算常驻 | `/api/session` 与 `POST /api/runs` 的 `quota` 增加 `tokens:{limit,used,remaining,windowSeconds,resetAt}`（默认 3 次/24h、20k tokens/24h，数字读服务端）；顶栏常驻 `剩余 x/3 次`、`模型预算 x / 20k tokens` 与 `role="progressbar"`（真实剩余比例，无假动画）；低额度/耗尽样式与禁用说明、`aria-describedby="quotaExhaustedNote"`；`POST /api/runs` 保持既有 429 语义。 |
| 隐私说明三处 | 入口/Composer 常驻同一句「提交内容会发送到云端服务端、检索源与模型提供方；不会写入公开仓库。」+ 顶栏/入口/Composer 均可展开同一 `#privacyDetails`（`aria-expanded/aria-controls`，5 条说明含发送范围、不写入公开仓库、匿名与留存、敏感提醒、Key 安全）。匿名令牌沿用 HttpOnly Cookie（不改后端归属语义）；不写 localStorage。 |
| 流式（仅 seq 事件驱动） | 前端手动读取 SSE：阶段状态只由 `session` 事件（带严格递增 `seq`）与 `/api/runs/:id` 快照驱动；无百分比进度条、无时间自动推进；`latestEvent` 与轨迹显示真实 `seq/类型/时间`，`aria-live` 更新节流 ≥500ms；`暂停展示` 仅暂停前端滚动/播报，显示 `已暂停展示，服务端仍在运行`。 |
| 断线/超时/失败/完成 | 断线横幅 `连接中断，正在重连（已收到至 seq N）…` + `第 x/3 次重连` + `立即重连`；退避 1/2/4s，最多 3 次；重连带 `Last-Event-ID` 并以 `seq` 去重；3 次失败转连接失败降级卡；15s 等待提示、30s 慢响应提示、90s 无事件/总超时转超时卡；失败/完成各有非成功状态与出口；`role=alert/status`，阻塞卡焦点到标题。 |
| 来源/缺口/模型 | 证据卡展示标题/作者/年份/venue/DOI/URL/摘要/局限/类别/相关度/技术详情；缺失写 `未提供…`/`未说明局限`；DOI/URL 仅 `http(s)`、`target="_blank" rel="noopener noreferrer"`、`aria-label` 含「外部链接」；`unresolvedGaps` 由服务端 `computeUnresolvedGaps` 同源派生（检索缺口 + 未解决/已覆盖发现 + 弱证据主张 + 仅模型建议），同时用于流式区 `#unresolvedGaps`、闸门顶 `#gateGaps`、导出区 `#exportGaps` 与 `cloud-supplement.json.unresolvedGaps`/Markdown 章节；模型内容统一 `模型建议，非证据` 徽标 + `role="note"`，不进入证据/主张/Workspace/blocker，不自动解决 blocker。 |
| 四类降级卡 | `no-key/Key 无效`、`检索为空`、`预算耗尽`、`上游 5xx/超时` + 连接失败/超时；统一标题/原因/已保留内容/≥2 出口（重试/修改问题、打开离线演示、导出已有证据[未定稿时客户端导出已有证据快照并标注未解决缺口]）+ 技术详情（错误码/requestId/seq/重试次数）；非成功色/无成功文案；阻塞卡 `role="alert"` 焦点到标题。 |
| 三栏闸门/响应式 | C2 三栏（主张与证据/Reviewer 审稿发现/你的决定）、三动作 `接受修改/手动改写/写理由覆盖`、状态 `已接受修改/已手动改写/已写理由覆盖`、override 唯一主文案 `人工覆盖，不算系统通过`；1440 三栏（claim→review→decision，首动作 ≤280px）；1024–1199 两栏+决定区整行置顶（DOM decision→claim→review，每栏 ≥260px，首动作 ≤308px）；≤1023 单列（主张/审稿折叠摘要、决定可操作），768 首动作 ≤1,400px、320 首动作 ≤1,200px、320×640 入口首屏动作可见；≤420 按钮 ≥40px；沿用 tokens 1.7.0 颜色（无新颜色/外链字体/图片/渐变），reduced-motion 生效。 |

> 注：设计稿中「Key 提交到服务端会话」「sessionStorage 匿名令牌」两处与本轮硬约束（密钥只读环境变量、不能改后端匿名归属/Cookie 契约）冲突；实现采用服务端环境变量/会话 Key 校验与既有 HttpOnly 匿名 Cookie，并在 UI 隐私说明中如实写明，未伪装成已支持前端 Key 上传或 sessionStorage 令牌。`cloud_ui_smoke.mjs` 以真实 Chrome 验证上述内容（fixture 模式，真实外网/模型仍未跑）。
