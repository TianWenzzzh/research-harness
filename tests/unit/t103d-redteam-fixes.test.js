'use strict';
// T-103D 红队 T-103C 修复静态契约（先红后绿）：
// P1-02 T-95 排除新面板/.agent-open 属性；P1-03 真实 [data-card="draft"]/[data-claim]；
// P1-04 新建研究互斥；P2-05 角色主操作；P2-09 空闲 —；P2-10 中文词表；P2-12 SVG 关闭图标；
// P2-13 构建白名单收口；P2-14 侧栏 Tab 顺序（#btnNew → Agent 行 → #btnCollabPanel）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('T-103D P1-02：T-95 排除 #agentDetail/#collabPanel 与 .agent-open 属性，等待文案统一且不再无条件全局改写', () => {
  const js = read('src/ui/harness.js');
  assert.ok(js.includes("var t95SkipSel = '#agentDetail,#collabPanel'"), 'T-95 应定义新面板排除选择器');
  assert.ok(js.includes('p.closest(t95SkipSel)') && js.includes("el.closest('.agent-open')"), 'T-95 文本与属性应跳过新面板和 Agent 按钮');
  assert.equal(js.includes('t95Apply(document.body)'), false, '不应保留无条件 t95Apply(document.body)');
  assert.ok(js.includes('t95Apply(document.body, 1)'), '全局调用应带作用域参数');
  assert.ok(js.includes('等待人工闸门 · 等待你处理 '), '等待态统一文案应保留');
  assert.equal(/等待人工 · 等待你处理阻断项/.test(js), false, '不再生成易被二次映射成重复措辞的旧中间文案');
  assert.ok(js.includes('只记已写理由覆盖') && !js.includes('只记 overridden'), 'Reviewer 边界不得暴露 overridden 枚举');
});

test('T-103D P1-03：主张/草稿版本从真实 [data-card="draft"]/[data-claim] 读取，不依赖不存在的 #draftCard', () => {
  const js = read('src/ui/harness.js');
  assert.equal(js.includes('#draftCard'), false, 'harness.js 不得再引用 #draftCard');
  assert.ok(js.includes("qsa('#stream [data-card=\"draft\"] .claim[data-claim]')") && js.includes("qsa('#stream [data-claim]')"), 'readClaims 应读取真实草稿卡/[data-claim]');
  assert.ok(js.includes("document.querySelector('#stream [data-card=\"draft\"] .card-lead')"), '草稿版本应从真实草稿卡 lead 读取');
  assert.ok(js.includes('查看全部主张'), 'Synthesizer 详情应提供查看全部主张入口');
});

test('T-103D P1-04/P2-06/P2-07/P2-08：新建互斥、失败识别、重绘保焦点、方向键回当前行', () => {
  const js = read('src/ui/harness.js');
  assert.ok(js.includes("t.closest('#btnNew')) { closeAny(); return; }"), '详情/协作打开时点击新建研究应先关闭本层弹层');
  assert.ok(/\/失败\/\.test\(raw\)/.test(js), 'roleStatus 应识别 T-95 归一后的「失败」');
  assert.ok(js.includes("if (/失败/.test(m.status)) return m.alertText || '运行失败'") && js.includes("if (/失败/.test(m.status)) return '运行失败'"), '摘要与人工闸门应识别失败态');
  assert.ok(js.includes('var prevFocusId = actEl && actEl.id && panel.contains(actEl) ? actEl.id : \'\''), 'renderDetail 重绘前应记录面板内焦点 id');
  assert.ok(js.includes('if (prevFocusId) { var pf = byId(prevFocusId)'), 'renderDetail 重绘后应恢复焦点');
  assert.ok(js.includes('state.opener = target;'), '方向键切换角色后应同步 opener 为当前行');
});

test('T-103D P2-05/P2-09/P2-10/P2-11/P2-12：角色主操作、空闲 —、中文词表、完成态审稿文案、SVG 关闭图标', () => {
  const js = read('src/ui/harness.js');
  assert.ok(js.includes("(role === 'conductor' || role === 'reviewer')) primary = { a: 'handle'"), '仅 Leader/Reviewer 在等待态拥有去处理主操作');
  assert.ok(js.includes("role === 'scout' && m.evidenceCount > 0 && hasTab('evidence')) primary = { a: 'evidence'") && js.includes("role === 'synthesizer' && m.claimCount > 0 && hasTab('evidence')) primary = { a: 'claims'") && js.includes("(role === 'methodologist' || role === 'analyst')"), 'Scout/Synthesizer/Design/Analyst 按职责给主操作');
  assert.ok(js.includes("var cTr = idle ? '—' : (String(m.traceCount) + ' 条')") && js.includes("var cArt = idle ? '—'"), '空闲计数应显示 —');
  assert.ok(js.includes("function zhTrace(s)") && js.includes('已写理由覆盖') && js.includes('需补证据') && js.includes("'重要'") && js.includes('已接受修改/解决'), '事件枚举与完成态审稿文案应中文化');
  assert.equal(js.includes("'无依据'"), false, '不得回退旧词表 无依据（统一为 需补证据）');
  assert.equal(/>×<\/button>/.test(js), false, '关闭按钮不得使用字面 ×');
  assert.ok(js.includes('var CLOSE_SVG =') && js.includes('width="16" height="16" aria-hidden="true"'), '关闭按钮应使用 16px 线性 SVG');
});

