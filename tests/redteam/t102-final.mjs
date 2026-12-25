// T-102 红队终审（独立复核；只写 --out 证据目录，默认 private/t102；不改产品代码/测试/release/site/design）。
// 覆盖：
//  1) 七条门禁复跑（selftest >=228、cloud >=133、Node >=320、g3 25/25、t30a --strict --no-network openP0/P1=0、t30b 4 视口、perf_budget）
//     + 既有红队回归（t90 98/0/2、t92 115/115、t89 60/60、t97 0 失败、t101_audit 20/20）；
//  2) 独立视觉/交互走查（云端/离线/落地页 1440/1024/768/320：入口、运行、等待人工、工作台四页签、导出预览、回放时间线、命令面板/帮助），真实截图；
//  3) 性能（离线/云端首屏、CLS、CTA 就绪、首屏 JS gzip、CSS 余量；与 T-100/T-101 数字对比）；
//  4) 发布一致性（四份指纹与文档/site/index.html/g3_material_check/deploy_release 一致；legacy 逐字节不变；构建两次一致）；
//  5) 部署就绪（deploy_release dry-run；SSH 不可用记 not-run + 真实错误；--online 只读探测线上旧指纹）；
//  6) 「连续 3 轮无新增 P0/P1」证据汇总与遗留风险分级（P0/P1/P2）。
// 口径：自动审计 + 本地 fixture + 真实 Chrome/CDP；不是真人测试、不是读屏器人工走查、不是真机/跨浏览器验收、不是部署后公网验收。
// 用法：CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t102-final.mjs [--out private/t102] [--online] [--fail-on-residual] [--sections all|gates,regression,visual,perf,release,deploy]
// 退出码：存在严重级别 P0/P1 的检查失败（ok:false）退出 1；--fail-on-residual 时若仍有遗留 P1 也退出 1；否则 0。
// not-run（如 SSH 不可用）记 ok:null，不伪造成功，也不计入失败。
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { createCloudApp } from '../../server/app.js';
import { loadConfig } from '../../server/config.js';
import { parseOpenAlexResponse } from '../../server/adapters/retrieval/openalex.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

let outDir = join(root, 'private/t102');
let online = false;
let failOnResidual = false;
let sections = ['gates', 'regression', 'visual', 'perf', 'release', 'deploy'];
for (let i = 2; i < process.argv.length; i += 1) {
  const a = process.argv[i];
  if (a === '--out') outDir = resolve(process.argv[++i]);
  else if (a === '--online') online = true;
  else if (a === '--fail-on-residual') failOnResidual = true;
  else if (a === '--sections') {
    const v = String(process.argv[++i] || 'all');
    sections = v === 'all' ? ['gates', 'regression', 'visual', 'perf', 'release', 'deploy'] : v.split(',').map((x) => x.trim()).filter(Boolean);
  }
}
const has = (s) => sections.includes(s);
const reportsDir = join(outDir, 'reports');
const shotsDir = join(outDir, 'shots');
mkdirSync(reportsDir, { recursive: true });
mkdirSync(shotsDir, { recursive: true });

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const short = (h) => `${h.slice(0, 8)}…${h.slice(-4)}`;
const readText = (rel) => readFileSync(join(root, rel), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  const cands = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return cands.find((p) => existsSync(p)) || '';
}
function extractJson(text) {
  const s = String(text || '');
  const i = s.indexOf('{');
  const j = s.lastIndexOf('}');
  if (i < 0 || j <= i) return null;
  try { return JSON.parse(s.slice(i, j + 1)); } catch { return null; }
}
function run(args, { timeout = 600000, cmd = process.execPath, extraEnv = {} } = {}) {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', timeout, maxBuffer: 128 * 1024 * 1024, env: { ...process.env, ...extraEnv } });
  return {
    command: [cmd, ...args].join(' '), status: r.status, signal: r.signal || null,
    stdout: r.stdout || '', stderr: r.stderr || '', ms: Date.now() - t0,
    error: r.error ? String(r.error.message || r.error) : null
  };
}
const trimErr = (r) => String(r.error || r.stderr || r.stdout || '').split(/\r?\n/).filter(Boolean).slice(-4).join(' | ').slice(0, 400);

const checks = [];
function record(id, area, severity, ok, detail) {
  checks.push({ id, area, severity, ok: ok === null || ok === undefined ? null : Boolean(ok), detail: detail === undefined ? null : detail });
}
const failed = (sev) => checks.filter((c) => c.severity === sev && c.ok === false);

// 当前候选（T-101，main 2781f3c）锁定指纹
const EXPECT = {
  legacy: { file: 'release/study-agent.html', bytes: 699675, sha256: '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba' },
  harness: { file: 'release/study-agent-harness.html', bytes: 925829, sha256: 'fe57c77a962b2c33c5fdc15fe95bb64cf0326b7d6f2baf24c3e0043bc0948dad' },
  cloud: { file: 'release/study-agent-cloud.html', bytes: 294813, sha256: '2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09' },
  site: { file: 'site/index.html', bytes: 32924, sha256: 'f2ef20cdc01250d87eeb262c57fe6911ec23f6c619b07e37b5feb4bdcea17327' }
};
// 线上仍为 T-97 部署的 T-96 候选（只读核对用）
const ONLINE_T96 = {
  '/': { bytes: 42619, sha256: '74bedeaa48f24d025a5948a8a4675f1ba3131ef1c0a3862af461818b4a07a67c' },
  '/harness': { bytes: 954598, sha256: '2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2' },
  '/study-agent.html': { bytes: 954598, sha256: '2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2' },
  '/cloud': { bytes: 344573, sha256: 'a7202c777c797c0d820ebb195d79621eebdf1b1b52b74bfe798b04e0f8f93f06' }
};
const T100 = { offlineFirst: 94.9, cloudFirst: 88.0, cloudCtaDelta: 0.0, offlineCls: 0.0243, cloudCls: 0.0, cloudSyncJsGzip: 13233, offlineSyncJsGzip: 1347, cloudBytes: 294600, cloudGzip: 76366, harnessBytes: 952365, harnessGzip: 224516 };
const T101 = { offlineFirst: 96.4, cloudFirst: 89.0, cloudCtaDelta: 0.0, offlineCls: 0.0, cloudCls: 0.0, cloudBytes: 294813, cloudGzip: 76471, harnessBytes: 928312, harnessGzip: 222698, siteBytes: 34054, siteGzip: 10183 };

const chrome = findChrome();
const extraEnv = chrome ? { CHROME_BIN: chrome } : {};

// ---------- 本地云端 fixture（仅用于本地 UI/性能审计，不访问外网/真实模型） ----------
const OA = { results: [{ id: 'https://openalex.org/W9101', doi: 'https://doi.org/10.1234/ui.1001', display_name: 'Study time and mathematics achievement: an observational analysis', publication_year: 2024, authorships: [{ author: { display_name: 'Ada Lovelace' } }], primary_location: { source: { display_name: 'Journal of Learning Analytics' }, landing_page_url: 'https://example.org/ui/1001' }, abstract_inverted_index: { This: [0], study: [1, 3], examines: [2], time: [4], and: [5], mathematics: [6], achievement: [7], in: [8], observational: [9], 'data.': [10] } }] };
const CR = { message: { items: [{ DOI: '10.1234/ui.1001', title: ['Study time and mathematics achievement: an observational analysis'], author: [{ given: 'Ada', family: 'Lovelace' }], issued: { 'date-parts': [[2024]] }, 'container-title': ['Journal of Learning Analytics'], URL: 'https://example.org/ui/cr1001', abstract: '<jats:p>Longer Crossref abstract about study time and mathematics achievement.</jats:p>' }, { DOI: '10.1234/ui.2002', title: ['Second record on student outcomes'], author: [{ given: 'Marie', family: 'Curie' }], issued: { 'date-parts': [[2020]] }, 'container-title': ['Research Methods Quarterly'], URL: 'https://example.org/ui/cr2002', abstract: '<jats:p>Second record abstract.</jats:p>' }] } };
const ARXIV = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom"><entry><id>http://arxiv.org/abs/2409.13740v1</id><published>2024-09-17T00:00:00Z</published><title>Language agents achieve superhuman synthesis of scientific knowledge</title><summary>PaperQA2 uses tools and evidence gathering for scientific literature question answering.</summary><author><name>FutureHouse Authors</name></author></entry></feed>`;
const validId = parseOpenAlexResponse(OA, { retrievedAt: '2026-12-20T00:00:00.000Z' })[0].id;
const llmOkText = JSON.stringify({ summary: 'UI 模型建议（untrusted）', suggestedClaims: [{ text: `基于真实检索记录的草稿建议 [${validId}]`, evidenceIds: [validId] }, { text: '编造引用 10.9999/ui.fake', evidenceIds: [validId] }], reviewNotes: ['建议核对全文与样本局限'] });
const jsonRes = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
function sse(text) {
  const enc = new TextEncoder();
  const stream = new ReadableStream({ start(c) {
    const mid = Math.max(1, Math.floor(text.length / 2));
    for (const p of [text.slice(0, mid), text.slice(mid)]) c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`));
    c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 50, completion_tokens: 20 } })}\n\n`));
    c.enqueue(enc.encode('data: [DONE]\n\n')); c.close();
  } });
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
function makeFetch() {
  return async (url) => {
    const u = new URL(String(url));
    if (u.hostname === 'api.openalex.org') return jsonRes(OA);
    if (u.hostname === 'api.crossref.org') return jsonRes(CR);
    if (u.hostname === 'export.arxiv.org') return new Response(ARXIV, { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    if (u.hostname === 'llm.example.test') return sse(llmOkText);
    throw new Error(`unexpected host ${u.hostname}`);
  };
}
async function startCloud() {
  const tmp = mkdtempSync(join(tmpdir(), 't102-cloud-data-'));
  // CLOUD_STEP_DELAY_MS=120：让“运行中”状态在本地 fixture 下稳定可截（仅影响视觉走查的截图时序，不影响入口性能测量）
  const env = { DATA_DIR: tmp, NODE_ENV: 'test', CLOUD_METRICS_TOKEN: 't102-metrics', LLM_KEY: 't102-key-not-real', LLM_BASE_URL: 'https://llm.example.test/v1', LLM_MODEL: 'ui-model', CLOUD_LLM_INPUT_USD_PER_1K: '1', CLOUD_LLM_OUTPUT_USD_PER_1K: '2', CLOUD_LLM_TIMEOUT_MS: '1000', CLOUD_LLM_MAX_RETRIES: '0', CLOUD_RETRIEVAL_TIMEOUT_MS: '1000', CLOUD_RETRIEVAL_RETRIES: '0', CLOUD_RETRIEVAL_MIN_INTERVAL_OPENALEX_MS: '0', CLOUD_RETRIEVAL_MIN_INTERVAL_CROSSREF_MS: '0', CLOUD_RETRIEVAL_MIN_INTERVAL_ARXIV_MS: '0', CLOUD_STEP_DELAY_MS: '120' };
  const config = loadConfig(env, { root, dataDir: tmp });
  const app = createCloudApp({ root, config, fetchImpl: makeFetch(), logStream: { write() {} }, sleep: async () => {} });
  await app.listen(0, '127.0.0.1');
  return { app, tmp, base: `http://127.0.0.1:${app.port}`, close: async () => { try { await app.close({ drainMs: 100 }); } catch { /* ignore */ } try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ } } };
}

class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('CDP ws error'))); });
    this.ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id) { const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); clearTimeout(p.t); if (m.error) p.rej(new Error(`${p.method}: ${m.error.message}`)); else p.res(m.result); return; }
      for (const fn of this.handlers.get(m.method) || []) { try { fn(m.params); } catch { /* ignore */ } }
    });
  }
  send(method, params = {}, sessionId) { const id = this.id++; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId; return new Promise((res, rej) => { const t = setTimeout(() => { this.pending.delete(id); rej(new Error(method + ' timeout')); }, 30000); this.pending.set(id, { res, rej, t, method }); this.ws.send(JSON.stringify(msg)); }); }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

async function launchChrome(extraArgs = []) {
  const profile = mkdtempSync(join(tmpdir(), 't102-chrome-'));
  const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--disable-background-networking', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profile}`, ...extraArgs, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const pf = join(profile, 'DevToolsActivePort');
  const t0 = Date.now();
  while (!existsSync(pf)) { if (Date.now() - t0 > 20000) throw new Error('chrome start timeout'); await sleep(50); }
  const [port, wsPath] = readFileSync(pf, 'utf8').trim().split(/\r?\n/);
  const cdp = new CDP(`ws://127.0.0.1:${port}${wsPath}`);
  await cdp.open();
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const sid = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  const send = (m, p = {}) => cdp.send(m, p, sid);
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  const cleanup = async () => {
    try { cdp.close(); } catch { /* ignore */ }
    try { proc.kill('SIGKILL'); } catch { /* ignore */ }
    await sleep(100);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
  };
  return { cdp, proc, profile, send, cleanup };
}

