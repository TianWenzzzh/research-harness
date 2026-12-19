// 确定性角色执行器（Conductor / Scout / Methodologist / Analyst / Synthesizer / Reviewer）。
// 角色只能通过 ContextAssembler 装配的上下文读取已声明产物/证据，并通过 ToolRegistry 调用白名单工具写入产物。
// 不含任何网络/模型调用；文本与数字均由确定性代码从输入与真实统计结果生成。

import { CATEGORY_LABELS } from './evidence.js';
import { resolvePath } from './verifier.js';
import { buildDossierCharts, buildEvidenceSourceTable, buildVerificationSummary } from './dossier-content.js';
import { dedupeLimitations } from './limitations.js';

const CAUSAL_TERMS = ['导致', '决定', '造成', '直接提高', '直接提升', '必然', '证明', '主要原因', '因果'];
const NEGATION_RE = /不|并非|无法|不能|不可|避免|未/;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/** 产物 payload 中只保留决定的业务字段（时间戳留在 SessionLog/RunBundle decisions，保证回放产物哈希稳定）。 */
function stripDecisionTimestamps(decisions) {
  return clone(decisions ?? []).map((d) => {
    if (d && typeof d === 'object') {
      const { at, ...rest } = d;
      return rest;
    }
    return d;
  });
}

function fmt(value, digits = 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return value.toFixed(digits);
}

function fmtP(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (value < 0.0001) return '< 0.0001';
  return value.toFixed(4);
}

function fmtPExpression(value) {
  const text = fmtP(value);
  return text.startsWith('<') ? `p ${text}` : `p = ${text}`;
}

function latestArtifact(context, type) {
  const list = context.artifactList.filter((a) => a.type === type);
  if (list.length === 0) return null;
  return [...list].sort((a, b) => a.version - b.version).at(-1);
}

function callTool(tools, roleId, toolName, args) {
  return tools.call({ toolName, roleId, args });
}

function writeArtifact(tools, roleId, { logicalKey, type, sourceIds = [], payload }) {
  return callTool(tools, roleId, 'write_artifact', {
    logicalKey,
    type,
    producedBy: roleId,
    sourceIds,
    payload
  });
}

const QUESTION_DOMAIN_TERMS = Object.freeze([
  '数学', '成绩', '分数', '学业', '学生', '学习时间', '学习习惯', '缺勤', '家庭', '父母',
  '教育', '升学', '学校', '课程', '高中生', '中学', '期末', '最终成绩',
  'math', 'mathematics', 'grade', 'grades', 'score', 'scores', 'student', 'students',
  'studytime', 'study time', 'school', 'academic', 'performance', 'absences',
  'failures', 'higher', 'family', 'parents'
]);

/** 判断研究问题是否落在当前内置数据集的字段/领域范围内；无法支撑时必须显式降级。 */
export function assessQuestionSupport(question, datasetMeta = {}) {
  const q = typeof question === 'string' ? question.trim() : '';
  if (q === '') return { supported: false, reason: '未提供研究问题' };
  const lower = q.toLowerCase();
  const columns = Array.isArray(datasetMeta.columns) ? datasetMeta.columns : [];
  for (const col of columns) {
    if (typeof col !== 'string' || col.length < 2) continue;
    const escaped = col.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(lower)) {
      return { supported: true, reason: `问题命中内置数据集字段：${col}` };
    }
  }
  const hit = QUESTION_DOMAIN_TERMS.find((term) => lower.includes(term));
  if (hit) return { supported: true, reason: `问题命中内置数据领域关键词：${hit}` };
  return { supported: false, reason: '问题主题不在当前内置数据集的字段与领域范围内' };
}

function buildReportTitle(mission, support, question) {
  if (!support.supported) return `${question}（内置演示数据不支持，已降级说明）`;
  const title = typeof mission.title === 'string' && mission.title.trim() !== '' ? mission.title.trim() : '';
  if (title === '') return question || '针对所提问题的研究备忘';
  return title.replace(/（Study Agent 内置演示任务）$/, '').trim();
}

export function findCausalOverreach(text) {
  if (typeof text !== 'string') return null;
  const paragraphs = text.split(/\r?\n/);
  for (const paragraph of paragraphs) {
    const sentences = paragraph.split(/[。；;！!？?]/).map((s) => s.trim()).filter((s) => s.length > 0);
    for (const sentence of sentences) {
      const matched = CAUSAL_TERMS.find((term) => sentence.includes(term));
      if (matched && !NEGATION_RE.test(sentence)) return sentence;
    }
  }
  return null;
}

// ---------------- FRAME / Conductor ----------------

