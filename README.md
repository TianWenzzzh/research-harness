# Study Agent · 科研协作 Harness

> **先做好科研 Agent 底座，再做好全流程的科研协作 Harness。**  
> 状态：G1 可点原型阶段（2026-12-17 口径同步）。纯 JS Harness 底座、内置演示任务与单文件工作台 `release/study-agent.html` 已落地；**T-09 红队验收通过（G1 Gate 未签核）**（Node 单测/红队断言通过，真实 Chrome 主流程验收脚本 40/40）；**1 位用户自由反馈；结构化 5 秒/60 秒/T0-T1 仍为 0/0；G1 Gate 尚未签核**（结构化真人测试仍为 0，自由反馈见 [docs/research/user-test-notes-20261217.md](docs/research/user-test-notes-20261217.md)）；自定义研究仅最小本地能力。**验证级别：当前为 L0–L2 确定性校验 + 同环境回放；未做 L3/L4**（L3/L4 定义待负责人/外部资料确认）。**未提交比赛、未发帖、未公开部署。**

## 一句话

给本科生 / 研究生做课程论文、开题、小论文与竞赛用的科研工作台：输入一个研究问题和自己的材料，一支分工明确的科研智能体团队在同一个共享工作区里协作——界定问题、检索证据、设计方法、分析数据、写证据链草稿、互相审稿；每一步留下可核对的产物与依据，关键处由人拍板，整次运行可回放、可导出研究档案。

### 定位边界（2026-12-17）

- 当前定位是**科研协作 Harness + 内置数据分析演示**；内置演示任务是数据分析场景，不对外写成“读文献/写论文平台”。
- 内置证据卡共 5 条：真实公开证据仅 3 条 UCI 来源 + 2 条 `demo_corpus`（演示语料·非真实文献）。
- **文献检索、论文全文写作、模型调用不在本版**；模型适配器为 P1 可选能力，当前版本不调用模型。
- 真人反馈口径：**1 位用户自由反馈；结构化 5 秒/60 秒/T0-T1 仍为 0/0；G1 Gate 尚未签核**；反馈→改动见 [docs/research/feedback-to-change-20261217.md](docs/research/feedback-to-change-20261217.md)。

## 为什么是 Harness，不是另一个科研聊天框

- **底座先行**：清晰的运行状态、任务图、类型化产物（artifact）、工具权限、事件日志与回放；不是把提示词塞进一个对话框。
- **证据链**：每张证据卡带来源与原文片段；草稿里每条主张可追溯到证据/分析产物；审稿 Agent 会拦截无依据主张。
- **人类闸门**：关键节点必须由人决定（采纳/修改/忽略并写理由），决定写入运行记录。
- **可复现**：每次运行产生事件日志与产物快照；内置演示任务不依赖外网或模型 Key，在线也能稳定演示；模型能力通过适配器可选接入。
- **完整科研流程**：从问题界定到最终研究档案，而不是只做单点功能（如只查文献或只写摘要）。
- **借鉴研伴，但不重复研伴**：吸收“多角色协作、可观测、协议意识”的经验；不把 AIP 网关、微服务编排与运维复杂度搬进首版，改用面向研究者的单工作台 + Harness 核心。

## 当前阶段

- [x] 方向纠正：停止“对证”方向；旧仓库 `TianWenzzzh/duizheng` 已转私有并归档，仅作参考
- [x] 新仓库骨架与简报 / 架构 / 路线图 / 契约草案
- [ ] 负责人确认工作名与首期演示任务（G0）
- [ ] M0 科研 Agent 底座（纯 JS 运行时 + 测试）
- [ ] G1 可点原型（一条完整演示任务：问题 → 证据 → 设计 → 分析 → 草稿 → 审稿 → 人工闸门 → 导出）—— 单文件工作台（T-07B）与 Chrome 验收已交付；G1 原型已可点，待负责人人工 Gate 与结构化真人测试（G1 Gate 尚未签核）
- [ ] 结构化真人测试（5 秒/60 秒/T0-T1）、发布候选、官方材料与提交（提交由负责人本人执行）

## 底座用法（T-03 / T-06）

`src/harness/` 已实现契约 v0.2.1 的底座与内置演示闭环（纯 ES Modules、零外部依赖、无 DOM / 网络 / LLM；`demo-inputs.js` 为 Node 侧只读加载器）：