// 视觉扫描（与既有 selftest/cloud smoke 同口径：仅可见元素；排除 hidden/sr-only/inert/视口外）
const VISUAL_SCAN = `(() => {
  const isClippedSr = (st) => /rect\\(0(px)?[,\\s]+0(px)?[,\\s]+0(px)?[,\\s]+0(px)?\\)/.test(String(st.clip || ''));
  const vis = (el) => { if (!el || el.nodeType !== 1) return false; if (el.closest('[hidden]') || el.closest('.sr-only') || el.closest('[inert]')) return false; const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0 || isClippedSr(st)) return false; const r = el.getBoundingClientRect(); if (r.width <= 2 || r.height <= 2) return false; if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false; return true; };
  const els = Array.from(document.querySelectorAll('body *')).filter(vis);
  const emojiRe = new RegExp('[\\\\u{1F000}-\\\\u{1FAFF}\\\\u{2600}-\\\\u{27BF}]', 'u');
  let gradientCount = 0, shadowCount = 0, radiusOver = 0;
  const emoji = [], small = [], heavy = [], gradientSamples = [], shadowSamples = [], radiusSamples = [];
  for (const el of els) {
    const st = getComputedStyle(el);
    if (st.backgroundImage && st.backgroundImage !== 'none') { gradientCount += 1; if (gradientSamples.length < 3) gradientSamples.push(String(el.className || el.id || el.tagName).slice(0, 40)); }
    if (st.boxShadow && st.boxShadow !== 'none') { shadowCount += 1; if (shadowSamples.length < 3) shadowSamples.push(String(el.className || el.id || el.tagName).slice(0, 40)); }
    const rbRaw = String(st.borderTopLeftRadius || ''); const rb = parseFloat(rbRaw) || 0; const rr = el.getBoundingClientRect();
    // 圆角上限 10px 针对卡片/按钮/面板；圆形点（6px、50%）与计数徽标（999px/20px）不计
    if (rb > 10.01 && !rbRaw.includes('%') && rb < 100 && rr.width > 24 && rr.height > 24) { radiusOver += 1; if (radiusSamples.length < 3) radiusSamples.push(String(el.className || el.id || el.tagName).slice(0, 40) + ':' + rb); }
    const txt = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue || '').join('').trim();
    if (txt && emojiRe.test(txt)) emoji.push(txt.slice(0, 24));
    if (txt && parseFloat(st.fontSize) < 12) small.push({ txt: txt.slice(0, 20), fs: st.fontSize, cls: String(el.className || '').slice(0, 30) });
    if (txt && Number(st.fontWeight) >= 700) heavy.push({ txt: txt.slice(0, 20), fw: st.fontWeight, cls: String(el.className || '').slice(0, 24) });
  }
  const clipped = [];
  for (const el of els) {
    if (!el.matches('button, h1, h2, .wb-tab, .we-label, .chip, .btn, .entry-sub, .welcome-lead, .sub, .lead')) continue;
    if (el.matches('.mc-en, .mc-agents *')) continue;
    const st = getComputedStyle(el);
    if (st.textOverflow === 'ellipsis') continue;
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) clipped.push({ tag: el.tagName.toLowerCase(), id: el.id || '', cls: String(el.className || '').slice(0, 30), text: String(el.textContent || '').trim().slice(0, 28), sw: el.scrollWidth, cw: el.clientWidth });
  }
  const touchBad = [], touchNarrow = [];
  for (const el of document.querySelectorAll('a[href], button, summary, [role="button"], [role="tab"], input, select, textarea')) {
    if (el.disabled || el.type === 'hidden') continue;
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect();
    const w = Math.round(r.width * 10) / 10, h = Math.round(r.height * 10) / 10;
    const item = { tag: el.tagName.toLowerCase(), id: el.id || null, cls: typeof el.className === 'string' ? el.className.slice(0, 36) : '', text: String(el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24), w, h };
    if (h < 40) touchBad.push(item);
    if (w < 40) touchNarrow.push(item);
  }
  const topbar = document.querySelector('.topbar');
  const topbarR = topbar ? topbar.getBoundingClientRect() : null;
  const overlap = [];
  if (topbar) {
    const kids = Array.from(topbar.children).filter(vis).map((el) => ({ el, r: el.getBoundingClientRect() }));
    for (let i = 0; i < kids.length; i += 1) for (let j = i + 1; j < kids.length; j += 1) {
      const a = kids[i].r, b = kids[j].r;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 2 && oy > 2) overlap.push({ a: kids[i].el.className || kids[i].el.id, b: kids[j].el.className || kids[j].el.id, ox: Math.round(ox), oy: Math.round(oy) });
    }
  }
  const bs = getComputedStyle(document.body); const fs = parseFloat(bs.fontSize); const lh = parseFloat(bs.lineHeight);
  const title = document.getElementById('entryTitle') || document.getElementById('hero-title') || document.getElementById('welcomeTitle') || document.querySelector('h1');
  return {
    body: { fs, lhRatio: fs ? +(lh / fs).toFixed(2) : 0, ff: bs.fontFamily.slice(0, 90), fvn: bs.fontVariantNumeric },
    title: title ? { text: title.textContent.trim().slice(0, 60), fs: getComputedStyle(title).fontSize, fw: getComputedStyle(title).fontWeight } : null,
    gradientCount, shadowCount, radiusOver, emoji, small, smallCount: small.length, heavy, heavyCount: heavy.length,
    gradientSamples, shadowSamples, radiusSamples, clipped: clipped.slice(0, 8), clippedCount: clipped.length,
    touchBad: touchBad.slice(0, 8), touchBadCount: touchBad.length, touchNarrow: touchNarrow.slice(0, 6), touchNarrowCount: touchNarrow.length,
    topbar: topbarR ? { h: Math.round(topbarR.height), overflow: Math.round(topbar.scrollWidth - topbar.clientWidth), overlap } : null,
    overflow: { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth },
    storage: [localStorage.length, sessionStorage.length]
  };
})()`;

const STYLE_OK = (v) => Boolean(v && v.gradientCount === 0 && v.shadowCount === 0 && v.radiusOver === 0 && v.emoji.length === 0 && v.smallCount === 0 && v.heavyCount === 0);
const OVERFLOW_OK = (v) => Boolean(v && v.overflow.doc <= 1 && v.overflow.body <= 1);

