// T-19B 快速画像增强（纯浏览器本地、确定性、零外部依赖）。
// - 从用户粘贴的 CSV 实算字段概览、描述统计、画像摘要与确定性内联 SVG 图表；
// - 生成可在浏览器内下载的画像报告 Markdown（不写存储、不联网、不调用模型、不进入 7 阶段）；
// - 图表与报告均标注样本量与字段；空/异常 CSV 给出明确状态，不伪造统计值。

import { parseCsv } from '../harness/csv.js';
import { coerceNumber, describeNumeric } from '../harness/stats.js';

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmt(value, digits = 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return value.toFixed(digits);
}

function compareText(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === '';
}

function baseChartMeta({ id, title, kind, description, sampleSize, fields }) {
  return {
    id,
    title,
    kind,
    description,
    category: 'user_provided',
    dataCategory: 'user_provided',
    n: sampleSize,
    sampleSize,
    fields: fields.slice(),
    source: '用户本地 CSV（user_provided）',
    license: '用户提供（未指定许可）',
    missingStrategy: 'available_case'
  };
}

function buildMeansChart(stats, rowCount) {
  const rows = (Array.isArray(stats) ? stats : [])
    .filter((s) => s && s.n > 0 && typeof s.mean === 'number' && Number.isFinite(s.mean))
    .map((s) => ({ feature: s.variable, mean: s.mean, n: s.n, missing: s.missing }));
  if (rows.length === 0) return null;
  const fields = rows.map((r) => r.feature);
  const width = 760;
  const rowH = 24;
  const top = 74;
  const left = 120;
  const right = 230;
  const plotW = width - left - right;
  const plotBottom = top + rows.length * rowH;
  const height = plotBottom + 96;
  const title = `数值字段均值（样本行 n = ${rowCount}）`;
  const description = `按用户 CSV 可用样本计算数值字段均值；字段：${fields.join('、')}；缺失值不填补；观察性描述，不代表因果。`;
  const values = rows.map((r) => r.mean);
  let lo = Math.min(0, ...values);
  let hi = Math.max(0, ...values);
  if (hi === lo) hi = lo + 1;
  const span = hi - lo;
  const xOf = (value) => left + ((value - lo) / span) * plotW;
  const zeroX = xOf(0);
  const parts = [];
  parts.push(`<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(title)}" font-family="sans-serif">`);
  parts.push(`<title>${escapeXml(title)}</title>`);
  parts.push(`<desc>${escapeXml(description)}</desc>`);
  parts.push(`<text x="16" y="26" font-size="16" font-weight="600" fill="#0f172a">${escapeXml(title)}</text>`);
  parts.push(`<text x="16" y="46" font-size="12" fill="#475569">${escapeXml(description)}</text>`);
  parts.push(`<line x1="${zeroX.toFixed(1)}" y1="${top - 4}" x2="${zeroX.toFixed(1)}" y2="${plotBottom}" stroke="#94a3b8" stroke-width="1"/>`);
  for (const tick of [lo, (lo + hi) / 2, hi]) {
    const x = xOf(tick);
    parts.push(`<line x1="${x.toFixed(1)}" y1="${plotBottom}" x2="${x.toFixed(1)}" y2="${plotBottom + 4}" stroke="#94a3b8" stroke-width="1"/>`);
    parts.push(`<text x="${x.toFixed(1)}" y="${plotBottom + 18}" font-size="12" text-anchor="middle" fill="#475569">${fmt(tick, 1)}</text>`);
  }
  parts.push(`<text x="${left + plotW / 2}" y="${plotBottom + 34}" font-size="12" text-anchor="middle" fill="#475569">均值（按可用样本 n 计算；缺失不填补）</text>`);
  rows.forEach((row, index) => {
    const y = top + index * rowH + 16;
    const barY = top + index * rowH + 4;
    const x1 = xOf(Math.min(0, row.mean));
    const x2 = xOf(Math.max(0, row.mean));
    parts.push(`<text x="${left - 8}" y="${y}" font-size="12" text-anchor="end" fill="#0f172a">${escapeXml(row.feature)}</text>`);
    parts.push(`<rect x="${x1.toFixed(1)}" y="${barY}" width="${Math.max(0, x2 - x1).toFixed(1)}" height="14" fill="#0d9488"/>`);
    parts.push(`<text x="${width - right + 10}" y="${y}" font-size="12" fill="#0f172a">${fmt(row.mean, 2)} · n=${row.n} · 缺失 ${row.missing}</text>`);
  });
  const footer = [
    `样本行数 n = ${rowCount} · 字段：${fields.join('、')} · 缺失值不填补（按可用样本 n 计算）`,
    `来源：用户本地 CSV（user_provided） · 浏览器内确定性计算，不上传、不联网`
  ];
  footer.forEach((line, index) => {
    parts.push(`<text x="16" y="${plotBottom + 56 + index * 16}" font-size="12" fill="#475569">${escapeXml(line)}</text>`);
  });
  parts.push('</svg>');
  return {
    ...baseChartMeta({ id: 'chart-profile-means', title, kind: 'profile_means_bar', description, sampleSize: rowCount, fields }),
    width,
    height,
    svg: parts.join(''),
    data: { rows }
  };
}

