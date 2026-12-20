// arXiv Atom API 适配器：固定白名单主机、XML 解析、规范化证据卡。
import { safeFetch } from './safe_fetch.js';
import { buildEvidenceCard, cleanText, cleanAbstract, normalizeYear } from './normalize.js';

export const PROVIDER = 'arxiv';
export const ALLOWED_HOSTS = Object.freeze(['export.arxiv.org']);

function matchTag(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function matchAll(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'gi');
  const out = [];
  let m;
  while ((m = re.exec(block)) !== null) out.push(m[1]);
  return out;
}

export function parseArxivXml(xml, { retrievedAt } = {}) {
  const text = String(xml ?? '');
  const entries = matchAll(text, 'entry');
  const cards = [];
  for (const entry of entries) {
    const rawId = cleanText(matchTag(entry, 'id'));
    const arxivId = rawId.replace(/^https?:\/\/arxiv\.org\/abs\//i, '').replace(/v\d+$/i, '');
    const title = matchTag(entry, 'title');
    const summary = matchTag(entry, 'summary');
    const published = cleanText(matchTag(entry, 'published'));
    const authors = matchAll(entry, 'author')
      .map((a) => cleanText(matchTag(a, 'name')))
      .filter(Boolean);
    const doiTag = matchTag(entry, 'arxiv:doi');
    const journalRef = cleanText(matchTag(entry, 'arxiv:journal_ref'));
    const primaryCategory = matchTag(entry, 'arxiv:primary_category');
    const categoryMatch = primaryCategory.match(/term=["']([^"']+)["']/i) || entry.match(/<category[^>]*term=["']([^"']+)["']/i);
    const venue = journalRef || (categoryMatch ? `arXiv ${categoryMatch[1]}` : 'arXiv');
    const url = arxivId ? `https://arxiv.org/abs/${arxivId}` : (rawId || null);
    const card = buildEvidenceCard({
      providerId: arxivId || rawId || null,
      title,
      authors,
      year: normalizeYear(published),
      venue,
      doi: doiTag || null,
      url,
      abstract: cleanAbstract(summary)
    }, { provider: PROVIDER, retrievedAt });
    if (card) cards.push(card);
  }
  return cards;
}

export function buildArxivUrl(query, { limit = 5 } = {}) {
  const url = new URL('https://export.arxiv.org/api/query');
  url.searchParams.set('search_query', `all:${String(query)}`);
  url.searchParams.set('start', '0');
  url.searchParams.set('max_results', String(Math.max(1, Math.min(20, Number(limit) || 5))));
  return url.toString();
}

export function createArxivAdapter({
  fetchImpl, timeoutMs = 8000, retries = 1, retryDelayMs = 100, maxBytes = 1024 * 1024, now = () => Date.now()
} = {}) {
  return {
    name: PROVIDER,
    allowedHosts: ALLOWED_HOSTS,
    async search(query, { limit = 5 } = {}) {
      const url = buildArxivUrl(query, { limit });
      const response = await safeFetch(url, {
        fetchImpl, allowedHosts: ALLOWED_HOSTS, timeoutMs, retries, retryDelayMs, maxBytes
      });
      const items = parseArxivXml(response.text, { retrievedAt: new Date(now()).toISOString() });
      return { items: items.slice(0, limit), rawCount: items.length };
    }
  };
}
