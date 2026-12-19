'use strict';
// T-22C F-T22-13：roving 改造后的 P2 回归——drawer focus trap 不得把 tabindex="-1" 的未选中 tab 纳入焦点循环。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const app = fs.readFileSync(path.join(root, 'src/ui/app.js'), 'utf8');

function between(text, startMarker, endMarker) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `未找到区间：${startMarker} .. ${endMarker}`);
  return text.slice(start, end);
}

test('T-22C F-T22-13 getFocusable 排除 [tabindex="-1"]，保留选中 tab（tabindex=0）可聚焦', () => {
  const fn = between(app, 'function getFocusable(container)', 'function trapTabKey(container, e)');
  assert.ok(/getAttribute\(['"]tabindex['"]\)\s*!==\s*['"]-1['"]/.test(fn),
    'getFocusable 必须在过滤阶段排除 tabindex="-1" 元素（buttons/summary 同样适用）');
  assert.ok(fn.includes('isVisibleFocusable'), 'getFocusable 仍需保留可见性与 inert 过滤');
  assert.ok(/\.filter\(/.test(fn), 'getFocusable 需过滤不可 Tab 元素');
  const trap = between(app, 'function trapTabKey(container, e)', 'function setDrawerTabOrder(');
  assert.ok(trap.includes('const focusables = getFocusable(container);'), 'trapTabKey 必须只使用 getFocusable 的结果');
  // 工作台 tab 的 roving 语义保留：选中 0、其余 -1
  const wb = between(app, 'function renderWorkbench()', 'function artifactsPanelHTML(');
  assert.ok(wb.includes(`tabindex="\${sel ? '0' : '-1'}"`), '选中 tab 保持 tabindex=0，未选中 -1');
});