export function runFrameAgent({ context, tools }) {
  const task = context.task ?? {};
  const mission = task.mission ?? {};
  const datasetMeta = task.datasetMeta ?? {};
  const question = typeof mission.question === 'string' ? mission.question : '';
  const support = assessQuestionSupport(question, datasetMeta);
  const rowCount = Number.isInteger(datasetMeta.rowCount)
    ? datasetMeta.rowCount
    : (Number.isInteger(datasetMeta.rowCountExpected) ? datasetMeta.rowCountExpected : null);
  const rowText = rowCount === null ? '未知' : rowCount;
  const datasetName = datasetMeta.name
    ?? (Array.isArray(mission.inputs?.datasets) ? mission.inputs.datasets[0] : null)
    ?? '内置数据集';
  const reportTitle = buildReportTitle(mission, support, question);
  const defaultScope = [
    `使用内置数据集 ${datasetName}（N=${rowText}）做确定性描述统计、Pearson 相关与分组均值比较`,
    '证据卡按真实公开/演示语料等类别标注；草稿每条事实与数字主张可追溯到证据卡或分析产物',
    '审稿后必须经过 REVIEW 与 FINALIZE 之间的人工闸门决定，再生成研究档案与可回放 RunBundle'
  ];
  const missionScope = Array.isArray(mission.scope) && mission.scope.length > 0
    ? mission.scope.map((line) => (typeof line === 'string' ? line.replace(/N=\d+/g, `N=${rowText}`) : line))
    : defaultScope;
  const scope = support.supported
    ? missionScope
    : [
      `所提研究问题“${question}”不在当前内置数据集 ${datasetName}（N=${rowText}）可支持范围内`,
      '本次仍按固定 7 阶段运行内置数据集的确定性流程用于机制演示；草稿与主张明确标注为降级说明，不构成对该问题的回答',
      '审稿后必须经过 REVIEW 与 FINALIZE 之间的人工闸门决定，再生成研究档案与可回放 RunBundle'
    ];
  const nonGoals = clone(mission.nonGoals ?? []);
  if (!support.supported) nonGoals.push('不伪造针对所提研究问题的证据、引用或结论');
  const payload = {
    brand: 'Study Agent',
    missionId: mission.id,
    title: support.supported ? (typeof mission.title === 'string' && mission.title.trim() !== '' ? mission.title : reportTitle) : `研究任务：${question}`,
    reportTitle,
    question,
    scope,
    nonGoals,
    deliverable: mission.deliverable,
    dataset: {
      name: datasetName,
      id: datasetMeta.id ?? null,
      rowCount,
      columnCount: Number.isInteger(datasetMeta.columnCount) ? datasetMeta.columnCount : null
    },
    questionSupport: support,
    phases: clone(task.phases ?? []),
    hypotheses: support.supported
      ? [
        { id: 'H1', text: '学习时间与数学最终成绩存在观察性关联（非因果）', status: 'to_test' },
        { id: 'H2', text: 'G2 前测成绩与 G3 最终成绩存在相关（描述性）', status: 'to_test' },
        { id: 'H3', text: '家庭支持与数学成绩可能存在关联，需可核对证据检验', status: 'to_test' }
      ]
      : [
        { id: 'H1', text: '当前内置演示数据无法直接检验该研究问题，需要补充可核对的数据与证据卡', status: 'needs_data' }
      ],
    ethics: [
      '观察性数据仅作聚合统计，不做个体预测或再识别',
      '相关不等于因果，不输出因果结论'
    ],
    limitations: [
      `样本来自内置数据集 ${datasetName}（N=${rowText}），不可外推到其他国家、学段或学校`,
      support.supported
        ? 'G1/G2 为前测成绩，与 G3 同属成绩记录，解释时需谨慎'
        : `当前内置演示数据不支持回答该研究问题：${support.reason}；相关统计仅为内置数据集机制演示，不能作为该问题的结论`
    ],
    inputs: {
      datasets: clone(mission.inputs?.datasets ?? []),
      datasetName: task.datasetMeta?.name ?? null,
      rowCount,
      evidenceSource: task.evidenceSource ?? null,
      evidenceCardCount: task.evidenceCardCount ?? 0
    },
    governance: [
      '人工闸门位于 REVIEW 与 FINALIZE 之间，必须由人决定',
      '证据卡类别强制标注；非 real_public 不支撑 supported 结论',
      '零外网、零模型 Key、确定性可回放'
    ]
  };
  const artifact = writeArtifact(tools, 'conductor', {
    logicalKey: 'art-mission-brief',
    type: 'mission_brief',
    sourceIds: [],
    payload
  });
  return { roleId: 'conductor', phase: 'FRAME', artifactIds: [artifact.id] };
}

// ---------------- SCOUT ----------------

export function runScoutAgent({ context, tools }) {
  const task = context.task ?? {};
  const query = task.query ?? '数学成绩 学习时间 家庭支持 数据集 背景';
  const limit = task.limit ?? 6;
  const search = callTool(tools, 'scout', 'search_evidence', { query, limit });
  const cards = [];
  for (const item of search.items) {
    const card = context.evidence[item.id] ?? callTool(tools, 'scout', 'read_evidence', { id: item.id });
    cards.push(card);
  }
  const categoryCounts = {};
  for (const card of cards) categoryCounts[card.category] = (categoryCounts[card.category] ?? 0) + 1;
  const payload = {
    query,
    requestedLimit: limit,
    catalogTotal: search.total,
    count: cards.length,
    cards: clone(cards),
    categoryCounts,
    policy: '证据卡逐张标注 category/relevance/source/quote/sourceHash；非 real_public 最多支撑 weak/needs_evidence'
  };
  const artifact = writeArtifact(tools, 'scout', {
    logicalKey: 'art-evidence-set',
    type: 'evidence_set',
    sourceIds: cards.map((c) => c.id),
    payload
  });
  return { roleId: 'scout', phase: 'SCOUT', artifactIds: [artifact.id], cards };
}

// ---------------- DESIGN / Methodologist ----------------

export function runMethodologistAgent({ context, tools }) {
  const brief = latestArtifact(context, 'mission_brief');
  const evidenceSet = latestArtifact(context, 'evidence_set');
  if (!brief || !evidenceSet) throw new Error('Methodologist 缺少 mission_brief 或 evidence_set 上下文');
  const evidenceIds = (evidenceSet.payload.cards ?? []).map((c) => c.id);
  const support = brief.payload.questionSupport ?? { supported: true, reason: '' };
  const dataset = brief.payload.dataset ?? {};
  const rowText = Number.isInteger(dataset.rowCount) ? dataset.rowCount : '未知';
  const datasetName = dataset.name ?? '内置数据集';
  const limitations = [
    '观察性数据：仅支持相关/关联分析，不能推断因果关系。',
    `样本来自内置数据集 ${datasetName}（N=${rowText}），不能外推到其他国家、学段或学校。`,
    '变量含自报问卷信息（学习习惯、家庭背景等），可能存在自报偏差与测量误差。',
    'G1/G2 为前两期成绩，与 G3 同属成绩记录，不能当作可干预的“原因”。',
    '有序分类变量（如 studytime 1–4）按数值计算 Pearson 相关仅作探索性描述。'
  ];
  if (support.supported === false) {
    limitations.unshift(`当前研究问题不在内置演示数据支持范围内（${support.reason || '主题不匹配'}）；以下设计与统计仅演示内置数据集，不构成对该问题的回答。`);
  }
  const payload = {
    question: brief.payload.question,
    questionSupport: clone(support),
    dataset: clone(dataset),
    design: 'observational_secondary_analysis',
    causalInference: false,
    target: { name: 'G3', description: '数学课程最终成绩（0–20 分制）', type: 'numeric' },
    variables: {
      outcome: ['G3'],
      pretests: ['G1', 'G2'],
      candidateNumeric: ['age', 'Medu', 'Fedu', 'traveltime', 'studytime', 'failures', 'famrel', 'freetime', 'goout', 'Dalc', 'Walc', 'health', 'absences', 'G1', 'G2'],
      candidateCategorical: ['school', 'sex', 'address', 'famsize', 'Pstatus', 'Mjob', 'Fjob', 'reason', 'guardian', 'schoolsup', 'famsup', 'paid', 'activities', 'nursery', 'higher', 'internet', 'romantic']
    },
    analysisPlan: [
      { id: 'A1', method: 'dataset_profile', description: '统计行数、列数、列类型与缺失计数' },
      { id: 'A2', method: 'descriptive', description: '报告目标变量 G3 的 n、缺失、均值、中位数、样本标准差、最小/最大值' },
      { id: 'A3', method: 'pearson_correlation', description: '计算候选数值特征与 G3 的 Pearson 相关与双侧 p 值；逐对剔除缺失/非数值，报告 n 与缺失对数；仅解释为关联' },
      { id: 'A4', method: 'group_means', description: '按二分类变量比较 G3 分组均值与样本量；仅作描述性比较' }
    ],
    missingStrategy: 'pairwise_complete',
    missingNote: '相关按逐对剔除空值/非数值（不填补），分组按组内可用样本计算；每个结果都报告 n 与缺失说明',
    limitations,
    evidencePolicy: '非 real_public 证据卡最多支撑 weak/needs_evidence，不得支撑 supported 文献事实结论',
    evidenceIds
  };
  const artifact = writeArtifact(tools, 'methodologist', {
    logicalKey: 'art-protocol',
    type: 'protocol',
    sourceIds: [brief.id, evidenceSet.id, ...evidenceIds],
    payload
  });
  return { roleId: 'methodologist', phase: 'DESIGN', artifactIds: [artifact.id] };
}