// ---------- 独立视觉/交互走查 ----------
async function runVisualAudit(cloudBase) {
  const results = [];
  const add = (id, severity, ok, detail) => results.push({ id, area: 'visual', severity, ok: Boolean(ok), detail: detail === undefined ? null : detail });
  const shotFiles = [];
  const session = await launchChrome();
  const { cdp, send, cleanup } = session;
  let consoleErrors = []; let pageExceptions = []; let requests = [];
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push({ type: p.type, args: (p.args || []).map((a) => a.value || a.description || a.type).join(' ').slice(0, 200) }); });
  cdp.on('Runtime.exceptionThrown', (p) => { pageExceptions.push(String(p.exceptionDetails && (p.exceptionDetails.exception && p.exceptionDetails.exception.description || p.exceptionDetails.text) || 'exception').slice(0, 240)); });
  cdp.on('Network.requestWillBeSent', (p) => { const u = String(p.request && p.request.url || ''); requests.push(u); });
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'eval'); return r.result?.value; };
  const waitFor = async (expr, desc, timeout = 15000) => { const st = Date.now(); let last = ''; while (Date.now() - st < timeout) { try { if (await ev(`Boolean(${expr})`)) return true; } catch (e) { last = e.message; } await sleep(60); } throw new Error(`waitFor timeout: ${desc}${last ? ' (' + last + ')' : ''}`); };
  const shot = async (name) => { try { const r = await send('Page.captureScreenshot', { format: 'png' }); if (r?.data) { writeFileSync(join(shotsDir, name), Buffer.from(r.data, 'base64')); shotFiles.push(name); } } catch { /* ignore */ } };
  const setViewport = async (w, h) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(140); };
  const press = async (key) => { const vk = key === 'Escape' ? 27 : 0; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); await sleep(70); };
  const resetCapture = () => { consoleErrors = []; pageExceptions = []; requests = []; };
  const externalRequests = () => requests.filter((u) => /^https?:\/\//i.test(u) && !/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(u));
  const scan = () => ev(VISUAL_SCAN);
  const paletteLayout = (palId) => ev(`((id) => {
    const p = document.getElementById(id);
    const items = Array.from(p.querySelectorAll('.hp-item'));
    const layout = items.map((el) => { const r = el.getBoundingClientRect(); const m = el.querySelector('.hp-item-main'); const mr = m ? m.getBoundingClientRect() : null; return { id: el.id, disabled: el.disabled, y: Math.round(r.y), h: Math.round(r.height), mainH: mr ? Math.round(mr.height) : 0, scrollH: el.scrollHeight, clientH: el.clientHeight }; });
    let overlapCount = 0; const overlaps = [];
    for (let i = 0; i < layout.length - 1; i += 1) { const over = layout[i].y + layout[i].mainH - layout[i + 1].y; if (over > 1) { overlapCount += 1; if (overlaps.length < 4) overlaps.push({ a: layout[i].id, b: layout[i + 1].id, px: over }); } }
    const shrunk = layout.filter((x) => x.mainH > x.h + 1).length;
    const clipped = layout.filter((x) => x.scrollH > x.clientH + 1).length;
    const disabled = layout.filter((x) => x.disabled).length;
    const list = p.querySelector('.hp-list'); const lr = list.getBoundingClientRect();
    return { itemCount: layout.length, disabledCount: disabled, listH: Math.round(lr.height), listScrollH: list.scrollHeight, overlapCount, overlaps, shrunkCount: shrunk, clippedCount: clipped, minItemH: Math.min(...layout.map((x) => x.h)), maxMainH: Math.max(...layout.map((x) => x.mainH)) };
  })(${JSON.stringify(palId)})`);
  const navigate = async (url, readyExpr, desc, timeout = 20000) => { await send('Network.clearBrowserCookies'); await send('Page.navigate', { url }); await waitFor(readyExpr, desc, timeout); await sleep(260); };
  const newPage = async (url) => { await send('Page.navigate', { url: 'about:blank' }); await sleep(80); };

  let siteServer = null;
  try {
    await setViewport(1440, 900);
    const VIEWPORTS = [[1440, 900], [1024, 768], [768, 1024], [320, 640]];
    const summary = { landing: {}, offline: {}, cloud: {} };
    const siteHtmlBuf = readFileSync(join(root, 'site/index.html'));
    const harnessHtmlBuf = readFileSync(join(root, 'release/study-agent-harness.html'));
    siteServer = createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      const send = (buf) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(buf); };
      if (u.pathname === '/harness' || u.pathname === '/study-agent-harness.html') return send(harnessHtmlBuf);
      return send(siteHtmlBuf);
    });
    await new Promise((r) => siteServer.listen(0, '127.0.0.1', r));
    const landingBase = `http://127.0.0.1:${siteServer.address().port}`;

    // ================= 落地页 =================
    for (const [w, h] of VIEWPORTS) {
      const tag = `${w}x${h}`;
      await setViewport(w, h);
      resetCapture();
      await navigate(landingBase + '/', "document.readyState === 'complete' && document.getElementById('hero-title')", 'landing ready');
      await shot(`landing-${tag}-entry.png`);
      const v = await scan();
      const cta = await ev(`(() => { const a = document.querySelector('.cta .btn.primary'); const b = document.querySelector('.cta .btn.ghost'); const info = (el) => el ? (() => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return { text: el.textContent.trim(), href: el.getAttribute('href'), w: Math.round(r.width), h: Math.round(r.height), vis: s.display !== 'none' && s.visibility !== 'hidden' && r.width > 1 && r.height > 1 && r.top >= 0 && r.bottom <= innerHeight }; })() : null; return { primary: info(a), cloud: info(b) }; })()`);
      const ext = externalRequests();
      const okCta = Boolean(cta.primary && cta.primary.vis && cta.primary.href === '/study-agent.html' && cta.cloud && cta.cloud.vis && cta.cloud.href === '/cloud' && (w > 1024 ? cta.primary.h >= 32 : cta.primary.h >= 40));
      add(`landing-entry-${tag}`, 'P1', OVERFLOW_OK(v) && STYLE_OK(v) && v.clippedCount === 0 && okCta && consoleErrors.length === 0 && pageExceptions.length === 0 && ext.length === 0,
        { viewport: tag, overflow: v.overflow, style: { gradientCount: v.gradientCount, shadowCount: v.shadowCount, radiusOver: v.radiusOver, smallCount: v.smallCount, heavyCount: v.heavyCount, emoji: v.emoji.length, clipped: v.clipped, title: v.title, body: v.body }, cta, consoleErrors, pageExceptions, externalRequests: ext, touchNarrow: w <= 1024 ? { count: v.touchNarrowCount, sample: v.touchNarrow } : null, shot: `landing-${tag}-entry.png` });
      if (w <= 1024) add(`landing-touch-${tag}`, 'P1', v.touchBadCount === 0, { heightLt40: v.touchBadCount, sample: v.touchBad, note: '触控下限 40px；宽度 <40 的内联文字链接记为 P2 观察' });
      if (w <= 1024) add(`landing-touch-narrow-${tag}`, 'P2', v.touchNarrowCount === 0, { widthLt40: v.touchNarrowCount, sample: v.touchNarrow, note: 'T-98.2 复评 P2-c：页脚内联文字链接「隐私」约 24×40（高 40、宽 24），非阻断', shot: `landing-${tag}-entry.png` });
      summary.landing[tag] = { shot: `landing-${tag}-entry.png`, overflow: v.overflow, gradientCount: v.gradientCount, shadowCount: v.shadowCount, smallCount: v.smallCount, heavyCount: v.heavyCount, clippedCount: v.clippedCount, touchLt40: w <= 1024 ? v.touchBadCount : null, touchNarrow: w <= 1024 ? v.touchNarrowCount : null, cta };
    }

    // ================= 离线 Harness =================
    for (const [w, h] of VIEWPORTS) {
      const tag = `${w}x${h}`;
      await setViewport(w, h);
      resetCapture();
      await navigate(pathToFileURL(join(root, 'release/study-agent-harness.html')).href, "window.__harnessLazyReady === true && document.getElementById('harnessPalette') && document.getElementById('harnessHelp')", 'offline lazy ready', 20000);
      await shot(`offline-${tag}-entry.png`);
      const entry = await scan();
      const entryInfo = await ev(`(() => { const d = document.getElementById('btnLoadDemo'); const q = document.getElementById('btnQuickProfile'); const info = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return { text: el.textContent.trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), vis: s.display !== 'none' && s.visibility !== 'hidden' && r.width > 1 && r.height > 1 && r.top >= 0 && r.bottom <= innerHeight, disabled: Boolean(el.disabled) }; }; return { demo: info(d), quick: info(q), status: document.getElementById('statusChip').textContent.trim(), topbarH: Math.round(document.querySelector('.topbar').getBoundingClientRect().height) }; })()`);
      const entryExt = externalRequests();
      add(`offline-entry-${tag}`, 'P1', OVERFLOW_OK(entry) && STYLE_OK(entry) && entry.clippedCount === 0 && Boolean(entryInfo.demo && entryInfo.demo.vis && !entryInfo.demo.disabled) && consoleErrors.length === 0 && pageExceptions.length === 0 && entryExt.length === 0 && entry.storage[0] === 0 && entry.storage[1] === 0,
        { viewport: tag, overflow: entry.overflow, style: { gradientCount: entry.gradientCount, shadowCount: entry.shadowCount, radiusOver: entry.radiusOver, smallCount: entry.smallCount, heavyCount: entry.heavyCount, emoji: entry.emoji.length, clipped: entry.clipped, title: entry.title, body: entry.body }, entryInfo, consoleErrors, pageExceptions, externalRequests: entryExt, storage: entry.storage, shot: `offline-${tag}-entry.png` });
      if (w <= 1024) add(`offline-touch-entry-${tag}`, 'P1', entry.touchBadCount === 0, { heightLt40: entry.touchBadCount, sample: entry.touchBad, note: '宽度 <40 的内联文字链接记为 P2 观察' });
      if (w === 320) {
        const hint = await ev(`(() => Array.from(document.querySelectorAll('#welcomeEntries .we-hint')).map((el) => { const r = el.getBoundingClientRect(); return { text: el.textContent.trim().slice(0, 24), w: Math.round(r.width), h: Math.round(r.height) }; }))()`);
        const narrow = hint.filter((x) => x.w < 80 && x.h > 100);
        add('offline-entry-320-hint-narrow', 'P2', narrow.length === 0, { hints: hint, narrowCount: narrow.length, note: 'T-98.2 复评 P2-a：320 入口卡描述列过窄（约 49px 宽/多行换行）；标题与 CTA 完整、无裁切、无溢出', shot: 'offline-320x640-entry.png' });
      }

      // 命令面板
      await ev("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); true");
      await waitFor("!document.getElementById('harnessPalette').hidden", 'offline palette open');
      await sleep(160);
      await shot(`offline-${tag}-palette.png`);
      const pal = await ev(`(() => { const p = document.getElementById('harnessPalette'); const items = Array.from(p.querySelectorAll('.hp-item')); const r = p.querySelector('.hp-dialog').getBoundingClientRect(); return { open: !p.hidden, items: items.length, disabled: items.filter((x) => x.disabled).length, hasKbd: items.some((x) => x.querySelector('.hp-kbd')), inViewport: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, focusInDialog: Boolean(document.activeElement && p.contains(document.activeElement)), overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
      const palLayout = await paletteLayout('harnessPalette');
      await ev("(() => { const l = document.querySelector('#harnessPalette .hp-list'); l.scrollTop = l.scrollHeight; return true; })()");
      await sleep(160);
      await shot(`offline-${tag}-palette-disabled.png`);
      await ev("(() => { const l = document.querySelector('#harnessPalette .hp-list'); l.scrollTop = 0; return true; })()");
      add(`offline-palette-layout-${tag}`, 'P1', palLayout.overlapCount === 0 && palLayout.shrunkCount === 0,
        { ...palLayout, rootCause: '.hp-list 为 flex column 且 .hp-item 未设 flex-shrink:0；列表溢出时禁用项被压缩到 40/44px，小于三行内容（label+hint+reason 52–86px），相邻条目文本重叠', shot: `offline-${tag}-palette-disabled.png` });
      await press('Escape'); await sleep(120);
      const palClosed = await ev("document.getElementById('harnessPalette').hidden");
      // 帮助
      await ev("window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true, cancelable: true })); true");
      await waitFor("!document.getElementById('harnessHelp').hidden", 'offline help open');
      await sleep(160);
      await shot(`offline-${tag}-help.png`);
      const help = await ev(`(() => { const h = document.getElementById('harnessHelp'); const rows = Array.from(h.querySelectorAll('.help-row')); const r = h.querySelector('.hp-dialog').getBoundingClientRect(); const descs = Array.from(h.querySelectorAll('.help-desc')).map((el) => Math.round(el.getBoundingClientRect().width)); return { open: !h.hidden, rows: rows.length, descMinW: descs.length ? Math.min(...descs) : null, inViewport: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
      await press('Escape'); await sleep(120);
      const helpClosed = await ev("document.getElementById('harnessHelp').hidden");
      add(`offline-palette-help-${tag}`, 'P1', Boolean(pal.open && pal.items >= 9 && pal.hasKbd && pal.inViewport && palClosed && help.open && help.rows >= 5 && help.inViewport && helpClosed),
        { palette: pal, paletteClosed: palClosed, help, helpClosed, shots: [`offline-${tag}-palette.png`, `offline-${tag}-palette-disabled.png`, `offline-${tag}-help.png`] });
      if (w === 320) add('offline-help-320-desc-narrow', 'P2', Boolean(help.descMinW != null && help.descMinW >= 120), { descMinWidth: help.descMinW, note: '320 快捷键帮助行右侧说明列过窄（多行折行，可读但观感偏挤；无重叠/无溢出）', shot: 'offline-320x640-help.png' });

      // 运行内置演示 → 等待人工
      await ev("(() => { const b = document.getElementById('btnLoadDemo'); if (!b) throw new Error('no btnLoadDemo'); b.focus(); b.click(); return true; })()");
      let runningShot = null;
      for (let i = 0; i < 60; i += 1) {
        const st = await ev("document.getElementById('statusChip').textContent.trim()");
        if (/运行|进行|阶段/.test(st) && !/等待人工|待运行|完成|失败/.test(st)) { await shot(`offline-${tag}-running.png`); runningShot = { captured: true, status: st }; break; }
        await sleep(25);
      }
      await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", 'offline waiting human', 30000);
      await sleep(380);
      await shot(`offline-${tag}-waiting-human.png`);
      const gate = await scan();
      const gateInfo = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const acts = () => Array.from(document.querySelectorAll('[data-decision-for][data-decision-status="open"] [data-gate-action], [data-gate-action]')).filter((b) => { const r = b.getBoundingClientRect(); return r.width > 1 && r.height > 1; });
        const info = () => { const first = acts()[0]; const fr = first ? first.getBoundingClientRect() : null; return { status: document.getElementById('statusChip').textContent.trim(), decisionItems: document.querySelectorAll('[data-decision-for]').length, openBlockers: document.querySelectorAll('[data-decision-for][data-decision-status="open"][data-decision-severity="blocker"]').length, actionCount: acts().length, firstAction: first ? { text: first.textContent.trim().slice(0, 30), h: Math.round(fr.height), vis: fr.top >= 0 && fr.bottom <= innerHeight, focused: document.activeElement === first } : null }; };
        const before = info();
        let jumped = null;
        if (before.firstAction && !before.firstAction.vis) {
          const bar = document.querySelector('#alertSlot .gate-fixed-bar .gfb-btn, #alertSlot .gate-fixed-bar button');
          if (bar) { bar.click(); await sleep(650); const after = info(); const active = document.activeElement; jumped = { clicked: true, barText: bar.textContent.trim(), ...after, focusInDecision: Boolean(active && active.closest && active.closest('[data-decision-for]')) }; }
        }
        return { ...before, jumped, firstVisible: Boolean((jumped ? jumped.firstAction && jumped.firstAction.vis : before.firstAction && before.firstAction.vis)) };
      })()`);
      if (gateInfo.jumped) await shot(`offline-${tag}-waiting-human-jump.png`);
      add(`offline-waiting-human-${tag}`, 'P1', OVERFLOW_OK(gate) && STYLE_OK(gate) && gate.clippedCount === 0 && gateInfo.decisionItems >= 1 && gateInfo.actionCount >= 1 && gateInfo.firstAction && gateInfo.firstVisible && (w > 1024 || gateInfo.firstAction.h >= 40),
        { viewport: tag, gateInfo, overflow: gate.overflow, style: { gradientCount: gate.gradientCount, shadowCount: gate.shadowCount, radiusOver: gate.radiusOver, smallCount: gate.smallCount, heavyCount: gate.heavyCount, clipped: gate.clipped }, runningShot, shot: `offline-${tag}-waiting-human.png`, jumpShot: gateInfo.jumped ? `offline-${tag}-waiting-human-jump.png` : null });
      if (w <= 1024) add(`offline-touch-waiting-${tag}`, 'P1', gate.touchBadCount === 0, { heightLt40: gate.touchBadCount, sample: gate.touchBad });

      // 工作台四页签（等待人工态）
      const wb = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const app = document.getElementById('app');
        if (app.classList.contains('wb-closed')) { document.getElementById('btnWbToggle').click(); await sleep(260); }
        const tabs = Array.from(document.querySelectorAll('#wbTabs [data-wb-tab]')).map((t) => ({ k: t.getAttribute('data-wb-tab'), label: Array.from(t.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim() }));
        const panes = {};
        for (const k of ['artifacts', 'evidence', 'gate', 'trace']) {
          const el = document.querySelector('#wbTabs [data-wb-tab="' + k + '"]');
          if (!el) { panes[k] = { ok: false }; continue; }
          el.click(); await sleep(260);
          const fresh = document.querySelector('#wbTabs [data-wb-tab="' + k + '"]');
          const panel = document.getElementById('wbPanel');
          const r = panel ? panel.getBoundingClientRect() : null;
          panes[k] = { selected: Boolean(fresh && fresh.getAttribute('aria-selected') === 'true'), nonEmpty: Boolean(panel && panel.textContent.trim().length > 0), visible: Boolean(r && r.width > 1 && r.height > 1), textLen: panel ? panel.textContent.trim().length : 0, overflow: document.documentElement.scrollWidth - innerWidth };
          window.__t102wb = window.__t102wb || {};
          window.__t102wb[k] = panes[k];
        }
        // 键盘方向键切换页签（离线页签点击后会重渲染，需重新查询并聚焦新节点）
        document.querySelector('#wbTabs [data-wb-tab="artifacts"]').click(); await sleep(180);
        const freshA = document.querySelector('#wbTabs [data-wb-tab="artifacts"]'); freshA.focus();
        freshA.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await sleep(180);
        const sel1 = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]')?.getAttribute('data-wb-tab');
        const focus1 = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-wb-tab');
        const cur = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]') || document.activeElement;
        if (cur && cur.dispatchEvent) cur.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })); await sleep(180);
        const sel2 = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]')?.getAttribute('data-wb-tab');
        const evtab = document.querySelectorAll('#evtab-claims, #evtab-evidences').length;
        return { tabs, panes, arrow: { sel1, focus1, sel2 }, evtab, overflow: document.documentElement.scrollWidth - innerWidth, wbOpen: !app.classList.contains('wb-closed') };
      })()`);
      await sleep(80);
      // 截图四页签
      for (const k of ['artifacts', 'evidence', 'gate', 'trace']) {
        await ev(`(() => { const el = document.querySelector('#wbTabs [data-wb-tab="${k}"]'); if (el) el.click(); return true; })()`);
        await sleep(220);
        await shot(`offline-${tag}-wb-${k}.png`);
      }
      const wbOk = wb.tabs.map((t) => t.k).join(',') === 'artifacts,evidence,gate,trace' && wb.tabs.map((t) => t.label).join(',') === '产物,证据与主张,审稿闸门,运行轨迹' && Object.values(wb.panes).every((p) => p.selected && p.nonEmpty && p.visible && p.overflow <= 1) && wb.arrow.sel1 === 'evidence' && wb.arrow.focus1 === 'evidence' && wb.arrow.sel2 === 'artifacts' && wb.overflow <= 1;
      add(`offline-workbench-tabs-${tag}`, 'P1', wbOk, { ...wb, shots: ['artifacts', 'evidence', 'gate', 'trace'].map((k) => `offline-${tag}-wb-${k}.png`) });

      // 关闭工作台 → 交叉链路（主张 → 证据 → 返回主张）→ 处理阻断项到完成
      const cross = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        document.getElementById('wbtab-evidence').click(); await sleep(240);
        const ct = document.getElementById('evtab-claims'); if (ct) { ct.click(); await sleep(280); }
        const row = document.querySelector('#wbPanel .wb-claim[data-claim="clm-011"]');
        if (!row) return { jump: false, rowFound: false };
        row.click(); await sleep(360);
        const detail = document.querySelector('#wbPanel [data-claim-detail]');
        const jbtn = detail ? detail.querySelector('[data-harness-jump-evidence]') : null;
        if (!jbtn) return { jump: false, rowFound: true, detailFound: Boolean(detail), jbtnFound: false };
        jbtn.focus(); jbtn.click(); await sleep(700);
        const card = document.querySelector('#evPanel .ev-full[data-evidence-id="ev-004"], #wbPanel .ev-full[data-evidence-id="ev-004"]');
        const back = document.getElementById('wbCrosslinkBack');
        const jumped = { backShown: Boolean(back && !back.hidden && back.textContent.includes('来自')), target: Boolean(card && card.classList.contains('is-crosslink-target')), backText: back ? back.textContent : '' };
        const bb = back ? back.querySelector('[data-crosslink-back]') : null;
        let returned = {};
        if (bb) { bb.focus(); bb.click(); await sleep(520); const row2 = document.querySelector('#wbPanel .wb-claim[data-claim="clm-011"]'); returned = { backGone: !document.getElementById('wbCrosslinkBack'), selected: Boolean(row2 && row2.getAttribute('aria-pressed') === 'true'), focused: Boolean(row2 && document.activeElement === row2) }; }
        const close = document.getElementById('btnWbClose'); if (close) close.click(); await sleep(180);
        return { jump: true, rowFound: true, jbtnFound: true, jumped, returned };
      })()`);
      add(`offline-crosslink-${tag}`, 'P1', Boolean(cross.jump && cross.jbtnFound && cross.jumped.backShown && cross.jumped.target && cross.returned.backGone && cross.returned.selected && cross.returned.focused), cross);
      for (let guard = 0; guard < 8; guard += 1) {
        const ids = await ev("Array.from(document.querySelectorAll('[data-decision-for][data-decision-status=\"open\"][data-decision-severity=\"blocker\"]')).map((el) => el.getAttribute('data-decision-for'))");
        if (!ids.length) break;
        const fid = ids[0];
        await ev(`(() => { const b = document.querySelector('[data-gate-action="accept"][data-finding="${fid}"]'); if (b) b.click(); return Boolean(b); })()`);
        await sleep(240);
        await waitFor(`!document.querySelector('[data-decision-for="${fid}"][data-decision-status="open"][data-decision-severity="blocker"]')`, 'offline decision applied', 10000);
      }
      await waitFor("document.querySelector('#finalizeCard [data-export]') && !document.querySelector('#finalizeCard [data-export]').disabled", 'offline done export enabled', 20000);
      await sleep(360);
      await shot(`offline-${tag}-done.png`);

      // 回放时间线 + [ ] 定位
      const replayOpen = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const app = document.getElementById('app');
        if (app.classList.contains('wb-closed')) { document.getElementById('btnWbToggle').click(); await sleep(220); }
        document.getElementById('wbtab-artifacts').click(); await sleep(200);
        let toggle = document.querySelector('#wbReplayBox [data-t994-replay-toggle]');
        if (!toggle) { await sleep(320); toggle = document.querySelector('#wbReplayBox [data-t994-replay-toggle]'); }
        const hasToggle = Boolean(toggle);
        if (toggle) { toggle.click(); await sleep(360); }
        const tl = document.getElementById('wbReplayTimeline');
        const rows = tl ? Array.from(tl.querySelectorAll('.wbr-tl-item[data-replay-seq]')) : [];
        const r = tl ? tl.getBoundingClientRect() : null;
        return { hasToggle, rows: rows.length, timelineVisible: Boolean(r && r.width > 1 && r.height > 1), seqsOk: rows.length > 0 && rows.every((x) => Number.isInteger(Number(x.getAttribute('data-replay-seq'))) && x.textContent.trim().length > 0), overflow: document.documentElement.scrollWidth - innerWidth };
      })()`);
      await shot(`offline-${tag}-replay.png`);
      const replay = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const press = (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
        press(']'); await sleep(280);
        const b1 = { activeTrace: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('trace-item')), ann: document.getElementById('routeAnnounce').textContent };
        press(']'); await sleep(280);
        const b2 = { activeEv: Boolean(document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-evidence-id')), ann: document.getElementById('routeAnnounce').textContent };
        press(']'); await sleep(280);
        const b3 = { activeClaim: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('wb-claim')), ann: document.getElementById('routeAnnounce').textContent };
        press('['); await sleep(280);
        const b4 = { activeEv: Boolean(document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-evidence-id')), ann: document.getElementById('routeAnnounce').textContent };
        return { b1, b2, b3, b4, overflow: document.documentElement.scrollWidth - innerWidth };
      })()`);
      await shot(`offline-${tag}-replay-target.png`);
      add(`offline-replay-timeline-${tag}`, 'P1', Boolean(replayOpen.hasToggle && replayOpen.rows > 0 && replayOpen.timelineVisible && replayOpen.seqsOk && replay.b1.activeTrace && /第 1 \/ 3 个回放目标/.test(replay.b1.ann) && replay.b2.activeEv && /第 2 \/ 3 个回放目标/.test(replay.b2.ann) && replay.b3.activeClaim && /第 3 \/ 3 个回放目标/.test(replay.b3.ann) && replay.b4.activeEv && /第 2 \/ 3 个回放目标/.test(replay.b4.ann) && replay.overflow <= 1 && replayOpen.overflow <= 1), { ...replayOpen, ...replay, shots: [`offline-${tag}-replay.png`, `offline-${tag}-replay-target.png`] });

      // 导出预览
      await ev("(() => { const c = document.getElementById('btnWbClose'); if (c) c.click(); return true; })()");
      await sleep(180);
      await ev("(() => { const ex = document.querySelector('#finalizeCard [data-export], #alertSlot [data-export]'); if (ex) { ex.focus(); ex.click(); } return Boolean(ex); })()");
      await waitFor("!document.getElementById('exportModal').hidden", 'offline export modal', 8000);
      await ev("(() => { const tb = document.getElementById('btnTogglePreview'); if (tb) tb.click(); return Boolean(tb); })()");
      await sleep(320);
      await shot(`offline-${tag}-export-preview.png`);
      const exp = await ev(`(() => { const pre = document.querySelector('#exportPreviewBox pre'); const rowsExp = Array.from(document.querySelectorAll('#exportModal .manifest li')).map((li) => li.textContent.replace(/\\s+/g, ' ').trim()); const modal = document.getElementById('exportModal'); const r = modal.querySelector('.modal')?.getBoundingClientRect() || modal.getBoundingClientRect(); return { modalOpen: !modal.hidden, hasToggle: Boolean(document.getElementById('btnTogglePreview')), previewVisible: Boolean(pre && pre.getBoundingClientRect().height > 1), preLen: pre ? pre.textContent.length : -1, hashes: rowsExp.filter((r2) => /SHA-256 [0-9a-f]{64}/.test(r2)).length, overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
      await ev("(() => { const close = document.getElementById('btnCloseModal'); if (close) close.click(); return Boolean(close); })()");
      await sleep(180);
      exp.closed = await ev("document.getElementById('exportModal').hidden");
      add(`offline-export-preview-${tag}`, 'P1', Boolean(exp.modalOpen && exp.hasToggle && exp.previewVisible && exp.preLen > 100 && exp.hashes >= 3 && exp.closed && exp.overflow <= 1), { ...exp, shot: `offline-${tag}-export-preview.png` });

      // 汇总状态
      const end = await ev("({ consoleErrors: 0, storage: [localStorage.length, sessionStorage.length], loads: window.__harnessLazyLoads, ready: window.__harnessLazyReady === true })");
      const extAll = externalRequests();
      add(`offline-console-storage-${tag}`, 'P1', consoleErrors.length === 0 && pageExceptions.length === 0 && extAll.length === 0 && end.storage[0] === 0 && end.storage[1] === 0 && end.loads === 1 && end.ready,
        { consoleErrors, pageExceptions, externalRequests: extAll, storage: end.storage, loads: end.loads, ready: end.ready });
      summary.offline[tag] = { entry: entryInfo, palette: pal, paletteLayout: palLayout, help, waiting: gateInfo, workbench: wb, cross, replay: { rows: replayOpen.rows, hasToggle: replayOpen.hasToggle, timelineVisible: replayOpen.timelineVisible }, export: exp, runningShot, shots: shotFiles.filter((f) => f.startsWith(`offline-${tag}-`)) };
    }

    // ================= 云端 =================
    for (const [w, h] of VIEWPORTS) {
      const tag = `${w}x${h}`;
      await setViewport(w, h);
      resetCapture();
      await navigate(`${cloudBase}/cloud`, "document.getElementById('keyStatusChip') && document.getElementById('keyStatusChip').textContent.includes('已配置') && document.getElementById('btnPrimaryAction') && !document.getElementById('btnPrimaryAction').disabled", 'cloud session ready', 15000);
      await sleep(160);
      await shot(`cloud-${tag}-entry.png`);
      const entry = await scan();
      const entryInfo = await ev(`(() => { const b = document.getElementById('btnPrimaryAction'); const r = b.getBoundingClientRect(); const s = getComputedStyle(b); const q = document.getElementById('quotaRuns'); const qr = q.getBoundingClientRect(); return { text: b.textContent.trim(), h: Math.round(r.height), vis: s.display !== 'none' && s.visibility !== 'hidden' && r.width > 1 && r.height > 1 && r.top >= 0 && r.bottom <= innerHeight, disabled: b.disabled, quota: q.textContent.trim(), quotaVis: qr.width > 1 && qr.height > 1, title: document.getElementById('entryTitle').textContent.trim(), topbarH: Math.round(document.querySelector('.topbar').getBoundingClientRect().height) }; })()`);
      const entryExt = externalRequests();
      add(`cloud-entry-${tag}`, 'P1', OVERFLOW_OK(entry) && STYLE_OK(entry) && entry.clippedCount === 0 && Boolean(entryInfo.vis && !entryInfo.disabled && entryInfo.quotaVis) && consoleErrors.length === 0 && pageExceptions.length === 0 && entryExt.length === 0 && entry.storage[0] === 0 && entry.storage[1] === 0,
        { viewport: tag, overflow: entry.overflow, style: { gradientCount: entry.gradientCount, shadowCount: entry.shadowCount, radiusOver: entry.radiusOver, smallCount: entry.smallCount, heavyCount: entry.heavyCount, emoji: entry.emoji.length, clipped: entry.clipped, title: entry.title, body: entry.body }, entryInfo, consoleErrors, pageExceptions, externalRequests: entryExt, storage: entry.storage, shot: `cloud-${tag}-entry.png` });
      if (w <= 1024) add(`cloud-touch-entry-${tag}`, 'P1', entry.touchBadCount === 0, { heightLt40: entry.touchBadCount, sample: entry.touchBad, note: '宽度 <40 的内联文字链接记为 P2 观察' });

      // 命令面板 / 帮助
      await ev("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); true");
      await waitFor("!document.getElementById('cloudPalette').hidden", 'cloud palette open');
      await sleep(160);
      await shot(`cloud-${tag}-palette.png`);
      const pal = await ev(`(() => { const p = document.getElementById('cloudPalette'); const items = Array.from(p.querySelectorAll('.hp-item')); const r = p.querySelector('.hp-dialog').getBoundingClientRect(); return { open: !p.hidden, items: items.length, disabled: items.filter((x) => x.disabled).length, hasKbd: items.some((x) => x.querySelector('.hp-kbd')), inViewport: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, focusInDialog: Boolean(document.activeElement && p.contains(document.activeElement)), overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
      const palLayout = await paletteLayout('cloudPalette');
      await ev("(() => { const l = document.querySelector('#cloudPalette .hp-list'); l.scrollTop = l.scrollHeight; return true; })()");
      await sleep(160);
      await shot(`cloud-${tag}-palette-disabled.png`);
      await ev("(() => { const l = document.querySelector('#cloudPalette .hp-list'); l.scrollTop = 0; return true; })()");
      add(`cloud-palette-layout-${tag}`, 'P1', palLayout.overlapCount === 0 && palLayout.shrunkCount === 0,
        { ...palLayout, rootCause: '.hp-list 为 flex column 且 .hp-item 未设 flex-shrink:0；列表溢出时禁用项被压缩到 40px，小于三行内容（label+hint+reason 52px），相邻条目文本重叠', shot: `cloud-${tag}-palette-disabled.png` });
      await press('Escape'); await sleep(120);
      const palClosed = await ev("document.getElementById('cloudPalette').hidden");
      await ev("window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true, cancelable: true })); true");
      await waitFor("!document.getElementById('cloudHelp').hidden", 'cloud help open');
      await sleep(160);
      await shot(`cloud-${tag}-help.png`);
      const help = await ev(`(() => { const h = document.getElementById('cloudHelp'); const rows = Array.from(h.querySelectorAll('.help-row')); const r = h.querySelector('.hp-dialog').getBoundingClientRect(); return { open: !h.hidden, rows: rows.length, inViewport: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, overflow: document.documentElement.scrollWidth - innerWidth }; })()`);
      await press('Escape'); await sleep(120);
      const helpClosed = await ev("document.getElementById('cloudHelp').hidden");
      add(`cloud-palette-help-${tag}`, 'P1', Boolean(pal.open && pal.items >= 7 && pal.hasKbd && pal.inViewport && palClosed && help.open && help.rows >= 5 && help.inViewport && helpClosed),
        { palette: pal, paletteClosed: palClosed, help, helpClosed, shots: [`cloud-${tag}-palette.png`, `cloud-${tag}-help.png`] });

      // 进入工作区并运行到等待人工
      await ev("document.getElementById('btnPrimaryAction').click(); true");
      await waitFor("!document.getElementById('workspaceView').hidden && document.getElementById('cloudQuestion')", 'cloud workspace', 6000);
      await ev("(() => { const q = document.getElementById('cloudQuestion'); q.value = 'T-102 审计问题：学习时间与数学成绩关联'; q.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btnCloudRun').click(); return true; })()");
      let runningShot = null;
      for (let i = 0; i < 80; i += 1) {
        const st = await ev("({ cs: document.getElementById('cloudStatus').textContent.trim(), sc: document.getElementById('streamStateChip') ? document.getElementById('streamStateChip').textContent.trim() : '' })");
        const txt = `${st.cs} ${st.sc}`;
        if (/运行|进行|阶段|排队/.test(txt) && !/等待人工|已完成|待运行|加载中/.test(txt)) { await shot(`cloud-${tag}-running.png`); runningShot = { captured: true, status: st.cs || st.sc }; break; }
        await sleep(25);
      }
      await waitFor("document.querySelectorAll('#decisionForm [data-decision-for]').length >= 1 && /项阻断待处理/.test(document.getElementById('gateSummary').textContent)", 'cloud gate waiting', 25000);
      await sleep(280);
      await shot(`cloud-${tag}-waiting-human.png`);
      const gate = await scan();
      const gateInfo = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const acts = () => Array.from(document.querySelectorAll('#decisionForm [data-decision-confirm]')).filter((b) => { const r = b.getBoundingClientRect(); return r.width > 1 && r.height > 1; });
        const info = () => { const first = acts()[0]; const fr = first ? first.getBoundingClientRect() : null; return { status: document.getElementById('cloudStatus').textContent.trim(), gateSummary: document.getElementById('gateSummary').textContent.trim(), decisionItems: document.querySelectorAll('#decisionForm [data-decision-for]').length, actionCount: acts().length, firstAction: first ? { text: first.textContent.trim().slice(0, 30), h: Math.round(fr.height), vis: fr.top >= 0 && fr.bottom <= innerHeight, focused: document.activeElement === first } : null }; };
        const before = info();
        let jumped = null;
        if (before.firstAction && !before.firstAction.vis) {
          const btn = document.getElementById('btnGateJump');
          if (btn && !btn.hidden) { btn.click(); await sleep(600); const after = info(); const active = document.activeElement; jumped = { clicked: true, btnText: btn.textContent.trim(), ...after, focusInDecision: Boolean(active && active.closest && active.closest('#decisionForm')) }; }
        }
        return { ...before, jumped, firstVisible: Boolean((jumped ? jumped.firstAction && jumped.firstAction.vis : before.firstAction && before.firstAction.vis)) };
      })()`);
      if (gateInfo.jumped) await shot(`cloud-${tag}-waiting-human-jump.png`);
      add(`cloud-waiting-human-${tag}`, 'P1', OVERFLOW_OK(gate) && STYLE_OK(gate) && gate.clippedCount === 0 && gateInfo.decisionItems >= 1 && gateInfo.actionCount >= 1 && gateInfo.firstAction && gateInfo.firstVisible && (w > 1024 || gateInfo.firstAction.h >= 40),
        { viewport: tag, gateInfo, overflow: gate.overflow, style: { gradientCount: gate.gradientCount, shadowCount: gate.shadowCount, radiusOver: gate.radiusOver, smallCount: gate.smallCount, heavyCount: gate.heavyCount, clipped: gate.clipped }, runningShot, shot: `cloud-${tag}-waiting-human.png`, jumpShot: gateInfo.jumped ? `cloud-${tag}-waiting-human-jump.png` : null });
      if (w <= 1024) add(`cloud-touch-waiting-${tag}`, 'P1', gate.touchBadCount === 0, { heightLt40: gate.touchBadCount, sample: gate.touchBad });

      // 工作台四页签（等待人工态）
      const wb = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const app = document.getElementById('app');
        if (!app.classList.contains('wb-open')) { document.getElementById('btnWbToggle').click(); await sleep(260); }
        const tabs = Array.from(document.querySelectorAll('#wbTabs [data-wb-tab]')).map((t) => ({ k: t.getAttribute('data-wb-tab'), label: (t.childNodes[0] && t.childNodes[0].textContent || '').trim() }));
        const panes = {};
        for (const k of ['artifacts', 'evidence', 'gate', 'trace']) {
          const el = document.querySelector('#wbTabs [data-wb-tab="' + k + '"]');
          if (!el) { panes[k] = { ok: false }; continue; }
          el.click(); await sleep(180);
          const id = k === 'artifacts' ? 'wbPaneArtifacts' : (k === 'evidence' ? 'wbPaneEvidence' : (k === 'gate' ? 'wbPaneGate' : 'wbPaneTrace'));
          const pane = document.getElementById(id);
          const r = pane ? pane.getBoundingClientRect() : null;
          panes[k] = { selected: el.getAttribute('aria-selected') === 'true', nonEmpty: Boolean(pane && pane.textContent.trim().length > 0), visible: Boolean(pane && !pane.hidden && r && r.width > 1 && r.height > 1), textLen: pane ? pane.textContent.trim().length : 0, overflow: document.documentElement.scrollWidth - innerWidth };
        }
        const first = document.querySelector('#wbTabs [data-wb-tab="artifacts"]'); first.click(); await sleep(140); first.focus();
        first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); await sleep(180);
        const sel1 = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]')?.getAttribute('data-wb-tab');
        const focus1 = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-wb-tab');
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })); await sleep(180);
        const sel2 = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]')?.getAttribute('data-wb-tab');
        const evtab = document.querySelectorAll('#evtab-claims, #evtab-evidences').length;
        return { tabs, panes, arrow: { sel1, focus1, sel2 }, evtab, overflow: document.documentElement.scrollWidth - innerWidth, wbOpen: app.classList.contains('wb-open') };
      })()`);
      await sleep(80);
      for (const k of ['artifacts', 'evidence', 'gate', 'trace']) {
        await ev(`(() => { const el = document.querySelector('#wbTabs [data-wb-tab="${k}"]'); if (el) el.click(); return true; })()`);
        await sleep(200);
        await shot(`cloud-${tag}-wb-${k}.png`);
      }
      const wbOk = wb.tabs.map((t) => t.k).join(',') === 'artifacts,evidence,gate,trace' && wb.tabs.map((t) => t.label).join(',') === '产物,证据与主张,审稿闸门,运行轨迹' && Object.values(wb.panes).every((p) => p.selected && p.nonEmpty && p.visible && p.overflow <= 1) && wb.arrow.sel1 === 'evidence' && wb.arrow.focus1 === 'evidence' && wb.arrow.sel2 === 'artifacts' && wb.overflow <= 1;
      add(`cloud-workbench-tabs-${tag}`, 'P1', wbOk, { ...wb, shots: ['artifacts', 'evidence', 'gate', 'trace'].map((k) => `cloud-${tag}-wb-${k}.png`) });

      // 处理决定到完成
      for (let guard = 0; guard < 8; guard += 1) {
        const ids = await ev("Array.from(document.querySelectorAll('#decisionForm [data-decision-for]')).map((el) => el.getAttribute('data-finding-id'))");
        if (!ids.length) break;
        const fid = ids[0];
        await ev(`(() => { const b = document.querySelector('[data-decision-for="${fid}"] [data-decision-confirm]'); if (b) b.click(); return Boolean(b); })()`);
        await sleep(180);
        await waitFor(`!document.querySelector('[data-decision-for="${fid}"]')`, 'cloud decision applied', 8000);
      }
      await waitFor("!document.getElementById('btnCloudExport').disabled && document.getElementById('cloudStatus').textContent.includes('已完成')", 'cloud run done', 20000);
      await sleep(300);
      await shot(`cloud-${tag}-done.png`);

      // 回放时间线 + [ ]
      const replayOpen = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const app = document.getElementById('app');
        if (!app.classList.contains('wb-open')) { document.getElementById('btnWbToggle').click(); await sleep(220); }
        document.getElementById('wbTabArtifacts').click(); await sleep(200);
        const rt = document.querySelector('#wbReplayBox [data-wb-replay-toggle]');
        if (rt) { rt.click(); await sleep(300); }
        const tl = document.getElementById('wbReplayTimeline');
        const rows = tl ? Array.from(tl.querySelectorAll('[data-replay-seq]')) : [];
        const r = tl ? tl.getBoundingClientRect() : null;
        return { hasToggle: Boolean(rt), rows: rows.length, timelineVisible: Boolean(r && r.width > 1 && r.height > 1), seqsOk: rows.length > 0 && rows.every((x) => Number.isInteger(Number(x.getAttribute('data-replay-seq'))) && x.textContent.trim().length > 0), overflow: document.documentElement.scrollWidth - innerWidth };
      })()`);
      await shot(`cloud-${tag}-replay.png`);
      const replay = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const press = (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
        press(']'); await sleep(360);
        const r1 = { active: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('line')), ann: document.getElementById('announcer').textContent };
        press(']'); await sleep(360);
        const r2 = { active: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('evidence-card')), ann: document.getElementById('announcer').textContent };
        press(']'); await sleep(360);
        const r3 = { active: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('claim-item')), ann: document.getElementById('announcer').textContent };
        press('['); await sleep(420);
        const r4 = { active: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('evidence-card')), ann: document.getElementById('announcer').textContent };
        return { r1, r2, r3, r4, overflow: document.documentElement.scrollWidth - innerWidth };
      })()`);
      await shot(`cloud-${tag}-replay-target.png`);
      add(`cloud-replay-timeline-${tag}`, 'P1', Boolean(replayOpen.hasToggle && replayOpen.rows > 0 && replayOpen.timelineVisible && replayOpen.seqsOk && replay.r1.active && /第 1 \/ 3 个回放目标/.test(replay.r1.ann) && replay.r2.active && /第 2 \/ 3 个回放目标/.test(replay.r2.ann) && replay.r3.active && /第 3 \/ 3 个回放目标/.test(replay.r3.ann) && replay.r4.active && /第 2 \/ 3 个回放目标/.test(replay.r4.ann) && replay.overflow <= 1 && replayOpen.overflow <= 1), { ...replayOpen, ...replay, shots: [`cloud-${tag}-replay.png`, `cloud-${tag}-replay-target.png`] });

      // 交叉链路（先关闭工作台清空返回栈，再闸门主张卡 → 查看证据 → 返回主张）
      const cross = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const app = document.getElementById('app');
        if (app.classList.contains('wb-open') || document.getElementById('workbench').classList.contains('open')) { document.getElementById('btnWbClose').click(); await sleep(220); }
        const claimGate = document.getElementById('claim-clm-001');
        const jump = claimGate ? claimGate.querySelector('[data-jump-evidence]') : null;
        let cross = { jump: false, claimGate: Boolean(claimGate), jumpBtn: Boolean(jump) };
        if (jump) {
          jump.focus(); jump.click(); await sleep(420);
          const back = document.getElementById('wbCrosslinkBack');
          cross = { ...cross, jump: true, backShown: Boolean(back && !back.hidden && back.textContent.includes('来自')), target: document.querySelectorAll('#wbPanel .is-crosslink-target, #sourcesList .is-crosslink-target, #claimsList .is-crosslink-target').length > 0, backText: back ? back.textContent : '' };
          const bb = back ? back.querySelector('[data-crosslink-back]') : null;
          if (bb) {
            bb.focus(); bb.click(); await sleep(420);
            const claimAfter = document.getElementById('claim-clm-001');
            cross.backHiddenAfter = Boolean(document.getElementById('wbCrosslinkBack').hidden);
            cross.returned = Boolean(claimAfter && document.activeElement === claimAfter);
            cross.activeId = document.activeElement && document.activeElement.id;
          }
        }
        return cross;
      })()`);
      add(`cloud-crosslink-${tag}`, 'P1', Boolean(cross.jump && cross.backShown && cross.target && cross.backHiddenAfter && cross.returned), cross);

      // 导出预览（先在打开状态截图，再关闭）
      const expOpen = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const app = document.getElementById('app');
        if (app.classList.contains('wb-open')) { document.getElementById('btnWbClose').click(); await sleep(180); }
        document.getElementById('btnCloudExport').click(); await sleep(200);
        const cm = document.getElementById('exportConfirmModal');
        let exp = { confirmOpen: Boolean(cm && !cm.hidden) };
        if (exp.confirmOpen) {
          const pv = document.getElementById('btnExportPreview'); if (pv) pv.click();
          for (let i = 0; i < 80; i += 1) { if (!document.getElementById('exportPreviewModal').hidden) break; await sleep(80); }
          const pre = document.getElementById('exportPreviewText');
          const rowsExp = Array.from(document.querySelectorAll('#exportPreviewHashes .preview-hash-row')).map((r) => r.textContent);
          exp = { ...exp, previewOpen: !document.getElementById('exportPreviewModal').hidden, previewVisible: Boolean(pre && pre.getBoundingClientRect().height > 1), preLen: pre ? pre.textContent.length : -1, hashes: rowsExp.filter((r) => /SHA-256 [0-9a-f]{64}/.test(r)).length, overflow: document.documentElement.scrollWidth - innerWidth };
        }
        return exp;
      })()`);
      await shot(`cloud-${tag}-export-preview.png`);
      const expClosed = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const cm = document.getElementById('exportConfirmModal');
        const pc = document.getElementById('btnExportPreviewClose'); if (pc) pc.click();
        await sleep(180);
        const cancel = document.getElementById('btnExportConfirmCancel'); if (cancel && !cm.hidden) cancel.click();
        await sleep(180);
        return cm.hidden && document.getElementById('exportPreviewModal').hidden;
      })()`);
      const exp = { ...expOpen, closed: expClosed };
      add(`cloud-export-preview-${tag}`, 'P1', Boolean(exp.confirmOpen && exp.previewOpen && exp.previewVisible && exp.preLen > 100 && exp.hashes >= 3 && exp.closed && exp.overflow <= 1), { ...exp, shot: `cloud-${tag}-export-preview.png` });

      const end = await ev("({ storage: [localStorage.length, sessionStorage.length], loads: window.__cloudLazyLoads, ready: window.__cloudLazyReady === true })");
      const extAll = externalRequests();
      add(`cloud-console-storage-${tag}`, 'P1', consoleErrors.length === 0 && pageExceptions.length === 0 && extAll.length === 0 && end.storage[0] === 0 && end.storage[1] === 0 && end.loads === 1 && end.ready,
        { consoleErrors, pageExceptions, externalRequests: extAll, storage: end.storage, loads: end.loads, ready: end.ready });
      summary.cloud[tag] = { entry: entryInfo, palette: pal, paletteLayout: palLayout, help, waiting: gateInfo, workbench: wb, cross, replay: { rows: replayOpen.rows, hasToggle: replayOpen.hasToggle, timelineVisible: replayOpen.timelineVisible }, export: exp, runningShot, shots: shotFiles.filter((f) => f.startsWith(`cloud-${tag}-`)) };
    }

    return { results, summary, shots: shotFiles };
  } finally {
    try { if (siteServer) siteServer.close(); } catch { /* ignore */ }
    await cleanup();
  }
}