test('T-103D P2-13/P2-14：构建白名单收口与侧栏 Tab 顺序；T-111 画布蛇形/窄屏单列可读布局', () => {
  const bh = read('scripts/build_harness.mjs');
  assert.equal(/minifyCssWhitespace\(/.test(bh), false, '构建脚本不再新增 CSS 压缩函数（CSS 源文件已紧凑）');
  assert.equal(/minifyJsWhitespace\(bundleProtected\)/.test(bh), false, '构建脚本不保留旧 T-103B 压缩补丁标记');
  assert.ok(bh.includes('minifyJsWhitespace(bundleForMin)') && bh.includes('openExportModal(kind, triggerEl)'), '仅复用既有 minifyJsWhitespace 并保留 t92 定位签名');
  const tpl = read('src/ui/harness-template.html');
  const iNew = tpl.indexOf('id="btnNew"');
  const iList = tpl.indexOf('id="agentList"');
  const iCollab = tpl.indexOf('id="btnCollabPanel"');
  const iFoot = tpl.indexOf('id="sideFoot"');
  assert.ok(iNew > 0 && iNew < iList && iList < iCollab && iCollab < iFoot, '侧栏 DOM/Tab 顺序应为 #btnNew → #agentList → #btnCollabPanel → #sideFoot');
  const css = read('src/ui/harness.css');
  assert.ok(css.includes('.t103b-chain{display:contents}') && css.includes('.t103b-leader-row{display:contents}'), 'T-111 节点容器应以 display:contents 参与画布网格');
  assert.ok(css.includes('.t103b-canvas{position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))'), 'T-111 画布应为 2 列网格');
  assert.ok(css.includes('.t103-collab[data-t103b-size="narrow"] .t103b-canvas{grid-template-columns:minmax(0,1fr);column-gap:0;row-gap:46px;padding:10px 8px}'), 'T-111 窄屏画布应为单列垂直流程');
  assert.ok(css.includes('.t103b-gatebox{grid-column:1/-1;margin-top:0'), '人工闸门在宽/中屏跨两列');
  assert.ok(css.includes('.t103b-arrow{position:absolute;z-index:2;display:inline-flex') && css.includes('max-width:128px'), '交接标签应为绝对定位画布边标签且不超宽');
  assert.ok(css.includes('.t103b-arrow-label{display:block;max-width:100%;font-family:var(--mono,monospace);font-size:12px;line-height:1.25;color:#3F3F46;white-space:normal;overflow-wrap:anywhere;text-align:center}'), '产物 ID 标签应完整换行、不省略不溢出');
  assert.ok(css.includes('.t103b-node{position:relative;z-index:1;flex:none;width:100%'), '节点应位于连线上方并占满格宽');
  assert.ok(css.includes('#agentList{min-height:312px}'), 'Agent 列表应预留高度避免入口 CLS');
  assert.ok(css.includes('T-103B Agent 详情') && css.includes('prefers-reduced-motion:reduce'), 'CSS 应保留标记与 reduced-motion');
});

test('T-103E R2：空闲 Leader 摘要保留标签；Harness 可见「无依据」经 T-95 统一为「需补证据」（不改共享 app.js）', () => {
  const js = read('src/ui/harness.js');
  assert.ok(js.includes("var evLabel = idle ? '证据卡 —' :"), '空闲 evidence 计数应保留「证据卡 —」标签');
  assert.ok(js.includes("var decLabel = idle ? '人工决定 —' :"), '空闲 decisions 计数应保留「人工决定 —」标签');
  assert.ok(js.includes("[/无依据/g, '需补证据']"), 'T-95 应把可见「无依据」映射为「需补证据」');
  assert.ok(js.includes("cat: (titleEl ? txt(titleEl) : '').replace(/无依据/g, '需补证据')"), '排除 T-95 的详情面板读取类别时也统一词表');
  assert.ok(js.includes("[/\\bneeds_evidence\\b/g, '需补证据']") && js.includes(".replace(/\\bno_evidence\\b/g, '需补证据')"), '事件枚举 no_evidence/needs_evidence 统一为需补证据');
  const app = read('src/ui/app.js');
  assert.ok(app.includes("no_evidence: '无依据'"), '共享 app.js 保持未改（不得修改共享层）');
  const rt = read('tests/redteam/t103c-agent-collab.mjs');
  assert.ok(rt.includes("ci.counts.evidence === '证据卡 —'") && rt.includes("ci.counts.decisions === '人工决定 —'") && rt.includes('catCopy.oldCat === 0 && catCopy.newCat > 0'), '红队 R2 断言已加强（不放宽）');
});
