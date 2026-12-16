// T-09 红队失败复现脚本（故意保持红灯，待工程修复 RT-G1-01..05/08 后转绿）。
// 不匹配 npm test 的 tests/redteam/*.test.js glob，因此不会静默把 CI 变绿或变红；
// 手动运行：node tests/redteam/g1-findings-repro.mjs
// 每条 check 的断言是 docs/contracts.md v0.2.1 要求的行为；当前失败项对应 docs/qa/g1-runtime-report.md 的 finding。
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SessionLog, CheckpointStore } from '../../src/harness/session.js';
import { Workspace } from '../../src/harness/workspace.js';
import { ToolRegistry } from '../../src/harness/tools.js';
import { RuntimeGuard } from '../../src/harness/guards.js';
import { GateManager } from '../../src/harness/gates.js';
import { verifyClaims, verifySession } from '../../src/harness/verifier.js';
import { exportRunBundle } from '../../src/harness/export.js';
import { verifyReplayCheckpoint } from '../../src/harness/replay.js';
import { createBuiltInRuntime } from '../../src/harness/demo.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const clock = () => '2026-12-16T12:00:00.000Z';
const results = [];

function check(id, title, fn) {
  try {
    fn();
    results.push({ id, title, ok: true });
    console.log(`PASS ${id} ${title}`);
  } catch (err) {
    results.push({ id, title, ok: false, error: err && err.message ? err.message : String(err) });
    console.log(`FAIL ${id} ${title}\n     ${err && err.message ? err.message : err}`);
  }
}

// ---- RT-G1-01 exportRunBundle 未从 review 产物复核 open blocker / 未校验 override 理由 ----
check('RT-G1-01a', 'exportRunBundle 在会话仍存在 open blocker（findings 传入空数组）时必须拒绝 final dossier', () => {
  const { runtime, inputs } = createBuiltInRuntime({ root, clock });
  const at = runtime.run();
  assert.equal(at.status, 'waiting_human');
  const openBlockers = at.artifacts.find((a) => a.type === 'review').payload.findings.filter((f) => f.severity === 'blocker' && f.status === 'open');
  assert.ok(openBlockers.length >= 3);
  assert.throws(() => exportRunBundle({
    mission: at.mission,
    sessionEvents: at.session,
    checkpoints: at.checkpoints,
    workspace: runtime.workspace,
    evidenceCards: at.evidenceCards,
    claims: at.claims,
    findings: [], // 陈旧/漏传的 findings
    decisions: [],
    inputHashes: inputs.inputHashes,
    limitations: at.limitations,
    engineVersion: at.engineVersion,
    provenance: at.provenance,
    extraIds: [inputs.dataset.id, inputs.dataset.name, 'gate-01']
  }), { name: 'ExportError' });
});

check('RT-G1-01b', 'exportRunBundle 拒绝空白 reason 的 override 决策', () => {
  const { runtime, inputs } = createBuiltInRuntime({ root, clock });
  const at = runtime.run();
  for (const b of at.findings.filter((f) => f.severity === 'blocker' && f.status === 'open')) {
    runtime.applyGateDecisions([{ gateId: 'gate-01', findingId: b.id, action: 'override', reason: '合法理由', actor: 'human:owner' }]);
  }
  const exported = runtime.exportRun();
  const bundle = JSON.parse(JSON.stringify(exported.bundle));
  bundle.decisions[0].reason = '   ';
  const gateEvent = bundle.session.find((e) => e.type === 'gate_decided');
  gateEvent.payload.reason = '   ';
  if (gateEvent.payload.decision) gateEvent.payload.decision.reason = '   ';
  assert.throws(() => exportRunBundle({
    mission: bundle.mission,
    sessionEvents: bundle.session,
    checkpoints: bundle.checkpoints,
    workspace: runtime.workspace,
    evidenceCards: bundle.evidence,
    claims: bundle.claims,
    findings: bundle.findings,
    decisions: bundle.decisions,
    inputHashes: bundle.hashes.inputs,
    limitations: bundle.limitations,
    engineVersion: bundle.engineVersion,
    provenance: bundle.provenance,
    extraIds: [inputs.dataset.id, inputs.dataset.name, 'gate-01']
  }), { name: 'ExportError' });
});

