'use strict';
// T-09 修复回归测试（含对抗变体）：覆盖 RT-G1-01..06 与 RT-G1-08 的契约边界。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createBuiltInRuntime } = require('../../src/harness/demo.js');
const { ResearchRuntime } = require('../../src/harness/runtime.js');
const { SessionLog, CheckpointStore } = require('../../src/harness/session.js');
const { Workspace } = require('../../src/harness/workspace.js');
const { ToolRegistry } = require('../../src/harness/tools.js');
const { RuntimeGuard } = require('../../src/harness/guards.js');
const { verifyClaims, verifyAnalysisArtifacts, verifySession } = require('../../src/harness/verifier.js');
const { exportRunBundle, ExportError } = require('../../src/harness/export.js');
const { verifyReplayCheckpoint } = require('../../src/harness/replay.js');

const root = path.resolve(__dirname, '../..');
const clock = () => '2026-12-16T12:00:00.000Z';

function runBuiltIn(extra = {}) {
  return createBuiltInRuntime({ root, clock, ...extra });
}

function acceptAllBlockers(runtime) {
  for (const b of runtime.findings.filter((f) => f.severity === 'blocker' && f.status === 'open')) {
    runtime.applyGateDecisions([{ gateId: 'gate-01', findingId: b.id, action: 'accept_fix', reason: '接受修改', actor: 'human:owner' }]);
  }
  return runtime.snapshot();
}

function exportArgs(bundle, runtime, inputs) {
  return {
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
  };
}

function analysisArtifact(overrides = {}) {
  const payload = {
    n: 10,
    target: 'G3',
    missingStrategy: 'pairwise_complete',
    causalInference: false,
    summary: { n: 10, mean: 10, median: 10, stdev: 1, missing: 0 },
    correlations: {
      G2: { feature: 'G2', r: 0.9, pValue: 0.001, n: 10, missingPairs: 0, status: 'ok', missingStrategy: 'pairwise_complete' }
    },
    groupComparisons: {},
    ...overrides
  };
  return {
    id: 'art-analysis-v1', logicalKey: 'art-analysis', type: 'analysis', version: 1,
    producedBy: 'analyst', toolIds: [], sourceIds: [], payload, hash: 'fnv1a64:x', createdAt: clock()
  };
}

// ---------------- RT-G1-01 exportRunBundle 独立复核 ----------------

test('RT-G1-01 回归：exportRunBundle 不信任调用方 findings/decisions，独立复核 review open blocker 与 override 理由', () => {
  // 1) findings 传空 + mission 伪造成 done：仍必须从 workspace 最新 review 产物发现 open blocker
  const atGate = runBuiltIn();
  const at = atGate.runtime.run();
  assert.equal(at.status, 'waiting_human');
  assert.throws(() => exportRunBundle({
    mission: { ...at.mission, status: 'done' },
    sessionEvents: at.session,
    checkpoints: at.checkpoints,
    workspace: atGate.runtime.workspace,
    evidenceCards: at.evidenceCards,
    claims: at.claims,
    findings: [],
    decisions: [],
    inputHashes: atGate.inputs.inputHashes,
    limitations: at.limitations,
    engineVersion: at.engineVersion,
    provenance: at.provenance,
    extraIds: [atGate.inputs.dataset.id, atGate.inputs.dataset.name, 'gate-01']
  }), { name: 'ExportError' });

  // 2) 调用方伪造 findings 状态为 resolved（review 仍 open）→ 仍拒绝
  const forgedFindings = at.findings.map((f) => f.severity === 'blocker' ? { ...f, status: 'resolved' } : f);
  assert.throws(() => exportRunBundle({
    mission: { ...at.mission, status: 'done' },
    sessionEvents: at.session,
    checkpoints: at.checkpoints,
    workspace: atGate.runtime.workspace,
    evidenceCards: at.evidenceCards,
    claims: at.claims,
    findings: forgedFindings,
    decisions: [],
    inputHashes: atGate.inputs.inputHashes,
    limitations: at.limitations,
    engineVersion: at.engineVersion,
    provenance: at.provenance,
    extraIds: [atGate.inputs.dataset.id, atGate.inputs.dataset.name, 'gate-01']
  }), { name: 'ExportError' });

  // 3) 正常流程导出不回归
  const okRun = runBuiltIn();
  okRun.runtime.run();
  acceptAllBlockers(okRun.runtime);
  const exported = okRun.runtime.exportRun();
  const ok = exportRunBundle(exportArgs(exported.bundle, okRun.runtime, okRun.inputs));
  assert.equal(ok.bundle.mission.status, 'done');
  assert.ok(ok.markdown.includes('# Study Agent 研究档案'));

  // 4) findings 缺失（即使 review 已清 blocker）→ 拒绝
  assert.throws(() => exportRunBundle({
    ...exportArgs(exported.bundle, okRun.runtime, okRun.inputs),
    findings: []
  }), { name: 'ExportError' });

  // 5) 伪造 decisions（删除全部 decision 但 review 标记 resolved）→ 拒绝
  assert.throws(() => exportRunBundle({
    ...exportArgs(exported.bundle, okRun.runtime, okRun.inputs),
    decisions: []
  }), { name: 'ExportError' });

  // 6) 空白 override 理由（同时篡改 GateDecision 与 gate_decided 事件）→ 拒绝
  const ovRun = runBuiltIn();
  const ovAt = ovRun.runtime.run();
  for (const b of ovAt.findings.filter((f) => f.severity === 'blocker' && f.status === 'open')) {
    ovRun.runtime.applyGateDecisions([{ gateId: 'gate-01', findingId: b.id, action: 'override', reason: '合法理由', actor: 'human:owner' }]);
  }
  const ovExported = ovRun.runtime.exportRun();
  const tampered = JSON.parse(JSON.stringify(ovExported.bundle));
  tampered.decisions[0].reason = '   ';
  const gateEvent = tampered.session.find((e) => e.type === 'gate_decided');
  gateEvent.payload.reason = '   ';
  if (gateEvent.payload.decision) gateEvent.payload.decision.reason = '   ';
  assert.throws(() => exportRunBundle(exportArgs(tampered, ovRun.runtime, ovRun.inputs)), { name: 'ExportError' });

  // 7) 伪造一条无 gate_decided 对应的决定 → 拒绝
  const forgedDecisions = [...exported.bundle.decisions, {
    gateId: 'gate-01', findingId: exported.bundle.findings[0].id, action: 'override',
    reason: '伪造决定', actor: 'human:owner', at: clock()
  }];
  assert.throws(() => exportRunBundle({
    ...exportArgs(exported.bundle, okRun.runtime, okRun.inputs),
    decisions: forgedDecisions
  }), { name: 'ExportError' });
});

