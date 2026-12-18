// 确定性局限去重/合并：纯函数、无随机/网络/时间依赖。
// 对近似重复（字符 n-gram / 子序列相似度）做合并；合并时保留较长文本并补齐未被覆盖的子句，
// 避免丢失彼此不同的真实风险；同一对象在调用之间保持顺序稳定。

const ID_TOKEN_RE = /\b[a-z][a-z0-9]*-\d+\b/gi;
const THRESHOLD = 0.42;
const CLAUSE_COVER_THRESHOLD = 0.58;

function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[\s，。；、：（）()「」“”"'·.,;:!?\-—–_/\\]+/g, '');
}

function ngrams(text, size) {
  const s = normalize(text);
  const out = new Set();
  for (let i = 0; i <= s.length - size; i++) out.add(s.slice(i, i + size));
  return out;
}

function jaccard(a, b, size) {
  const A = ngrams(a, size);
  const B = ngrams(b, size);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter += 1;
  const union = A.size + B.size - inter;
  return union === 0 ? 1 : inter / union;
}

function lcsRatio(a, b) {
  const A = normalize(a);
  const B = normalize(b);
  if (A.length + B.length === 0) return 1;
  let prev = new Uint16Array(B.length + 1);
  for (let i = 1; i <= A.length; i++) {
    const cur = new Uint16Array(B.length + 1);
    for (let j = 1; j <= B.length; j++) {
      cur[j] = A[i - 1] === B[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return (2 * prev[B.length]) / (A.length + B.length);
}

function editRatio(a, b) {
  const A = normalize(a);
  const B = normalize(b);
  const maxLen = Math.max(A.length, B.length);
  if (maxLen === 0) return 1;
  let prev = new Uint16Array(B.length + 1);
  for (let j = 0; j <= B.length; j++) prev[j] = j;
  for (let i = 1; i <= A.length; i++) {
    const cur = new Uint16Array(B.length + 1);
    cur[0] = i;
    for (let j = 1; j <= B.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return 1 - prev[B.length] / maxLen;
}

function similarity(a, b) {
  return Math.max(
    jaccard(a, b, 1),
    jaccard(a, b, 2),
    jaccard(a, b, 3),
    lcsRatio(a, b),
    editRatio(a, b)
  );
}

function splitClauses(text) {
  return String(text ?? '').split(/[；。]/).map((s) => s.trim()).filter(Boolean);
}

function idsIn(text) {
  const out = [];
  const re = new RegExp(ID_TOKEN_RE.source, 'gi');
  let m;
  while ((m = re.exec(String(text ?? ''))) !== null) {
    if (!out.some((x) => x.toLowerCase() === m[0].toLowerCase())) out.push(m[0]);
  }
  return out;
}

function tryMergeIdentifierClause(existing, incoming) {
  const eIds = idsIn(existing);
  const iIds = idsIn(incoming);
  if (eIds.length === 0 || iIds.length === 0) return null;
  const strip = (s) => normalize(String(s).replace(new RegExp(ID_TOKEN_RE.source, 'gi'), ''));
  if (strip(existing) !== strip(incoming)) return null;
  const mergedIds = [...eIds];
  for (const id of iIds) {
    if (!mergedIds.some((x) => x.toLowerCase() === id.toLowerCase())) mergedIds.push(id);
  }
  let first = true;
  const re = new RegExp(ID_TOKEN_RE.source, 'gi');
  return String(existing).replace(re, () => {
    if (first) {
      first = false;
      return mergedIds.join('、');
    }
    return '';
  });
}

function mergeClauses(base, other) {
  const clauses = splitClauses(base);
  for (const incoming of splitClauses(other)) {
    const nIn = normalize(incoming);
    if (!nIn) continue;
    let covered = false;
    for (let i = 0; i < clauses.length; i++) {
      const existing = clauses[i];
      const nEx = normalize(existing);
      if (nEx === nIn || nEx.includes(nIn)) {
        covered = true;
        break;
      }
      if (nIn.includes(nEx)) {
        clauses[i] = incoming;
        covered = true;
        break;
      }
      const mergedIds = tryMergeIdentifierClause(existing, incoming);
      if (mergedIds) {
        clauses[i] = mergedIds;
        covered = true;
        break;
      }
      if (similarity(existing, incoming) >= CLAUSE_COVER_THRESHOLD) {
        if (incoming.length > existing.length + 4) clauses[i] = incoming;
        covered = true;
        break;
      }
    }
    if (!covered) clauses.push(incoming);
  }
  return `${clauses.join('；')}。`;
}

function mergeTwo(a, b) {
  return a.length >= b.length ? mergeClauses(a, b) : mergeClauses(b, a);
}

export function dedupeLimitations(list) {
  let items = (Array.isArray(list) ? list : [])
    .filter((x) => typeof x === 'string' && x.trim() !== '')
    .map((x) => x.trim());
  let changed = true;
  while (changed) {
    changed = false;
    let best = null;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const score = similarity(items[i], items[j]);
        if (score >= THRESHOLD && (!best || score > best.score)) {
          best = { i, j, score };
        }
      }
    }
    if (!best) break;
    const merged = mergeTwo(items[best.i], items[best.j]);
    const next = [];
    for (let k = 0; k < items.length; k++) {
      if (k === best.i) next.push(merged);
      else if (k !== best.j) next.push(items[k]);
    }
    items = next;
    changed = true;
  }
  return items;
}
