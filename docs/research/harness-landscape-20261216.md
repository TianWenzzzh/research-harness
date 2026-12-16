# 外部 Agent Harness 与科研 Agent 调研 · 2026-12-16

> 目的：为「研枢 · 科研协作 Harness」的底座设计借鉴外部成熟模式，避免闭门造车。  
> 方法：公开网页检索与官方文档/论文阅读（访问日期 2026-12-16）。来源类型混合：厂商工程博客/官方文档、安全机构指南、学术论文与预印本；引用时已标注性质。  
> 声明：以下为设计参考，不代表研枢已实现或已达到文中系统的能力；我们不会把外部系统的成绩/指标挪用到本项目。

## 1. 什么是 Agent Harness（定义共识）

| 来源（类型） | 关键表述 | 对研枢的含义 |
|---|---|---|
| Australian Cyber Security Centre《Agentic AI harnesses》（2026-09，政府安全指南，PDF） | “harness”指智能体系统中除 LLM 本身之外的组件：连接 LLM 到工具、数据源、记忆与规划工作流的软件层；执行权限控制并运行控制循环直到任务完成 | 我们的差异化核心不在“用了什么模型”，而在工具/记忆/权限/控制循环/可观测性；底座可独立验证 |
| Microsoft Learn《Agent harness》（官方文档） | Agent harness（AI harness）是把语言模型变成能执行任务的智能体的运行时脚手架 | 研枢 = 面向科研任务的 Harness 运行时 + 研究工作台 |
| Anthropic《Scaling Managed Agents: Decoupling the brain from the hands》（2026-04-08，工程博客） | 把“大脑”（调用 Claude 的 harness）与“双手”（执行代码的 sandbox）解耦；**session 是一条 append-only 日志**（记录每次模型调用、工具调用与结果），不只是上下文窗口；整次运行可从 session 重建 | SessionLog/事件溯源/回放是底座第一等公民；上下文窗口只是 session 的切片；产物与工具执行隔离 |
| Anthropic《Building effective agents》（2024-12-19，工程博客） | 区分 **workflows**（LLM/工具沿预定义代码路径编排）与 **agents**（LLM 动态决定流程与工具）；先找最简单方案，常见模式：prompt chaining、routing、parallelization、orchestrator-workers、evaluator-optimizer | 首版采用“确定性阶段流程 + 局部 LLM 可选增强”；不为了“像 Agent”而让模型自由控制一切 |
| arXiv 2605.26112《From Model Scaling to System Scaling: Scaling the Harness in Agentic AI》（2026 预印本） | 把分析单元从孤立模型转向模型—harness 系统组合（工具/上下文/执行/验证/进展累积等系统条件） | 与“底座先行”一致：评测应评 harness 运行结果与可复现性，不只看模型 |
| arXiv 2608.11274《Agent Safety Should Be a Runtime Contract》（2026 预印本） | 提出双层 harness：预防/结构层（工具白名单、输入净化、权限门、沙箱、配额、网络隔离）与 **evidence-gated** 层（只有可验证硬证据支持才接受输出，而非模型推理）；五原则：纵深防御、最小权限、默认失败安全、完整仲裁、可审计 | 支撑我们的证据门控、ToolRegistry 权限、事件审计与默认拒绝（blocker 未清不能定稿） |

## 2. 工程与编排参考

### 2.1 Claude Agent SDK / Hooks（官方文档）

- Agent loop 文档列出 hooks：`PreToolUse`（工具执行前校验/阻断危险操作）、`PostToolUse`（审计输出/触发后续）、`UserPromptSubmit`（注入上下文）、`Stop`（结束时校验结果/保存会话状态）；subagents 文档说明用 hooks 做按操作粒度的权限（如只读 SQL）。
- 借鉴：研枢 `tools.js` 内置 `preTool`（参数 schema、角色白名单、预算）与 `postTool`（输出 schema 校验与事件记录）；角色不能绕过工具层操作 Workspace。

### 2.2 12-Factor Agents（HumanLayer，工程文章）

