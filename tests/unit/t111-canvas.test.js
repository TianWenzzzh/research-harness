'use strict';
// T-111 协作面板画布式实时流程图：静态/契约/CSS 卫生/预算与共享层锁定测试。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function cssHygiene(css) {
  const raw = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = new Map();
  const seenProps = new Map();
  let overriddenDeclarations = 0;
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(raw))) {
    const header = m[1].trim();
    if (!header || header.startsWith('@')) continue;
    for (const sel of header.split(',').map((x) => x.trim()).filter(Boolean)) {
      selectors.set(sel, (selectors.get(sel) || 0) + 1);
      for (const decl of m[2].split(';')) {
        const idx = decl.indexOf(':');
        if (idx < 0) continue;
        const prop = decl.slice(0, idx).trim().toLowerCase();
        if (!prop || prop.startsWith('--')) continue;
        const key = sel + '|' + prop;
        if (seenProps.has(key)) overriddenDeclarations += 1;
        else seenProps.set(key, true);
      }
    }
  }
  let duplicateSelectors = 0;
  for (const c of selectors.values()) if (c > 1) duplicateSelectors += c - 1;
  const refText = ['src/ui/harness.js', 'src/ui/app.js', 'src/ui/harness-template.html', 'src/ui/template.html', 'src/ui/styles.css']
    .map(read).join('\n');
  const tokens = new Set([...raw.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((x) => x[1]));
  const deadTokens = [...tokens].filter((c) => !new RegExp(`(?<![\\w-])${c.replace(/-/g, '\\-')}(?![\\w-])`).test(refText));
  return {
    duplicateSelectors,
    overriddenDeclarations,
    important: (raw.match(/!important/g) || []).length,
    deadTokens: deadTokens.length,
    deadSample: deadTokens.slice(0, 5)
  };
}

