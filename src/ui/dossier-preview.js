// T-19A 应用内研究档案预览渲染（工作台 / 导出弹窗共用）。
// 只消费传入的 charts / verificationSummary / evidenceSources 运行真值；不硬编码演示数字，
// 不写浏览器存储、不联网、不引入外部字体或外链；所有文本均做 HTML 转义。
// 内联 SVG 字符串来自确定性运行时产物，仅接受以 <svg 开头的内联标记；无效图表不渲染、不进入 Tab 停靠点。
// T-19 设计走查修复：可见文案中文化（内部字段/英文枚举收进折叠技术详情）、可访问标题层级、来源表响应式卡片重排。

const CATEGORY_ZH = {
  real_public: '真实公开',
  demo_corpus: '演示语料',
  synthetic: '合成数据',
  model_generated: '模型生成',
  user_provided: '用户提供'
};
const CLAIM_VERIFY_ZH = {
  supported: '有依据',
  weak: '证据较弱',
  needs_evidence: '需补证据',
  unsupported: '无依据',
  contradicted: '与证据矛盾',
  not_checked: '未核验'
};
const ACTION_ZH = {
  accept_fix: '采纳修改',
  edit: '人工改写',
  override: '带理由覆盖',
  request_more: '要求补充'
};
const CHECK_ZH = {
  session: '运行日志',
  claims: '主张核验',
  provenance: '来源溯源',
  analysis: '分析复算'
};
const CHECK_STATUS_ZH = { pass: '通过', fail: '失败', unknown: '未知' };
const SEVERITY_ZH = { blocker: '阻断项', major: '重要项', minor: '提示项' };
const REPLAY_STATUS_ZH = { consistent: '一致', inconsistent: '不一致', failed: '失败', not_checked: '未检查' };
const REPLAY_MODE_ZH = { same_environment: '同环境', not_executed: '未执行' };
// 可见文本中即便来自证据卡原文的英文枚举词也本地化显示；原始文本仍保留在导出文件与折叠技术详情中。
const VISIBLE_ENUM_ZH = [
  ['needs_evidence', '需补证据'],
  ['accept_fix', '采纳修改'],
  ['request_more', '要求补充'],
  ['not_checked', '未核验'],
  ['contradicted', '与证据矛盾'],
  ['unsupported', '无依据'],
  ['real_public', '真实公开'],
  ['demo_corpus', '演示语料'],
  ['model_generated', '模型生成'],
  ['user_provided', '用户提供'],
  ['synthetic', '合成数据'],
  ['overridden', '已人工覆盖'],
  ['supported', '有依据'],
  ['override', '带理由覆盖'],
  ['weak', '证据较弱']
];

function localizeEnums(value) {
  let text = String(value == null ? '' : value);
  for (const [token, zh] of VISIBLE_ENUM_ZH) {
    text = text.replace(new RegExp(`\\b${token}\\b`, 'g'), zh);
  }
  return text;
}

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function textOrDash(value) {
  return value == null || value === '' ? '—' : String(value);
}

function labelOf(map, key, fallback) {
  if (typeof key !== 'string') return fallback == null ? '其他' : fallback;
  return map[key] || (fallback == null ? '其他' : fallback);
}

function countsText(map, labels) {
  if (!map || typeof map !== 'object') return '—';
  const entries = Object.entries(map);
  if (entries.length === 0) return '—';
  return entries.map(([key, value]) => `${labelOf(labels, key)} ${value}`).join(' · ');
}

function techDetailsHTML(summary, lines) {
  const body = (Array.isArray(lines) ? lines : []).filter(Boolean).map((line) => `<span>${esc(line)}</span>`).join(' · ');
  return `<details class="tech-details"><summary>${esc(summary)}</summary><div class="dp-tech">${body}</div></details>`;
}

function isValidChart(chart) {
  return !!(chart && typeof chart === 'object' && typeof chart.svg === 'string' && /^\s*<svg[\s>]/i.test(chart.svg));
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
  const svg = item.svg;
  const fields = chartFields(item);
  const fieldsText = fields.join('、');
  const sample = item.sampleSize != null ? item.sampleSize : item.n;
  const rawCategory = textOrDash(item.dataCategory || item.category);
  const aria = fieldsText ? `图表：${title}（字段：${fieldsText}）` : `图表：${title}`;
  const techLines = [
    `id ${textOrDash(item.id)}`,
    `类型 ${textOrDash(item.kind)}`,
    `原始类别 ${rawCategory}`,
    `样本量 n=${textOrDash(sample)}`,
    `字段 ${fieldsText || '—'}`,
    `来源 ${textOrDash(item.source)}`,
    `许可 ${textOrDash(item.license)}`
  ];
  return `<figure class="dossier-chart" role="group" aria-label="${esc(aria)}">` +
    `<div class="dossier-chart-scroll" tabindex="0" role="region" aria-label="${esc(`图表 ${title}（内联 SVG，可横向滚动查看）`)}">${svg}</div>` +
    techDetailsHTML('图表技术详情', techLines) +
    `</figure>`;
}

