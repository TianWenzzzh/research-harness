# 架构 · 研枢 Research Harness（v0.1 草案）

> 状态：G0 设计草案；用于 Agent Team 对齐，不是已实现。实现必须遵守 `docs/contracts.md`，契约变更走 `docs/03-decisions.md`。

## 1. 设计原则

1. **底座与应用分离**：Harness Core 是纯 JS、无 DOM、无隐式网络的确定性运行时；UI 只是底座的一种视图。
2. **产物优先于聊天**：每一步的输入/输出是带 ID、类型、产出者与引用的 Artifact；聊天/解释是辅助，不是唯一载体。
3. **证据链闭合**：草稿里的每条 claim 要么挂 `evidenceIds` / `artifactIds`，要么标 `needs_evidence`/`unsupported`；Reviewer 与 Verifier 共同拦截。
4. **人在环路**：关键 Gate 需要人类决定；决定与理由进入事件日志，可审计。
5. **可回放**：所有状态变化经 Runtime 写事件日志；固定输入 + 内置确定性工具下重放产生一致产物；模型调用只作可选增强并记录。
6. **默认离线可演示**：内置演示任务的资料、数据、工具与运行不依赖外网与 Key；模型增强是可选适配器。
7. **小步可验证**：每个模块有 Node 单测，UI/构建有真实 Chrome 验收；不引入不可控依赖。
8. **Session 是唯一事实源**（2026-12-16 增补）：`SessionLog` 是 append-only 事件日志，记录每次步骤、工具调用、产物创建、审稿 finding、人工决定与（可选）模型调用；上下文窗口只是 SessionLog 的切片，不是状态本身；运行可从事件/检查点重建。
9. **上下文按需装配**：每个角色通过 `ContextAssembler` 只拿到输入契约声明的最小切片（artifact/evidence 引用），不把全部历史塞给所有角色；记录 `contextRefs` 可追溯。
10. **不可信输入与默认拒绝**：演示语料、用户材料、工具输出、模型输出都视为数据而非指令；工具调用必须经权限/参数/预算检查；未声明的操作默认拒绝（fail-safe defaults、least privilege、complete mediation、auditability）。
11. **并行读、单写草稿**：Scout / Methodologist / Analyst / Reviewer 等读侧角色可并行；`draft` 只由 Synthesizer 一个写者产出；跨角色只通过 Workspace/Evidence/Claim 产物协作，不靠自由文本互发。

> 设计依据（2026-12-16）：[研伴 RepoWiki 知识库分析](research/yanban-foundation-analysis.md) 与 [外部 Agent Harness 调研](research/harness-landscape-20261216.md)。外部模式（Managed Agents 的 session 日志、12-Factor Agents 的控制流/暂停恢复、LangGraph 的 checkpoint/replay、Claude Agent SDK hooks、PaperQA2 的证据工具与引用回溯、Co-Scientist 的独立评审/meta-review、STORM 的多视角提纲与风险）仅作工程借鉴，不把外部系统性能数字当作本项目宣称。

## 2. 技术栈与仓库结构（拟定）

- 运行时：零依赖 JavaScript（ES Modules 源码 + 自定义 Node 构建脚本内联为单文件 HTML）；Node 24 内置 `node --test` 做单测；Chrome headless + CDP 做真实验收。
- 语言选择理由：本机 npm 不可用且要单文件离线；纯 JS 足够实现确定性运行时、统计、CSV 解析与工作台 UI。后续如需框架/构建器，在 G1 前由工程 Agent 做 spike 并以不破坏离线/可测为前提。
- 目录：

```text
src/
  harness/        # 底座（纯函数/类，无 DOM）：runtime、graph、workspace、events、tools、agents、verifier、stats、csv、replay
  data/           # 只读内置演示数据与语料（JSON/CSV + 来源/许可证/哈希清单）
  ui/             # 工作台 UI：模板、样式、组件、控制器（可构建为单文件）
scripts/          # build / check / privacy_scan / smoke（CDP）/ fetch-data（可复算来源）
tests/unit/       # 底座单测（含回放一致性、证据链校验、统计）
tests/redteam/    # 反例/边界（先红后绿）
public-samples/   # 冻结公开样本/数据来源 JSON 与哈希（仅来源、许可证与校验）
release/          # 构建产物（单文件 HTML + CHECKSUMS + meta），不进开发期 Git 历史除外
docs/             # 简报、契约、架构、路线图、QA、研究记录
design/           # 视觉方向与设计规格（G1 前）
```

## 3. 分层

