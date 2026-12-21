# T-29C 云端 P1 红队验收（契约对齐 + 本地真实 server 最终门控）

> 日期：2026-12-20  
> 口径：**内部自动化（非真人测试；非真实读屏器/语音实测；非无障碍合规）**；不写「通用准确率」「已通过 L3–L4」等未经实测的结论；**G1 Gate 尚未签核**；结构化 5 秒/60 秒/T0–T1 保持 **0/0**；Edge 仅负责人本机记录，团队环境未运行 Edge。  
> 最终被测工程：PR #90 head **`87ca0aa5c13a6522f865acb436600f356822382e`**（含 T-29A UX 对齐 + P0/P1/P2 修复）；`docs/cloud-p1/contracts.md` **46,750 B / `e9ec13a19ccbe39fa92f81a6b984914b2b429ea92bb8f66313a122515a73c808`**；离线 `release/study-agent.html` **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`** 不变；云端 `release/study-agent-cloud.html` **152,271 B / `717b419a5d1659dd524b336d231e9331d3c3047ea3db9c7402e3c89d3810fd25`**。  
> 红队分支：`test/t-29c-cloud-p1`（已 rebase 到 `87ca0aa`）；仅改 `tests/redteam/cloud-p1-*.mjs` 与本文档；**未改产品代码、`scripts/`、`release/`、`design/`**。  
> **最终结论：GO（本地门控全绿；P0=0 / P1=0 / P2=0）**；真实外网检索、真实模型 Key、真实三问端到端、2C4G 性能**未跑、未编造**（见 §6）。

## 1. 环境与模式

- Node **v22.23.4**（`node:sqlite` 实验特性警告，属正常）；Chrome **157.0.8103.38**（离线回归与 UI smoke 用；支持 `CHROME_BIN`）。
- **service 模式**：设置 `CLOUD_BASE_URL`（可选 `CLOUD_METRICS_TOKEN`）→ 对真实服务跑；当前无部署/外网/Key。
- **local 模式**（`--local`，别名 `--fixture`）：脚本内启动**真实** `server/app.js`（`createCloudApp` + `loadConfig`，临时 DATA_DIR），仅注入离线检索/模型 fixture（不访问真实外网；`LLM_KEY` 默认空 → `NO_LLM_KEY` 降级；LLM 隔离用例使用显式本地非真实占位 Key + 本地 LLM SSE fixture）。**不是真实外网检索/真实模型/ECS 端到端证据**。
- **skip 模式**：未设置 `CLOUD_BASE_URL` 且未 `--local` → 输出 `SKIP`，报告 `{ ok: null, skipped: true, mode: 'skip' }`，退出码 0；**不伪造通过**（语义保留，本轮三脚本均复测）。
- 本轮无真实外网、无真实检索/模型 Key、无 ECS 2C4G 部署；真实三问与 2C4G 明确未跑（见 §6）。

## 2. 离线回归（最终 head `87ca0aa` 实测）

```text
g1      386/386 exit 0
t26a    26/26  exit 0（findings 0）
t24a    37/37  exit 0（findings 0）
t22a    48/48  exit 0（findings 0）
t21a    52/52  exit 0（23 node + 28 chrome + release；release 699675/39c4d3fc… 匹配）
t19c    12/12  exit 0（Edge 本环境不可用，未运行/未编造）
t20b    4/4    exit 0
t28a    21/21  exit 0（findings 0）
npm test        290/290（# tests 290 # pass 290 # fail 0）
release_smoke   73/73 exit 0
cloud_smoke     14/14 ok:true exit 0（工程自带脚本）
check.mjs       218 文件 0 命中，ok:true（工程 head 单独 213 文件；本分支 + 4 脚本 + 本文档 = 218）
privacy_scan    218 文件 0 命中（工程 head 单独 213 文件 0 命中）
build.mjs       离线重建逐字节一致：699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba
build_cloud.mjs 云端重建逐字节一致：152,271 B / 717b419a5d1659dd524b336d231e9331d3c3047ea3db9c7402e3c89d3810fd25
```

| 项 | 结果 |
|---|---|
| 既有红队 8 套 | 386 / 26 / 37 / 48 / 52 / 12 / 4 / 21 全绿 |
| Node / smoke / cloud_smoke | **290/290**、**73/73**、14/14（工程自带） |
| check / privacy | **218 文件 0 命中**（工程 head 单独 213 文件 0 命中；本分支新增 4 脚本 + 文档） |
| 离线 release / 云端 release / build | 离线 699,675 B / `39c4d3fc…13ba` 不变；云端 152,271 B / `717b419a…0fd25`；两构建重建一致 |
| 本轮未改既有红队脚本/断言 | 是（仅改 `cloud-p1-*.mjs` 与本文档） |

## 3. 契约对齐（`docs/cloud-p1/contracts.md` cloud-p1/0.1 + T-29A UX 定稿）

- 鉴权：匿名 cookie `sa_anon`（32 hex；`HttpOnly; SameSite=Lax; Path=/`）+ `GET /api/session`；跨源 `Origin` 不匹配 403 `CROSS_ORIGIN_FORBIDDEN`；无 CORS 头；run 归属按 cookie（他会话/无/伪造 → 404）。
- 端点：`POST /api/runs`、`GET /api/runs/:id`、`GET /api/runs/:id/events`（SSE 首帧 `snapshot`；事件 `status/session/retrieval/llm/degradation/done/error`；重连以 snapshot 完整 session 为准，不依赖 Last-Event-ID）、`POST /api/runs/:id/decisions`（批量 `{decisions:[...]}`）、`POST /api/runs/:id/export`（三文件 + hashes + meta.files；幂等；`GET` 405）、`GET /api/healthz`、`GET /api/metrics`（未配置 404；配置后无/错 token 401 + `WWW-Authenticate: Bearer`；正确 200）。
- 无 finalize 端点（404）：全部 blocker 处理完自动 `done`；open blocker 时 export 409 `NOT_DONE`；`request_more` 保持 `waiting_human`。
- 错误码：`INVALID_JSON`/`VALIDATION_ERROR` 400、`BODY_TOO_LARGE` 413、`UNSUPPORTED_MEDIA_TYPE` 415、`NOT_FOUND` 404、`METHOD_NOT_ALLOWED` 405 + Allow、`CROSS_ORIGIN_FORBIDDEN` 403、`RATE_LIMITED` / `BUDGET_EXCEEDED` 429 + `Retry-After`。
- T-29A UX 定稿配额：`quota.runs` **3 次/24h**、`quota.tokens` **20000 tokens/24h**（`/api/session` 与 `POST /api/runs` 均返回，数字来自服务端）；日运行预算 200、日检索预算 300、日 LLM 成本 1.0 USD。
- 预算/降级：`RETRIEVAL_BUDGET_EXCEEDED` → `OFFLINE_DEMO_FALLBACK` 或 failed `INSUFFICIENT_EVIDENCE`；`LLM_BUDGET_EXCEEDED` 熔断且 0 上游请求；无 LLM Key → `NO_LLM_KEY`；`OFFLINE_DEMO_FALLBACK` 证据卡全部 `demo_corpus` + `origin=offline_demo_fallback`，相关主张不得 `supported`。
- 模型建议：dossier 不复述模型建议正文/草稿引用/未命中假引用，仅保留“模型建议（非证据）”声明；明细仅在 `cloud-supplement.json` / `llmCalls` 留痕。
- 脚本对齐：`cloud-p1-lib.mjs`（cookie 客户端/SSE/真实 server local 模式/skip）、`cloud-p1-api.mjs`（17 项）、`cloud-p1-security.mjs`（16 项）、`cloud-p1-evidence.mjs`（10 项）。

## 4. 本地真实 server 最终门控结果（`87ca0aa`，`--local`）

```text
$ node tests/redteam/cloud-p1-api.mjs --local        EXIT:0  17/17  openP0=0 openP1=0 openP2=0
$ node tests/redteam/cloud-p1-security.mjs --local   EXIT:0  16/16  openP0=0 openP1=0 openP2=0
$ node tests/redteam/cloud-p1-evidence.mjs --local   EXIT:0  10/10  openP0=0 openP1=0 openP2=0
$ node scripts/cloud_ui_smoke.mjs                    EXIT:0  42/42  failed 0（真实 Chrome/CDP + fixture 注入）
$ 无 CLOUD_BASE_URL：api/security/evidence → EXIT:0  { ok:null, skipped:true, mode:"skip" }
```

