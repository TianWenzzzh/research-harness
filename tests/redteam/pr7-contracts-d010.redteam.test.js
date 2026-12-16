'use strict';
// 红队独立复验（T-04 · PR #7 / D010 / D011）：核对 docs/contracts.md v0.2.1 与 D010/D011 裁定一致。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

test('RT-D010-01 contracts v0.2.1：7 阶段固定顺序，HUMAN_GATE 仅为 REVIEW 与 FINALIZE 之间的门控等待状态/节点', () => {
  const c = read('docs/contracts.md');
  assert.match(c, /v0\.2\.1/);
  assert.match(c, /FRAME → SCOUT → DESIGN → ANALYZE → DRAFT → REVIEW → FINALIZE/);
  assert.match(c, /7 阶段/);
  assert.match(c, /HUMAN_GATE.*REVIEW.*FINALIZE.*门控等待状态\/门控节点/);
  assert.match(c, /不另算第 8 阶段/);

  const phaseUnion = c.match(/type Phase = ([^;]+);/);
  assert.ok(phaseUnion, '缺少 Phase 类型定义');
  const phases = [...phaseUnion[1].matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]);
  assert.deepEqual(phases, ['FRAME', 'SCOUT', 'DESIGN', 'ANALYZE', 'DRAFT', 'REVIEW', 'FINALIZE']);
  assert.equal(phases.includes('HUMAN_GATE'), false, 'HUMAN_GATE 不得列入 Phase 枚举（否则成为第 8 阶段）');
  assert.match(c, /type GateWaitState = 'HUMAN_GATE';/);
  assert.match(c, /schemaVersion: '0\.2\.1'/);
});

test('RT-D011-06 contracts v0.2.1：Artifact 版本语义与决策 D010/D011 留痕一致', () => {
  const c = read('docs/contracts.md');
  const d = read('docs/03-decisions.md');
  assert.match(d, /\| D010 \|/);
  assert.match(d, /\| D011 \|/);
  assert.match(d, /不可变记录 \+ 新版本新 id/);

  assert.match(c, /logicalKey: string;/);
  assert.match(c, /id: string;/);
  assert.match(c, /supersedes\?: string;/);
  assert.match(c, /不得用 `logicalKey` 代替/);
  assert.match(c, /禁止覆盖已有记录/);
  assert.match(c, /不得以 `logicalKey` 代替/);
  assert.match(c, /以具体版本 id 为键/);
  assert.match(c, /任何新版本仍须生成新 id 并受单写者约束/);
});
