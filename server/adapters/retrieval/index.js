// 三源聚合检索：并发调用、每源限速、缓存优先、部分失败/空结果/仅题录缺口汇总。
// 空结果不补默认卡片、不编造来源。
import { sha256Hex } from '../../hash.js';
import { dedupeCards, rankAndLimit } from './normalize.js';
import { createOpenAlexAdapter } from './openalex.js';
import { createCrossrefAdapter } from './crossref.js';
import { createArxivAdapter } from './arxiv.js';
import { createRateLimiter } from './limiter.js';

function safeInc(metrics, name, labels, value) {
  if (!metrics || typeof metrics.inc !== 'function') return;
  if (labels === undefined) metrics.inc(name, value);
  else metrics.inc(name, labels, value);
}

function buildDefaultAdapters({ config, fetchImpl, now }) {
  const r = config.retrieval ?? {};
  const common = {
    fetchImpl,
    timeoutMs: r.timeoutMs,
    retries: r.retries,
    retryDelayMs: r.retryDelayMs,
    maxBytes: r.maxBytes,
    now
  };
  const map = {
    openalex: () => createOpenAlexAdapter({ ...common, mailto: r.mailto || '' }),
    crossref: () => createCrossrefAdapter(common),
    arxiv: () => createArxivAdapter(common)
  };
  const out = {};
  for (const name of r.providers || []) {
    if (map[name]) out[name] = map[name]();
  }
  return out;
}

