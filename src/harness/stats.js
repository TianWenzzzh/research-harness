// 确定性描述统计、Pearson 相关（含双侧 p 值）与分组均值。
// 约定：
// - 所有统计结果必须携带 n 与缺失值处理说明；
// - 数值缺失/非数值不填补，相关按 pairwise_complete 逐对剔除并记录 missingPairs；
// - 相关系数只表示关联，产物中固定附带“不代表因果”说明；
// - n 不足（无法计算方差/相关系数）返回 status + null，不伪造数值。

const MISSING_STRINGS = new Set(['', '?', 'na', 'n/a', 'null', 'nan']);

export function coerceNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === '') return null;
  if (MISSING_STRINGS.has(trimmed.toLowerCase())) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function isMissingValue(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' || MISSING_STRINGS.has(trimmed.toLowerCase());
  }
  if (typeof value === 'number') return !Number.isFinite(value);
  return false;
}

function normalizeZero(value) {
  return Object.is(value, -0) ? 0 : value;
}

function medianOfSorted(sorted) {
  const n = sorted.length;
  if (n === 0) return null;
  if (n % 2 === 1) return sorted[(n - 1) / 2];
  return (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
}

export function describeNumeric(values, options = {}) {
  if (!Array.isArray(values)) throw new TypeError('describeNumeric: values 必须是数组');
  const label = options.label ?? 'value';
  const total = values.length;
  const nums = [];
  for (const value of values) {
    const num = coerceNumber(value);
    if (num !== null) nums.push(num);
  }
  const n = nums.length;
  const missing = total - n;
  const base = {
    label,
    variable: label,
    n,
    missing,
    total,
    mean: null,
    median: null,
    stdev: null,
    min: null,
    max: null,
    status: 'insufficient_n',
    missingStrategy: options.missingStrategy ?? 'available_case',
    missingNote: options.missingNote ?? '空值/非数值不计入 n；不填补；按可用样本计算并报告缺失数'
  };
  if (n === 0) return base;
  let sum = 0;
  for (const v of nums) sum += v;
  const mean = sum / n;
  const sorted = [...nums].sort((a, b) => a - b);
  let stdev = null;
  if (n > 1) {
    let sq = 0;
    for (const v of nums) sq += (v - mean) ** 2;
    stdev = Math.sqrt(sq / (n - 1));
  }
  return {
    ...base,
    mean: normalizeZero(mean),
    median: normalizeZero(medianOfSorted(sorted)),
    stdev: stdev === null ? null : normalizeZero(stdev),
    min: sorted[0],
    max: sorted[n - 1],
    status: 'ok'
  };
}

// ---- 不完全 Beta 函数（用于 t 分布双侧 p 值）----

const LANCZOS = [
  676.5203681218851,
  -1259.1392167224028,
  771.32342877765313,
  -176.61502916214059,
  12.507343278686905,
  -0.13857109526572012,
  9.9843695780195716e-6,
  1.5056327351493116e-7
];

function logGamma(x) {
  if (x < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  }
  const z = x - 1;
  let a = 0.99999999999980993;
  const t = z + 7.5;
  for (let i = 0; i < LANCZOS.length; i++) a += LANCZOS[i] / (z + i + 1);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

function betaContinuedFraction(a, b, x) {
  const MAX_ITER = 200;
  const EPS = 3e-14;
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAX_ITER; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function regularizedIncompleteBeta(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaContinuedFraction(a, b, x)) / a;
  }
  return 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b;
}

function twoSidedPValueFromR(r, n) {
  if (n < 3) return null;
  if (r === 0) return 1;
  const df = n - 2;
  const oneMinusR2 = 1 - r * r;
  if (oneMinusR2 <= 0) return 0;
  const t = Math.abs(r) * Math.sqrt(df / oneMinusR2);
  if (!Number.isFinite(t)) return 0;
  const x = df / (df + t * t);
  const p = regularizedIncompleteBeta(df / 2, 0.5, x);
  return Math.min(1, Math.max(0, p));
}

export function pearsonCorrelation(xs, ys, options = {}) {
  if (!Array.isArray(xs) || !Array.isArray(ys)) throw new TypeError('pearsonCorrelation: xs/ys 必须是数组');
  if (xs.length !== ys.length) throw new RangeError('pearsonCorrelation: xs 与 ys 长度必须一致');
  const total = xs.length;
  const pairs = [];
  for (let i = 0; i < total; i++) {
    const x = coerceNumber(xs[i]);
    const y = coerceNumber(ys[i]);
    if (x !== null && y !== null) pairs.push([x, y]);
  }
  const n = pairs.length;
  const missingPairs = total - n;
  const base = {
    method: 'pearson',
    xLabel: options.xLabel ?? 'x',
    yLabel: options.yLabel ?? 'y',
    n,
    missingPairs,
    total,
    missingStrategy: options.missingStrategy ?? 'pairwise_complete',
    missingNote: options.missingNote ?? '逐对剔除空值/非数值，不填补；报告有效成对样本量 n 与缺失对数 missingPairs',
    r: null,
    pValue: null,
    status: 'insufficient_n',
    interpretation: '观察性关联，不代表因果'
  };
  if (n < 2) return base;
  let sumX = 0;
  let sumY = 0;
  for (const [x, y] of pairs) {
    sumX += x;
    sumY += y;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const [x, y] of pairs) {
    const dx = x - meanX;
    const dy = y - meanY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  if (sxx === 0 || syy === 0) {
    return { ...base, status: 'constant_variance' };
  }
  let r = sxy / Math.sqrt(sxx * syy);
  if (r > 1) r = 1;
  if (r < -1) r = -1;
  if (Math.abs(r) < 1e-15) r = 0;
  const pValue = twoSidedPValueFromR(r, n);
  return {
    ...base,
    r: normalizeZero(r),
    pValue: pValue === null ? null : normalizeZero(pValue),
    status: 'ok'
  };
}

export function groupMeans(rows, groupKey, valueKey, options = {}) {
  if (!Array.isArray(rows)) throw new TypeError('groupMeans: rows 必须是数组');
  if (typeof groupKey !== 'string' || typeof valueKey !== 'string') {
    throw new TypeError('groupMeans: groupKey/valueKey 必须是字符串');
  }
  const buckets = new Map();
  let excludedRows = 0;
  for (const row of rows) {
    const rawGroup = row?.[groupKey];
    if (isMissingValue(rawGroup)) {
      excludedRows += 1;
      continue;
    }
    const groupName = String(rawGroup);
    if (!buckets.has(groupName)) buckets.set(groupName, []);
    buckets.get(groupName).push(row?.[valueKey]);
  }
  const groupNames = [...buckets.keys()].sort();
  const groups = {};
  for (const name of groupNames) {
    const values = buckets.get(name);
    const desc = describeNumeric(values, {
      label: valueKey,
      missingStrategy: options.missingStrategy ?? 'exclude_missing_pairwise',
      missingNote: options.missingNote ?? '组内空值/非数值不计入 n，不填补'
    });
    groups[name] = {
      n: desc.n,
      missing: desc.missing,
      mean: desc.mean,
      median: desc.median,
      stdev: desc.stdev,
      min: desc.min,
      max: desc.max,
      status: desc.status
    };
  }
  return {
    variable: groupKey,
    value: valueKey,
    totalRows: rows.length,
    excludedRows,
    missingStrategy: options.missingStrategy ?? 'exclude_missing_pairwise',
    missingNote: options.missingNote ?? '分组键为空的整行不进入任何分组（excludedRows）；组内空值不计入 n，不填补',
    groups
  };
}

/**
 * 对行表执行目标变量的描述统计、候选数值特征 Pearson 相关与分组均值比较。
 * 返回值恒带 n / missingStrategy / missingNote / causalInference: false。
 */
export function analyzeTable(rows, { target, numericFeatures = [], groupVariables = [], missingNote } = {}) {
  if (!Array.isArray(rows)) throw new TypeError('analyzeTable: rows 必须是数组');
  if (typeof target !== 'string' || target.trim() === '') throw new TypeError('analyzeTable: target 必须是非空字符串');
  if (!Array.isArray(numericFeatures) || !Array.isArray(groupVariables)) {
    throw new TypeError('analyzeTable: numericFeatures/groupVariables 必须是数组');
  }
  const totalRows = rows.length;
  const note = missingNote ?? '相关按逐对剔除空值/非数值（pairwise_complete），不填补；每个结果报告有效 n 与缺失对数';
  const summary = describeNumeric(rows.map((row) => row?.[target]), {
    label: target,
    missingStrategy: 'available_case',
    missingNote: '目标变量空值/非数值不计入 n；不填补'
  });
  const targetValues = rows.map((row) => row?.[target]);
  const correlations = {};
  for (const feature of numericFeatures) {
    const featureValues = rows.map((row) => row?.[feature]);
    const result = pearsonCorrelation(featureValues, targetValues, {
      xLabel: feature,
      yLabel: target,
      missingStrategy: 'pairwise_complete',
      missingNote: '逐对剔除空值/非数值，不填补；报告有效成对样本量 n 与缺失对数 missingPairs'
    });
    correlations[feature] = { feature, target, ...result };
  }
  const groupComparisons = {};
  for (const variable of groupVariables) {
    groupComparisons[variable] = groupMeans(rows, variable, target);
  }
  return {
    n: totalRows,
    target,
    missingStrategy: 'pairwise_complete',
    missingNote: note,
    causalInference: false,
    summary,
    correlations,
    groupComparisons
  };
}
