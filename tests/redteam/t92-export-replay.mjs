// T-92 红队独立审计：导出与回放体验（云端确认/产物卡/预览/只读回放/定位；离线统一弹窗/哈希/预览/失败态/回放/引用定位）+ T-91 调宽/页签回归 + T-90 交叉定位回归。
// 依据：design/t-92-export-replay.md（AC-01…AC-32）、design/t-91-workbench-tools.md（AC-01…AC-28）、design/t-90-evidence-crosslink.md。
// 只读规格、源码与 release 产物；不改产品代码；不读作者解释。真实 Chrome/CDP + 本地 fixture（不访问真实外网/模型/ECS）。
// 用法：CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t92-export-replay.mjs [--report private/t92/report.json]
// 口径：内部自动化验收；不是真人测试、不是读屏器人工走查、不是部署后公网验收；G1 Gate 未签核，5 秒/60 秒/T0–T1 = 0/0。
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCloudApp } from '../../server/app.js';
import { loadConfig } from '../../server/config.js';
import { parseOpenAlexResponse } from '../../server/adapters/retrieval/openalex.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
let reportPath = join(root, 'private/t92/report.json');
for (let i = 2; i < process.argv.length; i += 1) {
  if (process.argv[i] === '--report') reportPath = resolve(process.argv[++i]);
}
const outDir = dirname(reportPath);
const shotsDir = join(outDir, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// ---------------------------------------------------------------------------
// 结果记录
// ---------------------------------------------------------------------------
const results = [];
function record(id, meta, ok, detail) {
  results.push({
    id,
    area: meta.area,
    surface: meta.surface,
    severity: meta.severity || 'P1',
    ac: meta.ac || null,
    name: meta.name,
    passed: ok === null ? null : Boolean(ok),
    detail: detail === undefined ? null : detail
  });
}

// ---------------------------------------------------------------------------
// Chrome/CDP
// ---------------------------------------------------------------------------
function findBrowser() {
  const cands = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  for (const p of cands) if (existsSync(p) && !p.includes('trae-browser')) return p;
  throw new Error('未找到 Chrome/Chromium（可用 CHROME_BIN 指定）');
}

class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() { await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('CDP 连接失败'))); }); this.ws.addEventListener('message', (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.id) { const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); clearTimeout(p.t); if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`)); else p.resolve(m.result); return; } for (const fn of (this.handlers.get(m.method) || [])) { try { fn(m.params, m.sessionId); } catch { /* ignore */ } } }); }
  send(method, params = {}, sessionId) { const id = this.id++; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId; return new Promise((resolve, reject) => { const t = setTimeout(() => { this.pending.delete(id); reject(new Error(method + ' 超时')); }, 30000); this.pending.set(id, { resolve, reject, t }); this.ws.send(JSON.stringify(msg)); }); }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

class Browser {
  constructor(cdp, sessionId) {
    this.cdp = cdp;
    this.sessionId = sessionId;
    this.telemetry = { consoleErrors: [], pageErrors: [], requests: [] };
    this.scripts = [];
    cdp.on('Runtime.consoleAPICalled', (p, sid) => { if (sid !== this.sessionId) return; if (p.type === 'error' || p.type === 'assert') this.telemetry.consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); });
    cdp.on('Runtime.exceptionThrown', (p, sid) => { if (sid !== this.sessionId) return; const d = p.exceptionDetails || {}; this.telemetry.pageErrors.push(d.exception?.description || d.text || 'exception'); });
    cdp.on('Network.requestWillBeSent', (p, sid) => { if (sid !== this.sessionId) return; if (p.request?.url) this.telemetry.requests.push({ url: p.request.url, method: p.request.method || 'GET', postData: p.request.postData ? String(p.request.postData) : '' }); });
    cdp.on('Debugger.scriptParsed', (p, sid) => { if (sid === this.sessionId && p.url) this.scripts.push({ scriptId: p.scriptId, url: p.url, startLine: p.startLine, endLine: p.endLine, source: null }); });
  }
  send(method, params = {}) { return this.cdp.send(method, params, this.sessionId); }
  resetTelemetry() { this.telemetry.consoleErrors = []; this.telemetry.pageErrors = []; this.telemetry.requests = []; }
  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed');
    return r.result?.value;
  }
  async waitFor(expr, desc, timeout = 15000) {
    const t0 = Date.now();
    let lastErr = '';
    while (Date.now() - t0 < timeout) {
      try { if (await this.evaluate(`Boolean(${expr})`)) return true; } catch (e) { lastErr = e.message; }
      await sleep(50);
    }
    throw new Error(`waitFor 超时：${desc}${lastErr ? `（${lastErr}）` : ''}`);
  }
  async setViewport(w, h) {
    await this.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w <= 420 });
    await sleep(180);
  }
  async setReducedMotion(reduce) {
    await this.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] });
    await sleep(120);
  }
  async navigate(url) {
    this.scripts = [];
    await this.send('Page.navigate', { url });
    await this.waitFor("document.readyState === 'complete'", 'page complete', 15000);
    await sleep(220);
  }
  async pressKey(key, opts = {}) {
    const vkMap = { Tab: 9, Escape: 27, Enter: 13, ' ': 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Home: 36, End: 35 };
    const vk = vkMap[key] || 0;
    const code = key === ' ' ? 'Space' : key;
    const modifiers = (opts.shift ? 8 : 0) | (opts.ctrl ? 2 : 0);
    const base = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers };
    await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
    if (key === 'Enter' || key === ' ') await this.send('Input.dispatchKeyEvent', { type: 'char', text: key === 'Enter' ? '\r' : ' ', ...base });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    await sleep(90);
  }
  async mouseDrag(x1, y1, x2, y2, steps = 6) {
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= steps; i += 1) {
      const x = x1 + ((x2 - x1) * i) / steps;
      const y = y1 + ((y2 - y1) * i) / steps;
      await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
      await sleep(25);
    }
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(180);
  }
  async mouseDblClick(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 2 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 2 });
    await sleep(180);
  }
  async screenshot(name) {
    try {
      const r = await this.send('Page.captureScreenshot', { format: 'png' });
      if (r?.data) writeFileSync(join(shotsDir, name), Buffer.from(r.data, 'base64'));
    } catch { /* ignore */ }
  }
  async findScript(needle) {
    for (const s of this.scripts) {
      if (!s.url || s.url.startsWith('about:') || s.url.startsWith('data:')) continue;
      if (s.source == null) {
        try { const r = await this.send('Debugger.getScriptSource', { scriptId: s.scriptId }); s.source = r.scriptSource || ''; } catch { s.source = ''; }
      }
      if (s.source && s.source.includes(needle)) return s;
    }
    return null;
  }
  // 在指定函数的调用帧中执行表达式（用于测试替身：离线闭包内的 createRuntime / view 不可从全局访问）。
  async closureEval(fnNeedle, triggerExpr, expr) {
    const script = await this.findScript(fnNeedle);
    if (!script) throw new Error('closureEval：未找到脚本函数 ' + fnNeedle);
    const lines = script.source.split('\n');
    const idx = lines.findIndex((l) => l.includes(fnNeedle));
    if (idx < 0) throw new Error('closureEval：未找到函数行 ' + fnNeedle);
    const lineNumber = script.startLine + idx + 1;
    const bp = await this.send('Debugger.setBreakpointByUrl', { url: script.url, lineNumber, columnNumber: 0 });
    if (!bp.locations || !bp.locations.length) { try { await this.send('Debugger.removeBreakpoint', { breakpointId: bp.breakpointId }); } catch { /* ignore */ } throw new Error('closureEval：断点未命中 ' + fnNeedle); }
    let resolvePaused;
    const pausedP = new Promise((res) => { resolvePaused = res; });
    const handler = (p, sid) => { if (sid === this.sessionId && p.callFrames && p.callFrames.length) resolvePaused(p); };
    this.cdp.on('Debugger.paused', handler);
    try {
      const trigP = this.evaluate(triggerExpr).catch((e) => ({ __err: String(e) }));
      const paused = await Promise.race([pausedP, sleep(5000).then(() => null)]);
      if (!paused) { throw new Error('closureEval：等待暂停超时 ' + fnNeedle); }
      const cf = paused.callFrames[0].callFrameId;
      const r = await this.send('Debugger.evaluateOnCallFrame', { callFrameId: cf, expression: expr, returnByValue: true, awaitPromise: false });
      await this.send('Debugger.removeBreakpoint', { breakpointId: bp.breakpointId });
      await this.send('Debugger.resume');
      await trigP;
      return { value: r.result?.value, error: r.exceptionDetails ? (r.exceptionDetails.exception?.description || r.exceptionDetails.text) : null };
    } finally {
      const list = this.cdp.handlers.get('Debugger.paused') || [];
      const at = list.indexOf(handler);
      if (at >= 0) list.splice(at, 1);
    }
  }
}

// ---------------------------------------------------------------------------
// 云端 fixture（与 T-90 / cloud_ui_smoke 默认 fixture 一致；不访问真实外网/模型）
// ---------------------------------------------------------------------------
const OA = {
  results: [{
    id: 'https://openalex.org/W9101',
    doi: 'https://doi.org/10.1234/ui.1001',
    display_name: 'Study time and mathematics achievement: an observational analysis',
    publication_year: 2024,
    authorships: [{ author: { display_name: 'Ada Lovelace' } }],
    primary_location: { source: { display_name: 'Journal of Learning Analytics' }, landing_page_url: 'https://example.org/ui/1001' },
    abstract_inverted_index: { This: [0], study: [1, 3], examines: [2], time: [4], and: [5], mathematics: [6], achievement: [7], in: [8], observational: [9], 'data.': [10] }
  }]
};
const CR = {
  message: {
    items: [
      { DOI: '10.1234/ui.1001', title: ['Study time and mathematics achievement: an observational analysis'], author: [{ given: 'Ada', family: 'Lovelace' }], issued: { 'date-parts': [[2024]] }, 'container-title': ['Journal of Learning Analytics'], URL: 'https://example.org/ui/cr1001', abstract: '<jats:p>Longer Crossref abstract about study time and mathematics achievement.</jats:p>' },
      { DOI: '10.1234/ui.2002', title: ['Second record on student outcomes'], author: [{ given: 'Marie', family: 'Curie' }], issued: { 'date-parts': [[2020]] }, 'container-title': ['Research Methods Quarterly'], URL: 'https://example.org/ui/cr2002', abstract: '<jats:p>Second record abstract.</jats:p>' }
    ]
  }
};
const ARXIV = '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom"><entry><id>http://arxiv.org/abs/2409.13740v1</id><published>2024-09-17T00:00:00Z</published><title>Language agents achieve superhuman synthesis of scientific knowledge</title><summary>PaperQA2 uses tools and evidence gathering for scientific literature question answering.</summary><author><name>FutureHouse Authors</name></author></entry></feed>';
const OPENALEX_ID = parseOpenAlexResponse(OA, { retrievedAt: '2026-12-20T00:00:00.000Z' })[0].id;
const LLM_OK_TEXT = JSON.stringify({
  summary: 'T-92 审计用模型建议（untrusted）',
  suggestedClaims: [
    { text: `基于真实检索记录的草稿建议 [${OPENALEX_ID}]`, evidenceIds: [OPENALEX_ID] },
    { text: '编造引用 10.9999/t92.fake', evidenceIds: [OPENALEX_ID] }
  ],
  reviewNotes: ['建议核对全文与样本局限']
});
const jsonResp = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
function sseResp(text) {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    start(c) {
      const half = Math.max(1, Math.floor(text.length / 2));
      for (const p of [text.slice(0, half), text.slice(half)]) c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`));
      c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 50, completion_tokens: 20 } })}\n\n`));
      c.enqueue(enc.encode('data: [DONE]\n\n'));
      c.close();
    }
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
function makeFetch(calls) {
  return async (url, init = {}) => {
    const u = new URL(String(url));
    calls.push({ host: u.hostname, path: u.pathname, method: init.method || 'GET' });
    if (u.hostname === 'api.openalex.org') return jsonResp(OA);
    if (u.hostname === 'api.crossref.org') return jsonResp(CR);
    if (u.hostname === 'export.arxiv.org') return new Response(ARXIV, { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    if (u.hostname === 'llm.example.test') return sseResp(LLM_OK_TEXT);
    throw new Error(`unexpected host ${u.hostname}`);
  };
}
const SECRETS = { fakeKey: 'sk-t92-FAKEKEY-9a1c4e7b2d', llmKey: 't92-ui-llm-key-not-real', metricsToken: 't92-metrics-token-not-real' };
async function startCloudApp() {
  const tmp = mkdtempSync(join(tmpdir(), 't92-cloud-data-'));
  const logs = [];
  const calls = [];
  const env = {
    DATA_DIR: tmp, NODE_ENV: 'test', CLOUD_METRICS_TOKEN: SECRETS.metricsToken, LLM_KEY: SECRETS.llmKey,
    LLM_BASE_URL: 'https://llm.example.test/v1', LLM_MODEL: 'ui-model',
    CLOUD_LLM_INPUT_USD_PER_1K: '1', CLOUD_LLM_OUTPUT_USD_PER_1K: '2', CLOUD_LLM_TIMEOUT_MS: '1000', CLOUD_LLM_MAX_RETRIES: '0',
    CLOUD_RETRIEVAL_TIMEOUT_MS: '1000', CLOUD_RETRIEVAL_RETRIES: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_OPENALEX_MS: '0', CLOUD_RETRIEVAL_MIN_INTERVAL_CROSSREF_MS: '0', CLOUD_RETRIEVAL_MIN_INTERVAL_ARXIV_MS: '0',
    CLOUD_STEP_DELAY_MS: '15'
  };
  const config = loadConfig(env, { root, dataDir: tmp });
  const app = createCloudApp({ root, config, fetchImpl: makeFetch(calls), logStream: { write(l) { logs.push(String(l)); } }, sleep: async () => {} });
  await app.listen(0, '127.0.0.1');
  return {
    tmp, logs, calls, port: app.port, base: `http://127.0.0.1:${app.port}`,
    close: async () => { try { await app.close({ drainMs: 200 }); } catch { /* ignore */ } try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ } }
  };
}

// ---------------------------------------------------------------------------
// 页面内只读探针（不修改产品代码）
// ---------------------------------------------------------------------------
const PAGE_HELPERS = `(() => {
  if (window.__t92) return true;
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function rect(el) { if (!el) return null; var r = el.getBoundingClientRect(); return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1) }; }
  function txt(el) { return String((el && el.textContent) || '').replace(/\\s+/g, ' ').trim(); }
  function displayed(el) { if (!el || el.nodeType !== 1) return false; if (el.hidden || el.closest('[hidden]')) return false; var st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden') return false; var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  function dupIds() { var seen = {}; var dup = []; qa('[id]').forEach(function (el) { if (seen[el.id]) dup.push(el.id); seen[el.id] = true; }); return { dupCount: dup.length, dup: dup.slice(0, 10) }; }
  function storageState() { var href = location.href; return { ls: localStorage.length, ss: sessionStorage.length, href: href, hist: history.length }; }
  function overflow() { return { doc: document.documentElement.scrollWidth - window.innerWidth, body: document.body.scrollWidth - window.innerWidth }; }
  function active() { var ae = document.activeElement; return { tag: ae ? ae.tagName : null, id: ae ? (ae.id || null) : null, isBody: ae === document.body || ae === document.documentElement, name: ae ? (ae.getAttribute && (ae.getAttribute('aria-label') || ae.getAttribute('data-preview-file') || ae.getAttribute('data-copy-hash') || ae.getAttribute('data-wb-tab') || ae.getAttribute('data-replay') || ae.getAttribute('data-artifact') || '')) : '' }; }
  function inside(sel) { var el = q(sel); var ae = document.activeElement; return Boolean(el && ae && (el === ae || el.contains(ae))); }
  function overlaps(a, b) { if (!a || !b) return 0; var w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)); var h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); return +(w * h).toFixed(1); }
  function focusables(sel) { var root = q(sel); if (!root) return []; return qa('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])', root).filter(function (el) { return !el.disabled && displayed(el); }); }
  window.__t92 = { q: q, qa: qa, rect: rect, txt: txt, displayed: displayed, dupIds: dupIds, storageState: storageState, overflow: overflow, active: active, inside: inside, overlaps: overlaps, focusables: focusables };
  return true;
})()`;

// ---------------------------------------------------------------------------
// 静态 / 构建检查
// ---------------------------------------------------------------------------
function runStaticChecks() {
  const files = { legacy: 'release/study-agent.html', harness: 'release/study-agent-harness.html', cloud: 'release/study-agent-cloud.html', site: 'site/index.html' };
  const fp = {};
  for (const [k, rel] of Object.entries(files)) {
    const buf = readFileSync(join(root, rel));
    fp[k] = { file: rel, bytes: buf.length, sha256: sha256(buf) };
  }
  record('static-fingerprints', { area: 'static', surface: 'repo', severity: 'P2', name: 'release/site 指纹记录' }, true, fp);
  record('static-legacy-unchanged', { area: 'static', surface: 'repo', severity: 'P0', ac: 'AC-31', name: 'legacy release/study-agent.html 逐字节不变（699,675 B / 39c4d3fc…13ba）' },
    fp.legacy.bytes === 699675 && fp.legacy.sha256 === '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba', fp.legacy);
  record('static-site-unchanged', { area: 'static', surface: 'repo', severity: 'P1', ac: 'AC-31', name: '落地页 site/index.html 已按 T-98.1 视觉复核修复更新（指纹与计数同步），指纹同步' },
    fp.site.bytes === 33855 && fp.site.sha256 === '3157c9268a1f79f62f71c59282d856b850d2e3e134b60e8edf5ab45630199e40', fp.site);

  let buildMatch = false;
  const buildDetail = {};
  const tmp = mkdtempSync(join(tmpdir(), 't92-build-'));
  try {
    execFileSync(process.execPath, [join(root, 'scripts/build_harness.mjs'), '--out', join(tmp, 'study-agent-harness.html')], { cwd: root, stdio: 'pipe', timeout: 60000 });
    execFileSync(process.execPath, [join(root, 'scripts/build_cloud.mjs'), '--out', join(tmp, 'study-agent-cloud.html')], { cwd: root, stdio: 'pipe', timeout: 60000 });
    execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), '--out', join(tmp, 'study-agent.html')], { cwd: root, stdio: 'pipe', timeout: 60000 });
    for (const [k, name] of [['harness', 'study-agent-harness.html'], ['cloud', 'study-agent-cloud.html'], ['legacy', 'study-agent.html']]) {
      const buf = readFileSync(join(tmp, name));
      buildDetail[k] = { bytes: buf.length, sha256: sha256(buf), matchesRelease: sha256(buf) === fp[k].sha256 && buf.length === fp[k].bytes };
    }
    buildMatch = Object.values(buildDetail).every((x) => x.matchesRelease);
  } catch (e) {
    buildDetail.error = String(e && e.message ? e.message : e);
  } finally {
    try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  }
  record('static-release-matches-build', { area: 'static', surface: 'repo', severity: 'P0', ac: 'AC-31', name: 'release 与源码重建逐字节一致（构建确定性）' }, buildMatch, buildDetail);

  const scan = {};
  for (const k of ['legacy', 'harness', 'cloud']) {
    const html = readFileSync(join(root, files[k]), 'utf8');
    scan[k] = { skimKey: /\bsk-[A-Za-z0-9_-]{12,}/.test(html), envAccess: /process\.env|import\.meta\.env/.test(html), storageWrite: /(?:localStorage|sessionStorage)\.setItem/.test(html) };
  }
  record('static-no-key-storage-patterns', { area: 'security', surface: 'repo', severity: 'P0', ac: 'AC-29', name: 'release 静态无 Key/环境变量/storage 写入模式' }, Object.values(scan).every((s) => !s.skimKey && !s.envAccess && !s.storageWrite), scan);

  const webApp = readFileSync(join(root, 'web/app.js'), 'utf8');
  const webTpl = readFileSync(join(root, 'web/template.html'), 'utf8');
  const webCss = readFileSync(join(root, 'web/styles.css'), 'utf8');
  const hjs = readFileSync(join(root, 'src/ui/harness.js'), 'utf8');
  const hcss = readFileSync(join(root, 'src/ui/harness.css'), 'utf8');
  const legacyTpl = readFileSync(join(root, 'src/ui/template.html'), 'utf8');
  record('static-web-no-innerhtml', { area: 'security', surface: 'repo', severity: 'P1', ac: 'AC-30', name: 'web/app.js 不使用 innerHTML 赋值（T-90 红线保持）' }, !/\.innerHTML\s*=/.test(webApp), { matches: (webApp.match(/\.innerHTML\s*=/g) || []).length });
  const staticContract = {
    previewTextContent: webApp.includes("pre.textContent = chars > 200000 ? content.slice(0, 200000) : content"),
    truncNote: webApp.includes('文件较大（共 ') && webApp.includes('预览仅显示前 200,000 字符；完整内容请下载原文件。'),
    copyFallback: webApp.includes('复制失败，请手动选择上方哈希复制') && webApp.includes('ef-copy-fallback'),
    readonlyReplay: webApp.includes('回放记录（只读）') && webApp.includes('不会修改当前运行的证据、主张、决定或导出'),
    noFakeRerun: !/data-replay=["']/.test(webTpl) && !/重新回放/.test(webApp),
    confirmCopy: webTpl.includes('确认导出研究档案') && webTpl.includes('导出会生成 3 个文件并保存到本次运行；未解决缺口与模型建议标注会随文件公开披露。'),
    cssHashWrap: webCss.includes('.export-file .ef-hash') && webCss.includes('word-break: break-all'),
    cloudReducedMotion: /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.export-summary-bar/.test(webCss) && /#exportPreviewText\s*\{\s*transition:\s*none/.test(webCss),
    offlineHarnessOnly: hjs.includes('sha256HexT92') && hjs.includes('t92EnhanceExportModal') && hjs.includes('data-goto-wb-evidence') && hjs.includes('哈希暂不可用（不影响下载）'),
    offlineNoLegacyNodes: !legacyTpl.includes('data-copy-hash') && !legacyTpl.includes('exportScopeSummary') && !legacyTpl.includes('wbReplayBox'),
    offlineCss320: hcss.includes('#exportModal .modal-foot .btn{min-height:40px}') && hcss.includes('body.harness-wb-open .toast'),
    offlineReducedMotion: /@media \(prefers-reduced-motion:reduce\)[\s\S]*?\.wb-replay-box/.test(hcss),
    offlineTrunc: hjs.includes('previewText = trunc ? md.content.slice(0, 200000)') && hjs.includes('预览仅显示前 200,000 字符；完整内容请下载原文件。'),
    offlineRefFallback: hjs.includes('dd.appendChild(document.createTextNode(id))') && hjs.includes("c.setAttribute('data-jump-claim', id)") && hjs.includes("a.setAttribute('data-artifact', t92.artifactMap[id])")
  };
  record('static-t92-contract-patterns', { area: 'static', surface: 'repo', severity: 'P2', ac: 'AC-30', name: 'T-92 关键实现契约（textContent/200k/复制回退/只读/legacy 隔离/离线 320 与 reduced-motion）' }, Object.values(staticContract).every(Boolean), staticContract);
  return fp;
}

// ---------------------------------------------------------------------------
// 云端通用流程
// ---------------------------------------------------------------------------
async function startCloudScenario(browser, vp, { injectKey } = {}) {
  const app = await startCloudApp();
  await browser.setViewport(vp.w, vp.h);
  browser.resetTelemetry();
  await browser.navigate(`${app.base}/cloud`);
  await browser.waitFor("document.readyState === 'complete' && document.getElementById('quotaRuns') && !document.getElementById('quotaRuns').textContent.includes('--')", '云端页面就绪', 15000);
  await browser.evaluate(PAGE_HELPERS);
  await browser.waitFor("document.getElementById('keyStatusChip') && document.getElementById('keyStatusChip').textContent.includes('已配置')", '云端服务端 Key 已配置', 8000);
  let keyResult = null;
  if (injectKey) {
    keyResult = await browser.evaluate(`(() => {
      const open = document.getElementById('btnOpenKeyFromStatus');
      if (open) { open.focus(); open.click(); }
      const input = document.getElementById('keyInput');
      const modal = document.getElementById('keyModal');
      if (!input || !modal) return { opened: false };
      input.focus();
      input.value = ${JSON.stringify(SECRETS.fakeKey)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const save = document.getElementById('btnKeySave');
      if (save) { save.focus(); save.click(); }
      return { opened: !modal.hidden, inputType: input.type, autocomplete: input.getAttribute('autocomplete') };
    })()`);
    await sleep(450);
    keyResult.modalHiddenAfter = await browser.evaluate("document.getElementById('keyModal').hidden");
    keyResult.inputEmptyAfter = await browser.evaluate("(document.getElementById('keyInput') || {}).value === ''");
  }
  return { app, keyResult };
}

async function cloudRunToDone(browser) {
  await browser.evaluate("(() => { const b = document.getElementById('btnPrimaryAction'); if (b) { b.focus(); b.click(); } return true; })()");
  await browser.waitFor("!document.getElementById('workspaceView').hidden && document.getElementById('cloudQuestion')", '进入云端工作区', 8000);
  await browser.evaluate("(() => { const el = document.getElementById('cloudQuestion'); el.value = '学习时间与数学成绩的观察性关联应如何表述？'; el.dispatchEvent(new Event('input', { bubbles: true })); const b = document.getElementById('btnCloudRun'); if (b) { b.focus(); b.click(); } return true; })()");
  await browser.waitFor("document.querySelectorAll('#decisionForm [data-decision-for]').length >= 1 && /项阻断待处理/.test(document.getElementById('gateSummary').textContent)", '云端到达人工闸门', 30000);
  await sleep(450);
  for (let guard = 0; guard < 8; guard += 1) {
    const remaining = await browser.evaluate("Array.from(document.querySelectorAll('#decisionForm [data-decision-for]')).map(function (el) { return el.getAttribute('data-finding-id'); })");
    if (!remaining.length) break;
    const fid = remaining[0];
    await browser.evaluate(`(() => { const b = document.querySelector('#decisionForm [data-decision-for="${fid}"] [data-decision-confirm]'); if (b) { b.focus(); b.click(); } return true; })()`);
    await sleep(480);
  }
  await browser.waitFor("document.getElementById('replayChip').textContent.includes('回放一致') && !document.getElementById('btnCloudExport').disabled && document.getElementById('cloudStatus').textContent.includes('已完成')", '云端运行完成', 20000);
  await sleep(400);
  const runMeta = await browser.evaluate("({ text: document.getElementById('runMeta').textContent, title: document.getElementById('runMeta').getAttribute('title') || '' })");
  const m = String(runMeta.title || '').match(/run-[a-z0-9]+/);
  return { runId: m ? m[0] : null, runMeta };
}