// ---------------- ANALYZE / Analyst ----------------

export function runAnalystAgent({ context, tools }) {
  const task = context.task ?? {};
  const protocol = latestArtifact(context, 'protocol');
  if (!protocol) throw new Error('Analyst 缺少 protocol 上下文');
  const datasetName = task.datasetName;
  if (typeof datasetName !== 'string' || datasetName.trim() === '') throw new Error('Analyst 缺少数据集名称');
  const datasetRefId = task.datasetRefId ?? datasetName;
  const parsed = callTool(tools, 'analyst', 'parse_csv', { dataset: datasetName });
  const profile = callTool(tools, 'analyst', 'dataset_profile', { dataset: datasetName });
  if (parsed.rowCount !== profile.rowCount) throw new Error('parse_csv 与 dataset_profile 行数不一致');
  const profileArtifact = writeArtifact(tools, 'analyst', {
    logicalKey: 'art-dataset-profile',
    type: 'dataset_profile',
    sourceIds: [protocol.id, datasetRefId],
    payload: profile
  });
  const features = protocol.payload.variables.candidateNumeric;
  const groupVariables = ['school', 'sex', 'address', 'schoolsup', 'famsup', 'paid', 'higher'];
  const stats = callTool(tools, 'analyst', 'compute_stats', {
    dataset: datasetName,
    target: protocol.payload.target.name,
    features,
    groupVariables
  });
  const analysisPayload = {
    ...stats,
    datasetId: profile.datasetId,
    features: [...features],
    groupVariables: [...groupVariables],
    method: 'deterministic_stats_v1',
    note: '相关不等于因果；观察性数据；每个统计量均报告 n 与缺失值处理说明',
    limitations: clone(protocol.payload.limitations ?? []),
    provenance: clone(profile.provenance ?? {})
  };
  const analysisArtifact = writeArtifact(tools, 'analyst', {
    logicalKey: 'art-analysis',
    type: 'analysis',
    sourceIds: [protocol.id, profileArtifact.id, datasetRefId],
    payload: analysisPayload
  });
  return { roleId: 'analyst', phase: 'ANALYZE', artifactIds: [profileArtifact.id, analysisArtifact.id] };
}

// ---------------- DRAFT / Synthesizer ----------------

