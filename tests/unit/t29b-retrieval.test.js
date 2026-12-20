'use strict';
// T-29B 检索适配器契约测试：三源规范化/去重/缓存/部分失败/空结果/SSRF/超时/重试/限速。
// 全部使用注入 fetch 与本地 fixture，不访问真实外网。
const { test } = require('node:test');
const assert = require('node:assert/strict');

const importServer = (rel) => import(`../../server/${rel}`);

const OPENALEX_FIXTURE = {
  results: [
    {
      id: 'https://openalex.org/W1001',
      doi: 'https://doi.org/10.1234/DEMO.1001',
      display_name: 'Study time and mathematics achievement: an observational analysis',
      publication_year: 2024,
      authorships: [
        { author: { display_name: 'Ada Lovelace' } },
        { author: { display_name: 'Alan Turing' } }
      ],
      primary_location: {
        source: { display_name: 'Journal of Learning Analytics' },
        landing_page_url: 'https://example.org/openalex/1001'
      },
      abstract_inverted_index: {
        'This': [0], 'study': [1, 3], 'examines': [2], 'time': [4], 'and': [5],
        'mathematics': [6], 'achievement': [7], 'in': [8], 'observational': [9], 'data.': [10]
      }
    },
    {
      id: 'https://openalex.org/W1002',
      doi: null,
      display_name: 'Title only record without abstract',
      publication_year: 2022,
      authorships: [{ author: { display_name: 'Grace Hopper' } }],
      primary_location: { source: { display_name: 'OpenAlex Preprint' }, landing_page_url: 'https://example.org/openalex/1002' }
    }
  ]
};

const CROSSREF_FIXTURE = {
  message: {
    items: [
      {
        DOI: '10.1234/demo.1001',
        title: ['Study time and mathematics achievement: an observational analysis'],
        author: [{ given: 'Ada', family: 'Lovelace' }, { given: 'Alan', family: 'Turing' }],
        issued: { 'date-parts': [[2024, 5, 1]] },
        'container-title': ['Journal of Learning Analytics'],
        URL: 'https://example.org/crossref/1001',
        abstract: '<jats:p>This study examines study time and mathematics achievement in observational data. Longer abstract from Crossref to test dedupe preference.</jats:p>'
      },
      {
        DOI: '10.1234/demo.2002',
        title: ['A second Crossref-only record'],
        author: [{ given: 'Marie', family: 'Curie' }],
        issued: { 'date-parts': [[2021]] },
        'container-title': ['Research Methods Quarterly'],
        URL: 'https://example.org/crossref/2002',
        abstract: '<jats:p>Second record with a distinct DOI.</jats:p>'
      }
    ]
  }
};

const ARXIV_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">
  <entry>
    <id>http://arxiv.org/abs/2409.13740v1</id>
    <published>2024-09-17T00:00:00Z</published>
    <title>Language agents achieve superhuman synthesis of scientific knowledge</title>
    <summary>PaperQA2 is a system for scientific literature question answering with tool use and evidence gathering.</summary>
    <author><name>FutureHouse Authors</name></author>
    <author><name>Second Author</name></author>
    <arxiv:journal_ref>arXiv preprint</arxiv:journal_ref>
    <link href="https://arxiv.org/abs/2409.13740v1" rel="alternate" type="text/html"/>
  </entry>
  <entry>
    <id>http://arxiv.org/abs/2402.14207v1</id>
    <published>2024-02-22T00:00:00Z</published>
    <title>Assisting in Writing Wikipedia-like Articles From Scratch with Large Language Models</title>
    <summary>STORM uses multi-perspective question asking grounded in retrieved sources.</summary>
    <author><name>Stanford Authors</name></author>
    <arxiv:doi>10.18653/v1/2024.naacl-long.347</arxiv:doi>
  </entry>
