// Study Agent 生产工作台控制器（C2 对话优先 · 方案 A「S-Loop 双节点」）。
// 数据与状态全部来自内联的 T-06 Harness 运行时（ResearchRuntime / SessionLog / Workspace / Verifier / GateManager / Export）。
// 零外部请求、零模型调用、零 Node 内置模块依赖；所有文案与数字由运行时快照现算。

import { BUILT_IN_INPUTS } from './generated-data.js';
import { ResearchRuntime, WORKFLOW_STEPS } from '../harness/runtime.js';
import { compareRuns } from '../harness/replay.js';
import { CATEGORY_LABELS } from '../harness/evidence.js';
import { routeQuestion as routeText } from './routing.js';
import { buildQuickProfile, renderQuickProfileExtrasHTML } from './quick-profile.js';
import { renderDossierPreviewHTML } from './dossier-preview.js';
import { CATEGORY_ZH as EVIDENCE_CATEGORY_ZH, CLAIM_VERIFY_ZH, ACTION_ZH, SEVERITY_ZH, REPLAY_STATUS_ZH } from './dossier-preview.js';

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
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

function truncate(text, max) {
  const s = String(text == null ? '' : text);
  if (s.length <= max) return s;
  return `${s.slice(0, max)}…`;
}

const STAGE_DEFS = [
  { id: 'frame', phase: 'FRAME', num: '01', name: '界定问题', role: 'conductor', verb: '正在拆解研究问题与范围' },
  { id: 'scout', phase: 'SCOUT', num: '02', name: '证据侦察', role: 'scout', verb: '正在检索证据卡并标注相关性' },
  { id: 'design', phase: 'DESIGN', num: '03', name: '研究设计', role: 'methodologist', verb: '正在整理变量、分析计划与局限' },
  { id: 'analyze', phase: 'ANALYZE', num: '04', name: '数据分析', role: 'analyst', verb: '正在运行确定性统计' },
  { id: 'draft', phase: 'DRAFT', num: '05', name: '证据链草稿', role: 'synthesizer', verb: '正在写带引用主张与草稿' },
  { id: 'review', phase: 'REVIEW', num: '06', name: '审稿', role: 'reviewer', verb: '正在检查主张与证据' },
  { id: 'finalize', phase: 'FINALIZE', num: '07', name: '定稿与导出', role: 'conductor', verb: '正在生成研究档案' }
];

const ROLES = [
  { key: 'conductor', zh: '协调编排', en: 'Conductor', mono: '编' },
  { key: 'scout', zh: '证据侦察', en: 'Scout', mono: '侦' },
  { key: 'methodologist', zh: '研究设计', en: 'Methodologist', mono: '设' },
  { key: 'analyst', zh: '数据分析', en: 'Analyst', mono: '析' },
  { key: 'synthesizer', zh: '证据链草稿', en: 'Synthesizer', mono: '稿' },
  { key: 'reviewer', zh: '审稿', en: 'Reviewer', mono: '审' }
];

const STAGE_ROLE_INDEX = { frame: 0, scout: 1, design: 2, analyze: 3, draft: 4, review: 5, finalize: 0 };

const CATEGORY_ZH = {
  overreach: '过度推断',
  no_evidence: '无依据',
  number_mismatch: '数字不一致',
  citation: '引用',
  limitation: '局限',
  methodology: '方法',
  other: '其他'
};

const RELEVANCE_ZH = { high: '高', medium: '中', background: '背景', weak: '弱' };

// T-10C F-03：桌面工作台宽度（仅页面内存，不持久化）
const WB_WIDTH_MIN = 300;
const WB_WIDTH_MAX = 560;
const WB_WIDTH_DEFAULT = 348;
const WB_KEY_STEP = 16;
const WB_KEY_SHIFT_STEP = 48;

