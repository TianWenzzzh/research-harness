// 云端 P1 真实 Chrome/CDP 验收（fixture 注入；不访问真实外网/模型）：
// 入口文案/Key 弹窗/匿名配额/隐私三处/事件驱动流式/断线重连/来源字段/缺口三处同源/模型徽标/
// 四类降级卡/三栏闸门（1440 三栏、1024–1199 两栏+决定整行、768/320 单列与阈值）/导出/320×640 首屏/零外链/零错误。
// 用法：node scripts/cloud_ui_smoke.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createCloudApp } from '../server/app.js';
import { loadConfig } from '../server/config.js';
import { parseOpenAlexResponse } from '../server/adapters/retrieval/openalex.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const shotsIdx = process.argv.indexOf('--screenshots');
const SHOTS_DIR = shotsIdx >= 0 && process.argv[shotsIdx + 1] ? resolve(process.argv[shotsIdx + 1]) : null;
if (SHOTS_DIR) mkdirSync(SHOTS_DIR, { recursive: true });
async function captureShot(name) {
  if (!SHOTS_DIR || !sendPageRef) return;
  try {
    const r = await sendPageRef('Page.captureScreenshot', { format: 'png' });
    if (r && r.data) writeFileSync(join(SHOTS_DIR, name), Buffer.from(r.data, 'base64'));
  } catch { /* 截图不影响断言 */ }
}
const OFFLINE_BYTES = 699675;
const OFFLINE_SHA = '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba';

const OA = {
  results: [{
    id: 'https://openalex.org/W9101',
    doi: 'https://doi.org/10.1234/ui.1001',
    display_name: 'Study time and mathematics achievement: an observational analysis',
    publication_year: 2024,
    authorships: [{ author: { display_name: 'Ada Lovelace' } }],
    primary_location: { source: { display_name: 'Journal of Learning Analytics' }, landing_page_url: 'https://example.org/ui/1001' },
    abstract_inverted_index: { 'This': [0], 'study': [1, 3], 'examines': [2], 'time': [4], 'and': [5], 'mathematics': [6], 'achievement': [7], 'in': [8], 'observational': [9], 'data.': [10] }
  }]
};
const CR = {
  message: {
    items: [
      {
        DOI: '10.1234/ui.1001',
        title: ['Study time and mathematics achievement: an observational analysis'],
        author: [{ given: 'Ada', family: 'Lovelace' }],
        issued: { 'date-parts': [[2024]] },
        'container-title': ['Journal of Learning Analytics'],
        URL: 'https://example.org/ui/cr1001',
        abstract: '<jats:p>Longer Crossref abstract about study time and mathematics achievement.</jats:p>'
      },
      {
        DOI: '10.1234/ui.2002',
        title: ['Second record on student outcomes'],
        author: [{ given: 'Marie', family: 'Curie' }],
        issued: { 'date-parts': [[2020]] },
        'container-title': ['Research Methods Quarterly'],
        URL: 'https://example.org/ui/cr2002',
        abstract: '<jats:p>Second record abstract.</jats:p>'
      }
    ]
  }
};
const ARXIV = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom"><entry><id>http://arxiv.org/abs/2409.13740v1</id><published>2024-09-17T00:00:00Z</published><title>Language agents achieve superhuman synthesis of scientific knowledge</title><summary>PaperQA2 uses tools and evidence gathering for scientific literature question answering.</summary><author><name>FutureHouse Authors</name></author></entry></feed>`;
const validId = parseOpenAlexResponse(OA, { retrievedAt: '2026-12-20T00:00:00.000Z' })[0].id;
const llmOkText = JSON.stringify({
  summary: 'UI 模型建议（untrusted）',
  suggestedClaims: [
    { text: `基于真实检索记录的草稿建议 [${validId}]`, evidenceIds: [validId] },
    { text: '编造引用 10.9999/ui.fake', evidenceIds: [validId] }
  ],
  reviewNotes: ['建议核对全文与样本局限']
});

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
function sse(text) {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    start(c) {
      const parts = [text.slice(0, Math.max(1, Math.floor(text.length / 2))), text.slice(Math.max(1, Math.floor(text.length / 2)))];
      for (const p of parts) c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`));
      c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 50, completion_tokens: 20 } })}\n\n`));
      c.enqueue(enc.encode('data: [DONE]\n\n'));
      c.close();
    }
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
function makeFetch({ retrieval = 'ok', llm = 'ok', llmStatus = 503, calls = [] } = {}) {
  return async (url, init = {}) => {
    const u = new URL(String(url));
    calls.push({ host: u.hostname, path: u.pathname, method: init.method || 'GET' });
    if (u.hostname === 'api.openalex.org') {
      if (retrieval === 'empty') return json({ results: [] });
      if (retrieval === 'fail') return new Response('err', { status: 500 });
      return json(OA);
    }
    if (u.hostname === 'api.crossref.org') {
      if (retrieval === 'empty') return json({ message: { items: [] } });
      if (retrieval === 'fail') return new Response('err', { status: 500 });
      return json(CR);
    }
    if (u.hostname === 'export.arxiv.org') {
      if (retrieval === 'empty') return new Response('<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"></feed>', { status: 200 });
      if (retrieval === 'fail') return new Response('err', { status: 500 });
      return new Response(ARXIV, { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    }
    if (u.hostname === 'llm.example.test') {
      if (llm === 'fail') return new Response('upstream error', { status: llmStatus });
      return sse(llmOkText);
    }
    throw new Error(`unexpected host ${u.hostname}`);
  };
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
class CDP {
  constructor(wsUrl) { this.ws = new WebSocket(wsUrl); this.nextId = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', () => res()); this.ws.addEventListener('error', () => rej(new Error('CDP WebSocket error'))); });
    this.ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (p.timer) clearTimeout(p.timer);
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`)); else p.resolve(msg.result);
        return;
      }
      for (const fn of this.handlers.get(msg.method) || []) { try { fn(msg.params, msg.sessionId); } catch { /* ignore */ } }
    });
  }
  on(method, fn) { const list = this.handlers.get(method) || []; list.push(fn); this.handlers.set(method, list); }
  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method} timeout`)); }, 20000);
      this.pending.set(id, { resolve, reject, method, timer });
      try { this.ws.send(JSON.stringify(payload)); } catch (e) { clearTimeout(timer); this.pending.delete(id); reject(e); }
    });
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

const results = [];
let currentPhase = 'init';
function check(id, ok, detail) {
  results.push({ id, ok: Boolean(ok), detail: detail === undefined ? null : detail });
  if (!ok) console.error('FAIL', id, detail === undefined ? '' : JSON.stringify(detail).slice(0, 600));
}
function assert(cond, message) { if (!cond) throw new Error(message || 'assertion failed'); }

const sharedLogs = [];
async function startApp({ env = {}, fetchImpl = makeFetch(), dataDir = null, port = 0, logs = sharedLogs } = {}) {
  const tmp = dataDir || mkdtempSync(join(tmpdir(), 'rh-cloud-ui-data-'));
  const baseEnv = {
    DATA_DIR: tmp,
    NODE_ENV: 'test',
    CLOUD_METRICS_TOKEN: 'ui-metrics-token',
    LLM_KEY: 'ui-llm-key-not-real',
    LLM_BASE_URL: 'https://llm.example.test/v1',
    LLM_MODEL: 'ui-model',
    CLOUD_LLM_INPUT_USD_PER_1K: '1',
    CLOUD_LLM_OUTPUT_USD_PER_1K: '2',
    CLOUD_LLM_TIMEOUT_MS: '1000',
    CLOUD_LLM_MAX_RETRIES: '0',
    CLOUD_RETRIEVAL_TIMEOUT_MS: '1000',
    CLOUD_RETRIEVAL_RETRIES: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_OPENALEX_MS: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_CROSSREF_MS: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_ARXIV_MS: '0',
    CLOUD_STEP_DELAY_MS: '25',
    ...env
  };
  const config = loadConfig(baseEnv, { root, dataDir: tmp });
  const app = createCloudApp({ root, config, fetchImpl, logStream: { write(l) { logs.push(l); } }, sleep: async () => {} });
  await app.listen(port, '127.0.0.1');
  const p = app.port;
  return {
    app, tmp, logs, env: baseEnv, fetchImpl, port: p, base: `http://127.0.0.1:${p}`, config,
    close: async ({ keepData = false } = {}) => {
      try { await app.close({ drainMs: 500 }); } catch { /* ignore */ }
      if (!keepData && !dataDir) rmSync(tmp, { recursive: true, force: true });
    }
  };
}

