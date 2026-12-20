// 云端 P1 smoke：HTTP/SSE/检索/模型 advisory/降级/限流/安全/证据门控/导出（离线 fixture，不访问真实外网/模型）。
// 用法：node scripts/cloud_smoke.mjs
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCloudApp } from '../server/app.js';
import { loadConfig } from '../server/config.js';
import { parseOpenAlexResponse } from '../server/adapters/retrieval/openalex.js';
import { assertAllowedUrl, SafeFetchError } from '../server/adapters/retrieval/safe_fetch.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const OA = {
  results: [
    {
      id: 'https://openalex.org/W9001',
      doi: 'https://doi.org/10.1234/smoke.1001',
      display_name: 'Study time and mathematics achievement: an observational analysis',
      publication_year: 2024,
      authorships: [{ author: { display_name: 'Ada Lovelace' } }],
      primary_location: { source: { display_name: 'Journal of Learning Analytics' }, landing_page_url: 'https://example.org/smoke/1001' },
      abstract_inverted_index: { 'This': [0], 'study': [1], 'examines': [2], 'study': [3], 'time': [4], 'and': [5], 'mathematics': [6], 'achievement': [7], 'in': [8], 'observational': [9], 'data.': [10] }
    },
    {
      id: 'https://openalex.org/W9002',
      doi: 'https://doi.org/10.1234/smoke.2002',
      display_name: 'Family support and school performance: an observational review',
      publication_year: 2021,
      authorships: [{ author: { display_name: 'Grace Hopper' } }],
      primary_location: { source: { display_name: 'Education Review' }, landing_page_url: 'https://example.org/smoke/2002' },
      abstract_inverted_index: { 'Family': [0], 'support': [1], 'is': [2], 'associated': [3], 'with': [4], 'school': [5], 'performance.': [6] }
    }
  ]
};
const CR = {
  message: {
    items: [
      {
        DOI: '10.1234/smoke.1001',
        title: ['Study time and mathematics achievement: an observational analysis'],
        author: [{ given: 'Ada', family: 'Lovelace' }],
        issued: { 'date-parts': [[2024]] },
        'container-title': ['Journal of Learning Analytics'],
        URL: 'https://example.org/smoke/cr1001',
        abstract: '<jats:p>Longer Crossref abstract: study time and mathematics achievement in observational data.</jats:p>'
      },
      {
        DOI: '10.1234/smoke.3003',
        title: ['A second Crossref record on student outcomes'],
        author: [{ given: 'Marie', family: 'Curie' }],
        issued: { 'date-parts': [[2020]] },
        'container-title': ['Research Methods Quarterly'],
        URL: 'https://example.org/smoke/cr3003',
        abstract: '<jats:p>Second record with a distinct DOI and abstract.</jats:p>'
      }
    ]
  }
};
const ARXIV = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom"><entry><id>http://arxiv.org/abs/2409.13740v1</id><published>2024-09-17T00:00:00Z</published><title>Language agents achieve superhuman synthesis of scientific knowledge</title><summary>PaperQA2 uses tools and evidence gathering for scientific literature question answering.</summary><author><name>FutureHouse Authors</name></author></entry></feed>`;