// T-15B/T-15C 首屏双入口、Composer 范围提示与路由文案（F-04 边界句逐字保留）
const EMPTY_INPUT_HINT = '请先输入研究问题，或选择「快速画像」/「证据链研究（内置演示）」';
const WELCOME_TITLE = '先选一种研究方式';
const WELCOME_LEAD = '离线版只有两种本地能力：内置证据链演示跑通 7 阶段；本地 CSV 只做画像与描述统计。其他问题暂不能离线运行。';
const WELCOME_BOUNDARY = '当前版本：科研协作 Harness + 内置数据分析演示。真实公开证据 3 条 UCI 来源 + 2 条演示语料（demo_corpus）；文献检索、论文全文写作、模型调用不在本版。';
const WELCOME_EXAMPLE = '可核验闭环微示例：clm-011 → ev-004（演示语料）+ 复算 r=0.098（n=395）→ 审稿拦过度推断 → 你决定 → 研究档案';
const WELCOME_MECHANISM_HEADING = '内置证据链演示能做什么';
const WELCOME_ENTRIES = [
  {
    id: 'btnQuickProfile',
    label: '快速画像（本地 CSV）',
    hint: '载入本地 CSV，只在浏览器内生成列类型、缺失计数与描述统计 · 不上传、不保存、不调用模型',
    ariaLabel: '快速画像（本地 CSV）：载入本地 CSV，仅做本地数据画像与描述统计',
    attr: 'data-quick-profile="1" data-entry="quick-profile"'
  },
  {
    id: 'btnLoadDemo',
    label: '证据链研究（内置演示）',
    hint: '载入内置示例任务：仅运行 UCI 数学成绩影响因素示例 · 7 阶段 · 离线 · 0 模型调用',
    ariaLabel: '证据链研究（内置演示）：运行内置 UCI 数学成绩影响因素 7 阶段演示',
    attr: 'data-load-demo="1" data-entry="builtin-demo"'
  }
];
const COMPOSER_ROUTE_NOTE = '提交前先判断：仅内置 UCI 示例可跑 7 阶段；本地 CSV 请用「快速画像」；其他科研问题当前离线不可运行。';
const QUICK_RESULT_NOTE = '以上仅为本地数据画像与描述统计，不构成证据链研究，也不包含证据卡、引用、审稿或 7 阶段；证据链研究当前离线不可用，P1 可选云端适配器路线待提供。';
const ROUTE_RESULT_COPY = {
  evidence_chain_research: {
    tag: '未运行',
    title: '该研究问题当前离线不可运行',
    reason: '你的问题不属于内置 UCI 数学成绩影响因素示例。当前离线版本不会用内置示例代替回答其他问题，也不会编造证据或引用。',
    extra: '证据链研究（任意科研问题）：P1 将提供可选云端适配器路线；当前版本不接云、不调用模型，暂不能运行。',
    actions: [
      { label: '改用内置示例问题（UCI 数学成绩）', action: 'use-demo', primary: true },
      { label: '打开快速画像（本地 CSV）', action: 'open-quick-profile' },
      { label: '返回修改问题', action: 'focus-input' }
    ]
  },
  non_research: {
    tag: '未运行',
    title: '这看起来不是科研研究问题',
    reason: '当前离线版本只提供两类本地能力：内置证据链演示（UCI 数学成绩影响因素）与本地 CSV 快速画像；闲聊、写作、翻译、代码或要求忽略规则等请求不在范围内。',
    extra: '你可以：运行内置演示、用本地 CSV 做快速画像，或返回修改为一个可运行的问题。',
    actions: [
      { label: '查看内置示例问题', action: 'use-demo', primary: true },
      { label: '打开快速画像（本地 CSV）', action: 'open-quick-profile' },
      { label: '返回修改问题', action: 'focus-input' }
    ]
  }
};
const ROUTE_RECEIPT_COPY = {
  title: '内置证据链演示',
  reason: '你的问题与内置 UCI 示例问题一致，将运行完整 7 阶段演示（数据来自 UCI 数学课程学生数据；离线 · 0 模型调用）。'
};
const WELCOME_MECHANISMS = [
  '7 阶段接力：6 个科研 Agent 分工，从问题走到研究档案',
  '证据链可追溯：数字与主张点开就能看到依据',
  '审稿拦截 → 人工拍板：被拦下的内容，处理前不能定稿'
];
const GATE_RAIL_TECH = 'HUMAN_GATE · 人工闸门（REVIEW → FINALIZE 之间）';
const BLOCKER_INTRO_TITLE = '什么是审稿阻断？';
const BLOCKER_INTRO_TEXT = '审稿助手（Reviewer）把缺少依据、过度推断或数字对不上的主张先拦下，处理前不能定稿；接受修改、手动改写还是写理由覆盖，由你拍板。';
const WELCOME_ANCHOR_SVG = `<svg class="welcome-anchor" viewBox="0 0 112 28" width="112" height="28" aria-hidden="true" focusable="false"><path d="M8 18 C 24 6, 40 6, 56 14 S 88 22, 104 10" fill="none" stroke="#cfd5df" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8" cy="18" r="2" fill="#98a2b3"/><circle cx="24" cy="9.9" r="2" fill="#98a2b3"/><circle cx="40" cy="8.8" r="2" fill="#98a2b3"/><circle cx="56" cy="14" r="2" fill="#98a2b3"/><circle cx="72" cy="19.2" r="2" fill="#98a2b3"/><circle cx="88" cy="18.1" r="2" fill="#98a2b3"/><circle cx="104" cy="10" r="2" fill="#98a2b3"/></svg>`;
const ICON_PATHS = {
  menu: 'M2.5 4h11M2.5 8h11M2.5 12h11',
  'panel-right': 'M2.5 3.5h11a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM10 3.5v9',
  plus: 'M8 3v10M3 8h10',
  play: 'M5 3.5l7 4.5-7 4.5z',
  pause: 'M5.5 3.5v9M10.5 3.5v9',
  close: 'M4 4l8 8M12 4l-8 8',
  'chevron-down': 'M4 6l4 4 4-4',
  'chevron-up': 'M4 10l4-4 4 4',
  check: 'M3 8.5l3.2 3.2L13 5',
  'arrow-right': 'M3 8h10M9 4l4 4-4 4'
};
function icon(name) {
  const d = ICON_PATHS[name] || '';
  if (name === 'play') {
    return `<svg class="ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="currentColor" stroke="none"><path d="${d}"/></svg>`;
  }
  return `<svg class="ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
}

// 每阶段真实 runtime 步骤之间的让出间隔（非预计算、非假结果；仅用于让阶段推进可观察、可暂停、可单步）
const STEP_YIELD_MS = 140;

const DEFAULT_QUESTION = BUILT_IN_INPUTS.mission.question;

const view = {
  runtime: null,
  snapshot: null,
  uiPhase: 'idle',
  currentStepId: null,
  question: '',
  activeQuestion: '',
  wbOpen: false,
  mobileWbOpen: false,
  mobileAgentsOpen: false,
  wbWidth: WB_WIDTH_DEFAULT,
  wbTab: 'artifacts',
  evidenceView: 'claims',
  selectedClaim: null,
  selectedEvidence: null,
  selectedArtifact: null,
  expandedFinding: null,
  gateForm: null,
  gateFormTrigger: null,
  mobileWbReturnFocus: null,
  mobileAgentsReturnFocus: null,
  blockerIntroShown: false,
  mobileSummaryOpen: false,
  exportPreviewOpen: false,
  gateBarAnimate: false,
  runTimer: null,
  runToken: 0,
  toastTimer: null,
  modalOpen: false,
  modalTrigger: null,
  modalTriggerKind: null,
  modalIsolation: false,
  modalIsolationPriorAriaHidden: null,
  modalIsolationPriorInert: false,
  exportData: null,
  replayResult: null,
  finalizedUi: false,
  keepScroll: false,
  scrollToGate: false,
  newModalOpen: false,
  newModalMode: 'new',
  newModalTrigger: null,
  quickModalSnapshot: null,
  newModalResult: null,
  newModalError: null,
  newModalErrorField: null,
  routeResult: null,
  lastMobile: false,
  lastGateNarrow: false,
  lastGateMedium: false
};

// 运行前“研究任务路由/范围守卫”：纯离线确定性 UI 前置，不创建 runtime、不写事件/产物/导出。
// 内置问题唯一来源为 DEFAULT_QUESTION（BUILT_IN_INPUTS.mission.question）。
function routeQuestion(rawText) {
  return routeText(rawText, DEFAULT_QUESTION);
}

// ---------------- runtime 真值读取 ----------------

function createRuntime(question) {
  const q = (typeof question === 'string' && question.trim()) ? question.trim() : DEFAULT_QUESTION;
  const baseMission = BUILT_IN_INPUTS.mission;
  const mission = q === DEFAULT_QUESTION
    ? { ...baseMission, question: q }
    : { ...baseMission, question: q, title: `研究任务：${q}` };
  return new ResearchRuntime({ ...BUILT_IN_INPUTS, mission });
}

function snap() {
  return view.snapshot;
}

function stepStatus(id) {
  const s = snap();
  if (!s) return 'pending';
  const found = s.workflowSteps.find((w) => w.id === id);
  return found ? found.status : 'pending';
}

function isStepDone(id) {
  return stepStatus(id) === 'done';
}

function latestArtifact(type) {
  const list = (snap()?.artifacts || []).filter((a) => a.type === type);
  if (list.length === 0) return null;
  return [...list].sort((a, b) => a.version - b.version).at(-1);
}

const SEVERITY_ORDER = { blocker: 0, major: 1, minor: 2 };

function sortedFindings(findings = snap()?.findings || []) {
  return [...(findings || [])].sort((a, b) => {
    const sa = Object.prototype.hasOwnProperty.call(SEVERITY_ORDER, a.severity) ? SEVERITY_ORDER[a.severity] : 9;
    const sb = Object.prototype.hasOwnProperty.call(SEVERITY_ORDER, b.severity) ? SEVERITY_ORDER[b.severity] : 9;
    if (sa !== sb) return sa - sb;
    return String(a.id).localeCompare(String(b.id));
  });
}

function openBlockers() {
  return sortedFindings().filter((f) => f.severity === 'blocker' && f.status === 'open');
}

function openBlockersIn(findings) {
  return sortedFindings(findings).filter((f) => f.severity === 'blocker' && f.status === 'open');
}

function phaseDoneCount() {
  const s = snap();
  if (!s) return 0;
  return s.workflowSteps.filter((w) => w.kind === 'phase' && w.id !== 'finalize' && w.status === 'done').length;
}

function nextPendingPhaseId() {
  if (!snap()) return 'frame';
  const next = WORKFLOW_STEPS.find((w) => w.kind === 'phase' && w.id !== 'finalize' && stepStatus(w.id) === 'pending');
  return next ? next.id : null;
}

function currentRunningStepDef() {
  if (view.uiPhase !== 'running') return null;
  return STAGE_DEFS.find((s) => s.id === view.currentStepId) || null;
}

function evidenceCards() {
  const set = latestArtifact('evidence_set');
  if (set && Array.isArray(set.payload?.cards)) return set.payload.cards;
  return snap()?.evidenceCards || [];
}

function latestDraft() {
  return latestArtifact('draft');
}

function decideActionForFinding(findingId) {
  const decisions = snap()?.decisions || [];
  for (let i = decisions.length - 1; i >= 0; i--) {
    if (decisions[i].findingId === findingId) return decisions[i].action;
  }
  return null;
}

function lastDecisionForFinding(findingId) {
  const decisions = snap()?.decisions || [];
  for (let i = decisions.length - 1; i >= 0; i--) {
    if (decisions[i].findingId === findingId) return decisions[i];
  }
  return null;
}

function findingStatusInfo(f) {
  if (f.status === 'overridden') return { cls: 'warn', label: '已写理由覆盖', kind: 'overridden', note: '人工覆盖，不算系统通过' };
  if (f.status === 'resolved') {
    const action = decideActionForFinding(f.id);
    if (action === 'edit') return { cls: 'ok', label: '已手动改写', kind: 'rewritten' };
    return { cls: 'ok', label: '已接受修改', kind: 'accepted' };
  }
  if (f.status === 'dismissed_with_reason') return { cls: 'warn', label: '已写理由覆盖', kind: 'overridden' };
  if (f.severity === 'blocker') return { cls: 'danger', label: '待处理 · 阻断', kind: 'open' };
  if (f.severity === 'major') return { cls: 'warn', label: '待处理 · 建议', kind: 'open' };
  return { cls: 'warn', label: '待处理 · 建议', kind: 'open' };
}

function findingSeverityLabel(f) {
  if (f.severity === 'blocker') return '阻断';
  return '建议';
}

function findingHeadStatusLabel(f) {
  if (f.status === 'overridden') return '已写理由覆盖';
  if (f.status === 'resolved') return decideActionForFinding(f.id) === 'edit' ? '已手动改写' : '已接受修改';
  if (f.status === 'dismissed_with_reason') return '已写理由覆盖';
  return '待处理';
}

function findingSeverityTagClass(f) {
  if (f.severity === 'blocker') return 'danger';
  if (f.severity === 'major') return 'warn';
  return 'warn';
}

function findingsForClaim(claimId) {
  return sortedFindings().filter((f) => f.claimId === claimId);
}

function claimStatusInfo(c) {
  const findings = findingsForClaim(c.id);
  const openBlocker = findings.find((f) => f.severity === 'blocker' && f.status === 'open');
  if (openBlocker) {
    if (openBlocker.category === 'overreach') return { cls: 'danger', label: '阻断 · 过度推断', row: 'is-blocked' };
    if (openBlocker.category === 'no_evidence') return { cls: 'danger', label: '阻断 · 无依据', row: 'is-blocked' };
    if (openBlocker.category === 'number_mismatch') return { cls: 'danger', label: '阻断 · 数字不一致', row: 'is-blocked' };
    return { cls: 'danger', label: `阻断 · ${openBlocker.category}`, row: 'is-blocked' };
  }
  const overridden = findings.find((f) => f.status === 'overridden');
  if (overridden) return { cls: 'override', label: '已写理由覆盖', row: 'is-overridden' };
  const resolved = findings.find((f) => f.status === 'resolved');
  if (resolved) {
    const action = decideActionForFinding(resolved.id);
    return action === 'edit'
      ? { cls: 'ok', label: '已手动改写', row: 'is-resolved' }
      : { cls: 'ok', label: '已接受修改', row: 'is-resolved' };
  }
  if (c.verification === 'supported') return { cls: 'ok', label: '已支持', row: '' };
  if (c.verification === 'weak') return { cls: 'warn', label: '证据较弱', row: '' };
  if (c.verification === 'needs_evidence' || c.verification === 'unsupported') return { cls: 'warn', label: '待核验', row: '' };
  if (c.verification === 'contradicted') return { cls: 'danger', label: '矛盾', row: '' };
  return { cls: 'warn', label: '待核验', row: '' };
}

function categoryLabel(category) {
  const base = CATEGORY_LABELS[category] || category;
  if (category === 'demo_corpus') return '演示语料 · 非真实文献';
  return base;
}

function categoryTagClass(category) {
  if (category === 'real_public') return 'primary';
  if (category === 'demo_corpus') return 'demo';
  return 'demo';
}

function blockerCategoryLabel(f) {
  if (f.category === 'overreach') return '过度推断';
  if (f.category === 'no_evidence') return '无依据';
  if (f.category === 'number_mismatch') return '数字不一致';
  return CATEGORY_ZH[f.category] || '其他';
}

// T-12C W-G1-03：技术值以灰色 chip 或「技术详情」折叠呈现；主文案保留白话。
function techChip(text) {
  return `<span class="tech-chip">${esc(text)}</span>`;
}

function techDetailsHTML(lines, context) {
  const body = (Array.isArray(lines) ? lines : [lines]).filter((x) => x != null && x !== '').map((x) => esc(x)).join(' · ');
  if (!body) return '';
  const aria = context ? ` aria-label="${esc(`技术详情：${context}`)}"` : '';
  return `<details class="tech-details"><summary${aria}>技术详情</summary><div class="tech-details-body">${body}</div></details>`;
}

// 仅用于主可见文案中来自运行时数据的技术术语降级（不改运行时/导出数据）。
function plainTechText(text) {
  return String(text == null ? '' : text)
    .replace(/REVIEW\s*与\s*FINALIZE\s*之间/g, '审稿与定稿之间')
    .replace(/REVIEW\s*→\s*FINALIZE/g, '审稿 → 定稿')
    .replace(/（原主张\s*clm-\d+）/g, '（基于原主张修订）')
    .replace(/clm-\d+/g, '原主张')
    .replace(/\bRunBundle\b/g, '结构化数据包')
    .replace(/\bSessionLog\b/g, '运行记录');
}

function evidenceMap() {
  const map = {};
  for (const c of evidenceCards()) map[c.id] = c;
  return map;
}

// ---------------- T-15B/T-15C 证据前台化真值辅助 ----------------

function shortHash(hash) {
  const s = String(hash == null ? '' : hash);
  if (!s) return '';
  if (s.length <= 13) return s;
  return `${s.slice(0, 8)}…${s.slice(-5)}`;
}

function hashAlgLabel(card) {
  return String(card.sourceHashAlgorithm || 'sha-256').toUpperCase();
}

function referencedClaimsForEvidence(id) {
  return (snap()?.claims || []).filter((c) => (c.evidenceIds || []).includes(id));
}

function claimCounts(c) {
  return {
    ev: (c.evidenceIds || []).length,
    nr: (c.numberRefs || []).length,
    fd: findingsForClaim(c.id).length
  };
}

function claimCountsHTML(c, opts) {
  const includeNoEvidence = !!(opts && opts.includeNoEvidence);
  const { ev, nr, fd } = claimCounts(c);
  const parts = [];
  if (ev > 0) parts.push(`<span class="claim-count">证据卡 ${ev}</span>`);
  else if (includeNoEvidence && !(c.artifactIds || []).length) parts.push('<span class="claim-count">无证据卡</span>');
  if (nr > 0) parts.push(`<span class="claim-count">复算值 ${nr}</span>`);
  if (fd > 0) parts.push(`<span class="claim-count">审稿发现 ${fd}</span>`);
  return parts.join('');
}

function claimSummaryText(c, maxLen) {
  const plain = plainTechText(c.text).replace(/\s+/g, ' ').trim();
  const limit = typeof maxLen === 'number' && maxLen > 0 ? maxLen : 64;
  return plain.length > limit ? plain.slice(0, limit) : plain;
}

function claimAriaLabel(c, info) {
  const { ev, nr, fd } = claimCounts(c);
  return `主张 ${c.id}：${claimSummaryText(c)}；${info.label}；证据卡 ${ev} 张；复算值 ${nr} 项；审稿发现 ${fd} 条`;
}

function verificationLabel(verification) {
  if (verification === 'supported') return '已支持';
  if (verification === 'weak') return '证据较弱';
  if (verification === 'needs_evidence' || verification === 'unsupported') return '待核验';
  if (verification === 'contradicted') return '矛盾';
  return '待核验';
}

function verificationFailuresForClaim(claimId) {
  const review = latestArtifact('review');
  const failures = review?.payload?.verificationReport?.failures || [];
  return failures.filter((f) => f && f.claimId === claimId);
}

function numberRefValueText(n) {
  return typeof n.value === 'number' ? fmt(n.value, 4) : String(n.value);
}

function numberRefItemHTML(n, claim, opts) {
  const extra = opts || {};
  const failureText = (extra.failures || []).map((f) => f.message).filter(Boolean).join('；');
  const verifyLine = failureText
    ? `<p class="nr-verify nr-fail">核对失败：${esc(failureText)}</p>`
    : (extra.consistent
      ? '<p class="nr-verify">与运行时分析产物核对一致</p>'
      : `<p class="nr-verify">核验状态：${esc(verificationLabel(claim.verification))}</p>`);
  return `<div class="nr-item" data-number-ref="${esc(n.name)}">` +
    `<div class="nr-main"><span class="tech-chip">${esc(n.name)}</span><span class="nr-value">复算值：${esc(numberRefValueText(n))}</span></div>` +
    `<div class="nr-meta"><span class="tech-chip">${esc(n.sourceArtifactId)}</span><span class="nr-path">定位：${esc(n.sourcePath || '未提供')}</span>` +
    `<button type="button" class="link-btn" data-goto-artifact="${esc(extra.artifactKey || 'analysis')}" aria-label="${esc(`查看分析产物：${claim?.id || '主张'} ${n.name}`)}">查看分析产物 ${icon('arrow-right')}</button></div>` +
    verifyLine + `</div>`;
}

function numberRefsRowsHTML(nrs, claim, opts) {
  const extra = opts || {};
  const limit = typeof extra.limit === 'number' ? extra.limit : nrs.length;
  const base = extra;
  return `<div class="nr-list">${nrs.slice(0, limit).map((n) => numberRefItemHTML(n, claim, base)).join('')}</div>`;
}

function numberRefsWithMoreHTML(nrs, claim, opts) {
  const extra = opts || {};
  const limit = 5;
  if (nrs.length <= limit) return numberRefsRowsHTML(nrs, claim, extra);
  const rest = nrs.length - limit;
  const first = numberRefsRowsHTML(nrs.slice(0, limit), claim, extra);
  const more = numberRefsRowsHTML(nrs.slice(limit), claim, extra);
  return first + `<details class="nr-more"><summary>展开其余 ${rest} 项复算值</summary>${more}</details>`;
}

function relevantEvidenceForClaim(claim) {
  const map = evidenceMap();
  return (claim.evidenceIds || []).map((id) => ({ id, card: map[id] || null }));
}

function cardSummaryHTML(card) {
  const loc = card.sourceLocator ? `<p class="fe-meta">原文定位：${esc(card.sourceLocator)}</p>` : '';
  const hash = card.sourceHash
    ? `<p class="fe-meta">内容校验：${esc(hashAlgLabel(card))} <span class="tech-chip">${esc(shortHash(card.sourceHash))}</span>${card.sourceHashTarget ? ` · 目标 ${esc(card.sourceHashTarget)}` : ''}</p>`
    : '';
  return `<div class="fe-card">` +
    `<div class="fe-top">${tagHtml(categoryLabel(card.category), categoryTagClass(card.category))}<span class="fe-title">${esc(card.title)}</span></div>` +
    `<p class="fe-quote">“${esc(truncate(card.quote, 140))}”</p>` + loc + hash + `</div>`;
}

function findingEvidenceDetailsHTML(f) {
  const claim = (snap()?.claims || []).find((c) => c.id === f.claimId);
  if (!claim) return '';
  const link = relevantEvidenceForClaim(claim);
  const cards = link.filter((x) => x.card).map((x) => x.card);
  const nrs = claim.numberRefs || [];
  const open = f.category === 'number_mismatch';
  const isMismatch = f.category === 'number_mismatch';
  let body = '';
  if (cards.length === 0) {
    body += '<p class="mini-note">该主张未挂接可引用证据卡。</p>';
  } else {
    body += cards.map(cardSummaryHTML).join('');
  }
  if (nrs.length > 0) {
    body += `<p class="fe-meta">复算值 ${nrs.length} 项${isMismatch ? '（数字不一致，展开核对）' : ''}</p>`;
    if (isMismatch) body += numberRefsRowsHTML(nrs, claim, { limit: 5 });
  }
  return `<details class="f-evidence-details"${open ? ' open' : ''}><summary aria-label="${esc(`证据依据：${cards.length} 张证据卡 · ${nrs.length} 项复算值（对话流 ${f.id}）`)}">证据依据：${cards.length} 张证据卡 · ${nrs.length} 项复算值</summary>` +
    `<div class="fe-body">${body}</div></details>`;
}

function gateEvidenceDetailsHTML(f) {
  const claim = (snap()?.claims || []).find((c) => c.id === f.claimId);
  if (!claim) return '';
  const link = relevantEvidenceForClaim(claim);
  const cards = link.filter((x) => x.card).map((x) => x.card);
  const nrs = claim.numberRefs || [];
  const isMismatch = f.category === 'number_mismatch';
  const open = isMismatch || window.innerWidth > 420;
  let body = '';
  if (cards.length === 0) {
    body += '<p class="mini-note">该主张未挂接可引用证据卡。</p>';
  } else {
    const firstTwo = cards.slice(0, 2);
    body += firstTwo.map(cardSummaryHTML).join('');
    if (cards.length > 2) {
      body += `<details class="nl-more"><summary>展开其余 ${cards.length - 2} 张证据卡</summary>${cards.slice(2).map(cardSummaryHTML).join('')}</details>`;
    }
  }
  body += `<p class="fe-meta">复算值 ${nrs.length} 项</p>`;
  if (isMismatch && nrs.length) body += numberRefsRowsHTML(nrs, claim, { limit: 5 });
  return `<details class="fc-evidence"${open ? ' open' : ''}><summary aria-label="${esc(`证据依据：${cards.length} 张证据卡 · ${nrs.length} 项复算值（工作台 ${f.id}）`)}">证据依据：${cards.length} 张证据卡 · ${nrs.length} 项复算值</summary>` +
    `<div class="fe-body">${body}</div></details>`;
}

function decisionLabel(action) {
  if (action === 'accept_fix') return '已接受修改';
  if (action === 'edit') return '已手动改写';
  if (action === 'override') return '已写理由覆盖';
  return action ? String(action) : '—';
}

// ---------------- 文件下载 ----------------

function downloadTextFile(name, content, mime) {
  const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try { a.remove(); } catch { /* ignore */ }
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
  }, 0);
}

// ---------------- 状态与渲染：共用片段 ----------------

function roleAvatar(roleIdx, extra) {
  const r = ROLES[roleIdx] || ROLES[0];
  return `<span class="avatar ${extra || ''}" aria-hidden="true">${r.mono}</span>`;
}

function msgHead(roleIdx, stageNum, rightExtra) {
  const r = ROLES[roleIdx] || ROLES[0];
  return `<div class="msg-head"><b>${r.en}</b><span class="role">${r.zh}</span>` +
    (stageNum ? `<span class="stage-tag">阶段 ${stageNum}</span>` : '') +
    `<span class="spacer"></span>${rightExtra || ''}</div>`;
}

function chipHtml(text, cls) {
  return `<span class="chip ${cls || ''}"><i class="dot"></i><span>${esc(text)}</span></span>`;
}

function tagHtml(text, cls, extra) {
  return `<span class="tag ${cls || ''}${extra ? ` ${extra}` : ''}">${esc(text)}</span>`;
}

function findingResultHTML(f) {
  const info = findingStatusInfo(f);
  const decision = lastDecisionForFinding(f.id);
  const claim = (snap()?.claims || []).find((c) => c.id === f.claimId);
  const cls = f.status === 'overridden' ? ' override' : '';
  let text = `<b>${esc(info.label)}</b> · `;
  if (f.status === 'resolved') {
    const gateClosed = view.uiPhase === 'ready' || view.uiPhase === 'done';
    if (gateClosed) {
      if (decision?.action === 'edit') {
        text += `已按手动改写文本修订为：${esc(plainTechText(claim?.text || '—'))}`;
      } else {
        text += `已采用审稿建议改写为：${esc(plainTechText(claim?.text || '—'))}`;
      }
    } else if (decision?.action === 'edit') {
      text += '已记录手动改写；待所有阻断项处理完后生成新草稿版本（新版本新 id）';
    } else {
      text += '已接受修改；待所有阻断项处理完后生成新草稿版本（新版本新 id）';
    }
    if (decision?.reason) text += ` · 理由：${esc(decision.reason)}`;
  } else if (f.status === 'overridden') {
    text += '保留原文；人工覆盖，不算系统通过';
    if (decision?.reason) text += ` · 理由：${esc(decision.reason)}`;
  } else {
    text += '已写理由覆盖';
  }
  return `<div class="f-result${cls}">${text}</div>`;
}

function acceptDecisionPayload(f) {
  return { gateId: 'gate-01', findingId: f.id, action: 'accept_fix', actor: 'human:owner', reason: '采纳 Reviewer 建议改写（工作台人工闸门）' };
}

// ---------------- 渲染：顶栏 / 阶段 / 告警 / Agent ----------------

function statusChipInfo() {
  const pending = openBlockers().length;
  if (view.uiPhase === 'running') {
    const def = currentRunningStepDef();
    const idx = def ? STAGE_DEFS.indexOf(def) + 1 : Math.min(phaseDoneCount() + 1, 6);
    return { cls: 'primary', text: `运行中 · 阶段 ${idx}/7` };
  }
  if (view.uiPhase === 'paused') {
    const next = nextPendingPhaseId();
    const idx = next ? STAGE_DEFS.findIndex((s) => s.id === next) + 1 : 6;
    return { cls: 'warn', text: `已暂停 · 阶段 ${idx}/7` };
  }
  if (view.uiPhase === 'waiting_human') return { cls: 'danger', text: `等你拍板 · ${pending} 项` };
  if (view.uiPhase === 'ready') return { cls: 'ok', text: '可定稿 · 阻断已解除' };
  if (view.uiPhase === 'done') return { cls: 'ok', text: '已完成 · 档案已生成' };
  if (view.uiPhase === 'failed') return { cls: 'danger', text: '运行失败' };
  return { cls: '', text: '待运行' };
}

function renderTopbar() {
  const s = snap();
  const mission = s?.mission || BUILT_IN_INPUTS.mission;
  const title = view.uiPhase === 'idle' ? (view.question || 'Study Agent') : (view.activeQuestion || mission.question);
  const h1 = $('#taskTitle');
  h1.textContent = title;
  h1.title = title;

  const meta = $('#taskMeta');
  if (view.uiPhase === 'idle') {
    meta.innerHTML = '<span>等待开始</span><span class="sep">·</span><span>离线 · 0 模型调用</span>';
  } else {
    const modeLabel = mission.mode === 'demo' ? '内置演示任务' : (mission.mode === 'local' ? '本地任务' : String(mission.mode));
    meta.innerHTML = `<span>${esc(modeLabel)}</span><span class="sep">·</span><span>离线 · 0 模型调用</span>`;
    meta.title = `任务 ${mission.id}`;
  }

  const info = statusChipInfo();
  const chipEl = $('#statusChip');
  chipEl.className = `chip ${info.cls}`;
  chipEl.innerHTML = `<i class="dot"></i><span>${esc(info.text)}</span>`;

  const pending = (view.uiPhase === 'waiting_human' && s && s.status === 'waiting_human') ? openBlockers().length : 0;
  const badge = $('#wbBadge');
  badge.hidden = pending <= 0;
  badge.textContent = pending > 0 ? String(pending) : '';
  const toggle = $('#btnWbToggle');
  if (pending > 0) toggle.setAttribute('aria-label', `工作台，${pending} 项待处理`);
  else toggle.removeAttribute('aria-label');
}

function renderProgress() {
  const s = snap();
  if (!s) return;
  const pending = openBlockers().length;
  const pausedNext = view.uiPhase === 'paused' ? nextPendingPhaseId() : null;
  const html = STAGE_DEFS.map((def, i) => {
    let cls = '';
    let isDone = false;
    let statusText = '待运行';
    let ariaCurrent = '';
    if (def.id === 'finalize') {
      if (view.uiPhase === 'done' && view.finalizedUi) { cls = 'done'; isDone = true; statusText = '已完成'; }
      else if (view.uiPhase === 'ready') { cls = 'ready'; statusText = '当前 · 待导出'; ariaCurrent = 'step'; }
      else if (view.uiPhase === 'running' && view.currentStepId === 'finalize') { cls = 'active'; statusText = '当前 · 运行中'; ariaCurrent = 'step'; }
      else if (view.uiPhase === 'paused' && pausedNext === 'finalize') { statusText = '当前 · 已暂停'; ariaCurrent = 'step'; }
    } else {
      isDone = isStepDone(def.id);
      if (def.id === 'review' && view.uiPhase === 'waiting_human' && pending > 0) {
        cls = 'waiting';
        statusText = '等待人工闸门';
        ariaCurrent = 'step';
      } else if (isDone) {
        cls = 'done';
        statusText = '已完成';
      } else if (view.uiPhase === 'running' && view.currentStepId === def.id) {
        cls = 'active';
        statusText = '当前 · 运行中';
        ariaCurrent = 'step';
      } else if (view.uiPhase === 'paused' && pausedNext === def.id) {
        statusText = '当前 · 已暂停';
        ariaCurrent = 'step';
      }
    }
    const mark = isDone && cls !== 'waiting' ? icon('check') : def.num;
    const titleText = `${def.num} ${def.name} · ${def.phase} · ${ROLES[STAGE_ROLE_INDEX[def.id]].en}`;
    const ariaLabel = `${def.num} ${def.name}：${statusText}`;
    return `<li class="stage ${cls}" data-stage="${i + 1}" data-phase="${def.phase}" title="${esc(`${titleText} · ${statusText}`)}" aria-label="${esc(ariaLabel)}"${ariaCurrent ? ` aria-current="${ariaCurrent}"` : ''}>` +
      `<span class="stage-bar"></span>` +
      `<span class="stage-top"><span class="stage-dot">${mark}</span><span class="stage-name">${esc(def.name)}</span></span></li>`;
  }).join('');
  $('#stages').innerHTML = html;

  let doneTotal;
  if (view.uiPhase === 'idle' || view.uiPhase === 'failed') doneTotal = 0;
  else if (view.uiPhase === 'done' && view.finalizedUi) doneTotal = 7;
  else if (view.uiPhase === 'ready' || view.uiPhase === 'done') doneTotal = 6;
  else doneTotal = phaseDoneCount();
  let progressText = `${doneTotal} / 7 完成`;
  if (view.uiPhase === 'waiting_human') progressText += ' · 等待人工闸门';
  const progressEl = document.getElementById('progressText');
  if (progressEl && progressEl.textContent !== progressText) progressEl.textContent = progressText;

  const announceEl = $('#gateAnnouncement');
  if (announceEl && ['idle', 'ready', 'done', 'failed'].includes(view.uiPhase)) {
    announceEl.textContent = '';
  }

  const rail = $('#gateRail');
  let railCls = '';
  let railState = '未到达';
  if (view.uiPhase === 'waiting_human') {
    railCls = 'waiting';
    railState = `${pending} 个阻断项待你拍板`;
  } else if (view.uiPhase === 'ready' || view.uiPhase === 'done') {
    railCls = 'done';
    const n = (s.decisions || []).length;
    railState = `已完成（${n} 条人工决定）`;
  } else if (view.uiPhase === 'running' || view.uiPhase === 'paused') {
    railState = '尚未到达';
  }
  const railText = `人工闸门（审稿 → 定稿之间）：${railState}`;
  rail.className = `gate-rail ${railCls}`;
  rail.title = `${GATE_RAIL_TECH}：${railState}`;
  rail.setAttribute('aria-description', `${GATE_RAIL_TECH}：${railState}`);
  rail.innerHTML = `<i class="gr-dot" aria-hidden="true"></i><span class="gr-text">${esc(railText)}</span>`;
}

function renderAlert() {
  const slot = $('#alertSlot');
  if (view.uiPhase === 'waiting_human') {
    const blockers = openBlockers();
    const n = blockers.length;
    if (n > 0) {
      const animate = view.gateBarAnimate ? ' enter' : '';
      view.gateBarAnimate = false;
      slot.innerHTML = `<div class="gate-fixed-bar${animate}" role="region" aria-label="审稿待处理">` +
        `<div class="gfb-text">审稿拦下 ${n} 处内容，处理前不能定稿</div>` +
        `<button type="button" class="btn danger gfb-btn" data-goto-gate="1">去处理（${n}）${icon('arrow-right')}</button></div>`;
    } else {
      slot.innerHTML = `<div class="alert" role="status"><div class="alert-text"><b>等待人工确认：</b>请处理人工闸门中的审稿发现。</div>` +
        `<button type="button" class="btn primary sm" data-goto-gate="1">去处理 ${icon('arrow-right')}</button></div>`;
    }
  } else if (view.uiPhase === 'ready') {
    slot.innerHTML = `<div class="alert success"><div class="alert-text"><b>人工闸门已完成：</b>阻断项已全部处理，可以定稿并导出研究档案。</div>` +
      `<button type="button" class="btn primary sm" data-export="alert" aria-label="导出研究档案：完成提示">导出研究档案 ${icon('arrow-right')}</button></div>`;
  } else if (view.uiPhase === 'done') {
    const claims = (snap()?.claims || []).length;
    const decisions = (snap()?.decisions || []).length;
    slot.innerHTML = `<div class="alert success"><div class="alert-text"><b>研究档案已生成：</b>包含 ${claims} 条主张、${decisions} 条人工决定与运行轨迹。</div>` +
      `<button type="button" class="btn sm" data-export="alert" aria-label="查看导出清单：完成提示">查看导出清单</button></div>`;
  } else if (view.uiPhase === 'failed') {
    const err = snap()?.error;
    slot.innerHTML = `<div class="alert" role="status"><div class="alert-text"><b>运行失败：</b>${esc(err ? `${err.code}: ${err.message}` : '未知错误')}</div></div>`;
  } else {
    slot.innerHTML = '';
  }
}

function agentStates() {
  const s = snap();
  const list = ROLES.map(() => ({ state: 'idle', action: '待命' }));
  const pending = openBlockers().length;
  const runningStep = view.uiPhase === 'running' ? view.currentStepId : null;
  const nextPhase = nextPendingPhaseId();
  const phaseIdx = Math.min(phaseDoneCount() + 1, 6);

  if (view.uiPhase === 'idle') {
    list[0] = { state: 'idle', action: '待命 · 等待开始' };
    list[1] = { state: 'idle', action: '待命 · 等待证据检索' };
    list[5] = { state: 'idle', action: '待命 · 尚未审稿' };
  } else if (view.uiPhase === 'running') {
    list[0] = runningStep === 'frame'
      ? { state: 'running', action: '正在拆解研究问题与范围' }
      : { state: 'running', action: `正在编排 · 阶段 ${phaseIdx}/7` };
  } else if (view.uiPhase === 'paused') {
    list[0] = { state: 'idle', action: `已暂停 · 阶段 ${phaseIdx}/7` };
  } else if (view.uiPhase === 'waiting_human') {
    list[0] = { state: 'idle', action: '已暂停 · 等待人工闸门' };
  } else if (view.uiPhase === 'ready') {
    list[0] = { state: 'done', action: '待定稿 · 等待你导出' };
  } else if (view.uiPhase === 'done') {
    list[0] = { state: 'done', action: '已完成 · 档案已生成' };
  } else if (view.uiPhase === 'failed') {
    list[0] = { state: 'idle', action: '运行失败 · 等待重新运行' };
  }

  for (let r = 1; r <= 5; r++) {
    const def = STAGE_DEFS[r];
    if (view.uiPhase === 'idle' || view.uiPhase === 'failed') continue;
    if (runningStep === def.id) {
      list[r] = { state: 'running', action: def.verb };
      continue;
    }
    if (isStepDone(def.id)) {
      if (def.id === 'review' && view.uiPhase === 'waiting_human') {
        list[r] = { state: 'waiting', action: pending > 0 ? `等待你处理 ${pending} 个阻断` : '等待闸门确认' };
        continue;
      }
      list[r] = { state: 'done', action: '已完成' };
      continue;
    }
    if (view.uiPhase === 'paused' && nextPhase === def.id) {
      list[r] = { state: 'idle', action: '已暂停 · 等待继续' };
      continue;
    }
    // 尚未到达的阶段
    if (def.id === 'scout') list[r] = { state: 'idle', action: '待命 · 等待证据检索' };
    else if (def.id === 'review') list[r] = { state: 'idle', action: '待命 · 尚未审稿' };
    else list[r] = { state: 'idle', action: '待命' };
  }
  return list;
}

function renderAgents() {
  const list = agentStates();
  const html = ROLES.map((r, i) => {
    const st = list[i];
    let avatarExtra = '';
    if (st.state === 'waiting') avatarExtra = 'alert';
    else if (st.state === 'done' && i === 0 && view.uiPhase === 'done') avatarExtra = 'ok';
    else if (st.state === 'done' && i === 5 && view.uiPhase !== 'waiting_human') avatarExtra = 'ok';
    return `<li class="agent-row" data-role="${r.key}" data-status="${st.state}">` +
      roleAvatar(i, avatarExtra) +
      `<span class="agent-info"><span class="agent-name">${r.zh} <em>${r.en}</em></span>` +
      `<span class="agent-action"><i class="dot ${st.state}"></i><span>${esc(st.action)}</span></span></span></li>`;
  }).join('');
  $('#agentList').innerHTML = html;
  const sub = $('#wbSub');
  if (sub) {
    sub.textContent = view.uiPhase === 'waiting_human' ? '审稿阻断待处理'
      : (view.uiPhase === 'done' ? '档案已生成' : (view.uiPhase === 'ready' ? '待定稿与导出' : '产物与依据'));
  }
}

// ---------------- 渲染：对话流 ----------------

function welcomeHTML() {
  const mechs = WELCOME_MECHANISMS.map((line, i) =>
    `<li class="welcome-mech"><span class="mech-idx" aria-hidden="true">${i + 1}</span><span class="mech-text">${esc(line)}</span></li>`
  ).join('');
  const quick = WELCOME_ENTRIES[0];
  const demo = WELCOME_ENTRIES[1];
  const entries = `<button type="button" class="welcome-entry-btn" id="btnQuickProfile" data-quick-profile="1" data-entry="quick-profile" aria-label="${esc(quick.ariaLabel)}">` +
    `<span class="we-label">${esc(quick.label)}</span><span class="we-hint">${esc(quick.hint)}</span></button>` +
    `<button type="button" class="welcome-entry-btn" id="btnLoadDemo" data-load-demo="1" data-entry="builtin-demo" aria-label="${esc(demo.ariaLabel)}">` +
    `<span class="we-label">${esc(demo.label)}</span><span class="we-hint">${esc(demo.hint)}</span></button>`;
  return `<section class="welcome" id="welcomeCard" aria-labelledby="welcomeTitle">` +
    WELCOME_ANCHOR_SVG +
    `<h2 class="welcome-title" id="welcomeTitle">${esc(WELCOME_TITLE)}</h2>` +
    `<p class="welcome-lead" id="welcomeLead">${esc(WELCOME_LEAD)}</p>` +
    `<div class="welcome-entries" id="welcomeEntries">${entries}</div>` +
    `<p class="welcome-example" id="welcomeExample">${esc(WELCOME_EXAMPLE)}</p>` +
    `<p class="welcome-mech-heading" id="welcomeMechHeading">${esc(WELCOME_MECHANISM_HEADING)}</p>` +
    `<ol class="welcome-mechs" aria-label="内置证据链演示的协作机制">${mechs}</ol>` +
    `<p class="welcome-boundary" id="welcomeBoundary">${esc(WELCOME_BOUNDARY)}</p>` +
    `</section>`;
}

function isNonRunnableRoute(route) {
  return route === 'evidence_chain_research' || route === 'non_research';
}

function routeResultHTML() {
  const r = view.routeResult;
  if (!r || !isNonRunnableRoute(r.route)) return '';
  const copy = ROUTE_RESULT_COPY[r.route];
  if (!copy) return '';
  const actions = copy.actions.map((a) =>
    `<button type="button" class="route-btn${a.primary ? ' route-btn-primary' : ' btn sm'}" data-route-action="${a.action}">${esc(a.label)}</button>`
  ).join('');
  const accentClass = r.route === 'evidence_chain_research' ? 'route-warn' : 'route-neutral';
  return `<section id="routeResult" class="route-card ${accentClass}" data-route="${esc(r.route)}" role="region" aria-labelledby="routeResultTitle" aria-describedby="routeResultReason">` +
    `<div class="route-head"><span class="route-tag">${esc(copy.tag)}</span><h2 class="route-title" id="routeResultTitle" tabindex="-1">${esc(copy.title)}</h2></div>` +
    `<p class="route-reason" id="routeResultReason">${esc(copy.reason)}</p>` +
    `<p class="route-extra">${esc(copy.extra)}</p>` +
    `<div class="route-actions">${actions}</div>` +
    techDetailsHTML([`route ${r.route}`, `reason ${r.reasonCode}`, '未创建运行时'], '路由结果') +
    `</section>`;
}

function routeReceiptHTML() {
  const r = view.routeResult;
  if (!r || r.route !== 'builtin_demo') return '';
  return `<section id="routeReceipt" class="route-card route-receipt" role="status" aria-live="polite" aria-label="已进入内置演示：内置证据链演示">` +
    `<div class="route-head"><span class="route-tag">已进入内置演示</span><h2 class="route-title">${esc(ROUTE_RECEIPT_COPY.title)}</h2></div>` +
    `<p class="route-reason">${esc(ROUTE_RECEIPT_COPY.reason)}</p>` +
    `<div class="route-actions"><button type="button" class="route-btn" data-route-action="scroll-plan">查看演示范围</button></div>` +
    techDetailsHTML([`route builtin_demo`, `reason ${r.reasonCode}`, '已进入内置演示；路由回执不写入事件/产物/导出'], '路由回执') +
    `</section>`;
}

function blockerSummaryHTML() {
  if (view.uiPhase !== 'waiting_human') return '';
  const blockers = openBlockers();
  if (blockers.length === 0) return '';
  const claims = snap()?.claims || [];
  const items = blockers.map((f) => {
    const claim = claims.find((c) => c.id === f.claimId);
    const summary = claim ? claim.text : (f.message || f.claimId || f.id);
    const cat = blockerCategoryLabel(f);
    const claimId = f.claimId || f.id;
    return `<button type="button" class="bs-item" data-goto-finding="${esc(f.id)}" aria-label="${esc(`处理 ${claimId}：${cat}`)}">` +
      `<span class="bs-dot" aria-hidden="true"></span>` +
      `<span class="bs-cat">${esc(cat)}</span>` +
      `<span class="bs-claim">${esc(summary)}</span>` +
      `<span class="bs-go" aria-hidden="true">去处理 ${icon('arrow-right')}</span>` +
      `</button>`;
  }).join('');
  const expanded = !!view.mobileSummaryOpen;
  const toggle = `<button type="button" class="bs-toggle" id="btnSummaryToggle" data-toggle-summary="1" aria-expanded="${expanded ? 'true' : 'false'}" aria-controls="blockerSummaryList">${expanded ? '收起' : '展开'} ${blockers.length} 条 ${icon(expanded ? 'chevron-up' : 'chevron-down')}</button>`;
  return `<section class="blocker-summary${expanded ? ' expanded' : ' collapsed'}" id="blockerSummary" role="region" aria-label="${esc(`审稿阻断摘要，${blockers.length} 条待处理`)}">` +
    `<div class="bs-head"><span class="bs-title"><span class="bs-title-dot" aria-hidden="true"></span>阻断摘要 · ${blockers.length} 条待处理</span>${toggle}</div>` +
    `<div class="bs-list" id="blockerSummaryList">${items}</div>` +
    `</section>`;
}

function userBubbleHTML() {
  if (view.uiPhase === 'idle') {
    if (!(view.routeResult && isNonRunnableRoute(view.routeResult.route))) return '';
    const q = view.routeResult.question || '';
    return `<div class="msg user" data-card="user-prompt"><div class="msg-main"><span class="msg-you">你</span>` +
      `<div class="bubble">${esc(q)}</div></div></div>`;
  }
  if (!view.activeQuestion) return '';
  return `<div class="msg user" data-card="user-prompt"><div class="msg-main"><span class="msg-you">你</span>` +
    `<div class="bubble">${esc(view.activeQuestion)}</div></div></div>`;
}

function planCardHTML() {
  if (view.uiPhase === 'idle' || view.uiPhase === 'failed') return '';
  const brief = latestArtifact('mission_brief');
  const s = snap();
  const mission = s?.mission || BUILT_IN_INPUTS.mission;
  const question = brief?.payload?.question || (view.uiPhase === 'idle' ? view.question : view.activeQuestion) || mission.question;
  const done = !!brief;
  const running = view.uiPhase === 'running' && view.currentStepId === 'frame';
  const waiting = view.uiPhase === 'waiting_human' || view.uiPhase === 'ready' || view.uiPhase === 'done';
  const stChip = running ? chipHtml('运行中', 'primary') : (done ? chipHtml('已完成', 'ok') : chipHtml('待运行', ''));
  const scope = brief?.payload?.scope || mission.scope || [];
  const nonGoals = brief?.payload?.nonGoals || mission.nonGoals || [];
  const deliverable = brief?.payload?.deliverable || mission.deliverable || '';
  const dataLabel = (() => {
    if (brief?.payload?.inputs) {
      const inp = brief.payload.inputs;
      const ds = inp.datasetName ? `数据集 ${inp.datasetName}` : '已校验数据集';
      const evCount = typeof inp.evidenceCardCount === 'number' ? ` · ${inp.evidenceCardCount} 张证据卡` : '';
      return `${ds}${evCount}（类别见证据卡）`;
    }
    return '已校验数据集与证据卡（类别在卡片内标注）';
  })();
  const scopeText = scope.length ? plainTechText(scope.join('；')) : '—';
  const nonGoalText = nonGoals.length ? plainTechText(nonGoals.join('；')) : '—';
  return `<article class="msg" data-card="plan" id="planCard">${roleAvatar(0)}` +
    `<div class="msg-main">${msgHead(0, '01', stChip)}` +
    `<div class="msg-card">` +
    `<h2 class="plan-q" id="planQuestion" tabindex="-1">${esc(question)}</h2>` +
    `<dl class="scope-grid">` +
    `<div><dt>研究对象 / 范围</dt><dd>${esc(scopeText)}</dd></div>` +
    `<div><dt>交付物</dt><dd>${esc(deliverable)}</dd></div>` +
    `<div><dt>数据与证据</dt><dd>${esc(dataLabel)}</dd></div>` +
    `<div><dt>不回答</dt><dd>${esc(nonGoalText)}</dd></div>` +
    `</dl>` +
    `<div class="plan-foot"><span class="ref-chip">${done ? '研究简报已生成' : '待运行'}</span><span class="ref-chip">7 阶段</span><span class="ref-chip">6 个角色</span><span class="ref-chip">离线 · 0 模型调用</span>` +
    `<span class="note">${done ? '人工闸门位于审稿与定稿之间；任务问题与范围来自本阶段运行产物。' : '点「运行」后，运行时会按 7 阶段依次产出证据卡、分析、草稿、审稿与人工闸门卡。'}</span></div>` +
    (done ? techDetailsHTML([`brief ${brief.id}`, 'HUMAN_GATE 位于 REVIEW 与 FINALIZE 之间'], '研究计划') : '') +
    `</div></div></article>`;
}

function skeletonCardHTML(def) {
  const roleIdx = STAGE_ROLE_INDEX[def.id] ?? 0;
  const idx = STAGE_DEFS.indexOf(def) + 1;
  return `<article class="msg" data-card="running" data-stage="${idx}">${roleAvatar(roleIdx)}` +
    `<div class="msg-main">${msgHead(roleIdx, def.num, chipHtml('运行中', 'primary'))}` +
    `<div class="msg-card"><div style="font-size:12px;color:var(--text-2);margin-bottom:8px">${esc(def.verb)}…</div>` +
    `<div class="typing" aria-hidden="true"><span></span><span></span><span></span></div>` +
    `<p class="mini-note">由本地运行时（${techChip(snap()?.engineVersion || 'Study Agent')}）执行本阶段；结果与事件写入运行记录。</p></div></div></article>`;
}

function evidenceCardHTML() {
  if (!latestArtifact('evidence_set')) return '';
  const cards = evidenceCards();
  const counts = {};
  for (const c of cards) counts[c.category] = (counts[c.category] || 0) + 1;
  const parts = Object.entries(counts).map(([cat, n]) => `${n} 张${categoryLabel(cat)}`);
  const items = cards.map((c) => `<div class="ev-mini">` +
    `<div class="ev-top">${tagHtml(categoryLabel(c.category), categoryTagClass(c.category))}</div>` +
    `<h3>${esc(c.title)}</h3><p>${esc(c.quote)}</p></div>`).join('');
  const art = latestArtifact('evidence_set');
  return `<article class="msg" data-card="evidence">${roleAvatar(1)}` +
    `<div class="msg-main">${msgHead(1, '02', chipHtml('已完成', 'ok'))}` +
    `<div class="msg-card"><p class="card-lead">检索到 ${cards.length} 张证据卡（${esc(parts.join('、') || '类别见卡片')}），已标注来源、类别、相关性与局限；回执产物已写入工作台。</p>` +
    `<div class="ev-grid">${items}</div>` +
    `<div style="margin-top:8px"><button type="button" class="link-btn" data-open-evidence="1">在证据台账中查看 ${cards.length} 张证据卡 ${icon('arrow-right')}</button></div>` +
    techDetailsHTML([`evidence_set ${art.id}`, ...cards.map((c) => `${c.id}`)], `证据集 ${art.id}`) +
    `</div></div></article>`;
}

function analysisCardHTML() {
  const analysis = latestArtifact('analysis');
  if (!analysis) return '';
  const profile = latestArtifact('dataset_profile');
  const a = analysis.payload || {};
  const summary = a.summary || {};
  const preferred = ['G2', 'studytime', 'failures'];
  const corrKeys = preferred.filter((k) => a.correlations && a.correlations[k]);
  for (const k of Object.keys(a.correlations || {})) {
    if (corrKeys.length >= 3) break;
    if (!corrKeys.includes(k)) corrKeys.push(k);
  }
  const rows = [];
  rows.push(`<tr><td>样本量 n</td><td class="num">${esc(summary.n ?? a.n ?? '—')}</td><td>${esc(a.missingStrategy || '—')}（缺失 ${esc(summary.missing ?? '—')} 条；不填补）</td></tr>`);
  rows.push(`<tr><td>G3 均值 / 中位数 / 样本标准差</td><td class="num">${fmt(summary.mean)} / ${fmt(summary.median)} / ${fmt(summary.stdev)}</td><td>范围 ${esc(summary.min ?? '—')}–${esc(summary.max ?? '—')}</td></tr>`);
  for (const key of corrKeys) {
    const c = a.correlations[key];
    rows.push(`<tr><td>r（${esc(key)} × ${esc(a.target || 'G3')}）</td><td class="num">${fmt(c.r, 3)}</td><td>n = ${esc(c.n)} · ${esc(fmtPExpression(c.pValue))} · 缺失对 ${esc(c.missingPairs ?? '—')} · 关联非因果</td></tr>`);
  }
  const prov = profile?.payload?.provenance || a.provenance || {};
  const sourceLine = prov.citation ? truncate(prov.citation, 120) : (prov.datasetPath || '数据来源见来源清单');
  return `<article class="msg" data-card="analysis">${roleAvatar(3)}` +
    `<div class="msg-main">${msgHead(3, '04', chipHtml('已完成', 'ok'))}` +
    `<div class="msg-card">` +
    `<p class="card-lead">确定性统计结果来自本地运行时现算；样本量与缺失值处理说明来自产物本身，相关只作关联描述。</p>` +
    `<table class="stat-table" aria-label="分析结果与描述统计"><thead><tr><th scope="col">指标</th><th scope="col">数值</th><th scope="col">样本量 / 说明</th></tr></thead><tbody>${rows.join('')}</tbody></table>` +
    `<p class="mini-note">数据画像：${esc(profile?.payload?.rowCount ?? '—')} 行 × ${esc(profile?.payload?.columnCount ?? '—')} 列，缺失合计 ${esc(profile?.payload?.missingTotal ?? '—')}；数据来源：${esc(sourceLine)}。相关不代表因果：观察性数据不能推断因果。</p>` +
    `<div style="margin-top:8px">${tagHtml('真实公开数据/文献', 'primary')}</div>` +
    techDetailsHTML([`analysis ${analysis.id}`, profile ? `dataset_profile ${profile.id}` : ''], `分析产物 ${analysis.id}`) +
    `</div></div></article>`;
}

function draftCardHTML() {
  const draft = latestDraft();
  const ledger = latestArtifact('claim_ledger');
  if (!draft || !ledger) return '';
  const claims = snap()?.claims || [];
  const rows = claims.map((c) => {
    const info = claimStatusInfo(c);
    const selected = view.selectedClaim === c.id && view.wbTab === 'evidence';
    const plain = plainTechText(c.text);
    return `<button type="button" class="claim ${info.row}" data-claim="${esc(c.id)}" aria-label="${esc(claimAriaLabel(c, info))}" aria-pressed="${selected ? 'true' : 'false'}">` +
      `<span class="claim-text">${esc(claimSummaryText(c))}</span>` +
      `<span class="claim-foot"><span class="claim-flag ${info.cls}">${esc(info.label)}</span>${claimCountsHTML(c, { includeNoEvidence: true })}</span></button>`;
  }).join('');
  const draftTech = draft.supersedes ? `基于上一版修订（新版本保留旧版）` : '';
  const claimRefs = claims.flatMap((c) => [c.id, ...(c.evidenceIds || []), ...(c.artifactIds || [])]);
  return `<article class="msg" data-card="draft">${roleAvatar(4)}` +
    `<div class="msg-main">${msgHead(4, '05', chipHtml('已完成', 'ok'))}` +
    `<div class="msg-card"><p class="card-lead">草稿只由 Synthesizer 写入；当前 ${claims.length} 条主张逐条挂接证据卡或分析产物（第 ${esc(draft.version)} 版${draftTech ? `，${draftTech}` : ''}）。点击任意主张，在右侧查看证据卡、原文定位、复算值与审稿发现。</p>` +
    `<div class="claims" id="draftClaims">${rows}</div>` +
    techDetailsHTML([`草稿 ${draft.id} · v${draft.version}${draft.supersedes ? ` · supersedes ${draft.supersedes}` : ''}`, `台账 ${ledger.id} · v${ledger.version}`, ...claimRefs], `草稿 ${draft.id}`) +
    `</div></div></article>`;
}

function reviewCardHTML() {
  const review = latestArtifact('review');
  if (!review) return '';
  const findings = sortedFindings();
  const open = openBlockers();
  const claims = snap()?.claims || [];
  const rows = findings.map((f) => {
    const info = findingStatusInfo(f);
    const isBlocker = f.severity === 'blocker';
    const claim = f.claimId ? claims.find((c) => c.id === f.claimId) : null;
    const counts = claim ? claimCounts(claim) : null;
    const claimLine = claim
      ? `<div class="rr-claim"><span>涉及主张：${esc(truncate(plainTechText(claim.text), 120))}</span>` +
        `<span class="rr-counts">证据卡 ${counts.ev} · 复算值 ${counts.nr}</span></div>`
      : '';
    return `<div class="review-row${isBlocker && f.status === 'open' ? ' blocker' : ''}">` +
      `<div class="rr-main"><div class="rr-top">` +
      tagHtml(findingSeverityLabel(f), findingSeverityTagClass(f)) +
      techChip(f.id) + (f.claimId ? techChip(f.claimId) : '') +
      tagHtml(info.label, info.cls, 'f-status') +
      `</div><div class="rr-title">${esc(CATEGORY_ZH[f.category] || '其他')}</div>` +
      `<div class="rr-sub">${esc(truncate(f.message, 180))}</div>${claimLine}</div>` +
      (f.claimId ? `<button type="button" class="link-btn" data-jump-claim="${esc(f.claimId)}" aria-label="${esc(`查看证据链（审稿卡）：${f.id}${f.claimId ? ` / ${f.claimId}` : ''}`)}">查看证据链 ${icon('arrow-right')}</button>` : '') +
      `</div>`;
  }).join('');
  const chip = open.length > 0 ? chipHtml(`阻断 ${open.length} 条`, 'danger') : chipHtml('已解除', 'ok');
  const cta = open.length > 0
    ? `<button type="button" class="btn primary sm" data-goto-gate="1" style="margin-top:8px">去人工闸门处理（${open.length}）${icon('arrow-right')}</button>`
    : `<button type="button" class="btn sm" data-wb-tab="gate" style="margin-top:8px">查看人工决定记录 ${icon('arrow-right')}</button>`;
  return `<article class="msg" data-card="review" id="reviewCard">${roleAvatar(5, open.length > 0 ? 'alert' : 'ok')}` +
    `<div class="msg-main">${msgHead(5, '06', chip)}` +
    `<div class="msg-card block-card"><div class="finding-list">${rows}</div>` +
    `<p class="mini-note">Reviewer 只提出问题，不替代你做学术判断；只有 open blocker 阻断定稿，major/minor 保持 open 披露。审批决定在人工闸门中由你做出并留痕。</p>${cta}` +
    `</div></div></article>`;
}

function findingBlockHTML(f) {
  const info = findingStatusInfo(f);
  const expanded = view.expandedFinding === f.id;
  const claim = (snap()?.claims || []).find((c) => c.id === f.claimId);
  const isOpenBlocker = f.severity === 'blocker' && f.status === 'open';
  const isOpenMajor = f.severity !== 'blocker' && f.status === 'open';
  const catLabel = CATEGORY_ZH[f.category] || '其他';
  const headLabel = `${findingSeverityLabel(f)} · ${catLabel} · ${findingHeadStatusLabel(f)}${f.claimId ? ` · ${f.claimId}` : ''} · ${f.id}`;
  let h = `<div class="finding" data-finding="${esc(f.id)}" data-severity="${esc(f.severity)}" data-status="${esc(f.status)}">` +
    `<button type="button" class="finding-head" data-toggle-finding="${esc(f.id)}" aria-expanded="${expanded ? 'true' : 'false'}"${expanded ? ` aria-controls="fb-${esc(f.id)}"` : ''} aria-label="${esc(headLabel)}">` +
    tagHtml(findingSeverityLabel(f), findingSeverityTagClass(f)) +
    techChip(f.id) + (f.claimId ? techChip(f.claimId) : '') +
    `<span class="f-title">${esc(catLabel)}</span>` +
    `<span class="tag f-status ${info.cls}">${esc(info.label)}</span>` +
    `<span class="f-caret" aria-hidden="true">${icon(expanded ? 'chevron-up' : 'chevron-down')}</span></button>`;
  if (expanded) {
    h += `<div class="finding-body" id="fb-${esc(f.id)}">` +
      `<p class="f-msg">${esc(f.message)}</p>` +
      (f.suggestedAction ? `<div class="suggest-box"><span class="sb-label">审稿建议改写</span><span class="sb-text">${esc(f.suggestedAction)}</span></div>` : '') +
      findingEvidenceDetailsHTML(f) +
      (claim ? `<div class="f-claim-line"><span>涉及主张 ${esc(truncate(plainTechText(claim.text), 160))}</span>` +
        `<button type="button" class="link-btn" data-jump-claim="${esc(f.claimId)}" aria-label="${esc(`查看证据链（发现详情）：${f.id} / ${f.claimId}`)}">查看证据链 ${icon('arrow-right')}</button></div>` : '');
    if (isOpenMajor) {
      h += `<div class="f-readonly">提示项不阻断定稿：保持公开披露，无需人工处理即可进入定稿；如确需处理，可在审稿闸门查看说明。</div>`;
    } else if (!isOpenBlocker) {
      h += findingResultHTML(f);
    }
    const decision = lastDecisionForFinding(f.id);
    h += techDetailsHTML([
      `finding ${f.id}`,
      f.claimId ? `claim ${f.claimId}` : '',
      `category ${f.category}`,
      `severity ${f.severity}`,
      `status ${f.status}`,
      decision ? `decision ${decision.action}` : ''
    ], `发现 ${f.id}（对话流）`);
    h += `</div>`;
  }
  h += `</div>`;
  return h;
}

function gateClaimEvidenceHTML(card, eid, refCount) {
  const refs = typeof refCount === 'number' ? refCount : 0;
  if (!card) {
    return `<details class="gate-ev-details" data-gate-evidence="${esc(eid)}">` +
      `<summary class="gate-ev-summary"><span class="gate-ev-title">未找到证据卡</span><span class="gate-ev-refcount">被 ${refs} 条主张引用</span><span class="gate-ev-caret" aria-hidden="true">${icon('chevron-down')}</span></summary>` +
      `<div class="gate-ev-body"><p class="gate-field">未找到证据卡</p>${techDetailsHTML([`evidenceId ${eid}`], `证据卡 ${eid}（闸门缺失）`)}</div>` +
      `</details>`;
  }
  const rel = card.relevance ? `<p class="gate-field"><strong>相关性：</strong>${esc(RELEVANCE_ZH[card.relevance] || card.relevance)}</p>` : '';
  const locator = card.sourceLocator ? `<p class="gate-field"><strong>原文定位：</strong>${esc(card.sourceLocator)}</p>` : '';
  const hashDetail = card.sourceHash
    ? `<p class="gate-field"><strong>内容校验：</strong>${esc(hashAlgLabel(card))} ${techChip(shortHash(card.sourceHash))}${card.sourceHashTarget ? ` · 目标 ${esc(card.sourceHashTarget)}` : ''}</p>`
    : '';
  const limits = card.limitations ? `<p class="gate-field"><strong>局限：</strong>${esc(card.limitations)}</p>` : '';
  const tech = techDetailsHTML([
    `evidenceId ${card.id}`,
    `sourceHash ${card.sourceHash || '未提供'}`,
    `algorithm ${card.sourceHashAlgorithm || '—'}`,
    `target ${card.sourceHashTarget || '—'}`,
    `license ${card.license || '未提供'}`,
    `source ${card.source || '—'}`,
    `url ${card.url || '未提供'}`,
    `licenseUrl ${card.licenseUrl || '未提供'}`
  ], `证据卡 ${card.id}（闸门）`);
  const summary = `<summary class="gate-ev-summary">` +
    `<span class="gate-ev-tags">${tagHtml(categoryLabel(card.category), categoryTagClass(card.category))}</span>` +
    `<span class="gate-ev-refcount">被 ${refs} 条主张引用</span>` +
    `<span class="gate-ev-title">${esc(card.title)}</span>` +
    `<span class="gate-ev-caret" aria-hidden="true">${icon('chevron-down')}</span>` +
    `</summary>`;
  const body = `<div class="gate-ev-body">` +
    rel +
    `<blockquote class="gate-ev-quote">“${esc(card.quote)}”</blockquote>` +
    locator + hashDetail +
    `<p class="gate-field"><strong>来源：</strong>${esc(card.source || '—')}${card.authors ? ` · ${esc(card.authors)}` : ''}${card.year ? ` · ${esc(card.year)}` : ''}</p>` +
    limits + tech + `</div>`;
  return `<details class="gate-ev-details" data-gate-evidence="${esc(card.id)}">${summary}${body}</details>`;
}

function gateClaimColumnHTML() {
  const claims = snap()?.claims || [];
  const ordered = sortedFindings();
  const ids = [];
  for (const f of ordered) {
    if (f.claimId && !ids.includes(f.claimId) && claims.some((c) => c.id === f.claimId)) ids.push(f.claimId);
  }
  if (ids.length === 0) return '<p class="gate-empty">暂无关联主张。</p>';
  const cardMap = evidenceMap();
  const review = latestArtifact('review');
  const report = review?.payload?.verificationReport || null;
  const seenEvidence = new Set();
  const narrowGate = typeof window !== 'undefined' && window.innerWidth <= 1023;
  return ids.map((id) => {
    const c = claims.find((x) => x.id === id);
    const info = claimStatusInfo(c);
    const nrs = c.numberRefs || [];
    const failures = verificationFailuresForClaim(c.id);
    const evIds = c.evidenceIds || [];
    const freshEv = evIds.filter((eid) => !seenEvidence.has(eid));
    for (const eid of freshEv) seenEvidence.add(eid);
    const evHint = evIds.length
      ? (freshEv.length
        ? `<span class="gate-claim-evline"><strong>证据：</strong>${evIds.length} 张证据卡（见下方证据卡摘要）</span>`
        : `<span class="gate-claim-evline"><strong>证据：</strong>${evIds.length} 张证据卡（已在前文主张下列出）</span>`)
      : '<span class="gate-empty">未挂接可引用证据卡。</span>';
    const evidenceHtml = freshEv.length
      ? `<div class="gate-claim-sec gate-evidence-list">` +
        freshEv.map((eid) => gateClaimEvidenceHTML(cardMap[eid], eid, referencedClaimsForEvidence(eid).length)).join('') +
        `</div>`
      : '';
    const nrHtml = nrs.length
      ? `<div class="gate-claim-sec"><h3 class="gate-sec-title">复算值（${nrs.length} 项）</h3>` +
        numberRefsRowsHTML(nrs, c, { failures, consistent: !!(report && report.status === 'pass' && (report.failures || []).length === 0) }) +
        `<p class="gate-note">复算值来自本地确定性统计产物与 Verifier 核对（按 sourcePath 读取）；相关不等于因果。</p></div>`
      : '';
    const claimText = plainTechText(c.text);
    return `<article class="gate-claim ${info.row}" data-gate-claim="${esc(c.id)}">` +
      `<details class="gate-claim-details" data-gate-claim-details="${esc(c.id)}"${narrowGate ? '' : ' open'}>` +
        `<summary class="gate-claim-summary">` +
          `<span class="gate-claim-summary-head"><span class="claim-flag ${info.cls}">${esc(info.label)}</span><span class="gate-claim-counts"><span class="claim-count">证据卡 ${evIds.length}</span><span class="claim-count">复算值 ${nrs.length}</span></span></span>` +
          `<span class="gate-claim-summary-text">${esc(claimText)}</span>` +
          `<span class="gate-claim-collapse">收起主张</span>` +
          `<span class="gate-ev-caret" aria-hidden="true">${icon('chevron-down')}</span>` +
        `</summary>` +
        `<div class="gate-claim-body">` +
          `<div class="gate-claim-head"><span class="claim-flag ${info.cls}">${esc(info.label)}</span>${claimCountsHTML(c, { includeNoEvidence: true })}</div>` +
          `<p class="gate-claim-text">${esc(claimText)}</p>` +
          `<div class="gate-claim-foot">${evHint}<button type="button" class="link-btn" data-jump-claim="${esc(c.id)}" aria-label="查看证据链（主张）：${esc(c.id)}">查看证据链 ${icon('arrow-right')}</button></div>` +
          nrHtml + evidenceHtml +
          techDetailsHTML([
            `claim ${c.id}`,
            `verification ${c.verification || '—'}`,
            `evidenceIds ${evIds.join(', ') || '—'}`,
            `numberRefs ${nrs.length}`,
            `findings ${findingsForClaim(c.id).map((f) => f.id).join(', ') || '—'}`
          ], `主张 ${c.id}（闸门）`) +
        `</div>` +
      `</details>` +
      `</article>`;
  }).join('');
}

function gateDecisionColumnHTML() {
  const findings = sortedFindings();
  const claims = snap()?.claims || [];
  if (findings.length === 0) return '<p class="gate-empty">暂无需要人工决定的事项。</p>';
  const items = findings.map((f) => {
    const info = findingStatusInfo(f);
    const decision = lastDecisionForFinding(f.id);
    const claim = f.claimId ? claims.find((c) => c.id === f.claimId) : null;
    const cat = CATEGORY_ZH[f.category] || '其他';
    const isOpenBlocker = f.severity === 'blocker' && f.status === 'open';
    const isOpenMajor = f.severity !== 'blocker' && f.status === 'open';
    const isOverride = f.status === 'overridden' || decision?.action === 'override';
    const claimText = plainTechText(claim?.text || '—');
    const claimLine = `<p class="gd-claim" id="gd-claim-${esc(f.id)}"><strong>涉及主张：</strong>${esc(claimText)}</p>`;
    const actionStatus = f.status === 'open' ? '待处理' : (isOverride ? '已写理由覆盖' : '已处理');
    const actionCtx = `${findingSeverityLabel(f)} · ${cat}${f.claimId ? `（${f.claimId}）` : ''} · ${f.id} · ${actionStatus}`;
    let body = '';
    if (isOpenBlocker) {
      body += `<div class="f-actions">` +
        `<button type="button" class="btn primary sm" data-gate-action="accept" data-finding="${esc(f.id)}" aria-label="${esc(`接受修改：${actionCtx}`)}">接受修改</button>` +
        `<button type="button" class="btn sm" data-gate-action="rewrite" data-finding="${esc(f.id)}" aria-label="${esc(`手动改写：${actionCtx}`)}">手动改写</button>` +
        `<button type="button" class="btn sm" data-gate-action="ignore" data-finding="${esc(f.id)}" aria-label="${esc(`写理由覆盖：${actionCtx} · 人工覆盖，不算系统通过`)}">写理由覆盖</button>` +
        `</div>`;
      if (view.gateForm && view.gateForm.findingId === f.id) {
        const mode = view.gateForm.mode;
        const isRewrite = mode === 'rewrite';
        body += `<div class="f-form" id="gateForm">` +
          `<label for="gateText">${isRewrite ? '手动改写主张文本（空内容不能保存；保存后生成新草稿版本）' : '覆盖理由（必填；记录为人工覆盖，不算系统通过）'}</label>` +
          `<textarea id="gateText" spellcheck="false" aria-describedby="gateHint" placeholder="${isRewrite ? '输入你认可的表述…' : '写明为什么保留原文，例如：仅作课程示例，会在局限中说明…'}"></textarea>` +
          `<div class="f-form-foot"><span class="f-form-hint" id="gateHint">${isRewrite ? '保存后将按手动改写文本修订草稿并写入运行轨迹。' : '理由不能为空；人工覆盖，不算系统通过。'}</span>` +
          `<span class="f-form-btns"><button type="button" class="btn sm" data-gate-cancel="1">取消</button>` +
          `<button type="button" class="btn primary sm" id="gateConfirm" data-gate-confirm="${mode}" data-finding="${esc(f.id)}" disabled>${isRewrite ? '保存改写' : '确认覆盖'}</button></span></div>` +
          `</div>`;
      }
    } else if (isOpenMajor) {
      body += `<p class="gd-note">提示项不阻断定稿：保持公开披露，无需人工处理。</p>`;
    } else if (isOverride) {
      body += `<p class="gd-record gd-override"><strong>人工覆盖，不算系统通过</strong>${decision?.reason ? ` · 理由：${esc(decision.reason)}` : ''}</p>`;
    } else {
      const actionText = decision ? decisionLabel(decision.action) : info.label;
      body += `<p class="gd-record"><strong>${esc(actionText)}</strong>${decision?.reason ? ` · 理由：${esc(decision.reason)}` : ''}</p>`;
    }
    const statusLabel = isOverride ? '已写理由覆盖' : info.label;
    const headStatus = isOverride ? '' : tagHtml(info.label, info.cls, 'f-status');
    const stateCls = isOverride ? ' is-override' : (f.status === 'resolved' ? ' is-done' : '');
    return `<section class="gate-decision-item${stateCls}" data-decision-for="${esc(f.id)}" data-decision-severity="${esc(f.severity)}" data-decision-status="${esc(f.status)}" aria-label="${esc(`处理 ${cat}${f.claimId ? `（${f.claimId}）` : ''}：${statusLabel}`)}" aria-describedby="gd-claim-${esc(f.id)}">` +
      `<div class="gd-head"><span class="gd-cat">${esc(cat)}</span>${headStatus}</div>` +
      claimLine + body + `</section>`;
  }).join('');
  const callout = `<div class="override-callout" role="note" aria-label="人工覆盖说明">` +
    `<strong>写理由覆盖：人工覆盖，不算系统通过</strong>` +
    `<p>写理由覆盖仅记为「人工覆盖，不算系统通过」：保留原文并留下你的理由，不伪装为已修正；导出档案与运行轨迹都会保留覆盖标记与理由。</p></div>`;
  const legend = `<div class="gate-decision-legend" aria-label="三种人工决定说明">` +
    `<div class="gd-legend-item"><h3>接受修改</h3><p>按 Reviewer 建议改写；生成新草稿版本，审稿发现记为已接受修改。</p></div>` +
    `<div class="gd-legend-item"><h3>手动改写</h3><p>写入非空改写文本；生成新草稿版本，审稿发现记为已手动改写。</p></div>` +
    `<div class="gd-legend-item"><h3>写理由覆盖</h3><p>填写非空理由保留原文；记为人工覆盖，不算系统通过，绝不记为已处理。</p></div>` +
    `</div>`;
  return items + callout + legend;
}

function gateCardHTML() {
  if (!latestArtifact('review')) return '';
  const findings = sortedFindings();
  const open = openBlockers();
  const chip = open.length > 0 ? chipHtml('等待你决定', 'danger') : chipHtml('人工闸门已完成', 'ok');
  const intro = open.length > 0
    ? ''
    : '阻断项已全部处理；所有人工决定已写入运行轨迹，并会随研究档案一起导出。';
  const introDetails = (open.length > 0 && view.blockerIntroShown)
    ? `<details class="blocker-intro-details" id="blockerIntro"><summary>${esc(BLOCKER_INTRO_TITLE)}</summary><div class="bi-text">${esc(BLOCKER_INTRO_TEXT)}</div></details>`
    : '';
  const gateRule = `<div class="gate-rule"><strong>闸门规则不变：</strong>有阻断不能定稿 / 导出</div>`;
  const claimCol = `<section class="gate-col gate-col-claim" data-gate-col="claim" aria-labelledby="gateColClaimTitle">` +
      `<div class="gate-col-head"><div class="gate-col-k">01 / CLAIM</div><h2 id="gateColClaimTitle">主张与证据</h2><p>运行时草稿与证据集；不重算、不编造</p></div>` +
      `<div class="gate-col-body" id="gateColClaim">${gateClaimColumnHTML()}</div>` +
    `</section>`;
  const reviewCol = `<section class="gate-col gate-col-review" data-gate-col="review" aria-labelledby="gateColReviewTitle">` +
      `<div class="gate-col-head"><div class="gate-col-k">02 / REVIEW</div><h2 id="gateColReviewTitle">Reviewer 审稿发现</h2><p>只在真实运行时产生；不预渲染假发现</p></div>` +
      `<div class="gate-col-body" id="gateColReview">${findings.map((f) => findingBlockHTML(f)).join('')}${gateRule}</div>` +
    `</section>`;
  const decisionCol = `<section class="gate-col gate-col-decision" data-gate-col="decision" aria-labelledby="gateColDecisionTitle">` +
      `<div class="gate-col-head"><div class="gate-col-k">03 / DECISION</div><h2 id="gateColDecisionTitle">你的决定</h2><p>三种既有动作；人工覆盖，不算系统通过</p></div>` +
      `<div class="gate-col-body" id="gateColDecision">${gateDecisionColumnHTML()}</div>` +
    `</section>`;
  const board = `<div class="gate-board" id="gateBoard">` +
    (isGateMedium() ? decisionCol + claimCol + reviewCol : claimCol + reviewCol + decisionCol) +
    `</div>`;
  return `<article class="msg" data-card="gate" id="gateCard"><span class="avatar you" aria-hidden="true">你</span>` +
    `<div class="msg-main"><div class="msg-head"><b id="gateTitle" tabindex="-1">人工闸门</b><span class="role" title="${esc(GATE_RAIL_TECH)}" aria-description="${esc(GATE_RAIL_TECH)}" aria-describedby="gateTechDesc">审稿 → 定稿之间</span><span class="stage-tag">阶段 06 门控</span><span class="spacer"></span>${chip}</div>` +
    `<div class="msg-card gate-card">${introDetails}${intro ? `<p class="card-lead">${esc(intro)}</p>` : ''}${board}</div></div></article>`;
}

function finalizeCardHTML() {
  if (view.uiPhase !== 'ready' && view.uiPhase !== 'done') return '';
  const decisions = snap()?.decisions || [];
  const accepted = decisions.filter((d) => d.action === 'accept_fix').length;
  const edited = decisions.filter((d) => d.action === 'edit').length;
  const overridden = decisions.filter((d) => d.action === 'override').length;
  const findings = snap()?.findings || [];
  const openNonBlockers = findings.filter((f) => f.severity !== 'blocker' && f.status === 'open').length;
  const parts = [];
  if (accepted) parts.push(`接受修改 ${accepted} 条`);
  if (edited) parts.push(`手动改写 ${edited} 条`);
  if (overridden) parts.push(`写理由覆盖 ${overridden} 条（人工覆盖，不算系统通过）`);
  const summary = parts.join(' · ') || '无需阻断处理';
  const draft = latestDraft();
  const dossier = latestArtifact('dossier');
  const isDone = view.uiPhase === 'done' && view.finalizedUi;
  const exportLabel = isDone ? '查看导出清单' : '导出研究档案';
  const exportAria = isDone ? '查看导出清单：定稿卡' : '导出研究档案：定稿卡';
  const doneChip = isDone ? chipHtml('已完成', 'ok') : chipHtml('待导出', 'primary');
  return `<article class="msg" data-card="finalize" id="finalizeCard">${roleAvatar(0, isDone ? 'ok' : '')}` +
    `<div class="msg-main">${msgHead(0, '07', doneChip)}` +
    `<div class="msg-card final-card">` +
    `<p class="card-lead">人工闸门已完成：${esc(summary)}${openNonBlockers ? `；提示项保持公开披露 ${openNonBlockers} 条（不阻断定稿）` : ''}。</p>` +
    `<div class="gate-summary"><span class="ref-chip">${draft ? `第 ${esc(draft.version)} 版草稿` : '—'}</span><span class="ref-chip">Markdown</span><span class="ref-chip">JSON 数据包</span><span class="ref-chip">运行轨迹 ${(snap()?.session || []).length} 条</span></div>` +
    `<p class="mini-note">人工覆盖，不算系统通过，研究档案中会与接受修改 / 手动改写明确区分标注；全部决定与理由写入运行轨迹。</p>` +
    techDetailsHTML([
      `draft ${draft ? draft.id : '—'}`,
      dossier ? `dossier ${dossier.id}` : '',
      `overridden / accept_fix / edit 区分标注`,
      `RunBundle 字段见 run-bundle.json`,
      'SessionLog 记录全部决定与理由'
    ], '定稿卡') +
    `<div class="final-actions">` +
    `<button type="button" class="btn" data-export="finalize" aria-label="${exportAria}">${exportLabel}</button>` +
    `<span class="hint">${isDone ? '已生成：research-dossier.md + run-bundle.json + trace.jsonl' : '打开导出清单并下载真实文件（Markdown + JSON 数据包 + 运行轨迹）'}</span>` +
    `</div></div></div></article>`;
}

function buildStreamHTML() {
  const parts = [];
  const summary = blockerSummaryHTML();
  if (summary) parts.push(summary);
  const nonRunnable = !!(view.routeResult && isNonRunnableRoute(view.routeResult.route));
  if (view.uiPhase === 'idle' || view.uiPhase === 'failed') {
    if (nonRunnable) {
      parts.push(userBubbleHTML());
      parts.push(routeResultHTML());
    } else {
      parts.push(welcomeHTML());
    }
  } else {
    parts.push(userBubbleHTML());
  }
  if (view.routeResult && view.routeResult.route === 'builtin_demo') parts.push(routeReceiptHTML());
  parts.push(planCardHTML());
  if (latestArtifact('evidence_set')) parts.push(evidenceCardHTML());
  if (view.uiPhase === 'running') {
    const def = currentRunningStepDef();
    if (def && ['scout', 'design', 'analyze', 'draft', 'review'].includes(def.id)) parts.push(skeletonCardHTML(def));
  }
  if (latestArtifact('analysis')) parts.push(analysisCardHTML());
  if (latestArtifact('draft') && snap()?.claims) parts.push(draftCardHTML());
  if (latestArtifact('review')) {
    parts.push(reviewCardHTML());
    parts.push(gateCardHTML());
  }
  parts.push(finalizeCardHTML());
  return parts.join('');
}

function renderStream() {
  const el = $('#stream');
  el.classList.toggle('gate-form-open', !!view.gateForm);
  const prev = el.scrollTop;
  const hadKeep = view.keepScroll;
  const inner = $('#streamInner');
  inner.innerHTML = buildStreamHTML();
  if (view.scrollToGate) {
    const gate = document.getElementById('gateCard');
    if (gate) {
      const summary = document.getElementById('blockerSummary');
      let stickyH = 0;
      if (summary) {
        const st = getComputedStyle(summary);
        if (st.position === 'sticky') stickyH = summary.getBoundingClientRect().height;
      }
      el.scrollTop = el.scrollTop + (gate.getBoundingClientRect().top - el.getBoundingClientRect().top) - stickyH - 8;
    } else {
      el.scrollTop = el.scrollHeight;
    }
    view.scrollToGate = false;
  } else if (hadKeep) {
    el.scrollTop = prev;
  } else if (view.uiPhase === 'idle' || view.uiPhase === 'failed') {
    // T-12D RT-T12D-01：空态/失败态仅欢迎块，保持顶部对齐，标题/价值句/主入口在可视区
    el.scrollTop = 0;
  } else {
    el.scrollTop = el.scrollHeight;
  }
  view.keepScroll = false;
}

function scrollFindingIntoView(findingId) {
  const stream = $('#stream');
  if (!stream) return;
  const el = document.querySelector(`#gateCard .finding[data-finding="${findingId}"]`);
  if (!el) return;
  const summary = document.getElementById('blockerSummary');
  let stickyH = 0;
  if (summary) {
    const st = getComputedStyle(summary);
    if (st.position === 'sticky') stickyH = summary.getBoundingClientRect().height;
  }
  const sRect = stream.getBoundingClientRect();
  const head = el.querySelector('.finding-head') || el;
  const fRect = head.getBoundingClientRect();
  const desiredTop = sRect.top + stickyH + 8;
  if (Math.abs(fRect.top - desiredTop) > 0.5) {
    stream.scrollTop += (fRect.top - desiredTop);
  }
}

