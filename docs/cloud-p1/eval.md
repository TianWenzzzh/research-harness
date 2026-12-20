# 云端 P1 评测与验收矩阵 · 研枢 Research Harness（T-29A）

> 状态：评测设计（T-29B 离线验收按此执行；**本轮未连接真实外网检索/真实模型/云主机**）。  
> 原则：不编造检索结果、不伪造引用、不把 mock/fixture 说成真实 E2E；真实网络/模型/部署项由负责人提供网络/Key/SSH 后在云端验收并回填“实际检索日期/结果/证据卡 ID/截图/命令输出”。

## 1. 公开可核验问题集（设计用例）

以下问题均可由公开元数据源（OpenAlex / Crossref / arXiv）或仓库已核对来源核验；`来源与日期` 列中“仓库已核对”表示来源已在仓库文档/来源清单中出现并记录访问日期（2026-12-16），不代表本轮重新联网检索；`计划检索日期` 为本轮实现验收日 2026-12-20，真实执行时须记录实际 UTC 时间与返回的前 N 条记录（不得只写模型摘要）。

| # | 公开可核验问题（用于 `POST /api/runs` 的 question） | 预期可核对来源（公开标识） | 来源/检索日期口径 | 验收重点 |
|---|---|---|---|---|
| E1 | 在葡萄牙两所中学的数学课程学生数据中，哪些因素与最终数学成绩（G3）存在关联？ | UCI Machine Learning Repository, Student Performance（数学课程 `student-mat.csv`，DOI `10.24432/C5TG7T`） | 仓库 `public-samples/uci-student-performance.source.json` 已校验，访问日期 2026-12-16；计划检索日期 2026-12-20 | 内置数据统计 n=395、相关/分组均值、无因果表述；检索来源或离线降级标注清晰 |
| E2 | PaperQA2 如何把科学文献问答拆成检索、证据聚合与回答生成？ | arXiv `2409.13740`（*Language agents achieve superhuman synthesis of scientific knowledge*）；<https://arxiv.org/html/2409.13740> | 仓库 `docs/research/harness-landscape-20261216.md` 记录访问日期 2026-12-16；计划检索日期 2026-12-20 | arXiv 适配器规范化 title/authors/year/abstract/URL；模型生成的额外引用若不在检索结果必须被拒绝 |
| E3 | STORM 如何通过多视角提问与检索来源生成类维基条目？其局限是什么？ | arXiv `2402.14207`；ACL Anthology `2024.naacl-long.347`；<https://aclanthology.org/2024.naacl-long.347.pdf> | 仓库 `docs/research/harness-landscape-20261216.md` 记录访问日期 2026-12-16；计划检索日期 2026-12-20 | 多源去重/合并；模型建议仅作草稿，不进入 claims；摘要不存在时标 `title_only`/缺口 |
| E4 | Google Co-Scientist 的假设生成、评审与排序流程在公开预印本中如何描述？ | arXiv `2502.18864`（*Towards an AI co-scientist*）；<https://arxiv.org/pdf/2502.18864> | 仓库 `docs/research/harness-landscape-20261216.md` 记录访问日期 2026-12-16；计划检索日期 2026-12-20 | 真实检索结果字段可核对；无结果/上游失败时不编造论文 |
| E5 | 学习时间（studytime）与数学最终成绩（G3）在观察性数据中的关联应如何表述才不构成因果推断？ | UCI Student Performance（同上 DOI）＋ 必要时 OpenAlex/Crossref 检索“study time academic performance observational” | 数据来源已核对（2026-12-16）；文献检索计划日期 2026-12-20，真实检索时须回填实际返回记录 | Reviewer 必须拦截“直接提高/决定/主要原因”等过度推断；人工必须处理后才能定稿 |
| E6 | Agent harness 的 session 为什么应是 append-only 日志，并能从 session 重建运行？ | Anthropic *Scaling Managed Agents*（2026-04-08）<https://www.anthropic.com/research/managed-agents>；arXiv `2605.26112` / `2608.11274` | 仓库 `docs/research/harness-landscape-20261216.md` 记录访问日期 2026-12-16；计划检索日期 2026-12-20 | 非 UCI 领域问题时 Runtime 明确标注内置数据不支持（不伪装回答）；session 事件只追加、回放一致 |
| E7 | 证据门控（evidence-gated）为什么需要运行时契约而非只靠模型自检？ | arXiv `2608.11274`（*Agent Safety Should Be a Runtime Contract*）；<https://arxiv.org/pdf/2608.11274> | 同上，访问日期 2026-12-16；计划检索日期 2026-12-20 | 无 Key/模型失败时仍走确定性 7 阶段；blocker 未清不能导出；模型建议不改变 Gate |

