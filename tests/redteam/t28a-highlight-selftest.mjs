// T-28B 亮点与体验基线（真实 Chrome/CDP；支持 CHROME_BIN）
// 视口：1440x900 / 1024x768 / 768x1024 / 320x720 / 320x640；输出 private/t28a/report.json。
// 口径：内部自动化走查（非真人测试；非真实读屏器/语音实测）。P0/P1 失败退出码 1；P2/观察项记录可退出 0（见 report.policy）。
// 只读 release/study-agent.html、src/data 真实 UCI CSV；不改产品代码。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const args = { html: join(root, 'release/study-agent.html'), report: join(root, 'private/t28a/report.json') };
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--html') args.html = resolve(process.argv[++i]);
  else if (process.argv[i] === '--report') args.report = resolve(process.argv[++i]);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
// T-28B 基线：main 8744e51 的 release 常量
const EXPECT_RELEASE_BYTES = 691985;
const EXPECT_RELEASE_SHA = 'de26d17fb49793638fad48635c8a2535196d067dca7e51965496c865a582ec65';
const VIEWPORTS = [
  { id: '1440x900', w: 1440, h: 900 },
  { id: '1024x768', w: 1024, h: 768 },
  { id: '768x1024', w: 768, h: 1024 },
  { id: '320x720', w: 320, h: 720 },
  { id: '320x640', w: 320, h: 640 }
];
// T-28A 设计口径（基线先断言）
const DESIGN4 = ['1440x900', '1024x768', '768x1024', '320x720']; // 导出预览开关 4 视口
const FIRST_ACTION_320_MAX = 1200; // 当前 1,232 → 预期红
const GATE_COL_1024_MIN = 260; // 当前 224.7 → 预期红
const FIRST_ACTION_1024_MAX = 308; // 基线 306.75，不回归（容差 ≤1.25px）
const FIRST_ACTION_1440_MAX = 280; // 基线 278.16，不变
const GATE_COL_1440_RANGE = [362, 365]; // 基线 363.33/363.33/363.34
// 亮点通用不变量基线（T-28B main 8744e51）：不得新增按钮/入口/路由
const BASELINE_INITIAL_BUTTONS = 22;
const BASELINE_ROUTE_BUTTONS = 23;
const BASELINE_ENTRIES = ['btnQuickProfile:quick-profile', 'btnLoadDemo:builtin-demo'];
const BASELINE_ROUTE_ACTIONS = ['focus-input', 'open-quick-profile', 'use-demo'];
const LONG_Q = '请分析这份关于高中生学习时间与数学成绩关系的本地 CSV 数据，重点关注学习时间、缺勤次数与最终成绩 G3 之间的观察性关联，并说明样本量、缺失值与分组差异；不要编造引用或因果结论。';

