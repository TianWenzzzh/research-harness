// T-28D 亮点与体验门控复验（真实 Chrome/CDP；支持 CHROME_BIN）
// 视口：1440x900 / 1024x768 / 768x1024 / 320x720 / 320x640；输出 private/t28a/report.json。
// 口径：内部自动化走查（非真人测试；非真实读屏器/语音实测）。P0/P1 失败退出码 1；P2/观察项记录可退出 0（见 report.policy）。
// 只读 release/study-agent.html、src/data 真实 UCI CSV、Node 侧同一内置 runtime 真值；不改产品代码。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createBuiltInRuntime } from '../../src/harness/demo.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const args = { html: join(root, 'release/study-agent.html'), report: join(root, 'private/t28a/report.json') };
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--html') args.html = resolve(process.argv[++i]);
  else if (process.argv[i] === '--report') args.report = resolve(process.argv[++i]);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
// T-28D 门控复验：工程 T-28C PR #87 head 18e9cae 的 release 常量
const EXPECT_RELEASE_BYTES = 699675;
const EXPECT_RELEASE_SHA = '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba';
const VIEWPORTS = [
  { id: '1440x900', w: 1440, h: 900 },
  { id: '1024x768', w: 1024, h: 768 },
  { id: '768x1024', w: 768, h: 1024 },
  { id: '320x720', w: 320, h: 720 },
  { id: '320x640', w: 320, h: 640 }
];
// T-28A 定稿口径
const DESIGN4 = ['1440x900', '1024x768', '768x1024', '320x720']; // 导出预览开关 4 设计视口
const FIRST_ACTION_320_MAX = 1200; // T-28A：上限 ≤1,200
const FIRST_ACTION_320_TARGET = 1180; // T-28A：目标 ≤1,180（门控按目标）
const GATE_COL_1024_MIN = 260; // 1024–1199 每栏 ≥260
const FIRST_ACTION_1024_MAX = 308; // 基线 306.75，不回归（容差 ≤1.25px）
const FIRST_ACTION_1440_MAX = 280; // 基线 278.16，不变
const GATE_COL_1440_RANGE = [362, 365]; // 基线 363.33/363.33/363.34
const WELCOME_EXAMPLE = '可核验闭环微示例：clm-011 → ev-004（演示语料）+ 复算 r=0.098（n=395）→ 审稿拦过度推断 → 你决定 → 研究档案';
// 亮点通用不变量基线（T-28B main 8744e51）：不得新增按钮/入口/路由
const BASELINE_INITIAL_BUTTONS = 22;
const BASELINE_ROUTE_BUTTONS = 23;
const BASELINE_ENTRIES = ['btnQuickProfile:quick-profile', 'btnLoadDemo:builtin-demo'];
const BASELINE_ROUTE_ACTIONS = ['focus-input', 'open-quick-profile', 'use-demo'];
const LONG_Q = '请分析这份关于高中生学习时间与数学成绩关系的本地 CSV 数据，重点关注学习时间、缺勤次数与最终成绩 G3 之间的观察性关联，并说明样本量、缺失值与分组差异；不要编造引用或因果结论。';

