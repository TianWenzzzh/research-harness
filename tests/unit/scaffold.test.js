'use strict';
// G0 骨架测试：确保方向重启后的文档事实存在且互相一致（不是产品功能测试）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('G0 必需文档存在', () => {
  for (const rel of [
    'README.md', 'docs/00-brief.md', 'docs/01-rubric-map.md', 'docs/02-evidence-protocol.md',
    'docs/03-decisions.md', 'docs/architecture.md', 'docs/contracts.md', 'docs/roadmap.md',
    'docs/ownership.md', 'docs/repo-guide.md', 'docs/research/user-test-kit.md'
  ]) assert.ok(fs.existsSync(path.join(root, rel)), rel);
});

test('方向纠正已记录：底座 → 全流程 Harness，借鉴研伴但做新项目', () => {
  const d = read('docs/03-decisions.md');
  assert.match(d, /D001/);
  assert.match(d, /方向纠正/);
  assert.match(d, /科研 Agent 底座/);
  assert.match(d, /超过研伴/);
  const brief = read('docs/00-brief.md');
  assert.match(brief, /先做好科研 Agent 底座/);
  assert.match(brief, /借鉴经验，做超过研伴的新项目/);
});

test('MAIN 路线图覆盖 G0–G5 与 12/25 截止', () => {
  const r = read('docs/roadmap.md');
  for (const g of ['G0', 'G1', 'G2', 'G3', 'G4', 'G5']) assert.match(r, new RegExp(g));
  assert.match(r, /12\/25/);
});

test('契约草案列出关键对象与不变量', () => {
  const c = read('docs/contracts.md');
  for (const name of ['Mission', 'EvidenceCard', 'Artifact', 'Claim', 'ReviewFinding', 'GateDecision', 'RunEvent', 'RunBundle']) {
    assert.match(c, new RegExp(name));
  }
  assert.match(c, /override/);
  assert.match(c, /blocker/);
});

test('不把未拉取的数据/文献写成已内置', () => {
  const brief = read('docs/00-brief.md');
  assert.match(brief, /拉取校验前不得写成已内置/);
  assert.doesNotMatch(brief, /已内置 UCI/);
});
