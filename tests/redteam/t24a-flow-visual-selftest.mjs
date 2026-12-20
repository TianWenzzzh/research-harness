// T-24A 关键流程体验与视觉再走查 · 红队自动化基线
// 真实 Chrome/CDP；视口 1440x900 / 1024x768 / 768x1024 / 320x720；输出 private/t24a/report.json。
// 口径：内部自动化走查（非真人测试；非真实读屏器人工走查）。P0/P1 失败退出码 1；P2 记为 findings 可退出 0（见 report.policy）。
// 仅只读 release/study-agent.html 与 public-samples/真实 UCI CSV；不改产品代码、不改现有测试脚本。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const args = { html: join(root, 'release/study-agent.html'), report: join(root, 'private/t24a/report.json') };
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--html') args.html = resolve(process.argv[++i]);
  else if (process.argv[i] === '--report') args.report = resolve(process.argv[++i]);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const EXPECT_RELEASE_BYTES = 699675;
const EXPECT_RELEASE_SHA = '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba';
const EXPECT_MD_BYTES = 48791;
const EXPECT_MD_SHA = '230aca6b53a9783fe80c47e167937185affdc214e07e84c4be649ccef1827254';
// T-25C：T-25 文案规格（旧文案零残留；导出统一为「人工覆盖，不算系统通过（标记为 overridden，不记为已处理）」）
const OLD_COPY_TOKENS = ['人工改写', '采纳修改', '人工覆盖（不算系统通过）', '人工覆盖不等同于系统通过', '覆盖不算系统通过', '不伪装成系统通过', '带理由忽略', '带理由覆盖', '已接受建议修改', '已人工覆盖'];
const NEW_EXPORT_NOTE = '人工覆盖，不算系统通过（标记为 overridden，不记为已处理）';
const QUICK_LONG_Q = '请分析本地 CSV 中学习时间、缺勤、家庭支持与数学成绩 G3 的关系（长问题标题测试）'.repeat(3);
// 旧文案扫描：统计提示「相关 ≠ 因果」保留，不计入旧文案「≠」；其余可见文本出现旧变体或「≠」均记命中。
function oldCopyScanFn(tokens) {
  const hiddenDetails = Array.from(document.querySelectorAll('details:not([open])')).map((d) => d.textContent || '').join(' ');
  const raw = ((document.body.innerText || '') + ' ' + hiddenDetails).replace(/\s+/g, ' ');
  const cleaned = raw.split('相关 ≠ 因果').join('相关 因果');
  const hits = [];
  for (const tok of tokens) if (cleaned.includes(tok)) hits.push(tok);
  if (cleaned.includes('≠')) hits.push('≠');
  return { hits, len: raw.length };
}
const VIEWPORTS = [{ id: '1440x900', w: 1440, h: 900 }, { id: '1024x768', w: 1024, h: 768 }, { id: '768x1024', w: 768, h: 1024 }, { id: '320x720', w: 320, h: 720 }];
const LONG_Q = '请分析这份关于高中生学习时间与数学成绩关系的本地 CSV 数据，重点关注学习时间、缺勤次数、家庭支持与最终成绩 G3 之间的观察性关联，并说明样本量、缺失值与分组差异；\nPlease also check English column names & symbols: <alpha> "beta" (n=395), r<=0.5, 95% CI — 不要编造引用或因果结论。' + '（补充说明：这是长问题输入测试，包含中文、换行、English、标点与符号，用于验证输入与路由回执不溢出。）'.repeat(2);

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
    const size = parseFloat(st.fontSize) || 13, weight = parseInt(st.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700); const th = large ? 3 : 4.5;
    if (r + 1e-6 < th) bad.push({ text: t.slice(0, 60), ratio: +r.toFixed(2), threshold: th, size });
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

