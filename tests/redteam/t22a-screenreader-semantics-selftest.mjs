// T-22A 读屏器语义走查 · 自动化 AX 树与播报口径基线（内部自测；非真人、非真实读屏器人工走查）
// 真实 Chrome/CDP：视口 1440x900 / 1024x768 / 768x1024 / 320x720；状态：初始空态、运行中/暂停、人工闸门、可定稿、
// 导出预览弹窗、快速画像弹窗、工作台四标签（产物/证据与主张/审稿闸门/运行轨迹）。
// 覆盖矩阵 A 名称/描述、B 角色/状态、C 动态播报口径、D 结构语义、E 文案与导出。
// 只读 release/study-agent.html；不改产品代码、不改 T-21A 脚本。输出 private/t22a/report.json；退出码 0/1。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const args = { html: join(root, 'release/study-agent.html'), report: join(root, 'private/t22a/report.json') };
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--html') args.html = resolve(process.argv[++i]);
  else if (process.argv[i] === '--report') args.report = resolve(process.argv[++i]);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const EXPECT_RELEASE_BYTES = 676604;
const EXPECT_RELEASE_SHA = '478229c9dae0a6f6c1789f6ed59a0e5d4126bc5410ac0f292453d5d93e40041d';
const VIEWPORTS = [
  { id: '1440x900', w: 1440, h: 900 },
  { id: '1024x768', w: 1024, h: 768 },
  { id: '768x1024', w: 768, h: 1024 },
  { id: '320x720', w: 320, h: 720 }
];