- 要点：把自然语言转工具调用；自己掌控 prompts、上下文窗口、控制流；工具是结构化输出；统一执行状态与业务状态；用简单 API 启动/暂停/恢复；通过工具调用联系人类；把错误压缩进上下文；小而专注的 Agent。
- 借鉴：阶段机与 Gate 由 Runtime 代码控制，不由模型自由发挥；人工决定作为显式对象/事件；每个角色只做窄职责，避免一个巨型 prompt。

### 2.3 LangGraph 持久化执行与 Time Travel（官方文档）

- durable execution：在关键点保存进度，可在中断或人工审批后精确恢复；checkpoint 保存状态快照。
- time travel：从任一 checkpoint 查看/恢复/重跑；replay（从 checkpoint 重试）与 fork（从旧 checkpoint 带修改重开分支），旧节点不重跑、后续节点重跑。
- 借鉴：研枢的 `Checkpoint`、`replay`、`fork` 语义；人工闸门处暂停/恢复天然需要持久化事件与快照；内置演示用确定性工具保证 replay 产物一致。

### 2.4 Anthropic“多 Agent 研究系统”经验（来自公开综述/讨论）

- 调研发现：多智能体系统读得多、写得少时收益大；**写作/综合通常由一个主 Agent 承担**；多 Agent 容易因为上下文割裂与隐含决策冲突变脆弱；上下文工程、共享完整轨迹比“多发几个 Agent”更重要。
- 借鉴：研枢只让 Scout/Reviewer/Analyst 等“读侧”并行；**草稿只能有一个写者（Synthesizer）**；跨角色通过 Workpiece（evidence/artifacts/claims）共享，而不是互相发自由文本。

## 3. 科研 Agent 参考

### 3.1 PaperQA2（FutureHouse 等，arXiv 2409.13740，2024）

- 将 RAG 拆成工具：Paper Search（LLM 生成关键词、返回候选论文）、Gather Evidence（分块检索、对片段做上下文摘要与重排 RCS）、Generate Answer；另有 Citation Traversal（沿引用关系扩展召回）与矛盾检测任务；在 LitQA2 上评估，agent 可回到搜索/调整参数，显示比僵硬流水线更好的召回。
- 借鉴：证据必须有来源与原文片段；检索/证据收集作为显式工具，允许受控重试（最多一轮/预算上限）；claim 级引用；矛盾/不支持必须标出。注意：PaperQA2 依赖网络与模型，我们的内置演示用冻结语料 + 确定性检索等价实现其“证据卡”思想。

### 3.2 STORM（Stanford，NAACL 2024 / arXiv 2402.14207）

- 流程：先发现多视角（调研同类主题文章）→ 视角引导提问 → 模拟“写作者×领域专家”多轮对话（回答接地到检索来源）→ 生成提纲 → 分节写作；论文也明确指出局限：互联网偏见、LLM 可能编造无关事实之间的联系。
- 借鉴：Scout 阶段可用多视角清单生成检索问题；先定大纲/claim 结构再写草稿；**用我们的证据门控与 Reviewer 对抗它指出的“拼造关联”风险**；P0 不依赖实时互联网。

### 3.3 Google Co-Scientist（DeepMind 博客；Nature 2026；arXiv 2502.18864）

- 多 Agent 协作生成/辩论/进化科研假设：Generation 产生假设，Proximity 计算相似度与聚类，Reflection 充当虚拟同行评审，Ranking 用 Elo 式锦标赛两两比较，Evolution 不断细化/组合/简化并生成新假设（不覆盖旧假设），Meta-review 总结辩论模式反馈给后续；专家可提供评审影响排序。
- 借鉴：多方案竞标 + 独立审稿 + meta-review 汇总问题模式，用于我们的 design review 与 Gate；首版不引入 Elo 锦标赛（成本/复杂度高），保留“独立评审—分级 finding—人类裁决”的结构。我们的证据门控是其“假设需实验验证”的轻量确定性版本。

### 3.4 OpenAI Deep Research API（官方 Cookbook）