async function auditMarkdown() {
  const { runBuiltInDemo } = await import(pathToFileURL(join(root, 'src/harness/demo.js')).href);
  const demo = runBuiltInDemo({ root, clock: () => '2026-12-18T00:00:00.000Z' });
  const md = demo.markdown; const lines = md.split('\n');
  const headings = []; lines.forEach((l, i) => { const m = l.match(/^(#{1,6}) (.*)$/); if (m) headings.push({ level: m[1].length, text: m[2].trim(), line: i + 1 }); });
  const skips = []; for (let i = 1; i < headings.length; i++) if (headings[i].level > headings[i - 1].level + 1) skips.push({ from: headings[i - 1], to: headings[i] });
  const h1 = headings.filter((h) => h.level === 1).length;
  const counts = {}; headings.forEach((h) => { const k = h.text.replace(/\s+/g, ' '); counts[k] = (counts[k] || 0) + 1; });
  const dups = Object.entries(counts).filter(([, n]) => n > 1).map(([text, n]) => ({ text, n }));
  const charts = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^### G3 /.test(lines[i])) continue;
    let end = lines.length; for (let j = i + 1; j < lines.length; j++) if (/^#{2,3} /.test(lines[j])) { end = j; break; }
    const body = lines.slice(i, end).join('\n');
    charts.push({ title: lines[i].replace(/^### /, ''), hasTable: /\n\|[^\n]*\|\n\|[\s:|-]+\|/.test(body), hasSvg: /<svg[^>]*role="img"/.test(body), hasDesc: /<desc>[^<]+<\/desc>/.test(body), hasSource: /来源：/.test(body) });
  }
  const badTokens = ['undefined', 'NaN', '[object Object]', 'TODO', '占位'].filter((t) => md.includes(t));
  const placeholders = md.match(/\{\{[^}]+\}\}|<placeholder>/gi) || [];
  const evidenceTable = /证据来源|evidenceSources|来源与哈希/.test(md);
  const mdBytes = Buffer.byteLength(md, 'utf8'); const mdSha = sha256(Buffer.from(md, 'utf8'));
  const mdOldHits = OLD_COPY_TOKENS.filter((t) => md.includes(t));
  if (md.includes('≠')) mdOldHits.push('≠');
  const exportCopySpec = md.includes(NEW_EXPORT_NOTE) && md.includes('overridden') && md.includes('手动改写文本') && !md.includes('人工改写文本') && mdOldHits.length === 0;
  // T-24C：主张详情派生文案真值（来自内置演示运行快照，不编造）
  const claimTruth = {};
  for (const cid of ['clm-006', 'clm-012']) {
    const c = demo.snapshot.claims.find((x) => x.id === cid);
    claimTruth[cid] = c ? { verification: c.verification, evidenceCount: (c.evidenceIds || []).length, numberRefCount: (c.numberRefs || []).length, artifactCount: (c.artifactIds || []).length, findingCount: demo.snapshot.findings.filter((f) => f.claimId === cid).length } : null;
  }
  return { checks: { exportMarkdownClean: badTokens.length === 0 && placeholders.length === 0 && mdBytes === EXPECT_MD_BYTES && mdSha === EXPECT_MD_SHA, exportMarkdownOutline: h1 === 1 && skips.length === 0 && dups.length === 0 && charts.length === 2 && charts.every((c) => c.hasTable && c.hasSvg && c.hasDesc && c.hasSource) && evidenceTable, exportCopySpec }, details: { bytes: mdBytes, sha256: mdSha, expectBytes: EXPECT_MD_BYTES, expectSha: EXPECT_MD_SHA, h1, skips, dups, charts, badTokens, placeholders, evidenceTable, mdOldHits, hasNewExportNote: md.includes(NEW_EXPORT_NOTE), hasManualHeader: md.includes('手动改写文本'), hasOldManualHeader: md.includes('人工改写文本') }, claims: claimTruth };
}

async function auditChrome() {
  const report = { browser: null, viewports: {}, downloads: null };
  const browserPath = findBrowser();
  const profileDir = mkdtempSync(join(tmpdir(), 't24a-profile-'));
  const dlDir = mkdtempSync(join(tmpdir(), 't24a-dl-'));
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
      const rect = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; })()`);
      return { overflow, clip, contrast, typo, rect };
    };
    await send('Page.enable'); await send('Runtime.enable'); await send('DOM.enable'); await send('Accessibility.enable'); await send('Network.enable'); await send('Log.enable');
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir, eventsEnabled: false }).catch(() => {});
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
      try {
        // ================= 1) 首屏空态 + 长问题输入/路由 =================
        await load();
        const welcome = await evaluate(`(() => {
          const ids = ['btnQuickProfile', 'btnLoadDemo']; const els = ids.map((id) => document.getElementById(id));
          const info = els.map((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return { id: el.id, text: el.textContent.trim().replace(/\\s+/g, ' '), label: el.getAttribute('aria-label') || '', visible: r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden', disabled: !!el.disabled, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }, style: { padding: s.padding, minHeight: s.minHeight, gap: s.gap, inlineHeight: el.style.height || '', clientH: el.clientHeight, scrollH: el.scrollHeight } }; });
          const entriesGap = getComputedStyle(document.getElementById('welcomeEntries')).gap;
          const overlap = (a, b) => a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0;
          const boundary = document.getElementById('welcomeBoundary'); const br = boundary?.getBoundingClientRect(); const bs = boundary ? getComputedStyle(boundary) : null;
          const streamEl = document.getElementById('stream'); const sr = streamEl?.getBoundingClientRect();
          const mechs = Array.from(document.querySelectorAll('.welcome-mech')).map((m) => m.getBoundingClientRect());
          const entriesRect = info.map((x) => x.rect);
          return { info, entriesGap, overlapEntries: overlap(entriesRect[0], entriesRect[1]), boundary: boundary ? { text: boundary.textContent.trim(), visible: br.width > 0 && br.height > 0, scrollW: boundary.scrollWidth, clientW: boundary.clientWidth, rect: { left: br.left, top: br.top, right: br.right, bottom: br.bottom }, overlapEntries: entriesRect.reduce((a, r) => a + overlap(br, r), 0), overlapMechs: mechs.reduce((a, r) => a + overlap(br, r), 0), insideViewport: br.left >= -1 && br.right <= innerWidth + 1, inViewportY: br.top >= -1 && br.bottom <= innerHeight + 1, inStream: !!sr && br.top >= sr.top - 0.5 && br.bottom <= sr.bottom + 0.5, streamRect: sr ? { top: sr.top, bottom: sr.bottom } : null, streamScrollTop: streamEl ? streamEl.scrollTop : null } : null, oldCopy: (${oldCopyScanFn.toString()})(${JSON.stringify(OLD_COPY_TOKENS)}), pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth } };
        })()`);
        const qa = await evaluate(`(() => { const ta = document.getElementById('questionInput'); if (!ta) return null; ta.focus(); ta.value = ${JSON.stringify(LONG_Q)}; ta.dispatchEvent(new Event('input', { bubbles: true })); const r = ta.getBoundingClientRect(); const s = getComputedStyle(ta); return { valueLen: ta.value.length, expectedLen: ${LONG_Q.length}, scrollW: ta.scrollWidth, clientW: ta.clientWidth, height: r.height, maxHeight: s.maxHeight, overflowY: s.overflowY, pageOverflowDoc: document.documentElement.scrollWidth - innerWidth, pageOverflowBody: document.body.scrollWidth - innerWidth, rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom } }; })()`);
        await click('#btnRun');
        await waitFor("Boolean(document.getElementById('routeResult'))", '长问题路由回执');
        await sleep(160);
        const route = await evaluate(`(() => { const el = document.getElementById('routeResult'); const r = el.getBoundingClientRect(); const s = getComputedStyle(el); const bubble = document.querySelector('#stream .msg.user, #stream .user-bubble'); const br = bubble ? bubble.getBoundingClientRect() : null; const text = el.textContent.trim().replace(/\\s+/g, ' '); return { visible: r.width > 0 && r.height > 0, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width }, scrollW: el.scrollWidth, clientW: el.clientWidth, textLen: text.length, textSample: text.slice(0, 140), hasInvalid: /undefined|NaN|\\[object Object\\]/.test(text), bubble: br ? { left: br.left, right: br.right, scrollW: bubble.scrollWidth, clientW: bubble.clientWidth } : null, pageOverflowDoc: document.documentElement.scrollWidth - innerWidth, pageOverflowBody: document.body.scrollWidth - innerWidth, streamOverflowX: document.getElementById('stream').scrollWidth - document.getElementById('stream').clientWidth }; })()`);
        res.states.initial = { welcome, longQuestion: qa, route, scan: await scanAll('#stream') };

        // ================= 2) 快速画像：错误/恢复/真实 CSV/宽表/滚动/Toast/清理 =================
        await load();
        await click('#btnQuickProfile');
        await waitFor("!document.getElementById('newModal').hidden", '快速画像弹窗');
        await sleep(120);
        const errorCases = [
          { name: 'empty', csv: '' },
          { name: 'whitespace', csv: '   \n' },
          { name: 'headerOnly', csv: 'a,b\n' },
          { name: 'mismatch', csv: 'a,b\n1,2,3\n' },
          { name: 'duplicate', csv: 'a,a\n1,2\n' }
        ];
        const errorResults = [];
        for (const ec of errorCases) {
          await evaluate(`(() => { const c = document.getElementById('newCsv'); c.focus(); c.value = ${JSON.stringify(ec.csv)}; c.dispatchEvent(new Event('input', { bubbles: true })); })()`);
          await click('#newSubmit'); await sleep(150);
          const info = await evaluate(`(() => { const e = document.querySelector('#newModal .form-error'); const c = document.getElementById('newCsv'); const errId = e?.id || ''; const errText = e?.textContent.trim() || ''; const cd = (c?.getAttribute('aria-describedby') || '').split(/\\s+/).filter(Boolean); const targetText = cd.map((i) => document.getElementById(i)?.textContent.trim() || '').filter(Boolean).join(' '); return { errorExists: !!e, role: e?.getAttribute('role') || '', errorId: errId, text: errText, csvInvalid: c?.getAttribute('aria-invalid'), csvDescribedby: c?.getAttribute('aria-describedby') || '', descTargetsError: !!errId && cd.includes(errId) && targetText.includes(errText), activeId: document.activeElement?.id || '', resultExists: !!document.getElementById('localResult') }; })()`);
          errorResults.push({ name: ec.name, ...info });
        }
        const longQuestion = QUICK_LONG_Q;
        await evaluate(`(() => { const c = document.getElementById('newCsv'); c.focus(); c.value = ${JSON.stringify(csv)}; c.dispatchEvent(new Event('input', { bubbles: true })); const q = document.getElementById('newQuestion'); q.value = ${JSON.stringify(longQuestion)}; q.dispatchEvent(new Event('input', { bubbles: true })); })()`);
        await click('#newSubmit');
        await waitFor("Boolean(document.querySelector('#localResult .quick-profile-extras'))", '快速画像真实 CSV 结果');
        await sleep(180);
        const quick = await evaluate(`(() => {
          const modal = document.querySelector('#newModal .modal'); const mr = modal.getBoundingClientRect();
          const title = document.getElementById('newTitle'); const tr = title.getBoundingClientRect();
          const rt = document.getElementById('localResultTitle'); const rr = rt.getBoundingClientRect();
          const tables = Array.from(document.querySelectorAll('#newModal table')).map((t) => ({ cls: t.className || '', caption: t.querySelector('caption')?.textContent.trim() || '', ariaLabel: t.getAttribute('aria-label') || '', ths: Array.from(t.querySelectorAll('th')).map((th) => th.getAttribute('scope') || ''), rows: t.querySelectorAll('tbody tr').length }));
          const wraps = Array.from(document.querySelectorAll('#newModal .stat-table-wrap')).map((w) => { const r = w.getBoundingClientRect(); return { aria: w.getAttribute('aria-label') || '', role: w.getAttribute('role') || '', tabindex: w.getAttribute('tabindex'), overflowX: getComputedStyle(w).overflowX, scrollW: w.scrollWidth, clientW: w.clientWidth, fits: r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 }; });
          const svgs = Array.from(document.querySelectorAll('#newModal svg[role="img"]')).map((s) => ({ label: s.getAttribute('aria-label') || '', desc: s.querySelector('desc')?.textContent || '' }));
          const buttons = Array.from(document.querySelectorAll('#newModal .modal-foot .btn, #newModal [data-profile-download], #newModal .modal-close')).map((b) => { const r = b.getBoundingClientRect(); return { id: b.id || '', text: b.textContent.trim().replace(/\\s+/g, ' ').slice(0, 30), visible: r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0 }; });
          const fullQ = document.querySelector('#localResult .lr-question-full');
          const order = (() => { const dl = document.querySelector('#localResult [data-profile-download]'); const charts = document.querySelector('#localResult .quick-profile-charts'); const extrasT = document.querySelector('#localResult .quick-data-tables'); const cols = document.querySelector('#localResult .stat-table-wrap[aria-label^="字段概览表"]'); const stats = document.querySelector('#localResult .stat-table-wrap[aria-label^="描述统计表"]'); const follows = (a, b) => !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)); return { dlBeforeCharts: follows(dl, charts), dlBeforeExtrasTables: follows(dl, extrasT), dlBeforeColumns: follows(dl, cols), dlBeforeStats: follows(dl, stats), dlTop: dl ? Math.round(dl.getBoundingClientRect().top) : null, chartsTop: charts ? Math.round(charts.getBoundingClientRect().top) : null, colsTop: cols ? Math.round(cols.getBoundingClientRect().top) : null, statsTop: stats ? Math.round(stats.getBoundingClientRect().top) : null }; })();
          return { modal: { top: mr.top, bottom: mr.bottom, height: mr.height, scrollH: modal.scrollHeight, clientH: modal.clientHeight, overflowY: getComputedStyle(modal).overflowY, fits: mr.top >= -1 && mr.bottom <= innerHeight + 1 && mr.left >= -1 && mr.right <= innerWidth + 1 }, title: { text: title.textContent.trim(), scrollW: title.scrollWidth, clientW: title.clientWidth, rectW: tr.width }, resultTitle: { text: rt.textContent.trim().slice(0, 80), len: rt.textContent.trim().length, scrollW: rt.scrollWidth, clientW: rt.clientWidth, rectW: rr.width, fits: rr.left >= -1 && rr.right <= innerWidth + 1, titleAttr: rt.getAttribute('title') || '', fullQ: fullQ ? { tag: fullQ.tagName, open: fullQ.open, summary: fullQ.querySelector('summary')?.textContent.trim() || '', text: (fullQ.querySelector('.tech-details-body')?.textContent || '').trim() } : null }, tables, wraps, svgs, buttons, order, oldCopy: (${oldCopyScanFn.toString()})(${JSON.stringify(OLD_COPY_TOKENS)}), pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }, extrasTables: document.querySelectorAll('#localResult .quick-profile-extras table').length };
        })()`);
        // toast 避让：点击导出画像报告触发 toast
        await click('#newModal [data-profile-download]'); await sleep(220);
        const quickToast = await evaluate(`(() => { const t = document.getElementById('toast'); const r = t.getBoundingClientRect(); const s = getComputedStyle(t); const overlap = (a, b) => a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0; const btns = Array.from(document.querySelectorAll('#newModal .modal-foot .btn, #newModal [data-profile-download], #newModal .modal-close')).map((b) => b.getBoundingClientRect()); const m = document.querySelector('#newModal .modal').getBoundingClientRect(); return { shown: t.classList.contains('show'), text: t.textContent.trim(), rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right }, visible: r.width > 0 && r.height > 0 && Number(s.opacity) > 0 && s.display !== 'none', overlapButtons: btns.reduce((a, b) => a + overlap(r, b), 0), overlapModal: overlap(r, m), insideViewport: r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1 }; })()`);
        const quickScan = await scanAll('#newModal .modal');
        // 320 弹窗滚动按钮：滚动到底/聚焦底部按钮后仍在视口内
        let quick320 = null;
        if (vp.w === 320) {
          quick320 = await evaluate(`(() => { const modal = document.querySelector('#newModal .modal'); const body = modal; const foot = modal.querySelector('.modal-foot .btn'); if (foot) foot.focus(); if (foot) foot.scrollIntoView({ block: 'center' }); const fr = foot ? foot.getBoundingClientRect() : null; const m = modal.getBoundingClientRect(); return { modalTop: m.top, modalBottom: m.bottom, modalHeight: m.height, viewportH: innerHeight, scrollH: modal.scrollHeight, clientH: modal.clientHeight, footerBtn: foot ? { text: foot.textContent.trim().slice(0, 20), top: fr.top, bottom: fr.bottom, inViewport: fr.top >= 0 && fr.bottom <= innerHeight + 1 } : null }; })()`);
        }
        // 关闭/重开/清理
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('newModal').hidden", '关闭快速画像'); await sleep(120);
        const quickClose = await evaluate("(() => { const a = document.activeElement; const app = document.getElementById('app'); return { activeId: a?.id || '', appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden') }; })()");
        await click('#btnQuickProfile'); await waitFor("!document.getElementById('newModal').hidden", '重开快速画像'); await sleep(120);
        const quickReopen = await evaluate("(() => ({ hasResult: !!document.getElementById('localResult'), csvValue: document.getElementById('newCsv')?.value || '', hasError: !!document.querySelector('#newModal .form-error'), csvInvalid: document.getElementById('newCsv')?.getAttribute('aria-invalid') }))()");
        await click('#newCancel'); await waitFor("document.getElementById('newModal').hidden", '取消快速画像'); await sleep(100);
        const quickCancel = await activeInfo();
        // 宽表 + 中文/长/特殊字符列名
        await click('#btnQuickProfile'); await waitFor("!document.getElementById('newModal').hidden", '宽表快速画像'); await sleep(100);
        await evaluate(`(() => { const c = document.getElementById('newCsv'); c.focus(); c.value = ${JSON.stringify(wideCsv)}; c.dispatchEvent(new Event('input', { bubbles: true })); const q = document.getElementById('newQuestion'); q.value = '宽表与长列名测试'; })()`);
        await click('#newSubmit'); await waitFor("Boolean(document.querySelector('#localResult .quick-profile-extras'))", '宽表结果'); await sleep(180);
        const wide = await evaluate(`(() => { const modal = document.querySelector('#newModal .modal'); const mr = modal.getBoundingClientRect(); const wraps = Array.from(document.querySelectorAll('#newModal .stat-table-wrap')).map((w) => { const r = w.getBoundingClientRect(); return { aria: w.getAttribute('aria-label') || '', overflowX: getComputedStyle(w).overflowX, scrollW: w.scrollWidth, clientW: w.clientWidth, fits: r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 }; }); const text = document.getElementById('localResult')?.textContent || ''; const tableText = Array.from(document.querySelectorAll('#newModal table')).map((t) => t.textContent).join(' '); const btn = document.querySelector('#newModal [data-profile-download]'); const br = btn?.getBoundingClientRect(); const follows = (a, b) => !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)); const order = { dlBeforeCharts: follows(btn, document.querySelector('#localResult .quick-profile-charts')), dlBeforeExtrasTables: follows(btn, document.querySelector('#localResult .quick-data-tables')), dlBeforeColumns: follows(btn, document.querySelector('#localResult .stat-table-wrap[aria-label^="字段概览表"]')), dlBeforeStats: follows(btn, document.querySelector('#localResult .stat-table-wrap[aria-label^="描述统计表"]')) }; return { modalFits: mr.left >= -1 && mr.right <= innerWidth + 1 && mr.top >= -1 && mr.bottom <= innerHeight + 1, pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }, wraps, tables: document.querySelectorAll('#newModal table').length, hasLongCol: tableText.includes('超长中文列名用于验证宽表横向滚动'), hasSpecialCol: tableText.includes('符号<列>&"引号"'), downloadReachable: !!br && br.width > 0 && br.height > 0, order, resultLen: text.length }; })()`);
        const wideScan = await scanAll('#newModal .modal');
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('newModal').hidden", '关闭宽表'); await sleep(100);
        res.states.quick = { errorResults, quick, quickToast, quickScan, quick320, quickClose, quickReopen, quickCancel, wide, wideScan };

        // ================= 3) 三栏闸门 =================
        await load();
        await click('#btnLoadDemo');
        await waitFor("document.getElementById('statusChip').textContent.includes('等你拍板')", '人工闸门');
        await sleep(260);
        const gate = await evaluate(`(() => {
          const board = document.getElementById('gateBoard'); const cols = Array.from(document.querySelectorAll('#gateBoard > .gate-col')).map((c) => { const r = c.getBoundingClientRect(); return { col: c.getAttribute('data-gate-col') || '', left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; });
          const bs = board ? getComputedStyle(board) : null; const br = board?.getBoundingClientRect();
          const colsCount = cols.length; const distinctLefts = new Set(cols.map((c) => c.left)).size; const sameRow = cols.every((c) => Math.abs(c.top - cols[0].top) <= 2);
          const overlaps = []; for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) { const a = cols[i], b = cols[j]; const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)); const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); if (ox > 1 && oy > 1) overlaps.push([a.col, b.col, Math.round(ox * oy)]); }
          const claims = Array.from(document.querySelectorAll('#gateCard .gd-claim')).map((el) => { const r = el.getBoundingClientRect(); return { len: el.textContent.trim().length, scrollW: el.scrollWidth, clientW: el.clientWidth, rectW: Math.round(r.width), fits: r.left >= -1 && r.right <= innerWidth + 1 }; });
          const longClaim = claims.sort((a, b) => b.len - a.len)[0] || null;
          const actions = Array.from(document.querySelectorAll('#gateCard [data-gate-action]')); const firstAccept = document.querySelector('#gateCard [data-gate-action="accept"]'); const card = document.getElementById('gateCard'); const far = firstAccept ? Math.round(firstAccept.getBoundingClientRect().top - card.getBoundingClientRect().top) : null;
          const actionTexts = [...new Set(actions.map((b) => b.textContent.trim()))]; const legend = Array.from(document.querySelectorAll('#gateCard .gd-legend-item h3')).map((h) => h.textContent.trim());
          const callout = document.querySelector('#gateCard .override-callout')?.textContent.trim().replace(/\\s+/g, ' ') || ''; const ignoreBtn = document.querySelector('#gateCard [data-gate-action="ignore"]'); const ignoreLabel = ignoreBtn?.getAttribute('aria-label') || ''; const ignoreText = ignoreBtn?.textContent.trim() || '';
          const actionButtons = actions.map((b) => { const r = b.getBoundingClientRect(); const s = getComputedStyle(b); return { action: b.getAttribute('data-gate-action'), text: b.textContent.trim(), height: r.height, minHeight: s.minHeight }; });
          const rr = document.getElementById('routeReceipt');
          const receipt = rr ? { exists: true, tag: rr.querySelector('.route-tag')?.textContent.trim() || '', title: rr.querySelector('.route-title')?.textContent.trim() || '', aria: rr.getAttribute('aria-label') || '', text: rr.innerText.replace(/\\s+/g, ' ').trim(), hasOldTag: rr.innerText.includes('已路由') } : null;
          const decOrder = Array.from(document.querySelectorAll('#gateCard .gate-decision-item')).map((d) => { const head = d.querySelector('.gd-head'); const claim = d.querySelector('.gd-claim'); const body = d.querySelector('.f-actions, .gd-note, .gd-record, .f-form'); const follows = (a, b) => !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)); return { for: d.getAttribute('data-decision-for'), hasHead: !!head, hasClaim: !!claim, claimAfterHead: follows(head, claim), claimBeforeBody: !!body && follows(claim, body), bodyCls: body ? (typeof body.className === 'string' ? body.className : '') : '' }; });
          return { cols, colsCount, distinctLefts, sameRow, overlaps, boardTemplate: bs?.gridTemplateColumns || '', boardWidth: br ? Math.round(br.width) : null, findings: document.querySelectorAll('#gateCard .finding').length, longClaim, firstActionDistance: far, actionTexts, actionButtons, legend, callout, ignoreLabel, ignoreText, receipt, decOrder, oldCopy: (${oldCopyScanFn.toString()})(${JSON.stringify(OLD_COPY_TOKENS)}), pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth } };
        })()`);
        // T-25C：320 点「去处理」后首条 finding 头部+标题完整可见（≤420 规格）
        let jump320 = null;
        if (vp.w <= 420) {
          await click('#alertSlot [data-goto-gate]'); await sleep(160);
          jump320 = await evaluate(`(() => { const sr = document.getElementById('stream').getBoundingClientRect(); const fid = document.querySelector('#gateCard .finding .finding-body')?.closest('.finding')?.getAttribute('data-finding'); const f = document.querySelector('#gateCard .finding[data-finding="' + fid + '"]'); const head = f?.querySelector('.finding-head'); const title = f?.querySelector('.f-title'); const hr = head?.getBoundingClientRect(); const tr = title?.getBoundingClientRect(); return { fid, expanded: !!f?.querySelector('.finding-body'), headVisible: !!hr && hr.top >= sr.top - 1 && hr.bottom <= sr.bottom + 1, titleVisible: !!tr && tr.top >= sr.top - 1 && tr.bottom <= sr.bottom + 1, head: hr ? { top: hr.top, bottom: hr.bottom, rel: hr.top - sr.top } : null, title: tr ? { top: tr.top, bottom: tr.bottom, text: title.textContent.trim(), scrollW: title.scrollWidth, clientW: title.clientWidth } : null, stream: { top: sr.top, bottom: sr.bottom }, overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
        }
        // 展开/收起第二个 finding；T-24B：折叠 head 不输出悬空 aria-controls，展开时指向真实可见 body
        const heads = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding-head')).map((b) => { const f = b.closest('.finding'); const body = f?.querySelector('.finding-body'); const ctrl = b.getAttribute('aria-controls'); return { id: b.getAttribute('data-toggle-finding'), expanded: b.getAttribute('aria-expanded'), controls: ctrl, controlsExists: !!document.getElementById(ctrl), bodyExists: !!body, bodyVisible: !!(body && body.getClientRects().length) }; })");
        const second = heads[1]?.id; if (second) { await click(`#gateCard .finding-head[data-toggle-finding="${second}"]`); await sleep(140); }
        const expand = await evaluate(`(() => { const b = document.querySelector('#gateCard .finding-head[data-toggle-finding="${second || ''}"]'); const ctrl = b ? b.getAttribute('aria-controls') : null; const x = ctrl ? document.getElementById(ctrl) : null; return { heads: Array.from(document.querySelectorAll('#gateCard .finding-head')).map((h) => { const c = h.getAttribute('aria-controls'); const target = c ? document.getElementById(c) : null; return { id: h.getAttribute('data-toggle-finding'), expanded: h.getAttribute('aria-expanded'), controls: c, controlsExists: !!target, bodyVisible: !!(target && target.getClientRects().length) }; }), secondExpanded: b?.getAttribute('aria-expanded') || '', bodyVisible: !!(x && x.getClientRects().length), pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth } }; })()`);
        // 闸门表单：空/纯空格/超长 220 字理由
        const ignoreFinding = await evaluate("(() => { const b = document.querySelector('#gateCard [data-gate-action=\"ignore\"]'); if (!b) return null; const f = b.getAttribute('data-finding'); b.click(); return f; })()");
        await sleep(160);
        const formStart = await evaluate("(() => { const ta = document.getElementById('gateText'); const btn = document.getElementById('gateConfirm'); const buttons = Array.from(document.querySelectorAll('#gateForm .btn')).map((b) => { const r = b.getBoundingClientRect(); const s = getComputedStyle(b); return { text: b.textContent.trim(), height: r.height, minHeight: s.minHeight }; }); return { exists: !!document.getElementById('gateForm'), disabled: !!btn?.disabled, hint: document.getElementById('gateHint')?.textContent.trim() || '', describedby: ta?.getAttribute('aria-describedby') || '', label: document.querySelector('label[for=\"gateText\"]')?.textContent.trim() || '', confirmText: btn?.textContent.trim() || '', buttons }; })()");
        await evaluate("(() => { const ta = document.getElementById('gateText'); ta.focus(); ta.value = '   '; ta.dispatchEvent(new Event('input', { bubbles: true })); })()"); await sleep(60);
        const formWs = await evaluate("(() => ({ disabled: !!document.getElementById('gateConfirm')?.disabled, hint: document.getElementById('gateHint')?.textContent.trim() || '' }))()");
        const longReason = '保留原文作为课程示例说明，并在局限中披露。'.repeat(12);
        await evaluate(`(() => { const ta = document.getElementById('gateText'); ta.focus(); ta.value = ${JSON.stringify(longReason)}; ta.dispatchEvent(new Event('input', { bubbles: true })); })()`); await sleep(60);
        const formLong = await evaluate("(() => { const ta = document.getElementById('gateText'); const btn = document.getElementById('gateConfirm'); return { disabled: !!btn?.disabled, valueLen: ta?.value.length || 0, scrollW: ta?.scrollWidth || 0, clientW: ta?.clientWidth || 0, hint: document.getElementById('gateHint')?.textContent.trim() || '' }; })()");
        const formScan = await scanAll('#gateCard');
        // T-25C：提交写理由覆盖（第一个 blocker）→ 校验 override 状态/文案；再对第二个 blocker 手动改写 → 校验状态/文案
        const overrideReason = '红队复验：仅作课程示例保留原文，并在局限中说明。';
        await evaluate(`(() => { const ta = document.getElementById('gateText'); ta.focus(); ta.value = ${JSON.stringify(overrideReason)}; ta.dispatchEvent(new Event('input', { bubbles: true })); })()`); await sleep(80);
        await click('#gateConfirm');
        await waitFor("Boolean(document.querySelector('#gateCard .gate-decision-item[data-decision-status=\"overridden\"]'))", '写理由覆盖生效'); await sleep(160);
        const overrideState = await evaluate(`(() => {
          const d = document.querySelector('#gateCard .gate-decision-item[data-decision-status="overridden"]');
          const fid = d?.getAttribute('data-decision-for'); const f = fid ? document.querySelector('#gateCard .finding[data-finding="' + fid + '"]') : null;
          const t = document.getElementById('toast');
          return { fid, decisionText: d?.innerText.replace(/\\s+/g, ' ').trim() || '', findingStatus: f?.getAttribute('data-status') || '', headStatus: f?.querySelector('.f-status')?.textContent.trim() || '', findingResult: f?.querySelector('.f-result')?.textContent.trim() || '', toast: t?.classList.contains('show') ? t.textContent.trim() : '', oldCopy: (${oldCopyScanFn.toString()})(${JSON.stringify(OLD_COPY_TOKENS)}), overflow: document.documentElement.scrollWidth - innerWidth };
        })()`);
        const rewriteId = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding[data-severity=\"blocker\"][data-status=\"open\"]')).map((f) => f.getAttribute('data-finding'))[0] || null");
        let rewriteState = null;
        if (rewriteId) {
          const hasBody = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${rewriteId}"] .finding-body'))`);
          if (!hasBody) { await click(`#gateCard .finding-head[data-toggle-finding="${rewriteId}"]`); await sleep(80); }
          await click(`#gateCard [data-gate-action="rewrite"][data-finding="${rewriteId}"]`);
          await waitFor("Boolean(document.getElementById('gateText'))", '改写字单'); await sleep(80);
          await evaluate("(() => { const ta = document.getElementById('gateText'); ta.focus(); ta.value = '红队复验：学习时间与数学成绩仅为观察性关联，不能推断因果。'; ta.dispatchEvent(new Event('input', { bubbles: true })); })()"); await sleep(80);
          await click('#gateConfirm');
          await waitFor(`document.querySelector('.finding[data-finding="${rewriteId}"]')?.getAttribute('data-status') === 'resolved'`, '手动改写生效'); await sleep(160);
          rewriteState = await evaluate(`(() => {
            const fid = ${JSON.stringify(rewriteId)}; const f = document.querySelector('#gateCard .finding[data-finding="' + fid + '"]'); const d = document.querySelector('#gateCard .gate-decision-item[data-decision-for="' + fid + '"]'); const t = document.getElementById('toast');
            return { fid, decisionText: d?.innerText.replace(/\\s+/g, ' ').trim() || '', findingStatus: f?.getAttribute('data-status') || '', headStatus: f?.querySelector('.f-status')?.textContent.trim() || '', findingResult: f?.querySelector('.f-result')?.textContent.trim() || '', toast: t?.classList.contains('show') ? t.textContent.trim() : '', oldCopy: (${oldCopyScanFn.toString()})(${JSON.stringify(OLD_COPY_TOKENS)}), overflow: document.documentElement.scrollWidth - innerWidth };
          })()`);
        }
        res.states.gate = { gate, jump320, heads, expand, form: { finding: ignoreFinding, start: formStart, whitespace: formWs, long: formLong }, overrideState, rewriteState, scan: formScan, gateScan: await scanAll('#gateCard') };

        // 接受全部 blocker → 可定稿 → 导出弹窗
        for (let g = 0; g < 6; g++) {
          const open = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding[data-severity=\"blocker\"][data-status=\"open\"]')).map((f) => f.getAttribute('data-finding'))");
          if (!open.length) break;
          const id = open[0]; const hasBody = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${id}"] .finding-body'))`);
          if (!hasBody) { await click(`#gateCard .finding-head[data-toggle-finding="${id}"]`); await sleep(70); }
          await click(`#gateCard [data-gate-action="accept"][data-finding="${id}"]`);
          await waitFor(`document.querySelector('.finding[data-finding="${id}"]')?.getAttribute('data-status') === 'resolved'`, '接受 ' + id); await sleep(110);
        }
        await waitFor("document.getElementById('statusChip').textContent.includes('可定稿')", '可定稿'); await sleep(160);
        // T-25C：ready 态定稿摘要/提示统一写法（接受修改 / 手动改写 / 写理由覆盖）+ 旧文案零残留
        const readyState = await evaluate(`(() => { const fc = document.getElementById('finalizeCard'); const alert = document.getElementById('alertSlot'); return { finalizeText: fc ? fc.innerText.replace(/\\s+/g, ' ').trim() : '', alertText: alert ? alert.innerText.replace(/\\s+/g, ' ').trim() : '', oldCopy: (${oldCopyScanFn.toString()})(${JSON.stringify(OLD_COPY_TOKENS)}), status: document.getElementById('statusChip').textContent.trim() }; })()`);
        // T-24B F-T24-08：ready 态导出动作双标签（可见文本与 aria-label 上下文一致）
        const expLabelsReady = await evaluate(`(() => { const read = (sel) => { const b = document.querySelector(sel); if (!b) return null; const r = b.getBoundingClientRect(); return { text: b.textContent.trim().replace(/\\s+/g, ' '), aria: b.getAttribute('aria-label') || '', visible: r.width > 0 && r.height > 0 }; }; return { alert: read('#alertSlot [data-export]'), finalize: read('#finalizeCard [data-export]'), status: document.getElementById('statusChip').textContent.trim() }; })()`);
        await click('#btnRun'); await waitFor("!document.getElementById('exportModal').hidden", '导出弹窗'); await sleep(220);
        const exp = await evaluate(`(() => {
          const modal = document.querySelector('#exportModal .modal'); const mr = modal.getBoundingClientRect();
          const tables = Array.from(document.querySelectorAll('#exportModal table')).map((t) => { const r = t.getBoundingClientRect(); const w = t.closest('.dossier-table-wrap'); return { cls: t.className || '', ariaLabel: t.getAttribute('aria-label') || '', caption: t.querySelector('caption')?.textContent.trim() || '', rows: t.querySelectorAll('tbody tr').length, ths: Array.from(t.querySelectorAll('th')).map((th) => th.getAttribute('scope') || ''), wrapOverflowX: w ? getComputedStyle(w).overflowX : '', wrapScrollable: w ? w.scrollWidth > w.clientWidth + 1 : false, fits: r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 }; });
          const svgs = Array.from(document.querySelectorAll('#exportModal svg[role="img"]')).map((s) => ({ label: s.getAttribute('aria-label') || '', descLen: (s.querySelector('desc')?.textContent || '').length }));
          const buttons = Array.from(document.querySelectorAll('#exportModal .modal-foot .btn, #exportModal .modal-close')).map((b) => { const r = b.getBoundingClientRect(); return { text: b.textContent.trim().replace(/\\s+/g, ' ').slice(0, 24), id: b.id || '', visible: r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0 }; });
          // T-28A：预览开关上移后 #exportPreview 在 DOM 中早于 .dossier-preview；此处仍按原语义校验档案预览内容
          const preview = document.querySelector('#exportModal .dossier-preview'); const pr = preview?.getBoundingClientRect();
          return { modal: { top: mr.top, bottom: mr.bottom, height: mr.height, scrollH: modal.scrollHeight, clientH: modal.clientHeight, fits: mr.left >= -1 && mr.right <= innerWidth + 1 && mr.top >= -1 && mr.bottom <= innerHeight + 1 }, tables, svgs, buttons, previewText: preview?.innerText.replace(/\\s+/g, ' ').trim() || '', previewTextLen: preview?.textContent.length || 0, hasUndefined: /undefined|NaN|\\[object Object\\]/.test(document.getElementById('exportModal')?.textContent || ''), oldCopy: (${oldCopyScanFn.toString()})(${JSON.stringify(OLD_COPY_TOKENS)}), pageOverflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }, manifestNames: Array.from(document.querySelectorAll('#exportModal .manifest .m-name')).map((x) => x.textContent.trim()) };
        })()`);
        // 导出弹窗 toast 避让 + 320 底部按钮可达
        await click('#exportModal [data-download="research-dossier.md"]'); await sleep(240);
        const expToast = await evaluate(`(() => { const t = document.getElementById('toast'); const r = t.getBoundingClientRect(); const s = getComputedStyle(t); const overlap = (a, b) => a && b ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) : 0; const btns = Array.from(document.querySelectorAll('#exportModal .modal-foot .btn, #exportModal .modal-close')).map((b) => b.getBoundingClientRect()); const m = document.querySelector('#exportModal .modal').getBoundingClientRect(); return { shown: t.classList.contains('show'), text: t.textContent.trim(), visible: r.width > 0 && r.height > 0 && Number(s.opacity) > 0 && s.display !== 'none', overlapButtons: btns.reduce((a, b) => a + overlap(r, b), 0), overlapModal: overlap(r, m), insideViewport: r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1 }; })()`);
        let exp320 = null;
        if (vp.w === 320) {
          exp320 = await evaluate(`(() => { const modal = document.querySelector('#exportModal .modal'); const btns = Array.from(modal.querySelectorAll('.modal-foot .btn')); const last = btns[btns.length - 1]; if (last) { last.focus(); last.scrollIntoView({ block: 'center' }); } const lr = last?.getBoundingClientRect(); const close = modal.querySelector('.modal-close'); if (close) close.scrollIntoView({ block: 'center' }); const cr = close?.getBoundingClientRect(); return { modalTop: modal.getBoundingClientRect().top, modalBottom: modal.getBoundingClientRect().bottom, viewportH: innerHeight, bodyScrollable: modal.scrollHeight > modal.clientHeight, lastBtn: last ? { text: last.textContent.trim().slice(0, 20), top: lr.top, bottom: lr.bottom, inViewport: lr.top >= 0 && lr.bottom <= innerHeight + 1 } : null, closeBtn: close ? { top: cr.top, bottom: cr.bottom, inViewport: cr.top >= 0 && cr.bottom <= innerHeight + 1 } : null }; })()`);
        }
        const expScan = await scanAll('#exportModal .modal');
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('exportModal').hidden", '关闭导出弹窗'); await sleep(120);
        const expClose = await evaluate("(() => { const a = document.activeElement; const app = document.getElementById('app'); return { activeId: a?.id || '', activeText: (a?.textContent || '').trim().slice(0, 20), appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden') }; })()");
        // T-24B F-T24-08：done 态导出动作双标签统一为「查看导出清单：…」
        const expLabelsDone = await evaluate(`(() => { const read = (sel) => { const b = document.querySelector(sel); if (!b) return null; const r = b.getBoundingClientRect(); return { text: b.textContent.trim().replace(/\\s+/g, ' '), aria: b.getAttribute('aria-label') || '', visible: r.width > 0 && r.height > 0 }; }; return { alert: read('#alertSlot [data-export]'), finalize: read('#finalizeCard [data-export]'), status: document.getElementById('statusChip').textContent.trim() }; })()`);
        res.states.export = { exp, expToast, exp320, expScan, expClose, labelsReady: expLabelsReady, labelsDone: expLabelsDone, readyState };

        // ================= 4) 工作台（可定稿/已完成内容 + 四标签） =================
        const wbOpen = async () => { await click('#btnWbToggle'); await waitFor("(() => { const w = document.getElementById('workbench'); if (getComputedStyle(w).display === 'none' || w.getAttribute('inert') !== null) return false; const r = w.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1; })()", '打开工作台'); await sleep(160); };
        await wbOpen();
        // T-24B F-T24-01：工作台四标签宽度/完整可见（1440/1024=323、768=345、320=269）
        const wbTabsMetrics = await evaluate(`(() => { const tabs = document.getElementById('wbTabs'); const tr = tabs.getBoundingClientRect(); const cs = getComputedStyle(tabs); const tabEls = Array.from(tabs.querySelectorAll('.wb-tab')); const first = tabEls[0]; const fs = first ? getComputedStyle(first) : null; const cnt = first?.querySelector('.cnt'); const cntS = cnt ? getComputedStyle(cnt) : null; return { scrollW: tabs.scrollWidth, clientW: tabs.clientWidth, rect: { left: tr.left, right: tr.right, width: tr.width }, gap: cs.gap, padTop: fs?.paddingTop || '', padLeft: fs?.paddingLeft || '', padRight: fs?.paddingRight || '', tabFontSize: fs?.fontSize || '', tabGap: fs?.gap || '', cntDisplay: cntS?.display || 'missing', tabs: tabEls.map((b) => { const r = b.getBoundingClientRect(); return { id: b.id, text: b.textContent.trim().replace(/\\s+/g, ' '), left: r.left, right: r.right, width: r.width, height: r.height, overflow: b.scrollWidth > b.clientWidth + 1, inTabs: r.left >= tr.left - 1 && r.right <= tr.right + 1 }; }) }; })()`);
        const wbTabs = [];
        let claimDetails = null;
        for (const tab of ['artifacts', 'evidence', 'gate', 'trace']) {
          await click(`#wbtab-${tab}`); await sleep(150);
          const info = await evaluate(`(() => { const w = document.getElementById('workbench'); const wr = w.getBoundingClientRect(); const p = document.getElementById('wbPanel'); const pr = p.getBoundingClientRect(); const sel = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]'); return { tab: ${JSON.stringify(tab)}, selected: sel?.id || '', focusId: document.activeElement?.id || '', panelRole: p.getAttribute('role') || '', panelScrollH: p.scrollHeight, panelClientH: p.clientHeight, wbFits: wr.left >= -1 && wr.right <= innerWidth + 1 && wr.width > 0, panelFits: pr.left >= -1 && pr.right <= innerWidth + 1, textLen: p.textContent.trim().length, oldCopy: (${oldCopyScanFn.toString()})(${JSON.stringify(OLD_COPY_TOKENS)}), hasUndefined: /undefined|NaN|\\[object Object\\]/.test(p.textContent || '') }; })()`);
          wbTabs.push(info);
        }
        const wbScan = await scanAll('#workbench');
        const wbCloseBtn = await evaluate("(() => { const b = document.getElementById('btnWbClose'); if (!b) return null; b.focus(); const r = b.getBoundingClientRect(); return { visible: r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0, text: b.getAttribute('aria-label') || b.textContent.trim() }; })()");
        await click('#btnWbClose'); await sleep(140);
        const wbCloseFocus = await activeInfo();
        // T-24B F-T24-02：主张详情派生文案在「接受全部阻断（默认演示决定）」后的可定稿态核验（clm-006 已支持 / clm-012 未达支持门槛但已有复算值与分析产物）
        await load();
        await click('#btnLoadDemo'); await waitFor("document.getElementById('statusChip').textContent.includes('等你拍板')", '主张详情复验闸门'); await sleep(200);
        for (let g = 0; g < 6; g++) {
          const open = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding[data-severity=\"blocker\"][data-status=\"open\"]')).map((f) => f.getAttribute('data-finding'))");
          if (!open.length) break;
          const id = open[0]; const hasBody = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${id}"] .finding-body'))`);
          if (!hasBody) { await click(`#gateCard .finding-head[data-toggle-finding="${id}"]`); await sleep(70); }
          await click(`#gateCard [data-gate-action="accept"][data-finding="${id}"]`);
          await waitFor(`document.querySelector('.finding[data-finding="${id}"]')?.getAttribute('data-status') === 'resolved'`, '主张复验接受 ' + id); await sleep(100);
        }
        await waitFor("document.getElementById('statusChip').textContent.includes('可定稿')", '主张复验可定稿'); await sleep(160);
        await wbOpen();
        await click('#wbtab-evidence'); await sleep(160);
        const readClaim = async (cid) => {
          await click(`#wbPanel .wb-claim[data-claim="${cid}"]`);
          await waitFor(`Boolean(document.querySelector('#wbPanel [data-claim-detail="${cid}"]'))`, '主张详情 ' + cid);
          await sleep(100);
          return evaluate(`(() => { const d = document.querySelector('#wbPanel [data-claim-detail="${cid}"]'); const ne = d?.querySelector('.no-evidence'); return { cid: ${JSON.stringify(cid)}, exists: !!d, noEvidence: ne ? ne.textContent.trim().replace(/\\s+/g, ' ') : '', counts: d?.querySelector('.dc-counts')?.textContent.trim().replace(/\\s+/g, ' ') || '', flag: d?.querySelector('.claim-flag')?.textContent.trim() || '', hasDcText: !!d?.querySelector('.dc-text'), textLen: d ? d.textContent.length : 0 }; })()`);
        };
        claimDetails = { clm006: await readClaim('clm-006'), clm012: await readClaim('clm-012') };
        claimDetails.oldCopy = await evaluate(`(${oldCopyScanFn.toString()})(${JSON.stringify(OLD_COPY_TOKENS)})`);
        await click('#btnWbClose'); await sleep(120);
        res.states.workbench = { tabs: wbTabs, tabsMetrics: wbTabsMetrics, claimDetails, scan: wbScan, closeBtn: wbCloseBtn, closeFocus: wbCloseFocus };

        // 初始空态工作台引导（新加载）
        await load();
        await wbOpen();
        const wbEmpty = [];
        for (const tab of ['artifacts', 'evidence', 'gate', 'trace']) {
          await click(`#wbtab-${tab}`); await sleep(130);
          wbEmpty.push(await evaluate(`(() => { const p = document.getElementById('wbPanel'); return { tab: ${JSON.stringify(tab)}, text: p.textContent.trim().replace(/\\s+/g, ' ').slice(0, 120), empty: p.querySelector('.wb-empty') !== null, len: p.textContent.trim().length, overflow: p.scrollWidth - p.clientWidth }; })()`));
        }
        await click('#btnWbClose'); await sleep(120);
        res.states.workbenchEmpty = { tabs: wbEmpty, closeFocus: await activeInfo() };

        // ================= 5) 文案/术语/全局扫描 =================
        const copyScan = await evaluate(`(() => { const text = document.body.innerText || ''; const terms = ['研枢', '对证'].filter((t) => text.includes(t)); const sentences = text.split(/[。！？\\n]/).map((s) => s.trim()).filter((s) => s.length >= 8); const counts = {}; sentences.forEach((s) => { counts[s] = (counts[s] || 0) + 1; }); const repeated = Object.entries(counts).filter(([, n]) => n > 1).slice(0, 8).map(([s, n]) => ({ s: s.slice(0, 40), n })); return { terms, repeated, oldCopy: (${oldCopyScanFn.toString()})(${JSON.stringify(OLD_COPY_TOKENS)}) }; })()`);
        const globalScan = await scanAll('#app');
        res.states.copy = copyScan;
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
    try { report.downloads = existsSync(dlDir) ? readFileSync(join(dlDir, 'research-dossier.md'), 'utf8').length : 0; } catch { /* ignore */ }
    try { rmSync(dlDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
  return report;
}

function evaluateAll(mdAudit, chromeRep) {
  const checks = {}; const C = (name, val) => { checks[name] = !!val; };
  const vps = Object.values(chromeRep.viewports).filter((v) => !v.error); const four = vps.length === 4;
  const all = (fn) => four && vps.every(fn);
  C('releaseConstantMatches', chromeRep.releaseOk);
  C('exportMarkdownClean', mdAudit.checks.exportMarkdownClean);
  C('exportMarkdownOutline', mdAudit.checks.exportMarkdownOutline);
  C('exportCopySpec', mdAudit.checks.exportCopySpec);
  C('welcomeEntriesOk', all((v) => { const w = v.states.initial?.welcome; if (!w || w.info.length !== 2) return false; const base = w.info.every((x) => x.visible && !x.disabled && x.label && x.text && x.rect.left >= -1 && x.rect.right <= v.viewport[0] + 1) && w.overlapEntries <= 1 && w.pageOverflow.doc <= 0 && w.pageOverflow.body <= 0;
    // T-25C：≤420 双入口 padding 4px 12px、gap 8px、min-height 56px、同宽、自然高度（无固定 height/无裁切）
    const mobileOk = v.viewport[0] > 420 || (w.entriesGap === '8px' && w.info.every((x) => x.style.padding === '4px 12px' && x.style.minHeight === '56px' && x.style.inlineHeight === '' && x.rect.height >= 56 && x.style.scrollH <= x.style.clientH + 1) && w.info[0].rect.width === w.info[1].rect.width && w.info[0].rect.width >= 260);
    return base && mobileOk; }));
  C('welcomeBoundaryOk', all((v) => { const b = v.states.initial?.welcome?.boundary; return !!b && b.visible && b.text.length > 0 && b.scrollW <= b.clientW + 1 && b.overlapEntries <= 1 && b.overlapMechs <= 1 && b.insideViewport && b.inViewportY && b.inStream && b.streamScrollTop === 0; }));
  C('longQuestionInputOk', all((v) => { const q = v.states.initial?.longQuestion; return !!q && q.valueLen === q.expectedLen && q.scrollW <= q.clientW + 1 && q.pageOverflowDoc <= 0 && q.pageOverflowBody <= 0 && q.height <= 120; }));
  C('longQuestionRouteOk', all((v) => { const r = v.states.initial?.route; return !!r && r.visible && r.scrollW <= r.clientW + 1 && r.rect.left >= -1 && r.rect.right <= v.viewport[0] + 1 && r.textLen > 20 && !r.hasInvalid && (!r.bubble || r.bubble.scrollW <= r.bubble.clientW + 1) && r.pageOverflowDoc <= 0 && r.pageOverflowBody <= 0 && r.streamOverflowX <= 0; }));
  C('quickErrorsOk', all((v) => { const es = v.states.quick?.errorResults || []; return es.length === 5 && es.every((e) => e.errorExists && e.role === 'alert' && e.errorId && e.text && e.csvInvalid === 'true' && e.csvDescribedby && e.descTargetsError && e.activeId === 'newCsv' && !e.resultExists); }));
  C('quickRealCsvOk', all((v) => { const q = v.states.quick?.quick; if (!q) return false; const expTitle = `本地数据画像（仅本地）：${QUICK_LONG_Q.slice(0, 20)}…`; const rt = q.resultTitle || {}; const fq = rt.fullQ; return q.modal.fits && q.title.scrollW <= q.title.clientW + 1 && rt.fits && rt.scrollW <= rt.clientW + 1 &&
    rt.text === expTitle && rt.titleAttr === `本地数据画像（仅本地）：${QUICK_LONG_Q}` && fq && fq.tag === 'DETAILS' && fq.open === false && fq.summary === '完整研究问题' && fq.text === QUICK_LONG_Q &&
    q.tables.length === 4 && q.tables.every((t) => (t.caption || t.ariaLabel) && t.ths.length > 0 && t.ths.every((s) => s === 'col')) && q.wraps.length === 4 && q.wraps.every((w) => w.role === 'region' && w.tabindex === '0' && w.overflowX === 'auto' && w.fits) && q.svgs.length === 2 && q.svgs.every((s) => s.label && s.desc) && q.pageOverflow.doc <= 0 && q.pageOverflow.body <= 0 && q.extrasTables === 2 &&
    q.order && q.order.dlBeforeCharts && q.order.dlBeforeExtrasTables && q.order.dlBeforeColumns && q.order.dlBeforeStats; }));
  C('quickWideTableOk', all((v) => { const w = v.states.quick?.wide; if (!w) return false; return w.modalFits && w.pageOverflow.doc <= 0 && w.pageOverflow.body <= 0 && w.tables === 4 && w.hasLongCol && w.hasSpecialCol && w.downloadReachable && w.wraps.length === 4 && w.wraps.every((x) => x.overflowX === 'auto' && x.fits) && w.order && w.order.dlBeforeCharts && w.order.dlBeforeExtrasTables && w.order.dlBeforeColumns && w.order.dlBeforeStats; }));
  C('quickModal320ScrollOk', all((v) => { if (v.viewport[0] !== 320) return true; const q = v.states.quick?.quick320; return !!q && q.modalTop >= -1 && q.modalBottom <= v.viewport[1] + 1 && q.footerBtn && q.footerBtn.inViewport; }));
  C('quickReopenCleanOk', all((v) => { const q = v.states.quick; if (!q) return false; return q.quickClose.activeId === 'btnQuickProfile' && q.quickClose.appInert === false && q.quickClose.appAriaHidden === null && q.quickReopen.hasResult === false && q.quickReopen.csvValue === '' && q.quickReopen.hasError === false && q.quickReopen.csvInvalid === null && q.quickCancel.id === 'btnQuickProfile'; }));
  C('quickToastAvoidOk', all((v) => { const t = v.states.quick?.quickToast; return !!t && t.shown && t.visible && t.insideViewport && t.overlapButtons <= 1 && t.overlapModal <= 1; }));
  // T-28A：1440 三列同排；1024–1199 两栏 + 决定区整行置顶（DOM decision→claim→review）；768/320 单列堆叠
  C('gateThreeColLayoutOk', all((v) => { const g = v.states.gate?.gate; if (!g) return false; const w = v.viewport[0]; const three = w >= 1200; const medium = w >= 1024 && w <= 1199;
    const col = (k) => g.cols.find((c) => c.col === k);
    const mediumOk = (() => { const d = col('decision'), c = col('claim'), r = col('review'); return !!d && !!c && !!r && g.distinctLefts === 2 && !g.sameRow && Math.abs(d.left - c.left) <= 1 && d.width >= (g.boardWidth || 0) - 2 && d.top < c.top && Math.abs(c.top - r.top) <= 2 && c.left < r.left; })();
    const layoutOk = three ? (g.distinctLefts === 3 && g.sameRow) : medium ? mediumOk : (g.distinctLefts === 1 && !g.sameRow);
    return g.colsCount === 3 && g.overlaps.length === 0 && g.pageOverflow.doc <= 0 && g.pageOverflow.body <= 0 && layoutOk && g.cols.every((c) => c.left >= -1 && c.right <= v.viewport[0] + 1 && c.width > 0) &&
      Array.isArray(g.decOrder) && g.decOrder.length === 5 && g.decOrder.every((d) => d.hasHead && d.hasClaim && d.claimAfterHead && d.claimBeforeBody); }));
  C('gateLongClaimOk', all((v) => { const g = v.states.gate?.gate; return !!g && !!g.longClaim && g.longClaim.len >= 120 && g.longClaim.scrollW <= g.longClaim.clientW + 1 && g.longClaim.fits; }));
  C('gateFindingExpandOk', all((v) => { const g = v.states.gate; if (!g) return false; const noDangling = (h) => h.expanded === 'true' ? (h.controls && h.controlsExists && h.bodyVisible) : (!h.controls || h.controlsExists); return g.gate.findings === 5 && g.heads.length === 5 && g.heads.every(noDangling) && g.expand.heads.length === 5 && g.expand.secondExpanded === 'true' && g.expand.bodyVisible && g.expand.heads.every(noDangling) && g.expand.pageOverflow.doc <= 0 && g.expand.pageOverflow.body <= 0; }));
  C('gateFormValidationOk', all((v) => { const f = v.states.gate?.form; if (!f) return false; return f.finding && f.start.exists && f.start.disabled === true && f.start.describedby === 'gateHint' && f.start.label === '覆盖理由（必填；记录为人工覆盖，不算系统通过）' && f.start.confirmText === '确认覆盖' && f.start.hint === '内容不能为空：请填写覆盖理由后确认。' && f.whitespace.disabled === true && f.whitespace.hint === '内容不能为空：请填写覆盖理由后确认。' && f.long.disabled === false && f.long.valueLen >= 200 && f.long.scrollW <= f.long.clientW + 1 && f.long.hint === '理由不能为空；人工覆盖，不算系统通过。'; }));
  C('gateActionCopyConsistent', all((v) => { const g = v.states.gate?.gate; if (!g) return false; return g.actionTexts.length === 3 && g.actionTexts.join('|') === '接受修改|手动改写|写理由覆盖' && g.legend.join('|') === '接受修改|手动改写|写理由覆盖'; }));
  C('gateOverrideWordingOk', all((v) => { const g = v.states.gate?.gate; const f = v.states.gate?.form; if (!g || !f) return false; const oldBad = /人工覆盖（不算系统通过）|不等同于系统通过|覆盖不算系统通过|≠/.test([g.callout, g.ignoreLabel, g.legend.join(' '), f.start.label, f.start.hint, f.whitespace.hint, f.long.hint].join(' ')); return g.callout.includes('写理由覆盖：人工覆盖，不算系统通过') && g.ignoreLabel.startsWith('写理由覆盖：') && /人工覆盖，不算系统通过/.test(g.ignoreLabel) && g.ignoreText === '写理由覆盖' && g.legend.join('|') === '接受修改|手动改写|写理由覆盖' && !oldBad; }));
  C('gateFirstActionDistanceOk', all((v) => { const g = v.states.gate?.gate; if (!g) return false; return v.viewport[0] !== 320 ? true : (typeof g.firstActionDistance === 'number' && g.firstActionDistance <= 1200); }));
  // T-25C：路由回执无「已路由」重复，改为「已进入内置演示」+「内置证据链演示」
  C('routeReceiptCopyOk', all((v) => { const r = v.states.gate?.gate?.receipt; return !!r && r.exists && r.tag === '已进入内置演示' && r.title === '内置证据链演示' && r.aria === '已进入内置演示：内置证据链演示' && !r.hasOldTag && !r.text.includes('已路由') && r.text.includes('已进入内置演示') && r.text.includes('内置证据链演示'); }));
  // T-28A：≤420px 闸门动作与表单按钮 ≥40px；≥421（1440/1024/768）保持 32px
  C('gateButtonSizeSpecOk', all((v) => { const g = v.states.gate; if (!g || !g.gate?.actionButtons || !g.form?.start?.buttons) return false; const mobile = v.viewport[0] <= 420;
    const actOk = g.gate.actionButtons.length === 9 && g.gate.actionButtons.every((b) => mobile ? (b.height >= 40 && parseFloat(b.minHeight) >= 40) : (Math.abs(b.height - 32) <= 0.6 && b.minHeight === '32px'));
    const fb = g.form.start.buttons; const formOk = fb.length === 2 && fb.every((b) => mobile ? (b.height >= 40 && parseFloat(b.minHeight) >= 40) : (Math.abs(b.height - 32) <= 0.6 && b.minHeight === '32px'));
    return actOk && formOk; }));
  // T-25C：320 点「去处理」后首条 finding 头部+标题完整可见
  C('gateJump320TitleVisibleOk', all((v) => { if (v.viewport[0] > 420) return true; const j = v.states.gate?.jump320; return !!j && j.expanded && j.headVisible && j.titleVisible && j.title && j.title.text === '过度推断' && j.title.scrollW <= j.title.clientW + 1 && j.overflow <= 0; }));
  // T-25C：三动作状态与定稿摘要/导出说明唯一写法一致（override / 手动改写 / 接受修改）
  C('gateStateCopyOk', all((v) => { const g = v.states.gate; const rs = v.states.export?.readyState; if (!g || !g.overrideState || !g.rewriteState || !rs) return false; const o = g.overrideState; const r = g.rewriteState;
    const okO = o.findingStatus === 'overridden' && o.headStatus === '已写理由覆盖' && o.decisionText.includes('人工覆盖，不算系统通过') && !/人工覆盖（不算系统通过）/.test(o.decisionText) && o.toast === '已记录为人工覆盖，不算系统通过' && o.oldCopy.hits.length === 0;
    const okR = r.findingStatus === 'resolved' && r.headStatus === '已手动改写' && r.decisionText.includes('手动改写') && r.toast.includes('手动改写') && !r.toast.includes('人工改写') && r.oldCopy.hits.length === 0;
    const okS = rs.finalizeText.includes('接受修改 1 条') && rs.finalizeText.includes('手动改写 1 条') && rs.finalizeText.includes('写理由覆盖 1 条（人工覆盖，不算系统通过）') && rs.finalizeText.includes('接受修改 / 手动改写') && rs.oldCopy.hits.length === 0;
    return okO && okR && okS; }));
  C('exportModalLayoutOk', all((v) => { const e = v.states.export?.exp; if (!e) return false; const btnOk = v.viewport[0] === 320 ? (v.states.export.exp320 && v.states.export.exp320.lastBtn?.inViewport && v.states.export.exp320.closeBtn?.inViewport) : e.buttons.every((b) => b.visible); const lr = v.states.export?.labelsReady; const ld = v.states.export?.labelsDone; const labelOk = !!lr && !!ld && lr.alert && lr.alert.visible && lr.alert.text.startsWith('导出研究档案') && lr.alert.aria === '导出研究档案：完成提示' && lr.finalize && lr.finalize.visible && lr.finalize.text === '导出研究档案' && lr.finalize.aria === '导出研究档案：定稿卡' && ld.alert && ld.alert.visible && ld.alert.text === '查看导出清单' && ld.alert.aria === '查看导出清单：完成提示' && ld.finalize && ld.finalize.visible && ld.finalize.text === '查看导出清单' && ld.finalize.aria === '查看导出清单：定稿卡'; return e.modal.fits && e.pageOverflow.doc <= 0 && e.pageOverflow.body <= 0 && e.buttons.length >= 5 && btnOk && !e.hasUndefined && labelOk; }));
  C('exportPreviewContentOk', all((v) => { const e = v.states.export?.exp; if (!e) return false; const ev = e.tables.find((t) => /证据来源/.test(t.ariaLabel + t.caption)); return e.tables.length >= 1 && !!ev && ev.rows >= 3 && ev.ths.every((s) => s === 'col') && e.tables.every((t) => t.fits && t.wrapOverflowX === 'auto') && e.svgs.length === 2 && e.svgs.every((s) => s.label && s.descLen > 20) && e.previewTextLen > 1000 &&
    e.oldCopy && e.oldCopy.hits.length === 0 && e.previewText.includes('接受修改 1') && e.previewText.includes('手动改写 1') && e.previewText.includes('写理由覆盖 1'); }));
  C('exportToastAvoidOk', all((v) => { const t = v.states.export?.expToast; return !!t && t.shown && t.visible && t.insideViewport && t.overlapButtons <= 1 && t.overlapModal <= 1; }));
  C('exportCloseFocusReturnOk', all((v) => { const c = v.states.export?.expClose; return !!c && (c.activeId === 'btnRun' || c.activeId === 'btnFinalizeExport' || c.activeId === 'btnAlertExport' || c.activeText.includes('导出')) && c.appInert === false && c.appAriaHidden === null; }));
  C('workbenchTabsLayoutOk', all((v) => {
    const w = v.states.workbench; if (!w) return false;
    const m = w.tabsMetrics; const expW = { 1440: 323, 1024: 323, 768: 345, 320: 269 }[v.viewport[0]];
    // 桌面/768 使用 T-24B 的 padding 8px 4px；≤420 抽屉保留既有 8px 左右内边距（四标签仍全部完整可见、无需滚动）
    const expPadX = v.viewport[0] === 320 ? '8px' : '4px';
    const tabsOk = !!m && m.scrollW === expW && m.clientW === expW && m.gap === '0px' && m.padTop === '8px' && m.padLeft === expPadX && m.padRight === expPadX && m.tabFontSize === '12px' && m.tabGap === '0px' &&
      m.tabs.length === 4 && m.tabs.every((t) => t.width > 0 && t.height > 0 && t.inTabs && !t.overflow) && (v.viewport[0] === 320 ? m.cntDisplay === 'none' : m.cntDisplay !== 'none');
    // T-24B F-T24-02：主张详情派生文案与真实状态一致（clm-006 supported / clm-012 needs_evidence 但已有复算值+分析产物）
    const cd = w.claimDetails; const t6 = mdAudit.claims?.['clm-006']; const t12 = mdAudit.claims?.['clm-012'];
    let claimOk = false;
    if (cd && t6 && t12 && cd.clm006 && cd.clm012) {
      const c6 = cd.clm006; const c12 = cd.clm012;
      const exp6 = `未挂接可引用证据卡。该主张由${t6.numberRefCount} 项复算值与${t6.artifactCount} 个分析产物支持（见下方）`;
      const exp12 = `未挂接可引用证据卡。该主张有${t12.numberRefCount} 项复算值与${t12.artifactCount} 个分析产物可核对，但尚未达到证据支持门槛（核验：待核验）`;
      const counts6 = `证据卡 ${t6.evidenceCount} 张 · 复算值 ${t6.numberRefCount} 项 · 审稿发现 ${t6.findingCount} 条`;
      const counts12 = `证据卡 ${t12.evidenceCount} 张 · 复算值 ${t12.numberRefCount} 项 · 审稿发现 ${t12.findingCount} 条`;
      claimOk = t6.verification === 'supported' && t12.verification === 'needs_evidence' &&
        c6.exists && c6.hasDcText && c6.noEvidence.includes(exp6) && !c6.noEvidence.includes('尚未达到证据支持门槛') && !c6.noEvidence.includes('未被证据卡或分析产物支持') && c6.counts.includes(counts6) &&
        c12.exists && c12.hasDcText && c12.noEvidence.includes(exp12) && !c12.noEvidence.includes('未被证据卡或分析产物支持') && c12.counts.includes(counts12) &&
        /需补充可核对证据卡、手动改写或写理由覆盖/.test(c6.noEvidence) && /需补充可核对证据卡、手动改写或写理由覆盖/.test(c12.noEvidence);
    }
    return w.tabs.length === 4 && w.tabs.every((t) => t.selected === `wbtab-${t.tab}` && t.panelRole === 'tabpanel' && t.wbFits && t.panelFits && !t.hasUndefined) && w.closeBtn?.visible && w.closeFocus && w.closeFocus.visible && tabsOk && claimOk;
  }));
  C('workbenchEmptyGuidanceOk', all((v) => { const w = v.states.workbenchEmpty; return !!w && w.tabs.length === 4 && w.tabs.every((t) => t.len > 5 && t.overflow <= 0) && w.tabs.some((t) => t.empty); }));
  C('globalOverflowClipOk', all((v) => { const scans = [v.states.initial?.scan, v.states.quick?.quickScan, v.states.quick?.wideScan, v.states.gate?.gateScan, v.states.export?.expScan, v.states.workbench?.scan, v.states.global]; return scans.every((s) => s && s.overflow.doc <= 0 && s.overflow.body <= 0 && s.clip && s.clip.items.length === 0); }));
  C('globalContrastOk', all((v) => { const scans = [v.states.initial?.scan, v.states.quick?.quickScan, v.states.gate?.gateScan, v.states.export?.expScan, v.states.workbench?.scan]; return scans.every((s) => s && s.contrast && s.contrast.violationCount === 0); }));
  C('globalTypographyOk', all((v) => { const scans = [v.states.initial?.scan, v.states.quick?.quickScan, v.states.gate?.gateScan, v.states.export?.expScan, v.states.workbench?.scan]; return scans.every((s) => s && s.typo && s.typo.offenders.length === 0); }));
  C('copyLegacyTermsAbsent', all((v) => (v.states.copy?.terms || []).length === 0));
  // T-25C：旧文案零残留（人工改写/采纳修改/人工覆盖（不算系统通过）/人工覆盖不等同于系统通过/覆盖不算系统通过/≠/不伪装成系统通过/带理由忽略/带理由覆盖）
  const oldCopyHits = [];
  for (const v of vps) {
    const add = (state, oc) => { if (oc && Array.isArray(oc.hits) && oc.hits.length) oldCopyHits.push({ vp: v.id, state, hits: oc.hits }); };
    add('initial', v.states.initial?.welcome?.oldCopy);
    add('quick', v.states.quick?.quick?.oldCopy);
    add('gate', v.states.gate?.gate?.oldCopy);
    add('override', v.states.gate?.overrideState?.oldCopy);
    add('rewrite', v.states.gate?.rewriteState?.oldCopy);
    add('ready', v.states.export?.readyState?.oldCopy);
    add('export', v.states.export?.exp?.oldCopy);
    for (const t of (v.states.workbench?.tabs || [])) add('workbench-' + t.tab, t.oldCopy);
    add('workbench-claims-fresh', v.states.workbench?.claimDetails?.oldCopy);
    add('global', v.states.copy?.oldCopy);
  }
  C('oldCopyZeroResidue', four && oldCopyHits.length === 0);
  C('zeroRuntimeErrorsAndExternal', all((v) => v.errors && v.errors.console.length === 0 && v.errors.page.length === 0 && v.errors.log.length === 0 && v.errors.external.length === 0));
  return { checks, details: {
    vps: vps.map((v) => ({ id: v.id, error: v.error })),
    boundary: vps.map((v) => ({ id: v.id, boundary: v.states.initial?.welcome?.boundary || null })),
    quickOrder: vps.map((v) => ({ id: v.id, order: v.states.quick?.quick?.order || null, wideOrder: v.states.quick?.wide?.order || null, resultTitle: v.states.quick?.quick?.resultTitle || null })),
    gateCopy: vps.map((v) => ({ id: v.id, actions: v.states.gate?.gate?.actionTexts || [], actionButtons: v.states.gate?.gate?.actionButtons || [], legend: v.states.gate?.gate?.legend || [], ignoreLabel: v.states.gate?.gate?.ignoreLabel || '', callout: v.states.gate?.gate?.callout || '', receipt: v.states.gate?.gate?.receipt || null, decOrder: v.states.gate?.gate?.decOrder || [], firstActionDistance: v.states.gate?.gate?.firstActionDistance ?? null, jump320: v.states.gate?.jump320 || null, headsBefore: v.states.gate?.heads || [], headsAfter: v.states.gate?.expand?.heads || [], formStart: v.states.gate?.form?.start || null, overrideState: v.states.gate?.overrideState || null, rewriteState: v.states.gate?.rewriteState || null, readyState: v.states.export?.readyState || null })),
    exportSummary: vps.map((v) => ({ id: v.id, modal: v.states.export?.exp?.modal || null, tables: v.states.export?.exp?.tables || [], svgs: v.states.export?.exp?.svgs || [], buttons: v.states.export?.exp?.buttons || [], exp320: v.states.export?.exp320 || null, labelsReady: v.states.export?.labelsReady || null, labelsDone: v.states.export?.labelsDone || null, previewText: v.states.export?.exp?.previewText || '', previewTextLen: v.states.export?.exp?.previewTextLen ?? 0, oldCopy: v.states.export?.exp?.oldCopy || null, pageOverflow: v.states.export?.exp?.pageOverflow || null })),
    welcomeEntries: vps.map((v) => ({ id: v.id, entriesGap: v.states.initial?.welcome?.entriesGap ?? null, info: (v.states.initial?.welcome?.info || []).map((x) => ({ id: x.id, rect: x.rect, style: x.style })) })),
    oldCopyHits,
    workbench: vps.map((v) => ({ id: v.id, tabsMetrics: v.states.workbench?.tabsMetrics || null, claimDetails: v.states.workbench?.claimDetails || null })),
    claims: mdAudit.claims || null,
    md: mdAudit.details
  } };
}

function buildFindings(checks, details) {
  const F = []; const add = (id, severity, title, files, repro, expected, actual, fix, test) => F.push({ id, severity, title, files, repro, expected, actual, suggestedFix: fix, suggestedTest: test });
  if (!checks.welcomeEntriesOk) add('F-T24-01', 'P1', '首屏双入口可见/可点/不重叠或页面横向溢出不满足', ['src/ui/app.js:905-925 (welcomeHTML)', 'src/ui/styles.css (welcome-entries)'], '初始页读取 #btnQuickProfile/#btnLoadDemo 可见性、rect、重叠与页面溢出。', '双入口均可见可点、不重叠、在视口内，页面无横向溢出。', JSON.stringify(details.vps), '调整 welcome 布局/换行/最小宽度。', 'T24.welcome-entries');
  if (!checks.welcomeBoundaryOk) add('F-T24-02', 'P1', '320 边界说明句截断/重叠/超出视口', ['src/ui/app.js:922 (#welcomeBoundary)', 'src/ui/styles.css (welcome-boundary)'], '初始页读取 #welcomeBoundary 的 scrollWidth/clientWidth、与入口/机制列表重叠。', '边界句完整显示（scrollW<=clientW+1）、不重叠、在视口内。', JSON.stringify(details.vps), '允许换行、调整间距/宽度。', 'T24.welcome-boundary');
  if (!checks.longQuestionInputOk) add('F-T24-03', 'P1', '长问题输入框溢出/高度越界/内容丢失', ['src/ui/app.js:520 (questionInput CSS)', 'src/ui/app.js:905-925'], '填入 ≥200 字含换行/英文/符号问题并检查 valueLen/scrollW/height。', '输入内容完整、无横向溢出、高度 ≤108px、页面无横向溢出。', JSON.stringify(details.vps), 'textarea 自动换行/高度上限。', 'T24.long-question-input');
  if (!checks.longQuestionRouteOk) add('F-T24-04', 'P1', '长问题路由回执/用户气泡溢出或裁切', ['src/ui/app.js:930-945 (routeResultHTML)', 'src/ui/app.js:905-925'], '输入长问题点运行，检查 #routeResult 与用户气泡 rect/scrollWidth/文本。', '路由回执与气泡不溢出、不裁切、文本完整无 undefined/NaN。', JSON.stringify(details.vps), '为 routeResult/气泡加 min-width:0; overflow-wrap:anywhere。', 'T24.long-question-route');
  if (!checks.quickErrorsOk) add('F-T24-05', 'P1', '快速画像 5 类错误提示/aria-invalid/焦点/恢复不完整', ['src/ui/app.js:3207-3330 (renderNewModal/submitNewResearch)', 'src/ui/quick-profile.js:329-380'], '依次空/空白/仅表头/列数不一致/重复列名提交，读错误节点、aria 关联与焦点。', '5 类错误均有 role=alert、errorId、#newCsv aria-invalid=true + aria-describedby 指向错误、焦点 #newCsv、无结果。', JSON.stringify(details.vps.map((x) => x.id)), '补齐错误 id/aria 关联/焦点与恢复。', 'T24.quick-errors');
  if (!checks.quickRealCsvOk) add('F-T24-06', 'P1', '快速画像真实 CSV 结果表/图/滚动/标题溢出', ['src/ui/app.js:3170-3230', 'src/ui/quick-profile.js:455-505'], '提交真实 UCI CSV，检查 4 表/2 图/4 wrap/长问题结果标题/页面溢出。', '4 表有 caption/aria-label+scope、4 wrap 可滚动适配、2 图有替代文本、标题不溢出、无横向溢出。', JSON.stringify(details.vps.map((x) => x.id)), '修复布局/滚动/标题换行。', 'T24.quick-real-csv');
  if (!checks.quickWideTableOk) add('F-T24-07', 'P1', '快速画像宽表/中文长特殊列名溢出或按钮不可达', ['src/ui/app.js:3170-3230', 'src/ui/quick-profile.js'], '提交 12 列含 60+ 字中文列名与特殊字符列名 CSV，检查 modal/wrap/按钮/页面溢出。', '宽表可横向滚动、modal 与页面不溢出、长/特殊列名完整、下载按钮可达。', JSON.stringify(details.vps.map((x) => x.id)), '为表格 wrap 设 overflow-x:auto 与 min-width:0。', 'T24.quick-wide-table');
  if (!checks.quickModal320ScrollOk) add('F-T24-08', 'P1', '320 快速画像弹窗底部按钮不可达', ['src/ui/styles.css:712-713,1015-1017'], '320 打开快速画像结果并聚焦底部按钮。', '弹窗在视口内、可滚动、底部按钮聚焦后可见。', JSON.stringify(details.vps), '调整 modal max-height/overflow/footer。', 'T24.quick-320-scroll');
  if (!checks.quickReopenCleanOk) add('F-T24-09', 'P2', '快速画像关闭/重开/取消后状态未清理或焦点未返回', ['src/ui/app.js:3100-3160,3070-3100'], 'Esc 关闭→重开→取消，检查结果/输入/错误与焦点。', '重开后无旧结果/输入/错误，焦点返回 #btnQuickProfile，背景隔离恢复。', JSON.stringify(details.vps), '关闭时清空 newModalResult/Error/字段与 aria 属性。', 'T24.quick-reopen-clean');
  if (!checks.quickToastAvoidOk) add('F-T24-10', 'P2', '快速画像 toast 遮挡按钮或越界', ['src/ui/styles.css:710-713,763-768'], '快速画像点击导出报告触发 toast，测量与按钮/弹窗重叠。', 'toast 可见且在视口内，不遮挡弹窗按钮。', JSON.stringify(details.vps), '调整 toast top/z-index 或避让区域。', 'T24.quick-toast-avoid');
  if (!checks.gateThreeColLayoutOk) add('F-T24-11', 'P1', '闸门三栏/两栏+决定整行/单列布局溢出、重叠或断点错误', ['src/ui/styles.css:773,877', 'src/ui/app.js:1372-1385'], '人工闸门读取 gateBoard grid/三列 rect 与页面溢出。', '1440 三列同排不重叠；1024–1199 两栏 + 决定区整行置顶（DOM decision→claim→review）；768/320 单列堆叠；列在视口内、无横向溢出。', JSON.stringify(details.vps), '修正 grid 断点/min-width/overflow。', 'T24.gate-columns');
  if (!checks.gateLongClaimOk) add('F-T24-12', 'P2', '闸门长主张（≥120 字）裁切或溢出', ['src/ui/app.js:1309-1315 (gd-claim)', 'src/ui/styles.css:815-828'], '人工闸门读取最长 .gd-claim 的 len/scrollWidth/rect。', '长主张完整显示（≥120 字）且不横向裁切/溢出。', JSON.stringify(details.vps), 'gd-claim 使用 overflow-wrap:anywhere/word-break。', 'T24.gate-long-claim');
  if (!checks.gateFindingExpandOk) add('F-T24-13', 'P1', '闸门多 finding 展开/收起异常或溢出', ['src/ui/app.js:1150-1180'], '点击第二张 finding 头，检查 aria-expanded/body 可见/页面溢出。', '5 条 finding 可展开/收起，展开体可见且无横向溢出。', JSON.stringify(details.vps), '修复 finding 展开渲染/宽度。', 'T24.gate-finding-expand');
  if (!checks.gateFormValidationOk) add('F-T24-14', 'P1', '闸门理由空/纯空格/超长校验异常', ['src/ui/app.js:3838-3855 (updateGateConfirmState)', 'src/ui/app.js:1326-1332'], '打开忽略表单，依次空/纯空格/220 字理由检查 confirm 禁用与提示。', '空/纯空格禁用并提示不能为空；≥200 字可输入、不横向溢出、提示正常。', JSON.stringify(details.vps), '修正校验与 textarea 换行。', 'T24.gate-form-validation');
  if (!checks.gateActionCopyConsistent) add('F-T24-15', 'P2', '三动作文案不一致（按钮 vs 图例/说明）', ['src/ui/app.js:1319-1321 (按钮文案)', 'src/ui/app.js:1356-1360 (图例文案)', 'src/ui/app.js:1349-1352 (callout)'], '人工闸门对比三个动作按钮文本与图例 h3 文本。', '三动作按钮与图例/说明使用一致动作名称「接受修改/手动改写/写理由覆盖」。', JSON.stringify((details.gateCopy || []).slice(0, 2)) + '（4 视口；320 首动作距离 ' + ((details.gateCopy || []).find((x) => x.id === '320x720')?.firstActionDistance ?? 'n/a') + 'px ≤1200）', '统一为同一动作名并同步 aria-label/图例/callout。', 'T24.gate-action-copy');
  if (!checks.gateOverrideWordingOk) add('F-T24-16', 'P1', 'override 未明示「人工覆盖，不算系统通过」', ['src/ui/app.js:1321,1349-1352'], '人工闸门检查 ignore aria-label/callout/legend。', '忽略按钮、callout、图例均明示「人工覆盖，不算系统通过」。', JSON.stringify(details.vps), '补齐覆盖语义文案。', 'T24.gate-override-wording');
  if (!checks.gateFirstActionDistanceOk) add('F-T24-17', 'P1', '320 闸门首动作距离超过 1,200px', ['src/ui/styles.css:877,914 (gate-board 单列)', 'src/ui/app.js:1372-1385 (列顺序 claim/review/decision)'], '320 人工闸门测量首个 [data-gate-action="accept"] 相对 #gateCard 顶部的距离。', '320 首动作距离 ≤1,200px（T-28A 收紧；用户无需长滚动即可到达决策）。', JSON.stringify(details.vps.map((v) => v.id)), '移动端调整闸门列顺序/折叠前两列/将决定区前置或摘要化。', 'T24.gate-first-action-320');
  if (!checks.exportModalLayoutOk) add('F-T24-18', 'P1', '导出弹窗布局/320 滚动按钮/溢出异常', ['src/ui/styles.css:707-713,1015-1017', 'src/ui/app.js:2850-2890'], '导出弹窗读取 modal rect/溢出/按钮可见，320 滚动到底部按钮。', '弹窗适配视口、无横向溢出、按钮可达、无 undefined/NaN。', JSON.stringify((details.exportSummary || []).map((x) => ({ id: x.id, modal: x.modal, buttons: x.buttons, exp320: x.exp320 }))), '修复 modal-body/footer 滚动与宽度。', 'T24.export-modal-layout');
  if (!checks.exportPreviewContentOk) add('F-T24-19', 'P1', '导出预览表格/图表/证据来源表缺失或溢出', ['src/ui/app.js:2850-2890', 'src/ui/dossier-preview.js'], '导出预览检查证据来源表、图表 2 幅、wrap overflow-x、preview 文本。', '证据来源表与图表完整可滚动、图表有替代文本、预览无溢出。', JSON.stringify((details.exportSummary || []).map((x) => ({ id: x.id, tables: x.tables.map((t) => ({ label: t.ariaLabel, rows: t.rows, ths: t.ths, fits: t.fits, overflowX: t.wrapOverflowX })), svgs: x.svgs, previewTextLen: x.previewTextLen, pageOverflow: x.pageOverflow }))), '修复预览表格/图表布局。', 'T24.export-preview-content');
  if (!checks.exportToastAvoidOk) add('F-T24-20', 'P2', '导出弹窗 toast 遮挡按钮/越界', ['src/ui/styles.css:710,763-768'], '导出弹窗点击下载触发 toast，测量与按钮/弹窗重叠。', 'toast 可见且在视口内，不遮挡弹窗按钮。', JSON.stringify(details.vps), '调整 toast 位置/避让。', 'T24.export-toast-avoid');
  if (!checks.exportCloseFocusReturnOk) add('F-T24-21', 'P1', '导出弹窗 Esc 关闭后焦点未返回触发控件或背景未恢复', ['src/ui/app.js:2890-2910 (closeExportModal)'], '导出弹窗按 Esc 关闭后读取 activeElement 与 #app inert/aria-hidden。', '焦点返回触发按钮（#btnRun 或导出清单按钮），#app 恢复 inert=false/aria-hidden=null。', JSON.stringify(details.vps), '修正 closeExportModal 焦点返回与背景恢复。', 'T24.export-close-focus');
  if (!checks.exportMarkdownClean) add('F-T24-20b', 'P1', '导出 Markdown 含 undefined/NaN/占位符等异常', ['src/harness/export.js'], '固定时钟运行内置演示并扫描 research-dossier.md。', '无 undefined/NaN/[object Object]/TODO/占位/占位符。', JSON.stringify(details.md?.badTokens), '修复导出模板空值处理。', 'T24.export-md-clean');
  if (!checks.exportMarkdownOutline) add('F-T24-21b', 'P1', '导出 Markdown 标题大纲或图表数据表不满足', ['src/harness/export.js'], '解析导出 Markdown 的 h1/跳级/重复标题/图表章节数据表。', '单一 h1、无向下跳级/重复标题、两图表章节均有数据表/替代文本/来源。', JSON.stringify(details.md), '修复导出标题/图表数据表。', 'T24.export-md-outline');
  if (!checks.workbenchTabsLayoutOk) add('F-T24-22', 'P1', '工作台四标签选中/焦点/抽屉/关闭不可达或溢出', ['src/ui/app.js:1640-1900', 'src/ui/styles.css:581'], '可定稿后打开工作台，依次点击四标签并关闭。', '四标签选中/panel role=tabpanel/抽屉适配/关闭按钮可见/焦点返回、无 undefined。', JSON.stringify(details.vps), '修复工作台布局/焦点。', 'T24.workbench-tabs');
  if (!checks.workbenchEmptyGuidanceOk) add('F-T24-23', 'P2', '未运行工作台空态引导缺失或溢出', ['src/ui/app.js:1830-1900'], '初始页打开工作台四标签读取空态文本。', '四标签均有空态引导文本、无横向溢出。', JSON.stringify(details.vps), '补充空态引导。', 'T24.workbench-empty');
  if (!checks.globalOverflowClipOk) add('F-T24-24', 'P1', '4 视口关键状态存在横向溢出或裁切', ['src/ui/styles.css', 'src/ui/app.js'], '4 视口扫描各状态 document/body 横向溢出与 clipScan。', '所有关键状态无横向溢出、无裁切元素。', JSON.stringify(details.vps), '修复溢出/裁切样式。', 'T24.global-overflow-clip');
  if (!checks.globalContrastOk) add('F-T24-25', 'P1', '关键状态对比度不足', ['src/ui/styles.css'], '4 视口对关键状态做文本对比度扫描。', '可见文本对比度全部 ≥4.5（大字 ≥3）。', JSON.stringify(details.vps), '调整颜色/背景对比度。', 'T24.global-contrast');
  if (!checks.globalTypographyOk) add('F-T24-26', 'P2', '字号越界（不在允许字号档位）', ['src/ui/styles.css'], '4 视口对关键状态扫描字体大小。', '可见文本字号在允许档位（7.5/11/12/13/14/16/18/27）内。', JSON.stringify(details.vps), '统一字号 tokens。', 'T24.global-typography');
  if (!checks.copyLegacyTermsAbsent) add('F-T24-27', 'P2', '文案残留旧术语「研枢」/「对证」', ['src/ui/app.js', 'docs/qa'], '扫描页面可见文本。', '不出现旧名「研枢」「对证」。', JSON.stringify(details.vps), '替换为当前产品术语（只记录，不改产品）。', 'T24.copy-legacy-terms');
  if (!checks.zeroRuntimeErrorsAndExternal) add('F-T24-28', 'P1', '运行期 console/page/log 错误或外部请求', ['src/ui/app.js'], '4 视口监听 CDP 错误与外部请求。', '0 运行时错误、0 外部请求。', JSON.stringify(details.vps), '修复错误/外链。', 'T24.zero-errors');
  if (!checks.exportCopySpec) add('F-T25-01', 'P1', '导出 Markdown 未统一新文案/旧文案残留', ['src/harness/export.js:375,381'], '固定时钟运行内置演示并检查 research-dossier.md 的导出说明与决定表头。', '含「人工覆盖，不算系统通过（标记为 overridden，不记为已处理）」与「手动改写文本」；旧文案（人工改写/采纳修改/不伪装成系统通过等）零残留。', JSON.stringify(details.md), '更新 export.js 的说明行与表头为 T-25 统一写法；保留 overridden 与「不算系统通过」。', 'T25.export-copy-spec');
  if (!checks.routeReceiptCopyOk) add('F-T25-02', 'P1', '路由回执仍用「已路由」重复标签', ['src/ui/app.js:951-955 (routeReceiptHTML)'], '加载内置演示后读取 #routeReceipt 的 tag/title/aria/可见文本。', '无「已路由」；标签为「已进入内置演示」，标题/aria 含「内置证据链演示」。', JSON.stringify((details.gateCopy || []).map((x) => ({ id: x.id, receipt: x.receipt }))), '将 .route-tag 改为「已进入内置演示」并同步断言。', 'T25.route-receipt-copy');
  if (!checks.gateButtonSizeSpecOk) add('F-T25-03', 'P1', '≤420px 闸门按钮未达 40px 触控高度或 ≥421 偏离 32px', ['src/ui/styles.css:98,467,491,977-995'], '4 视口读取闸门 .f-actions .btn 与 #gateForm .btn 的 rect 高度与 min-height。', '≤420px 动作与表单按钮高度与 min-height ≥40px；≥421（1440/1024/768）保持 32px（T-28A）。', JSON.stringify((details.gateCopy || []).map((x) => ({ id: x.id, actionButtons: x.actionButtons, formButtons: x.formStart?.buttons }))), '在 @media(max-width:420px) 为闸门动作/表单按钮增加 min-height:40px；桌面保持 .btn.sm 32px（T-28A）。', 'T25.gate-button-size');
  if (!checks.gateJump320TitleVisibleOk) add('F-T25-04', 'P1', '320 点「去处理」后首条 finding 头部/标题未完整可见', ['src/ui/app.js:806 (固定条去处理)', 'src/ui/styles.css (finding-head ≤420)'], '320 闸门点击 #alertSlot [data-goto-gate]，读取首条 finding 头与 .f-title 相对 #stream 的 rect。', '首条 finding 头部与标题完整位于 stream 可视区、无横向裁切。', JSON.stringify((details.gateCopy || []).filter((x) => x.jump320).map((x) => ({ id: x.id, jump320: x.jump320 }))), '保持去处理偏移 stream.top+8 与标题换行可见。', 'T25.gate-320-jump-title');
  if (!checks.gateStateCopyOk) add('F-T25-05', 'P1', '三动作状态/定稿摘要/导出预览写法未统一', ['src/ui/app.js:325,341,371,589,649,1400-1415,1830-1836', 'src/ui/dossier-preview.js:22-25,41'], '闸门依次执行写理由覆盖/手动改写/接受修改，读取状态、Toast、定稿摘要与导出预览。', '状态/Toast/摘要/预览统一「已接受修改/已手动改写/人工覆盖，不算系统通过」与「接受修改/手动改写/写理由覆盖」，旧文案零残留。', JSON.stringify((details.gateCopy || []).map((x) => ({ id: x.id, override: x.overrideState, rewrite: x.rewriteState, ready: x.readyState }))), '统一状态与摘要动作名；同步预览 ACTION_ZH 与无证据提示。', 'T25.gate-state-copy');
  if (!checks.oldCopyZeroResidue) add('F-T25-06', 'P1', '页面可见文本残留旧文案', ['src/ui/app.js', 'src/ui/dossier-preview.js', 'src/harness/export.js'], '4 视口在初始/快速画像/闸门/覆盖/改写/可定稿/导出/工作台/全局扫描旧文案与「≠」。', '旧文案（人工改写/采纳修改/人工覆盖（不算系统通过）/人工覆盖不等同于系统通过/覆盖不算系统通过/≠/不伪装成系统通过/带理由忽略/带理由覆盖）零残留（统计提示「相关 ≠ 因果」除外）。', JSON.stringify(details.oldCopyHits), '按 T-25 文案规格统一替换旧变体。', 'T25.old-copy-zero');
  return F;
}

const report = { ok: false, policy: 'P0/P1 failures exit 1; P2 recorded as findings and exit 0', auditComplete: false, startedAt: new Date().toISOString(), release: null, browser: null, viewports: {}, checks: {}, failedChecks: [], findings: [], details: {} };
try {
  const relBuf = readFileSync(args.html); const relSha = sha256(relBuf); const releaseOk = relBuf.length === EXPECT_RELEASE_BYTES && relSha === EXPECT_RELEASE_SHA;
  report.release = { bytes: relBuf.length, sha256: relSha, expectBytes: EXPECT_RELEASE_BYTES, expectSha: EXPECT_RELEASE_SHA, ok: releaseOk };
  const mdAudit = await auditMarkdown();
  const chromeRep = await auditChrome(); chromeRep.releaseOk = releaseOk;
  report.browser = chromeRep.browser; report.viewports = chromeRep.viewports; report.markdown = mdAudit.details;
  const ev = evaluateAll(mdAudit, chromeRep); const allChecks = { releaseConstantMatches: releaseOk, ...mdAudit.checks, ...ev.checks };
  report.checks = allChecks; report.failedChecks = Object.entries(allChecks).filter(([, v]) => !v).map(([k]) => k); report.details = ev.details;
  const raw = buildFindings(allChecks, ev.details); const rank = { P0: 0, P1: 1, P2: 2 };
  raw.sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9) || a.id.localeCompare(b.id)); raw.forEach((f, i) => { f.id = `F-T24-${String(i + 1).padStart(2, '0')}`; });
  report.findings = raw; const p0 = raw.filter((f) => f.severity === 'P0'), p1 = raw.filter((f) => f.severity === 'P1'), p2 = raw.filter((f) => f.severity === 'P2');
  report.gating = { policy: report.policy, openP0: p0.length, openP1: p1.length, openP2: p2.length, openP0P1: p0.length + p1.length };
  report.auditComplete = true; report.ok = p0.length + p1.length === 0; report.finishedAt = new Date().toISOString();
  mkdirSync(dirname(args.report), { recursive: true }); writeFileSync(args.report, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, auditComplete: true, policy: report.policy, browser: report.browser, release: report.release, checksPassed: `${Object.values(allChecks).filter(Boolean).length}/${Object.keys(allChecks).length}`, failedChecks: report.failedChecks, gating: report.gating, findings: report.findings.map((f) => ({ id: f.id, severity: f.severity, title: f.title })), report: args.report }, null, 2));
  process.exitCode = report.ok ? 0 : 1;
} catch (err) {
  report.error = String(err && err.stack ? err.stack : err);
  try { mkdirSync(dirname(args.report), { recursive: true }); writeFileSync(args.report, JSON.stringify(report, null, 2)); } catch { /* ignore */ }
  console.error('FATAL', report.error); process.exitCode = 1;
}
