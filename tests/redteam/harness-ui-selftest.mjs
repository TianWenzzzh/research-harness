// T-31 Harness 暗色主题离线单文件自检（真实 Chrome/CDP，只读 release/study-agent-harness.html）。
// 检查：零外部请求/零页面错误、4 视口无横向溢出、文本对比度 ≥4.5:1、核心流程（欢迎→演示→三栏闸门→人工决定→导出弹窗）、
// 工作台证据矩阵、1024 两栏+决定整行、320 首动作 ≤1,200、320 首屏双入口可见。非真人测试、非读屏器人工走查。
// 用法：node tests/redteam/harness-ui-selftest.mjs [--report path]（支持 CHROME_BIN）
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const htmlPath = join(root, 'release/study-agent-harness.html');
let reportPath = join(root, 'private/harness-ui/report.json');
for (let i = 2; i < process.argv.length; i += 1) if (process.argv[i] === '--report') reportPath = resolve(process.argv[++i]);
if (!existsSync(htmlPath)) { console.error('缺少 release/study-agent-harness.html'); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  const cands = [process.env.CHROME_BIN, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  for (const p of cands) if (existsSync(p)) return p;
  throw new Error('未找到 Chrome/Chromium（可用 CHROME_BIN 指定）');
}

class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() { await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('CDP 连接失败'))); }); this.ws.addEventListener('message', (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.id) { const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); clearTimeout(p.t); if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`)); else p.resolve(m.result); return; } for (const fn of (this.handlers.get(m.method) || [])) { try { fn(m.params); } catch { /* ignore */ } } }); }
  send(method, params = {}, sessionId) { const id = this.id++; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId; return new Promise((resolve, reject) => { const t = setTimeout(() => { this.pending.delete(id); reject(new Error(method + ' 超时')); }, 30000); this.pending.set(id, { resolve, reject, t }); this.ws.send(JSON.stringify(msg)); }); }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

const CONTRAST_FN = `function contrastScanFn() {
  function parse(s) { const m = String(s || '').match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[,\\s/]+/).filter(Boolean).map(Number); if (p.length < 3 || p.some((n) => !isFinite(n))) return null; return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  function over(f, b) { const a = f.a + b.a * (1 - f.a); if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 }; return { r: (f.r * f.a + b.r * b.a * (1 - f.a)) / a, g: (f.g * f.a + b.g * b.a * (1 - f.a)) / a, b: (f.b * f.a + b.b * b.a * (1 - f.a)) / a, a }; }
  function lum(c) { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function ratio(a, b) { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
  function visible(el) { if (!el || el.nodeType !== 1) return false; if (el.closest('[hidden]') || el.closest('.sr-only')) return false; const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false; const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false; if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false; return true; }
  function effBg(el) { const layers = []; let n = el; while (n && n.nodeType === 1) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0) layers.push(c); if (c && c.a >= 1) break; n = n.parentElement; } let bg = parse(getComputedStyle(document.body).backgroundColor) || { r: 9, g: 13, b: 19, a: 1 }; for (let i = layers.length - 1; i >= 0; i -= 1) bg = over(layers[i], bg); return bg; }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let nodes = 0, min = Infinity, minText = ''; const bad = []; let cur;
  while ((cur = walker.nextNode())) { const t = String(cur.nodeValue || '').replace(/\\s+/g, ' ').trim(); if (!t) continue; const el = cur.parentElement; if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue; if (!visible(el)) continue; const st = getComputedStyle(el); const fg = parse(st.color); if (!fg) continue; const bg = effBg(el); const r = ratio(over(fg, bg), bg); nodes += 1; if (r < min) { min = r; minText = t.slice(0, 50); } const size = parseFloat(st.fontSize) || 13, weight = parseInt(st.fontWeight, 10) || 400; const large = size >= 24 || (size >= 18.66 && weight >= 700); const th = large ? 3 : 4.5; if (r + 1e-6 < th) bad.push({ text: t.slice(0, 60), ratio: +r.toFixed(2), threshold: th, color: st.color, size, weight }); }
  return { nodes, minRatio: +(Number.isFinite(min) ? min : 0).toFixed(2), minText, violations: bad.slice(0, 8), violationCount: bad.length };
}`;

const TOUCH_FN = `function touchScanFn() {
  const bad = [];
  const els = document.querySelectorAll('a[href], button, summary, [role="button"], [role="tab"], input, select, textarea');
  for (const el of els) {
    if (el.disabled || el.type === 'hidden') continue;
    if (el.closest('[inert]') || el.closest('[hidden]')) continue;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || st.visibility === 'collapse') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) continue;
    const w = Math.round(r.width * 10) / 10, h = Math.round(r.height * 10) / 10;
    if (w < 40 || h < 40) bad.push({ tag: el.tagName.toLowerCase(), id: el.id || null, cls: typeof el.className === 'string' ? el.className.slice(0, 40) : '', text: String(el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24), w, h });
  }
  return { count: bad.length, bad: bad.slice(0, 12) };
}`;


const VISUAL_FN = `function visualScanFn() {
  const vis = (el) => { if (!el || el.nodeType !== 1) return false; if (el.closest('[hidden]') || el.closest('.sr-only') || el.closest('[inert]')) return false; const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false; const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false; if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false; return true; };
  const els = Array.from(document.querySelectorAll('body *')).filter(vis);
  const emojiRe = new RegExp('[\\\\u{1F000}-\\\\u{1FAFF}\\\\u{2600}-\\\\u{27BF}]', 'u');
  let gradientCount = 0, shadowCount = 0, radiusOver = 0;
  const emoji = [], small = [], btnHeights = [], prim = [];
  for (const el of els) {
    const st = getComputedStyle(el);
    if (st.backgroundImage && st.backgroundImage !== 'none') gradientCount += 1;
    if (st.boxShadow && st.boxShadow !== 'none') shadowCount += 1;
    const rb = parseFloat(st.borderTopLeftRadius) || 0;
    if (rb > 10.01) radiusOver += 1;
    const txt = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue || '').join('').trim();
    if (txt && emojiRe.test(txt)) emoji.push(txt.slice(0, 24));
    if (txt && parseFloat(st.fontSize) < 12) small.push({ txt: txt.slice(0, 20), fs: st.fontSize, cls: String(el.className || '').slice(0, 30) });
    if (el.matches('button,a[href]') && (el.classList.contains('btn') && !el.classList.contains('link-btn') && !el.classList.contains('new-btn') || el.classList.contains('harness-cmd-btn') || el.classList.contains('wb-toggle') || el.classList.contains('icon-btn'))) {
      const r = el.getBoundingClientRect(); btnHeights.push({ id: el.id || '', cls: String(el.className).slice(0, 30), h: Math.round(r.height) });
    }
    if (el.matches('.btn.primary') && vis(el)) prim.push({ id: el.id || '', bg: st.backgroundColor, color: st.color, h: Math.round(el.getBoundingClientRect().height), bgi: st.backgroundImage, sh: st.boxShadow });
  }
  const bs = getComputedStyle(document.body);
  const lh = parseFloat(bs.lineHeight); const fs = parseFloat(bs.fontSize);
  const welcome = document.getElementById('welcomeCard');
  const wTitle = document.getElementById('welcomeTitle');
  const wr = welcome ? welcome.getBoundingClientRect() : null;
  const wst = welcome ? getComputedStyle(welcome) : null;
  const welcomePrimaries = welcome ? Array.from(welcome.querySelectorAll('button')).filter((b) => vis(b) && getComputedStyle(b).backgroundColor === 'rgb(24, 24, 27)').length : 0;
  const heavy = els.filter((el) => { const st = getComputedStyle(el); const txt = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue || '').join('').trim(); return txt && Number(st.fontWeight) >= 700; }).map((el) => ({ txt: Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue || '').join('').trim().slice(0, 20), fw: getComputedStyle(el).fontWeight, cls: String(el.className || '').slice(0, 24) }));
  const topbar = document.querySelector('.topbar');
  const entries = document.querySelector('.welcome-entries');
  const entryCols = entries ? getComputedStyle(entries).gridTemplateColumns.split(' ').filter(Boolean).length : 0;
  const demoLabel = document.querySelector('#btnLoadDemo .we-label');
  return { heavy, topbarH: topbar ? Math.round(topbar.getBoundingClientRect().height) : 0, entryCols, demoLabelClip: demoLabel ? demoLabel.scrollWidth > demoLabel.clientWidth + 1 : false, body: { fs, lhRatio: fs ? +(lh / fs).toFixed(2) : 0, ff: bs.fontFamily.slice(0, 90), fvn: bs.fontVariantNumeric }, title: wTitle ? { fs: getComputedStyle(wTitle).fontSize, fw: getComputedStyle(wTitle).fontWeight } : null, welcome: welcome ? { h: Math.round(wr.height), pad: wst.padding, radius: wst.borderTopLeftRadius, shadow: wst.boxShadow, primaryCount: welcomePrimaries } : null, gradientCount, shadowCount, radiusOver, emoji, small, smallCount: small.length, btnHeights, prim, overflow: document.documentElement.scrollWidth - innerWidth };
}`;

const checks = [];
const details = {};
function check(id, ok, detail) { checks.push({ id, ok: Boolean(ok), detail: detail === undefined ? null : detail }); }

async function runViewport(cdp, base, viewport, opts = {}) {
  const { id, w, h } = viewport;
  const errors = []; const external = []; const requests = [];
  const onConsole = (p) => { if (p.type === 'error') errors.push('console:' + String(p.args?.map((a) => a.value ?? a.description ?? '').join(' ') || '').slice(0, 200)); };
  const onException = (p) => errors.push('exception:' + String(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '').slice(0, 200));
  const onReq = (p) => { const u = String(p.request?.url || ''); requests.push(u); if (!u.startsWith('file:') && !u.startsWith('data:')) external.push(u); };
  cdp.on('Runtime.consoleAPICalled', onConsole); cdp.on('Runtime.exceptionThrown', onException); cdp.on('Network.requestWillBeSent', onReq);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: pathToFileURL(htmlPath).href });
  for (let i = 0; i < 80; i += 1) {
    const r = await cdp.send('Runtime.evaluate', { expression: "Boolean(document.readyState === 'complete' && document.getElementById('welcomeCard'))", returnByValue: true });
    if (r.result?.value) break;
    await sleep(80);
  }
  await sleep(350);
  const evalVal = async (expression) => { const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed'); return r.result?.value; };
  const metrics = await evalVal(`(() => ({
    title: document.title,
    overflowDoc: document.documentElement.scrollWidth - innerWidth,
    overflowBody: document.body.scrollWidth - innerWidth,
    welcomeVisible: (() => { const el = document.getElementById('welcomeCard'); if (!el) return false; const r = el.getBoundingClientRect(); const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0; })(),
    entries: Array.from(document.querySelectorAll('.welcome-entry-btn')).map((el) => { const r = el.getBoundingClientRect(); const st = getComputedStyle(el); return { text: el.textContent.trim().slice(0, 40), visible: st.display !== 'none' && r.width > 0 && r.height > 0, bottom: Math.round(r.bottom), height: Math.round(r.height) }; }),
    stageNow: (() => { const el = document.getElementById('stageNow'); return el ? el.textContent.trim() : ''; })(),
    stageNowClipped: (() => { const el = document.getElementById('stageNow'); return el ? el.scrollWidth > el.clientWidth + 1 : true; })(),
    stageRail: (() => { const ps = document.querySelector('.progress-scroll'); const stages = Array.from(document.querySelectorAll('#stages .stage')); const dots = stages.map((s) => s.querySelector('.stage-dot')).filter(Boolean); const names = stages.map((s) => s.querySelector('.stage-name')).filter(Boolean); const vis = (el) => { if (!el) return false; const st = getComputedStyle(el); const r = el.getBoundingClientRect(); return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0; }; return { count: stages.length, scrollW: ps ? ps.scrollWidth : 0, clientW: ps ? ps.clientWidth : 0, namesVisible: names.filter(vis).length, dotsMinW: dots.length ? Math.round(Math.min(...dots.map((d) => d.getBoundingClientRect().width))) : 0 }; })(),
    welcomeEyebrow: Boolean(document.querySelector('#welcomeCard .welcome-eyebrow')),
    contrast: (${CONTRAST_FN})(),
    touch: window.innerWidth <= 1024 ? (${TOUCH_FN})() : null,
    visual: (${VISUAL_FN})(),
    oldName: document.documentElement.outerHTML.includes('研枢'),
    lazy: { ready: window.__harnessLazyReady === true, loads: window.__harnessLazyLoads, paletteCount: document.querySelectorAll('#harnessPalette').length, helpCount: document.querySelectorAll('#harnessHelp').length, blockRetained: Boolean(document.querySelector('script[data-lazy-block="offline-app"]')), storage: [localStorage.length, sessionStorage.length] },
    cls: typeof window.__t101Cls === 'number' ? +window.__t101Cls.toFixed(5) : null,
    externalRequests: 0
  }))()`);
  metrics.externalRequests = external.length; metrics.requestCount = requests.length;
  metrics.chrome = await evalVal(`(() => { const r = (sel) => { const el = document.querySelector(sel); if (!el) return 0; return Math.round(el.getBoundingClientRect().height); }; const ta = document.getElementById('questionInput'); const cl = document.querySelector('.control-left'); return { topbar: r('.topbar'), progress: r('.progress-wrap'), stream: r('#stream'), composer: r('.composer'), gateRail: r('#gateRail'), taH: ta ? Math.round(ta.getBoundingClientRect().height) : 0, inlineControls: Boolean(ta && cl && Math.abs(ta.getBoundingClientRect().top - cl.getBoundingClientRect().top) < 12) }; })()`);
  metrics.paletteAlign = await evalVal(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const btn = document.getElementById('btnHarnessCmd');
    if (!btn) return { has: false };
    btn.click(); await sleep(120);
    const p = document.getElementById('harnessPalette');
    const dlg = p ? p.querySelector('.hp-dialog') : null;
    const close = document.getElementById('hpClose');
    const desc = p ? p.querySelector('.hp-desc') : null;
    const out = { has: Boolean(p && !p.hidden && dlg && close), descShown: desc ? getComputedStyle(desc).display !== 'none' : false };
    if (out.has) {
      const db = dlg.getBoundingClientRect(); const cb = close.getBoundingClientRect();
      out.rightGap = Math.round(db.right - cb.right);
      out.closeInRightHalf = cb.left >= db.left + db.width * 0.5;
    }
    const input = document.getElementById('hpInput');
    if (input) input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await sleep(80);
    return out;
  })()`);
  if (opts.wbAtIdle) {
    await evalVal("document.getElementById('btnWbToggle').click(); true"); await sleep(340);
    metrics.idleWb = await evalVal(`(() => { const e = document.querySelector('.welcome-entries'); const btns = Array.from(document.querySelectorAll('.welcome-entry-btn')).map((b) => Math.round(b.getBoundingClientRect().height)); return { cols: e ? getComputedStyle(e).gridTemplateColumns.split(' ').filter(Boolean).length : 0, btnHeights: btns, maxBtnH: btns.length ? Math.max(...btns) : 0, overflowDoc: document.documentElement.scrollWidth - innerWidth }; })()`);
    await evalVal("document.getElementById('btnWbToggle').click(); true"); await sleep(320);
  }
  if (opts.fullFlow) {
    metrics.palette = await evalVal(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const btn = document.getElementById('btnHarnessCmd');
      btn.click(); await sleep(90);
      const p = document.getElementById('harnessPalette'); const input = document.getElementById('hpInput');
      const opened = Boolean(p && !p.hidden && document.activeElement === input && document.getElementById('app').hasAttribute('inert'));
      const optionsBefore = document.querySelectorAll('#hpList .hp-item').length;
      const groupsBefore = document.querySelectorAll('#hpList .hp-group').length;
      const listEl = document.getElementById('hpList');
      const listFits = listEl.scrollHeight <= listEl.clientHeight + 2;
      const listScrollable = getComputedStyle(listEl).overflowY === 'auto' && listEl.clientHeight > 0 && listEl.scrollHeight > 0;
      input.value = '聚焦'; input.dispatchEvent(new Event('input', { bubbles: true })); await sleep(70);
      const filtered = document.querySelectorAll('#hpList .hp-item');
      const groupsFiltered = document.querySelectorAll('#hpList .hp-group').length;
      const hitsFiltered = document.querySelectorAll('#hpList .hp-hit').length;
      const label = filtered[0] ? filtered[0].querySelector('.hp-item-label').textContent : '';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(90);
      const afterRun = Boolean(p.hidden && btn.getAttribute('aria-expanded') === 'false' && document.activeElement && document.activeElement.id === 'questionInput' && !document.getElementById('app').hasAttribute('inert'));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); await sleep(90);
      const reopened = !p.hidden;
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(70);
      const closedByEsc = p.hidden;
      return { opened, optionsBefore, groupsBefore, listFits, listScrollable, groupsFiltered, hitsFiltered, filteredCount: filtered.length, label, afterRun, reopened, closedByEsc };
    })()`);
  }
  if (opts.fullFlow || opts.quick) {
    metrics.quick = await evalVal(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      document.getElementById('btnQuickProfile').click(); await sleep(220);
      const formFoot = (() => { const m = document.querySelector('#newModal .modal'); const f = m ? m.querySelector('.modal-foot') : null; const s = document.getElementById('newSubmit'); if (!m || !f || !s) return null; const mr = m.getBoundingClientRect(); const fr = f.getBoundingClientRect(); const sr = s.getBoundingClientRect(); return { sticky: getComputedStyle(f).position, inView: fr.top >= mr.top - 1 && fr.top <= mr.bottom && fr.bottom <= mr.bottom + 20 && sr.top >= mr.top - 1 && sr.bottom <= mr.bottom + 1 && sr.width > 0, modalCh: m.clientHeight, modalSh: m.scrollHeight }; })();
      const csv = 'student,studytime,score\\nA,2,65\\nB,4,78\\nC,6,88\\nD,3,70\\nE,5,82';
      const t = document.getElementById('newCsv'); t.value = csv; t.dispatchEvent(new Event('input', { bubbles: true }));
      const q = document.getElementById('newQuestion'); q.value = '学习时间与成绩分布'; q.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('newSubmit').click();
      for (let i = 0; i < 60; i += 1) { if (document.getElementById('localResult')) break; await sleep(100); }
      await sleep(320);
      const res = document.getElementById('localResult');
      const modal = document.querySelector('#newModal .modal');
      const svgTexts = Array.from(document.querySelectorAll('#newModal .dossier-chart svg text'));
      const darkText = svgTexts.filter((el) => { const f = getComputedStyle(el).fill; const m = /rgb\\((\\d+), (\\d+), (\\d+)\\)/.exec(f); if (!m) return false; return (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) < 120; }).length;
      const charts = document.querySelectorAll('#newModal .dossier-chart').length;
      const scrollers = Array.from(document.querySelectorAll('#newModal .dossier-chart-scroll'));
      const chartOverflow = scrollers.filter((el) => el.scrollWidth > el.clientWidth + 1).length;
      const chartMarginLeft = (() => { const c = document.querySelector('#newModal .dossier-chart'); return c ? getComputedStyle(c).marginLeft : null; })();
      const modalWidth = modal ? Math.round(modal.getBoundingClientRect().width) : 0;
      const headEl = modal ? modal.querySelector('.modal-head') : null;
      const closeEl = modal ? modal.querySelector('.modal-close') : null;
      const mr = modal ? modal.getBoundingClientRect() : null;
      const cr = closeEl ? closeEl.getBoundingClientRect() : null;
      const headSticky = headEl ? getComputedStyle(headEl).position : null;
      const headPinned = Boolean(headEl && mr && headEl.getBoundingClientRect().top >= mr.top - 1 && headEl.getBoundingClientRect().top <= mr.top + 24);
      const closeVisible = Boolean(cr && mr && cr.width > 0 && cr.height > 0 && cr.top >= mr.top - 1 && cr.bottom <= mr.bottom + 1);
      const scrollTop = modal ? Math.round(modal.scrollTop) : 0;
      const footEl = modal ? modal.querySelector('.modal-foot') : null;
      const submitEl = document.getElementById('newSubmit');
      const fr = footEl ? footEl.getBoundingClientRect() : null;
      const sbr = submitEl ? submitEl.getBoundingClientRect() : null;
      const footSticky = footEl ? getComputedStyle(footEl).position : null;
      const footInView = Boolean(fr && mr && sbr && fr.top >= mr.top - 1 && fr.top <= mr.bottom && fr.bottom <= mr.bottom + 20 && sbr.top >= mr.top - 1 && sbr.bottom <= mr.bottom + 1 && sbr.width > 0);
      const modalCh = modal ? modal.clientHeight : 0; const modalSh = modal ? modal.scrollHeight : 0;
      const contrast = (${CONTRAST_FN})();
      const closeBtn = document.querySelector('#newModal .modal-close'); if (closeBtn) closeBtn.click();
      await sleep(260);
      return { hasResult: Boolean(res), charts, chartScrollers: scrollers.length, chartOverflow, chartMarginLeft, svgTextCount: svgTexts.length, darkText, modalWidth, headSticky, headPinned, closeVisible, scrollTop, footSticky, footInView, modalCh, modalSh, formFoot, contrast, closed: document.getElementById('newModal').hidden };
    })()`);
  }
  if (opts.fullFlow) {
    metrics.paused = await evalVal(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const t = document.getElementById('questionInput');
      t.value = '在葡萄牙两所中学的数学课程学生数据中，哪些因素与最终数学成绩（G3）存在关联？';
      t.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('btnStep').click(); await sleep(240);
      const now = (document.getElementById('stageNow') || {}).textContent || '';
      const phase = document.getElementById('statusChip').textContent.trim();
      const toast = document.getElementById('toast'); const tr = toast ? toast.getBoundingClientRect() : null; const cr = document.getElementById('composer').getBoundingClientRect();
      const toastAbove = tr && tr.height > 0 ? Math.round(cr.top - tr.bottom) : null;
      const toastVisible = Boolean(toast && toast.classList.contains('show'));
      const reset = document.getElementById('btnReset'); if (reset && !reset.disabled) reset.click();
      await sleep(300);
      return { now: now.trim(), phase, toastAbove, toastVisible, afterReset: document.getElementById('statusChip').textContent.trim() };
    })()`);
  }
  if (opts.flow) {
    await evalVal("document.getElementById('btnLoadDemo').click(); true");
    let gate = false;
    for (let i = 0; i < 200; i += 1) { const ok = await evalVal("document.getElementById('statusChip').textContent.includes('等待人工')"); if (ok) { gate = true; break; } await sleep(100); }
    await sleep(350);
    const gateInfo = await evalVal(`(() => {
      const board = document.querySelector('.gate-board'); const cols = Array.from(document.querySelectorAll('.gate-col')).map((el) => { const r = el.getBoundingClientRect(); return { cls: el.className, w: Math.round(r.width), top: Math.round(r.top) }; });
      const boardSt = board ? getComputedStyle(board) : null;
      const firstAction = document.querySelector('#gateCard [data-gate-action="accept"]');
      const gateCard = document.getElementById('gateCard');
      const d = firstAction && gateCard ? Math.round(firstAction.getBoundingClientRect().top - gateCard.getBoundingClientRect().top) : null;
      const summaries = Array.from(document.querySelectorAll('.gate-claim-summary')).filter((el) => getComputedStyle(el).display !== 'none').length;
      const stageNowEl = document.getElementById('stageNow');
      const gateBar = (() => {
        const bar = document.querySelector('#alertSlot .gate-fixed-bar');
        if (!bar) return null;
        const st = getComputedStyle(bar);
        const br = bar.getBoundingClientRect();
        const sum = document.getElementById('blockerSummary');
        const sr = document.getElementById('stream').getBoundingClientRect();
        let summaryVisible = false;
        if (sum) { const r = sum.getBoundingClientRect(); summaryVisible = r.width > 0 && r.height > 0 && r.bottom > sr.top && r.top < sr.bottom; }
        return { exists: true, away: bar.classList.contains('gfb-away'), barVisible: st.visibility !== 'hidden' && Number(st.opacity) > 0.05 && br.width > 0, summaryExists: Boolean(sum), summaryVisible };
      })();
      const sumEl = document.getElementById('blockerSummary');
      const bdEl = document.getElementById('gateBoard');
      const sumW = sumEl ? Math.round(sumEl.getBoundingClientRect().width) : 0;
      const bdW = bdEl ? Math.round(bdEl.getBoundingClientRect().width) : 0;
      const sevEls = Array.from(document.querySelectorAll('#gateCard .finding[data-status="open"] .finding-head > .tag:not(.f-status)'));
      const dupOpen = { count: sevEls.length, visible: sevEls.filter((el) => getComputedStyle(el).display !== 'none').length, textKept: sevEls.length > 0 && sevEls.every((el) => el.textContent.trim().length > 0) };
      return { gateBoardVisible: !!board && getComputedStyle(board).display !== 'none', cols, gridCols: boardSt ? boardSt.gridTemplateColumns.split(' ').filter(Boolean).length : 0, firstActionDistance: d, visibleSummaries: summaries, stageNow: stageNowEl ? stageNowEl.textContent.trim() : '', gateBar, summaryW: sumW, boardW: bdW, sumSH: sumEl ? sumEl.scrollHeight : 0, sumCH: sumEl ? sumEl.clientHeight : 0, dupOpen, contrast: (${CONTRAST_FN})() };
    })()`);
    metrics.gate = gateInfo;
    metrics.gateChrome = await evalVal(`(() => { const r = (sel) => { const el = document.querySelector(sel); if (!el) return 0; return Math.round(el.getBoundingClientRect().height); }; const sum = document.getElementById('blockerSummary'); const ta = document.getElementById('questionInput'); const cl = document.querySelector('.control-left'); return { stream: r('#stream'), composer: r('.composer'), alert: r('#alertSlot'), sumPos: sum ? getComputedStyle(sum).position : null, taH: ta ? Math.round(ta.getBoundingClientRect().height) : 0, inlineControls: Boolean(ta && cl && Math.abs(ta.getBoundingClientRect().top - cl.getBoundingClientRect().top) < 12) }; })()`);
    if (w <= 1024) metrics.touchGate = await evalVal(`(${TOUCH_FN})()`);
    if (opts.wbAtGate) {
      await evalVal("document.getElementById('btnWbToggle').click(); true"); await sleep(360);
      metrics.gateWbFc = await evalVal(`(() => { const els = Array.from(document.querySelectorAll('#wbPanel .finding-card[data-status="open"] .fc-top > .tag:not(.f-status)')); return { count: els.length, visible: els.filter((el) => getComputedStyle(el).display !== 'none').length, textKept: els.length > 0 && els.every((el) => el.textContent.trim().length > 0) }; })()`);
      await evalVal("(document.querySelector('[data-wb-tab=\"evidence\"]')||{click(){}}).click(); true"); await sleep(320);
      metrics.gateWb = await evalVal(`(() => { const tb = document.querySelector('.topbar'); const tr = document.querySelector('.topbar .title-wrap'); const env = document.querySelector('.topbar .harness-env'); const sum = document.getElementById('blockerSummary'); const w = document.getElementById('workbench'); const snt = document.querySelector('#stageNow .sn-text'); const bd = document.getElementById('gateBoard'); const bst = bd ? getComputedStyle(bd) : null; const gcols = Array.from(document.querySelectorAll('.gate-col')).map((el) => Math.round(el.getBoundingClientRect().width)); const names = Array.from(document.querySelectorAll('#stages .stage-name')).filter((el) => { const st = getComputedStyle(el); const r = el.getBoundingClientRect(); return st.display !== 'none' && r.width > 0; }).length; return { topbarCw: tb.clientWidth, topbarSw: tb.scrollWidth, titleW: tr ? Math.round(tr.getBoundingClientRect().width) : 0, envVisible: env ? getComputedStyle(env).display !== 'none' : null, sumSH: sum ? sum.scrollHeight : 0, sumCH: sum ? sum.clientHeight : 0, snTextClip: snt ? snt.scrollWidth > snt.clientWidth + 1 : null, namesVisible: names, wbVisible: w ? getComputedStyle(w).display !== 'none' : false, boardW: bd ? Math.round(bd.getBoundingClientRect().width) : 0, boardCols: bst ? bst.gridTemplateColumns.split(' ').filter(Boolean).length : 0, colW: gcols, overflowDoc: document.documentElement.scrollWidth - innerWidth }; })()`);
      await evalVal("(() => { const r = document.getElementById('wbResizer'); r.focus(); r.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true })); return true; })()"); await sleep(380);
      metrics.gateWbMax = await evalVal(`(() => { const c = document.getElementById('center'); const w = document.getElementById('workbench'); const tb = document.querySelector('.topbar'); const tr = document.querySelector('.topbar .title-wrap'); const env = document.querySelector('.topbar .harness-env'); const sum = document.getElementById('blockerSummary'); const bd = document.getElementById('gateBoard'); const bst = bd ? getComputedStyle(bd) : null; const gcols = Array.from(document.querySelectorAll('.gate-col')).map((el) => Math.round(el.getBoundingClientRect().width)); const names = Array.from(document.querySelectorAll('#stages .stage-name')).filter((el) => { const st = getComputedStyle(el); const r = el.getBoundingClientRect(); return st.display !== 'none' && r.width > 0; }).length; return { wbVar: getComputedStyle(document.getElementById('app')).getPropertyValue('--wb-width').trim(), centerW: Math.round(c.getBoundingClientRect().width), wbW: Math.round(w.getBoundingClientRect().width), topbarCw: tb.clientWidth, topbarSw: tb.scrollWidth, titleW: tr ? Math.round(tr.getBoundingClientRect().width) : 0, envVisible: env ? getComputedStyle(env).display !== 'none' : null, sumSH: sum ? sum.scrollHeight : 0, sumCH: sum ? sum.clientHeight : 0, namesVisible: names, boardW: bd ? Math.round(bd.getBoundingClientRect().width) : 0, boardCols: bst ? bst.gridTemplateColumns.split(' ').filter(Boolean).length : 0, colW: gcols, overflowDoc: document.documentElement.scrollWidth - innerWidth }; })()`);
      await evalVal("document.getElementById('btnWbToggle').click(); true"); await sleep(320);
    }
    if (opts.fullFlow) {
      metrics.gateCmd = await evalVal(`(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); document.getElementById('btnHarnessCmd').click(); await sleep(110); const labels = Array.from(document.querySelectorAll('#hpList .hp-item-label')).map((e) => e.textContent); const hasGate = labels.some((l) => l.includes('处理人工闸门')); const input = document.getElementById('hpInput'); input.value = '闸门'; input.dispatchEvent(new Event('input', { bubbles: true })); await sleep(90); const filtered = Array.from(document.querySelectorAll('#hpList .hp-item-label')).map((e) => e.textContent); const hitsGate = document.querySelectorAll('#hpList .hp-hit').length; const hintHit = Array.from(document.querySelectorAll('#hpList .hp-item-hint .hp-hit')).map((e) => e.textContent); input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(90); return { hasGate, count: labels.length, filtered, hitsGate, hintHit, closed: document.getElementById('harnessPalette').hidden }; })()`);
    }
    // workbench evidence tab + export modal at 1440
    if (opts.fullFlow) {
      await evalVal("document.getElementById('btnWbToggle').click(); true"); await sleep(300);
      await evalVal("(document.querySelector('[data-wb-tab=\"artifacts\"]')||{click(){}}).click(); true"); await sleep(280);
      metrics.artIcons = await evalVal(`(() => { const icons = Array.from(document.querySelectorAll('.artifact-row .art-ico')); const items = icons.map((el) => { const r = el.getBoundingClientRect(); const range = document.createRange(); range.selectNodeContents(el); const lines = range.getClientRects().length; return { text: el.textContent, w: Math.round(r.width), h: Math.round(r.height), lines, overflow: el.scrollWidth > el.clientWidth + 1 }; }); return { count: items.length, items, bad: items.filter((i) => i.lines !== 1 || i.h > 26 || i.overflow).length }; })()`);
      await evalVal("(document.querySelector('[data-wb-tab=\"evidence\"]')||{click(){}}).click(); true"); await sleep(350);
      const wb = await evalVal(`(() => { const m = document.getElementById('evMatrix'); const wbPanel = document.getElementById('wbPanel'); return { hasMatrix: !!m, rows: m ? m.querySelectorAll('tbody tr').length : 0, cols: m ? m.querySelectorAll('thead th').length : 0, wbOpen: getComputedStyle(document.getElementById('workbench')).display !== 'none' }; })()`);
      metrics.workbench = wb;
      metrics.jumpClaim = await evalVal(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const panel = document.getElementById('wbPanel');
        const btn = document.querySelector('#gateCard [data-jump-claim]');
        if (!btn || !panel) return { has: false };
        const id = btn.getAttribute('data-jump-claim');
        panel.scrollTop = 0;
        btn.click();
        await sleep(420);
        const sel = document.querySelector('#wbPanel [data-claim][aria-pressed="true"]');
        const pr = panel.getBoundingClientRect();
        const sr = sel ? sel.getBoundingClientRect() : null;
        const inView = Boolean(sel && sr && pr.height > 0 && sr.top >= pr.top - 1 && sr.bottom <= pr.bottom + 1);
        const st1 = Math.round(panel.scrollTop);
        const sameId = Boolean(sel && sel.getAttribute('data-claim') === id);
        let kept = false;
        if (sel) {
          sel.click();
          await sleep(360);
          const sel2 = document.querySelector('#wbPanel [data-claim][aria-pressed="true"]');
          const sr2 = sel2 ? sel2.getBoundingClientRect() : null;
          kept = Boolean(sel2 && sel2.getAttribute('data-claim') === id && panel.scrollTop > 0 && sr2 && sr2.top >= pr.top - 1 && sr2.bottom <= pr.bottom + 1);
        }
        return { has: true, id, sameId, inView, scrollTop: st1, kept };
      })()`);
      metrics.wbFindingDedupe = await evalVal(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const panel = document.getElementById('wbPanel');
        if (!panel) return { has: false };
        const sel = panel.querySelector('[data-claim="clm-011"]');
        if (sel) { sel.click(); await sleep(460); }
        panel.scrollTop = panel.scrollHeight; await sleep(240);
        const items = Array.from(panel.querySelectorAll('.fd-item'));
        const open = items.filter((it) => it.getAttribute('data-status') === 'open');
        const sevHidden = open.length > 0 && open.every((it) => { const t = it.querySelector('.fd-top > .tag:not(.f-status)'); return t && getComputedStyle(t).display === 'none' && t.textContent.trim().length > 0; });
        const statusShown = open.length > 0 && open.every((it) => { const s = it.querySelector('.fd-top > .f-status'); return s && getComputedStyle(s).display !== 'none' && /^待处理/.test(s.textContent.trim()); });
        return { has: items.length > 0, total: items.length, open: open.length, sevHidden, statusShown };
      })()`);
      metrics.streamReviewDedupe = await evalVal(`(() => {
        const rows = Array.from(document.querySelectorAll('#reviewCard .review-row'));
        const open = rows.filter((r) => r.getAttribute('data-status') === 'open');
        const advisory = open.filter((r) => !r.classList.contains('blocker'));
        const sevHidden = advisory.length > 0 && advisory.every((r) => { const t = r.querySelector('.rr-top > .tag:not(.f-status)'); return t && getComputedStyle(t).display === 'none' && t.textContent.trim().length > 0; });
        const statusShown = advisory.length > 0 && advisory.every((r) => { const s = r.querySelector('.rr-top > .f-status'); return s && getComputedStyle(s).display !== 'none' && /^待处理/.test(s.textContent.trim()); });
        return { has: rows.length > 0, total: rows.length, open: open.length, advisory: advisory.length, sevHidden, statusShown };
      })()`);
      metrics.copyPolish = await evalVal(`(() => {
        const sel = '.rr-sub, .fd-msg, .fc-msg, .f-msg, .mini-note, .ef-limits, .stat-table td';
        let text = '';
        [document.getElementById('streamInner'), document.getElementById('wbPanel')].forEach((root) => {
          if (!root) return;
          root.querySelectorAll(sel).forEach((el) => {
            if (el.closest('details, .sr-only, .tech-details, .trace-detail, .claim-text')) return;
            text += ' ' + el.textContent;
          });
        });
        const rawRe = /\\b(weak|needs_evidence|unsupported|contradicted|not_checked)\\b|open blocker|major\\/minor|pairwise_complete/;
        return { rawLeak: rawRe.test(text), zhWeak: text.includes('主张核验状态为「证据较弱」'), zhNeeds: text.includes('主张标为「需补证据」'), zhNote: text.includes('只有待处理的阻断项会阻断定稿，建议级发现保持待处理并如实披露。'), zhLimits: text.includes('仅用于演示类别门控与「证据较弱 / 需补证据」状态。'), zhPairwise: text.includes('成对完整（缺失 0 条；不填补）') };
      })()`);
      // accept all blockers
      for (let guard = 0; guard < 8; guard += 1) {
        const open = await evalVal("Array.from(document.querySelectorAll('#gateCard .finding[data-severity=\"blocker\"][data-status=\"open\"]')).map((f) => f.getAttribute('data-finding'))");
        if (!open.length) break;
        const fid = open[0];
        const hasBody = await evalVal(`Boolean(document.querySelector('.finding[data-finding="${fid}"] .finding-body'))`);
        if (!hasBody) { await evalVal(`(document.querySelector('.finding[data-finding="${fid}"] .finding-head')||{click(){}}).click(); true`); await sleep(150); }
        await evalVal(`(document.querySelector('[data-gate-action="accept"][data-finding="${fid}"]')||{click(){}}).click(); true`); await sleep(250);
      }
      let ready = false;
      for (let i = 0; i < 120; i += 1) { const ok = await evalVal("document.getElementById('statusChip').textContent.includes('可定稿')"); if (ok) { ready = true; break; } await sleep(100); }
      metrics.finishStyle = await evalVal(`(() => { const fb = document.querySelector('#finalizeCard [data-export="finalize"]'); const ab = document.querySelector('#alertSlot .alert.success .btn'); const fc = document.querySelector('#finalizeCard .final-card'); return { finalBtnGradient: fb ? getComputedStyle(fb).backgroundImage.includes('gradient') : false, alertBtnGhost: ab ? !getComputedStyle(ab).backgroundImage.includes('gradient') : false, cardAccent: Boolean(fc) }; })()`);
      await evalVal("(document.querySelector('[data-export=\"finalize\"]')||{click(){}}).click(); true"); await sleep(500);
      const exp = await evalVal(`(() => { const m = document.getElementById('exportModal'); const btn = document.getElementById('btnTogglePreview'); const r = btn ? btn.getBoundingClientRect() : null; const er = Array.from(document.querySelectorAll('#exportModal .er-list li')).map((li) => li.textContent.trim()); const man = document.querySelector('#exportModal .manifest'); const modalEl = m ? m.querySelector('.modal') : null; const escr = Array.from(document.querySelectorAll('#exportModal .dossier-chart-scroll')); return { modalOpen: m && !m.hidden, hasPreviewToggle: !!btn, previewTop: r ? Math.round(r.top) : null, files: document.querySelectorAll('#exportModal .manifest li').length, erCount: er.length, erDirty: er.filter((t) => /·$/.test(t)).length, manifestCols: man ? getComputedStyle(man).gridTemplateColumns.split(' ').filter(Boolean).length : 0, modalWidth: modalEl ? Math.round(modalEl.getBoundingClientRect().width) : 0, chartScrollers: escr.length, chartOverflow: escr.filter((el) => el.scrollWidth > el.clientWidth + 1).length, stageNowDone: (document.getElementById('stageNow') || {}).textContent ? document.getElementById('stageNow').textContent.trim() : '', contrast: (${CONTRAST_FN})() }; })()`);
      exp.ready = ready; metrics.export = exp;
      metrics.exportCopy = await evalVal(`(() => {
        const m = document.getElementById('exportModal');
        if (!m) return { has: false };
        const svgText = Array.from(m.querySelectorAll('svg text')).map((t) => t.textContent).join(' ');
        const prev = m.querySelector('.dossier-preview');
        const visText = prev ? prev.innerText : '';
        const rawRe = /\\b(weak|needs_evidence|unsupported)\\b|pairwise_complete|open blocker/;
        return { has: true, rawLeak: rawRe.test(visText) || rawRe.test(svgText), chartZh: svgText.includes('缺失处理：成对完整'), noPairwise: !svgText.includes('pairwise_complete') };
      })()`);
    }
  }
  cdp.handlers.delete('Runtime.consoleAPICalled'); cdp.handlers.delete('Runtime.exceptionThrown'); cdp.handlers.delete('Network.requestWillBeSent');
  return { id, metrics, errors, external, requests: requests.length };
}

// T-93 离线 Harness 深度打磨专项：调宽 / 覆盖式 / 页签 / 抽屉隔离与陷阱 / 闸门容器顺序 / 证据筛选与复制引用 / 320 触控。
async function runT93Suite(cdp) {
  const errors = [];
  const external = [];
  const onConsole = (p) => { if (p.type === 'error') errors.push('console:' + String((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ') || '').slice(0, 200)); };
  const onException = (p) => errors.push('exception:' + String(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '').slice(0, 200));
  const onReq = (p) => { const u = String(p.request?.url || ''); if (!u.startsWith('file:') && !u.startsWith('data:')) external.push(u); };
  cdp.on('Runtime.consoleAPICalled', onConsole); cdp.on('Runtime.exceptionThrown', onException); cdp.on('Network.requestWillBeSent', onReq);
  const ev = async (expression) => { const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed'); return r.result?.value; };
  const setVp = async (w, h) => { await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(180); };
  const openPage = async (w, h) => {
    await setVp(w, h);
    await cdp.send('Page.navigate', { url: pathToFileURL(htmlPath).href });
    for (let i = 0; i < 100; i += 1) { if (await ev("Boolean(document.readyState === 'complete' && document.getElementById('welcomeCard'))")) break; await sleep(80); }
    await sleep(320);
    errors.length = 0; external.length = 0;
  };
  const waitFor = async (expr, desc, timeout = 20000) => { const t = Date.now(); while (Date.now() - t < timeout) { if (await ev(`Boolean(${expr})`)) return true; await sleep(80); } throw new Error(`t93 waitFor 超时：${desc}`); };
  const loadGate = async () => {
    await ev("document.getElementById('btnLoadDemo').click(); true");
    await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", '等待人工闸门', 30000);
    await sleep(380);
  };
  try {
    // 1) 1440 空闲：默认页签 / 调宽语义 / 键盘 / 拖动 / 空态 / 重置
    await openPage(1440, 900);
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(420);
    const t1440open = await ev(`(() => {
      const app = document.getElementById('app'); const wb = document.getElementById('workbench'); const c = document.getElementById('center'); const r = document.getElementById('wbResizer');
      const rr = r.getBoundingClientRect();
      return { tab: (document.querySelector('#wbTabs .wb-tab[aria-selected="true"]')||{}).getAttribute && document.querySelector('#wbTabs .wb-tab[aria-selected="true"]').getAttribute('data-wb-tab'), wbW: Math.round(wb.getBoundingClientRect().width), centerW: Math.round(c.getBoundingClientRect().width), resizer: { display: getComputedStyle(r).display, w: Math.round(rr.width), h: Math.round(rr.height), role: r.getAttribute('role'), orient: r.getAttribute('aria-orientation'), label: r.getAttribute('aria-label'), controls: r.getAttribute('aria-controls'), min: r.getAttribute('aria-valuemin'), max: r.getAttribute('aria-valuemax'), now: r.getAttribute('aria-valuenow'), text: r.getAttribute('aria-valuetext'), tabindex: r.getAttribute('tabindex') }, storage: localStorage.length + sessionStorage.length, overflow: document.documentElement.scrollWidth - innerWidth };
    })()`);
    const t1440resizerOk = t1440open.tab === 'evidence' && t1440open.wbW === 348 && t1440open.centerW === 848 && t1440open.resizer.display !== 'none' && t1440open.resizer.w === 8 && t1440open.resizer.h === 900 && t1440open.resizer.role === 'separator' && t1440open.resizer.orient === 'vertical' && t1440open.resizer.label === '调整工作台宽度' && t1440open.resizer.controls === 'workbench' && t1440open.resizer.min === '300' && t1440open.resizer.max === '560' && t1440open.resizer.now === '348' && t1440open.resizer.text === '348 像素' && t1440open.resizer.tabindex === '0' && t1440open.storage === 0 && t1440open.overflow <= 0;
    check('t93-1440-resizer-aria-and-default-tab', t1440resizerOk, t1440open);
    const t1440keys = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const r = document.getElementById('wbResizer'); const wb = document.getElementById('workbench'); const c = document.getElementById('center');
      const read = () => ({ w: Math.round(wb.getBoundingClientRect().width), center: Math.round(c.getBoundingClientRect().width), now: Number(r.getAttribute('aria-valuenow')), max: Number(r.getAttribute('aria-valuemax')), text: r.getAttribute('aria-valuetext'), focus: document.activeElement === r, overflow: document.documentElement.scrollWidth - innerWidth });
      const key = (k, shift) => r.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey: !!shift, bubbles: true, cancelable: true }));
      r.focus(); const out = {};
      key('ArrowLeft'); await sleep(70); out.left = read();
      key('ArrowRight'); await sleep(70); out.right = read();
      key('ArrowRight', true); await sleep(70); out.shiftRight = read();
      key('Home'); await sleep(70); out.home = read();
      key('End'); await sleep(100); out.end = read();
      key('Enter'); await sleep(70); out.enter = read();
      key('End'); await sleep(70); key(' ', false); await sleep(70); out.space = read();
      r.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true })); await sleep(70); out.dbl = read();
      return out;
    })()`);
    const t93KeyOk = (x, w, center) => x && x.w === w && x.center === center && x.now === w && x.text === w + ' 像素' && x.focus === true && x.overflow <= 0;
    check('t93-1440-resizer-keyboard', Boolean(t93KeyOk(t1440keys.left, 332, 864) && t93KeyOk(t1440keys.right, 348, 848) && t93KeyOk(t1440keys.shiftRight, 396, 800) && t93KeyOk(t1440keys.home, 300, 896) && t93KeyOk(t1440keys.end, 560, 636) && t1440keys.end.max === 560 && t93KeyOk(t1440keys.enter, 348, 848) && t93KeyOk(t1440keys.space, 348, 848) && t93KeyOk(t1440keys.dbl, 348, 848)), t1440keys);
    const t93DragRect = await ev("(() => { const r = document.getElementById('wbResizer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 200 }; })()");
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: t93DragRect.x, y: t93DragRect.y, button: 'left', clickCount: 1 });
    for (let i = 1; i <= 6; i += 1) await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: t93DragRect.x - i * 20, y: t93DragRect.y, button: 'left', buttons: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: t93DragRect.x - 120, y: t93DragRect.y, button: 'left', clickCount: 1 });
    await sleep(220);
    const t93Drag = await ev(`(() => { const r = document.getElementById('wbResizer'); const wb = document.getElementById('workbench'); return { w: Math.round(wb.getBoundingClientRect().width), now: Number(r.getAttribute('aria-valuenow')), text: r.getAttribute('aria-valuetext'), dragging: r.classList.contains('dragging'), resizing: document.getElementById('app').classList.contains('resizing'), bodyClass: document.body.classList.contains('wb-resizing'), overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
    check('t93-1440-resizer-drag-clamp', Boolean(t93Drag.w === 468 && t93Drag.now === 468 && t93Drag.text === '468 像素' && !t93Drag.dragging && !t93Drag.resizing && !t93Drag.bodyClass && t93Drag.overflow <= 0), t93Drag);
    // 关闭/重开保留页签与宽度、回焦 toggle；重置演示回 348 且默认 evidence
    await ev("document.querySelector('#wbTabs .wb-tab[data-wb-tab=\"evidence\"]').click(); true"); await sleep(180);
    await ev("document.getElementById('btnWbClose').click(); true"); await sleep(320);
    const t93Close1 = await ev("({ open: !document.getElementById('app').classList.contains('wb-closed'), focus: document.activeElement && document.activeElement.id, wbInert: document.getElementById('workbench').hasAttribute('inert'), wbAria: document.getElementById('workbench').getAttribute('aria-hidden') })");
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(320);
    const t93Reopen1 = await ev("({ tab: (document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]')||{}).getAttribute && document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]').getAttribute('data-wb-tab'), focus: document.activeElement && document.activeElement.id, w: Math.round(document.getElementById('workbench').getBoundingClientRect().width) })");
    check('t93-1440-close-reopen-preserve', Boolean(!t93Close1.open && t93Close1.focus === 'btnWbToggle' && t93Close1.wbInert && t93Close1.wbAria === 'true' && t93Reopen1.tab === 'evidence' && t93Reopen1.w === 468 && t93Reopen1.focus === 'btnWbToggle'), { close: t93Close1, reopen: t93Reopen1 });
    await ev("document.getElementById('btnReset').click(); true"); await sleep(380);
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(380);
    const t93Reset = await ev(`(() => ({ tab: (document.querySelector('#wbTabs .wb-tab[aria-selected="true"]')||{}).getAttribute && document.querySelector('#wbTabs .wb-tab[aria-selected="true"]').getAttribute('data-wb-tab'), w: Math.round(document.getElementById('workbench').getBoundingClientRect().width), empty: document.getElementById('wbPanel').textContent, evTools: Boolean(document.getElementById('evTools')) }))()`);
    check('t93-1440-reset-width-default-evidence-empty', Boolean(t93Reset.tab === 'evidence' && t93Reset.w === 348 && t93Reset.empty.includes('尚无证据卡') && t93Reset.empty.includes('运行并完成检索后，证据卡会逐字段显示在这里；缺失字段写「未提供」，不编造。') && t93Reset.evTools === false), t93Reset);
    await ev("document.querySelector('#wbTabs .wb-tab[data-wb-tab=\"artifacts\"]').click(); true"); await sleep(180);
    const t93ArtifactsIdle = await ev("(() => ({ rows: document.querySelectorAll('#wbPanel .artifact-row').length, hint: document.querySelector('#wbPanel .mini-note') ? document.querySelector('#wbPanel .mini-note').textContent : '' }))()");
    check('t93-1440-artifacts-idle-hint-and-7-rows', Boolean(t93ArtifactsIdle.rows === 7 && t93ArtifactsIdle.hint.includes('任务尚未运行：产物会在各阶段完成后逐条出现，可点开查看产出 Agent、工具与引用。')), t93ArtifactsIdle);
    // prefers-reduced-motion：宽度/抽屉/遮罩/新增控件过渡为 0s 且无动画
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await sleep(120);
    const t93RM = await ev(`(() => { const sels = ['#app', '#workbench', '#wbResizer .wb-resizer-line', '#wbResizer .wb-resizer-grip i', '#scrim', '#toast']; const out = {}; sels.forEach((s) => { const el = document.querySelector(s); if (!el) { out[s] = null; return; } const st = getComputedStyle(el); out[s] = { dur: st.transitionDuration, prop: st.transitionProperty, anim: st.animationName }; }); return out; })()`);
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const t93RMok = Object.values(t93RM).every((v) => v && v.anim === 'none' && String(v.dur).split(',').every((d) => parseFloat(d) === 0));
    check('t93-1440-reduced-motion', Boolean(t93RMok), t93RM);
    await ev("document.querySelector('#wbTabs .wb-tab[data-wb-tab=\"trace\"]').click(); true"); await sleep(180);
    const t93TraceEmpty = await ev("(() => ({ text: document.querySelector('#wbPanel .wb-empty') ? document.querySelector('#wbPanel .wb-empty').textContent : '' }))()");
    check('t93-1440-trace-empty-copy', Boolean(t93TraceEmpty.text.includes('尚无运行事件') && t93TraceEmpty.text.includes('运行开始后，事件会按序号追加显示在这里。')), t93TraceEmpty);
    // 页签键盘（离线顺序 artifacts→evidence→gate→trace）
    const t93Tabs = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const sel = () => { const b = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]'); return b ? b.getAttribute('data-wb-tab') : null; };
      const key = (k) => { const b = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]'); if (b) b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); };
      document.querySelector('#wbTabs .wb-tab[data-wb-tab="evidence"]').click(); await sleep(100); const seq = [sel()];
      key('ArrowRight'); await sleep(70); seq.push(sel());
      key('ArrowRight'); await sleep(70); seq.push(sel());
      key('ArrowRight'); await sleep(70); seq.push(sel());
      key('ArrowLeft'); await sleep(70); seq.push(sel());
      key('Home'); await sleep(70); seq.push(sel());
      key('End'); await sleep(70); seq.push(sel());
      return { seq, active: document.activeElement && document.activeElement.id, labelledby: document.getElementById('wbPanel').getAttribute('aria-labelledby'), focusedSelected: document.activeElement === document.querySelector('#wbTabs .wb-tab[aria-selected="true"]') };
    })()`);
    check('t93-1440-tab-keyboard', Boolean(JSON.stringify(t93Tabs.seq) === JSON.stringify(['evidence', 'gate', 'trace', 'artifacts', 'trace', 'artifacts', 'trace']) && t93Tabs.active === 'wbtab-trace' && t93Tabs.labelledby === 'wbtab-trace' && t93Tabs.focusedSelected), t93Tabs);

    // 1200 有效最大 = 536
    await openPage(1200, 800);
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(340);
    const t93At1200 = await ev(`(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const r = document.getElementById('wbResizer'); r.focus(); r.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true })); await sleep(180); return { w: Math.round(document.getElementById('workbench').getBoundingClientRect().width), center: Math.round(document.getElementById('center').getBoundingClientRect().width), now: r.getAttribute('aria-valuenow'), max: r.getAttribute('aria-valuemax'), text: r.getAttribute('aria-valuetext'), overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
    check('t93-1200-effective-max', Boolean(t93At1200.w === 536 && t93At1200.center >= 420 && t93At1200.now === '536' && t93At1200.max === '536' && t93At1200.text === '536 像素' && t93At1200.overflow <= 0), t93At1200);

    // 2) 1440 闸门：三列 / 两列决在上 / 极窄单列 + 证据筛选/复制引用/跳转
    await openPage(1440, 900);
    await loadGate();
    const t93GateClosed = await ev(`(() => { const bd = document.getElementById('gateBoard'); const cols = Array.from(document.querySelectorAll('#gateBoard .gate-col')).map((el) => ({ cls: el.className, w: Math.round(el.getBoundingClientRect().width), top: Math.round(el.getBoundingClientRect().top) })); return { grid: getComputedStyle(bd).gridTemplateColumns.split(' ').filter(Boolean).length, cols }; })()`);
    check('t93-1440-gate-three-cols', Boolean(t93GateClosed.grid === 3 && t93GateClosed.cols.length === 3 && t93GateClosed.cols[0].cls.includes('claim') && t93GateClosed.cols[1].cls.includes('review') && t93GateClosed.cols[2].cls.includes('decision') && t93GateClosed.cols.every((c) => Math.abs(c.top - t93GateClosed.cols[0].top) <= 2)), t93GateClosed);
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(420);
    // 产物页签只读回放块（闸门态运行记录未检查；不得用页签计数 12/58 兜底）
    await ev("document.querySelector('#wbTabs .wb-tab[data-wb-tab=\"artifacts\"]').click(); true");
    await sleep(900);
    const t93ReplayGate = await ev(`(() => { const box = document.getElementById('wbReplayBox'); if (!box) return { has: false }; return { has: true, title: (box.querySelector('.replay-readonly-title')||{}).textContent || '', chip: (box.querySelector('.wbr-head .tag')||{}).textContent || '', info: (box.querySelector('.wbr-info')||{}).textContent || '', desc: (box.querySelector('.wbr-desc')||{}).textContent || '', locators: Array.from(box.querySelectorAll('[data-harness-locate]')).map((b) => ({ kind: b.getAttribute('data-harness-locate'), alias: b.getAttribute('data-replay-locate'), text: b.textContent })) }; })()`);
    const t93ReplayGateOk = t93ReplayGate.has && t93ReplayGate.title === '回放记录（只读）' && t93ReplayGate.chip === '回放未检查' && /运行记录（定稿前）对比产物 — · 事件 —/.test(t93ReplayGate.info) && !/对比产物 12|事件 58|事件 41/.test(t93ReplayGate.info) && t93ReplayGate.desc === '运行记录来自本次运行真值；回放只读重算，不修改当前运行状态、证据、主张、决定或产物。' && t93ReplayGate.locators.length === 3 && JSON.stringify(t93ReplayGate.locators.map((l) => l.kind)) === JSON.stringify(['trace', 'evidence', 'claims']) && t93ReplayGate.locators.every((l) => l.alias === l.kind && ['查看运行轨迹', '查看证据', '查看主张'].includes(l.text));
    check('t93-1440-replay-gate-run-record-summary', Boolean(t93ReplayGateOk), t93ReplayGate);
    await ev("document.querySelector('#wbTabs .wb-tab[data-wb-tab=\"evidence\"]').click(); true"); await sleep(900);
    const t93GateOpen348 = await ev(`(() => { const bd = document.getElementById('gateBoard'); const cols = Array.from(document.querySelectorAll('#gateBoard .gate-col')).map((el) => ({ cls: el.className, w: Math.round(el.getBoundingClientRect().width), top: Math.round(el.getBoundingClientRect().top) })); return { grid: getComputedStyle(bd).gridTemplateColumns.split(' ').filter(Boolean).length, cols, center: Math.round(document.getElementById('center').getBoundingClientRect().width) }; })()`);
    check('t93-1440-gate-two-cols-decision-top', Boolean(t93GateOpen348.grid === 2 && t93GateOpen348.cols[0].cls.includes('claim') && t93GateOpen348.cols[1].cls.includes('review') && t93GateOpen348.cols[2].cls.includes('decision') && t93GateOpen348.cols[2].top < t93GateOpen348.cols[0].top && t93GateOpen348.cols[0].top === t93GateOpen348.cols[1].top && t93GateOpen348.cols[2].w > t93GateOpen348.cols[0].w + 100), t93GateOpen348);
    await ev("(() => { const r = document.getElementById('wbResizer'); r.focus(); r.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true })); return true; })()"); await sleep(380);
    const t93GateNarrow = await ev(`(() => { const bd = document.getElementById('gateBoard'); const cols = Array.from(document.querySelectorAll('#gateBoard .gate-col')).map((el) => ({ cls: el.className, w: Math.round(el.getBoundingClientRect().width), top: Math.round(el.getBoundingClientRect().top) })); return { grid: getComputedStyle(bd).gridTemplateColumns.split(' ').filter(Boolean).length, cols, center: Math.round(document.getElementById('center').getBoundingClientRect().width), focus: document.activeElement && document.activeElement.id, overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
    check('t93-1440-gate-single-col-extreme-narrow', Boolean(t93GateNarrow.grid === 1 && t93GateNarrow.center === 636 && t93GateNarrow.cols[0].cls.includes('claim') && t93GateNarrow.cols[1].cls.includes('review') && t93GateNarrow.cols[2].cls.includes('decision') && t93GateNarrow.cols[0].top < t93GateNarrow.cols[1].top && t93GateNarrow.cols[1].top < t93GateNarrow.cols[2].top && t93GateNarrow.focus === 'wbResizer' && t93GateNarrow.overflow <= 0), t93GateNarrow);
    await ev("(() => { const r = document.getElementById('wbResizer'); r.focus(); r.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); return true; })()"); await sleep(300);
    // 回焦矩阵：从中心区闸门按钮打开 → 关闭回原按钮
    await ev("document.getElementById('btnWbClose').click(); true"); await sleep(320);
    const t93Opener = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const opener = document.querySelector('#gateCard [data-gate-claim="clm-011"] [data-jump-claim]');
      opener.focus(); opener.click(); await sleep(420);
      const opened = { open: !document.getElementById('app').classList.contains('wb-closed'), tab: (document.querySelector('#wbTabs .wb-tab[aria-selected="true"]')||{}).getAttribute && document.querySelector('#wbTabs .wb-tab[aria-selected="true"]').getAttribute('data-wb-tab') };
      document.getElementById('btnWbClose').click(); await sleep(340);
      const a = document.activeElement;
      const equivalent = Boolean(a && a.closest && a.closest('#gateCard [data-gate-claim="clm-011"]') && a.hasAttribute('data-jump-claim') && a.getAttribute('data-jump-claim') === 'clm-011');
      return { opened, focusAfterClose: a && a.id, focusClaim: a && a.getAttribute && a.getAttribute('data-jump-claim'), focusIsOpener: a === opener || equivalent };
    })()`);
    check('t93-1440-close-focus-opener', Boolean(t93Opener.opened.open && t93Opener.opened.tab === 'evidence' && t93Opener.focusIsOpener), t93Opener);
    // 重新打开工作台到证据卡子页
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(360);
    await ev("document.querySelector('#wbTabs .wb-tab[data-wb-tab=\"evidence\"]').click(); true"); await sleep(200);
    await ev("document.getElementById('evtab-evidences').click(); true");
    await waitFor("Boolean(document.querySelector('#evPanel .ev-full[data-evidence-id=\"ev-001\"] [data-jump-claim]'))", '证据卡操作行', 6000);
    const t93EvTools = await ev(`(() => {
      const tools = document.getElementById('evTools'); const panel = document.getElementById('evPanel'); const list = document.getElementById('evCardList'); const summary = panel ? panel.querySelector('.wb-summary') : null;
      const cards = Array.from(document.querySelectorAll('#evPanel .ev-full[data-evidence-id]'));
      const cardData = {}; cards.forEach((c) => { const id = c.getAttribute('data-evidence-id'); cardData[id] = { claims: Array.from(c.querySelectorAll('.ev-actions [data-jump-claim]')).map((b) => b.textContent), copy: Boolean(c.querySelector('[data-copy-citation]')), copyAria: (c.querySelector('[data-copy-citation]') || {}).getAttribute && c.querySelector('[data-copy-citation]').getAttribute('aria-label'), claimArias: Array.from(c.querySelectorAll('.ev-actions [data-jump-claim]')).map((b) => b.getAttribute('aria-label') || '') }; });
      return { tools: Boolean(tools), role: tools ? tools.getAttribute('role') : null, groupAria: tools ? tools.getAttribute('aria-label') : null, count: (document.getElementById('evFilterCount')||{}).textContent, countLive: (() => { const c = document.getElementById('evFilterCount'); return c ? { role: c.getAttribute('role'), live: c.getAttribute('aria-live'), atomic: c.getAttribute('aria-atomic') } : null; })(), total: cards.length, visible: cards.filter((c) => !c.hidden).length, ids: cards.filter((c) => !c.hidden).map((c) => c.getAttribute('data-evidence-id')), catOpts: Array.from((document.getElementById('evFilterCategory')||{options:[]}).options || []).map((o) => o.textContent), relOpts: Array.from((document.getElementById('evFilterRelevance')||{options:[]}).options || []).map((o) => o.textContent), search: (() => { const s = document.getElementById('evSearch'); return s ? { type: s.type, aria: s.getAttribute('aria-label'), controls: s.getAttribute('aria-controls'), ph: s.placeholder } : null; })(), order: Boolean(tools && summary && tools.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING && summary.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING), listCards: list ? list.querySelectorAll('.ev-full[data-evidence-id]').length : 0, cardData };
    })()`);
    const t93EvToolsOk = t93EvTools.tools && t93EvTools.role === 'group' && t93EvTools.groupAria === '证据搜索与筛选' && t93EvTools.count === '显示 5 / 5 张' && t93EvTools.countLive && t93EvTools.countLive.role === 'status' && t93EvTools.countLive.live === 'polite' && t93EvTools.countLive.atomic === 'true' && t93EvTools.total === 5 && t93EvTools.visible === 5 && t93EvTools.catOpts.join('|') === '全部类别|真实公开数据/文献|演示语料|合成反例|模型生成内容|用户材料' && t93EvTools.relOpts.join('|') === '全部相关度|高相关|中相关|背景|弱相关' && t93EvTools.search && t93EvTools.search.type === 'search' && t93EvTools.search.aria === '搜索证据卡' && t93EvTools.search.controls === 'evCardList' && t93EvTools.search.ph === '搜索标题、作者、年份、发表来源、DOI、URL、摘要、局限' && t93EvTools.order && t93EvTools.listCards === 5 && JSON.stringify(t93EvTools.cardData['ev-004'].claims) === JSON.stringify(['关联主张 1', '关联主张 11']) && JSON.stringify(t93EvTools.cardData['ev-001'].claims) === JSON.stringify(['关联主张 3']) && Object.values(t93EvTools.cardData).every((c) => c.copy && /^复制引用：/.test(c.copyAria || '') && c.claimArias.every((a) => /^关联主张 \d+：/.test(a)));
    check('t93-1440-evidence-tools-and-claim-actions', Boolean(t93EvToolsOk), t93EvTools);
    const t93Filter = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const input = document.getElementById('evSearch');
      const setInput = (v) => { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); };
      const setCat = (v) => { const el = document.getElementById('evFilterCategory'); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
      const setRel = (v) => { const el = document.getElementById('evFilterRelevance'); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
      const read = () => { const cards = Array.from(document.querySelectorAll('#evPanel .ev-full[data-evidence-id]')); return { count: document.getElementById('evFilterCount').textContent, ids: cards.filter((c) => !c.hidden).map((c) => c.getAttribute('data-evidence-id')), empty: Boolean(document.getElementById('evEmptyState') && !document.getElementById('evEmptyState').hidden), emptyText: (document.getElementById('evEmptyState')||{}).textContent || '', tabCount: (document.querySelector('#wbtab-evidence .cnt')||{}).textContent, clearHidden: document.getElementById('evSearchClear').hidden, resetHidden: document.getElementById('evFilterReset').hidden }; };
      const out = {};
      setInput('doi'); await sleep(70); out.doi = read();
      setInput('Cortez'); await sleep(70); out.cortez = read();
      setInput('合成'); await sleep(70); out.synth = read();
      setInput('zzzz'); await sleep(70); out.zzzz = read();
      document.querySelector('#evEmptyState [data-ev-reset]').click(); await sleep(70); out.resetEmpty = read();
      setCat('demo_corpus'); await sleep(70); out.demo = read();
      setRel('weak'); await sleep(70); out.demoWeak = read();
      document.getElementById('evFilterReset').click(); await sleep(70); out.reset = read();
      setRel('high'); await sleep(70); out.high = read();
      setInput('Cortez'); setCat('real_public'); await sleep(70); out.cortezRealHigh = read();
      setInput('—'); await sleep(70); out.dash = read();
      document.getElementById('evFilterReset').click(); await sleep(70);
      setInput('zzzz'); await sleep(70);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(70); out.esc = { value: input.value, ...read() };
      return out;
    })()`);
    const t93FilterOk = t93Filter.doi.count === '显示 3 / 5 张' && JSON.stringify(t93Filter.doi.ids) === JSON.stringify(['ev-001', 'ev-002', 'ev-003']) && t93Filter.cortez.count === '显示 3 / 5 张' && t93Filter.synth.count === '显示 2 / 5 张' && JSON.stringify(t93Filter.synth.ids) === JSON.stringify(['ev-004', 'ev-005']) && t93Filter.zzzz.count === '显示 0 / 5 张' && t93Filter.zzzz.empty && t93Filter.zzzz.emptyText.includes('没有匹配的证据卡') && t93Filter.zzzz.emptyText.includes('试试更短的关键词，或重置类别/相关度筛选。') && t93Filter.resetEmpty.count === '显示 5 / 5 张' && t93Filter.resetEmpty.empty === false && t93Filter.demo.count === '显示 2 / 5 张' && JSON.stringify(t93Filter.demo.ids) === JSON.stringify(['ev-004', 'ev-005']) && t93Filter.demoWeak.count === '显示 1 / 5 张' && JSON.stringify(t93Filter.demoWeak.ids) === JSON.stringify(['ev-004']) && t93Filter.reset.count === '显示 5 / 5 张' && t93Filter.high.count === '显示 2 / 5 张' && JSON.stringify(t93Filter.high.ids) === JSON.stringify(['ev-001', 'ev-003']) && t93Filter.cortezRealHigh.count === '显示 2 / 5 张' && JSON.stringify(t93Filter.cortezRealHigh.ids) === JSON.stringify(['ev-001', 'ev-003']) && !t93Filter.dash.ids.includes('ev-004') && !t93Filter.dash.ids.includes('ev-005') && t93Filter.esc.value === '' && t93Filter.esc.count === '显示 5 / 5 张' && [t93Filter.doi, t93Filter.zzzz, t93Filter.demo, t93Filter.reset, t93Filter.high, t93Filter.cortezRealHigh].every((x) => x.tabCount === '12');
    check('t93-1440-evidence-filter', Boolean(t93FilterOk), t93Filter);
    const t93Copy = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      let mode = 'ok'; let last = '';
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: function (t) { last = t; return mode === 'ok' ? Promise.resolve() : Promise.reject(new Error('denied')); } } });
      const card = document.querySelector('#evPanel .ev-full[data-evidence-id="ev-001"]');
      const btn = card.querySelector('[data-copy-citation]'); btn.focus(); btn.click(); await sleep(120);
      const ok = { text: btn.textContent, state: btn.getAttribute('data-copy-state'), hint: (card.querySelector('.ev-copy-hint')||{}).textContent, ann: document.getElementById('routeAnnounce').textContent, copied: last, focused: document.activeElement === btn };
      const card2 = document.querySelector('#evPanel .ev-full[data-evidence-id="ev-004"]');
      const btn2 = card2.querySelector('[data-copy-citation]'); mode = 'fail'; btn2.focus(); btn2.click(); await sleep(120);
      const fb = card2.querySelector('.ev-copy-fallback');
      const fail = { text: btn2.textContent, state: btn2.getAttribute('data-copy-state'), hint: (card2.querySelector('.ev-copy-hint')||{}).textContent, ann: document.getElementById('routeAnnounce').textContent, fb: fb ? { label: (fb.querySelector('label')||{}).textContent, value: (fb.querySelector('textarea')||{}).value, readonly: fb.querySelector('textarea').readOnly } : null, focused: document.activeElement === btn2 };
      return { ok, fail };
    })()`);
    const t93ExpectedCite = 'Paulo Cortez；UCI Machine Learning Repository (2008). UCI Student Performance 数据集：数学与葡萄牙语课程学生记录. UCI Machine Learning Repository — Student Performance（DOI: 10.24432/C5TG7T；https://archive.ics.uci.edu/dataset/320/student+performance）.';
    check('t93-1440-copy-citation-success-failure', Boolean(t93Copy.ok.text === '已复制' && t93Copy.ok.state === 'ok' && t93Copy.ok.hint === '已复制引用（纯文本）' && /已复制引用/.test(t93Copy.ok.ann) && t93Copy.ok.copied === t93ExpectedCite && !/ev-001/.test(t93Copy.ok.copied) && t93Copy.ok.focused && t93Copy.fail.text === '复制失败' && t93Copy.fail.state === 'error' && t93Copy.fail.hint === '复制失败：无法写入剪贴板，请在下方手动复制。' && t93Copy.fail.ann === '复制失败：请手动复制引用文本' && t93Copy.fail.fb && t93Copy.fail.fb.label === '纯文本引用（手动复制）' && t93Copy.fail.fb.readonly === true && /演示语料/.test(t93Copy.fail.fb.value) && !/DOI:/.test(t93Copy.fail.fb.value) && t93Copy.fail.focused), { ok: { ...t93Copy.ok, copied: String(t93Copy.ok.copied).slice(0, 100) }, fail: t93Copy.fail });
    const t93Jump = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      document.getElementById('evtab-claims').click(); await sleep(240);
      const row = document.querySelector('#wbPanel .wb-claim[data-claim="clm-011"]'); row.click(); await sleep(320);
      const detail = document.querySelector('#wbPanel [data-claim-detail]');
      const jbtn = detail ? detail.querySelector('[data-harness-jump-evidence]') : null;
      const detailInfo = { hasBtn: Boolean(jbtn), text: jbtn ? jbtn.textContent : null, aria: jbtn ? jbtn.getAttribute('aria-label') : null, jumpEv: jbtn ? jbtn.getAttribute('data-jump-evidence') : null, jumpList: jbtn ? jbtn.getAttribute('data-jump-evidence-list') : null, claimId: jbtn ? jbtn.getAttribute('data-claim-id') : null };
      if (jbtn) { jbtn.focus(); jbtn.click(); await sleep(650); }
      const card = document.querySelector('#evPanel .ev-full[data-evidence-id="ev-004"]');
      const back = document.getElementById('wbCrosslinkBack');
      const jumped = { subEv: document.getElementById('evtab-evidences') && document.getElementById('evtab-evidences').getAttribute('aria-selected') === 'true', target: Boolean(card && card.classList.contains('is-crosslink-target')), flag: card ? (card.querySelector('.crosslink-flag')||{}).textContent : null, focused: Boolean(card && document.activeElement === card), backText: back ? back.textContent : '', ann: document.getElementById('routeAnnounce').textContent };
      if (back) { const b = back.querySelector('[data-crosslink-back]'); b.focus(); b.click(); await sleep(450); }
      const row2 = document.querySelector('#wbPanel .wb-claim[data-claim="clm-011"]');
      const backRes = { subClaims: document.getElementById('evtab-claims') && document.getElementById('evtab-claims').getAttribute('aria-selected') === 'true', selected: Boolean(row2 && row2.getAttribute('aria-pressed') === 'true'), target: Boolean(row2 && row2.classList.contains('is-crosslink-target')), flag: row2 ? (row2.querySelector('.crosslink-flag')||{}).textContent : null, focused: Boolean(row2 && document.activeElement === row2), ann: document.getElementById('routeAnnounce').textContent };
      return { detailInfo, jumped, backRes };
    })()`);
    check('t93-1440-claim-evidence-jump-back', Boolean(t93Jump.detailInfo.hasBtn && t93Jump.detailInfo.text === '查看证据（2）' && /查看证据：主张 11（2 张证据卡）/.test(t93Jump.detailInfo.aria || '') && t93Jump.detailInfo.jumpEv === 'ev-004' && t93Jump.detailInfo.jumpList === 'ev-004,ev-005' && t93Jump.detailInfo.claimId === 'clm-011' && t93Jump.jumped.subEv && t93Jump.jumped.target && t93Jump.jumped.flag === '已定位' && t93Jump.jumped.focused && t93Jump.jumped.backText.includes('来自主张 11') && t93Jump.jumped.backText.includes('返回主张') && /已定位证据卡/.test(t93Jump.jumped.ann) && /来自主张 11/.test(t93Jump.jumped.ann) && t93Jump.backRes.subClaims && t93Jump.backRes.selected && t93Jump.backRes.target && t93Jump.backRes.flag === '已定位' && t93Jump.backRes.focused && t93Jump.backRes.ann === '已返回主张 11'), t93Jump);
    // 证据 → 主张（D-04）：工作台保持打开、选中/高亮/聚焦/播报，清除证据高亮与返回条
    const t93EvToClaim = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      document.getElementById('evtab-evidences').click(); await sleep(280);
      const card = document.querySelector('#evPanel .ev-full[data-evidence-id="ev-004"]');
      const btn = card ? card.querySelector('.ev-claim-link[data-jump-claim="clm-001"]') : null;
      if (!btn) return { has: false };
      btn.focus(); btn.click(); await sleep(450);
      const row = document.querySelector('#wbPanel .wb-claim[data-claim="clm-001"]');
      return { has: true, open: !document.getElementById('app').classList.contains('wb-closed'), subClaims: document.getElementById('evtab-claims') && document.getElementById('evtab-claims').getAttribute('aria-selected') === 'true', selected: Boolean(row && row.getAttribute('aria-pressed') === 'true'), target: Boolean(row && row.classList.contains('is-crosslink-target')), flag: row ? (row.querySelector('.crosslink-flag')||{}).textContent : null, focused: Boolean(row && document.activeElement === row), ann: document.getElementById('routeAnnounce').textContent, backBar: Boolean(document.getElementById('wbCrosslinkBack')), evidenceHighlighted: document.querySelectorAll('#evPanel .ev-full.is-crosslink-target').length };
    })()`);
    check('t93-1440-evidence-to-claim-d04', Boolean(t93EvToClaim.has && t93EvToClaim.open && t93EvToClaim.subClaims && t93EvToClaim.selected && t93EvToClaim.target && t93EvToClaim.flag === '已定位' && t93EvToClaim.focused && /^已定位主张 1（第 1 \/ 12 条）$/.test(t93EvToClaim.ann || '') && !t93EvToClaim.backBar && t93EvToClaim.evidenceHighlighted === 0), t93EvToClaim);

    // 3) 1024 覆盖式：不挤压 / 无调宽 / 背景隔离 / Tab 陷阱 / Esc 与遮罩 / 回焦触发按钮
    await openPage(1024, 768);
    await loadGate();
    const t93Gate1024 = await ev(`(() => { const bd = document.getElementById('gateBoard'); const cols = Array.from(document.querySelectorAll('#gateBoard .gate-col')).map((el) => ({ cls: el.className, w: Math.round(el.getBoundingClientRect().width), top: Math.round(el.getBoundingClientRect().top) })); return { grid: getComputedStyle(bd).gridTemplateColumns.split(' ').filter(Boolean).length, cols }; })()`);
    check('t93-1024-gate-two-cols-closed', Boolean(t93Gate1024.grid === 2 && t93Gate1024.cols[0].cls.includes('claim') && t93Gate1024.cols[1].cls.includes('review') && t93Gate1024.cols[2].cls.includes('decision') && t93Gate1024.cols[2].top < t93Gate1024.cols[0].top && t93Gate1024.cols[0].top === t93Gate1024.cols[1].top && t93Gate1024.cols[2].w > t93Gate1024.cols[0].w + 100), t93Gate1024);
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(420);
    const t93Overlay = await ev(`(() => { const wb = document.getElementById('workbench'); const c = document.getElementById('center'); const sb = document.getElementById('sidebar'); const r = document.getElementById('wbResizer'); const scrim = document.getElementById('scrim'); const st = getComputedStyle(wb); const tb = document.querySelector('.topbar'); return { open: !document.getElementById('app').classList.contains('wb-closed'), pos: st.position, wbW: Math.round(wb.getBoundingClientRect().width), centerW: Math.round(c.getBoundingClientRect().width), resizer: { display: getComputedStyle(r).display, tabindex: r.getAttribute('tabindex'), ariaHidden: r.getAttribute('aria-hidden') }, centerInert: c.hasAttribute('inert'), centerAria: c.getAttribute('aria-hidden'), sidebarInert: sb.hasAttribute('inert'), sidebarAria: sb.getAttribute('aria-hidden'), wbInert: wb.hasAttribute('inert'), wbAria: wb.getAttribute('aria-hidden'), scrim: scrim.classList.contains('show'), focus: document.activeElement && document.activeElement.id, expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'), topbarOverflow: tb.scrollWidth - tb.clientWidth, titleW: Math.round(document.querySelector('.topbar .title-wrap').getBoundingClientRect().width), overflow: document.documentElement.scrollWidth - innerWidth, storage: localStorage.length + sessionStorage.length }; })()`);
    check('t93-1024-overlay-layout-isolation', Boolean(t93Overlay.open && t93Overlay.pos === 'fixed' && t93Overlay.wbW === 360 && t93Overlay.centerW === 780 && t93Overlay.resizer.display === 'none' && t93Overlay.resizer.tabindex === '-1' && t93Overlay.resizer.ariaHidden === 'true' && t93Overlay.centerInert && t93Overlay.centerAria === 'true' && t93Overlay.sidebarInert && t93Overlay.sidebarAria === 'true' && !t93Overlay.wbInert && t93Overlay.wbAria === null && t93Overlay.scrim && t93Overlay.focus === 'btnWbClose' && t93Overlay.expanded === 'true' && t93Overlay.topbarOverflow <= 1 && t93Overlay.titleW > 0 && t93Overlay.overflow <= 0 && t93Overlay.storage === 0), t93Overlay);
    const t93OverlayTrap = await ev(`(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let escaped = false; const seq = []; for (let i = 0; i < 8; i++) { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); await sleep(35); const a = document.activeElement; seq.push(a ? (a.id || a.tagName + '.' + a.className) : null); if (!document.getElementById('workbench').contains(a)) escaped = true; } for (let i = 0; i < 3; i++) { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })); await sleep(35); if (!document.getElementById('workbench').contains(document.activeElement)) escaped = true; } return { escaped, seq }; })()`);
    check('t93-1024-overlay-tab-trap', Boolean(!t93OverlayTrap.escaped && t93OverlayTrap.seq.length === 8), t93OverlayTrap);
    await ev("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); true"); await sleep(360);
    const t93OverlayEsc = await ev("(() => { const wb = document.getElementById('workbench'); const c = document.getElementById('center'); const sb = document.getElementById('sidebar'); return { open: !document.getElementById('app').classList.contains('wb-closed'), centerInert: c.hasAttribute('inert'), centerAria: c.getAttribute('aria-hidden'), sidebarInert: sb.hasAttribute('inert'), sidebarAria: sb.getAttribute('aria-hidden'), scrim: document.getElementById('scrim').classList.contains('show'), focus: document.activeElement && document.activeElement.id, expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'), wbInert: wb.hasAttribute('inert'), wbAria: wb.getAttribute('aria-hidden') }; })()");
    check('t93-1024-overlay-esc-close', Boolean(!t93OverlayEsc.open && !t93OverlayEsc.centerInert && t93OverlayEsc.centerAria === null && !t93OverlayEsc.sidebarInert && t93OverlayEsc.sidebarAria === null && !t93OverlayEsc.scrim && t93OverlayEsc.focus === 'btnWbToggle' && t93OverlayEsc.expanded === 'false' && t93OverlayEsc.wbInert && t93OverlayEsc.wbAria === 'true'), t93OverlayEsc);
    // 遮罩关闭
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(320);
    await ev("document.getElementById('scrim').click(); true"); await sleep(320);
    const t93ScrimClose = await ev("({ open: !document.getElementById('app').classList.contains('wb-closed'), focus: document.activeElement && document.activeElement.id, scrim: document.getElementById('scrim').classList.contains('show'), centerInert: document.getElementById('center').hasAttribute('inert') })");
    check('t93-1024-overlay-scrim-close', Boolean(!t93ScrimClose.open && !t93ScrimClose.scrim && !t93ScrimClose.centerInert && t93ScrimClose.focus === 'btnWbToggle'), t93ScrimClose);
    // 从中心区闸门自定义「查看证据」打开 → 关闭回原触发按钮
    const t93Opener1024 = await ev(`(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const btn = document.querySelector('#gateCard [data-gate-claim="clm-011"] [data-harness-jump-evidence]'); if (!btn) return { has: false }; btn.focus(); btn.click(); await sleep(700); const opened = { open: !document.getElementById('app').classList.contains('wb-closed'), focus: document.activeElement && (document.activeElement.id || document.activeElement.getAttribute('data-evidence-id') || ''), subEv: document.getElementById('evtab-evidences') && document.getElementById('evtab-evidences').getAttribute('aria-selected') === 'true' }; document.getElementById('btnWbClose').click(); await sleep(340); const a = document.activeElement; const equivalent = Boolean(a && a.hasAttribute && a.hasAttribute('data-harness-jump-evidence') && a.getAttribute('data-claim-id') === 'clm-011'); return { has: true, opened, focusIsOpener: a === btn || equivalent, focusId: a && a.id, focusText: a ? (a.textContent || '').trim() : null }; })()`);
    check('t93-1024-entry-opener-close-focus', Boolean(t93Opener1024.has && t93Opener1024.opened.open && t93Opener1024.opened.subEv && t93Opener1024.focusIsOpener), t93Opener1024);
    // 页签关闭重开保留
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(320);
    await ev("document.querySelector('#wbTabs .wb-tab[data-wb-tab=\"trace\"]').click(); true"); await sleep(160);
    await ev("document.getElementById('btnWbClose').click(); true"); await sleep(300);
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(300);
    const t93OverlayTab = await ev("({ tab: (document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]')||{}).getAttribute && document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]').getAttribute('data-wb-tab'), focus: document.activeElement && document.activeElement.id })");
    check('t93-1024-overlay-tab-persist', Boolean(t93OverlayTab.tab === 'trace' && t93OverlayTab.focus === 'btnWbClose'), t93OverlayTab);

    // 4) 768 抽屉：宽度 360 / 隔离 / 陷阱 / Esc
    await openPage(768, 1024);
    await loadGate();
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(420);
    const t93Drawer768 = await ev("(() => { const wb = document.getElementById('workbench'); const c = document.getElementById('center'); const sb = document.getElementById('sidebar'); const r = document.getElementById('wbResizer'); return { open: wb.classList.contains('open'), wbW: Math.round(wb.getBoundingClientRect().width), pos: getComputedStyle(wb).position, centerInert: c.hasAttribute('inert'), centerAria: c.getAttribute('aria-hidden'), sidebarInert: sb.hasAttribute('inert'), sidebarAria: sb.getAttribute('aria-hidden'), scrim: document.getElementById('scrim').classList.contains('show'), focus: document.activeElement && document.activeElement.id, resizerDisplay: getComputedStyle(r).display, overflow: document.documentElement.scrollWidth - innerWidth }; })()");
    check('t93-768-drawer-isolation-width360', Boolean(t93Drawer768.open && t93Drawer768.wbW === 360 && t93Drawer768.pos === 'fixed' && t93Drawer768.centerInert && t93Drawer768.centerAria === 'true' && t93Drawer768.sidebarInert && t93Drawer768.sidebarAria === 'true' && t93Drawer768.scrim && t93Drawer768.focus === 'btnWbClose' && t93Drawer768.resizerDisplay === 'none' && t93Drawer768.overflow <= 0), t93Drawer768);
    const t93Trap768 = await ev(`(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let escaped = false; for (let i = 0; i < 6; i++) { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); await sleep(35); if (!document.getElementById('workbench').contains(document.activeElement)) escaped = true; } for (let i = 0; i < 3; i++) { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })); await sleep(35); if (!document.getElementById('workbench').contains(document.activeElement)) escaped = true; } return { escaped }; })()`);
    check('t93-768-drawer-tab-trap', Boolean(!t93Trap768.escaped), t93Trap768);
    await ev("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); true"); await sleep(360);
    const t93Esc768 = await ev("(() => { const a = document.activeElement; const r = a ? a.getBoundingClientRect() : null; return { open: document.getElementById('workbench').classList.contains('open'), centerInert: document.getElementById('center').hasAttribute('inert'), centerAria: document.getElementById('center').getAttribute('aria-hidden'), sidebarAria: document.getElementById('sidebar').getAttribute('aria-hidden'), scrim: document.getElementById('scrim').classList.contains('show'), focus: a && a.id, focusVisible: Boolean(r && r.width > 0 && r.height > 0) }; })()");
    check('t93-768-drawer-esc-close', Boolean(!t93Esc768.open && !t93Esc768.centerInert && t93Esc768.centerAria === null && t93Esc768.sidebarAria === null && !t93Esc768.scrim && t93Esc768.focusVisible), t93Esc768);

    // 5) 320 抽屉：宽 294.4 / 40px 触控 / 证据工具栏不溢出
    await openPage(320, 640);
    await loadGate();
    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(420);
    const t93Drawer320 = await ev("(() => { const wb = document.getElementById('workbench'); const c = document.getElementById('center'); const close = document.getElementById('btnWbClose'); const toggle = document.getElementById('btnWbToggle'); const tab = document.querySelector('#wbTabs .wb-tab'); return { open: wb.classList.contains('open'), wbW: Math.round(wb.getBoundingClientRect().width * 10) / 10, centerInert: c.hasAttribute('inert'), centerAria: c.getAttribute('aria-hidden'), focus: document.activeElement && document.activeElement.id, closeW: Math.round(close.getBoundingClientRect().width), closeH: Math.round(close.getBoundingClientRect().height), toggleH: Math.round(toggle.getBoundingClientRect().height), tabH: tab ? Math.round(tab.getBoundingClientRect().height) : 0, overflow: document.documentElement.scrollWidth - innerWidth }; })()");
    check('t93-320-drawer-touch-close', Boolean(t93Drawer320.open && t93Drawer320.wbW === 294.4 && t93Drawer320.centerInert && t93Drawer320.centerAria === 'true' && t93Drawer320.focus === 'btnWbClose' && t93Drawer320.closeW === 40 && t93Drawer320.closeH === 40 && t93Drawer320.toggleH >= 40 && t93Drawer320.tabH >= 40 && t93Drawer320.overflow <= 0), t93Drawer320);
    await ev("document.querySelector('#wbTabs .wb-tab[data-wb-tab=\"evidence\"]').click(); true"); await sleep(300);
    await ev("document.getElementById('evtab-evidences').click(); true");
    await waitFor("Boolean(document.querySelector('#evPanel .ev-full[data-evidence-id=\"ev-001\"] [data-copy-citation]'))", '320 证据操作行', 6000);
    const t93Touch320 = await ev(`(() => {
      const input = document.getElementById('evSearch'); const cat = document.getElementById('evFilterCategory'); const rel = document.getElementById('evFilterRelevance'); const count = document.getElementById('evFilterCount');
      const setInput = (v) => { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); };
      const h = (el) => el ? Math.round(el.getBoundingClientRect().height) : 0;
      const cards = Array.from(document.querySelectorAll('#evPanel .ev-full[data-evidence-id]'));
      const copyH = cards[0] ? h(cards[0].querySelector('[data-copy-citation]')) : 0;
      setInput('zzzz');
      const reset = document.getElementById('evFilterReset');
      const out = { searchH: h(input), catH: h(cat), relH: h(rel), resetH: h(reset), copyH, count: count ? count.textContent : null, empty: Boolean(document.getElementById('evEmptyState') && !document.getElementById('evEmptyState').hidden), tabCount: (document.querySelector('#wbtab-evidence .cnt')||{}).textContent, overflow: document.documentElement.scrollWidth - innerWidth, panelOverflow: (() => { const p = document.getElementById('wbPanel'); return p.scrollWidth - p.clientWidth; })() };
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      out.escClear = { value: input.value, count: count.textContent, stillOpen: document.getElementById('workbench').classList.contains('open') };
      reset.click();
      return out;
    })()`);
    check('t93-320-evidence-touch-and-filter', Boolean(t93Touch320.searchH >= 40 && t93Touch320.catH >= 40 && t93Touch320.relH >= 40 && t93Touch320.resetH >= 40 && t93Touch320.copyH >= 40 && t93Touch320.count === '显示 0 / 5 张' && t93Touch320.empty && t93Touch320.tabCount === '12' && t93Touch320.overflow <= 0 && t93Touch320.panelOverflow <= 0 && t93Touch320.escClear.value === '' && t93Touch320.escClear.count === '显示 5 / 5 张' && t93Touch320.escClear.stillOpen), t93Touch320);
    // T-95 全状态文案收口（离线）：运行中 aria-busy → 等待人工决定状态词统一、无枚举泄露、长标题 title 全文
    await openPage(1440, 900);
    await ev("document.getElementById('btnLoadDemo').click(); true");
    let t95BusySeen = false;
    for (let i = 0; i < 80; i += 1) {
      const b = await ev("document.getElementById('progressText').getAttribute('aria-busy') === 'true' && document.getElementById('stream').getAttribute('aria-busy') === 'true'");
      if (b) { t95BusySeen = true; break; }
      const done = await ev("document.getElementById('statusChip').textContent.includes('等待人工')");
      if (done) break;
      await sleep(50);
    }
    await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", 'T-95 等待人工决定', 30000);
    await sleep(500);
    const t95Gate = await ev(`(() => {
      const rawRe = /\\b(FRAME|SCOUT|DESIGN|ANALYZE|DRAFT|REVIEW|HUMAN_GATE|FINALIZE|step_started|step_finished|step_failed|gate_waiting|gate_decided|finding_created|run_finished|run_started|tool_called|artifact_created|untrusted|needs_evidence|cache_hit|overreach|human:anonymous)\\b/;
      const bodyText = document.body.innerText || '';
      const attrHits = [];
      document.querySelectorAll('[title],[aria-label],[aria-description],[aria-valuetext]').forEach((el) => {
        if (el.closest && el.closest('#exportPreview')) return;
        ['title', 'aria-label', 'aria-description', 'aria-valuetext'].forEach((a) => { const v = el.getAttribute(a); if (v && rawRe.test(v)) attrHits.push({ id: el.id, cls: el.className, a, v: v.slice(0, 80) }); });
      });
      const q = (id) => { const el = document.getElementById(id); return el ? String(el.textContent || '').replace(/\\s+/g, ' ').trim() : ''; };
      const t = (id) => { const el = document.getElementById(id); return el ? (el.getAttribute('title') || '') : ''; };
      return {
        rawHits: (bodyText.match(new RegExp(rawRe.source, 'g')) || []).slice(0, 10),
        attrHits: attrHits.slice(0, 10),
        oldTerms: (bodyText.match(/等你拍板|等待人工闸门/g) || []).slice(0, 10),
        oldCat: (bodyText.match(/无依据/g) || []).length, newCat: (bodyText.match(/需补证据/g) || []).length,
        statusChip: q('statusChip'), progressText: q('progressText'), stageNow: q('stageNow'),
        titles: { task: t('taskTitle'), stage: t('stageNow'), status: t('statusChip'), progress: t('progressText') },
        texts: { task: q('taskTitle'), stage: q('stageNow'), status: q('statusChip'), progress: q('progressText') },
        busy: { progress: document.getElementById('progressText').getAttribute('aria-busy'), stream: document.getElementById('stream').getAttribute('aria-busy') },
        ariaDup: (() => { const li = document.querySelector('#agentList .agent-row[data-role="conductor"]'); if (!li) return { al: '', txt: '' }; const b = li.querySelector('.agent-open'); const t = li.querySelector('.agent-action'); return { al: b ? (b.getAttribute('aria-label') || '') : '', txt: t ? (t.textContent || '').replace(/\\s+/g, ' ').trim() : '' }; })(),
        stageArias: Array.from(document.querySelectorAll('#stages .stage')).map((s) => s.getAttribute('aria-label') || '')
      };
    })()`);
    check('t95-1440-state-copy-consistent-and-enum-free',
      t95Gate.statusChip.includes('等待人工') && t95Gate.progressText.includes('等待人工') && t95Gate.stageNow.includes('等待人工') &&
      t95Gate.rawHits.length === 0 && t95Gate.attrHits.length === 0 && t95Gate.oldTerms.length === 0 &&
      t95Gate.stageArias.some((a) => a.includes('等待人工')) &&
      t95Gate.oldCat === 0 && t95Gate.newCat > 0 &&
      !/等待人工\s*·\s*等待人工/.test((t95Gate.ariaDup && t95Gate.ariaDup.al) || '') && !/等待人工\s*·\s*等待人工/.test((t95Gate.ariaDup && t95Gate.ariaDup.txt) || '') && /等待人工闸门 · 等待你处理 \d+ 项阻断/.test((t95Gate.ariaDup && t95Gate.ariaDup.al) || '') &&
      t95Gate.busy.progress === 'false' && t95Gate.busy.stream === 'false', t95Gate);
    check('t95-1440-long-title-full-tooltip-and-busy',
      t95BusySeen && t95Gate.texts.task.length > 20 && t95Gate.titles.task === t95Gate.texts.task &&
      t95Gate.titles.stage === t95Gate.texts.stage && t95Gate.titles.status === t95Gate.texts.status &&
      t95Gate.titles.progress === t95Gate.texts.progress && t95Gate.titles.task.endsWith('？'),
      { t95BusySeen, titles: t95Gate.titles, texts: t95Gate.texts });
    check('t93-suite-zero-errors', errors.length === 0 && external.length === 0, { errors: errors.slice(0, 5), external: external.slice(0, 5) });
  } catch (e) {
    check('t93-suite-exec', false, String(e && e.stack ? e.stack : e).slice(0, 1200));
  }
}


async function runT96Suite(cdp) {
  const errors = [];
  const external = [];
  const onConsole = (p) => { if (p.type === 'error') errors.push('console:' + String((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ') || '').slice(0, 200)); };
  const onException = (p) => errors.push('exception:' + String(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '').slice(0, 200));
  const onReq = (p) => { const u = String(p.request?.url || ''); if (!u.startsWith('file:') && !u.startsWith('data:')) external.push(u); };
  cdp.on('Runtime.consoleAPICalled', onConsole); cdp.on('Runtime.exceptionThrown', onException); cdp.on('Network.requestWillBeSent', onReq);
  const ev = async (expression) => { const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed'); return r.result?.value; };
  const openPage = async (w, h) => {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await sleep(150);
    await cdp.send('Page.navigate', { url: pathToFileURL(htmlPath).href });
    for (let i = 0; i < 100; i += 1) { if (await ev("Boolean(document.readyState === 'complete' && document.getElementById('welcomeCard'))")) break; await sleep(80); }
    await sleep(320);
    errors.length = 0; external.length = 0;
  };
  const waitFor = async (expr, desc, timeout = 20000) => { const t = Date.now(); while (Date.now() - t < timeout) { if (await ev(`Boolean(${expr})`)) return true; await sleep(80); } throw new Error(`t96 waitFor 超时：${desc}`); };
  const loadGate = async () => {
    await ev("document.getElementById('btnLoadDemo').click(); true");
    await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", '等待人工闸门', 30000);
    await sleep(420);
  };
  const solveBlockers = async (style, firstCheck) => {
    let guard = 0;
    let first = true;
    while (guard < 8) {
      guard += 1;
      const remaining = await ev("Array.from(document.querySelectorAll('[data-decision-for][data-decision-status=\"open\"][data-decision-severity=\"blocker\"]')).map((el) => el.getAttribute('data-decision-for'))");
      if (!remaining.length) return;
      const fid = remaining[0];
      const action = first ? (style === 'rewrite' ? 'rewrite' : (style === 'ignore' ? 'ignore' : 'accept')) : 'accept';
      await ev(`(() => { const b = document.querySelector('[data-gate-action="${action}"][data-finding="${fid}"]'); if (!b) return false; b.click(); return true; })()`);
      await sleep(200);
      if (action !== 'accept') {
        await ev(`(() => { const ta = document.getElementById('gateText'); if (!ta) return false; ta.value = 'T-96 人工决定测试：保留样本量与观察性局限，不推断因果。'; ta.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
        await waitFor("document.getElementById('gateConfirm') && !document.getElementById('gateConfirm').disabled", 'gate confirm enabled', 5000);
        await ev("document.getElementById('gateConfirm').click(); true");
      }
      await waitFor(`!document.querySelector('[data-decision-for="${fid}"][data-decision-status="open"][data-decision-severity="blocker"]')`, 'decision applied', 10000);
      if (first && firstCheck) firstCheck();
      first = false;
    }
  };
  try {
    // ===== 1) 768 欢迎：A-03 命令面板回焦 / A-09 状态 live / A-05 侧栏抽屉 inert =====
    await openPage(768, 1024);
    await ev("(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); return true; })()");
    await waitFor("!document.getElementById('harnessPalette').hidden", 'palette open', 3000);
    await sleep(140);
    const t96PalOpen = await ev(`(() => { const st = document.getElementById('hpStatus'); const input = document.getElementById('hpInput'); return { active: document.activeElement && document.activeElement.id, statusRole: st && st.getAttribute('role'), live: st && st.getAttribute('aria-live'), atomic: st && st.getAttribute('aria-atomic'), text: st && st.textContent, inert: document.getElementById('app').hasAttribute('inert') }; })()`);
    check('t96-palette-open-status', Boolean(t96PalOpen.active === 'hpInput' && t96PalOpen.statusRole === 'status' && t96PalOpen.live === 'polite' && t96PalOpen.atomic === 'true' && /^可用命令 \d+ 条$/.test(t96PalOpen.text || '') && t96PalOpen.inert), t96PalOpen);
    await ev("(() => { const i = document.getElementById('hpInput'); i.value = 'zzzz-no-cmd'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
    await sleep(120);
    const t96PalEmpty = await ev("(() => ({ status: document.getElementById('hpStatus').textContent, empty: document.querySelector('#hpList .hp-empty') ? document.querySelector('#hpList .hp-empty').textContent : '', ad: document.getElementById('hpInput').getAttribute('aria-activedescendant') }))()");
    check('t96-palette-empty-status', Boolean(t96PalEmpty.status === '没有匹配的命令' && t96PalEmpty.empty === '没有匹配的命令' && t96PalEmpty.ad === null), t96PalEmpty);
    await ev("document.getElementById('hpInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); true");
    await waitFor("document.getElementById('harnessPalette').hidden", 'palette closed', 3000);
    await sleep(120);
    const t96PalClose = await ev("({ active: document.activeElement && document.activeElement.id, inert: document.getElementById('app').hasAttribute('inert'), expanded: document.getElementById('btnHarnessCmd').getAttribute('aria-expanded') })");
    check('t96-palette-esc-focus-not-body', Boolean(t96PalClose.active === 'btnHarnessCmd' && !t96PalClose.inert && t96PalClose.expanded === 'false'), t96PalClose);

    await ev("document.getElementById('btnMobileAgents').click(); true"); await sleep(260);
    const t96SideOpen = await ev("(() => { const c = document.getElementById('center'); const sb = document.getElementById('sidebar'); return { open: sb.classList.contains('open'), focus: document.activeElement && document.activeElement.id, centerInert: c.hasAttribute('inert'), centerAria: c.getAttribute('aria-hidden'), ann: document.getElementById('routeAnnounce').textContent }; })()");
    check('t96-sidebar-drawer-inert', Boolean(t96SideOpen.open && t96SideOpen.focus === 'btnSideClose' && t96SideOpen.centerInert && t96SideOpen.centerAria === 'true' && t96SideOpen.ann.includes('已打开导航')), t96SideOpen);
    await ev("document.getElementById('btnSideClose').click(); true"); await sleep(260);
    const t96SideClose = await ev("(() => { const c = document.getElementById('center'); const sb = document.getElementById('sidebar'); return { open: sb.classList.contains('open'), focus: document.activeElement && document.activeElement.id, centerInert: c.hasAttribute('inert'), centerAria: c.getAttribute('aria-hidden'), ann: document.getElementById('routeAnnounce').textContent }; })()");
    check('t96-sidebar-drawer-close-clean', Boolean(!t96SideClose.open && t96SideClose.focus === 'btnMobileAgents' && !t96SideClose.centerInert && t96SideClose.centerAria === null && t96SideClose.ann.includes('已收起导航')), t96SideClose);

    // ===== 2) 1440 闸门：A-15 可访问名 / A-14 页签 roving / A-02 无自开 / A-06 对比度 / A-07 浅底 =====
    await openPage(1440, 900);
    await loadGate();
    // ===== T-99.2 W1-01 离线固定条同名文案与首 blocker 动作聚焦 =====
    const t992GateText = await ev(`(() => {
      const bar = document.querySelector('#alertSlot .gate-fixed-bar');
      const btn = bar ? bar.querySelector('.gfb-btn') : null;
      const openCount = document.querySelectorAll('#gateCard .gate-decision-item[data-decision-status="open"][data-decision-severity="blocker"]').length;
      return { exists: Boolean(bar && btn), tag: btn ? btn.tagName : null, type: btn ? btn.getAttribute('type') : null, text: btn ? btn.textContent.replace(/\s+/g, ' ').trim() : '', openCount, label: btn ? btn.getAttribute('data-w1-label') : null };
    })()`);
    await ev(`(() => { const s = document.getElementById('stream'); s.scrollTop = Math.max(0, s.scrollHeight - s.clientHeight); return true; })()`);
    await sleep(220);
    const t992GateClick = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const bar = document.querySelector('#alertSlot .gate-fixed-bar'); const btn = bar ? bar.querySelector('.gfb-btn') : null;
      if (!btn) return { clicked: false };
      const before = { away: bar.classList.contains('gfb-away') };
      btn.click(); await sleep(280);
      const a = document.activeElement; const stream = document.getElementById('stream'); const sr = stream.getBoundingClientRect();
      const item = document.querySelector('#gateCard .gate-decision-item[data-decision-status="open"][data-decision-severity="blocker"]');
      const ar = a ? a.getBoundingClientRect() : null;
      return { clicked: true, before, activeTag: a && a.tagName, activeAction: a && a.getAttribute && a.getAttribute('data-gate-action'), activeFinding: a && a.getAttribute && a.getAttribute('data-finding'), inFirstBlockerItem: Boolean(item && a && item.contains(a)), activeVisible: Boolean(ar && ar.width > 0 && ar.height > 0 && ar.bottom > sr.top && ar.top < sr.bottom), overflow: document.documentElement.scrollWidth - innerWidth };
    })()`);
    check('t992-offline-gate-bar-copy-focus-1440', Boolean(t992GateText.exists && t992GateText.tag === 'BUTTON' && t992GateText.type === 'button' && t992GateText.openCount >= 1 && t992GateText.text === ('待处理 ' + t992GateText.openCount + ' 项 · 去处理') && t992GateText.label === t992GateText.text && t992GateClick.clicked && ['accept', 'rewrite', 'ignore'].includes(t992GateClick.activeAction) && t992GateClick.inFirstBlockerItem && t992GateClick.activeVisible && t992GateClick.overflow <= 0), { t992GateText, t992GateClick });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: false });
    await sleep(260);
    const t992Gate320 = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const stream = document.getElementById('stream'); stream.scrollTop = Math.max(0, stream.scrollHeight - stream.clientHeight); await sleep(200);
      const bar = document.querySelector('#alertSlot .gate-fixed-bar'); const btn = bar ? bar.querySelector('.gfb-btn') : null;
      if (!btn) return { exists: false };
      const br = btn.getBoundingClientRect();
      const before = { away: bar.classList.contains('gfb-away'), barW: Math.round(bar.getBoundingClientRect().width), btnRight: Math.round(br.right), btnH: Math.round(br.height) };
      btn.click(); await sleep(280);
      const a = document.activeElement; const item = document.querySelector('#gateCard .gate-decision-item[data-decision-status="open"][data-decision-severity="blocker"]');
      const ar = a ? a.getBoundingClientRect() : null; const sr = stream.getBoundingClientRect();
      return { exists: true, text: btn.textContent.replace(/\s+/g, ' ').trim(), before, activeAction: a && a.getAttribute && a.getAttribute('data-gate-action'), inFirstBlockerItem: Boolean(item && a && item.contains(a)), activeVisible: Boolean(ar && ar.width > 0 && ar.height > 0 && ar.bottom > sr.top && ar.top < sr.bottom), overflow: document.documentElement.scrollWidth - innerWidth };
    })()`);
    check('t992-offline-gate-bar-copy-focus-320', Boolean(t992Gate320.exists && t992Gate320.text === ('待处理 ' + t992GateText.openCount + ' 项 · 去处理') && t992Gate320.before.btnRight <= 321 && t992Gate320.before.btnH >= 40 && !t992Gate320.before.away && ['accept', 'rewrite', 'ignore'].includes(t992Gate320.activeAction) && t992Gate320.inFirstBlockerItem && t992Gate320.activeVisible && t992Gate320.overflow <= 0), t992Gate320);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(220);
    // ===== T-99.3 W2-01 离线四页签一致 / 主张子视图 / 核验筛选与统一词表 =====
    const t993Offline = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      if (!document.getElementById('app').classList.contains('wb-open')) { document.getElementById('btnWbToggle').click(); await sleep(200); }
      document.getElementById('wbtab-evidence').click(); await sleep(900);
      const tabs = Array.from(document.querySelectorAll('#wbTabs [data-wb-tab]')).map((t) => ({ k: t.getAttribute('data-wb-tab'), label: Array.from(t.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim(), cnt: t.querySelector('.cnt') ? t.querySelector('.cnt').textContent : '' }));
      const evSub = document.getElementById('evtab-claims'); if (evSub) evSub.click(); await sleep(700);
      const subTabs = Array.from(document.querySelectorAll('[data-evidence-sub]')).map((t) => ({ k: t.getAttribute('data-evidence-sub'), text: t.textContent.replace(/\\s+/g, ' ').trim(), sel: t.getAttribute('aria-selected') }));
      const rows = Array.from(document.querySelectorAll('#evPanel .wb-claim[data-claim]'));
      const labels = Array.from(document.querySelectorAll('#evPanel .wb-claim[data-claim] .claim-flag')).map((b) => b.textContent.trim());
      const filter = document.getElementById('claimVerifyFilter');
      const opts = filter ? Array.from(filter.options).map((o) => ({ v: o.value, t: o.textContent })) : [];
      const count = document.getElementById('claimFilterCount');
      const allCount = rows.filter((r) => !r.hidden).length;
      const pick = opts.find((o) => o.v !== 'all' && /（[1-9]\\d*）/.test(o.t));
      let filtered = null;
      if (pick && filter) {
        filter.value = pick.v; filter.dispatchEvent(new Event('change', { bubbles: true })); await sleep(240);
        const vis = rows.filter((r) => !r.hidden);
        filtered = { pick: pick.v, option: pick.t, count: count ? count.textContent : '', visible: vis.length, matches: vis.every((r) => r.getAttribute('data-verify') === pick.v), resetHidden: document.getElementById('claimFilterReset') ? document.getElementById('claimFilterReset').hidden : null };
      }
      const zero = opts.find((o) => o.v !== 'all' && /（0）/.test(o.t));
      let empty = null;
      if (zero && filter) {
        filter.value = zero.v; filter.dispatchEvent(new Event('change', { bubbles: true })); await sleep(240);
        const es = document.getElementById('claimEmptyState');
        empty = { v: zero.v, hidden: es ? es.hidden : null, text: es ? es.textContent.replace(/\\s+/g, ' ').trim() : '', count: count ? count.textContent : '' };
        const rb = document.querySelector('[data-claim-reset]'); if (rb) rb.click(); await sleep(240);
      }
      const afterReset = rows.filter((r) => !r.hidden).length;
      const panelText = document.getElementById('wbPanel').innerText || '';
      const out = {
        tabs, subTabs, rows: rows.length, labels, opts, allCount, filtered, empty, afterReset,
        oldWords: /已支持|待核验|有依据|无依据|与证据矛盾/.test(panelText),
        rawEnum: /supported|weak|needs_evidence|unsupported|contradicted|not_checked/.test(panelText),
        storage: [localStorage.length, sessionStorage.length]
      };
      document.getElementById('btnWbClose').click(); await sleep(180);
      return out;
    })()`);
    check('t993-offline-four-tabs-claims-filter-unified', Boolean(
      t993Offline.tabs.map((t) => t.k).join(',') === 'artifacts,evidence,gate,trace' &&
      t993Offline.tabs.map((t) => t.label).join(',') === '产物,证据与主张,审稿闸门,运行轨迹' &&
      t993Offline.subTabs.map((t) => t.k).join(',') === 'claims,evidences' &&
      t993Offline.subTabs[0].text.startsWith('主张') && t993Offline.subTabs[1].text.startsWith('证据卡') &&
      t993Offline.rows > 0 && t993Offline.labels.length === t993Offline.rows &&
      t993Offline.labels.every((x) => ['已确认', '证据较弱', '需补证据', '不支持', '矛盾', '未核验'].includes(x)) &&
      ['全部（', '已确认（', '证据较弱（', '需补证据（', '不支持（', '矛盾（', '未核验（'].every((p) => t993Offline.opts.some((o) => o.t.startsWith(p))) &&
      t993Offline.allCount === t993Offline.rows && t993Offline.filtered && t993Offline.filtered.visible > 0 &&
      t993Offline.filtered.matches && new RegExp('显示 ' + t993Offline.filtered.visible + ' / \\d+ 条主张').test(t993Offline.filtered.count) &&
      t993Offline.filtered.resetHidden === false &&
      (t993Offline.opts.some((o) => o.v === 'not_checked' && /（0）/.test(o.t)) ? Boolean(t993Offline.empty && t993Offline.empty.hidden === false && t993Offline.empty.text.includes('没有匹配的主张') && t993Offline.empty.count.includes('显示 0 / ')) : true) &&
      t993Offline.afterReset === t993Offline.rows &&
      t993Offline.oldWords === false && t993Offline.rawEnum === false &&
      t993Offline.storage[0] === 0 && t993Offline.storage[1] === 0
    ), t993Offline);

    const t96NamesGate = await ev(`(() => {
      const ctrls = Array.from(document.querySelectorAll('#app button, #app a[href], #app [role="button"], #app [role="tab"], #app summary'));
      const vis = ctrls.filter((el) => { if (el.closest('[inert]') || el.closest('[hidden]') || el.disabled) return false; const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 || r.height > 0; });
      const name = (el) => String(el.getAttribute('aria-label') || el.textContent || '').replace(/\\s+/g, ' ').trim();
      const bad = []; const good = [];
      vis.forEach((el) => { const n = name(el); if (/(?:clm|fnd|ev)-\\d+/.test(n)) bad.push(n.slice(0, 60)); if (/审稿发现 \\d+|查看证据：主张 \\d+（\\d+ 张证据卡）|查看主张 \\d+（审稿发现 \\d+）/.test(n)) good.push(n.slice(0, 50)); });
      return { total: vis.length, bad: bad.slice(0, 10), good: good.slice(0, 8) };
    })()`);
    check('t96-a11y-names-no-internal-ids', Boolean(t96NamesGate.total > 20 && t96NamesGate.bad.length === 0 && t96NamesGate.good.length > 0), t96NamesGate);

    await ev("document.getElementById('btnWbToggle').click(); true"); await sleep(380);
    await ev("(() => { const g = document.getElementById('wbtab-gate'); if (g) g.click(); return true; })()"); await sleep(220);
    await ev("(() => { const e = document.getElementById('wbtab-evidence'); e.focus(); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); return true; })()"); await sleep(240);
    const t96Roving = await ev("(() => { const sel = document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]'); const act = document.activeElement; return { sel: sel && sel.getAttribute('data-wb-tab'), active: act && act.id, same: Boolean(sel && sel === act), gateTi: document.getElementById('wbtab-gate').getAttribute('tabindex'), evTi: document.getElementById('wbtab-evidence').getAttribute('tabindex'), labelledby: document.getElementById('wbPanel').getAttribute('aria-labelledby') }; })()");
    check('t96-tabs-roving-from-focused', Boolean(t96Roving.sel === 'gate' && t96Roving.active === 'wbtab-gate' && t96Roving.same && t96Roving.gateTi === '0' && t96Roving.evTi === '-1' && t96Roving.labelledby === 'wbtab-gate'), t96Roving);
    await ev("document.getElementById('btnWbClose').click(); true"); await sleep(340);

    let t96AutoOpen = null;
    await solveBlockers('rewrite', () => {
      t96AutoOpen = null;
    });
    // 第一次重写由 solveBlockers 完成，这里检查最终闸门完成且工作台保持关闭
    await waitFor("document.querySelector('#finalizeCard [data-export]') && !document.querySelector('#finalizeCard [data-export]').disabled", 'done export enabled', 20000);
    await sleep(420);
    const t96Done = await ev(`(() => {
      const app = document.getElementById('app'); const wb = document.getElementById('workbench'); const c = document.getElementById('center'); const sb = document.getElementById('sidebar');
      const contrast = (${CONTRAST_FN})();
      let tint = [];
      for (const el of document.querySelectorAll('body *')) {
        if (!String(el.textContent || '').trim()) continue;
        if (el.closest('.modal-backdrop, .scrim, .hp-backdrop')) continue;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
        const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) continue;
        const m = String(st.backgroundColor).match(/rgba?\\(([^)]+)\\)/); if (!m) continue;
        const p = m[1].split(/[,\\s/]+/).filter(Boolean).map(Number); if (p.length < 4) continue;
        const a = p[3]; if (a > 0.08 + 1e-6 && a < 0.999 && !((p[0] >= 250 && p[1] >= 250 && p[2] >= 250) || (p[0] <= 5 && p[1] <= 5 && p[2] <= 5))) tint.push({ cls: typeof el.className === 'string' ? el.className.slice(0, 32) : '', alpha: +a.toFixed(3) });
      }
      return { status: document.getElementById('statusChip').textContent.trim(), wbClosed: app.classList.contains('wb-closed'), wbOpen: wb.classList.contains('open'), bodyWb: document.body.classList.contains('harness-wb-open'), bodyOverlay: document.body.classList.contains('harness-t93-overlay-open'), centerInert: c.hasAttribute('inert'), centerAria: c.getAttribute('aria-hidden'), sbInert: sb.hasAttribute('inert'), contrast, tintCount: tint.length, tint: tint.slice(0, 6) };
    })()`);
    check('t96-a02-no-auto-open-workbench', Boolean(t96Done.wbClosed && !t96Done.wbOpen && !t96Done.bodyWb && !t96Done.bodyOverlay && !t96Done.centerInert && t96Done.centerAria === null && !t96Done.sbInert), t96Done);
    check('t96-done-contrast', Boolean(t96Done.contrast.violationCount === 0 && t96Done.contrast.minRatio >= 4.5), { minRatio: t96Done.contrast.minRatio, minText: t96Done.contrast.minText, violations: t96Done.contrast.violations });
    check('t96-done-tint-under-8', Boolean(t96Done.tintCount === 0), { count: t96Done.tintCount, sample: t96Done.tint });

    // ===== T-99.3 W2-02 离线导出弹窗预览/哈希语言与云端一致 =====
    await ev("(() => { const t = document.querySelector('#finalizeCard [data-export], #alertSlot [data-export]'); if (t) t.click(); return true; })()");
    await waitFor("!document.getElementById('exportModal').hidden", 't993 export modal', 5000);
    await sleep(260);
    const t993Export = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const btn = document.getElementById('btnTogglePreview');
      const before = { text: btn ? btn.textContent.trim() : '', aria: btn ? btn.getAttribute('aria-label') : '', expanded: btn ? btn.getAttribute('aria-expanded') : null };
      if (btn) btn.click(); await sleep(260);
      const box = document.getElementById('exportPreviewBox');
      const pre = box ? box.querySelector('pre') : null;
      const meta = box ? (box.querySelector('.preview-meta, .meta, [data-preview-meta]') || {}).textContent || '' : '';
      const btn2 = document.getElementById('btnTogglePreview');
      const rows = Array.from(document.querySelectorAll('#exportModal .manifest li')).map((li) => li.textContent.replace(/\\s+/g, ' ').trim());
      const out = { before, after: { text: btn2 ? btn2.textContent.trim() : '', aria: btn2 ? btn2.getAttribute('aria-label') : '', expanded: btn2 ? btn2.getAttribute('aria-expanded') : null }, boxHidden: box ? box.hidden : null, preChildren: pre ? pre.children.length : -1, preLen: pre ? pre.textContent.length : -1, boxText: box ? box.textContent.slice(0, 160) : '', rows, hashes: rows.filter((r) => /SHA-256 [0-9a-f]{64}/.test(r)).length, storage: [localStorage.length, sessionStorage.length] };
      const close = document.getElementById('btnCloseModal'); if (close) close.click(); await sleep(180);
      out.modalHidden = document.getElementById('exportModal').hidden;
      return out;
    })()`);
    check('t993-offline-export-preview-wording-hash', Boolean(
      t993Export.before.text === '预览研究档案（只读）' && t993Export.before.aria === '预览研究档案（只读）：research-dossier.md' && t993Export.before.expanded === 'false' &&
      t993Export.after.text === '收起研究档案预览' && t993Export.after.aria === '收起研究档案预览：research-dossier.md' && t993Export.after.expanded === 'true' &&
      t993Export.boxHidden === false && t993Export.preChildren === 0 && t993Export.preLen > 100 && /Markdown 原文预览（只读）/.test(t993Export.boxText) &&
      t993Export.rows.length >= 3 && t993Export.hashes >= 3 &&
      t993Export.storage[0] === 0 && t993Export.storage[1] === 0 && t993Export.modalHidden === true
    ), t993Export);

    // ===== T-99.4 W2-04 离线回放真实事件时间线 + [ / ] 多目标定位（只读/仅内存） =====
    const t994Offline = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      if (document.getElementById('app').classList.contains('wb-closed')) document.getElementById('btnWbToggle').click();
      await sleep(180);
      const art = document.getElementById('wbtab-artifacts'); if (art) art.click();
      await sleep(220);
      let toggle = document.querySelector('#wbReplayBox [data-t994-replay-toggle]');
      if (!toggle) { await sleep(320); toggle = document.querySelector('#wbReplayBox [data-t994-replay-toggle]'); }
      if (!toggle) return { hasToggle: false };
      toggle.click(); await sleep(360);
      const tl = document.querySelector('#wbReplayTimeline');
      const rows = tl ? Array.from(tl.querySelectorAll('.wbr-tl-item[data-replay-seq]')) : [];
      const traceCount = Number(((document.querySelector('#wbtab-trace .cnt') || {}).textContent || '0').replace(/[^0-9]/g, '')) || 0;
      const snap = { rows: rows.length, traceCount, seqsOk: rows.length > 0 && rows.every((x) => Number.isInteger(Number(x.getAttribute('data-replay-seq'))) && x.textContent.trim().length > 0), first: rows[0] ? rows[0].getAttribute('data-replay-seq') : null, emptyFake: Boolean(document.querySelector('#wbReplayDetailOffline .wbr-tl-empty')) };
      const press = (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
      press(']'); await sleep(320);
      const a1 = { ann: (document.getElementById('routeAnnounce') || {}).textContent || '', activeIsTrace: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('trace-item')), hl: document.querySelectorAll('#wbPanel .trace-item.is-crosslink-target').length };
      press(']'); await sleep(320);
      const a2 = { ann: (document.getElementById('routeAnnounce') || {}).textContent || '', activeEv: Boolean(document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-evidence-id')), hl: document.querySelectorAll('#wbPanel [data-evidence-id].is-crosslink-target').length };
      press(']'); await sleep(320);
      const a3 = { ann: (document.getElementById('routeAnnounce') || {}).textContent || '', activeClaim: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('wb-claim')), hl: document.querySelectorAll('#wbPanel .wb-claim.is-crosslink-target').length };
      press('['); await sleep(320);
      const a4 = { ann: (document.getElementById('routeAnnounce') || {}).textContent || '', activeEv: Boolean(document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-evidence-id')), hl: document.querySelectorAll('#wbPanel [data-evidence-id].is-crosslink-target').length };
      const inp = document.createElement('input'); inp.id = 't994tmp'; document.body.appendChild(inp); inp.focus();
      const annBefore = (document.getElementById('routeAnnounce') || {}).textContent || '';
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: ']', bubbles: true, cancelable: true }));
      const inputGuard = document.activeElement === inp && ((document.getElementById('routeAnnounce') || {}).textContent || '') === annBefore;
      inp.remove();
      const out = { hasToggle: true, snap, a1, a2, a3, a4, inputGuard, storage: [localStorage.length, sessionStorage.length] };
      const art2 = document.getElementById('wbtab-artifacts'); if (art2) art2.click();
      await sleep(120);
      return out;
    })()`);
    check('t994-offline-replay-timeline-bracket-targets', Boolean(
      t994Offline.hasToggle && t994Offline.snap.rows > 0 && t994Offline.snap.rows === t994Offline.snap.traceCount && t994Offline.snap.seqsOk && !t994Offline.snap.emptyFake &&
      /第 1 \/ 3 个回放目标/.test(t994Offline.a1.ann) && t994Offline.a1.activeIsTrace && t994Offline.a1.hl >= 1 &&
      /第 2 \/ 3 个回放目标/.test(t994Offline.a2.ann) && t994Offline.a2.activeEv && t994Offline.a2.hl >= 1 &&
      /第 3 \/ 3 个回放目标/.test(t994Offline.a3.ann) && t994Offline.a3.activeClaim && t994Offline.a3.hl >= 1 &&
      /第 2 \/ 3 个回放目标/.test(t994Offline.a4.ann) && t994Offline.a4.activeEv && t994Offline.a4.hl >= 1 &&
      t994Offline.inputGuard && t994Offline.storage[0] === 0 && t994Offline.storage[1] === 0
    ), t994Offline);

    // ===== 3) 1024 / 768 / 320：决定后工作台不自开 + 导出弹窗关闭回触发按钮（A-02 AC-23） =====
    for (const [w, h, style] of [[1024, 768, 'rewrite'], [768, 1024, 'ignore'], [320, 720, 'accept']]) {
      await openPage(w, h);
      await loadGate();
      await solveBlockers(style);
      await waitFor("document.querySelector('#finalizeCard [data-export]') && !document.querySelector('#finalizeCard [data-export]').disabled", 'done export enabled ' + w, 20000);
      await sleep(360);
      const state = await ev("(() => { const app = document.getElementById('app'); const wb = document.getElementById('workbench'); const c = document.getElementById('center'); const sb = document.getElementById('sidebar'); return { wbClosed: app.classList.contains('wb-closed'), wbOpen: wb.classList.contains('open'), bodyWb: document.body.classList.contains('harness-wb-open'), bodyOverlay: document.body.classList.contains('harness-t93-overlay-open'), centerInert: c.hasAttribute('inert'), centerAria: c.getAttribute('aria-hidden'), sbInert: sb.hasAttribute('inert'), overflow: document.documentElement.scrollWidth - window.innerWidth }; })()");
      const afterState = Boolean(state.wbClosed && !state.wbOpen && !state.bodyWb && !state.bodyOverlay && !state.centerInert && state.centerAria === null && (w <= 1023 ? state.sbInert : !state.sbInert) && state.overflow <= 0);
      // 打开导出弹窗 → Esc 关闭 → 焦点回触发按钮（不落 body）
      const expFlow = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const trigger = document.querySelector('#finalizeCard [data-export], #alertSlot [data-export]');
        if (!trigger) return { has: false };
        const triggerKind = trigger.getAttribute('data-export');
        const triggerAria = trigger.getAttribute('aria-label');
        trigger.focus(); trigger.click();
        for (let i = 0; i < 40; i += 1) { if (!document.getElementById('exportModal').hidden) break; await sleep(60); }
        await sleep(220);
        const opened = { hidden: document.getElementById('exportModal').hidden, active: document.activeElement && document.activeElement.id, appInert: document.getElementById('app').hasAttribute('inert') };
        const gateMsg = Boolean(document.getElementById('gateAnnouncement') && document.getElementById('gateAnnouncement').textContent);
        if (!opened.hidden) { (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); }
        for (let i = 0; i < 40; i += 1) { if (document.getElementById('exportModal').hidden) break; await sleep(60); }
        await sleep(280);
        const a = document.activeElement;
        const equivalent = Boolean(a && a.tagName === 'BUTTON' && ((a.getAttribute('data-export') && a.getAttribute('data-export') === triggerKind) || (a.getAttribute('aria-label') && a.getAttribute('aria-label') === triggerAria)));
        const closed = { hidden: document.getElementById('exportModal').hidden, activeId: a && a.id, activeAria: a && a.getAttribute && a.getAttribute('aria-label'), activeTag: a && a.tagName, isTrigger: a === trigger || equivalent, isBody: a === document.body || a === document.documentElement, appInert: document.getElementById('app').hasAttribute('inert') };
        return { has: true, opened, closed, gateMsg };
      })()`);
      check(`t96-a02-no-auto-open-${w}`, afterState, state);
      check(`t96-a02-export-close-focus-${w}`, Boolean(expFlow.has && expFlow.opened.hidden === false && expFlow.opened.appInert && expFlow.closed.hidden && expFlow.closed.isTrigger && !expFlow.closed.isBody && !expFlow.closed.appInert), expFlow);
      check(`t96-zero-errors-${w}`, errors.length === 0 && external.length === 0, { errors: errors.slice(0, 4), external: external.slice(0, 4) });
    }
    // ===== T-99.1 键盘优先与命令面板深化（离线） =====
    await openPage(1440, 900);
    const t991Help = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const btn = document.getElementById('btnNew'); btn.focus();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true, bubbles: true, cancelable: true }));
      await sleep(140);
      const help = document.getElementById('harnessHelp'); const dlg = help && help.querySelector('.hp-dialog');
      const rows = help ? Array.from(help.querySelectorAll('.help-row')).map((r) => r.textContent.replace(/\s+/g, ' ').trim()) : [];
      const open = Boolean(help && !help.hidden); const text = help ? help.textContent : '';
      const props = { role: dlg && dlg.getAttribute('role'), modal: dlg && dlg.getAttribute('aria-modal'), labelled: dlg && dlg.getAttribute('aria-labelledby'), described: dlg && dlg.getAttribute('aria-describedby'), focus: document.activeElement && document.activeElement.id, inert: document.getElementById('app').hasAttribute('inert'), ariaHidden: document.getElementById('app').getAttribute('aria-hidden'), rows, text };
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await sleep(100);
      const closed = { hidden: help.hidden, focus: document.activeElement && document.activeElement.id, inert: document.getElementById('app').hasAttribute('inert'), ariaHidden: document.getElementById('app').getAttribute('aria-hidden'), storage: [localStorage.length, sessionStorage.length] };
      const q = document.getElementById('questionInput'); const old = q.value; q.value = ''; q.focus();
      q.dispatchEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true, bubbles: true, cancelable: true })); await sleep(110);
      const editableBlocked = help.hidden; q.value = old;
      return { open, props, closed, editableBlocked };
    })()`);
    check('t991-offline-help-overlay', Boolean(t991Help.open && t991Help.props.role === 'dialog' && t991Help.props.modal === 'true' && t991Help.props.labelled === 'harnessHelpTitle' && t991Help.props.described === 'harnessHelpDesc' && t991Help.props.focus === 'harnessHelpClose' && t991Help.props.inert && t991Help.props.ariaHidden === 'true' && t991Help.props.rows.length >= 7 && ['⌘K','Ctrl K','/','Enter','Shift+Enter','Ctrl/⌘+Enter','Esc','Tab','?','↑','↓','←','→','Home','End'].every((k) => t991Help.props.text.includes(k)) && t991Help.closed.hidden && t991Help.closed.focus === 'btnNew' && !t991Help.closed.inert && t991Help.closed.ariaHidden === null && t991Help.closed.storage[0] === 0 && t991Help.closed.storage[1] === 0 && t991Help.editableBlocked), t991Help);

    const t991Slash = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const q = document.getElementById('questionInput'); const pal = document.getElementById('harnessPalette'); const inp = document.getElementById('hpInput');
      q.value = ''; q.focus(); const ev1 = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }); const slashReturn = q.dispatchEvent(ev1); await sleep(120);
      const opened = Boolean(pal && !pal.hidden); const slashVal = inp.value;
      const labels = Array.from(document.querySelectorAll('#hpList .hp-item-label')).map((e) => e.textContent);
      const disabledCount = document.querySelectorAll('#hpList .hp-item.is-disabled').length; const reasons = Array.from(document.querySelectorAll('#hpList .hp-reason')).map((e) => e.textContent); const kbds = Array.from(document.querySelectorAll('#hpList .hp-kbd')).map((e) => e.textContent);
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(80);
      q.value = 'abc'; q.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })); await sleep(70); const nonEmptyBlocked = pal.hidden;
      q.value = ''; q.dispatchEvent(new KeyboardEvent('keydown', { key: '/', shiftKey: true, bubbles: true, cancelable: true })); await sleep(70); const shiftBlocked = pal.hidden;
      try { q.dispatchEvent(new KeyboardEvent('keydown', { key: '/', isComposing: true, bubbles: true, cancelable: true })); } catch (e) { /* ignore */ } await sleep(70); const compBlocked = pal.hidden;
      q.value = '';
      document.getElementById('btnHarnessCmd').click(); await sleep(100);
      inp.value = '/聚焦'; inp.dispatchEvent(new Event('input', { bubbles: true })); await sleep(80);
      const slashFilter = Array.from(document.querySelectorAll('#hpList .hp-item-label')).map((e) => e.textContent);
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(110);
      const afterExecFocus = document.activeElement && document.activeElement.id;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); await sleep(100);
      const groups = Array.from(document.querySelectorAll('#hpList .hp-group')).map((e) => e.textContent); const firstLabel = (document.querySelector('#hpList .hp-item-label') || {}).textContent || '';
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(70);
      return { opened, slashVal, slashPrevented: !slashReturn, labels, disabledCount, reasons, kbds, nonEmptyBlocked, shiftBlocked, compBlocked, slashFilter, afterExecFocus, groups, firstLabel, storage: [localStorage.length, sessionStorage.length] };
    })()`);
    check('t991-offline-slash-disabled-recent', Boolean(t991Slash.opened && t991Slash.slashVal === '/' && t991Slash.slashPrevented && t991Slash.labels.length === 20 && t991Slash.disabledCount >= 4 && t991Slash.reasons.length === t991Slash.disabledCount && t991Slash.reasons.every((x) => x.startsWith('不可用：')) && t991Slash.kbds.includes('Enter') && t991Slash.kbds.includes('Esc') && t991Slash.kbds.includes('?') && t991Slash.nonEmptyBlocked && t991Slash.shiftBlocked && t991Slash.compBlocked && t991Slash.slashFilter.length === 1 && t991Slash.slashFilter[0].includes('聚焦') && t991Slash.afterExecFocus === 'questionInput' && t991Slash.groups.includes('最近使用') && t991Slash.firstLabel.includes('聚焦') && t991Slash.storage[0] === 0 && t991Slash.storage[1] === 0), t991Slash);

    // 运行中 Esc 仅暂停演示展示（不重置、不丢状态）；恢复后到闸门测 Ctrl/⌘+Enter
    await openPage(1440, 900);
    const t991Enter = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const q = document.getElementById('questionInput');
      q.focus();
      const shiftEv = new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }); const shiftRet = q.dispatchEvent(shiftEv);
      return { shiftPrevented: !shiftRet, shiftOk: shiftEv.defaultPrevented === false };
    })()`);
    await ev("document.getElementById('btnLoadDemo').click(); true");
    await waitFor("document.getElementById('btnPause') && !document.getElementById('btnPause').disabled", 'offline demo running', 8000);
    const t991Esc = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const before = { status: document.getElementById('statusChip').textContent.trim(), progress: document.getElementById('progressText').textContent.trim(), btnText: document.getElementById('btnRun').textContent.trim() };
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await sleep(120);
      const after = { status: document.getElementById('statusChip').textContent.trim(), progress: document.getElementById('progressText').textContent.trim(), pauseDisabled: document.getElementById('btnPause').disabled, runText: document.getElementById('btnRun').textContent.trim(), toast: document.getElementById('toast').textContent.trim(), storage: [localStorage.length, sessionStorage.length] };
      return { before, after };
    })()`);
    check('t991-offline-esc-pause-running', Boolean(t991Enter.shiftOk && !t991Enter.shiftPrevented && /已暂停/.test(t991Esc.after.status) && t991Esc.after.pauseDisabled === true && /继续/.test(t991Esc.after.runText) && t991Esc.after.progress !== '' && t991Esc.after.storage[0] === 0 && t991Esc.after.storage[1] === 0), { t991Enter, t991Esc });

    await ev("document.getElementById('btnRun').click(); true");
    await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", '等待人工闸门', 30000);
    await sleep(300);
    const t991Gate = await ev(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const action = document.querySelector('[data-gate-action="rewrite"]:not(:disabled), [data-gate-action="ignore"]:not(:disabled)');
      if (!action) return { hasAction: false };
      action.click(); await sleep(180);
      const ta = document.getElementById('gateText'); const btn = document.getElementById('gateConfirm');
      if (!ta || !btn) return { hasAction: true, hasForm: false };
      ta.value = 'T-99.1 Ctrl+Enter 键盘确认覆盖理由：保留观察性局限。';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      await sleep(120);
      let clicks = 0; const oldClick = btn.click; btn.click = function () { clicks += 1; };
      ta.focus();
      const kEv = new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true });
      const ret = ta.dispatchEvent(kEv);
      btn.click = oldClick;
      return { hasAction: true, hasForm: true, clicks, prevented: !ret, enabled: !btn.disabled, storage: [localStorage.length, sessionStorage.length] };
    })()`);
    check('t991-offline-gate-ctrl-enter', Boolean(t991Gate.hasAction && t991Gate.hasForm && t991Gate.enabled && t991Gate.clicks === 1 && t991Gate.prevented && t991Gate.storage[0] === 0 && t991Gate.storage[1] === 0), t991Gate);

  } catch (e) {
    check('t96-suite-exec', false, String(e && e.stack ? e.stack : e).slice(0, 1200));
  }
}

