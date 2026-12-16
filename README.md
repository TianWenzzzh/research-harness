# 研枢 · 科研协作 Harness（工作名，待负责人确认）

> **先做好科研 Agent 底座，再做好全流程的科研协作 Harness。**  
> 状态：G0 方向重启中（2026-12-16）。当前仓库只有简报、架构、契约草案与协作骨架；还没有产品原型与发布候选。**未提交比赛、未发帖、未公开部署。**

## 一句话

给本科生 / 研究生做课程论文、开题、小论文与竞赛用的科研工作台：输入一个研究问题和自己的材料，一支分工明确的科研智能体团队在同一个共享工作区里协作——界定问题、检索证据、设计方法、分析数据、写证据链草稿、互相审稿；每一步留下可核对的产物与依据，关键处由人拍板，整次运行可回放、可导出研究档案。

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
- [ ] G1 可点原型（一条完整演示任务：问题 → 证据 → 设计 → 分析 → 草稿 → 审稿 → 人工闸门 → 导出）
- [ ] 真人测试、发布候选、官方材料与提交（提交由负责人本人执行）

## 底座骨架用法（T-03）

`src/harness/` 已实现契约 v0.2.1 的底座骨架（纯 ES Modules、零外部依赖、无 DOM / 网络 / LLM）：

- `hash.js`：规范 JSON（键排序）+ FNV-1a 64 内容哈希（`fnv1a64:<16位十六进制>`）与深冻结工具
- `session.js`：`SessionLog`（只追加事件，`seq` 从 1 连续递增，事件与 payload 深冻结，`fromEvents` 校验恢复）；`CheckpointStore`（`create` / `fork` / `verify`，记录 `lastSeq`、`completedStepIds`、`artifactHashes` 与 `baseCheckpointId`）
- `workspace.js`：类型化产物仓库（不可变记录 + 新版本新 id：稳定 `logicalKey`、递增 `version`、唯一 `id`；`supersedes` 链；禁止覆盖已有记录；内容哈希；`sourceIds` 固定到具体版本 id；`draft` 单写者；可选写 `artifact_created` 事件）
- `tools.js`：`ToolRegistry`（注册校验 / `selfCheck()` 对账、角色白名单、JSON Schema 子集校验、`preTool` / `postTool` hooks、每次调用写 `tool_called` 事件）
- `guards.js`：`StepStateMachine`（合法转移与非法转移拒绝，可写步骤事件）；`RuntimeGuard`（每步重试上限、每运行工具调用预算、最大轮次，必须在配置中显式声明）

尚未实现（后续任务）：`runtime.js`、`context.js`、`verifier.js`、`stats.js`、`csv.js`、`replay.js`、`model-adapter.js` 与 `src/ui/`。

### 约定

- 产物版本（契约 v0.2.1 / D011）：`writeArtifact` 以稳定 `logicalKey` 标识同一产物，自动为每个新版本生成唯一 id `<logicalKey>-v<version>`，`version` 从 1 严格递增，`supersedes` 指向上一版本的具体 id；同一 `logicalKey` 的 `type` 不可变更（`TYPE_MISMATCH`）；已有记录不可变，显式传入已存在的 `id` 抛 `OVERWRITE_FORBIDDEN`，显式 `id` 与派生结果不一致抛 `ID_MISMATCH`，显式 `version` 与递增结果冲突抛 `VERSION_CONFLICT`，`supersedes` 不是上一版本抛 `SUPERSEDES_MISMATCH`。
- 产物哈希：`computeArtifactHash` 对 `{ id, logicalKey, type, version, supersedes, producedBy, toolIds, sourceIds, payload }` 的规范 JSON 做 FNV-1a 64（不含 `createdAt`）；`verifyHash` 可检出 `id`/`logicalKey`/`supersedes` 等元数据篡改。
- 所有 Artifact 引用固定到具体版本 id：`sourceIds` 只能引用已存在的产物版本 id 或合规的非 Artifact 外部 id（如经 `workspace.registerExternalId('ev-001')` / `externalIds` 登记的证据卡 `ev-001`），不能使用 `logicalKey` 代替，否则抛 `UNKNOWN_REFERENCE`。`externalIds` / `registerExternalId` 不得登记 Artifact 命名空间（`art-` 前缀）、`-v<N>` 版本 id 形状或与已有/未来 `logicalKey` 冲突的 id（构造参数中的不合规项被忽略，`registerExternalId` 抛 `INVALID_EXTERNAL_ID`），因此无法把 logicalKey 或未来版本 id 预登记成合法引用。`lineage()` / `latest()` 仅用于查询，可接受 `logicalKey` 或具体版本 id。
- `draft` 类型默认只允许 `synthesizer` 写入，可在 `new Workspace({ draftWriters: ['...'] })` 配置**恰好一个**授权角色（多角色或空数组抛 `INVALID_CONFIG`）；同一 `draft` 谱系的任何新版本（即使改变 `type`）都只允许该授权写者，其他角色抛 `SINGLE_WRITER_VIOLATION`。
- `RuntimeGuard` 三项预算 `maxRetriesPerStep`、`maxToolCallsPerRun`（>=1）、`maxTurns`（>=1）缺一即抛 `INVALID_GUARD_CONFIG`；超限抛 `GuardError`（`RETRY_LIMIT_EXCEEDED` / `TOOL_BUDGET_EXCEEDED` / `TURN_BUDGET_EXCEEDED`），不静默继续；由后续 `runtime.js` 捕获并写 `step_failed` / `gate_waiting` 事件。
- `src/harness/` 使用 ES Modules（`src/harness/package.json` 为 `"type": "module"`）；`tests/unit/` 仍可用 CommonJS `require` 加载（需 Node >= 22.12；CI 使用 Node 24）。

### 测试

```bash
node --test "tests/unit/*.test.js"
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

## 红线（对所有角色）

不提交比赛、不发帖、不替负责人做账号操作；不编造用户、原话、准确率、节省时间；不把“演示数据 / 合成语料”写成真实研究证据；不调用模型冒充确定性结论；规则未验证前先写测试。详见 `docs/00-brief.md` 第 8 节。
