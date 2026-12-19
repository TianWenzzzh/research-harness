// 导出：RunBundle（机器可读）与研究档案 Markdown（人读）。
// 导出前强制校验：无 open blocker、Session 事件一致、主张/数字校验、来源与哈希完整。
// 对外文案统一使用 Study Agent。

import { CATEGORY_LABELS } from './evidence.js';
import { verifyAnalysisArtifacts, verifyClaims, verifyProvenance, verifySession } from './verifier.js';
import { validateGateDecision } from './gates.js';
import { buildDossierCharts, buildEvidenceSourceTable, buildVerificationSummary, verificationLevelLabelFor } from './dossier-content.js';
import { dedupeLimitations } from './limitations.js';

export const SCHEMA_VERSION = '0.2.1';

export class ExportError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'ExportError';
    this.code = code;
    this.details = details;
  }
}

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function escapeCell(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function fmtNum(value, digits = 4) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value ?? '—');
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(digits);
}

function fmtP(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (value < 0.0001) return '< 0.0001';
  return value.toFixed(4);
}

function latestArtifactOfType(artifacts, type) {
  const list = (artifacts ?? []).filter((a) => a.type === type);
  if (list.length === 0) return null;
  return [...list].sort((a, b) => a.version - b.version).at(-1);
}

function deriveDossierExtras({
  artifacts = [],
  evidenceCards = [],
  claims = [],
  findings = [],
  decisions = [],
  provenance = null,
  charts = null,
  evidenceSources = null,
  verificationSummary = null,
  reports = null
} = {}) {
  const dossier = latestArtifactOfType(artifacts, 'dossier');
  const dossierPayload = dossier && dossier.payload && typeof dossier.payload === 'object' ? dossier.payload : {};
  const analysis = latestArtifactOfType(artifacts, 'analysis');
  const datasetProfile = latestArtifactOfType(artifacts, 'dataset_profile');
  const resolvedCharts = Array.isArray(charts)
    ? charts
    : (Array.isArray(dossierPayload.charts)
      ? dossierPayload.charts
      : buildDossierCharts({ analysis: analysis?.payload, datasetProfile: datasetProfile?.payload, provenance }));
  const resolvedEvidenceSources = Array.isArray(evidenceSources)
    ? evidenceSources
    : (Array.isArray(dossierPayload.evidenceSources)
      ? dossierPayload.evidenceSources
      : buildEvidenceSourceTable(evidenceCards));
  const resolvedSummary = verificationSummary && typeof verificationSummary === 'object'
    ? verificationSummary
    : (dossierPayload.verificationSummary && typeof dossierPayload.verificationSummary === 'object'
      ? dossierPayload.verificationSummary
      : buildVerificationSummary({ evidenceCards, claims, findings, decisions, reports }));
  return {
    charts: clone(resolvedCharts),
    evidenceSources: clone(resolvedEvidenceSources),
    verificationSummary: clone(resolvedSummary)
  };
}

/** 从运行时各部分组装符合 contracts.md v0.2.1 的 RunBundle。 */
export function buildRunBundle({
  mission,
  sessionEvents,
  checkpoints = [],
  workspace,
  evidenceCards = [],
  claims = [],
  findings = [],
  decisions = [],
  inputHashes = {},
  limitations = [],
  engineVersion,
  provenance = null,
  charts = null,
  evidenceSources = null,
  verificationSummary = null,
  verificationReports = null
} = {}) {
  if (!mission || typeof mission !== 'object') throw new ExportError('INVALID_INPUT', 'buildRunBundle 需要 mission');
  if (!workspace || typeof workspace.list !== 'function') throw new ExportError('INVALID_INPUT', 'buildRunBundle 需要 workspace');
  if (!Array.isArray(sessionEvents)) throw new ExportError('INVALID_INPUT', 'buildRunBundle 需要 sessionEvents');
  if (typeof engineVersion !== 'string' || engineVersion.trim() === '') {
    throw new ExportError('INVALID_INPUT', 'buildRunBundle 需要 engineVersion');
  }
  const session = clone(sessionEvents);
  const events = session.map((event) => {
    const out = { seq: event.seq, type: event.type };
    if (event.stepId !== undefined) out.stepId = event.stepId;
    out.payload = event.payload;
    out.at = event.at;
    return out;
  });
  const uniqueLimitations = dedupeLimitations(limitations);
  const bundle = {
    schemaVersion: SCHEMA_VERSION,
    engineVersion,
    mission: clone(mission),
    session,
    events,
    checkpoints: clone(checkpoints),
    artifacts: clone(workspace.list()),
    evidence: clone(evidenceCards),
    claims: clone(claims),
    findings: clone(findings),
    decisions: clone(decisions),
    hashes: {
      inputs: { ...inputHashes },
      outputs: { ...workspace.artifactHashes() }
    },
    limitations: uniqueLimitations
  };
  if (provenance !== null) bundle.provenance = clone(provenance);
  const extras = deriveDossierExtras({
    artifacts: bundle.artifacts,
    evidenceCards,
    claims,
    findings,
    decisions,
    provenance,
    charts,
    evidenceSources,
    verificationSummary,
    reports: verificationReports
  });
  bundle.charts = extras.charts;
  bundle.evidenceSources = extras.evidenceSources;
  bundle.verificationSummary = extras.verificationSummary;
  return bundle;
}

