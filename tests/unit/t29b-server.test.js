'use strict';
// T-29B 云端服务集成测试：HTTP/SSE/人工闸门/导出/降级/限流/预算/安全/重启恢复/持久化不变量。
// 全部使用注入 fixture fetch + mock SSE，不访问真实外网、真实模型或云主机。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const root = path.resolve(__dirname, '../..');

const OA = {
  results: [
    {
      id: 'https://openalex.org/W2001',
      doi: 'https://doi.org/10.1234/cloud.1001',
      display_name: 'Study time and mathematics achievement: an observational analysis',
      publication_year: 2024,
      authorships: [{ author: { display_name: 'Ada Lovelace' } }, { author: { display_name: 'Alan Turing' } }],
      primary_location: { source: { display_name: 'Journal of Learning Analytics' }, landing_page_url: 'https://example.org/oa/1001' },
      abstract_inverted_index: {
        'This': [0], 'study': [1], 'examines': [2], 'study': [3], 'time': [4], 'and': [5],
        'mathematics': [6], 'achievement': [7], 'in': [8], 'observational': [9], 'data.': [10]
      }
    },
    {
      id: 'https://openalex.org/W2002',
      doi: 'https://doi.org/10.1234/cloud.2002',
      display_name: 'Family support and school performance: a review of observational evidence',
      publication_year: 2021,
      authorships: [{ author: { display_name: 'Grace Hopper' } }],
      primary_location: { source: { display_name: 'Education Review' }, landing_page_url: 'https://example.org/oa/2002' },
      abstract_inverted_index: {
        'Family': [0], 'support': [1], 'is': [2], 'associated': [3], 'with': [4], 'school': [5], 'performance': [6], 'in': [7], 'observational': [8], 'studies.': [9]
      }
    }
  ]
};

const CR = {
  message: {
    items: [
      {
        DOI: '10.1234/cloud.1001',
        title: ['Study time and mathematics achievement: an observational analysis'],
        author: [{ given: 'Ada', family: 'Lovelace' }, { given: 'Alan', family: 'Turing' }],
        issued: { 'date-parts': [[2024, 5, 1]] },
        'container-title': ['Journal of Learning Analytics'],
        URL: 'https://example.org/cr/1001',
        abstract: '<jats:p>This study examines study time and mathematics achievement in observational data. Longer Crossref abstract.</jats:p>'
      },
      {
        DOI: '10.1234/cloud.3003',
        title: ['A second Crossref-only record on student outcomes'],
        author: [{ given: 'Marie', family: 'Curie' }],
        issued: { 'date-parts': [[2020]] },
        'container-title': ['Research Methods Quarterly'],
        URL: 'https://example.org/cr/3003',
        abstract: '<jats:p>Second record with a distinct DOI and abstract.</jats:p>'
      }
    ]
  }
};

const ARXIV = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">
  <entry>
    <id>http://arxiv.org/abs/2409.13740v1</id>
    <published>2024-09-17T00:00:00Z</published>
    <title>Language agents achieve superhuman synthesis of scientific knowledge</title>
    <summary>PaperQA2 is a system for scientific literature question answering with tool use and evidence gathering.</summary>
    <author><name>FutureHouse Authors</name></author>
    <arxiv:journal_ref>arXiv preprint</arxiv:journal_ref>
  </entry>
</feed>`;

const FIXED_JSON = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

function sseResponseFromText(text, usage = { prompt_tokens: 120, completion_tokens: 60 }) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      const parts = [text.slice(0, Math.max(1, Math.floor(text.length / 2))), text.slice(Math.max(1, Math.floor(text.length / 2)))];
      for (const part of parts) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: part } }] })}\n\n`));
      }
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [], usage })}\n\n`));
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    }
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

function makeFetch({ calls = [], retrievalMode = 'ok', llmMode = 'ok', llmText = '{}' } = {}) {
  return async (url, init = {}) => {
    const u = new URL(String(url));
    calls.push({ host: u.hostname, path: u.pathname, method: init.method || 'GET' });
    if (u.hostname === 'api.openalex.org') {
      if (retrievalMode === 'fail') return new Response('upstream error', { status: 500 });
      if (retrievalMode === 'empty') return FIXED_JSON({ results: [] });
      return FIXED_JSON(OA);
    }
    if (u.hostname === 'api.crossref.org') {
      if (retrievalMode === 'fail') return new Response('upstream error', { status: 500 });
      if (retrievalMode === 'empty') return FIXED_JSON({ message: { items: [] } });
      return FIXED_JSON(CR);
    }
    if (u.hostname === 'export.arxiv.org') {
      if (retrievalMode === 'fail') return new Response('upstream error', { status: 500 });
      if (retrievalMode === 'empty') return new Response('<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"></feed>', { status: 200 });
      return new Response(ARXIV, { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    }
    if (u.hostname === 'llm.example.test') {
      if (llmMode === 'fail') return new Response('upstream error', { status: 500 });
      return sseResponseFromText(llmText);
    }
    throw new Error(`unexpected host: ${u.hostname}`);
  };
}

async function validEvidenceId() {
  const { parseOpenAlexResponse } = await import('../../server/adapters/retrieval/openalex.js');
  return parseOpenAlexResponse(OA, { retrievedAt: '2026-12-20T00:00:00.000Z' })[0].id;
}

async function startTestApp({ env = {}, fetchImpl, dataDir = null, logs = [] } = {}) {
  const { loadConfig } = await import('../../server/config.js');
  const { createCloudApp } = await import('../../server/app.js');
  const tmp = dataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t29-app-'));
  const baseEnv = {
    DATA_DIR: tmp,
    NODE_ENV: 'test',
    CLOUD_ANON_RUNS_PER_WINDOW: '20',
    CLOUD_IP_RUNS_PER_WINDOW: '200',
    CLOUD_RATE_WINDOW_SECONDS: '86400',
    CLOUD_DAILY_RUN_BUDGET: '200',
    CLOUD_DAILY_RETRIEVAL_BUDGET: '200',
    CLOUD_DAILY_LLM_BUDGET_USD: '10',
    CLOUD_DAILY_LLM_TOKEN_BUDGET: '100000',
    CLOUD_RETRIEVAL_MIN_INTERVAL_OPENALEX_MS: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_CROSSREF_MS: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_ARXIV_MS: '0',
    CLOUD_MAX_CONCURRENCY: '2',
    CLOUD_STEP_DELAY_MS: '0',
    CLOUD_METRICS_TOKEN: 'metrics-test-token',
    LLM_KEY: 'test-llm-key-not-real',
    LLM_BASE_URL: 'https://llm.example.test/v1',
    LLM_MODEL: 'mock-model',
    CLOUD_LLM_INPUT_USD_PER_1K: '1',
    CLOUD_LLM_OUTPUT_USD_PER_1K: '2',
    CLOUD_LLM_TIMEOUT_MS: '1000',
    CLOUD_LLM_MAX_RETRIES: '0',
    CLOUD_RETRIEVAL_TIMEOUT_MS: '1000',
    CLOUD_RETRIEVAL_RETRIES: '0',
    CLOUD_MAX_BODY_BYTES: '32768',
    CLOUD_MAX_QUESTION_CHARS: '1200',
    ...env
  };
  const stream = { write(line) { logs.push(line); } };
  const config = loadConfig(baseEnv, { root, dataDir: tmp });
  const app = createCloudApp({
    root,
    config,
    fetchImpl: fetchImpl || makeFetch(),
    logStream: stream,
    now: () => Date.now(),
    sleep: async () => {}
  });
  await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${app.port}`;

  async function getSession() {
    const r = await fetch(`${base}/api/session`);
    const setCookie = r.headers.get('set-cookie');
    const json = await r.json();
    return { cookie: setCookie ? setCookie.split(';')[0] : null, json, status: r.status, headers: r.headers };
  }

  async function api(pathname, { method = 'GET', cookie = null, body = undefined, headers = {}, rawBody = undefined } = {}) {
    const opts = { method, headers: { ...headers } };
    if (cookie) opts.headers.cookie = cookie;
    if (rawBody !== undefined) opts.body = rawBody;
    else if (body !== undefined) {
      opts.body = JSON.stringify(body);
      opts.headers['content-type'] = 'application/json';
    }
    const r = await fetch(`${base}${pathname}`, opts);
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* non-json */ }
    return { status: r.status, headers: r.headers, json, text };
  }

  async function close({ keepData = false } = {}) {
    try { await app.close({ drainMs: 1000 }); } catch { /* ignore */ }
    if (!keepData && !dataDir) fs.rmSync(tmp, { recursive: true, force: true });
    return tmp;
  }

  return { app, base, tmp, logs, config, getSession, api, close };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitRun(api, runId, cookie, statuses, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    const res = await api(`/api/runs/${runId}`, { cookie });
    if (res.status === 200) {
      last = res.json;
      if (statuses.includes(res.json.run.status)) return res.json;
    }
    await sleep(15);
  }
  throw new Error(`等待运行状态超时：期望 ${statuses.join('/')}，最后 ${last?.run?.status}`);
}