> 说明：E1–E7 为**设计用例**。本轮 T-29B 在离线沙箱执行时，真实网络/Key 不可用，使用 fixture 模拟 OpenAlex/Crossref/arXiv 响应与 mock SSE；因此不得在 PR/对外材料中声称“已真实检索上述来源”或“已真实调用某模型”。真实云端验收时逐条填写：实际检索 UTC 时间、各 provider HTTP 状态、返回条数、证据卡 ID、DOI/URL 核对结果、是否有降级/缺口。

## 2. 离线矩阵 / 验收矩阵

| 维度 | 用例/断言 | 期望 | 自动化落点 | 本轮状态（2026-12-20） |
|---|---|---|---|---|
| 离线主站不变 | `release/study-agent.html` 字节数/SHA-256、零外链、CSP 禁连接、现有 Node/smoke/check/privacy | 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` 逐字节不变；所有既有断言保持通过 | `tests/unit/t29b-web-build.test.js`、现有全套测试、`scripts/release_smoke.mjs` | 已跑：离线 73/73、指纹不变；Node 全量 288/288 |
| 云端前端独立 | `scripts/build_cloud.mjs` 两次构建同哈希；CSP `connect-src 'self'`；无外链脚本/样式/字体/图片；无 Keys/检索地址/离线数据（仅 `https://doi.org/` 由 DOI 数据构造） | 确定性输出 `release/study-agent-cloud.html`；无 `node:`/`require(`；所有来源/模型文本 `textContent` 渲染；沿用 tokens 1.7.0 | `tests/unit/t29b-web-build.test.js`、`scripts/cloud_ui_smoke.mjs` | 已跑：构建确定性/CSP/离线不变通过 |
| **云端 UX 设计对齐（T-29A）** | 入口徽标/副标/联网提示/主次操作；Key 弹窗 password/不回显/焦点陷阱/返回；`剩余 x/3 次` + `模型预算 x/20k tokens` progressbar；隐私三处；仅 seq 驱动流式/断线重连 1-2-4s 最多 3 次/去重；证据卡全字段与缺失文案/外链 rel+aria；缺口三处同源；模型 `模型建议，非证据` + `role=note`；四类降级卡（无 Key/检索空/预算耗尽/上游 5xx·超时）+ ≥2 出口 + 技术详情 + 焦点；三栏闸门/三动作/override 文案；1440 三栏、1024–1199 两栏+决定整行、768/320 单列与首动作阈值、320×640 入口首屏 | 真实 Chrome/CDP（fixture）逐项通过；界面数字读服务端；不显示成功/绿色完成/「全部通过」；无密钥泄漏/无 localStorage | `scripts/cloud_ui_smoke.mjs`、`tests/unit/t29b-web-build.test.js` | 已跑（fixture：42 项通过；真实外网/模型未跑） |
| 三源规范化 | OpenAlex 摘要倒排索引重建；Crossref JATS 清洗；arXiv Atom 解析；title/authors/year/venue/DOI/URL/abstract/source/sourceHash 完整 | 字段不编造；空字段保持空并标限制；ID 合法且确定性 | `tests/unit/t29b-retrieval.test.js`（fixture） | 已跑（fixture） |
| 去重/缓存/限速/超时/空结果 | 跨源同 DOI 合并；二次同查询命中缓存不重复 fetch；超时/重试；慢源不拖垮其他源；全空不补卡片 |  `deduped/alsoIn` 正确；缓存命中计数正确；部分失败 `RETRIEVAL_PARTIAL`；全空走降级/证据不足 | `tests/unit/t29b-retrieval.test.js`、`scripts/cloud_smoke.mjs` | 已跑（fixture） |
| SSRF/安全 | 非白名单主机、http、用户名密码 URL、重定向、超大体、IP 字面量/私网主机被拒 | 抛 `SSRF_BLOCKED`/`RESPONSE_TOO_LARGE`/`REDIRECT_BLOCKED` 等，不发起危险请求 | `tests/unit/t29b-retrieval.test.js`、`scripts/cloud_smoke.mjs` | 已跑 |
| 模型适配器 | mock SSE 增量拼接；429/5xx/超时重试；缓存命中；无 Key 降级；预算熔断；输出引用校验 | 流式正确；错误码/attempts/成本/token 留痕；无 Key 不发请求；未知引用被拒绝；日志/错误无密钥 | `tests/unit/t29b-llm.test.js` | 已跑（mock SSE） |
| 证据门控/反幻觉 | fixture 返回真实样式来源；模型建议附假 DOI/未知 ev ID；`override` 缺理由/非 human；有 open blocker 导出 | 假引用被拒/丢弃；缺理由/非 human 400；open blocker 时 `POST export` 409；override 记 `overridden` 并含理由/事件/导出 | `tests/unit/t29b-server.test.js`、`scripts/cloud_smoke.mjs`、`scripts/cloud_ui_smoke.mjs` | 已跑（fixture） |
| 降级路径 | 检索失败/空 → 离线演示并标 `degraded`/`OFFLINE_DEMO_FALLBACK`；关闭降级 → run failed `INSUFFICIENT_EVIDENCE`；无 Key/LLM 错误/超预算 → `LLM_*`；检索预算耗尽 | 不伪装成功；UI/GET/导出/SSE 一致显示原因与缺口；离线演示卡标 `demo_corpus`；禁用降级时不生成假证据/假档案 | `tests/unit/t29b-server.test.js`、`scripts/cloud_smoke.mjs`、`scripts/cloud_ui_smoke.mjs` | 已跑（四类降级卡 Chrome fixture 通过） |
| 限流/预算/并发 | 匿名窗口限流第 N+1 次 429（默认 3 次/24h）；模型预算 20k tokens/24h；不同匿名会话独立；全局日预算；队列并发上限与 `QUEUE_FULL`；输入体/token 上限 | 429 带 `Retry-After`/剩余额度；不创建 run；并发 ≤ 配置；超限 413/503 | `tests/unit/t29b-server.test.js`、`tests/unit/t29b-queue.test.js`、`scripts/cloud_smoke.mjs`、`scripts/cloud_ui_smoke.mjs` | 已跑 |
| 证据卡真实性/导出 | `POST export` 输出 `research-dossier.md`/`run-bundle.json`/`cloud-supplement.json`；检查来源表含 DOI/URL/摘要哈希；真实检索来源不被离线演示数据覆盖；`unresolvedGaps` 同源 | 导出前独立校验通过；真实来源/缺口/降级/模型 untrusted 声明齐全；文件落盘且 `files` 表/哈希一致；重复导出幂等 | `tests/unit/t29b-server.test.js`、`scripts/cloud_smoke.mjs`、`scripts/cloud_ui_smoke.mjs` | 已跑（fixture） |
| 持久化/重启/回放 | 关闭并重建服务（同一 `DATA_DIR`）后读取 run、追加决定、导出；SSE 断线重连；`compareRuns` 一致；`events`/`artifacts` 触发器拒绝 UPDATE/DELETE | 旧事件不重写、seq 连续；重建后决定可推进到 done；重连按 seq 去重；回放 `consistent`；直接篡改 DB 被触发器拒绝 | `tests/unit/t29b-server.test.js`、`scripts/cloud_ui_smoke.mjs` | 已跑（Node + Chrome 重启/重连 fixture） |
| 健康/指标/脱敏 | `/api/healthz` 公开无敏感；`/api/metrics` 无 token 404/错误 401/正确 200；日志/错误不含密钥/Authorization；优雅关闭 | 状态与计数正确；关闭时 SSE 结束、DB 关闭；无敏感泄露 | `tests/unit/t29b-server.test.js`、`scripts/cloud_smoke.mjs`、`scripts/cloud_ui_smoke.mjs` | 已跑 |
| 部署物 | systemd/nginx/`.env.example`/healthcheck/backup/README；无真实密钥；不代部署 | 文件存在、语法静态检查通过、env 模板仅占位符；文档写清部署/备份/恢复/回滚/健康检查与负责人职责 | `tests/unit/t29b-deploy.test.js` | 已跑 |
| 真实外网检索 E2E | 在可出网 ECS/本地环境实际调用 OpenAlex/Crossref/arXiv 各至少 1 次并记录日期/响应/证据卡 | 真实响应可核对；失败则按降级路径记录，不编造 | 负责人执行；命令与结果回填到 PR/验收记录 | **未跑（离线沙箱无外网/未提供 Key）** |
| 真实模型 E2E | 配置 `LLM_BASE_URL`/`LLM_MODEL`/`LLM_KEY` 后实际流式调用并验证 untrusted/成本/超时 | 成功或明确降级；日志无 Key | 负责人执行；结果回填 | **未跑（无 Key）** |
| 阿里云 ECS 部署 | systemd + Nginx + 域名/TLS + 备份定时；`healthz`/smoke 通过 | 由负责人本人按 `deploy/README.md` 执行并留存命令输出 | 负责人执行 | **未执行（不代部署）** |