- `hash.js`：规范 JSON（键排序）+ FNV-1a 64 内容哈希（`fnv1a64:<16位十六进制>`）与深冻结工具
- `session.js`：`SessionLog`（只追加事件，`seq` 从 1 连续递增，事件与 payload 深冻结，`fromEvents` 校验恢复）；`CheckpointStore`（`create` / `fork` / `verify`，记录 `lastSeq`、`completedStepIds`、`artifactHashes` 与 `baseCheckpointId`）
- `workspace.js`：类型化产物仓库（不可变记录 + 新版本新 id：稳定 `logicalKey`、递增 `version`、唯一 `id`；`supersedes` 链；禁止覆盖已有记录；内容哈希；`sourceIds` 固定到具体版本 id；`draft` 单写者；可选写 `artifact_created` 事件）
- `tools.js` / `toolset.js`：`ToolRegistry`（注册校验 / `selfCheck()` 对账、角色白名单、JSON Schema 子集校验、`preTool` / `postTool` hooks、每次调用写 `tool_called` 事件）与内置工具集（`read_evidence` / `search_evidence` / `parse_csv` / `dataset_profile` / `compute_stats` / `verify_claims` / `write_artifact`）
- `guards.js`：`StepStateMachine`（合法转移与非法转移拒绝，可写步骤事件）；`RuntimeGuard`（每步重试上限、每运行工具调用预算、最大轮次，必须在配置中显式声明）
- `csv.js` / `stats.js`：CSV 解析与确定性统计（描述统计、Pearson 相关与双侧 p 值、分组均值；恒带 `n` 与缺失值处理说明，相关注明不代表因果）
- `evidence.js`：证据卡校验、类别标注与确定性检索（消费 `src/data/evidence/cards.json`；文件不存在时由已校验数据来源清单派生真实公开说明卡）
- `context.js`：`ContextAssembler` 按角色输入契约装配最小上下文并产出可追溯 `ContextRefs`
- `verifier.js`：引用/数字/类别/统计字段/来源哈希/Session 事件一致性校验
- `gates.js`：`GateManager`（finding 状态机；`open` blocker 阻止定稿；`override` 必须 `human:*` + 非空理由并记 `overridden`）
- `agents.js`：确定性角色执行器（Conductor / Scout / Methodologist / Analyst / Synthesizer / Reviewer），通过 Context + ToolRegistry 读写
- `runtime.js`：7 阶段工作流（`FRAME → SCOUT → DESIGN → ANALYZE → DRAFT → REVIEW → FINALIZE`；`HUMAN_GATE` 为 REVIEW 与 FINALIZE 之间的门控等待状态）、checkpoint、人工决定与修订版本
- `replay.js` / `export.js`：规范化产物/事件一致性比较与 checkpoint 复算（同环境回放；当前验证级别为 L0–L2 确定性校验 + 同环境回放，未做 L3/L4）；`run-bundle.json` + `research-dossier.md` 导出（导出前强制校验无 open blocker、Session/主张/来源完整；导出终态为「已确认内容 + 未解决缺口（major 保持 open 披露）」，不写成全部通过）
- `demo.js` / `demo-inputs.js`：内置演示任务（真实 UCI student-mat 395 行统计、来源校验与证据卡消费）

尚未实现（后续任务）：`model-adapter.js`（P1 可选模型适配器）。

### 单文件工作台（T-07B · C2 对话优先）

`src/ui/` 已按 C2「对话优先」实现生产工作台，`node scripts/build.mjs` 产出单文件 `release/study-agent.html`：构建期把已校验数据/证据卡内联为浏览器模块，并打包纯 JS Harness 运行时；浏览器不依赖 `fs` / `crypto` 等 Node 模块，零外部请求、零外部字体/图片、零模型调用。

- 真实绑定 T-06 runtime/事件/产物：7 阶段（`FRAME→…→FINALIZE`，`HUMAN_GATE` 位于 `REVIEW→FINALIZE` 之间）、6 个 Agent 实时状态、协作流卡片、人工闸门（`accept_fix` / `edit` / `override`）与回放。
- 人工闸门：`override` 必须填写非空理由并记为 `overridden`（不算系统通过）；存在 open blocker 时禁止定稿与导出；审稿发现展示按 `blocker → major → minor` 排序；定稿终态统一为「已确认内容 + 未解决缺口（major 保持 open 披露）」，不写成全部通过。
- 导出：`research-dossier.md`、`run-bundle.json`、`trace.jsonl` 均为由 runtime `exportRun()` 生成的真实文件下载（非占位）；导出内容统一为「已确认内容 + 未解决缺口（major 保持 open 披露）」，不写成全部通过。
- **新建研究（当前仅为 P0-5 最小本地能力）**：只解析粘贴的 CSV 生成列画像/描述统计（`user_provided` 标签，仅本地内存、不上传、不持久化）；不执行完整自定义研究的证据检索、证据链草稿、审稿与档案导出，无法完成处明确显示“需要补充资料/需要模型”（模型适配器为 P1）。完整 7 阶段当前只绑定内置演示任务，不能把该入口误解为完整自定义研究。
- **T-15C 任务路由 / 双入口 / 证据前台化**：提交前先经纯离线确定性范围守卫——仅规范化后精确等于内置 UCI 数学成绩示例问题（或点击「证据链研究（内置演示）」）才启动 7 阶段；其他科研问题显示“当前离线不可运行”并说明 P1 可选云端适配器路线（不接云、不调用模型）；高置信度非科研请求礼貌拒答并给出可做什么；首屏并列「快速画像（本地 CSV）」与「证据链研究（内置演示）」两个等权入口，快速画像复用 `#newModal` 的 `quick` 模式，仅本地生成列类型/缺失计数/描述统计，不进入 7 阶段、不产生证据/引用/审稿/导出；工作台主张详情按「主张 → 证据依据（引文/原文定位/内容校验短哈希/类别/相关性/局限）→ 复算值 → 审稿发现 → 技术详情」展示，完整哈希/许可/来源串/技术 ID 折叠进技术详情或灰 chip，不渲染外链。路由守卫不创建 runtime、不写事件/产物/导出/存储。
- **已知限制**：导出、新建研究与快速画像弹窗已做 focus trap（Tab/Shift+Tab 循环、Esc 关闭并返回触发按钮）；移动工作台抽屉未做 focus trap；未做读屏器（NVDA/VoiceOver）人工走查；自动对比度扫描不等于无障碍合规；1 位用户自由反馈（非结构化），结构化 5 秒/60 秒/T0-T1 仍为 0/0，G1 Gate 尚未签核；不联网、不调用模型。

