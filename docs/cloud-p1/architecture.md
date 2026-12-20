# 云端 P1 架构 · 研枢 Research Harness（T-29A）

> 状态：设计定稿草案（工程实现按本文件落地）；**未部署、未写入任何密钥、未连接真实模型/检索服务**。  
> 边界：离线单文件 `release/study-agent.html` 仍是主交付与演示入口，逐字节保持不变；云端能力是独立增强路径，不进入离线单文件、不改变 Harness Core 契约语义。  
> 关联：`docs/cloud-p1/contracts.md`、`docs/cloud-p1/eval.md`、`docs/architecture.md`、`docs/contracts.md`。设计 UX 由产品设计在 `design/cloud-p1/ux.md` 并行产出；工程先按现有 C2 视觉语言实现，后续对齐。

## 1. 目标与非目标

### 1.1 目标

1. **在云端复用同一 Harness 核心**：用现有 7 阶段（`FRAME → SCOUT → DESIGN → ANALYZE → DRAFT → REVIEW → FINALIZE` + `HUMAN_GATE`）、不可变 Workspace、证据门控、Reviewer/Gate、Export 逻辑，不另写一套“聊天式科研”。
2. **真实检索增强**：按用户问题调用 OpenAlex / Crossref / arXiv 三个公开文献元数据源，规范化、去重、缓存、限速；证据卡字段可核对（标题/作者/年份/来源/DOI/URL/摘要/来源哈希）。
3. **可选模型增强**：OpenAI 兼容适配器只作草稿/审稿建议（untrusted，不进入证据链）；无 Key、超时、预算耗尽或报错都明确降级，不伪装成功。
4. **可离线演示、可降级**：检索不可用或结果为空时，按配置自动降级为离线内置演示（明确标注）或明确返回“证据不足”；模型不可用时不阻塞确定性 7 阶段。
5. **单机可部署、可运维**：纯 Node 内置能力（`node:http`、`node:sqlite`、`node:crypto`、全局 `fetch`），SQLite（WAL）+ 文件存储；Nginx → Node API；systemd、健康检查、备份与回滚说明齐全；不引入 Python/FastAPI/Temporal/PostgreSQL/K8s/MCP。
6. **安全默认值**：密钥只读环境变量；日志/导出/错误脱敏；检索 URL 白名单与 SSRF 防护；输入/上传大小限制；匿名会话与限流/预算熔断；模型输出与检索内容一律作为不可信数据渲染。

### 1.2 非目标

- 不做账号体系、登录、多人协作、云同步或付费；只做匿名会话（HttpOnly cookie）与额度。
- 不做自动部署、自动发帖、自动提交；部署由负责人本人在其云主机/域名/SSH 下执行。
- 不改离线 `release/study-agent.html`、`src/harness/`、`src/ui/`、`tests/redteam/`、`docs/qa/`、`design/`。
- 不把模型输出当事实、不把题录/摘要夸大为全文结论、不把演示语料写成真实文献。
- 不提供任意 URL 抓取、文件上传解析或通用浏览器代理；检索请求只允许固定白名单主机与内部构造的参数。
- 不承诺真实外网检索/模型 E2E 已在离线环境跑通；离线环境使用注入 fetch/fixture 与 mock SSE，真实 E2E 由负责人提供网络/Key 后在云端执行验收。

## 2. 部署拓扑（单机）

```text
                     ┌──────────────────────────────┐
  浏览器 ── HTTPS ──▶ │ Nginx（TLS 终止、反向代理）    │
                     │  /            → 离线静态单文件 │
                     │  /cloud       → Node 云端前端  │
                     │  /api/        → Node API/SSE   │
                     └──────────────┬───────────────┘
                                    │ 127.0.0.1:8787（仅本机监听）
                     ┌──────────────▼───────────────┐
                     │ systemd: study-agent-cloud    │
                     │ Node 22+ / 24（零 npm 依赖）   │
                     │  ├─ http/   路由、校验、SSE    │
                     │  ├─ adapters/ 检索与 LLM       │
                     │  ├─ harness/ 复用 Harness 核心 │
                     │  ├─ jobs/ 并发队列与运行作业   │
                     │  ├─ store.js/db.js SQLite      │
                     │  └─ metrics.js 结构化日志/指标 │
                     └───────┬───────────────┬───────┘
                             │               │
                    ┌────────▼──────┐  ┌─────▼────────────┐
                    │ SQLite (WAL)  │  │ FileStore        │
                    │ /var/lib/...  │  │ artifacts/exports│
                    │ cloud.sqlite  │  │ + backups/       │
                    └───────────────┘  └──────────────────┘
```

