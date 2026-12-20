// T-29C 云端 P1 API 契约验收（对齐 docs/cloud-p1/contracts.md cloud-p1/0.1）。
// 用法：CLOUD_BASE_URL=https://host [CLOUD_METRICS_TOKEN=...] node tests/redteam/cloud-p1-api.mjs
//      或 node tests/redteam/cloud-p1-api.mjs --local（本地启动真实 server/app.js，注入离线检索 fixture、无 LLM Key；不访问真实外网）
// 口径：内部自动化（非真人）；无服务且未 --local 时明确 SKIP（ok:null, skipped:true）；P0/P1 失败退出 1，P2 记录。
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  parseArgs, resolveMode, loadContract, skipReport, writeReport, startLocalServer, makeClient,
  readSSE, parseEventData, sleep, LOCAL_DEFAULT_METRICS_TOKEN
} from './cloud-p1-lib.mjs';

const args = parseArgs();
const mode = resolveMode(args);
if (mode.mode === 'skip') { skipReport(args, 'cloud-p1-api'); process.exit(0); }

const contract = loadContract();
const checks = [];
const observations = [];
const add = (id, severity, name, passed, detail) => checks.push({ id, severity, name, passed: !!passed, detail });
const servers = [];
let baseUrl = ''; let metricsToken = ''; let mainServer = null;

if (mode.mode === 'local') {
  mainServer = await startLocalServer({ env: {}, retrieval: 'ok', llmKey: '', metricsToken: LOCAL_DEFAULT_METRICS_TOKEN });
  servers.push(mainServer);
  baseUrl = mainServer.baseUrl; metricsToken = mainServer.metricsToken;
} else {
  baseUrl = mode.baseUrl; metricsToken = mode.metricsToken;
}
const client = makeClient(baseUrl, { timeoutMs: args.timeoutMs });
const newSession = async () => { const c = makeClient(baseUrl, { timeoutMs: args.timeoutMs }); await c.ensureSession(); return c; };
const createRun = (c, question, extra = {}) => c.request('POST', '/api/runs', { body: { question, ...extra } });
const runIdOf = (res) => res.json?.runId || '';
const sseUrl = (id) => `${baseUrl}/api/runs/${encodeURIComponent(id)}/events`;
const sseCookie = (c) => ({ Cookie: c.cookie });
const sseStopWaiting = (evs) => evs.some((e) => e.event === 'status' && e.data && /"status":"waiting_human"/.test(e.data)) || evs.some((e) => e.event === 'snapshot' && e.data && /"status":"waiting_human"/.test(e.data));
const sseStopDone = (evs) => evs.some((e) => e.event === 'done');

async function waitStatus(c, runId, statuses, timeout = 15000) {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    const r = await c.request('GET', `/api/runs/${encodeURIComponent(runId)}`);
    if (r.status === 200 && r.json?.run) { last = r.json; if (statuses.includes(r.json.run.status)) return r.json; }
    await sleep(30);
  }
  return last;
}
async function decideAll(c, runId, { overrideFirst = false, actor = 'human:redteam', reason = 'T-29C 验收：接受修改并保留局限' } = {}) {
  const snap = await waitStatus(c, runId, ['waiting_human']);
  const blockers = (snap?.findings || []).filter((f) => f.severity === 'blocker' && f.status === 'open');
  const decisions = blockers.map((f, i) => (overrideFirst && i === 0
    ? { findingId: f.id, action: 'override', actor, reason: 'T-29C 验收：人工覆盖保留原文并披露局限' }
    : { findingId: f.id, action: 'accept_fix', actor, reason }));
  const res = await c.request('POST', `/api/runs/${encodeURIComponent(runId)}/decisions`, { body: { decisions } });
  return { snap, blockers, res };
}