function chartsSection(charts, idPrefix, sectionTag) {
  const list = (Array.isArray(charts) ? charts : []).filter(isValidChart);
  const body = list.length
    ? list.map((chart, index) => chartHTML(chart, index)).join('')
    : '<p class="dp-empty">本次运行未生成图表。</p>';
  return `<section class="dp-section" aria-labelledby="${idPrefix}-charts-title">` +
    `<${sectionTag} class="dp-section-title" id="${idPrefix}-charts-title">数据图表（确定性内联 SVG，${list.length} 幅）</${sectionTag}>` +
    body + `</section>`;
}

function verificationSection(summary, idPrefix, sectionTag) {
  if (!summary || typeof summary !== 'object') {
    return `<section class="dp-section" aria-labelledby="${idPrefix}-verification-title">` +
      `<${sectionTag} class="dp-section-title" id="${idPrefix}-verification-title">验证摘要</${sectionTag}>` +
      `<p class="dp-empty">本次运行未提供验证摘要。</p></section>`;
  }
  const vs = summary;
  const findings = vs.findings && typeof vs.findings === 'object' ? vs.findings : {};
  const severity = countsText(findings.bySeverity, SEVERITY_ZH);
  const claims = countsText(vs.claimVerification, CLAIM_VERIFY_ZH);
  const evidenceCats = countsText(vs.evidenceByCategory, CATEGORY_ZH);
  const decisions = countsText(vs.decisionsByAction, ACTION_ZH);
  const checks = vs.checks && typeof vs.checks === 'object'
    ? Object.entries(vs.checks).map(([key, value]) => `${labelOf(CHECK_ZH, key)}：${labelOf(CHECK_STATUS_ZH, value, '未知')}`).join(' · ')
    : '—';
  const replay = vs.replay && typeof vs.replay === 'object' ? vs.replay : {};
  const replayRaw = vs.replayStatus || replay.status || '';
  const replayLabel = vs.replayStatusLabel || (replayRaw ? `回放${labelOf(REPLAY_STATUS_ZH, replayRaw, '状态未知')}` : '—');
  const replayMeta = [
    replay.mode ? labelOf(REPLAY_MODE_ZH, replay.mode, replay.mode) : '',
    replay.comparedArtifacts != null ? `产物 ${replay.comparedArtifacts}` : '',
    replay.comparedEvents != null ? `事件 ${replay.comparedEvents}` : ''
  ].filter(Boolean).join(' · ');
  const item = (key, value, sub) => `<div class="dp-item"><div class="dp-k">${esc(key)}</div>` +
    `<div class="dp-v">${esc(value)}</div>${sub ? `<div class="dp-sub">${esc(sub)}</div>` : ''}</div>`;
  const level = textOrDash(vs.verificationLevel);
  const l3l4 = vs.l3l4 ? (vs.l3l4 === 'not_done' ? 'L3/L4：未做' : `L3/L4：${vs.l3l4}`) : '';
  const noteParts = [
    vs.verificationLevelLabel ? String(vs.verificationLevelLabel) : '',
    vs.verificationLevelNote ? String(vs.verificationLevelNote) : '',
    l3l4
  ].filter(Boolean).join(' · ');
  return `<section class="dp-section" aria-labelledby="${idPrefix}-verification-title">` +
    `<${sectionTag} class="dp-section-title" id="${idPrefix}-verification-title">验证摘要（${esc(level)}）</${sectionTag}>` +
    `<div class="dp-grid">` +
    item('证据数', textOrDash(vs.evidenceCount), evidenceCats) +
    item('主张数', textOrDash(vs.claimCount), claims) +
    item('审稿发现', `共 ${textOrDash(findings.total)} 条（待处理 ${textOrDash(findings.open)} · 已解决 ${textOrDash(findings.resolved)} · 已人工覆盖 ${textOrDash(findings.overridden)}）`, severity) +
    item('人工决定', textOrDash(vs.decisionsCount), decisions) +
    item('校验状态', '见下方明细', checks) +
    item('回放状态', replayLabel, replayMeta) +
    `</div>` +
    (noteParts ? `<p class="dp-note">${esc(noteParts)}</p>` : '') +
    `</section>`;
}

