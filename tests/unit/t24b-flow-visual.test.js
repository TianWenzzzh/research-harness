'use strict';
// T-24B 关键流程视觉/文案修复契约（设计走查 P1×2 + 低风险 P2）。
// 只改呈现层/文案/样式；不改契约、统计、证据/主张内容、路由与闸门逻辑。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runBuiltInDemo } = require('../../src/harness/demo.js');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const app = read('src/ui/app.js');
const css = read('src/ui/styles.css');
const tpl = read('src/ui/template.html');
const quickProfile = read('src/ui/quick-profile.js');
const dossierPreview = read('src/ui/dossier-preview.js');
const exportJs = read('src/harness/export.js');
const fixedClock = () => '2026-12-18T00:00:00.000Z';

function between(text, startMarker, endMarker) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `未找到区间：${startMarker} .. ${endMarker}`);
  return text.slice(start, end);
}

test('T-24B F-T24-01 工作台四标签默认宽度紧缩：gap 0 / 水平 padding 4 / 12px 字号；320 保持隐藏计数', () => {
  const tabsRule = css.match(/\.wb-tabs\{([^}]*)\}/);
  assert.ok(tabsRule, '缺少 .wb-tabs 规则');
  assert.match(tabsRule[1], /gap:\s*0/, '标签间距需收紧为 0 以容纳四标签');
  const tabRule = css.match(/\.wb-tab\{([^}]*)\}/);
  assert.ok(tabRule, '缺少 .wb-tab 规则');
  assert.match(tabRule[1], /padding:\s*8px\s+4px\s+8px/, '标签水平 padding 需收紧为 4px');
  assert.match(tabRule[1], /font-size:\s*12px/, '标签字号需降为 12px（允许档位内）');
  assert.match(tabRule[1], /gap:\s*0/, '标签内文本与计数间距归零');
  const cntRule = css.match(/\.wb-tab \.cnt\{([^}]*)\}/);
  assert.ok(cntRule, '缺少 .wb-tab .cnt 规则');
  assert.match(cntRule[1], /font-size:\s*12px/, '计数徽标保持 12px（T-13 字阶收敛）');
  assert.match(css, /@media \(max-width:420px\)\{[\s\S]*?\.wb-tab \.cnt\{display:\s*none\}/, '320 保持隐藏计数');
  assert.ok(css.includes('.wb-tabs::-webkit-scrollbar{display:none}') && tabsRule[1].includes('overflow-x:auto'), '保留兜底横向滚动');
});

test('T-24B F-T24-02 主张详情 no-evidence 文案按真实状态派生（不把已支持主张写成未被支持）', () => {
  const fn = between(app, 'function claimDetailHTML(', 'function evidencePanelHTML(');
  assert.ok(fn.includes("c.verification === 'supported'"), '需按 verification 派生支持表述');
  assert.ok(fn.includes('尚未达到证据支持门槛'), '有复算值/分析产物但未达支持门槛时需明示');
  assert.ok(fn.includes('支持（见下方）'), '已支持但无证据卡时需写由复算值/分析产物支持（见下方）');
  assert.ok(fn.includes('该主张未被证据卡或分析产物支持'), '两者皆无时保留旧文案');
  assert.ok(fn.includes('项复算值') && fn.includes('个分析产物'), '派生文案需来自真实计数');
  const demo = runBuiltInDemo({ root, clock: fixedClock });
  const c006 = demo.snapshot.claims.find((c) => c.id === 'clm-006');
  assert.ok(c006, '内置演示应含 clm-006');
  assert.equal((c006.evidenceIds || []).length, 0);
  assert.equal((c006.numberRefs || []).length, 5);
  assert.equal((c006.artifactIds || []).length, 1);
  assert.equal(c006.verification, 'supported');
  const c012 = demo.snapshot.claims.find((c) => c.id === 'clm-012');
  assert.ok(c012, '内置演示应含 clm-012');
  assert.equal((c012.evidenceIds || []).length, 0);
  assert.equal(c012.verification, 'needs_evidence');
  assert.ok((c012.numberRefs || []).length > 0 && (c012.artifactIds || []).length > 0, 'clm-012 真实状态为无证据卡但有复算值/分析产物且未达门槛');
});