try {
  // 0) 契约文档
  add('api-contract-doc', 'P1', 'docs/cloud-p1/contracts.md 存在且含关键端点/协议 token', contract.present && Object.values(contract.tokens).every(Boolean), contract);

  // 1) healthz 公开
  const hz = await client.request('GET', '/api/healthz', { cookieOverride: '' });
  add('api-healthz-public', 'P1', 'GET /api/healthz 公开 200：db/storage ok、features/limits、不含密钥', hz.status === 200 && hz.json?.ok === true && hz.json?.checks?.db === 'ok' && hz.json?.checks?.storage === 'ok' && hz.json?.service === 'study-agent-cloud' && hz.json?.version === 'cloud-p1/0.1' && hz.json?.features && hz.json?.limits && !(metricsToken && hz.text.includes(metricsToken)), { status: hz.status, version: hz.json?.version, features: hz.json?.features, limits: hz.json?.limits });

  // 2) metrics 鉴权（未配置 token → 404；配置 → 401/200）
  let metricsOk = false; let metricsDetail = {};
  if (!metricsToken) {
    const no = await client.request('GET', '/api/metrics', { cookieOverride: '' });
    metricsOk = no.status === 404 && no.json?.error?.code === 'NOT_FOUND';
    metricsDetail = { configured: false, status: no.status, code: no.json?.error?.code };
    observations.push({ id: 'O-API-METRICS', note: '未配置 CLOUD_METRICS_TOKEN：/api/metrics 按契约返回 404（未验证 401/200 鉴权分支；--local 模式会验证）' });
  } else {
    const no = await client.request('GET', '/api/metrics', { cookieOverride: '' });
    const bad = await client.request('GET', '/api/metrics', { cookieOverride: '', headers: { Authorization: 'Bearer invalid-token' } });
    const ok = await client.request('GET', '/api/metrics', { cookieOverride: '', headers: { Authorization: `Bearer ${metricsToken}` } });
    const leak = (ok.text.includes(metricsToken)) || (mainServer?.llmKey && ok.text.includes(mainServer.llmKey));
    metricsOk = no.status === 401 && no.json?.error?.code === 'UNAUTHORIZED' && String(no.headers['www-authenticate'] || '').includes('Bearer') && bad.status === 401 && ok.status === 200 && ok.json?.ok === true && !!ok.json?.counters && !!ok.json?.gauges && !!ok.json?.db && !leak;
    metricsDetail = { configured: true, noAuth: no.status, badToken: bad.status, withToken: ok.status, leak };
  }
  add('api-metrics-auth', 'P1', 'GET /api/metrics：未配置 404；配置后无/错 token 401 + WWW-Authenticate，正确 token 200 且不含密钥', metricsOk, metricsDetail);

  // 3) 匿名会话 cookie
  const c1 = makeClient(baseUrl, { timeoutMs: args.timeoutMs });
  const sess = await c1.request('GET', '/api/session');
  const setCookie = sess.headers['set-cookie'] || '';
  const sessOk = sess.status === 200 && sess.json?.ok === true && sess.json?.anonymous === true && /^sa_anon=[a-f0-9]{32}$/.test(c1.cookie) && /HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie) && /Path=\//.test(setCookie) && sess.json?.quota?.runs && sess.json?.quota?.daily && sess.json?.limits && sess.json?.features;
  const cross = await c1.request('POST', '/api/runs', { body: { question: '跨源测试' }, headers: { Origin: 'https://evil.example' } });
  const sameOrigin = await c1.request('GET', '/api/session', { headers: { Origin: `http://${new URL(baseUrl).host}` } });
  add('api-session-cookie-origin', 'P1', 'GET /api/session 设置 sa_anon HttpOnly/SameSite=Lax/Path=/ 并返回 quota/limits/features；跨源 403 CROSS_ORIGIN_FORBIDDEN，同源允许', sessOk && cross.status === 403 && cross.json?.error?.code === 'CROSS_ORIGIN_FORBIDDEN' && sameOrigin.status === 200, { cookie: c1.cookie ? 'sa_anon=<32hex>' : '', setCookieFlags: setCookie.replace(/sa_anon=[a-f0-9]{32}/, 'sa_anon=<32hex>').slice(0, 160), cross: cross.status, sameOrigin: sameOrigin.status });

  // 4) 创建 run + 归属/404 + 快照字段
  const created = await createRun(c1, '学习时间与数学成绩的观察性关联如何表述？');
  const runId = runIdOf(created);
  // T-29A UX 定稿：quota.runs 3 次/24h + quota.tokens 20000/24h（/api/session 与 POST /api/runs 均返回）
  const qS = sess.json?.quota || {}; const qC = created.json?.quota || {};
  const quotaShape = (q) => q.runs && typeof q.runs.limit === 'number' && q.runs.limit > 0 && typeof q.runs.windowSeconds === 'number' && q.runs.windowSeconds > 0 && q.daily && typeof q.daily.limit === 'number' && q.tokens && typeof q.tokens.limit === 'number' && q.tokens.limit > 0 && typeof q.tokens.windowSeconds === 'number' && q.tokens.windowSeconds > 0;
  let quotaDefaults = true; let quotaDefaultDetail = null;
  if (mode.mode === 'local') {
    const srvDef = await startLocalServer({ useDefaults: true, retrieval: 'ok', llmKey: '', metricsToken: '' });
    servers.push(srvDef);
    const cd = makeClient(srvDef.baseUrl, { timeoutMs: args.timeoutMs });
    const sd = await cd.request('GET', '/api/session');
    const rd = await cd.request('POST', '/api/runs', { body: { question: '默认配额检查' } });
    const qdS = sd.json?.quota || {}; const qdC = rd.json?.quota || {};
    quotaDefaults = quotaShape(qdS) && quotaShape(qdC) && qdS.runs?.limit === 3 && qdS.runs?.windowSeconds === 86400 && qdS.tokens?.limit === 20000 && qdS.tokens?.windowSeconds === 86400 && qdC.runs?.limit === 3 && qdC.tokens?.limit === 20000 && sd.json?.limits?.runsPerWindow === 3 && sd.json?.limits?.modelTokenBudget === 20000;
    quotaDefaultDetail = { sessionQuota: qdS, createdQuota: qdC, limits: sd.json?.limits ? { runsPerWindow: sd.json.limits.runsPerWindow, windowSeconds: sd.json.limits.windowSeconds, modelTokenBudget: sd.json.limits.modelTokenBudget } : null };
  }
  add('api-quota-tokens', 'P1', 'quota.runs 与 quota.tokens 在 /api/session 与 POST /api/runs 均返回（本地默认 3 次/24h、20000 tokens/24h，limits 同源；数字来自服务端）', quotaShape(qS) && quotaShape(qC) && quotaDefaults, { sessionQuota: qS, createdQuota: qC, defaultServer: quotaDefaultDetail });
  const c2 = await newSession();
  const otherGet = runId ? await c2.request('GET', `/api/runs/${runId}`) : { status: 0 };
  const noCookieGet = runId ? await client.request('GET', `/api/runs/${runId}`, { cookieOverride: '' }) : { status: 0 };
  const unknownGet = await c1.request('GET', '/api/runs/run-does-not-exist');
  add('api-create-run', 'P1', 'POST /api/runs 返回 202 + runId/status=queued/eventsUrl/degraded=false/quota', created.status === 202 && created.json?.ok === true && /^run-[a-f0-9]+$/.test(runId) && created.json?.status === 'queued' && created.json?.eventsUrl === `/api/runs/${runId}/events` && created.json?.degraded === false && !!created.json?.quota?.runs, { status: created.status, runId, body: { ...created.json, quota: undefined } });
  add('api-ownership-404', 'P1', '非本匿名会话/无 cookie/未知 run 一律 404 NOT_FOUND（不泄露存在性）', otherGet.status === 404 && noCookieGet.status === 404 && unknownGet.status === 404 && otherGet.json?.error?.code === 'NOT_FOUND', { otherSession: otherGet.status, noCookie: noCookieGet.status, unknown: unknownGet.status });

  // 5) 等待 waiting_human + 快照字段/降级
  const snap = runId ? await waitStatus(c1, runId, ['waiting_human', 'done', 'failed']) : null;
  const snapKeys = snap ? Object.keys(snap) : [];
  const snapOk = !!snap && snap.ok === true && snap.run && /^(waiting_human|done|failed)$/.test(snap.run.status) && Array.isArray(snap.evidenceCards) && Array.isArray(snap.artifacts) && Array.isArray(snap.claims) && Array.isArray(snap.findings) && Array.isArray(snap.decisions) && Array.isArray(snap.session) && !!snap.retrieval && !!snap.llm && Array.isArray(snap.llmCalls) && (snap.replay === null || typeof snap.replay === 'object') && !!snap.quota && Array.isArray(snap.run.steps) && snap.run.steps.length >= 6;
  const degradedInfo = snap ? { degraded: snap.run.degraded, degradeReasons: snap.run.degradeReasons, evidenceSource: snap.run.evidenceSource, llmStatus: snap.llm?.status, llmReason: snap.llm?.reason, evidence: snap.evidenceCards.length, claims: snap.claims.length, findings: snap.findings.length } : null;
  add('api-get-run-snapshot', 'P1', 'GET /api/runs/:id 返回完整快照（run/evidenceCards/artifacts/claims/findings/decisions/session/retrieval/llm/llmCalls/replay/quota）', snapOk, { keys: snapKeys, run: snap ? { id: snap.run.id, status: snap.run.status, mode: snap.run.mode, degraded: snap.run.degraded, degradeReasons: snap.run.degradeReasons, evidenceSource: snap.run.evidenceSource } : null, degradedInfo });

  // 6) SSE 顺序（snapshot → status/session/retrieval/llm/degradation → waiting/done）
  //    本地模式用带 stepDelay 的独立 server，确保建连后能观察到实时 status/session 事件
  let ridSse = null;
  let sseOk = false; let sseDetail = {};
  if (mode.mode === 'local') {
    const srvSse = await startLocalServer({ env: { CLOUD_STEP_DELAY_MS: '15' }, retrieval: 'ok', llmKey: '', realSleep: true });
    servers.push(srvSse);
    const sc = makeClient(srvSse.baseUrl, { timeoutMs: args.timeoutMs }); await sc.ensureSession();
    const crS = await createRun(sc, 'SSE 顺序验收：学习时间与数学成绩关联');
    const ridS = runIdOf(crS);
    if (ridS) {
      const sse = await readSSE(`${srvSse.baseUrl}/api/runs/${ridS}/events`, { headers: sseCookie(sc), timeoutMs: args.timeoutMs, stopAfter: sseStopWaiting });
      const evs = sse.events;
      const first = evs[0];
      const firstSnap = first ? parseEventData(first) : null;
      const names = evs.map((e) => e.event);
      const allowed = new Set(['snapshot', 'status', 'session', 'retrieval', 'llm', 'degradation', 'done', 'error']);
      const sessionEvs = evs.filter((e) => e.event === 'session');
      const seqs = sessionEvs.map((e) => Number(e.id));
      const mono = seqs.every((n, i) => Number.isFinite(n) && (i === 0 || n > seqs[i - 1]));
      const snapSeq = firstSnap?.session ? firstSnap.session.map((s) => s.seq) : [];
      const contiguous = snapSeq.length > 0 && snapSeq.every((n, i) => n === i + 1);
      const sessTypes = (firstSnap?.session || []).map((s) => s.type);
      const liveTypes = sessionEvs.map((e) => parseEventData(e)?.type).filter(Boolean);
      const allTypes = [...sessTypes, ...liveTypes];
      const statusEvs = evs.filter((e) => e.event === 'status').map((e) => parseEventData(e)?.status).filter(Boolean);
      const orderOk = allTypes[0] === 'run_started' && allTypes.includes('gate_waiting') && allTypes.indexOf('gate_waiting') === allTypes.length - 1;
      sseOk = sse.status === 200 && /text\/event-stream/.test(sse.contentType || '') && first?.event === 'snapshot' && !!firstSnap && firstSnap.ok === true && !!firstSnap.run && names.every((n) => allowed.has(n)) && mono && contiguous && orderOk && (statusEvs.includes('waiting_human') || statusEvs.includes('done') || firstSnap.run.status === 'waiting_human');
      sseDetail = { status: sse.status, contentType: sse.contentType, names: names.slice(0, 18), sessionIds: seqs.slice(0, 12), snapSeqMax: snapSeq.length ? snapSeq[snapSeq.length - 1] : 0, contiguous, orderOk, statuses: statusEvs, sessionTypesSample: allTypes.slice(0, 8).concat(allTypes.slice(-3)), liveSessionEvents: liveTypes.length };
    }
  } else {
    ridSse = runIdOf(await createRun(c1, 'SSE 顺序验收：学习时间与数学成绩关联'));
    if (ridSse) {
      const sse = await readSSE(sseUrl(ridSse), { headers: sseCookie(c1), timeoutMs: args.timeoutMs, stopAfter: sseStopWaiting });
      const evs = sse.events; const first = evs[0]; const firstSnap = first ? parseEventData(first) : null;
      const names = evs.map((e) => e.event); const allowed = new Set(['snapshot', 'status', 'session', 'retrieval', 'llm', 'degradation', 'done', 'error']);
      const sessionEvs = evs.filter((e) => e.event === 'session'); const seqs = sessionEvs.map((e) => Number(e.id));
      const mono = seqs.every((n, i) => Number.isFinite(n) && (i === 0 || n > seqs[i - 1]));
      const snapSeq = firstSnap?.session ? firstSnap.session.map((s) => s.seq) : []; const contiguous = snapSeq.length > 0 && snapSeq.every((n, i) => n === i + 1);
      const sessTypes = (firstSnap?.session || []).map((s) => s.type);
      const liveTypes = sessionEvs.map((e) => parseEventData(e)?.type).filter(Boolean);
      const allTypes = [...sessTypes, ...liveTypes];
      const orderOk = allTypes[0] === 'run_started' && allTypes.includes('gate_waiting') && allTypes.indexOf('gate_waiting') === allTypes.length - 1;
      sseOk = sse.status === 200 && /text\/event-stream/.test(sse.contentType || '') && first?.event === 'snapshot' && !!firstSnap && firstSnap.ok === true && !!firstSnap.run && names.every((n) => allowed.has(n)) && mono && contiguous && orderOk;
      sseDetail = { status: sse.status, contentType: sse.contentType, names: names.slice(0, 18), sessionIds: seqs.slice(0, 12), snapSeqMax: snapSeq.length ? snapSeq[snapSeq.length - 1] : 0, contiguous, orderOk, sessionTypesSample: allTypes.slice(0, 8).concat(allTypes.slice(-3)), liveSessionEvents: liveTypes.length };
    }
  }
  add('api-sse-order', 'P1', 'SSE 首帧 snapshot；事件类型合法；session 事件 id=seq 单调、snapshot.session seq 连续且 run_started→…→gate_waiting；status waiting_human/done 可达', sseOk, sseDetail);

  // 7) SSE 断线重连：重连以 snapshot 完整 session 为准（不依赖 Last-Event-ID）
  if (!ridSse) ridSse = runIdOf(await createRun(c1, 'SSE 断线重连验收：学习时间与数学成绩关联'));
  let reconnOk = false; let reconnDetail = {};
  if (ridSse) {
    const first = await readSSE(sseUrl(ridSse), { headers: sseCookie(c1), timeoutMs: args.timeoutMs, stopAfter: sseStopWaiting });
    const dec = await decideAll(c1, ridSse, { overrideFirst: false });
    const after = await waitStatus(c1, ridSse, ['done', 'failed', 'waiting_human']);
    const second = await readSSE(sseUrl(ridSse), { headers: sseCookie(c1), timeoutMs: args.timeoutMs, stopAfter: sseStopDone });
    const snapEv = second.events.find((e) => e.event === 'snapshot');
    const snapData = snapEv ? parseEventData(snapEv) : null;
    const seqs = snapData?.session ? snapData.session.map((s) => s.seq) : [];
    const contiguous = seqs.length > 0 && seqs.every((n, i) => n === i + 1);
    const hasGateDecided = (snapData?.session || []).some((s) => s.type === 'gate_decided');
    const doneEv = second.events.find((e) => e.event === 'done');
    const doneData = doneEv ? parseEventData(doneEv) : null;
    reconnOk = first.ok && first.events.length > 0 && dec.res.status === 200 && after?.run?.status === 'done' && second.ok && second.events[0]?.event === 'snapshot' && !!snapData && snapData.run?.status === 'done' && contiguous && hasGateDecided && !!doneEv && doneData?.status === 'done';
    reconnDetail = { firstCount: first.events.length, decisionStatus: dec.res.status, runStatus: after?.run?.status || null, secondEvents: second.events.map((e) => e.event), snapshotSessionLen: seqs.length, contiguous, hasGateDecided, done: doneData };
  }
  add('api-sse-reconnect', 'P1', 'SSE 断线重连：重连首帧 snapshot 含完整连续 session（含 gate_decided）与终态，随后 done', reconnOk, reconnDetail);

  // 8) decisions 校验 + 批量完成
  const ridDec = runIdOf(await createRun(c1, 'decisions 校验：学习时间与数学成绩关联'));
  let decOk = false; let decDetail = {};
  if (ridDec) {
    const st = await waitStatus(c1, ridDec, ['waiting_human']);
    const blockers = (st?.findings || []).filter((f) => f.severity === 'blocker' && f.status === 'open');
    if (blockers.length >= 1) {
      const b0 = blockers[0];
      const emptyReason = await c1.request('POST', `/api/runs/${ridDec}/decisions`, { body: { decisions: [{ findingId: b0.id, action: 'override', actor: 'human:redteam', reason: '   ' }] } });
      const nonHuman = await c1.request('POST', `/api/runs/${ridDec}/decisions`, { body: { decisions: [{ findingId: b0.id, action: 'override', actor: 'model:auto', reason: '模型自行覆盖' }] } });
      const badAction = await c1.request('POST', `/api/runs/${ridDec}/decisions`, { body: { decisions: [{ findingId: b0.id, action: 'destroy', actor: 'human:redteam', reason: 'x' }] } });
      const unknownF = await c1.request('POST', `/api/runs/${ridDec}/decisions`, { body: { decisions: [{ findingId: 'fnd-not-exist', action: 'accept_fix', actor: 'human:redteam', reason: 'x' }] } });
      const extraField = await c1.request('POST', `/api/runs/${ridDec}/decisions`, { body: { decisions: [{ findingId: b0.id, action: 'accept_fix', actor: 'human:redteam', reason: 'x', evil: true }] } });
      const more = await c1.request('POST', `/api/runs/${ridDec}/decisions`, { body: { decisions: [{ findingId: b0.id, action: 'request_more', actor: 'human:redteam', reason: '请补充核对' }] } });
      const stMid = await waitStatus(c1, ridDec, ['waiting_human', 'done']);
      const batch = blockers.map((f, i) => (i === 0 ? { findingId: f.id, action: 'override', actor: 'human:redteam', reason: 'T-29C：人工覆盖保留并披露局限' } : { findingId: f.id, action: 'accept_fix', actor: 'human:redteam', reason: 'T-29C：接受修改' }));
      const done = await c1.request('POST', `/api/runs/${ridDec}/decisions`, { body: { decisions: batch } });
      const after = await waitStatus(c1, ridDec, ['done']);
      const again = await c1.request('POST', `/api/runs/${ridDec}/decisions`, { body: { decisions: [{ findingId: b0.id, action: 'accept_fix', actor: 'human:redteam', reason: 'x' }] } });
      const fStatus = Object.fromEntries((done.json?.findings || []).map((f) => [f.id, f.status]));
      decOk = emptyReason.status === 400 && emptyReason.json?.error?.code === 'MISSING_REASON' && nonHuman.status === 400 && nonHuman.json?.error?.code === 'NON_HUMAN_OVERRIDE' && badAction.status === 400 && badAction.json?.error?.code === 'INVALID_ACTION' && [400, 404].includes(unknownF.status) && extraField.status === 400 && extraField.json?.error?.code === 'VALIDATION_ERROR' && more.status === 200 && more.json?.status === 'waiting_human' && more.json?.gate?.openBlockers === blockers.length && stMid?.run?.status === 'waiting_human' && done.status === 200 && done.json?.status === 'done' && done.json?.gate?.openBlockers === 0 && done.json?.gate?.canFinalize === true && done.json?.replay?.status === 'consistent' && fStatus[b0.id] === 'overridden' && after?.run?.status === 'done' && again.status === 409 && again.json?.error?.code === 'INVALID_STATE';
      decDetail = { blockers: blockers.length, emptyReason: emptyReason.status, nonHuman: nonHuman.status, badAction: badAction.status, unknownFinding: unknownF.status, extraField: extraField.status, requestMore: more.status, midStatus: stMid?.run?.status || null, batch: done.status, finalStatus: done.json?.status, fStatus, replay: done.json?.replay?.status, again: again.status };
    } else decDetail = { error: '未找到 open blocker' };
  }
  add('api-decisions', 'P1', 'decisions：空理由 MISSING_REASON、非人类 NON_HUMAN_OVERRIDE、非法动作/未知 finding/额外字段拒绝；request_more 保持 open；批量后 done + overridden/resolved + replay consistent；done 后 409 INVALID_STATE', decOk, decDetail);

  // 9) blocker 门控 + export 前置 + 无 finalize 端点
  const ridGate = runIdOf(await createRun(c1, 'blocker 门控与导出：学习时间与数学成绩关联'));
  let gateOk = false; let gateDetail = {};
  if (ridGate) {
    const st = await waitStatus(c1, ridGate, ['waiting_human']);
    const blockers = (st?.findings || []).filter((f) => f.severity === 'blocker' && f.status === 'open');
    const expEarly = await c1.request('POST', `/api/runs/${ridGate}/export`, { body: {} });
    const finNo = await c1.request('POST', `/api/runs/${ridGate}/finalize`, { body: {} });
    const more = blockers[0] ? await c1.request('POST', `/api/runs/${ridGate}/decisions`, { body: { decisions: [{ findingId: blockers[0].id, action: 'request_more', actor: 'human:redteam', reason: '请求补充' }] } }) : { status: 0 };
    const expAfterMore = await c1.request('POST', `/api/runs/${ridGate}/export`, { body: {} });
    const done = await decideAll(c1, ridGate, { overrideFirst: false });
    const after = await waitStatus(c1, ridGate, ['done']);
    const expDone = await c1.request('POST', `/api/runs/${ridGate}/export`, { body: {} });
    gateOk = blockers.length >= 1 && expEarly.status === 409 && expEarly.json?.error?.code === 'NOT_DONE' && finNo.status === 404 && finNo.json?.error?.code === 'NOT_FOUND' && more.status === 200 && more.json?.status === 'waiting_human' && expAfterMore.status === 409 && done.res.status === 200 && after?.run?.status === 'done' && expDone.status === 200 && expDone.json?.ok === true;
    gateDetail = { blockers: blockers.length, exportEarly: expEarly.status, exportEarlyCode: expEarly.json?.error?.code, finalizeEndpoint: finNo.status, requestMore: more.status, exportAfterMore: expAfterMore.status, batch: done.res.status, finalStatus: after?.run?.status || null, exportDone: expDone.status };
  }
  add('api-blocker-export-gate', 'P1', 'blocker 未处理（waiting_human）时 POST export 409 NOT_DONE；无 finalize 端点（404）；决定后 done 才可导出', gateOk, gateDetail);

  // 10) export 内容/三文件/哈希/幂等/鉴权/方法
  let expOk = false; let expDetail = {};
  if (ridGate) {
    const exp1 = await c1.request('POST', `/api/runs/${ridGate}/export`, { body: {} });
    const exp2 = await c1.request('POST', `/api/runs/${ridGate}/export`, { body: {} });
    const getExp = await c1.request('GET', `/api/runs/${ridGate}/export`);
    const otherExp = await c2.request('POST', `/api/runs/${ridGate}/export`, { body: {} });
    const files = exp1.json?.files || {};
    const names = Object.keys(files).sort();
    const md = files['research-dossier.md'] || '';
    const sup = (() => { try { return JSON.parse(files['cloud-supplement.json'] || 'null'); } catch { return null; } })();
    const bundle = (() => { try { return JSON.parse(files['run-bundle.json'] || 'null'); } catch { return null; } })();
    const hashes = exp1.json?.hashes || {};
    const metaFiles = exp1.json?.meta?.files || [];
    const filesExist = mode.mode === 'local' ? metaFiles.every((f) => f.relPath && existsSync(join(mainServer.tmp, 'files', f.relPath))) : null;
    expOk = exp1.status === 200 && exp1.json?.ok === true && names.join(',') === 'cloud-supplement.json,research-dossier.md,run-bundle.json' && names.every((n) => hashes[n] && hashes[n].sha256 && hashes[n].bytes > 0) && metaFiles.length === 3 && (filesExist !== false) && md.includes('## 13. 云端增强、来源、缺口与降级') && /10\.1234\/smoke\.1001/.test(md) && !!sup && sup.schemaVersion === 'cloud-p1/0.1' && Array.isArray(sup.sources) && sup.sources.length >= 1 && !!bundle && bundle.mission?.status === 'done' && exp2.status === 200 && JSON.stringify(exp2.json?.hashes) === JSON.stringify(hashes) && getExp.status === 405 && String(getExp.headers.allow || '').toUpperCase().includes('POST') && otherExp.status === 404;
    expDetail = { status: exp1.status, names, hashesOk: names.every((n) => hashes[n]), metaFiles: metaFiles.length, filesExist, cloudSection: md.includes('## 13. 云端增强、来源、缺口与降级'), doiInMd: /10\.1234\/smoke\.1001/.test(md), supplementOk: !!sup, bundleOk: !!bundle, idempotent: exp2.status === 200 && JSON.stringify(exp2.json?.hashes) === JSON.stringify(hashes), getExport: getExp.status, allow: getExp.headers.allow || null, otherSession: otherExp.status };
  }
  add('api-export', 'P1', 'POST export：仅 done 可导出；三文件+sha256/bytes+meta；dossier 云端章节+真实 DOI；supplement/bundle 结构；幂等；GET→405 Allow POST；非本会话 404', expOk, expDetail);

  // 11) 错误码与输入校验
  const badJson = await c1.request('POST', '/api/runs', { headers: { 'Content-Type': 'application/json' }, rawBody: '{"question":' });
  const emptyQ = await createRun(c1, '   ');
  const longQ = await createRun(c1, '长'.repeat(1201));
  const longCtx = await createRun(c1, '正常问题', { context: '上'.repeat(4001) });
  const bigBody = await c1.request('POST', '/api/runs', { headers: { 'Content-Type': 'application/json' }, rawBody: JSON.stringify({ question: 'x', pad: 'a'.repeat(33000) }) });
  const badType = await c1.request('POST', '/api/runs', { headers: { 'Content-Type': 'text/plain' }, rawBody: 'not-json' });
  const extraField = await createRun(c1, '额外字段', { url: 'http://169.254.169.254/latest/meta-data/' });
  const nf = await c1.request('GET', '/api/does-not-exist');
  const wm = await c1.request('GET', '/api/runs');
  const all = [badJson, emptyQ, longQ, longCtx, bigBody, badType, extraField, nf, wm];
  const no5 = all.every((r) => r.status > 0 && r.status < 500);
  const errOk = badJson.status === 400 && badJson.json?.error?.code === 'INVALID_JSON' && emptyQ.status === 400 && emptyQ.json?.error?.code === 'VALIDATION_ERROR' && longQ.status === 400 && longQ.json?.error?.code === 'VALIDATION_ERROR' && longCtx.status === 400 && longCtx.json?.error?.code === 'VALIDATION_ERROR' && bigBody.status === 413 && bigBody.json?.error?.code === 'BODY_TOO_LARGE' && badType.status === 415 && badType.json?.error?.code === 'UNSUPPORTED_MEDIA_TYPE' && extraField.status === 400 && extraField.json?.error?.code === 'VALIDATION_ERROR' && nf.status === 404 && nf.json?.error?.code === 'NOT_FOUND' && wm.status === 405 && wm.json?.error?.code === 'METHOD_NOT_ALLOWED' && String(wm.headers.allow || '').includes('POST') && no5;
  add('api-error-codes', 'P1', '错误码：坏 JSON 400 INVALID_JSON、空/超长问题与 context 400 VALIDATION_ERROR、超大体 413 BODY_TOO_LARGE、非 JSON 415、额外字段 400、未知 404、错方法 405+Allow；无 5xx', errOk, { badJson: badJson.status, emptyQ: emptyQ.status, longQ: longQ.status, longCtx: longCtx.status, bigBody: bigBody.status, badType: badType.status, extraField: extraField.status, nf: nf.status, wm: wm.status, allow: wm.headers.allow || null });

  // 12) 限流 429（本地专用实例阈值 3：验证计数递增到 limit 后触发；服务模式按 session limit）
  let rlOk = false; let rlDetail = {};
  if (mode.mode === 'local') {
    const srv = await startLocalServer({ env: { CLOUD_ANON_RUNS_PER_WINDOW: '3', CLOUD_IP_RUNS_PER_WINDOW: '100' }, retrieval: 'ok', llmKey: '' });
    servers.push(srv);
    const rc = makeClient(srv.baseUrl, { timeoutMs: args.timeoutMs });
    await rc.ensureSession();
    const a = await createRun(rc, '限流 1'); const b = await createRun(rc, '限流 2'); const c = await createRun(rc, '限流 3'); const d = await createRun(rc, '限流 4');
    const q = await rc.request('GET', '/api/session');
    const det = d.json?.error?.details || {};
    rlOk = a.status === 202 && b.status === 202 && c.status === 202 && d.status === 429 && d.json?.error?.code === 'RATE_LIMITED' && Number(d.headers['retry-after']) >= 1 && Number(det.limit) === 3 && det.remaining === 0 && Number(det.retryAfterSeconds) >= 1 && !!det.resetAt && q.json?.quota?.runs?.used === 3;
    rlDetail = { statuses: [a.status, b.status, c.status, d.status], usedIncrements: [a, b, c, d].map((r) => r.json?.quota?.runs?.used ?? null), retryAfter: d.headers['retry-after'] || null, details: det, usedAfter: q.json?.quota?.runs?.used };
  } else {
    const sc = await newSession();
    const s0 = await sc.request('GET', '/api/session');
    const limit = Number(s0.json?.quota?.runs?.limit || 5);
    const n = Math.min(limit + 1, 8);
    const res = [];
    for (let i = 0; i < n; i++) { res.push(await createRun(sc, `限流服务测试 ${i}`)); }
    const lim = res.find((r) => r.status === 429);
    rlOk = res.slice(0, n - 1).every((r) => r.status === 202) && !!lim && lim.json?.error?.code === 'RATE_LIMITED' && Number(lim.headers['retry-after']) >= 1;
    rlDetail = { limit, statuses: res.map((r) => r.status), retryAfter: lim?.headers['retry-after'] || null };
  }
  add('api-rate-limit', 'P0', '匿名窗口限流：计数递增至 limit 后超出 429 RATE_LIMITED + Retry-After + details.{limit,remaining,retryAfterSeconds,resetAt}，失败不消耗计数', rlOk, rlDetail);

  // 13) 预算/降级（本地专用实例：日运行预算 429 BUDGET_EXCEEDED；检索预算耗尽 → 降级/证据不足）
  let budOk = false; let budDetail = {};
  if (mode.mode === 'local') {
    const srv = await startLocalServer({ env: { CLOUD_DAILY_RUN_BUDGET: '3', CLOUD_ANON_RUNS_PER_WINDOW: '50' }, retrieval: 'ok', llmKey: '' });
    servers.push(srv);
    const bc = makeClient(srv.baseUrl, { timeoutMs: args.timeoutMs }); await bc.ensureSession();
    const a = await createRun(bc, '日预算 1'); const b = await createRun(bc, '日预算 2'); const c = await createRun(bc, '日预算 3'); const d = await createRun(bc, '日预算 4');
    const det = d.json?.error?.details || {};
    const hzB = await bc.request('GET', '/api/healthz');
    // 检索预算耗尽：degradeToDemo=1 → OFFLINE_DEMO_FALLBACK；=0 → failed INSUFFICIENT_EVIDENCE
    const srvDeg = await startLocalServer({ env: { CLOUD_DAILY_RETRIEVAL_BUDGET: '0' }, retrieval: 'ok', llmKey: '' });
    servers.push(srvDeg);
    const dc = makeClient(srvDeg.baseUrl, { timeoutMs: args.timeoutMs }); await dc.ensureSession();
    const dr = await createRun(dc, '检索预算耗尽降级');
    const dSnap = dr.status === 202 ? await waitStatus(dc, dr.json.runId, ['waiting_human', 'failed']) : null;
    const srvIns = await startLocalServer({ env: { CLOUD_DAILY_RETRIEVAL_BUDGET: '0', CLOUD_DEGRADE_TO_DEMO: '0' }, retrieval: 'ok', llmKey: '' });
    servers.push(srvIns);
    const ic = makeClient(srvIns.baseUrl, { timeoutMs: args.timeoutMs }); await ic.ensureSession();
    const ir = await createRun(ic, '检索预算耗尽不降级');
    const iSnap = ir.status === 202 ? await waitStatus(ic, ir.json.runId, ['waiting_human', 'failed']) : null;
    budOk = a.status === 202 && b.status === 202 && c.status === 202 && d.status === 429 && d.json?.error?.code === 'BUDGET_EXCEEDED' && Number(d.headers['retry-after']) >= 1 && Number(det.limit) === 3 && hzB.status === 200 && dSnap?.run?.status === 'waiting_human' && dSnap?.run?.degraded === true && dSnap?.run?.evidenceSource === 'offline_demo_fallback' && (dSnap?.run?.degradeReasons || []).includes('RETRIEVAL_BUDGET_EXCEEDED') && (dSnap?.run?.degradeReasons || []).includes('OFFLINE_DEMO_FALLBACK') && iSnap?.run?.status === 'failed' && iSnap?.run?.error?.code === 'INSUFFICIENT_EVIDENCE' && (iSnap?.evidenceCards || []).length === 0;
    budDetail = { runBudget: [a.status, b.status, c.status, d.status], usedIncrements: [a, b, c, d].map((r) => r.json?.quota?.daily?.used ?? null), code: d.json?.error?.code || null, details: det, health: hzB.status, retrievalBudgetFallback: dSnap ? { status: dSnap.run.status, degraded: dSnap.run.degraded, reasons: dSnap.run.degradeReasons, evidenceSource: dSnap.run.evidenceSource } : null, retrievalBudgetInsufficient: iSnap ? { status: iSnap.run.status, error: iSnap.run.error?.code, evidence: iSnap.evidenceCards.length } : null };
  } else {
    const sc = await newSession();
    const s0 = await sc.request('GET', '/api/session');
    const dailyRem = Number(s0.json?.quota?.daily?.remaining ?? -1);
    if (dailyRem >= 0 && dailyRem <= 2) {
      const res = [];
      for (let i = 0; i <= dailyRem; i++) res.push(await createRun(sc, `日预算服务测试 ${i}`));
      const lim = res.find((r) => r.status === 429 && r.json?.error?.code === 'BUDGET_EXCEEDED');
      budOk = !!lim && Number(lim.headers['retry-after']) >= 1;
      budDetail = { dailyRemaining: dailyRem, statuses: res.map((r) => r.status), code: lim?.json?.error?.code || null };
    } else {
      budOk = true; budDetail = { notTriggered: true, dailyRemaining: dailyRem };
      observations.push({ id: 'O-API-BUDGET', note: `服务模式日预算剩余 ${dailyRem}，未触发 BUDGET_EXCEEDED（需专用低预算实例复测；--local 模式已覆盖）` });
    }
  }
  add('api-budget-degrade', 'P0', '日运行预算计数递增至 limit 后耗尽 429 BUDGET_EXCEEDED + Retry-After；检索预算耗尽按降级（OFFLINE_DEMO_FALLBACK）或 failed INSUFFICIENT_EVIDENCE，不产假证据', budOk, budDetail);

  // 14) 降级路径与导出披露（无 LLM Key → NO_LLM_KEY；dossier/supplement 记录降级）
  let degOk = false; let degDetail = {};
  if (snap && snap.run?.status === 'waiting_human') {
    const d = await decideAll(c1, runId, { overrideFirst: false });
    const after = await waitStatus(c1, runId, ['done']);
    const exp = await c1.request('POST', `/api/runs/${runId}/export`, { body: {} });
    const md = exp.json?.files?.['research-dossier.md'] || '';
    let sup = null; try { sup = JSON.parse(exp.json?.files?.['cloud-supplement.json'] || 'null'); } catch { /* ignore */ }
    const hasNoLlm = (after?.run?.degradeReasons || []).includes('NO_LLM_KEY') || after?.run?.degraded === false;
    degOk = d.res.status === 200 && after?.run?.status === 'done' && (after?.run?.degraded === true ? ((after.run.degradeReasons || []).includes('NO_LLM_KEY') && /NO_LLM_KEY/.test(md) && sup?.degraded === true && (sup?.degradeReasons || []).includes('NO_LLM_KEY')) : true) && hasNoLlm;
    degDetail = { runDegraded: after?.run?.degraded, reasons: after?.run?.degradeReasons, mdHasDegrade: /NO_LLM_KEY|降级/.test(md), supplementDegraded: sup?.degraded, supplementReasons: sup?.degradeReasons, llmStatus: after?.llm?.status };
  }
  add('api-degrade-export', 'P1', '无 LLM Key 降级（NO_LLM_KEY）在 run/SSE/导出 dossier+cloud-supplement 一致披露', degOk, degDetail);

  observations.push({ id: 'O-API-01', name: 'contract-doc', contract });
  if (mode.mode === 'local') observations.push({ id: 'O-API-02', name: 'local-mode', note: '本地真实 server/app.js + 注入离线检索 fixture + 无 LLM Key（NO_LLM_KEY 降级）；不访问真实外网/模型，非真实 E2E' });
} catch (err) {
  add('api-fatal', 'P0', '脚本执行异常', false, { error: String(err && err.stack ? err.stack : err) });
} finally {
  for (const s of servers) { try { await s.close(); } catch { /* ignore */ } }
}

