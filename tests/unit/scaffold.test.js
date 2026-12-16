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

test('团队工作规范覆盖 4 个首期角色与配置阶段边界', () => {
  const s = read('docs/team-work-spec.md');
  for (const role of ['团队助理 Super Agent', '产品与用户研究', '产品设计', '工程', '红队与质量']) {
    assert.match(s, new RegExp(role.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(s, /首期不创建“叙事与表达”/);
  assert.match(s, /配置阶段/);
  assert.match(s, /不要.*创建 Flow|不创建 Flow/);
  assert.match(s, /protect-main/);
});

test('知识库与外部 Harness 研究已落库并驱动契约 v0.2', () => {
  const y = read('docs/research/yanban-foundation-analysis.md');
  assert.match(y, /研伴_RepoWiki知识库_20261201\.zip/);
  assert.match(y, /284 个文件/);
  assert.match(y, /api\/tools\.py/);
  assert.match(y, /R12/);
  const h = read('docs/research/harness-landscape-20261216.md');
  assert.match(h, /Scaling Managed Agents/);
  assert.match(h, /PaperQA2/);
  assert.match(h, /Co-Scientist/);
  assert.match(h, /STORM/);
  assert.match(h, /https:\/\/www\.anthropic\.com\/research\/managed-agents/);
  const a = read('docs/architecture.md');
  assert.match(a, /SessionLog/);
  assert.match(a, /ContextAssembler/);
  assert.match(a, /不可信输入/);
  const c = read('docs/contracts.md');
  assert.match(c, /v0\.2/);
  assert.match(c, /interface SessionEvent/);
  assert.match(c, /interface Checkpoint/);
  assert.match(c, /interface ToolSpec/);
  assert.match(c, /SessionLog 只追加/);
  assert.match(c, /上下文装配可追溯/);
  assert.match(c, /不可信输入隔离/);
});