function buildCoverageChart(columnInfos, rowCount, columnCount) {
  if (!Array.isArray(columnInfos) || columnInfos.length === 0) return null;
  const allRows = columnInfos.map((c) => ({
    field: c.name,
    type: c.type,
    valid: c.validCount,
    missing: c.missingCount,
    total: rowCount
  })).sort((a, b) => {
    if (b.missing !== a.missing) return b.missing - a.missing;
    return compareText(a.field, b.field);
  });
  const shown = allRows.slice(0, 12);
  const fields = shown.map((r) => r.field);
  const width = 760;
  const rowH = 24;
  const top = 74;
  const left = 140;
  const right = 240;
  const plotW = width - left - right;
  const plotBottom = top + shown.length * rowH;
  const height = plotBottom + 96;
  const title = `字段有效样本覆盖（n = ${rowCount} 行）`;
  const truncated = allRows.length > shown.length ? `；共 ${columnCount} 个字段，展示缺失最多的前 ${shown.length} 个` : '';
  const description = `按用户 CSV 实际统计各字段非缺失有效值数量与缺失数量；字段：${fields.join('、')}${truncated}；缺失值不填补。`;
  const parts = [];
  parts.push(`<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(title)}" font-family="sans-serif">`);
  parts.push(`<title>${escapeXml(title)}</title>`);
  parts.push(`<desc>${escapeXml(description)}</desc>`);
  parts.push(`<text x="16" y="26" font-size="16" font-weight="600" fill="#0f172a">${escapeXml(title)}</text>`);
  parts.push(`<text x="16" y="46" font-size="12" fill="#475569">${escapeXml(description)}</text>`);
  parts.push(`<line x1="${left}" y1="${top - 4}" x2="${left}" y2="${plotBottom}" stroke="#cbd5e1" stroke-width="1"/>`);
  shown.forEach((row, index) => {
    const y = top + index * rowH + 16;
    const barY = top + index * rowH + 4;
    const ratio = row.total > 0 ? row.valid / row.total : 0;
    const barW = Math.max(0, ratio) * plotW;
    parts.push(`<text x="${left - 8}" y="${y}" font-size="12" text-anchor="end" fill="#0f172a">${escapeXml(row.field)}</text>`);
    parts.push(`<rect x="${left}" y="${barY}" width="${barW.toFixed(1)}" height="14" fill="#2563eb"/>`);
    parts.push(`<text x="${width - right + 10}" y="${y}" font-size="12" fill="#0f172a">${row.valid}/${row.total} · 缺失 ${row.missing}</text>`);
  });
  const footer = [
    `样本行数 n = ${rowCount} · 列数 ${columnCount} · 展示字段：${fields.join('、')}${truncated}`,
    `来源：用户本地 CSV（user_provided） · 浏览器内确定性计算，不上传、不联网`
  ];
  footer.forEach((line, index) => {
    parts.push(`<text x="16" y="${plotBottom + 56 + index * 16}" font-size="12" fill="#475569">${escapeXml(line)}</text>`);
  });
  parts.push('</svg>');
  return {
    ...baseChartMeta({ id: 'chart-profile-coverage', title, kind: 'profile_coverage_bar', description, sampleSize: rowCount, fields }),
    width,
    height,
    svg: parts.join(''),
    data: { rows: shown, totalColumns: columnCount }
  };
}

