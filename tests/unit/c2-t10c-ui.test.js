'use strict';
// T-10C 契约测试（F-01–F-04）：按 design/c2-spec.md v1.1 与 design/tokens.json 1.1.0 校验单文件产物。
// 仅做静态契约与构建一致性检查；真实 Chrome 行为验收见 scripts/release_smoke.mjs。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');

function buildToTemp(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t10c-build-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const out = path.join(tmp, 'study-agent.html');
  const summary = JSON.parse(execFileSync(process.execPath, [path.join(root, 'scripts/build.mjs'), '--out', out], {
    cwd: root,
    encoding: 'utf8'
  }));
  const html = fs.readFileSync(out, 'utf8');
  return { html, summary };
}

const WELCOME_BOUNDARY = '当前版本：科研协作 Harness + 内置数据分析演示。真实公开证据 3 条 UCI 来源 + 2 条演示语料（demo_corpus）；文献检索、论文全文写作、模型调用不在本版。';
const WELCOME_MECHANISMS = [
  '多个科研 Agent 分工，接力完成 7 个阶段',
  '证据与数字可追溯，点开就能看到依据',
  '审稿拦截 → 人工拍板：被拦下的内容，处理前不能定稿'
];
const BLOCKER_INTRO_TEXT = '审稿助手（Reviewer）把缺少依据、过度推断或数字对不上的主张先拦下，处理前不能定稿；采纳修改、自己改写还是写理由保留，由你拍板。';

test('T-10C F-01/F-04 首屏空态欢迎块与文案边界进入单文件产物', (t) => {
  const { html } = buildToTemp(t);
  assert.ok(html.includes('开始一项科研任务'), '缺少空态欢迎标题');
  assert.ok(html.includes(WELCOME_BOUNDARY), '缺少 F-04 定位边界固定文案');
  for (const line of WELCOME_MECHANISMS) assert.ok(html.includes(line), `缺少机制短句：${line}`);
  assert.ok(html.includes('载入内置示例任务'), '缺少次级入口「载入内置示例任务」');
  assert.ok(html.includes('一键填充内置演示问题并开始运行 · 离线 · 0 模型调用'), '缺少次级入口辅助说明');
  assert.ok(html.includes('请先输入研究问题，或点「载入内置示例任务」一键开始'), '缺少空输入提示文案');
  assert.equal(html.includes('读文献'), false, 'UI 不得出现「读文献」式定位');
  assert.equal(html.includes('写论文平台'), false, 'UI 不得出现「写论文平台」式定位');
  // 首屏输入框不再带预填值，模板占位符为中性文案
  assert.match(html, /<textarea id="questionInput"[^>]*placeholder="输入你的研究问题…"[^>]*><\/textarea>/);
  assert.ok(html.includes('placeholder="输入你的研究问题…"'));
});

test('T-10C F-02 审稿阻断显著化组件与动态 N 进入单文件产物', (t) => {
  const { html } = buildToTemp(t);
  assert.ok(html.includes('审稿拦下 '), '缺少固定条主句模板');
  assert.ok(html.includes('处内容，处理前不能定稿'), '缺少固定条主句后缀');
  assert.ok(html.includes('去处理（'), '缺少固定条主按钮');
  assert.ok(html.includes('等你拍板 · '), '缺少状态芯片新文案');
  assert.ok(html.includes('阻断摘要 · '), '缺少阻断摘要标题模板');
  assert.ok(html.includes('什么是审稿阻断？'), '缺少首次白话解释标题');
  assert.ok(html.includes(BLOCKER_INTRO_TEXT), '缺少首次白话解释固定正文');
  assert.ok(html.includes('审稿阻断摘要'), '缺少阻断摘要无障碍标签');
  assert.ok(html.includes('role="region"') && html.includes('aria-label="审稿待处理"'), '缺少固定条 region 语义');
  assert.ok(html.includes('id="gateAnnouncement"'), '缺少进入闸门 assertive 播报区');
  assert.ok(html.includes('role="alert" aria-live="assertive" aria-atomic="true"'), '播报区需为 alert + assertive + atomic');
  assert.ok(html.includes('需要你拍板。请到人工闸门逐条处理。'), '缺少进入闸门播报文案');
  assert.ok(html.includes('openBlockers()'), 'N 必须读取运行时 openBlockers()');
  assert.equal(html.includes('审稿拦下 3'), false, '不得写死 N=3');
  assert.equal(html.includes('等你拍板 · 3'), false, '不得写死 N=3');
  assert.equal(html.includes('等待人工 · '), false, '旧芯片文案应替换');
  assert.equal(html.includes('去处理阻断 →'), false, '旧危险告警条应替换');
});

test('T-10C F-03 桌面工作台拖宽分隔条与无存储约束进入单文件产物', (t) => {
  const { html } = buildToTemp(t);
  assert.ok(html.includes('id="wbResizer"'), '缺少工作台分隔条');
  assert.ok(html.includes('role="separator"'), '分隔条需 role=separator');
  assert.ok(html.includes('aria-orientation="vertical"'), '分隔条需 aria-orientation=vertical');
  assert.ok(html.includes('aria-label="调整工作台宽度"'), '分隔条缺少可读名称');
  assert.ok(html.includes('aria-controls="workbench"'), '分隔条需 aria-controls=workbench');
  assert.ok(html.includes('aria-valuemin="300"') && html.includes('aria-valuemax="560"'), '分隔条需 300–560 范围');
  assert.ok(html.includes('aria-valuenow="348"'), '分隔条默认 aria-valuenow 应为 348');
  assert.ok(html.includes('tabindex="0"'), '分隔条需可 Tab 聚焦');
  assert.ok(html.includes('--wb-width'), '工作台宽度需驱动网格列宽');
  assert.equal(/localStorage|sessionStorage/.test(html), false, '禁止使用 localStorage/sessionStorage');
  assert.equal(/document\.cookie/.test(html), false, '禁止写 cookie');
});

test('T-10C 构建可复现且 release/study-agent.html 与源码重建一致', (t) => {
  const { html, summary } = buildToTemp(t);
  assert.equal(summary.ok, true);
  assert.equal(createHash('sha256').update(html, 'utf8').digest('hex'), summary.sha256);
  const releasePath = path.join(root, 'release/study-agent.html');
  assert.ok(fs.existsSync(releasePath), '缺少 release/study-agent.html');
  assert.equal(fs.readFileSync(releasePath, 'utf8'), html, 'release/study-agent.html 不是当前源码的最新构建结果');
});
