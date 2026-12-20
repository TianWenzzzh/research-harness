'use strict';
// T-26C / T-26A 定稿视觉与信息层级契约（先红后绿）：320×640 欢迎块二次压缩、320 闸门前缀、禁用态对比度、
// 421–1023 单列主张折叠摘要、快速画像下载前移与输入框焦点环。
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
function srgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
}
function contrast(a, b) {
  const la = srgb(a), lb = srgb(b);
  const L = ([r, g, b]) => r * 0.2126 + g * 0.7152 + b * 0.0722;
  const hi = Math.max(L(la), L(lb)), lo = Math.min(L(la), L(lb));
  return (hi + 0.05) / (lo + 0.05);
}

test('T-26C/A 320×640 欢迎块二次压缩：≤420 设计参数对齐并保持双入口规格与 ≥421 不变', () => {
  assert.equal(css.includes('max-height:680px'), false, 'T-27C：边界句 padding 修复已扩大到全部 ≤420，不得保留短视口专用媒体查询');
  const base420 = mediaBlock('@media (max-width:420px){');
  const stream = rule(base420, '.stream-inner');
  assert.ok(stream && /padding-top:4px/.test(stream), '≤420 流顶部内边距需为 4px（§15.11.1）');
  const welcome = rule(base420, '.welcome');
  assert.ok(welcome && /padding:4px 12px/.test(welcome), '≤420 欢迎块 padding 需为 4px 12px');
  const title = rule(base420, '.welcome-title');
  assert.ok(title && /line-height:1\.1\b/.test(title) && !/font-size:14px/.test(title), '≤420 标题保持 16px 字阶并压到 1.1 行高（17.6px）');
  const lead = rule(base420, '.welcome-lead');
  assert.ok(lead && /line-height:1\.1\b/.test(lead) && /margin-bottom:0/.test(lead), '≤420 导语需 13px/1.1、margin-bottom 0');
  const entries = rule(base420, '.welcome-entries');
  const entryBtn = rule(base420, '.welcome-entry-btn');
  assert.ok(entries && /grid-template-columns:1fr/.test(entries) && /gap:8px/.test(entries) && /margin-bottom:0/.test(entries), '≤420 双入口保持单列 gap 8px 且下边距 0');
  assert.ok(entryBtn && /padding:4px 12px/.test(entryBtn) && /min-height:56px/.test(entryBtn) && /width:100%/.test(entryBtn), 'T-25 双入口 padding 4px 12px / min-height 56px / 同宽保持');
  const label = rule(base420, '.welcome-entry-btn .we-label');
  const hint = rule(base420, '.welcome-entry-btn .we-hint');
  assert.ok(label && /line-height:1\.1\b/.test(label), '入口 label 行高需 1.1');
  assert.ok(hint && /line-height:1\.1\b/.test(hint), '入口 hint 行高需 1.1');
  const mechHeading = rule(base420, '.welcome-mech-heading');
  const mech = rule(base420, '.welcome-mech');
  assert.ok(mechHeading && /line-height:1\.1\b/.test(mechHeading), '机制标题行高需 1.1');
  assert.ok(mech && /line-height:1\.1\b/.test(mech) && /font-size:12px/.test(mech), '机制条目需 12px/1.1');
  const boundary = rule(base420, '.welcome-boundary');
  assert.ok(boundary && /line-height:1\.1\b/.test(boundary) && /margin-top:0/.test(boundary) && /padding-top:0/.test(boundary) && /padding-bottom:4px/.test(boundary), '边界句需 12px/1.1、margin-top 0、padding 由上方移至下方（T-26D/T-27C）');
  assert.ok(css.includes('padding:12px 16px'), '≥421 基础双入口 12px 16px 保持');
});

