// 研究档案增强内容：确定性内联 SVG 图表、验证摘要与证据来源表。
// 所有图表数值都来自本次 analysis 产物（真实 UCI student-mat.csv 的确定性统计结果），
// 不含随机数、外链、外部字体或运行时网络；demo_corpus 证据卡不进入真实数据图表。

import { CATEGORIES, CATEGORY_LABELS } from './evidence.js';

export const VERIFICATION_LEVEL = 'L0–L2';
export const VERIFICATION_LEVEL_LABEL = 'L0–L2 确定性校验 + 同环境回放';
export const VERIFICATION_LEVEL_NOTE = '未做 L3/L4（定义待负责人/外部资料确认）';

/** 验证级别表述按真实回放状态条件化：未回放/回放失败/不一致不得写成已同环境回放。 */
export function verificationLevelLabelFor(replay) {
  const status = replay && typeof replay === 'object' ? replay.status : undefined;
  if (status === 'consistent') return VERIFICATION_LEVEL_LABEL;
  if (status === 'inconsistent') return 'L0–L2 确定性校验（回放不一致）';
  if (status === 'failed') return 'L0–L2 确定性校验（回放失败）';
  return 'L0–L2 确定性校验（未回放）';
}

function fmt(value, digits = 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return value.toFixed(digits);
}