function findBrowser() {
  const cands = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  for (const p of cands) if (existsSync(p) && !p.includes('trae-browser')) return p;
  throw new Error('未找到 Chrome/Chromium（可用 CHROME_BIN 指定）');
}
class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('CDP 连接失败'))); });
    this.ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id) { const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); clearTimeout(p.t); if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`)); else p.resolve(m.result); return; }
      for (const fn of (this.handlers.get(m.method) || [])) { try { fn(m.params, m.sessionId); } catch { /* ignore */ } }
    });
  }
  send(method, params = {}, sessionId) {
    const id = this.id++; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId;
    return new Promise((resolve, reject) => { const t = setTimeout(() => { this.pending.delete(id); reject(new Error(method + ' 超时')); }, 30000); this.pending.set(id, { resolve, reject, t, method }); this.ws.send(JSON.stringify(msg)); });
  }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

function clipScanExpr(rootSel) {
  return `(() => {
    const root = document.querySelector(${JSON.stringify(rootSel)}); if (!root) return { missing: true, items: [] };
    const items = [];
    for (const el of root.querySelectorAll('*')) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.clientWidth <= 0 || el.scrollWidth <= el.clientWidth + 1) continue;
      const st = getComputedStyle(el); if (st.overflowX !== 'visible') continue;
      let p = el.parentElement, clipped = false, why = '', skip = false;
      while (p) {
        const ps = getComputedStyle(p);
        if (ps.overflowX === 'auto' || ps.overflowX === 'scroll') { p = null; break; }
        if (ps.overflowX === 'hidden' || ps.overflowX === 'clip') {
          if ((p.classList && p.classList.contains('sr-only')) || (ps.position === 'absolute' && parseFloat(ps.width) <= 1 && parseFloat(ps.height) <= 1)) { skip = true; break; }
          const er = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
          const bl = parseFloat(ps.borderLeftWidth) || 0, brd = parseFloat(ps.borderRightWidth) || 0;
          if (er.right > pr.right - brd + 1 || er.left < pr.left + bl - 1) { clipped = true; why = 'ancestor:' + p.tagName + '.' + (typeof p.className === 'string' ? p.className : ''); }
          break;
        }
        p = p.parentElement;
      }
      if (skip) continue;
      if (!clipped) { const er = el.getBoundingClientRect(); if (er.right > innerWidth + 1 || er.left < -1) { clipped = true; why = 'viewport'; } }
      if (clipped) items.push({ tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', over: el.scrollWidth - el.clientWidth, why, text: (el.textContent || '').trim().slice(0, 40) });
    }
    return { missing: false, items: items.slice(0, 10) };
  })()`;
}
function typoScanExpr(rootSel) {
  return `(() => {
    const root = document.querySelector(${JSON.stringify(rootSel)}); if (!root) return { missing: true, sizes: {}, offenders: [] };
    const allowed = [7.5, 11, 12, 13, 14, 16, 18, 27]; const sizes = {}, offenders = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let cur;
    while ((cur = walker.nextNode())) {
      const t = String(cur.nodeValue || '').replace(/\\s+/g, ' ').trim(); if (!t) continue;
      const el = cur.parentElement; if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TITLE'].includes(el.tagName)) continue;
      if (el.closest('.sr-only') || el.closest('[hidden]')) continue;
      const dt = el.closest('details'); if (dt && !dt.open && !el.closest('summary')) continue;
      const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
      const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) continue;
      const fs = parseFloat(st.fontSize); if (!Number.isFinite(fs)) continue; sizes[fs] = (sizes[fs] || 0) + 1;
      if (!allowed.includes(fs) && offenders.length < 20) offenders.push({ fs, tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', text: t.slice(0, 30) });
    }
    return { missing: false, sizes, offenders };
  })()`;
}

async function auditChrome() {
  const report = { browser: null, viewports: {} };
  const browserPath = findBrowser();
  const profileDir = mkdtempSync(join(tmpdir(), 't28a-profile-'));
  let cdp; let chrome;
  try {
    chrome = spawn(browserPath, ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-features=Translate,MediaRouter,OptimizationHints', '--metrics-recording-only', '--mute-audio', '--hide-scrollbars', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let errTail = ''; chrome.stderr.on('data', (d) => { errTail = (errTail + d.toString()).slice(-1000); });
    const portFile = join(profileDir, 'DevToolsActivePort'); const t0 = Date.now();
    while (!existsSync(portFile)) { if (Date.now() - t0 > 20000) throw new Error('浏览器启动超时：' + errTail); await sleep(50); }
    const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${Number(port)}${wsPath}`); await cdp.open();
    report.browser = (await cdp.send('Browser.getVersion')).product;
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    const send = (method, params = {}) => cdp.send(method, params, sessionId);
    const evaluate = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed'); return r.result?.value; };
    const waitFor = async (expr, desc, timeout = 15000) => { const t = Date.now(); while (Date.now() - t < timeout) { try { if (await evaluate(`Boolean(${expr})`)) return true; } catch { /* ignore */ } await sleep(40); } throw new Error('等待超时：' + desc); };
    const press = async (key, code, vk, text) => { const b = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: 0 }; if (text !== undefined) { b.text = text; b.unmodifiedText = text; await send('Input.dispatchKeyEvent', { type: 'keyDown', ...b }); } else await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...b }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: 0 }); };
    const click = async (sel) => { const r = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'missing'; if (el.disabled) return 'disabled'; el.scrollIntoView({ block: 'center', inline: 'center' }); el.click(); return 'ok'; })()`); if (r !== 'ok') throw new Error(`点击 ${sel} 失败：${r}`); };
    const scanAll = async (sel) => {
      const overflow = await evaluate(`(() => ({ doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }))()`);
      const clip = await evaluate(clipScanExpr(sel));
      const typo = await evaluate(typoScanExpr(sel));
      return { overflow, clip, typo };
    };
    await send('Page.enable'); await send('Runtime.enable'); await send('DOM.enable'); await send('Network.enable'); await send('Log.enable');
    let requests = [], consoleErrors = [], pageErrors = [], logErrors = [];
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); });
    cdp.on('Runtime.exceptionThrown', (p) => { const d = p.exceptionDetails || {}; pageErrors.push(d.exception?.description || d.text || 'exception'); });
    cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) requests.push(p.request.url); });
    cdp.on('Log.entryAdded', (p) => { const e = p.entry || {}; if (e.level === 'error') logErrors.push(`${e.source || ''}: ${e.text || ''}`); });
    const csv = readFileSync(join(root, 'src/data/uci-student-performance/student-mat.csv'), 'utf8');

    for (const vp of VIEWPORTS) {
      requests = []; consoleErrors = []; pageErrors = []; logErrors = [];
      const res = { id: vp.id, viewport: [vp.w, vp.h], states: {}, scans: {}, errors: null, error: null };
      const load = async () => { await send('Page.navigate', { url: pathToFileURL(args.html).href }); await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '初始化'); await sleep(110); };
      await send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: false });
      await send('Emulation.setEmulatedMedia', { features: [] });
      try {
        // ================= 1) 初始空态：首屏/控件基线/亮点通用不变量 =================
        await load();
        const initial = await evaluate(`(() => {
          const q = (s) => document.querySelector(s);
          const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: +r.left.toFixed(2), top: +r.top.toFixed(2), right: +r.right.toFixed(2), bottom: +r.bottom.toFixed(2), width: +r.width.toFixed(2), height: +r.height.toFixed(2) }; };
          const overlap = (a, b) => a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0;
          const stream = q('#stream'); const sr = stream ? stream.getBoundingClientRect() : null;
          const inStream = (r) => !!sr && r.width > 0 && r.height > 0 && r.left >= sr.left - 1 && r.right <= sr.right + 1 && r.top >= sr.top - 0.5 && r.bottom <= sr.bottom + 0.5;
          const entries = Array.from(document.querySelectorAll('[data-entry]'));
          const er = entries.map((e) => rect(e));
          const btns = Array.from(document.querySelectorAll('#app button'));
          const anchors = Array.from(document.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'));
          const extRes = Array.from(document.querySelectorAll('img[src],script[src],link[href],iframe[src],audio[src],video[src]')).map((el) => el.getAttribute('src') || el.getAttribute('href')).filter((u) => /^(https?:)?\\/\\//i.test(u || ''));
          const title = q('#welcomeTitle'); const boundary = q('#welcomeBoundary');
          const tr = rect(title), br = rect(boundary);
          const hlEls = Array.from(document.querySelectorAll('[data-highlight],[data-highlights],#highlights,.highlights,.highlight-card'));
          const hlText = hlEls.map((el) => (el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 300)).join(' | ');
          const hlNums = Array.from(new Set((hlText.match(/\\d+(?:\\.\\d+)?/g) || [])));
          return {
            entries: entries.map((e) => ({ id: e.id || '', entry: e.getAttribute('data-entry') || '' })),
            buttonCount: btns.length,
            buttons: btns.map((b) => b.id || b.getAttribute('data-route-action') || b.getAttribute('data-gate-action') || (typeof b.className === 'string' ? b.className.slice(0, 24) : '')),
            anchors, externalResources: extRes,
            highlights: { containers: hlEls.length, textSample: hlText.slice(0, 300), numbers: hlNums.slice(0, 40) },
            welcome: {
              streamRect: rect(stream), scrollTop: stream ? stream.scrollTop : null,
              title: tr ? { ...tr, inStream: inStream(tr) } : null,
              entriesInStream: er.every((r) => inStream(r)),
              boundary: br ? { ...br, inStream: inStream(br), inViewportY: br.top >= -1 && br.bottom <= innerHeight + 1, scrollW: boundary.scrollWidth, clientW: boundary.clientWidth, scrollH: boundary.scrollHeight, clientH: boundary.clientHeight, marginBottom: sr ? +(sr.bottom - br.bottom).toFixed(2) : null } : null,
              overlaps: { titleEntries: tr ? er.reduce((a, r) => a + overlap(tr, r), 0) : 0, entries: overlap(er[0], er[1]), titleBoundary: overlap(tr, br), entriesBoundary: br ? er.reduce((a, r) => a + overlap(br, r), 0) : 0 },
              pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }
            }
          };
        })()`);
        const initialScan = await scanAll('#stream');

        // 路由回执（用于「无新增路由」基线）
        await evaluate(`(() => { const ta = document.getElementById('questionInput'); if (!ta) return; ta.focus(); ta.value = ${JSON.stringify(LONG_Q)}; ta.dispatchEvent(new Event('input', { bubbles: true })); })()`);
        await click('#btnRun'); await waitFor("Boolean(document.getElementById('routeResult'))", '路由回执'); await sleep(140);
        const route = await evaluate(`(() => {
          const el = document.getElementById('routeResult'); const r = el ? el.getBoundingClientRect() : null;
          const actions = Array.from(document.querySelectorAll('[data-route-action]')).map((b) => b.getAttribute('data-route-action'));
          const btns = Array.from(document.querySelectorAll('#app button'));
          const anchors = Array.from(document.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'));
          return { visible: !!r && r.width > 0 && r.height > 0, actions, buttonCount: btns.length, anchors, pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth } };
        })()`);
        const routeScan = await scanAll('#stream');

        // ================= 2) 人工闸门：首动作/三栏/按钮 =================
        await load();
        await click('#btnLoadDemo'); await waitFor("document.getElementById('statusChip').textContent.includes('等你拍板')", '人工闸门'); await sleep(260);
        const gate = await evaluate(`(() => {
          const card = document.getElementById('gateCard'); const cr = card.getBoundingClientRect();
          const board = document.getElementById('gateBoard'); const bs = getComputedStyle(board);
          const cols = Array.from(document.querySelectorAll('#gateBoard > .gate-col')).map((c) => { const r = c.getBoundingClientRect(); return { col: c.getAttribute('data-gate-col') || '', left: +r.left.toFixed(2), top: +r.top.toFixed(2), right: +r.right.toFixed(2), bottom: +r.bottom.toFixed(2), width: +r.width.toFixed(2), height: +r.height.toFixed(2), scrollW: c.scrollWidth, clientW: c.clientWidth, scrollH: c.scrollHeight, clientH: c.clientHeight }; });
          const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          let colsOverlap = 0; for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) colsOverlap += overlap(cols[i], cols[j]);
          const firstAccept = document.querySelector('#gateCard [data-gate-action="accept"]');
          const firstActionDistance = firstAccept ? +(firstAccept.getBoundingClientRect().top - cr.top).toFixed(2) : null;
          const actions = Array.from(document.querySelectorAll('#gateCard [data-gate-action]')).map((b) => { const r = b.getBoundingClientRect(); const s = getComputedStyle(b); return { action: b.getAttribute('data-gate-action'), w: +r.width.toFixed(1), h: +r.height.toFixed(1), minHeight: s.minHeight, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }; });
          let actionOverlap = 0; for (let i = 0; i < actions.length; i++) for (let j = i + 1; j < actions.length; j++) actionOverlap += overlap(actions[i].rect, actions[j].rect);
          return { cardWidth: +cr.width.toFixed(2), gap: bs.columnGap, marginTop: bs.marginTop, cols, colsOverlap, firstActionDistance, actions, actionOverlap, pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth } };
        })()`);
        const form = await (async () => {
          await evaluate(`(() => { const b = document.querySelector('#gateCard [data-gate-action="ignore"]'); if (b) b.click(); })()`); await sleep(160);
          const f = await evaluate(`(() => {
            const el = document.getElementById('gateForm'); if (!el) return null;
            const btns = Array.from(document.querySelectorAll('#gateForm .btn')).map((b) => { const r = b.getBoundingClientRect(); const s = getComputedStyle(b); return { id: b.id || '', text: b.textContent.trim(), w: +r.width.toFixed(1), h: +r.height.toFixed(1), minHeight: s.minHeight }; });
            const ta = document.getElementById('gateText'); const tr = ta ? ta.getBoundingClientRect() : null;
            return { exists: true, buttons: btns, textarea: tr ? { w: +tr.width.toFixed(1), h: +tr.height.toFixed(1) } : null, pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth } };
          })()`);
          const formScan = await scanAll('#gateCard');
          await evaluate(`(() => { const b = document.querySelector('#gateCard [data-gate-cancel]'); if (b) b.click(); })()`); await sleep(120);
          return { ...f, scan: formScan };
        })();
        const gateScan = await scanAll('#gateCard');

        // ================= 3) 导出弹窗：预览开关可见性/aria/焦点顺序/展开收起 =================
        for (let g = 0; g < 6; g++) {
          const open = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding[data-severity=\"blocker\"][data-status=\"open\"]')).map((f) => f.getAttribute('data-finding'))");
          if (!open.length) break;
          const id = open[0]; const hasBody = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${id}"] .finding-body'))`);
          if (!hasBody) { await click(`#gateCard .finding-head[data-toggle-finding="${id}"]`); await sleep(70); }
          await click(`#gateCard [data-gate-action="accept"][data-finding="${id}"]`); await waitFor(`document.querySelector('.finding[data-finding="${id}"]')?.getAttribute('data-status') === 'resolved'`, '接受 ' + id); await sleep(100);
        }
        await waitFor("document.getElementById('statusChip').textContent.includes('可定稿')", '可定稿'); await sleep(160);
        await click('#btnRun'); await waitFor("!document.getElementById('exportModal').hidden", '导出弹窗'); await sleep(220);
        const exportState = await evaluate(`(() => {
          const modal = document.getElementById('exportModal'); const box = modal.querySelector('.modal'); const body = modal.querySelector('.modal-body');
          const toggle = document.getElementById('btnTogglePreview');
          const rect = (el) => { const r = el.getBoundingClientRect(); return { left: +r.left.toFixed(2), top: +r.top.toFixed(2), right: +r.right.toFixed(2), bottom: +r.bottom.toFixed(2), width: +r.width.toFixed(2), height: +r.height.toFixed(2) }; };
          const br = box.getBoundingClientRect(), tr = toggle.getBoundingClientRect(), bd = body.getBoundingClientRect();
          const cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
          const hit = document.elementFromPoint(cx, cy);
          const inViewport = tr.top >= 0 && tr.bottom <= innerHeight && tr.left >= 0 && tr.right <= innerWidth;
          const inModal = tr.top >= br.top - 0.5 && tr.bottom <= br.bottom + 0.5 && tr.left >= br.left - 0.5 && tr.right <= br.right + 0.5;
          const inBody = tr.top >= bd.top - 0.5 && tr.bottom <= bd.bottom + 0.5;
          const buttons = Array.from(document.querySelectorAll('#exportModal .modal-foot .btn, #exportModal .modal-close')).map((b) => { const r = b.getBoundingClientRect(); return { id: b.id || '', text: b.textContent.trim().replace(/\\s+/g, ' ').slice(0, 20), rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom }, visible: r.width > 0 && r.height > 0 && r.top >= br.top - 1 && r.bottom <= br.bottom + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 }; });
          const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          let buttonOverlap = 0; for (let i = 0; i < buttons.length; i++) for (let j = i + 1; j < buttons.length; j++) buttonOverlap += overlap(buttons[i].rect, buttons[j].rect);
          const extRes = Array.from(modal.querySelectorAll('img[src],script[src],link[href],iframe[src]')).map((el) => el.getAttribute('src') || el.getAttribute('href')).filter((u) => /^(https?:)?\\/\\//i.test(u || ''));
          return {
            modal: rect(box), modalBody: { ...rect(body), scrollTop: body.scrollTop, scrollH: body.scrollHeight, clientH: body.clientHeight, maxScroll: body.scrollHeight - body.clientHeight },
            toggle: { ...rect(toggle), topFromModal: +(tr.top - br.top).toFixed(2), topFromBody: +(tr.top - bd.top).toFixed(2), inViewport, inModal, inBody, hitSelf: !!hit && (hit === toggle || toggle.contains(hit)), hitTag: hit ? hit.tagName + (hit.id ? '#' + hit.id : '') : null },
            aria: { expanded: toggle.getAttribute('aria-expanded'), controls: toggle.getAttribute('aria-controls'), controlsExists: !!document.getElementById(toggle.getAttribute('aria-controls') || '') },
            activeId: document.activeElement ? document.activeElement.id || '' : '',
            buttons, buttonOverlap, externalResources: extRes,
            pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }
          };
        })()`);
        const exportScan = await scanAll('#exportModal .modal');
        // 焦点顺序：从 #btnCloseModal 起 Tab，记录是否在页脚下载按钮前到达预览开关
        const focusSeq = [];
        for (let i = 0; i < 15; i++) {
          await press('Tab', 'Tab', 9); await sleep(45);
          const x = await evaluate("(() => { const a = document.activeElement; return a ? { id: a.id || '', tag: a.tagName, download: a.getAttribute('data-download') || '', text: (a.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 24) } : null; })()");
          focusSeq.push(x);
          if (x && x.id === 'btnTogglePreview') break;
        }
        await evaluate("(() => { const t = document.getElementById('btnTogglePreview'); if (t) t.click(); })()"); await sleep(160);
        const exportAfterExpand = await evaluate(`(() => {
          const t = document.getElementById('btnTogglePreview'); const box = document.getElementById('exportPreviewBox'); const pre = document.getElementById('exportPreview');
          const r = box ? box.getBoundingClientRect() : null; const text = pre ? pre.textContent || '' : '';
          const nums = Array.from(new Set(text.match(/\\d+(?:\\.\\d+)?/g) || []));
          return { expanded: t ? t.getAttribute('aria-expanded') : null, boxHidden: box ? box.hidden : null, boxVisible: !!r && r.width > 0 && r.height > 0, preLen: text.length, hasRealMarkers: /395/.test(text) && /UCI|student|CC-BY-4\\.0/i.test(text), previewNumbers: nums.slice(0, 300) };
        })()`);
        const exportExpandedScan = await scanAll('#exportModal .modal');
        await evaluate("(() => { const t = document.getElementById('btnTogglePreview'); if (t) t.click(); })()"); await sleep(110);
        const exportCollapsedAgain = await evaluate("(() => { const t = document.getElementById('btnTogglePreview'); const box = document.getElementById('exportPreviewBox'); return { expanded: t ? t.getAttribute('aria-expanded') : null, boxHidden: box ? box.hidden : null }; })()");
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('exportModal').hidden", '关闭导出弹窗'); await sleep(120);
        const exportClose = await evaluate("(() => { const a = document.activeElement; const app = document.getElementById('app'); return { activeId: a ? a.id || '' : '', activeText: a ? (a.textContent || '').trim().slice(0, 20) : '', appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden'), modalHidden: document.getElementById('exportModal').hidden }; })()");

        // ================= 4) 快速画像结果态：320 关闭按钮 sticky / 焦点返回 =================
        await load();
        await click('#btnQuickProfile'); await waitFor("!document.getElementById('newModal').hidden", '快速画像弹窗'); await sleep(120);
        await evaluate(`(() => { const c = document.getElementById('newCsv'); c.focus(); c.value = ${JSON.stringify(csv)}; c.dispatchEvent(new Event('input', { bubbles: true })); const q = document.getElementById('newQuestion'); q.value = '这份数据中学习时间与成绩的分布如何？'; q.dispatchEvent(new Event('input', { bubbles: true })); })()`);
        await click('#newSubmit'); await waitFor("Boolean(document.querySelector('#localResult .quick-profile-extras'))", '快速画像结果'); await sleep(180);
        const quickMeasure = async () => evaluate(`(() => {
          const modal = document.querySelector('#newModal .modal'); const mr = modal.getBoundingClientRect();
          const close = document.getElementById('btnCloseNew'); const cr = close ? close.getBoundingClientRect() : null;
          const cx = cr ? cr.left + cr.width / 2 : 0, cy = cr ? cr.top + cr.height / 2 : 0;
          const hit = cr ? document.elementFromPoint(cx, cy) : null;
          const inViewport = !!cr && cr.top >= 0 && cr.bottom <= innerHeight && cr.left >= 0 && cr.right <= innerWidth;
          const inModal = !!cr && cr.top >= mr.top - 0.5 && cr.bottom <= mr.bottom + 0.5 && cr.left >= mr.left - 0.5 && cr.right <= mr.right + 0.5;
          return {
            scrollTop: modal.scrollTop, maxScroll: modal.scrollHeight - modal.clientHeight,
            modal: { left: +mr.left.toFixed(2), top: +mr.top.toFixed(2), right: +mr.right.toFixed(2), bottom: +mr.bottom.toFixed(2), width: +mr.width.toFixed(2), height: +mr.height.toFixed(2) },
            close: cr ? { left: +cr.left.toFixed(2), top: +cr.top.toFixed(2), right: +cr.right.toFixed(2), bottom: +cr.bottom.toFixed(2), width: +cr.width.toFixed(2), height: +cr.height.toFixed(2), inViewport, inModal, hitSelf: !!hit && (hit === close || close.contains(hit)), hitTag: hit ? hit.tagName + (hit.id ? '#' + hit.id : '') : null } : null,
            closePosition: close ? getComputedStyle(close).position : null, headPosition: getComputedStyle(modal.querySelector('.modal-head')).position,
            pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }
          };
        })()`);
        const quickAtResult = await quickMeasure();
        const quickScan = await scanAll('#newModal .modal');
        await evaluate("(() => { const m = document.querySelector('#newModal .modal'); m.scrollTop = Math.min(m.scrollHeight - m.clientHeight, Math.max(400, Math.round((m.scrollHeight - m.clientHeight) * 0.5))); })()"); await sleep(150);
        const quickScrolled = await quickMeasure();
        const quickScrolledScan = await scanAll('#newModal .modal');
        await evaluate("(() => { const b = document.getElementById('btnCloseNew'); if (b) b.click(); })()"); await sleep(160);
        const quickClose = await evaluate("(() => { const a = document.activeElement; const app = document.getElementById('app'); return { activeId: a ? a.id || '' : '', modalHidden: document.getElementById('newModal').hidden, appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden') }; })()");
        await click('#btnQuickProfile'); await waitFor("!document.getElementById('newModal').hidden", '重开快速画像'); await sleep(120);
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('newModal').hidden", 'Esc 关闭快速画像'); await sleep(120);
        const quickEsc = await evaluate("(() => { const a = document.activeElement; const app = document.getElementById('app'); return { activeId: a ? a.id || '' : '', modalHidden: document.getElementById('newModal').hidden, appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden') }; })()");

        // ================= 5) 全局扫描与错误 =================
        await load();
        const globalScan = await scanAll('#app');
        const external = requests.filter((u) => /^(https?|wss?):/i.test(u));
        res.errors = { console: consoleErrors, page: pageErrors, log: logErrors, external };
        res.states = { initial, route, gate, form, exportState, focusSeq, exportAfterExpand, exportCollapsedAgain, exportClose, quickAtResult, quickScrolled, quickClose, quickEsc };
        res.scans = { initial: initialScan, route: routeScan, gate: gateScan, form: form.scan, export: exportScan, exportExpanded: exportExpandedScan, quick: quickScan, quickScrolled: quickScrolledScan, global: globalScan };
      } catch (err) {
        res.error = String(err && err.stack ? err.stack : err);
      }
      report.viewports[vp.id] = res;
      console.log(`CHROME ${vp.id} ${res.error ? 'ERROR ' + res.error.split('\n')[0] : 'done'}`);
    }
  } finally {
    try { if (cdp) cdp.close(); } catch { /* ignore */ }
    try { if (chrome) chrome.kill('SIGKILL'); } catch { /* ignore */ }
    await sleep(150);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
  return report;
}