// ---- RT-G1-02 checkpoint 篡改检测缺口 ----
check('RT-G1-02a', 'CheckpointStore.verify 必须检出被删空 artifactHashes 的篡改检查点', () => {
  const session = new SessionLog({ clock });
  const ws = new Workspace({ session, clock });
  ws.writeArtifact({ logicalKey: 'art-x', type: 'protocol', producedBy: 'methodologist', payload: { x: 1 } });
  const store = new CheckpointStore({ clock });
  const cp = store.create({ runId: 'run-001', session, workspace: ws, completedStepIds: ['frame'] });
  assert.ok(Object.keys(cp.artifactHashes).length > 0);
  const tampered = { ...cp, artifactHashes: {} };
  const r = store.verify(tampered, ws);
  assert.equal(r.ok, false, `删空 artifactHashes 后 verify 仍返回 ${JSON.stringify(r)}`);
});

check('RT-G1-02b', 'CheckpointStore.verify 必须检出 lastSeq 超出日志长度的检查点', () => {
  const session = new SessionLog({ clock });
  const ws = new Workspace({ session, clock });
  ws.writeArtifact({ logicalKey: 'art-x', type: 'protocol', producedBy: 'methodologist', payload: { x: 1 } });
  const store = new CheckpointStore({ clock });
  const cp = store.create({ runId: 'run-001', session, workspace: ws, completedStepIds: ['frame'] });
  const tampered = { ...cp, lastSeq: 999 };
  const r = store.verify(tampered, ws);
  assert.equal(r.ok, false, `lastSeq=999 时 verify 仍返回 ${JSON.stringify(r)}`);
});

check('RT-G1-02c', 'verifyReplayCheckpoint 必须检出原 checkpoint 的 artifactHashes 被清空', () => {
  const { runtime } = createBuiltInRuntime({ root, clock });
  const snap = runtime.run();
  const cp = snap.checkpoints.at(-1);
  const tamperedOriginal = { ...snap, checkpoints: [{ ...cp, artifactHashes: {} }] };
  const r = verifyReplayCheckpoint(tamperedOriginal, snap, cp.id);
  assert.equal(r.ok, false, `清空原 checkpoint hashes 后 verifyReplayCheckpoint 仍返回 ${JSON.stringify(r)}`);
});

// ---- RT-G1-03 统计产物校验缺口 ----
function makeAnalysis(overrides = {}) {
  const payload = {
    n: 0,
    target: 'G3',
    missingStrategy: 'pairwise_complete',
    missingNote: '不填补',
    causalInference: false,
    summary: { n: 0 },
    correlations: {
      G2: { feature: 'G2', r: 0.99, pValue: 0.01, n: 0, missingPairs: 0, status: 'ok', missingStrategy: 'pairwise_complete' }
    },
    groupComparisons: {},
    ...overrides
  };
  return {
    id: 'art-analysis-v1', logicalKey: 'art-analysis', type: 'analysis', version: 1,
    producedBy: 'analyst', toolIds: [], sourceIds: [], payload, hash: 'fnv1a64:x', createdAt: clock()
  };
}
check('RT-G1-03a', 'verifyClaims 必须拒绝 n=0 仍输出非空相关系数的 analysis 产物（不变量 8 / RT-STAT-01）', () => {
  const claim = {
    id: 'clm-001', text: 'r = 0.99', section: 'results', claimType: 'empirical',
    evidenceIds: [], artifactIds: ['art-analysis-v1'], verification: 'supported',
    numberRefs: [{ name: 'r', value: 0.99, sourceArtifactId: 'art-analysis-v1', sourcePath: 'correlations.G2.r' }]
  };
  const report = verifyClaims({ claims: [claim], artifacts: [makeAnalysis()] });
  assert.equal(report.status, 'fail', `n=0 相关结果通过校验：${JSON.stringify(report.failures)}`);
});

