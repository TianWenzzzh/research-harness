'use strict';
// T-19C 红队复核回归测试（基于新 head 26904e4 逐条确认）：
// F-T19-01 T-19A 可见文案无内部枚举泄漏（全路径中文化）；
// F-T19-02 T-19B 快速画像可见文本无 user_provided 等枚举泄漏；
// F-T19-03 320 三档缩放无横向裁切（表格包裹可滚动容器、按钮换行、模态不横向溢出）；
// F-T19-04 真实 UCI 16 个数值列完整展示（统计/均值图/报告不截断）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { runBuiltInDemo } = require('../../src/harness/demo.js');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const stripTech = (html) => html.replace(/<details class="tech-details">[\s\S]*?<\/details>/g, '');

test('T-19C F-T19-01 T-19A 可见文案全路径中文化：真实运行 bundle 预览不泄漏内部枚举', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/dossier-preview.js')).href);
  const { bundle } = runBuiltInDemo({ root, clock: () => '2026-12-18T00:00:00.000Z' });
  const html = mod.renderDossierPreviewHTML({
    idPrefix: 't19c',
    charts: bundle.charts,
    verificationSummary: bundle.verificationSummary,
    evidenceSources: bundle.evidenceSources
  });
  const visible = stripTech(html);
  const forbidden = [
    'charts /', 'verificationSummary', 'evidenceSources',
    'real_public', 'demo_corpus', 'synthetic', 'model_generated', 'user_provided',
    'accept_fix', 'request_more', 'needs_evidence', 'unsupported', 'contradicted', 'not_checked',
    'supported', 'overridden', 'resolved', 'blocker', 'major', 'minor',
    'analysis: pass', 'session: pass', 'claims: pass', 'provenance: pass', 'not_done',
    'status consistent', 'same_environment', 'charts 为空'
  ];
  for (const token of forbidden) {
    assert.equal(visible.includes(token), false, `F-T19-01 可见文案仍泄漏内部枚举/字段：${token}`);
  }
  for (const label of ['真实公开', '演示语料', '接受修改', '手动改写', '写理由覆盖', '运行日志', '主张核验', '来源溯源', '分析复算', '通过', '未做', '回放一致', '待处理', '已解决', '已写理由覆盖']) {
    assert.ok(visible.includes(label), `F-T19-01 可见文案缺少中文人话：${label}`);
  }
  // 技术细节折叠区仍保留原始枚举供追溯
  assert.ok(html.includes('tech-details'));
  assert.ok(html.includes('accept_fix') && html.includes('needs_evidence') && html.includes('real_public'));
  // 工作台层级（headingLevel=4）同样不泄漏
  const work = mod.renderDossierPreviewHTML({
    idPrefix: 't19cw', headingLevel: 4,
    charts: bundle.charts, verificationSummary: bundle.verificationSummary, evidenceSources: bundle.evidenceSources
  });
  const workVisible = stripTech(work);
  for (const token of forbidden) assert.equal(workVisible.includes(token), false, `F-T19-01 工作台可见文案仍泄漏：${token}`);
});

test('T-19C F-T19-02 快速画像可见路径无 user_provided / 枚举泄漏（图表/摘要/报告）', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/quick-profile.js')).href);
  const p = mod.buildQuickProfile('score,hours,group\n12,3,A\n15,5,A\n18,7,B\n');
  const extras = mod.renderQuickProfileExtrasHTML(p);
  const visible = stripTech(extras);
  for (const token of ['user_provided', 'real_public', 'demo_corpus', 'numeric', 'categorical', 'dataCategory']) {
    assert.equal(visible.includes(token), false, `F-T19-02 快速画像可见文案泄漏枚举：${token}`);
  }
  for (const chart of p.charts) {
    assert.equal(/user_provided|real_public|dataCategory/.test(chart.svg), false, `F-T19-02 图表 SVG 可见文本泄漏枚举：${chart.id}`);
    assert.ok(chart.svg.includes('用户提供'), '图表来源需使用中文「用户提供」');
  }
  assert.equal(p.reportMarkdown.includes('user_provided'), false, '画像报告可见文本不得含 user_provided');
  assert.equal(/dataCategory/.test(p.reportMarkdown), false, '画像报告不得含内部字段 dataCategory');
  // 技术细节折叠区可保留原始类别
  assert.ok(extras.includes('tech-details') && extras.includes('user_provided'));
  const source = read('src/ui/quick-profile.js');
  assert.equal(/dp-meta/.test(source), false, 'F-T19-02 快速画像不得再生成 .dp-meta 可见元信息泄露枚举');
});