// ---------------- RT-G1-02 checkpoint / replay 篡改 ----------------

test('RT-G1-02 回归：CheckpointStore.verify 与 verifyReplayCheckpoint 检出删空/缺键/多余哈希与 lastSeq 越界', () => {
  const session = new SessionLog({ clock });
  const workspace = new Workspace({ session, clock });
  const a1 = workspace.writeArtifact({ logicalKey: 'art-x', type: 'protocol', producedBy: 'methodologist', payload: { x: 1 } });
  const store = new CheckpointStore({ clock });
  const cp = store.create({ runId: 'run-001', session, workspace, completedStepIds: ['frame'] });
  assert.equal(store.verify(cp, workspace).ok, true);

  const emptied = store.verify({ ...cp, artifactHashes: {} }, workspace);
  assert.equal(emptied.ok, false);
  assert.ok(emptied.mismatches.some((m) => m.reason === 'missing_hash' && m.artifactId === a1.id));

  const missingOne = store.verify({ ...cp, artifactHashes: { ...cp.artifactHashes, [a1.id]: undefined } }, workspace);
  assert.equal(missingOne.ok, false);

  const extra = store.verify({ ...cp, artifactHashes: { ...cp.artifactHashes, 'art-ghost-v1': 'fnv1a64:0000000000000000' } }, workspace);
  assert.equal(extra.ok, false);
  assert.ok(extra.mismatches.some((m) => m.reason === 'unexpected_hash'));

  const outOfRange = store.verify({ ...cp, lastSeq: 999 }, workspace);
  assert.equal(outOfRange.ok, false);
  assert.ok(outOfRange.mismatches.some((m) => m.reason === 'lastSeq_out_of_range'));

  const wrongHash = store.verify({ ...cp, artifactHashes: { ...cp.artifactHashes, [a1.id]: 'fnv1a64:ffffffffffffffff' } }, workspace);
  assert.equal(wrongHash.ok, false);

  // 正常历史 checkpoint（后续新增产物）仍应通过：集合按 lastSeq 时点比较
  const cp2 = store.create({ runId: 'run-001', session, workspace, completedStepIds: ['frame', 'design'] });
  workspace.writeArtifact({ logicalKey: 'art-x', type: 'protocol', producedBy: 'methodologist', payload: { x: 2 } });
  assert.equal(store.verify(cp2, workspace).ok, true);
  assert.equal(store.verify(cp, workspace).ok, true);

  // verifyReplayCheckpoint：清空原 checkpoint hashes / lastSeq 越界 / 重放产物 hash 篡改
  const r1 = runBuiltIn();
  const snap = r1.runtime.run();
  const gateCp = snap.checkpoints.at(-1);
  const r2 = runBuiltIn();
  const snap2 = r2.runtime.run();
  assert.equal(verifyReplayCheckpoint(snap, snap2, gateCp.id).ok, true);

  assert.equal(verifyReplayCheckpoint({ ...snap, checkpoints: [{ ...gateCp, artifactHashes: {} }] }, snap, gateCp.id).ok, false);
  assert.equal(verifyReplayCheckpoint(snap, snap2, gateCp.id).ok, true);
  assert.equal(verifyReplayCheckpoint({ ...snap, checkpoints: [{ ...gateCp, lastSeq: 999 }] }, snap, gateCp.id).ok, false);
  const tamperedReplay = JSON.parse(JSON.stringify(snap2));
  tamperedReplay.artifacts[0].hash = 'fnv1a64:0000000000000000';
  const rp = verifyReplayCheckpoint(snap, tamperedReplay, gateCp.id);
  assert.equal(rp.ok, false);
  assert.ok(rp.mismatches.some((m) => m.artifactId === tamperedReplay.artifacts[0].id));
});

