'use strict';
// 红队独立复验（T-04 · PR #7 / D011 · head 46185f5）：workspace 契约反例。
// 独立于 tests/unit：不复制作者断言，只按 docs/contracts.md v0.2.1 §3 #1/#5/#7/#13/#17 从外部黑盒验证。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Workspace } = require('../../src/harness/workspace.js');
const { SessionLog, CheckpointStore } = require('../../src/harness/session.js');

const fixedClock = () => '2026-12-16T12:00:00.000Z';

function makeEnv() {
  const session = new SessionLog({ clock: fixedClock });
  const workspace = new Workspace({ session, clock: fixedClock });
  return { session, workspace };
}

function write(workspace, overrides = {}) {
  return workspace.writeArtifact({
    logicalKey: 'art-protocol',
    type: 'protocol',
    producedBy: 'methodologist',
    toolIds: ['write_artifact'],
    sourceIds: [],
    payload: { question: '数学成绩影响因素', variables: ['G2', 'G3'] },
    ...overrides
  });
}

test('RT-D011-01 禁止覆盖已有记录：同 id、改 payload、跨 logicalKey 复用 id 均拒绝且不污染状态', () => {
  const { session, workspace } = makeEnv();
  const v1 = write(workspace);
  const eventsBefore = session.size;
  const hashBefore = v1.hash;

  const attempts = [
    () => write(workspace, { id: v1.id, payload: { hacked: true } }),
    () => write(workspace, { id: v1.id, payload: v1.payload }),
    () => write(workspace, { logicalKey: 'art-other', id: v1.id, type: 'analysis', producedBy: 'analyst', payload: { x: 1 } })
  ];
  for (const attempt of attempts) {
    assert.throws(attempt, { code: 'OVERWRITE_FORBIDDEN' });
  }
  assert.equal(workspace.size, 1);
  assert.equal(workspace.get(v1.id).hash, hashBefore);
  assert.deepEqual(workspace.get(v1.id).payload, { question: '数学成绩影响因素', variables: ['G2', 'G3'] });
  assert.equal(session.size, eventsBefore, '被拒绝的覆盖尝试不得写入任何事件');
});

test('RT-D011-02 logicalKey/version 严格递增、新版本新 id、supersedes 链指向上一版本且错链拒绝', () => {
  const { workspace } = makeEnv();
  const v1 = write(workspace);
  assert.equal(v1.id, 'art-protocol-v1');
  assert.equal(v1.version, 1);
  assert.equal('supersedes' in v1, false);

  const v2 = write(workspace, { payload: { question: '修订 v2' } });
  assert.equal(v2.id, 'art-protocol-v2');
  assert.equal(v2.version, 2);
  assert.equal(v2.supersedes, 'art-protocol-v1');
  assert.notEqual(v2.id, v1.id);

  // 显式给出与递推一致的值可接受
  const v3 = write(workspace, { id: 'art-protocol-v3', version: 3, supersedes: v2.id, payload: { question: '修订 v3' } });
  assert.equal(v3.id, 'art-protocol-v3');
  assert.equal(v3.supersedes, 'art-protocol-v2');

  // 错链/跳版本/首版带 supersedes/显式 id 不匹配均应拒绝，且不得推进版本号
  assert.throws(() => write(workspace, { version: 5, payload: {} }), { code: 'VERSION_CONFLICT' });
  assert.throws(() => write(workspace, { id: 'art-protocol-v9', payload: {} }), { code: 'ID_MISMATCH' });
  assert.throws(() => write(workspace, { supersedes: v1.id, payload: {} }), { code: 'SUPERSEDES_MISMATCH' });
  assert.throws(() => write(workspace, { supersedes: 'art-protocol', payload: {} }), { code: 'UNKNOWN_REFERENCE' });
  assert.throws(
    () => write(workspace, { logicalKey: 'art-fresh', type: 'analysis', producedBy: 'analyst', supersedes: v1.id, payload: {} }),
    { code: 'SUPERSEDES_MISMATCH' }
  );

  const v4 = write(workspace, { payload: { question: '修订 v4' } });
  assert.equal(v4.id, 'art-protocol-v4', '失败写入不得消耗版本号');
  assert.equal(v4.version, 4);
  assert.equal(v4.supersedes, 'art-protocol-v3');
  assert.deepEqual(workspace.lineage('art-protocol').map((a) => a.id), [
    'art-protocol-v1', 'art-protocol-v2', 'art-protocol-v3', 'art-protocol-v4'
  ]);
  // 旧版本不可变
  assert.equal(workspace.get(v1.id).hash, v1.hash);
  assert.deepEqual(workspace.get(v1.id).payload, { question: '数学成绩影响因素', variables: ['G2', 'G3'] });
});