async function openSse(base, runId, cookie) {
  const response = await fetch(`${base}/api/runs/${runId}/events`, { headers: { cookie, accept: 'text/event-stream' } });
  assert.equal(response.status, 200);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const frames = [];
  let ended = false;
  async function pump(timeoutMs = 500) {
    if (ended) return false;
    const read = reader.read();
    const timeout = new Promise((resolve) => setTimeout(() => resolve({ timeout: true }), timeoutMs));
    const result = await Promise.race([read, timeout]);
    if (result.timeout) return true;
    if (result.done) { ended = true; return false; }
    buffer += decoder.decode(result.value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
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
        try { parsed = JSON.parse(data); } catch { /* keep text */ }
        frames.push({ event, data: parsed, id });
      }
    }
    return true;
  }
  async function readUntil(predicate, timeoutMs = 10000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (predicate(frames)) return true;
      if (ended) break;
      const ok = await pump(Math.min(500, Math.max(10, deadline - Date.now())));
      if (!ok && ended) break;
    }
    return predicate(frames);
  }
  return {
    response,
    frames,
    readUntil,
    close() { try { reader.cancel(); } catch { /* ignore */ } }
  };
}

function openBlockersOf(snapshot) {
  return snapshot.findings.filter((f) => f.severity === 'blocker' && f.status === 'open');
}

test('T-29B 服务：健康检查/指标鉴权/输入校验/同源/匿名归属', async () => {
  const t = await startTestApp({ env: { LLM_KEY: '' } });
  try {
    const health = await t.api('/api/healthz');
    assert.equal(health.status, 200);
    assert.equal(health.json.ok, true);
    assert.equal(health.json.checks.db, 'ok');
    assert.equal(health.json.checks.storage, 'ok');
    assert.equal(health.json.features.llmConfigured, false);
    assert.equal(JSON.stringify(health.json).includes('test-llm-key-not-real'), false);
    assert.equal(JSON.stringify(health.json).includes('metrics-test-token'), false);

    const unauth = await t.api('/api/metrics');
    assert.equal(unauth.status, 401);
    const badToken = await t.api('/api/metrics', { headers: { authorization: 'Bearer wrong-token' } });
    assert.equal(badToken.status, 401);
    const metrics = await t.api('/api/metrics', { headers: { authorization: 'Bearer metrics-test-token' } });
    assert.equal(metrics.status, 200);
    assert.equal(metrics.json.ok, true);
    assert.equal(metrics.json.service, 'study-agent-cloud');
    assert.ok(metrics.json.counters.http_requests_total);
    assert.ok(metrics.json.db);
    const metricsHeader = await t.api('/api/metrics', { headers: { 'x-metrics-token': 'metrics-test-token' } });
    assert.equal(metricsHeader.status, 200);

    const s1 = await t.getSession();
    assert.equal(s1.status, 200);
    assert.match(s1.cookie, /^sa_anon=[a-f0-9]{32}$/);
    assert.equal(s1.json.anonymous, true);
    assert.equal(s1.json.quota.runs.limit, 20);
    assert.equal(s1.json.quota.runs.remaining, 20);
    assert.equal(s1.json.quota.tokens.limit, 100000);
    assert.equal(s1.json.quota.tokens.remaining, 100000);
    assert.equal(typeof s1.json.quota.tokens.resetAt, 'string');
    assert.equal(s1.json.features.retrievalProviders.length, 3);
    assert.equal(s1.json.limits.modelTokenBudget, 100000);
    const healthLimits = health.json.limits;
    assert.equal(healthLimits.modelTokenBudget, 100000);

    const cross = await t.api('/api/runs', { method: 'POST', cookie: s1.cookie, body: { question: 'q' }, headers: { origin: 'https://evil.example' } });
    assert.equal(cross.status, 403);
    assert.equal(cross.json.error.code, 'CROSS_ORIGIN_FORBIDDEN');

    const wrongType = await t.api('/api/runs', { method: 'POST', cookie: s1.cookie, rawBody: '{"question":"q"}', headers: { 'content-type': 'text/plain' } });
    assert.equal(wrongType.status, 415);
    const badJson = await t.api('/api/runs', { method: 'POST', cookie: s1.cookie, rawBody: '{bad', headers: { 'content-type': 'application/json' } });
    assert.equal(badJson.status, 400);
    assert.equal(badJson.json.error.code, 'INVALID_JSON');
    const missing = await t.api('/api/runs', { method: 'POST', cookie: s1.cookie, body: {} });
    assert.equal(missing.status, 400);
    assert.equal(missing.json.error.code, 'VALIDATION_ERROR');
    const extra = await t.api('/api/runs', { method: 'POST', cookie: s1.cookie, body: { question: 'q', options: {} } });
    assert.equal(extra.status, 400);
    assert.equal(extra.json.error.code, 'VALIDATION_ERROR');
    const tooLong = await t.api('/api/runs', { method: 'POST', cookie: s1.cookie, body: { question: '长'.repeat(1201) } });
    assert.equal(tooLong.status, 400);
    assert.equal(tooLong.json.error.code, 'VALIDATION_ERROR');

    const noOwner = await t.api('/api/runs/run-doesnotexist');
    assert.equal(noOwner.status, 404);
    const unknown = await t.api('/api/nope');
    assert.equal(unknown.status, 404);
    const wrongMethod = await t.api('/api/healthz', { method: 'POST' });
    assert.equal(wrongMethod.status, 405);
    assert.ok(wrongMethod.headers.get('allow').includes('GET'));

    const logsText = t.logs.join('\n');
    assert.equal(logsText.includes('test-llm-key-not-real'), false);
    assert.equal(logsText.includes('metrics-test-token'), false);
    assert.equal(logsText.includes('metrics-test-token'), false);
  } finally {
    await t.close();
  }

  const noMetrics = await startTestApp({ env: { LLM_KEY: '', CLOUD_METRICS_TOKEN: '' } });
  try {
    const r = await noMetrics.api('/api/metrics');
    assert.equal(r.status, 404);
  } finally {
    await noMetrics.close();
  }
});