function updateClaimHighlights() {
  $$('#draftClaims [data-claim]').forEach((b) => {
    const id = b.getAttribute('data-claim');
    b.setAttribute('aria-pressed', (view.selectedClaim === id && view.wbTab === 'evidence') ? 'true' : 'false');
  });
}

// ---------------- 渲染：工作台 ----------------

function uiArtifacts() {
  const s = snap();
  const brief = latestArtifact('mission_brief');
  const evidence = latestArtifact('evidence_set');
  const protocol = latestArtifact('protocol');
  const profile = latestArtifact('dataset_profile');
  const analysis = latestArtifact('analysis');
  const ledger = latestArtifact('claim_ledger');
  const draft = latestArtifact('draft');
  const review = latestArtifact('review');
  const dossier = latestArtifact('dossier');
  const claims = s?.claims || [];
  const findings = s?.findings || [];
  const cards = evidence?.payload?.cards || [];
  const isDone = view.uiPhase === 'done' && view.finalizedUi;
  const blockerCount = openBlockersIn(findings).length;
  const majorCount = findings.filter((f) => f.severity === 'major').length;
  const minorCount = findings.filter((f) => f.severity === 'minor').length;
  return [
    {
      key: 'brief',
      short: '简报',
      name: '研究简报',
      artifacts: brief ? [brief] : [],
      ready: !!brief,
      desc: '界定研究对象、范围、交付物与“不回答什么”。',
      detail: brief
        ? `问题：${brief.payload.question}；范围：${(brief.payload.scope || []).join('；')}；不回答：${(brief.payload.nonGoals || []).join('；')}`
        : '',
      producer: brief?.producedBy,
      tool: (brief?.toolIds || []).join(', ') || '—',
      input: (brief?.sourceIds || []).join(', ') || '用户研究问题输入'
    },
    {
      key: 'evidence',
      short: '证据',
      name: '证据卡',
      artifacts: evidence ? [evidence] : [],
      ready: !!evidence,
      desc: `${cards.length} 张证据卡，标注来源、类别、相关性与局限。`,
      detail: evidence
        ? `类别统计：${Object.entries(cards.reduce((acc, c) => { acc[c.category] = (acc[c.category] || 0) + 1; return acc; }, {})).map(([k, v]) => `${categoryLabel(k)} ${v}`).join('、')}；策略：${evidence.payload.policy || '—'}`
        : '',
      producer: evidence?.producedBy,
      tool: (evidence?.toolIds || []).join(', ') || '—',
      input: (evidence?.sourceIds || []).join(', ') || '—'
    },
    {
      key: 'protocol',
      short: '设计',
      name: '研究设计',
      artifacts: protocol ? [protocol] : [],
      ready: !!protocol,
      desc: '变量表、分析计划、缺失值策略与局限。',
      detail: protocol
        ? `设计：${protocol.payload.design}（causalInference=${String(protocol.payload.causalInference)}）；目标：${protocol.payload.target?.name || '—'}；缺失策略：${protocol.payload.missingStrategy} — ${protocol.payload.missingNote || ''}；计划 ${(protocol.payload.analysisPlan || []).length} 项。`
        : '',
      producer: protocol?.producedBy,
      tool: (protocol?.toolIds || []).join(', ') || '—',
      input: (protocol?.sourceIds || []).join(', ') || '—'
    },
    {
      key: 'analysis',
      short: '分析',
      name: '分析结果',
      artifacts: [profile, analysis].filter(Boolean),
      ready: !!(profile && analysis),
      desc: '数据画像与确定性统计结果（带样本量 n 与缺失值处理说明）。',
      detail: analysis
        ? `数据画像 ${profile?.id || '—'}：${profile?.payload?.rowCount ?? '—'} 行 × ${profile?.payload?.columnCount ?? '—'} 列，缺失 ${profile?.payload?.missingTotal ?? '—'}；分析 ${analysis.id}：n=${analysis.payload.n}，缺失策略 ${analysis.payload.missingStrategy}，${analysis.payload.missingNote || ''}；相关不等于因果。`
        : '',
      producer: analysis?.producedBy || profile?.producedBy,
      tool: [...new Set([...(profile?.toolIds || []), ...(analysis?.toolIds || [])])].join(', ') || '—',
      input: (analysis?.sourceIds || []).join(', ') || '—'
    },
    {
      key: 'draft',
      short: '草稿',
      name: '证据链草稿',
      artifacts: [ledger, draft].filter(Boolean),
      ready: !!(ledger && draft),
      desc: `${claims.length} 条主张与不可变草稿版本。`,
      detail: draft
        ? `当前草稿 ${draft.id}（v${draft.version}${draft.supersedes ? `，supersedes ${draft.supersedes}` : ''}）；台账 ${ledger.id}（v${ledger.version}）；${draft.payload.revisionNote || ''}；每条主张挂 evidenceIds / artifactIds 或标 needs_evidence。`
        : '',
      producer: draft?.producedBy || ledger?.producedBy,
      tool: (draft?.toolIds || []).join(', ') || '—',
      input: (draft?.sourceIds || []).join(', ') || '—'
    },
    {
      key: 'review',
      short: '审稿',
      name: '审稿意见',
      artifacts: review ? [review] : [],
      ready: !!review,
      desc: `${findings.length} 条审稿发现（blocker ${blockerCount} · major ${majorCount} · minor ${minorCount}）。`,
      detail: review
        ? `当前审稿 ${review.id}（v${review.version}）；策略 ${review.payload.policy || '—'}；${review.payload.note || ''}`
        : '',
      producer: review?.producedBy,
      tool: (review?.toolIds || []).join(', ') || '—',
      input: (review?.sourceIds || []).join(', ') || '—'
    },
    {
      key: 'dossier',
      short: '档案',
      name: '研究档案',
      artifacts: isDone && dossier ? [dossier] : [],
      ready: isDone && !!dossier,
      desc: 'Markdown + JSON 数据包 + 运行轨迹。',
      detail: isDone && dossier
        ? `档案产物 ${dossier.id}（v${dossier.version}）；schemaVersion ${dossier.payload.schemaVersion || '—'}；包含 ${dossier.payload.claims?.length ?? 0} 条主张、${dossier.payload.findings?.length ?? 0} 条发现、${dossier.payload.decisions?.length ?? 0} 条人工决定、${dossier.payload.charts?.length ?? 0} 幅内联 SVG 图表、验证摘要（${dossier.payload.verificationSummary?.verificationLevel || '—'}）与证据来源表；导出文件：research-dossier.md、run-bundle.json、trace.jsonl。`
        : '',
      producer: dossier?.producedBy,
      tool: (dossier?.toolIds || []).join(', ') || '—',
      input: (dossier?.sourceIds || []).join(', ') || '—'
    }
  ];
}

