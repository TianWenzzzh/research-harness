// Harness Runtime：按 7 阶段工作流推进步骤、装配上下文、调用确定性角色、处理人工闸门、checkpoint 与导出。
// 契约见 docs/contracts.md v0.2.1（D010 7 阶段 + HUMAN_GATE 门控；D011 不可变产物版本）。

import { SessionLog, CheckpointStore } from './session.js';
import { Workspace } from './workspace.js';
import { ToolRegistry } from './tools.js';
import { RuntimeGuard, StepStateMachine } from './guards.js';
import { ContextAssembler } from './context.js';
import { GateManager, GateError } from './gates.js';
import { createBuiltInToolset } from './toolset.js';
import { exportRunBundle, ExportError } from './export.js';
import { dedupeLimitations } from './limitations.js';
import { verifyAnalysisArtifacts, verifyClaims, verifyProvenance, verifySession } from './verifier.js';
import { compareRuns } from './replay.js';
import { parseCsv } from './csv.js';
import {
  runFrameAgent,
  runScoutAgent,
  runMethodologistAgent,
  runAnalystAgent,
  runSynthesizerAgent,
  runSynthesizerRevision,
  runReviewerAgent,
  runReviewerRevision,
  runFinalizeAgent
} from './agents.js';

export const ENGINE_VERSION = 'study-agent-harness@0.2.1';
export const PHASES = Object.freeze(['FRAME', 'SCOUT', 'DESIGN', 'ANALYZE', 'DRAFT', 'REVIEW', 'FINALIZE']);

export const WORKFLOW_STEPS = Object.freeze([
  Object.freeze({ id: 'frame', phase: 'FRAME', role: 'conductor', kind: 'phase' }),
  Object.freeze({ id: 'scout', phase: 'SCOUT', role: 'scout', kind: 'phase' }),
  Object.freeze({ id: 'design', phase: 'DESIGN', role: 'methodologist', kind: 'phase' }),
  Object.freeze({ id: 'analyze', phase: 'ANALYZE', role: 'analyst', kind: 'phase' }),
  Object.freeze({ id: 'draft', phase: 'DRAFT', role: 'synthesizer', kind: 'phase' }),
  Object.freeze({ id: 'review', phase: 'REVIEW', role: 'reviewer', kind: 'phase' }),
  Object.freeze({ id: 'human_gate', phase: null, role: 'human', kind: 'gate', gateId: 'gate-01', waitState: 'HUMAN_GATE' }),
  Object.freeze({ id: 'finalize', phase: 'FINALIZE', role: 'conductor', kind: 'phase' })
]);

export class RuntimeError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'RuntimeError';
    this.code = code;
    this.details = details;
  }
}

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function sanitizeDecision(decision) {
  const copy = clone(decision);
  if (copy && typeof copy === 'object') delete copy.at;
  return copy;
}

export class ResearchRuntime {
  #mission;
  #initialMission;
  #dataset;
  #datasetMeta;
  #provenance;
  #inputHashes;
  #extraLimitations;
  #clock;
  #runId;
  #session;
  #checkpointStore;
  #workspace;
  #guard;
  #tools;
  #steps;
  #assembler;
  #gateManager;
  #catalogEvidenceCards;
  #evidenceCards = [];
  #claims = [];
  #findings = [];
  #decisions = [];
  #contextRefs = [];
  #status = 'ready';
  #currentPhase = null;
  #gateWaitState = null;
  #runStarted = false;
  #runStartedSeq = null;
  #error = null;
  #options;
  #guardConfig;
  #enableReplayVerification;

