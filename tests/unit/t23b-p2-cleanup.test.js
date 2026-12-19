'use strict';
// T-23B P2 清理契约（12 项 P2 + 1 观察项）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { runBuiltInDemo } = require('../../src/harness/demo.js');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const app = read('src/ui/app.js');
const tpl = read('src/ui/template.html');
const css = read('src/ui/styles.css');
const fixedClock = () => '2026-12-18T00:00:00.000Z';

test('T-23B F-T22-01/02/13 live：闸门完成后清空旧播报、进度 polite live、暂停 toast 清理', () => {
  assert.ok(/function renderProgress\(\)[\s\S]*gateAnnouncement[\s\S]*textContent\s*=\s*''/.test(app), 'ready/done/idle 需清空 #gateAnnouncement 旧断言');
  assert.match(tpl, /<span class="ps" id="progressText"[^>]*aria-live="polite"[^>]*>0 \/ 7 完成<\/span>/, '#progressText 需 polite live');
  const start = app.slice(app.indexOf('function startOrResumeRun()'), app.indexOf('function pauseRun()'));
  assert.ok(/if \(view\.uiPhase === 'paused'\) \{[\s\S]*hideToast\(\)/.test(start), '继续运行前需清理暂停 toast 与定时器');
  assert.ok(/function enterBlocked\(\)[\s\S]*hideToast\(\)/.test(app), '进入闸门需清理暂停 toast');
});

test('T-23B F-T22-03 表格语义：分析卡与快速画像两表 aria-label + th scope=col', async () => {
  const { buildQuickProfile, renderQuickProfileExtrasHTML } = await import(pathToFileURL(path.join(root, 'src/ui/quick-profile.js')).href);
  assert.match(app, /<table class="stat-table" aria-label="分析结果与描述统计">[\s\S]{0,200}<th scope="col">指标<\/th><th scope="col">数值<\/th><th scope="col">样本量 \/ 说明<\/th>/, '分析卡表需 aria-label 与 th scope');
  assert.match(app, /<table class="stat-table" aria-label="字段概览表">[\s\S]{0,200}<th scope="col">列名<\/th>/, '快速画像字段概览表需 aria-label 与 th scope');
  assert.match(app, /<table class="stat-table" aria-label="描述统计表">[\s\S]{0,240}<th scope="col">数值列<\/th>/, '快速画像描述统计表需 aria-label 与 th scope');
  const html = renderQuickProfileExtrasHTML(buildQuickProfile('a,b\n1,2\n3,4\n'));
  const tables = html.match(/<table[\s\S]*?<\/table>/g) || [];
  assert.ok(tables.length >= 1, '快速画像增强区应含等价数据表');
  for (const t of tables) {
    assert.ok(/aria-label="[^"]+"/.test(t), '快速画像增强表需 aria-label');
    const ths = t.match(/<th\b[^>]*>/g) || [];
    assert.ok(ths.length > 0 && ths.every((th) => /scope="col"/.test(th)), '快速画像增强表 th 需 scope=col');
  }
});

test('T-23B F-T22-04/10 图表真实数据要点 + 等价表 + 草稿标题降级（导出 Markdown）', () => {
  const r = runBuiltInDemo({ root, clock: fixedClock });
  const md = r.markdown;
  const lines = md.split('\n');
  const headings = lines.map((l, i) => { const m = l.match(/^(#{1,6}) (.*)$/); return m ? { level: m[1].length, text: m[2].trim(), line: i + 1 } : null; }).filter(Boolean);
  assert.equal(headings.filter((h) => h.level === 1).length, 1, '导出 Markdown 只能有 1 个 h1');
  const counts = {};
  for (const h of headings) counts[h.text] = (counts[h.text] || 0) + 1;
  assert.deepEqual(Object.entries(counts).filter(([, n]) => n > 1), [], '导出 Markdown 不得有重复标题');
  for (let i = 1; i < headings.length; i++) assert.ok(headings[i].level <= headings[i - 1].level + 1, `标题向下跳级：${headings[i - 1].text} -> ${headings[i].text}`);
  const draftSection = md.slice(md.indexOf('## 6.'), md.indexOf('## 7.'));
  assert.ok(/### 草稿 · 研究备忘：影响高中生数学成绩的关键因素/.test(draftSection), '草稿 h1 需降级并加草稿前缀');
  assert.ok(!/^# 研究备忘：/m.test(md), '草稿不得保留 h1');
  assert.ok(draftSection.includes('主张台账') && new Set(draftSection.match(/clm-\d{3}/g) || []).size >= 12, '草稿内容与 12 个 claim id 不得丢失');
  const analysis = r.snapshot.artifacts.find((a) => a.type === 'analysis').payload;
  const realR = Object.values(analysis.correlations).map((c) => c.r.toFixed(3));
  const realMeans = [];
  for (const g of Object.values(analysis.groupComparisons || {})) {
    for (const gr of Object.values(g.groups || {})) if (typeof gr.mean === 'number') realMeans.push(gr.mean.toFixed(2));
  }
  const chartSections = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^### G3 /.test(lines[i])) continue;
    let end = lines.length;
    for (let j = i + 1; j < lines.length; j++) if (/^#{2,3} /.test(lines[j])) { end = j; break; }
    chartSections.push(lines.slice(i, end).join('\n'));
  }
  assert.equal(chartSections.length, 2, '应有两个 G3 图表章节');
  for (const body of chartSections) {
    assert.ok(/<desc>[^<]*(r = -?\d+\.\d{3}|均值 = \d+\.\d{2})/.test(body), 'SVG desc 需含真实数据要点');
    assert.ok(/\n\|[^\n]*\|\n\|[\s:|-]+\|/.test(body), 'Markdown 图表章节需等价数据表');
    assert.ok([...realR, ...realMeans].some((x) => body.includes(x)), '图表数据表/描述需使用真实分析数值');
  }
});

test('T-23B F-T22-05/06/07/08/09 呈现语义：skip link、表单错误、闸门技术说明、resizer、禁用原因', () => {
  assert.match(tpl, /<body[^>]*>\s*<a class="skip-link" href="#stream">跳到主内容<\/a>/, 'body 开头需 skip link 指向 #stream');
  assert.match(tpl, /<main class="stream" id="stream"[^>]*tabindex="-1"/, '#stream 需可编程聚焦');
  assert.match(css, /\.skip-link:focus\{[^}]*outline/, 'skip link 聚焦需可见轮廓');
  assert.ok(app.includes("e.preventDefault();") && app.includes("document.querySelector('.skip-link')"), 'skip link 需拦截点击并聚焦 #stream');
  assert.ok(app.includes('skipLink.addEventListener'), 'skip link 需绑定点击/Enter 激活');

  assert.ok(app.includes('id="newFormError" role="alert"'), '表单错误节点需稳定 id 与 role=alert');
  assert.ok(app.includes('newModalErrorField'), '需记录错误字段以设置 aria-invalid/aria-describedby');
  assert.ok(app.includes('aria-invalid="true"'), '错误字段需 aria-invalid=true');
  assert.ok(app.includes('aria-describedby="newFormError"'), '错误字段需 aria-describedby 指向错误节点');

  assert.match(tpl, /<span class="sr-only" id="gateTechDesc">[^<]*(HUMAN_GATE|人工闸门)[^<]*<\/span>/, '需提供 sr-only 闸门技术说明节点');
  assert.match(tpl, /<div class="gate-rail" id="gateRail"[^>]*aria-describedby="gateTechDesc"/, 'gateRail 需 aria-describedby');
  assert.ok(app.includes('aria-describedby="gateTechDesc"'), '.role 需 aria-describedby 指向技术说明');

  assert.match(tpl, /id="wbResizer"[^>]*aria-valuetext="348 像素"/, 'resizer 初始需 aria-valuetext');
  assert.ok(app.includes("resizer.setAttribute('aria-valuetext', `${view.wbWidth} 像素`)"), 'resizer aria-valuetext 需随宽度同步');

  assert.match(tpl, /id="pauseReason"[^>]*class="sr-only"|class="sr-only" id="pauseReason"/, '需提供暂停禁用原因 sr-only 节点');
  assert.match(tpl, /id="stepReason"[^>]*class="sr-only"|class="sr-only" id="stepReason"/, '需提供单步禁用原因 sr-only 节点');
  assert.ok(app.includes("pause.setAttribute('aria-describedby', 'pauseReason')"), '暂停禁用时需 aria-describedby 指向原因');
  assert.ok(app.includes("step.setAttribute('aria-describedby', 'stepReason')"), '单步禁用时需 aria-describedby 指向原因');
});

test('T-23B F-T22-11/12 主张名称与 finding-head 名称去重', () => {
  assert.ok(app.includes('function claimSummaryText('), '需提供主张摘要函数');
  const fn = app.slice(app.indexOf('function claimAriaLabel('), app.indexOf('function verificationLabel('));
  assert.ok(fn.includes('claimSummaryText'), 'claimAriaLabel 需使用截断摘要');
  assert.ok(fn.includes('主张 ${c.id}：'), '主张名称保留 claim ID 前缀');
  assert.ok(fn.includes('证据卡 ${ev} 张；复算值 ${nr} 项；审稿发现 ${fd} 条'), '主张名称保留状态/计数尾缀');
  assert.ok(app.includes('claimSummaryText(c)') || app.includes('claimSummaryHTML'), '可见主张摘要需与 aria-label 一致以保持 Label in Name');
  assert.ok(app.includes('function findingHeadStatusLabel('), '需提供 finding-head 状态去重函数');
  const head = app.slice(app.indexOf('function findingBlockHTML('), app.indexOf('function gateClaimEvidenceHTML('));
  assert.ok(head.includes('findingHeadStatusLabel(f)'), 'finding-head aria-label 需使用去重状态');
  assert.ok(!head.includes('${findingSeverityLabel(f)} · ${catLabel} · ${info.label}'), 'finding-head 不得同时拼严重级别与含严重级别的状态标签');
});