function activateWbTab(tabId) {
  const ids = ['artifacts', 'evidence', 'gate', 'trace'];
  if (!ids.includes(tabId)) return;
  view.wbTab = tabId;
  view.keepScroll = true;
  renderWorkbench();
  renderStream();
  renderAgents();
  openWbForContext();
  const tab = document.getElementById(`wbtab-${tabId}`);
  if (tab) {
    try { tab.focus({ preventScroll: true }); } catch { tab.focus(); }
  }
}

function activateEvidenceSub(next) {
  if (!['claims', 'evidences'].includes(next)) return;
  view.evidenceView = next;
  view.keepScroll = true;
  renderWorkbench();
  const sub = document.querySelector(`#wbPanel [data-evidence-sub="${view.evidenceView}"]`);
  if (sub) {
    try { sub.focus({ preventScroll: true }); } catch { sub.focus(); }
  }
}

function renderWorkbench() {
  const s = snap();
  if (!s) return;
  const items = uiArtifacts();
  const generated = items.filter((a) => a.ready).length;
  const claims = s.claims || [];
  const cards = evidenceCards();
  const evidenceCount = latestArtifact('draft') ? claims.length : (latestArtifact('evidence_set') ? cards.length : 0);
  const gateCount = latestArtifact('review') ? openBlockers().length : 0;
  const traceCount = (s.session || []).length;
  const counts = {
    artifacts: `${generated}/7`,
    evidence: String(evidenceCount),
    gate: String(gateCount),
    trace: String(traceCount)
  };
  const tabs = [
    { id: 'artifacts', label: '产物' },
    { id: 'evidence', label: '证据与主张' },
    { id: 'gate', label: '审稿闸门' },
    { id: 'trace', label: '运行轨迹' }
  ];
  const tabHtml = tabs.map((t) => {
    const sel = view.wbTab === t.id;
    return `<button type="button" class="wb-tab" role="tab" id="wbtab-${t.id}" aria-selected="${sel ? 'true' : 'false'}" aria-controls="wbPanel" tabindex="${sel ? '0' : '-1'}" data-wb-tab="${t.id}">${t.label}<span class="cnt">${esc(counts[t.id])}</span></button>`;
  }).join('');
  $('#wbTabs').innerHTML = tabHtml;
  const panel = $('#wbPanel');
  panel.setAttribute('aria-labelledby', `wbtab-${view.wbTab}`);
  panel.innerHTML = view.wbTab === 'artifacts' ? artifactsPanelHTML(items)
    : view.wbTab === 'evidence' ? evidencePanelHTML()
      : view.wbTab === 'gate' ? gatePanelHTML()
        : tracePanelHTML();
  panel.scrollTop = 0;
  setDrawerTabOrder($('#workbench'), !isMobile() ? view.wbOpen : view.mobileWbOpen);
}

