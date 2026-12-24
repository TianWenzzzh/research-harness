// T-113 演示分步指引真实 Chrome/CDP 验收与四视口截图（只读产品行为，截图与报告写入 private/t113，不入库）。
// 覆盖：非 embed 零变化、落地页 --bd 20 处边框真实渲染（T-116 删除导航 HARNESS 角标后）、四内宽（1440/1024/768/320）自动到闸门+工作台轮播+
//       永久停驻不重置、手动共走（工作台三页/四页、协作画布互斥、3 次真实决定到可定稿、导出弹层、只读回放）、
//       768 抽屉关闭并解除 inert、320 窄屏过旧重演点后不清场、键盘 Tab/focus-visible/Enter/Esc、RM 零自动计时器。
// 用法：node scripts/t113_guide_check.mjs [--out private/t113]
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
let outDir = join(root, 'private/t113');
for (let i = 2; i < process.argv.length; i += 1) if (process.argv[i] === '--out') outDir = resolve(process.argv[++i]);
const shotsDir = join(outDir, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function findBrowser() {
  const cands = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
  for (const p of cands) if (existsSync(p)) return p;
  throw new Error('未找到 Chrome/Chromium（可用 CHROME_BIN 指定）');
}

class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('CDP 连接失败'))); });
    this.ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id) {
        const p = this.pending.get(m.id); if (!p) return;
        this.pending.delete(m.id); clearTimeout(p.t);
        if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`)); else p.resolve(m.result);
        return;
      }
      for (const fn of (this.handlers.get(m.method) || [])) { try { fn(m.params); } catch { /* ignore */ } }
    });
  }
  send(method, params = {}, sessionId) {
    const id = this.id++; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId;
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.pending.delete(id); rej(new Error(`${method} 超时`)); }, 30000);
      this.pending.set(id, { resolve: res, reject: rej, t }); this.ws.send(JSON.stringify(msg));
    });
  }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

const siteHtml = readFileSync(join(root, 'site/index.html'));
const harnessHtml = readFileSync(join(root, 'release/study-agent-harness.html'));
const server = createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  const send = (buf) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(buf); };
  if (u.pathname === '/' || u.pathname === '/index.html') return send(siteHtml);
  if (u.pathname === '/harness' || u.pathname === '/study-agent-harness.html') return send(harnessHtml);
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('not found');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const checks = [];
const screenshots = [];
const ck = (id, pass, detail) => { checks.push({ id, ok: !!pass, detail }); if (!pass) console.error('FAIL', id, JSON.stringify(detail).slice(0, 500)); return !!pass; };
const viewportResults = {};

let cdp, chrome, sessionId, send, evaluate;
const profileDir = mkdtempSync(join(tmpdir(), 't113-guide-chrome-'));
const requests = [], consoleErrors = [], pageErrors = [];
let requestStart = 0, errorStart = 0;

async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = join(shotsDir, `${name}.png`);
  writeFileSync(file, Buffer.from(r.data, 'base64'));
  screenshots.push(file);
  return file;
}

async function waitFor(expr, timeoutMs = 10000, intervalMs = 120) {
  const t0 = Date.now();
  const wrapped = `(() => { try { return !!(${expr}); } catch (e) { return false; } })()`;
  let last = null;
  while (Date.now() - t0 < timeoutMs) {
    try { last = await evaluate(wrapped); } catch { last = false; }
    if (last) return last;
    await sleep(intervalMs);
  }
  try { return await evaluate(wrapped); } catch { return false; }
}

// 在 document 或 iframe.contentDocument 内对选择器发可信鼠标点击；仅目标不在视口内才 instant 滚动，落点复核命中
async function trustedClick(sel, inIframe = false) {
  let p = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const posExpr = `(() => {
      const doc = ${inIframe ? `(document.querySelector('iframe') && document.querySelector('iframe').contentDocument)` : 'document'};
      const win = doc && doc.defaultView;
      if (!doc || !win) return { err: 'no doc' };
      if (${inIframe}) {
        const f = document.querySelector('iframe');
        const fr = f.getBoundingClientRect();
        if (fr.top < 50 || fr.bottom > innerHeight) window.scrollTo(0, Math.max(0, window.scrollY + fr.top - 72));
      }
      const el = doc.querySelector(${JSON.stringify(sel)});
      if (!el) return { err: 'no element ${sel}' };
      const r0 = el.getBoundingClientRect();
      if (r0.top < 4 || r0.bottom > win.innerHeight - 4 || r0.left < 0 || r0.right > win.innerWidth) {
        el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      }
      return true;
    })()`;
    const prep = await evaluate(posExpr);
    if (prep && prep.err) throw new Error(`trustedClick ${sel}: ${prep.err}`);
    await sleep(80);
    p = await evaluate(`(() => {
      const doc = ${inIframe ? `(document.querySelector('iframe') && document.querySelector('iframe').contentDocument)` : 'document'};
      const win = doc.defaultView;
      const el = doc.querySelector(${JSON.stringify(sel)});
      const r = el.getBoundingClientRect();
      const foff = ${inIframe} ? document.querySelector('iframe').getBoundingClientRect() : { left: 0, top: 0 };
      const x = foff.left + r.left + r.width / 2, y = foff.top + r.top + r.height / 2;
      const hitDoc = doc.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { x, y, w: r.width, h: r.height, iw: win.innerWidth, ih: win.innerHeight, hitOk: !!(hitDoc && (el === hitDoc || el.contains(hitDoc) || hitDoc.contains(el))) };
    })()`);
    if (p.hitOk && p.x >= 0 && p.x < (inIframe ? 100000 : p.iw) && p.y >= 0 && p.y < (inIframe ? 100000 : p.ih)) break;
    await sleep(150);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await sleep(25);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await sleep(40);
  return p;
}

async function trustedKey(key, code, vk, text) {
  const p = { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
  if (text) p.text = text;
  await send('Input.dispatchKeyEvent', p);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}

// 主文档或 iframe 内的导览/布局探针（返回纯 JSON）
const probeExpr = (inIframe = false) => `(() => {
  const d = ${inIframe ? `document.querySelector('iframe') && document.querySelector('iframe').contentDocument` : 'document'};
  const w = d && d.defaultView;
  if (!d || !w) return { err: 'no doc' };
  const q = (s) => d.querySelector(s), qa = (s) => [...d.querySelectorAll(s)];
  const bar = q('#tgBar'), bcs = bar ? w.getComputedStyle(bar) : null, br = bar ? bar.getBoundingClientRect() : null;
  const overlap = (a, b) => !a || !b ? 0 : Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const dec = q('.gate-col-decision'), acc = q('#gateCard [data-gate-action="accept"]');
  const visTexts = bar && bcs.display !== 'none' ? [...bar.querySelectorAll('div,button')].filter((e) => (e.tagName === 'BUTTON') || (e.parentNode === bar && w.getComputedStyle(e).display !== 'none')).map((e) => { const cs = w.getComputedStyle(e); return { fs: parseFloat(cs.fontSize), fw: parseInt(cs.fontWeight, 10), txt: e.textContent.trim() }; }) : [];
  const wb = q('#workbench'), ctr = q('#center'), st = q('#stages'), fin = q('#finalizeCard'), tabs = q('#wbTabs'), panel = q('#wbPanel');
  const panelIdx = bar ? [...bar.children].slice(0, 6).findIndex((c) => w.getComputedStyle(c).display !== 'none') : -1;
  const selTab = q('#wbTabs .wb-tab[aria-selected="true"]');
  const active = d.activeElement;
  return {
    ready: w.__harnessLazyReady === true, tour: d.documentElement.getAttribute('data-tour'), hi: d.documentElement.getAttribute('data-hi') || null,
    embedClass: d.documentElement.classList.contains('embed'), status: q('#statusChip') ? q('#statusChip').textContent.trim() : null,
    progress: q('#progressText') ? q('#progressText').textContent.trim() : null,
    gate: !!q('#gateCard'), bs: !!q('#blockerSummary'), acceptN: qa('[data-gate-action="accept"]').length, fin: !!fin,
    barDisp: bcs ? bcs.display : null, barW: br ? Math.round(br.width) : 0, barH: br ? Math.round(br.height) : 0,
    barRect: br ? { top: Math.round(br.top), bottom: Math.round(br.bottom), left: Math.round(br.left), right: Math.round(br.right) } : null,
    barInBody: bar ? bar.parentNode === d.body : false, barInWb: bar && wb ? wb.contains(bar) : false, barInInert: !!(bar && bar.closest('[inert]')),
    barBtnsInWb: bar && wb ? [...bar.querySelectorAll('button')].every((b) => wb.contains(b)) : false,
    radius: bcs ? bcs.borderRadius : null, barOff: bar ? bar.classList.contains('tgOff') : null,
    panelIdx, panelText: bar && panelIdx >= 0 ? bar.children[panelIdx].textContent.trim() : null,
    minFs: visTexts.length ? Math.min(...visTexts.map((x) => x.fs)) : 0, maxFw: visTexts.length ? Math.max(...visTexts.map((x) => x.fw)) : 0,
    stagesOutline: st ? w.getComputedStyle(st).outlineWidth + ' ' + w.getComputedStyle(st).outlineStyle : null,
    decOutline: dec ? w.getComputedStyle(dec).outlineWidth + ' ' + w.getComputedStyle(dec).outlineStyle : null,
    finOutline: fin ? w.getComputedStyle(fin).outlineWidth + ' ' + w.getComputedStyle(fin).outlineStyle : null,
    wbTabsOutline: tabs ? w.getComputedStyle(tabs).outlineWidth + ' ' + w.getComputedStyle(tabs).outlineStyle : null,
    overlapDec: overlap(br, dec && dec.getBoundingClientRect()), overlapAcc: overlap(br, acc && acc.getBoundingClientRect()),
    docOver: d.documentElement.scrollWidth - w.innerWidth,
    wbOpenCls: wb ? wb.classList.contains('open') : null, wbAria: q('#btnWbToggle') ? q('#btnWbToggle').getAttribute('aria-expanded') : null,
    appWbClosed: q('.app') ? q('.app').classList.contains('wb-closed') : null, centerInert: ctr ? ctr.hasAttribute('inert') : null,
    scrimShow: q('#scrim') ? q('#scrim').classList.contains('show') : null,
    wbPanelH: panel ? Math.round(panel.getBoundingClientRect().height) : 0, selTab: selTab ? selTab.getAttribute('data-wb-tab') : null,
    replayText: (q('#wbPanel .replay-box .lp') || {}).textContent || '',
    collabOpen: q('#collabPanel') ? !q('#collabPanel').hidden : false,
    collabModal: (q('#collabDialog') || {}).getAttribute ? q('#collabDialog').getAttribute('aria-modal') : null,
    collabEdges: qa('#collabEdges path.t103b-edge').length,
    exportOpen: q('#exportModal') ? !q('#exportModal').hidden : false,
    exportTitle: q('#exportTitle') ? q('#exportTitle').textContent.trim() : null,
    exportReview: q('#exportReview') ? q('#exportReview').textContent.trim().slice(0, 120) : '',
    dlCounts: ['research-dossier.md', 'run-bundle.json', 'trace.jsonl'].map((n) => qa('#exportModal [data-download="' + n + '"]').length),
    modalInertApp: q('#app') ? q('#app').hasAttribute('inert') : false,
    activeId: active ? (active.id || active.getAttribute('data-a') || active.tagName) : null,
    focusVisibleBar: active && bar ? bar.contains(active) && active.matches(':focus-visible') && w.getComputedStyle(active).outlineStyle !== 'none' : false,
    storage: (() => { try { return w.localStorage.length + w.sessionStorage.length; } catch (e) { return -1; } })(),
    iw: w.innerWidth, ih: w.innerHeight
  };
})()`;

try {
  chrome = spawn(findBrowser(), ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-features=Translate,MediaRouter,OptimizationHints', '--mute-audio', '--hide-scrollbars', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const portFile = join(profileDir, 'DevToolsActivePort');
  const t0 = Date.now();
  while (!existsSync(portFile)) { if (Date.now() - t0 > 20000) throw new Error('浏览器启动超时'); await sleep(50); }
  const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
  cdp = new CDP(`ws://127.0.0.1:${Number(port)}${wsPath}`);
  await cdp.open();
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  send = (m, p = {}) => cdp.send(m, p, sessionId);
  evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed');
    return r.result?.value;
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) requests.push(p.request.url); });
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 200)); });
  cdp.on('Runtime.exceptionThrown', (p) => { const d = p.exceptionDetails || {}; pageErrors.push(String(d.exception?.description || d.text || 'exception').slice(0, 200)); });

  // ---------- 1. 非 embed 零导览 ----------
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${base}/harness` });
  await waitFor(`window.__harnessLazyReady === true`, 6000);
  await sleep(2000);
  const ne = await evaluate(probeExpr(false));
  ck('g1-non-embed-zero-guide', ne.embedClass === false && ne.tour === null && ne.barDisp === 'none' && !ne.hi && /待运行/.test(ne.status || '') && ne.storage === 0, ne);
  await shot('non-embed-idle-zero-guide');

  // ---------- 2. 落地页 --bd 自引用修复：20 处边框真实渲染（T-116 后） ----------
  await send('Page.navigate', { url: `${base}/` });
  await waitFor(`document.querySelector('iframe') && document.querySelector('iframe').contentWindow.__harnessLazyReady === true`, 6000);
  const bdProbe = await evaluate(`(() => {
    const rootVal = getComputedStyle(document.documentElement).getPropertyValue('--bd').trim();
    const sheetText = [...document.querySelectorAll('style')].map((s) => s.textContent).join('\\n');
    const rules = [];
    for (const m of sheetText.matchAll(/([^{}]+)\\{([^{}]*)\\}/g)) {
      const selRaw = m[1].trim(), body = m[2];
      if (selRaw === ':root' || !body.includes('var(--bd)')) continue;
      const decls = [];
      for (const part of body.split(';')) {
        const ci = part.indexOf(':');
        if (ci < 0) continue;
        const prop = part.slice(0, ci).trim(), val = part.slice(ci + 1).trim();
        if (val === 'var(--bd)' && (prop === 'border' || prop.startsWith('border-'))) decls.push(prop);
      }
      if (!decls.length) continue;
      const sels = selRaw.split(',').map((s) => s.trim()).filter(Boolean);
      const els = [];
      for (const s of sels) for (const el of document.querySelectorAll(s)) if (!els.includes(el)) els.push(el);
      let bad = 0, okSides = 0, expectedFirstTopZero = 0;
      for (const el of els) {
        const cs = getComputedStyle(el);
        for (const prop of decls) {
          const sides = prop === 'border' ? ['Top', 'Right', 'Bottom', 'Left'] : [prop.slice(7).replace(/^./, (c) => c.toUpperCase())];
          for (const s of sides) {
            const w = parseFloat(cs['border' + s + 'Width']) || 0, st = cs['border' + s + 'Style'];
            if (w >= 1 && st === 'solid') { okSides += 1; continue; }
            // 既有设计规则 .def-row/.pr-row/.links li :first-child{border-top:0} 的显式首项去边
            if (s === 'Top' && w === 0 && st === 'none' && el.matches('.def-row:first-child, .pr-row:first-child, .links li:first-child')) { expectedFirstTopZero += 1; continue; }
            bad += 1;
          }
        }
      }
      rules.push({ sel: selRaw, decls: [...new Set(decls)], matched: els.length, okSides, expectedFirstTopZero, bad });
    }
    const snap = document.querySelector('.snapshot');
    const snapCs = snap ? getComputedStyle(snap) : null;
    return {
      rootVal, varBdTotal: sheetText.split('var(--bd)').length - 1, ruleCount: rules.length,
      okSides: rules.reduce((a, r) => a + r.okSides, 0),
      expectedFirstTopZero: rules.reduce((a, r) => a + r.expectedFirstTopZero, 0),
      badSides: rules.reduce((a, r) => a + r.bad, 0),
      snapshotComputed: snapCs ? [snapCs.borderTopWidth, snapCs.borderRightWidth, snapCs.borderBottomWidth, snapCs.borderLeftWidth] : null,
      badRules: rules.filter((r) => r.bad > 0)
    };
  })()`);
  ck('s1-site-bd-token-and-20-borders-rendered', /^1px solid (#e6e6ea|rgb\(230,\s*230,\s*234\))$/.test(bdProbe.rootVal) && bdProbe.varBdTotal === 20 && bdProbe.ruleCount === 20 && bdProbe.okSides >= 244 && bdProbe.expectedFirstTopZero === 3 && bdProbe.badSides === 0 && JSON.stringify(bdProbe.snapshotComputed) === JSON.stringify(['1px', '1px', '1px', '2px']), bdProbe);

  // ---------- 3. 四内宽（1440 / 1024 / 768 / 320）自动路径 + 完整手动共走路径与截图 ----------
  const VPS = [[1440, 900], [1024, 768], [768, 1024], [320, 640]];
  for (const [w, h] of VPS) {
    const tag = `${w}x${h}`;
    viewportResults[tag] = { screenshots: [], replayAuto: null, replayManual: null };
    const vpShot = async (name) => { const p = await shot(`t113-${tag}-${name}`); viewportResults[tag].screenshots.push(p); };
    const P = (exprFn) => evaluate(`(${exprFn.toString()})()`);

    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [] });
    await send('Page.navigate', { url: `${base}/harness?embed=1` });

    // 3.1 K=0 1/3 运行条
    await waitFor(`(() => { const b = document.getElementById('tgBar'); return document.documentElement.getAttribute('data-tour') === 'run' && b && getComputedStyle(b).display !== 'none'; })()`, 5000);
    const sRun = await evaluate(probeExpr(false));
    ck(`auto-run-1of3-${tag}`, sRun.panelIdx === 0 && sRun.panelText === '1/3 · 6 角色分工与证据' && sRun.hi === 'r' && sRun.stagesOutline.startsWith('2px solid') && sRun.barDisp === 'flex' && sRun.radius === '4px' && sRun.minFs >= 12 && sRun.maxFw <= 600, sRun);
    await vpShot('01-bar-1of3-run');

    // 3.2 K=1 闸门 2/3
    await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate' && document.getElementById('gateCard')`, 10000);
    await sleep(150);
    const sGate = await evaluate(probeExpr(false));
    ck(`auto-gate-2of3-layout-${tag}`, sGate.tour === 'gate' && sGate.panelIdx === 1 && sGate.panelText === '2/3 · 人工闸门拍板定稿' && sGate.hi === 'g' && sGate.decOutline.startsWith('2px solid') && /等待人工/.test(sGate.status || '') && sGate.acceptN === 3 && /6 \/ 7 完成/.test(sGate.progress || '') && sGate.overlapDec === 0 && sGate.overlapAcc === 0 && sGate.docOver <= 0 && sGate.barRect.left >= 0 && sGate.barRect.right <= w && sGate.minFs >= 12 && sGate.maxFw <= 600, sGate);
    await vpShot('02-gate-2of3');

    if (w >= 600) {
      // 自动工作台四标签轮播
      const autoTabs = [['wb-artifacts', 'artifacts', 2, '03-wb-artifacts'], ['wb-evidence', 'evidence', 3, '04-wb-evidence'], ['wb-gate', 'gate', 4, '05-wb-gate'], ['wb-trace', 'trace', 5, '06-wb-trace-replay']];
      for (const [tour, tab, idx, shotName] of autoTabs) {
        const got = await waitFor(`document.documentElement.getAttribute('data-tour') === '${tour}'`, tour === 'wb-artifacts' ? 7000 : 4500);
        ck(`auto-tour-state-${tour}-${tag}`, got === true);
        if (tour === 'wb-trace') {
          await waitFor(`(() => { const e = document.querySelector('#wbPanel .replay-box .lp'); return e && e.textContent.trim().length > 0; })()`, 4000);
        }
        const s = await evaluate(probeExpr(false));
        if (tour === 'wb-trace') viewportResults[tag].replayAuto = s.replayText;
        ck(`auto-wb-step-${tab}-${tag}`, s.tour === tour && s.selTab === tab && s.panelIdx === idx && s.barInWb && !s.barInInert && s.barBtnsInWb && s.wbAria === 'true' && s.wbTabsOutline.startsWith('2px solid') && s.hi === 'w' && (w < 320 || s.wbPanelH > 200), s);
        if (tour === 'wb-trace') ck(`auto-trace-real-readonly-replay-${tag}`, s.replayText.length > 0 && /产物/.test(s.replayText) && /SessionEvent/.test(s.replayText) && s.acceptN === 3 && !s.fin, { replayText: s.replayText, acceptN: s.acceptN });
        await vpShot(shotName);
      }

      // 自动终点：关工作台抽屉、解 inert、永久停驻闸门（data-tour=idle）
      await waitFor(`document.documentElement.getAttribute('data-tour') === 'idle'`, 6000);
      await waitFor(`!document.getElementById('center').hasAttribute('inert')`, 2000);
      const sEnd = await evaluate(probeExpr(false));
      ck(`auto-end-close-drawer-dwell-gate-${tag}`, sEnd.tour === 'idle' && sEnd.wbOpenCls === false && sEnd.wbAria === 'false' && sEnd.centerInert === false && sEnd.scrimShow === false && sEnd.barInBody && sEnd.barDisp === 'flex' && sEnd.panelIdx === 1 && sEnd.gate && /等待人工/.test(sEnd.status || '') && sEnd.acceptN === 3 && !sEnd.fin, sEnd);
      await vpShot('07-auto-end-gate-dwell');

      await sleep(6500);
      const sEnd2 = await evaluate(probeExpr(false));
      ck(`auto-no-reset-after-6p5s-${tag}`, sEnd2.tour === 'idle' && sEnd2.gate && /等待人工/.test(sEnd2.status || '') && sEnd2.acceptN === 3 && !sEnd2.fin && sEnd2.wbAria === 'false' && sEnd2.barDisp === 'flex', sEnd2);
    } else {
      // 320 内宽 <600：不自动开抽屉轮播，4.2s 后直接停驻闸门，超过旧 11.5s 清场点仍不重置
      await waitFor(`document.documentElement.getAttribute('data-tour') === 'idle'`, 8000);
      await sleep(9000);
      const sEnd = await evaluate(probeExpr(false));
      ck(`narrow-320-auto-dwell-no-reset-${tag}`, sEnd.tour === 'idle' && sEnd.wbOpenCls === false && sEnd.wbAria === 'false' && sEnd.centerInert === false && sEnd.gate && /等待人工/.test(sEnd.status || '') && sEnd.acceptN === 3 && !sEnd.fin && sEnd.panelIdx === 1 && sEnd.barInBody && sEnd.barDisp === 'flex' && sEnd.docOver <= 0 && sEnd.barRect.right <= w, sEnd);
      await vpShot('03-auto-end-gate-dwell');
    }

    // ---------- 手动共走主线（从停驻闸门出发） ----------
    // B4 协作画布：显式点击导览按钮才打开，期间 CSS 隐藏导览，Esc 关闭后恢复
    await trustedClick('#tgBar [data-a="c"]');
    await waitFor(`(() => { const c = document.getElementById('collabPanel'); return c && !c.hidden && document.querySelectorAll('#collabEdges path.t103b-edge').length === 6; })()`, 5000);
    const sCol = await evaluate(probeExpr(false));
    ck(`manual-collab-modal-and-guide-hidden-${tag}`, sCol.collabOpen && sCol.collabModal === 'true' && sCol.collabEdges === 6 && sCol.barDisp === 'none', { collabOpen: sCol.collabOpen, modal: sCol.collabModal, edges: sCol.collabEdges, barDisp: sCol.barDisp });
    await vpShot('m1-collab-canvas');
    await trustedKey('Escape', 'Escape', 27);
    await waitFor(`(() => { const c = document.getElementById('collabPanel'); return c && c.hidden; })()`, 4000);
    const sColClose = await evaluate(probeExpr(false));
    ck(`manual-collab-esc-restore-guide-${tag}`, !sColClose.collabOpen && sColClose.barDisp !== 'none' && sColClose.tour === 'idle', { collabOpen: sColClose.collabOpen, barDisp: sColClose.barDisp, tour: sColClose.tour });

    // B3 工作台三页（产物 → 证据与主张 → 审稿闸门）
    const manualWb = [['3/3 · 产物版本留存', 'artifacts', 'm2-wb-page1-artifacts'], ['3/3 · 主张证据对应', 'evidence', 'm3-wb-page2-evidence'], ['3/3 · 审稿阻断同步', 'gate', 'm4-wb-page3-gate']];
    for (const [txt, tab, name] of manualWb) {
      await trustedClick('#tgBar [data-a="n"]');
      await waitFor(`(() => { const bar = document.getElementById('tgBar'); const sel = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]'); if (!bar || !sel || bar.parentNode !== document.getElementById('workbench')) return false; for (let i = 0; i < 6; i++) { if (getComputedStyle(bar.children[i]).display !== 'none') return bar.children[i].textContent.trim() === ${JSON.stringify(txt)} && sel.getAttribute('data-wb-tab') === ${JSON.stringify(tab)}; } return false; })()`, 6000);
      const s = await evaluate(probeExpr(false));
      ck(`manual-wb-step-${tab}-${tag}`, s.panelText === txt && s.selTab === tab && s.barInWb && !s.barInInert && s.barBtnsInWb && s.wbPanelH > 100 && s.docOver <= 0 && s.minFs >= 12 && s.maxFw <= 600, s);
      await vpShot(name);
    }

    // B5 回到人工闸门做 3 次真实决定（可信鼠标点击真实 accept 按钮）
    await trustedClick('#btnWbClose');
    await waitFor(`(() => { const bar = document.getElementById('tgBar'), wb = document.getElementById('workbench'); return document.getElementById('btnWbToggle').getAttribute('aria-expanded') === 'false' && bar && bar.parentNode === document.body && getComputedStyle(bar).display !== 'none'; })()`, 4000);
    await sleep(150);
    const decisionStatuses = [];
    for (let i = 0; i < 3; i++) {
      const p = await trustedClick('#gateCard [data-gate-action="accept"]');
      ck(`manual-accept-hit-test-${i + 1}-${tag}`, p.hitOk && p.x >= 0 && p.x < w && p.y >= 0 && p.y < h, p);
      await sleep(420);
      const s = await evaluate(probeExpr(false));
      decisionStatuses.push(s.status);
      if (i === 0) ck(`manual-after-accept1-status-${tag}`, s.acceptN === 2 && /等待人工/.test(s.status || '') && !s.fin, { status: s.status, acceptN: s.acceptN });
      if (i === 1) ck(`manual-after-accept2-status-${tag}`, s.acceptN === 1 && /等待人工/.test(s.status || '') && !s.fin, { status: s.status, acceptN: s.acceptN });
    }
    await waitFor(`!!document.getElementById('finalizeCard') && /可定稿/.test(document.getElementById('statusChip').textContent)`, 4000);
    await sleep(120);
    const sReady = await evaluate(probeExpr(false));
    ck(`manual-three-decisions-to-ready-${tag}`, sReady.fin && sReady.acceptN === 0 && /可定稿/.test(sReady.status || '') && sReady.hi === 'x' && sReady.finOutline.startsWith('2px solid') && sReady.panelIdx === 1 && sReady.gate, { status: sReady.status, decisionStatuses, hi: sReady.hi, finOutline: sReady.finOutline });
    await vpShot('m5-three-decisions-ready-to-finalize');

    // B6 导出清单：点导览「下一步」触发真实导出，导览隐藏，三种文件按钮齐全，不自动下载
    await trustedClick('#tgBar [data-a="n"]');
    await waitFor(`(() => { const m = document.getElementById('exportModal'); return m && !m.hidden && document.querySelectorAll('#exportModal [data-download="trace.jsonl"]').length > 0; })()`, 6000);
    await sleep(200);
    const sExp = await evaluate(probeExpr(false));
    ck(`manual-export-modal-open-guide-hidden-${tag}`, sExp.exportOpen && sExp.exportTitle === '研究档案已生成' && sExp.exportReview.includes('复核清单') && sExp.dlCounts.every((n) => n >= 1) && sExp.barDisp === 'none' && /已完成/.test(sExp.status || ''), { exportOpen: sExp.exportOpen, title: sExp.exportTitle, dlCounts: sExp.dlCounts, barDisp: sExp.barDisp, status: sExp.status });
    await vpShot('m6-export-modal');
    await trustedClick('#btnCloseModal');
    await waitFor(`document.getElementById('exportModal').hidden === true && getComputedStyle(document.getElementById('tgBar')).display !== 'none'`, 4000);
    const sExpClose = await evaluate(probeExpr(false));
    ck(`manual-export-close-guide-restored-${tag}`, !sExpClose.exportOpen && sExpClose.barDisp !== 'none' && /已完成/.test(sExpClose.status || '') && !sExpClose.modalInertApp, { exportOpen: sExpClose.exportOpen, barDisp: sExpClose.barDisp, modalInertApp: sExpClose.modalInertApp });

    // B7 回放闭环：下一步到 trace → 再下一步触发只读回放 → 状态仍已完成
    await trustedClick('#tgBar [data-a="n"]');
    await waitFor(`(() => { const sel = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]'); return sel && sel.getAttribute('data-wb-tab') === 'trace' && document.getElementById('tgBar').parentNode === document.getElementById('workbench'); })()`, 5000);
    await sleep(100);
    const sBeforeRep = await evaluate(probeExpr(false));
    ck(`manual-post-export-next-goes-trace-${tag}`, sBeforeRep.panelText === '3/3 · 回放复算只读' && sBeforeRep.selTab === 'trace' && sBeforeRep.barInWb && !sBeforeRep.barInInert, { panelText: sBeforeRep.panelText, selTab: sBeforeRep.selTab });
    await trustedClick('#tgBar [data-a="n"]');
    await sleep(1600);
    const sRep = await evaluate(probeExpr(false));
    viewportResults[tag].replayManual = sRep.replayText;
    ck(`manual-readonly-replay-done-${tag}`, sRep.replayText.length > 0 && /产物/.test(sRep.replayText) && /SessionEvent/.test(sRep.replayText) && /已完成/.test(sRep.status || '') && sRep.acceptN === 0 && sRep.tour === 'idle', { before: sBeforeRep.replayText, after: sRep.replayText, status: sRep.status });
    await vpShot('m7-readonly-replay-result');
  }

  // ---------- 4. 落地页外层 iframe 真实链路（768 抽屉缺陷修复 + 320 旧清场点不重置 + 1024/1440） ----------
  // 4.1 外层 768×1024（iframe 内宽 720 → drawer）：轮播期间抽屉开、inert 生效；结束后抽屉关、inert 解除、闸门驻留
  {
    await send('Emulation.setDeviceMetricsOverride', { width: 768, height: 1024, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `${base}/` });
    await waitFor(`(() => { const f = document.querySelector('iframe'); return f && f.contentWindow.__harnessLazyReady; })()`, 6000);
    // 等轮播真的把抽屉打开（wb-artifacts）
    const seenDrawer = await waitFor(`(() => { const f = document.querySelector('iframe'); const d = f && f.contentDocument; if (!d) return false; const wb = d.getElementById('workbench'); return d.documentElement.getAttribute('data-tour') === 'wb-artifacts' && wb && wb.classList.contains('open') && d.getElementById('center').hasAttribute('inert'); })()`, 16000);
    ck('landing-768-drawer-opened-during-carousel', seenDrawer === true, { seenDrawer });
    // 轮播途中截图（工作台抽屉 + 底部导览条）
    await evaluate(`(() => { const f = document.querySelector('iframe'); const r = f.getBoundingClientRect(); window.scrollTo(0, Math.max(0, window.scrollY + r.top - 64)); })()`);
    await sleep(100);
    await shot('landing-768x1024-carousel-drawer-open');
    // 等轮播自然结束
    await waitFor(`document.querySelector('iframe').contentDocument.documentElement.getAttribute('data-tour') === 'idle'`, 20000);
    await waitFor(`!document.querySelector('iframe').contentDocument.getElementById('center').hasAttribute('inert')`, 2000);
    await sleep(300);
    const endLanding768 = await evaluate(probeExpr(true));
    ck('landing-768-drawer-closed-inert-released-at-end', endLanding768.tour === 'idle' && endLanding768.wbOpenCls === false && endLanding768.wbAria === 'false' && endLanding768.centerInert === false && endLanding768.scrimShow === false && endLanding768.gate && /等待人工/.test(endLanding768.status || '') && endLanding768.acceptN === 3 && endLanding768.barDisp === 'flex' && endLanding768.barInBody, endLanding768);
    await evaluate(`(() => { const f = document.querySelector('iframe'); const r = f.getBoundingClientRect(); window.scrollTo(0, Math.max(0, window.scrollY + r.top - 64)); })()`);
    await sleep(150);
    await shot('landing-768x1024-drawer-closed-gate-dwell');
    await sleep(6000);
    const endLanding768b = await evaluate(probeExpr(true));
    ck('landing-768-no-auto-reset-6s-later', endLanding768b.tour === 'idle' && endLanding768b.gate && /等待人工/.test(endLanding768b.status || '') && endLanding768b.wbOpenCls === false, { status: endLanding768b.status, tour: endLanding768b.tour });
  }

  // 4.2 外层 1440 / 1024 / 320 落地页 iframe 导览截图与 320 旧重演窗口验证
  for (const [w, h] of [[1440, 1000], [1024, 768], [320, 640]]) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `${base}/` });
    await waitFor(`(() => { const f = document.querySelector('iframe'); const d = f && f.contentDocument; return d && d.documentElement.getAttribute('data-tour') === 'gate'; })()`, 10000);
    await sleep(120);
    await evaluate(`(() => { const f = document.querySelector('iframe'); const r = f.getBoundingClientRect(); window.scrollTo(0, Math.max(0, window.scrollY + r.top - 70)); })()`);
    await sleep(150);
    const pGate = await evaluate(probeExpr(true));
    ck(`landing-gate-guide-visible-${w}x${h}`, pGate.tour === 'gate' && pGate.barDisp !== 'none' && pGate.gate && /等待人工/.test(pGate.status || '') && pGate.docOver <= 0, { tour: pGate.tour, barDisp: pGate.barDisp, docOver: pGate.docOver, iw: pGate.iw });
    await shot(`landing-${w}x${h}-iframe-gate-guide`);
    if (w === 320) {
      await sleep(13000); // 远超旧版 11.46s 清场时刻
      const pLate = await evaluate(probeExpr(true));
      ck('landing-320-iframe-no-old-reset-at-20s', pLate.gate && /等待人工/.test(pLate.status || '') && pLate.acceptN === 3 && pLate.barDisp !== 'none' && pLate.docOver <= 0, { status: pLate.status, tour: pLate.tour, acceptN: pLate.acceptN });
      await shot('landing-320x640-iframe-20s-no-reset');
    } else {
      await waitFor(`document.querySelector('iframe').contentDocument.documentElement.getAttribute('data-tour') === 'idle'`, 20000);
      await sleep(200);
      const pIdle = await evaluate(probeExpr(true));
      ck(`landing-auto-end-gate-dwell-${w}x${h}`, pIdle.tour === 'idle' && pIdle.gate && /等待人工/.test(pIdle.status || '') && pIdle.acceptN === 3 && pIdle.barDisp !== 'none' && pIdle.barInBody, { tour: pIdle.tour, barInBody: pIdle.barInBody, status: pIdle.status });
      await shot(`landing-${w}x${h}-iframe-auto-end-gate-dwell`);
    }
  }

  // ---------- 5. 键盘 Tab / focus-visible / Enter / Esc ----------
  {
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `${base}/harness?embed=1` });
    await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate'`, 10000);
    // 真实 Tab：从文档顶部出发，最多 80 次内到达导览按钮；过程中导览不得被 keydown 杀掉
    let reached = null;
    for (let i = 0; i < 80; i++) {
      await trustedKey('Tab', 'Tab', 9);
      reached = await evaluate(`(() => { const a = document.activeElement, bar = document.getElementById('tgBar'); return { inBar: bar.contains(a), label: a.textContent.trim(), tour: document.documentElement.getAttribute('data-tour') }; })()`);
      if (reached.inBar) break;
    }
    ck('kbd-tab-reaches-guide-focus-visible', reached && reached.inBar && reached.tour === 'gate' && (await evaluate(probeExpr(false))).focusVisibleBar, reached);
    // 若焦点不在「下一步」，Tab 到下一步（顺序 s → r → c → n）
    for (let i = 0; i < 5; i++) {
      const isNext = await evaluate(`document.activeElement && document.activeElement.getAttribute('data-a') === 'n'`);
      if (isNext) break;
      await trustedKey('Tab', 'Tab', 9);
    }
    const onNext = await evaluate(`document.activeElement && document.activeElement.getAttribute('data-a') === 'n'`);
    ck('kbd-tab-reaches-next-button', onNext === true, { onNext });
    await trustedKey('Enter', 'Enter', 13, '\r');
    await waitFor(`(() => { const sel = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]'); return sel && sel.getAttribute('data-wb-tab') === 'artifacts' && document.getElementById('tgBar').parentNode === document.getElementById('workbench'); })()`, 5000);
    const afterEnter = await evaluate(probeExpr(false));
    ck('kbd-enter-advances-to-workbench-manual', afterEnter.selTab === 'artifacts' && afterEnter.tour === 'idle' && afterEnter.panelText === '3/3 · 产物版本留存', { selTab: afterEnter.selTab, tour: afterEnter.tour, panelText: afterEnter.panelText });
    // 焦点在导览外（Enter 后落在页签按钮）按 Esc：跳过导览且不移动用户焦点、3s 不复活
    const focusOutside = await evaluate(`!document.getElementById('tgBar').contains(document.activeElement)`);
    await trustedKey('Escape', 'Escape', 27);
    await sleep(150);
    const afterEscOutside = await evaluate(probeExpr(false));
    ck('kbd-esc-focus-outside-skips-without-moving-focus', focusOutside === true && afterEscOutside.barOff === true && afterEscOutside.barDisp === 'none' && afterEscOutside.hi === null && afterEscOutside.tour === 'idle' && afterEscOutside.activeId === 'wbtab-artifacts', { focusOutside, barOff: afterEscOutside.barOff, hi: afterEscOutside.hi, activeId: afterEscOutside.activeId });
    await sleep(3000);
    const afterEsc2 = await evaluate(probeExpr(false));
    ck('kbd-esc-no-revival-after-3s', afterEsc2.barDisp === 'none' && afterEsc2.barOff === true, { barDisp: afterEsc2.barDisp });

    // 另开新页：焦点在导览按钮内按 Esc → 隐藏导览并把焦点回焦到非 inert 的 #btnWbToggle
    await send('Page.navigate', { url: `${base}/harness?embed=1` });
    await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate'`, 10000);
    await evaluate(`document.querySelector('#tgBar [data-a="n"]').focus()`);
    await trustedKey('Escape', 'Escape', 27);
    await sleep(150);
    const afterEsc = await evaluate(probeExpr(false));
    ck('kbd-esc-focus-inside-skips-and-returns-to-wb-toggle', afterEsc.barOff === true && afterEsc.barDisp === 'none' && afterEsc.hi === null && afterEsc.tour === 'idle' && afterEsc.activeId === 'btnWbToggle', { barOff: afterEsc.barOff, barDisp: afterEsc.barDisp, activeId: afterEsc.activeId });
  }

  // ---------- 6. prefers-reduced-motion：零自动计时器，点下一步真实算到闸门并停驻 ----------
  {
    await send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Page.navigate', { url: `${base}/harness?embed=1` });
    await waitFor(`window.__harnessLazyReady === true && document.documentElement.getAttribute('data-tour') === 'idle' && getComputedStyle(document.getElementById('tgBar')).display !== 'none'`, 6000);
    await sleep(3000);
    const rm0 = await evaluate(probeExpr(false));
    ck('rm-no-auto-run-idle-after-3s', /待运行/.test(rm0.status || '') && !rm0.gate && rm0.tour === 'idle' && rm0.panelText === '1/3 · 6 角色分工与证据' && rm0.hi === 'r' && rm0.barDisp === 'flex', { status: rm0.status, tour: rm0.tour, panelText: rm0.panelText });
    await shot('rm-1024x768-initial-static-guide');
    await trustedClick('#tgBar [data-a="n"]');
    await waitFor(`!!document.getElementById('gateCard') && /等待人工/.test(document.getElementById('statusChip').textContent)`, 4000);
    await sleep(3000);
    const rm1 = await evaluate(probeExpr(false));
    ck('rm-next-computes-real-gate-then-stops', rm1.gate && /等待人工/.test(rm1.status || '') && rm1.tour === 'idle' && rm1.panelText === '2/3 · 人工闸门拍板定稿' && rm1.wbAria === 'false' && rm1.acceptN === 3, { status: rm1.status, tour: rm1.tour, panelText: rm1.panelText });
    await shot('rm-1024x768-after-next-gate-still');
    await send('Emulation.setEmulatedMedia', { features: [] });
  }

  // ---------- 全局零外链 / 零错误 / 零 storage ----------
  const externalReq = requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('about:'));
  ck('global-zero-external-requests-zero-errors', externalReq.length === 0 && consoleErrors.length === 0 && pageErrors.length === 0, { externalReq: externalReq.slice(0, 10), consoleErrors: consoleErrors.slice(0, 10), pageErrors: pageErrors.slice(0, 10), requestCount: requests.length });
} catch (err) {
  ck('t113-chrome-script-no-fatal-exception', false, { error: String(err && err.stack ? err.stack : err) });
} finally {
  try { if (cdp) cdp.close(); } catch { /* ignore */ }
  try { if (chrome) chrome.kill('SIGKILL'); } catch { /* ignore */ }
  await sleep(150);
  try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  try { server.close(); } catch { /* ignore */ }
}

const failed = checks.filter((c) => !c.ok);
const report = { ok: failed.length === 0, passed: checks.length - failed.length, total: checks.length, failedChecks: failed.map((c) => c.id), screenshots, viewportResults, checks, note: '真实 Chrome/CDP 本地 HTTP；非真人测试；未部署' };
mkdirSync(outDir, { recursive: true });
const reportFile = join(outDir, 't113-chrome-report.json');
writeFileSync(reportFile, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ok: report.ok, passed: report.passed, total: report.total, failedChecks: report.failedChecks, screenshots: screenshots.length, report: reportFile }, null, 2));
process.exitCode = report.ok ? 0 : 1;
