// T-18C 内部自测（非真人测试）：真实 Chrome/Chromium（可用 CHROME_BIN 指向 Edge）键盘主流程。
// 覆盖 1440/1366/640/320 × 浏览器页面缩放 100%/125%/150%（CDP setDeviceMetricsOverride 模拟：
// CSS 视口 = 基准/zoom，deviceScaleFactor = zoom）；核对 0 外链、0 console/page/log error、无存储写入、对比度、无横向溢出。
// 用法：node tests/redteam/t18c-internal-selftest.mjs [--html <path>] [--report <path>]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const args = { html: join(root, 'release/study-agent.html'), report: join(root, 'private/t18c/report.json') };
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--html') args.html = resolve(process.argv[++i]);
  else if (process.argv[i] === '--report') args.report = resolve(process.argv[++i]);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  const candidates = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge-stable', '/usr/bin/microsoft-edge', '/opt/microsoft/msedge/msedge'].filter(Boolean);
  for (const p of candidates) if (existsSync(p)) return p;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge-stable', 'microsoft-edge']) {
    for (const d of (process.env.PATH || '').split(':')) {
      const p = join(d, name);
      if (existsSync(p) && !p.includes('trae-browser')) return p;
    }
  }
  throw new Error('未找到 Chrome/Chromium/Edge（可用 CHROME_BIN 指定）');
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
    if (r + 1e-6 < th) bad.push({ text: t.slice(0, 60), ratio: +r.toFixed(2), threshold: th, color: st.color, size, weight });
  }
  return { nodes, minRatio: +(Number.isFinite(min) ? min : 0).toFixed(2), minText, violations: bad.slice(0, 8), violationCount: bad.length };
}

const cases = [];
for (const [w, h] of [[1440, 900], [1366, 768], [640, 640], [320, 640]]) cases.push({ baseW: w, baseH: h, zoom: 1 });
for (const [w, h] of [[1440, 900], [1366, 768], [640, 640], [320, 640]]) for (const zoom of [1.25, 1.5]) cases.push({ baseW: w, baseH: h, zoom });
for (const c of cases) {
  c.cssW = Math.round(c.baseW / c.zoom);
  c.cssH = Math.round(c.baseH / c.zoom);
  c.id = `${c.baseW}x${c.baseH}@${Math.round(c.zoom * 100)}%`;
}

