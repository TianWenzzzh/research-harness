// T-29C 云端 P1 红队验收公共库（真实服务模式 + 本地真实 server 启动模式；无服务时明确 skip）。
// 对齐 docs/cloud-p1/contracts.md（cloud-p1/0.1）：匿名 cookie sa_anon、/api/session、POST /api/runs、GET run、SSE、POST decisions、POST export、/api/healthz、/api/metrics。
// --local（别名 --fixture）：启动真实 server/app.js（createCloudApp），仅注入离线检索 fixture（不访问真实外网/模型），无 LLM Key 或注入本地 LLM fixture。
// 口径：内部自动化（非真人）；local 模式为真实 server 本地门控，但不是真实外网检索/模型/ECS 端到端；真实三问/2C4G 未跑时不得编造。
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCloudApp } from '../../server/app.js';
import { loadConfig } from '../../server/config.js';
import { parseOpenAlexResponse } from '../../server/adapters/retrieval/openalex.js';

export const here = dirname(fileURLToPath(import.meta.url));
export const root = resolve(here, '../..');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

export function parseArgs(argv = process.argv.slice(2)) {
  const args = { local: false, baseUrl: '', report: '', timeoutMs: 12000 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--local' || a === '--fixture') args.local = true;
    else if (a === '--base-url') args.baseUrl = argv[++i] || '';
    else if (a === '--report') args.report = argv[++i] || '';
    else if (a === '--timeout-ms') args.timeoutMs = Number(argv[++i]) || args.timeoutMs;
  }
  return args;
}

export function loadContract() {
  const rel = 'docs/cloud-p1/contracts.md';
  const p = join(root, rel);
  if (!existsSync(p)) return { path: rel, present: false, bytes: 0, sha256: null, tokens: {} };
  const text = readFileSync(p, 'utf8');
  const tokens = {
    version: /cloud-p1\/0\.1/.test(text),
    session: /\/api\/session/.test(text),
    postRuns: /POST`?\s*\|\s*`?\/api\/runs/.test(text) || /POST\s+\/api\/runs/.test(text) || /`POST`\s*\|\s*`\/api\/runs`/.test(text),
    sse: /text\/event-stream/.test(text),
    decisions: /\/api\/runs\/:id\/decisions/.test(text),
    export: /\/api\/runs\/:id\/export/.test(text),
    healthz: /\/api\/healthz/.test(text),
    metrics: /\/api\/metrics/.test(text),
    cookie: /sa_anon/.test(text)
  };
  return { path: rel, present: true, bytes: Buffer.byteLength(text), sha256: sha256(text), tokens };
}

export function resolveMode(args) {
  if (args.local) return { mode: 'local', baseUrl: '', metricsToken: '', authKey: '' };
  const baseUrl = (args.baseUrl || process.env.CLOUD_BASE_URL || '').replace(/\/+$/, '');
  if (!baseUrl) return { mode: 'skip', baseUrl: '', metricsToken: '', authKey: '' };
  return {
    mode: 'service',
    baseUrl,
    metricsToken: process.env.CLOUD_METRICS_TOKEN || '',
    authKey: ''
  };
}

export function writeReport(args, name, report) {
  const out = args.report || join(root, 'private/cloud-p1', `${name}.json`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(report, null, 2));
  return out;
}

export function skipReport(args, name, extra = {}) {
  const report = {
    ok: null,
    skipped: true,
    mode: 'skip',
    reason: '未设置 CLOUD_BASE_URL 且未指定 --local（无服务可测；明确 skip，不视为通过）',
    startedAt: new Date().toISOString(),
    contract: loadContract(),
    checks: [],
    findings: [],
    ...extra
  };
  const out = writeReport(args, name, report);
  console.log(JSON.stringify({ ok: null, skipped: true, mode: 'skip', name, reason: report.reason, contract: report.contract, report: out }, null, 2));
  return report;
}