test('T-19C F-T19-03 320 缩放不裁切：结果表格包裹横向滚动容器、按钮窄屏换行、模态不横向溢出', () => {
  const app = read('src/ui/app.js');
  const modalStart = app.indexOf('function renderNewModal()');
  const modalEnd = app.indexOf('function restoreNewFields(', modalStart);
  assert.ok(modalStart >= 0 && modalEnd > modalStart, '缺少 renderNewModal 区间');
  const modalFn = app.slice(modalStart, modalEnd);
  assert.ok((modalFn.match(/stat-table-wrap/g) || []).length >= 2, 'F-T19-03 两个结果表格（字段概览/描述统计）均需包裹 .stat-table-wrap 横向滚动容器');
  assert.ok(modalFn.includes('字段概览表') && modalFn.includes('描述统计表'), 'F-T19-03 滚动容器需有可访问名称');
  assert.ok(modalFn.includes('role="region"') && modalFn.includes('tabindex="0"'), 'F-T19-03 表格滚动容器需键盘可达');
  const css = stripComments(read('src/ui/styles.css'));
  const wrapRule = css.match(/\.stat-table-wrap\{([^}]*)\}/);
  assert.ok(wrapRule, 'F-T19-03 缺少 .stat-table-wrap 样式');
  assert.match(wrapRule[1], /overflow-x\s*:\s*auto/, 'F-T19-03 表格容器需横向滚动');
  assert.match(wrapRule[1], /max-width\s*:\s*100%/, 'F-T19-03 表格容器需限制在父容器宽度内');
  // 快速画像弹窗/结果不得因 nowrap 表格或按钮产生整窗横向裁切
  assert.match(css, /\.qp-actions \.btn\{[^}]*white-space\s*:\s*normal/, 'F-T19-03 导出按钮在窄屏需可换行');
  assert.match(css, /\.modal\{[^}]*overflow-x\s*:\s*hidden/, '保留既有 modal 结构');
  // 结果区表格包裹与滚动样式配套
  assert.match(css, /\.stat-table-wrap > \.stat-table\{[^}]*width\s*:\s*max-content[^}]*min-width\s*:\s*100%/, 'F-T19-03 表格需按内容宽度在容器内横向滚动');
});

test('T-19C F-T19-04 真实 UCI 16 个数值列完整展示（统计 / 均值图 / 报告不截断）', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/quick-profile.js')).href);
  const csv = read('src/data/uci-student-performance/student-mat.csv');
  const p = mod.buildQuickProfile(csv);
  assert.equal(p.ok, true);
  assert.equal(p.rowCount, 395);
  assert.equal(p.columnCount, 33);
  assert.equal(p.summary.numericColumnCount, 16, '真实 UCI 应有 16 个数值列');
  assert.equal(p.stats.length, 16, '统计不得截断为 8 列');
  const expected = ['age', 'Medu', 'Fedu', 'traveltime', 'studytime', 'failures', 'famrel', 'freetime', 'goout', 'Dalc', 'Walc', 'health', 'absences', 'G1', 'G2', 'G3'];
  assert.deepEqual(p.stats.map((s) => s.variable), expected, '16 个数值列需全部按原顺序保留');
  const means = p.charts.find((c) => c.id === 'chart-profile-means');
  assert.ok(means);
  assert.equal(means.data.rows.length, 16, '均值图不得只画前 8 列');
  assert.equal(means.fields.length, 16);
  assert.deepEqual(means.fields, expected);
  for (const name of expected) {
    assert.ok(means.svg.includes(name), `均值图 SVG 缺少数值列：${name}`);
    assert.ok(p.reportMarkdown.includes(`| ${name} |`), `画像报告描述统计缺少数值列：${name}`);
  }
  assert.ok(p.reportMarkdown.includes('| G3 |'));
  assert.ok(p.reportMarkdown.includes('| absences |'));
});