// ---------------- RT-G1-03 统计校验 ----------------

test('RT-G1-03 回归：n=0/1 相关、缺 r/pValue 的 status=ok 均 fail；合法统计与 insufficient_n 正常通过', () => {
  const claim = {
    id: 'clm-001', text: 'r = 0.9', section: 'results', claimType: 'empirical',
    evidenceIds: [], artifactIds: ['art-analysis-v1'], verification: 'supported',
    numberRefs: [{ name: 'r', value: 0.9, sourceArtifactId: 'art-analysis-v1', sourcePath: 'correlations.G2.r' }]
  };
  const normal = verifyClaims({ claims: [claim], artifacts: [analysisArtifact()] });
  assert.equal(normal.status, 'pass', JSON.stringify(normal.failures));

  for (const n of [0, 1]) {
    const art = analysisArtifact({
      n,
      summary: { n },
      correlations: { G2: { feature: 'G2', r: 0.99, pValue: 0.01, n, missingPairs: 0, status: 'ok', missingStrategy: 'pairwise_complete' } }
    });
    const report = verifyClaims({ claims: [claim], artifacts: [art] });
    assert.equal(report.status, 'fail', `n=${n}`);
    assert.ok(report.failures.some((f) => f.code === 'stat_insufficient_n'));
  }

  // 合法的 insufficient_n 结果（r/pValue 为 null）可通过
  const insufficient = analysisArtifact({
    n: 1,
    summary: { n: 1 },
    correlations: { G2: { feature: 'G2', r: null, pValue: null, n: 1, missingPairs: 0, status: 'insufficient_n', missingStrategy: 'pairwise_complete' } }
  });
  assert.equal(verifyAnalysisArtifacts({ artifacts: [insufficient] }).status, 'pass');

  // status=ok 但缺 r 或 pValue
  for (const entry of [
    { feature: 'G2', n: 10, status: 'ok', pValue: 0.01, missingStrategy: 'pairwise_complete' },
    { feature: 'G2', n: 10, status: 'ok', r: 0.5, missingStrategy: 'pairwise_complete' },
    { feature: 'G2', n: 10, status: 'ok', r: 0.5, pValue: null, missingStrategy: 'pairwise_complete' }
  ]) {
    const art = analysisArtifact({ correlations: { G2: entry } });
    const report = verifyAnalysisArtifacts({ artifacts: [art] });
    assert.equal(report.status, 'fail');
    assert.ok(report.failures.some((f) => f.code === 'stat_correlation_invalid'));
  }
});

// ---------------- RT-G1-04 ToolRegistry 守卫/审计不可覆盖 ----------------

