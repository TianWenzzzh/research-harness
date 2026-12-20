// OpenAlex Works API 适配器：固定白名单主机、摘要倒排索引重建、规范化证据卡。
import { safeFetch } from './safe_fetch.js';
import { buildEvidenceCard, cleanText, normalizeDoi, normalizeYear, normalizeTitle, formatAuthors } from './normalize.js';

export const PROVIDER = 'openalex';
export const ALLOWED_HOSTS = Object.freeze(['api.openalex.org']);

export function reconstructAbstract(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== 'object' || Array.isArray(invertedIndex)) return '';
  const pairs = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (Number.isInteger(pos) && pos >= 0) pairs.push([pos, word]);
    }
  }
  pairs.sort((a, b) => a[0] - b[0]);
  return pairs.map((p) => p[1]).join(' ');
}

export function parseOpenAlexResponse(data, { retrievedAt } = {}) {
  const results = data && Array.isArray(data.results) ? data.results : [];
  const cards = [];
  for (const work of results) {
    if (!work || typeof work !== 'object') continue;
    const authors = (Array.isArray(work.authorships) ? work.authorships : [])
      .map((a) => a?.author?.display_name ?? a?.raw_author_name ?? '')
      .filter(Boolean);
    const location = work.primary_location ?? {};
    const venue = location.source?.display_name ?? work.host_venue?.display_name ?? '';
    const url = location.landing_page_url ?? work.primary_location?.pdf_url ?? (work.id && !String(work.id).includes('openalex.org/W') ? work.id : null);
    const doi = work.doi ?? null;
    const abstract = reconstructAbstract(work.abstract_inverted_index);
    const card = buildEvidenceCard({
      providerId: work.id ?? null,
      title: work.display_name ?? work.title ?? '',
      authors,
      year: work.publication_year ?? work.publication_date ?? '',
      venue,
      doi,
      url,
      abstract
    }, { provider: PROVIDER, retrievedAt });
    if (card) cards.push(card);
  }
  return cards;
}

export function buildOpenAlexUrl(query, { limit = 5, mailto = '' } = {}) {
  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('search', String(query));
  url.searchParams.set('per-page', String(Math.max(1, Math.min(20, Number(limit) || 5))));
  if (mailto) url.searchParams.set('mailto', String(mailto));
  return url.toString();
}

export function createOpenAlexAdapter({
  fetchImpl, timeoutMs = 8000, retries = 1, retryDelayMs = 100, maxBytes = 1024 * 1024, mailto = '', now = () => Date.now()
} = {}) {
  return {
    name: PROVIDER,
    allowedHosts: ALLOWED_HOSTS,
    async search(query, { limit = 5 } = {}) {
      const url = buildOpenAlexUrl(query, { limit, mailto });
      const response = await safeFetch(url, {
        fetchImpl, allowedHosts: ALLOWED_HOSTS, timeoutMs, retries, retryDelayMs, maxBytes
      });
      let data;
      try {
        data = JSON.parse(response.text);
      } catch {
        data = null;
      }
      const items = parseOpenAlexResponse(data ?? {}, { retrievedAt: new Date(now()).toISOString() });
      return { items: items.slice(0, limit), rawCount: Array.isArray(data?.results) ? data.results.length : 0 };
    }
  };
}

// 供测试/调试的纯字段清理引用（不参与导出契约）
export const _internal = Object.freeze({ cleanText, normalizeDoi, normalizeYear, normalizeTitle, formatAuthors });
