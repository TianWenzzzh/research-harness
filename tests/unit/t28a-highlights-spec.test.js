'use strict';
// T-28A 设计定稿对齐（先红后绿）：1024–1199 两栏+决定区置顶、桌面 .btn.sm 32px、亮点 A/B/C。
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

test('T-28A 亮点 4：1024–1199 两栏 + 决定区整行置顶，DOM 仅此断点 decision→claim→review', () => {
  const block = mediaBlock('@media (min-width:1024px) and (max-width:1199px){');
  const board = rule(block, '.gate-board');
  assert.ok(board && /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(board), '1024–1199 闸门板需两栏等宽');
  const decision = rule(block, '.gate-col-decision');
  assert.ok(decision && /grid-column:1 \/ -1/.test(decision), '决定区需整行置顶跨两栏');
  const kicker = rule(block, '.gate-col-k');
  assert.ok(kicker && /display:none/.test(kicker), '1024–1199 隐藏 01/02/03 kicker 避免编号错序');
  assert.ok(app.includes('function isGateMedium()'), '缺少 1024–1199 断点判定');
  assert.match(app, /window\.innerWidth >= 1024 && window\.innerWidth <= 1199/, 'isGateMedium 需严格限定 1024–1199');
  const gateFn = app.slice(app.indexOf('function gateCardHTML()'), app.indexOf('function finalizeCardHTML()'));
  assert.ok(gateFn.includes('isGateMedium() ? decisionCol + claimCol + reviewCol : claimCol + reviewCol + decisionCol'), '仅 1024–1199 以 decision→claim→review 重排，其余保持 claim→review→decision');
  for (const preserve of ['id="gateColClaimTitle"', 'id="gateColReviewTitle"', 'id="gateColDecisionTitle"', '>主张与证据<', '>Reviewer 审稿发现<', '>你的决定<']) {
    assert.ok(gateFn.includes(preserve), `1024–1199 重排不得改 aria/h2：${preserve}`);
  }
  assert.ok(app.includes('view.lastGateMedium = isGateMedium();'), '初始化需记录断点状态');
  assert.ok(app.includes('nowGateMedium !== view.lastGateMedium'), 'resize 跨断点需检测 medium 状态变化');
  const resize = app.slice(app.indexOf("window.addEventListener('resize'"), app.indexOf('function updateGateConfirmState()'));
  assert.match(resize, /nowGateMedium !== view\.lastGateMedium[\s\S]{0,300}renderStream\(\)/, '跨 1023/1024 与 1199/1200 断点需重渲染闸门 DOM');
});

test('T-28A 亮点 5：≥421 桌面 .btn.sm min-height 32px，≤420 保持 40px', () => {
  const block = mediaBlock('@media (min-width:421px){');
  const sm = rule(block, '.btn.sm');
  assert.ok(sm && /min-height:32px/.test(sm), '≥421 小号按钮 min-height 需 32px');
  assert.equal(/\.modal-close\{[^}]*min-height:32px/.test(block), false, '.modal-close 不在 32px 范围');
  const base420 = mediaBlock('@media (max-width:420px){');
  assert.match(base420, /\.f-actions \.btn\{[^}]*min-height:40px/, '≤420 闸门动作按钮保持 40px');
  assert.match(base420, /#gateConfirm,\[data-gate-cancel\]\{[^}]*min-height:40px/, '≤420 表单按钮保持 40px');
});

test('T-28A 亮点 A：首屏可核验闭环微示例纯文本，≥421 可见、≤420 隐藏、无新可聚焦元素', () => {
  const copy = '可核验闭环微示例：clm-011 → ev-004（演示语料）+ 复算 r=0.098（n=395）→ 审稿拦过度推断 → 你决定 → 研究档案';
  assert.ok(app.includes(copy), '缺少逐字微示例文案');
  const welcome = app.slice(app.indexOf('function welcomeHTML()'), app.indexOf('function isNonRunnableRoute('));
  const entries = welcome.indexOf('id="welcomeEntries"');
  const example = welcome.indexOf('id="welcomeExample"');
  const mech = welcome.indexOf('welcomeMechHeading');
  assert.ok(entries >= 0 && example > entries && example < mech, 'welcomeExample 需位于 welcomeEntries 之后、机制标题之前');
  assert.ok(welcome.includes('<p class="welcome-example" id="welcomeExample">'), '微示例需为 p 纯文本');
  assert.equal(/id="welcomeExample"[^>]*(button|a |tabindex|href|role=)/.test(welcome), false, '微示例不得新增可聚焦元素/链接/角色');
  const exRule = rule(css, '.welcome-example');
  assert.ok(exRule, '缺少 .welcome-example 样式');
  for (const decl of ['font-size:12px', 'line-height:1.35', 'color:var(--text-2)', 'background:var(--surface-2)', 'border:1px solid var(--border)', 'border-radius:6px', 'padding:4px 8px', 'margin-bottom:4px', 'overflow-wrap:anywhere']) {
    assert.ok(exRule.includes(decl), `welcome-example 缺少：${decl}`);
  }
  const base420 = mediaBlock('@media (max-width:420px){');
  const ex420 = rule(base420, '.welcome-example');
  assert.ok(ex420 && /display:none/.test(ex420), '≤420 微示例需隐藏，不增加 320 首屏高度');
});

test('T-28A 亮点 B：工作台证据矩阵动态 12×5 + 计数、默认折叠、首列 sticky、可横滚', () => {
  assert.ok(app.includes('function evidenceMatrixHTML('), '缺少证据矩阵构建函数');
  const panel = app.slice(app.indexOf('function evidencePanelHTML()'), app.indexOf('function gatePanelHTML()'));
  const summaryIdx = panel.indexOf('<p class="wb-summary">');
  const matrixIdx = panel.indexOf('evidenceMatrixHTML(');
  const listIdx = panel.indexOf('<div class="wb-list">');
  assert.ok(summaryIdx >= 0 && matrixIdx > summaryIdx && matrixIdx < listIdx, '证据矩阵需位于 .wb-summary 之后、.wb-list 之前');
  const fn = app.slice(app.indexOf('function evidenceMatrixHTML('), app.indexOf('function evidencePanelHTML()'));
  assert.ok(fn.includes('class="ev-matrix-details" id="evMatrix"'), '证据矩阵需为默认折叠 details#evMatrix');
  assert.ok(fn.includes('证据矩阵（${claims.length} 条主张 × ${cards.length} 张证据卡）'), 'summary 数字需动态取真实主张/证据卡数');
  assert.ok(fn.includes('class="ev-matrix-wrap" tabindex="0" role="region" aria-label="证据矩阵（可横向滚动）"'), '矩阵滚动区需可聚焦并带 aria');
  assert.ok(fn.includes('class="stat-table ev-matrix" aria-label="证据矩阵：主张 × 证据卡 × 复算值 × 审稿发现"'), '表格 aria-label 需保持');
  for (const col of ['主张', '状态', '复算值', '审稿发现']) assert.ok(fn.includes(`>${col}<`), `缺少矩阵列：${col}`);
  assert.ok(fn.includes('scope="col"') && fn.includes('scope="row"'), '矩阵需带 th scope=col/row');
  assert.ok(fn.includes("'引用'") && fn.includes("'—'"), '证据单元格需为「引用」/「—」文本');
  assert.ok(fn.includes('c.evidenceIds') && fn.includes('findingsForClaim(c.id).length') && fn.includes('(c.numberRefs || []).length'), '矩阵需引用真实 claims/evidenceIds/numberRefs/findingsForClaim');
  assert.ok(css.includes('.ev-matrix-wrap{') && /\.ev-matrix-wrap\{[^}]*overflow-x:auto/.test(css), '矩阵需在 wrap 内横向滚动');
  assert.match(css, /\.ev-matrix tbody th\{[^}]*position:sticky[^}]*left:0/, '矩阵首列需 sticky left:0');
  assert.match(css, /\.ev-matrix\{[^}]*min-width:720px/, '矩阵需保持约 720px 最小宽度以触发横滚');
});

