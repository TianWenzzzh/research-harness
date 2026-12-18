// T-19A 应用内研究档案预览渲染（工作台 / 导出弹窗共用）。
// 只消费传入的 charts / verificationSummary / evidenceSources 运行真值；不硬编码演示数字，
// 不写浏览器存储、不联网、不引入外部字体或外链；所有文本均做 HTML 转义。
// 内联 SVG 字符串来自确定性运行时产物，仅接受以 <svg 开头的内联标记。

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function textOrDash(value) {
  return value == null || value === '' ? '—' : String(value);
}

function countsText(map, labels) {
  if (!map || typeof map !== 'object') return '—';
  const entries = Object.entries(map);
  if (entries.length === 0) return '—';
  return entries.map(([key, value]) => `${labels && labels[key] ? labels[key] : key} ${value}`).join(' · ');
}

function chartFields(chart) {
  const out = [];
  const push = (value) => {
    if (typeof value === 'string' && value.trim() !== '' && !out.includes(value)) out.push(value);
  };
  if (!chart || typeof chart !== 'object') return out;
  if (Array.isArray(chart.fields)) chart.fields.forEach(push);
  const data = chart.data;
  if (data && typeof data === 'object') {
    if (data.target != null) push(String(data.target));
    if (Array.isArray(data.fields)) data.fields.forEach(push);
    if (Array.isArray(data.rows)) {
      data.rows.forEach((row) => {
        if (row && typeof row === 'object') {
          push(row.feature);
          push(row.variable);
        }
      });
    }
  }
  return out;
}

function chartHTML(chart, index) {
  const item = chart && typeof chart === 'object' ? chart : {};
  const title = typeof item.title === 'string' && item.title.trim() !== '' ? item.title : `图表 ${index + 1}`;
  const svg = typeof item.svg === 'string' && /^\s*<svg[\s>]/i.test(item.svg) ? item.svg : '';
  const fields = chartFields(item);
  const sample = item.sampleSize != null ? item.sampleSize : item.n;
  const category = item.dataCategory || item.category || '—';
  const meta1 = `样本量 n=${textOrDash(sample)} · 数据类别 ${textOrDash(category)}` +
    (fields.length ? ` · 字段 ${fields.join('、')}` : '');
  const meta2 = `来源：${textOrDash(item.source)} · 许可：${textOrDash(item.license)}`;
  return `<figure class="dossier-chart" role="group" aria-label="${esc(`图表：${title}`)}">` +
    `<figcaption class="dossier-chart-cap"><strong>${esc(title)}</strong>` +
    `<span class="dp-meta">${esc(meta1)}</span>` +
    `<span class="dp-meta">${esc(meta2)}</span></figcaption>` +
    (svg
      ? `<div class="dossier-chart-scroll" tabindex="0" role="region" aria-label="${esc(`图表 ${title}（内联 SVG，可滚动查看）`)}">${svg}</div>`
      : '<p class="dp-empty">该图表未提供内联 SVG。</p>') +
    (item.description ? `<p class="dp-desc">${esc(item.description)}</p>` : '') +
    `</figure>`;
}

function chartsSection(charts, idPrefix) {
  const list = Array.isArray(charts) ? charts : [];
  const body = list.length
    ? list.map((chart, index) => chartHTML(chart, index)).join('')
    : '<p class="dp-empty">本次运行未生成图表（charts 为空）。</p>';
  return `<section class="dp-section" aria-labelledby="${idPrefix}-charts-title">` +
    `<h4 class="dp-section-title" id="${idPrefix}-charts-title">数据图表（确定性内联 SVG，${list.length} 幅）</h4>` +
    body + `</section>`;
}

