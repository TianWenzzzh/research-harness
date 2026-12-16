# 研伴 RepoWiki 知识库分析 · 可作为新一代「研枢」基座的要素

> 分析日期：2026-12-16  
> 来源：负责人上传的 `研伴_RepoWiki知识库_20261201.zip`（1,711,485 字节；导出时间 `2026-12-01T11:34:11Z`；解压后 284 个文件 / 4,543,481 字节；只读副本位于本地 `private/yanban-wiki-20261201/repowiki`，被 `.gitignore` 排除，不入公开仓库）。  
> 方法：通读根知识卡与 `_index.yaml`，精读 Leader / Partner / Companion / WebUI / 测试等关键知识卡与 `项目概览.md`、`Web工作区.md` 等正文。  
> 边界：以下“研伴做法”来自 **RepoWiki 的描述**，本次没有对照旧仓库 `code/yanban` 源码逐条复核；知识库生成于 2026-12-01，可能与实际 HEAD 有漂移。所有数字/行为在复用到新项目前都需重新验证。

## 1. 研伴是什么（事实清单）

研伴（Yanban）是面向 AIC 智能体互联竞赛的科研协作多智能体系统，外加 MCP↔AIP/A2A 协议适配网关与 ACPs/ACPs v2.2.0 参考实现（GB/Z 185 口径），方向是“平台 + 协议互通 + 可观测基础设施”：

| 层次 | 组成（知识库描述） | 出处（`repowiki/...`） |
|---|---|---|
| 入口与编排 | Leader（8041）/ Orchestrator：SOP 或 LLM 计划分解 → 全并行或 DAG 拓扑执行 → AIP 远程任务轮询（`AwaitingInput` 自动补参）→ 聚合报告 → 可选质量门控审阅迭代 | `zh/content/核心组件/Leader编排系统.md` L21–28、L123–160 |
| 专业 Partner | 文献检索（8031）、实验设计（8032）、数据分析（8033）、论文写作（8034）、模拟审稿（8035）；统一基类 / skill 执行 `(text, state) -> output`、FastAPI 应用工厂、注册表、AMP 日志与心跳 | `zh/content/核心组件/Partner基类框架.md` L28–32、L94–120 |
| 协议与网关 | MCP↔AIP 网关（8021）：AIP Partner 面、MCP→Skill 翻译、A2A 服务面、上游 MCP 注册表；ACPs 基础设施（CA/Registry/Discovery/Monitor/SDK） | `zh/content/项目概览.md` L52–117；`knowledge/zh/.../MCP↔AIP_A2A 协议适配网关/架构设计.md` |
| 伙伴核心平台（Companion） | 研究意图认知层、记忆系统（SQLite + events + TF-IDF）、文献检索与 PDF 解析、对话流程/意图状态机、API/工具表/存储、插件、分享订阅 | `knowledge/zh/.../Yanban Companion 研伴伙伴核心平台/` 各 `架构设计.md` |
| 工作台 WebUI | Vite + React + Tailwind；六页：Companion / Workbench / TaskHistory / DataOverview / ProtocolDemo / Settings；`src/api.ts` 定义 `PlanStage`/`SubResult`/`GateRound`/`QualityGate`/`TaskDetail` | `knowledge/zh/.../yanban WebUI 前端（Vite + React + Tailwind）/架构设计.md`；`zh/content/Web工作区.md` L83–99 |
| 测试与运维 | pytest 在线 E2E（`@pytest.mark.live`，服务不可用 skip）+ 离线单元（monkeypatch `httpx` 抛 `OfflineRequest` 强制禁网）；Docker Compose、多端口服务、版本化测试（r309/r312 等） | `knowledge/zh/.../Yanban E2E 与业务单元测试套件/架构设计.md`；`zh/content/项目概览.md` |

## 2. 值得借鉴的 12 个基座要素（保留 / 改造 / 舍弃）

