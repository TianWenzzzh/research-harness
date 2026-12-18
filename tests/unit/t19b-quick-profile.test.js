'use strict';
// T-19B 快速画像增强：本地 CSV 画像路径增加确定性图表、摘要与可导出画像报告（浏览器内生成）。
// 要求：图表从用户 CSV 实际计算并标注样本量与字段；空/异常 CSV 有明确状态；
// 0 存储、0 外链、无外部字体、不接模型、不进入 7 阶段。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function buildToTemp(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t19b-build-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const out = path.join(tmp, 'study-agent.html');
  const summary = JSON.parse(execFileSync(process.execPath, [path.join(root, 'scripts/build.mjs'), '--out', out], {
    cwd: root,
    encoding: 'utf8'
  }));
  return { html: fs.readFileSync(out, 'utf8'), summary };
}

test('T-19B 快速画像计算：从用户 CSV 实算摘要与确定性图表，标注样本量/字段，无随机/外链/外部字体', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/quick-profile.js')).href);
  assert.equal(typeof mod.buildQuickProfile, 'function', '缺少 buildQuickProfile');
  const csv = 'score,hours,group\n12,3,A\n15,5,A\n18,7,B\n21,9,B\n';
  const p1 = mod.buildQuickProfile(csv);
  const p2 = mod.buildQuickProfile(csv);
  assert.equal(p1.ok, true);
  assert.equal(p1.rowCount, 4);
  assert.equal(p1.columnCount, 3);
  assert.equal(p1.status, 'ok');
  assert.ok(p1.statusText.includes('4 行 × 3 列'));
  assert.equal(p1.summary.rowCount, 4);
  assert.equal(p1.summary.columnCount, 3);
  assert.equal(p1.summary.numericColumnCount, 2);
  assert.equal(p1.summary.categoricalColumnCount, 1);
  assert.equal(p1.summary.missingTotal, 0);
  const score = p1.stats.find((s) => s.variable === 'score');
  const hours = p1.stats.find((s) => s.variable === 'hours');
  assert.ok(score && hours);
  assert.equal(score.n, 4);
  assert.ok(Math.abs(score.mean - 16.5) < 1e-9);
  assert.ok(Math.abs(hours.mean - 6) < 1e-9);
  assert.ok(Array.isArray(p1.charts) && p1.charts.length >= 2, '应至少生成均值图与字段覆盖图');
  for (const chart of p1.charts) {
    assert.equal(typeof chart.id, 'string');
    assert.equal(typeof chart.title, 'string');
    assert.equal(typeof chart.kind, 'string');
    assert.equal(chart.dataCategory, 'user_provided');
    assert.equal(chart.sampleSize, 4);
    assert.ok(Array.isArray(chart.fields) && chart.fields.length > 0, '图表需标注字段');
    assert.ok(chart.title.includes('n = 4'), '图表标题需标注样本量');
    assert.equal(typeof chart.svg, 'string');
    assert.ok(chart.svg.startsWith('<svg'));
    assert.match(chart.svg, /viewBox="0 0 \d+ \d+"/);
    assert.match(chart.svg, /<title>/);
    assert.match(chart.svg, /<desc>/);
    assert.match(chart.svg, /n\s*=\s*4/);
    assert.doesNotMatch(chart.svg, /Math\.random|https?:\/\/|<image|<use|@font-face|@import|url\(|<script|onload=|href=/i);
  }
  const means = p1.charts.find((c) => c.id === 'chart-profile-means');
  assert.ok(means, '缺少数值字段均值图');
  assert.ok(means.svg.includes('16.50'), '均值图应包含由 CSV 实算的 score 均值 16.50');
  assert.ok(means.svg.includes('6.00'), '均值图应包含由 CSV 实算的 hours 均值 6.00');
  assert.ok(means.svg.includes('score') && means.svg.includes('hours'), '均值图需标注字段名');
  assert.ok(means.fields.includes('score') && means.fields.includes('hours'));
  const coverage = p1.charts.find((c) => c.id === 'chart-profile-coverage');
  assert.ok(coverage, '缺少字段覆盖图');
  assert.ok(coverage.svg.includes('score') && coverage.svg.includes('group'));
  assert.ok(coverage.data.rows.every((r) => r.total === 4));
  // 确定性：两次调用图表与报告逐字一致
  assert.deepEqual(p1.charts, p2.charts);
  assert.equal(p1.reportMarkdown, p2.reportMarkdown);

  // 反写死：更换 CSV 数值与样本量，图表和报告同步变化
  const changed = mod.buildQuickProfile('score,hours\n22,10\n24,14\n26,18\n28,22\n30,26\n');
  const changedMeans = changed.charts.find((c) => c.id === 'chart-profile-means');
  assert.ok(changedMeans);
  assert.equal(changedMeans.sampleSize, 5);
  assert.ok(changedMeans.svg.includes('26.00'), '新 CSV 均值应为 26.00');
  assert.equal(changedMeans.svg.includes('16.50'), false, '不得残留旧 CSV 数值');
  assert.equal(p1.reportMarkdown.includes('26.00'), false, '旧报告不得残留新数值');
  assert.ok(changed.reportMarkdown.includes('26.00'));
});

