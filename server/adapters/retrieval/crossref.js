// Crossref Works API 适配器：固定白名单主机、JATS 摘要清洗、规范化证据卡。
import { safeFetch } from './safe_fetch.js';
import { buildEvidenceCard, cleanAbstract } from './normalize.js';

export const PROVIDER = 'crossref';
export const ALLOWED_HOSTS = Object.freeze(['api.crossref.org']);

export function parseCrossrefResponse(data, { retrievedAt } = {}) {
  const items = data && data.message && Array.isArray(data.message.items) ? data.message.items : [];
  const cards = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const title = Array.isArray(item.title) ? item.title[0] : item.title;
    const authors = (Array.isArray(item.author) ? item.author : [])
      .map((a) => {
        if (!a || typeof a !== 'object') return '';
        const name = [a.given, a.family].filter(Boolean).join(' ').trim();
        return name || a.name || '';
      })
      .filter(Boolean);
    const year = item.issued?.['date-parts']?.[0]?.[0]
      ?? item.published?.['date-parts']?.[0]?.[0]
      ?? item['published-print']?.['date-parts']?.[0]?.[0]
      ?? '';
    const venue = Array.isArray(item['container-title']) ? item['container-title'][0] : item['container-title'];
    const abstract = cleanAbstract(item.abstract ?? '');
    const url = item.URL ?? (item.DOI ? `https://doi.org/${String(item.DOI).toLowerCase()}` : null);
    const card = buildEvidenceCard({
      providerId: item.DOI ?? item.URL ?? null,
      title: Array.isArray(title) ? title.join(' ') : (title ?? ''),
      authors,
      year,
      venue: venue ?? '',
      doi: item.DOI ?? null,
      url,
      abstract
    }, { provider: PROVIDER, retrievedAt });
    if (card) cards.push(card);
  }
  return cards;
}

export function buildCrossrefUrl(query, { limit = 5 } = {}) {
  const url = new URL('https://api.crossref.org/works');
  url.searchParams.set('query', String(query));
  url.searchParams.set('rows', String(Math.max(1, Math.min(20, Number(limit) || 5))));
  return url.toString();
}

export function createCrossrefAdapter({
  fetchImpl, timeoutMs = 8000, retries = 1, retryDelayMs = 100, maxBytes = 1024 * 1024, now = () => Date.now()
} = {}) {
  return {
    name: PROVIDER,
    allowedHosts: ALLOWED_HOSTS,
    async search(query, { limit = 5 } = {}) {
      const url = buildCrossrefUrl(query, { limit });
      const response = await safeFetch(url, {
        fetchImpl, allowedHosts: ALLOWED_HOSTS, timeoutMs, retries, retryDelayMs, maxBytes
      });
      let data;
      try {
        data = JSON.parse(response.text);
      } catch {
        data = null;
      }
      const items = parseCrossrefResponse(data ?? {}, { retrievedAt: new Date(now()).toISOString() });
      return { items: items.slice(0, limit), rawCount: Array.isArray(data?.message?.items) ? data.message.items.length : 0 };
    }
  };
}