// ---------- 性能冷启动测量（T-99 同口径；每次全新 Chrome 进程 + 全新 profile + 禁用缓存；3 次中位） ----------
const PERF_INSTRUMENT = `(function () {
  var M = window.__t102m = { cls: 0, shifts: [], firstVisibleBox: null, firstVisible: null, ctaVisibleBox: null, ctaReadyBox: null, ctaReady: null, fcp: null, opaqueFull: null };
  try { new PerformanceObserver(function (l) { for (var i = 0; i < l.getEntries().length; i += 1) { var e = l.getEntries()[i]; if (!e.hadRecentInput) { M.cls += e.value; M.shifts.push({ v: e.value, t: Math.round(e.startTime) }); } } }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
  try { new PerformanceObserver(function (l) { for (var i = 0; i < l.getEntries().length; i += 1) { var e = l.getEntries()[i]; if (e.name === 'first-contentful-paint' && M.fcp == null) M.fcp = e.startTime; } }).observe({ type: 'paint', buffered: true }); } catch (e) {}
  function visBox(el) { if (!el) return false; var st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden') return false; var r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; }
  function vis(el) { if (!visBox(el)) return false; var st = getComputedStyle(el); return parseFloat(st.opacity) > 0.01; }
  function tick() {
    var t = performance.now();
    var isCloud = !!document.getElementById('entryView');
    var panel = isCloud ? document.querySelector('#entryView .entry-card') : document.getElementById('welcomeCard');
    if (M.firstVisibleBox == null && visBox(panel)) M.firstVisibleBox = t;
    if (M.firstVisible == null && vis(panel)) M.firstVisible = t;
    if (M.opaqueFull == null && panel && visBox(panel) && parseFloat(getComputedStyle(panel).opacity) >= 0.999) M.opaqueFull = t;
    var cta = isCloud ? document.getElementById('btnPrimaryAction') : document.getElementById('btnLoadDemo');
    if (M.ctaVisibleBox == null && visBox(cta)) M.ctaVisibleBox = t;
    var readyBox = false, readyOpaque = false;
    if (isCloud) { var chip = document.getElementById('keyStatusChip'); var ok = !!(cta && !cta.disabled && chip && chip.textContent.indexOf('已配置') >= 0); readyBox = ok && visBox(cta); readyOpaque = ok && vis(cta); }
    else { readyBox = !!(cta && !cta.disabled && visBox(cta)); readyOpaque = !!(cta && !cta.disabled && vis(cta)); }
    if (M.ctaReadyBox == null && readyBox) M.ctaReadyBox = t;
    if (M.ctaReady == null && readyOpaque) M.ctaReady = t;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();`;