## 3. 自动化验证命令（离线可跑）

```bash
# 文档/离线/构建/合约
node --test "tests/unit/t29a-cloud-docs.test.js" "tests/unit/t29b-*.test.js"

# 云 smoke（注入 fixture；不访问真实外网/模型）
node scripts/cloud_smoke.mjs

# 云端前端真实 Chrome 验收（注入 fixture；需本机 Chrome/Chromium）
node scripts/cloud_ui_smoke.mjs

# 现有全量（不得回退）
node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
node scripts/check.mjs
node scripts/privacy_scan.mjs
node scripts/release_smoke.mjs

# 离线指纹核对（期望 699,675 与 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba）
wc -c release/study-agent.html
sha256sum release/study-agent.html
```

## 4. 证据与口径要求

- 任何“通过”必须附实际命令输出/文件路径；本轮真实检索/模型/部署未跑时明确写“未跑”，不把 fixture/mock 当真实 E2E。
- 不宣称“准确率/效率提升/首创/第一/保证”等无证据数字；检索返回条数、耗时、成本仅在真实运行后按实测填写。
- 外部来源只引用元数据与摘要片段（注明 provider/DOI/URL/年份/摘要哈希）；不编造全文结论、不把预印本/厂商博客当同行评审定论。
- 证据卡类别严格区分：`real_public`（真实公开来源）、`demo_corpus`（离线演示语料）；离线降级复用的内置证据卡统一重标 `demo_corpus`（含 `ev-001`/`ev-002`/`ev-003`），不保留/提升为真实来源，相关主张不得为 `supported`。
- 模型建议永远标 `untrusted/advisoryOnly`，不进入 claims/evidence，不改变 Reviewer finding 或 Gate 状态。
- 隐私：不提交真实姓名/手机号/学号/Session ID/密钥；日志与导出已脱敏。

