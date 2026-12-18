'use strict';
// T-20A 关闭 T-19 设计走查遗留 3 个非阻塞 minor（仅呈现层）：
// 1) 导出 Toast 不遮挡弹窗顶部（预留 ≥ 4px 顶距 + 两行 Toast 高度 + 8px 间距）；
// 2) 工作台预览标题字号不得大于父标题（h4 ≤ artifact h3 13px，T-13 字阶，可访问名称保留）；
// 3) 来源表卡片容器不可滚动时移除无效 Tab 停靠与「可滚动查看」误导文案，保留表格/图表可访问语义。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(css, selector) {
  let body = null;
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(',').map((s) => s.trim());
    if (selectors.includes(selector)) body = body == null ? m[2] : `${body};${m[2]}`;
  }
  return body;
}

function pxOf(body, prop) {
  if (!body) return null;
  const m = body.match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([0-9.]+)px`));
  return m ? Number(m[1]) : null;
}

function syntheticChart() {
  return {
    id: 'chart-t20a-x',
    title: '合成图表X',
    kind: 'correlation_bar',
    description: '说明X',
    dataCategory: 'real_public',
    sampleSize: 42,
    source: '来源X',
    license: 'CC-BY-4.0',
    svg: '<svg viewBox="0 0 120 60" role="img" aria-label="合成图表X"><title>合成图表X</title><desc>说明X</desc><text x="4" y="14">n = 42</text></svg>',
    data: { target: 'Y', rows: [{ feature: 'A', r: 0.123 }] }
  };
}

function syntheticSource() {
  return {
    id: 'ev-t20a-1',
    title: '证据标题X',
    category: 'real_public',
    categoryLabel: '真实公开',
    quote: '引文',
    sourceLocator: '第 1 页',
    sourceHash: `sha256:${'b'.repeat(64)}`,
    limitations: '局限X',
    source: '来源X',
    license: 'CC-BY-4.0'
  };
}

test('T-20A minor1 导出弹窗为顶部 Toast 预留足量净空（1440/1366/640/320 不重叠）', () => {
  const css = stripComments(read('src/ui/styles.css'));
  const exportRule = ruleBody(css, '#exportModal');
  assert.ok(exportRule, '缺少 #exportModal 规则');
  const padTop = pxOf(exportRule, 'padding-top');
  const padBottom = pxOf(exportRule, 'padding-bottom');
  assert.ok(padTop != null && padBottom != null, '#exportModal 需显式 padding-top/padding-bottom');
  const modalRule = ruleBody(css, '#exportModal .modal');
  assert.ok(modalRule, '缺少 #exportModal .modal 规则');
  const modalMarginTop = pxOf(modalRule, 'margin-top') || 0;
  const maxH = modalRule.match(/max-height\s*:\s*calc\(100vh\s*-\s*([0-9.]+)px\)/);
  assert.ok(maxH, '#exportModal .modal 需用 calc(100vh - Npx) 约束高度');
  assert.equal(Number(maxH[1]), padTop + modalMarginTop + padBottom, '弹窗最大高度必须扣除顶部留白（含 margin）/底部留白，否则居中外溢上移压住 Toast');
  // 320 下最长导出 Toast（15 个中文字符）会折成 2 行：top 4 + 2×18(line-height 1.5×12) + 16(padding) = 56；再留 ≥8px 间距。
  const toastRule = ruleBody(css, '.toast');
  assert.ok(toastRule, '缺少 .toast 规则');
  const fontSize = pxOf(toastRule, 'font-size') || 12;
  const lineHeight = 1.5;
  const padY = pxOf(toastRule, 'padding') ?? 8;
  const modalToastRule = ruleBody(css, '#exportModal:not([hidden]) ~ .toast');
  assert.ok(modalToastRule, '缺少导出弹窗打开时的 Toast 定位规则');
  const toastTop = pxOf(modalToastRule, 'top');
  assert.equal(toastTop, 4, '导出弹窗打开时 Toast 仍保持顶部 4px 契约');
  const worstToastBottom = toastTop + fontSize * lineHeight * 2 + padY * 2;
  const topClearance = padTop + modalMarginTop;
  assert.ok(topClearance >= worstToastBottom + 8, `弹窗顶部净空 ${topClearance}px 需 ≥ 两行 Toast 底部 ${worstToastBottom}px + 8px 间距`);
  assert.ok([0, 4, 8, 12, 16, 24, 32].includes(padTop) && [0, 4, 8, 12, 16, 24, 32].includes(padBottom) && [0, 4, 8, 12, 16, 24, 32].includes(modalMarginTop), '留白需符合 T-13 间距收敛 0/4/8/12/16/24/32');
});

test('T-20A F-T20-01 快速画像弹窗 #newModal 为顶部 Toast 预留净空（四视口不重叠）', () => {
  const css = stripComments(read('src/ui/styles.css'));
  const newModalRule = ruleBody(css, '#newModal');
  assert.ok(newModalRule, '缺少 #newModal 规则');
  const padTop = pxOf(newModalRule, 'padding-top');
  const padBottom = pxOf(newModalRule, 'padding-bottom');
  assert.ok(padTop != null && padBottom != null, '#newModal 需显式 padding-top/padding-bottom');
  const modalRule = ruleBody(css, '#newModal .modal');
  assert.ok(modalRule, '缺少 #newModal .modal 规则');
  const modalMarginTop = pxOf(modalRule, 'margin-top') || 0;
  const maxH = modalRule.match(/max-height\s*:\s*calc\(100vh\s*-\s*([0-9.]+)px\)/);
  assert.ok(maxH, '#newModal .modal 需用 calc(100vh - Npx) 约束高度');
  assert.equal(Number(maxH[1]), padTop + modalMarginTop + padBottom, '#newModal .modal 最大高度必须扣除顶部留白（含 margin）/底部留白，避免居中外溢压住 Toast');
  const modalToastRule = ruleBody(css, '#newModal:not([hidden]) ~ .toast');
  assert.ok(modalToastRule, '缺少快速画像弹窗打开时的 Toast 定位规则');
  assert.equal(pxOf(modalToastRule, 'top'), 4, '快速画像弹窗打开时 Toast 仍保持顶部 4px 契约');
  const toastRule = ruleBody(css, '.toast');
  const fontSize = pxOf(toastRule, 'font-size') || 12;
  const padY = pxOf(toastRule, 'padding') ?? 8;
  const worstToastBottom = 4 + fontSize * 1.5 * 2 + padY * 2;
  const topClearance = padTop + modalMarginTop;
  assert.ok(topClearance >= worstToastBottom + 8, `快速画像弹窗顶部净空 ${topClearance}px 需 ≥ 两行 Toast 底部 ${worstToastBottom}px + 8px 间距`);
  assert.ok([0, 4, 8, 12, 16, 24, 32].includes(padTop) && [0, 4, 8, 12, 16, 24, 32].includes(padBottom) && [0, 4, 8, 12, 16, 24, 32].includes(modalMarginTop), '留白需符合 T-13 间距收敛 0/4/8/12/16/24/32');
  const tpl = read('src/ui/template.html');
  assert.ok(tpl.indexOf('id="newModal"') < tpl.indexOf('id="toast"'), '#newModal 需位于 .toast 之前以启用相邻兄弟避让选择器');
  assert.match(tpl, /<div class="toast" id="toast" role="status" aria-live="polite"><\/div>/, 'Toast 需保留 role=status 与 aria-live=polite');
});

test('T-20A minor1 Toast 仍保留 role=status / aria-live=polite 与顶部居中基础契约', () => {
  const tpl = read('src/ui/template.html');
  assert.match(tpl, /<div class="toast" id="toast" role="status" aria-live="polite"><\/div>/, 'Toast 需保留 role=status 与 aria-live=polite');
  const css = stripComments(read('src/ui/styles.css'));
  const toastRule = ruleBody(css, '.toast');
  assert.match(toastRule, /position\s*:\s*fixed/, 'Toast 保持 fixed 定位');
  assert.match(toastRule, /pointer-events\s*:\s*none/, 'Toast 不拦截点击');
  assert.match(toastRule, /top\s*:\s*56px/, '默认顶部 56px 契约保持');
});

test('T-20A minor2 工作台档案预览标题字号不得大于父标题，符合 T-13 字阶并保留可访问名称', async () => {
  const css = stripComments(read('src/ui/styles.css'));
  const parentRule = ruleBody(css, '.artifact-detail h3');
  assert.ok(parentRule, '缺少 .artifact-detail h3 规则');
  const parentSize = pxOf(parentRule, 'font-size');
  assert.equal(parentSize, 13, '工作台产物详情父标题保持 13px');
  const previewH4 = ruleBody(css, '.dp-head h4');
  assert.ok(previewH4, '缺少 .dp-head h4 独立字号规则');
  const h4Size = pxOf(previewH4, 'font-size');
  assert.ok(h4Size != null, '.dp-head h4 需显式声明 font-size');
  assert.ok(h4Size <= parentSize, `工作台预览标题 ${h4Size}px 不得大于父标题 ${parentSize}px`);
  assert.ok([12, 13, 14].includes(h4Size), `预览标题字号 ${h4Size}px 需落在 T-13 字阶`);
  const previewH3 = ruleBody(css, '.dp-head h3');
  assert.ok(previewH3, '缺少 .dp-head h3 独立字号规则');
  const h3Size = pxOf(previewH3, 'font-size');
  const modalH2 = ruleBody(css, '.modal-head h2');
  const modalTitleSize = pxOf(modalH2, 'font-size');
  assert.ok(h3Size != null && modalTitleSize != null && h3Size <= modalTitleSize, '导出弹窗预览 h3 不得大于弹窗 h2 标题');

  const mod = await import(pathToFileURL(path.join(root, 'src/ui/dossier-preview.js')).href);
  const html = mod.renderDossierPreviewHTML({
    idPrefix: 't20a-w',
    headingLevel: 4,
    charts: [syntheticChart()],
    verificationSummary: null,
    evidenceSources: [syntheticSource()]
  });
  assert.ok(html.includes('aria-label="研究档案预览"'), '预览区可访问名称需保留');
  assert.ok(html.includes('<h4 class="dp-head-title">研究档案预览</h4>'), '工作台预览标题保持 h4 与可访问结构');
});

test('T-20A minor3 来源表卡片容器不可滚动时移除无效 Tab 停靠与误导文案，保留表格/图表可访问语义', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/dossier-preview.js')).href);
  const html = mod.renderDossierPreviewHTML({
    idPrefix: 't20a-s',
    headingLevel: 4,
    charts: [syntheticChart()],
    verificationSummary: null,
    evidenceSources: [syntheticSource()]
  });
  const wrapTag = html.match(/<div class="dossier-table-wrap"[^>]*>/);
  assert.ok(wrapTag, '来源表外层容器保留 .dossier-table-wrap');
  assert.equal(wrapTag[0], '<div class="dossier-table-wrap">', '来源表卡片容器不可滚动，不得保留 tabindex/role/aria-label 无效焦点停靠');
  const sourcesStart = html.indexOf('证据来源表（1 条）');
  const sourcesEnd = html.indexOf('</section>', sourcesStart);
  assert.ok(sourcesStart >= 0 && sourcesEnd > sourcesStart, '缺少证据来源表分区');
  const sourcesHtml = html.slice(sourcesStart, sourcesEnd);
  assert.equal(sourcesHtml.includes('可滚动查看'), false, '来源表分区不得出现「可滚动查看」误导文案');
  assert.equal(sourcesHtml.includes('tabindex='), false, '来源表分区不得保留无效 tabindex 停靠点');
  assert.ok(sourcesHtml.includes('<table class="stat-table dossier-sources-table" aria-label="证据来源表">'), '表格可访问名称需保留');
  assert.ok((sourcesHtml.match(/<th scope="col">/g) || []).length === 7, '表头 scope=col 需保留');
  // 真实可横向滚动的图表容器保留焦点停靠与「可横向滚动查看」名称
  assert.match(html, /<div class="dossier-chart-scroll" tabindex="0" role="region" aria-label="图表 合成图表X（内联 SVG，可横向滚动查看）">/, '可滚动图表容器需保留键盘可达与准确名称');
});