/** 将 RunBundle 渲染为人读研究档案 Markdown（确定性，无外链）。 */
function demoteDraftMarkdown(markdown) {
  return String(markdown ?? '').split('\n').map((line) => {
    const m = line.match(/^(#{1,6})\s+(.*)$/);
    if (!m) return line;
    const level = Math.min(6, m[1].length + 2);
    return `${'#'.repeat(level)} 草稿 · ${m[2].trim()}`;
  }).join('\n');
}

function chartDataTableLines(chart) {
  const rows = chart && chart.data && Array.isArray(chart.data.rows) ? chart.data.rows : [];
  if (rows.length === 0) return [];
  if (chart.id === 'chart-correlations') {
    return [
      '| 特征 | Pearson r | n | p 值 |',
      '|---|---|---|---|',
      ...rows.map((r) => `| ${escapeCell(r.feature ?? '—')} | ${fmtNum(r.r, 3)} | ${escapeCell(r.n ?? '—')} | ${r.pValue != null ? escapeCell(fmtP(r.pValue)) : '—'} |`)
    ];
  }
  if (chart.id === 'chart-group-means') {
    return [
      '| 分组变量 | 组 | n | 均值 | 中位数 |',
      '|---|---|---|---|---|',
      ...rows.map((r) => `| ${escapeCell(r.variable ?? '—')} | ${escapeCell(r.group ?? '—')} | ${escapeCell(r.n ?? '—')} | ${fmtNum(r.mean, 2)} | ${fmtNum(r.median, 2)} |`)
    ];
  }
  return [];
}

export function renderDossierMarkdown(bundle) {
  if (!bundle || typeof bundle !== 'object') throw new ExportError('INVALID_BUNDLE', 'renderDossierMarkdown 需要 RunBundle');
  const mission = bundle.mission ?? {};
  const artifacts = bundle.artifacts ?? [];
  const evidence = bundle.evidence ?? [];
  const claims = bundle.claims ?? [];
  const findings = bundle.findings ?? [];
  const decisions = bundle.decisions ?? [];
  const protocol = latestArtifactOfType(artifacts, 'protocol');
  const datasetProfile = latestArtifactOfType(artifacts, 'dataset_profile');
  const analysis = latestArtifactOfType(artifacts, 'analysis');
  const draft = latestArtifactOfType(artifacts, 'draft');
  const extras = deriveDossierExtras({
    artifacts,
    evidenceCards: evidence,
    claims,
    findings,
    decisions,
    provenance: bundle.provenance ?? null,
    charts: bundle.charts ?? null,
    evidenceSources: bundle.evidenceSources ?? null,
    verificationSummary: bundle.verificationSummary ?? null,
    reports: null
  });
  const lines = [];

  lines.push('# Study Agent 研究档案');
  lines.push('');
  lines.push(`> 生成引擎：${bundle.engineVersion ?? '—'} · schemaVersion：${bundle.schemaVersion ?? SCHEMA_VERSION} · 模式：${mission.mode ?? 'demo'}`);
  lines.push('> 本档案由 Study Agent 确定性运行时生成，可回放复算；不使用外部网络或模型 Key。');
  lines.push('');
  lines.push('## 1. 研究问题与范围');
  lines.push('');
  lines.push(`- 任务：${mission.title ?? '—'}`);
  lines.push(`- 研究问题：${mission.question ?? '—'}`);
  lines.push(`- 范围：${(mission.scope ?? []).join('；') || '—'}`);
  lines.push(`- 非目标：${(mission.nonGoals ?? []).join('；') || '—'}`);
  lines.push(`- 交付物：${mission.deliverable ?? '—'}`);
  lines.push('');

  lines.push('## 2. 证据卡');
  lines.push('');
  if (evidence.length === 0) {
    lines.push('（无证据卡）');
  } else {
    lines.push('| ID | 类别 | 相关性 | 标题 | 来源 | 原文片段 | 局限 |');
    lines.push('|---|---|---|---|---|---|---|');
    for (const card of evidence) {
      const label = CATEGORY_LABELS[card.category] ?? card.category;
      lines.push(`| ${escapeCell(card.id)} | ${escapeCell(label)}（${escapeCell(card.category)}） | ${escapeCell(card.relevance)} | ${escapeCell(card.title)} | ${escapeCell(card.source)} | ${escapeCell(card.quote)} | ${escapeCell(card.limitations ?? '—')} |`);
    }
  }
  lines.push('');
  lines.push('> 类别标注：真实公开数据/文献、演示语料、合成反例、模型生成内容、用户材料严格区分；演示/合成语料不作为真实文献结论。');
  lines.push('');

  lines.push('## 3. 研究设计');
  lines.push('');
  if (protocol) {
    const p = protocol.payload ?? {};
    lines.push(`- 设计类型：${p.design ?? '—'}（causalInference = ${String(p.causalInference ?? false)}）`);
    lines.push(`- 目标变量：${p.target?.name ?? p.target ?? '—'}`);
    if (p.variables) {
      lines.push(`- 结局变量：${(p.variables.outcome ?? []).join(', ')}`);
      lines.push(`- 前测变量：${(p.variables.pretests ?? []).join(', ')}`);
      lines.push(`- 候选数值特征：${(p.variables.candidateNumeric ?? []).join(', ')}`);
      lines.push(`- 候选分类特征：${(p.variables.candidateCategorical ?? []).join(', ')}`);
    }
    lines.push(`- 缺失值策略：${p.missingStrategy ?? '—'}`);
    if (Array.isArray(p.analysisPlan)) {
      lines.push('- 分析计划：');
      for (const plan of p.analysisPlan) {
        lines.push(`  - ${plan.id}: ${plan.method} — ${plan.description}`);
      }
    }
    if (Array.isArray(p.limitations)) {
      lines.push('- 设计与推断局限：');
      for (const lim of p.limitations) lines.push(`  - ${lim}`);
    }
  } else {
    lines.push('（无 protocol 产物）');
  }
  lines.push('');

  lines.push('## 4. 数据画像');
  lines.push('');
  if (datasetProfile) {
    const d = datasetProfile.payload ?? {};
    lines.push(`- 数据集：${d.name ?? d.datasetId ?? '—'}；行数 ${d.rowCount ?? '—'}；列数 ${d.columnCount ?? '—'}；缺失总数 ${d.missingTotal ?? '—'}`);
    lines.push(`- 缺失处理：${d.missingStrategy ?? '—'}`);
    if (d.provenance) {
      const prov = d.provenance;
      lines.push(`- 来源清单：${prov.manifestPath ?? '—'}（SHA-256：${prov.manifestSha256 ?? '—'}）`);
      lines.push(`- 数据文件：${prov.datasetPath ?? '—'}（SHA-256：${prov.datasetSha256 ?? '—'}）`);
      lines.push(`- 许可证/引用：${prov.license ?? '—'}；${prov.citation ?? '—'}`);
    }
    if (Array.isArray(d.columns)) {
      lines.push('');
      lines.push('| 列名 | 类型 | 缺失数 | 唯一值数 |');
      lines.push('|---|---|---|---|');
      for (const col of d.columns) {
        lines.push(`| ${escapeCell(col.name)} | ${escapeCell(col.type)} | ${escapeCell(col.missingCount)} | ${escapeCell(col.uniqueCount)} |`);
      }
    }
  } else {
    lines.push('（无 dataset_profile 产物）');
  }
  lines.push('');

  lines.push('## 5. 分析结果');
  lines.push('');
  if (analysis) {
    const a = analysis.payload ?? {};
    const summary = a.summary ?? {};
    lines.push(`- 总样本量 n = ${a.n ?? summary.n ?? '—'}；目标变量 ${a.target ?? summary.variable ?? '—'}；缺失处理：${a.missingStrategy ?? '—'}（${a.missingNote ?? '—'}）`);
    lines.push(`- 描述统计：n = ${summary.n ?? '—'}，缺失 = ${summary.missing ?? '—'}，均值 = ${fmtNum(summary.mean)}，中位数 = ${fmtNum(summary.median)}，样本标准差 = ${fmtNum(summary.stdev)}，范围 [${summary.min ?? '—'}, ${summary.max ?? '—'}]`);
    lines.push('');
    if (a.correlations && typeof a.correlations === 'object') {
      lines.push('| 特征 | r | p 值 | n | 缺失对数 | 状态 | 解释 |');
      lines.push('|---|---|---|---|---|---|---|');
      for (const [feature, c] of Object.entries(a.correlations)) {
        lines.push(`| ${escapeCell(feature)} | ${fmtNum(c.r)} | ${fmtP(c.pValue)} | ${c.n ?? '—'} | ${c.missingPairs ?? '—'} | ${escapeCell(c.status)} | ${escapeCell(c.interpretation ?? '关联，不代表因果')} |`);
      }
      lines.push('');
    }
    if (a.groupComparisons && typeof a.groupComparisons === 'object') {
      for (const [variable, g] of Object.entries(a.groupComparisons)) {
        lines.push(`### 分组比较：${variable} → ${g.value ?? a.target ?? '—'}`);
        lines.push('');
        lines.push('| 组 | n | 缺失 | 均值 | 中位数 | 样本标准差 |');
        lines.push('|---|---|---|---|---|---|');
        for (const [groupName, group] of Object.entries(g.groups ?? {})) {
          lines.push(`| ${escapeCell(groupName)} | ${group.n ?? '—'} | ${group.missing ?? '—'} | ${fmtNum(group.mean)} | ${fmtNum(group.median)} | ${fmtNum(group.stdev)} |`);
        }
        lines.push('');
        lines.push(`- 缺失处理：${g.missingStrategy ?? '—'}；总行数 ${g.totalRows ?? '—'}，排除 ${g.excludedRows ?? '—'}`);
        lines.push('');
      }
    }
    lines.push('> 相关不等于因果：以上为观察性数据的描述统计与关联分析，不能推断因果关系，也不能外推到其他学校、学段或国家。');
  } else {
    lines.push('（无 analysis 产物）');
  }
  lines.push('');

  lines.push('## 6. 草稿与主张台账');
  lines.push('');
  if (draft) {
    lines.push(`- 最终草稿：${draft.id}（version ${draft.version}${draft.supersedes ? `，supersedes ${draft.supersedes}` : ''}）`);
    lines.push('');
    lines.push(demoteDraftMarkdown(draft.payload?.markdown ?? ''));
  } else {
    lines.push('（无 draft 产物）');
  }
  lines.push('');
  lines.push('### 主张台账');
  lines.push('');
  lines.push('| 主张 ID | 章节 | 类型 | 状态 | 证据/产物引用 | 数字引用 | 备注 |');
  lines.push('|---|---|---|---|---|---|---|');
  for (const claim of claims) {
    const refs = [...(claim.evidenceIds ?? []), ...(claim.artifactIds ?? [])].join(', ') || '—';
    const nums = (claim.numberRefs ?? []).map((n) => `${n.name}=${n.value}@${n.sourceArtifactId}${n.sourcePath ? `#${n.sourcePath}` : ''}`).join('; ') || '—';
    lines.push(`| ${escapeCell(claim.id)} | ${escapeCell(claim.section)} | ${escapeCell(claim.claimType)} | ${escapeCell(claim.verification)} | ${escapeCell(refs)} | ${escapeCell(nums)} | ${escapeCell(claim.note ?? '—')} |`);
  }
  lines.push('');

  lines.push('## 7. 审稿与人工决定');
  lines.push('');
  lines.push('### 审稿发现（findings）');
  lines.push('');
  if (findings.length === 0) {
    lines.push('（无 finding）');
  } else {
    lines.push('| ID | 主张 | 级别 | 类别 | 状态 | 说明 | 建议动作 |');
    lines.push('|---|---|---|---|---|---|---|');
    for (const f of findings) {
      lines.push(`| ${escapeCell(f.id)} | ${escapeCell(f.claimId ?? '—')} | ${escapeCell(f.severity)} | ${escapeCell(f.category)} | ${escapeCell(f.status)} | ${escapeCell(f.message)} | ${escapeCell(f.suggestedAction ?? '—')} |`);
    }
  }
  lines.push('');
  lines.push('### 人工闸门决定（GateDecision）');
  lines.push('');
  if (decisions.length === 0) {
    lines.push('（无人工决定）');
  } else {
    lines.push('| 闸门 | finding | 动作 | actor | 时间 | 理由 | 人工改写文本 |');
    lines.push('|---|---|---|---|---|---|---|');
    for (const d of decisions) {
      lines.push(`| ${escapeCell(d.gateId)} | ${escapeCell(d.findingId ?? '—')} | ${escapeCell(d.action)} | ${escapeCell(d.actor)} | ${escapeCell(d.at)} | ${escapeCell(d.reason)} | ${escapeCell(d.editedText ?? '—')} |`);
    }
    lines.push('');
    lines.push('> 人工覆盖，不算系统通过（override 标记为 `overridden`，不伪装成系统通过）；决定与理由已写入 SessionLog。');
  }
  lines.push('');

  lines.push('## 8. 已知局限');
  lines.push('');
  if (Array.isArray(bundle.limitations) && bundle.limitations.length > 0) {
    for (const lim of bundle.limitations) {
      lines.push(`- ${lim}`);
    }
  } else {
    lines.push('（无已知局限）');
  }
  lines.push('');

  lines.push('## 9. 来源与哈希');
  lines.push('');
  if (bundle.provenance) {
    const prov = bundle.provenance;
    lines.push(`- 数据来源清单：${prov.manifestPath ?? '—'}（SHA-256：${prov.manifestSha256 ?? '—'}）`);
    lines.push(`- 数据文件：${prov.datasetPath ?? '—'}（SHA-256：${prov.datasetSha256 ?? '—'}，${prov.datasetBytes ?? '—'} 字节）`);
    lines.push(`- 许可证：${prov.license ?? '—'}；引用：${prov.citation ?? '—'}`);
    lines.push(`- 证据卡来源：${prov.evidenceSource ?? '—'}${prov.evidenceCardsPath ? `（${prov.evidenceCardsPath}，SHA-256：${prov.evidenceCardsSha256}）` : ''}`);
  }
  for (const [file, hash] of Object.entries(bundle.hashes?.inputs ?? {})) {
    lines.push(`- 输入 ${file}：${hash}`);
  }
  for (const [id, hash] of Object.entries(bundle.hashes?.outputs ?? {})) {
    lines.push(`- 产物 ${id}：${hash}`);
  }
  lines.push('');

  lines.push('## 10. 数据图表（确定性内联 SVG）');
  lines.push('');
  if (extras.charts.length === 0) {
    lines.push('（无可用图表数据）');
  } else {
    lines.push('> 图表由确定性代码从本次 analysis 产物（真实公开 UCI 数据）现算并内联生成；不含随机数、外链、外部字体或运行时网络；demo_corpus 证据卡不进入真实数据图表。');
    lines.push('');
    for (const chart of extras.charts) {
      lines.push(`### ${chart.title}`);
      lines.push('');
      if (chart.description) {
        lines.push(chart.description);
        lines.push('');
      }
      lines.push(`- 图表 ID：${chart.id}；类型：${chart.kind}；数据类别：${chart.dataCategory}；样本量 n = ${chart.sampleSize}；缺失处理：${chart.missingStrategy ?? '—'}`);
      lines.push(`- 来源：${chart.source ?? '—'}；许可：${chart.license ?? '—'}`);
      if (chart.datasetPath) {
        lines.push(`- 数据文件：${chart.datasetPath}（SHA-256：${chart.datasetSha256 ?? '—'}）`);
      }
      lines.push('');
      const tableLines = chartDataTableLines(chart);
      if (tableLines.length > 0) {
        lines.push(...tableLines);
        lines.push('');
      }
      lines.push(chart.svg ?? '');
      lines.push('');
    }
  }

  const vs = extras.verificationSummary;
  lines.push('## 11. 验证摘要');
  lines.push('');
  lines.push(`- 证据数：${vs.evidenceCount}（real_public ${vs.evidenceByCategory?.real_public ?? 0}；demo_corpus ${vs.evidenceByCategory?.demo_corpus ?? 0}；synthetic ${vs.evidenceByCategory?.synthetic ?? 0}；model_generated ${vs.evidenceByCategory?.model_generated ?? 0}；user_provided ${vs.evidenceByCategory?.user_provided ?? 0}）`);
  lines.push(`- 主张数：${vs.claimCount}（supported ${vs.claimVerification?.supported ?? 0}；weak ${vs.claimVerification?.weak ?? 0}；needs_evidence ${vs.claimVerification?.needs_evidence ?? 0}；unsupported ${vs.claimVerification?.unsupported ?? 0}；contradicted ${vs.claimVerification?.contradicted ?? 0}；not_checked ${vs.claimVerification?.not_checked ?? 0}）`);
  lines.push(`- 审稿发现：共 ${vs.findings?.total ?? 0} 条（blocker ${vs.findings?.bySeverity?.blocker ?? 0}、major ${vs.findings?.bySeverity?.major ?? 0}、minor ${vs.findings?.bySeverity?.minor ?? 0}）；open ${vs.findings?.open ?? 0}、resolved ${vs.findings?.resolved ?? 0}、overridden ${vs.findings?.overridden ?? 0}、dismissed_with_reason ${vs.findings?.dismissedWithReason ?? 0}`);
  lines.push(`- 人工决定：${vs.decisionsCount} 条（accept_fix ${vs.decisionsByAction?.accept_fix ?? 0}、edit ${vs.decisionsByAction?.edit ?? 0}、override ${vs.decisionsByAction?.override ?? 0}、request_more ${vs.decisionsByAction?.request_more ?? 0}）`);
  lines.push(`- 验证级别：${verificationLevelLabelFor(vs.replay && typeof vs.replay === 'object' ? vs.replay : { status: vs.replayStatus })}；${vs.verificationLevelNote ?? '未做 L3/L4（定义待负责人/外部资料确认）'}`);
  lines.push(`- 确定性校验：session=${vs.checks?.session ?? 'unknown'}；claims=${vs.checks?.claims ?? 'unknown'}；provenance=${vs.checks?.provenance ?? 'unknown'}；analysis=${vs.checks?.analysis ?? 'unknown'}`);
  lines.push(`- 回放状态：${vs.replay?.status ?? 'unknown'}（${vs.replayStatusLabel ?? '—'}；模式 ${vs.replay?.mode ?? '—'}；比较 artifacts ${vs.replay?.comparedArtifacts ?? '—'}、events ${vs.replay?.comparedEvents ?? '—'}、claims ${vs.replay?.comparedClaims ?? '—'}、findings ${vs.replay?.comparedFindings ?? '—'}、decisions ${vs.replay?.comparedDecisions ?? '—'}）`);
  if (vs.replay?.note) lines.push(`- 回放说明：${vs.replay.note}`);
  lines.push('');
  lines.push('> 终态口径：已确认内容 + 未解决缺口（major 保持 open 披露）；不写成全部通过；L3/L4 未做。');
  lines.push('');

  lines.push('## 12. 证据来源表');
  lines.push('');
  if (extras.evidenceSources.length === 0) {
    lines.push('（无证据卡）');
  } else {
    lines.push('| ID | 类别 | 引文（quote） | 来源（citation） | 原文定位 | 哈希 | 许可 | 局限 |');
    lines.push('|---|---|---|---|---|---|---|---|');
    for (const item of extras.evidenceSources) {
      const label = CATEGORY_LABELS[item.category] ?? item.category ?? '—';
      const hashText = item.sourceHash
        ? `${item.sourceHash}${item.sourceHashAlgorithm ? `（${item.sourceHashAlgorithm}${item.sourceHashTarget ? `，${item.sourceHashTarget}` : ''}）` : ''}`
        : '—';
      lines.push(`| ${escapeCell(item.id ?? '—')} | ${escapeCell(label)}（${escapeCell(item.category ?? '—')}） | ${escapeCell(item.quote ?? '—')} | ${escapeCell(item.source ?? '—')} | ${escapeCell(item.sourceLocator ?? '—')} | ${escapeCell(hashText)} | ${escapeCell(item.license ?? '—')} | ${escapeCell(item.limitations ?? '—')} |`);
    }
  }
  lines.push('');
  lines.push('---');
  lines.push('Study Agent · 确定性回放可用 · 相关不等于因果 · 演示数据/演示语料仅用于机制演示');
  lines.push('');
  return lines.join('\n');
}

export function serializeRunBundle(bundle) {
  return `${JSON.stringify(bundle, null, 2)}\n`;
}

function latestReviewArtifact(workspace) {
  const reviews = workspace.list().filter((a) => a && a.type === 'review');
  if (reviews.length === 0) return null;
  return [...reviews].sort((a, b) => a.version - b.version).at(-1);
}

function toFindingMap(list) {
  const map = new Map();
  if (!Array.isArray(list)) return map;
  for (const f of list) if (f && typeof f.id === 'string') map.set(f.id, f);
  return map;
}

function extractDecisionFromEvent(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  if (payload.decision && typeof payload.decision === 'object' && !Array.isArray(payload.decision)) return payload.decision;
  return payload;
}

/** 导出前独立复核：最新 review 产物、mission 状态、findings 对齐、GateDecision 与 gate_decided 记录。 */
function verifyExportGate({ mission, workspace, sessionEvents, findings, decisions }) {
  if (mission.status !== 'done') {
    throw new ExportError('MISSION_NOT_DONE', `任务状态为 ${String(mission.status)}，仅 done 状态可导出 final dossier`);
  }
  const review = latestReviewArtifact(workspace);
  if (!review || !review.payload || !Array.isArray(review.payload.findings)) {
    throw new ExportError('REVIEW_MISSING', '缺少最新 review 产物，无法独立复核 open blocker 与人工决定');
  }
  const reviewFindings = review.payload.findings;
  const reviewOpenBlockers = reviewFindings.filter((f) => f && f.severity === 'blocker' && f.status === 'open');
  if (reviewOpenBlockers.length > 0) {
    throw new ExportError('OPEN_BLOCKER', `review 产物存在 open blocker（${reviewOpenBlockers.map((f) => f.id).join(', ')}），不得导出定稿档案`, {
      blockers: reviewOpenBlockers.map((f) => f.id)
    });
  }
  if (!Array.isArray(findings)) {
    throw new ExportError('FINDINGS_MISMATCH', 'findings 必须是数组，且与最新 review 产物一致');
  }
  const reviewMap = toFindingMap(reviewFindings);
  const callerMap = toFindingMap(findings);
  if (callerMap.size !== findings.length || callerMap.size !== reviewMap.size) {
    throw new ExportError('FINDINGS_MISMATCH', '调用方 findings 与最新 review 产物数量不一致或含重复 id');
  }
  for (const [id, expected] of reviewMap) {
    const actual = callerMap.get(id);
    if (!actual) {
      throw new ExportError('FINDINGS_MISMATCH', `调用方 findings 缺少 review 产物中的 finding：${id}`);
    }
    for (const field of ['severity', 'status', 'category', 'claimId']) {
      if ((actual[field] ?? null) !== (expected[field] ?? null)) {
        throw new ExportError('FINDINGS_MISMATCH', `finding ${id} 的 ${field} 与最新 review 产物不一致`, {
          findingId: id,
          field,
          expected: expected[field] ?? null,
          actual: actual[field] ?? null
        });
      }
    }
  }

  if (!Array.isArray(decisions)) {
    throw new ExportError('INVALID_GATE_DECISION', 'decisions 必须是数组');
  }
  const validateDecision = (raw, label) => {
    try {
      return validateGateDecision(raw, { findings: reviewFindings });
    } catch (err) {
      throw new ExportError('INVALID_GATE_DECISION', `${label} 校验失败：${err && err.message ? err.message : String(err)}`, {
        code: err && err.code ? err.code : null
      });
    }
  };
  for (const decision of decisions) validateDecision(decision, 'GateDecision');

  const events = Array.isArray(sessionEvents) ? sessionEvents : [];
  const gateEvents = events.filter((e) => e && e.type === 'gate_decided');
  for (const event of gateEvents) {
    const payload = event.payload && typeof event.payload === 'object' ? event.payload : {};
    const payloadDecision = {
      gateId: payload.gateId ?? event.gateId,
      ...(payload.findingId === null || payload.findingId === undefined ? {} : { findingId: payload.findingId }),
      action: payload.action,
      reason: payload.reason,
      actor: payload.actor,
      ...(payload.editedText !== undefined ? { editedText: payload.editedText } : {})
    };
    validateDecision(payloadDecision, `gate_decided seq=${String(event.seq)} payload`);
    const embedded = extractDecisionFromEvent(payload);
    if (embedded && embedded !== payload) validateDecision(embedded, `gate_decided seq=${String(event.seq)} decision`);
    if (embedded) {
      for (const key of ['action', 'actor', 'reason']) {
        if (embedded[key] !== payload[key]) {
          throw new ExportError('INVALID_GATE_DECISION', `gate_decided seq=${String(event.seq)} payload 与内嵌 decision 的 ${key} 不一致`);
        }
      }
    }
  }

  for (const finding of reviewFindings) {
    if (!finding) continue;
    const matching = decisions.filter((d) => d && d.findingId === finding.id);
    if (finding.status === 'overridden') {
      const validOverride = matching.some((d) => d.action === 'override'
        && typeof d.actor === 'string' && d.actor.startsWith('human:')
        && typeof d.reason === 'string' && d.reason.trim() !== ''
        && gateEvents.some((event) => decisionMatches(event, d)));
      if (!validOverride) {
        throw new ExportError('OVERRIDE_EVIDENCE_MISSING', `finding ${finding.id} 标记为 overridden 但缺少有效人类 override 理由与 gate_decided 记录`);
      }
    } else if (finding.status === 'resolved') {
      const validResolved = matching.some((d) => (d.action === 'accept_fix' || d.action === 'edit')
        && gateEvents.some((event) => decisionMatches(event, d)));
      if (!validResolved) {
        throw new ExportError('GATE_EVIDENCE_MISSING', `finding ${finding.id} 标记为 resolved 但缺少对应 accept_fix/edit 决定与 gate_decided 记录`);
      }
    }
  }
}

function decisionMatches(event, decision) {
  const payload = event.payload && typeof event.payload === 'object' ? event.payload : {};
  const d = extractDecisionFromEvent(payload);
  if (!d || typeof d !== 'object') return false;
  if (d.action !== decision.action) return false;
  if ((d.findingId ?? null) !== (decision.findingId ?? null)) return false;
  if (d.actor !== decision.actor) return false;
  return (d.reason ?? '') === (decision.reason ?? '');
}

/**
 * 强制校验后导出 RunBundle + Markdown。
 * 条件：mission done；workspace 最新 review 无 open blocker；findings 与 review 对齐；
 * GateDecision/gate_decided 复核（override 需人类 + 非空理由）；SessionLog 事件/ContextRefs 一致；
 * claims/analysis 校验通过；证据卡来源/哈希完整。
 */
export function exportRunBundle({
  mission,
  sessionEvents,
  checkpoints = [],
  workspace,
  evidenceCards = [],
  claims = [],
  findings = [],
  decisions = [],
  inputHashes = {},
  limitations = [],
  engineVersion,
  provenance = null,
  extraIds = ['ds-uci-student-mat', 'gate-01']
} = {}) {
  if (!mission || typeof mission !== 'object') throw new ExportError('INVALID_INPUT', 'exportRunBundle 需要 mission');
  if (!workspace || typeof workspace.list !== 'function') throw new ExportError('INVALID_INPUT', 'exportRunBundle 需要 workspace');
  const openBlockers = findings.filter((f) => f && f.severity === 'blocker' && f.status === 'open');
  if (openBlockers.length > 0) {
    throw new ExportError('OPEN_BLOCKER', `存在 open blocker（${openBlockers.map((f) => f.id).join(', ')}），不得导出定稿档案`, {
      blockers: openBlockers.map((f) => f.id)
    });
  }
  verifyExportGate({ mission, workspace, sessionEvents, findings, decisions });
  const sessionReport = verifySession({
    sessionEvents,
    workspace,
    evidenceCards,
    claims,
    findings,
    decisions,
    extraIds
  });
  const claimsReport = verifyClaims({ claims, evidenceCards, artifacts: workspace.list(), findings, decisions });
  const provenanceReport = verifyProvenance({ evidenceCards, provenance });
  const analysisReport = verifyAnalysisArtifacts({ artifacts: workspace.list() });
  const errors = [];
  if (sessionReport.status !== 'pass') errors.push({ stage: 'session', failures: sessionReport.failures });
  if (claimsReport.status !== 'pass') errors.push({ stage: 'claims', failures: claimsReport.failures });
  if (provenanceReport.status !== 'pass') errors.push({ stage: 'provenance', failures: provenanceReport.failures });
  if (errors.length > 0) {
    throw new ExportError('EXPORT_BLOCKED', '导出前校验失败，拒绝导出为 final dossier', { errors });
  }
  const dossier = latestArtifactOfType(workspace.list(), 'dossier');
  const dossierSummary = dossier?.payload?.verificationSummary;
  const verificationReports = {
    session: sessionReport,
    claims: claimsReport,
    provenance: provenanceReport,
    analysis: analysisReport,
    replay: dossierSummary?.replay ?? null
  };
  const bundle = buildRunBundle({
    mission,
    sessionEvents,
    checkpoints,
    workspace,
    evidenceCards,
    claims,
    findings,
    decisions,
    inputHashes,
    limitations,
    engineVersion,
    provenance,
    verificationReports
  });
  const markdown = renderDossierMarkdown(bundle);
  return {
    bundle,
    markdown,
    files: {
      'run-bundle.json': serializeRunBundle(bundle),
      'research-dossier.md': markdown
    }
  };
}
