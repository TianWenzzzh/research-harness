'use strict';
// T-18A 三栏闸门收尾 / 键盘与焦点 / 移动抽屉 focus trap / 可访问名称契约测试。
// 仅做源码与单文件产物静态契约；真实 Chrome 640/320 键盘与焦点行为见 scripts/release_smoke.mjs。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

function buildToTemp(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t18a-build-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const out = path.join(tmp, 'study-agent.html');
  const summary = JSON.parse(execFileSync(process.execPath, [path.join(root, 'scripts/build.mjs'), '--out', out], { cwd: root, encoding: 'utf8' }));
  return { html: fs.readFileSync(out, 'utf8'), summary };
}

test('T-18A 移动抽屉开关：☰ 具备 aria-expanded/aria-controls，侧栏有关闭按钮与可访问名称', () => {
  const tpl = read('src/ui/template.html');
  assert.match(tpl, /id="btnMobileAgents"[^>]*aria-expanded="false"[^>]*aria-controls="sidebar"/, '☰ 入口需 aria-expanded=false + aria-controls=sidebar');
  assert.match(tpl, /id="btnMobileAgents"[^>]*aria-label="打开 Agent 列表与导航"/, '☰ 入口初始可访问名称保留');
  assert.match(tpl, /id="sidebar"[^>]*aria-label="导航与科研 Agent 列表"/, '侧栏需可读名称');
  assert.match(tpl, /id="btnSideClose"[^>]*aria-label="关闭 Agent 列表与导航"/, '移动侧栏需可访问的关闭按钮');
  assert.match(tpl, /id="btnSideClose"[^>]*>[\s\S]{0,400}<svg class="ico"[^>]*aria-hidden="true"[^>]*focusable="false"/, '侧栏关闭按钮需使用内联 SVG 图标');
  const app = read('src/ui/app.js');
  assert.ok(app.includes("aria-label', agentsOpen ? '关闭 Agent 列表与导航' : '打开 Agent 列表与导航"), '☰ 名称需随展开状态切换');
  assert.ok(app.includes("menuBtn.setAttribute('aria-expanded', String(agentsOpen))"), '☰ aria-expanded 需随抽屉状态同步');
  assert.ok(app.includes("$('#btnSideClose').addEventListener('click'"), '侧栏关闭按钮需绑定关闭事件');
  const css = stripComments(read('src/ui/styles.css'));
  assert.match(css, /\.side-close\{[^}]*display:\s*none/, '侧栏关闭按钮桌面默认隐藏');
  assert.match(css, /@media \(max-width:1023px\)\{[\s\S]*?\.side-close\{[^}]*display:\s*inline-flex/, '≤1023 显示侧栏关闭按钮');
});

test('T-18A 移动抽屉完整 focus trap、初始焦点与关闭焦点返回', () => {
  const app = read('src/ui/app.js');
  assert.ok(app.includes('function getFocusable(container)'), '缺少统一可聚焦元素收集函数');
  assert.ok(app.includes('function trapTabKey(container, e)'), '缺少统一 Tab 循环 trap');
  assert.ok(app.includes('function setDrawerTabOrder(container, tabbable)'), '缺少关闭抽屉移出 Tab 顺序的辅助函数');
  assert.ok(app.includes('function syncDrawerAccessibility()'), '缺少抽屉可访问性同步函数');
  assert.ok(app.includes('function restoreDrawerFocus(which)'), '缺少抽屉关闭焦点返回函数');
  assert.ok(app.includes('function openMobileDrawer(kind, triggerEl)'), 'openMobileDrawer 需记录触发元素');
  assert.ok(app.includes("trapTabKey($('#workbench'), e)"), '移动工作台抽屉打开时 Tab 需在抽屉内循环');
  assert.ok(app.includes("trapTabKey($('#sidebar'), e)"), '移动侧栏抽屉打开时 Tab 需在侧栏内循环');
  assert.ok(app.includes("focusInDrawer($('#workbench'), $('#btnWbClose'))"), '工作台抽屉打开后焦点移至关闭按钮');
  assert.ok(app.includes("focusInDrawer($('#sidebar'), $('#btnSideClose'))"), '侧栏抽屉打开后焦点移至关闭按钮');
  assert.ok(app.includes('mobileWbReturnFocus') && app.includes('mobileAgentsReturnFocus'), '需记录两类抽屉的焦点返回目标');
  assert.ok(app.includes('setDrawerTabOrder(sidebar,') && app.includes('setDrawerTabOrder(workbench,'), '关闭的抽屉需移出 Tab 顺序');
  assert.ok(app.includes("$('#sidebar').classList.toggle('open', mobile && view.mobileAgentsOpen)"), '侧栏 open 类保留');
  assert.ok(app.includes('restoreDrawerFocus('), '关闭抽屉需返回焦点');
});

test('T-18A 闸门键盘：Esc/取消焦点返回触发按钮，提交/接受后焦点落到下一决定或定稿导出', () => {
  const app = read('src/ui/app.js');
  assert.ok(app.includes('function closeGateForm()'), '缺少闸门表单关闭与焦点返回函数');
  assert.ok(app.includes('function focusGateNext()'), '缺少决定后焦点落点函数');
  assert.ok(app.includes('gateFormTrigger'), '需记录闸门表单触发动作以返回焦点');
  assert.ok(app.includes("const trigger = view.gateFormTrigger;"), 'closeGateForm 需读取触发动作');
  assert.ok(app.includes("[data-gate-action=\"${trigger.action}\"][data-finding=\"${trigger.findingId}\"]"), '焦点返回目标需匹配原触发按钮');
  assert.ok(app.includes("if (view.gateForm) { closeGateForm(); return; }"), 'Esc 关闭闸门表单需走 closeGateForm');
  assert.ok(app.includes("if (target.hasAttribute('data-gate-cancel')) {"), '取消按钮需走 closeGateForm');
  assert.ok(app.includes('focusGateNext();'), '接受/确认后需移动焦点');
  assert.ok(app.includes("const head = document.querySelector(`#gateCard .finding[data-finding=\"${fid}\"] .finding-head`);"), '展开/收起 finding 后需保持 finding 头焦点');
});

test('T-18A 可访问名称补测：闸门动作按钮含上下文、表单描述关联、无空名可见控件', (t) => {
  const app = read('src/ui/app.js');
  assert.ok(app.includes('aria-label="${esc(`接受修改：${actionCtx}`)}"'), '接受修改按钮需带类别/主张/严重级别/状态上下文可访问名称');
  assert.ok(app.includes('aria-label="${esc(`手动改写：${actionCtx}`)}"'), '手动改写按钮需带上下文可访问名称');
  assert.ok(app.includes('aria-label="${esc(`带理由忽略：${actionCtx} · 人工覆盖，不算系统通过`)}"'), '带理由忽略按钮需带上下文与人工覆盖语义');
  assert.ok(app.includes('id="gateText" spellcheck="false" aria-describedby="gateHint"'), '忽略/改写输入框需关联提示说明');
  assert.ok(app.includes("const actionCtx = `${findingSeverityLabel(f)} · ${cat}${f.claimId ? `（${f.claimId}）` : ''} · ${f.id} · ${actionStatus}`;"), '动作上下文需含严重级别、类别、主张 ID、finding ID 与状态');
  const { html, summary } = buildToTemp(t);
  for (const needle of ['id="btnSideClose"', 'aria-controls="sidebar"', '关闭 Agent 列表与导航', 'aria-describedby="gateHint"', '接受修改：', '手动改写：', '带理由忽略：']) {
    assert.ok(html.includes(needle), `单文件产物缺少 T-18A 结构/名称：${needle}`);
  }
  assert.equal(/localStorage|sessionStorage/.test(html), false, '不得引入浏览器存储');
  assert.equal(/<a\s[^>]*href=["']https?:/i.test(html), false, '不得新增外链');
  const release = read('release/study-agent.html');
  assert.equal(createHash('sha256').update(release, 'utf8').digest('hex'), summary.sha256, 'release/study-agent.html 需与源码重建一致');
});