### 4.1 修复项复验（对照首轮 `492f207` 的 P0/P1/P2）

| 首轮问题 | 最终实测（`87ca0aa`） |
|---|---|
| **P0-01** 计数器恒停 2 | 匿名会话限额 3：4 次 → **`[202,202,202,429]`**，`used=[1,2,3,null]`，`Retry-After` 正整数（45018），`details.{limit:3,remaining:0,retryAfterSeconds,resetAt}`；另一会话独立 202；IP 限额 3 → **`[202,202,202,429]`**；日运行预算 3 → **`[202,202,202,429]`** `BUDGET_EXCEEDED`、`budget_exceeded_total=1`、healthz 200；LLM 日预算 0 → `LLM_BUDGET_EXCEEDED`、`llmCalls` 全 degraded、0 上游 LLM 请求。 |
| **P1-01** 降级卡冒充 real_public | `offline_demo_fallback`：5 张卡全部 `category=demo_corpus`、`origin=offline_demo_fallback`；引用卡片的 `clm-001..005` 全为 `weak`、`clm-011` `needs_evidence`；`supported` 仅剩 `clm-006..010`（`evidenceIds=[]`、`numberRefs` 5/3/3/3/4 的数据分析复算）；`supportedWithEvidence=0`；导出披露 `OFFLINE_DEMO_FALLBACK`。 |
| **P2-01** null byte 措辞 | `abc\u0000def` → **`abcdef`**（契约 §2.2 一致）；纯 `\u0000` 仍 400。 |
| **P2-02** dossier 模型正文 | dossier `## 13` **无**“本地 fixture 模型建议”正文、**无** `10.9999/smoke.fake` 假引用；保留 `模型建议（非证据）` + `[模型建议，非证据]` + `untrusted/不进入证据链` 声明；`cloud-supplement.llm.advisory` 仍保留 1 条 grounded 建议 + 1 条被拒假引用；`evidenceCards`/`claims`/`run-bundle` 无模型建议/假 DOI。 |

### 4.2 其他通过的真实 HTTP/SSE/导出证据

- **配额形状**：真实默认配置（`useDefaults`）`/api/session` 与 `POST /api/runs` 返回 `quota.runs={limit:3,windowSeconds:86400}`、`quota.tokens={limit:20000,windowSeconds:86400}`、`quota.daily`；`limits.{runsPerWindow:3,windowSeconds:86400,modelTokenBudget:20000}` 同源。
- **healthz / metrics**：200 `{ok,service,version,checks,features,limits}`；metrics 未配置 404 / 无 token 401 / 错 token 401 / 正确 token 200；均不含密钥。
- **cookie/归属/跨源**：`Set-Cookie: sa_anon=<32hex>; HttpOnly; SameSite=Lax; Path=/`；跨源 403 `CROSS_ORIGIN_FORBIDDEN`；同源 200；伪造/他会话/无 cookie → 404；无 CORS 头。
- **SSE**：真实 live 流 `snapshot`（seq 1..5 连续）→ `session` 事件 id 单调 → `status waiting_human`；session 类型 `run_started → … → gate_waiting`；断线重连 snapshot session seq 连续含 `gate_decided`，随后 `done`。
- **decisions**：`MISSING_REASON` 400、`NON_HUMAN_OVERRIDE` 400、`INVALID_ACTION` 400、未知 finding 400/404、额外字段 400；`request_more` 保持 open；批量 → `done`、`gate.openBlockers=0`、`gate.canFinalize=true`、`replay='consistent'`；`done` 后再决定 409；并发同 blocker 一成一拒。
- **门控/导出**：`waiting_human` export 409 `NOT_DONE`；`POST /finalize` 404；`done` 后 export 200 三文件，`hashes` sha256/bytes 与内容/磁盘一致，重复导出幂等；`GET export` 405 `Allow: POST`；他会话 404。
- **错误码**：坏 JSON 400、空问题 400、问题>1200 400、context>4000 400、体>32KiB 413 `BODY_TOO_LARGE`、非 JSON 415 `UNSUPPORTED_MEDIA_TYPE`、额外字段 400、未知路由 404、`GET /api/runs` 405 + `Allow: POST`；无 5xx。
- **安全**：离线/云端前端/首页无密钥、无环境变量名；云端前端**无外链资源加载**（`src/href/url()/@import` 0 次；`https://doi.org/` 仅 JS 构造 DOI 跳转前缀，不是外链资源）；离线 release 无云端链接；CSP `connect-src 'self'; default-src 'none'; frame-ancestors 'none'`（header + meta）且无通配；`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`、`X-Frame-Options: DENY`、`X-Request-Id`；API `Cache-Control: no-store`；错误不回显密钥/堆栈；API 拒绝 7 类 URL 额外字段 400；`assertAllowedUrl` 拒绝 http/evil/127.0.0.1/169.254.169.254/[::1]/10.x/localhost/凭证/非 443/file/协议相对（`SSRF_BLOCKED` 或 `INVALID_URL`）；实际出站主机仅白名单；日志/指标/快照/导出不含密钥；无上传接口 404；控制字符安全清洗。
- **并发/超时/熔断**：并发 8（maxConcurrency=2）全部 202 到 `waiting_human` 无 5xx；突发 8（限额 2）2×202 + 6×429 + Retry-After；客户端 1ms 超时/SSE 提前中断后 healthz 200、重试 202；LLM 日预算 0 熔断 0 上游请求。
- **数字复算阻断**：篡改 `art-analysis-v1` 的 `summary.mean`/`G2.r` → `ExportError EXPORT_BLOCKED`（`number_mismatch` clm-005 10.415… ≠ 999.99；另 `artifact_hash_invalid`）；DB 触发器拒绝 `UPDATE events` / `DELETE artifacts` / `DELETE decisions`。
- **override**：空理由 400；有效 override（`human:redteam` + 理由）→ finding `overridden`（非 resolved）、decision 留痕、session `gate_decided` 含理由/`statusAfter:'overridden'`、`run-bundle.decisions` 含 override 理由、dossier 含“人工覆盖，不算系统通过”+ 理由、`done` 事件正常。
- **无检索不降级**：`degradeToDemo=0` + 空检索 → `failed INSUFFICIENT_EVIDENCE`，0 证据卡/0 主张/0 产物，export 409。
- **LLM 建议隔离**：本地 LLM fixture → `llm.status='ok'`、`advisory.advisoryOnly=true`、`suggestedClaims` 仅 grounded 1 条、`rejectedSuggestions` 拒假引用 1 条（`unknown_citation`）；fake 与模型建议不进证据/主张/bundle/dossier；`supplement.llm.advisory.trust='model_output'`。

### 4.3 前端设计对齐 UI smoke（`scripts/cloud_ui_smoke.mjs`，真实 Chrome/CDP + fixture，42/42）

> 说明：42 项为工程脚本 `scripts/cloud_ui_smoke.mjs`（真实 Chrome/CDP、fixture 注入、非真实外网/模型），由红队在本轮实际运行并核对输出；红队另在 `cloud-p1-security.mjs` 独立静态校验入口文案/隐私同句/离线同源链接/模型与覆盖徽标/无外链资源加载（`sec-cloud-ux-entry`、`sec-no-secret-frontend`）。

