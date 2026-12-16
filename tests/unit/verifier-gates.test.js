'use strict';
// T-06 契约测试：Verifier（引用/数字/类别/统计/来源/事件）与 Gates（finding 状态机、override 留痕）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { verifyClaims, verifySession, verifyProvenance } = require('../../src/harness/verifier.js');
const { GateManager, GateError, validateGateDecision, FINDING_STATUSES, GATE_ACTIONS } = require('../../src/harness/gates.js');
const { SessionLog } = require('../../src/harness/session.js');
const { Workspace } = require('../../src/harness/workspace.js');

const fixedClock = () => '2026-12-16T12:00:00.000Z';

function analysisArtifact(overrides = {}) {
  const payload = {
    n: 395,
    target: 'G3',
    missingStrategy: 'pairwise_complete',
    missingNote: '逐对剔除缺失/非数值，不填补',
    causalInference: false,
    summary: { variable: 'G3', n: 395, missing: 0, mean: 10.4, median: 10, stdev: 4.5, min: 0, max: 20 },
    correlations: {
      G2: { feature: 'G2', r: 0.9, pValue: 0.0001, n: 395, missingPairs: 0, status: 'ok', missingStrategy: 'pairwise_complete', method: 'pearson' }
    },
    groupComparisons: {
      higher: {
        variable: 'higher', totalRows: 395, excludedRows: 0, missingStrategy: 'exclude_missing_pairwise',
        groups: { yes: { n: 359, mean: 10.6, median: 10, stdev: 4.4 }, no: { n: 36, mean: 8.2, median: 8, stdev: 4.0 } }
      }
    },
    ...overrides
  };
  return {
    id: 'art-analysis-v1',
    logicalKey: 'art-analysis',
    type: 'analysis',
    version: 1,
    producedBy: 'analyst',
    toolIds: ['write_artifact'],
    sourceIds: [],
    payload,
    hash: 'fnv1a64:0000000000000001',
    createdAt: fixedClock()
  };
}

const REAL_CARD = {
  id: 'ev-001',
  title: 'UCI Student Performance',
  source: 'UCI Machine Learning Repository, Dataset 320',
  quote: '公开数据集页面记录（真实来源摘录）',
  category: 'real_public',
  relevance: 'high',
  sourceHash: 'sha256:e47f9ee225e1ee6e69b7564e6dac7123e80b8486677fe111f351964cef5dec80'
};
const DEMO_CARD = {
  id: 'ev-demo',
  title: '演示语料',
  source: 'Study Agent 演示语料（合成）',
  quote: '合成演示文本，不是真实研究',
  category: 'demo_corpus',
  relevance: 'weak',
  sourceHash: 'fnv1a64:00000000000000aa'
};

function claim(overrides = {}) {
  return {
    id: 'clm-001',
    text: 'G3 均值 10.4',
    section: 'results',
    claimType: 'empirical',
    evidenceIds: [],
    artifactIds: ['art-analysis-v1'],
    verification: 'supported',
    numberRefs: [{ name: 'summary.mean', value: 10.4, sourceArtifactId: 'art-analysis-v1', sourcePath: 'summary.mean' }],
    ...overrides
  };
}

// ---------- verifier: claims ----------

test('Verifier：合法主张 + 数字一致 + 统计产物带 n/缺失说明 → pass', () => {
  const report = verifyClaims({
    claims: [claim()],
    evidenceCards: [REAL_CARD],
    artifacts: [analysisArtifact()]
  });
  assert.equal(report.status, 'pass', JSON.stringify(report.failures));
  assert.equal(report.checkedClaims, 1);
  assert.equal(report.failures.length, 0);
});

test('Verifier 不变量 2：evidenceIds/artifactIds 引用不存在（含用 logicalKey 代替）→ fail evidence_missing', () => {
  const missingEvidence = verifyClaims({
    claims: [claim({ evidenceIds: ['ev-404'] })],
    evidenceCards: [REAL_CARD],
    artifacts: [analysisArtifact()]
  });
  assert.equal(missingEvidence.status, 'fail');
  assert.ok(missingEvidence.failures.some((f) => f.code === 'evidence_missing' && f.claimId === 'clm-001'));

  const missingArtifact = verifyClaims({
    claims: [claim({ artifactIds: ['art-999-v1'] })],
    evidenceCards: [REAL_CARD],
    artifacts: [analysisArtifact()]
  });
  assert.equal(missingArtifact.status, 'fail');
  assert.ok(missingArtifact.failures.some((f) => f.code === 'evidence_missing'));

  const logicalKeyRef = verifyClaims({
    claims: [claim({ artifactIds: ['art-analysis'] })],
    evidenceCards: [REAL_CARD],
    artifacts: [analysisArtifact()]
  });
  assert.equal(logicalKeyRef.status, 'fail');
  assert.ok(logicalKeyRef.failures.some((f) => f.code === 'evidence_missing'));
});