### 内置演示运行

```bash
node scripts/run_demo.mjs --out release/demo
node scripts/run_demo.mjs --gate override --reason "人工确认保留原句并标注局限"
node scripts/run_demo.mjs --gate edit

# 单文件构建与真实 Chrome/CDP 验收
node scripts/build.mjs
node scripts/release_smoke.mjs
```

### 约定

- 产物版本（契约 v0.2.1 / D011）：`writeArtifact` 以稳定 `logicalKey` 标识同一产物，自动为每个新版本生成唯一 id `<logicalKey>-v<version>`，`version` 从 1 严格递增，`supersedes` 指向上一版本的具体 id；同一 `logicalKey` 的 `type` 不可变更（`TYPE_MISMATCH`）；已有记录不可变，显式传入已存在的 `id` 抛 `OVERWRITE_FORBIDDEN`，显式 `id` 与派生结果不一致抛 `ID_MISMATCH`，显式 `version` 与递增结果冲突抛 `VERSION_CONFLICT`，`supersedes` 不是上一版本抛 `SUPERSEDES_MISMATCH`。
- 产物哈希：`computeArtifactHash` 对 `{ id, logicalKey, type, version, supersedes, producedBy, toolIds, sourceIds, payload }` 的规范 JSON 做 FNV-1a 64（不含 `createdAt`）；`verifyHash` 可检出 `id`/`logicalKey`/`supersedes` 等元数据篡改。
- 所有 Artifact 引用固定到具体版本 id：`sourceIds` 只能引用已存在的产物版本 id 或合规的非 Artifact 外部 id（如经 `workspace.registerExternalId('ev-001')` / `externalIds` 登记的证据卡 `ev-001`），不能使用 `logicalKey` 代替，否则抛 `UNKNOWN_REFERENCE`。`externalIds` / `registerExternalId` 不得登记 Artifact 命名空间（`art-` 前缀）、`-v<N>` 版本 id 形状或与已有/未来 `logicalKey` 冲突的 id（构造参数中的不合规项被忽略，`registerExternalId` 抛 `INVALID_EXTERNAL_ID`），因此无法把 logicalKey 或未来版本 id 预登记成合法引用。`lineage()` / `latest()` 仅用于查询，可接受 `logicalKey` 或具体版本 id。
- `draft` 类型默认只允许 `synthesizer` 写入，可在 `new Workspace({ draftWriters: ['...'] })` 配置**恰好一个**授权角色（多角色或空数组抛 `INVALID_CONFIG`）；同一 `draft` 谱系的任何新版本（即使改变 `type`）都只允许该授权写者，其他角色抛 `SINGLE_WRITER_VIOLATION`。
- `RuntimeGuard` 三项预算 `maxRetriesPerStep`、`maxToolCallsPerRun`（>=1）、`maxTurns`（>=1）缺一即抛 `INVALID_GUARD_CONFIG`；超限抛 `GuardError`（`RETRY_LIMIT_EXCEEDED` / `TOOL_BUDGET_EXCEEDED` / `TURN_BUDGET_EXCEEDED`），不静默继续；由后续 `runtime.js` 捕获并写 `step_failed` / `gate_waiting` 事件。
- `src/harness/` 使用 ES Modules（`src/harness/package.json` 为 `"type": "module"`）；`tests/unit/` 仍可用 CommonJS `require` 加载（需 Node >= 22.12；CI 使用 Node 24）。

### 测试