async function cloudGetSnapshot(browser, runId) {
  return browser.evaluate(`fetch('/api/runs/' + ${JSON.stringify(runId)}).then((r) => r.json())`);
}

async function cloudInstallFetchHook(browser) {
  await browser.evaluate(`(() => {
    if (window.__t92Net) return true;
    const orig = window.fetch;
    window.__t92OrigFetch = orig;
    window.__t92Net = { exports: [], synthetic: null };
    window.fetch = async function (u, init) {
      const url = String(u && u.url ? u.url : u);
      const method = (init && init.method) || 'GET';
      if (window.__t92Net.synthetic && /\\/api\\/runs\\/[^/]+$/.test(url) && method === 'GET') {
        const r = await orig.apply(this, arguments);
        try {
          const j = await r.clone().json();
          const s = window.__t92Net.synthetic;
          if (s.degraded) { j.run = j.run || {}; j.run.degraded = true; j.run.degradeReasons = s.degradeReasons || ['LLM_TIMEOUT']; }
          if (s.replay) j.replay = s.replay;
          return new Response(JSON.stringify(j), { status: r.status, headers: { 'content-type': 'application/json' } });
        } catch (e) { return r; }
      }
      if (/\\/export$/.test(url) && method === 'POST') {
        const r = await orig.apply(this, arguments);
        try {
          const j = await r.clone().json();
          window.__t92Net.exports.push(JSON.parse(JSON.stringify(j)));
          const s = window.__t92Net.synthetic;
          if (s && s.export) {
            if (s.export.degraded) j.degraded = true;
            if (s.export.largeMarkdown) {
              const md = s.export.largeMarkdown;
              j.files['research-dossier.md'] = md;
              const bytes = new TextEncoder().encode(md);
              const dig = await crypto.subtle.digest('SHA-256', bytes);
              const hex = Array.from(new Uint8Array(dig)).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
              j.hashes['research-dossier.md'] = { bytes: bytes.length, sha256: hex };
            }
          }
          return new Response(JSON.stringify(j), { status: r.status, headers: { 'content-type': 'application/json' } });
        } catch (e) { return r; }
      }
      return orig.apply(this, arguments);
    };
    return true;
  })()`);
}

function buildSyntheticMarkdown() {
  const prefix = '<img src=x onerror="window.__t92xss=1">\n<script>window.__t92xss=2</script>\n# 合成大导出（红队审计）\n\n';
  const unit = '这是用于红队 200k 截断与纯文本预览的合成内容。\n';
  let md = prefix;
  while (md.length < 250000) md += unit;
  md = md.slice(0, 250000);
  return md;
}