| # | 研伴做法（出处） | 对研枢的映射 | 决策 |
|---|---|---|---|
| R1 | **任务状态机 + DAG 编排**：Leader 维护 Accepted/Working/AwaitingInput/AwaitingCompletion/Completed 语义并映射 pending/failed/unknown；计划含 `depends` 时可拓扑执行（`Leader编排系统.md` L123–160、L169–180） | `src/harness/graph.js` + `runtime.js`：Mission 阶段图、Step 状态、DAG 依赖、超时/失败/等待人工、事件记录 | **保留并简化**：不接 AIP；增加 append-only 事件与 Gate 暂停/恢复 |
| R2 | **质量门控闭环**：`GateRound`（round/verdict/revised/review_summary）+ `QualityGate`（enabled/rounds/final_verdict）；聚合后可按轮审阅修订（`Web工作区.md` L83–99；`Leader编排系统.md` L130） | `verifier.js` + `gates.js`：Reviewer 输出 finding（blocker/major/minor），Verifier 机械校验，人工 Gate 决定；导入定稿前必须清零 blocker 或被显式 override | **改造为证据门控**：不是“LLM 自评再改一版”，而是 claim-evidence/数字一致性/类别标注的确定性校验 + 人工决定留痕；轮次设上限 |
| R3 | **统一角色/技能契约**：Partner 基类标准化 skill 执行 `(text, state) -> output`、统一注册与审计（`Partner基类框架.md` L28–32、L94–120） | `agents.js`：每个角色 = 目标 + 输入契约 + 工具白名单 + 输出契约；无 FastAPI/网络要求，纯 JS 执行器 | **保留并强类型化**：输入/输出都必须是 `docs/contracts.md` 的对象；确定性演示模式同契约可跑 |
| R4 | **工具表运行期对账**：`api/tools.py` 用 `SPEC` 表声明工具并由 `build()` 与 router 路由对账，端点缺失/重名/多出未声明端点直接抛 `LookupError`，杜绝“声明与实际漂移”（`研伴 Companion 基础设施（API 路由·工具表·SQLite 存储）/架构设计.md`） | `tools.js`：`register()` 声明 name/inputSchema/outputSchema/handler/scope/deterministic；`verifyRegistry()` 启动自检（缺实现、重名、角色白名单引用不存在工具均失败）；单测覆盖 | **直接借鉴**：这是“Harness 自证不漂移”的好机制，且零依赖可实现 |
| R5 | **研究意图分层模型**：`ResearchIntent` 含 UserBackground/PublicationGoal/PaperPreferences/ResearchConstraints；`missing_fields()`、加权 `confidence`、点号路径增量合并 `apply_update()`；`extractor.py` 规则通道优先、LLM 兜底且可 `LLM_MOCK=1` 关闭（`研究意图认知层.../架构设计.md`） | `mission.js` / `frame` 阶段：Mission 有 question/scope/nonGoals/inputs/constraints；缺项列 `missingFields`、置信度不伪造；内置澄清规则优先；模型仅可选增强且可 mock | **保留并改造**：面向学生研究任务的“任务简报”模型；所有缺项显式呈现，不编造默认研究目标 |
| R6 | **对话/项目有限状态机**：`DISCOVER→CLARIFY→FORMULATE→SEARCH→SCREEN→READ→REFINE→DELIVER`，`can_transition`/`TRANSITIONS` 校验合法转移；`commitments` 写 `events(kind="commitment")`、用保守正则匹配学生原话推进状态，禁止模型推断；`refine.py` 对未接地句子只做一轮受控子查询并用 `grounding_report` 复判（`对话核心流程与意图状态机/架构设计.md`） | `graph.js` 的 Mission 阶段枚举与合法转移表（`FRAME→SCOUT→DESIGN→ANALYZE→DRAFT→REVIEW→HUMAN_GATE→FINALIZE`）；状态推进由 Runtime 与用户显式操作决定，不由模型自由跳转；Reviewer 发现未接地 claim 时最多一次受控补证（P1） | **核心保留**：这是“Harness 控制流程而非模型控制流程”的精髓；适配为阶段机而非聊天状态机 |
| R7 | **事件可追溯的记忆层**：所有记忆/交互经 `db.write_event` 写入 `events` 并带来源标签（`SOURCE_WHO`/`SOURCE_TAG`/`ROLE_TAG`）；episodic/paper/project/user memory 分域；TF-IDF retriever 输出带分数与出处片段；只读快照分享有 token（`记忆系统.../架构设计.md`） | `session.js`：单一 append-only SessionLog（每条事件带 seq/type/actor/source/payload/at）；Workspace 只由事件+产物派生；证据/上下文检索先做确定性关键词/评分并可复算；导出 RunBundle 作为“可分享快照”（不上传服务端） | **保留理念、替换实现**：不引 SQLite/MySQL/TF-IDF 服务；纯内存/JSON 事件日志 + 可复算检索；隐私默认不上传 |
| R8 | **动笔前只问两颗关键问题**：`report_brief.py` 的 `QUESTIONS` 元数据 + `effect` 写入 `intent.extra` 影响后续提示（`对话核心流程.../架构设计.md`） | Frame 阶段的门控：在开始跑演示/用户任务前最多问 2 个真正影响产出的问题（如研究对象/因变量/可用数据），并把回答写入 Mission；不堆问卷 | **只借“少而关键 + 有效果”**：用于任务简报，不做多轮聊天问卷 |
| R9 | **接地/回炉机制**：`evidence.grounding_report` 复判未接地句子，只做一轮受控子查询（`对话核心流程.../架构设计.md`） | `verifier.js` + Reviewer：Claim 必须有 evidenceIds/artifactId 或显式 `needs_evidence/unsupported`；数字 claim 对照 Analysis 产物；blocker 未解决不得定稿；补证动作记录事件且不静默改写 | **保留并升级为 claim 台账**：从“句子接地”升级到逐条 claim + 证据类别 + 人工 override 留痕 |
| R10 | **文献 provider 抽象与 PDF 生命周期**：`PaperProvider` 基类统一熔断/节流/缓存/失败统计；Crossref/arXiv/OpenAlex/Semantic Scholar/Unpaywall 归一化、去重、打分；PDF 下载/解析/问答（`文献检索与论文下载解析/架构设计.md`） | P0 不联网：用冻结的演示语料/数据（来源、许可证、哈希逐项校验）；定义 `EvidenceSource` 适配器接口，P1 可接外部 provider；PDF/联网检索不进入首版必需路径 | **降级为 P1/接口预留**：避免公共 Demo 依赖外网/Key；保留 provider 归一化/失败统计思想到未来的可选采集工具 |
| R11 | **工作区数据模型与单源状态标签**：`PlanStage`（partner/input/depends）、`SubResult`（state/duration_ms/rpc_calls/error/source/stage_key）、`GateRound`、`QualityGate`、`TaskDetail`；`constants.ts` 把状态归并为 pending/running/done/failed/awaiting 五类，文案集中管理；请求带 `AbortSignal` 防止旧轮询污染（`Web工作区.md` L75–118） | UI 视图模型：`PhaseView`（id/status/artifacts）、`ArtifactCard`、`ClaimTrace`、`ReviewRound`、`GateCard`、`RunTrace`；状态语义/文案集中一处；所有状态从 harness 读取，不在 UI 写死逻辑 | **保留数据驱动思想、重做界面**：不复用 React/Tailwind/六页；用一个面向学生的研究驾驶舱（阶段轨 + 产物画布 + 证据/主张追踪 + 闸门 + 轨迹/回放） |
| R12 | **测试隔离纪律**：在线 E2E 全部 `@pytest.mark.live` 默认跳过；离线单元用 monkeypatch 让网络请求抛 `OfflineRequest` 强制禁网；按能力域拆测试并保留版本回归（`Yanban E2E 与业务单元测试套件/架构设计.md`） | `tests/unit`、`tests/redteam` 全部离线可跑；真实 Chrome 验收独立脚本；在测试里检测运行期无 fetch/XHR/外部依赖；构建产物加 CSP `default-src 'none'`（沿用上一项目经验） | **直接借鉴并本机化**：Node 内置测试 + CDP；不需要 pytest 环境 |

