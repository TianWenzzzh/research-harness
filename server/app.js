// 云端 HTTP 应用：匿名会话、限流、运行/SSE/决定/导出、健康检查、内部指标、静态云端前端。
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig, publicLimits, publicHealthLimits, publicFeatures } from './config.js';
import { openDatabase, checkDatabase } from './db.js';
import { Store } from './store.js';
import { FileStore } from './files.js';
import { createMetrics, createLogger } from './metrics.js';
import { createRedactor } from './redact.js';
import { HttpError, mapExceptionToHttp, publicErrorMessage } from './errors.js';
import { createQuotaService, hashIp, clientIp } from './http/rate_limit.js';
import { createRetrievalService } from './adapters/retrieval/index.js';
import { createOpenAIAdapter } from './adapters/llm/openai.js';
import { createRouter } from './http/router.js';
import { SseHub } from './http/sse.js';
import { sendJson, sendError, sendHtml, sendMethodNotAllowed, parseCookies, buildAnonCookie } from './http/responses.js';
import { parseJsonBody, validateRunRequest, validateDecisionsRequest, validateExportBody } from './http/validate.js';
import { JobQueue } from './jobs/queue.js';
import { createRunJob } from './jobs/run_job.js';
import { newRunId, newAnonId, randomHex, timingSafeEqualText } from './hash.js';
import {
  initialSteps,
  mapRuntimeStatus,
  buildRunSnapshot,
  buildPersistedRunSnapshot,
  rebuildRuntimeAtWaitingState,
  computeReplayCheck,
  syncRuntimeToStore,
  exportCloudRun
} from './harness/cloud_runner.js';

