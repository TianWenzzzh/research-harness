'use strict';
// T-21B 契约测试（F-T21-01/02/05/06/08）：
// 1) 导出/快速画像/新建研究模态打开时隔离 #app（inert + aria-hidden），关闭恢复；
// 2) 键盘启动内置演示进入闸门后焦点落在可见的闸门标题/首条 blocker，Tab 顺序连贯；
// 3) clm-012 降级为待验证假设后文案与真实挂接产物/复算值一致且保留原主题；
// 4) p 值格式统一为「p < 0.0001 / p = 0.xxxx」且草稿与 §5 表格阈值一致，数值来自实际统计；
// 5) 验证级别按真实回放状态条件化，空态 §8 有占位。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { runBuiltInDemo } = require('../../src/harness/demo.js');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const fixedClock = () => '2026-12-18T00:00:00.000Z';

test('T-21B F-T21-01 模态打开隔离 #app（inert + aria-hidden），关闭恢复', () => {
  const app = read('src/ui/app.js');
  const tpl = read('src/ui/template.html');
  assert.ok(tpl.includes('<div class="app wb-closed" id="app">'), '模板应保留 #app 容器');
  assert.equal(/<div[^>]*id="app"[^>]*\binert\b/.test(tpl), false, '#app 初始不应预先 inert');
  assert.equal(/<div[^>]*id="app"[^>]*aria-hidden=/.test(tpl), false, '#app 初始不应预先 aria-hidden');
  assert.ok(tpl.indexOf('id="exportModal"') > tpl.indexOf('id="app"') && tpl.indexOf('id="newModal"') > tpl.indexOf('id="app"'),
    '模态容器需位于 #app 之外（兄弟节点）才能安全隔离背景');
  const m = app.match(/function syncModalBackgroundIsolation\(\) \{[\s\S]*?\n\}/);
  assert.ok(m, '缺少模态背景隔离同步函数 syncModalBackgroundIsolation');
  const fn = m[0];
  assert.ok(fn.includes("setAttribute('inert'") || fn.includes('setAttribute("inert"'), '打开模态需给 #app 设置 inert');
  assert.match(fn, /setAttribute\(\s*['"]aria-hidden['"]\s*,\s*['"]true['"]\s*\)/, '打开模态需给 #app 设置 aria-hidden=true');
  assert.match(fn, /removeAttribute\(\s*['"]inert['"]\s*\)/, '关闭模态需移除 #app 的 inert');
  assert.match(fn, /removeAttribute\(\s*['"]aria-hidden['"]\s*\)|setAttribute\(\s*['"]aria-hidden['"]/, '关闭模态需恢复 #app 原 aria-hidden 状态');
  for (const name of ['openExportModal', 'closeExportModal', 'openNewModal', 'closeNewModal']) {
    const start = app.indexOf(`function ${name}(`);
    assert.ok(start >= 0, `缺少 ${name}`);
    const nextFn = app.indexOf('\nfunction ', start + 10);
    const body = app.slice(start, nextFn > start ? nextFn : app.length);
    assert.ok(body.includes('syncModalBackgroundIsolation()'), `${name} 需同步模态背景隔离`);
  }
});

test('T-21B F-T21-02 键盘启动进入闸门后焦点落点可见且 Tab 顺延在闸门内', () => {
  const app = read('src/ui/app.js');
  const css = read('src/ui/styles.css');
  assert.match(app, /id="gateTitle"[^>]*tabindex="-1"/, '闸门标题需可编程聚焦（id=gateTitle + tabindex=-1）');
  assert.match(css, /#gateTitle:focus\{[^}]*outline\s*:\s*2px solid/, '#gateTitle 聚焦时需有可见焦点环');
  const start = app.indexOf('function enterBlocked()');
  const end = app.indexOf('function advanceOneStep()', start);
  assert.ok(start >= 0 && end > start, '缺少 enterBlocked 区间');
  const fn = app.slice(start, end);
  assert.ok(fn.includes('focusGateEntry()'), '进入闸门渲染后需调用 focusGateEntry 移焦');
  const helper = app.match(/function focusGateEntry\(\) \{[\s\S]*?\n\}/);
  assert.ok(helper, '缺少 focusGateEntry 函数');
  assert.ok(helper[0].includes('gateTitle'), 'focusGateEntry 需优先聚焦闸门标题');
  assert.ok(helper[0].includes('.finding-head'), 'focusGateEntry 需在标题不可用时回退到首条 blocker');
});

test('T-21B F-T21-05 clm-012 文案与真实挂接产物/复算值一致且保留原主题「家庭支持」', () => {
  const result = runBuiltInDemo({ root, clock: fixedClock });
  const claim = result.snapshot.claims.find((c) => c.id === 'clm-012');
  assert.ok(claim, '缺少 clm-012');
  assert.equal(claim.claimType, 'hypothesis', '降级后仍应为待验证假设');
  assert.equal(claim.verification, 'needs_evidence', '降级后核验状态语义不变');
  assert.equal(claim.section, 'open_questions', '降级后仍归入待验证假设章节');
  assert.ok(claim.artifactIds.includes('art-analysis-v1'), '真实挂接的分析产物不应被改语义');
  const study = result.snapshot.artifacts
    .find((a) => a.type === 'analysis').payload.correlations.studytime;
  assert.ok(study && study.status === 'ok');
  const refR = claim.numberRefs.find((n) => n.name === 'correlations.studytime.r');
  const refN = claim.numberRefs.find((n) => n.name === 'correlations.studytime.n');
  assert.ok(refR && refN, '真实 studytime numberRefs 应保留');
  assert.equal(refR.value, study.r);
  assert.equal(refN.value, study.n);
  assert.ok(claim.text.includes('家庭支持'), '文案不应丢失原主题「家庭支持」');
  assert.ok(claim.text.includes('原主张 clm-012'), '保留原主张 ID 以便追溯');
  assert.equal(claim.text.includes('没有证据卡或分析产物支持'), false, '不得与已挂接分析产物/复算值矛盾');
  assert.ok(claim.text.includes('studytime'), '应说明真实挂接的复算关联特征');
  assert.ok(claim.text.includes(study.r.toFixed(3)), '应引用实际计算出的相关系数');
  assert.ok(claim.text.includes(String(study.n)), '应引用实际样本量 n');
  assert.ok(result.markdown.includes(claim.text), '导出档案应包含修正后的真实文案');
});

test('T-21B F-T21-06 p 值格式统一、阈值一致且数值来自实际计算', () => {
  const result = runBuiltInDemo({ root, clock: fixedClock });
  const analysis = result.snapshot.artifacts.find((a) => a.type === 'analysis').payload;
  const draft = result.snapshot.artifacts.find((a) => a.type === 'draft').payload.markdown;
  assert.equal(result.markdown.includes('p = <'), false, '导出档案不得出现 p = < 格式错误');
  assert.equal(draft.includes('p = <'), false, '草稿不得出现 p = < 格式错误');
  for (const feature of ['G2', 'failures']) {
    const p = analysis.correlations[feature].pValue;
    assert.ok(p < 0.0001, `${feature} 实际 p 值应小于 0.0001`);
    assert.ok(draft.includes(`双侧 p < 0.0001`), '草稿应统一使用 p < 0.0001 表述');
    assert.match(result.markdown, new RegExp(`\\| ${feature} \\| [^|]+ \\| < 0\\.0001 \\|`), `§5 表格 ${feature} 阈值应与草稿一致`);
  }
  const sp = analysis.correlations.studytime.pValue;
  const spText = sp.toFixed(4);
  assert.ok(draft.includes(`双侧 p = ${spText}`), '未达阈值的 p 值应保留实际计算值');
  assert.match(result.markdown, new RegExp(`\\| studytime \\| [^|]+ \\| ${spText} \\|`), '§5 表格应保留实际 p 值');
  const app = read('src/ui/app.js');
  assert.equal(/p = \$\{esc\(fmtP/.test(app), false, 'UI 统计表不得渲染 p = < 格式');
});

test('T-21B F-T21-08 验证级别按真实回放状态条件化，空态 §8 有占位', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/harness/dossier-content.js')).href);
  const noReplay = mod.buildVerificationSummary({ evidenceCards: [], claims: [], findings: [], decisions: [], reports: null });
  assert.equal(noReplay.replay.status, 'not_checked');
  assert.equal(noReplay.verificationLevelLabel.includes('+ 同环境回放'), false, '未回放时不得宣称同环境回放');
  assert.ok(noReplay.verificationLevelLabel.includes('未回放'), '未回放时应明确标注未回放');
  const consistent = mod.buildVerificationSummary({
    reports: { replay: { status: 'consistent', mode: 'same_environment' } }
  });
  assert.equal(consistent.verificationLevelLabel, 'L0–L2 确定性校验 + 同环境回放', '回放一致时保留既有表述');
  const inconsistent = mod.buildVerificationSummary({
    reports: { replay: { status: 'inconsistent', mode: 'same_environment' } }
  });
  assert.equal(inconsistent.verificationLevelLabel.includes('确定性校验 + 同环境回放'), false, '回放不一致时不得写成一致表述');
  assert.ok(inconsistent.verificationLevelLabel.includes('不一致'), '回放不一致时应如实标注');

  const { renderDossierMarkdown, buildRunBundle } = await import(pathToFileURL(path.join(root, 'src/harness/export.js')).href);
  const minimalBundle = buildRunBundle({
    mission: { title: '空态测试', question: '空态', scope: [], nonGoals: [], deliverable: '—' },
    sessionEvents: [],
    workspace: { list: () => [], artifactHashes: () => ({}) },
    engineVersion: 'test@0.0.1'
  });
  assert.equal(minimalBundle.verificationSummary.replay.status, 'not_checked');
  assert.equal(minimalBundle.verificationSummary.verificationLevelLabel.includes('+ 同环境回放'), false);
  const md = renderDossierMarkdown(minimalBundle);
  assert.ok(md.includes('## 8. 已知局限\n\n（无已知局限）'), '§8 空态需有占位说明');
  assert.ok(md.includes('验证级别：L0–L2 确定性校验（未回放）'), '§11 验证级别需按未回放状态条件化');
  assert.ok(md.includes('回放状态：not_checked（未回放'), '§11 回放状态应与验证级别一致');
  assert.equal(md.includes('验证级别：L0–L2 确定性校验 + 同环境回放'), false, '未回放 bundle 不得写同环境回放');
});