当前验证级别：**L0–L2 确定性校验 + 同环境回放；未做 L3/L4**（L3/L4 定义待负责人/外部资料确认）。测试通过不代表用户可用或 G1 Gate 已签核。

```bash
node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
node scripts/build.mjs
node scripts/release_smoke.mjs
node scripts/check.mjs
node scripts/privacy_scan.mjs
```

### 最小用法

```js
import { SessionLog, CheckpointStore } from './src/harness/session.js';
import { Workspace } from './src/harness/workspace.js';
import { ToolRegistry } from './src/harness/tools.js';
import { RuntimeGuard, StepStateMachine } from './src/harness/guards.js';

const session = new SessionLog();
const workspace = new Workspace({ session });
const guard = new RuntimeGuard({ maxRetriesPerStep: 1, maxToolCallsPerRun: 20, maxTurns: 50 });
const tools = new ToolRegistry({ session, guard, roles: { scout: { allowedTools: ['search_evidence'] } } });

tools.register({
  name: 'search_evidence',
  description: '从演示语料检索证据卡',
  inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'], additionalProperties: false },
  outputSchema: { type: 'object', properties: { items: { type: 'array', items: { type: 'string' } } }, required: ['items'], additionalProperties: false },
  allowedRoles: ['scout'],
  deterministic: true,
  handler: ({ query }) => ({ items: [`demo:${query}`] }),
  preTool: (call) => ({ ok: call.args.query.length > 0, reason: 'query 不能为空' })
});
tools.selfCheck();

const hits = tools.call({ toolName: 'search_evidence', roleId: 'scout', args: { query: '学习时间' } });
const evidence = workspace.writeArtifact({
  logicalKey: 'art-evidence', type: 'evidence_set', producedBy: 'scout',
  toolIds: ['search_evidence'], sourceIds: [], payload: { items: hits.items }
}); // id = 'art-evidence-v1'
const draft = workspace.writeArtifact({
  logicalKey: 'art-draft', type: 'draft', producedBy: 'synthesizer',
  toolIds: ['write_artifact'], sourceIds: [evidence.id], payload: { markdown: '# 初稿' }
}); // id = 'art-draft-v1'
// 再次写入同一 logicalKey：生成新版本新 id（art-draft-v2），supersedes 指向 art-draft-v1，旧记录保留
const draftV2 = workspace.writeArtifact({
  logicalKey: 'art-draft', type: 'draft', producedBy: 'synthesizer',
  toolIds: ['write_artifact'], sourceIds: [evidence.id], payload: { markdown: '# 修订稿' }
}); // id = 'art-draft-v2', version = 2, supersedes = 'art-draft-v1'

const checkpoints = new CheckpointStore();
const cp = checkpoints.create({ runId: 'run-001', session, workspace, completedStepIds: [] });
checkpoints.verify(cp, workspace); // { ok: true, mismatches: [] }

const steps = new StepStateMachine();
steps.addStep('scout');
steps.transition('scout', 'ready');
steps.transition('scout', 'running', { session, actor: 'conductor' });
steps.transition('scout', 'done', { session, actor: 'conductor' });
```

## 文档导航

- [docs/00-brief.md](docs/00-brief.md)：产品简报（用户、问题、范围、红线）
- [docs/01-rubric-map.md](docs/01-rubric-map.md)：评分映射与证据计划
- [docs/02-evidence-protocol.md](docs/02-evidence-protocol.md)：证据口径
- [docs/architecture.md](docs/architecture.md)：Harness 分层、数据模型与演示任务构想
- [docs/contracts.md](docs/contracts.md)：核心对象契约草案（v0.2.1）
- [docs/roadmap.md](docs/roadmap.md)：9 天时间盒与 Gate
- [docs/03-decisions.md](docs/03-decisions.md)：决策记录
- [docs/ownership.md](docs/ownership.md)：目录所有权
- [docs/repo-guide.md](docs/repo-guide.md)：仓库与 Agent Team 协作指南
- [docs/team-work-spec.md](docs/team-work-spec.md)：Agent Team 唯一工作规范与 4 个角色设定（配置阶段用）
- [docs/research/user-test-kit.md](docs/research/user-test-kit.md)：真人测试工具包
- [docs/research/user-test-notes-20261217.md](docs/research/user-test-notes-20261217.md)：用户反馈记录（1 位用户自由反馈，逐字保留）
- [docs/research/feedback-to-change-20261217.md](docs/research/feedback-to-change-20261217.md)：反馈→改动追踪（F-01–F-04）

## 红线（对所有角色）

不提交比赛、不发帖、不替负责人做账号操作；不编造用户、原话、准确率、节省时间；不把“演示数据 / 合成语料”写成真实研究证据；不调用模型冒充确定性结论；规则未验证前先写测试。详见 `docs/00-brief.md` 第 8 节。