let sendPageRef = null;
async function evaluate(expr) {
  const res = await sendPageRef('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'evaluate failed');
  return res.result?.value;
}
async function waitFor(expr, desc, timeout = 15000) {
  const st = Date.now();
  let last = '';
  while (Date.now() - st < timeout) {
    try { if (await evaluate(`Boolean(${expr})`)) return true; } catch (e) { last = e.message; }
    await sleep(50);
  }
  throw new Error(`waitFor timeout: ${desc}${last ? ` (${last})` : ''}`);
}
async function setViewport(w, h) {
  await sendPageRef('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w <= 420 });
  await sleep(120);
}
async function click(sel) {
  await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('missing ${sel.replace(/'/g, '')}'); el.click(); return true; })()`);
}
async function setInput(sel, value) {
  await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('missing input'); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
}
async function pressKey(key, shift = false) {
  const vk = key === 'Tab' ? 9 : (key === 'Escape' ? 27 : 0);
  const code = key === 'Escape' ? 'Escape' : key;
  const modifiers = shift ? 8 : 0;
  await sendPageRef('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
  await sendPageRef('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
  await sleep(50);
}
async function keyTap(key, code, vk, modifiers = 0) {
  const base = { key, code: code || key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers };
  await sendPageRef('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
  if (key === 'Enter') await sendPageRef('Input.dispatchKeyEvent', { type: 'char', text: '\r', ...base });
  await sendPageRef('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  await sleep(90);
}
async function mouseDrag(x1, y1, x2, y2) {
  await sendPageRef('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', buttons: 1, clickCount: 1 });
  await sendPageRef('Input.dispatchMouseEvent', { type: 'mouseMoved', x: (x1 + x2) / 2, y: y2, button: 'left', buttons: 1 });
  await sendPageRef('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x2, y: y2, button: 'left', buttons: 1 });
  await sendPageRef('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(120);
}
async function mouseDblClick(x, y) {
  await sendPageRef('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await sendPageRef('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  await sendPageRef('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 2 });
  await sendPageRef('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 2 });
  await sleep(160);
}
async function navigate(base) {
  await sendPageRef('Page.navigate', { url: `${base}/cloud` });
  await waitFor("document.readyState === 'complete' && document.getElementById('quotaRuns') && !document.getElementById('quotaRuns').textContent.includes('--')", 'cloud page ready', 15000);
}
async function pageSnapshot() {
  return evaluate(`(() => ({
    viewEntry: !document.getElementById('entryView').hidden,
    viewWorkspace: !document.getElementById('workspaceView').hidden,
    quotaRuns: document.getElementById('quotaRuns').textContent,
    quotaTokens: document.getElementById('quotaTokens').textContent,
    quotaAria: { role: document.getElementById('tokenProgress').getAttribute('role'), now: document.getElementById('tokenProgress').getAttribute('aria-valuenow'), max: document.getElementById('tokenProgress').getAttribute('aria-valuemax'), min: document.getElementById('tokenProgress').getAttribute('aria-valuemin'), text: document.getElementById('tokenProgress').getAttribute('aria-valuetext'), label: document.getElementById('tokenProgress').getAttribute('aria-label') },
    keyChip: document.getElementById('keyStatusChip').textContent,
    primary: document.getElementById('btnPrimaryAction').textContent,
    overflow: document.documentElement.scrollWidth - window.innerWidth
  }))()`);
}
async function gateMetrics() {
  return evaluate(`(() => {
    const gate = document.getElementById('gateSection'); const gr = gate.getBoundingClientRect();
    const grid = document.getElementById('gateGrid'); const gs = getComputedStyle(grid);
    const cols = ['gateDecision','gateClaims','gateReview'].map((id) => { const el = document.getElementById(id); const r = el.getBoundingClientRect(); return { id, left: +r.left.toFixed(2), top: +r.top.toFixed(2), width: +r.width.toFixed(2), height: +r.height.toFixed(2) }; });
    const first = gate.querySelector('[data-gate-action="accept"]'); const fr = first ? first.getBoundingClientRect() : null;
    const btns = Array.from(gate.querySelectorAll('.f-actions .btn')).slice(0, 3).map((b) => ({ text: b.textContent.trim(), h: +b.getBoundingClientRect().height.toFixed(2), w: +b.getBoundingClientRect().width.toFixed(2) }));
    const folds = Array.from(document.querySelectorAll('[data-gate-fold]')).map((d) => ({ k: d.getAttribute('data-gate-fold'), open: d.open }));
    return { firstAction: fr ? +(fr.top - gr.top).toFixed(2) : null, cols, gridCols: gs.gridTemplateColumns, domOrder: Array.from(grid.children).map((x) => x.id), folds, btns, gateWidth: +gr.width.toFixed(2), overflow: document.documentElement.scrollWidth - window.innerWidth, bodyOverflow: document.body.scrollWidth - window.innerWidth };
  })()`);
}
async function gapsState() {
  return evaluate(`(() => {
    const grab = (id) => Array.from(document.querySelectorAll('#' + id + ' [data-gap-id]')).map((li) => ({ id: li.getAttribute('data-gap-id'), type: li.getAttribute('data-gap-type'), text: li.textContent.trim() }));
    return { stream: grab('unresolvedGaps'), gate: grab('gateGaps'), exportBox: grab('exportGaps') };
  })()`);
}
async function startRunFromUi(question) {
  await evaluate(`(() => {
    if (!document.getElementById('workspaceView').hidden) return true;
    document.getElementById('btnPrimaryAction').click();
    return true;
  })()`);
  await waitFor("!document.getElementById('workspaceView').hidden && document.getElementById('cloudQuestion')", 'workspace visible', 5000);
  await setInput('#cloudQuestion', question);
  await click('#btnCloudRun');
}
async function waitUiWaiting() {
  await waitFor("document.querySelectorAll('#decisionForm [data-decision-for]').length >= 1 && /项阻断待处理/.test(document.getElementById('gateSummary').textContent)", 'gate waiting UI', 20000);
}
async function decideAllAcceptOrOverride(mode) {
  // mode: 'accept-all' | 'mixed'
  let guard = 0;
  while (guard < 6) {
    guard += 1;
    const remaining = await evaluate("Array.from(document.querySelectorAll('#decisionForm [data-decision-for]')).map(el => el.getAttribute('data-finding-id'))");
    if (remaining.length === 0) return;
    const fid = remaining[0];
    if (mode === 'mixed' && guard === 1) {
      await click(`[data-gate-action="override"][data-finding="${fid}"]`);
      await waitFor(`!!document.querySelector('[data-decision-for="${fid}"] .f-form textarea')`, 'override form', 3000);
      const label = await evaluate(`document.querySelector('[data-decision-for="${fid}"] .f-form label').textContent`);
      check('override-form-label-and-confirm-disabled', label.includes('覆盖理由（必填；记录为人工覆盖，不算系统通过）') && await evaluate(`document.querySelector('[data-decision-for="${fid}"] [data-decision-confirm]').disabled === true`), label);
      await setInput(`[data-decision-for="${fid}"] .f-form textarea`, '人工确认保留并披露局限');
      check('override-confirm-enabled', await evaluate(`document.querySelector('[data-decision-for="${fid}"] [data-decision-confirm]').disabled === false`));
      await click(`[data-decision-for="${fid}"] [data-decision-confirm]`);
      await waitFor(`!document.querySelector('[data-decision-for="${fid}"]')`, 'override decision accepted', 8000);
      await waitFor("document.getElementById('decisionMessage').textContent.includes('人工覆盖') || document.getElementById('decisionForm').textContent.includes('已写理由覆盖')", 'override receipt', 5000);
    } else if (mode === 'mixed' && guard === 2) {
      await click(`[data-gate-action="edit"][data-finding="${fid}"]`);
      await waitFor(`!!document.querySelector('[data-decision-for="${fid}"] .f-form textarea')`, 'edit form', 3000);
      const label = await evaluate(`document.querySelector('[data-decision-for="${fid}"] .f-form label').textContent`);
      check('edit-form-label', label.includes('手动改写主张文本（空内容不能保存；保存后生成新草稿版本）'), label);
      await setInput(`[data-decision-for="${fid}"] .f-form textarea`, '学习时间与数学成绩存在观察性关联（r=0.098，n=395），不代表因果。');
      await click(`[data-decision-for="${fid}"] [data-decision-confirm]`);
      await waitFor(`!document.querySelector('[data-decision-for="${fid}"]')`, 'edit decision accepted', 8000);
    } else {
      await click(`[data-decision-for="${fid}"] [data-decision-confirm]`);
      await waitFor(`!document.querySelector('[data-decision-for="${fid}"]')`, 'accept decision accepted', 8000);
    }
  }
}

async function main() {
  const chromeCands = [process.env.CHROME_BIN, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].filter(Boolean);
  const chromeBin = chromeCands.find((p) => existsSync(p)) || '/usr/bin/chromium';
  const profileDir = mkdtempSync(join(tmpdir(), 'rh-cloud-ui-prof-'));
  mkdirSync(profileDir, { recursive: true });
  const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--disable-background-networking', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let chromeErr = '';
  chrome.stderr.on('data', (d) => { chromeErr = (chromeErr + d.toString()).slice(-3000); });
  let cdp = null;
  const consoleErrors = [];
  const pageExceptions = [];
  const requestUrls = [];
  const requestPostData = [];
  const appsToClose = [];
  let activeMain = null;
  try {
    const portFile = join(profileDir, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(portFile)) { if (Date.now() - t0 > 20000) throw new Error(`Chrome start timeout: ${chromeErr}`); await sleep(50); }
    const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${Number(lines[0])}${lines[1]}`);
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const attached = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const sid = attached.sessionId;
    sendPageRef = (method, params = {}) => cdp.send(method, params, sid);
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); });
    cdp.on('Runtime.exceptionThrown', (p) => pageExceptions.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'exception'));
    cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) requestUrls.push(p.request.url); if (p.request?.postData) requestPostData.push(String(p.request.postData)); });
    await sendPageRef('Page.enable');
    await sendPageRef('Runtime.enable');
    await sendPageRef('Network.enable');
    await sendPageRef('Log.enable');
    await setViewport(1440, 900);

    // ================= 1) 主流程：入口/Key/配额/隐私/流式/重连/来源/缺口/模型/闸门/决定/导出 =================
    const calls = [];
    activeMain = await startApp({ fetchImpl: makeFetch({ calls }) });
    appsToClose.push(activeMain);
    const mainBase = activeMain.base;
    // 离线演示出口只读返回离线单文件，指纹不变
    try {
      const offRes = await fetch(`${mainBase}/study-agent.html`);
      const buf = Buffer.from(await offRes.arrayBuffer());
      const sha = createHash('sha256').update(buf).digest('hex');
      check('offline-link-exact-file', offRes.status === 200 && buf.length === OFFLINE_BYTES && sha === OFFLINE_SHA, { status: offRes.status, bytes: buf.length, sha });
    } catch (e) { check('offline-link-exact-file', false, e.message); }

    const reqStart = requestUrls.length;
    await navigate(mainBase);
    await waitFor("document.getElementById('keyStatusChip').textContent.includes('已配置')", 'server key configured status', 6000);
    const entry = await evaluate(`(() => ({
      badge: document.getElementById('cloudBadge').textContent,
      title: document.getElementById('entryTitle').textContent,
      sub: document.getElementById('entrySub').textContent,
      noticeTitle: document.querySelector('#connectNotice strong').textContent,
      notice: document.getElementById('connectNoticeText').textContent,
      primary: document.getElementById('btnPrimaryAction').textContent,
      hasOfflineLink: Boolean(document.getElementById('offlineLink')),
      hasOfflineHref: Boolean(document.querySelector('a[href="/study-agent.html"]')),
      privacyEntry: document.getElementById('privacySummaryEntry').textContent,
      keyChip: document.getElementById('keyStatusChip').textContent,
      anon: document.getElementById('anonNote').textContent,
      quotaRuns: document.getElementById('quotaRuns').textContent,
      quotaTokens: document.getElementById('quotaTokens').textContent,
      progress: { role: document.getElementById('tokenProgress').getAttribute('role'), now: document.getElementById('tokenProgress').getAttribute('aria-valuenow'), min: document.getElementById('tokenProgress').getAttribute('aria-valuemin'), max: document.getElementById('tokenProgress').getAttribute('aria-valuemax'), text: document.getElementById('tokenProgress').getAttribute('aria-valuetext'), label: document.getElementById('tokenProgress').getAttribute('aria-label') },
      overflow: document.documentElement.scrollWidth - window.innerWidth
    }))()`);
    check('entry-copy-badge-notice-actions',
      entry.badge === '云端增强' &&
      entry.title.includes('Study Agent · 云端增强') &&
      entry.sub.includes('需要联网与模型 Key') &&
      entry.noticeTitle.includes('需要联网与模型 Key') &&
      entry.notice.includes('模型输出仅作建议，不是证据') && entry.notice.includes('不进入证据链') &&
      entry.primary === '开始云端研究' && !entry.hasOfflineLink && !entry.hasOfflineHref,
      entry);
    check('quota-runs-3-and-tokens-20k-progressbar',
      entry.quotaRuns === '剩余 3/3 次' && entry.quotaTokens.includes('0 / 20k tokens') &&
      entry.progress.role === 'progressbar' && entry.progress.label === '模型预算剩余' &&
      entry.progress.now === '100' && entry.progress.max === '100' && entry.progress.min === '0' &&
      entry.progress.text.includes('20k tokens') && entry.overflow <= 0,
      entry);
    // T-87：云端与离线 Harness 同一外壳（侧栏 6 Agent + 顶栏 + 阶段轨/Composer 仅工作区显示）
    const shellEntry = await evaluate(`(() => ({
      agents: document.querySelectorAll('#cloudAgentList .agent-row').length,
      sidebarVisible: document.getElementById('sidebar').getBoundingClientRect().width > 0,
      progressHidden: document.getElementById('progressWrap').hidden,
      composerHidden: document.getElementById('composerCard').hidden,
      title: document.getElementById('cloudTitle').textContent,
      env: document.querySelector('.harness-env').textContent.trim(),
      navLinks: document.querySelectorAll('.cloud-nav a').length
    }))()`);
    check('cloud-harness-shell-entry', shellEntry.agents === 6 && shellEntry.sidebarVisible && shellEntry.progressHidden && shellEntry.composerHidden && shellEntry.title.includes('Study Agent · 云端增强') && shellEntry.env.includes('CLOUD · HARNESS') && shellEntry.navLinks === 0, shellEntry);

    // T-100：首屏后惰性加载一次；命令面板/帮助节点不重复绑定；不写 storage
    await waitFor("window.__cloudLazyReady === true && window.__cloudLazyLoads === 1", 'cloud lazy init once', 5000);
    const lazyCloud = await evaluate(`(() => ({
      ready: window.__cloudLazyReady === true,
      loads: window.__cloudLazyLoads,
      paletteCount: document.querySelectorAll('#cloudPalette').length,
      helpCount: document.querySelectorAll('#cloudHelp').length,
      blockRetained: Boolean(document.querySelector('script[data-lazy-block="cloud"]')),
      storage: [localStorage.length, sessionStorage.length]
    }))()`);
    check('t100-cloud-lazy-init-once-no-dup', lazyCloud.ready && lazyCloud.loads === 1 && lazyCloud.paletteCount === 1 && lazyCloud.helpCount === 1 && lazyCloud.blockRetained && lazyCloud.storage[0] === 0 && lazyCloud.storage[1] === 0, lazyCloud);

    // T-89：云端 ⌘K 命令面板（入口态：键盘打开 / aria / 搜索高亮 / 空态 / 焦点陷阱与返回 / 命令执行 / 不写 storage）
    const beforePaletteFocus = await evaluate("document.activeElement && document.activeElement.id");
    await evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); true");
    await waitFor("!document.getElementById('cloudPalette').hidden && document.activeElement && document.activeElement.id === 'cloudHpInput'", 'cloud palette open (entry)', 3000);
    const palEntry = await evaluate(`(() => {
      const p = document.getElementById('cloudPalette'); const dlg = p.querySelector('.hp-dialog'); const input = document.getElementById('cloudHpInput'); const list = document.getElementById('cloudHpList'); const app = document.getElementById('app');
      const labels = Array.from(document.querySelectorAll('#cloudHpList .hp-item-label')).map((e) => e.textContent);
      const opt0 = document.querySelector('#cloudHpList .hp-item[aria-selected="true"]');
      const statusText = document.getElementById('cloudHpStatus').textContent;
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      const afterTab = document.activeElement && document.activeElement.id;
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
      const afterTabBack = document.activeElement && document.activeElement.id;
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
      const downOpt = document.querySelector('#cloudHpList .hp-item[aria-selected="true"]');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
      const upOpt = document.querySelector('#cloudHpList .hp-item[aria-selected="true"]');
      return {
        hidden: p.hidden, expanded: document.getElementById('btnCloudCmd').getAttribute('aria-expanded'), controls: document.getElementById('btnCloudCmd').getAttribute('aria-controls'),
        dialog: { role: dlg.getAttribute('role'), modal: dlg.getAttribute('aria-modal'), labelled: dlg.getAttribute('aria-labelledby'), described: dlg.getAttribute('aria-describedby') },
        input: { role: input.getAttribute('role'), expanded: input.getAttribute('aria-expanded'), controls: input.getAttribute('aria-controls'), autocomplete: input.getAttribute('aria-autocomplete'), label: input.getAttribute('aria-label') },
        list: { role: list.getAttribute('role'), options: document.querySelectorAll('#cloudHpList .hp-item').length, allOptionRole: Array.from(document.querySelectorAll('#cloudHpList .hp-item')).every((b) => b.getAttribute('role') === 'option'), disabled: document.querySelectorAll('#cloudHpList .hp-item.is-disabled').length, reasons: Array.from(document.querySelectorAll('#cloudHpList .hp-reason')).map((e) => e.textContent), kbds: Array.from(document.querySelectorAll('#cloudHpList .hp-kbd')).map((e) => e.textContent), ariaDisabled: document.querySelectorAll('#cloudHpList .hp-item[aria-disabled="true"]').length },
        inert: app.hasAttribute('inert'), ariaHidden: app.getAttribute('aria-hidden'), labels, groups: document.querySelectorAll('#cloudHpList .hp-group').length,
        opt0: opt0 ? opt0.id : '', activeDesc: input.getAttribute('aria-activedescendant'), statusText,
        afterTab, afterTabBack, downOpt: downOpt ? downOpt.id : '', upOpt: upOpt ? upOpt.id : '',
        active: document.activeElement && document.activeElement.id, storage: [localStorage.length, sessionStorage.length]
      };
    })()`);
    check('cloud-palette-entry-open-aria-trap',
      !palEntry.hidden && palEntry.expanded === 'true' && palEntry.controls === 'cloudPalette' &&
      palEntry.dialog.role === 'dialog' && palEntry.dialog.modal === 'true' && palEntry.dialog.labelled === 'cloudHpTitle' && palEntry.dialog.described === 'cloudHpDesc' &&
      palEntry.input.role === 'combobox' && palEntry.input.expanded === 'true' && palEntry.input.controls === 'cloudHpList' && palEntry.input.autocomplete === 'list' && palEntry.input.label.includes('搜索') &&
      palEntry.list.role === 'listbox' && palEntry.list.allOptionRole && palEntry.list.options === 14 && palEntry.groups >= 4 &&
      palEntry.list.disabled >= 1 && palEntry.list.reasons.length >= 1 && palEntry.list.reasons.every((x) => x.startsWith('不可用：')) && palEntry.list.ariaDisabled === palEntry.list.disabled && palEntry.list.kbds.includes('Enter') && palEntry.list.kbds.includes('Esc') && palEntry.list.kbds.includes('?') &&
      palEntry.inert && palEntry.ariaHidden === 'true' && palEntry.active === 'cloudHpInput' &&
      ['开始云端研究','新建研究','配置模型 Key','隐私与数据流向','打开工作台 · 证据与主张','打开工作台 · 运行轨迹','打开工作台 · 产物','导出研究档案','查看回放记录','快捷键帮助','运行','暂停 / 继续展示','处理人工闸门','聚焦研究问题输入框'].every((x) => palEntry.labels.includes(x)) &&
      palEntry.opt0 === 'cloud-hp-opt-0' && palEntry.activeDesc === 'cloud-hp-opt-0' && palEntry.statusText.includes('8') &&
      palEntry.afterTab === 'cloudHpClose' && palEntry.afterTabBack === 'cloudHpInput' && palEntry.downOpt === 'cloud-hp-opt-1' && palEntry.upOpt === 'cloud-hp-opt-0' &&
      palEntry.storage[0] === 0 && palEntry.storage[1] === 0, palEntry);
    await setInput('#cloudHpInput', '隐私');
    await sleep(70);
    const palFilter = await evaluate(`(() => { const items = Array.from(document.querySelectorAll('#cloudHpList .hp-item')); const hits = Array.from(document.querySelectorAll('#cloudHpList .hp-hit')).map((e) => e.textContent); return { count: items.length, label: items[0] ? items[0].querySelector('.hp-item-label').textContent : '', hits, groups: document.querySelectorAll('#cloudHpList .hp-group').length, activeDesc: document.getElementById('cloudHpInput').getAttribute('aria-activedescendant') }; })()`);
    check('cloud-palette-search-highlight', palFilter.count === 1 && palFilter.label === '隐私与数据流向' && palFilter.hits.includes('隐私') && palFilter.groups === 0 && palFilter.activeDesc === 'cloud-hp-opt-0', palFilter);
    await setInput('#cloudHpInput', 'zzzz无此命令');
    await sleep(70);
    const palNoMatch = await evaluate(`(() => { const input = document.getElementById('cloudHpInput'); const p = document.getElementById('cloudPalette'); return { options: document.querySelectorAll('#cloudHpList .hp-item').length, empty: (document.querySelector('#cloudHpList .hp-empty') || {}).textContent || '', activeDesc: input.getAttribute('aria-activedescendant'), status: document.getElementById('cloudHpStatus').textContent, hidden: p.hidden }; })()`);
    check('cloud-palette-empty-state', palNoMatch.options === 0 && palNoMatch.empty === '没有匹配的命令' && palNoMatch.activeDesc === null && palNoMatch.status === '没有匹配的命令' && !palNoMatch.hidden, palNoMatch);
    await setInput('#cloudHpInput', '隐私');
    await sleep(60);
    await evaluate("document.getElementById('cloudHpInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); true");
    await waitFor("!document.getElementById('privacyDetails').hidden && document.activeElement && document.activeElement.id === 'btnPrivacyClose'", 'palette privacy command', 3000);
    const palPrivacy = await evaluate(`(() => ({ paletteHidden: document.getElementById('cloudPalette').hidden, expanded: document.getElementById('btnCloudCmd').getAttribute('aria-expanded'), inert: document.getElementById('app').hasAttribute('inert'), focus: document.activeElement && document.activeElement.id, storage: [localStorage.length, sessionStorage.length] }))()`);
    check('cloud-palette-exec-privacy-focus', palPrivacy.paletteHidden && palPrivacy.expanded === 'false' && !palPrivacy.inert && palPrivacy.focus === 'btnPrivacyClose' && palPrivacy.storage[0] === 0 && palPrivacy.storage[1] === 0, palPrivacy);
    await click('#btnPrivacyClose');
    await waitFor("document.getElementById('privacyDetails').hidden", 'privacy closed after palette', 3000);
    check('cloud-palette-close-focus-return', await evaluate(`document.activeElement && document.activeElement.id === 'btnCloudCmd'`), await evaluate('document.activeElement && document.activeElement.id'));
    await click('#btnCloudCmd');
    await waitFor("!document.getElementById('cloudPalette').hidden && document.activeElement && document.activeElement.id === 'cloudHpInput'", 'cloud palette reopen for key', 3000);
    await setInput('#cloudHpInput', 'Key');
    await sleep(60);
    const keyFilterFirst = await evaluate("(document.querySelector('#cloudHpList .hp-item-label') || {}).textContent || ''");
    await evaluate("document.getElementById('cloudHpInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); true");
    await waitFor("!document.getElementById('keyModal').hidden && document.activeElement && document.activeElement.id === 'keyInput'", 'palette key command opens modal', 3000);
    const palKey = await evaluate(`(() => ({ paletteHidden: document.getElementById('cloudPalette').hidden, modalOpen: !document.getElementById('keyModal').hidden, focus: document.activeElement && document.activeElement.id, inert: document.getElementById('app').hasAttribute('inert'), ariaHidden: document.getElementById('app').getAttribute('aria-hidden'), storage: [localStorage.length, sessionStorage.length] }))()`);
    check('cloud-palette-exec-key-modal', keyFilterFirst.includes('配置模型 Key') && palKey.paletteHidden && palKey.modalOpen && palKey.focus === 'keyInput' && palKey.inert && palKey.ariaHidden === 'true' && palKey.storage[0] === 0 && palKey.storage[1] === 0, { keyFilterFirst, ...palKey });
    await evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); true");
    await waitFor("document.getElementById('keyModal').hidden", 'key modal closed after palette', 3000);
    check('cloud-palette-key-close-focus', await evaluate("document.activeElement && document.activeElement.id === 'btnCloudCmd'"), await evaluate('document.activeElement && document.activeElement.id'));
    await evaluate("document.getElementById('btnCloudCmd').focus(); true");

    // 320×640 入口首屏
    await setViewport(320, 640);
    await sleep(150);
    const entry320 = await evaluate(`(() => { const actions = document.getElementById('entryActions').getBoundingClientRect(); const p = document.getElementById('btnPrimaryAction').getBoundingClientRect(); return { actionsBottom: +actions.bottom.toFixed(2), viewportH: window.innerHeight, primaryH: +p.height.toFixed(2), overflow: document.documentElement.scrollWidth - window.innerWidth }; })()`);
    check('entry-320x640-first-screen', entry320.actionsBottom <= entry320.viewportH + 1 && entry320.primaryH >= 40 && entry320.overflow <= 0, entry320);
    // T-89：320 宽移动端命令面板可点开、不溢出、触控 ≥40/44、Esc 可关、不写 storage
    await click('#btnCloudCmd');
    await waitFor("!document.getElementById('cloudPalette').hidden && document.activeElement && document.activeElement.id === 'cloudHpInput'", 'cloud palette open 320', 3000);
    await sleep(220);
    const pal320 = await evaluate(`(() => {
      const btn = document.getElementById('btnCloudCmd').getBoundingClientRect(); const dlg = document.querySelector('#cloudPalette .hp-dialog').getBoundingClientRect();
      const close = document.getElementById('cloudHpClose').getBoundingClientRect(); const item = document.querySelector('#cloudHpList .hp-item').getBoundingClientRect();
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const input = document.getElementById('cloudHpInput');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      return { btnW: +btn.width.toFixed(1), btnH: +btn.height.toFixed(1), dlg: { l: +dlg.left.toFixed(1), r: +dlg.right.toFixed(1), t: +dlg.top.toFixed(1), b: +dlg.bottom.toFixed(1) }, vw: window.innerWidth, vh: window.innerHeight, closeW: +close.width.toFixed(1), closeH: +close.height.toFixed(1), itemH: +item.height.toFixed(1), overflow, hiddenAfterEsc: document.getElementById('cloudPalette').hidden, inert: document.getElementById('app').hasAttribute('inert'), storage: [localStorage.length, sessionStorage.length] };
    })()`);
    check('cloud-palette-mobile-320', pal320.btnW > 0 && pal320.btnH >= 40 && pal320.dlg.l >= 0 && pal320.dlg.r <= pal320.vw && pal320.dlg.t >= 0 && pal320.dlg.b <= pal320.vh && pal320.closeW >= 40 && pal320.closeH >= 40 && pal320.itemH >= 44 && pal320.overflow <= 0 && pal320.hiddenAfterEsc && !pal320.inert && pal320.storage[0] === 0 && pal320.storage[1] === 0, pal320);

    // T-89 补修：云端移动抽屉焦点（P1-1 工作台 / P1-2 侧栏）
    const closedA11y = await evaluate(`(() => {
      const sb = document.getElementById('sidebar'); const wb = document.getElementById('workbench'); const center = document.getElementById('center');
      document.getElementById('btnSideClose').focus(); const f1 = document.activeElement && document.activeElement.id;
      document.getElementById('btnNewRun').focus(); const f2 = document.activeElement && document.activeElement.id;
      return { sbInert: sb.hasAttribute('inert'), sbHidden: sb.getAttribute('aria-hidden'), wbInert: wb.hasAttribute('inert'), wbHidden: wb.getAttribute('aria-hidden'), centerInert: center.hasAttribute('inert'), centerHidden: center.getAttribute('aria-hidden'), f1, f2, expanded: document.getElementById('btnMobileAgents').getAttribute('aria-expanded') };
    })()`);
    await evaluate("document.getElementById('btnPrimaryAction').focus(); true");
    const tabTrail = [];
    for (let i = 0; i < 10; i += 1) {
      await pressKey('Tab');
      tabTrail.push(await evaluate(`(() => { const a = document.activeElement; return a ? { id: a.id || a.tagName, inSb: Boolean(a.closest && a.closest('#sidebar')), inWb: Boolean(a.closest && a.closest('#workbench')) } : null; })()`));
    }
    check('cloud-mobile-drawers-closed-inert', closedA11y.sbInert && closedA11y.sbHidden === 'true' && closedA11y.wbInert && closedA11y.wbHidden === 'true' && !closedA11y.centerInert && closedA11y.centerHidden === null && closedA11y.f1 !== 'btnSideClose' && closedA11y.f2 !== 'btnNewRun' && closedA11y.expanded === 'false' && tabTrail.length === 10 && tabTrail.every((x) => x && !x.inSb && !x.inWb), { closedA11y, tabTrail });

    await click('#btnMobileAgents');
    await sleep(90);
    const sideOpen = await evaluate(`(() => { const sb = document.getElementById('sidebar'); const wb = document.getElementById('workbench'); const center = document.getElementById('center'); const a = document.activeElement; return { open: sb.classList.contains('open'), focus: a && a.id, inSb: Boolean(a && a.closest('#sidebar')), sbInert: sb.hasAttribute('inert'), sbHidden: sb.getAttribute('aria-hidden'), wbInert: wb.hasAttribute('inert'), centerInert: center.hasAttribute('inert'), centerHidden: center.getAttribute('aria-hidden'), expanded: document.getElementById('btnMobileAgents').getAttribute('aria-expanded'), scrim: document.getElementById('scrim').classList.contains('show') }; })()`);
    const sideTabs = [];
    for (let i = 0; i < 4; i += 1) { await pressKey('Tab'); sideTabs.push(await evaluate(`(() => { const a = document.activeElement; return { id: a && a.id, inSb: Boolean(a && a.closest && a.closest('#sidebar')) }; })()`)); }
    await pressKey('Tab', true);
    const sideShift = await evaluate(`(() => { const a = document.activeElement; return { id: a && a.id, inSb: Boolean(a && a.closest && a.closest('#sidebar')) }; })()`);
    check('cloud-sidebar-open-focus-trap', sideOpen.open && sideOpen.focus === 'btnSideClose' && sideOpen.inSb && !sideOpen.sbInert && sideOpen.sbHidden === null && sideOpen.wbInert && sideOpen.centerInert && sideOpen.centerHidden === 'true' && sideOpen.expanded === 'true' && sideOpen.scrim && sideTabs.every((x) => x.inSb) && sideTabs.map((x) => x.id).join(',') === 'btnNewRun,btnSideClose,btnNewRun,btnSideClose' && sideShift.inSb && sideShift.id === 'btnNewRun', { sideOpen, sideTabs, sideShift });
    await pressKey('Escape');
    await sleep(80);
    const sideEsc = await evaluate(`(() => ({ open: document.getElementById('sidebar').classList.contains('open'), inert: document.getElementById('sidebar').hasAttribute('inert'), hidden: document.getElementById('sidebar').getAttribute('aria-hidden'), centerInert: document.getElementById('center').hasAttribute('inert'), centerHidden: document.getElementById('center').getAttribute('aria-hidden'), focus: document.activeElement && document.activeElement.id, expanded: document.getElementById('btnMobileAgents').getAttribute('aria-expanded') }))()`);
    await click('#btnMobileAgents');
    await sleep(80);
    const sideReopenFocus = await evaluate("document.activeElement && document.activeElement.id");
    await click('#btnSideClose');
    await sleep(80);
    const sideClose = await evaluate(`(() => ({ focus: document.activeElement && document.activeElement.id, open: document.getElementById('sidebar').classList.contains('open'), inert: document.getElementById('sidebar').hasAttribute('inert'), centerInert: document.getElementById('center').hasAttribute('inert') }))()`);
    await click('#btnMobileAgents');
    await sleep(80);
    await click('#scrim');
    await sleep(80);
    const sideScrim = await evaluate(`(() => ({ focus: document.activeElement && document.activeElement.id, open: document.getElementById('sidebar').classList.contains('open'), inert: document.getElementById('sidebar').hasAttribute('inert') }))()`);
    check('cloud-sidebar-esc-close-scrim-return', sideEsc.open === false && sideEsc.inert === true && sideEsc.hidden === 'true' && sideEsc.centerInert === false && sideEsc.centerHidden === null && sideEsc.focus === 'btnMobileAgents' && sideEsc.expanded === 'false' && sideReopenFocus === 'btnSideClose' && sideClose.focus === 'btnMobileAgents' && sideClose.open === false && sideClose.inert === true && sideClose.centerInert === false && sideScrim.focus === 'btnMobileAgents' && sideScrim.open === false && sideScrim.inert === true, { sideEsc, sideReopenFocus, sideClose, sideScrim });

    await click('#btnWbToggle');
    await sleep(140);
    const wbOpenM = await evaluate(`(() => { const wb = document.getElementById('workbench'); const sb = document.getElementById('sidebar'); const center = document.getElementById('center'); const a = document.activeElement; return { open: wb.classList.contains('open'), inert: wb.hasAttribute('inert'), hidden: wb.getAttribute('aria-hidden'), sbInert: sb.hasAttribute('inert'), centerInert: center.hasAttribute('inert'), centerHidden: center.getAttribute('aria-hidden'), focus: a && a.id, inWb: Boolean(a && a.closest('#workbench')), expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'), scrim: document.getElementById('scrim').classList.contains('show'), overflow: document.documentElement.scrollWidth - window.innerWidth }; })()`);
    const wbTabsM = [];
    for (let i = 0; i < 4; i += 1) { await pressKey('Tab'); wbTabsM.push(await evaluate(`(() => { const a = document.activeElement; return { id: a && a.id, inWb: Boolean(a && a.closest && a.closest('#workbench')) }; })()`)); }
    await pressKey('Tab', true);
    const wbShift = await evaluate(`(() => { const a = document.activeElement; return { id: a && a.id, inWb: Boolean(a && a.closest && a.closest('#workbench')) }; })()`);
    check('cloud-workbench-drawer-open-focus-trap', wbOpenM.open && !wbOpenM.inert && wbOpenM.hidden === null && wbOpenM.sbInert && wbOpenM.centerInert && wbOpenM.centerHidden === 'true' && wbOpenM.focus === 'btnWbClose' && wbOpenM.inWb && wbOpenM.expanded === 'true' && wbOpenM.scrim && wbOpenM.overflow <= 0 && wbTabsM.every((x) => x.inWb) && wbTabsM.map((x) => x.id).join(',') === 'wbTabEvidence,evtab-evidences,btnWbClose,wbTabEvidence' && wbShift.inWb && wbShift.id === 'btnWbClose', { wbOpenM, wbTabsM, wbShift });
    await pressKey('Escape');
    await sleep(80);
    const wbEsc = await evaluate(`(() => ({ open: document.getElementById('workbench').classList.contains('open'), inert: document.getElementById('workbench').hasAttribute('inert'), hidden: document.getElementById('workbench').getAttribute('aria-hidden'), centerInert: document.getElementById('center').hasAttribute('inert'), centerHidden: document.getElementById('center').getAttribute('aria-hidden'), focus: document.activeElement && document.activeElement.id, expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'), appOpen: document.getElementById('app').classList.contains('wb-open') }))()`);
    await click('#btnWbToggle');
    await sleep(120);
    const wbReopenFocus = await evaluate("document.activeElement && document.activeElement.id");
    await click('#btnWbClose');
    await sleep(80);
    const wbClose = await evaluate(`(() => ({ focus: document.activeElement && document.activeElement.id, open: document.getElementById('workbench').classList.contains('open'), inert: document.getElementById('workbench').hasAttribute('inert'), centerInert: document.getElementById('center').hasAttribute('inert') }))()`);
    await click('#btnWbToggle');
    await sleep(120);
    await click('#scrim');
    await sleep(80);
    const wbScrim = await evaluate(`(() => ({ focus: document.activeElement && document.activeElement.id, open: document.getElementById('workbench').classList.contains('open'), inert: document.getElementById('workbench').hasAttribute('inert'), centerInert: document.getElementById('center').hasAttribute('inert') }))()`);
    check('cloud-workbench-drawer-esc-close-scrim-return', wbEsc.open === false && wbEsc.appOpen === false && wbEsc.inert === true && wbEsc.hidden === 'true' && wbEsc.centerInert === false && wbEsc.centerHidden === null && wbEsc.focus === 'btnWbToggle' && wbEsc.expanded === 'false' && wbReopenFocus === 'btnWbClose' && wbClose.focus === 'btnWbToggle' && wbClose.open === false && wbClose.inert === true && wbClose.centerInert === false && wbScrim.focus === 'btnWbToggle' && wbScrim.open === false && wbScrim.inert === true && wbScrim.centerInert === false, { wbEsc, wbReopenFocus, wbClose, wbScrim });
    await setViewport(1440, 900);
    await sleep(120);

    // T-91 规格对齐：入口空态/计数/徽标/关闭页签 tabindex=-1/回焦
    const emptyClosed = await evaluate(`(() => {
      const wb = document.getElementById('workbench'); const toggle = document.getElementById('btnWbToggle'); const badge = document.getElementById('wbBadge'); const sub = document.getElementById('wbSub');
      const tabs = Array.from(document.querySelectorAll('[data-wb-tab]'));
      const nonMinus = Array.from(wb.querySelectorAll('button, input, select, textarea, summary, a[href], [tabindex]')).filter((el) => el.getAttribute('tabindex') !== '-1').length;
      return {
        aria: toggle.getAttribute('aria-label'), title: toggle.getAttribute('title'), badgeHidden: badge.hidden, badgeText: badge.textContent, sub: sub.textContent,
        tabsTi: tabs.map((t) => t.getAttribute('tabindex')).join(','), nonMinus,
        evCount: document.getElementById('wbEvidenceCount').textContent, trCount: document.getElementById('wbTraceCount').textContent, arCount: document.getElementById('wbArtifactsCount').textContent,
        evToolsHidden: document.getElementById('evTools').hidden,
        evText: document.getElementById('sourcesEmptyHint') ? document.getElementById('sourcesEmptyHint').textContent : '',
        trText: document.getElementById('traceEmptyHint').textContent, arText: document.getElementById('artifactsEmptyHint').textContent
      };
    })()`);
    await evaluate("(() => { const b = document.getElementById('btnWbToggle'); b.focus(); b.click(); return true; })()");
    await sleep(160);
    const emptyOpen = await evaluate(`(() => { const wb = document.getElementById('workbench'); const tabs = Array.from(document.querySelectorAll('[data-wb-tab]')); return { open: document.getElementById('app').classList.contains('wb-open'), evText: document.getElementById('wbPaneEvidence').textContent, toolsHidden: document.getElementById('evTools').hidden, tabsTi: tabs.map((t) => t.getAttribute('tabindex')).join(','), sel: tabs.map((t) => t.getAttribute('aria-selected')).join(',') }; })()`);
    await evaluate("document.querySelector('#btnWbClose').click(); true");
    await sleep(140);
    const emptyCloseFocus = await evaluate("document.activeElement && document.activeElement.id");
    check('cloud-t91-empty-state-counts-badge',
      emptyClosed.aria === null && emptyClosed.title === null && emptyClosed.badgeHidden && emptyClosed.badgeText === '' && emptyClosed.sub === '产物与依据' &&
      emptyClosed.tabsTi === '-1,-1,-1,-1' && emptyClosed.nonMinus === 0 &&
      emptyClosed.evCount === '0' && emptyClosed.trCount === '0' && emptyClosed.arCount === '0' && emptyClosed.evToolsHidden &&
      /尚无证据卡/.test(emptyClosed.evText) && /运行并完成检索后/.test(emptyClosed.evText) &&
      /尚无运行事件/.test(emptyClosed.trText) && /运行开始后，事件会按序号追加显示在这里。/.test(emptyClosed.trText) &&
      /尚未导出文件/.test(emptyClosed.arText) && /完成人工闸门后，在「导出与回放」中确认导出/.test(emptyClosed.arText) &&
      emptyOpen.open && emptyOpen.toolsHidden && /尚无证据卡/.test(emptyOpen.evText) && emptyOpen.tabsTi === '-1,0,-1,-1' && emptyOpen.sel === 'false,true,false,false' &&
      emptyCloseFocus === 'btnWbToggle', { emptyClosed, emptyOpen, emptyCloseFocus });

    // 隐私三处（入口 / 详情 / 后续 Composer）
    await click('#btnPrivacyEntry');
    await waitFor("!document.getElementById('privacyDetails').hidden", 'privacy details open', 3000);
    const privacy = await evaluate(`(() => ({ expanded: document.getElementById('btnPrivacyEntry').getAttribute('aria-expanded'), text: document.getElementById('privacyDetails').textContent, entrySummary: document.getElementById('privacySummaryEntry').textContent }))()`);
    check('privacy-entry-and-details', privacy.expanded === 'true' && privacy.entrySummary.includes('提交内容会发送到云端服务端、检索源与模型提供方；不会写入公开仓库。') && privacy.text.includes('发送范围') && privacy.text.includes('不写入公开仓库') && privacy.text.includes('Key 安全') && privacy.text.includes('模型 Key 仅保存在服务端'), privacy.text.slice(0, 300));
    await click('#btnPrivacyClose');
    await waitFor("document.getElementById('privacyDetails').hidden", 'privacy details close', 3000);
    check('privacy-close-returns-focus', await evaluate("document.activeElement && document.activeElement.id === 'btnPrivacyEntry'"));

    // Key 弹窗：password / 不回显 / 焦点陷阱 / Esc 返回 / 保存验证
    await click('#btnOpenKeyFromStatus');
    await waitFor("!document.getElementById('keyModal').hidden", 'key modal open', 3000);
    await sleep(50);
    const modal = await evaluate(`(() => { const input = document.getElementById('keyInput'); const modal = document.querySelector('#keyModal .modal'); const app = document.getElementById('app'); return { active: document.activeElement && document.activeElement.id, type: input.type, autocomplete: input.getAttribute('autocomplete'), dialogRole: modal.getAttribute('role'), ariaModal: modal.getAttribute('aria-modal'), labelled: modal.getAttribute('aria-labelledby'), value: input.value, providerReadonly: document.getElementById('keyProvider').hasAttribute('readonly'), buttonText: document.getElementById('btnKeySave').textContent, help: document.getElementById('keyHelp').textContent, note: document.getElementById('keyStoreNote').textContent, placeholder: input.getAttribute('placeholder'), describedBy: input.getAttribute('aria-describedby'), appInert: app.hasAttribute('inert'), appAriaHidden: app.getAttribute('aria-hidden'), modalText: modal.textContent }; })()`);
    check('key-modal-password-focus-trap-attrs', modal.active === 'keyInput' && modal.type === 'password' && modal.autocomplete === 'off' && modal.dialogRole === 'dialog' && modal.ariaModal === 'true' && modal.labelled === 'keyModalTitle' && modal.value === '' && modal.providerReadonly && modal.appInert && modal.appAriaHidden === 'true', modal);
    check('key-modal-copy-honest-no-save', modal.buttonText === '检查配置状态' && modal.help.includes('只检查服务端是否已配置模型 Key') && modal.help.includes('不会被发送到服务端') && modal.help.includes('不会保存到浏览器或服务端') && modal.note.includes('不发送也不保存输入') && modal.placeholder.includes('不会提交') && (modal.describedBy || '').includes('keyStoreNote') && !modal.modalText.includes('保存并验证') && !modal.modalText.includes('仅提交到云端服务端会话'), { buttonText: modal.buttonText, help: modal.help, note: modal.note, placeholder: modal.placeholder, describedBy: modal.describedBy });
    const trap = await evaluate(`(() => { const modal = document.querySelector('#keyModal .modal'); const list = Array.from(modal.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')).filter((el) => !el.disabled && !el.hidden && el.offsetParent !== null); const last = list[list.length - 1]; last.focus(); last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); const afterForward = document.activeElement.id; const first = list[0]; first.focus(); first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })); const afterBackward = document.activeElement.id; return { forward: afterForward, backward: afterBackward }; })()`);
    check('key-modal-focus-trap', trap.forward === 'btnKeyClose' && trap.backward === 'btnKeyCancel', trap);
    await evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); true");
    await waitFor("document.getElementById('keyModal').hidden", 'key modal closed by Esc', 3000);
    check('key-modal-esc-returns-focus', await evaluate("document.activeElement && document.activeElement.id === 'btnOpenKeyFromStatus' && !document.getElementById('app').hasAttribute('inert') && document.getElementById('app').getAttribute('aria-hidden') === null"), await evaluate("({ active: document.activeElement && document.activeElement.id, inert: document.getElementById('app').hasAttribute('inert'), ariaHidden: document.getElementById('app').getAttribute('aria-hidden') })"));
    // 重开、输入 secret、保存校验；不泄漏
    await click('#btnOpenKeyFromStatus');
    await waitFor("!document.getElementById('keyModal').hidden", 'key modal reopen', 3000);
    await setInput('#keyInput', 'ui-secret-value-should-not-leak');
    await click('#btnKeySave');
    await waitFor("document.getElementById('keyModal').hidden && document.getElementById('keyStatusChip').textContent.includes('已配置')", 'key saved configured', 5000);
    const keyLeak = await evaluate(`(() => ({ inputValue: document.getElementById('keyInput').value, bodyText: document.body.textContent, html: document.documentElement.outerHTML, localStorageLength: localStorage.length, sessionStorageLength: sessionStorage.length, url: location.href, chip: document.getElementById('keyStatusChip').textContent, primaryFocus: document.activeElement && document.activeElement.id }))()`);
    const leaked = keyLeak.bodyText.includes('ui-secret-value-should-not-leak') || keyLeak.html.includes('ui-secret-value-should-not-leak') || keyLeak.url.includes('ui-secret-value-should-not-leak') || keyLeak.inputValue !== '' || keyLeak.localStorageLength !== 0 || keyLeak.sessionStorageLength !== 0;
    check('key-no-echo-no-storage-focus-return', !leaked && keyLeak.chip.includes('已配置 · 服务端会话') && keyLeak.primaryFocus === 'btnOpenKeyFromStatus', { ...keyLeak, html: undefined, bodyText: undefined });
    check('key-input-never-sent-no-storage', !requestPostData.join('\n').includes('ui-secret-value-should-not-leak') && !requestUrls.join('\n').includes('ui-secret-value-should-not-leak'), { postDataCount: requestPostData.length });
    check('key-not-in-server-logs', !sharedLogs.join('\n').includes('ui-secret-value-should-not-leak') && !sharedLogs.join('\n').includes('ui-llm-key-not-real'));

    // 进入工作区 + Composer 隐私/配额
    await click('#btnPrimaryAction');
    await waitFor("!document.getElementById('workspaceView').hidden && document.getElementById('stepList').children.length === 8", 'workspace visible', 5000);
    const comp = await evaluate(`(() => ({ privacy: document.getElementById('privacySummaryComposer').textContent, quota: document.getElementById('composerQuota').textContent, steps: Array.from(document.querySelectorAll('#stepList .step')).map((s) => s.textContent), percentText: Array.from(document.querySelectorAll('#progressSection *')).some((el) => /\\d+%/.test(el.textContent || '')) }))()`);
    check('composer-privacy-and-quota-and-8-stages', comp.privacy.includes('提交内容会发送到云端服务端、检索源与模型提供方；不会写入公开仓库。') && comp.quota.includes('剩余 3/3 次') && comp.quota.includes('20k tokens') && comp.steps.length === 8 && !comp.percentText, comp);
    const shellWs = await evaluate(`(() => ({ progressHidden: document.getElementById('progressWrap').hidden, composerHidden: document.getElementById('composerCard').hidden, agents: document.querySelectorAll('#cloudAgentList .agent-row').length, title: document.getElementById('cloudTitle').textContent, stepsVisible: document.querySelectorAll('#stepList .step').length, stageBar: document.querySelectorAll('#stepList .step').length }))()`);
    check('cloud-harness-shell-workspace', !shellWs.progressHidden && !shellWs.composerHidden && shellWs.agents === 6 && shellWs.title.includes('云端研究工作区') && shellWs.stepsVisible === 8, shellWs);
    // T-88：右侧工作台（证据 / 轨迹 / 产物）
    const wbBefore = await evaluate(`(() => ({ open: document.getElementById('app').classList.contains('wb-open'), visible: document.getElementById('workbench').getBoundingClientRect().width > 0, toggle: Boolean(document.getElementById('btnWbToggle')), tabs: document.querySelectorAll('#wbTabs [data-wb-tab]').length }))()`);
    await click('#btnWbToggle');
    await sleep(120);
    const wbOpen1 = await evaluate(`(() => ({ open: document.getElementById('app').classList.contains('wb-open'), visible: document.getElementById('workbench').getBoundingClientRect().width > 0, expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'), evidence: !document.getElementById('wbPaneEvidence').hidden, trace: !document.getElementById('wbPaneTrace').hidden, artifacts: !document.getElementById('wbPaneArtifacts').hidden }))()`);
    await click('#wbTabTrace');
    await sleep(60);
    const wbTrace = await evaluate(`(() => ({ evidence: !document.getElementById('wbPaneEvidence').hidden, trace: !document.getElementById('wbPaneTrace').hidden, sel: document.getElementById('wbTabTrace').getAttribute('aria-selected') }))()`);
    await click('#wbTabArtifacts');
    await sleep(60);
    const wbArt = await evaluate(`(() => ({ trace: !document.getElementById('wbPaneTrace').hidden, artifacts: !document.getElementById('wbPaneArtifacts').hidden, sel: document.getElementById('wbTabArtifacts').getAttribute('aria-selected') }))()`);
    await click('#btnWbClose');
    await sleep(120);
    const wbClosed = await evaluate(`(() => ({ open: document.getElementById('app').classList.contains('wb-open'), expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded') }))()`);
    check('cloud-workbench-tabs-toggle', wbBefore.toggle && wbBefore.tabs === 4 && !wbBefore.open && !wbBefore.visible && wbOpen1.open && wbOpen1.visible && wbOpen1.expanded === 'true' && wbOpen1.evidence && !wbOpen1.trace && !wbOpen1.artifacts && !wbTrace.evidence && wbTrace.trace && wbTrace.sel === 'true' && !wbArt.trace && wbArt.artifacts && wbArt.sel === 'true' && !wbClosed.open && wbClosed.expanded === 'false', { wbBefore, wbOpen1, wbTrace, wbArt, wbClosed });

    // 发起云端运行
    await startRunFromUi('学习时间与数学成绩的观察性关联如何表述？');
    await waitUiWaiting();

    const waitInfo = await evaluate(`(() => {
      const steps = Array.from(document.querySelectorAll('#stepList .step')).map((s) => ({ id: s.getAttribute('data-step-id'), cls: s.className, aria: s.getAttribute('aria-label'), current: s.getAttribute('aria-current') }));
      const logLines = Array.from(document.querySelectorAll('#streamLog .line')).map((l) => l.textContent);
      return { steps, latest: document.getElementById('latestEvent').textContent, logLines, seqCount: logLines.filter((l) => /^第 \\d+ 条 ·/.test(l)).length, conn: document.getElementById('streamStateChip').textContent, gate: document.getElementById('gateSummary').textContent, sources: document.querySelectorAll('#sourcesList .evidence-card').length, unresolvedCount: document.getElementById('unresolvedGaps').getAttribute('data-gap-count'), quotas: document.getElementById('quotaRuns').textContent, streamDegrade: document.getElementById('streamDegrade').textContent, decisionItems: Array.from(document.querySelectorAll('#decisionForm [data-decision-for]')).map((el) => el.getAttribute('data-finding-id')) };
    })()`);
    const doneSteps = waitInfo.steps.filter((s) => s.cls.includes('done') && s.id !== 'human_gate').length;
    const gateStep = waitInfo.steps.filter((s) => s.id === 'human_gate')[0];
    check('stream-seq-driven-stages-no-fake-percent',
      doneSteps >= 6 && gateStep && gateStep.cls.includes('waiting_human') && gateStep.current === 'step' &&
      /^第 \d+ 条 ·/.test(waitInfo.latest) && waitInfo.seqCount >= 8 &&
      !Array.from(waitInfo.logLines).some((l) => /即将完成|\d+%/.test(l)),
      { doneSteps, gateStep, latest: waitInfo.latest, seqCount: waitInfo.seqCount, conn: waitInfo.conn });
    check('quota-updated-after-run', waitInfo.quotas === '剩余 2/3 次', waitInfo.quotas);
    check('waiting-has-open-blockers', waitInfo.decisionItems.length >= 2 && /项阻断待处理/.test(waitInfo.gate), waitInfo.gate);
    const t95Wait = await evaluate(`(() => {
      const rawRe = /\\b(FRAME|SCOUT|DESIGN|ANALYZE|DRAFT|REVIEW|HUMAN_GATE|FINALIZE|step_started|step_finished|step_failed|gate_waiting|gate_decided|finding_created|run_finished|run_started|tool_called|artifact_created|untrusted|needs_evidence|cache_hit|overreach|human:anonymous)\\b/;
      const appText = (document.getElementById('app') ? document.getElementById('app').innerText : '');
      const stepTexts = Array.from(document.querySelectorAll('#stepList .step')).map((s) => ({ id: s.getAttribute('data-step-id'), text: s.textContent.replace(/\\s+/g, ' ').trim(), aria: s.getAttribute('aria-label') || '' }));
      return {
        cloudStatus: document.getElementById('cloudStatus').textContent,
        streamChip: document.getElementById('streamStateChip').textContent,
        phaseChip: document.getElementById('phaseChip').textContent,
        stageNow: document.getElementById('stageNow').textContent,
        stageNowTitle: document.getElementById('stageNow').getAttribute('title'),
        gateSummary: document.getElementById('gateSummary').textContent,
        composerHint: document.getElementById('composerHint').textContent,
        latest: document.getElementById('latestEvent').textContent,
        rawHit: (appText.match(rawRe) || []).slice(0, 6),
        stepRawHit: stepTexts.filter((s) => rawRe.test(s.text) || rawRe.test(s.aria)).map((s) => s.id),
        titleAttr: { title: document.getElementById('cloudTitle').getAttribute('title'), meta: document.getElementById('runMeta').getAttribute('title'), latest: document.getElementById('latestEvent').getAttribute('title') },
        ariaBusy: { progress: document.getElementById('progressWrap').getAttribute('aria-busy'), stream: document.getElementById('streamLog').getAttribute('aria-busy') },
        emptyHints: ['sourcesEmptyHint', 'traceEmptyHint', 'artifactsEmptyHint'].map((id) => { const el = document.getElementById(id); return { id, present: Boolean(el), role: el ? el.getAttribute('role') : null, live: el ? el.getAttribute('aria-live') : null }; })
      };
    })()`);
    check('cloud-t95-state-copy-consistency-and-enum-free',
      t95Wait.cloudStatus === '等待人工 · 3 项待处理' && t95Wait.streamChip === '等待人工' && t95Wait.phaseChip === '阶段：审稿（6/7）· 人工闸门' &&
      t95Wait.stageNow === '阶段 6/7 · 审稿 · 等待人工' && t95Wait.stageNowTitle === t95Wait.stageNow &&
      t95Wait.gateSummary === '3 项阻断待处理' &&
      t95Wait.composerHint === '请处理人工闸门中的 3 项阻断' && t95Wait.rawHit.length === 0 && t95Wait.stepRawHit.length === 0 &&
      t95Wait.titleAttr.title && t95Wait.titleAttr.meta && t95Wait.titleAttr.latest &&
      t95Wait.ariaBusy.progress === 'false' && t95Wait.ariaBusy.stream === 'false' &&
      t95Wait.emptyHints.filter((x) => x.present).length >= 2 && t95Wait.emptyHints.filter((x) => x.present).every((x) => x.role === 'status' && x.live === 'polite'), t95Wait);
    await captureShot('cloud-t95-waiting-human.png');
    const wbLive = await evaluate(`(() => ({ badge: document.getElementById('wbBadge').textContent, badgeHidden: document.getElementById('wbBadge').hidden, evidenceCount: document.getElementById('wbEvidenceCount').textContent, traceCount: document.getElementById('wbTraceCount').textContent, artifactsCount: document.getElementById('wbArtifactsCount').textContent, sub: document.getElementById('wbSub').textContent, sourcesSummary: document.getElementById('sourcesSummary').textContent }))()`);
    check('cloud-workbench-live-counts', Number(wbLive.badge) >= 2 && wbLive.badgeHidden === false && Number(wbLive.evidenceCount) >= 3 && Number(wbLive.traceCount) >= 8 && wbLive.artifactsCount === '0' && wbLive.sub.includes('审稿阻断待处理') && wbLive.sourcesSummary.includes('3'), wbLive);

    // ================= T-99.3 W2-01 云端四页签 / 主张子视图与核验筛选 / 审稿闸门页签 =================
    const w201 = await evaluate(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const app = document.getElementById('app');
      if (!app.classList.contains('wb-open')) { document.getElementById('btnWbToggle').click(); await sleep(120); }
      const tabs = Array.from(document.querySelectorAll('#wbTabs [data-wb-tab]')).map((t) => ({ k: t.getAttribute('data-wb-tab'), label: (t.childNodes[0] && t.childNodes[0].textContent || '').trim(), sel: t.getAttribute('aria-selected'), ti: t.getAttribute('tabindex'), cnt: t.querySelector('.cnt') ? t.querySelector('.cnt').textContent : '' }));
      document.querySelector('[data-wb-tab="evidence"]').click(); await sleep(80);
      const subTabs = Array.from(document.querySelectorAll('#evSubTabs [data-evidence-sub]')).map((t) => ({ k: t.getAttribute('data-evidence-sub'), text: t.textContent.replace(/\\s+/g, ' ').trim(), sel: t.getAttribute('aria-selected') }));
      document.getElementById('evtab-claims').click(); await sleep(140);
      const claimsView = {
        hidden: document.getElementById('evClaimsView').hidden, listHidden: document.getElementById('sourcesList').hidden,
        rows: document.querySelectorAll('#wbClaimList .claim-item').length,
        filterOpts: Array.from(document.querySelectorAll('#claimVerifyFilter option')).map((o) => o.textContent),
        count: document.getElementById('claimFilterCount').textContent,
        unifiedBadges: Array.from(document.querySelectorAll('#wbClaimList .badge')).map((b) => b.textContent).filter((x) => ['已确认', '证据较弱', '需补证据', '不支持', '矛盾', '未核验'].includes(x)).length,
        rawEnum: /supported|weak|needs_evidence|unsupported|contradicted|not_checked/.test(document.getElementById('wbPanel').innerText)
      };
      const sel = document.getElementById('claimVerifyFilter');
      const optTexts = Array.from(sel.options).map((o) => ({ v: o.value, t: o.textContent }));
      const pick = optTexts.find((o) => o.v !== 'all' && /（[1-9]\\d*）/.test(o.t));
      let filtered = null;
      if (pick) {
        sel.value = pick.v; sel.dispatchEvent(new Event('change', { bubbles: true })); await sleep(80);
        const visibleRows = Array.from(document.querySelectorAll('#wbClaimList .claim-item')).filter((r) => !r.hidden);
        filtered = { pick: pick.v, option: pick.t, count: document.getElementById('claimFilterCount').textContent, visible: visibleRows.length, allMatch: visibleRows.every((r) => r.getAttribute('data-verification') === pick.v), resetHidden: document.getElementById('claimFilterReset').hidden };
      }
      const zero = optTexts.find((o) => o.v !== 'all' && /（0）/.test(o.t));
      let empty = null;
      if (zero) {
        sel.value = zero.v; sel.dispatchEvent(new Event('change', { bubbles: true })); await sleep(80);
        const es = document.getElementById('claimEmptyState');
        empty = { v: zero.v, hidden: es.hidden, text: es.textContent.replace(/\\s+/g, ' ').trim(), visibleRows: Array.from(document.querySelectorAll('#wbClaimList .claim-item')).filter((r) => !r.hidden).length, count: document.getElementById('claimFilterCount').textContent };
      }
      const resetBtn = document.getElementById('claimFilterReset');
      if (zero && resetBtn) { resetBtn.click(); await sleep(60); }
      const allCount = Array.from(document.querySelectorAll('#wbClaimList .claim-item')).filter((r) => !r.hidden).length;
      document.getElementById('evtab-evidences').click(); await sleep(80);
      const evView = { claimsHidden: document.getElementById('evClaimsView').hidden, listHidden: document.getElementById('sourcesList').hidden, toolsHidden: document.getElementById('evTools').hidden, subEv: document.getElementById('evtab-evidences').getAttribute('aria-selected') };
      document.getElementById('wbTabGate').click(); await sleep(80);
      const gateRows = Array.from(document.querySelectorAll('#wbGateList [data-wb-finding]')).map((r) => ({ id: r.getAttribute('data-wb-finding'), hasGo: Boolean(r.querySelector('[data-wb-goto-decision]')), text: r.textContent.replace(/\\s+/g, ' ').trim().slice(0, 80) }));
      const go = document.querySelector('#wbGateList [data-wb-goto-decision]');
      let goto = null;
      if (go) {
        const fid = go.getAttribute('data-wb-goto-decision');
        go.click(); await sleep(180);
        const a = document.activeElement;
        const item = Array.from(document.querySelectorAll('#decisionForm [data-decision-for]')).find((el) => el.getAttribute('data-decision-for') === fid);
        goto = { fid, activeAction: a && a.getAttribute && a.getAttribute('data-gate-action'), inGate: Boolean(a && a.closest && a.closest('#gateSection')), inDecision: Boolean(a && item && item.contains(a)), highlighted: Boolean(item && item.classList.contains('is-crosslink-target')) };
      }
      document.getElementById('wbTabEvidence').click(); await sleep(50);
      document.getElementById('evtab-evidences').click(); await sleep(50);
      document.getElementById('btnWbClose').click(); await sleep(100);
      return { tabs, subTabs, claimsView, optTexts, filtered, empty, resetHidden: resetBtn ? resetBtn.hidden : null, allCount, evView, gateRows, goto, storage: [localStorage.length, sessionStorage.length], overflow: document.documentElement.scrollWidth - innerWidth };
    })()`);
    check('cloud-w201-four-tabs-claims-filter-gate', Boolean(
      w201.tabs.map((t) => t.k).join(',') === 'artifacts,evidence,gate,trace' &&
      w201.tabs.map((t) => t.label).join(',') === '产物,证据与主张,审稿闸门,运行轨迹' &&
      w201.tabs[1].sel === 'true' && w201.tabs.map((t) => t.cnt).every((c) => c !== '') &&
      w201.subTabs.map((t) => t.k).join(',') === 'claims,evidences' &&
      w201.claimsView.hidden === false && w201.claimsView.listHidden === true && w201.claimsView.rows > 0 &&
      ['全部（', '已确认（', '证据较弱（', '需补证据（', '不支持（', '矛盾（', '未核验（'].every((p) => w201.claimsView.filterOpts.some((o) => o.startsWith(p))) &&
      /^显示 \d+ \/ \d+ 条主张$/.test(w201.claimsView.count) && w201.claimsView.unifiedBadges > 0 && w201.claimsView.rawEnum === false &&
      w201.filtered && new RegExp('显示 ' + w201.filtered.visible + ' / \\d+ 条主张').test(w201.filtered.count) && w201.filtered.allMatch && w201.filtered.resetHidden === false &&
      (w201.optTexts.some((o) => o.v === 'not_checked' && /（0）/.test(o.t)) ? Boolean(w201.empty && w201.empty.hidden === false && w201.empty.text.includes('没有匹配的主张') && w201.empty.visibleRows === w201.empty.visibleRows && w201.empty.count.includes('显示 0 / ')) : true) &&
      w201.allCount === w201.claimsView.rows && w201.evView.claimsHidden === true && w201.evView.listHidden === false && w201.evView.toolsHidden === false && w201.evView.subEv === 'true' &&
      w201.gateRows.length > 0 && w201.gateRows.every((r) => r.hasGo) &&
      w201.goto && ['accept', 'edit', 'override'].includes(w201.goto.activeAction) && w201.goto.inGate && w201.goto.inDecision &&
      w201.storage[0] === 0 && w201.storage[1] === 0 && w201.overflow <= 0
    ), w201);

    // T-90 P1 前置修复 C-02：320×640 等待人工闸门时主区必须有可用高度（压缩顶栏/折叠流程轨/压缩 Composer），无横向溢出、触控 ≥40px
    await setViewport(320, 640);
    await sleep(180);
    const c02 = await evaluate(`(() => {
      const rect = (el) => { const r = el.getBoundingClientRect(); return { top: +r.top.toFixed(2), bottom: +r.bottom.toFixed(2), height: +r.height.toFixed(2), width: +r.width.toFixed(2), left: +r.left.toFixed(2), right: +r.right.toFixed(2) }; };
      const main = document.getElementById('main');
      const topbar = document.querySelector('.topbar');
      const progress = document.getElementById('progressWrap');
      const composer = document.getElementById('composerCard');
      const gate = document.getElementById('gateSection');
      const title = document.getElementById('gateTitle');
      main.scrollTop = 0;
      const mainBox = rect(main);
      gate.scrollIntoView({ block: 'start' });
      const mainBox2 = rect(main);
      const gateBox = rect(gate);
      const titleBox = rect(title);
      const overlap = Math.max(0, Math.min(gateBox.bottom, mainBox2.bottom) - Math.max(gateBox.top, mainBox2.top));
      const titleVisible = titleBox.top >= mainBox2.top - 1 && titleBox.bottom <= mainBox2.bottom + 1;
      const action = gate.querySelector('[data-gate-action="accept"]');
      action.scrollIntoView({ block: 'center' });
      const actionBox = rect(action);
      const actionVisible = actionBox.top >= mainBox2.top - 1 && actionBox.bottom <= mainBox2.bottom + 1;
      const targets = ['btnMobileAgents','btnCloudCmd','btnWbToggle','btnCloudRun'].map((id) => {
        const el = document.getElementById(id);
        if (!el) return { id, present: false };
        const r = el.getBoundingClientRect();
        return { id, present: true, w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
      });
      const gateBtn = { w: +actionBox.width.toFixed(1), h: +actionBox.height.toFixed(1) };
      const steps = document.querySelectorAll('#stepList .step');
      const stepBox = steps[0] ? rect(steps[0]) : null;
      const docOverflow = document.documentElement.scrollWidth - window.innerWidth;
      return {
        viewport: { w: window.innerWidth, h: window.innerHeight },
        mainH: +main.clientHeight.toFixed(1), mainBox, gateBox, overlap: +overlap.toFixed(1), titleVisible, actionVisible, gateBtn,
        topbarH: +rect(topbar).height.toFixed(1), progressH: +rect(progress).height.toFixed(1), composerH: +rect(composer).height.toFixed(1),
        steps: steps.length, stepH: stepBox ? stepBox.height : 0,
        targets, docOverflow, bodyOverflow: document.body.scrollWidth - window.innerWidth
      };
    })()`);
    check('c02-mobile-320x640-gate-usable-height',
      c02.viewport.w === 320 && c02.viewport.h === 640 && c02.mainH >= 280 && c02.overlap >= 240 && c02.titleVisible && c02.actionVisible &&
      c02.gateBtn.h >= 40 && c02.topbarH <= 64 && c02.progressH <= 96 && c02.composerH <= 185 &&
      c02.steps === 8 && c02.stepH > 0 && c02.targets.every((x) => x.w > 0 && x.h >= 40) &&
      c02.docOverflow <= 0 && c02.bodyOverflow <= 0, c02);
    await evaluate("document.getElementById('main').scrollTop = 0; true");
    await setViewport(1440, 900);
    await sleep(120);

    // T-89：工作区/等待人工闸门态命令面板（可用命令随状态变化；↑↓ 环绕；执行聚焦输入 / 工作台页签 / 人工闸门；Esc 焦点返回）
    await evaluate("document.getElementById('btnCloudCmd').focus(); document.getElementById('btnCloudCmd').click(); true");
    await waitFor("!document.getElementById('cloudPalette').hidden && document.activeElement && document.activeElement.id === 'cloudHpInput'", 'cloud palette open (gate)', 3000);
    const palGate = await evaluate(`(() => {
      const labels = Array.from(document.querySelectorAll('#cloudHpList .hp-item-label')).map((e) => e.textContent);
      const input = document.getElementById('cloudHpInput');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
      const wrapOpt = document.querySelector('#cloudHpList .hp-item[aria-selected="true"]');
      return { labels, count: labels.length, wrapLabel: wrapOpt ? wrapOpt.querySelector('.hp-item-label').textContent : '', activeDesc: input.getAttribute('aria-activedescendant'), storage: [localStorage.length, sessionStorage.length] };
    })()`);
    check('cloud-palette-gate-commands-and-wrap',
      ['处理人工闸门','聚焦研究问题输入框','暂停 / 继续展示','新建研究','隐私与数据流向','打开工作台 · 证据与主张','打开工作台 · 运行轨迹','打开工作台 · 产物','导出研究档案','查看回放记录','快捷键帮助'].every((x) => palGate.labels.includes(x)) &&
      palGate.count === 14 && palGate.wrapLabel === '快捷键帮助' && palGate.activeDesc === 'cloud-hp-opt-9' && palGate.storage[0] === 0 && palGate.storage[1] === 0, palGate);
    await setInput('#cloudHpInput', '聚焦');
    await sleep(70);
    await evaluate("document.getElementById('cloudHpInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); true");
    await waitFor("document.getElementById('cloudPalette').hidden && document.activeElement && document.activeElement.id === 'cloudQuestion'", 'palette focus question', 3000);
    check('cloud-palette-exec-focus-question', await evaluate("document.getElementById('cloudPalette').hidden && document.activeElement && document.activeElement.id === 'cloudQuestion' && !document.getElementById('app').hasAttribute('inert')"), await evaluate('document.activeElement && document.activeElement.id'));
    await click('#btnCloudCmd');
    await waitFor("!document.getElementById('cloudPalette').hidden && document.activeElement && document.activeElement.id === 'cloudHpInput'", 'cloud palette reopen (trace)', 3000);
    await setInput('#cloudHpInput', '轨迹');
    await sleep(60);
    await evaluate("document.getElementById('cloudHpInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); true");
    await waitFor("document.getElementById('app').classList.contains('wb-open') && !document.getElementById('wbPaneTrace').hidden", 'palette opens workbench trace', 3000);
    const palTrace = await evaluate(`(() => ({ paletteHidden: document.getElementById('cloudPalette').hidden, wbOpen: document.getElementById('app').classList.contains('wb-open'), trace: !document.getElementById('wbPaneTrace').hidden, evidence: !document.getElementById('wbPaneEvidence').hidden, sel: document.getElementById('wbTabTrace').getAttribute('aria-selected'), focus: document.activeElement && document.activeElement.id }))()`);
    check('cloud-palette-exec-workbench-tab', palTrace.paletteHidden && palTrace.wbOpen && palTrace.trace && !palTrace.evidence && palTrace.sel === 'true' && palTrace.focus === 'wbTabTrace', palTrace);
    await click('#btnWbClose');
    await sleep(120);
    await click('#btnCloudCmd');
    await waitFor("!document.getElementById('cloudPalette').hidden && document.activeElement && document.activeElement.id === 'cloudHpInput'", 'cloud palette reopen (gate jump)', 3000);
    await setInput('#cloudHpInput', '闸门');
    await sleep(60);
    await evaluate("document.getElementById('cloudHpInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); true");
    await sleep(220);
    const palGateJump = await evaluate(`(() => { const gate = document.getElementById('gateSection'); const active = document.activeElement; const r = gate.getBoundingClientRect(); return { paletteHidden: document.getElementById('cloudPalette').hidden, inGate: Boolean(active && gate.contains(active)), activeId: active && active.id, activeText: active ? (active.textContent || '').trim().slice(0, 20) : '', gateVisible: r.bottom > 0 && r.top < window.innerHeight, inert: document.getElementById('app').hasAttribute('inert') }; })()`);
    check('cloud-palette-exec-gate-jump', palGateJump.paletteHidden && palGateJump.inGate && palGateJump.gateVisible && !palGateJump.inert, palGateJump);
    await evaluate("document.getElementById('main').scrollTop = 0; true");
    await evaluate("document.getElementById('btnCloudCmd').focus(); document.getElementById('btnCloudCmd').click(); true");
    await waitFor("!document.getElementById('cloudPalette').hidden && document.activeElement && document.activeElement.id === 'cloudHpInput'", 'cloud palette reopen (esc)', 3000);
    await evaluate("document.getElementById('cloudHpInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); true");
    await sleep(60);
    const palEsc = await evaluate(`(() => ({ hidden: document.getElementById('cloudPalette').hidden, expanded: document.getElementById('btnCloudCmd').getAttribute('aria-expanded'), inert: document.getElementById('app').hasAttribute('inert'), ariaHidden: document.getElementById('app').getAttribute('aria-hidden'), focus: document.activeElement && document.activeElement.id, storage: [localStorage.length, sessionStorage.length] }))()`);
    check('cloud-palette-esc-focus-return', palEsc.hidden && palEsc.expanded === 'false' && !palEsc.inert && palEsc.ariaHidden === null && palEsc.focus === 'btnCloudCmd' && palEsc.storage[0] === 0 && palEsc.storage[1] === 0, palEsc);

    // 来源字段 / 模型徽标 / 缺口三处同源
    const src = await evaluate(`(() => {
      const cards = Array.from(document.querySelectorAll('#sourcesList .evidence-card'));
      const first = cards[0];
      const links = Array.from(document.querySelectorAll('#sourcesList a')).map((a) => ({ href: a.getAttribute('href'), rel: a.getAttribute('rel'), target: a.getAttribute('target'), aria: a.getAttribute('aria-label'), text: a.textContent }));
      return {
        count: cards.length,
        firstText: first ? first.textContent : '',
        firstBadges: first ? Array.from(first.querySelectorAll('.badge')).map((b) => b.textContent) : [],
        firstDl: first ? Array.from(first.querySelectorAll('.ev-dl dt')).map((dt) => dt.textContent) : [],
        hasMissingDoi: document.getElementById('sourcesList').textContent.includes('未提供 DOI'),
        hasMissingLimitation: document.getElementById('sourcesList').textContent.includes('未说明局限'),
        links,
        cardsText: cards.map((c) => c.textContent).join(' ')
      };
    })()`);
    const allLinksSafe = src.links.length >= 3 && src.links.every((l) => /^https?:\/\//.test(l.href) && (l.rel || '').includes('noopener') && (l.rel || '').includes('noreferrer') && l.target === '_blank' && (l.aria || '').includes('外部链接'));
    const evParts = {
      count: src.count === 3,
      author: src.firstText.includes('Ada Lovelace'),
      year: src.firstText.includes('2024'),
      venue: src.firstText.includes('Journal of Learning Analytics'),
      doi: src.firstText.includes('10.1234/ui.1001'),
      url: src.firstText.includes('https://example.org/ui/1001'),
      badges: src.firstBadges.includes('真实公开来源') && (src.firstBadges.includes('高相关') || src.firstBadges.includes('中相关')),
      dl: src.firstDl.includes('作者') && src.firstDl.includes('年份') && src.firstDl.includes('发表来源') && src.firstDl.includes('DOI') && src.firstDl.includes('URL') && src.firstDl.includes('类别') && src.firstDl.includes('相关度') && src.firstDl.includes('局限'),
      missing: src.hasMissingDoi && src.hasMissingLimitation,
      links: allLinksSafe
    };
    check('evidence-card-all-fields-missing-labels-links',
      Object.values(evParts).every(Boolean),
      { parts: evParts, count: src.count, firstBadges: src.firstBadges, firstDl: src.firstDl, hasMissingDoi: src.hasMissingDoi, hasMissingLimitation: src.hasMissingLimitation, firstText: src.firstText.slice(0, 500), allLinksSafe, links: src.links });
    check('evidence-card-no-abstract-label', src.firstText.includes('摘要：') && src.firstText.includes('This study examines'), src.firstText.slice(0, 260));

    const gaps = await gapsState();
    const gapIds = (arr) => arr.map((g) => g.id + '|' + g.type + '|' + g.text).join('\n');
    check('unresolved-gaps-three-places-same-source',
      gaps.stream.length > 0 && gaps.stream.length === gaps.gate.length && gaps.stream.length === gaps.exportBox.length &&
      gapIds(gaps.stream) === gapIds(gaps.gate) && gapIds(gaps.stream) === gapIds(gaps.exportBox) &&
      gaps.stream.some((g) => g.type === '仅模型建议'),
      { counts: [gaps.stream.length, gaps.gate.length, gaps.exportBox.length], types: gaps.stream.map((g) => g.type) });

    const model = await evaluate(`(() => ({
      llmText: document.getElementById('llmAdvisory').textContent,
      noteRoles: document.querySelectorAll('#llmAdvisory [role="note"]').length,
      reviewNote: (document.querySelector('#reviewList [role="note"]') || {}).textContent || '',
      reviewBadges: Array.from(document.querySelectorAll('#reviewList .badge.model')).map((b) => b.textContent),
      llmBadges: Array.from(document.querySelectorAll('#llmAdvisory .badge.model')).map((b) => b.textContent),
      fakeInClaims: document.getElementById('claimsList').textContent.includes('10.9999/ui.fake'),
      fakeInSources: document.getElementById('sourcesList').textContent.includes('10.9999/ui.fake'),
      modelInFindings: document.querySelectorAll('#reviewList .finding-item').length,
      blockers: document.getElementById('gateSummary').textContent
    }))()`);
    check('model-label-note-not-evidence-not-claims',
      model.llmText.includes('模型建议，非证据') && model.noteRoles >= 2 && model.llmBadges.every((b) => b === '模型建议，非证据') &&
      model.reviewNote.includes('模型建议，非证据') && model.reviewNote.includes('模型建议 · 待人工判断') && model.reviewBadges.includes('模型建议，非证据') &&
      !model.fakeInClaims && !model.fakeInSources && /项阻断待处理/.test(model.blockers),
      { noteRoles: model.noteRoles, reviewBadges: model.reviewBadges, blockers: model.blockers });

    // 响应式/闸门阈值
    async function measureAt(w, h) {
      await setViewport(w, h);
      await sleep(160);
      return { w, h, ...(await gateMetrics()) };
    }
    const m1440 = await measureAt(1440, 900);
    const cols1440 = m1440.cols;
    check('gate-1440-three-columns-first-action',
      m1440.gridCols.split(' ').length === 3 && cols1440.every((c) => c.width >= 260) &&
      cols1440.find((c) => c.id === 'gateClaims').left < cols1440.find((c) => c.id === 'gateReview').left &&
      cols1440.find((c) => c.id === 'gateReview').left < cols1440.find((c) => c.id === 'gateDecision').left &&
      m1440.firstAction <= 280 && m1440.overflow <= 0 &&
      m1440.btns.slice(0, 3).map((b) => b.text).join(',') === '接受修改,手动改写,写理由覆盖',
      m1440);
    for (const w of [1024, 1199]) {
      const m = await measureAt(w, 768);
      const dec = m.cols.find((c) => c.id === 'gateDecision');
      const claim = m.cols.find((c) => c.id === 'gateClaims');
      const review = m.cols.find((c) => c.id === 'gateReview');
      check(`gate-${w}-two-cols-decision-full-row`, m.gridCols.split(' ').length === 2 && dec.top < claim.top && dec.top < review.top && dec.width > claim.width + 100 && claim.width >= 260 && review.width >= 260 && Math.abs(claim.top - review.top) <= 1 && m.firstAction <= 308 && m.overflow <= 0 && m.domOrder.join(',') === 'gateClaims,gateReview,gateDecision' && m.folds.every((f) => f.open === true), m);
    }
    for (const [w, h, max] of [[768, 1024, 1400], [320, 720, 1200], [320, 640, 1200]]) {
      const m = await measureAt(w, h);
      const claim = m.cols.find((c) => c.id === 'gateClaims');
      const review = m.cols.find((c) => c.id === 'gateReview');
      const dec = m.cols.find((c) => c.id === 'gateDecision');
      const minBtn = w <= 420 ? 40 : 32;
      check(`gate-${w}x${h}-single-col-first-action`, m.gridCols.split(' ').length === 1 && claim.top < review.top && review.top < dec.top && m.firstAction <= max && m.overflow <= 0 && m.btns.slice(0, 3).every((b) => b.h >= minBtn) && m.folds.every((f) => f.open === false), m);
    }
    // T-90 P1 前置修复 C-01：1024–1199 工作台为覆盖式抽屉（不挤压主区/顶栏/闸门），1440 保持三栏；焦点/键盘回归
    async function workbenchLayoutAt(w, h) {
      await setViewport(w, h);
      await sleep(160);
      await evaluate("(() => { const wb = document.getElementById('workbench'); if (wb.classList.contains('open') || document.getElementById('app').classList.contains('wb-open')) document.getElementById('btnWbToggle').click(); return true; })()");
      await sleep(140);
      const closed = await evaluate(`(() => { const c = document.getElementById('center').getBoundingClientRect(); const t = document.querySelector('.topbar'); return { centerW: +c.width.toFixed(2), topbarOverflow: t.scrollWidth - t.clientWidth, docOverflow: document.documentElement.scrollWidth - window.innerWidth }; })()`);
      await click('#btnWbToggle');
      await sleep(280);
      const opened = await evaluate(`(() => {
        const rect = (el) => { const r = el.getBoundingClientRect(); return { left: +r.left.toFixed(2), right: +r.right.toFixed(2), width: +r.width.toFixed(2), height: +r.height.toFixed(2) }; };
        const app = document.getElementById('app'); const wb = document.getElementById('workbench'); const center = document.getElementById('center'); const sb = document.getElementById('sidebar');
        const tb = document.querySelector('.topbar'); const title = document.getElementById('cloudTitle'); const scrim = document.getElementById('scrim');
        const grid = document.getElementById('gateGrid'); const gs = getComputedStyle(grid);
        const col = (id) => rect(document.getElementById(id));
        const active = document.activeElement;
        return {
          wbOpen: wb.classList.contains('open'), appWbOpen: app.classList.contains('wb-open'), wbPos: getComputedStyle(wb).position,
          wb: rect(wb), center: rect(center), sidebar: rect(sb), wbScrollW: wb.scrollWidth, wbClientW: wb.clientWidth,
          topbarOverflow: tb.scrollWidth - tb.clientWidth, titleW: +title.getBoundingClientRect().width.toFixed(2),
          gateCols: gs.gridTemplateColumns.split(' ').filter(Boolean).length, claim: col('gateClaims'), review: col('gateReview'), decision: col('gateDecision'),
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          focus: active && active.id, inWb: Boolean(active && wb.contains(active)), expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'),
          centerInert: center.hasAttribute('inert'), centerHidden: center.getAttribute('aria-hidden'), sidebarInert: sb.hasAttribute('inert'), sidebarHidden: sb.getAttribute('aria-hidden'),
          scrim: scrim.classList.contains('show')
        };
      })()`);
      const tab1 = await evaluate("document.activeElement && document.activeElement.id");
      await pressKey('Tab');
      const tab2 = await evaluate(`(() => { const a = document.activeElement; return { id: a && a.id, inWb: Boolean(a && document.getElementById('workbench').contains(a)) }; })()`);
      return { w, h, closed, opened, tab1, tab2 };
    }
    for (const [w, h] of [[1024, 768], [1199, 768]]) {
      const L = await workbenchLayoutAt(w, h);
      const o = L.opened;
      const overlay = o.wbOpen && !o.appWbOpen && o.wbPos === 'fixed' && o.wb.width >= 300 && o.wb.width <= 400 && o.wb.right <= w + 1 && o.wb.left >= w - 420 &&
        Math.abs(o.center.width - L.closed.centerW) <= 1 && o.center.right <= w + 1 && o.wbScrollW - o.wbClientW <= 1 &&
        o.topbarOverflow <= 0 && o.titleW >= 60 && o.gateCols === 2 && o.claim.width >= 260 && o.review.width >= 260 &&
        o.docOverflow <= 0 && o.focus === 'btnWbClose' && o.inWb && o.expanded === 'true' &&
        o.centerInert && o.centerHidden === 'true' && o.sidebarInert && o.sidebarHidden === 'true' && o.scrim &&
        L.tab1 === 'btnWbClose' && L.tab2.inWb;
      check(`c01-${w}x${h}-workbench-overlay-no-squeeze`, overlay && L.closed.topbarOverflow <= 0 && L.closed.docOverflow <= 0, L);
      await pressKey('Escape');
      await sleep(120);
      const closedAgain = await evaluate(`(() => { const wb = document.getElementById('workbench'); const center = document.getElementById('center'); const sb = document.getElementById('sidebar'); const scrim = document.getElementById('scrim'); const c = center.getBoundingClientRect(); const t = document.querySelector('.topbar'); const grid = document.getElementById('gateGrid'); const gs = getComputedStyle(grid); return { wbOpen: wb.classList.contains('open'), appWbOpen: document.getElementById('app').classList.contains('wb-open'), focus: document.activeElement && document.activeElement.id, expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'), centerW: +c.width.toFixed(2), centerInert: center.hasAttribute('inert'), centerHidden: center.getAttribute('aria-hidden'), sidebarInert: sb.hasAttribute('inert'), sidebarHidden: sb.getAttribute('aria-hidden'), scrim: scrim.classList.contains('show'), topbarOverflow: t.scrollWidth - t.clientWidth, gateCols: gs.gridTemplateColumns.split(' ').filter(Boolean).length, docOverflow: document.documentElement.scrollWidth - window.innerWidth }; })()`);
      check(`c01-${w}x${h}-workbench-overlay-esc-return`, !closedAgain.wbOpen && !closedAgain.appWbOpen && closedAgain.focus === 'btnWbToggle' && closedAgain.expanded === 'false' && Math.abs(closedAgain.centerW - L.closed.centerW) <= 1 && !closedAgain.centerInert && closedAgain.centerHidden === null && !closedAgain.sidebarInert && closedAgain.sidebarHidden === null && !closedAgain.scrim && closedAgain.topbarOverflow <= 0 && closedAgain.gateCols === 2 && closedAgain.docOverflow <= 0, closedAgain);
    }
    const L1440 = await workbenchLayoutAt(1440, 900);
    const o1440 = L1440.opened;
    check('c01-1440x900-workbench-three-columns',
      o1440.appWbOpen && o1440.wbPos !== 'fixed' && Math.abs(o1440.sidebar.width - 244) <= 1 &&
      Math.abs(o1440.wb.width - 348) <= 1 && Math.abs(o1440.wb.right - 1440) <= 1 && Math.abs(o1440.center.width - 848) <= 2 &&
      o1440.topbarOverflow <= 0 && o1440.titleW >= 80 && o1440.gateCols === 2 && o1440.claim.width >= 260 && o1440.review.width >= 260 &&
      o1440.docOverflow <= 0 && o1440.expanded === 'true', L1440);
    await click('#btnWbClose');
    await sleep(140);
    await setViewport(1440, 900);
    await sleep(120);

    // T-90：证据↔主张交叉定位 / 复制引用 / 搜索筛选（1440 网关态）
    await evaluate("(() => { const d = document.querySelector('#gateSection details[data-gate-fold=\"claim\"]'); if (d) d.open = true; const btn = document.querySelector('#claim-clm-001 [data-jump-evidence]'); if (!btn) throw new Error('missing claim jump'); btn.focus(); btn.click(); return true; })()");
    await sleep(260);
    const xl1 = await evaluate(`(() => {
      const card = document.getElementById('evidence-ev-openalex-5fe0482279');
      const flag = card && card.querySelector('.crosslink-flag');
      const panel = document.getElementById('wbPanel');
      const back = document.getElementById('wbCrosslinkBack');
      const others = Array.from(document.querySelectorAll('#sourcesList .evidence-card')).filter((c) => c !== card && c.classList.contains('is-crosslink-target')).length;
      const pr = panel.getBoundingClientRect(); const cr = card ? card.getBoundingClientRect() : null;
      return {
        tabSel: document.getElementById('wbTabEvidence').getAttribute('aria-selected'), paneHidden: document.getElementById('wbPaneEvidence').hidden,
        isTarget: Boolean(card && card.classList.contains('is-crosslink-target')), flag: flag ? flag.textContent : null,
        topRel: cr ? +(cr.top - pr.top).toFixed(1) : null, focused: document.activeElement === card, others,
        backShown: !back.hidden && /来自主张 1/.test(back.textContent), backBtn: (back.querySelector('[data-crosslink-back]') || {}).textContent,
        ann: document.getElementById('announcer').textContent
      };
    })()`);
    check('cloud-crosslink-claim-evidence-jump',
      xl1.tabSel === 'true' && xl1.paneHidden === false && xl1.isTarget && xl1.flag === '已定位' && xl1.topRel >= 0 && xl1.topRel <= 60 &&
      xl1.focused && xl1.others === 0 && xl1.backShown && xl1.backBtn === '返回主张' &&
      /已定位证据卡/.test(xl1.ann) && /来自主张 1/.test(xl1.ann), xl1);
    await evaluate("(() => { document.querySelector('#wbCrosslinkBack [data-crosslink-back]').click(); return true; })()");
    await sleep(240);
    const xlBack = await evaluate(`(() => {
      const claim = document.getElementById('claim-clm-001');
      const flag = claim && claim.querySelector('.crosslink-flag');
      return {
        isTarget: Boolean(claim && claim.classList.contains('is-crosslink-target')), flag: flag ? flag.textContent : null,
        focused: document.activeElement === claim, evHl: Array.from(document.querySelectorAll('.is-crosslink-target')).filter((el) => /^evidence-/.test(el.id || '')).length,
        backHidden: document.getElementById('wbCrosslinkBack').hidden, ann: document.getElementById('announcer').textContent
      };
    })()`);
    check('cloud-crosslink-return-to-claim',
      xlBack.isTarget && xlBack.flag === '已定位' && xlBack.focused && xlBack.evHl === 0 && xlBack.backHidden && /已返回主张 1/.test(xlBack.ann), xlBack);

    // 证据卡「关联主张 clm-001」→ 主张高亮/聚焦
    await evaluate("(() => { const b = document.getElementById('btnWbToggle'); if (b && !document.getElementById('app').classList.contains('wb-open') && !document.getElementById('workbench').classList.contains('open')) b.click(); const t = document.querySelector('[data-wb-tab=\"evidence\"]'); if (t) t.click(); return true; })()");
    await sleep(180);
    await evaluate("(() => { const c = document.getElementById('evidence-ev-openalex-5fe0482279'); const b = c && c.querySelector('[data-jump-claim]'); if (!b) throw new Error('missing 关联主张'); b.focus(); b.click(); return true; })()");
    await sleep(240);
    const xlEvClaim = await evaluate(`(() => { const claim = document.getElementById('claim-clm-001'); const flag = claim && claim.querySelector('.crosslink-flag'); return { isTarget: Boolean(claim && claim.classList.contains('is-crosslink-target')), flag: flag ? flag.textContent : null, focused: document.activeElement === claim, backHidden: document.getElementById('wbCrosslinkBack').hidden, ann: document.getElementById('announcer').textContent }; })()`);
    check('cloud-crosslink-evidence-back-claim',
      xlEvClaim.isTarget && xlEvClaim.flag === '已定位' && xlEvClaim.focused && xlEvClaim.backHidden && /已定位主张 1/.test(xlEvClaim.ann), xlEvClaim);

    // T-99.4 W2-03：多步返回栈（claim→evidence→finding→decision）、连续返回、闸门链路与真实禁用原因、无 storage
    await evaluate("(() => { const w = document.getElementById('workbench'); const b = document.getElementById('btnWbClose'); if ((w.classList.contains('open') || document.getElementById('app').classList.contains('wb-open')) && b) b.click(); return true; })()");
    await sleep(180);
    await evaluate("(() => { document.getElementById('btnWbToggle').click(); const et = document.querySelector('[data-wb-tab=\"evidence\"]'); if (et) et.click(); const ct = document.getElementById('evtab-claims'); if (ct) ct.click(); return true; })()");
    await sleep(220);
    const w203State = async () => evaluate(`(() => { const a = document.activeElement; const back = document.getElementById('wbCrosslinkBack'); const bt = back.querySelector('[data-crosslink-back]'); return { tab: document.querySelector('[data-wb-tab][aria-selected="true"]') ? document.querySelector('[data-wb-tab][aria-selected="true"]').getAttribute('data-wb-tab') : null, activeId: a && a.id, activeEvidence: Boolean(a && a.classList && a.classList.contains('evidence-card')), activeFinding: Boolean(a && a.classList && a.classList.contains('finding-item')), inDecision: Boolean(a && a.closest && a.closest('#decisionForm .decision-item')), backHidden: back.hidden, backText: back.querySelector('#wbCrosslinkBackText') ? back.querySelector('#wbCrosslinkBackText').textContent : '', backBtn: bt ? bt.textContent : '', hlEvidence: document.querySelectorAll('#sourcesList .evidence-card.is-crosslink-target').length, hlFinding: document.querySelectorAll('#wbGateList .finding-item.is-crosslink-target').length, hlDecision: document.querySelectorAll('#decisionForm .decision-item.is-crosslink-target').length, storage: [localStorage.length, sessionStorage.length] }; })()`);
    await evaluate("(() => { const b = document.querySelector('#wbClaimList [data-jump-evidence]'); if (!b) throw new Error('missing claim evidence'); b.click(); return true; })()");
    await sleep(200);
    await evaluate("(() => { const ct = document.getElementById('evtab-claims'); if (ct) ct.click(); return true; })()");
    await sleep(120);
    await evaluate("(() => { const b = document.querySelector('#wbClaimList [data-wb-jump-finding]'); if (!b) throw new Error('missing claim finding'); b.click(); return true; })()");
    await sleep(200);
    await evaluate("(() => { const b = document.querySelector('#wbGateList [data-wb-goto-decision]'); if (!b) throw new Error('missing finding decision'); b.click(); return true; })()");
    await sleep(220);
    const w203a = await w203State();
    await evaluate("document.querySelector('#wbCrosslinkBack [data-crosslink-back]').click(); true"); await sleep(200);
    const w203b = await w203State();
    await evaluate("document.querySelector('#wbCrosslinkBack [data-crosslink-back]').click(); true"); await sleep(200);
    const w203c = await w203State();
    await evaluate("document.querySelector('#wbCrosslinkBack [data-crosslink-back]').click(); true"); await sleep(200);
    const w203d = await w203State();
    await evaluate("document.querySelector('[data-wb-tab=\"gate\"]').click(); true"); await sleep(160);
    const w203Gate = await evaluate(`(() => { const row = document.querySelector('#wbGateList .finding-item'); const eb = row ? row.querySelector('[data-chain-export]') : null; const rb = row ? row.querySelector('[data-chain-replay]') : null; const reason = row && eb ? (eb.parentNode.querySelector('.chain-reason') || {}).textContent || '' : ''; return { rows: document.querySelectorAll('#wbGateList .finding-item').length, hasExport: Boolean(eb), exportDisabled: eb ? eb.disabled : null, exportText: eb ? eb.textContent : '', reason, hasReplay: Boolean(rb), replayDisabled: rb ? rb.disabled : null, replayReason: rb && rb.nextElementSibling ? rb.nextElementSibling.textContent : '', tab: document.querySelector('[data-wb-tab][aria-selected="true"]').getAttribute('data-wb-tab') }; })()`);
    await evaluate("(() => { const b = document.querySelector('#wbGateList [data-chain-export]'); if (b && !b.disabled) b.click(); return true; })()");
    await sleep(100);
    const w203GateAfter = await evaluate("(() => ({ tab: document.querySelector('[data-wb-tab][aria-selected=\"true\"]').getAttribute('data-wb-tab'), modalHidden: document.getElementById('exportConfirmModal').hidden }))()");
    check('cloud-w203-chain-back-stack', Boolean(
      w203a.inDecision && w203a.backHidden === false && w203a.backBtn === '返回上一步（3）' && w203a.backText.includes('返回上一步（3）') && w203a.storage[0] === 0 && w203a.storage[1] === 0 &&
      w203b.activeFinding && w203b.backHidden === false && w203b.backBtn === '返回上一步（2）' && w203b.hlFinding >= 1 &&
      w203c.activeEvidence && w203c.backHidden === false && w203c.backBtn === '返回主张' && w203c.hlEvidence >= 1 &&
      w203d.activeId === 'claim-clm-001' && w203d.backHidden === true && w203d.hlEvidence === 0 && w203d.storage[0] === 0 && w203d.storage[1] === 0 &&
      w203Gate.rows >= 1 && w203Gate.hasExport && w203Gate.exportDisabled === true && w203Gate.exportText === '查看导出' && w203Gate.reason.includes('等待人工处理阻断项') &&
      w203Gate.hasReplay && w203Gate.replayDisabled === true && w203Gate.replayReason.includes('尚无回放记录') &&
      w203GateAfter.tab === 'gate' && w203GateAfter.modalHidden === true
    ), { w203a, w203b, w203c, w203d, w203Gate, w203GateAfter });
    await evaluate("document.querySelector('[data-wb-tab=\"evidence\"]').click(); true"); await sleep(120);

    // 复制引用：成功反馈 + 失败回退手动复制
    await evaluate(`(() => {
      window.__c90OrigClip = navigator.clipboard;
      window.__c90Clip = { calls: [], mode: 'ok' };
      const fake = { writeText: function (t) { window.__c90Clip.calls.push(String(t)); if (window.__c90Clip.mode === 'fail') return Promise.reject(new Error('denied')); return Promise.resolve(); } };
      try { Object.defineProperty(navigator, 'clipboard', { configurable: true, get: function () { return fake; } }); } catch (e) { try { navigator.clipboard.writeText = fake.writeText; } catch (e2) { /* ignore */ } }
      return true;
    })()`);
    await evaluate("(() => { const b = document.querySelector('[data-copy-citation=\"ev-openalex-5fe0482279\"]'); b.focus(); b.click(); return true; })()");
    await sleep(160);
    const cpOk = await evaluate(`(() => { const btn = document.querySelector('[data-copy-citation="ev-openalex-5fe0482279"]'); const hint = document.getElementById('ev-copy-hint-ev-openalex-5fe0482279'); return { text: window.__c90Clip.calls[window.__c90Clip.calls.length - 1] || '', btnText: btn.textContent, state: btn.getAttribute('data-copy-state'), hint: hint ? hint.textContent : '', ann: document.getElementById('announcer').textContent, focused: document.activeElement === btn }; })()`);
    await evaluate("(() => { window.__c90Clip.mode = 'fail'; document.querySelector('[data-copy-citation=\"ev-crossref-f4fa506ffc\"]').focus(); document.querySelector('[data-copy-citation=\"ev-crossref-f4fa506ffc\"]').click(); return true; })()");
    await sleep(180);
    const cpFail = await evaluate(`(() => { const card = document.getElementById('evidence-ev-crossref-f4fa506ffc'); const btn = card && card.querySelector('[data-copy-citation]'); const fb = card && card.querySelector('.ev-copy-fallback'); const ta = fb && fb.querySelector('textarea'); const lb = fb && fb.querySelector('label'); return { btnText: btn ? btn.textContent : '', state: btn ? btn.getAttribute('data-copy-state') : null, fbExists: !!fb, taReadonly: ta ? ta.hasAttribute('readonly') : false, taValue: ta ? ta.value : '', label: lb ? lb.textContent : '', ann: document.getElementById('announcer').textContent }; })()`);
    await evaluate("(() => { if (window.__c90Clip) window.__c90Clip.mode = 'ok'; try { if (window.__c90OrigClip) Object.defineProperty(navigator, 'clipboard', { configurable: true, value: window.__c90OrigClip }); } catch (e) { /* ignore */ } return true; })()");
    check('cloud-crosslink-copy-citation-success-failure',
      cpOk.text === 'Ada Lovelace (2024). Study time and mathematics achievement: an observational analysis. Journal of Learning Analytics. DOI: 10.1234/ui.1001. URL: https://example.org/ui/1001.' &&
      cpOk.btnText === '已复制' && cpOk.state === 'ok' && cpOk.hint === '已复制引用（纯文本）' && /已复制引用/.test(cpOk.ann) && cpOk.focused &&
      cpFail.btnText === '复制失败' && cpFail.state === 'error' && cpFail.fbExists && cpFail.taReadonly &&
      cpFail.taValue === 'Marie Curie (2020). Second record on student outcomes. Research Methods Quarterly. DOI: 10.1234/ui.2002. URL: https://example.org/ui/cr2002.' &&
      cpFail.label === '纯文本引用（手动复制）' && /复制失败/.test(cpFail.ann), { cpOk, cpFail });

    // 搜索/筛选：curie / doi / 无结果 / 重置 / medium / high
    await setInput('#evSearch', 'curie');
    await sleep(140);
    const fltCurie = await evaluate(`(() => { const cards = Array.from(document.querySelectorAll('#sourcesList .evidence-card')).map((c) => c.getAttribute('data-evidence-id')); return { cards, count: document.getElementById('evFilterCount').textContent, badge: document.getElementById('wbEvidenceCount').textContent, clearHidden: document.getElementById('evSearchClear').hidden }; })()`);
    await setInput('#evSearch', 'doi');
    await sleep(140);
    const fltDoi = await evaluate(`(() => { const cards = Array.from(document.querySelectorAll('#sourcesList .evidence-card')).map((c) => c.getAttribute('data-evidence-id')); return { cards, count: document.getElementById('evFilterCount').textContent }; })()`);
    await setInput('#evSearch', 'zzzz');
    await sleep(140);
    const fltNone = await evaluate(`(() => { const em = document.getElementById('evEmptyState'); return { cards: document.querySelectorAll('#sourcesList .evidence-card').length, empty: em ? em.textContent : '', count: document.getElementById('evFilterCount').textContent }; })()`);
    await evaluate("(() => { const b = document.querySelector('[data-ev-reset]'); if (b) b.focus(); if (b) b.click(); return true; })()");
    await sleep(180);
    const fltReset = await evaluate(`(() => ({ cards: document.querySelectorAll('#sourcesList .evidence-card').length, search: document.getElementById('evSearch').value, cat: document.getElementById('evFilterCategory').value, rel: document.getElementById('evFilterRelevance').value, resetHidden: document.getElementById('evFilterReset').hidden, active: document.activeElement && document.activeElement.id, ann: document.getElementById('announcer').textContent }))()`);
    await evaluate("(() => { const s = document.getElementById('evFilterRelevance'); s.value = 'medium'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()");
    await sleep(140);
    const fltMed = await evaluate("document.getElementById('evFilterCount').textContent");
    await evaluate("(() => { const s = document.getElementById('evFilterRelevance'); s.value = 'high'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()");
    await sleep(140);
    const fltHigh = await evaluate("({ count: document.getElementById('evFilterCount').textContent, empty: !!document.getElementById('evEmptyState') })");
    await evaluate("(() => { const b = document.getElementById('evFilterReset'); if (b) b.click(); return true; })()");
    await sleep(160);
    check('cloud-crosslink-search-filter-empty-reset',
      fltCurie.cards.length === 1 && fltCurie.cards[0] === 'ev-crossref-f4fa506ffc' && fltCurie.count === '显示 1 / 3 张' && fltCurie.badge === '3' && fltCurie.clearHidden === false &&
      fltDoi.cards.length === 2 && fltDoi.cards.includes('ev-openalex-5fe0482279') && fltDoi.cards.includes('ev-crossref-f4fa506ffc') && !fltDoi.cards.includes('ev-arxiv-44a470c777') && fltDoi.count === '显示 2 / 3 张' &&
      fltNone.cards === 0 && /没有匹配的证据卡/.test(fltNone.empty) && /重置筛选/.test(fltNone.empty) && fltNone.count === '显示 0 / 3 张' &&
      fltReset.cards === 3 && fltReset.search === '' && fltReset.cat === 'all' && fltReset.rel === 'all' && fltReset.resetHidden && fltReset.active === 'evSearch' && /已重置筛选/.test(fltReset.ann) &&
      fltMed === '显示 3 / 3 张' && fltHigh.count === '显示 0 / 3 张' && fltHigh.empty, { fltCurie, fltDoi, fltNone, fltReset, fltMed, fltHigh });

    // 320 移动端：主张→证据自动开抽屉、焦点落目标卡、Esc 关闭返回
    await setViewport(320, 640);
    await sleep(160);
    await evaluate("(() => { const d = document.querySelector('#gateSection details[data-gate-fold=\"claim\"]'); if (d) d.open = true; const b = document.querySelector('#claim-clm-001 [data-jump-evidence]'); if (!b) throw new Error('missing mobile claim jump'); b.focus(); b.click(); return true; })()");
    await sleep(260);
    const xlM = await evaluate(`(() => { const wb = document.getElementById('workbench'); const card = document.getElementById('evidence-ev-openalex-5fe0482279'); const center = document.getElementById('center'); return { open: wb.classList.contains('open'), scrim: document.getElementById('scrim').classList.contains('show'), centerInert: center.hasAttribute('inert'), wbInert: wb.hasAttribute('inert'), target: Boolean(card && card.classList.contains('is-crosslink-target')), focused: document.activeElement === card, inWb: Boolean(document.activeElement && wb.contains(document.activeElement)), back: !document.getElementById('wbCrosslinkBack').hidden, overflow: document.documentElement.scrollWidth - window.innerWidth }; })()`);
    await pressKey('Escape');
    await sleep(200);
    const xlMEsc = await evaluate(`(() => { const wb = document.getElementById('workbench'); const a = document.activeElement; return { open: wb.classList.contains('open'), inert: wb.hasAttribute('inert'), scrim: document.getElementById('scrim').classList.contains('show'), centerInert: document.getElementById('center').hasAttribute('inert'), activeId: a && a.id, activeLabel: a ? (a.getAttribute('aria-label') || a.textContent || '').trim() : '' }; })()`);
    check('cloud-crosslink-mobile-320-drawer-esc',
      xlM.open && xlM.scrim && xlM.centerInert && !xlM.wbInert && xlM.target && xlM.focused && xlM.inWb && xlM.back && xlM.overflow <= 0 &&
      !xlMEsc.open && xlMEsc.inert && !xlMEsc.scrim && !xlMEsc.centerInert && (xlMEsc.activeId === 'btnWbToggle' || /查看证据/.test(xlMEsc.activeLabel)), { xlM, xlMEsc });

    // 1024：交叉跳转不回退 C-01 修复（覆盖式工作台、主区不挤压、顶栏不溢出）
    await setViewport(1024, 768);
    await sleep(160);
    await evaluate("(() => { const b = document.getElementById('btnWbClose'); const wb = document.getElementById('workbench'); if (wb.classList.contains('open')) b.click(); const d = document.querySelector('#gateSection details[data-gate-fold=\"claim\"]'); if (d) d.open = true; const j = document.querySelector('#claim-clm-001 [data-jump-evidence]'); if (!j) throw new Error('missing 1024 claim jump'); j.focus(); j.click(); return true; })()");
    await sleep(260);
    const xl1024 = await evaluate(`(() => { const wb = document.getElementById('workbench'); const center = document.getElementById('center'); const tb = document.querySelector('.topbar'); const title = document.getElementById('cloudTitle'); const grid = document.getElementById('gateGrid'); const card = document.getElementById('evidence-ev-openalex-5fe0482279'); const r = wb.getBoundingClientRect(); return { wbOpen: wb.classList.contains('open'), wbPos: getComputedStyle(wb).position, wbW: +r.width.toFixed(1), centerW: +center.getBoundingClientRect().width.toFixed(1), topbarOverflow: tb.scrollWidth - tb.clientWidth, titleW: +title.getBoundingClientRect().width.toFixed(1), gateCols: getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length, focused: document.activeElement === card, docOverflow: document.documentElement.scrollWidth - window.innerWidth }; })()`);
    check('cloud-crosslink-1024-no-c01-regression',
      xl1024.wbOpen && xl1024.wbPos === 'fixed' && xl1024.wbW >= 340 && xl1024.wbW <= 360 && xl1024.centerW >= 779 &&
      xl1024.topbarOverflow <= 0 && xl1024.titleW >= 120 && xl1024.gateCols === 2 && xl1024.focused && xl1024.docOverflow <= 0, xl1024);
    await evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) b.click(); return true; })()");
    await sleep(160);
    await setViewport(1440, 900);
    await sleep(160);

    // T-91：桌面工作台调宽 + 页签键盘（roving tabindex / Arrow / Home / End）与窄中心闸门单列
    await evaluate("(() => { const wb = document.getElementById('workbench'); if (!document.getElementById('app').classList.contains('wb-open')) document.getElementById('btnWbToggle').click(); const t = document.querySelector('[data-wb-tab=\"evidence\"]'); if (t) t.click(); return true; })()");
    await sleep(260);
    const rsAttrs = await evaluate(`(() => {
      const r = document.getElementById('wbResizer'); const rr = r.getBoundingClientRect(); const st = getComputedStyle(r);
      const wb = document.getElementById('workbench'); const app = document.getElementById('app');
      return {
        display: st.display, cursor: st.cursor, touchAction: st.touchAction, rectW: +rr.width.toFixed(1), rectH: +rr.height.toFixed(1),
        role: r.getAttribute('role'), orientation: r.getAttribute('aria-orientation'), label: r.getAttribute('aria-label'), controls: r.getAttribute('aria-controls'),
        min: r.getAttribute('aria-valuemin'), max: r.getAttribute('aria-valuemax'), now: r.getAttribute('aria-valuenow'), text: r.getAttribute('aria-valuetext'), tabindex: r.getAttribute('tabindex'),
        wbW: +wb.getBoundingClientRect().width.toFixed(1), centerW: +document.getElementById('center').getBoundingClientRect().width.toFixed(1),
        grid: getComputedStyle(app).gridTemplateColumns, overflowDoc: document.documentElement.scrollWidth - window.innerWidth,
        storage: [localStorage.length, sessionStorage.length]
      };
    })()`);
    check('cloud-t91-resizer-attrs-desktop',
      rsAttrs.display !== 'none' && rsAttrs.cursor === 'col-resize' && rsAttrs.touchAction === 'none' && rsAttrs.rectW === 8 && rsAttrs.rectH > 0 &&
      rsAttrs.role === 'separator' && rsAttrs.orientation === 'vertical' && rsAttrs.label === '调整工作台宽度' && rsAttrs.controls === 'workbench' &&
      rsAttrs.min === '300' && rsAttrs.max === '560' && rsAttrs.now === '348' && rsAttrs.text === '348 像素' && rsAttrs.tabindex === '0' &&
      rsAttrs.wbW === 348 && rsAttrs.centerW === 848 && /348px/.test(rsAttrs.grid) && rsAttrs.overflowDoc <= 0 && rsAttrs.storage[0] === 0 && rsAttrs.storage[1] === 0, rsAttrs);
    const waitMeta = await evaluate("(() => ({ badge: document.getElementById('wbBadge').textContent, badgeHidden: document.getElementById('wbBadge').hidden, sub: document.getElementById('wbSub').textContent, aria: document.getElementById('btnWbToggle').getAttribute('aria-label'), title: document.getElementById('btnWbToggle').getAttribute('title') }))()");
    check('cloud-t91-waiting-badge-toggle-name',
      waitMeta.badge === '3' && waitMeta.badgeHidden === false && waitMeta.sub === '审稿阻断待处理' && waitMeta.aria === '工作台，3 项待处理' && waitMeta.title === null, waitMeta);
    await sendPageRef('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await sleep(90);
    const rmState = await evaluate(`(() => { const l = document.querySelector('.wb-resizer-line'); const g = document.querySelector('.wb-resizer-grip i'); const ls = getComputedStyle(l); const gs = getComputedStyle(g); return { lineDur: ls.transitionDuration, lineProp: ls.transitionProperty, gripDur: gs.transitionDuration, gripProp: gs.transitionProperty }; })()`);
    await sendPageRef('Emulation.setEmulatedMedia', { features: [] });
    await sleep(70);
    check('cloud-t91-resizer-reduced-motion',
      rmState.lineDur.split(',').every((x) => x.trim() === '0s') && rmState.gripDur.split(',').every((x) => x.trim() === '0s') &&
      (rmState.lineProp === 'none' || rmState.lineProp === 'all') && (rmState.gripProp === 'none' || rmState.gripProp === 'all'), rmState);

    const rsState = () => evaluate(`(() => { const r = document.getElementById('wbResizer'); const wb = document.getElementById('workbench'); const c = document.getElementById('center'); const grid = document.getElementById('gateGrid'); const gs = getComputedStyle(grid); const cols = Array.from(document.querySelectorAll('#gateGrid > .gate-col')).map((el) => ({ id: el.id, w: +el.getBoundingClientRect().width.toFixed(1), top: +el.getBoundingClientRect().top.toFixed(1) })); const tb = document.querySelector('.topbar'); const t = document.getElementById('cloudTitle'); return { width: +wb.getBoundingClientRect().width.toFixed(1), now: r.getAttribute('aria-valuenow'), text: r.getAttribute('aria-valuetext'), centerW: +c.getBoundingClientRect().width.toFixed(1), gateCols: gs.gridTemplateColumns.split(' ').filter(Boolean).length, cols, topbarOverflow: tb.scrollWidth - tb.clientWidth, titleW: +t.getBoundingClientRect().width.toFixed(1), overflowDoc: document.documentElement.scrollWidth - window.innerWidth, overflowBody: document.body.scrollWidth - window.innerWidth }; })()`);
    await evaluate("document.getElementById('wbResizer').focus(); true");
    await keyTap('ArrowLeft', 'ArrowLeft', 37); const rsL = await rsState();
    await keyTap('ArrowRight', 'ArrowRight', 39); const rsR = await rsState();
    await keyTap('ArrowRight', 'ArrowRight', 39, 8); const rsSR = await rsState();
    await keyTap('ArrowLeft', 'ArrowLeft', 37, 8); const rsSL = await rsState();
    await keyTap('End', 'End', 35); const rsEnd = await rsState();
    await keyTap('Home', 'Home', 36); const rsHome = await rsState();
    await keyTap('ArrowRight', 'ArrowRight', 39); const rsOne = await rsState();
    await keyTap('Enter', 'Enter', 13); const rsEnter = await rsState();
    await keyTap('ArrowRight', 'ArrowRight', 39); const rs364 = await rsState();
    const rcDbl = await evaluate("(() => { const r = document.getElementById('wbResizer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(160, r.height / 2) }; })()");
    await mouseDblClick(rcDbl.x, rcDbl.y); const rsDbl = await rsState();
    const rcDrag = await evaluate("(() => { const r = document.getElementById('wbResizer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(160, r.height / 2) }; })()");
    await mouseDrag(rcDrag.x, rcDrag.y, rcDrag.x - 420, rcDrag.y); const rsDragMax = await rsState();
    const rcDrag2 = await evaluate("(() => { const r = document.getElementById('wbResizer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(160, r.height / 2) }; })()");
    await mouseDrag(rcDrag2.x, rcDrag2.y, rcDrag2.x + 500, rcDrag2.y); const rsDragMin = await rsState();
    await keyTap('End', 'End', 35); const rsMax = await rsState();
    check('cloud-t91-resizer-keyboard-drag-dblclick-memory',
      rsL.width === 332 && rsL.now === '332' && rsR.width === 348 && rsR.now === '348' &&
      rsSR.width === 396 && rsSR.now === '396' && rsSL.width === 348 && rsSL.now === '348' &&
      rsEnd.width === 560 && rsEnd.now === '560' && rsEnd.text === '560 像素' &&
      rsHome.width === 300 && rsHome.now === '300' && rsOne.width === 316 && rsOne.now === '316' &&
      rsEnter.width === 348 && rsEnter.now === '348' && rs364.width === 364 && rsDbl.width === 348 && rsDbl.now === '348' &&
      rsDragMax.width === 560 && rsDragMax.now === '560' && rsDragMin.width === 300 && rsDragMin.now === '300' &&
      rsEnd.overflowDoc <= 0 && rsEnd.overflowBody <= 0 && rsHome.overflowDoc <= 0 && rsMax.overflowDoc <= 0 &&
      rsEnd.topbarOverflow <= 0 && rsEnd.titleW > 0, { rsL, rsR, rsSR, rsSL, rsEnd, rsHome, rsOne, rsEnter, rs364, rsDbl, rsDragMax, rsDragMin });
    check('cloud-t91-narrow-center-gate-single-col',
      rsEnd.centerW === 636 && rsEnd.gateCols === 1 && rsEnd.cols.length === 3 &&
      rsEnd.cols.find((x) => x.id === 'gateClaims').top < rsEnd.cols.find((x) => x.id === 'gateReview').top &&
      rsEnd.cols.find((x) => x.id === 'gateReview').top < rsEnd.cols.find((x) => x.id === 'gateDecision').top &&
      rsEnd.cols.every((x) => x.w >= 300) && rsEnd.overflowDoc <= 0 &&
      rsHome.centerW === 896 && rsHome.gateCols === 2 && rsHome.overflowDoc <= 0, { end: rsEnd, home: rsHome });

    // 页签键盘：ArrowLeft/Right 环绕、Home/End、roving tabindex、aria-selected 与面板同步
    await evaluate("document.getElementById('wbResizer').focus(); true");
    await keyTap('Enter', 'Enter', 13); // resizer 复位 348
    await evaluate("(() => { const t = document.querySelector('[data-wb-tab=\"evidence\"]'); t.focus(); return true; })()");
    const tabState = () => evaluate(`(() => { const tabs = ['artifacts','evidence','gate','trace'].map((k) => { const el = document.querySelector('[data-wb-tab="' + k + '"]'); return { k, sel: el.getAttribute('aria-selected'), ti: el.getAttribute('tabindex'), focus: document.activeElement === el }; }); const panes = { artifacts: !document.getElementById('wbPaneArtifacts').hidden, evidence: !document.getElementById('wbPaneEvidence').hidden, gate: !document.getElementById('wbPaneGate').hidden, trace: !document.getElementById('wbPaneTrace').hidden }; return { tabs, panes, labelledby: document.getElementById('wbPanel').getAttribute('aria-labelledby'), activeId: document.activeElement && document.activeElement.id }; })()`);
    const tab0 = await tabState();
    await keyTap('ArrowRight', 'ArrowRight', 39); const tab1 = await tabState();
    await keyTap('ArrowRight', 'ArrowRight', 39); const tab2 = await tabState();
    await keyTap('ArrowRight', 'ArrowRight', 39); const tab3 = await tabState();
    await keyTap('ArrowRight', 'ArrowRight', 39); const tab4 = await tabState();
    await keyTap('End', 'End', 35); const tabEnd = await tabState();
    await keyTap('Home', 'Home', 36); const tabHome = await tabState();
    await keyTap('ArrowLeft', 'ArrowLeft', 37); const tabWrap = await tabState();
    await evaluate("document.querySelector('[data-wb-tab=\"evidence\"]').click(); true");
    await sleep(80);
    const tabClick = await tabState();
    check('cloud-t91-workbench-tabs-keyboard-roving',
      tab0.activeId === 'wbTabEvidence' && tab0.panes.evidence && tab0.labelledby === 'wbTabEvidence' && tab0.tabs.map((x) => x.ti).join(',') === '-1,0,-1,-1' &&
      tab1.activeId === 'wbTabGate' && tab1.panes.gate && tab1.labelledby === 'wbTabGate' && tab1.tabs.map((x) => x.sel).join(',') === 'false,false,true,false' && tab1.tabs.map((x) => x.ti).join(',') === '-1,-1,0,-1' &&
      tab2.activeId === 'wbTabTrace' && tab2.panes.trace && tab2.labelledby === 'wbTabTrace' && tab2.tabs.map((x) => x.ti).join(',') === '-1,-1,-1,0' &&
      tab3.activeId === 'wbTabArtifacts' && tab3.panes.artifacts && tab3.labelledby === 'wbTabArtifacts' && tab3.tabs.map((x) => x.ti).join(',') === '0,-1,-1,-1' &&
      tab4.activeId === 'wbTabEvidence' && tab4.panes.evidence && tab4.labelledby === 'wbTabEvidence' &&
      tabEnd.activeId === 'wbTabTrace' && tabEnd.panes.trace && tabEnd.tabs.map((x) => x.ti).join(',') === '-1,-1,-1,0' &&
      tabHome.activeId === 'wbTabArtifacts' && tabHome.panes.artifacts && tabHome.tabs.map((x) => x.ti).join(',') === '0,-1,-1,-1' &&
      tabWrap.activeId === 'wbTabTrace' && tabWrap.panes.trace && tabWrap.tabs.map((x) => x.ti).join(',') === '-1,-1,-1,0' &&
      tabClick.tabs.find((x) => x.k === 'evidence').sel === 'true' && tabClick.panes.evidence, { tab0, tab1, tab2, tab3, tab4, tabEnd, tabHome, tabWrap, tabClick });

    // 关闭/重开保留宽度；1024/320 不提供调宽；不改 storage；恢复 348 关闭工作台
    await evaluate("document.getElementById('wbResizer').focus(); true");
    await keyTap('ArrowRight', 'ArrowRight', 39, 8); // 348 -> 396
    const rsBeforeClose = await rsState();
    await evaluate("document.querySelector('#btnWbClose').click(); true");
    await sleep(200);
    const rsClosedHidden = await evaluate("getComputedStyle(document.getElementById('wbResizer')).display");
    await evaluate("document.getElementById('btnWbToggle').click(); true");
    await sleep(200);
    const rsReopened = await rsState();
    await evaluate("document.getElementById('wbResizer').focus(); true");
    await keyTap('Enter', 'Enter', 13); // 复位 348
    const rsReset = await rsState();
    await evaluate("document.querySelector('#btnWbClose').click(); true");
    await sleep(180);
    await setViewport(1024, 768); await sleep(180);
    const rs1024 = await evaluate("(() => ({ resizer: getComputedStyle(document.getElementById('wbResizer')).display, wbPos: getComputedStyle(document.getElementById('workbench')).position, centerW: +document.getElementById('center').getBoundingClientRect().width.toFixed(1), topbarOverflow: (() => { const t = document.querySelector('.topbar'); return t.scrollWidth - t.clientWidth; })(), overflowDoc: document.documentElement.scrollWidth - window.innerWidth }))()");
    await setViewport(320, 640); await sleep(180);
    const rs320 = await evaluate("(() => ({ resizer: getComputedStyle(document.getElementById('wbResizer')).display, overflowDoc: document.documentElement.scrollWidth - window.innerWidth }))()");
    await setViewport(1440, 900); await sleep(160);
    const rsStorage = await evaluate("[localStorage.length, sessionStorage.length]");
    check('cloud-t91-resizer-reopen-responsive-hidden',
      rsBeforeClose.width === 396 && rsClosedHidden === 'none' && rsReopened.width === 396 && rsReopened.now === '396' &&
      rsReset.width === 348 && rsReset.now === '348' &&
      rs1024.resizer === 'none' && rs1024.wbPos === 'fixed' && rs1024.centerW === 780 && rs1024.topbarOverflow <= 0 && rs1024.overflowDoc <= 0 &&
      rs320.resizer === 'none' && rs320.overflowDoc <= 0 && rsStorage[0] === 0 && rsStorage[1] === 0,
      { rsBeforeClose, rsClosedHidden, rsReopened: { width: rsReopened.width, now: rsReopened.now }, rsReset: { width: rsReset.width, now: rsReset.now }, rs1024, rs320, rsStorage });

    // T-91 规格对齐：明确 opener 回焦、桌面 Esc 不关闭、页签切换滚动归零、关闭态全控件 tabindex=-1
    await evaluate("(() => { const b = document.querySelector('[data-open-wb=\"trace\"]'); b.focus(); b.click(); return true; })()");
    await sleep(180);
    const openViaTrace = await evaluate("(() => ({ open: document.getElementById('app').classList.contains('wb-open'), traceSel: document.getElementById('wbTabTrace').getAttribute('aria-selected'), traceHidden: document.getElementById('wbPaneTrace').hidden }))()");
    await pressKey('Escape');
    await sleep(120);
    const escDesktop = await evaluate("document.getElementById('app').classList.contains('wb-open')");
    await evaluate("(() => { document.getElementById('wbPanel').scrollTop = 140; document.querySelector('[data-wb-tab=\"evidence\"]').click(); return true; })()");
    await sleep(120);
    const tabScroll = await evaluate("(() => ({ top: document.getElementById('wbPanel').scrollTop, active: document.activeElement && document.activeElement.id, evSel: document.getElementById('wbTabEvidence').getAttribute('aria-selected') }))()");
    await evaluate("document.querySelector('#btnWbClose').click(); true");
    await sleep(160);
    const returnTrace = await evaluate("(() => { const a = document.activeElement; const wb = document.getElementById('workbench'); return { isTraceBtn: Boolean(a && a.getAttribute && a.getAttribute('data-open-wb') === 'trace'), tabsTi: Array.from(document.querySelectorAll('[data-wb-tab]')).map((t) => t.getAttribute('tabindex')).join(','), nonMinus: Array.from(wb.querySelectorAll('button, input, select, textarea, summary, a[href], [tabindex]')).filter((el) => el.getAttribute('tabindex') !== '-1').length }; })()");
    await evaluate("(() => { const b = document.getElementById('btnWbToggle'); b.focus(); b.click(); return true; })()");
    await sleep(160);
    await evaluate("document.querySelector('#btnWbClose').click(); true");
    await sleep(140);
    const returnToggle = await evaluate("document.activeElement && document.activeElement.id");
    check('cloud-t91-opener-focus-desktop-esc-tab-scroll',
      openViaTrace.open && openViaTrace.traceSel === 'true' && openViaTrace.traceHidden === false && escDesktop === true &&
      tabScroll.top === 0 && tabScroll.active === 'wbTabEvidence' && tabScroll.evSel === 'true' &&
      returnTrace.isTraceBtn && returnTrace.tabsTi === '-1,-1,-1,-1' && returnTrace.nonMinus === 0 && returnToggle === 'btnWbToggle',
      { openViaTrace, escDesktop, tabScroll, returnTrace, returnToggle });

    // T-91 规格对齐：1200 有效最大 536（中心 >=420）+ 1440→1024→1440 恢复内存宽度/ARIA
    await setViewport(1200, 800); await sleep(180);
    await evaluate("(() => { const b = document.getElementById('btnWbToggle'); b.focus(); b.click(); return true; })()");
    await sleep(180);
    await evaluate("document.getElementById('wbResizer').focus(); true");
    await keyTap('End', 'End', 35);
    const eff1200 = await evaluate("(() => { const r = document.getElementById('wbResizer'); const wb = document.getElementById('workbench'); const c = document.getElementById('center'); const g = document.getElementById('gateGrid'); const tb = document.querySelector('.topbar'); return { width: +wb.getBoundingClientRect().width.toFixed(1), now: r.getAttribute('aria-valuenow'), max: r.getAttribute('aria-valuemax'), text: r.getAttribute('aria-valuetext'), centerW: +c.getBoundingClientRect().width.toFixed(1), gateCols: getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length, topbarOverflow: tb.scrollWidth - tb.clientWidth, overflowDoc: document.documentElement.scrollWidth - window.innerWidth }; })()");
    await setViewport(1440, 900); await sleep(200);
    await evaluate("document.getElementById('wbResizer').focus(); true");
    await keyTap('End', 'End', 35);
    const eff1440 = await evaluate("(() => { const r = document.getElementById('wbResizer'); const wb = document.getElementById('workbench'); const c = document.getElementById('center'); return { width: +wb.getBoundingClientRect().width.toFixed(1), now: r.getAttribute('aria-valuenow'), max: r.getAttribute('aria-valuemax'), text: r.getAttribute('aria-valuetext'), centerW: +c.getBoundingClientRect().width.toFixed(1) }; })()");
    await setViewport(1024, 768); await sleep(200);
    await evaluate("document.getElementById('btnWbToggle').click(); true");
    await sleep(240);
    const eff1024 = await evaluate("(() => { const r = document.getElementById('wbResizer'); const wb = document.getElementById('workbench'); const c = document.getElementById('center'); return { open: wb.classList.contains('open'), width: +wb.getBoundingClientRect().width.toFixed(1), resizerDisplay: getComputedStyle(r).display, centerW: +c.getBoundingClientRect().width.toFixed(1), now: r.getAttribute('aria-valuenow'), overflowDoc: document.documentElement.scrollWidth - window.innerWidth }; })()");
    await setViewport(1440, 900); await sleep(240);
    const effRestore = await evaluate("(() => { const r = document.getElementById('wbResizer'); const wb = document.getElementById('workbench'); const c = document.getElementById('center'); const g = document.getElementById('gateGrid'); const tab = document.querySelector('[data-wb-tab=\"evidence\"]'); return { open: document.getElementById('app').classList.contains('wb-open'), width: +wb.getBoundingClientRect().width.toFixed(1), resizerDisplay: getComputedStyle(r).display, now: r.getAttribute('aria-valuenow'), max: r.getAttribute('aria-valuemax'), text: r.getAttribute('aria-valuetext'), centerW: +c.getBoundingClientRect().width.toFixed(1), gateCols: getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length, tabSel: tab.getAttribute('aria-selected'), overflowDoc: document.documentElement.scrollWidth - window.innerWidth }; })()");
    await evaluate("document.getElementById('wbResizer').focus(); true");
    await keyTap('Enter', 'Enter', 13);
    await evaluate("document.querySelector('#btnWbClose').click(); true");
    await sleep(160);
    check('cloud-t91-effective-max-1200-and-resize-restore',
      eff1200.width === 536 && eff1200.now === '536' && eff1200.max === '536' && eff1200.text === '536 像素' && eff1200.centerW === 420 && eff1200.gateCols === 1 && eff1200.topbarOverflow <= 0 && eff1200.overflowDoc <= 0 &&
      eff1440.width === 560 && eff1440.now === '560' && eff1440.max === '560' && eff1440.text === '560 像素' && eff1440.centerW === 636 &&
      eff1024.open && eff1024.width === 360 && eff1024.resizerDisplay === 'none' && eff1024.centerW === 780 && eff1024.now === '560' && eff1024.overflowDoc <= 0 &&
      effRestore.open && effRestore.width === 560 && effRestore.resizerDisplay === 'block' && effRestore.now === '560' && effRestore.max === '560' && effRestore.text === '560 像素' && effRestore.centerW === 636 && effRestore.gateCols === 1 && effRestore.tabSel === 'true' && effRestore.overflowDoc <= 0,
      { eff1200, eff1440, eff1024, effRestore });

    // 断线重连：关闭并同端口重启服务，横幅出现→自动重连→按 seq 去重
    const seqBeforeReconnect = await evaluate("Array.from(document.querySelectorAll('#streamLog .line')).map((l) => (l.textContent.match(/^第 (\\d+) 条 ·/) || [])[1]).filter(Boolean)");
    const mainTmp = activeMain.tmp;
    const mainPort = activeMain.port;
    await activeMain.close({ keepData: true });
    let bannerShown = false;
    try {
      bannerShown = await waitFor("!document.getElementById('reconnectBanner').hidden && document.getElementById('reconnectText').textContent.includes('连接中断，正在重连（已收到至第') && document.getElementById('reconnectText').textContent.includes('条）')", 'reconnect banner visible', 6000);
    } catch (e) { bannerShown = false; }
    const bannerInfo = await evaluate(`({ hidden: document.getElementById('reconnectBanner').hidden, text: document.getElementById('reconnectText').textContent, count: document.getElementById('reconnectCount').textContent, btn: document.getElementById('btnReconnectNow').textContent, role: document.getElementById('reconnectBanner').getAttribute('role'), live: document.getElementById('reconnectBanner').getAttribute('aria-live') })`);
    // 立即重连按钮存在且可聚焦
    check('reconnect-banner-and-immediate-button', bannerShown && bannerInfo.btn === '立即重连' && bannerInfo.role === 'status' && bannerInfo.live === 'polite' && /第 [1-3]\/3 次重连/.test(bannerInfo.count), { bannerShown, ...bannerInfo });
    // 同端口重启（同一 DATA_DIR），SSE 自动重连
    activeMain = await startApp({ env: activeMain.env, fetchImpl: activeMain.fetchImpl, dataDir: mainTmp, port: mainPort });
    appsToClose.push(activeMain);
    await waitFor("document.getElementById('reconnectBanner').hidden && (document.getElementById('streamLog').textContent.includes('已重新连接') || document.getElementById('streamStateChip').textContent.includes('已连接'))", 'reconnected', 10000);
    const afterReconnect = await evaluate(`(() => { const seqs = Array.from(document.querySelectorAll('#streamLog .line')).map((l) => (l.textContent.match(/^第 (\\d+) 条 ·/) || [])[1]).filter(Boolean); return { seqs, unique: new Set(seqs).size, total: seqs.length, bannerHidden: document.getElementById('reconnectBanner').hidden, state: document.getElementById('streamStateChip').textContent }; })()`);
    check('reconnect-auto-resume-seq-dedupe', afterReconnect.bannerHidden === true && afterReconnect.total === afterReconnect.unique && afterReconnect.total >= seqBeforeReconnect.length && afterReconnect.total > 0, { before: seqBeforeReconnect.length, ...afterReconnect });

    // 人工闸门：三动作/override 唯一文案/状态/完成
    await click('[data-gate-action="override"]');
    let firstFid = await evaluate("document.querySelector('#decisionForm [data-decision-for]').getAttribute('data-finding-id')");
    await waitFor(`!!document.querySelector('[data-decision-for="${firstFid}"] .f-form textarea')`, 'override form visible', 3000);
    const overrideForm = await evaluate(`(() => { const item = document.querySelector('[data-decision-for="${firstFid}"]'); return { label: item.querySelector('.f-form label').textContent, confirmText: item.querySelector('[data-decision-confirm]').textContent, confirmDisabled: item.querySelector('[data-decision-confirm]').disabled, hint: item.textContent }; })()`);
    check('override-form-unique-copy', overrideForm.label.includes('覆盖理由（必填；记录为人工覆盖，不算系统通过）') && overrideForm.confirmText === '确认覆盖' && overrideForm.confirmDisabled === true && overrideForm.hint.includes('人工覆盖，不算系统通过'), overrideForm);
    await setInput(`[data-decision-for="${firstFid}"] .f-form textarea`, '人工确认保留并披露局限');
    await click(`[data-decision-for="${firstFid}"] [data-decision-confirm]`);
    await waitFor(`!document.querySelector('[data-decision-for="${firstFid}"]')`, 'override submitted', 8000);
    await waitFor("document.getElementById('reviewList').textContent.includes('已写理由覆盖') && document.getElementById('reviewList').textContent.includes('人工覆盖，不算系统通过')", 'override receipt', 5000);
    // 第二条：手动改写
    const editFid = await evaluate("document.querySelector('#decisionForm [data-decision-for]').getAttribute('data-finding-id')");
    await click(`[data-gate-action="edit"][data-finding="${editFid}"]`);
    await waitFor(`!!document.querySelector('[data-decision-for="${editFid}"] .f-form textarea')`, 'edit form visible', 3000);
    const editLabel = await evaluate(`document.querySelector('[data-decision-for="${editFid}"] .f-form label').textContent`);
    check('edit-form-copy', editLabel.includes('手动改写主张文本（空内容不能保存；保存后生成新草稿版本）'), editLabel);
    await setInput(`[data-decision-for="${editFid}"] .f-form textarea`, '学习时间与数学成绩存在观察性关联（r=0.098，n=395），不代表因果。');
    await click(`[data-decision-for="${editFid}"] [data-decision-confirm]`);
    await waitFor(`!document.querySelector('[data-decision-for="${editFid}"]')`, 'edit submitted', 8000);
    // 其余接受修改
    await decideAllAcceptOrOverride('accept-all');
    await waitFor("document.getElementById('replayChip').textContent.includes('回放一致') && !document.getElementById('btnCloudExport').disabled && document.getElementById('cloudStatus').textContent.includes('已完成')", 'run done UI', 15000);
    const doneInfo = await evaluate(`(() => ({ status: document.getElementById('cloudStatus').textContent, replay: document.getElementById('replayChip').textContent, exportEnabled: !document.getElementById('btnCloudExport').disabled, records: document.getElementById('decisionForm').textContent, body: document.body.textContent, stepDone: document.querySelectorAll('#stepList .step.done').length, stageText: document.getElementById('latestEvent').textContent, gaps: Array.from(document.querySelectorAll('#exportGaps [data-gap-id]')).length }))()`);
    check('decisions-three-actions-state-and-done', doneInfo.exportEnabled && doneInfo.replay.includes('回放一致') && doneInfo.stepDone >= 7 && doneInfo.records.includes('已写理由覆盖') && doneInfo.records.includes('已手动改写') && doneInfo.records.includes('已接受修改') && !/全部通过|成功保证/.test(doneInfo.body), { status: doneInfo.status, replay: doneInfo.replay, stepDone: doneInfo.stepDone, records: doneInfo.records.slice(0, 260) });
    const exportReqCount = () => requestUrls.filter((u) => /\/api\/runs\/[^/]+\/export$/.test(u)).length;
    const preExportT92 = await evaluate(`(() => { const h = document.getElementById('artifactsEmptyHint'); return { hidden: h.hidden, text: document.getElementById('artifactsEmptyText').textContent, summaryHidden: document.getElementById('exportSummaryBar').hidden, files: document.querySelectorAll('#exportFiles .export-file').length }; })()`);
    check('cloud-t92-pre-export-artifacts-hint',
      !preExportT92.hidden && preExportT92.text.includes('在「导出与回放」中确认导出后') && !preExportT92.text.includes('完成人工闸门后') && preExportT92.summaryHidden && preExportT92.files === 0, preExportT92);

    // T-92 AC-01/02：导出前确认（打开不发请求，Esc 关闭回焦，重开再确认）
    let w202Preview = null;
    const reqW202Before = exportReqCount();
    await click('#btnCloudExport');
    await waitFor("!document.getElementById('exportConfirmModal').hidden", 'w202 confirm modal', 3000);
    await sleep(60);
    const w202Btn = await evaluate("(() => { const b = document.getElementById('btnExportPreview'); return { exists: Boolean(b), text: b ? b.textContent.trim() : '', disabled: b ? b.disabled : null, inConfirm: Boolean(b && b.closest('#exportConfirmModal')) }; })()");
    await evaluate("(() => { window.__w202Fetch = window.fetch; window.fetch = function (url, opts) { if (String(url).indexOf('/export') >= 0 && opts && typeof opts.body === 'string' && opts.body.indexOf('preview') >= 0) return Promise.reject(new Error('forced preview failure')); return window.__w202Fetch.apply(this, arguments); }; document.getElementById('btnExportPreview').click(); return true; })()");
    await waitFor("!document.getElementById('exportPreviewError').hidden", 'w202 preview error', 3000);
    const w202Fail = await evaluate("(() => ({ modalHidden: document.getElementById('exportPreviewModal').hidden, err: document.getElementById('exportPreviewError').textContent.replace(/\\s+/g, ' ').trim(), retry: Boolean(document.getElementById('btnExportPreviewRetry')), retryText: (document.getElementById('btnExportPreviewRetry') || {}).textContent, hashes: document.getElementById('exportPreviewHashes').textContent, btnDisabled: document.getElementById('btnExportPreview').disabled, state: document.getElementById('exportPreviewState').textContent }))()");
    await evaluate("(() => { window.fetch = window.__w202Fetch; document.getElementById('btnExportPreviewRetry').click(); return true; })()");
    await waitFor("!document.getElementById('exportPreviewModal').hidden", 'w202 preview modal', 5000);
    await sleep(80);
    w202Preview = await evaluate(`(() => {
      const rows = Array.from(document.querySelectorAll('#exportPreviewHashes .preview-hash-row')).map((r) => ({ name: r.querySelector('.preview-hash-name').textContent, val: r.querySelector('.preview-hash-val').textContent, copy: Boolean(r.querySelector('[data-copy-preview-hash]')), copyAria: r.querySelector('[data-copy-preview-hash]') ? r.querySelector('[data-copy-preview-hash]').getAttribute('aria-label') : '' }));
      const pre = document.getElementById('exportPreviewText');
      return { title: document.getElementById('exportPreviewTitle').textContent, meta: document.getElementById('exportPreviewMeta').textContent, preLen: pre.textContent.length, preText: pre.textContent, childCount: pre.children.length, hashes: rows, confirmOpen: !document.getElementById('exportConfirmModal').hidden, focus: document.activeElement && document.activeElement.id, appInert: document.getElementById('app').hasAttribute('inert') };
    })()`);
    await evaluate("(() => { window.__w202Copied = null; try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__w202Copied = t; return Promise.resolve(); } }, configurable: true }); } catch (e) {} const b = document.querySelector('#exportPreviewHashes [data-copy-preview-hash]'); if (b) b.click(); return true; })()");
    await sleep(100);
    const w202Copy = await evaluate("(() => ({ copied: window.__w202Copied, btnText: (document.querySelector('#exportPreviewHashes [data-copy-preview-hash]') || {}).textContent }))()");
    await pressKey('Escape');
    await sleep(140);
    const w202Back = await evaluate("(() => ({ previewHidden: document.getElementById('exportPreviewModal').hidden, confirmHidden: document.getElementById('exportConfirmModal').hidden, focus: document.activeElement && document.activeElement.id, appInert: document.getElementById('app').hasAttribute('inert') }))()");
    await pressKey('Escape');
    await sleep(120);
    const w202Closed = await evaluate("(() => ({ confirmHidden: document.getElementById('exportConfirmModal').hidden, focus: document.activeElement && document.activeElement.id, appInert: document.getElementById('app').hasAttribute('inert'), msg: document.getElementById('exportMessage').textContent, files: document.querySelectorAll('#exportFiles .export-file').length, logLines: document.querySelectorAll('#streamLog .line').length, storage: [localStorage.length, sessionStorage.length] }))()");
    const w202HashOk = w202Preview.hashes.length === 3 && ['research-dossier.md', 'run-bundle.json', 'cloud-supplement.json'].every((n) => w202Preview.hashes.some((h) => h.name === n && /^SHA-256 [0-9a-f]{64} · [\d,]+ B · [\d,]+ 字符$/.test(h.val) && h.copy && h.copyAria === '复制 SHA-256 哈希：' + n)) && w202Copy.copied && /^[0-9a-f]{64}$/.test(w202Copy.copied) && w202Copy.btnText === '已复制';
    check('cloud-w202-confirm-preview-failure-retry', Boolean(w202Btn.exists && w202Btn.text === '预览研究档案（只读）' && w202Btn.disabled === false && w202Btn.inConfirm && w202Fail.modalHidden === true && w202Fail.err.includes('预览失败') && w202Fail.retry && w202Fail.retryText === '重试预览' && w202Fail.hashes === '' && w202Fail.btnDisabled === false && w202Fail.state === '' && w202Preview.title === 'Markdown 原文预览（只读）' && w202Preview.meta.startsWith('research-dossier.md · 共 ') && w202Preview.preLen > 100 && w202Preview.childCount === 0 && w202Preview.confirmOpen && w202Preview.appInert && w202Preview.focus === 'exportPreviewText' && w202HashOk && w202Back.previewHidden && !w202Back.confirmHidden && w202Back.focus === 'btnExportPreview' && w202Back.appInert && w202Closed.confirmHidden && w202Closed.focus === 'btnCloudExport' && !w202Closed.appInert && w202Closed.msg === '' && w202Closed.files === 0 && w202Closed.storage[0] === 0 && w202Closed.storage[1] === 0 && exportReqCount() === reqW202Before + 1), { w202Btn, w202Fail, w202Preview: { ...w202Preview, preText: w202Preview.preText.slice(0, 60) + '…' }, w202Copy, w202Back, w202Closed, reqDelta: exportReqCount() - reqW202Before });

    const reqBeforeConfirm = exportReqCount();
    await click('#btnCloudExport');
    await waitFor("!document.getElementById('exportConfirmModal').hidden", 'export confirm modal', 3000);
    await sleep(60);
    await captureShot('cloud-1440-export-confirm.png');
    const confirm1 = await evaluate(`(() => { const m = document.getElementById('exportConfirmModal'); const dlg = m.querySelector('[role="dialog"]'); const a = document.activeElement; return { hidden: m.hidden, role: dlg.getAttribute('role'), ariaModal: dlg.getAttribute('aria-modal'), labelled: dlg.getAttribute('aria-labelledby'), described: dlg.getAttribute('aria-describedby'), title: document.getElementById('exportConfirmTitle').textContent, scope: document.getElementById('exportConfirmScope').textContent, appInert: document.getElementById('app').hasAttribute('inert'), appHidden: document.getElementById('app').getAttribute('aria-hidden'), focus: a && a.id, gapIds: Array.from(document.querySelectorAll('#exportConfirmGaps [data-gap-id]')).map((x) => x.getAttribute('data-gap-id')), exportIds: Array.from(document.querySelectorAll('#exportGaps [data-gap-id]')).map((x) => x.getAttribute('data-gap-id')), gapTitle: document.getElementById('exportConfirmGapsTitle').textContent, gapNote: document.getElementById('exportConfirmGapsNote').textContent, model: document.getElementById('exportConfirmModel').textContent, degrade: document.getElementById('exportConfirmDegrade').textContent, note: document.getElementById('exportConfirmReviewNote').textContent, text: m.textContent, checkboxes: Array.from(m.querySelectorAll('input[type="checkbox"], select')).length, btnDisabled: document.getElementById('btnCloudExport').disabled }; })()`);
    const confirmTab = await evaluate("(() => { const list = Array.from(document.querySelectorAll('#exportConfirmModal button')).filter((b) => !b.disabled && b.getClientRects().length > 0); const ids = list.map((b) => b.id); document.getElementById('btnExportConfirmCancel').focus(); document.getElementById('btnExportConfirmCancel').dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); const afterTab = document.activeElement && document.activeElement.id; document.getElementById('btnExportConfirmCancel').focus(); document.getElementById('btnExportConfirmCancel').dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })); const afterShift = document.activeElement && document.activeElement.id; return { ids, afterTab, afterShift }; })()");
    await pressKey('Escape');
    await sleep(120);
    const confirmEsc = await evaluate("(() => ({ hidden: document.getElementById('exportConfirmModal').hidden, appInert: document.getElementById('app').hasAttribute('inert'), appHidden: document.getElementById('app').getAttribute('aria-hidden'), focus: document.activeElement && document.activeElement.id }))()");
    check('cloud-t92-export-confirm-modal',
      !confirm1.hidden && confirm1.role === 'dialog' && confirm1.ariaModal === 'true' && confirm1.labelled === 'exportConfirmTitle' && confirm1.described === 'exportConfirmScope' &&
      confirm1.title === '确认导出研究档案' && confirm1.scope === '导出会生成 3 个文件并保存到本次运行；未解决缺口与模型建议标注会随文件公开披露。' &&
      confirm1.appInert && confirm1.appHidden === 'true' && confirm1.focus === 'btnExportConfirmCancel' && confirm1.btnDisabled === false &&
      confirm1.gapIds.length > 0 && confirm1.gapIds.join(',') === confirm1.exportIds.join(',') && confirm1.gapTitle.includes('未解决缺口（' + confirm1.gapIds.length + ' 项）') &&
      confirm1.gapNote.includes('不会被隐藏或改写') && confirm1.model.includes('模型建议（非证据）') && confirm1.degrade.includes('本次未标记降级') &&
      confirm1.text.includes('research-dossier.md') && confirm1.text.includes('run-bundle.json') && confirm1.text.includes('cloud-supplement.json') &&
      confirm1.note.includes('不受当前证据筛选影响') && confirm1.note.includes('复核失败则不落盘') && confirm1.checkboxes === 0 &&
      confirmTab.afterTab && confirmTab.afterShift && confirmTab.ids.includes(confirmTab.afterTab) && confirmTab.ids.includes(confirmTab.afterShift) &&
      confirmEsc.hidden && !confirmEsc.appInert && confirmEsc.appHidden === null && confirmEsc.focus === 'btnCloudExport' && exportReqCount() === reqBeforeConfirm,
      { confirm1: { ...confirm1, text: confirm1.text.slice(0, 500) }, confirmTab, confirmEsc, reqBeforeConfirm, exportReqAfter: exportReqCount() });

    // T-99.4 W2-03：确认弹窗缺口仅对真实主张/证据提供跳转，且可返回导出确认
    await click('#btnCloudExport');
    await waitFor("!document.getElementById('exportConfirmModal').hidden", 'w203 confirm reopen', 3000);
    const w203Gap = await evaluate(`(() => { const claimIds = Array.from(document.querySelectorAll('#claimsList .claim-item[data-claim-id]')).map((x) => x.getAttribute('data-claim-id')); const links = Array.from(document.querySelectorAll('#exportConfirmGaps [data-chain-gap-claim]')).map((b) => ({ id: b.getAttribute('data-chain-gap-claim'), text: b.textContent.trim(), ev: b.getAttribute('data-chain-gap-evidence') || '' })); const gaps = document.querySelectorAll('#exportConfirmGaps [data-gap-id]').length; const exp = document.querySelectorAll('#exportConfirmGaps [data-chain-export]').length; return { claimIds, links, gaps, exp, allReal: links.length > 0 && links.every((l) => claimIds.includes(l.id)), text: links.map((l) => l.text) }; })()`);
    await evaluate("(() => { const b = document.querySelector('#exportConfirmGaps [data-chain-gap-claim]'); if (b) b.focus(); b && b.click(); return true; })()");
    await sleep(240);
    const w203GapJump = await evaluate(`(() => { const a = document.activeElement; const back = document.getElementById('wbCrosslinkBack'); const c = document.querySelector('#claimsList .claim-item.is-crosslink-target'); return { modalHidden: document.getElementById('exportConfirmModal').hidden, appInert: document.getElementById('app').hasAttribute('inert'), focusClaim: Boolean(c && a === c), backHidden: back.hidden, backText: back.textContent, backBtn: (back.querySelector('[data-crosslink-back]') || {}).textContent, storage: [localStorage.length, sessionStorage.length] }; })()`);
    await evaluate("(() => { const b = document.querySelector('#wbCrosslinkBack [data-crosslink-back]'); if (b) b.click(); return true; })()");
    await sleep(220);
    const w203GapBack = await evaluate("(() => ({ modalHidden: document.getElementById('exportConfirmModal').hidden, appInert: document.getElementById('app').hasAttribute('inert'), cancelFocus: document.activeElement && document.activeElement.id }))()");
    await evaluate("(() => { const b = document.getElementById('btnExportConfirmCancel'); if (b) b.click(); return true; })()");
    await sleep(160);
    check('cloud-w203-confirm-gap-links-real-and-return', Boolean(
      w203Gap.links.length >= 1 && w203Gap.allReal && w203Gap.exp === w203Gap.gaps &&
      (w203Gap.text.includes('查看主张') || w203Gap.text.includes('查看证据')) &&
      w203GapJump.modalHidden && !w203GapJump.appInert && w203GapJump.focusClaim && !w203GapJump.backHidden && w203GapJump.backBtn === '返回导出' && w203GapJump.storage[0] === 0 && w203GapJump.storage[1] === 0 &&
      !w203GapBack.modalHidden && w203GapBack.appInert
    ), { w203Gap, w203GapJump, w203GapBack });

    // T-92 AC-03：确认后加载态 + 单次请求；成功后产物页签自动打开
    await click('#btnCloudExport');
    await waitFor("!document.getElementById('exportConfirmModal').hidden", 'export confirm modal reopen', 3000);
    const reqBeforeExport = exportReqCount();
    await evaluate("(() => { const ok = document.getElementById('btnExportConfirmOk'); ok.click(); document.getElementById('btnCloudExport').click(); document.getElementById('btnCloudExport').click(); ok.click(); return true; })()");
    const loadingT92 = await evaluate("(() => ({ modalHidden: document.getElementById('exportConfirmModal').hidden, btnDisabled: document.getElementById('btnCloudExport').disabled, ariaBusy: document.getElementById('exportSection').getAttribute('aria-busy'), msg: document.getElementById('exportMessage').textContent }))()");
    await waitFor("document.querySelectorAll('#exportFiles .export-file').length === 3", 'export files UI', 15000);
    const expInfo = await evaluate(`(() => ({ files: Array.from(document.querySelectorAll('#exportFiles .ef-name')).map((x) => x.textContent), msg: document.getElementById('exportMessage').textContent, exportGapsCount: document.getElementById('exportGaps').getAttribute('data-gap-count'), streamGapsCount: document.getElementById('unresolvedGaps').getAttribute('data-gap-count'), wbOpen: document.getElementById('app').classList.contains('wb-open'), artifactsSel: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), artifactsCount: document.getElementById('wbArtifactsCount').textContent, ariaBusy: document.getElementById('exportSection').getAttribute('aria-busy'), btnDisabled: document.getElementById('btnCloudExport').disabled, announcer: document.getElementById('announcer').textContent, focusId: document.activeElement && document.activeElement.id, focusIsBody: document.activeElement === document.body || document.activeElement === document.documentElement }))()`);
    check('cloud-t92-export-loading-single-request',
      loadingT92.modalHidden && loadingT92.btnDisabled && loadingT92.ariaBusy === 'true' && loadingT92.msg === '正在导出并复核…' &&
      expInfo.ariaBusy === 'false' && expInfo.btnDisabled === false && expInfo.msg.startsWith('导出完成：') && expInfo.msg.includes('未解决缺口 3 项') &&
      expInfo.announcer.includes('导出完成，已在产物页签显示 3 个文件') && expInfo.focusId === 'btnCloudExport' && expInfo.focusIsBody === false && exportReqCount() === reqBeforeExport + 1,
      { loadingT92, expInfo, reqBeforeExport, reqAfter: exportReqCount() });
    check('export-three-files-and-gaps-same-count', expInfo.files.length === 3 && expInfo.files.includes('research-dossier.md') && expInfo.files.includes('run-bundle.json') && expInfo.files.includes('cloud-supplement.json') && expInfo.msg.includes('导出完成') && expInfo.msg.includes('未解决缺口') && expInfo.exportGapsCount === expInfo.streamGapsCount && expInfo.wbOpen && expInfo.artifactsSel === 'true' && expInfo.artifactsCount === '3', expInfo);

    // T-92 AC-04/07/08：完整 64 位哈希 / 时间大小字符数 / 上次导出摘要 / 空态隐藏
    const cardsT92 = await evaluate(`(() => { const fmt = (iso) => { const d = new Date(iso); const p = (n) => n < 10 ? '0' + n : String(n); return d.getFullYear() + '/' + p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); }; const bar = document.getElementById('exportSummaryBar'); const exportedAt = bar.getAttribute('data-exported-at'); const cards = Array.from(document.querySelectorAll('#exportFiles .export-file')).map((c) => ({ name: c.querySelector('.ef-name').textContent, facts: c.querySelector('.ef-facts').textContent, hash: c.querySelector('.ef-hash').textContent, text: c.textContent, previews: Array.from(c.querySelectorAll('[data-preview-file]')).map((b) => b.getAttribute('data-preview-file')), copy: Array.from(c.querySelectorAll('[data-copy-hash]')).map((b) => b.getAttribute('data-copy-hash')), downloads: Array.from(c.querySelectorAll('[data-download-file]')).map((b) => b.textContent) })); return { exportedAt, fmt: fmt(exportedAt), cards, summaryHidden: bar.hidden, summaryText: bar.textContent, summaryGap: bar.getAttribute('data-gap-count'), summaryFiles: bar.getAttribute('data-file-count'), exportGaps: document.getElementById('exportGaps').getAttribute('data-gap-count'), msg: document.getElementById('exportMessage').textContent, filesText: document.getElementById('exportFiles').textContent, hintHidden: document.getElementById('artifactsEmptyHint').hidden, count: document.getElementById('wbArtifactsCount').textContent, storage: [localStorage.length, sessionStorage.length] }; })()`);
    check('cloud-t92-cards-complete-meta',
      cardsT92.cards.length === 3 && cardsT92.cards.map((c) => c.name).join(',') === 'research-dossier.md,run-bundle.json,cloud-supplement.json' &&
      cardsT92.cards.every((c) => /^SHA-256 [0-9a-f]{64}$/.test(c.hash) && c.text.includes(c.hash.slice(8)) && c.facts.includes('导出时间 ' + cardsT92.fmt) && /大小 [\d,]+ B/.test(c.facts) && /字符数 [\d,]+ 字符/.test(c.facts) && c.copy.length === 1 && c.downloads.length === 1 && c.downloads[0].startsWith('下载 ')) &&
      cardsT92.cards[0].previews.join(',') === 'research-dossier.md' && cardsT92.cards[1].previews.length === 0 && cardsT92.cards[2].previews.length === 0,
      cardsT92);
    await captureShot('cloud-1440-artifacts-cards.png');
    const msgGapMatch = (cardsT92.msg.match(/未解决缺口 (\d+) 项/) || [])[1];
    check('cloud-t92-summary-and-empty-state',
      !cardsT92.summaryHidden && cardsT92.summaryText.startsWith('上次导出：' + cardsT92.fmt + ' · 3 个文件 · 未解决缺口 ') &&
      cardsT92.summaryGap === cardsT92.exportGaps && cardsT92.summaryGap === msgGapMatch && cardsT92.summaryFiles === '3' &&
      !cardsT92.summaryText.includes('含降级说明') && !cardsT92.filesText.includes('上次导出') &&
      cardsT92.hintHidden && cardsT92.count === '3' && cardsT92.storage[0] === 0 && cardsT92.storage[1] === 0,
      { summaryText: cardsT92.summaryText, summaryGap: cardsT92.summaryGap, exportGaps: cardsT92.exportGaps, msgGapMatch, hintHidden: cardsT92.hintHidden, count: cardsT92.count, storage: cardsT92.storage });

    // T-92 AC-05：复制哈希成功（2s 恢复）与失败回退
    await evaluate("(() => { window.__copied = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } }, configurable: true }); const b = document.querySelector('#exportFiles .export-file [data-copy-hash]'); b.focus(); b.click(); return true; })()");
    await waitFor("document.querySelector('#exportFiles .export-file [data-copy-hash]').textContent === '已复制'", 'copy hash success', 3000);
    const copyOk = await evaluate("(() => { const card = document.querySelector('#exportFiles .export-file'); const b = card.querySelector('[data-copy-hash]'); const sha = card.querySelector('.ef-hash').textContent.replace(/^SHA-256 /, ''); return { copied: window.__copied, sha, text: b.textContent, focus: document.activeElement === b, announcer: document.getElementById('announcer').textContent, name: card.querySelector('.ef-name').textContent }; })()");
    await sleep(2150);
    const copyReset = await evaluate("document.querySelector('#exportFiles .export-file [data-copy-hash]').textContent");
    await evaluate("(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true }); const cards = document.querySelectorAll('#exportFiles .export-file'); const b = cards[1].querySelector('[data-copy-hash]'); b.focus(); b.click(); return true; })()");
    await waitFor("document.querySelectorAll('#exportFiles .export-file')[1].querySelector('[data-copy-hash]').textContent === '复制失败'", 'copy hash failure', 3000);
    const copyFail = await evaluate("(() => { const card = document.querySelectorAll('#exportFiles .export-file')[1]; const b = card.querySelector('[data-copy-hash]'); const err = card.querySelector('.ef-copy-error'); const ta = card.querySelector('.ef-copy-fallback'); return { text: b.textContent, errText: err ? err.textContent : '', role: err ? err.getAttribute('role') : null, taValue: ta ? ta.value : '', sha: card.querySelector('.ef-hash').textContent.replace(/^SHA-256 /, ''), focusKept: document.activeElement === b, announcer: document.getElementById('announcer').textContent, copiedMark: card.textContent.includes('已复制') }; })()");
    check('cloud-t92-copy-hash-success-failure',
      copyOk.copied === copyOk.sha && /^[0-9a-f]{64}$/.test(copyOk.sha) && copyOk.text === '已复制' && copyOk.focus && copyOk.announcer.includes('已复制 ' + copyOk.name + ' 的 SHA-256 哈希') &&
      copyReset === '复制哈希' &&
      copyFail.text === '复制失败' && copyFail.errText.includes('复制失败，请手动选择上方哈希复制') && copyFail.role === 'status' && copyFail.taValue === copyFail.sha && copyFail.sha.length === 64 && copyFail.focusKept && !copyFail.copiedMark && copyFail.announcer.includes('复制失败'),
      { copyOk, copyReset, copyFail: { ...copyFail, taValue: copyFail.taValue.slice(0, 12) + '…' } });

    // T-92 AC-06：Markdown 原文预览（textContent / 纯文本 / 焦点 / 无请求 / tab 与滚动不变）
    const panelBeforePreview = await evaluate("(() => ({ scrollTop: document.getElementById('wbPanel').scrollTop, tab: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), reqs: 0 }))()");
    const reqBeforePreview = requestUrls.length;
    await evaluate("(() => { const b = document.querySelector('#exportFiles [data-preview-file]'); b.focus(); b.click(); return true; })()");
    await waitFor("!document.getElementById('exportPreviewModal').hidden", 'export preview modal', 3000);
    await sleep(60);
    await captureShot('cloud-1440-markdown-preview.png');
    const previewInfo = await evaluate(`(() => { const m = document.getElementById('exportPreviewModal'); const dlg = m.querySelector('[role="dialog"]'); const pre = document.getElementById('exportPreviewText'); const meta = document.getElementById('exportPreviewMeta').textContent; const charsMatch = meta.match(/共 ([0-9,]+) 字符/); return { role: dlg.getAttribute('role'), ariaModal: dlg.getAttribute('aria-modal'), labelled: dlg.getAttribute('aria-labelledby'), described: dlg.getAttribute('aria-describedby'), title: document.getElementById('exportPreviewTitle').textContent, meta, charsOk: Boolean(charsMatch), metaLen: charsMatch ? Number(charsMatch[1].replace(/,/g, '')) : -1, preLen: pre.textContent.length, childCount: pre.children.length, blocked: pre.querySelectorAll('a,script,iframe,img,link,style').length, text: pre.textContent, appInert: document.getElementById('app').hasAttribute('inert'), appHidden: document.getElementById('app').getAttribute('aria-hidden'), focus: document.activeElement && document.activeElement.id, truncHidden: document.getElementById('exportPreviewTruncNote').hidden, tab: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), scrollTop: document.getElementById('wbPanel').scrollTop, titleAttr: pre.getAttribute('aria-label') }; })()`);
    await pressKey('Escape');
    await sleep(140);
    const previewEsc = await evaluate("(() => ({ hidden: document.getElementById('exportPreviewModal').hidden, appInert: document.getElementById('app').hasAttribute('inert'), focusIsPreviewBtn: Boolean(document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-preview-file') === 'research-dossier.md'), tab: document.getElementById('wbTabArtifacts').getAttribute('aria-selected'), scrollTop: document.getElementById('wbPanel').scrollTop }))()");
    check('cloud-t92-preview-modal-focus-plaintext',
      previewInfo.role === 'dialog' && previewInfo.ariaModal === 'true' && previewInfo.labelled === 'exportPreviewTitle' && previewInfo.described === 'exportPreviewMeta' &&
      previewInfo.title === 'Markdown 原文预览（只读）' && previewInfo.meta.startsWith('research-dossier.md · 共 ') && previewInfo.meta.includes('纯文本显示：不执行 HTML，不加载外部链接、图片或字体。') &&
      previewInfo.charsOk && previewInfo.preLen === previewInfo.metaLen && previewInfo.childCount === 0 && previewInfo.blocked === 0 && previewInfo.text.length > 100 &&
      previewInfo.truncHidden === true && previewInfo.appInert && previewInfo.appHidden === 'true' && previewInfo.focus === 'exportPreviewText' && previewInfo.titleAttr.includes('Markdown 原文预览：research-dossier.md（只读）') &&
      previewInfo.tab === 'true' && previewInfo.scrollTop === panelBeforePreview.scrollTop &&
      previewEsc.hidden && !previewEsc.appInert && previewEsc.focusIsPreviewBtn && previewEsc.tab === 'true' && previewEsc.scrollTop === panelBeforePreview.scrollTop &&
      requestUrls.length === reqBeforePreview,
      { previewInfo: { ...previewInfo, text: previewInfo.text.slice(0, 80) + '…', meta: previewInfo.meta.slice(0, 120) }, previewEsc, panelBeforePreview, reqDelta: requestUrls.length - reqBeforePreview });

    check('cloud-w202-preview-matches-export', Boolean(
      w202Preview && w202Preview.hashes.length === 3 &&
      w202Preview.preText === previewInfo.text && w202Preview.preLen === previewInfo.preLen &&
      w202Preview.hashes.every((h) => { const sha = (h.val.match(/^SHA-256 ([0-9a-f]{64})/) || [])[1]; const card = cardsT92.cards.find((c) => c.name === h.name); return Boolean(sha && card && card.hash === 'SHA-256 ' + sha); })
    ), { previewLen: w202Preview.preLen, exportLen: previewInfo.preLen, hashes: w202Preview.hashes.map((h) => ({ name: h.name, sha: (h.val.match(/^SHA-256 ([0-9a-f]{64})/) || [])[1] })), cards: cardsT92.cards.map((c) => ({ name: c.name, hash: c.hash })) });

    // T-92 AC-09：只读回放记录 + 详情；AC-10：定位 trace/evidence/claims（保留 T-90 筛选）
    await captureShot('cloud-1440-artifacts-replay.png');
    const replayInfo = await evaluate(`(() => { const b = document.getElementById('wbReplayBox'); const toggle = b.querySelector('[data-wb-replay-toggle]'); return { hidden: b.hidden, title: b.querySelector('.wbr-title') ? b.querySelector('.wbr-title').textContent : '', chip: b.querySelector('.chip') ? b.querySelector('.chip').textContent : '', summary: b.querySelector('.wbr-summary') ? b.querySelector('.wbr-summary').textContent : '', desc: b.querySelector('.wbr-desc') ? b.querySelector('.wbr-desc').textContent : '', toggleText: toggle ? toggle.textContent : '', expanded: toggle ? toggle.getAttribute('aria-expanded') : null, detail: Boolean(document.getElementById('wbReplayDetail')), locators: Array.from(b.querySelectorAll('[data-replay-locate]')).map((x) => x.getAttribute('data-replay-locate')), hasRerun: Boolean(b.querySelector('[data-replay]')), progress: /正在回放/.test(b.textContent) }; })()`);
    await evaluate("(() => { const t = document.querySelector('#wbReplayBox [data-wb-replay-toggle]'); t.focus(); t.click(); return true; })()");
    await sleep(120);
    await captureShot('cloud-1440-replay-detail.png');
    const replayDetail = await evaluate("(() => { const t = document.querySelector('#wbReplayBox [data-wb-replay-toggle]'); const d = document.getElementById('wbReplayDetail'); return { expanded: t.getAttribute('aria-expanded'), text: d ? d.textContent : '', focus: document.activeElement === t, toggleText: t.textContent, id: d ? d.id : null }; })()");
    check('cloud-t92-replay-box-readonly-detail',
      !replayInfo.hidden && replayInfo.title === '回放记录（只读）' && replayInfo.chip === '回放一致' &&
      /对比产物 \d+ · 事件 \d+ · 主张 \d+ · 发现 \d+ · 决定 \d+ · 检查点 \d+/.test(replayInfo.summary) &&
      replayInfo.desc.includes('只读') && replayInfo.desc.includes('不会修改当前运行') &&
      replayInfo.locators.join(',') === 'trace,evidence,claims' && !replayInfo.hasRerun && !replayInfo.progress &&
      replayInfo.toggleText === '查看回放详情' && replayInfo.expanded === 'false' && !replayInfo.detail &&
      replayDetail.expanded === 'true' && replayDetail.id === 'wbReplayDetail' && replayDetail.toggleText === '收起回放详情' && replayDetail.focus &&
      replayDetail.text.includes('运行 ID：') && replayDetail.text.includes('完成时间：') && replayDetail.text.includes('引擎版本：') && replayDetail.text.includes('回放模式：同环境确定性回放') && replayDetail.text.includes('回放说明：') && replayDetail.text.includes('未发现差异'),
      { replayInfo, replayDetail: { ...replayDetail, text: replayDetail.text.slice(0, 260) } });

    // T-99.4 W2-04：真实事件时间线 + [ / ] 上/下一个目标（trace→evidence→claims→evidence），高亮/焦点/返回一致、不写 storage
    const w204 = await evaluate(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const press = (key) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      const tl = document.getElementById('wbReplayTimeline');
      const items = tl ? Array.from(tl.querySelectorAll('[data-replay-seq]')) : [];
      const cnt = document.querySelectorAll('#streamLog .line[data-seq]').length;
      const snap = { count: items.length, traceCnt: cnt, seqsOk: items.length > 0 && items.every((x) => Number.isInteger(Number(x.getAttribute('data-replay-seq'))) && x.textContent.trim().length > 0), firstSeq: items[0] ? items[0].getAttribute('data-replay-seq') : null };
      press(']'); await sleep(240);
      const t1 = { ann: document.getElementById('announcer').textContent, activeIsLine: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('line')), activeSeq: document.activeElement ? document.activeElement.getAttribute('data-seq') : null, hlLine: document.querySelectorAll('#streamLog .line.is-crosslink-target').length, tab: document.querySelector('[data-wb-tab][aria-selected="true"]').getAttribute('data-wb-tab') };
      press(']'); await sleep(240);
      const t2 = { ann: document.getElementById('announcer').textContent, activeIsCard: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('evidence-card')), hlCard: document.querySelectorAll('#sourcesList .evidence-card.is-crosslink-target').length, tab: document.querySelector('[data-wb-tab][aria-selected="true"]').getAttribute('data-wb-tab'), backText: document.getElementById('wbCrosslinkBack').textContent };
      press(']'); await sleep(240);
      const t3 = { ann: document.getElementById('announcer').textContent, activeIsClaim: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('claim-item')), hlClaim: document.querySelectorAll('#claimsList .claim-item.is-crosslink-target').length };
      press('['); await sleep(240);
      const t4 = { ann: document.getElementById('announcer').textContent, activeIsCard: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('evidence-card')), hlCard: document.querySelectorAll('#sourcesList .evidence-card.is-crosslink-target').length };
      const storage = [localStorage.length, sessionStorage.length];
      const inputGuard = (() => { const inp = document.createElement('input'); inp.id = 'w204tmp'; document.body.appendChild(inp); inp.focus(); const annBefore = document.getElementById('announcer').textContent; inp.dispatchEvent(new KeyboardEvent('keydown', { key: ']', bubbles: true, cancelable: true })); const same = document.activeElement === inp && document.getElementById('announcer').textContent === annBefore; inp.remove(); return same; })();
      document.getElementById('wbTabArtifacts').click(); await sleep(100);
      return { snap, t1, t2, t3, t4, storage, inputGuard };
    })()`);
    check('cloud-w204-replay-timeline-bracket-targets', Boolean(
      w204.snap.count > 0 && w204.snap.count === w204.snap.traceCnt && w204.snap.seqsOk &&
      /第 1 \/ 3 个回放目标/.test(w204.t1.ann) && w204.t1.activeIsLine && w204.t1.hlLine >= 1 && w204.t1.tab === 'trace' &&
      /第 2 \/ 3 个回放目标/.test(w204.t2.ann) && w204.t2.activeIsCard && w204.t2.hlCard >= 1 && w204.t2.tab === 'evidence' && w204.t2.backText.includes('来自回放') &&
      /第 3 \/ 3 个回放目标/.test(w204.t3.ann) && w204.t3.activeIsClaim && w204.t3.hlClaim >= 1 &&
      /第 2 \/ 3 个回放目标/.test(w204.t4.ann) && w204.t4.activeIsCard && w204.t4.hlCard >= 1 &&
      w204.storage[0] === 0 && w204.storage[1] === 0 && w204.inputGuard === true
    ), w204);

    await evaluate("document.querySelector('#wbReplayBox [data-replay-locate=\"trace\"]').click(); true");
    await sleep(160);
    const locTrace = await evaluate("(() => ({ traceSel: document.getElementById('wbTabTrace').getAttribute('aria-selected'), traceTi: document.getElementById('wbTabTrace').getAttribute('tabindex'), panelLabel: document.getElementById('wbPanel').getAttribute('aria-labelledby'), paneHidden: document.getElementById('wbPaneTrace').hidden, scrollTop: document.getElementById('wbPanel').scrollTop, focus: document.activeElement && document.activeElement.id, announcer: document.getElementById('announcer').textContent }))()");
    await evaluate("document.getElementById('wbTabArtifacts').click(); true");
    await sleep(140);
    await evaluate("(() => { const s = document.getElementById('evSearch'); s.value = 'doi'; s.dispatchEvent(new Event('input', { bubbles: true })); return true; })()");
    await sleep(140);
    const searchBeforeLoc = await evaluate("(() => ({ val: document.getElementById('evSearch').value, count: document.getElementById('evFilterCount').textContent }))()");
    await evaluate("document.querySelector('#wbReplayBox [data-replay-locate=\"evidence\"]').click(); true");
    await sleep(160);
    const locEvidence = await evaluate("(() => ({ evSel: document.getElementById('wbTabEvidence').getAttribute('aria-selected'), evTi: document.getElementById('wbTabEvidence').getAttribute('tabindex'), search: document.getElementById('evSearch').value, count: document.getElementById('evFilterCount').textContent, focus: document.activeElement && document.activeElement.id, announcer: document.getElementById('announcer').textContent, paneHidden: document.getElementById('wbPaneEvidence').hidden }))()");
    await evaluate("document.getElementById('evFilterReset').click(); true");
    await sleep(120);
    await evaluate("document.getElementById('wbTabArtifacts').click(); true");
    await sleep(140);
    await evaluate("window.scrollTo(0,0); document.getElementById('main').scrollTop = 0; true");
    await evaluate("document.querySelector('#wbReplayBox [data-replay-locate=\"claims\"]').click(); true");
    await sleep(180);
    const locClaims = await evaluate("(() => { const first = document.querySelector('#claimsList .claim-item'); const main = document.getElementById('main'); const gc = document.getElementById('gateClaims'); const fold = document.querySelector('[data-gate-fold=\"claim\"]'); return { foldOpen: fold ? fold.open : null, focusIsClaim: Boolean(first && document.activeElement === first), ti: first ? first.getAttribute('tabindex') : null, mainScroll: main.scrollTop, mainTop: Math.round(main.getBoundingClientRect().top), gateTop: Math.round(gc.getBoundingClientRect().top), announcer: document.getElementById('announcer').textContent, wbOpen: document.getElementById('app').classList.contains('wb-open'), focusTag: document.activeElement && document.activeElement.className }; })()");
    check('cloud-t92-locators-trace-evidence-claims',
      locTrace.traceSel === 'true' && locTrace.traceTi === '0' && locTrace.panelLabel === 'wbTabTrace' && locTrace.paneHidden === false && locTrace.scrollTop === 0 && locTrace.focus === 'wbTabTrace' && locTrace.announcer.includes('已定位到运行轨迹') &&
      locEvidence.evSel === 'true' && locEvidence.evTi === '0' && locEvidence.paneHidden === false && locEvidence.search === 'doi' && locEvidence.count === searchBeforeLoc.count && locEvidence.count !== '显示 0 / 0 张' && locEvidence.focus === 'wbTabEvidence' && locEvidence.announcer.includes('已定位到证据卡（') &&
      locClaims.foldOpen === true && locClaims.focusIsClaim === true && locClaims.ti === '-1' && locClaims.mainScroll >= 0 && locClaims.announcer.includes('已定位到主张列表（') && locClaims.wbOpen === true && locClaims.focusTag !== '',
      { locTrace, searchBeforeLoc, locEvidence, locClaims });

    await evaluate("document.getElementById('wbTabArtifacts').click(); true");
    await sleep(160);

    // T-92 AC-27：320 产物抽屉完整哈希折行 / 触控 ≥40 / 无横向溢出；随后回到 1440 三栏
    await setViewport(320, 640); await sleep(200);
    await evaluate("(() => { const b = document.getElementById('btnWbToggle'); b.focus(); b.click(); return true; })()");
    await sleep(220);
    const w320T92 = await evaluate(`(() => { const cards = Array.from(document.querySelectorAll('#exportFiles .export-file')); const bad = cards.filter((c) => c.scrollWidth > c.clientWidth + 1 || Array.from(c.querySelectorAll('.ef-hash,.ef-facts')).some((x) => x.scrollWidth > x.clientWidth + 1)); const btns = Array.from(document.querySelectorAll('#exportFiles .ef-actions .btn')); return { open: document.getElementById('workbench').classList.contains('open'), wbW: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), cards: cards.length, bad: bad.length, hashes: cards.map((c) => c.querySelector('.ef-hash').textContent), btnHeights: btns.map((b) => Math.round(b.getBoundingClientRect().height)), over: document.documentElement.scrollWidth - window.innerWidth }; })()`);
    check('cloud-t92-320-artifacts-wrap',
      w320T92.open && w320T92.cards === 3 && w320T92.bad === 0 && w320T92.hashes.every((h) => /^SHA-256 [0-9a-f]{64}$/.test(h)) && w320T92.btnHeights.length === 7 && w320T92.btnHeights.every((h) => h >= 40) && w320T92.over <= 0, w320T92);
    await captureShot('cloud-320-artifacts.png');
    await evaluate("document.querySelector('#btnWbClose').click(); true");
    await sleep(150);
    await setViewport(1440, 900); await sleep(200);
    await evaluate("(() => { const app = document.getElementById('app'); if (!app.classList.contains('wb-open')) document.getElementById('btnWbToggle').click(); const tab = document.getElementById('wbTabArtifacts'); if (tab) tab.click(); return true; })()");
    await sleep(220);
    // 无外部请求 & 无 console/page errors（主流程）
    const phaseRequests = requestUrls.slice(reqStart);
    const allowedMain = activeMain.base;
    const externalMain = phaseRequests.filter((u) => u.startsWith('http') && !u.startsWith(allowedMain));
    check('main-zero-external-requests', externalMain.length === 0, externalMain);
    check('main-zero-console-errors-and-exceptions', consoleErrors.length === 0 && pageExceptions.length === 0, { consoleErrors, pageExceptions });

    // T-91 规格对齐：done 徽标/副标题；新运行复位宽度与页签并关闭工作台
    const doneMeta = await evaluate("(() => ({ badgeHidden: document.getElementById('wbBadge').hidden, badgeText: document.getElementById('wbBadge').textContent, aria: document.getElementById('btnWbToggle').getAttribute('aria-label'), sub: document.getElementById('wbSub').textContent, artSel: document.getElementById('wbTabArtifacts').getAttribute('aria-selected') }))()");
    check('cloud-t91-done-badge-subtitle',
      doneMeta.badgeHidden === true && doneMeta.badgeText === '' && doneMeta.aria === null && doneMeta.sub === '档案已生成' && doneMeta.artSel === 'true', doneMeta);
    await evaluate("document.getElementById('wbResizer').focus(); true");
    await keyTap('ArrowRight', 'ArrowRight', 39, 8);
    const beforeNewRun = await evaluate("(() => ({ width: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), tab: document.getElementById('wbTabArtifacts').getAttribute('aria-selected') }))()");
    await evaluate("(() => { const b = document.getElementById('btnNewRun'); b.click(); return true; })()");
    await sleep(240);
    const afterNewRunEntry = await evaluate("(() => ({ entryVisible: !document.getElementById('entryView').hidden, wbOpen: document.getElementById('app').classList.contains('wb-open'), now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), tabsTi: Array.from(document.querySelectorAll('[data-wb-tab]')).map((t) => t.getAttribute('tabindex')).join(',') }))()");
    await evaluate("(() => { const b = document.getElementById('btnPrimaryAction'); b.click(); return true; })()");
    await waitFor("!document.getElementById('workspaceView').hidden && document.getElementById('stepList').children.length === 8", 'workspace visible after new run', 5000);
    await evaluate("(() => { const b = document.getElementById('btnWbToggle'); b.focus(); b.click(); return true; })()");
    await sleep(180);
    const afterNewRun = await evaluate("(() => ({ open: document.getElementById('app').classList.contains('wb-open'), width: +document.getElementById('workbench').getBoundingClientRect().width.toFixed(1), now: document.getElementById('wbResizer').getAttribute('aria-valuenow'), evSel: document.getElementById('wbTabEvidence').getAttribute('aria-selected'), trSel: document.getElementById('wbTabTrace').getAttribute('aria-selected'), evPane: !document.getElementById('wbPaneEvidence').hidden, evTi: document.getElementById('wbTabEvidence').getAttribute('tabindex') }))()");
    await evaluate("document.querySelector('#btnWbClose').click(); true");
    await sleep(140);
    check('cloud-t91-new-run-resets-tab-width',
      beforeNewRun.width === 396 && beforeNewRun.now === '396' && beforeNewRun.tab === 'true' &&
      afterNewRunEntry.entryVisible && !afterNewRunEntry.wbOpen && afterNewRunEntry.now === '348' && afterNewRunEntry.tabsTi === '-1,-1,-1,-1' &&
      afterNewRun.open && afterNewRun.width === 348 && afterNewRun.now === '348' && afterNewRun.evSel === 'true' && afterNewRun.trSel === 'false' && afterNewRun.evPane && afterNewRun.evTi === '0',
      { beforeNewRun, afterNewRunEntry, afterNewRun });

    // T-101：主流程多模块交互后惰性初始化仍只发生一次，无重复面板/帮助节点，不写 storage
    const lazyAfterMain = await evaluate(`(() => ({ ready: window.__cloudLazyReady === true, loads: window.__cloudLazyLoads, paletteCount: document.querySelectorAll('#cloudPalette').length, helpCount: document.querySelectorAll('#cloudHelp').length, storage: [localStorage.length, sessionStorage.length] }))()`);
    check('t101-cloud-lazy-once-after-flow', lazyAfterMain.ready && lazyAfterMain.loads === 1 && lazyAfterMain.paletteCount === 1 && lazyAfterMain.helpCount === 1 && lazyAfterMain.storage[0] === 0 && lazyAfterMain.storage[1] === 0, lazyAfterMain);

    // ================= 2) 降级卡 1：无 Key / 校验失败 =================
    const noKey = await startApp({ env: { LLM_KEY: '' }, fetchImpl: makeFetch({}) });
    appsToClose.push(noKey);
    await navigate(noKey.base);
    await waitFor("document.getElementById('keyStatusChip').textContent.includes('未配置 Key')", 'no key entry', 6000);
    const entryNoKey = await pageSnapshot();
    check('degrade-no-key-entry-state', entryNoKey.keyChip === '未配置 Key' && entryNoKey.primary === '配置模型 Key' && !entryNoKey.quotaRuns.includes('--'), entryNoKey);
    await click('#btnPrimaryAction');
    await waitFor("!document.getElementById('keyModal').hidden", 'no-key modal open', 3000);
    await setInput('#keyInput', 'not-a-real-key');
    await click('#btnKeySave');
    await waitFor("!document.getElementById('keyError').hidden", 'key error shown', 5000);
    const noKeyErr = await evaluate(`(() => ({ error: document.getElementById('keyError').textContent, role: document.getElementById('keyError').getAttribute('role'), invalid: document.getElementById('keyInput').getAttribute('aria-invalid'), active: document.activeElement && document.activeElement.id, modalOpen: !document.getElementById('keyModal').hidden }))()`);
    check('degrade-no-key-modal-validation-error', noKeyErr.error === '服务端尚未配置可用的模型 Key；请由服务端设置后重试。' && noKeyErr.role === 'alert' && noKeyErr.invalid === 'true' && noKeyErr.active === 'keyInput' && noKeyErr.modalOpen, noKeyErr);
    await click('#btnKeyCancel');
    await waitFor("document.getElementById('entryDegrade') && document.querySelector('#entryDegrade [data-degrade-id=\"degrade-no-key-entry\"]')", 'entry no-key degradation card', 3000);
    const card1 = await evaluate(`(() => { const c = document.querySelector('#entryDegrade [data-degrade-id="degrade-no-key-entry"]'); return { title: c.querySelector('.dc-title').textContent, role: c.getAttribute('role'), text: c.textContent, exits: Array.from(c.querySelectorAll('.dc-exits button, .dc-exits a')).map((x) => x.textContent), tech: c.querySelector('details') ? c.querySelector('details').textContent : '' }; })()`);
    check('degrade-card-no-key-entry', card1.title === '未配置模型 Key' && card1.role === 'alert' && card1.exits.length >= 2 && card1.exits.includes('配置模型 Key') && card1.exits.includes('重试') && card1.tech.includes('技术详情') && !card1.exits.some((x) => x.includes('离线')), card1);

    // ================= 3) 降级卡 2：检索为空 =================
    const emptyApp = await startApp({ env: { CLOUD_DEGRADE_TO_DEMO: '0', CLOUD_STEP_DELAY_MS: '0' }, fetchImpl: makeFetch({ retrieval: 'empty' }) });
    appsToClose.push(emptyApp);
    await navigate(emptyApp.base);
    await waitFor("document.getElementById('keyStatusChip').textContent.includes('已配置')", 'empty app configured', 6000);
    await startRunFromUi('检索为空测试问题');
    await waitFor("document.querySelector('#streamDegrade [data-degrade-id=\"degrade-retrieval-empty\"]')", 'retrieval empty card', 15000);
    const card2 = await evaluate(`(() => { const c = document.querySelector('#streamDegrade [data-degrade-id="degrade-retrieval-empty"]'); const h = c.querySelector('.dc-title'); return { title: h.textContent, role: c.getAttribute('role'), active: document.activeElement && document.activeElement.id, headingId: h.id, focusTab: h.getAttribute('tabindex'), exits: Array.from(c.querySelectorAll('.dc-exits button, .dc-exits a')).map((x) => ({ text: x.textContent, disabled: !!x.disabled })), tech: c.querySelector('details') ? c.querySelector('details').textContent : '', status: document.getElementById('cloudStatus').textContent, sources: document.querySelectorAll('#sourcesList .evidence-card').length, announcer: document.getElementById('announcer').textContent }; })()`);
    check('degrade-card-retrieval-empty', card2.title === '未检索到可核验来源' && card2.role === 'alert' && card2.active === 'degrade-retrieval-empty-title' && card2.headingId === 'degrade-retrieval-empty-title' && card2.focusTab === '-1' && card2.exits.length >= 2 && card2.exits.some((x) => x.text === '重试运行') && card2.exits.some((x) => x.text === '修改问题/检索词后重试') && card2.exits.some((x) => x.text === '导出已有证据' && x.disabled) && card2.tech.includes('技术详情') && !/成功|已完成/.test(card2.status) && card2.sources === 0 && card2.announcer.startsWith('未检索到可核验来源：') && card2.announcer.length > 12, card2);
    const t95Failed = await evaluate(`(() => {
      const rawRe = /\\b(FRAME|SCOUT|DESIGN|ANALYZE|DRAFT|REVIEW|HUMAN_GATE|FINALIZE|step_finished|gate_waiting|run_finished|untrusted|needs_evidence|cache_hit|overreach|human:anonymous)\\b/;
      const appText = (document.getElementById('app') ? document.getElementById('app').innerText : '');
      return {
        status: document.getElementById('cloudStatus').textContent,
        streamChip: document.getElementById('streamStateChip').textContent,
        phaseChip: document.getElementById('phaseChip').textContent,
        stageNow: document.getElementById('stageNow').textContent,
        latest: document.getElementById('latestEvent').textContent,
        composerHint: document.getElementById('composerHint').textContent,
        stepCls: Array.from(document.querySelectorAll('#stepList .step')).map((s) => s.className),
        stepText: Array.from(document.querySelectorAll('#stepList .step')).map((s) => s.textContent.replace(/\\s+/g, ' ').trim()),
        rawHit: (appText.match(rawRe) || []).slice(0, 6),
        progressBusy: document.getElementById('progressWrap').getAttribute('aria-busy')
      };
    })()`);
    check('cloud-t95-failed-state-consistent-and-enum-free',
      t95Failed.status === '失败' && t95Failed.streamChip === '失败' && t95Failed.phaseChip === '运行失败' &&
      t95Failed.stageNow === '运行失败：未检索到可核验来源' && t95Failed.latest === '运行失败：未检索到可核验来源' && !/尚未开始|待运行/.test(t95Failed.latest) &&
      t95Failed.composerHint.startsWith('运行失败：未检索到可核验来源') && t95Failed.stepCls.some((c) => /\bfailed\b/.test(c)) &&
      t95Failed.stepCls.filter((c) => /\bskipped\b/.test(c)).length >= 1 && !t95Failed.stepText.some((t) => t.includes('待运行')) && t95Failed.stepText.some((t) => t.includes('未运行')) &&
      t95Failed.rawHit.length === 0 && t95Failed.progressBusy === 'false', t95Failed);
    await captureShot('cloud-t95-failed-state.png');

    // ================= 4) 降级卡 3：预算耗尽 =================
    const budgetApp = await startApp({ env: { CLOUD_DAILY_LLM_BUDGET_USD: '0', CLOUD_STEP_DELAY_MS: '0' }, fetchImpl: makeFetch({}) });
    appsToClose.push(budgetApp);
    await navigate(budgetApp.base);
    await waitFor("document.getElementById('keyStatusChip').textContent.includes('已配置')", 'budget app configured', 6000);
    await startRunFromUi('预算耗尽测试问题');
    await waitFor("document.querySelector('#streamDegrade [data-degrade-id=\"degrade-budget\"]')", 'budget card', 15000);
    const card3 = await evaluate(`(() => { const c = document.querySelector('#streamDegrade [data-degrade-id="degrade-budget"]'); return { title: c.querySelector('.dc-title').textContent, role: c.getAttribute('role'), exits: Array.from(c.querySelectorAll('.dc-exits button, .dc-exits a')).map((x) => ({ text: x.textContent, disabled: !!x.disabled })), tech: c.querySelector('details') ? c.querySelector('details').textContent : '', term: document.getElementById('entryDegrade').textContent + document.getElementById('streamDegrade').textContent }; })()`);
    check('degrade-card-budget-exhausted', card3.title === '本次会话额度已用尽' && card3.role === 'alert' && card3.exits.some((x) => x.text.includes('等待重置') && x.disabled) && card3.exits.some((x) => x.text === '导出已有证据' && !x.disabled) && card3.exits.some((x) => x.text === '查看已有证据') && !card3.exits.some((x) => x.text.includes('离线')) && card3.tech.includes('技术详情'), card3);

    // ================= 5) 降级卡 4：上游 5xx =================
    const upApp = await startApp({ env: { CLOUD_STEP_DELAY_MS: '0' }, fetchImpl: makeFetch({ llm: 'fail', llmStatus: 503 }) });
    appsToClose.push(upApp);
    await navigate(upApp.base);
    await waitFor("document.getElementById('keyStatusChip').textContent.includes('已配置')", 'upstream app configured', 6000);
    await startRunFromUi('上游 5xx 测试问题');
    await waitFor("document.querySelector('#streamDegrade [data-degrade-id=\"degrade-upstream\"]')", 'upstream card', 15000);
    const card4 = await evaluate(`(() => { const c = document.querySelector('#streamDegrade [data-degrade-id="degrade-upstream"]'); return { title: c.querySelector('.dc-title').textContent, role: c.getAttribute('role'), exits: Array.from(c.querySelectorAll('.dc-exits button, .dc-exits a')).map((x) => x.textContent), tech: c.querySelector('details') ? c.querySelector('details').textContent : '', status: document.getElementById('cloudStatus').textContent }; })()`);
    check('degrade-card-upstream-5xx', card4.title === '上游服务暂时不可用（HTTP 503）' && card4.role === 'alert' && card4.exits.some((x) => x === '重试') && card4.exits.some((x) => x === '导出已有证据') && !card4.exits.some((x) => x.includes('离线')) && card4.tech.includes('技术详情') && !/成功|已完成/.test(card4.status), card4);
    const upstreamA11y = await evaluate("(() => ({ active: document.activeElement && document.activeElement.id, isCardTitle: Boolean(document.activeElement && document.activeElement.classList.contains('dc-title')), announcer: document.getElementById('announcer').textContent, status: document.getElementById('cloudStatus').textContent }))()");
    check('degrade-card-upstream-focus-heading', upstreamA11y.active === 'cloudQuestion' && !upstreamA11y.isCardTitle && upstreamA11y.announcer.includes('上游服务暂时不可用（HTTP 503）') && upstreamA11y.announcer.includes('证据与人工闸门不受影响') && upstreamA11y.status.includes('等待人工'), upstreamA11y);

    // ================= T-96 云端无障碍与性能收尾（A-04 / A-10 / A-11 / A-12 / A-13 / A-15 / A-19） =================
    const t96App = await startApp({ env: { CLOUD_STEP_DELAY_MS: '0' }, fetchImpl: makeFetch({}) });
    appsToClose.push(t96App);
    await setViewport(1440, 900);
    await navigate(t96App.base);
    await waitFor("document.getElementById('keyStatusChip').textContent.includes('已配置')", 't96 app configured', 6000);
    await waitFor("document.activeElement && document.activeElement.id === 'main'", 't96 entry focus main', 3000);
    const t96EntryFocus = await evaluate(`(() => ({ active: document.activeElement && document.activeElement.id, mainTab: document.getElementById('main').getAttribute('tabindex'), skipFirst: (() => { const a = Array.from(document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')).filter((el) => { if (el.disabled) return false; const ti = el.getAttribute('tabindex'); if (ti !== null && Number(ti) < 0) return false; if (el.closest('[hidden]') || el.closest('[inert]')) return false; const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden' && (el.getBoundingClientRect().width > 0 || el.getBoundingClientRect().height > 0); }); return a[0] ? (a[0].id || a[0].className || a[0].tagName) : null; })() }))()`);
    check('cloud-t96-entry-focus-main-a19', t96EntryFocus.active === 'main' && t96EntryFocus.mainTab === '-1' && /skip-link/.test(t96EntryFocus.skipFirst || ''), t96EntryFocus);
    await pressKey('Tab');
    await sleep(80);
    const t96FirstTab = await evaluate("document.activeElement && (document.activeElement.id || document.activeElement.tagName)");
    check('cloud-t96-first-tab-from-main', t96FirstTab === 'btnOpenKeyFromStatus', t96FirstTab);
    const t96Skip = await evaluate(`(() => { const s = document.querySelector('.skip-link'); s.focus(); s.click(); return { active: document.activeElement && document.activeElement.id, hash: location.hash }; })()`);
    check('cloud-t96-skip-link-focus-main-a13', t96Skip.active === 'main', t96Skip);

    await setViewport(320, 640);
    await sleep(180);
    const t96Status320 = await evaluate(`(() => { const c = document.getElementById('cloudStatus'); const st = getComputedStyle(c); const r = c.getBoundingClientRect(); const bad = []; for (const el of document.querySelectorAll('a[href], button, summary, [role="button"], [role="tab"], input, select, textarea')) { if (el.disabled || el.type === 'hidden') continue; if (el.closest('[inert]') || el.closest('[hidden]') || el.closest('.sr-only')) continue; const s2 = getComputedStyle(el); if (s2.display === 'none' || s2.visibility === 'hidden') continue; const b = el.getBoundingClientRect(); if (b.width === 0 && b.height === 0) continue; if (b.bottom <= 0 || b.right <= 0 || b.top >= innerHeight || b.left >= innerWidth) continue; if (b.width < 40 || b.height < 40) bad.push({ id: el.id || null, cls: String(el.className).slice(0, 32), w: Math.round(b.width), h: Math.round(b.height), text: String(el.textContent || '').trim().slice(0, 16) }); } return { display: st.display, role: c.getAttribute('role'), live: c.getAttribute('aria-live'), text: c.textContent, w: Math.round(r.width), h: Math.round(r.height), touch: bad.slice(0, 10), touchCount: bad.length }; })()`);
    check('cloud-t96-status-320-accessible-a10', t96Status320.display !== 'none' && t96Status320.role === 'status' && t96Status320.live === 'polite' && t96Status320.text.length > 0, t96Status320);
    check('cloud-t96-touch-entry-320', t96Status320.touchCount === 0, { count: t96Status320.touchCount, sample: t96Status320.touch });
    await setViewport(1440, 900);
    await sleep(160);

    await startRunFromUi('T-96 云端无障碍测试问题');
    await waitUiWaiting();
    await sleep(260);
    const t96Names = await evaluate(`(() => {
      const ctrls = Array.from(document.querySelectorAll('#app button, #app a[href], #app [role="button"], #app [role="tab"], #app summary'));
      const vis = ctrls.filter((el) => { if (el.closest('[inert]') || el.closest('[hidden]') || el.disabled) return false; const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 || r.height > 0; });
      const name = (el) => String(el.getAttribute('aria-label') || el.textContent || '').replace(/\\s+/g, ' ').trim();
      const bad = []; const good = [];
      vis.forEach((el) => { const n = name(el); if (/(?:clm|fnd|ev|run)-\\d+/.test(n)) bad.push(n.slice(0, 60)); if (/查看主张 \\d+|关联主张 \\d+|审稿发现 \\d+/.test(n)) good.push(n.slice(0, 50)); });
      return { total: vis.length, bad: bad.slice(0, 10), good: good.slice(0, 8) };
    })()`);
    check('cloud-t96-a11y-names-ordinal-a15', t96Names.total > 20 && t96Names.bad.length === 0 && t96Names.good.length > 0, t96Names);

    // A-12 抽屉播报 + 焦点回退（768 抽屉态）
    await setViewport(768, 1024);
    await sleep(260);
    const t96Drawer = await evaluate(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const sb = document.getElementById('sidebar'); const wb = document.getElementById('workbench'); const center = document.getElementById('center');
      document.getElementById('btnMobileAgents').click(); await sleep(260);
      const sideOpen = { open: sb.classList.contains('open'), focus: document.activeElement && document.activeElement.id, centerInert: center.hasAttribute('inert'), centerAria: center.getAttribute('aria-hidden'), ann: document.getElementById('announcer').textContent };
      document.getElementById('btnSideClose').click(); await sleep(260);
      const sideClosed = { open: sb.classList.contains('open'), focus: document.activeElement && document.activeElement.id, centerInert: center.hasAttribute('inert'), ann: document.getElementById('announcer').textContent };
      document.getElementById('btnWbToggle').click(); await sleep(300);
      const wbOpen = { open: wb.classList.contains('open'), focus: document.activeElement && document.activeElement.id, centerInert: center.hasAttribute('inert'), centerAria: center.getAttribute('aria-hidden'), ann: document.getElementById('announcer').textContent };
      document.getElementById('btnWbClose').click(); await sleep(300);
      const wbClosed = { open: wb.classList.contains('open'), focus: document.activeElement && document.activeElement.id, centerInert: center.hasAttribute('inert'), ann: document.getElementById('announcer').textContent };
      return { sideOpen, sideClosed, wbOpen, wbClosed };
    })()`);
    check('cloud-t96-drawer-announce-inert-a12', t96Drawer.sideOpen.open && t96Drawer.sideOpen.focus === 'btnSideClose' && t96Drawer.sideOpen.centerInert && t96Drawer.sideOpen.centerAria === 'true' && t96Drawer.sideOpen.ann.includes('已打开导航') && !t96Drawer.sideClosed.open && t96Drawer.sideClosed.focus === 'btnMobileAgents' && !t96Drawer.sideClosed.centerInert && t96Drawer.sideClosed.ann.includes('已收起导航') && t96Drawer.wbOpen.open && t96Drawer.wbOpen.focus === 'btnWbClose' && t96Drawer.wbOpen.centerInert && t96Drawer.wbOpen.centerAria === 'true' && t96Drawer.wbOpen.ann.includes('已打开工作台') && !t96Drawer.wbClosed.open && !t96Drawer.wbClosed.centerInert && t96Drawer.wbClosed.ann.includes('已收起工作台'), t96Drawer);


    // ================= T-98 视觉语言 v3（去 AI 味）计算样式断言 =================
    const T98_VISUAL_FN = `function visualScanFn() {
      const vis = (el) => { if (!el || el.nodeType !== 1) return false; if (el.closest('[hidden]') || el.closest('.sr-only') || el.closest('[inert]')) return false; const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false; const r = el.getBoundingClientRect(); if (r.width <= 1 || r.height <= 1) return false; if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false; return true; };
      const els = Array.from(document.querySelectorAll('body *')).filter(vis);
      const emojiRe = new RegExp('[\\\\u{1F000}-\\\\u{1FAFF}\\\\u{2600}-\\\\u{27BF}]', 'u');
      let gradientCount = 0, shadowCount = 0, radiusOver = 0;
      const emoji = [], small = [], btnHeights = [], heavy = [];
      for (const el of els) {
        const st = getComputedStyle(el);
        if (st.backgroundImage && st.backgroundImage !== 'none') gradientCount += 1;
        if (st.boxShadow && st.boxShadow !== 'none') shadowCount += 1;
        if ((parseFloat(st.borderTopLeftRadius) || 0) > 10.01) radiusOver += 1;
        const txt = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue || '').join('').trim();
        if (txt && emojiRe.test(txt)) emoji.push(txt.slice(0, 24));
        if (txt && Number(st.fontWeight) >= 700) heavy.push({ txt: txt.slice(0, 20), fw: st.fontWeight, cls: String(el.className || '').slice(0, 24) });
        if (txt && parseFloat(st.fontSize) < 12) small.push({ txt: txt.slice(0, 20), fs: st.fontSize, cls: String(el.className || '').slice(0, 30) });
        if (el.matches('button,a[href]') && ((el.classList.contains('btn') && !el.classList.contains('link-btn') && !el.classList.contains('new-btn')) || el.classList.contains('harness-cmd-btn') || el.classList.contains('wb-toggle') || el.classList.contains('icon-btn'))) {
          btnHeights.push({ id: el.id || '', cls: String(el.className).slice(0, 30), h: Math.round(el.getBoundingClientRect().height) });
        }
      }
      const bs = getComputedStyle(document.body); const fs = parseFloat(bs.fontSize); const lh = parseFloat(bs.lineHeight);
      const title = document.getElementById('entryTitle');
      const card = document.querySelector('#entryView .entry-card');
      const cst = card ? getComputedStyle(card) : null; const cr = card ? card.getBoundingClientRect() : null;
      const entryPrim = Array.from(document.querySelectorAll('#entryView .btn.primary')).filter(vis);
      const visRect = (el) => { if (!el) return { vis: false, w: 0, h: 0 }; const st = getComputedStyle(el); const r = el.getBoundingClientRect(); return { vis: st.display !== 'none' && st.visibility !== 'hidden' && r.width > 1 && r.height > 1, w: Math.round(r.width), h: Math.round(r.height) }; };
      const qRuns = document.getElementById('quotaRuns'); const qTokens = document.getElementById('quotaTokens'); const tprog = document.getElementById('tokenProgress');
      const quota = { runsInEntry: !!(qRuns && qRuns.closest('#entryView')), tokensInEntry: !!(qTokens && qTokens.closest('#entryView')), runs: visRect(qRuns), tokens: visRect(qTokens), progress: visRect(tprog) };
      return { body: { fs, lhRatio: fs ? +(lh / fs).toFixed(2) : 0, ff: bs.fontFamily.slice(0, 90), fvn: bs.fontVariantNumeric }, title: title ? { fs: getComputedStyle(title).fontSize, fw: getComputedStyle(title).fontWeight } : null, card: card ? { h: Math.round(cr.height), pad: cst.padding, radius: cst.borderTopLeftRadius, shadow: cst.boxShadow } : null, primaryCount: entryPrim.length, prim: entryPrim.map((b) => { const r = b.getBoundingClientRect(); const s2 = getComputedStyle(b); return { h: Math.round(r.height), bg: s2.backgroundColor, color: s2.color, sh: s2.boxShadow, bgi: s2.backgroundImage }; }), gradientCount, shadowCount, radiusOver, emoji, small, smallCount: small.length, heavy, heavyCount: heavy.length, quota, btnHeights, overflow: document.documentElement.scrollWidth - innerWidth };
    }`;
    await setViewport(1440, 900);
    await sendPageRef('Page.addScriptToEvaluateOnNewDocument', { source: "window.__t991Cls=0;try{new PerformanceObserver(function(l){for(const e of l.getEntries())if(!e.hadRecentInput)window.__t991Cls+=e.value;}).observe({type:'layout-shift',buffered:true});}catch(e){}" });
    await navigate(t96App.base);
    await waitFor("document.getElementById('keyStatusChip').textContent.includes('已配置')", 't98 entry configured', 6000);
    await sleep(260);
    const t98Cls = await evaluate('window.__t991Cls || 0');
    check('cloud-t991-entry-cls', t98Cls <= 0.0001, { cls: t98Cls });
    const t98Entry1440 = await evaluate(`(${T98_VISUAL_FN})()`);
    check('cloud-t98-entry-visual-1440', Boolean(t98Entry1440.body.fs === 13 && t98Entry1440.body.lhRatio >= 1.4 && t98Entry1440.body.lhRatio <= 1.5 && t98Entry1440.body.ff.includes('system-ui') && !t98Entry1440.body.ff.includes('Times') && t98Entry1440.body.fvn === 'tabular-nums' && parseFloat(t98Entry1440.title.fs) >= 20 && parseFloat(t98Entry1440.title.fs) <= 24 && t98Entry1440.card && parseFloat(t98Entry1440.card.pad) <= 20 && parseFloat(t98Entry1440.card.radius) <= 10 && t98Entry1440.card.shadow === 'none' && t98Entry1440.primaryCount === 1 && t98Entry1440.prim[0].bg === 'rgb(24, 24, 27)' && t98Entry1440.prim[0].color === 'rgb(255, 255, 255)' && t98Entry1440.prim[0].sh === 'none' && t98Entry1440.prim[0].bgi === 'none' && t98Entry1440.prim[0].h === 36 && t98Entry1440.gradientCount === 0 && t98Entry1440.shadowCount === 0 && t98Entry1440.radiusOver === 0 && t98Entry1440.emoji.length === 0 && t98Entry1440.smallCount === 0 && t98Entry1440.btnHeights.every((b) => b.h === 32 || b.h === 36) && t98Entry1440.heavyCount === 0 && t98Entry1440.quota.runsInEntry && t98Entry1440.quota.tokensInEntry && t98Entry1440.quota.runs.vis && t98Entry1440.quota.tokens.vis && t98Entry1440.overflow <= 0), t98Entry1440);
    await captureShot('cloud-t98-entry-1440.png');
    await setViewport(320, 640);
    await sleep(220);
    const t98Entry320 = await evaluate(`(${T98_VISUAL_FN})()`);
    check('cloud-t98-entry-visual-320', Boolean(t98Entry320.body.fs === 13 && parseFloat(t98Entry320.title.fs) >= 20 && parseFloat(t98Entry320.title.fs) <= 24 && t98Entry320.card && parseFloat(t98Entry320.card.pad) <= 20 && parseFloat(t98Entry320.card.radius) <= 10 && t98Entry320.card.shadow === 'none' && t98Entry320.primaryCount === 1 && t98Entry320.prim[0].h >= 40 && t98Entry320.gradientCount === 0 && t98Entry320.shadowCount === 0 && t98Entry320.radiusOver === 0 && t98Entry320.emoji.length === 0 && t98Entry320.smallCount === 0 && t98Entry320.btnHeights.every((b) => b.h >= 40) && t98Entry320.heavyCount === 0 && t98Entry320.quota.runsInEntry && t98Entry320.quota.runs.vis && t98Entry320.quota.progress.vis && t98Entry320.overflow <= 0), t98Entry320);
    await captureShot('cloud-t98-entry-320.png');
    // ================= T-99.2 W1-04 云端 320 入口（卡底 ≤640、CTA 首屏、配额/Key 单列不裁切、顶栏 ≤64、1024/1440 不回归） =================
    const w104Metrics = () => `(() => {
      const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
      const vis = (el) => { if (!el) return false; const st = getComputedStyle(el); const r = el.getBoundingClientRect(); return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
      const clip = (el) => { if (!el) return null; return { sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight, ok: el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 }; };
      const chip = document.getElementById('keyStatusChip'); const quota = document.querySelector('.entry-quota'); const cta = document.getElementById('btnPrimaryAction'); const tb = document.querySelector('.topbar');
      const cr = chip ? chip.getBoundingClientRect() : null; const qr = quota ? quota.getBoundingClientRect() : null;
      return {
        vp: { w: innerWidth, h: innerHeight }, card: rect('#entryView .entry-card'), cta: { rect: rect('#btnPrimaryAction'), vis: vis(cta), disabled: cta ? cta.disabled : null },
        chip: { rect: rect('#keyStatusChip'), clip: clip(chip) }, quota: { rect: rect('.entry-quota'), clip: clip(quota), runs: clip(document.getElementById('quotaRuns')), tokens: clip(document.getElementById('quotaTokens')) },
        separateRows: Boolean(cr && qr && qr.top >= cr.bottom - 1), sameRow: Boolean(cr && qr && Math.abs(cr.top - qr.top) < 8),
        topbarH: +(tb ? tb.getBoundingClientRect().height : 0).toFixed(1), topbarOverflow: tb ? tb.scrollWidth - tb.clientWidth : 0,
        gateJumpHidden: (document.getElementById('btnGateJump') || {}).hidden === true,
        overflow: document.documentElement.scrollWidth - innerWidth
      };
    })()`;
    const w104Entry320 = await evaluate(w104Metrics());
    check('cloud-w104-entry-320', Boolean(w104Entry320.vp.w === 320 && w104Entry320.card && w104Entry320.card.top >= 0 && w104Entry320.card.bottom <= 640 && w104Entry320.cta.vis && w104Entry320.cta.disabled === false && w104Entry320.cta.rect.top >= 0 && w104Entry320.cta.rect.bottom <= 640 && w104Entry320.chip.clip.ok && w104Entry320.quota.clip.ok && w104Entry320.quota.runs.ok && w104Entry320.quota.tokens.ok && w104Entry320.separateRows && !w104Entry320.sameRow && w104Entry320.quota.rect.right <= w104Entry320.card.right && w104Entry320.topbarH <= 64 && w104Entry320.topbarOverflow <= 0 && w104Entry320.gateJumpHidden && w104Entry320.overflow <= 0), w104Entry320);
    await setViewport(1024, 768);
    await sleep(180);
    const w104Entry1024 = await evaluate(w104Metrics());
    check('cloud-w104-entry-1024', Boolean(w104Entry1024.vp.w === 1024 && w104Entry1024.card && w104Entry1024.card.bottom <= 768 && w104Entry1024.cta.vis && w104Entry1024.cta.rect.top >= 0 && w104Entry1024.cta.rect.bottom <= 768 && w104Entry1024.chip.clip.ok && w104Entry1024.quota.clip.ok && w104Entry1024.topbarH <= 64 && w104Entry1024.topbarOverflow <= 0 && w104Entry1024.gateJumpHidden && w104Entry1024.overflow <= 0), w104Entry1024);
    await setViewport(1440, 900);
    await sleep(180);
    const w104Entry1440 = await evaluate(w104Metrics());
    check('cloud-w104-entry-1440', Boolean(w104Entry1440.vp.w === 1440 && w104Entry1440.card && w104Entry1440.card.bottom <= 900 && w104Entry1440.cta.vis && w104Entry1440.cta.rect.top >= 0 && w104Entry1440.cta.rect.bottom <= 900 && w104Entry1440.chip.clip.ok && w104Entry1440.quota.clip.ok && w104Entry1440.topbarH <= 64 && w104Entry1440.topbarOverflow <= 0 && w104Entry1440.overflow <= 0), w104Entry1440);
    await startRunFromUi('T-98 视觉语言云端工作台测试问题');
    await waitUiWaiting();
    await sleep(300);
    const t98Gate = await evaluate(`(${T98_VISUAL_FN})()`);
    check('cloud-t98-workspace-visual-1440', Boolean(t98Gate.body.fs === 13 && t98Gate.body.lhRatio >= 1.4 && t98Gate.body.lhRatio <= 1.5 && t98Gate.gradientCount === 0 && t98Gate.shadowCount === 0 && t98Gate.radiusOver === 0 && t98Gate.emoji.length === 0 && t98Gate.smallCount === 0 && t98Gate.btnHeights.length > 0 && t98Gate.btnHeights.every((b) => b.h === 32 || b.h === 36) && t98Gate.overflow <= 0), t98Gate);
    await captureShot('cloud-t98-workspace-1440.png');
    await setViewport(1024, 768);
    await sleep(220);
    const t98Touch1024 = await evaluate(`(() => { const bad = []; for (const el of document.querySelectorAll('a[href], button, summary, [role="button"], [role="tab"], input, select, textarea')) { if (el.disabled || el.type === 'hidden') continue; if (el.closest('[inert]') || el.closest('[hidden]') || el.closest('.sr-only')) continue; const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden') continue; const r = el.getBoundingClientRect(); if (r.width === 0 && r.height === 0) continue; if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) continue; if (r.width < 40 || r.height < 40) bad.push({ id: el.id || null, cls: String(el.className).slice(0, 30), w: Math.round(r.width), h: Math.round(r.height), text: String(el.textContent || '').trim().slice(0, 16) }); } return { count: bad.length, bad: bad.slice(0, 12), overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
    check('cloud-t98-touch-1024', Boolean(t98Touch1024.count === 0 && t98Touch1024.overflow <= 0), t98Touch1024);
    await setViewport(1440, 900);
    await sleep(120);

    // ================= T-99.1 键盘优先与命令面板深化 =================
    const t991Help = await evaluate(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const btn = document.getElementById('btnNewRun'); btn.focus();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true, bubbles: true, cancelable: true }));
      await sleep(140);
      const help = document.getElementById('cloudHelp');
      const dlg = help.querySelector('.hp-dialog');
      const rows = Array.from(help.querySelectorAll('.help-row')).map((r) => r.textContent.replace(/\s+/g, ' ').trim());
      const open = !help.hidden;
      const props = { role: dlg.getAttribute('role'), modal: dlg.getAttribute('aria-modal'), labelled: dlg.getAttribute('aria-labelledby'), described: dlg.getAttribute('aria-describedby'), focus: document.activeElement && document.activeElement.id, inert: document.getElementById('app').hasAttribute('inert'), ariaHidden: document.getElementById('app').getAttribute('aria-hidden'), rows, text: help.textContent };
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await sleep(90);
      const closed = { hidden: help.hidden, focus: document.activeElement && document.activeElement.id, inert: document.getElementById('app').hasAttribute('inert'), ariaHidden: document.getElementById('app').getAttribute('aria-hidden'), storage: [localStorage.length, sessionStorage.length] };
      const q = document.getElementById('cloudQuestion'); const oldVal = q.value; q.value = ''; q.focus();
      q.dispatchEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true, bubbles: true, cancelable: true }));
      await sleep(110);
      const editableBlocked = help.hidden;
      q.value = oldVal;
      return { open, props, closed, editableBlocked };
    })()`);
    check('cloud-t991-help-overlay', Boolean(t991Help.open && t991Help.props.role === 'dialog' && t991Help.props.modal === 'true' && t991Help.props.labelled === 'cloudHelpTitle' && t991Help.props.described === 'cloudHelpDesc' && t991Help.props.focus === 'cloudHelpClose' && t991Help.props.inert && t991Help.props.ariaHidden === 'true' && t991Help.props.rows.length >= 7 && ['⌘K','Ctrl K','/','Enter','Shift+Enter','Ctrl/⌘+Enter','Esc','Tab','?','↑','↓','←','→','Home','End'].every((k) => t991Help.props.text.includes(k)) && t991Help.closed.hidden && t991Help.closed.focus === 'btnNewRun' && !t991Help.closed.inert && t991Help.closed.ariaHidden === null && t991Help.closed.storage[0] === 0 && t991Help.closed.storage[1] === 0 && t991Help.editableBlocked), t991Help);

    const t991Slash = await evaluate(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const q = document.getElementById('cloudQuestion'); const pal = document.getElementById('cloudPalette'); const inp = document.getElementById('cloudHpInput');
      const fire = (opts) => q.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: '/', bubbles: true, cancelable: true }, opts)));
      q.value = ''; q.focus(); const ev1 = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }); const notPrevented = q.dispatchEvent(ev1); await sleep(120);
      const opened = !pal.hidden; const slashVal = inp.value; const labels = Array.from(document.querySelectorAll('#cloudHpList .hp-item-label')).map((e) => e.textContent);
      const disabledCount = document.querySelectorAll('#cloudHpList .hp-item.is-disabled').length; const reasons = Array.from(document.querySelectorAll('#cloudHpList .hp-reason')).map((e) => e.textContent); const kbds = Array.from(document.querySelectorAll('#cloudHpList .hp-kbd')).map((e) => e.textContent);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(70);
      q.value = 'abc'; q.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })); await sleep(70); const nonEmptyBlocked = pal.hidden;
      q.value = ''; q.dispatchEvent(new KeyboardEvent('keydown', { key: '/', shiftKey: true, bubbles: true, cancelable: true })); await sleep(70); const shiftBlocked = pal.hidden;
      try { q.dispatchEvent(new KeyboardEvent('keydown', { key: '/', isComposing: true, bubbles: true, cancelable: true })); } catch (e) { /* ignore */ } await sleep(70); const compBlocked = pal.hidden;
      q.value = '';
      // 最近使用（内存）：执行帮助命令后重新打开
      document.getElementById('btnCloudCmd').click(); await sleep(90);
      inp.value = '/help'; inp.dispatchEvent(new Event('input', { bubbles: true })); await sleep(70);
      const slashFilter = Array.from(document.querySelectorAll('#cloudHpList .hp-item-label')).map((e) => e.textContent);
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await sleep(120);
      const helpOpened = !document.getElementById('cloudHelp').hidden; const helpClose = document.querySelector('#cloudHelp .hp-close'); if (helpClose) helpClose.click(); await sleep(80);
      document.getElementById('btnCloudCmd').click(); await sleep(100);
      const groups = Array.from(document.querySelectorAll('#cloudHpList .hp-group')).map((e) => e.textContent); const firstLabel = (document.querySelector('#cloudHpList .hp-item-label') || {}).textContent || '';
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(70);
      return { opened, slashVal, notPrevented, labels, disabledCount, reasons, kbds, nonEmptyBlocked, shiftBlocked, compBlocked, slashFilter, helpOpened, groups, firstLabel, storage: [localStorage.length, sessionStorage.length], focus: document.activeElement && document.activeElement.id };
    })()`);
    check('cloud-t991-slash-disabled-recent', Boolean(t991Slash.opened && t991Slash.slashVal === '/' && t991Slash.notPrevented === false && t991Slash.labels.length === 14 && t991Slash.disabledCount >= 1 && t991Slash.reasons.length === t991Slash.disabledCount && t991Slash.reasons.every((x) => x.startsWith('不可用：')) && t991Slash.kbds.includes('Enter') && t991Slash.kbds.includes('Esc') && t991Slash.kbds.includes('?') && t991Slash.nonEmptyBlocked && t991Slash.shiftBlocked && t991Slash.compBlocked && t991Slash.slashFilter.length === 1 && t991Slash.slashFilter[0].includes('快捷键帮助') && t991Slash.helpOpened && t991Slash.groups.includes('最近使用') && t991Slash.firstLabel.includes('快捷键帮助') && t991Slash.storage[0] === 0 && t991Slash.storage[1] === 0), t991Slash);

    const t991Keys = await evaluate(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const q = document.getElementById('cloudQuestion'); const runBtn = document.getElementById('btnCloudRun');
      const oldDisabled = runBtn.disabled; let runClicks = 0; runBtn.disabled = false; runBtn.click = function () { runClicks += 1; };
      q.value = ''; q.focus();
      const shiftEv = new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }); const shiftDispatch = q.dispatchEvent(shiftEv);
      const enterEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }); const enterDispatch = q.dispatchEvent(enterEv);
      runBtn.disabled = oldDisabled; delete runBtn.click;
      // 闸门 Ctrl/⌘+Enter：拦截确认按钮 click
      const confirm = document.querySelector('#decisionForm [data-decision-confirm]');
      let gateClicks = 0; let gatePrevented = false; let confirmText = '';
      if (confirm) {
        confirm.click = function () { gateClicks += 1; };
        const ta = confirm.closest('.decision-item').querySelector('textarea') || confirm.closest('.decision-item');
        const gev = new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true });
        gatePrevented = !ta.dispatchEvent(gev);
        confirmText = confirm.textContent;
        delete confirm.click;
      }
      // Esc 运行中/等待人工：仅暂停展示，不中断、不改状态
      const pauseBtn = document.getElementById('btnPauseDisplay'); const beforePaused = pauseBtn.getAttribute('aria-pressed'); const gateBefore = document.getElementById('gateSummary').textContent.trim();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await sleep(80);
      const afterEsc = { pressed: pauseBtn.getAttribute('aria-pressed'), note: document.getElementById('pauseNote').textContent, gate: document.getElementById('gateSummary').textContent.trim(), btnText: pauseBtn.textContent };
      if (pauseBtn.getAttribute('aria-pressed') === 'true') pauseBtn.click();
      await sleep(60);
      const afterResume = { pressed: pauseBtn.getAttribute('aria-pressed'), note: document.getElementById('pauseNote').textContent };
      return { runClicks, shiftPrevented: !shiftDispatch, enterPrevented: !enterDispatch, hasConfirm: Boolean(confirm), gateClicks, gatePrevented, confirmText, beforePaused, afterEsc, afterResume, gateBefore };
    })()`);
    check('cloud-t991-enter-gate-esc', Boolean(t991Keys.runClicks === 1 && !t991Keys.shiftPrevented && t991Keys.enterPrevented && t991Keys.hasConfirm && t991Keys.gateClicks === 1 && t991Keys.gatePrevented && t991Keys.beforePaused === 'false' && t991Keys.afterEsc.pressed === 'true' && t991Keys.afterEsc.note.includes('已暂停展示，服务端仍在运行') && t991Keys.afterEsc.gate === t991Keys.gateBefore && t991Keys.afterResume.pressed === 'false'), t991Keys);

    // ================= T-99.2 W1-01 闸门首屏直达（云端；等待人工态，1440 桌面 + 320 移动） =================
    const w101Measure = async () => evaluate(`(() => {
      const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
      const main = document.getElementById('main'); const gate = document.getElementById('gateSection'); const tb = document.querySelector('.topbar'); const btn = document.getElementById('btnGateJump');
      const mr = main.getBoundingClientRect(); const gr = gate.getBoundingClientRect(); const br = btn ? btn.getBoundingClientRect() : null;
      const overlap = Math.max(0, Math.min(gr.bottom, mr.bottom) - Math.max(gr.top, mr.top));
      return {
        vp: { w: innerWidth, h: innerHeight }, firstChild: document.getElementById('workspaceView').firstElementChild && document.getElementById('workspaceView').firstElementChild.id,
        mainScrollTop: main.scrollTop, gate: rect(gate), main: rect(main), overlap: +overlap.toFixed(1), gateTop: +gr.top.toFixed(1),
        btn: btn ? { tag: btn.tagName, type: btn.getAttribute('type'), hidden: btn.hidden, text: btn.textContent.trim(), inTopbar: Boolean(btn.closest('.topbar')), rect: rect(btn), visible: getComputedStyle(btn).display !== 'none' && getComputedStyle(btn).visibility !== 'hidden' && br.width > 0 && br.height > 0 && br.top >= 0 && br.bottom <= innerHeight && br.left >= 0 && br.right <= innerWidth } : null,
        blockers: document.querySelectorAll('#decisionForm [data-decision-for]').length,
        topbarH: +(tb ? tb.getBoundingClientRect().height : 0).toFixed(1), topbarOverflow: tb ? tb.scrollWidth - tb.clientWidth : 0,
        overflow: document.documentElement.scrollWidth - innerWidth
      };
    })()`);
    const w101Desktop = await evaluate(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const main = document.getElementById('main'); main.scrollTop = 0; await sleep(80);
      const gate = document.getElementById('gateSection'); const mr = main.getBoundingClientRect(); const gr = gate.getBoundingClientRect();
      const overlap = Math.max(0, Math.min(gr.bottom, mr.bottom) - Math.max(gr.top, mr.top));
      const btn = document.getElementById('btnGateJump'); const item = document.querySelector('#decisionForm [data-decision-for]'); const fid = item ? item.getAttribute('data-decision-for') : null;
      const count = document.querySelectorAll('#decisionForm [data-decision-for]').length;
      main.scrollTop = 500; await sleep(60);
      const before = { scrollTop: main.scrollTop, active: document.activeElement && (document.activeElement.id || document.activeElement.tagName) };
      btn.click(); await sleep(260);
      const a = document.activeElement; const ar = a ? a.getBoundingClientRect() : null;
      const gr2 = gate.getBoundingClientRect(); const mr2 = main.getBoundingClientRect();
      const overlap2 = Math.max(0, Math.min(gr2.bottom, mr2.bottom) - Math.max(gr2.top, mr2.top));
      return { gateTop: gr.top, overlap, btnText: btn.textContent.trim(), tag: btn.tagName, type: btn.getAttribute('type'), inTopbar: Boolean(btn.closest('.topbar')), count, fid, before,
        after: { scrollTop: main.scrollTop, activeTag: a && a.tagName, activeAction: a && a.getAttribute && a.getAttribute('data-gate-action'), activeFinding: a && a.getAttribute && a.getAttribute('data-finding'), inFirst: Boolean(a && item && item.contains(a)), inGate: Boolean(a && gate.contains(a)), activeVisible: Boolean(ar && ar.width > 0 && ar.height > 0 && ar.bottom > mr2.top && ar.top < mr2.bottom), gateOverlap: +overlap2.toFixed(1), gateTop: +gr2.top.toFixed(1), overflow: document.documentElement.scrollWidth - innerWidth } };
    })()`);
    check('cloud-w101-topbar-button-desktop', Boolean(w101Desktop.tag === 'BUTTON' && w101Desktop.type === 'button' && w101Desktop.inTopbar && w101Desktop.btnText === ('待处理 ' + w101Desktop.count + ' 项 · 去处理') && w101Desktop.count >= 1 && w101Desktop.gateTop <= 200 && w101Desktop.overlap >= 200), w101Desktop);
    check('cloud-w101-click-focus-action-desktop', Boolean(w101Desktop.before.scrollTop > 100 && ['accept', 'edit', 'override'].includes(w101Desktop.after.activeAction) && w101Desktop.after.activeFinding === w101Desktop.fid && w101Desktop.after.inFirst && w101Desktop.after.inGate && w101Desktop.after.activeVisible && w101Desktop.after.gateOverlap > 0 && w101Desktop.after.overflow <= 0), w101Desktop.after);
    await setViewport(320, 640);
    await sleep(220);
    const w101Mobile = await evaluate(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const main = document.getElementById('main'); main.scrollTop = 0; await sleep(80);
      const gate = document.getElementById('gateSection'); const mr = main.getBoundingClientRect(); const gr = gate.getBoundingClientRect();
      const overlap = Math.max(0, Math.min(gr.bottom, mr.bottom) - Math.max(gr.top, mr.top));
      const tb = document.querySelector('.topbar'); const btn = document.getElementById('btnGateJump'); const br = btn.getBoundingClientRect();
      const item = document.querySelector('#decisionForm [data-decision-for]'); const fid = item ? item.getAttribute('data-decision-for') : null;
      const count = document.querySelectorAll('#decisionForm [data-decision-for]').length;
      main.scrollTop = 400; await sleep(60);
      btn.click(); await sleep(260);
      const a = document.activeElement; const ar = a ? a.getBoundingClientRect() : null; const mr2 = main.getBoundingClientRect(); const gr2 = gate.getBoundingClientRect();
      return { gateTop: +gr.top.toFixed(1), overlap: +overlap.toFixed(1), btnText: btn.textContent.trim(), tag: btn.tagName, hidden: btn.hidden, visible: getComputedStyle(btn).display !== 'none' && br.width > 0 && br.height > 0 && br.top >= 0 && br.bottom <= innerHeight && br.left >= 0 && br.right <= innerWidth, btnH: +br.height.toFixed(1), count, fid,
        topbarH: +tb.getBoundingClientRect().height.toFixed(1), topbarOverflow: tb.scrollWidth - tb.clientWidth, overflow: document.documentElement.scrollWidth - innerWidth,
        after: { activeAction: a && a.getAttribute && a.getAttribute('data-gate-action'), activeFinding: a && a.getAttribute && a.getAttribute('data-finding'), inFirst: Boolean(a && item && item.contains(a)), inGate: Boolean(a && gate.contains(a)), activeVisible: Boolean(ar && ar.width > 0 && ar.height > 0 && ar.bottom > mr2.top && ar.top < mr2.bottom), gateOverlap: Math.max(0, Math.min(gr2.bottom, mr2.bottom) - Math.max(gr2.top, mr2.top)) } };
    })()`);
    check('cloud-w101-topbar-button-mobile-320', Boolean(w101Mobile.tag === 'BUTTON' && !w101Mobile.hidden && w101Mobile.visible && w101Mobile.btnH >= 40 && w101Mobile.btnText === ('待处理 ' + w101Mobile.count + ' 项 · 去处理') && w101Mobile.gateTop <= 200 && w101Mobile.overlap >= 160 && w101Mobile.topbarH <= 64 && w101Mobile.topbarOverflow <= 0 && w101Mobile.overflow <= 0), w101Mobile);
    check('cloud-w101-click-focus-action-mobile-320', Boolean(['accept', 'edit', 'override'].includes(w101Mobile.after.activeAction) && w101Mobile.after.activeFinding === w101Mobile.fid && w101Mobile.after.inFirst && w101Mobile.after.inGate && w101Mobile.after.activeVisible && w101Mobile.after.gateOverlap > 0), w101Mobile.after);
    await setViewport(1440, 900);
    await sleep(160);

    // ================= 6) 零外部请求/零错误（所有阶段） =================
    const allowedBases = [mainBase, noKey.base, emptyApp.base, budgetApp.base, upApp.base];
    void allowedBases;
    const externalAll = requestUrls.filter((u) => u.startsWith('http') && !/^http:\/\/127\.0\.0\.1:\d+\//.test(u));
    check('all-phases-zero-external-requests', externalAll.length === 0, externalAll);
    check('all-phases-zero-console-errors-and-exceptions', consoleErrors.length === 0 && pageExceptions.length === 0, { consoleErrors, pageExceptions });
  } catch (err) {
    check('ui-smoke-runtime', false, err?.stack?.split('\n').slice(0, 4).join(' | ') || String(err));
  } finally {
    for (const a of appsToClose) {
      try { await a.close({ keepData: true }); } catch { /* ignore */ }
    }
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
    try { if (activeMain && activeMain.tmp) rmSync(activeMain.tmp, { recursive: true, force: true }); } catch { /* ignore */ }
    for (const a of appsToClose) { try { if (a.tmp && !a.keepData) rmSync(a.tmp, { recursive: true, force: true }); } catch { /* ignore */ } }
    if (cdp) cdp.close();
    try { chrome.kill('SIGKILL'); } catch { /* ignore */ }
  }
  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({
    ok: failed.length === 0,
    suite: 'cloud-p1-ui',
    mode: 'chrome-fixture',
    note: '真实 Chrome/CDP + 注入 fixture；未访问真实外网/模型/ECS。',
    total: results.length,
    passed: results.length - failed.length,
    failed: failed.length,
    checks: results
  }, null, 2));
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, suite: 'cloud-p1-ui', error: err?.message || String(err) }, null, 2));
  process.exit(1);
});