test('T-111 画布 JS 结构：drawCollabEdges/scheduleDrawEdges/collabEdges/arrowBadgeHTML/arrowLayerHTML 齐备，旧纵向箭头已移除', () => {
  const js = read('src/ui/harness.js');
  for (const needle of [
    'function drawCollabEdges(m)',
    'function scheduleDrawEdges()',
    'function arrowBadgeHTML(idx, srcRole, m)',
    'function arrowLayerHTML(m)',
    'id="collabEdges"',
    'class="t103b-canvas"',
    'class="t103b-arrows"',
    '<div class="t103b-ghead"><h4>Leader–Partner 协作画布</h4><span class="t103b-live">● 随运行状态更新</span></div>',
    't103bMk-',
    'marker-end="url(#t103bMk-'
  ]) {
    assert.ok(js.includes(needle), `harness.js 缺少画布契约片段：${needle}`);
  }
  assert.equal(js.includes('ARROW_SVG'), false, '不得保留旧 ARROW_SVG');
  assert.equal(/\barrowHTML\s*\(/.test(js), false, '不得保留旧 arrowHTML 函数/调用');
  assert.equal(js.includes('t103b-chain-label'), false, '不得保留旧接力文字标签');
  assert.equal((js.match(/id="collabEdges"/g) || []).length, 1, '画布内只生成一个 #collabEdges SVG');
  assert.ok(js.includes("requestAnimationFrame") && js.includes('edgeRaf'), 'scheduleDrawEdges 应用 requestAnimationFrame 去重');
  assert.ok(js.includes('viewBox') && js.includes('canvas.clientWidth') && js.includes('canvas.clientHeight'), 'SVG viewBox 应跟随画布真实宽高');
});

test('T-111 实时触发点与幂等：renderCollab/openCollab(unhide 后)/syncViewport 均触发重绘，隐藏/0 尺寸安全返回', () => {
  const js = read('src/ui/harness.js');
  const rc = js.slice(js.indexOf('function renderCollab()'), js.indexOf('function outputHTML('));
  assert.ok(rc.includes('scheduleDrawEdges();\n    }'), 'renderCollab 最后一行逻辑为 scheduleDrawEdges()');
  const oc = js.slice(js.indexOf('function openCollab(opts)'), js.indexOf('function closeCollab('));
  const unhideIdx = oc.indexOf('wrap.hidden = false;');
  const schedIdx = oc.indexOf('scheduleDrawEdges();');
  assert.ok(unhideIdx >= 0 && schedIdx > unhideIdx, 'openCollab 必须在 wrap.hidden=false 之后再调用 scheduleDrawEdges()');
  const sv = js.slice(js.indexOf('function syncViewport()'), js.indexOf('function updateAgentButtons()'));
  assert.ok(sv.includes("else if (state.panel === 'collab') { updateCollabSize(); scheduleDrawEdges(); }"), 'syncViewport 在 collab 打开时必须重算尺寸并重绘');
  assert.ok(js.includes('var liveMo = new MutationObserver(function ()') && js.includes("['#stream', '#statusChip', '#stageNow', '#stages', '#agentList', '#alertSlot']"), '实时 MutationObserver 必须覆盖 #stream/#statusChip/#stageNow/#stages/#agentList/#alertSlot');
  assert.ok(js.includes("else if (state.panel === 'collab') renderCollab();"), '状态/流 DOM 变化时必须触发 renderCollab');
  assert.ok(js.includes('if (!wrap || wrap.hidden) return;') && js.includes('if (!w || !h) return;'), '隐藏或 0 尺寸时必须安全跳过');
  assert.ok(js.includes('svg.innerHTML = MK_DEFS + paths.join(\'\')'), '每次重绘先清空并重建 defs 与 path（幂等、无重复 SVG/badge）');
});

test('T111-10 实时不重开更新：statText 归一「等你拍板→等待人工」、角色与闸门状态实时识别、重绘保持节点按钮焦点', () => {
  const js = read('src/ui/harness.js');
  assert.ok(js.includes("return el ? txt(el).replace(/等你拍板/g, '等待人工') : '';"), 'statText 应把 app 原文「等你拍板」归一为「等待人工」，避免 T-95 改写前读到旧状态');
  assert.ok(js.includes('var status = statText();'), 'readModel 使用归一后的 status');
  assert.ok(js.includes('cFocusSel') && js.includes("'data-t103b-node-detail'") && js.includes('t93FocusEl(cf2)'), 'renderCollab 重建 DOM 后必须按 data 属性恢复无 id 按钮焦点');
});

test('T111-11 闸门跳转焦点稳定：runGate 多次复核聚焦可见 data-gate-action 按钮，不回落 BODY', () => {
  const js = read('src/ui/harness.js');
  const rg = js.slice(js.indexOf('function focusGateAction()'), js.indexOf('function runAction('));
  assert.ok(rg.includes('function focusGateAction()') && rg.includes("qsa('#gateCard [data-gate-action]')"), '必须查找 #gateCard 内真实 data-gate-action 动作按钮');
  assert.ok(rg.includes('t93IsVisible(list[i])') && rg.includes("getAttribute('data-gate-action') === 'accept'"), '优先选择可见的「接受修改」按钮');
  assert.ok(rg.includes('gc.contains(ae) && ae.getAttribute(\'data-gate-action\')'), '已在闸门动作上时幂等不重复聚焦');
  assert.ok(rg.includes('setTimeout(focusGateAction, ms)') && rg.includes('[0, 16, 40, 100, 200, 320, 460, 700, 1000]'), '须多次复核聚焦覆盖 renderStream/locateGate 异步重建窗口');
  assert.ok(js.includes('function closeMobileDrawerIfOpen()') && js.includes('btnSideClose'), '窄屏须先关闭移动抽屉解除 #center inert，闸门动作才可聚焦');
  assert.equal(rg.includes('260'), false, '不得退回旧的 260ms 单次兜底');
});

test('T-111 768 口径与构建安全压缩：768 属 mid 两列、<768 才 narrow 单列；minifyJsWhitespace 保留受限产生式换行', () => {
  const js = read('src/ui/harness.js');
  assert.ok(js.includes("var narrow = window.innerWidth < 768;"), 'drawCollabEdges 仅 window.innerWidth < 768 使用窄屏直线');
  assert.ok(js.includes("var size = w >= 1200 ? 'wide' : (w >= 768 ? 'mid' : 'narrow');"), 'updateCollabSize 保持 768 为 mid');
  const bh = read('scripts/build_harness.mjs');
  assert.ok(bh.includes("nx.raw === '++' || nx.raw === '--'") && bh.includes('return|throw|break|continue|yield|async|let'), '换行压缩必须保留 return/async/yield 与 ++/-- 受限产生式换行');
  assert.ok(bh.includes('minifyJsWhitespace(bundleForMin)') && !/minifyJsWhitespace\(bundleProtected\)/.test(bh), '构建仍调用 minifyJsWhitespace(bundleForMin) 且不保留旧补丁标记');
  assert.equal(/minifyCssWhitespace\(/.test(bh), false, '不新增 minifyCssWhitespace');
});

test('T-111 边状态与产物 ID：4 色 marker、5 个真实交接产物前缀、边状态机与窄屏直线/宽屏曲线规则', () => {
  const js = read('src/ui/harness.js');
  assert.ok(js.includes("var EDGE_PFX = ['art-mission-brief-v', 'art-evidence-set-v', 'art-protocol-v', 'art-analysis-v', 'art-draft-v'];"), '5 个产物 ID 前缀契约');
  assert.ok(js.includes("var EDGE_SRC = ['conductor', 'scout', 'methodologist', 'analyst', 'synthesizer'];"), '5 个交接源节点顺序契约');
  assert.ok(js.includes("var MK_COLORS = { done: '#0B5E58', pending: '#A1A1AA', wait: '#92400E', active: '#18181B' };"), '4 色 marker 精确色值');
  assert.ok(js.includes('markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto"'), 'marker 尺寸与 refX/refY/orient 契约');
  assert.ok(js.includes("gs === '等待人工' ? 'wait' : (gs === '已完成' ? 'done' : (stageByNum(6, m).state === '运行中' ? 'active' : 'pending'))"), 'reviewer→gate 按闸门状态映射 wait/done/active/pending');
  assert.ok(js.includes("st = !srcDone ? 'pending' : (roleStatus(dstRoles[i], m) === '运行中' ? 'active' : 'done')"), '交接边按源完成与目标运行中映射 pending/active/done');
  assert.ok(js.includes('data-state="\' + st + \'"><span class="t103b-arrow-label" title="\' + e(id) + \'">\' + e(id) + \'</span>'), 'badge 文本与 title 均为真实 ID，未完成 label 为空');
  assert.ok(js.includes("'L'") && js.includes("'C'"), '同时实现窄屏直线 L 与宽屏三次贝塞尔 C');
});

test('T-111 画布 CSS：网格蛇形、闸门跨列、窄屏单列、节点 z-index、边 4 态、中点标签换行与 reduced-motion', () => {
  const css = read('src/ui/harness.css');
  for (const needle of [
    '.t103b-canvas{position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:150px;row-gap:46px;align-items:stretch;padding:12px;border:1px solid #E4E4E7;border-radius:10px;background:#FAFAFA;overflow:hidden}',
    '.t103b-leader-row{display:contents}',
    '.t103b-chain{display:contents}',
    '.t103b-arrows{display:contents}',
    '.t103b-gatebox{grid-column:1/-1;margin-top:0',
    '.t103-collab[data-t103b-size="narrow"] .t103b-canvas{grid-template-columns:minmax(0,1fr);column-gap:0;row-gap:46px;padding:10px 8px}',
    '.t103-collab[data-t103b-size="narrow"] .t103b-canvas>.t103b-gatebox{grid-column:auto}',
    '.t103b-node{position:relative;z-index:1;flex:none;width:100%',
    '.t103b-edges{position:absolute;left:0;top:0;width:100%;height:100%;z-index:0;pointer-events:none;overflow:visible}',
    '.t103b-edge{fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
    '.t103b-edge[data-state="pending"]{stroke:#A1A1AA;stroke-dasharray:3 4}',
    '.t103b-edge[data-state="done"]{stroke:#0B5E58}',
    '.t103b-edge[data-state="wait"]{stroke:#92400E;stroke-dasharray:4 4;animation:t103bDash 1.2s linear infinite}',
    '.t103b-edge[data-state="active"]{stroke:#18181B;stroke-dasharray:4 4;animation:t103bDash .9s linear infinite}',
    '@keyframes t103bDash{0%{stroke-dashoffset:0}100%{stroke-dashoffset:-16}}',
    '.t103b-arrow{position:absolute;z-index:2;display:inline-flex;align-items:center;justify-content:center;width:auto;min-height:0;max-width:128px;padding:1px 5px;border:1px solid #E4E4E7;border-radius:6px;background:#FFFFFF;color:#3F3F46;transform:translate(-50%,-50%);pointer-events:auto}',
    '.t103b-arrow[data-state="pending"]{display:none}',
    '.t103b-arrow-label{display:block;max-width:100%;font-family:var(--mono,monospace);font-size:12px;line-height:1.25;color:#3F3F46;white-space:normal;overflow-wrap:anywhere;text-align:center}',
    '.t103b-canvas .t103b-node[data-status-label="运行中"]{border-color:#18181B}',
    '.t103b-canvas .t103b-node[data-status-label="等待人工"]{border-color:#92400E}',
    '.t103b-canvas .t103b-node[data-status-label="已完成"]{border-color:#0F766E}',
    '.t103b-live{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:#3F3F46;margin-left:10px}',
    '.t103b-ghead{display:block;margin:0}',
    '@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}'
  ]) {
    assert.ok(css.includes(needle), `harness.css 缺少契约规则：${needle}`);
  }
  assert.equal(css.includes('.t103b-arrow svg'), false, '不得残留旧内联旋转箭头 SVG 样式');
  assert.equal(css.includes('.t103b-chain-label'), false, '不得残留死 class 样式');
});

test('T-111 CSS 卫生与设计红线：零余量线全达标、不新增 !important、T-111 新区块无违禁视觉属性', () => {
  const css = read('src/ui/harness.css');
  const h = cssHygiene(css);
  assert.ok(h.duplicateSelectors <= 479, `duplicateSelectors ≤479：实际 ${h.duplicateSelectors}`);
  assert.ok(h.overriddenDeclarations < 297, `overriddenDeclarations <297：实际 ${h.overriddenDeclarations}`);
  assert.ok(h.important <= 19, `important ≤19（未新增 !important）：实际 ${h.important}`);
  assert.equal(h.deadTokens, 0, `deadTokens 必须为 0：${h.deadSample.join(',')}`);
  assert.equal((css.match(/(?:^|[}\s]):root\s*\{/g) || []).length, 1, '仅 1 个 :root');
  assert.equal((css.match(/outline\s*:\s*none/g) || []).length, 0, '无裸 outline:none');
  const start = css.indexOf('.t103b-canvas{position:relative;display:grid');
  const block = css.slice(start);
  assert.equal(/linear-gradient|radial-gradient|backdrop-filter|999px|box-shadow|!important/.test(block), false, 'T-111 画布新区块无渐变/毛玻璃/胶囊/阴影/!important');
  assert.equal(/font-size:(?:[0-9]|1[01])(?:\.\d+)?px|font-weight:[7-9]00/.test(block), false, 'T-111 画布新区块无 <12px 小字或 ≥700 字重');
});

test('T-111 预算与共享层锁定：Harness gzip9 ≤223,397 且硬上限余量 ≥1.5KB，legacy/云端/共享 UI/云端源码不变', () => {
  const rel = fs.readFileSync(path.join(root, 'release/study-agent-harness.html'));
  const gz = zlib.gzipSync(rel, { level: 9 }).length;
  assert.ok(rel.length <= 962086, `Harness bytes ≤962,086：${rel.length}`);
  assert.ok(gz <= 223397, `Harness gzip9 ≤223,397（本轮任务收紧线）：实际 ${gz}`);
  assert.ok(224933 - gz >= 1536, `硬上限 224,933 余量 ≥1.5KB：实际余量 ${224933 - gz}`);
  const legacy = fs.readFileSync(path.join(root, 'release/study-agent.html'));
  assert.equal(legacy.length, 699675);
  assert.equal(sha256(legacy), '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba');
  const cloud = fs.readFileSync(path.join(root, 'release/study-agent-cloud.html'));
  assert.equal(cloud.length, 294813);
  assert.equal(sha256(cloud), '2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09');
  const locked = {
    'src/ui/app.js': 'd684ac03bd9df42b3dd905ba99f5ef0105509925a55a7e6a22f9d79df8d1fbe6',
    'src/ui/styles.css': '8f0f47591253d6341a18abedcbde485e8c3e986c28c7fdb04bab1521634f13ff',
    'src/ui/template.html': '360d36a86987adbd9e7f59e70970b05a769bdebd708037e7fb0f17d22655ffe9'
  };
  for (const [f, hash] of Object.entries(locked)) assert.equal(sha256(fs.readFileSync(path.join(root, f))), hash, `${f} 共享层哈希不得变化`);
  const js = read('src/ui/harness.js');
  assert.equal(/localStorage|sessionStorage|indexedDB/.test(js), false, 'harness.js 不写浏览器存储');
  assert.equal(/https?:\/\//.test(js), false, 'harness.js 无 http(s) 外链');
});

test('T-111 Chrome 审计脚本 scripts/t111_audit.mjs 存在且覆盖任务书关键检查项', () => {
  const s = read('scripts/t111_audit.mjs');
  for (const key of ['collabEdges', 't103b-edge', 't103b-arrow-label', 't103bMk-', 'prefers-reduced-motion', 'setViewport', 'localStorage']) {
    assert.ok(s.includes(key), `t111_audit.mjs 应覆盖 ${key}`);
  }
});