// ---------- HTTP 客户端（匿名 cookie jar sa_anon） ----------
export function makeClient(baseUrl, { timeoutMs = 12000 } = {}) {
  let cookie = '';
  function absorbCookie(res) {
    const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
    for (const c of list) {
      const m = /(sa_anon=[a-f0-9]{32})/.exec(String(c || ''));
      if (m) cookie = m[1];
    }
  }
  async function request(method, path, { headers = {}, body, rawBody, cookieOverride, timeout = timeoutMs, redirect = 'manual' } = {}) {
    const h = { ...headers };
    const c = cookieOverride !== undefined ? cookieOverride : cookie;
    if (c) h.Cookie = c;
    let payload;
    if (rawBody !== undefined) payload = rawBody;
    else if (body !== undefined) { payload = JSON.stringify(body); if (!h['Content-Type'] && !h['content-type']) h['Content-Type'] = 'application/json'; }
    const t0 = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(new Error('timeout')), timeout);
    try {
      const res = await fetch(`${baseUrl}${path}`, { method, headers: h, body: payload, signal: ctrl.signal, redirect });
      absorbCookie(res);
      const text = await res.text();
      let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
      return { ok: true, status: res.status, headers: Object.fromEntries(res.headers.entries()), text, json, ms: Date.now() - t0, cookie };
    } catch (e) {
      return { ok: false, status: 0, headers: {}, text: '', json: null, error: String(e && e.message ? e.message : e), ms: Date.now() - t0, cookie };
    } finally { clearTimeout(timer); }
  }
  async function ensureSession() { if (!cookie) await request('GET', '/api/session'); return cookie; }
  function resetSession() { cookie = ''; }
  return { baseUrl, request, ensureSession, resetSession, get cookie() { return cookie; }, set cookie(v) { cookie = v; } };
}

export async function readSSE(url, { headers = {}, timeoutMs = 8000, maxEvents = 300, stopAfter = null } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error('sse-timeout')), timeoutMs);
  const events = [];
  let status = 0; let contentType = '';
  try {
    const res = await fetch(url, { headers: { Accept: 'text/event-stream', ...headers }, signal: ctrl.signal, redirect: 'manual' });
    status = res.status; contentType = res.headers.get('content-type') || '';
    if (!res.ok || !res.body) return { ok: false, status, contentType, events, error: 'bad-response' };
    const reader = res.body.getReader(); const dec = new TextDecoder();
    let buf = ''; let cur = { event: 'message', id: '', data: '' };
    const dispatch = () => {
      if (!cur.data && cur.event === 'message' && !cur.id) return;
      const ev = { event: cur.event, id: cur.id, data: cur.data, at: Date.now() };
      events.push(ev); cur = { event: 'message', id: '', data: '' };
      if ((stopAfter && stopAfter(events)) || events.length >= maxEvents) { try { ctrl.abort(); } catch { /* ignore */ } }
    };
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        let line = buf.slice(0, idx); buf = buf.slice(idx + 1);
        if (line.endsWith('\r')) line = line.slice(0, -1);
        if (line === '') { dispatch(); if (ctrl.signal.aborted) break; continue; }
        if (line.startsWith(':')) continue;
        const i = line.indexOf(':'); const field = i >= 0 ? line.slice(0, i) : line; let val = i >= 0 ? line.slice(i + 1) : ''; if (val.startsWith(' ')) val = val.slice(1);
        if (field === 'event') cur.event = val; else if (field === 'data') cur.data += (cur.data ? '\n' : '') + val; else if (field === 'id') cur.id = val;
      }
      if (ctrl.signal.aborted) break;
    }
    return { ok: true, status, contentType, events, aborted: ctrl.signal.aborted, error: null };
  } catch (e) {
    const aborted = ctrl.signal.aborted;
    return { ok: aborted && events.length > 0, status, contentType, events, aborted, error: aborted ? null : String(e && e.message ? e.message : e) };
  } finally { clearTimeout(timer); }
}

export function parseEventData(ev) {
  try { return JSON.parse(ev.data); } catch { return null; }
}