test('Verifier：空证据的 empirical supported 主张不得通过', () => {
  const report = verifyClaims({
    claims: [claim({ evidenceIds: [], artifactIds: [] })],
    evidenceCards: [REAL_CARD],
    artifacts: [analysisArtifact()]
  });
  assert.equal(report.status, 'fail');
  assert.ok(report.failures.some((f) => f.code === 'no_evidence'));
});

test('Verifier 不变量 6：demo_corpus 证据卡不能支撑 supported 文献事实；人工 override 可豁免', () => {
  const bad = claim({
    id: 'clm-002',
    text: '演示语料显示学习时间越长成绩越高',
    evidenceIds: ['ev-demo'],
    artifactIds: [],
    numberRefs: []
  });
  const report = verifyClaims({
    claims: [bad],
    evidenceCards: [REAL_CARD, DEMO_CARD],
    artifacts: [analysisArtifact()]
  });
  assert.equal(report.status, 'fail');
  const failure = report.failures.find((f) => f.code === 'category_not_real_public');
  assert.ok(failure, JSON.stringify(report.failures));
  assert.equal(failure.claimId, 'clm-002');

  // 非人类或空理由 override 不能豁免
  const badOverride = verifyClaims({
    claims: [bad],
    evidenceCards: [REAL_CARD, DEMO_CARD],
    artifacts: [analysisArtifact()],
    findings: [{ id: 'fnd-001', claimId: 'clm-002', severity: 'blocker', category: 'citation', message: 'x', status: 'open' }],
    decisions: [{ gateId: 'gate-01', findingId: 'fnd-001', action: 'override', reason: '   ', actor: 'human:owner', at: fixedClock() }]
  });
  assert.equal(badOverride.status, 'fail');
  const nonHuman = verifyClaims({
    claims: [bad],
    evidenceCards: [REAL_CARD, DEMO_CARD],
    artifacts: [analysisArtifact()],
    findings: [{ id: 'fnd-001', claimId: 'clm-002', severity: 'blocker', category: 'citation', message: 'x', status: 'open' }],
    decisions: [{ gateId: 'gate-01', findingId: 'fnd-001', action: 'override', reason: '想保留', actor: 'agent:synthesizer', at: fixedClock() }]
  });
  assert.equal(nonHuman.status, 'fail');

  // 人类 + 非空理由 override 留痕后豁免
  const overridden = verifyClaims({
    claims: [bad],
    evidenceCards: [REAL_CARD, DEMO_CARD],
    artifacts: [analysisArtifact()],
    findings: [{ id: 'fnd-001', claimId: 'clm-002', severity: 'blocker', category: 'citation', message: 'x', status: 'overridden' }],
    decisions: [{ gateId: 'gate-01', findingId: 'fnd-001', action: 'override', reason: '人工确认保留该演示表述并已在档案标注', actor: 'human:owner', at: fixedClock() }]
  });
  assert.equal(overridden.status, 'pass', JSON.stringify(overridden.failures));
});

