import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCloudApp } from '../server/app.js';
import { loadConfig } from '../server/config.js';
import { parseOpenAlexResponse } from '../server/adapters/retrieval/openalex.js';

// 云端 P1 真实 Chrome UI 验收（fixture 注入，不访问真实外网/模型）：
// 入口/匿名额度三栏闸门/SSE/模型 advisory/人工决定/导出/320px 无横向溢出/零控制台错误/零外部请求。
// 用法：node scripts/cloud_ui_smoke.mjs
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const OA = { results: [{ id: 'https://openalex.org/W9101', doi: 'https://doi.org/10.1234/ui.1001', display_name: 'Study time and mathematics achievement: an observational analysis', publication_year: 2024, authorships: [{ author: { display_name: 'Ada Lovelace' } }], primary_location: { source: { display_name: 'Journal of Learning Analytics' }, landing_page_url: 'https://example.org/ui/1001' }, abstract_inverted_index: { 'This': [0], 'study': [1], 'examines': [2], 'study': [3], 'time': [4], 'and': [5], 'mathematics': [6], 'achievement': [7], 'in': [8], 'observational': [9], 'data.': [10] } }] };
const CR = { message: { items: [{ DOI: '10.1234/ui.1001', title: ['Study time and mathematics achievement: an observational analysis'], author: [{ given: 'Ada', family: 'Lovelace' }], issued: { 'date-parts': [[2024]] }, 'container-title': ['Journal of Learning Analytics'], URL: 'https://example.org/ui/cr1001', abstract: '<jats:p>Longer Crossref abstract about study time and mathematics achievement.</jats:p>' }, { DOI: '10.1234/ui.2002', title: ['Second record on student outcomes'], author: [{ given: 'Marie', family: 'Curie' }], issued: { 'date-parts': [[2020]] }, 'container-title': ['Research Methods Quarterly'], URL: 'https://example.org/ui/cr2002', abstract: '<jats:p>Second record abstract.</jats:p>' }] } };
const ARXIV = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom"><entry><id>http://arxiv.org/abs/2409.13740v1</id><published>2024-09-17T00:00:00Z</published><title>Language agents achieve superhuman synthesis of scientific knowledge</title><summary>PaperQA2 uses tools and evidence gathering for scientific literature question answering.</summary><author><name>FutureHouse Authors</name></author></entry></feed>`;
const validId = parseOpenAlexResponse(OA, { retrievedAt: '2026-12-20T00:00:00.000Z' })[0].id;
const llmText = JSON.stringify({ summary: 'UI 模型建议（untrusted）', suggestedClaims: [{ text: `基于真实检索记录的草稿建议 [${validId}]`, evidenceIds: [validId] }, { text: '编造引用 10.9999/ui.fake', evidenceIds: [validId] }], reviewNotes: ['建议核对全文与样本局限'] });
const json = (data) => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } });
function sse(text) { const enc = new TextEncoder(); const stream = new ReadableStream({ start(c) { for (const p of [text.slice(0, 50), text.slice(50)]) c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`)); c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 50, completion_tokens: 20 } })}\n\n`)); c.enqueue(enc.encode('data: [DONE]\n\n')); c.close(); } }); return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } }); }
const fetchImpl = async (url) => { const u = new URL(String(url)); if (u.hostname === 'api.openalex.org') return json(OA); if (u.hostname === 'api.crossref.org') return json(CR); if (u.hostname === 'export.arxiv.org') return new Response(ARXIV, { status: 200 }); if (u.hostname === 'llm.example.test') return sse(llmText); throw new Error('unexpected ' + u.hostname); };

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
class CDP {
  constructor(wsUrl) { this.ws = new WebSocket(wsUrl); this.nextId = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() { await new Promise((res, rej) => { this.ws.addEventListener('open', () => res()); this.ws.addEventListener('error', (e) => rej(new Error('ws error'))); }); this.ws.addEventListener('message', (ev) => { let msg; try { msg = JSON.parse(ev.data); } catch { return; } if (msg.id) { const p = this.pending.get(msg.id); if (!p) return; this.pending.delete(msg.id); if (p.timer) clearTimeout(p.timer); if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`)); else p.resolve(msg.result); return; } for (const fn of this.handlers.get(msg.method) || []) { try { fn(msg.params, msg.sessionId); } catch {} } }); }
  on(method, fn) { const list = this.handlers.get(method) || []; list.push(fn); this.handlers.set(method, list); }
  send(method, params = {}, sessionId) { const id = this.nextId++; const payload = { id, method, params }; if (sessionId) payload.sessionId = sessionId; return new Promise((resolve, reject) => { const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method} timeout`)); }, 20000); this.pending.set(id, { resolve, reject, method, timer }); try { this.ws.send(JSON.stringify(payload)); } catch (e) { clearTimeout(timer); this.pending.delete(id); reject(e); } }); }
  close() { try { this.ws.close(); } catch {} }
}

