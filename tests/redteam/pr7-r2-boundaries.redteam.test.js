'use strict';
// 红队第二轮独立复验（T-04 · PR #7 修复轮 2 · head f905290）：
// 验证 F-01～F-05/F-07 关闭后未引入新的引用/谱系绕过，并守住合规非 Artifact externalId 的边界。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Workspace, computeArtifactHash } = require('../../src/harness/workspace.js');
const { SessionLog, CheckpointStore } = require('../../src/harness/session.js');

const fixedClock = () => '2026-12-16T12:00:00.000Z';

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

test('RT-D011-R2-01 合规非 Artifact externalId 仍可登记并作为引用（边界保留）', () => {
  const ws = new Workspace({ clock: fixedClock });
  const validIds = ['ev-001', 'clm-003', 'fnd-002', 'gate-01', 'run-001', 'ds-uci-student-math', 'ev_001', 'article-1', 'dataset-1'];
  for (const id of validIds) {
    assert.equal(ws.registerExternalId(id), ws, `${id} 应可登记`);
  }
  assert.equal(ws.validateRefs(validIds), true);
  const analysis = write(ws, {
    logicalKey: 'art-analysis',
    type: 'analysis',
    producedBy: 'analyst',
    sourceIds: ['ev-001', 'ds-uci-student-math', 'article-1'],
    payload: { n: 395 }
  });
  assert.deepEqual(analysis.sourceIds, ['ev-001', 'ds-uci-student-math', 'article-1']);

  // 构造参数形式同样可用
  const ws2 = new Workspace({ clock: fixedClock, externalIds: ['ev-001', 'gate-01'] });
  ws2.writeArtifact({ logicalKey: 'art-draft', type: 'draft', producedBy: 'synthesizer', sourceIds: ['ev-001', 'gate-01'], payload: { markdown: '# ok' } });
  assert.equal(ws2.validateRefs(['ev-001', 'gate-01']), true);
});

test('RT-D011-R2-02 Artifact 命名空间/版本 id 形状不得作为 externalId', () => {
  const ws = new Workspace({ clock: fixedClock });
  const forbidden = ['art-protocol', 'art-protocol-v2', 'art-1', 'foo-v1', 'ev-001-v1', 'Art-1', 'bad id', ''];
  for (const id of forbidden) {
    assert.throws(() => ws.registerExternalId(id), { code: 'INVALID_EXTERNAL_ID' }, `registerExternalId(${JSON.stringify(id)}) 应拒绝`);
  }
  // 构造参数中的不合规项被忽略，引用校验仍然拒绝（fail closed）
  const ws2 = new Workspace({ clock: fixedClock, externalIds: ['art-protocol', 'art-protocol-v1', 'foo-v1', 'ev-001'] });
  const created = ws2.writeArtifact({ logicalKey: 'art-protocol', type: 'protocol', producedBy: 'methodologist', payload: {} });
  assert.equal(created.id, 'art-protocol-v1');
  assert.throws(() => ws2.validateRefs(['art-protocol']), { code: 'UNKNOWN_REFERENCE' });
  assert.throws(() => ws2.validateRefs(['art-protocol-v2']), { code: 'UNKNOWN_REFERENCE' });
  assert.throws(() => ws2.validateRefs(['foo-v1']), { code: 'UNKNOWN_REFERENCE' });
  assert.equal(ws2.validateRefs(['art-protocol-v1']), true, '已存在的具体版本 id 应可引用');
  assert.equal(ws2.validateRefs(['ev-001']), true, '合规外部 id 应保留');
});

test('RT-D011-R2-03 logicalKey 与 externalId 不得互相冲突（先登记/先写产物两个方向）', () => {
  // 先登记 ev-001，再写 logicalKey=ev-001 → 拒绝
  const ws1 = new Workspace({ clock: fixedClock });
  ws1.registerExternalId('ev-001');
  assert.throws(
    () => write(ws1, { logicalKey: 'ev-001', payload: {} }),
    { code: 'INVALID_ARTIFACT' }
  );
  assert.equal(ws1.size, 0);

  // 先写非 art- 前缀 logicalKey 'protocol'，再登记同名 externalId → 拒绝；logicalKey 仍不可当引用
  const ws2 = new Workspace({ clock: fixedClock });
  const p1 = write(ws2, { logicalKey: 'protocol' });
  assert.equal(p1.id, 'protocol-v1');
  assert.throws(() => ws2.registerExternalId('protocol'), { code: 'INVALID_EXTERNAL_ID' });
  assert.throws(() => ws2.validateRefs(['protocol']), { code: 'UNKNOWN_REFERENCE' });
  assert.equal(ws2.validateRefs(['protocol-v1']), true);
});

test('RT-D011-R2-04 无新引用绕过：未来版本/自引用/跨 Workspace/显式 id 不匹配均拒绝', () => {
  const ws = new Workspace({ clock: fixedClock });
  assert.throws(() => ws.validateRefs(['art-protocol-v1']), { code: 'UNKNOWN_REFERENCE' }, '未创建的版本 id 不得解析');
  assert.throws(
    () => write(ws, { logicalKey: 'art-self', sourceIds: ['art-self-v1'], payload: {} }),
    { code: 'UNKNOWN_REFERENCE' },
    '自引用（尚未创建的本版本 id）不得解析'
  );
  const other = new Workspace({ clock: fixedClock });
  const a = write(other);
  assert.throws(() => ws.validateRefs([a.id]), { code: 'UNKNOWN_REFERENCE' }, '跨 Workspace 产物 id 不得解析');

  const v1 = write(ws);
  assert.throws(() => write(ws, { id: 'art-protocol-v9', payload: {} }), { code: 'ID_MISMATCH' });
  assert.throws(() => write(ws, { id: v1.id, payload: {} }), { code: 'OVERWRITE_FORBIDDEN' });
  assert.throws(() => write(ws, { supersedes: 'art-protocol', payload: {} }), { code: 'UNKNOWN_REFERENCE' });
  assert.throws(() => write(ws, { supersedes: 'art-protocol-v9', payload: {} }), { code: 'UNKNOWN_REFERENCE' });
});

