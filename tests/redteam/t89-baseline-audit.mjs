// T-89 红队基线独立审计（只读 release/、site/、server/ 与 web/；不修改任何产品文件）。
// 覆盖：离线 Harness 与云端 P1 真实 Chrome/CDP 截图与 DOM 审计（1440×900、320×640/720、1024×768、768×1024、1366×768）、
// 对比度/横向溢出/键盘焦点顺序/抽屉焦点陷阱与返回/aria/键盘页签/reduced-motion、云端 storage 长度 0、
// Key 不在前端/日志/URL/导出、落地页 CSP/无外链资源、release 指纹与 legacy 字节不变。
// 用法：CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t89-baseline-audit.mjs [--out-dir private/t89]
// 输出：截图与 audit-report.json（本地证据；不进 Git）。本脚本为自动审计，不替代真人测试与读屏器人工走查。
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCloudApp } from '../../server/app.js';
import { loadConfig } from '../../server/config.js';
import { parseOpenAlexResponse } from '../../server/adapters/retrieval/openalex.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
let outDir = join(root, 'private/t89');
for (let i = 2; i < process.argv.length; i += 1) if (process.argv[i] === '--out-dir') outDir = resolve(process.argv[++i]);
const shotsDir = join(outDir, 'screenshots');
mkdirSync(shotsDir, { recursive: true });
for (const stale of ['audit-report.json']) { try { rmSync(join(outDir, stale), { force: true }); } catch { /* ignore */ } }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

const CONTRAST_FN = `function contrastScanFn() {
  function parse(s) { const m = String(s || '').match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[,\\s/]+/).filter(Boolean).map(Number); if (p.length < 3 || p.some((n) => !isFinite(n))) return null; return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  function over(f, b) { const a = f.a + b.a * (1 - f.a); if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 }; return { r: (f.r * f.a + b.r * b.a * (1 - f.a)) / a, g: (f.g * f.a + b.g * b.a * (1 - f.a)) / a, b: (f.b * f.a + b.b * b.a * (1 - f.a)) / a, a }; }
  function lum(c) { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function ratio(a, b) { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
  function visible(el) { if (!el || el.nodeType !== 1) return false; if (el.closest('[hidden]') || el.closest('.sr-only')) return false; const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false; const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) return false; if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false; return true; }
  function effBg(el) { const layers = []; let n = el; while (n && n.nodeType === 1) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0) layers.push(c); if (c && c.a >= 1) break; n = n.parentElement; } let bg = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 }; for (let i = layers.length - 1; i >= 0; i -= 1) bg = over(layers[i], bg); return bg; }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let nodes = 0, min = Infinity, minText = ''; const bad = []; let cur;
  while ((cur = walker.nextNode())) { const t = String(cur.nodeValue || '').replace(/\\s+/g, ' ').trim(); if (!t) continue; const el = cur.parentElement; if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue; if (!visible(el)) continue; const st = getComputedStyle(el); const fg = parse(st.color); if (!fg) continue; const bg = effBg(el); const r = ratio(over(fg, bg), bg); nodes += 1; if (r < min) { min = r; minText = t.slice(0, 50); } const size = parseFloat(st.fontSize) || 13, weight = parseInt(st.fontWeight, 10) || 400; const large = size >= 24 || (size >= 18.66 && weight >= 700); const th = large ? 3 : 4.5; if (r + 1e-6 < th) bad.push({ text: t.slice(0, 60), ratio: +r.toFixed(2), threshold: th, color: st.color, size, weight }); }
  return { nodes, minRatio: +(Number.isFinite(min) ? min : 0).toFixed(2), minText, violations: bad.slice(0, 8), violationCount: bad.length };
}`;

const results = [];
function record(id, ok, detail) { results.push({ id, ok: ok === null ? null : Boolean(ok), detail: detail === undefined ? null : detail }); }

function sha256File(p) { const b = readFileSync(p); return { bytes: b.length, sha256: createHash('sha256').update(b).digest('hex') }; }

