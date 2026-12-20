// 三源统一规范化：标题/作者/年份/来源/DOI/URL/摘要/sourceHash、确定性 ID、跨源去重与排序。
import { canonicalJson } from '../../../src/harness/hash.js';
import { sha256Hex } from '../../hash.js';

const PROVIDER_LABELS = Object.freeze({
  openalex: 'OpenAlex',
  crossref: 'Crossref',
  arxiv: 'arXiv'
});

const PROVIDER_ORDER = Object.freeze({ openalex: 0, crossref: 1, arxiv: 2 });

const ENTITIES = Object.freeze({
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'"
});

export function decodeEntities(text) {
  return String(text ?? '').replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, name) => {
    if (Object.prototype.hasOwnProperty.call(ENTITIES, name)) return ENTITIES[name];
    if (/^#x[0-9a-fA-F]+$/.test(name)) {
      const cp = Number.parseInt(name.slice(2), 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ' ';
    }
    if (/^#\d+$/.test(name)) {
      const cp = Number.parseInt(name.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ' ';
    }
    return ' ';
  });
}

export function cleanText(value) {
  if (value === null || value === undefined) return '';
  return decodeEntities(String(value).replace(/<[^>]*>/g, ' '))
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanAbstract(value) {
  if (value === null || value === undefined) return '';
  return decodeEntities(String(value).replace(/<[^>]*>/g, ' '))
    .replace(/^\s*(abstract|summary)\s*[:：]\s*/i, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDoi(value) {
  if (typeof value !== 'string') return null;
  let doi = value.trim();
  if (!doi) return null;
  doi = doi.replace(/^doi:\s*/i, '');
  doi = doi.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  doi = doi.replace(/[.,;)\]]+$/, '');
  try {
    doi = decodeURIComponent(doi).toLowerCase();
  } catch {
    doi = doi.toLowerCase();
  }
  return /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : null;
}

export function normalizeTitle(value) {
  const title = cleanText(value);
  return title || null;
}

export function normalizeYear(value) {
  if (value === null || value === undefined) return '';
  const text = String(value).trim();
  const m = text.match(/(1[89]\d{2}|20\d{2}|21\d{2})/);
  return m ? m[1] : '';
}

export function formatAuthors(value, max = 6) {
  let list = [];
  if (Array.isArray(value)) {
    list = value.map((item) => cleanText(item)).filter(Boolean);
  } else if (typeof value === 'string') {
    list = value.split(/[;；]|\band\b|、/i).map((item) => cleanText(item)).filter(Boolean);
  }
  const unique = [...new Set(list)];
  if (unique.length === 0) return '';
  if (unique.length > max) return `${unique.slice(0, max).join('; ')}; et al.`;
  return unique.join('; ');
}

export function excerpt(value, max = 600) {
  const text = String(value ?? '').trim();
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function safeUrl(value) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function recordHash(fields) {
  return `sha256:${sha256Hex(canonicalJson({
    provider: fields.provider,
    providerId: fields.providerId ?? null,
    title: fields.title,
    authors: fields.authors,
    year: fields.year,
    venue: fields.venue,
    doi: fields.doi ?? null,
    url: fields.url ?? null,
    abstract: fields.abstract
  }))}`;
}

function buildSource({ provider, venue, doi, url, title }) {
  const label = PROVIDER_LABELS[provider] || provider;
  const parts = [label];
  if (venue) parts.push(venue);
  if (doi) parts.push(`DOI: ${doi}`);
  if (url) parts.push(url);
  if (parts.length === 1) parts.push(title);
  return parts.join(' · ');
}

/**
 * 将统一原始字段规范化为 EvidenceCard 结构；缺少标题返回 null（不伪造）。
 * raw: { providerId, title, authors, year, venue, doi, url, abstract }
 */
export function buildEvidenceCard(raw, { provider, retrievedAt, extra = {} } = {}) {
  if (!provider || !PROVIDER_LABELS[provider]) return null;
  const title = normalizeTitle(raw.title);
  if (!title) return null;
  const providerId = typeof raw.providerId === 'string' ? raw.providerId.trim() : '';
  const authors = formatAuthors(raw.authors);
  const year = normalizeYear(raw.year);
  const venue = cleanText(raw.venue);
  const doi = normalizeDoi(raw.doi);
  let url = safeUrl(raw.url);
  if (!url && doi) url = `https://doi.org/${doi}`;
  const abstract = cleanAbstract(raw.abstract);
  const hasAbstract = abstract.length > 0;
  const fields = {
    provider,
    providerId: providerId || null,
    title,
    authors,
    year,
    venue,
    doi,
    url,
    abstract
  };
  const idSeed = `${provider}|${doi || providerId || title}`;
  const id = `ev-${provider}-${sha256Hex(idSeed).slice(0, 10)}`;
  const sourceHash = recordHash(fields);
  const limitations = [];
  if (!hasAbstract) limitations.push('该来源仅提供题录信息（无摘要），不足以支撑具体结论；需核对原文。');
  if (!doi && !url) limitations.push('缺少 DOI/URL，来源可核对性受限。');
  const relevance = hasAbstract ? (abstract.length >= 120 ? 'high' : 'medium') : 'background';
  const card = {
    id,
    provider,
    providerId: providerId || null,
    title,
    authors,
    year,
    venue,
    doi: doi || null,
    url: url || null,
    abstract,
    source: buildSource({ provider, venue, doi, url, title }),
    quote: hasAbstract ? excerpt(abstract, 600) : excerpt(title, 600),
    quoteType: hasAbstract ? 'abstract' : 'title_only',
    category: 'real_public',
    relevance,
    limitations: limitations.join(' '),
    retrievedAt: retrievedAt || new Date().toISOString(),
    sourceHash,
    sourceHashAlgorithm: 'sha256',
    sourceHashTarget: 'normalized-record',
    sourceLocator: doi ? `DOI:${doi}` : (url ? `URL:${url}` : null),
    providers: [provider],
    origin: 'retrieval',
    ...extra
  };
  return card;
}

function recomputeHashAndSource(card) {
  const fields = {
    provider: card.provider,
    providerId: card.providerId ?? null,
    title: card.title,
    authors: card.authors ?? '',
    year: card.year ?? '',
    venue: card.venue ?? '',
    doi: card.doi ?? null,
    url: card.url ?? null,
    abstract: card.abstract ?? ''
  };
  card.sourceHash = recordHash(fields);
  return card;
}

function dedupeKey(card) {
  if (card.doi) return `doi:${card.doi}`;
  const normTitle = String(card.title ?? '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
  return `title:${normTitle}|${card.year ?? ''}`;
}

/** 跨源去重：同 DOI（或同标题+年份）合并；保留摘要更长者为主记录。 */
export function dedupeCards(cards = []) {
  const list = Array.isArray(cards) ? cards.filter(Boolean) : [];
  const result = [];
  const indexByKey = new Map();
  let deduped = 0;
  for (const card of list) {
    const key = dedupeKey(card);
    if (!indexByKey.has(key)) {
      indexByKey.set(key, result.length);
      result.push({ ...card, providers: [...(card.providers || [card.provider])], alsoIn: [...(card.alsoIn || [])] });
      continue;
    }
    deduped += 1;
    const idx = indexByKey.get(key);
    const prev = result[idx];
    const prevLen = String(prev.abstract ?? '').length;
    const nextLen = String(card.abstract ?? '').length;
    const base = nextLen > prevLen ? { ...card } : { ...prev };
    const other = nextLen > prevLen ? prev : card;
    const providerSet = [];
    for (const p of [...(prev.providers || [prev.provider]), ...(card.providers || [card.provider])]) {
      if (!providerSet.includes(p)) providerSet.push(p);
    }
    base.providers = providerSet;
    base.provider = prev.provider;
    base.id = prev.id;
    base.quoteType = String(base.abstract ?? '').length > 0 ? 'abstract' : 'title_only';
    base.relevance = String(base.abstract ?? '').length >= 120 ? 'high' : (String(base.abstract ?? '').length > 0 ? 'medium' : 'background');
    const also = [...(prev.alsoIn || []), ...(card.alsoIn || [])];
    if (other && other.provider && other.provider !== base.provider) {
      also.push({ provider: other.provider, providerId: other.providerId ?? null, doi: other.doi ?? null, url: other.url ?? null });
    }
    const seenAlso = new Set();
    base.alsoIn = also.filter((item) => {
      const k = `${item.provider}|${item.providerId ?? item.url ?? item.doi ?? ''}`;
      if (seenAlso.has(k)) return false;
      seenAlso.add(k);
      return true;
    });
    base.providerId = prev.providerId ?? base.providerId ?? null;
    base.quote = base.quoteType === 'abstract' ? excerpt(base.abstract, 600) : excerpt(base.title, 600);
    const limitations = [];
    if (base.quoteType === 'title_only') limitations.push('该来源仅提供题录信息（无摘要），不足以支撑具体结论；需核对原文。');
    if (!base.doi && !base.url) limitations.push('缺少 DOI/URL，来源可核对性受限。');
    base.limitations = limitations.join(' ');
    base.source = buildSource({ provider: base.provider, venue: base.venue, doi: base.doi, url: base.url, title: base.title });
    if (providerSet.length > 1) {
      const others = providerSet.filter((p) => p !== base.provider).map((p) => PROVIDER_LABELS[p] || p);
      base.source += ` · also: ${others.join(', ')}`;
    }
    recomputeHashAndSource(base);
    result[idx] = base;
  }
  return { cards: result, deduped };
}

function tokenizeQuery(query) {
  return String(query ?? '').toLowerCase().split(/[^a-z0-9\u4e00-\u9fff]+/i).filter((t) => t.length >= 2);
}

/** 确定性排序并截断：查询词命中（标题权重高）+ 摘要可用性 + provider 顺序 + 年份。 */
export function rankAndLimit(cards = [], { query = '', limit = 6 } = {}) {
  const tokens = [...new Set(tokenizeQuery(query))];
  const scored = (Array.isArray(cards) ? cards : []).map((card) => {
    const title = String(card.title ?? '').toLowerCase();
    const abstract = String(card.abstract ?? '').toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (title.includes(token)) score += 4;
      if (abstract.includes(token)) score += 1;
    }
    if (String(card.abstract ?? '').trim().length > 0) score += 2;
    if (card.relevance === 'high') score += 2;
    else if (card.relevance === 'medium') score += 1;
    score += (3 - (PROVIDER_ORDER[card.provider] ?? 3));
    return { card, score, year: Number.parseInt(card.year, 10) || 0 };
  });
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.year !== a.year) return b.year - a.year;
    return String(a.card.id).localeCompare(String(b.card.id));
  });
  const max = Math.max(0, Math.min(Number.isInteger(limit) ? limit : 6, 50));
  return scored.slice(0, max).map((item) => item.card);
}