function findBrowser() {
  const candidates = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  for (const p of candidates) if (existsSync(p) && !p.includes('trae-browser')) return p;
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

// ======================= Node 侧：导出 Markdown 语义 =======================
async function auditMarkdown() {
  const { runBuiltInDemo } = await import(pathToFileURL(join(root, 'src/harness/demo.js')).href);
  const demo = runBuiltInDemo({ root, clock: () => '2026-12-18T00:00:00.000Z' });
  const md = demo.markdown;
  const lines = md.split('\n');
  const headings = [];
  lines.forEach((l, i) => { const m = l.match(/^(#{1,6}) (.*)$/); if (m) headings.push({ level: m[1].length, text: m[2].trim(), line: i + 1 }); });
  const skips = [];
  for (let i = 1; i < headings.length; i++) if (headings[i].level > headings[i - 1].level + 1) skips.push({ from: headings[i - 1], to: headings[i] });
  const h1Count = headings.filter((h) => h.level === 1).length;
  const headingCounts = {};
  headings.forEach((h) => { const k = h.text.replace(/\s+/g, ' '); headingCounts[k] = (headingCounts[k] || 0) + 1; });
  const duplicateHeadings = Object.entries(headingCounts).filter(([, n]) => n > 1).map(([text, n]) => ({ text, n }));
  const draftStart = lines.findIndex((l) => l.startsWith('# 研究备忘：'));
  // Markdown 表格检查
  const tables = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim().startsWith('|')) continue;
    const block = [];
    while (i < lines.length && lines[i].trim().startsWith('|')) { block.push(lines[i]); i++; }
    i--;
    const rows = block.map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
    const sep = rows[1] || [];
    const headerOk = rows[0] && rows[0].every((c) => c !== '') && sep.length === rows[0].length && sep.every((c) => /^:?-{2,}:?$/.test(c));
    const colsOk = rows.every((r) => r.length === rows[0].length);
    tables.push({ line: i + 1, header: rows[0]?.slice(0, 5), cols: rows[0]?.length || 0, rows: rows.length, headerOk, colsOk });
  }
  // 图表章节：标题/描述/SVG 替代文本/是否有数据表
  const chartSections = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^### G3 /.test(lines[i])) continue;
    const start = i; let end = lines.length;
    for (let j = i + 1; j < lines.length; j++) if (/^#{2,3} /.test(lines[j])) { end = j; break; }
    const body = lines.slice(start, end).join('\n');
    chartSections.push({
      title: lines[start].replace(/^### /, ''), line: start + 1,
      hasSvgRoleImg: /<svg[^>]*role="img"/.test(body), hasAriaLabel: /<svg[^>]*aria-label="[^"]+"/.test(body),
      hasTitle: /<title>[^<]+<\/title>/.test(body), hasDesc: /<desc>[^<]+<\/desc>/.test(body),
      hasSource: /来源：/.test(body), hasDataTable: /\n\|[^\n]*\|\n\|[\s:|-]+\|/.test(body)
    });
  }
  const invalidTokens = ['undefined', 'NaN', '[object Object]'].filter((t) => md.includes(t));
  const pBad = md.includes('p = <');
  const checks = {
    mdHeadingNoDownwardSkip: skips.length === 0,
    mdSingleH1: h1Count === 1,
    mdNoDuplicateHeadings: duplicateHeadings.length === 0,
    mdTablesWellFormed: tables.length > 0 && tables.every((t) => t.headerOk && t.colsOk),
    mdChartsAltText: chartSections.length === 2 && chartSections.every((c) => c.hasSvgRoleImg && c.hasAriaLabel && c.hasTitle && c.hasDesc && c.hasSource),
    mdChartsHaveDataTable: chartSections.length === 2 && chartSections.every((c) => c.hasDataTable),
    mdNoInvalidTokens: invalidTokens.length === 0,
    mdPValueNotation: !pBad && md.includes('p < 0.0001') && md.includes('n = 395'),
    mdDraftEmbeddedAsH1: !(draftStart >= 0)
  };
  return { checks, details: { headings, skips, h1Count, duplicateHeadings, draftStartLine: draftStart + 1, tables, chartSections, invalidTokens, pBad, bytes: Buffer.byteLength(md, 'utf8') } };
}

// ======================= Chrome 侧 =======================
const normText = (s) => String(s || '').toLowerCase().replace(/[\s·，。；：、（）()“”"'—–\-/→←↑↓]/g, '');

async function auditChrome() {
  const report = { browser: null, browserPath: findBrowser(), viewports: {}, toastHidden: null, markdown: null };
  const profileDir = mkdtempSync(join(tmpdir(), 't22a-profile-'));
  let cdp; let chrome;
  try {
    chrome = spawn(report.browserPath, [
      '--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
      '--disable-sync', '--disable-features=Translate,MediaRouter,OptimizationHints', '--metrics-recording-only',
      '--mute-audio', '--hide-scrollbars', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    let errTail = ''; chrome.stderr.on('data', (d) => { errTail = (errTail + d.toString()).slice(-1200); });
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
    const press = async (key, code, vk, text) => {
      const base = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: 0 };
      if (text !== undefined) { base.text = text; base.unmodifiedText = text; await send('Input.dispatchKeyEvent', { type: 'keyDown', ...base }); }
      else await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: 0 });
    };
    const click = async (sel) => {
      const r = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'missing'; if (el.disabled) return 'disabled'; el.scrollIntoView({ block: 'center', inline: 'center' }); el.click(); return 'ok'; })()`);
      if (r !== 'ok') throw new Error(`点击 ${sel} 失败：${r}`);
    };
    const fullAx = async () => (await send('Accessibility.getFullAXTree', {})).nodes;
    const axSubtree = async (sel) => {
      const { root: doc } = await send('DOM.getDocument', { depth: 0 });
      const { nodeId } = await send('DOM.querySelector', { nodeId: doc.nodeId, selector: sel });
      if (!nodeId) return [];
      const { node } = await send('DOM.describeNode', { nodeId });
      return (await send('Accessibility.getPartialAXTree', { backendNodeId: node.backendNodeId, fetchRelatives: true })).nodes || [];
    };
    const briefAx = (nodes) => (nodes || []).map((n) => ({ role: n.role?.value, name: n.name?.value ?? '', description: n.description?.value ?? '', ignored: !!n.ignored, props: Object.fromEntries((n.properties || []).map((p) => [p.name, p.value?.value])) }));
    const analyzeAx = (nodes) => {
      const interactive = new Set(['button', 'textbox', 'link', 'checkbox', 'radio', 'combobox', 'listbox', 'slider', 'spinbutton', 'tab', 'menuitem', 'switch', 'searchbox', 'DisclosureTriangle', 'separator']);
      const controls = []; const unnamed = []; const invalid = []; const landmarks = []; const headings = []; const images = []; const listitems = []; const liveNodes = [];
      for (const n of nodes) {
        if (n.ignored) continue;
        const role = n.role?.value || ''; const name = n.name?.value ?? ''; const desc = n.description?.value ?? '';
        const props = Object.fromEntries((n.properties || []).map((p) => [p.name, p.value?.value]));
        if (interactive.has(role)) {
          controls.push({ role, name, description: desc, disabled: !!props.disabled, props });
          if (!String(name).trim()) unnamed.push({ role });
          if (/[\u0000-\u001f\u007f]/.test(name) || /[→←↑↓▸▾›«»✓✔✕]/.test(name)) invalid.push({ role, name, reason: 'control-char-or-arrow' });
        }
        if (/undefined|\bnull\b|NaN|\[object Object\]/.test(name) || /undefined|\bnull\b|NaN|\[object Object\]/.test(desc)) invalid.push({ role, name, description: desc, reason: 'invalid-token' });
        if (['main', 'navigation', 'complementary', 'banner', 'contentinfo', 'region', 'form', 'search', 'dialog'].includes(role)) landmarks.push({ role, name });
        if (role === 'heading') headings.push({ level: props.level, name });
        if (role === 'image') images.push({ name, description: desc });
        if (role === 'listitem') listitems.push({ name, description: desc });
        if (role === 'alert' || role === 'status' || (props.live && props.live !== 'off')) liveNodes.push({ role, name, live: props.live || (role === 'alert' ? 'assertive' : role === 'status' ? 'polite' : ''), atomic: props.atomic, relevant: props.relevant });
      }
      const nameCounts = {};
      controls.forEach((c) => { if (c.role !== 'textbox' && c.role !== 'searchbox') nameCounts[c.name] = (nameCounts[c.name] || 0) + 1; });
      const duplicates = Object.entries(nameCounts).filter(([, n]) => n > 1).map(([name, count]) => ({ name, count }));
      return { controls, unnamed, invalid, landmarks, headings, images, listitems, liveNodes, duplicates };
    };

    const liveSnapshotExpr = `(() => Array.from(document.querySelectorAll('[aria-live],[role="status"],[role="alert"],[role="log"]')).map((el) => {
      const s = getComputedStyle(el); const r = el.getBoundingClientRect();
      return { id: el.id || '', cls: typeof el.className === 'string' ? el.className : '', role: el.getAttribute('role') || '', live: el.getAttribute('aria-live') || '', atomic: el.getAttribute('aria-atomic') || '', text: el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 220), opacity: s.opacity, display: s.display, visibility: s.visibility, hiddenAttr: !!el.closest('[hidden]'), rect: { w: Math.round(r.width), h: Math.round(r.height) } };
    }))()`;
    const stagesExpr = `(() => Array.from(document.querySelectorAll('#stages .stage')).map((li) => ({ cls: li.className, text: li.textContent.trim().replace(/\\s+/g, ' '), title: li.title || '', ariaCurrent: li.getAttribute('aria-current'), ariaLabel: li.getAttribute('aria-label'), ariaDescribedby: li.getAttribute('aria-describedby') })))()`;
    const tablesExpr = (sel) => `(() => Array.from(document.querySelectorAll(${JSON.stringify(sel + ' table')})).map((t) => ({ cls: t.className || '', caption: t.querySelector('caption')?.textContent.trim() || '', ariaLabel: t.getAttribute('aria-label') || '', wrapperLabel: t.closest('[role="region"]')?.getAttribute('aria-label') || '', ths: Array.from(t.querySelectorAll('th')).map((th) => ({ text: th.textContent.trim().slice(0, 16), scope: th.getAttribute('scope') || '' })).slice(0, 10) })))()`;
    const svgsExpr = (sel) => `(() => Array.from(document.querySelectorAll(${JSON.stringify(sel + ' svg')})).map((s) => ({ role: s.getAttribute('role') || '', label: s.getAttribute('aria-label') || '', title: s.querySelector('title')?.textContent || '', desc: s.querySelector('desc')?.textContent || '', ariaHidden: s.getAttribute('aria-hidden'), focusable: s.getAttribute('focusable'), parentHidden: !!s.closest('[aria-hidden="true"]') })))()`;
    const buttonsExpr = (sel) => `(() => Array.from(document.querySelectorAll(${JSON.stringify(sel + ' button, ' + sel + ' [role="tab"], ' + sel + ' summary, ' + sel + ' a[href]')})).filter((el) => el.getClientRects().length > 0).map((el) => ({ tag: el.tagName, id: el.id || '', cls: typeof el.className === 'string' ? el.className.slice(0, 32) : '', text: el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 80), label: el.getAttribute('aria-label') || '', disabled: !!el.disabled })))()`;
    const labelInNameExpr = `(() => {
      const norm = (s) => String(s || '').toLowerCase().replace(/[\\s·，。；：、（）()“”"'—–\\-/→←↑↓]/g, '');
      const out = [];
      for (const el of document.querySelectorAll('button,[role="tab"],summary,a[href]')) {
        if (!el.getClientRects().length) continue;
        const label = el.getAttribute('aria-label'); if (!label) continue;
        const primaryNodes = el.querySelectorAll('.we-label,.f-title,.wc-text,.claim-text,.bs-cat,.new-btn-main,.new-btn-sub');
        let vis = '';
        if (primaryNodes.length) vis = Array.from(primaryNodes).map((n) => n.textContent.trim()).join(' ');
        if (!vis) { const clone = el.cloneNode(true); clone.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove()); vis = clone.textContent.trim().replace(/\\s+/g, ' '); }
        if (!vis) continue;
        out.push({ tag: el.tagName, id: el.id || '', cls: typeof el.className === 'string' ? el.className.slice(0, 28) : '', label, visible: vis.slice(0, 100), contained: norm(label).includes(norm(vis)) });
      }
      return out;
    })()`;
    const modalMetaExpr = `(() => { const app = document.getElementById('app'); const m = document.querySelector('.modal'); return { appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden'), modalRole: m?.getAttribute('role') || '', modalLabelledby: m?.getAttribute('aria-labelledby') || '', modalName: m?.querySelector('.modal-head h2')?.textContent.trim() || '' }; })()`;

    await send('Page.enable'); await send('Runtime.enable'); await send('DOM.enable'); await send('Accessibility.enable'); await send('Network.enable'); await send('Log.enable');
    let requests = []; let consoleErrors = []; let pageErrors = []; let logErrors = [];
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); });
    cdp.on('Runtime.exceptionThrown', (p) => { const d = p.exceptionDetails || {}; pageErrors.push(d.exception?.description || d.text || 'exception'); });
    cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) requests.push(p.request.url); });
    cdp.on('Log.entryAdded', (p) => { const e = p.entry || {}; if (e.level === 'error') logErrors.push(`${e.source || ''}: ${e.text || ''}`); });

    const csv = readFileSync(join(root, 'src/data/uci-student-performance/student-mat.csv'), 'utf8');
    for (const vp of VIEWPORTS) {
      requests = []; consoleErrors = []; pageErrors = []; logErrors = [];
      const res = { id: vp.id, viewport: [vp.w, vp.h], states: {}, checks: {}, details: {}, errors: null };
      await send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: false });
      await send('Page.navigate', { url: pathToFileURL(args.html).href });
      await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '初始化');
      await sleep(120);
      try {
        // ---------- 初始空态 ----------
        const initAx = analyzeAx(await fullAx());
        const initLive = await evaluate(liveSnapshotExpr);
        res.states.initial = {
          skipLinks: await evaluate("Array.from(document.querySelectorAll('a[href^=\"#\"],.skip-link')).map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href'), visible: a.getClientRects().length > 0 }))"),
          stages: await evaluate(stagesExpr), progressText: await evaluate("(() => { const e=document.getElementById('progressText'); const s=getComputedStyle(e); return { text:e.textContent.trim(), ariaLive:e.getAttribute('aria-live'), role:e.getAttribute('role') }; })()"),
          statusChip: await evaluate("(() => { const e=document.getElementById('statusChip'); return { text:e.textContent.trim().replace(/\\s+/g,' '), ariaLive:e.getAttribute('aria-live') }; })()"),
          run: await evaluate("(() => { const b=document.getElementById('btnRun'); return { text:b.textContent.trim(), disabled:b.disabled, ariaLabel:b.getAttribute('aria-label') }; })()"),
          pause: await evaluate("(() => { const b=document.getElementById('btnPause'); return { text:b.textContent.trim(), disabled:b.disabled, ariaLabel:b.getAttribute('aria-label'), description:b.getAttribute('aria-describedby') }; })()"),
          step: await evaluate("(() => { const b=document.getElementById('btnStep'); return { text:b.textContent.trim(), disabled:b.disabled, title:b.title, description:b.getAttribute('aria-describedby') }; })()"),
          live: initLive, ax: { unnamed: initAx.unnamed, invalid: initAx.invalid, duplicates: initAx.duplicates, landmarks: initAx.landmarks, liveNodes: initAx.liveNodes, listitems: initAx.listitems },
          labelInName: await evaluate(labelInNameExpr),
          buttons: await evaluate(buttonsExpr('body')),
          toast: await evaluate("(() => { const e=document.getElementById('toast'); const s=getComputedStyle(e); return { text:e.textContent.trim(), opacity:s.opacity, visibility:s.visibility, display:s.display, cls:e.className }; })()")
        };

        // ---------- 启动演示 → 运行中 → 暂停 ----------
        await click('#btnLoadDemo');
        await waitFor("document.getElementById('statusChip').textContent.includes('运行中') || document.getElementById('statusChip').textContent.includes('等你拍板')", '运行中');
        res.states.running = {
          statusChip: await evaluate("document.getElementById('statusChip').textContent.trim().replace(/\\s+/g,' ')"),
          run: await evaluate("(() => { const b=document.getElementById('btnRun'); return { text:b.textContent.trim(), disabled:b.disabled, ariaLabel:b.getAttribute('aria-label'), description:b.getAttribute('aria-describedby') }; })()"),
          pause: await evaluate("(() => { const b=document.getElementById('btnPause'); return { text:b.textContent.trim(), disabled:b.disabled, ariaLabel:b.getAttribute('aria-label'), description:b.getAttribute('aria-describedby') }; })()"),
          step: await evaluate("(() => { const b=document.getElementById('btnStep'); return { text:b.textContent.trim(), disabled:b.disabled, title:b.title }; })()"),
          stages: await evaluate(stagesExpr), live: await evaluate(liveSnapshotExpr),
          axStages: analyzeAx(await fullAx()).listitems.slice(0, 7)
        };
        await click('#btnPause'); await sleep(180);
        res.states.paused = {
          statusChip: await evaluate("document.getElementById('statusChip').textContent.trim().replace(/\\s+/g,' ')"),
          run: await evaluate("(() => { const b=document.getElementById('btnRun'); return { text:b.textContent.trim(), disabled:b.disabled }; })()"),
          pause: await evaluate("(() => { const b=document.getElementById('btnPause'); return { text:b.textContent.trim(), disabled:b.disabled }; })()"),
          step: await evaluate("(() => { const b=document.getElementById('btnStep'); return { text:b.textContent.trim(), disabled:b.disabled }; })()"),
          toast: await evaluate("(() => { const e=document.getElementById('toast'); const s=getComputedStyle(e); return { text:e.textContent.trim(), opacity:s.opacity, cls:e.className }; })()"),
          toastAx: briefAx(await axSubtree('#toast')).slice(0, 4),
          live: await evaluate(liveSnapshotExpr), stages: await evaluate(stagesExpr)
        };

        // ---------- 继续运行 → 人工闸门 ----------
        await click('#btnRun');
        await waitFor("document.getElementById('statusChip').textContent.includes('等你拍板')", '人工闸门');
        await sleep(220);
        const gateAx = analyzeAx(await fullAx());
        const gateLive = await evaluate(liveSnapshotExpr);
        // 展开/收起同步：记录初始，再点击第二张 finding 头
        const findingHeadsBefore = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding-head')).map((b) => ({ id: b.getAttribute('data-toggle-finding'), label: b.getAttribute('aria-label'), expanded: b.getAttribute('aria-expanded'), controls: b.getAttribute('aria-controls'), controlsExists: !!document.getElementById(b.getAttribute('aria-controls')) }))");
        const secondHead = findingHeadsBefore[1]?.id;
        if (secondHead) { await click(`#gateCard .finding-head[data-toggle-finding="${secondHead}"]`); await sleep(120); }
        const findingHeadsAfter = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding-head')).map((b) => ({ id: b.getAttribute('data-toggle-finding'), expanded: b.getAttribute('aria-expanded'), controls: b.getAttribute('aria-controls'), controlsExists: !!document.getElementById(b.getAttribute('aria-controls')), bodyVisible: (() => { const x=document.getElementById(b.getAttribute('aria-controls')); return !!(x && x.getClientRects().length); })() }))");
        res.states.gate = {
          statusChip: await evaluate("document.getElementById('statusChip').textContent.trim().replace(/\\s+/g,' ')"),
          gateRail: await evaluate("(() => { const e=document.getElementById('gateRail'); return { text:e.textContent.trim().replace(/\\s+/g,' '), title:e.title, ariaDescription:e.getAttribute('aria-description'), ariaLive:e.getAttribute('aria-live'), innerHTML:e.innerHTML.slice(0, 140) }; })()"),
          gateRailAx: briefAx(await axSubtree('#gateRail')).slice(0, 3),
          gateAnnouncement: await evaluate("(() => { const e=document.getElementById('gateAnnouncement'); return { text:e.textContent.trim(), role:e.getAttribute('role'), live:e.getAttribute('aria-live') }; })()"),
          alertSlot: await evaluate("document.getElementById('alertSlot').textContent.trim().replace(/\\s+/g,' ')"),
          live: gateLive,
          stages: await evaluate(stagesExpr),
          axStages: gateAx.listitems.filter((x) => /^\d\d /.test(x.name || '') || /审稿|定稿/.test(x.name || '')).slice(0, 8),
          progressText: await evaluate("(() => { const e=document.getElementById('progressText'); return { text:e.textContent.trim(), ariaLive:e.getAttribute('aria-live'), role:e.getAttribute('role') }; })()"),
          findingHeads: { before: findingHeadsBefore, after: findingHeadsAfter },
          decisionButtons: await evaluate("Array.from(document.querySelectorAll('#gateCard [data-gate-action]')).map((b) => ({ action: b.getAttribute('data-gate-action'), finding: b.getAttribute('data-finding'), label: b.getAttribute('aria-label') || '', text: b.textContent.trim() }))"),
          decisionItems: await evaluate("Array.from(document.querySelectorAll('#gateCard .gate-decision-item')).map((el) => ({ label: el.getAttribute('aria-label') || '', describedby: el.getAttribute('aria-describedby') || '', descExists: !!document.getElementById(el.getAttribute('aria-describedby')), descText: (document.getElementById(el.getAttribute('aria-describedby'))?.textContent || '').trim().slice(0, 80) }))"),
          overrideCallout: await evaluate("(() => { const el=document.querySelector('#gateCard .override-callout'); return el ? el.textContent.trim().replace(/\\s+/g,' ').slice(0,120) : ''; })()"),
          ax: { unnamed: gateAx.unnamed, invalid: gateAx.invalid, duplicates: gateAx.duplicates, landmarks: gateAx.landmarks, liveNodes: gateAx.liveNodes },
          labelInName: await evaluate(labelInNameExpr),
          tables: await evaluate(tablesExpr('#stream')),
          buttons: await evaluate(buttonsExpr('#gateCard')),
          // statusChip 在无关交互时是否被重写
          statusChipMutation: await evaluate(`(async () => {
            const t = document.getElementById('statusChip'); const muts = [];
            const mo = new MutationObserver((ms) => { for (const m of ms) muts.push({ type: m.type, text: t.textContent.trim().replace(/\\s+/g, ' ') }); });
            mo.observe(t, { childList: true, subtree: true, characterData: true });
            const h = document.querySelector('#gateCard .finding-head'); if (h) h.click();
            await new Promise((r) => setTimeout(r, 160)); mo.disconnect(); return muts;
          })()`)
        };
        // 打开闸门表单检查 override 语义（只打开不确认，随后取消）
        const ignoreBtn = await evaluate("(() => { const b=document.querySelector('#gateCard [data-gate-action=\"ignore\"]'); if (!b) return null; const f=b.getAttribute('data-finding'); b.click(); return f; })()");
        if (ignoreBtn) {
          await sleep(140);
          res.states.gate.overrideForm = await evaluate("(() => { const form=document.getElementById('gateForm'); const txt=document.getElementById('gateText'); const hint=document.getElementById('gateHint'); return { exists: !!form, label: form?.querySelector('label')?.textContent.trim().replace(/\\s+/g,' ') || '', hint: hint?.textContent.trim().replace(/\\s+/g,' ') || '', textDescribedby: txt?.getAttribute('aria-describedby') || '', confirmDisabled: !!document.getElementById('gateConfirm')?.disabled }; })()");
          const cancel = await evaluate("(() => { const b=document.querySelector('#gateCard [data-gate-cancel]'); if (!b) return false; b.click(); return true; })()");
          if (cancel) await sleep(100);
        }

        // 接受全部 blocker → 可定稿
        for (let guard = 0; guard < 6; guard++) {
          const open = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding[data-severity=\"blocker\"][data-status=\"open\"]')).map((f) => f.getAttribute('data-finding'))");
          if (!open.length) break;
          const id = open[0];
          const hasBody = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${id}"] .finding-body'))`);
          if (!hasBody) { await click(`#gateCard .finding-head[data-toggle-finding="${id}"]`); await sleep(70); }
          await click(`#gateCard [data-gate-action="accept"][data-finding="${id}"]`);
          await waitFor(`document.querySelector('.finding[data-finding="${id}"]')?.getAttribute('data-status') === 'resolved'`, '接受 ' + id);
          await sleep(110);
        }
        await waitFor("document.getElementById('statusChip').textContent.includes('可定稿')", '可定稿');
        await sleep(160);
        const readyAx = analyzeAx(await fullAx());
        res.states.ready = {
          statusChip: await evaluate("document.getElementById('statusChip').textContent.trim().replace(/\\s+/g,' ')"),
          alertSlot: await evaluate("document.getElementById('alertSlot').textContent.trim().replace(/\\s+/g,' ')"),
          gateAnnouncement: await evaluate("document.getElementById('gateAnnouncement').textContent.trim()"),
          gateRail: await evaluate("document.getElementById('gateRail').textContent.trim().replace(/\\s+/g,' ')"),
          live: await evaluate(liveSnapshotExpr),
          stages: await evaluate(stagesExpr),
          progressText: await evaluate("document.getElementById('progressText').textContent.trim()"),
          run: await evaluate("(() => { const b=document.getElementById('btnRun'); return { text:b.textContent.trim(), disabled:b.disabled }; })()"),
          pause: await evaluate("(() => { const b=document.getElementById('btnPause'); return { text:b.textContent.trim(), disabled:b.disabled, ariaLabel:b.getAttribute('aria-label'), description:b.getAttribute('aria-describedby') }; })()"),
          step: await evaluate("(() => { const b=document.getElementById('btnStep'); return { text:b.textContent.trim(), disabled:b.disabled, title:b.title, description:b.getAttribute('aria-describedby') }; })()"),
          ax: { unnamed: readyAx.unnamed, invalid: readyAx.invalid, duplicates: readyAx.duplicates, landmarks: readyAx.landmarks, liveNodes: readyAx.liveNodes }
        };

        // ---------- 导出预览弹窗 ----------
        await click('#btnRun');
        await waitFor("!document.getElementById('exportModal').hidden", '导出弹窗');
        await sleep(160);
        const exportAx = analyzeAx(await fullAx());
        res.states.export = {
          modal: await evaluate(modalMetaExpr),
          live: await evaluate(liveSnapshotExpr),
          tables: await evaluate(tablesExpr('#exportModal')),
          svgs: await evaluate(svgsExpr('#exportModal')),
          svgAx: briefAx(await axSubtree('#exportModal svg[role="img"]')).slice(0, 2),
          details: await evaluate("Array.from(document.querySelectorAll('#exportModal details summary')).map((s) => s.textContent.trim().slice(0, 30))"),
          preLabel: await evaluate("(() => { const p=document.getElementById('exportPreview'); return p ? { ariaLabel:p.getAttribute('aria-label'), tabindex:p.getAttribute('tabindex'), textLen:p.textContent.length } : null; })()"),
          ax: { unnamed: exportAx.unnamed, invalid: exportAx.invalid, duplicates: exportAx.duplicates, landmarks: exportAx.landmarks, images: exportAx.images, liveNodes: exportAx.liveNodes },
          labelInName: await evaluate(labelInNameExpr),
          buttons: await evaluate(buttonsExpr('#exportModal'))
        };
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('exportModal').hidden", '关闭导出弹窗'); await sleep(120);
        res.states.afterExport = {
          toast: await evaluate("(() => { const e=document.getElementById('toast'); const s=getComputedStyle(e); return { text:e.textContent.trim(), opacity:s.opacity, cls:e.className }; })()"),
          alertSlot: await evaluate("document.getElementById('alertSlot').textContent.trim().replace(/\\s+/g,' ')"),
          live: await evaluate(liveSnapshotExpr)
        };

        // ---------- 工作台四标签 + tablist/子视图/resizer ----------
        await click('#btnWbToggle');
        await waitFor("(() => { const w=document.getElementById('workbench'); if (getComputedStyle(w).display === 'none' || w.getAttribute('inert') !== null) return false; const r=w.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1; })()", '打开工作台');
        await sleep(160);
        const wbTabs = await evaluate("Array.from(document.querySelectorAll('#wbTabs .wb-tab')).map((b) => ({ id: b.id, text: b.textContent.trim().replace(/\\s+/g,' '), role: b.getAttribute('role'), selected: b.getAttribute('aria-selected'), controls: b.getAttribute('aria-controls'), tabindex: b.getAttribute('tabindex') }))");
        const wbPanel = await evaluate("(() => { const p=document.getElementById('wbPanel'); return { role:p.getAttribute('role'), labelledby:p.getAttribute('aria-labelledby'), label:p.getAttribute('aria-label') }; })()");
        const selectedTabId = wbTabs.find((t) => t.selected === 'true')?.id;
        await evaluate("document.getElementById('btnWbClose').focus()");
        await press('Tab', 'Tab', 9); await sleep(80);
        const wbTabFromClose = await evaluate("({ activeId: document.activeElement?.id || '', activeIsUnselectedTab: !!document.activeElement?.classList?.contains('wb-tab') && document.activeElement.getAttribute('aria-selected') !== 'true', selectedId: document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]')?.id || '' })");
        let tabKeys = null;
        if (selectedTabId) {
          await evaluate(`document.getElementById(${JSON.stringify(selectedTabId)}).focus()`);
          await press('ArrowRight', 'ArrowRight', 39); await sleep(90);
          const afterRight = await evaluate("({ active: document.activeElement.id, selected: Array.from(document.querySelectorAll('#wbTabs .wb-tab')).find((b) => b.getAttribute('aria-selected') === 'true')?.id, tabindexes: Array.from(document.querySelectorAll('#wbTabs .wb-tab')).map((b) => b.getAttribute('tabindex')) })");
          await press('Home', 'Home', 36); await sleep(70);
          const afterHome = await evaluate("({ active: document.activeElement.id, selected: Array.from(document.querySelectorAll('#wbTabs .wb-tab')).find((b) => b.getAttribute('aria-selected') === 'true')?.id })");
          await press('End', 'End', 35); await sleep(70);
          const afterEnd = await evaluate("({ active: document.activeElement.id, selected: Array.from(document.querySelectorAll('#wbTabs .wb-tab')).find((b) => b.getAttribute('aria-selected') === 'true')?.id })");
          tabKeys = { afterRight, afterHome, afterEnd };
        }
        // resizer
        const resizerBase = await evaluate("(() => { const r=document.getElementById('wbResizer'); const w=document.getElementById('workbench'); const s=getComputedStyle(r); return { role:r.getAttribute('role'), now:r.getAttribute('aria-valuenow'), min:r.getAttribute('aria-valuemin'), max:r.getAttribute('aria-valuemax'), valueText:r.getAttribute('aria-valuetext'), label:r.getAttribute('aria-label'), tabindex:r.getAttribute('tabindex'), display:s.display, visibility:s.visibility, inert:!!r.closest('[inert]'), wbWidth:Math.round(w.getBoundingClientRect().width) }; })()");
        let resizerKeys = null;
        if (resizerBase.display !== 'none' && resizerBase.visibility !== 'hidden') {
          await evaluate("document.getElementById('wbResizer').focus()");
          const read = () => evaluate("(() => { const r=document.getElementById('wbResizer'); return { now:Number(r.getAttribute('aria-valuenow')), wbWidth:Math.round(document.getElementById('workbench').getBoundingClientRect().width), valueText:r.getAttribute('aria-valuetext') }; })()");
          await press('ArrowLeft', 'ArrowLeft', 37); await sleep(280); const afterLeft = await read();
          await press('Home', 'Home', 36); await sleep(280); const afterHome = await read();
          await press('End', 'End', 35); await sleep(280); const afterEnd = await read();
          await press('Enter', 'Enter', 13, '\r'); await sleep(280); const afterEnter = await read();
          resizerKeys = { afterLeft, afterHome, afterEnd, afterEnter };
        }
        const resizerAx = briefAx(await axSubtree('#wbResizer')).slice(0, 2);
        // artifacts tab
        await click('#wbtab-artifacts'); await sleep(140);
        const artifactRows = await evaluate("Array.from(document.querySelectorAll('#wbPanel .artifact-row')).map((b) => ({ key: b.getAttribute('data-artifact'), text: b.textContent.trim().replace(/\\s+/g,' ').slice(0, 70), pressed: b.getAttribute('aria-pressed'), disabled: b.disabled }))");
        const dossierRow = await evaluate("(() => { const b=document.querySelector('#wbPanel .artifact-row[data-artifact=\"dossier\"]'); return b && !b.disabled ? 'ok' : 'no'; })()");
        if (dossierRow === 'ok') { await click('#wbPanel .artifact-row[data-artifact="dossier"]'); await sleep(160); }
        const wbArtifacts = {
          rows: artifactRows,
          tables: await evaluate(tablesExpr('#wbPanel')),
          svgs: await evaluate(svgsExpr('#wbPanel')),
          headings: await evaluate("Array.from(document.querySelectorAll('#workbench h1,#workbench h2,#workbench h3,#workbench h4,#workbench h5,#workbench h6')).filter((e) => e.getClientRects().length > 0).map((e) => e.tagName + ':' + e.textContent.trim().replace(/\\s+/g,' ').slice(0, 24))")
        };
        // evidence tab
        await click('#wbtab-evidence'); await sleep(160);
        const subTabs = await evaluate("Array.from(document.querySelectorAll('#wbPanel .sub-tab')).map((b) => ({ text: b.textContent.trim().replace(/\\s+/g,' '), role: b.getAttribute('role'), selected: b.getAttribute('aria-selected'), controls: b.getAttribute('aria-controls'), tabindex: b.getAttribute('tabindex'), disabled: b.disabled }))");
        let subKeys = null;
        if (subTabs.length) {
          await evaluate("document.querySelector('#wbPanel .sub-tab').focus()");
          await press('ArrowRight', 'ArrowRight', 39); await sleep(90);
          subKeys = await evaluate("({ activeText: document.activeElement.textContent.trim().replace(/\\s+/g,' '), selected: Array.from(document.querySelectorAll('#wbPanel .sub-tab')).find((b) => b.getAttribute('aria-selected') === 'true')?.textContent.trim().replace(/\\s+/g,' '), tabindexes: Array.from(document.querySelectorAll('#wbPanel .sub-tab')).map((b) => b.getAttribute('tabindex')), tabpanelCount: document.querySelectorAll('#wbPanel [role=\"tabpanel\"]').length })");
        }
        const claimsTab = await evaluate("(() => { const b=document.querySelector('#wbPanel .sub-tab[data-evidence-sub=\"claims\"]'); return b && !b.disabled ? 'ok' : 'no'; })()");
        if (claimsTab === 'ok') { await click('#wbPanel .sub-tab[data-evidence-sub="claims"]'); await sleep(160); }
        const claimButtons = await evaluate("Array.from(document.querySelectorAll('#wbPanel .wb-claim')).map((b) => ({ label: b.getAttribute('aria-label') || '', pressed: b.getAttribute('aria-pressed'), len: (b.getAttribute('aria-label') || '').length }))");
        const wbEvidence = { subTabs, subKeys, tabpanelCount: subKeys?.tabpanelCount ?? await evaluate("document.querySelectorAll('#wbPanel [role=\"tabpanel\"]').length"), claimsCount: claimButtons.length, claimSample: claimButtons.slice(0, 3), maxClaimNameLen: claimButtons.reduce((m, c) => Math.max(m, c.len), 0), buttons: await evaluate(buttonsExpr('#wbPanel')) };
        // gate tab
        await click('#wbtab-gate'); await sleep(140);
        const wbGateButtons = await evaluate(buttonsExpr('#wbPanel'));
        const wbGate = { buttons: wbGateButtons, buttonNames: wbGateButtons.map((b) => b.label || b.text), duplicates: (() => { const m = {}; wbGateButtons.forEach((b) => { const k = b.label || b.text; m[k] = (m[k] || 0) + 1; }); return Object.entries(m).filter(([, n]) => n > 1).map(([name, count]) => ({ name, count })); })() };
        // trace tab
        await click('#wbtab-trace'); await sleep(140);
        const wbTrace = await evaluate("(() => { const p=document.getElementById('wbPanel'); return { textSample: p.textContent.trim().replace(/\\s+/g,' ').slice(0, 160), buttons: Array.from(p.querySelectorAll('button')).map((b) => ({ text: b.textContent.trim().replace(/\\s+/g,' ').slice(0, 40), label: b.getAttribute('aria-label') || '' })), listItems: p.querySelectorAll('li').length, rows: p.querySelectorAll('[class*=\"trace\"]').length }; })()");
        const wbAxAll = analyzeAx(await fullAx());
        res.states.workbench = {
          tabs: wbTabs, panel: wbPanel, tabKeys, wbTabFromClose, resizer: { base: resizerBase, keys: resizerKeys, ax: resizerAx },
          artifacts: wbArtifacts, evidence: wbEvidence, gate: wbGate, trace: wbTrace,
          ax: { unnamed: wbAxAll.unnamed, invalid: wbAxAll.invalid, duplicates: wbAxAll.duplicates, landmarks: wbAxAll.landmarks },
          labelInName: await evaluate(labelInNameExpr)
        };
        await click('#btnWbClose'); await sleep(120);

        // ---------- 快速画像弹窗 ----------
        await send('Page.navigate', { url: pathToFileURL(args.html).href });
        await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '快速画像初始化');
        await sleep(110);
        await evaluate("document.getElementById('btnQuickProfile').focus()");
        await press('Enter', 'Enter', 13, '\r');
        await waitFor("!document.getElementById('newModal').hidden", '快速画像弹窗');
        await sleep(120);
        await click('#newSubmit'); await sleep(160);
        const quickError = await evaluate("(() => { const e=document.querySelector('#newModal .form-error'); const c=document.getElementById('newCsv'); const q=document.getElementById('newQuestion'); return { text:e?.textContent.trim() || '', role:e?.getAttribute('role') || '', csvInvalid:c?.getAttribute('aria-invalid'), csvDescribedby:c?.getAttribute('aria-describedby'), qInvalid:q?.getAttribute('aria-invalid'), qDescribedby:q?.getAttribute('aria-describedby'), errorId:e?.id || '' }; })()");
        await evaluate(`(() => { const c = document.getElementById('newCsv'); c.focus(); c.value = ${JSON.stringify(csv)}; c.dispatchEvent(new Event('input', { bubbles: true })); const q = document.getElementById('newQuestion'); if (q) q.value = 'T-22A 读屏器语义走查'; })()`);
        await evaluate("document.getElementById('newSubmit').focus()");
        await press('Enter', 'Enter', 13, '\r');
        await waitFor("Boolean(document.querySelector('#localResult .quick-profile-extras'))", '快速画像结果');
        await sleep(180);
        const quickAx = analyzeAx(await fullAx());
        res.states.quick = {
          modal: await evaluate(modalMetaExpr),
          resultTitleAx: briefAx(await axSubtree('#localResultTitle')).slice(0, 2),
          error: quickError,
          tables: await evaluate(tablesExpr('#newModal')),
          svgs: await evaluate(svgsExpr('#newModal')),
          svgAx: briefAx(await axSubtree('#newModal svg[role="img"]')).slice(0, 2),
          extras: await evaluate("(() => { const p=document.querySelector('#localResult .quick-profile-extras'); return { tables: p ? p.querySelectorAll('table').length : 0, details: p ? Array.from(p.querySelectorAll('details')).map((d) => d.querySelector('summary')?.textContent.trim().slice(0, 30)) : [], textLen: p ? p.textContent.length : 0 }; })()"),
          downloadButtons: await evaluate("Array.from(document.querySelectorAll('#newModal [data-profile-download]')).map((b) => ({ text: b.textContent.trim().replace(/\\s+/g,' '), label: b.getAttribute('aria-label') || '' }))"),
          live: await evaluate(liveSnapshotExpr),
          ax: { unnamed: quickAx.unnamed, invalid: quickAx.invalid, duplicates: quickAx.duplicates, landmarks: quickAx.landmarks, images: quickAx.images, liveNodes: quickAx.liveNodes },
          labelInName: await evaluate(labelInNameExpr),
          buttons: await evaluate(buttonsExpr('#newModal'))
        };
        await press('Escape', 'Escape', 27); await waitFor("document.getElementById('newModal').hidden", '关闭快速画像'); await sleep(120);

        // ---------- toast 隐藏态 / 重复同文案（仅 1440 做完整等待） ----------
        if (vp.w === 1440) {
          await evaluate("const q=document.getElementById('questionInput'); q.value=''; q.dispatchEvent(new Event('input',{bubbles:true}));");
          await click('#btnStep'); await sleep(220);
          const shown = await evaluate("(() => { const e=document.getElementById('toast'); const s=getComputedStyle(e); return { text:e.textContent.trim(), opacity:s.opacity, cls:e.className }; })()");
          const shownAx = briefAx(await axSubtree('#toast')).slice(0, 3);
          await evaluate("window.__t22ToastMuts=[]; const t=document.getElementById('toast'); window.__t22ToastMo=new MutationObserver((ms)=>{ for (const m of ms) window.__t22ToastMuts.push({ type:m.type, added:m.addedNodes.length, removed:m.removedNodes.length }); }); window.__t22ToastMo.observe(t,{childList:true,subtree:true,characterData:true});");
          await click('#btnStep'); await sleep(90); await click('#btnStep'); await sleep(140);
          const repeatMutations = await evaluate("window.__t22ToastMuts");
          await sleep(3000);
          const hidden = await evaluate("(() => { const e=document.getElementById('toast'); const s=getComputedStyle(e); return { text:e.textContent.trim(), opacity:s.opacity, cls:e.className, display:s.display, visibility:s.visibility }; })()");
          const hiddenAx = briefAx(await axSubtree('#toast')).slice(0, 4);
          report.toastHidden = { shown, shownAx, repeatMutations, hidden, hiddenAx };
        }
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