test('Verifier 不变量 3：numberRefs 必须与分析产物一致；容差/百分比小数归一', () => {
  const mismatch = verifyClaims({
    claims: [claim({ numberRefs: [{ name: 'summary.mean', value: 12.34, sourceArtifactId: 'art-analysis-v1', sourcePath: 'summary.mean' }] })],
    evidenceCards: [REAL_CARD],
    artifacts: [analysisArtifact()]
  });
  assert.equal(mismatch.status, 'fail');
  assert.ok(mismatch.failures.some((f) => f.code === 'number_mismatch' && f.claimId === 'clm-001'));

  const withinTolerance = verifyClaims({
    claims: [claim({ numberRefs: [{ name: 'summary.mean', value: 10.4000001, sourceArtifactId: 'art-analysis-v1', sourcePath: 'summary.mean' }] })],
    evidenceCards: [REAL_CARD],
    artifacts: [analysisArtifact()]
  });
  assert.equal(withinTolerance.status, 'pass', JSON.stringify(withinTolerance.failures));

  // 百分比与小数归一：artifact 值 0.9；claim 写 "90%" 应视为一致
  const percent = verifyClaims({
    claims: [claim({
      numberRefs: [{ name: 'correlations.G2.r', value: '90%', sourceArtifactId: 'art-analysis-v1', sourcePath: 'correlations.G2.r' }]
    })],
    evidenceCards: [REAL_CARD],
    artifacts: [analysisArtifact()]
  });
  assert.equal(percent.status, 'pass', JSON.stringify(percent.failures));

  // sourceArtifactId 必须用具体版本 id
  const logicalKeySource = verifyClaims({
    claims: [claim({ numberRefs: [{ name: 'summary.mean', value: 10.4, sourceArtifactId: 'art-analysis', sourcePath: 'summary.mean' }] })],
    evidenceCards: [REAL_CARD],
    artifacts: [analysisArtifact()]
  });
  assert.equal(logicalKeySource.status, 'fail');
  assert.ok(logicalKeySource.failures.some((f) => f.code === 'number_source_missing' || f.code === 'evidence_missing'));
});

test('Verifier 不变量 8：analysis 产物缺 n 或缺失值说明 → fail，不允许无样本量统计', () => {
  const noN = analysisArtifact({ n: undefined });
  delete noN.payload.n;
  const res1 = verifyClaims({ claims: [], evidenceCards: [REAL_CARD], artifacts: [noN] });
  assert.equal(res1.status, 'fail');
  assert.ok(res1.failures.some((f) => f.code === 'stat_missing_n'));

  const noStrategy = analysisArtifact();
  delete noStrategy.payload.missingStrategy;
  const res2 = verifyClaims({ claims: [], evidenceCards: [REAL_CARD], artifacts: [noStrategy] });
  assert.equal(res2.status, 'fail');
  assert.ok(res2.failures.some((f) => f.code === 'stat_missing_strategy'));

  const badCorrelation = analysisArtifact();
  delete badCorrelation.payload.correlations.G2.n;
  const res3 = verifyClaims({ claims: [], evidenceCards: [REAL_CARD], artifacts: [badCorrelation] });
  assert.equal(res3.status, 'fail');
  assert.ok(res3.failures.some((f) => f.code === 'stat_missing_n' && /G2/.test(f.message)));
});

// ---------- verifier: provenance ----------

test('Verifier 不变量 10：导出前校验证据卡来源/哈希与数据集来源清单', () => {
  const provenance = {
    manifestPath: 'public-samples/uci-student-performance.source.json',
    manifestSha256: 'a'.repeat(64),
    datasetPath: 'src/data/uci-student-performance/student-mat.csv',
    datasetSha256: 'b'.repeat(64),
    datasetBytes: 56993,
    license: 'CC-BY-4.0',
    citation: 'Cortez, P. (2008). Student Performance [Dataset].',
    evidenceSource: 'manifest-fallback'
  };
  const ok = verifyProvenance({ evidenceCards: [REAL_CARD, DEMO_CARD], provenance });
  assert.equal(ok.status, 'pass', JSON.stringify(ok.failures));

  const noHash = { ...REAL_CARD };
  delete noHash.sourceHash;
  const res1 = verifyProvenance({ evidenceCards: [noHash], provenance });
  assert.equal(res1.status, 'fail');
  assert.ok(res1.failures.some((f) => /sourceHash/.test(f.message) && f.evidenceId === 'ev-001'));

  const noSource = { ...DEMO_CARD, source: '' };
  const res2 = verifyProvenance({ evidenceCards: [noSource], provenance });
  assert.equal(res2.status, 'fail');

  const badProv = { ...provenance, datasetSha256: '' };
  const res3 = verifyProvenance({ evidenceCards: [REAL_CARD], provenance: badProv });
  assert.equal(res3.status, 'fail');
});

// ---------- verifier: session ----------