test('RT-D011-03 引用固定到具体版本 id：logicalKey/不存在/未登记 id 均拒绝，事件 refs 使用具体版本 id', () => {
  const { session, workspace } = makeEnv();
  const protocol = write(workspace);
  workspace.registerExternalId('ev-001');

  // logicalKey 不可当引用（未登记时）
  assert.throws(
    () => write(workspace, { logicalKey: 'art-analysis', type: 'analysis', producedBy: 'analyst', sourceIds: ['art-protocol'], payload: {} }),
    { code: 'UNKNOWN_REFERENCE' }
  );
  assert.throws(
    () => write(workspace, { logicalKey: 'art-analysis', type: 'analysis', producedBy: 'analyst', sourceIds: ['art-protocol-v2'], payload: {} }),
    { code: 'UNKNOWN_REFERENCE' },
    '未来版本 id 不存在的引用必须拒绝'
  );
  assert.throws(
    () => write(workspace, { logicalKey: 'art-analysis', type: 'analysis', producedBy: 'analyst', sourceIds: ['ev-404'], payload: {} }),
    { code: 'UNKNOWN_REFERENCE' }
  );

  // 具体版本 id 与已登记外部 id 可引用
  const analysis = write(workspace, {
    logicalKey: 'art-analysis',
    type: 'analysis',
    producedBy: 'analyst',
    sourceIds: [protocol.id, 'ev-001'],
    payload: { n: 395 }
  });
  assert.deepEqual(analysis.sourceIds, ['art-protocol-v1', 'ev-001']);
  assert.equal(workspace.validateRefs([analysis.id, 'ev-001']), true);
  assert.equal(workspace.get('art-protocol'), undefined, 'get() 不得按 logicalKey 取到记录');

  const created = session.events.filter((e) => e.type === 'artifact_created');
  assert.equal(created.length, 2);
  assert.deepEqual(created[0].refs, ['art-protocol-v1']);
  assert.deepEqual(created[1].refs, ['art-analysis-v1', 'art-protocol-v1', 'ev-001']);
  for (const ev of created) {
    const artifact = workspace.get(ev.payload.artifactId);
    assert.ok(artifact, 'artifact_created 必须可解析到具体版本产物');
    assert.equal(ev.payload.artifactId, artifact.id);
    assert.equal(ev.payload.logicalKey, artifact.logicalKey);
    assert.equal(ev.payload.version, artifact.version);
    assert.equal(ev.payload.hash, artifact.hash);
    assert.equal(ev.payload.supersedes, artifact.supersedes ?? null);
  }
});

test('RT-D011-04 Workspace 层回放一致：相同输入与注入时钟产生相同产物、哈希、事件；payload 键序无关', () => {
  const run = (payloadV1) => {
    const session = new SessionLog({ clock: fixedClock });
    const workspace = new Workspace({ session, clock: fixedClock });
    workspace.registerExternalId('ev-001');
    const a1 = write(workspace, { payload: payloadV1 });
    const a2 = write(workspace, { payload: { z: 1, a: { d: 4, b: 2 } } });
    const a3 = write(workspace, {
      logicalKey: 'art-analysis',
      type: 'analysis',
      producedBy: 'analyst',
      sourceIds: [a1.id, 'ev-001'],
      payload: { n: 395, mean: 10.4 }
    });
    return {
      artifacts: workspace.list(),
      hashes: workspace.artifactHashes(),
      events: session.toJSON(),
      verified: workspace.list().every((a) => workspace.verifyHash(a))
    };
  };
  const r1 = run({ question: '数学成绩影响因素', variables: ['G2', 'G3'] });
  const r2 = run({ variables: ['G2', 'G3'], question: '数学成绩影响因素' });
  assert.equal(r1.verified, true);
  assert.equal(r2.verified, true);
  assert.deepEqual(r1.artifacts, r2.artifacts, '相同输入+时钟应生成完全相同的产物记录');
  assert.deepEqual(r1.hashes, r2.hashes);
  assert.deepEqual(r1.events, r2.events, 'SessionEvent 序列应一致');
  assert.deepEqual(
    r1.artifacts.map((a) => [a.logicalKey, a.version, a.id, a.supersedes ?? null]),
    [
      ['art-protocol', 1, 'art-protocol-v1', null],
      ['art-protocol', 2, 'art-protocol-v2', 'art-protocol-v1'],
      ['art-analysis', 1, 'art-analysis-v1', null]
    ]
  );

  // Checkpoint 以具体版本 id 为键，fork 记录 baseCheckpointId 且不覆盖原运行
  const session = new SessionLog({ clock: fixedClock });
  const workspace = new Workspace({ session, clock: fixedClock });
  const a1 = write(workspace);
  write(workspace, { payload: { question: 'v2' } });
  const store = new CheckpointStore({ clock: fixedClock });
  const cp = store.create({ runId: 'run-001', session, workspace, completedStepIds: ['design'] });
  assert.deepEqual(cp.artifactHashes, workspace.artifactHashes());
  assert.equal(Object.keys(cp.artifactHashes).includes('art-protocol'), false, 'checkpoint 不得以 logicalKey 为键');
  assert.equal(store.verify(cp, workspace).ok, true);

  const forked = store.fork(cp.id, { runId: 'run-002' });
  assert.equal(forked.baseCheckpointId, cp.id);
  assert.notEqual(forked.id, cp.id);
  assert.equal(store.get(cp.id).runId, 'run-001');
  assert.equal(store.get(cp.id).baseCheckpointId, undefined);
  assert.equal(workspace.get(a1.id).hash, a1.hash, 'fork 后原产物不变');
});

test('RT-D011-05 事件日志一致性：seq 从 1 连续递增且每次成功写入恰对应一条 artifact_created', () => {
  const { session, workspace } = makeEnv();
  write(workspace);
  assert.throws(() => write(workspace, { id: 'art-protocol-v1', payload: {} }), { code: 'OVERWRITE_FORBIDDEN' });
  assert.throws(() => write(workspace, { sourceIds: ['art-protocol'], payload: {} }), { code: 'UNKNOWN_REFERENCE' });
  write(workspace, { payload: { question: 'v2' } });
  const events = session.events;
  assert.deepEqual(events.map((e) => e.seq), [1, 2]);
  assert.deepEqual(events.map((e) => e.refs[0]), ['art-protocol-v1', 'art-protocol-v2']);
  assert.equal(events[0].trust, 'system');
  assert.equal(events[1].payload.supersedes, 'art-protocol-v1');
});