// ======================= 检查汇总 =======================
function evaluateAll(mdAudit, chromeRep) {
  const checks = {};
  const vps = Object.values(chromeRep.viewports).filter((v) => !v.error);
  const four = vps.length === 4;
  const all = (fn) => four && vps.every(fn);
  const C = (name, val) => { checks[name] = !!val; };

  // E: Markdown
  C('mdHeadingNoDownwardSkip', mdAudit.checks.mdHeadingNoDownwardSkip);
  C('mdSingleH1', mdAudit.checks.mdSingleH1);
  C('mdNoDuplicateHeadings', mdAudit.checks.mdNoDuplicateHeadings);
  C('mdDraftEmbeddedAsH1', mdAudit.checks.mdDraftEmbeddedAsH1);
  C('mdTablesWellFormed', mdAudit.checks.mdTablesWellFormed);
  C('mdChartsAltText', mdAudit.checks.mdChartsAltText);
  C('mdChartsHaveDataTable', mdAudit.checks.mdChartsHaveDataTable);
  C('mdNoInvalidTokens', mdAudit.checks.mdNoInvalidTokens);
  C('mdPValueNotation', mdAudit.checks.mdPValueNotation);

  // A: 名称/描述
  C('a11yInteractiveNamesNonEmpty', all((v) => ['initial', 'gate', 'export', 'quick', 'workbench'].every((s) => (v.states[s]?.ax?.unnamed || []).length === 0)));
  C('a11yNamesNoInvalidTokensOrArrows', all((v) => ['initial', 'gate', 'export', 'quick', 'workbench'].every((s) => (v.states[s]?.ax?.invalid || []).length === 0)));
  const labelFails = [];
  for (const v of vps) for (const s of ['initial', 'gate', 'export', 'workbench', 'quick']) {
    for (const x of (v.states[s]?.labelInName || [])) if (!x.contained) labelFails.push({ vp: v.id, state: s, ...x });
  }
  C('a11yLabelInName', labelFails.length === 0);
  const dupControls = [];
  for (const v of vps) for (const s of ['initial', 'gate', 'export', 'workbench', 'quick']) {
    for (const d of (v.states[s]?.ax?.duplicates || [])) dupControls.push({ vp: v.id, state: s, ...d });
  }
  C('a11ySameNameControlsDistinguishable', dupControls.length === 0);
  const gateDup = vps.map((v) => ({ id: v.id, dup: v.states.workbench?.gate?.duplicates || [] }));
  C('a11yWorkbenchGateButtonsDistinguishable', four && gateDup.every((x) => x.dup.length === 0));
  const longNames = [];
  for (const v of vps) {
    const maxLen = v.states.workbench?.evidence?.maxClaimNameLen || 0;
    if (maxLen > 160) longNames.push({ vp: v.id, maxLen });
  }
  C('a11yClaimNamesConcise', longNames.length === 0);

  // B: 角色与状态
  C('wbTabsAriaStateAndPanel', all((v) => {
    const t = v.states.workbench?.tabs || []; const p = v.states.workbench?.panel || {};
    const sel = t.filter((x) => x.selected === 'true');
    return t.length === 4 && sel.length === 1 && t.every((x) => x.role === 'tab' && x.controls === 'wbPanel') && p.role === 'tabpanel' && p.labelledby === sel[0].id;
  }));
  C('wbTabsRovingTabindex', all((v) => { const t = v.states.workbench?.tabs || []; return t.length === 4 && t.every((x) => (x.selected === 'true' ? x.tabindex === '0' : x.tabindex === '-1')); }));
  C('wbTabsArrowHomeEndKeys', all((v) => {
    const k = v.states.workbench?.tabKeys; if (!k) return false;
    return k.afterRight.selected !== (v.states.workbench.tabs.find((t) => t.selected === 'true')?.id) && k.afterHome.selected === 'wbtab-artifacts' && k.afterEnd.selected === 'wbtab-trace' && k.afterRight.active === k.afterRight.selected;
  }));
  const wbTabFromCloseFails = vps.filter((v) => v.states.workbench?.wbTabFromClose && (v.states.workbench.wbTabFromClose.activeIsUnselectedTab || v.states.workbench.wbTabFromClose.activeId !== v.states.workbench.wbTabFromClose.selectedId)).map((v) => ({ vp: v.id, ...v.states.workbench.wbTabFromClose }));
  C('wbTabFromCloseSkipsUnselectedTabs', four && wbTabFromCloseFails.length === 0);
  C('subTabsFullTabPattern', all((v) => {
    const e = v.states.workbench?.evidence; if (!e) return false;
    return e.subTabs.length === 2 && e.subTabs.every((t) => t.controls && t.tabindex === (t.selected === 'true' ? '0' : '-1')) && e.tabpanelCount > 0 && e.subKeys && e.subKeys.selected !== (e.subTabs.find((t) => t.selected === 'true')?.text) && e.subKeys.activeText === e.subKeys.selected;
  }));
  C('stagesExposeStatus', all((v) => {
    for (const s of ['initial', 'gate']) {
      const stages = v.states[s]?.stages || [];
      if (stages.length !== 7) return false;
      if (!stages.every((x) => x.ariaCurrent || /完成|当前|运行中|等待|待运行|已定稿/.test((x.ariaLabel || '') + ' ' + x.title))) return false;
    }
    return true;
  }));
  C('stageListAxHasStatus', all((v) => {
    const li = v.states.gate?.axStages || [];
    return li.length > 0 && li.some((x) => /等待|当前|完成/.test((x.name || '') + ' ' + (x.description || '')));
  }));
  C('gateFindingExpandedSync', all((v) => {
    const f = v.states.gate?.findingHeads; if (!f) return false;
    const beforeOk = f.before.length === 5 && f.before.every((b) => b.controls && (b.expanded === 'true' ? b.controlsExists : true));
    const changed = f.after.some((a) => { const b = f.before.find((x) => x.id === a.id); return b && b.expanded !== a.expanded && a.expanded === 'true' && a.controlsExists && a.bodyVisible; });
    return beforeOk && changed && f.after.every((a) => a.expanded === 'true' ? (a.controlsExists && a.bodyVisible) : true);
  }));
  const findingHeadLabels = vps.map((v) => (v.states.gate?.findingHeads?.before || []).map((x) => x.label));
  const findingHeadDup = findingHeadLabels.some((labels) => labels.some((l) => { const m = l.match(/阻断/g); return m && m.length > 1; }));
  C('a11yFindingHeadNameNoDuplicateSeverity', !findingHeadDup);
  C('gateDecisionButtonNames', all((v) => {
    const btns = v.states.gate?.decisionButtons || [];
    if (btns.length !== 9) return false;
    return btns.every((b) => /clm-\d+/.test(b.label) && /(阻断|建议|提示)/.test(b.label) && /(待处理|已处理|已解决|人工覆盖)/.test(b.label)) &&
      btns.filter((b) => b.action === 'ignore').every((b) => /人工覆盖|不算系统通过/.test(b.label));
  }));
  C('gateOverrideWordingInFormAndCallout', all((v) => {
    const g = v.states.gate; if (!g) return false;
    return /人工覆盖，不算系统通过/.test(g.overrideCallout || '') && (!g.overrideForm || (/人工覆盖，不算系统通过/.test(g.overrideForm.label + ' ' + g.overrideForm.hint) && g.overrideForm.textDescribedby === 'gateHint'));
  }));
  C('resizerSemanticsAndKeys', all((v) => {
    const r = v.states.workbench?.resizer; if (!r) return false;
    const base = r.base;
    if (base.display === 'none' || base.visibility === 'hidden') return v.viewport[0] <= 1023;
    if (base.role !== 'separator' || base.min !== '300' || base.max !== '560' || base.label !== '调整工作台宽度' || base.tabindex !== '0') return false;
    const k = r.keys; if (!k) return false;
    const sync = (x) => Math.abs(x.now - x.wbWidth) <= 2;
    return !!base.valueText && k.afterLeft.now === base.wbWidth - 16 && sync(k.afterLeft) && k.afterHome.now === 300 && sync(k.afterHome) && k.afterEnd.now === 560 && sync(k.afterEnd) && k.afterEnter.now === 348 && sync(k.afterEnter);
  }));
  C('runPauseContinueStateNames', all((v) => {
    const run = v.states.paused?.run || {}; const pause = v.states.paused?.pause || {};
    return run.text === '继续' && run.disabled === false && pause.text === '已暂停' && pause.disabled === true && /已暂停/.test(v.states.paused?.statusChip || '') &&
      v.states.ready?.run?.text === '定稿并导出' && v.states.ready?.run?.disabled === false;
  }));
  const disabledNoReason = [];
  for (const v of vps) for (const s of ['initial', 'running', 'paused', 'gate', 'ready']) {
    for (const b of (v.states[s]?.buttons || [])) {
      if (b.disabled && !/运行中|等待人工|已暂停|暂不能/.test(b.text + ' ' + b.label) && b.id !== 'newSubmit') disabledNoReason.push({ vp: v.id, state: s, id: b.id, text: b.text, label: b.label });
    }
  }
  // 仅统计主控制按钮的禁用原因（从显式快照收集）
  const disabledControls = [];
  for (const v of vps) {
    for (const s of ['initial', 'running', 'paused', 'ready']) {
      for (const key of ['run', 'pause', 'step']) {
        const b = v.states[s]?.[key]; if (b && b.disabled) disabledControls.push({ vp: v.id, state: s, control: key, text: b.text, label: b.ariaLabel || b.title || '' });
      }
    }
  }
  C('disabledControlsExposeReason', disabledControls.every((x) => /运行中|等待人工|已暂停|不可|原因|说明/.test(x.text + ' ' + x.label)));

  // C: 动态播报
  const chipTexts = vps.map((v) => ({ id: v.id, initial: v.states.initial?.statusChip?.text, running: v.states.running?.statusChip, paused: v.states.paused?.statusChip, gate: v.states.gate?.statusChip, ready: v.states.ready?.statusChip }));
  C('liveStatusChipAccurate', four && chipTexts.every((c) => c.initial === '待运行' && /运行中 · 阶段/.test(c.running || '') && /已暂停 · 阶段/.test(c.paused || '') && /等你拍板 · 3 项/.test(c.gate || '') && /可定稿 · 阻断已解除/.test(c.ready || '')));
  C('liveProgressTextIsLive', all((v) => {
    const p = v.states.gate?.progressText || v.states.initial?.progressText || {};
    return !!p.ariaLive && p.ariaLive !== 'off' || !!p.role;
  }));
  const gateLive = vps.map((v) => ({ id: v.id, rail: v.states.gate?.gateRail?.text, ann: v.states.gate?.gateAnnouncement?.text, alert: v.states.gate?.alertSlot, live: v.states.gate?.live }));
  const gateDupLive = gateLive.some((g) => {
    const liveTexts = (g.live || []).filter((x) => (x.role === 'alert' || x.role === 'status' || (x.live && x.live !== 'off')) && x.text).map((x) => x.text);
    return liveTexts.filter((t) => /审稿拦下|阻断项待你拍板|处理前不能定稿/.test(t)).length > 1;
  });
  C('liveGateNoDuplicateAnnouncements', !gateDupLive);
  C('liveGateAnnouncementNotStale', all((v) => { const t = v.states.ready?.gateAnnouncement || ''; return !/审稿拦下 3 处/.test(t); }));
  const afterExportDup = vps.some((v) => {
    const live = v.states.afterExport?.live || [];
    return live.filter((l) => l.role === 'status' && /研究档案已生成/.test(l.text || '')).length > 1;
  });
  C('liveDoneNoDuplicateAnnouncements', !afterExportDup);
  const th = chromeRep.toastHidden;
  C('liveToastHiddenNotExposedToAx', !!(th && th.hidden && th.hidden.opacity === '0' && !(th.hiddenAx || []).some((n) => !n.ignored && n.role === 'status')) && !(th.hiddenAx || []).some((n) => !n.ignored && n.role === 'StaticText' && n.name === th.hidden.text));
  C('liveToastRepeatMutatesDom', !!(th && Array.isArray(th.repeatMutations) && th.repeatMutations.length > 0));
  C('liveRegionsTextConcise', four && gateLive.every((g) => (g.ann || '').length <= 80 && (g.rail || '').length <= 80 && (g.alert || '').length <= 100));

  // D: 结构语义
  const tableAudit = vps.map((v) => ({ id: v.id, gate: v.states.gate?.tables || [], export: v.states.export?.tables || [], quick: v.states.quick?.tables || [], wb: v.states.workbench?.artifacts?.tables || [] }));
  const tableBad = [];
  for (const t of tableAudit) for (const [where, arr] of Object.entries({ gate: t.gate, export: t.export, quick: t.quick, wb: t.wb })) {
    for (const x of arr) {
      const hasName = !!(x.caption || x.ariaLabel);
      const thOk = x.ths.length > 0 && x.ths.every((h) => h.scope === 'col' || h.scope === 'row');
      if (!hasName || !thOk) tableBad.push({ vp: t.id, where, cls: x.cls, hasName, thOk, sampleTh: x.ths.slice(0, 3) });
    }
  }
  C('tablesCaptionAndScope', tableBad.length === 0);
  const chartAudit = vps.map((v) => ({ id: v.id, export: v.states.export?.svgs || [], exportAx: v.states.export?.svgAx || [], exportDetails: v.states.export?.details || [], exportTables: v.states.export?.tables || [], quick: v.states.quick?.svgs || [], quickAx: v.states.quick?.svgAx || [], quickExtras: v.states.quick?.extras || {}, wb: v.states.workbench?.artifacts?.svgs || [], wbTables: v.states.workbench?.artifacts?.tables || [] }));
  const chartBad = [];
  for (const c of chartAudit) {
    const imgs = [...c.export, ...c.quick, ...c.wb].filter((s) => s.role === 'img');
    for (const s of imgs) {
      if (!s.label || !s.desc) chartBad.push({ vp: c.id, issue: 'missing-label-or-desc', label: s.label });
      if (!/r\s*=\s*-?\d+\.\d|\d+\.\d{2}\b|最高|最低/.test(s.desc)) chartBad.push({ vp: c.id, issue: 'desc-lacks-data-points', desc: s.desc.slice(0, 80) });
    }
    const hasDataTable = (c.quickExtras.tables || 0) > 0 || (c.exportTables || []).length > 1 || (c.wbTables || []).length > 1;
    if (imgs.length > 0 && !hasDataTable) chartBad.push({ vp: c.id, issue: 'no-equivalent-data-table', count: imgs.length });
  }
  C('chartAltHasDataPointsOrTable', chartBad.length === 0);
  const decoBad = [];
  for (const c of chartAudit) {
    for (const s of [...c.export, ...c.quick, ...c.wb]) {
      if (s.role === 'img') continue;
      if (!(s.ariaHidden === 'true' || s.parentHidden) || s.focusable !== 'false') decoBad.push({ vp: c.id, ariaHidden: s.ariaHidden, parentHidden: s.parentHidden, focusable: s.focusable });
    }
  }
  C('decorativeSvgHiddenAndUnfocusable', decoBad.length === 0);
  C('skipLinkPresent', all((v) => (v.states.initial?.skipLinks || []).length > 0));
  const landmarkDup = [];
  for (const v of vps) for (const s of ['initial', 'gate', 'export', 'quick', 'workbench']) {
    const ls = v.states[s]?.ax?.landmarks || []; const seen = {};
    for (const l of ls) { const k = l.role + '|' + l.name; seen[k] = (seen[k] || 0) + 1; }
    for (const [k, n] of Object.entries(seen)) if (n > 1) landmarkDup.push({ vp: v.id, state: s, key: k, n });
  }
  C('landmarksDistinguishable', landmarkDup.length === 0);
  C('formErrorsLinked', all((v) => { const e = v.states.quick?.error || {}; return !!e.role && e.csvInvalid === 'true' && !!e.csvDescribedby && (e.qInvalid === 'true' || e.qDescribedby === null); }));
  C('ariaDescriptionNotReliedOn', all((v) => { const g = v.states.gate || {}; return !g.gateRail?.ariaDescription; }));
  C('backgroundIsolationOnModals', all((v) => v.states.export?.modal?.appInert === true && v.states.export?.modal?.appAriaHidden === 'true' && v.states.quick?.modal?.appInert === true && v.states.quick?.modal?.appAriaHidden === 'true'));

  // 无运行时错误/外链
  C('zeroBrowserErrors', four && vps.every((v) => v.errors && v.errors.console.length === 0 && v.errors.page.length === 0 && v.errors.log.length === 0));
  C('zeroExternalRequests', four && vps.every((v) => v.errors && v.errors.external.length === 0));

  return {
    checks,
    details: {
      labelFails: labelFails.slice(0, 8), findingHeadLabels: findingHeadLabels[0] || [], dupControls: dupControls.slice(0, 12), gateDup, longNames, wbTabFromCloseFails,
      disabledControls, gateDupLive, afterExportDup, toastHidden: th, tableBad: tableBad.slice(0, 8), chartBad: chartBad.slice(0, 8),
      landmarkDup, chipTexts,
      liveGateSample: gateLive[0], quickError: vps[0]?.states.quick?.error, md: mdAudit.details,
      workbenchSample: vps[0] ? { tabs: vps[0].states.workbench?.tabs, tabKeys: vps[0].states.workbench?.tabKeys, panel: vps[0].states.workbench?.panel, resizer: vps[0].states.workbench?.resizer, subTabs: vps[0].states.workbench?.evidence?.subTabs, subKeys: vps[0].states.workbench?.evidence?.subKeys, gateDups: vps[0].states.workbench?.gate?.duplicates, claimSample: vps[0].states.workbench?.evidence?.claimSample } : null,
      gateSample: vps[0] ? { stages: vps[0].states.gate?.stages, axStages: vps[0].states.gate?.axStages, decisionButtons: vps[0].states.gate?.decisionButtons, findingHeads: vps[0].states.gate?.findingHeads, overrideCallout: vps[0].states.gate?.overrideCallout, overrideForm: vps[0].states.gate?.overrideForm, statusChipMutation: vps[0].states.gate?.statusChipMutation, progressText: vps[0].states.gate?.progressText } : null,
      exportSample: vps[0] ? { tables: vps[0].states.export?.tables, svgs: vps[0].states.export?.svgs, svgAx: vps[0].states.export?.svgAx, details: vps[0].states.export?.details, preLabel: vps[0].states.export?.preLabel } : null,
      quickSample: vps[0] ? { tables: vps[0].states.quick?.tables, svgs: vps[0].states.quick?.svgs, svgAx: vps[0].states.quick?.svgAx, extras: vps[0].states.quick?.extras, resultTitleAx: vps[0].states.quick?.resultTitleAx } : null,
      pausedSample: vps[0] ? { run: vps[0].states.paused?.run, pause: vps[0].states.paused?.pause, toast: vps[0].states.paused?.toast, statusChip: vps[0].states.paused?.statusChip } : null,
      readySample: vps[0] ? { alertSlot: vps[0].states.ready?.alertSlot, gateAnnouncement: vps[0].states.ready?.gateAnnouncement, live: vps[0].states.ready?.live } : null
    }
  };
}

