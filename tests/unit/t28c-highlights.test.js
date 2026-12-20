'use strict';
// T-28C 亮点与边界修复（先红后绿）：320 闸门前缀压缩、导出预览开关上移、320 快速画像结果态 sticky 关闭。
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

test('T-28C 320 闸门前缀压缩：仅收紧 ≤420 间距/摘要高度，保留 gd-head→gd-claim→f-actions、40px 按钮与列序/aria', () => {
  const base420 = mediaBlock('@media (max-width:420px){');
  const summary = rule(base420, '.gate-claim-summary');
  assert.ok(summary, '缺少 ≤420 主张折叠摘要规则');
  assert.match(summary, /padding:2px 24px 2px 8px/, '≤420 主张摘要按 T-28A 定稿 padding 2px 24px 2px 8px');
  assert.match(summary, /min-height:28px/, '主张摘要最小高度按 T-28A 定稿 28px');
  assert.match(summary, /line-height:1\.35/, '主张摘要行高按 T-28A 定稿 1.35');
  const colBody = rule(base420, '.gate-col-body');
  assert.ok(colBody && /padding:4px 8px/.test(colBody) && /gap:0/.test(colBody), '≤420 列体保持 4px 8px / gap 0');
  const head = rule(base420, '.finding-head');
  assert.ok(head && /padding:4px 8px/.test(head), '≤420 finding 头保持 4px 8px');
  const item = rule(base420, '.gate-decision-item');
  assert.ok(item && /padding:4px 8px/.test(item) && /gap:3px/.test(item), '决定卡按 T-28A 定稿保持 padding 4px 8px / gap 3px');
  const claim = rule(base420, '.gd-claim');
  assert.ok(claim && /line-height:1\.25/.test(claim), '涉及主张行高按 T-28A 定稿 1.25');
  assert.match(base420, /\.f-actions \.btn\{[^}]*min-height:40px/, '≤420 动作按钮保持 40px');
  assert.match(base420, /#gateConfirm,\[data-gate-cancel\]\{[^}]*min-height:40px/, '≤420 表单按钮保持 40px');
  const decFn = app.slice(app.indexOf('function gateDecisionColumnHTML()'), app.indexOf('function gateCardHTML()'));
  assert.ok(decFn.includes('<strong>涉及主张：</strong>'), '涉及主张文案保持');
  assert.ok(decFn.indexOf('const claimLine =') < decFn.indexOf('let body =') && decFn.indexOf('claimLine + body + `</section>`') > 0, '决定卡顺序保持 gd-head → gd-claim → 动作/记录');
  assert.ok(decFn.includes('aria-label="${esc(`处理 ${cat}${f.claimId'), '决定卡 aria-label 语义保持');
  assert.ok(decFn.includes('aria-describedby="gd-claim-${esc(f.id)}"'), 'aria-describedby 保持指向涉及主张');
  const gateFn = app.slice(app.indexOf('function gateCardHTML()'), app.indexOf('function finalizeCardHTML()'));
  const order = ['gate-col-claim', 'gate-col-review', 'gate-col-decision'].map((k) => gateFn.indexOf(k));
  assert.ok(order.every((i) => i >= 0) && order[0] < order[1] && order[1] < order[2], '三栏 DOM 顺序保持 claim → review → decision');
});

test('T-28C 导出预览开关上移到弹窗顶部：aria-expanded/aria-controls 保持，导出内容/按钮不变', () => {
  const fn = app.slice(app.indexOf('function renderExportModalIfOpen()'), app.indexOf('function closeExportModal()'));
  assert.ok(fn.length > 0, '缺少 renderExportModalIfOpen');
  const toggle = fn.indexOf('id="btnTogglePreview"');
  const manifest = fn.indexOf('class="manifest"');
  const previewBox = fn.indexOf('id="exportPreviewBox"');
  const dossier = fn.indexOf('dossierPreview +');
  assert.ok(toggle >= 0 && manifest >= 0 && previewBox >= 0 && dossier >= 0, '导出弹窗关键节点缺失');
  assert.ok(toggle < manifest, '预览开关需位于文件清单之前（弹窗顶部）');
  assert.ok(toggle < dossier, '预览开关需位于研究档案预览之前');
  assert.ok(previewBox > toggle && previewBox < manifest, '预览盒紧随开关且位于文件清单之前，展开后无需滚到末尾');
  assert.ok(fn.includes('aria-expanded="${previewOpen ? \'true\' : \'false\'}"'), '预览开关保持 aria-expanded 同步');
  assert.ok(fn.includes('aria-controls="exportPreviewBox"'), '预览开关保持 aria-controls');
  assert.ok(fn.includes('data-toggle-preview="1"'), '预览开关保持 data-toggle-preview');
  assert.ok(fn.includes('${previewOpen ? \'收起\' : \'展开\'} Markdown 原文预览'), '预览开关文案保持不变');
  assert.ok(fn.includes('esc(data.markdown)'), 'Markdown 预览内容与转义保持不变');
  assert.ok(fn.includes('data-download="research-dossier.md"') && fn.includes('data-download="run-bundle.json"') && fn.includes('data-download="trace.jsonl"'), '导出下载按钮保持不变');
});

test('T-28C 320 快速画像结果态：弹窗 header sticky，滚动后关闭按钮仍可见可点且自动聚焦不被遮挡', () => {
  const base420 = mediaBlock('@media (max-width:420px){');
  const head = rule(base420, '#newModal .modal-head');
  assert.ok(head, '缺少 ≤420 快速画像弹窗 header sticky 规则');
  assert.match(head, /position:sticky/, '弹窗 header 需 sticky');
  assert.match(head, /top:-12px/, 'sticky header 贴弹窗顶（抵消 modal 12px 内边距，滚动内容不从上方缝隙露出）');
  assert.match(head, /z-index:3/, 'sticky header 层级按 T-28A 定稿为 3');
  assert.match(head, /padding:12px 12px 8px/, 'sticky header padding 按 T-28A 定稿');
  assert.match(head, /margin:-12px -12px 4px/, 'sticky header 横向铺满弹窗内宽并覆盖顶部内边距');
  assert.match(head, /border-radius:12px 12px 0 0/, 'sticky header 顶部圆角与弹窗一致');
  assert.match(head, /z-index:\d+/, 'sticky header 需有层级避免被内容覆盖');
  assert.match(head, /background:var\(--surface\)/, 'sticky header 需不透明背景');
  const fn = app.slice(app.indexOf('function renderNewModal()'), app.indexOf('function restoreNewFields('));
  assert.ok(fn.includes('class="modal-head"') && fn.includes('id="btnCloseNew"'), '关闭按钮保持在 modal-head 内');
  assert.match(css, /\.modal-close \.ico\{pointer-events:none\}/, '关闭按钮图标不得吞掉真实鼠标点击（点击图标等同点击按钮）');
  assert.ok(fn.includes('aria-label="关闭快速画像"'), '关闭按钮 aria-label 保持');
  assert.ok(fn.includes("class=\"modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"newTitle\""), '弹窗 dialog/aria 语义保持');
  assert.ok(fn.includes("box.scrollTop += delta"), '结果态仍自动滚动聚焦到结果标题');
  assert.match(fn, /headEl \? headEl\.offsetHeight \+ 8 : 12/, '结果态滚动偏移按 T-28A 定稿计入 sticky header 高度，避免结果标题被 header 遮挡');
});