- 高层查询 → 自主分解任务、进行多步网络搜索 → 返回结构化、带引用的报告。
- 借鉴：用户预期已是“引用丰富的研究报告”；研枢把“引用”绑定到可点击的证据卡与 claim 编号，且在无网/无 Key 时用离线演示任务交付同样清晰的产物。

## 4. 安全、权限与人工批准

- Microsoft Azure《AI agent shared responsibility model》与 Zero Trust 文档（官方）：把检索文档、工具输出、其他 Agent 的消息一律当不可信输入；设置步骤/迭代/预算上限、循环检测、工具 allowlist；用显式 action schema；**由编排器强制执行确定性的 human-in-the-loop**，而不是依赖模型自觉。
- 借鉴：研枢 SessionLog 记录每次工具调用与决定；所有外部/用户文本不改变角色权限与系统指令；Gate 由 Runtime 挂起，只有人工动作能推进；超预算/循环含混即停下写 `waiting_human`/`step_failed`。

## 5. 模式 → 研枢组件映射

| 外部模式 | 研枢落地（`docs/architecture.md` / `docs/contracts.md`） | 优先级 |
|---|---|---|
| Brain/hands/session 解耦 + append-only session log | `session.js`：SessionLog 为唯一事件源；Workspace 由事件/产物派生；导出 RunBundle；回放从事件重放 | P0 |
| Checkpoint / replay / fork（LangGraph、Managed Agents 重建运行） | 每阶段/Gate 快照；`replay(run, checkpoint)` 一致性测试；`fork(run, checkpoint, changedInputs)` 记录 base；P0 先做 replay，fork 可 P1 | P0/P1 |
| Hooks + 工具权限 + registry 对账（Claude Agent SDK、研伴 `api/tools.py`） | `tools.js`：SPEC + `preTool`/`postTool` + 角色白名单 + 启动自检；每次调用写事件 | P0 |
| 读侧并行、单写草稿、上下文工程 | 角色输入契约 + `ContextAssembler`：只装配所需 artifact 切片并记 contextRefs；Synthesizer 是唯一 draft 写者 | P0 |
| Evidence-gated output（PaperQA2 + runtime contract） | Claim 必须挂 evidenceIds/artifactIds 或标记 needs_evidence/unsupported；Verifier 数字一致性；blocker 未清不得 finalize；覆盖需理由 | P0 |
| 多视角检索问题 + 先提纲后写（STORM） | Scout 的多视角查询清单、Frame/Draft 的提纲 artifact；内置语料不联网 | P0（轻量） |
| 独立评审 / 辩论 / meta-review（Co-Scientist） | Reviewer 规则 + 可选 P1 多模型评审；记录 finding 模式汇总（meta-review 摘要） | P0 子集 / P1 完整 |
| 安全边界：不可信输入、预算上限、默认拒绝 | `guards.js`：输入类别标注、步骤/工具预算、循环检测、权限默认拒绝 | P0 |
| 结构化引用报告（Deep Research） | Dossier Markdown（带 claim 编号/证据引用）+ RunBundle JSON（机器可读） | P0 |

## 6. 反模式（明确避免）

1. **框架/协议崇拜**：把复杂度当创新（多微服务、协议网关、十几个 Agent）——学生看不懂、演示易碎、9 天做不完。
2. **聊天记录当状态**：没有单一事件日志与产物快照，无法回放、审计、复现。
3. **全量上下文硬塞**：把全部历史/全文塞给每个角色，导致上下文污染、越权、成本高。
4. **无界循环/无预算**：Agent 无限重试或自由规划；必须设置步数/轮次/工具预算与失败安全退出。
5. **模型自评自判**：让模型既写又判还无证据；必须有确定性 Verifier + 独立 Reviewer + 人工 Gate。
6. **检索/工具输出当可信指令**：提示注入与权限提升风险；工具权限由 Runtime 管，不由文本内容决定。
7. **伪引用/伪数据**：模型记忆生成文献/数字；所有证据与来源必须冻结、带哈希或明确标演示语料。
8. **演示依赖外网/Key/多进程**：公共体验链接与视频录制不稳定；内置任务必须确定性离线。
9. **只做漂亮外壳**：静态假页、没有真实运行与产物；我们的演示必须由 Runtime 真实执行并可复算。