function mdCell(value) {
  return String(value == null ? '' : value).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
}

function mdUserText(value) {
  return String(value == null ? '' : value)
    .replace(/\r?\n/g, ' ')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .trim();
}

export function buildReportMarkdown(profile, question) {
  const p = profile && typeof profile === 'object' ? profile : {};
  const summary = p.summary || {};
  const columns = Array.isArray(p.columns) ? p.columns : [];
  const stats = Array.isArray(p.stats) ? p.stats : [];
  const charts = Array.isArray(p.charts) ? p.charts : [];
  const q = question == null ? '' : mdUserText(question);
  const lines = [];
  lines.push('# 本地数据画像报告');
  lines.push('');
  lines.push('> 用户材料（user_provided） · 浏览器内本地生成 · 0 模型调用');
  lines.push('');
  lines.push(`- 研究问题：${q || '（未填写，仅本地 CSV 数据）'}`);
  lines.push(`- 数据规模：${p.rowCount ?? summary.rowCount ?? 0} 行 × ${p.columnCount ?? summary.columnCount ?? 0} 列`);
  lines.push(`- 画像状态：${p.status || '—'} — ${mdCell(p.statusText || '')}`);
  lines.push('- 生成方式：浏览器内确定性计算，不上传、不联网、不写入浏览器存储；不进入 7 阶段，不生成证据卡、引用或审稿发现。');
  lines.push('');
  lines.push('## 1. 摘要');
  lines.push('');
  lines.push(`- 数值列：${summary.numericColumnCount ?? 0} 个；分类列：${summary.categoricalColumnCount ?? 0} 个；缺失合计：${summary.missingTotal ?? 0}；完整行：${summary.completeRows ?? 0}/${summary.rowCount ?? 0}`);
  lines.push('- 缺失策略：空值/非数值按缺失计数、不填补；数值统计按可用样本计算并报告 n。');
  lines.push('');
  lines.push('## 2. 字段概览');
  lines.push('');
  lines.push('| 列名 | 类型 | 缺失数 | 唯一值数 | 有效数 |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const c of columns) {
    lines.push(`| ${mdCell(c.name)} | ${mdCell(c.type)} | ${c.missingCount ?? '—'} | ${c.uniqueCount ?? '—'} | ${c.validCount ?? '—'} |`);
  }
  lines.push('');
  lines.push('## 3. 描述统计');
  lines.push('');
  if (stats.length > 0) {
    lines.push('| 数值列 | n | 缺失 | 均值 | 中位数 | 样本标准差 | 最小 | 最大 |');
    lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const s of stats) {
      lines.push(`| ${mdCell(s.variable)} | ${s.n} | ${s.missing} | ${fmt(s.mean)} | ${fmt(s.median)} | ${fmt(s.stdev)} | ${fmt(s.min)} | ${fmt(s.max)} |`);
    }
  } else {
    lines.push(`- 无可计算描述统计的数值列（${mdCell(p.statusText || '未检测到可计算数值的数值列')}）。`);
  }
  lines.push('');
  lines.push('## 4. 确定性内联 SVG 图表');
  lines.push('');
  if (charts.length === 0) {
    lines.push('- 本次未生成图表。');
  } else {
    for (const chart of charts) {
      lines.push(`### ${mdCell(chart.title)}`);
      lines.push('');
      lines.push(`- 样本量：n = ${chart.sampleSize}；字段：${(chart.fields || []).join('、')}；数据类别：${chart.dataCategory}`);
      lines.push(`- 描述：${mdCell(chart.description)}`);
      lines.push('');
      lines.push(chart.svg);
      lines.push('');
    }
  }
  lines.push('## 5. 边界与限制');
  lines.push('');
  lines.push('- 以上仅为本地数据画像与描述统计，不构成证据链研究，也不包含证据卡、引用、审稿或 7 阶段。');
  lines.push('- 相关不等于因果；缺失值不填补；样本量不足时不伪造统计值；观察性描述不推断因果。');
  lines.push('- 报告由浏览器在本地内存中生成，未上传、未写入浏览器存储、未调用模型。');
  lines.push('');
  return lines.join('\n');
}