export function createRetrievalService({
  config,
  store = null,
  metrics = null,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  adapters = null
} = {}) {
  const r = config?.retrieval ?? {};
  const providerNames = Array.isArray(r.providers) ? r.providers.filter((p) => ['openalex', 'crossref', 'arxiv'].includes(p)) : [];
  let adapterMap;
  if (adapters) {
    adapterMap = {};
    if (Array.isArray(adapters)) {
      for (const adapter of adapters) if (adapter && adapter.name) adapterMap[adapter.name] = adapter;
    } else {
      for (const [name, adapter] of Object.entries(adapters)) if (adapter) adapterMap[name] = adapter;
    }
  } else {
    adapterMap = buildDefaultAdapters({ config, fetchImpl, now });
  }
  const names = providerNames.length > 0 ? providerNames.filter((n) => adapterMap[n]) : Object.keys(adapterMap);
  const limiters = new Map();
  for (const name of names) {
    const interval = r.limiter?.[name] ?? 0;
    limiters.set(name, createRateLimiter(interval, { now }));
  }

  async function search({ query, limit } = {}) {
    const q = String(query ?? '').trim();
    const perSource = Math.max(1, Number.isInteger(r.perSource) ? r.perSource : 5);
    const maxResults = Math.max(1, Number.isInteger(limit) ? limit : (Number.isInteger(r.maxResults) ? r.maxResults : 6));
    const nowMs = now();
    const searchedAt = new Date(nowMs).toISOString();
    const ttlSec = Number.isInteger(r.cacheTtlSeconds) ? r.cacheTtlSeconds : 86400;
    const providerStates = [];
    const providerErrors = [];
    const itemsByProvider = new Map();
    let fetches = 0;
    let cacheHits = 0;

    async function runProvider(name) {
      const adapter = adapterMap[name];
      const cacheKey = sha256Hex(`${name}|${q}|${maxResults}|${perSource}`);
      if (store && ttlSec > 0) {
        const cached = store.getRetrievalCache(cacheKey, nowMs);
        if (cached) {
          cacheHits += 1;
          safeInc(metrics, 'retrieval_cache_hits_total');
          providerStates.push({ name, status: cached.items.length > 0 ? 'ok' : 'empty', count: cached.items.length, cached: true, error: null });
          itemsByProvider.set(name, cached.items);
          if (cached.items.length === 0) providerErrors.push({ code: 'PROVIDER_EMPTY', provider: name, message: '上游返回 0 条（缓存）' });
          return;
        }
      }
      try {
        await limiters.get(name).wait();
        fetches += 1;
        safeInc(metrics, 'retrieval_calls_total');
        const result = await adapter.search(q, { limit: perSource });
        const items = Array.isArray(result?.items) ? result.items : [];
        if (store && ttlSec > 0) {
          store.setRetrievalCache({
            cacheKey,
            provider: name,
            query: q,
            items,
            errors: [],
            fetchedAt: new Date(now()).toISOString(),
            expiresAt: now() + ttlSec * 1000
          });
        }
        itemsByProvider.set(name, items);
        if (items.length === 0) {
          providerStates.push({ name, status: 'empty', count: 0, cached: false, error: null });
          providerErrors.push({ code: 'PROVIDER_EMPTY', provider: name, message: '上游返回 0 条' });
          safeInc(metrics, 'retrieval_empty_total');
        } else {
          providerStates.push({ name, status: 'ok', count: items.length, cached: false, error: null });
        }
      } catch (err) {
        const code = err?.code || 'PROVIDER_ERROR';
        const message = err?.message ? String(err.message) : '上游检索失败';
        itemsByProvider.set(name, []);
        providerStates.push({ name, status: 'error', count: 0, cached: false, error: `${code}: ${message}` });
        providerErrors.push({ code: 'PROVIDER_ERROR', provider: name, message: `${code}: ${message}` });
        safeInc(metrics, 'retrieval_errors_total');
      }
    }

    // 不同 provider 并发；同一 provider 通过 limiter 串行限速。
    await Promise.all(names.map((name) => runProvider(name)));
    // 保持配置中的 provider 顺序聚合并去重，保证结果确定性
    const order = new Map(names.map((n, i) => [n, i]));
    providerStates.sort((a, b) => (order.get(a.name) ?? 99) - (order.get(b.name) ?? 99));
    const allItems = [];
    for (const name of names) {
      const items = itemsByProvider.get(name);
      if (Array.isArray(items)) allItems.push(...items);
    }
    const dedupedResult = dedupeCards(allItems);
    const titleOnly = dedupedResult.cards.filter((c) => c.quoteType === 'title_only');
    const ranked = rankAndLimit(dedupedResult.cards, { query: q, limit: maxResults });

    const gaps = [...providerErrors];
    for (const card of titleOnly) {
      gaps.push({
        code: 'TITLE_ONLY_EVIDENCE',
        provider: card.provider,
        evidenceId: card.id,
        message: `证据卡 ${card.id} 仅有题录（无摘要），不足以支撑具体结论`
      });
    }
    const degradeReasons = [];
    const hasProviderProblem = providerStates.some((p) => p.status === 'error' || p.status === 'empty');
    let degraded = false;
    if (dedupedResult.cards.length === 0) {
      degraded = true;
      const allErrors = providerStates.length > 0 && providerStates.every((p) => p.status === 'error');
      const code = allErrors ? 'RETRIEVAL_FAILED' : 'RETRIEVAL_EMPTY';
      gaps.push({ code, message: allErrors ? '所有检索来源均失败' : '所有检索来源均返回空结果' });
      degradeReasons.push(code);
    } else if (hasProviderProblem) {
      degraded = true;
      gaps.push({ code: 'RETRIEVAL_PARTIAL', message: '部分检索来源失败或返回空结果，已使用可用来源继续' });
      degradeReasons.push('RETRIEVAL_PARTIAL');
      if (titleOnly.length > 0) degradeReasons.push('TITLE_ONLY_EVIDENCE');
    } else if (titleOnly.length > 0) {
      degraded = true;
      degradeReasons.push('TITLE_ONLY_EVIDENCE');
    }

    const retrieval = {
      query: q,
      searchedAt,
      durationMs: Math.max(0, now() - nowMs),
      providers: providerStates,
      totalFound: allItems.length,
      deduped: dedupedResult.deduped,
      returned: ranked.length,
      degraded,
      degradeReasons: [...new Set(degradeReasons)],
      gaps
    };
    return { cards: ranked, retrieval, fetches, cacheHits };
  }

  return { search, providers: names };
}
