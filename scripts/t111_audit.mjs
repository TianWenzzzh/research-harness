// T-111 画布式实时流程图 · 独立 Chrome/CDP 审计（只读 release/study-agent-harness.html）。
// 覆盖：7 节点顺序与蛇形网格、6 条 path.t103b-edge、4 色 marker/4 状态描边与节点边框、5 个产物 ID badge（文本/title/换行/中点不压卡）、
// wait/active 流动虚线动画、idle badge 隐藏且全 pending、实时 resize 重绘（1440→1024→320→1440）与幂等、320 单列直线、
// reduced-motion 全局禁动画、无假数据/时间戳/百分比/存储/外链、legacy/云端/共享层哈希锁定、CSS 卫生与 gzip 收紧线。
// 用法：CHROME_BIN=/opt/google/chrome/chrome node scripts/t111_audit.mjs [--out private/t111] [--shots private/t111]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
let outDir = join(root, 'private/t111');
let shotsDir = '';
for (let i = 2; i < process.argv.length; i += 1) {
  if (process.argv[i] === '--out') outDir = resolve(process.argv[++i]);
  else if (process.argv[i] === '--shots') shotsDir = resolve(process.argv[++i]);
}
shotsDir = shotsDir || outDir;
mkdirSync(shotsDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const readText = (rel) => readFileSync(join(root, rel), 'utf8');
const results = [];
function check(id, ok, detail) {
  results.push({ id, ok: Boolean(ok), detail: detail === undefined ? null : detail });
  if (!ok) console.error('FAIL', id, JSON.stringify(detail).slice(0, 1200));
}

// ---------- 静态检查 ----------
function hygiene(rawCss) {
  const raw = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');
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
  const refText = ['src/ui/harness.js', 'src/ui/app.js', 'src/ui/harness-template.html', 'src/ui/template.html', 'src/ui/styles.css'].map(readText).join('\n');
  const tokens = new Set([...raw.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((x) => x[1]));
  const dead = [...tokens].filter((c) => !new RegExp(`(?<![\\w-])${c.replace(/-/g, '\\-')}(?![\\w-])`).test(refText));
  return {
    duplicateSelectors,
    overriddenDeclarations,
    important: (raw.match(/!important/g) || []).length,
    deadTokens: dead.length,
    rootBlocks: (raw.match(/(?:^|[}\s]):root\s*\{/g) || []).length,
    outlineNone: (raw.match(/outline\s*:\s*none/g) || []).length
  };
}

(() => {
  const legacy = readFileSync(join(root, 'release/study-agent.html'));
  check('static-legacy-locked', legacy.length === 699675 && sha256(legacy) === '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba', { bytes: legacy.length, sha256: sha256(legacy) });
  const cloud = readFileSync(join(root, 'release/study-agent-cloud.html'));
  check('static-cloud-locked', cloud.length === 294813 && sha256(cloud) === '2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09', { bytes: cloud.length, sha256: sha256(cloud) });
  const locked = {
    'src/ui/app.js': 'd684ac03bd9df42b3dd905ba99f5ef0105509925a55a7e6a22f9d79df8d1fbe6',
    'src/ui/styles.css': '8f0f47591253d6341a18abedcbde485e8c3e986c28c7fdb04bab1521634f13ff',
    'src/ui/template.html': '360d36a86987adbd9e7f59e70970b05a769bdebd708037e7fb0f17d22655ffe9'
  };
  const badLocked = Object.entries(locked).filter(([f, h]) => sha256(readFileSync(join(root, f))) !== h).map(([f]) => f);
  check('static-shared-ui-locked', badLocked.length === 0, { badLocked });

  const rel = readFileSync(join(root, 'release/study-agent-harness.html'));
  const gz = gzipSync(rel, { level: 9 }).length;
  const perfSrc = readText('scripts/perf_budget.mjs');
  check('static-harness-budget', rel.length <= 962086 && gz <= 223397 && (224933 - gz) >= 1536 && perfSrc.includes('harness: 962086') && perfSrc.includes('harness: 224933'), { bytes: rel.length, gzip9: gz, hardCapReserve: 224933 - gz });

  const css = readText('src/ui/harness.css');
  const h = hygiene(css);
  check('static-css-hygiene', h.duplicateSelectors <= 479 && h.overriddenDeclarations < 297 && h.important <= 19 && h.deadTokens === 0 && h.rootBlocks === 1 && h.outlineNone === 0, h);

  const js = readText('src/ui/harness.js');
  check('static-no-storage-no-external-no-old-arrow', !/localStorage|sessionStorage|indexedDB/.test(js) && !/https?:\/\//.test(js) && !js.includes('ARROW_SVG') && !/\barrowHTML\s*\(/.test(js), null);
})();

// ---------- Chrome CDP ----------
const chromeBin = process.env.CHROME_BIN || '/opt/google/chrome/chrome';
const ud = mkdtempSync(join(tmpdir(), 't111-audit-'));
const proc = spawn(chromeBin, [
  '--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--no-first-run', '--disable-background-networking', '--window-size=1440,900', '--remote-debugging-port=0',
  `--user-data-dir=${ud}`, 'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'] });

class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('ws open failed'))); });
    this.ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id) {
        const p = this.pending.get(m.id);
        if (!p) return;
        this.pending.delete(m.id); clearTimeout(p.t);
        if (m.error) p.rej(new Error(p.method + ': ' + m.error.message)); else p.res(m.result);
        return;
      }
      for (const fn of this.handlers.get(m.method) || []) { try { fn(m.params); } catch { /* ignore */ } }
    });
  }
  send(method, params = {}, sid) {
    const id = this.id++;
    const msg = { id, method, params };
    if (sid) msg.sessionId = sid;
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.pending.delete(id); rej(new Error(method + ' timeout')); }, 30000);
      this.pending.set(id, { res, rej, t, method });
      this.ws.send(JSON.stringify(msg));
    });
  }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