async function measureOnce(url) {
  const session = await launchChrome();
  const { cdp, send, cleanup } = session;
  let consoleErrors = 0; let pageExceptions = 0; const reqs = [];
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors += 1; });
  cdp.on('Runtime.exceptionThrown', () => { pageExceptions += 1; });
  cdp.on('Network.requestWillBeSent', (p) => { reqs.push(String(p.request && p.request.url || '')); });
  try {
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: PERF_INSTRUMENT });
    await send('Page.navigate', { url });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'eval'); return r.result?.value; };
    const st = Date.now();
    while (Date.now() - st < 15000) { try { if (await ev("document.readyState === 'complete'")) break; } catch { /* ignore */ } await sleep(40); }
    await sleep(1700);
    const m = await ev(`(() => { const n = performance.getEntriesByType('navigation')[0] || {}; const p = performance.getEntriesByType('paint') || []; const fcp = (window.__t102m && window.__t102m.fcp != null) ? window.__t102m.fcp : ((p.find((x) => x.name === 'first-contentful-paint') || {}).startTime ?? null); return { firstVisibleBox: window.__t102m.firstVisibleBox, firstVisible: window.__t102m.firstVisible, opaqueFull: window.__t102m.opaqueFull, ctaVisibleBox: window.__t102m.ctaVisibleBox, ctaReadyBox: window.__t102m.ctaReadyBox, ctaReady: window.__t102m.ctaReady, cls: window.__t102m.cls, shifts: window.__t102m.shifts, fcp, dcl: n.domContentLoadedEventEnd ?? null, load: n.loadEventEnd ?? null, readyState: document.readyState }; })()`);
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {});
    const ext = reqs.filter((u) => /^https?:\/\//i.test(u) && !/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(u));
    return { ...m, requests: reqs.length, externalRequests: ext.length, consoleErrors, pageExceptions };
  } finally {
    await cleanup();
  }
}
const median = (arr) => { const a = [...arr].sort((x, y) => x - y); const n = a.length; return n === 0 ? null : (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2); };
async function measureCold(url, runs = 3) {
  const raw = [];
  for (let i = 0; i < runs; i += 1) raw.push(await measureOnce(url));
  const pick = (k) => raw.map((r) => r[k]).filter((x) => typeof x === 'number');
  const med = (k) => { const m = median(pick(k)); return m == null ? null : Math.round(m * 100) / 100; };
  const firstBox = med('firstVisibleBox'); const first = med('firstVisible'); const readyBox = med('ctaReadyBox'); const ready = med('ctaReady');
  return {
    runs: raw,
    median: {
      firstVisibleBox: firstBox, firstVisible: first, opaqueFull: med('opaqueFull'),
      ctaVisibleBox: med('ctaVisibleBox'), ctaReadyBox: readyBox, ctaReady: ready,
      ctaReadyDeltaBox: firstBox != null && readyBox != null ? Math.round((readyBox - firstBox) * 100) / 100 : null,
      ctaReadyDelta: first != null && ready != null ? Math.round((ready - first) * 100) / 100 : null,
      cls: Math.round((median(pick('cls')) || 0) * 1e6) / 1e6,
      fcp: med('fcp'), dcl: med('dcl'), load: med('load')
    },
    errors: raw.reduce((n, r) => n + r.consoleErrors + r.pageExceptions, 0),
    externalRequests: raw.reduce((n, r) => n + r.externalRequests, 0)
  };
}

