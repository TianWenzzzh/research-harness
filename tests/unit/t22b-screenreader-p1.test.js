'use strict';
// T-22B 读屏器语义 P1 契约（F-T22-01~07）：
// 只改呈现层；不改契约/导出/回放/路由，不改 tests/redteam、docs/qa、design。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const app = read('src/ui/app.js');
const tpl = read('src/ui/template.html');
const css = read('src/ui/styles.css');
const dossierPreview = read('src/ui/dossier-preview.js');
const quickProfile = read('src/ui/quick-profile.js');

function between(text, startMarker, endMarker) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `未找到区间：${startMarker} .. ${endMarker}`);
  return text.slice(start, end);
}

test('T-22B F-T22-01 工作台 tablist：roving tabindex + Arrow/Home/End 切换并同步面板', () => {
  const wb = between(app, 'function renderWorkbench()', 'function artifactsPanelHTML(');
  assert.ok(wb.includes(`tabindex="\${sel ? '0' : '-1'}"`), '工作台 tab 需 roving tabindex（选中 0、其余 -1）');
  assert.ok(wb.includes('aria-selected="${sel ? \'true\' : \'false\'}"'), '选中态需写 aria-selected');
  assert.ok(wb.includes('aria-controls="wbPanel"'), '工作台 tab 需 aria-controls=wbPanel');
  assert.ok(app.includes('function activateWbTab('), '缺少 activateWbTab 切换函数');
  const bind = between(app, 'function bindEvents()', 'function updateGateConfirmState()');
  assert.match(bind, /classList\.contains\('wb-tab'\)/, '需监听 wb-tab 键盘事件');
  for (const key of ["'ArrowRight'", "'ArrowLeft'", "'Home'", "'End'"]) {
    assert.ok(bind.includes(key), `工作台 tab 键盘需处理 ${key}`);
  }
  const act = between(app, 'function activateWbTab(', 'function renderWorkbench(');
  assert.ok(act.includes('aria-labelledby') || app.includes("panel.setAttribute('aria-labelledby'"), '切换后需同步 tabpanel aria-labelledby');
  assert.ok(act.includes('focus'), '切换后焦点需跟随选中 tab');
});

test('T-22B F-T22-02 证据子视图：完整 tab/tabpanel + roving + 方向键', () => {
  const panel = between(app, 'function evidencePanelHTML()', 'function gatePanelHTML()');
  assert.ok(panel.includes('role="tab"'), '证据子视图保留 tab 语义');
  assert.ok(panel.includes('id="evtab-claims"') && panel.includes('id="evtab-evidences"'), '子 tab 需稳定 id');
  assert.ok(panel.includes('aria-controls="evPanel"'), '子 tab 需 aria-controls 指向 tabpanel');
  assert.ok(panel.includes(`tabindex="\${evView === 'claims' ? '0' : '-1'}"`) && panel.includes(`tabindex="\${evView === 'evidences' ? '0' : '-1'}"`),
    '子 tab 需 roving tabindex');
  assert.ok(panel.includes('role="tabpanel"'), '需提供 tabpanel 容器');
  assert.ok(panel.includes('aria-labelledby="evtab-'), 'tabpanel 需 aria-labelledby 指向选中子 tab');
  assert.ok(app.includes('function activateEvidenceSub('), '缺少 activateEvidenceSub 切换函数');
  const bind = between(app, 'function bindEvents()', 'function updateGateConfirmState()');
  assert.match(bind, /classList\.contains\('sub-tab'\)/, '需监听 sub-tab 键盘事件');
  for (const key of ["'ArrowRight'", "'ArrowLeft'", "'Home'", "'End'"]) {
    assert.ok(bind.includes(key), `子视图键盘需处理 ${key}`);
  }
});

test('T-22B F-T22-03 阶段列表：aria-current=step + 每项可读状态文本', () => {
  const fn = between(app, 'function renderProgress()', 'function renderAlert()');
  assert.ok(fn.includes('aria-current='), '阶段列表需输出 aria-current');
  assert.ok(fn.includes("ariaCurrent = 'step'") || fn.includes('aria-current="step"'), '当前/等待阶段需 aria-current="step"');
  assert.ok(fn.includes('aria-label="'), '阶段 li 需 aria-label 提供可读状态（不能只靠 title）');
  for (const word of ['已完成', '待运行', '等待人工', '当前']) {
    assert.ok(fn.includes(word), `阶段状态文案缺少：${word}`);
  }
  assert.ok(!/title="\$\{esc\(titleText\)\}"/.test(fn), 'title 不得仍是唯一状态来源');
});

test('T-22B F-T22-04 闸门决策按钮：名称含 claim/严重级别/状态/finding id，忽略含人工覆盖语义', () => {
  const fn = between(app, 'function gateDecisionColumnHTML()', 'function gateCardHTML()');
  assert.ok(fn.includes('findingSeverityLabel(f)'), '决策按钮上下文需含严重级别');
  assert.ok(fn.includes('${f.id}') || fn.includes('f.id'), '决策按钮名称需含 finding id');
  assert.ok(fn.includes('${f.claimId}'), '决策按钮名称需含 claim id');
  const actionLine = fn.match(/const actionCtx = [\s\S]*?;/);
  assert.ok(actionLine, '缺少 actionCtx');
  assert.ok(/阻断|建议|findingSeverityLabel/.test(actionLine[0]), 'actionCtx 需含严重级别');
  assert.ok(/待处理|已处理|人工覆盖/.test(fn), '决策按钮名称需含状态');
  assert.ok(/带理由忽略：[\s\S]{0,180}人工覆盖，不算系统通过/.test(fn), '忽略按钮需读出「人工覆盖，不算系统通过」');
});