/**
 * 从用户 CSV 生成快速画像（纯本地、确定性）。
 * @param {string} csvText
 */
export function buildQuickProfile(csvText, question) {
  if (typeof csvText !== 'string' || csvText.trim() === '') {
    return { ok: false, status: 'empty', error: 'CSV 内容为空；请先粘贴 CSV（第一行表头，逗号或分号分隔）。' };
  }
  let table;
  try {
    table = parseCsv(csvText, { delimiter: 'auto', hasHeader: true });
  } catch (err) {
    return { ok: false, status: 'invalid', error: `CSV 解析失败：${err && err.message ? err.message : String(err)}` };
  }
  if (!table.columns.length || table.rowCount === 0) {
    return { ok: false, status: 'no_rows', error: 'CSV 没有可解析的数据行或表头；请检查格式。' };
  }
  const rawColumns = table.columns.map((name) => {
    const values = table.rows.map((row) => row[name]);
    const nonMissing = values.filter((v) => !isBlank(v));
    const numeric = nonMissing.length > 0 && nonMissing.every((v) => coerceNumber(v) !== null);
    const missingCount = numeric
      ? values.filter((v) => coerceNumber(v) === null).length
      : values.filter((v) => isBlank(v)).length;
    const validCount = table.rowCount - missingCount;
    return {
      name,
      type: numeric ? 'numeric' : 'categorical',
      numeric,
      missingCount,
      validCount,
      uniqueCount: new Set(nonMissing.map((v) => String(v))).size,
      values
    };
  });
  const columns = rawColumns.map(({ name, type, missingCount, uniqueCount, validCount }) => ({
    name, type, missingCount, uniqueCount, validCount
  }));
  const stats = rawColumns.filter((c) => c.numeric).slice(0, 8).map((c) => describeNumeric(c.values, { label: c.name }));
  const numericColumnCount = rawColumns.filter((c) => c.numeric).length;
  const categoricalColumnCount = rawColumns.length - numericColumnCount;
  const missingTotal = rawColumns.reduce((acc, c) => acc + c.missingCount, 0);
  let completeRows = 0;
  for (const row of table.rows) {
    let complete = true;
    for (const c of rawColumns) {
      const value = row[c.name];
      if (c.numeric ? coerceNumber(value) === null : isBlank(value)) { complete = false; break; }
    }
    if (complete) completeRows += 1;
  }
  const summary = {
    rowCount: table.rowCount,
    columnCount: table.columnCount,
    numericColumnCount,
    categoricalColumnCount,
    missingTotal,
    completeRows
  };
  const numericWithData = stats.filter((s) => s.n > 0);
  let status = 'ok';
  let statusText = '';
  if (numericColumnCount === 0) {
    status = 'no_numeric';
    statusText = `未检测到可计算数值的数值列：已解析 ${table.rowCount} 行 × ${table.columnCount} 列，缺失合计 ${missingTotal}；仅展示字段概览与缺失情况，不计算均值或相关。`;
  } else if (numericWithData.length === 0) {
    status = 'numeric_no_values';
    statusText = `数值列全部缺失或无法解析：已解析 ${table.rowCount} 行 × ${table.columnCount} 列，缺失合计 ${missingTotal}；不计算均值，不伪造统计值。`;
  } else if (table.rowCount < 2) {
    status = 'insufficient_n';
    statusText = `有效样本不足（仅 ${table.rowCount} 行）：不计算样本标准差与相关，不伪造数值；已解析 ${table.rowCount} 行 × ${table.columnCount} 列。`;
  } else {
    statusText = `已从 ${table.rowCount} 行 × ${table.columnCount} 列计算画像：数值列 ${numericColumnCount} 个，分类列 ${categoricalColumnCount} 个，缺失合计 ${missingTotal}，完整行 ${completeRows}/${table.rowCount}。`;
  }
  const charts = [];
  const means = buildMeansChart(stats, table.rowCount);
  if (means) charts.push(means);
  const coverage = buildCoverageChart(rawColumns.map((c) => ({
    name: c.name, type: c.type, missingCount: c.missingCount, validCount: c.validCount
  })), table.rowCount, table.columnCount);
  if (coverage) charts.push(coverage);
  const result = {
    ok: true,
    rowCount: table.rowCount,
    columnCount: table.columnCount,
    columns,
    stats,
    summary,
    status,
    statusText,
    charts
  };
  result.reportMarkdown = buildReportMarkdown(result, question);
  return result;
}