async function main() {
  const browser = findBrowser();
  const profileDir = mkdtempSync(join(tmpdir(), 'harness-ui-'));
  const proc = spawn(browser, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=0', '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-sync', `--user-data-dir=${profileDir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let cdp;
  try {
    const portFile = join(profileDir, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(portFile)) { if (Date.now() - t0 > 20000) throw new Error('Chrome 启动超时'); await sleep(50); }
    const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${Number(port)}${wsPath}`);
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const rawSend = cdp.send.bind(cdp);
    cdp.send = (method, params = {}) => rawSend(method, params, sessionId);
    await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable');
    // T-101：首屏 CLS 观测（含惰性壳→真实 app 渲染替换），目标 ≤0.001。
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__t101Cls=0;try{new PerformanceObserver(function(l){for(const e of l.getEntries())if(!e.hadRecentInput)window.__t101Cls+=e.value;}).observe({type:'layout-shift',buffered:true});}catch(e){}" });
    const results = [];
    results.push(await runViewport(cdp, null, { id: '1440x900', w: 1440, h: 900 }, { flow: true, fullFlow: true }));
    results.push(await runViewport(cdp, null, { id: '1920x1080', w: 1920, h: 1080 }, { flow: true }));
    results.push(await runViewport(cdp, null, { id: '844x390', w: 844, h: 390 }, { flow: true, quick: true }));
    results.push(await runViewport(cdp, null, { id: '320x568', w: 320, h: 568 }, { flow: true }));
    results.push(await runViewport(cdp, null, { id: '1280x800', w: 1280, h: 800 }, { flow: true, wbAtGate: true }));
    results.push(await runViewport(cdp, null, { id: '1180x800', w: 1180, h: 800 }, { flow: true, wbAtGate: true, wbAtIdle: true }));
    results.push(await runViewport(cdp, null, { id: '1366x768', w: 1366, h: 768 }, { flow: true, wbAtGate: true }));
    results.push(await runViewport(cdp, null, { id: '1024x768', w: 1024, h: 768 }, { flow: true, wbAtGate: true, wbAtIdle: true }));
    results.push(await runViewport(cdp, null, { id: '768x1024', w: 768, h: 1024 }, { flow: true, fullFlow: true }));
    results.push(await runViewport(cdp, null, { id: '320x720', w: 320, h: 720 }, { flow: true }));
    details.results = results;
    for (const r of results) {
      check(`no-errors:${r.id}`, r.errors.length === 0, r.errors);
      check(`no-external:${r.id}`, r.external.length === 0, r.external);
      check(`no-overflow:${r.id}`, r.metrics.overflowDoc <= 0 && r.metrics.overflowBody <= 0, { doc: r.metrics.overflowDoc, body: r.metrics.overflowBody });
      check(`contrast:${r.id}`, r.metrics.contrast.violationCount === 0, { minRatio: r.metrics.contrast.minRatio, minText: r.metrics.contrast.minText, violations: r.metrics.contrast.violations });
      check(`welcome-visible:${r.id}`, r.metrics.welcomeVisible && r.metrics.entries.length === 2 && r.metrics.entries.every((e) => e.visible), r.metrics.entries);
      check(`welcome-command-deck:${r.id}`, r.metrics.welcomeEyebrow && /^阶段 0\/7 · 待运行$/.test(r.metrics.stageNow), { eyebrow: r.metrics.welcomeEyebrow, stageNow: r.metrics.stageNow });
      check(`stage-readout-not-clipped:${r.id}`, r.metrics.stageNowClipped === false, { clipped: r.metrics.stageNowClipped, stageNow: r.metrics.stageNow });
      if (r.metrics.gate) check(`gate-contrast:${r.id}`, r.metrics.gate.contrast.violationCount === 0, { violations: r.metrics.gate.contrast.violations, minRatio: r.metrics.gate.contrast.minRatio });
      check(`no-old-name:${r.id}`, !r.metrics.oldName, r.metrics.oldName);
      check(`palette-close-align:${r.id}`, Boolean(r.metrics.paletteAlign?.has && r.metrics.paletteAlign.rightGap <= 24 && r.metrics.paletteAlign.closeInRightHalf), r.metrics.paletteAlign);
      if (r.metrics.touch && /^(320|768|1024)x/.test(r.id)) check(`touch40-welcome:${r.id}`, r.metrics.touch.count === 0, r.metrics.touch);
      const vz = r.metrics.visual;
      const desk = !/^(320|768|844|1024)/.test(r.id);
      check(`visual-v3:${r.id}`, Boolean(vz && vz.body.fs >= 13 && vz.body.fs <= 14 && vz.body.lhRatio >= 1.4 && vz.body.lhRatio <= 1.5 && !vz.body.ff.includes('Times') && vz.body.fvn === 'tabular-nums' && vz.gradientCount === 0 && vz.shadowCount === 0 && vz.radiusOver === 0 && vz.emoji.length === 0 && vz.smallCount === 0 && vz.title && parseFloat(vz.title.fs) >= 20 && parseFloat(vz.title.fs) <= 24 && vz.welcome && (parseFloat(vz.welcome.pad) <= 20) && vz.welcome.primaryCount === 1 && vz.welcome.shadow === 'none' && parseFloat(vz.welcome.radius) <= 10 && vz.prim.length > 0 && vz.prim.every((b) => b.bg === 'rgb(24, 24, 27)' && b.color === 'rgb(255, 255, 255)' && b.bgi === 'none' && b.sh === 'none' && (desk ? (b.h === 32 || b.h === 36) : b.h >= 40)) && (desk ? vz.btnHeights.every((b) => b.h === 32 || b.h === 36) : vz.btnHeights.every((b) => b.h >= 40))) && vz.heavy.length === 0 && vz.demoLabelClip === false && (/^(320|768)/.test(r.id) ? vz.entryCols === 1 : vz.entryCols === 2) && (!/^320/.test(r.id) || vz.topbarH <= 56), vz);
      if (r.metrics.touchGate && /^(320|768|1024)x/.test(r.id)) check(`touch40-gate:${r.id}`, r.metrics.touchGate.count === 0, r.metrics.touchGate);
    }
    const metricsById = (id) => results.find((r) => r.id === id).metrics;
    const v1440 = metricsById('1440x900'); const v1920 = metricsById('1920x1080'); const v844 = metricsById('844x390'); const v320s = metricsById('320x568'); const v1280 = metricsById('1280x800'); const v1366 = metricsById('1366x768');
    const v1180 = metricsById('1180x800'); const v1024 = metricsById('1024x768'); const v768 = metricsById('768x1024'); const v320 = metricsById('320x720');
    check('t100-offline-lazy-init-once-no-dup', Boolean(v1440.lazy && v1440.lazy.ready && v1440.lazy.loads === 1 && v1440.lazy.paletteCount === 1 && v1440.lazy.helpCount === 1 && v1440.lazy.blockRetained && v1440.lazy.storage[0] === 0 && v1440.lazy.storage[1] === 0), v1440.lazy);
    check('t101-offline-cls-stable', results.every((r) => typeof r.metrics.cls === 'number' && r.metrics.cls <= 0.001), Object.fromEntries(results.map((r) => [r.id, r.metrics.cls])));
    check('1280-gate-board', Boolean(v1280.gate?.gateBoardVisible && v1280.gate.cols.length === 3 && v1280.gate.contrast.violationCount === 0), { cols: v1280.gate?.cols?.length, first: v1280.gate?.firstActionDistance });
    check('1366-gate-board', Boolean(v1366.gate?.gateBoardVisible && v1366.gate.cols.length === 3 && v1366.gate.contrast.violationCount === 0), { cols: v1366.gate?.cols?.length, first: v1366.gate?.firstActionDistance });
    check('1440-flow-gate-export', Boolean(v1440.gate?.gateBoardVisible && v1440.gate.cols.length === 3 && v1440.gate.contrast.violationCount === 0 && v1440.workbench?.hasMatrix && v1440.workbench?.rows === 12 && v1440.workbench?.cols >= 6 && v1440.export?.modalOpen && v1440.export?.hasPreviewToggle && v1440.export?.files >= 3), { gate: v1440.gate && { cols: v1440.gate.cols, firstActionDistance: v1440.gate.firstActionDistance }, workbench: v1440.workbench, export: v1440.export });
    check('1440-command-palette', Boolean(v1440.palette?.opened && v1440.palette?.optionsBefore >= 5 && v1440.palette?.groupsBefore >= 3 && (v1440.palette?.listFits || v1440.palette?.listScrollable) && v1440.palette?.groupsFiltered === 0 && v1440.palette?.hitsFiltered >= 1 && v1440.palette?.filteredCount === 1 && v1440.palette?.label.includes('聚焦') && v1440.palette?.afterRun && v1440.palette?.reopened && v1440.palette?.closedByEsc), v1440.palette);
    check('1440-quick-profile-dark-charts', Boolean(v1440.quick?.hasResult && v1440.quick?.charts >= 2 && v1440.quick?.svgTextCount > 0 && v1440.quick?.darkText === v1440.quick?.svgTextCount && v1440.quick?.modalWidth >= 600 && v1440.quick?.closed), v1440.quick);
    check('1440-quick-profile-contrast', Boolean(v1440.quick?.contrast?.violationCount === 0), v1440.quick?.contrast);
    check('1440-export-modal-contrast', Boolean(v1440.export?.contrast?.violationCount === 0), v1440.export?.contrast);
    check('1440-paused-readout-and-toast', Boolean(v1440.paused?.phase.includes('已暂停') && /^阶段 2\/7 · 证据侦察 · 已暂停$/.test(v1440.paused?.now || '') && v1440.paused?.toastVisible && v1440.paused?.toastAbove >= 0 && v1440.paused?.afterReset.includes('待运行')), v1440.paused);
    check('1440-stage-focus-readout', Boolean(/^阶段 6\/7 · 审稿 · 等待人工$/.test(v1440.gate?.stageNow || '')), { stageNow: v1440.gate?.stageNow });
    check('1440-gate-dedupe', Boolean(v1440.gate?.gateBar?.exists && v1440.gate?.gateBar?.summaryVisible && v1440.gate?.gateBar?.barVisible === false), v1440.gate?.gateBar);
    check('1440-gate-palette-command', Boolean(v1440.gateCmd?.hasGate && v1440.gateCmd?.count >= 4 && v1440.gateCmd?.filtered?.some((l) => l.includes('处理人工闸门')) && v1440.gateCmd?.filtered?.[0]?.includes('处理人工闸门') && v1440.gateCmd?.hitsGate >= 2 && v1440.gateCmd?.hintHit?.includes('闸门') && v1440.gateCmd?.closed), v1440.gateCmd);
    check('1440-artifact-icons-single-line', Boolean(v1440.artIcons?.count >= 7 && v1440.artIcons?.bad === 0), v1440.artIcons && { count: v1440.artIcons.count, bad: v1440.artIcons.bad, sample: v1440.artIcons.items.slice(0, 3) });
    check('1440-dossier-charts-fit', Boolean(v1440.quick?.charts >= 2 && v1440.quick?.chartScrollers >= 2 && v1440.quick?.chartOverflow === 0 && v1440.quick?.chartMarginLeft === '0px' && v1440.export?.chartScrollers >= 2 && v1440.export?.chartOverflow === 0), { quick: { charts: v1440.quick?.charts, scrollers: v1440.quick?.chartScrollers, overflow: v1440.quick?.chartOverflow, marginLeft: v1440.quick?.chartMarginLeft, modalWidth: v1440.quick?.modalWidth }, export: { scrollers: v1440.export?.chartScrollers, overflow: v1440.export?.chartOverflow, modalWidth: v1440.export?.modalWidth } });
    check('1440-gate-summary-covers-board', Boolean(v1440.gate?.boardW > 0 && v1440.gate?.summaryW >= v1440.gate?.boardW), { summaryW: v1440.gate?.summaryW, boardW: v1440.gate?.boardW });
    check('1920-gate-measure-capped', Boolean(v1920.gate?.gateBoardVisible && v1920.gate?.cols?.length === 3 && v1920.gate?.summaryW >= 1136 && v1920.gate?.summaryW <= 1142 && v1920.gate?.boardW >= 1066 && v1920.gate?.boardW <= 1082 && v1920.gate.cols.every((c) => c.w >= 330 && c.w <= 370) && v1920.overflowDoc <= 0), { summaryW: v1920.gate?.summaryW, boardW: v1920.gate?.boardW, cols: v1920.gate?.cols, overflowDoc: v1920.overflowDoc });
    check('844x390-landscape-compact', Boolean(v844.chrome?.stream >= 200 && v844.chrome?.composer <= 70 && v844.chrome?.gateRail === 0 && v844.chrome?.inlineControls && v844.gateChrome?.stream >= 160 && v844.gateChrome?.composer <= 70 && v844.gateChrome?.sumPos === 'static' && v844.gateChrome?.inlineControls && v844.overflowDoc <= 0), { idle: v844.chrome, gate: v844.gateChrome, overflowDoc: v844.overflowDoc });
    check('844x390-quick-footer-sticky', Boolean(v844.quick?.hasResult && v844.quick?.charts >= 2 && v844.quick?.chartOverflow === 0 && v844.quick?.headSticky === 'sticky' && v844.quick?.closeVisible && v844.quick?.footSticky === 'sticky' && v844.quick?.footInView && v844.quick?.modalSh > v844.quick?.modalCh && v844.quick?.formFoot?.sticky === 'sticky' && v844.quick?.formFoot?.inView && v844.quick?.formFoot?.modalSh > v844.quick?.formFoot?.modalCh && v844.quick?.closed), { hasResult: v844.quick?.hasResult, charts: v844.quick?.charts, chartOverflow: v844.quick?.chartOverflow, headSticky: v844.quick?.headSticky, closeVisible: v844.quick?.closeVisible, footSticky: v844.quick?.footSticky, footInView: v844.quick?.footInView, modalCh: v844.quick?.modalCh, modalSh: v844.quick?.modalSh, formFoot: v844.quick?.formFoot, closed: v844.quick?.closed });
    check('320x568-portrait-compact', Boolean(v320s.chrome?.stream >= 300 && v320s.chrome?.composer <= 115 && v320s.chrome?.gateRail === 0 && v320s.gateChrome?.stream >= 240 && v320s.gateChrome?.composer <= 115 && v320s.gateChrome?.sumPos === 'static' && v320s.overflowDoc <= 0), { idle: v320s.chrome, gate: v320s.gateChrome, overflowDoc: v320s.overflowDoc });
    check('stage-rail-responsive', Boolean(v1440.stageRail?.count === 7 && v1440.stageRail?.namesVisible === 7 && v320.stageRail?.count === 7 && v320.stageRail?.namesVisible === 0 && v320.stageRail?.scrollW <= v320.stageRail?.clientW + 2 && v320.stageRail?.dotsMinW >= 24), { v1440: v1440.stageRail, v320: v320.stageRail });
    check('1024-gate-workbench-compact', Boolean(v1024.gateWb?.wbVisible && v1024.gateWb?.topbarSw <= v1024.gateWb?.topbarCw + 1 && v1024.gateWb?.titleW >= 40 && v1024.gateWb?.sumSH <= v1024.gateWb?.sumCH + 1 && v1024.gateWb?.snTextClip === false && v1024.gateWb?.namesVisible === 7 && v1024.gateWb?.envVisible === true && v1024.gateWb?.overflowDoc <= 0), v1024.gateWb);
    check('1024-workbench-width-clamp', Boolean(v1024.gateWbMax?.centerW >= 780 && v1024.gateWbMax?.wbW <= 360 && v1024.gateWbMax?.topbarSw <= v1024.gateWbMax?.topbarCw + 1 && v1024.gateWbMax?.titleW >= 40 && v1024.gateWbMax?.envVisible === true && v1024.gateWbMax?.namesVisible === 7 && v1024.gateWbMax?.overflowDoc <= 0), v1024.gateWbMax);
    check('1366-workbench-max-compact', Boolean(v1366.gateWbMax?.wbW >= 560 && v1366.gateWbMax?.centerW >= 540 && v1366.gateWbMax?.topbarSw <= v1366.gateWbMax?.topbarCw + 1 && v1366.gateWbMax?.titleW >= 40 && v1366.gateWbMax?.envVisible === false && v1366.gateWbMax?.sumSH <= v1366.gateWbMax?.sumCH + 1 && v1366.gateWbMax?.namesVisible === 0 && v1366.gateWbMax?.overflowDoc <= 0), v1366.gateWbMax);
    check('1024-idle-welcome-stack', Boolean(v1024.idleWb?.cols === 2 && v1024.idleWb?.btnHeights?.length === 2 && v1024.idleWb?.maxBtnH <= 140 && v1024.idleWb?.overflowDoc <= 0), v1024.idleWb);
    check('1180-welcome-single-col', Boolean(v1180.idleWb?.cols === 2 && v1180.idleWb?.btnHeights?.length === 2 && v1180.idleWb?.maxBtnH <= 100 && v1180.idleWb?.overflowDoc <= 0), v1180.idleWb);
    check('1180-gate-rail-compact', Boolean(v1180.gateWb?.wbVisible && v1180.gateWb?.namesVisible === 7 && v1180.gateWb?.envVisible === true && v1180.gateWb?.titleW >= 280 && v1180.gateWb?.topbarSw <= v1180.gateWb?.topbarCw + 1 && v1180.gateWb?.sumSH <= v1180.gateWb?.sumCH + 1 && v1180.gateWb?.snTextClip === false && v1180.gateWb?.boardCols === 2 && v1180.gateWb?.overflowDoc <= 0), v1180.gateWb);
    check('1280-workbench-rail-compact', Boolean(v1280.gateWb?.wbVisible && v1280.gateWb?.namesVisible === 0 && v1280.gateWb?.envVisible === false && v1280.gateWb?.titleW >= 380 && v1280.gateWb?.topbarSw <= v1280.gateWb?.topbarCw + 1 && v1280.gateWb?.sumSH <= v1280.gateWb?.sumCH + 1 && v1280.gateWb?.overflowDoc <= 0), v1280.gateWb);
    check('1366-gate-rail-names', Boolean(v1366.gateWb?.namesVisible === 7 && v1366.gateWb?.envVisible === true && v1366.gateWb?.titleW >= 300 && v1366.gateWb?.snTextClip === false), { namesVisible: v1366.gateWb?.namesVisible, snTextClip: v1366.gateWb?.snTextClip, envVisible: v1366.gateWb?.envVisible, titleW: v1366.gateWb?.titleW });
    check('gate-finding-severity-dedup', Boolean(v1440.gate?.dupOpen?.count >= 3 && v1440.gate?.dupOpen?.visible === 0 && v1440.gate?.dupOpen?.textKept === true && v1024.gateWbFc?.count >= 3 && v1024.gateWbFc?.visible === 0 && v1024.gateWbFc?.textKept === true), { gate: v1440.gate?.dupOpen, wb: v1024.gateWbFc });
    check('1024-gate-workbench-single-col', Boolean(v1024.gateWb?.boardCols === 2 && v1024.gateWb?.boardW >= 600 && v1024.gateWb?.colW?.length === 3 && v1024.gateWb.colW[0] >= 300 && v1024.gateWb.colW[1] >= 300 && v1024.gateWb.colW[2] >= v1024.gateWb.colW[0] * 2 && v1024.gateWbMax?.boardCols === 2 && Math.min(...(v1024.gateWbMax?.colW || [0])) >= 300 && v1366.gateWbMax?.boardCols === 1), { wb: v1024.gateWb && { boardW: v1024.gateWb.boardW, boardCols: v1024.gateWb.boardCols, colW: v1024.gateWb.colW }, wbMax: v1024.gateWbMax && { boardW: v1024.gateWbMax.boardW, boardCols: v1024.gateWbMax.boardCols, colW: v1024.gateWbMax.colW }, v1366MaxCols: v1366.gateWbMax?.boardCols });
    check('gate-summary-not-clipped', Boolean([v1440, v1280, v1366, v1024].every((m) => m.gate?.sumSH > 0 && m.gate.sumSH <= m.gate.sumCH + 1) && v1024.gateWb?.sumSH <= v1024.gateWb?.sumCH + 1 && v1366.gateWbMax?.sumSH <= v1366.gateWbMax?.sumCH + 1), { v1440: v1440.gate && { sh: v1440.gate.sumSH, ch: v1440.gate.sumCH }, v1280: v1280.gate && { sh: v1280.gate.sumSH, ch: v1280.gate.sumCH }, v1366: v1366.gate && { sh: v1366.gate.sumSH, ch: v1366.gate.sumCH }, v1024: v1024.gate && { sh: v1024.gate.sumSH, ch: v1024.gate.sumCH } });
    check('768-quick-charts-fit', Boolean(v768.quick?.hasResult && v768.quick?.charts >= 2 && v768.quick?.chartScrollers >= 2 && v768.quick?.chartOverflow === 0 && v768.quick?.modalWidth >= 700 && v768.quick?.svgTextCount > 0 && v768.quick?.darkText === v768.quick?.svgTextCount && v768.quick?.closeVisible === true), v768.quick && { hasResult: v768.quick.hasResult, charts: v768.quick.charts, scrollers: v768.quick.chartScrollers, overflow: v768.quick.chartOverflow, modalWidth: v768.quick.modalWidth, darkText: v768.quick.darkText, svgTextCount: v768.quick.svgTextCount, closeVisible: v768.quick.closeVisible, headSticky: v768.quick.headSticky });
    check('768-export-charts-fit', Boolean(v768.export?.modalOpen && v768.export?.chartScrollers >= 2 && v768.export?.chartOverflow === 0 && v768.export?.modalWidth >= 700 && v768.export?.manifestCols === 3), v768.export && { modalOpen: v768.export.modalOpen, scrollers: v768.export.chartScrollers, overflow: v768.export.chartOverflow, modalWidth: v768.export.modalWidth, manifestCols: v768.export.manifestCols });
    check('1440-quick-header-pinned', Boolean(v1440.quick?.headSticky === 'sticky' && v1440.quick?.headPinned && v1440.quick?.closeVisible === true && v1440.quick?.scrollTop > 0), { headSticky: v1440.quick?.headSticky, headPinned: v1440.quick?.headPinned, closeVisible: v1440.quick?.closeVisible, scrollTop: v1440.quick?.scrollTop });
    check('1440-export-review-cards', Boolean(v1440.export?.erCount >= 6 && v1440.export?.erDirty === 0 && v1440.export?.manifestCols === 3 && v1440.export?.modalWidth >= 700), { erCount: v1440.export?.erCount, erDirty: v1440.export?.erDirty, manifestCols: v1440.export?.manifestCols, modalWidth: v1440.export?.modalWidth });
    check('1440-done-stage-readout', /^阶段 7\/7 · 定稿与导出 · 已完成$/.test(v1440.export?.stageNowDone || ''), { stageNowDone: v1440.export?.stageNowDone });
    check('1440-receipt-hierarchy', Boolean(v1440.finishStyle?.finalBtnGradient === false && v1440.finishStyle?.alertBtnGhost && v1440.finishStyle?.cardAccent), v1440.finishStyle);
    check('1440-jump-claim-reveal', Boolean(v1440.jumpClaim?.has && v1440.jumpClaim?.sameId && v1440.jumpClaim?.inView && v1440.jumpClaim?.scrollTop > 0 && v1440.jumpClaim?.kept), v1440.jumpClaim);
    check('1440-wb-detail-finding-dedupe', Boolean(v1440.wbFindingDedupe?.has && v1440.wbFindingDedupe?.open >= 1 && v1440.wbFindingDedupe?.sevHidden && v1440.wbFindingDedupe?.statusShown), v1440.wbFindingDedupe);
    check('1440-stream-review-advisory-dedupe', Boolean(v1440.streamReviewDedupe?.has && v1440.streamReviewDedupe?.advisory >= 1 && v1440.streamReviewDedupe?.sevHidden && v1440.streamReviewDedupe?.statusShown), v1440.streamReviewDedupe);
    check('1440-copy-polish', Boolean(v1440.copyPolish && v1440.copyPolish.rawLeak === false && v1440.copyPolish.zhWeak && v1440.copyPolish.zhNeeds && v1440.copyPolish.zhNote && v1440.copyPolish.zhLimits && v1440.copyPolish.zhPairwise), v1440.copyPolish);
    check('1440-export-chart-copy', Boolean(v1440.exportCopy?.has && v1440.exportCopy?.rawLeak === false && v1440.exportCopy?.chartZh && v1440.exportCopy?.noPairwise), v1440.exportCopy);
    const c1024 = v1024.gate?.cols || [];
    check('1024-two-column-decision-row', v1024.gate?.gridCols === 2 && c1024.length === 3 && c1024[0].cls.includes('claim') && c1024[1].cls.includes('review') && c1024[2].cls.includes('decision') && c1024[2].w > c1024[0].w + 100 && c1024[0].top === c1024[1].top && c1024[2].top < c1024[0].top, v1024.gate && { gridCols: v1024.gate.gridCols, cols: v1024.gate.cols });
    check('768-single-column-collapsed', v768.gate?.gridCols === 1 && v768.gate.cols.length === 3 && v768.gate.visibleSummaries > 0 && v768.gate.firstActionDistance != null && v768.gate.firstActionDistance <= 1400, v768.gate && { gridCols: v768.gate.gridCols, firstActionDistance: v768.gate.firstActionDistance, summaries: v768.gate.visibleSummaries });
    check('320-first-action-1200', v320.gate?.firstActionDistance != null && v320.gate.firstActionDistance <= 1200, v320.gate && { firstActionDistance: v320.gate.firstActionDistance });

    check('320-first-screen-entries', v320.entries.every((e) => e.bottom <= 720), v320.entries);
    await runT93Suite(cdp);
    await runT96Suite(cdp);
  } catch (err) {
    check('run', false, String(err?.stack || err));
  } finally {
    try { cdp?.close(); } catch { /* ignore */ }
    try { proc.kill(); } catch { /* ignore */ }
  }
  const failed = checks.filter((c) => !c.ok);
  const report = { ok: failed.length === 0, total: checks.length, passed: checks.length - failed.length, failed: failed.length, failedChecks: failed, checks, details };
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, total: report.total, passed: report.passed, failed: report.failed, failedChecks: failed.map((c) => ({ id: c.id, detail: c.detail })) }, null, 2));
  process.exit(report.ok ? 0 : 1);
}
main();