test('RT-G1-04 回归：ToolRegistry.call 忽略调用方 guard/session，预算与主审计始终生效', () => {
  const guard = new RuntimeGuard({ maxRetriesPerStep: 0, maxToolCallsPerRun: 1, maxTurns: 1 });
  const audit = new SessionLog({ clock });
  const tr = new ToolRegistry({ session: audit, guard, roles: { scout: { allowedTools: ['echo'] } } });
  tr.register({
    name: 'echo', description: 'echo',
    inputSchema: { type: 'object', properties: { x: { type: 'string' } }, required: ['x'], additionalProperties: false },
    outputSchema: { type: 'object', properties: { y: { type: 'string' } }, required: ['y'], additionalProperties: false },
    allowedRoles: ['scout'], deterministic: true, handler: ({ x }) => ({ y: x })
  });
  const other = new SessionLog({ clock });
  assert.deepEqual(tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '1' }, session: other }), { y: '1' });
  assert.equal(audit.size, 1);
  assert.equal(other.size, 0);
  assert.throws(() => tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '2' }, session: other }), { code: 'TOOL_BUDGET_EXCEEDED' });
  assert.throws(() => tr.call({
    toolName: 'echo', roleId: 'scout', args: { x: '3' }, session: other,
    guard: { consumeToolCall() { return 1; } }
  }), { code: 'TOOL_BUDGET_EXCEEDED' });
  assert.equal(audit.size, 3, '被拒绝的调用也必须写入注册表主审计');
  assert.equal(other.size, 0);
});

// ---------------- RT-G1-05 ContextRefs 校验 ----------------

test('RT-G1-05 回归：verifySession 拦截缺失/悬空 ContextRefs，合法会话仍 pass', () => {
  const built = runBuiltIn();
  const at = built.runtime.run();
  const baseArgs = {
    workspace: built.runtime.workspace,
    evidenceCards: at.evidenceCards,
    claims: at.claims,
    findings: at.findings,
    decisions: at.decisions,
    extraIds: [built.inputs.dataset.id, 'gate-01']
  };
  assert.equal(verifySession({ ...baseArgs, sessionEvents: at.session }).status, 'pass');

  const missing = JSON.parse(JSON.stringify(at.session)).map((e) => {
    if (e.type === 'step_finished' && e.payload && e.payload.contextRefs) delete e.payload.contextRefs;
    return e;
  });
  const missRes = verifySession({ ...baseArgs, sessionEvents: missing });
  assert.equal(missRes.status, 'fail');
  assert.ok(missRes.failures.some((f) => f.code === 'context_refs_missing'));

  for (const badRefs of [
    { roleId: 'conductor', artifactIds: ['art-ghost-v1'], evidenceIds: [], eventSeqs: [] },
    { roleId: 'conductor', artifactIds: [], evidenceIds: ['ev-ghost'], eventSeqs: [] },
    { roleId: 'conductor', artifactIds: [], evidenceIds: [], eventSeqs: [9999] },
    { roleId: 'ghost-role', artifactIds: [], evidenceIds: [], eventSeqs: [] }
  ]) {
    const events = JSON.parse(JSON.stringify(at.session)).map((e) => {
      if (e.type === 'step_finished' && e.payload && e.payload.contextRefs) e.payload.contextRefs = badRefs;
      return e;
    });
    const report = verifySession({ ...baseArgs, sessionEvents: events });
    assert.equal(report.status, 'fail', JSON.stringify(badRefs));
    assert.ok(report.failures.some((f) => f.code.startsWith('context_refs_')));
  }
});

// ---------------- RT-G1-08 verifySession 健壮性 / 一致性 ----------------

test('RT-G1-08 回归：null 事件不崩溃、重复 finding_created 与 trust 篡改均 fail', () => {
  assert.doesNotThrow(() => {
    const r = verifySession({ sessionEvents: [null] });
    assert.equal(r.status, 'fail');
  });

  const built = runBuiltIn();
  const at = built.runtime.run();
  const baseArgs = {
    workspace: built.runtime.workspace,
    evidenceCards: at.evidenceCards,
    claims: at.claims,
    findings: at.findings,
    decisions: at.decisions,
    extraIds: [built.inputs.dataset.id, 'gate-01']
  };

  const events = JSON.parse(JSON.stringify(at.session));
  const idx = events.findIndex((e) => e.type === 'finding_created');
  const dup = JSON.parse(JSON.stringify(events[idx]));
  const insertAt = events.findIndex((e) => e.seq > dup.seq);
  events.splice(insertAt, 0, dup);
  events.forEach((e, i) => { e.seq = i + 1; });
  const dupRes = verifySession({ ...baseArgs, sessionEvents: events });
  assert.equal(dupRes.status, 'fail');
  assert.ok(dupRes.failures.some((f) => f.code === 'finding_event_duplicate'));

  const tamperedTrust = JSON.parse(JSON.stringify(at.session)).map((e) => (e.type === 'step_started' ? { ...e, trust: 'user_input' } : e));
  const trustRes = verifySession({ ...baseArgs, sessionEvents: tamperedTrust });
  assert.equal(trustRes.status, 'fail');
  assert.ok(trustRes.failures.some((f) => f.code === 'trust_violation'));
});