## 5. 真实云端验收清单（待负责人执行，不代操作）

1. 环境：Node 22/24（确认 `node:sqlite` 可用）、可出网、仅本机监听 Node 端口；`/var/lib/study-agent` 可写。
2. 配置：由负责人在服务器 `/etc/study-agent/cloud.env` 填入真实 `LLM_BASE_URL`/`LLM_MODEL`/`LLM_KEY`/`CLOUD_METRICS_TOKEN` 等（不入库、不发群、不贴 PR）；`.env` 权限 600。
3. 启动：`systemctl enable --now study-agent-cloud`；`curl -fsS https://<域名>/api/healthz`。
4. 真实检索验收：依次跑 E1–E7，记录问题、UTC 时间、provider 状态、返回条数、证据卡 DOI/URL/年份/摘要哈希、是否有 `title_only`/缺口/降级；逐条核对来源可公开访问。
5. 真实模型验收：配置 Key 后重跑 1 个问题，核对 SSE 进度、模型建议仅作 advisory、未知引用被拒绝、`llm_calls` 用量/成本留痕、日志/导出无 Key。
6. 证据门控验收：至少 1 次 `override`（带理由）与 1 次 `accept_fix`；确认 open blocker 时导出 409，完成后导出三文件且哈希/来源/降级一致。
7. 限流/预算/安全：触发 429、队列满 503、超大请求 413、跨源 403、metrics 未授权 401/未配置 404；检查 DB 触发器拒绝 UPDATE/DELETE。
8. 备份/回滚：执行 `scripts/cloud_backup.mjs --verify`；按 `deploy/README.md` 演练回滚（停服务→切换上一版本 release/代码→重启→healthz/smoke），记录实际命令输出。
9. 结果回填：在 PR/验收记录写明真实日期、版本/commit、命令输出、未解决缺口；不把尚未执行的项勾成通过。