function buildFindings(checks, details) {
  const F = [];
  const add = (id, severity, title, files, repro, expected, actual, fix, test) => F.push({ id, severity, title, files, repro, expected, actual, suggestedFix: fix, suggestedTest: test });
  if (!checks.wbTabsRovingTabindex || !checks.wbTabsArrowHomeEndKeys) add('F-T22-01', 'P1', '工作台 tablist 无 roving tabindex，方向键/Home/End 无效（role=tab 键盘模式不完整）',
    ['src/ui/app.js:1627-1631 (wb-tab 全部 tabindex="0")', 'src/ui/app.js:3461-3464 (仅点击切换)', 'src/ui/template.html:107 (role=tablist)'],
    '运行至可定稿 → 打开工作台 → 聚焦当前 tab → 按 ArrowRight / Home / End；检查 aria-selected 与 tabindex。',
    '仅选中 tab 的 tabindex=0，其余 -1；ArrowRight/Left 移动并激活相邻 tab，Home/End 到首尾 tab，焦点与 aria-selected 同步，tabpanel aria-labelledby 更新。',
    `实测 4 个 tab 全部 tabindex="${details.workbenchSample?.tabs?.[0]?.tabindex ?? '0'}"；ArrowRight/Home/End 后 active=${JSON.stringify(details.workbenchSample?.tabKeys?.afterRight?.active)}、selected=${JSON.stringify(details.workbenchSample?.tabKeys?.afterRight?.selected)}、Home 后 selected=${JSON.stringify(details.workbenchSample?.tabKeys?.afterHome?.selected)}、End 后 selected=${JSON.stringify(details.workbenchSample?.tabKeys?.afterEnd?.selected)}，均未变化。`,
    '实现 roving tabindex（选中 0 其余 -1）与 ArrowLeft/Right/Home/End 键盘切换；或降级为按钮组并移除 role=tab。',
    'T22.wb-tabs-roving-keyboard：断言 tabindex 仅选中项为 0；ArrowRight/Home/End 改变 aria-selected 与 aria-labelledby。');
  if (!checks.wbTabFromCloseSkipsUnselectedTabs) add('F-T22-21', 'P2', '移动工作台抽屉内从「收起工作台」按 Tab 落到 tabindex=-1 的未选中 tab（trapTabKey 的 getFocusable 未排除）',
    ['src/ui/app.js:2122-2126 (getFocusable 选择器含 button:not([disabled])，未排除 tabindex="-1")', 'src/ui/app.js:2128-2143 (trapTabKey 手动按 focusables 顺序聚焦)', 'src/ui/app.js:1667-1669 (wb-tab roving tabindex)'],
    '768×1024 或 320×720 打开工作台 → 焦点在 #btnWbClose → 按 Tab；读取 document.activeElement。',
    'roving tabindex 下 Tab 只应进入当前选中 tab（或跳过 tablist 到面板内容），不应聚焦 tabindex=-1 的未选中 tab；焦点仍不逃逸抽屉。',
    `实测：${JSON.stringify((details.wbTabFromCloseFails || []).slice(0, 2))}（选中 tab=${JSON.stringify(details.wbTabFromCloseFails?.[0]?.selectedId)}，Tab 后 active=${JSON.stringify(details.wbTabFromCloseFails?.[0]?.activeId)}，未选中 tab=${details.wbTabFromCloseFails?.[0]?.activeIsUnselectedTab}）。`,
    '在 getFocusable/trapTabKey 中排除 `[tabindex="-1"]` 的 button（或过滤 `el.tabIndex >= 0`），保持 roving tabindex 与焦点陷阱兼容。',
    'T22.wb-tab-tab-order：移动抽屉打开后从 #btnWbClose 按 Tab，断言不聚焦 aria-selected=false 的 tab 且焦点不逃逸。');
  if (!checks.subTabsFullTabPattern) add('F-T22-02', 'P1', '证据子视图使用 role=tab/tablist 但无 aria-controls、无 tabpanel、无方向键（误导读屏器）',
    ['src/ui/app.js:1814-1816 (sub-tab role=tab，无 aria-controls/tabindex)', 'src/ui/app.js:1802-1834 (evidencePanelHTML 无 tabpanel 容器)'],
    '可定稿 → 工作台 → 证据与主张 → 聚焦子视图「主张 12」→ 按 ArrowRight；检查 aria-controls、tabpanel、tabindex、选中态。',
    '要么完整实现 tab 模式（aria-controls 指向 tabpanel、aria-labelledby、roving tabindex、方向键/Home/End）；要么改为按钮组（role=group + aria-pressed）避免被读屏器当作 tab。',
    `实测子视图 role=tab 共 ${details.workbenchSample?.subTabs?.length ?? 0} 个，aria-controls=${JSON.stringify((details.workbenchSample?.subTabs || []).map((x) => x.controls))}，tabindex=${JSON.stringify((details.workbenchSample?.subTabs || []).map((x) => x.tabindex))}，tabpanel 数=${details.workbenchSample?.subKeys?.tabpanelCount ?? 'n/a'}；ArrowRight 后选中=${JSON.stringify(details.workbenchSample?.subKeys?.selected)}、active=${JSON.stringify(details.workbenchSample?.subKeys?.activeText)}（未变）。`,
    '若保留 tab 语义：增加 aria-controls="evPanel-…" 与对应 role=tabpanel（aria-labelledby），roving tabindex + 方向键；否则改为 role=group 按钮 + aria-pressed。',
    'T22.subtabs-pattern：断言子视图要么具备完整 tab/tabpanel/aria-controls/roving/方向键，要么为 aria-pressed 按钮组。');
  if (!checks.stagesExposeStatus || !checks.stageListAxHasStatus) add('F-T22-03', 'P1', '阶段列表仅靠 class/颜色/title 表达状态，读屏 AX 名称无完成/当前/等待人工状态（无 aria-current）',
    ['src/ui/app.js:704-731 (renderProgress：li 仅 class/title)', 'src/ui/template.html:57-58 (ol.stages aria-label="7 阶段进度")', 'src/ui/styles.css:180-200 (stage.done/active/waiting 仅视觉)'],
    '加载内置演示 → 人工闸门/可定稿 → 读取 #stages .stage 的 aria-current/aria-label/title 与 CDP AX listitem 名称/描述。',
    '每个阶段有可访问状态：当前阶段 aria-current="step"，完成/待运行/等待人工有可读状态文本（sr-only 或 aria-label），title 不能是唯一来源。',
    `实测 7 个 li 的 aria-current=${JSON.stringify(details.gateSample?.stages?.[0]?.ariaCurrent ?? null)}（全部为空）；闸门等待阶段 06 class="stage waiting"，AX listitem name=${JSON.stringify(details.gateSample?.axStages?.find?.((x) => /06|审稿/.test(x.name || ''))?.name || details.gateSample?.axStages?.[0]?.name || 'n/a')}，无「等待/完成/当前」状态词。`,
    '为当前/等待阶段加 aria-current="step"（或 aria-label/sr-only 状态文本，如「阶段 06 审稿：等待人工闸门」），完成/待运行分别加可读状态。',
    'T22.stage-status：断言各阶段 li 具备 aria-current 或可访问状态文本，AX listitem 名称/描述能区分完成/当前/等待/待运行。');
  if (!checks.gateDecisionButtonNames) add('F-T22-04', 'P1', '闸门决策按钮名称缺严重级别/状态/finding id，且「带理由忽略」按钮未读出「人工覆盖，不算系统通过」',
    ['src/ui/app.js:1280-1286 (actionCtx 仅 cat+claimId；aria-label="接受修改：…/带理由忽略：…")', 'src/ui/app.js:1307-1312 (状态仅在 section aria-label)'],
    '加载内置演示 → 人工闸门 → 读取 9 个 [data-gate-action] 按钮的 aria-label；对照矩阵要求 claim/严重级别/状态与覆盖语义。',
    '决策按钮名称应含 finding/claim、严重级别（阻断/建议）、状态（待处理/已处理）并可区分；忽略/覆盖按钮应读清「人工覆盖，不算系统通过」。',
    `实测按钮名称例：${JSON.stringify((details.gateSample?.decisionButtons || []).slice(0, 3).map((b) => b.label))}（缺「阻断/建议」与「待处理」；ignore 按钮仅「带理由忽略：…」无「人工覆盖，不算系统通过」；表单/说明区有该文案但按钮本身无 aria-describedby）。`,
    '在 actionCtx 中加入严重级别/状态/finding id；ignore 按钮名称或 aria-describedby 增加「人工覆盖，不算系统通过」。',
    'T22.gate-decision-names：断言每个决策按钮名称含 claimId、严重级别、状态；ignore 按钮含「人工覆盖，不算系统通过」。');
  if (!checks.a11ySameNameControlsDistinguishable || !checks.a11yWorkbenchGateButtonsDistinguishable) add('F-T22-05', 'P1', '同名控件不可区分：闸门/工作台「查看证据链」×10、「技术详情」×10/11；工作台闸门「查看决定」×3/「在对话流中处理」×2/「查看证据链」×5/「证据依据…」重复；「图表技术详情」×2',
    ['src/ui/app.js:1875-1876 (工作台闸门按钮仅「在对话流中处理/查看决定」「查看证据链」)', 'src/ui/app.js:1130-1160 (对话流 finding/claim 多处「查看证据链」「技术详情」)', 'src/ui/app.js:1750-1798 / src/ui/dossier-preview.js techDetailsHTML（多处同名 summary）'],
    '可定稿 → 工作台 → 审稿闸门标签 → 读取 AX 按钮名称列表；查看同名计数。',
    '同名控件名称应含对象上下文（如「查看决定：fnd-003 过度推断」「查看证据链：clm-011」），或在读屏按钮列表可区分。',
    `实测工作台闸门重复：${JSON.stringify(details.workbenchSample?.gateDups || [])}；全状态重复控件样本：${JSON.stringify((details.dupControls || []).slice(0, 8))}。`,
    '给「查看决定」加 finding id/类别（如 aria-label="查看决定：fnd-003 过度推断"）；「查看证据链」加 claimId；技术详情 summary 加对象前缀（如「技术详情：图表…」）。',
    'T22.same-name-controls：断言同一状态内交互控件可访问名称无不可区分重复（或重复项均带对象上下文）。');
  if (!checks.a11yLabelInName) add('F-T22-06', 'P2', 'aria-label 覆盖可见标签时未包含主要可见文本（Label in Name 风险）',
    ['src/ui/app.js:877-880 / 935 / 1072 / 1129-1131 / 1821'],
    '各状态读取带 aria-label 的可见控件，比较主可见标签（.we-label/.f-title/.wc-text/.bs-cat/.new-btn-main）是否包含于 aria-label。',
    'aria-label 覆盖可见文本时，可见标签文本应包含在可访问名称中（Label in Name）。',
    `实测失败样本：${JSON.stringify((details.labelFails || []).slice(0, 4))}。`,
    '在 aria-label 中保留可见标签原文（可追加说明，不替换）。',
    'T22.label-in-name：断言带 aria-label 的可见文本按钮其归一化可见标签为 aria-label 子串。');
  if (!checks.a11yFindingHeadNameNoDuplicateSeverity) add('F-T22-20', 'P2', 'finding-head aria-label 重复「阻断」（严重级别标签与状态标签都含「阻断」）',
    ['src/ui/app.js:1129-1131 (findingSeverityLabel(f)="阻断" 与 findingStatusInfo(f).label="待处理 · 阻断" 同时拼接)'],
    '人工闸门 → 读取 5 个 .finding-head 的 aria-label。',
    '可访问名称不应重复同一状态词；例如「阻断 · 过度推断 · 待处理 · clm-011 · fnd-003」。',
    `实测名称：${JSON.stringify((details.findingHeadLabels || []).slice(0, 3))}（每条含 2 次「阻断」）。`,
    '状态标签在名称中去重（如只保留「待处理」或「阻断·待处理」），避免重复。',
    'T22.finding-head-name：断言 finding-head 名称中「阻断」不重复出现。');
  if (!checks.a11yClaimNamesConcise) add('F-T22-19', 'P2', '主张按钮 aria-label 过长（最长 210 字），按钮列表逐条播报整段主张与计数，难以快速定位',
    ['src/ui/app.js:456-459 (claimAriaLabel 拼接完整主张文本 + 三类计数)', 'src/ui/app.js:1821 (wb-claim aria-label)'],
    '可定稿 → 工作台 → 证据与主张 → 读取 .wb-claim 的 aria-label 长度。',
    '按钮名称保留主张 ID + 简短摘要（如首 40 字）+ 状态/计数，完整主张用 aria-describedby 或详情区提供。',
    `实测最长 aria-label=${details.longNames?.[0]?.maxLen ?? 'n/a'} 字符；样本：${JSON.stringify((details.workbenchSample?.claimSample || []).slice(0, 1).map((x) => (x.label || '').slice(0, 100)))}。`,
    '缩短 aria-label 为「主张 clm-xxx：<截断摘要>；状态；证据卡 N；复算值 N；审稿发现 N」，完整文本放入详情区。',
    'T22.claim-name-length：断言主张按钮 aria-label 长度 ≤ 160 且含 claim ID/状态。');
  if (!checks.liveGateNoDuplicateAnnouncements || !checks.liveDoneNoDuplicateAnnouncements) add('F-T22-07', 'P1', '同一状态切换在多个 live region 重复播报（闸门 assertive #gateAnnouncement + polite #gateRail；完成态 alertSlot + toast）',
    ['src/ui/app.js:742-759 (gateRail aria-live=polite 整段重写)', 'src/ui/app.js:2357-2358 (#gateAnnouncement role=alert assertive)', 'src/ui/template.html:60,64,116', 'src/ui/app.js:778-784 (alertSlot role=status) 与 2678-2680 / showToast（完成 toast）'],
    '加载内置演示进入人工闸门 → 同时读取 #gateAnnouncement 与 #gateRail 文本；打开导出弹窗关闭后读取 #alertSlot 与 #toast。',
    '同一状态切换只由一处 live region 播报（或明确分级：assertive 只用于阻断，polite 不重复同一内容）；避免同一信息双重播报。',
    `闸门实测：alert=${JSON.stringify(details.liveGateSample?.ann)}；gateRail=${JSON.stringify(details.liveGateSample?.rail)}（同时触发）；完成态 alertSlot 与 toast 均含「研究档案已生成」（重复=${details.afterExportDup}）。`,
    '闸门只保留一个主播报源（如 #gateAnnouncement 播报关键动作，#gateRail 改为非 live 静态状态或反之），完成态二选一。',
    'T22.live-no-duplicate：在闸门/完成状态采集 live region 文本，断言无两个 live region 同时包含同一关键信息。');
  if (!checks.liveGateAnnouncementNotStale) add('F-T22-08', 'P2', '#gateAnnouncement 在闸门完成后未清除/更新，残留旧断言「审稿拦下 3 处内容…」',
    ['src/ui/app.js:2357-2358 (进入闸门写入)', 'src/ui/app.js:2463-2464,2515-2516,3241-3242 (仅新路由/重置时清空)', 'src/ui/app.js:762-791 (ready 时未清空 #gateAnnouncement)'],
    '接受全部 blocker → 可定稿 → 读取 #gateAnnouncement.textContent。',
    '闸门完成后应清空或更新为「人工闸门已完成」类状态，避免 assertive alert 保留过期阻断文案。',
    `可定稿态 #gateAnnouncement 仍为：${JSON.stringify(details.readySample?.gateAnnouncement)}。`,
    '在 renderAlert 或 ready/done 分支清空/更新 #gateAnnouncement。',
    'T22.live-stale-alert：断言 ready/done 状态 #gateAnnouncement 不含「审稿拦下」旧文案。');
  if (!checks.liveProgressTextIsLive) add('F-T22-09', 'P2', '#progressText（x / 7 完成）不在 live region，进度数字变化不播报',
    ['src/ui/template.html:55 (<span id="progressText"> 无 aria-live/role)', 'src/ui/app.js:738-740 (仅 textContent 更新)', 'src/ui/app.js:693 (statusChip 仅阶段级文本)'],
    '运行内置演示 → 暂停/进入闸门/可定稿 → 读取 #progressText 的 aria-live/role 与 AX live 属性。',
    '进度摘要（如「3 / 7 完成」）变化应可被读屏获知（aria-live=polite 或并入已有 live 状态），避免只靠视觉。',
    `实测 #progressText=${JSON.stringify(details.gateSample?.progressText)}；DOM/AX 均为普通 generic，无 live/role 属性（文本随阶段变化但不播报）。`,
    '给 #progressText 加 aria-live="polite"（或 sr-only 进度播报节点，避免与 statusChip 重复）。',
    'T22.progress-live：断言 #progressText 或专用进度节点具备 polite live 语义且文本随阶段更新。');
  if (!checks.liveToastHiddenNotExposedToAx) add('F-T22-10', 'P1', 'toast 隐藏后仅 opacity:0，仍以 role=status + StaticText 暴露在 AX 树（过期消息可被读屏器读到）',
    ['src/ui/styles.css:761-766 (.toast opacity:0 无 visibility:hidden/display:none)', 'src/ui/app.js:2303-2318 (showToast/hideToast 仅切换 .show 类，不清文本/aria-hidden)'],
    '触发 toast（如空输入点单步）→ 等待 3s 自动隐藏 → 检查 computed opacity 与 CDP AX 子树。',
    'toast 隐藏后应从无障碍树移除或清空文本（visibility:hidden / hidden / aria-hidden / textContent=""），避免过期消息被虚拟光标读到。',
    `实测 3s 后：opacity=${details.toastHidden?.hidden?.opacity}、cls="${details.toastHidden?.hidden?.cls}"、text 仍为 ${JSON.stringify(details.toastHidden?.hidden?.text)}；AX 子树仍含 ${JSON.stringify((details.toastHidden?.hiddenAx || []).slice(0, 2))}。`,
    '隐藏时加 visibility:hidden 或 aria-hidden="true"（并清空文本）；显示时再移除，注意 live region 重建策略。',
    'T22.toast-hidden-ax：断言 toast 隐藏后 AX 子树不含其 role=status/StaticText 过期文本。');
  if (!checks.tablesCaptionAndScope) add('F-T22-11', 'P2', '数据表缺 caption/aria-label 与 th scope（快速画像两表、分析卡表；导出证据来源表已有 aria-label+scope="col"）',
    ['src/ui/app.js:3031-3036 (快速画像字段概览/描述统计表：无 caption/aria-label，th 无 scope)', 'src/ui/app.js:1056 (分析卡 stat-table th 无 scope)', 'src/ui/dossier-preview.js:224-225 (证据来源表有 aria-label 与 scope="col"，无 caption)'],
    '快速画像提交真实 CSV → 检查 #newModal table 的 caption/aria-label/th scope；闸门状态检查 #stream table；导出预览检查证据来源表。',
    '每个数据表有 caption 或 aria-label，表头单元格显式 scope="col"/"row"（或 role=columnheader/rowheader）。',
    `实测不合格表样本：${JSON.stringify((details.tableBad || []).slice(0, 4))}。`,
    '为快速画像/分析卡表加 caption 或 aria-label，并给 th 加 scope="col"（行头加 scope="row"）；导出证据表补 caption。',
    'T22.table-semantics：断言所有数据表具备 caption/aria-label，且 th 均有显式 scope。');
  if (!checks.chartAltHasDataPointsOrTable) add('F-T22-12', 'P2', 'SVG 图表 role=img 仅标题为 aria-label，desc 为通用说明，无数据要点/等价数据表',
    ['src/harness/dossier-content.js:135-139,228-232 (role=img aria-label=title；desc 为通用说明)', 'src/ui/quick-profile.js:145-147,214-216 (同上)', 'src/ui/dossier-preview.js:138-139 / quick-profile.js:431-450 (仅图表技术详情，无数据表)'],
    '导出预览/快速画像结果 → 读取 SVG role/aria-label/desc 与 AX image 节点；检查是否有等价数据表。',
    '图表 aria-label/描述应包含关键数据要点（或提供等价数据表/可展开数据表），且装饰性 SVG aria-hidden="true" focusable="false"。',
    `实测：role=img aria-label 仅为标题（例 ${JSON.stringify(details.quickSample?.svgs?.find?.((s) => s.role === 'img')?.label)}），AX image name/description=${JSON.stringify(details.quickSample?.svgAx?.[0] ? { name: details.quickSample.svgAx[0].name, description: details.quickSample.svgAx[0].description?.slice(0, 60) } : null)}；quick extras tables=${details.quickSample?.extras?.tables}；Markdown 图表章节数据表=${mdAuditCheck('mdChartsHaveDataTable', details)}。`,
    '为图表提供等价数据表（或 details 内可读数据行）；aria-label 补充数据要点（如「r 最高 G2 0.905，最低 age -0.162，n=395」）。',
    'T22.chart-equivalent-text：断言每个 role=img 图表具备数据要点描述或关联等价数据表。');
  if (!checks.skipLinkPresent) add('F-T22-13', 'P2', '页面无 skip link，键盘用户需先穿过侧栏/顶栏/进度区才能到主内容',
    ['src/ui/template.html:13-70 (body 直接进入 #app，无跳转链接)', 'src/ui/template.html:67 (<main id="stream">)'],
    '初始页首屏按 Tab：第一站为 #btnNew（桌面）或 #btnMobileAgents（窄屏）；检查 DOM 中 a[href^="#"]/.skip-link。',
    '提供「跳到主内容」skip link（默认视觉隐藏、聚焦可见），指向 #stream 或 #main。',
    `实测 skip link 数=0（4 视口 DOM 查询 a[href^="#"],.skip-link 为空）；首屏 Tab 首站为侧栏/顶栏控件。`,
    '在 body 开头加 <a class="skip-link" href="#stream">跳到主内容</a>，CSS 聚焦可见。',
    'T22.skip-link：断言存在指向 #stream 的 skip link，聚焦可见且激活后焦点进入 main。');
  if (!checks.formErrorsLinked) add('F-T22-14', 'P2', '快速画像表单错误仅 role=alert 整体播报，输入框无 aria-invalid / aria-describedby 关联',
    ['src/ui/app.js:3079 (form-error role=alert)', 'src/ui/app.js:3065-3070 (newCsv/newQuestion 无 aria-describedby/aria-invalid)', 'src/ui/app.js:3075-3090 (renderNewModal 错误分支)'],
    '打开快速画像 → 直接点「生成基础画像（本地）」→ 检查 .form-error 与 #newCsv/#newQuestion 的 aria-invalid/aria-describedby。',
    '出错输入框设 aria-invalid="true" 并通过 aria-describedby 指向错误文本（错误节点有 id），焦点可移到首个错误字段。',
    `实测：error role=${JSON.stringify(details.quickError?.role)}、text=${JSON.stringify(details.quickError?.text)}；#newCsv aria-invalid=${JSON.stringify(details.quickError?.csvInvalid)}、aria-describedby=${JSON.stringify(details.quickError?.csvDescribedby)}。`,
    '给错误节点加 id；校验失败时给对应输入框 aria-invalid="true" 与 aria-describedby="newError"，并把焦点移到首个错误字段。',
    'T22.form-error-linked：提交空 CSV 后断言 #newCsv aria-invalid="true" 且 aria-describedby 指向含错误文本的节点。');
  if (!checks.ariaDescriptionNotReliedOn) add('F-T22-15', 'P2', '使用 aria-description（ARIA 1.3）表达闸门技术说明，存在读屏/浏览器兼容性风险',
    ['src/ui/app.js:758 (#gateRail.setAttribute("aria-description", …))', 'src/ui/app.js:1352 (.role title + aria-description)', 'src/ui/template.html:60 (#gateRail)'],
    '人工闸门 → 检查 #gateRail 与 #gateTitle 旁 .role 的 aria-description 属性；Chrome 157 AX 将其暴露为 description。',
    '技术说明用稳定支持的 aria-describedby 指向 sr-only 文本（或可见可展开说明），aria-description 仅作渐进增强。',
    '实测 Chrome 157 AX description 可见（gateRail description="HUMAN_GATE · 人工闸门…"）；但 aria-description 为 ARIA 1.3，NVDA/JAWS/VoiceOver 旧版本可能忽略，而 title 在触屏/部分 AT 不可靠，缺少 aria-describedby 稳定替代。',
    '增加 sr-only 说明节点并用 aria-describedby 关联，保留或移除 aria-description。',
    'T22.aria-description-compat：断言关键说明通过 aria-describedby 指向存在节点，而非仅 aria-description。');
  if (!checks.resizerSemanticsAndKeys) add('F-T22-16', 'P2', '工作台宽度调整条缺 aria-valuetext（值/宽度同步与方向键/Home/End/Enter 正常）',
    ['src/ui/template.html:97 (#wbResizer role=separator 无 aria-valuetext)', 'src/ui/app.js:1986-1991 (仅设置 aria-valuenow)', 'src/ui/app.js:2047-2059 (方向键/Home/End/Enter 逻辑)'],
    '1440 打开工作台 → 检查 #wbResizer 属性与 AX separator 的 valuenow/valuetext；聚焦后按 ArrowLeft/Home/End/Enter。',
    'separator 提供 aria-valuetext（如「348 像素」）并随键盘同步；aria-valuenow 与实际宽度一致；方向键/Home/End/Enter 生效。',
    `实测 base=${JSON.stringify(details.workbenchSample?.resizer?.base)}；AX=${JSON.stringify(details.workbenchSample?.resizer?.ax?.find?.((x) => x.role === 'separator') || details.workbenchSample?.resizer?.ax?.[0])}；键盘=${JSON.stringify(details.workbenchSample?.resizer?.keys)}。`,
    '设置 aria-valuetext=`${width} 像素` 并随 setWbWidth 更新；确认 valuenow 与 CSS 宽度同步。',
    'T22.resizer-valuetext：断言 #wbResizer 具备 aria-valuetext 且键盘操作后 valuenow/valuetext/宽度同步。');
  if (!checks.disabledControlsExposeReason) add('F-T22-17', 'P2', '部分禁用按钮无原因说明（仅 disabled/名称，无 aria-describedby/title）',
    ['src/ui/app.js:1952-1964 (renderComposer 设置 disabled，但暂停/单步无原因文本)', 'src/ui/template.html:80,86 (btnPause/btnStep 无 aria-describedby)'],
    '初始/运行/暂停/闸门态读取禁用按钮的 name/description/title。',
    '禁用控件应让读屏知道不可用原因（如 aria-describedby 指向「运行中不可暂停」或「人工闸门处理中不可单步」）。',
    `实测禁用控件：${JSON.stringify((details.disabledControls || []).filter((x) => !/运行中|已暂停/.test(x.text)))}（初始/可定稿态的「暂停」与可定稿态的「单步」仅 disabled，无原因描述；运行中「运行中…」与暂停态「已暂停」名称自带原因）。`,
    '为禁用态补充 aria-describedby 原因说明（或 title + sr-only），确保 disabled 状态可被读屏感知。',
    'T22.disabled-reason：断言禁用按钮的 accessible description 含禁用原因。');
  if (!checks.mdSingleH1 || !checks.mdDraftEmbeddedAsH1 || !checks.mdNoDuplicateHeadings) add('F-T22-18', 'P2', '导出 Markdown 将草稿备忘以 `#` 一级标题嵌入，产生多个 h1 与重复章节名（读屏标题大纲混乱）',
    ['src/harness/export.js (renderDossierMarkdown §6 直接插入 draft.markdown)', 'src/harness/agents.js (draft markdown 以 "# 研究备忘…" 开头)'],
    '运行内置演示 → 导出 research-dossier.md → 解析所有 # 标题行。',
    '导出文档保持单一 h1，草稿正文降级为 h3/h4 或引用块，避免出现两个「1. 研究问题与范围」等重复标题。',
    `实测标题数 h1=${details.md?.h1Count}（草稿 h1 位于第 ${details.md?.draftStartLine} 行），重复标题=${JSON.stringify((details.md?.duplicateHeadings || []).slice(0, 5))}；向下跳级=${details.md?.skips?.length || 0}。`,
    '在导出/草稿拼接时把草稿 markdown 的标题整体降级（如 `#`→`###`）或作为引用块/代码块；保留单一文档大纲。',
    'T22.md-single-h1：断言导出 Markdown 仅 1 个 h1，且无重复章节标题/跳级。');
  return F;
}
function mdAuditCheck(name, details) { return name === 'mdChartsHaveDataTable' ? (details.md?.chartSections?.every((c) => c.hasDataTable) ? '有' : '无') : ''; }

