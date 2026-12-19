'use strict';
// T-19 设计走查修复（PR #58 head 8dbdee2）契约测试：
// B-01 图表不压缩+真实横向滚动、M-01 来源表可读重排、M-02 边框层级 ≤2、
// M-03 可见文案去内部字段/英文枚举、M-04 数值列 >8 不静默截断、
// M-05 长字段名 SVG 不越界且完整文本可访问、M-06 快速画像滚动/焦点、
// minor：Toast 不遮挡弹窗顶部 / 图表不双重重复 / 空态与标题层级 / 无效图表不进 Tab。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp(`${escaped}\\s*\\{([^{}]*)\\}`));
  return m ? m[1] : null;
}

function syntheticChart(extra) {
  return {
    id: 'chart-synthetic-x',
    title: '合成图表X',
    kind: 'correlation_bar',
    description: '说明X：字段 A 与 B',
    dataCategory: 'real_public',
    sampleSize: 42,
    source: '来源X',
    license: 'CC-BY-4.0',
    svg: '<svg viewBox="0 0 120 60" role="img" aria-label="合成图表X"><title>合成图表X</title><desc>说明X</desc><text x="4" y="14">n = 42</text></svg>',
    data: { target: 'Y', rows: [{ feature: 'A', r: 0.123 }, { feature: 'B', r: -0.456 }] },
    ...(extra || {})
  };
}

function syntheticSummary() {
  return {
    evidenceCount: 7,
    evidenceByCategory: { real_public: 5, demo_corpus: 2 },
    claimCount: 9,
    claimVerification: { supported: 4, weak: 2, needs_evidence: 1, unsupported: 1, contradicted: 1, not_checked: 0 },
    findings: { total: 6, open: 1, resolved: 3, overridden: 2, dismissedWithReason: 0, bySeverity: { blocker: 2, major: 3, minor: 1 } },
    decisionsCount: 3,
    decisionsByAction: { accept_fix: 1, edit: 1, override: 1, request_more: 0 },
    verificationLevel: 'L0–L2',
    verificationLevelLabel: 'L0–L2 确定性校验 + 同环境回放',
    verificationLevelNote: '未做 L3/L4（定义待负责人/外部资料确认）',
    l3l4: 'not_done',
    checks: { session: 'pass', claims: 'pass', provenance: 'pass', analysis: 'pass' },
    replay: { status: 'consistent', mode: 'same_environment', comparedArtifacts: 8, comparedEvents: 24 },
    replayStatus: 'consistent',
    replayStatusLabel: '回放一致'
  };
}

test('设计走查 B-01/M-01/M-02 静态契约：图表不缩放、来源表可读重排、预览边框层级 ≤2', () => {
  const css = stripComments(read('src/ui/styles.css'));
  const svgRule = ruleBody(css, '.dossier-chart-scroll svg');
  assert.ok(svgRule, '缺少 .dossier-chart-scroll svg 规则');
  assert.doesNotMatch(svgRule, /max-width\s*:\s*100%/, 'B-01 图表不得用 max-width:100% 等比缩小文字');
  assert.match(svgRule, /max-width\s*:\s*none/, 'B-01 图表应保持自然尺寸（max-width:none）');
  assert.match(svgRule, /width\s*:\s*auto/, 'B-01 图表宽度应保持自然宽度');
  const scroller = ruleBody(css, '.dossier-chart-scroll');
  assert.ok(scroller, '缺少 .dossier-chart-scroll 规则');
  assert.match(scroller, /overflow-x\s*:\s*auto/, 'B-01 图表容器需真实横向滚动');
  assert.match(scroller, /max-width\s*:\s*100%/, 'B-01 滚动容器需约束在父容器宽度内');

  const preview = read('src/ui/dossier-preview.js');
  for (const label of ['证据', '类别', '引文', '原文定位', '哈希', '来源 / 许可', '局限']) {
    assert.ok(preview.includes(`data-label="${label}"`), `M-01 来源表单元格需带响应式标签：${label}`);
  }
  const tableRule = ruleBody(css, '.dossier-sources-table');
  assert.ok(tableRule, '缺少 .dossier-sources-table 规则');
  assert.match(tableRule, /display\s*:\s*block/, 'M-01 来源表需重排为可读块级卡片布局（不再挤压 7 列）');
  assert.match(css, /\.dossier-sources-table td::before\{[^}]*content\s*:\s*attr\(data-label\)/, 'M-01 重排后需显示字段标签');

  const dossierPreviewRule = ruleBody(css, '.dossier-preview');
  assert.ok(dossierPreviewRule, '缺少 .dossier-preview 规则');
  assert.match(dossierPreviewRule, /border\s*:\s*(0|none)/, 'M-02 .dossier-preview 不得再套 1px 边框（工作台最多两层）');
});