check('RT-G1-03b', 'verifyClaims 必须拒绝 n=1 仍输出非空相关系数的 analysis 产物', () => {
  const art = makeAnalysis();
  art.payload.n = 1;
  art.payload.summary.n = 1;
  art.payload.correlations.G2.n = 1;
  const claim = {
    id: 'clm-001', text: 'r = 0.99', section: 'results', claimType: 'empirical',
    evidenceIds: [], artifactIds: ['art-analysis-v1'], verification: 'supported',
    numberRefs: [{ name: 'r', value: 0.99, sourceArtifactId: 'art-analysis-v1', sourcePath: 'correlations.G2.r' }]
  };
  const report = verifyClaims({ claims: [claim], artifacts: [art] });
  assert.equal(report.status, 'fail', `n=1 相关结果通过校验：${JSON.stringify(report.failures)}`);
});

check('RT-G1-03c', 'verifyClaims 必须拒绝 status=ok 但缺少 r/pValue 的相关系数条目', () => {
  const art = makeAnalysis({ n: 10, summary: { n: 10 }, correlations: { G2: { feature: 'G2', n: 10, missingStrategy: 'pairwise_complete', status: 'ok' } } });
  const claim = {
    id: 'clm-001', text: '相关', section: 'results', claimType: 'empirical',
    evidenceIds: [], artifactIds: ['art-analysis-v1'], verification: 'supported'
  };
  const report = verifyClaims({ claims: [claim], artifacts: [art] });
  assert.equal(report.status, 'fail', `缺少 r/pValue 的相关条目通过校验：${JSON.stringify(report.failures)}`);
});

// ---- RT-G1-04 ToolRegistry.call 的 caller-supplied session/guard 可绕过预算/审计 ----
check('RT-G1-04a', 'ToolRegistry.call 不得接受调用方提供的 guard 绕过工具预算（不变量 16）', () => {
  const guard = new RuntimeGuard({ maxRetriesPerStep: 0, maxToolCallsPerRun: 1, maxTurns: 1 });
  const tr = new ToolRegistry({ guard, roles: { scout: { allowedTools: ['echo'] } } });
  const session = new SessionLog({ clock });
  tr.register({
    name: 'echo', description: 'echo',
    inputSchema: { type: 'object', properties: { x: { type: 'string' } }, required: ['x'], additionalProperties: false },
    outputSchema: { type: 'object', properties: { y: { type: 'string' } }, required: ['y'], additionalProperties: false },
    allowedRoles: ['scout'], deterministic: true, handler: ({ x }) => ({ y: x })
  });
  tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '1' }, session });
  assert.throws(() => tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '2' }, session }), { code: 'TOOL_BUDGET_EXCEEDED' });
  assert.throws(
    () => tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '3' }, session, guard: { consumeToolCall() { return 1; } } }),
    { code: 'TOOL_BUDGET_EXCEEDED' },
    '即使调用方传入自定义 guard，也必须被注册表绑定的预算守卫以 TOOL_BUDGET_EXCEEDED 拒绝'
  );
});

check('RT-G1-04b', 'ToolRegistry.call 不得通过 caller-supplied session 绕过注册表自身审计日志（不变量 9/11）', () => {
  const audit = new SessionLog({ clock });
  const tr = new ToolRegistry({ session: audit, roles: { scout: { allowedTools: ['echo'] } } });
  tr.register({
    name: 'echo', description: 'echo',
    inputSchema: { type: 'object', properties: { x: { type: 'string' } }, required: ['x'], additionalProperties: false },
    outputSchema: { type: 'object', properties: { y: { type: 'string' } }, required: ['y'], additionalProperties: false },
    allowedRoles: ['scout'], deterministic: true, handler: ({ x }) => ({ y: x })
  });
  const before = audit.size;
  const other = new SessionLog({ clock });
  tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '1' }, session: other });
  assert.equal(audit.size, before + 1, `主审计日志未记录工具调用（before=${before} after=${audit.size}，调用写到了外部 session）`);
});