test('T-26C 320 闸门前缀压缩：保留涉及主张前置、40px 动作/表单按钮与 aria 语义', () => {
  const base420 = mediaBlock('@media (max-width:420px){');
  const board = rule(base420, '.gate-board');
  assert.ok(board && /gap:2px/.test(board) && /margin-top:2px/.test(board), 'T-28A ≤420 闸门板 gap 2px / margin-top 2px');
  const colHead = rule(base420, '.gate-col-head');
  assert.ok(colHead && /padding:2px 8px/.test(colHead), 'T-28A ≤420 列头 padding 2px 8px');
  const h2 = rule(base420, '.gate-col-head h2');
  assert.ok(h2 && /font-size:13px/.test(h2) && /line-height:1\.25/.test(h2), '≤420 列标题需压缩');
  const p = rule(base420, '.gate-col-head p');
  assert.ok(p && /margin-top:0/.test(p) && /line-height:1\.25/.test(p), '≤420 列摘要需压缩');
  const item = rule(base420, '.gate-decision-item');
  assert.ok(item && /padding:4px 8px/.test(item) && /gap:3px/.test(item), 'T-28A ≤420 决定卡 padding 4px 8px / gap 3px');
  const claim = rule(base420, '.gd-claim');
  assert.ok(claim && /line-height:1\.25/.test(claim), 'T-28A ≤420 涉及主张摘要行高 1.25');
  assert.match(base420, /#gateCard \.finding \+ \.finding\{margin-top:4px\}/, 'T-28A ≤420 审稿发现间距 4px');
  assert.match(base420, /\.f-actions \.btn\{[^}]*min-height:40px/, '≤420 动作按钮保持 40px');
  assert.match(base420, /#gateConfirm,\[data-gate-cancel\]\{[^}]*min-height:40px/, '≤420 表单按钮保持 40px');
  const decFn = app.slice(app.indexOf('function gateDecisionColumnHTML()'), app.indexOf('function gateCardHTML()'));
  assert.ok(decFn.indexOf('<strong>涉及主张：</strong>') > 0 && decFn.indexOf('const claimLine =') < decFn.indexOf('let body =') && decFn.indexOf('claimLine + body + `</section>`') > 0, '涉及主张需保持在动作/记录之前');
  assert.ok(decFn.includes('aria-label="${esc(`处理 ${cat}'), '决定卡 aria-label 语义保持');
  assert.ok(decFn.includes('aria-describedby="gd-claim-${esc(f.id)}"'), '决定卡 aria-describedby 保持指向涉及主张');
});

test('T-26C/A 禁用主按钮对比度：tokens 1.7.0 disabledInk #586172 实测 ≥5.0:1，其余层级不变', () => {
  const tokens = JSON.parse(read('design/tokens.json'));
  assert.equal(tokens.meta.version, '1.7.0');
  assert.equal(tokens.color.disabledInk, '#586172');
  assert.ok(/--disabled-ink:#586172/.test(css), ':root 需定义 --disabled-ink:#586172');
  assert.ok(/--muted:#5d6675/.test(css), '--muted 保持 #5d6675 不变');
  assert.match(css, /\.btn:disabled\{color:var\(--disabled-ink\);background:var\(--surface-3\);border-color:var\(--border\)\}/, '.btn:disabled 使用 --disabled-ink');
  const m = css.match(/\.btn\.primary:disabled\{color:var\(--disabled-ink\);background:(#[0-9a-fA-F]{6});/);
  assert.ok(m, '.btn.primary:disabled 使用 --disabled-ink 且灰底不变');
  const ratio = contrast('#586172', m[1]);
  assert.ok(ratio >= 5.0, `.btn.primary:disabled 对比度需 ≥5.0:1，实际 ${ratio.toFixed(2)}:1`);
  assert.ok(ratio >= 5.25, `design 模拟目标约 5.31:1，实际 ${ratio.toFixed(2)}:1`);
});

test('T-26C/A 768 定稿：421–1023 单列主张默认折叠一行摘要，移除临时决策列前置', () => {
  assert.equal(/\.gate-col-decision\{order:-1\}/.test(css), false, '临时 768 决策列前置（order:-1）需移除');
  const block = mediaBlock('@media (min-width:421px) and (max-width:1023px){');
  const claim = rule(block, '.gate-claim');
  assert.ok(claim && /padding:0/.test(claim), '单列平板主张卡 padding 0');
  const summary = rule(block, '.gate-claim-summary');
  assert.ok(summary && /display:flex/.test(summary) && /min-height:36px/.test(summary) && /cursor:pointer/.test(summary) && /font-size:12px/.test(summary), '单列摘要需 flex/36px/12px 一行可点');
  const caret = rule(block, '.gate-claim-summary .gate-ev-caret');
  assert.ok(caret && /position:absolute/.test(caret) && /right:8px/.test(caret), '摘要 caret 需绝对定位右侧');
  const head = rule(block, '.gate-claim-summary-head');
  assert.ok(head && /display:flex/.test(head) && /flex:none/.test(head), '摘要 head（flag+counts）需 flex:none 单行');
  const text = rule(block, '.gate-claim-summary-text');
  assert.ok(text && /white-space:nowrap/.test(text) && /text-overflow:ellipsis/.test(text) && /flex:1 1 auto/.test(text), '摘要文本需单行省略');
  const collapse = rule(block, '.gate-claim-collapse');
  assert.ok(collapse && /display:none/.test(collapse), '单列摘要不显示「收起主张」');
  const narrowUses = (app.match(/window\.innerWidth <= 1023/g) || []).length;
  assert.ok(narrowUses >= 3, 'narrowGate / syncGateClaimFolding / init 均需按 ≤1023 判定');
  assert.equal(/window\.innerWidth <= 420/.test(app), false, '主张折叠不得再使用 ≤420 旧阈值');
  const gateFn = app.slice(app.indexOf('function gateCardHTML()'), app.indexOf('function finalizeCardHTML()'));
  assert.ok(gateFn.includes('class="gate-col gate-col-claim"') && gateFn.includes('class="gate-col gate-col-review"') && gateFn.includes('class="gate-col gate-col-decision"'), '三栏 DOM 结构保持');
  assert.ok(gateFn.includes('isGateMedium() ? decisionCol + claimCol + reviewCol : claimCol + reviewCol + decisionCol'), '默认 DOM 列顺序保持 claim → review → decision；仅 1024–1199 为 decision → claim → review');
});

test('T-26C/A F-T26-05 快速画像下载动作前移到摘要之前（320×640 无需滚动）', async () => {
  const { renderQuickProfileExtrasHTML } = await import('../../src/ui/quick-profile.js');
  const html = renderQuickProfileExtrasHTML({
    summary: { rowCount: 3, columnCount: 2, numericColumnCount: 1, categoricalColumnCount: 1, missingTotal: 0, completeRows: 3 },
    status: 'ok',
    statusText: '画像正常',
    charts: []
  });
  const actionsAt = html.indexOf('class="qp-actions"');
  const gridAt = html.indexOf('class="dp-grid"');
  const chartsAt = html.indexOf('class="quick-profile-charts"');
  assert.ok(actionsAt > 0 && gridAt > 0 && chartsAt > 0, '增强区需含 qp-actions / dp-grid / quick-profile-charts');
  assert.ok(actionsAt < gridAt, '.qp-actions 需位于 .dp-grid 之前（F-T26-05）');
  assert.ok(actionsAt < chartsAt, '.qp-actions 需位于图表之前');
  assert.ok(html.includes('data-profile-download="quick-profile-report.md"'), '下载按钮保持唯一入口');
});

test('T-26C/A F-T26-06 输入框焦点环统一 2px solid 主色（#questionInput / #gateText / #newCsv）', () => {
  const rules = [
    '.input-row textarea:focus',
    '.f-form textarea:focus',
    '.field textarea:focus'
  ];
  for (const sel of rules) {
    const body = rule(css, sel);
    assert.ok(body && /outline:2px solid var\(--primary\)/.test(body), `${sel} 需统一 2px solid var(--primary) 焦点环`);
    assert.match(body, /border-color:var\(--primary\)/, `${sel} 保留主色边框`);
  }
  assert.equal(/\.input-row textarea:focus\{[^}]*outline:none/.test(css), false, '不得保留 outline:none 的低对比度焦点样式');
  assert.equal(/outline:2px solid rgba\(29,78,216,\.18\)/.test(css), false, '不得保留 18% 低对比度 textarea 焦点环');
});