```text
┌────────────────────────────────────────────────────────────┐
│ L3 Workbench UI（单页工作台 / 静态站点 / 单文件）             │
│  阶段轨 · 产物画布 · 证据卡 · 主张追踪 · 审稿闸门 · 运行轨迹   │
├────────────────────────────────────────────────────────────┤
│ L2 Research Agents（角色 = 目标 + 输入契约 + 工具白名单 + 输出契约）│
│  Conductor 编排 · Scout 证据侦察 · Methodologist 研究设计        │
│  Analyst 数据分析 · Synthesizer 草稿 · Reviewer 审稿/红队       │
├────────────────────────────────────────────────────────────┤
│ L1 Harness Core（确定性运行时）                                │
│  Mission/Workflow DAG · Runtime · Workspace/Artifacts         │
│  Evidence Ledger · Tool Registry & Permissions · Verifier     │
│  Gate Manager · Event Log / Replay · Model Adapter Interface  │
├────────────────────────────────────────────────────────────┤
│ L0 Inputs：内置演示数据/语料 · 用户粘贴/上传的本地资料          │
└────────────────────────────────────────────────────────────┘
```

### 3.1 Harness Core 关键模块

| 模块 | 职责 | 不变量 |
|---|---|---|
| `graph.js` | 工作流定义与依赖、阶段与步骤状态机 | 步骤只能从 `pending` → `running` → `done/failed/waiting_human/skipped`；非法转移拒绝并报错 |
| `runtime.js` | 按拓扑运行就绪步骤；处理暂停、失败重试、人工闸门等待、恢复 | 每一步执行必须记录 `started/finished/failed` 事件；无静默失败 |
| `workspace.js` | 类型化产物仓库；版本、父子引用、哈希 | 产物不可原地篡改；新版本生成新 ID；删除仅逻辑删除并留事件 |
| `evidence.js` | 证据卡与查询（按关键词/标签/ID）；证据与主张引用完整性检查 | 证据卡必须含 `source`、`quote`、`category`（real/demo/synthetic）；引用不存在的 ID 直接报错 |
| `tools.js` | 工具注册表：名称、参数 schema、确定性标记、权限范围、实现 | 工具只能是纯函数或显式标注副作用；Agent 只能调用白名单工具 |
| `agents.js` | 各角色执行器：读取输入产物→调用工具→写入输出产物/审稿项 | 输出必须符合输出契约；缺失证据不得伪造引用 |
| `verifier.js` | 确定性校验：claim 引用存在性、数字与统计产物一致性、证据类别标注、禁用词检查 | 校验结果分级 `pass/fail/unknown`；unknown 不算通过 |
| `gates.js` | 人工闸门状态与决定记录 | 未解决阻塞项不能进入定稿；人工覆盖必须写理由并记录 |
| `events.js` / `replay.js` | 追加式事件日志；导出/回放；哈希 | 事件顺序与产物版本一致；内置模式下回放确定性可测试 |
| `session.js` | SessionLog 与 Checkpoint：append-only 事件、快照/回放/fork 记录 | 事件只追加；`seq` 严格递增；checkpoint 记录 `lastSeq` 与运行/产物哈希；fork 记录 `parentRunId/baseSeq` |
| `context.js` | ContextAssembler：按角色输入契约从 Workspace/SessionLog 组装最小上下文 | 只引用已存在 artifact/event；记录 `contextRefs`；不把未声明数据或整段聊天注入上下文 |
| `guards.js` | 运行守卫：步骤/工具预算、重试与循环上限、不可信输入标注、工具权限仲裁 | 超限/越权/非法转移必须显式失败或等待人工；不可信文本不能改写角色指令/权限 |
| `stats.js` / `csv.js` | CSV 解析、描述统计、分组比较、Pearson/Spearman 等（按需求扩展，全部测试） | 公式与缺失值策略写明；结果带样本量；相关不写因果 |
| `model-adapter.js` | 可选 OpenAI 兼容适配器接口 | 不存 Key 到仓库；无 Key 时所有核心流程仍可工作；模型调用在事件/产物中留痕 |

## 4. 数据模型（概览；细节见 docs/contracts.md）

