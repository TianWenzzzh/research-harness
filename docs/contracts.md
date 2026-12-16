# contracts.md · Harness 核心契约（v0.2 草案 · 2026-12-16）

> 状态：草案，供 G0/G1 讨论；实现前由产品/工程/红队会签。改动需记录 `docs/03-decisions.md` 并更新测试。  
> v0.2 增补（2026-12-16）：吸收研伴知识库与外部 Harness 调研——SessionLog / Checkpoint / ContextAssembler / ToolSpec 与 hooks、并行读/单写草稿、不可信输入与预算守卫。依据见 `docs/research/yanban-foundation-analysis.md`、`docs/research/harness-landscape-20261216.md`。

## 1. 通用约定

- 所有 ID：小写前缀 + 稳定 slug/序号，例：`ev-001`、`art-protocol-v1`、`clm-003`、`fnd-002`、`gate-01`、`run-001`。
- 所有对象不可原地篡改；修改产生新版本并保留 `parents`/`supersedes`。
- 状态值固定：
  - Step：`pending | ready | running | waiting_human | done | failed | skipped`
  - Verification：`pass | fail | unknown`（unknown 不算通过；不设沉默通过）
  - Claim.verification：`supported | weak | needs_evidence | unsupported | contradicted | not_checked`
  - Finding.severity：`blocker | major | minor`；Finding.status：`open | resolved | overridden | dismissed_with_reason`
- 时间戳用 ISO 8601；引擎不依赖真实时钟做业务判断（演示/回放可注入时钟）。

## 2. 对象契约（TypeScript 概要）

```ts
type Category = 'real_public' | 'demo_corpus' | 'synthetic' | 'model_generated' | 'user_provided';

interface Mission {
  id: string;
  title: string;
  question: string;
  scope: string[];
  nonGoals: string[];
  deliverable: string;
  inputs: { datasets?: string[]; notes?: string[]; constraints?: string[] };
  mode: 'demo' | 'local' | 'model_assisted';
  status: 'draft' | 'ready' | 'running' | 'waiting_human' | 'done' | 'failed';
}

interface EvidenceCard {
  id: string;
  title: string;
  authors?: string;
  year?: string;
  source: string;          // 期刊/会议/机构/URL/数据集出处
  quote: string;           // 引文片段或原文摘录（不得编造）
  category: Category;      // 真实公开 / 演示语料 / 合成 / 用户资料
  relevance: 'high' | 'medium' | 'background' | 'weak';
  limitations?: string;
  retrievedAt?: string;
  sourceHash?: string;
}

interface Artifact<T = unknown> {
  id: string;
  type: 'mission_brief' | 'evidence_set' | 'protocol' | 'dataset_profile' | 'analysis' | 'claim_ledger' | 'draft' | 'review' | 'dossier';
  version: number;
  producedBy: string;      // 角色 id 或 'verifier'
  toolIds: string[];
  sourceIds: string[];     // 输入 artifact / evidence / dataset id
  payload: T;
  hash: string;            // 对规范化序列化的内容哈希（FNV-1a 或 SHA-256；必须标明算法）
  createdAt: string;
  supersedes?: string;
}

interface Claim {
  id: string;
  text: string;
  section: string;
  claimType: 'empirical' | 'method' | 'hypothesis' | 'limitation' | 'opinion';
  evidenceIds: string[];
  artifactIds: string[];
  verification: 'supported' | 'weak' | 'needs_evidence' | 'unsupported' | 'contradicted' | 'not_checked';
  note?: string;
  numberRefs?: { name: string; value: number | string; sourceArtifactId: string; sourcePath?: string }[];
}

interface ReviewFinding {
  id: string;
  claimId?: string;
  severity: 'blocker' | 'major' | 'minor';
  category: 'no_evidence' | 'overreach' | 'number_mismatch' | 'citation' | 'limitation' | 'methodology' | 'other';
  message: string;
  suggestedAction?: string;
  status: 'open' | 'resolved' | 'overridden' | 'dismissed_with_reason';
}

interface GateDecision {
  gateId: string;
  findingId?: string;
  action: 'accept_fix' | 'edit' | 'override' | 'request_more';
  reason: string;
  actor: string;           // 如 'human:owner'
  at: string;
}

interface RunEvent {
  seq: number;
  type: 'run_started' | 'step_started' | 'tool_called' | 'artifact_created' | 'finding_created' | 'gate_waiting' | 'gate_decided' | 'step_finished' | 'step_failed' | 'run_finished';
  stepId?: string;
  payload: object;
  at: string;
}

// ---- v0.2 增补：SessionLog / Checkpoint / Context / ToolSpec ----

interface SessionEvent extends RunEvent {
  /** 事件来源角色/系统；不得由不可信文本覆盖 */
  actor: string;
  /** 产生该事件的输入/产物引用（artifact/evidence/claim/gate id） */
  refs: string[];
  /** 标注是否来自不可信输入（用户材料/演示语料/工具/模型输出） */
  trust: 'system' | 'user_input' | 'demo_corpus' | 'tool_output' | 'model_output';
}

interface Checkpoint {
  id: string;
  runId: string;
  lastSeq: number;
  completedStepIds: string[];
  artifactHashes: Record<string, string>;
  createdAt: string;
  baseCheckpointId?: string; // fork 时记录父检查点
}

interface ContextRefs {
  roleId: string;
  artifactIds: string[];
  evidenceIds: string[];
  eventSeqs: number[];
  /** 装配时只允许取已存在对象；不包含整段聊天或未声明数据 */
}

interface ToolSpec {
  name: string;
  description: string;
  inputSchema: object;
  outputSchema: object;
  /** 允许调用该工具的角色/系统；空数组表示无角色可调 */
  allowedRoles: string[];
  deterministic: boolean;
  /** 调用前/后的守卫（权限/参数/输出校验/审计）；返回 { ok, reason? } */
  preTool?: (call: object) => { ok: boolean; reason?: string };
  postTool?: (call: object, result: object) => { ok: boolean; reason?: string };
}

interface RunBundle {
  schemaVersion: '0.2';
  engineVersion: string;
  mission: Mission;
  session: SessionEvent[];
  events: RunEvent[];
  checkpoints: Checkpoint[];
  artifacts: Artifact[];
  evidence: EvidenceCard[];
  claims: Claim[];
  findings: ReviewFinding[];
  decisions: GateDecision[];
  hashes: { inputs: Record<string, string>; outputs: Record<string, string> };
  limitations: string[];
}
```

