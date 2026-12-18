'use strict';
// T-18C 修复契约测试：
// C1：关闭态抽屉容器本身不得成为可聚焦滚动区（inert + tabindex=-1），避免 150% 缩放下首个 Tab 落到离屏 aside#sidebar；
// 同时导出弹窗技术详情清单补齐 charts / verificationSummary / evidenceSources（T-18B 遗漏）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('T-18C C1 关闭态抽屉：setDrawerTabOrder 同时处理容器 inert 与容器 tabindex，且保留 T-18A 开关调用', () => {
  const app = read('src/ui/app.js');
  const m = app.match(/function setDrawerTabOrder\(container, tabbable\) \{[\s\S]*?\n\}/);
  assert.ok(m, '缺少 setDrawerTabOrder 函数');
  const fn = m[0];
  assert.match(fn, /setAttribute\(['"]inert['"]/, '关闭态抽屉容器需设置 inert，阻止离屏滚动区进入 Tab 顺序');
  assert.match(fn, /removeAttribute\(['"]inert['"]\)/, '打开态抽屉容器需移除 inert');
  assert.ok(fn.includes('[container,'), '容器本身需纳入 tabindex 管理（防止 overflow 滚动区成为可聚焦元素）');
  assert.ok(app.includes("setDrawerTabOrder(sidebar, !mobile || view.mobileAgentsOpen)"), '侧栏开关仍需按移动端开合状态同步 Tab 顺序');
  assert.ok(app.includes("setDrawerTabOrder(workbench, !mobile ? view.wbOpen : view.mobileWbOpen)"), '工作台开关仍需按开合状态同步 Tab 顺序');
  assert.ok(app.includes("setDrawerTabOrder($('#workbench'), !isMobile() ? view.wbOpen : view.mobileWbOpen)"), '工作台渲染后仍需同步 Tab 顺序');
});

test('T-18C C2 导出弹窗：内容区独立滚动、底部动作栏固定在视口内', () => {
  const app = read('src/ui/app.js');
  const css = read('src/ui/styles.css');
  const start = app.indexOf('function renderExportModalIfOpen()');
  const end = app.indexOf('function closeExportModal()', start);
  assert.ok(start >= 0 && end > start, '缺少 renderExportModalIfOpen 函数区间');
  const modal = app.slice(start, end);
  assert.ok(modal.includes('class="modal-body"'), '导出弹窗需包含独立可滚动内容区 .modal-body');
  assert.ok(modal.indexOf('class="modal-body"') < modal.indexOf('class="modal-foot"'), '底部动作栏应位于内容区之外');
  assert.match(css, /#exportModal \.modal\{[^}]*display:\s*flex[^}]*flex-direction:\s*column[^}]*overflow:\s*hidden/);
  assert.match(css, /#exportModal \.modal-body\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/);
  assert.match(css, /#exportModal \.modal-foot\{[^}]*flex:\s*none/);
});

test('T-18C F1 新建研究关闭焦点：移动侧栏入口回退到 #btnMobileAgents，其他入口回退 #btnNew', () => {
  const app = read('src/ui/app.js');
  const start = app.indexOf('function closeNewModal()');
  const end = app.indexOf('function renderNewModal()', start);
  assert.ok(start >= 0 && end > start, '缺少 closeNewModal 函数区间');
  const fn = app.slice(start, end);
  assert.ok(fn.includes('btnMobileAgents'), '移动侧栏打开的新建研究弹窗关闭后需回退到 #btnMobileAgents');
  assert.ok(fn.includes('isVisibleFocusable'), '关闭焦点前需检查目标可见可聚焦，避免对 inert 内元素 focus 失败');
  assert.ok(fn.includes("closest('#sidebar')") || fn.includes('closest("#sidebar")'), '需识别弹窗是否由侧栏入口打开');
});

test('T-18B 导出弹窗技术详情清单包含 charts / verificationSummary / evidenceSources', () => {
  const app = read('src/ui/app.js');
  const start = app.indexOf('function renderExportModalIfOpen()');
  const end = app.indexOf('function closeExportModal()', start);
  assert.ok(start >= 0 && end > start, '缺少 renderExportModalIfOpen 函数区间');
  const modal = app.slice(start, end);
  for (const field of ['charts', 'verificationSummary', 'evidenceSources']) {
    assert.ok(modal.includes(field), `导出弹窗技术详情清单缺少字段：${field}`);
  }
  assert.ok(modal.includes('charts ${'), '技术详情清单应动态读取 dossier payload 字段而非写死');
});
