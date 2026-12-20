// T-26B 体验与微交互红队自动化基线（真实 Chrome/CDP；支持 CHROME_BIN）
// 视口：1440x900 / 1024x768 / 768x1024 / 640x900 / 320x720 / 320x640；输出 private/t26a/report.json。
// 口径：内部自动化走查（非真人测试；非真实读屏器/语音实测）。P0/P1 失败退出码 1；P2 记为 findings 可退出 0（见 report.policy）。
// 只读 release/study-agent.html、src/data 真实 UCI CSV；不改产品代码。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const args = { html: join(root, 'release/study-agent.html'), report: join(root, 'private/t26a/report.json') };
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--html') args.html = resolve(process.argv[++i]);
  else if (process.argv[i] === '--report') args.report = resolve(process.argv[++i]);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
// T-27D 门控复验：工程 T-27C PR #83 head 0cd8ad8 的 release 常量
const EXPECT_RELEASE_BYTES = 699675;
const EXPECT_RELEASE_SHA = '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba';
const VIEWPORTS = [
  { id: '1440x900', w: 1440, h: 900 },
  { id: '1024x768', w: 1024, h: 768 },
  { id: '768x1024', w: 768, h: 1024 },
  { id: '640x900', w: 640, h: 900 },
  { id: '320x720', w: 320, h: 720 },
  { id: '320x640', w: 320, h: 640 }
];
const LONG_Q = '请分析这份关于高中生学习时间与数学成绩关系的本地 CSV 数据，重点关注学习时间、缺勤次数、家庭支持与最终成绩 G3 之间的观察性关联，并说明样本量、缺失值与分组差异；\nPlease also check English column names & symbols: <alpha> "beta" (n=395), r<=0.5, 95% CI — 不要编造引用或因果结论。' + '（补充说明：这是长问题输入测试，包含中文、换行、English、标点与符号，用于验证输入与路由回执不溢出。）'.repeat(2);
const QUICK_LONG_Q = '请分析本地 CSV 中学习时间、缺勤、家庭支持与数学成绩 G3 的关系（长问题标题测试）'.repeat(3);
const CONTRAST_MIN = 5.0;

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

function contrastScanFn() {
  function parse(s) { const m = String(s || '').match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); if (p.length < 3 || p.some((n) => !isFinite(n))) return null; return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  function over(f, b) { const a = f.a + b.a * (1 - f.a); if (a <= 0) return { r: 255, g: 255, b: 255, a: 0 }; return { r: (f.r * f.a + b.r * b.a * (1 - f.a)) / a, g: (f.g * f.a + b.g * b.a * (1 - f.a)) / a, b: (f.b * f.a + b.b * b.a * (1 - f.a)) / a, a }; }
  function lum(c) { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function ratio(a, b) { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
  function visible(el) { if (!el || el.nodeType !== 1) return false; if (el.closest('[hidden]') || el.closest('.sr-only')) return false; const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false; const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false; if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false; return true; }
  function effBg(el) { const layers = []; let n = el; while (n && n.nodeType === 1) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0) layers.push(c); if (c && c.a >= 1) break; n = n.parentElement; } let bg = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 }; for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg); return bg; }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let nodes = 0, min = Infinity, minText = ''; const bad = []; let cur;
  while ((cur = walker.nextNode())) {
    const t = String(cur.nodeValue || '').replace(/\s+/g, ' ').trim(); if (!t) continue;
    const el = cur.parentElement; if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
    if (!visible(el)) continue;
    const st = getComputedStyle(el); const fg = parse(st.color); if (!fg) continue;
    const bg = effBg(el); const r = ratio(over(fg, bg), bg); nodes++;
    if (r < min) { min = r; minText = t.slice(0, 50); }
    if (r + 1e-6 < 5.0) bad.push({ text: t.slice(0, 60), ratio: +r.toFixed(2), threshold: 5.0, size: parseFloat(st.fontSize) || 13 });
  }
  return { nodes, minRatio: +(Number.isFinite(min) ? min : 0).toFixed(2), minText, violationCount: bad.length, violations: bad.slice(0, 8) };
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
function headingScanExpr(rootSel) {
  return `(() => {
    const root = document.querySelector(${JSON.stringify(rootSel)}); if (!root) return [];
    const out = [];
    for (const h of root.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
      const st = getComputedStyle(h); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
      if (h.closest('[hidden]')) continue;
      const r = h.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) continue;
      out.push({ level: Number(h.tagName.slice(1)), text: (h.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60), id: h.id || '' });
    }
    return out;
  })()`;
}

