// T-20B 应用内视觉自检（内部自测，非真人测试）：真实 Chrome/CDP，1440/1366/640/320。
// 检查档案预览（导出弹窗/工作台）与快速画像的：溢出/裁切、字号层级、焦点可见性、对比度、Toast 避让、空/异常状态；
// 并逐项确认 T-20A 三个 minor（Toast 避让、工作台预览标题字号、来源表卡片容器不可聚焦/无「可滚动查看」）是否真实关闭。
// 只读 release/study-agent.html；不修改产品代码。用法：node tests/redteam/t20b-visual-selftest.mjs [--html <path>] [--report <path>]
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const args = { html: join(root, 'release/study-agent.html'), report: join(root, 'private/t20b/report.json') };
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--html') args.html = resolve(process.argv[++i]);
  else if (process.argv[i] === '--report') args.report = resolve(process.argv[++i]);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EXPECT_RELEASE_BYTES = 688768;
const EXPECT_RELEASE_SHA = 'fc781df19480cd06c71060e89cf877196bde82fb5e0016bad95cb11f43b5ab4b';

function findBrowser() {
  const candidates = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  for (const p of candidates) if (existsSync(p)) return p;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    for (const d of (process.env.PATH || '').split(':')) {
      const p = join(d, name);
      if (existsSync(p) && !p.includes('trae-browser')) return p;
    }
  }
  throw new Error('未找到 Chrome/Chromium（可用 CHROME_BIN 指定）');
}
class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('CDP WebSocket 连接失败'))); });
    this.ws.addEventListener('message', (ev) => {
      let msg; try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.id) {
        const p = this.pending.get(msg.id); if (!p) return; this.pending.delete(msg.id); clearTimeout(p.t);
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`)); else p.resolve(msg.result);
        return;
      }
      for (const fn of (this.handlers.get(msg.method) || [])) { try { fn(msg.params, msg.sessionId); } catch { /* ignore */ } }
    });
  }
  send(method, params = {}, sessionId) {
    const id = this.id++; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method} 超时`)); }, 30000);
      this.pending.set(id, { resolve, reject, t, method });
      this.ws.send(JSON.stringify(msg));
    });
  }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