function buildClaims({ analysis, cards, analysisId, brief = null, revisionContext = null }) {
  const a = analysis.payload;
  const realPublicCardIds = new Set(cards.filter((c) => c.category === 'real_public').map((c) => c.id));
  const demoCards = cards.filter((c) => c.category !== 'real_public');
  const claims = [];
  let counter = 0;
  const nextId = () => `clm-${String(++counter).padStart(3, '0')}`;
  const support = brief?.payload?.questionSupport ?? { supported: true };
  const degradedPrefix = support.supported === false ? '【内置演示证据，不构成对所提问题的回答】' : '';

  for (const card of cards) {
    const isReal = card.category === 'real_public';
    const label = CATEGORY_LABELS[card.category] ?? card.category;
    claims.push({
      id: nextId(),
      text: isReal
        ? `${degradedPrefix}证据卡「${card.title}」（${label}）记录：${card.quote}`
        : `${degradedPrefix}非真实公开语料「${card.title}」（${label}）仅作背景示例，不作为真实文献结论：${card.quote}`,
      section: 'evidence',
      claimType: 'empirical',
      evidenceIds: [card.id],
      artifactIds: [],
      verification: isReal ? 'supported' : 'weak',
      note: isReal ? `来源类别：real_public；来源：${card.source}` : `类别：${card.category}，按契约不支撑 supported 结论`,
      numberRefs: []
    });
  }

  const summary = a.summary;
  claims.push({
    id: nextId(),
    text: `在 n = ${summary.n} 名学生的数学课程数据中，最终成绩 G3 的均值 = ${fmt(summary.mean)}，中位数 = ${fmt(summary.median)}，样本标准差 = ${fmt(summary.stdev)}（范围 ${summary.min}–${summary.max}；缺失 ${summary.missing} 条，采用 ${a.missingStrategy} 策略）。`,
    section: 'results',
    claimType: 'empirical',
    evidenceIds: [],
    artifactIds: [analysisId],
    verification: 'supported',
    note: '数字来自确定性分析产物，逐项可回溯 numberRefs',
    numberRefs: [
      { name: 'summary.n', value: summary.n, sourceArtifactId: analysisId, sourcePath: 'summary.n' },
      { name: 'summary.mean', value: summary.mean, sourceArtifactId: analysisId, sourcePath: 'summary.mean' },
      { name: 'summary.median', value: summary.median, sourceArtifactId: analysisId, sourcePath: 'summary.median' },
      { name: 'summary.stdev', value: summary.stdev, sourceArtifactId: analysisId, sourcePath: 'summary.stdev' },
      { name: 'summary.missing', value: summary.missing, sourceArtifactId: analysisId, sourcePath: 'summary.missing' }
    ]
  });

  const addCorrelationClaim = (feature, { ordinalNote = false } = {}) => {
    const c = a.correlations?.[feature];
    if (!c || c.status !== 'ok') return;
    const extra = ordinalNote ? '有序等级按数值计算，仅作探索性关联描述；' : '';
    claims.push({
      id: nextId(),
      text: `${feature} 与最终成绩 G3 的 Pearson 相关系数 r = ${fmt(c.r, 3)}（n = ${c.n}，双侧 ${fmtPExpression(c.pValue)}，缺失对数 ${c.missingPairs}）；${extra}该结果为观察性关联，不代表因果关系。`,
      section: 'results',
      claimType: 'empirical',
      evidenceIds: [],
      artifactIds: [analysisId],
      verification: 'supported',
      note: '相关不等于因果；数字来自 analysis 产物',
      numberRefs: [
        { name: `correlations.${feature}.r`, value: c.r, sourceArtifactId: analysisId, sourcePath: `correlations.${feature}.r` },
        { name: `correlations.${feature}.n`, value: c.n, sourceArtifactId: analysisId, sourcePath: `correlations.${feature}.n` },
        { name: `correlations.${feature}.pValue`, value: c.pValue, sourceArtifactId: analysisId, sourcePath: `correlations.${feature}.pValue` }
      ]
    });
  };
  addCorrelationClaim('G2');
  addCorrelationClaim('studytime', { ordinalNote: true });
  addCorrelationClaim('failures');

  const higher = a.groupComparisons?.higher;
  if (higher?.groups?.yes && higher?.groups?.no) {
    const yes = higher.groups.yes;
    const no = higher.groups.no;
    claims.push({
      id: nextId(),
      text: `按是否希望接受高等教育（higher）分组：yes 组 G3 均值 = ${fmt(yes.mean)}（n = ${yes.n}），no 组 = ${fmt(no.mean)}（n = ${no.n}）；差异为描述性关联，不代表因果。`,
      section: 'results',
      claimType: 'empirical',
      evidenceIds: [],
      artifactIds: [analysisId],
      verification: 'supported',
      note: '分组为观察性描述比较',
      numberRefs: [
        { name: 'groupComparisons.higher.groups.yes.mean', value: yes.mean, sourceArtifactId: analysisId, sourcePath: 'groupComparisons.higher.groups.yes.mean' },
        { name: 'groupComparisons.higher.groups.yes.n', value: yes.n, sourceArtifactId: analysisId, sourcePath: 'groupComparisons.higher.groups.yes.n' },
        { name: 'groupComparisons.higher.groups.no.mean', value: no.mean, sourceArtifactId: analysisId, sourcePath: 'groupComparisons.higher.groups.no.mean' },
        { name: 'groupComparisons.higher.groups.no.n', value: no.n, sourceArtifactId: analysisId, sourcePath: 'groupComparisons.higher.groups.no.n' }
      ]
    });
  }

  // 演示任务的待审稿推断（Reviewer 必须拦截）：把观察性关联写成因果 + 无依据概括
  claims.push({
    id: nextId(),
    text: '学习时间越长，数学成绩越高，因此增加学习时间可以直接提高数学成绩。',
    section: 'discussion',
    claimType: 'empirical',
    evidenceIds: demoCards.map((c) => c.id),
    artifactIds: [analysisId],
    verification: 'needs_evidence',
    note: '演示初稿的待审稿推断：可能把观察性关联写成因果，等待 Reviewer 与人工闸门处理',
    numberRefs: []
  });
  claims.push({
    id: nextId(),
    text: '家庭支持是决定数学成绩差异的主要原因。',
    section: 'discussion',
    claimType: 'empirical',
    evidenceIds: [],
    artifactIds: [],
    verification: 'needs_evidence',
    note: '无证据支撑的待验证主张（演示评审阻断用例）',
    numberRefs: []
  });

  if (support.supported === false) {
    const question = brief.payload.question ?? '';
    const dataset = brief.payload.dataset ?? {};
    const rowText = Number.isInteger(dataset.rowCount) ? dataset.rowCount : '未知';
    const summaryObj = summary ?? {};
    claims.push({
      id: nextId(),
      text: `【降级说明】所提研究问题「${question}」无法由当前内置演示数据（${dataset.name ?? '内置数据集'}，N=${rowText}）支持；以上内置演示证据与统计不构成对该问题的回答，也未伪造针对该问题的证据或结论。`,
      section: 'limitation',
      claimType: 'limitation',
      evidenceIds: [],
      artifactIds: [analysisId],
      verification: 'weak',
      note: `明确降级：${support.reason || '问题超出内置数据范围'}`,
      numberRefs: Number.isInteger(summaryObj.n)
        ? [{ name: 'summary.n', value: summaryObj.n, sourceArtifactId: analysisId, sourcePath: 'summary.n' }]
        : []
    });
  }

  if (!revisionContext) return { claims, realPublicCardIds };
  return { claims, realPublicCardIds };
}

function renderDraftMarkdown({ claims, cards, protocol, analysis, brief, versionLabel, revisionNote, question }) {
  const briefPayload = brief?.payload ?? {};
  const reportTitle = briefPayload.reportTitle
    || (typeof briefPayload.title === 'string' && briefPayload.title.trim() !== '' ? briefPayload.title : null)
    || question || '针对所提问题的研究备忘';
  const dataset = briefPayload.dataset ?? {};
  const rowText = Number.isInteger(dataset.rowCount) ? dataset.rowCount : '未知';
  const datasetName = dataset.name ?? '内置数据集';
  const scopeLines = Array.isArray(briefPayload.scope) && briefPayload.scope.length > 0
    ? briefPayload.scope.join('；')
    : `内置演示数据集 ${datasetName}（N=${rowText}）的确定性描述统计、Pearson 相关与分组均值比较`;
  const nonGoalLines = Array.isArray(briefPayload.nonGoals) && briefPayload.nonGoals.length > 0
    ? briefPayload.nonGoals.join('；')
    : '不做因果推断、不做个体预测或再识别、不把演示语料当作真实文献';
  const lines = [];
  lines.push(`# 研究备忘：${reportTitle}（${versionLabel}）`);
  lines.push('');
  lines.push(`> Study Agent 内置演示任务草稿 · ${revisionNote} · 相关不等于因果`);
  lines.push('');
  lines.push('## 1. 研究问题与范围');
  lines.push('');
  lines.push(`- 研究问题：${briefPayload.question || question || '（未提供研究问题）'}`);
  lines.push(`- 范围：${scopeLines}`);
  lines.push(`- 非目标：${nonGoalLines}`);
  lines.push('');

  const sectionBlock = (title, section) => {
    lines.push(`## ${title}`);
    lines.push('');
    const list = claims.filter((c) => c.section === section);
    if (list.length === 0) {
      lines.push('（无）');
    } else {
      for (const claim of list) {
        const refs = [];
        if (claim.evidenceIds?.length) refs.push(`证据：${claim.evidenceIds.join(', ')}`);
        if (claim.artifactIds?.length) refs.push(`产物：${claim.artifactIds.join(', ')}`);
        lines.push(`- [${claim.id}] ${claim.text}（${refs.join('；') || '无引用'}；核验：${claim.verification}）`);
      }
    }
    lines.push('');
  };

  sectionBlock('2. 证据小结', 'evidence');
  lines.push('## 3. 研究设计');
  lines.push('');
  lines.push(`- 设计类型：${protocol.payload.design}（causalInference = ${String(protocol.payload.causalInference)}）`);
  lines.push(`- 目标变量：${protocol.payload.target.name}（${protocol.payload.target.description}）`);
  lines.push(`- 缺失值策略：${protocol.payload.missingStrategy} — ${protocol.payload.missingNote}`);
  lines.push('- 分析计划：');
  for (const plan of protocol.payload.analysisPlan) lines.push(`  - ${plan.id} ${plan.method}：${plan.description}`);
  lines.push('');
  sectionBlock('4. 数据分析结果', 'results');
  sectionBlock('5. 讨论与解释', 'discussion');
  sectionBlock('6. 待验证假设（未纳入结论）', 'open_questions');
  lines.push('## 7. 已知局限');
  lines.push('');
  for (const lim of protocol.payload.limitations ?? []) lines.push(`- ${lim}`);
  lines.push('- 相关不等于因果：全部统计结果均来自观察性数据。');
  lines.push('');
  lines.push('## 8. 参考来源');
  lines.push('');
  for (const card of cards) {
    const label = CATEGORY_LABELS[card.category] ?? card.category;
    lines.push(`- [${card.id}] ${card.title} — ${card.source}（类别：${label} / ${card.category}）`);
  }
  lines.push(`- 数据集：${analysis.payload.provenance?.citation ?? 'UCI Student Performance（见 dataset_profile）'}`);
  lines.push('');
  return lines.join('\n');
}