## 3. 明确舍弃或降级的部分（不搬进研枢 P0）

| 研伴组件/做法 | 为什么不在首版照搬 | 研枢处理 |
|---|---|---|
| AIP / ACPs v2.2.0 / AMP 协议栈、CA/Registry/Discovery/Monitor、身份/EAB/ATR | 协议与治理基础设施很完整，但与学生“从问题到研究档案”的直接价值距离远；学习和评审成本高 | 不进入 P0；在 Brief 里承认它是旧项目经验，不作为差异点堆砌 |
| MCP↔AIP/A2A 双面网关（8021） | 面向平台互通与生态，不是首版科研闭环必需；多协议边界会吞掉 9 天研发预算 | 舍弃；P2 以后如需开放工具生态再评估 |
| 多微服务（Leader 8041 + 5 个 Partner 8031–8035 + 网关）+ Docker Compose + 多上游 provider/Key | 本地/公开演示依赖多进程与外部模型/网络 Key，启动与失败面大；学生用户与评委更关心打开就能用 | 改为“内核纯 JS + 单工作台 + 内置冻结演示”，零外部依赖可跑；模型与外部数据源做可选适配器 |
| React/Vite/Tailwind 六页大 WebUI + 依赖 npm 安装 | 本机 npm 环境不稳定；功能堆叠（协议 Demo、设置、数据概览等）分散主线；静态单文件部署更稳 | 单工作台（阶段轨/产物/证据/闸门/轨迹）+ 零依赖构建/测试 |
| 分享 token 订阅、用户画像长期记忆、完整账号体系 | 涉及隐私与持久化风险；学生单次任务不需要 | 不持久化用户文本；仅在本地内存运行并可显式导出；P2 再评估 |
| 把最终报告交给 LLM 聚合、质量门控依赖 LLM 自评 | 可解释性弱、证据不可核、评测难复现 | Reviewer/Verifier 以确定性校验为主、模型为可选；证据门控 + 人工 Gate |