export const CLOUD_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const ANON_RE = /^[a-f0-9]{32}$/;

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function createCloudApp(options = {}) {
  const env = options.env || process.env;
  const config = options.config || loadConfig(env, {
    root: options.root,
    dataDir: options.dataDir,
    ...(options.configOverrides || {})
  });
  const root = options.root || config.root;
  const now = options.now || (() => Date.now());
  const sleep = options.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const iso = () => new Date(now()).toISOString();

  const db = options.db || openDatabase({ dataDir: config.dataDir });
  const store = new Store({ db, now });
  const fileStore = new FileStore({ dataDir: config.dataDir, root });
  const redactor = createRedactor({
    secrets: [config.llm.key, config.metricsToken, config.retrieval.mailto].filter(Boolean)
  });
  const metrics = createMetrics({ now });
  const logger = options.logger || createLogger({
    stream: options.logStream || process.stdout,
    now,
    redactor,
    level: config.logLevel,
    base: { service: config.serviceName }
  });
  const hub = new SseHub({ heartbeatMs: config.sseHeartbeatMs, metrics, logger });
  const queue = new JobQueue({
    maxConcurrency: config.queue.maxConcurrent,
    maxQueue: config.queue.maxQueue,
    timeoutMs: config.queue.jobTimeoutMs,
    metrics,
    logger,
    now
  });
  const runtimeRegistry = new Map();
  const locks = new Set();
  const registerRuntime = (runId, runtime) => { runtimeRegistry.set(runId, runtime); };
  registerRuntime.size = () => runtimeRegistry.size;

  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const retrievalService = options.retrievalService || createRetrievalService({
    config,
    store,
    metrics,
    fetchImpl: options.retrievalFetchImpl || fetchImpl,
    now,
    adapters: options.retrievalAdapters || null
  });
  const llmAdapter = options.llmAdapter || createOpenAIAdapter({
    config,
    fetchImpl: options.llmFetchImpl || fetchImpl,
    store,
    metrics,
    now,
    sleep
  });
  const job = options.runJob || createRunJob({
    root,
    config,
    store,
    fileStore,
    hub,
    metrics,
    logger,
    retrievalService,
    llmAdapter,
    now,
    sleep,
    redactor,
    registerRuntime
  });
  const quota = createQuotaService({ store, config, now });

  function assertSameOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return;
    let originHost;
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new HttpError(403, 'CROSS_ORIGIN_FORBIDDEN', '跨源请求已拒绝');
    }
    const host = req.headers.host;
    if (!host || originHost.toLowerCase() !== String(host).toLowerCase()) {
      throw new HttpError(403, 'CROSS_ORIGIN_FORBIDDEN', '跨源请求已拒绝');
    }
  }

  function ensureAnon(req, res) {
    const cookies = parseCookies(req);
    let anonId = typeof cookies.sa_anon === 'string' && ANON_RE.test(cookies.sa_anon) ? cookies.sa_anon : null;
    let isNew = false;
    if (!anonId) {
      anonId = newAnonId();
      isNew = true;
    }
    store.ensureSession(anonId);
    if (isNew) res.setHeader('Set-Cookie', buildAnonCookie(anonId, { secure: config.cookieSecure }));
    return { anonId, isNew };
  }

  function getOwnedRun(req, runId) {
    const cookies = parseCookies(req);
    const anonId = typeof cookies.sa_anon === 'string' && ANON_RE.test(cookies.sa_anon) ? cookies.sa_anon : null;
    if (!anonId) throw new HttpError(404, 'NOT_FOUND', '运行不存在');
    const row = store.getRunRow(runId);
    if (!row || row.anonId !== anonId) throw new HttpError(404, 'NOT_FOUND', '运行不存在');
    return { row, anonId };
  }

  function getCloudHtml() {
    const htmlPath = join(root, 'release/study-agent-cloud.html');
    if (!existsSync(htmlPath)) {
      throw new HttpError(404, 'NOT_FOUND', '云端前端尚未构建，请运行 node scripts/build_cloud.mjs');
    }
    return readFileSync(htmlPath, 'utf8');
  }

  function getOfflineHtml() {
    const htmlPath = join(root, 'release/study-agent.html');
    if (!existsSync(htmlPath)) throw new HttpError(404, 'NOT_FOUND', '离线演示文件不存在');
    return readFileSync(htmlPath, 'utf8');
  }

  function snapshotFor(row, anonId) {
    const quotaSnap = quota.buildQuota(anonId);
    return buildRunSnapshot({ store, row, quota: quotaSnap });
  }

  function getRunState(runId, anonId) {
    const row = store.getRunRow(runId);
    return row ? snapshotFor(row, anonId) : null;
  }

  function handleJobReject(runId, err) {
    logger.error({ runId, errorCode: err?.code || 'JOB_REJECTED', error: redactor.redactString(err?.message || String(err)) }, 'run job rejected');
    const row = store.getRunRow(runId);
    if (!row || row.status === 'done' || row.status === 'failed') return;
    const at = iso();
    const code = err?.code || 'INTERNAL_ERROR';
    const reasons = [...new Set([...(row.degradeReasons ?? []), code])];
    const error = { code, message: redactor.redactString(err?.message || '运行任务未完成') };
    store.updateRun(runId, {
      status: 'failed',
      degraded: true,
      degradeReasons: reasons,
      error,
      completedAt: at,
      updatedAt: at
    });
    hub.publish(runId, 'degradation', { reasons, gaps: row.gaps ?? [] });
    hub.publish(runId, 'status', { runId, status: 'failed', phase: null, degraded: true, degradeReasons: reasons, steps: row.steps ?? [] });
    hub.closeRun(runId, { runId, status: 'failed', completedAt: at });
  }

  const router = createRouter();

  router.add('GET', '/', async (req, res) => {
    sendHtml(res, 200, getCloudHtml(), { requestId: res.getHeader('X-Request-Id'), csp: CLOUD_CSP });
  });
  router.add('GET', '/cloud', async (req, res) => {
    sendHtml(res, 200, getCloudHtml(), { requestId: res.getHeader('X-Request-Id'), csp: CLOUD_CSP });
  });
  router.add('GET', '/cloud/', async (req, res) => {
    sendHtml(res, 200, getCloudHtml(), { requestId: res.getHeader('X-Request-Id'), csp: CLOUD_CSP });
  });
  router.add('GET', '/study-agent-cloud.html', async (req, res) => {
    sendHtml(res, 200, getCloudHtml(), { requestId: res.getHeader('X-Request-Id'), csp: CLOUD_CSP });
  });
  // 云端入口的「打开离线演示」出口：只读返回离线单文件，不修改其字节/CSP/内容。
  router.add('GET', '/study-agent.html', async (req, res) => {
    sendHtml(res, 200, getOfflineHtml(), { requestId: res.getHeader('X-Request-Id'), headers: { 'Cache-Control': 'no-cache' } });
  });

  router.add('GET', '/api/healthz', async (req, res) => {
    const dbOk = checkDatabase(db);
    let storageOk = false;
    try { storageOk = fileStore.verifyStorage(); } catch { storageOk = false; }
    const ok = dbOk && storageOk;
    const payload = {
      ok,
      service: config.serviceName,
      version: config.version,
      time: iso(),
      uptimeSeconds: metrics.snapshot().uptimeSeconds,
      checks: { db: dbOk ? 'ok' : 'error', storage: storageOk ? 'ok' : 'error' },
      features: publicFeatures(config),
      limits: publicHealthLimits(config)
    };
    if (!ok) {
      payload.error = { code: 'SERVICE_UNAVAILABLE', message: '服务暂时不可用，请稍后重试' };
    }
    sendJson(res, ok ? 200 : 503, payload, { requestId: res.getHeader('X-Request-Id') });
  });

  router.add('GET', '/api/session', async (req, res) => {
    assertSameOrigin(req);
    const { anonId } = ensureAnon(req, res);
    sendJson(res, 200, {
      ok: true,
      anonymous: true,
      quota: quota.buildQuota(anonId),
      limits: publicLimits(config),
      features: publicFeatures(config)
    }, { requestId: res.getHeader('X-Request-Id') });
  });

  router.add('POST', '/api/runs', async (req, res) => {
    assertSameOrigin(req);
    const body = await parseJsonBody(req, { maxBytes: config.http.maxBodyBytes });
    const { question, context } = validateRunRequest(body, config);
    if (!queue.canAccept()) {
      metrics.inc('queue_rejected_total');
      throw new HttpError(503, 'QUEUE_FULL', '当前排队任务已满，请稍后重试', { headers: { 'Retry-After': '5' } });
    }
    const { anonId } = ensureAnon(req, res);
    const ipHash = hashIp(clientIp(req, config));
    let consumed;
    try {
      consumed = quota.consumeRunQuota({ anonId, ipHash });
    } catch (err) {
      if (err?.code === 'RATE_LIMITED') metrics.inc('rate_limited_total');
      if (err?.code === 'BUDGET_EXCEEDED') metrics.inc('budget_exceeded_total');
      throw err;
    }
    const runId = newRunId();
    store.createRun({
      id: runId,
      anonId,
      question,
      context,
      mode: 'cloud_retrieval',
      status: 'queued',
      steps: initialSteps()
    });
    metrics.inc('runs_created_total');
    logger.info({ requestId: res.getHeader('X-Request-Id'), runId, event: 'run_created' });
    queue.enqueue(() => job({ runId }), { runId }).catch((err) => handleJobReject(runId, err));
    sendJson(res, 202, {
      ok: true,
      runId,
      status: 'queued',
      eventsUrl: `/api/runs/${runId}/events`,
      degraded: false,
      quota: consumed.quota
    }, { requestId: res.getHeader('X-Request-Id') });
  });

  router.add('GET', '/api/runs/:id', async (req, res, { params }) => {
    assertSameOrigin(req);
    const { row, anonId } = getOwnedRun(req, params.id);
    const snapshot = snapshotFor(row, anonId);
    sendJson(res, 200, { ok: true, ...snapshot }, { requestId: res.getHeader('X-Request-Id') });
  });

  router.add('GET', '/api/runs/:id/events', async (req, res, { params }) => {
    assertSameOrigin(req);
    const { row, anonId } = getOwnedRun(req, params.id);
    const snapshot = { ok: true, ...snapshotFor(row, anonId) };
    const terminal = row.status === 'done' || row.status === 'failed'
      ? { runId: row.id, status: row.status, completedAt: row.completedAt }
      : null;
    hub.subscribe(row.id, req, res, { snapshot, terminal });
  });

  router.add('POST', '/api/runs/:id/decisions', async (req, res, { params }) => {
    assertSameOrigin(req);
    const runId = params.id;
    const body = await parseJsonBody(req, { maxBytes: config.http.maxBodyBytes });
    const decisions = validateDecisionsRequest(body, config);
    const { row, anonId } = getOwnedRun(req, runId);
    if (locks.has(runId)) throw new HttpError(409, 'RUN_BUSY', '该运行正在处理中，请稍后重试');
    locks.add(runId);
    try {
      const freshRow = store.getRunRow(runId);
      if (!freshRow || freshRow.anonId !== anonId) throw new HttpError(404, 'NOT_FOUND', '运行不存在');
      if (freshRow.status !== 'waiting_human') {
        throw new HttpError(409, 'INVALID_STATE', `当前状态不可提交人工决定（status=${freshRow.status}）`);
      }
      let runtime = runtimeRegistry.get(runId);
      if (!runtime) {
        const cards = store.listEvidenceCards(runId);
        const decisionGroups = store.listDecisionGroups(runId);
        runtime = rebuildRuntimeAtWaitingState({
          root,
          row: freshRow,
          evidenceCards: cards,
          decisionGroups,
          config,
          clock: iso
        });
        const persistedEventCount = store.maxEventSeq(runId);
        if (runtime.session.size !== persistedEventCount) {
          const err = new Error(`重建会话事件数不一致：持久化 ${persistedEventCount}，重建 ${runtime.session.size}`);
          err.code = 'REHYDRATION_MISMATCH';
          throw err;
        }
        runtimeRegistry.set(runId, runtime);
        metrics.setGauge('runtime_cache_size', runtimeRegistry.size);
      }
      let snapshot;
      try {
        snapshot = runtime.applyGateDecisions(decisions);
      } catch (err) {
        throw mapExceptionToHttp(err);
      }
      syncRuntimeToStore({ runtime, runId, store, fileStore, hub });
      const status = mapRuntimeStatus(snapshot.status);
      const at = iso();
      const runUpdates = {
        status,
        phase: snapshot.currentPhase ?? null,
        steps: snapshot.workflowSteps,
        mission: snapshot.mission,
        updatedAt: at
      };
      if (status === 'done') {
        runUpdates.completedAt = at;
        store.updateRun(runId, runUpdates);
        const persisted = buildPersistedRunSnapshot({ store, runId });
        const replay = computeReplayCheck({
          root,
          row: store.getRunRow(runId),
          evidenceCards: store.listEvidenceCards(runId),
          decisionGroups: store.listDecisionGroups(runId),
          decisions: persisted.decisions,
          persisted,
          clock: iso
        });
        store.updateRun(runId, { replay, updatedAt: iso() });
        runtimeRegistry.delete(runId);
        metrics.setGauge('runtime_cache_size', runtimeRegistry.size);
        metrics.inc('runs_completed_total');
        if (freshRow.degraded) metrics.inc('runs_degraded_total');
        hub.publish(runId, 'status', {
          runId, status: 'done', phase: 'FINALIZE', degraded: freshRow.degraded,
          degradeReasons: freshRow.degradeReasons ?? [], steps: snapshot.workflowSteps
        });
        hub.closeRun(runId, { runId, status: 'done', completedAt: at });
      } else if (status === 'failed') {
        const rawError = snapshot.error ?? { code: 'RUN_FAILED', message: '运行失败' };
        runUpdates.error = { code: rawError.code || 'RUN_FAILED', message: redactor.redactString(String(rawError.message || '运行失败')) };
        runUpdates.completedAt = at;
        store.updateRun(runId, runUpdates);
        runtimeRegistry.delete(runId);
        metrics.setGauge('runtime_cache_size', runtimeRegistry.size);
        metrics.inc('runs_failed_total');
        hub.publish(runId, 'status', {
          runId, status: 'failed', phase: snapshot.currentPhase ?? null, degraded: true,
          degradeReasons: freshRow.degradeReasons ?? [], steps: snapshot.workflowSteps
        });
        hub.closeRun(runId, { runId, status: 'failed', completedAt: at });
      } else {
        store.updateRun(runId, runUpdates);
        hub.publish(runId, 'status', {
          runId,
          status: 'waiting_human',
          phase: snapshot.currentPhase ?? null,
          degraded: freshRow.degraded,
          degradeReasons: freshRow.degradeReasons ?? [],
          steps: snapshot.workflowSteps,
          message: '人工决定已记录；仍有待处理阻断项或请求补充，等待下一步决定'
        });
      }
      const updatedRow = store.getRunRow(runId);
      const findings = store.listFindings(runId);
      const persistedDecisions = store.listDecisions(runId);
      const openBlockers = findings.filter((f) => f.severity === 'blocker' && f.status === 'open').map((f) => f.id);
      sendJson(res, 200, {
        ok: true,
        runId,
        status: updatedRow.status,
        decisions: persistedDecisions,
        findings,
        gate: { openBlockers: openBlockers.length, blockerIds: openBlockers, canFinalize: updatedRow.status === 'done' && openBlockers.length === 0 },
        replay: updatedRow.replay
      }, { requestId: res.getHeader('X-Request-Id') });
    } finally {
      locks.delete(runId);
    }
  });

  router.add('POST', '/api/runs/:id/export', async (req, res, { params }) => {
    assertSameOrigin(req);
    const runId = params.id;
    const contentType = req.headers['content-type'];
    const contentLength = req.headers['content-length'];
    let body = {};
    if (contentType) {
      body = await parseJsonBody(req, { maxBytes: config.http.maxExportBodyBytes, allowEmpty: true });
    } else if (contentLength && Number(contentLength) > 0) {
      throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', '请求 Content-Type 必须为 application/json');
    } else {
      req.resume();
    }
    const { preview } = validateExportBody(body);
    const { row, anonId } = getOwnedRun(req, runId);
    if (locks.has(runId)) throw new HttpError(409, 'RUN_BUSY', '该运行正在处理中，请稍后重试');
    locks.add(runId);
    try {
      const freshRow = store.getRunRow(runId);
      if (!freshRow || freshRow.anonId !== anonId) throw new HttpError(404, 'NOT_FOUND', '运行不存在');
      if (freshRow.status !== 'done') {
        throw new HttpError(409, 'NOT_DONE', `运行尚未完成（status=${freshRow.status}），不得导出 final dossier`);
      }
      let result;
      try {
        result = exportCloudRun({ runId, store, fileStore, redactor, preview });
      } catch (err) {
        throw mapExceptionToHttp(err);
      }
      if (preview) {
        sendJson(res, 200, result, { requestId: res.getHeader('X-Request-Id') });
        return;
      }
      logger.info({ requestId: res.getHeader('X-Request-Id'), runId, event: 'exported', degraded: result.degraded });
      sendJson(res, 200, result, { requestId: res.getHeader('X-Request-Id') });
    } finally {
      locks.delete(runId);
    }
  });

  router.add('GET', '/api/metrics', async (req, res) => {
    if (!config.metricsToken) throw new HttpError(404, 'NOT_FOUND', '接口不存在');
    const auth = req.headers.authorization;
    const headerToken = req.headers['x-metrics-token'];
    let provided = null;
    if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) provided = auth.slice(7).trim();
    else if (typeof headerToken === 'string') provided = headerToken.trim();
    if (!provided || !timingSafeEqualText(provided, config.metricsToken)) {
      throw new HttpError(401, 'UNAUTHORIZED', '需要内部指标鉴权', { headers: { 'WWW-Authenticate': 'Bearer' } });
    }
    const snap = metrics.snapshot();
    const dbm = store.getDbMetrics();
    const qstats = queue.stats();
    sendJson(res, 200, {
      ok: true,
      service: config.serviceName,
      startedAt: snap.startedAt,
      uptimeSeconds: snap.uptimeSeconds,
      counters: snap.counters,
      gauges: {
        ...snap.gauges,
        active_runs: runtimeRegistry.size,
        runtime_cache_size: runtimeRegistry.size,
        queue_depth: qstats.queued,
        queue_active: qstats.active,
        queue_max_active_observed: qstats.maxActiveObserved,
        sse_connections_open: hub.count()
      },
      db: dbm
    }, { requestId: res.getHeader('X-Request-Id') });
  });

  async function handleRequest(req, res) {
    const startedMs = now();
    const requestId = `req-${randomHex(8)}`;
    res.setHeader('X-Request-Id', requestId);
    let routePattern = 'not_found';
    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch {
      sendError(res, new HttpError(400, 'VALIDATION_ERROR', '请求 URL 非法'), { requestId });
      return;
    }
    const pathname = url.pathname;
    res.on('finish', () => {
      const durationMs = Math.max(0, now() - startedMs);
      const status = res.statusCode;
      metrics.inc('http_requests_total', `${req.method} ${routePattern}|${status}`);
      logger.info({ requestId, method: req.method, route: routePattern, status, durationMs }, 'request');
    });
    try {
      const match = router.match(req.method, pathname);
      if (!match.route) {
        if (match.allowed && match.allowed.length > 0) {
          sendMethodNotAllowed(res, match.allowed, { requestId });
          return;
        }
        sendError(res, new HttpError(404, 'NOT_FOUND', '资源不存在'), { requestId });
        return;
      }
      routePattern = match.route.pattern;
      await match.route.handler(req, res, { params: match.params });
    } catch (err) {
      const httpErr = mapExceptionToHttp(err);
      if (httpErr.status >= 500) {
        logger.error({
          requestId,
          code: httpErr.code,
          error: redactor.redactString(err?.message || String(err))
        }, 'request failed');
      }
      if (!res.headersSent && !res.writableEnded) {
        sendError(res, httpErr, { requestId, message: publicErrorMessage(httpErr, redactor) });
      } else if (!res.writableEnded) {
        try { res.end(); } catch { /* ignore */ }
      }
    }
  }

  let server = null;
  let closed = false;

  async function listen(port = config.port, host = config.host) {
    if (server) return server.address();
    server = http.createServer((req, res) => { handleRequest(req, res); });
    await new Promise((resolve, reject) => {
      const onError = (err) => { server.removeListener('listening', onListening); reject(err); };
      const onListening = () => { server.removeListener('error', onError); resolve(); };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, host);
    });
    const address = server.address();
    return { host: address.address, port: address.port };
  }

  async function close({ drainMs = config.shutdownTimeoutMs } = {}) {
    if (closed) return true;
    closed = true;
    hub.closeAll();
    let drained = true;
    try { drained = await queue.close({ drainMs }); } catch { drained = false; }
    if (server) {
      await new Promise((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        try { server.close(finish); } catch { finish(); }
        if (typeof server.closeIdleConnections === 'function') server.closeIdleConnections();
        const timer = setTimeout(() => {
          if (typeof server.closeAllConnections === 'function') {
            try { server.closeAllConnections(); } catch { /* ignore */ }
          }
          finish();
        }, Math.max(150, Math.min(1000, drainMs)));
        if (timer.unref) timer.unref();
      });
    }
    runtimeRegistry.clear();
    store.close();
    return drained;
  }

  function address() {
    if (!server) return null;
    const a = server.address();
    return a && typeof a === 'object' ? { host: a.address, port: a.port } : null;
  }

  return {
    config,
    root,
    store,
    db,
    fileStore,
    metrics,
    logger,
    redactor,
    hub,
    queue,
    retrievalService,
    llmAdapter,
    runtimeRegistry,
    handleRequest,
    listen,
    close,
    address,
    get port() { const a = address(); return a ? a.port : config.port; }
  };
}