const tmpData = mkdtempSync(join(tmpdir(), 'rh-cloud-ui-data-'));
const profileDir = mkdtempSync(join(tmpdir(), 'rh-cloud-ui-prof-'));
const env = { DATA_DIR: tmpData, CLOUD_METRICS_TOKEN: 'ui-metrics-token', LLM_KEY: 'ui-llm-key-not-real', LLM_BASE_URL: 'https://llm.example.test/v1', LLM_MODEL: 'ui-model', CLOUD_LLM_INPUT_USD_PER_1K: '1', CLOUD_LLM_OUTPUT_USD_PER_1K: '2', CLOUD_LLM_MAX_RETRIES: '0', CLOUD_RETRIEVAL_RETRIES: '0', CLOUD_RETRIEVAL_MIN_INTERVAL_OPENALEX_MS: '0', CLOUD_RETRIEVAL_MIN_INTERVAL_CROSSREF_MS: '0', CLOUD_RETRIEVAL_MIN_INTERVAL_ARXIV_MS: '0' };
const config = loadConfig(env, { root, dataDir: tmpData });
const app = createCloudApp({ root, config, fetchImpl, logStream: { write() {} }, sleep: async () => {} });
await app.listen(0, '127.0.0.1');
const base = `http://127.0.0.1:${app.port}`;
const chromeBin = existsSync('/opt/google/chrome/chrome') ? '/opt/google/chrome/chrome' : '/usr/bin/google-chrome-stable';
const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--disable-background-networking', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let chromeErr = '';
chrome.stderr.on('data', (d) => { chromeErr = (chromeErr + d.toString()).slice(-2000); });
let cdp = null;
let sendPageRef = null;
const result = { ok: false, checks: [], consoleErrors: [], pageExceptions: [], requests: [] };
function check(id, ok, detail) { result.checks.push({ id, ok: !!ok, detail: detail ?? '' }); if (!ok) console.error('FAIL', id, detail ?? ''); }
try {
  const portFile = join(profileDir, 'DevToolsActivePort');
  const t0 = Date.now();
  while (!existsSync(portFile)) { if (Date.now() - t0 > 20000) throw new Error('chrome start timeout ' + chromeErr); await sleep(50); }
  const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
  cdp = new CDP(`ws://127.0.0.1:${Number(lines[0])}${lines[1]}`);
  await cdp.open();
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const attached = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const sid = attached.sessionId;
  const sendPage = (method, params = {}) => cdp.send(method, params, sid);
  sendPageRef = sendPage;
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') result.consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); });
  cdp.on('Runtime.exceptionThrown', (p) => result.pageExceptions.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'exception'));
  cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) result.requests.push(p.request.url); });
  await sendPage('Page.enable'); await sendPage('Runtime.enable'); await sendPage('Network.enable'); await sendPage('Log.enable');
  async function evaluate(expr) { const res = await sendPage('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }); if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text); return res.result?.value; }
  async function waitFor(expr, desc, timeout = 15000) { const st = Date.now(); let last = ''; while (Date.now() - st < timeout) { try { if (await evaluate(`Boolean(${expr})`)) return true; } catch (e) { last = e.message; } await sleep(60); } throw new Error(`timeout ${desc} ${last}`); }
  async function setViewport(w, h) { await sendPage('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w <= 420 }); await sleep(80); }
  await setViewport(1440, 900);
  await sendPage('Page.navigate', { url: `${base}/cloud` });
  await waitFor("document.readyState === 'complete' && document.getElementById('quotaText') && document.getElementById('quotaText').textContent.includes('匿名额度') && !document.getElementById('quotaText').textContent.includes('加载中')", 'initial render', 15000);
  const init = await evaluate(`(() => ({ title: document.title, quota: document.getElementById('quotaText').textContent, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, ids: ['cloudQuestion','btnCloudRun','quotaText','degradeBanner','streamLog','sourcesList','llmAdvisory','gateDecision','gateClaims','gateReview','btnSubmitDecisions','btnCloudExport'].every(id => !!document.getElementById(id)) }))()`);
  check('initial-render', init.ids && init.title.includes('Study Agent') && init.quota.includes('匿名额度'), init);
  check('initial-no-overflow-1440', init.scrollW <= init.innerW + 1, `${init.scrollW}/${init.innerW}`);

  await evaluate(`(() => { const t = document.getElementById('cloudQuestion'); t.value = '学习时间与数学成绩的观察性关联如何表述？'; t.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('runForm').requestSubmit(); return true; })()`);
  await waitFor("document.getElementById('btnSubmitDecisions') && !document.getElementById('btnSubmitDecisions').disabled && document.querySelectorAll('#sourcesList .source-card').length >= 3", 'waiting gate render', 20000);
  const gateInfo = await evaluate(`(() => ({ status: document.getElementById('cloudStatus').textContent, sources: document.querySelectorAll('#sourcesList .source-card').length, sourceBadges: Array.from(document.querySelectorAll('#sourcesList .badge')).slice(0,6).map(x => x.textContent), llm: document.getElementById('llmChip').textContent, llmText: document.getElementById('llmAdvisory').textContent.slice(0, 220), bannerHidden: document.getElementById('degradeBanner').hidden, gate: document.getElementById('gateSummary').textContent, steps: document.querySelectorAll('#stepList .step').length, decisionItems: document.querySelectorAll('#decisionForm .decision-item').length, claims: document.querySelectorAll('#claimsList .claim-item').length, findings: document.querySelectorAll('#reviewList .finding-item').length, logLines: document.querySelectorAll('#streamLog .line').length, overflow: document.documentElement.scrollWidth - window.innerWidth }))()`);
  check('run-waiting-ui', gateInfo.sources >= 3 && gateInfo.decisionItems >= 2 && gateInfo.claims >= 4 && gateInfo.findings >= 2 && gateInfo.steps === 8 && gateInfo.bannerHidden === true, gateInfo);
  check('llm-advisory-ui', gateInfo.llmText.includes('untrusted') && gateInfo.llmText.includes('建议'), gateInfo.llmText);
  check('sse-log-ui', gateInfo.logLines >= 3, gateInfo.logLines);

  // Fill decisions: first override with reason, rest accept_fix with reason
  await evaluate(`(() => { const items = Array.from(document.querySelectorAll('#decisionForm .decision-item')); items.forEach((item, idx) => { const sel = item.querySelector('select'); const reason = item.querySelector('textarea'); sel.value = idx === 0 ? 'override' : 'accept_fix'; sel.dispatchEvent(new Event('change', { bubbles: true })); reason.value = idx === 0 ? '人工确认保留并披露局限' : '采纳审稿修改建议'; reason.dispatchEvent(new Event('input', { bubbles: true })); }); document.getElementById('btnSubmitDecisions').click(); return items.length; })()`);
  await waitFor("document.getElementById('replayChip') && document.getElementById('replayChip').textContent.includes('回放一致') && !document.getElementById('btnCloudExport').disabled", 'done render', 20000);
  const doneInfo = await evaluate(`(() => ({ status: document.getElementById('cloudStatus').textContent, replay: document.getElementById('replayChip').textContent, exportEnabled: !document.getElementById('btnCloudExport').disabled, gate: document.getElementById('gateSummary').textContent, stepDone: document.querySelectorAll('#stepList .step.done').length, decisionText: document.getElementById('decisionForm').textContent.slice(0, 200), overflow: document.documentElement.scrollWidth - window.innerWidth }))()`);
  check('done-ui-replay', doneInfo.status.includes('已完成') && doneInfo.replay.includes('回放一致') && doneInfo.exportEnabled && doneInfo.stepDone >= 7, doneInfo);

  await evaluate(`(() => { document.getElementById('btnCloudExport').click(); return true; })()`);
  await waitFor("document.querySelectorAll('#exportFiles .export-file').length === 3", 'export ui', 15000);
  const expInfo = await evaluate(`(() => ({ files: Array.from(document.querySelectorAll('#exportFiles .ef-name')).map(x => x.textContent), message: document.getElementById('exportMessage').textContent, exportSectionOverflow: document.documentElement.scrollWidth - window.innerWidth }))()`);
  check('export-ui-3-files', expInfo.files.length === 3 && expInfo.files.includes('research-dossier.md') && expInfo.message.includes('导出完成'), expInfo);

  await setViewport(320, 720);
  await sleep(200);
  const mobile = await evaluate(`(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, gateCols: getComputedStyle(document.querySelector('.gate-grid')).gridTemplateColumns, bodyOverflow: document.documentElement.scrollWidth - window.innerWidth }))()`);
  check('mobile-320-no-horizontal-overflow', mobile.bodyOverflow <= 1, mobile);
  const requests = result.requests.filter((u) => u.startsWith('http://') || u.startsWith('https://'));
  const external = requests.filter((u) => !u.startsWith(base));
  check('zero-external-requests', external.length === 0, external);
  check('zero-console-errors', result.consoleErrors.length === 0, result.consoleErrors);
  check('zero-page-exceptions', result.pageExceptions.length === 0, result.pageExceptions);
  result.ok = result.checks.every((c) => c.ok);
} catch (err) {
  result.error = err?.message || String(err);
  try {
    result.debug = {
      status: await sendPageRef('Runtime.evaluate', { expression: "({ status: document.getElementById('cloudStatus').textContent, msg: document.getElementById('progressMessage').textContent, gate: document.getElementById('gateSummary').textContent, sources: document.getElementById('sourcesSummary').textContent, log: document.getElementById('streamLog').textContent.slice(-1500), btnDisabled: document.getElementById('btnSubmitDecisions').disabled, formText: document.getElementById('decisionForm').textContent.slice(0,500) })", returnByValue: true }).then(r => r.result?.value).catch(e => String(e)),
      db: (() => { try { return app.store.listArtifacts ? app.store.db.prepare('SELECT id,status,error_json,mode,degraded,degrade_reasons_json,llm_json,retrieval_json FROM runs ORDER BY created_at DESC LIMIT 1').get() : null; } catch (e) { return String(e); } })()
    };
  } catch {}
} finally {
  if (cdp) cdp.close();
  try { chrome.kill('SIGKILL'); } catch {}
  try { await app.close({ drainMs: 1000 }); } catch {}
  try { rmSync(tmpData, { recursive: true, force: true }); rmSync(profileDir, { recursive: true, force: true }); } catch {}
}
console.log(JSON.stringify(result, null, 2));
process.exit(result.ok ? 0 : 1);
