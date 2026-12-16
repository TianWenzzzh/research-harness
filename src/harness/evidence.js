// 证据卡校验、类别标注与确定性检索（零依赖，纯函数）。
// 契约见 docs/contracts.md v0.2.1 EvidenceCard 与不变量 6/10。

import { cloneJsonValue, deepFreeze } from './hash.js';

export const CATEGORIES = Object.freeze([
  'real_public',
  'demo_corpus',
  'synthetic',
  'model_generated',
  'user_provided'
]);

export const RELEVANCES = Object.freeze(['high', 'medium', 'background', 'weak']);

export const CATEGORY_LABELS = Object.freeze({
  real_public: '真实公开数据/文献',
  demo_corpus: '演示语料',
  synthetic: '合成反例',
  model_generated: '模型生成内容',
  user_provided: '用户材料'
});

const ID_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;
const VERSION_SUFFIX = /-v[1-9]\d*$/;

export class EvidenceError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'EvidenceError';
    this.code = code;
    this.details = details;
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function assertNonEmptyString(value, field, index) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new EvidenceError('INVALID_EVIDENCE_CARD', `证据卡[${index}] 字段 ${field} 必须是非空字符串`, { field, index });
  }
}

export function normalizeEvidenceCard(raw, index = 0) {
  if (!isPlainObject(raw)) {
    throw new EvidenceError('INVALID_EVIDENCE_CARD', `证据卡[${index}] 必须是普通对象`, { index });
  }
  assertNonEmptyString(raw.id, 'id', index);
  if (!ID_PATTERN.test(raw.id) || VERSION_SUFFIX.test(raw.id) || raw.id.startsWith('art-')) {
    throw new EvidenceError('INVALID_EVIDENCE_CARD', `证据卡[${index}] id 不合法：${raw.id}`, { id: raw.id });
  }
  assertNonEmptyString(raw.title, 'title', index);
  assertNonEmptyString(raw.source, 'source', index);
  assertNonEmptyString(raw.quote, 'quote', index);
  if (!CATEGORIES.includes(raw.category)) {
    throw new EvidenceError('INVALID_CATEGORY', `证据卡 ${raw.id} 的 category 非法：${String(raw.category)}`, { id: raw.id });
  }
  if (!RELEVANCES.includes(raw.relevance)) {
    throw new EvidenceError('INVALID_RELEVANCE', `证据卡 ${raw.id} 的 relevance 非法：${String(raw.relevance)}`, { id: raw.id });
  }
  if (raw.authors !== undefined && typeof raw.authors !== 'string') {
    throw new EvidenceError('INVALID_EVIDENCE_CARD', `证据卡 ${raw.id} 的 authors 必须是字符串`, { id: raw.id });
  }
  if (raw.year !== undefined && typeof raw.year !== 'string' && typeof raw.year !== 'number') {
    throw new EvidenceError('INVALID_EVIDENCE_CARD', `证据卡 ${raw.id} 的 year 必须是字符串或数字`, { id: raw.id });
  }
  if (raw.sourceHash !== undefined && (typeof raw.sourceHash !== 'string' || raw.sourceHash.trim() === '')) {
    throw new EvidenceError('INVALID_EVIDENCE_CARD', `证据卡 ${raw.id} 的 sourceHash 必须是非空字符串`, { id: raw.id });
  }
  if (raw.limitations !== undefined && typeof raw.limitations !== 'string') {
    throw new EvidenceError('INVALID_EVIDENCE_CARD', `证据卡 ${raw.id} 的 limitations 必须是字符串`, { id: raw.id });
  }
  let cloned;
  try {
    cloned = cloneJsonValue(raw);
  } catch (err) {
    throw new EvidenceError('INVALID_EVIDENCE_CARD', `证据卡 ${raw.id} 必须可 JSON 序列化：${err.message}`, { id: raw.id });
  }
  return deepFreeze(cloned);
}

/** 接受数组或 { cards: [...] } / { evidence: [...] } 文件结构，返回深冻结卡片数组。 */
export function normalizeEvidenceCollection(input) {
  let rawCards;
  if (Array.isArray(input)) rawCards = input;
  else if (isPlainObject(input)) {
    if (Array.isArray(input.cards)) rawCards = input.cards;
    else if (Array.isArray(input.evidence)) rawCards = input.evidence;
    else throw new EvidenceError('INVALID_EVIDENCE_COLLECTION', '证据卡集合必须是数组或含 cards/evidence 数组的对象');
  } else {
    throw new EvidenceError('INVALID_EVIDENCE_COLLECTION', '证据卡集合必须是数组或对象');
  }
  const seen = new Set();
  const cards = rawCards.map((raw, index) => {
    const card = normalizeEvidenceCard(raw, index);
    if (seen.has(card.id)) {
      throw new EvidenceError('DUPLICATE_EVIDENCE_ID', `证据卡 id 重复：${card.id}`, { id: card.id });
    }
    seen.add(card.id);
    return card;
  });
  return Object.freeze(cards);
}

function tokenize(query) {
  if (typeof query !== 'string') return [];
  return query
    .split(/[\s,，;；、/|]+/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0);
}

function relevanceRank(relevance) {
  return { high: 0, medium: 1, background: 2, weak: 3 }[relevance] ?? 9;
}

function scoreCard(card, tokens) {
  if (tokens.length === 0) return 0;
  const title = String(card.title ?? '').toLowerCase();
  const quote = String(card.quote ?? '').toLowerCase();
  const source = String(card.source ?? '').toLowerCase();
  const limitations = String(card.limitations ?? '').toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (title.includes(token)) score += 4;
    if (quote.includes(token)) score += 2;
    if (source.includes(token)) score += 1;
    if (limitations.includes(token)) score += 1;
  }
  return score;
}

export function searchEvidenceCards(cards, { query = '', categories, limit = 6 } = {}) {
  if (!Array.isArray(cards)) throw new TypeError('searchEvidenceCards: cards 必须是数组');
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new EvidenceError('INVALID_LIMIT', 'limit 必须是 1–50 的整数');
  }
  let pool = cards;
  if (Array.isArray(categories) && categories.length > 0) {
    for (const c of categories) {
      if (!CATEGORIES.includes(c)) throw new EvidenceError('INVALID_CATEGORY', `未知类别：${c}`);
    }
    pool = cards.filter((card) => categories.includes(card.category));
  }
  const tokens = tokenize(query);
  const scored = pool.map((card) => ({ card, score: scoreCard(card, tokens) }));
  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    const rel = relevanceRank(a.card.relevance) - relevanceRank(b.card.relevance);
    if (rel !== 0) return rel;
    return String(a.card.id).localeCompare(String(b.card.id));
  });
  return scored.slice(0, limit).map((x) => x.card);
}