export function runSynthesizerAgent({ context, tools }) {
  const brief = latestArtifact(context, 'mission_brief');
  const evidenceSet = latestArtifact(context, 'evidence_set');
  const protocol = latestArtifact(context, 'protocol');
  const datasetProfile = latestArtifact(context, 'dataset_profile');
  const analysis = latestArtifact(context, 'analysis');
  if (!brief || !evidenceSet || !protocol || !datasetProfile || !analysis) {
    throw new Error('Synthesizer 上下文缺少必需产物');
  }
  const cards = clone(evidenceSet.payload.cards ?? []);
  const { claims } = buildClaims({ analysis, cards, analysisId: analysis.id, brief });
  const evidenceIds = cards.map((c) => c.id);
  const ledger = writeArtifact(tools, 'synthesizer', {
    logicalKey: 'art-claim-ledger',
    type: 'claim_ledger',
    sourceIds: [evidenceSet.id, protocol.id, datasetProfile.id, analysis.id, ...evidenceIds],
    payload: {
      claims: clone(claims),
      generatedFrom: {
        missionBriefId: brief.id,
        evidenceSetId: evidenceSet.id,
        protocolId: protocol.id,
        datasetProfileId: datasetProfile.id,
        analysisId: analysis.id
      },
      missingStrategy: analysis.payload.missingStrategy,
      causalInference: false,
      note: '主张台账：每条主张挂 evidenceIds/artifactIds 或标记 needs_evidence；不得把无依据主张标为 supported'
    }
  });
  const markdown = renderDraftMarkdown({
    claims,
    cards,
    protocol,
    analysis,
    brief,
    versionLabel: 'v1',
    revisionNote: '初稿：待 Reviewer 审稿与人工闸门处理',
    question: brief.payload.question
  });
  const reportTitle = brief.payload.reportTitle
    || (typeof brief.payload.title === 'string' && brief.payload.title.trim() !== '' ? brief.payload.title : '针对所提问题的研究备忘');
  const draft = writeArtifact(tools, 'synthesizer', {
    logicalKey: 'art-draft',
    type: 'draft',
    sourceIds: [ledger.id, evidenceSet.id, protocol.id, datasetProfile.id, analysis.id, ...evidenceIds],
    payload: {
      title: `研究备忘：${reportTitle}`,
      versionLabel: 'v1',
      markdown,
      claimIds: claims.map((c) => c.id),
      evidenceIds,
      artifactIds: [ledger.id, evidenceSet.id, protocol.id, datasetProfile.id, analysis.id],
      missingStrategy: analysis.payload.missingStrategy,
      causalInference: false,
      limitations: clone(protocol.payload.limitations ?? []),
      revisionNote: '初稿：待 Reviewer 审稿与人工闸门处理'
    }
  });
  return { roleId: 'synthesizer', phase: 'DRAFT', artifactIds: [ledger.id, draft.id], claims };
}

