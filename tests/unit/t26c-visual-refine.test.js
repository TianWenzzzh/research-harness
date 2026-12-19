'use strict';
// T-26C 视觉/信息层级精修契约（先红后绿）：320×640 欢迎块、320 闸门前缀、禁用态对比度、768 临时决策前置。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const css = read('src/ui/styles.css');
const app = read('src/ui/app.js');

function mediaBlock(startMarker, endMarker) {
  const start = css.indexOf(startMarker);
  assert.ok(start >= 0, `缺少媒体查询：${startMarker}`);
  const end = endMarker ? css.indexOf(endMarker, start + startMarker.length) : css.indexOf('\n  }', start);
  assert.ok(end > start, `无法定位媒体查询结束：${startMarker}`);
  return css.slice(start, end);
}
function rule(block, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = block.match(new RegExp(escaped + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : null;
}
function srgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
}
function contrast(a, b) {
  const la = srgb(a), lb = srgb(b);
  const hi = Math.max(la[0] * 0.2126 + la[1] * 0.7152 + la[2] * 0.0722, lb[0] * 0.2126 + lb[1] * 0.7152 + lb[2] * 0.0722);
  const lo = Math.min(la[0] * 0.2126 + la[1] * 0.7152 + la[2] * 0.0722, lb[0] * 0.2126 + lb[1] * 0.7152 + lb[2] * 0.0722);
  return (hi + 0.05) / (lo + 0.05);
}

test('T-26C 320×640 欢迎块：短视口压缩且保持 320×720 / ≥421 与 T-25 双入口规格', () => {
  const base420 = mediaBlock('@media (max-width:420px){', '@media (max-width:420px) and (max-height:680px)');
  const entries = rule(base420, '.welcome-entries');
  const entryBtn = rule(base420, '.welcome-entry-btn');
  assert.ok(entries && /grid-template-columns:1fr/.test(entries) && /gap:8px/.test(entries), '≤420 双入口需保持单列同宽 gap 8px');
  assert.ok(entryBtn && /padding:4px 12px/.test(entryBtn) && /min-height:56px/.test(entryBtn) && /width:100%/.test(entryBtn), '≤420 双入口需保持 4px 12px / 56px / 同宽');

  const compact = mediaBlock('@media (max-width:420px) and (max-height:680px){', '@media (prefers-reduced-motion:reduce)');
  assert.match(compact, /\.stream-inner\{padding-top:0\}/, '短视口需去掉流顶部 8px 内边距');
  const welcome = rule(compact, '.welcome');
  assert.ok(welcome && /padding:4px 12px/.test(welcome), '短视口需压缩欢迎块纵向 padding 到 4px 12px（T-13 间距 token）');
  const title = rule(compact, '.welcome-title');
  assert.ok(title && /font-size:14px/.test(title) && /line-height:1\.1\b/.test(title), '短视口标题需用 14px 字阶并压缩行高');
  const lead = rule(compact, '.welcome-lead');
  assert.ok(lead && /font-size:12px/.test(lead) && /line-height:1\.15/.test(lead) && /margin-bottom:0/.test(lead), '短视口导语需压缩字号/行高并去下边距');
  const boundary = rule(compact, '.welcome-boundary');
  assert.ok(boundary && /line-height:1\.1\b/.test(boundary) && /margin-top:0/.test(boundary) && /padding-top:4px/.test(boundary), '短视口边界句需压缩行高并去上边距');
  assert.equal(compact.includes('.welcome-entry-btn'), false, '短视口不得改动双入口 padding / min-height 规格');
  assert.equal(/\.welcome-entries\{[^}]*gap:/.test(compact), false, '短视口不得改动双入口 gap 8px 规格');
  assert.ok(css.includes('@media (min-width:1024px)') || css.includes('padding:12px 16px'), '≥421 基础双入口规则保持');
});

test('T-26C 320 闸门前缀压缩：保留涉及主张前置、40px 动作/表单按钮与 aria 语义', () => {
  const base420 = mediaBlock('@media (max-width:420px){', '@media (max-width:420px) and (max-height:680px)');
  const board = rule(base420, '.gate-board');
  assert.ok(board && /gap:4px/.test(board) && /margin-top:4px/.test(board), '≤420 闸门列间距 token 保留 4px、顶距压缩到 4px');
  const colHead = rule(base420, '.gate-col-head');
  assert.ok(colHead && /padding:4px 8px/.test(colHead), '≤420 列头 padding 保持 4px 8px');
  const h2 = rule(base420, '.gate-col-head h2');
  assert.ok(h2 && /font-size:13px/.test(h2) && /line-height:1\.25/.test(h2), '≤420 列标题需压缩');
  const p = rule(base420, '.gate-col-head p');
  assert.ok(p && /margin-top:0/.test(p) && /line-height:1\.25/.test(p), '≤420 列摘要需压缩');
  const colBody = rule(base420, '.gate-col-body');
  assert.ok(colBody && /padding:4px 8px/.test(colBody), '≤420 列体 padding 保持 4px 8px');
  const item = rule(base420, '.gate-decision-item');
  assert.ok(item && /padding:4px 8px/.test(item) && /gap:4px/.test(item), '≤420 决定卡内边距压缩到 4px 8px');
  const claim = rule(base420, '.gd-claim');
  assert.ok(claim && /line-height:1\.35/.test(claim), '≤420 涉及主张摘要行高需压缩');
  assert.match(base420, /\.f-actions \.btn\{[^}]*min-height:40px/, '≤420 动作按钮保持 40px');
  assert.match(base420, /#gateConfirm,\[data-gate-cancel\]\{[^}]*min-height:40px/, '≤420 表单按钮保持 40px');
  const decFn = app.slice(app.indexOf('function gateDecisionColumnHTML()'), app.indexOf('function gateCardHTML()'));
  assert.ok(decFn.indexOf('<strong>涉及主张：</strong>') > 0 && decFn.indexOf('const claimLine =') < decFn.indexOf('let body =') && decFn.indexOf('claimLine + body + `</section>`') > 0, '涉及主张需保持在动作/记录之前');
  assert.ok(decFn.includes('aria-label="${esc(`处理 ${cat}'), '决定卡 aria-label 语义保持');
  assert.ok(decFn.includes('aria-describedby="gd-claim-${esc(f.id)}"'), '决定卡 aria-describedby 保持指向涉及主张');
});

test('T-26C 禁用主按钮「等待人工处理」对比度 ≥5.0:1，其余层级不变', () => {
  assert.ok(/--muted:#5d6675/.test(css), '--muted 层级保持 #5d6675 不变');
  assert.ok(/\.btn:disabled\{color:var\(--muted\);background:var\(--surface-3\);border-color:var\(--border\)\}/.test(css), '普通禁用按钮层级保持 var(--muted) 不变');
  const m = css.match(/\.btn\.primary:disabled\{color:(#[0-9a-fA-F]{6});background:(#[0-9a-fA-F]{6});/);
  assert.ok(m, '缺少 .btn.primary:disabled 前景/背景色定义');
  const ratio = contrast(m[1], m[2]);
  assert.ok(ratio >= 5.0, `.btn.primary:disabled 对比度需 ≥5.0:1，实际 ${ratio.toFixed(2)}:1`);
  assert.notEqual(m[1].toLowerCase(), '#5d6675', '禁用主按钮文字需从 4.93:1 的旧色提升');
});

test('T-26C 768 临时低风险收敛：仅单列平板决策列前置，DOM 顺序不动并标注待 T-26A 定稿', () => {
  const idx = css.indexOf('@media (min-width:768px) and (max-width:1023px)');
  assert.ok(idx >= 0, '缺少 768–1023 单列平板媒体查询');
  const block = mediaBlock('@media (min-width:768px) and (max-width:1023px){', '/* T-26C');
  assert.match(block, /\.gate-col-decision\{order:-1\}/, '768 单列需将决定列前置（CSS order）');
  assert.ok(/T-26A/.test(css.slice(Math.max(0, idx - 220), idx + block.length + 80)), '768 临时收敛需注明待 T-26A 定稿');
  const boardHtml = app.slice(app.indexOf('const board = `<div class="gate-board"'), app.indexOf('`</div>`', app.indexOf('const board = `<div class="gate-board"')));
  assert.ok(boardHtml.indexOf('gate-col-claim') < boardHtml.indexOf('gate-col-review') && boardHtml.indexOf('gate-col-review') < boardHtml.indexOf('gate-col-decision'), 'DOM 列顺序保持 claim → review → decision');
});
