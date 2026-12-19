'use strict';
// T-19A 应用内研究档案预览：把 T-18B 的确定性内联 SVG 图表、验证摘要、证据来源表
// 渲染到工作台/导出弹窗；数据必须复用运行真值（同一 bundle 的 charts / verificationSummary / evidenceSources），
// 不复制硬编码；不改导出文件内容与哈希；覆盖可访问名称/键盘/无存储/无外链/无外部字体/响应式样式。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { runBuiltInDemo, replayBuiltInDemo } = require('../../src/harness/demo.js');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const fixedClock = () => '2026-12-18T00:00:00.000Z';

function buildToTemp(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t19a-build-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const out = path.join(tmp, 'study-agent.html');
  const summary = JSON.parse(execFileSync(process.execPath, [path.join(root, 'scripts/build.mjs'), '--out', out], {
    cwd: root,
    encoding: 'utf8'
  }));
  return { html: fs.readFileSync(out, 'utf8'), summary };
}

test('T-19A dossier-preview 渲染器：读取传入真值、不硬编码演示数字、转义文本、可访问名称、无外链/脚本', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/ui/dossier-preview.js')).href);
  assert.equal(typeof mod.renderDossierPreviewHTML, 'function', '缺少 renderDossierPreviewHTML');
  const svg = '<svg viewBox="0 0 120 60" role="img" aria-label="合成图表X"><title>合成图表X</title><desc>说明X</desc><text x="4" y="14">n = 42</text></svg>';
  const hash = `sha256:${'a'.repeat(64)}`;
  const html = mod.renderDossierPreviewHTML({
    idPrefix: 't19a',
    charts: [{
      id: 'chart-synthetic-x',
      title: '合成图表X',
      kind: 'correlation_bar',
      description: '说明X：字段 A 与 B',
      dataCategory: 'real_public',
      sampleSize: 42,
      source: '来源X',
      license: 'CC-BY-4.0',
      svg,
      data: { target: 'Y', rows: [{ feature: 'A', r: 0.123 }, { feature: 'B', r: -0.456 }] }
    }],
    verificationSummary: {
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
    },
    evidenceSources: [{
      id: 'ev-syn9',
      title: '证据标题X',
      category: 'real_public',
      categoryLabel: '真实公开',
      quote: '引文<X>&"结束',
      sourceLocator: '第 9 页',
      sourceHash: hash,
      limitations: '局限X',
      source: '来源X',
      license: 'CC-BY-4.0'
    }]
  });
  assert.equal(typeof html, 'string');
  assert.ok(html.length > 200);
  // 真值透传：所有数值/字段来自入参，而非 T-18B 内置演示常量
  for (const needle of ['合成图表X', 'n = 42', '来源X', 'CC-BY-4.0', 'ev-syn9', '引文', '第 9 页', hash, '局限X',
    '7', '9', 'L0–L2', '确定性校验', 'L3/L4', 'consistent', '回放一致', 'session', 'claims', 'provenance', 'analysis']) {
    assert.ok(html.includes(needle), `预览应包含传入真值：${needle}`);
  }
  for (const hard of ['395', 'ev-001', 'ev-004', 'clm-', 'fnd-', 'n = 395']) {
    assert.equal(html.includes(hard), false, `预览不得硬编码演示值：${hard}`);
  }
  // 文本转义，不产生可执行标签或外链
  assert.ok(html.includes('引文&lt;X&gt;&amp;&quot;结束'), '引文需 HTML 转义');
  assert.equal(html.includes('引文<X>'), false, '不得输出未转义用户/证据文本');
  assert.equal(/<a\s/i.test(html), false, '预览不得产生外链 <a>');
  assert.equal(/href=/i.test(html), false, '预览不得带 href 外链');
  assert.equal(/<script/i.test(html), false, '预览不得包含脚本');
  // 内联 SVG 原样复用运行真值
  assert.ok(html.includes(svg), '图表 SVG 需原样复用 bundle 中的字符串');
  // 可访问名称与区域语义
  assert.ok(html.includes('aria-label="研究档案预览"'), '缺少预览区域可访问名称');
  assert.ok(html.includes('aria-labelledby="t19a-'), '预览分区需 aria-labelledby');
  assert.ok(html.includes('role="region"') && html.includes('tabindex="0"'), '表格/滚动区域需键盘可达');
  assert.ok(html.includes('aria-label="证据来源表'), '证据来源表需可访问名称');
  assert.ok(html.includes('<th scope="col">'), '表头需 scope=col');
  // 空数据有明确状态
  const empty = mod.renderDossierPreviewHTML({ charts: [], verificationSummary: null, evidenceSources: [] });
  assert.ok(empty.includes('研究档案预览'));
  for (const label of ['未生成图表', '未提供验证摘要', '未提供证据来源']) {
    assert.ok(empty.includes(label), `空数据应显示明确状态：${label}`);
  }
});