- **入口/配额**：徽标 `云端增强（P1）`、标题 `Study Agent · 云端增强`、副标与联网提示原文；主操作（无 Key `配置模型 Key` / 有 Key `开始云端研究`）、次操作 `打开离线演示（无需联网/Key）` → `/study-agent.html`（同源，字节 699,675 / `39c4d3fc…` 不变）；`剩余 3/3 次`、`模型预算 0 / 20k tokens`、`role=progressbar` 真实比例；320×640 入口首屏 `actionsBottom=451.39 ≤ 640`、主/次按钮高 40、横向溢出 0；Key 弹窗 `type=password autocomplete=off`、焦点陷阱/Esc 返回、无回显/无 storage、服务端日志无 Key；隐私同句三处（入口/顶栏/Composer）+ 5 条详情 + 焦点返回。
- **流式/重连**：阶段仅由 `session` seq 驱动（8 阶段，无百分比进度条）；断线横幅 `连接中断，正在重连（已收到至 seq N）…` + `第 x/3 次重连` + `立即重连`（`role=status aria-live=polite`）；自动重连后 seq 去重（before 39 / unique 39 / total 39）、横幅隐藏、状态恢复 `已连接 · 流式`；配额运行后更新 `剩余 2/3 次`。
- **证据/模型/缺口**：证据卡全字段（缺失显示“未提供…”/“未说明局限”）、DOI/URL `target=_blank rel=noopener noreferrer` + 外部链接 aria-label；模型内容 `role=note` 5 处 + 徽标 `模型建议，非证据`，不进入证据/主张/blocker（`等待人工 · 3 条 open blocker`）；`#unresolvedGaps` / `#gateGaps` / `#exportGaps` 三处同源计数一致（`[4,4,4]`；导出 `未解决缺口 3 项` 与流式计数 3/3 一致）。
- **闸门响应式/首动作**：1440 三栏（392.66×3、首动作 **276.44** ≤280、按钮 32px）；1024/1199 两栏 + 决定整行置顶（DOM `gateDecision,gateClaims,gateReview`、每栏 ≥260、首动作 ≤308）；768/320×720/320×640 单列（主张/审稿折叠、决定可操作，首动作 **403.59** ≤1,200、按钮高 40px、横向溢出 0）；覆盖/改写表单文案与状态（`已写理由覆盖` / `已手动改写` / `已接受修改`、`人工覆盖，不算系统通过`）；导出三文件 + `导出完成…未解决缺口`。
- **四类降级卡 + 连接失败**：无 Key / 检索为空 / 预算耗尽（`本次会话额度已用尽`）/ 上游 503 均 `role=alert`、≥2 出口、技术详情（错误码/requestId/最后 seq/重试次数）、非成功文案；阻塞卡焦点到标题；全程 0 外部请求、0 console/page 错误。
- **降级实测补充（本地三问 fixture，`--local`）**：Q1/Q2/Q3 均 4 证据卡、11/11/12 主张、3 blockers、done + replay consistent + export 200（32k 字符级）、`degraded:true`、`NO_LLM_KEY`；本地耗时 toGate 126–197ms / toDone 671–794ms（仅本地进程内数值，非性能承诺）。

## 5. 问题与修复状态（最终：P0=0 / P1=0 / P2=0）

| 编号 | 首轮问题（`492f207`，红队 `c446ef1`） | 修复（`87ca0aa`） | 复验 |
|---|---|---|---|
| P0-01 | `server/store.js` UPSERT `count = excluded.count + 1` 使计数恒停 2，限额/预算上限失效 | 按窗口计算 nextCount 并写入；`server/store.js` | **已关闭**：匿名/IP/日预算 4 次均 `[202,202,202,429]`、used `[1,2,3]`、`BUDGET_EXCEEDED`/`RATE_LIMITED` + `Retry-After`；LLM 预算熔断 0 上游 |
| P1-01 | `server/jobs/run_job.js` 离线降级复用演示卡仍标 `real_public` | 统一重标 `demo_corpus` + `origin=offline_demo_fallback`；相关主张降为 `weak`/`needs_evidence` | **已关闭**：5 卡全 `demo_corpus`、related claims 无 supported、`supportedWithEvidence=0`、导出披露 |
| P2-01 | `server/http/validate.js` `\u0000` → 空格（`abc def`）与契约“去除”不符 | 先剥离 NUL 再折叠空白 | **已关闭**：`abc\u0000def` → `abcdef` |
| P2-02 | `server/harness/cloud_runner.js` dossier 输出模型建议正文/假引用 | dossier 仅保留“模型建议（非证据）”声明，不复述正文/引用；明细留 supplement | **已关闭**：dossier 无摘要/假 DOI、声明与 untrusted 文案保留、supplement 明细完整 |

> 首轮基线详情见 git 历史 `c446ef1` 对应版本本文档；本轮未发现新 P0/P1/P2（观察项仅：Edge 未运行、真实外网/模型/2C4G 未跑）。

## 6. 真实三问 / 真实检索 / 模型 Key / 2C4G 状态（未跑、不编造）

| 项 | 状态 |
|---|---|
| 真实外网检索（OpenAlex/Crossref/arXiv） | **未运行**（无外网/真实检索 Key/部署；local 为注入 fixture） |
| 真实模型 Key / 真实 LLM 调用 | **未运行**（local 默认无 Key → `NO_LLM_KEY`；LLM 隔离用本地 fixture，不是真实模型） |
| 真实 3 个公开可核验问题端到端 | **未运行**（local fixture 三问见 §4.3，来源 `10.1234/smoke.*`，不是真实检索日期/来源） |
| 真实延迟/成本/降级次数 | **未测、不编造**；§4.3 仅本地进程内耗时，非 2C4G 性能 |
| 2C4G ECS 性能 | **未部署、未测、不承诺任何数值** |

## 7. 限制

- 仅内部自动化脚本 + 本地真实 server（注入离线检索/模型 fixture）+ 真实 Chrome UI smoke（fixture）；**非真人测试、非真实云端部署/真实外网检索/真实模型实测、非无障碍合规**；不写「通用准确率」「已通过 L3–L4」。
- 真实三问、真实检索/模型 Key、2C4G 均未跑；不得把 §4.3 fixture 来源写成真实文献结论或真实检索记录。
- local fixture 仅覆盖 OpenAlex/Crossref/arXiv/LLM 四条适配器路径的离线响应；真实网络限流/超时/反爬/源站变更未验证。
- 42 项 UI smoke 为工程脚本（真实 Chrome，fixture 模式）由红队运行核对；红队独立断言覆盖契约/安全/证据与静态入口文案；若工程后续改 UI 文案/结构，需同步复跑并核对。
- G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 保持 0/0；Edge 仅负责人本机记录。

## 8. 最终结论（`87ca0aa`，2026-12-20）

- **本地门控：GO（可合并 PR #90）**。
- **P0 = 0，P1 = 0，P2 = 0**（首轮 P0-01/P1-01/P2-01/P2-02 均已在 `87ca0aa` 修复并复验关闭；未发现新增问题）。
- 云端三套：`cloud-p1-api.mjs --local` **17/17**、`cloud-p1-security.mjs --local` **16/16**、`cloud-p1-evidence.mjs --local` **10/10**，均 exit 0；skip 模式语义保留；UI smoke **42/42**。
- 离线回归：g1 386、t26a 26、t24a 37、t22a 48、t21a 52、t19c 12、t20b 4、t28a 21、Node 290、smoke 73、cloud_smoke 14、check/privacy 218 文件 0 命中（工程单独 213）、离线/云端构建重建一致，离线 release 指纹不变。
- **真实外网检索、真实模型 Key、真实三问端到端、2C4G 性能未运行、未编造**；部署后需在真实环境补跑并更新本文件。
- 口径：内部自动化，非真人；G1 Gate 尚未签核；结构化 0/0；不写「通用准确率/已通过 L3-L4/无障碍合规」。

## 9. 部署后真实环境记录（2026-12-20，负责人授权部署）

- 环境：阿里云 ECS `47.114.38.125`（Ubuntu 22.04，2 vCPU / 4 GiB，公网 IP），Node **24.24.0**（`/usr/local/bin/node`），systemd `study-agent-cloud`（active/enabled，数据目录 `/var/lib/study-agent`），Caddy 反代 `study.47.114.38.125.sslip.io`（Let's Encrypt 证书签发成功；`/` 离线主站、`/cloud` 云端前端、`/api/*` API/SSE，未知路径 404；`/api/metrics` 无 token 返回 401）。
- 公开链接：`https://study.47.114.38.125.sslip.io/`（离线主站，699,675 B / `39c4d3fc…13ba`，未变）；`https://study.47.114.38.125.sslip.io/cloud`（云端增强）。
- 部署后修正（本文件 §8 云端哈希以本节为准）：
  - #93：云端页 `<title>` 旧名「研枢」改为「Study Agent · 云端增强（科研协作 Harness）」；`.reconnect-banner[hidden]{display:none}` 修复初始页误显“连接中断，正在重连…”；新云端产物 **152,313 B / `df90a3ef…06e9`**。
  - #94：推理型模型（DeepSeek Flash）流式 `reasoning_content` 会超过原 64KB 响应上限并误判 `RESPONSE_TOO_LARGE`；上限放宽为 1MB（仍受 maxTokens/超时约束）。
  - #95：模型偶发在 JSON 字符串值内输出未转义 ASCII 双引号；新增 `repairInnerQuotes` 容错修复后重试 `JSON.parse`，解析结果仍走证据 ID/DOI/URL 白名单与 rejected 校验，不放宽引用规则；新增单测。
  - Node **291/291**、check 通过；离线 release 699,675 B / `39c4d3fc…13ba` 不变。