  constructor({
    mission,
    dataset,
    evidenceCards = [],
    evidenceSource = 'unknown',
    inputHashes = {},
    provenance = null,
    extraLimitations = [],
    clock = () => new Date().toISOString(),
    guardConfig = { maxRetriesPerStep: 1, maxToolCallsPerRun: 200, maxTurns: 50 },
    runId = 'run-001',
    scoutQuery = '数学成绩 学习时间 家庭支持 数据集 背景 方法',
    scoutLimit = 6,
    enableReplayVerification = true
  } = {}) {
    if (!mission || typeof mission !== 'object') throw new RuntimeError('INVALID_CONFIG', 'Runtime 需要 mission');
    if (!dataset || typeof dataset.csvText !== 'string') throw new RuntimeError('INVALID_CONFIG', 'Runtime 需要含 csvText 的 dataset');
    if (typeof clock !== 'function') throw new RuntimeError('INVALID_CONFIG', 'clock 必须是函数');
    if (typeof enableReplayVerification !== 'boolean') throw new RuntimeError('INVALID_CONFIG', 'enableReplayVerification 必须是布尔值');

    this.#options = { evidenceSource, scoutQuery, scoutLimit };
    this.#guardConfig = clone(guardConfig);
    this.#enableReplayVerification = enableReplayVerification;
    this.#dataset = dataset;
    let parsedDataset = null;
    try {
      parsedDataset = parseCsv(dataset.csvText, { delimiter: dataset.delimiter || ';' });
    } catch {
      parsedDataset = null;
    }
    const actualRowCount = parsedDataset ? parsedDataset.rowCount : (Number.isInteger(dataset.rowCountExpected) ? dataset.rowCountExpected : null);
    const actualColumnCount = parsedDataset ? parsedDataset.columnCount : (Number.isInteger(dataset.columnCountExpected) ? dataset.columnCountExpected : null);
    const expectedRowCount = Number.isInteger(dataset.rowCountExpected) ? dataset.rowCountExpected : null;
    this.#datasetMeta = {
      name: dataset.name,
      id: dataset.id,
      rowCount: actualRowCount,
      rowCountExpected: expectedRowCount,
      columnCount: actualColumnCount,
      columns: parsedDataset ? parsedDataset.columns : [],
      provenance: clone(dataset.provenance ?? null)
    };
    const normalizedMission = clone(mission);
    if (Number.isInteger(actualRowCount) && Array.isArray(normalizedMission.scope)) {
      normalizedMission.scope = normalizedMission.scope.map((line) => typeof line === 'string'
        ? line.replace(/N=\d+/g, `N=${actualRowCount}`)
        : line);
    }
    this.#initialMission = normalizedMission;
    this.#mission = clone(normalizedMission);
    this.#provenance = provenance ? clone(provenance) : null;
    this.#inputHashes = { ...inputHashes };
    this.#extraLimitations = [...extraLimitations];
    if (expectedRowCount !== null && Number.isInteger(actualRowCount) && expectedRowCount !== actualRowCount) {
      const expectedPattern = new RegExp(`N=${expectedRowCount}(?!\\d)`);
      this.#extraLimitations = this.#extraLimitations.filter((lim) => typeof lim !== 'string' || !expectedPattern.test(lim));
      this.#extraLimitations.push(`本次运行时数据集副本行数 N=${actualRowCount} 与来源清单登记行数（${expectedRowCount} 行）不一致；统计按实际数据重新计算，来源清单仅描述原始数据。`);
    }
    this.#clock = clock;
    this.#runId = runId;
    this.#catalogEvidenceCards = clone(evidenceCards ?? []);

    this.#session = new SessionLog({ clock });
    this.#checkpointStore = new CheckpointStore({ clock });
    this.#workspace = new Workspace({ session: this.#session, clock, draftWriters: ['synthesizer'] });
    this.#guard = new RuntimeGuard(guardConfig);
    this.#steps = new StepStateMachine();
    for (const step of WORKFLOW_STEPS) this.#steps.addStep(step.id, 'pending');

