// Harness 集成：复用 ResearchRuntime 的 7 阶段/证据卡/闸门/导出；持久化同步、重启重建、回放校验与云导出。
import { loadBuiltInDemoInputs } from '../../src/harness/demo-inputs.js';
import { ResearchRuntime, ENGINE_VERSION, WORKFLOW_STEPS } from '../../src/harness/runtime.js';
import { compareRuns, verifyReplayCheckpoint } from '../../src/harness/replay.js';
import { exportRunBundle } from '../../src/harness/export.js';
import { canonicalJson } from '../../src/harness/hash.js';
import { sha256Hex, sha256Prefixed } from '../hash.js';
import { HttpError } from '../errors.js';

const DEFAULT_EXTRA_IDS = Object.freeze(['ds-uci-student-mat', 'uci-student-mat', 'gate-01']);
const DEFAULT_GUARD_CONFIG = Object.freeze({ maxRetriesPerStep: 1, maxToolCallsPerRun: 200, maxTurns: 50 });

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

export function utcDayStartIso(nowMs) {
  return new Date(Math.floor(nowMs / 86400000) * 86400000).toISOString();
}

export function initialSteps() {
  return WORKFLOW_STEPS.map((step) => {
    const out = { id: step.id, phase: step.phase, role: step.role, kind: step.kind, status: 'pending' };
    if (step.gateId) out.gateId = step.gateId;
    if (step.waitState) out.waitState = step.waitState;
    return out;
  });
}

export function mapRuntimeStatus(status) {
  if (status === 'ready') return 'running';
  if (status === 'running') return 'running';
  if (status === 'waiting_human') return 'waiting_human';
  if (status === 'done') return 'done';
  if (status === 'failed') return 'failed';
  return 'failed';
}

export function latestArtifactOfType(artifacts, type) {
  const list = (artifacts ?? []).filter((a) => a && a.type === type);
  if (list.length === 0) return null;
  return [...list].sort((a, b) => a.version - b.version).at(-1);
}

export function claimsFromArtifacts(artifacts) {
  const ledger = latestArtifactOfType(artifacts, 'claim_ledger');
  return clone(ledger?.payload?.claims ?? []) ?? [];
}

// 离线降级只能复用演示语料：内置证据卡统一重标 demo_corpus（不得冒充 real_public）。
export function relabelOfflineDemoCards(cards) {
  return (cards ?? []).map((card) => {
    const baseLimitations = String(card.limitations ?? '').trim();
    const fallbackNote = '云端检索不可用：本卡在离线演示降级中作为 demo_corpus（演示语料）使用，非真实检索结果，不代表真实文献或对所提问题的回答。';
    const limitations = baseLimitations === ''
      ? fallbackNote
      : (baseLimitations.includes(fallbackNote) ? baseLimitations : `${baseLimitations} ${fallbackNote}`);
    return {
      ...clone(card),
      category: 'demo_corpus',
      origin: 'offline_demo_fallback',
      limitations
    };
  });
}