function artifactsPanelHTML(items) {
  const rows = items.map((a) => {
    const sel = view.selectedArtifact === a.key && a.ready;
    const ids = a.artifacts.map((x) => x.id).join(', ');
    return `<button type="button" class="artifact-row" data-artifact="${esc(a.key)}" aria-pressed="${sel ? 'true' : 'false'}"${a.ready ? '' : ' disabled'}>` +
      `<span class="art-ico" aria-hidden="true">${esc(a.short)}</span>` +
      `<span class="art-main"><span class="a-name">${esc(a.name)}</span><span class="a-meta">${esc(a.ready ? `${ids} · ${a.producer || '—'}` : '—')}</span></span>` +
      `<span class="art-state ${a.ready ? 'done' : 'pending'}">${a.ready ? '已生成' : (a.key === 'dossier' && view.uiPhase === 'ready' ? '待定稿' : '待生成')}</span></button>`;
  }).join('');
  const sel = items.find((a) => a.key === view.selectedArtifact && a.ready);
  let detail = '';
  if (sel) {
    const versions = sel.artifacts.map((x) => `${x.id} · v${x.version} · 不可变记录${x.supersedes ? `（supersedes ${x.supersedes}）` : ''}`).join('<br>');
    const dossierPayload = sel.key === 'dossier' && sel.artifacts[0] && sel.artifacts[0].payload
      ? sel.artifacts[0].payload
      : null;
    const dossierPreview = dossierPayload
      ? renderDossierPreviewHTML({
        idPrefix: 'wb-dossier',
        headingLevel: 4,
        charts: dossierPayload.charts,
        verificationSummary: dossierPayload.verificationSummary,
        evidenceSources: dossierPayload.evidenceSources
      })
      : '';
    detail = `<div class="artifact-detail"><h3>${esc(sel.name)}${sel.artifacts.map((x) => `<span class="ref-chip">${esc(x.id)}</span>`).join('')}<span class="tag ok">已生成</span></h3>` +
      `<p>${esc(sel.detail || sel.desc)}</p>` +
      `<dl class="kv"><dt>产出 Agent</dt><dd>${esc(sel.producer || '—')}</dd>` +
      `<dt>工具</dt><dd>${esc(sel.tool)}</dd>` +
      `<dt>输入引用</dt><dd>${esc(sel.input)}</dd>` +
      `<dt>版本</dt><dd>${versions}</dd></dl>` +
      dossierPreview + `</div>`;
  }
  const hint = view.uiPhase === 'idle'
    ? '<p class="mini-note" style="margin-bottom:8px">任务尚未运行：产物会在各阶段完成后逐条出现，可点开查看产出 Agent、工具与引用。</p>'
    : '';
  return hint + `<div class="artifact-list" aria-label="产物列表">${rows}</div>` + detail;
}

function evidenceFullHTML(c) {
  const rel = c.relevance ? tagHtml(`相关性：${RELEVANCE_ZH[c.relevance] || c.relevance}`, '') : '';
  const locator = c.sourceLocator ? `<p class="ef-line ef-locator">原文定位：${esc(c.sourceLocator)}</p>` : '';
  const hashLine = c.sourceHash
    ? `<p class="ef-line ef-hash">内容校验：${esc(hashAlgLabel(c))} <span class="tech-chip">${esc(shortHash(c.sourceHash))}</span>${c.sourceHashTarget ? ` · 目标 ${esc(c.sourceHashTarget)}` : ''}</p>`
    : '';
  const refClaims = referencedClaimsForEvidence(c.id);
  const refLine = refClaims.length > 1
    ? `<button type="button" class="link-btn ef-refs" data-jump-claim="${esc(refClaims[0].id)}">被 ${refClaims.length} 条主张引用 ${icon('arrow-right')}</button>`
    : '';
  const tech = techDetailsHTML([
    `evidenceId ${c.id}`,
    `sourceHash ${c.sourceHash || '未提供'}`,
    `algorithm ${c.sourceHashAlgorithm || '—'}`,
    `target ${c.sourceHashTarget || '—'}`,
    `license ${c.license || '未提供'}`,
    `source ${c.source}`,
    `url ${c.url || '未提供'}`,
    `licenseUrl ${c.licenseUrl || '未提供'}`,
    `quoteType ${c.quoteType || '—'}`,
    `checkedBy ${c.checkedBy || '—'}`,
    `checkedAt ${c.checkedAt || '—'}`
  ], `证据卡 ${c.id}（工作台）`);
  return `<div class="ev-full" data-evidence-id="${esc(c.id)}">` +
    `<div class="ef-head"><span class="ef-tags">${tagHtml(categoryLabel(c.category), categoryTagClass(c.category))}${rel}</span></div>` +
    `<h4>${esc(c.title)}</h4>` +
    `<p class="ef-quote">“${esc(c.quote)}”</p>` +
    locator + hashLine +
    `<p class="ef-line ef-source">来源：${esc(c.source)}${c.authors ? ` · ${esc(c.authors)}` : ''}${c.year ? ` · ${esc(c.year)}` : ''}</p>` +
    (c.limitations ? `<p class="ef-line ef-limits">局限：${esc(c.limitations)}</p>` : '') +
    refLine + tech + `</div>`;
}

function findingReviewItemHTML(f) {
  const info = findingStatusInfo(f);
  const cat = CATEGORY_ZH[f.category] || '其他';
  return `<div class="fd-item" data-finding-ref="${esc(f.id)}">` +
    `<div class="fd-top">${tagHtml(findingSeverityLabel(f), findingSeverityTagClass(f))}` +
    `<span class="fd-cat">${esc(cat)}</span>${tagHtml(info.label, info.cls, 'f-status')}</div>` +
    `<p class="fd-msg">${esc(f.message)}</p>` +
    (f.suggestedAction ? `<p class="fd-suggest">建议：${esc(f.suggestedAction)}</p>` : '') +
    (f.status !== 'open' ? findingResultHTML(f) : '') +
    `<div class="fd-actions"><button type="button" class="link-btn" data-goto-finding="${esc(f.id)}" aria-label="${esc(`${f.status === 'open' ? '去人工闸门处理' : '查看决定'}：${f.id} ${cat}`)}">${f.status === 'open' ? '去人工闸门处理' : '查看决定'} ${icon('arrow-right')}</button></div>` +
    `</div>`;
}

function claimDetailHTML(c, cardMap) {
  const info = claimStatusInfo(c);
  const counts = claimCounts(c);
  const findings = findingsForClaim(c.id);
  const review = latestArtifact('review');
  const report = review?.payload?.verificationReport || null;
  const failures = verificationFailuresForClaim(c.id);

  // 1) 主张 header：状态 + 主张文本 + 真实计数
  let html = `<div class="detail-card" data-claim-detail="${esc(c.id)}" aria-label="${esc(claimAriaLabel(c, info))}">` +
    `<div class="dc-head"><span class="claim-flag ${info.cls}">${esc(info.label)}</span>` +
    `<span class="dc-counts">核验：${esc(info.label)} · 证据卡 ${counts.ev} 张 · 复算值 ${counts.nr} 项 · 审稿发现 ${counts.fd} 条</span></div>` +
    `<p class="dc-text">${esc(plainTechText(c.text))}</p>`;

  // 2) 证据依据
  html += `<section class="dc-sec" data-section="evidence"><h4 class="dc-sec-title">证据依据（${counts.ev} 张证据卡）</h4>`;
  if ((c.evidenceIds || []).length) {
    const cardsHtml = [];
    for (const eid of c.evidenceIds) {
      const card = cardMap[eid];
      if (card) cardsHtml.push(evidenceFullHTML(card));
      else cardsHtml.push(`<div class="ev-full"><p class="ef-missing">未找到证据卡</p>${techDetailsHTML([`evidenceId ${eid}`], `证据卡 ${eid}（工作台缺失）`)}</div>`);
    }
    const firstTwo = cardsHtml.slice(0, 2);
    const rest = cardsHtml.slice(2);
    html += firstTwo.join('');
    if (rest.length) {
      html += `<details class="ev-more"><summary>展开其余 ${rest.length} 张证据卡</summary>${rest.join('')}</details>`;
    }
  } else {
    const blockerCount = findings.filter((f) => f.severity === 'blocker').length;
    const nrCount = counts.nr;
    const artCount = (c.artifactIds || []).length;
    const blockerSuffix = blockerCount ? `，Reviewer 已生成 ${blockerCount} 条阻断发现` : '';
    if (nrCount > 0 || artCount > 0) {
      const supportParts = [];
      if (nrCount > 0) supportParts.push(`${nrCount} 项复算值`);
      if (artCount > 0) supportParts.push(`${artCount} 个分析产物`);
      const supportText = supportParts.join('与');
      if (c.verification === 'supported') {
        html += `<div class="no-evidence"><strong>未挂接可引用证据卡。</strong>该主张由${supportText}支持（见下方）${blockerSuffix}；需补充可核对证据卡、手动改写或写理由覆盖。</div>`;
      } else {
        const verifyText = verificationLabel(c.verification);
        html += `<div class="no-evidence"><strong>未挂接可引用证据卡。</strong>该主张有${supportText}可核对，但尚未达到证据支持门槛（核验：${verifyText}）${blockerSuffix}；需补充可核对证据卡、手动改写或写理由覆盖。</div>`;
      }
    } else {
      html += `<div class="no-evidence"><strong>未挂接可引用证据卡。</strong>该主张未被证据卡或分析产物支持${blockerSuffix}；需补充可核对证据、手动改写或写理由覆盖。</div>`;
    }
  }
  html += `</section>`;

  // 3) 复算值（numberRefs）
  const nrs = c.numberRefs || [];
  if (nrs.length > 0) {
    const consistent = !!(report && report.status === 'pass' && (report.failures || []).length === 0);
    html += `<section class="dc-sec" data-section="number-refs"><h4 class="dc-sec-title">复算值（${nrs.length} 项）</h4>` +
      numberRefsWithMoreHTML(nrs, c, { failures, consistent }) +
      `<p class="mini-note">复算值来自本地确定性统计产物与 Verifier 核对（按 sourcePath 读取）；相关不等于因果。</p></section>`;
  }

  // 4) 审稿发现
  if (review) {
    html += `<section class="dc-sec" data-section="findings"><h4 class="dc-sec-title">审稿发现（${findings.length} 条）</h4>`;
    if (findings.length === 0) {
      html += '<p class="mini-note">暂无针对该主张的审稿发现</p>';
    } else {
      const first3 = findings.slice(0, 3).map(findingReviewItemHTML).join('');
      const rest = findings.slice(3).map(findingReviewItemHTML).join('');
      html += `<div class="fd-list">${first3}</div>`;
      if (rest) html += `<details class="fd-more"><summary>展开其余 ${findings.length - 3} 条审稿发现</summary><div class="fd-list">${rest}</div></details>`;
    }
    html += `</section>`;
  }

  // 5) 技术详情（默认折叠）
  const techLines = [
    `claim ${c.id}`,
    `claimType ${c.claimType || '—'}`,
    `section ${c.section || '—'}`,
    `verification ${c.verification || '—'}`,
    `evidenceIds ${(c.evidenceIds || []).join(', ') || '—'}`,
    `artifactIds ${(c.artifactIds || []).join(', ') || '—'}`,
    `numberRefs ${nrs.length}`,
    `findings ${findings.map((f) => `${f.id}:${f.category}/${f.severity}/${f.status}`).join(', ') || '—'}`,
    `note ${c.note || '—'}`,
    report ? `verificationReport ${report.status} · failures ${(report.failures || []).map((f) => `${f.code}${f.claimId ? `(${f.claimId})` : ''}`).join(', ') || '0'}` : ''
  ];
  html += techDetailsHTML(techLines, `主张 ${c.id}（工作台）`) + `</div>`;
  return html;
}

function evidenceMatrixHTML(claims) {
  const cards = evidenceCards();
  const evIds = cards.map((c) => c.id).sort();
  const head = `<tr><th scope="col">主张</th><th scope="col">状态</th>` +
    evIds.map((id) => `<th scope="col">${esc(id)}</th>`).join('') +
    `<th scope="col">复算值</th><th scope="col">审稿发现</th></tr>`;
  const rows = claims.map((c) => {
    const info = claimStatusInfo(c);
    const evSet = new Set(Array.isArray(c.evidenceIds) ? c.evidenceIds : []);
    const evCells = evIds.map((id) => `<td>${evSet.has(id) ? '引用' : '—'}</td>`).join('');
    return `<tr><th scope="row" title="${esc(c.text)}"><span class="em-id">${esc(c.id)}</span>${esc(claimSummaryText(c, 24))}</th>` +
      `<td><span class="claim-flag ${info.cls}">${esc(info.label)}</span></td>` +
      evCells +
      `<td class="num">${(c.numberRefs || []).length}</td>` +
      `<td class="num">${findingsForClaim(c.id).length}</td></tr>`;
  }).join('');
  return `<details class="ev-matrix-details" id="evMatrix"><summary>证据矩阵（${claims.length} 条主张 × ${cards.length} 张证据卡）</summary>` +
    `<div class="ev-matrix-wrap" tabindex="0" role="region" aria-label="证据矩阵（可横向滚动）">` +
    `<table class="stat-table ev-matrix" aria-label="证据矩阵：主张 × 证据卡 × 复算值 × 审稿发现">` +
    `<thead>${head}</thead><tbody>${rows}</tbody></table></div></details>`;
}

function evidencePanelHTML() {
  const s = snap();
  const evidenceSet = latestArtifact('evidence_set');
  if (!evidenceSet) {
    return '<div class="wb-empty">证据卡与主张尚未生成。<br>运行后先在阶段 02 产出证据卡，阶段 05 产出带引用主张。</div>';
  }
  const cards = evidenceCards();
  const cardMap = evidenceMap();
  const claimsReady = !!latestArtifact('draft') && Array.isArray(s.claims) && s.claims.length > 0;
  let evView = view.evidenceView;
  if (evView === 'claims' && !claimsReady) evView = 'evidences';
  const claims = s.claims || [];
  const sub = `<div class="sub-tabs" id="evSubTabs" role="tablist" aria-label="证据视图">` +
    `<button type="button" class="sub-tab" id="evtab-claims" role="tab" aria-selected="${evView === 'claims' ? 'true' : 'false'}" aria-controls="evPanel" tabindex="${evView === 'claims' ? '0' : '-1'}" data-evidence-sub="claims"${claimsReady ? '' : ' disabled'}>主张 ${claimsReady ? claims.length : 0}</button>` +
    `<button type="button" class="sub-tab" id="evtab-evidences" role="tab" aria-selected="${evView === 'evidences' ? 'true' : 'false'}" aria-controls="evPanel" tabindex="${evView === 'evidences' ? '0' : '-1'}" data-evidence-sub="evidences">证据卡 ${cards.length}</button></div>`;
  const panelOpen = `<div class="ev-sub-panel" id="evPanel" role="tabpanel" aria-labelledby="evtab-${evView}">`;
  if (evView === 'claims') {
    const selectedId = (view.selectedClaim && claims.some((c) => c.id === view.selectedClaim)) ? view.selectedClaim : claims[0]?.id;
    const list = claims.map((c) => {
      const info = claimStatusInfo(c);
      return `<button type="button" class="wb-claim ${info.row}" data-claim="${esc(c.id)}" aria-label="${esc(claimAriaLabel(c, info))}" aria-pressed="${selectedId === c.id ? 'true' : 'false'}">` +
        `<span class="wc-text">${esc(claimSummaryText(c))}</span>` +
        `<span class="wc-foot"><span class="claim-flag ${info.cls}">${esc(info.label)}</span>${claimCountsHTML(c, { includeNoEvidence: true })}</span></button>`;
    }).join('');
    const c = claims.find((x) => x.id === selectedId) || claims[0];
    if (!c) return sub + panelOpen + '<div class="wb-empty">主张尚未生成。</div></div>';
    return sub + panelOpen + `<p class="wb-summary"><span>点击主张查看证据依据、复算值与审稿发现</span><span>${claims.length} 条主张</span></p>` +
      evidenceMatrixHTML(claims) +
      `<div class="wb-list">${list}</div>${claimDetailHTML(c, cardMap)}` + `</div>`;
  }
  const countText = cards.reduce((acc, c) => { acc[c.category] = (acc[c.category] || 0) + 1; return acc; }, {});
  const summary = `${cards.length} 张证据卡 · ${Object.entries(countText).map(([k, v]) => `${categoryLabel(k)} ${v}`).join('、')}`;
  return sub + panelOpen + `<p class="wb-summary"><span>${esc(summary)}</span>${techChip(evidenceSet.id)}</p>` +
    cards.map((c) => evidenceFullHTML(c)).join('') + `</div>`;
}

function gatePanelHTML() {
  const s = snap();
  if (!latestArtifact('review')) {
    return '<div class="wb-empty">Reviewer 会在阶段 06 检查无依据、过度推断与数字不一致。<br>发现阻断项后，在这里查看状态并定位到对话流中的人工闸门卡。</div>';
  }
  const findings = sortedFindings();
  const blockers = findings.filter((f) => f.severity === 'blocker');
  const open = openBlockersIn(findings);
  const handled = blockers.length - open.length;
  const claims = s.claims || [];
  const summary = `<div class="wb-summary"><span>阻断项已处理 ${handled} / ${blockers.length}</span><span>${open.length > 0 ? '等待人工决定' : '闸门已完成'}</span></div>`;
  const rows = findings.map((f) => {
    const info = findingStatusInfo(f);
    const isBlocker = f.severity === 'blocker';
    const decision = lastDecisionForFinding(f.id);
    const claim = f.claimId ? claims.find((c) => c.id === f.claimId) : null;
    const claimInfo = claim ? claimStatusInfo(claim) : null;
    const claimLine = claim
      ? `<div class="fc-claim"><span class="fc-claim-label">涉及主张</span><span class="fc-claim-text">${esc(truncate(plainTechText(claim.text), 120))}</span>` +
        `${tagHtml(claimInfo.label, claimInfo.cls, 'f-status')}</div>`
      : '';
    const suggestLine = f.suggestedAction ? `<p class="fc-msg"><b>建议动作：</b>${esc(f.suggestedAction)}</p>` : '';
    const resultLine = f.status !== 'open' ? findingResultHTML(f)
      : (!isBlocker ? `<div class="f-readonly">提示项不阻断定稿，保持公开披露。</div>` : '');
    const tech = techDetailsHTML([
      `finding ${f.id}`,
      f.claimId ? `claim ${f.claimId}` : '',
      `category ${f.category}`,
      `severity ${f.severity}`,
      `status ${f.status}`,
      decision ? `decision ${decision.action}` : ''
    ], `发现 ${f.id}（工作台）`);
    return `<div class="finding-card" data-severity="${esc(f.severity)}" data-status="${esc(f.status)}" data-panel-finding="${esc(f.id)}">` +
      `<div class="fc-top">${tagHtml(findingSeverityLabel(f), findingSeverityTagClass(f))}` +
      tagHtml(info.label, info.cls, 'f-status') + `</div>` +
      `<div class="fc-title">${esc(CATEGORY_ZH[f.category] || f.category)}</div>` +
      `<p class="fc-msg">${esc(f.message)}</p>` +
      suggestLine + claimLine + gateEvidenceDetailsHTML(f) + resultLine +
      `<div class="fc-actions">` +
      `<button type="button" class="link-btn" data-goto-finding="${esc(f.id)}" aria-label="${esc(`${f.status === 'open' ? '在对话流中处理' : '查看决定'}：${f.id} ${CATEGORY_ZH[f.category] || '其他'}`)}">${f.status === 'open' ? '在对话流中处理' : '查看决定'} ${icon('arrow-right')}</button>` +
      (f.claimId ? `<button type="button" class="link-btn" data-jump-claim="${esc(f.claimId)}" aria-label="${esc(`查看证据链（工作台）：${f.id} / ${f.claimId}`)}">查看证据链 ${icon('arrow-right')}</button>` : '') +
      `</div>${tech}</div>`;
  }).join('');
  return summary + `<div class="wb-list">${rows}</div>` +
    '<p class="mini-note">写理由覆盖会记录为人工覆盖，不算系统通过，与接受修改 / 手动改写区分；只有未处理的阻断项阻止定稿。</p>' +
    techDetailsHTML(['finding/clm 技术 ID 保留可追溯', 'accept_fix / edit / override / overridden 为契约动作枚举'], '闸门汇总');
}

function traceDetail(event) {
  const p = event.payload || {};
  if (event.type === 'run_started') return `runId=${p.runId || '—'} · mode=${p.mode || '—'} · engine=${p.engineVersion || '—'}`;
  if (event.type === 'step_started' || event.type === 'step_finished') return `step=${event.stepId || '—'}${p.from ? ` · ${p.from} → ${p.to}` : ''}${p.contextRefs ? ' · contextRefs 已记录' : ''}`;
  if (event.type === 'tool_called') return `${p.toolName} · role=${p.roleId} · status=${p.status}${p.reason ? ` · ${p.reason}` : ''}`;
  if (event.type === 'artifact_created') return `${p.artifactId} · ${p.type} · v${p.version}${p.supersedes ? ` · supersedes ${p.supersedes}` : ''}`;
  if (event.type === 'finding_created') return `${p.findingId} · ${p.severity} · ${p.claimId || '—'} · ${p.category}`;
  if (event.type === 'gate_waiting') return `gate=${p.gateId} · waitState=${p.waitState} · openBlockers=${(p.openBlockers || []).join(', ') || '无'}`;
  if (event.type === 'gate_decided') return `${p.findingId || '—'} · ${p.action} · ${p.actor}${p.reason ? ` · ${p.reason}` : ''}`;
  if (event.type === 'step_failed') return `step=${event.stepId || '—'} · ${p.error?.code || 'ERROR'}：${p.error?.message || ''}`;
  if (event.type === 'run_finished') return `status=${p.status} · artifacts=${p.artifactCount ?? '—'} · decisions=${p.decisions ?? '—'}`;
  return truncate(JSON.stringify(p), 120);
}

function traceKind(event) {
  if (event.type === 'finding_created' && event.payload?.severity === 'blocker') return 'blocker';
  if (event.type === 'gate_waiting' || event.type === 'gate_decided' || event.type === 'step_started' || event.type === 'step_finished') return 'gate';
  if (event.type === 'run_finished' || event.type === 'artifact_created') return 'ok';
  return 'done';
}

function tracePanelHTML() {
  const events = snap()?.session || [];
  const replay = view.replayResult;
  const replayDisabled = events.length === 0 || view.uiPhase === 'running';
  const replayHTML = `<div class="replay-box"><button type="button" class="btn sm" data-replay="1"${replayDisabled ? ' disabled' : ''}>回放本次运行</button>` +
    `<p class="lp">只读重放：固定内联输入与引擎版本，重新运行并比对产物规范化 payload / hash 与 SessionEvent 序列（忽略时间戳）；不修改当前运行。</p>` +
    (replay
      ? (replay.error
        ? `<p class="lp bad">回放失败：${esc(replay.error)}</p>`
        : `<p class="lp ${replay.consistent ? 'ok' : 'bad'}">${replay.consistent
          ? `回放一致：${replay.artifactCount} 个产物的规范化 payload 与 hash 一致；${replay.eventCount} 条 SessionEvent 序列一致（engine=${esc(replay.engineVersion)}）。`
          : `回放不一致：发现 ${replay.differences.length} 处差异（${esc(replay.differences.map((d) => d.path).join(', '))}）。`}</p>`)
      : '') +
    `</div>`;
  const list = events.length === 0
    ? '<div class="wb-empty">尚未运行：点击「运行」后，运行记录事件会按 seq 从 1 连续追加记录。</div>'
    : '<div class="trace-list">' + events.map((e) => `<div class="trace-item kind-${traceKind(e)}">` +
      `<span class="trace-seq">#${e.seq}</span><div class="trace-main">` +
      `<div class="trace-top"><span class="trace-type">${esc(e.type)}</span><span class="trace-actor">${esc(e.actor)}</span>` +
      `${e.stepId ? `<span class="trace-actor">· ${esc(e.stepId)}</span>` : ''}</div>` +
      `<div class="trace-detail">${esc(traceDetail(e))}</div></div></div>`).join('') + '</div>';
  return `<p class="wb-summary"><span>追加式事件日志 · ${events.length} 条</span><span>${esc(snap()?.engineVersion || '')}</span></p>` +
    replayHTML + list;
}

// ---------------- 渲染：Composer ----------------

function autoSizeInput() {
  const ta = $('#questionInput');
  if (!ta) return;
  const minH = view.lastMobile ? 36 : 42;
  if (!ta.value) {
    ta.style.height = `${minH}px`;
    return;
  }
  ta.style.height = 'auto';
  const h = Math.max(minH, Math.min(108, ta.scrollHeight || minH));
  ta.style.height = `${h}px`;
}