## 4. 研伴的复杂度与教训（从知识库可见）

1. **多模块、多入口、多端口**：根仓库同时包含多个 `yanban-*` 变体、网关、ACPs 社区实现、测试与交付归档（`knowledge/zh/_index.yaml`；`zh/content/项目概览.md` L52–58）；对参赛是工程体量证明，但上手、排障、演示成本高。
2. **协议/合规叙事压倒用户价值叙事**：知识库里大量篇幅在 AIP/AMP/ACS/发现/审计/网关；学生与 TRAE 学习科研评委更先问“它能帮我做什么、现在进行到哪、我该信哪一步”。新项目要把“5 秒看懂 + 60 秒跑通 + 每一步有依据”放第一。
3. **外部依赖与离线演示矛盾**：文献 provider 依赖 Crossref/arXiv/OpenAlex 等网络与上游模型；尽管测试做了离线 mock，真实演示仍受网络/Key/限流影响。研枢内置演示必须离线确定性可跑，模型增强仅 P1。
4. **状态与记忆分散**：意图、对话状态、workspace 数据、events 分属 Companion/SQLite/Leader，跨模块一致性靠工程纪律。研枢采用一个 append-only SessionLog + 类型化 Artifact Workspace，所有状态/产物从同一事件流派生，回放更简单。
5. **测试很扎实但重**：多代测试文件（r309/r312 等）、live/offline 两套；新项目保留“强制离线、拒绝网络”的纪律，但用 Node 内置测试 + 少量清晰的契约测试，避免版本后缀蔓延。
6. **从“任务流水线”到“科研协作”还差一层**：研伴的 `PlanStage/SubResult` 以服务调用为中心，最终报告仍偏聚合；研枢要把中心换成“研究问题—证据—主张—审稿—人工决定—档案”的对象模型，让 UI 与导出都围绕可核对的 claim 展开。

> 注：知识卡里提到对话存储为 MySQL 而其他材料多处为 SQLite，可能是文档漂移；这提醒我们“以代码与可执行测试为准”，本次未据此下缺陷结论。

## 5. 研枢基座蓝图 v0.2（将上述要素落成设计）

在 `docs/architecture.md` 原有的 Harness Core 上新增/强化以下组件（实现前先写契约测试）：