function scriptSplit(html) {
  const all = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => ({ attrs: m[1] || '', body: m[2] || '' }));
  const isLazy = (s) => /data-lazy-block\s*=\s*["']/.test(s.attrs) && /type\s*=\s*["']text\/plain["']/i.test(s.attrs);
  const lazy = all.filter(isLazy); const sync = all.filter((s) => !isLazy(s));
  return { lazyCount: lazy.length, syncCount: sync.length, syncRaw: sync.reduce((n, s) => n + Buffer.byteLength(s.body, 'utf8'), 0), syncGzip: gzipSync(Buffer.from(sync.map((s) => s.body).join('\n'), 'utf8'), { level: 9 }).length };
}

async function runPerformanceAudit(cloudBase) {
  const results = [];
  const add = (id, severity, ok, detail) => results.push({ id, area: 'perf', severity, ok: Boolean(ok), detail: detail === undefined ? null : detail });
  const offlineUrl = pathToFileURL(join(root, 'release/study-agent-harness.html')).href;
  const cloudUrl = `${cloudBase}/cloud`;
  const offline = await measureCold(offlineUrl, 3);
  const cloud = await measureCold(cloudUrl, 3);
  const offHtml = readText('release/study-agent-harness.html');
  const cloudHtml = readText('release/study-agent-cloud.html');
  const offSplit = scriptSplit(offHtml); const cloudSplit = scriptSplit(cloudHtml);
  const cloudBuf = readFileSync(join(root, 'release/study-agent-cloud.html'));
  const harnessBuf = readFileSync(join(root, 'release/study-agent-harness.html'));
  const siteBuf = readFileSync(join(root, 'site/index.html'));
  const cloudGzip = gzipSync(cloudBuf, { level: 9 }).length;
  const harnessGzip = gzipSync(harnessBuf, { level: 9 }).length;
  const siteGzip = gzipSync(siteBuf, { level: 9 }).length;
  const perf = {
    targets: { firstScreenMs: 150, cls: 0.001, ctaReadyDeltaMs: 10, cloudSyncJsGzipMax: Math.floor(57110 * 0.8), offlineSyncJsGzipMax: Math.floor(193166 * 0.8), cloudGzipTarget: 77949, cloudGzipHard: 79449, harnessGzipHard: 224933 },
    compare: { T100, T101 },
    offline: { ...offline, syncJs: offSplit },
    cloud: { ...cloud, syncJs: cloudSplit },
    sizes: {
      cloud: { bytes: cloudBuf.length, gzip9: cloudGzip, hardLimitBytes: 348170, hardLimitGzip9: 79449, gzipMarginHard: 79449 - cloudGzip, gzipMarginTarget: 77949 - cloudGzip, aspirationalBytes: 340000, bytesMarginAspirational: 340000 - cloudBuf.length },
      harness: { bytes: harnessBuf.length, gzip9: harnessGzip, hardLimitBytes: 962086, hardLimitGzip9: 224933, gzipMarginHard: 224933 - harnessGzip, aspirationalBytes: 950000, bytesMarginAspirational: 950000 - harnessBuf.length },
      site: { bytes: siteBuf.length, gzip9: siteGzip, hardLimitBytes: 43600, hardLimitGzip9: 12200, gzipMarginHard: 12200 - siteGzip },
      legacy: { bytes: readFileSync(join(root, 'release/study-agent.html')).length, gzip9: gzipSync(readFileSync(join(root, 'release/study-agent.html')), { level: 9 }).length }
    }
  };
  add('perf-offline-first-screen', 'P1', offline.median.firstVisibleBox != null && offline.median.firstVisibleBox <= 150 && offline.errors === 0 && offline.externalRequests === 0,
    { metric: 'T-100/T-101 口径：入口面板布局盒可见（有宽高、非 display:none）', medianMs: offline.median.firstVisibleBox, targetMs: 150, T100: T100.offlineFirst, T101: T101.offlineFirst, deltaVsT101: offline.median.firstVisibleBox != null ? Math.round((offline.median.firstVisibleBox - T101.offlineFirst) * 10) / 10 : null, runs: offline.runs.map((r) => r.firstVisibleBox), opacityAwareMedianMs: offline.median.firstVisible, opacityFullMedianMs: offline.median.opaqueFull, errors: offline.errors, externalRequests: offline.externalRequests });
  add('perf-offline-visible-opacity-caveat', 'P2', offline.median.firstVisible != null && offline.median.firstVisible <= 150,
    { metric: '严格口径：入口面板 opacity>0（用户实际可见）', medianMs: offline.median.firstVisible, opacityFullMedianMs: offline.median.opaqueFull, targetMs: 150, runs: offline.runs.map((r) => r.firstVisible), cause: '.welcome, .route-card{animation:harnessCardIn .22s ease-out both}（opacity 0→1）在惰性加载替换欢迎卡时重新触发；T-100/T-101 口径不检查 opacity', note: 'T-100/T-101 口径下离线首屏 95ms 级达标；严格可见口径下约 236ms 才从透明开始淡入，归为 P2 观察（非阻断），建议后续移除入口淡入或仅在非首屏重渲染时禁用' });
  add('perf-cloud-first-screen', 'P1', cloud.median.firstVisibleBox != null && cloud.median.firstVisibleBox <= 150 && cloud.errors === 0 && cloud.externalRequests === 0,
    { metric: 'T-100/T-101 口径：入口面板布局盒可见（有宽高、非 display:none）', medianMs: cloud.median.firstVisibleBox, opacityAwareMedianMs: cloud.median.firstVisible, targetMs: 150, T100: T100.cloudFirst, T101: T101.cloudFirst, deltaVsT101: cloud.median.firstVisibleBox != null ? Math.round((cloud.median.firstVisibleBox - T101.cloudFirst) * 10) / 10 : null, runs: cloud.runs.map((r) => r.firstVisibleBox), errors: cloud.errors, externalRequests: cloud.externalRequests });
  add('perf-offline-cls', 'P1', offline.median.cls <= 0.001, { medianCls: offline.median.cls, target: 0.001, T100: T100.offlineCls, T101: T101.offlineCls, runs: offline.runs.map((r) => r.cls) });
  add('perf-cloud-cls', 'P1', cloud.median.cls <= 0.001, { medianCls: cloud.median.cls, target: 0.001, T100: T100.cloudCls, T101: T101.cloudCls, runs: cloud.runs.map((r) => r.cls) });
  add('perf-cloud-cta-ready', 'P1', cloud.median.ctaReadyDeltaBox != null && cloud.median.ctaReadyDeltaBox <= 10 && cloud.median.ctaReadyDelta != null && cloud.median.ctaReadyDelta <= 10, { medianDeltaMs: cloud.median.ctaReadyDeltaBox, opacityAwareDeltaMs: cloud.median.ctaReadyDelta, targetMs: 10, T100: T100.cloudCtaDelta, T101: T101.cloudCtaDelta, runs: cloud.runs.map((r) => (r.ctaReadyBox != null && r.firstVisibleBox != null ? Math.round((r.ctaReadyBox - r.firstVisibleBox) * 100) / 100 : null)), ctaReadyMedian: cloud.median.ctaReadyBox });
  add('perf-first-screen-js-gzip', 'P1', cloudSplit.syncGzip <= Math.floor(57110 * 0.8) && offSplit.syncGzip <= Math.floor(193166 * 0.8) && cloudSplit.lazyCount >= 1 && offSplit.lazyCount >= 1,
    { cloudSyncGzip: cloudSplit.syncGzip, cloudBaseline: 57110, cloudReductionPct: Math.round((1 - cloudSplit.syncGzip / 57110) * 1000) / 10, cloudLazyBlocks: cloudSplit.lazyCount, offlineSyncGzip: offSplit.syncGzip, offlineBaseline: 193166, offlineReductionPct: Math.round((1 - offSplit.syncGzip / 193166) * 1000) / 10, offlineLazyBlocks: offSplit.lazyCount, T100: { cloudSyncJsGzip: T100.cloudSyncJsGzip, offlineSyncJsGzip: T100.offlineSyncJsGzip } });
  add('perf-css-gzip-margin', 'P1', cloudGzip <= 77949 && 79449 - cloudGzip >= 1536 && 224933 - harnessGzip >= 1536,
    { cloud: { bytes: cloudBuf.length, gzip9: cloudGzip, hardMargin: 79449 - cloudGzip, targetMargin: 77949 - cloudGzip, T101: { bytes: T101.cloudBytes, gzip9: T101.cloudGzip } }, harness: { bytes: harnessBuf.length, gzip9: harnessGzip, hardMargin: 224933 - harnessGzip, T101: { bytes: T101.harnessBytes, gzip9: T101.harnessGzip } }, site: { bytes: siteBuf.length, gzip9: siteGzip, hardMargin: 12200 - siteGzip, T101: { bytes: T101.siteBytes, gzip9: T101.siteGzip } } });
  add('perf-size-aspirational-bytes', 'P2', cloudBuf.length <= 340000 && harnessBuf.length <= 950000, { cloudBytes: cloudBuf.length, cloudAspirational: 340000, harnessBytes: harnessBuf.length, harnessAspirational: 950000, note: '字节 aspirational 目标已达成；CSS 卫生 aspirational 目标见 css-hygiene-aspirational' });
  return { results, perf };
}

