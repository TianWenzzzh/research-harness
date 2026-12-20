// 单次云端运行作业：检索预算→三源检索→离线降级/证据不足→模型建议→Runtime 7 阶段→等待人工。
import { loadBuiltInDemoInputs } from '../../src/harness/demo-inputs.js';
import { buildAdvisoryMessages, processAdvisory } from '../adapters/llm/advisory.js';
import {
  utcDayStartIso,
  initialSteps,
  mapRuntimeStatus,
  buildCloudInputs,
  createCloudRuntime,
  syncRuntimeToStore,
  runRuntimeStepwise,
  computeReplayCheck,
  buildPersistedRunSnapshot,
  relabelOfflineDemoCards
} from '../harness/cloud_runner.js';

function pushUnique(list, ...items) {
  for (const item of items) {
    if (typeof item === 'string' && item !== '' && !list.includes(item)) list.push(item);
  }
}

export function createRunJob({
  root,
  config,
  store,
  fileStore,
  hub,
  metrics,
  logger = null,
  retrievalService,
  llmAdapter,
  now = () => Date.now(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  redactor = null,
  registerRuntime = () => {}
}) {
  const iso = () => new Date(now()).toISOString();

  async function markFailed(runId, { code, message, degradeReasons = [], gaps = [], retrieval = null, mode = null, evidenceSource = null, extra = {} }) {
    const error = { code, message: redactor ? redactor.redactString(message) : message };
    const at = iso();
    store.updateRun(runId, {
      status: 'failed',
      phase: null,
      mode,
      evidenceSource,
      degraded: true,
      degradeReasons,
      gaps,
      retrieval,
      error,
      completedAt: at,
      updatedAt: at,
      ...extra
    });
    hub.publish(runId, 'degradation', { reasons: degradeReasons, gaps });
    hub.publish(runId, 'status', { runId, status: 'failed', phase: null, degraded: true, degradeReasons, steps: store.getRunRow(runId)?.steps ?? initialSteps() });
    metrics.inc('runs_failed_total');
    metrics.inc('runs_degraded_total');
    hub.closeRun(runId, { runId, status: 'failed', completedAt: at });
  }

  async function execute({ runId }) {
    const row0 = store.getRunRow(runId);
    if (!row0 || row0.status !== 'queued') return;
    metrics.inc('runs_started_total');
    store.updateRun(runId, { status: 'running', phase: null, updatedAt: iso() });
    hub.publish(runId, 'status', {
      runId, status: 'running', phase: null, degraded: false, degradeReasons: [], steps: row0.steps ?? initialSteps(),
      message: '开始处理运行'
    });

    const degradeReasons = [];
    const gaps = [];
    let cards = [];
    let retrieval = null;
    let evidenceSource = 'cloud_retrieval';
    let mode = 'cloud_retrieval';
    const question = row0.question;
    const context = row0.context;

    // 1) 检索预算熔断
    const dayStart = utcDayStartIso(now());
    const retrievalUsed = store.sumUsageSince({ since: dayStart, kind: 'retrieval' });
    if (retrievalUsed.units >= config.retrieval.dailyBudget) {
      const reason = 'RETRIEVAL_BUDGET_EXCEEDED';
      pushUnique(degradeReasons, reason);
      const gap = { code: reason, message: '每日检索预算已耗尽，跳过上游检索' };
      gaps.push(gap);
      retrieval = {
        query: question,
        searchedAt: iso(),
        durationMs: 0,
        providers: (config.retrieval.providers ?? []).map((name) => ({ name, status: 'skipped', count: 0, cached: false, error: reason })),
        totalFound: 0,
        deduped: 0,
        returned: 0,
        degraded: true,
        degradeReasons: [reason],
        gaps: [gap]
      };
    } else {
      hub.publish(runId, 'status', {
        runId, status: 'running', phase: null, degraded: false, degradeReasons: [],
        steps: row0.steps ?? initialSteps(), message: '检索 OpenAlex / Crossref / arXiv 公开文献元数据'
      });
      const query = `${question}${context ? ` ${context}` : ''}`.slice(0, 500);
      const result = await retrievalService.search({ query, limit: config.retrieval.maxResults });
      cards = result.cards;
      retrieval = result.retrieval;
      if (result.fetches > 0) {
        store.recordUsage({
          anonId: row0.anonId,
          runId,
          kind: 'retrieval',
          provider: 'multi',
          units: result.fetches,
          createdAt: iso()
        });
      }
      for (const gap of retrieval.gaps ?? []) gaps.push(gap);
      for (const reason of retrieval.degradeReasons ?? []) pushUnique(degradeReasons, reason);
      hub.publish(runId, 'retrieval', retrieval);
    }

    // 2) 全空/失败：离线降级或明确证据不足
    if (cards.length === 0) {
      const baseReason = (retrieval.degradeReasons ?? []).find((r) => ['RETRIEVAL_FAILED', 'RETRIEVAL_EMPTY', 'RETRIEVAL_BUDGET_EXCEEDED'].includes(r)) || 'RETRIEVAL_EMPTY';
      if (config.degradeToDemo) {
        const demo = loadBuiltInDemoInputs({ root });
        cards = relabelOfflineDemoCards(demo.evidenceCards);
        evidenceSource = 'offline_demo_fallback';
        mode = 'offline_demo';
        pushUnique(degradeReasons, baseReason, 'OFFLINE_DEMO_FALLBACK');
        const fallbackGap = {
          code: 'OFFLINE_DEMO_FALLBACK',
          message: '检索无可用结果，已降级为离线内置演示；内置演示证据卡（含 ev-001/ev-002/ev-003）已统一重标为 demo_corpus（演示语料），不代表真实文献，也不构成对所提问题的回答'
        };
        gaps.push(fallbackGap);
        retrieval = {
          ...(retrieval ?? {}),
          query: question,
          searchedAt: retrieval?.searchedAt ?? iso(),
          durationMs: retrieval?.durationMs ?? 0,
          providers: retrieval?.providers ?? [],
          totalFound: retrieval?.totalFound ?? 0,
          deduped: retrieval?.deduped ?? 0,
          returned: cards.length,
          degraded: true,
          fallback: true,
          degradeReasons: [...new Set(degradeReasons)],
          gaps: [...(retrieval?.gaps ?? []), fallbackGap]
        };
      } else {
        pushUnique(degradeReasons, baseReason);
        await markFailed(runId, {
          code: 'INSUFFICIENT_EVIDENCE',
          message: '检索无可用证据且已禁用离线演示降级；未生成证据卡或档案',
          degradeReasons,
          gaps,
          retrieval,
          mode: 'insufficient_evidence',
          evidenceSource: null
        });
        return;
      }
    }

    // 3) 模型建议（可选，untrusted；仅在真实检索路径调用）
    let llmSummary;
    if (evidenceSource === 'cloud_retrieval') {
      const messages = buildAdvisoryMessages({ question, context: context ?? '', evidenceCards: cards });
      const llmRes = await llmAdapter.complete({ runId, messages, purpose: 'advisory' });
      if (llmRes.ok) {
        const advisory = processAdvisory({ text: llmRes.text, evidenceCards: cards, model: llmRes.model });
        llmSummary = {
          configured: Boolean(llmAdapter.configured),
          status: llmRes.status,
          reason: null,
          errorCode: null,
          model: llmRes.model,
          cached: Boolean(llmRes.cached),
          attempts: llmRes.attempts || 0,
          tokens: { prompt: llmRes.usage?.promptTokens ?? 0, completion: llmRes.usage?.completionTokens ?? 0 },
          costUsd: llmRes.costUsd || 0,
          advisory
        };
        if (llmRes.callRowId) {
          store.updateLlmCall(llmRes.callRowId, {
            suggestion: advisory,
            validation: {
              suggestedClaims: advisory.suggestedClaims.length,
              rejectedSuggestions: advisory.rejectedSuggestions.length,
              unknownCitations: advisory.citations?.unknown ?? []
            }
          });
        }
      } else {
        const reason = llmRes.reason || 'LLM_ERROR';
        pushUnique(degradeReasons, reason);
        llmSummary = {
          configured: Boolean(llmAdapter.configured),
          status: 'degraded',
          reason,
          errorCode: llmRes.errorCode || reason,
          model: llmRes.model,
          cached: false,
          attempts: llmRes.attempts || 0,
          tokens: { prompt: llmRes.usage?.promptTokens ?? 0, completion: llmRes.usage?.completionTokens ?? 0 },
          costUsd: llmRes.costUsd || 0,
          advisory: null
        };
      }
      hub.publish(runId, 'llm', llmSummary);
    } else {
      llmSummary = {
        configured: Boolean(llmAdapter.configured),
        status: 'not_run',
        reason: 'OFFLINE_DEMO_FALLBACK',
        errorCode: 'OFFLINE_DEMO_FALLBACK',
        model: llmAdapter.model ?? null,
        cached: false,
        attempts: 0,
        tokens: { prompt: 0, completion: 0 },
        costUsd: 0,
        advisory: null
      };
      hub.publish(runId, 'llm', llmSummary);
    }

    let degraded = degradeReasons.length > 0 || Boolean(retrieval?.degraded);

    // 4) 组装云端输入 + Runtime（复用 7 阶段/证据卡/闸门/导出）
    const built = buildCloudInputs({
      root,
      evidenceCards: cards,
      question,
      context,
      runId,
      evidenceSource,
      retrieval,
      llmStatus: llmSummary.status
    });
    const clock = () => new Date(now()).toISOString();
    const runtime = createCloudRuntime({
      root,
      runId,
      mission: built.mission,
      provenance: built.provenance,
      inputHashes: built.inputHashes,
      extraLimitations: built.extraLimitations,
      evidenceSource: built.evidenceSource,
      evidenceCards: built.evidenceCards,
      scoutQuery: built.scoutQuery,
      scoutLimit: built.scoutLimit,
      guardConfig: built.guardConfig,
      clock
    });
    const storedConfig = {
      scoutQuery: built.scoutQuery,
      scoutLimit: built.scoutLimit,
      guardConfig: built.guardConfig,
      evidenceSource: built.evidenceSource,
      extraIds: built.extraIds
    };
    const runUpdates = {
      degraded,
      degradeReasons,
      gaps,
      retrieval,
      llm: llmSummary,
      mode,
      evidenceSource: built.evidenceSource,
      provenance: built.provenance,
      inputHashes: built.inputHashes,
      extraLimitations: built.extraLimitations,
      config: storedConfig
    };

    // 初始同步：证据卡/初始步骤入库
    const firstSync = syncRuntimeToStore({ runtime, runId, store, fileStore, hub });
    store.updateRun(runId, {
      ...runUpdates,
      status: 'running',
      phase: firstSync.snapshot.currentPhase ?? null,
      steps: firstSync.snapshot.workflowSteps,
      mission: firstSync.snapshot.mission,
      updatedAt: iso()
    });
    if (degraded) hub.publish(runId, 'degradation', { reasons: degradeReasons, gaps });

    // 5) 步进运行到 HUMAN_GATE
    const finalSnap = await runRuntimeStepwise({
      runtime,
      runId,
      store,
      fileStore,
      hub,
      metrics,
      stepDelayMs: config.queue.stepDelayMs,
      sleep,
      runUpdates,
      clock
    });
    const status = mapRuntimeStatus(finalSnap.status);

    if (status === 'failed') {
      const rawError = finalSnap.error ?? { code: 'RUN_FAILED', message: '运行失败' };
      const safeMessage = redactor ? redactor.redactString(String(rawError.message || '运行失败')) : String(rawError.message || '运行失败');
      const error = { code: rawError.code || 'RUN_FAILED', message: safeMessage };
      const at = iso();
      store.updateRun(runId, {
        ...runUpdates,
        status: 'failed',
        phase: finalSnap.currentPhase ?? null,
        steps: finalSnap.workflowSteps,
        mission: finalSnap.mission,
        error,
        updatedAt: at,
        completedAt: at
      });
      hub.publish(runId, 'status', {
        runId, status: 'failed', phase: finalSnap.currentPhase ?? null, degraded: true, degradeReasons,
        steps: finalSnap.workflowSteps
      });
      metrics.inc('runs_failed_total');
      metrics.inc('runs_degraded_total');
      hub.closeRun(runId, { runId, status: 'failed', completedAt: at });
      return;
    }

    if (status === 'done') {
      const at = iso();
      store.updateRun(runId, {
        ...runUpdates,
        status: 'done',
        phase: finalSnap.currentPhase ?? 'FINALIZE',
        steps: finalSnap.workflowSteps,
        mission: finalSnap.mission,
        updatedAt: at,
        completedAt: at
      });
      const persisted = buildPersistedRunSnapshot({ store, runId });
      const replay = computeReplayCheck({
        root,
        row: store.getRunRow(runId),
        evidenceCards: store.listEvidenceCards(runId),
        decisions: persisted.decisions,
        persisted,
        clock
      });
      store.updateRun(runId, { replay, updatedAt: iso() });
      metrics.inc('runs_completed_total');
      if (degraded) metrics.inc('runs_degraded_total');
      hub.publish(runId, 'status', {
        runId, status: 'done', phase: 'FINALIZE', degraded, degradeReasons, steps: finalSnap.workflowSteps
      });
      hub.closeRun(runId, { runId, status: 'done', completedAt: at });
      return;
    }

    // waiting_human：保持运行态在内存，SSE 保持连接等待人工决定
    store.updateRun(runId, {
      ...runUpdates,
      status: 'waiting_human',
      phase: finalSnap.currentPhase ?? null,
      steps: finalSnap.workflowSteps,
      mission: finalSnap.mission,
      degraded,
      degradeReasons,
      updatedAt: iso()
    });
    registerRuntime(runId, runtime);
    metrics.setGauge('runtime_cache_size', typeof registerRuntime.size === 'function' ? registerRuntime.size() : 0);
    if (degraded) metrics.inc('runs_degraded_total');
    hub.publish(runId, 'status', {
      runId,
      status: 'waiting_human',
      phase: finalSnap.currentPhase ?? null,
      degraded,
      degradeReasons,
      steps: finalSnap.workflowSteps,
      message: '已到达人工闸门（HUMAN_GATE），等待人工决定'
    });
  }

  return async function runJob(payload) {
    try {
      return await execute(payload);
    } catch (err) {
      const runId = payload?.runId;
      if (!runId) throw err;
      if (logger) logger.error({ runId, errorCode: err?.code || 'JOB_ERROR', error: redactor ? redactor.redactString(err?.message || String(err)) : String(err?.message || err) }, 'run job failed');
      try {
        const row = store.getRunRow(runId);
        if (row && row.status !== 'done' && row.status !== 'failed') {
          await markFailed(runId, {
            code: err?.code || 'INTERNAL_ERROR',
            message: '运行作业失败（已脱敏）；未生成伪成功结果',
            degradeReasons: [...new Set([...(row.degradeReasons ?? []), 'JOB_ERROR'])],
            gaps: row.gaps ?? [],
            retrieval: row.retrieval ?? null,
            mode: row.mode,
            evidenceSource: row.evidenceSource
          });
        }
      } catch (inner) {
        if (logger) logger.error({ runId, error: 'failed to mark run failed' }, inner?.message || '');
      }
    }
  };
}