function sourcesSection(sources, idPrefix, sectionTag) {
  const list = Array.isArray(sources) ? sources : [];
  if (list.length === 0) {
    return `<section class="dp-section" aria-labelledby="${idPrefix}-sources-title">` +
      `<${sectionTag} class="dp-section-title" id="${idPrefix}-sources-title">证据来源表（0 条）</${sectionTag}>` +
      `<p class="dp-empty">本次运行未提供证据来源。</p></section>`;
  }
  const rows = list.map((src) => {
    const s = src && typeof src === 'object' ? src : {};
    const category = localizeEnums(s.categoryLabel || labelOf(CATEGORY_ZH, s.category));
    const idTitle = localizeEnums(s.title ? `${textOrDash(s.id)} · ${s.title}` : textOrDash(s.id));
    const origin = localizeEnums([s.source, s.license].filter((x) => x != null && x !== '').join(' · '));
    return `<tr>` +
      `<td data-label="证据">${esc(idTitle)}</td>` +
      `<td data-label="类别">${esc(category)}</td>` +
      `<td data-label="引文">${esc(localizeEnums(textOrDash(s.quote)))}</td>` +
      `<td data-label="原文定位">${esc(localizeEnums(textOrDash(s.sourceLocator)))}</td>` +
      `<td data-label="哈希" class="dp-hash">${esc(textOrDash(s.sourceHash))}</td>` +
      `<td data-label="来源 / 许可">${esc(origin)}</td>` +
      `<td data-label="局限">${esc(localizeEnums(textOrDash(s.limitations)))}</td>` +
      `</tr>`;
  }).join('');
  return `<section class="dp-section" aria-labelledby="${idPrefix}-sources-title">` +
    `<${sectionTag} class="dp-section-title" id="${idPrefix}-sources-title">证据来源表（${list.length} 条）</${sectionTag}>` +
    `<div class="dossier-table-wrap" tabindex="0" role="region" aria-label="证据来源表（可滚动查看）">` +
    `<table class="stat-table dossier-sources-table" aria-label="证据来源表">` +
    `<thead><tr><th scope="col">证据</th><th scope="col">类别</th><th scope="col">引文</th><th scope="col">原文定位</th><th scope="col">哈希</th><th scope="col">来源 / 许可</th><th scope="col">局限</th></tr></thead>` +
    `<tbody>${rows}</tbody></table></div></section>`;
}

/**
 * 把本次运行真值渲染为应用内档案预览 HTML。
 * @param {{idPrefix?: string, headingLevel?: number, charts?: unknown[], verificationSummary?: unknown, evidenceSources?: unknown[]}} options
 */
export function renderDossierPreviewHTML(options) {
  const opts = options && typeof options === 'object' ? options : {};
  const rawPrefix = typeof opts.idPrefix === 'string' && opts.idPrefix.trim() !== '' ? opts.idPrefix.trim() : 'dossier';
  const idPrefix = rawPrefix.replace(/[^A-Za-z0-9_-]/g, '') || 'dossier';
  const rawLevel = Number(opts.headingLevel);
  const level = [3, 4, 5].includes(rawLevel) ? rawLevel : 3;
  const previewTag = `h${level}`;
  const sectionTag = `h${level + 1}`;
  const charts = Array.isArray(opts.charts) ? opts.charts : [];
  const validCharts = charts.filter(isValidChart);
  const summary = opts.verificationSummary && typeof opts.verificationSummary === 'object' ? opts.verificationSummary : null;
  const sources = Array.isArray(opts.evidenceSources) ? opts.evidenceSources : [];
  const techPayload = {
    fields: ['charts', 'verificationSummary', 'evidenceSources'],
    charts: charts.map((c) => ({
      id: c && c.id,
      kind: c && c.kind,
      dataCategory: c && (c.dataCategory || c.category),
      sampleSize: c && (c.sampleSize != null ? c.sampleSize : c.n),
      source: c && c.source,
      license: c && c.license,
      fields: chartFields(c)
    })),
    verificationSummary: summary,
    evidenceSources: sources.map((s) => ({ id: s && s.id, category: s && s.category, sourceHash: s && s.sourceHash }))
  };
  return `<section class="dossier-preview" aria-label="研究档案预览">` +
    `<div class="dp-head"><${previewTag} class="dp-head-title">研究档案预览</${previewTag}><span class="tag ok">来自本次运行真值</span></div>` +
    `<p class="dp-lead">以下图表、验证摘要与证据来源表直接取自本次运行真值，与导出文件内容一致；内部字段与原始枚举收在折叠技术详情中。</p>` +
    chartsSection(validCharts, idPrefix, sectionTag) +
    verificationSection(summary, idPrefix, sectionTag) +
    sourcesSection(sources, idPrefix, sectionTag) +
    techDetailsHTML('技术详情（内部字段与原始枚举）', [`字段：charts / verificationSummary / evidenceSources · 有效图表 ${validCharts.length} / ${charts.length}`, JSON.stringify(techPayload)]) +
    `</section>`;
}