export function buildCloudInputs({
  root,
  evidenceCards,
  question,
  context = null,
  runId,
  evidenceSource = 'cloud_retrieval',
  retrieval = null,
  llmStatus = 'degraded'
} = {}) {
  const loaded = loadBuiltInDemoInputs({ root, evidenceCards });
  const isFallback = evidenceSource === 'offline_demo_fallback';
  const providerNames = (retrieval?.providers ?? []).filter((p) => p.status === 'ok').map((p) => p.name);
  const sharedScope = isFallback
    ? '检索不可用：本次已降级为离线内置演示；演示语料不代表真实文献，也不构成对所提问题的回答'
    : `围绕所提问题检索 ${providerNames.length > 0 ? providerNames.join(' / ') : 'OpenAlex / Crossref / arXiv'} 公开文献元数据（本次 ${evidenceCards.length} 张证据卡；检索时间 ${retrieval?.searchedAt ?? '未知'}），并作为证据集进入 7 阶段证据门控`;
  const rowCount = Number.isInteger(loaded.dataset?.rowCountExpected) ? loaded.dataset.rowCountExpected : '未知';
  const mission = {
    ...clone(loaded.mission),
    id: `mission-cloud-${String(runId).replace(/^run-/, '')}`,
    title: `云端研究：${question.length > 64 ? `${question.slice(0, 64)}…` : question}`,
    question,
    scope: [
      sharedScope,
      `复用内置 UCI Student Performance 数据集（N=${rowCount}）做确定性描述统计与关联分析；该数据集仅作方法与数据演示，不自动代表对任意问题的外部效度`,
      '模型仅作草稿/审稿建议（untrusted），不进入证据链；审稿后必须经过 REVIEW 与 FINALIZE 之间的人工闸门'
    ],
    nonGoals: [
      ...clone(loaded.mission.nonGoals ?? []),
      '不把检索题录/摘要夸大为全文结论；不伪造文献、DOI、URL 或数字',
      '不做因果推断；不编造未检索到的来源'
    ],
    deliverable: '研究备忘 + 证据来源表 + 审稿发现 + 人工决定 + 可回放 RunBundle / research-dossier.md / cloud-supplement.json',
    inputs: {
      datasets: ['ds-uci-student-mat'],
      notes: [
        isFallback ? '证据来源：离线内置演示语料（非真实检索结果）' : '证据来源：OpenAlex / Crossref / arXiv 公开元数据检索（云端）',
        context ? '用户补充上下文仅用于检索/建议，不作为证据（已截断记录）' : '未提供补充上下文'
      ],
      constraints: [
        '检索结果仅来自公开元数据与摘要；非真实公开类别不支撑 supported 文献事实结论',
        '模型建议只作 advisory；引用必须命中本轮证据卡；相关不等于因果'
      ]
    },
    mode: isFallback ? 'demo' : (llmStatus === 'ok' || llmStatus === 'cache_hit' ? 'model_assisted' : 'local'),
    status: 'ready'
  };
  const digest = sha256Prefixed(canonicalJson(evidenceCards));
  const provenance = {
    ...clone(loaded.provenance),
    evidenceSource: isFallback ? 'offline_demo_fallback' : 'cloud_retrieval',
    retrievalDigest: digest,
    retrievalProviders: (retrieval?.providers ?? []).map((p) => p.name),
    retrievalSearchedAt: retrieval?.searchedAt ?? null,
    cloudRunId: runId
  };
  const inputHashes = { ...loaded.inputHashes, 'cloud-evidence-cards.json': digest };
  const extraLimitations = [];
  if (isFallback) {
    extraLimitations.push('云端检索不可用或为空：本次已降级为离线内置演示（演示语料不代表真实文献，不构成对所提问题的回答）。');
  } else {
    extraLimitations.push('云端检索仅获取公开文献元数据与摘要片段，未获取全文；题录/摘要不等同于全文结论，需核对原文。');
  }
  if (llmStatus === 'degraded') {
    extraLimitations.push('模型增强未启用或失败：本次为确定性检索 + 证据门控结果，模型未参与证据链。');
  }
  return {
    mission,
    provenance,
    inputHashes,
    extraLimitations,
    evidenceSource: provenance.evidenceSource,
    evidenceCards: loaded.evidenceCards,
    dataset: loaded.dataset,
    scoutQuery: `${question} ${evidenceCards.map((c) => c.title).join(' ')}`.slice(0, 500),
    scoutLimit: Math.max(1, Math.min(50, evidenceCards.length)),
    guardConfig: { ...DEFAULT_GUARD_CONFIG },
    extraIds: [...DEFAULT_EXTRA_IDS]
  };
}

export function createCloudRuntime({
  root,
  runId,
  mission,
  provenance,
  inputHashes,
  extraLimitations,
  evidenceSource,
  evidenceCards,
  scoutQuery,
  scoutLimit,
  guardConfig,
  clock
}) {
  const loaded = loadBuiltInDemoInputs({ root, evidenceCards });
  return new ResearchRuntime({
    mission,
    dataset: loaded.dataset,
    evidenceCards: loaded.evidenceCards,
    evidenceSource,
    inputHashes,
    provenance,
    extraLimitations,
    clock,
    guardConfig: guardConfig ?? { ...DEFAULT_GUARD_CONFIG },
    runId,
    scoutQuery,
    scoutLimit
  });
}