test('T-19A 工作台与导出弹窗复用同一份运行真值（charts / verificationSummary / evidenceSources）', () => {
  const app = read('src/ui/app.js');
  assert.ok(app.includes("import { renderDossierPreviewHTML } from './dossier-preview.js';"), 'app.js 需导入档案预览渲染器');
  const modalStart = app.indexOf('function renderExportModalIfOpen()');
  const modalEnd = app.indexOf('function closeExportModal()', modalStart);
  assert.ok(modalStart >= 0 && modalEnd > modalStart, '缺少 renderExportModalIfOpen 函数区间');
  const modal = app.slice(modalStart, modalEnd);
  for (const field of ['bundle.charts', 'bundle.verificationSummary', 'bundle.evidenceSources']) {
    assert.ok(modal.includes(field), `导出弹窗预览需直接读取 ${field}`);
  }
  assert.ok(modal.includes('renderDossierPreviewHTML('), '导出弹窗需调用档案预览渲染器');
  assert.equal(modal.includes('n = 395'), false, '导出弹窗不得硬编码演示数字');
  assert.equal(modal.includes('>ev-001<'), false, '导出弹窗不得硬编码证据 ID');

  const panelStart = app.indexOf('function artifactsPanelHTML(items)');
  const panelEnd = app.indexOf('function evidenceFullHTML(c)', panelStart);
  assert.ok(panelStart >= 0 && panelEnd > panelStart, '缺少 artifactsPanelHTML 函数区间');
  const panel = app.slice(panelStart, panelEnd);
  assert.ok(panel.includes('renderDossierPreviewHTML('), '工作台档案详情需渲染档案预览');
  for (const field of ['charts', 'verificationSummary', 'evidenceSources']) {
    assert.ok(panel.includes(field), `工作台档案预览需读取 dossier payload.${field}`);
  }
  assert.equal(panel.includes('n = 395'), false, '工作台档案详情不得硬编码演示数字');

  const preview = read('src/ui/dossier-preview.js');
  assert.equal(/localStorage|sessionStorage|indexedDB|document\.cookie/.test(preview), false, '预览渲染器不得写浏览器存储');
  assert.equal(/https?:\/\//.test(preview), false, '预览渲染器不得硬编码外链');
  assert.equal(/@font-face|@import/.test(preview), false, '预览渲染器不得引入外部字体');
});

test('T-19A 样式契约：预览图表/表格响应式、可滚动容器、无外部字体', () => {
  const css = read('src/ui/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\.dossier-preview\{[^}]*\}/, '缺少 .dossier-preview 样式');
  assert.match(css, /\.dossier-chart-scroll\{[^}]*overflow-x:\s*auto/, '图表容器需可横向滚动');
  assert.match(css, /\.dossier-chart-scroll svg\{[^}]*max-width:\s*none[^}]*width:\s*auto/, '图表 SVG 需保持自然尺寸（窄屏真实横向滚动，不缩小文字）');
  assert.match(css, /\.dossier-table-wrap\{[^}]*overflow-x:\s*auto/, '证据来源表容器需可横向滚动');
  assert.equal(/@font-face|@import/.test(css), false, '不得引入外部字体/样式');
});

test('T-19A 导出文件内容与哈希不回归、回放一致', () => {
  const result = runBuiltInDemo({ root, clock: fixedClock });
  const mdHash = createHash('sha256').update(result.markdown, 'utf8').digest('hex');
  const bundleHash = createHash('sha256').update(`${JSON.stringify(result.bundle, null, 2)}\n`, 'utf8').digest('hex');
  // T-24B：override 说明行统一为「人工覆盖，不算系统通过（override 标记为 `overridden`，不伪装成系统通过）」后，确定性导出内容哈希同步更新（仍锁定精确哈希）；bundle 未变。
  assert.equal(mdHash, 'f55c107f8fc2c2b4a4b4da83c3a68ff2fe6e25fe15b241798e34a89027d9248a', 'research-dossier.md 内容哈希不得变化');
  assert.equal(bundleHash, '05571bf1d6d2e9c0fec83bdc700db15fd099aad62daafa1ac1461bb633bfd3be', 'run-bundle.json 内容哈希不得变化');
  assert.deepEqual(Object.keys(result.files).sort(), ['research-dossier.md', 'run-bundle.json']);
  const replayed = replayBuiltInDemo({ root, original: result.snapshot, clock: fixedClock });
  assert.equal(replayed.comparison.consistent, true);
  const app = read('src/ui/app.js');
  const dlStart = app.indexOf('function handleDownload(name)');
  const dlEnd = app.indexOf('// ---------------- 回放', dlStart);
  const dl = app.slice(dlStart, dlEnd);
  assert.ok(dl.includes("downloadTextFile('research-dossier.md', data.markdown"), 'Markdown 下载内容保持原样');
  assert.ok(dl.includes("downloadTextFile('run-bundle.json', `${JSON.stringify(data.bundle, null, 2)}\\n`"), 'RunBundle 下载内容保持原样');
});

test('T-19A 单文件产物：包含预览结构且无存储/外链/外部字体；路由与双入口保留', (t) => {
  const { html } = buildToTemp(t);
  for (const needle of [
    'dossier-preview', '研究档案预览', 'dossier-chart-scroll', 'dossier-table-wrap',
    'renderDossierPreviewHTML', 'aria-label="证据来源表', 'scope="col"'
  ]) {
    assert.ok(html.includes(needle), `单文件产物缺少 T-19A 结构：${needle}`);
  }
  assert.equal(/localStorage|sessionStorage/.test(html), false, '不得引入浏览器存储');
  assert.equal(/<a\s[^>]*href=["']https?:/i.test(html), false, '不得新增外链');
  assert.equal(/@font-face|@import/.test(html), false, '不得引入外部字体/样式');
  for (const needle of ['快速画像（本地 CSV）', '证据链研究（内置演示）', 'routeQuestion', 'data-quick-profile', 'data-load-demo']) {
    assert.ok(html.includes(needle), `路由/双入口结构不得回归：${needle}`);
  }
  const release = read('release/study-agent.html');
  assert.equal(createHash('sha256').update(release, 'utf8').digest('hex'), createHash('sha256').update(html, 'utf8').digest('hex'),
    'release/study-agent.html 需与当前源码重建一致');
});
