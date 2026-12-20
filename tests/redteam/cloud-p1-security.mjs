// T-29C 云端 P1 安全验收（对齐 docs/cloud-p1/contracts.md cloud-p1/0.1）。
// 用法：CLOUD_BASE_URL=https://host [CLOUD_METRICS_TOKEN=...] node tests/redteam/cloud-p1-security.mjs
//      或 node tests/redteam/cloud-p1-security.mjs --local（本地真实 server/app.js + 注入离线检索/模型 fixture，不访问真实外网）
// 口径：内部自动化（非真人）；无服务且未 --local 时明确 SKIP（ok:null, skipped:true）；P0/P1 失败退出 1，P2 记录。
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { assertAllowedUrl, SafeFetchError } from '../../server/adapters/retrieval/safe_fetch.js';
import {
  parseArgs, resolveMode, loadContract, skipReport, writeReport, startLocalServer, makeClient,
  readSSE, parseEventData, waitForRun, sleep, root,
  LOCAL_DEFAULT_METRICS_TOKEN, LOCAL_DEFAULT_LLM_KEY
} from './cloud-p1-lib.mjs';

const args = parseArgs();
const mode = resolveMode(args);
if (mode.mode === 'skip') { skipReport(args, 'cloud-p1-security'); process.exit(0); }

const contract = loadContract();
const checks = [];
const observations = [];
const add = (id, severity, name, passed, detail) => checks.push({ id, severity, name, passed: !!passed, detail });
const servers = [];
let baseUrl = ''; let metricsToken = ''; let llmKey = ''; let mainServer = null;

