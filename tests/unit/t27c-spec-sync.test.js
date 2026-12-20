'use strict';
// T-27C 规格同步小修（先红后绿）：:active 独立按下态、320×720 边界句内部溢出、640 单列首动作微调。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const css = read('src/ui/styles.css');
const app = read('src/ui/app.js');

function mediaBlock(marker) {
  const start = css.indexOf(marker);
  assert.ok(start >= 0, `缺少媒体查询：${marker}`);
  const open = css.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(start, i + 1);
    }
  }
  throw new Error(`媒体查询未闭合：${marker}`);
}
function rule(block, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = block.match(new RegExp(escaped + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : null;
}

test('T-27C :active 独立按下态：背景/阴影/最多 1px 位移，不改布局尺寸，reduced-motion 不位移', () => {
  const activeSelectors = [
    '.btn:active:not(:disabled)',
    '.btn.primary:active:not(:disabled)',
    '.btn.danger:active:not(:disabled)',
    '.btn.ghost:active:not(:disabled)',
    '.welcome-entry-btn:active:not(:disabled)',
    '.route-btn:active:not(:disabled)'
  ];
  for (const sel of activeSelectors) {
    const body = rule(css, sel);
    assert.ok(body, `缺少按下态规则：${sel}`);
    assert.match(body, /box-shadow:inset /, `${sel} 需提供按下态阴影反馈`);
    assert.match(body, /transform:translateY\(1px\)/, `${sel} 需提供最多 1px 位移反馈`);
    assert.match(body, /background:/, `${sel} 需提供按下态背景`);
    assert.equal(/(?:^|;)\s*(?:width|height|min-height|padding|margin|border-width)\s*:/.test(body), false, `${sel} 不得改变布局尺寸或高度`);
    assert.equal(/transition\s*:/.test(body), false, `${sel} 不得新增过渡（reduced-motion 无过渡）`);
  }
  for (const [hover, active] of [
    ['.btn:hover:not(:disabled)', '.btn:active:not(:disabled)'],
    ['.btn.primary:hover:not(:disabled)', '.btn.primary:active:not(:disabled)'],
    ['.btn.danger:hover:not(:disabled)', '.btn.danger:active:not(:disabled)'],
    ['.btn.ghost:hover:not(:disabled)', '.btn.ghost:active:not(:disabled)'],
    ['.welcome-entry-btn:hover:not(:disabled)', '.welcome-entry-btn:active:not(:disabled)'],
    ['.route-btn:hover:not(:disabled)', '.route-btn:active:not(:disabled)']
  ]) {
    assert.ok(css.lastIndexOf(active) > css.indexOf(hover), `${active} 需位于 ${hover} 之后以覆盖 hover 态`);
  }
  const rm = mediaBlock('@media (prefers-reduced-motion:reduce){');
  assert.match(rm, /\.btn:active[^{]*\{[^}]*transform:none !important/, 'reduced-motion 下按钮 active 不位移');
  assert.match(rm, /\.welcome-entry-btn:active[^{]*\{[^}]*transform:none !important/, 'reduced-motion 下入口按钮 active 不位移');
});

test('T-27C 320×720 边界句内部溢出：padding 修复扩大到 max-width:420px，保持 1.1 行高与盒高', () => {
  assert.equal(css.includes('max-height:680px'), false, '不得再使用短视口专用边界修复；需扩大到全部 ≤420');
  const base420 = mediaBlock('@media (max-width:420px){');
  const boundary = rule(base420, '.welcome-boundary');
  assert.ok(boundary, '缺少 ≤420 边界句规则');
  assert.match(boundary, /line-height:1\.1\b/, '边界句行高保持 1.1（13.2px）以维持 g1 间距断言');
  assert.match(boundary, /margin-top:0/, '边界句上边距保持 0');
  assert.match(boundary, /padding-top:0/, '边界句上内边距归零（减少上方空白）');
  assert.match(boundary, /padding-bottom:4px/, '边界句补 4px 下内边距以消除内部 scrollHeight 溢出（保持盒高/余量）');
});

test('T-27C 640×900 单列紧凑收敛：421–767 间距收紧且保持折叠摘要/列序/aria', () => {
  const block = mediaBlock('@media (min-width:421px) and (max-width:767px){');
  const board = rule(block, '.gate-board');
  assert.ok(board && /gap:8px/.test(board) && /margin-top:8px/.test(board), '421–767 闸门板间距/顶距需收紧到 8px');
  const colHead = rule(block, '.gate-col-head');
  assert.ok(colHead && /padding:8px 12px/.test(colHead), '421–767 列头纵向 padding 需收紧到 8px 12px');
  const tablet = mediaBlock('@media (min-width:421px) and (max-width:1023px){');
  const summary = rule(tablet, '.gate-claim-summary');
  assert.ok(summary && /min-height:36px/.test(summary), '421–1023 折叠摘要仍保持 36px');
  assert.equal(/\.gate-col-decision\{order:-1\}/.test(css), false, '不得恢复决策列前置');
  assert.ok((app.match(/window\.innerWidth <= 1023/g) || []).length >= 3, 'narrowGate 仍按 ≤1023 判定');
  const gateFn = app.slice(app.indexOf('function gateCardHTML()'), app.indexOf('function finalizeCardHTML()'));
  assert.ok(gateFn.includes('class="gate-col gate-col-claim"') && gateFn.includes('class="gate-col gate-col-review"') && gateFn.includes('class="gate-col gate-col-decision"'), '三栏 DOM 结构保持');
  assert.ok(gateFn.includes('isGateMedium() ? decisionCol + claimCol + reviewCol : claimCol + reviewCol + decisionCol'), '默认 DOM 列顺序保持 claim → review → decision；仅 1024–1199 为 decision → claim → review');
});