test('T-19B 缺失值/无缺失路径：描述统计与覆盖图按可用样本计算，不填补', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/quick-profile.js')).href);
  const p = mod.buildQuickProfile('a,b,c\n1,2,\n3,,4\n5,6,8\n');
  assert.equal(p.ok, true);
  assert.equal(p.summary.missingTotal, 2);
  assert.equal(p.summary.completeRows, 1);
  const b = p.stats.find((s) => s.variable === 'b');
  assert.ok(b);
  assert.equal(b.n, 2);
  assert.equal(b.missing, 1);
  assert.ok(Math.abs(b.mean - 4) < 1e-9);
  const coverage = p.charts.find((c) => c.id === 'chart-profile-coverage');
  assert.ok(coverage);
  const rowB = coverage.data.rows.find((r) => r.field === 'b');
  assert.ok(rowB);
  assert.equal(rowB.valid, 2);
  assert.equal(rowB.missing, 1);
  assert.ok(coverage.svg.includes('b'));
  assert.ok(p.statusText.includes('缺失合计 2'));
});

test('T-19B 空/异常 CSV 与无数值列/单行/全缺失有明确状态，不伪造统计', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/quick-profile.js')).href);
  const empty = mod.buildQuickProfile('   \n');
  assert.equal(empty.ok, false);
  assert.ok(empty.status);
  assert.ok(empty.error.includes('CSV'));

  const headerOnly = mod.buildQuickProfile('id,score,hours');
  assert.equal(headerOnly.ok, false);
  assert.equal(headerOnly.error, 'CSV 没有可解析的数据行或表头；请检查格式。');

  const bad = mod.buildQuickProfile('a,a\n1,2\n');
  assert.equal(bad.ok, false);
  assert.match(bad.error, /CSV 解析失败/);

  const mismatch = mod.buildQuickProfile('a,b\n1,2,3\n');
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.error, /CSV 解析失败/);

  const noNumeric = mod.buildQuickProfile('name,city\nAlice,Beijing\nBob,Shanghai\n');
  assert.equal(noNumeric.ok, true);
  assert.equal(noNumeric.status, 'no_numeric');
  assert.ok(noNumeric.statusText.includes('未检测到'));
  assert.equal(noNumeric.stats.length, 0);
  assert.ok(noNumeric.charts.length >= 1);
  assert.equal(noNumeric.charts.some((c) => c.id === 'chart-profile-means'), false, '无数值列不得伪造均值图');
  assert.ok(noNumeric.reportMarkdown.includes('未检测到'));

  const single = mod.buildQuickProfile('x,y\n5,10\n');
  assert.equal(single.ok, true);
  assert.equal(single.status, 'insufficient_n');
  assert.ok(single.statusText.includes('样本不足'));
  const sx = single.stats.find((s) => s.variable === 'x');
  assert.ok(sx);
  assert.equal(sx.n, 1);
  assert.equal(sx.stdev, null, '单行不伪造样本标准差');
  assert.ok(single.charts.every((c) => c.sampleSize === 1 && /n\s*=\s*1/.test(c.svg)));

  const allMissing = mod.buildQuickProfile('x,y\n,\n,\n');
  assert.equal(allMissing.ok, true);
  assert.equal(allMissing.status, 'no_numeric');
  assert.equal(allMissing.summary.missingTotal, 4);
  assert.ok(allMissing.statusText.includes('4') || allMissing.statusText.includes('未检测到'));
});

test('T-19B 可导出画像报告：浏览器内生成、含摘要/字段/统计/图表、转义用户输入、无外链/存储', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/quick-profile.js')).href);
  const p = mod.buildQuickProfile('score,hours\n12,3\n15,5\n18,7\n');
  const report = p.reportMarkdown;
  assert.ok(typeof report === 'string' && report.length > 300);
  assert.ok(report.includes('# 本地数据画像报告'));
  assert.ok(report.includes('12 行'.replace('12', '3')), '报告应包含数据规模 3 行');
  assert.ok(report.includes('score') && report.includes('hours'));
  assert.ok(report.includes('16.50') || report.includes('15.00'));
  assert.ok(report.includes('<svg'));
  assert.ok(report.includes('## 4. 确定性内联 SVG 图表'));
  assert.ok(report.includes('不构成证据链研究'));
  assert.ok(report.includes('7 阶段'));
  assert.equal(/localStorage|sessionStorage|fetch\(|XMLHttpRequest|https?:\/\/|@font-face|@import|<script/i.test(report), false, '报告不得含存储/网络/外链/脚本');
  // 用户问题中的 HTML 仅作为文本进入报告
  const qReport = mod.buildReportMarkdown(p, '<img src=x onerror="window.__x=1">学习时间与成绩');
  assert.ok(qReport.includes('&lt;img'));
  assert.equal(qReport.includes('<img'), false);
  assert.equal(/<a\s/i.test(qReport), false);
});