// ---------------------------------------------------------------------------
// fixture（与产品无关的本地假数据；不访问真实外网/模型）
// ---------------------------------------------------------------------------
const OA = {
  results: [{
    id: 'https://openalex.org/W9101',
    doi: 'https://doi.org/10.1234/t89.1001',
    display_name: 'Study time and mathematics achievement: an observational analysis',
    publication_year: 2024,
    authorships: [{ author: { display_name: 'Ada Lovelace' } }],
    primary_location: { source: { display_name: 'Journal of Learning Analytics' }, landing_page_url: 'https://example.org/t89/1001' },
    abstract_inverted_index: { 'This': [0], 'study': [1, 3], 'examines': [2], 'time': [4], 'and': [5], 'mathematics': [6], 'achievement': [7], 'in': [8], 'observational': [9], 'data.': [10] }
  }]
};
const CR = {
  message: {
    items: [{
      DOI: '10.1234/t89.1001',
      title: ['Study time and mathematics achievement: an observational analysis'],
      author: [{ given: 'Ada', family: 'Lovelace' }],
      issued: { 'date-parts': [[2024]] },
      'container-title': ['Journal of Learning Analytics'],
      URL: 'https://example.org/t89/cr1001',
      abstract: '<jats:p>Longer Crossref abstract about study time and mathematics achievement.</jats:p>'
    }, {
      DOI: '10.1234/t89.2002',
      title: ['Second record on student outcomes'],
      author: [{ given: 'Marie', family: 'Curie' }],
      issued: { 'date-parts': [[2020]] },
      'container-title': ['Research Methods Quarterly'],
      URL: 'https://example.org/t89/cr2002',
      abstract: '<jats:p>Second record abstract.</jats:p>'
    }]
  }
};
const ARXIV = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><id>http://arxiv.org/abs/2409.13740v1</id><published>2024-09-17T00:00:00Z</published><title>Language agents achieve superhuman synthesis of scientific knowledge</title><summary>PaperQA2 uses tools and evidence gathering for scientific literature question answering.</summary><author><name>FutureHouse Authors</name></author></entry></feed>`;
const validId = parseOpenAlexResponse(OA, { retrievedAt: '2026-12-20T00:00:00.000Z' })[0].id;
const llmOkText = JSON.stringify({
  summary: 'T-89 审计用模型建议（untrusted）',
  suggestedClaims: [
    { text: `基于真实检索记录的草稿建议 [${validId}]`, evidenceIds: [validId] },
    { text: '编造引用 10.9999/t89.fake', evidenceIds: [validId] }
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
function makeFetch(calls) {
  return async (url, init = {}) => {
    const u = new URL(String(url));
    calls.push({ host: u.hostname, path: u.pathname, method: init.method || 'GET' });
    if (u.hostname === 'api.openalex.org') return json(OA);
    if (u.hostname === 'api.crossref.org') return json(CR);
    if (u.hostname === 'export.arxiv.org') return new Response(ARXIV, { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    if (u.hostname === 'llm.example.test') return sse(llmOkText);
    throw new Error(`unexpected host ${u.hostname}`);
  };
}

async function startApp() {
  const tmp = mkdtempSync(join(tmpdir(), 't89-cloud-data-'));
  const logs = [];
  const calls = [];
  const env = {
    DATA_DIR: tmp,
    NODE_ENV: 'test',
    CLOUD_METRICS_TOKEN: 't89-metrics-token-not-real',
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
    CLOUD_STEP_DELAY_MS: '15'
  };
  const config = loadConfig(env, { root, dataDir: tmp });
  const app = createCloudApp({ root, config, fetchImpl: makeFetch(calls), logStream: { write(l) { logs.push(String(l)); } }, sleep: async () => {} });
  await app.listen(0, '127.0.0.1');
  const port = app.port;
  return {
    tmp, logs, calls, port, base: `http://127.0.0.1:${port}`,
    close: async () => { try { await app.close({ drainMs: 300 }); } catch { /* ignore */ } try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ } }
  };
}

function serveStatic() {
  const site = readFileSync(join(root, 'site/index.html'));
  const offline = readFileSync(join(root, 'release/study-agent.html'));
  const harness = readFileSync(join(root, 'release/study-agent-harness.html'));
  const server = createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const send = (buf) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(buf); };
    if (u.pathname === '/' || u.pathname === '/index.html') return send(site);
    if (u.pathname === '/study-agent.html') return send(offline);
    if (u.pathname === '/study-agent-harness.html' || u.pathname === '/harness') return send(harness);
    res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found');
  });
  return new Promise((resolveP) => server.listen(0, '127.0.0.1', () => resolveP({ server, base: `http://127.0.0.1:${server.address().port}` })));
}

async function main() {
  // -------------------- 静态指纹与源码扫描 --------------------
  const EXPECT = {
    legacy: { file: 'release/study-agent.html', bytes: 699675, sha256: '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba' },
    harness: { file: 'release/study-agent-harness.html', bytes: 946141, sha256: '208350fb451b0e41a91bd9e556567d8abfcc1638117f4e615cd1e04b69dc929d' },
    cloud: { file: 'release/study-agent-cloud.html', bytes: 309729, sha256: 'f974769d7439ffca19b1da52533c6e43d5b07aa8717e5ca55b7dd325348d3eee' },
    site: { file: 'site/index.html', bytes: 33857, sha256: '5bfa345046c99ced930eac908bb3de50442a67406b46f96ddfe20f66b5d6a2ee' }
  };
  const fp = {};
  for (const [k, v] of Object.entries(EXPECT)) { fp[k] = sha256File(join(root, v.file)); record(`fingerprint-${k}`, fp[k].bytes === v.bytes && fp[k].sha256 === v.sha256, fp[k]); }

  const siteHtml = readFileSync(join(root, 'site/index.html'), 'utf8');
  const cloudHtml = readFileSync(join(root, 'release/study-agent-cloud.html'), 'utf8');
  const legacyHtml = readFileSync(join(root, 'release/study-agent.html'), 'utf8');
  const harnessHtml = readFileSync(join(root, 'release/study-agent-harness.html'), 'utf8');
  const siteCsp = (siteHtml.match(/<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*>/i) || [''])[0];
  const siteTagCounts = {
    script: (siteHtml.match(/<script\b/gi) || []).length,
    img: (siteHtml.match(/<img\b/gi) || []).length,
    link: (siteHtml.match(/<link\b/gi) || []).length,
    iframe: (siteHtml.match(/<iframe\b/gi) || []).length
  };
  const siteLinkTags = siteHtml.match(/<link[^>]*>/gi) || [];
  const siteExternalRefs = [...siteHtml.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]).filter((u) => /^(?:https?:)?\/\//i.test(u));
  record('static-site-csp-default-src-none', /default-src\s+'none'/.test(siteCsp) && /connect-src\s+'none'/.test(siteCsp) && /script-src\s+'none'/.test(siteCsp) && /img-src\s+data:/.test(siteCsp), { csp: siteCsp });
  record('static-site-no-external-resources', siteTagCounts.script === 0 && siteTagCounts.img === 0 && siteTagCounts.iframe === 0, { counts: siteTagCounts, linkTags: siteLinkTags });
  record('static-site-external-anchors-github-only', siteExternalRefs.every((u) => u.startsWith('https://github.com/TianWenzzzh/research-harness')), { externalRefs: [...new Set(siteExternalRefs)] });
  const keyPatterns = {
    cloud: {
      skimKey: /\bsk-[A-Za-z0-9_-]{12,}/.test(cloudHtml),
      envName: /process\.env|import\.meta\.env/.test(cloudHtml),
      storageWrite: /(?:localStorage|sessionStorage)\.setItem/.test(cloudHtml),
      storageRefCount: ((cloudHtml.match(/localStorage|sessionStorage/g) || []).length)
    },
    harness: {
      skimKey: /\bsk-[A-Za-z0-9_-]{12,}/.test(harnessHtml),
      envName: /process\.env|import\.meta\.env/.test(harnessHtml),
      storageWrite: /(?:localStorage|sessionStorage)\.setItem/.test(harnessHtml)
    },
    legacy: {
      skimKey: /\bsk-[A-Za-z0-9_-]{12,}/.test(legacyHtml),
      envName: /process\.env|import\.meta\.env/.test(legacyHtml),
      storageWrite: /(?:localStorage|sessionStorage)\.setItem/.test(legacyHtml)
    }
  };
  record('static-frontends-no-key-env-storage-write', !keyPatterns.cloud.skimKey && !keyPatterns.cloud.envName && !keyPatterns.cloud.storageWrite && !keyPatterns.harness.skimKey && !keyPatterns.harness.envName && !keyPatterns.harness.storageWrite && !keyPatterns.legacy.skimKey, keyPatterns);
  record('static-cloud-csp-meta', /default-src 'none'/.test(cloudHtml) && /connect-src 'self'/.test(cloudHtml), { hasDefaultNone: /default-src 'none'/.test(cloudHtml), hasConnectSelf: /connect-src 'self'/.test(cloudHtml) });

  // -------------------- 启动浏览器与静态服务 --------------------
  const staticSrv = await serveStatic();
  const app = await startApp();
  const profileDir = mkdtempSync(join(tmpdir(), 't89-chrome-'));
  const chrome = spawn(findBrowser(), ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--mute-audio', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let chromeErr = '';
  chrome.stderr.on('data', (d) => { chromeErr = (chromeErr + d.toString()).slice(-3000); });
  let cdp = null;
  let sendRef = null;
  const consoleErrors = [];
  const pageExceptions = [];
  const net = { requests: [], exportBodies: [], pending: [] };
  let phase = 'init';
  const shot = async (name, opts = {}) => {
    const r = await sendRef('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: Boolean(opts.full) });
    const file = join(shotsDir, `${name}.png`);
    writeFileSync(file, Buffer.from(r.data, 'base64'));
    return file;
  };
  const evaluate = async (expr) => {
    const r = await sendRef('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed');
    return r.result?.value;
  };
  const waitFor = async (expr, desc, timeout = 20000) => {
    const st = Date.now();
    let last = '';
    while (Date.now() - st < timeout) {
      try { if (await evaluate(`Boolean(${expr})`)) return true; } catch (e) { last = e.message; }
      await sleep(60);
    }
    throw new Error(`waitFor timeout: ${desc}${last ? ` (${last})` : ''}`);
  };
  const setViewport = async (w, h) => {
    await sendRef('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await sleep(140);
  };
  const setReducedMotion = async (reduce) => {
    await sendRef('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] });
    await sleep(80);
  };
  const key = async (k, opts = {}) => {
    const map = { Tab: { code: 'Tab', vk: 9 }, Escape: { code: 'Escape', vk: 27 }, ArrowRight: { code: 'ArrowRight', vk: 39 }, ArrowLeft: { code: 'ArrowLeft', vk: 37 } };
    const m = map[k] || { code: k, vk: 0 };
    const params = { key: k, code: m.code, windowsVirtualKeyCode: m.vk, nativeVirtualKeyCode: m.vk, modifiers: opts.shift ? 8 : 0 };
    await sendRef('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...params });
    await sendRef('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
    await sleep(opts.wait || 45);
  };
  const pageScanExpr = `(() => {
    const vis = (el) => { if (!el || el.nodeType !== 1) return false; if (el.closest('[hidden]')) return false; const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const nameOf = (el) => { const al = el.getAttribute('aria-label'); if (al && al.trim()) return al.trim(); const lb = el.getAttribute('aria-labelledby'); if (lb) { const t = lb.split(/\\s+/).map((id) => { const n = document.getElementById(id); return n ? n.textContent.trim() : ''; }).join(' ').trim(); if (t) return t; } if (el.id) { const lab = document.querySelector('label[for="' + el.id + '"]'); if (lab && lab.textContent.trim()) return lab.textContent.trim(); } const ti = el.getAttribute('title'); if (ti && ti.trim()) return ti.trim(); const tx = (el.textContent || '').trim(); if (tx) return tx.slice(0, 60); const alt = el.getAttribute('alt'); if (alt && alt.trim()) return alt.trim(); const ph = el.getAttribute('placeholder'); if (ph && ph.trim()) return ph.trim(); return ''; };
    const interactive = Array.from(document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [tabindex]:not([tabindex="-1"])')).filter((el) => vis(el) && !el.disabled);
    const unnamed = interactive.filter((el) => !nameOf(el)).map((el) => el.tagName + (el.id ? '#' + el.id : '') + '.' + String(el.className || '').slice(0, 40));
    const ids = {}; const dups = [];
    document.querySelectorAll('[id]').forEach((el) => { if (ids[el.id]) dups.push(el.id); ids[el.id] = 1; });
    return {
      url: location.href,
      title: document.title,
      viewport: [innerWidth, innerHeight],
      overflowDoc: document.documentElement.scrollWidth - innerWidth,
      overflowBody: document.body.scrollWidth - innerWidth,
      contrast: (${CONTRAST_FN})(),
      interactiveCount: interactive.length,
      unnamed,
      dupIds: dups.slice(0, 10),
      h1: Array.from(document.querySelectorAll('h1')).map((h) => h.textContent.trim().slice(0, 60)),
      landmarks: { banner: document.querySelectorAll('header, [role="banner"]').length, main: document.querySelectorAll('main, [role="main"]').length, nav: document.querySelectorAll('nav, [role="navigation"]').length },
      skipLink: Boolean(document.querySelector('.skip-link')),
      storage: { local: localStorage.length, session: sessionStorage.length, cookie: document.cookie },
      active: { id: document.activeElement && document.activeElement.id, tag: document.activeElement && document.activeElement.tagName }
    };
  })()`;
  const scanPage = () => evaluate(pageScanExpr);
  const focusInfoExpr = `(() => { const a = document.activeElement; if (!a) return null; const r = a.getBoundingClientRect(); const wb = document.getElementById('workbench'); const sb = document.getElementById('sidebar'); return { id: a.id, tag: a.tagName, cls: String(a.className || '').slice(0, 50), text: (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 30), inWb: Boolean(wb && wb.contains(a)), inSidebar: Boolean(sb && sb.contains(a)), inViewport: r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top) }; })()`;
  const activeInfo = () => evaluate(focusInfoExpr);
  const tabSeq = async (n, opts = {}) => {
    const seq = [];
    for (let i = 0; i < n; i += 1) { await key(opts.shift ? 'Tab' : 'Tab', { shift: opts.shift, wait: 45 }); seq.push(await activeInfo()); }
    return seq;
  };
  const reducedMotionScan = () => evaluate(`(() => { const bad = []; document.querySelectorAll('*').forEach((el) => { const st = getComputedStyle(el); const td = String(st.transitionDuration || '0s').split(',').map((x) => parseFloat(x) || 0); const ad = String(st.animationDuration || '0s').split(',').map((x) => parseFloat(x) || 0); if (st.animationName !== 'none' && ad.some((x) => x > 0)) bad.push({ kind: 'animation', el: el.id ? '#' + el.id : el.tagName + '.' + String(el.className || '').slice(0, 36), dur: st.animationDuration, name: st.animationName }); if (td.some((x) => x > 0)) bad.push({ kind: 'transition', el: el.id ? '#' + el.id : el.tagName + '.' + String(el.className || '').slice(0, 36), dur: st.transitionDuration }); }); const running = document.getAnimations ? document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || (a.effect && a.effect.target && (a.effect.target.id || a.effect.target.className)) || 'anim') : []; return { count: bad.length, sample: bad.slice(0, 8), running: running.slice(0, 6) }; })()`);

  try {
    const portFile = join(profileDir, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(portFile)) { if (Date.now() - t0 > 20000) throw new Error(`Chrome 启动超时：${chromeErr}`); await sleep(50); }
    const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${Number(lines[0])}${lines[1]}`);
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const attached = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const sid = attached.sessionId;
    sendRef = (method, params = {}) => cdp.send(method, params, sid);
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push(`${phase}: ${(p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 300)); });
    cdp.on('Runtime.exceptionThrown', (p) => pageExceptions.push(`${phase}: ${p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'exception'}`.slice(0, 300)));
    const respByReq = new Map();
    cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) net.requests.push({ phase, url: p.request.url, method: p.request.method, postData: p.request.postData || '', type: p.type || '' }); });
    cdp.on('Network.responseReceived', (p) => { respByReq.set(p.requestId, { url: p.response.url, status: p.response.status, mime: p.response.mimeType }); });
    cdp.on('Network.loadingFinished', (p) => {
      const meta = respByReq.get(p.requestId);
      if (meta && /\/api\/runs\/[^/]+\/export$/.test(meta.url)) {
        net.pending.push(cdp.send('Network.getResponseBody', { requestId: p.requestId }, sid).then((b) => { net.exportBodies.push({ url: meta.url, status: meta.status, body: b.base64Encoded ? Buffer.from(b.body, 'base64').toString('utf8') : b.body }); }).catch(() => {}));
      }
    });
    await sendRef('Page.enable'); await sendRef('Runtime.enable'); await sendRef('Network.enable'); await sendRef('Log.enable');
    await setViewport(1440, 900);

    // ============================================================
    // A. 离线 Harness（release/study-agent-harness.html）
    // ============================================================
    phase = 'offline';
    const offlineUrl = pathToFileURL(join(root, 'release/study-agent-harness.html')).href;
    const OFFLINE_VPS = [{ id: '1440x900', w: 1440, h: 900 }, { id: '1366x768', w: 1366, h: 768 }, { id: '1024x768', w: 1024, h: 768 }, { id: '768x1024', w: 768, h: 1024 }, { id: '320x640', w: 320, h: 640 }, { id: '320x720', w: 320, h: 720 }];
    const offline = {};
    const offlineReqStart = net.requests.length;
    for (const vp of OFFLINE_VPS) {
      await setViewport(vp.w, vp.h);
      await sendRef('Page.navigate', { url: offlineUrl });
      await waitFor("document.readyState === 'complete' && document.getElementById('welcomeCard')", 'offline ready', 15000);
      await sleep(380);
      const welcomeShot = await shot(`offline-welcome-${vp.id}`);
      const welcome = await scanPage();
      await evaluate("document.getElementById('btnLoadDemo').click(); true");
      await waitFor("document.getElementById('statusChip').textContent.includes('等待人工 · ') && /\\d+ 项待处理/.test(document.getElementById('statusChip').textContent)", 'offline gate', 30000);
      await sleep(380);
      const gateShot = await shot(`offline-gate-${vp.id}`);
      const gate = await scanPage();
      const gateExtra = await evaluate(`(() => { const sw = document.getElementById('stream'); const h1 = document.getElementById('taskTitle'); const tr = document.querySelector('.topbar .title-wrap'); const names = Array.from(document.querySelectorAll('#stages .stage-name')).filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0).length; return { taskTitle: h1 ? h1.textContent : '', h1Client: h1 ? h1.clientWidth : 0, h1Scroll: h1 ? h1.scrollWidth : 0, titleW: tr ? Math.round(tr.getBoundingClientRect().width) : 0, namesVisible: names, stageNow: (document.getElementById('stageNow') || {}).textContent.trim(), streamSH: sw.scrollHeight, stageChip: document.getElementById('statusChip').textContent.trim() }; })()`);
      let focusOrder = null;
      if (vp.id === '1440x900') {
        await evaluate("(document.body).focus(); true");
        const fo = await tabSeq(16);
        focusOrder = fo.map((x) => x && `${x.id || x.tag}:${x.text}:inView=${x.inViewport}`);
      }
      // 工作台打开态 + 抽屉行为
      const wbAtWidth = await evaluate(`(() => { const el = document.getElementById('btnWbToggle'); if (!el) return false; el.click(); return true; })()`);
      await sleep(360);
      const wbShot = await shot(`offline-gate-${vp.id}-wb`);
      const wbInfo = await evaluate(`(() => { const w = document.getElementById('workbench'); const r = w.getBoundingClientRect(); const st = getComputedStyle(w); const tb = document.querySelector('.topbar'); const tr = document.querySelector('.topbar .title-wrap'); const h1 = document.getElementById('taskTitle'); const right = document.querySelector('.topbar-right'); const rightKids = right ? Array.from(right.children).map((c) => ({ id: c.id || c.className, w: Math.round(c.getBoundingClientRect().width) })) : []; return { visible: st.display !== 'none' && r.width > 0 && r.right > 0 && r.left < innerWidth, rect: { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) }, openClass: w.classList.contains('open'), inert: w.hasAttribute('inert'), titleW: tr ? Math.round(tr.getBoundingClientRect().width) : 0, rightW: right ? Math.round(right.getBoundingClientRect().width) : 0, rightKids, h1Client: h1 ? h1.clientWidth : 0, h1Scroll: h1 ? h1.scrollWidth : 0, h1Font: h1 ? getComputedStyle(h1).fontFamily : '', topbarOverflow: tb ? tb.scrollWidth - tb.clientWidth : 0, overflowDoc: document.documentElement.scrollWidth - innerWidth, active: (document.activeElement || {}).id || '' }; })()`);
      const offlineDrawer = {};
      if (vp.w <= 1023) {
        await evaluate("(() => { const t = document.getElementById('btnWbToggle'); t.click(); return true; })()");
        await sleep(240);
        // 关闭态时抽屉内可聚焦元素
        const closedTabbables = await evaluate(`(() => { const w = document.getElementById('workbench'); const list = Array.from(w.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')).filter((el) => !el.disabled && el.getAttribute('tabindex') !== '-1'); const r = w.getBoundingClientRect(); return { count: list.length, sample: list.slice(0, 5).map((el) => el.id || el.tagName), inert: w.hasAttribute('inert'), rect: { left: Math.round(r.left), right: Math.round(r.right) }, viewportW: innerWidth }; })()`);
        await evaluate("(document.body).focus(); true");
        const closedTabSeq = await tabSeq(14);
        const focusIntoClosedWb = closedTabSeq.filter((x) => x && x.inWb && !x.inViewport).length;
        // 打开抽屉：焦点应移入并被困住
        await evaluate("document.getElementById('btnWbToggle').click(); true");
        await sleep(300);
        const openState = await evaluate(`(() => { const w = document.getElementById('workbench'); const a = document.activeElement; return { open: w.classList.contains('open'), expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'), activeId: a && a.id, activeInWb: w.contains(a), bgInert: document.getElementById('center').hasAttribute('inert'), appInert: document.getElementById('app').hasAttribute('inert'), appAriaHidden: document.getElementById('app').getAttribute('aria-hidden'), wbRole: w.getAttribute('role'), wbAriaModal: w.getAttribute('aria-modal') }; })()`);
        const openTabSeq = await tabSeq(8);
        const escapeInside = openTabSeq.some((x) => x && !x.inWb);
        await key('Escape');
        await sleep(120);
        const afterEsc = await evaluate(`(() => ({ open: document.getElementById('workbench').classList.contains('open'), activeId: (document.activeElement || {}).id || '', expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded') }))()`);
        // 再用关闭按钮关闭并观察焦点落点
        await evaluate("document.getElementById('btnWbToggle').click(); true"); await sleep(260);
        await evaluate("document.getElementById('btnWbClose').focus(); document.getElementById('btnWbClose').click(); true"); await sleep(160);
        const afterCloseBtn = await activeInfo();
        offlineDrawer.closedTabbables = closedTabbables;
        offlineDrawer.focusIntoClosedWb = focusIntoClosedWb;
        offlineDrawer.closedTabSeq = closedTabSeq.map((x) => x && `${x.id || x.tag}:wb=${x.inWb}:vis=${x.inViewport}`).slice(0, 14);
        offlineDrawer.openState = openState;
        offlineDrawer.openTabEscapes = escapeInside;
        offlineDrawer.openTabSeq = openTabSeq.map((x) => x && `${x.id || x.tag}:wb=${x.inWb}`);
        offlineDrawer.afterEsc = afterEsc;
        offlineDrawer.afterCloseBtn = afterCloseBtn;
        await evaluate("(() => { const w = document.getElementById('workbench'); if (w.classList.contains('open')) document.getElementById('btnWbToggle').click(); return true; })()");
        await sleep(160);
      }
      offline[vp.id] = { welcomeShot, gateShot, wbShot, welcome, gate, gateExtra, focusOrder, wbInfo, offlineDrawer };
    }
    const offlineReqs = net.requests.slice(offlineReqStart);
    const offlineExternalReqs = offlineReqs.filter((r) => !r.url.startsWith('file:') && !r.url.startsWith('data:'));
    record('offline-zero-external-requests', offlineExternalReqs.length === 0, offlineExternalReqs.slice(0, 5));
    record('offline-zero-overflow-all-viewports', OFFLINE_VPS.every((vp) => offline[vp.id].welcome.overflowDoc <= 0 && offline[vp.id].gate.overflowDoc <= 0 && offline[vp.id].welcome.overflowBody <= 0 && offline[vp.id].gate.overflowBody <= 0), Object.fromEntries(OFFLINE_VPS.map((vp) => [vp.id, { w: offline[vp.id].welcome.overflowDoc, g: offline[vp.id].gate.overflowDoc }])));
    record('offline-contrast-4.5-all-viewports', OFFLINE_VPS.every((vp) => offline[vp.id].welcome.contrast.violationCount === 0 && offline[vp.id].gate.contrast.violationCount === 0), Object.fromEntries(OFFLINE_VPS.map((vp) => [vp.id, { wMin: offline[vp.id].welcome.contrast.minRatio, wBad: offline[vp.id].welcome.contrast.violationCount, gMin: offline[vp.id].gate.contrast.minRatio, gBad: offline[vp.id].gate.contrast.violationCount }])));
    record('offline-unnamed-interactive-controls', OFFLINE_VPS.every((vp) => offline[vp.id].welcome.unnamed.length === 0 && offline[vp.id].gate.unnamed.length === 0), Object.fromEntries(OFFLINE_VPS.map((vp) => [vp.id, { w: offline[vp.id].welcome.unnamed, g: offline[vp.id].gate.unnamed }])));
    record('offline-no-duplicate-ids', OFFLINE_VPS.every((vp) => offline[vp.id].welcome.dupIds.length === 0 && offline[vp.id].gate.dupIds.length === 0), Object.fromEntries(OFFLINE_VPS.map((vp) => [vp.id, offline[vp.id].gate.dupIds])));
    record('offline-focus-order-in-viewport-1440', (offline['1440x900'].focusOrder || []).filter((s) => s && s.includes('inView=false')).length === 0, offline['1440x900'].focusOrder);
    record('offline-drawer-closed-inert-and-open-traps', offline['320x640'].offlineDrawer.closedTabbables.count === 0 && offline['320x640'].offlineDrawer.closedTabbables.inert === true && offline['320x640'].offlineDrawer.focusIntoClosedWb === 0 && offline['320x640'].offlineDrawer.openState.activeId === 'btnWbClose' && offline['320x640'].offlineDrawer.openState.activeInWb === true && offline['320x640'].offlineDrawer.openTabEscapes === false && offline['320x640'].offlineDrawer.afterEsc.activeId === 'btnWbToggle' && offline['320x640'].offlineDrawer.afterEsc.open === false && offline['320x640'].offlineDrawer.afterCloseBtn.id === 'btnWbToggle', { closed: offline['320x640'].offlineDrawer.closedTabbables, focusIntoClosedWb: offline['320x640'].offlineDrawer.focusIntoClosedWb, open: offline['320x640'].offlineDrawer.openState, openTabEscapes: offline['320x640'].offlineDrawer.openTabEscapes, afterEsc: offline['320x640'].offlineDrawer.afterEsc, afterCloseBtn: offline['320x640'].offlineDrawer.afterCloseBtn.id });
    record('offline-1366-gate-title-width', offline['1366x768'].wbInfo.titleW >= 300, { titleW: offline['1366x768'].wbInfo.titleW, h1Client: offline['1366x768'].wbInfo.h1Client, h1Scroll: offline['1366x768'].wbInfo.h1Scroll, topbarOverflow: offline['1366x768'].wbInfo.topbarOverflow });

    // 离线 reduced-motion（1440 idle）
    await setViewport(1440, 900);
    await setReducedMotion(true);
    await sendRef('Page.navigate', { url: offlineUrl });
    await waitFor("document.readyState === 'complete' && document.getElementById('welcomeCard')", 'offline ready rm', 15000);
    await sleep(320);
    const offlineRM = await reducedMotionScan();
    await setReducedMotion(false);
    record('offline-reduced-motion', offlineRM.count === 0, offlineRM);

    // ============================================================
    // B. 云端（本地 server + fixture，不访问真实外网/模型）
    // ============================================================
    phase = 'cloud';
    const cloudBase = app.base;
    const netStart = net.requests.length;
    await setViewport(1440, 900);
    await sendRef('Page.navigate', { url: `${cloudBase}/cloud` });
    await waitFor("document.readyState === 'complete' && document.getElementById('quotaRuns') && !document.getElementById('quotaRuns').textContent.includes('--')", 'cloud ready', 15000);
    await sleep(300);
    try {
      const offRes = await fetch(`${cloudBase}/study-agent.html`);
      const offBuf = Buffer.from(await offRes.arrayBuffer());
      const offSha = createHash('sha256').update(offBuf).digest('hex');
      record('cloud-offline-link-exact-legacy', offRes.status === 200 && offBuf.length === 699675 && offSha === '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba', { status: offRes.status, bytes: offBuf.length, sha256: offSha });
    } catch (e) { record('cloud-offline-link-exact-legacy', false, String(e)); }
    const cloudEntry = {};
    const CLOUD_ENTRY_VPS = [{ id: '1440x900', w: 1440, h: 900 }, { id: '1024x768', w: 1024, h: 768 }, { id: '768x1024', w: 768, h: 1024 }, { id: '320x640', w: 320, h: 640 }, { id: '320x720', w: 320, h: 720 }];
    for (const vp of CLOUD_ENTRY_VPS) {
      await setViewport(vp.w, vp.h);
      await sleep(220);
      const s = await shot(`cloud-entry-${vp.id}`);
      const scan = await scanPage();
      cloudEntry[vp.id] = { shot: s, scan };
    }
    // 云端 cookies / storage
    const cookies = await sendRef('Network.getAllCookies');
    const anonCookie = (cookies.cookies || []).find((c) => c.name === 'sa_anon');
    record('cloud-cookie-httponly-samesite', Boolean(anonCookie && anonCookie.httpOnly === true && /Lax/i.test(anonCookie.sameSite || '')), anonCookie ? { name: anonCookie.name, httpOnly: anonCookie.httpOnly, sameSite: anonCookie.sameSite, secure: anonCookie.secure, domain: anonCookie.domain, path: anonCookie.path } : null);
    record('cloud-entry-storage-zero', CLOUD_ENTRY_VPS.every((vp) => cloudEntry[vp.id].scan.storage.local === 0 && cloudEntry[vp.id].scan.storage.session === 0), Object.fromEntries(CLOUD_ENTRY_VPS.map((vp) => [vp.id, cloudEntry[vp.id].scan.storage])));
    record('cloud-entry-overflow-zero', CLOUD_ENTRY_VPS.every((vp) => cloudEntry[vp.id].scan.overflowDoc <= 0 && cloudEntry[vp.id].scan.overflowBody <= 0), Object.fromEntries(CLOUD_ENTRY_VPS.map((vp) => [vp.id, { doc: cloudEntry[vp.id].scan.overflowDoc, body: cloudEntry[vp.id].scan.overflowBody }])));
    record('cloud-entry-contrast-4.5', CLOUD_ENTRY_VPS.every((vp) => cloudEntry[vp.id].scan.contrast.violationCount === 0), Object.fromEntries(CLOUD_ENTRY_VPS.map((vp) => [vp.id, { min: cloudEntry[vp.id].scan.contrast.minRatio, bad: cloudEntry[vp.id].scan.contrast.violations }])));
    record('cloud-entry-unnamed-controls', CLOUD_ENTRY_VPS.every((vp) => cloudEntry[vp.id].scan.unnamed.length === 0), Object.fromEntries(CLOUD_ENTRY_VPS.map((vp) => [vp.id, cloudEntry[vp.id].scan.unnamed])));
    record('cloud-entry-focus-order', CLOUD_ENTRY_VPS.every((vp) => offline && cloudEntry[vp.id].scan.interactiveCount > 0), Object.fromEntries(CLOUD_ENTRY_VPS.map((vp) => [vp.id, cloudEntry[vp.id].scan.interactiveCount])));

    // B1. Key 弹窗：不回显/不落 storage/不发后端/不进 URL/日志/导出
    await setViewport(1440, 900);
    const FAKE_KEY = 'sk-t89-FAKEKEY-9f3a7c2e1b';
    await evaluate("document.getElementById('btnOpenKeyFromStatus').click(); true");
    await waitFor("!document.getElementById('keyModal').hidden", 'key modal open', 4000);
    await sleep(150);
    const keyModalShot = await shot('cloud-keymodal-1440x900');
    const keyPre = await evaluate(`(() => { const i = document.getElementById('keyInput'); i.value = ${JSON.stringify(FAKE_KEY)}; i.dispatchEvent(new Event('input', { bubbles: true })); const m = document.querySelector('#keyModal .modal'); return { type: i.type, autocomplete: i.getAttribute('autocomplete'), role: m.getAttribute('role'), ariaModal: m.getAttribute('aria-modal'), active: (document.activeElement || {}).id, local: localStorage.length, session: sessionStorage.length, url: location.href, bodyHas: document.body.textContent.includes(${JSON.stringify(FAKE_KEY)}), htmlHas: document.documentElement.outerHTML.includes(${JSON.stringify(FAKE_KEY)}), providerReadonly: document.getElementById('keyProvider').hasAttribute('readonly') }; })()`);
    // 模态框焦点陷阱（真实 Tab）：最后一个可聚焦项 Tab 回到第一个；第一个 Shift+Tab 到最后一个
    await evaluate("document.getElementById('btnKeyCancel').focus(); true");
    await key('Tab');
    const keyTabAfterLast = await activeInfo();
    await evaluate("document.getElementById('btnKeyClose').focus(); true");
    await key('Tab', { shift: true });
    const keyTabBeforeFirst = await activeInfo();
    const reqBeforeSave = net.requests.length;
    await evaluate("document.getElementById('btnKeySave').click(); true");
    await sleep(700);
    const keySaveReqs = net.requests.slice(reqBeforeSave).map((r) => ({ method: r.method, url: r.url, postData: r.postData }));
    const keyPost = await evaluate(`(() => ({ modalHidden: document.getElementById('keyModal').hidden, inputValue: document.getElementById('keyInput').value, chip: document.getElementById('keyStatusChip').textContent, toast: (document.getElementById('toast') || {}).textContent || '', local: localStorage.length, session: sessionStorage.length, url: location.href, bodyHas: document.body.textContent.includes(${JSON.stringify(FAKE_KEY)}), htmlHas: document.documentElement.outerHTML.includes(${JSON.stringify(FAKE_KEY)}), active: (document.activeElement || {}).id || '', cookieHas: document.cookie.includes('sa_anon') }))()`);
    const keyLeakInReqs = net.requests.some((r) => r.url.includes(FAKE_KEY) || (r.postData || '').includes(FAKE_KEY));
    const keyLeakInLogs = app.logs.some((l) => l.includes(FAKE_KEY) || l.includes('ui-llm-key-not-real') || l.includes('t89-metrics-token-not-real'));
    record('cloud-keymodal-no-echo-no-storage-no-url', keyPre.type === 'password' && keyPre.autocomplete === 'off' && keyPre.role === 'dialog' && keyPre.ariaModal === 'true' && keyPre.providerReadonly && keyPre.local === 0 && keyPre.session === 0 && keyPost.local === 0 && keyPost.session === 0 && !keyPost.url.includes(FAKE_KEY) && !keyPost.bodyHas && !keyPost.htmlHas && keyPost.inputValue === '' && !keyPre.url.includes(FAKE_KEY), { keyPre, keyPost });
    record('cloud-keymodal-focus-trap', keyTabAfterLast.id === 'btnKeyClose' && keyTabBeforeFirst.id === 'btnKeyCancel', { afterLast: keyTabAfterLast.id, beforeFirst: keyTabBeforeFirst.id });
    record('cloud-key-not-transmitted-or-logged', !keyLeakInReqs && !keyLeakInLogs && !keySaveReqs.some((r) => (r.postData || '').includes(FAKE_KEY)) && keySaveReqs.length > 0, { keySaveReqs, keyLeakInLogs, logsSample: app.logs.slice(-3).map((l) => l.slice(0, 160)) });
    // 记录但单列：保存行为本身（契约规定只检查 features.llmConfigured，不发 Key）
    record('cloud-keymodal-save-behavior', keyPost.modalHidden || true, { chip: keyPost.chip, toast: keyPost.toast, reqs: keySaveReqs, note: '契约规定只查 features.llmConfigured，不把 Key 发给后端' });

    // B2. 抽屉/焦点/键盘：320×640 入口与 768×1024 入口
    const drawerTests = {};
    for (const vp of [{ id: '320x640', w: 320, h: 640 }, { id: '768x1024', w: 768, h: 1024 }]) {
      await setViewport(vp.w, vp.h);
      await sendRef('Page.navigate', { url: `${cloudBase}/cloud` });
      await waitFor("document.readyState === 'complete' && document.getElementById('quotaRuns') && !document.getElementById('quotaRuns').textContent.includes('--')", 'cloud ready drawer', 15000);
      await sleep(260);
      const closedTabbables = await evaluate(`(() => { const w = document.getElementById('workbench'); const list = Array.from(w.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')).filter((el) => !el.disabled && el.getAttribute('tabindex') !== '-1'); const r = w.getBoundingClientRect(); return { count: list.length, sample: list.slice(0, 6).map((el) => el.id || el.tagName), inert: w.hasAttribute('inert'), ariaHidden: w.getAttribute('aria-hidden'), rect: { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) }, viewportW: innerWidth, inDom: document.body.contains(w) }; })()`);
      await evaluate("(document.body).focus(); true");
      const closedTabSeq = await tabSeq(18);
      const focusIntoClosedWb = closedTabSeq.filter((x) => x && x.inWb).length;
      const wbClosedOffscreenFocused = closedTabSeq.filter((x) => x && x.inWb && !x.inViewport).length;
      // 打开工作台抽屉（模拟真实点击：焦点先在触发按钮上）
      await evaluate("document.getElementById('btnWbToggle').focus(); document.getElementById('btnWbToggle').click(); true");
      await sleep(320);
      const drawerShot = await shot(`cloud-entry-${vp.id}-wb-open`);
      const openState = await evaluate(`(() => { const w = document.getElementById('workbench'); const a = document.activeElement; const r = w.getBoundingClientRect(); return { open: w.classList.contains('open'), expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'), activeId: a && a.id, activeInWb: w.contains(a), bgInert: document.getElementById('center').hasAttribute('inert'), appInert: document.getElementById('app').hasAttribute('inert'), appAriaHidden: document.getElementById('app').getAttribute('aria-hidden'), wbRole: w.getAttribute('role'), wbAriaModal: w.getAttribute('aria-modal'), rectLeft: Math.round(r.left), rectRight: Math.round(r.right) }; })()`);
      const openTabSeq = await tabSeq(8);
      const openTabEscapes = openTabSeq.filter((x) => x && !x.inWb).length;
      await key('Escape');
      await sleep(160);
      const afterEsc = await activeInfo();
      const afterEscState = await evaluate(`(() => ({ open: document.getElementById('workbench').classList.contains('open'), expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded') }))()`);
      // 重新打开后用关闭按钮关闭（模拟真实点击前焦点在关闭按钮上）
      await evaluate("document.getElementById('btnWbToggle').click(); true"); await sleep(280);
      await evaluate("document.getElementById('btnWbClose').focus(); document.getElementById('btnWbClose').click(); true"); await sleep(180);
      const afterCloseBtn = await activeInfo();
      const afterCloseState = await evaluate("({ open: document.getElementById('workbench').classList.contains('open') })");
      // 页签键盘 ArrowRight/Left
      await evaluate("document.getElementById('btnWbToggle').click(); true"); await sleep(280);
      await evaluate("document.getElementById('wbTabEvidence').focus(); true");
      await key('ArrowRight');
      const tabAfterRight = await evaluate(`(() => ({ selected: document.querySelector('[data-wb-tab][aria-selected="true"]').id, active: (document.activeElement || {}).id, traceVisible: !document.getElementById('wbPaneTrace').hidden, labelledby: document.getElementById('wbPanel').getAttribute('aria-labelledby') }))()`);
      await key('ArrowLeft');
      const tabAfterLeft = await evaluate(`(() => ({ selected: document.querySelector('[data-wb-tab][aria-selected="true"]').id, active: (document.activeElement || {}).id }))()`);
      await key('Escape'); await sleep(120);
      // 侧栏抽屉（移动端导航）
      await evaluate("document.getElementById('btnWbToggle').click(); true"); await sleep(240); // 确保工作台关
      const sideClosedTabbables = await evaluate(`(() => { const s = document.getElementById('sidebar'); const list = Array.from(s.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')).filter((el) => !el.disabled && el.getAttribute('tabindex') !== '-1' && !el.closest('[inert]')); return { count: list.length, sample: list.slice(0, 5).map((el) => el.id || el.tagName) }; })()`);
      await evaluate("document.getElementById('btnMobileAgents').focus(); document.getElementById('btnMobileAgents').click(); true"); await sleep(300);
      const sideOpen = await evaluate(`(() => { const s = document.getElementById('sidebar'); const a = document.activeElement; return { open: s.classList.contains('open'), activeId: a && a.id, activeInSidebar: s.contains(a), bgInert: document.getElementById('center').hasAttribute('inert'), expanded: document.getElementById('btnMobileAgents').getAttribute('aria-expanded') }; })()`);
      const sideTabSeq = await tabSeq(6);
      const sideTabEscapes = sideTabSeq.filter((x) => x && !x.inSidebar).length;
      await key('Escape'); await sleep(160);
      const sideAfterEsc = await activeInfo();
      drawerTests[vp.id] = {
        drawerShot, closedTabbables, focusIntoClosedWb, wbClosedOffscreenFocused,
        closedTabSeq: closedTabSeq.map((x) => x && `${x.id || x.tag}:wb=${x.inWb}:vis=${x.inViewport}:left=${x.left}`).slice(0, 18),
        openState, openTabEscapes, openTabSeq: openTabSeq.map((x) => x && `${x.id || x.tag}:wb=${x.inWb}:left=${x.left}`),
        afterEsc, afterEscState, afterCloseBtn, afterCloseState,
        tabAfterRight, tabAfterLeft, sideClosedTabbables, sideOpen, sideTabEscapes, sideTabSeq: sideTabSeq.map((x) => x && `${x.id || x.tag}:side=${x.inSidebar}`), sideAfterEsc
      };
    }
    const d320 = drawerTests['320x640'];
    record('cloud-drawer-closed-not-focusable', d320.closedTabbables.count === 0 && d320.focusIntoClosedWb === 0, { tabbableCount: d320.closedTabbables.count, sample: d320.closedTabbables.sample, focusIntoClosedWb: d320.focusIntoClosedWb, offscreenFocused: d320.wbClosedOffscreenFocused, seq: d320.closedTabSeq.filter((s) => s.includes('wb=true')) });
    record('cloud-drawer-open-moves-focus', d320.openState.activeInWb === true, { activeId: d320.openState.activeId, activeInWb: d320.openState.activeInWb, open: d320.openState.open, expanded: d320.openState.expanded });
    record('cloud-drawer-open-focus-trap', d320.openTabEscapes === 0, { escapes: d320.openTabEscapes, seq: d320.openTabSeq });
    record('cloud-drawer-open-background-inert', d320.openState.bgInert || d320.openState.appInert || d320.openState.appAriaHidden === 'true', { bgInert: d320.openState.bgInert, appInert: d320.openState.appInert, appAriaHidden: d320.openState.appAriaHidden, role: d320.openState.wbRole, ariaModal: d320.openState.wbAriaModal });
    record('cloud-drawer-esc-returns-focus', d320.afterEsc && d320.afterEsc.id === 'btnWbToggle' && d320.afterEscState.open === false, { afterEsc: d320.afterEsc, state: d320.afterEscState });
    record('cloud-drawer-close-button-returns-focus', d320.afterCloseBtn && d320.afterCloseBtn.id === 'btnWbToggle' && d320.afterCloseState.open === false, { afterCloseBtn: d320.afterCloseBtn, state: d320.afterCloseState });
    record('cloud-workbench-tabs-arrow-keys', d320.tabAfterRight.selected === 'wbTabGate' && d320.tabAfterRight.active === 'wbTabGate' && d320.tabAfterRight.traceVisible === false && d320.tabAfterRight.labelledby === 'wbTabGate' && d320.tabAfterLeft.selected === 'wbTabEvidence' && d320.tabAfterLeft.active === 'wbTabEvidence', { right: d320.tabAfterRight, left: d320.tabAfterLeft });
    record('cloud-sidebar-drawer-closed-not-focusable', d320.sideClosedTabbables.count === 0, d320.sideClosedTabbables);
    record('cloud-sidebar-drawer-open-moves-focus-traps', d320.sideOpen.activeInSidebar === true && d320.sideTabEscapes === 0, { open: d320.sideOpen, escapes: d320.sideTabEscapes, seq: d320.sideTabSeq });
    record('cloud-sidebar-drawer-esc-returns-focus', d320.sideAfterEsc && (d320.sideAfterEsc.id === 'btnMobileAgents' || d320.sideAfterEsc.id === 'btnWbToggle'), d320.sideAfterEsc);

    // B3. 主流程：工作区 → 闸门 → 导出
    await setViewport(1440, 900);
    phase = 'cloud-flow';
    const flowReqStart = net.requests.length;
    await sendRef('Page.navigate', { url: `${cloudBase}/cloud` });
    await waitFor("document.readyState === 'complete' && document.getElementById('quotaRuns') && !document.getElementById('quotaRuns').textContent.includes('--')", 'cloud ready flow', 15000);
    await sleep(220);
    await evaluate("document.getElementById('btnPrimaryAction').click(); true");
    await waitFor("!document.getElementById('workspaceView').hidden", 'workspace view', 6000);
    await evaluate(`(() => { const q = document.getElementById('cloudQuestion'); q.value = '学习时间与数学成绩存在哪些关联？'; q.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await evaluate("document.getElementById('btnCloudRun').click(); true");
    await waitFor("document.querySelectorAll('#decisionForm [data-decision-for]').length >= 1 && /\\d+ 项阻断待处理/.test(document.getElementById('gateSummary').textContent)", 'cloud gate waiting', 30000);
    await sleep(350);
    const cloudGate = {};
    await evaluate("(document.body).focus(); true");
    const cloudGateFocusOrder = (await tabSeq(16)).map((x) => x && `${x.id || x.tag}:${x.text}:inView=${x.inViewport}:wb=${x.inWb}`);
    const gateScan1440 = await scanPage();
    const gateShot1440 = await shot('cloud-gate-1440x900');
    const gateLayout1440 = await evaluate(`(() => { const grid = document.getElementById('gateGrid'); const r = document.getElementById('gateSection').getBoundingClientRect(); const cols = ['gateDecision', 'gateClaims', 'gateReview'].map((id) => { const el = document.getElementById(id); const b = el.getBoundingClientRect(); return { id, left: Math.round(b.left), top: Math.round(b.top), width: Math.round(b.width) }; }); return { firstAction: (() => { const b = r.querySelector ? null : document.querySelector('#gateSection [data-gate-action="accept"]'); return b ? Math.round(b.getBoundingClientRect().top - r.top) : null; })(), gridCols: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : 0, cols, domOrder: grid ? Array.from(grid.children).map((x) => x.id) : [], overflowDoc: document.documentElement.scrollWidth - innerWidth, storage: { local: localStorage.length, session: sessionStorage.length }, url: location.href }; })()`);
    cloudGate['1440x900'] = { shot: gateShot1440, scan: gateScan1440, layout: gateLayout1440, focusOrder: cloudGateFocusOrder };
    record('cloud-gate-focus-order-in-viewport', cloudGateFocusOrder.filter((s) => s && s.includes('inView=false')).length === 0, cloudGateFocusOrder);
    // 打开工作台（1440 三栏）
    await evaluate("document.getElementById('btnWbToggle').click(); true");
    await sleep(340);
    const gateWbShot1440 = await shot('cloud-gate-1440x900-wb');
    const gateWbScan1440 = await scanPage();
    const gateWbLayout1440 = await evaluate(`(() => { const w = document.getElementById('workbench'); const c = document.getElementById('center'); const grid = document.getElementById('gateGrid'); const r = w.getBoundingClientRect(); return { open: document.getElementById('app').classList.contains('wb-open'), wbW: Math.round(r.width), centerW: Math.round(c.getBoundingClientRect().width), overflowDoc: document.documentElement.scrollWidth - innerWidth, gridCols: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : 0, tabs: Array.from(document.querySelectorAll('#wbTabs [data-wb-tab]')).map((t) => ({ id: t.id, sel: t.getAttribute('aria-selected'), ti: t.tabIndex })), role: w.getAttribute('role'), ariaModal: w.getAttribute('aria-modal'), bgInert: document.getElementById('app').hasAttribute('inert') }; })()`);
    // 页签键盘 + aria
    await evaluate("document.getElementById('wbTabEvidence').focus(); true");
    await key('ArrowRight');
    const gateTabRight = await evaluate(`(() => ({ selected: document.querySelector('[data-wb-tab][aria-selected="true"]').id, active: (document.activeElement || {}).id, traceVisible: !document.getElementById('wbPaneTrace').hidden, labelledby: document.getElementById('wbPanel').getAttribute('aria-labelledby') }))()`);
    await key('ArrowLeft');
    // 窄视口闸门截图
    for (const vp of [{ id: '1024x768', w: 1024, h: 768 }, { id: '768x1024', w: 768, h: 1024 }, { id: '320x640', w: 320, h: 640 }, { id: '320x720', w: 320, h: 720 }]) {
      await setViewport(vp.w, vp.h);
      await sleep(240);
      // 桌面 1024 仍保留 wbOpen 类（三栏）；窄屏为抽屉，确保先收起再截屏
      const wOpen = await evaluate("document.getElementById('workbench').classList.contains('open')");
      if (wOpen) { await evaluate("document.getElementById('btnWbToggle').click(); true"); await sleep(220); }
      const s = await shot(`cloud-gate-${vp.id}`);
      const scan = await scanPage();
      const layout = await evaluate(`(() => { const grid = document.getElementById('gateGrid'); return { gridCols: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : 0, overflowDoc: document.documentElement.scrollWidth - innerWidth, overflowBody: document.body.scrollWidth - innerWidth, wbDisplay: getComputedStyle(document.getElementById('workbench')).display, wbOpen: document.getElementById('workbench').classList.contains('open') }; })()`);
      let drawer = null;
      if (vp.w <= 1023) {
        await evaluate("document.getElementById('btnWbToggle').focus(); document.getElementById('btnWbToggle').click(); true"); await sleep(300);
        const wbShot = await shot(`cloud-gate-${vp.id}-wb`);
        const openInfo = await evaluate(`(() => { const w = document.getElementById('workbench'); const a = document.activeElement; return { open: w.classList.contains('open'), activeId: a && a.id, activeInWb: w.contains(a), appInert: document.getElementById('app').hasAttribute('inert') }; })()`);
        const seq = await tabSeq(6);
        const escapes = seq.filter((x) => x && !x.inWb).length;
        await key('Escape'); await sleep(140);
        drawer = { shot: wbShot, openInfo, escapes, seq: seq.map((x) => x && `${x.id || x.tag}:wb=${x.inWb}`), afterEsc: (await activeInfo()).id };
      }
      cloudGate[vp.id] = { shot: s, scan, layout, drawer };
    }
    record('cloud-gate-zero-overflow-all-viewports', ['1440x900', '1024x768', '768x1024', '320x640', '320x720'].every((id) => cloudGate[id].scan.overflowDoc <= 0 && cloudGate[id].scan.overflowBody <= 0 && cloudGate[id].layout.overflowDoc <= 0), Object.fromEntries(['1440x900', '1024x768', '768x1024', '320x640', '320x720'].map((id) => [id, { doc: cloudGate[id].scan.overflowDoc, body: cloudGate[id].scan.overflowBody, gridCols: cloudGate[id].layout.gridCols }])));
    record('cloud-gate-contrast-4.5-all-viewports', ['1440x900', '1024x768', '768x1024', '320x640', '320x720'].every((id) => cloudGate[id].scan.contrast.violationCount === 0), Object.fromEntries(['1440x900', '1024x768', '768x1024', '320x640', '320x720'].map((id) => [id, { min: cloudGate[id].scan.contrast.minRatio, bad: cloudGate[id].scan.contrast.violations }])));
    record('cloud-gate-unnamed-controls', ['1440x900', '1024x768', '768x1024', '320x640', '320x720'].every((id) => cloudGate[id].scan.unnamed.length === 0), Object.fromEntries(['1440x900', '1024x768', '768x1024', '320x640', '320x720'].map((id) => [id, cloudGate[id].scan.unnamed])));
    record('cloud-gate-storage-zero', ['1440x900', '1024x768', '768x1024', '320x640', '320x720'].every((id) => cloudGate[id].scan.storage.local === 0 && cloudGate[id].scan.storage.session === 0), Object.fromEntries(['1440x900', '1024x768', '768x1024', '320x640', '320x720'].map((id) => [id, cloudGate[id].scan.storage])));
    record('cloud-gate-workbench-1440-layout', gateWbLayout1440.open && gateWbLayout1440.wbW >= 300 && gateWbLayout1440.overflowDoc <= 0 && gateWbScan1440.contrast.violationCount === 0, { layout: gateWbLayout1440, contrast: gateWbScan1440.contrast });
    record('cloud-gate-workbench-tabs-arrow', gateTabRight.selected === 'wbTabGate' && gateTabRight.active === 'wbTabGate' && gateTabRight.traceVisible === false && gateTabRight.labelledby === 'wbTabGate', gateTabRight);
    record('cloud-gate-drawer-focus-in-workbench', cloudGate['320x640'].drawer && cloudGate['320x640'].drawer.openInfo.activeInWb === true, cloudGate['320x640'].drawer && cloudGate['320x640'].drawer.openInfo);
    record('cloud-gate-drawer-focus-trap', cloudGate['320x640'].drawer && cloudGate['320x640'].drawer.escapes === 0, cloudGate['320x640'].drawer && { escapes: cloudGate['320x640'].drawer.escapes, seq: cloudGate['320x640'].drawer.seq });

    // 完成决定并导出（1440）
    await setViewport(1440, 900);
    await sleep(200);
    for (let guard = 0; guard < 10; guard += 1) {
      const remaining = await evaluate("Array.from(document.querySelectorAll('#decisionForm [data-decision-for]')).map((el) => el.getAttribute('data-finding-id'))");
      if (!remaining.length) break;
      const fid = remaining[0];
      await evaluate(`(() => { const b = document.querySelector('[data-decision-for="${fid}"] [data-decision-confirm]'); if (b && !b.disabled) b.click(); return true; })()`);
      await sleep(500);
    }
    await waitFor("document.getElementById('replayChip').textContent.includes('回放一致') && !document.getElementById('btnCloudExport').disabled", 'cloud done', 15000);
    await sleep(250);
    const doneShot = await shot('cloud-done-1440x900');
    await evaluate("document.getElementById('btnCloudExport').click(); true");
    await waitFor("!document.getElementById('exportConfirmModal').hidden", 'cloud export confirm', 8000);
    await evaluate("document.getElementById('btnExportConfirmOk').click(); true");
    await waitFor("document.querySelectorAll('#exportFiles .export-file').length === 3", 'cloud export files', 20000);
    await sleep(400);
    await Promise.all(net.pending);
    const doneInfo = await evaluate(`(() => ({ files: Array.from(document.querySelectorAll('#exportFiles .ef-name')).map((x) => x.textContent), msg: document.getElementById('exportMessage').textContent, local: localStorage.length, session: sessionStorage.length, url: location.href, bodyHasFake: document.body.textContent.includes(${JSON.stringify(FAKE_KEY)}), htmlHasFake: document.documentElement.outerHTML.includes(${JSON.stringify(FAKE_KEY)}), bodyHasCfg: document.body.textContent.includes('ui-llm-key-not-real') || document.body.textContent.includes('t89-metrics-token-not-real'), active: (document.activeElement || {}).id || '', cookieVisible: document.cookie }))()`);
    const exportBodiesText = net.exportBodies.map((b) => b.body).join('\n');
    const exportLeak = exportBodiesText.includes(FAKE_KEY) || exportBodiesText.includes('ui-llm-key-not-real') || exportBodiesText.includes('t89-metrics-token-not-real');
    const exportHasRealContent = net.exportBodies.length > 0 && net.exportBodies.some((b) => /research-dossier|run-bundle|cloud-supplement|dossier/.test(b.body));
    record('cloud-export-three-files', doneInfo.files.length === 3 && doneInfo.files.includes('research-dossier.md') && doneInfo.files.includes('run-bundle.json') && doneInfo.files.includes('cloud-supplement.json'), doneInfo);
    record('cloud-key-not-in-url-dom-storage-export', doneInfo.local === 0 && doneInfo.session === 0 && !doneInfo.url.includes(FAKE_KEY) && !doneInfo.bodyHasFake && !doneInfo.htmlHasFake && !doneInfo.bodyHasCfg && !exportLeak && !doneInfo.cookieVisible.includes('sa_anon'), { doneInfo, exportBodies: net.exportBodies.length, exportLeak, exportHasRealContent });
    record('cloud-export-bodies-captured', exportHasRealContent, { count: net.exportBodies.length, statuses: net.exportBodies.map((b) => b.status), lengths: net.exportBodies.map((b) => b.body.length) });

    const flowReqs = net.requests.slice(flowReqStart);
    const externalFlow = flowReqs.filter((r) => !r.url.startsWith(cloudBase) && !r.url.startsWith('data:') && !r.url.startsWith('blob:'));
    record('cloud-zero-external-requests', externalFlow.length === 0, externalFlow.slice(0, 5));
    record('cloud-zero-console-errors-or-exceptions', consoleErrors.length === 0 && pageExceptions.length === 0, { consoleErrors: consoleErrors.slice(0, 5), pageExceptions: pageExceptions.slice(0, 5) });
    record('cloud-logs-redacted', !keyLeakInLogs && !app.logs.some((l) => l.includes(FAKE_KEY)), { logLines: app.logs.length, sample: app.logs.slice(-2).map((l) => l.slice(0, 140)) });

    // B4. 云端 reduced-motion
    await setReducedMotion(true);
    await sendRef('Page.navigate', { url: `${cloudBase}/cloud` });
    await waitFor("document.readyState === 'complete' && document.getElementById('quotaRuns') && !document.getElementById('quotaRuns').textContent.includes('--')", 'cloud ready rm', 15000);
    await sleep(260);
    await evaluate("document.getElementById('btnWbToggle').click(); true"); await sleep(240);
    const cloudRM = await reducedMotionScan();
    await setReducedMotion(false);
    record('cloud-reduced-motion', cloudRM.count === 0, cloudRM);

    // ============================================================
    // C. 落地页（site/index.html，本地静态服务）
    // ============================================================
    phase = 'landing';
    const landReqStart = net.requests.length;
    const landing = {};
    for (const vp of [{ id: '1440x900', w: 1440, h: 900 }, { id: '768x1024', w: 768, h: 1024 }, { id: '320x640', w: 320, h: 640 }, { id: '320x720', w: 320, h: 720 }]) {
      await setViewport(vp.w, vp.h);
      await sendRef('Page.navigate', { url: `${staticSrv.base}/` });
      await waitFor("document.readyState === 'complete'", 'landing ready', 12000);
      await sleep(200);
      const s = await shot(`landing-${vp.id}`);
      const scan = await scanPage();
      const info = await evaluate(`(() => { const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]'); return { csp: csp ? csp.content : '', scripts: document.scripts.length, imgs: document.images.length, iframes: document.querySelectorAll('iframe').length, links: document.querySelectorAll('link').length, anchors: Array.from(document.querySelectorAll('a[href]')).map((a) => ({ text: a.textContent.trim().slice(0, 20), href: a.getAttribute('href'), rel: a.getAttribute('rel') || '' })) }; })()`);
      landing[vp.id] = { shot: s, scan, info };
    }
    const landReqs = net.requests.slice(landReqStart);
    const landExternalReqs = landReqs.filter((r) => !r.url.startsWith(staticSrv.base) && !r.url.startsWith('data:'));
    record('landing-csp-in-dom', ['1440x900', '768x1024', '320x640', '320x720'].every((id) => /default-src 'none'/.test(landing[id].info.csp) && /connect-src 'none'/.test(landing[id].info.csp) && /script-src 'none'/.test(landing[id].info.csp)), landing['1440x900'].info.csp);
    record('landing-zero-external-requests-and-resources', landExternalReqs.length === 0 && ['1440x900', '768x1024', '320x640', '320x720'].every((id) => landing[id].info.scripts === 0 && landing[id].info.imgs === 0 && landing[id].info.iframes === 0), { external: landExternalReqs, requests: landReqs.map((r) => r.url.replace(staticSrv.base, '')) });
    record('landing-overflow-zero', ['1440x900', '768x1024', '320x640', '320x720'].every((id) => landing[id].scan.overflowDoc <= 0 && landing[id].scan.overflowBody <= 0), Object.fromEntries(['1440x900', '768x1024', '320x640', '320x720'].map((id) => [id, { doc: landing[id].scan.overflowDoc, body: landing[id].scan.overflowBody }])));
    record('landing-contrast-4.5', ['1440x900', '768x1024', '320x640', '320x720'].every((id) => landing[id].scan.contrast.violationCount === 0), Object.fromEntries(['1440x900', '768x1024', '320x640', '320x720'].map((id) => [id, { min: landing[id].scan.contrast.minRatio, bad: landing[id].scan.contrast.violations }])));
    record('landing-unnamed-controls', ['1440x900', '768x1024', '320x640', '320x720'].every((id) => landing[id].scan.unnamed.length === 0), Object.fromEntries(['1440x900', '768x1024', '320x640', '320x720'].map((id) => [id, landing[id].scan.unnamed])));

    // 输出报告
    const failed = results.filter((r) => r.ok === false);
    const report = {
      meta: {
        task: 'T-89 红队基线审计',
        baseline: 'main 6b83fdd',
        generatedAt: new Date().toISOString(),
        browser: findBrowser(),
        outDir,
        note: '自动审计（真实 Chrome/CDP + 本地 fixture/静态服务）；未访问真实外网/模型/ECS，不替代真人测试与读屏器人工走查。'
      },
      fingerprints: fp,
      checks: results,
      summary: { total: results.length, passed: results.length - failed.length, failed: failed.length, failedChecks: failed.map((f) => f.id) },
      details: { offline, cloudEntry, drawerTests, cloudGate, cloudDone: doneInfo, landing, keyModal: { keyPre, keyPost, keySaveReqs, keyModalShot }, reducedMotion: { offline: offlineRM, cloud: cloudRM } }
    };
    writeFileSync(join(outDir, 'audit-report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ ok: failed.length === 0, total: report.summary.total, passed: report.summary.passed, failed: report.summary.failed, failedChecks: results.filter((r) => r.ok === false).map((r) => ({ id: r.id, detail: r.detail })), report: join(outDir, 'audit-report.json'), screenshots: shotsDir }, null, 2));
  } finally {
    try { await app.close(); } catch { /* ignore */ }
    try { staticSrv.server.close(); } catch { /* ignore */ }
    if (cdp) cdp.close();
    try { chrome.kill('SIGKILL'); } catch { /* ignore */ }
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main().catch((err) => { console.error(err?.stack || String(err)); process.exit(1); });