// ---------------------------------------------------------------------------
// 云端 1440 主流程
// ---------------------------------------------------------------------------
async function testCloud1440(browser) {
  const area = 'cloud-export';
  const surface = 'cloud';
  const vp = { id: '1440x900', w: 1440, h: 900 };
  const { app, keyResult } = await startCloudScenario(browser, vp, { injectKey: true });
  const consoleErrorsBefore = () => browser.telemetry.consoleErrors.length;
  try {
    record('cloud-key-modal-check', { area: 'security', surface, severity: 'P1', ac: 'AC-29', name: '云端 Key 弹窗注入伪 Key 仅检查配置状态、不保存输入' }, Boolean(keyResult && keyResult.opened && keyResult.modalHiddenAfter && keyResult.inputEmptyAfter), { keyResult });
    await cloudInstallFetchHook(browser);
    const { runId } = await cloudRunToDone(browser);
    const snap = await cloudGetSnapshot(browser, runId);
    const gaps = Array.isArray(snap.unresolvedGaps) ? snap.unresolvedGaps : [];
    const gapCount = gaps.length;
    const storage0 = await browser.evaluate('__t92.storageState()');
    const url0 = await browser.evaluate('location.href');
    const hist0 = storage0.hist;
    await browser.evaluate('__t92.dupIds()').then((d) => record('cloud-1440-no-dup-ids', { area: 'a11y', surface, severity: 'P1', ac: 'AC-25', name: '云端 1440 无重复 ID' }, d.dupCount === 0, d));

    // T-90 交叉定位回归（导出前）
    const t90 = await browser.evaluate(`(() => {
      const li = document.querySelector('#claimsList li.claim-item[data-claim-id="clm-001"]');
      const btn = li ? li.querySelector('[data-jump-evidence]') : null;
      if (!btn) return { found: false };
      btn.focus(); btn.click();
      const tab = document.getElementById('wbTabEvidence');
      const card = document.querySelector('#sourcesList .evidence-card.is-crosslink-target');
      const back = document.getElementById('wbCrosslinkBack');
      const ae = document.activeElement;
      const out = { found: true, tabSel: tab && tab.getAttribute('aria-selected'), cardId: card ? card.getAttribute('data-evidence-id') : null, flag: card ? __t92.txt(card.querySelector('.crosslink-flag')) : null, backVisible: back ? !back.hidden : false, focusCard: Boolean(card && ae && (ae === card || card.contains(ae))) };
      const backBtn = document.querySelector('#wbCrosslinkBack [data-crosslink-back]');
      if (backBtn) backBtn.click();
      const claim = document.getElementById('claim-clm-001');
      out.afterBack = { claimHighlighted: Boolean(claim && claim.classList.contains('is-crosslink-target')), focusClaim: Boolean(claim && document.activeElement === claim), backHidden: back ? back.hidden : null };
      return out;
    })()`);
    await sleep(250);
    record('cloud-t90-crosslink-claim-evidence-back', { area: 'regression', surface, severity: 'P1', ac: 'T-90 回归', name: 'T-90 回归：主张→证据高亮/返回条→返回主张' }, Boolean(t90.found && t90.tabSel === 'true' && t90.cardId && t90.flag === '已定位' && t90.backVisible && t90.focusCard && t90.afterBack.claimHighlighted && t90.afterBack.focusClaim && t90.afterBack.backHidden), t90);
    const t90b = await browser.evaluate(`(() => {
      const card = document.querySelector('#sourcesList .evidence-card');
      const jb = card ? card.querySelector('[data-jump-claim]') : null;
      if (!jb) return { found: false };
      jb.focus(); jb.click();
      const claim = document.getElementById('claim-clm-001');
      return { found: true, target: jb.getAttribute('data-jump-claim'), highlighted: Boolean(claim && claim.classList.contains('is-crosslink-target')), focused: Boolean(claim && (document.activeElement === claim || claim.contains(document.activeElement))) };
    })()`);
    await sleep(200);
    record('cloud-t90-crosslink-evidence-claim', { area: 'regression', surface, severity: 'P1', ac: 'T-90 回归', name: 'T-90 回归：证据卡→关联主张定位' }, Boolean(t90b.found && t90b.highlighted && t90b.focused), t90b);
    await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) b.click(); return true; })()");
    await sleep(200);

    // 空态（已完成未导出）
    const preExport = await browser.evaluate(`(() => { const h = document.getElementById('artifactsEmptyHint'); const t = document.getElementById('artifactsEmptyText'); return { hidden: h.hidden, text: t.textContent, summaryHidden: document.getElementById('exportSummaryBar').hidden, files: document.querySelectorAll('#exportFiles .export-file').length, count: document.getElementById('wbArtifactsCount').textContent, btnText: document.getElementById('btnCloudExport').textContent }; })()`);
    record('cloud-artifacts-empty-done', { area, surface, severity: 'P2', ac: 'AC-20', name: '已完成未导出：产物页签空态为「确认导出后…」文案且计数 0/摘要隐藏' },
      !preExport.hidden && preExport.text.includes('在「导出与回放」中确认导出后') && !preExport.text.includes('完成人工闸门后') && preExport.summaryHidden && preExport.files === 0 && preExport.count === '0' && preExport.btnText === '导出研究档案', preExport);

    // 导出前确认弹窗
    const reqsBefore = browser.telemetry.requests.filter((r) => /\/export$/.test(r.url)).length;
    await browser.evaluate("(() => { const b = document.getElementById('btnCloudExport'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", '导出确认弹窗', 3000);
    await sleep(160);
    const confirm1 = await browser.evaluate(`(() => {
      const m = document.getElementById('exportConfirmModal'); const dlg = m.querySelector('[role="dialog"]');
      return {
        hidden: m.hidden, role: dlg.getAttribute('role'), ariaModal: dlg.getAttribute('aria-modal'), labelled: dlg.getAttribute('aria-labelledby'), described: dlg.getAttribute('aria-describedby'),
        title: document.getElementById('exportConfirmTitle').textContent, scope: document.getElementById('exportConfirmScope').textContent,
        appInert: document.getElementById('app').hasAttribute('inert'), appHidden: document.getElementById('app').getAttribute('aria-hidden'), focus: document.activeElement && document.activeElement.id,
        gapIds: Array.from(document.querySelectorAll('#exportConfirmGaps [data-gap-id]')).map((x) => x.getAttribute('data-gap-id')),
        exportIds: Array.from(document.querySelectorAll('#exportGaps [data-gap-id]')).map((x) => x.getAttribute('data-gap-id')),
        gapTitle: document.getElementById('exportConfirmGapsTitle').textContent, gapNote: document.getElementById('exportConfirmGapsNote').textContent,
        model: document.getElementById('exportConfirmModel').textContent, degrade: document.getElementById('exportConfirmDegrade').textContent, note: document.getElementById('exportConfirmReviewNote').textContent,
        text: m.textContent, controls: Array.from(m.querySelectorAll('input[type="checkbox"], input[type="radio"], select')).length,
        btnDisabled: document.getElementById('btnCloudExport').disabled,
        closeAria: document.getElementById('btnExportConfirmClose').getAttribute('aria-label'), okText: document.getElementById('btnExportConfirmOk').textContent, cancelText: document.getElementById('btnExportConfirmCancel').textContent
      };
    })()`);
    const gapIdsEqual = JSON.stringify(confirm1.gapIds) === JSON.stringify(confirm1.exportIds);
    const confirmOk = !confirm1.hidden && confirm1.role === 'dialog' && confirm1.ariaModal === 'true' && confirm1.labelled === 'exportConfirmTitle' && confirm1.described === 'exportConfirmScope' &&
      confirm1.title === '确认导出研究档案' && confirm1.scope.includes('导出会生成 3 个文件并保存到本次运行；未解决缺口与模型建议标注会随文件公开披露。') &&
      confirm1.text.includes('research-dossier.md') && confirm1.text.includes('run-bundle.json') && confirm1.text.includes('cloud-supplement.json') &&
      confirm1.text.includes('研究档案 Markdown：') && confirm1.text.includes('可回放 RunBundle：') && confirm1.text.includes('云端补充：') && confirm1.text.includes('不复述模型建议正文') &&
      confirm1.gapTitle === `未解决缺口（${gapCount} 项）` && gapIdsEqual && confirm1.gapIds.length === gapCount && confirm1.gapIds.every((x) => x) &&
      confirm1.gapNote === '以下缺口会在导出中公开披露，不会被隐藏或改写。' &&
      confirm1.model.includes('模型建议（非证据）：仅作草稿/审稿提示，不进入证据链；明细仅在 cloud-supplement.json 留痕。') &&
      confirm1.degrade === '本次未标记降级。' && confirm1.note.includes('不受当前证据筛选影响') && confirm1.note.includes('复核失败则不落盘') &&
      confirm1.controls === 0 && confirm1.appInert && confirm1.appHidden === 'true' && confirm1.focus === 'btnExportConfirmCancel' && !confirm1.btnDisabled &&
      confirm1.closeAria === '关闭导出确认' && confirm1.okText === '确认导出' && confirm1.cancelText === '取消';
    record('cloud-export-confirm-modal', { area, surface, severity: 'P0', ac: 'AC-01/AC-02', name: '导出前确认：语义/范围/缺口同源/模型建议/降级/无假选项/inert/初始焦点取消/未发请求' },
      confirmOk && (browser.telemetry.requests.filter((r) => /\/export$/.test(r.url)).length - reqsBefore) === 0,
      { confirm1: { ...confirm1, text: confirm1.text.slice(0, 420) }, gapCount, gapIdsEqual, exportReqsDelta: browser.telemetry.requests.filter((r) => /\/export$/.test(r.url)).length - reqsBefore });
    await browser.screenshot('cloud-confirm-1440.png');

    // 键盘循环（真实 Tab/Shift+Tab）
    const tabSeq = [];
    tabSeq.push(await browser.evaluate('__t92.active().id'));
    for (let i = 0; i < 4; i += 1) { await browser.pressKey('Tab'); tabSeq.push(await browser.evaluate('__t92.active().id')); }
    await browser.pressKey('Tab', { shift: true });
    tabSeq.push(await browser.evaluate('__t92.active().id'));
    const allInside = await browser.evaluate('__t92.inside("#exportConfirmModal")');
    record('cloud-export-confirm-tab-cycle', { area: 'a11y', surface, severity: 'P1', ac: 'AC-01/AC-25', name: '确认弹窗 Tab/Shift+Tab 循环留在弹窗内且焦点不落 body' },
      allInside && tabSeq.every((x) => x && x !== 'BODY' && ['btnExportConfirmCancel', 'btnExportConfirmClose', 'btnExportConfirmOk', 'btnExportPreview'].includes(x)), { tabSeq });

    // Esc 关闭：回焦、解除 inert、无请求
    await browser.pressKey('Escape');
    await sleep(180);
    const escState = await browser.evaluate("({ hidden: document.getElementById('exportConfirmModal').hidden, appInert: document.getElementById('app').hasAttribute('inert'), appHidden: document.getElementById('app').getAttribute('aria-hidden'), active: __t92.active().id })");
    record('cloud-export-confirm-esc', { area, surface, severity: 'P1', ac: 'AC-01', name: '确认弹窗 Esc 关闭：回焦 #btnCloudExport、解除 inert、不发请求' },
      escState.hidden && !escState.appInert && escState.appHidden === null && escState.active === 'btnCloudExport' && (browser.telemetry.requests.filter((r) => /\/export$/.test(r.url)).length - reqsBefore) === 0, escState);

    // 取消按钮路径
    await browser.evaluate("(() => { const b = document.getElementById('btnCloudExport'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", '重开确认弹窗', 2000);
    await browser.evaluate("(() => { const b = document.getElementById('btnExportConfirmCancel'); b.focus(); b.click(); return true; })()");
    await sleep(160);
    const cancelState = await browser.evaluate("({ hidden: document.getElementById('exportConfirmModal').hidden, active: __t92.active().id, appInert: document.getElementById('app').hasAttribute('inert') })");
    record('cloud-export-confirm-cancel', { area, surface, severity: 'P1', ac: 'AC-01', name: '确认弹窗「取消」关闭并回焦 #btnCloudExport、无请求' },
      cancelState.hidden && cancelState.active === 'btnCloudExport' && !cancelState.appInert && (browser.telemetry.requests.filter((r) => /\/export$/.test(r.url)).length - reqsBefore) === 0, cancelState);

    // 关闭按钮路径
    await browser.evaluate("(() => { const b = document.getElementById('btnCloudExport'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", '重开确认弹窗2', 2000);
    await browser.evaluate("(() => { const b = document.getElementById('btnExportConfirmClose'); b.focus(); b.click(); return true; })()");
    await sleep(160);
    const closeState = await browser.evaluate("({ hidden: document.getElementById('exportConfirmModal').hidden, active: __t92.active().id })");
    record('cloud-export-confirm-close-btn', { area, surface, severity: 'P2', ac: 'AC-01', name: '确认弹窗右上关闭按钮关闭并回焦 #btnCloudExport' }, closeState.hidden && closeState.active === 'btnCloudExport', closeState);

    // 确认导出路径（加载态 + 单次请求）
    const exportReqs0 = browser.telemetry.requests.filter((r) => /\/export$/.test(r.url)).length;
    await browser.evaluate("(() => { const b = document.getElementById('btnCloudExport'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", '重开确认弹窗3', 2000);
    const loadingState = await browser.evaluate("(() => { const b = document.getElementById('btnExportConfirmOk'); b.focus(); b.click(); b.click(); b.click(); return { modalHidden: document.getElementById('exportConfirmModal').hidden, btnDisabled: document.getElementById('btnCloudExport').disabled, ariaBusy: document.getElementById('exportSection').getAttribute('aria-busy'), msg: document.getElementById('exportMessage').textContent, appInert: document.getElementById('app').hasAttribute('inert') }; })()");
    await browser.waitFor("document.querySelectorAll('#exportFiles .export-file').length === 3", '导出产物卡', 15000);
    await sleep(500);
    const exportReqs1 = browser.telemetry.requests.filter((r) => /\/export$/.test(r.url)).length;
    const afterSuccess = await browser.evaluate(`(() => { const net = window.__t92Net; const last = net.exports[net.exports.length - 1]; return { ariaBusy: document.getElementById('exportSection').getAttribute('aria-busy'), btnDisabled: document.getElementById('btnCloudExport').disabled, msg: document.getElementById('exportMessage').textContent, announcer: document.getElementById('announcer').textContent, tabSel: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), wbCount: document.getElementById('wbArtifactsCount').textContent, storage: __t92.storageState(), active: __t92.active(), lastExport: last }; })()`);
    const msgGapOk = new RegExp(`^导出完成：\\d{4}/\\d{2}/\\d{2} \\d{2}:\\d{2}:\\d{2}（未解决缺口 ${gapCount} 项，来源/降级见补充文件）$`).test(afterSuccess.msg);
    record('cloud-export-confirm-ok-loading-single', { area, surface, severity: 'P0', ac: 'AC-03', name: '确认导出：加载态 aria-busy/禁用/文案、连续点击仅 1 次 /export、成功后恢复并自动打开产物页签' },
      loadingState.modalHidden === true && loadingState.btnDisabled && loadingState.ariaBusy === 'true' && loadingState.msg === '正在导出并复核…' && !loadingState.appInert &&
      (exportReqs1 - exportReqs0) === 1 && afterSuccess.ariaBusy === 'false' && !afterSuccess.btnDisabled && msgGapOk &&
      afterSuccess.announcer.includes('导出完成，已在产物页签显示 3 个文件') && afterSuccess.tabSel === 'true' && afterSuccess.wbCount === '3' && afterSuccess.storage.ls === 0 && afterSuccess.storage.ss === 0,
      { loadingState, afterSuccess: { ...afterSuccess, lastExport: undefined }, exportReqsDelta: exportReqs1 - exportReqs0 });
    const exportResp = afterSuccess.lastExport || {};
    const exportedAt = exportResp.exportedAt;
    const snapAfterExport = await cloudGetSnapshot(browser, runId);
    const snapshotBeforeReadOnly = JSON.stringify({ run: { status: snapAfterExport.run.status, id: snapAfterExport.run.id }, replay: snapAfterExport.replay, export: snapAfterExport.export, counts: { ev: snapAfterExport.evidenceCards.length, claims: snapAfterExport.claims.length, findings: snapAfterExport.findings.length, decisions: snapAfterExport.decisions.length } });

    // 焦点：确认导出后（AC-25 / §4.7：任何操作后焦点不落到 body）
    record('cloud-export-focus-after-confirm', { area: 'a11y', surface, severity: 'P1', ac: 'AC-25/§4.2.3', name: '确认导出成功后焦点回到 #btnCloudExport（内嵌桌面不丢到 body）' },
      Boolean(afterSuccess.active && !afterSuccess.active.isBody && afterSuccess.active.id === 'btnCloudExport'), afterSuccess.active);

    // 产物卡完整元数据
    const cards = await browser.evaluate(`(() => {
      const fmt = (iso) => { const d = new Date(iso); const p = (n) => n < 10 ? '0' + n : String(n); return d.getFullYear() + '/' + p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); };
      const bar = document.getElementById('exportSummaryBar');
      const cards = Array.from(document.querySelectorAll('#exportFiles .export-file')).map((c) => ({
        name: c.querySelector('.ef-name').textContent, facts: c.querySelector('.ef-facts').textContent, hashText: c.querySelector('.ef-hash').textContent, text: c.textContent,
        previews: Array.from(c.querySelectorAll('[data-preview-file]')).map((b) => ({ file: b.getAttribute('data-preview-file'), aria: b.getAttribute('aria-label'), text: b.textContent })),
        copies: Array.from(c.querySelectorAll('[data-copy-hash]')).map((b) => ({ name: b.getAttribute('data-copy-hash'), aria: b.getAttribute('aria-label'), text: b.textContent })),
        downloads: Array.from(c.querySelectorAll('[data-download-file]')).map((b) => ({ name: b.getAttribute('data-download-file'), aria: b.getAttribute('aria-label'), text: b.textContent })),
        scrollW: c.scrollWidth, clientW: c.clientWidth
      }));
      return { bar: { hidden: bar.hidden, text: bar.textContent, exportedAt: bar.getAttribute('data-exported-at'), gap: bar.getAttribute('data-gap-count'), files: bar.getAttribute('data-file-count') }, cards, filesText: document.getElementById('exportFiles').textContent, hintHidden: document.getElementById('artifactsEmptyHint').hidden, count: document.getElementById('wbArtifactsCount').textContent, exportGaps: document.getElementById('exportGaps').getAttribute('data-gap-count'), msg: document.getElementById('exportMessage').textContent };
    })()`);
    const expectedOrder = ['research-dossier.md', 'run-bundle.json', 'cloud-supplement.json'];
    const fmtTime = (iso) => { const d = new Date(iso); const p = (n) => (n < 10 ? '0' + n : String(n)); return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
    const cardChecks = expectedOrder.map((name, i) => {
      const c = cards.cards[i];
      if (!c) return { name, ok: false, reason: 'missing' };
      const info = (exportResp.hashes || {})[name] || {};
      const content = (exportResp.files || {})[name];
      const sha = String(info.sha256 || '');
      const factsOk = c.facts.includes(`导出时间 ${fmtTime(exportedAt)}`) && c.facts.includes(`大小 ${Number(info.bytes).toLocaleString('en-US')} B`) && c.facts.includes(`字符数 ${Number(content.length).toLocaleString('en-US')} 字符`);
      const hashOk = /^[0-9a-f]{64}$/.test(sha) && c.hashText === `SHA-256 ${sha}` && c.text.includes(sha);
      const copyOk = c.copies.length === 1 && c.copies[0].name === name && c.copies[0].aria === `复制 SHA-256 哈希：${name}` && c.copies[0].text === '复制哈希';
      const dlOk = c.downloads.length === 1 && c.downloads[0].name === name && c.downloads[0].aria === `下载 ${name}` && c.downloads[0].text === `下载 ${name}`;
      const pvOk = name === 'research-dossier.md'
        ? (c.previews.length === 1 && c.previews[0].file === name && c.previews[0].aria === `预览研究档案（只读）：${name}` && c.previews[0].text === '预览研究档案（只读）')
        : c.previews.length === 0;
      return { name, ok: c.name === name && factsOk && hashOk && copyOk && dlOk && pvOk, factsOk, hashOk, copyOk, dlOk, pvOk, sha, facts: c.facts, hashText: c.hashText, previews: c.previews, copies: c.copies, downloads: c.downloads };
    });
    record('cloud-artifact-cards-complete', { area, surface, severity: 'P0', ac: 'AC-04', name: '产物卡：3 文件顺序/完整 64 位 SHA-256/时间/大小/字符数/复制哈希/下载/仅 dossier 可预览' },
      cardChecks.every((c) => c.ok), { cardChecks, expectedOrder });
    const summaryOk = !cards.bar.hidden && cards.bar.text === `上次导出：${fmtTime(exportedAt)} · 3 个文件 · 未解决缺口 ${gapCount} 项` && !cards.bar.text.includes('含降级说明') &&
      cards.bar.exportedAt === exportedAt && cards.bar.gap === String(gapCount) && cards.bar.files === '3' &&
      cards.exportGaps === String(gapCount) && cards.msg.includes(`未解决缺口 ${gapCount} 项`) &&
      !cards.filesText.includes('上次导出：') && cards.hintHidden && cards.count === '3' && cards.cards.length === 3;
    record('cloud-export-summary-consistency', { area, surface, severity: 'P0', ac: 'AC-07/AC-08', name: '「上次导出」摘要与缺口口径一致（摘要/exportGaps/exportMessage 三处相等、无重复行、空态隐藏、计数一致）' }, summaryOk, { bar: cards.bar, exportGaps: cards.exportGaps, msg: cards.msg, hintHidden: cards.hintHidden, count: cards.count, filesHasSummary: cards.filesText.includes('上次导出：') });

    // 复制哈希：成功 + 2s 恢复
    await browser.evaluate("(() => { window.__t92Copied = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__t92Copied = t; return Promise.resolve(); } }, configurable: true }); const b = document.querySelector('#exportFiles .export-file [data-copy-hash]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("document.querySelector('#exportFiles .export-file [data-copy-hash]').textContent === '已复制'", '复制哈希成功', 3000);
    const copyOk = await browser.evaluate("(() => { const card = document.querySelector('#exportFiles .export-file'); const b = card.querySelector('[data-copy-hash]'); const sha = card.querySelector('.ef-hash').textContent.replace(/^SHA-256 /, ''); return { copied: window.__t92Copied, sha, text: b.textContent, focus: document.activeElement === b, announcer: document.getElementById('announcer').textContent, name: card.querySelector('.ef-name').textContent }; })()");
    await sleep(2200);
    const copyRestored = await browser.evaluate("document.querySelector('#exportFiles .export-file [data-copy-hash]').textContent");
    record('cloud-copy-hash-success-restore', { area, surface, severity: 'P1', ac: 'AC-05', name: '复制哈希成功：写入完整 64 位哈希、按钮「已复制」2s 恢复、播报含文件名、焦点留在按钮' },
      copyOk.copied === copyOk.sha && /^[0-9a-f]{64}$/.test(copyOk.sha) && copyOk.text === '已复制' && copyOk.focus && copyOk.announcer.includes('已复制') && copyOk.announcer.includes(copyOk.name) && copyRestored === '复制哈希', { copyOk, copyRestored });

    // 复制哈希：失败（reject）
    await browser.evaluate("(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true }); const cards = document.querySelectorAll('#exportFiles .export-file'); const b = cards[1].querySelector('[data-copy-hash]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("document.querySelectorAll('#exportFiles .export-file')[1].querySelector('[data-copy-hash]').textContent === '复制失败'", '复制哈希失败', 3000);
    const copyFail = await browser.evaluate("(() => { const card = document.querySelectorAll('#exportFiles .export-file')[1]; const b = card.querySelector('[data-copy-hash]'); const err = card.querySelector('.ef-copy-error'); const ta = card.querySelector('.ef-copy-fallback'); return { text: b.textContent, errText: err ? err.textContent : '', role: err ? err.getAttribute('role') : null, taValue: ta ? ta.value : '', taReadonly: ta ? ta.readOnly : null, sha: card.querySelector('.ef-hash').textContent.replace(/^SHA-256 /, ''), focusKept: document.activeElement === b, announcer: document.getElementById('announcer').textContent, copiedMark: card.textContent.includes('已复制') }; })()");
    record('cloud-copy-hash-failure-reject', { area, surface, severity: 'P1', ac: 'AC-05', name: '复制哈希失败（reject）：按钮「复制失败」+ 卡片内 role=status 提示 + 只读手动复制区含完整哈希 + 焦点保持 + 不显示已复制' },
      copyFail.text === '复制失败' && copyFail.errText.includes('复制失败，请手动选择上方哈希复制') && copyFail.role === 'status' && copyFail.taValue === copyFail.sha && copyFail.taReadonly === true && copyFail.sha.length === 64 && copyFail.focusKept && copyFail.announcer.includes('复制失败') && !copyFail.copiedMark, copyFail);

    // 复制哈希：clipboard 不存在
    await browser.evaluate("(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); const cards = document.querySelectorAll('#exportFiles .export-file'); const b = cards[2].querySelector('[data-copy-hash]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("document.querySelectorAll('#exportFiles .export-file')[2].querySelector('[data-copy-hash]').textContent === '复制失败'", '复制哈希 clipboard 不存在', 3000);
    const copyMiss = await browser.evaluate("(() => { const card = document.querySelectorAll('#exportFiles .export-file')[2]; const b = card.querySelector('[data-copy-hash]'); const err = card.querySelector('.ef-copy-error'); const ta = card.querySelector('.ef-copy-fallback'); return { text: b.textContent, err: Boolean(err), role: err ? err.getAttribute('role') : null, taValue: ta ? ta.value : '', sha: card.querySelector('.ef-hash').textContent.replace(/^SHA-256 /, ''), focusKept: document.activeElement === b, copiedMark: card.textContent.includes('已复制') }; })()");
    record('cloud-copy-hash-failure-missing', { area, surface, severity: 'P2', ac: 'AC-05', name: '复制哈希失败（navigator.clipboard 不存在）：不谎报成功、给出只读手动复制区' },
      copyMiss.text === '复制失败' && copyMiss.err && copyMiss.role === 'status' && copyMiss.taValue === copyMiss.sha && copyMiss.focusKept && !copyMiss.copiedMark, copyMiss);

    // Markdown 预览
    await browser.evaluate("(() => { const p = document.getElementById('wbPanel'); p.scrollTop = 40; return true; })()");
    const panelScrollBefore = await browser.evaluate("document.getElementById('wbPanel').scrollTop");
    const reqsBeforePreview = browser.telemetry.requests.length;
    await browser.evaluate("(() => { const b = document.querySelector('#exportFiles [data-preview-file]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportPreviewModal').hidden", 'Markdown 预览弹窗', 3000);
    await sleep(180);
    const preview = await browser.evaluate(`(() => {
      const m = document.getElementById('exportPreviewModal'); const dlg = m.querySelector('[role="dialog"]'); const pre = document.getElementById('exportPreviewText');
      const meta = document.getElementById('exportPreviewMeta').textContent;
      return { role: dlg.getAttribute('role'), ariaModal: dlg.getAttribute('aria-modal'), labelled: dlg.getAttribute('aria-labelledby'), described: dlg.getAttribute('aria-describedby'),
        title: document.getElementById('exportPreviewTitle').textContent, meta, preLen: pre.textContent.length, childCount: pre.children.length,
        blocked: pre.querySelectorAll('a,script,iframe,img,link,style').length, preText: pre.textContent, appInert: document.getElementById('app').hasAttribute('inert'), appHidden: document.getElementById('app').getAttribute('aria-hidden'),
        focus: document.activeElement && document.activeElement.id, truncHidden: document.getElementById('exportPreviewTruncNote').hidden, tab: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), scrollTop: document.getElementById('wbPanel').scrollTop, ariaLabel: pre.getAttribute('aria-label') };
    })()`);
    const expectedMd = (exportResp.files || {})['research-dossier.md'] || '';
    const previewOk = preview.role === 'dialog' && preview.ariaModal === 'true' && preview.labelled === 'exportPreviewTitle' && preview.described === 'exportPreviewMeta' &&
      preview.title === 'Markdown 原文预览（只读）' && preview.meta === `research-dossier.md · 共 ${expectedMd.length.toLocaleString('en-US')} 字符 · 纯文本显示：不执行 HTML，不加载外部链接、图片或字体。` &&
      preview.preLen === expectedMd.length && preview.preText === expectedMd && preview.childCount === 0 && preview.blocked === 0 &&
      preview.appInert && preview.appHidden === 'true' && preview.focus === 'exportPreviewText' && preview.truncHidden === true &&
      preview.tab === 'true' && preview.scrollTop === panelScrollBefore && preview.ariaLabel === 'Markdown 原文预览：research-dossier.md（只读）';
    await browser.screenshot('cloud-preview-1440.png');
    await browser.pressKey('Escape');
    await sleep(180);
    const previewEsc = await browser.evaluate("({ hidden: document.getElementById('exportPreviewModal').hidden, appInert: document.getElementById('app').hasAttribute('inert'), focus: document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-preview-file'), tab: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), scrollTop: document.getElementById('wbPanel').scrollTop })");
    const reqsAfterPreview = browser.telemetry.requests.length;
    record('cloud-preview-plaintext-focus', { area, surface, severity: 'P0', ac: 'AC-06', name: 'Markdown 预览：textContent 逐字符相等/无子元素与可执行标签/纯文本说明/焦点入 pre 与 Esc 回预览按钮/页签与滚动不变/无新增请求' },
      previewOk && previewEsc.hidden && !previewEsc.appInert && previewEsc.focus === 'research-dossier.md' && previewEsc.tab === 'true' && previewEsc.scrollTop === panelScrollBefore && reqsAfterPreview === reqsBeforePreview,
      { preview: { ...preview, preText: preview.preText.slice(0, 60) + '…' }, expectedLen: expectedMd.length, previewEsc, reqDelta: reqsAfterPreview - reqsBeforePreview, panelScrollBefore });

    // 只读回放记录
    const replayBox = await browser.evaluate(`(() => {
      const b = document.getElementById('wbReplayBox'); if (!b) return { exists: false };
      const toggle = b.querySelector('[data-wb-replay-toggle]');
      return { exists: true, hidden: b.hidden, text: b.textContent, title: b.querySelector('.wbr-title') ? b.querySelector('.wbr-title').textContent : '', chip: b.querySelector('.chip') ? b.querySelector('.chip').textContent : '',
        summary: b.querySelector('.wbr-summary') ? b.querySelector('.wbr-summary').textContent : '', desc: b.querySelector('.wbr-desc') ? b.querySelector('.wbr-desc').textContent : '',
        toggleText: toggle ? toggle.textContent : '', expanded: toggle ? toggle.getAttribute('aria-expanded') : null, controls: toggle ? toggle.getAttribute('aria-controls') : null,
        locators: Array.from(b.querySelectorAll('[data-replay-locate]')).map((x) => ({ kind: x.getAttribute('data-replay-locate'), text: x.textContent })),
        hasRerun: Boolean(b.querySelector('[data-replay]')), progress: /正在回放/.test(b.textContent) };
    })()`);
    const rp = snap.replay || {};
    const expectedSummary = `对比产物 ${rp.comparedArtifacts} · 事件 ${rp.comparedEvents} · 主张 ${rp.comparedClaims} · 发现 ${rp.comparedFindings} · 决定 ${rp.comparedDecisions} · 检查点 ${rp.checkpointsChecked}`;
    const replayBoxOk = replayBox.exists && !replayBox.hidden && replayBox.title === '回放记录（只读）' && replayBox.chip === '回放一致' &&
      replayBox.summary === expectedSummary && replayBox.desc.includes('只读') && replayBox.desc.includes('不会修改当前运行的证据、主张、决定或导出') && replayBox.desc.includes(rp.note || '不含模型建议') &&
      replayBox.toggleText === '查看回放详情' && replayBox.expanded === 'false' && replayBox.controls === 'wbReplayDetail' &&
      replayBox.locators.length === 3 && replayBox.locators[0].text === '查看运行轨迹' && replayBox.locators[1].text === `查看证据（${snap.evidenceCards.length}）` && replayBox.locators[2].text === `查看主张（${snap.claims.length}）` &&
      !replayBox.hasRerun && !replayBox.progress;
    record('cloud-replay-box-readonly', { area, surface, severity: 'P0', ac: 'AC-09', name: '只读回放记录：标题含只读/徽标回放一致/摘要真实字段/说明/无假重跑/定位入口数量与计数' }, replayBoxOk, { replayBox: { ...replayBox, text: undefined }, expectedSummary });

    const writeReqs0 = browser.telemetry.requests.filter((r) => r.method !== 'GET' && !/\/events$/.test(r.url)).length;
    // 展开回放详情
    await browser.evaluate("(() => { const t = document.querySelector('#wbReplayBox [data-wb-replay-toggle]'); t.focus(); t.click(); return true; })()");
    await sleep(200);
    const replayDetail = await browser.evaluate("(() => { const t = document.querySelector('#wbReplayBox [data-wb-replay-toggle]'); const d = document.getElementById('wbReplayDetail'); return { expanded: t.getAttribute('aria-expanded'), text: d ? d.textContent : '', focus: document.activeElement === t, toggleText: t.textContent, id: d ? d.id : null }; })()");
    const detailOk = replayDetail.expanded === 'true' && replayDetail.toggleText === '收起回放详情' && replayDetail.focus && replayDetail.id === 'wbReplayDetail' &&
      replayDetail.text.includes('运行 ID：' + snap.run.id) && replayDetail.text.includes('引擎版本：') && replayDetail.text.includes('回放模式：同环境确定性回放') && replayDetail.text.includes('未发现差异');
    record('cloud-replay-detail-toggle', { area, surface, severity: 'P1', ac: 'AC-09', name: '回放详情展开：aria-expanded/收起文案/运行 ID/引擎/模式/未发现差异/焦点留在切换按钮' }, detailOk, replayDetail);
    await browser.screenshot('cloud-replay-1440.png');

    // 定位：证据（保留 T-90 搜索筛选）
    await browser.evaluate("(() => { document.getElementById('wbTabEvidence').click(); return true; })()");
    await sleep(200);
    await browser.evaluate("(() => { const s = document.getElementById('evSearch'); s.value = 'curie'; s.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
    await sleep(200);
    const filterBefore = await browser.evaluate("({ count: document.getElementById('evFilterCount').textContent, visible: __t92.qa('#sourcesList .evidence-card').filter(__t92.displayed).length, value: document.getElementById('evSearch').value })");
    await browser.evaluate("(() => { document.getElementById('wbTabArtifacts').click(); return true; })()");
    await sleep(200);
    await browser.evaluate("(() => { const b = document.querySelector('#wbReplayBox [data-replay-locate=\"evidence\"]'); b.focus(); b.click(); return true; })()");
    await sleep(200);
    const locEvidence = await browser.evaluate("(() => ({ tabSel: document.getElementById('wbTabEvidence').getAttribute('aria-selected'), tabindex: document.getElementById('wbTabEvidence').getAttribute('tabindex'), focus: document.activeElement && document.activeElement.id, search: document.getElementById('evSearch').value, count: document.getElementById('evFilterCount').textContent, visible: __t92.qa('#sourcesList .evidence-card').filter(__t92.displayed).length, announcer: document.getElementById('announcer').textContent, panelLabelledby: document.getElementById('wbPanel').getAttribute('aria-labelledby') }))()");
    record('cloud-locate-evidence-keeps-filter', { area, surface, severity: 'P1', ac: 'AC-10', name: '回放定位「查看证据（N）」：切证据页签/焦点页签/保留 T-90 搜索词与筛选结果/播报' },
      locEvidence.tabSel === 'true' && locEvidence.tabindex === '0' && locEvidence.focus === 'wbTabEvidence' && locEvidence.search === 'curie' && locEvidence.count === filterBefore.count && locEvidence.visible === filterBefore.visible && locEvidence.visible === 1 && locEvidence.announcer === `已定位到证据卡（${snap.evidenceCards.length} 张）` && locEvidence.panelLabelledby === 'wbTabEvidence',
      { filterBefore, locEvidence });
    await browser.evaluate("(() => { const s = document.getElementById('evSearch'); s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
    await sleep(120);

    // 回到产物页签，定位轨迹
    await browser.evaluate("(() => { document.getElementById('wbTabArtifacts').click(); return true; })()");
    await sleep(160);
    await browser.evaluate("(() => { document.getElementById('wbPanel').scrollTop = 99; const b = document.querySelector('#wbReplayBox [data-replay-locate=\"trace\"]'); b.focus(); b.click(); return true; })()");
    await sleep(200);
    const locTrace = await browser.evaluate("(() => ({ tabSel: document.getElementById('wbTabTrace').getAttribute('aria-selected'), tabindex: document.getElementById('wbTabTrace').getAttribute('tabindex'), focus: document.activeElement && document.activeElement.id, scrollTop: document.getElementById('wbPanel').scrollTop, labelledby: document.getElementById('wbPanel').getAttribute('aria-labelledby'), paneHidden: document.getElementById('wbPaneTrace').hidden, announcer: document.getElementById('announcer').textContent }))()");
    record('cloud-locate-trace', { area, surface, severity: 'P1', ac: 'AC-10', name: '回放定位「查看运行轨迹」：轨迹页签选中/tabindex=0/焦点页签/scrollTop=0/panel aria-labelledby/播报' },
      locTrace.tabSel === 'true' && locTrace.tabindex === '0' && locTrace.focus === 'wbTabTrace' && locTrace.scrollTop === 0 && locTrace.labelledby === 'wbTabTrace' && locTrace.paneHidden === false && locTrace.announcer === '已定位到运行轨迹', locTrace);

    // 回产物页签，定位主张（1440 内嵌保持工作台打开）
    await browser.evaluate("(() => { document.getElementById('wbTabArtifacts').click(); return true; })()");
    await sleep(160);
    await browser.evaluate("(() => { const b = document.querySelector('#wbReplayBox [data-replay-locate=\"claims\"]'); b.focus(); b.click(); return true; })()");
    await sleep(260);
    const locClaims = await browser.evaluate("(() => { const first = document.querySelector('#claimsList .claim-item'); const ae = document.activeElement; const main = document.getElementById('main'); const gc = document.getElementById('gateClaims'); const fold = document.querySelector('[data-gate-fold=\"claim\"]'); const wr = document.getElementById('workbench').getBoundingClientRect(); return { wbOpen: document.getElementById('app').classList.contains('wb-open'), focusFirst: Boolean(first && ae === first), tabindex: first ? first.getAttribute('tabindex') : null, foldOpen: fold ? fold.open : null, announcer: document.getElementById('announcer').textContent, activeBody: ae === document.body, docOverflow: __t92.overflow().doc, inView: Boolean(first && first.getBoundingClientRect().top >= 0 && first.getBoundingClientRect().top < innerHeight), wbW: +wr.width.toFixed(1), scrimShown: document.getElementById('scrim').classList.contains('show') }; })()");
    record('cloud-locate-claims-1440-inline', { area, surface, severity: 'P1', ac: 'AC-10', name: '回放定位「查看主张（M）」：1440 内嵌保持工作台打开、展开主张折叠、滚动并聚焦第一条主张（tabindex=-1）、播报、无溢出' },
      locClaims.wbOpen && locClaims.focusFirst && locClaims.tabindex === '-1' && locClaims.foldOpen === true && locClaims.announcer === `已定位到主张列表（${snap.claims.length} 条）` && !locClaims.activeBody && locClaims.docOverflow <= 0 && locClaims.inView && !locClaims.scrimShown, locClaims);

    // 只读校验（打开详情/定位/预览/复制前后快照与写请求）
    const snapAfter = await cloudGetSnapshot(browser, runId);
    const snapshotAfterReadOnly = JSON.stringify({ run: { status: snapAfter.run.status, id: snapAfter.run.id }, replay: snapAfter.replay, export: snapAfter.export, counts: { ev: snapAfter.evidenceCards.length, claims: snapAfter.claims.length, findings: snapAfter.findings.length, decisions: snapAfter.decisions.length } });
    const writeReqs1 = browser.telemetry.requests.filter((r) => r.method !== 'GET' && !/\/events$/.test(r.url)).length;
    record('cloud-readonly-no-mutation', { area, surface, severity: 'P0', ac: 'AC-11', name: '只读：回放详情/定位/预览/复制不修改运行/回放/导出/证据/主张/决定，不新增写请求，storage 0' },
      snapshotAfterReadOnly === snapshotBeforeReadOnly && writeReqs1 === writeReqs0 && afterSuccess.storage.ls === 0 && afterSuccess.storage.ss === 0,
      { snapshotEqual: snapshotAfterReadOnly === snapshotBeforeReadOnly, writeReqsDelta: writeReqs1 - writeReqs0 });

    // 失败路径（先成功后失败：旧卡保留；焦点不得丢 body）
    await browser.evaluate("(() => { window.__t92RealFetch = window.fetch; window.fetch = function (u, i) { if (String(u).includes('/export')) return Promise.reject(new Error('net')); return window.__t92RealFetch.apply(this, arguments); }; return true; })()");
    await browser.evaluate("(() => { document.getElementById('btnCloudExport').focus(); document.getElementById('btnCloudExport').click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", '失败测试确认弹窗', 2000);
    await browser.evaluate("(() => { const b = document.getElementById('btnExportConfirmOk'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportError').hidden", '导出失败错误块', 5000);
    await sleep(200);
    const failState = await browser.evaluate("(() => { const box = document.getElementById('exportError'); const retry = box.querySelector('[data-retry-export]'); return { role: box.getAttribute('role'), text: box.textContent, retryText: retry ? retry.textContent : null, busy: document.getElementById('exportSection').getAttribute('aria-busy'), btnDisabled: document.getElementById('btnCloudExport').disabled, msg: document.getElementById('exportMessage').textContent, cards: document.querySelectorAll('#exportFiles .export-file').length, hashes: Array.from(document.querySelectorAll('#exportFiles .ef-hash')).map((x) => x.textContent), wbCount: document.getElementById('wbArtifactsCount').textContent, active: __t92.active(), bodyHasSuccess: /导出完成/.test(document.getElementById('exportMessage').textContent) }; })()");
    const oldHashesSame = JSON.stringify(failState.hashes) === JSON.stringify(cards.cards.map((c) => c.hashText));
    record('cloud-export-failure-keeps-old-cards', { area, surface, severity: 'P0', ac: 'AC-21', name: '导出失败（网络错误）：role=alert 文案、无成功文案、aria-busy 清除、按钮恢复、旧导出卡/计数不变、可重试' },
      failState.role === 'alert' && failState.text.includes('导出失败：网络错误，未生成文件。请检查连接后重试。') && failState.retryText === '重试导出' &&
      failState.busy === 'false' && !failState.btnDisabled && failState.msg === '' && failState.cards === 3 && oldHashesSame && failState.wbCount === '3' && !failState.bodyHasSuccess, failState);
    record('cloud-export-focus-after-failure', { area: 'a11y', surface, severity: 'P1', ac: 'AC-25/§4.2.2', name: '导出失败后焦点回到重试按钮或 #btnCloudExport（不落到 document.body）' },
      Boolean(failState.active && !failState.active.isBody && (failState.active.id === 'btnExportRetry' || failState.active.id === 'btnCloudExport')), failState.active);

    // 重试导出：重开确认弹窗且不发请求；Esc 回焦
    const reqsBeforeRetry = browser.telemetry.requests.filter((r) => /\/export$/.test(r.url)).length;
    await browser.evaluate("(() => { const r = document.querySelector('[data-retry-export]'); r.focus(); r.click(); return true; })()");
    await sleep(220);
    const retryState = await browser.evaluate("({ confirmHidden: document.getElementById('exportConfirmModal').hidden, active: __t92.active().id, appInert: document.getElementById('app').hasAttribute('inert') })");
    await browser.pressKey('Escape');
    await sleep(160);
    const retryEsc = await browser.evaluate("({ confirmHidden: document.getElementById('exportConfirmModal').hidden, active: __t92.active().id })");
    record('cloud-export-retry-reopens-confirm', { area, surface, severity: 'P1', ac: 'AC-21', name: '失败后「重试导出」重开确认弹窗（不发请求、初始焦点取消、Esc 回焦）' },
      !retryState.confirmHidden && retryState.active === 'btnExportConfirmCancel' && retryState.appInert && retryEsc.confirmHidden && retryEsc.active === 'btnCloudExport' && (browser.telemetry.requests.filter((r) => /\/export$/.test(r.url)).length - reqsBeforeRetry) === 0, { retryState, retryEsc });

    // HTTP 错误路径（合成 500 + EXPORT_BLOCKED）
    await browser.evaluate("(() => { window.fetch = function (u, i) { if (String(u).includes('/export')) return Promise.resolve(new Response(JSON.stringify({ error: { code: 'EXPORT_BLOCKED', message: '合成业务拒绝' } }), { status: 409, headers: { 'content-type': 'application/json' } })); return window.__t92RealFetch.apply(this, arguments); }; return true; })()");
    await browser.evaluate("(() => { document.getElementById('btnCloudExport').click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", 'HTTP 失败确认弹窗', 2000);
    await browser.evaluate("(() => { document.getElementById('btnExportConfirmOk').click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportError').hidden && document.getElementById('exportError').textContent.includes('EXPORT_BLOCKED')", 'HTTP 导出失败', 5000);
    const httpFail = await browser.evaluate("({ text: document.getElementById('exportError').textContent, msg: document.getElementById('exportMessage').textContent, cards: document.querySelectorAll('#exportFiles .export-file').length, storage: __t92.storageState() })");
    record('cloud-export-failure-http-code', { area, surface, severity: 'P1', ac: 'AC-21', name: '导出失败（HTTP 业务错误）：显示 导出失败：<code> — <message>、无堆栈/内部路径、旧卡保留、storage 0' },
      httpFail.text.includes('导出失败：EXPORT_BLOCKED — 合成业务拒绝') && !/at \w+ \(/.test(httpFail.text) && httpFail.msg === '' && httpFail.cards === 3 && httpFail.storage.ls === 0 && httpFail.storage.ss === 0, httpFail);
    await browser.evaluate("(() => { window.fetch = window.__t92RealFetch; return true; })()");

    // 关闭/重开工作台：保留 3 卡 + 同摘要 + 同哈希
    await browser.evaluate("(() => { document.getElementById('wbTabArtifacts').click(); return true; })()");
    await sleep(160);
    await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) b.click(); return true; })()");
    await sleep(200);
    await browser.evaluate("(() => { const b = document.getElementById('btnWbToggle'); if (b) b.click(); return true; })()");
    await sleep(240);
    const reopen = await browser.evaluate("(() => ({ tabSel: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), cards: document.querySelectorAll('#exportFiles .export-file').length, hashes: Array.from(document.querySelectorAll('#exportFiles .ef-hash')).map((x) => x.textContent), summary: document.getElementById('exportSummaryBar').textContent, gap: document.getElementById('exportSummaryBar').getAttribute('data-gap-count'), storage: __t92.storageState() }))()");
    record('cloud-workbench-close-reopen-persists', { area, surface, severity: 'P1', ac: 'AC-07/AC-08', name: '关闭/重开工作台：保留产物页签 3 张卡、同哈希、同「上次导出」摘要、storage 0' },
      reopen.tabSel === 'true' && reopen.cards === 3 && JSON.stringify(reopen.hashes) === JSON.stringify(cards.cards.map((c) => c.hashText)) && reopen.summary === cards.bar.text && reopen.gap === String(gapCount) && reopen.storage.ls === 0 && reopen.storage.ss === 0, reopen);

    // 合成：降级 + 回放不一致 + 250k Markdown（通过页面 fetch 拦截返回合成响应，不改产品代码）
    const synthMd = buildSyntheticMarkdown();
    const synthSha = sha256(Buffer.from(synthMd, 'utf8'));
    const synthBytes = Buffer.byteLength(synthMd, 'utf8');
    const syntheticReplay = { ...snap.replay, status: 'inconsistent', differences: Array.from({ length: 9 }, (_, i) => ({ path: `artifacts[${i}].payload.hash`, left: 'a', right: 'b' })), note: '合成回放差异（仅审计）' };
    await browser.evaluate(`(() => { window.__t92Net.synthetic = { degraded: true, degradeReasons: ['LLM_TIMEOUT'], replay: ${JSON.stringify(syntheticReplay)}, export: { degraded: true, largeMarkdown: ${JSON.stringify(synthMd)} } }; return true; })()`);
    const reqsBeforeSynth = browser.telemetry.requests.filter((r) => /\/export$/.test(r.url)).length;
    await browser.evaluate("(() => { document.getElementById('btnCloudExport').click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", '合成导出确认弹窗', 2000);
    await browser.evaluate("(() => { document.getElementById('btnExportConfirmOk').click(); return true; })()");
    await browser.waitFor("Array.from(document.querySelectorAll('#exportFiles .export-file .ef-facts')).some((x) => x.textContent.includes('250,000 字符'))", '合成大导出产物卡', 15000);
    await sleep(500);
    const synthCard = await browser.evaluate("(() => { const card = document.querySelector('#exportFiles .export-file[data-export-file=\"research-dossier.md\"]'); const bar = document.getElementById('exportSummaryBar'); const rb = document.getElementById('wbReplayBox'); return { facts: card.querySelector('.ef-facts').textContent, hash: card.querySelector('.ef-hash').textContent, msg: document.getElementById('exportMessage').textContent, bar: bar.textContent, barGap: bar.getAttribute('data-gap-count'), replayTitle: rb.querySelector('.wbr-title') ? rb.querySelector('.wbr-title').textContent : '', replayChip: rb.querySelector('.chip') ? rb.querySelector('.chip').textContent : '', replayText: rb.textContent, replayDetail: document.getElementById('wbReplayDetail') ? document.getElementById('wbReplayDetail').textContent : '' }; })()");
    record('cloud-synthetic-degraded-summary', { area, surface, severity: 'P1', ac: 'AC-22', name: '降级合成：导出成功消息含「本次为降级运行」、摘要条含「含降级说明」、文件仍 3 个且缺口口径不变' },
      synthCard.msg.includes('本次为降级运行') && synthCard.msg.includes(`未解决缺口 ${gapCount} 项`) && synthCard.bar.includes('含降级说明') && synthCard.barGap === String(gapCount) && synthCard.hash === `SHA-256 ${synthSha}`, { msg: synthCard.msg, bar: synthCard.bar, hash: synthCard.hash, expectedSha: synthSha });
    record('cloud-synthetic-replay-inconsistent', { area, surface, severity: 'P1', ac: 'AC-09', name: '回放不一致合成：徽标「回放不一致」、差异最多 8 条 + 「另有 1 处差异」、不出现回放一致' },
      synthCard.replayChip === '回放不一致' && synthCard.replayDetail.includes('artifacts[0].payload.hash') && synthCard.replayDetail.includes('另有 1 处差异，详见 run-bundle.json / cloud-supplement.json') && (synthCard.replayDetail.match(/artifacts\[\d+\]\.payload\.hash/g) || []).length === 8 && !synthCard.replayText.includes('回放一致'), { chip: synthCard.replayChip, detail: synthCard.replayDetail.slice(0, 400) });
    // 确认弹窗降级文案（此时客户端 snapshot 已由 synthetic GET 刷新）
    await browser.evaluate("(() => { document.getElementById('btnCloudExport').click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", '降级确认弹窗', 2000);
    const degradedConfirm = await browser.evaluate("({ degrade: document.getElementById('exportConfirmDegrade').textContent, model: document.getElementById('exportConfirmModel').textContent, gaps: document.getElementById('exportConfirmGapsTitle').textContent, gapIds: Array.from(document.querySelectorAll('#exportConfirmGaps [data-gap-id]')).map((x) => x.getAttribute('data-gap-id')), exportIds: Array.from(document.querySelectorAll('#exportGaps [data-gap-id]')).map((x) => x.getAttribute('data-gap-id')) })");
    record('cloud-export-confirm-degraded-copy', { area, surface, severity: 'P1', ac: 'AC-22/AC-02', name: '确认弹窗降级态：显示「本次为降级运行（N 项原因）」+ 可读原因；缺口列表仍与 #exportGaps 同源' },
      degradedConfirm.degrade === '本次为降级运行（1 项原因）；降级说明会随导出披露。 模型调用超时，已降级' && degradedConfirm.model.includes('模型建议（非证据）') && JSON.stringify(degradedConfirm.gapIds) === JSON.stringify(degradedConfirm.exportIds), degradedConfirm);
    await browser.screenshot('cloud-confirm-degraded-1440.png');
    await browser.pressKey('Escape');
    await sleep(160);
    // 250k 预览截断 + 不执行 HTML + 下载仍完整
    await browser.evaluate("(() => { const b = document.querySelector('#exportFiles [data-preview-file]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportPreviewModal').hidden", '大导出预览', 3000);
    await sleep(200);
    const bigPreview = await browser.evaluate("(() => { const pre = document.getElementById('exportPreviewText'); const note = document.getElementById('exportPreviewTruncNote'); return { meta: document.getElementById('exportPreviewMeta').textContent, preLen: pre.textContent.length, preHead: pre.textContent.slice(0, 120), preChildren: pre.children.length, blocked: pre.querySelectorAll('a,script,iframe,img,link,style').length, noteHidden: note.hidden, noteRole: note.getAttribute('role'), noteText: note.textContent, xss: window.__t92xss, modalImgs: document.querySelectorAll('#exportPreviewModal img, #exportPreviewModal script').length, scrollH: pre.scrollHeight, clientH: pre.clientHeight, overflowY: getComputedStyle(pre).overflowY }; })()");
    await browser.screenshot('cloud-preview-trunc-1440.png');
    await browser.pressKey('Escape');
    await sleep(160);
    // 下载完整 250k（捕获 Blob 文本）
    const dlInfo = await browser.evaluate(`(async () => {
      const origCreate = URL.createObjectURL; const origClick = HTMLAnchorElement.prototype.click;
      let lastBlob = null;
      URL.createObjectURL = function (b) { lastBlob = b; return 'blob:t92-capture'; };
      HTMLAnchorElement.prototype.click = function () {};
      try {
        const btn = document.querySelector('#exportFiles .export-file[data-export-file="research-dossier.md"] [data-download-file]');
        btn.click();
      } finally { URL.createObjectURL = origCreate; HTMLAnchorElement.prototype.click = origClick; }
      if (!lastBlob) return { ok: false };
      const text = await lastBlob.text();
      const bytes = new TextEncoder().encode(text);
      const dig = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(dig)).map((b) => ('0' + b.toString(16)).slice(-2)).join('');
      return { ok: true, len: text.length, bytes: bytes.length, sha: hex };
    })()`);
    record('cloud-preview-200k-truncation-plaintext', { area, surface, severity: 'P0', ac: 'AC-06/AC-24', name: '大导出（250,000 字符）：预览仅显示前 200,000 字符 + role=note 截断说明、textContent 不执行 HTML/无 img/script、可滚动；下载/哈希/字符数仍按完整 250,000' },
      bigPreview.meta.includes('共 250,000 字符') && bigPreview.preLen === 200000 && bigPreview.preHead === synthMd.slice(0, 120) && bigPreview.preChildren === 0 && bigPreview.blocked === 0 &&
      bigPreview.noteHidden === false && bigPreview.noteRole === 'note' && bigPreview.noteText === '文件较大（共 250,000 字符），预览仅显示前 200,000 字符；完整内容请下载原文件。' &&
      bigPreview.xss === undefined && bigPreview.modalImgs === 0 && bigPreview.scrollH > bigPreview.clientH && bigPreview.overflowY === 'auto' &&
      dlInfo.ok && dlInfo.len === 250000 && dlInfo.bytes === synthBytes && dlInfo.sha === synthSha && synthCard.facts.includes(`大小 ${synthBytes.toLocaleString('en-US')} B`) && synthCard.facts.includes('字符数 250,000 字符') && synthCard.hash === `SHA-256 ${synthSha}`,
      { bigPreview: { ...bigPreview, preHead: bigPreview.preHead.slice(0, 40) }, dlInfo, expected: { len: 250000, bytes: synthBytes, sha: synthSha }, facts: synthCard.facts, hash: synthCard.hash });

    // 安全/隐私扫描（DOM/存储/请求/日志/导出）
    const domText = await browser.evaluate("document.documentElement.outerHTML");
    const secretLeaks = {
      fakeKeyInDom: domText.includes(SECRETS.fakeKey), llmKeyInDom: domText.includes(SECRETS.llmKey), metricsInDom: domText.includes(SECRETS.metricsToken),
      fakeKeyInReqs: browser.telemetry.requests.some((r) => r.url.includes(SECRETS.fakeKey) || r.postData.includes(SECRETS.fakeKey)),
      llmKeyInReqs: browser.telemetry.requests.some((r) => r.url.includes(SECRETS.llmKey) || r.postData.includes(SECRETS.llmKey)),
      keyInLogs: app.logs.some((l) => l.includes(SECRETS.llmKey) || l.includes(SECRETS.fakeKey) || l.includes(SECRETS.metricsToken)),
      skInExports: [exportResp.files || {}, JSON.stringify(exportResp.files || {})].some((o) => /\bsk-[A-Za-z0-9_-]{12,}/.test(JSON.stringify(o))),
      secretInExports: JSON.stringify(exportResp.files || {}).includes(SECRETS.llmKey) || JSON.stringify(exportResp.files || {}).includes(SECRETS.fakeKey) || JSON.stringify(exportResp.files || {}).includes(SECRETS.metricsToken),
      authHeaderInExports: /Authorization\s*[:=]|Cookie\s*[:=]/i.test(JSON.stringify(exportResp.files || {}))
    };
    const storageFinal = await browser.evaluate('__t92.storageState()');
    record('cloud-key-not-leaked', { area: 'security', surface, severity: 'P0', ac: 'AC-29', name: 'Key/指标 token 不进入 DOM、网络请求、服务端日志或导出文件' }, Object.values(secretLeaks).every((x) => !x), secretLeaks);
    record('cloud-storage-url-zero', { area: 'security', surface, severity: 'P0', ac: 'AC-28', name: '云端全流程 localStorage/sessionStorage 长度 0、URL 不变' },
      storageFinal.ls === 0 && storageFinal.ss === 0 && storageFinal.href === url0, { storageFinal, url0, hist0 });
    const externalReqs = browser.telemetry.requests.filter((r) => /^https?:/.test(r.url) && !r.url.startsWith(app.base));
    record('cloud-no-external-requests', { area: 'security', surface, severity: 'P1', ac: 'AC-30', name: '云端浏览器仅请求本地 app 自身接口（0 外部请求）' }, externalReqs.length === 0, externalReqs.map((r) => r.url).slice(0, 5));

    // 刷新页面：回入口态、不恢复历史导出
    await browser.navigate(`${app.base}/cloud`);
    await browser.waitFor("document.getElementById('quotaRuns') && !document.getElementById('quotaRuns').textContent.includes('--')", '刷新后入口就绪', 12000);
    const afterReload = await browser.evaluate("(() => ({ entryVisible: !document.getElementById('entryView').hidden, wsHidden: document.getElementById('workspaceView').hidden, files: document.querySelectorAll('#exportFiles .export-file').length, summaryHidden: document.getElementById('exportSummaryBar').hidden, summaryText: document.getElementById('exportSummaryBar').textContent, storage: { ls: localStorage.length, ss: sessionStorage.length, href: location.href }, visibleText: document.body.innerText.includes('上次导出：') }))()");
    record('cloud-reload-no-history', { area, surface, severity: 'P1', ac: 'AC-08', name: '刷新页面回到入口态：不恢复旧导出/摘要（不伪造历史）、storage 0' },
      afterReload.entryVisible && afterReload.wsHidden && afterReload.files === 0 && afterReload.summaryHidden && afterReload.summaryText === '' && afterReload.storage.ls === 0 && afterReload.storage.ss === 0 && !afterReload.visibleText, afterReload);

    // 控制台/页面异常
    record('cloud-1440-console-errors-zero', { area: 'stability', surface, severity: 'P1', ac: 'AC-27', name: '云端 1440 全流程 0 console error / 0 页面异常' },
      browser.telemetry.consoleErrors.length === 0 && browser.telemetry.pageErrors.length === 0, { consoleErrors: browser.telemetry.consoleErrors.slice(0, 5), pageErrors: browser.telemetry.pageErrors.slice(0, 5) });
  } catch (e) {
    record('cloud-1440-scenario-error', { area, surface, severity: 'P0', name: '云端 1440 场景异常' }, false, String(e && e.stack ? e.stack : e));
  } finally {
    await app.close();
  }
}

// ---------------------------------------------------------------------------
// 云端 1024 + T-91 调宽/页签回归
// ---------------------------------------------------------------------------
async function testCloud1024AndT91(browser) {
  const area = 'cloud-1024';
  const surface = 'cloud';
  const vp = { id: '1024x768', w: 1024, h: 768 };
  const { app } = await startCloudScenario(browser, vp, { injectKey: false });
  try {
    await cloudInstallFetchHook(browser);
    await cloudRunToDone(browser);
    // 确认弹窗 1024
    await browser.evaluate("(() => { document.getElementById('btnCloudExport').click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", '1024 确认弹窗', 2000);
    await sleep(160);
    const c1024 = await browser.evaluate("(() => { const m = document.querySelector('#exportConfirmModal .modal'); const r = __t92.rect(m); return { rect: r, docOverflow: __t92.overflow().doc, btnHeights: __t92.qa('#exportConfirmModal button').filter(__t92.displayed).map((b) => Math.round(b.getBoundingClientRect().height)), focus: __t92.active().id, appInert: document.getElementById('app').hasAttribute('inert') }; })()");
    await browser.screenshot('cloud-confirm-1024.png');
    record('cloud-1024-confirm-fits', { area, surface, severity: 'P1', ac: 'AC-27/AC-25', name: '1024 确认弹窗在视口内、无横向溢出、初始焦点取消、背景 inert' },
      c1024.rect.left >= 0 && c1024.rect.right <= 1024 && c1024.rect.top >= 0 && c1024.rect.bottom <= 768 && c1024.docOverflow <= 0 && c1024.focus === 'btnExportConfirmCancel' && c1024.appInert && c1024.btnHeights.every((h) => h >= 32), c1024);
    await browser.evaluate("document.getElementById('btnExportConfirmCancel').click(); true");
    await sleep(160);
    // 导出
    await browser.evaluate("(() => { document.getElementById('btnCloudExport').click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", '1024 确认弹窗2', 2000);
    await browser.evaluate("document.getElementById('btnExportConfirmOk').click(); true");
    await browser.waitFor("document.querySelectorAll('#exportFiles .export-file').length === 3", '1024 产物卡', 15000);
    await sleep(500);
    const a1024 = await browser.evaluate(`(() => {
      const wb = document.getElementById('workbench'); const r = __t92.rect(wb);
      const cards = Array.from(document.querySelectorAll('#exportFiles .export-file'));
      return { open: wb.classList.contains('open'), width: r.w, fixed: getComputedStyle(wb).position, centerW: +document.getElementById('center').getBoundingClientRect().width.toFixed(1),
        centerInert: document.getElementById('center').hasAttribute('inert'), scrim: document.getElementById('scrim').classList.contains('show'), active: __t92.active().id,
        cards: cards.length, badCards: cards.filter((c) => c.scrollWidth > c.clientWidth + 1).length, btnHeights: Array.from(document.querySelectorAll('#exportFiles .ef-actions .btn')).map((b) => Math.round(b.getBoundingClientRect().height)),
        overflow: __t92.overflow(), storage: __t92.storageState(), resizerDisplay: getComputedStyle(document.getElementById('wbResizer')).display, resizerTab: document.getElementById('wbResizer').getAttribute('tabindex'), tabSel: document.getElementById('wbTabArtifacts').getAttribute('aria-selected') };
    })()`);
    await browser.screenshot('cloud-artifacts-1024.png');
    record('cloud-1024-overlay-artifacts', { area, surface, severity: 'P1', ac: 'AC-27/T-91 AC-15', name: '1024 导出后：覆盖式工作台 360px/center 780 不挤压/背景 inert/遮罩/3 卡不溢出/无横向滚动/手柄隐藏不可聚焦/触控高度 ≥32' },
      a1024.open && Math.abs(a1024.width - 360) <= 0.6 && a1024.fixed === 'fixed' && a1024.centerW === 780 && a1024.centerInert && a1024.scrim && a1024.active === 'btnWbClose' && a1024.cards === 3 && a1024.badCards === 0 &&
      a1024.btnHeights.every((h) => h >= 32) && a1024.overflow.doc <= 0 && a1024.storage.ls === 0 && a1024.storage.ss === 0 && a1024.resizerDisplay === 'none' && a1024.resizerTab === '-1' && a1024.tabSel === 'true', a1024);
    // 1024 预览弹窗适配
    await browser.evaluate("(() => { const b = document.querySelector('#exportFiles [data-preview-file]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportPreviewModal').hidden", '1024 预览弹窗', 3000);
    await sleep(160);
    const p1024 = await browser.evaluate("(() => { const r = __t92.rect(document.querySelector('#exportPreviewModal .modal')); const pre = document.getElementById('exportPreviewText'); return { rect: r, docOverflow: __t92.overflow().doc, focus: __t92.active().id, preLen: pre.textContent.length, children: pre.children.length, scrollable: pre.scrollHeight > pre.clientHeight }; })()");
    await browser.screenshot('cloud-preview-1024.png');
    await browser.pressKey('Escape');
    await sleep(160);
    const p1024Esc = await browser.evaluate("({ hidden: document.getElementById('exportPreviewModal').hidden, focus: document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-preview-file') })");
    record('cloud-1024-preview-fits', { area, surface, severity: 'P1', ac: 'AC-27', name: '1024 预览弹窗在视口内、无溢出、纯文本、焦点入 pre 与 Esc 回预览按钮' },
      p1024.rect.left >= 0 && p1024.rect.right <= 1024 && p1024.rect.top >= 0 && p1024.rect.bottom <= 768 && p1024.docOverflow <= 0 && p1024.focus === 'exportPreviewText' && p1024.children === 0 && p1024.scrollable && p1024Esc.hidden && p1024Esc.focus === 'research-dossier.md', { p1024, p1024Esc });

    // 1024 定位「查看主张」：先关闭抽屉、解除 inert/遮罩、聚焦主张、无溢出
    await browser.evaluate("(() => { const b = document.querySelector('#wbReplayBox [data-replay-locate=\"claims\"]'); b.focus(); b.click(); return true; })()");
    await sleep(300);
    const loc1024 = await browser.evaluate("(() => { const first = document.querySelector('#claimsList .claim-item'); const ae = document.activeElement; const wb = document.getElementById('workbench'); return { wbOpen: wb.classList.contains('open'), wbInert: wb.hasAttribute('inert'), scrim: document.getElementById('scrim').classList.contains('show'), centerInert: document.getElementById('center').hasAttribute('inert'), sidebarInert: document.getElementById('sidebar').hasAttribute('inert'), focusFirst: Boolean(first && ae === first), activeBody: ae === document.body, tabindex: first ? first.getAttribute('tabindex') : null, foldOpen: document.querySelector('[data-gate-fold=\"claim\"]').open, announcer: document.getElementById('announcer').textContent, docOverflow: __t92.overflow().doc, storage: __t92.storageState() }; })()");
    record('cloud-1024-locate-claims-closes-overlay', { area, surface, severity: 'P1', ac: 'AC-10', name: '1024 回放定位「查看主张」：关闭覆盖式工作台/遮罩隐藏/解除 center+sidebar inert/聚焦首条主张/无溢出/storage 0' },
      !loc1024.wbOpen && !loc1024.scrim && !loc1024.centerInert && !loc1024.sidebarInert && loc1024.focusFirst && !loc1024.activeBody && loc1024.tabindex === '-1' && loc1024.foldOpen === true && loc1024.announcer.includes('已定位到主张列表') && loc1024.docOverflow <= 0 && loc1024.storage.ls === 0 && loc1024.storage.ss === 0, loc1024);

    // 重开工作台：保留 3 卡
    await browser.evaluate("(() => { document.getElementById('btnWbToggle').click(); return true; })()");
    await sleep(260);
    const reopen1024 = await browser.evaluate("(() => ({ open: document.getElementById('workbench').classList.contains('open'), tabSel: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), cards: document.querySelectorAll('#exportFiles .export-file').length, summary: document.getElementById('exportSummaryBar').textContent, focus: __t92.active().id, scrim: document.getElementById('scrim').classList.contains('show') }))()");
    record('cloud-1024-reopen-keeps-artifacts', { area, surface, severity: 'P1', ac: 'T-91 AC-12', name: '1024 关闭后经工作台按钮重开：保留产物页签与 3 张卡/摘要、焦点入抽屉关闭按钮、遮罩显示' },
      reopen1024.open && reopen1024.tabSel === 'true' && reopen1024.cards === 3 && reopen1024.summary.includes('上次导出：') && reopen1024.focus === 'btnWbClose' && reopen1024.scrim, reopen1024);

    // 1024 页签键盘（Home/End/Arrow）
    await browser.evaluate("document.getElementById('wbTabArtifacts').focus(); true");
    await browser.pressKey('Home');
    const kHome = await browser.evaluate("({ active: document.activeElement.id, sel: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), ti: document.getElementById('wbTabArtifacts').getAttribute('tabindex'), lbl: document.getElementById('wbPanel').getAttribute('aria-labelledby'), scrollTop: document.getElementById('wbPanel').scrollTop })");
    await browser.pressKey('End');
    const kEnd = await browser.evaluate("({ active: document.activeElement.id, sel: document.getElementById('wbTabTrace').getAttribute('aria-selected'), ti: document.getElementById('wbTabTrace').getAttribute('tabindex'), lbl: document.getElementById('wbPanel').getAttribute('aria-labelledby'), scrollTop: document.getElementById('wbPanel').scrollTop, selCount: document.querySelectorAll('[data-wb-tab][aria-selected=\"true\"]').length, tiZero: Array.from(document.querySelectorAll('[data-wb-tab]')).filter((t) => t.getAttribute('tabindex') === '0').map((t) => t.id) })");
    record('cloud-t91-tab-keys-1024', { area: 'regression', surface, severity: 'P1', ac: 'T-91 AC-10', name: 'T-91 页签键盘（1024，四页签）：Home→artifacts、End→trace、焦点/aria-selected/tabindex/aria-labelledby/scrollTop 同步、唯一选中' },
      kHome.active === 'wbTabArtifacts' && kHome.sel === 'true' && kHome.ti === '0' && kHome.lbl === 'wbTabArtifacts' && kHome.scrollTop === 0 &&
      kEnd.active === 'wbTabTrace' && kEnd.sel === 'true' && kEnd.ti === '0' && kEnd.lbl === 'wbTabTrace' && kEnd.scrollTop === 0 && kEnd.selCount === 1 && JSON.stringify(kEnd.tiZero) === JSON.stringify(['wbTabTrace']), { kHome, kEnd });

    // 关闭/重开保留当前页签（trace）
    await browser.evaluate("document.getElementById('wbTabTrace').click(); true");
    await sleep(180);
    await browser.evaluate("document.getElementById('btnWbClose').click(); true");
    await sleep(220);
    const closed1024 = await browser.evaluate("(() => ({ open: document.getElementById('workbench').classList.contains('open'), scrim: document.getElementById('scrim').classList.contains('show'), centerInert: document.getElementById('center').hasAttribute('inert'), active: __t92.active().id, tabsTi: Array.from(document.querySelectorAll('[data-wb-tab]')).map((t) => t.getAttribute('tabindex')), wbInert: document.getElementById('workbench').hasAttribute('inert') }))()");
    await browser.evaluate("document.getElementById('btnWbToggle').click(); true");
    await sleep(260);
    const reopened1024 = await browser.evaluate("(() => ({ open: document.getElementById('workbench').classList.contains('open'), traceSel: document.getElementById('wbTabTrace').getAttribute('aria-selected'), active: __t92.active().id, overflow: __t92.overflow() }))()");
    record('cloud-t91-close-reopen-tab-1024', { area: 'regression', surface, severity: 'P1', ac: 'T-91 AC-12', name: 'T-91 关闭/重开（1024）：关闭后遮罩隐藏/背景解除 inert/工作台 inert/页签全 tabindex=-1；重开保留 trace 页签' },
      !closed1024.open && !closed1024.scrim && !closed1024.centerInert && closed1024.wbInert && closed1024.tabsTi.every((x) => x === '-1') && closed1024.active === 'btnWbToggle' &&
      reopened1024.open && reopened1024.traceSel === 'true' && reopened1024.active === 'btnWbClose' && reopened1024.overflow.doc <= 0, { closed1024, reopened1024 });

    // T-91 调宽（切回 1440 内嵌桌面）
    await browser.setViewport(1440, 900);
    await sleep(300);
    // 若内嵌工作台未开则打开
    const inlineOpen = await browser.evaluate("document.getElementById('app').classList.contains('wb-open')");
    if (!inlineOpen) { await browser.evaluate("document.getElementById('btnWbToggle').click(); true"); await sleep(260); }
    await browser.evaluate("(() => { document.getElementById('wbTabArtifacts').click(); return true; })()");
    await sleep(200);
    const resizerInit = await browser.evaluate("(() => { const r = document.getElementById('wbResizer'); const st = getComputedStyle(r); return { display: st.display, role: r.getAttribute('role'), orientation: r.getAttribute('aria-orientation'), label: r.getAttribute('aria-label'), controls: r.getAttribute('aria-controls'), min: r.getAttribute('aria-valuemin'), max: r.getAttribute('aria-valuemax'), now: r.getAttribute('aria-valuenow'), text: r.getAttribute('aria-valuetext'), tabindex: r.getAttribute('tabindex'), width: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), rect: __t92.rect(r), storage: __t92.storageState() }; })()");
    record('cloud-t91-resizer-attrs-1440', { area: 'regression', surface, severity: 'P1', ac: 'T-91 AC-01/AC-02', name: 'T-91 调宽手柄（1440）：role=separator/aria 300–560–348/valuetext/tabindex=0/默认 348/仅内存' },
      resizerInit.display !== 'none' && resizerInit.role === 'separator' && resizerInit.orientation === 'vertical' && resizerInit.label === '调整工作台宽度' && resizerInit.controls === 'workbench' &&
      resizerInit.min === '300' && resizerInit.max === '560' && resizerInit.now === '348' && resizerInit.text === '348 像素' && resizerInit.tabindex === '0' && Math.abs(resizerInit.width - 348) <= 0.6 && resizerInit.storage.ls === 0, resizerInit);
    // 键盘：ArrowLeft -16 → 332；Shift+ArrowLeft -48 → 300 clamp；Home 300；ArrowRight +16；End 560；Enter 348
    await browser.evaluate("document.getElementById('wbResizer').focus(); true");
    await browser.pressKey('ArrowLeft');
    const w332 = await browser.evaluate("(() => ({ w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), text: document.getElementById('wbResizer').getAttribute('aria-valuetext') }))()");
    await browser.pressKey('ArrowLeft', { shift: true });
    const w300 = await browser.evaluate("(() => ({ w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), overflow: __t92.overflow(), badCards: Array.from(document.querySelectorAll('#exportFiles .export-file')).filter((c) => c.scrollWidth > c.clientWidth + 1).length, hashFull: Array.from(document.querySelectorAll('#exportFiles .ef-hash')).every((x) => /[0-9a-f]{64}/.test(x.textContent)), replayBox: !document.getElementById('wbReplayBox').hidden, focus: __t92.active().id }))()");
    await browser.screenshot('cloud-artifacts-w300-1440.png');
    await browser.pressKey('ArrowRight');
    const w316 = await browser.evaluate("({ now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1) })");
    await browser.pressKey('End');
    const w560 = await browser.evaluate("(() => ({ w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), max: document.getElementById('wbResizer').getAttribute('aria-valuemax'), centerW: +document.getElementById('center').getBoundingClientRect().width.toFixed(1), overflow: __t92.overflow(), gateCols: getComputedStyle(document.getElementById('gateGrid')).gridTemplateColumns.split(' ').filter(Boolean).length, focus: __t92.active().id, replayBox: !document.getElementById('wbReplayBox').hidden, cards: document.querySelectorAll('#exportFiles .export-file').length }))()");
    await browser.pressKey('Home');
    const wHome = await browser.evaluate("({ w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), now: document.getElementById('wbResizer').getAttribute('aria-valuenow') })");
    await browser.pressKey('Enter');
    const wEnter = await browser.evaluate("({ w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), now: document.getElementById('wbResizer').getAttribute('aria-valuenow') })");
    // 双击复位
    await browser.evaluate("document.getElementById('wbResizer').focus(); true");
    await browser.pressKey('ArrowRight');
    await browser.pressKey('ArrowRight');
    const w380 = await browser.evaluate("document.getElementById('wbResizer').getAttribute('aria-valuenow')");
    const rr = await browser.evaluate("__t92.rect(document.getElementById('wbResizer'))");
    await browser.mouseDblClick(rr.left + rr.w / 2, rr.top + rr.h / 2);
    const wDbl = await browser.evaluate("({ now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1) })");
    record('cloud-t91-resizer-keyboard-dblclick', { area: 'regression', surface, severity: 'P1', ac: 'T-91 AC-02/AC-03/AC-04', name: 'T-91 调宽键盘与双击：±16/Shift±48 钳制 300–560/Home/End/Enter 复位/双击复位；调宽到 300 仍不溢出且不清空回放/产物卡、焦点留在手柄' },
      w332.now === '332' && Math.abs(w332.w - 332) <= 0.6 && w332.text === '332 像素' &&
      w300.now === '300' && Math.abs(w300.w - 300) <= 0.6 && w300.overflow.doc <= 0 && w300.badCards === 0 && w300.hashFull && w300.replayBox && w300.focus === 'wbResizer' &&
      w316.now === '316' && w560.now === '560' && Math.abs(w560.w - 560) <= 0.6 && w560.max === '560' && w560.centerW === 636 && w560.overflow.doc <= 0 && w560.gateCols === 1 && w560.focus === 'wbResizer' && w560.replayBox && w560.cards === 3 &&
      wHome.now === '300' && wEnter.now === '348' && Math.abs(wEnter.w - 348) <= 0.6 && w380 === '380' && wDbl.now === '348' && Math.abs(wDbl.w - 348) <= 0.6,
      { w332, w300: { ...w300, overflow: w300.overflow }, w316, w560: { ...w560, overflow: w560.overflow }, wHome, wEnter, w380, wDbl });
    // 拖拽：向左拖 100px → 448；向右拖 600px → 300 clamp
    const rr2 = await browser.evaluate("__t92.rect(document.getElementById('wbResizer'))");
    await browser.mouseDrag(rr2.left + rr2.w / 2, rr2.top + rr2.h / 2, rr2.left + rr2.w / 2 - 100, rr2.top + rr2.h / 2, 6);
    const wDrag = await browser.evaluate("(() => ({ now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), dragging: document.body.classList.contains('wb-resizing') }))()");
    const rr3 = await browser.evaluate("__t92.rect(document.getElementById('wbResizer'))");
    await browser.mouseDrag(rr3.left + rr3.w / 2, rr3.top + rr3.h / 2, rr3.left + rr3.w / 2 + 700, rr3.top + rr3.h / 2, 8);
    const wDragMin = await browser.evaluate("(() => ({ now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), overflow: __t92.overflow().doc }))()");
    record('cloud-t91-resizer-pointer-drag', { area: 'regression', surface, severity: 'P1', ac: 'T-91 AC-03', name: 'T-91 指针拖拽：向左拖变宽、向右拖钳制 300、ARIA 与实际宽度同步、拖动结束清理状态' },
      Math.abs(Number(wDrag.now) - 448) <= 4 && Math.abs(wDrag.w - Number(wDrag.now)) <= 1.5 && !wDrag.dragging && wDragMin.now === '300' && Math.abs(wDragMin.w - 300) <= 0.6 && wDragMin.overflow <= 0, { wDrag, wDragMin });
    await browser.evaluate("document.getElementById('wbResizer').focus(); true");
    await browser.pressKey('End');
    // 内存态：1440(560) → 1024 覆盖式不修改内存 → 回 1440 恢复 560
    await browser.setViewport(1024, 768);
    await sleep(320);
    await browser.evaluate("(() => { const b = document.getElementById('btnWbToggle'); if (b) b.click(); return true; })()");
    await sleep(320);
    const mem1024 = await browser.evaluate("(() => { const wb = document.getElementById('workbench'); const r = document.getElementById('wbResizer'); return { open: wb.classList.contains('open'), w: +wb.getBoundingClientRect().width.toFixed(1), resizerDisplay: getComputedStyle(r).display, now: r.getAttribute('aria-valuenow'), overflow: __t92.overflow().doc, storage: __t92.storageState() }; })()");
    await browser.setViewport(1440, 900);
    await sleep(320);
    const mem1440 = await browser.evaluate("(() => ({ open: document.getElementById('app').classList.contains('wb-open'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), max: document.getElementById('wbResizer').getAttribute('aria-valuemax'), resizerDisplay: getComputedStyle(document.getElementById('wbResizer')).display, overflow: __t92.overflow().doc }))()");
    record('cloud-t91-width-memory-1440-1024', { area: 'regression', surface, severity: 'P1', ac: 'T-91 AC-16', name: 'T-91 宽度仅内存：1440 调 560 → 1024 覆盖式 360 不修改内存 → 回 1440 恢复 560；storage 0、无溢出' },
      mem1024.open && Math.abs(mem1024.w - 360) <= 0.6 && mem1024.resizerDisplay === 'none' && mem1024.now === '560' && mem1024.overflow <= 0 && mem1024.storage.ls === 0 &&
      mem1440.open && Math.abs(mem1440.w - 560) <= 0.6 && mem1440.now === '560' && mem1440.max === '560' && mem1440.resizerDisplay !== 'none' && mem1440.overflow <= 0, { mem1024, mem1440 });
    // 关闭重开保持宽度
    await browser.evaluate("document.getElementById('btnWbClose').click(); true");
    await sleep(220);
    await browser.evaluate("document.getElementById('btnWbToggle').click(); true");
    await sleep(260);
    const memReopen = await browser.evaluate("({ w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), tabSel: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), cards: document.querySelectorAll('#exportFiles .export-file').length, storage: __t92.storageState() })");
    record('cloud-t91-width-close-reopen', { area: 'regression', surface, severity: 'P2', ac: 'T-91 AC-12', name: 'T-91 关闭重开保持宽度 560 与产物页签/3 卡；storage 0' },
      Math.abs(memReopen.w - 560) <= 0.6 && memReopen.now === '560' && memReopen.tabSel === 'true' && memReopen.cards === 3 && memReopen.storage.ls === 0, memReopen);
    // 1200 视口有效最大 536
    await browser.setViewport(1200, 800);
    await sleep(320);
    await browser.evaluate("document.getElementById('wbResizer').focus(); true");
    await browser.pressKey('End');
    const eff1200 = await browser.evaluate("({ now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), max: document.getElementById('wbResizer').getAttribute('aria-valuemax'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), centerW: +document.getElementById('center').getBoundingClientRect().width.toFixed(1), overflow: __t92.overflow().doc })");
    record('cloud-t91-effective-max-1200', { area: 'regression', surface, severity: 'P2', ac: 'T-91 AC-03', name: 'T-91 1200 视口 End：有效最大 536、center≥420、ARIA 同步、无溢出' },
      eff1200.now === '536' && eff1200.max === '536' && Math.abs(eff1200.w - 536) <= 0.6 && eff1200.centerW === 420 && eff1200.overflow <= 0, eff1200);

    // reduced-motion：T-91 手柄 + T-92 新元素
    await browser.setViewport(1440, 900);
    await browser.setReducedMotion(true);
    await browser.evaluate("(() => { document.getElementById('wbResizer').focus(); return true; })()");
    const rm = await browser.evaluate("(() => { const pick = (sel) => { const el = document.querySelector(sel); if (!el) return null; const s = getComputedStyle(el); return { dur: s.transitionDuration, prop: s.transitionProperty, anim: s.animationName }; }; return { line: pick('.wb-resizer-line'), summary: pick('#exportSummaryBar'), replay: pick('#wbReplayBox'), file: pick('.export-file'), modal: pick('#exportConfirmModal .modal'), preview: pick('#exportPreviewText') }; })()");
    const rmOk = Object.values(rm).every((x) => !x || x.dur === '0s' || x.prop === 'none' || x.anim === 'none');
    record('cloud-reduced-motion-new-elements', { area: 'a11y', surface, severity: 'P1', ac: 'AC-26', name: 'prefers-reduced-motion：T-92 摘要条/回放块/文件卡/弹窗/预览与 T-91 手柄过渡为 0s/none' }, rmOk, rm);
    await browser.setReducedMotion(false);
    // focus-visible 实色 2px（T-92 按钮）
    await browser.evaluate("(() => { const b = document.querySelector('#exportFiles [data-copy-hash]'); b.focus(); return true; })()");
    const fv = await browser.evaluate("(() => { const b = document.querySelector('#exportFiles [data-copy-hash]'); const s = getComputedStyle(b); return { width: s.outlineWidth, style: s.outlineStyle, color: s.outlineColor }; })()");
    record('cloud-focus-visible-outline', { area: 'a11y', surface, severity: 'P2', ac: 'AC-25', name: '新增按钮 :focus-visible 为 2px 实色轮廓' },
      parseFloat(fv.width) >= 2 && fv.style === 'solid' && fv.color !== 'rgba(0, 0, 0, 0)', fv);
    record('cloud-1024-console-errors-zero', { area: 'stability', surface, severity: 'P1', name: '云端 1024 场景 0 console error / 0 页面异常' },
      browser.telemetry.consoleErrors.length === 0 && browser.telemetry.pageErrors.length === 0, { consoleErrors: browser.telemetry.consoleErrors.slice(0, 5), pageErrors: browser.telemetry.pageErrors.slice(0, 5) });
  } catch (e) {
    record('cloud-1024-scenario-error', { area, surface, severity: 'P0', name: '云端 1024/T-91 场景异常' }, false, String(e && e.stack ? e.stack : e));
  } finally {
    await app.close();
  }
}

// ---------------------------------------------------------------------------
// 云端 320 移动端
// ---------------------------------------------------------------------------
async function testCloud320(browser) {
  const area = 'cloud-320';
  const surface = 'cloud';
  const vp = { id: '320x640', w: 320, h: 640 };
  const { app } = await startCloudScenario(browser, vp, { injectKey: false });
  try {
    await cloudInstallFetchHook(browser);
    const { runId } = await cloudRunToDone(browser);
    // 320 交叉定位回归：主张→证据打开抽屉、焦点目标、返回条
    await browser.evaluate("(() => { const d = document.querySelector('#gateSection details[data-gate-fold=\"claim\"]'); if (d) d.open = true; return true; })()");
    const t90 = await browser.evaluate(`(() => {
      const li = document.querySelector('#claimsList li.claim-item[data-claim-id="clm-001"]');
      const btn = li ? li.querySelector('[data-jump-evidence]') : null;
      if (!btn) return { found: false };
      btn.focus(); btn.click();
      const wb = document.getElementById('workbench'); const card = document.querySelector('#sourcesList .evidence-card.is-crosslink-target'); const ae = document.activeElement;
      return { found: true, open: wb.classList.contains('open'), cardId: card ? card.getAttribute('data-evidence-id') : null, focusCard: Boolean(card && ae && (ae === card || card.contains(ae))), backVisible: !document.getElementById('wbCrosslinkBack').hidden, centerInert: document.getElementById('center').hasAttribute('inert'), scrim: document.getElementById('scrim').classList.contains('show') };
    })()`);
    await sleep(240);
    const back320 = await browser.evaluate("(() => { const b = document.querySelector('#wbCrosslinkBack [data-crosslink-back]'); if (b) b.click(); const claim = document.getElementById('claim-clm-001'); return { claimHighlighted: Boolean(claim && claim.classList.contains('is-crosslink-target')), focusClaim: Boolean(claim && document.activeElement === claim), wbOpen: document.getElementById('workbench').classList.contains('open'), backHidden: document.getElementById('wbCrosslinkBack').hidden }; })()");
    await sleep(160);
    record('cloud-320-t90-crosslink-regression', { area: 'regression', surface, severity: 'P1', ac: 'T-90 回归', name: 'T-90 回归（320）：主张→证据自动开抽屉/目标高亮聚焦/返回条→返回主张；背景 inert/遮罩' },
      t90.found && t90.open && t90.cardId && t90.focusCard && t90.backVisible && t90.centerInert && t90.scrim && back320.claimHighlighted && back320.focusClaim && !back320.wbOpen && back320.backHidden, { t90, back320 });
    await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) b.click(); return true; })()");
    await sleep(200);

    // 确认弹窗 320
    await browser.evaluate("(() => { document.getElementById('btnCloudExport').click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", '320 确认弹窗', 2000);
    await sleep(180);
    const c320 = await browser.evaluate("(() => { const m = document.querySelector('#exportConfirmModal .modal'); const r = __t92.rect(m); const btns = __t92.qa('#exportConfirmModal .modal-actions button').filter(__t92.displayed).map((b) => ({ id: b.id, h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width), rect: __t92.rect(b) })); return { rect: r, docOverflow: __t92.overflow(), btns, focus: __t92.active().id, appInert: document.getElementById('app').hasAttribute('inert'), closeSize: __t92.rect(document.getElementById('btnExportConfirmClose')) }; })()");
    await browser.screenshot('cloud-confirm-320.png');
    record('cloud-320-confirm-modal-fit', { area, surface, severity: 'P1', ac: 'AC-27/AC-25', name: '320 确认弹窗：矩形在 320×640 内、无横向溢出、按钮 ≥40px、关闭按钮 ≥40×40、初始焦点取消' },
      c320.rect.left >= 0 && c320.rect.right <= 320 && c320.rect.top >= 0 && c320.rect.bottom <= 640 && c320.docOverflow.doc <= 0 && c320.btns.every((b) => b.h >= 40) && c320.focus === 'btnExportConfirmCancel' && c320.appInert, c320);
    record('cloud-320-confirm-close-touch', { area: 'a11y', surface, severity: 'P2', ac: 'AC-27/§4.7', name: '320 确认弹窗右上关闭按钮触控 ≥40×40（§4.7 关闭按钮 ≥40×40）' },
      c320.closeSize.w >= 40 && c320.closeSize.h >= 40, c320.closeSize);
    await browser.evaluate("document.getElementById('btnExportConfirmOk').click(); true");
    await browser.waitFor("document.querySelectorAll('#exportFiles .export-file').length === 3", '320 产物卡', 15000);
    await sleep(600);
    const a320 = await browser.evaluate(`(() => {
      const wb = document.getElementById('workbench'); const r = __t92.rect(wb); const cards = Array.from(document.querySelectorAll('#exportFiles .export-file'));
      const badCards = cards.filter((c) => c.scrollWidth > c.clientWidth + 1 || Array.from(c.querySelectorAll('.ef-hash,.ef-facts,.ef-name')).some((x) => x.scrollWidth > x.clientWidth + 1));
      const btns = Array.from(document.querySelectorAll('#exportFiles .ef-actions .btn')).map((b) => ({ text: b.textContent, h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width), rect: __t92.rect(b) }));
      return { open: wb.classList.contains('open'), width: r.w, cards: cards.length, badCards: badCards.length, hashes: cards.map((c) => c.querySelector('.ef-hash').textContent), btns, overflow: __t92.overflow(), storage: __t92.storageState(), active: __t92.active().id, scrim: document.getElementById('scrim').classList.contains('show'), count: document.getElementById('wbArtifactsCount').textContent };
    })()`);
    await browser.screenshot('cloud-artifacts-320.png');
    record('cloud-320-artifacts-cards', { area, surface, severity: 'P1', ac: 'AC-27/AC-16', name: '320 产物抽屉：宽 294.4、3 卡完整哈希折行不溢出、按钮 ≥40px、无横向滚动、焦点入关闭按钮、遮罩/计数 3' },
      a320.open && Math.abs(a320.width - 294.4) <= 0.8 && a320.cards === 3 && a320.badCards === 0 && a320.hashes.every((h) => /[0-9a-f]{64}/.test(h)) && a320.btns.every((b) => b.h >= 40 && b.w > 0) &&
      a320.overflow.doc <= 0 && a320.storage.ls === 0 && a320.storage.ss === 0 && a320.active === 'btnWbClose' && a320.scrim && a320.count === '3', { ...a320, hashes: a320.hashes.map((h) => h.slice(0, 24) + '…') });

    // 320 预览弹窗
    await browser.evaluate("(() => { const b = document.querySelector('#exportFiles [data-preview-file]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("!document.getElementById('exportPreviewModal').hidden", '320 预览弹窗', 3000);
    await sleep(200);
    const p320 = await browser.evaluate("(() => { const r = __t92.rect(document.querySelector('#exportPreviewModal .modal')); const pre = document.getElementById('exportPreviewText'); const s = getComputedStyle(pre); const cr = __t92.rect(document.getElementById('btnExportPreviewClose')); return { rect: r, docOverflow: __t92.overflow().doc, focus: __t92.active().id, preLen: pre.textContent.length, children: pre.children.length, maxH: s.maxHeight, overflowY: s.overflowY, scrollable: pre.scrollHeight > pre.clientHeight, overflowWrap: s.overflowWrap, closeSize: cr }; })()");
    await browser.screenshot('cloud-preview-320.png');
    await browser.pressKey('Escape');
    await sleep(160);
    const p320Esc = await browser.evaluate("({ hidden: document.getElementById('exportPreviewModal').hidden, focus: document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-preview-file'), appInert: document.getElementById('app').hasAttribute('inert') })");
    record('cloud-320-preview-modal-fit', { area, surface, severity: 'P1', ac: 'AC-27/AC-06', name: '320 预览弹窗：在 320×640 内、pre 内部滚动且 max-height ≤ 56vh/360px、无溢出、Esc 回预览按钮' },
      p320.rect.left >= 0 && p320.rect.right <= 320 && p320.rect.top >= 0 && p320.rect.bottom <= 640 && p320.docOverflow <= 0 && p320.focus === 'exportPreviewText' && p320.children === 0 && p320.overflowY === 'auto' && p320.scrollable && p320Esc.hidden && p320Esc.focus === 'research-dossier.md' && !p320Esc.appInert, p320);
    record('cloud-320-preview-close-touch', { area: 'a11y', surface, severity: 'P2', ac: 'AC-27/§4.7', name: '320 预览弹窗右上关闭按钮触控 ≥40×40（§4.7 关闭按钮 ≥40×40）' },
      p320.closeSize.w >= 40 && p320.closeSize.h >= 40, p320.closeSize);

    // 320 复制哈希（成功/失败）
    await browser.evaluate("(() => { window.__t92Copied = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__t92Copied = t; return Promise.resolve(); } }, configurable: true }); const b = document.querySelector('#exportFiles [data-copy-hash]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("document.querySelector('#exportFiles [data-copy-hash]').textContent === '已复制'", '320 复制成功', 3000);
    const c320ok = await browser.evaluate("(() => { const card = document.querySelector('#exportFiles .export-file'); const b = card.querySelector('[data-copy-hash]'); return { copied: window.__t92Copied, sha: card.querySelector('.ef-hash').textContent.replace(/^SHA-256 /, ''), text: b.textContent, focus: document.activeElement === b, h: Math.round(b.getBoundingClientRect().height) }; })()");
    await browser.evaluate("(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }); const cards = document.querySelectorAll('#exportFiles .export-file'); const b = cards[2].querySelector('[data-copy-hash]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("document.querySelectorAll('#exportFiles .export-file')[2].querySelector('[data-copy-hash]').textContent === '复制失败'", '320 复制失败', 3000);
    const c320fail = await browser.evaluate("(() => { const card = document.querySelectorAll('#exportFiles .export-file')[2]; const b = card.querySelector('[data-copy-hash]'); const ta = card.querySelector('.ef-copy-fallback'); return { text: b.textContent, ta: ta ? ta.value : '', sha: card.querySelector('.ef-hash').textContent.replace(/^SHA-256 /, ''), focus: document.activeElement === b, overflow: __t92.overflow().doc }; })()");
    record('cloud-320-copy-hash', { area, surface, severity: 'P1', ac: 'AC-05', name: '320 复制哈希成功/失败：写入完整哈希、按钮反馈与焦点、失败只读回退区不撑破抽屉' },
      c320ok.copied === c320ok.sha && c320ok.text === '已复制' && c320ok.focus && c320ok.h >= 40 && c320fail.text === '复制失败' && c320fail.ta === c320fail.sha && c320fail.focus && c320fail.overflow <= 0, { c320ok, c320fail });

    // 320 定位「查看主张」：关闭抽屉、解除 inert、聚焦首条主张、无溢出
    await browser.evaluate("(() => { const b = document.querySelector('#wbReplayBox [data-replay-locate=\"claims\"]'); b.focus(); b.click(); return true; })()");
    await sleep(300);
    const loc320 = await browser.evaluate("(() => { const first = document.querySelector('#claimsList .claim-item'); const ae = document.activeElement; const wb = document.getElementById('workbench'); return { wbOpen: wb.classList.contains('open'), scrim: document.getElementById('scrim').classList.contains('show'), centerInert: document.getElementById('center').hasAttribute('inert'), sidebarInert: document.getElementById('sidebar').hasAttribute('inert'), focusFirst: Boolean(first && ae === first), activeBody: ae === document.body, tabindex: first ? first.getAttribute('tabindex') : null, announcer: document.getElementById('announcer').textContent, overflow: __t92.overflow(), storage: __t92.storageState() }; })()");
    record('cloud-320-locate-claims', { area, surface, severity: 'P1', ac: 'AC-10', name: '320 回放定位「查看主张」：关闭抽屉/遮罩隐藏/解除 center+sidebar inert/聚焦首条主张/焦点不落 body/无溢出/storage 0' },
      !loc320.wbOpen && !loc320.scrim && !loc320.centerInert && loc320.sidebarInert && loc320.focusFirst && !loc320.activeBody && loc320.tabindex === '-1' && loc320.announcer.includes('已定位到主张列表') && loc320.overflow.doc <= 0 && loc320.storage.ls === 0 && loc320.storage.ss === 0, loc320);
    // 重开抽屉保留产物卡 + 320 页签键盘
    await browser.evaluate("(() => { document.getElementById('btnWbToggle').click(); return true; })()");
    await sleep(260);
    const reopen320 = await browser.evaluate("(() => ({ open: document.getElementById('workbench').classList.contains('open'), cards: document.querySelectorAll('#exportFiles .export-file').length, active: __t92.active().id, overflow: __t92.overflow().doc, w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1) }))()");
    await browser.evaluate("document.getElementById('wbTabArtifacts').focus(); true");
    await browser.pressKey('ArrowLeft');
    const kLeft = await browser.evaluate("({ active: document.activeElement.id, sel: document.getElementById('wbTabTrace').getAttribute('aria-selected'), ti: document.getElementById('wbTabTrace').getAttribute('tabindex'), lbl: document.getElementById('wbPanel').getAttribute('aria-labelledby') })");
    await browser.pressKey('ArrowRight');
    const kRight = await browser.evaluate("({ active: document.activeElement.id, sel: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), lbl: document.getElementById('wbPanel').getAttribute('aria-labelledby') })");
    record('cloud-320-reopen-tab-keys', { area: 'regression', surface, severity: 'P1', ac: 'T-91 AC-10/AC-12', name: '320 重开抽屉保留 3 卡；页签键盘 ArrowLeft 回绕到 trace、ArrowRight 回 artifacts，焦点/aria/labelledby 同步' },
      reopen320.open && reopen320.cards === 3 && reopen320.active === 'btnWbClose' && reopen320.overflow <= 0 && Math.abs(reopen320.w - 294.4) <= 0.8 &&
      kLeft.active === 'wbTabTrace' && kLeft.sel === 'true' && kLeft.ti === '0' && kLeft.lbl === 'wbTabTrace' && kRight.active === 'wbTabArtifacts' && kRight.sel === 'true' && kRight.lbl === 'wbTabArtifacts', { reopen320, kLeft, kRight });
    const dup320 = await browser.evaluate('__t92.dupIds()');
    record('cloud-320-no-dup-ids', { area: 'a11y', surface, severity: 'P1', ac: 'AC-25', name: '云端 320 无重复 ID' }, dup320.dupCount === 0, dup320);
    record('cloud-320-console-errors-zero', { area: 'stability', surface, severity: 'P1', name: '云端 320 场景 0 console error / 0 页面异常' },
      browser.telemetry.consoleErrors.length === 0 && browser.telemetry.pageErrors.length === 0, { consoleErrors: browser.telemetry.consoleErrors.slice(0, 5), pageErrors: browser.telemetry.pageErrors.slice(0, 5) });
  } catch (e) {
    record('cloud-320-scenario-error', { area, surface, severity: 'P0', name: '云端 320 场景异常' }, false, String(e && e.stack ? e.stack : e));
  } finally {
    await app.close();
  }
}

// ---------------------------------------------------------------------------
// 离线 Harness 通用流程
// ---------------------------------------------------------------------------
async function openOfflineReady(browser, vp) {
  await browser.setViewport(vp.w, vp.h);
  browser.resetTelemetry();
  await browser.navigate(pathToFileURL(join(root, 'release/study-agent-harness.html')).href);
  await browser.waitFor("document.getElementById('btnLoadDemo')", '离线欢迎入口', 12000);
  await browser.evaluate(PAGE_HELPERS);
  await browser.evaluate("document.getElementById('btnLoadDemo').click(); true");
  await browser.waitFor("document.getElementById('statusChip') && document.getElementById('statusChip').textContent.includes('等待人工')", '离线到达人工闸门', 30000);
  await sleep(380);
  for (let guard = 0; guard < 8; guard += 1) {
    const open = await browser.evaluate("Array.from(document.querySelectorAll('#gateCard [data-gate-action=\"accept\"]')).map(function (e) { return e.getAttribute('data-finding'); })");
    if (!open.length) break;
    await browser.evaluate(`(() => { const b = document.querySelector('#gateCard [data-gate-action="accept"][data-finding="${open[0]}"]'); if (b) { b.focus(); b.click(); } return true; })()`);
    await sleep(320);
  }
  await browser.waitFor("document.getElementById('statusChip').textContent.includes('可定稿')", '离线可定稿', 10000);
  await sleep(300);
}

async function offlineInstallHooks(browser) {
  // 通过 Debugger 在 openExportModal 调用帧注入只读引用（离线 app 为闭包 IIFE，无全局 view）
  const r = await browser.closureEval(
    'function openExportModal(kind, triggerEl)',
    "(() => { const b = document.querySelector('#finalizeCard [data-export]'); if (b) { b.focus(); b.click(); } return true; })()",
    "window.__t92T = { view: view, snap: snap, renderWorkbench: renderWorkbench }; window.__origExportRun = view.runtime.exportRun; 'ok'"
  );
  await sleep(650);
  return r;
}

async function offlineCloseModal(browser) {
  await browser.evaluate("(() => { const b = document.getElementById('btnCloseModal2') || document.getElementById('btnCloseModal'); if (b) b.click(); return true; })()");
  await sleep(380);
}

// 捕获下载内容（不真实落盘）：替换 URL.createObjectURL + anchor.click
async function offlineCaptureDownloads(browser, names) {
  await browser.evaluate(`(() => {
    if (window.__t92Dl) return true;
    window.__t92Dl = { blobs: {}, order: [] };
    const origCreate = URL.createObjectURL;
    window.__t92OrigCreateObjectURL = origCreate;
    URL.createObjectURL = function (blob) { window.__t92Dl.lastBlob = blob; return 'blob:t92-capture'; };
    const origClick = HTMLAnchorElement.prototype.click;
    window.__t92OrigAnchorClick = origClick;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) { window.__t92Dl.blobs[this.download] = window.__t92Dl.lastBlob; window.__t92Dl.order.push(this.download); return; }
      return origClick.apply(this, arguments);
    };
    return true;
  })()`);
  const out = {};
  for (const name of names) {
    await browser.evaluate(`(() => { const b = document.querySelector('#exportModal [data-download="${name}"]'); if (b) b.click(); return true; })()`);
    await sleep(140);
  }
  const captured = await browser.evaluate(`(async () => {
    const out = {};
    for (const name of ${JSON.stringify(names)}) {
      const blob = window.__t92Dl.blobs[name];
      if (!blob) { out[name] = null; continue; }
      const text = await blob.text();
      const bytes = new TextEncoder().encode(text);
      const dig = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(dig)).map((b) => ('0' + b.toString(16)).slice(-2)).join('');
      out[name] = { text, chars: text.length, bytes: bytes.length, sha: hex };
    }
    return out;
  })()`);
  for (const n of names) out[n] = captured[n];
  return out;
}

// ---------------------------------------------------------------------------
// 离线 1440：导出弹窗/哈希/预览/复制/失败态/回放/引用定位 + T-91 调宽页签
// ---------------------------------------------------------------------------
async function testOffline1440(browser) {
  const area = 'offline-export';
  const surface = 'offline';
  const vp = { id: '1440x900', w: 1440, h: 900 };
  await browser.setViewport(vp.w, vp.h);
  browser.resetTelemetry();
  await browser.navigate(pathToFileURL(join(root, 'release/study-agent-harness.html')).href);
  await browser.waitFor("document.getElementById('btnLoadDemo')", '离线入口', 12000);
  await browser.evaluate(PAGE_HELPERS);
  try {
    // 空闲态：打开工作台产物页签不应出现 #wbReplayBox
    await browser.evaluate("document.getElementById('btnWbToggle').click(); true");
    await sleep(300);
    const idleBox = await browser.evaluate("({ tab: document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]') && document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]').getAttribute('data-wb-tab'), box: Boolean(document.getElementById('wbReplayBox')) })");
    record('offline-idle-no-replay-box', { area, surface, severity: 'P2', ac: 'AC-17', name: '离线空闲态默认页签 evidence（T-93 D-01）不显示回放记录块（无假回放）' }, idleBox.tab === 'evidence' && !idleBox.box, idleBox);
    await browser.evaluate("document.getElementById('btnWbToggle').click(); true");
    await sleep(220);

    await openOfflineReady(browser, vp);
    // 在 ready 态先打开产物页签，随后导出（复现“产物页签常驻跨 ready→done”路径）
    await browser.evaluate("document.getElementById('btnWbToggle').click(); true");
    await sleep(280);
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-artifacts'); if (t) t.click(); return true; })()");
    await sleep(420);
    const preBox = await browser.evaluate("(() => { const b = document.getElementById('wbReplayBox'); return { exists: Boolean(b), text: b ? b.textContent.replace(/\\s+/g, ' ').slice(0, 200) : null }; })()");
    record('offline-replay-box-pre-export', { area, surface, severity: 'P1', ac: 'AC-17', name: '离线产物页签顶部 #wbReplayBox：标题「回放记录（只读）」/运行 ID/引擎/对比计数/操作行（档案未生成时回放未检查）' },
      preBox.exists && preBox.text.includes('回放记录（只读）') && preBox.text.includes('运行 ID run-001') && preBox.text.includes('引擎 study-agent-harness@') && preBox.text.includes('回放本次运行') && preBox.text.includes('查看运行轨迹') && preBox.text.includes('查看证据') && preBox.text.includes('查看主张'), preBox);

    // 打开导出弹窗（通过 Debugger 注入闭包引用并同时打开弹窗）
    const hook = await offlineInstallHooks(browser);
    await browser.waitFor("document.getElementById('exportModal') && !document.getElementById('exportModal').hidden && document.getElementById('exportModal').getAttribute('data-harness-enhanced') === '1'", '离线导出弹窗增强', 8000);
    await sleep(300);
    const modal = await browser.evaluate(`(() => {
      const m = document.getElementById('exportModal'); const dlg = m.querySelector('[role="dialog"]');
      const scope = document.getElementById('exportScopeSummary');
      const items = Array.from(m.querySelectorAll('.manifest li')).map((li) => ({
        name: li.querySelector('.m-name') ? li.querySelector('.m-name').textContent : null,
        desc: li.querySelector('.m-desc') ? li.querySelector('.m-desc').textContent : null,
        tag: li.querySelector('.tag') ? li.querySelector('.tag').textContent : null,
        facts: li.querySelector('.m-facts') ? li.querySelector('.m-facts').textContent : null,
        hash: li.querySelector('.m-hash') ? li.querySelector('.m-hash').textContent : null,
        actions: Array.from(li.querySelectorAll('.m-actions button')).map((b) => ({ text: b.textContent, copy: b.getAttribute('data-copy-hash'), dl: b.getAttribute('data-download'), aria: b.getAttribute('aria-label') })),
        scrollW: li.scrollWidth, clientW: li.clientWidth
      }));
      const foot = Array.from(m.querySelectorAll('.modal-foot button')).map((b) => ({ id: b.id || null, text: b.textContent, dl: b.getAttribute('data-download'), h: Math.round(b.getBoundingClientRect().height) }));
      const pv = document.getElementById('btnTogglePreview');
      return { hidden: m.hidden, role: dlg && dlg.getAttribute('role'), ariaModal: dlg && dlg.getAttribute('aria-modal'), labelled: dlg && dlg.getAttribute('aria-labelledby'), title: (document.getElementById('exportTitle') || {}).textContent,
        appInert: document.getElementById('app').hasAttribute('inert'), appHidden: document.getElementById('app').getAttribute('aria-hidden'), focus: __t92.active().id,
        scope: scope ? scope.textContent : '', items, foot, review: Boolean(document.getElementById('exportReview')), dossierPreview: Boolean(m.querySelector('.dossier-preview')), tech: Boolean(m.querySelector('.tech-details')),
        previewBtn: pv ? { text: pv.textContent, expanded: pv.getAttribute('aria-expanded'), controls: pv.getAttribute('aria-controls'), aria: pv.getAttribute('aria-label'), h: Math.round(pv.getBoundingClientRect().height) } : null,
        manifestCols: getComputedStyle(m.querySelector('.manifest')).gridTemplateColumns.split(' ').filter(Boolean).length, modalW: Math.round(m.querySelector('.modal').getBoundingClientRect().width), overflow: __t92.overflow().doc };
    })()`);
    const hookOk = hook && !hook.error;
    const modalOk = !modal.hidden && modal.role === 'dialog' && modal.ariaModal === 'true' && modal.labelled === 'exportTitle' && modal.title === '研究档案已生成' && modal.appInert && modal.appHidden === 'true' && modal.focus === 'btnCloseModal' &&
      modal.scope.includes('本次导出 3 个文件：research-dossier.md、run-bundle.json、trace.jsonl；文件仅由本地运行时生成，不上传、不写浏览器存储。') &&
      modal.scope.includes('运行 ID run-001') && modal.scope.includes('引擎 study-agent-harness@') && modal.scope.includes('导出时间 ') && modal.scope.includes('（本地）') &&
      modal.scope.includes('已知局限 13 条（随档案披露）') && modal.scope.includes('本次不含模型建议（离线 · 0 模型调用）。') &&
      modal.items.length === 3 && modal.items.every((it, i) => it.name === ['research-dossier.md', 'run-bundle.json', 'trace.jsonl'][i] && it.desc && it.tag === '真实导出' && /^SHA-256 [0-9a-f]{64}$/.test(it.hash || '') && /\d[\d,]* B · \d[\d,]* 字符 · 导出时间 \d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}/.test(it.facts || '')) &&
      modal.items.every((it) => it.actions.length === 2 && it.actions[0].text === '复制哈希' && it.actions[0].copy === it.name && it.actions[0].aria === `复制 SHA-256 哈希：${it.name}` && it.actions[1].text === `下载 ${it.name}` && it.actions[1].dl === it.name) &&
      modal.foot.length === 4 && modal.foot[0].text === '下载 research-dossier.md' && modal.foot[1].text === '下载 run-bundle.json' && modal.foot[2].text === '下载 trace.jsonl' && modal.foot[3].text === '关闭' &&
      modal.review && modal.dossierPreview && modal.tech && modal.previewBtn && modal.previewBtn.text === '预览研究档案（只读）' && modal.previewBtn.expanded === 'false' && modal.previewBtn.controls === 'exportPreviewBox' && modal.previewBtn.aria === '预览研究档案（只读）：research-dossier.md' &&
      modal.manifestCols === 3 && modal.modalW >= 700 && modal.overflow <= 0 && modal.items.every((it) => it.scrollW <= it.clientW + 1);
    record('offline-export-modal-unified', { area, surface, severity: 'P0', ac: 'AC-12', name: '离线导出弹窗统一语言：dialog/inert/初始焦点/范围摘要（3 文件/不上传/运行 ID/引擎/时间/局限/0 模型）/3 行元数据+完整哈希/复制+下载命名/保留复核与档案预览/3 列≥700' },
      hookOk && modalOk, { hook, modal: { ...modal, items: modal.items.map((it) => ({ ...it, hash: (it.hash || '').slice(0, 24) + '…' })) } });
    await browser.screenshot('offline-export-modal-1440.png');

    // 下载内容与哈希/字节/字符数独立复算（Node crypto）
    const dl = await offlineCaptureDownloads(browser, ['research-dossier.md', 'run-bundle.json', 'trace.jsonl']);
    const dlChecks = {};
    for (const it of modal.items) {
      const got = dl[it.name];
      if (!got) { dlChecks[it.name] = { ok: false, reason: 'no download' }; continue; }
      const nodeSha = sha256(Buffer.from(got.text, 'utf8'));
      const nodeBytes = Buffer.byteLength(got.text, 'utf8');
      const shownHash = (it.hash || '').replace(/^SHA-256 /, '');
      const factsMatch = (it.facts || '').includes(`${nodeBytes.toLocaleString('en-US')} B`) && (it.facts || '').includes(`${got.chars.toLocaleString('en-US')} 字符`);
      dlChecks[it.name] = { ok: shownHash === nodeSha && shownHash === got.sha && factsMatch && got.bytes === nodeBytes, nodeSha, nodeBytes, chars: got.chars, shownHash, facts: it.facts };
    }
    let bundleParsed = null;
    try { bundleParsed = JSON.parse(dl['run-bundle.json'].text); } catch { bundleParsed = null; }
    let traceLinesOk = false;
    try {
      const lines = dl['trace.jsonl'].text.trim().split('\n').filter(Boolean);
      traceLinesOk = lines.every((l) => { try { JSON.parse(l); return true; } catch { return false; } }) && lines.length === (bundleParsed?.session || []).length && dl['trace.jsonl'].text.endsWith('\n');
    } catch { traceLinesOk = false; }
    record('offline-download-hash-consistent', { area, surface, severity: 'P0', ac: 'AC-12', name: '离线导出：界面完整 SHA-256/字节/字符数与实际下载内容经 Node 独立复算一致；bundle 可解析、trace 行数=事件数且 JSONL 合法' },
      Object.values(dlChecks).every((x) => x.ok) && Boolean(bundleParsed && bundleParsed.schemaVersion && bundleParsed.engineVersion) && traceLinesOk, { dlChecks, bundleOk: Boolean(bundleParsed), traceLinesOk });
    record('offline-download-toast-retained', { area, surface, severity: 'P2', ac: '§4.5.4', name: '离线下载成功保留既有 Toast（已导出 Markdown 档案/JSON 数据包/运行轨迹）' },
      /已导出/.test(await browser.evaluate("document.getElementById('toast').textContent")) && await browser.evaluate("document.getElementById('toast').classList.contains('show')"), await browser.evaluate("({ text: document.getElementById('toast').textContent, shown: document.getElementById('toast').classList.contains('show') })"));

    // 复制哈希（离线）：成功 + 失败回退
    await browser.evaluate("(() => { window.__t92Copied = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__t92Copied = t; return Promise.resolve(); } }, configurable: true }); const b = document.querySelector('#exportModal .manifest [data-copy-hash]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("document.querySelector('#exportModal .manifest [data-copy-hash]').textContent === '已复制'", '离线复制成功', 3000);
    const ocOk = await browser.evaluate("(() => { const li = document.querySelector('#exportModal .manifest li'); const b = li.querySelector('[data-copy-hash]'); return { copied: window.__t92Copied, sha: li.querySelector('.m-hash').textContent.replace(/^SHA-256 /, ''), text: b.textContent, focus: document.activeElement === b, announcer: (document.getElementById('routeAnnounce') || {}).textContent || '' }; })()");
    await browser.evaluate("(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true }); const li = document.querySelectorAll('#exportModal .manifest li')[1]; const b = li.querySelector('[data-copy-hash]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("document.querySelectorAll('#exportModal .manifest li')[1].querySelector('[data-copy-hash]').textContent === '复制失败'", '离线复制失败', 3000);
    const ocFail = await browser.evaluate("(() => { const li = document.querySelectorAll('#exportModal .manifest li')[1]; const b = li.querySelector('[data-copy-hash]'); const err = li.querySelector('.harness-copy-error'); const ta = err ? err.querySelector('textarea') : null; return { text: b.textContent, errText: err ? err.textContent : '', role: err ? err.getAttribute('role') : null, ta: ta ? ta.value : '', readonly: ta ? ta.readOnly : null, sha: li.querySelector('.m-hash').textContent.replace(/^SHA-256 /, ''), focus: document.activeElement === b, copiedMark: li.textContent.includes('已复制') }; })()");
    record('offline-copy-hash-success-failure', { area, surface, severity: 'P1', ac: 'AC-12/§4.3.2', name: '离线复制哈希：成功写入完整哈希/已复制/焦点保持；失败显示复制失败 + role=status + 只读回退 textarea 含完整哈希、不显示已复制' },
      ocOk.copied === ocOk.sha && /^[0-9a-f]{64}$/.test(ocOk.sha) && ocOk.text === '已复制' && ocOk.focus && ocOk.announcer.includes('已复制') &&
      ocFail.text === '复制失败' && ocFail.errText.includes('复制失败，请手动选择上方哈希复制') && ocFail.role === 'status' && ocFail.ta === ocFail.sha && ocFail.readonly === true && ocFail.focus && !ocFail.copiedMark, { ocOk, ocFail });

    // Markdown 预览（离线）
    await browser.evaluate("document.getElementById('btnTogglePreview').click(); true");
    await sleep(200);
    const opv = await browser.evaluate("(() => { const btn = document.getElementById('btnTogglePreview'); const box = document.getElementById('exportPreviewBox'); const pre = document.getElementById('exportPreview'); const meta = document.getElementById('exportPreviewMeta'); return { hidden: box.hidden, btnText: btn.textContent, expanded: btn.getAttribute('aria-expanded'), aria: btn.getAttribute('aria-label'), focus: document.activeElement === btn, meta: meta ? meta.textContent : '', preLen: pre.textContent.length, children: pre.children.length, blocked: pre.querySelectorAll('a,script,iframe,img').length, ariaLabel: pre.getAttribute('aria-label'), tabindex: pre.getAttribute('tabindex'), preText: pre.textContent }; })()");
    await browser.screenshot('offline-export-preview-1440.png');
    const opvOk = !opv.hidden && opv.btnText === '收起研究档案预览' && opv.expanded === 'true' && opv.aria === '收起研究档案预览：research-dossier.md' && opv.focus &&
      opv.meta === `Markdown 原文预览（只读） · 共 ${dl['research-dossier.md'].chars.toLocaleString('en-US')} 字符 · 纯文本显示：不执行 HTML，不加载外部链接、图片或字体。` &&
      opv.preLen === dl['research-dossier.md'].chars && opv.preText === dl['research-dossier.md'].text && opv.children === 0 && opv.blocked === 0 && opv.ariaLabel === 'Markdown 原文预览：research-dossier.md（只读）' && opv.tabindex === '0';
    record('offline-preview-plaintext-toggle', { area, surface, severity: 'P0', ac: 'AC-13', name: '离线 Markdown 预览：开关文案 预览↔收起预览/aria-expanded/aria-controls/焦点留在开关/纯文本 textContent 等于下载内容/无子元素与可执行标签' },
      opvOk, { ...opv, preText: opv.preText.slice(0, 60) + '…' });
    await browser.evaluate("document.getElementById('btnTogglePreview').click(); true");
    await sleep(160);
    const opvClosed = await browser.evaluate("({ hidden: document.getElementById('exportPreviewBox').hidden, btnText: document.getElementById('btnTogglePreview').textContent, expanded: document.getElementById('btnTogglePreview').getAttribute('aria-expanded'), focus: document.activeElement && document.activeElement.id })");
    record('offline-preview-toggle-collapse', { area, surface, severity: 'P2', ac: 'AC-13', name: '离线预览收起：文案回「预览」、aria-expanded=false、焦点留在开关' },
      opvClosed.hidden && opvClosed.btnText === '预览研究档案（只读）' && opvClosed.expanded === 'false' && opvClosed.focus === 'btnTogglePreview', opvClosed);

    // 关闭/重开：导出时间/哈希/字节/字符稳定（缓存），焦点回触发按钮，storage 0
    const beforeClose = await browser.evaluate("({ facts: Array.from(document.querySelectorAll('#exportModal .manifest .m-facts')).map((x) => x.textContent), hashes: Array.from(document.querySelectorAll('#exportModal .manifest .m-hash')).map((x) => x.textContent), url: location.href, storage: __t92.storageState() })");
    await offlineCloseModal(browser);
    const closed = await browser.evaluate("({ hidden: document.getElementById('exportModal').hidden, active: document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-export'), status: document.getElementById('statusChip').textContent, storage: __t92.storageState() })");
    await browser.evaluate("(() => { const b = document.querySelector('#finalizeCard [data-export]'); if (b) { b.focus(); b.click(); } return true; })()");
    await browser.waitFor("document.getElementById('exportModal') && !document.getElementById('exportModal').hidden && document.getElementById('exportModal').getAttribute('data-harness-enhanced') === '1'", '重开离线导出弹窗', 6000);
    await sleep(260);
    const reopened = await browser.evaluate("({ facts: Array.from(document.querySelectorAll('#exportModal .manifest .m-facts')).map((x) => x.textContent), hashes: Array.from(document.querySelectorAll('#exportModal .manifest .m-hash')).map((x) => x.textContent), url: location.href, storage: __t92.storageState(), focus: __t92.active().id })");
    record('offline-export-close-reopen-stable', { area, surface, severity: 'P1', ac: 'AC-14', name: '离线导出弹窗关闭/重开：焦点回触发按钮、状态「已完成 · 档案已生成」、导出时间/字节/字符/哈希稳定（同内容缓存）、不写 storage、URL 不变' },
      closed.hidden && closed.active === 'finalize' && closed.status.includes('已完成') && JSON.stringify(beforeClose.facts) === JSON.stringify(reopened.facts) && JSON.stringify(beforeClose.hashes) === JSON.stringify(reopened.hashes) && beforeClose.url === reopened.url && reopened.storage.ls === 0 && reopened.storage.ss === 0, { closed, beforeFacts: beforeClose.facts, afterFacts: reopened.facts, sameHashes: JSON.stringify(beforeClose.hashes) === JSON.stringify(reopened.hashes) });
    await offlineCloseModal(browser);

    // 产物页签：选择研究档案，输入引用真实定位
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-artifacts'); if (t) t.click(); return true; })()");
    await sleep(420);
    await browser.evaluate("(() => { const r = document.querySelector('#wbPanel .artifact-row[data-artifact=\"dossier\"]'); if (r) { r.focus(); r.click(); } return true; })()");
    await sleep(520);
    const refs = await browser.evaluate(`(() => {
      const detail = document.querySelector('#wbPanel .artifact-detail');
      const refsWrap = detail ? detail.querySelector('[data-harness-refs]') : null;
      const btns = refsWrap ? Array.from(refsWrap.querySelectorAll('button')).map((b) => ({ text: b.textContent, ev: b.getAttribute('data-goto-wb-evidence'), art: b.getAttribute('data-artifact'), claim: b.getAttribute('data-jump-claim'), aria: b.getAttribute('aria-label') })) : [];
      const rawText = refsWrap ? refsWrap.textContent : '';
      return { hasDetail: Boolean(detail), rawText, btns, plainHasRaw: refsWrap ? refsWrap.childNodes.length > 0 : false };
    })()`);
    const realEv = (refs.btns || []).filter((b) => b.ev && /^ev-\d+$/.test(b.ev));
    const realArt = (refs.btns || []).filter((b) => b.art);
    record('offline-dossier-refs-real-buttons', { area, surface, severity: 'P1', ac: 'AC-19/§4.4.3', name: '离线研究档案详情「输入引用」：真实存在的 ev-*/art-* 渲染为可点击按钮（含 aria-label），未命中 ID 保持纯文本不伪造链接' },
      refs.hasDetail && realEv.length >= 5 && realArt.length >= 5 && realEv.every((b) => b.text === '证据卡 ' + parseInt(b.ev.replace(/^ev-/, ''), 10) && b.aria === '查看证据卡：证据卡 ' + parseInt(b.ev.replace(/^ev-/, ''), 10)) && realArt.every((b) => b.aria === `查看产物：${b.text}`) && !refs.rawText.includes('ds-uci-student-mat') , { btnCount: (refs.btns || []).length, realEv: realEv.map((b) => b.ev), realArt: realArt.map((b) => `${b.text}→${b.art}`), rawText: refs.rawText.slice(0, 160) });
    // 点击证据引用 ev-004 → 证据页签 evidences 子视图、目标高亮+焦点、播报
    await browser.evaluate("(() => { const b = document.querySelector('#wbPanel [data-goto-wb-evidence=\"ev-004\"]'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(420);
    const evJump = await browser.evaluate("(() => { const target = document.querySelector('#wbPanel [data-evidence-id=\"ev-004\"]'); const ae = document.activeElement; return { tabSel: document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]') && document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]').getAttribute('data-wb-tab'), sub: document.getElementById('evtab-evidences') ? document.getElementById('evtab-evidences').getAttribute('aria-selected') : null, target: Boolean(target), highlighted: Boolean(target && target.classList.contains('harness-ref-highlight')), focused: Boolean(target && ae === target), announcer: (document.getElementById('routeAnnounce') || {}).textContent || '', focusInWb: __t92.inside('#workbench'), overflow: __t92.overflow().doc }; })()");
    record('offline-evidence-ref-jump', { area, surface, severity: 'P1', ac: 'AC-19', name: '离线点击证据引用：切证据页签 evidences 子视图、滚动聚焦目标证据卡并临时高亮、播报「已定位到证据卡 4」、焦点在工作台内、无溢出' },
      evJump.tabSel === 'evidence' && evJump.sub === 'true' && evJump.target && evJump.highlighted && evJump.focused && evJump.announcer === '已定位到证据卡 4' && evJump.focusInWb && evJump.overflow <= 0, evJump);
    // 返回产物页签并点击产物引用
    await browser.evaluate("(() => { document.getElementById('wbtab-artifacts').click(); return true; })()");
    await sleep(420);
    await browser.evaluate("(() => { const r = document.querySelector('#wbPanel .artifact-row[data-artifact=\"dossier\"]'); if (r) r.click(); return true; })()");
    await sleep(460);
    await browser.evaluate("(() => { const b = document.querySelector('#wbPanel [data-harness-refs] [data-artifact]'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(460);
    const artJump = await browser.evaluate("(() => ({ pressed: Array.from(document.querySelectorAll('#wbPanel .artifact-row[aria-pressed=\"true\"]')).map((r) => r.getAttribute('data-artifact')), active: document.activeElement && (document.activeElement.getAttribute('data-artifact') || document.activeElement.id), focusInWb: __t92.inside('#workbench') }))()");
    record('offline-artifact-ref-jump', { area, surface, severity: 'P2', ac: 'AC-19', name: '离线点击产物引用：选中对应产物行并聚焦（真实映射，不伪造）' }, artJump.pressed.length === 1 && artJump.active === artJump.pressed[0] && artJump.focusInWb, artJump);

    // 回放：产物页签记录块状态（跨 ready→done 常驻产物页签时应显示 dossier 的 回放一致）
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-artifacts'); if (t) t.click(); return true; })()");
    await sleep(420);
    await browser.evaluate("(() => { const r = document.querySelector('#wbPanel .artifact-row[data-artifact=\"dossier\"]'); if (r) r.click(); return true; })()");
    await sleep(520);
    const replayRecord = await browser.evaluate("(() => { const b = document.getElementById('wbReplayBox'); return { text: b ? b.textContent.replace(/\\s+/g, ' ') : '', chip: b && b.querySelector('.tag') ? b.querySelector('.tag').textContent : null }; })()");
    record('offline-replay-record-badge', { area, surface, severity: 'P1', ac: 'AC-17', name: '离线产物页签回放记录块：状态徽标取自运行记录 verificationSummary.replay（回放一致），对比计数与运行 ID/引擎真实' },
      replayRecord.chip === '回放一致' && replayRecord.text.includes('对比产物 11') && replayRecord.text.includes('事件 54') && replayRecord.text.includes('运行 ID run-001') && replayRecord.text.includes('引擎 study-agent-harness@'), replayRecord);
    // 跨 ready→done 常驻产物页签时的陈旧徽标（导出后未切页签，先记录）
    // 说明：此处已切到证据/产物并重新渲染，故单独在下方用新页面场景验证“常驻产物页签跨导出”的陈旧问题。

    // 点击「回放本次运行」（产物页签）→ 只读、结果双处同步、焦点恢复
    const beforeReplay = await browser.evaluate("({ status: document.getElementById('statusChip').textContent, progress: document.getElementById('progressText').textContent, traceCount: document.getElementById('wbtab-trace').querySelector('.cnt').textContent, artCount: document.getElementById('wbtab-artifacts').querySelector('.cnt').textContent, evCount: document.getElementById('wbtab-evidence').querySelector('.cnt').textContent, storage: __t92.storageState(), url: location.href })");
    await browser.evaluate("(() => { const b = document.querySelector('#wbReplayBox [data-replay=\"artifacts\"]'); b.focus(); b.click(); return true; })()");
    await browser.waitFor("document.querySelector('#wbReplayBox [data-replay=\"artifacts\"]') && document.getElementById('wbReplayBox').textContent.includes('回放一致：')", '离线回放结果', 8000);
    await sleep(450);
    const afterReplay = await browser.evaluate(`(() => {
      const b = document.getElementById('wbReplayBox'); const res = b.querySelector('#wbReplayResultArtifacts');
      const btn = b.querySelector('[data-replay="artifacts"]'); const ae = document.activeElement;
      return { status: document.getElementById('statusChip').textContent, progress: document.getElementById('progressText').textContent, traceCount: document.getElementById('wbtab-trace').querySelector('.cnt').textContent, artCount: document.getElementById('wbtab-artifacts').querySelector('.cnt').textContent, evCount: document.getElementById('wbtab-evidence').querySelector('.cnt').textContent,
        result: res ? res.textContent : '', role: res ? res.getAttribute('role') : null, live: res ? res.getAttribute('aria-live') : null, atomic: res ? res.getAttribute('aria-atomic') : null,
        focusReplay: ae === btn, active: __t92.active(), storage: __t92.storageState(), url: location.href, overflow: __t92.overflow().doc, title: b.querySelector('.replay-readonly-title') ? b.querySelector('.replay-readonly-title').textContent : '', resultTitle: b.querySelector('.wbr-result-title') ? b.querySelector('.wbr-result-title').textContent : '' };
    })()`);
    const replayOk = afterReplay.result.startsWith('回放一致：') && afterReplay.result.includes('12 个产物') && afterReplay.result.includes('58 条 SessionEvent') &&
      afterReplay.role === 'status' && afterReplay.live === 'polite' && afterReplay.atomic === 'true' && afterReplay.focusReplay &&
      afterReplay.status === beforeReplay.status && afterReplay.progress === beforeReplay.progress && afterReplay.traceCount === beforeReplay.traceCount && afterReplay.artCount === beforeReplay.artCount && afterReplay.evCount === beforeReplay.evCount &&
      afterReplay.storage.ls === 0 && afterReplay.storage.ss === 0 && afterReplay.url === beforeReplay.url && afterReplay.overflow <= 0 && afterReplay.title === '回放记录（只读）' && afterReplay.resultTitle === '只读回放结果（当前运行全量）';
    record('offline-replay-readonly-result', { area, surface, severity: 'P0', ac: 'AC-18', name: '离线回放（产物页签）：结果以「回放一致：」开头含 12 产物/58 事件、role=status aria-live=polite aria-atomic、焦点恢复回放按钮、不修改运行状态/计数/不写 storage/URL 不变' },
      replayOk, { beforeReplay, afterReplay: { ...afterReplay, result: afterReplay.result.slice(0, 140) } });
    await browser.screenshot('offline-replay-1440.png');
    // 切到轨迹页签：同一结果、[data-replay] 仍在且文案不变、标题注入
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-trace'); if (t) t.click(); return true; })()");
    await sleep(450);
    const traceView = await browser.evaluate("(() => { const box = document.querySelector('#wbPanel .replay-box'); const btn = box ? box.querySelector('[data-replay]') : null; const res = box ? box.querySelector('.lp.ok, .lp.bad') : null; return { btnText: btn ? btn.textContent : null, result: res ? res.textContent : null, role: res ? res.getAttribute('role') : null, live: res ? res.getAttribute('aria-live') : null, title: box && box.querySelector('.replay-readonly-title') ? box.querySelector('.replay-readonly-title').textContent : null, traceCount: document.getElementById('wbtab-trace').querySelector('.cnt').textContent }; })()");
    record('offline-replay-trace-synced', { area, surface, severity: 'P1', ac: 'AC-17', name: '离线轨迹页签：保留「回放本次运行」按钮与回放记录（只读）标题，结果与产物页签同一 view.replayResult（回放一致：12 产物/58 事件），结果容器 live 语义' },
      traceView.btnText === '回放本次运行' && traceView.result && traceView.result.startsWith('回放一致：') && traceView.result.includes('12 个产物') && traceView.result.includes('58 条 SessionEvent') && traceView.role === 'status' && traceView.live === 'polite' && traceView.title === '回放记录（只读）', traceView);
    // 在轨迹页签再次点击回放：焦点留在轨迹回放按钮
    await browser.evaluate("(() => { const b = document.querySelector('#wbPanel .replay-box [data-replay]'); b.focus(); b.click(); return true; })()");
    await sleep(500);
    const traceReplay2 = await browser.evaluate("(() => { const b = document.querySelector('#wbPanel .replay-box [data-replay]'); return { focus: document.activeElement === b, result: (document.querySelector('#wbPanel .replay-box .lp.ok, #wbPanel .replay-box .lp.bad') || {}).textContent || '', active: __t92.active(), storage: __t92.storageState() }; })()");
    record('offline-replay-trace-focus', { area, surface, severity: 'P2', ac: 'AC-18', name: '离线轨迹页签点击回放后焦点留在轨迹回放按钮、结果保持、storage 0' },
      traceReplay2.focus && traceReplay2.result.startsWith('回放一致：') && traceReplay2.storage.ls === 0, traceReplay2);

    // 定位（产物页签 #wbReplayBox）
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-artifacts'); if (t) t.click(); return true; })()");
    await sleep(420);
    await browser.evaluate("(() => { const b = document.querySelector('#wbReplayBox [data-harness-locate=\"trace\"]'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(420);
    const locTrace = await browser.evaluate("({ tabSel: document.getElementById('wbtab-trace').getAttribute('aria-selected'), tabindex: document.getElementById('wbtab-trace').getAttribute('tabindex'), focus: document.activeElement && document.activeElement.id, scrollTop: document.getElementById('wbPanel').scrollTop, announcer: (document.getElementById('routeAnnounce') || {}).textContent || '' })");
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-artifacts'); if (t) t.click(); return true; })()");
    await sleep(420);
    await browser.evaluate("(() => { const b = document.querySelector('#wbReplayBox [data-harness-locate=\"evidence\"]'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(420);
    const locEv = await browser.evaluate("(() => ({ tabSel: document.getElementById('wbtab-evidence').getAttribute('aria-selected'), focus: document.activeElement && document.activeElement.id, sub: document.getElementById('evtab-evidences') ? document.getElementById('evtab-evidences').getAttribute('aria-selected') : null, cards: document.querySelectorAll('#wbPanel .ev-full[data-evidence-id]').length, announcer: (document.getElementById('routeAnnounce') || {}).textContent || '', focusInWb: __t92.inside('#workbench'), overflow: __t92.overflow().doc }))()");
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-artifacts'); if (t) t.click(); return true; })()");
    await sleep(420);
    await browser.evaluate("(() => { const b = document.querySelector('#wbReplayBox [data-harness-locate=\"claims\"]'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(480);
    const locClaims = await browser.evaluate("(() => { const sel = document.querySelector('#wbPanel .wb-claim[aria-pressed=\"true\"]'); const ae = document.activeElement; return { tabSel: document.getElementById('wbtab-evidence').getAttribute('aria-selected'), sub: document.getElementById('evtab-claims') ? document.getElementById('evtab-claims').getAttribute('aria-selected') : null, selected: Boolean(sel), focusSelected: Boolean(sel && ae === sel), activeBody: ae === document.body, announcer: (document.getElementById('routeAnnounce') || {}).textContent || '', focusInWb: __t92.inside('#workbench'), overflow: __t92.overflow().doc }; })()");
    record('offline-replay-locators', { area, surface, severity: 'P1', ac: 'AC-19', name: '离线回放定位：查看运行轨迹→trace 页签/焦点/scrollTop=0；查看证据→evidence+evidences 子视图/焦点页签/播报；查看主张→claims 子视图/选中并聚焦主张/焦点不落 body/无溢出' },
      locTrace.tabSel === 'true' && locTrace.tabindex === '0' && locTrace.focus === 'wbtab-trace' && locTrace.scrollTop === 0 && locTrace.announcer === '已定位到运行轨迹' &&
      locEv.tabSel === 'true' && locEv.focus === 'wbtab-evidence' && locEv.sub === 'true' && locEv.cards === 5 && locEv.announcer === '已定位到证据卡（5 张）' && locEv.focusInWb && locEv.overflow <= 0 &&
      locClaims.tabSel === 'true' && locClaims.sub === 'true' && locClaims.selected && locClaims.focusSelected && !locClaims.activeBody && /已定位到主张（\d+ 条）/.test(locClaims.announcer) && locClaims.focusInWb && locClaims.overflow <= 0,
      { locTrace, locEv, locClaims });

    // 合成：回放不一致 / 回放失败（Debugger 在 runReplay 调用帧替换 createRuntime）
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-artifacts'); if (t) t.click(); return true; })()");
    await sleep(420);
    const incHook = await browser.closureEval(
      'function runReplay()',
      "(() => { const b = document.querySelector('#wbReplayBox [data-replay=\"artifacts\"]'); if (b) { b.focus(); b.click(); } return true; })()",
      "window.__origCR = createRuntime; window.__baseSnap = JSON.stringify(snap()); createRuntime = function () { const s = JSON.parse(window.__baseSnap); s.artifacts = s.artifacts.map(function (a) { return Object.assign({}, a, { payload: Object.assign({}, a.payload, { __probe: 1 }) }); }); return { run: function () {}, applyGateDecisions: function () {}, snapshot: function () { return s; } }; }; 'ok'"
    );
    await sleep(750);
    const incReplay = await browser.evaluate("(() => { const b = document.getElementById('wbReplayBox'); const res = b ? b.querySelector('.lp.bad') : null; return { text: res ? res.textContent : '', anyOk: Boolean(b && b.querySelector('.lp.ok')) || (res ? /回放一致/.test(res.textContent) : false), toast: document.getElementById('toast').textContent }; })()");
    record('offline-replay-inconsistent-synthetic', { area, surface, severity: 'P1', ac: 'AC-18', name: '离线回放不一致合成：显示「回放不一致：发现 N 处差异」，不出现「回放一致」或绿色状态' },
      incHook && !incHook.error && incReplay.text.startsWith('回放不一致：发现 ') && /处差异/.test(incReplay.text) && !incReplay.anyOk, { incHook, incReplay: { ...incReplay, text: incReplay.text.slice(0, 180) } });
    const failHook = await browser.closureEval(
      'function runReplay()',
      "(() => { const b = document.querySelector('#wbReplayBox [data-replay=\"artifacts\"]'); if (b) b.click(); return true; })()",
      "createRuntime = function () { throw new Error('合成回放失败'); }; 'ok'"
    );
    await sleep(650);
    const failReplay = await browser.evaluate("(() => { const b = document.getElementById('wbReplayBox'); const res = b ? b.querySelector('.lp.bad') : null; return { text: res ? res.textContent : '', anyOk: Boolean(b && b.querySelector('.lp.ok')) || (res ? /回放一致/.test(res.textContent) : false), toast: document.getElementById('toast').textContent }; })()");
    record('offline-replay-failed-synthetic', { area, surface, severity: 'P1', ac: 'AC-18', name: '离线回放失败合成：显示「回放失败：<原因>」，不出现「回放一致」或绿色状态' },
      failHook && !failHook.error && failReplay.text.startsWith('回放失败：') && failReplay.text.includes('合成回放失败') && !failReplay.anyOk, { failHook, failReplay });
    // 恢复原 createRuntime 并回到一致
    const restoreHook = await browser.closureEval(
      'function runReplay()',
      "(() => { const b = document.querySelector('#wbReplayBox [data-replay=\"artifacts\"]'); if (b) b.click(); return true; })()",
      "createRuntime = window.__origCR; 'ok'"
    );
    await sleep(650);
    record('offline-replay-restore-consistent', { area, surface, severity: 'P2', ac: 'AC-17', name: '离线回放恢复真实运行时后结果回到「回放一致」' },
      restoreHook && !restoreHook.error && (await browser.evaluate("document.getElementById('wbReplayBox').textContent.includes('回放一致：')")), { restoreHook });

    // 失败态：exportRun 抛错（弹窗错误态 + 重试）
    await browser.evaluate("(() => { window.__t92T.view.runtime.exportRun = function () { throw new Error('合成导出准备失败'); }; return true; })()");
    await browser.evaluate("(() => { const b = document.querySelector('#finalizeCard [data-export]'); if (b) { b.focus(); b.click(); } return true; })()");
    await browser.waitFor("document.getElementById('exportModal') && !document.getElementById('exportModal').hidden && document.getElementById('exportErrorMessage')", '离线导出失败弹窗', 5000);
    await sleep(260);
    const failModal = await browser.evaluate("(() => { const m = document.getElementById('exportModal'); const err = document.getElementById('exportErrorMessage'); return { text: m.textContent.replace(/\\s+/g, ' '), errText: err ? err.textContent : '', role: err ? err.getAttribute('role') : null, manifest: m.querySelectorAll('.manifest li').length, downloads: m.querySelectorAll('[data-download]').length, hashes: m.querySelectorAll('.m-hash').length, retry: Boolean(document.getElementById('btnExportRetry')), close: Boolean(document.getElementById('btnExportErrorClose')), focus: document.activeElement && document.activeElement.id, inert: document.getElementById('app').hasAttribute('inert'), toastShown: document.getElementById('toast').classList.contains('show') }; })()");
    await browser.screenshot('offline-export-error-1440.png');
    record('offline-export-failure-modal', { area, surface, severity: 'P1', ac: 'AC-15', name: '离线导出准备失败：弹窗错误态 role=alert「导出失败：<原因>」、无文件清单/下载/假哈希、按钮重试+关闭、焦点在重试、无成功 Toast、背景 inert' },
      failModal.errText === '导出失败：合成导出准备失败' && failModal.role === 'alert' && failModal.manifest === 0 && failModal.downloads === 0 && failModal.hashes === 0 && failModal.retry && failModal.close && failModal.focus === 'btnExportRetry' && failModal.inert && !failModal.toastShown, failModal);
    // 恢复 exportRun 并点重试 → 正常弹窗
    await browser.evaluate("(() => { window.__t92T.view.runtime.exportRun = window.__origExportRun; document.getElementById('btnExportRetry').focus(); document.getElementById('btnExportRetry').click(); return true; })()");
    await browser.waitFor("document.getElementById('exportModal') && !document.getElementById('exportModal').hidden && document.getElementById('exportModal').getAttribute('data-harness-enhanced') === '1' && document.querySelectorAll('#exportModal .manifest li').length === 3", '重试恢复正常弹窗', 6000);
    await sleep(300);
    const retryOk = await browser.evaluate("({ manifest: document.querySelectorAll('#exportModal .manifest li').length, enhanced: document.getElementById('exportModal').getAttribute('data-harness-enhanced'), focus: __t92.active().id, errGone: !document.getElementById('exportErrorMessage') })");
    record('offline-export-retry-recovers', { area, surface, severity: 'P1', ac: 'AC-15', name: '离线导出失败后「重试」：重新调用导出准备并恢复正常弹窗（3 行清单/哈希，无错误块，焦点回弹窗）' },
      retryOk.manifest === 3 && retryOk.enhanced === '1' && retryOk.errGone && retryOk.focus === 'btnCloseModal', retryOk);

    // 下载失败（URL.createObjectURL 抛错）+ 再次点击可重试
    await browser.evaluate("(() => { window.__t92OrigCreate = URL.createObjectURL; URL.createObjectURL = function () { throw new Error('no url'); }; const b = document.querySelector('#exportModal .modal-foot [data-download=\"research-dossier.md\"]'); if (b) b.click(); return true; })()");
    await sleep(240);
    const dlFail = await browser.evaluate("(() => ({ hidden: document.getElementById('exportDownloadError').hidden, text: document.getElementById('exportDownloadError').textContent, role: document.getElementById('exportDownloadError').getAttribute('role'), modalHidden: document.getElementById('exportModal').hidden, toast: document.getElementById('toast').textContent, toastShown: document.getElementById('toast').classList.contains('show') }))()");
    await browser.evaluate("(() => { URL.createObjectURL = window.__t92OrigCreate; return true; })()");
    await browser.evaluate("(() => { const b = document.querySelector('#exportModal .modal-foot [data-download=\"research-dossier.md\"]'); if (b) b.click(); return true; })()");
    await sleep(260);
    const dlRetry = await browser.evaluate("({ errHidden: document.getElementById('exportDownloadError').hidden, toast: document.getElementById('toast').textContent, toastShown: document.getElementById('toast').classList.contains('show') })");
    record('offline-download-failure-and-retry', { area, surface, severity: 'P1', ac: 'AC-15', name: '离线下载失败：弹窗内 role=alert「下载失败：无法创建下载文件，请重试。」、保持弹窗打开、不显示已导出 Toast；恢复后再次点击可成功' },
      dlFail.hidden === false && dlFail.text === '下载失败：无法创建下载文件，请重试。' && dlFail.role === 'alert' && !dlFail.modalHidden && !dlFail.toastShown && dlRetry.errHidden && dlRetry.toastShown && /已导出/.test(dlRetry.toast), { dlFail, dlRetry });
    await offlineCloseModal(browser);

    // 哈希不可用（合成：TextEncoder 抛错 → sha=null）
    await browser.evaluate("(() => { window.__origTE = window.TextEncoder; window.TextEncoder = function () { throw new Error('te unavailable'); }; const b = document.querySelector('#finalizeCard [data-export]'); if (b) { b.focus(); b.click(); } return true; })()");
    await browser.waitFor("document.getElementById('exportModal') && !document.getElementById('exportModal').hidden && document.getElementById('exportModal').getAttribute('data-harness-enhanced') === '1'", '哈希不可用弹窗', 6000);
    await sleep(300);
    const noHash = await browser.evaluate("(() => { const items = Array.from(document.querySelectorAll('#exportModal .manifest li')).map((li) => { const cp = li.querySelector('[data-copy-hash]'); const note = cp && cp.getAttribute('aria-describedby') ? document.getElementById(cp.getAttribute('aria-describedby')) : null; return { hash: li.querySelector('.m-hash').textContent, copyDisabled: cp ? cp.disabled : null, describedby: cp ? cp.getAttribute('aria-describedby') : null, note: note ? note.textContent : null, dlDisabled: li.querySelector('[data-download]') ? li.querySelector('[data-download]').disabled : null }; }); return { items, manifestBusy: document.querySelector('#exportModal .manifest').getAttribute('aria-busy') }; })()");
    await browser.evaluate("(() => { window.TextEncoder = window.__origTE; return true; })()");
    record('offline-hash-unavailable-fallback', { area, surface, severity: 'P2', ac: 'AC-15/§4.5.4', name: '离线哈希不可用：显示「哈希暂不可用（不影响下载）」、复制哈希禁用并 aria-describedby 说明、下载仍可用、不显示假哈希' },
      noHash.items.length === 3 && noHash.items.every((x) => x.hash === '哈希暂不可用（不影响下载）' && x.copyDisabled === true && x.describedby && x.note === '哈希暂不可用（不影响下载）' && x.dlDisabled === false), noHash);
    await offlineCloseModal(browser);

    // 200k 合成（覆盖 exportRun 返回 250,000 字符 Markdown，含 HTML/脚本文本）
    const synthMd = buildSyntheticMarkdown();
    const synthSha = sha256(Buffer.from(synthMd, 'utf8'));
    await browser.evaluate(`(() => { const t = window.__t92T; const orig = t.view.runtime.exportRun; window.__origER = orig; const base = orig.call(t.view.runtime); t.view.runtime.exportRun = function () { return { bundle: base.bundle, markdown: ${JSON.stringify(synthMd)} }; }; const b = document.querySelector('#finalizeCard [data-export]'); if (b) { b.focus(); b.click(); } return true; })()`);
    await browser.waitFor("document.getElementById('exportModal') && !document.getElementById('exportModal').hidden && document.getElementById('exportModal').getAttribute('data-harness-enhanced') === '1' && document.querySelector('#exportModal .manifest .m-facts') && document.querySelector('#exportModal .manifest .m-facts').textContent.includes('250,000 字符')", '200k 合成弹窗', 8000);
    await sleep(400);
    const big = await browser.evaluate(`(() => {
      const li = document.querySelector('#exportModal .manifest li');
      document.getElementById('btnTogglePreview').click();
      const pre = document.getElementById('exportPreview');
      const note = document.getElementById('exportPreviewTruncNote');
      return { facts: li.querySelector('.m-facts').textContent, hash: li.querySelector('.m-hash').textContent, meta: document.getElementById('exportPreviewMeta').textContent,
        preLen: pre.textContent.length, preHead: pre.textContent.slice(0, 120), children: pre.children.length, blocked: pre.querySelectorAll('a,script,iframe,img').length,
        noteHidden: note ? note.hidden : null, noteRole: note ? note.getAttribute('role') : null, noteText: note ? note.textContent : null,
        xss: window.__t92xss, imgs: document.querySelectorAll('#exportPreviewBox img, #exportPreviewBox script').length, scrollable: pre.scrollHeight > pre.clientHeight, overflowY: getComputedStyle(pre).overflowY, overflow: __t92.overflow().doc };
    })()`);
    await browser.screenshot('offline-export-preview-trunc-1440.png');
    // 下载仍为完整 250,000
    const bigDl = await browser.evaluate(`(async () => {
      let lastBlob = null; const oc = URL.createObjectURL; const ok = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = function (b) { lastBlob = b; return 'blob:t92'; }; HTMLAnchorElement.prototype.click = function () {};
      try { document.querySelector('#exportModal .modal-foot [data-download="research-dossier.md"]').click(); } finally { URL.createObjectURL = oc; HTMLAnchorElement.prototype.click = ok; }
      if (!lastBlob) return { ok: false };
      const text = await lastBlob.text(); const bytes = new TextEncoder().encode(text);
      const dig = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(dig)).map((b) => ('0' + b.toString(16)).slice(-2)).join('');
      return { ok: true, len: text.length, sha: hex };
    })()`);
    record('offline-preview-200k-truncation', { area, surface, severity: 'P0', ac: 'AC-13/AC-24', name: '离线大导出（250,000 字符）：预览仅显示前 200,000 字符 + role=note 截断说明、textContent 不执行 HTML/无 img/script、可滚动；下载/哈希/字符数按完整 250,000' },
      big.facts.includes('250,000 字符') && big.hash === `SHA-256 ${synthSha}` && big.meta.includes('共 250,000 字符') && big.preLen === 200000 && big.preHead === synthMd.slice(0, 120) && big.children === 0 && big.blocked === 0 &&
      big.noteHidden === false && big.noteRole === 'note' && big.noteText === '文件较大（共 250,000 字符），预览仅显示前 200,000 字符；完整内容请下载原文件。' && big.xss === undefined && big.imgs === 0 && big.scrollable && big.overflowY === 'auto' && big.overflow <= 0 &&
      bigDl.ok && bigDl.len === 250000 && bigDl.sha === synthSha,
      { big: { ...big, preHead: big.preHead.slice(0, 40) }, bigDl, expectedSha: synthSha });
    await browser.evaluate("(() => { window.__t92T.view.runtime.exportRun = window.__origER; document.getElementById('btnTogglePreview').click(); return true; })()");
    await offlineCloseModal(browser);

    // 离线 T-91：调宽 300–560/键盘/双击/内存态；页签键盘；关闭重开
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-artifacts'); if (t) t.click(); return true; })()");
    await sleep(360);
    const rInit = await browser.evaluate("(() => { const r = document.getElementById('wbResizer'); const st = getComputedStyle(r); return { display: st.display, role: r.getAttribute('role'), min: r.getAttribute('aria-valuemin'), max: r.getAttribute('aria-valuemax'), now: r.getAttribute('aria-valuenow'), text: r.getAttribute('aria-valuetext'), tabindex: r.getAttribute('tabindex'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), storage: __t92.storageState() }; })()");
    await browser.evaluate("document.getElementById('wbResizer').focus(); true");
    await browser.pressKey('ArrowLeft');
    await sleep(260);
    const r332 = await browser.evaluate("({ now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1) })");
    await browser.pressKey('Home');
    await sleep(260);
    const r300 = await browser.evaluate("(() => ({ now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), overflow: __t92.overflow().doc, replay: Boolean(document.getElementById('wbReplayBox')), focus: __t92.active().id }))()");
    await browser.pressKey('End');
    await sleep(260);
    const r560 = await browser.evaluate("(() => ({ now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), overflow: __t92.overflow().doc, focus: __t92.active().id }))()");
    await browser.pressKey('Enter');
    await sleep(260);
    const rEnter = await browser.evaluate("({ now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1) })");
    await browser.pressKey('ArrowRight');
    await sleep(260);
    const rr = await browser.evaluate("__t92.rect(document.getElementById('wbResizer'))");
    await browser.mouseDblClick(rr.left + rr.w / 2, rr.top + rr.h / 2);
    await sleep(260);
    const rDbl = await browser.evaluate("({ now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), storage: __t92.storageState() })");
    record('offline-t91-resizer-regression', { area: 'regression', surface, severity: 'P1', ac: 'T-91 AC-02/AC-03/AC-04', name: '离线 T-91 调宽回归：300–560 键盘/Home/End/Enter/双击复位、焦点留手柄、调宽到 300 不溢出且回放块保留、storage 0' },
      rInit.display !== 'none' && rInit.role === 'separator' && rInit.min === '300' && rInit.max === '560' && rInit.now === '348' && rInit.text === '348 像素' && rInit.tabindex === '0' && Math.abs(rInit.w - 348) <= 0.6 &&
      r332.now === '332' && Math.abs(r332.w - 332) <= 0.6 && r300.now === '300' && Math.abs(r300.w - 300) <= 0.6 && r300.overflow <= 0 && r300.replay && r300.focus === 'wbResizer' &&
      r560.now === '560' && Math.abs(r560.w - 560) <= 0.6 && r560.overflow <= 0 && r560.focus === 'wbResizer' && rEnter.now === '348' && rDbl.now === '348' && Math.abs(rDbl.w - 348) <= 0.6 && rDbl.storage.ls === 0, { rInit, r332, r300, r560, rEnter, rDbl });
    // 离线页签键盘：artifacts→evidence→gate→trace 循环、Home/End
    await browser.evaluate("document.getElementById('wbtab-artifacts').focus(); true");
    await browser.pressKey('ArrowRight');
    const t1 = await browser.evaluate("({ active: document.activeElement.id, sel: document.getElementById('wbtab-evidence').getAttribute('aria-selected'), ti: document.getElementById('wbtab-evidence').getAttribute('tabindex'), lbl: document.getElementById('wbPanel').getAttribute('aria-labelledby') })");
    await browser.pressKey('End');
    const t2 = await browser.evaluate("({ active: document.activeElement.id, sel: document.getElementById('wbtab-trace').getAttribute('aria-selected'), lbl: document.getElementById('wbPanel').getAttribute('aria-labelledby') })");
    await browser.pressKey('ArrowRight');
    const t3 = await browser.evaluate("({ active: document.activeElement.id, sel: document.getElementById('wbtab-artifacts').getAttribute('aria-selected') })");
    await browser.pressKey('Home');
    const t4 = await browser.evaluate("({ active: document.activeElement.id, sel: document.getElementById('wbtab-artifacts').getAttribute('aria-selected'), lbl: document.getElementById('wbPanel').getAttribute('aria-labelledby') })");
    record('offline-t91-tab-keys', { area: 'regression', surface, severity: 'P1', ac: 'T-91 AC-10', name: '离线 T-91 页签键盘回归：ArrowRight 循环 artifacts→evidence、End→trace、末项回绕 artifacts、Home→artifacts、焦点/aria/labelledby 同步' },
      t1.active === 'wbtab-evidence' && t1.sel === 'true' && t1.ti === '0' && t1.lbl === 'wbtab-evidence' && t2.active === 'wbtab-trace' && t2.sel === 'true' && t2.lbl === 'wbtab-trace' && t3.active === 'wbtab-artifacts' && t3.sel === 'true' && t4.active === 'wbtab-artifacts' && t4.sel === 'true' && t4.lbl === 'wbtab-artifacts', { t1, t2, t3, t4 });
    // 关闭/重开保留页签（先切 evidence）
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-evidence'); if (t) t.click(); return true; })()");
    await sleep(360);
    await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) b.click(); return true; })()");
    await sleep(360);
    const oClosed = await browser.evaluate("(() => ({ closed: document.getElementById('app').classList.contains('wb-closed'), wbW: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), active: __t92.active().id }))()");
    await browser.evaluate("(() => { const b = document.getElementById('btnWbToggle'); if (b) b.click(); return true; })()");
    await sleep(420);
    const oReopen = await browser.evaluate("({ open: !document.getElementById('app').classList.contains('wb-closed'), evSel: document.getElementById('wbtab-evidence').getAttribute('aria-selected'), w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), storage: __t92.storageState(), overflow: __t92.overflow().doc })");
    record('offline-t91-close-reopen-tab-width', { area: 'regression', surface, severity: 'P1', ac: 'T-91 AC-12', name: '离线 T-91 关闭/重开：保留 evidence 页签与 348 宽度（内存）、storage 0、无溢出' },
      oClosed.closed && oReopen.open && oReopen.evSel === 'true' && Math.abs(oReopen.w - 348) <= 0.6 && oReopen.storage.ls === 0 && oReopen.overflow <= 0, { oClosed, oReopen });

    // 安全/隐私：离线无外部请求、无 Key/路径泄漏、storage 0
    const ext = browser.telemetry.requests.filter((r) => /^https?:/.test(r.url));
    const offDom = await browser.evaluate("document.documentElement.outerHTML");
    const offStorage = await browser.evaluate('__t92.storageState()');
    record('offline-no-external-storage-zero', { area: 'security', surface, severity: 'P0', ac: 'AC-28/AC-30', name: '离线 Harness：0 外部请求、localStorage/sessionStorage 长度 0、URL 不变、DOM 无 sk- Key' },
      ext.length === 0 && offStorage.ls === 0 && offStorage.ss === 0 && !/\bsk-[A-Za-z0-9_-]{12,}/.test(offDom), { ext: ext.map((r) => r.url).slice(0, 5), storage: offStorage, skInDom: /\bsk-[A-Za-z0-9_-]{12,}/.test(offDom) });
    const dupOff = await browser.evaluate('__t92.dupIds()');
    record('offline-1440-no-dup-ids', { area: 'a11y', surface, severity: 'P1', name: '离线 1440 无重复 ID' }, dupOff.dupCount === 0, dupOff);
    record('offline-1440-console-errors-zero', { area: 'stability', surface, severity: 'P1', name: '离线 1440 场景 0 console error / 0 页面异常' },
      browser.telemetry.consoleErrors.length === 0 && browser.telemetry.pageErrors.length === 0, { consoleErrors: browser.telemetry.consoleErrors.slice(0, 5), pageErrors: browser.telemetry.pageErrors.slice(0, 5) });
  } catch (e) {
    record('offline-1440-scenario-error', { area, surface, severity: 'P0', name: '离线 1440 场景异常' }, false, String(e && e.stack ? e.stack : e));
  }
}

// ---------------------------------------------------------------------------
// 离线常驻产物页签跨导出（陈旧徽标复现）——独立轻量场景
// ---------------------------------------------------------------------------
async function testOfflineStaleBadge(browser) {
  const area = 'offline-export';
  const surface = 'offline';
  try {
    await browser.setViewport(1440, 900);
    browser.resetTelemetry();
    await browser.navigate(pathToFileURL(join(root, 'release/study-agent-harness.html')).href);
    await browser.waitFor("document.getElementById('btnLoadDemo')", '离线入口', 12000);
    await browser.evaluate(PAGE_HELPERS);
    await openOfflineReady(browser, { w: 1440, h: 900 });
    // 先打开工作台并停在产物页签
    await browser.evaluate("document.getElementById('btnWbToggle').click(); true");
    await sleep(300);
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-artifacts'); if (t) t.click(); return true; })()");
    await sleep(480);
    const before = await browser.evaluate("(() => { const b = document.getElementById('wbReplayBox'); return { tab: document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]').getAttribute('data-wb-tab'), chip: b && b.querySelector('.tag') ? b.querySelector('.tag').textContent : null }; })()");
    // 打开导出弹窗（常驻产物页签）
    await offlineInstallHooks(browser);
    await browser.waitFor("document.getElementById('exportModal') && !document.getElementById('exportModal').hidden && document.getElementById('exportModal').getAttribute('data-harness-enhanced') === '1'", '离线导出弹窗', 8000);
    await sleep(300);
    await offlineCloseModal(browser);
    await sleep(420);
    const after = await browser.evaluate("(() => { const b = document.getElementById('wbReplayBox'); const tab = document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]'); return { tab: tab ? tab.getAttribute('data-wb-tab') : null, chip: b && b.querySelector('.tag') ? b.querySelector('.tag').textContent : null, text: b ? b.textContent.replace(/\\s+/g, ' ').slice(0, 220) : null, status: document.getElementById('statusChip').textContent, dossierGenerated: Boolean(document.querySelector('#wbPanel .artifact-row[data-artifact=\"dossier\"]') && !document.querySelector('#wbPanel .artifact-row[data-artifact=\"dossier\"]').disabled) }; })()");
    record('offline-replay-badge-after-export-stale', { area, surface, severity: 'P1', ac: 'AC-17', name: '离线常驻产物页签跨导出后：回放记录徽标应更新为档案回放状态（回放一致），不得停留在过期的「回放未检查」' },
      after.tab === 'artifacts' && after.dossierGenerated && after.chip === '回放一致', { before, after });
    // 切页签再回来：仍停留在过期徽标（未选择档案行/未重开弹窗）
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-evidence'); if (t) t.click(); return true; })()");
    await sleep(360);
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-artifacts'); if (t) t.click(); return true; })()");
    await sleep(480);
    const afterSwitch = await browser.evaluate("(() => { const b = document.getElementById('wbReplayBox'); return { chip: b && b.querySelector('.tag') ? b.querySelector('.tag').textContent : null, text: b ? b.textContent.replace(/\\s+/g, ' ').slice(0, 160) : null }; })()");
    // 选择研究档案行后（dossier-preview 渲染）可恢复为回放一致
    await browser.evaluate("(() => { const r = document.querySelector('#wbPanel .artifact-row[data-artifact=\"dossier\"]'); if (r) r.click(); return true; })()");
    await sleep(520);
    const afterDossier = await browser.evaluate("(() => { const b = document.getElementById('wbReplayBox'); return { chip: b && b.querySelector('.tag') ? b.querySelector('.tag').textContent : null, text: b ? b.textContent.replace(/\\s+/g, ' ').slice(0, 160) : null }; })()");
    record('offline-replay-badge-recovers-after-dossier-select', { area, surface, severity: 'P2', ac: 'AC-17', name: '离线回放记录徽标在选中研究档案行后可恢复为「回放一致」（佐证为同页刷新缺失；切页签不恢复）' },
      afterDossier.chip === '回放一致', { afterSwitch, afterDossier });
  } catch (e) {
    record('offline-stale-scenario-error', { area, surface, severity: 'P0', name: '离线陈旧徽标场景异常' }, false, String(e && e.stack ? e.stack : e));
  }
}

// ---------------------------------------------------------------------------
// 离线 320 / 1024（导出弹窗几何、Toast 避让、预览、抽屉）
// ---------------------------------------------------------------------------
async function testOffline320(browser) {
  const area = 'offline-320';
  const surface = 'offline';
  try {
    await openOfflineReady(browser, { w: 320, h: 640 });
    await browser.evaluate("(() => { const b = document.querySelector('#finalizeCard [data-export]'); if (b) { b.focus(); b.click(); } return true; })()");
    await browser.waitFor("document.getElementById('exportModal') && !document.getElementById('exportModal').hidden && document.getElementById('exportModal').getAttribute('data-harness-enhanced') === '1'", '离线 320 导出弹窗', 8000);
    await sleep(320);
    const m320 = await browser.evaluate(`(() => {
      const modal = document.querySelector('#exportModal .modal'); const mr = __t92.rect(modal);
      const foot = document.querySelector('#exportModal .modal-foot');
      const footBtns = Array.from(foot.querySelectorAll('button')).map((b) => ({ text: b.textContent, rect: __t92.rect(b), h: Math.round(b.getBoundingClientRect().height), visible: __t92.displayed(b) }));
      let overlapPairs = 0;
      for (let i = 0; i < footBtns.length; i += 1) for (let j = i + 1; j < footBtns.length; j += 1) if (__t92.overlaps(footBtns[i].rect, footBtns[j].rect) > 0) overlapPairs += 1;
      const cards = Array.from(document.querySelectorAll('#exportModal .manifest li'));
      return { modal: mr, docOverflow: __t92.overflow(), footBtns, overlapPairs, cols: getComputedStyle(document.querySelector('#exportModal .manifest')).gridTemplateColumns.split(' ').filter(Boolean).length,
        badCards: cards.filter((c) => c.scrollWidth > c.clientWidth + 1 || Array.from(c.querySelectorAll('.m-name,.m-hash,.m-facts')).some((x) => x.scrollWidth > x.clientWidth + 1)).length,
        previewToggleH: Math.round(document.getElementById('btnTogglePreview').getBoundingClientRect().height), closeH: Math.round(document.getElementById('btnCloseModal').getBoundingClientRect().height), focus: __t92.active().id, storage: __t92.storageState() };
    })()`);
    await browser.screenshot('offline-export-320.png');
    record('offline-320-export-modal-fit', { area, surface, severity: 'P1', ac: 'AC-16', name: '离线 320 导出弹窗：矩形在 320×640 内、无横向溢出、footer 4 按钮可见且 ≥40px 不重叠、单列、完整哈希不撑破卡片、关闭/预览按钮 ≥40px' },
      m320.modal.left >= 0 && m320.modal.right <= 320 && m320.modal.top >= 0 && m320.modal.bottom <= 640 && m320.docOverflow.doc <= 0 && m320.footBtns.length === 4 && m320.footBtns.every((b) => b.visible && b.h >= 40) && m320.overlapPairs === 0 && m320.cols === 1 && m320.badCards === 0 && m320.previewToggleH >= 40 && m320.storage.ls === 0,
      { ...m320, footBtns: m320.footBtns.map((b) => ({ text: b.text, h: b.h, visible: b.visible })) });
    record('offline-320-export-close-touch', { area: 'a11y', surface, severity: 'P2', ac: 'AC-16/§4.7', name: '离线 320 导出弹窗右上关闭按钮触控 ≥40×40（§4.5.2 表述为可增到 40×40，按 P2 记录）' },
      m320.closeH >= 40, { closeH: m320.closeH });
    // Toast 与 footer/按钮矩形交叠面积为 0（点击下载触发 Toast）
    await browser.evaluate("(() => { const oc = URL.createObjectURL; window.__t92oc = oc; URL.createObjectURL = function () { return 'blob:t92'; }; const ok = HTMLAnchorElement.prototype.click; window.__t92ok = ok; HTMLAnchorElement.prototype.click = function () {}; const b = document.querySelector('#exportModal .modal-foot [data-download=\"research-dossier.md\"]'); if (b) b.click(); return true; })()");
    await sleep(260);
    const toastInfo = await browser.evaluate("(() => { const t = document.getElementById('toast'); const tr = __t92.rect(t); const foot = document.querySelector('#exportModal .modal-foot'); const fr = __t92.rect(foot); const btns = Array.from(foot.querySelectorAll('button')).map((b) => __t92.rect(b)); return { shown: t.classList.contains('show'), rect: tr, foot: fr, overlapFoot: __t92.overlaps(tr, fr), overlapBtns: btns.map((r) => __t92.overlaps(tr, r)), text: t.textContent }; })()");
    record('offline-320-toast-avoid-footer', { area, surface, severity: 'P1', ac: 'AC-16', name: '离线 320 下载 Toast 不遮挡弹窗 footer 或底部按钮（交叠面积 0）' },
      toastInfo.shown && toastInfo.overlapFoot === 0 && toastInfo.overlapBtns.every((x) => x === 0), toastInfo);
    await browser.evaluate("(() => { URL.createObjectURL = window.__t92oc; HTMLAnchorElement.prototype.click = window.__t92ok; document.getElementById('btnTogglePreview').click(); return true; })()");
    await sleep(260);
    const p320 = await browser.evaluate("(() => { const box = document.getElementById('exportPreviewBox'); const pre = document.getElementById('exportPreview'); const s = getComputedStyle(pre); const r = __t92.rect(pre); return { hidden: box.hidden, maxH: s.maxHeight, overflowY: s.overflowY, scrollable: pre.scrollHeight > pre.clientHeight, preLen: pre.textContent.length, children: pre.children.length, rect: r, docOverflow: __t92.overflow().doc, btnText: document.getElementById('btnTogglePreview').textContent, focus: __t92.active().id }; })()");
    await browser.screenshot('offline-export-preview-320.png');
    record('offline-320-preview-internal-scroll', { area, surface, severity: 'P1', ac: 'AC-16/AC-13', name: '离线 320 预览：内部滚动（scrollHeight>clientHeight）、max-height ≤ 360px、纯文本无子元素、无横向溢出、开关文案「收起预览」、焦点留在开关' },
      !p320.hidden && p320.overflowY === 'auto' && p320.scrollable && p320.children === 0 && p320.docOverflow <= 0 && p320.btnText === '收起研究档案预览' && p320.focus === 'btnTogglePreview' && parseFloat(p320.maxH) <= 361, p320);
    await browser.evaluate("document.getElementById('btnCloseModal2').click(); true");
    await sleep(380);
    // 320 抽屉 + 回放定位
    await browser.evaluate("document.getElementById('btnWbToggle').click(); true");
    await sleep(360);
    const wb320 = await browser.evaluate("(() => { const wb = document.getElementById('workbench'); const r = __t92.rect(wb); return { open: wb.classList.contains('open'), w: r.w, overflow: __t92.overflow(), focus: __t92.active().id, tabs: Array.from(document.querySelectorAll('#wbTabs .wb-tab')).map((t) => t.getAttribute('data-wb-tab') + ':' + t.getAttribute('aria-selected')) }; })()");
    await browser.evaluate("(() => { const t = document.getElementById('wbtab-artifacts'); if (t) t.click(); return true; })()");
    await sleep(460);
    const box320 = await browser.evaluate("(() => { const b = document.getElementById('wbReplayBox'); return { exists: Boolean(b), btn: b && b.querySelector('[data-harness-locate=\"evidence\"]') ? true : false, h: b && b.querySelector('[data-harness-locate=\"evidence\"]') ? Math.round(b.querySelector('[data-harness-locate=\"evidence\"]').getBoundingClientRect().height) : 0, text: b ? b.textContent.replace(/\\s+/g, ' ').slice(0, 160) : null }; })()");
    await browser.evaluate("(() => { const b = document.querySelector('#wbReplayBox [data-harness-locate=\"claims\"]'); if (b) b.click(); return true; })()");
    await sleep(460);
    const loc320 = await browser.evaluate("(() => { const wb = document.getElementById('workbench'); const ae = document.activeElement; return { wbOpen: wb.classList.contains('open'), focusInWb: __t92.inside('#workbench'), activeBody: ae === document.body, selectedClaim: Boolean(document.querySelector('#wbPanel .wb-claim[aria-pressed=\"true\"]')), focusedClaim: Boolean(ae && ae.classList.contains && ae.classList.contains('wb-claim')), overflow: __t92.overflow().doc, storage: __t92.storageState() }; })()");
    record('offline-320-drawer-replay-locate', { area, surface, severity: 'P1', ac: 'AC-19/AC-16', name: '离线 320 抽屉：宽 294.4/无溢出；产物页签回放块定位按钮 ≥40px；「查看主张」保持抽屉打开、焦点在 #workbench 内并聚焦选中主张、无溢出/storage 0' },
      wb320.open && Math.abs(wb320.w - 294.4) <= 0.8 && wb320.overflow.doc <= 0 && box320.exists && box320.btn && box320.h >= 40 && loc320.wbOpen && loc320.focusInWb && !loc320.activeBody && loc320.selectedClaim && loc320.focusedClaim && loc320.overflow <= 0 && loc320.storage.ls === 0,
      { wb320, box320, loc320 });
    // 320 页签键盘（抽屉内）
    await browser.evaluate("(() => { const t = document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]'); if (t) t.focus(); return true; })()");
    await browser.pressKey('End');
    const kEnd = await browser.evaluate("({ active: document.activeElement.id, sel: document.getElementById('wbtab-trace').getAttribute('aria-selected'), lbl: document.getElementById('wbPanel').getAttribute('aria-labelledby'), overflow: __t92.overflow().doc })");
    record('offline-320-tab-key-end', { area: 'regression', surface, severity: 'P2', ac: 'T-91 AC-10', name: '离线 320 抽屉页签键盘 End → trace 选中/焦点页签/labelledby 同步/无溢出' },
      kEnd.active === 'wbtab-trace' && kEnd.sel === 'true' && kEnd.lbl === 'wbtab-trace' && kEnd.overflow <= 0, kEnd);
    record('offline-320-console-errors-zero', { area: 'stability', surface, severity: 'P1', name: '离线 320 场景 0 console error / 0 页面异常' },
      browser.telemetry.consoleErrors.length === 0 && browser.telemetry.pageErrors.length === 0, { consoleErrors: browser.telemetry.consoleErrors.slice(0, 5), pageErrors: browser.telemetry.pageErrors.slice(0, 5) });
  } catch (e) {
    record('offline-320-scenario-error', { area, surface, severity: 'P0', name: '离线 320 场景异常' }, false, String(e && e.stack ? e.stack : e));
  }
}

async function testOffline1024(browser) {
  const area = 'offline-1024';
  const surface = 'offline';
  try {
    await openOfflineReady(browser, { w: 1024, h: 768 });
    await browser.evaluate("(() => { const b = document.querySelector('#finalizeCard [data-export]'); if (b) { b.focus(); b.click(); } return true; })()");
    await browser.waitFor("document.getElementById('exportModal') && !document.getElementById('exportModal').hidden && document.getElementById('exportModal').getAttribute('data-harness-enhanced') === '1'", '离线 1024 导出弹窗', 8000);
    await sleep(320);
    const m1024 = await browser.evaluate("(() => { const modal = document.querySelector('#exportModal .modal'); const r = __t92.rect(modal); const man = document.querySelector('#exportModal .manifest'); return { rect: r, modalW: Math.round(r.w), cols: getComputedStyle(man).gridTemplateColumns.split(' ').filter(Boolean).length, overflow: __t92.overflow().doc, focus: __t92.active().id, storage: __t92.storageState() }; })()");
    await browser.screenshot('offline-export-1024.png');
    record('offline-1024-export-modal', { area, surface, severity: 'P1', ac: 'AC-16', name: '离线 1024 导出弹窗：宽度 ≥700、清单 3 列、无横向溢出、焦点在关闭按钮、storage 0' },
      m1024.modalW >= 700 && m1024.cols === 3 && m1024.overflow <= 0 && m1024.focus === 'btnCloseModal' && m1024.storage.ls === 0, m1024);
    await browser.evaluate("document.getElementById('btnCloseModal2').click(); true");
    await sleep(360);
    await browser.evaluate("document.getElementById('btnWbToggle').click(); true");
    await sleep(360);
    const wb1024 = await browser.evaluate("({ open: !document.getElementById('app').classList.contains('wb-closed'), overflow: __t92.overflow().doc, w: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), active: __t92.active().id })");
    record('offline-1024-workbench-no-overflow', { area: 'regression', surface, severity: 'P1', ac: 'T-91 回归', name: '离线 1024 工作台打开无横向溢出（T-92 未引入回归；离线 1024–1199 覆盖式差异按验收记录并入 T-93）' },
      wb1024.open && wb1024.overflow <= 0, wb1024);
    record('offline-1024-console-errors-zero', { area: 'stability', surface, severity: 'P1', name: '离线 1024 场景 0 console error / 0 页面异常' },
      browser.telemetry.consoleErrors.length === 0 && browser.telemetry.pageErrors.length === 0, { consoleErrors: browser.telemetry.consoleErrors.slice(0, 5), pageErrors: browser.telemetry.pageErrors.slice(0, 5) });
  } catch (e) {
    record('offline-1024-scenario-error', { area, surface, severity: 'P0', name: '离线 1024 场景异常' }, false, String(e && e.stack ? e.stack : e));
  }
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------
async function main() {
  const startedAt = new Date().toISOString();
  const fingerprints = runStaticChecks();
  const chromeBin = findBrowser();
  const profileDir = mkdtempSync(join(tmpdir(), 't92-chrome-'));
  const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-features=Translate,MediaRouter,OptimizationHints', '--mute-audio', '--hide-scrollbars', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let cdp;
  try {
    const wsUrl = await new Promise((res, rej) => {
      let buf = '';
      chrome.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/); if (m) res(m[1]); });
      setTimeout(() => rej(new Error('Chrome 启动超时')), 15000);
    });
    cdp = new CDP(wsUrl);
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const browser = new Browser(cdp, sessionId);
    await browser.send('Page.enable');
    await browser.send('Runtime.enable');
    await browser.send('Network.enable');
    await browser.send('Debugger.enable');
    await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

    await testCloud1440(browser);
    await testCloud1024AndT91(browser);
    await testCloud320(browser);
    await testOffline1440(browser);
    await testOfflineStaleBadge(browser);
    await testOffline320(browser);
    await testOffline1024(browser);
  } catch (e) {
    record('global-scenario-error', { area: 'stability', surface: 'harness', severity: 'P0', name: '全局场景异常' }, false, String(e && e.stack ? e.stack : e));
  } finally {
    try { if (cdp) cdp.close(); } catch { /* ignore */ }
    try { chrome.kill('SIGKILL'); } catch { /* ignore */ }
    await sleep(300);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  const failed = results.filter((r) => r.passed === false);
  const failedIds = failed.map((r) => r.id);
  const bySeverity = { P0: 0, P1: 0, P2: 0 };
  const failedBySeverity = { P0: 0, P1: 0, P2: 0 };
  for (const r of results) {
    if (r.severity in bySeverity) bySeverity[r.severity] += 1;
    if (r.passed === false && r.severity in failedBySeverity) failedBySeverity[r.severity] += 1;
  }
  const blocking = failed.filter((r) => r.severity === 'P0' || r.severity === 'P1');
  const report = {
    task: 'T-92 red-team audit (export/replay)',
    ok: failed.filter((r) => r.severity === 'P0' || r.severity === 'P1').length === 0,
    base: { expected: 'cb7490edfc88562b64df37978302d13df6e04f40', note: 'origin/main = cb7490e' },
    startedAt, finishedAt: new Date().toISOString(),
    fingerprints,
    summary: { total: results.length, passed: results.filter((r) => r.passed === true).length, failed: failed.length, info: results.filter((r) => r.passed === null).length, bySeverity, failedBySeverity, blockingFailedIds: blocking.map((r) => r.id) },
    failedIds,
    results
  };
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, total: report.summary.total, passed: report.summary.passed, failed: report.summary.failed, failedBySeverity, failedIds, report: reportPath, shotsDir }, null, 2));
  process.exit(blocking.length === 0 ? 0 : 1);
}

main().catch((e) => { console.error('T-92 AUDIT ERROR', e); process.exit(2); });