test('T-29B 服务：检索→模型建议→7 阶段→SSE→人工闸门→导出与反幻觉门控', async () => {
  const id = await validEvidenceId();
  const llmText = JSON.stringify({
    summary: '模型建议摘要（untrusted）',
    suggestedClaims: [
      { text: `基于真实检索记录的草稿建议 [${id}]`, evidenceIds: [id] },
      { text: '编造引用 10.9999/fake.999 的主张', evidenceIds: [id] }
    ],
    reviewNotes: ['建议核对全文与样本局限']
  });
  const calls = [];
  const t = await startTestApp({ fetchImpl: makeFetch({ calls, llmText }) });
  try {
    const s = await t.getSession();
    const created = await t.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '学习时间与数学成绩的观察性关联如何表述？', context: '仅作检索上下文' } });
    assert.equal(created.status, 202);
    assert.equal(created.json.ok, true);
    assert.equal(created.json.status, 'queued');
    assert.match(created.json.runId, /^run-[a-f0-9]{16}$/);
    assert.equal(created.json.eventsUrl, `/api/runs/${created.json.runId}/events`);
    assert.equal(created.json.quota.runs.used, 1);
    const runId = created.json.runId;

    const sse = await openSse(t.base, runId, s.cookie);
    const gotWaiting = await sse.readUntil((frames) => frames.some((f) => (f.event === 'status' && f.data.status === 'waiting_human')
      || (f.event === 'snapshot' && f.data.run && f.data.run.status === 'waiting_human')));
    assert.equal(gotWaiting, true, 'SSE 应收到等待人工状态/snapshot');
    const snap = await waitRun(t.api, runId, s.cookie, ['waiting_human']);
    assert.equal(snap.run.status, 'waiting_human');
    assert.equal(snap.run.degraded, false, `fixture 全成功且模型成功时不应降级：${JSON.stringify(snap.run.degradeReasons)}`);
    assert.deepEqual(snap.run.degradeReasons, []);
    assert.equal(snap.run.mode, 'cloud_retrieval');
    assert.equal(snap.run.evidenceSource, 'cloud_retrieval');
    assert.equal(snap.run.steps.find((x) => x.id === 'review').status, 'done');
    assert.equal(snap.run.steps.find((x) => x.id === 'human_gate').status, 'waiting_human');
    assert.equal(snap.run.steps.find((x) => x.id === 'finalize').status, 'pending');

    // 证据来自真实检索 fixture，不是演示语料
    assert.ok(snap.evidenceCards.length >= 4);
    assert.equal(snap.evidenceCards.every((c) => c.category === 'real_public'), true);
    assert.equal(snap.evidenceCards.some((c) => ['openalex', 'crossref', 'arxiv'].includes(c.provider)), true);
    assert.equal(snap.evidenceCards.every((c) => /^sha256:[0-9a-f]{64}$/.test(c.sourceHash)), true);
    assert.equal(snap.evidenceCards.some((c) => c.doi === '10.1234/cloud.1001' && c.abstract.includes('Longer Crossref abstract')), true, '跨源去重应保留更长摘要');
    assert.equal(snap.evidenceCards.some((c) => c.title.includes('Language agents') && c.abstract.includes('PaperQA2') && c.provider === 'arxiv'), true);
    assert.equal(snap.retrieval.providers.every((p) => p.status === 'ok'), true);
    assert.equal(snap.retrieval.deduped, 1);
    assert.equal(calls.filter((c) => c.host === 'llm.example.test').length, 1, '模型应只调用一次 SSE');
    assert.equal(calls.filter((c) => ['api.openalex.org', 'api.crossref.org', 'export.arxiv.org'].includes(c.host)).length, 3);

    // 模型建议只作 advisory，不进入证据/主张/产物
    assert.equal(snap.llm.status, 'ok');
    assert.equal(snap.llm.advisory.advisoryOnly, true);
    assert.equal(snap.llm.advisory.trust, 'model_output');
    assert.equal(snap.llm.advisory.suggestedClaims.length, 1);
    assert.equal(snap.llm.advisory.rejectedSuggestions.length, 1);
    assert.equal(snap.llm.advisory.citations.unknown.some((x) => x.includes('10.9999/fake.999')), true);
    assert.equal(snap.llmCalls.length, 1);
    assert.equal(snap.llmCalls[0].status, 'ok');
    assert.equal(snap.llmCalls[0].promptTokens, 120);
    const nonAdvisory = JSON.stringify({ evidenceCards: snap.evidenceCards, claims: snap.claims, artifacts: snap.artifacts });
    assert.equal(nonAdvisory.includes('10.9999/fake.999'), false, '模型假引用不得进入证据/主张/产物');
    assert.equal(nonAdvisory.includes('模型建议摘要'), false, '模型摘要不得进入证据/主张/产物');
    const oaClaim = snap.claims.find((c) => c.evidenceIds && c.evidenceIds.includes(id));
    assert.ok(oaClaim, '检索证据应进入主张台账');
    assert.equal(oaClaim.verification, 'supported');

    // 审稿发现 + blocker 未处理不得导出
    const blockers = openBlockersOf(snap);
    assert.ok(blockers.length >= 2, `演示审稿应产生 blockers，实际 ${blockers.length}`);
    assert.ok(blockers.some((f) => f.category === 'overreach'));
    assert.ok(blockers.some((f) => f.category === 'no_evidence'));
    assert.equal(snap.replay, null);
    assert.equal(snap.export, null);
    assert.ok(Array.isArray(snap.unresolvedGaps) && snap.unresolvedGaps.length > 0, '等待人工时应返回未解决缺口');
    assert.ok(snap.unresolvedGaps.some((g) => g.type === '仅模型建议'), '模型建议应计入仅模型建议缺口（不进入证据链）');
    const earlyExport = await t.api(`/api/runs/${runId}/export`, { method: 'POST', cookie: s.cookie, body: {} });
    assert.equal(earlyExport.status, 409);
    assert.equal(earlyExport.json.error.code, 'NOT_DONE');
    const earlyPreview = await t.api(`/api/runs/${runId}/export`, { method: 'POST', cookie: s.cookie, body: { preview: true } });
    assert.equal(earlyPreview.status, 409, '等待人工/open blocker 时 preview 应同导出 409');
    assert.equal(earlyPreview.json.error.code, 'NOT_DONE');
    assert.equal(snap.export, null);

    // override 缺理由 / 非 human 被拒
    const noReason = await t.api(`/api/runs/${runId}/decisions`, { method: 'POST', cookie: s.cookie, body: { decisions: [{ findingId: blockers[0].id, action: 'override', actor: 'human:test', reason: '   ' }] } });
    assert.equal(noReason.status, 400);
    assert.equal(noReason.json.error.code, 'MISSING_REASON');
    const nonHuman = await t.api(`/api/runs/${runId}/decisions`, { method: 'POST', cookie: s.cookie, body: { decisions: [{ findingId: blockers[0].id, action: 'override', actor: 'model:gpt', reason: '想覆盖' }] } });
    assert.equal(nonHuman.status, 400);
    assert.equal(nonHuman.json.error.code, 'NON_HUMAN_OVERRIDE');

    // request_more 保持等待、不改变状态
    const more = await t.api(`/api/runs/${runId}/decisions`, { method: 'POST', cookie: s.cookie, body: { decisions: [{ findingId: blockers[0].id, action: 'request_more', actor: 'human:test', reason: '请补充核对' }] } });
    assert.equal(more.status, 200);
    assert.equal(more.json.status, 'waiting_human');
    assert.equal(more.json.gate.openBlockers, blockers.length);
    assert.equal(more.json.decisions.length, 1);

    // override 第一条 + accept_fix 其余 → 进入 FINALIZE/done
    const batch = [blockers[0], ...blockers.slice(1)].map((f, idx) => idx === 0
      ? { findingId: f.id, action: 'override', actor: 'human:test', reason: '人工确认保留并披露局限' }
      : { findingId: f.id, action: 'accept_fix', actor: 'human:test', reason: '采纳审稿修改建议' });
    const decided = await t.api(`/api/runs/${runId}/decisions`, { method: 'POST', cookie: s.cookie, body: { decisions: batch } });
    assert.equal(decided.status, 200);
    assert.equal(decided.json.status, 'done');
    assert.equal(decided.json.gate.openBlockers, 0);
    assert.equal(decided.json.gate.canFinalize, true);
    assert.equal(decided.json.replay.status, 'consistent', JSON.stringify(decided.json.replay));
    const overrideRec = decided.json.decisions.find((d) => d.action === 'override');
    assert.ok(overrideRec);
    assert.equal(overrideRec.actor, 'human:test');
    assert.equal(overrideRec.reason, '人工确认保留并披露局限');
    const overrideFinding = decided.json.findings.find((f) => f.id === blockers[0].id);
    assert.equal(overrideFinding.status, 'overridden', 'override 必须记 overridden，不得记 resolved');

    // SSE 收到终态 done；事件流包含 session 事件
    const gotDone = await sse.readUntil((frames) => frames.some((f) => f.event === 'done'));
    assert.equal(gotDone, true, 'SSE 应收到 done');
    assert.ok(sse.frames.some((f) => f.event === 'session' && f.data.type === 'gate_decided'));
    assert.ok(sse.frames.some((f) => f.event === 'session' && f.data.type === 'run_finished'));
    sse.close();

    const doneSnap = await waitRun(t.api, runId, s.cookie, ['done']);
    assert.equal(doneSnap.run.status, 'done');
    assert.equal(doneSnap.run.mission.status, 'done');
    assert.equal(doneSnap.replay.status, 'consistent');
    assert.ok(doneSnap.artifacts.some((a) => a.type === 'dossier'));
    assert.ok(doneSnap.session.some((e) => e.type === 'gate_decided' && e.payload.action === 'override' && e.payload.reason === '人工确认保留并披露局限'));
    const seqs = doneSnap.session.map((e) => e.seq);
    for (let i = 0; i < seqs.length; i += 1) assert.equal(seqs[i], i + 1, 'SessionLog seq 必须连续递增');
    assert.equal(doneSnap.run.steps.find((s) => s.id === 'finalize').status, 'done');

    // W2-02 预览 dry-run：不落盘/不改 run.export/不追加事件；哈希与随后真实导出一致
    const listFilesRec = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).map(String).sort() : []);
    const filesRoot = path.join(t.tmp, 'files');
    const beforePreviewFiles = listFilesRec(filesRoot);
    const beforePreviewSnap = await waitRun(t.api, runId, s.cookie, ['done']);
    assert.equal(beforePreviewSnap.export, null);
    const beforePreviewEventCount = beforePreviewSnap.session.length;
    const badPreviewFalse = await t.api(`/api/runs/${runId}/export`, { method: 'POST', cookie: s.cookie, body: { preview: false } });
    assert.equal(badPreviewFalse.status, 400);
    assert.equal(badPreviewFalse.json.error.code, 'VALIDATION_ERROR');
    const badPreviewExtra = await t.api(`/api/runs/${runId}/export`, { method: 'POST', cookie: s.cookie, body: { preview: true, force: true } });
    assert.equal(badPreviewExtra.status, 400);
    assert.equal(badPreviewExtra.json.error.code, 'VALIDATION_ERROR');
    const preview = await t.api(`/api/runs/${runId}/export`, { method: 'POST', cookie: s.cookie, body: { preview: true } });
    assert.equal(preview.status, 200, JSON.stringify(preview.json));
    assert.equal(preview.json.ok, true);
    assert.equal(preview.json.preview, true);
    assert.equal(typeof preview.json.exportedAt, 'string');
    assert.ok(preview.json.hashes['research-dossier.md'] && preview.json.hashes['run-bundle.json'] && preview.json.hashes['cloud-supplement.json']);
    for (const name of ['research-dossier.md', 'run-bundle.json', 'cloud-supplement.json']) {
      assert.equal(preview.json.hashes[name].sha256.length, 64);
      assert.equal(typeof preview.json.files[name].bytes, 'number');
      assert.equal(preview.json.files[name].sha256, preview.json.hashes[name].sha256);
    }
    assert.equal(typeof preview.json.markdown['research-dossier.md'], 'string');
    assert.equal(preview.json.markdown['research-dossier.md'].includes('## 13. 云端增强、来源、缺口与降级'), true);
    assert.equal(Buffer.byteLength(preview.json.markdown['research-dossier.md'], 'utf8'), preview.json.hashes['research-dossier.md'].bytes);
    const afterPreviewFiles = listFilesRec(filesRoot);
    assert.deepEqual(afterPreviewFiles, beforePreviewFiles, 'preview 不得落盘/新增文件');
    const afterPreviewSnap = await waitRun(t.api, runId, s.cookie, ['done']);
    assert.equal(afterPreviewSnap.export, null, 'preview 不得更新 run.export');
    assert.equal(afterPreviewSnap.session.length, beforePreviewEventCount, 'preview 不得追加 export 事件');

    // 导出三文件 + 真实来源/缺口/降级/模型声明 + 幂等
    const exported = await t.api(`/api/runs/${runId}/export`, { method: 'POST', cookie: s.cookie, body: {} });
    assert.equal(exported.status, 200);
    assert.ok(exported.json.files['research-dossier.md']);
    assert.ok(exported.json.files['run-bundle.json']);
    assert.ok(exported.json.files['cloud-supplement.json']);
    assert.equal(exported.json.hashes['research-dossier.md'].sha256.length, 64);
    assert.equal(exported.json.files['research-dossier.md'].includes('## 13. 云端增强、来源、缺口与降级'), true);
    assert.equal(exported.json.files['research-dossier.md'].includes('### 未解决缺口'), true);
    assert.equal(exported.json.files['research-dossier.md'].includes('[模型建议，非证据]'), true);
    assert.equal(exported.json.files['research-dossier.md'].includes('10.1234/cloud.1001'), true);
    assert.equal(exported.json.files['research-dossier.md'].includes('untrusted'), true);
    // 回归：dossier 云端章节不得展示模型建议正文或看似引用的未命中假引用
    assert.equal(exported.json.files['research-dossier.md'].includes('10.9999/fake.999'), false, 'dossier 不得出现模型假引用');
    assert.equal(exported.json.files['research-dossier.md'].includes('模型建议摘要（untrusted）'), false, 'dossier 不得复述模型摘要');
    assert.equal(exported.json.files['research-dossier.md'].includes('草稿建议'), false, 'dossier 不得出现看似引用的草稿建议');
    assert.equal(exported.json.files['research-dossier.md'].includes('建议核对全文与样本局限'), false, 'dossier 不得直接展示模型审稿正文');
    assert.equal(exported.json.files['research-dossier.md'].includes('模型建议（非证据）'), true, 'dossier 需明确限定模型建议非证据');
    const bundle = JSON.parse(exported.json.files['run-bundle.json']);
    assert.equal(bundle.mission.status, 'done');
    assert.ok(bundle.evidence.some((c) => c.doi === '10.1234/cloud.1001'));
    assert.ok(bundle.evidenceSources.some((s) => s.sourceHash && s.sourceHash.startsWith('sha256:')));
    assert.equal(bundle.artifacts.every((a) => typeof a.hash === 'string'), true);
    assert.equal(JSON.stringify(bundle).includes('10.9999/fake.999'), false);
    const supplement = JSON.parse(exported.json.files['cloud-supplement.json']);
    assert.equal(supplement.degraded, false);
    assert.equal(supplement.evidenceSource, 'cloud_retrieval');
    assert.equal(supplement.llm.advisory.advisoryOnly, true);
    assert.equal(supplement.llm.advisory.trust, 'model_output');
    assert.ok(supplement.sources.some((s) => s.doi === '10.1234/cloud.1001' && s.title.includes('Study time')));
    assert.equal(supplement.sources.every((s) => /^sha256:[0-9a-f]{64}$/.test(s.sourceHash)), true);
    assert.equal(supplement.replay.status, 'consistent');
    assert.equal(supplement.modelNotice, '模型建议，非证据');
    assert.ok(Array.isArray(supplement.unresolvedGaps) && supplement.unresolvedGaps.length === doneSnap.unresolvedGaps.length, '导出未解决缺口应与快照同源');
    assert.deepEqual(preview.json.hashes, exported.json.hashes, 'preview 哈希/字节应与真实导出一致');
    assert.equal(preview.json.markdown['research-dossier.md'], exported.json.files['research-dossier.md'], 'preview Markdown 文本应与真实导出一致');
    assert.equal(exported.json.meta.files.length, 3);
    for (const metaFile of exported.json.meta.files) {
      const abs = path.join(t.tmp, 'files', metaFile.relPath);
      assert.ok(fs.existsSync(abs), `导出文件应落盘：${abs}`);
      assert.equal(fs.statSync(abs).size, metaFile.bytes);
    }
    assert.equal(exported.json.files['research-dossier.md'].includes('test-llm-key-not-real'), false);
    assert.equal(exported.json.files['run-bundle.json'].includes('test-llm-key-not-real'), false);

    const exportedAgain = await t.api(`/api/runs/${runId}/export`, { method: 'POST', cookie: s.cookie, body: {} });
    assert.equal(exportedAgain.status, 200);
    assert.deepEqual(exportedAgain.json.hashes, exported.json.hashes, '相同持久化状态重复导出哈希应一致');
    assert.equal(exportedAgain.json.files['cloud-supplement.json'], exported.json.files['cloud-supplement.json']);

    // 完成后重复决定拒绝
    const afterDone = await t.api(`/api/runs/${runId}/decisions`, { method: 'POST', cookie: s.cookie, body: { decisions: [{ findingId: blockers[0].id, action: 'request_more', actor: 'human:test', reason: 'x' }] } });
    assert.equal(afterDone.status, 409);
    assert.equal(afterDone.json.error.code, 'INVALID_STATE');

    // 日志不含密钥与令牌
    const logs = t.logs.join('\n');
    assert.equal(logs.includes('test-llm-key-not-real'), false);
    assert.equal(logs.includes('metrics-test-token'), false);
    assert.equal(logs.includes('Bearer '), false);

    // 指标内部鉴权可读
    const metrics = await t.api('/api/metrics', { headers: { authorization: 'Bearer metrics-test-token' } });
    assert.equal(metrics.status, 200);
    assert.equal(metrics.json.db.runsByStatus.done, 1);
    assert.ok(metrics.json.counters.llm_calls_total >= 1);
    assert.ok(metrics.json.counters.retrieval_calls_total >= 3);
  } finally {
    await t.close();
  }
});