test('T-28A 亮点 C：导出弹窗顶部动态复核清单，只读真值、无新焦点停靠点、不改导出内容', () => {
  const fn = app.slice(app.indexOf('function renderExportModalIfOpen()'), app.indexOf('function closeExportModal()'));
  const markup = fn.slice(fn.indexOf('modal.innerHTML ='));
  const previewBox = markup.indexOf('id="exportPreviewBox"');
  const review = markup.indexOf('reviewHTML +');
  const manifest = markup.indexOf('class="manifest"');
  const dossier = markup.indexOf('dossierPreview +');
  assert.ok(previewBox >= 0 && review > previewBox && review < manifest && manifest < dossier, '复核清单需位于 exportPreviewBox 之后、manifest 之前');
  assert.ok(fn.includes('<section class="export-review" id="exportReview" aria-label="导出复核清单">'), '复核清单 section/aria 需保持');
  assert.ok(fn.includes('复核清单（来自本次运行真值）'), '缺少复核清单标题');
  for (const label of ['产物 ${generatedCount}/${artifactTotal}', '主张 ${', '证据卡 ${', '审稿发现 ${', '人工决定 ${', '图表 ${', '证据来源 ${', '回放 ${']) {
    assert.ok(fn.includes(label), `复核清单缺少动态项：${label}`);
  }
  assert.ok(fn.includes('uiArtifacts()') && fn.includes('bundle.verificationSummary'), '复核清单需读取本次运行真值');
  assert.ok(fn.includes('CLAIM_VERIFY_ZH') && fn.includes('EVIDENCE_CATEGORY_ZH') && fn.includes('SEVERITY_ZH') && fn.includes('ACTION_ZH') && fn.includes('REPLAY_STATUS_ZH'), '复核清单需复用中文化计数映射');
  const reviewDef = fn.slice(fn.indexOf('const reviewHTML ='), fn.indexOf('modal.innerHTML ='));
  assert.equal(/<(button|a|input|select|textarea)\b|tabindex=/.test(reviewDef), false, '复核清单不得新增按钮/链接/焦点停靠点');
  assert.ok(fn.includes('esc(data.markdown)') && fn.includes('data-download="research-dossier.md"'), '导出内容与下载按钮不得改变');
  const er = rule(css, '.export-review');
  assert.ok(er, '缺少 .export-review 样式');
  for (const decl of ['font-size:12px', 'line-height:1.45', 'color:var(--text-2)', 'background:var(--surface-2)', 'border:1px solid var(--border)', 'border-radius:6px', 'padding:4px 8px', 'margin-bottom:8px']) {
    assert.ok(er.includes(decl), `export-review 缺少：${decl}`);
  }
});