async function main() {
  const meta = {
    task: 'T-102 红队终审',
    expectedBaseline: 'origin/main = 2781f3c1f9ca495aaed93e5910fe9756be1eb8f4（2781f3c，T-101 已合并）',
    generatedAt: new Date().toISOString(),
    node: process.version,
    chrome: chrome || 'not-found',
    cwd: root,
    outDir,
    online,
    sections,
    note: '自动审计（本地 fixture/静态服务 + 真实 Chrome/CDP）；不访问真实模型/ECS，不替代真人测试、读屏器人工走查或部署后公网验收。'
  };

  // 基线核对
  const headRun = run(['rev-parse', 'HEAD'], { cmd: 'git', timeout: 15000 });
  const originRun = run(['rev-parse', 'origin/main'], { cmd: 'git', timeout: 15000 });
  const headSha = (headRun.stdout || '').trim();
  const originSha = (originRun.stdout || '').trim();
  record('baseline-head-equals-origin-main', 'meta', 'info', headSha === originSha && headSha.startsWith('2781f3c'),
    { head: headSha, originMain: originSha, headSubject: (run(['log', '-1', '--oneline'], { cmd: 'git', timeout: 15000 }).stdout || '').trim(), matchesExpected: headSha.startsWith('2781f3c') && originSha.startsWith('2781f3c') });

  let cloud = null;
  let cloudBase = '';
  if (has('visual') || has('perf')) {
    cloud = await startCloud();
    cloudBase = cloud.base;
  }

  try {
    // ============================================================
    // 1. 七条门禁 + 补充 check/privacy
    // ============================================================
    if (has('gates')) {
      // 1.1 离线 Harness UI 自检（>=228）
      const harnessReport = join(reportsDir, 'harness-ui-report.json');
      const harnessRun = run(['tests/redteam/harness-ui-selftest.mjs', '--report', harnessReport], { timeout: 900000, extraEnv });
      const harnessJson = extractJson(harnessRun.stdout) || (existsSync(harnessReport) ? JSON.parse(readFileSync(harnessReport, 'utf8')) : null);
      record('gate-harness-ui-selftest', 'gate', 'P0', Boolean(harnessRun.status === 0 && harnessJson && harnessJson.ok && harnessJson.total >= 228 && harnessJson.failed === 0),
        { command: harnessRun.command, exit: harnessRun.status, total: harnessJson?.total, passed: harnessJson?.passed, failed: harnessJson?.failed, failedChecks: harnessJson?.failedChecks, report: harnessReport, ms: harnessRun.ms, error: harnessRun.status === 0 ? null : trimErr(harnessRun) });

      // 1.2 云端 UI smoke（>=133）
      const cloudRun = run(['scripts/cloud_ui_smoke.mjs'], { timeout: 900000, extraEnv });
      const cloudJson = extractJson(cloudRun.stdout);
      record('gate-cloud-ui-smoke', 'gate', 'P0', Boolean(cloudRun.status === 0 && cloudJson && cloudJson.ok && cloudJson.total >= 133 && cloudJson.failed === 0),
        { command: cloudRun.command, exit: cloudRun.status, total: cloudJson?.total, passed: cloudJson?.passed, failed: cloudJson?.failed, failedChecks: cloudJson?.failedChecks, ms: cloudRun.ms, error: cloudRun.status === 0 ? null : trimErr(cloudRun) });

      // 1.3 Node 单测 + 红队（>=320）
      const testFiles = [
        ...readdirSync(join(root, 'tests/unit')).filter((f) => f.endsWith('.test.js')).sort().map((f) => `tests/unit/${f}`),
        ...readdirSync(join(root, 'tests/redteam')).filter((f) => f.endsWith('.test.js')).sort().map((f) => `tests/redteam/${f}`)
      ];
      const nodeRun = run(['--test', ...testFiles], { timeout: 600000 });
      const nodeM = nodeRun.stdout.match(/# tests (\d+)[\s\S]*?# pass (\d+)[\s\S]*?# fail (\d+)/);
      const nodeCounts = nodeM ? { tests: Number(nodeM[1]), pass: Number(nodeM[2]), fail: Number(nodeM[3]) } : null;
      record('gate-node-tests', 'gate', 'P0', nodeRun.status === 0 && nodeCounts && nodeCounts.tests >= 320 && nodeCounts.fail === 0,
        { command: nodeRun.command, exit: nodeRun.status, counts: nodeCounts, ms: nodeRun.ms, error: nodeRun.status === 0 ? null : trimErr(nodeRun) });

      // 1.4 G3 材料静态检查（25/25）
      const g3Run = run(['scripts/g3_material_check.mjs', '--strict'], { timeout: 120000 });
      const g3Json = extractJson(g3Run.stdout);
      record('gate-g3-material-check', 'gate', 'P0', Boolean(g3Run.status === 0 && g3Json && g3Json.ok && g3Json.total === 25 && g3Json.passed === 25 && g3Json.failed === 0),
        { command: g3Run.command, exit: g3Run.status, total: g3Json?.total, passed: g3Json?.passed, failed: g3Json?.failed, failedChecks: g3Json?.checks?.filter((c) => !c.ok).map((c) => c.id), ms: g3Run.ms });

      // 1.5 t30a 材料红队（--strict --no-network；openP0/openP1 = 0）
      const t30aReport = join(reportsDir, 't30a.json');
      const t30aRun = run(['tests/redteam/t30a-materials.mjs', '--strict', '--no-network', '--report', t30aReport], { timeout: 240000 });
      const t30aJson = extractJson(t30aRun.stdout) || (existsSync(t30aReport) ? JSON.parse(readFileSync(t30aReport, 'utf8')) : null);
      const t30aGating = t30aJson?.gating || null;
      record('gate-t30a-no-open-p0-p1', 'gate', 'P0', Boolean(t30aRun.status === 0 && t30aJson && t30aJson.ok && t30aGating && t30aGating.openP0 === 0 && t30aGating.openP1 === 0),
        { command: t30aRun.command, exit: t30aRun.status, checksPassed: t30aJson?.checksPassed || `${(t30aJson?.checks || []).filter((c) => c.passed !== false).length}/${(t30aJson?.checks || []).length}`, failedChecks: t30aJson?.failedChecks, gating: t30aGating, pendingOwner: t30aJson?.pendingOwner, links: t30aJson?.links?.status, report: t30aReport, ms: t30aRun.ms });
      const t30aP2Only = Array.isArray(t30aJson?.failedChecks) ? t30aJson.failedChecks.filter((x) => x !== 'site-link-count-zero') : ['unparsed'];
      record('gate-t30a-known-p2-site-link-count-zero', 'gate', 'P2', Boolean(t30aJson && t30aJson.failedChecks && t30aJson.failedChecks.length === 1 && t30aP2Only.length === 0 && t30aGating && t30aGating.openP2 === 1),
        { failedChecks: t30aJson?.failedChecks, gating: t30aGating, note: '已知 P2：site/index.html 仅 1 个 data:, favicon；不产生网络请求（t30b externalRequests=0）' });

      // 1.6 check + privacy（0 命中）
      const checkRun = run(['scripts/check.mjs'], { timeout: 120000 });
      const checkJson = extractJson(checkRun.stdout);
      record('gate-check', 'gate', 'P0', Boolean(checkRun.status === 0 && checkJson && checkJson.ok && checkJson.privacyFindings === 0 && Array.isArray(checkJson.problems) && checkJson.problems.length === 0),
        { command: checkRun.command, exit: checkRun.status, filesScanned: checkJson?.filesScanned, privacyFindings: checkJson?.privacyFindings, dataSource: checkJson?.dataSource, problems: checkJson?.problems, ms: checkRun.ms });
      const privacyRun = run(['scripts/privacy_scan.mjs'], { timeout: 120000 });
      const privacyJson = extractJson(privacyRun.stdout);
      record('gate-privacy-scan', 'gate', 'P0', Boolean(privacyRun.status === 0 && privacyJson && privacyJson.ok && Array.isArray(privacyJson.findings) && privacyJson.findings.length === 0),
        { command: privacyRun.command, exit: privacyRun.status, filesScanned: privacyJson?.filesScanned, findings: privacyJson?.findings, ms: privacyRun.ms });

      // 1.7 t30b 落地页 Chrome 复核（4 视口 + CSP + 视觉 v3 = 3 检查）
      const t30bReport = join(reportsDir, 't30b.json');
      const t30bRun = run(['tests/redteam/t30b-site-chrome.mjs', '--report', t30bReport], { timeout: 300000, extraEnv });
      const t30bStdoutJson = extractJson(t30bRun.stdout);
      const t30bJson = existsSync(t30bReport) ? JSON.parse(readFileSync(t30bReport, 'utf8')) : t30bStdoutJson;
      const t30bChecks = Array.isArray(t30bJson?.checks) ? t30bJson.checks.map((c) => ({ id: c.id, ok: c.passed !== undefined ? c.passed : c.ok })) : [];
      const t30bViewports = t30bJson?.checks?.[0]?.detail?.results?.map((r) => ({ id: r.id, ok: r.ok })) || [];
      record('gate-t30b-site-chrome', 'gate', 'P1', Boolean(t30bRun.status === 0 && t30bStdoutJson && t30bStdoutJson.ok && t30bChecks.length === 3 && t30bChecks.every((c) => c.ok) && t30bViewports.length === 4 && t30bViewports.every((v) => v.ok)),
        { command: t30bRun.command, exit: t30bRun.status, checks: t30bChecks, viewports: t30bViewports, viewportCount: t30bViewports.length, report: t30bReport, ms: t30bRun.ms });

      // 1.8 perf_budget（硬预算 + 三次构建确定性 + 与 release 逐字节一致）
      const perfReport = join(reportsDir, 'perf_budget.json');
      const perfRun = run(['scripts/perf_budget.mjs', '--json', perfReport], { timeout: 300000 });
      const perfJson = extractJson(perfRun.stdout) || (existsSync(perfReport) ? JSON.parse(readFileSync(perfReport, 'utf8')) : null);
      record('gate-perf-budget', 'gate', 'P0', Boolean(perfRun.status === 0 && perfJson && perfJson.ok && Array.isArray(perfJson.problems) && perfJson.problems.length === 0),
        { command: perfRun.command, exit: perfRun.status, ok: perfJson?.ok, problems: perfJson?.problems, sizes: perfJson?.sizes, hygiene: perfJson?.hygiene, landingFocusSolid: perfJson?.landingFocusSolid, ms: perfRun.ms });
      const b = perfJson?.sizes || {};
      const detOk = ['cloud', 'harness', 'legacy'].every((k) => b[k] && b[k].deterministic === true && b[k].matchesRelease === true);
      record('build-twice-deterministic-and-matches-release', 'release', 'P0', detOk,
        Object.fromEntries(['cloud', 'harness', 'legacy'].map((k) => [k, b[k] ? { bytes: b[k].bytes, sha256: b[k].sha256, gzip9: b[k].gzip9, deterministic: b[k].deterministic, matchesRelease: b[k].matchesRelease } : null])));
    }

    // ============================================================
    // 2. 既有红队回归（t90 / t92 / t89 / t97 / t101）
    // ============================================================
    if (has('regression')) {
      const t90Report = join(reportsDir, 't90.json');
      const t90Run = run(['tests/redteam/t90-crosslink.mjs', '--report', t90Report], { timeout: 900000, extraEnv });
      const t90Json = extractJson(t90Run.stdout) || (existsSync(t90Report) ? JSON.parse(readFileSync(t90Report, 'utf8')) : null);
      const t90Totals = t90Json?.totals || null;
      record('regression-t90-crosslink', 'regression', 'P0', Boolean(t90Run.status === 0 && t90Json && t90Json.ok && t90Totals && t90Totals.checks === 100 && t90Totals.passed === 98 && t90Totals.failed === 0 && t90Totals.info === 2 && t90Totals.p0Failed === 0 && t90Totals.p1Failed === 0 && t90Totals.p2Failed === 0),
        { command: t90Run.command, exit: t90Run.status, totals: t90Totals, failedIds: t90Json?.failedIds, report: t90Report, ms: t90Run.ms });

      const t92Report = join(reportsDir, 't92.json');
      const t92Run = run(['tests/redteam/t92-export-replay.mjs', '--report', t92Report], { timeout: 900000, extraEnv });
      const t92Json = extractJson(t92Run.stdout) || (existsSync(t92Report) ? JSON.parse(readFileSync(t92Report, 'utf8')) : null);
      const t92Sev = t92Json?.failedBySeverity || null;
      record('regression-t92-export-replay', 'regression', 'P0', Boolean(t92Run.status === 0 && t92Json && t92Json.ok && t92Json.total === 115 && t92Json.passed === 115 && t92Json.failed === 0 && t92Sev && t92Sev.P0 === 0 && t92Sev.P1 === 0 && t92Sev.P2 === 0),
        { command: t92Run.command, exit: t92Run.status, total: t92Json?.total, passed: t92Json?.passed, failed: t92Json?.failed, failedBySeverity: t92Sev, failedIds: t92Json?.failedIds, report: t92Report, ms: t92Run.ms });

      const t89Dir = join(outDir, 't89');
      const t89Run = run(['tests/redteam/t89-baseline-audit.mjs', '--out-dir', t89Dir], { timeout: 900000, extraEnv });
      const t89Json = existsSync(join(t89Dir, 'audit-report.json')) ? JSON.parse(readFileSync(join(t89Dir, 'audit-report.json'), 'utf8')) : extractJson(t89Run.stdout);
      const t89Sum = t89Json?.summary || t89Json;
      record('regression-t89-baseline-audit', 'regression', 'P0', Boolean(t89Run.status === 0 && t89Sum && t89Sum.total === 60 && t89Sum.passed === 60 && t89Sum.failed === 0),
        { command: t89Run.command, exit: t89Run.status, total: t89Sum?.total, passed: t89Sum?.passed, failed: t89Sum?.failed, failedChecks: t89Sum?.failedChecks, report: join(t89Dir, 'audit-report.json'), ms: t89Run.ms });

      const t97Dir = join(outDir, 't97-run');
      const t97Run = run(['tests/redteam/t97-final-audit.mjs', '--out', t97Dir], { timeout: 1200000, extraEnv });
      const t97ReportPath = join(t97Dir, 't97-final-audit-report.json');
      const t97Json = existsSync(t97ReportPath) ? JSON.parse(readFileSync(t97ReportPath, 'utf8')) : extractJson(t97Run.stdout);
      const t97Sum = t97Json?.summary || null;
      record('regression-t97-final-audit', 'regression', 'P0', Boolean(t97Run.status === 0 && t97Json && t97Sum && t97Sum.ok === true && t97Sum.failedBlockingCount === 0 && t97Sum.p2FailedCount === 0 && t97Sum.exitCode === 0),
        { command: t97Run.command, exit: t97Run.status, summary: t97Sum ? { ok: t97Sum.ok, exitCode: t97Sum.exitCode, failedBlockingCount: t97Sum.failedBlockingCount, p2FailedCount: t97Sum.p2FailedCount, checksTotal: t97Sum.checksTotal, gates: t97Sum.gates } : null, report: t97ReportPath, ms: t97Run.ms });

      const t101Run = run(['scripts/t101_audit.mjs'], { timeout: 900000, extraEnv });
      const t101Json = extractJson(t101Run.stdout);
      record('regression-t101-audit', 'regression', 'P0', Boolean(t101Run.status === 0 && t101Json && t101Json.ok === true && t101Json.total === 20 && t101Json.passed === 20 && t101Json.failed === 0),
        { command: t101Run.command, exit: t101Run.status, total: t101Json?.total, passed: t101Json?.passed, failed: t101Json?.failed, failedChecks: t101Json?.failedChecks, report: join(root, 'private/t-101/audit-report.json'), ms: t101Run.ms });
    }

    // ============================================================
    // 3. 独立视觉/交互走查
    // ============================================================
    let visual = null;
    if (has('visual')) {
      visual = await runVisualAudit(cloudBase);
      for (const r of visual.results) checks.push(r);
      writeFileSync(join(reportsDir, 'visual-report.json'), JSON.stringify({ total: visual.results.length, passed: visual.results.filter((r) => r.ok).length, failed: visual.results.filter((r) => !r.ok).length, summary: visual.summary, shots: visual.shots, results: visual.results }, null, 2));
    }

    // ============================================================
    // 4. 性能
    // ============================================================
    let perfAudit = null;
    if (has('perf')) {
      perfAudit = await runPerformanceAudit(cloudBase);
      for (const r of perfAudit.results) checks.push(r);
      writeFileSync(join(reportsDir, 'performance.json'), JSON.stringify(perfAudit.perf, null, 2));
    }

    // ============================================================
    // 5. 发布一致性
    // ============================================================
    let release = null;
    if (has('release')) {
      const actual = {};
      for (const [k, e] of Object.entries(EXPECT)) {
        const buf = readFileSync(join(root, e.file));
        actual[k] = { file: e.file, bytes: buf.length, sha256: sha256(buf), short: short(sha256(buf)) };
      }
      const fingerprintMatch = Object.keys(EXPECT).every((k) => actual[k].bytes === EXPECT[k].bytes && actual[k].sha256 === EXPECT[k].sha256);
      record('release-four-fingerprints', 'release', 'P0', fingerprintMatch, { actual, expected: EXPECT });
      record('release-legacy-byte-identical', 'release', 'P0', actual.legacy.bytes === 699675 && actual.legacy.sha256 === '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba', { bytes: actual.legacy.bytes, sha256: actual.legacy.sha256, short: actual.legacy.short });

      const g3Doc = readText('docs/qa/g3-landing-deploy.md');
      const docChecks = {
        harnessFull: g3Doc.includes(actual.harness.sha256) && g3Doc.includes('925,829'),
        cloudFull: g3Doc.includes(actual.cloud.sha256) && g3Doc.includes('294,813'),
        legacyFull: g3Doc.includes(actual.legacy.sha256) && g3Doc.includes('699,675'),
        siteFull: g3Doc.includes(actual.site.sha256) && g3Doc.includes('32,634'),
        section31: /## 31\. T-101/.test(g3Doc)
      };
      record('release-doc-consistency', 'release', 'P1', Object.values(docChecks).every(Boolean), { file: 'docs/qa/g3-landing-deploy.md', checks: docChecks, section: '§31' });

      const siteText = readText('site/index.html');
      const siteChecks = {
        harnessBytes: siteText.includes('925,829'),
        harnessShort: siteText.includes('fe57c77a…8dad'),
        cloudBytes: siteText.includes('294,813'),
        cloudShort: siteText.includes('2e74c782…ab09'),
        legacyBytes: siteText.includes('699,675'),
        legacyShort: siteText.includes('39c4d3fc…13ba'),
        selfHashNotEmbeddable: !siteText.includes(actual.site.sha256),
        note: 'site/index.html 不能内嵌自身 sha256；自身指纹由 g3_material_check 与 deploy_release 锁定'
      };
      record('release-site-text-consistency', 'release', 'P1', siteChecks.harnessBytes && siteChecks.harnessShort && siteChecks.cloudBytes && siteChecks.cloudShort && siteChecks.legacyBytes && siteChecks.legacyShort && siteChecks.selfHashNotEmbeddable, { file: 'site/index.html', checks: siteChecks });

      const g3Src = readText('scripts/g3_material_check.mjs');
      const g3Checks = {
        offline: g3Src.includes('699675') && g3Src.includes(actual.legacy.sha256),
        cloud: g3Src.includes('294813') && g3Src.includes(actual.cloud.sha256),
        site: g3Src.includes('32924') && g3Src.includes(actual.site.sha256),
        harnessRawFacts: g3Src.includes('离线 925,829 B') && g3Src.includes('云端 294,813 B'),
        note: 'g3_material_check 的 EXPECTED 锁定 offline/cloud/site 完整 sha；harness 以 RAW_FACTS 字节数 + 落地页短指纹校验，未在 EXPECTED 锁完整 sha（历史口径）'
      };
      record('release-g3-material-check-consistency', 'release', 'P1', g3Checks.offline && g3Checks.cloud && g3Checks.site && g3Checks.harnessRawFacts, { file: 'scripts/g3_material_check.mjs', checks: g3Checks });

      const deploySrc = readText('scripts/deploy_release.mjs');
      const deployChecks = Object.fromEntries(['site', 'harness', 'cloud', 'legacy'].map((k) => [k, deploySrc.includes(String(EXPECT[k].bytes)) && deploySrc.includes(EXPECT[k].sha256)]));
      record('release-deploy-script-consistency', 'release', 'P1', Object.values(deployChecks).every(Boolean), { file: 'scripts/deploy_release.mjs', checks: deployChecks });
      release = { actual, docChecks, siteChecks, g3Checks, deployChecks };
    }

    // ============================================================
    // 6. 部署就绪
    // ============================================================
    let deploy = null;
    if (has('deploy')) {
      const dryRun = run(['scripts/deploy_release.mjs'], { timeout: 60000 });
      const dryJson = extractJson(dryRun.stdout);
      record('deploy-dry-run-local-fingerprints', 'deploy', 'P1', Boolean(dryRun.status === 0 && dryJson && dryJson.mode === 'dry-run' && dryJson.local && Array.isArray(dryJson.local.problems) && dryJson.local.problems.length === 0),
        { command: dryRun.command, exit: dryRun.status, mode: dryJson?.mode, local: dryJson?.local, stderr: dryRun.stderr.trim().slice(0, 300) });

      const sshRun = run(['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', '-o', 'StrictHostKeyChecking=no', 'root@47.114.38.125', 'echo SSH_OK'], { cmd: 'ssh', timeout: 15000 });
      const sshOk = sshRun.status === 0 && /SSH_OK/.test(sshRun.stdout);
      const sshError = (sshRun.stderr || sshRun.error || '').trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' | ');
      record('deploy-ssh-reachability', 'deploy', 'info', sshOk ? true : null,
        { status: sshOk ? 'ok' : 'not-run', exit: sshRun.status, stdout: sshRun.stdout.trim(), error: sshError || null, note: sshOk ? 'SSH 可达' : 'SSH 不可用：记 not-run（ok:null），不编造部署/线上结果' });

      let onlineInfo = { status: 'not-run', reason: '未启用 --online', endpoints: {} };
      if (online) {
        const base = 'https://study.47.114.38.125.sslip.io';
        const eps = {};
        // 使用 curl（本沙箱 Node fetch 直连超时，curl 可正常访问；只读 GET，不改任何远端状态）
        for (const p of ['/', '/harness', '/study-agent.html', '/cloud', '/api/healthz']) {
          const tmpBody = join(tmpdir(), `t102-probe-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.bin`);
          const r = run(['-fsS', '-m', '15', '-o', tmpBody, '-w', '%{http_code}', base + p], { cmd: 'curl', timeout: 25000 });
          let info = { error: (r.stderr || r.error || 'curl failed').trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' | ').slice(0, 240) };
          if (r.status === 0 && existsSync(tmpBody)) {
            const buf = readFileSync(tmpBody);
            info = { status: Number(String(r.stdout).trim()) || 200, bytes: buf.length, sha256: sha256(buf) };
          }
          try { rmSync(tmpBody, { force: true }); } catch { /* ignore */ }
          eps[p] = info;
        }
        const gotData = ['/', '/harness', '/study-agent.html', '/cloud'].every((p) => eps[p] && eps[p].bytes != null);
        if (!gotData) {
          onlineInfo = { status: 'not-run', reason: 'curl 探测失败（网络不可用或超时）', endpoints: eps };
          record('deploy-online-readonly-probe', 'deploy', 'info', null, { base, ...onlineInfo, note: '网络不可用：记 not-run（ok:null），不编造线上结果' });
        } else {
          const matchesT96 = Object.entries(ONLINE_T96).every(([p, e]) => eps[p] && eps[p].bytes === e.bytes && eps[p].sha256 === e.sha256);
          const matchesCandidate = Object.entries({ '/': EXPECT.site, '/harness': EXPECT.harness, '/study-agent.html': EXPECT.harness, '/cloud': EXPECT.cloud }).every(([p, e]) => eps[p] && eps[p].bytes === e.bytes && eps[p].sha256 === e.sha256);
          onlineInfo = { status: 'ok', endpoints: eps, matchesT96Old: matchesT96, matchesCandidate, state: matchesCandidate ? 'candidate' : (matchesT96 ? 't96-old' : 'unknown') };
          record('deploy-online-readonly-probe', 'deploy', 'P1', eps['/'].status === 200 && (matchesT96 || matchesCandidate),
            { base, state: onlineInfo.state, matchesT96Old: matchesT96, matchesCandidate, endpoints: eps, expectedT96: ONLINE_T96 });
        }
      } else {
        record('deploy-online-readonly-probe', 'deploy', 'info', null, onlineInfo);
      }
      deploy = { dryRun: { exit: dryRun.status, local: dryJson?.local, mode: dryJson?.mode }, ssh: { status: sshOk ? 'ok' : 'not-run', exit: sshRun.status, error: sshError || null }, online: onlineInfo };
    }

    // ============================================================
    // 7. 连续 3 轮无新增 P0/P1 证据 + 遗留风险
    // ============================================================
    const g3Doc = readText('docs/qa/g3-landing-deploy.md');
    const historyChecks = {
      t982: existsSync(join(root, 'design/t-98-recheck.md')) && /P0 = 0，P1 = 0/.test(readText('design/t-98-recheck.md')),
      t992: /## 27\. T-99\.2/.test(g3Doc) && /harness-ui-selftest` \*\*223\/223/.test(g3Doc),
      t993: /## 28\. T-99\.3/.test(g3Doc) && /harness-ui-selftest` \*\*225\/225/.test(g3Doc),
      t994: /## 29\. T-99\.4/.test(g3Doc) && /harness-ui-selftest` \*\*226\/226/.test(g3Doc),
      t100: /## 30\. T-100/.test(g3Doc) && /harness-ui-selftest` \*\*227\/227/.test(g3Doc),
      t101: /## 31\. T-101/.test(g3Doc) && /harness-ui-selftest` \*\*228\/228/.test(g3Doc)
    };
    const t102NewBlocking = checks.filter((c) => (c.area === 'visual' || c.area === 'perf') && (c.severity === 'P0' || c.severity === 'P1') && c.ok === false).map((c) => c.id);
    record('history-no-new-p0-p1-evidence', 'history', 'info', Object.values(historyChecks).every(Boolean),
      { rounds: { 'T-98.2': 'design/t-98-recheck.md（P0=0/P1=0/P2 仅余收尾）', 'T-99.2': 'g3 §27（selftest 223/223、cloud 125/125、Node 306/306）', 'T-99.3': 'g3 §28（225/225、128/128、310/310）', 'T-99.4': 'g3 §29（226/226、131/131、314/314）', T100: 'g3 §30（227/227、132/132、317/317）', T101: 'g3 §31（228/228、133/133、320/320、t101 20/20）', T102: t102NewBlocking.length ? `本轮：门禁通过；独立走查新增 P0/P1 失败 ${t102NewBlocking.length} 项：${t102NewBlocking.join(', ')}` : '本轮：门禁 + 独立走查 P0/P1=0' }, checks: historyChecks, t102NewBlocking, note: 'T-98.2～T-101 连续 6 轮无新增 P0/P1 成立；仓库无名为 t-98.2 的独立 QA 文件，对应 T-98.1 后快速复评 design/t-98-recheck.md（main fb26222）；T-102 若新增 P1 则「连续 3 轮无新增」在 T-102 被打破，需修复复验' });

    // 遗留项分级（基于本轮实际结果）
    const blocking = failed('P0').concat(failed('P1'));
    const p2Failed = failed('P2');
    const residuals = { P0: [], P1: [], P2: [] };
    for (const c of failed('P0')) residuals.P0.push({ id: c.id, title: `P0 检查失败：${c.id}`, evidence: c.detail });
    for (const c of failed('P1')) residuals.P1.push({ id: c.id, title: `P1 检查失败：${c.id}`, evidence: c.detail });
    const onlineState = deploy?.online?.state || 'not-run';
    if (onlineState === 't96-old' || (deploy && deploy.ssh.status !== 'ok')) {
      residuals.P1.push({
        id: 'RISK-01', severity: 'P1',
        title: '线上仍为 T-97 部署的 T-96 候选；T-98～T-101 候选未部署（SSH 不可达，部署阻塞）',
        evidence: { ssh: deploy?.ssh || 'not-run', online: deploy?.online || 'not-run', candidate: { harness: actualOrExpected('harness'), cloud: actualOrExpected('cloud'), site: actualOrExpected('site') } },
        note: '非代码缺陷；SSH 恢复后由负责人执行 node scripts/deploy_release.mjs --execute 并按 docs/qa/g3-landing-deploy.md §4.2 当前值 curl 复核'
      });
    }
    const perfSizes = perfAudit?.perf?.sizes || null;
    residuals.P2.push({
      id: 'RISK-02', severity: 'P2',
      title: 'W3-01 运行/会话历史未实现（需决策卡：新 API、匿名会话隐私边界、离线快照语义）',
      evidence: { spec: 'design/t-99-top-harness.md G-09 / W3-01 / R-04', repo: 'server/app.js 仅 POST /api/runs、GET /api/runs/:id 等，无 GET /api/runs 列表接口；离线重置即清空', boundary: '涉及对外 API 与隐私文案变化，须负责人决策卡批准后先写失败测试再实现' },
      note: '不阻断当前发布；不得在未获批前擅自实现'
    });
    residuals.P2.push({
      id: 'RISK-03', severity: 'P2',
      title: 'CSS 卫生 aspirational 目标未达成（硬预算/确定性已通过）；gzip 余量需持续清理抵消',
      evidence: { hygiene: perfAudit ? undefined : '见 docs/qa/g3-landing-deploy.md §31 / perf_budget 报告', sizes: perfSizes, aspirational: { cssDup: 180, overriddenWeb: 240, overriddenHarness: 300, bytesCloud: 340000, bytesHarness: 950000 } },
      note: '硬预算 cloud ≤348,170 B / gzip9 ≤79,449、harness ≤962,086 B / gzip9 ≤224,933 通过；字节 aspirational 已达成，CSS 卫生 aspirational 未达成；cloud 相对 77,949 目标余量见 perf 报告'
    });
    residuals.P2.push({
      id: 'RISK-04', severity: 'P2',
      title: '真人测试 0/0；读屏器人工走查、真机触屏、跨浏览器未做；G1 Gate 未签核',
      evidence: { scope: '仅 Linux Chrome headless 自动化 + 本地 fixture', humanTests: '0/0', structured5s60s: '0/0', screenReader: 'not-run', realDevice: 'not-run', crossBrowser: 'not-run' },
      note: '自动化通过不等于用户可用；不得对外宣称读屏器验收/无障碍合规/真机可用'
    });
    residuals.P2.push({
      id: 'RISK-05', severity: 'P2',
      title: '落地页 A-16：40–43px 触控目标未统一提升至 44px（≥40 下限已满足）',
      evidence: { doc: 'design/t-96-a11y-perf.md:102', note: '44px 为推荐值；本轮四视口落地页 height<40=0，宽度 <40 的内联文字链接记为观察项' },
      note: '可选打磨'
    });
    residuals.P2.push({
      id: 'RISK-06', severity: 'P2',
      title: 't30a 已知 P2：site-link-count-zero（site/index.html 仅 1 个 data:, favicon）',
      evidence: { gating: 'openP0=0/openP1=0/openP2=1', failedChecks: ['site-link-count-zero'], note: 't30b externalRequests=0，无外部请求，非阻断' }
    });
    if (perfAudit?.perf) {
      const h = readText('scripts/perf_budget.mjs');
      // 记录实际 hygiene（若 gates 段未跑则从 perf_budget 现场读取）
      if (!residuals.P2[1].evidence.hygiene || residuals.P2[1].evidence.hygiene === undefined) {
        try {
          const pb = JSON.parse(readFileSync(join(reportsDir, 'perf_budget.json'), 'utf8'));
          residuals.P2[1].evidence.hygiene = { web: pb.hygiene['web/styles.css'], harness: pb.hygiene['src/ui/harness.css'] };
        } catch { /* ignore */ }
      }
      void h;
    }
    for (const c of p2Failed) {
      residuals.P2.push({ id: `CHECK-${c.id}`, severity: 'P2', title: `P2 检查未通过：${c.id}`, evidence: c.detail });
    }

    const failedBlocking = failed('P0').concat(failed('P1'));
    const exitCode = (failedBlocking.length > 0 || (failOnResidual && residuals.P1.length > 0)) ? 1 : 0;
    const gates = {};
    for (const c of checks.filter((x) => x.area === 'gate')) {
      if (c.id === 'gate-t30a-no-open-p0-p1') gates.t30a = c.detail;
      else gates[c.id] = c.detail;
    }
    const regressions = {};
    for (const c of checks.filter((x) => x.area === 'regression')) regressions[c.id] = c.detail;

    const summary = {
      ok: exitCode === 0,
      exitCode,
      policy: 'P0/P1 检查失败退出 1；not-run/info 不计失败；--fail-on-residual 时遗留 P1 也退出 1',
      failedBlockingCount: failedBlocking.length,
      failedBlocking: failedBlocking.map((c) => ({ id: c.id, severity: c.severity, area: c.area, detail: c.detail })),
      p2FailedCount: p2Failed.length,
      p2Failed: p2Failed.map((c) => ({ id: c.id, detail: c.detail })),
      infoOrNotRunCount: checks.filter((c) => c.ok === null).length,
      checksTotal: checks.length,
      gates,
      regressions,
      visual: visual ? { total: visual.results.length, passed: visual.results.filter((r) => r.ok).length, failed: visual.results.filter((r) => !r.ok).length, shots: visual.shots.length, summary: visual.summary } : null,
      performance: perfAudit ? perfAudit.perf : null,
      fingerprints: release ? release.actual : null,
      deploy: deploy ? { ssh: deploy.ssh, online: deploy.online, dryRun: deploy.dryRun } : null,
      residuals,
      screenshotsDir: shotsDir
    };
    const report = { meta, summary, checks };
    const reportPath = join(outDir, 't102-final-report.json');
    writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ ok: summary.ok, exitCode, failedBlockingCount: summary.failedBlockingCount, p2FailedCount: summary.p2FailedCount, checksTotal: summary.checksTotal, gates: summary.gates, visual: summary.visual ? { total: summary.visual.total, passed: summary.visual.passed, failed: summary.visual.failed, shots: summary.visual.shots } : null, performance: summary.performance ? { offline: summary.performance.offline.median, cloud: summary.performance.cloud.median, sizes: summary.performance.sizes, syncJs: { cloud: summary.performance.cloud.syncJs.syncGzip, offline: summary.performance.offline.syncJs.syncGzip } } : null, fingerprints: summary.fingerprints, residuals: { P0: summary.residuals.P0.length, P1: summary.residuals.P1.length, P2: summary.residuals.P2.length }, report: reportPath, screenshotsDir: shotsDir }, null, 2));
    process.exitCode = exitCode;
  } finally {
    if (cloud) { try { await cloud.close(); } catch { /* ignore */ } }
  }
}

function actualOrExpected(k) {
  const e = EXPECT[k];
  return { file: e.file, bytes: e.bytes, sha256: e.sha256 };
}

main().catch((e) => { console.error(String(e && e.stack ? e.stack : e)); process.exit(1); });
