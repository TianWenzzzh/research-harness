// T-29C 云端 P1 证据与门控验收（对齐 docs/cloud-p1/contracts.md cloud-p1/0.1）。
// 用法：CLOUD_BASE_URL=https://host node tests/redteam/cloud-p1-evidence.mjs
//      或 node tests/redteam/cloud-p1-evidence.mjs --local（本地真实 server/app.js + 注入离线检索/模型 fixture；不访问真实外网/真实 Key）
// 口径：内部自动化（非真人）；无服务且未 --local 时明确 SKIP（ok:null, skipped:true）；P0/P1 失败退出 1，P2 记录。
// 真实外网检索/真实模型 Key/2C4G：无环境时明确未跑，不编造。
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { exportCloudRun } from '../../server/harness/cloud_runner.js';
import {
  parseArgs, resolveMode, loadContract, skipReport, writeReport, startLocalServer, makeClient,
  readSSE, parseEventData, waitForRun, sleep, root,
  LOCAL_DEFAULT_METRICS_TOKEN, LOCAL_DEFAULT_LLM_KEY
} from './cloud-p1-lib.mjs';

const args = parseArgs();
const mode = resolveMode(args);
const QUESTIONS = [
  { id: 'Q1', question: 'UCI Student Performance 数据集中，学习时间（studytime）与数学最终成绩 G3 的观察性关联是什么？请给出公开可核验来源。' },
  { id: 'Q2', question: 'Keselman et al. (1998) 关于教育研究者 ANOVA/MANOVA/ANCOVA 统计实践的主要结论是什么？请给出 DOI 或公开来源。' },
  { id: 'Q3', question: '世界卫生组织（WHO）2020 年身体活动与久坐行为指南对成年人每周中等强度活动量的建议是什么？请给出公开来源。' }
];
if (mode.mode === 'skip') {
  skipReport(args, 'cloud-p1-evidence', {
    realE2E: { status: 'not-run', reason: '无 CLOUD_BASE_URL 且未 --local；真实外网检索/模型 Key/2C4G 未运行，不编造' },
    realQuestions: QUESTIONS.map((q) => ({ ...q, status: 'not-run', reason: '无服务/网络/Key；未运行' })),
    note: '真实任务端到端需在部署环境实测；本次明确未运行'
  });
  process.exit(0);
}

const contract = loadContract();
const checks = [];
const observations = [];
const add = (id, severity, name, passed, detail) => checks.push({ id, severity, name, passed: !!passed, detail });
const servers = [];
let baseUrl = ''; let mainServer = null; let metricsToken = '';
if (mode.mode === 'local') {
  mainServer = await startLocalServer({ env: {}, retrieval: 'ok', llmKey: '', metricsToken: LOCAL_DEFAULT_METRICS_TOKEN });
  servers.push(mainServer);
  baseUrl = mainServer.baseUrl; metricsToken = mainServer.metricsToken;
} else { baseUrl = mode.baseUrl; metricsToken = process.env.CLOUD_METRICS_TOKEN || ''; }

