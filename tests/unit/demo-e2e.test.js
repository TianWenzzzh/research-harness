'use strict';
// T-06 端到端验收：内置演示任务 7 阶段 + HUMAN_GATE（REVIEW→FINALIZE 之间的门控等待状态）、真实 UCI 统计、
// 确定性角色、审稿 blocker、人工 Gate 三种动作（accept_fix / edit / override）与留痕、档案与 RunBundle。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runBuiltInDemo, createBuiltInRuntime } = require('../../src/harness/demo.js');
const { PHASES, ENGINE_VERSION, WORKFLOW_STEPS } = require('../../src/harness/runtime.js');
const { verifySession, verifyClaims, verifyProvenance } = require('../../src/harness/verifier.js');
const { computeArtifactHash } = require('../../src/harness/workspace.js');

const root = path.resolve(__dirname, '../..');

function independentG3() {
  const text = fs.readFileSync(path.join(root, 'src/data/uci-student-performance/student-mat.csv'), 'utf8');
  const lines = text.trimEnd().split(/\r?\n/);
  const values = lines.slice(1).map((line) => Number(line.split(';').at(-1).replace(/"/g, '')));
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sorted = [...values].sort((a, b) => a - b);
  const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  return { n, mean, median, min: sorted[0], max: sorted.at(-1) };
}

function blockersOf(snapshot) {
  return snapshot.findings.filter((f) => f.severity === 'blocker' && f.status === 'open');
}

test('内置演示：7 阶段固定顺序 + HUMAN_GATE 是 REVIEW 与 FINALIZE 之间门控，不计第 8 阶段', () => {
  assert.deepEqual(PHASES, ['FRAME', 'SCOUT', 'DESIGN', 'ANALYZE', 'DRAFT', 'REVIEW', 'FINALIZE']);
  const gateIndex = WORKFLOW_STEPS.findIndex((s) => s.id === 'human_gate');
  const reviewIndex = WORKFLOW_STEPS.findIndex((s) => s.id === 'review');
  const finalizeIndex = WORKFLOW_STEPS.findIndex((s) => s.id === 'finalize');
  assert.equal(gateIndex, reviewIndex + 1);
  assert.equal(finalizeIndex, gateIndex + 1);
  assert.equal(WORKFLOW_STEPS[gateIndex].kind, 'gate');
  assert.equal(PHASES.includes('HUMAN_GATE'), false);
  assert.equal(ENGINE_VERSION.includes('0.2.1'), true);
});

test('内置演示运行到 HUMAN_GATE：真实产出产物、stats 带 n/缺失说明、至少 1 条 open blocker', () => {
  const result = runBuiltInDemo({ root, autoDecide: false });
  const { atGate } = result;
  assert.equal(atGate.status, 'waiting_human');
  assert.equal(atGate.gateWaitState, 'HUMAN_GATE');
  assert.equal(atGate.mission.status, 'waiting_human');
  assert.equal(atGate.workflowSteps.find((s) => s.id === 'human_gate').status, 'waiting_human');
  assert.equal(atGate.workflowSteps.find((s) => s.id === 'review').status, 'done');
  assert.equal(atGate.workflowSteps.find((s) => s.id === 'finalize').status, 'pending');
  assert.ok(atGate.finalizeBlocked === true || atGate.status === 'waiting_human');

  // 7 阶段（REVIEW 为止）均真实产出产物
  const types = new Set(atGate.artifacts.map((a) => a.type));
  for (const type of ['mission_brief', 'evidence_set', 'protocol', 'dataset_profile', 'analysis', 'claim_ledger', 'draft', 'review']) {
    assert.ok(types.has(type), `缺少产物类型 ${type}`);
  }
  assert.equal(types.has('dossier'), false, '未通过人工闸门不得生成定稿档案');
  for (const artifact of atGate.artifacts) {
    assert.equal(artifact.id, `${artifact.logicalKey}-v${artifact.version}`);
    assert.equal(artifact.hash, computeArtifactHash(artifact));
  }

  // 证据集与来源
  const evidenceSet = atGate.artifacts.find((a) => a.type === 'evidence_set');
  assert.ok(evidenceSet.payload.cards.length >= 1);
  const card = evidenceSet.payload.cards[0];
  assert.equal(typeof card.source, 'string');
  assert.equal(typeof card.quote, 'string');
  assert.equal(typeof card.category, 'string');
  assert.match(card.sourceHash, /^(?:(?:sha256:|fnv1a64:)?[0-9a-f]{64}|fnv1a64:[0-9a-f]+)$/);

  // 真实 UCI 统计，与独立计算一致
  const expected = independentG3();
  const analysis = atGate.artifacts.find((a) => a.type === 'analysis');
  assert.equal(analysis.payload.n, 395);
  assert.equal(analysis.payload.missingStrategy, 'pairwise_complete');
  assert.match(analysis.payload.missingNote, /不填补|缺失/);
  assert.equal(analysis.payload.causalInference, false);
  assert.equal(analysis.payload.summary.n, expected.n);
  assert.equal(analysis.payload.summary.missing, 0);
  assert.ok(Math.abs(analysis.payload.summary.mean - expected.mean) < 1e-9);
  assert.equal(analysis.payload.summary.median, expected.median);
  assert.equal(analysis.payload.summary.min, expected.min);
  assert.equal(analysis.payload.summary.max, expected.max);
  for (const [feature, c] of Object.entries(analysis.payload.correlations)) {
    assert.equal(Number.isInteger(c.n), true, `${feature}.n 必须是整数`);
    assert.equal(typeof c.missingStrategy, 'string');
    assert.match(c.interpretation, /不代表因果/);
    if (feature === 'G2') assert.ok(c.r > 0.8 && c.n === 395);
  }
  for (const [variable, g] of Object.entries(analysis.payload.groupComparisons)) {
    assert.equal(typeof g.missingStrategy, 'string');
    for (const [key, group] of Object.entries(g.groups)) {
      assert.equal(Number.isInteger(group.n), true, `${variable}.${key}.n`);
    }
  }
  const datasetProfile = atGate.artifacts.find((a) => a.type === 'dataset_profile');
  assert.equal(datasetProfile.payload.rowCount, 395);
  assert.equal(datasetProfile.payload.columnCount, 33);
  assert.equal(datasetProfile.payload.missingTotal, 0);
  assert.match(datasetProfile.payload.provenance.sha256, /^[0-9a-f]{64}$/);

  // 主张：无依据/过度推断主张不得标 supported；数字引用与统计产物一致
  assert.ok(atGate.claims.length >= 4);
  for (const c of atGate.claims) {
    if (c.verification === 'supported') {
      assert.ok(c.evidenceIds.length > 0 || c.artifactIds.length > 0, `supported 主张 ${c.id} 缺少引用`);
    }
  }
  const overreach = atGate.claims.find((c) => /直接提高|主要原因/.test(c.text));
  assert.ok(overreach, '演示初稿应含待审稿的过度推断/无依据主张');
  assert.notEqual(overreach.verification, 'supported');

  // 审稿：至少 1 条 blocker，覆盖过度推断与无依据
  const review = atGate.artifacts.find((a) => a.type === 'review');
  assert.ok(review.payload.findings.length >= 2);
  const openBlockers = blockersOf(atGate);
  assert.ok(openBlockers.length >= 1);
  assert.ok(openBlockers.some((f) => f.category === 'overreach'));
  assert.ok(openBlockers.some((f) => f.category === 'no_evidence'));
  assert.equal(atGate.findings.every((f) => f.status === 'open'), true);
  assert.ok(atGate.events.some((e) => e.type === 'gate_waiting'));
  assert.ok(atGate.events.some((e) => e.type === 'finding_created'));

  // SessionLog seq 连续、事件可解析
  const sessionReport = verifySession({
    sessionEvents: atGate.session,
    artifacts: atGate.artifacts,
    evidenceCards: atGate.evidenceCards,
    claims: atGate.claims,
    findings: atGate.findings,
    decisions: atGate.decisions,
    extraIds: ['ds-uci-student-mat', 'gate-01']
  });
  assert.equal(sessionReport.status, 'pass', JSON.stringify(sessionReport.failures));

  // 每个角色执行产生 ContextRefs，且引用存在
  const roles = new Set(atGate.contextRefs.map((r) => r.roleId));
  for (const role of ['conductor', 'scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer']) {
    assert.ok(roles.has(role), `缺少角色 ${role} 的 ContextRefs`);
  }
  const artifactIds = new Set(atGate.artifacts.map((a) => a.id));
  const evidenceIds = new Set(atGate.evidenceCards.map((c) => c.id));
  const seqs = new Set(atGate.session.map((e) => e.seq));
  for (const ref of atGate.contextRefs) {
    for (const id of ref.artifactIds) assert.ok(artifactIds.has(id), `ContextRefs 悬空 artifact ${id}`);
    for (const id of ref.evidenceIds) assert.ok(evidenceIds.has(id), `ContextRefs 悬空 evidence ${id}`);
    for (const seq of ref.eventSeqs) assert.ok(seqs.has(seq), `ContextRefs 悬空 event ${seq}`);
  }
  const stepFinishedWithContext = atGate.session.filter((e) => e.type === 'step_finished' && e.payload.contextRefs);
  assert.ok(stepFinishedWithContext.length >= 6, 'step_finished 事件应记录 ContextRefs');
});

test('内置演示默认 accept_fix：生成新版本草稿、解决 blocker、产出 dossier 与完整 RunBundle', () => {
  const result = runBuiltInDemo({ root });
  const { atGate, snapshot, bundle, markdown, runtime } = result;
  assert.equal(snapshot.status, 'done');
  assert.equal(snapshot.mission.status, 'done');
  assert.equal(snapshot.workflowSteps.every((s) => s.status === 'done'), true);
  assert.ok(snapshot.decisions.length >= 1);
  for (const d of snapshot.decisions) {
    assert.equal(d.gateId, 'gate-01');
    assert.equal(d.action, 'accept_fix');
    assert.equal(d.actor, 'human:demo-operator');
    assert.ok(d.reason.trim().length > 0);
    assert.match(d.at, /^\d{4}-\d{2}-\d{2}T/);
    assert.ok(d.findingId);
  }
  // 只有 blocker 阻断定稿；T-08 演示语料（weak）产生的 major 提示不阻断，仍保持 open 作为透明说明
  const blockerFindingsAfter = snapshot.findings.filter((f) => f.severity === 'blocker');
  assert.ok(blockerFindingsAfter.length >= 1);
  assert.equal(blockerFindingsAfter.every((f) => f.status === 'resolved'), true);
  assert.equal(snapshot.findings.some((f) => f.severity === 'blocker' && f.status === 'open'), false);

  // 新版本新 id：草稿 v2 supersedes v1，旧记录不可覆盖
  const draftV1 = snapshot.artifacts.find((a) => a.id === 'art-draft-v1');
  const draftV2 = snapshot.artifacts.find((a) => a.id === 'art-draft-v2');
  assert.ok(draftV1 && draftV2);
  assert.equal(draftV2.supersedes, draftV1.id);
  assert.equal(draftV2.version, 2);
  assert.notEqual(draftV2.hash, draftV1.hash);
  assert.match(draftV1.payload.markdown, /直接提高数学成绩/);
  assert.doesNotMatch(draftV2.payload.markdown, /可以直接提高数学成绩/);
  assert.ok(draftV2.payload.markdown.includes('不代表因果') || draftV2.payload.markdown.includes('不能推断因果'));
  assert.ok(snapshot.artifacts.some((a) => a.id === 'art-claim-ledger-v2'));
  assert.ok(snapshot.artifacts.some((a) => a.id === 'art-review-v2'));
  assert.equal(snapshot.contextRefs.some((r) => r.roleId === 'conductor' && r.artifactIds.includes('art-draft-v2')), true);

  const dossier = snapshot.artifacts.find((a) => a.type === 'dossier');
  assert.ok(dossier);
  assert.equal(dossier.version, 1);
  assert.equal(dossier.payload.brand, 'Study Agent');
  assert.equal(dossier.payload.decisions.length, snapshot.decisions.length);
  assert.ok(dossier.sourceIds.includes(draftV2.id));
  assert.ok(dossier.sourceIds.includes('art-analysis-v1'));

  // RunBundle 完整
  assert.equal(bundle.schemaVersion, '0.2.1');
  assert.equal(bundle.engineVersion, ENGINE_VERSION);
  assert.equal(bundle.mission.status, 'done');
  for (const key of ['mission', 'session', 'events', 'checkpoints', 'artifacts', 'evidence', 'claims', 'findings', 'decisions', 'hashes', 'limitations']) {
    assert.ok(key in bundle, `RunBundle 缺少 ${key}`);
  }
  assert.ok(Array.isArray(bundle.session) && bundle.session.length >= 20);
  assert.deepEqual(bundle.session.map((e) => e.seq), bundle.session.map((_, i) => i + 1));
  assert.equal(bundle.events.length, bundle.session.length);
  assert.equal(bundle.artifacts.length, snapshot.artifacts.length);
  assert.equal(bundle.evidence.length, snapshot.evidenceCards.length);
  // blocker 必须全部已处理；T-08 演示语料（weak）的 major 提示不阻断定稿，保持 open 以便透明披露
  assert.equal(bundle.findings.filter((f) => f.severity === 'blocker').every((f) => f.status === 'resolved'), true);
  assert.equal(bundle.findings.some((f) => f.severity === 'blocker' && f.status === 'open'), false);
  assert.equal(bundle.findings.filter((f) => f.severity !== 'blocker').every((f) => f.status === 'open'), true);
  assert.equal(bundle.decisions.length, snapshot.decisions.length);
  assert.match(bundle.hashes.inputs['public-samples/uci-student-performance.source.json'], /^[0-9a-f]{64}$/);
  assert.match(bundle.hashes.inputs['src/data/uci-student-performance/student-mat.csv'], /^[0-9a-f]{64}$/);
  assert.deepEqual(bundle.hashes.outputs, runtime.workspace.artifactHashes());
  assert.ok(bundle.hashes.outputs['art-draft-v2']);
  assert.equal('art-draft' in bundle.hashes.outputs, false);
  assert.ok(bundle.limitations.some((x) => /因果/.test(x)));
  assert.ok(bundle.limitations.some((x) => /395|葡萄牙/.test(x)));

  // 校验器全绿
  const claimsReport = verifyClaims({
    claims: bundle.claims,
    evidenceCards: bundle.evidence,
    artifacts: bundle.artifacts,
    findings: bundle.findings,
    decisions: bundle.decisions
  });
  assert.equal(claimsReport.status, 'pass', JSON.stringify(claimsReport.failures));
  const provenanceReport = verifyProvenance({ evidenceCards: bundle.evidence, provenance: snapshot.provenance });
  assert.equal(provenanceReport.status, 'pass', JSON.stringify(provenanceReport.failures));
  const sessionReport = verifySession({
    sessionEvents: bundle.session,
    artifacts: bundle.artifacts,
    evidenceCards: bundle.evidence,
    claims: bundle.claims,
    findings: bundle.findings,
    decisions: bundle.decisions,
    extraIds: ['ds-uci-student-mat', 'gate-01']
  });
  assert.equal(sessionReport.status, 'pass', JSON.stringify(sessionReport.failures));

  // checkpoint 可回溯且与产物一致
  assert.ok(bundle.checkpoints.length >= 7);
  for (const cp of bundle.checkpoints) {
    assert.equal(runtime.checkpointStore.verify(cp, runtime.workspace).ok, true);
    assert.ok(cp.completedStepIds.length >= 1);
    for (const key of Object.keys(cp.artifactHashes)) {
      assert.ok(key.includes('-v'), 'checkpoint artifactHashes 键必须是具体版本 id');
    }
  }
  assert.equal(bundle.checkpoints.at(-1).completedStepIds.includes('finalize'), true);

  // 导出文案统一 Study Agent，不出现旧工作名
  assert.ok(markdown.includes('Study Agent'));
  assert.equal(markdown.includes('研枢'), false);
  assert.equal(JSON.stringify(bundle).includes('研枢'), false);
  for (const needle of ['证据卡', '研究设计', '数据画像', '分析结果', '审稿', '人工决定', '已知局限', '相关不等于因果']) {
    assert.ok(markdown.includes(needle), `dossier 缺少 ${needle}`);
  }
  assert.match(markdown, /真实公开数据|真实公开文献/);
  assert.ok(markdown.includes(snapshot.decisions[0].reason));
  assert.ok(markdown.includes('Study Agent') && markdown.includes(ENGINE_VERSION));
});

test('内置演示 override：无理由/非人类被拒；带理由人类 override 记 overridden（非 resolved）并留痕', () => {
  const { runtime, atGate } = runBuiltInDemo({ root, autoDecide: false });
  const blockers = blockersOf(atGate);
  assert.ok(blockers.length >= 2);

  assert.throws(
    () => runtime.applyGateDecisions([{ gateId: 'gate-01', findingId: blockers[0].id, action: 'override', reason: '  ', actor: 'human:owner' }]),
    { code: 'MISSING_REASON' }
  );
  assert.equal(runtime.status, 'waiting_human');
  assert.equal(runtime.snapshot().decisions.length, 0);
  assert.throws(
    () => runtime.applyGateDecisions([{ gateId: 'gate-01', findingId: blockers[0].id, action: 'override', reason: '保留', actor: 'agent:synthesizer' }]),
    { code: 'NON_HUMAN_OVERRIDE' }
  );
  assert.equal(runtime.status, 'waiting_human');

  const decisions = blockers.map((b) => ({
    gateId: 'gate-01',
    findingId: b.id,
    action: 'override',
    reason: `人工确认保留原句并已标注为局限（${b.category}）`,
    actor: 'human:owner'
  }));
  const final = runtime.applyGateDecisions(decisions);
  assert.equal(final.status, 'done');
  assert.equal(final.decisions.length, blockers.length);
  for (const d of final.decisions) {
    assert.equal(d.action, 'override');
    assert.equal(d.actor, 'human:owner');
    assert.ok(d.reason.length > 0);
  }
  const blockerIds = new Set(blockers.map((b) => b.id));
  assert.equal(final.findings.filter((f) => blockerIds.has(f.id)).every((f) => f.status === 'overridden'), true);
  assert.equal(final.findings.some((f) => blockerIds.has(f.id) && f.status === 'resolved'), false);
  assert.equal(final.findings.some((f) => f.severity === 'blocker' && f.status !== 'overridden'), false);
  // override 不产生新草稿版本
  assert.equal(final.artifacts.some((a) => a.id === 'art-draft-v2'), false);
  const draft = final.artifacts.find((a) => a.logicalKey === 'art-draft' && a.version === 1);
  assert.ok(draft);
  // 档案清楚显示 overridden 与理由，不伪装为系统通过
  const { markdown, bundle } = runtime.exportRun();
  assert.ok(markdown.includes('overridden'));
  for (const d of decisions) assert.ok(markdown.includes(d.reason));
  assert.equal(bundle.findings.filter((f) => blockerIds.has(f.id)).every((f) => f.status === 'overridden'), true);
  const gateEvents = final.session.filter((e) => e.type === 'gate_decided');
  assert.equal(gateEvents.length, blockers.length);
  assert.ok(gateEvents.every((e) => e.actor.startsWith('human:')));
  const dossier = final.artifacts.find((a) => a.type === 'dossier');
  assert.ok(dossier.sourceIds.includes('art-draft-v1'));
  assert.equal(dossier.sourceIds.includes('art-draft-v2'), false);
});

test('内置演示 edit：人工改写生成新版本草稿并解决 blocker，决定留痕', () => {
  const { runtime, atGate } = runBuiltInDemo({ root, autoDecide: false });
  const blockers = blockersOf(atGate);
  const editedOverreach = '学习时间与数学成绩的关联为观察性相关，不能据此推断因果。';
  const editedNoEvidence = '家庭支持与数学成绩的关系需要补充可核对证据后再讨论。';
  const decisions = blockers.map((b) => ({
    gateId: 'gate-01',
    findingId: b.id,
    action: 'edit',
    reason: '人工改写为审慎表述',
    editedText: b.category === 'overreach' ? editedOverreach : editedNoEvidence,
    actor: 'human:owner'
  }));
  const final = runtime.applyGateDecisions(decisions);
  assert.equal(final.status, 'done');
  assert.equal(final.decisions.every((d) => d.action === 'edit' && d.editedText), true);
  const blockerIds = new Set(blockers.map((b) => b.id));
  assert.equal(final.findings.filter((f) => blockerIds.has(f.id)).every((f) => f.status === 'resolved'), true);
  assert.equal(final.findings.some((f) => f.severity === 'blocker' && f.status !== 'resolved'), false);
  const draftV2 = final.artifacts.find((a) => a.id === 'art-draft-v2');
  assert.ok(draftV2);
  assert.ok(draftV2.payload.markdown.includes(editedOverreach));
  assert.ok(draftV2.payload.markdown.includes(editedNoEvidence));
  assert.equal(final.artifacts.find((a) => a.id === 'art-draft-v1') !== undefined, true);
  const { bundle } = runtime.exportRun();
  assert.equal(bundle.decisions.every((d) => d.action === 'edit' && d.editedText), true);
  assert.equal(bundle.mission.status, 'done');
});

test('导出前闸门：请求补材料 request_more 不解决 blocker 时停留在 HUMAN_GATE，不能进入 done', () => {
  const { runtime, atGate } = runBuiltInDemo({ root, autoDecide: false });
  const blocker = blockersOf(atGate)[0];
  const res = runtime.applyGateDecisions([{
    gateId: 'gate-01',
    findingId: blocker.id,
    action: 'request_more',
    reason: '需要补充证据后再判断',
    actor: 'human:owner'
  }]);
  assert.equal(res.status, 'waiting_human');
  assert.equal(res.decisions.length, 1);
  assert.equal(res.findings.find((f) => f.id === blocker.id).status, 'open');
  assert.equal(res.artifacts.some((a) => a.type === 'dossier'), false);
});

test('Runtime 预算不变量 16：工具预算/轮次超限显式 step_failed 并停止，不静默继续', () => {
  const toolBudget = runBuiltInDemo({
    root,
    autoDecide: false,
    guardConfig: { maxRetriesPerStep: 0, maxToolCallsPerRun: 1, maxTurns: 20 }
  });
  assert.equal(toolBudget.atGate.status, 'failed');
  assert.equal(toolBudget.atGate.error.code, 'TOOL_BUDGET_EXCEEDED');
  assert.ok(toolBudget.atGate.session.some((e) => e.type === 'step_failed' && e.stepId === 'scout'));
  assert.equal(toolBudget.atGate.workflowSteps.find((s) => s.id === 'scout').status, 'failed');
  assert.equal(toolBudget.atGate.workflowSteps.find((s) => s.id === 'design').status, 'pending');

  const turnBudget = runBuiltInDemo({
    root,
    autoDecide: false,
    guardConfig: { maxRetriesPerStep: 1, maxToolCallsPerRun: 200, maxTurns: 2 }
  });
  assert.equal(turnBudget.atGate.status, 'failed');
  assert.equal(turnBudget.atGate.error.code, 'TURN_BUDGET_EXCEEDED');
  assert.ok(turnBudget.atGate.session.some((e) => e.type === 'step_failed' && e.stepId === 'design'));
});