// 页面内几何与状态采集器（纯只读，不改产品状态）
const SNAP_FN = `(() => {
  const wrap = document.getElementById('collabPanel');
  if (!wrap) return { exists: false };
  const d = document.getElementById('collabDialog');
  const canvas = wrap.querySelector('.t103b-canvas');
  const svg = document.getElementById('collabEdges');
  const dr = d.getBoundingClientRect();
  const cr = canvas ? canvas.getBoundingClientRect() : null;
  const nodes = [...wrap.querySelectorAll('[data-collab-node]')].map((n) => {
    const r = n.getBoundingClientRect();
    const cs = getComputedStyle(n);
    return { id: n.getAttribute('data-collab-node'), st: n.getAttribute('data-status-label'), l: r.left, r: r.right, t: r.top, b: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2, w: r.width, h: r.height, sw: n.scrollWidth, cw: n.clientWidth, borderColor: cs.borderTopColor, borderLeftWidth: cs.borderLeftWidth, text: (n.textContent || '').replace(/\\s+/g, ' ').trim(), btns: [...n.querySelectorAll('button')].map((b) => ({ t: (b.textContent || '').trim(), h: b.getBoundingClientRect().height, detail: b.getAttribute('data-t103b-node-detail') || '', goto: b.getAttribute('data-t103b-goto-gate') || '' })) };
  });
  const paths = svg ? [...svg.querySelectorAll('path.t103b-edge')].map((p) => { const cs = getComputedStyle(p); return { edge: p.getAttribute('data-edge'), state: p.getAttribute('data-state'), markerEnd: p.getAttribute('marker-end') || '', d: p.getAttribute('d') || '', stroke: cs.stroke, dasharray: cs.strokeDasharray, dashoffset: cs.strokeDashoffset, anim: cs.animationName, dur: cs.animationDuration, iter: cs.animationIterationCount, transDur: cs.transitionDuration }; }) : [];
  const markers = svg ? [...svg.querySelectorAll('defs marker')].map((m) => ({ id: m.id, mw: m.getAttribute('markerWidth'), mh: m.getAttribute('markerHeight'), refX: m.getAttribute('refX'), refY: m.getAttribute('refY'), orient: m.getAttribute('orient'), d: (m.querySelector('path') || {}).getAttribute ? m.querySelector('path').getAttribute('d') : '', fill: m.querySelector('path') ? m.querySelector('path').getAttribute('fill') : '' })) : [];
  const badges = [...wrap.querySelectorAll('.t103b-arrow')].map((b) => {
    const l = b.querySelector('.t103b-arrow-label');
    const r = b.getBoundingClientRect();
    const cs = getComputedStyle(b);
    const lcs = l ? getComputedStyle(l) : null;
    return { edge: b.getAttribute('data-edge'), state: b.getAttribute('data-state'), display: cs.display, pos: cs.position, z: cs.zIndex, maxW: cs.maxWidth, br: cs.borderTopLeftRadius, bg: cs.backgroundColor, pe: cs.pointerEvents, w: r.width, h: r.height, l: r.left, r: r.right, t: r.top, b: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2, styleLeft: b.style.left, styleTop: b.style.top, label: l ? l.textContent : null, title: l ? l.getAttribute('title') : null, lsw: l ? l.scrollWidth : 0, lcw: l ? l.clientWidth : 0, lh: l ? l.getBoundingClientRect().height : 0, ws: lcs ? lcs.whiteSpace : '', ow: lcs ? lcs.overflowWrap : '', to: lcs ? lcs.textOverflow : '', fs: lcs ? parseFloat(lcs.fontSize) : 0, anim: cs.animationName };
  });
  const svgcs = svg ? getComputedStyle(svg) : null;
  const ccs = canvas ? getComputedStyle(canvas) : null;
  const chain = [...wrap.querySelectorAll('.t103b-chain [data-collab-node]')].map((n) => n.getAttribute('data-collab-node'));
  return {
    exists: true, open: !wrap.hidden,
    size: d.getAttribute('data-t103b-size'),
    rect: { w: dr.width, h: dr.height, l: dr.left, cx: dr.left + dr.width / 2 },
    overflow: document.documentElement.scrollWidth - innerWidth,
    dialogSw: d.scrollWidth, dialogCw: d.clientWidth, dialogAnim: getComputedStyle(d).animationName,
    text: (wrap.textContent || '').replace(/\\s+/g, ' ').trim(),
    storage: [localStorage.length, sessionStorage.length],
    nodes, chain, paths, markers, badges,
    svgCount: wrap.querySelectorAll('svg.t103b-edges').length,
    svgInfo: svg ? { id: svg.id, ariaHidden: svg.getAttribute('aria-hidden'), focusable: svg.getAttribute('focusable'), viewBox: svg.getAttribute('viewBox') || '', inner: svg.innerHTML, pos: svgcs.position, z: svgcs.zIndex, pe: svgcs.pointerEvents } : null,
    canvasInfo: canvas ? { cols: ccs.gridTemplateColumns.split(' ').filter(Boolean).length, bg: ccs.backgroundColor, br: ccs.borderTopLeftRadius, display: ccs.display, cw: canvas.clientWidth, ch: canvas.clientHeight, l: cr.left, r: cr.right, t: cr.top, b: cr.bottom } : null,
    leaderRowDisplay: wrap.querySelector('.t103b-leader-row') ? getComputedStyle(wrap.querySelector('.t103b-leader-row')).display : null,
    chainDisplay: wrap.querySelector('.t103b-chain') ? getComputedStyle(wrap.querySelector('.t103b-chain')).display : null,
    arrowsDisplay: wrap.querySelector('.t103b-arrows') ? getComputedStyle(wrap.querySelector('.t103b-arrows')).display : null,
    ghead: wrap.querySelector('.t103b-ghead h4') ? wrap.querySelector('.t103b-ghead h4').textContent : '',
    live: wrap.querySelector('.t103b-live') ? wrap.querySelector('.t103b-live').textContent : '',
    animTotal: (() => { let n = 0; const els = [d].concat([...d.querySelectorAll('*')]); for (const el of els) { const s = getComputedStyle(el); if (s.animationName !== 'none' && parseFloat(s.animationDuration) > 0) n += 1; } return n; })()
  };
})()`;