- **Mission**：`id`, `title`, `question`, `scope`, `deliverable`, `inputs`, `status`, `createdAt`（演示任务固定；用户任务可编辑）。
- **Run**：`id`, `missionId`, `mode` (`demo` | `local` | `model-assisted`), `status`, `currentStage`, `graph`。
- **Artifact**：`id`, `type`（`evidence_set` / `protocol` / `dataset_profile` / `analysis` / `claim_ledger` / `draft` / `review` / `dossier` 等）, `version`, `producedBy`, `toolIds`, `sourceIds`, `payload`, `hash`, `createdAt`。
- **EvidenceCard**：`id`, `title`, `authors`, `year`, `source`, `url?`, `quote`, `category`, `relevance`, `limitations?`。
- **Claim**：`id`, `text`, `section`, `claimType`（`empirical` / `method` / `hypothesis` / `limitation` / `opinion`）, `evidenceIds`, `artifactId?`, `verification`（`supported` / `weak` / `needs_evidence` / `unsupported` / `contradicted`）, `note`。
- **ReviewFinding**：`id`, `claimId?`, `severity`（`blocker` / `major` / `minor`）, `category`（`no_evidence` / `number_mismatch` / `overreach` / `sample_limit` / `citation` 等）, `message`, `suggestedAction`, `status`。
- **GateDecision**：`gateId`, `findingId?`, `action`（`accept_fix` / `edit` / `override` / `request_more`）, `reason`, `actor`（`human:owner` / role）, `at`。
- **RunEvent**：`seq`, `type`, `stepId?`, `payload`, `at`。
- **Dossier**：最终导出，包含问题、范围、证据卡、设计、数据画像、分析结果、草稿、审稿与人工决定、已知局限、运行元信息。
- **SessionEvent / Checkpoint（v0.2 增补）**：`SessionEvent` 是所有步骤/工具/产物/finding/决定/模型调用的 append-only 记录（`seq` 严格递增）；`Checkpoint` 保存 `runId`、`lastSeq`、已完成步骤与产物哈希，用于 replay/fork 与恢复。详见 `docs/contracts.md` 第 2.1 节。

## 5. 角色与工具权限（初始设计）

| 角色 | 职责 | 可用工具（白名单） | 输出产物 | 禁止 |
|---|---|---|---|---|
| Conductor（编排） | 拆分阶段与步骤、检查依赖、推进/暂停、请求人工闸门 | 读工作区、写任务状态、请求 Gate | workflow 进度、运行事件 | 不能直接写草稿/编造证据 |
| Scout（证据侦察） | 从资料/演示语料中检索证据卡并标注相关性 | `search_evidence`, `write_artifact` | `evidence_set` / EvidenceCard | 不能伪造来源或把演示语料写成真实文献 |
| Methodologist（研究设计） | 研究问题操作化、变量/指标/分析计划/局限 | `read_evidence`, `write_artifact` | `protocol` | 不能保证因果或超越证据的结论 |
| Analyst（数据分析） | 解析 CSV、数据画像、描述统计/相关/分组；输出可引用结果 | `parse_csv`, `dataset_profile`, `compute_stats`, `write_artifact` | `dataset_profile` / `analysis` | 不能篡改数据或隐藏样本量/缺失值 |
| Synthesizer（草稿） | 按结构写草稿，每条事实/数字挂 claim 引用 | `read_artifacts`, `write_claim`, `write_artifact` | `claim_ledger` / `draft` | 不能引用不存在证据；不能把相关写因果 |
| Reviewer（审稿/红队） | 逐条核对 claim-evidence、数字一致、过度推断、局限；输出 finding 并阻塞 Gate | `read_artifacts`, `verify_claim`, `write_finding` | `review` | 不能无证据放行 blocker；不能删改原始产物 |
| Verifier（系统校验器，非 Agent） | 机械校验引用/数字/标注/禁用词 | 只读产物 | verification report | 不能替代人工判断 |

> **口径澄清（2026-12-17）**：本节 6 个角色（Conductor / Scout / Methodologist / Analyst / Synthesizer / Reviewer）是**确定性流程分工**——共享中央状态（Runtime / SessionLog）、单写者（`draft` 仅 Synthesizer）与类型化产物契约——**不是自治多 Agent**；不存在自治规划、角色间自由对话或多 Agent 协商。此段为文字口径澄清，不改变本文件描述的架构、不变量、模块边界或 Gate/契约逻辑（待红队/负责人确认）。
>
> 角色是逻辑边界，未必每个角色都需要独立 LLM 调用；底座演示模式下由确定性执行器承担，模型增强模式可在同一权限/契约下替换推理部分。  
> 并行策略（借鉴研伴/外部 Harness 经验）：读侧角色（Scout、Methodologist、Analyst、Reviewer）可在互不写同一产物时并行；**Synthesizer 是唯一草稿写者**；Conductor 只通过 Runtime 推进状态；任何跨角色信息传递必须落到 Workspace 产物或会话事件，不靠自由文本。

## 6. 内置演示任务（提案；先校验数据再冻结）