test('设计走查 M-03 可见文案去内部字段名/英文枚举，技术细节进折叠区', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/dossier-preview.js')).href);
  const html = mod.renderDossierPreviewHTML({
    idPrefix: 't19',
    charts: [syntheticChart()],
    verificationSummary: syntheticSummary(),
    evidenceSources: [{
      id: 'ev-syn9', title: '证据标题X', category: 'real_public', categoryLabel: '真实公开', quote: '引文', sourceLocator: '第 9 页',
      sourceHash: `sha256:${'a'.repeat(64)}`, limitations: '局限X', source: '来源X', license: 'CC-BY-4.0'
    }]
  });
  const visible = html.replace(/<details class="tech-details">[\s\S]*?<\/details>/g, '');
  for (const bad of [
    'charts /', 'verificationSummary', 'evidenceSources', 'real_public', 'demo_corpus',
    'accept_fix', 'request_more', 'analysis: pass', 'session: pass', 'not_done',
    'status consistent', 'not_checked', 'needs_evidence', 'supported', 'overridden', 'audit'
  ]) {
    assert.equal(visible.includes(bad), false, `可见文案不得暴露内部字段/英文枚举：${bad}`);
  }
  for (const good of ['真实公开', '接受修改', '手动改写', '写理由覆盖', '已写理由覆盖', '运行日志', '主张核验', '来源溯源', '分析复算', '通过', '未做', '回放一致']) {
    assert.ok(visible.includes(good), `可见文案应改为中文人话：${good}`);
  }
  assert.ok(/<details class="tech-details">[\s\S]*?<summary[^>]*>[^<]*技术详情/.test(html), '内部字段/枚举需收进折叠技术详情');
  assert.ok(html.includes('real_public') && html.includes('accept_fix') && html.includes('not_done'), '原始枚举仅可出现在折叠技术详情中');
});

test('设计走查 M-04 数值列超过 8 列不得静默截断（14 列均值图/统计/报告全覆盖）', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/quick-profile.js')).href);
  const names = Array.from({ length: 14 }, (_, i) => `c${i + 1}`);
  const rows = [
    names.map((_, i) => String(i + 1)).join(','),
    names.map((_, i) => String((i + 1) * 2)).join(','),
    names.map((_, i) => String((i + 1) * 3)).join(',')
  ];
  const p = mod.buildQuickProfile(`${names.join(',')}\n${rows.join('\n')}\n`);
  assert.equal(p.ok, true);
  assert.equal(p.stats.length, 14, '描述统计不得静默截断为 8 列');
  const means = p.charts.find((c) => c.id === 'chart-profile-means');
  assert.ok(means, '缺少均值图');
  assert.equal(means.data.rows.length, 14, '均值图不得静默只画前 8 列');
  assert.equal(means.fields.length, 14);
  assert.ok(means.fields.includes('c14'));
  assert.ok(means.svg.includes('c14'), '均值图 SVG 应包含 c14');
  assert.ok(means.svg.includes('c8') && means.svg.includes('c9'));
  assert.ok(p.reportMarkdown.includes('| c14 |'), '画像报告描述统计表应包含 c14');
});

test('设计走查 M-05 长字段名 SVG 文本不越界、完整文本可访问', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/quick-profile.js')).href);
  const longName = 'a_very_long_field_name_that_exceeds_available_label_width_abcdefghijklmnopqrstuvwxyz';
  const longOther = '另一个特别特别特别特别特别特别特别特别特别特别长的字段名称用于测试换行';
  const p = mod.buildQuickProfile(`${longName},${longOther}\n1,2\n3,4\n`);
  const means = p.charts.find((c) => c.id === 'chart-profile-means');
  assert.ok(means);
  const svg = means.svg;
  const desc = svg.match(/<desc>([\s\S]*?)<\/desc>/);
  assert.ok(desc, '图表需保留 <desc>');
  assert.ok(desc[1].includes(longName), '完整字段名需保留在可访问描述中');
  const textMatches = Array.from(svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g));
  assert.ok(textMatches.length > 0);
  const labelTexts = textMatches.filter((m) => /text-anchor="end"/.test(m[1]));
  assert.ok(labelTexts.length >= 2, '应包含字段标签文本');
  assert.equal(labelTexts.some((m) => m[2].includes(longName)), false, '可见字段标签不得完整绘制超长英文名导致越界');
  assert.equal(labelTexts.some((m) => m[2].includes(longOther)), false, '可见字段标签不得完整绘制超长中文名导致越界');
  assert.ok(svg.includes('…'), '超长字段名应显示截断提示');
  assert.ok(svg.includes(`<title>${longName}</title>`), '截断后的完整字段名需通过 SVG title 可访问');
  // 长描述不得作为单行 <text> 绘制
  const noDesc = svg.replace(/<desc>[\s\S]*?<\/desc>/, '');
  const escapedDescription = means.description.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  assert.equal(noDesc.includes(escapedDescription), false, '长描述需换行，不得单行绘制越界');
  for (const m of svg.matchAll(/<text\b[^>]*\bx="(-?[0-9.]+)"/g)) {
    assert.ok(Number(m[1]) >= 0, `SVG text x 不得为负：${m[1]}`);
  }
});