async function auditChrome() {
  const report = { browser: null, viewports: {} };
  const browserPath = findBrowser();
  const profileDir = mkdtempSync(join(tmpdir(), 't26a-profile-'));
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
    const activeInfo = async () => evaluate(`(() => { const el = document.activeElement; if (!el) return null; const r = el.getBoundingClientRect(); return { id: el.id || '', tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60), visible: r.width > 0 && r.height > 0 }; })()`);
    const scanAll = async (sel) => {
      const overflow = await evaluate(`(() => ({ doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }))()`);
      const clip = await evaluate(clipScanExpr(sel));
      const contrast = await evaluate(`(${contrastScanFn.toString()})()`);
      const typo = await evaluate(typoScanExpr(sel));
      const headings = await evaluate(headingScanExpr(sel));
      return { overflow, clip, contrast, typo, headings };
    };
    const focusCheck = async (selectors) => evaluate(`(() => { const out = []; for (const sel of ${JSON.stringify(selectors)}) { const el = document.querySelector(sel); if (!el) { out.push({ sel, missing: true }); continue; } const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) { out.push({ sel, hidden: true }); continue; } if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); const s0 = getComputedStyle(el); const pEl = el.parentElement; const p0 = pEl ? getComputedStyle(pEl) : null; const before = { border: s0.borderColor, shadow: s0.boxShadow, pBorder: p0 ? p0.borderColor : '', pShadow: p0 ? p0.boxShadow : '' }; el.focus(); const s = getComputedStyle(el); const p1 = pEl ? getComputedStyle(pEl) : null; const outlineOk = s.outlineStyle === 'solid' && parseFloat(s.outlineWidth) >= 2; const changeOk = s.borderColor !== before.border || s.boxShadow !== before.shadow || (p1 && (p1.borderColor !== before.pBorder || p1.boxShadow !== before.pShadow)); out.push({ sel, outlineStyle: s.outlineStyle, outlineWidth: s.outlineWidth, outlineColor: s.outlineColor, outlineOffset: s.outlineOffset, ring: outlineOk || changeOk, outlineOk, changeOk, active: document.activeElement === el }); } return out; })()`);
    await send('Page.enable'); await send('Runtime.enable'); await send('DOM.enable'); await send('Accessibility.enable'); await send('Network.enable'); await send('Log.enable');
    let requests = [], consoleErrors = [], pageErrors = [], logErrors = [];
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); });
    cdp.on('Runtime.exceptionThrown', (p) => { const d = p.exceptionDetails || {}; pageErrors.push(d.exception?.description || d.text || 'exception'); });
    cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) requests.push(p.request.url); });
    cdp.on('Log.entryAdded', (p) => { const e = p.entry || {}; if (e.level === 'error') logErrors.push(`${e.source || ''}: ${e.text || ''}`); });

    const csv = readFileSync(join(root, 'src/data/uci-student-performance/student-mat.csv'), 'utf8');
    const longCol = '超长中文列名用于验证宽表横向滚动与换行不溢出_' + '学习时间与成绩关系观察指标'.repeat(5);
    const specialCol = '符号<列>&"引号"\'单引号\'';
    const wideHeader = ['姓名', '成绩', longCol, specialCol, '列A_1', '列B_2', '列C_3', '列D_4', '列E_5', '列F_6', '列G_7', '列H_8'].join(',');
    const wideRows = Array.from({ length: 4 }, (_, r) => ['学生' + (r + 1), String(60 + r * 5), String(r + 1), String(r * 2), String(10 + r), String(20 + r), String(30 + r), String(40 + r), String(50 + r), String(60 + r), String(70 + r), String(80 + r)].join(',')).join('\n');
    const wideCsv = wideHeader + '\n' + wideRows + '\n';

    for (const vp of VIEWPORTS) {
      requests = []; consoleErrors = []; pageErrors = []; logErrors = [];
      const res = { id: vp.id, viewport: [vp.w, vp.h], states: {}, errors: null, error: null };
      const load = async () => { await send('Page.navigate', { url: pathToFileURL(args.html).href }); await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '初始化'); await sleep(110); };
      await send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: false });
      await send('Emulation.setEmulatedMedia', { features: [] });
      try {
        // ================= 1) 首屏空态：320×640/720/≥421 首屏、双入口规格、焦点环、hover/active、长问题 =================
        await load();
        const welcome = await evaluate(`(() => {
          const ids = ['btnQuickProfile', 'btnLoadDemo']; const els = ids.map((id) => document.getElementById(id));
          const overlap = (a, b) => a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0;
          const info = els.map((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return { id: el.id, text: el.textContent.trim().replace(/\\s+/g, ' '), label: el.getAttribute('aria-label') || '', visible: r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden', rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }, style: { padding: s.padding, minHeight: s.minHeight, inlineHeight: el.style.height || '', clientH: el.clientHeight, scrollH: el.scrollHeight } }; });
          const entriesGap = getComputedStyle(document.getElementById('welcomeEntries')).gap;
          const streamEl = document.getElementById('stream'); const sr = streamEl?.getBoundingClientRect();
          const inStream = (r) => !!sr && r.width > 0 && r.height > 0 && r.left >= sr.left - 1 && r.right <= sr.right + 1 && r.top >= sr.top - 0.5 && r.bottom <= sr.bottom + 0.5;
          const title = document.getElementById('welcomeTitle'); const tr = title?.getBoundingClientRect();
          const boundary = document.getElementById('welcomeBoundary'); const br = boundary?.getBoundingClientRect();
          const mechs = Array.from(document.querySelectorAll('.welcome-mech')).map((m) => m.getBoundingClientRect());
          const entriesRect = info.map((x) => x.rect);
          const overlaps = { titleEntries: tr ? entriesRect.reduce((a, r) => a + overlap(tr, r), 0) : 0, entries: overlap(entriesRect[0], entriesRect[1]), titleBoundary: tr && br ? overlap(tr, br) : 0, entriesBoundary: br ? entriesRect.reduce((a, r) => a + overlap(br, r), 0) : 0, boundaryMechs: br ? mechs.reduce((a, r) => a + overlap(br, r), 0) : 0 };
          return { info, entriesGap, streamRect: sr ? { left: sr.left, top: sr.top, right: sr.right, bottom: sr.bottom } : null, streamScrollTop: streamEl ? streamEl.scrollTop : null,
            title: tr ? { text: title.textContent.trim(), visible: tr.width > 0 && tr.height > 0, rect: { left: tr.left, top: tr.top, right: tr.right, bottom: tr.bottom }, inStream: inStream(tr) } : null,
            entriesInStream: info.every((x) => inStream(x.rect)),
            boundary: br ? { text: boundary.textContent.trim(), visible: br.width > 0 && br.height > 0, scrollW: boundary.scrollWidth, clientW: boundary.clientWidth, scrollH: boundary.scrollHeight, clientH: boundary.clientHeight, marginBottom: sr ? +(sr.bottom - br.bottom).toFixed(2) : null, rect: { left: br.left, top: br.top, right: br.right, bottom: br.bottom }, inStream: inStream(br), inViewportY: br.top >= -1 && br.bottom <= innerHeight + 1 } : null,
            overlaps, pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth } };
        })()`);
        const initialScan = await scanAll('#stream');
        await press('Tab', 'Tab', 9); await sleep(70);
        const focusInitial = await focusCheck(['#btnQuickProfile', '#btnLoadDemo', '#questionInput', '#btnWbToggle']);
        // hover / active 反馈（在 #btnLoadDemo 上；测量后释放点击并重新加载）
        const hoverActive = await (async () => {
          const pos = await evaluate("(() => { const el = document.getElementById('btnLoadDemo'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
          const styleExpr = "(() => { const el = document.getElementById('btnLoadDemo'); const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return { bg: s.backgroundColor, border: s.borderColor, color: s.color, shadow: s.boxShadow, transform: s.transform, opacity: s.opacity, filter: s.filter, w: r.width, h: r.height }; })()";
          const base = await evaluate(styleExpr);
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x, y: pos.y }); await sleep(260);
          const hover = await evaluate(styleExpr);
          await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pos.x, y: pos.y, button: 'left', clickCount: 1 }); await sleep(180);
          const active = await evaluate(styleExpr);
          await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pos.x, y: pos.y, button: 'left', clickCount: 1 }); await sleep(100);
          return { base, hover, active };
        })();
        // 长问题输入与路由回执
        await load();
        const longQ = await evaluate(`(() => { const ta = document.getElementById('questionInput'); if (!ta) return null; ta.focus(); ta.value = ${JSON.stringify(LONG_Q)}; ta.dispatchEvent(new Event('input', { bubbles: true })); const r = ta.getBoundingClientRect(); const s = getComputedStyle(ta); return { valueLen: ta.value.length, expectedLen: ${LONG_Q.length}, scrollW: ta.scrollWidth, clientW: ta.clientWidth, height: r.height, pageOverflowDoc: document.documentElement.scrollWidth - innerWidth, pageOverflowBody: document.body.scrollWidth - innerWidth }; })()`);
        await click('#btnRun'); await waitFor("Boolean(document.getElementById('routeResult'))", '长问题路由回执'); await sleep(160);
        const route = await evaluate(`(() => { const el = document.getElementById('routeResult'); const r = el.getBoundingClientRect(); const text = el.textContent.trim().replace(/\\s+/g, ' '); return { visible: r.width > 0 && r.height > 0, scrollW: el.scrollWidth, clientW: el.clientWidth, rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom }, textLen: text.length, hasInvalid: /undefined|NaN|\\[object Object\\]/.test(text), pageOverflowDoc: document.documentElement.scrollWidth - innerWidth, pageOverflowBody: document.body.scrollWidth - innerWidth, streamOverflowX: document.getElementById('stream').scrollWidth - document.getElementById('stream').clientWidth }; })()`);
        const routeScan = await scanAll('#stream');
        res.states.initial = { welcome, scan: initialScan, focusInitial, hoverActive, longQ, route, routeScan };

        // ================= 2) 快速画像：错误 aria 恢复、长问题/宽表、折叠展开、Toast、焦点返回 =================
        await load();
        await click('#btnQuickProfile'); await waitFor("!document.getElementById('newModal').hidden", '快速画像弹窗'); await sleep(140);
        const modalOpenState = await evaluate("(() => ({ appInert: !!document.getElementById('app').inert, appAriaHidden: document.getElementById('app').getAttribute('aria-hidden'), activeId: document.activeElement?.id || '', activeInsideModal: !!document.activeElement?.closest('#newModal') }))()");
        await press('Tab', 'Tab', 9); await sleep(40);
        const focusQuick = await focusCheck(['#newCsv']);
        await evaluate("(() => { const c = document.getElementById('newCsv'); c.focus(); c.value = ''; c.dispatchEvent(new Event('input', { bubbles: true })); })()");
        await click('#newSubmit'); await sleep(160);
        const errState = await evaluate("(() => { const e = document.querySelector('#newModal .form-error'); const c = document.getElementById('newCsv'); const errId = e?.id || ''; const cd = (c?.getAttribute('aria-describedby') || '').split(/\\s+/).filter(Boolean); const targetText = cd.map((i) => document.getElementById(i)?.textContent.trim() || '').filter(Boolean).join(' '); const errText = e?.textContent.trim() || ''; return { errorExists: !!e, role: e?.getAttribute('role') || '', text: errText, ariaInvalid: c?.getAttribute('aria-invalid'), describedby: c?.getAttribute('aria-describedby') || '', descTargetsError: !!errId && cd.includes(errId) && targetText.includes(errText), activeId: document.activeElement?.id || '' }; })()");
        // 输入有效 CSV 后错误与 aria 恢复（不提交）
        await evaluate(`(() => { const c = document.getElementById('newCsv'); c.focus(); c.value = ${JSON.stringify('a,b\n1,2\n')}; c.dispatchEvent(new Event('input', { bubbles: true })); })()`); await sleep(100);
        const errRecovery = await evaluate("(() => { const c = document.getElementById('newCsv'); return { errorExists: !!document.querySelector('#newModal .form-error'), ariaInvalid: c?.getAttribute('aria-invalid'), describedby: c?.getAttribute('aria-describedby') }; })()");
        // 真实 CSV + 长问题
        await evaluate(`(() => { const c = document.getElementById('newCsv'); c.focus(); c.value = ${JSON.stringify(csv)}; c.dispatchEvent(new Event('input', { bubbles: true })); const q = document.getElementById('newQuestion'); q.value = ${JSON.stringify(QUICK_LONG_Q)}; q.dispatchEvent(new Event('input', { bubbles: true })); })()`);
        await click('#newSubmit'); await waitFor("Boolean(document.querySelector('#localResult .quick-profile-extras'))", '快速画像真实 CSV 结果'); await sleep(180);
        const quick = await evaluate(`(() => {
          const modal = document.querySelector('#newModal .modal'); const mr = modal.getBoundingClientRect();
          const rt = document.getElementById('localResultTitle'); const rr = rt.getBoundingClientRect(); const fullQ = document.querySelector('#localResult .lr-question-full');
          const tables = Array.from(document.querySelectorAll('#newModal table')).map((t) => ({ caption: t.querySelector('caption')?.textContent.trim() || '', ariaLabel: t.getAttribute('aria-label') || '', rows: t.querySelectorAll('tbody tr').length, ths: Array.from(t.querySelectorAll('th')).map((th) => th.getAttribute('scope') || '') }));
          const wraps = Array.from(document.querySelectorAll('#newModal .stat-table-wrap')).map((w) => { const r = w.getBoundingClientRect(); return { aria: w.getAttribute('aria-label') || '', overflowX: getComputedStyle(w).overflowX, scrollW: w.scrollWidth, clientW: w.clientWidth, fits: r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 }; });
          const svgs = Array.from(document.querySelectorAll('#newModal svg[role="img"]')).map((s) => ({ label: s.getAttribute('aria-label') || '', desc: s.querySelector('desc')?.textContent || '' }));
          const dl = document.querySelector('#newModal [data-profile-download]'); const dr = dl?.getBoundingClientRect();
          const follows = (a, b) => !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING));
          const dlOrder = dl ? { beforeGrid: follows(dl, document.querySelector('#localResult .dp-grid')), beforeCharts: follows(dl, document.querySelector('#localResult .quick-profile-charts')), beforeExtrasTables: follows(dl, document.querySelector('#localResult .quick-data-tables')), beforeColumns: follows(dl, document.querySelector('#localResult .stat-table-wrap[aria-label^="字段概览表"]')), beforeStats: follows(dl, document.querySelector('#localResult .stat-table-wrap[aria-label^="描述统计表"]')) } : null;
          return { modal: { fits: mr.left >= -1 && mr.right <= innerWidth + 1 && mr.top >= -1 && mr.bottom <= innerHeight + 1, top: mr.top, bottom: mr.bottom }, resultTitle: { text: rt.textContent.trim(), len: rt.textContent.trim().length, scrollW: rt.scrollWidth, clientW: rt.clientWidth, fits: rr.left >= -1 && rr.right <= innerWidth + 1, titleAttr: rt.getAttribute('title') || '', fullQ: fullQ ? { tag: fullQ.tagName, open: fullQ.open, summary: fullQ.querySelector('summary')?.textContent.trim() || '', text: (fullQ.querySelector('.tech-details-body')?.textContent || '').trim() } : null }, tables, wraps, svgs, download: dl ? { exists: true, w: dr.width, h: dr.height, top: dr.top, bottom: dr.bottom, inViewportNow: dr.width > 0 && dr.height > 0 && dr.top >= mr.top - 1 && dr.bottom <= Math.min(mr.bottom, innerHeight) + 1, ...dlOrder } : null, pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth } };
        })()`);
        // 折叠展开：完整研究问题 details
        await click('#localResult .lr-question-full summary'); await sleep(100);
        const detailsOpen = await evaluate("(() => { const d = document.querySelector('#localResult .lr-question-full'); const b = d?.querySelector('.tech-details-body'); const r = b?.getBoundingClientRect(); return { open: !!d?.open, visible: !!r && r.width > 0 && r.height > 0, text: (b?.textContent || '').trim() }; })()");
        await click('#localResult .lr-question-full summary'); await sleep(80);
        const detailsClosed = await evaluate("(() => ({ open: !!document.querySelector('#localResult .lr-question-full')?.open }))()");
        const quickScan = await scanAll('#newModal .modal');
        // Toast 避让
        await click('#newModal [data-profile-download]'); await sleep(240);
        const quickToast = await evaluate(`(() => { const t = document.getElementById('toast'); const r = t.getBoundingClientRect(); const s = getComputedStyle(t); const overlap = (a, b) => a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0; const btns = Array.from(document.querySelectorAll('#newModal .modal-foot .btn, #newModal [data-profile-download], #newModal .modal-close')).map((b) => b.getBoundingClientRect()); return { shown: t.classList.contains('show'), visible: r.width > 0 && r.height > 0 && Number(s.opacity) > 0 && s.display !== 'none', rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right }, insideViewport: r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1, overlapButtons: btns.reduce((a, b) => a + overlap(r, b), 0), buttonOverlaps: (() => { let c = 0; for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) c += overlap(btns[i], btns[j]); return c; })() }; })()`);
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('newModal').hidden", '关闭快速画像'); await sleep(120);
        const quickClose = await evaluate("(() => { const a = document.activeElement; const app = document.getElementById('app'); return { activeId: a?.id || '', appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden') }; })()");
        // 宽表
        await click('#btnQuickProfile'); await waitFor("!document.getElementById('newModal').hidden", '宽表快速画像'); await sleep(100);
        await evaluate(`(() => { const c = document.getElementById('newCsv'); c.focus(); c.value = ${JSON.stringify(wideCsv)}; c.dispatchEvent(new Event('input', { bubbles: true })); const q = document.getElementById('newQuestion'); q.value = '宽表与长列名测试'; })()`);
        await click('#newSubmit'); await waitFor("Boolean(document.querySelector('#localResult .quick-profile-extras'))", '宽表结果'); await sleep(180);
        const wide = await evaluate(`(() => { const modal = document.querySelector('#newModal .modal'); const mr = modal.getBoundingClientRect(); const wraps = Array.from(document.querySelectorAll('#newModal .stat-table-wrap')).map((w) => { const r = w.getBoundingClientRect(); return { aria: w.getAttribute('aria-label') || '', overflowX: getComputedStyle(w).overflowX, scrollW: w.scrollWidth, clientW: w.clientWidth, fits: r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 }; }); const tableText = Array.from(document.querySelectorAll('#newModal table')).map((t) => t.textContent).join(' '); const btn = document.querySelector('#newModal [data-profile-download]'); const br = btn?.getBoundingClientRect(); return { modalFits: mr.left >= -1 && mr.right <= innerWidth + 1 && mr.top >= -1 && mr.bottom <= innerHeight + 1, pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }, wraps, tables: document.querySelectorAll('#newModal table').length, hasLongCol: tableText.includes('超长中文列名用于验证宽表横向滚动'), hasSpecialCol: tableText.includes('符号<列>&"引号"'), downloadReachable: !!br && br.width > 0 && br.height > 0 }; })()`);
        const wideScan = await scanAll('#newModal .modal');
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('newModal').hidden", '关闭宽表'); await sleep(100);
        res.states.quick = { modalOpenState, focusQuick, errState, errRecovery, quick, detailsOpen, detailsClosed, quickScan, quickToast, quickClose, wide, wideScan };

        // ================= 3) 人工闸门：首动作距离、按钮高度、长主张、展开收起、去处理、Toast、错误恢复、导出、工作台键盘 =================
        await load();
        await click('#btnLoadDemo'); await waitFor("document.getElementById('statusChip').textContent.includes('等你拍板')", '人工闸门'); await sleep(260);
        const gate = await evaluate(`(() => {
          const board = document.getElementById('gateBoard'); const cols = Array.from(document.querySelectorAll('#gateBoard > .gate-col')).map((c) => { const r = c.getBoundingClientRect(); return { col: c.getAttribute('data-gate-col') || '', left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; });
          const overlaps = []; for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) { const a = cols[i], b = cols[j]; const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)); const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); if (ox > 1 && oy > 1) overlaps.push([a.col, b.col, Math.round(ox * oy)]); }
          const claims = Array.from(document.querySelectorAll('#gateCard .gd-claim')).map((el) => { const r = el.getBoundingClientRect(); return { len: el.textContent.trim().length, scrollW: el.scrollWidth, clientW: el.clientWidth, fits: r.left >= -1 && r.right <= innerWidth + 1 }; });
          const longClaim = claims.sort((a, b) => b.len - a.len)[0] || null;
          const actions = Array.from(document.querySelectorAll('#gateCard [data-gate-action]')); const firstAccept = document.querySelector('#gateCard [data-gate-action="accept"]'); const card = document.getElementById('gateCard'); const far = firstAccept ? Math.round(firstAccept.getBoundingClientRect().top - card.getBoundingClientRect().top) : null;
          const actionButtons = actions.map((b) => { const r = b.getBoundingClientRect(); const s = getComputedStyle(b); return { action: b.getAttribute('data-gate-action'), finding: b.getAttribute('data-finding'), text: b.textContent.trim(), height: r.height, minHeight: s.minHeight, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }; });
          const actionOverlap = (() => { let c = 0; for (let i = 0; i < actionButtons.length; i++) for (let j = i + 1; j < actionButtons.length; j++) { const a = actionButtons[i].rect, b = actionButtons[j].rect; if (a.top < b.bottom && b.top < a.bottom) c += Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); } return c; })();
          const bar = document.querySelector('#alertSlot [data-goto-gate]'); const br = bar?.getBoundingClientRect();
          const colsDom = Array.from(document.querySelectorAll('#gateBoard > .gate-col')).map((c) => { const r = c.getBoundingClientRect(); return { cls: typeof c.className === 'string' ? c.className : '', left: Math.round(r.left), top: Math.round(r.top), order: getComputedStyle(c).order }; });
          const claimFold = Array.from(document.querySelectorAll('#gateColClaim .gate-claim')).map((art) => { const d = art.querySelector('.gate-claim-details'); const s = d?.querySelector('.gate-claim-summary'); const b = d?.querySelector('.gate-claim-body'); const sr = s?.getBoundingClientRect(); const br2 = b?.getBoundingClientRect(); const ss = s ? getComputedStyle(s) : null; return { id: d?.getAttribute('data-gate-claim-details') || '', open: !!d?.open, summaryDisplay: ss ? ss.display : null, summaryH: sr ? Math.round(sr.height * 10) / 10 : 0, bodyH: br2 ? Math.round(br2.height * 10) / 10 : 0, artH: Math.round(art.getBoundingClientRect().height * 10) / 10, text: (art.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 120) }; });
          const run = document.getElementById('btnRun'); const rs = run ? getComputedStyle(run) : null;
          return { cols, colsDom, claimFold, runBtn: run ? { text: run.textContent.trim(), disabled: !!run.disabled, color: rs.color, bg: rs.backgroundColor } : null, overlaps, longClaim, firstActionDistance: far, actionButtons, actionOverlap, bar: bar ? { exists: true, visible: br.width > 0 && br.height > 0 && br.top < innerHeight && br.bottom > 0, text: bar.textContent.trim() } : null, pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth } };
        })()`);
        const gateScan = await scanAll('#gateCard');
        // T-26A 定稿：768×1024 单列平板主张默认折叠（36px 摘要、可展开、列序/DOM 不变）
        let claim768 = null;
        if (vp.w === 768) {
          await click('#gateColClaim .gate-claim-details > summary'); await sleep(140);
          const opened = await evaluate(`(() => { const d = document.querySelector('#gateColClaim .gate-claim-details'); const s = d?.querySelector('.gate-claim-summary'); const b = d?.querySelector('.gate-claim-body'); const br = b?.getBoundingClientRect(); return { open: !!d?.open, summaryDisplay: s ? getComputedStyle(s).display : null, bodyH: br ? Math.round(br.height * 10) / 10 : 0 }; })()`);
          await click('#gateColClaim .gate-claim-details > summary'); await sleep(120);
          const closed = await evaluate(`(() => { const d = document.querySelector('#gateColClaim .gate-claim-details'); return { open: !!d?.open }; })()`);
          claim768 = { opened, closed };
        }
        // 去处理滚动定位到 finding 头部
        let jump = null;
        if (gate.bar?.visible) {
          await click('#alertSlot [data-goto-gate]'); await sleep(180);
          jump = await evaluate(`(() => { const sr = document.getElementById('stream').getBoundingClientRect(); const summary = document.getElementById('blockerSummary'); const st = summary ? getComputedStyle(summary) : null; const stickyH = st && st.position === 'sticky' ? Math.round(summary.getBoundingClientRect().height) : 0; const f = document.querySelector('#gateCard .finding[data-status="open"]'); const head = f?.querySelector('.finding-head'); const title = f?.querySelector('.f-title'); const hr = head?.getBoundingClientRect(); const tr = title?.getBoundingClientRect(); return { clicked: true, expanded: !!f?.querySelector('.finding-body'), headVisible: !!hr && hr.top >= sr.top - 1 && hr.bottom <= sr.bottom + 1, titleVisible: !!tr && tr.top >= sr.top - 1 && tr.bottom <= sr.bottom + 1, headRelTop: hr ? Math.round(hr.top - sr.top) : null, stickyH, titleText: title?.textContent.trim() || '', titleScrollW: title?.scrollWidth || 0, titleClientW: title?.clientWidth || 0, overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
        }
        // 折叠/展开第二个 finding
        const second = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding-head')).map((b) => b.getAttribute('data-toggle-finding'))[1] || null");
        let expandState = null;
        if (second) {
          const hasBody0 = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${second}"] .finding-body'))`);
          if (!hasBody0) { await click(`#gateCard .finding-head[data-toggle-finding="${second}"]`); await sleep(120); }
          const opened = await evaluate(`(() => { const h = document.querySelector('#gateCard .finding-head[data-toggle-finding="${second}"]'); const b = document.querySelector('.finding[data-finding="${second}"] .finding-body'); const r = b?.getBoundingClientRect(); return { expanded: h?.getAttribute('aria-expanded') || '', bodyVisible: !!r && r.width > 0 && r.height > 0 }; })()`);
          await click(`#gateCard .finding-head[data-toggle-finding="${second}"]`); await sleep(100);
          const closed = await evaluate(`(() => { const h = document.querySelector('#gateCard .finding-head[data-toggle-finding="${second}"]'); const b = document.querySelector('.finding[data-finding="${second}"] .finding-body'); return { expanded: h?.getAttribute('aria-expanded') || '', bodyExists: !!b }; })()`);
          expandState = { id: second, opened, closed };
        }
        // 焦点环（闸门动作）
        await press('Tab', 'Tab', 9); await sleep(50);
        const focusGate = await focusCheck(['#gateCard [data-gate-action="accept"]']);
        // 闸门表单错误与恢复
        const openId = await evaluate("(() => { const b = document.querySelector('#gateCard [data-gate-action=\"ignore\"]'); if (!b) return null; const id = b.getAttribute('data-finding'); b.click(); return id; })()");
        await sleep(150);
        const formStart = await evaluate("(() => { const ta = document.getElementById('gateText'); const btn = document.getElementById('gateConfirm'); const buttons = Array.from(document.querySelectorAll('#gateForm .btn')).map((b) => { const r = b.getBoundingClientRect(); const s = getComputedStyle(b); return { text: b.textContent.trim(), height: r.height, minHeight: s.minHeight }; }); return { exists: !!document.getElementById('gateForm'), disabled: !!btn?.disabled, hint: document.getElementById('gateHint')?.textContent.trim() || '', describedby: ta?.getAttribute('aria-describedby') || '', activeId: document.activeElement?.id || '', buttons }; })()");
        await press('Tab', 'Tab', 9); await sleep(40);
        const focusForm = await focusCheck(['#gateText']);
        await evaluate("(() => { const ta = document.getElementById('gateText'); ta.focus(); ta.value = '   '; ta.dispatchEvent(new Event('input', { bubbles: true })); })()"); await sleep(70);
        const formWs = await evaluate("(() => ({ disabled: !!document.getElementById('gateConfirm')?.disabled, hint: document.getElementById('gateHint')?.textContent.trim() || '', activeId: document.activeElement?.id || '' }))()");
        await evaluate("(() => { const ta = document.getElementById('gateText'); ta.focus(); ta.value = '红队复验：保留原文并披露局限。'; ta.dispatchEvent(new Event('input', { bubbles: true })); })()"); await sleep(80);
        const formRecovery = await evaluate("(() => ({ disabled: !!document.getElementById('gateConfirm')?.disabled, hint: document.getElementById('gateHint')?.textContent.trim() || '', activeId: document.activeElement?.id || '' }))()");
        await evaluate("(() => { const b = document.querySelector('#gateCard [data-gate-cancel]'); if (b) b.click(); })()"); await sleep(120);
        // 接受第一个 blocker，测量闸门 Toast 避让
        const firstOpen = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding[data-severity=\"blocker\"][data-status=\"open\"]')).map((f) => f.getAttribute('data-finding'))[0] || null");
        let gateToast = null;
        if (firstOpen) {
          const hasBody = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${firstOpen}"] .finding-body'))`);
          if (!hasBody) { await click(`#gateCard .finding-head[data-toggle-finding="${firstOpen}"]`); await sleep(70); }
          await click(`#gateCard [data-gate-action="accept"][data-finding="${firstOpen}"]`); await waitFor(`document.querySelector('.finding[data-finding="${firstOpen}"]')?.getAttribute('data-status') === 'resolved'`, '接受 ' + firstOpen); await sleep(160);
          gateToast = await evaluate(`(() => { const t = document.getElementById('toast'); const r = t.getBoundingClientRect(); const s = getComputedStyle(t); const overlap = (a, b) => a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0; const btns = Array.from(document.querySelectorAll('#gateCard .f-actions .btn, #alertSlot .btn')).map((b) => b.getBoundingClientRect()).filter((x) => x.width > 0 && x.height > 0); return { shown: t.classList.contains('show'), text: t.textContent.trim(), visible: r.width > 0 && r.height > 0 && Number(s.opacity) > 0 && s.display !== 'none', insideViewport: r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1, overlapButtons: btns.reduce((a, b) => a + overlap(r, b), 0) }; })()`);
        }
        // 接受剩余 blocker → 可定稿
        for (let g = 0; g < 6; g++) {
          const open = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding[data-severity=\"blocker\"][data-status=\"open\"]')).map((f) => f.getAttribute('data-finding'))");
          if (!open.length) break;
          const id = open[0]; const hasBody = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${id}"] .finding-body'))`);
          if (!hasBody) { await click(`#gateCard .finding-head[data-toggle-finding="${id}"]`); await sleep(70); }
          await click(`#gateCard [data-gate-action="accept"][data-finding="${id}"]`); await waitFor(`document.querySelector('.finding[data-finding="${id}"]')?.getAttribute('data-status') === 'resolved'`, '接受 ' + id); await sleep(100);
        }
        await waitFor("document.getElementById('statusChip').textContent.includes('可定稿')", '可定稿'); await sleep(160);
        // 导出弹窗
        await click('#btnRun'); await waitFor("!document.getElementById('exportModal').hidden", '导出弹窗'); await sleep(220);
        const exp = await evaluate(`(() => {
          const modal = document.querySelector('#exportModal .modal'); const mr = modal.getBoundingClientRect();
          const buttons = Array.from(document.querySelectorAll('#exportModal .modal-foot .btn, #exportModal .modal-close')).map((b) => { const r = b.getBoundingClientRect(); return { text: b.textContent.trim().replace(/\\s+/g, ' ').slice(0, 24), id: b.id || '', visible: r.width > 0 && r.height > 0, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }; });
          const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          let buttonOverlap = 0; for (let i = 0; i < buttons.length; i++) for (let j = i + 1; j < buttons.length; j++) buttonOverlap += overlap(buttons[i].rect, buttons[j].rect);
          const tables = Array.from(document.querySelectorAll('#exportModal table')).length; const svgs = Array.from(document.querySelectorAll('#exportModal svg[role="img"]')).length;
          return { modal: { fits: mr.left >= -1 && mr.right <= innerWidth + 1 && mr.top >= -1 && mr.bottom <= innerHeight + 1, top: mr.top, bottom: mr.bottom, scrollH: modal.scrollHeight, clientH: modal.clientHeight }, buttons, buttonOverlap, tables, svgs, pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth } };
        })()`);
        const expScan = await scanAll('#exportModal .modal');
        await click('#exportModal [data-download="research-dossier.md"]'); await sleep(240);
        const expToast = await evaluate(`(() => { const t = document.getElementById('toast'); const r = t.getBoundingClientRect(); const s = getComputedStyle(t); const overlap = (a, b) => a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0; const btns = Array.from(document.querySelectorAll('#exportModal .modal-foot .btn, #exportModal .modal-close')).map((b) => b.getBoundingClientRect()); return { shown: t.classList.contains('show'), visible: r.width > 0 && r.height > 0 && Number(s.opacity) > 0 && s.display !== 'none', insideViewport: r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1, overlapButtons: btns.reduce((a, b) => a + overlap(r, b), 0) }; })()`);
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('exportModal').hidden", '关闭导出弹窗'); await sleep(120);
        const expClose = await evaluate("(() => { const a = document.activeElement; const app = document.getElementById('app'); return { activeId: a?.id || '', activeText: (a?.textContent || '').trim().slice(0, 20), appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden') }; })()");

        // 工作台：键盘方向键/roving、焦点环、关闭返回
        await click('#btnWbToggle'); await waitFor("(() => { const w = document.getElementById('workbench'); if (getComputedStyle(w).display === 'none' || w.getAttribute('inert') !== null) return false; const r = w.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1; })()", '打开工作台'); await sleep(160);
        const wb = await evaluate(`(() => { const tabs = document.getElementById('wbTabs'); const tr = tabs.getBoundingClientRect(); const els = Array.from(tabs.querySelectorAll('.wb-tab')).map((b) => { const r = b.getBoundingClientRect(); return { id: b.id, text: b.textContent.trim().replace(/\\s+/g, ' '), left: r.left, right: r.right, width: r.width, height: r.height, tabindex: b.getAttribute('tabindex'), selected: b.getAttribute('aria-selected'), rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }; }); const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); let tabOverlap = 0; for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) tabOverlap += overlap(els[i].rect, els[j].rect); return { tabs: els, tabOverlap, panelRole: document.getElementById('wbPanel').getAttribute('role') || '' }; })()`);
        const wbScan = await scanAll('#workbench');
        await evaluate("document.getElementById('wbtab-artifacts')?.focus()"); await sleep(60);
        const wbSeq = [];
        for (const key of ['ArrowRight', 'ArrowLeft', 'End', 'Home']) {
          const vk = { ArrowRight: 39, ArrowLeft: 37, End: 35, Home: 36 }[key];
          await press(key, key, vk); await sleep(100);
          wbSeq.push(await evaluate(`(() => { const a = document.activeElement; const tabs = Array.from(document.querySelectorAll('#wbTabs .wb-tab')); return { key: ${JSON.stringify(key)}, activeId: a?.id || '', activeSelected: a?.getAttribute('aria-selected') || '', tabindexes: tabs.map((b) => b.getAttribute('tabindex')), selectedIds: tabs.filter((b) => b.getAttribute('aria-selected') === 'true').map((b) => b.id) }; })()`));
        }
        const focusWb = await focusCheck(['#wbtab-artifacts']);
        await click('#btnWbClose'); await sleep(140);
        const wbClose = await activeInfo();
        res.states.gate = { gate, gateScan, claim768, jump, expandState, focusGate, focusForm, form: { start: formStart, whitespace: formWs, recovery: formRecovery }, gateToast, exp, expScan, expToast, expClose, wb, wbScan, wbSeq, focusWb, wbClose };

        // ================= 4) prefers-reduced-motion：零 transition/animation，且 :active 按下无位移 =================
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
        await load(); await sleep(120);
        const reduce = await evaluate(`(() => { const badT = [], badA = []; let checked = 0; for (const el of document.querySelectorAll('*')) { const s = getComputedStyle(el); checked++; const td = (s.transitionDuration || '').split(',').map((x) => x.trim()); if (td.some((x) => x && x !== '0s')) badT.push({ tag: el.tagName, cls: typeof el.className === 'string' ? el.className.slice(0, 30) : '', td: s.transitionDuration }); if (s.animationName && s.animationName !== 'none') badA.push({ tag: el.tagName, cls: typeof el.className === 'string' ? el.className.slice(0, 30) : '', an: s.animationName }); } return { checked, badTransitions: badT.slice(0, 8), badAnimations: badA.slice(0, 8), runningAnimations: document.getAnimations().length }; })()`);
        // T-27D：reduced-motion 下 :active 按下仍应有颜色/阴影反馈，但不得位移（transform none）且尺寸不变
        reduce.activePress = await (async () => {
          const pos = await evaluate("(() => { const el = document.getElementById('btnLoadDemo'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
          const styleExpr = "(() => { const el = document.getElementById('btnLoadDemo'); const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return { bg: s.backgroundColor, border: s.borderColor, color: s.color, shadow: s.boxShadow, transform: s.transform, opacity: s.opacity, filter: s.filter, w: r.width, h: r.height }; })()";
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x, y: pos.y }); await sleep(120);
          const hover = await evaluate(styleExpr);
          await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pos.x, y: pos.y, button: 'left', clickCount: 1 }); await sleep(120);
          const active = await evaluate(styleExpr);
          await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pos.x, y: pos.y, button: 'left', clickCount: 1 }); await sleep(80);
          return { hover, active };
        })();
        await send('Emulation.setEmulatedMedia', { features: [] });
        res.states.reduceMotion = reduce;

        // ================= 5) 全局扫描与错误 =================
        await load();
        const globalScan = await scanAll('#app');
        res.states.global = globalScan;
        const external = requests.filter((u) => /^(https?|wss?):/i.test(u));
        res.errors = { console: consoleErrors, page: pageErrors, log: logErrors, external };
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