function evaluateAll(chromeRep) {
  const checks = {}; const C = (name, val) => { checks[name] = !!val; };
  const vps = Object.values(chromeRep.viewports).filter((v) => !v.error);
  const five = vps.length === 5;
  const all = (fn) => five && vps.every(fn);
  const byId = (id) => vps.find((v) => v.id === id);
  const mobile = (v) => v.viewport[0] <= 420;
  const scansOf = (v) => Object.values(v.scans || {}).filter(Boolean);

  // 1) 320 首动作 ≤1,200px（当前 1,232 → 预期红）
  C('gateFirstAction320Ok', all((v) => { if (!mobile(v)) return true; const d = v.states.gate?.firstActionDistance; return typeof d === 'number' && d <= FIRST_ACTION_320_MAX; }));

  // 2) 1024×768 三栏每栏 ≥260px、无裁切/溢出/重叠、1024 首动作不回归
  C('gate1024ColsOk', (() => {
    const v = byId('1024x768'); if (!v) return false; const g = v.states.gate; if (!g) return false;
    const cols = g.cols || [];
    const colsOk = cols.length === 3 && cols.every((c) => c.width >= GATE_COL_1024_MIN && c.scrollW <= c.clientW + 1 && c.scrollH <= c.clientH + 1);
    const overlapOk1024 = g.colsOverlap <= 1 && g.actionOverlap <= 1;
    const scan = v.scans.gate; const formScan = v.scans.form;
    const noOverflow = g.pageOverflow.doc <= 0 && g.pageOverflow.body <= 0 && scan.overflow.doc <= 0 && scan.overflow.body <= 0 && scan.clip.items.length === 0 && formScan && formScan.overflow.doc <= 0 && formScan.overflow.body <= 0 && formScan.clip.items.length === 0;
    const firstOk = typeof g.firstActionDistance === 'number' && g.firstActionDistance <= FIRST_ACTION_1024_MAX;
    return colsOk && overlapOk1024 && noOverflow && firstOk;
  })());

  // 1440 三栏不变（宽度/间距/首动作/无重叠）
  C('gate1440ColsUnchangedOk', (() => {
    const v = byId('1440x900'); if (!v) return false; const g = v.states.gate; if (!g) return false;
    const cols = g.cols || []; const widths = cols.map((c) => c.width);
    const equal = widths.length === 3 && Math.max(...widths) - Math.min(...widths) <= 0.6;
    const inRange = widths.length === 3 && widths.every((w) => w >= GATE_COL_1440_RANGE[0] && w <= GATE_COL_1440_RANGE[1]);
    const gapOk = g.gap === '12px' && g.marginTop === '12px';
    const firstOk = typeof g.firstActionDistance === 'number' && g.firstActionDistance <= FIRST_ACTION_1440_MAX;
    const scan = v.scans.gate;
    const clean = g.colsOverlap <= 1 && g.actionOverlap <= 1 && g.pageOverflow.doc <= 0 && g.pageOverflow.body <= 0 && scan.overflow.doc <= 0 && scan.overflow.body <= 0 && scan.clip.items.length === 0;
    return equal && inRange && gapOk && firstOk && clean;
  })());

  // 3) 导出预览开关：4 设计视口无需滚到末尾即可见可点；aria-expanded/controls；焦点顺序正确
  C('exportPreviewToggleOk', (() => {
    const okVp = (id) => {
      const v = byId(id); if (!v) return false;
      const e = v.states.exportState; const a = v.states.exportAfterExpand; const c = v.states.exportCollapsedAgain; const seq = v.states.focusSeq || [];
      if (!e || !e.toggle || !a || !c) return false;
      const visibleNoScroll = e.modalBody.scrollTop === 0 && e.toggle.inViewport && e.toggle.inModal && e.toggle.inBody && e.toggle.hitSelf === true;
      const ariaOk = e.aria.expanded === 'false' && e.aria.controls === 'exportPreviewBox' && e.aria.controlsExists === true;
      const toggleOk = a.expanded === 'true' && a.boxHidden === false && a.boxVisible === true && a.preLen > 1000 && c.expanded === 'false' && c.boxHidden === true;
      const toggleIdx = seq.findIndex((x) => x && x.id === 'btnTogglePreview');
      const dlIdx = seq.findIndex((x) => x && x.download);
      const focusOrderOk = toggleIdx >= 0 && (dlIdx === -1 || toggleIdx < dlIdx);
      return visibleNoScroll && ariaOk && toggleOk && focusOrderOk;
    };
    return DESIGN4.every(okVp);
  })());

  // 4) 320 快速画像结果态关闭按钮 sticky 可见可点；Esc/焦点返回/滚动不回归
  C('quickCloseSticky320Ok', (() => {
    const okVp = (id) => {
      const v = byId(id); if (!v) return false;
      const a = v.states.quickAtResult; const s = v.states.quickScrolled;
      const ok = (m) => !!m && !!m.close && m.close.inViewport && m.close.inModal && m.close.hitSelf === true && m.pageOverflow.doc <= 0 && m.pageOverflow.body <= 0;
      return ok(a) && ok(s);
    };
    return okVp('320x720') && okVp('320x640');
  })());
  C('quickFocusReturnOk', all((v) => {
    const c = v.states.quickClose; const e = v.states.quickEsc;
    return !!c && c.modalHidden === true && c.activeId === 'btnQuickProfile' && c.appInert === false && c.appAriaHidden === null &&
      !!e && e.modalHidden === true && e.activeId === 'btnQuickProfile' && e.appInert === false && e.appAriaHidden === null;
  }));

  // 5) 亮点通用不变量（T-28A 定稿后再补具体联动/矩阵/目录断言）
  C('highlightsNoNewControlsOk', all((v) => {
    const i = v.states.initial; const r = v.states.route; if (!i || !r) return false;
    const entries = (i.entries || []).map((x) => `${x.id}:${x.entry}`);
    const routeActions = (r.actions || []).slice().sort();
    return JSON.stringify(entries) === JSON.stringify(BASELINE_ENTRIES) &&
      JSON.stringify(routeActions) === JSON.stringify(BASELINE_ROUTE_ACTIONS) &&
      i.buttonCount <= BASELINE_INITIAL_BUTTONS && r.buttonCount <= BASELINE_ROUTE_BUTTONS;
  }));
  C('highlightsNoExternalOk', all((v) => {
    const i = v.states.initial; const r = v.states.route; const e = v.states.exportState;
    const noExtRes = (i.externalResources || []).length === 0 && (e.externalResources || []).length === 0;
    const anchorsInternal = (arr) => (arr || []).every((h) => !/^(https?:)?\/\//i.test(h || ''));
    return noExtRes && anchorsInternal(i.anchors) && anchorsInternal(r.anchors) && v.errors.external.length === 0;
  }));
  C('highlights320FirstScreenNoNewScrollOk', (() => {
    const ok = (id) => {
      const v = byId(id); if (!v) return false; const w = v.states.initial?.welcome; if (!w) return false;
      return w.scrollTop === 0 && w.title?.inStream && w.entriesInStream && w.boundary?.inStream && w.boundary?.inViewportY && w.boundary?.scrollH === w.boundary?.clientH && w.boundary?.marginBottom >= 7 && w.pageOverflow.doc <= 0 && w.pageOverflow.body <= 0;
    };
    return ok('320x720') && ok('320x640');
  })());
  C('highlightsRealDataOnlyOk', all((v) => {
    const i = v.states.initial; const a = v.states.exportAfterExpand;
    if (!i || !a) return false;
    const extClean = v.errors.external.length === 0 && (i.externalResources || []).length === 0 && (v.states.exportState?.externalResources || []).length === 0;
    const bundleReal = a.preLen > 1000 && a.hasRealMarkers === true;
    const hl = i.highlights || { containers: 0, numbers: [] };
    const previewNums = new Set(a.previewNumbers || []);
    const hlNumsOk = hl.containers === 0 || (hl.numbers || []).every((n) => previewNums.has(n));
    return extClean && bundleReal && hlNumsOk;
  }));

  // 7) 5 视口全局：0 横向溢出/裁切/重叠/字号越界/运行时错误/外链
  C('noOverflowClipOk', all((v) => scansOf(v).every((s) => s.overflow.doc <= 0 && s.overflow.body <= 0 && s.clip && s.clip.items.length === 0)));
  C('noOverlapOk', all((v) => {
    const w = v.states.initial?.welcome; const g = v.states.gate; const e = v.states.exportState;
    if (!w || !g || !e) return false;
    return Object.values(w.overlaps || {}).every((x) => x <= 1) && g.colsOverlap <= 1 && g.actionOverlap <= 1 && e.buttonOverlap <= 1;
  }));
  C('typographyOk', all((v) => scansOf(v).every((s) => s.typo && s.typo.offenders.length === 0)));
  C('zeroErrorsExternalOk', all((v) => v.errors && v.errors.console.length === 0 && v.errors.page.length === 0 && v.errors.log.length === 0 && v.errors.external.length === 0));

  // 观察项（不门控）
  const observations = [];
  const btns1440 = byId('1440x900')?.states.gate?.actions || [];
  const btns1024 = byId('1024x768')?.states.gate?.actions || [];
  const btns768 = byId('768x1024')?.states.gate?.actions || [];
  const form1440 = byId('1440x900')?.states.form?.buttons || [];
  const form320 = byId('320x720')?.states.form?.buttons || [];
  const uniq = (arr) => Array.from(new Set(arr));
  observations.push({
    id: 'O-T28-01', name: 'desktop-action-form-button-size', status: 'pending-design', gating: false,
    measured: { actionHeights1440: uniq(btns1440.map((b) => b.h)), actionHeights1024: uniq(btns1024.map((b) => b.h)), actionHeights768: uniq(btns768.map((b) => b.h)), formHeights1440: uniq(form1440.map((b) => b.h)), formHeights320: uniq(form320.map((b) => b.h)) },
    note: '桌面动作/表单按钮实测 28px（320 为 40px）；T-28A 定稿 32–36px 或热区口径后再转门控，当前仅记录不门控'
  });
  const t640 = byId('320x640')?.states.exportState?.toggle;
  observations.push({
    id: 'O-T28-02', name: 'export-preview-toggle-320x640', status: 'recorded-non-gating', gating: false,
    measured: t640 ? { inViewport: t640.inViewport, inModal: t640.inModal, hitSelf: t640.hitSelf, topFromModal: t640.topFromModal } : null,
    note: '导出预览开关门控按 T-28A 口径为 4 视口（1440/1024/768/320×720）；320×640 仅记录不门控'
  });
  observations.push({
    id: 'O-T28-03', name: 'highlights-specific-assertions-pending', status: 'pending-t28a-final', gating: false,
    measured: { containers: uniq(vps.map((v) => v.states.initial?.highlights?.containers ?? -1)) },
    note: 'T-28A 定稿后再补具体联动/矩阵/目录断言；当前仅断通用不变量（无新增按钮/入口/路由、无外链、320×640/720 首屏不新增滚动、展示数据只来自现有真实 bundle）'
  });

  const details = {
    release: chromeRep.release || null,
    vps: vps.map((v) => ({ id: v.id, error: v.error })),
    gate: vps.map((v) => ({ id: v.id, firstActionDistance: v.states.gate?.firstActionDistance ?? null, cardWidth: v.states.gate?.cardWidth ?? null, gap: v.states.gate?.gap ?? null, cols: (v.states.gate?.cols || []).map((c) => ({ col: c.col, left: c.left, width: c.width, scrollW: c.scrollW, clientW: c.clientW })), actions: (v.states.gate?.actions || []).slice(0, 3), formButtons: v.states.form?.buttons || null, colsOverlap: v.states.gate?.colsOverlap ?? null, actionOverlap: v.states.gate?.actionOverlap ?? null })),
    exportToggle: vps.map((v) => ({ id: v.id, toggle: v.states.exportState?.toggle || null, modalBody: v.states.exportState?.modalBody || null, aria: v.states.exportState?.aria || null, activeId: v.states.exportState?.activeId || '', focusSeq: v.states.focusSeq || [], afterExpand: v.states.exportAfterExpand ? { expanded: v.states.exportAfterExpand.expanded, boxHidden: v.states.exportAfterExpand.boxHidden, boxVisible: v.states.exportAfterExpand.boxVisible, preLen: v.states.exportAfterExpand.preLen, hasRealMarkers: v.states.exportAfterExpand.hasRealMarkers } : null, collapsedAgain: v.states.exportCollapsedAgain || null, exportClose: v.states.exportClose || null })),
    quickProfile: vps.map((v) => ({ id: v.id, atResult: v.states.quickAtResult || null, scrolled: v.states.quickScrolled || null, close: v.states.quickClose || null, esc: v.states.quickEsc || null })),
    highlights: vps.map((v) => ({ id: v.id, initial: v.states.initial ? { entries: v.states.initial.entries, buttonCount: v.states.initial.buttonCount, anchors: v.states.initial.anchors, externalResources: v.states.initial.externalResources, highlights: v.states.initial.highlights, welcome: v.states.initial.welcome } : null, route: v.states.route || null })),
    scans: vps.map((v) => ({ id: v.id, scans: Object.entries(v.scans || {}).map(([k, s]) => ({ state: k, overflow: s.overflow, clip: s.clip?.items?.length ?? -1, clipItems: s.clip?.items || [], typo: s.typo?.offenders?.length ?? -1, typoOffenders: s.typo?.offenders || [] })) })),
    errors: vps.map((v) => ({ id: v.id, errors: v.errors || null })),
    observations
  };
  return { checks, details, observations };
}

function buildFindings(checks, details) {
  const F = []; const add = (id, severity, title, files, repro, expected, actual, fix, test) => F.push({ id, severity, title, files, repro, expected, actual, suggestedFix: fix, suggestedTest: test });
  const byId = (id) => (details.gate || []).find((x) => x.id === id);
  if (!checks.releaseConstantMatches) add('F-T28-00', 'P1', 'release 常量与产物字节/SHA-256 不一致', ['tests/redteam/t28a-highlight-selftest.mjs'], '读取 release/study-agent.html 与 EXPECT_RELEASE_BYTES/SHA 比较。', 'release 字节与 SHA-256 与基线一致。', JSON.stringify(details.release || {}), '同步真实新 release 常量后复验。', 'T28.release-constant');
  if (!checks.gateFirstAction320Ok) add('F-T28-01', 'P1', '320 首动作距离超过 1,200px（T-28A 收紧口径）', ['src/ui/styles.css (gate-board / ≤420)', 'src/ui/app.js (闸门列顺序/前置信息)'], '320×720 与 320×640 进入人工闸门，测量首个 [data-gate-action="accept"] 相对 #gateCard 顶部距离。', '≤1,200px。', JSON.stringify((details.gate || []).filter((x) => x.id.startsWith('320')).map((x) => ({ id: x.id, firstActionDistance: x.firstActionDistance }))), '压缩 320 闸门前置信息/间距使首动作 ≤1,200px，不弱化主张顺序与可读性。', 'T28.gate-first-action-320');
  if (!checks.gate1024ColsOk) add('F-T28-02', 'P1', '1024×768 三栏每栏 <260px 或裁切/溢出/重叠/首动作回归', ['src/ui/styles.css (1024–1279 三栏/侧栏/流内边距)', 'src/ui/app.js (闸门三栏)'], '1024×768 进入人工闸门，读取 #gateBoard > .gate-col 宽度/scrollWidth、首动作距离、重叠与扫描结果。', '三栏每栏 ≥260px、无裁切/溢出/重叠、1024 首动作 ≤308px（基线 306.75 不回归）。', JSON.stringify(byId('1024x768') || {}), '在 1024–1279 压缩侧栏/流内边距或调整栅格，使三栏 ≥260px 且不回归首动作与 1440。', 'T28.gate-1024-cols');
  if (!checks.gate1440ColsUnchangedOk) add('F-T28-03', 'P1', '1440×900 三栏/间距/首动作回归', ['src/ui/styles.css (gate-board 桌面)', 'src/ui/app.js'], '1440×900 进入人工闸门，读取三栏宽度、gap/margin、首动作与重叠/溢出。', '1440 三栏不变：3 栏 362–365px、gap 12px、首动作 ≤280px、无裁切/溢出/重叠。', JSON.stringify(byId('1440x900') || {}), '保持 1440 桌面三栏既有规格，修复 1024 时不得改变 1440。', 'T28.gate-1440-unchanged');
  if (!checks.exportPreviewToggleOk) add('F-T28-04', 'P1', '导出预览开关需滚到末尾才可见（4 设计视口）', ['src/ui/app.js:2881-2883 (renderExportModalIfOpen)', 'src/ui/styles.css (preview-toggle-row / export modal)'], '可定稿后打开导出弹窗，在 modal-body scrollTop=0 时测量 #btnTogglePreview 是否在弹窗/视口内、hit-test 可点、aria-expanded/controls 与 Tab 顺序；点击展开/收起。', '1440/1024/768/320×720 无需滚动即可见可点；aria-expanded=false→true→false；aria-controls=exportPreviewBox；Tab 顺序在页脚下载按钮前到达开关；展开后预览可见且长度 >1000。', JSON.stringify(details.exportToggle || []), '将预览开关前移到清单/研究档案预览标题附近（保留 aria 与展开收起行为）。', 'T28.export-preview-toggle');
  if (!checks.quickCloseSticky320Ok) add('F-T28-05', 'P1', '320 快速画像结果态关闭按钮随内容滚出（未 sticky）', ['src/ui/styles.css (modal-head / modal-close / #newModal .modal)', 'src/ui/app.js (renderNewModal)'], '320×720 与 320×640 打开快速画像，粘贴真实 UCI CSV 生成结果后读取 #btnCloseNew 位置/命中；再滚动 modal 到中部复测。', '结果态与滚动后关闭按钮均在弹窗/视口内可见可点（sticky 头部或固定关闭）。', JSON.stringify((details.quickProfile || []).filter((x) => x.id.startsWith('320'))), '为 320 快速画像弹窗头部/关闭按钮增加 sticky 或固定定位，保持滚动与焦点返回不回归。', 'T28.quick-close-sticky-320');
  if (!checks.quickFocusReturnOk) add('F-T28-06', 'P1', '快速画像关闭/Esc 后焦点未返回或背景隔离未恢复', ['src/ui/app.js (closeNewModal / syncModalBackgroundIsolation)'], '点击 #btnCloseNew 与按 Esc 关闭快速画像，读取 activeElement 与 #app inert/aria-hidden。', '两种关闭方式焦点均回 #btnQuickProfile，弹窗 hidden，背景隔离恢复。', JSON.stringify((details.quickProfile || []).map((x) => ({ id: x.id, close: x.close, esc: x.esc }))), '修正关闭后的焦点返回与 inert/aria 恢复。', 'T28.quick-focus-return');
  if (!checks.highlightsNoNewControlsOk) add('F-T28-07', 'P1', '亮点改动新增了按钮/入口/路由（违反通用不变量）', ['src/ui/app.js (welcomeHTML / routeResult / 亮点渲染)', 'src/ui/template.html'], '初始空态与路由回执后统计 [data-entry]、#app button、[data-route-action]。', '入口仍为 2 个既有入口、路由动作仍为 3 个既有动作、按钮数不超过基线（初始 22 / 路由 23）。', JSON.stringify((details.highlights || []).map((x) => ({ id: x.id, entries: x.initial?.entries, buttonCount: x.initial?.buttonCount, route: x.route }))), '亮点仅作展示/信息层，不新增按钮、入口或路由。', 'T28.highlights-no-new-controls');
  if (!checks.highlightsNoExternalOk) add('F-T28-08', 'P1', '亮点/页面引入外链资源或外部请求', ['src/ui/app.js', 'src/ui/template.html', 'src/ui/styles.css'], '各状态扫描 a[href]/img/script/link 外链与 CDP Network 外部请求。', '0 外链资源、0 外部请求、所有链接为页内锚点。', JSON.stringify((details.errors || []).map((x) => ({ id: x.id, external: x.errors?.external, anchors: (details.highlights || []).find((h) => h.id === x.id)?.initial?.anchors }))), '移除外链资源/请求，保持离线单文件。', 'T28.highlights-no-external');
  if (!checks.highlights320FirstScreenNoNewScrollOk) add('F-T28-09', 'P1', '320×640/720 首屏新增滚动或边界句不再完整可见', ['src/ui/styles.css (≤420 welcome)', 'src/ui/app.js (welcomeHTML)'], '320×640 与 320×720 初始页读取 #stream scrollTop、标题/双入口/边界句 inStream、边界句内部 scrollHeight/clientHeight 与余量。', 'scrollTop=0、标题/双入口/边界句完整在 #stream 首屏、边界句 57=57 且余量 ≥7px、无横向溢出。', JSON.stringify((details.highlights || []).filter((x) => x.id.startsWith('320')).map((x) => ({ id: x.id, welcome: x.initial?.welcome }))), '保持 320 首屏现有高度预算，亮点不得挤占首屏或新增滚动。', 'T28.highlights-320-first-screen');
  if (!checks.highlightsRealDataOnlyOk) add('F-T28-10', 'P1', '亮点展示数据非来自现有真实 bundle/无真实数据标记', ['src/ui/app.js (亮点数据来源)', 'src/ui/generated-data.js'], '展开导出预览读取真实数据标记（395/UCI/CC-BY-4.0）；若存在亮点容器则其数字须出现在导出预览文本中。', '无外链数据源；导出预览含真实数据标记；亮点容器数字 ⊆ 现有真实 bundle/预览数字。', JSON.stringify((details.highlights || []).map((x) => ({ id: x.id, highlights: x.initial?.highlights })).concat([{ export: (details.exportToggle || []).map((x) => ({ id: x.id, afterExpand: x.afterExpand })) }])), '亮点仅引用现有真实 bundle 数据，不写死/编造新数字或引用。', 'T28.highlights-real-data-only');
  if (!checks.noOverflowClipOk) add('F-T28-11', 'P1', '5 视口存在横向溢出或裁切', ['src/ui/styles.css', 'src/ui/app.js'], '各状态扫描 document/body 横向溢出与 clipScan。', '0 横向溢出、0 裁切。', JSON.stringify((details.scans || []).map((x) => ({ id: x.id, bad: x.scans.filter((s) => s.overflow.doc > 0 || s.overflow.body > 0 || s.clip > 0) }))), '修复溢出/裁切样式。', 'T28.overflow-clip');
  if (!checks.noOverlapOk) add('F-T28-12', 'P1', '关键元素/按钮/弹窗重叠', ['src/ui/styles.css (welcome / gate / export modal)'], '扫描首屏元素、闸门列/动作按钮、导出弹窗按钮重叠面积。', '关键元素/按钮无重叠。', JSON.stringify((details.gate || []).map((x) => ({ id: x.id, colsOverlap: x.colsOverlap, actionOverlap: x.actionOverlap }))), '调整布局/间距。', 'T28.overlap');
  if (!checks.typographyOk) add('F-T28-13', 'P1', '可见文本字号越界（不在允许档位）', ['src/ui/styles.css'], '各状态扫描可见文本 font-size。', '字号在允许档位（7.5/11/12/13/14/16/18/27）内。', JSON.stringify((details.scans || []).map((x) => ({ id: x.id, typo: x.scans.filter((s) => s.typo > 0).map((s) => ({ state: s.state, offenders: s.typoOffenders })) }))), '统一字号 tokens。', 'T28.typography');
  if (!checks.zeroErrorsExternalOk) add('F-T28-14', 'P1', '运行期 console/page/log 错误或外部请求', ['src/ui/app.js'], '5 视口监听 CDP 错误与外部请求。', '0 运行时错误、0 外部请求。', JSON.stringify(details.errors), '修复错误/外链。', 'T28.zero-errors');
  return F;
}

const report = { ok: false, policy: 'P0/P1 failures exit 1; P2/observations recorded and exit 0', auditComplete: false, startedAt: new Date().toISOString(), release: null, browser: null, viewports: {}, checks: {}, failedChecks: [], findings: [], observations: [], details: {} };
try {
  const relBuf = readFileSync(args.html); const relSha = sha256(relBuf);
  const releaseOk = relBuf.length === EXPECT_RELEASE_BYTES && relSha === EXPECT_RELEASE_SHA;
  report.release = { bytes: relBuf.length, sha256: relSha, expectBytes: EXPECT_RELEASE_BYTES, expectSha: EXPECT_RELEASE_SHA, ok: releaseOk };
  const chromeRep = await auditChrome(); chromeRep.release = report.release;
  report.browser = chromeRep.browser; report.viewports = chromeRep.viewports;
  const ev = evaluateAll(chromeRep); const allChecks = { releaseConstantMatches: releaseOk, ...ev.checks };
  report.checks = allChecks; report.failedChecks = Object.entries(allChecks).filter(([, v]) => !v).map(([k]) => k); report.details = ev.details; report.observations = ev.observations;
  const raw = buildFindings(allChecks, ev.details); const rank = { P0: 0, P1: 1, P2: 2 };
  raw.sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9) || a.id.localeCompare(b.id)); raw.forEach((f, i) => { f.id = `F-T28-${String(i + 1).padStart(2, '0')}`; });
  report.findings = raw; const p0 = raw.filter((f) => f.severity === 'P0'), p1 = raw.filter((f) => f.severity === 'P1'), p2 = raw.filter((f) => f.severity === 'P2');
  report.gating = { policy: report.policy, openP0: p0.length, openP1: p1.length, openP2: p2.length, openP0P1: p0.length + p1.length };
  report.auditComplete = true; report.ok = p0.length + p1.length === 0; report.finishedAt = new Date().toISOString();
  mkdirSync(dirname(args.report), { recursive: true }); writeFileSync(args.report, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, auditComplete: true, policy: report.policy, browser: report.browser, release: report.release, checksPassed: `${Object.values(allChecks).filter(Boolean).length}/${Object.keys(allChecks).length}`, failedChecks: report.failedChecks, gating: report.gating, observations: report.observations.map((o) => ({ id: o.id, name: o.name, status: o.status, measured: o.measured })), findings: report.findings.map((f) => ({ id: f.id, severity: f.severity, title: f.title })), report: args.report }, null, 2));
  process.exitCode = report.ok ? 0 : 1;
} catch (err) {
  report.error = String(err && err.stack ? err.stack : err);
  try { mkdirSync(dirname(args.report), { recursive: true }); writeFileSync(args.report, JSON.stringify(report, null, 2)); } catch { /* ignore */ }
  console.error('FATAL', report.error); process.exitCode = 1;
}