test('T-29B 服务：降级路径（无 Key / 检索失败→离线演示 / 禁用降级→证据不足 / 预算熔断）', async () => {
  // 1) 无 Key：检索仍为真实来源，模型明确降级，不伪装成功
  const noKey = await startTestApp({
    env: { LLM_KEY: '' },
    fetchImpl: makeFetch({})
  });
  try {
    const s = await noKey.getSession();
    const c = await noKey.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '学习时间与数学成绩的关联' } });
    assert.equal(c.status, 202);
    const snap = await waitRun(noKey.api, c.json.runId, s.cookie, ['waiting_human']);
    assert.equal(snap.run.degraded, true);
    assert.ok(snap.run.degradeReasons.includes('NO_LLM_KEY'));
    assert.equal(snap.llm.status, 'degraded');
    assert.equal(snap.llm.reason, 'NO_LLM_KEY');
    assert.equal(snap.llm.advisory, null);
    assert.equal(snap.llmCalls[0].errorCode, 'NO_LLM_KEY');
    assert.equal(snap.run.evidenceSource, 'cloud_retrieval');
    assert.equal(snap.evidenceCards.every((x) => x.category === 'real_public'), true);
    assert.equal(snap.run.mode, 'cloud_retrieval');
  } finally {
    await noKey.close();
  }

  // 2) 检索全部失败 → 离线内置演示降级（明确标注 demo_corpus/fallback）
  const failCalls = [];
  const fallback = await startTestApp({
    env: { LLM_KEY: '' },
    fetchImpl: makeFetch({ retrievalMode: 'fail', calls: failCalls })
  });
  try {
    const s = await fallback.getSession();
    const c = await fallback.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '一个无法检索的问题' } });
    assert.equal(c.status, 202);
    const snap = await waitRun(fallback.api, c.json.runId, s.cookie, ['waiting_human']);
    assert.equal(snap.run.degraded, true);
    assert.equal(snap.run.evidenceSource, 'offline_demo_fallback');
    assert.equal(snap.run.mode, 'offline_demo');
    assert.ok(snap.run.degradeReasons.includes('OFFLINE_DEMO_FALLBACK'));
    assert.ok(snap.run.degradeReasons.includes('RETRIEVAL_FAILED'));
    assert.equal(snap.run.gaps.some((g) => g.code === 'OFFLINE_DEMO_FALLBACK'), true);
    assert.equal(snap.evidenceCards.some((x) => x.category === 'demo_corpus'), true);
    assert.equal(snap.evidenceCards.some((x) => x.id === 'ev-001'), true);
    // 红线回归：离线降级复用内置演示卡时，ev-001/002/003 也必须全部重标 demo_corpus
    assert.equal(snap.evidenceCards.every((x) => x.category === 'demo_corpus'), true, JSON.stringify(snap.evidenceCards.map((x) => [x.id, x.category])));
    for (const id of ['ev-001', 'ev-002', 'ev-003']) {
      const card = snap.evidenceCards.find((x) => x.id === id);
      assert.ok(card, `应保留演示卡 ${id}`);
      assert.equal(card.category, 'demo_corpus', `${id} 不得再标 real_public`);
    }
    const demoReferenceClaims = snap.claims.filter((c) => (c.evidenceIds ?? []).some((id) => ['ev-001', 'ev-002', 'ev-003'].includes(id)));
    assert.equal(demoReferenceClaims.some((c) => c.verification === 'supported'), false, '演示语料不得支撑 supported 主张');
    const demoEvidenceClaims = demoReferenceClaims.filter((c) => c.section === 'evidence');
    assert.ok(demoEvidenceClaims.length >= 3);
    for (const claim of demoEvidenceClaims) {
      assert.equal(['weak', 'needs_evidence'].includes(claim.verification), true, `${claim.id} 应为 weak/needs_evidence，实际 ${claim.verification}`);
      assert.equal(claim.text.includes('非真实公开语料'), true, `${claim.id} 措辞不得再称真实公开证据`);
    }
    assert.equal(snap.run.gaps.find((g) => g.code === 'OFFLINE_DEMO_FALLBACK').message.includes('demo_corpus'), true, '降级缺口需说明卡片重标 demo_corpus');
    assert.equal(snap.unresolvedGaps.some((g) => g.type === '证据较弱' || g.type === '缺证据'), true, '演示语料主张应进入未解决缺口');
    assert.equal(snap.llm.status, 'not_run');
    assert.equal(snap.llm.reason, 'OFFLINE_DEMO_FALLBACK');
    assert.equal(failCalls.filter((x) => x.host === 'llm.example.test').length, 0, '离线降级不应调用模型');

    // 导出同步：补充文件/档案中来源均为 demo_corpus，主张台账不含 supported 的演示证据主张
    const blockers = openBlockersOf(snap);
    if (blockers.length > 0) {
      const resolved = await fallback.api(`/api/runs/${c.json.runId}/decisions`, {
        method: 'POST',
        cookie: s.cookie,
        body: { decisions: blockers.map((f) => ({ findingId: f.id, action: 'override', actor: 'human:test', reason: '演示降级路径人工确认并披露局限' })) }
      });
      assert.equal(resolved.status, 200, JSON.stringify(resolved.json));
    }
    const doneSnap = await waitRun(fallback.api, c.json.runId, s.cookie, ['done']);
    assert.equal(doneSnap.evidenceCards.every((x) => x.category === 'demo_corpus'), true);
    const exp = await fallback.api(`/api/runs/${c.json.runId}/export`, { method: 'POST', cookie: s.cookie, body: {} });
    assert.equal(exp.status, 200, JSON.stringify(exp.json));
    const supplement = JSON.parse(exp.json.files['cloud-supplement.json']);
    assert.equal(supplement.evidenceSource, 'offline_demo_fallback');
    assert.equal(supplement.sources.every((src) => src.category === 'demo_corpus'), true);
    assert.deepEqual(supplement.sources.filter((src) => ['ev-001', 'ev-002', 'ev-003'].includes(src.id)).map((src) => src.category), ['demo_corpus', 'demo_corpus', 'demo_corpus']);
    const bundle = JSON.parse(exp.json.files['run-bundle.json']);
    assert.equal(bundle.evidence.every((card) => card.category === 'demo_corpus'), true);
    assert.equal(bundle.claims.some((claim) => claim.verification === 'supported' && (claim.evidenceIds ?? []).some((id) => id.startsWith('ev-'))), false);
    assert.equal(exp.json.files['research-dossier.md'].includes('demo_corpus 5'), true, '档案统计应显示 demo_corpus 5');
    assert.equal(/真实公开数据\/文献（real_public）[^\n]*real_public 0/.test(exp.json.files['research-dossier.md']) || exp.json.files['research-dossier.md'].includes('real_public 0'), true, '档案统计 real_public 应为 0');
  } finally {
    await fallback.close();
  }

  // 3) 禁用离线降级 + 空结果 → run failed INSUFFICIENT_EVIDENCE，不生成假证据/假档案
  const insufficient = await startTestApp({
    env: { LLM_KEY: '', CLOUD_DEGRADE_TO_DEMO: '0' },
    fetchImpl: makeFetch({ retrievalMode: 'empty' })
  });
  try {
    const s = await insufficient.getSession();
    const c = await insufficient.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '空结果且禁用降级' } });
    assert.equal(c.status, 202);
    const snap = await waitRun(insufficient.api, c.json.runId, s.cookie, ['failed']);
    assert.equal(snap.run.status, 'failed');
    assert.equal(snap.run.error.code, 'INSUFFICIENT_EVIDENCE');
    assert.equal(snap.run.mode, 'insufficient_evidence');
    assert.equal(snap.run.degraded, true);
    assert.equal(snap.evidenceCards.length, 0);
    assert.equal(snap.artifacts.length, 0);
    assert.equal(snap.run.gaps.some((g) => g.code === 'RETRIEVAL_EMPTY'), true);
    const exp = await insufficient.api(`/api/runs/${c.json.runId}/export`, { method: 'POST', cookie: s.cookie, body: {} });
    assert.equal(exp.status, 409);
    assert.equal(exp.json.error.code, 'NOT_DONE');
  } finally {
    await insufficient.close();
  }

  // 4) 检索日预算耗尽 → 不请求上游，降级离线演示
  const budgetCalls = [];
  const budgetApp = await startTestApp({
    env: { LLM_KEY: '', CLOUD_DAILY_RETRIEVAL_BUDGET: '0' },
    fetchImpl: makeFetch({ calls: budgetCalls })
  });
  try {
    const s = await budgetApp.getSession();
    const c = await budgetApp.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '预算熔断测试' } });
    assert.equal(c.status, 202);
    const snap = await waitRun(budgetApp.api, c.json.runId, s.cookie, ['waiting_human']);
    assert.ok(snap.run.degradeReasons.includes('RETRIEVAL_BUDGET_EXCEEDED'));
    assert.ok(snap.run.degradeReasons.includes('OFFLINE_DEMO_FALLBACK'));
    assert.equal(snap.run.evidenceSource, 'offline_demo_fallback');
    assert.equal(budgetCalls.filter((x) => ['api.openalex.org', 'api.crossref.org', 'export.arxiv.org'].includes(x.host)).length, 0, '预算耗尽不应请求上游检索');
  } finally {
    await budgetApp.close();
  }

  // 5) LLM 日预算为 0 → 熔断不请求模型，但检索继续
  const llmBudgetCalls = [];
  const llmBudget = await startTestApp({
    env: { CLOUD_DAILY_LLM_BUDGET_USD: '0' },
    fetchImpl: makeFetch({ calls: llmBudgetCalls })
  });
  try {
    const s = await llmBudget.getSession();
    const c = await llmBudget.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '模型预算熔断测试' } });
    assert.equal(c.status, 202);
    const snap = await waitRun(llmBudget.api, c.json.runId, s.cookie, ['waiting_human']);
    assert.ok(snap.run.degradeReasons.includes('LLM_BUDGET_EXCEEDED'));
    assert.equal(snap.llm.status, 'degraded');
    assert.equal(snap.llm.reason, 'LLM_BUDGET_EXCEEDED');
    assert.equal(snap.llmCalls[0].errorCode, 'LLM_BUDGET_EXCEEDED');
    assert.equal(llmBudgetCalls.filter((x) => x.host === 'llm.example.test').length, 0, 'LLM 预算熔断不应调用模型');
    assert.equal(snap.run.evidenceSource, 'cloud_retrieval');
  } finally {
    await llmBudget.close();
  }
});

