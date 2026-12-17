'use strict';
// T-10C / T-12C UI 契约测试（F-01–F-04 + W-G1-01..07）：按 design/c2-spec.md v1.2 校验单文件产物。
// 仅做静态契约与构建一致性检查；真实 Chrome 行为验收见 scripts/release_smoke.mjs。
// 旧欢迎/阻断/术语文案断言已按 T-12B 设计规格 v1.2 同步；契约与安全断言（动态 N、无存储、无外链、构建一致）未弱化。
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
const WELCOME_LEAD = '7 个阶段接力，证据链逐条可查，审稿拦截由你拍板——最终得到一份可回放、可导出的研究档案。';
const WELCOME_MECHANISMS = [
  '7 阶段接力：6 个科研 Agent 分工，从问题走到研究档案',
  '证据链可追溯：数字与主张点开就能看到依据',
  '审稿拦截 → 人工拍板：被拦下的内容，处理前不能定稿'
];
const BLOCKER_INTRO_TEXT = '审稿助手（Reviewer）把缺少依据、过度推断或数字对不上的主张先拦下，处理前不能定稿；采纳修改、自己改写还是写理由保留，由你拍板。';

test('T-10C F-01/F-04 首屏空态欢迎块与文案边界进入单文件产物（T-12C W-G1-04 重排）', (t) => {
  const { html } = buildToTemp(t);
  assert.ok(html.includes('从一个科研问题开始'), '缺少空态欢迎标题（T-12C）');
  assert.equal(html.includes('开始一项科研任务'), false, '旧欢迎标题应替换');
  assert.ok(html.includes(WELCOME_LEAD), '缺少价值/结果句');
  for (const line of WELCOME_MECHANISMS) assert.ok(html.includes(line), `缺少机制短句：${line}`);
  assert.ok(html.includes(WELCOME_BOUNDARY), '缺少 F-04 定位边界固定文案');
  assert.ok(html.includes('载入内置示例任务'), '缺少次级入口「载入内置示例任务」');
  assert.ok(html.includes('一键填充内置演示问题并开始运行 · 离线 · 0 模型调用'), '缺少次级入口辅助说明');
  assert.ok(html.includes('请先输入研究问题，或点「载入内置示例任务」一键开始'), '缺少空输入提示文案');
  assert.equal(html.includes('读文献'), false, 'UI 不得出现「读文献」式定位');
  assert.equal(html.includes('写论文平台'), false, 'UI 不得出现「写论文平台」式定位');
  // 欢迎块顺序：标题 → 价值句 → 主入口 → 3 条机制 → 边界次注
  const order = ['id="welcomeTitle"', 'id="welcomeLead"', 'id="btnLoadDemo"', 'aria-label="协作机制"', 'id="welcomeBoundary"'].map((needle) => html.indexOf(needle));
  assert.ok(order.every((idx) => idx >= 0), '欢迎块要素缺失');
  assert.deepEqual([...order].sort((a, b) => a - b), order, '欢迎块顺序应为 标题→价值句→主入口→机制→边界次注');
  // 首屏输入框不再带预填值，模板占位符为中性文案
  assert.match(html, /<textarea id="questionInput"[^>]*placeholder="输入你的研究问题…"[^>]*><\/textarea>/);
  assert.ok(html.includes('placeholder="输入你的研究问题…"'));
});

test('T-10C F-02 审稿阻断显著化组件与动态 N 进入单文件产物（T-12C 减负）', (t) => {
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
  // T-12C W-G1-01/02：摘要头去重、移动端折叠按钮、解释卡移入闸门卡 details
  assert.equal(html.includes('bs-note'), false, '摘要头不得再有「处理前不能定稿」重复句');
  assert.ok(html.includes('blockerSummaryList'), '缺少阻断摘要列表 id（aria-controls）');
  assert.ok(html.includes('blocker-intro-details'), '解释卡需为闸门卡内 details');
  assert.ok(html.includes('等待你决定'), '闸门卡阻断期 chip 应为「等待你决定」');
  assert.ok(html.includes('个阻断项待你拍板'), 'gate-rail 主文案应白话');
});

test('T-12C W-G1-03/06/07 术语降噪、技术详情、导出与新建研究文案进入单文件产物', (t) => {
  const { html } = buildToTemp(t);
  assert.ok(html.includes('tech-chip'), '缺少技术 chip 样式/类');
  assert.ok(html.includes('tech-details'), '缺少技术详情折叠');
  assert.equal(html.includes('P0-5'), false, 'P0-5 不得出现在任何 UI 产物中');
  assert.ok(html.includes('本地数据画像（最小能力）'), '缺少新建研究两行入口副文案/弹窗标题');
  assert.ok(html.includes('aria-label="新建研究 · 本地数据画像（最小能力）"'), '缺少新建研究入口 aria-label');
  assert.ok(html.includes('以下文件由本地运行时生成，点击按钮即可下载。'), '缺少导出弹窗白话副标题');
  assert.ok(html.includes('Markdown 原文预览'), '缺少导出预览展开按钮');
  assert.ok(html.includes('exportPreviewBox'), '缺少导出预览 aria-controls 目标');
  assert.ok(html.includes('技术详情'), '缺少技术详情 summary');
  // 主可见文案中不应再写死旧英文枚举
  assert.equal(html.includes('过度推断 overreach'), false, '旧类别英文枚举应降级');
  assert.equal(html.includes('人工覆盖 overridden（不算系统通过）'), false, '旧主文案枚举应降级');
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