**题目**：影响高中生数学成绩的关键因素（分析计划以公开数据字段为准）。

- 数据：UCI Machine Learning Repository — Student Performance Data Set（数学课程 `student-mat.csv`；若下载/许可证核验失败则换备用公开数据集，不得编造）。下载后记录：URL、获取日期、许可证/引用要求、文件字节、SHA-256，放 `public-samples/` 来源说明 + `src/data/` 数据副本（若许可证允许再分发；否则给获取脚本 + 哈希校验并用演示小样本需明确标注）。
- 语料：3–6 张证据卡，来自可公开核对的文献/报告摘要或结论页；每张记录来源与原文片段并标类别；若拉不到足够真实来源，则明确写“演示语料（合成/改写，仅用于演示机制）”，绝不冒充真实论文。
- 运行脚本（阶段）：
  1. `frame`：产出研究问题、范围、假设草案、伦理/局限提示（无因果承诺）。
  2. `scout`：检索并形成证据卡集，标注相关性与局限；可能含一条“弱相关/仅背景”的卡片。
  3. `design`：变量表（目标：G3 最终成绩；候选特征：G1/G2 前测、学习时间、缺勤、失败次数等）、分析计划（相关 + 多元线性回归或分组对比，视实现预算）、缺失值策略、局限（观察性数据、样本为葡萄牙两所中学、不可外推因果）。
  4. `analyze`：真实 CSV 解析与统计（N、均值/中位数/标准差、Pearson r 与 p 值/或确定性效应量、分组均值、缺失计数）；输出带样本量的 analysis artifact。
  5. `draft`：生成结构化“研究备忘/开题初稿”（问题、证据小结、方法、结果表、讨论、局限、参考文献）；每条数字/事实挂 claim。
  6. `review`：Reviewer 用确定性规则 + 预置检查点找出：至少 1 条“相关被写成因果/过度推断”主张、1 条“缺证据/数字不一致”主张（可由演示变异数据保证存在）；输出 blocker finding，进入 Gate。
  7. `gate`：人工选择处理（接受修改建议 / 手动改写 / 带入不修改但写理由）；记录决定；应用后生成新版本草稿。
  8. `finalize`：生成研究档案 + 导出 Markdown/JSON + 运行轨迹与回放。
- 演示模式必须真实由运行时代码执行（检索/统计/校验/状态机），不是把整页写死的 HTML 截图。允许“演示语料/数据”预置，但所有产物须由工具与 Agent 代码现算生成。

## 7. 回放、导出与评估

- **回放**：事件日志 + 输入哈希 + 引擎版本可重放内置任务；对用户上传数据/模型调用，回放显示记录的事件与产物，不假装重新调用模型。
- **导出**：`research-dossier.md`（人读） + `run-bundle.json`（机器读：mission、events、artifacts、evidence、claims、findings、decisions、hashes、engineVersion、limitations）。
- **评估（内部）**：红队用例检验 Verifier 与 Reviewer 是否漏放无依据主张/错误数字；不对外宣称“准确率”，除非有足够样本与盲测设计。

## 8. 风险与对策

| 风险 | 对策 |
|---|---|
| 9 天内做太大 | 先做一条端到端纵向闭环（1 个内置任务）+ 底座契约；P1 全部后置；功能冻结 G2 |
| 数据/语料来源不合规或不可得 | 先拉取校验来源/许可证/哈希；不可得则换公开数据或明确演示语料，不伪造来源 |
| 看起来像普通工作流/模板 | 强调真正由运行时驱动：任务图状态、产物版本、证据引用校验、审稿发现与人工决定影响最终产物、回放可复算 |
| 没有 LLM 被质疑不是 Agent | 底座用确定性执行器实现角色与工具边界；模型是可选增强而不是唯一智能来源；在 Brief/页面明确说明，并展示可插拔适配器契约 |
| 演示失败/网络依赖 | 内置任务完全离线；真实 Chrome 验收；模型调用与网络在演示中非必需 |
| 证据夸大/编造 | `docs/02-evidence-protocol.md` + Verifier 禁用词/来源检查 + 人工审阅；所有对外数字可溯源 |
| 跨 Agent 冲突 | `docs/ownership.md` + 小 PR + 红队独立测试；共享契约先审 |
| 上下文污染 / 提示注入 | 不可信输入标注 + ContextAssembler 最小切片 + 工具权限由 Runtime 决定（不随文本内容变化） |
| 无限重试/越权工具调用 | `guards.js` 步骤/工具预算 + 重试上限 + 工具白名单 + ToolRegistry 启动自检 + 默认拒绝 |