test('T-29B 服务：匿名限流/全局日预算/请求大小/归属隔离', async () => {
  const app1 = await startTestApp({
    env: {
      LLM_KEY: '',
      CLOUD_ANON_RUNS_PER_WINDOW: '2',
      CLOUD_IP_RUNS_PER_WINDOW: '100',
      CLOUD_DAILY_RUN_BUDGET: '100',
      CLOUD_RATE_WINDOW_SECONDS: '86400',
      CLOUD_MAX_BODY_BYTES: '400',
      CLOUD_MAX_QUESTION_CHARS: '80'
    },
    fetchImpl: makeFetch({})
  });
  try {
    const s1 = await app1.getSession();
    const r1 = await app1.api('/api/runs', { method: 'POST', cookie: s1.cookie, body: { question: '第一个问题' } });
    const r2 = await app1.api('/api/runs', { method: 'POST', cookie: s1.cookie, body: { question: '第二个问题' } });
    assert.equal(r1.status, 202);
    assert.equal(r2.status, 202);
    const r3 = await app1.api('/api/runs', { method: 'POST', cookie: s1.cookie, body: { question: '第三个问题' } });
    assert.equal(r3.status, 429);
    assert.equal(r3.json.error.code, 'RATE_LIMITED');
    assert.ok(Number(r3.headers.get('retry-after')) >= 1);
    assert.equal(r3.json.error.details.remaining, 0);
    assert.equal(r3.json.error.details.limit, 2);
    // 不同匿名会话独立
    const s2 = await app1.getSession();
    const other = await app1.api('/api/runs', { method: 'POST', cookie: s2.cookie, body: { question: '另一个匿名会话' } });
    assert.equal(other.status, 202);

    // 归属隔离：另一个匿名会话不能读取/决定/导出/SSE
    const peek = await app1.api(`/api/runs/${r1.json.runId}`, { cookie: s2.cookie });
    assert.equal(peek.status, 404);
    const sseOther = await fetch(`${app1.base}/api/runs/${r1.json.runId}/events`, { headers: { cookie: s2.cookie } });
    assert.equal(sseOther.status, 404);
    await sseOther.text();
    const decOther = await app1.api(`/api/runs/${r1.json.runId}/decisions`, { method: 'POST', cookie: s2.cookie, body: { decisions: [{ action: 'request_more', actor: 'human:x', reason: 'x' }] } });
    assert.equal(decOther.status, 404);

    // 输入限制
    const tooLong = await app1.api('/api/runs', { method: 'POST', cookie: s2.cookie, body: { question: '问'.repeat(81) } });
    assert.equal(tooLong.status, 400);
    assert.equal(tooLong.json.error.code, 'VALIDATION_ERROR');
    const tooLarge = await app1.api('/api/runs', { method: 'POST', cookie: s2.cookie, rawBody: JSON.stringify({ question: 'x', context: 'y'.repeat(500) }), headers: { 'content-type': 'application/json' } });
    assert.equal(tooLarge.status, 413);
    assert.equal(tooLarge.json.error.code, 'BODY_TOO_LARGE');
  } finally {
    await app1.close();
  }

  const app2 = await startTestApp({
    env: { LLM_KEY: '', CLOUD_ANON_RUNS_PER_WINDOW: '10', CLOUD_IP_RUNS_PER_WINDOW: '100', CLOUD_DAILY_RUN_BUDGET: '1' },
    fetchImpl: makeFetch({})
  });
  try {
    const s = await app2.getSession();
    const a = await app2.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '日预算一' } });
    assert.equal(a.status, 202);
    const b = await app2.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '日预算二' } });
    assert.equal(b.status, 429);
    assert.equal(b.json.error.code, 'BUDGET_EXCEEDED');
    assert.ok(Number(b.headers.get('retry-after')) >= 1);
  } finally {
    await app2.close();
  }
});