</feed>`;

function jsonResponse(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', ...headers }
  });
}

function createFixtureFetch(counter) {
  return async (url, init = {}) => {
    const u = new URL(String(url));
    counter.calls.push({ url: String(url), host: u.hostname, init });
    if (u.hostname === 'api.openalex.org') return jsonResponse(OPENALEX_FIXTURE);
    if (u.hostname === 'api.crossref.org') return jsonResponse(CROSSREF_FIXTURE);
    if (u.hostname === 'export.arxiv.org') return new Response(ARXIV_FIXTURE, { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    throw new Error(`unexpected host ${u.hostname}`);
  };
}

test('T-29B 检索：OpenAlex/Crossref/arXiv 规范化字段、摘要还原、哈希与题录限制', async () => {
  const openalex = await importServer('adapters/retrieval/openalex.js');
  const crossref = await importServer('adapters/retrieval/crossref.js');
  const arxiv = await importServer('adapters/retrieval/arxiv.js');

  const oa = openalex.parseOpenAlexResponse(OPENALEX_FIXTURE, { retrievedAt: '2026-12-20T00:00:00.000Z' });
  assert.equal(oa.length, 2);
  assert.equal(oa[0].title, 'Study time and mathematics achievement: an observational analysis');
  assert.equal(oa[0].authors, 'Ada Lovelace; Alan Turing');
  assert.equal(oa[0].year, '2024');
  assert.equal(oa[0].venue, 'Journal of Learning Analytics');
  assert.equal(oa[0].doi, '10.1234/demo.1001');
  assert.equal(oa[0].url, 'https://example.org/openalex/1001');
  assert.equal(oa[0].abstract, 'This study examines study time and mathematics achievement in observational data.');
  assert.equal(oa[0].source.includes('OpenAlex'), true);
  assert.equal(oa[0].category, 'real_public');
  assert.match(oa[0].sourceHash, /^sha256:[0-9a-f]{64}$/);
  assert.match(oa[0].id, /^ev-openalex-[0-9a-f]{10}$/);
  assert.equal(oa[0].quoteType, 'abstract');
  assert.equal(oa[0].provider, 'openalex');

  // 无摘要记录：不编造摘要，quote 用标题原文，标 title_only/background 与限制
  assert.equal(oa[1].abstract, '');
  assert.equal(oa[1].quote, 'Title only record without abstract');
  assert.equal(oa[1].quoteType, 'title_only');
  assert.equal(oa[1].relevance, 'background');
  assert.match(oa[1].limitations, /仅题录|无摘要/);

  const cr = crossref.parseCrossrefResponse(CROSSREF_FIXTURE, { retrievedAt: '2026-12-20T00:00:00.000Z' });
  assert.equal(cr.length, 2);
  assert.equal(cr[0].doi, '10.1234/demo.1001');
  assert.equal(cr[0].title, 'Study time and mathematics achievement: an observational analysis');
  assert.equal(cr[0].authors, 'Ada Lovelace; Alan Turing');
  assert.equal(cr[0].year, '2024');
  assert.equal(cr[0].venue, 'Journal of Learning Analytics');
  assert.equal(cr[0].abstract.includes('<jats:p>'), false);
  assert.equal(cr[0].abstract.includes('Longer abstract from Crossref'), true);
  assert.equal(cr[0].provider, 'crossref');

  const ax = arxiv.parseArxivXml(ARXIV_FIXTURE, { retrievedAt: '2026-12-20T00:00:00.000Z' });
  assert.equal(ax.length, 2);
  assert.equal(ax[0].provider, 'arxiv');
  assert.equal(ax[0].title, 'Language agents achieve superhuman synthesis of scientific knowledge');
  assert.equal(ax[0].year, '2024');
  assert.equal(ax[0].abstract.includes('PaperQA2'), true);
  assert.equal(ax[0].authors.includes('FutureHouse Authors'), true);
  assert.match(ax[0].url, /^https:\/\/arxiv\.org\/abs\/2409\.13740/);
  assert.equal(ax[1].doi, '10.18653/v1/2024.naacl-long.347');
  for (const card of [...oa, ...cr, ...ax]) {
    for (const field of ['title', 'authors', 'year', 'venue', 'doi', 'url', 'abstract', 'source', 'sourceHash', 'category', 'relevance', 'quote']) {
      assert.ok(Object.prototype.hasOwnProperty.call(card, field), `证据卡缺少字段 ${field}`);
    }
    assert.match(card.sourceHash, /^sha256:[0-9a-f]{64}$/);
  }
});

test('T-29B 检索：跨源 DOI 去重保留更长摘要并合并来源；排序限制条数', async () => {
  const { dedupeCards, rankAndLimit } = await import('../../server/adapters/retrieval/normalize.js');
  const openalex = await importServer('adapters/retrieval/openalex.js');
  const crossref = await importServer('adapters/retrieval/crossref.js');
  const oa = openalex.parseOpenAlexResponse(OPENALEX_FIXTURE, { retrievedAt: '2026-12-20T00:00:00.000Z' });
  const cr = crossref.parseCrossrefResponse(CROSSREF_FIXTURE, { retrievedAt: '2026-12-20T00:00:00.000Z' });
  const { cards, deduped } = dedupeCards([oa[0], cr[0], cr[1], oa[1]]);
  assert.equal(deduped, 1);
  assert.equal(cards.length, 3);
  const merged = cards.find((c) => c.doi === '10.1234/demo.1001');
  assert.ok(merged);
  assert.equal(merged.providers.includes('openalex'), true);
  assert.equal(merged.providers.includes('crossref'), true);
  assert.ok(merged.abstract.includes('Longer abstract from Crossref'), '去重应保留更长摘要');
  assert.match(merged.sourceHash, /^sha256:[0-9a-f]{64}$/);
  const top = rankAndLimit(cards, { query: 'study time mathematics achievement', limit: 2 });
  assert.equal(top.length, 2);
  assert.equal(top[0].doi, '10.1234/demo.1001');
});

test('T-29B 检索聚合：三源成功、缓存命中不重复请求、部分失败标缺口、全空不编造', async () => {
  const { createRetrievalService } = await import('../../server/adapters/retrieval/index.js');
  const { createMetrics } = await import('../../server/metrics.js');
  const tmp = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'rh-t29-retrieval-'));
  const { openDatabase } = await import('../../server/db.js');
  const { Store } = await import('../../server/store.js');
  const db = openDatabase({ dataDir: tmp });
  const store = new Store({ db });
  try {
    const counter = { calls: [] };
    const metrics = createMetrics();
    const service = createRetrievalService({
      config: {
        retrieval: {
          providers: ['openalex', 'crossref', 'arxiv'],
          timeoutMs: 1000, retries: 0, retryDelayMs: 1, perSource: 5, maxResults: 8,
          cacheTtlSeconds: 3600, maxBytes: 1024 * 1024,
          limiter: { openalex: 0, crossref: 0, arxiv: 0 }
        }
      },
      store,
      metrics,
      fetchImpl: createFixtureFetch(counter),
      now: () => Date.parse('2026-12-20T00:00:00.000Z')
    });

    const first = await service.search({ query: 'study time mathematics achievement', limit: 8 });
    assert.equal(first.cards.length >= 4, true);
    assert.equal(first.retrieval.totalFound >= 6, true);
    assert.equal(first.retrieval.deduped, 1);
    assert.equal(first.fetches, 3);
    assert.equal(counter.calls.length, 3);
    assert.equal(first.retrieval.providers.length, 3);
    assert.equal(first.retrieval.providers.every((p) => p.status === 'ok'), true);
    assert.equal(first.retrieval.gaps.some((g) => g.code === 'TITLE_ONLY_EVIDENCE'), true);
    assert.equal(first.retrieval.degraded, true, '仅题录缺口应显式降级提示');
    assert.equal(first.retrieval.gaps.some((g) => g.code === 'TITLE_ONLY_EVIDENCE'), true);

    const second = await service.search({ query: 'study time mathematics achievement', limit: 8 });
    assert.equal(second.fetches, 0, '缓存命中不应再请求上游');
    assert.equal(counter.calls.length, 3);
    assert.equal(second.retrieval.providers.every((p) => p.cached === true), true);
    assert.equal(metrics.snapshot().counters.retrieval_cache_hits_total, 3);

    // 部分失败：OpenAlex 500（retries=0），其余成功
    const partialFetch = async (url) => {
      const u = new URL(String(url));
      if (u.hostname === 'api.openalex.org') return new Response('upstream error', { status: 500 });
      if (u.hostname === 'api.crossref.org') return jsonResponse(CROSSREF_FIXTURE);
      if (u.hostname === 'export.arxiv.org') return new Response(ARXIV_FIXTURE, { status: 200 });
      throw new Error('unexpected');
    };
    const partial = createRetrievalService({
      config: { retrieval: { providers: ['openalex', 'crossref', 'arxiv'], timeoutMs: 1000, retries: 0, retryDelayMs: 1, perSource: 5, maxResults: 8, cacheTtlSeconds: 3600, maxBytes: 1024 * 1024, limiter: { openalex: 0, crossref: 0, arxiv: 0 } } },
      store,
      metrics,
      fetchImpl: partialFetch,
      now: () => Date.parse('2026-12-20T00:01:00.000Z')
    });
    const partialRes = await partial.search({ query: 'another query for partial', limit: 8 });
    assert.ok(partialRes.cards.length > 0);
    assert.equal(partialRes.retrieval.providers.find((p) => p.name === 'openalex').status, 'error');
    assert.equal(partialRes.retrieval.gaps.some((g) => g.code === 'RETRIEVAL_PARTIAL'), true);
    assert.equal(partialRes.retrieval.gaps.some((g) => g.provider === 'openalex'), true);
    assert.equal(partialRes.retrieval.degraded, true);

    // 全空：不补默认卡、不编造
    const emptyFetch = async () => jsonResponse({ results: [], message: { items: [] } });
    const emptyService = createRetrievalService({
      config: { retrieval: { providers: ['openalex', 'crossref', 'arxiv'], timeoutMs: 1000, retries: 0, retryDelayMs: 1, perSource: 5, maxResults: 8, cacheTtlSeconds: 3600, maxBytes: 1024 * 1024, limiter: { openalex: 0, crossref: 0, arxiv: 0 } } },
      store,
      metrics,
      fetchImpl: async (url) => {
        const u = new URL(String(url));
        if (u.hostname === 'export.arxiv.org') return new Response('<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"></feed>', { status: 200 });
        return jsonResponse({ results: [], message: { items: [] } });
      },
      now: () => Date.parse('2026-12-20T00:02:00.000Z')
    });
    const emptyRes = await emptyService.search({ query: 'query with zero results', limit: 8 });
    assert.equal(emptyRes.cards.length, 0);
    assert.equal(emptyRes.retrieval.returned, 0);
    assert.equal(emptyRes.retrieval.gaps.some((g) => g.code === 'RETRIEVAL_EMPTY'), true);
    assert.equal(emptyRes.retrieval.degraded, true);
  } finally {
    store.close();
    require('node:fs').rmSync(tmp, { recursive: true, force: true });
  }
});

test('T-29B 检索安全：URL 白名单/SSRF/重定向/响应大小/超时/重试', async () => {
  const { assertAllowedUrl, safeFetch, SafeFetchError } = await import('../../server/adapters/retrieval/safe_fetch.js');
  const allowed = ['api.openalex.org'];
  const badUrls = [
    'http://api.openalex.org/works?search=x',
    'https://evil.example/works',
    'https://user:pass@api.openalex.org/works',
    'https://127.0.0.1/works',
    'https://[::1]/works',
    'https://api.openalex.org:8443/works',
    'https://api.openalex.org.evil.example/works'
  ];
  for (const bad of badUrls) {
    assert.throws(() => assertAllowedUrl(bad, { allowedHosts: allowed }), (err) => err instanceof SafeFetchError && ['SSRF_BLOCKED', 'INVALID_URL'].includes(err.code), `应拒绝 ${bad}`);
  }
  assert.doesNotThrow(() => assertAllowedUrl('https://api.openalex.org/works?search=x', { allowedHosts: allowed }));

  let fetchCalls = 0;
  const blockedFetch = async () => { fetchCalls += 1; return new Response('should not call'); };
  await assert.rejects(
    () => safeFetch('https://evil.example/x', { allowedHosts: allowed, fetchImpl: blockedFetch }),
    (err) => err.code === 'SSRF_BLOCKED'
  );
  assert.equal(fetchCalls, 0);

  const redirectFetch = async () => new Response(null, { status: 302, headers: { location: 'https://evil.example/x' } });
  await assert.rejects(
    () => safeFetch('https://api.openalex.org/x', { allowedHosts: allowed, fetchImpl: redirectFetch, retries: 0 }),
    (err) => err.code === 'REDIRECT_BLOCKED'
  );

  const hugeFetch = async () => new Response('x'.repeat(64), { status: 200, headers: { 'content-length': '64' } });
  await assert.rejects(
    () => safeFetch('https://api.openalex.org/x', { allowedHosts: allowed, fetchImpl: hugeFetch, maxBytes: 8, retries: 0 }),
    (err) => err.code === 'RESPONSE_TOO_LARGE'
  );

  const timeoutFetch = async (url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
  });
  await assert.rejects(
    () => safeFetch('https://api.openalex.org/x', { allowedHosts: allowed, fetchImpl: timeoutFetch, timeoutMs: 20, retries: 0 }),
    (err) => err.code === 'TIMEOUT'
  );

  let attempts = 0;
  const retryFetch = async () => {
    attempts += 1;
    if (attempts === 1) return new Response('temporary', { status: 503 });
    return new Response('ok', { status: 200 });
  };
  const ok = await safeFetch('https://api.openalex.org/x', { allowedHosts: allowed, fetchImpl: retryFetch, retries: 1, retryDelayMs: 1 });
  assert.equal(ok.text, 'ok');
  assert.equal(ok.attempts, 2);
  assert.equal(attempts, 2);
});