test('设计走查 M-06 快速画像提交后滚动内部 .modal 并把焦点移到结果标题', () => {
  const app = read('src/ui/app.js');
  const start = app.indexOf('function renderNewModal()');
  const end = app.indexOf('function restoreNewFields(', start);
  assert.ok(start >= 0 && end > start, '缺少 renderNewModal 区间');
  const fn = app.slice(start, end);
  assert.ok(fn.includes("querySelector('.modal')") || fn.includes('querySelector(".modal")'), 'M-06 需滚动内部 .modal 而非 #newModal 遮罩');
  assert.ok(fn.includes('localResultTitle'), 'M-06 需定位结果标题');
  assert.ok(/localResultTitle[\s\S]{0,400}focus\(/.test(fn) || /focus\([\s\S]{0,200}localResultTitle/.test(fn), 'M-06 提交后焦点需移到结果标题');
  assert.ok(app.includes('id="localResultTitle"'), '结果标题需有 id 供焦点定位');
  assert.ok(app.includes('tabindex="-1"'), '结果标题需可编程聚焦');
  assert.equal(/modal\.scrollTop\s*=\s*modal\.scrollHeight/.test(fn), false, 'M-06 不得再对不可滚动的 #newModal 设置 scrollTop');
});

test('设计走查 minor：空态/无效图表/重复标题来源/标题层级/导出 Toast 不遮挡弹窗', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/dossier-preview.js')).href);
  const empty = mod.renderDossierPreviewHTML({ idPrefix: 'e', charts: [], verificationSummary: null, evidenceSources: [] });
  assert.equal(empty.includes('charts 为空'), false, '空态不得暴露内部字段名 charts 为空');
  assert.ok(empty.includes('未生成图表'));

  const mixed = mod.renderDossierPreviewHTML({
    idPrefix: 'm',
    charts: [syntheticChart(), { id: 'bad-chart', title: '坏图', svg: '<div>bad</div>', fields: ['x'] }],
    verificationSummary: syntheticSummary(),
    evidenceSources: []
  });
  assert.equal(mixed.includes('坏图'), false, '无效图表不得渲染进入 Tab 停靠点');
  assert.equal((mixed.match(/class="dossier-chart"/g) || []).length, 1, '仅有效图表参与渲染');
  assert.equal((mixed.match(/tabindex="0"/g) || []).length, 1, '无效图表不得新增可聚焦停靠点');
  assert.equal(/<figcaption/i.test(mixed), false, '图表标题/描述/来源不得在 HTML figcaption 双重重复');
  assert.equal(mixed.includes('<text x="4" y="14">n = 42</text>'), true, '内联 SVG 原样复用');

  const work = mod.renderDossierPreviewHTML({
    idPrefix: 'w',
    headingLevel: 4,
    charts: [syntheticChart()],
    verificationSummary: syntheticSummary(),
    evidenceSources: []
  });
  assert.ok(work.includes('研究档案预览</h4>'), '工作台预览标题需降为 h4（artifact h3 之下），避免层级倒置');
  assert.ok(work.includes('<h5 class="dp-section-title"'), '工作台预览分区标题需为 h5');
  const app = read('src/ui/app.js');
  assert.ok(app.includes('headingLevel: 4'), '工作台调用 dossier 预览需传 headingLevel: 4');

  const css = stripComments(read('src/ui/styles.css'));
  assert.ok(css.includes('#exportModal:not([hidden]) ~ .toast'), '导出弹窗打开时需调整 Toast 位置避免遮挡弹窗顶部');
  const modalRule = ruleBody(css, '#exportModal');
  assert.ok(modalRule && /padding-top\s*:\s*(3[2-9]|[4-9][0-9])px/.test(modalRule), '导出弹窗需为顶部 Toast 预留空间');
});