// ======================= 主流程 =======================
const report = { ok: false, auditComplete: false, startedAt: new Date().toISOString(), release: null, browser: null, viewports: {}, checks: {}, failedChecks: [], findings: [], details: {} };
try {
  const relBuf = readFileSync(args.html);
  const relSha = sha256(relBuf);
  const releaseOk = relBuf.length === EXPECT_RELEASE_BYTES && relSha === EXPECT_RELEASE_SHA;
  report.release = { bytes: relBuf.length, sha256: relSha, expectBytes: EXPECT_RELEASE_BYTES, expectSha: EXPECT_RELEASE_SHA, ok: releaseOk };
  const mdAudit = await auditMarkdown();
  const chromeRep = await auditChrome();
  report.browser = chromeRep.browser;
  report.viewports = chromeRep.viewports;
  report.markdown = mdAudit.details;
  const evalRes = evaluateAll(mdAudit, chromeRep);
  const allChecks = { releaseConstantMatches: releaseOk, ...mdAudit.checks, ...evalRes.checks };
  report.checks = allChecks;
  report.failedChecks = Object.entries(allChecks).filter(([, v]) => !v).map(([k]) => k);
  report.details = { ...evalRes.details, toastHidden: chromeRep.toastHidden };
  const rawFindings = buildFindings(allChecks, evalRes.details);
  const rank = { P0: 0, P1: 1, P2: 2 };
  rawFindings.sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9) || a.id.localeCompare(b.id));
  rawFindings.forEach((f, i) => { f.id = `F-T22-${String(i + 1).padStart(2, '0')}`; });
  report.findings = rawFindings;
  // T-22C 严重级别门控：仅 P0/P1 失败时退出码 1；P2 继续执行并列入 findings（不删改/不弱化任何检查）
  const openP0 = rawFindings.filter((f) => f.severity === 'P0');
  const openP1 = rawFindings.filter((f) => f.severity === 'P1');
  const openP2 = rawFindings.filter((f) => f.severity === 'P2');
  report.gating = { policy: 'only P0/P1 failures exit 1; P2 recorded as findings', openP0: openP0.length, openP1: openP1.length, openP2: openP2.length, openP0P1: openP0.length + openP1.length };
  report.auditComplete = true;
  report.ok = openP0.length + openP1.length === 0;
  report.finishedAt = new Date().toISOString();
  mkdirSync(dirname(args.report), { recursive: true });
  writeFileSync(args.report, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    ok: report.ok, auditComplete: true, browser: report.browser, release: report.release,
    checksPassed: `${Object.values(allChecks).filter(Boolean).length}/${Object.keys(allChecks).length}`,
    failedChecks: report.failedChecks,
    gating: report.gating,
    findings: report.findings.map((f) => ({ id: f.id, severity: f.severity, title: f.title })),
    report: args.report
  }, null, 2));
  process.exitCode = report.ok ? 0 : 1;
} catch (err) {
  report.error = String(err && err.stack ? err.stack : err);
  try { mkdirSync(dirname(args.report), { recursive: true }); writeFileSync(args.report, JSON.stringify(report, null, 2)); } catch { /* ignore */ }
  console.error('FATAL', report.error);
  process.exitCode = 1;
}