function contrastScanFn() {
  function parse(s) {
    const m = String(s || '').match(/rgba?\(([^)]+)\)/); if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    if (p.length < 3 || p.some((n) => !isFinite(n))) return null;
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function over(f, b) {
    const a = f.a + b.a * (1 - f.a); if (a <= 0) return { r: 255, g: 255, b: 255, a: 0 };
    return { r: (f.r * f.a + b.r * b.a * (1 - f.a)) / a, g: (f.g * f.a + b.g * b.a * (1 - f.a)) / a, b: (f.b * f.a + b.b * b.a * (1 - f.a)) / a, a };
  }
  function lum(c) { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function ratio(a, b) { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
  function visible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest('[hidden]') || el.closest('.sr-only')) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false;
    return true;
  }
  function effBg(el) {
    const layers = []; let n = el;
    while (n && n.nodeType === 1) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0) layers.push(c);
      if (c && c.a >= 1) break;
      n = n.parentElement;
    }
    let bg = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    return bg;
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let nodes = 0, min = Infinity, minText = ''; const bad = []; let cur;
  while ((cur = walker.nextNode())) {
    const t = String(cur.nodeValue || '').replace(/\s+/g, ' ').trim(); if (!t) continue;
    const el = cur.parentElement; if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
    if (!visible(el)) continue;
    const st = getComputedStyle(el); const fg = parse(st.color); if (!fg) continue;
    const bg = effBg(el); const r = ratio(over(fg, bg), bg);
    nodes++;
    if (r < min) { min = r; minText = t.slice(0, 50); }
    const size = parseFloat(st.fontSize) || 13, weight = parseInt(st.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const th = large ? 3 : 4.5;
    if (r + 1e-6 < th) bad.push({ text: t.slice(0, 60), ratio: +r.toFixed(2), threshold: th, color: st.color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`, size, weight });
  }
  return { nodes, minRatio: +(Number.isFinite(min) ? min : 0).toFixed(2), minText, violationCount: bad.length, violations: bad.slice(0, 8) };
}

// 真实裁切检测：元素内容溢出且被 overflow hidden/clip 祖先裁切或超出视口；overflow auto/scroll 容器内滚动内容不计裁切。
function clipScanExpr(rootSel) {
  return `(() => {
    const root = document.querySelector(${JSON.stringify(rootSel)});
    if (!root) return { missing: true, items: [] };
    const items = [];
    for (const el of root.querySelectorAll('*')) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.clientWidth <= 0 || el.scrollWidth <= el.clientWidth + 1) continue;
      const st = getComputedStyle(el);
      if (st.overflowX !== 'visible') continue;
      let p = el.parentElement; let clipped = false; let why = ''; let skip = false;
      while (p) {
        const ps = getComputedStyle(p);
        if (ps.overflowX === 'auto' || ps.overflowX === 'scroll') { p = null; break; }
        if (ps.overflowX === 'hidden' || ps.overflowX === 'clip') {
          if ((p.classList && p.classList.contains('sr-only')) || (ps.position === 'absolute' && parseFloat(ps.width) <= 1 && parseFloat(ps.height) <= 1)) { skip = true; break; }
          const er = el.getBoundingClientRect(); const pr = p.getBoundingClientRect();
          const bl = parseFloat(ps.borderLeftWidth) || 0; const brd = parseFloat(ps.borderRightWidth) || 0;
          if (er.right > pr.right - brd + 1 || er.left < pr.left + bl - 1) { clipped = true; why = 'ancestor:' + p.tagName + '.' + (typeof p.className === 'string' ? p.className : ''); }
          break;
        }
        p = p.parentElement;
      }
      if (skip) continue;
      if (!clipped) {
        const er = el.getBoundingClientRect();
        if (er.right > innerWidth + 1 || er.left < -1) { clipped = true; why = 'viewport'; }
      }
      if (clipped) items.push({ tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', over: el.scrollWidth - el.clientWidth, why, text: (el.textContent || '').trim().slice(0, 40) });
    }
    return { missing: false, items: items.slice(0, 10) };
  })()`;
}

function typoScanExpr(rootSel) {
  return `(() => {
    const root = document.querySelector(${JSON.stringify(rootSel)});
    if (!root) return { missing: true, sizes: {}, offenders: [] };
    const allowed = [7.5, 11, 12, 13, 14, 16, 18, 27];
    const sizes = {}; const offenders = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let cur;
    while ((cur = walker.nextNode())) {
      const t = String(cur.nodeValue || '').replace(/\\s+/g, ' ').trim(); if (!t) continue;
      const el = cur.parentElement; if (!el || ['SCRIPT','STYLE','NOSCRIPT','TITLE'].includes(el.tagName)) continue;
      if (el.closest('.sr-only') || el.closest('[hidden]')) continue;
      const dt = el.closest('details'); if (dt && !dt.open && !el.closest('summary')) continue;
      const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
      const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) continue;
      const fs = parseFloat(st.fontSize); if (!Number.isFinite(fs)) continue;
      sizes[fs] = (sizes[fs] || 0) + 1;
      if (!allowed.includes(fs) && offenders.length < 20) offenders.push({ fs, tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', text: t.slice(0, 30) });
    }
    return { missing: false, sizes, offenders };
  })()`;
}

const toastMetricsExpr = `(() => {
  const t = document.getElementById('toast'); if (!t) return { missing: true };
  const r = t.getBoundingClientRect(); const st = getComputedStyle(t);
  const overlap = (a, b) => a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0;
  const m = document.querySelector('#exportModal:not([hidden]) .modal') || document.querySelector('#newModal:not([hidden]) .modal');
  const mr = m ? m.getBoundingClientRect() : null;
  const head = m ? m.querySelector('.modal-head') : null;
  const hr = head ? head.getBoundingClientRect() : null;
  const footBtns = m ? Array.from(m.querySelectorAll('.modal-foot .btn, .modal-close')).map((b) => b.getBoundingClientRect()) : [];
  const comp = document.querySelector('.composer-inner'); const cr = comp ? comp.getBoundingClientRect() : null;
  return {
    shown: t.classList.contains('show'), text: t.textContent.trim(), role: t.getAttribute('role'), live: t.getAttribute('aria-live'),
    top: st.top, pointerEvents: st.pointerEvents, position: st.position,
    rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height },
    centerDelta: innerWidth ? Math.abs((r.left + r.right) / 2 - innerWidth / 2) : 0,
    modalTop: mr ? mr.top : null, arrowGap: mr ? Number((mr.top - r.bottom).toFixed(2)) : null,
    overlapModal: overlap(r, mr), overlapHead: overlap(r, hr),
    overlapButtons: footBtns.reduce((acc, b) => acc + overlap(r, b), 0),
    overlapComposer: overlap(r, cr)
  };
})()`;

const cases = [
  { id: '1440x900', w: 1440, h: 900 },
  { id: '1366x768', w: 1366, h: 768 },
  { id: '640x640', w: 640, h: 640 },
  { id: '320x640', w: 320, h: 640 }
];
const abnormalSpecs = [
  { name: 'empty', csv: '   \n', error: '请先粘贴本地 CSV（第一行表头，逗号或分号分隔）。' },
  { name: 'headerOnly', csv: 'id,score\n', error: 'CSV 没有可解析的数据行或表头；请检查格式。' },
  { name: 'duplicate', csv: 'a,a\n1,2\n', error: 'CSV 解析失败：CSV 列名重复：a' },
  { name: 'mismatch', csv: 'a,b\n1,2,3\n', error: 'CSV 解析失败：第 2 行（数据第 1 行）列数不一致：期望 2，收到 3' },
  { name: 'noNumeric', csv: 'name,city\nAlice,Beijing\nBob,Shanghai\n', statusSub: '未检测到', charts: 1 },
  { name: 'singleRow', csv: 'x,y\n5,10\n', statusSub: '有效样本不足', charts: 2 },
  { name: 'allMissing', csv: 'x,y\n,\n,\n', statusSub: '未检测到', charts: 1 }
];

const report = { ok: false, browser: null, html: args.html, release: null, cases: [], failedCases: [], findings: [], startedAt: new Date().toISOString() };
let cdp; let chrome; let tmp;
try {
  const relBuf = readFileSync(args.html);
  const relSha = createHash('sha256').update(relBuf).digest('hex');
  report.release = { bytes: relBuf.length, sha256: relSha, expectBytes: EXPECT_RELEASE_BYTES, expectSha: EXPECT_RELEASE_SHA, ok: relBuf.length === EXPECT_RELEASE_BYTES && relSha === EXPECT_RELEASE_SHA };
  const realCsv = readFileSync(join(root, 'src/data/uci-student-performance/student-mat.csv'), 'utf8');
  const profileDir = mkdtempSync(join(tmpdir(), 't20b-profile-'));
  tmp = mkdtempSync(join(tmpdir(), 't20b-tmp-'));
  const downloadRoot = join(tmp, 'downloads'); mkdirSync(downloadRoot, { recursive: true });
  report.browserPath = findBrowser();
  chrome = spawn(report.browserPath, [
    '--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
    '--disable-sync', '--disable-features=Translate,MediaRouter,OptimizationHints', '--metrics-recording-only',
    '--mute-audio', '--hide-scrollbars', '--window-size=1440,900', '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`, 'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let errTail = ''; chrome.stderr.on('data', (d) => { errTail = (errTail + d.toString()).slice(-1500); });
  const portFile = join(profileDir, 'DevToolsActivePort');
  const tLaunch = Date.now();
  while (!existsSync(portFile)) { if (Date.now() - tLaunch > 20000) throw new Error('浏览器启动超时：' + errTail); await sleep(50); }
  const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
  cdp = new CDP(`ws://127.0.0.1:${Number(port)}${wsPath}`); await cdp.open();
  report.browser = (await cdp.send('Browser.getVersion')).product;
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  const send = (method, params = {}) => cdp.send(method, params, sessionId);
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed');
    return r.result?.value;
  };
  const waitFor = async (expr, desc, timeout = 15000) => {
    const t = Date.now();
    while (Date.now() - t < timeout) { try { if (await evaluate(`Boolean(${expr})`)) return true; } catch { /* ignore */ } await sleep(40); }
    throw new Error('等待超时：' + desc);
  };
  const press = async (key, code, vk, text) => {
    const base = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: 0 };
    if (text !== undefined) { base.text = text; base.unmodifiedText = text; }
    await send('Input.dispatchKeyEvent', { type: text !== undefined ? 'keyDown' : 'rawKeyDown', ...base });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: 0 });
  };
  const click = async (sel) => {
    const r = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'missing'; if (el.disabled) return 'disabled'; el.scrollIntoView({ block: 'center', inline: 'center' }); el.click(); return 'ok'; })()`);
    if (r !== 'ok') throw new Error(`点击 ${sel} 失败：${r}`);
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Log.enable');
  try { await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadRoot, eventsEnabled: true }); } catch { try { await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadRoot }); } catch { /* ignore */ } }
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__storageWrites = []; window.__netCalls = [];
      try { const orig = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { try { window.__storageWrites.push({ type: 'storage', key: String(k) }); } catch {} return orig.call(this, k, v); }; } catch {}
      try { const d = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie'); if (d && d.set) Object.defineProperty(Document.prototype, 'cookie', { configurable: d.configurable, enumerable: d.enumerable, get: d.get, set(v) { try { window.__storageWrites.push({ type: 'cookie', key: String(v).slice(0, 24) }); } catch {} return d.set.call(this, v); } }); } catch {}
      try { if (window.fetch) { const o = window.fetch; window.fetch = function (...a) { try { window.__netCalls.push({ type: 'fetch', url: String(a[0]).slice(0, 100) }); } catch {} return o.apply(this, a); }; } const xo = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (m, u, ...r) { try { window.__netCalls.push({ type: 'xhr', url: String(u).slice(0, 100) }); } catch {} return xo.call(this, m, u, ...r); }; if (window.WebSocket) { const WO = window.WebSocket; window.WebSocket = function (...a) { try { window.__netCalls.push({ type: 'ws' }); } catch {} return new WO(...a); }; window.WebSocket.prototype = WO.prototype; } if (navigator.sendBeacon) { const ob = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = function (u, ...r) { try { window.__netCalls.push({ type: 'beacon' }); } catch {} return ob(u, ...r); }; } } catch {}
    })();`
  });
  let requests = []; let consoleErrors = []; let pageErrors = []; let logErrors = [];
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); });
  cdp.on('Runtime.exceptionThrown', (p) => { const d = p.exceptionDetails || {}; pageErrors.push(d.exception?.description || d.text || 'exception'); });
  cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) requests.push(p.request.url); });
  cdp.on('Log.entryAdded', (p) => { const e = p.entry || {}; if (e.level === 'error') logErrors.push(`${e.source || ''}: ${e.text || ''}`); });

  const previewMetricsExpr = (sel) => `(() => {
    const root = document.querySelector(${JSON.stringify(sel)});
    if (!root) return { missing: true };
    const modal = root.closest('.modal');
    const headTitle = root.querySelector('.dp-head-title');
    const sectionTitles = Array.from(root.querySelectorAll('.dp-section-title'));
    const tableWrap = root.querySelector('.dossier-table-wrap');
    const table = root.querySelector('.dossier-sources-table');
    const charts = Array.from(root.querySelectorAll('.dossier-chart')).map((fig) => {
      const scroll = fig.querySelector('.dossier-chart-scroll'); const svg = fig.querySelector('svg');
      const sr = scroll ? scroll.getBoundingClientRect() : null; const vr = svg?.viewBox?.baseVal; const r = svg ? svg.getBoundingClientRect() : null;
      return {
        scrollTab: scroll?.getAttribute('tabindex'), scrollRole: scroll?.getAttribute('role'), scrollAria: scroll?.getAttribute('aria-label') || '',
        focusable: scroll ? scroll.tabIndex === 0 : false, scrollable: scroll ? scroll.scrollWidth > scroll.clientWidth + 1 : false,
        scrollFits: !!sr && sr.width > 0 && sr.left >= -1 && sr.right <= innerWidth + 1,
        svgW: r ? Math.round(r.width) : 0, viewBoxW: vr ? vr.width : 0, scale: r && vr && vr.width ? +(r.width / vr.width).toFixed(3) : null
      };
    });
    const tableWrapInfo = tableWrap ? {
      attrs: Array.from(tableWrap.attributes).map((a) => a.name), tabindex: tableWrap.getAttribute('tabindex'), role: tableWrap.getAttribute('role'),
      aria: tableWrap.getAttribute('aria-label') || '', tabIndex: tableWrap.tabIndex, focusable: tableWrap.tabIndex === 0,
      scrollable: tableWrap.scrollWidth > tableWrap.clientWidth + 1, hasScrollCopy: /可滚动查看/.test(tableWrap.outerHTML),
      fits: (() => { const r = tableWrap.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1; })(),
      display: table ? getComputedStyle(table).display : ''
    } : null;
    const rows = Array.from(table?.querySelectorAll('tbody tr') || []).length;
    const thScopes = Array.from(table?.querySelectorAll('thead th') || []).map((th) => th.getAttribute('scope'));
    const out = {
      missing: false,
      sectionAria: root.getAttribute('aria-label') || '',
      headTitle: headTitle ? { tag: headTitle.tagName, text: headTitle.textContent.trim(), fs: parseFloat(getComputedStyle(headTitle).fontSize) } : null,
      sectionFs: sectionTitles.map((x) => parseFloat(getComputedStyle(x).fontSize)),
      modalTitleFs: modal ? (() => { const h2 = modal.querySelector('.modal-head h2'); return h2 ? parseFloat(getComputedStyle(h2).fontSize) : null; })() : null,
      tableWrap: tableWrapInfo, tableAria: table ? table.getAttribute('aria-label') || '' : '', tableRole: table ? table.getAttribute('role') || '' : '',
      rows, thScopes, charts,
      links: root.querySelectorAll('a').length, hrefs: root.querySelectorAll('[href]').length, scripts: root.querySelectorAll('script').length,
      overflowDoc: document.documentElement.scrollWidth - innerWidth, overflowBody: document.body.scrollWidth - innerWidth,
      modalOverflowX: modal ? modal.scrollWidth - modal.clientWidth : 0,
      modalBodyOverflowX: modal ? (() => { const b = modal.querySelector('.modal-body'); return b ? b.scrollWidth - b.clientWidth : 0; })() : 0,
      rootFits: (() => { const r = root.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1; })(),
      panelOverflow: root.closest('#wbPanel') ? (() => { const p = root.closest('#wbPanel'); return p.scrollWidth - p.clientWidth; })() : null
    };
    return out;
  })()`;

  for (const c of cases) {
    requests = []; consoleErrors = []; pageErrors = []; logErrors = [];
    const dlDir = join(downloadRoot, c.id); mkdirSync(dlDir, { recursive: true });
    try { await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir, eventsEnabled: true }); } catch { /* ignore */ }
    await send('Emulation.setDeviceMetricsOverride', { width: c.w, height: c.h, deviceScaleFactor: 1, mobile: false });
    await sleep(40);
    await send('Page.navigate', { url: pathToFileURL(args.html).href });
    await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '页面初始化');
    await sleep(100);
    const res = { id: c.id, viewport: [c.w, c.h], flags: {}, details: {} };
    try {
      // ---------- 导出弹窗档案预览（1440/1366/640/320） ----------
      await click('#btnLoadDemo');
      await waitFor("document.getElementById('statusChip').textContent.includes('等你拍板')", 'HUMAN_GATE');
      for (let guard = 0; guard < 6; guard++) {
        const open = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding[data-severity=\"blocker\"][data-status=\"open\"]')).map((f) => f.getAttribute('data-finding'))");
        if (!open.length) break;
        const id = open[0];
        const hasBody = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${id}"] .finding-body'))`);
        if (!hasBody) { await click(`.finding[data-finding="${id}"] .finding-head`); await sleep(80); }
        await click(`[data-gate-action="accept"][data-finding="${id}"]`);
        await waitFor(`document.querySelector('.finding[data-finding="${id}"]')?.getAttribute('data-status') === 'resolved'`, '接受 ' + id);
        await sleep(100);
      }
      await waitFor("document.getElementById('statusChip').textContent.includes('可定稿')", '可定稿');
      await click('#btnRun'); await waitFor("!document.getElementById('exportModal').hidden", '导出弹窗打开'); await sleep(120);
      const modalMetrics = await evaluate(previewMetricsExpr('#exportModal .dossier-preview'));
      const modalClip = await evaluate(clipScanExpr('#exportModal .modal'));
      const modalTypo = await evaluate(typoScanExpr('#exportModal .modal'));
      const modalContrast = await evaluate(`(${contrastScanFn.toString()})()`);
      // 来源表容器不可聚焦验证
      const wrapFocus = await evaluate("(() => { const w = document.querySelector('#exportModal .dossier-table-wrap'); if (!w) return { missing: true }; w.focus(); return { activeIsWrap: document.activeElement === w, tabIndex: w.tabIndex }; })()");
      // 键盘路径 & 焦点可见性
      const focusSeq = []; await evaluate("document.getElementById('btnCloseModal').focus()");
      for (let i = 0; i < 24; i++) {
        await press('Tab', 'Tab', 9); await sleep(25);
        const info = await evaluate("(() => { const el = document.activeElement; const r = el?.getBoundingClientRect ? el.getBoundingClientRect() : null; const st = el ? getComputedStyle(el) : null; return { id: el?.id || '', cls: typeof el?.className === 'string' ? el.className : '', dl: el?.getAttribute?.('data-download') || '', inside: !!el?.closest?.('#exportModal'), visible: !!r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth, full: !!r && r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, focusVisible: el?.matches?.(':focus-visible') || false, outline: st ? st.outlineStyle + ' ' + st.outlineWidth : '' }; })()");
        focusSeq.push(info);
        if (info.dl === 'research-dossier.md') break;
      }
      // 触发导出 Toast 并测避让（T-20A minor1）
      await click('#exportModal [data-download="research-dossier.md"]');
      await waitFor("document.getElementById('toast').classList.contains('show')", '导出 Toast 显示');
      await sleep(120);
      const exportToast = await evaluate(toastMetricsExpr);
      await sleep(2800); // 等 Toast 自动消失，避免影响后续状态
      const exportToastHidden = await evaluate("!document.getElementById('toast').classList.contains('show')");
      // Esc 关闭，焦点回定稿导出按钮
      await press('Escape', 'Escape', 27); await waitFor("document.getElementById('exportModal').hidden", '关闭导出弹窗'); await sleep(80);
      const escFocus = await evaluate("(() => { const el = document.activeElement; const r = el?.getBoundingClientRect ? el.getBoundingClientRect() : null; return { id: el?.id || '', tag: el?.tagName || '', visible: !!r && r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, dataExport: el?.getAttribute?.('data-export') || '', inFinalize: !!el?.closest?.('#finalizeCard') }; })()");

      // ---------- 工作台档案预览（标题层级 minor2 + 来源表容器 minor3） ----------
      await click('#btnWbToggle'); await waitFor("(() => { const w = document.getElementById('workbench'); if (getComputedStyle(w).display === 'none' || w.getAttribute('inert') !== null) return false; const r = w.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1; })()", '打开工作台');
      await click('#wbtab-artifacts');
      await waitFor("Boolean(document.querySelector('#wbPanel [data-artifact=\"dossier\"]:not([disabled])'))", '档案产物入口');
      await click('#wbPanel [data-artifact="dossier"]');
      await waitFor("Boolean(document.querySelector('#workbench .artifact-detail .dossier-preview'))", '工作台预览'); await sleep(120);
      const wbMetrics = await evaluate(previewMetricsExpr('#workbench .artifact-detail .dossier-preview'));
      const wbHeading = await evaluate(`(() => { const art = document.querySelector('#workbench .artifact-detail h3'); const pv = document.querySelector('#workbench .artifact-detail .dp-head-title'); const sec = document.querySelector('#workbench .artifact-detail .dp-section-title'); return { artifact: art ? { tag: art.tagName, fs: parseFloat(getComputedStyle(art).fontSize), text: art.textContent.trim().slice(0, 12) } : null, preview: pv ? { tag: pv.tagName, fs: parseFloat(getComputedStyle(pv).fontSize), text: pv.textContent.trim() } : null, section: sec ? { tag: sec.tagName, fs: parseFloat(getComputedStyle(sec).fontSize) } : null }; })()`);
      const wbClip = await evaluate(clipScanExpr('#workbench .artifact-detail'));
      const wbTypo = await evaluate(typoScanExpr('#workbench .artifact-detail'));
      const wbContrast = await evaluate(`(${contrastScanFn.toString()})()`);
      const wbWrapFocus = await evaluate("(() => { const w = document.querySelector('#workbench .dossier-table-wrap'); if (!w) return { missing: true }; w.focus(); return { activeIsWrap: document.activeElement === w, tabIndex: w.tabIndex }; })()");
      const wbTabSeq = []; await evaluate("document.querySelector('#wbPanel [data-artifact=\"dossier\"]').focus()");
      for (let i = 0; i < 24; i++) {
        await press('Tab', 'Tab', 9); await sleep(25);
        const info = await evaluate("(() => { const el = document.activeElement; const r = el?.getBoundingClientRect ? el.getBoundingClientRect() : null; const st = el ? getComputedStyle(el) : null; return { id: el?.id || '', cls: typeof el?.className === 'string' ? el.className : '', inside: !!el?.closest?.('#workbench'), visible: !!r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth, focusVisible: el?.matches?.(':focus-visible') || false, outline: st ? st.outlineStyle + ' ' + st.outlineWidth : '' }; })()");
        wbTabSeq.push(info);
        if (/dossier-chart-scroll/.test(info.cls)) break;
      }
      await click('#btnWbClose'); await sleep(120);
      if (await evaluate("document.getElementById('workbench').classList.contains('open') || getComputedStyle(document.getElementById('workbench')).display !== 'none'")) { await press('Escape', 'Escape', 27); await sleep(120); }

      // ---------- 快速画像（真实 UCI CSV） ----------
      await send('Page.navigate', { url: pathToFileURL(args.html).href });
      await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '快速画像页面初始化'); await sleep(100);
      await click('#btnQuickProfile'); await waitFor("!document.getElementById('newModal').hidden", '快速画像弹窗'); await sleep(100);
      const setCsv = async (csv, question = '视觉自检') => {
        await evaluate(`(() => { const c = document.getElementById('newCsv'); const q = document.getElementById('newQuestion'); c.focus(); c.value = ${JSON.stringify(csv)}; c.dispatchEvent(new Event('input', { bubbles: true })); if (q) q.value = ${JSON.stringify(question)}; })()`);
        await click('#newSubmit');
      };
      await setCsv(realCsv);
      await waitFor("Boolean(document.querySelector('#localResult .quick-profile-extras'))", '快速画像结果'); await sleep(140);
      const quickMetrics = await evaluate(`(() => {
        const r = document.getElementById('localResult'); const m = document.querySelector('#newModal .modal');
        const extras = r.querySelector('.quick-profile-extras');
        const charts = Array.from(extras.querySelectorAll('.dossier-chart')).map((fig) => {
          const scroll = fig.querySelector('.dossier-chart-scroll'); const svg = fig.querySelector('svg');
          const sr = scroll ? scroll.getBoundingClientRect() : null; const vr = svg?.viewBox?.baseVal; const rr = svg ? svg.getBoundingClientRect() : null;
          return { focusable: scroll ? scroll.tabIndex === 0 : false, role: scroll?.getAttribute('role'), aria: scroll?.getAttribute('aria-label') || '', scrollable: scroll ? scroll.scrollWidth > scroll.clientWidth + 1 : false, fits: !!sr && sr.left >= -1 && sr.right <= innerWidth + 1, svgW: rr ? Math.round(rr.width) : 0, viewBoxW: vr ? vr.width : 0, scale: rr && vr && vr.width ? +(rr.width / vr.width).toFixed(3) : null };
        });
        const wraps = Array.from(r.querySelectorAll('.stat-table-wrap')).map((w) => ({ tabindex: w.getAttribute('tabindex'), role: w.getAttribute('role'), aria: w.getAttribute('aria-label') || '', focusable: w.tabIndex === 0, overflowX: getComputedStyle(w).overflowX, scrollable: w.scrollWidth > w.clientWidth + 1, fits: (() => { const q = w.getBoundingClientRect(); return q.width > 0 && q.left >= -1 && q.right <= innerWidth + 1; })() }));
        const grid = extras.querySelector('.dp-grid'); const gr = grid ? grid.getBoundingClientRect() : null; const lr = r.getBoundingClientRect(); const mr = m.getBoundingClientRect();
        const heads = { modalH2: parseFloat(getComputedStyle(m.querySelector('.modal-head h2')).fontSize), resultH3: parseFloat(getComputedStyle(r.querySelector('h3')).fontSize), extrasH4: parseFloat(getComputedStyle(extras.querySelector('.dp-section-title')).fontSize) };
        const active = document.activeElement;
        const focusEl = active ? { id: active.id || '', tag: active.tagName, outline: getComputedStyle(active).outlineStyle + ' ' + getComputedStyle(active).outlineWidth } : null;
        return {
          overflowDoc: document.documentElement.scrollWidth - innerWidth, overflowBody: document.body.scrollWidth - innerWidth,
          modalOverflowX: m.scrollWidth - m.clientWidth,
          rows: r.querySelector('.stat-table[aria-label="描述统计表"]')?.querySelectorAll('tbody tr').length || 0,
          overviewRows: r.querySelector('.stat-table[aria-label="字段概览表"]')?.querySelectorAll('tbody tr').length || 0,
          charts, wraps, grid: gr ? { fitsLocal: gr.right <= lr.right + 1, fitsModal: gr.right <= mr.right + 1, right: Math.round(gr.right), modalRight: Math.round(mr.right) } : null,
          heads, focusEl, links: extras.querySelectorAll('a').length, hrefs: extras.querySelectorAll('[href]').length
        };
      })()`);
      const quickClip = await evaluate(clipScanExpr('#newModal .modal'));
      const quickTypo = await evaluate(typoScanExpr('#newModal .modal'));
      const quickContrast = await evaluate(`(${contrastScanFn.toString()})()`);
      // 键盘：焦点可见性 + 表格滚动容器可滚动 + 图表可滚动
      const quickFocusSeq = []; await evaluate("document.getElementById('btnCloseNew').focus()");
      for (let i = 0; i < 40; i++) {
        await press('Tab', 'Tab', 9); await sleep(20);
        const info = await evaluate("(() => { const el = document.activeElement; const r = el?.getBoundingClientRect ? el.getBoundingClientRect() : null; const st = el ? getComputedStyle(el) : null; return { id: el?.id || '', cls: typeof el?.className === 'string' ? el.className : '', dl: el?.hasAttribute?.('data-profile-download') || false, inside: !!el?.closest?.('#newModal'), visible: !!r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth, focusVisible: el?.matches?.(':focus-visible') || false, outline: st ? st.outlineStyle + ' ' + st.outlineWidth : '' }; })()");
        quickFocusSeq.push(info);
        // T-24B 下载区前移到图表之前：需继续 Tab 至等价数据表/图表滚动区后再结束
        if (info.dl && quickFocusSeq.some((x) => /stat-table-wrap/.test(x.cls)) && quickFocusSeq.some((x) => /dossier-chart-scroll/.test(x.cls))) break;
      }
      // 表格横向滚动键盘可达（聚焦后 ArrowRight）
      const tableArrow = await evaluate(`(() => { const ws = Array.from(document.querySelectorAll('#localResult .stat-table-wrap')); const w = ws.find((x) => x.scrollWidth > x.clientWidth + 1) || ws[0]; if (!w) return { missing: true }; w.scrollLeft = 0; w.focus(); return { focused: document.activeElement === w, scrollable: w.scrollWidth > w.clientWidth + 1, aria: w.getAttribute('aria-label') || '' }; })()`);
      if (tableArrow.focused) { await press('ArrowRight', 'ArrowRight', 39); await sleep(80); tableArrow.scrollLeft = await evaluate("(() => { const ws = Array.from(document.querySelectorAll('#localResult .stat-table-wrap')); const w = ws.find((x) => x.scrollWidth > x.clientWidth + 1) || ws[0]; return w ? w.scrollLeft : 0; })()"); }
      // 快速画像导出 Toast 避让
      await click('#localResult [data-profile-download]');
      await waitFor("document.getElementById('toast').classList.contains('show')", '快速画像 Toast 显示'); await sleep(120);
      const quickToast = await evaluate(toastMetricsExpr);
      await sleep(2800);
      // 异常/边界状态（视觉/溢出/对比度）
      const abnormal = {};
      for (const sp of abnormalSpecs) {
        await setCsv(sp.csv, '视觉边界');
        if (sp.error) {
          await waitFor(`document.querySelector('#newModal .form-error')?.textContent === ${JSON.stringify(sp.error)}`, '异常错误 ' + sp.name); await sleep(60);
          const clip = await evaluate(clipScanExpr('#newModal .modal'));
          const ct = await evaluate(`(${contrastScanFn.toString()})()`);
          const st = await evaluate("(() => { const e = document.querySelector('#newModal .form-error'); const m = document.querySelector('#newModal .modal'); return { role: e?.getAttribute('role') || '', active: document.activeElement?.id || '', resultGone: !document.getElementById('localResult'), overflowDoc: document.documentElement.scrollWidth - innerWidth, overflowBody: document.body.scrollWidth - innerWidth, modalOverflowX: m.scrollWidth - m.clientWidth, text: e?.textContent || '' }; })()");
          abnormal[sp.name] = { ok: st.role === 'alert' && st.active === 'newCsv' && st.resultGone && st.overflowDoc <= 0 && st.overflowBody <= 0 && st.modalOverflowX <= 0 && clip.items.length === 0 && ct.violationCount === 0, clip: clip.items, contrast: { min: ct.minRatio, violations: ct.violationCount }, ...st };
        } else {
          await waitFor(`document.querySelector('#localResult .qp-status')?.textContent.includes(${JSON.stringify(sp.statusSub)})`, '异常状态 ' + sp.name); await sleep(60);
          const clip = await evaluate(clipScanExpr('#newModal .modal'));
          const ct = await evaluate(`(${contrastScanFn.toString()})()`);
          const st = await evaluate("(() => { const r = document.getElementById('localResult'); const extras = r?.querySelector('.quick-profile-extras'); const m = document.querySelector('#newModal .modal'); const wraps = Array.from(r?.querySelectorAll('.stat-table-wrap') || []); return { status: r?.querySelector('.qp-status')?.textContent || '', charts: r?.querySelectorAll('.dossier-chart').length || 0, wraps: wraps.length, wrapAttrsOk: wraps.every((w) => w.getAttribute('tabindex') === '0' && w.getAttribute('role') === 'region' && w.tabIndex === 0), overflowDoc: document.documentElement.scrollWidth - innerWidth, overflowBody: document.body.scrollWidth - innerWidth, modalOverflowX: m.scrollWidth - m.clientWidth, activeTag: document.activeElement?.tagName || '', activeId: document.activeElement?.id || '' }; })()");
          abnormal[sp.name] = { ok: st.charts === sp.charts && st.overflowDoc <= 0 && st.overflowBody <= 0 && st.modalOverflowX <= 0 && clip.items.length === 0 && ct.violationCount === 0 && st.wrapAttrsOk, clip: clip.items, contrast: { min: ct.minRatio, violations: ct.violationCount }, ...st };
        }
      }
      await click('#newCancel'); await waitFor("document.getElementById('newModal').hidden", '关闭快速画像');
      const storage = await evaluate("({ writes: Array.isArray(window.__storageWrites) ? window.__storageWrites : [], keys: Object.keys(localStorage).length + Object.keys(sessionStorage).length, cookie: document.cookie, netCalls: Array.isArray(window.__netCalls) ? window.__netCalls : [] })");
      const external = requests.filter((u) => /^(https?|wss?):/i.test(u));
      const nonLocal = requests.filter((u) => !/^(file:|data:|blob:|about:)/i.test(u));
      const errors = { console: consoleErrors, page: pageErrors, log: logErrors };

      const exportTitle = modalMetrics.headTitle;
      const minor1Toast = exportToast.shown && exportToast.top === '4px' && exportToast.role === 'status' && exportToast.live === 'polite' &&
        exportToast.pointerEvents === 'none' && exportToast.overlapModal === 0 && exportToast.overlapHead === 0 &&
        exportToast.overlapButtons === 0 && exportToast.overlapComposer === 0 && exportToast.arrowGap >= 8 &&
        exportToast.rect.top >= 0 && exportToast.rect.bottom <= c.h && exportToast.centerDelta <= 1.5 && exportToastHidden;
      const minor2Heading = wbHeading.artifact && wbHeading.preview && wbHeading.section &&
        wbHeading.artifact.fs === 13 && wbHeading.preview.fs <= wbHeading.artifact.fs && [12, 13, 14].includes(wbHeading.preview.fs) &&
        wbHeading.section.fs <= wbHeading.preview.fs && modalMetrics.modalTitleFs != null && modalMetrics.headTitle && modalMetrics.headTitle.fs <= modalMetrics.modalTitleFs &&
        modalMetrics.headTitle.fs <= modalMetrics.modalTitleFs && (modalMetrics.sectionFs || []).every((fs) => fs <= modalMetrics.headTitle.fs) &&
        wbMetrics.sectionAria === '研究档案预览' && modalMetrics.sectionAria === '研究档案预览';
      const minor3Wrap = modalMetrics.tableWrap && modalMetrics.tableWrap.attrs.every((a) => a === 'class') && modalMetrics.tableWrap.tabindex === null &&
        modalMetrics.tableWrap.role === null && modalMetrics.tableWrap.aria === '' && modalMetrics.tableWrap.focusable === false &&
        modalMetrics.tableWrap.scrollable === false && modalMetrics.tableWrap.hasScrollCopy === false && modalMetrics.tableWrap.fits &&
        modalMetrics.tableAria === '证据来源表' && modalMetrics.tableRole === '' && modalMetrics.rows === 5 &&
        modalMetrics.thScopes.length === 7 && modalMetrics.thScopes.every((s) => s === 'col') && modalMetrics.tableWrap.display === 'block' &&
        wbMetrics.tableWrap && wbMetrics.tableWrap.attrs.every((a) => a === 'class') && wbMetrics.tableWrap.tabindex === null &&
        wbMetrics.tableWrap.role === null && wbMetrics.tableWrap.aria === '' && wbMetrics.tableWrap.focusable === false &&
        wbMetrics.tableWrap.scrollable === false && wbMetrics.tableWrap.hasScrollCopy === false && wbMetrics.tableWrap.fits &&
        wbMetrics.tableAria === '证据来源表' && wbMetrics.tableRole === '' && wbMetrics.rows === 5 &&
        wbMetrics.thScopes.length === 7 && wbMetrics.thScopes.every((s) => s === 'col') && wbMetrics.tableWrap.display === 'block' &&
        wrapFocus.activeIsWrap === false && wrapFocus.tabIndex < 0 && wbWrapFocus.activeIsWrap === false && wbWrapFocus.tabIndex < 0 &&
        modalMetrics.charts.length === 2 && modalMetrics.charts.every((ch) => ch.scrollTab === '0' && ch.scrollRole === 'region' && /可横向滚动查看/.test(ch.scrollAria) && ch.focusable && ch.scrollable && ch.scrollFits && Math.abs(ch.scale - 1) <= 0.02) &&
        wbMetrics.charts.length === 2 && wbMetrics.charts.every((ch) => ch.scrollTab === '0' && ch.scrollRole === 'region' && /可横向滚动查看/.test(ch.scrollAria) && ch.focusable && ch.scrollable && ch.scrollFits && Math.abs(ch.scale - 1) <= 0.02);

      const previewLayoutOk = modalMetrics.missing === false && modalMetrics.rootFits && modalMetrics.overflowDoc <= 0 && modalMetrics.overflowBody <= 0 &&
        modalMetrics.modalOverflowX <= 0 && modalMetrics.modalBodyOverflowX <= 0 && modalClip.items.length === 0 &&
        modalMetrics.links === 0 && modalMetrics.hrefs === 0 && modalMetrics.scripts === 0 &&
        wbMetrics.missing === false && wbMetrics.rootFits && wbMetrics.overflowDoc <= 0 && wbMetrics.overflowBody <= 0 &&
        wbMetrics.panelOverflow <= 1 && wbClip.items.length === 0 && wbMetrics.links === 0 && wbMetrics.hrefs === 0 && wbMetrics.scripts === 0;
      const previewTypoOk = !!(modalTypo.offenders.length === 0 && wbTypo.offenders.length === 0 && minor2Heading &&
        modalMetrics.headTitle && modalMetrics.headTitle.fs === 14 && exportTitle);
      const previewFocusOk = focusSeq.length > 0 && focusSeq.some((x) => /dossier-chart-scroll/.test(x.cls)) &&
        focusSeq.some((x) => x.dl === 'research-dossier.md' && x.full) &&
        focusSeq.every((x) => x.inside && x.visible && x.focusVisible && x.outline.includes('solid 2px')) &&
        focusSeq.every((x) => !/dossier-table-wrap/.test(x.cls)) && escFocus.id === 'btnRun' && escFocus.visible &&
        wbTabSeq.length > 0 && wbTabSeq.some((x) => /dossier-chart-scroll/.test(x.cls)) &&
        wbTabSeq.every((x) => (x.inside || x.id === 'btnWbClose' || x.id === 'btnWbToggle') && x.visible && x.focusVisible && x.outline.includes('solid 2px')) &&
        wbTabSeq.every((x) => !/dossier-table-wrap/.test(x.cls));
      const previewContrastOk = modalContrast.violationCount === 0 && modalContrast.nodes > 0 && wbContrast.violationCount === 0 && wbContrast.nodes > 0;

      const quickLayoutOk = quickMetrics.overflowDoc <= 0 && quickMetrics.overflowBody <= 0 && quickMetrics.modalOverflowX <= 0 && quickClip.items.length === 0 &&
        quickMetrics.links === 0 && quickMetrics.hrefs === 0 &&
        quickMetrics.charts.length === 2 && quickMetrics.charts.every((ch) => ch.focusable && ch.role === 'region' && /可横向滚动查看/.test(ch.aria) && ch.scrollable && ch.fits && Math.abs(ch.scale - 1) <= 0.02) &&
        quickMetrics.wraps.length === 4 && quickMetrics.wraps.every((w) => w.tabindex === '0' && w.role === 'region' && /横向滚动/.test(w.aria) && w.focusable && w.overflowX === 'auto' && w.fits) &&
        /字段均值等价数据表/.test(quickMetrics.wraps[0]?.aria || '') && /字段覆盖等价数据表/.test(quickMetrics.wraps[1]?.aria || '') &&
        /字段概览表/.test(quickMetrics.wraps[2]?.aria || '') && /描述统计表/.test(quickMetrics.wraps[3]?.aria || '') &&
        (c.w !== 320 || quickMetrics.wraps[3].scrollable) && quickMetrics.grid && quickMetrics.grid.fitsLocal && quickMetrics.grid.fitsModal &&
        quickMetrics.rows === 16 && quickMetrics.overviewRows === 33;
      const quickTypoOk = quickTypo.offenders.length === 0 && quickMetrics.heads.modalH2 >= quickMetrics.heads.resultH3 && quickMetrics.heads.resultH3 >= quickMetrics.heads.extrasH4 &&
        quickMetrics.heads.modalH2 === 16 && quickMetrics.heads.resultH3 === 13 && quickMetrics.heads.extrasH4 === 13;
      const quickFocusOk = quickFocusSeq.length > 0 && quickFocusSeq.some((x) => x.dl) &&
        quickFocusSeq.every((x) => x.inside && x.visible && x.focusVisible && x.outline.includes('solid 2px')) &&
        quickFocusSeq.some((x) => /stat-table-wrap/.test(x.cls)) && quickFocusSeq.some((x) => /dossier-chart-scroll/.test(x.cls)) &&
        tableArrow.focused === true && (tableArrow.scrollable ? (tableArrow.scrollLeft || 0) > 0 : true) &&
        (c.w !== 320 || (tableArrow.scrollable === true && (tableArrow.scrollLeft || 0) > 0)) &&
        quickMetrics.focusEl && /localResultTitle/.test(quickMetrics.focusEl.id) && quickMetrics.focusEl.outline.includes('solid');
      const quickContrastOk = quickContrast.violationCount === 0 && quickContrast.nodes > 0;
      const quickAbnormalOk = Object.values(abnormal).every((x) => x.ok);
      const quickToastAvoid = quickToast.shown && quickToast.role === 'status' && quickToast.live === 'polite' && quickToast.pointerEvents === 'none' &&
        quickToast.overlapModal === 0 && quickToast.overlapButtons === 0 && quickToast.overlapComposer === 0 && quickToast.arrowGap >= 8;

      const flags = {
        zeroErrors: consoleErrors.length === 0 && pageErrors.length === 0 && logErrors.length === 0,
        zeroExternal: external.length === 0 && nonLocal.length === 0,
        noStorage: storage.writes.length === 0 && storage.keys === 0 && storage.cookie === '' && storage.netCalls.length === 0,
        previewLayoutOk, previewTypoOk, previewFocusOk, previewContrastOk,
        minor1Toast: minor1Toast, minor2Heading: minor2Heading, minor3Wrap: minor3Wrap,
        workbenchLayoutOk: wbMetrics.missing === false && wbMetrics.rootFits && wbMetrics.panelOverflow <= 1 && wbClip.items.length === 0 && wbMetrics.overflowDoc <= 0 && wbMetrics.overflowBody <= 0,
        workbenchFocusOk: wbTabSeq.some((x) => /dossier-chart-scroll/.test(x.cls)) && wbTabSeq.every((x) => (x.inside || x.id === 'btnWbClose' || x.id === 'btnWbToggle') && x.visible && x.focusVisible && x.outline.includes('solid 2px') && !/dossier-table-wrap/.test(x.cls)),
        quickLayoutOk, quickTypoOk, quickFocusOk, quickContrastOk, quickAbnormalOk,
        quickToastAvoidance: quickToastAvoid
      };
      res.flags = flags;
      res.ok = Object.values(flags).every(Boolean);
      res.details = {
        modal: { metrics: modalMetrics, clip: modalClip.items, typo: modalTypo, contrast: { minRatio: modalContrast.minRatio, violationCount: modalContrast.violationCount, violations: modalContrast.violations }, exportToast, exportToastHidden, focusSeq, escFocus, wrapFocus },
        workbench: { metrics: wbMetrics, heading: wbHeading, clip: wbClip.items, typo: wbTypo, contrast: { minRatio: wbContrast.minRatio, violationCount: wbContrast.violationCount, violations: wbContrast.violations }, wbTabSeq: wbTabSeq.slice(0, 10), wbWrapFocus },
        quick: { metrics: quickMetrics, clip: quickClip.items, typo: quickTypo, contrast: { minRatio: quickContrast.minRatio, violationCount: quickContrast.violationCount, violations: quickContrast.violations }, focusSeq: quickFocusSeq, tableArrow, toast: quickToast, abnormal },
        errors, network: { total: requests.length, external, nonLocal }, storage
      };
      if (!res.ok) report.failedCases.push({ id: c.id, flags: Object.fromEntries(Object.entries(flags).filter(([, v]) => !v)) });
      report.cases.push(res);
      console.log((res.ok ? 'PASS ' : 'FAIL ') + c.id + ' ' + JSON.stringify({ failedFlags: Object.fromEntries(Object.entries(flags).filter(([, v]) => !v)), exportToastGap: exportToast.arrowGap, quickToast: { top: quickToast.top, gap: quickToast.arrowGap, overlapModal: quickToast.overlapModal, overlapHead: quickToast.overlapHead, overlapButtons: quickToast.overlapButtons }, contrast: { modal: modalContrast.minRatio, wb: wbContrast.minRatio, quick: quickContrast.minRatio }, clip: { modal: modalClip.items.length, wb: wbClip.items.length, quick: quickClip.items.length } }));
    } catch (err) {
      res.ok = false; res.error = String(err && err.stack ? err.stack : err);
      report.failedCases.push({ id: c.id, error: res.error });
      report.cases.push(res);
      console.log('ERROR ' + c.id + ' ' + res.error.split('\n')[0]);
    }
  }
  const quickToastOverlap = report.cases.filter((c) => c.details?.quick?.toast?.overlapModal > 0).map((c) => ({
    case: c.id, top: c.details.quick.toast.top, rect: c.details.quick.toast.rect, modalTop: c.details.quick.toast.modalTop,
    gap: c.details.quick.toast.arrowGap, overlapModal: +c.details.quick.toast.overlapModal.toFixed(1)
  }));
  report.t20aMinors = {
    minor1ExportToastAvoidance: report.cases.every((c) => c.flags?.minor1Toast === true),
    minor2WorkbenchHeadingHierarchy: report.cases.every((c) => c.flags?.minor2Heading === true),
    minor3SourceTableWrapNotFocusable: report.cases.every((c) => c.flags?.minor3Wrap === true)
  };
  report.findings = [];
  if (quickToastOverlap.length > 0) {
    report.findings.push({
      id: 'F-T20-01', severity: 'P2',
      title: '快速画像导出 Toast 与快速画像弹窗内容重叠（四视口复现）',
      files: ['src/ui/styles.css:757-762', 'src/ui/styles.css:868,905,1015', 'src/ui/styles.css:707', 'src/ui/template.html:115-116', 'src/ui/app.js:2731-2738'],
      reproduction: '打开快速画像 → 粘贴 CSV 并生成结果 → 点击「导出画像报告（Markdown）」→ 观察 #toast 与 #newModal .modal 矩形重叠',
      expected: 'Toast 与快速画像弹窗内容不重叠（参考导出弹窗 #exportModal:not([hidden]) ~ .toast 避让或预留净空）',
      actual: 'Toast 固定顶部（56/48/54/84px）覆盖快速画像弹窗顶部内容区，arrowGap 为负；指针事件 none 且 2.6s 自动消失，不遮挡按钮',
      cases: quickToastOverlap
    });
  }
  report.ok = report.failedCases.length === 0 && report.release?.ok === true;
  report.finishedAt = new Date().toISOString();
  mkdirSync(dirname(args.report), { recursive: true });
  writeFileSync(args.report, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, browser: report.browser, html: report.html, release: report.release, total: report.cases.length, failed: report.failedCases.length, failedCases: report.failedCases, report: args.report }, null, 2));
  cdp.close(); chrome.kill('SIGKILL'); await sleep(200);
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  process.exitCode = report.ok ? 0 : 1;
} catch (err) {
  console.error('FATAL', err && err.stack ? err.stack : String(err));
  report.error = String(err && err.stack ? err.stack : err);
  try { if (cdp) cdp.close(); } catch { /* ignore */ }
  try { if (chrome) chrome.kill('SIGKILL'); } catch { /* ignore */ }
  if (tmp) { try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ } }
  mkdirSync(dirname(args.report), { recursive: true });
  writeFileSync(args.report, JSON.stringify(report, null, 2));
  process.exitCode = 1;
}