test('Verifier 不变量 7/11：SessionEvent seq、artifact_created/finding_created/gate_decided 与 refs 可解析', () => {
  const session = new SessionLog({ clock: fixedClock });
  const workspace = new Workspace({ session, clock: fixedClock });
  workspace.registerExternalId('ev-001');
  const artifact = workspace.writeArtifact({
    logicalKey: 'art-draft',
    type: 'draft',
    producedBy: 'synthesizer',
    toolIds: ['write_artifact'],
    sourceIds: ['ev-001'],
    payload: { markdown: '# draft' }
  });
  const claims = [{ id: 'clm-001', text: 'x', section: 'results', claimType: 'method', evidenceIds: ['ev-001'], artifactIds: [artifact.id], verification: 'needs_evidence' }];
  const findings = [{ id: 'fnd-001', claimId: 'clm-001', severity: 'blocker', category: 'no_evidence', message: 'x', status: 'overridden' }];
  const decisions = [{ gateId: 'gate-01', findingId: 'fnd-001', action: 'override', reason: '人工确认', actor: 'human:owner', at: fixedClock() }];
  session.append({
    type: 'finding_created', actor: 'reviewer', trust: 'system', stepId: 'review', refs: ['fnd-001', artifact.id, 'clm-001'],
    payload: { findingId: 'fnd-001', severity: 'blocker' }
  });
  session.append({
    type: 'gate_decided', actor: 'human:owner', trust: 'system', refs: ['gate-01', 'fnd-001', artifact.id],
    payload: { gateId: 'gate-01', findingId: 'fnd-001', action: 'override', reason: '人工确认', actor: 'human:owner', decision: decisions[0] }
  });

  const args = {
    sessionEvents: session.events,
    artifacts: workspace.list(),
    evidenceCards: [REAL_CARD],
    claims,
    findings,
    decisions,
    extraIds: ['gate-01']
  };
  const ok = verifySession(args);
  assert.equal(ok.status, 'pass', JSON.stringify(ok.failures));

  // 重复/跳号 seq
  const badSeq = JSON.parse(JSON.stringify(session.events));
  badSeq[1].seq = 5;
  const seqRes = verifySession({ ...args, sessionEvents: badSeq });
  assert.equal(seqRes.status, 'fail');
  assert.ok(seqRes.failures.some((f) => f.code === 'sequence_invalid'));

  // artifact_created 指向不存在/元数据不一致
  const tampered = JSON.parse(JSON.stringify(session.events));
  const created = tampered.find((e) => e.type === 'artifact_created');
  created.payload.hash = 'fnv1a64:ffffffffffffffff';
  const createdRes = verifySession({ ...args, sessionEvents: tampered });
  assert.equal(createdRes.status, 'fail');
  assert.ok(createdRes.failures.some((f) => f.code === 'artifact_event_mismatch' || f.code === 'artifact_event_missing'));

  // 缺少 finding_created / gate_decided 事件
  const missingFindingEvent = session.events.filter((e) => e.type !== 'finding_created');
  const miss1 = verifySession({ ...args, sessionEvents: missingFindingEvent });
  assert.equal(miss1.status, 'fail');
  assert.ok(miss1.failures.some((f) => f.code === 'finding_event_missing'));

  const missingGateEvent = session.events.filter((e) => e.type !== 'gate_decided');
  const miss2 = verifySession({ ...args, sessionEvents: missingGateEvent });
  assert.equal(miss2.status, 'fail');
  assert.ok(miss2.failures.some((f) => f.code === 'gate_event_missing'));

  // refs 悬空
  const dangling = JSON.parse(JSON.stringify(session.events));
  dangling.at(-1).refs.push('fnd-404');
  const danglingRes = verifySession({ ...args, sessionEvents: dangling });
  assert.equal(danglingRes.status, 'fail');
  assert.ok(danglingRes.failures.some((f) => f.code === 'unresolved_ref' && f.ref === 'fnd-404'));
});

// ---------- gates ----------

test('Gates：finding 状态与 GateDecision 固定枚举', () => {
  assert.deepEqual(FINDING_STATUSES, ['open', 'resolved', 'overridden', 'dismissed_with_reason']);
  assert.deepEqual(GATE_ACTIONS, ['accept_fix', 'edit', 'override', 'request_more']);
});