    // 登记外部引用：数据集 + 证据卡 + gate
    if (dataset.id) this.#workspace.registerExternalId(dataset.id);
    if (dataset.name && dataset.name !== dataset.id) this.#workspace.registerExternalId(dataset.name);
    for (const card of this.#catalogEvidenceCards) this.#workspace.registerExternalId(card.id);
    this.#workspace.registerExternalId('gate-01');

    this.#gateManager = new GateManager({ gateId: 'gate-01', clock });
    this.#assembler = new ContextAssembler({
      workspace: this.#workspace,
      evidenceCards: this.#catalogEvidenceCards,
      session: this.#session
    });
    const toolset = createBuiltInToolset({
      workspace: this.#workspace,
      getEvidenceCards: () => (this.#evidenceCards.length > 0 ? this.#evidenceCards : this.#catalogEvidenceCards),
      datasets: new Map([[dataset.name, dataset], ...(dataset.id && dataset.id !== dataset.name ? [[dataset.id, dataset]] : [])])
    });
    this.#tools = new ToolRegistry({
      session: this.#session,
      guard: this.#guard,
      roles: toolset.roles
    });
    for (const spec of toolset.specs) this.#tools.register(spec);
    this.#tools.selfCheck();
  }

  // ---- 只读访问器 ----

  get runId() { return this.#runId; }
  get status() { return this.#status; }
  get currentPhase() { return this.#currentPhase; }
  get session() { return this.#session; }
  get workspace() { return this.#workspace; }
  get checkpointStore() { return this.#checkpointStore; }
  get tools() { return this.#tools; }
  get steps() { return this.#steps; }
  get gateManager() { return this.#gateManager; }
  get evidenceCards() { return this.#currentEvidenceCards(); }
  get claims() { return clone(this.#claims) ?? []; }
  get findings() { return clone(this.#findings) ?? []; }
  get decisions() { return clone(this.#decisions) ?? []; }
  get contextRefs() { return clone(this.#contextRefs) ?? []; }

  #currentEvidenceCards() {
    return this.#evidenceCards.length > 0 ? this.#evidenceCards : this.#catalogEvidenceCards;
  }

  #artifactIds(...logicalKeys) {
    const ids = [];
    for (const key of logicalKeys) {
      const latest = this.#workspace.latest(key);
      if (latest) ids.push(latest.id);
    }
    return ids;
  }

  #selectedEvidenceIds() {
    return this.#currentEvidenceCards().map((c) => c.id);
  }

  #createCheckpoint() {
    const completedStepIds = WORKFLOW_STEPS.map((s) => s.id).filter((id) => this.#steps.statusOf(id) === 'done');
    return this.#checkpointStore.create({
      runId: this.#runId,
      session: this.#session,
      workspace: this.#workspace,
      completedStepIds
    });
  }

  #failStep(stepDef, err, { appendRunFinished = true } = {}) {
    const code = err?.code ?? 'STEP_FAILED';
    const message = err?.message ?? String(err);
    const current = this.#steps.statusOf(stepDef.id);
    const errorPayload = { error: { code, message } };
    if (current !== 'failed') {
      if (current === 'pending') this.#steps.transition(stepDef.id, 'ready');
      if (this.#steps.statusOf(stepDef.id) === 'ready') {
        this.#steps.transition(stepDef.id, 'failed', { session: this.#session, actor: 'conductor', eventPayload: errorPayload });
      } else if (this.#steps.statusOf(stepDef.id) === 'running') {
        this.#steps.transition(stepDef.id, 'failed', { session: this.#session, actor: 'conductor', eventPayload: errorPayload });
      } else if (this.#steps.statusOf(stepDef.id) === 'waiting_human') {
        this.#steps.transition(stepDef.id, 'failed', { session: this.#session, actor: 'conductor', eventPayload: errorPayload });
      }
    }
    this.#status = 'failed';
    this.#error = { stepId: stepDef.id, code, message };
    this.#mission = { ...this.#mission, status: 'failed' };
    if (appendRunFinished) {
      this.#session.append({
        type: 'run_finished',
        actor: 'system',
        trust: 'system',
        refs: [],
        payload: { runId: this.#runId, status: 'failed', engineVersion: ENGINE_VERSION, error: this.#error }
      });
    }
    return false;
  }

  // ---- 上下文装配 ----

  #assemble({ roleId, artifactIds = [], evidenceIds = [], eventSeqs = [], task = null }) {
    const context = this.#assembler.assemble({ roleId, artifactIds, evidenceIds, eventSeqs, task });
    this.#contextRefs.push(clone(context.contextRefs));
    return context;
  }

  #baseEventSeqs(currentSeq) {
    const seqs = [];
    if (this.#runStartedSeq !== null) seqs.push(this.#runStartedSeq);
    if (Number.isInteger(currentSeq) && !seqs.includes(currentSeq)) seqs.push(currentSeq);
    return seqs;
  }

  #currentStepStartedSeq(stepId) {
    const events = this.#session.events;
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      if (e.type === 'step_started' && e.stepId === stepId) return e.seq;
    }
    return null;
  }

  #verificationReports() {
    const session = verifySession({
      sessionEvents: this.#session.events,
      workspace: this.#workspace,
      evidenceCards: this.#currentEvidenceCards(),
      claims: this.#claims,
      findings: this.#findings,
      decisions: this.#decisions,
      extraIds: [this.#dataset.id, this.#dataset.name, 'gate-01'].filter(Boolean)
    });
    const claims = verifyClaims({
      claims: this.#claims,
      evidenceCards: this.#currentEvidenceCards(),
      artifacts: this.#workspace.list(),
      findings: this.#findings,
      decisions: this.#decisions
    });
    const provenance = verifyProvenance({
      evidenceCards: this.#currentEvidenceCards(),
      provenance: this.#provenance
    });
    const analysis = verifyAnalysisArtifacts({ artifacts: this.#workspace.list() });
    const gate = this.#gateManager.canFinalize();
    return { session, claims, provenance, analysis, gate };
  }

  /**
   * 实际执行一次同环境确定性回放探针（同一输入/选项/人工决定），比较至 FINALIZE 前状态。
   * 探针禁用嵌套回放校验，避免递归；返回值仅含确定性计数与差异，不含时间戳。
   */
  #computeReplayStatus() {
    const originalSnap = this.snapshot();
    const cutoffSeq = originalSnap.session.length;
    try {
      const probe = new ResearchRuntime({
        mission: clone(this.#initialMission),
        dataset: this.#dataset,
        evidenceCards: clone(this.#catalogEvidenceCards),
        evidenceSource: this.#options.evidenceSource,
        inputHashes: { ...this.#inputHashes },
        provenance: clone(this.#provenance),
        extraLimitations: [...this.#extraLimitations],
        clock: this.#clock,
        guardConfig: clone(this.#guardConfig),
        runId: this.#runId,
        scoutQuery: this.#options.scoutQuery,
        scoutLimit: this.#options.scoutLimit,
        enableReplayVerification: false
      });
      const atGate = probe.run();
      if (atGate.status !== 'waiting_human') {
        return {
          status: 'inconsistent',
          mode: 'same_environment',
          comparedThrough: 'pre_finalize',
          differences: [{ path: 'status', left: 'waiting_human', right: atGate.status }],
          note: '回放探针未进入 HUMAN_GATE'
        };
      }
      const decisions = clone(this.#decisions).map(sanitizeDecision);
      for (const decision of decisions) probe.applyGateDecisions([decision]);
      const probeSnap = probe.snapshot();
      if (probeSnap.session.length < cutoffSeq) {
        return {
          status: 'inconsistent',
          mode: 'same_environment',
          comparedThrough: 'pre_finalize',
          differences: [{ path: 'session.length', left: cutoffSeq, right: probeSnap.session.length }],
          note: '回放探针事件数少于当前运行'
        };
      }
      const allowedIds = new Set();
      for (const event of probeSnap.session) {
        if (event.seq <= cutoffSeq && event.type === 'artifact_created' && typeof event.payload?.artifactId === 'string') {
          allowedIds.add(event.payload.artifactId);
        }
      }
      const truncatedSession = probeSnap.session.filter((e) => e.seq <= cutoffSeq);
      const truncated = {
        ...probeSnap,
        artifacts: probeSnap.artifacts.filter((a) => allowedIds.has(a.id)),
        session: truncatedSession,
        events: truncatedSession
      };
      const comparison = compareRuns(originalSnap, truncated, { ignoreCheckpoints: true });
      return {
        status: comparison.consistent ? 'consistent' : 'inconsistent',
        mode: 'same_environment',
        comparedThrough: 'pre_finalize',
        comparedArtifacts: originalSnap.artifacts.length,
        comparedEvents: cutoffSeq,
        comparedClaims: originalSnap.claims.length,
        comparedFindings: originalSnap.findings.length,
        comparedDecisions: originalSnap.decisions.length,
        checkpointsIgnored: true,
        differences: comparison.differences.slice(0, 10),
        note: '同环境确定性回放（比较至 FINALIZE 前：artifacts/session/claims/findings/decisions；未比较 checkpoint；未做跨环境/模型调用回放）'
      };
    } catch (err) {
      return {
        status: 'failed',
        mode: 'same_environment',
        comparedThrough: 'pre_finalize',
        differences: [{ path: 'error', left: null, right: err?.message ?? String(err) }],
        note: '回放探针执行失败'
      };
    }
  }

  // ---- Agent 执行（仅通过 ContextAssembler + ToolRegistry） ----

  #runPhaseExecutor(stepDef) {
    const dataset = this.#dataset;
    const selectedEvidenceIds = this.#selectedEvidenceIds();
    const currentSeq = this.#currentStepStartedSeq(stepDef.id);
    const baseEvents = this.#baseEventSeqs(currentSeq);

    if (stepDef.id === 'frame') {
      const context = this.#assemble({
        roleId: 'conductor',
        artifactIds: [],
        evidenceIds: [],
        eventSeqs: baseEvents,
        task: {
          mission: this.#initialMission,
          phases: [...PHASES],
          datasetMeta: clone(this.#datasetMeta),
          datasetName: dataset.name,
          datasetRefId: dataset.id ?? dataset.name,
          evidenceSource: this.#options.evidenceSource,
          evidenceCardCount: this.#catalogEvidenceCards.length
        }
      });
      const result = runFrameAgent({ context, tools: this.#tools });
      return { context, result };
    }

    if (stepDef.id === 'scout') {
      const context = this.#assemble({
        roleId: 'scout',
        artifactIds: this.#artifactIds('art-mission-brief'),
        evidenceIds: this.#catalogEvidenceCards.map((c) => c.id),
        eventSeqs: baseEvents,
        task: { query: this.#options.scoutQuery, limit: this.#options.scoutLimit }
      });
      const result = runScoutAgent({ context, tools: this.#tools });
      return { context, result };
    }

    if (stepDef.id === 'design') {
      const context = this.#assemble({
        roleId: 'methodologist',
        artifactIds: this.#artifactIds('art-mission-brief', 'art-evidence-set'),
        evidenceIds: selectedEvidenceIds,
        eventSeqs: baseEvents,
        task: {}
      });
      const result = runMethodologistAgent({ context, tools: this.#tools });
      return { context, result };
    }

    if (stepDef.id === 'analyze') {
      const context = this.#assemble({
        roleId: 'analyst',
        artifactIds: this.#artifactIds('art-mission-brief', 'art-protocol'),
        evidenceIds: [],
        eventSeqs: baseEvents,
        task: {
          datasetName: dataset.name,
          datasetRefId: dataset.id ?? dataset.name,
          provenance: clone(this.#provenance)
        }
      });
      const result = runAnalystAgent({ context, tools: this.#tools });
      return { context, result };
    }

    if (stepDef.id === 'draft') {
      const context = this.#assemble({
        roleId: 'synthesizer',
        artifactIds: this.#artifactIds('art-mission-brief', 'art-evidence-set', 'art-protocol', 'art-dataset-profile', 'art-analysis'),
        evidenceIds: selectedEvidenceIds,
        eventSeqs: baseEvents,
        task: {}
      });
      const result = runSynthesizerAgent({ context, tools: this.#tools });
      return { context, result };
    }

    if (stepDef.id === 'review') {
      const context = this.#assemble({
        roleId: 'reviewer',
        artifactIds: this.#artifactIds('art-evidence-set', 'art-protocol', 'art-analysis', 'art-claim-ledger', 'art-draft'),
        evidenceIds: selectedEvidenceIds,
        eventSeqs: baseEvents,
        task: {}
      });
      const result = runReviewerAgent({ context, tools: this.#tools });
      return { context, result };
    }

    if (stepDef.id === 'finalize') {
      const verification = this.#verificationReports();
      const replayStatus = this.#enableReplayVerification
        ? this.#computeReplayStatus()
        : {
          status: 'not_checked',
          mode: 'nested_replay_probe',
          note: '内部回放探针运行不重复执行回放校验'
        };
      const context = this.#assemble({
        roleId: 'conductor',
        artifactIds: this.#artifactIds(
          'art-mission-brief',
          'art-evidence-set',
          'art-protocol',
          'art-dataset-profile',
          'art-analysis',
          'art-claim-ledger',
          'art-draft',
          'art-review'
        ),
        evidenceIds: selectedEvidenceIds,
        eventSeqs: baseEvents,
        task: {
          phases: [...PHASES],
          engineVersion: ENGINE_VERSION,
          decisions: clone(this.#decisions),
          findings: clone(this.#findings),
          provenance: clone(this.#provenance),
          extraLimitations: clone(this.#extraLimitations),
          datasetRefId: dataset.id ?? dataset.name,
          verification: {
            session: verification.session,
            claims: verification.claims,
            provenance: verification.provenance,
            analysis: verification.analysis,
            replay: replayStatus
          }
        }
      });
      const result = runFinalizeAgent({ context, tools: this.#tools });
      return { context, result };
    }

    throw new RuntimeError('UNKNOWN_STEP', `未知步骤：${stepDef.id}`);
  }

  #afterStep(stepDef, execution) {
    this.#currentPhase = stepDef.phase ?? this.#currentPhase;
    if (stepDef.id === 'scout') {
      const cards = execution.result.cards ?? [];
      this.#evidenceCards = clone(cards);
      if (cards.length > 0) {
        this.#assembler.setEvidenceCards([...this.#catalogEvidenceCards]);
      }
    }
    if (stepDef.id === 'draft') {
      const ledger = this.#workspace.latest('art-claim-ledger');
      this.#claims = clone(ledger?.payload?.claims ?? []);
    }
    if (stepDef.id === 'review') {
      const review = this.#workspace.latest('art-review');
      const findings = clone(review?.payload?.findings ?? []);
      this.#findings = findings;
      this.#gateManager.loadFindings(findings);
      for (const finding of findings) {
        const refs = [finding.id, review.id];
        if (finding.claimId) refs.push(finding.claimId);
        this.#session.append({
          type: 'finding_created',
          actor: 'reviewer',
          trust: 'system',
          stepId: 'review',
          refs,
          payload: {
            findingId: finding.id,
            claimId: finding.claimId ?? null,
            severity: finding.severity,
            category: finding.category,
            reviewArtifactId: review.id,
            status: finding.status
          }
        });
      }
    }
  }

  #executePhaseStep(stepDef) {
    try {
      this.#guard.beginTurn();
    } catch (err) {
      return this.#failStep(stepDef, err);
    }
    const current = this.#steps.statusOf(stepDef.id);
    if (current === 'pending') this.#steps.transition(stepDef.id, 'ready');
    let firstAttempt = true;
    while (true) {
      try {
        this.#guard.beginStepAttempt(stepDef.id);
      } catch (err) {
        return this.#failStep(stepDef, err);
      }
      if (firstAttempt) {
        this.#steps.transition(stepDef.id, 'running', { session: this.#session, actor: 'conductor' });
        firstAttempt = false;
      }
      try {
        const execution = this.#runPhaseExecutor(stepDef);
        this.#steps.transition(stepDef.id, 'done', {
          session: this.#session,
          actor: 'conductor',
          eventPayload: { contextRefs: execution.context.contextRefs }
        });
        this.#afterStep(stepDef, execution);
        this.#createCheckpoint();
        return true;
      } catch (err) {
        const nonRetryable = err && (err.code === 'TOOL_BUDGET_EXCEEDED' || err.code === 'TURN_BUDGET_EXCEEDED');
        if (!nonRetryable && this.#guard.canRetryStep(stepDef.id)) {
          continue;
        }
        return this.#failStep(stepDef, err);
      }
    }
  }

  #enterGate() {
    const gateDef = WORKFLOW_STEPS.find((s) => s.id === 'human_gate');
    if (this.#steps.statusOf(gateDef.id) === 'pending') this.#steps.transition(gateDef.id, 'ready');
    this.#steps.transition(gateDef.id, 'running', { session: this.#session, actor: 'conductor' });
    const openBlockers = this.#gateManager.pendingBlockers().map((f) => f.id);
    this.#steps.transition(gateDef.id, 'waiting_human', {
      session: this.#session,
      actor: 'conductor',
      refs: ['gate-01'],
      eventPayload: {
        gateId: 'gate-01',
        waitState: 'HUMAN_GATE',
        openBlockers
      }
    });
    this.#status = 'waiting_human';
    this.#gateWaitState = 'HUMAN_GATE';
    this.#mission = { ...this.#mission, status: 'waiting_human' };
    this.#createCheckpoint();
  }

  // ---- 公共 API ----

  #startRun() {
    this.#runStarted = true;
    this.#status = 'running';
    this.#mission = { ...this.#mission, status: 'running' };
    const startEvent = this.#session.append({
      type: 'run_started',
      actor: 'system',
      trust: 'system',
      refs: [],
      payload: {
        runId: this.#runId,
        missionId: this.#mission.id,
        mode: this.#mission.mode,
        engineVersion: ENGINE_VERSION,
        phases: [...PHASES],
        workflowSteps: WORKFLOW_STEPS.map((s) => ({ id: s.id, phase: s.phase, kind: s.kind }))
      }
    });
    this.#runStartedSeq = startEvent.seq;
  }

  run() {
    if (this.#runStarted) throw new RuntimeError('ALREADY_RUN', '该 Runtime 已经启动，不能重复 run()');
    this.#startRun();

    for (const stepDef of WORKFLOW_STEPS) {
      if (stepDef.kind === 'gate') break;
      if (!this.#executePhaseStep(stepDef)) return this.snapshot();
    }
    this.#enterGate();
    return this.snapshot();
  }

  /**
   * 步进执行（供工作台驱动运行/暂停/单步）：每次调用启动或推进一个阶段；
   * 前 6 个阶段完成后进入 HUMAN_GATE 等待状态。事件顺序与 run() 完全一致。
   * 状态已到 waiting_human/done/failed 时为只读空操作。
   */
  runNextStep() {
    if (!this.#runStarted) this.#startRun();
    if (this.#status !== 'running') return this.snapshot();
    const nextPhase = WORKFLOW_STEPS.find(
      (s) => s.kind === 'phase' && s.id !== 'finalize' && this.#steps.statusOf(s.id) === 'pending'
    );
    if (nextPhase) {
      this.#executePhaseStep(nextPhase);
      return this.snapshot();
    }
    if (this.#steps.statusOf('human_gate') === 'pending') {
      this.#enterGate();
      return this.snapshot();
    }
    return this.snapshot();
  }

  #expandDecisions(rawDecisions) {
    const list = Array.isArray(rawDecisions) ? rawDecisions : [rawDecisions];
    if (list.length === 0) throw new GateError('INVALID_DECISION', '至少需要一条 GateDecision');
    const expanded = [];
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') throw new GateError('INVALID_DECISION', 'GateDecision 必须是对象');
      const normalizedRaw = { gateId: 'gate-01', ...raw };
      if (normalizedRaw.findingId === undefined && normalizedRaw.action !== 'request_more') {
        const blockers = this.#gateManager.pendingBlockers();
        if (blockers.length === 0) {
          throw new GateError('NO_OPEN_BLOCKER', `动作 ${normalizedRaw.action} 没有可处理的 open blocker`);
        }
        for (const blocker of blockers) {
          expanded.push({ ...normalizedRaw, findingId: blocker.id });
        }
      } else {
        expanded.push(normalizedRaw);
      }
    }
    return expanded;
  }

  #applyRevisionAgents({ needSynthesizerRevision }) {
    const gateRefs = [];
    const selectedEvidenceIds = this.#selectedEvidenceIds();
    const currentSeqForGate = this.#currentStepStartedSeq('human_gate');
    const baseEvents = this.#baseEventSeqs(currentSeqForGate);

    if (needSynthesizerRevision) {
      const context = this.#assemble({
        roleId: 'synthesizer',
        artifactIds: this.#artifactIds(
          'art-mission-brief',
          'art-evidence-set',
          'art-protocol',
          'art-dataset-profile',
          'art-analysis',
          'art-claim-ledger',
          'art-draft',
          'art-review'
        ),
        evidenceIds: selectedEvidenceIds,
        eventSeqs: baseEvents,
        task: {
          decisions: clone(this.#decisions),
          findings: clone(this.#findings)
        }
      });
      const result = runSynthesizerRevision({ context, tools: this.#tools });
      gateRefs.push(clone(context.contextRefs));
      const ledger = this.#workspace.latest('art-claim-ledger');
      this.#claims = clone(ledger?.payload?.claims ?? []);
      if (!result.changed) {
        // 没有可修订主张时仍保证 claims 已同步
      }
    }

    const reviewContext = this.#assemble({
      roleId: 'reviewer',
      artifactIds: this.#artifactIds(
        'art-evidence-set',
        'art-protocol',
        'art-analysis',
        'art-claim-ledger',
        'art-draft',
        'art-review'
      ),
      evidenceIds: selectedEvidenceIds,
      eventSeqs: baseEvents,
      task: {
        decisions: clone(this.#decisions),
        findings: clone(this.#findings)
      }
    });
    const reviewResult = runReviewerRevision({ context: reviewContext, tools: this.#tools });
    gateRefs.push(clone(reviewContext.contextRefs));
    this.#findings = clone(reviewResult.findings ?? this.#findings);
    return gateRefs;
  }

  applyGateDecisions(rawDecisions) {
    if (this.#status !== 'waiting_human' || this.#steps.statusOf('human_gate') !== 'waiting_human') {
      throw new RuntimeError('INVALID_STATE', `当前状态不可处理人工闸门决定（status=${this.#status}）`);
    }
    const expanded = this.#expandDecisions(rawDecisions);
    // 原子校验；失败抛 GateError 且不改变任何状态/不写事件
    const applied = this.#gateManager.decideAll(expanded);
    const newDecisions = applied.map((d) => clone(d));
    this.#decisions.push(...newDecisions);
    this.#findings = clone(this.#gateManager.getFindings());

    const reviewArtifact = this.#workspace.latest('art-review');
    const draftArtifact = this.#workspace.latest('art-draft');
    const findingById = new Map(this.#findings.map((f) => [f.id, f]));
    for (const decision of newDecisions) {
      const refs = ['gate-01'];
      if (decision.findingId) refs.push(decision.findingId);
      if (reviewArtifact) refs.push(reviewArtifact.id);
      if (draftArtifact) refs.push(draftArtifact.id);
      const statusAfter = decision.findingId ? findingById.get(decision.findingId)?.status ?? null : null;
      this.#session.append({
        type: 'gate_decided',
        actor: decision.actor,
        trust: 'system',
        refs,
        payload: {
          gateId: decision.gateId,
          findingId: decision.findingId ?? null,
          action: decision.action,
          reason: decision.reason,
          actor: decision.actor,
          statusAfter,
          decision: sanitizeDecision(decision)
        }
      });
    }

    const remainingBlockers = this.#gateManager.pendingBlockers();
    if (remainingBlockers.length > 0) {
      // request_more 或仍有 open blocker：保持 HUMAN_GATE，不进入 FINALIZE
      this.#createCheckpoint();
      return this.snapshot();
    }

    // 所有 blocker 已清：离开 HUMAN_GATE，应用修订并进入 FINALIZE
    this.#steps.transition('human_gate', 'running', { session: this.#session, actor: 'conductor' });
    const needSynthesizerRevision = this.#decisions.some((d) => d.action === 'accept_fix' || d.action === 'edit');
    const gateRefs = this.#applyRevisionAgents({ needSynthesizerRevision });
    this.#steps.transition('human_gate', 'done', {
      session: this.#session,
      actor: 'conductor',
      eventPayload: { contextRefs: gateRefs.length === 1 ? gateRefs[0] : gateRefs }
    });
    this.#gateWaitState = null;
    this.#createCheckpoint();

    const finalizeDef = WORKFLOW_STEPS.find((s) => s.id === 'finalize');
    if (!this.#executePhaseStep(finalizeDef)) return this.snapshot();

    this.#status = 'done';
    this.#currentPhase = 'FINALIZE';
    this.#mission = { ...this.#mission, status: 'done' };
    this.#session.append({
      type: 'run_finished',
      actor: 'system',
      trust: 'system',
      refs: [],
      payload: {
        runId: this.#runId,
        status: 'done',
        engineVersion: ENGINE_VERSION,
        artifactCount: this.#workspace.size,
        findings: {
          total: this.#findings.length,
          resolved: this.#findings.filter((f) => f.status === 'resolved').length,
          overridden: this.#findings.filter((f) => f.status === 'overridden').length
        },
        decisions: this.#decisions.length
      }
    });
    this.#createCheckpoint();
    return this.snapshot();
  }

  #combinedLimitations() {
    const limits = [];
    const push = (text) => {
      if (typeof text === 'string' && text.trim() !== '' && !limits.includes(text)) limits.push(text);
    };
    const protocol = this.#workspace.latest('art-protocol');
    const analysis = this.#workspace.latest('art-analysis');
    for (const lim of protocol?.payload?.limitations ?? []) push(lim);
    for (const lim of analysis?.payload?.limitations ?? []) push(lim);
    for (const lim of this.#extraLimitations) push(lim);
    push('相关不等于因果：全部统计结果来自观察性数据。');
    push('演示任务证据与数据来源均带类别与哈希；演示语料不代表真实文献。');
    const meta = this.#datasetMeta;
    const mismatchRows = meta && Number.isInteger(meta.rowCount) && Number.isInteger(meta.rowCountExpected) && meta.rowCount !== meta.rowCountExpected;
    for (const card of this.#currentEvidenceCards()) {
      if (card.category !== 'real_public') {
        push(`证据卡 ${card.id} 类别为 ${card.category}（非真实公开文献/数据），仅用于演示机制。`);
      }
      if (card.limitations) {
        if (mismatchRows && typeof card.limitations === 'string' && new RegExp(`N=${meta.rowCountExpected}(?!\\d)`).test(card.limitations)) continue;
        push(card.limitations);
      }
    }
    return dedupeLimitations(limits);
  }

  snapshot() {
    const workflowSteps = WORKFLOW_STEPS.map((step) => {
      const out = {
        id: step.id,
        phase: step.phase,
        role: step.role,
        kind: step.kind,
        status: this.#steps.statusOf(step.id)
      };
      if (step.gateId) out.gateId = step.gateId;
      if (step.waitState) out.waitState = step.waitState;
      return out;
    });
    const snap = {
      runId: this.#runId,
      engineVersion: ENGINE_VERSION,
      status: this.#status,
      currentPhase: this.#currentPhase,
      mission: clone(this.#mission),
      phases: [...PHASES],
      workflowSteps,
      artifacts: this.#workspace.list(),
      evidenceCards: this.#currentEvidenceCards(),
      claims: clone(this.#claims) ?? [],
      findings: clone(this.#findings) ?? [],
      decisions: clone(this.#decisions) ?? [],
      checkpoints: this.#checkpointStore.list(),
      contextRefs: clone(this.#contextRefs) ?? [],
      session: this.#session.events,
      events: this.#session.events,
      provenance: clone(this.#provenance),
      inputHashes: { ...this.#inputHashes },
      limitations: this.#combinedLimitations()
    };
    if (this.#gateWaitState) snap.gateWaitState = this.#gateWaitState;
    if (this.#status === 'waiting_human') snap.finalizeBlocked = true;
    if (this.#error) snap.error = clone(this.#error);
    return snap;
  }

  verify() {
    const { session, claims, provenance, gate } = this.#verificationReports();
    return { session, claims, provenance, gate };
  }

  exportRun() {
    if (this.#status !== 'done') {
      throw new ExportError('NOT_DONE', `运行尚未完成（status=${this.#status}），不得导出 final dossier`);
    }
    return exportRunBundle({
      mission: this.#mission,
      sessionEvents: this.#session.events,
      checkpoints: this.#checkpointStore.list(),
      workspace: this.#workspace,
      evidenceCards: this.#currentEvidenceCards(),
      claims: this.#claims,
      findings: this.#findings,
      decisions: this.#decisions,
      inputHashes: this.#inputHashes,
      limitations: this.#combinedLimitations(),
      engineVersion: ENGINE_VERSION,
      provenance: this.#provenance,
      extraIds: [this.#dataset.id, this.#dataset.name, 'gate-01'].filter(Boolean)
    });
  }
}