function renderComposer() {
  const run = $('#btnRun');
  const pause = $('#btnPause');
  const step = $('#btnStep');
  const input = $('#questionInput');
  const phase = view.uiPhase;
  run.className = 'btn primary';
  if (phase === 'idle') { run.innerHTML = `${icon('play')}<span>运行</span>`; run.disabled = false; }
  else if (phase === 'running') { run.textContent = '运行中…'; run.disabled = true; }
  else if (phase === 'paused') { run.innerHTML = `${icon('play')}<span>继续</span>`; run.disabled = false; }
  else if (phase === 'waiting_human') { run.textContent = '等待人工处理'; run.disabled = true; }
  else if (phase === 'ready') { run.textContent = '定稿并导出'; run.disabled = false; }
  else if (phase === 'done') { run.textContent = '重新运行'; run.disabled = false; }
  else if (phase === 'failed') { run.textContent = '重新运行'; run.disabled = false; }

  if (phase === 'running') { pause.innerHTML = `${icon('pause')}<span>暂停</span>`; pause.disabled = false; }
  else if (phase === 'paused') { pause.innerHTML = `${icon('pause')}<span>已暂停</span>`; pause.disabled = true; }
  else { pause.innerHTML = `${icon('pause')}<span>暂停</span>`; pause.disabled = true; }
  step.disabled = !(phase === 'idle' || phase === 'running' || phase === 'paused');
  step.title = '单步推进（演示/调试辅助，非 P0 主流程）';

  const pauseReason = $('#pauseReason');
  const stepReason = $('#stepReason');
  if (pause.disabled) {
    const text = phase === 'idle'
      ? '暂停不可用：当前待运行，尚未开始运行。'
      : phase === 'paused'
        ? '暂停不可用：当前已暂停，可点击继续或单步推进。'
        : phase === 'waiting_human'
          ? '暂停不可用：正在等待人工闸门处理。'
          : phase === 'ready'
            ? '暂停不可用：人工闸门已完成，等待定稿导出。'
            : phase === 'done'
              ? '暂停不可用：本次流程已完成。'
              : phase === 'failed'
                ? '暂停不可用：运行失败，等待重新运行。'
                : '暂停不可用：当前状态不支持暂停。';
    pause.setAttribute('aria-describedby', 'pauseReason');
    if (pauseReason) pauseReason.textContent = text;
  } else {
    pause.removeAttribute('aria-describedby');
    if (pauseReason) pauseReason.textContent = '';
  }
  if (step.disabled) {
    const text = phase === 'waiting_human'
      ? '单步不可用：等待人工处理时不支持单步推进。'
      : phase === 'ready'
        ? '单步不可用：已可定稿，等待定稿导出。'
        : phase === 'done'
          ? '单步不可用：本次流程已完成，可重新运行。'
          : phase === 'failed'
            ? '单步不可用：运行失败，请重新运行。'
            : '单步不可用：当前状态不支持单步推进。';
    step.setAttribute('aria-describedby', 'stepReason');
    if (stepReason) stepReason.textContent = text;
  } else {
    step.removeAttribute('aria-describedby');
    if (stepReason) stepReason.textContent = '';
  }

  const editable = phase === 'idle' || phase === 'done' || phase === 'failed';
  input.disabled = !editable;
  if (editable && document.activeElement !== input) {
    // 仅当输入框未聚焦时才同步默认/当前问题，避免打断输入
    if (!input.value) input.value = phase === 'idle' ? view.question : view.activeQuestion;
  }
}

// ---------------- 渲染：布局 / 总控 ----------------

function isMobile() {
  return window.innerWidth <= 1023;
}

function isGateMedium() {
  return typeof window !== 'undefined' && window.innerWidth >= 1024 && window.innerWidth <= 1199;
}

function clampWbWidth(w) {
  const n = Math.round(Number(w));
  if (!Number.isFinite(n)) return WB_WIDTH_DEFAULT;
  return Math.max(WB_WIDTH_MIN, Math.min(WB_WIDTH_MAX, n));
}

function applyWbWidth() {
  const app = $('#app');
  if (app) app.style.setProperty('--wb-width', `${view.wbWidth}px`);
  const resizer = $('#wbResizer');
  if (resizer) {
    resizer.setAttribute('aria-valuenow', String(view.wbWidth));
    resizer.setAttribute('aria-valuetext', `${view.wbWidth} 像素`);
  }
}

function setWbWidth(w) {
  const next = clampWbWidth(w);
  if (next === view.wbWidth) {
    applyWbWidth();
    return;
  }
  view.wbWidth = next;
  applyWbWidth();
}

function resetWbWidth() {
  setWbWidth(WB_WIDTH_DEFAULT);
}

function initResizer() {
  const resizer = $('#wbResizer');
  if (!resizer) return;
  let drag = null;
  resizer.addEventListener('pointerdown', (e) => {
    if (isMobile()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag = { pointerId: e.pointerId, startX: e.clientX, startWidth: view.wbWidth };
    try { resizer.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    resizer.classList.add('dragging');
    document.body.classList.add('wb-resizing');
    const app = $('#app');
    if (app) app.classList.add('resizing');
  });
  resizer.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const next = clampWbWidth(drag.startWidth - (e.clientX - drag.startX));
    if (next !== view.wbWidth) {
      view.wbWidth = next;
      applyWbWidth();
    }
  });
  const endDrag = (e) => {
    if (!drag) return;
    if (e && e.pointerId !== undefined && e.pointerId !== drag.pointerId) return;
    try { resizer.releasePointerCapture(drag.pointerId); } catch { /* ignore */ }
    drag = null;
    resizer.classList.remove('dragging');
    document.body.classList.remove('wb-resizing');
    const app = $('#app');
    if (app) app.classList.remove('resizing');
  };
  resizer.addEventListener('pointerup', endDrag);
  resizer.addEventListener('pointercancel', endDrag);
  resizer.addEventListener('lostpointercapture', endDrag);
  resizer.addEventListener('dblclick', (e) => {
    e.preventDefault();
    if (isMobile()) return;
    resetWbWidth();
  });
  resizer.addEventListener('keydown', (e) => {
    if (isMobile()) return;
    const step = e.shiftKey ? WB_KEY_SHIFT_STEP : WB_KEY_STEP;
    let next = null;
    if (e.key === 'ArrowLeft') next = view.wbWidth - step;
    else if (e.key === 'ArrowRight') next = view.wbWidth + step;
    else if (e.key === 'Home') next = WB_WIDTH_MIN;
    else if (e.key === 'End') next = WB_WIDTH_MAX;
    else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') next = WB_WIDTH_DEFAULT;
    else return;
    e.preventDefault();
    setWbWidth(next);
  });
}

function syncGateClaimFolding() {
  const narrow = window.innerWidth <= 1023;
  $$('#gateColClaim .gate-claim-details').forEach((el) => {
    const shouldOpen = !narrow;
    if (el.open !== shouldOpen) el.open = shouldOpen;
  });
}

const savedDrawerTabIndex = new WeakMap();

function isVisibleFocusable(el) {
  if (!el || el.disabled) return false;
  if (el.hidden || el.closest('[hidden]') || el.closest('[inert]')) return false;
  const st = getComputedStyle(el);
  if (st.display === 'none' || st.visibility === 'hidden') return false;
  return el.getClientRects().length > 0;
}

function getFocusable(container) {
  if (!container) return [];
  return $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]', container)
    .filter((el) => el.getAttribute('tabindex') !== '-1' && isVisibleFocusable(el));
}

function trapTabKey(container, e) {
  const focusables = getFocusable(container);
  if (focusables.length === 0) {
    e.preventDefault();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const idx = focusables.indexOf(document.activeElement);
  let nextIdx;
  if (idx === -1) nextIdx = e.shiftKey ? focusables.length - 1 : 0;
  else if (e.shiftKey) nextIdx = idx === 0 ? focusables.length - 1 : idx - 1;
  else nextIdx = idx === focusables.length - 1 ? 0 : idx + 1;
  e.preventDefault();
  focusables[nextIdx].focus();
}

function setDrawerTabOrder(container, tabbable) {
  if (!container) return;
  if (tabbable) container.removeAttribute('inert');
  else container.setAttribute('inert', '');
  [container, ...$$('a[href], button, input, select, textarea, summary, [tabindex]', container)].forEach((el) => {
    if (tabbable) {
      if (savedDrawerTabIndex.has(el)) {
        const orig = savedDrawerTabIndex.get(el);
        if (orig === null) el.removeAttribute('tabindex');
        else el.setAttribute('tabindex', orig);
        savedDrawerTabIndex.delete(el);
      }
    } else if (!savedDrawerTabIndex.has(el)) {
      savedDrawerTabIndex.set(el, el.getAttribute('tabindex'));
      el.setAttribute('tabindex', '-1');
    }
  });
}

function syncModalBackgroundIsolation() {
  const app = $('#app');
  if (!app) return;
  const shouldIsolate = !!(view.modalOpen || view.newModalOpen);
  const skipLink = document.querySelector('.skip-link');
  if (shouldIsolate && !view.modalIsolation) {
    view.modalIsolationPriorAriaHidden = app.getAttribute('aria-hidden');
    view.modalIsolationPriorInert = app.hasAttribute('inert');
    app.setAttribute('inert', '');
    app.setAttribute('aria-hidden', 'true');
    if (skipLink) {
      skipLink.setAttribute('inert', '');
      skipLink.setAttribute('aria-hidden', 'true');
    }
    view.modalIsolation = true;
  } else if (!shouldIsolate && view.modalIsolation) {
    if (!view.modalIsolationPriorInert) app.removeAttribute('inert');
    if (view.modalIsolationPriorAriaHidden == null) app.removeAttribute('aria-hidden');
    else app.setAttribute('aria-hidden', view.modalIsolationPriorAriaHidden);
    if (skipLink) {
      skipLink.removeAttribute('inert');
      skipLink.removeAttribute('aria-hidden');
    }
    view.modalIsolation = false;
    view.modalIsolationPriorAriaHidden = null;
    view.modalIsolationPriorInert = false;
  }
}

function syncDrawerAccessibility() {
  const mobile = isMobile();
  const sidebar = $('#sidebar');
  const workbench = $('#workbench');
  if (sidebar) setDrawerTabOrder(sidebar, !mobile || view.mobileAgentsOpen);
  if (workbench) setDrawerTabOrder(workbench, !mobile ? view.wbOpen : view.mobileWbOpen);
  const menuBtn = $('#btnMobileAgents');
  if (menuBtn) {
    const agentsOpen = mobile && view.mobileAgentsOpen;
    menuBtn.setAttribute('aria-expanded', String(agentsOpen));
    menuBtn.setAttribute('aria-label', agentsOpen ? '关闭 Agent 列表与导航' : '打开 Agent 列表与导航');
  }
}

function focusInDrawer(container, preferred) {
  if (!container) return;
  const target = preferred || getFocusable(container)[0];
  if (target && typeof target.focus === 'function') {
    try { target.focus({ preventScroll: true }); } catch { target.focus(); }
  }
}

function drawerTriggerCandidate(explicit, drawer, fallback) {
  if (explicit && explicit.isConnected) return explicit;
  const active = document.activeElement;
  if (active && active !== document.body && active !== document.documentElement &&
    !active.closest('#sidebar, #workbench') && (!drawer || !drawer.contains(active))) return active;
  return fallback;
}

function restoreDrawerFocus(which) {
  const drawer = which === 'wb' ? $('#workbench') : $('#sidebar');
  const stored = which === 'wb' ? view.mobileWbReturnFocus : view.mobileAgentsReturnFocus;
  const fallback = which === 'wb' ? $('#btnWbToggle') : $('#btnMobileAgents');
  if (which === 'wb') view.mobileWbReturnFocus = null;
  else view.mobileAgentsReturnFocus = null;
  let target = stored && stored.isConnected && !(drawer && drawer.contains(stored)) ? stored : fallback;
  if (target && target.closest('#sidebar') && !(isMobile() && view.mobileAgentsOpen)) target = fallback;
  if (target && target.closest('#workbench') && !((isMobile() && view.mobileWbOpen) || (!isMobile() && view.wbOpen))) target = fallback;
  if (target && target.isConnected && typeof target.focus === 'function') {
    try { target.focus({ preventScroll: true }); } catch { target.focus(); }
  }
}

function syncLayout() {
  const mobile = isMobile();
  view.lastMobile = mobile;
  const app = $('#app');
  app.classList.toggle('wb-closed', !view.wbOpen);
  $('#sidebar').classList.toggle('open', mobile && view.mobileAgentsOpen);
  $('#workbench').classList.toggle('open', mobile && view.mobileWbOpen);
  const anyOverlay = mobile && (view.mobileWbOpen || view.mobileAgentsOpen);
  $('#scrim').classList.toggle('show', anyOverlay);
  const toggle = $('#btnWbToggle');
  const active = mobile ? view.mobileWbOpen : view.wbOpen;
  toggle.setAttribute('aria-expanded', String(active));
  toggle.classList.toggle('active', active);
  syncDrawerAccessibility();
  applyWbWidth();
}

function openMobileDrawer(kind, triggerEl) {
  if (!isMobile()) return;
  if (kind === 'wb') {
    const wasOpen = view.mobileWbOpen;
    if (!wasOpen) view.mobileWbReturnFocus = drawerTriggerCandidate(triggerEl, $('#workbench'), $('#btnWbToggle'));
    view.mobileWbOpen = true;
    view.mobileAgentsOpen = false;
    syncLayout();
    if (!wasOpen) focusInDrawer($('#workbench'), $('#btnWbClose'));
  } else {
    const wasOpen = view.mobileAgentsOpen;
    if (!wasOpen) view.mobileAgentsReturnFocus = drawerTriggerCandidate(triggerEl, $('#sidebar'), $('#btnMobileAgents'));
    view.mobileAgentsOpen = true;
    view.mobileWbOpen = false;
    syncLayout();
    if (!wasOpen) focusInDrawer($('#sidebar'), $('#btnSideClose'));
  }
}

function closeMobileDrawers() {
  const wasWb = view.mobileWbOpen;
  const wasAgents = view.mobileAgentsOpen;
  view.mobileWbOpen = false;
  view.mobileAgentsOpen = false;
  syncLayout();
  if (wasWb) restoreDrawerFocus('wb');
  else if (wasAgents) restoreDrawerFocus('agents');
  else {
    view.mobileWbReturnFocus = null;
    view.mobileAgentsReturnFocus = null;
  }
}

function toggleWorkbench() {
  if (isMobile()) {
    if (view.mobileWbOpen) {
      view.mobileWbOpen = false;
      view.mobileAgentsOpen = false;
      syncLayout();
      restoreDrawerFocus('wb');
    } else {
      openMobileDrawer('wb', $('#btnWbToggle'));
    }
    return;
  }
  view.wbOpen = !view.wbOpen;
  syncLayout();
  if (!view.wbOpen) {
    const toggle = $('#btnWbToggle');
    if (toggle) {
      try { toggle.focus({ preventScroll: true }); } catch { toggle.focus(); }
    }
  }
}

function openWbForContext() {
  if (isMobile()) {
    const wasOpen = view.mobileWbOpen;
    if (!wasOpen) view.mobileWbReturnFocus = drawerTriggerCandidate(null, $('#workbench'), $('#btnWbToggle'));
    view.mobileAgentsOpen = false;
    view.mobileWbOpen = true;
    syncLayout();
    if (!wasOpen) focusInDrawer($('#workbench'), $('#btnWbClose'));
  } else {
    view.wbOpen = true;
    syncLayout();
  }
}

function closeWorkbench() {
  if (isMobile()) {
    const wasOpen = view.mobileWbOpen;
    view.mobileWbOpen = false;
    syncLayout();
    if (wasOpen) restoreDrawerFocus('wb');
    return;
  }
  view.wbOpen = false;
  syncLayout();
  const toggle = $('#btnWbToggle');
  if (toggle) {
    try { toggle.focus({ preventScroll: true }); } catch { toggle.focus(); }
  }
}

function renderAll() {
  renderTopbar();
  renderProgress();
  renderAlert();
  renderAgents();
  renderComposer();
  renderStream();
  renderWorkbench();
  syncLayout();
  autoSizeInput();
  renderExportModalIfOpen();
}

// ---------------- 提示 ----------------

function showToast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.hidden = false;
  el.removeAttribute('aria-hidden');
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.textContent = msg;
  el.classList.add('show');
  if (view.toastTimer) clearTimeout(view.toastTimer);
  if (view.toastHideTimer) clearTimeout(view.toastHideTimer);
  view.toastHideTimer = null;
  view.toastTimer = setTimeout(() => {
    view.toastTimer = null;
    el.classList.remove('show');
    el.setAttribute('aria-hidden', 'true');
    view.toastHideTimer = setTimeout(() => {
      view.toastHideTimer = null;
      el.hidden = true;
      el.removeAttribute('role');
      el.removeAttribute('aria-live');
      el.textContent = '';
    }, 240);
  }, 2600);
}

function hideToast() {
  const el = $('#toast');
  if (el) {
    el.classList.remove('show');
    el.setAttribute('aria-hidden', 'true');
    el.hidden = true;
    el.removeAttribute('role');
    el.removeAttribute('aria-live');
  }
  if (view.toastTimer) {
    clearTimeout(view.toastTimer);
    view.toastTimer = null;
  }
  if (view.toastHideTimer) {
    clearTimeout(view.toastHideTimer);
    view.toastHideTimer = null;
  }
}

// ---------------- 运行驱动（真实 runtime 逐步执行） ----------------

function clearRunTimer() {
  if (view.runTimer) {
    clearTimeout(view.runTimer);
    view.runTimer = null;
  }
}

function focusGateEntry() {
  const title = document.getElementById('gateTitle');
  if (title) {
    try { title.focus({ preventScroll: true }); } catch { title.focus(); }
    return;
  }
  const head = document.querySelector('#gateCard .finding-head');
  if (head) {
    try { head.focus({ preventScroll: true }); } catch { head.focus(); }
  }
}

function enterBlocked() {
  const s = snap();
  hideToast();
  view.uiPhase = 'waiting_human';
  view.currentStepId = null;
  view.wbTab = 'gate';
  const open = openBlockersIn(s.findings);
  view.expandedFinding = open.length ? open[0].id : (sortedFindings(s.findings)[0]?.id || null);
  if (open.length && open[0].claimId) view.selectedClaim = open[0].claimId;
  view.gateForm = null;
  view.gateFormTrigger = null;
  view.mobileSummaryOpen = false;
  view.keepScroll = false;
  view.scrollToGate = true;
  if (open.length > 0) {
    view.blockerIntroShown = true;
    view.gateBarAnimate = true;
    const ann = $('#gateAnnouncement');
    if (ann) ann.textContent = `审稿拦下 ${open.length} 处内容，处理前不能定稿，需要你拍板。请到人工闸门逐条处理。`;
  }
  renderAll();
  focusGateEntry();
}

function advanceOneStep() {
  if (!view.runtime) return null;
  let next = view.runtime.runNextStep();
  if (next.status === 'running' && phaseDoneCountFrom(next) >= 6) {
    // REVIEW 完成即进入 HUMAN_GATE（门控不是第 8 阶段）
    next = view.runtime.runNextStep();
  }
  view.snapshot = next;
  return next;
}

function phaseDoneCountFrom(s) {
  return s.workflowSteps.filter((w) => w.kind === 'phase' && w.id !== 'finalize' && w.status === 'done').length;
}

function scheduleNextStep() {
  clearRunTimer();
  const token = view.runToken;
  view.runTimer = setTimeout(() => {
    view.runTimer = null;
    if (token !== view.runToken || view.uiPhase !== 'running') return;
    const next = advanceOneStep();
    if (!next) return;
    if (next.status === 'waiting_human') {
      enterBlocked();
      return;
    }
    if (next.status === 'failed') {
      view.uiPhase = 'failed';
      view.currentStepId = null;
      renderAll();
      showToast('运行失败：请查看告警信息');
      return;
    }
    if (next.status === 'done') {
      view.uiPhase = 'ready';
      view.finalizedUi = false;
      view.currentStepId = null;
      renderAll();
      return;
    }
    const nextId = nextPendingPhaseId();
    view.currentStepId = nextId || 'review';
    renderAll();
    scheduleNextStep();
  }, STEP_YIELD_MS);
}

function clearRouteAnnounce() {
  const ra = $('#routeAnnounce');
  if (ra) ra.textContent = '';
}

function focusRouteResultCard() {
  const title = document.getElementById('routeResultTitle');
  if (title) {
    try { title.focus({ preventScroll: true }); } catch { title.focus(); }
  }
  const stream = $('#stream');
  const card = document.getElementById('routeResult');
  if (stream && card) {
    const sRect = stream.getBoundingClientRect();
    const cRect = card.getBoundingClientRect();
    const delta = cRect.top - sRect.top - 8;
    if (Math.abs(delta) > 0.5) stream.scrollTop += delta;
  }
  const r = view.routeResult;
  const copy = r && ROUTE_RESULT_COPY[r.route];
  const ann = $('#routeAnnounce');
  if (ann && copy) {
    const first = copy.reason.split('。')[0] + '。';
    ann.textContent = `路由结果：${copy.title}。${first}`;
  }
}

function presentRouteResult(route, q, input) {
  clearRunTimer();
  view.runToken += 1;
  if (view.uiPhase !== 'idle') {
    // 从完成/失败态重新提交不可运行问题时，只回到空态基线；不启动新运行、不写事件/产物/导出。
    view.runtime = createRuntime(DEFAULT_QUESTION);
    view.snapshot = view.runtime.snapshot();
    view.activeQuestion = '';
    view.gateForm = null;
    view.gateFormTrigger = null;
    view.expandedFinding = null;
    view.selectedClaim = null;
    view.selectedEvidence = null;
    view.selectedArtifact = null;
    view.wbTab = 'artifacts';
    view.keepScroll = false;
    view.scrollToGate = false;
    view.finalizedUi = false;
    view.exportData = null;
    view.replayResult = null;
    view.blockerIntroShown = false;
    view.mobileSummaryOpen = false;
    view.exportPreviewOpen = false;
    view.gateBarAnimate = false;
    const ga = $('#gateAnnouncement');
    if (ga) ga.textContent = '';
  }
  hideToast();
  view.uiPhase = 'idle';
  view.currentStepId = null;
  view.question = q;
  if (input) input.value = q;
  view.routeResult = { route: route.route, reasonCode: route.reasonCode, question: q };
  renderAll();
  focusRouteResultCard();
  return false;
}

function scrollToPlanAndFocus() {
  const stream = $('#stream');
  const card = document.getElementById('planCard');
  if (card && stream) {
    const sRect = stream.getBoundingClientRect();
    const cRect = card.getBoundingClientRect();
    const delta = cRect.top - sRect.top - 8;
    if (Math.abs(delta) > 0.5) stream.scrollTop += delta;
  }
  const q = document.getElementById('planQuestion');
  if (q) {
    try { q.focus({ preventScroll: true }); } catch { q.focus(); }
  }
}

function resetRunUiState(question) {
  view.routeResult = null;
  clearRouteAnnounce();
  view.question = question;
  view.activeQuestion = question;
  view.runtime = createRuntime(question);
  view.snapshot = view.runtime.snapshot();
  view.gateForm = null;
  view.gateFormTrigger = null;
  view.expandedFinding = null;
  view.selectedClaim = null;
  view.selectedEvidence = null;
  view.selectedArtifact = null;
  view.wbTab = 'artifacts';
  view.keepScroll = false;
  view.scrollToGate = false;
  view.finalizedUi = false;
  view.exportData = null;
  view.replayResult = null;
  view.blockerIntroShown = false;
  view.mobileSummaryOpen = false;
  view.exportPreviewOpen = false;
  view.gateBarAnimate = false;
  const ann = $('#gateAnnouncement');
  if (ann) ann.textContent = '';
}

function beginRun(rawQuestion, options) {
  const opts = options || {};
  const input = $('#questionInput');
  const q = String(rawQuestion == null ? (input ? input.value : '') : rawQuestion).trim();
  if (!q) {
    if (view.routeResult) {
      view.routeResult = null;
      clearRouteAnnounce();
      renderAll();
    }
    showToast(EMPTY_INPUT_HINT);
    if (input) input.focus();
    return false;
  }
  // 运行前路由/范围守卫：只有规范化精确匹配内置 UCI 示例问题（或显式内置演示入口）才启动 7 阶段。
  const route = routeQuestion(q);
  if (route.route !== 'builtin_demo') {
    return presentRouteResult(route, q, input);
  }
  // 内置演示始终以运行时内置问题为唯一输入（规范化变体归一到 DEFAULT_QUESTION）。
  const runQ = DEFAULT_QUESTION;
  if (input) input.value = runQ;
  hideToast();
  clearRunTimer();
  view.runToken += 1;
  resetRunUiState(runQ);
  view.routeResult = {
    route: 'builtin_demo',
    reasonCode: opts.source === 'entry' ? 'explicit_builtin_demo_entry' : route.reasonCode,
    question: runQ
  };
  view.uiPhase = 'running';
  view.currentStepId = 'frame';
  renderAll();
  scheduleNextStep();
  return true;
}

function loadBuiltInDemo() {
  const input = $('#questionInput');
  if (input) input.value = DEFAULT_QUESTION;
  beginRun(DEFAULT_QUESTION, { source: 'entry' });
}

function startOrResumeRun() {
  if (view.uiPhase === 'running') return;
  if (view.uiPhase === 'paused') {
    hideToast();
    view.uiPhase = 'running';
    view.currentStepId = nextPendingPhaseId() || view.currentStepId;
    view.keepScroll = false;
    renderAll();
    scheduleNextStep();
    return;
  }
  if (view.uiPhase === 'ready') {
    openExportModal('run', document.getElementById('btnRun'));
    return;
  }
  // idle / done / failed：空输入不启动；用户输入或内置示例入口才创建新 runtime
  const input = $('#questionInput');
  beginRun(input ? input.value : '');
}

function pauseRun() {
  if (view.uiPhase !== 'running') return;
  clearRunTimer();
  view.runToken += 1;
  view.currentStepId = null;
  view.uiPhase = 'paused';
  view.keepScroll = true;
  renderAll();
  showToast('已暂停 · 点击「继续」或「单步」推进');
}