/** 将 Runtime 的 SessionLog/Workspace/Checkpoints/Findings/Decisions 同步到 SQLite/FileStore；只追加新事件/产物。 */
export function syncRuntimeToStore({ runtime, runId, store, fileStore, hub = null }) {
  const snapshot = runtime.snapshot();
  const insertedEvents = store.appendEvents(runId, snapshot.session);
  const insertedArtifacts = store.insertArtifacts(runId, snapshot.artifacts);
  if (fileStore) {
    for (const artifact of insertedArtifacts) {
      const file = fileStore.writeArtifact(runId, artifact);
      store.recordFile({
        runId,
        kind: 'artifact',
        name: `${artifact.id}.json`,
        relPath: file.relPath,
        bytes: file.bytes,
        sha256: file.sha256,
        createdAt: artifact.createdAt
      });
    }
  }
  const insertedCheckpoints = store.insertCheckpoints(runId, snapshot.checkpoints);
  const insertedEvidence = store.insertEvidenceCards(runId, snapshot.evidenceCards);
  store.upsertFindings(runId, snapshot.findings);
  const insertedDecisions = store.appendDecisions(runId, snapshot.decisions);
  if (hub) {
    for (const event of insertedEvents) hub.publish(runId, 'session', event, event.seq);
  }
  return { snapshot, insertedEvents, insertedArtifacts, insertedCheckpoints, insertedEvidence, insertedDecisions };
}

/**
 * 步进推进 Runtime 至 HUMAN_GATE/failed；每步同步持久化并推送 SSE 状态。
 * runUpdates: 需要一并写入 runs 的额外字段（degraded/gaps/retrieval/llm/mode/...）。
 */
export async function runRuntimeStepwise({
  runtime, runId, store, fileStore, hub, metrics = null, stepDelayMs = 0, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), runUpdates = {}, clock = () => new Date().toISOString()
}) {
  let snapshot = null;
  for (let i = 0; i < 12; i += 1) {
    const current = runtime.snapshot();
    snapshot = current;
    if (current.status === 'waiting_human' || current.status === 'done' || current.status === 'failed') break;
    runtime.runNextStep();
    const synced = syncRuntimeToStore({ runtime, runId, store, fileStore, hub });
    snapshot = synced.snapshot;
    store.updateRun(runId, {
      ...runUpdates,
      status: mapRuntimeStatus(snapshot.status),
      phase: snapshot.currentPhase ?? null,
      steps: snapshot.workflowSteps,
      mission: snapshot.mission,
      updatedAt: clock()
    });
    if (hub) {
      hub.publish(runId, 'status', {
        runId,
        status: mapRuntimeStatus(snapshot.status),
        phase: snapshot.currentPhase ?? null,
        degraded: Boolean(runUpdates.degraded),
        degradeReasons: runUpdates.degradeReasons ?? [],
        steps: snapshot.workflowSteps
      });
    }
    if (stepDelayMs > 0) await sleep(stepDelayMs);
  }
  return snapshot ?? runtime.snapshot();
}

function errorToRehydration(message, details) {
  const err = new Error(message);
  err.code = 'REHYDRATION_MISMATCH';
  err.details = details;
  return err;
}

/**
 * 服务重启/内存缓存缺失时，按持久化 mission/provenance/inputHashes/证据卡与已有人工决定
 * 重建 Runtime 到当前等待人工状态；只校验不写库（随后新决定产生的事件再追加）。
 */
export function rebuildRuntimeAtWaitingState({ root, row, evidenceCards, decisions, decisionGroups, config, clock }) {
  const cfg = row.config ?? {};
  const runtime = createCloudRuntime({
    root,
    runId: row.id,
    mission: row.mission,
    provenance: row.provenance,
    inputHashes: row.inputHashes,
    extraLimitations: row.extraLimitations ?? [],
    evidenceSource: row.evidenceSource,
    evidenceCards,
    scoutQuery: cfg.scoutQuery,
    scoutLimit: cfg.scoutLimit,
    guardConfig: cfg.guardConfig,
    clock
  });
  runtime.run();
  if (runtime.status !== 'waiting_human') {
    throw errorToRehydration('重建运行未进入 HUMAN_GATE', { status: runtime.status });
  }
  const groups = Array.isArray(decisionGroups)
    ? decisionGroups
    : (Array.isArray(decisions) && decisions.length > 0 ? [decisions] : []);
  for (const group of groups) {
    if (!Array.isArray(group) || group.length === 0) continue;
    runtime.applyGateDecisions(clone(group));
    if (runtime.status !== 'waiting_human') {
      throw errorToRehydration('重建运行在重放已有决定后离开等待人工状态', { status: runtime.status, decision: group.map((d) => d.action).join(',') });
    }
  }
  return runtime;
}