// Node 侧真值（与页面同一内置 runtime；用于校验亮点 A/B/C 展示的是真实数据而非写死）
const LABELS = {
  claim: { supported: '有依据', weak: '证据较弱', needs_evidence: '需补证据', unsupported: '无依据', contradicted: '与证据矛盾', not_checked: '未核验' },
  cat: { real_public: '真实公开', demo_corpus: '演示语料', synthetic: '合成数据', model_generated: '模型生成', user_provided: '用户提供' },
  sev: { blocker: '阻断项', major: '重要项', minor: '提示项' },
  act: { accept_fix: '接受修改', edit: '手动改写', override: '写理由覆盖', request_more: '要求补充' },
  replay: { consistent: '一致', inconsistent: '不一致', failed: '失败', not_checked: '未检查' }
};
const countText = (map, lab) => {
  if (!map || typeof map !== 'object') return '—';
  const parts = Object.keys(lab).filter((k) => Number(map[k]) > 0).map((k) => `${lab[k]} ${map[k]}`);
  return parts.length ? parts.join(' · ') : '—';
};
function truthGate() {
  const { runtime } = createBuiltInRuntime({ root });
  const gate = runtime.run();
  const evIds = gate.evidenceCards.map((c) => c.id).sort();
  const claims = {};
  for (const c of gate.claims) claims[c.id] = { ev: (c.evidenceIds || []).slice().sort(), nr: (c.numberRefs || []).length, fd: gate.findings.filter((f) => f.claimId === c.id).length };
  return { evIds, claims, claimCount: gate.claims.length, evidenceCount: gate.evidenceCards.length };
}
function truthReview(mode) {
  const { runtime } = createBuiltInRuntime({ root });
  const gate = runtime.run();
  const blockers = gate.findings.filter((f) => f.severity === 'blocker' && f.status === 'open');
  runtime.applyGateDecisions(blockers.map((f, i) => (mode === 'override' && i === 0
    ? { gateId: 'gate-01', findingId: f.id, action: 'override', actor: 'human:owner', reason: 'T-28D 复核：保留原文并披露局限。' }
    : { gateId: 'gate-01', findingId: f.id, action: 'accept_fix', actor: 'human:owner', reason: 'T-28D 复核：接受修改。' })));
  const bundle = runtime.exportRun().bundle; const vs = bundle.verificationSummary || {};
  return {
    items: [
      '产物 7/7',
      `主张 ${bundle.claims.length} 条（${countText(vs.claimVerification, LABELS.claim)}）`,
      `证据卡 ${vs.evidenceCount} 张（${countText(vs.evidenceByCategory, LABELS.cat)}）`,
      `审稿发现 ${vs.findings?.total} 条（${countText(vs.findings?.bySeverity, LABELS.sev)}）`,
      `人工决定 ${vs.decisionsCount} 条（${countText(vs.decisionsByAction, LABELS.act)}）`,
      `图表 ${bundle.charts.length} 幅`,
      `证据来源 ${bundle.evidenceSources.length} 条`,
      `回放 ${LABELS.replay[vs.replayStatus] || vs.replayStatusLabel || '—'}`
    ]
  };
}
const TRUTH = { gate: truthGate(), reviewAccept: truthReview('accept'), reviewOverride: truthReview('override') };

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
      const contrast = await evaluate(`(${contrastScanFn.toString()})()`);
      return { overflow, clip, typo, contrast };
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
        // ================= 1) 初始空态：首屏/微示例 A/控件基线/亮点通用不变量 =================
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
          const title = q('#welcomeTitle'); const boundary = q('#welcomeBoundary'); const exEl = q('#welcomeExample');
          const tr = rect(title), br = rect(boundary), exR = rect(exEl); const exSt = exEl ? getComputedStyle(exEl) : null;
          const exVisible = !!exEl && exSt.display !== 'none' && exSt.visibility !== 'hidden' && exR.width > 0 && exR.height > 0;
          const hlEls = Array.from(document.querySelectorAll('[data-highlight],[data-highlights],#highlights,.highlights,.highlight-card'));
          const hlText = hlEls.map((el) => (el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 300)).join(' | ');
          const hlNums = Array.from(new Set((hlText.match(/\\d+(?:\\.\\d+)?/g) || [])));
          const welcomeFocusables = document.querySelectorAll('#welcomeCard button, #welcomeCard a[href], #welcomeCard input, #welcomeCard select, #welcomeCard textarea, #welcomeCard [tabindex]:not([tabindex="-1"])').length;
          return {
            entries: entries.map((e) => ({ id: e.id || '', entry: e.getAttribute('data-entry') || '' })),
            buttonCount: btns.length,
            anchors, externalResources: extRes, welcomeFocusables,
            highlights: { containers: hlEls.length, textSample: hlText.slice(0, 300), numbers: hlNums.slice(0, 40) },
            example: exEl ? { exists: true, text: exEl.textContent.trim(), tag: exEl.tagName, visible: exVisible, display: exSt.display, inStream: inStream(exR), rect: exR, tabIndex: exEl.tabIndex, role: exEl.getAttribute('role'), href: exEl.getAttribute('href'), hasTabindexAttr: exEl.hasAttribute('tabindex') } : { exists: false },
            welcome: {
              streamRect: rect(stream), scrollTop: stream ? stream.scrollTop : null,
              title: tr ? { ...tr, inStream: inStream(tr) } : null,
              entriesInStream: er.every((r) => inStream(r)),
              boundary: br ? { ...br, inStream: inStream(br), inViewportY: br.top >= -1 && br.bottom <= innerHeight + 1, scrollW: boundary.scrollWidth, clientW: boundary.clientWidth, scrollH: boundary.scrollHeight, clientH: boundary.clientHeight, marginBottom: sr ? +(sr.bottom - br.bottom).toFixed(2) : null } : null,
              overlaps: { titleEntries: tr ? er.reduce((a, r) => a + overlap(tr, r), 0) : 0, entries: overlap(er[0], er[1]), titleBoundary: overlap(tr, br), entriesBoundary: br ? er.reduce((a, r) => a + overlap(br, r), 0) : 0, exampleEntries: exVisible ? er.reduce((a, r) => a + overlap(exR, r), 0) : 0, exampleBoundary: exVisible ? overlap(exR, br) : 0, exampleTitle: exVisible ? overlap(exR, tr) : 0 },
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

        // ================= 2) 人工闸门：首动作/1024 两栏+决定整行/1440 不变/按钮 32px =================
        await load();
        await click('#btnLoadDemo'); await waitFor("document.getElementById('statusChip').textContent.includes('等你拍板')", '人工闸门'); await sleep(260);
        const gateEvalExpr = `(() => {
          const card = document.getElementById('gateCard'); const cr = card.getBoundingClientRect();
          const board = document.getElementById('gateBoard'); const bs = getComputedStyle(board);
          const cols = Array.from(document.querySelectorAll('#gateBoard > .gate-col')).map((c) => { const r = c.getBoundingClientRect(); return { col: c.getAttribute('data-gate-col') || '', left: +r.left.toFixed(2), top: +r.top.toFixed(2), right: +r.right.toFixed(2), bottom: +r.bottom.toFixed(2), width: +r.width.toFixed(2), height: +r.height.toFixed(2), scrollW: c.scrollWidth, clientW: c.clientWidth, scrollH: c.scrollHeight, clientH: c.clientHeight }; });
          const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          let colsOverlap = 0; for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) colsOverlap += overlap(cols[i], cols[j]);
          const firstAccept = document.querySelector('#gateCard [data-gate-action="accept"]');
          const firstActionDistance = firstAccept ? +(firstAccept.getBoundingClientRect().top - cr.top).toFixed(2) : null;
          const actions = Array.from(document.querySelectorAll('#gateCard [data-gate-action]')).map((b) => { const r = b.getBoundingClientRect(); const s = getComputedStyle(b); return { action: b.getAttribute('data-gate-action'), w: +r.width.toFixed(1), h: +r.height.toFixed(1), minHeight: s.minHeight, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }; });
          let actionOverlap = 0; for (let i = 0; i < actions.length; i++) for (let j = i + 1; j < actions.length; j++) actionOverlap += overlap(actions[i].rect, actions[j].rect);
          const decEl = document.querySelector('.gate-col-decision'); const kickEl = document.querySelector('.gate-col-k');
          return { cardWidth: +cr.width.toFixed(2), boardWidth: +board.getBoundingClientRect().width.toFixed(2), gap: bs.columnGap, marginTop: bs.marginTop, gridCols: bs.gridTemplateColumns, order: cols.map((c) => c.col), decisionGridColumn: decEl ? getComputedStyle(decEl).gridColumn : null, kickerDisplay: kickEl ? getComputedStyle(kickEl).display : null, cols, colsOverlap, firstActionDistance, actions, actionOverlap, pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth } };
        })()`;
        const gate = await evaluate(gateEvalExpr);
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

        // T-28A：resize 序列（1440→1024/1100/1199/1200/1023/1024/1440）无回归
        let resizeSeq = null;
        if (vp.id === '1440x900') {
          const steps = [{ w: 1024, h: 768 }, { w: 1100, h: 800 }, { w: 1199, h: 800 }, { w: 1200, h: 800 }, { w: 1023, h: 768 }, { w: 1024, h: 768 }, { w: 1440, h: 900 }];
          resizeSeq = [];
          for (const st of steps) {
            await send('Emulation.setDeviceMetricsOverride', { width: st.w, height: st.h, deviceScaleFactor: 1, mobile: false });
            await sleep(240);
            const m = await evaluate(gateEvalExpr); m.w = st.w; m.h = st.h;
            resizeSeq.push(m);
          }
          await sleep(120);
        }

        // 亮点 B：工作台证据矩阵（默认折叠；展开 12×5 + 计数；引用与真实 claims 一致；首列 sticky；无新增按钮/链接）
        await click('#btnWbToggle');
        await waitFor("(() => { const w = document.getElementById('workbench'); const r = w.getBoundingClientRect(); return getComputedStyle(w).display !== 'none' && r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1; })()", '工作台');
        await sleep(150);
        await click('#wbtab-evidence'); await waitFor("Boolean(document.getElementById('evMatrix'))", '证据矩阵'); await sleep(150);
        const matrixClosed = await evaluate(`(() => {
          const d = document.getElementById('evMatrix'); const panel = document.getElementById('wbPanel');
          return { exists: !!d, open: d ? d.open : null, summary: d ? d.querySelector('summary').textContent.trim() : '', detailsH: d ? d.getBoundingClientRect().height : 0, panelOverflow: panel ? panel.scrollWidth - panel.clientWidth : -1, overflow: document.documentElement.scrollWidth - innerWidth, bodyOverflow: document.body.scrollWidth - innerWidth, focusables: d ? d.querySelectorAll('button,a,input,select,textarea').length : -1 };
        })()`);
        await evaluate("document.querySelector('#evMatrix > summary').click()"); await sleep(180);
        const matrixOpen = await evaluate(`(() => {
          const d = document.getElementById('evMatrix'); const wrap = d.querySelector('.ev-matrix-wrap'); const tbl = d.querySelector('table'); const panel = document.getElementById('wbPanel');
          const heads = Array.from(tbl.querySelectorAll('thead th')).map((th) => th.textContent.trim());
          const statusFromList = {};
          for (const b of document.querySelectorAll('#wbPanel .wb-claim[data-claim]')) statusFromList[b.getAttribute('data-claim')] = b.querySelector('.claim-flag')?.textContent.trim() || '';
          const rows = Array.from(tbl.querySelectorAll('tbody tr')).map((tr) => ({ id: tr.querySelector('th .em-id')?.textContent.trim() || '', title: tr.querySelector('th')?.getAttribute('title') || '', cells: Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim()) }));
          const firstCol = tbl.querySelector('tbody th'); const before = firstCol.getBoundingClientRect().left;
          wrap.scrollLeft = 120; const after = firstCol.getBoundingClientRect().left; const scrolled = wrap.scrollLeft; wrap.scrollLeft = 0;
          return { open: d.open, summary: d.querySelector('summary').textContent.trim(), heads, rows, statusFromList,
            wrap: { scrollW: wrap.scrollWidth, clientW: wrap.clientWidth, overflowX: getComputedStyle(wrap).overflowX, tabindex: wrap.getAttribute('tabindex'), role: wrap.getAttribute('role'), aria: wrap.getAttribute('aria-label'), scrolled },
            sticky: { position: getComputedStyle(firstCol).position, left: getComputedStyle(firstCol).left, held: Math.abs(before - after) < 1.5 },
            panel: { scrollW: panel.scrollWidth, clientW: panel.clientWidth, overflow: document.documentElement.scrollWidth - innerWidth, bodyOverflow: document.body.scrollWidth - innerWidth },
            focusables: d.querySelectorAll('button,a,input,select,textarea').length, anchors: d.querySelectorAll('a').length,
            rowThScope: Array.from(tbl.querySelectorAll('tbody th')).every((th) => th.getAttribute('scope') === 'row'), colThScope: Array.from(tbl.querySelectorAll('thead th')).every((th) => th.getAttribute('scope') === 'col') };
        })()`);
        const matrixScan = await scanAll('#wbPanel');
        await click('#btnWbClose'); await sleep(160);

        // ================= 3) 导出弹窗：预览开关/复核清单 C/展开收起 =================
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
          const review = document.getElementById('exportReview'); const rr = review ? review.getBoundingClientRect() : null; const manifest = modal.querySelector('.manifest');
          const reviewInfo = review ? {
            exists: true, aria: review.getAttribute('aria-label') || '', title: review.querySelector('.er-title')?.textContent.trim() || '',
            items: Array.from(review.querySelectorAll('li')).map((li) => li.textContent.trim().replace(/\\s*·\\s*$/, '')),
            visible: !!rr && rr.width > 0 && rr.height > 0 && rr.top >= br.top - 1 && rr.bottom <= br.bottom + 1 && rr.top >= 0 && rr.bottom <= innerHeight + 1,
            afterPreviewBeforeManifest: !!(toggle.compareDocumentPosition(review) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(review.compareDocumentPosition(manifest) & Node.DOCUMENT_POSITION_FOLLOWING),
            focusables: review.querySelectorAll('button,a,input,select,textarea,[tabindex]').length
          } : { exists: false };
          return {
            modal: rect(box), modalBody: { ...rect(body), scrollTop: body.scrollTop, scrollH: body.scrollHeight, clientH: body.clientHeight, maxScroll: body.scrollHeight - body.clientHeight },
            toggle: { ...rect(toggle), topFromModal: +(tr.top - br.top).toFixed(2), topFromBody: +(tr.top - bd.top).toFixed(2), inViewport, inModal, inBody, hitSelf: !!hit && (hit === toggle || toggle.contains(hit)), hitTag: hit ? hit.tagName + (hit.id ? '#' + hit.id : '') : null },
            aria: { expanded: toggle.getAttribute('aria-expanded'), controls: toggle.getAttribute('aria-controls'), controlsExists: !!document.getElementById(toggle.getAttribute('aria-controls') || '') },
            activeId: document.activeElement ? document.activeElement.id || '' : '',
            buttons, buttonOverlap, externalResources: extRes, review: reviewInfo,
            pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }
          };
        })()`);
        const exportScan = await scanAll('#exportModal .modal');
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
          return { expanded: t ? t.getAttribute('aria-expanded') : null, boxHidden: box ? box.hidden : null, boxVisible: !!r && r.width > 0 && r.height > 0, preLen: text.length, hasRealMarkers: /395/.test(text) && /UCI|student|CC-BY-4\\.0/i.test(text), mdHasReview: text.includes('复核清单（来自本次运行真值）'), previewNumbers: nums.slice(0, 300) };
        })()`);
        const exportExpandedScan = await scanAll('#exportModal .modal');
        await evaluate("(() => { const t = document.getElementById('btnTogglePreview'); if (t) t.click(); })()"); await sleep(110);
        const exportCollapsedAgain = await evaluate("(() => { const t = document.getElementById('btnTogglePreview'); const box = document.getElementById('exportPreviewBox'); return { expanded: t ? t.getAttribute('aria-expanded') : null, boxHidden: box ? box.hidden : null }; })()");
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('exportModal').hidden", '关闭导出弹窗'); await sleep(120);
        const exportClose = await evaluate("(() => { const a = document.activeElement; const app = document.getElementById('app'); return { activeId: a ? a.id || '' : '', activeText: a ? (a.textContent || '').trim().slice(0, 20) : '', appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden'), modalHidden: document.getElementById('exportModal').hidden }; })()");

        // ================= 4) 快速画像结果态：320 关闭按钮 sticky（结果/中部/滚到底）/焦点返回 =================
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
          const head = modal.querySelector('.modal-head'); const hr = head ? head.getBoundingClientRect() : null;
          const title = document.getElementById('localResultTitle'); const tr = title ? title.getBoundingClientRect() : null;
          return {
            scrollTop: modal.scrollTop, maxScroll: modal.scrollHeight - modal.clientHeight,
            modal: { left: +mr.left.toFixed(2), top: +mr.top.toFixed(2), right: +mr.right.toFixed(2), bottom: +mr.bottom.toFixed(2), width: +mr.width.toFixed(2), height: +mr.height.toFixed(2) },
            close: cr ? { left: +cr.left.toFixed(2), top: +cr.top.toFixed(2), right: +cr.right.toFixed(2), bottom: +cr.bottom.toFixed(2), width: +cr.width.toFixed(2), height: +cr.height.toFixed(2), inViewport, inModal, hitSelf: !!hit && (hit === close || close.contains(hit)), hitTag: hit ? hit.tagName + (hit.id ? '#' + hit.id : '') : null } : null,
            closePosition: close ? getComputedStyle(close).position : null, headPosition: head ? getComputedStyle(head).position : null,
            head: hr ? { top: +hr.top.toFixed(2), bottom: +hr.bottom.toFixed(2), height: +hr.height.toFixed(2) } : null,
            resultTitle: tr ? { top: +tr.top.toFixed(2), bottom: +tr.bottom.toFixed(2), visible: tr.width > 0 && tr.height > 0 } : null,
            titleClearOfHead: !!(tr && hr) ? tr.top >= hr.bottom - 1 : null,
            pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }
          };
        })()`);
        const quickAtResult = await quickMeasure();
        const quickScan = await scanAll('#newModal .modal');
        await evaluate("(() => { const m = document.querySelector('#newModal .modal'); m.scrollTop = Math.min(m.scrollHeight - m.clientHeight, Math.max(400, Math.round((m.scrollHeight - m.clientHeight) * 0.5))); })()"); await sleep(150);
        const quickScrolled = await quickMeasure();
        const quickScrolledScan = await scanAll('#newModal .modal');
        await evaluate("(() => { const m = document.querySelector('#newModal .modal'); m.scrollTop = m.scrollHeight - m.clientHeight; })()"); await sleep(150);
        const quickBottom = await quickMeasure();
        const quickBottomScan = await scanAll('#newModal .modal');
        await evaluate("(() => { const b = document.getElementById('btnCloseNew'); if (b) b.click(); })()"); await sleep(160);
        const quickClose = await evaluate("(() => { const a = document.activeElement; const app = document.getElementById('app'); return { activeId: a ? a.id || '' : '', modalHidden: document.getElementById('newModal').hidden, appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden') }; })()");
        await click('#btnQuickProfile'); await waitFor("!document.getElementById('newModal').hidden", '重开快速画像'); await sleep(120);
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('newModal').hidden", 'Esc 关闭快速画像'); await sleep(120);
        const quickEsc = await evaluate("(() => { const a = document.activeElement; const app = document.getElementById('app'); return { activeId: a ? a.id || '' : '', modalHidden: document.getElementById('newModal').hidden, appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden') }; })()");

        // ================= 4b) 导出复核清单动态计数：1440 含覆盖（vs 全接受）=================
        let exportOverride = null;
        if (vp.id === '1440x900') {
          await load(); await click('#btnLoadDemo'); await waitFor("document.getElementById('statusChip').textContent.includes('等你拍板')", '覆盖流程闸门'); await sleep(220);
          const ids = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding[data-severity=\"blocker\"][data-status=\"open\"]')).map((f) => f.getAttribute('data-finding'))");
          for (let i = 0; i < ids.length; i++) {
            const id = ids[i];
            const hasBody = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${id}"] .finding-body'))`);
            if (!hasBody) { await click(`#gateCard .finding-head[data-toggle-finding="${id}"]`); await sleep(70); }
            if (i === 0) {
              await click(`#gateCard [data-gate-action="ignore"][data-finding="${id}"]`); await waitFor("Boolean(document.getElementById('gateText'))", '覆盖表单'); await sleep(110);
              await evaluate("(() => { const ta = document.getElementById('gateText'); ta.focus(); ta.value = 'T-28D 复核：保留原文并披露局限。'; ta.dispatchEvent(new Event('input', { bubbles: true })); })()"); await sleep(100);
              await click('#gateConfirm'); await waitFor(`document.querySelector('.finding[data-finding="${id}"]')?.getAttribute('data-status') === 'overridden'`, '覆盖生效'); await sleep(120);
            } else {
              await click(`#gateCard [data-gate-action="accept"][data-finding="${id}"]`); await waitFor(`document.querySelector('.finding[data-finding="${id}"]')?.getAttribute('data-status') === 'resolved'`, '接受生效'); await sleep(100);
            }
          }
          await waitFor("document.getElementById('statusChip').textContent.includes('可定稿')", '覆盖后可定稿'); await sleep(160);
          await click('#btnRun'); await waitFor("!document.getElementById('exportModal').hidden", '覆盖导出弹窗'); await sleep(200);
          exportOverride = await evaluate(`(() => {
            const review = document.getElementById('exportReview'); const modal = document.querySelector('#exportModal .modal'); const mr = modal.getBoundingClientRect();
            const toggle = document.getElementById('btnTogglePreview'); const tr = toggle.getBoundingClientRect();
            return { items: Array.from(review?.querySelectorAll('li') || []).map((li) => li.textContent.trim().replace(/\\s*·\\s*$/, '')), reviewVisible: !!review && review.getBoundingClientRect().height > 0, toggleVisible: tr.top >= mr.top - 1 && tr.bottom <= mr.bottom + 1 && tr.top >= 0 && tr.bottom <= innerHeight + 1, focusables: review ? review.querySelectorAll('button,a,input,select,textarea,[tabindex]').length : -1, overflow: document.documentElement.scrollWidth - innerWidth, bodyOverflow: document.body.scrollWidth - innerWidth };
          })()`);
          await press('Escape', 'Escape', 27); await waitFor("document.getElementById('exportModal').hidden", '关闭覆盖导出'); await sleep(100);
        }

        // ================= 5) 全局扫描与错误 =================
        await load();
        const globalScan = await scanAll('#app');
        const external = requests.filter((u) => /^(https?|wss?):/i.test(u));
        res.errors = { console: consoleErrors, page: pageErrors, log: logErrors, external };
        res.states = { initial, route, gate, form, resizeSeq, matrix: { closed: matrixClosed, open: matrixOpen }, exportState, focusSeq, exportAfterExpand, exportCollapsedAgain, exportClose, quickAtResult, quickScrolled, quickBottom, quickClose, quickEsc, exportOverride };
        res.scans = { initial: initialScan, route: routeScan, gate: gateScan, form: form.scan, matrix: matrixScan, export: exportScan, exportExpanded: exportExpandedScan, quick: quickScan, quickScrolled: quickScrolledScan, quickBottom: quickBottomScan, global: globalScan };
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

  // 1) 320 首动作 ≤1,180px 目标（上限 ≤1,200；T-28A）
  C('gateFirstAction320Ok', all((v) => { if (!mobile(v)) return true; const d = v.states.gate?.firstActionDistance; return typeof d === 'number' && d <= FIRST_ACTION_320_TARGET && d <= FIRST_ACTION_320_MAX; }));

  // 2) 1024×768：两栏 + 决定区整行置顶、DOM decision→claim→review、每栏 ≥260、首动作不回归、无裁切/溢出/重叠
  C('gate1024ColsOk', (() => {
    const v = byId('1024x768'); if (!v) return false; const g = v.states.gate; if (!g) return false;
    const cols = g.cols || []; const d = cols.find((c) => c.col === 'decision'), c = cols.find((x) => x.col === 'claim'), r = cols.find((x) => x.col === 'review');
    const orderOk = (g.order || []).join('|') === 'decision|claim|review';
    const widthsOk = cols.length === 3 && cols.every((x) => x.width >= GATE_COL_1024_MIN && x.scrollW <= x.clientW + 1 && x.scrollH <= x.clientH + 1);
    const layoutOk = !!d && !!c && !!r && d.width >= (g.boardWidth || 0) - 2 && d.left <= c.left + 1 && c.left < r.left && d.top < c.top && Math.abs(c.top - r.top) <= 2;
    const kickerOk = g.kickerDisplay === 'none';
    const overlapOk = g.colsOverlap <= 1 && g.actionOverlap <= 1;
    const scan = v.scans.gate; const formScan = v.scans.form;
    const clean = g.pageOverflow.doc <= 0 && g.pageOverflow.body <= 0 && scan.overflow.doc <= 0 && scan.overflow.body <= 0 && scan.clip.items.length === 0 && formScan && formScan.overflow.doc <= 0 && formScan.overflow.body <= 0 && formScan.clip.items.length === 0;
    const firstOk = typeof g.firstActionDistance === 'number' && g.firstActionDistance <= FIRST_ACTION_1024_MAX;
    const exactOk = !!d && !!c && !!r && Math.abs(d.width - 698) <= 1 && Math.abs(c.width - 343) <= 1 && Math.abs(r.width - 343) <= 1 && typeof g.firstActionDistance === 'number' && Math.abs(g.firstActionDistance - 229.56) <= 1;
    return orderOk && widthsOk && layoutOk && kickerOk && overlapOk && clean && firstOk && exactOk;
  })());

  // 1440 三栏不变（宽度/间距/顺序/首动作/无重叠）
  C('gate1440ColsUnchangedOk', (() => {
    const v = byId('1440x900'); if (!v) return false; const g = v.states.gate; if (!g) return false;
    const cols = g.cols || []; const widths = cols.map((c) => c.width);
    const orderOk = (g.order || []).join('|') === 'claim|review|decision';
    const equal = widths.length === 3 && Math.max(...widths) - Math.min(...widths) <= 0.6;
    const inRange = widths.length === 3 && widths.every((w) => w >= GATE_COL_1440_RANGE[0] && w <= GATE_COL_1440_RANGE[1]);
    const gapOk = g.gap === '12px' && g.marginTop === '12px';
    const firstOk = typeof g.firstActionDistance === 'number' && g.firstActionDistance <= FIRST_ACTION_1440_MAX;
    const scan = v.scans.gate;
    const clean = g.colsOverlap <= 1 && g.actionOverlap <= 1 && g.pageOverflow.doc <= 0 && g.pageOverflow.body <= 0 && scan.overflow.doc <= 0 && scan.overflow.body <= 0 && scan.clip.items.length === 0;
    return orderOk && equal && inRange && gapOk && firstOk && clean;
  })());

  // T-28A：resize 序列 1440→1024→1100→1199→1200→1023→1024→1440 无回归
  C('resizeSequenceOk', (() => {
    const v = byId('1440x900'); const seq = v?.states.resizeSeq || [];
    if (seq.length !== 7) return false;
    const [s1024a, s1100, s1199, s1200, s1023, s1024b, s1440] = seq;
    const clean = (s) => s.colsOverlap <= 1 && s.pageOverflow.doc <= 0 && s.pageOverflow.body <= 0 && s.cols.every((c) => c.scrollW <= c.clientW + 1) && s.cols.length === 3;
    const medOk = (s) => s.w >= 1024 && s.w <= 1199 && clean(s) && s.order.join('|') === 'decision|claim|review' && s.cols.every((c) => c.width >= GATE_COL_1024_MIN) && s.kickerDisplay === 'none' && (s.decisionGridColumn === '1 / -1' || s.decisionGridColumn === '1 / span 2') && s.cols.find((c) => c.col === 'decision').width >= s.boardWidth - 2;
    const threeOk = (s) => clean(s) && s.order.join('|') === 'claim|review|decision' && new Set(s.cols.map((c) => Math.round(c.top))).size === 1 && s.cols.every((c) => Math.abs(c.width - s.cols[0].width) <= 1);
    const singleOk = (s) => clean(s) && s.order.join('|') === 'claim|review|decision' && new Set(s.cols.map((c) => Math.round(c.left))).size === 1 && s.cols[0].top < s.cols[1].top && s.cols[1].top < s.cols[2].top;
    const backOk = s1440.w === 1440 && threeOk(s1440) && s1440.cols.every((c) => c.width >= GATE_COL_1440_RANGE[0] && c.width <= GATE_COL_1440_RANGE[1]) && s1440.firstActionDistance <= FIRST_ACTION_1440_MAX;
    return medOk(s1024a) && medOk(s1100) && medOk(s1199) && threeOk(s1200) && singleOk(s1023) && medOk(s1024b) && backOk;
  })());

  // 3) 桌面按钮 32px（≥421）/ 320 40px
  C('buttonSizesOk', all((v) => {
    const g = v.states.gate; const f = v.states.form; if (!g?.actions || !f?.buttons) return false; const m = mobile(v);
    const actOk = g.actions.length === 9 && g.actions.every((b) => m ? (b.h >= 40 && parseFloat(b.minHeight) >= 40) : (Math.abs(b.h - 32) <= 0.6 && b.minHeight === '32px'));
    const formOk = f.buttons.length === 2 && f.buttons.every((b) => m ? (b.h >= 40 && parseFloat(b.minHeight) >= 40) : (Math.abs(b.h - 32) <= 0.6 && b.minHeight === '32px'));
    return actOk && formOk;
  }));

  // 4) 导出预览开关：4 设计视口无需滚动即可见可点；aria-expanded/controls；焦点顺序正确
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

  // 5) 320 快速画像结果态关闭按钮 sticky（结果/中部/滚到底）可见可点；标题不被 sticky 头遮挡；Esc/焦点返回不回归
  C('quickCloseSticky320Ok', (() => {
    const okVp = (id) => {
      const v = byId(id); if (!v) return false;
      const a = v.states.quickAtResult; const s = v.states.quickScrolled; const b = v.states.quickBottom;
      const ok = (m) => !!m && !!m.close && m.close.inViewport && m.close.inModal && m.close.hitSelf === true && m.pageOverflow.doc <= 0 && m.pageOverflow.body <= 0;
      return ok(a) && ok(s) && ok(b) && a.titleClearOfHead === true;
    };
    return okVp('320x720') && okVp('320x640');
  })());
  C('quickFocusReturnOk', all((v) => {
    const c = v.states.quickClose; const e = v.states.quickEsc;
    return !!c && c.modalHidden === true && c.activeId === 'btnQuickProfile' && c.appInert === false && c.appAriaHidden === null &&
      !!e && e.modalHidden === true && e.activeId === 'btnQuickProfile' && e.appInert === false && e.appAriaHidden === null;
  }));

  // 6A) 亮点 A：首屏可核验闭环微示例（逐字/≥421 可见/≤420 隐藏/首屏与边界余量不回归/无新增可聚焦）
  C('highlightWelcomeExampleOk', all((v) => {
    const i = v.states.initial; const w = i?.welcome; const ex = i?.example; if (!i || !w || !ex) return false;
    const textOk = ex.exists && ex.text === WELCOME_EXAMPLE && ex.tag === 'P';
    const welcomeOk = w.scrollTop === 0 && w.title?.inStream && w.entriesInStream && w.boundary?.inStream && w.boundary?.inViewportY && w.boundary?.scrollH === w.boundary?.clientH && w.boundary?.marginBottom >= 7 && w.pageOverflow.doc <= 0 && w.pageOverflow.body <= 0 && Object.values(w.overlaps || {}).every((x) => x <= 1);
    const focusOk = i.welcomeFocusables === 2 && ex.tabIndex === -1 && !ex.hasTabindexAttr && !ex.role && !ex.href;
    const visOk = mobile(v) ? (ex.visible === false && ex.display === 'none') : (ex.visible === true && ex.inStream === true && ex.rect.height > 0);
    return textOk && welcomeOk && focusOk && visOk;
  }));

  // 6B) 亮点 B：证据矩阵 12×5、引用/— 与真实 claims[].evidenceIds 一致、首列 sticky、0 溢出、无新增按钮/链接
  C('highlightEvidenceMatrixOk', (() => {
    const truth = TRUTH.gate;
    return all((v) => {
      const m = v.states.matrix; if (!m || !m.closed || !m.open) return false;
      const closed = m.closed, open = m.open;
      const expectedSummary = `证据矩阵（${truth.claimCount} 条主张 × ${truth.evidenceCount} 张证据卡）`;
      const expectedHeads = ['主张', '状态', ...truth.evIds, '复算值', '审稿发现'];
      const headsOk = open.heads.join('|') === expectedHeads.join('|');
      const rowsOk = open.rows.length === truth.claimCount && open.rows.every((row) => {
        const t = truth.claims[row.id]; if (!t) return false;
        const evExpected = truth.evIds.map((id) => t.ev.includes(id) ? '引用' : '—');
        return row.title.length > 0 && row.cells.length === 1 + truth.evIds.length + 2 && row.cells[0] === (open.statusFromList[row.id] || '') && row.cells[0].length > 0 && evExpected.every((val, j) => row.cells[1 + j] === val) && row.cells[1 + truth.evIds.length] === String(t.nr) && row.cells[2 + truth.evIds.length] === String(t.fd);
      });
      const r11 = open.rows.find((r) => r.id === 'clm-011'); const r06 = open.rows.find((r) => r.id === 'clm-006'); const r12 = open.rows.find((r) => r.id === 'clm-012');
      const knownOk = !!r11 && !!r06 && !!r12 &&
        truth.evIds.every((id, j) => r11.cells[1 + j] === ((id === 'ev-004' || id === 'ev-005') ? '引用' : '—')) && r11.cells[1 + truth.evIds.length] === '0' && r11.cells[2 + truth.evIds.length] === '1' &&
        truth.evIds.every((id, j) => r06.cells[1 + j] === '—') && r06.cells[1 + truth.evIds.length] === '5' &&
        truth.evIds.every((id, j) => r12.cells[1 + j] === '—') && r12.cells[2 + truth.evIds.length] === '2';
      const wrapOk = open.wrap.overflowX === 'auto' && open.wrap.scrollW > open.wrap.clientW + 1 && open.wrap.scrolled > 0 && open.wrap.tabindex === '0' && open.wrap.role === 'region' && open.wrap.aria === '证据矩阵（可横向滚动）';
      const stickyOk = open.sticky.position === 'sticky' && open.sticky.left === '0px' && open.sticky.held === true;
      const noNew = open.focusables === 0 && open.anchors === 0 && open.rowThScope === true && open.colThScope === true;
      const clean = closed.exists && closed.open === false && closed.summary === expectedSummary && closed.detailsH < 40 && closed.panelOverflow <= 0 && closed.overflow <= 0 && closed.bodyOverflow <= 0 && closed.focusables === 0 && open.open === true && open.summary === expectedSummary && open.panel.scrollW <= open.panel.clientW + 1 && open.panel.overflow <= 0 && open.panel.bodyOverflow <= 0;
      const scan = v.scans.matrix;
      const scanOk = !!scan && scan.overflow.doc <= 0 && scan.overflow.body <= 0 && scan.clip.items.length === 0 && scan.typo.offenders.length === 0;
      return headsOk && rowsOk && knownOk && wrapOk && stickyOk && noNew && clean && scanOk;
    });
  })());

  // 6C) 亮点 C：导出复核清单动态计数（全接受 vs 含覆盖）、无新增焦点停靠、不改导出 md
  C('highlightExportReviewOk', (() => {
    const baseOk = all((v) => {
      const e = v.states.exportState; const a = v.states.exportAfterExpand; const rv = e?.review;
      if (!e || !a || !rv || !rv.exists) return false;
      const expected = TRUTH.reviewAccept.items;
      const itemsOk = rv.items.length === expected.length && rv.items.join('\n') === expected.join('\n');
      const layoutOk = rv.aria === '导出复核清单' && rv.title === '复核清单（来自本次运行真值）' && rv.visible === true && rv.afterPreviewBeforeManifest === true && rv.focusables === 0;
      return itemsOk && layoutOk && a.mdHasReview === false && e.pageOverflow.doc <= 0 && e.pageOverflow.body <= 0;
    });
    const v = byId('1440x900'); const o = v?.states.exportOverride; const exp = TRUTH.reviewOverride.items;
    const overrideOk = !!o && o.reviewVisible === true && o.toggleVisible === true && o.focusables === 0 && o.overflow <= 0 && o.bodyOverflow <= 0 && o.items.length === exp.length && o.items.join('\n') === exp.join('\n') && o.items.join('\n') !== TRUTH.reviewAccept.items.join('\n');
    return baseOk && overrideOk;
  })());

  // 通用不变量（T-28B 基线延续）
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

  // 7) 5 视口全局：0 横向溢出/裁切/重叠/字号越界/对比度违规/运行时错误/外链
  C('noOverflowClipOk', all((v) => scansOf(v).every((s) => s.overflow.doc <= 0 && s.overflow.body <= 0 && s.clip && s.clip.items.length === 0)));
  C('noOverlapOk', all((v) => {
    const w = v.states.initial?.welcome; const g = v.states.gate; const e = v.states.exportState;
    if (!w || !g || !e) return false;
    return Object.values(w.overlaps || {}).every((x) => x <= 1) && g.colsOverlap <= 1 && g.actionOverlap <= 1 && e.buttonOverlap <= 1;
  }));
  C('typographyOk', all((v) => scansOf(v).every((s) => s.typo && s.typo.offenders.length === 0)));
  C('contrast5Ok', all((v) => scansOf(v).every((s) => s.contrast && s.contrast.violationCount === 0 && s.contrast.minRatio >= 5.0)));
  C('zeroErrorsExternalOk', all((v) => v.errors && v.errors.console.length === 0 && v.errors.page.length === 0 && v.errors.log.length === 0 && v.errors.external.length === 0));

  // 观察项（不门控）
  const observations = [];
  const t640 = byId('320x640')?.states.exportState?.toggle;
  observations.push({
    id: 'O-T28-01', name: 'export-preview-toggle-320x640', status: 'recorded-non-gating', gating: false,
    measured: t640 ? { inViewport: t640.inViewport, inModal: t640.inModal, hitSelf: t640.hitSelf, topFromModal: t640.topFromModal } : null,
    note: '导出预览开关门控按 T-28A 口径为 4 视口（1440/1024/768/320×720）；320×640 仅记录不门控'
  });

  const matrixDetail = vps.map((v) => {
    const m = v.states.matrix;
    const closed = m && m.closed ? m.closed : null;
    let op = null;
    if (m && m.open) {
      op = { open: m.open.open, summary: m.open.summary, heads: m.open.heads, rowCount: m.open.rows.length, rows: m.open.rows.map((r) => ({ id: r.id, cells: r.cells })), wrap: m.open.wrap, sticky: m.open.sticky, panel: m.open.panel, focusables: m.open.focusables, anchors: m.open.anchors };
    }
    return { id: v.id, closed, open: op };
  });
  const details = {
    release: chromeRep.release || null,
    truth: TRUTH,
    vps: vps.map((v) => ({ id: v.id, error: v.error })),
    gate: vps.map((v) => ({ id: v.id, firstActionDistance: v.states.gate?.firstActionDistance ?? null, boardWidth: v.states.gate?.boardWidth ?? null, cardWidth: v.states.gate?.cardWidth ?? null, gap: v.states.gate?.gap ?? null, marginTop: v.states.gate?.marginTop ?? null, order: v.states.gate?.order || [], gridCols: v.states.gate?.gridCols || '', decisionGridColumn: v.states.gate?.decisionGridColumn ?? null, kickerDisplay: v.states.gate?.kickerDisplay ?? null, cols: (v.states.gate?.cols || []).map((c) => ({ col: c.col, left: c.left, top: c.top, width: c.width, scrollW: c.scrollW, clientW: c.clientW })), actions: (v.states.gate?.actions || []).slice(0, 3), formButtons: v.states.form?.buttons || null, colsOverlap: v.states.gate?.colsOverlap ?? null, actionOverlap: v.states.gate?.actionOverlap ?? null })),
    resizeSeq: (byId('1440x900')?.states.resizeSeq || []).map((s) => ({ w: s.w, h: s.h, order: s.order, boardWidth: s.boardWidth, gridCols: s.gridCols, decisionGridColumn: s.decisionGridColumn, kickerDisplay: s.kickerDisplay, cols: s.cols.map((c) => ({ col: c.col, left: c.left, top: c.top, width: c.width, scrollW: c.scrollW, clientW: c.clientW })), firstActionDistance: s.firstActionDistance, colsOverlap: s.colsOverlap, pageOverflow: s.pageOverflow })),
    matrix: matrixDetail,
    exportToggle: vps.map((v) => ({ id: v.id, toggle: v.states.exportState?.toggle || null, modalBody: v.states.exportState?.modalBody || null, aria: v.states.exportState?.aria || null, review: v.states.exportState?.review || null, activeId: v.states.exportState?.activeId || '', focusSeq: v.states.focusSeq || [], afterExpand: v.states.exportAfterExpand ? { expanded: v.states.exportAfterExpand.expanded, boxHidden: v.states.exportAfterExpand.boxHidden, boxVisible: v.states.exportAfterExpand.boxVisible, preLen: v.states.exportAfterExpand.preLen, hasRealMarkers: v.states.exportAfterExpand.hasRealMarkers, mdHasReview: v.states.exportAfterExpand.mdHasReview } : null, collapsedAgain: v.states.exportCollapsedAgain || null, exportClose: v.states.exportClose || null })),
    exportOverride: byId('1440x900')?.states.exportOverride || null,
    quickProfile: vps.map((v) => ({ id: v.id, atResult: v.states.quickAtResult || null, scrolled: v.states.quickScrolled || null, bottom: v.states.quickBottom || null, close: v.states.quickClose || null, esc: v.states.quickEsc || null })),
    highlights: vps.map((v) => ({ id: v.id, initial: v.states.initial ? { entries: v.states.initial.entries, buttonCount: v.states.initial.buttonCount, anchors: v.states.initial.anchors, externalResources: v.states.initial.externalResources, welcomeFocusables: v.states.initial.welcomeFocusables, example: v.states.initial.example, highlights: v.states.initial.highlights, welcome: v.states.initial.welcome } : null, route: v.states.route || null })),
    scans: vps.map((v) => ({ id: v.id, scans: Object.entries(v.scans || {}).map(([k, s]) => ({ state: k, overflow: s.overflow, clip: s.clip?.items?.length ?? -1, clipItems: s.clip?.items || [], typo: s.typo?.offenders?.length ?? -1, typoOffenders: s.typo?.offenders || [], contrast: { minRatio: s.contrast?.minRatio, minText: s.contrast?.minText, violationCount: s.contrast?.violationCount, violations: s.contrast?.violations } })) })),
    errors: vps.map((v) => ({ id: v.id, errors: v.errors || null })),
    observations
  };
  return { checks, details, observations };
}