function verificationSection(summary, idPrefix) {
  if (!summary || typeof summary !== 'object') {
    return `<section class="dp-section" aria-labelledby="${idPrefix}-verification-title">` +
      `<h4 class="dp-section-title" id="${idPrefix}-verification-title">验证摘要</h4>` +
      `<p class="dp-empty">本次运行未提供验证摘要。</p></section>`;
  }
  const vs = summary;
  const findings = vs.findings && typeof vs.findings === 'object' ? vs.findings : {};
  const severity = countsText(findings.bySeverity, { blocker: 'blocker', major: 'major', minor: 'minor' });
  const claims = countsText(vs.claimVerification);
  const evidenceCats = countsText(vs.evidenceByCategory);
  const decisions = countsText(vs.decisionsByAction);
  const checks = vs.checks && typeof vs.checks === 'object'
    ? Object.entries(vs.checks).map(([key, value]) => `${key}: ${value}`).join(' · ')
    : '—';
  const replay = vs.replay && typeof vs.replay === 'object' ? vs.replay : {};
  const replayStatus = vs.replayStatus || replay.status || '—';
  const replayLabel = vs.replayStatusLabel || replayStatus;
  const replayMeta = [replayStatus && replayStatus !== '—' ? `status ${replayStatus}` : '',
    replay.mode ? `mode ${replay.mode}` : '',
    replay.comparedArtifacts != null ? `产物 ${replay.comparedArtifacts}` : '',
    replay.comparedEvents != null ? `事件 ${replay.comparedEvents}` : ''].filter(Boolean).join(' · ');
  const item = (key, value, sub) => `<div class="dp-item"><div class="dp-k">${esc(key)}</div>` +
    `<div class="dp-v">${esc(value)}</div>${sub ? `<div class="dp-sub">${esc(sub)}</div>` : ''}</div>`;
  const level = textOrDash(vs.verificationLevel);
  const noteParts = [
    vs.verificationLevelLabel ? String(vs.verificationLevelLabel) : '',
    vs.verificationLevelNote ? String(vs.verificationLevelNote) : '',
    vs.l3l4 ? `L3/L4：${vs.l3l4}` : ''
  ].filter(Boolean).join(' · ');
  return `<section class="dp-section" aria-labelledby="${idPrefix}-verification-title">` +
    `<h4 class="dp-section-title" id="${idPrefix}-verification-title">验证摘要（${esc(level)}）</h4>` +
    `<div class="dp-grid">` +
    item('证据数', textOrDash(vs.evidenceCount), evidenceCats) +
    item('主张数', textOrDash(vs.claimCount), claims) +
    item('审稿发现', `共 ${textOrDash(findings.total)} 条（open ${textOrDash(findings.open)} · resolved ${textOrDash(findings.resolved)} · overridden ${textOrDash(findings.overridden)}）`, severity) +
    item('人工决定', textOrDash(vs.decisionsCount), decisions) +
    item('校验状态', textOrDash(vs.checks ? '见明细' : '—'), checks) +
    item('回放状态', replayLabel, replayMeta) +
    `</div>` +
    (noteParts ? `<p class="dp-note">${esc(noteParts)}</p>` : '') +
    `</section>`;
}

function sourcesSection(sources, idPrefix) {
  const list = Array.isArray(sources) ? sources : [];
  if (list.length === 0) {
    return `<section class="dp-section" aria-labelledby="${idPrefix}-sources-title">` +
      `<h4 class="dp-section-title" id="${idPrefix}-sources-title">证据来源表（0 条）</h4>` +
      `<p class="dp-empty">本次运行未提供证据来源。</p></section>`;
  }
  const rows = list.map((src) => {
    const s = src && typeof src === 'object' ? src : {};
    const category = s.categoryLabel ? `${s.categoryLabel}（${textOrDash(s.category)}）` : textOrDash(s.category);
    const idTitle = s.title ? `${textOrDash(s.id)} · ${s.title}` : textOrDash(s.id);
    const origin = [s.source, s.license].filter((x) => x != null && x !== '').join(' · ');
    return `<tr>` +
      `<td>${esc(idTitle)}</td>` +
      `<td>${esc(category)}</td>` +
      `<td>${esc(textOrDash(s.quote))}</td>` +
      `<td>${esc(textOrDash(s.sourceLocator))}</td>` +
      `<td class="dp-hash">${esc(textOrDash(s.sourceHash))}</td>` +
      `<td>${esc(textOrDash(origin))}</td>` +
      `<td>${esc(textOrDash(s.limitations))}</td>` +
      `</tr>`;
  }).join('');
  return `<section class="dp-section" aria-labelledby="${idPrefix}-sources-title">` +
    `<h4 class="dp-section-title" id="${idPrefix}-sources-title">证据来源表（${list.length} 条）</h4>` +
    `<div class="dossier-table-wrap" tabindex="0" role="region" aria-label="证据来源表（可横向滚动）">` +
    `<table class="stat-table dossier-sources-table" aria-label="证据来源表">` +
    `<thead><tr><th scope="col">证据</th><th scope="col">类别</th><th scope="col">引文</th><th scope="col">原文定位</th><th scope="col">哈希</th><th scope="col">来源 / 许可</th><th scope="col">局限</th></tr></thead>` +
    `<tbody>${rows}</tbody></table></div></section>`;
}

/**
 * 把本次运行真值渲染为应用内档案预览 HTML。
 * @param {{idPrefix?: string, charts?: unknown[], verificationSummary?: unknown, evidenceSources?: unknown[]}} options
 */
export function renderDossierPreviewHTML(options) {
  const opts = options && typeof options === 'object' ? options : {};
  const rawPrefix = typeof opts.idPrefix === 'string' && opts.idPrefix.trim() !== '' ? opts.idPrefix.trim() : 'dossier';
  const idPrefix = rawPrefix.replace(/[^A-Za-z0-9_-]/g, '') || 'dossier';
  const charts = Array.isArray(opts.charts) ? opts.charts : [];
  const summary = opts.verificationSummary && typeof opts.verificationSummary === 'object' ? opts.verificationSummary : null;
  const sources = Array.isArray(opts.evidenceSources) ? opts.evidenceSources : [];
  return `<section class="dossier-preview" aria-label="研究档案预览">` +
    `<div class="dp-head"><h3>研究档案预览</h3><span class="tag ok">来自本次运行真值</span></div>` +
    `<p class="dp-lead">以下图表、验证摘要与证据来源表直接读取本次运行导出的 charts / verificationSummary / evidenceSources，与导出文件内容一致。</p>` +
    chartsSection(charts, idPrefix) +
    verificationSection(summary, idPrefix) +
    sourcesSection(sources, idPrefix) +
    `</section>`;
}