export function runSynthesizerRevision({ context, tools }) {
  const task = context.task ?? {};
  const decisions = task.decisions ?? [];
  const brief = latestArtifact(context, 'mission_brief');
  const evidenceSet = latestArtifact(context, 'evidence_set');
  const protocol = latestArtifact(context, 'protocol');
  const datasetProfile = latestArtifact(context, 'dataset_profile');
  const analysis = latestArtifact(context, 'analysis');
  const prevLedger = latestArtifact(context, 'claim_ledger');
  const prevDraft = latestArtifact(context, 'draft');
  const review = latestArtifact(context, 'review');
  if (!prevLedger || !prevDraft || !analysis || !evidenceSet || !protocol) {
    throw new Error('Synthesizer revision 上下文缺少必需产物');
  }
  const cards = clone(evidenceSet.payload.cards ?? []);
  const realPublicCardIds = new Set(cards.filter((c) => c.category === 'real_public').map((c) => c.id));
  const claims = clone(prevLedger.payload.claims ?? []);
  const originalClaimTexts = new Map(claims.map((c) => [c.id, c.text]));
  const findingsById = new Map((review?.payload.findings ?? []).map((f) => [f.id, f]));
  const analysisId = analysis.id;
  const study = analysis.payload.correlations?.studytime;
  const degradedSupport = brief?.payload?.questionSupport?.supported === false;
  let changed = false;
  const changeNotes = [];

  for (const decision of decisions) {
    if (decision.action !== 'accept_fix' && decision.action !== 'edit') continue;
    const finding = findingsById.get(decision.findingId);
    if (!finding) continue;
    const claim = claims.find((c) => c.id === finding.claimId);
    if (!claim) continue;
    changed = true;
    changeNotes.push(`${finding.id}:${decision.action}`);

    if (decision.action === 'edit' && typeof decision.editedText === 'string' && decision.editedText.trim() !== '') {
      claim.text = decision.editedText.trim();
      claim.note = `手动改写（${finding.id}）：${decision.reason || '手动修改'}`;
      if (claim.verification === 'supported' && (claim.evidenceIds?.length ?? 0) === 0 && (claim.artifactIds?.length ?? 0) === 0) {
        claim.verification = 'needs_evidence';
      }
      if (claim.verification === 'supported') {
        claim.evidenceIds = (claim.evidenceIds ?? []).filter((id) => realPublicCardIds.has(id));
      }
      continue;
    }

    const overreachSentence = findCausalOverreach(claim.text);
    if (finding.category === 'overreach' || overreachSentence) {
      if (degradedSupport) {
        claim.text = '该内置演示主张仅为观察性关联，不能推断因果关系；且内置演示数据不支持所提研究问题，不构成结论。';
        claim.numberRefs = [];
        claim.verification = 'weak';
      } else if (study && study.status === 'ok') {
        claim.text = `学习时间与数学成绩存在观察性关联（r = ${fmt(study.r, 3)}，n = ${study.n}），但观察性数据不能推断因果关系。`;
        claim.numberRefs = [
          { name: 'correlations.studytime.r', value: study.r, sourceArtifactId: analysisId, sourcePath: 'correlations.studytime.r' },
          { name: 'correlations.studytime.n', value: study.n, sourceArtifactId: analysisId, sourcePath: 'correlations.studytime.n' }
        ];
        claim.verification = 'supported';
      } else {
        claim.text = '该关系仅为观察性关联，不能推断因果关系。';
        claim.verification = 'needs_evidence';
        claim.numberRefs = [];
      }
      claim.artifactIds = [...new Set([...(claim.artifactIds ?? []), analysisId])];
      claim.evidenceIds = (claim.evidenceIds ?? []).filter((id) => realPublicCardIds.has(id));
      claim.section = 'discussion';
      claim.claimType = 'empirical';
      claim.note = `已按 ${finding.id} 改写为关联表述（不代表因果）`;
      continue;
    }

    if (finding.category === 'no_evidence') {
      const originalText = originalClaimTexts.get(claim.id) || claim.text;
      const evidenceCount = (claim.evidenceIds ?? []).length;
      const artifactCount = (claim.artifactIds ?? []).length;
      const corrFeatures = [...new Set((claim.numberRefs ?? [])
        .map((ref) => (ref && typeof ref.sourcePath === 'string' ? ref.sourcePath.match(/^correlations\.([^.]+)\./) : null))
        .filter(Boolean)
        .map((m) => m[1]))];
      const corrDescriptions = corrFeatures.map((feature) => {
        const corr = analysis.payload.correlations?.[feature];
        if (corr && corr.status === 'ok' && typeof corr.r === 'number') {
          return `${feature} 与最终成绩 G3 的观察性关联（r = ${fmt(corr.r, 3)}，n = ${corr.n}，不代表因果）`;
        }
        return `${feature} 的关联`;
      });
      const supportParts = [];
      if (corrDescriptions.length > 0) supportParts.push(`现有分析产物仅提供 ${corrDescriptions.join('；')}作为背景复算值`);
      else if (artifactCount > 0) supportParts.push('现有分析产物仅作背景参考');
      if (evidenceCount > 0) supportParts.push(`已挂接证据卡 ${evidenceCount} 张`);
      const supportText = supportParts.length > 0
        ? `${supportParts.join('，')}，不能作为该主题的证据或结论；${evidenceCount > 0 ? '' : '未挂接证据卡，'}需补充可核对证据后再讨论`
        : '该主题与研究问题的关系需要补充可核对证据后再讨论；当前没有证据卡或分析产物支持';
      claim.text = `待验证假设（原主张 ${claim.id}）：原主张内容「${originalText}」所指主题，${supportText}，不作为研究结论。`;
      claim.claimType = 'hypothesis';
      claim.verification = 'needs_evidence';
      claim.section = 'open_questions';
      claim.note = `已按 ${finding.id} 降级为待验证假设，未纳入结论`;
      continue;
    }

    if (finding.category === 'number_mismatch') {
      for (const ref of claim.numberRefs ?? []) {
        if (ref.sourceArtifactId === analysisId && typeof ref.sourcePath === 'string') {
          const resolved = resolvePath(analysis.payload, ref.sourcePath);
          if (resolved.found) ref.value = resolved.value;
        }
      }
      claim.note = `已按 ${finding.id} 校正数字引用`;
      continue;
    }

    if (finding.category === 'citation' || finding.category === 'limitation' || finding.category === 'methodology') {
      if (claim.verification === 'supported') {
        claim.evidenceIds = (claim.evidenceIds ?? []).filter((id) => realPublicCardIds.has(id));
        if ((claim.evidenceIds?.length ?? 0) === 0 && (claim.artifactIds?.length ?? 0) === 0) {
          claim.verification = 'needs_evidence';
        } else if (claim.evidenceIds.length === 0 && (claim.artifactIds?.length ?? 0) === 0) {
          claim.verification = 'needs_evidence';
        }
      }
      claim.note = `已按 ${finding.id} 修订引用/方法说明`;
      continue;
    }

    claim.verification = claim.verification === 'supported' ? 'weak' : 'needs_evidence';
    claim.note = `已按 ${finding.id} 调整核验状态`;
  }

  if (!changed) {
    return { roleId: 'synthesizer', phase: 'DRAFT', artifactIds: [], claims, changed: false };
  }

  const evidenceIds = cards.map((c) => c.id);
  const revisionNote = `人工闸门后修订（${changeNotes.join(', ')}）`;
  const ledger = writeArtifact(tools, 'synthesizer', {
    logicalKey: 'art-claim-ledger',
    type: 'claim_ledger',
    sourceIds: [prevLedger.id, evidenceSet.id, protocol.id, datasetProfile.id, analysis.id, ...evidenceIds],
    payload: {
      claims: clone(claims),
      generatedFrom: {
        missionBriefId: brief?.id,
        evidenceSetId: evidenceSet.id,
        protocolId: protocol.id,
        datasetProfileId: datasetProfile.id,
        analysisId: analysis.id
      },
      revisionOf: prevLedger.id,
      decisions: stripDecisionTimestamps(decisions),
      missingStrategy: analysis.payload.missingStrategy,
      causalInference: false,
      note: '按人工闸门决定修订的主张台账（新版本新 id，旧版本保留）'
    }
  });
  const markdown = renderDraftMarkdown({
    claims,
    cards,
    protocol,
    analysis,
    brief,
    versionLabel: 'v2',
    revisionNote,
    question: brief?.payload?.question
  });
  const revisionReportTitle = brief?.payload?.reportTitle
    || (typeof brief?.payload?.title === 'string' && brief.payload.title.trim() !== '' ? brief.payload.title : '针对所提问题的研究备忘');
  const draft = writeArtifact(tools, 'synthesizer', {
    logicalKey: 'art-draft',
    type: 'draft',
    sourceIds: [ledger.id, evidenceSet.id, protocol.id, datasetProfile.id, analysis.id, ...evidenceIds],
    payload: {
      title: `研究备忘：${revisionReportTitle}`,
      versionLabel: 'v2',
      markdown,
      claimIds: claims.map((c) => c.id),
      evidenceIds,
      artifactIds: [ledger.id, evidenceSet.id, protocol.id, datasetProfile.id, analysis.id],
      revisionOf: prevDraft.id,
      decisions: stripDecisionTimestamps(decisions),
      missingStrategy: analysis.payload.missingStrategy,
      causalInference: false,
      limitations: clone(protocol.payload.limitations ?? []),
      revisionNote
    }
  });
  return { roleId: 'synthesizer', phase: 'DRAFT', artifactIds: [ledger.id, draft.id], claims, changed: true };
}