## 3. 关键不变量（测试必须覆盖）

1. `write_artifact` 不允许覆盖已有版本；同 id 写入必须版本号递增且 `supersedes` 指向旧 id。
2. 任何 `Claim.evidenceIds` / `artifactId` 中的引用必须存在，否则 Verifier 返回 `fail`（`evidence_missing`），Reviewer 必须生成 `blocker` 或 `major`。
3. 草稿中数字类主张的 `numberRefs` 必须与 `analysis` 产物中的值一致（容差与格式在实现中写明）；不一致为 `number_mismatch`。
4. 存在 `open` 的 `blocker` finding 时，Run 不能进入 `done`；人工 `override` 必须带非空 `reason` 并记录为 `overridden`（不是 `resolved`）。
5. 回放内置演示任务：相同 inputs + engineVersion 下，生成的 artifacts（规范化 payload 与 hash）一致；模型增强模式只要求一致重放已记录事件，不假装重新调用模型。
6. `category` 非 `real_public` 的证据卡不能用于生成“文献事实”的 `supported` 结论（最多 `weak`/`needs_evidence`，除非人工显式 override 并记录）。
7. 事件日志的 `seq` 严格递增；任何 `artifact_created` 事件必须能在 `artifacts` 找到对应版本。
8. 统计结果必须携带 `n`（样本量）与缺失值处理说明；禁止输出没有样本量的相关系数等。
9. 工具调用必须通过 Tool Registry；Agent 不能绕过权限直接改 Workspace/Events。
10. 导出的 RunBundle 中所有外部数据/语料来源具备来源字段与哈希（若文件内置），否则不得导出为 final dossier。
11. **SessionLog 只追加**：事件一旦写入不可修改/删除；`seq` 从 1 连续递增；每个 `artifact_created` / `finding_created` / `gate_decided` 必须对应 SessionEvent 且 `refs` 可解析。
12. **上下文装配可追溯**：每个角色执行时必须产生 `ContextRefs`；引用的 artifact/evidence/event 必须存在；未在 ContextRefs 中的大对象不得被角色当作输入读取（由测试替身校验）。
13. **Checkpoint / replay / fork**：Checkpoint 的 `artifactHashes` 必须与对应版本一致；`replay(runId, checkpointId)` 重放内置任务后产物规范化哈希一致；`fork` 必须记录 `baseCheckpointId`，不覆盖原运行。
14. **ToolSpec 对账**：启动/测试时校验每个 ToolSpec 的 handler 存在、名称唯一、input/output 均符合 schema；角色白名单引用未知工具直接失败；未在 allowlist 的调用被拒绝并写事件。
15. **不可信输入隔离**：`trust !== 'system'` 的内容只能作为数据进入产物/ContextRefs，不得改变角色指令、工具权限、Gate 规则或 SessionEvent 的 `actor/trust`。
16. **预算与默认失败安全**：每步重试上限、每运行工具调用上限与最大轮次必须在 Runtime 配置中声明；超限必须产生 `step_failed` 或 `gate_waiting`，不允许静默继续/重试。
17. **单写草稿**：`draft` 类型产物只允许由 Synthesizer（或被显式授权的单一角色）写入；其他角色对草稿的修改只能以 finding/建议或新版本提议的形式出现，不能直接改写同一 artifact。

## 4. 验收命令（G1 起逐步补齐）

```powershell
node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
node scripts/build.mjs
node scripts/check.mjs
node scripts/privacy_scan.mjs
node scripts/release_smoke.mjs
```

> 当前仓库尚无这些实现；由工程 Agent 在 M0 按路线图创建，并同步更新 README。