test('T-24B F-T24-07 三动作统一「写理由覆盖」与「人工覆盖，不算系统通过」口径（app/template/export/dossier）', () => {
  const dec = between(app, 'function gateDecisionColumnHTML()', 'function gateCardHTML()');
  assert.ok(dec.includes('>写理由覆盖</button>'), '第三个动作按钮可见名需为「写理由覆盖」');
  assert.ok(dec.includes('写理由覆盖：${actionCtx} · 人工覆盖，不算系统通过'), 'ignore aria-label 需同口径');
  assert.ok(dec.includes('<h3>写理由覆盖</h3>'), '图例 h3 需为「写理由覆盖」');
  assert.ok(dec.includes('写理由覆盖：人工覆盖，不算系统通过'), 'callout 标题需统一口径');
  assert.ok(dec.includes('确认覆盖'), '确认按钮需统一为「确认覆盖」');
  for (const old of ['带理由忽略', '人工覆盖（不算系统通过）', '不等同于系统通过', '覆盖不算系统通过', '写理由覆盖 ≠ 系统通过']) {
    assert.equal(app.includes(old), false, `app.js 不应残留旧口径：${old}`);
  }
  assert.ok(tpl.includes('人工覆盖，不算系统通过'), 'template 技术说明需用统一标点');
  assert.equal(tpl.includes('人工覆盖不算系统通过'), false, 'template 不得残留无逗号写法');
  assert.ok(exportJs.includes('人工覆盖，不算系统通过（标记为 overridden，不记为已处理）') && exportJs.includes('overridden') && !exportJs.includes('不伪装成系统通过'), '导出说明需按 T-25B 定稿口径并保留 overridden 语义');
  assert.ok(dossierPreview.includes("override: '写理由覆盖'") && dossierPreview.includes("['override', '写理由覆盖']"), '工作台/导出预览中文动作名需统一为「写理由覆盖」');
  assert.equal(dossierPreview.includes('带理由覆盖'), false, 'dossier-preview 不得残留「带理由覆盖」');
});

test('T-24B F-T24-03 320 首屏边界句：@media(max-width:420px) 压缩欢迎块（保留双入口 padding 规格例外与文案）', () => {
  const mStart = css.indexOf('@media (max-width:420px)');
  assert.ok(mStart >= 0, '缺少 ≤420px 媒体查询');
  const mob = css.slice(mStart, mStart + 6000);
  assert.match(mob, /\.welcome\{[^}]*padding:\s*4px 12px/, '≤420 欢迎卡 padding 按 T-26A §15.11.1 二次压缩到 4px 12px');
  assert.match(mob, /\.welcome\{[^}]*margin-top:\s*0/, '≤420 欢迎卡上边距需归零');
  assert.match(mob, /\.welcome-anchor\{[^}]*display:\s*none/, '≤420 隐藏装饰锚点（保留 DOM）');
  assert.match(mob, /\.welcome-title\{[^}]*line-height:\s*1\.1/, '≤420 标题行高按 T-26A 压缩到 1.1');
  assert.match(mob, /\.welcome-lead\{[^}]*line-height:\s*1\.1/, '≤420 价值句行高按 T-26A 压缩到 1.1');
  assert.match(mob, /\.welcome-mech\{[^}]*font-size:\s*12px/, '≤420 机制行字号 12px');
  assert.match(mob, /\.welcome-mech\{[^}]*line-height:\s*1\.1/, '≤420 机制行行高按 T-26A 压缩到 1.1');
  assert.match(mob, /\.welcome-boundary\{[^}]*line-height:\s*1\.1/, '≤420 边界句行高按 T-26A 压缩到 1.1');
  assert.match(mob, /\.welcome-entry-btn\{[^}]*min-height:\s*56px;padding:\s*4px 12px/, '记录不修：320 双入口 padding 规格例外保持不变');
  assert.ok(app.includes("const WELCOME_BOUNDARY = '当前版本：科研协作 Harness + 内置数据分析演示。真实公开证据 3 条 UCI 来源 + 2 条演示语料（demo_corpus）；文献检索、论文全文写作、模型调用不在本版。'"), '边界句文案不得改写');
});