// ---------------- REVIEW / Reviewer ----------------

const FAILURE_SEVERITY = Object.freeze({
  evidence_missing: 'blocker',
  no_evidence: 'blocker',
  category_not_real_public: 'blocker',
  number_mismatch: 'blocker',
  number_source_missing: 'blocker',
  number_source_unresolved: 'blocker',
  invalid_number_refs: 'blocker',
  evidence_invalid: 'blocker',
  stat_missing_n: 'major',
  stat_missing_strategy: 'major',
  invalid_verification: 'major',
  invalid_claim: 'major'
});

const FAILURE_CATEGORY = Object.freeze({
  evidence_missing: 'no_evidence',
  no_evidence: 'no_evidence',
  category_not_real_public: 'citation',
  number_mismatch: 'number_mismatch',
  number_source_missing: 'number_mismatch',
  number_source_unresolved: 'number_mismatch',
  invalid_number_refs: 'number_mismatch',
  evidence_invalid: 'citation',
  stat_missing_n: 'methodology',
  stat_missing_strategy: 'methodology',
  invalid_verification: 'other',
  invalid_claim: 'other'
});

const FAILURE_ACTION = Object.freeze({
  evidence_missing: '补充或校正为已存在的具体版本产物/证据卡引用',
  no_evidence: '补充可核对证据或分析产物；无法追溯则标 needs_evidence/unsupported',
  category_not_real_public: '演示/合成语料不得支撑 supported 结论，降级为 weak/needs_evidence 或人工显式 override',
  number_mismatch: '按 analysis 产物中的统计值校正数字与 numberRefs',
  stat_missing_n: '补充样本量 n 与缺失值处理说明后再进入草稿',
  stat_missing_strategy: '补充缺失值处理说明后再进入草稿'
});