// ---- RT-G1-05 ContextRefs 未被校验 ----
check('RT-G1-05a', 'verifySession/export 必须拒绝 step_finished 缺少 contextRefs 的会话（不变量 12）', () => {
  const { runtime, inputs } = createBuiltInRuntime({ root, clock });
  const at = runtime.run();
  const events = JSON.parse(JSON.stringify(at.session)).map((e) => {
    if (e.type === 'step_finished' && e.payload && e.payload.contextRefs) delete e.payload.contextRefs;
    return e;
  });
  const report = verifySession({
    sessionEvents: events,
    workspace: runtime.workspace,
    evidenceCards: at.evidenceCards,
    claims: at.claims,
    findings: at.findings,
    decisions: at.decisions,
    extraIds: [inputs.dataset.id, 'gate-01']
  });
  assert.equal(report.status, 'fail', `移除所有 contextRefs 后 verifySession 仍返回 ${report.status}`);
});

check('RT-G1-05b', 'verifySession/export 必须拒绝 contextRefs 含悬空 artifact/evidence/eventSeq', () => {
  const { runtime, inputs } = createBuiltInRuntime({ root, clock });
  const at = runtime.run();
  const events = JSON.parse(JSON.stringify(at.session)).map((e) => {
    if (e.type === 'step_finished' && e.payload && e.payload.contextRefs) {
      e.payload.contextRefs = { roleId: 'conductor', artifactIds: ['art-ghost-v1'], evidenceIds: ['ev-ghost'], eventSeqs: [9999] };
    }
    return e;
  });
  const report = verifySession({
    sessionEvents: events,
    workspace: runtime.workspace,
    evidenceCards: at.evidenceCards,
    claims: at.claims,
    findings: at.findings,
    decisions: at.decisions,
    extraIds: [inputs.dataset.id, 'gate-01']
  });
  assert.equal(report.status, 'fail', `悬空 contextRefs 后 verifySession 仍返回 ${report.status}`);
});

// ---- RT-G1-08 verifySession 健壮性 / 事件一致性边界 ----
check('RT-G1-08a', 'verifySession 遇到 null 事件应返回 fail 而不是抛 TypeError', () => {
  assert.doesNotThrow(() => {
    const r = verifySession({ sessionEvents: [null] });
    assert.equal(r.status, 'fail');
  });
});

check('RT-G1-08b', 'verifySession 必须拒绝重复的 finding_created 事件', () => {
  const { runtime, inputs } = createBuiltInRuntime({ root, clock });
  const at = runtime.run();
  const events = JSON.parse(JSON.stringify(at.session));
  const idx = events.findIndex((e) => e.type === 'finding_created');
  assert.ok(idx >= 0);
  const dup = JSON.parse(JSON.stringify(events[idx]));
  const insertAt = events.findIndex((e) => e.seq > dup.seq);
  events.splice(insertAt, 0, dup);
  events.forEach((e, i) => { e.seq = i + 1; });
  const report = verifySession({
    sessionEvents: events,
    workspace: runtime.workspace,
    evidenceCards: at.evidenceCards,
    claims: at.claims,
    findings: at.findings,
    decisions: at.decisions,
    extraIds: [inputs.dataset.id, 'gate-01']
  });
  assert.equal(report.status, 'fail', `重复 finding_created 仍返回 ${report.status}`);
});

check('RT-G1-08c', 'verifySession 必须拒绝把 step_started 事件的 trust 篡改为 user_input（不变量 15）', () => {
  const { runtime, inputs } = createBuiltInRuntime({ root, clock });
  const at = runtime.run();
  const events = JSON.parse(JSON.stringify(at.session)).map((e) => e.type === 'step_started' && e.stepId === 'scout' ? { ...e, trust: 'user_input' } : e);
  const report = verifySession({
    sessionEvents: events,
    workspace: runtime.workspace,
    evidenceCards: at.evidenceCards,
    claims: at.claims,
    findings: at.findings,
    decisions: at.decisions,
    extraIds: [inputs.dataset.id, 'gate-01']
  });
  assert.equal(report.status, 'fail', `step_started trust=user_input 仍返回 ${report.status}`);
});

const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({
  script: 'tests/redteam/g1-findings-repro.mjs',
  total: results.length,
  passed: results.length - failed.length,
  failed: failed.length,
  failedIds: failed.map((r) => r.id)
}, null, 2));
if (failed.length > 0) process.exitCode = 1;