test('T-24B F-T24-05/13 快速画像：下载按钮前移到摘要附近；长问题标题截断且完整问题进详情', () => {
  const fnStart = quickProfile.indexOf('export function renderQuickProfileExtrasHTML(');
  assert.ok(fnStart >= 0, '缺少 renderQuickProfileExtrasHTML');
  const fn = quickProfile.slice(fnStart);
  const iGrid = fn.indexOf('<div class="dp-grid"');
  const iActions = fn.indexOf('<div class="qp-actions">');
  const iCharts = fn.indexOf('<h4 class="dp-section-title">');
  assert.ok(iGrid >= 0 && iActions >= 0 && iActions < iGrid, '下载按钮区需前移到画像摘要之前（T-26A F-T26-05 320×640 无需滚动）');
  assert.ok(iCharts > iGrid && iCharts > iActions, '下载按钮区与画像摘要均需在图表之前（不再位于超长结果末尾）');
  assert.equal((quickProfile.match(/data-profile-download=/g) || []).length, 1, '下载按钮保持唯一');
  const modal = between(app, 'function renderNewModal()', 'function restoreNewFields(');
  const csvBody = modal.slice(modal.indexOf("body = `<p>${tagHtml('用户材料', 'demo')} 已在本地解析 CSV"), modal.indexOf("} else if (r.hasNotes)"));
  assert.ok(csvBody.includes('extras + columnsTable') && csvBody.indexOf('extras + columnsTable') < csvBody.indexOf('${stats}'), '快速画像结果需先渲染摘要/下载区（extras）再渲染长表格');
  assert.ok(app.includes('<details class="tech-details lr-question-full"><summary>完整研究问题</summary>'), '完整问题需保留在详情折叠中');
  assert.ok(modal.includes('const shortQuestion = fullQuestion.length > 20 ? `${fullQuestion.slice(0, 20)}…` : fullQuestion;'), '结果标题需截断长问题摘要');
  assert.ok(modal.includes('title="${esc(fullTitle)}"'), '结果标题需 title 保留完整问题');
  assert.match(css, /#localResultTitle\{[^}]*-webkit-line-clamp:\s*2/, '结果标题最多 2 行');
});

test('T-24B F-T24-14 折叠 finding 不输出指向未渲染 body 的 aria-controls', () => {
  const fb = between(app, 'function findingBlockHTML(', 'function gateClaimEvidenceHTML(');
  assert.ok(fb.includes(`aria-expanded="\${expanded ? 'true' : 'false'}"\${expanded ? \` aria-controls="fb-\${esc(f.id)}"\` : ''}`), 'aria-controls 仅在展开时输出');
  assert.equal(fb.includes(`aria-expanded="\${expanded ? 'true' : 'false'}" aria-controls="fb-`), false, '折叠时不得输出悬空 aria-controls');
  assert.ok(fb.includes('if (expanded) {') && fb.includes('id="fb-${esc(f.id)}"'), '展开时才渲染真实 body');
});

test('T-24B F-T24-11 决定卡顺序：gd-head → 涉及主张 → 动作/记录', () => {
  const dec = between(app, 'function gateDecisionColumnHTML()', 'function gateCardHTML()');
  const m = dec.match(/return `<section class="gate-decision-item[\s\S]*?<\/section>`;/);
  assert.ok(m, '缺少决定卡模板');
  const s = m[0];
  const iHead = s.indexOf('gd-head');
  const iClaim = s.indexOf('claimLine + body');
  assert.ok(iHead >= 0 && iClaim > iHead, '顺序必须为 gd-head → claimLine → body');
  assert.equal(s.includes('body + claimLine'), false, '涉及主张不得位于动作/记录之后');
  assert.ok(s.includes('aria-describedby="gd-claim-${esc(f.id)}"'), '保留 aria-describedby 关联');
});

test('T-24B F-T24-08 导出动作双标签统一（ready 导出研究档案 / done 查看导出清单，aria 保留上下文）', () => {
  const alert = between(app, 'function renderAlert()', 'function agentStates()');
  assert.ok(alert.includes('data-export="alert" aria-label="导出研究档案：完成提示">导出研究档案'), 'ready 顶部按钮需为「导出研究档案：完成提示」');
  assert.ok(alert.includes('aria-label="查看导出清单：完成提示">查看导出清单'), 'done 顶部按钮需为「查看导出清单：完成提示」');
  const fin = between(app, 'function finalizeCardHTML()', 'function buildStreamHTML()');
  assert.ok(fin.includes("const exportLabel = isDone ? '查看导出清单' : '导出研究档案';"), '定稿卡按钮标签需随 ready/done 统一');
  assert.ok(fin.includes("const exportAria = isDone ? '查看导出清单：定稿卡' : '导出研究档案：定稿卡';"), '定稿卡 aria-label 保留上下文且随状态一致');
  assert.ok(fin.includes('aria-label="${exportAria}">${exportLabel}</button>'), '定稿卡按钮需使用统一标签与 aria');
});