## 7. 对当前路线图的影响

- **P0 必做（已并入 12/17–12/19 任务）**：SessionLog（append-only）、Workspace/Artifacts、ToolRegistry + pre/post hooks + 权限、ContextAssembler（引用记录）、Verifier/Reviewer/Gate 证据门控、replay 一致性；从研伴知识库借鉴：任务/阶段状态机、工具表对账、意向缺失字段/规则优先、离线测试禁网。
- **P1 可选**：fork 分支探索、模型适配器（需记录/防注入/可 mock）、Co-Scientist 式多变体评审、外部 evidence provider 适配、自然语言研究意图抽取（LLM 兜底）。
- **暂不做**：协议网关、多进程微服务、实时互联网检索、账号/云同步、Elo 锦标赛、任意代码沙箱（首版只开放受控纯函数工具；如未来允许执行代码再引入隔离沙箱）。

## 8. 来源（访问日期：2026-12-16）

- Australian Cyber Security Centre. *Agentic AI harnesses*（2026-09）. <https://www.cyber.gov.au/sites/default/files/2026-10/Agentic%20AI%20harnesses%20(September%202026).pdf>
- Microsoft Learn. *Agent harness*. <https://learn.microsoft.com/ja-jp/agent-framework/concepts/harness>
- Anthropic. *Scaling Managed Agents: Decoupling the brain from the hands*（2026-04-08）. <https://www.anthropic.com/research/managed-agents>
- Anthropic. *Building effective agents*（2024-12-19）. <https://www.anthropic.com/engineering/building-effective-agents>
- Claude API Docs. *How the agent loop works* / *Subagents* / *Hooks*. <https://platform.claude.com/docs/en/agent-sdk/agent-loop>、<https://code.claude.com/docs/en/agent-sdk/subagents>
- HumanLayer. *12-Factor Agents*. <https://www.humanlayer.dev/blog/12-factor-agents>
- LangChain Docs. *Durable execution* / *Use time-travel*. <https://docs.langchain.com/oss/python/langgraph/durable-execution>、<https://docs.langchain.com/oss/javascript/langgraph/use-time-travel>
- Google DeepMind. *Co-Scientist: A multi-agent AI partner to accelerate research*. <https://deepmind.google/blog/co-scientist-a-multi-agent-ai-partner-to-accelerate-research/>；*Accelerating scientific discovery with Co-Scientist*, Nature 2026. <https://www.nature.com/articles/s41586-026-10644-y>；*Towards an AI co-scientist*, arXiv 2502.18864. <https://arxiv.org/pdf/2502.18864>
- FutureHouse / arXiv. *Language agents achieve superhuman synthesis of scientific knowledge*（PaperQA2, 2024）. <https://arxiv.org/html/2409.13740>
- Stanford / ACL. *Assisting in Writing Wikipedia-like Articles From Scratch with Large Language Models*（STORM, NAACL 2024）. <https://aclanthology.org/2024.naacl-long.347.pdf>
- arXiv 2605.26112. *From Model Scaling to System Scaling: Scaling the Harness in Agentic AI*. <https://arxiv.org/pdf/2605.26112>
- arXiv 2608.11274. *Agent Safety Should Be a Runtime Contract*. <https://arxiv.org/pdf/2608.11274>
- Microsoft Learn. *AI agent shared responsibility model* / *Secure autonomous agentic AI systems*. <https://learn.microsoft.com/en-ca/azure/security/fundamentals/shared-responsibility-ai-agent>、<https://learn.microsoft.com/en-us/security/zero-trust/sfi/secure-agentic-systems>
- OpenAI Cookbook. *Introduction to Deep Research API*. <https://github.com/openai/openai-cookbook/blob/main/examples/deep_research_api/introduction_to_deep_research_api.ipynb>

> 说明：预印本与厂商博客用于工程借鉴，不等同于经同行评审的定论；外部系统的性能数字未作为研枢的宣称依据。