function renderChart(chart, index) {
  const item = chart && typeof chart === 'object' ? chart : {};
  const title = typeof item.title === 'string' && item.title.trim() !== '' ? item.title : `图表 ${index + 1}`;
  const svg = typeof item.svg === 'string' && /^\s*<svg[\s>]/i.test(item.svg) ? item.svg : '';
  const fields = Array.isArray(item.fields) ? item.fields : [];
  const sample = item.sampleSize != null ? item.sampleSize : item.n;
  const meta = `样本量 n=${sample == null ? '—' : sample} · 数据类别 ${item.dataCategory || 'user_provided'} · 字段 ${fields.join('、') || '—'}`;
  const origin = `来源：${item.source || '用户本地 CSV（user_provided）'} · 许可：${item.license || '用户提供（未指定许可）'}`;
  return `<figure class="dossier-chart" role="group" aria-label="${esc(`图表：${title}`)}">` +
    `<figcaption class="dossier-chart-cap"><strong>${esc(title)}</strong>` +
    `<span class="dp-meta">${esc(meta)}</span>` +
    `<span class="dp-meta">${esc(origin)}</span></figcaption>` +
    (svg
      ? `<div class="dossier-chart-scroll" tabindex="0" role="region" aria-label="${esc(`图表 ${title}（内联 SVG，可滚动查看）`)}">${svg}</div>`
      : '<p class="dp-empty">该图表未提供内联 SVG。</p>') +
    (item.description ? `<p class="dp-desc">${esc(item.description)}</p>` : '') +
    `</figure>`;
}

/**
 * 渲染快速画像增强区 HTML（摘要 + 确定性图表 + 导出画像报告按钮）。
 * @param {{summary?: object, status?: string, statusText?: string, charts?: unknown[]}} profile
 */
export function renderQuickProfileExtrasHTML(profile) {
  const p = profile && typeof profile === 'object' ? profile : {};
  const summary = p.summary && typeof p.summary === 'object' ? p.summary : {};
  const charts = Array.isArray(p.charts) ? p.charts : [];
  const rowCount = summary.rowCount != null ? summary.rowCount : '—';
  const item = (key, value) => `<div class="dp-item"><div class="dp-k">${esc(key)}</div><div class="dp-v">${esc(value)}</div></div>`;
  const chartHtml = charts.length
    ? charts.map((chart, index) => renderChart(chart, index)).join('')
    : '<p class="dp-empty">本次画像未生成图表（未检测到可计算数值的数值列）。</p>';
  return `<div class="quick-profile-extras" aria-label="画像增强（确定性图表、摘要与可导出报告）">` +
    `<p class="qp-status" role="status"><strong>画像状态：</strong>${esc(p.statusText || '—')}</p>` +
    `<div class="dp-grid" role="group" aria-label="画像摘要">` +
    item('样本行数', rowCount) +
    item('字段数', summary.columnCount != null ? summary.columnCount : '—') +
    item('数值列 / 分类列', `${summary.numericColumnCount != null ? summary.numericColumnCount : '—'} / ${summary.categoricalColumnCount != null ? summary.categoricalColumnCount : '—'}`) +
    item('缺失合计', summary.missingTotal != null ? summary.missingTotal : '—') +
    item('完整行', `${summary.completeRows != null ? summary.completeRows : '—'}/${rowCount}`) +
    `</div>` +
    `<h4 class="dp-section-title">画像图表（确定性内联 SVG，${charts.length} 幅）</h4>` +
    `<div class="quick-profile-charts" role="group" aria-label="画像图表">${chartHtml}</div>` +
    `<div class="qp-actions">` +
    `<button type="button" class="btn sm" data-profile-download="quick-profile-report.md" aria-label="导出画像报告（Markdown，浏览器内生成）">导出画像报告（Markdown）</button>` +
    `<span class="hint">报告在浏览器内生成，不写入浏览器存储、不联网；仅本地数据画像，不进入 7 阶段。</span>` +
    `</div></div>`;
}