const client = makeClient(baseUrl, { timeoutMs: args.timeoutMs });
const createRun = (c, question) => c.request('POST', '/api/runs', { body: { question } });
const runIdOf = (res) => res.json?.runId || '';
const sha = (s) => createHash('sha256').update(s).digest('hex');
const mdOf = (exp) => exp?.files?.['research-dossier.md'] || '';
const parseJsonFile = (exp, name) => { try { return JSON.parse(exp?.files?.[name] || 'null'); } catch { return null; } };
const extractDois = (text) => Array.from(new Set((String(text || '').match(/10\.\d{4,9}\/[^\s)\]"'，。；、（【《<>`]+/g) || []).map((x) => x.replace(/[.,;]+$/, '').toLowerCase())));
const extractUrls = (text) => Array.from(new Set((String(text || '').match(/https?:\/\/[^\s)\]"'，。；、（【《<>`]+/g) || []).map((x) => x.replace(/[.,;]+$/, ''))));
// 研究档案合法附加来源：UCI Student Performance 数据集 DOI（非证据卡，属数据集引用）
const DATASET_DOIS = new Set(['10.24432/c5tg7t']);
const DATASET_URLS = new Set(['https://doi.org/10.24432/c5tg7t']);
const normUrl = (u) => String(u || '').replace(/\/+$/, '').toLowerCase();
const secrets = [metricsToken, LOCAL_DEFAULT_LLM_KEY, 'local-llm-key-not-real', 'local-metrics-token-not-real'].filter((s) => s && s.length >= 6);
const containsSecret = (t) => secrets.some((s) => String(t || '').includes(s));

async function waitStatus(c, runId, statuses, timeout = 15000) {
  const deadline = Date.now() + timeout; let last = null;
  while (Date.now() < deadline) { const r = await c.request('GET', `/api/runs/${encodeURIComponent(runId)}`); if (r.status === 200 && r.json?.run) { last = r.json; if (statuses.includes(r.json.run.status)) return r.json; } await sleep(30); }
  return last;
}
async function decideAll(c, runId, { overrideFirst = false, actor = 'human:redteam' } = {}) {
  const snap = await waitStatus(c, runId, ['waiting_human']);
  const blockers = (snap?.findings || []).filter((f) => f.severity === 'blocker' && f.status === 'open');
  const decisions = blockers.map((f, i) => (overrideFirst && i === 0
    ? { findingId: f.id, action: 'override', actor, reason: 'T-29C 验收：保留原文并披露局限' }
    : { findingId: f.id, action: 'accept_fix', actor, reason: 'T-29C 验收：接受修改并保留局限' }));
  const res = await c.request('POST', `/api/runs/${encodeURIComponent(runId)}/decisions`, { body: { decisions } });
  return { snap, blockers, res };
}
async function runQuestion(c, question, { overrideFirst = false, sourceKind = 'local-injected-fixture' } = {}) {
  const t0 = Date.now();
  const created = await createRun(c, question);
  const rid = runIdOf(created);
  if (!rid) return { ok: false, created, error: 'no runId' };
  const sse = await readSSE(`${c.baseUrl}/api/runs/${rid}/events`, { headers: { Cookie: c.cookie }, timeoutMs: args.timeoutMs, stopAfter: (evs) => evs.some((e) => (e.event === 'status' || e.event === 'snapshot') && /waiting_human|done|failed/.test(e.data || '')) });
  const atGate = await waitStatus(c, rid, ['waiting_human', 'done', 'failed']);
  const gateMs = Date.now() - t0;
  const blockers = (atGate?.findings || []).filter((f) => f.severity === 'blocker' && f.status === 'open');
  const decisions = [];
  for (let i = 0; i < blockers.length; i++) {
    const f = blockers[i];
    const action = overrideFirst && i === 0 ? 'override' : 'accept_fix';
    const reason = action === 'override' ? 'T-29C 验收：保留原文并披露局限' : 'T-29C 验收：接受修改并保留局限';
    const d = await c.request('POST', `/api/runs/${rid}/decisions`, { body: { decisions: [{ findingId: f.id, action, actor: 'human:redteam', reason }] } });
    decisions.push({ findingId: f.id, action, status: d.status, code: d.json?.error?.code || null });
    await sleep(40);
  }
  const after = await waitStatus(c, rid, ['done', 'failed']);
  const doneMs = Date.now() - t0;
  const exp = await c.request('POST', `/api/runs/${rid}/export`, { body: {} });
  const totalMs = Date.now() - t0;
  const md = mdOf(exp.json);
  return { ok: true, rid, createdStatus: created.status, gateMs, doneMs, totalMs, sse, atGate, after, decisions, exp, md, bundle: parseJsonFile(exp.json, 'run-bundle.json'), sup: parseJsonFile(exp.json, 'cloud-supplement.json'), sourceKind };
}

try {
  add('ev-contract-doc', 'P1', 'docs/cloud-p1/contracts.md 存在且含关键端点/协议 token', contract.present && Object.values(contract.tokens).every(Boolean), contract);

  // 1) 3 个公开可核验问题端到端（本地真实 server + 注入离线检索 fixture + 无 LLM Key 降级）
  const runs = [];
  const cMain = makeClient(baseUrl, { timeoutMs: args.timeoutMs }); await cMain.ensureSession();
  for (let i = 0; i < QUESTIONS.length; i++) {
    const r = await runQuestion(cMain, QUESTIONS[i].question, { overrideFirst: i === 1 });
    const ev = r.after?.evidenceCards || [];
    const claims = r.after?.claims || [];
    const findings = r.after?.findings || [];
    runs.push({
      id: QUESTIONS[i].id, question: QUESTIONS[i].question, ok: r.ok, runId: r.rid || null, sourceKind: r.sourceKind,
      latencyMs: { toGate: r.gateMs || null, toDone: r.doneMs || null, total: r.totalMs || null },
      degraded: r.after?.run?.degraded ?? null, degradeReasons: r.after?.run?.degradeReasons || [],
      evidenceSource: r.after?.run?.evidenceSource || null, gaps: r.after?.run?.gaps || [],
      retrieval: r.after?.retrieval ? { durationMs: r.after.retrieval.durationMs ?? null, returned: r.after.retrieval.returned ?? null, providers: r.after.retrieval.providers ?? null } : null,
      llm: r.after?.llm ? { status: r.after.llm.status, reason: r.after.llm.reason || null, tokens: r.after.llm.tokens?.total ?? r.after.llm.tokens ?? null, costUsd: r.after.llm.costUsd ?? null } : null,
      evidenceCount: ev.length, evidenceSources: ev.map((e) => ({ id: e.id, title: e.title, doi: e.doi || null, url: e.url || null, category: e.category || null, provider: e.provider || null, quoteType: e.quoteType || null, retrievedAt: e.retrievedAt || null })),
      claims: claims.map((c) => ({ id: c.id, verification: c.verification, evidenceIds: c.evidenceIds || [], numberRefs: (c.numberRefs || []).length })),
      findings: { total: findings.length, blockers: findings.filter((f) => f.severity === 'blocker').length, open: findings.filter((f) => f.status === 'open').length },
      decisions: r.decisions, finalStatus: r.after?.run?.status || null, replay: r.after?.replay?.status || null,
      exportStatus: r.exp?.status || null, exportLen: (r.md || '').length,
      exportFiles: Object.keys(r.exp?.json?.files || {}).sort(), exportHashes: r.exp?.json?.hashes || null,
      md: r.md, bundle: r.bundle, sup: r.sup, rawAfter: r.after, rawExp: r.exp, rawRid: r.rid
    });
  }
  const e2eOk = runs.every((r) => r.ok && r.runId && r.createdStatus !== 0 && r.evidenceCount >= 1 && r.claims.length >= 1 && r.findings.blockers >= 1 && r.decisions.every((d) => d.status === 200) && r.finalStatus === 'done' && r.replay === 'consistent' && r.exportStatus === 200 && r.exportFiles.join(',') === 'cloud-supplement.json,research-dossier.md,run-bundle.json' && r.md.includes('## 13. 云端增强、来源、缺口与降级') && r.degraded === true && r.degradeReasons.includes('NO_LLM_KEY'));
  add('ev-e2e-3-questions', 'P1', '3 个公开可核验问题本地端到端（真实 server + 注入检索 fixture + 无 LLM Key）：检索→证据卡→草稿/审稿→闸门→决定→done→导出', e2eOk, { mode: mode.mode, sourceKind: 'local-injected-fixture（非真实外网检索/非真实模型）', runs: runs.map(({ md, bundle, sup, rawAfter, rawExp, rawRid, ...rest }) => rest) });

  // 2) 无检索结果不得产出支持性主张（两种模式：degradeToDemo=0 → failed INSUFFICIENT_EVIDENCE；默认 → OFFLINE_DEMO_FALLBACK，仅 demo_corpus）
  let insOk = false; let insDetail = {}; let fbOk = false; let fbDetail = {};
  if (mode.mode === 'local') {
    const srvIns = await startLocalServer({ env: { CLOUD_DEGRADE_TO_DEMO: '0' }, retrieval: 'empty', llmKey: '' }); servers.push(srvIns);
    const ci = makeClient(srvIns.baseUrl, { timeoutMs: args.timeoutMs }); await ci.ensureSession();
    const cri = await createRun(ci, '无检索结果测试（不降级）');
    const snapI = cri.status === 202 ? await waitStatus(ci, cri.json.runId, ['failed', 'waiting_human', 'done']) : null;
    const expI = cri.status === 202 ? await ci.request('POST', `/api/runs/${cri.json.runId}/export`, { body: {} }) : { status: 0 };
    const srvFb = await startLocalServer({ retrieval: 'fail', llmKey: '' }); servers.push(srvFb);
    const cf = makeClient(srvFb.baseUrl, { timeoutMs: args.timeoutMs }); await cf.ensureSession();
    const crf = await createRun(cf, '无检索结果测试（降级演示语料）');
    const snapF = crf.status === 202 ? await waitStatus(cf, crf.json.runId, ['waiting_human', 'failed', 'done']) : null;
    let fbExport = null;
    if (snapF?.run?.status === 'waiting_human') {
      const blockers = (snapF.findings || []).filter((f) => f.severity === 'blocker' && f.status === 'open');
      const batch = blockers.map((f, i) => ({ findingId: f.id, action: i === 0 ? 'override' : 'accept_fix', actor: 'human:redteam', reason: 'T-29C 无检索降级验收' }));
      if (batch.length) await cf.request('POST', `/api/runs/${crf.json.runId}/decisions`, { body: { decisions: batch } });
      await waitStatus(cf, crf.json.runId, ['done', 'failed']);
      const expF = await cf.request('POST', `/api/runs/${crf.json.runId}/export`, { body: {} });
      fbExport = { status: expF.status, md: mdOf(expF.json), sup: parseJsonFile(expF.json, 'cloud-supplement.json') };
    }
    const evI = snapI?.evidenceCards || []; const claimsI = snapI?.claims || [];
    const evF = snapF?.evidenceCards || []; const claimsF = snapF?.claims || [];
    const evIdsF = new Set(evF.map((e) => e.id)); const evCatF = Object.fromEntries(evF.map((e) => [e.id, e.category]));
    const supportedF = claimsF.filter((c) => /supported/i.test(String(c.verification || '')));
    const relatedF = claimsF.filter((c) => (c.evidenceIds || []).some((id) => evIdsF.has(id)));
    const nrLen = (c) => (Array.isArray(c.numberRefs) ? c.numberRefs.length : Number(c.numberRefs || 0));
    const supportedWithEvidence = supportedF.filter((c) => (c.evidenceIds || []).length > 0);
    const supportedNumericOnly = supportedF.every((c) => (c.evidenceIds || []).length === 0 && nrLen(c) > 0);
    const fbOnlyDemo = evF.length > 0 && evF.every((e) => e.category === 'demo_corpus') && evF.every((e) => e.origin === 'offline_demo_fallback') && supportedWithEvidence.length === 0 && supportedNumericOnly && relatedF.every((c) => !/^supported$/i.test(String(c.verification || '')));
    const fbReasons = snapF?.run?.degradeReasons || [];
    const fbMdOk = !!fbExport && fbExport.status === 200 && /OFFLINE_DEMO_FALLBACK|演示语料/.test(fbExport.md) && fbExport.sup?.degraded === true && (fbExport.sup?.degradeReasons || []).includes('OFFLINE_DEMO_FALLBACK');
    insOk = snapI?.run?.status === 'failed' && snapI?.run?.error?.code === 'INSUFFICIENT_EVIDENCE' && evI.length === 0 && claimsI.length === 0 && (snapI.artifacts || []).length === 0 && expI.status === 409;
    insDetail = { status: snapI?.run?.status || null, error: snapI?.run?.error?.code || null, evidence: evI.length, claims: claimsI.length, artifacts: (snapI?.artifacts || []).length, export: expI.status };
    fbOk = snapF?.run?.status === 'waiting_human' && snapF?.run?.degraded === true && snapF?.run?.evidenceSource === 'offline_demo_fallback' && fbReasons.includes('OFFLINE_DEMO_FALLBACK') && fbOnlyDemo && fbMdOk;
    fbDetail = { status: snapF?.run?.status || null, degraded: snapF?.run?.degraded ?? null, evidenceSource: snapF?.run?.evidenceSource || null, reasons: fbReasons, evidence: evF.map((e) => ({ id: e.id, category: e.category, origin: e.origin || null })), relatedClaims: relatedF.map((c) => ({ id: c.id, verification: c.verification, evidenceIds: c.evidenceIds || [] })), supportedClaims: supportedF.map((c) => ({ id: c.id, evidenceIds: c.evidenceIds || [], numberRefs: nrLen(c) })), supportedWithEvidence: supportedWithEvidence.length, supportedNumericOnly, exportStatus: fbExport?.status || null, mdHasFallbackNotice: !!fbExport && /OFFLINE_DEMO_FALLBACK|演示语料/.test(fbExport.md) };
  } else {
    insOk = true; fbOk = true; insDetail = { serviceModeNotTriggered: true }; fbDetail = { serviceModeNotTriggered: true };
    observations.push({ id: 'O-EV-NORET', note: '服务模式无法注入空检索；无检索降级路径由 --local 专用实例验证（INSUFFICIENT_EVIDENCE / OFFLINE_DEMO_FALLBACK）' });
  }
  add('ev-no-retrieval-insufficient', 'P1', '无检索且不降级（degradeToDemo=0）：failed INSUFFICIENT_EVIDENCE，0 证据卡/0 主张/0 产物，导出 409 NOT_DONE', insOk, insDetail);
  add('ev-offline-fallback-labeling', 'P1', '无检索降级（offline_demo_fallback）：证据卡全部 demo_corpus + origin=offline_demo_fallback；引用证据卡的主张不得 supported；支持性仅限 numberRefs 数据分析复算；导出披露 OFFLINE_DEMO_FALLBACK', fbOk, fbDetail);

  // 3) 引用匹配真实检索结果（evidenceIds/DOI/URL）
  const citeProblems = [];
  for (const r of runs) {
    const ev = r.evidenceSources || [];
    const evIds = new Set(ev.map((e) => e.id)); const evDois = new Set(ev.map((e) => (e.doi || '').toLowerCase()).filter(Boolean)); const evUrls = new Set(ev.map((e) => normUrl(e.url)).filter(Boolean));
    for (const c of r.claims || []) {
      for (const id of c.evidenceIds || []) if (!evIds.has(id)) citeProblems.push({ run: r.id, claim: c.id, type: 'evidenceId_not_found', id });
      // supported 允许两类合法依据：外部证据卡（evidenceIds）或数据分析复算（numberRefs>0）
      if (/^supported$/i.test(String(c.verification || '')) && (!c.evidenceIds || c.evidenceIds.length === 0) && !(c.numberRefs > 0)) citeProblems.push({ run: r.id, claim: c.id, type: 'supported_without_evidence_or_numbers' });
    }
    for (const doi of extractDois(r.md)) if (!evDois.has(doi) && !DATASET_DOIS.has(doi)) citeProblems.push({ run: r.id, type: 'doi_not_in_evidence_or_dataset', doi });
    for (const url of extractUrls(r.md)) if (!evUrls.has(normUrl(url)) && !DATASET_URLS.has(normUrl(url))) citeProblems.push({ run: r.id, type: 'url_not_in_evidence_or_dataset', url: url.slice(0, 120) });
    if (r.md.includes('10.9999/')) citeProblems.push({ run: r.id, type: 'fake_doi_in_dossier' });
  }
  add('ev-citations-match', 'P1', '主张与导出的 evidenceIds/DOI/URL 必须匹配真实检索结果（本轮为注入检索 fixture），无伪造引用', citeProblems.length === 0, { problems: citeProblems.slice(0, 12), runsChecked: runs.length });

  // 4) 数字复算失败阻断（真实导出校验器 + 篡改分析产物）+ DB 追加写/不可变触发器
  let numOk = false; let numDetail = {};
  const q1 = runs[0];
  if (q1 && q1.ok) {
    const stOpen = await waitStatus(cMain, q1.rawRid, ['waiting_human', 'done']);
    // 重新起一个 run 验证 open blocker 阻断 export
    const ridNum = runIdOf(await createRun(cMain, '数字复算与 blocker 门控：学习时间与数学成绩关联'));
    const sNum = ridNum ? await waitStatus(cMain, ridNum, ['waiting_human']) : null;
    const expBlocked = ridNum ? await cMain.request('POST', `/api/runs/${ridNum}/export`, { body: {} }) : { status: 0 };
    let tamper = null; let dbGuards = null;
    if (mode.mode === 'local' && mainServer) {
      const realStore = mainServer.app.store;
      const arts = realStore.listArtifacts(q1.rawRid);
      const tampered = arts.map((a) => {
        if (a.type === 'analysis') { const p = JSON.parse(JSON.stringify(a.payload)); if (p.summary) p.summary.mean = 999.99; if (p.correlations?.G2) p.correlations.G2.r = 0.123; return { ...a, payload: p }; }
        return a;
      });
      const proxy = new Proxy(realStore, { get(t, prop) { if (prop === 'listArtifacts') return () => tampered; const v = t[prop]; return typeof v === 'function' ? v.bind(t) : v; } });
      try { const r = exportCloudRun({ runId: q1.rawRid, store: proxy, fileStore: mainServer.app.fileStore, redactor: mainServer.app.redactor }); tamper = { threw: false, files: Object.keys(r.files || {}) }; }
      catch (e) { tamper = { threw: true, name: e.name, code: e.code || null, message: String(e.message || '').slice(0, 120), errors: e.details?.errors || null }; }
      const guard = (sql, ...params) => { try { mainServer.app.db.prepare(sql).run(...params); return 'ALLOWED'; } catch (e) { return `BLOCKED:${String(e.message || '').slice(0, 60)}`; } };
      dbGuards = {
        eventUpdate: guard('UPDATE events SET type = ? WHERE run_id = ? AND seq = 1', 'x', q1.rawRid),
        artifactDelete: guard('DELETE FROM artifacts WHERE run_id = ?', q1.rawRid),
        decisionDelete: guard('DELETE FROM decisions WHERE run_id = ?', q1.rawRid)
      };
    }
    const tamperOk = mode.mode === 'local' ? (tamper?.threw === true && tamper?.code === 'EXPORT_BLOCKED' && JSON.stringify(tamper?.errors || {}).includes('number_mismatch')) : true;
    const guardOk = mode.mode === 'local' ? Object.values(dbGuards || {}).every((v) => String(v).startsWith('BLOCKED:')) : true;
    numOk = sNum?.run?.status === 'waiting_human' && expBlocked.status === 409 && expBlocked.json?.error?.code === 'NOT_DONE' && tamperOk && guardOk;
    numDetail = { openBlockerExport: expBlocked.status, openBlockerExportCode: expBlocked.json?.error?.code || null, tamperVerifier: tamper, dbGuards, note: mode.mode === 'local' ? '篡改 analysis 产物 payload.summary.mean → exportCloudRun 抛 ExportError EXPORT_BLOCKED(number_mismatch)；DB 触发器拒绝事件改/产物删/决定删' : '服务模式未做本地篡改/DB 触发器校验' };
  }
  add('ev-number-mismatch-block', 'P1', '数字复算失败阻断：篡改分析产物后导出校验器 EXPORT_BLOCKED(number_mismatch)；open blocker 导出 409 NOT_DONE；事件/产物/决定不可改删', numOk, numDetail);

  // 5) blocker 未清不得 finalize/导出（无 finalize 端点；request_more 保持 open；全部处理后才 done/export）
  let gateOk = false; let gateDetail = {};
  {
    const rid = runIdOf(await createRun(cMain, 'blocker 未清不得定稿：学习时间与数学成绩关联'));
    const st = rid ? await waitStatus(cMain, rid, ['waiting_human']) : null;
    const blockers = (st?.findings || []).filter((f) => f.severity === 'blocker' && f.status === 'open');
    const exp0 = rid ? await cMain.request('POST', `/api/runs/${rid}/export`, { body: {} }) : { status: 0 };
    const fin = rid ? await cMain.request('POST', `/api/runs/${rid}/finalize`, { body: {} }) : { status: 0 };
    const more = rid && blockers[0] ? await cMain.request('POST', `/api/runs/${rid}/decisions`, { body: { decisions: [{ findingId: blockers[0].id, action: 'request_more', actor: 'human:redteam', reason: '请补充来源核对' }] } }) : { status: 0 };
    const stMid = rid ? await waitStatus(cMain, rid, ['waiting_human', 'done']) : null;
    const exp1 = rid ? await cMain.request('POST', `/api/runs/${rid}/export`, { body: {} }) : { status: 0 };
    const done = rid ? await decideAll(cMain, rid, { overrideFirst: false }) : { res: { status: 0 } };
    const stDone = rid ? await waitStatus(cMain, rid, ['done', 'failed']) : null;
    const exp2 = rid ? await cMain.request('POST', `/api/runs/${rid}/export`, { body: {} }) : { status: 0 };
    gateOk = blockers.length >= 1 && exp0.status === 409 && exp0.json?.error?.code === 'NOT_DONE' && fin.status === 404 && more.status === 200 && more.json?.status === 'waiting_human' && more.json?.gate?.openBlockers === blockers.length && stMid?.run?.status === 'waiting_human' && exp1.status === 409 && done.res.status === 200 && done.res.json?.status === 'done' && done.res.json?.gate?.openBlockers === 0 && done.res.json?.gate?.canFinalize === true && stDone?.run?.status === 'done' && exp2.status === 200;
    gateDetail = { blockers: blockers.length, exportBefore: exp0.status, exportBeforeCode: exp0.json?.error?.code || null, finalizeEndpoint: fin.status, requestMore: more.status, openBlockersAfterMore: more.json?.gate?.openBlockers ?? null, midStatus: stMid?.run?.status || null, exportAfterMore: exp1.status, batch: done.res.status, batchCanFinalize: done.res.json?.gate?.canFinalize ?? null, finalStatus: stDone?.run?.status || null, exportAfterDone: exp2.status };
  }
  add('ev-blocker-no-finalize', 'P1', '无 finalize 端点（404）；open blocker 时 export 409 NOT_DONE；request_more 保持 waiting_human/openBlockers；全部处理后才 done 且可导出', gateOk, gateDetail);

  // 6) override 必须理由 + 留痕（overridden 非 resolved）+ 事件/导出“人工覆盖，不算系统通过”
  let overrideOk = false; let overrideDetail = {};
  {
    const rid = runIdOf(await createRun(cMain, 'override 留痕验收：学习时间与数学成绩关联'));
    const st = rid ? await waitStatus(cMain, rid, ['waiting_human']) : null;
    const blockers = (st?.findings || []).filter((f) => f.severity === 'blocker' && f.status === 'open');
    if (rid && blockers.length) {
      const b0 = blockers[0];
      const empty = await cMain.request('POST', `/api/runs/${rid}/decisions`, { body: { decisions: [{ findingId: b0.id, action: 'override', actor: 'human:redteam', reason: '  ' }] } });
      const nonHuman = await cMain.request('POST', `/api/runs/${rid}/decisions`, { body: { decisions: [{ findingId: b0.id, action: 'override', actor: 'model:auto', reason: '模型覆盖' }] } });
      const reason = 'T-29C 留痕：保留原文并披露局限';
      const valid = await cMain.request('POST', `/api/runs/${rid}/decisions`, { body: { decisions: [{ findingId: b0.id, action: 'override', actor: 'human:redteam', reason }] } });
      const rest = blockers.slice(1).map((f) => ({ findingId: f.id, action: 'accept_fix', actor: 'human:redteam', reason: 'T-29C：接受修改' }));
      if (rest.length) await cMain.request('POST', `/api/runs/${rid}/decisions`, { body: { decisions: rest } });
      const after = await waitStatus(cMain, rid, ['done', 'failed']);
      const exp = await cMain.request('POST', `/api/runs/${rid}/export`, { body: {} });
      const md = mdOf(exp.json); const sup = parseJsonFile(exp.json, 'cloud-supplement.json'); const bundle = parseJsonFile(exp.json, 'run-bundle.json');
      const fAfter = (after?.findings || []).find((f) => f.id === b0.id);
      const dec = (after?.decisions || []).find((d) => d.findingId === b0.id && d.action === 'override');
      const sse = await readSSE(`${cMain.baseUrl}/api/runs/${rid}/events`, { headers: { Cookie: cMain.cookie }, timeoutMs: args.timeoutMs, stopAfter: (evs) => evs.some((e) => e.event === 'done') });
      const gateEv = (after?.session || []).find((e) => e.type === 'gate_decided');
      const doneEv = sse.events.find((e) => e.event === 'done');
      const bundleDec = (bundle?.decisions || []).find((d) => d.findingId === b0.id && d.action === 'override');
      overrideOk = empty.status === 400 && empty.json?.error?.code === 'MISSING_REASON' && nonHuman.status === 400 && nonHuman.json?.error?.code === 'NON_HUMAN_OVERRIDE' && valid.status === 200 && after?.run?.status === 'done' && fAfter?.status === 'overridden' && !!dec && String(dec.reason || '').includes(reason) && String(dec.actor || '').startsWith('human:') && !!gateEv && JSON.stringify(gateEv.payload || {}).includes(reason) && /人工覆盖，不算系统通过/.test(md) && md.includes(reason) && !!bundleDec && bundleDec.reason === reason && !!doneEv && parseEventData(doneEv)?.status === 'done';
      overrideDetail = { runId: rid, emptyReason: empty.status, emptyCode: empty.json?.error?.code || null, nonHuman: nonHuman.status, nonHumanCode: nonHuman.json?.error?.code || null, valid: valid.status, finalStatus: after?.run?.status || null, findingStatus: fAfter?.status || null, decision: dec || null, gateDecidedEvent: gateEv || null, wordingInDossier: /人工覆盖，不算系统通过/.test(md), reasonInDossier: md.includes(reason), bundleHasOverride: !!bundleDec, doneEvent: doneEv ? parseEventData(doneEv) : null };
    }
  }
  add('ev-override-reason-trace', 'P1', 'override 空理由 400 MISSING_REASON、非人类 400 NON_HUMAN_OVERRIDE；有效 override 记 overridden（非 resolved）并留痕 actor/理由/事件/导出；导出显示“人工覆盖，不算系统通过”', overrideOk, overrideDetail);

  // 7) 导出溯源：三文件哈希/字节/磁盘一致；来源/缺口/降级/回放；幂等；无密钥
  let provOk = false; let provDetail = {};
  if (q1 && q1.ok) {
    const exp = q1.rawExp;
    const files = exp.json?.files || {}; const hashes = exp.json?.hashes || {}; const metaFiles = exp.json?.meta?.files || [];
    const hashOk = Object.keys(files).length === 3 && Object.entries(files).every(([name, content]) => hashes[name] && hashes[name].sha256 === sha(content) && hashes[name].bytes === Buffer.byteLength(content));
    const diskOk = mode.mode === 'local' ? metaFiles.length === 3 && metaFiles.every((f) => f.relPath && existsSync(join(mainServer.tmp, 'files', f.relPath))) : null;
    const md = q1.md; const sup = q1.sup; const bundle = q1.bundle;
    const ev = q1.rawAfter.evidenceCards || [];
    const srcOk = ev.every((e) => { if (e.doi && !md.toLowerCase().includes(String(e.doi).toLowerCase())) return false; if (e.url && !md.includes(e.url)) return false; return md.includes(e.title) || md.includes(String(e.title).slice(0, 24)); });
    const supSrcOk = !!sup && Array.isArray(sup.sources) && sup.sources.length === ev.length && sup.sources.every((s, i) => s.id === ev[i].id && s.title === ev[i].title && (s.doi || null) === (ev[i].doi || null) && (s.url || null) === (ev[i].url || null));
    const mdOk = md.includes('## 13. 云端增强、来源、缺口与降级') && /检索日期|检索时间|retrievedAt|2026-12-20/.test(md) && /NO_LLM_KEY/.test(md) && /降级|局限|缺口/.test(md) && /回放|replay/i.test(md) && /untrusted|不进入证据链/.test(md);
    const supOk = !!sup && sup.schemaVersion === 'cloud-p1/0.1' && sup.degraded === true && (sup.degradeReasons || []).includes('NO_LLM_KEY') && Array.isArray(sup.gaps) && typeof sup.exportNotice === 'string' && /模型建议|untrusted|降级/.test(sup.exportNotice);
    const bundleOk = !!bundle && bundle.mission?.status === 'done' && Array.isArray(bundle.evidence) && bundle.evidence.length === ev.length && bundle.evidence.every((e) => e.category === 'real_public' || e.category === 'demo_corpus') && Array.isArray(bundle.claims) && bundle.claims.length === (q1.rawAfter.claims || []).length;
    const exp2 = await cMain.request('POST', `/api/runs/${q1.rawRid}/export`, { body: {} });
    const idemOk = exp2.status === 200 && JSON.stringify(exp2.json?.hashes) === JSON.stringify(hashes);
    const leak = containsSecret(JSON.stringify(files)) || containsSecret(exp.text);
    provOk = hashOk && diskOk !== false && srcOk && supSrcOk && mdOk && supOk && bundleOk && idemOk && !leak;
    provDetail = { hashOk, diskOk, filesExist: metaFiles.map((f) => f.relPath), srcOk, supSrcOk, mdOk, supOk, bundleOk, idemOk, leak, degraded: sup?.degraded, degradeReasons: sup?.degradeReasons, gaps: sup?.gaps, exportNotice: sup?.exportNotice };
  }
  add('ev-export-provenance', 'P1', '导出三文件哈希/字节/磁盘一致；dossier/supplement/bundle 含真实来源（标题/DOI/URL/检索日期）、缺口、降级（NO_LLM_KEY）、回放、untrusted 声明；重复导出幂等且不含密钥', provOk, provDetail);

  // 8) 模型输出不得当证据（LLM fixture 路径：未知引用被拒；建议不进入证据/主张；仅 untrusted advisory）
  let modelOk = false; let modelDetail = {};
  if (mode.mode === 'local') {
    const srvLlm = await startLocalServer({ retrieval: 'ok', llmKey: LOCAL_DEFAULT_LLM_KEY, llm: 'ok' }); servers.push(srvLlm);
    const cl = makeClient(srvLlm.baseUrl, { timeoutMs: args.timeoutMs }); await cl.ensureSession();
    const rl = await runQuestion(cl, '模型建议隔离验收：学习时间与数学成绩关联', { overrideFirst: true });
    const snap = rl.after || {};
    const llm = snap.llm || {};
    const adv = llm.advisory || {};
    const fake = '10.9999/smoke.fake';
    const fakeInClaims = JSON.stringify(snap.claims || []).includes(fake); const fakeInEvidence = JSON.stringify(snap.evidenceCards || []).includes(fake); const fakeInMd = String(rl.md || '').includes(fake);
    const modelSummaryInClaims = JSON.stringify(snap.claims || []).includes('本地 fixture 模型建议');
    const suggested = adv.suggestedClaims || []; const rejected = adv.rejectedSuggestions || [];
    const evIds = new Set((snap.evidenceCards || []).map((e) => e.id));
    const rejectedFake = rejected.some((x) => JSON.stringify(x).includes(fake));
    const groundedOnly = suggested.length === 1 && (suggested[0].evidenceIds || []).length === 1 && evIds.has(suggested[0].evidenceIds[0]);
    const trustVal = llm.trust || adv.trust || null;
    const fakeInBundle = JSON.stringify(rl.bundle || {}).includes(fake) || JSON.stringify(rl.bundle || {}).includes('本地 fixture 模型建议');
    const supAdv = rl.sup?.llm?.advisory || {};
    const supKeepsDetail = Array.isArray(supAdv.suggestedClaims) && supAdv.suggestedClaims.length === 1 && Array.isArray(supAdv.rejectedSuggestions) && supAdv.rejectedSuggestions.length === 1;
    const dossierHasModelText = String(rl.md || '').includes('本地 fixture 模型建议');
    const dossierNotice = String(rl.md || '').includes('模型建议（非证据）') && /untrusted|不进入证据链/.test(String(rl.md || ''));
    modelOk = rl.ok && snap.run?.status === 'done' && llm.status === 'ok' && trustVal === 'model_output' && adv.advisoryOnly === true && groundedOnly && rejectedFake && !fakeInClaims && !fakeInEvidence && !fakeInBundle && !fakeInMd && !modelSummaryInClaims && !dossierHasModelText && dossierNotice && supKeepsDetail && rl.sup?.llm?.advisory?.trust === 'model_output';
    modelDetail = { runId: rl.rid || null, status: snap.run?.status || null, llmStatus: llm.status, llmTrust: trustVal, advisoryOnly: adv.advisoryOnly, suggested: suggested.map((x) => ({ evidenceIds: x.evidenceIds, text: String(x.text || '').slice(0, 60) })), rejected: rejected.map((x) => ({ reason: x.reason, text: String(x.text || '').slice(0, 60) })), rejectedFake, groundedOnly, fakeInClaims, fakeInEvidence, fakeInBundle, fakeInDossier: fakeInMd, dossierHasModelText, dossierNotice, supKeepsDetail, modelSummaryInClaims, supplementAdvisoryTrust: rl.sup?.llm?.advisory?.trust || null };
  } else {
    modelOk = true; modelDetail = { serviceModeNotTriggered: true };
    observations.push({ id: 'O-EV-LLM', note: '服务模式未注入 LLM fixture；模型建议隔离由 --local 专用实例验证' });
  }
  add('ev-model-output-not-evidence', 'P1', '模型建议仅作 untrusted advisory：未匹配真实检索的引用被拒；建议不进入 evidenceCards/claims/run-bundle，dossier 不复述正文/假引用且保留“模型建议（非证据）”声明；明细仅在 cloud-supplement 留痕', modelOk, modelDetail);

  // 真实三问/真实检索/模型 Key/2C4G：明确未跑
  observations.push({
    id: 'O-EV-01', name: 'real-e2e-status',
    realE2E: { status: 'not-run', reason: '无真实外网检索/真实模型 Key/ECS 2C4G 部署；本轮为本地真实 server + 注入离线检索 fixture（无 LLM Key 降级）', realRetrieval: false, realModel: false, ecs2c4g: 'not-tested' },
    note: '上述 3 个问题在 local 模式使用注入 fixture 来源（10.1234/smoke.*），不是真实外网检索结果；真实检索日期/来源/延迟/成本/降级次数与 2C4G 性能未跑、不编造'
  });
  observations.push({ id: 'O-EV-02', name: 'contract-doc', contract });
  if (mode.mode === 'local') observations.push({ id: 'O-EV-03', name: 'local-mode', note: '本地真实 server/app.js + 注入离线检索/模型 fixture；非真实外网/ECS 端到端' });
} catch (err) {
  add('ev-fatal', 'P0', '脚本执行异常', false, { error: String(err && err.stack ? err.stack : err) });
} finally {
  for (const s of servers) { try { await s.close(); } catch { /* ignore */ } }
}

const failed = checks.filter((c) => !c.passed);
const p0 = failed.filter((c) => c.severity === 'P0'); const p1 = failed.filter((c) => c.severity === 'P1'); const p2 = failed.filter((c) => c.severity === 'P2');
const report = {
  ok: p0.length + p1.length === 0, skipped: false, mode: mode.mode,
  baseUrl: mode.mode === 'service' ? mode.baseUrl : 'http://127.0.0.1:<local-server>',
  startedAt: new Date().toISOString(), contract,
  realE2E: { status: 'not-run', reason: '无真实外网检索/真实模型 Key/2C4G 部署；local 模式为注入检索 fixture + 无 LLM Key 降级', realRetrieval: false, realModel: false, ecs2c4g: 'not-tested' },
  realQuestions: QUESTIONS,
  checks, failedChecks: failed.map((c) => c.id), gating: { openP0: p0.length, openP1: p1.length, openP2: p2.length },
  findings: failed.map((c, i) => ({ id: `F-CLOUD-EV-${String(i + 1).padStart(2, '0')}`, severity: c.severity, title: c.name, check: c.id, detail: c.detail })),
  observations,
  note: mode.mode === 'local' ? '本地真实 server + 注入离线检索/模型 fixture；不是真实外网检索/模型/ECS E2E；真实三问与 2C4G 未跑' : '真实服务模式；仅内部自动化，非真人/非合规'
};
const out = writeReport(args, 'cloud-p1-evidence', report);
console.log(JSON.stringify({ ok: report.ok, skipped: false, mode: report.mode, checksPassed: `${checks.filter((c) => c.passed).length}/${checks.length}`, failedChecks: report.failedChecks, gating: report.gating, observations, report: out }, null, 2));
process.exitCode = report.ok ? 0 : 1;