// ---------- 本地真实 server 启动（注入离线检索/模型 fixture；不访问真实外网） ----------
const OA = { results: [
  { id: 'https://openalex.org/W9001', doi: 'https://doi.org/10.1234/smoke.1001', display_name: 'Study time and mathematics achievement: an observational analysis', publication_year: 2024, authorships: [{ author: { display_name: 'Ada Lovelace' } }], primary_location: { source: { display_name: 'Journal of Learning Analytics' }, landing_page_url: 'https://example.org/smoke/1001' }, abstract_inverted_index: { 'This': [0], 'study': [1], 'examines': [2], 'study': [3], 'time': [4], 'and': [5], 'mathematics': [6], 'achievement': [7], 'in': [8], 'observational': [9], 'data.': [10] } },
  { id: 'https://openalex.org/W9002', doi: 'https://doi.org/10.1234/smoke.2002', display_name: 'Family support and school performance: an observational review', publication_year: 2021, authorships: [{ author: { display_name: 'Grace Hopper' } }], primary_location: { source: { display_name: 'Education Review' }, landing_page_url: 'https://example.org/smoke/2002' }, abstract_inverted_index: { 'Family': [0], 'support': [1], 'is': [2], 'associated': [3], 'with': [4], 'school': [5], 'performance.': [6] } }
] };
const CR = { message: { items: [
  { DOI: '10.1234/smoke.1001', title: ['Study time and mathematics achievement: an observational analysis'], author: [{ given: 'Ada', family: 'Lovelace' }], issued: { 'date-parts': [[2024]] }, 'container-title': ['Journal of Learning Analytics'], URL: 'https://example.org/smoke/cr1001', abstract: '<jats:p>Longer Crossref abstract: study time and mathematics achievement in observational data.</jats:p>' },
  { DOI: '10.1234/smoke.3003', title: ['A second Crossref record on student outcomes'], author: [{ given: 'Marie', family: 'Curie' }], issued: { 'date-parts': [[2020]] }, 'container-title': ['Research Methods Quarterly'], URL: 'https://example.org/smoke/cr3003', abstract: '<jats:p>Second record with a distinct DOI and abstract.</jats:p>' }
] } };
const ARXIV = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom"><entry><id>http://arxiv.org/abs/2409.13740v1</id><published>2024-09-17T00:00:00Z</published><title>Language agents achieve superhuman synthesis of scientific knowledge</title><summary>PaperQA2 uses tools and evidence gathering for scientific literature question answering.</summary><author><name>FutureHouse Authors</name></author></entry></feed>`;
const VALID_EV_ID = parseOpenAlexResponse(OA, { retrievedAt: '2026-12-20T00:00:00.000Z' })[0].id;
export const LOCAL_LLM_TEXT = JSON.stringify({
  summary: '本地 fixture 模型建议（untrusted）',
  suggestedClaims: [
    { text: `基于真实检索记录的草稿建议 [${VALID_EV_ID}]`, evidenceIds: [VALID_EV_ID] },
    { text: '编造引用 10.9999/smoke.fake', evidenceIds: [VALID_EV_ID] }
  ],
  reviewNotes: ['建议核对全文与观察性局限']
});
export const LOCAL_DEFAULT_METRICS_TOKEN = 'local-metrics-token-not-real';
export const LOCAL_DEFAULT_LLM_KEY = 'local-llm-key-not-real';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
}
function sseResponse(text) {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const part of [text.slice(0, Math.floor(text.length / 2)), text.slice(Math.floor(text.length / 2))]) {
        controller.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: part } }] })}\n\n`));
      }
      controller.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 50, completion_tokens: 20 } })}\n\n`));
      controller.enqueue(enc.encode('data: [DONE]\n\n'));
      controller.close();
    }
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
function makeFixtureFetch({ retrieval = 'ok', llm = 'ok', calls = [] } = {}) {
  return async (url, init = {}) => {
    const u = new URL(String(url));
    calls.push({ host: u.hostname, url: String(url), method: init.method || 'GET' });
    if (u.hostname === 'api.openalex.org') {
      if (retrieval === 'fail') return new Response('err', { status: 500 });
      if (retrieval === 'empty') return jsonResponse({ results: [] });
      return jsonResponse(OA);
    }
    if (u.hostname === 'api.crossref.org') {
      if (retrieval === 'fail') return new Response('err', { status: 500 });
      if (retrieval === 'empty') return jsonResponse({ message: { items: [] } });
      return jsonResponse(CR);
    }
    if (u.hostname === 'export.arxiv.org') {
      if (retrieval === 'fail') return new Response('err', { status: 500 });
      if (retrieval === 'empty') return new Response('<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"></feed>', { status: 200 });
      return new Response(ARXIV, { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    }
    if (u.hostname === 'llm.example.test') {
      if (llm === 'fail') return new Response('err', { status: 500 });
      return sseResponse(LOCAL_LLM_TEXT);
    }
    throw new Error(`unexpected host ${u.hostname}`);
  };
}

export async function startLocalServer({
  env = {},
  retrieval = 'ok',
  llm = 'ok',
  llmKey = '',
  metricsToken = LOCAL_DEFAULT_METRICS_TOKEN,
  calls = [],
  realSleep = false,
  useDefaults = false,
  root: repoRoot = root
} = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'rh-cloud-rt-'));
  const limitEnv = useDefaults ? {} : {
    CLOUD_ANON_RUNS_PER_WINDOW: '50',
    CLOUD_IP_RUNS_PER_WINDOW: '500',
    CLOUD_DAILY_RUN_BUDGET: '500',
    CLOUD_DAILY_RETRIEVAL_BUDGET: '200',
    CLOUD_DAILY_LLM_BUDGET_USD: '10',
    CLOUD_DAILY_LLM_TOKEN_BUDGET: '100000'
  };
  const baseEnv = {
    DATA_DIR: tmp,
    NODE_ENV: 'test',
    CLOUD_METRICS_TOKEN: metricsToken,
    LLM_KEY: llmKey,
    ...(llmKey ? { LLM_BASE_URL: 'https://llm.example.test/v1', LLM_MODEL: 'local-fixture-model', CLOUD_LLM_INPUT_USD_PER_1K: '1', CLOUD_LLM_OUTPUT_USD_PER_1K: '2' } : {}),
    CLOUD_LLM_TIMEOUT_MS: '1000',
    CLOUD_LLM_MAX_RETRIES: '0',
    CLOUD_LLM_RETRY_DELAY_MS: '0',
    CLOUD_RETRIEVAL_TIMEOUT_MS: '1000',
    CLOUD_RETRIEVAL_RETRIES: '0',
    CLOUD_RETRIEVAL_RETRY_DELAY_MS: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_OPENALEX_MS: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_CROSSREF_MS: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_ARXIV_MS: '0',
    CLOUD_MAX_CONCURRENCY: '2',
    CLOUD_MAX_QUEUE: '32',
    CLOUD_STEP_DELAY_MS: '0',
    ...limitEnv,
    ...env
  };
  const logs = [];
  const config = loadConfig(baseEnv, { root: repoRoot, dataDir: tmp });
  const fetchImpl = makeFixtureFetch({ retrieval, llm, calls });
  const app = createCloudApp({ root: repoRoot, config, fetchImpl, logStream: { write(l) { logs.push(String(l)); } }, ...(realSleep ? {} : { sleep: async () => {} }) });
  await app.listen(0, '127.0.0.1');
  const baseUrl = `http://127.0.0.1:${app.port}`;
  return {
    baseUrl, app, logs, tmp, config, calls, metricsToken, llmKey,
    retrievalMode: retrieval, llmMode: llm,
    async close() {
      try { await app.close({ drainMs: 800 }); } catch { /* ignore */ }
      try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  };
}

export function waitForRun(client, runId, statuses, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  return (async () => {
    while (Date.now() < deadline) {
      const r = await client.request('GET', `/api/runs/${encodeURIComponent(runId)}`);
      if (r.status === 200 && r.json && r.json.run && statuses.includes(r.json.run.status)) return r.json;
      await sleep(25);
    }
    return null;
  })();
}