function snakeOk(s, narrow) {
  if (!s || !s.canvasInfo || s.nodes.length !== 7) return false;
  const N = Object.fromEntries(s.nodes.map((n) => [n.id, n]));
  const order = s.nodes.map((n) => n.id).join(',') === 'conductor,scout,methodologist,analyst,synthesizer,reviewer,gate';
  const chainOk = s.chain.join(',') === 'scout,methodologist,analyst,synthesizer,reviewer';
  if (!order || !chainOk) return false;
  if (narrow) {
    const ids = ['conductor', 'scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer', 'gate'];
    return s.canvasInfo.cols === 1 && ids.every((id, i) => {
      const n = N[id];
      return Math.abs(n.l - N.conductor.l) <= 2 && (i === 0 || n.t > N[ids[i - 1]].b - 1);
    });
  }
  return s.canvasInfo.cols === 2 &&
    Math.abs(N.conductor.t - N.scout.t) <= 2 && N.conductor.r < N.scout.l &&
    Math.abs(N.methodologist.t - N.analyst.t) <= 2 && N.methodologist.l < N.analyst.l &&
    Math.abs(N.synthesizer.t - N.reviewer.t) <= 2 && N.synthesizer.l < N.reviewer.l &&
    N.methodologist.t > N.conductor.b && N.methodologist.t > N.scout.b &&
    N.synthesizer.t > N.methodologist.b && N.synthesizer.t > N.analyst.b &&
    N.gate.t > N.reviewer.b && N.gate.t > N.synthesizer.b &&
    Math.abs(N.gate.l - N.conductor.l) <= 2 && Math.abs(N.gate.r - N.scout.r) <= 2;
}

function badgesOk(s, expectedIds) {
  if (s.badges.length !== 5) return false;
  const N = Object.fromEntries(s.nodes.map((n) => [n.id, n]));
  const pairs = [['conductor', 'scout'], ['scout', 'methodologist'], ['methodologist', 'analyst'], ['analyst', 'synthesizer'], ['synthesizer', 'reviewer']];
  return s.badges.every((b, i) => {
    if (b.edge !== String(i) || b.state !== 'done' || b.display === 'none' || b.w <= 0) return false;
    if (b.label !== expectedIds[i] || b.title !== expectedIds[i]) return false;
    if (b.lsw > b.lcw + 1 || b.ws !== 'normal' || b.ow !== 'anywhere' || b.to === 'ellipsis' || b.fs < 12 || b.maxW !== '128px') return false;
    if (b.pos !== 'absolute' || b.z !== '2') return false;
    const [src, dst] = [N[pairs[i][0]], N[pairs[i][1]]];
    if (!src || !dst) return false;
    const sameRow = Math.abs(src.cy - dst.cy) < 12;
    const ex = sameRow ? (src.r + dst.l) / 2 : (src.cx + dst.cx) / 2;
    const ey = sameRow ? (src.cy + dst.cy) / 2 : (src.b + dst.t) / 2;
    if (Math.abs(b.cx - ex) > 2.5 || Math.abs(b.cy - ey) > 2.5) return false;
    // 不压任何节点卡片（允许 0.5px 边界舍入容差）
    for (const n of s.nodes) {
      if (b.l < n.r - 0.5 && b.r > n.l + 0.5 && b.t < n.b - 0.5 && b.b > n.t + 0.5) return false;
    }
    return b.l >= s.canvasInfo.l - 1 && b.r <= s.canvasInfo.r + 1;
  });
}

const EXPECTED_IDS = ['art-mission-brief-v1', 'art-evidence-set-v1', 'art-protocol-v1', 'art-analysis-v1', 'art-draft-v1'];

function copyClean(text, mode) {
  const required = ['Leader–Partner', '由本次运行记录映射 · 不是实时对话', '人工闸门', '不是第 7 个 Agent，也不是第 8 阶段', '人工覆盖，不算系统通过', 'Leader–Partner 协作画布', '● 随运行状态更新'];
  const banned = /正在思考|正在输入|预计剩余|模拟进度|在线状态|假消息|localStorage|sessionStorage|indexedDB/;
  const timeOrPct = /\d{4}-\d{2}-\d{2}|\b\d{1,2}:\d{2}(:\d{2})?\b|\d+(\.\d+)?%/;
  const artIds = /art-[a-z-]+-v\d+|fnd-\d+|clm-\d+/;
  return {
    ok: required.every((t) => text.includes(t)) && !banned.test(text) && !timeOrPct.test(text) && (mode === 'idle' ? !artIds.test(text) : true),
    missing: required.filter((t) => !text.includes(t)),
    banned: banned.test(text),
    timeOrPct: (text.match(timeOrPct) || []).slice(0, 3),
    idleArt: mode === 'idle' ? (text.match(artIds) || []).slice(0, 3) : []
  };
}