export function runReviewerAgent({ context, tools }) {
  const draft = latestArtifact(context, 'draft');
  const ledger = latestArtifact(context, 'claim_ledger');
  const evidenceSet = latestArtifact(context, 'evidence_set');
  const protocol = latestArtifact(context, 'protocol');
  const analysis = latestArtifact(context, 'analysis');
  if (!draft || !ledger || !evidenceSet || !protocol || !analysis) {
    throw new Error('Reviewer 上下文缺少必需产物');
  }
  const claims = clone(ledger.payload.claims ?? []);
  const report = callTool(tools, 'reviewer', 'verify_claims', { claimLedgerId: ledger.id, draftId: draft.id });
  const findings = [];
  let counter = 0;
  const nextId = () => `fnd-${String(++counter).padStart(3, '0')}`;
  const seen = new Set();
  const addFinding = ({ claimId, severity, category, message, suggestedAction }) => {
    const key = `${claimId ?? ''}|${category}|${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    const finding = { id: nextId(), severity, category, message };
    if (claimId) finding.claimId = claimId;
    if (suggestedAction) finding.suggestedAction = suggestedAction;
    finding.status = 'open';
    findings.push(finding);
  };

  for (const failure of report.failures ?? []) {
    const severity = FAILURE_SEVERITY[failure.code] ?? 'major';
    const category = FAILURE_CATEGORY[failure.code] ?? 'other';
    addFinding({
      claimId: failure.claimId ?? undefined,
      severity,
      category,
      message: `${failure.code}: ${failure.message}`,
      suggestedAction: FAILURE_ACTION[failure.code] ?? '按审稿意见修订并复核'
    });
  }

  for (const claim of claims) {
    const overreachSentence = findCausalOverreach(claim.text);
    if (overreachSentence) {
      addFinding({
        claimId: claim.id,
        severity: 'blocker',
        category: 'overreach',
        message: `主张存在因果/过度推断措辞：“${overreachSentence}”；研究设计为观察性数据，相关不等于因果`,
        suggestedAction: '改为关联表述，保留样本量与局限说明，不得推断因果'
      });
    }
    const refs = [...(claim.evidenceIds ?? []), ...(claim.artifactIds ?? [])];
    const claimHasFinding = findings.some((f) => f.claimId === claim.id);
    if (claim.verification === 'unsupported' || (claim.verification === 'needs_evidence' && refs.length === 0)) {
      addFinding({
        claimId: claim.id,
        severity: 'blocker',
        category: 'no_evidence',
        message: `主张标为 ${claim.verification} 且缺少证据/产物支持：${claim.text}`,
        suggestedAction: '补充可核对证据卡或分析产物；否则不得进入定稿'
      });
    } else if ((claim.verification === 'needs_evidence' || claim.verification === 'weak') && !claimHasFinding) {
      addFinding({
        claimId: claim.id,
        severity: 'major',
        category: 'no_evidence',
        message: `主张核验状态为 ${claim.verification}，证据强度有限：${claim.text}`,
        suggestedAction: '补充更强证据或明确标为待验证假设'
      });
    }
    if (claim.verification === 'supported') {
      for (const evidenceId of claim.evidenceIds ?? []) {
        const card = (evidenceSet.payload.cards ?? []).find((c) => c.id === evidenceId);
        if (card && card.category !== 'real_public') {
          addFinding({
            claimId: claim.id,
            severity: 'blocker',
            category: 'citation',
            message: `supported 主张 ${claim.id} 引用了非 real_public 证据卡 ${card.id}（category=${card.category}）`,
            suggestedAction: '降级为 weak/needs_evidence，或由人类显式 override 并记录理由'
          });
        }
      }
    }
  }

  const summary = {
    total: findings.length,
    blockers: findings.filter((f) => f.severity === 'blocker').length,
    majors: findings.filter((f) => f.severity === 'major').length,
    minors: findings.filter((f) => f.severity === 'minor').length
  };
  const review = writeArtifact(tools, 'reviewer', {
    logicalKey: 'art-review',
    type: 'review',
    sourceIds: [draft.id, ledger.id, evidenceSet.id, protocol.id, analysis.id],
    payload: {
      findings: clone(findings),
      verificationReport: {
        status: report.status,
        checkedClaims: report.checkedClaims,
        failures: clone(report.failures ?? [])
      },
      checkedClaims: claims.map((c) => c.id),
      summary,
      reviewerRole: 'reviewer',
      policy: 'deterministic_review_rules_v1',
      note: 'Reviewer 不修改原始产物，只输出 finding 并阻塞人工闸门；open blocker 未清不得定稿'
    }
  });
  return { roleId: 'reviewer', phase: 'REVIEW', artifactIds: [review.id], findings };
}

export function runReviewerRevision({ context, tools }) {
  const task = context.task ?? {};
  const review = latestArtifact(context, 'review');
  const draft = latestArtifact(context, 'draft');
  const ledger = latestArtifact(context, 'claim_ledger');
  const evidenceSet = latestArtifact(context, 'evidence_set');
  const protocol = latestArtifact(context, 'protocol');
  const analysis = latestArtifact(context, 'analysis');
  if (!review || !draft || !ledger || !evidenceSet || !protocol || !analysis) {
    throw new Error('Reviewer revision 上下文缺少必需产物');
  }
  const findings = clone(task.findings ?? review.payload.findings ?? []);
  const decisions = stripDecisionTimestamps(task.decisions ?? []);
  const report = callTool(tools, 'reviewer', 'verify_claims', { claimLedgerId: ledger.id, draftId: draft.id });
  const summary = {
    total: findings.length,
    openBlockers: findings.filter((f) => f.severity === 'blocker' && f.status === 'open').length,
    resolved: findings.filter((f) => f.status === 'resolved').length,
    overridden: findings.filter((f) => f.status === 'overridden').length,
    dismissedWithReason: findings.filter((f) => f.status === 'dismissed_with_reason').length
  };
  const updated = writeArtifact(tools, 'reviewer', {
    logicalKey: 'art-review',
    type: 'review',
    sourceIds: [review.id, draft.id, ledger.id, evidenceSet.id, protocol.id, analysis.id],
    payload: {
      findings,
      verificationReport: {
        status: report.status,
        checkedClaims: report.checkedClaims,
        failures: clone(report.failures ?? [])
      },
      decisions,
      priorReviewId: review.id,
      summary,
      reviewerRole: 'reviewer',
      policy: 'deterministic_review_rules_v1',
      note: '人工闸门决定已写入 finding 状态（overridden 与 resolved 严格区分）'
    }
  });
  return { roleId: 'reviewer', phase: 'REVIEW', artifactIds: [updated.id], findings };
}

// ---------------- FINALIZE / Conductor ----------------

export function runFinalizeAgent({ context, tools }) {
  const task = context.task ?? {};
  const brief = latestArtifact(context, 'mission_brief');
  const evidenceSet = latestArtifact(context, 'evidence_set');
  const protocol = latestArtifact(context, 'protocol');
  const datasetProfile = latestArtifact(context, 'dataset_profile');
  const analysis = latestArtifact(context, 'analysis');
  const ledger = latestArtifact(context, 'claim_ledger');
  const draft = latestArtifact(context, 'draft');
  const review = latestArtifact(context, 'review');
  if (!brief || !evidenceSet || !protocol || !datasetProfile || !analysis || !ledger || !draft || !review) {
    throw new Error('Finalize 上下文缺少必需产物');
  }
  const cards = clone(evidenceSet.payload.cards ?? []);
  const claims = clone(ledger.payload.claims ?? []);
  const findings = clone(task.findings ?? review.payload.findings ?? []);
  const decisions = stripDecisionTimestamps(task.decisions ?? []);
  const rawLimitations = [];
  const pushLimit = (text) => {
    if (typeof text === 'string' && text.trim() !== '') rawLimitations.push(text);
  };
  for (const lim of protocol.payload.limitations ?? []) pushLimit(lim);
  for (const lim of analysis.payload.limitations ?? []) pushLimit(lim);
  for (const lim of task.extraLimitations ?? []) pushLimit(lim);
  pushLimit('相关不等于因果：全部统计结果来自观察性数据。');
  pushLimit('演示任务证据与数据来源均带类别与哈希；演示语料不代表真实文献。');
  const limitations = dedupeLimitations(rawLimitations);

  const dossierProvenance = clone(task.provenance ?? datasetProfile.payload.provenance ?? null);
  const charts = buildDossierCharts({
    analysis: analysis.payload,
    datasetProfile: datasetProfile.payload,
    provenance: dossierProvenance
  });
  const evidenceSources = buildEvidenceSourceTable(cards);
  const verificationSummary = buildVerificationSummary({
    evidenceCards: cards,
    claims,
    findings,
    decisions,
    reports: task.verification ?? null
  });

  const payload = {
    brand: 'Study Agent',
    schemaVersion: '0.2.1',
    engineVersion: task.engineVersion,
    missionId: brief.payload.missionId,
    title: brief.payload.title,
    question: brief.payload.question,
    scope: clone(brief.payload.scope ?? []),
    nonGoals: clone(brief.payload.nonGoals ?? []),
    deliverable: brief.payload.deliverable,
    phases: clone(task.phases ?? []),
    evidenceCards: cards,
    evidenceCount: cards.length,
    protocol: clone(protocol.payload),
    datasetProfile: clone(datasetProfile.payload),
    analysis: clone(analysis.payload),
    claims,
    findings,
    decisions,
    draft: {
      id: draft.id,
      version: draft.version,
      supersedes: draft.supersedes ?? null,
      markdown: draft.payload.markdown,
      revisionNote: draft.payload.revisionNote
    },
    charts,
    verificationSummary,
    evidenceSources,
    limitations,
    provenance: dossierProvenance,
    note: '本档案由 Study Agent 确定性运行时生成；相关不等于因果；演示数据/语料仅用于机制演示。'
  };
  const sourceIds = [
    brief.id,
    evidenceSet.id,
    protocol.id,
    datasetProfile.id,
    analysis.id,
    ledger.id,
    draft.id,
    review.id,
    ...cards.map((c) => c.id)
  ];
  const dossier = writeArtifact(tools, 'conductor', {
    logicalKey: 'art-dossier',
    type: 'dossier',
    sourceIds,
    payload
  });
  return { roleId: 'conductor', phase: 'FINALIZE', artifactIds: [dossier.id] };
}