test('T-29B 回归：窗口限流/预算计数按窗口递增（匿名 3 / IP 3 / 日预算 3 第 4 次均 429）', async () => {
  // 1) 匿名会话 3 次：202,202,202,429；used 递增 1,2,3
  const anon = await startTestApp({
    env: { LLM_KEY: '', CLOUD_ANON_RUNS_PER_WINDOW: '3', CLOUD_IP_RUNS_PER_WINDOW: '100', CLOUD_DAILY_RUN_BUDGET: '100' },
    fetchImpl: makeFetch({})
  });
  try {
    const s = await anon.getSession();
    const statuses = [];
    const used = [];
    for (let i = 0; i < 4; i += 1) {
      const r = await anon.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: `匿名限额问题 ${i + 1}` } });
      statuses.push(r.status);
      if (r.status === 202) used.push(r.json.quota.runs.used);
      else assert.equal(r.json.error.code, 'RATE_LIMITED');
    }
    assert.deepEqual(statuses, [202, 202, 202, 429]);
    assert.deepEqual(used, [1, 2, 3]);
    const after = await anon.api('/api/session', { cookie: s.cookie });
    assert.equal(after.status, 200);
    assert.equal(after.json.quota.runs.used, 3);
    assert.equal(after.json.quota.runs.remaining, 0);
    const metrics = await anon.api('/api/metrics', { headers: { authorization: 'Bearer metrics-test-token' } });
    assert.equal(metrics.status, 200);
    assert.equal(metrics.json.counters.rate_limited_total, 1);
    assert.equal(metrics.json.counters.budget_exceeded_total, 0);
  } finally {
    await anon.close();
  }

  // 2) IP 哈希 3 次：不同匿名会话共享 IP 额度，第 4 次 429
  const ipApp = await startTestApp({
    env: { LLM_KEY: '', CLOUD_ANON_RUNS_PER_WINDOW: '100', CLOUD_IP_RUNS_PER_WINDOW: '3', CLOUD_DAILY_RUN_BUDGET: '100' },
    fetchImpl: makeFetch({})
  });
  try {
    const statuses = [];
    for (let i = 0; i < 4; i += 1) {
      const s = await ipApp.getSession();
      const r = await ipApp.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: `IP 限额问题 ${i + 1}` } });
      statuses.push(r.status);
      if (r.status === 429) assert.equal(r.json.error.code, 'RATE_LIMITED');
    }
    assert.deepEqual(statuses, [202, 202, 202, 429]);
    const metrics = await ipApp.api('/api/metrics', { headers: { authorization: 'Bearer metrics-test-token' } });
    assert.equal(metrics.json.counters.rate_limited_total, 1);
    assert.equal(metrics.json.counters.runs_created_total, 3);
  } finally {
    await ipApp.close();
  }

  // 3) 全局日预算 3 次：第 4 次 429 BUDGET_EXCEEDED 且 budget_exceeded_total 递增
  const dailyApp = await startTestApp({
    env: { LLM_KEY: '', CLOUD_ANON_RUNS_PER_WINDOW: '100', CLOUD_IP_RUNS_PER_WINDOW: '100', CLOUD_DAILY_RUN_BUDGET: '3' },
    fetchImpl: makeFetch({})
  });
  try {
    const statuses = [];
    const used = [];
    for (let i = 0; i < 4; i += 1) {
      const s = await dailyApp.getSession();
      const r = await dailyApp.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: `日预算问题 ${i + 1}` } });
      statuses.push(r.status);
      if (r.status === 202) used.push(r.json.quota.daily.used);
      else assert.equal(r.json.error.code, 'BUDGET_EXCEEDED');
    }
    assert.deepEqual(statuses, [202, 202, 202, 429]);
    assert.deepEqual(used, [1, 2, 3]);
    const metrics = await dailyApp.api('/api/metrics', { headers: { authorization: 'Bearer metrics-test-token' } });
    assert.equal(metrics.json.counters.budget_exceeded_total, 1);
    assert.equal(metrics.json.counters.rate_limited_total, 0);
    assert.equal(metrics.json.counters.runs_created_total, 3);
  } finally {
    await dailyApp.close();
  }
});