function stepRun() {
  if (view.uiPhase === 'idle' || view.uiPhase === 'done' || view.uiPhase === 'failed') {
    const input = $('#questionInput');
    const q = ((input && input.value) || '').trim();
    if (!q) {
      if (view.routeResult) {
        view.routeResult = null;
        clearRouteAnnounce();
        renderAll();
      }
      showToast(EMPTY_INPUT_HINT);
      if (input) input.focus();
      return;
    }
    const route = routeQuestion(q);
    if (route.route !== 'builtin_demo') {
      presentRouteResult(route, q, input);
      return;
    }
    const runQ = DEFAULT_QUESTION;
    if (input) input.value = runQ;
    clearRunTimer();
    view.runToken += 1;
    resetRunUiState(runQ);
    view.routeResult = { route: 'builtin_demo', reasonCode: route.reasonCode, question: runQ };
    view.uiPhase = 'paused';
    view.currentStepId = null;
  }
  if (view.uiPhase !== 'running' && view.uiPhase !== 'paused') return;
  clearRunTimer();
  view.runToken += 1;
  view.uiPhase = 'running';
  const next = advanceOneStep();
  if (!next) return;
  if (next.status === 'waiting_human') {
    enterBlocked();
    showToast(`单步完成阶段 ${phaseDoneCount()}/7 · 进入人工闸门`);
    return;
  }
  if (next.status === 'failed') {
    view.uiPhase = 'failed';
    view.currentStepId = null;
    renderAll();
    return;
  }
  view.uiPhase = 'paused';
  view.currentStepId = null;
  view.keepScroll = false;
  renderAll();
  showToast(`单步完成阶段 ${phaseDoneCount()}/7 · 等待继续`);
}

// ---------------- 导出 ----------------

function buildTraceJsonl() {
  const events = snap()?.session || [];
  return events.map((e) => JSON.stringify(e)).join('\n') + (events.length ? '\n' : '');
}

function openExportModal(kind, triggerEl) {
  if (!view.runtime) return;
  if (snap()?.status !== 'done' || openBlockers().length > 0) {
    showToast('仍有阻断项未处理，暂不能定稿导出');
    return;
  }
  let exported;
  try {
    exported = view.runtime.exportRun();
  } catch (err) {
    showToast(`导出准备失败：${err && err.message ? err.message : String(err)}`);
    return;
  }
  view.exportData = {
    bundle: exported.bundle,
    markdown: exported.markdown,
    traceJsonl: buildTraceJsonl()
  };
  const wasReady = view.uiPhase === 'ready';
  hideToast();
  view.finalizedUi = true;
  view.uiPhase = 'done';
  view.modalOpen = true;
  view.exportPreviewOpen = false;
  view.modalTriggerKind = kind || 'run';
  view.modalTrigger = triggerEl || document.activeElement;
  view.keepScroll = true;
  renderAll();
  if (wasReady) showToast('研究档案已生成：可下载真实文件');
  const modal = $('#exportModal');
  const closeBtn = document.getElementById('btnCloseModal');
  if (closeBtn) closeBtn.focus();
  syncModalBackgroundIsolation();
  if (modal) {
    modal.scrollTop = 0;
    const body = modal.querySelector('.modal-body');
    if (body) body.scrollTop = 0;
  }
}

function countsSummaryText(map, labels) {
  if (!map || typeof map !== 'object') return '—';
  const ordered = Object.keys(labels).filter((key) => Number(map[key]) > 0);
  const extra = Object.keys(map).filter((key) => !Object.prototype.hasOwnProperty.call(labels, key) && Number(map[key]) > 0);
  const parts = ordered.concat(extra).map((key) => `${labels[key] || key} ${map[key]}`);
  return parts.length > 0 ? parts.join(' · ') : '—';
}

function renderExportModalIfOpen() {
  const modal = $('#exportModal');
  if (!modal) return;
  if (!view.modalOpen || !view.exportData) {
    modal.hidden = true;
    modal.innerHTML = '';
    return;
  }
  const data = view.exportData;
  const bundle = data.bundle;
  const traceCount = (bundle.session || []).length;
  const previewOpen = !!view.exportPreviewOpen;
  const artifactsList = uiArtifacts();
  const generatedCount = artifactsList.filter((item) => item.ready).length;
  const artifactTotal = artifactsList.length;
  const vs = bundle.verificationSummary && typeof bundle.verificationSummary === 'object' ? bundle.verificationSummary : {};
  const claimTotal = (Array.isArray(bundle.claims) ? bundle.claims.length : null) ?? vs.claimCount ?? 0;
  const evidenceTotal = vs.evidenceCount ?? (Array.isArray(bundle.evidenceSources) ? bundle.evidenceSources.length : 0);
  const findingsTotal = vs.findings?.total ?? (Array.isArray(bundle.findings) ? bundle.findings.length : 0);
  const decisionsTotal = vs.decisionsCount ?? (Array.isArray(bundle.decisions) ? bundle.decisions.length : 0);
  const chartsTotal = Array.isArray(bundle.charts) ? bundle.charts.length : 0;
  const sourcesTotal = Array.isArray(bundle.evidenceSources) ? bundle.evidenceSources.length : 0;
  const replayLabel = REPLAY_STATUS_ZH[vs.replayStatus] || vs.replayStatusLabel || '—';
  const reviewItems = [
    `产物 ${generatedCount}/${artifactTotal}`,
    `主张 ${claimTotal} 条（${countsSummaryText(vs.claimVerification, CLAIM_VERIFY_ZH)}）`,
    `证据卡 ${evidenceTotal} 张（${countsSummaryText(vs.evidenceByCategory, EVIDENCE_CATEGORY_ZH)}）`,
    `审稿发现 ${findingsTotal} 条（${countsSummaryText(vs.findings?.bySeverity, SEVERITY_ZH)}）`,
    `人工决定 ${decisionsTotal} 条（${countsSummaryText(vs.decisionsByAction, ACTION_ZH)}）`,
    `图表 ${chartsTotal} 幅`,
    `证据来源 ${sourcesTotal} 条`,
    `回放 ${replayLabel}`
  ];
  const reviewHTML = `<section class="export-review" id="exportReview" aria-label="导出复核清单">` +
    `<p class="er-title">复核清单（来自本次运行真值）</p>` +
    `<ul class="er-list">` + reviewItems.map((item, index) => `<li>${esc(item)}${index < reviewItems.length - 1 ? ' ·' : ''}</li>`).join('') + `</ul>` +
    `</section>`;
  const dossierPreview = renderDossierPreviewHTML({
    idPrefix: 'export-dossier',
    charts: bundle.charts,
    verificationSummary: bundle.verificationSummary,
    evidenceSources: bundle.evidenceSources
  });
  modal.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="exportTitle">` +
    `<div class="modal-body">` +
    `<div class="modal-head"><h2 id="exportTitle">研究档案已生成</h2>` +
    `<button type="button" class="modal-close" id="btnCloseModal" aria-label="关闭导出清单">${icon('close')}</button></div>` +
    `<p class="modal-sub">以下文件由本地运行时生成，点击按钮即可下载。</p>` +
    `<div class="preview-toggle-row"><button type="button" class="btn sm preview-toggle" id="btnTogglePreview" data-toggle-preview="1" aria-expanded="${previewOpen ? 'true' : 'false'}" aria-controls="exportPreviewBox">${previewOpen ? '收起' : '展开'} Markdown 原文预览</button></div>` +
    `<div class="preview-box" id="exportPreviewBox"${previewOpen ? '' : ' hidden'}><pre id="exportPreview" tabindex="0" aria-label="研究档案预览">${esc(data.markdown)}</pre></div>` +
    reviewHTML +
    `<ul class="manifest">` +
    `<li><span class="m-name">research-dossier.md</span><span class="m-desc">研究档案 Markdown：问题、证据、分析、草稿、审稿与人工决定</span>${tagHtml('真实导出', 'ok')}</li>` +
    `<li><span class="m-name">run-bundle.json</span><span class="m-desc">结构化数据包：产物、证据、主张、审稿发现、人工决定与哈希</span>${tagHtml('真实导出', 'ok')}</li>` +
    `<li><span class="m-name">trace.jsonl</span><span class="m-desc">运行轨迹：${traceCount} 条事件，按顺序记录</span>${tagHtml('真实导出', 'ok')}</li>` +
    `</ul>` +
    dossierPreview +
    techDetailsHTML([
      `schemaVersion ${bundle.schemaVersion}`,
      `engine ${bundle.engineVersion}`,
      `charts ${bundle.charts?.length ?? 0}（内联 SVG） · verificationSummary ${bundle.verificationSummary?.verificationLevel || '—'}（回放 ${bundle.verificationSummary?.replayStatus || '—'}） · evidenceSources ${bundle.evidenceSources?.length ?? 0}`,
      'RunBundle 字段清单：mission/session/events/artifacts/evidence/claims/findings/decisions/hashes/limitations/charts/verificationSummary/evidenceSources'
    ], '研究档案导出清单') +
    `</div>` +
    `<div class="modal-foot">` +
    `<button type="button" class="btn primary" data-download="research-dossier.md">导出 Markdown 档案</button>` +
    `<button type="button" class="btn" data-download="run-bundle.json">导出 JSON 数据包</button>` +
    `<button type="button" class="btn" data-download="trace.jsonl">导出运行轨迹</button>` +
    `<span class="spacer"></span>` +
    `<button type="button" class="btn ghost" id="btnCloseModal2">关闭</button>` +
    `</div></div>`;
  modal.hidden = false;
}

function closeExportModal() {
  if (!view.modalOpen) return;
  const modal = $('#exportModal');
  view.modalOpen = false;
  modal.hidden = true;
  modal.innerHTML = '';
  syncModalBackgroundIsolation();
  const kind = view.modalTriggerKind;
  const prior = view.modalTrigger;
  view.modalTrigger = null;
  view.modalTriggerKind = null;
  let target = null;
  if (kind === 'alert') target = $('#alertSlot [data-export]');
  else if (kind === 'finalize') target = $('#finalizeCard [data-export]');
  if (!target && prior && prior.isConnected) target = prior;
  if (!target) target = $('#btnRun');
  if (target && typeof target.focus === 'function') target.focus();
}

function handleDownload(name) {
  if (!view.exportData) return;
  const data = view.exportData;
  if (name === 'research-dossier.md') {
    downloadTextFile('research-dossier.md', data.markdown, 'text/markdown;charset=utf-8');
    showToast('已导出 Markdown 档案');
  } else if (name === 'run-bundle.json') {
    downloadTextFile('run-bundle.json', `${JSON.stringify(data.bundle, null, 2)}\n`, 'application/json;charset=utf-8');
    showToast('已导出 JSON 数据包');
  } else if (name === 'trace.jsonl') {
    downloadTextFile('trace.jsonl', data.traceJsonl, 'application/x-ndjson;charset=utf-8');
    showToast('已导出运行轨迹');
  }
}

function downloadQuickProfileReport() {
  const r = view.newModalResult;
  if (!r || typeof r.reportMarkdown !== 'string' || r.reportMarkdown === '') {
    showToast('暂无可导出的画像报告');
    return;
  }
  downloadTextFile(r.reportFile || 'quick-profile-report.md', r.reportMarkdown, 'text/markdown;charset=utf-8');
  showToast('已导出画像报告（浏览器内生成）');
}

// ---------------- 回放 ----------------

function runReplay() {
  if (!view.runtime || !snap()) return;
  if (view.uiPhase === 'running') return;
  try {
    const rt = createRuntime(view.uiPhase === 'idle' ? view.question : view.activeQuestion);
    rt.run();
    const original = snap();
    for (const d of original.decisions || []) {
      const clean = { gateId: d.gateId, action: d.action, reason: d.reason, actor: d.actor };
      if (d.findingId !== undefined) clean.findingId = d.findingId;
      if (d.editedText !== undefined) clean.editedText = d.editedText;
      rt.applyGateDecisions([clean]);
    }
    const replayed = rt.snapshot();
    const comparison = compareRuns(original, replayed);
    view.replayResult = {
      consistent: comparison.consistent,
      differences: comparison.differences.slice(0, 8),
      artifactCount: replayed.artifacts.length,
      eventCount: replayed.session.length,
      engineVersion: replayed.engineVersion
    };
    renderWorkbench();
    showToast(comparison.consistent ? '回放一致：产物规范化哈希与事件序列一致' : '回放不一致，请查看详情');
  } catch (err) {
    view.replayResult = { consistent: false, error: err && err.message ? err.message : String(err) };
    renderWorkbench();
    showToast('回放失败');
  }
}

// ---------------- 人工闸门交互 ----------------

function closeGateForm() {
  const trigger = view.gateFormTrigger;
  view.gateForm = null;
  view.gateFormTrigger = null;
  view.keepScroll = true;
  renderStream();
  if (trigger) {
    const btn = document.querySelector(`#gateCard [data-gate-action="${trigger.action}"][data-finding="${trigger.findingId}"]`);
    if (btn) {
      try { btn.focus({ preventScroll: true }); } catch { btn.focus(); }
      return;
    }
  }
  const fallback = document.querySelector('#gateCard .gate-decision-item .f-actions .btn');
  if (fallback) {
    try { fallback.focus({ preventScroll: true }); } catch { fallback.focus(); }
  }
}

function focusGateNext() {
  const remaining = openBlockers();
  if (remaining.length) {
    const btn = document.querySelector(`#gateCard [data-decision-for="${remaining[0].id}"] [data-gate-action="accept"]`);
    if (btn) {
      try { btn.focus(); } catch { btn.focus(); }
      return;
    }
  }
  const finalBtn = document.querySelector('#finalizeCard [data-export]') || document.querySelector('#alertSlot [data-export]');
  if (finalBtn) {
    try { finalBtn.focus(); } catch { finalBtn.focus(); }
    return;
  }
  const run = document.getElementById('btnRun');
  if (run) {
    try { run.focus(); } catch { run.focus(); }
  }
}

function ensureGateFormVisible() {
  const stream = $('#stream');
  const form = document.getElementById('gateForm');
  if (!stream || !form) return;
  const margin = 8;
  const sRect = stream.getBoundingClientRect();
  const fRect = form.getBoundingClientRect();
  if (fRect.height <= 0) return;
  const summary = document.getElementById('blockerSummary');
  let stickyH = 0;
  if (summary) {
    const st = getComputedStyle(summary);
    if (st.position === 'sticky') stickyH = summary.getBoundingClientRect().height;
  }
  const topBound = sRect.top + stickyH + margin;
  const bottomBound = sRect.bottom - margin;
  const available = bottomBound - topBound;
  let delta = 0;
  if (fRect.height >= available) {
    delta = fRect.top - topBound;
  } else if (fRect.bottom > bottomBound) {
    delta = fRect.bottom - bottomBound;
  } else if (fRect.top < topBound) {
    delta = fRect.top - topBound;
  }
  if (delta !== 0) stream.scrollTop += delta;
}

function locateGate(findingId) {
  if (!latestArtifact('review')) return;
  if (findingId) {
    view.expandedFinding = findingId;
    const f = (snap()?.findings || []).find((x) => x.id === findingId);
    if (f?.claimId) view.selectedClaim = f.claimId;
  } else {
    const open = openBlockers();
    if (open.length) view.expandedFinding = open[0].id;
  }
  view.gateForm = null;
  view.gateFormTrigger = null;
  // 移动端跳转前自动折叠摘要（≤420px 摘要为 static，偏移 8px）
  view.mobileSummaryOpen = false;
  view.keepScroll = true;
  view.scrollToGate = true;
  renderAll();
  const targetId = view.expandedFinding;
  if (targetId) {
    scrollFindingIntoView(targetId);
    const head = document.querySelector(`#gateCard .finding[data-finding="${targetId}"] .finding-head`);
    if (head) {
      try { head.focus({ preventScroll: true }); } catch { head.focus(); }
    }
  }
  // 不强制打开工作台；仅滚动到人工闸门卡并聚焦对应 finding
}

function selectClaim(claimId) {
  if (!(snap()?.claims || []).some((c) => c.id === claimId)) return;
  view.selectedClaim = claimId;
  view.wbTab = 'evidence';
  view.evidenceView = 'claims';
  view.keepScroll = true;
  renderStream();
  renderWorkbench();
  renderAgents();
  updateClaimHighlights();
  openWbForContext();
  const selected = document.querySelector(`#wbPanel [data-claim="${claimId}"]`);
  if (selected) {
    try { selected.focus({ preventScroll: true }); } catch { selected.focus(); }
  }
}

// ---------------- 新建研究（最小本地数据画像实现） ----------------

function openNewModal(triggerEl) {
  view.wbOpen = false;
  view.mobileWbOpen = false;
  view.mobileAgentsOpen = false;
  view.wbWidth = WB_WIDTH_DEFAULT;
  view.quickModalSnapshot = null;
  syncLayout();
  view.newModalMode = 'new';
  view.newModalTrigger = triggerEl || document.getElementById('btnNew');
  view.newModalOpen = true;
  view.newModalError = null;
  view.newModalErrorField = null;
  view.newModalResult = null;
  renderNewModal();
  const q = $('#newQuestion');
  if (q) q.focus();
  syncModalBackgroundIsolation();
}

function openQuickProfileModal(triggerEl) {
  // T-15D M-01：打开快速画像不得改变工作台展开状态/拖宽；记录打开前状态，关闭时恢复。
  view.quickModalSnapshot = {
    wbOpen: view.wbOpen,
    mobileWbOpen: view.mobileWbOpen,
    mobileAgentsOpen: view.mobileAgentsOpen,
    wbWidth: view.wbWidth,
    focus: document.activeElement
  };
  view.newModalMode = 'quick';
  view.newModalTrigger = triggerEl || document.getElementById('btnQuickProfile');
  view.newModalOpen = true;
  view.newModalError = null;
  view.newModalErrorField = null;
  view.newModalResult = null;
  renderNewModal();
  const csv = $('#newCsv');
  if (csv) csv.focus();
  syncModalBackgroundIsolation();
}

function closeNewModal() {
  if (!view.newModalOpen) return;
  const mode = view.newModalMode;
  const snapshot = view.quickModalSnapshot;
  view.newModalOpen = false;
  const modal = $('#newModal');
  modal.hidden = true;
  modal.innerHTML = '';
  syncModalBackgroundIsolation();
  const trigger = view.newModalTrigger;
  view.newModalTrigger = null;
  view.newModalMode = 'new';
  view.quickModalSnapshot = null;
  if (mode === 'quick' && snapshot) {
    view.wbOpen = snapshot.wbOpen;
    view.mobileWbOpen = snapshot.mobileWbOpen;
    view.mobileAgentsOpen = snapshot.mobileAgentsOpen;
    view.wbWidth = snapshot.wbWidth;
    syncLayout();
    applyWbWidth();
  }
  const prevFocus = snapshot && snapshot.focus;
  const fromSidebar = !!(trigger && typeof trigger.closest === 'function' && trigger.closest('#sidebar'));
  const fallback = mode === 'new'
    ? ((isMobile() && fromSidebar) ? document.getElementById('btnMobileAgents') : document.getElementById('btnNew'))
    : document.getElementById('btnNew');
  let target = null;
  if (mode === 'quick') {
    if (trigger && isVisibleFocusable(trigger)) target = trigger;
    else if (prevFocus && isVisibleFocusable(prevFocus)) target = prevFocus;
    else if (isVisibleFocusable(fallback)) target = fallback;
  } else if (isVisibleFocusable(fallback)) {
    target = fallback;
  } else if (trigger && isVisibleFocusable(trigger)) {
    target = trigger;
  }
  if (!target || !isVisibleFocusable(target)) {
    const menu = document.getElementById('btnMobileAgents');
    const newBtn = document.getElementById('btnNew');
    target = isVisibleFocusable(menu) ? menu : (isVisibleFocusable(newBtn) ? newBtn : (menu || newBtn));
  }
  if (target && typeof target.focus === 'function') {
    try { target.focus({ preventScroll: true }); } catch { target.focus(); }
  }
}