test('T-19B 快速画像增强 UI 集成：摘要/图表/导出按钮、无存储/外链/外部字体、保留原边界文案', () => {
  const app = read('src/ui/app.js');
  assert.ok(app.includes("import { buildQuickProfile, renderQuickProfileExtrasHTML } from './quick-profile.js';"), 'app.js 需导入快速画像模块');
  assert.ok(app.includes('function profileFromCsv('), '保留 profileFromCsv 包装');
  assert.ok(app.includes('buildQuickProfile('), 'profileFromCsv 需调用纯计算模块');
  assert.ok(app.includes('renderQuickProfileExtrasHTML('), '快速画像结果需渲染增强摘要/图表/导出');
  assert.ok(app.includes('data-profile-download'), '需提供可导出画像报告按钮');
  assert.ok(app.includes('downloadTextFile(') && app.includes('reportMarkdown'), '画像报告需在浏览器内生成并下载');
  assert.ok(app.includes('QUICK_RESULT_NOTE'), '原边界说明文案需保留');
  assert.equal(/localStorage|sessionStorage/.test(app), false, '不得引入浏览器存储');
  const quick = read('src/ui/quick-profile.js');
  assert.equal(/localStorage|sessionStorage|indexedDB|document\.cookie/.test(quick), false, '快速画像模块不得写存储');
  assert.equal(/fetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(quick), false, '快速画像模块不得联网');
  assert.equal(/https?:\/\//.test(quick), false, '快速画像模块不得硬编码外链');
  assert.equal(/@font-face|@import/.test(quick), false, '快速画像模块不得引入外部字体');
  const css = read('src/ui/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\.quick-profile-extras\{[^}]*\}/, '缺少快速画像增强样式');
  assert.match(css, /\.qp-actions\{[^}]*flex-wrap:\s*wrap/, '导出按钮区需可换行适配窄屏');
});

test('T-19B 快速画像增强渲染器：可访问名称、转义、无外链/脚本；单文件产物与 release 同步', async (t) => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/quick-profile.js')).href);
  assert.equal(typeof mod.renderQuickProfileExtrasHTML, 'function', '缺少 renderQuickProfileExtrasHTML');
  const p = mod.buildQuickProfile('a,b\n1,2\n3,4\n5,6\n');
  const html = mod.renderQuickProfileExtrasHTML(p);
  for (const needle of ['quick-profile-extras', '画像摘要', '画像图表', 'n = 3', 'data-profile-download="quick-profile-report.md"', 'aria-label="导出画像报告', 'role="status"', 'aria-label="画像图表']) {
    assert.ok(html.includes(needle), `增强渲染缺少：${needle}`);
  }
  assert.equal(/<a\s/i.test(html), false, '不得生成外链');
  assert.equal(/<script/i.test(html), false, '不得生成脚本');
  assert.equal(/<img/i.test(html), false, '不得注入用户 HTML');
  const evil = mod.buildQuickProfile('<b>,x\n1,2\n3,4\n');
  const evilHtml = mod.renderQuickProfileExtrasHTML(evil);
  assert.equal(evilHtml.includes('<b>'), false, 'CSV 字段名需转义');

  const { html: built } = buildToTemp(t);
  for (const needle of ['quick-profile-extras', 'data-profile-download', '导出画像报告', '画像摘要', 'user_provided', 'renderQuickProfileExtrasHTML']) {
    assert.ok(built.includes(needle), `单文件产物缺少 T-19B 结构：${needle}`);
  }
  assert.equal(/localStorage|sessionStorage/.test(built), false, '单文件产物不得引入存储');
  assert.equal(/<a\s[^>]*href=["']https?:/i.test(built), false, '单文件产物不得新增外链');
  assert.equal(/@font-face|@import/.test(built), false, '单文件产物不得引入外部字体');
  for (const needle of ['快速画像（本地 CSV）', '证据链研究（内置演示）', 'QUICK_RESULT_NOTE', '7 阶段']) {
    assert.ok(built.includes(needle) || read('src/ui/app.js').includes(needle), `双入口/边界文案不得回归：${needle}`);
  }
  const release = read('release/study-agent.html');
  assert.equal(createHash('sha256').update(release, 'utf8').digest('hex'), createHash('sha256').update(built, 'utf8').digest('hex'),
    'release/study-agent.html 需与当前源码重建一致');
});
