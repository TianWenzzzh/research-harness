'use strict';
// 红队独立复验（T-04 · PR #7 / head 46185f5）：D011/D010 收口后仍存在的契约反例（先红）。
// 预期在当前 PR head 上失败；工程最小修复后应由红队复验转绿。
// 对应发现：
//   B1 = workspace.js:81-87/96  externalIds 可把 logicalKey 洗成合法引用（违反 contracts v0.2.1 #1）
//   B2 = workspace.js:69-70/96  externalIds 可预登记未来 artifact 版本 id，未创建也可被引用
//   B3 = workspace.js:66-68/76  draftWriters 允许多角色配置（违反 #17 “单一角色”）
//   B4 = workspace.js:149/171-198 非授权角色可用不同 type 给 draft 谱系追加新版本（违反 #17 单写者约束）
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Workspace } = require('../../src/harness/workspace.js');

const fixedClock = () => '2026-12-16T12:00:00.000Z';

function write(workspace, overrides = {}) {
  return workspace.writeArtifact({
    logicalKey: 'art-protocol',
    type: 'protocol',
    producedBy: 'methodologist',
    toolIds: ['write_artifact'],
    sourceIds: [],
    payload: { question: '数学成绩影响因素' },
    ...overrides
  });
}

test('RT-D011-B1 logicalKey 不得经 registerExternalId/externalIds 变成合法引用', () => {
  // 路径一：产物已存在后把 logicalKey 登记为外部 id，再当 sourceIds 使用
  const ws1 = new Workspace({ clock: fixedClock });
  write(ws1);
  let rejected1 = false;
  let acceptedRefs1 = null;
  try {
    ws1.registerExternalId('art-protocol');
    const a = write(ws1, { logicalKey: 'art-analysis', type: 'analysis', producedBy: 'analyst', sourceIds: ['art-protocol'], payload: { n: 1 } });
    acceptedRefs1 = a.sourceIds;
  } catch (err) {
    rejected1 = true;
  }
  assert.equal(rejected1, true, `logicalKey 经 registerExternalId 后仍被接受为 sourceIds（实际接受：${JSON.stringify(acceptedRefs1)}）；期望 UNKNOWN_REFERENCE/INVALID_* 拒绝`);

  // 路径二：构造时 externalIds 预登记 logicalKey，产物写入后 validateRefs 放行
  const ws2 = new Workspace({ clock: fixedClock, externalIds: ['art-protocol'] });
  write(ws2);
  let rejected2 = false;
  let refsOk2 = null;
  try {
    refsOk2 = ws2.validateRefs(['art-protocol']);
  } catch (err) {
    rejected2 = true;
  }
  assert.equal(rejected2, true, `构造参数 externalIds 预登记 logicalKey 后 validateRefs 放行（实际返回：${JSON.stringify(refsOk2)}）；期望拒绝`);
});

test('RT-D011-B2 externalIds 不得把尚未创建的 artifact 版本 id 当作可解析引用', () => {
  const ws = new Workspace({ clock: fixedClock, externalIds: ['art-protocol-v1'] });
  let rejected = false;
  let ok = null;
  try {
    ok = ws.validateRefs(['art-protocol-v1']);
  } catch (err) {
    rejected = true;
  }
  assert.equal(rejected, true, `未创建产物前，art-protocol-v1 经 externalIds 登记即可通过 validateRefs（实际：${JSON.stringify(ok)}）；期望拒绝 artifact 版本 id 形状的外部 id`);
});

test('RT-D011-B3 draftWriters 必须只允许单一授权角色（多角色配置应拒绝）', () => {
  assert.throws(
    () => new Workspace({ clock: fixedClock, draftWriters: ['synthesizer', 'reviewer'] }),
    (err) => err && err.code === 'INVALID_CONFIG',
    'draftWriters 配置了多个角色却被接受；契约 #17 要求单一授权角色'
  );
});

test('RT-D011-B4 非授权角色不得用不同 type 给 draft 谱系追加新版本（绕过单写者）', () => {
  const ws = new Workspace({ clock: fixedClock });
  const draftV1 = write(ws, { logicalKey: 'art-draft', type: 'draft', producedBy: 'synthesizer', payload: { markdown: '# 初稿' } });
  let rejected = false;
  let hijacked = null;
  try {
    hijacked = write(ws, { logicalKey: 'art-draft', type: 'review', producedBy: 'reviewer', payload: { markdown: '# reviewer 劫持谱系' } });
  } catch (err) {
    rejected = true;
  }
  assert.equal(
    rejected,
    true,
    `Reviewer 以 type=review 追加 art-draft-v2 成功（id=${hijacked && hijacked.id}, supersedes=${hijacked && hijacked.supersedes}, latest=${JSON.stringify(ws.latest('art-draft'))}）；期望拒绝非草稿写者对 draft 谱系的改写`
  );
  assert.equal(ws.get(draftV1.id).payload.markdown, '# 初稿');
});