test('T-29B 回归：\\u0000 按契约去除（不是替换为空格）', async () => {
  const app = await startTestApp({ env: { LLM_KEY: '' }, fetchImpl: makeFetch({}) });
  try {
    const s = await app.getSession();
    const c = await app.api('/api/runs', {
      method: 'POST',
      cookie: s.cookie,
      rawBody: JSON.stringify({ question: 'abc\u0000def', context: 'x\u0000y   z' }),
      headers: { 'content-type': 'application/json' }
    });
    assert.equal(c.status, 202, JSON.stringify(c.json));
    const snap = await waitRun(app.api, c.json.runId, s.cookie, ['waiting_human']);
    assert.equal(snap.run.question, 'abcdef');
    assert.equal(snap.run.context, 'xy z');
  } finally {
    await app.close();
  }
});

test('T-29B 服务：重启恢复（重建 Runtime 继续人工决定/导出）、SessionLog 只追加与产物不可变触发器', async () => {
  const calls = [];
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t29-restart-'));
  const logs = [];
  let first;
  let second;
  try {
    first = await startTestApp({ dataDir, logs, fetchImpl: makeFetch({ calls }) });
    const s = await first.getSession();
    const c = await first.api('/api/runs', { method: 'POST', cookie: s.cookie, body: { question: '重启后继续完成人工闸门' } });
    assert.equal(c.status, 202);
    const runId = c.json.runId;
    const before = await waitRun(first.api, runId, s.cookie, ['waiting_human']);
    const blockers = openBlockersOf(before);
    assert.ok(blockers.length >= 2);
    const firstEvent = before.session[0];
    const artifactIdsBefore = before.artifacts.map((a) => a.id);
    const eventCountBefore = before.session.length;
    const checkpointCountBefore = before.checkpoints.length;
    await first.close({ keepData: true });
    first = null;

    // 新进程（空内存 registry）读取同一 DATA_DIR
    second = await startTestApp({ dataDir, logs, fetchImpl: makeFetch({ calls }) });
    const got = await second.api(`/api/runs/${runId}`, { cookie: s.cookie });
    assert.equal(got.status, 200);
    assert.equal(got.json.run.status, 'waiting_human');
    assert.equal(second.app.runtimeRegistry.size, 0, '重启后内存中无 Runtime');
    const replayBefore = second.app.store.getRunRow(runId).replay;
    assert.equal(replayBefore, null);

    // 重启后提交人工决定：应通过持久化输入+已有人工决定确定性重建 Runtime
    const batch = blockers.map((f, idx) => idx === 0
      ? { findingId: f.id, action: 'override', actor: 'human:test', reason: '重启后 override 理由' }
      : { findingId: f.id, action: 'accept_fix', actor: 'human:test', reason: '重启后采纳修改' });
    const decided = await second.api(`/api/runs/${runId}/decisions`, { method: 'POST', cookie: s.cookie, body: { decisions: batch } });
    assert.equal(decided.status, 200, JSON.stringify(decided.json));
    assert.equal(decided.json.status, 'done');
    assert.equal(decided.json.replay.status, 'consistent', JSON.stringify(decided.json.replay));

    const after = await waitRun(second.api, runId, s.cookie, ['done']);
    assert.equal(after.run.status, 'done');
    assert.equal(after.session.length > eventCountBefore, true);
    assert.deepEqual(after.session[0], firstEvent, '旧事件不得被重写');
    assert.ok(after.checkpoints.length >= checkpointCountBefore);
    const afterIds = new Set(after.artifacts.map((a) => a.id));
    for (const id of artifactIdsBefore) assert.equal(afterIds.has(id), true, `旧产物 ${id} 必须保留`);
    for (let i = 0; i < after.session.length; i += 1) assert.equal(after.session[i].seq, i + 1, '重启后事件 seq 仍连续');
    assert.equal(after.artifacts.every((a) => /^fnv1a64:[0-9a-f]{16}$/.test(a.hash)), true);

    const exported = await second.api(`/api/runs/${runId}/export`, { method: 'POST', cookie: s.cookie, body: {} });
    assert.equal(exported.status, 200);
    assert.equal(exported.json.files['run-bundle.json'].includes('重启后 override 理由'), true);
    assert.equal(JSON.parse(exported.json.files['run-bundle.json']).session.length, after.session.length);
    await second.close({ keepData: true });
    second = null;

    // 直接用 SQLite 连接验证触发器：events/artifacts/decisions/evidence 不可 UPDATE/DELETE
    const db = new DatabaseSync(path.join(dataDir, 'cloud.sqlite'));
    try {
      assert.throws(() => db.exec("UPDATE events SET type = 'hacked' WHERE run_id = '" + runId + "' AND seq = 1"), /append_only_events/);
      assert.throws(() => db.exec("DELETE FROM events WHERE run_id = '" + runId + "' AND seq = 1"), /append_only_events/);
      assert.throws(() => db.exec("UPDATE artifacts SET hash = 'hacked' WHERE run_id = '" + runId + "'"), /immutable_artifacts/);
      assert.throws(() => db.exec("DELETE FROM artifacts WHERE run_id = '" + runId + "'"), /immutable_artifacts/);
      assert.throws(() => db.exec("UPDATE decisions SET reason = 'hacked' WHERE run_id = '" + runId + "'"), /append_only_decisions/);
      assert.throws(() => db.exec("DELETE FROM decisions WHERE run_id = '" + runId + "'"), /append_only_decisions/);
      assert.throws(() => db.exec("UPDATE evidence_cards SET title = 'hacked' WHERE run_id = '" + runId + "'"), /immutable_evidence_cards/);
      const count = db.prepare('SELECT COUNT(*) AS c FROM events WHERE run_id = ?').get(runId);
      assert.equal(Number(count.c), after.session.length);
    } finally {
      db.close();
    }
  } finally {
    if (first) await first.close({ keepData: true });
    if (second) await second.close({ keepData: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