test('T-22B F-T22-05 同名控件补对象上下文；技术详情/图表技术详情可区分', () => {
  assert.match(app, /function techDetailsHTML\(lines, context\)/, '技术详情需接受上下文参数');
  assert.ok(!/return `<details class="tech-details"><summary>技术详情<\/summary>/.test(app), '技术详情 summary 不得全部同名无上下文');
  assert.ok((app.match(/techDetailsHTML\(\[/g) || []).length >= 10, '应保留原有技术详情调用');
  const techCalls = app.match(/techDetailsHTML\(\[[\s\S]*?\]\)/g) || [];
  const withContext = app.match(/techDetailsHTML\(\[[\s\S]*?\],\s*[`'"][^)]*\)/g) || [];
  assert.ok(withContext.length >= 10, `技术详情调用应传上下文（实际 ${withContext.length}）`);
  for (const label of ['查看证据链（审稿卡）', '查看证据链（发现详情）', '查看证据链（主张）', '查看证据链（工作台）']) {
    assert.ok(app.includes(label), `缺少上下文标签：${label}`);
  }
  assert.ok(app.includes('查看分析产物：'), '查看分析产物需带 claim/复算项上下文');
  assert.ok(app.includes('查看导出清单（完成提示）') || app.includes('查看导出清单：完成提示'), '查看导出清单需区分上下文');
  assert.ok(app.includes('查看导出清单（定稿卡）') || app.includes('查看导出清单：定稿卡'), '查看导出清单需区分上下文');
  assert.ok(/去人工闸门处理' : '查看决定'\}：\$\{f\.id\}/.test(app), '查看决定需带 finding id');
  assert.ok(/在对话流中处理' : '查看决定'\}：\$\{f\.id\}/.test(app), '在对话流中处理需带 finding id');
  assert.ok(app.includes('证据依据（对话流 ${f.id}）') || app.includes('aria-label='), '证据依据需带上下文');
  assert.ok(app.includes('（对话流 ${f.id}）') && app.includes('（工作台 ${f.id}）'), '两处证据依据需区分对话流/工作台');
  assert.ok(dossierPreview.includes('图表技术详情：'), '导出/工作台图表技术详情需带图表标题');
  assert.ok(quickProfile.includes('图表技术详情：'), '快速画像图表技术详情需带图表标题');
});

test('T-22B F-T22-06 live region 去重：闸门单一播报源、完成态不同时播报同一句', () => {
  const railTag = tpl.match(/<div class="gate-rail" id="gateRail"[^>]*>/);
  assert.ok(railTag, '缺少 #gateRail');
  assert.equal(/aria-live/.test(railTag[0]), false, '#gateRail 不得与 #gateAnnouncement 同时作为 live 播报源');
  assert.match(tpl, /<div class="sr-only" id="gateAnnouncement" role="alert" aria-live="assertive" aria-atomic="true"><\/div>/, '闸门保留 #gateAnnouncement 单一 assertive 播报源');
  const alert = between(app, 'function renderAlert()', 'function agentStates()');
  const readyBlock = alert.match(/else if \(view\.uiPhase === 'ready'\) \{[\s\S]*?\}/);
  const doneBlock = alert.match(/else if \(view\.uiPhase === 'done'\) \{[\s\S]*?\}/);
  assert.ok(readyBlock && doneBlock, '缺少 ready/done 告警分支');
  assert.equal(/role="status"/.test(readyBlock[0]), false, 'ready 告警不得与 toast 同时 role=status 播报');
  assert.equal(/role="status"/.test(doneBlock[0]), false, 'done 告警不得与 toast 同时 role=status 播报');
});

test('T-22B F-T22-07 toast 隐藏后移出 AX 树，显示时恢复 role=status', () => {
  const show = between(app, 'function showToast(', 'function hideToast(');
  const hide = between(app, 'function hideToast(', '// ---------------- 运行驱动');
  assert.ok(show.includes('el.hidden = false'), 'showToast 需取消 hidden');
  assert.ok(show.includes("setAttribute('role', 'status')") || show.includes('role="status"'), 'showToast 需恢复 role=status');
  assert.ok(show.includes('aria-hidden') || show.includes('removeAttribute'), 'showToast 需恢复 aria-hidden 状态');
  assert.ok(hide.includes('el.hidden = true'), 'hideToast 需 hidden 移出 AX 树');
  assert.ok(hide.includes("setAttribute('aria-hidden', 'true')") || hide.includes('aria-hidden'), '隐藏时需 aria-hidden');
  assert.ok(hide.includes("removeAttribute('role')"), '隐藏时需移除 role=status');
  assert.ok(/setTimeout\([\s\S]*el\.hidden = true/.test(show), '自动隐藏需在动画后设置 hidden');
  assert.ok(css.includes('.toast{') && css.includes('transition:opacity'), '保留既有 toast 动画过渡');
});