/** 持久化数据 + 记录输入/决定重建运行，对比 artifacts/session/claims/findings/decisions/checkpoints。 */
export function computeReplayCheck({ root, row, evidenceCards, decisions, decisionGroups, persisted, clock }) {
  try {
    const cfg = row.config ?? {};
    const runtime = createCloudRuntime({
      root,
      runId: row.id,
      mission: row.mission,
      provenance: row.provenance,
      inputHashes: row.inputHashes,
      extraLimitations: row.extraLimitations ?? [],
      evidenceSource: row.evidenceSource,
      evidenceCards,
      scoutQuery: cfg.scoutQuery,
      scoutLimit: cfg.scoutLimit,
      guardConfig: cfg.guardConfig,
      clock
    });
    runtime.run();
    if (runtime.status !== 'waiting_human') {
      return {
        status: 'inconsistent',
        mode: 'same_environment',
        comparedArtifacts: 0,
        comparedEvents: 0,
        comparedClaims: 0,
        comparedFindings: 0,
        comparedDecisions: 0,
        checkpointsChecked: 0,
        differences: [{ path: 'status', left: 'waiting_human', right: runtime.status }],
        note: '回放探针未进入 HUMAN_GATE'
      };
    }
    const groups = Array.isArray(decisionGroups)
      ? decisionGroups
      : (Array.isArray(decisions) && decisions.length > 0 ? [decisions] : []);
    for (const group of groups) {
      if (!Array.isArray(group) || group.length === 0) continue;
      runtime.applyGateDecisions(clone(group));
    }
    const replayed = runtime.snapshot();
    const comparison = compareRuns(persisted, replayed, { ignoreCheckpoints: false });
    const checkpointMismatches = [];
    let checkpointsChecked = 0;
    for (const cp of persisted.checkpoints ?? []) {
      checkpointsChecked += 1;
      const check = verifyReplayCheckpoint(persisted, replayed, cp.id);
      if (!check.ok) checkpointMismatches.push({ checkpointId: cp.id, mismatches: check.mismatches });
    }
    const consistent = comparison.consistent && checkpointMismatches.length === 0;
    return {
      status: consistent ? 'consistent' : 'inconsistent',
      mode: 'same_environment',
      comparedArtifacts: persisted.artifacts?.length ?? 0,
      comparedEvents: persisted.session?.length ?? 0,
      comparedClaims: persisted.claims?.length ?? 0,
      comparedFindings: persisted.findings?.length ?? 0,
      comparedDecisions: persisted.decisions?.length ?? 0,
      checkpointsChecked,
      differences: comparison.differences.slice(0, 10),
      checkpointMismatches,
      note: '同环境确定性回放（云端持久化输入 + 检索证据卡 + 人工决定；不含模型建议）'
    };
  } catch (err) {
    return {
      status: 'failed',
      mode: 'same_environment',
      comparedArtifacts: 0,
      comparedEvents: 0,
      comparedClaims: 0,
      comparedFindings: 0,
      comparedDecisions: 0,
      checkpointsChecked: 0,
      differences: [{ path: 'error', left: null, right: err?.message ?? String(err) }],
      note: '回放探针执行失败'
    };
  }
}

export function buildPersistedRunSnapshot({ store, runId }) {
  const artifacts = store.listArtifacts(runId);
  return {
    artifacts,
    session: store.listEvents(runId),
    claims: claimsFromArtifacts(artifacts),
    findings: store.listFindings(runId),
    decisions: store.listDecisions(runId),
    checkpoints: store.listCheckpoints(runId)
  };
}