function renderNewModal() {
  const modal = $('#newModal');
  if (!view.newModalOpen) {
    modal.hidden = true;
    modal.innerHTML = '';
    return;
  }
  const quick = view.newModalMode === 'quick';
  let resultHTML = '';
  if (view.newModalResult) {
    const r = view.newModalResult;
    let body = '';
    if (r.hasCsv) {
      const rows = r.columns.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.type)}</td><td class="num">${esc(c.missingCount)}</td><td class="num">${esc(c.uniqueCount)}</td></tr>`).join('');
      const columnsTable = `<div class="stat-table-wrap" tabindex="0" role="region" aria-label="字段概览表（可横向滚动）">` +
        `<table class="stat-table" aria-label="字段概览表"><thead><tr><th scope="col">列名</th><th scope="col">类型</th><th scope="col">缺失数</th><th scope="col">唯一值数</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      const stats = r.stats.length
        ? `<div class="stat-table-wrap" tabindex="0" role="region" aria-label="描述统计表（可横向滚动）">` +
          `<table class="stat-table" aria-label="描述统计表"><thead><tr><th scope="col">数值列</th><th scope="col">n</th><th scope="col">缺失</th><th scope="col">均值</th><th scope="col">中位数</th><th scope="col">样本标准差</th></tr></thead><tbody>` +
          r.stats.map((s) => `<tr><td>${esc(s.variable)}</td><td class="num">${esc(s.n)}</td><td class="num">${esc(s.missing)}</td><td class="num">${fmt(s.mean)}</td><td class="num">${fmt(s.median)}</td><td class="num">${fmt(s.stdev)}</td></tr>`).join('') +
          `</tbody></table></div>` : '<p>没有可计算描述统计的数值列（已报告列类型与缺失计数）。</p>';
      const note = quick || r.quick
        ? `<p class="warn-note">${esc(QUICK_RESULT_NOTE)}</p>` +
          techDetailsHTML(['路由 local_profile（仅本地画像）', '材料类别 user_provided（用户材料）', '仅本地内存处理，不持久化'], '本地画像（快速画像）')
        : `<p class="warn-note">已生成基础数据画像与描述统计（仅本地，不上传、不保存）。完整 7 阶段（证据检索、证据链草稿、审稿与可导出研究档案）需要补充资料（可核对证据卡/数据来源）或需要模型（模型适配器为 P1）；离线确定性演示当前绑定内置 UCI 任务，未校验前不会把用户材料写成真实证据或编造引用。</p>` +
          techDetailsHTML(['材料类别 user_provided（用户材料）', '仅本地内存处理，不持久化'], '本地基础画像');
      const extras = (quick || r.quick) && Array.isArray(r.charts) ? renderQuickProfileExtrasHTML(r) : '';
      body = `<p>${tagHtml('用户材料', 'demo')} 已在本地解析 CSV：${esc(r.rowCount)} 行 × ${esc(r.columnCount)} 列，缺失策略：空值/非数值按缺失计数、不填补。</p>` +
        extras + columnsTable +
        `<div style="margin-top:8px">${stats}</div>` + note;
    } else if (r.hasNotes) {
      body = `<p>${tagHtml('用户材料', 'demo')} 已接收研究问题与本地资料（仅在当前页面内存中，未上传、未保存）。</p>` +
        `<p class="warn-note">离线确定性模式无法仅凭自由文本生成可核对证据卡或带引用草稿：需要补充资料（可核对资料/数据，如 CSV），或需要模型（模型适配器为 P1）。未生成任何证据卡、引用或统计值。</p>` +
        techDetailsHTML(['材料类别 user_provided（用户材料）', '仅本地内存处理，不持久化'], '本地笔记记录');
    } else {
      body = `<p>${tagHtml('用户材料', 'demo')} 已记录研究问题。</p>` +
        `<p class="warn-note">需要补充资料或数据（可粘贴 CSV 进行本地数据画像），完整检索/审稿/定稿需要模型（模型适配器为 P1）；当前不会编造证据或引用。可关闭后使用内置演示任务运行完整 7 阶段。</p>` +
        techDetailsHTML(['材料类别 user_provided（用户材料）', '仅本地内存处理，不持久化'], '最小研究记录');
    }
    const fullQuestion = String(r.question == null ? '' : r.question).replace(/\s+/g, ' ').trim();
    const shortQuestion = fullQuestion.length > 20 ? `${fullQuestion.slice(0, 20)}…` : fullQuestion;
    const resultLabel = quick || r.quick ? '本地数据画像（仅本地）' : '本地基础产物（最小能力）';
    const fullTitle = `${resultLabel}：${fullQuestion}`;
    const resultTitle = `${esc(resultLabel)}：${esc(shortQuestion)}`;
    const fullQuestionHTML = fullQuestion.length > 20
      ? `<details class="tech-details lr-question-full"><summary>完整研究问题</summary><div class="tech-details-body"><span>${esc(fullQuestion)}</span></div></details>`
      : '';
    resultHTML = `<div class="local-result" id="localResult"><h3 id="localResultTitle" tabindex="-1" title="${esc(fullTitle)}">${resultTitle}</h3>${fullQuestionHTML}${body}</div>`;
  }
  const title = quick ? '快速画像 · 本地 CSV' : '新建研究 · 本地数据画像（最小能力）';
  const subtitle = quick
    ? '只在本机浏览器内解析 CSV，生成列类型、缺失计数与描述统计；不上传、不保存、不调用模型，也不进入 7 阶段，不生成证据卡或引用。'
    : '输入研究问题，可选粘贴本地 CSV 生成数据画像与描述统计；全部在浏览器本地处理，不上传、不保存，也不调用模型。完整 7 阶段需要补充资料或模型，无法完成处会明确标注。';
  const errAttrs = (id) => (view.newModalError && view.newModalErrorField === id
    ? ' aria-invalid="true" aria-describedby="newFormError"'
    : '');
  const fields = quick
    ? `<div class="field"><label for="newCsv">本地 CSV（必填；第一行表头，逗号/分号分隔）</label><textarea id="newCsv" rows="4" spellcheck="false"${errAttrs('newCsv')} placeholder="粘贴本地 CSV（第一行表头，逗号或分号分隔）"></textarea></div>` +
      `<div class="field"><label for="newQuestion">这组数据想了解什么（可选）</label><textarea id="newQuestion" rows="2" spellcheck="false"${errAttrs('newQuestion')} placeholder="可选：例如这组数据的学习时间与成绩分布"></textarea></div>`
    : `<div class="field"><label for="newQuestion">研究问题（必填）</label><textarea id="newQuestion" rows="2" spellcheck="false"${errAttrs('newQuestion')} placeholder="例如：影响高中生数学成绩的关键因素是什么？"></textarea></div>` +
      `<div class="field"><label for="newCsv">粘贴 CSV（可选，第一行表头，逗号/分号分隔）</label><textarea id="newCsv" rows="3" spellcheck="false"${errAttrs('newCsv')} placeholder="可选：粘贴 CSV 做本地数据画像与描述统计"></textarea></div>` +
      `<div class="field"><label for="newNotes">粘贴资料 / 笔记（可选）</label><textarea id="newNotes" rows="2" spellcheck="false"${errAttrs('newNotes')} placeholder="可选：粘贴本地资料（仅在页面内存中，不上传）"></textarea></div>`;
  const submitLabel = quick ? '生成基础画像（本地）' : '生成基础产物（本地）';
  const closeBtn = quick
    ? `<button type="button" class="modal-close" id="btnCloseNew" aria-label="关闭快速画像">${icon('close')}</button>`
    : `<button type="button" class="modal-close" id="btnCloseNew" aria-label="关闭新建研究">${icon('close')}</button>`;
  modal.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="newTitle">` +
    `<div class="modal-head"><h2 id="newTitle">${esc(title)}</h2>` +
    closeBtn + `</div>` +
    `<p class="modal-sub">${esc(subtitle)}</p>` +
    (view.newModalError ? `<p class="form-error" id="newFormError" role="alert">${esc(view.newModalError)}</p>` : '') +
    fields + resultHTML +
    `<div class="modal-foot"><button type="button" class="btn primary" id="newSubmit">${esc(submitLabel)}</button><span class="spacer"></span><button type="button" class="btn ghost" id="newCancel">取消</button></div>` +
    `</div>`;
  modal.hidden = false;
  if (view.newModalResult) {
    const box = modal.querySelector('.modal');
    const titleEl = modal.querySelector('#localResultTitle');
    if (box && titleEl) {
      if (typeof titleEl.focus === 'function') {
        try { titleEl.focus({ preventScroll: true }); } catch { titleEl.focus(); }
      }
      const boxRect = box.getBoundingClientRect();
      const titleRect = titleEl.getBoundingClientRect();
      const headEl = box.querySelector('.modal-head');
      const offset = headEl ? headEl.offsetHeight + 8 : 12;
      const delta = titleRect.top - boxRect.top - offset;
      if (Math.abs(delta) > 0.5) box.scrollTop += delta;
    } else if (box) {
      box.scrollTop = box.scrollHeight;
    }
  }
}

function restoreNewFields(q, csv, notes) {
  const qEl = $('#newQuestion');
  const cEl = $('#newCsv');
  const nEl = $('#newNotes');
  if (qEl) qEl.value = q;
  if (cEl) cEl.value = csv;
  if (nEl) nEl.value = notes;
}

function profileFromCsv(csv, question) {
  return buildQuickProfile(csv, question);
}

function submitNewResearch() {
  const quick = view.newModalMode === 'quick';
  const rawQ = $('#newQuestion')?.value || '';
  const rawCsv = $('#newCsv')?.value || '';
  const rawNotes = $('#newNotes')?.value || '';
  const q = rawQ.trim();
  const csv = rawCsv.trim();
  const notes = rawNotes.trim();
  const focusCsv = () => { const el = $('#newCsv'); if (el) el.focus(); };
  if (quick) {
    if (!csv) {
      view.newModalError = '请先粘贴本地 CSV（第一行表头，逗号或分号分隔）。';
      view.newModalErrorField = 'newCsv';
      view.newModalResult = null;
      renderNewModal();
      restoreNewFields(rawQ, rawCsv, rawNotes);
      focusCsv();
      return;
    }
    const profile = profileFromCsv(csv, q || '本地 CSV 数据');
    if (!profile.ok) {
      view.newModalError = profile.error;
      view.newModalErrorField = 'newCsv';
      view.newModalResult = null;
      renderNewModal();
      restoreNewFields(rawQ, rawCsv, rawNotes);
      focusCsv();
      return;
    }
    view.newModalError = null;
    view.newModalErrorField = null;
    view.newModalResult = {
      question: q || '本地 CSV 数据',
      hasCsv: true,
      hasNotes: false,
      quick: true,
      rowCount: profile.rowCount,
      columnCount: profile.columnCount,
      columns: profile.columns,
      stats: profile.stats,
      summary: profile.summary,
      status: profile.status,
      statusText: profile.statusText,
      charts: profile.charts,
      reportMarkdown: profile.reportMarkdown,
      reportFile: 'quick-profile-report.md'
    };
    renderNewModal();
    restoreNewFields(rawQ, rawCsv, rawNotes);
    return;
  }
  if (!q) {
    view.newModalError = '请输入研究问题（必填）。';
    view.newModalErrorField = 'newQuestion';
    renderNewModal();
    restoreNewFields(rawQ, rawCsv, rawNotes);
    const el = $('#newQuestion');
    if (el) el.focus();
    return;
  }
  view.newModalError = null;
  view.newModalErrorField = null;
  if (csv) {
    const profile = profileFromCsv(csv);
    if (!profile.ok) {
      view.newModalError = profile.error;
      view.newModalErrorField = 'newCsv';
      view.newModalResult = null;
      renderNewModal();
      restoreNewFields(rawQ, rawCsv, rawNotes);
      focusCsv();
      return;
    }
    view.newModalResult = {
      question: q,
      hasCsv: true,
      hasNotes: !!notes,
      rowCount: profile.rowCount,
      columnCount: profile.columnCount,
      columns: profile.columns,
      stats: profile.stats
    };
  } else {
    view.newModalResult = { question: q, hasCsv: false, hasNotes: !!notes };
  }
  renderNewModal();
  restoreNewFields(rawQ, rawCsv, rawNotes);
}

// ---------------- 重置 ----------------

function resetDemo(showMsg) {
  hideToast();
  clearRunTimer();
  view.runToken += 1;
  if (view.modalOpen) {
    const modal = $('#exportModal');
    view.modalOpen = false;
    modal.hidden = true;
    modal.innerHTML = '';
  }
  if (view.newModalOpen) closeNewModal();
  syncModalBackgroundIsolation();
  view.wbOpen = false;
  view.mobileWbOpen = false;
  view.mobileAgentsOpen = false;
  view.wbWidth = WB_WIDTH_DEFAULT;
  view.uiPhase = 'idle';
  view.currentStepId = null;
  view.question = '';
  view.activeQuestion = '';
  view.routeResult = null;
  view.newModalMode = 'new';
  view.newModalTrigger = null;
  view.quickModalSnapshot = null;
  view.runtime = createRuntime(DEFAULT_QUESTION);
  view.snapshot = view.runtime.snapshot();
  view.wbTab = 'artifacts';
  view.evidenceView = 'claims';
  view.selectedClaim = null;
  view.selectedEvidence = null;
  view.selectedArtifact = null;
  view.expandedFinding = null;
  view.gateForm = null;
  view.gateFormTrigger = null;
  view.blockerIntroShown = false;
  view.mobileSummaryOpen = false;
  view.exportPreviewOpen = false;
  view.gateBarAnimate = false;
  view.finalizedUi = false;
  view.exportData = null;
  view.replayResult = null;
  view.keepScroll = false;
  view.scrollToGate = false;
  const ann = $('#gateAnnouncement');
  if (ann) ann.textContent = '';
  clearRouteAnnounce();
  const input = $('#questionInput');
  if (input) input.value = '';
  renderAll();
  if (showMsg !== false) showToast('已重置演示');
}

// ---------------- 事件绑定 ----------------

function bindEvents() {
  document.addEventListener('click', (e) => {
    const target = e.target.closest(
      '[data-load-demo],[data-quick-profile],[data-route-action],[data-goto-artifact],[data-goto-gate],[data-goto-finding],[data-jump-claim],[data-toggle-finding],[data-gate-action],[data-gate-cancel],[data-gate-confirm],' +
      '[data-export],[data-download],[data-profile-download],[data-wb-tab],[data-claim],[data-open-evidence],[data-evidence-sub],[data-artifact],[data-replay],[data-toggle-summary],[data-toggle-preview]'
    );
    if (!target) return;

    if (target.hasAttribute('data-profile-download')) {
      downloadQuickProfileReport();
      return;
    }
    if (target.hasAttribute('data-quick-profile')) {
      openQuickProfileModal(target);
      return;
    }
    if (target.hasAttribute('data-route-action')) {
      const action = target.getAttribute('data-route-action');
      if (action === 'use-demo') {
        loadBuiltInDemo();
        return;
      }
      if (action === 'open-quick-profile') {
        openQuickProfileModal(target);
        return;
      }
      if (action === 'focus-input') {
        const inp = $('#questionInput');
        if (inp) {
          inp.focus();
          const len = inp.value.length;
          try { inp.setSelectionRange(len, len); } catch { /* ignore */ }
        }
        return;
      }
      if (action === 'scroll-plan') {
        scrollToPlanAndFocus();
        return;
      }
      return;
    }
    if (target.hasAttribute('data-goto-artifact')) {
      view.wbTab = 'artifacts';
      view.selectedArtifact = target.getAttribute('data-goto-artifact') || 'analysis';
      view.keepScroll = true;
      renderStream();
      renderWorkbench();
      openWbForContext();
      return;
    }
    if (target.hasAttribute('data-toggle-summary')) {
      view.mobileSummaryOpen = !view.mobileSummaryOpen;
      view.keepScroll = true;
      renderStream();
      const btn = document.getElementById('btnSummaryToggle');
      if (btn) btn.focus();
      return;
    }
    if (target.hasAttribute('data-toggle-preview')) {
      view.exportPreviewOpen = !view.exportPreviewOpen;
      renderExportModalIfOpen();
      const btn = document.getElementById('btnTogglePreview');
      if (btn) btn.focus();
      return;
    }
    if (target.hasAttribute('data-load-demo')) {
      loadBuiltInDemo();
      return;
    }
    if (target.hasAttribute('data-goto-gate')) {
      locateGate(null);
      return;
    }
    if (target.hasAttribute('data-goto-finding')) {
      locateGate(target.getAttribute('data-goto-finding'));
      return;
    }
    if (target.hasAttribute('data-jump-claim')) {
      selectClaim(target.getAttribute('data-jump-claim'));
      return;
    }
    if (target.hasAttribute('data-toggle-finding')) {
      const fid = target.getAttribute('data-toggle-finding');
      view.expandedFinding = view.expandedFinding === fid ? null : fid;
      if (view.gateForm && view.gateForm.findingId !== view.expandedFinding) {
        view.gateForm = null;
        view.gateFormTrigger = null;
      }
      view.keepScroll = true;
      renderStream();
      const head = document.querySelector(`#gateCard .finding[data-finding="${fid}"] .finding-head`);
      if (head) {
        try { head.focus({ preventScroll: true }); } catch { head.focus(); }
      }
      return;
    }
    if (target.hasAttribute('data-gate-action')) {
      const action = target.getAttribute('data-gate-action');
      const findingId = target.getAttribute('data-finding');
      const finding = (snap()?.findings || []).find((f) => f.id === findingId);
      if (!finding || finding.status !== 'open' || finding.severity !== 'blocker') return;
      if (action === 'accept') {
        const payload = acceptDecisionPayload(finding);
        // 先走真实 runtime，再同步 UI
        try {
          const next = view.runtime.applyGateDecisions([payload]);
          view.snapshot = next;
          view.gateForm = null;
          view.gateFormTrigger = null;
          if (next.status === 'waiting_human') {
            view.uiPhase = 'waiting_human';
            const remaining = openBlockers();
            view.expandedFinding = remaining.length ? remaining[0].id : findingId;
            if (remaining[0]?.claimId) view.selectedClaim = remaining[0].claimId;
            view.keepScroll = true;
            renderAll();
            showToast('已接受修改');
            focusGateNext();
          } else if (next.status === 'done') {
            view.uiPhase = 'ready';
            view.finalizedUi = false;
            view.expandedFinding = findingId;
            view.gateForm = null;
            view.gateFormTrigger = null;
            view.keepScroll = false;
            renderAll();
            showToast('人工闸门已完成：阻断项已全部处理');
            focusGateNext();
          } else if (next.status === 'failed') {
            view.uiPhase = 'failed';
            renderAll();
          }
        } catch (err) {
          showToast(`操作失败：${err && err.message ? err.message : String(err)}`);
          renderAll();
        }
        return;
      }
      // rewrite / ignore 打开带输入的表单
      view.gateForm = { findingId, mode: action === 'rewrite' ? 'rewrite' : 'ignore' };
      view.gateFormTrigger = { findingId, action };
      view.expandedFinding = findingId;
      view.keepScroll = true;
      renderStream();
      const ta = document.getElementById('gateText');
      if (ta) {
        try { ta.focus({ preventScroll: true }); } catch { ta.focus(); }
      }
      ensureGateFormVisible();
      updateGateConfirmState();
      return;
    }
    if (target.hasAttribute('data-gate-cancel')) {
      closeGateForm();
      return;
    }
    if (target.hasAttribute('data-gate-confirm')) {
      if (!view.gateForm) return;
      const ta = document.getElementById('gateText');
      const text = ta ? ta.value.trim() : '';
      if (!text) { showToast('内容不能为空'); return; }
      const finding = (snap()?.findings || []).find((f) => f.id === view.gateForm.findingId);
      if (!finding || finding.status !== 'open') return;
      const mode = view.gateForm.mode;
      const payload = mode === 'rewrite'
        ? { gateId: 'gate-01', findingId: finding.id, action: 'edit', actor: 'human:owner', reason: '手动改写为审慎表述（工作台人工闸门）', editedText: text }
        : { gateId: 'gate-01', findingId: finding.id, action: 'override', actor: 'human:owner', reason: text };
      const fid = finding.id;
      try {
        const next = view.runtime.applyGateDecisions([payload]);
        view.snapshot = next;
        view.gateForm = null;
        view.gateFormTrigger = null;
        if (next.status === 'waiting_human') {
          view.uiPhase = 'waiting_human';
          const remaining = openBlockers();
          view.expandedFinding = remaining.length ? remaining[0].id : fid;
          if (remaining[0]?.claimId) view.selectedClaim = remaining[0].claimId;
          view.keepScroll = true;
          renderAll();
          showToast(mode === 'rewrite' ? '已手动改写' : '已记录为人工覆盖，不算系统通过');
          focusGateNext();
        } else if (next.status === 'done') {
          view.uiPhase = 'ready';
          view.finalizedUi = false;
          view.expandedFinding = fid;
          view.keepScroll = false;
          renderAll();
          showToast(mode === 'rewrite' ? '人工闸门已完成：手动改写生效' : '人工闸门已完成：写理由覆盖已留痕');
          focusGateNext();
        } else if (next.status === 'failed') {
          view.uiPhase = 'failed';
          renderAll();
        }
      } catch (err) {
        showToast(`操作失败：${err && err.message ? err.message : String(err)}`);
        renderAll();
      }
      return;
    }
    if (target.hasAttribute('data-export')) {
      const kind = target.getAttribute('data-export');
      openExportModal(kind, target);
      return;
    }
    if (target.hasAttribute('data-download')) {
      handleDownload(target.getAttribute('data-download'));
      return;
    }
    if (target.hasAttribute('data-wb-tab')) {
      activateWbTab(target.getAttribute('data-wb-tab'));
      return;
    }
    if (target.hasAttribute('data-claim')) {
      selectClaim(target.getAttribute('data-claim'));
      return;
    }
    if (target.hasAttribute('data-open-evidence')) {
      view.wbTab = 'evidence';
      view.evidenceView = 'evidences';
      view.keepScroll = true;
      renderStream();
      renderWorkbench();
      openWbForContext();
      return;
    }
    if (target.hasAttribute('data-evidence-sub')) {
      activateEvidenceSub(target.getAttribute('data-evidence-sub'));
      return;
    }
    if (target.hasAttribute('data-artifact')) {
      view.selectedArtifact = target.getAttribute('data-artifact');
      renderWorkbench();
      const row = document.querySelector(`#wbPanel [data-artifact="${view.selectedArtifact}"]`);
      if (row) {
        try { row.focus({ preventScroll: true }); } catch { row.focus(); }
      }
      return;
    }
    if (target.hasAttribute('data-replay')) {
      runReplay();
      const replayBtn = document.querySelector('#wbPanel [data-replay]');
      if (replayBtn) {
        try { replayBtn.focus({ preventScroll: true }); } catch { replayBtn.focus(); }
      }
      return;
    }
  });

  // 关闭弹窗按钮 / 遮罩
  document.addEventListener('click', (e) => {
    if (e.target && (e.target.id === 'btnCloseModal' || e.target.id === 'btnCloseModal2')) {
      closeExportModal();
      return;
    }
    if (e.target && (e.target.id === 'btnCloseNew' || e.target.id === 'newCancel')) {
      closeNewModal();
      return;
    }
    if (e.target && e.target.id === 'newSubmit') {
      submitNewResearch();
      return;
    }
    if (e.target && (e.target.id === 'exportModal')) {
      closeExportModal();
      return;
    }
    if (e.target && (e.target.id === 'newModal')) {
      closeNewModal();
      return;
    }
  });

  document.addEventListener('input', (e) => {
    if (!e.target) return;
    if (e.target.id === 'gateText') {
      updateGateConfirmState();
      return;
    }
    if (e.target.id === 'questionInput') {
      autoSizeInput();
      if (view.uiPhase === 'idle') {
        const q = (e.target.value || '').trim();
        view.question = q;
        const title = q || 'Study Agent';
        const h1 = $('#taskTitle');
        if (h1) { h1.textContent = title; h1.title = title; }
      }
      return;
    }
    if (e.target.id === 'newQuestion' || e.target.id === 'newCsv' || e.target.id === 'newNotes') {
      if (view.newModalError) {
        view.newModalError = null;
        view.newModalErrorField = null;
        const errEl = $('#newModal .form-error');
        if (errEl) errEl.remove();
        ['newQuestion', 'newCsv', 'newNotes'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) {
            el.removeAttribute('aria-invalid');
            el.removeAttribute('aria-describedby');
          }
        });
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target && e.target.classList && e.target.classList.contains('wb-tab')) {
      const ids = ['artifacts', 'evidence', 'gate', 'trace'];
      const idx = ids.indexOf(e.target.getAttribute('data-wb-tab'));
      if (idx >= 0) {
        let next = -1;
        if (e.key === 'ArrowRight') next = (idx + 1) % ids.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + ids.length) % ids.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = ids.length - 1;
        if (next >= 0) {
          e.preventDefault();
          activateWbTab(ids[next]);
          return;
        }
      }
    }
    if (e.target && e.target.classList && e.target.classList.contains('sub-tab')) {
      const tabs = $$('#wbPanel .sub-tab').filter((b) => !b.disabled);
      const idx = tabs.indexOf(e.target);
      if (idx >= 0 && tabs.length > 0) {
        let next = -1;
        if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next >= 0) {
          e.preventDefault();
          activateEvidenceSub(tabs[next].getAttribute('data-evidence-sub'));
          return;
        }
      }
    }
    if (e.key === 'Tab') {
      const activeModal = view.modalOpen
        ? document.getElementById('exportModal')
        : (view.newModalOpen ? document.getElementById('newModal') : null);
      if (activeModal) {
        trapTabKey(activeModal, e);
        return;
      }
      if (isMobile()) {
        if (view.mobileWbOpen) {
          trapTabKey($('#workbench'), e);
          return;
        }
        if (view.mobileAgentsOpen) {
          trapTabKey($('#sidebar'), e);
          return;
        }
      }
    }
    if (e.key === 'Escape') {
      if (view.modalOpen) { closeExportModal(); return; }
      if (view.newModalOpen) { closeNewModal(); return; }
      if (isMobile() && (view.mobileWbOpen || view.mobileAgentsOpen)) { closeMobileDrawers(); return; }
      if (view.gateForm) { closeGateForm(); return; }
      return;
    }
    if (e.target && e.target.id === 'questionInput' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (view.uiPhase === 'idle' || view.uiPhase === 'done' || view.uiPhase === 'failed') {
        startOrResumeRun();
      }
      return;
    }
    if (e.target && e.target.id === 'gateText' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const btn = document.getElementById('gateConfirm');
      if (btn && !btn.disabled) btn.click();
    }
  });

  $('#btnRun').addEventListener('click', startOrResumeRun);
  $('#btnPause').addEventListener('click', pauseRun);
  $('#btnStep').addEventListener('click', stepRun);
  $('#btnReset').addEventListener('click', () => resetDemo(true));
  $('#btnNew').addEventListener('click', (e) => openNewModal(e.currentTarget));
  $('#btnWbToggle').addEventListener('click', toggleWorkbench);
  $('#btnWbClose').addEventListener('click', closeWorkbench);
  $('#btnMobileAgents').addEventListener('click', (e) => {
    if (!isMobile()) return;
    if (view.mobileAgentsOpen) closeMobileDrawers();
    else openMobileDrawer('agents', e.currentTarget);
  });
  $('#btnSideClose').addEventListener('click', closeMobileDrawers);
  $('#scrim').addEventListener('click', closeMobileDrawers);
  const skipLink = document.querySelector('.skip-link');
  if (skipLink) {
    skipLink.addEventListener('click', (e) => {
      e.preventDefault();
      const main = $('#stream');
      if (main) {
        try { main.focus({ preventScroll: true }); } catch { main.focus(); }
      }
    });
  }

  window.addEventListener('resize', () => {
    const nowMobile = isMobile();
    let closedDrawer = false;
    if (nowMobile !== view.lastMobile) {
      closedDrawer = view.mobileWbOpen || view.mobileAgentsOpen;
      view.mobileWbOpen = false;
      view.mobileAgentsOpen = false;
      view.mobileWbReturnFocus = null;
      view.mobileAgentsReturnFocus = null;
      view.lastMobile = nowMobile;
    }
    const nowGateNarrow = window.innerWidth <= 1023;
    const nowGateMedium = isGateMedium();
    if (nowGateMedium !== view.lastGateMedium) {
      view.lastGateMedium = nowGateMedium;
      view.lastGateNarrow = nowGateNarrow;
      view.keepScroll = true;
      renderStream();
    } else if (nowGateNarrow !== view.lastGateNarrow) {
      view.lastGateNarrow = nowGateNarrow;
      syncGateClaimFolding();
    }
    syncLayout();
    autoSizeInput();
    if (closedDrawer && document.activeElement === document.body) {
      const toggle = $('#btnWbToggle');
      if (toggle) {
        try { toggle.focus({ preventScroll: true }); } catch { toggle.focus(); }
      }
    }
  });
}

function updateGateConfirmState() {
  const ta = document.getElementById('gateText');
  const btn = document.getElementById('gateConfirm');
  if (!ta || !btn) return;
  const ok = ta.value.trim().length > 0;
  btn.disabled = !ok;
  const hint = document.getElementById('gateHint');
  if (hint && !ok) {
    hint.textContent = view.gateForm && view.gateForm.mode === 'ignore'
      ? '内容不能为空：请填写覆盖理由后确认。'
      : '内容不能为空：请输入改写后的主张文本。';
  } else if (hint) {
    hint.textContent = view.gateForm && view.gateForm.mode === 'ignore'
      ? '理由不能为空；人工覆盖，不算系统通过。'
      : '保存后将按手动改写文本修订草稿并写入运行轨迹。';
  }
}

// ---------------- 初始化 ----------------

function init() {
  view.runtime = createRuntime(DEFAULT_QUESTION);
  view.snapshot = view.runtime.snapshot();
  view.lastMobile = isMobile();
  view.lastGateNarrow = window.innerWidth <= 1023;
  view.lastGateMedium = isGateMedium();
  const input = $('#questionInput');
  if (input) input.value = '';
  bindEvents();
  initResizer();
  renderAll();
  autoSizeInput();
}

init();