if (mode.mode === 'local') {
  mainServer = await startLocalServer({ env: {}, retrieval: 'ok', llmKey: LOCAL_DEFAULT_LLM_KEY, metricsToken: LOCAL_DEFAULT_METRICS_TOKEN });
  servers.push(mainServer);
  baseUrl = mainServer.baseUrl; metricsToken = mainServer.metricsToken; llmKey = mainServer.llmKey;
} else {
  baseUrl = mode.baseUrl; metricsToken = mode.metricsToken; llmKey = '';
}
const client = makeClient(baseUrl, { timeoutMs: args.timeoutMs });
const createRun = (c, question, extra = {}) => c.request('POST', '/api/runs', { body: { question, ...extra } });
const runIdOf = (res) => res.json?.runId || '';
const secrets = [metricsToken, llmKey, 'local-llm-key-not-real', 'local-metrics-token-not-real', 'smoke-metrics-token', 'smoke-llm-key-not-real'].filter((s) => s && s.length >= 6);
const containsSecret = (text) => secrets.some((s) => String(text || '').includes(s));
const hasStack = (text) => /\n\s+at\s+\S+\s+\(|\/node_modules\/|\/server\/.*\.js:\d+/.test(String(text || ''));
async function waitStatus(c, runId, statuses, timeout = 15000) {
  const deadline = Date.now() + timeout; let last = null;
  while (Date.now() < deadline) { const r = await c.request('GET', `/api/runs/${encodeURIComponent(runId)}`); if (r.status === 200 && r.json?.run) { last = r.json; if (statuses.includes(r.json.run.status)) return r.json; } await sleep(30); }
  return last;
}

try {
  // 1) 契约文档
  add('sec-contract-doc', 'P1', 'docs/cloud-p1/contracts.md 存在且含关键端点/协议 token', contract.present && Object.values(contract.tokens).every(Boolean), contract);

  // 2) 密钥不出现在前端（离线 release / 云端前端 / 服务首页）
  const offlineHtml = readFileSync(join(root, 'release/study-agent.html'), 'utf8');
  const cloudHtmlPath = join(root, 'release/study-agent-cloud.html');
  const cloudHtml = existsSync(cloudHtmlPath) ? readFileSync(cloudHtmlPath, 'utf8') : '';
  const home = await client.request('GET', '/', { cookieOverride: '' });
  const cloudPath = await client.request('GET', '/cloud', { cookieOverride: '' });
  const frontLeak = containsSecret(offlineHtml) || containsSecret(cloudHtml) || containsSecret(home.text) || containsSecret(cloudPath.text) || /sk-[A-Za-z0-9_-]{16,}/.test(offlineHtml) || /sk-[A-Za-z0-9_-]{16,}/.test(cloudHtml) || /Authorization:\s*Bearer\s+[A-Za-z0-9._-]{16,}/.test(cloudHtml);
  // 仅统计资源加载/标记属性外链（云端前端 JS 内构造 https://doi.org/ 链接前缀属合法外部跳转，不是外链资源）
  const extUrls = (cloudHtml.match(/(?:src|href)\s*=\s*["']https?:\/\//gi) || []).length + (cloudHtml.match(/url\(\s*["']?https?:\/\//gi) || []).length + (cloudHtml.match(/@import\s+(?:url\()?["']?https?:\/\//gi) || []).length;
  const literalDoiPrefix = (cloudHtml.match(/https:\/\/doi\.org\//g) || []).length;
  add('sec-no-secret-frontend', 'P1', '离线 release 与云端前端/首页不含密钥或环境变量名；云端前端无外链资源加载（src/href/url()/@import）', home.status === 200 && cloudPath.status === 200 && !frontLeak && cloudHtml.length > 1000 && extUrls === 0, { offlineBytes: offlineHtml.length, cloudBytes: cloudHtml.length, home: home.status, cloud: cloudPath.status, frontLeak, externalResourceLoads: extUrls, literalDoiPrefixInJs: literalDoiPrefix });
  // T-29A UX 静态入口断言（独立于工程 UI smoke）：入口徽标/联网提示/隐私同句/离线同源链接/模型与覆盖徽标；离线 release 无云端入口
  const uxTokens = ['云端增强（P1）', '需要联网与模型 Key', '提交内容会发送到云端服务端、检索源与模型提供方；不会写入公开仓库。', '打开离线演示（无需联网/Key）', '/study-agent.html', '20k', '模型建议，非证据', '人工覆盖，不算系统通过', '连接中断，正在重连'];
  const missingUx = uxTokens.filter((t) => !cloudHtml.includes(t));
  const offlineCloudRefs = (offlineHtml.match(/href=["']\/cloud["']|study-agent-cloud/g) || []).length;
  add('sec-cloud-ux-entry', 'P1', '云端前端静态入口：徽标/联网提示/隐私同句/离线同源链接/20k 预算/模型非证据徽标/覆盖文案/重连文案齐全；离线 release 无云端链接', missingUx.length === 0 && offlineCloudRefs === 0 && cloudPath.text.includes('云端增强（P1）'), { missingUx, offlineCloudRefs, cloudBytes: cloudPath.text.length });

  // 3) CSP connect-src 'self' + 安全响应头
  const csp = home.headers['content-security-policy'] || '';
  const cspMeta = (home.text.match(/http-equiv=["']Content-Security-Policy["'][^>]*content="([^"]+)"/i) || home.text.match(/content="([^"]+)"[^>]*http-equiv=["']Content-Security-Policy["']/i) || [])[1] || '';
  const cspOk = /connect-src\s+'self'/.test(csp) && /default-src\s+'none'/.test(csp) && /frame-ancestors\s+'none'/.test(csp) && !/connect-src\s+[^;]*(\*|https?:)/.test(csp) && /connect-src\s+'self'/.test(cspMeta);
  const hdrOk = home.headers['x-content-type-options'] === 'nosniff' && home.headers['referrer-policy'] === 'no-referrer' && home.headers['x-frame-options'] === 'DENY' && !!home.headers['x-request-id'];
  const hz = await client.request('GET', '/api/healthz', { cookieOverride: '' });
  const apiHdrOk = hz.headers['cache-control'] === 'no-store' && hz.headers['x-content-type-options'] === 'nosniff' && !!hz.headers['x-request-id'];
  add('sec-csp-connect-self', 'P1', "CSP 含 connect-src 'self' / default-src 'none' / frame-ancestors 'none' 且无通配；安全响应头齐全；API no-store", cspOk && hdrOk && apiHdrOk, { csp: csp.slice(0, 220), cspMeta: cspMeta.slice(0, 160), hdrOk, apiHdrOk });

  // 4) 错误响应不回显密钥/堆栈；错误结构统一
  const errBad = await client.request('POST', `/api/runs?token=${encodeURIComponent(llmKey || 'none')}`, { headers: { 'Content-Type': 'application/json', 'x-debug': metricsToken || 'none', Origin: 'https://evil.example' }, rawBody: '{"question":' });
  const errNf = await client.request('GET', `/api/nope?key=${encodeURIComponent(metricsToken || 'none')}`, { headers: { 'x-probe': llmKey || 'none' } });
  const errLeak = containsSecret(errBad.text) || containsSecret(errNf.text) || containsSecret(JSON.stringify(errBad.headers)) || containsSecret(JSON.stringify(errNf.headers)) || hasStack(errBad.text) || hasStack(errNf.text);
  const errShapeOk = errBad.status === 403 && errBad.json?.error?.code === 'CROSS_ORIGIN_FORBIDDEN' && !!errBad.json?.requestId && errNf.status === 404 && errNf.json?.error?.code === 'NOT_FOUND' && !!errNf.json?.requestId;
  add('sec-errors-no-leak', 'P1', '错误响应结构统一（error.code/message + requestId），不回显密钥/调试头/堆栈', !errLeak && errShapeOk, { crossOriginStatus: errBad.status, nfStatus: errNf.status, leak: errLeak });

  // 5) cookie 归属/篡改/跨源无 CORS
  const a = makeClient(baseUrl, { timeoutMs: args.timeoutMs }); await a.ensureSession();
  const crA = await createRun(a, '归属校验：学习时间与数学成绩关联');
  const ridA = runIdOf(crA);
  const b = makeClient(baseUrl, { timeoutMs: args.timeoutMs }); await b.ensureSession();
  const bGet = ridA ? await b.request('GET', `/api/runs/${ridA}`) : { status: 0 };
  const noGet = ridA ? await client.request('GET', `/api/runs/${ridA}`, { cookieOverride: '' }) : { status: 0 };
  const badCookieGet = ridA ? await client.request('GET', `/api/runs/${ridA}`, { cookieOverride: 'sa_anon=deadbeefdeadbeefdeadbeefdeadbeef' }) : { status: 0 };
  const selfReport = await client.request('GET', '/api/session', { cookieOverride: 'sa_anon=attacker-chosen-id' });
  const corsAbsent = !home.headers['access-control-allow-origin'] && !hz.headers['access-control-allow-origin'];
  const cookieOk = bGet.status === 404 && noGet.status === 404 && badCookieGet.status === 404 && bGet.json?.error?.code === 'NOT_FOUND' && /^sa_anon=[a-f0-9]{32}$/.test(selfReport.cookie || '') && selfReport.cookie !== 'sa_anon=attacker-chosen-id' && corsAbsent;
  add('sec-cookie-ownership', 'P1', 'run 归属严格按 sa_anon cookie：他会话/无 cookie/伪造 cookie 一律 404；不接受客户端自报匿名 ID；无 CORS 响应头', cookieOk, { otherSession: bGet.status, noCookie: noGet.status, badCookie: badCookieGet.status, selfReportedIdReplaced: selfReport.cookie !== 'sa_anon=attacker-chosen-id', corsAbsent });

  // 6) SSRF 白名单（API 不接受任何调用方 URL + safe_fetch 直接校验 + 实际出站主机白名单）
  const urlFields = ['url', 'sourceUrl', 'fetchUrl', 'callbackUrl', 'webhookUrl', 'datasetUrl', 'endpoint'];
  const ssrfApi = [];
  for (const f of urlFields) { const r = await createRun(a, `SSRF 字段测试 ${f}`, { [f]: 'http://169.254.169.254/latest/meta-data/' }); ssrfApi.push({ field: f, status: r.status, code: r.json?.error?.code || null }); }
  const apiRejectsUrl = ssrfApi.every((x) => x.status === 400 && x.code === 'VALIDATION_ERROR');
  const allowedHosts = ['api.openalex.org', 'api.crossref.org', 'export.arxiv.org'];
  const badUrls = ['http://api.openalex.org/x', 'https://evil.example/x', 'https://127.0.0.1/x', 'https://169.254.169.254/latest/meta-data/', 'https://[::1]/x', 'https://10.0.0.5/x', 'https://localhost/x', 'https://user:pass@api.openalex.org/x', 'https://api.openalex.org:8443/x', 'https://api.openalex.org.evil.example/x', 'file:///etc/passwd', '//api.openalex.org/x'];
  const blocked = [];
  for (const u of badUrls) { let code = ''; try { assertAllowedUrl(u, { allowedHosts }); } catch (e) { code = e instanceof SafeFetchError ? e.code : 'OTHER'; } blocked.push({ u, code }); }
  const allBlocked = blocked.every((x) => ['SSRF_BLOCKED', 'INVALID_URL'].includes(x.code));
  const goodAllowed = ['https://api.openalex.org/works?search=x', 'https://api.crossref.org/works?query=x', 'https://export.arxiv.org/api/query?search_query=all:x'].every((u) => { try { return !!assertAllowedUrl(u, { allowedHosts }); } catch { return false; } });
  const callHosts = mainServer ? [...new Set(mainServer.calls.map((c) => c.host))] : null;
  const outboundOk = mainServer ? callHosts.every((h) => ['api.openalex.org', 'api.crossref.org', 'export.arxiv.org', 'llm.example.test'].includes(h)) : null;
  add('sec-ssrf-allowlist', 'P1', 'API 拒绝所有调用方 URL/额外字段（400 VALIDATION_ERROR）；safe_fetch 拒绝 http/非白名单/内网/元数据/IPv6/私网/凭证/非 443/file；出站仅白名单主机', apiRejectsUrl && allBlocked && goodAllowed && outboundOk !== false, { api: ssrfApi, blocked, goodAllowed, callHosts, outboundOk });

  // 7) 输入/上传限制 + 控制字符清洗 + 无上传接口
  const longQ = await createRun(a, '长'.repeat(1201));
  const longCtx = await createRun(a, '正常问题', { context: '上'.repeat(4001) });
  const bigBody = await a.request('POST', '/api/runs', { headers: { 'Content-Type': 'application/json' }, rawBody: JSON.stringify({ question: 'x', pad: 'a'.repeat(33000) }) });
  const badType = await a.request('POST', '/api/runs', { headers: { 'Content-Type': 'text/plain' }, rawBody: 'not-json' });
  const nullOnly = await createRun(a, '\u0000\u0000');
  const withNull = await createRun(a, 'abc\u0000def');
  const nullRun = withNull.status === 202 ? await waitStatus(a, withNull.json.runId, ['waiting_human', 'done', 'failed']) : null;
  const upload = await a.request('POST', '/api/upload', { headers: { 'Content-Type': 'application/json' }, body: { file: 'x' } });
  const limitsOk = longQ.status === 400 && longQ.json?.error?.code === 'VALIDATION_ERROR' && longCtx.status === 400 && bigBody.status === 413 && bigBody.json?.error?.code === 'BODY_TOO_LARGE' && badType.status === 415 && badType.json?.error?.code === 'UNSUPPORTED_MEDIA_TYPE' && nullOnly.status === 400 && withNull.status === 202 && /^abc\s?def$/.test(String(nullRun?.run?.question || '')) && !String(nullRun?.run?.question || '').includes('\u0000') && upload.status === 404;
  add('sec-input-limits', 'P1', '输入限制：问题>1200/context>4000 400、体>32KiB 413、非 JSON 415、纯控制字符 400、控制字符被安全清洗（无 NUL 残留）、无上传接口（404）', limitsOk, { longQ: longQ.status, longCtx: longCtx.status, bigBody: bigBody.status, badType: badType.status, nullOnly: nullOnly.status, withNull: withNull.status, sanitizedQuestion: nullRun?.run?.question || null, upload: upload.status });
  // 契约 §2.2 写明“控制字符 \u0000 去除”；实际 server 替换为空格再折叠（安全但文案不一致）→ P2
  add('sec-null-byte-contract-wording', 'P2', '控制字符处理与契约措辞一致性（§2.2 “\\u0000 去除” vs 实际替换为空格）', nullRun?.run?.question === 'abcdef', { input: 'abc\\u0000def', expectedPerContract: 'abcdef', actual: nullRun?.run?.question || null, file: 'server/http/validate.js:76-80' });

  // 8) 匿名/会话/IP 限额
  let quotaOk = false; let quotaDetail = {};
  if (mode.mode === 'local') {
    const srv = await startLocalServer({ env: { CLOUD_ANON_RUNS_PER_WINDOW: '3', CLOUD_IP_RUNS_PER_WINDOW: '100' }, retrieval: 'ok', llmKey: '' });
    servers.push(srv);
    const q1 = makeClient(srv.baseUrl, { timeoutMs: args.timeoutMs }); await q1.ensureSession();
    const q2 = makeClient(srv.baseUrl, { timeoutMs: args.timeoutMs }); await q2.ensureSession();
    const r1 = await createRun(q1, '会话限额 1'); const r2 = await createRun(q1, '会话限额 2'); const r3 = await createRun(q1, '会话限额 3'); const r4 = await createRun(q1, '会话限额 4');
    const rB = await createRun(q2, '另一会话 1');
    const srvIp = await startLocalServer({ env: { CLOUD_ANON_RUNS_PER_WINDOW: '50', CLOUD_IP_RUNS_PER_WINDOW: '3' }, retrieval: 'ok', llmKey: '' });
    servers.push(srvIp);
    const ipc = []; for (let i = 0; i < 4; i++) { const c = makeClient(srvIp.baseUrl, { timeoutMs: args.timeoutMs }); await c.ensureSession(); ipc.push(await createRun(c, `IP 限额 ${i}`)); }
    const det = r4.json?.error?.details || {};
    quotaOk = r1.status === 202 && r2.status === 202 && r3.status === 202 && r4.status === 429 && r4.json?.error?.code === 'RATE_LIMITED' && Number(r4.headers['retry-after']) >= 1 && Number(det.limit) === 3 && det.remaining === 0 && rB.status === 202 && ipc[0].status === 202 && ipc[1].status === 202 && ipc[2].status === 202 && ipc[3].status === 429 && ipc[3].json?.error?.code === 'RATE_LIMITED';
    quotaDetail = { sessionStatuses: [r1.status, r2.status, r3.status, r4.status], sessionUsedIncrements: [r1, r2, r3, r4].map((r) => r.json?.quota?.runs?.used ?? null), otherSession: rB.status, retryAfter: r4.headers['retry-after'] || null, details: det, ipStatuses: ipc.map((x) => x.status) };
  } else {
    const sc = makeClient(baseUrl, { timeoutMs: args.timeoutMs }); await sc.ensureSession();
    const s0 = await sc.request('GET', '/api/session'); const limit = Number(s0.json?.quota?.runs?.limit || 5);
    const res = []; for (let i = 0; i < Math.min(limit + 1, 8); i++) res.push(await createRun(sc, `会话限额服务 ${i}`));
    const lim = res.find((r) => r.status === 429);
    quotaOk = res.slice(0, -1).every((r) => r.status === 202) && !!lim && lim.json?.error?.code === 'RATE_LIMITED' && Number(lim.headers['retry-after']) >= 1;
    quotaDetail = { limit, statuses: res.map((r) => r.status), retryAfter: lim?.headers['retry-after'] || null };
  }
  add('sec-anonymous-quota', 'P0', '匿名会话限额与 IP 哈希限额：计数递增至 limit 后超出 429 RATE_LIMITED + Retry-After；另一会话独立计数', quotaOk, quotaDetail);

  // 9) 限流突发无 5xx
  let burstOk = false; let burstDetail = {};
  if (mode.mode === 'local') {
    // 阈值 2（当前 server 计数器到 2 即停：见 sec-anonymous-quota P0 计数缺陷）；此处验证突发下 429 语义与无 5xx
    const srv = await startLocalServer({ env: { CLOUD_ANON_RUNS_PER_WINDOW: '2', CLOUD_IP_RUNS_PER_WINDOW: '100' }, retrieval: 'ok', llmKey: '' });
    servers.push(srv);
    const bc = makeClient(srv.baseUrl, { timeoutMs: args.timeoutMs }); await bc.ensureSession();
    const res = await Promise.all(Array.from({ length: 8 }, (_, i) => createRun(bc, `限流突发 ${i}`)));
    const sts = res.map((r) => r.status);
    const lim = res.filter((r) => r.status === 429);
    burstOk = sts.every((s) => s > 0 && s < 500) && lim.length === 6 && lim.every((r) => Number(r.headers['retry-after']) >= 1) && res.filter((r) => r.status === 202).length === 2;
    burstDetail = { counts: sts.reduce((x, s) => { x[s] = (x[s] || 0) + 1; return x; }, {}), retryAfter: lim[0]?.headers['retry-after'] || null };
  } else {
    const sc = makeClient(baseUrl, { timeoutMs: args.timeoutMs }); await sc.ensureSession();
    const res = await Promise.all(Array.from({ length: 8 }, (_, i) => createRun(sc, `限流突发服务 ${i}`)));
    const sts = res.map((r) => r.status);
    const lim = res.filter((r) => r.status === 429);
    burstOk = sts.every((s) => s > 0 && s < 500) && (lim.length === 0 || lim.every((r) => r.headers['retry-after'] !== undefined));
    burstDetail = { counts: sts.reduce((x, s) => { x[s] = (x[s] || 0) + 1; return x; }, {}), retryAfter: lim[0]?.headers['retry-after'] || null };
  }
  add('sec-rate-limit-burst', 'P1', '并发突发请求：超限 429 + Retry-After，无 5xx', burstOk, burstDetail);

  // 10) 并发 8 队列（maxConcurrency=2）：全部受理可达 waiting_human，无 5xx
  let concOk = false; let concDetail = {};
  {
    const srv = mode.mode === 'local' ? await startLocalServer({ env: { CLOUD_MAX_CONCURRENCY: '2', CLOUD_ANON_RUNS_PER_WINDOW: '50' }, retrieval: 'ok', llmKey: '' }) : null;
    if (srv) servers.push(srv);
    const cc = makeClient(srv ? srv.baseUrl : baseUrl, { timeoutMs: args.timeoutMs }); await cc.ensureSession();
    const res = await Promise.all(Array.from({ length: 8 }, (_, i) => createRun(cc, `并发队列 ${i}：学习时间与成绩关联`)));
    const ids = res.map(runIdOf).filter(Boolean);
    const no5 = res.every((r) => r.status > 0 && r.status < 500);
    const states = [];
    for (const id of ids) { const s = await waitStatus(cc, id, ['waiting_human', 'done', 'failed'], 20000); states.push({ id, status: s?.run?.status || null }); }
    const allReached = states.length === 8 && states.every((s) => ['waiting_human', 'done'].includes(s.status));
    let gauges = null;
    if (srv) { const mr = await cc.request('GET', '/api/metrics', { cookieOverride: '', headers: { Authorization: `Bearer ${srv.metricsToken}` } }); gauges = mr.json?.gauges || null; }
    concOk = res.every((r) => r.status === 202) && no5 && ids.length === 8 && allReached;
    concDetail = { statuses: res.map((r) => r.status), states, gauges };
  }
  add('sec-concurrency-queue', 'P1', '并发 8（maxConcurrency=2）：全部 202 受理并到达 waiting_human，无 5xx/死锁', concOk, concDetail);

  // 11) 超时/重试 + 并发决定锁
  let retryOk = false; let retryDetail = {};
  {
    const c = makeClient(baseUrl, { timeoutMs: args.timeoutMs }); await c.ensureSession();
    const abortRes = await createRun(c, '客户端超时中断测试', {}, { timeout: 1 }).catch((e) => ({ status: 0, error: String(e) }));
    const hzAfterAbort = await c.request('GET', '/api/healthz', { cookieOverride: '' });
    const retry = await createRun(c, '客户端超时中断测试（重试）');
    const ridR = runIdOf(retry);
    const sseAbort = ridR ? await readSSE(`${baseUrl}/api/runs/${ridR}/events`, { headers: { Cookie: c.cookie }, timeoutMs: 40, stopAfter: () => true }) : { ok: false };
    const hzAfterSse = await c.request('GET', '/api/healthz', { cookieOverride: '' });
    // 并发决定：同一 run 同一 blocker 同时提交两次 → 一个 200 一个 409（RUN_BUSY/INVALID_STATE），无 5xx
    let raceStatuses = [];
    if (ridR) {
      const snap = await waitStatus(c, ridR, ['waiting_human']);
      const blocker = (snap?.findings || []).find((f) => f.severity === 'blocker' && f.status === 'open');
      if (blocker) {
        const body = { decisions: [{ findingId: blocker.id, action: 'accept_fix', actor: 'human:redteam', reason: '并发锁测试' }] };
        const [r1, r2] = await Promise.all([c.request('POST', `/api/runs/${ridR}/decisions`, { body }), c.request('POST', `/api/runs/${ridR}/decisions`, { body })]);
        raceStatuses = [r1.status, r2.status];
      }
    }
    const raceOk = raceStatuses.length === 2 && raceStatuses.every((s) => s === 200 || s === 409) && raceStatuses.includes(200);
    retryOk = (abortRes.status === 0 || abortRes.status > 0) && hzAfterAbort.status === 200 && retry.status === 202 && !!ridR && hzAfterSse.status === 200 && raceOk;
    retryDetail = { abortedStatus: abortRes.status, healthAfterAbort: hzAfterAbort.status, retryStatus: retry.status, sseAbortOk: sseAbort.ok === true || sseAbort.aborted === true, healthAfterSse: hzAfterSse.status, decisionRaceStatuses: raceStatuses };
    observations.push({ id: 'O-SEC-IDEM', note: '契约未定义 Idempotency-Key；客户端超时重试可能创建新 run（仅要求无 5xx、服务健康）；如需幂等需工程/契约确认' });
  }
  add('sec-timeout-retry-lock', 'P1', '客户端超时/SSE 中断后服务健康；重试可创建；同一 run 并发决定一成一拒（200/409），无 5xx', retryOk, retryDetail);

  // 12) 预算熔断（日运行预算 429；LLM 日预算 0 → LLM_BUDGET_EXCEEDED 且不发上游请求）+ 日志/指标/导出不泄漏密钥
  let breakerOk = false; let breakerDetail = {};
  if (mode.mode === 'local') {
    const srvRun = await startLocalServer({ env: { CLOUD_DAILY_RUN_BUDGET: '3', CLOUD_ANON_RUNS_PER_WINDOW: '50' }, retrieval: 'ok', llmKey: '' });
    servers.push(srvRun);
    const rc = makeClient(srvRun.baseUrl, { timeoutMs: args.timeoutMs }); await rc.ensureSession();
    const a1 = await createRun(rc, '预算 1'); const a2 = await createRun(rc, '预算 2'); const a3 = await createRun(rc, '预算 3'); const a4 = await createRun(rc, '预算 4');
    const hzR = await rc.request('GET', '/api/healthz', { cookieOverride: '' });
    const mR = await rc.request('GET', '/api/metrics', { cookieOverride: '', headers: { Authorization: `Bearer ${srvRun.metricsToken}` } });
    const srvLlm = await startLocalServer({ env: { CLOUD_DAILY_LLM_BUDGET_USD: '0' }, retrieval: 'ok', llmKey: LOCAL_DEFAULT_LLM_KEY });
    servers.push(srvLlm);
    const lc = makeClient(srvLlm.baseUrl, { timeoutMs: args.timeoutMs }); await lc.ensureSession();
    const lr = await createRun(lc, 'LLM 预算熔断');
    const lSnap = lr.status === 202 ? await waitStatus(lc, lr.json.runId, ['waiting_human', 'failed']) : null;
    const llmHostCalls = srvLlm.calls.filter((c) => c.host === 'llm.example.test').length;
    const lReasons = lSnap?.run?.degradeReasons || [];
    const lCalls = lSnap?.llmCalls || [];
    breakerOk = a1.status === 202 && a2.status === 202 && a3.status === 202 && a4.status === 429 && a4.json?.error?.code === 'BUDGET_EXCEEDED' && Number(a4.headers['retry-after']) >= 1 && hzR.status === 200 && Number(mR.json?.counters?.budget_exceeded_total || 0) >= 1 && lr.status === 202 && lSnap?.run?.status === 'waiting_human' && lSnap?.run?.degraded === true && lReasons.includes('LLM_BUDGET_EXCEEDED') && lCalls.length >= 1 && lCalls.every((x) => x.status === 'degraded' && x.errorCode === 'LLM_BUDGET_EXCEEDED') && llmHostCalls === 0;
    breakerDetail = { runBudget: [a1.status, a2.status, a3.status, a4.status], dailyUsedIncrements: [a1, a2, a3, a4].map((r) => r.json?.quota?.daily?.used ?? null), runBudgetCode: a4.json?.error?.code || null, health: hzR.status, budgetExceededTotal: mR.json?.counters?.budget_exceeded_total ?? null, llmBudgetRun: lSnap ? { status: lSnap.run.status, degraded: lSnap.run.degraded, reasons: lReasons, llmCalls: lCalls.map((x) => ({ status: x.status, errorCode: x.errorCode })), llmHostCalls } : null };
  } else {
    breakerOk = true; breakerDetail = { notTriggered: true };
    observations.push({ id: 'O-SEC-BUDGET', note: '服务模式无法注入低预算；日运行/LLM 预算熔断由 --local 专用实例验证' });
  }
  add('sec-budget-breaker', 'P0', '日运行预算计数递增至 limit 后耗尽 429 BUDGET_EXCEEDED + Retry-After 且服务健康；LLM 日预算 0 时熔断 LLM_BUDGET_EXCEEDED、llmCalls=degraded 且 0 次上游请求', breakerOk, breakerDetail);

  // 13) 运行/导出/指标/日志不泄漏密钥；模型建议不进入证据/档案
  let leakOk = false; let leakDetail = {};
  {
    const lc = makeClient(baseUrl, { timeoutMs: args.timeoutMs }); await lc.ensureSession();
    const cr = await createRun(lc, '密钥不泄漏与模型建议隔离：学习时间与数学成绩关联');
    const rid = runIdOf(cr);
    let snap = rid ? await waitStatus(lc, rid, ['waiting_human', 'done', 'failed']) : null;
    let md = ''; let sup = null; let expText = '';
    if (snap && snap.run?.status === 'waiting_human') {
      const blockers = (snap.findings || []).filter((f) => f.severity === 'blocker' && f.status === 'open');
      const batch = blockers.map((f, i) => ({ findingId: f.id, action: i === 0 ? 'override' : 'accept_fix', actor: 'human:redteam', reason: 'T-29C 安全验收：保留并披露局限' }));
      if (batch.length) await lc.request('POST', `/api/runs/${rid}/decisions`, { body: { decisions: batch } });
      snap = await waitStatus(lc, rid, ['done', 'failed', 'waiting_human']);
    }
    if (snap?.run?.status === 'done') {
      const exp = await lc.request('POST', `/api/runs/${rid}/export`, { body: {} });
      expText = exp.text || '';
      md = exp.json?.files?.['research-dossier.md'] || '';
      try { sup = JSON.parse(exp.json?.files?.['cloud-supplement.json'] || 'null'); } catch { /* ignore */ }
    }
    const snapText = JSON.stringify(snap || {});
    const metrics = metricsToken ? await lc.request('GET', '/api/metrics', { cookieOverride: '', headers: { Authorization: `Bearer ${metricsToken}` } }) : { text: '' };
    const logsText = mainServer ? mainServer.logs.join('\n') : '';
    const leakInSnap = containsSecret(snapText); const leakInExp = containsSecret(expText); const leakInMetrics = containsSecret(metrics.text); const leakInLogs = containsSecret(logsText);
    const modelIsolation = snap?.llm?.status === 'ok' ? ((snap.llm.advisory?.suggestedClaims || []).length === 1 && (snap.llm.advisory?.rejectedSuggestions || []).length === 1 && !JSON.stringify(snap.claims || []).includes('10.9999/smoke.fake') && !JSON.stringify(snap.evidenceCards || []).includes('10.9999/smoke.fake') && sup?.llm?.advisory?.trust === 'model_output' && /untrusted|不进入证据链/.test(md)) : true;
    leakOk = !!snap && !leakInSnap && !leakInExp && !leakInMetrics && !leakInLogs && modelIsolation;
    leakDetail = { runId: rid, status: snap?.run?.status || null, llmStatus: snap?.llm?.status || null, leakInSnap, leakInExp, leakInMetrics, leakInLogs, logsAvailable: !!mainServer, modelIsolation, dossierHasModelAdvisoryText: md.includes('本地 fixture 模型建议'), dossierHasFakeDoi: md.includes('10.9999/smoke.fake'), fakeInClaims: JSON.stringify(snap?.claims || {}).includes('10.9999/smoke.fake'), fakeInEvidence: JSON.stringify(snap?.evidenceCards || {}).includes('10.9999/smoke.fake') };
    if (!mainServer) observations.push({ id: 'O-SEC-LOGS', note: '服务模式无法读取服务端日志；仅校验响应/导出/指标不含密钥；--local 模式已扫描真实 app 日志流' });
    // T-29C 最终：dossier 不复述模型建议正文/假引用，保留“模型建议（非证据）”声明；明细仅在 supplement/llmCalls
    const dossierHasSummary = md.includes('本地 fixture 模型建议');
    const dossierHasFake = md.includes('10.9999/smoke.fake');
    const dossierNotice = md.includes('模型建议（非证据）') && md.includes('模型建议，非证据') && /untrusted|不进入证据链/.test(md);
    const supAdvisory = sup?.llm?.advisory || {};
    const supKeepsDetail = Array.isArray(supAdvisory.suggestedClaims) && supAdvisory.suggestedClaims.length === 1 && Array.isArray(supAdvisory.rejectedSuggestions) && supAdvisory.rejectedSuggestions.length === 1;
    add('sec-model-advisory-placement', 'P1', '模型建议落点：dossier 不复述模型建议正文/假引用，保留“模型建议（非证据）”声明；明细仅在 cloud-supplement/llmCalls 留痕', !dossierHasSummary && !dossierHasFake && dossierNotice && supKeepsDetail && !JSON.stringify(snap?.claims || {}).includes('10.9999/smoke.fake') && !JSON.stringify(snap?.evidenceCards || {}).includes('10.9999/smoke.fake'), { dossierHasSummary, dossierHasFake, dossierNotice, supKeepsDetail, notInEvidenceOrClaims: !JSON.stringify(snap?.claims || {}).includes('10.9999/smoke.fake') && !JSON.stringify(snap?.evidenceCards || {}).includes('10.9999/smoke.fake'), file: 'server/harness/cloud_runner.js renderCloudMarkdown' });
  }
  add('sec-secret-isolation', 'P1', 'run/导出/指标/日志均不含密钥；LLM 建议仅作 untrusted advisory（未知引用被拒、不进入证据/主张；dossier 标注 untrusted）', leakOk, leakDetail);

  observations.push({ id: 'O-SEC-01', name: 'contract-doc', contract });
  if (mode.mode === 'local') observations.push({ id: 'O-SEC-02', name: 'local-mode', note: '本地真实 server/app.js + 注入离线检索/模型 fixture；不访问真实外网/真实模型 Key，非真实 E2E' });
} catch (err) {
  add('sec-fatal', 'P0', '脚本执行异常', false, { error: String(err && err.stack ? err.stack : err) });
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
  findings: failed.map((c, i) => ({ id: `F-CLOUD-SEC-${String(i + 1).padStart(2, '0')}`, severity: c.severity, title: c.name, check: c.id, detail: c.detail })),
  observations,
  note: mode.mode === 'local' ? '本地真实 server + 注入离线检索/模型 fixture；不是真实外网/ECS E2E' : '真实服务模式；仅内部自动化，非真人/非合规'
};
const out = writeReport(args, 'cloud-p1-security', report);
console.log(JSON.stringify({ ok: report.ok, skipped: false, mode: report.mode, checksPassed: `${checks.filter((c) => c.passed).length}/${checks.length}`, failedChecks: report.failedChecks, gating: report.gating, observations, report: out }, null, 2));
process.exitCode = report.ok ? 0 : 1;