const report = { ok: false, browser: null, browserPath: null, html: args.html, startedAt: new Date().toISOString(), cases: [], failedCases: [] };
let cdp; let chrome; let tmp;
try {
  const profileDir = mkdtempSync(join(tmpdir(), 't18c-profile-'));
  tmp = mkdtempSync(join(tmpdir(), 't18c-tmp-'));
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
  const t0 = Date.now();
  while (!existsSync(portFile)) { if (Date.now() - t0 > 20000) throw new Error('浏览器启动超时：' + errTail); await sleep(50); }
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
  const press = async (key, code, vk, modifiers = 0, text) => {
    const base = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers };
    if (text !== undefined) { base.text = text; base.unmodifiedText = text; }
    await send('Input.dispatchKeyEvent', { type: text !== undefined ? 'keyDown' : 'rawKeyDown', ...base });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Log.enable');
  try { await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadRoot, eventsEnabled: true }); } catch { try { await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadRoot }); } catch { /* ignore */ } }
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__storageWrites = [];
      try {
        const orig = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          try { window.__storageWrites.push({ type: this === window.sessionStorage ? 'session' : (this === window.localStorage ? 'local' : 'other'), key: String(k) }); } catch {}
          return orig.call(this, k, v);
        };
      } catch {}
      try {
        const d = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
        if (d && d.set) Object.defineProperty(Document.prototype, 'cookie', {
          configurable: d.configurable, enumerable: d.enumerable, get: d.get,
          set(v) { try { window.__storageWrites.push({ type: 'cookie', key: String(v).slice(0, 24) }); } catch {} return d.set.call(this, v); }
        });
      } catch {}
    })();`
  });
  let requests = []; let consoleErrors = []; let pageErrors = []; let logErrors = [];
  cdp.send('Network.enable', {}, sessionId).catch(() => {});
  // 注册事件监听（在 attach 后、首次导航前）
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); });
  cdp.on('Runtime.exceptionThrown', (p) => { const d = p.exceptionDetails || {}; pageErrors.push(d.exception?.description || d.text || 'exception'); });
  cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) requests.push(p.request.url); });
  cdp.on('Log.entryAdded', (p) => { const e = p.entry || {}; if (e.level === 'error') logErrors.push(`${e.source || ''}: ${e.text || ''}`); });

  for (const c of cases) {
    requests = []; consoleErrors = []; pageErrors = []; logErrors = [];
    const dlDir = join(downloadRoot, c.id.replace(/[^0-9a-zA-Z@%x]+/g, '_')); mkdirSync(dlDir, { recursive: true });
    try { await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir, eventsEnabled: true }); } catch { /* ignore */ }
    await send('Emulation.setDeviceMetricsOverride', { width: c.cssW, height: c.cssH, deviceScaleFactor: c.zoom, mobile: false });
    await sleep(60);
    await send('Page.navigate', { url: pathToFileURL(args.html).href });
    await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '页面初始化');
    await sleep(120);
    const res = { id: c.id, base: [c.baseW, c.baseH], zoom: c.zoom, cssViewport: [c.cssW, c.cssH], flags: {}, states: {} };
    // 空态
    const idle = await evaluate(`(() => {
      const links = Array.from(document.querySelectorAll('a[href],link[href],script[src],img[src],iframe,object,embed')).map((el) => el.getAttribute('href') || el.getAttribute('src') || '').filter((v) => /^(https?:)?\\/\\//i.test(v));
      const w = window.innerWidth; const h = window.innerHeight;
      const side = document.getElementById('sidebar'); const wb = document.getElementById('workbench');
      const probe = (el) => { const r = el.getBoundingClientRect(); const st = getComputedStyle(el); return { rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }, scrollH: el.scrollHeight, clientH: el.clientHeight, scrollW: el.scrollWidth, clientW: el.clientWidth, overflowY: st.overflowY, overflowX: st.overflowX, transform: st.transform, tabIndex: el.tabIndex, hiddenAttr: el.hasAttribute('hidden'), ariaHidden: el.getAttribute('aria-hidden'), inert: el.hasAttribute('inert') }; };
      return { innerW: w, innerH: h, dpr: window.devicePixelRatio, overflow: document.documentElement.scrollWidth - w, bodyOverflow: document.body.scrollWidth - w,
        links, title: document.title, brand: document.querySelector('.brand-name')?.textContent, welcome: !!document.getElementById('welcomeCard'),
        menuDisplay: getComputedStyle(document.getElementById('btnMobileAgents')).display, demoVisible: (() => { const b = document.getElementById('btnLoadDemo'); if (!b) return false; const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; })(),
        sidebar: probe(side), workbench: probe(wb) };
    })()`);
    res.states.idle = idle;
    res.states.idleContrast = await evaluate(`(${contrastScanFn.toString()})()`);
    // 键盘 Tab 到「载入内置示例任务」并 Enter 启动
    let reached = false; let tabCount = 0; const tabTrail = [];
    await evaluate('document.body.focus()');
    for (let i = 0; i < 80; i++) {
      await press('Tab', 'Tab', 9);
      tabCount++;
      const cur = await evaluate("(() => { const el = document.activeElement; const r = el?.getBoundingClientRect ? el.getBoundingClientRect() : null; return { id: el?.id || '', loadDemo: !!el?.hasAttribute?.('data-load-demo'), tag: el?.tagName || '', tabIndex: el?.tabIndex, inSidebar: !!el?.closest?.('#sidebar'), inWorkbench: !!el?.closest?.('#workbench'), rect: r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height } : null }; })()");
      if (i < 4) tabTrail.push(cur);
      if (cur.loadDemo || cur.id === 'btnLoadDemo') { reached = true; break; }
    }
    const closedDrawerTabOk = idle.menuDisplay === 'none'
      ? !tabTrail.some((x) => x.inWorkbench)
      : (tabTrail[0].id === 'btnMobileAgents' && !tabTrail.some((x) => x.inSidebar || x.inWorkbench));
    res.keyboard = { reached, tabCount, tabTrail, closedDrawerTabOk };
    if (!reached) throw new Error('键盘 Tab 80 次未到达载入演示按钮');
    await press('Enter', 'Enter', 13, 0, '\r');
    await waitFor("document.getElementById('statusChip').textContent.includes('等你拍板')", '运行到 HUMAN_GATE');
    await sleep(220);
    const gate = await evaluate(`(() => {
      const g = document.getElementById('gateCard'); const r = g ? g.getBoundingClientRect() : null;
      const w = window.innerWidth;
      return { card: !!g, status: document.getElementById('statusChip').textContent.trim(), overflow: document.documentElement.scrollWidth - w, bodyOverflow: document.body.scrollWidth - w,
        rect: r ? { left: r.left, right: r.right, width: r.width } : null,
        openBlockers: Array.from(document.querySelectorAll('#gateCard .finding[data-severity="blocker"][data-status="open"]')).map((f) => f.getAttribute('data-finding')) };
    })()`);
    res.states.gate = gate;
    res.states.gateContrast = await evaluate(`(${contrastScanFn.toString()})()`);
    // 键盘 Enter 连续接受 3 条 blocker（焦点由产品 focusGateNext 推进）
    const acceptSeq = [];
    for (let i = 0; i < 3; i++) {
      const target = await evaluate(`(() => { const b = document.querySelector('#gateCard .f-actions [data-gate-action="accept"]'); if (!b) return null; b.focus(); return { finding: b.getAttribute('data-finding'), active: document.activeElement === b }; })()`);
      if (!target) throw new Error('第 ' + (i + 1) + ' 次接受前找不到 accept 按钮');
      await press('Enter', 'Enter', 13, 0, '\r');
      await waitFor(`!document.querySelector('#gateCard .f-actions [data-gate-action="accept"][data-finding="${target.finding}"]') || document.querySelector('#gateCard [data-decision-for="${target.finding}"]')?.getAttribute('data-decision-status') === 'resolved'`, '接受 ' + target.finding);
      await sleep(180);
      acceptSeq.push({ finding: target.finding, active: await evaluate("({ id: document.activeElement?.id || '', action: document.activeElement?.getAttribute?.('data-gate-action') || '', finding: document.activeElement?.getAttribute?.('data-finding') || '', dataExport: document.activeElement?.getAttribute?.('data-export') || '', inFinalize: !!document.activeElement?.closest?.('#finalizeCard') })") });
    }
    await waitFor("Boolean(document.getElementById('finalizeCard'))", '定稿卡出现');
    await sleep(200);
    const ready = await evaluate(`(() => {
      const el = document.activeElement; const w = window.innerWidth;
      return { status: document.getElementById('statusChip').textContent.trim(), overflow: document.documentElement.scrollWidth - w, bodyOverflow: document.body.scrollWidth - w,
        active: { dataExport: el?.getAttribute?.('data-export') || '', inFinalize: !!el?.closest?.('#finalizeCard'), tag: el?.tagName || '' },
        openBlockers: document.querySelectorAll('#gateCard .finding[data-severity="blocker"][data-status="open"]').length };
    })()`);
    res.states.ready = ready;
    res.states.readyContrast = await evaluate(`(${contrastScanFn.toString()})()`);
    // 键盘 Enter 打开导出弹窗
    await press('Enter', 'Enter', 13, 0, '\r');
    await waitFor("!document.getElementById('exportModal').hidden", '导出弹窗打开');
    await sleep(160);
    const modal = await evaluate(`(() => {
      const m = document.querySelector('#exportModal .modal'); const r = m ? m.getBoundingClientRect() : null; const w = window.innerWidth; const h = window.innerHeight;
      const btns = Array.from(document.querySelectorAll('#exportModal .modal-foot .btn')).map((b) => { const br = b.getBoundingClientRect(); const bs = getComputedStyle(b); return { text: b.textContent.trim(), id: b.id || '', rect: { left: br.left, right: br.right, top: br.top, bottom: br.bottom, width: br.width, height: br.height }, whiteSpace: bs.whiteSpace, flexWrap: bs.flexWrap, inView: br.width > 0 && br.height > 0 && br.left >= -1 && br.right <= w + 1 && br.top >= -1 && br.bottom <= h + 1 }; });
      const foot = document.querySelector('#exportModal .modal-foot'); const fr = foot ? foot.getBoundingClientRect() : null; const fs = foot ? getComputedStyle(foot) : null;
      const bodyEl = m ? (m.querySelector('.modal-body') || null) : null;
      return { open: !document.getElementById('exportModal').hidden, names: Array.from(document.querySelectorAll('#exportModal .m-name')).map((e) => e.textContent.trim()),
        overflow: document.documentElement.scrollWidth - w, bodyOverflow: document.body.scrollWidth - w,
        modalRect: r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height } : null,
        modalScrollOverflow: m ? m.scrollWidth - m.clientWidth : -1, modalScrollH: m ? m.scrollHeight : -1, modalClientH: m ? m.clientHeight : -1,
        modalOverflowY: m ? getComputedStyle(m).overflowY : '', footRect: fr ? { left: fr.left, right: fr.right, top: fr.top, bottom: fr.bottom, width: fr.width, height: fr.height } : null,
        footDisplay: fs ? fs.display : '', footDirection: fs ? fs.flexDirection : '', footWrap: fs ? fs.flexWrap : '', footGap: fs ? fs.gap : '',
        bodyScrollH: bodyEl ? bodyEl.scrollHeight : -1, bodyClientH: bodyEl ? bodyEl.clientHeight : -1, bodyOverflowY: bodyEl ? getComputedStyle(bodyEl).overflowY : '',
        buttons: btns, activeInModal: !!document.activeElement?.closest?.('#exportModal') };
    })()`);
    res.states.modal = modal;
    res.states.modalContrast = await evaluate(`(${contrastScanFn.toString()})()`);
    // 键盘在弹窗内 Tab 遍历到底部下载按钮（验证焦点陷阱与滚动可见），再 Enter 下载 Markdown 档案
    const modalTabSeq = [];
    await evaluate("document.getElementById('btnCloseModal').focus()");
    for (let i = 0; i < 24; i++) {
      await press('Tab', 'Tab', 9);
      const info = await evaluate("(() => { const el = document.activeElement; const r = el.getBoundingClientRect(); const modal = document.querySelector('#exportModal .modal'); return { dl: el?.getAttribute?.('data-download') || '', id: el?.id || '', text: (el?.textContent || '').trim().slice(0, 20), inside: !!el?.closest?.('#exportModal'), inView: !!r && r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, modalScrollTop: modal ? modal.scrollTop : -1 }; })()");
      modalTabSeq.push(info);
      if (info.dl === 'research-dossier.md') break;
    }
    const reachedMdByTab = modalTabSeq.some((x) => x.dl === 'research-dossier.md');
    const modalTabStayedInside = modalTabSeq.length > 0 && modalTabSeq.every((x) => x.inside);
    if (!reachedMdByTab) await evaluate("document.querySelector('#exportModal [data-download=\"research-dossier.md\"]').focus()");
    const beforeDownloadActive = await evaluate("document.activeElement?.getAttribute?.('data-download') || ''");
    const focusedDownloadInView = await evaluate("(() => { const r = document.activeElement.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; })()");
    res.modalKeyboard = { reachedMdByTab, modalTabStayedInside, focusedDownloadInView, seq: modalTabSeq.map((x) => ({ dl: x.dl, id: x.id, text: x.text, inside: x.inside, inView: x.inView })) };
    await press('Enter', 'Enter', 13, 0, '\r');
    const dlFile = join(dlDir, 'research-dossier.md');
    const td = Date.now(); while (!existsSync(dlFile) && Date.now() - td < 8000) await sleep(60);
    await sleep(250);
    const dlExists = existsSync(dlFile);
    const dlInfo = dlExists ? (() => { const txt = readFileSync(dlFile, 'utf8'); return { exists: true, bytes: Buffer.byteLength(txt), hasTitle: txt.includes('# Study Agent 研究档案'), hasCharts: txt.includes('## 10. 数据图表（确定性内联 SVG）') && txt.includes('<svg'), hasSummary: txt.includes('## 11. 验证摘要'), hasSources: txt.includes('## 12. 证据来源表'), hasScript: /<script|https?:\/\/[^\s]*(?:\.js|\.css)/i.test(txt) }; })() : { exists: false };
    res.download = { beforeDownloadActive, ...dlInfo };
    // Esc 关闭导出弹窗
    await press('Escape', 'Escape', 27);
    await waitFor("document.getElementById('exportModal').hidden", 'Esc 关闭导出弹窗');
    await sleep(100);
    const afterEsc = await evaluate("({ hidden: document.getElementById('exportModal').hidden, activeExport: document.activeElement?.getAttribute?.('data-export') || '', inFinalize: !!document.activeElement?.closest?.('#finalizeCard'), storageKeys: Object.keys(localStorage).length + Object.keys(sessionStorage).length, storageWrites: Array.isArray(window.__storageWrites) ? window.__storageWrites : [], cookie: document.cookie })");
    res.states.afterEsc = afterEsc;
    // 外链/错误/存储
    const external = requests.filter((u) => /^(https?|wss?):/i.test(u));
    const nonLocal = requests.filter((u) => !/^(file:|data:|blob:|about:)/i.test(u));
    res.network = { total: requests.length, external, nonLocal };
    res.errors = { console: consoleErrors, page: pageErrors, log: logErrors };
    res.storage = { writes: afterEsc.storageWrites, keys: afterEsc.storageKeys, cookie: afterEsc.cookie };
    const contrastStates = [res.states.idleContrast, res.states.gateContrast, res.states.readyContrast, res.states.modalContrast];
    const overflowStates = [idle.overflow, gate.overflow, ready.overflow, modal.overflow];
    res.contrast = { states: contrastStates.map((x) => ({ nodes: x.nodes, minRatio: x.minRatio, violationCount: x.violationCount, minText: x.minText })), violationTotal: contrastStates.reduce((s, x) => s + x.violationCount, 0), minRatio: Math.min(...contrastStates.map((x) => x.minRatio)) };
    const flags = {
      zeroExternal: external.length === 0 && nonLocal.length === 0 && idle.links.length === 0,
      zeroErrors: consoleErrors.length === 0 && pageErrors.length === 0 && logErrors.length === 0,
      noStorage: afterEsc.storageWrites.length === 0 && afterEsc.storageKeys === 0 && afterEsc.cookie === '',
      contrastOk: res.contrast.violationTotal === 0,
      noOverflow: overflowStates.every((v) => v <= 0),
      keyboardMainFlow: reached && gate.card && gate.openBlockers.length === 3 && acceptSeq.length === 3 && ready.active.dataExport === 'finalize' && ready.active.inFinalize &&
        ready.openBlockers === 0 && modal.open && modal.activeInModal && modal.names.join('|') === 'research-dossier.md|run-bundle.json|trace.jsonl' &&
        reachedMdByTab && modalTabStayedInside && dlInfo.exists && dlInfo.hasTitle && dlInfo.hasCharts && dlInfo.hasSummary && dlInfo.hasSources && !dlInfo.hasScript &&
        afterEsc.hidden && afterEsc.activeExport === 'finalize',
      closedDrawerNotInTabOrder: closedDrawerTabOk,
      modalButtonsInView: modal.buttons.length === 4 && modal.buttons.every((b) => b.inView)
    };
    res.observations = [];
    if (!flags.modalButtonsInView) res.observations.push('export-modal-footer-below-fold-initial-view');
    res.flags = flags;
    res.ok = Object.values(flags).every(Boolean);
    if (!res.ok) report.failedCases.push({ id: c.id, flags: Object.fromEntries(Object.entries(flags).filter(([, v]) => !v)) });
    report.cases.push(res);
    console.log((res.ok ? 'PASS ' : 'FAIL ') + c.id + ' ' + JSON.stringify({ flags: Object.fromEntries(Object.entries(flags).filter(([, v]) => !v)), overflow: overflowStates, contrastMin: res.contrast.minRatio, contrastViol: res.contrast.violationTotal, network: res.network.total, errors: consoleErrors.length + pageErrors.length + logErrors.length, modBtnsInView: flags.modalButtonsInView }));
  }
  report.ok = report.failedCases.length === 0;
  report.finishedAt = new Date().toISOString();
  mkdirSync(dirname(args.report), { recursive: true });
  writeFileSync(args.report, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, browser: report.browser, html: report.html, total: report.cases.length, failed: report.failedCases.length, failedCases: report.failedCases, report: args.report }, null, 2));
  cdp.close(); chrome.kill('SIGKILL');
  await sleep(200);
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  process.exitCode = report.ok ? 0 : 1;
} catch (err) {
  console.error('FATAL', err && err.stack ? err.stack : String(err));
  try { if (cdp) cdp.close(); } catch { /* ignore */ }
  try { if (chrome) chrome.kill('SIGKILL'); } catch { /* ignore */ }
  try { if (tmp) rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  process.exitCode = 1;
}