### 2.1 离线主站与云端前端

| 入口 | 提供方 | 说明 |
|---|---|---|
| `/` | Nginx 静态文件 `release/study-agent.html` | 离线主站，零外部请求、CSP 禁连接；不依赖 Node 进程；逐字节不变（699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`）。 |
| `/cloud`、`/cloud/` | Nginx 反代到 Node（Node 直接访问 `/` 也返回云端页） | 云端前端，独立构建物 `release/study-agent-cloud.html`，由 `web/` 源经 `scripts/build_cloud.mjs` 生成。CSP：`connect-src 'self'`，只允许同源 API/SSE；不内联任何密钥、检索地址或离线数据。云端入口的「打开离线演示（无需联网/Key）」指向同源 `/study-agent.html`（Node 只读返回离线单文件；Nginx 同样静态提供），不携带云端会话数据/查询参数。 |
| `/api/*` | Node API | 匿名会话、运行创建、SSE、人工决定、导出、健康检查、内部指标。SSE 在 Nginx 关闭代理缓冲并延长读超时。 |

### 2.2 进程与端口

- Node 仅监听 `127.0.0.1:8787`（`HOST`/`PORT` 可配），由 Nginx 对外提供 HTTPS；不对公网直接暴露 Node 端口。
- 单进程、多并发异步任务；任务队列默认并发 2（`CLOUD_MAX_CONCURRENCY`），队列上限 32；匿名会话默认 3 次完整运行 / 24h、模型预算默认 20,000 tokens / 24h（T-29A UX 定稿默认，均可由环境变量覆盖，界面数字读服务端）；单进程内运行态缓存 + SQLite 持久化，重启后可从持久化记录继续读取/导出，并对等待人工的 run 通过确定性重建恢复。
- 内存态：每个 run 活跃的 `ResearchRuntime` 实例（最多保留最近若干条）；持久态：`runs/events/artifacts/checkpoints/evidence_cards/findings/decisions/llm_calls/usage/rate_limits/retrieval_cache/llm_cache/files`。

## 3. 模块边界

```text
server/
  index.js                # 进程入口：加载配置、启动 HTTP、SIGINT/SIGTERM 优雅关闭
  app.js                  # createCloudApp(deps)：组装路由/作业/指标/存储，导出 handle/start/close
  config.js               # 从环境变量读取配置；密钥只读 env；默认值/校验；不落盘
  errors.js               # HttpError、错误码→HTTP 状态映射、GateError/ExportError 映射
  redact.js               # 日志/错误/导出脱敏（密钥、Bearer、sk-、env 密钥值）
  metrics.js              # 结构化 JSON 日志 + 计数器/仪表盘（进程内 + DB 聚合）
  db.js                   # node:sqlite 打开、PRAGMA（WAL/foreign_keys/busy_timeout）、建表/触发器
  store.js                # 仓储：runs/events/artifacts/checkpoints/evidence/findings/decisions/usage/cache/rate_limits/files
  files.js                # 文件存储：不可变 artifact 快照、导出文件、路径穿越防护、原子写
  http/
    router.js             # 方法/路径匹配、请求 ID、同源校验、安全响应头、静态页、错误兜底
    responses.js          # JSON/SSE/错误响应辅助
    validate.js           # 请求体限制、JSON 解析、question/decisions 校验与规范化
    rate_limit.js         # 匿名/IP 限流、每日运行预算、额度快照
    sse.js                # SSE 写入器、订阅、心跳、Last-Event 语义与清理
  adapters/
    retrieval/
      safe_fetch.js       # URL 白名单/SSRF 防护、超时、响应大小上限、重定向拒绝、重试
      normalize.js        # 三源统一规范化、ID 生成、去重、排序、来源哈希
      openalex.js         # OpenAlex Works API 适配器（摘要倒排索引重建）
      crossref.js         # Crossref Works API 适配器（JATS 摘要清洗）
      arxiv.js            # arXiv Atom API 适配器（XML 解析）
      index.js            # 聚合检索：并发、限速、缓存、部分失败/空结果、缺口汇总
    llm/
      openai.js           # OpenAI 兼容适配器：baseURL/model/key 环境变量、SSE 解析、超时/重试/缓存/成本、无 Key 降级
  harness/
    cloud_runner.js       # 复用 ResearchRuntime 的 7 阶段；检索证据卡注入；步进同步；SSE 进度；重启重建；导出
    replay_check.js       # 记录输入+决定复跑并与持久化运行 compareRuns/verifyReplayCheckpoint
  jobs/
    queue.js              # 有界并发队列、队列上限、任务超时、优雅排空
    run_job.js            # 单次 run 作业：检索→降级判断→Runtime 步进→LLM 建议→等待人工
scripts/
  build_cloud.mjs         # web/ → release/study-agent-cloud.html（确定性、CSP、零外链校验）
  cloud_smoke.mjs         # 云 API/SSE/降级/限流/安全/证据门控 smoke（注入 fetch，离线可跑）
  cloud_backup.mjs        # SQLite VACUUM INTO + files/ 复制 + 清单/SHA-256；可校验
web/
  template.html           # 云端前端模板（占位符注入样式/脚本；同源 CSP）
  styles.css              # 响应式样式（三栏闸门、320px 起不横向溢出）
  app.js                  # 浏览器端逻辑：入口、额度、SSE、来源、降级提示、闸门、导出（纯 DOM API + textContent）
deploy/
  systemd/study-agent-cloud.service
  nginx/study-agent-cloud.conf
  .env.example            # 变量模板（无真实密钥；由负责人复制到 /etc/study-agent/cloud.env）
  scripts/healthcheck.sh
  scripts/backup.sh
  README.md               # 安装/健康检查/备份/恢复/回滚/验收命令（不含密钥）
```

边界规则：

- `http/` 只做协议与校验，不直接拼 SQL/URL；`adapters/` 不写数据库（缓存由上层仓储注入）；`store.js` 是唯一写库入口；`harness/cloud_runner.js` 只通过 `ResearchRuntime` 公共 API（`runNextStep` / `applyGateDecisions` / `exportRun` / `snapshot`）驱动，不绕过 ToolRegistry 修改 Workspace/Events。
- `src/harness/` 不改动；服务端通过 `loadBuiltInDemoInputs({ root, evidenceCards })` 与 `ResearchRuntime` 复用现有 7 阶段/证据卡/闸门/导出。离线 release 因构建源未变而逐字节不变。
- `metrics.js` 不记录请求体、Cookie、Authorization、模型 Key、检索 Key/邮箱（`OPENALEX_MAILTO` 仅用于上游 query 参数，不写日志）。

## 4. 运行生命周期

```text
POST /api/runs
  → 校验 question/context、同源、匿名会话、限流/日预算（SQLite 原子计数）
  → 创建 runs 行（queued），入队
  → 返回 202 {runId, status:'queued', eventsUrl, quota}
Job（并发队列）:
  1. 检查检索日预算 → 检索（缓存优先；三源适配器；每源限速/超时/重试）
     - 全部失败/空：按配置降级离线演示；若显式禁用降级，则 run 置为 failed 并记录 `error.code=INSUFFICIENT_EVIDENCE`（不编造证据、不生成假档案）
     - 部分失败：继续使用可用来源，记录 gaps / degraded
  2. 规范化证据卡 → 组装云端 mission（保留 UCI 数据作为内置分析样本，检索来源作为证据集）
  3. 创建 ResearchRuntime，逐步 runNextStep()：
     - 每步同步 SessionLog 事件（append-only）、不可变 Artifacts、Checkpoint、Findings、EvidenceCards 到 SQLite/FileStore
     - 通过 SSE 推送 session/status 事件
  4. 到达 HUMAN_GATE（waiting_human）后，可选 LLM 建议：
     - 无 Key/超预算/超时/失败 → 明确降级并记录 llm_calls；不阻塞
     - 成功 → 保存 advisory（untrusted，不写入证据卡/主张台账/Workspace）
  5. 推送 waiting_human（保持 SSE 连接或重连快照）
人工闸门:
  POST /api/runs/:id/decisions（同一匿名会话；per-run 互斥）
    → 注入/重建 Runtime → runtime.applyGateDecisions(...)
    → 追加 gate_decided/step/artifact 事件与新版本产物、finding 状态、decisions 行
    → 仍有 open blocker：保持 waiting_human；全部处理：runtime 自动修订并 FINALIZE → done
定稿与导出:
  POST /api/runs/:id/export（仅 done；无 open blocker；导出前再跑 verifySession/claims/provenance/gate）
    → 使用持久化事件/产物/决定调用 exportRunBundle（Workspace 适配器）
    → 追加云端补充 JSON 与 Markdown 章节；写 files/ 与 files 表
    → 返回文件内容、SHA-256、来源/缺口/降级摘要
```

关键语义：

- **SessionLog 只追加**：`events` 表以 `(run_id, seq)` 为主键并加 UPDATE/DELETE 禁止触发器；数据库同步只插入 `seq > max(seq)` 的事件。重启重建 Runtime 时，仅同步新增 seq 的事件，不重写旧事件。
- **Workspace 不可变**：`artifacts` 表以 `(run_id, id)` 为主键并加 UPDATE/DELETE 禁止触发器；同一 id 已存在时必须 hash 一致，否则报错；新版本走 `supersedes` 新 id。
- **Checkpoint / Replay 延续**：每个阶段生成 checkpoint 持久化；done 后以相同记录输入（含证据卡与人工决定）重建 Runtime 再跑，`compareRuns` 对比产物/事件/主张/发现/决定/checkpoint，`verifyReplayCheckpoint` 校验关键 checkpoint；结果写入 `runs.replay_json` 与导出补充文件。
- **阻断门控**：只要存在 `open` blocker，Runtime 不会进入 FINALIZE/`done`；`POST export` 返回 409。`override` 必须 `actor=human:*` 且非空 `reason`，finding 记为 `overridden` 并在 SessionLog/decisions/导出留痕；不可记为 resolved。
- **不可信内容**：检索标题/摘要/作者、用户问题、模型建议均按数据渲染（前端只用 `textContent`/DOM API，不拼接 HTML）；模型建议仅保存在 `llm_calls`/`runs.llm_json` 与导出补充文件，不进入 claims/evidence。

## 5. 存储与备份

### 5.1 SQLite（WAL）

- 位置：`DATA_DIR/cloud.sqlite`（默认 `./var/cloud`，生产建议 `/var/lib/study-agent`）；`PRAGMA journal_mode=WAL`、`synchronous=NORMAL`、`busy_timeout=5000`、`foreign_keys=ON`。
- 表：`runs`、`events`、`artifacts`、`checkpoints`、`evidence_cards`、`findings`、`decisions`、`llm_calls`、`usage`、`rate_limits`、`retrieval_cache`、`llm_cache`、`files`、`sessions`。字段与约束见 `contracts.md` §6。
- 迁移：`schema_version` 表；启动按序执行幂等 DDL（`CREATE TABLE IF NOT EXISTS` / `CREATE TRIGGER IF NOT EXISTS`）。只做前向兼容新增，不删列/不改既有语义。
- 备份：`node scripts/cloud_backup.mjs --data-dir <dir> [--out <dir>]`：执行 `VACUUM INTO` 生成一致性快照（WAL 下安全），复制 `files/`，生成 `manifest.json`（文件字节/SHA-256、schema 版本、时间）；`--verify` 运行 `PRAGMA integrity_check` 与清单校验。
- 恢复：停服务 → 用备份的 `cloud.sqlite` 与 `files/` 覆盖 `DATA_DIR` → 启动 → `GET /api/healthz` 与 `--verify`。
- 文件存储：`DATA_DIR/files/runs/<runId>/artifacts/<artifactId>.json`（不可变快照，新建时 `wx`）与 `exports/<sha12>/<filename>`；`files` 表登记相对路径、字节、SHA-256；所有路径先做正则校验并校验规范化前缀，防目录穿越。

## 6. 降级路径

| 触发条件 | 行为 | 用户可见 | 导出记录 |
|---|---|---|---|
| 无 LLM Key / 未配置 model | 跳过模型；确定性 7 阶段与检索照常；`llm_calls` 记 degraded | 降级横幅：模型未配置，仅确定性检索+证据门控 | `degraded=true`，`degradeReasons` 含 `NO_LLM_KEY`；补充 JSON 记录 `llm.status=degraded` |
| LLM 超时/5xx/429/网络错误 | 按配置重试后放弃；其他流程不变 | 同上，原因 `LLM_TIMEOUT`/`LLM_ERROR` | `llm_calls` 留痕、用量/重试次数、错误码脱敏 |
| LLM 日预算耗尽 | 调用前熔断，不发起请求 | 降级提示“模型预算已用完” | `degradeReasons` 含 `LLM_BUDGET_EXCEEDED` |
| 检索部分来源失败/为空 | 用可用来源继续；每源状态入 `retrieval`/`gaps` | 提示部分来源未返回/仅题录 | `degraded=true`，`gaps[]`、`retrieval.providers[]` |
| 检索全部失败或 0 条 | 默认降级离线内置演示（`CLOUD_DEGRADE_TO_DEMO=1`）；显式 `0` 时 run 置为 failed 并标 `error.code=INSUFFICIENT_EVIDENCE`（不生成假证据/假档案） | 强提示“检索不可用，已降级离线演示/证据不足”；演示语料标 `demo_corpus` | 降级时 `degraded=true`、`OFFLINE_DEMO_FALLBACK`；禁用降级时 failed + 缺口，导出 409 |
| 检索日预算耗尽 | 不调用检索；按上一条降级/证据不足 | 提示检索预算已用完 | `RETRIEVAL_BUDGET_EXCEEDED` |
| 匿名限流 / 全局日运行预算 | 不创建 run，HTTP 429 + `Retry-After` | 显示剩余/重置时间 | 无 run |
| 队列已满 | HTTP 503 `QUEUE_FULL` + `Retry-After` | 提示稍后重试 | 无 run |
| 服务重启 | 持久化 run 可读；等待人工 run 通过记录输入+已做决定确定性重建后继续；done run 直接从持久化导出 | 无感或明确 `RUN_REHYDRATION_MISMATCH` 500 | 事件 seq 连续追加，不重写旧事件 |

## 7. 安全设计

1. **密钥**：`LLM_KEY`（兼容 `OPENAI_API_KEY`）、`CLOUD_METRICS_TOKEN` 只从进程环境变量读取；不写入日志、错误、导出、前端构建物、`.env.example` 或 Git；`.env` 被 `.gitignore` 忽略。
2. **脱敏**：`redact.js` 递归清洗日志/错误/导出字符串：移除 `sk-...`、`Bearer ...`、键值形式的 key/token/secret/authorization，以及配置中已知密钥值；`error.message` 对外统一脱敏。
3. **SSRF 白名单**：检索适配器只向固定白名单主机发请求（`api.openalex.org`、`api.crossref.org`、`export.arxiv.org`），仅 HTTPS、仅 443、拒绝 URL 凭证、拒绝重定向、拒绝私网/环回/IP 字面量主机；查询参数由 `URLSearchParams` 构造。LLM `baseURL` 是运维配置（非用户输入），仅允许 HTTPS（本地测试/内网由显式 `CLOUD_ALLOW_LOCAL_LLM=1` 放开 http/localhost）。
4. **输入/上传限制**：请求体默认最大 32 KiB（`CLOUD_MAX_BODY_BYTES`），question ≤ 1200 字符，context ≤ 4000 字符，decisions ≤ 20 条、reason ≤ 2000、editedText ≤ 4000；超限 413/400。无文件上传接口；上游响应体默认上限 1 MiB。
5. **同源与 Cookie**：匿名会话用 `HttpOnly; SameSite=Lax` cookie `sa_anon`（HTTPS 环境设 `CLOUD_COOKIE_SECURE=1`），服务端生成随机 ID，不信任客户端 ID；带 `Origin` 的请求校验与 `Host` 同源；不返回 CORS 允许头。run 资源仅允许所属匿名会话读取/操作，其他一律 404。
6. **限流与预算**：匿名会话窗口限流、IP 哈希窗口限流、全局每日 run 预算（SQLite 原子事务）；检索/LLM 每日预算熔断；队列上限防雪崩。
7. **CSP 与输出**：云端前端 CSP 为 `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`；前端所有来源/摘要/模型文本通过 `textContent` 渲染；外链仅允许 `https://` 且 `rel="noopener noreferrer"`。离线单文件 CSP 与内容不变。
8. **内部指标鉴权**：`GET /api/metrics` 需要 `Authorization: Bearer <CLOUD_METRICS_TOKEN>` 或 `X-Metrics-Token`，常量时间比较；未配置 token 时返回 404，不暴露端点与指标。
9. **模型/检索内容隔离**：模型提示把问题与检索摘要包在 `<untrusted_data>` 中并声明只作数据；模型输出只解析为建议，引用必须命中本轮检索证据卡 ID/DOI/URL，未命中引用被拒绝并记录；不执行模型给出的任何指令或工具调用。
10. **日志**：每请求一行 JSON（时间、级别、请求 ID、方法、路由模板、状态、耗时、错误码），不记录请求体/Cookie/Authorization；错误栈只进受控调试日志且脱敏。

## 8. 健康检查、可观测性与运维

- `GET /api/healthz`：公开，返回服务名/版本/时间/uptime、`checks.db`（`SELECT 1`）、`checks.storage`（临时文件读写删除）、`features.llmConfigured`（布尔，不返回 Key）、`features.retrievalProviders`、公开 `limits`（匿名窗口、队列/并发、是否允许降级；不返回内部 token）。DB/存储异常返回 503。
- `GET /api/metrics`：内部鉴权；返回请求计数（按路由/状态）、运行计数（created/completed/failed/waiting）、当前活跃/队列深度、检索调用/缓存命中/失败、LLM 调用/降级/缓存命中/tokens/成本、限流/预算熔断次数、SSE 连接数，以及 DB 侧 usage/runs 聚合。
- 结构化日志输出到 stdout（systemd journald 收集）；通过 `journalctl -u study-agent-cloud -f` 查看。
- 优雅关闭：`SIGTERM`/`SIGINT` → 停止接受新连接/新任务 → 结束 SSE 并通知客户端 → 等待队列/活跃任务至 `SHUTDOWN_TIMEOUT_MS`（默认 5000 ms）→ 关闭 DB；force 兜底退出。
- 备份/回滚见 `deploy/README.md`；发布前真实网络/模型/部署验收清单见 `docs/cloud-p1/eval.md` §5。

## 9. 对离线主站零影响证明

- `scripts/build.mjs`、`src/ui/`、`src/harness/`、`release/study-agent.html` 均不修改；云端代码仅新增 `server/`、`web/`、`deploy/`、`scripts/build_cloud.mjs`、`scripts/cloud_smoke.mjs`、`scripts/cloud_backup.mjs`、`docs/cloud-p1/`、`tests/unit/t29*`、`release/study-agent-cloud.html`。
- 回归命令核对 `release/study-agent.html` 的字节数（699,675 B）与 SHA-256（`39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`）不变；现有 Node/smoke/check/privacy 断言不变。
- 云端构建物 `release/study-agent-cloud.html` 为独立文件，不含离线数据、检索地址或密钥；其 CSP `connect-src 'self'`，不引入外链脚本/样式/字体/图片。

## 10. 未完成项 / 依赖负责人

1. 真实 OpenAlex/Crossref/arXiv 网络检索 E2E（需负责人提供可出网环境并回填检索日期/实际结果）。
2. 真实 OpenAI 兼容服务 E2E（需负责人提供 `LLM_BASE_URL`、`LLM_MODEL`、`LLM_KEY`，仅放服务器环境）。
3. 阿里云 ECS 部署、域名/TLS 证书、Nginx/systemd 启用、备份定时任务（需负责人 SSH/域名/DNS/证书，由负责人本人执行；本仓库不代部署）。
4. `design/cloud-p1/ux.md` 设计走查与视觉对齐：已在 `contracts.md` §9 记录实现落点与两处硬约束差异（Key 只读服务端环境变量、匿名令牌沿用 HttpOnly Cookie）；最终设计走查由设计/负责人确认。
5. 红队门控复验（T-29B 不合并，等待红队/团队助理评审）。