function compareText(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function stripUrls(text) {
  return String(text ?? '')
    .replace(/https?:\/\/(?:dx\.)?doi\.org\/(\S+)/gi, 'DOI: $1')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveProvenance(provenance, datasetProfile, analysis) {
  const sources = [provenance, datasetProfile?.provenance, analysis?.provenance].filter((p) => p && typeof p === 'object');
  const pick = (key) => {
    for (const p of sources) {
      if (typeof p[key] === 'string' && p[key].trim() !== '') return p[key];
    }
    return null;
  };
  const citation = pick('citation');
  const source = citation ? stripUrls(citation) : '来源未提供';
  return {
    source,
    citation,
    license: pick('license') ?? '未提供许可',
    datasetPath: pick('datasetPath'),
    datasetSha256: pick('datasetSha256') ?? pick('sha256')
  };
}

function licenseDisplay(license) {
  if (license === 'CC-BY-4.0') return 'CC-BY-4.0（CC BY 4.0）';
  return license;
}

function chartMeta({ id, title, kind, description, sampleSize, missingStrategy, prov }) {
  return {
    id,
    title,
    kind,
    description,
    category: 'real_public',
    dataCategory: 'real_public',
    n: sampleSize,
    sampleSize,
    missingStrategy: missingStrategy ?? 'pairwise_complete',
    source: prov.source,
    citation: prov.citation,
    license: prov.license,
    datasetPath: prov.datasetPath,
    datasetSha256: prov.datasetSha256
  };
}

function svgFooterLines({ sampleSize, mean, missingStrategy, prov }) {
  const sha = typeof prov.datasetSha256 === 'string' && prov.datasetSha256.length > 0
    ? `（SHA-256 前 12 位：${prov.datasetSha256.slice(0, 12)}）`
    : '';
  return [
    `样本量 n = ${sampleSize} · G3 均值 = ${fmt(mean, 2)} · 缺失处理：${missingStrategy ?? 'pairwise_complete'}`,
    `来源：${prov.source}`,
    `许可：${licenseDisplay(prov.license)} · 数据文件：${prov.datasetPath ?? '—'}${sha}`
  ];
}

function buildCorrelationChart({ analysis, prov }) {
  const correlations = analysis?.correlations;
  if (!correlations || typeof correlations !== 'object') return null;
  const rows = Object.entries(correlations)
    .filter(([, entry]) => entry && entry.status === 'ok' && typeof entry.r === 'number' && Number.isFinite(entry.r))
    .map(([feature, entry]) => ({
      feature,
      r: entry.r,
      n: entry.n,
      pValue: typeof entry.pValue === 'number' && Number.isFinite(entry.pValue) ? entry.pValue : null
    }))
    .sort((a, b) => {
      const diff = Math.abs(b.r) - Math.abs(a.r);
      if (diff !== 0) return diff;
      return compareText(a.feature, b.feature);
    });
  if (rows.length === 0) return null;

  const sampleSize = analysis?.summary?.n ?? analysis?.n ?? rows[0].n;
  const summaryMean = analysis?.summary?.mean;
  const missingStrategy = analysis?.missingStrategy ?? 'pairwise_complete';
  const width = 760;
  const rowH = 24;
  const top = 74;
  const left = 104;
  const right = 190;
  const plotW = width - left - right;
  const centerX = left + plotW / 2;
  const scale = plotW / 2;
  const plotBottom = top + rows.length * rowH;
  const height = plotBottom + 108;
  const title = `G3 与候选数值特征的 Pearson 相关（n = ${sampleSize}）`;
  const description = '横条长度表示 Pearson r（-1 到 1）；每条标注 r 与有效样本量 n；观察性关联，不代表因果。';
  const topRow = rows[0];
  const bottomRow = rows[rows.length - 1];
  const descText = `${description} 关键数据：最高相关 ${topRow.feature} r = ${fmt(topRow.r, 3)}（n = ${topRow.n}）；最低相关 ${bottomRow.feature} r = ${fmt(bottomRow.r, 3)}（n = ${bottomRow.n}）；G3 均值 = ${fmt(summaryMean, 2)}，n = ${sampleSize}。`;
  const parts = [];
  parts.push(`<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(title)}" font-family="sans-serif">`);
  parts.push(`<title>${escapeXml(title)}</title>`);
  parts.push(`<desc>${escapeXml(descText)}</desc>`);
  parts.push(`<text x="16" y="26" font-size="16" font-weight="600" fill="#0f172a">${escapeXml(title)}</text>`);
  parts.push(`<text x="16" y="46" font-size="12" fill="#475569">${escapeXml(description)}</text>`);

  // 轴线与刻度
  parts.push(`<line x1="${left}" y1="${top - 4}" x2="${left}" y2="${plotBottom}" stroke="#cbd5e1" stroke-width="1"/>`);
  parts.push(`<line x1="${centerX}" y1="${top - 4}" x2="${centerX}" y2="${plotBottom}" stroke="#94a3b8" stroke-width="1"/>`);
  for (const tick of [-1, -0.5, 0, 0.5, 1]) {
    const x = centerX + tick * scale;
    parts.push(`<line x1="${x.toFixed(1)}" y1="${plotBottom}" x2="${x.toFixed(1)}" y2="${plotBottom + 4}" stroke="#94a3b8" stroke-width="1"/>`);
    parts.push(`<text x="${x.toFixed(1)}" y="${plotBottom + 18}" font-size="12" text-anchor="middle" fill="#475569">${tick}</text>`);
  }
  parts.push(`<text x="${centerX.toFixed(1)}" y="${plotBottom + 34}" font-size="12" text-anchor="middle" fill="#475569">Pearson r（0 = 无线性相关；-1 / 1 = 完全负/正相关）</text>`);

  rows.forEach((row, index) => {
    const y = top + index * rowH + 16;
    const barY = top + index * rowH + 4;
    const barW = Math.abs(row.r) * scale;
    const barX = row.r >= 0 ? centerX : centerX - barW;
    const fill = row.r >= 0 ? '#2563eb' : '#b45309';
    parts.push(`<text x="${left - 8}" y="${y}" font-size="12" text-anchor="end" fill="#0f172a">${escapeXml(row.feature)}</text>`);
    parts.push(`<rect x="${barX.toFixed(1)}" y="${barY}" width="${barW.toFixed(1)}" height="14" fill="${fill}"/>`);
    parts.push(`<text x="${width - right + 10}" y="${y}" font-size="12" fill="#0f172a">r = ${fmt(row.r, 3)} · n=${row.n}</text>`);
  });

  const footer = svgFooterLines({ sampleSize, mean: summaryMean, missingStrategy, prov });
  const footerStart = plotBottom + 62;
  footer.forEach((line, index) => {
    parts.push(`<text x="16" y="${footerStart + index * 16}" font-size="12" fill="#475569">${escapeXml(line)}</text>`);
  });
  parts.push('</svg>');

  return {
    ...chartMeta({
      id: 'chart-correlations',
      title,
      kind: 'correlation_bar',
      description,
      sampleSize,
      missingStrategy,
      prov
    }),
    width,
    height,
    svg: parts.join(''),
    data: {
      target: analysis?.target ?? 'G3',
      summaryMean: typeof summaryMean === 'number' ? summaryMean : null,
      rows
    }
  };
}

function buildGroupChart({ analysis, prov }) {
  const groupComparisons = analysis?.groupComparisons;
  if (!groupComparisons || typeof groupComparisons !== 'object') return null;
  const rows = [];
  for (const variable of Object.keys(groupComparisons).sort(compareText)) {
    const entry = groupComparisons[variable];
    if (!entry || typeof entry !== 'object' || !entry.groups || typeof entry.groups !== 'object') continue;
    for (const group of Object.keys(entry.groups).sort(compareText)) {
      const data = entry.groups[group];
      if (!data || typeof data.mean !== 'number' || !Number.isFinite(data.mean)) continue;
      rows.push({
        variable,
        group,
        n: data.n,
        mean: data.mean,
        median: typeof data.median === 'number' && Number.isFinite(data.median) ? data.median : null
      });
    }
  }
  if (rows.length === 0) return null;

  const sampleSize = analysis?.summary?.n ?? analysis?.n ?? 0;
  const summaryMean = analysis?.summary?.mean;
  const missingStrategy = analysis?.missingStrategy ?? 'pairwise_complete';
  const maxMean = rows.reduce((acc, row) => Math.max(acc, row.mean), 0);
  const summaryMax = typeof analysis?.summary?.max === 'number' && Number.isFinite(analysis.summary.max) ? analysis.summary.max : 0;
  const axisMax = Math.max(maxMean, summaryMax) > 0 ? Math.max(maxMean, summaryMax) : 1;
  const width = 760;
  const rowH = 24;
  const top = 74;
  const left = 128;
  const right = 180;
  const plotW = width - left - right;
  const plotBottom = top + rows.length * rowH;
  const height = plotBottom + 108;
  const title = `G3 分组均值比较（n = ${sampleSize}）`;
  const description = `按分组变量比较 G3 均值；条形长度按 0–${fmt(axisMax, 0)} 分制；标注组内 n；观察性描述，不代表因果。`;
  const maxRow = rows.reduce((best, row) => (row.mean > best.mean ? row : best), rows[0]);
  const minRow = rows.reduce((best, row) => (row.mean < best.mean ? row : best), rows[0]);
  const descText = `${description} 关键数据：最高均值 = ${fmt(maxRow.mean, 2)}（${maxRow.variable}:${maxRow.group}，n = ${maxRow.n}）；最低均值 = ${fmt(minRow.mean, 2)}（${minRow.variable}:${minRow.group}，n = ${minRow.n}）；n = ${sampleSize}。`;
  const parts = [];
  parts.push(`<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(title)}" font-family="sans-serif">`);
  parts.push(`<title>${escapeXml(title)}</title>`);
  parts.push(`<desc>${escapeXml(descText)}</desc>`);
  parts.push(`<text x="16" y="26" font-size="16" font-weight="600" fill="#0f172a">${escapeXml(title)}</text>`);
  parts.push(`<text x="16" y="46" font-size="12" fill="#475569">${escapeXml(description)}</text>`);

  parts.push(`<line x1="${left}" y1="${top - 4}" x2="${left}" y2="${plotBottom}" stroke="#cbd5e1" stroke-width="1"/>`);
  for (const tick of [0, axisMax / 2, axisMax]) {
    const x = left + (tick / axisMax) * plotW;
    parts.push(`<line x1="${x.toFixed(1)}" y1="${plotBottom}" x2="${x.toFixed(1)}" y2="${plotBottom + 4}" stroke="#94a3b8" stroke-width="1"/>`);
    parts.push(`<text x="${x.toFixed(1)}" y="${plotBottom + 18}" font-size="12" text-anchor="middle" fill="#475569">${fmt(tick, tick % 1 === 0 ? 0 : 1)}</text>`);
  }
  parts.push(`<text x="${left + plotW / 2}" y="${plotBottom + 34}" font-size="12" text-anchor="middle" fill="#475569">G3 均值（0–${fmt(axisMax, 0)} 分制）</text>`);

  rows.forEach((row, index) => {
    const y = top + index * rowH + 16;
    const barY = top + index * rowH + 4;
    const barW = (row.mean / axisMax) * plotW;
    parts.push(`<text x="${left - 8}" y="${y}" font-size="12" text-anchor="end" fill="#0f172a">${escapeXml(`${row.variable}:${row.group}`)}</text>`);
    parts.push(`<rect x="${left}" y="${barY}" width="${barW.toFixed(1)}" height="14" fill="#0d9488"/>`);
    parts.push(`<text x="${width - right + 10}" y="${y}" font-size="12" fill="#0f172a">${fmt(row.mean, 2)} · n=${row.n}</text>`);
  });

  const footer = svgFooterLines({ sampleSize, mean: summaryMean, missingStrategy, prov });
  const footerStart = plotBottom + 62;
  footer.forEach((line, index) => {
    parts.push(`<text x="16" y="${footerStart + index * 16}" font-size="12" fill="#475569">${escapeXml(line)}</text>`);
  });
  parts.push('</svg>');

  return {
    ...chartMeta({
      id: 'chart-group-means',
      title,
      kind: 'group_mean_bar',
      description,
      sampleSize,
      missingStrategy,
      prov
    }),
    width,
    height,
    svg: parts.join(''),
    data: {
      target: analysis?.target ?? 'G3',
      axisMax,
      summaryMean: typeof summaryMean === 'number' ? summaryMean : null,
      rows
    }
  };
}

/**
 * 从本次 analysis / dataset_profile / provenance 生成确定性内联 SVG 图表。
 * 仅使用真实公开数据集统计产物；不读取 demo_corpus 证据卡。
 */
export function buildDossierCharts({ analysis, datasetProfile, provenance } = {}) {
  if (!analysis || typeof analysis !== 'object') return [];
  const prov = resolveProvenance(provenance, datasetProfile, analysis);
  const charts = [];
  const corr = buildCorrelationChart({ analysis, prov });
  if (corr) charts.push(corr);
  const group = buildGroupChart({ analysis, prov });
  if (group) charts.push(group);
  return charts;
}

/** 证据来源表：逐项来自实际证据卡，不补造缺失字段。 */
export function buildEvidenceSourceTable(evidenceCards = []) {
  const list = Array.isArray(evidenceCards) ? evidenceCards : [];
  return list.map((card) => ({
    id: card.id ?? null,
    title: card.title ?? null,
    authors: card.authors ?? null,
    year: card.year ?? null,
    category: card.category ?? null,
    categoryLabel: CATEGORY_LABELS[card.category] ?? card.category ?? null,
    source: card.source ?? null,
    quote: card.quote ?? null,
    sourceLocator: card.sourceLocator ?? null,
    sourceHash: card.sourceHash ?? null,
    sourceHashAlgorithm: card.sourceHashAlgorithm ?? null,
    sourceHashTarget: card.sourceHashTarget ?? null,
    quoteType: card.quoteType ?? null,
    license: card.license ?? null,
    relevance: card.relevance ?? null,
    limitations: card.limitations ?? null
  }));
}

function countBy(list, key) {
  const out = {};
  for (const item of Array.isArray(list) ? list : []) {
    const value = item && typeof item === 'object' ? item[key] : undefined;
    if (typeof value !== 'string' || value === '') continue;
    out[value] = (out[value] ?? 0) + 1;
  }
  return out;
}

function fixedCounts(keys, counts) {
  const out = {};
  for (const key of keys) out[key] = counts[key] ?? 0;
  return out;
}

/** 验证摘要：计数与校验状态均取自当前运行结果；不把 L3/L4 写成已做。 */
export function buildVerificationSummary({
  evidenceCards = [],
  claims = [],
  findings = [],
  decisions = [],
  reports = null
} = {}) {
  const evidenceList = Array.isArray(evidenceCards) ? evidenceCards : [];
  const claimList = Array.isArray(claims) ? claims : [];
  const findingList = Array.isArray(findings) ? findings : [];
  const decisionList = Array.isArray(decisions) ? decisions : [];

  const evidenceByCategory = fixedCounts(CATEGORIES, countBy(evidenceList, 'category'));
  const claimVerification = fixedCounts(
    ['supported', 'weak', 'needs_evidence', 'unsupported', 'contradicted', 'not_checked'],
    countBy(claimList, 'verification')
  );
  const findingStatus = countBy(findingList, 'status');
  const findingSeverity = countBy(findingList, 'severity');
  const decisionAction = countBy(decisionList, 'action');

  const replay = reports?.replay && typeof reports.replay === 'object'
    ? JSON.parse(JSON.stringify(reports.replay))
    : { status: 'not_checked', mode: 'not_executed', note: '未提供回放校验结果' };
  const replayStatusLabel = replay.status === 'consistent'
    ? '回放一致'
    : (replay.status === 'inconsistent' ? '回放不一致' : (replay.status === 'failed' ? '回放失败' : '未回放'));

  return {
    evidenceCount: evidenceList.length,
    evidenceByCategory,
    claimCount: claimList.length,
    claimVerification,
    findings: {
      total: findingList.length,
      open: findingStatus.open ?? 0,
      resolved: findingStatus.resolved ?? 0,
      overridden: findingStatus.overridden ?? 0,
      dismissedWithReason: findingStatus.dismissed_with_reason ?? 0,
      bySeverity: fixedCounts(['blocker', 'major', 'minor'], findingSeverity)
    },
    decisionsCount: decisionList.length,
    decisionsByAction: fixedCounts(['accept_fix', 'edit', 'override', 'request_more'], decisionAction),
    verificationLevel: VERIFICATION_LEVEL,
    verificationLevelLabel: verificationLevelLabelFor(replay),
    verificationLevelNote: VERIFICATION_LEVEL_NOTE,
    l3l4: 'not_done',
    checks: {
      session: reports?.session?.status ?? 'unknown',
      claims: reports?.claims?.status ?? 'unknown',
      provenance: reports?.provenance?.status ?? 'unknown',
      analysis: reports?.analysis?.status ?? 'unknown'
    },
    replay,
    replayStatus: replay.status,
    replayStatusLabel
  };
}