// ---------------- RT-G1-06 去写死 / 显式降级 / 动态 N ----------------

test('RT-G1-06 回归：任意问题不得写死数学标题，无法支持时明确降级且可正常走完闸门', () => {
  const built = runBuiltIn();
  const customQ = '完全不同的研究问题：咖啡摄入量与睡眠时长有关联吗？';
  const rt = new ResearchRuntime({ ...built.inputs, mission: { ...built.inputs.mission, question: customQ }, clock });
  const atGate = rt.run();
  assert.equal(atGate.status, 'waiting_human');
  const brief = atGate.artifacts.find((a) => a.type === 'mission_brief');
  assert.equal(brief.payload.question, customQ);
  assert.equal(brief.payload.questionSupport.supported, false);
  assert.equal(brief.payload.reportTitle.includes('数学成绩'), false);
  assert.ok(brief.payload.scope.join(' ').includes('不在当前内置数据集'));
  assert.ok(brief.payload.limitations.join(' ').includes('不支持回答该研究问题'));
  assert.deepEqual(brief.payload.hypotheses.map((h) => h.status), ['needs_data']);

  const draftV1 = atGate.artifacts.find((a) => a.id === 'art-draft-v1');
  const titleLine = draftV1.payload.markdown.split(/\r?\n/).find((l) => l.startsWith('# 研究备忘'));
  assert.equal(titleLine.includes('数学成绩'), false, titleLine);
  assert.ok(draftV1.payload.markdown.includes(customQ));
  assert.ok(atGate.claims.some((c) => c.text.includes(customQ) && c.text.includes('降级说明')));
  assert.ok(atGate.claims.some((c) => c.text.includes('内置演示') && c.text.includes(customQ)));

  // 正常走完人工闸门并导出（降级后仍不能跳过 Gate，导出成功且标题仍不写死数学任务）
  acceptAllBlockers(rt);
  const done = rt.snapshot();
  assert.equal(done.status, 'done');
  const exported = rt.exportRun();
  const previewTitle = exported.markdown.split(/\r?\n/).find((l) => l.startsWith('# 研究备忘')) || '';
  const exportTitle = (exported.bundle.artifacts.find((a) => a.type === 'draft' && a.version === 2) || {}).payload?.title || '';
  assert.equal(previewTitle.includes('数学成绩'), false, previewTitle);
  assert.equal(exportTitle.includes('影响高中生数学成绩的关键因素'), false, exportTitle);
});

test('RT-G1-06 回归：数据集行数变化时 N 跟随实际数据变化，不残留硬编码 N=395', () => {
  const built = runBuiltIn();
  const lines = built.inputs.dataset.csvText.trimEnd().split(/\r?\n/);
  const csv100 = lines.slice(0, 101).join('\n') + '\n';
  const rt = new ResearchRuntime({
    ...built.inputs,
    dataset: { ...built.inputs.dataset, csvText: csv100 },
    clock
  });
  const atGate = rt.run();
  assert.equal(atGate.status, 'waiting_human');
  const analysis = atGate.artifacts.find((a) => a.type === 'analysis');
  assert.equal(analysis.payload.n, 100);
  const brief = atGate.artifacts.find((a) => a.type === 'mission_brief');
  assert.equal(brief.payload.dataset.rowCount, 100);
  assert.match(brief.payload.limitations.join(' '), /N=100/);
  assert.equal(brief.payload.limitations.join(' ').includes('N=395'), false);
  assert.equal(brief.payload.scope.join(' ').includes('N=395'), false);
  assert.match(brief.payload.scope.join(' '), /N=100/);
  const protocol = atGate.artifacts.find((a) => a.type === 'protocol');
  assert.match(protocol.payload.limitations.join(' '), /N=100/);
  assert.equal(protocol.payload.limitations.join(' ').includes('N=395'), false);
  const draftV1 = atGate.artifacts.find((a) => a.id === 'art-draft-v1');
  assert.equal(draftV1.payload.markdown.includes('N=395'), false);
  assert.match(draftV1.payload.markdown, /N=100/);
  assert.equal(atGate.limitations.join(' ').includes('N=395'), false);
  assert.match(atGate.limitations.join(' '), /N=100/);

  // 默认内置任务（395 行）输出契约回归
  const normal = runBuiltIn();
  const at = normal.runtime.run();
  assert.equal(at.claims.length, 12);
  assert.equal(at.findings.length, 5);
  assert.equal(at.findings.filter((f) => f.severity === 'blocker' && f.status === 'open').length, 3);
  assert.equal(at.artifacts.find((a) => a.type === 'dataset_profile').payload.rowCount, 395);
});