const failed = checks.filter((c) => !c.passed);
const p0 = failed.filter((c) => c.severity === 'P0'); const p1 = failed.filter((c) => c.severity === 'P1'); const p2 = failed.filter((c) => c.severity === 'P2');
const report = {
  ok: p0.length + p1.length === 0, skipped: false, mode: mode.mode,
  baseUrl: mode.mode === 'service' ? mode.baseUrl : 'http://127.0.0.1:<local-server>',
  startedAt: new Date().toISOString(), contract,
  checks, failedChecks: failed.map((c) => c.id), gating: { openP0: p0.length, openP1: p1.length, openP2: p2.length },
  findings: failed.map((c, i) => ({ id: `F-CLOUD-API-${String(i + 1).padStart(2, '0')}`, severity: c.severity, title: c.name, check: c.id, detail: c.detail })),
  observations,
  note: mode.mode === 'local' ? '本地真实 server + 注入离线检索 fixture + 无 LLM Key；不是真实外网检索/模型/ECS E2E' : '真实服务模式；仅内部自动化，非真人/非合规'
};
const out = writeReport(args, 'cloud-p1-api', report);
console.log(JSON.stringify({ ok: report.ok, skipped: false, mode: report.mode, checksPassed: `${checks.filter((c) => c.passed).length}/${checks.length}`, failedChecks: report.failedChecks, gating: report.gating, observations, report: out }, null, 2));
process.exitCode = report.ok ? 0 : 1;