function buildFindings(checks, details) {
  const F = []; const add = (id, severity, title, files, repro, expected, actual, fix, test) => F.push({ id, severity, title, files, repro, expected, actual, suggestedFix: fix, suggestedTest: test });
  const byId = (id) => (details.gate || []).find((x) => x.id === id);
  const esc = (s) => JSON.stringify(s);
  if (!checks.releaseConstantMatches) add('F-T28-00', 'P1', 'release 常量与产物字节/SHA-256 不一致', ['tests/redteam/t28a-highlight-selftest.mjs'], '读取 release/study-agent.html 与 EXPECT_RELEASE_BYTES/SHA 比较。', 'release 字节与 SHA-256 与门控 head 一致。', esc(details.release || {}), '同步真实新 release 常量后复验。', 'T28.release-constant');
  if (!checks.gateFirstAction320Ok) add('F-T28-01', 'P1', '320 首动作距离超过 1,180px 目标（上限 1,200px；T-28A 收紧口径）', ['src/ui/styles.css (gate-board / ≤420)', 'src/ui/app.js (闸门列顺序/前置信息)'], '320×720 与 320×640 进入人工闸门，测量首个 [data-gate-action="accept"] 相对 #gateCard 顶部距离。', '≤1,180px 目标（上限 1,200px）。', esc((details.gate || []).filter((x) => x.id.startsWith('320')).map((x) => ({ id: x.id, firstActionDistance: x.firstActionDistance }))), '压缩 320 闸门前置信息/间距使首动作 ≤1,180px（上限 1,200px），不弱化主张顺序与可读性。', 'T28.gate-first-action-320');
  if (!checks.gate1024ColsOk) add('F-T28-02', 'P1', '1024×768 未满足两栏+决定整行、每栏 ≥260px 或首动作/溢出/重叠回归', ['src/ui/styles.css (1024–1199 两栏/决定整行/kicker 隐藏)', 'src/ui/app.js (isGateMedium decision→claim→review)'], '1024×768 进入人工闸门，读取 #gateBoard > .gate-col 顺序/宽度/位置、首动作、重叠与扫描结果。', '1024–1199 两栏 + 决定区整行置顶（DOM decision→claim→review）、每栏 ≥260px、首动作 ≤308px、无裁切/溢出/重叠。', esc(byId('1024x768') || {}), '按 T-28A §15.12.2 在 1024–1199 采用两栏+决定整行并跨断点重渲染。', 'T28.gate-1024-cols');
  if (!checks.gate1440ColsUnchangedOk) add('F-T28-03', 'P1', '1440×900 三栏/间距/顺序/首动作回归', ['src/ui/styles.css (gate-board 桌面)', 'src/ui/app.js'], '1440×900 进入人工闸门，读取三栏宽度/顺序/gap/margin/首动作与重叠/溢出。', '1440 三栏不变：顺序 claim→review→decision、3 栏 362–365px、gap 12px、首动作 ≤280px、无裁切/溢出/重叠。', esc(byId('1440x900') || {}), '保持 1440 桌面三栏既有规格，修复 1024 时不得改变 1440。', 'T28.gate-1440-unchanged');
  if (!checks.resizeSequenceOk) add('F-T28-04', 'P1', '跨断点 resize 序列布局/DOM 顺序/溢出回归', ['src/ui/app.js (resize 监听 / isGateMedium)', 'src/ui/styles.css (1024–1199 媒体查询)'], '1440 闸门态依次 resize 1024→1100→1199→1200→1023→1024→1440，读取 DOM 顺序/列宽/kicker/溢出。', '1024–1199 两栏+决定整行 decision→claim→review；1200/1440 三栏 claim→review→decision；1023 单列；返回 1440 与初始一致；无溢出/重叠。', esc(details.resizeSeq || []), '修正 resize 跨断点重渲染与断点判定。', 'T28.resize-sequence');
  if (!checks.buttonSizesOk) add('F-T28-05', 'P1', '桌面动作/表单按钮偏离 32px（≥421）或 320 偏离 40px', ['src/ui/styles.css (≥421 .btn.sm min-height:32px / ≤420 40px)'], '各视口读取闸门动作按钮与表单按钮 rect 高度与 min-height。', '≥421（1440/1024/768）动作/表单按钮 32px；≤420（320×720/640）≥40px。', esc((details.gate || []).map((x) => ({ id: x.id, actions: x.actions, form: x.formButtons }))), '按 T-28A §15.12.5 统一 ≥421 .btn.sm 32px。', 'T28.button-sizes');
  if (!checks.exportPreviewToggleOk) add('F-T28-06', 'P1', '导出预览开关需滚到末尾才可见（4 设计视口）', ['src/ui/app.js (renderExportModalIfOpen)', 'src/ui/styles.css (preview-toggle-row / export modal)'], '可定稿后打开导出弹窗，在 modal-body scrollTop=0 时测量 #btnTogglePreview 是否在弹窗/视口内、hit-test 可点、aria-expanded/controls 与 Tab 顺序；点击展开/收起。', '1440/1024/768/320×720 无需滚动即可见可点；aria-expanded=false→true→false；aria-controls=exportPreviewBox；Tab 顺序在页脚下载按钮前到达开关；展开后预览可见且长度 >1000。', esc(details.exportToggle || []), '将预览开关前移到清单/研究档案预览标题附近（保留 aria 与展开收起行为）。', 'T28.export-preview-toggle');
  if (!checks.quickCloseSticky320Ok) add('F-T28-07', 'P1', '320 快速画像结果态关闭按钮滚出（未 sticky）或标题被遮挡', ['src/ui/styles.css (#newModal .modal-head sticky ≤420)', 'src/ui/app.js (renderNewModal 滚动偏移)'], '320×720 与 320×640 打开快速画像，粘贴真实 UCI CSV 生成结果后读取 #btnCloseNew 位置/命中；滚动到中部与底部复测；检查结果标题不被 sticky 头遮挡。', '结果态/中部/滚到底关闭按钮均在弹窗/视口内可见可点；标题不被 sticky 头遮挡；无页面溢出。', esc((details.quickProfile || []).filter((x) => x.id.startsWith('320'))), '为 320 快速画像弹窗头部/关闭按钮增加 sticky，并按头高调整结果滚动偏移。', 'T28.quick-close-sticky-320');
  if (!checks.quickFocusReturnOk) add('F-T28-08', 'P1', '快速画像关闭/Esc 后焦点未返回或背景隔离未恢复', ['src/ui/app.js (closeNewModal / syncModalBackgroundIsolation)'], '点击 #btnCloseNew 与按 Esc 关闭快速画像，读取 activeElement 与 #app inert/aria-hidden。', '两种关闭方式焦点均回 #btnQuickProfile，弹窗 hidden，背景隔离恢复。', esc((details.quickProfile || []).map((x) => ({ id: x.id, close: x.close, esc: x.esc }))), '修正关闭后的焦点返回与 inert/aria 恢复。', 'T28.quick-focus-return');
  if (!checks.highlightWelcomeExampleOk) add('F-T28-09', 'P1', '亮点 A 首屏微示例文案/可见性/首屏余量/可聚焦异常', ['src/ui/app.js (WELCOME_EXAMPLE / welcomeHTML)', 'src/ui/styles.css (.welcome-example)'], '初始空态读取 #welcomeExample 文案、显示状态、rect、stream 内位置、#welcomeCard 可聚焦元素与边界句余量。', '文案逐字一致；≥421 可见且在 stream 内；≤420 display:none；320×640/720 首屏与边界余量（57=57、≥7px）不回归；welcome 可聚焦仍 2 个且微示例不可聚焦。', esc((details.highlights || []).map((x) => ({ id: x.id, example: x.initial?.example, focusables: x.initial?.welcomeFocusables, boundary: x.initial?.welcome?.boundary, overlaps: x.initial?.welcome?.overlaps }))), '按 T-28A 亮点 A 修正文案/显隐/布局，保持 320 首屏预算。', 'T28.highlight-welcome-example');
  if (!checks.highlightEvidenceMatrixOk) add('F-T28-10', 'P1', '亮点 B 证据矩阵行列/引用/sticky/溢出/新增控件异常', ['src/ui/app.js (evidenceMatrixHTML / evidencePanelHTML)', 'src/ui/styles.css (.ev-matrix*)'], '闸门态打开工作台→证据与主张，读取 #evMatrix 默认折叠与展开后表头/行/单元格/滚动/首列 sticky/焦点控件，并与 Node 侧同一 runtime 真值 claims[].evidenceIds/numberRefs/findings 对比。', '默认折叠 <40px；summary 12 条主张×5 张证据卡；表头 主张/状态/ev-001…ev-005/复算值/审稿发现；12 行；引用/— 与真实 evidenceIds 完全一致；计数一致；首列 sticky；320/768/1440/1024 无溢出/裁切；无新增按钮/链接。', esc(details.matrix || []), '按 T-28A 亮点 B 修正矩阵数据绑定/样式。', 'T28.highlight-evidence-matrix');
  if (!checks.highlightExportReviewOk) add('F-T28-11', 'P1', '亮点 C 导出复核清单动态计数/位置/无新焦点/不改导出异常', ['src/ui/app.js (renderExportModalIfOpen / countsSummaryText)', 'src/ui/styles.css (.export-review)'], '可定稿后打开导出弹窗读取 #exportReview 位置/可见性/条目/焦点控件；1440 另跑含覆盖流程对比人工决定计数；展开预览确认 Markdown 未混入复核清单。', '复核清单位于预览盒之后、manifest 之前且可见；8 条动态计数与真实 runtime 全接受/含覆盖两种完全一致；无新增按钮/链接/焦点停靠；导出 Markdown 不含复核清单；无溢出。', esc({ accept: TRUTH.reviewAccept.items, override: TRUTH.reviewOverride.items, perVp: (details.exportToggle || []).map((x) => ({ id: x.id, review: x.review, mdHasReview: x.afterExpand?.mdHasReview })), overrideRun: details.exportOverride }), '按 T-28A 亮点 C 修正动态计数/位置/只读真值。', 'T28.highlight-export-review');
  if (!checks.highlightsNoNewControlsOk) add('F-T28-12', 'P1', '亮点改动新增了按钮/入口/路由（违反通用不变量）', ['src/ui/app.js (welcomeHTML / routeResult / 亮点渲染)', 'src/ui/template.html'], '初始空态与路由回执后统计 [data-entry]、#app button、[data-route-action]。', '入口仍为 2 个既有入口、路由动作仍为 3 个既有动作、按钮数不超过基线（初始 22 / 路由 23）。', esc((details.highlights || []).map((x) => ({ id: x.id, entries: x.initial?.entries, buttonCount: x.initial?.buttonCount, route: x.route }))), '亮点仅作展示/信息层，不新增按钮、入口或路由。', 'T28.highlights-no-new-controls');
  if (!checks.highlightsNoExternalOk) add('F-T28-13', 'P1', '亮点/页面引入外链资源或外部请求', ['src/ui/app.js', 'src/ui/template.html', 'src/ui/styles.css'], '各状态扫描 a[href]/img/script/link 外链与 CDP Network 外部请求。', '0 外链资源、0 外部请求、所有链接为页内锚点。', esc((details.errors || []).map((x) => ({ id: x.id, external: x.errors?.external, anchors: (details.highlights || []).find((h) => h.id === x.id)?.initial?.anchors }))), '移除外链资源/请求，保持离线单文件。', 'T28.highlights-no-external');
  if (!checks.highlights320FirstScreenNoNewScrollOk) add('F-T28-14', 'P1', '320×640/720 首屏新增滚动或边界句不再完整可见', ['src/ui/styles.css (≤420 welcome)', 'src/ui/app.js (welcomeHTML)'], '320×640 与 320×720 初始页读取 #stream scrollTop、标题/双入口/边界句 inStream、边界句内部 scrollHeight/clientHeight 与余量。', 'scrollTop=0、标题/双入口/边界句完整在 #stream 首屏、边界句 57=57 且余量 ≥7px、无横向溢出。', esc((details.highlights || []).filter((x) => x.id.startsWith('320')).map((x) => ({ id: x.id, welcome: x.initial?.welcome }))), '保持 320 首屏现有高度预算，亮点不得挤占首屏或新增滚动。', 'T28.highlights-320-first-screen');
  if (!checks.highlightsRealDataOnlyOk) add('F-T28-15', 'P1', '亮点展示数据非来自现有真实 bundle/无真实数据标记', ['src/ui/app.js (亮点数据来源)', 'src/ui/generated-data.js'], '展开导出预览读取真实数据标记（395/UCI/CC-BY-4.0）；若存在亮点容器则其数字须出现在导出预览文本中；B/C 已逐项对比 Node runtime 真值。', '无外链数据源；导出预览含真实数据标记；亮点容器数字 ⊆ 现有真实 bundle/预览数字。', esc((details.highlights || []).map((x) => ({ id: x.id, highlights: x.initial?.highlights }))), '亮点仅引用现有真实 bundle 数据，不写死/编造新数字或引用。', 'T28.highlights-real-data-only');
  if (!checks.noOverflowClipOk) add('F-T28-16', 'P1', '5 视口存在横向溢出或裁切', ['src/ui/styles.css', 'src/ui/app.js'], '各状态扫描 document/body 横向溢出与 clipScan。', '0 横向溢出、0 裁切。', esc((details.scans || []).map((x) => ({ id: x.id, bad: x.scans.filter((s) => s.overflow.doc > 0 || s.overflow.body > 0 || s.clip > 0) }))), '修复溢出/裁切样式。', 'T28.overflow-clip');
  if (!checks.noOverlapOk) add('F-T28-17', 'P1', '关键元素/按钮/弹窗重叠', ['src/ui/styles.css (welcome / gate / export modal)'], '扫描首屏元素（含微示例）、闸门列/动作按钮、导出弹窗按钮重叠面积。', '关键元素/按钮无重叠。', esc({ welcome: (details.highlights || []).map((x) => ({ id: x.id, overlaps: x.initial?.welcome?.overlaps })), gate: (details.gate || []).map((x) => ({ id: x.id, colsOverlap: x.colsOverlap, actionOverlap: x.actionOverlap })) }), '调整布局/间距。', 'T28.overlap');
  if (!checks.typographyOk) add('F-T28-18', 'P1', '可见文本字号越界（不在允许档位）', ['src/ui/styles.css'], '各状态扫描可见文本 font-size。', '字号在允许档位（7.5/11/12/13/14/16/18/27）内。', esc((details.scans || []).map((x) => ({ id: x.id, typo: x.scans.filter((s) => s.typo > 0).map((s) => ({ state: s.state, offenders: s.typoOffenders })) }))), '统一字号 tokens。', 'T28.typography');
  if (!checks.contrast5Ok) add('F-T28-19', 'P1', '关键状态文本对比度低于 5.0:1', ['src/ui/styles.css (颜色变量/状态文案)'], '各状态扫描可见文本对比度（阈值 5.0:1）。', '所有可见文本对比度 ≥5.0:1，0 违规。', esc((details.scans || []).map((x) => ({ id: x.id, low: x.scans.filter((s) => s.contrast && s.contrast.violationCount > 0).map((s) => ({ state: s.state, min: s.contrast.minRatio, text: s.contrast.minText, count: s.contrast.violationCount, v: s.contrast.violations })) }))), '提高低对比文本/背景色至 ≥5.0:1。', 'T28.contrast-5');
  if (!checks.zeroErrorsExternalOk) add('F-T28-20', 'P1', '运行期 console/page/log 错误或外部请求', ['src/ui/app.js'], '5 视口监听 CDP 错误与外部请求。', '0 运行时错误、0 外部请求。', esc(details.errors), '修复错误/外链。', 'T28.zero-errors');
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