async function main() {
  let cdp;
  const shots = [];
  const consoleErrors = [], pageErrors = [], external = [];
  try {
    const pf = join(ud, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(pf)) { if (Date.now() - t0 > 20000) throw new Error('chrome start timeout'); await sleep(50); }
    const [port, wsPath] = readFileSync(pf, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${port}${wsPath}`);
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const sid = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    const send = (m, p = {}) => cdp.send(m, p, sid);
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') consoleErrors.push(String(p.args?.map((a) => a.value ?? a.description ?? '').join(' ') || '').slice(0, 200)); });
    cdp.on('Runtime.exceptionThrown', (p) => pageErrors.push(String(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '').slice(0, 200)));
    cdp.on('Network.requestWillBeSent', (p) => { const u = String(p.request?.url || ''); if (u && !u.startsWith('file:') && !u.startsWith('data:')) external.push(u); });

    const ev = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'eval');
      return r.result?.value;
    };
    const waitFor = async (expr, desc, timeout = 30000) => {
      const t = Date.now();
      while (Date.now() - t < timeout) {
        try { if (await ev(`Boolean(${expr})`)) return; } catch { /* retry */ }
        await sleep(60);
      }
      throw new Error('waitFor ' + desc);
    };
    const snap = () => ev(SNAP_FN);
    const setViewport = async (w, h, fireResize) => {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      if (fireResize) await ev("window.dispatchEvent(new Event('resize')); true");
      await sleep(320);
    };
    const navigate = async (w, h) => {
      await setViewport(w, h, false);
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
      await send('Page.navigate', { url: pathToFileURL(join(root, 'release/study-agent-harness.html')).href });
      await waitFor("window.__harnessLazyReady === true", 'lazy ready', 20000);
      await sleep(400);
    };
    const openCollab = async () => {
      await ev(`(async () => { const s = (ms) => new Promise((r) => setTimeout(r, ms)); const side = document.getElementById('sidebar'); if (innerWidth <= 1023 && !side.classList.contains('open')) { document.getElementById('btnMobileAgents').click(); await s(180); } document.getElementById('btnCollabPanel').click(); await s(200); return true; })()`);
      await waitFor("document.getElementById('collabPanel') && !document.getElementById('collabPanel').hidden && document.querySelectorAll('#collabEdges path.t103b-edge').length === 6 && document.querySelectorAll('#collabPanel .t103b-arrow[style*=\"left:\"]').length === 5", 'collab drawn', 10000);
      await sleep(120);
    };
    const closeCollab = async () => {
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      await sleep(180);
      await ev("(() => { const s = document.getElementById('sidebar'); if (innerWidth <= 1023 && s.classList.contains('open')) { const c = document.getElementById('btnSideClose'); if (c) c.click(); } return true; })()");
      await sleep(120);
    };
    const toWait = async () => {
      await ev("document.getElementById('btnLoadDemo').click(); true");
      await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", 'demo waiting', 45000);
      await sleep(400);
    };
    const shot = async (name, selector) => {
      let clip;
      if (selector) {
        clip = await ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.max(0, r.left), y: Math.max(0, r.top), width: Math.min(innerWidth, r.width), height: Math.min(innerHeight, r.height), scale: 1 }; })()`);
      }
      const full = await send('Page.captureScreenshot', { format: 'png' });
      const f1 = join(shotsDir, name + '.png');
      writeFileSync(f1, Buffer.from(full.data, 'base64'));
      shots.push(f1);
      if (selector && clip) {
        const c = await send('Page.captureScreenshot', { format: 'png', clip });
        const f2 = join(shotsDir, name + '-dialog.png');
        writeFileSync(f2, Buffer.from(c.data, 'base64'));
        shots.push(f2);
      }
    };

    // ========== 1. 1440×900 idle ==========
    await navigate(1440, 900);
    await openCollab();
    const idle = await snap();
    check('idle-nodes-order', snakeOk(idle, false), { ids: idle.nodes.map((n) => n.id), chain: idle.chain, cols: idle.canvasInfo?.cols });
    check('idle-display-contents', idle.leaderRowDisplay === 'contents' && idle.chainDisplay === 'contents' && idle.arrowsDisplay === 'contents', { l: idle.leaderRowDisplay, c: idle.chainDisplay, a: idle.arrowsDisplay });
    check('idle-svg-viewbox-markers', idle.svgCount === 1 && idle.svgInfo.ariaHidden === 'true' && idle.svgInfo.focusable === 'false' && idle.svgInfo.pos === 'absolute' && idle.svgInfo.z === '0' && idle.svgInfo.pe === 'none' &&
      idle.svgInfo.viewBox === `0 0 ${idle.canvasInfo.cw} ${idle.canvasInfo.ch}` &&
      idle.markers.length === 4 &&
      ['done', 'pending', 'wait', 'active'].every((k, i) => {
        const m = idle.markers[i];
        return m && m.id === 't103bMk-' + k && m.mw === '10' && m.mh === '10' && m.refX === '9' && m.refY === '5' && m.orient === 'auto' && m.d === 'M0,0 L10,5 L0,10 z' && m.fill === ['#0B5E58', '#A1A1AA', '#92400E', '#18181B'][i];
      }), { viewBox: idle.svgInfo?.viewBox, markers: idle.markers });
    check('idle-paths-all-pending', idle.paths.length === 6 && idle.paths.every((p, i) => p.edge === String(i) && p.state === 'pending' && p.stroke === 'rgb(161, 161, 170)' && p.markerEnd === 'url(#t103bMk-pending)' && p.anim === 'none' && p.d.length > 5), idle.paths.map((p) => p.state));
    check('idle-badges-hidden-empty', idle.badges.length === 5 && idle.badges.every((b, i) => b.edge === String(i) && b.state === 'pending' && b.display === 'none' && b.w === 0 && b.label === '' && b.title === ''), idle.badges.map((b) => ({ s: b.state, d: b.display, l: b.label })));
    const idleCopy = copyClean(idle.text, 'idle');
    check('idle-copy-clean', idleCopy.ok && idle.ghead === 'Leader–Partner 协作画布' && idle.live === '● 随运行状态更新' && !/art-/.test(idle.text), idleCopy);
    check('idle-node-contract', idle.nodes.filter((n) => n.id !== 'gate').every((n) => n.btns.some((b) => b.detail === n.id && b.t === '查看详情' && b.h <= 40)) && idle.nodes.find((n) => n.id === 'gate').btns.length === 0 && idle.nodes.every((n) => n.sw <= n.cw + 1), { nodes: idle.nodes.map((n) => n.id + ':' + n.sw + '/' + n.cw) });
    check('idle-canvas-style-storage', idle.canvasInfo.display === 'grid' && idle.canvasInfo.bg === 'rgb(250, 250, 250)' && parseFloat(idle.canvasInfo.br) === 10 && idle.overflow <= 0 && idle.dialogSw <= idle.dialogCw + 1 && idle.storage[0] === 0 && idle.storage[1] === 0, { canvas: idle.canvasInfo, overflow: idle.overflow });
    await shot('t111-1440x900-idle', '#collabDialog');

    // ========== 2. 1440×900 等待人工态（真实演示运行） ==========
    await closeCollab();
    await toWait();
    await openCollab();
    const w1440 = await snap();
    check('wait-nodes-order-states', snakeOk(w1440, false) && (() => { const N = Object.fromEntries(w1440.nodes.map((n) => [n.id, n])); return N.conductor.st === '等待人工' && N.scout.st === '已完成' && N.reviewer.st === '等待人工' && N.gate.st === '等待人工'; })(), { nodes: w1440.nodes.map((n) => n.id + ':' + n.st) });
    check('wait-6-edges-states-markers', w1440.paths.length === 6 && w1440.paths.every((p, i) => p.edge === String(i) && p.markerEnd === `url(#t103bMk-${p.state})` && p.d.length > 5) &&
      w1440.paths.slice(0, 5).every((p) => p.state === 'done' && p.stroke === 'rgb(11, 94, 88)' && p.d.includes('C') && p.anim === 'none') &&
      w1440.paths[5].state === 'wait' && w1440.paths[5].stroke === 'rgb(146, 64, 14)', w1440.paths.map((p) => p.state + '/' + p.stroke + '/' + p.anim));
    const dash0 = await ev("getComputedStyle(document.querySelectorAll('#collabEdges path.t103b-edge')[5]).strokeDashoffset");
    await sleep(320);
    const dash1 = await ev("getComputedStyle(document.querySelectorAll('#collabEdges path.t103b-edge')[5]).strokeDashoffset");
    check('wait-flow-dash-animation', w1440.paths[5].anim === 't103bDash' && w1440.paths[5].dur === '1.2s' && w1440.paths[5].iter === 'infinite' && dash0 !== dash1, { anim: w1440.paths[5].anim, dur: w1440.paths[5].dur, iter: w1440.paths[5].iter, dash0, dash1 });
    check('wait-5-badges-midpoint-text-overflow', badgesOk(w1440, EXPECTED_IDS), w1440.badges.map((b) => ({ e: b.edge, l: b.label, t: b.title, sw: b.lsw, cw: b.lcw, cx: b.cx, cy: b.cy })));
    check('wait-node-border-colors', (() => {
      const N = Object.fromEntries(w1440.nodes.map((n) => [n.id, n]));
      return N.scout.borderColor === 'rgb(15, 118, 110)' && N.methodologist.borderColor === 'rgb(15, 118, 110)' && N.synthesizer.borderColor === 'rgb(15, 118, 110)' && N.conductor.borderColor === 'rgb(146, 64, 14)';
    })(), w1440.nodes.map((n) => n.id + ':' + n.st + ':' + n.borderColor));

    // 非破坏探针验证 active / 运行中 / pending 的计算态（用完立即移除并恢复原 DOM）
    const probes = await ev(`(() => {
      const svg = document.getElementById('collabEdges');
      const canvas = svg.parentElement;
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('class', 't103b-edge'); p.setAttribute('data-state', 'active'); p.setAttribute('d', 'M0,0 L1,1');
      svg.appendChild(p);
      const pcs = getComputedStyle(p);
      const activeProbe = { stroke: pcs.stroke, anim: pcs.animationName, dur: pcs.animationDuration, iter: pcs.animationIterationCount };
      svg.removeChild(p);
      const d = document.createElement('div');
      d.className = 't103b-node'; d.setAttribute('data-status-label', '运行中'); d.style.position = 'absolute'; d.style.left = '-9999px';
      canvas.appendChild(d);
      const borderRunning = getComputedStyle(d).borderTopColor;
      canvas.removeChild(d);
      return { activeProbe, borderRunning, afterPaths: svg.querySelectorAll('path.t103b-edge').length, afterNodes: canvas.querySelectorAll('[data-collab-node]').length };
    })()`);
    check('probe-active-edge-and-running-border-color', probes.activeProbe.stroke === 'rgb(24, 24, 27)' && probes.activeProbe.anim === 't103bDash' && probes.activeProbe.dur === '0.9s' && probes.activeProbe.iter === 'infinite' && probes.borderRunning === 'rgb(24, 24, 27)' && probes.afterPaths === 6 && probes.afterNodes === 7, probes);

    const wCopy = copyClean(w1440.text, 'wait');
    const condText = w1440.nodes.find((n) => n.id === 'conductor').text;
    check('wait-copy-clean-conductor-gate', wCopy.ok && /等待人工闸门 · 等待你处理 \d+ 项阻断/.test(condText) && w1440.nodes.find((n) => n.id === 'gate').btns.some((b) => b.goto === '1' && b.t.includes('去处理')) && w1440.nodes.filter((n) => n.id !== 'gate').every((n) => n.btns.some((b) => b.detail === n.id && b.t === '查看详情' && b.h <= 40)), { wCopy, condText, gateBtns: w1440.nodes.find((n) => n.id === 'gate').btns });

    const geomDesk = (s, vpW, minW) => {
      const maxW = vpW >= 1200 ? 920 : 720;
      const partners = s.nodes.filter((n) => n.id !== 'gate');
      return s.rect.w <= maxW + 0.5 && Math.abs(s.rect.cx - vpW / 2) <= 3 && s.rect.h <= 780.5 && partners.every((n) => n.w >= minW && n.sw <= n.cw + 1) && s.overflow <= 0 && s.dialogSw <= s.dialogCw + 1 && s.storage[0] === 0 && s.storage[1] === 0 && s.text.indexOf('art-') >= 0;
    };
    check('wait-1440-geometry-no-overflow', geomDesk(w1440, 1440, 100), { rect: w1440.rect, overflow: w1440.overflow, sw: w1440.dialogSw, cw: w1440.dialogCw });

    // 幂等 + 高频重绘不叠加
    const innerBefore = w1440.svgInfo.inner;
    await ev("(async () => { for (let i = 0; i < 8; i += 1) { window.dispatchEvent(new Event('resize')); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } return true; })()");
    await sleep(200);
    const wAfterStorm = await snap();
    check('idempotent-redraw-no-duplicates', wAfterStorm.svgCount === 1 && wAfterStorm.paths.length === 6 && wAfterStorm.badges.length === 5 && wAfterStorm.nodes.length === 7 && wAfterStorm.svgInfo.inner === innerBefore, { sameInner: wAfterStorm.svgInfo.inner === innerBefore, paths: wAfterStorm.paths.length, badges: wAfterStorm.badges.length });
    await shot('t111-1440x900-wait', '#collabDialog');
    await ev("(() => { const d = document.getElementById('collabDialog'); d.scrollTop = d.scrollHeight; return true; })()");
    await sleep(200);
    const wBottom = await snap();
    check('scroll-dialog-coords-stay-attached', badgesOk(wBottom, EXPECTED_IDS) && wBottom.paths.length === 6, { scrollTop: await ev("document.getElementById('collabDialog').scrollTop"), badges: wBottom.badges.map((b) => b.cy) });
    await ev("(() => { const d = document.getElementById('collabDialog'); const g = document.querySelector('[data-collab-node=\"gate\"]'); d.scrollTop = Math.max(0, d.scrollTop + g.getBoundingClientRect().bottom - d.getBoundingClientRect().bottom + 36); return true; })()");
    await sleep(200);
    await shot('t111-1440x900-wait-gate', '#collabDialog');
    await ev("(() => { const d = document.getElementById('collabDialog'); d.scrollTop = 0; return true; })()");
    await sleep(200);

    // ========== 3. 实时 resize 重绘：1440 → 1024 → 320 → 1440（不重开面板） ==========
    await setViewport(1024, 768, true);
    const w1024r = await snap();
    check('resize-1024-mid-redraw-2col', w1024r.size === 'mid' && snakeOk(w1024r, false) && geomDesk(w1024r, 1024, 110) && badgesOk(w1024r, EXPECTED_IDS) && w1024r.svgInfo.viewBox === `0 0 ${w1024r.canvasInfo.cw} ${w1024r.canvasInfo.ch}` && w1024r.svgCount === 1 && w1024r.paths.length === 6 && w1024r.badges.length === 5, { size: w1024r.size, rect: w1024r.rect, viewBox: w1024r.svgInfo.viewBox, badges: w1024r.badges.map((b) => b.lsw + '/' + b.lcw) });
    await shot('t111-1024x768-wait', '#collabDialog');

    await setViewport(320, 640, true);
    const w320r = await snap();
    const narrowPathsOk = w320r.paths.length === 6 && w320r.paths.every((p) => /^M-?[\d.]+,-?[\d.]+L-?[\d.]+,-?[\d.]+$/.test(p.d) && !p.d.includes('C'));
    const narrowBadgesMid = w320r.badges.length === 5 && w320r.badges.every((b, i) => {
      if (b.display === 'none' || b.lsw > b.lcw + 1 || b.label !== EXPECTED_IDS[i] || b.title !== EXPECTED_IDS[i]) return false;
      const src = w320r.nodes[i], dst = w320r.nodes[i + 1];
      const midY = (src.b + dst.t) / 2;
      return Math.abs(b.cy - midY) <= 2.5 && b.w > 0;
    });
    check('resize-320-single-column-vertical-lines', w320r.size === 'narrow' && snakeOk(w320r, true) && narrowPathsOk && narrowBadgesMid && w320r.nodes.every((n) => n.w >= 240 && n.sw <= n.cw + 1) && w320r.overflow <= 0 && w320r.svgCount === 1 && w320r.badges.length === 5, { cols: w320r.canvasInfo.cols, paths: w320r.paths.map((p) => p.d), badges: w320r.badges.map((b) => b.lsw + '/' + b.lcw) });
    await shot('t111-320x640-wait', '#collabDialog');

    await setViewport(1440, 900, true);
    const wBack = await snap();
    check('resize-back-1440-restored', wBack.size === 'wide' && snakeOk(wBack, false) && badgesOk(wBack, EXPECTED_IDS) && wBack.paths.length === 6 && wBack.svgCount === 1 && wBack.badges.length === 5, { size: wBack.size, viewBox: wBack.svgInfo.viewBox });

    // ========== 4. 独立 768×1024 等待人工态 ==========
    await closeCollab();
    await navigate(768, 1024);
    await toWait();
    await openCollab();
    const w768 = await snap();
    check('fresh-768-mid-2col-contract', w768.size === 'mid' && snakeOk(w768, false) && w768.nodes.filter((n) => n.id !== 'gate').every((n) => n.w >= 110 && n.sw <= n.cw + 1) && w768.paths.length === 6 && badgesOk(w768, EXPECTED_IDS) && w768.overflow <= 0 && w768.dialogSw <= w768.dialogCw + 1 && w768.storage[0] === 0 && w768.storage[1] === 0 && w768.nodes.every((n) => n.btns.every((b) => b.h >= 40)), { size: w768.size, rect: w768.rect, minBtnH: Math.min(...w768.nodes.flatMap((n) => n.btns.map((b) => b.h))) });
    await shot('t111-768x1024-wait', '#collabDialog');
    await closeCollab();

    // ========== 5. reduced-motion：动画全局禁用但状态保留 ==========
    await navigate(1440, 900);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await toWait();
    await openCollab();
    const rm = await snap();
    check('reduced-motion-disables-edge-and-panel-anim', rm.paths.length === 6 && rm.paths.every((p) => p.anim === 'none' && (p.dur === '0s' || parseFloat(p.dur) === 0) && parseFloat(p.transDur) === 0) && rm.dialogAnim === 'none' && rm.animTotal === 0 && rm.paths[5].state === 'wait' && badgesOk(rm, EXPECTED_IDS), { anims: rm.paths.map((p) => p.anim + ':' + p.dur), animTotal: rm.animTotal, dialogAnim: rm.dialogAnim, gateEdge: rm.paths[5]?.state });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

    // ========== 5.5 T111-10：运行中打开后不重开直到等待人工，节点/边/badge 自动同步 ==========
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    for (const [lw, lh] of [[1440, 900], [768, 1024]]) {
      await closeCollab();
      await navigate(lw, lh);
      await ev("document.getElementById('btnLoadDemo').click(); true");
      await waitFor("!/待运行/.test(document.getElementById('statusChip').textContent)", 'demo started', 10000);
      await openCollab();
      await ev(`(() => { const c = document.getElementById('collabPanel'); window.__t111NeverHid = true; window.__t111PanelRef = c; window.__t111HideMo = new MutationObserver(() => { if (c.hidden) window.__t111NeverHid = false; }); window.__t111HideMo.observe(c, { attributes: true, attributeFilter: ['hidden'] }); return true; })()`);
      await waitFor("document.getElementById('statusChip').textContent.includes('等待人工') || document.getElementById('statusChip').textContent.includes('等你拍板')", 'live reaches wait without reopen', 60000);
      const EXPECT_ST = { conductor: '等待人工', scout: '已完成', methodologist: '已完成', analyst: '已完成', synthesizer: '已完成', reviewer: '等待人工', gate: '等待人工' };
      const tSync0 = Date.now();
      let liveSnap = null, syncOk = false;
      while (Date.now() - tSync0 < 3000) {
        liveSnap = await snap();
        const stOk = liveSnap.nodes.length === 7 && Object.keys(EXPECT_ST).every((r) => { const n = liveSnap.nodes.find((x) => x.id === r); return n && n.st === EXPECT_ST[r]; });
        const p5 = liveSnap.paths[5];
        const edgeOk = p5 && p5.state === 'wait' && liveSnap.paths.slice(0, 5).every((p) => p.state === 'done');
        const cond = liveSnap.nodes.find((n) => n.id === 'conductor');
        const textOk = cond && /等待人工闸门 · 等待你处理 \d+ 项阻断/.test(cond.text);
        syncOk = Boolean(stOk && edgeOk && textOk && badgesOk(liveSnap, EXPECTED_IDS));
        if (syncOk) break;
        await sleep(120);
      }
      const noReopenProof = await ev("({ neverHid: window.__t111NeverHid, samePanel: window.__t111PanelRef === document.getElementById('collabPanel'), open: !document.getElementById('collabPanel').hidden })");
      check(`t111-10-live-no-reopen-sync-${lw}`, syncOk && noReopenProof.neverHid && noReopenProof.samePanel && noReopenProof.open, { syncOk, noReopenProof, nodeSt: liveSnap.nodes.map((n) => n.id + ':' + n.st), edges: liveSnap.paths.map((p) => p.state), badges: liveSnap.badges.map((b) => b.label) });
      await closeCollab();
    }

    // ========== 5.6 T111-11：768/320 点「去处理」焦点在可见闸门动作上稳定保持，且空理由覆盖被拦截 ==========
    for (const [jw, jh] of [[768, 1024], [320, 640]]) {
      await navigate(jw, jh);
      await toWait();
      await openCollab();
      const jump = await ev(`(async () => {
        const t0 = performance.now();
        const b = document.querySelector('#collabPanel .t103b-gatebox [data-t103b-goto-gate]') || document.querySelector('#collabPanel [data-t103b-goto-gate]');
        if (!b) return { found: false };
        b.click();
        const times = [50, 150, 250, 400, 480, 550, 800, 1200], samples = [];
        for (const t of times) {
          const wait = t - (performance.now() - t0);
          if (wait > 0) await new Promise((r) => setTimeout(r, wait));
          const a = document.activeElement, g = document.getElementById('gateCard'), c = document.getElementById('collabPanel');
          const vis = a && a.getBoundingClientRect().width > 0 && a.getBoundingClientRect().height > 0;
          samples.push({ t, collabHidden: !c || !!c.hidden, inGate: !!(a && g && g.contains(a)), action: a && a.getAttribute ? a.getAttribute('data-gate-action') : null, isBody: a === document.body, vis: !!vis });
        }
        return { found: true, samples };
      })()`);
      check(`t111-11-goto-gate-focus-stable-1200ms-${jw}`, jump.found && jump.samples.every((s) => s.collabHidden && s.inGate && Boolean(s.action) && !s.isBody && s.vis), jump);
      if (jw === 768) {
        const emptyOverride = await ev(`(async () => {
          const g = document.getElementById('gateCard');
          const cur = document.activeElement;
          let fid = cur && cur.getAttribute ? cur.getAttribute('data-finding') : '';
          if (!fid) { const anyAcc = g.querySelector('[data-gate-action="accept"]'); fid = anyAcc ? anyAcc.getAttribute('data-finding') : ''; }
          const openBefore = (document.getElementById('statusChip') || {}).textContent || '';
          const countOpenBtns = () => [...g.querySelectorAll('[data-gate-action="accept"]')].length;
          const nBefore = countOpenBtns();
          const visOf = (el) => el && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
          let ig = g.querySelector('[data-gate-action="ignore"][data-finding="' + fid + '"]');
          if (!visOf(ig)) {
            const head = g.querySelector('.finding[data-finding="' + fid + '"] .finding-head') || g.querySelector('.finding-head');
            if (head) { head.click(); await new Promise((r) => setTimeout(r, 150)); }
            ig = g.querySelector('[data-gate-action="ignore"][data-finding="' + fid + '"]');
          }
          if (!visOf(ig)) ig = [...g.querySelectorAll('[data-gate-action="ignore"]')].find(visOf);
          if (!ig) return { foundIgnore: false };
          ig.click();
          await new Promise((r) => setTimeout(r, 120));
          const ta = document.getElementById('gateText'), cf = document.getElementById('gateConfirm');
          if (!ta || !cf) return { foundForm: false };
          const initialDisabled = cf.disabled === true;
          cf.click();
          await new Promise((r) => setTimeout(r, 80));
          const formOpenAfterEmptyClick = Boolean(document.getElementById('gateText'));
          const ta2 = document.getElementById('gateText'), cf2 = document.getElementById('gateConfirm');
          if (ta2) { ta2.value = '   '; ta2.dispatchEvent(new Event('input', { bubbles: true })); }
          await new Promise((r) => setTimeout(r, 60));
          const cf3 = document.getElementById('gateConfirm');
          const whitespaceDisabled = Boolean(cf3 && cf3.disabled === true);
          if (cf3) cf3.click();
          await new Promise((r) => setTimeout(r, 80));
          const openAfter = (document.getElementById('statusChip') || {}).textContent || '';
          const cancel = g.querySelector('[data-gate-cancel]') || document.querySelector('#stream [data-gate-cancel]');
          if (cancel) cancel.click();
          return { foundIgnore: true, foundForm: true, initialDisabled, formOpenAfterEmptyClick, whitespaceDisabled, openUnchanged: openBefore === openAfter && nBefore > 0 };
        })()`);
        check('override-empty-and-whitespace-reason-blocked', emptyOverride.foundIgnore && emptyOverride.foundForm && emptyOverride.initialDisabled && emptyOverride.formOpenAfterEmptyClick && emptyOverride.whitespaceDisabled && emptyOverride.openUnchanged, emptyOverride);
      }
      await closeCollab();
    }

    // ========== 6. 全局无外链 / 无 console 错误 / 无页面异常 ==========
    check('global-zero-external-requests-console-page-errors', external.length === 0 && consoleErrors.length === 0 && pageErrors.length === 0, { external, consoleErrors, pageErrors });
  } catch (err) {
    check('audit-script-completed-without-exception', false, { error: String(err && err.stack || err) });
  } finally {
    try { if (cdp) cdp.close(); } catch { /* ignore */ }
    try { proc.kill('SIGKILL'); } catch { /* ignore */ }
    await sleep(120);
    try { rmSync(ud, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  const report = { ok: failed === 0, total: results.length, passed, failed, screenshots: shots, consoleErrors, pageErrors, external, results };
  writeFileSync(join(outDir, 't111-audit-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, total: report.total, passed: report.passed, failed: report.failed, failedIds: results.filter((r) => !r.ok).map((r) => r.id), screenshotCount: shots.length }, null, 2));
  process.exit(report.ok ? 0 : 1);
}

main();