test('RT-D011-R2-05 draft 单写者与 type 不可变覆盖全部路径', () => {
  for (const config of [[], ['synthesizer', 'reviewer'], ['synthesizer', 'synthesizer'], [''], [null], 'synthesizer']) {
    assert.throws(
      () => new Workspace({ clock: fixedClock, draftWriters: config }),
      { code: 'INVALID_CONFIG' },
      `draftWriters=${JSON.stringify(config)} 应拒绝`
    );
  }

  const ws = new Workspace({ clock: fixedClock });
  const d1 = write(ws, { logicalKey: 'art-draft', type: 'draft', producedBy: 'synthesizer', payload: { markdown: '# 初稿' } });
  assert.throws(
    () => write(ws, { logicalKey: 'art-draft', type: 'draft', producedBy: 'reviewer', payload: { markdown: '# x' } }),
    { code: 'SINGLE_WRITER_VIOLATION' }
  );
  assert.throws(
    () => write(ws, { logicalKey: 'art-draft', type: 'review', producedBy: 'reviewer', payload: { markdown: '# x' } }),
    { code: 'SINGLE_WRITER_VIOLATION' }
  );
  assert.throws(
    () => write(ws, { logicalKey: 'art-draft', type: 'review', producedBy: 'synthesizer', payload: { markdown: '# x' } }),
    { code: 'TYPE_MISMATCH' }
  );
  const d2 = write(ws, { logicalKey: 'art-draft', type: 'draft', producedBy: 'synthesizer', payload: { markdown: '# 修订' } });
  assert.equal(d2.id, 'art-draft-v2');
  assert.equal(d2.supersedes, d1.id);
  assert.equal(ws.latest('art-draft').id, d2.id);

  // 普通谱系同样禁止改 type；非授权角色不能直接写 draft
  const p1 = write(ws);
  assert.throws(() => write(ws, { type: 'analysis', producedBy: 'analyst', payload: {} }), { code: 'TYPE_MISMATCH' });
  assert.throws(() => write(ws, { type: 'draft', producedBy: 'synthesizer', payload: {} }), { code: 'TYPE_MISMATCH' });
  const p2 = write(ws, { payload: { question: 'v2' } });
  assert.equal(p2.supersedes, p1.id);
  assert.throws(
    () => write(ws, { logicalKey: 'art-draft-new', type: 'draft', producedBy: 'reviewer', payload: {} }),
    { code: 'SINGLE_WRITER_VIOLATION' }
  );
});

test('RT-D011-R2-06 哈希覆盖元数据：verifyHash 检出 id/logicalKey/supersedes/type/version 篡改', () => {
  const ws = new Workspace({ clock: fixedClock });
  const v1 = write(ws);
  const v2 = write(ws, { payload: { question: 'v2' } });
  assert.equal(ws.verifyHash(v1), true);
  assert.equal(ws.verifyHash(v2), true);
  assert.equal(v2.hash, computeArtifactHash(v2));
  assert.notEqual(v1.hash, v2.hash);

  const tamper = (patch) => ws.verifyHash({ ...JSON.parse(JSON.stringify(v2)), ...patch });
  assert.equal(tamper({ id: 'art-protocol-v9' }), false);
  assert.equal(tamper({ logicalKey: 'art-evil' }), false);
  assert.equal(tamper({ supersedes: null }), false);
  assert.equal(tamper({ supersedes: 'art-evil-v1' }), false);
  assert.equal(tamper({ type: 'analysis' }), false);
  assert.equal(tamper({ version: 9 }), false);
  assert.equal(tamper({ producedBy: 'reviewer' }), false);
  assert.equal(tamper({ sourceIds: ['ev-001'] }), false);
  assert.equal(tamper({ payload: { question: '被改' } }), false);
  // createdAt 按 README 明示不参与哈希；不在此断言其防篡改
});

test('RT-D011-R2-07 哈希扩展后回放与事件仍一致（workspace 层）', () => {
  const run = () => {
    const session = new SessionLog({ clock: fixedClock });
    const workspace = new Workspace({ session, clock: fixedClock });
    workspace.registerExternalId('ev-001');
    const a1 = write(workspace, { payload: { variables: ['G2', 'G3'], question: 'q' } });
    const a2 = write(workspace, { payload: { variables: ['G2'], question: 'q2' } });
    const a3 = write(workspace, { payload: { question: 'q3' } });
    const store = new CheckpointStore({ clock: fixedClock });
    const cp = store.create({ runId: 'run-001', session, workspace, completedStepIds: ['design'] });
    return {
      artifacts: workspace.list(),
      hashes: workspace.artifactHashes(),
      events: session.toJSON(),
      cp,
      cpOk: store.verify(cp, workspace).ok,
      ids: [a1.id, a2.id, a3.id],
      supersedes: [a1.supersedes ?? null, a2.supersedes, a3.supersedes]
    };
  };
  const r1 = run();
  const r2 = run();
  assert.equal(r1.cpOk, true);
  assert.deepEqual(r1, r2);
  assert.deepEqual(r1.ids, ['art-protocol-v1', 'art-protocol-v2', 'art-protocol-v3']);
  assert.deepEqual(r1.supersedes, [null, 'art-protocol-v1', 'art-protocol-v2']);
  for (const a of r1.artifacts) assert.match(a.hash, /^fnv1a64:[0-9a-f]{16}$/);
});