- 真实外网检索端到端（无 LLM Key）：问题 `How does sleep duration relate to academic performance in university students?` → mode `cloud_retrieval`、6 张证据卡（OpenAlex/Crossref，真实 DOI/摘要/URL）、3 条 blocker；`accept_fix` 人工决定后 `done/FINALIZE`；导出 `research-dossier.md`（47,105 字符，含云端章节）、`run-bundle.json`、`cloud-supplement.json`（6 sources / 4 gaps / degraded `TITLE_ONLY_EVIDENCE` + `NO_LLM_KEY`）。未编造来源或结论。
- 模型配置（负责人授权）：DeepSeek 官方 OpenAI 兼容 API（`LLM_BASE_URL=https://api.deepseek.com/v1`、`LLM_MODEL=deepseek-flash`；官方 `/models` 返回 `deepseek-flash` / `deepseek-v4-pro`，负责人指定 V4.1-Flash-1214 对应 Flash 模型）；`CLOUD_LLM_MAX_TOKENS=2000`、`CLOUD_LLM_TIMEOUT_MS=45000`、`CLOUD_DAILY_LLM_TOKEN_BUDGET=200000`；Key 仅存 `/etc/study-agent/cloud.env`（600），不入仓库/日志/导出/前端；`llmConfigured=true`。
- 真实 LLM 端到端（DeepSeek Flash，无 fixture）：首次调用 `status=ok`、attempts=1、prompt 1,486 / completion 1,497 tokens、latency **13,055ms**；模型建议解析后 `suggestedClaims=6`、`reviewNotes=6`、`rejected=0`、`citations.unknown=0`；`accept_fix` 处理 3 条 blocker 后 `done/FINALIZE`，导出 `research-dossier.md` 47,344 字符（含「模型建议（非证据）」标记）、`run-bundle.json`、`cloud-supplement.json`；同一问题二次运行命中 LLM 缓存（`status=cache_hit`、0ms）；导出/日志无 Key 泄露；`degradeReasons` 仅 `TITLE_ONLY_EVIDENCE`（无 `NO_LLM_KEY`）。
- 尚未运行：2C4G 多并发压测、手机网络人工验收、自有域名 HTTPS 绑定；`sslip.io` 为临时域名。建议负责人在 DeepSeek 控制台轮换本次对话中提供的 Key 并设额度。
- 备份：`scripts/cloud_backup.mjs --verify` 手动验证通过（`verified.ok=true`、`integrity=true`），每日 03:30 cron 备份并保留 7 天。
- T-31 UI 重构（2026-12-20）：新增暗色 Harness 离线单文件 `release/study-agent-harness.html`（**752,107 B / `c0258be8…21b5`**，复用同一 Harness 运行时与 app.js，29/29 新 Chrome 自检）；云端前端暗色主题重建 `release/study-agent-cloud.html`（T-31 时为 162,885 B；T-34 wave-3 后为 **168,604 B / `5656e840…3452`**；云端 UI smoke 42/42、Node 291/291）；G3 落地页暗色重设计（`site/index.html`）。离线 legacy `release/study-agent.html` 699,675 B / `39c4d3fc…13ba` 未变。
- T-31 wave-2（2026-12-20）：Harness 离线界面新增容器查询（工作台展开时闸门自动两栏+决定整行）、320 composer 重排与欢迎区行高修复、1440 编辑级字阶、⌘K 命令面板（11 条命令/键盘导航/焦点陷阱）；harness-ui-selftest 30/30；G3 落地页修复标题悬空点、移除孤立 GitHub CTA（导航保留）；T-31 wave-2 指纹：Harness 752,107 B / c0258be8…21b5、落地页 36,360 B / 1a5f337d…3db7。
- T-34 wave-3（2026-12-21）：Harness 指挥台欢迎区（状态眉题/入口图标/示例标签/三列机制卡）、阶段轨当前阶段实时读数（`#stageNow`）与自动居中、闸门固定条与阻断摘要去重（摘要可视时固定条淡出）、导出弹窗 720px 三列文件卡+复核芯片、工作台表头吸顶/斑马纹/空态虚线、触控 44px；云端入口眉题+能力标签+站点导航、工作区编号章节；G3 落地页运行回执 7 阶段轨。T-34 wave-3 指纹：Harness 768,896 B / 51e0312c…bce9、落地页 38,411 B / 6e69b025…dab5、云端 168,342 B / 03a9888d…91e5；legacy 699,675 B / 39c4d3fc…13ba 未变。
- T-35 wave-4（2026-12-21）：修复完成态 `#stageNow` 读数（`07 / 07 · 定稿与导出 · 已完成`）；侧栏运行/等待/完成状态高亮与次要标签对比度提升（最小文本对比 4.77→5.47）；≤420 toast 移至底部、欢迎/路由卡轻微入场动效（reduced-motion 关闭）；云端 ≤480 顶栏非粘性+隐藏副标题。新指纹：Harness 770,131 B / 5c4d281e…5d80、云端 168,604 B / 5656e840…3452、落地页（云端数字更新后）见 §9；验证：harness-ui-selftest 38/38、cloud UI smoke 42/42、Node 292/292、g3_material_check --strict 25/25；线上 curl 指纹与本地一致。
- T-36 统一离线入口（2026-12-21）：线上 `/study-agent.html` 由 legacy 浅色单文件改为 Harness 构建（770,131 B / 5c4d281e…5d80，与 `/harness`、`/study-agent-harness.html` 同一文件），云端「打开离线演示（无需联网/Key）」与落地页离线入口不再进入旧浅色界面；服务器旧文件已备份 `study-agent.html.legacy-bak-20261221T000434Z`。仓库 legacy `release/study-agent.html` 699,675 B / 39c4d3fc…13ba 仍逐字节不变（仅回归/兼容附件）。落地页主离线数字/哈希更新为 Harness，并注明 legacy 仅兼容；新指纹：落地页 38,607 B / be2ff56f…d767、Harness 770,131 B / 5c4d281e…5d80、云端 168,604 B / 5656e840…3452。
- T-37 wave-5（2026-12-21）：toast 改为浮在 composer 上方（`--composer-h` 随视口/换行动态更新，不再遮挡阶段读数）；≤520 分析统计表改为堆叠卡片（修复 320 三列挤压成竖排字）；暂停态 `#stageNow` 显示 `已暂停`（`02 / 07 · 证据侦察 · 已暂停`）；selftest 新增暂停读数与 toast 位置断言。新指纹：Harness 772,548 B / d6156fd3…9ce1、落地页 38,607 B / 08fb547e…3777、云端 168,604 B / 5656e840…3452（未变）；验证：harness-ui-selftest 39/39、Node 292/292、g3_material_check --strict 25/25、cloud UI smoke 42/42。
- T-38 wave-6（2026-12-21）：快速画像弹窗 ≥768 放宽 640px；SVG 图表在暗色下重映射文字/轴/柱色（`#0f172a`→`#E9EFF8`、`#475569`→`#A9B8CD`、柱色提亮），修复画像与档案图表文字在暗底不可读；画像状态改蓝边信息条；≤420 画像摘要两列；命令面板页脚 ≤420 隐藏品牌换行。新指纹：Harness 773,927 B / 52b7c4c6…6f7b、落地页 38,607 B / fc6e8d73…1cdf、云端 168,604 B / 5656e840…3452（未变）；验证：harness-ui-selftest 40/40、Node 292/292、g3_material_check --strict 25/25。
- T-39 wave-7（2026-12-21）：≤420 阶段读数独占一行（`#progressText` 视觉隐藏仍保留 aria-live，`#stageNow` 不再省略）；路线卡/画像标题程序化聚焦不再显示输入框式描边；云端工作区卡片加 `scroll-margin-top`（桌面 96px / ≤480 16px）避免被粘性顶栏遮挡。新指纹：Harness 774,569 B / f85a29d9…fef6、云端 168,806 B / 9f009a5d…bf11、落地页 38,607 B / d1bbdf3d…655d；验证：harness-ui-selftest 44/44、cloud UI smoke 42/42、Node 292/292、g3_material_check --strict 25/25。
- T-40 wave-8（2026-12-21）：落地页加暗色滚动条与 `theme-color`；云端前端加 S-Loop favicon（SVG 命名空间百分号编码以通过源校验）与按钮按压反馈；Harness 按钮按压反馈；`harness-ui-selftest` 扩到 6 视口（新增 1280×800、1366×768 全流程）、全部流程视口闸门对比度扫描、快速画像与导出弹窗对比度扫描（70/70）。新指纹：Harness 774,916 B / b020b50c…7e5d、云端 169,406 B / bc4967c3…b0ce、落地页 39,089 B / b211ebcd…052e；验证：Node 292/292、cloud UI smoke 42/42、g3_material_check --strict 25/25。
- T-41 wave-9（2026-12-21）：云端「04 模型建议（非证据）」区块去除后续卡片重复的「模型建议，非证据」徽标（区块标题 chip 与首卡徽标保留，每卡 aria-label 保留），320 不再出现 4 次重复琥珀徽标；复查云端 1024 闸门（决定列优先整行、主张/审稿列其后）、降级卡与运行轨迹。新指纹：云端 169,571 B / 8f3eb01c…d2f3、Harness 774,916 B / b020b50c…7e5d、落地页见 §9；验证：cloud UI smoke 42/42、harness-ui-selftest 70/70、Node 292/292、g3_material_check --strict 25/25。
- T-42 wave-10（2026-12-21）：完成态回执层级——`.alert.success` 改青色细条（左侧 3px 青边 + 渐变底）且按钮降为青色次按钮；`.final-card` 加青色顶线/渐变底/青色 ref-chip，定稿按钮改蓝色主按钮（就绪/完成态全页唯一主 CTA）；selftest 新增 `1440-receipt-hierarchy`。新指纹：Harness 776,832 B / d32915d6…d9ba、落地页 39,089 B / a6054de3…f5c4、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 71/71、Node 292/292、g3_material_check --strict 25/25。
- T-43 wave-11（2026-12-21）：⌘K 命令面板新增「处理人工闸门」（等待拍板时直达阻断摘要/闸门决定，关键词「闸门/阻断/审稿/待处理/需要我」可过滤），`resolveTarget` 改为逐项跳过 hidden / `display:none` / `visibility:hidden` / 零尺寸元素（修复隐藏闸门按钮导致误判不可用）；selftest 新增 `1440-gate-palette-command`。新指纹：Harness 777,382 B / 145291b9…700c、落地页 39,089 B / d30c9221…9b5a、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 72/72、Node 292/292、g3_material_check --strict 25/25。
- T-45 wave-12（2026-12-21）：修复工作台产物列表图标（`.art-ico` 原 22×22 导致「简报/证据/设计/分析/草稿/审稿/档案」两字竖排换行）→ 改为单行徽标（`min-width:36px`、`font-size:11px`、`white-space:nowrap`、蓝色系描边；禁用态灰化）；selftest 新增 `1440-artifact-icons-single-line`（Range 行数=1 且高度 ≤26），DOM 审计覆盖 1440/1024/768/320 各状态无窄框换行/横向溢出；同步 G3 材料离线主附件数字。新指纹：Harness 777,728 B / cd6b5d0c…94ba、落地页 39,089 B / 8037dd17…eb55、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 73/73、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-47 wave-13（2026-12-21）：修复图表布局——`<figure class="dossier-chart">` 未重置 UA 默认左右 40px 外边距导致图表卡比容器窄 80px；≥1024px 视口将快速画像与导出弹窗放宽至 880px，760px 内联 SVG 完整显示（无需横向滚动/不再裁切文字）；selftest 新增 `1440-dossier-charts-fit`（`.dossier-chart-scroll` 无横向溢出、`margin-left:0px`）。新指纹：Harness 778,426 B / 1e19d82c…ebbd、落地页 39,089 B / f6026158…7f51、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 74/74、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-51 wave-14（2026-12-21）：粘性阻断摘要宽度对齐——≥1024px 让 `.stream-inner > #blockerSummary` 取消 800/820px 上限，与全宽三栏闸门板同宽（1440 实测摘要 1140px ≥ 闸门板 1074px），滚动吸顶时整齐覆盖闸门板、不再两侧露出被裁切的主张列；selftest 新增 `1440-gate-summary-covers-board`。新指纹：Harness 779,082 B / b8215808…c385、落地页 39,089 B / abc17fea…428c、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 75/75、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-52 缓存头（2026-12-21）：Caddy 站点块为静态 HTML 增加 `Cache-Control: no-cache, must-revalidate`（`@static not path /api/*`，IP 备用路径同加；`/api/*` 保持 `no-store`），ETag 重校验 304 正常；避免浏览器缓存旧版 `/study-agent.html` 继续显示 legacy 浅色页。内容指纹与 T-51 一致（Harness 779,082 B / b8215808…c385、落地页 39,089 B / abc17fea…428c、云端 169,571 B / 8f3eb01c…d2f3）。
- T-53 wave-15（2026-12-21）：⌘K 命令面板分组与高亮——12 条命令按「运行 / 工作区 / 演示辅助 / 导航」分组（有查询词时隐藏分组并高亮标签命中片段）；调优面板高度与条目密度，1440 空闲态 9 条可用命令 + 4 分组完整显示无需滚动（selftest `1440-command-palette` 增加 `groupsBefore>=3`、`groupsFiltered===0`、`hitsFiltered>=1`、`listFits`）。新指纹：Harness 780,685 B / 5149f467…cff7、落地页 39,089 B / fb0e15a2…c6e5、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 75/75、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-56 wave-16（2026-12-21）：≤420px 阶段轨改为七段步进条——`.stages{min-width:0}` 等宽 7 列、隐藏 `.stage-name`（原被截断为「已定… 证据… 研究…」）、`.stage-dot` 变为 36×22 圆角编号/勾选胶囊，完整阶段名由 `#stageNow` 显示；selftest 新增 `stage-rail-responsive`（1440 保留 7 个名称、320 无名称且无横向滚动）。新指纹：Harness 781,392 B / 6d811497…6208、落地页 39,089 B / e82659e9…f167、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 76/76、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-59 wave-17（2026-12-21）：1024–1180px 工作台展开时中间列 432px 挤压修复——顶栏溢出 22px（标题宽 0）→ 隐藏 `LOCAL · HARNESS` 与 `.hcmd-label`（标题恢复 136px、topbar 432/432 无溢出）；阻断摘要 3 行换行后 scrollHeight 137 > clientHeight 110 被裁切 → 上限 148→220px；进度头隐藏 `.pt` 让 `#stageNow` 完整显示（141→253px）；阶段轨复用编号步进条。selftest 新增 `1024-gate-workbench-compact`。新指纹：Harness 782,905 B / e198b220…7d6d、落地页 39,089 B / 02bfb547…a3c0、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 77/77、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-60 wave-18（2026-12-21）：工作台宽度钳制 + 中间列容器查询——桌面网格第三列改为 `min(var(--wb-width,348px), calc(100vw - 664px))`（1024 下拖到 560 时实际钳制为 360、中间列保持 420）；紧凑规则由视口媒体查询迁移为 `@container center (360px–540px)`（`.center{container-type:inline-size}`），任何导致中间列 ≤540px 的组合（1024 默认/拖宽、1280 拖宽到 560）都会自动启用。selftest 新增 `1024-workbench-width-clamp`。新指纹：Harness 783,187 B / c815fdaf…0602、落地页 39,089 B / 3500e9a3…141d、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 78/78、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-61 wave-19（2026-12-21）：容器查询阈值 540→580px——1366 下工作台拖到 560 时中间 562px，原阈值不触发（标题 92px、阶段名截断、摘要第 3 条被裁），提高后自动启用紧凑规则（标题 266px、7 段步进条、摘要 137/137 完整）；1440 拖到 560（中间 636）保持原样。selftest 1366 流程新增 `wbAtGate` 与 `1366-workbench-max-compact`。新指纹：Harness 783,187 B / 63b62bd7…2e9f、落地页 39,089 B / 4c73a595…142c、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 79/79、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-62 wave-20（2026-12-21）：中间列 ≤580px 时欢迎卡入口改单列——1024 空闲态 + 工作台展开（中心 432、欢迎卡 376）两个入口按钮原为 153px 两列、高 299px、标签竖排；容器查询内 `.welcome-entries{grid-template-columns:1fr;gap:8px}`、按钮 `min-height:64px;padding:10px 12px`，实测单列 318px、高 92/75px。selftest 新增 `wbAtIdle` 与 `1024-idle-welcome-stack`。新指纹：Harness 783,428 B / c03091af…8687、落地页 39,089 B / 2fa446b0…68e2、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 80/80、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-63 wave-21（2026-12-21）：① 窄中间列闸门板单列——1024 + 工作台展开（center 432）时闸门板仍套 1024–1199 两列规则，主张列/审稿列各 148px（主张列高 2353px、审稿发现卡 122×747、按钮竖排）；`@container center (max-width:735px)` 下 `.gate-board{grid-template-columns:minmax(0,1fr)}`、`.gate-col-decision{order:3}`，实测单列 310px（1200 工作台展开 486px、1280 展开 566px 同步生效），按 主张 → 审稿 → 决定 堆叠；1024 工作台关闭（center 780、两列 322px）与 1200+ 宽屏三栏不变。② 矮屏阻断摘要不裁切——`@media (min-width:1024px) and (max-height:800px)` 下 styles.css 将 `.blocker-summary` 压到 112px，暗色下 3 条阻断需 137px（实测 110/137，第 3 条被裁）；harness.css 放宽到 220px，1366×768 / 1280×800 / 1024×768 均 137/137 完整。selftest 新增 `1024-gate-workbench-single-col`、`gate-summary-not-clipped`。新指纹：Harness 784,575 B / a7f4c035…3e76、落地页 39,089 B / 56d382f4…4cc7、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 82/82、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-64 wave-22（2026-12-21）：① 768–1023 平板弹窗与图表——768×1024 下快速画像弹窗 640px、导出弹窗 720px，图表卡 588/694px 装不下固定 760px 的内联 SVG，右侧刻度/标注被裁切（`overScrollers` 2/2）；`@media (min-width:768px) and (max-width:1023px)` 把两弹窗放宽到 `min(820px,100%)`（实测 736px）并允许 `.dossier-chart-scroll svg{max-width:100%;height:auto}` 等比缩放（实测 658/684px，`overScrollers` 0）。② 快速画像结果弹窗标题栏固定——结果生成后自动滚到结果标题（scrollTop 271），桌面端 `.modal-head` 非 sticky 导致标题与 ✕ 关闭按钮滚出视口（head.top -190、closeVisible=false），textarea resize 手柄残角露在弹窗右上角；`@media (min-width:421px)` 让 `#newModal .modal-head` sticky（`top:-16px`、背景 `#131B28`），实测 head y 65–117、✕ y 81–109 始终可见，≤420 原有 sticky 规则不变。selftest 768 流程启用 `fullFlow`，新增 `768-quick-charts-fit`、`768-export-charts-fit`、`1440-quick-header-pinned`。新指纹：Harness 786,242 B / 1f05eb11…9f67、落地页 39,089 B / e745577c…38cb、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 85/85、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-65 wave-23（2026-12-21）：581–720 中间列边界（1180×800 / 1200×800 / 1280×800 工作台展开，center 588/608/688）——① 阶段名截断：名称宽度 = (center − 68) / 7 − 33，需 ≥58（5 字），center 588 时仅 41px、6/7 个名称溢出，688 时仍差 2px；`@container center (max-width:720px)` 改用编号/勾选步进条（`#stageNow` 承担完整名称），实测 1180/1200/1280 展开时 namesVisible 0、railSW=railCW、无截断，1366 展开（center 774，67.9px）仍保留 7 个完整名称。② 欢迎卡入口：center 588/608 时两列各 231/241px、按钮高 157/145px（608–668 仍 126px，桌面两列基准 107px）；`@container center (min-width:581px) and (max-width:680px)` 改单列，实测 1180 → 474px/86px、1200 → 494px/88px，1280（688）保持两列 281px/107px。selftest 新增 1180×800 视口与 `wbAtIdle`/`wbAtGate`，1280 增加 `wbAtGate`；新增 `1180-welcome-single-col`、`1180-gate-rail-compact`、`1280-workbench-rail-compact`、`1366-gate-rail-names`。新指纹：Harness 787,708 B / 95fa3c73…4794、落地页 39,089 B / ba7f1b32…0e65、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 98/98、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-66 wave-24（2026-12-21）：命令面板排序与提示高亮——闸门态输入「闸门」原顺序为「切换工作台」（hint「审稿闸门」命中）在前并默认选中，「处理人工闸门」（label 命中）反而第二；`src/ui/harness.js` `filtered()` 改为 标签(0) → 关键词(1) → 提示(2) 稳定排序，`makeLabel(text,q,cls)` 支持自定义类名，hint 同样做 `<mark class="hp-hit">` 高亮。实测查询「闸门」→ 第一项「处理人工闸门」且 `aria-selected=true`，第二项「切换工作台」hint 中「闸门」高亮，`hitsGate=2`；无查询词时分组顺序与全部 12 条命令不变；查询「聚焦」仍唯一命中「聚焦研究问题输入框」。selftest `1440-gate-palette-command` 增加置顶与 `hitsGate`/`hintHit` 断言。新指纹：Harness 788,086 B / b1431651…6c87、落地页 39,089 B / 60bc2815…eba8、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 98/98、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-67 wave-25（2026-12-21）：581–740 中间列边界顶栏让位研究问题标题——1180×800 + 工作台展开（center 588）时顶栏右侧四项占 430px，标题仅 118px（约 7 字）、副标题 177px 被截；1280 展开（688）标题 218px。`@container center (min-width:581px) and (max-width:740px)` 隐藏 `.harness-env` 与 `.hcmd-label`、内边距 10px、gap 6px，实测右侧 430→270、标题 118→292（1180）/ 218→392（1280）、副标题完整，1366 展开（774）仍完整顶栏（标题 304 + 环境徽标 + 命令文字）。selftest 增加 `envVisible`/`titleW` 断言。新指纹：Harness 789,178 B / 3cf7f569…8685、落地页 39,089 B / 671af68e…85b0、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 98/98、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-68 wave-26（2026-12-21）：发现头状态词去重（待处理态）——`.finding[data-status="open"] .finding-head > .tag:not(.f-status)`、`.finding-card[data-status="open"] .fc-top > .tag:not(.f-status)`、`.review-row.blocker .rr-top > .tag:not(.f-status)` 隐藏与状态标签同词同色的严重级别标签（阻断/建议），消除「阻断 … 待处理 · 阻断」重复；DOM 文本与 aria-label 保留（`textKept true`），已处理/已覆盖态仍保留原严重级别。实测 1440 闸门审稿列、1024 工作台展开审稿页签（审稿列高 908→808）、768 工作台抽屉均只显示一次「阻断」。selftest 新增 `gate-finding-severity-dedup`（99/99）。新指纹：Harness 790,196 B / 523b799d…f8c4、落地页 39,089 B / e6ea4165…df17、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 99/99、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-71 wave-27（2026-12-21）：证据链跳转滚动定位与列表点选保留滚动——`app.selectClaim()` 每次 `renderWorkbench()` 都把 `#wbPanel.scrollTop` 归零且只 `focus({preventScroll:true})`：① 点「查看证据链」后选中的 `clm-011`（第 11/12 条）在 y≈1053 不可见；② 工作台主张列表内点选后滚回顶部。`src/ui/harness.js` 新增 `initClaimJumpReveal()`：捕获阶段记录列表内点击前 `scrollTop`，重渲染后恢复；跳转点击把选中主张滚到面板中部。实测 1440 `clm-011` 选中卡 y 455–535（面板 90–900）、`scrollTop 598`；1024 y 389–469（面板 90–768）、`scrollTop 664`；列表滚到 520 点选第 9 条后保留可视（`same true`）。selftest 新增 `1440-jump-claim-reveal`。新指纹：Harness 792,860 B / 85fa7cdc…9c4e、落地页 39,089 B / 2324a461…4242、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 100/100、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-72 wave-28（2026-12-21）：超宽屏闸门板与阻断摘要限宽——≥1024px 时 `#gateCard`/`#blockerSummary` 全宽，1440 下 1140px（三栏 349px）刚好；1920 时板宽 1554（栏 509）、摘要 1620，2560 时板宽 2194（栏 722）、摘要 2260，摘要「去处理 →」距正文 1500–2100px，三栏被拉成大片空白。`@media (min-width:1024px)` 限制两者 `max-width:1140px;margin-left:auto;margin-right:auto`：1440 及以下不变；1920/2560 实测板宽 1074、栏 349×3、摘要 1140 居中（1920 x=512 / 2560 x=832），粘性吸顶仍与闸门板同宽覆盖。selftest 新增 1920×1080 视口与 `1920-gate-measure-capped`。新指纹：Harness 793,834 B / 2ad86d10…fe7a、落地页 39,089 B / 8ad5540b…345c、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 110/110、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-73 wave-29（2026-12-21）：横屏手机 / 矮视口（高度 ≤600px）紧凑布局——844×390 下顶栏 51 + 阶段区 95 + 闸门条 55 + composer 158 = 359，内容区只剩 31px（空闲态 86px）；667×375 闸门态 13px；320×568 闸门态 125px。`@media (max-height:600px)` 收紧顶栏/阶段区/闸门条、隐藏重复 gate-rail、阶段轨改编号药丸、阻断摘要 `position:static`；composer 隐藏路线说明与右侧辅助行，≥480 宽时输入框与运行/暂停同一行（158→63），<480 时按钮保持下一行，输入框 34px 单行。实测：844×390 空闲 220 / 闸门 178；667×375 空闲 204 / 闸门 162；320×568 空闲 324 / 闸门 256 / composer 103；640 及以上不变。selftest 新增 844×390、320×568 视口与两项断言。新指纹：Harness 796,373 B / f1cf1bb2…ab14、落地页 39,089 B / b863ff77…6b2f、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 130/130、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-74 wave-30（2026-12-21）：矮视口（≤600px 高、≥421 宽）新建/快速画像弹窗底部操作条吸底——844×390 弹窗 318px 高而表单内容 364px，底部「生成基础画像（本地）/ 取消」落在折叠线以下（foot.top 382 > modal.bottom 382），667×375 同样；`@media (max-height:600px) and (min-width:421px)` 让 `#newModal .modal-foot` sticky 吸底（bottom:-16px + 26px 底内边距 + 负外边距对齐 16px 内边距）。实测 844×390 表单/结果态 footer 均吸底可见、主按钮在弹窗内，图表 2 幅无溢出、标题 sticky、关闭可见；667×375 同样；1440/768 footer 仍 static 不变。selftest quick 指标新增 footer 字段，844×390 启用 quick 流程并新增 `844x390-quick-footer-sticky`。新指纹：Harness 797,673 B / 4f46f01c…77d9、落地页 39,089 B / c2f9245e…c56b、云端 169,571 B / 8f3eb01c…d2f3（未变）；验证：harness-ui-selftest 131/131、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-75 wave-31（2026-12-21）：云端工作区审稿发现类别中文化——前端此前直接渲染内部枚举：审稿发现徽标「阻断 · overreach」、决策卡徽标「overreach」、未解决缺口「[blocker/overreach]」；`web/app.js` 新增 `FINDING_CAT_LABEL`（overreach→过度推断、no_evidence→无依据、number_mismatch→数字不一致、citation→引用、limitation→局限、methodology→方法、other→其他）与 `localizeFindingEnums()`（缺口 `[severity/category]` 渲染时映射为 `[阻断 · 过度推断]`，含服务端缺口消息），三处原始枚举输出改为中文；`t29b-web-build.test.js` 新增映射与反原始枚举断言。新指纹：云端 170,330 B / ab7d8141…602a（原 169,571 B / 8f3eb01c…d2f3）、落地页 39,089 B / e5bde8f5…8bed、Harness 797,673 B / 4f46f01c…77d9（未变）；验证：harness-ui-selftest 131/131、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）；线上 /cloud 真实 run 复核通过。
- T-76 wave-32（2026-12-21）：云端工作区可见文案去英文混杂——`web/template.html` 闸门提示「存在 open blocker 不得定稿」→「存在待处理的阻断项时不得定稿」；`web/app.js` 闸门摘要「等待人工 · N 条 open blocker」→「等待人工 · N 条阻断项待处理」、空态「当前没有 open blocker…」→「当前没有待处理的阻断项…」、模型说明「不自动解决 blocker」→「不自动解决阻断项」、模型调用状态「（untrusted advisory）」→「（仅作建议，不可作为证据）」。`scripts/cloud_ui_smoke.mjs` 三处断言同步并实测 42/42；`t29b-web-build.test.js` 新增中文闸门文案与反 `open blocker` / `untrusted advisory` 断言。新指纹：云端 170,369 B / 4c4dc239…050c、落地页 39,089 B / ace798de…cec7、Harness 797,673 B / 4f46f01c…77d9（未变）；验证：cloud_ui_smoke 42/42、harness-ui-selftest 131/131、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-77 wave-33（2026-12-21）：工作台主张详情审稿发现待处理态状态词去重——`.fd-item` 在待处理态同时渲染「建议/阻断」严重级别标签与「待处理 · 建议/待处理 · 阻断」状态标签（如「建议 无依据 待处理 · 建议」）；T-68 只覆盖 `.finding-head` / `.finding-card .fc-top` / `.review-row .rr-top`。`harness.js` 新增 `initFindingDedupe()`（MutationObserver 标记 `data-status="open"/"done"`），`harness.css` 在 open 时隐藏前一个严重级别标签（DOM 文本保留，已处理态保留原严重级别）。实测 1440：严重级别标签 `display:none`、状态标签「待处理 · 建议」可见。selftest 新增 `1440-wb-detail-finding-dedupe`。新指纹：Harness 800,150 B / d76cb177…f484、落地页 39,089 B / 68185fbf…5cc2、云端 170,369 B / 4c4dc239…050c（未变）；验证：harness-ui-selftest 132/132、Node 292/292、g3_material_check --strict 25/25、t30a-materials 静态 20/21（仅已知 P2）。
- T-78 wave-34（2026-12-21）：对话流审稿卡非阻断待处理行状态词去重——T-68 只匹配 `.review-row.blocker .rr-top`，建议级待处理行仍同时显示「建议」与「待处理 · 建议」；`harness.js` 的 `initFindingDedupe()` 现同时标记 `.fd-item` 与 `.review-row`（观察 `#wbPanel` 与 `#streamInner`），`harness.css` 新增 `.review-row[data-status="open"] .rr-top > .tag:not(.f-status){display:none}`；1440 实测 `#reviewCard` 5 行（3 阻断 + 2 建议）严重级别标签全部隐藏、状态标签可见；selftest 新增 `1440-stream-review-advisory-dedupe`（133/133）；Harness 801,104 B / `54fb43df…a854`，落地页 39,089 B / `2865bec3…582e`，云端 170,369 B / `4c4dc239…050c` 未变。
- T-79 wave-35（2026-12-21）：离线 Harness 可见文案去原始枚举与开发术语——审稿发现「主张核验状态为 weak / 主张标为 needs_evidence」、审稿卡说明「open blocker / major/minor / open 披露」、证据卡局限「weak/needs_evidence」、分析表与导出图表脚注「pairwise_complete」均直接渲染内部枚举；`harness.js` 新增 `initCopyPolish()` 对 `#streamInner`/`#wbPanel`/`#exportModal` 可见文本节点做精确短语替换（折叠技术详情/运行轨迹/原文引用/导出 Markdown 保持原样），实测扫描 0 原始枚举命中；selftest 新增 `1440-copy-polish`、`1440-export-chart-copy`（135/135）；Harness 804,220 B / `6f14522b…4d60`，落地页 39,089 B / `4e700c5e…6991`，云端 170,369 B / `4c4dc239…050c` 未变。
- T-80 wave-36（2026-12-21）：云端工作区「02 流式进度」空闲态双徽标重复——`#streamStateChip` 与 `#phaseChip` 在 `reset()`/`renderProgress()` 空闲分支都写「未开始」，1440 与 320 实测并列两枚「未开始」；`web/app.js` 将空闲态阶段徽标改为「阶段：—」（运行中仍为「阶段：ANALYZE / HUMAN_GATE」），`t29b-web-build.test.js` 新增断言；`cloud_ui_smoke` 42/42；云端 170,375 B / `78f42086…2aa5`，落地页 39,089 B / `6d7ef9f3…d36d`，Harness 804,220 B / `6f14522b…4d60` 未变。
- T-81 wave-37（2026-12-21）：云端工作区可见文案去原始枚举（续）——真实云端 run 闸门态全页扫描发现审稿缺口/决定卡消息含 `needs_evidence`、模型状态行含 `cache_hit`、调用留痕含 `advisory · cache_hit`、决定记录含 `actor human:anonymous`；`web/app.js` 新增 `LLM_STATUS_LABEL`/`LLM_PURPOSE_LABEL`/`LLM_REASON_LABEL`/`actorLabel()`，`localizeFindingEnums()` 扩展到审稿消息并应用到 `.fi-message`/`.di-message`；`t29b-web-build.test.js` 新增断言；`cloud_ui_smoke` 42/42；云端 172,040 B / `4372fedc…36ef`，落地页 39,089 B / `acb24468…4f79`，Harness 804,220 B / `6f14522b…4d60` 未变。
- T-82 wave-38（2026-12-21）：云端回放摘要与导出消息中文化——真实 run 完成态（写理由覆盖 1 + 接受修改 2 → 已完成 / 回放一致）发现回放摘要含 `consistent` 与 `checkpoint`、导出消息含原始 ISO 时间、文件卡字节无千分位；`web/app.js` 新增 `REPLAY_STATUS_LABEL`、回放摘要改中文与「检查点」、导出消息用 `fmtTime()`、文件字节 `toLocaleString`；`t29b-web-build.test.js` 新增断言；`cloud_ui_smoke` 42/42；云端 172,285 B / `f76d9a14…cb9d`，落地页 39,089 B / `3e6a3b97…a3ec`，Harness 804,220 B / `6f14522b…4d60` 未变。
- T-83 wave-39（2026-12-21）：云端可见文案去英文残留——静态扫描发现 6 处中英混排：`重置时间以服务端 resetAt 为准`、`草稿不得标 supported`、`Workspace 或 Gate`、`模型调用留痕（llm_calls）`、`不替代 final dossier`、`final dossier 需完成人工闸门后…`；`web/app.js` 改为「重置时间以服务端为准」、草稿不得标「已确认」、「工作区或人工闸门」、「模型调用留痕」、「不替代最终研究档案」、「最终研究档案需完成人工闸门后在完成态导出」；`t29b-web-build.test.js` 新增断言；`cloud_ui_smoke` 42/42；云端 172,280 B / `1aaafa05…3b08`，落地页 39,089 B / `a5452b39…afb1`，Harness 804,220 B / `6f14522b…4d60` 未变。
- T-84 wave-40（2026-12-21）：云端证据卡字段中文化——320 宽真实 run 完成态发现字段「来源 venue」、DOI 行字段名与值重复（`DOI  DOI: …`）、来源说明「title/authors/year/venue/DOI/URL/abstract/…」中英混排；`web/app.js` 改「发表来源 / 未提供发表来源」并去掉 DOI 值重复前缀，`web/template.html` 来源说明改中文字段名；`cloud_ui_smoke` 断言同步（42/42），`t29b-web-build.test.js` 新增断言；320 云端全流程无 dup/subset/overflow、raw:false；云端 172,302 B / `a0fc302b…ba7a`，落地页 39,089 B / `bdb39f65…dfde`，Harness 804,220 B / `6f14522b…4d60` 未变。
- T-85 wave-41（2026-12-21）：离线命令面板 ≤420px 关闭按钮未靠右——`@media (max-width:420px)` 隐藏 `.hp-desc` 后 `.hp-close` 紧贴标题左侧；`harness.css` 给 `.hp-close` 增加 `margin-left:auto`；selftest 全部 10 视口新增 `palette-close-align:<id>`（320×568/320×720 实测 `descShown:false, rightGap:15, closeInRightHalf:true`），共 145/145；Harness 804,240 B / `28bc02dc…4428`，落地页 39,089 B / `e900de9c…56dc`，云端 172,302 B / `a0fc302b…ba7a` 未变。
- T-86 wave-42（2026-12-21）：全站白色极简主题——离线 Harness、云端、G3 落地页由暗色 Obsidian 统一改为白底 `#FFFFFF` / 浅灰 `#FAFAFA` / 细边 `#E6E6EA` / 墨色主按钮 `#18181B` / 次按钮白底细边，移除渐变、光晕与彩色阴影；语义色 `#0F766E` / `#92400E` / `#DC2626`；`color-scheme: light`、`theme-color: #FFFFFF`、白底墨线 favicon。`harness-ui-selftest` 145/145、`cloud_ui_smoke` 42/42、`g3_material_check --strict` 25/25、Node 292/292；云端 184,285 B / `12a997da…b5fb`，Harness 816,295 B / `48b9153d…5baf`，落地页 35,924 B / `acbc809a…b7c2`，legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- T-87 wave-43（2026-12-21）：云端增强并入 Harness 外壳并移除重复离线入口——左侧 244px 科研 Agent 栏（品牌/新建研究/6 角色/页脚）、顶栏 `#cloudTitle` + `CLOUD · HARNESS` + 状态/配额/隐私、8 段流程轨、`#streamInner` 流式卡片、底部 Composer；删除 `#offlineLink`、`.cloud-nav` 与入口离线文案，降级卡不再提供离线出口；`web/app.js` 新增云端 Agent 状态渲染、视图切换与移动端侧栏抽屉。`cloud_ui_smoke` **44/44**（新增 `cloud-harness-shell-entry` / `cloud-harness-shell-workspace`）、`t29b-web-build` 通过、Node 292/292、`g3_material_check --strict` 25/25；云端 211,842 B / `9d895eb2…88e8`，Harness 816,295 B / `48b9153d…5baf` 未变，落地页 35,924 B / `ae76688f…d349`，legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- T-88 wave-44（2026-12-21）：云端右侧工作台（证据 / 轨迹 / 产物）+ 顶栏与界面收敛——`web/template.html` 新增 `#workbench` 抽屉（`#btnWbToggle` + 阻断徽标 `#wbBadge`、三个 `role=tab` 页签 `证据/轨迹/产物` 与计数、空态提示），证据卡 `#sourcesList`、运行轨迹 `#streamLog` + `#unresolvedGaps`、导出文件 `#exportFiles` 收进工作台；中心流式区保留进度摘要、证据入口卡、模型建议、人工闸门与导出操作；顶栏合并为 `CLOUD · HARNESS · 云端增强（P1）` 单一环境徽标并移出匿名 chip 到侧栏页脚；`web/app.js` 新增 `renderWorkbench()` / `openWorkbench()` / `closeWorkbench()` / `syncOverlays()` / `updateWbCounts()`，支持桌面三栏、≤1023 右侧抽屉、Esc 关闭、页签方向键、导出后自动打开「产物」、等待闸门时工作台徽标显示待处理阻断数；`web/styles.css` 追加 `T-88 wave-44 · Cloud workbench` 与窄中心容器查询（工作台展开时闸门自动两栏+决定整行）。`cloud_ui_smoke` **46/46**（新增 `cloud-workbench-tabs-toggle` / `cloud-workbench-live-counts`，导出断言含自动打开产物页签）、`t29b-web-build` 1/1、Node 292/292、`g3_material_check --strict` 25/25、`t30b` exit 0、`t30a --strict --no-network` openP0/P1=0。云端 226,246 B / `831d7931…76a2`，Harness 816,295 B / `48b9153d…5baf` 未变，落地页 35,924 B / `d9261120…cf89`，legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 口径不变：内部自动化 + 真实检索记录，非真人测试；G1 Gate 未签核；结构化 0/0；不写「通用准确率/已通过 L3-L4/无障碍合规」。
