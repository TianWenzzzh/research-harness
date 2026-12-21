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
    oldName: document.documentElement.outerHTML.includes('研枢'),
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
      return { opened, optionsBefore, groupsBefore, listFits, groupsFiltered, hitsFiltered, filteredCount: filtered.length, label, afterRun, reopened, closedByEsc };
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
    for (let i = 0; i < 200; i += 1) { const ok = await evalVal("document.getElementById('statusChip').textContent.includes('等你拍板')"); if (ok) { gate = true; break; } await sleep(100); }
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
      check(`welcome-command-deck:${r.id}`, r.metrics.welcomeEyebrow && /^01 \/ 07 · .+ · 待开始$/.test(r.metrics.stageNow), { eyebrow: r.metrics.welcomeEyebrow, stageNow: r.metrics.stageNow });
      check(`stage-readout-not-clipped:${r.id}`, r.metrics.stageNowClipped === false, { clipped: r.metrics.stageNowClipped, stageNow: r.metrics.stageNow });
      if (r.metrics.gate) check(`gate-contrast:${r.id}`, r.metrics.gate.contrast.violationCount === 0, { violations: r.metrics.gate.contrast.violations, minRatio: r.metrics.gate.contrast.minRatio });
      check(`no-old-name:${r.id}`, !r.metrics.oldName, r.metrics.oldName);
      check(`palette-close-align:${r.id}`, Boolean(r.metrics.paletteAlign?.has && r.metrics.paletteAlign.rightGap <= 24 && r.metrics.paletteAlign.closeInRightHalf), r.metrics.paletteAlign);
    }
    const metricsById = (id) => results.find((r) => r.id === id).metrics;
    const v1440 = metricsById('1440x900'); const v1920 = metricsById('1920x1080'); const v844 = metricsById('844x390'); const v320s = metricsById('320x568'); const v1280 = metricsById('1280x800'); const v1366 = metricsById('1366x768');
    const v1180 = metricsById('1180x800'); const v1024 = metricsById('1024x768'); const v768 = metricsById('768x1024'); const v320 = metricsById('320x720');
    check('1280-gate-board', Boolean(v1280.gate?.gateBoardVisible && v1280.gate.cols.length === 3 && v1280.gate.contrast.violationCount === 0), { cols: v1280.gate?.cols?.length, first: v1280.gate?.firstActionDistance });
    check('1366-gate-board', Boolean(v1366.gate?.gateBoardVisible && v1366.gate.cols.length === 3 && v1366.gate.contrast.violationCount === 0), { cols: v1366.gate?.cols?.length, first: v1366.gate?.firstActionDistance });
    check('1440-flow-gate-export', Boolean(v1440.gate?.gateBoardVisible && v1440.gate.cols.length === 3 && v1440.gate.contrast.violationCount === 0 && v1440.workbench?.hasMatrix && v1440.workbench?.rows === 12 && v1440.workbench?.cols >= 6 && v1440.export?.modalOpen && v1440.export?.hasPreviewToggle && v1440.export?.files >= 3), { gate: v1440.gate && { cols: v1440.gate.cols, firstActionDistance: v1440.gate.firstActionDistance }, workbench: v1440.workbench, export: v1440.export });
    check('1440-command-palette', Boolean(v1440.palette?.opened && v1440.palette?.optionsBefore >= 5 && v1440.palette?.groupsBefore >= 3 && v1440.palette?.listFits && v1440.palette?.groupsFiltered === 0 && v1440.palette?.hitsFiltered >= 1 && v1440.palette?.filteredCount === 1 && v1440.palette?.label.includes('聚焦') && v1440.palette?.afterRun && v1440.palette?.reopened && v1440.palette?.closedByEsc), v1440.palette);
    check('1440-quick-profile-dark-charts', Boolean(v1440.quick?.hasResult && v1440.quick?.charts >= 2 && v1440.quick?.svgTextCount > 0 && v1440.quick?.darkText === v1440.quick?.svgTextCount && v1440.quick?.modalWidth >= 600 && v1440.quick?.closed), v1440.quick);
    check('1440-quick-profile-contrast', Boolean(v1440.quick?.contrast?.violationCount === 0), v1440.quick?.contrast);
    check('1440-export-modal-contrast', Boolean(v1440.export?.contrast?.violationCount === 0), v1440.export?.contrast);
    check('1440-paused-readout-and-toast', Boolean(v1440.paused?.phase.includes('已暂停') && /^02 \/ 07 · 证据侦察 · 已暂停$/.test(v1440.paused?.now || '') && v1440.paused?.toastVisible && v1440.paused?.toastAbove >= 0 && v1440.paused?.afterReset.includes('待运行')), v1440.paused);
    check('1440-stage-focus-readout', Boolean(/^06 \/ 07 · 审稿 · 等待人工闸门$/.test(v1440.gate?.stageNow || '')), { stageNow: v1440.gate?.stageNow });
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
    check('1024-gate-workbench-compact', Boolean(v1024.gateWb?.wbVisible && v1024.gateWb?.topbarSw <= v1024.gateWb?.topbarCw + 1 && v1024.gateWb?.titleW >= 40 && v1024.gateWb?.sumSH <= v1024.gateWb?.sumCH + 1 && v1024.gateWb?.snTextClip === false && v1024.gateWb?.namesVisible === 0 && v1024.gateWb?.overflowDoc <= 0), v1024.gateWb);
    check('1024-workbench-width-clamp', Boolean(v1024.gateWbMax?.centerW >= 420 && v1024.gateWbMax?.wbW <= 360 && v1024.gateWbMax?.topbarSw <= v1024.gateWbMax?.topbarCw + 1 && v1024.gateWbMax?.titleW >= 40 && v1024.gateWbMax?.envVisible === false && v1024.gateWbMax?.namesVisible === 0 && v1024.gateWbMax?.overflowDoc <= 0), v1024.gateWbMax);
    check('1366-workbench-max-compact', Boolean(v1366.gateWbMax?.wbW >= 560 && v1366.gateWbMax?.centerW >= 540 && v1366.gateWbMax?.topbarSw <= v1366.gateWbMax?.topbarCw + 1 && v1366.gateWbMax?.titleW >= 40 && v1366.gateWbMax?.envVisible === false && v1366.gateWbMax?.sumSH <= v1366.gateWbMax?.sumCH + 1 && v1366.gateWbMax?.namesVisible === 0 && v1366.gateWbMax?.overflowDoc <= 0), v1366.gateWbMax);
    check('1024-idle-welcome-stack', Boolean(v1024.idleWb?.cols === 1 && v1024.idleWb?.btnHeights?.length === 2 && v1024.idleWb?.maxBtnH <= 140 && v1024.idleWb?.overflowDoc <= 0), v1024.idleWb);
    check('1180-welcome-single-col', Boolean(v1180.idleWb?.cols === 1 && v1180.idleWb?.btnHeights?.length === 2 && v1180.idleWb?.maxBtnH <= 100 && v1180.idleWb?.overflowDoc <= 0), v1180.idleWb);
    check('1180-gate-rail-compact', Boolean(v1180.gateWb?.wbVisible && v1180.gateWb?.namesVisible === 0 && v1180.gateWb?.envVisible === false && v1180.gateWb?.titleW >= 280 && v1180.gateWb?.topbarSw <= v1180.gateWb?.topbarCw + 1 && v1180.gateWb?.sumSH <= v1180.gateWb?.sumCH + 1 && v1180.gateWb?.snTextClip === false && v1180.gateWb?.overflowDoc <= 0), v1180.gateWb);
    check('1280-workbench-rail-compact', Boolean(v1280.gateWb?.wbVisible && v1280.gateWb?.namesVisible === 0 && v1280.gateWb?.envVisible === false && v1280.gateWb?.titleW >= 380 && v1280.gateWb?.topbarSw <= v1280.gateWb?.topbarCw + 1 && v1280.gateWb?.sumSH <= v1280.gateWb?.sumCH + 1 && v1280.gateWb?.overflowDoc <= 0), v1280.gateWb);
    check('1366-gate-rail-names', Boolean(v1366.gateWb?.namesVisible === 7 && v1366.gateWb?.envVisible === true && v1366.gateWb?.titleW >= 300 && v1366.gateWb?.snTextClip === false), { namesVisible: v1366.gateWb?.namesVisible, snTextClip: v1366.gateWb?.snTextClip, envVisible: v1366.gateWb?.envVisible, titleW: v1366.gateWb?.titleW });
    check('gate-finding-severity-dedup', Boolean(v1440.gate?.dupOpen?.count >= 3 && v1440.gate?.dupOpen?.visible === 0 && v1440.gate?.dupOpen?.textKept === true && v1024.gateWbFc?.count >= 3 && v1024.gateWbFc?.visible === 0 && v1024.gateWbFc?.textKept === true), { gate: v1440.gate?.dupOpen, wb: v1024.gateWbFc });
    check('1024-gate-workbench-single-col', Boolean(v1024.gateWb?.boardCols === 1 && v1024.gateWb?.boardW >= 300 && v1024.gateWb?.colW?.length === 3 && Math.min(...v1024.gateWb.colW) >= 280 && v1024.gateWbMax?.boardCols === 1 && Math.min(...(v1024.gateWbMax?.colW || [0])) >= 270 && v1366.gateWbMax?.boardCols === 1), { wb: v1024.gateWb && { boardW: v1024.gateWb.boardW, boardCols: v1024.gateWb.boardCols, colW: v1024.gateWb.colW }, wbMax: v1024.gateWbMax && { boardW: v1024.gateWbMax.boardW, boardCols: v1024.gateWbMax.boardCols, colW: v1024.gateWbMax.colW }, v1366MaxCols: v1366.gateWbMax?.boardCols });
    check('gate-summary-not-clipped', Boolean([v1440, v1280, v1366, v1024].every((m) => m.gate?.sumSH > 0 && m.gate.sumSH <= m.gate.sumCH + 1) && v1024.gateWb?.sumSH <= v1024.gateWb?.sumCH + 1 && v1366.gateWbMax?.sumSH <= v1366.gateWbMax?.sumCH + 1), { v1440: v1440.gate && { sh: v1440.gate.sumSH, ch: v1440.gate.sumCH }, v1280: v1280.gate && { sh: v1280.gate.sumSH, ch: v1280.gate.sumCH }, v1366: v1366.gate && { sh: v1366.gate.sumSH, ch: v1366.gate.sumCH }, v1024: v1024.gate && { sh: v1024.gate.sumSH, ch: v1024.gate.sumCH } });
    check('768-quick-charts-fit', Boolean(v768.quick?.hasResult && v768.quick?.charts >= 2 && v768.quick?.chartScrollers >= 2 && v768.quick?.chartOverflow === 0 && v768.quick?.modalWidth >= 700 && v768.quick?.svgTextCount > 0 && v768.quick?.darkText === v768.quick?.svgTextCount && v768.quick?.closeVisible === true), v768.quick && { hasResult: v768.quick.hasResult, charts: v768.quick.charts, scrollers: v768.quick.chartScrollers, overflow: v768.quick.chartOverflow, modalWidth: v768.quick.modalWidth, darkText: v768.quick.darkText, svgTextCount: v768.quick.svgTextCount, closeVisible: v768.quick.closeVisible, headSticky: v768.quick.headSticky });
    check('768-export-charts-fit', Boolean(v768.export?.modalOpen && v768.export?.chartScrollers >= 2 && v768.export?.chartOverflow === 0 && v768.export?.modalWidth >= 700 && v768.export?.manifestCols === 3), v768.export && { modalOpen: v768.export.modalOpen, scrollers: v768.export.chartScrollers, overflow: v768.export.chartOverflow, modalWidth: v768.export.modalWidth, manifestCols: v768.export.manifestCols });
    check('1440-quick-header-pinned', Boolean(v1440.quick?.headSticky === 'sticky' && v1440.quick?.headPinned && v1440.quick?.closeVisible === true && v1440.quick?.scrollTop > 0), { headSticky: v1440.quick?.headSticky, headPinned: v1440.quick?.headPinned, closeVisible: v1440.quick?.closeVisible, scrollTop: v1440.quick?.scrollTop });
    check('1440-export-review-cards', Boolean(v1440.export?.erCount >= 6 && v1440.export?.erDirty === 0 && v1440.export?.manifestCols === 3 && v1440.export?.modalWidth >= 700), { erCount: v1440.export?.erCount, erDirty: v1440.export?.erDirty, manifestCols: v1440.export?.manifestCols, modalWidth: v1440.export?.modalWidth });
    check('1440-done-stage-readout', /^07 \/ 07 · 定稿与导出 · 已完成$/.test(v1440.export?.stageNowDone || ''), { stageNowDone: v1440.export?.stageNowDone });
    check('1440-receipt-hierarchy', Boolean(v1440.finishStyle?.finalBtnGradient === false && v1440.finishStyle?.alertBtnGhost && v1440.finishStyle?.cardAccent), v1440.finishStyle);
    check('1440-jump-claim-reveal', Boolean(v1440.jumpClaim?.has && v1440.jumpClaim?.sameId && v1440.jumpClaim?.inView && v1440.jumpClaim?.scrollTop > 0 && v1440.jumpClaim?.kept), v1440.jumpClaim);
    check('1440-wb-detail-finding-dedupe', Boolean(v1440.wbFindingDedupe?.has && v1440.wbFindingDedupe?.open >= 1 && v1440.wbFindingDedupe?.sevHidden && v1440.wbFindingDedupe?.statusShown), v1440.wbFindingDedupe);
    check('1440-stream-review-advisory-dedupe', Boolean(v1440.streamReviewDedupe?.has && v1440.streamReviewDedupe?.advisory >= 1 && v1440.streamReviewDedupe?.sevHidden && v1440.streamReviewDedupe?.statusShown), v1440.streamReviewDedupe);
    check('1440-copy-polish', Boolean(v1440.copyPolish && v1440.copyPolish.rawLeak === false && v1440.copyPolish.zhWeak && v1440.copyPolish.zhNeeds && v1440.copyPolish.zhNote && v1440.copyPolish.zhLimits && v1440.copyPolish.zhPairwise), v1440.copyPolish);
    check('1440-export-chart-copy', Boolean(v1440.exportCopy?.has && v1440.exportCopy?.rawLeak === false && v1440.exportCopy?.chartZh && v1440.exportCopy?.noPairwise), v1440.exportCopy);
    const c1024 = v1024.gate?.cols || [];
    check('1024-two-column-decision-row', v1024.gate?.gridCols === 2 && c1024.length === 3 && c1024[0].cls.includes('decision') && c1024[0].w > c1024[1].w + 100 && c1024[1].top === c1024[2].top && c1024[0].top < c1024[1].top, v1024.gate && { gridCols: v1024.gate.gridCols, cols: v1024.gate.cols });
    check('768-single-column-collapsed', v768.gate?.gridCols === 1 && v768.gate.cols.length === 3 && v768.gate.visibleSummaries > 0 && v768.gate.firstActionDistance != null && v768.gate.firstActionDistance <= 1400, v768.gate && { gridCols: v768.gate.gridCols, firstActionDistance: v768.gate.firstActionDistance, summaries: v768.gate.visibleSummaries });
    check('320-first-action-1200', v320.gate?.firstActionDistance != null && v320.gate.firstActionDistance <= 1200, v320.gate && { firstActionDistance: v320.gate.firstActionDistance });
    check('320-first-screen-entries', v320.entries.every((e) => e.bottom <= 720), v320.entries);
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