test('Gates 不变量 4：open blocker 阻止定稿；override 必须有理由且为人类 actor，并记录为 overridden', () => {
  const manager = new GateManager({ gateId: 'gate-01', clock: fixedClock });
  manager.loadFindings([
    { id: 'fnd-001', claimId: 'clm-001', severity: 'blocker', category: 'overreach', message: '过度推断', suggestedAction: '改为关联表述' },
    { id: 'fnd-002', claimId: 'clm-002', severity: 'blocker', category: 'no_evidence', message: '无依据' }
  ]);
  assert.equal(manager.canFinalize().ok, false);
  assert.equal(manager.canFinalize().blockers.length, 2);

  assert.throws(
    () => manager.decide({ findingId: 'fnd-001', action: 'override', reason: '   ', actor: 'human:owner' }),
    (err) => err instanceof GateError && err.code === 'MISSING_REASON'
  );
  assert.throws(
    () => manager.decide({ findingId: 'fnd-001', action: 'override', reason: '保留原文', actor: 'agent:synthesizer' }),
    (err) => err instanceof GateError && err.code === 'NON_HUMAN_OVERRIDE'
  );
  assert.throws(
    () => manager.decide({ findingId: 'fnd-404', action: 'accept_fix', reason: 'ok', actor: 'human:owner' }),
    (err) => err instanceof GateError && err.code === 'UNKNOWN_FINDING'
  );
  assert.equal(manager.canFinalize().ok, false, '被拒绝的决定不得改变 finding 状态');

  const override = manager.decide({ findingId: 'fnd-001', action: 'override', reason: '演示：人工确认保留原句并标注局限', actor: 'human:owner' });
  assert.equal(override.action, 'override');
  assert.equal(override.actor, 'human:owner');
  assert.equal(override.at, fixedClock());
  assert.equal(manager.getFinding('fnd-001').status, 'overridden');
  assert.notEqual(manager.getFinding('fnd-001').status, 'resolved');
  assert.equal(manager.canFinalize().ok, false, '仍有 open blocker');

  const fix = manager.decide({ findingId: 'fnd-002', action: 'accept_fix', reason: '按建议降级为待验证假设', actor: 'human:owner' });
  assert.equal(fix.action, 'accept_fix');
  assert.equal(manager.getFinding('fnd-002').status, 'resolved');
  assert.equal(manager.canFinalize().ok, true);
  assert.equal(manager.getDecisions().length, 2);

  // 已处理 finding 不允许重复决定
  assert.throws(
    () => manager.decide({ findingId: 'fnd-001', action: 'accept_fix', actor: 'human:owner' }),
    (err) => err instanceof GateError && err.code === 'ALREADY_DECIDED'
  );
});

test('Gates：edit 生效、request_more 保持 open、dismissed_with_reason 必须有理由', () => {
  const manager = new GateManager({ gateId: 'gate-01', clock: fixedClock });
  manager.loadFindings([
    { id: 'fnd-001', claimId: 'clm-001', severity: 'blocker', category: 'overreach', message: '过度推断' },
    { id: 'fnd-002', severity: 'major', category: 'methodology', message: '需要补充' }
  ]);
  const more = manager.decide({ findingId: 'fnd-002', action: 'request_more', reason: '请补充检验', actor: 'human:owner' });
  assert.equal(more.action, 'request_more');
  assert.equal(manager.getFinding('fnd-002').status, 'open');
  assert.throws(
    () => manager.decide({ findingId: 'fnd-002', action: 'review', actor: 'human:owner' }),
    (err) => err instanceof GateError && err.code === 'INVALID_ACTION'
  );

  const edit = manager.decide({ findingId: 'fnd-001', action: 'edit', reason: '手动改写为关联表述', editedText: '学习时间与成绩相关，不代表因果', actor: 'human:owner' });
  assert.equal(edit.action, 'edit');
  assert.equal(edit.editedText, '学习时间与成绩相关，不代表因果');
  assert.equal(manager.getFinding('fnd-001').status, 'resolved');

  assert.throws(
    () => manager.dismiss('fnd-002', { reason: '', actor: 'human:owner' }),
    (err) => err instanceof GateError && err.code === 'MISSING_REASON'
  );
  const dismissed = manager.dismiss('fnd-002', { reason: '非阻断且已确认', actor: 'human:owner' });
  assert.equal(dismissed.status, 'dismissed_with_reason');

  assert.throws(
    () => validateGateDecision({ findingId: 'fnd-001', action: 'override', reason: 'x', actor: '' }),
    (err) => err instanceof GateError && err.code === 'MISSING_ACTOR'
  );
});