const validId = parseOpenAlexResponse(OA, { retrievedAt: '2026-12-20T00:00:00.000Z' })[0].id;
const llmText = JSON.stringify({
  summary: 'smoke 模型建议（untrusted）',
  suggestedClaims: [
    { text: `基于真实检索记录的草稿建议 [${validId}]`, evidenceIds: [validId] },
    { text: '编造引用 10.9999/smoke.fake', evidenceIds: [validId] }
  ],
  reviewNotes: ['建议核对全文与观察性局限']
});

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
}
function sse(text) {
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

function makeFetch({ retrieval = 'ok', llm = 'ok', calls = [] } = {}) {
  return async (url, init = {}) => {
    const u = new URL(String(url));
    calls.push({ host: u.hostname, url: String(url), method: init.method || 'GET' });
    if (u.hostname === 'api.openalex.org') {
      if (retrieval === 'fail') return new Response('err', { status: 500 });
      if (retrieval === 'empty') return json({ results: [] });
      return json(OA);
    }
    if (u.hostname === 'api.crossref.org') {
      if (retrieval === 'fail') return new Response('err', { status: 500 });
      if (retrieval === 'empty') return json({ message: { items: [] } });
      return json(CR);
    }
    if (u.hostname === 'export.arxiv.org') {
      if (retrieval === 'fail') return new Response('err', { status: 500 });
      if (retrieval === 'empty') return new Response('<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"></feed>', { status: 200 });
      return new Response(ARXIV, { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    }
    if (u.hostname === 'llm.example.test') {
      if (llm === 'fail') return new Response('err', { status: 500 });
      return sse(llmText);
    }
    throw new Error(`unexpected host ${u.hostname}`);
  };
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function startApp(envOverrides, fetchImpl, dataDir = null) {
  const tmp = dataDir || mkdtempSync(join(tmpdir(), 'rh-cloud-smoke-'));
  const env = {
    DATA_DIR: tmp,
    NODE_ENV: 'test',
    CLOUD_METRICS_TOKEN: 'smoke-metrics-token',
    LLM_KEY: 'smoke-llm-key-not-real',
    LLM_BASE_URL: 'https://llm.example.test/v1',
    LLM_MODEL: 'smoke-model',
    CLOUD_LLM_INPUT_USD_PER_1K: '1',
    CLOUD_LLM_OUTPUT_USD_PER_1K: '2',
    CLOUD_LLM_TIMEOUT_MS: '1000',
    CLOUD_LLM_MAX_RETRIES: '0',
    CLOUD_RETRIEVAL_TIMEOUT_MS: '1000',
    CLOUD_RETRIEVAL_RETRIES: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_OPENALEX_MS: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_CROSSREF_MS: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_ARXIV_MS: '0',
    CLOUD_ANON_RUNS_PER_WINDOW: '50',
    CLOUD_IP_RUNS_PER_WINDOW: '500',
    CLOUD_DAILY_RUN_BUDGET: '500',
    CLOUD_DAILY_RETRIEVAL_BUDGET: '200',
    CLOUD_DAILY_LLM_BUDGET_USD: '10',
    CLOUD_DAILY_LLM_TOKEN_BUDGET: '100000',
    CLOUD_MAX_CONCURRENCY: '2',
    CLOUD_STEP_DELAY_MS: '0',
    ...envOverrides
  };
  const logs = [];
  const config = loadConfig(env, { root, dataDir: tmp });
  const app = createCloudApp({ root, config, fetchImpl, logStream: { write(l) { logs.push(l); } }, sleep: async () => {} });
  await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${app.port}`;
  async function session() {
    const r = await fetch(`${base}/api/session`);
    const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
    return { cookie, json: await r.json() };
  }
  async function call(pathname, { method = 'GET', cookie = null, body, headers = {}, rawBody } = {}) {
    const init = { method, headers: { ...(headers || {}) } };
    if (cookie) init.headers.cookie = cookie;
    if (rawBody !== undefined) init.body = rawBody;
    else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
    const r = await fetch(`${base}${pathname}`, init);
    const text = await r.text();
    let j = null;
    try { j = JSON.parse(text); } catch { /* ignore */ }
    return { status: r.status, headers: r.headers, json: j, text };
  }
  async function close() {
    try { await app.close({ drainMs: 1000 }); } catch { /* ignore */ }
    if (!dataDir) rmSync(tmp, { recursive: true, force: true });
  }
  return { app, base, tmp, logs, config, session, call, close };
}

async function waitRun(t, runId, cookie, statuses, timeout = 10000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const r = await t.call(`/api/runs/${runId}`, { cookie });
    if (r.status === 200 && statuses.includes(r.json.run.status)) return r.json;
    await sleep(15);
  }
  throw new Error(`waitRun timeout for ${statuses.join('/')}`);
}

async function openSse(t, runId, cookie) {
  const res = await fetch(`${t.base}/api/runs/${runId}/events`, { headers: { cookie, accept: 'text/event-stream' } });
  if (res.status !== 200) throw new Error(`SSE status ${res.status}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const frames = [];
  let ended = false;
  async function pump() {
    if (ended) return false;
    const result = await Promise.race([reader.read(), new Promise((r) => setTimeout(() => r({ timeout: true }), 400))]);
    if (result.timeout) return true;
    if (result.done) { ended = true; return false; }
    buf += dec.decode(result.value, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      let event = 'message';
      let data = '';
      let id = null;
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
        else if (line.startsWith('id:')) id = line.slice(3).trim();
      }
      if (data) {
        let parsed = data;
        try { parsed = JSON.parse(data); } catch { /* keep */ }
        frames.push({ event, data: parsed, id });
      }
    }
    return true;
  }
  async function readUntil(pred, timeout = 10000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (pred(frames)) return true;
      if (ended) break;
      const ok = await pump();
      if (!ok && ended) break;
    }
    return pred(frames);
  }
  return { frames, readUntil, close() { try { reader.cancel(); } catch { /* ignore */ } } };
}

const results = [];
async function check(id, fn) {
  try {
    const detail = await fn();
    results.push({ id, ok: true, detail: detail ?? null });
  } catch (err) {
    results.push({ id, ok: false, error: err?.message || String(err) });
  }
}
function assert(cond, message) {
  if (!cond) throw new Error(message || 'assertion failed');
}

async function main() {
  // 0) SSRF 白名单纯检查
  await check('security-ssrf-whitelist', async () => {
    assert(assertAllowedUrl('https://api.openalex.org/works?search=x', { allowedHosts: ['api.openalex.org'] }).hostname === 'api.openalex.org');
    for (const bad of ['http://api.openalex.org/x', 'https://evil.example/x', 'https://127.0.0.1/x', 'https://user:pass@api.openalex.org/x']) {
      let blocked = false;
      try { assertAllowedUrl(bad, { allowedHosts: ['api.openalex.org'] }); } catch (e) { blocked = e instanceof SafeFetchError && e.code === 'SSRF_BLOCKED'; }
      assert(blocked, `未拦截 ${bad}`);
    }
    return '4 bad urls blocked';
  });

  const calls = [];
  const t = await startApp({}, makeFetch({ calls }), null);
  try {
    await check('healthz-ok', async () => {
      const r = await t.call('/api/healthz');
      assert(r.status === 200 && r.json.ok && r.json.checks.db === 'ok' && r.json.checks.storage === 'ok', `health ${r.status}`);
      return { version: r.json.version, llmConfigured: r.json.features.llmConfigured };
    });
    await check('metrics-auth', async () => {
      const no = await t.call('/api/metrics');
      assert(no.status === 401, `unauth ${no.status}`);
      const ok = await t.call('/api/metrics', { headers: { authorization: 'Bearer smoke-metrics-token' } });
      assert(ok.status === 200 && ok.json.ok, `auth ${ok.status}`);
      return '401 without token, 200 with token';
    });
    await check('session-anonymous-quota', async () => {
      const s = await t.session();
      assert(/^sa_anon=[a-f0-9]{32}$/.test(s.cookie), 'missing cookie');
      assert(s.json.quota.runs.remaining === 50, `quota ${JSON.stringify(s.json.quota)}`);
      return { cookie: 'set', runsLimit: s.json.quota.runs.limit };
    });

    const s = await t.session();
    const cookie = s.cookie;
    await check('security-cross-origin-and-validation', async () => {
      const cross = await t.call('/api/runs', { method: 'POST', cookie, body: { question: 'x' }, headers: { origin: 'https://evil.example' } });
      assert(cross.status === 403 && cross.json.error.code === 'CROSS_ORIGIN_FORBIDDEN', `cross ${cross.status}`);
      const empty = await t.call('/api/runs', { method: 'POST', cookie, body: { question: '' } });
      assert(empty.status === 400 && empty.json.error.code === 'VALIDATION_ERROR', `empty ${empty.status}`);
      const noAuth = await t.call('/api/runs/run-unknown', { cookie });
      assert(noAuth.status === 404, `unknown ${noAuth.status}`);
      return 'cross-origin 403, empty 400, unknown run 404';
    });

    let runId = null;
    let sse = null;
    await check('run-create-and-sse-waiting', async () => {
      const c = await t.call('/api/runs', { method: 'POST', cookie, body: { question: '学习时间与数学成绩的观察性关联如何表述？' } });
      assert(c.status === 202 && c.json.ok && c.json.runId, `create ${c.status}`);
      runId = c.json.runId;
      sse = await openSse(t, runId, cookie);
      const got = await sse.readUntil((frames) => frames.some((f) => (f.event === 'status' && f.data.status === 'waiting_human') || (f.event === 'snapshot' && f.data.run && f.data.run.status === 'waiting_human')));
      assert(got, 'SSE no waiting_human');
      const snap = await waitRun(t, runId, cookie, ['waiting_human']);
      assert(snap.run.status === 'waiting_human' && snap.run.degraded === false, `degraded ${JSON.stringify(snap.run.degradeReasons)}`);
      assert(snap.evidenceCards.length >= 4 && snap.evidenceCards.every((x) => x.category === 'real_public' && x.sourceHash.startsWith('sha256:')), 'evidence cards');
      assert(snap.evidenceCards.some((x) => x.doi === '10.1234/smoke.1001' && x.abstract.includes('Longer Crossref abstract')), 'dedupe abstract');
      assert(snap.llm.status === 'ok' && snap.llm.advisory.suggestedClaims.length === 1 && snap.llm.advisory.rejectedSuggestions.length === 1, 'advisory validation');
      assert(JSON.stringify(snap.claims).includes('10.9999/smoke.fake') === false, 'fake DOI leaked into claims');
      const types = new Set(snap.run.steps.map((x) => x.id));
      for (const id of ['frame', 'scout', 'design', 'analyze', 'draft', 'review', 'human_gate']) assert(types.has(id), `missing step ${id}`);
      return { runId, evidence: snap.evidenceCards.length, llmStatus: snap.llm.status };
    });

    await check('evidence-gate-open-blocker-and-override-reason', async () => {
      const snap = await waitRun(t, runId, cookie, ['waiting_human']);
      const blockers = snap.findings.filter((f) => f.severity === 'blocker' && f.status === 'open');
      assert(blockers.length >= 2, `blockers ${blockers.length}`);
      const early = await t.call(`/api/runs/${runId}/export`, { method: 'POST', cookie, body: {} });
      assert(early.status === 409 && early.json.error.code === 'NOT_DONE', `early export ${early.status}`);
      const noReason = await t.call(`/api/runs/${runId}/decisions`, { method: 'POST', cookie, body: { decisions: [{ findingId: blockers[0].id, action: 'override', actor: 'human:smoke', reason: '  ' }] } });
      assert(noReason.status === 400 && noReason.json.error.code === 'MISSING_REASON', `override no reason ${noReason.status}`);
      const nonHuman = await t.call(`/api/runs/${runId}/decisions`, { method: 'POST', cookie, body: { decisions: [{ findingId: blockers[0].id, action: 'override', actor: 'model:bot', reason: 'x' }] } });
      assert(nonHuman.status === 400 && nonHuman.json.error.code === 'NON_HUMAN_OVERRIDE', `non human ${nonHuman.status}`);
      const more = await t.call(`/api/runs/${runId}/decisions`, { method: 'POST', cookie, body: { decisions: [{ findingId: blockers[0].id, action: 'request_more', actor: 'human:smoke', reason: '请补充核对' }] } });
      assert(more.status === 200 && more.json.status === 'waiting_human' && more.json.gate.openBlockers === blockers.length, 'request_more');
      const batch = blockers.map((f, idx) => idx === 0
        ? { findingId: f.id, action: 'override', actor: 'human:smoke', reason: '人工确认保留并披露局限' }
        : { findingId: f.id, action: 'accept_fix', actor: 'human:smoke', reason: '采纳审稿修改建议' });
      const decided = await t.call(`/api/runs/${runId}/decisions`, { method: 'POST', cookie, body: { decisions: batch } });
      assert(decided.status === 200 && decided.json.status === 'done' && decided.json.replay.status === 'consistent', `decide ${decided.status} ${JSON.stringify(decided.json?.error)}`);
      assert(decided.json.findings.find((f) => f.id === blockers[0].id).status === 'overridden', 'override status');
      const gotDone = await sse.readUntil((frames) => frames.some((f) => f.event === 'done'));
      assert(gotDone, 'SSE no done');
      assert(sse.frames.some((f) => f.event === 'session' && f.data.type === 'gate_decided'), 'SSE no gate_decided');
      sse.close();
      return { blockers: blockers.length, replay: decided.json.replay.status };
    });

    await check('export-three-files-real-sources-no-secret', async () => {
      const exp = await t.call(`/api/runs/${runId}/export`, { method: 'POST', cookie, body: {} });
      assert(exp.status === 200 && exp.json.ok, `export ${exp.status} ${JSON.stringify(exp.json?.error)}`);
      const names = Object.keys(exp.json.files).sort();
      assert(names.join(',') === 'cloud-supplement.json,research-dossier.md,run-bundle.json', `files ${names}`);
      assert(exp.json.files['research-dossier.md'].includes('## 13. 云端增强、来源、缺口与降级'), 'dossier cloud section');
      assert(exp.json.files['research-dossier.md'].includes('10.1234/smoke.1001'), 'dossier doi');
      assert(exp.json.files['research-dossier.md'].includes('smoke-llm-key-not-real') === false, 'key leaked');
      assert(exp.json.files['research-dossier.md'].includes('10.9999/smoke.fake') === false, 'dossier fake model citation');
      assert(exp.json.files['research-dossier.md'].includes('草稿建议') === false, 'dossier model draft text');
      assert(exp.json.files['research-dossier.md'].includes('模型建议（非证据）'), 'dossier model notice');
      const bundle = JSON.parse(exp.json.files['run-bundle.json']);
      assert(bundle.mission.status === 'done' && bundle.evidence.some((e) => e.doi === '10.1234/smoke.1001'), 'bundle');
      const sup = JSON.parse(exp.json.files['cloud-supplement.json']);
      assert(sup.degraded === false && sup.replay.status === 'consistent' && sup.llm.advisory.trust === 'model_output', 'supplement');
      for (const metaFile of exp.json.meta.files) {
        assert(existsSync(join(t.tmp, 'files', metaFile.relPath)), `missing export file ${metaFile.name}`);
      }
      const again = await t.call(`/api/runs/${runId}/export`, { method: 'POST', cookie, body: {} });
      assert(again.status === 200 && JSON.stringify(again.json.hashes) === JSON.stringify(exp.json.hashes), 'export not idempotent');
      return { bytes: Object.fromEntries(Object.entries(exp.json.hashes).map(([k, v]) => [k, v.bytes])) };
    });

    await check('logs-and-metrics-no-secret', async () => {
      const metrics = await t.call('/api/metrics', { headers: { authorization: 'Bearer smoke-metrics-token' } });
      assert(metrics.status === 200 && metrics.json.db.runsByStatus.done === 1, 'metrics');
      const logs = t.logs.join('\n');
      assert(!logs.includes('smoke-llm-key-not-real') && !logs.includes('smoke-metrics-token'), 'secret in logs');
      return { runsDone: metrics.json.db.runsByStatus.done, retrievalCalls: metrics.json.counters.retrieval_calls_total, llmCalls: metrics.json.counters.llm_calls_total };
    });
  } finally {
    await t.close();
  }

  // 降级：无 Key + 检索失败 → 离线演示并标注
  const fallback = await startApp({ LLM_KEY: '' }, makeFetch({ retrieval: 'fail' }), null);
  try {
    await check('degrade-offline-demo-with-notice', async () => {
      const s = await fallback.session();
      const c = await fallback.call('/api/runs', { method: 'POST', cookie: s.cookie, rawBody: JSON.stringify({ question: '检索失败\u0000时的降级测试' }), headers: { 'content-type': 'application/json' } });
      assert(c.status === 202, `create ${c.status}`);
      const snap = await waitRun(fallback, c.json.runId, s.cookie, ['waiting_human']);
      assert(snap.run.question === '检索失败时的降级测试', `null byte not stripped: ${JSON.stringify(snap.run.question)}`);
      assert(snap.run.degraded === true && snap.run.evidenceSource === 'offline_demo_fallback', 'not degraded fallback');
      assert(snap.run.degradeReasons.includes('OFFLINE_DEMO_FALLBACK'), 'missing fallback reason');
      assert(snap.evidenceCards.every((x) => x.category === 'demo_corpus'), 'fallback cards not all demo_corpus');
      for (const id of ['ev-001', 'ev-002', 'ev-003']) {
        assert(snap.evidenceCards.find((x) => x.id === id)?.category === 'demo_corpus', `${id} not demo_corpus`);
      }
      const demoRefs = snap.claims.filter((cl) => (cl.evidenceIds ?? []).some((id) => ['ev-001', 'ev-002', 'ev-003'].includes(id)));
      assert(demoRefs.length >= 3 && demoRefs.every((cl) => cl.verification !== 'supported'), 'demo cards support supported claim');
      assert(snap.run.gaps.find((g) => g.code === 'OFFLINE_DEMO_FALLBACK')?.message.includes('demo_corpus'), 'fallback gap lacks demo_corpus notice');
      assert(snap.llm.status === 'not_run', `llm ${snap.llm.status}`);
      return { reasons: snap.run.degradeReasons, evidence: snap.evidenceCards.length, evidenceCategories: [...new Set(snap.evidenceCards.map((x) => x.category))] };
    });
  } finally {
    await fallback.close();
  }

  // 证据不足（禁用离线降级）
  const insufficient = await startApp({ LLM_KEY: '', CLOUD_DEGRADE_TO_DEMO: '0' }, makeFetch({ retrieval: 'empty' }), null);
  try {
    await check('degrade-insufficient-evidence-explicit', async () => {
      const s = await insufficient.session();
      const c = await insufficient.call('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '空结果禁用降级' } });
      assert(c.status === 202, `create ${c.status}`);
      const snap = await waitRun(insufficient, c.json.runId, s.cookie, ['failed']);
      assert(snap.run.error.code === 'INSUFFICIENT_EVIDENCE' && snap.evidenceCards.length === 0 && snap.artifacts.length === 0, 'not explicit insufficient');
      const exp = await insufficient.call(`/api/runs/${c.json.runId}/export`, { method: 'POST', cookie: s.cookie, body: {} });
      assert(exp.status === 409 && exp.json.error.code === 'NOT_DONE', `export ${exp.status}`);
      return { error: snap.run.error.code };
    });
  } finally {
    await insufficient.close();
  }

  // 限流
  const limited = await startApp({ LLM_KEY: '', CLOUD_ANON_RUNS_PER_WINDOW: '1', CLOUD_IP_RUNS_PER_WINDOW: '100', CLOUD_DAILY_RUN_BUDGET: '100' }, makeFetch({}), null);
  try {
    await check('rate-limit-anonymous-429', async () => {
      const s = await limited.session();
      const a = await limited.call('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '第一条' } });
      assert(a.status === 202, `first ${a.status}`);
      const b = await limited.call('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '第二条' } });
      assert(b.status === 429 && b.json.error.code === 'RATE_LIMITED' && Number(b.headers.get('retry-after')) >= 1, `second ${b.status}`);
      return { status: b.status, retryAfter: b.headers.get('retry-after') };
    });
  } finally {
    await limited.close();
  }

  // 回归：匿名窗口限额 3 次，第 4 次 429（防止 rate_limits 计数不再递增）
  const limited3 = await startApp({ LLM_KEY: '', CLOUD_ANON_RUNS_PER_WINDOW: '3', CLOUD_IP_RUNS_PER_WINDOW: '100', CLOUD_DAILY_RUN_BUDGET: '100' }, makeFetch({}), null);
  try {
    await check('rate-limit-anonymous-3-then-429', async () => {
      const s = await limited3.session();
      const statuses = [];
      const used = [];
      for (let i = 0; i < 4; i += 1) {
        const r = await limited3.call('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: `限额 ${i + 1}` } });
        statuses.push(r.status);
        if (r.status === 202) used.push(r.json.quota.runs.used);
        else assert(r.status === 429 && r.json.error.code === 'RATE_LIMITED', `unexpected ${r.status}`);
      }
      assert(statuses.join(',') === '202,202,202,429', `statuses ${statuses.join(',')}`);
      assert(used.join(',') === '1,2,3', `used ${used.join(',')}`);
      return { statuses, used };
    });
  } finally {
    await limited3.close();
  }

  // 回归：全局日预算 3 次，第 4 次 429 BUDGET_EXCEEDED 且指标递增
  const daily3 = await startApp({ LLM_KEY: '', CLOUD_ANON_RUNS_PER_WINDOW: '100', CLOUD_IP_RUNS_PER_WINDOW: '100', CLOUD_DAILY_RUN_BUDGET: '3' }, makeFetch({}), null);
  try {
    await check('budget-daily-3-then-429-metric', async () => {
      const statuses = [];
      const used = [];
      for (let i = 0; i < 4; i += 1) {
        const s = await daily3.session();
        const r = await daily3.call('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: `日预算 ${i + 1}` } });
        statuses.push(r.status);
        if (r.status === 202) used.push(r.json.quota.daily.used);
        else assert(r.status === 429 && r.json.error.code === 'BUDGET_EXCEEDED', `unexpected ${r.status}`);
      }
      assert(statuses.join(',') === '202,202,202,429', `statuses ${statuses.join(',')}`);
      assert(used.join(',') === '1,2,3', `used ${used.join(',')}`);
      const metrics = await daily3.call('/api/metrics', { headers: { authorization: 'Bearer smoke-metrics-token' } });
      assert(metrics.status === 200 && metrics.json.counters.budget_exceeded_total === 1 && metrics.json.counters.runs_created_total === 3, 'budget metric');
      return { statuses, used, budgetExceededTotal: metrics.json.counters.budget_exceeded_total };
    });
  } finally {
    await daily3.close();
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({
    ok: failed.length === 0,
    suite: 'cloud-p1-smoke',
    mode: 'offline-fixture',
    note: '未访问真实 OpenAlex/Crossref/arXiv、真实模型或 ECS；真实 E2E 由负责人提供网络/Key/SSH 后执行',
    total: results.length,
    passed,
    failed: failed.length,
    checks: results
  }, null, 2));
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, suite: 'cloud-p1-smoke', error: err?.message || String(err) }, null, 2));
  process.exit(1);
});