function headingOk(headings) {
  if (!Array.isArray(headings) || headings.length === 0) return { ok: false, skips: [], h1: 0 };
  const skips = [];
  for (let i = 1; i < headings.length; i++) if (headings[i].level > headings[i - 1].level + 1) skips.push({ from: headings[i - 1], to: headings[i] });
  const h1 = headings.filter((h) => h.level === 1).length;
  return { ok: skips.length === 0 && h1 <= 1, skips, h1 };
}

function evaluateAll(chromeRep) {
  const checks = {}; const C = (name, val) => { checks[name] = !!val; };
  const vps = Object.values(chromeRep.viewports).filter((v) => !v.error);
  const six = vps.length === 6;
  const all = (fn) => six && vps.every(fn);
  const byId = (id) => vps.find((v) => v.id === id);
  const mobile = (v) => v.viewport[0] <= 420;
  const scansOf = (v) => [v.states.initial?.scan, v.states.initial?.routeScan, v.states.quick?.quickScan, v.states.quick?.wideScan, v.states.gate?.gateScan, v.states.gate?.expScan, v.states.gate?.wbScan, v.states.global].filter(Boolean);
  const hoverDiff = (a, b) => a && b && ['bg', 'border', 'color', 'shadow', 'transform', 'opacity', 'filter'].some((k) => a[k] !== b[k]);
  const parseRgb = (s) => { const m = String(s || '').match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return p.length >= 3 ? { r: p[0], g: p[1], b: p[2] } : null; };
  const lum = (c) => { const f = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const contrastRatio = (fg, bg) => { const a = parseRgb(fg), b = parseRgb(bg); if (!a || !b) return null; const la = lum(a), lb = lum(b); return +((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)).toFixed(2); };

  // 1) 首屏与双入口规格
  C('welcomeT25EntriesSpecOk', all((v) => {
    const w = v.states.initial?.welcome; if (!w || w.info.length !== 2) return false;
    const base = w.info.every((x) => x.visible && x.label && x.text && x.rect.left >= -1 && x.rect.right <= v.viewport[0] + 1) && w.pageOverflow.doc <= 0 && w.pageOverflow.body <= 0;
    const natural = w.info.every((x) => x.style.inlineHeight === '' && x.style.scrollH <= x.style.clientH + 1) && w.info[0].rect.width === w.info[1].rect.width;
    // ≤420：T-25 双入口规格（padding 4px 12px / gap 8 / min-height 56 / 同宽 / 自然高度 / 宽 ≥260）；≥421：保持既有桌面规格（12px 16px / gap 12 / min-height 64）
    const spec = mobile(v)
      ? (w.entriesGap === '8px' && w.info.every((x) => x.style.padding === '4px 12px' && x.style.minHeight === '56px' && x.rect.height >= 56) && w.info[0].rect.width >= 260 && natural)
      : (w.entriesGap === '12px' && w.info.every((x) => x.style.padding === '12px 16px' && x.style.minHeight === '64px' && x.rect.height >= 64) && natural);
    return base && spec;
  }));
  // T-26A 定稿：320×640 边界句在 #stream 内且余量约 7.4px（≥7px）
  C('welcome320x640InStreamOk', (() => { const v = byId('320x640'); if (!v) return false; const w = v.states.initial?.welcome; if (!w) return false; return w.streamScrollTop === 0 && w.title?.inStream && w.entriesInStream && w.boundary?.visible && w.boundary?.inStream && w.boundary?.inViewportY && w.boundary?.marginBottom >= 7 && w.boundary?.scrollW <= w.boundary?.clientW + 1 && Object.values(w.overlaps || {}).every((x) => x <= 1) && w.pageOverflow.doc <= 0 && w.pageOverflow.body <= 0; })());
  // T-27D（P-T27-01 转门控）：320×720 边界句内部 scrollHeight===clientHeight 且首屏余量 ≥7px；其余非 320×640 视口保持 inStream 且边界句内部不溢出
  C('welcomeOtherViewportsOk', all((v) => {
    if (v.id === '320x640') return true;
    const w = v.states.initial?.welcome; if (!w) return false;
    const b = w.boundary;
    const baseOk = w.streamScrollTop === 0 && w.title?.inStream && w.entriesInStream && b?.visible && b?.inStream && b?.inViewportY && b?.scrollW <= b?.clientW + 1 && Object.values(w.overlaps || {}).every((x) => x <= 1);
    const internalOk = v.id === '320x720' ? (b.scrollH === b.clientH && b.marginBottom >= 7) : (b?.scrollH <= b?.clientH + 1);
    return baseOk && internalOk;
  }));

  // 2) 首动作距离与按钮高度
  C('gateFirstAction320Ok', all((v) => { if (!mobile(v)) return true; const d = v.states.gate?.gate?.firstActionDistance; return typeof d === 'number' && d <= 1240; }));
  // T-26A 定稿 768 + T-27D（P-T27-02 转门控）：640×900 与 768×1024 单列首动作纳入硬门控 ≤1,400px
  C('gateTabletFirstActionOk', (() => {
    const v768 = byId('768x1024'), v640 = byId('640x900');
    if (!v768 || !v640) return false;
    const d768 = v768.states.gate?.gate?.firstActionDistance; const d640 = v640.states.gate?.gate?.firstActionDistance;
    return typeof d768 === 'number' && d768 <= 1400 && typeof d640 === 'number' && d640 <= 1400;
  })());
  // T-26A 定稿：768 单列平板主张默认折叠（摘要 36px、可展开、列序/DOM 不变、无横向溢出）
  C('gate768ClaimFoldingOk', (() => {
    const v = byId('768x1024'); if (!v) return false; const g = v.states.gate; if (!g) return false;
    const f = g.gate.claimFold || []; const e = g.claim768;
    const order = (g.gate.colsDom || []).map((c) => (c.cls.includes('gate-col-claim') ? 'claim' : c.cls.includes('gate-col-review') ? 'review' : c.cls.includes('gate-col-decision') ? 'decision' : c.cls));
    const colsOk = order.join('|') === 'claim|review|decision' && (g.gate.colsDom || []).every((c) => c.order === '0') && new Set((g.gate.colsDom || []).map((c) => c.left)).size === 1;
    const foldOk = f.length === 4 && f.every((c) => c.open === false && c.summaryDisplay === 'flex' && c.summaryH >= 35 && c.summaryH <= 37 && c.bodyH === 0 && c.artH >= c.summaryH - 1 && c.artH <= c.summaryH + 6);
    const expandOk = !!e && e.opened.open === true && e.opened.bodyH > 40 && e.closed.open === false;
    return colsOk && foldOk && expandOk && g.gate.pageOverflow.doc <= 0 && g.gate.pageOverflow.body <= 0;
  })());
  // T-28A：≤420 动作/表单按钮 ≥40px；≥421（1440/1024/768/640）保持 32px（.btn.sm min-height:32px）
  C('gateButtonSizesOk', all((v) => { const g = v.states.gate; if (!g?.gate?.actionButtons || !g.form?.start?.buttons) return false; const m = mobile(v);
    const actOk = g.gate.actionButtons.length === 9 && g.gate.actionButtons.every((b) => m ? (b.height >= 40 && parseFloat(b.minHeight) >= 40) : (Math.abs(b.height - 32) <= 0.6 && b.minHeight === '32px'));
    const fb = g.form.start.buttons; const formOk = fb.length === 2 && fb.every((b) => m ? (b.height >= 40 && parseFloat(b.minHeight) >= 40) : (Math.abs(b.height - 32) <= 0.6 && b.minHeight === '32px'));
    return actOk && formOk; }));

  // 3) 对比度 ≥5.0（含禁用主按钮 ≥5.0）、溢出/裁切/字号/重叠/错误
  C('contrast5Ok', all((v) => { const rb = v.states.gate?.gate?.runBtn; const rc = rb ? contrastRatio(rb.color, rb.bg) : null; return scansOf(v).every((s) => s.contrast && s.contrast.violationCount === 0 && s.contrast.minRatio >= CONTRAST_MIN) && !!rb && rb.disabled === true && rb.text === '等待人工处理' && rc !== null && rc >= 5.0; }));
  C('noOverflowClipOk', all((v) => scansOf(v).every((s) => s.overflow.doc <= 0 && s.overflow.body <= 0 && s.clip && s.clip.items.length === 0)));
  C('noOverlapOk', all((v) => {
    const w = v.states.initial?.welcome; if (!w || !Object.values(w.overlaps || {}).every((x) => x <= 1)) return false;
    const g = v.states.gate; if (!g) return false;
    const qt = v.states.quick?.quickToast; const et = g.expToast; const gt = g.gateToast;
    const wb = g.wb; if (!wb || wb.tabOverlap > 1) return false;
    return g.gate.overlaps.length === 0 && g.gate.actionOverlap <= 1 && g.exp.buttonOverlap <= 1 && qt && qt.buttonOverlaps <= 1 && qt.overlapButtons <= 1 && et && et.overlapButtons <= 1 && (!gt || gt.overlapButtons <= 1);
  }));
  C('typographyOk', all((v) => scansOf(v).every((s) => s.typo && s.typo.offenders.length === 0)));
  C('zeroErrorsExternalOk', all((v) => v.errors && v.errors.console.length === 0 && v.errors.page.length === 0 && v.errors.log.length === 0 && v.errors.external.length === 0));

  // 4) 微交互
  // T-26A F-T26-06：按钮/标签/入口与输入框（#questionInput / #newCsv / #gateText）均需 2px solid 主色焦点环
  C('focusVisibleOk', all((v) => {
    const allFocus = [...(v.states.initial?.focusInitial || []), ...(v.states.quick?.focusQuick || []), ...(v.states.gate?.focusGate || []), ...(v.states.gate?.focusForm || []), ...(v.states.gate?.focusWb || [])];
    return allFocus.length >= 6 && allFocus.every((f) => !f.missing && !f.hidden && f.active && f.outlineOk === true);
  }));
  // T-26A F-T26-05：快速画像下载按钮前移到摘要/图表/数据表之前，320×640 结果态立即可见
  C('quickDownloadForwardOk', all((v) => { const d = v.states.quick?.quick?.download; if (!d || !d.exists) return false; const forward = d.beforeGrid && d.beforeCharts && d.beforeExtrasTables && d.beforeColumns && d.beforeStats; return forward && (v.id !== '320x640' || d.inViewportNow === true); }));
  C('hoverFeedbackOk', all((v) => { const h = v.states.initial?.hoverActive; return !!h && hoverDiff(h.base, h.hover); }));
  // active 按下态应有独立于 hover 的可感知反馈（背景/边框/位移/阴影等），且不改变按钮尺寸（T-27D 门控）
  C('activeFeedbackOk', all((v) => { const h = v.states.initial?.hoverActive; return !!h && hoverDiff(h.hover, h.active) && Math.abs(h.active.w - h.hover.w) < 0.01 && Math.abs(h.active.h - h.hover.h) < 0.01; }));
  // T-27D：reduced-motion 下零 transition/animation，且 :active 按下无位移（transform none）、尺寸不变、仍有颜色/阴影反馈
  C('reducedMotionOk', all((v) => {
    const r = v.states.reduceMotion; const ap = r?.activePress;
    return !!r && r.checked > 0 && r.runningAnimations === 0 && r.badTransitions.length === 0 && r.badAnimations.length === 0 &&
      !!ap && ap.active.transform === 'none' && Math.abs(ap.active.w - ap.hover.w) < 0.01 && Math.abs(ap.active.h - ap.hover.h) < 0.01 && hoverDiff(ap.hover, ap.active);
  }));
  C('toastAvoidOk', all((v) => { const q = v.states.quick?.quickToast; const e = v.states.gate?.expToast; const g = v.states.gate?.gateToast; const ok = (t) => !t || (t.shown && t.visible && t.insideViewport && t.overlapButtons <= 1); return ok(q) && ok(e) && ok(g) && !!q && !!e; }));
  C('errorAriaRecoveryOk', all((v) => { const q = v.states.quick; const f = v.states.gate?.form; if (!q || !f) return false;
    const e = q.errState; const r = q.errRecovery;
    const quickOk = e.errorExists && e.role === 'alert' && e.text && e.ariaInvalid === 'true' && e.describedby && e.descTargetsError && e.activeId === 'newCsv' && !r.errorExists && !r.ariaInvalid && !r.describedby;
    const formOk = f.start.exists && f.start.disabled === true && f.start.describedby === 'gateHint' && f.start.activeId === 'gateText' && f.whitespace.disabled === true && /不能为空/.test(f.whitespace.hint) && f.whitespace.activeId === 'gateText' && f.recovery.disabled === false && f.recovery.activeId === 'gateText';
    return quickOk && formOk; }));
  C('modalFocusReturnOk', all((v) => { const q = v.states.quick?.quickClose; const e = v.states.gate?.expClose; const w = v.states.gate?.wbClose; if (!q || !e || !w) return false;
    return q.activeId === 'btnQuickProfile' && q.appInert === false && q.appAriaHidden === null &&
      (e.activeId === 'btnRun' || e.activeId === 'btnFinalizeExport' || e.activeId === 'btnAlertExport' || /导出/.test(e.activeText)) && e.appInert === false && e.appAriaHidden === null &&
      w.id === 'btnWbToggle'; }));
  C('workbenchTabKeyboardOk', all((v) => { const s = v.states.gate?.wbSeq; if (!s || s.length !== 4) return false;
    const roving = (x) => x.tabindexes.filter((t) => t === '0').length === 1 && x.tabindexes.filter((t) => t === '-1').length === 3 && x.activeId === x.selectedIds[0] && x.activeSelected === 'true';
    return roving(s[0]) && s[0].activeId === 'wbtab-evidence' && roving(s[1]) && s[1].activeId === 'wbtab-artifacts' && roving(s[2]) && s[2].activeId === 'wbtab-trace' && roving(s[3]) && s[3].activeId === 'wbtab-artifacts'; }));
  C('gotoGateScrollOk', all((v) => { const j = v.states.gate?.jump; const bar = v.states.gate?.gate?.bar; if (!bar || !bar.visible) return true; return !!j && j.clicked && j.expanded && j.headVisible && j.titleVisible && j.headRelTop !== null && j.headRelTop >= (j.stickyH || 0) - 1 && j.headRelTop <= (j.stickyH || 0) + 16 && j.titleScrollW <= j.titleClientW + 1 && j.overflow <= 0; }));

  // 5) 长内容、折叠展开、标题层级、CTA 位置
  C('longContentOk', all((v) => { const i = v.states.initial; const q = v.states.quick; const g = v.states.gate; if (!i || !q || !g) return false;
    const lq = i.longQ; const route = i.route;
    const quick = q.quick; const fq = quick?.resultTitle?.fullQ;
    const longOk = !!lq && lq.valueLen === lq.expectedLen && lq.scrollW <= lq.clientW + 1 && lq.height <= 120 && lq.pageOverflowDoc <= 0 && lq.pageOverflowBody <= 0 &&
      !!route && route.visible && route.scrollW <= route.clientW + 1 && route.rect.left >= -1 && route.rect.right <= v.viewport[0] + 1 && route.textLen > 20 && !route.hasInvalid && route.pageOverflowDoc <= 0 && route.pageOverflowBody <= 0 && route.streamOverflowX <= 0;
    const quickOk = !!quick && quick.modal.fits && quick.resultTitle.scrollW <= quick.resultTitle.clientW + 1 && quick.resultTitle.fits && quick.resultTitle.text.length <= 60 && quick.resultTitle.titleAttr.length > 40 && fq && fq.tag === 'DETAILS' && fq.open === false && fq.text === QUICK_LONG_Q && quick.tables.length === 4 && quick.wraps.length === 4 && quick.wraps.every((w) => w.overflowX === 'auto' && w.fits) && quick.svgs.length === 2 && quick.svgs.every((s) => s.label && s.desc) &&
      q.detailsOpen && q.detailsOpen.open && q.detailsOpen.visible && q.detailsOpen.text === QUICK_LONG_Q && q.detailsClosed && q.detailsClosed.open === false;
    const wide = q.wide;
    const wideOk = !!wide && wide.modalFits && wide.pageOverflow.doc <= 0 && wide.pageOverflow.body <= 0 && wide.tables === 4 && wide.hasLongCol && wide.hasSpecialCol && wide.downloadReachable && wide.wraps.length === 4 && wide.wraps.every((w) => w.overflowX === 'auto' && w.fits);
    const gateOk = g.gate.longClaim && g.gate.longClaim.len >= 120 && g.gate.longClaim.scrollW <= g.gate.longClaim.clientW + 1 && g.gate.longClaim.fits && g.expandState && g.expandState.opened.expanded === 'true' && g.expandState.opened.bodyVisible && g.expandState.closed.expanded === 'false';
    return longOk && quickOk && wideOk && gateOk; }));
  C('headingsOk', all((v) => {
    const states = [v.states.initial?.scan, v.states.initial?.routeScan, v.states.quick?.quickScan, v.states.quick?.wideScan, v.states.gate?.gateScan, v.states.gate?.expScan, v.states.gate?.wbScan, v.states.global];
    const hs = states.filter(Boolean).map((s) => headingOk(s.headings));
    return hs.length >= 6 && hs.every((h) => h.ok);
  }));
  C('ctaPositionOk', all((v) => { const w = v.states.initial?.welcome; const q = v.states.quick?.quick; const e = v.states.gate?.exp; if (!w || !q || !e) return false;
    return w.title?.inStream && w.entriesInStream && q.download && q.download.w > 0 && q.download.h > 0 && e.buttons.length >= 5 && e.buttons.every((b) => b.visible || mobile(v)); }));

  // T-27D：P-T27-01 / P-T27-02 已由待定记录转为门控断言（分别并入 welcomeOtherViewportsOk / gateTabletFirstActionOk），不再保留 pendingAssertions
  // 设计 T-26A 定稿后 768 首动作已转为硬门控（见 gateTabletFirstActionOk / gate768ClaimFoldingOk），不再作为 provisional 观察项
  const details = {
    release: chromeRep.release || null,
    vps: vps.map((v) => ({ id: v.id, error: v.error })),
    welcome: vps.map((v) => ({ id: v.id, streamRect: v.states.initial?.welcome?.streamRect, streamScrollTop: v.states.initial?.welcome?.streamScrollTop, title: v.states.initial?.welcome?.title, entriesInStream: v.states.initial?.welcome?.entriesInStream, entriesGap: v.states.initial?.welcome?.entriesGap, entries: (v.states.initial?.welcome?.info || []).map((x) => ({ id: x.id, rect: x.rect, style: x.style })), boundary: v.states.initial?.welcome?.boundary, overlaps: v.states.initial?.welcome?.overlaps })),
    gate: vps.map((v) => ({ id: v.id, firstActionDistance: v.states.gate?.gate?.firstActionDistance ?? null, colsDom: v.states.gate?.gate?.colsDom || [], claimFold: v.states.gate?.gate?.claimFold || [], claim768: v.states.gate?.claim768 || null, runBtn: v.states.gate?.gate?.runBtn || null, runContrast: (() => { const rb = v.states.gate?.gate?.runBtn; return rb ? contrastRatio(rb.color, rb.bg) : null; })(), bar: v.states.gate?.gate?.bar || null, actionButtons: (v.states.gate?.gate?.actionButtons || []).slice(0, 3), formButtons: v.states.gate?.form?.start?.buttons || null, jump: v.states.gate?.jump || null, expand: v.states.gate?.expandState || null, gateToast: v.states.gate?.gateToast || null, exp: v.states.gate?.exp || null, expToast: v.states.gate?.expToast || null, expClose: v.states.gate?.expClose || null, wb: v.states.gate?.wb || null, wbSeq: v.states.gate?.wbSeq || null, wbClose: v.states.gate?.wbClose || null })),
    micro: vps.map((v) => ({ id: v.id, focusInitial: v.states.initial?.focusInitial || [], focusQuick: v.states.quick?.focusQuick || [], focusGate: v.states.gate?.focusGate || [], focusForm: v.states.gate?.focusForm || [], focusWb: v.states.gate?.focusWb || [], hoverActive: v.states.initial?.hoverActive || null, reduceMotion: v.states.reduceMotion || null, errState: v.states.quick?.errState || null, errRecovery: v.states.quick?.errRecovery || null, form: v.states.gate?.form || null, modalOpenState: v.states.quick?.modalOpenState || null, quickClose: v.states.quick?.quickClose || null })),
    scans: vps.map((v) => ({ id: v.id, scans: scansOf(v).map((s) => ({ minRatio: s.contrast?.minRatio, minText: s.contrast?.minText, violationCount: s.contrast?.violationCount, violations: s.contrast?.violations, overflow: s.overflow, clip: s.clip?.items?.length ?? -1, typo: s.typo?.offenders?.length ?? -1, headings: s.headings })) })),
    longContent: vps.map((v) => ({ id: v.id, longQ: v.states.initial?.longQ || null, route: v.states.initial?.route || null, quickTitle: v.states.quick?.quick?.resultTitle || null, quickTables: v.states.quick?.quick?.tables?.length ?? null, quickWraps: v.states.quick?.quick?.wraps?.length ?? null, quickDownload: v.states.quick?.quick?.download || null, detailsOpen: v.states.quick?.detailsOpen || null, detailsClosed: v.states.quick?.detailsClosed || null, wide: v.states.quick?.wide || null, longClaim: v.states.gate?.gate?.longClaim || null })),
    errors: vps.map((v) => ({ id: v.id, errors: v.errors || null })),
    observations: []
  };
  return { checks, details, observations: [] };
}

function buildFindings(checks, details) {
  const F = []; const add = (id, severity, title, files, repro, expected, actual, fix, test) => F.push({ id, severity, title, files, repro, expected, actual, suggestedFix: fix, suggestedTest: test });
  if (!checks.releaseConstantMatches) add('F-T26-00', 'P1', 'release 常量与产物字节/SHA-256 不一致', ['tests/redteam/t26a-experience-selftest.mjs'], '读取 release/study-agent.html 与 EXPECT_RELEASE_BYTES/SHA 比较。', 'release 字节与 SHA-256 与门控 head 一致。', JSON.stringify(details.release || {}), '同步真实新 release 常量后复验。', 'T26.release-constant');
  if (!checks.welcome320x640InStreamOk) add('F-T26-01', 'P1', '320×640 首屏标题/双入口/边界句未完整进入 #stream 或需滚动', ['src/ui/styles.css (@media max-width:420px welcome 规则)', 'src/ui/app.js:905-925 (welcomeHTML)'], '320×640 初始页读取 #welcomeTitle/#welcomeEntries/#welcomeBoundary 相对 #stream 的 rect 与 scrollTop。', '标题、双入口、边界句完整在 #stream 可视区内且 scrollTop=0、不重叠、无横向溢出。', JSON.stringify((details.welcome || []).filter((x) => x.id === '320x640')), '为 320×640 增加高度媒体查询/紧凑间距，确保边界句在首屏 stream 内。', 'T26.welcome-320x640-in-stream');
  if (!checks.welcomeOtherViewportsOk) add('F-T26-02', 'P1', '320×720 或 ≥421 首屏标题/双入口/边界句回归（含 320×720 边界句内部 scrollHeight=clientHeight、余量 ≥7px）', ['src/ui/styles.css (welcome 规则)'], '各视口读取标题/双入口/边界句 inStream、scrollTop 与 #welcomeBoundary scrollHeight/clientHeight/余量。', '320×720 边界句 scrollHeight===clientHeight 且余量 ≥7px；320×720 与 1440/1024/768/640 保持完整在 #stream 内、scrollTop=0、不重叠、边界句内部不溢出。', JSON.stringify((details.welcome || []).map((x) => ({ id: x.id, title: x.title?.inStream, entries: x.entriesInStream, boundary: x.boundary, scrollTop: x.streamScrollTop }))), '保持 ≤420 padding-top:0/padding-bottom:4px 规则与 T-25 规则不回退。', 'T26.welcome-other-viewports');
  if (!checks.welcomeT25EntriesSpecOk) add('F-T26-03', 'P1', 'T-25 双入口规格（padding 4px 12px / gap 8 / min-height 56 / 同宽 / 自然高度）回归', ['src/ui/styles.css (welcome-entries / welcome-entry-btn)'], '各视口读取 #welcomeEntries gap 与双入口 computed padding/min-height/inline-height/clientHeight/scrollHeight/宽度。', 'padding 4px 12px、gap 8px、min-height 56px、同宽、自然高度无裁切；320 宽 ≥260px。', JSON.stringify((details.welcome || []).map((x) => ({ id: x.id, gap: x.entriesGap, entries: x.entries }))), '恢复 T-25 规格。', 'T26.welcome-t25-spec');
  if (!checks.gateFirstAction320Ok) add('F-T26-04', 'P1', '320 首动作距离超过 1,240px', ['src/ui/styles.css (gate-board 单列 / ≤420)', 'src/ui/app.js:1372-1385'], '320×720/640 闸门测量首个 [data-gate-action="accept"] 相对 #gateCard 顶部距离。', '320 首动作距离 ≤1,240px。', JSON.stringify((details.gate || []).filter((x) => x.id.startsWith('320')).map((x) => ({ id: x.id, firstActionDistance: x.firstActionDistance }))), '压缩 320 闸门前置信息/摘要或调整列顺序使首动作 ≤1,240px。', 'T26.gate-first-action-320');
  if (!checks.gateButtonSizesOk) add('F-T26-05', 'P1', '闸门按钮高度偏离 ≤420 40px / ≥421 32px', ['src/ui/styles.css (f-actions / f-form-btns / .btn.sm)', 'src/ui/app.js:1319-1321'], '各视口读取动作按钮与表单按钮 rect 高度与 min-height。', '≤420 动作/表单按钮 ≥40px；1440/1024/768/640 保持 32px（T-28A）。', JSON.stringify((details.gate || []).map((x) => ({ id: x.id, actions: x.actionButtons, form: x.formButtons }))), '恢复 T-28A 按钮尺寸规则（≥421 .btn.sm 32px；≤420 40px）。', 'T26.gate-button-sizes');
  if (!checks.contrast5Ok) add('F-T26-06', 'P1', '关键状态文本对比度低于 5.0:1', ['src/ui/styles.css (颜色变量/状态文案)'], '5 视口扫描初始/长问题/快速画像/宽表/闸门/导出/工作台/全局可见文本对比度（阈值 5.0:1）。', '所有可见文本对比度 ≥5.0:1，0 违规。', JSON.stringify((details.scans || []).map((x) => ({ id: x.id, low: x.scans.filter((s) => s.violationCount > 0).map((s) => ({ min: s.minRatio, text: s.minText, count: s.violationCount, v: s.violations })) }))), '提高低对比文本/背景色至 ≥5.0:1。', 'T26.contrast-5');
  if (!checks.noOverflowClipOk) add('F-T26-07', 'P1', '5 视口存在横向溢出或裁切', ['src/ui/styles.css', 'src/ui/app.js'], '各状态扫描 document/body 横向溢出与 clipScan。', '0 横向溢出、0 裁切。', JSON.stringify((details.scans || []).map((x) => ({ id: x.id, bad: x.scans.filter((s) => s.overflow.doc > 0 || s.overflow.body > 0 || s.clip > 0).map((s) => ({ overflow: s.overflow, clip: s.clip })) }))), '修复溢出/裁切样式。', 'T26.overflow-clip');
  if (!checks.noOverlapOk) add('F-T26-08', 'P1', '关键元素或 Toast 重叠', ['src/ui/styles.css (toast / welcome / gate / modal / tabs)'], '扫描首屏元素、闸门列/动作按钮、弹窗按钮、工作台标签与 Toast 重叠面积。', '关键元素/按钮/标签/Toast 无重叠。', JSON.stringify({ welcome: (details.welcome || []).map((x) => ({ id: x.id, overlaps: x.overlaps })), gate: (details.gate || []).map((x) => ({ id: x.id, toast: x.gateToast, expToast: x.expToast })) }), '调整布局/Toast 位置与间距。', 'T26.overlap');
  if (!checks.typographyOk) add('F-T26-09', 'P2', '可见文本字号越界（不在允许档位）', ['src/ui/styles.css'], '各状态扫描可见文本 font-size。', '字号在允许档位（7.5/11/12/13/14/16/18/27）内。', JSON.stringify((details.scans || []).map((x) => ({ id: x.id, typo: x.scans.filter((s) => s.typo > 0).map((s) => s.typo) }))), '统一字号 tokens。', 'T26.typography');
  if (!checks.zeroErrorsExternalOk) add('F-T26-10', 'P1', '运行期 console/page/log 错误或外部请求', ['src/ui/app.js'], '5 视口监听 CDP 错误与外部请求。', '0 运行时错误、0 外部请求。', JSON.stringify(details.errors), '修复错误/外链。', 'T26.zero-errors');
  if (!checks.focusVisibleOk) add('F-T26-11', 'P1', '键盘焦点环缺失（按钮/标签/输入框 2px solid 主色，设计 F-T26-06）', ['src/ui/styles.css:48,489-490,524-525,722-723'], 'Tab 键盘模态下聚焦首屏/快速画像/闸门/工作台目标并读取 computed outline。', '所有目标（含 #questionInput / #newCsv / #gateText）outline-style solid 且 outline-width ≥2px。', JSON.stringify((details.micro || []).map((x) => ({ id: x.id, focusInitial: x.focusInitial, focusQuick: x.focusQuick, focusGate: x.focusGate, focusForm: x.focusForm, focusWb: x.focusWb }))), '统一 2px solid 主色焦点环。', 'T26.focus-visible');
  if (!checks.hoverFeedbackOk) add('F-T26-12', 'P2', 'hover 无可感知反馈', ['src/ui/styles.css'], 'CDP mouseMoved 到 #btnLoadDemo 并比较 computed 样式。', 'hover 样式与基础态有可感知差异。', JSON.stringify((details.micro || []).map((x) => ({ id: x.id, hoverActive: x.hoverActive }))), '为交互控件添加 hover 反馈。', 'T26.hover-feedback');
  if (!checks.activeFeedbackOk) add('F-T26-13', 'P1', 'active 按下态无独立反馈或改变按钮尺寸（T-27B 门控关闭项）', ['src/ui/styles.css:99-102 (btn :active 规则)'], 'CDP mousePressed 到 #btnLoadDemo 并比较 computed 样式与 rect 宽高。', 'active 按下态与 hover 有可感知差异（背景/边框/位移/阴影）且按钮宽高不变。', JSON.stringify((details.micro || []).map((x) => ({ id: x.id, hoverActive: x.hoverActive }))), '为按钮/交互控件增加独立 :active 反馈且不改变布局尺寸，并遵守 reduced-motion。', 'T26.active-feedback');
  if (!checks.gateTabletFirstActionOk) add('F-T26-768a', 'P1', '640/768 单列首动作距离超过 1,400px（T-26A 768 定稿 + T-27D 640 门控）', ['src/ui/styles.css (@media 421–1023 主张折叠 / 421–767 紧凑)', 'src/ui/app.js (narrowGate ≤1023)'], '640×900 与 768×1024 闸门测量首动作距 #gateCard 顶部距离。', '640×900 与 768×1024 首动作均 ≤1,400px。', JSON.stringify((details.gate || []).filter((x) => x.id === '640x900' || x.id === '768x1024').map((x) => ({ id: x.id, firstActionDistance: x.firstActionDistance }))), '按 T-26A §15.11.3 折叠单列平板主张摘要，并按 T-27C 收紧 421–767 间距。', 'T26.gate-tablet-first-action');
  if (!checks.gate768ClaimFoldingOk) add('F-T26-768b', 'P1', '768 单列平板主张默认折叠/36px 摘要/可展开/列序异常', ['src/ui/styles.css:917-935', 'src/ui/app.js:1249,2185,3846,3886'], '768×1024 闸门读取 4 条主张 details open/摘要高度、点击摘要展开收起、列 DOM/视觉顺序。', '4 条默认折叠、摘要 36px、点击可展开（body>40）、收起恢复、列序 claim→review→decision 且单列 order 0。', JSON.stringify((details.gate || []).filter((x) => x.id === '768x1024').map((x) => ({ id: x.id, colsDom: x.colsDom, claimFold: x.claimFold, claim768: x.claim768 }))), '按 T-26A §15.11.3 修正折叠与列序。', 'T26.gate-768-claim-folding');
  if (!checks.quickDownloadForwardOk) add('F-T26-26', 'P2', '快速画像下载按钮未前移到摘要/图表/数据表之前或 320×640 不可见（设计 F-T26-05）', ['src/ui/quick-profile.js:490-505'], '快速画像真实 CSV 结果态读取 [data-profile-download] 与 dp-grid/charts/data-tables/columns/stats 的文档顺序与视口位置。', '下载按钮在 dp-grid/图表/等价表/字段概览/描述统计之前；320×640 结果态立即可见。', JSON.stringify((details.longContent || []).map((x) => ({ id: x.id, download: x.quickDownload }))), '将 qp-actions 移到 dp-grid/图表之前。', 'T26.quick-download-forward');
  if (!checks.reducedMotionOk) add('F-T26-14', 'P1', 'prefers-reduced-motion 下仍有 transition/animation 或 :active 按下产生位移', ['src/ui/styles.css (prefers-reduced-motion 规则)'], 'Emulation.setEmulatedMedia prefers-reduced-motion=reduce 后加载页面扫描 computed transitionDuration/animationName 与 getAnimations()，并 CDP mousePressed 到 #btnLoadDemo 测量 hover/active 的 transform 与 rect。', '零 transition/animation 运行；:active 下 transform=none、宽高不变且仍有颜色/阴影反馈。', JSON.stringify((details.micro || []).map((x) => ({ id: x.id, reduceMotion: x.reduceMotion }))), '在 reduced-motion 下禁用 transition/animation，并将 :active 位移设为 none。', 'T26.reduced-motion');
  if (!checks.toastAvoidOk) add('F-T26-15', 'P2', 'Toast 遮挡关键按钮或越界', ['src/ui/styles.css (toast)'], '快速画像/导出/闸门触发 Toast 并测量与按钮重叠。', 'Toast 可见在视口内且不遮挡关键按钮。', JSON.stringify((details.gate || []).map((x) => ({ id: x.id, gateToast: x.gateToast, expToast: x.expToast }))), '调整 Toast 位置/避让。', 'T26.toast-avoid');
  if (!checks.errorAriaRecoveryOk) add('F-T26-16', 'P1', '错误态焦点/aria 关联或恢复不完整', ['src/ui/app.js:3234,3250,3710-3735'], '快速画像空提交后输入有效 CSV；闸门空/纯空格/有效理由。', '错误 role=alert、aria-invalid=true、aria-describedby 指向错误、焦点在输入；恢复后错误与 aria 清除；闸门表单禁用/启用与焦点正确。', JSON.stringify((details.micro || []).map((x) => ({ id: x.id, errState: x.errState, errRecovery: x.errRecovery, form: x.form }))), '修正错误恢复与 aria 清理。', 'T26.error-aria-recovery');
  if (!checks.modalFocusReturnOk) add('F-T26-17', 'P1', '弹窗/工作台关闭后焦点未返回触发控件或背景隔离未恢复', ['src/ui/app.js (closeExportModal / closeNewModal / closeWorkbench)'], 'Esc 关闭快速画像/导出弹窗、点击关闭工作台后读取 activeElement 与 #app inert/aria-hidden。', '焦点返回触发控件（#btnQuickProfile / 导出触发 / #btnWbToggle），背景隔离恢复。', JSON.stringify((details.micro || []).map((x) => ({ id: x.id, quickClose: x.quickClose })).concat((details.gate || []).map((x) => ({ id: x.id, expClose: x.expClose, wbClose: x.wbClose })))), '修正关闭后的焦点返回与 inert/aria-hidden 恢复。', 'T26.modal-focus-return');
  if (!checks.workbenchTabKeyboardOk) add('F-T26-18', 'P1', '工作台标签方向键/roving tabindex 异常', ['src/ui/app.js:3737-3765'], '聚焦 #wbtab-artifacts 后依次按 ArrowRight/ArrowLeft/End/Home，检查 activeId/selected/tabindex。', '方向键/Home/End 切换选中与焦点，roving tabindex 仅当前 0 其余 -1。', JSON.stringify((details.gate || []).map((x) => ({ id: x.id, wbSeq: x.wbSeq }))), '修正键盘切换与 tabindex 同步。', 'T26.workbench-tab-keyboard');
  if (!checks.gotoGateScrollOk) add('F-T26-19', 'P1', '点「去处理」未正确定位到 finding 头部', ['src/ui/app.js:3047-3073 (locateGate / scrollFindingIntoView)'], '闸门点击 #alertSlot [data-goto-gate]，读取首条 finding 头与标题相对 #stream 的 rect。', '展开首条 finding，头部/标题完整可见且头部贴近 stream 顶部（0–24px）。', JSON.stringify((details.gate || []).map((x) => ({ id: x.id, jump: x.jump }))), '修正 scrollFindingIntoView 偏移。', 'T26.goto-gate-scroll');
  if (!checks.longContentOk) add('F-T26-20', 'P1', '长问题/长主张/宽表/折叠展开异常', ['src/ui/app.js', 'src/ui/quick-profile.js'], '输入长问题、真实 UCI+长问题、宽表、闸门长主张并展开/折叠。', '长内容不溢出、不裁切、折叠展开状态与内容正确。', JSON.stringify(details.longContent), '修复长内容布局/折叠展开。', 'T26.long-content');
  if (!checks.headingsOk) add('F-T26-21', 'P2', '标题层级跳级或可见 h1 多于 1', ['src/ui/app.js', 'src/ui/template.html'], '各状态扫描可见 h1-h6 顺序。', '无向下跳级、可见 h1 ≤1。', JSON.stringify((details.scans || []).map((x) => ({ id: x.id, headings: x.scans.map((s) => s.headings) }))), '修正标题层级。', 'T26.headings');
  if (!checks.ctaPositionOk) add('F-T26-22', 'P1', 'CTA 位置不满足（首屏入口/快速画像下载/导出按钮）', ['src/ui/app.js', 'src/ui/styles.css'], '各视口检查首屏双入口 inStream、快速画像下载按钮、导出弹窗按钮可见。', '首屏入口在 stream 内、下载按钮可达、导出按钮可见。', JSON.stringify((details.welcome || []).map((x) => ({ id: x.id, title: x.title?.inStream, entries: x.entriesInStream }))), '调整 CTA 位置/可达性。', 'T26.cta-position');
  return F;
}

const report = { ok: false, policy: 'P0/P1 failures exit 1; P2 recorded as findings and exit 0', auditComplete: false, startedAt: new Date().toISOString(), release: null, browser: null, viewports: {}, checks: {}, failedChecks: [], findings: [], observations: [], details: {} };
try {
  const relBuf = readFileSync(args.html); const relSha = sha256(relBuf);
  const releaseOk = relBuf.length === EXPECT_RELEASE_BYTES && relSha === EXPECT_RELEASE_SHA;
  report.release = { bytes: relBuf.length, sha256: relSha, expectBytes: EXPECT_RELEASE_BYTES, expectSha: EXPECT_RELEASE_SHA, ok: releaseOk };
  const chromeRep = await auditChrome(); chromeRep.release = report.release;
  report.browser = chromeRep.browser; report.viewports = chromeRep.viewports;
  const ev = evaluateAll(chromeRep); const allChecks = { releaseConstantMatches: releaseOk, ...ev.checks };
  report.checks = allChecks; report.failedChecks = Object.entries(allChecks).filter(([, v]) => !v).map(([k]) => k); report.details = ev.details; report.observations = ev.observations;
  const raw = buildFindings(allChecks, ev.details); const rank = { P0: 0, P1: 1, P2: 2 };
  raw.sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9) || a.id.localeCompare(b.id)); raw.forEach((f, i) => { f.id = `F-T26-${String(i + 1).padStart(2, '0')}`; });
  report.findings = raw; const p0 = raw.filter((f) => f.severity === 'P0'), p1 = raw.filter((f) => f.severity === 'P1'), p2 = raw.filter((f) => f.severity === 'P2');
  report.gating = { policy: report.policy, openP0: p0.length, openP1: p1.length, openP2: p2.length, openP0P1: p0.length + p1.length };
  report.auditComplete = true; report.ok = p0.length + p1.length === 0; report.finishedAt = new Date().toISOString();
  mkdirSync(dirname(args.report), { recursive: true }); writeFileSync(args.report, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, auditComplete: true, policy: report.policy, browser: report.browser, release: report.release, checksPassed: `${Object.values(allChecks).filter(Boolean).length}/${Object.keys(allChecks).length}`, failedChecks: report.failedChecks, gating: report.gating, observations: report.observations, findings: report.findings.map((f) => ({ id: f.id, severity: f.severity, title: f.title })), report: args.report }, null, 2));
  process.exitCode = report.ok ? 0 : 1;
} catch (err) {
  report.error = String(err && err.stack ? err.stack : err);
  try { mkdirSync(dirname(args.report), { recursive: true }); writeFileSync(args.report, JSON.stringify(report, null, 2)); } catch { /* ignore */ }
  console.error('FATAL', report.error); process.exitCode = 1;
}