/** 未解决缺口：检索缺口 + 未解决/已覆盖的审稿发现 + 证据较弱/待补证据主张 + 仅模型建议；供 UI 三处与导出同源。 */
export function computeUnresolvedGaps({ row, findings = [], claims = [], decisions = [], evidenceCards = [], llm = null } = {}) {
  const items = [];
  const seen = new Set();
  const groups = new Set();
  const push = (type, message, { claimId = null, handling = '保持公开披露', source = 'system', code = null, group = null } = {}) => {
    if (group) {
      if (groups.has(group)) return;
      groups.add(group);
    }
    const clean = String(message ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);
    const key = `${type}|${claimId || ''}|${clean}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({
      id: `gap-${String(items.length + 1).padStart(3, '0')}`,
      type,
      claimId: claimId || null,
      message: clean,
      handling,
      source,
      code: code || null
    });
  };
  for (const gap of row.gaps ?? []) {
    const code = gap.code || 'GAP';
    if (code === 'PROVIDER_EMPTY' || code === 'PROVIDER_ERROR') {
      push('检索缺口', `${gap.provider ? `[${gap.provider}] ` : ''}${gap.message || code}`, { code, source: 'retrieval' });
    } else if (code === 'TITLE_ONLY_EVIDENCE') {
      push('证据较弱', gap.message || '证据卡仅有题录（无摘要）', { code, source: 'retrieval' });
    } else if (['OFFLINE_DEMO_FALLBACK', 'RETRIEVAL_EMPTY', 'RETRIEVAL_FAILED'].includes(code)) {
      push('检索为空', gap.message || code, { code, source: 'retrieval', group: 'retrieval-empty' });
    } else if (code === 'RETRIEVAL_PARTIAL') {
      push('检索缺口', gap.message || code, { code, source: 'retrieval', group: 'retrieval-partial' });
    } else if (code === 'RETRIEVAL_BUDGET_EXCEEDED') {
      push('检索为空', gap.message || code, { code, source: 'retrieval', group: 'retrieval-empty' });
    } else {
      push('未核验', gap.message || code, { code, source: 'retrieval' });
    }
  }
  const overrideFindingIds = new Set();
  for (const d of decisions ?? []) if (d.action === 'override' && d.findingId) overrideFindingIds.add(d.findingId);
  const findingClaims = new Set();
  for (const f of findings ?? []) {
    if (!f || f.severity === 'minor' || f.status === 'resolved') continue;
    if (f.claimId) findingClaims.add(f.claimId);
    const type = f.category === 'no_evidence' ? '缺证据' : (f.severity === 'major' ? '证据较弱' : '未核验');
    const handling = f.status === 'overridden' || overrideFindingIds.has(f.id) ? '已人工覆盖（不算系统通过）' : '待人工决定';
    push(type, `[${f.severity}/${f.category}] ${f.message || f.id}`, { claimId: f.claimId || null, handling, source: 'finding', code: f.id });
  }
  const overrideClaimIds = new Set();
  for (const f of findings ?? []) {
    if (overrideFindingIds.has(f.id) && f.claimId) overrideClaimIds.add(f.claimId);
  }
  for (const c of claims ?? []) {
    if (!c || !['weak', 'needs_evidence', 'unsupported', 'contradicted'].includes(c.verification)) continue;
    if (findingClaims.has(c.id)) continue;
    const handling = overrideClaimIds.has(c.id) ? '已人工覆盖（不算系统通过）' : '保持公开披露';
    const type = c.verification === 'needs_evidence' ? '缺证据' : '证据较弱';
    push(type, `${c.id}: ${c.text || ''}`, { claimId: c.id, handling, source: 'claim', code: c.verification });
  }
  const adv = llm && llm.advisory ? llm.advisory : null;
  if (adv) {
    const notes = Array.isArray(adv.reviewNotes) ? adv.reviewNotes.length : 0;
    const claimsCount = Array.isArray(adv.suggestedClaims) ? adv.suggestedClaims.length : 0;
    if (notes + claimsCount > 0) {
      push('仅模型建议', `模型建议 ${notes + claimsCount} 条仅作草稿/审稿提示，未经证据支持或人工确认（模型建议，非证据）`, {
        handling: '保持公开披露', source: 'model', code: 'MODEL_ADVISORY'
      });
    }
  }
  return items;
}

export function buildRunSnapshot({ store, row, quota = undefined }) {
  const artifacts = store.listArtifacts(row.id);
  const claims = claimsFromArtifacts(artifacts);
  const findings = store.listFindings(row.id);
  const decisions = store.listDecisions(row.id);
  const checkpoints = store.listCheckpoints(row.id);
  const evidenceCards = store.listEvidenceCards(row.id);
  const session = store.listEvents(row.id);
  const unresolvedGaps = computeUnresolvedGaps({ row, findings, claims, decisions, evidenceCards, llm: row.llm });
  const llmCalls = store.listLlmCalls(row.id).map((c) => ({
    id: c.id,
    purpose: c.purpose,
    status: c.status,
    errorCode: c.errorCode,
    model: c.model,
    cacheHit: c.cacheHit,
    attempts: c.attempts,
    promptTokens: c.promptTokens,
    completionTokens: c.completionTokens,
    costUsd: c.costUsd,
    latencyMs: c.latencyMs,
    createdAt: c.createdAt
  }));
  const run = {
    id: row.id,
    question: row.question,
    context: row.context,
    status: row.status,
    phase: row.phase,
    mode: row.mode,
    degraded: row.degraded,
    degradeReasons: row.degradeReasons ?? [],
    gaps: row.gaps ?? [],
    evidenceSource: row.evidenceSource,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    completedAt: row.completedAt,
    error: row.error,
    steps: row.steps ?? [],
    mission: row.mission ?? null
  };
  if (quota !== undefined) run.quota = quota;
  return {
    run,
    evidenceCards,
    artifacts,
    claims,
    findings,
    decisions,
    checkpoints,
    session,
    retrieval: row.retrieval,
    llm: row.llm,
    llmCalls,
    replay: row.replay,
    export: row.export,
    unresolvedGaps,
    ...(quota !== undefined ? { quota } : {})
  };
}

function mdCell(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim() || '—';
}

export function renderCloudMarkdown({ row, evidenceCards = [], retrieval = null, llm = null, llmCalls = [], replay = null, unresolvedGaps = [] }) {
  const lines = [];
  lines.push('## 13. 云端增强、来源、缺口与降级');
  lines.push('');
  lines.push(`- 运行 ID：${mdCell(row.id)}；模式：${mdCell(row.mode)}；证据来源：${mdCell(row.evidenceSource)}`);
  lines.push(`- 降级：${row.degraded ? '是' : '否'}${row.degraded ? `（${(row.degradeReasons ?? []).join('、') || '—'}）` : ''}`);
  if (retrieval) {
    lines.push(`- 检索问题：${mdCell(retrieval.query)}；检索时间：${mdCell(retrieval.searchedAt)}；返回 ${retrieval.returned ?? 0} 张证据卡（去重 ${retrieval.deduped ?? 0} 条，候选 ${retrieval.totalFound ?? 0} 条）`);
    if (Array.isArray(retrieval.providers) && retrieval.providers.length > 0) {
      lines.push('');
      lines.push('| 来源 | 状态 | 条数 | 缓存 | 错误 |');
      lines.push('|---|---|---|---|---|');
      for (const p of retrieval.providers) {
        lines.push(`| ${mdCell(p.name)} | ${mdCell(p.status)} | ${mdCell(p.count)} | ${p.cached ? '是' : '否'} | ${mdCell(p.error)} |`);
      }
    }
  } else {
    lines.push('- 检索：未执行');
  }
  const gaps = row.gaps ?? [];
  lines.push('');
  lines.push('### 证据缺口');
  if (gaps.length === 0) lines.push('- 无额外检索缺口；仍需遵守数据/语料类别与观察性数据局限。');
  else for (const gap of gaps) lines.push(`- [${mdCell(gap.code)}] ${gap.provider ? `(${mdCell(gap.provider)}) ` : ''}${mdCell(gap.message)}`);
  lines.push('');
  lines.push(`### 未解决缺口（${unresolvedGaps.length}）`);
  if (unresolvedGaps.length === 0) {
    lines.push('- 未发现未解决缺口');
  } else {
    lines.push('以下内容尚未被证据充分支持，已在档案中公开披露；人工覆盖不算系统通过。');
    for (const gap of unresolvedGaps) {
      lines.push(`- [${mdCell(gap.type)}]${gap.claimId ? ` 关联主张 ${mdCell(gap.claimId)}：` : ' '}${mdCell(gap.message)}；当前处理：${mdCell(gap.handling)}`);
    }
  }
  lines.push('');
  lines.push('### 模型建议（[模型建议，非证据] / untrusted，仅供参考，不进入证据链）');
  if (!llm || !llm.advisory) {
    lines.push(`- 状态：${mdCell(llm?.status ?? 'not_run')}${llm?.reason ? `（${mdCell(llm.reason)}）` : ''}；本次未使用模型建议作为证据或结论。`);
  } else {
    const adv = llm.advisory;
    const suggested = Array.isArray(adv.suggestedClaims) ? adv.suggestedClaims.length : 0;
    const notes = Array.isArray(adv.reviewNotes) ? adv.reviewNotes.length : 0;
    const rejected = Array.isArray(adv.rejectedSuggestions) ? adv.rejectedSuggestions.length : 0;
    lines.push(`- 状态：${mdCell(llm.status)}；模型：${mdCell(llm.model)}；trust=model_output；advisoryOnly=true；成本记录：${mdCell(llm.costUsd)} USD（估算，仅留痕）。`);
    lines.push('- 模型建议（非证据）：模型输出仅作草稿/审稿建议，不作为引用、证据或结论，不进入证据链或档案正文；未经人工复核不得采用。');
    if (suggested + notes + rejected > 0) {
      lines.push(`- 模型建议明细仅在 cloud-supplement.json（llm.advisory / llmCalls）中留痕（草稿 ${suggested} 条、审稿提示 ${notes} 条、已拒绝建议 ${rejected} 条）；本档案不展示其正文或引用。`);
    }
  }
  if (llmCalls.length > 0) {
    lines.push(`- 模型调用记录：${llmCalls.length} 次（详见 cloud-supplement.json / llm_calls）。`);
  }
  lines.push('');
  lines.push('### 回放校验');
  if (replay) {
    lines.push(`- 状态：${mdCell(replay.status)}；对比产物 ${replay.comparedArtifacts ?? 0}、事件 ${replay.comparedEvents ?? 0}、主张 ${replay.comparedClaims ?? 0}、发现 ${replay.comparedFindings ?? 0}、决定 ${replay.comparedDecisions ?? 0}、checkpoint ${replay.checkpointsChecked ?? 0}；${mdCell(replay.note)}`);
  } else {
    lines.push('- 状态：not_checked（尚未完成或尚未运行回放校验）。');
  }
  lines.push('');
  lines.push(`> 证据卡来源：本轮共 ${evidenceCards.length} 张；真实检索来源字段（title/authors/year/venue/DOI/URL/abstract/sourceHash）见正文证据卡与来源表；离线演示语料保持 demo_corpus 类别，不冒充真实文献。`);
  lines.push('');
  return lines.join('\n');
}

export function buildCloudSupplement({ row, evidenceCards, llmCalls, replay, unresolvedGaps = [] }) {
  const sources = (evidenceCards ?? []).map((c) => ({
    id: c.id,
    title: c.title,
    authors: c.authors ?? '',
    year: c.year ?? '',
    venue: c.venue ?? '',
    doi: c.doi ?? null,
    url: c.url ?? null,
    abstract: c.abstract ?? '',
    source: c.source,
    quote: c.quote,
    quoteType: c.quoteType ?? null,
    category: c.category,
    relevance: c.relevance,
    limitations: c.limitations ?? '',
    sourceHash: c.sourceHash,
    provider: c.provider ?? null,
    origin: c.origin ?? null,
    retrievedAt: c.retrievedAt ?? null
  }));
  return {
    schemaVersion: 'cloud-p1/0.1',
    runId: row.id,
    question: row.question,
    mode: row.mode,
    evidenceSource: row.evidenceSource,
    degraded: row.degraded,
    degradeReasons: row.degradeReasons ?? [],
    gaps: row.gaps ?? [],
    retrieval: row.retrieval ?? null,
    llm: row.llm ?? null,
    llmCalls: (llmCalls ?? []).map((c) => ({
      id: c.id,
      purpose: c.purpose,
      status: c.status,
      model: c.model,
      cacheHit: c.cacheHit,
      attempts: c.attempts,
      promptTokens: c.promptTokens,
      completionTokens: c.completionTokens,
      costUsd: c.costUsd,
      latencyMs: c.latencyMs,
      errorCode: c.errorCode,
      createdAt: c.createdAt
    })),
    replay: replay ?? row.replay ?? { status: 'not_checked' },
    unresolvedGaps: unresolvedGaps ?? [],
    modelNotice: '模型建议，非证据',
    sources,
    exportNotice: '模型建议为模型建议，非证据（untrusted advisory），不进入证据链；真实来源以检索证据卡为准；未解决缺口与降级必须随导出披露。'
  };
}

/** 从持久化状态导出三文件（不依赖内存 Runtime；导出前独立复核）。 */
export function exportCloudRun({ runId, store, fileStore, redactor, preview = false }) {
  const row = store.getRunRow(runId);
  if (!row) throw new HttpError(404, 'NOT_FOUND', '运行不存在');
  if (row.status !== 'done') {
    throw new HttpError(409, 'NOT_DONE', `运行尚未完成（status=${row.status}），不得导出 final dossier`);
  }
  const evidenceCards = store.listEvidenceCards(runId);
  const artifacts = store.listArtifacts(runId);
  const events = store.listEvents(runId);
  const checkpoints = store.listCheckpoints(runId);
  const findings = store.listFindings(runId);
  const decisions = store.listDecisions(runId);
  const claims = claimsFromArtifacts(artifacts);
  const llmCalls = store.listLlmCalls(runId);
  const dossier = latestArtifactOfType(artifacts, 'dossier');
  const limitations = dossier?.payload?.limitations ?? row.extraLimitations ?? [];
  const extraIds = row.config?.extraIds ?? [...DEFAULT_EXTRA_IDS];
  const unresolvedGaps = computeUnresolvedGaps({ row, findings, claims, decisions, evidenceCards, llm: row.llm });
  const artifactHashes = {};
  for (const a of artifacts) artifactHashes[a.id] = a.hash;
  const workspaceAdapter = {
    list: () => artifacts,
    artifactHashes: () => ({ ...artifactHashes })
  };
  const exported = exportRunBundle({
    mission: row.mission,
    sessionEvents: events,
    checkpoints,
    workspace: workspaceAdapter,
    evidenceCards,
    claims,
    findings,
    decisions,
    inputHashes: row.inputHashes ?? {},
    limitations,
    engineVersion: ENGINE_VERSION,
    provenance: row.provenance,
    extraIds
  });
  let markdown = exported.markdown;
  const cloudSection = renderCloudMarkdown({
    row,
    evidenceCards,
    retrieval: row.retrieval,
    llm: row.llm,
    llmCalls,
    replay: row.replay,
    unresolvedGaps
  });
  markdown = `${markdown.trimEnd()}\n\n${cloudSection}`;
  const supplement = buildCloudSupplement({ row, evidenceCards, llmCalls, replay: row.replay, unresolvedGaps });
  const r = redactor;
  const files = {
    'research-dossier.md': `${r ? r.redactString(markdown) : markdown}`,
    'run-bundle.json': `${r ? r.redactString(exported.files['run-bundle.json']) : exported.files['run-bundle.json']}`.trimEnd() + '\n',
    'cloud-supplement.json': `${JSON.stringify(r ? r.redactValue(supplement) : supplement, null, 2)}\n`
  };
  if (preview) {
    const metaFiles = {};
    const hashes = {};
    for (const name of Object.keys(files).sort()) {
      const content = String(files[name]);
      const bytes = Buffer.byteLength(content, 'utf8');
      const sha256 = sha256Hex(content);
      hashes[name] = { sha256, bytes };
      metaFiles[name] = { sha256, bytes, chars: content.length };
    }
    return {
      ok: true,
      preview: true,
      runId,
      exportedAt: new Date().toISOString(),
      files: metaFiles,
      hashes,
      markdown: { 'research-dossier.md': files['research-dossier.md'] }
    };
  }
  const writeResult = fileStore.writeExportFiles(runId, files);
  const hashes = {};
  const metaFiles = [];
  for (const name of Object.keys(files).sort()) {
    const info = writeResult.files[name];
    hashes[name] = { sha256: info.sha256, bytes: info.bytes };
    const recorded = store.recordFile({
      runId,
      kind: 'export',
      name,
      relPath: info.relPath,
      bytes: info.bytes,
      sha256: info.sha256
    });
    metaFiles.push({ id: recorded.id, name, relPath: info.relPath, sha256: info.sha256, bytes: info.bytes });
  }
  const exportedAt = new Date().toISOString();
  const exportMeta = {
    exportedAt,
    files: hashes,
    degraded: row.degraded,
    degradeReasons: row.degradeReasons ?? [],
    gaps: row.gaps ?? [],
    exportHash: writeResult.exportHash,
    shortHash: writeResult.short,
    directory: `runs/${runId}/exports/${writeResult.short}`
  };
  store.updateRun(runId, { export: exportMeta, updatedAt: exportedAt });
  return {
    ok: true,
    runId,
    exportedAt,
    files,
    hashes,
    degraded: row.degraded,
    gaps: row.gaps ?? [],
    meta: { files: metaFiles, exportHash: writeResult.exportHash, shortHash: writeResult.short }
  };
}

export { ENGINE_VERSION };