1. **SessionLog（append-only 事件日志）**：记录每个 `run/step/tool/artifact/finding/gate/decision/model` 事件；`seq` 严格递增；是“会话/运行事实”的唯一来源。Context Window 只是 SessionLog 的一个切片视图（借鉴 Anthropic Managed Agents 的“session 不是上下文窗口”与研伴 `events` 可追溯）。
2. **Checkpoint / Replay / Fork**：每个阶段或 Gate 前可生成只读快照；`replay(run, checkpoint)` 从快照重放后续确定性步骤；`fork(run, checkpoint, changedInputs)` 开新运行并记录 `parentRunId/baseSeq`（借鉴 LangGraph time travel 与 durability）。内置演示任务回放必须产物一致（测试）。
3. **ContextAssembler（角色上下文装配器）**：每个角色按声明的输入契约从 Workspace/SessionLog 取最小必要切片（如 Scout 只读 Mission + Evidence；Synthesizer 读 Protocol/Analysis/Evidence），不把全部历史塞进上下文；记录每次装配的 `contextRefs`（artifact IDs/event seqs）。
4. **ToolRegistry 自检 + Hooks**：工具 SPEC（name/schema/scope/deterministic）；启动/测试时 `verifyRegistry()` 校验声明与实现/角色白名单一致（借鉴研伴 `api/tools.py` 对账）；执行前 `preTool` 校验权限与参数、执行后 `postTool` 校验输出 schema 并写事件（借鉴 Claude Agent SDK hooks 与 12-Factor Agents“own your control flow”）。
5. **守卫与预算**：每步最大重试/最大轮次/每运行工具调用预算/循环检测；超限必须写入 `step_failed` 或 `waiting_human`，不静默重试（借鉴 Microsoft 零信任与安全 runtime contract：fail-safe defaults、least privilege、complete mediation、auditability）。
6. **不可信输入隔离**：把演示语料、用户上传 CSV/文本、工具输出、潜在模型输出都视为不可信数据而非指令；它们只能作为数据进入产物，不得改变系统指令/工具权限（对用户文本做明确边界标注；P1 模型适配器需防注入）。
7. **并行读、单写草稿**：Scout/Methodologist/Analyst/Reviewer 可并行读/各自写自己的产物；`draft` 仅由 Synthesizer 一个写者生成（借鉴 Anthropic/多 Agent 实践：读可并行、写保持单线程主线，避免上下文割裂与冲突）。
8. **证据门控（Evidence-gated）**：输出只有挂上可验证证据/产物引用才可为 `supported`；`unsupported/needs_evidence/contradicted` 未处理不得定稿；人工 override 必须记录理由与 actor（借鉴 PaperQA2 的 grounded citation、Co-Scientist 的审稿排序、runtime contract 的 evidence-gated layer）。
9. **阶段机与 Gate**：Mission 状态机 `FRAME → SCOUT → DESIGN → ANALYZE → DRAFT → REVIEW → HUMAN_GATE → FINALIZE`；非法跳转拒绝；进入 `HUMAN_GATE` 必须存在待处理 finding；决定后事件写入并继续或回退；防止模型自行推进。
10. **离线演示与 CI**：内置演示任务不依赖网络/模型/多进程；测试默认断网（CSP + 代码扫描 + 页内无 fetch）；真实 Chrome 验收与单测分离；导出 `RunBundle` 含事件、产物哈希、证据类别、决定、引擎版本、已知局限。

### 最小纵向闭环（M0 → G1 的实现顺序）

1. `events.js` + `workspace.js` + 契约测试（append-only、版本、hash、引用完整性）。
2. `tools.js` 注册表 + 自检 + 2 个纯工具（`search_evidence` 关键词、`compute_stats` 描述统计/Pearson）。
3. `graph.js` + `runtime.js`：7 阶段演示任务骨架（先 stub 输出，保证状态机/事件/门控流转正确）。
4. `evidence.js` + `verifier.js` + `reviewer` 规则：证据卡、Claim、finding、blocker 阻断、override 留痕。
5. `context.js` + `replay.js`：上下文装配引用、checkpoint/replay/fork 一致性测试。
6. `agents.js`：6 个角色的确定性执行器接上真实工具与演示数据（UCI 数据/语料冻结后替换 stub）。
7. UI 读取 `__DZ__`/内部 `store` 快照渲染阶段轨、产物、证据、闸门、轨迹；单文件构建；Chrome 验收。

## 6. 交给 Agent Team 的验证任务（G0/G1）

- 产品与用户研究：用研伴知识库中 `report_brief`/`RESEARCH_STAGES` 的经验，评估我们的 7 阶段命名与顺序是否会被学生理解；设计 5 秒/60 秒脚本。
- 工程：对照 `docs/contracts.md` 新增不变量写失败测试（SessionLog append-only、Context 装配引用完整、ToolRegistry 自检、override 必须带理由）；如需要，只读核对旧仓库对应实现细节（不复制代码）。
- 红队：专门攻击“模型/用户输入注入工具权限”“伪造引用/错配证据类别”“blocker 未清就定稿”“回放不一致”“演示语料冒充真实文献”等。
- 产品设计：把“阶段轨 + 产物画布 + 证据/主张追踪 + 审稿闸门 + 运行轨迹”作为一屏信息架构，避免照搬研伴六页工程台。
