// T-21A 可访问性与导出质量自检（内部自测，非真人测试；真实 Chrome/CDP + Node 独立复算）。
// 范围：
//  1) Chrome CDP Accessibility 树：标题层级、landmark、可访问名称、焦点顺序（首屏→闸门→导出→快速画像）、prefers-reduced-motion；
//  2) 导出质量：research-dossier.md / run-bundle.json / quick-profile-report.md 与真实 UCI 数据、运行真值一致性（术语/空态/数字格式/来源/类别/局限）；
//  3) 视觉细节：1440/1366/640/320 下档案预览与快速画像的溢出/裁切/字号层级/对比度/焦点可见性。
// 只读 release/study-agent.html；不修改产品代码。用法：node tests/redteam/t21a-a11y-export-selftest.mjs [--html <path>] [--report <path>]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const args = { html: join(root, 'release/study-agent.html'), report: join(root, 'private/t21a/report.json') };
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--html') args.html = resolve(process.argv[++i]);
  else if (process.argv[i] === '--report') args.report = resolve(process.argv[++i]);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const EXPECT_RELEASE_BYTES = 699675;
const EXPECT_RELEASE_SHA = '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba';
const EXPECT_DOSSIER_BYTES = 48791;
const EXPECT_DOSSIER_SHA = '230aca6b53a9783fe80c47e167937185affdc214e07e84c4be649ccef1827254';
const EXPECT_BUNDLE_BYTES = 317644;
const EXPECT_BUNDLE_SHA = '05571bf1d6d2e9c0fec83bdc700db15fd099aad62daafa1ac1461bb633bfd3be';
const EXPECT_QUICK_REPORT_BYTES = 15293;
const EXPECT_QUICK_REPORT_SHA = '340f7e77948df7dedd2912cfe133e3f3eda7cf7498b1094d5ac162a25cda784b';
const EXPECT_DOSSIER_HASH = 'fnv1a64:fbab2020f58f1630';

// ======================= Node 侧：独立 CSV/统计与导出审计 =======================

function parseCsvIndependent(text) {
  const out = []; let row = []; let field = ''; let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; } else field += ch;
    } else if (ch === '"' && field === '') inQ = true;
    else if (ch === ';' || ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); out.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field !== '' || row.length) { row.push(field); out.push(row); }
  const header = out.shift();
  return out.filter((r) => r.length > 1 || r[0] !== '').map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

function isNumStr(v) { return v !== null && v !== undefined && String(v).trim() !== '' && Number.isFinite(Number(v)); }
function mean(a) { return a.reduce((s, x) => s + x, 0) / a.length; }
function median(a) { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function stdev(a) { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); }
function pearson(x, y) {
  const n = x.length; if (n < 2) return null; const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}

function independentUci(csvText) {
  const rows = parseCsvIndependent(csvText);
  const cols = Object.keys(rows[0]);
  const numericCols = cols.filter((c) => rows.some((r) => String(r[c]).trim() !== '') && rows.every((r) => String(r[c]).trim() === '' || isNumStr(r[c])));
  const stats = {};
  for (const c of numericCols) {
    const vals = rows.map((r) => r[c]).filter(isNumStr).map(Number);
    stats[c] = { n: vals.length, missing: rows.length - vals.length, mean: mean(vals), median: median(vals), stdev: stdev(vals), min: Math.min(...vals), max: Math.max(...vals) };
  }
  const g3 = rows.map((r) => Number(r.G3));
  const correlations = {};
  for (const c of numericCols) if (c !== 'G3') correlations[c] = pearson(rows.map((r) => Number(r[c])), g3);
  const groupVars = ['school', 'sex', 'address', 'schoolsup', 'famsup', 'paid', 'higher'];
  const groups = {};
  for (const v of groupVars) {
    groups[v] = {};
    const keys = [...new Set(rows.map((r) => r[v]))].sort();
    for (const k of keys) {
      const vals = rows.filter((r) => r[v] === k).map((r) => Number(r.G3));
      groups[v][k] = { n: vals.length, mean: mean(vals), median: median(vals), stdev: stdev(vals) };
    }
  }
  return { rowCount: rows.length, columnCount: cols.length, numericCols, stats, correlations, groups, g3: { n: g3.length, mean: mean(g3), median: median(g3), stdev: stdev(g3), min: Math.min(...g3), max: Math.max(...g3) } };
}

function bigrams(s) { const out = new Set(); for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2)); return out; }
function similarity(a, b) {
  const na = a.replace(/[\s，。；、：（）()“”"'—–-]/g, ''); const nb = b.replace(/[\s，。；、：（）()“”"'—–-]/g, '');
  const A = bigrams(na), B = bigrams(nb); let inter = 0; for (const x of A) if (B.has(x)) inter++;
  return A.size + B.size ? (2 * inter) / (A.size + B.size) : 0;
}
const round = (v, d) => Number(v).toFixed(d);

async function auditExports() {
  const [{ runBuiltInDemo }, { buildQuickProfile }, { renderDossierMarkdown }] = await Promise.all([
    import(pathToFileURL(join(root, 'src/harness/demo.js')).href),
    import(pathToFileURL(join(root, 'src/ui/quick-profile.js')).href),
    import(pathToFileURL(join(root, 'src/harness/export.js')).href)
  ]);
  const fixedClock = () => '2026-12-18T00:00:00.000Z';
  const demo = runBuiltInDemo({ root, clock: fixedClock });
  const bundle = demo.bundle;
  const md = demo.markdown;
  const csvText = readFileSync(join(root, 'src/data/uci-student-performance/student-mat.csv'), 'utf8');
  const porText = readFileSync(join(root, 'src/data/uci-student-performance/student-por.csv'), 'utf8');
  const txtText = readFileSync(join(root, 'src/data/uci-student-performance/student.txt'), 'utf8');
  const truth = independentUci(csvText);
  const porRows = parseCsvIndependent(porText).length;
  const checks = {};
  const details = {};
  const check = (name, cond, detail) => { checks[name] = !!cond; if (!cond) details[name] = detail; return !!cond; };

  // ---- 1. 独立复算 vs 导出 dossier / bundle / quick-profile-report ----
  const mdDesc = md.match(/- 描述统计：n = (\d+)，缺失 = (\d+)，均值 = ([-\d.]+)，中位数 = ([-\d.]+)，样本标准差 = ([-\d.]+)，范围 \[(\d+), (\d+)\]/);
  const descOk = !!mdDesc && Number(mdDesc[1]) === truth.g3.n && Number(mdDesc[2]) === 0 &&
    mdDesc[3] === round(truth.g3.mean, 4) && mdDesc[4] === String(truth.g3.median) && mdDesc[5] === round(truth.g3.stdev, 4) &&
    Number(mdDesc[6]) === truth.g3.min && Number(mdDesc[7]) === truth.g3.max;
  check('dossierDescriptiveTruth', descOk, mdDesc && mdDesc.slice(0, 8));

  const corrRows = {};
  for (const line of md.split('\n')) {
    const m = line.match(/^\| ([A-Za-z][A-Za-z0-9]*) \| (-?[\d.]+) \| (< 0\.\d+|[\d.]+) \| (\d+) \| (\d+) \| ok \| /);
    if (m) corrRows[m[1]] = { r: m[2], p: m[3], n: Number(m[4]), missing: Number(m[5]) };
  }
  const corrTruthOk = Object.keys(truth.correlations).length === 15 && Object.entries(truth.correlations).every(([f, r]) =>
    corrRows[f] && corrRows[f].r === round(r, 4) && corrRows[f].n === 395 && corrRows[f].missing === 0);
  check('dossierCorrelationTableTruth', corrTruthOk, { rows: Object.keys(corrRows).length, truth: Object.keys(truth.correlations).length });

  const groupRows = {}; let curGroup = null;
  for (const line of md.split('\n')) {
    const h = line.match(/^### 分组比较：(\w+) → G3/);
    if (h) { curGroup = h[1]; groupRows[curGroup] = {}; continue; }
    if (curGroup) {
      const m = line.match(/^\| ([A-Za-z]+) \| (\d+) \| (\d+) \| ([-\d.]+) \| ([-\d.]+) \| ([-\d.]+) \|/);
      if (m) groupRows[curGroup][m[1]] = { n: Number(m[2]), missing: Number(m[3]), mean: m[4], median: m[5], stdev: m[6] };
      if (/^## /.test(line)) curGroup = null;
    }
  }
  const groupTruthOk = Object.keys(truth.groups).every((v) => groupRows[v] && Object.entries(truth.groups[v]).every(([k, g]) =>
    groupRows[v][k] && groupRows[v][k].n === g.n && groupRows[v][k].mean === round(g.mean, 4) && groupRows[v][k].stdev === round(g.stdev, 4) && Number(groupRows[v][k].median) === g.median));
  check('dossierGroupTableTruth', groupTruthOk, groupRows);

  const analysisArt = bundle.artifacts.find((a) => a.id === 'art-analysis-v1');
  const ap = analysisArt?.payload ?? {};
  const analysisTruthOk = ap.n === 395 && ap.summary?.n === 395 && ap.summary?.mean === truth.g3.mean && ap.summary?.stdev === truth.g3.stdev &&
    Math.abs((ap.correlations?.G2?.r ?? NaN) - truth.correlations.G2) < 1e-12 &&
    Math.abs((ap.correlations?.studytime?.r ?? NaN) - truth.correlations.studytime) < 1e-12 &&
    Math.abs((ap.groupComparisons?.higher?.groups?.yes?.mean ?? NaN) - truth.groups.higher.yes.mean) < 1e-12;
  check('bundleAnalysisTruth', analysisTruthOk, { n: ap.n, mean: ap.summary?.mean });

  // 草稿主张数字与独立复算（四舍五入后）
  const draftClaim = (id) => (bundle.claims.find((c) => c.id === id)?.text) || '';
  const c6 = draftClaim('clm-006'), c7 = draftClaim('clm-007'), c8 = draftClaim('clm-008'), c9 = draftClaim('clm-009'), c10 = draftClaim('clm-010');
  const draftTruthOk = c6.includes(`均值 = ${round(truth.g3.mean, 2)}`) && c6.includes(`中位数 = ${round(truth.g3.median, 2)}`) && c6.includes(`样本标准差 = ${round(truth.g3.stdev, 2)}`) &&
    c7.includes(`r = ${round(truth.correlations.G2, 3)}`) && c8.includes(`r = ${round(truth.correlations.studytime, 3)}`) && c9.includes(`r = ${round(truth.correlations.failures, 3)}`) &&
    c10.includes(`yes 组 G3 均值 = ${round(truth.groups.higher.yes.mean, 2)}（n = ${truth.groups.higher.yes.n}）`) && c10.includes(`no 组 = ${round(truth.groups.higher.no.mean, 2)}（n = ${truth.groups.higher.no.n}）`);
  check('draftClaimNumbersTruth', draftTruthOk, { c6, c7, c8, c9, c10 });

  // 证据卡原文逐字定位 + 类别 + 局限
  const txtLines = txtText.split(/\r?\n/);
  const evById = Object.fromEntries(bundle.evidence.map((e) => [e.id, e]));
  const quotesOk = evById['ev-001']?.quote === txtLines[0] && evById['ev-002']?.quote === txtLines[14] && evById['ev-003']?.quote === txtLines[35] &&
    evById['ev-001']?.category === 'real_public' && evById['ev-002']?.category === 'real_public' && evById['ev-003']?.category === 'real_public' &&
    evById['ev-004']?.category === 'demo_corpus' && evById['ev-005']?.category === 'demo_corpus' &&
    /10\.24432\/C5TG7T/.test(evById['ev-001']?.source || '') && /CC BY 4\.0/.test(evById['ev-001']?.license || '') &&
    /非真实文献|合成/.test(evById['ev-004']?.title || '') && /非真实文献|合成/.test(evById['ev-005']?.title || '');
  check('evidenceQuotesAndCategoriesTruth', quotesOk, { q1: evById['ev-001']?.quote, l1: txtLines[0] });
  check('uciRowCountsTruth', truth.rowCount === 395 && truth.columnCount === 33 && porRows === 649 && /382/.test(txtLines.join('\n')), { rows: truth.rowCount, cols: truth.columnCount, porRows });
  const evidenceNotUsedForSupported = bundle.claims.filter((c) => (c.evidenceIds || []).some((id) => ['ev-004', 'ev-005'].includes(id))).every((c) => c.verification !== 'supported');
  check('demoEvidenceNotSupported', evidenceNotUsedForSupported);

  // ---- 2. run-bundle.json 字段/哈希/计数一致性 ----
  const artIds = new Set(bundle.artifacts.map((a) => a.id));
  const evIds = new Set(bundle.evidence.map((e) => e.id));
  const countBy = (arr, key) => arr.reduce((m, x) => { m[x[key]] = (m[x[key]] || 0) + 1; return m; }, {});
  const vs = bundle.verificationSummary;
  const evCat = countBy(bundle.evidence, 'category');
  const clVer = countBy(bundle.claims, 'verification');
  const fSev = countBy(bundle.findings, 'severity');
  const fSta = countBy(bundle.findings, 'status');
  const dAct = countBy(bundle.decisions, 'action');
  const vsOk = vs.evidenceCount === bundle.evidence.length && ['real_public', 'demo_corpus', 'synthetic', 'model_generated', 'user_provided'].every((k) => vs.evidenceByCategory[k] === (evCat[k] || 0)) &&
    vs.claimCount === bundle.claims.length && ['supported', 'weak', 'needs_evidence', 'unsupported', 'contradicted', 'not_checked'].every((k) => vs.claimVerification[k] === (clVer[k] || 0)) &&
    vs.findings.total === bundle.findings.length && vs.findings.open === (fSta.open || 0) && vs.findings.resolved === (fSta.resolved || 0) &&
    vs.findings.bySeverity.blocker === (fSev.blocker || 0) && vs.findings.bySeverity.major === (fSev.major || 0) &&
    vs.decisionsCount === bundle.decisions.length && ['accept_fix', 'edit', 'override', 'request_more'].every((k) => vs.decisionsByAction[k] === (dAct[k] || 0)) &&
    vs.replay?.status === 'consistent' && Array.isArray(vs.replay?.differences) && vs.replay.differences.length === 0;
  check('bundleVerificationSummaryRecount', vsOk, { vs, evCat, clVer });

  const bundleStructuralOk = bundle.schemaVersion === '0.2.1' && bundle.mission?.status === 'done' && bundle.session.length === bundle.events.length &&
    bundle.session.every((e, i) => e.seq === i + 1 && e.actor && Array.isArray(e.refs) && e.trust) &&
    bundle.events.every((e, i) => e.seq === i + 1 && e.type === bundle.session[i].type) &&
    bundle.session.filter((e) => e.type === 'artifact_created').every((e) => artIds.has(e.payload?.artifactId)) &&
    Object.keys(bundle.hashes.outputs).length === bundle.artifacts.length && bundle.artifacts.every((a) => bundle.hashes.outputs[a.id] === a.hash) &&
    bundle.claims.every((c) => (c.evidenceIds || []).every((id) => evIds.has(id)) && (c.artifactIds || []).every((id) => artIds.has(id)) && (c.numberRefs || []).every((n) => artIds.has(n.sourceArtifactId)));
  check('bundleStructuralConsistency', bundleStructuralOk, { session: bundle.session.length, artifacts: bundle.artifacts.length });

  const shaFile = (p) => sha256(readFileSync(join(root, p)));
  const provOk = bundle.provenance?.datasetSha256 === shaFile('src/data/uci-student-performance/student-mat.csv') &&
    bundle.provenance?.evidenceCardsSha256 === shaFile('src/data/evidence/cards.json') &&
    bundle.provenance?.manifestSha256 === shaFile('public-samples/uci-student-performance.source.json') &&
    Object.entries(bundle.hashes.inputs).every(([p, h]) => shaFile(p) === h) &&
    bundle.charts.length === 2 && bundle.charts.every((c) => c.sampleSize === 395 && c.dataCategory === 'real_public' && c.datasetSha256 === bundle.provenance.datasetSha256) &&
    bundle.evidenceSources.length === 5 && bundle.charts[0].data.rows.length === 15 && bundle.charts[1].data.rows.length === 14;
  check('bundleProvenanceHashesAndCharts', provOk, { charts: bundle.charts.map((c) => c.id), evSources: bundle.evidenceSources.length });

  const mdClean = !/\]\(https?:/.test(md) && !/<script|<img|href=/i.test(md) && !/(首创|世界顶尖|保证|全面领先)/.test(md);
  check('dossierNoLinksOrForbiddenClaims', mdClean);

  // ---- 3. 文案/字段一致性（finding 检查） ----
  const studyCorr = analysisArt?.payload?.correlations?.studytime;
  const pEqLtLines = md.split('\n').filter((l) => l.includes('p = <'));
  const pTableOk = corrRows.G2?.p === '< 0.0001' && corrRows.failures?.p === '< 0.0001' && corrRows.studytime?.p === studyCorr.pValue.toFixed(4);
  const pDraftOk = draftClaim('clm-007').includes('双侧 p < 0.0001') && draftClaim('clm-009').includes('双侧 p < 0.0001') && draftClaim('clm-008').includes(`双侧 p = ${studyCorr.pValue.toFixed(4)}`);
  check('pValueNotationConsistent', pEqLtLines.length === 0 && !md.includes('p = <') && pTableOk && pDraftOk, { pEqLtLines: pEqLtLines.slice(0, 4), tableP: { G2: corrRows.G2?.p, studytime: corrRows.studytime?.p, failures: corrRows.failures?.p }, pTableOk, pDraftOk });

  const clm12 = bundle.claims.find((c) => c.id === 'clm-012');
  const clm12Consistent = !(clm12.text.includes('没有证据卡或分析产物支持') && ((clm12.artifactIds?.length || 0) > 0 || (clm12.numberRefs?.length || 0) > 0)) &&
    clm12.text.includes('家庭支持') && clm12.text.includes('原主张 clm-012') && clm12.text.includes('studytime') &&
    clm12.text.includes(studyCorr.r.toFixed(3)) && clm12.text.includes(String(studyCorr.n)) &&
    clm12.claimType === 'hypothesis' && clm12.verification === 'needs_evidence' && clm12.section === 'open_questions' &&
    Array.isArray(clm12.artifactIds) && clm12.artifactIds.includes('art-analysis-v1') &&
    (clm12.numberRefs || []).some((n) => n.name === 'correlations.studytime.r' && n.sourceArtifactId === 'art-analysis-v1' && n.value === studyCorr.r) &&
    (clm12.numberRefs || []).some((n) => n.name === 'correlations.studytime.n' && n.sourceArtifactId === 'art-analysis-v1' && n.value === studyCorr.n) &&
    md.includes(clm12.text);
  check('claimTextConsistentWithRefs', clm12Consistent, { text: clm12.text, artifactIds: clm12.artifactIds, numberRefs: clm12.numberRefs });

  const lims = bundle.limitations;
  const dossierArt = bundle.artifacts.find((a) => a.type === 'dossier');
  const dossierLims = dossierArt?.payload?.limitations ?? [];
  const nearDupPairs = [];
  for (let i = 0; i < lims.length; i++) for (let j = i + 1; j < lims.length; j++) {
    const s = similarity(lims[i], lims[j]);
    if (s >= 0.45) nearDupPairs.push({ a: i + 1, b: j + 1, similarity: +s.toFixed(2) });
  }
  const dossierNearDupPairs = [];
  for (let i = 0; i < dossierLims.length; i++) for (let j = i + 1; j < dossierLims.length; j++) {
    const s = similarity(dossierLims[i], dossierLims[j]);
    if (s >= 0.45) dossierNearDupPairs.push({ a: i + 1, b: j + 1, similarity: +s.toFixed(2) });
  }
  const riskSpecs = [
    ['因果', /因果/], ['葡萄牙/两所', /葡萄牙|两所/], ['382 重复学生', /382/], ['自报偏差', /自报/],
    ['0–20/G3', /0–20|G3/], ['缺失值', /缺失/], ['演示语料/合成', /演示语料|合成/],
    ['weak/needs_evidence', /weak\/needs_evidence/], ['待补充', /待补充/], ['ev-004', /ev-004/], ['ev-005', /ev-005/], ['哈希口径', /哈希/]
  ];
  const joinedLims = lims.join('\n');
  const joinedDossierLims = dossierLims.join('\n');
  const risksMissing = riskSpecs.filter(([, re]) => !re.test(joinedLims)).map(([label]) => label);
  const dossierRiskSpecs = riskSpecs.filter(([label]) => !['weak/needs_evidence', '待补充', 'ev-004', 'ev-005'].includes(label));
  const dossierRisksMissing = dossierRiskSpecs.filter(([, re]) => !re.test(joinedDossierLims)).map(([label]) => label);
  const sec8Start = md.lastIndexOf('## 8. 已知局限');
  const sec8 = sec8Start >= 0 ? md.slice(sec8Start, md.indexOf('## 9. 来源与哈希', sec8Start)) : '';
  const sec8Bullets = sec8.split('\n').filter((l) => l.startsWith('- ')).length;
  const causalTheme = lims.filter((l) => /不能推断因果|不等于因果|不代表因果/.test(l)).length;
  const limitationsOk = lims.length === 13 && dossierLims.length === 10 && nearDupPairs.length === 0 && dossierNearDupPairs.length === 0 &&
    risksMissing.length === 0 && dossierRisksMissing.length === 0 && sec8Bullets === 13 && lims.every((l) => md.includes(l));
  check('limitationsDeduped', limitationsOk, { count: lims.length, dossierCount: dossierLims.length, nearDupPairs, dossierNearDupPairs, risksMissing, dossierRisksMissing, sec8Bullets, causalTheme });

  // ---- 4. 空态 ----
  const emptyBundle = { schemaVersion: '0.2.1', engineVersion: 'test', mission: {}, session: [], events: [], checkpoints: [], artifacts: [], evidence: [], claims: [], findings: [], decisions: [], hashes: { inputs: {}, outputs: {} }, limitations: [], charts: [], evidenceSources: [], verificationSummary: null };
  const emptyMd = renderDossierMarkdown(emptyBundle);
  const emptyPlaceholdersOk = ['（无证据卡）', '（无 protocol 产物）', '（无 dataset_profile 产物）', '（无 analysis 产物）', '（无 draft 产物）', '（无 finding）', '（无人工决定）', '（无可用图表数据）'].every((t) => emptyMd.includes(t));
  check('dossierEmptyStatePlaceholders', emptyPlaceholdersOk);
  const emptySec11 = emptyMd.slice(emptyMd.indexOf('## 11.'), emptyMd.indexOf('## 12.'));
  const emptyReplayConsistent = emptySec11.includes('验证级别：L0–L2 确定性校验（未回放）') && emptySec11.includes('回放状态：not_checked（未回放') && !emptySec11.includes('同环境回放') &&
    emptyMd.includes('## 8. 已知局限\n\n（无已知局限）') &&
    md.includes('验证级别：L0–L2 确定性校验 + 同环境回放') && md.includes('回放状态：consistent（回放一致');
  check('emptyStateVerificationLevelMatchesReplay', emptyReplayConsistent, { sec11: emptySec11.split('\n').filter((l) => /验证级别|回放状态/.test(l)) });

  // ---- 5. 快速画像报告与真实 UCI 数据 ----
  const qp = buildQuickProfile(csvText, '这组数据的学习时间与成绩分布');
  const qp2 = buildQuickProfile(csvText, '这组数据的学习时间与成绩分布');
  const qpReport = qp.reportMarkdown;
  const qpSummaryOk = qp.ok && qp.rowCount === 395 && qp.columnCount === 33 && qp.stats.length === 16 &&
    qp.summary.numericColumnCount === 16 && qp.summary.categoricalColumnCount === 17 && qp.summary.missingTotal === 0 && qp.summary.completeRows === 395 && qp.charts.length === 2;
  check('quickProfileSummaryTruth', qpSummaryOk, qp.summary);
  const qpStatRows = {};
  for (const line of qpReport.split('\n')) {
    const m = line.match(/^\| ([A-Za-z][A-Za-z0-9]*) \| (\d+) \| (\d+) \| ([-\d.]+) \| ([-\d.]+) \| ([-\d.]+|—) \| ([-\d.]+) \| ([-\d.]+) \|/);
    if (m) qpStatRows[m[1]] = m.slice(2);
  }
  const qpStatsOk = truth.numericCols.length === 16 && truth.numericCols.every((c) => {
    const row = qpStatRows[c]; const t = truth.stats[c];
    return row && Number(row[0]) === t.n && Number(row[1]) === t.missing && row[2] === round(t.mean, 2) && row[3] === round(t.median, 2) && row[4] === round(t.stdev, 2) && row[5] === round(t.min, 2) && row[6] === round(t.max, 2);
  });
  check('quickProfileReportStatsTruth', qpStatsOk, { rows: Object.keys(qpStatRows).length });
  const qpReportClean = qpReport === qp2.reportMarkdown && !/user_provided|dataCategory/.test(qpReport) && !/https?:\/\/|@font-face|@import|<script/i.test(qpReport) &&
    qpReport.includes('# 本地数据画像报告') && qpReport.includes('数据类别：用户提供') && qpReport.includes('不构成证据链研究') && qpReport.includes('样本量：n = 395');
  check('quickProfileReportDeterministicAndClean', qpReportClean);
  const qpXss = buildQuickProfile('score,hours\n12,3\n15,5\n18,7\n', '<img src=x onerror="window.__x=1">学习时间');
  check('quickProfileReportEscapesQuestion', qpXss.reportMarkdown.includes('&lt;img') && !qpXss.reportMarkdown.includes('<img'));
  const qpAbnormal = {
    noNumeric: buildQuickProfile('name,city\nAlice,Beijing\nBob,Shanghai\n', ''),
    singleRow: buildQuickProfile('x,y\n5,10\n', ''),
    allMissing: buildQuickProfile('x,y\n,\n,\n', ''),
    empty: buildQuickProfile('   \n', ''),
    headerOnly: buildQuickProfile('id,score\n', ''),
    duplicate: buildQuickProfile('a,a\n1,2\n', ''),
    mismatch: buildQuickProfile('a,b\n1,2,3\n', '')
  };
  const qpAbnormalOk = qpAbnormal.noNumeric.status === 'no_numeric' && qpAbnormal.noNumeric.stats.length === 0 && qpAbnormal.noNumeric.charts.length === 1 &&
    qpAbnormal.noNumeric.reportMarkdown.includes('无数值列') && qpAbnormal.noNumeric.reportMarkdown.includes('不计算均值') &&
    qpAbnormal.singleRow.status === 'insufficient_n' && qpAbnormal.singleRow.stats.every((s) => s.stdev === null) && qpAbnormal.singleRow.reportMarkdown.includes('| — |') && qpAbnormal.singleRow.reportMarkdown.includes('有效样本不足（仅 1 行）') &&
    qpAbnormal.allMissing.status === 'no_numeric' && qpAbnormal.allMissing.summary.missingTotal === 4 && qpAbnormal.allMissing.charts.length === 1 &&
    qpAbnormal.empty.ok === false && qpAbnormal.headerOnly.ok === false && qpAbnormal.duplicate.ok === false && qpAbnormal.mismatch.ok === false &&
    qpAbnormal.empty.error.includes('请先粘贴 CSV') && qpAbnormal.headerOnly.error.includes('没有可解析的数据行') && qpAbnormal.duplicate.error.includes('列名重复') && qpAbnormal.mismatch.error.includes('列数不一致');
  check('quickProfileAbnormalStates', qpAbnormalOk, { noNumeric: qpAbnormal.noNumeric.status, singleRow: qpAbnormal.singleRow.status });

  const reportBytes = Buffer.byteLength(qpReport, 'utf8');
  const reportSha = sha256(Buffer.from(qpReport, 'utf8'));
  const dossierBytes = Buffer.byteLength(md, 'utf8');
  const dossierSha = sha256(Buffer.from(md, 'utf8'));
  const bundleBytes = Buffer.byteLength(demo.files['run-bundle.json'], 'utf8');
  const bundleSha = sha256(Buffer.from(demo.files['run-bundle.json'], 'utf8'));
  const dossierHash = bundle.artifacts.find((a) => a.id === 'art-dossier-v1')?.hash;
  const exportHashesOk = dossierBytes === EXPECT_DOSSIER_BYTES && dossierSha === EXPECT_DOSSIER_SHA &&
    bundleBytes === EXPECT_BUNDLE_BYTES && bundleSha === EXPECT_BUNDLE_SHA &&
    reportBytes === EXPECT_QUICK_REPORT_BYTES && reportSha === EXPECT_QUICK_REPORT_SHA &&
    dossierHash === EXPECT_DOSSIER_HASH;
  check('exportHashesMatchExpected', exportHashesOk, {
    dossier: { bytes: dossierBytes, sha256: dossierSha, expectBytes: EXPECT_DOSSIER_BYTES, expectSha: EXPECT_DOSSIER_SHA },
    bundle: { bytes: bundleBytes, sha256: bundleSha, expectBytes: EXPECT_BUNDLE_BYTES, expectSha: EXPECT_BUNDLE_SHA },
    quickReport: { bytes: reportBytes, sha256: reportSha, expectBytes: EXPECT_QUICK_REPORT_BYTES, expectSha: EXPECT_QUICK_REPORT_SHA },
    dossierHash, expectDossierHash: EXPECT_DOSSIER_HASH
  });
  return {
    checks,
    details,
    outputs: {
      dossierBytes, dossierSha256: dossierSha,
      bundleBytes, bundleSha256: bundleSha,
      quickReportBytes: reportBytes, quickReportSha256: reportSha,
      bundleCounts: { session: bundle.session.length, events: bundle.events.length, artifacts: bundle.artifacts.length, evidence: bundle.evidence.length, claims: bundle.claims.length, findings: bundle.findings.length, decisions: bundle.decisions.length, limitations: lims.length },
      truth: { rows: truth.rowCount, columns: truth.columnCount, g3Mean: +truth.g3.mean.toFixed(6), g3Stdev: +truth.g3.stdev.toFixed(6), porRows, corrG2: +truth.correlations.G2.toFixed(6), corrStudytime: +truth.correlations.studytime.toFixed(6) },
      findingsEvidence: { pEqLtLines: pEqLtLines.slice(0, 3), tableP: { G2: corrRows.G2?.p, studytime: corrRows.studytime?.p, failures: corrRows.failures?.p }, clm12, nearDupPairs, dossierNearDupPairs, limitationsCount: lims.length, dossierLimitationsCount: dossierLims.length, risksMissing, sec8Bullets, causalTheme, emptySec11Lines: emptySec11.split('\n').filter((l) => /验证级别|回放状态/.test(l)) }
    }
  };
}

// ======================= Chrome 侧：CDP 可访问性与视觉自检 =======================

function findBrowser() {
  const candidates = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  for (const p of candidates) if (existsSync(p) && !p.includes('trae-browser')) return p;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    for (const d of (process.env.PATH || '').split(':')) {
      const p = join(d, name);
      if (existsSync(p) && !p.includes('trae-browser')) return p;
    }
  }
  throw new Error('未找到 Chrome/Chromium（可用 CHROME_BIN 指定）');
}
class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('CDP WebSocket 连接失败'))); });
    this.ws.addEventListener('message', (ev) => {
      let msg; try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.id) {
        const p = this.pending.get(msg.id); if (!p) return; this.pending.delete(msg.id); clearTimeout(p.t);
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`)); else p.resolve(msg.result);
        return;
      }
      for (const fn of (this.handlers.get(msg.method) || [])) { try { fn(msg.params, msg.sessionId); } catch { /* ignore */ } }
    });
  }
  send(method, params = {}, sessionId) {
    const id = this.id++; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method} 超时`)); }, 30000);
      this.pending.set(id, { resolve, reject, t, method });
      this.ws.send(JSON.stringify(msg));
    });
  }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

function contrastScanFn() {
  function parse(s) {
    const m = String(s || '').match(/rgba?\(([^)]+)\)/); if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    if (p.length < 3 || p.some((n) => !isFinite(n))) return null;
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function over(f, b) { const a = f.a + b.a * (1 - f.a); if (a <= 0) return { r: 255, g: 255, b: 255, a: 0 }; return { r: (f.r * f.a + b.r * b.a * (1 - f.a)) / a, g: (f.g * f.a + b.g * b.a * (1 - f.a)) / a, b: (f.b * f.a + b.b * b.a * (1 - f.a)) / a, a }; }
  function lum(c) { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
  function ratio(a, b) { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
  function visible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest('[hidden]') || el.closest('.sr-only')) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false;
    return true;
  }
  function effBg(el) {
    const layers = []; let n = el;
    while (n && n.nodeType === 1) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0) layers.push(c); if (c && c.a >= 1) break; n = n.parentElement; }
    let bg = parse(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    return bg;
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let nodes = 0, min = Infinity, minText = ''; const bad = []; let cur;
  while ((cur = walker.nextNode())) {
    const t = String(cur.nodeValue || '').replace(/\s+/g, ' ').trim(); if (!t) continue;
    const el = cur.parentElement; if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
    if (!visible(el)) continue;
    const st = getComputedStyle(el); const fg = parse(st.color); if (!fg) continue;
    const bg = effBg(el); const r = ratio(over(fg, bg), bg); nodes++;
    if (r < min) { min = r; minText = t.slice(0, 50); }
    const size = parseFloat(st.fontSize) || 13, weight = parseInt(st.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700); const th = large ? 3 : 4.5;
    if (r + 1e-6 < th) bad.push({ text: t.slice(0, 60), ratio: +r.toFixed(2), threshold: th, color: st.color, size, weight });
  }
  return { nodes, minRatio: +(Number.isFinite(min) ? min : 0).toFixed(2), minText, violationCount: bad.length, violations: bad.slice(0, 6) };
}
function clipScanExpr(rootSel) {
  return `(() => {
    const root = document.querySelector(${JSON.stringify(rootSel)});
    if (!root) return { missing: true, items: [] };
    const items = [];
    for (const el of root.querySelectorAll('*')) {
      if (!(el instanceof HTMLElement)) continue;
      if (el.clientWidth <= 0 || el.scrollWidth <= el.clientWidth + 1) continue;
      const st = getComputedStyle(el);
      if (st.overflowX !== 'visible') continue;
      let p = el.parentElement; let clipped = false; let why = ''; let skip = false;
      while (p) {
        const ps = getComputedStyle(p);
        if (ps.overflowX === 'auto' || ps.overflowX === 'scroll') { p = null; break; }
        if (ps.overflowX === 'hidden' || ps.overflowX === 'clip') {
          if ((p.classList && p.classList.contains('sr-only')) || (ps.position === 'absolute' && parseFloat(ps.width) <= 1 && parseFloat(ps.height) <= 1)) { skip = true; break; }
          const er = el.getBoundingClientRect(); const pr = p.getBoundingClientRect();
          const bl = parseFloat(ps.borderLeftWidth) || 0; const brd = parseFloat(ps.borderRightWidth) || 0;
          if (er.right > pr.right - brd + 1 || er.left < pr.left + bl - 1) { clipped = true; why = 'ancestor:' + p.tagName + '.' + (typeof p.className === 'string' ? p.className : ''); }
          break;
        }
        p = p.parentElement;
      }
      if (skip) continue;
      if (!clipped) { const er = el.getBoundingClientRect(); if (er.right > innerWidth + 1 || er.left < -1) { clipped = true; why = 'viewport'; } }
      if (clipped) items.push({ tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', over: el.scrollWidth - el.clientWidth, why, text: (el.textContent || '').trim().slice(0, 40) });
    }
    return { missing: false, items: items.slice(0, 10) };
  })()`;
}
function typoScanExpr(rootSel) {
  return `(() => {
    const root = document.querySelector(${JSON.stringify(rootSel)});
    if (!root) return { missing: true, sizes: {}, offenders: [] };
    const allowed = [7.5, 11, 12, 13, 14, 16, 18, 27];
    const sizes = {}; const offenders = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let cur;
    while ((cur = walker.nextNode())) {
      const t = String(cur.nodeValue || '').replace(/\\s+/g, ' ').trim(); if (!t) continue;
      const el = cur.parentElement; if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TITLE'].includes(el.tagName)) continue;
      if (el.closest('.sr-only') || el.closest('[hidden]')) continue;
      const dt = el.closest('details'); if (dt && !dt.open && !el.closest('summary')) continue;
      const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
      const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) continue;
      const fs = parseFloat(st.fontSize); if (!Number.isFinite(fs)) continue;
      sizes[fs] = (sizes[fs] || 0) + 1;
      if (!allowed.includes(fs) && offenders.length < 20) offenders.push({ fs, tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', text: t.slice(0, 30) });
    }
    return { missing: false, sizes, offenders };
  })()`;
}

const activeInfoExpr = `(() => {
  const e = document.activeElement;
  if (!e) return { id: '', tag: 'NONE', name: '', cls: '', focusIndicator: false };
  const r = e.getBoundingClientRect(); const st = getComputedStyle(e);
  const outlineOk = st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) >= 2;
  const shadowOk = !!st.boxShadow && st.boxShadow !== 'none';
  const composer = e.closest ? e.closest('.composer-inner') : null;
  const composerRing = !!(composer && composer.matches(':focus-within') && getComputedStyle(composer).boxShadow !== 'none');
  const focusIndicator = outlineOk || shadowOk || composerRing;
  const indicator = outlineOk ? ('outline ' + st.outlineStyle + ' ' + st.outlineWidth) : (composerRing ? 'composer :focus-within ring' : (shadowOk ? 'box-shadow' : 'none'));
  return {
    id: e.id || '', tag: e.tagName, cls: typeof e.className === 'string' ? e.className.slice(0, 40) : '',
    name: (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 48),
    visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
    full: r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1,
    focusVisible: e.matches(':focus-visible'),
    outline: st.outlineStyle + ' ' + st.outlineWidth,
    focusIndicator, indicator,
    insideModal: !!e.closest('#exportModal,#newModal'),
    inSidebar: !!e.closest('#sidebar'), inWorkbench: !!e.closest('#workbench'),
    disabled: !!e.disabled
  };
})()`;

const headingDomExpr = `(() => {
  const list = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6'))
    .filter((e) => !e.closest('[hidden]') && !e.closest('[inert]') && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0)
    .map((e) => ({ level: Number(e.tagName[1]), tag: e.tagName, text: e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 48), inModal: !!e.closest('#exportModal,#newModal'), inWorkbench: !!e.closest('#workbench') }));
  return list;
})()`;

function headingSkips(list) {
  const skips = [];
  for (let i = 1; i < list.length; i++) {
    if (list[i].level > list[i - 1].level + 1) skips.push({ from: list[i - 1], to: list[i] });
  }
  return skips;
}

function analyzeAx(nodes) {
  const interactive = new Set(['button', 'textbox', 'link', 'checkbox', 'radio', 'combobox', 'listbox', 'slider', 'spinbutton', 'tab', 'menuitem', 'switch', 'searchbox', 'DisclosureTriangle', 'separator']);
  const landmarks = []; const headings = []; const unnamed = []; const regionNames = []; const byRole = {};
  for (const n of nodes) {
    if (n.ignored) continue;
    const role = n.role?.value || ''; const name = n.name?.value ?? '';
    byRole[role] = (byRole[role] || 0) + 1;
    if (role === 'heading') headings.push({ level: n.properties?.find((p) => p.name === 'level')?.value?.value, name });
    if (['main', 'navigation', 'complementary', 'banner', 'contentinfo', 'region', 'form', 'search', 'dialog'].includes(role)) {
      landmarks.push({ role, name });
      if (role === 'region') regionNames.push(name);
    }
    if (interactive.has(role) && !String(name).trim()) unnamed.push({ role });
  }
  return { landmarks, headings, unnamed, regionNames, byRole };
}

async function auditChrome() {
  const report = { browser: null, browserPath: findBrowser(), viewports: {}, reducedMotion: null, mobileDrawer: null, workbench: null };
  const profileDir = mkdtempSync(join(tmpdir(), 't21a-profile-'));
  const tmp = mkdtempSync(join(tmpdir(), 't21a-tmp-'));
  let cdp; let chrome;
  try {
    chrome = spawn(report.browserPath, [
      '--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
      '--disable-sync', '--disable-features=Translate,MediaRouter,OptimizationHints', '--metrics-recording-only',
      '--mute-audio', '--hide-scrollbars', '--window-size=1440,900', '--remote-debugging-port=0',
      `--user-data-dir=${profileDir}`, 'about:blank'
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    let errTail = ''; chrome.stderr.on('data', (d) => { errTail = (errTail + d.toString()).slice(-1500); });
    const portFile = join(profileDir, 'DevToolsActivePort');
    const tLaunch = Date.now();
    while (!existsSync(portFile)) { if (Date.now() - tLaunch > 20000) throw new Error('浏览器启动超时：' + errTail); await sleep(50); }
    const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${Number(port)}${wsPath}`); await cdp.open();
    report.browser = (await cdp.send('Browser.getVersion')).product;
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    const send = (method, params = {}) => cdp.send(method, params, sessionId);
    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed');
      return r.result?.value;
    };
    const waitFor = async (expr, desc, timeout = 15000) => {
      const t = Date.now();
      while (Date.now() - t < timeout) { try { if (await evaluate(`Boolean(${expr})`)) return true; } catch { /* ignore */ } await sleep(40); }
      throw new Error('等待超时：' + desc);
    };
    const press = async (key, code, vk, text) => {
      const base = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: 0 };
      if (text !== undefined) { base.text = text; base.unmodifiedText = text; }
      await send('Input.dispatchKeyEvent', { type: text !== undefined ? 'keyDown' : 'rawKeyDown', ...base });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: 0 });
    };
    const click = async (sel) => {
      const r = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'missing'; if (el.disabled) return 'disabled'; el.scrollIntoView({ block: 'center', inline: 'center' }); el.click(); return 'ok'; })()`);
      if (r !== 'ok') throw new Error(`点击 ${sel} 失败：${r}`);
    };
    const ax = async () => analyzeAx((await send('Accessibility.getFullAXTree', {})).nodes);
    const active = () => evaluate(activeInfoExpr);
    const tabSeq = async (max, stopOnBody = true) => {
      const out = [];
      for (let i = 0; i < max; i++) {
        await press('Tab', 'Tab', 9); await sleep(22);
        const info = await active();
        if (stopOnBody && info.tag === 'BODY') break;
        out.push(info);
        if (out.length > 1 && out[0].id && info.id === out[0].id && info.tag === out[0].tag) break;
      }
      return out;
    };
    const backgroundCheck = async (modalSel, axData) => {
      const dom = await evaluate(`(() => { const app = document.getElementById('app'); return { appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden'), modalOpen: !document.querySelector(${JSON.stringify(modalSel)}).hidden }; })()`);
      const bgNodes = axData.landmarks.filter((l) => ['main', 'complementary', 'banner', 'contentinfo'].includes(l.role)).map((l) => l.role + ':' + l.name);
      const bgTextboxes = (axData.byRole.textbox || 0) > 0 && axData.landmarks.some((l) => l.role === 'main');
      const bgHeadings = axData.headings.filter((h) => ['Study Agent', '先选一种研究方式'].includes(h.name)).map((h) => h.name);
      return { ...dom, backgroundLandmarks: bgNodes, backgroundHeadings: bgHeadings, textboxRoleCount: axData.byRole.textbox || 0, backgroundExposed: bgNodes.length > 0 || bgHeadings.length > 0 || bgTextboxes };
    };
    const visualExpr = (modalSel, previewSel) => `(() => {
      const modal = document.querySelector(${JSON.stringify(modalSel + ' .modal')});
      const preview = document.querySelector(${JSON.stringify(previewSel)});
      const m = modal; const b = modal ? modal.querySelector('.modal-body') : null;
      const h2 = modal ? modal.querySelector('.modal-head h2') : null;
      const previewHead = preview ? (preview.querySelector('.dp-head-title') || (modal ? modal.querySelector('#localResultTitle') : null)) : null;
      const sections = preview ? Array.from(preview.querySelectorAll('.dp-section-title')) : [];
      const rootRect = preview ? preview.getBoundingClientRect() : null;
      return {
        docOverflow: document.documentElement.scrollWidth - innerWidth,
        bodyOverflow: document.body.scrollWidth - innerWidth,
        modalOverflowX: m ? m.scrollWidth - m.clientWidth : null,
        modalBodyOverflowX: b ? b.scrollWidth - b.clientWidth : null,
        previewFits: !!rootRect && rootRect.width > 0 && rootRect.left >= -1 && rootRect.right <= innerWidth + 1,
        fonts: {
          modalH2: h2 ? parseFloat(getComputedStyle(h2).fontSize) : null,
          previewHead: previewHead ? parseFloat(getComputedStyle(previewHead).fontSize) : null,
          previewHeadTag: previewHead ? previewHead.tagName : null,
          sections: sections.map((x) => parseFloat(getComputedStyle(x).fontSize)),
          sectionTags: sections.map((x) => x.tagName)
        },
        links: (preview ? preview.querySelectorAll('a').length : 0) + (modal ? modal.querySelectorAll('a[href]').length : 0),
        scripts: (preview ? preview.querySelectorAll('script').length : 0) + (modal ? modal.querySelectorAll('script').length : 0)
      };
    })()`;

    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Log.enable'); await send('Accessibility.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        window.__storageWrites = []; window.__netCalls = [];
        try { const orig = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { try { window.__storageWrites.push({ type: 'storage', key: String(k) }); } catch {} return orig.call(this, k, v); }; } catch {}
        try { const d = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie'); if (d && d.set) Object.defineProperty(Document.prototype, 'cookie', { configurable: d.configurable, enumerable: d.enumerable, get: d.get, set(v) { try { window.__storageWrites.push({ type: 'cookie', key: String(v).slice(0, 24) }); } catch {} return d.set.call(this, v); } }); } catch {}
        try { if (window.fetch) { const o = window.fetch; window.fetch = function (...a) { try { window.__netCalls.push({ type: 'fetch', url: String(a[0]).slice(0, 100) }); } catch {} return o.apply(this, a); }; } const xo = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (m, u, ...r) { try { window.__netCalls.push({ type: 'xhr', url: String(u).slice(0, 100) }); } catch {} return xo.call(this, m, u, ...r); }; if (window.WebSocket) { const WO = window.WebSocket; window.WebSocket = function (...a) { try { window.__netCalls.push({ type: 'ws' }); } catch {} return new WO(...a); }; window.WebSocket.prototype = WO.prototype; } } catch {}
      })();`
    });
    let requests = []; let consoleErrors = []; let pageErrors = []; let logErrors = [];
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); });
    cdp.on('Runtime.exceptionThrown', (p) => { const d = p.exceptionDetails || {}; pageErrors.push(d.exception?.description || d.text || 'exception'); });
    cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) requests.push(p.request.url); });
    cdp.on('Log.entryAdded', (p) => { const e = p.entry || {}; if (e.level === 'error') logErrors.push(`${e.source || ''}: ${e.text || ''}`); });

    const csv = readFileSync(join(root, 'src/data/uci-student-performance/student-mat.csv'), 'utf8');
    const cases = [
      { id: '1440x900', w: 1440, h: 900, deep: true },
      { id: '1366x768', w: 1366, h: 768, deep: false },
      { id: '640x640', w: 640, h: 640, deep: false },
      { id: '320x640', w: 320, h: 640, deep: true }
    ];

    for (const c of cases) {
      requests = []; consoleErrors = []; pageErrors = []; logErrors = [];
      await send('Emulation.setDeviceMetricsOverride', { width: c.w, height: c.h, deviceScaleFactor: 1, mobile: false });
      await sleep(40);
      await send('Page.navigate', { url: pathToFileURL(args.html).href });
      await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '页面初始化');
      await sleep(120);
      const res = { id: c.id, viewport: [c.w, c.h], states: {}, focus: {}, visual: {}, errors: null };
      try {
        // ---------- 初始首屏 ----------
        const initialHeadings = await evaluate(headingDomExpr);
        const initialAx = c.deep ? await ax() : null;
        const initialSeq = await tabSeq(16, true);
        const initialDom = await evaluate(`(() => ({
          sidebarInert: !!document.getElementById('sidebar').inert,
          workbenchInert: !!document.getElementById('workbench').inert,
          docLang: document.documentElement.lang,
          duplicateIds: (() => { const seen = new Map(); const dup = []; for (const el of document.querySelectorAll('[id]')) { const id = el.id; if (seen.has(id)) dup.push(id); else seen.set(id, 1); } return [...new Set(dup)]; })(),
          ariaRefs: (() => { const bad = []; for (const el of document.querySelectorAll('[aria-labelledby],[aria-describedby],[aria-controls]')) { for (const attr of ['aria-labelledby', 'aria-describedby', 'aria-controls']) { const val = el.getAttribute(attr); if (!val) continue; for (const id of val.split(/\\s+/)) { if (id && !document.getElementById(id)) bad.push({ attr, id, tag: el.tagName, cls: typeof el.className === 'string' ? el.className.slice(0, 24) : '' }); } } } return bad; })()
        }))()`);
        res.states.initial = {
          headings: initialHeadings, headingSkips: headingSkips(initialHeadings),
          ax: initialAx ? { landmarks: initialAx.landmarks, unnamedInteractive: initialAx.unnamed, regionNames: initialAx.regionNames, headingCount: initialAx.headings.length, byRole: initialAx.byRole } : null,
          dom: initialDom, tabSeq: initialSeq
        };
        res.focus.initialSeq = initialSeq.map((x) => ({ id: x.id, tag: x.tag, name: x.name, visible: x.visible, focusVisible: x.focusVisible, outline: x.outline, indicator: x.indicator, focusIndicator: x.focusIndicator }));

        // ---------- prefers-reduced-motion（1440） ----------
        if (c.deep && c.w === 1440) {
          const motionExpr = `(() => {
            const all = Array.from(document.querySelectorAll('*'));
            let transitions = 0, animations = 0, scrollBehaviors = 0;
            for (const e of all) {
              const s = getComputedStyle(e);
              if (s.transitionDuration.split(',').some((d) => parseFloat(d) > 0)) transitions++;
              if (s.animationName && s.animationName !== 'none') animations++;
              if (s.scrollBehavior && s.scrollBehavior !== 'auto') scrollBehaviors++;
            }
            return { match: matchMedia('(prefers-reduced-motion: reduce)').matches, transitions, animations, scrollBehaviors, htmlScroll: getComputedStyle(document.documentElement).scrollBehavior, bodyScroll: getComputedStyle(document.body).scrollBehavior };
          })()`;
          // 显式模拟 no-preference 再采集 before，避免宿主系统关闭动画时默认即为 reduce 造成误报。
          await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
          await sleep(60);
          const before = await evaluate(motionExpr);
          await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
          await sleep(80);
          const after = await evaluate(motionExpr);
          report.reducedMotion = { initialBefore: before, initialAfter: after, gateBefore: null, gateAfter: null };
          await send('Emulation.setEmulatedMedia', { media: '', features: [] });
          await sleep(40);
        }

        // ---------- 闸门：键盘 Enter 启动内置演示 ----------
        await evaluate("document.getElementById('btnLoadDemo').focus()");
        await press('Enter', 'Enter', 13, '\r');
        await waitFor("document.getElementById('statusChip').textContent.includes('等你拍板')", 'HUMAN_GATE');
        await sleep(180);
        const focusAfterLaunch = await active();
        const gateHeadings = await evaluate(headingDomExpr);
        const gateAx = c.deep ? await ax() : null;
        const gateA11yDetails = await evaluate(`(() => {
          const fs = (sel) => { const el = document.querySelector(sel); return el ? parseFloat(getComputedStyle(el).fontSize) : null; };
          const items = Array.from(document.querySelectorAll('.gate-decision-item')).map((el) => {
            const label = el.getAttribute('aria-label') || '';
            const descId = el.getAttribute('aria-describedby') || '';
            const descEl = descId ? document.getElementById(descId) : null;
            return { label, labelLen: label.length, hasFullClaimInLabel: /涉及主张/.test(label), descId, descExists: !!descEl, descText: descEl ? descEl.textContent.trim() : '', descHasClaim: !!(descEl && /涉及主张：/.test(descEl.textContent || '')) };
          });
          return {
            fonts: { routeTitle: fs('.route-receipt .route-title'), planQ: fs('.plan-q'), evMiniH3: fs('.ev-mini h3'), gateColH2: fs('.gate-col-head h2'), legendH3: fs('.gd-legend-item h3') },
            tags: { routeTitle: document.querySelector('.route-receipt .route-title')?.tagName || null, planQ: document.querySelector('.plan-q')?.tagName || null, evMini: document.querySelector('.ev-mini h3')?.tagName || null },
            decisionItems: items
          };
        })()`);
        let gateSeq = [];
        if (c.w === 1440) { await press('Tab', 'Tab', 9); await sleep(22); gateSeq.push(await active()); for (let i = 0; i < 7; i++) { await press('Tab', 'Tab', 9); await sleep(18); gateSeq.push(await active()); } }
        res.states.gate = {
          headings: gateHeadings, headingSkips: headingSkips(gateHeadings),
          focusAfterLaunch,
          a11yDetails: gateA11yDetails,
          ax: gateAx ? { landmarks: gateAx.landmarks, unnamedInteractive: gateAx.unnamed, regionNames: gateAx.regionNames, longRegions: gateAx.regionNames.filter((n) => n.length > 80), byRole: gateAx.byRole } : null
        };
        res.focus.gateAfterLaunch = { id: focusAfterLaunch.id, tag: focusAfterLaunch.tag, name: focusAfterLaunch.name, visible: focusAfterLaunch.visible, focusVisible: focusAfterLaunch.focusVisible, outline: focusAfterLaunch.outline, indicator: focusAfterLaunch.indicator, focusIndicator: focusAfterLaunch.focusIndicator };
        res.focus.gateSeq = gateSeq.map((x) => ({ id: x.id, tag: x.tag, name: x.name, visible: x.visible, focusVisible: x.focusVisible, outline: x.outline, indicator: x.indicator, focusIndicator: x.focusIndicator }));

        if (c.deep && c.w === 1440) {
          const motionExpr = `(() => {
            const all = Array.from(document.querySelectorAll('*'));
            let transitions = 0, animations = 0, scrollBehaviors = 0;
            for (const e of all) {
              const s = getComputedStyle(e);
              if (s.transitionDuration.split(',').some((d) => parseFloat(d) > 0)) transitions++;
              if (s.animationName && s.animationName !== 'none') animations++;
              if (s.scrollBehavior && s.scrollBehavior !== 'auto') scrollBehaviors++;
            }
            const dot = document.querySelector('.dot.waiting,.dot.running'); const bar = document.querySelector('.stage.active .stage-bar');
            return { match: matchMedia('(prefers-reduced-motion: reduce)').matches, transitions, animations, scrollBehaviors, dotAnim: dot ? getComputedStyle(dot).animationName : null, barAnim: bar ? getComputedStyle(bar).animationName : null };
          })()`;
          await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
          await sleep(60);
          const before = await evaluate(motionExpr);
          await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
          await sleep(80);
          const after = await evaluate(motionExpr);
          report.reducedMotion.gateBefore = before; report.reducedMotion.gateAfter = after;
          await send('Emulation.setEmulatedMedia', { media: '', features: [] });
          await sleep(40);
        }

        // 接受全部 blocker
        for (let guard = 0; guard < 6; guard++) {
          const open = await evaluate("Array.from(document.querySelectorAll('#gateCard .finding[data-severity=\"blocker\"][data-status=\"open\"]')).map((f) => f.getAttribute('data-finding'))");
          if (!open.length) break;
          const id = open[0];
          const hasBody = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${id}"] .finding-body'))`);
          if (!hasBody) { await click(`.finding[data-finding="${id}"] .finding-head`); await sleep(70); }
          await click(`[data-gate-action="accept"][data-finding="${id}"]`);
          await waitFor(`document.querySelector('.finding[data-finding="${id}"]')?.getAttribute('data-status') === 'resolved'`, '接受 ' + id);
          await sleep(90);
        }
        await waitFor("document.getElementById('statusChip').textContent.includes('可定稿')", '可定稿');

        // ---------- 导出弹窗 ----------
        await click('#btnRun');
        await waitFor("!document.getElementById('exportModal').hidden", '导出弹窗打开');
        await sleep(120);
        const exportAx = c.deep ? await ax() : null;
        const exportBg = await backgroundCheck('#exportModal', exportAx || { landmarks: [], headings: [], byRole: {} });
        const exportHeadings = await evaluate(headingDomExpr);
        const exportModalHeadings = exportHeadings.filter((h) => h.inModal);
        const exportVisual = await evaluate(visualExpr('#exportModal', '#exportModal .dossier-preview'));
        const exportClip = await evaluate(clipScanExpr('#exportModal .modal'));
        const exportTypo = await evaluate(typoScanExpr('#exportModal .modal'));
        const exportContrast = await evaluate(`(${contrastScanFn.toString()})()`);
        await evaluate("document.getElementById('btnCloseModal').focus()");
        const exportSeq = [];
        for (let i = 0; i < 14; i++) {
          await press('Tab', 'Tab', 9); await sleep(20);
          const info = await active(); exportSeq.push(info);
          if (i >= 10 && info.cls.includes('dossier-chart-scroll')) break;
        }
        res.states.export = {
          headings: exportModalHeadings, headingSkips: headingSkips(exportModalHeadings),
          background: exportBg,
          ax: exportAx ? { landmarks: exportAx.landmarks, unnamedInteractive: exportAx.unnamed, dialogNames: exportAx.landmarks.filter((l) => l.role === 'dialog').map((l) => l.name), regionNames: exportAx.regionNames } : null,
          tabSeq: exportSeq
        };
        res.visual.export = {
          docOverflow: exportVisual.docOverflow, bodyOverflow: exportVisual.bodyOverflow, modalOverflowX: exportVisual.modalOverflowX, modalBodyOverflowX: exportVisual.modalBodyOverflowX,
          previewFits: exportVisual.previewFits, clipCount: exportClip.items.length, clip: exportClip.items,
          typoOffenders: exportTypo.offenders.length, typo: exportTypo.offenders, contrast: { minRatio: exportContrast.minRatio, violationCount: exportContrast.violationCount, violations: exportContrast.violations },
          fonts: exportVisual.fonts, links: exportVisual.links, scripts: exportVisual.scripts,
          focusSeqOk: exportSeq.every((x) => x.insideModal && x.visible && x.focusVisible && x.focusIndicator) && exportSeq.some((x) => x.cls.includes('dossier-chart-scroll')) && exportSeq.some((x) => x.name.includes('导出 Markdown 档案'))
        };
        // Esc 关闭并记录焦点返回 + 背景恢复
        await press('Escape', 'Escape', 27);
        await waitFor("document.getElementById('exportModal').hidden", '关闭导出弹窗');
        await sleep(80);
        res.focus.exportEscReturn = await active();
        const exportClosedDom = await evaluate(`(() => { const app = document.getElementById('app'); return { appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden'), modalHidden: document.getElementById('exportModal').hidden }; })()`);
        const exportClosedAx = c.deep ? await ax() : null;
        res.states.export.closed = { ...exportClosedDom, backgroundRestored: exportClosedAx ? exportClosedAx.landmarks.some((l) => l.role === 'main' && l.name === '对话与任务流') : null };

        // ---------- 工作台（仅 1440） ----------
        if (c.w === 1440) {
          await click('#btnWbToggle');
          await waitFor("getComputedStyle(document.getElementById('workbench')).display !== 'none' && document.getElementById('workbench').getAttribute('inert') === null", '打开工作台');
          await click('#wbtab-artifacts');
          await waitFor("Boolean(document.querySelector('#wbPanel [data-artifact=\"dossier\"]:not([disabled])'))", '档案产物入口');
          await click('#wbPanel [data-artifact="dossier"]');
          await waitFor("Boolean(document.querySelector('#workbench .artifact-detail .dossier-preview'))", '工作台预览');
          await sleep(120);
          const wbAx = await ax();
          const wbHeadings = (await evaluate(headingDomExpr)).filter((h) => h.inWorkbench);
          const wbVisual = await evaluate(visualExpr('#workbench .artifact-detail', '#workbench .artifact-detail .dossier-preview'));
          const wbClip = await evaluate(clipScanExpr('#workbench .artifact-detail'));
          const wbTypo = await evaluate(typoScanExpr('#workbench .artifact-detail'));
          const wbContrast = await evaluate(`(${contrastScanFn.toString()})()`);
          report.workbench = {
            headings: wbHeadings, headingSkips: headingSkips(wbHeadings),
            landmarks: wbAx.landmarks.filter((l) => l.role === 'complementary' || l.name === '研究档案预览'),
            unnamedInteractive: wbAx.unnamed,
            visual: { docOverflow: wbVisual.docOverflow, clipCount: wbClip.items.length, clip: wbClip.items, typoOffenders: wbTypo.offenders.length, contrast: { minRatio: wbContrast.minRatio, violationCount: wbContrast.violationCount }, fonts: wbVisual.fonts, previewFits: wbVisual.previewFits }
          };
          await click('#btnWbClose'); await sleep(120);
          res.focus.workbenchCloseReturn = await active();
        }

        // ---------- 快速画像 ----------
        await send('Page.navigate', { url: pathToFileURL(args.html).href });
        await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '快速画像初始化');
        await sleep(100);
        await evaluate("document.getElementById('btnQuickProfile').focus()");
        await press('Enter', 'Enter', 13, '\r');
        await waitFor("!document.getElementById('newModal').hidden", '快速画像弹窗');
        await sleep(100);
        const quickOpenFocus = await active();
        const quickOpenAx = c.deep ? await ax() : null;
        const quickOpenSeq = [];
        for (let i = 0; i < 6; i++) { await press('Tab', 'Tab', 9); await sleep(18); quickOpenSeq.push(await active()); }
        await evaluate(`(() => { const c = document.getElementById('newCsv'); c.focus(); c.value = ${JSON.stringify(csv)}; c.dispatchEvent(new Event('input', { bubbles: true })); const q = document.getElementById('newQuestion'); if (q) q.value = 'T-21A 可访问性自检'; })()`);
        await evaluate("document.getElementById('newSubmit').focus()");
        await press('Enter', 'Enter', 13, '\r');
        await waitFor("Boolean(document.querySelector('#localResult .quick-profile-extras'))", '快速画像结果');
        await sleep(150);
        const quickResultFocus = await active();
        const quickAx = c.deep ? await ax() : null;
        const quickBg = await backgroundCheck('#newModal', quickAx || { landmarks: [], headings: [], byRole: {} });
        const quickHeadingsAll = await evaluate(headingDomExpr);
        const quickModalHeadings = quickHeadingsAll.filter((h) => h.inModal);
        const quickVisual = await evaluate(visualExpr('#newModal', '#localResult .quick-profile-extras'));
        const quickClip = await evaluate(clipScanExpr('#newModal .modal'));
        const quickTypo = await evaluate(typoScanExpr('#newModal .modal'));
        const quickContrast = await evaluate(`(${contrastScanFn.toString()})()`);
        const quickSeq = [];
        for (let i = 0; i < 18; i++) {
          await press('Tab', 'Tab', 9); await sleep(18);
          const info = await active(); quickSeq.push(info);
          if (i >= 10 && info.id === 'newCancel') break;
        }
        res.states.quick = {
          openFocus: { id: quickOpenFocus.id, tag: quickOpenFocus.tag, visible: quickOpenFocus.visible, focusVisible: quickOpenFocus.focusVisible, outline: quickOpenFocus.outline, indicator: quickOpenFocus.indicator, focusIndicator: quickOpenFocus.focusIndicator },
          openTabSeq: quickOpenSeq.map((x) => ({ id: x.id, tag: x.tag, name: x.name, insideModal: x.insideModal, visible: x.visible, focusVisible: x.focusVisible, outline: x.outline, indicator: x.indicator, focusIndicator: x.focusIndicator })),
          headings: quickModalHeadings, headingSkips: headingSkips(quickModalHeadings),
          resultFocus: { id: quickResultFocus.id, tag: quickResultFocus.tag, name: quickResultFocus.name, visible: quickResultFocus.visible, focusVisible: quickResultFocus.focusVisible, outline: quickResultFocus.outline, indicator: quickResultFocus.indicator, focusIndicator: quickResultFocus.focusIndicator },
          background: quickBg,
          ax: quickAx ? { landmarks: quickAx.landmarks, unnamedInteractive: quickAx.unnamed, dialogNames: quickAx.landmarks.filter((l) => l.role === 'dialog').map((l) => l.name), regionNames: quickAx.regionNames, byRole: quickAx.byRole } : null,
          tabSeq: quickSeq
        };
        res.visual.quick = {
          docOverflow: quickVisual.docOverflow, bodyOverflow: quickVisual.bodyOverflow, modalOverflowX: quickVisual.modalOverflowX, modalBodyOverflowX: quickVisual.modalBodyOverflowX,
          previewFits: quickVisual.previewFits, clipCount: quickClip.items.length, clip: quickClip.items,
          typoOffenders: quickTypo.offenders.length, typo: quickTypo.offenders, contrast: { minRatio: quickContrast.minRatio, violationCount: quickContrast.violationCount, violations: quickContrast.violations },
          fonts: quickVisual.fonts, links: quickVisual.links, scripts: quickVisual.scripts,
          focusSeqOk: quickSeq.length > 0 && quickSeq.every((x) => x.insideModal && x.visible && x.focusVisible && x.focusIndicator) && quickSeq.some((x) => x.cls.includes('stat-table-wrap')) && quickSeq.some((x) => x.cls.includes('dossier-chart-scroll')) && quickSeq.some((x) => x.name.includes('导出画像报告')),
          resultFocusOk: quickResultFocus.id === 'localResultTitle' && quickResultFocus.focusVisible && quickResultFocus.focusIndicator && quickResultFocus.visible,
          openFocusOk: quickOpenFocus.id === 'newCsv' && quickOpenFocus.focusVisible && quickOpenFocus.focusIndicator
        };
        await press('Escape', 'Escape', 27);
        await waitFor("document.getElementById('newModal').hidden", '关闭快速画像');
        await sleep(80);
        res.focus.quickEscReturn = await active();
        const quickClosedDom = await evaluate(`(() => { const app = document.getElementById('app'); return { appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden'), modalHidden: document.getElementById('newModal').hidden }; })()`);
        const quickClosedAx = c.deep ? await ax() : null;
        res.states.quick.closed = { ...quickClosedDom, backgroundRestored: quickClosedAx ? quickClosedAx.landmarks.some((l) => l.role === 'main' && l.name === '对话与任务流') : null };

        // ---------- 新建研究模态（#btnNew / F1 焦点返回，1440 + 640 + 320） ----------
        if (c.w === 1440 || c.w === 640 || c.w === 320) {
          const nm = { mode: c.w === 1440 ? 'desktop' : 'mobile' };
          if (c.w === 1440) {
            await evaluate("document.getElementById('btnNew').focus()");
          } else {
            await evaluate("document.getElementById('btnMobileAgents').focus()");
            await press('Enter', 'Enter', 13, '\r'); await sleep(150);
            await waitFor("document.getElementById('sidebar').classList.contains('open')", '打开侧栏');
            await evaluate("document.getElementById('btnNew').focus()");
          }
          await press('Enter', 'Enter', 13, '\r');
          await waitFor("!document.getElementById('newModal').hidden", '新建研究弹窗');
          await sleep(100);
          nm.open = await evaluate(`(() => { const app = document.getElementById('app'); const m = document.querySelector('#newModal .modal'); return { appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden'), modalTitle: m?.querySelector('.modal-head h2')?.textContent.trim() || '', activeId: document.activeElement?.id || '' }; })()`);
          nm.tabSeq = [];
          for (let i = 0; i < 3; i++) { await press('Tab', 'Tab', 9); await sleep(20); const info = await active(); nm.tabSeq.push({ id: info.id, tag: info.tag, insideModal: info.insideModal, visible: info.visible, focusVisible: info.focusVisible, focusIndicator: info.focusIndicator }); }
          await press('Escape', 'Escape', 27);
          await waitFor("document.getElementById('newModal').hidden", '关闭新建研究弹窗');
          await sleep(100);
          nm.closed = await evaluate(`(() => { const app = document.getElementById('app'); return { appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden'), modalHidden: document.getElementById('newModal').hidden, sidebarInert: !!document.getElementById('sidebar').inert, sidebarOpen: document.getElementById('sidebar').classList.contains('open') }; })()`);
          nm.focusAfterEscape = await active();
          if (c.w === 1440) {
            await evaluate("document.getElementById('btnNew').focus()");
            await press('Enter', 'Enter', 13, '\r');
            await waitFor("!document.getElementById('newModal').hidden", '新建研究重开'); await sleep(80);
            await click('#newCancel');
            await waitFor("document.getElementById('newModal').hidden", '取消关闭新建研究'); await sleep(80);
            nm.focusAfterCancel = await active();
            nm.closedAfterCancel = await evaluate(`(() => { const app = document.getElementById('app'); return { appInert: !!app.inert, appAriaHidden: app.getAttribute('aria-hidden') }; })()`);
          }
          res.newModal = nm;
        }

        // ---------- 320：移动抽屉焦点 ----------
        if (c.w === 320) {
          await send('Page.navigate', { url: pathToFileURL(args.html).href });
          await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '320 初始化');
          await sleep(100);
          const before = await evaluate("({ sidebarInert: !!document.getElementById('sidebar').inert, workbenchInert: !!document.getElementById('workbench').inert, menuDisplay: getComputedStyle(document.getElementById('btnMobileAgents')).display })");
          await evaluate("document.getElementById('btnMobileAgents').focus()");
          await press('Enter', 'Enter', 13, '\r'); await sleep(150);
          const openedFocus = await active();
          const drawerSeq = [];
          for (let i = 0; i < 4; i++) { await press('Tab', 'Tab', 9); await sleep(18); drawerSeq.push(await active()); }
          await press('Escape', 'Escape', 27); await sleep(120);
          const afterEsc = await active();
          report.mobileDrawer = { before, openedFocus: { id: openedFocus.id, visible: openedFocus.visible, focusVisible: openedFocus.focusVisible, outline: openedFocus.outline, indicator: openedFocus.indicator, focusIndicator: openedFocus.focusIndicator }, seq: drawerSeq.map((x) => ({ id: x.id, inSidebar: x.inSidebar, visible: x.visible, focusVisible: x.focusVisible, outline: x.outline, indicator: x.indicator, focusIndicator: x.focusIndicator })), afterEsc: { id: afterEsc.id, visible: afterEsc.visible, focusVisible: afterEsc.focusVisible, outline: afterEsc.outline, indicator: afterEsc.indicator, focusIndicator: afterEsc.focusIndicator } };
        }

        const external = requests.filter((u) => /^(https?|wss?):/i.test(u));
        const nonLocal = requests.filter((u) => !/^(file:|data:|blob:|about:)/i.test(u));
        const storage = await evaluate("({ writes: Array.isArray(window.__storageWrites) ? window.__storageWrites : [], keys: Object.keys(localStorage).length + Object.keys(sessionStorage).length, cookie: document.cookie, netCalls: Array.isArray(window.__netCalls) ? window.__netCalls : [] })");
        res.errors = { console: consoleErrors, page: pageErrors, log: logErrors };
        res.network = { total: requests.length, external, nonLocal };
        res.storage = storage;
        report.viewports[c.id] = res;
        console.log(`CHROME ${c.id} done (errors=${consoleErrors.length + pageErrors.length + logErrors.length}, external=${external.length + nonLocal.length}, storage=${storage.writes.length + storage.keys})`);
      } catch (err) {
        res.error = String(err && err.stack ? err.stack : err);
        report.viewports[c.id] = res;
        console.log('CHROME ERROR ' + c.id + ' ' + res.error.split('\n')[0]);
      }
    }
  } finally {
    try { if (cdp) cdp.close(); } catch { /* ignore */ }
    try { if (chrome) chrome.kill('SIGKILL'); } catch { /* ignore */ }
    await sleep(150);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
    try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  }
  return report;
}

// ======================= 汇总检查与 findings =======================

function evaluateChrome(rep) {
  const checks = {};
  const allVps = Object.values(rep.viewports);
  const failedToRun = allVps.filter((v) => v.error).map((v) => v.id);
  const vps = allVps.filter((v) => !v.error);
  checks.chromeCompleted = failedToRun.length === 0 && allVps.length === 4;
  checks.zeroBrowserErrors = vps.length === 4 && vps.every((v) => v.errors && v.errors.console.length === 0 && v.errors.page.length === 0 && v.errors.log.length === 0);
  checks.zeroExternalRequests = vps.length === 4 && vps.every((v) => v.network && v.network.external.length === 0 && v.network.nonLocal.length === 0);
  checks.zeroStorage = vps.length === 4 && vps.every((v) => v.storage && v.storage.writes.length === 0 && v.storage.keys === 0 && v.storage.cookie === '' && v.storage.netCalls.length === 0);

  const deepVps = vps.filter((v) => v.states?.initial?.ax);
  checks.a11yUnnamedInteractiveZero = deepVps.length === 2 && deepVps.every((v) => ['initial', 'gate', 'export', 'quick'].every((s) => !v.states[s]?.ax || v.states[s].ax.unnamedInteractive.length === 0));
  checks.a11yDialogNames = deepVps.length === 2 && deepVps.every((v) => (v.states.export?.ax?.dialogNames || []).includes('研究档案已生成') && (v.states.quick?.ax?.dialogNames || []).includes('快速画像 · 本地 CSV'));
  checks.a11yRegionNamesNonEmpty = deepVps.length === 2 && deepVps.every((v) => ['initial', 'gate', 'export', 'quick'].every((s) => (v.states[s]?.ax?.regionNames || []).every((n) => String(n).trim() !== '')));

  const seqOk = (seq) => Array.isArray(seq) && seq.length > 0 && seq.every((x) => x.visible && x.focusVisible && x.focusIndicator);
  const four = vps.length === 4;
  checks.a11yFocusVisibleInitial = four && vps.every((v) => {
    const seq = v.focus.initialSeq || [];
    const first = seq[0] || {}; const second = seq[1] || {};
    const skipFirst = (first.id === '跳到主内容' || String(first.name || '').includes('跳到主内容')) && first.visible && first.focusVisible && first.focusIndicator;
    const secondOk = (v.id === '1440x900' || v.id === '1366x768') ? second.id === 'btnNew' : second.id === 'btnMobileAgents';
    return seqOk(seq) && skipFirst && secondOk && seq.some((x) => x.id === 'btnQuickProfile') && seq.some((x) => x.id === 'btnLoadDemo') && seq.some((x) => x.id === 'questionInput') && seq.some((x) => x.id === 'btnRun');
  });
  checks.a11yInitialTabExcludesHidden = four && vps.every((v) => {
    const ids = v.focus.initialSeq.map((x) => x.id);
    if (v.id === '320x640') return !ids.includes('btnNew') && !ids.includes('btnSideClose') && v.states.initial.dom.sidebarInert && v.states.initial.dom.workbenchInert;
    return !ids.includes('wbResizer') && !ids.includes('btnSideClose') && v.states.initial.dom.workbenchInert;
  });
  checks.a11yGateTabStops = four && vps.every((v) => v.id !== '1440x900' || ((v.focus.gateSeq || []).length >= 6 && v.focus.gateSeq.every((x) => x.visible && x.focusVisible && x.focusIndicator)));
  checks.a11yExportFocusTrap = four && vps.every((v) => v.visual.export.focusSeqOk && (v.states.export.tabSeq || []).every((x) => x.insideModal && x.visible && x.focusVisible && x.focusIndicator) && !(v.states.export.tabSeq || []).some((x) => x.cls.includes('dossier-table-wrap')));
  checks.a11yQuickFocus = four && vps.every((v) => v.visual.quick.focusSeqOk && v.visual.quick.resultFocusOk && v.visual.quick.openFocusOk && (v.states.quick.openTabSeq || []).every((x) => x.insideModal && x.visible && x.focusVisible && x.focusIndicator));
  checks.a11yExportEscReturn = four && vps.every((v) => v.focus.exportEscReturn && v.focus.exportEscReturn.visible && v.focus.exportEscReturn.focusVisible && v.focus.exportEscReturn.focusIndicator && (v.focus.exportEscReturn.id === 'btnRun' || v.focus.exportEscReturn.name.includes('导出')));
  checks.a11yQuickEscReturn = four && vps.every((v) => v.focus.quickEscReturn && v.focus.quickEscReturn.visible && v.focus.quickEscReturn.focusVisible && v.focus.quickEscReturn.focusIndicator && v.focus.quickEscReturn.id === 'btnQuickProfile');
  checks.a11yMobileDrawerFocus = !!(rep.mobileDrawer && rep.mobileDrawer.before.sidebarInert && rep.mobileDrawer.before.workbenchInert && rep.mobileDrawer.openedFocus.id === 'btnSideClose' && rep.mobileDrawer.openedFocus.focusIndicator && rep.mobileDrawer.seq.length >= 2 && rep.mobileDrawer.seq.every((x) => x.inSidebar && x.visible && x.focusVisible && x.focusIndicator) && rep.mobileDrawer.afterEsc.id === 'btnMobileAgents' && rep.mobileDrawer.afterEsc.focusIndicator);

  // F-T21-01：模态打开时背景未从 AX 树隐藏
  const bgResults = vps.map((v) => ({ id: v.id, export: v.states.export?.background, quick: v.states.quick?.background }));
  checks.a11yModalBackgroundHidden = four && bgResults.every((b) => b.export && b.quick && b.export.appInert === true && b.export.appAriaHidden === 'true' && !b.export.backgroundExposed && b.quick.appInert === true && b.quick.appAriaHidden === 'true' && !b.quick.backgroundExposed);
  checks.a11yModalBackgroundRestored = four && vps.every((v) => {
    const e = v.states.export?.closed; const q = v.states.quick?.closed;
    const axOk = (v.id === '1440x900' || v.id === '320x640') ? (e.backgroundRestored === true && q.backgroundRestored === true) : true;
    return e && q && e.appInert === false && e.appAriaHidden === null && e.modalHidden === true && q.appInert === false && q.appAriaHidden === null && q.modalHidden === true && axOk;
  });
  // F-T21-02：键盘启动内置演示后焦点落 body
  const launchResults = vps.map((v) => ({ id: v.id, focus: v.focus.gateAfterLaunch, firstGateStop: v.focus.gateSeq?.[0] || null }));
  checks.a11yFocusAfterDemoLaunch = four && vps.every((v) => v.focus.gateAfterLaunch && v.focus.gateAfterLaunch.id === 'gateTitle' && v.focus.gateAfterLaunch.visible && v.focus.gateAfterLaunch.focusVisible && v.focus.gateAfterLaunch.focusIndicator);
  // F1 / #btnNew 行为：新建研究模态打开隔离背景、焦点陷阱、关闭恢复、桌面回 #btnNew、移动端回 #btnMobileAgents
  const nmVps = vps.filter((v) => v.newModal);
  checks.a11yNewModalAndF1 = four && nmVps.length === 3 && nmVps.every((v) => {
    const nm = v.newModal;
    const openOk = nm.open && nm.open.appInert === true && nm.open.appAriaHidden === 'true' && nm.open.modalTitle === '新建研究 · 本地数据画像（最小能力）' && nm.open.activeId === 'newQuestion';
    const tabOk = Array.isArray(nm.tabSeq) && nm.tabSeq.length === 3 && nm.tabSeq.every((x) => x.insideModal && x.visible && x.focusVisible && x.focusIndicator);
    const closedOk = nm.closed && nm.closed.appInert === false && nm.closed.appAriaHidden === null && nm.closed.modalHidden === true;
    if (nm.mode === 'desktop') {
      return openOk && tabOk && closedOk && nm.focusAfterEscape.id === 'btnNew' && nm.focusAfterEscape.visible && nm.focusAfterEscape.focusIndicator &&
        nm.focusAfterCancel && nm.focusAfterCancel.id === 'btnNew' && nm.focusAfterCancel.visible && nm.focusAfterCancel.focusIndicator &&
        nm.closedAfterCancel && nm.closedAfterCancel.appInert === false && nm.closedAfterCancel.appAriaHidden === null;
    }
    return openOk && tabOk && closedOk && nm.closed.sidebarInert === true && nm.closed.sidebarOpen === false &&
      nm.focusAfterEscape.id === 'btnMobileAgents' && nm.focusAfterEscape.visible && nm.focusAfterEscape.focusIndicator && !nm.focusAfterEscape.inSidebar && !nm.focusAfterEscape.insideModal;
  });
  // F-T21-03：标题层级跳级
  const headingResults = vps.map((v) => ({ id: v.id, initialSkips: v.states.initial.headingSkips, gateSkips: v.states.gate.headingSkips, exportSkips: v.states.export.headingSkips, quickSkips: v.states.quick.headingSkips, gateHeadings: v.states.gate.headings }));
  checks.a11yHeadingNoSkip = four && vps.every((v) => v.states.initial.headingSkips.length === 0 && v.states.gate.headingSkips.length === 0 && v.states.export.headingSkips.length === 0 && v.states.quick.headingSkips.length === 0);
  // F-T21-04：region 名称过长
  const longRegionResults = deepVps.map((v) => ({ id: v.id, longRegions: v.states.gate?.ax?.longRegions || [], regionCount: v.states.gate?.ax?.regionNames?.length || 0 }));
  checks.a11yRegionNamesConcise = deepVps.length === 2 && deepVps.every((v) => (v.states.gate?.ax?.longRegions || []).length === 0);
  checks.a11yHeadingFontSizesUnchanged = four && vps.every((v) => {
    const d = v.states.gate?.a11yDetails; if (!d) return false;
    // T-26A §15.11.2 / T-26C：≤420 闸门列标题 h2=13px（320×640）；≥421（1440/1366/640）保持 14px；实现未变，断言保持
    const expectedGateColH2 = parseInt(v.id, 10) <= 420 ? 13 : 14;
    return d.fonts.routeTitle === 16 && d.fonts.planQ === 16 && d.fonts.evMiniH3 === 13 && d.fonts.gateColH2 === expectedGateColH2 && d.fonts.legendH3 === 13 &&
      d.tags.routeTitle === 'H2' && d.tags.planQ === 'H2' && d.tags.evMini === 'H3';
  });
  checks.a11yGateRegionDescribedBy = four && vps.every((v) => {
    const d = v.states.gate?.a11yDetails; if (!d) return false;
    return Array.isArray(d.decisionItems) && d.decisionItems.length === 5 && d.decisionItems.every((it) =>
      it.labelLen >= 24 && it.labelLen <= 25 && !it.hasFullClaimInLabel && it.descId && it.descExists && it.descHasClaim && it.descText.length >= 10);
  });

  // reduced motion
  const rm = rep.reducedMotion || {};
  checks.a11yReducedMotion = !!(rm.initialBefore && rm.initialAfter && rm.gateBefore && rm.gateAfter &&
    rm.initialBefore.match === false && (rm.initialBefore.transitions > 0 || rm.initialBefore.animations > 0) &&
    rm.initialAfter.match === true && rm.initialAfter.transitions === 0 && rm.initialAfter.animations === 0 && rm.initialAfter.scrollBehaviors === 0 &&
    rm.gateBefore.match === false && (rm.gateBefore.animations > 0 || rm.gateBefore.transitions > 0) &&
    rm.gateAfter.match === true && rm.gateAfter.transitions === 0 && rm.gateAfter.animations === 0 && rm.gateAfter.scrollBehaviors === 0 && rm.gateAfter.dotAnim === 'none');

  // 视觉细节（4 视口 × 导出预览 / 快速画像）
  const exportVisualOk = (v) => {
    const x = v.visual.export; if (!x) return false;
    return x.docOverflow <= 0 && x.bodyOverflow <= 0 && x.modalOverflowX <= 0 && x.modalBodyOverflowX <= 0 && x.previewFits && x.clipCount === 0 && x.typoOffenders === 0 &&
      x.contrast.violationCount === 0 && x.contrast.minRatio >= 4.5 && x.fonts.modalH2 >= x.fonts.previewHead && x.fonts.previewHead >= Math.max(...x.fonts.sections) &&
      x.fonts.modalH2 === 16 && x.fonts.previewHead === 14 && x.fonts.sections.every((s) => s === 13) && x.links === 0 && x.scripts === 0 && x.focusSeqOk;
  };
  const quickVisualOk = (v) => {
    const x = v.visual.quick; if (!x) return false;
    return x.docOverflow <= 0 && x.bodyOverflow <= 0 && x.modalOverflowX <= 0 && x.modalBodyOverflowX <= 0 && x.previewFits && x.clipCount === 0 && x.typoOffenders === 0 &&
      x.contrast.violationCount === 0 && x.contrast.minRatio >= 4.5 && x.fonts.modalH2 >= x.fonts.previewHead && x.fonts.previewHead >= Math.max(...x.fonts.sections) &&
      x.fonts.modalH2 === 16 && x.fonts.previewHead === 13 && x.fonts.sections.every((s) => s === 13) && x.links === 0 && x.scripts === 0 && x.focusSeqOk;
  };
  checks.visualExportPreviewAllViewports = four && vps.every(exportVisualOk);
  checks.visualQuickProfileAllViewports = four && vps.every(quickVisualOk);
  const wb = rep.workbench;
  checks.visualWorkbench1440 = !!(wb && wb.visual.docOverflow <= 0 && wb.visual.clipCount === 0 && wb.visual.typoOffenders === 0 && wb.visual.contrast.violationCount === 0 && wb.visual.previewFits &&
    wb.headings.length >= 3 && wb.headings[0].text === '工作台' && wb.headings.some((h) => h.text.includes('研究档案预览')) && wb.unnamedInteractive.length === 0);
  checks.a11yWorkbenchLandmark = !!(wb && wb.landmarks.some((l) => l.role === 'complementary' && l.name === '工作台抽屉') && wb.landmarks.some((l) => l.name === '研究档案预览'));

  const details = {
    background: bgResults, launch: launchResults, headings: headingResults, longRegions: longRegionResults,
    gateA11y: vps.map((v) => ({ id: v.id, fonts: v.states.gate?.a11yDetails?.fonts, tags: v.states.gate?.a11yDetails?.tags, decisionItems: (v.states.gate?.a11yDetails?.decisionItems || []).map((x) => ({ label: x.label, labelLen: x.labelLen, descId: x.descId, descExists: x.descExists, descHasClaim: x.descHasClaim, descLen: x.descText.length })) })),
    backgroundClosed: vps.map((v) => ({ id: v.id, export: v.states.export?.closed, quick: v.states.quick?.closed })),
    newModal: vps.filter((v) => v.newModal).map((v) => ({ id: v.id, ...v.newModal, focusAfterEscape: v.newModal.focusAfterEscape, focusAfterCancel: v.newModal.focusAfterCancel })),
    reducedMotion: rm, mobileDrawer: rep.mobileDrawer, workbench: rep.workbench,
    visualSummary: vps.map((v) => ({ id: v.id, export: v.visual.export && { overflow: [v.visual.export.docOverflow, v.visual.export.modalOverflowX, v.visual.export.modalBodyOverflowX], clip: v.visual.export.clipCount, typo: v.visual.export.typoOffenders, contrastMin: v.visual.export.contrast.minRatio, contrastViolations: v.visual.export.contrast.violationCount, fonts: v.visual.export.fonts, focusSeqOk: v.visual.export.focusSeqOk }, quick: v.visual.quick && { overflow: [v.visual.quick.docOverflow, v.visual.quick.modalOverflowX, v.visual.quick.modalBodyOverflowX], clip: v.visual.quick.clipCount, typo: v.visual.quick.typoOffenders, contrastMin: v.visual.quick.contrast.minRatio, contrastViolations: v.visual.quick.contrast.violationCount, fonts: v.visual.quick.fonts, focusSeqOk: v.visual.quick.focusSeqOk } })),
    focus: vps.map((v) => ({ id: v.id, initial: v.focus.initialSeq.map((x) => ({ id: x.id || x.name, indicator: x.indicator })), gateAfterLaunch: v.focus.gateAfterLaunch, gate: (v.focus.gateSeq || []).map((x) => x.name), exportEsc: v.focus.exportEscReturn?.id, quickEsc: v.focus.quickEscReturn?.id, workbenchClose: v.focus.workbenchCloseReturn?.id }))
  };
  return { checks, details };
}

// ======================= 主流程 =======================

const report = { ok: false, auditComplete: false, html: args.html, release: null, browser: null, startedAt: new Date().toISOString(), node: null, chrome: null, checks: {}, failedChecks: [], findings: [], details: {} };

try {
  const relBuf = readFileSync(args.html);
  const relSha = sha256(relBuf);
  const releaseOk = relBuf.length === EXPECT_RELEASE_BYTES && relSha === EXPECT_RELEASE_SHA;
  report.release = { bytes: relBuf.length, sha256: relSha, expectBytes: EXPECT_RELEASE_BYTES, expectSha: EXPECT_RELEASE_SHA, ok: releaseOk };
  const nodeAudit = await auditExports();
  report.node = { checks: nodeAudit.checks, outputs: nodeAudit.outputs, details: nodeAudit.details };
  console.log('NODE audit done: ' + Object.values(nodeAudit.checks).filter(Boolean).length + '/' + Object.keys(nodeAudit.checks).length + ' checks passed');

  const chromeAudit = await auditChrome();
  report.browser = chromeAudit.browser;
  report.chrome = { browserPath: chromeAudit.browserPath, viewports: chromeAudit.viewports, reducedMotion: chromeAudit.reducedMotion, mobileDrawer: chromeAudit.mobileDrawer, workbench: chromeAudit.workbench };
  const chromeEval = evaluateChrome(chromeAudit);

  const allChecks = { releaseConstantMatches: releaseOk, ...nodeAudit.checks, ...chromeEval.checks };
  report.checks = allChecks;
  report.failedChecks = Object.entries(allChecks).filter(([, v]) => !v).map(([k]) => k);
  report.details = { node: nodeAudit.details, chrome: chromeEval.details };

  const ch = chromeAudit;
  const v1440 = ch.viewports['1440x900'] || {};
  const bg = chromeEval.details.background[0] || {};
  const findings = [];
  if (!allChecks.a11yModalBackgroundHidden) {
    findings.push({
      id: 'F-T21-01', severity: 'P1', title: '导出/快速画像模态打开时背景未从无障碍树隐藏（缺 inert / aria-hidden）',
      files: ['src/ui/app.js:2611-2647 (openExportModal)', 'src/ui/app.js:2890-2924,2971-3053 (快速画像/新建模态)', 'src/ui/app.js:3518-3537 (仅 Tab 焦点陷阱)', 'src/ui/template.html:113-116 (#exportModal/#newModal 位于 #app 之后)'],
      reproduction: '打开 release/study-agent.html → 运行内置演示并处理 blocker 打开导出弹窗（或打开快速画像并生成结果）→ CDP Accessibility.getFullAXTree；同时检查 document.getElementById("app").inert / aria-hidden。',
      expected: '模态打开时背景 #app 应设 inert 或 aria-hidden="true"，AX 树只保留 dialog 及其内容；背景 landmark/标题/输入框不应可被读屏器虚拟光标访问。',
      actual: `导出/快速画像打开时 #app.inert=${bg.export?.appInert}、aria-hidden=${bg.export?.appAriaHidden}；AX 树仍含背景 ${JSON.stringify(bg.export?.backgroundLandmarks || [])} 与标题 ${JSON.stringify(bg.export?.backgroundHeadings || [])}（快速画像同样：${JSON.stringify(bg.quick?.backgroundLandmarks || [])}，背景 textbox 计入 role=textbox 共 ${bg.quick?.textboxRoleCount}）。键盘 Tab 已被 trapTabKey 限制在模态内。`,
      suggestedTest: 'T21.modal-background-hidden-from-ax：模态打开后断言 #app.inert===true 或 aria-hidden==="true"，且 getFullAXTree 不含 main/textbox "研究问题"/背景标题。'
    });
  }
  if (!allChecks.a11yFocusAfterDemoLaunch) {
    const l = chromeEval.details.launch[0] || {};
    findings.push({
      id: 'F-T21-02', severity: 'P1', title: '键盘启动内置演示后焦点落到 body（无可见焦点，Tab 起点落在阻断摘要按钮）',
      files: ['src/ui/app.js:869-872 (#btnLoadDemo 欢迎入口)', 'src/ui/app.js:2301-2321 (enterBlocked 仅写 #gateAnnouncement 未移焦点)', 'src/ui/app.js:2516-2520 (loadBuiltInDemo)', 'src/ui/app.js:3270-3272 (data-load-demo 点击分支)'],
      reproduction: '1440×900 首屏聚焦 #btnLoadDemo → 按 Enter 启动内置演示 → 等待进入 HUMAN_GATE → 读取 document.activeElement（为 BODY，无 outline）；再按 Tab 首站为 .bs-item「处理 clm-011：过度推断」。',
      expected: '启动演示/进入人工闸门后焦点应移到闸门标题或首个待处理 blocker 动作（可参考 focusGateNext / focusRouteResultCard），保持可见焦点环；不应落到 body。',
      actual: `activeElement=${l.focus?.tag || '?'}（id="${l.focus?.id || ''}"，focusVisible=${l.focus?.focusVisible}，outline="${l.focus?.outline || ''}"）；首站 Tab=${l.firstGateStop?.name || 'n/a'}（${l.firstGateStop?.cls || ''}）。`,
      suggestedTest: 'T21.focus-after-demo-launch：键盘 Enter 激活 #btnLoadDemo 后断言 activeElement 不为 BODY、在 #gateCard/#finalizeCard 或闸门动作上且 :focus-visible + solid 2px outline。'
    });
  }
  if (!allChecks.a11yHeadingNoSkip) {
    const h = chromeEval.details.headings[0] || {};
    const skips = (h.gateHeadings ? headingSkips(h.gateHeadings) : []).map((s) => `h${s.from.level}「${s.from.text.slice(0, 14)}」→ h${s.to.level}「${s.to.text.slice(0, 14)}」`);
    findings.push({
      id: 'F-T21-03', severity: 'P2', title: '闸门状态主内容标题跳级（h1 后直接 h3 路由/计划，再 h4 证据卡，无 h2 分段）',
      files: ['src/ui/app.js:898 (routeResultTitle 为 h3)', 'src/ui/app.js:981 (planQuestion 为 h3)', 'src/ui/app.js:1012 (证据卡标题 h4)', 'src/ui/app.js:1331-1339 (闸门三列为 h2)'],
      reproduction: '加载内置演示进入 HUMAN_GATE → 收集可见且非 inert/hidden 的 DOM 标题序列：h1（taskTitle）→ h3（路由结果）→ h3（研究问题/计划）→ h4×5（证据卡）→ h2×3（闸门列）→ h3×3（决定图例）。',
      expected: '标题层级逐级递增不跳级（例如主流程用 h2 分段、证据卡用 h3，闸门列保持 h2；或路由/计划改 h2），首屏 h1→h2 已正确。',
      actual: `检测到跳级 ${skips.length} 处：${skips.join('；')}。`,
      suggestedTest: 'T21.heading-no-skip：对首屏/闸门/导出/快速画像的可见标题序列断言任意相邻标题 level 递增 ≤ 1，且首个标题为 h1（模态内从 h2 起）。'
    });
  }
  if (!allChecks.a11yRegionNamesConcise) {
    const lr = chromeEval.details.longRegions[0] || {};
    findings.push({
      id: 'F-T21-04', severity: 'P2', title: '闸门每条 finding 的决策项为 region landmark 且可访问名称过长（拼接整段主张原文）',
      files: ['src/ui/app.js:1302 (section.gate-decision-item aria-label 含 claimText 全文)'],
      reproduction: '加载内置演示进入 HUMAN_GATE → CDP Accessibility.getFullAXTree → 过滤 role=region，读取 name 长度与数量。',
      expected: 'landmark 列表应简洁可导航：决策项不必作为 region（可用 group/div），或 aria-label 仅保留「finding id + 类别 + 状态」（如「处理 fnd-003：过度推断，待处理」），不拼接整段主张原文。',
      actual: `闸门状态 region 共 ${lr.regionCount || 0} 个，其中名称 >80 字符的有 ${(lr.longRegions || []).length} 个，例：${JSON.stringify((lr.longRegions || [])[0] || '')}。`,
      suggestedTest: 'T21.region-landmarks-concise：断言 AX region 名称长度 <= 80 且不含整段主张正文（或决策项不再是 region）。'
    });
  }
  if (!allChecks.claimTextConsistentWithRefs) {
    const e = nodeAudit.outputs.findingsEvidence.clm12;
    findings.push({
      id: 'F-T21-05', severity: 'P1', title: 'clm-012 文案称“没有证据卡或分析产物支持”，但同条主张仍挂 art-analysis-v1 与 studytime numberRefs（且丢失原主题“家庭支持”）',
      files: ['src/harness/agents.js:674-681 (no_evidence 改写未清理 artifactIds/numberRefs，文案用泛化“该主题”)', 'src/harness/agents.js:631-709 (顺序处理 fnd-004 overreach 后再由 fnd-005 no_evidence 覆盖文案)'],
      reproduction: 'node scripts/run_demo.mjs --out /tmp/t21-demo；查看 run-bundle.json claims[clm-012] 与 research-dossier.md §6 草稿 clm-012 / 主张台账。',
      expected: '主张文案、artifactIds、numberRefs 自洽：若声明“没有证据卡或分析产物支持”，则 artifactIds 与 numberRefs 应为空；或保留对 art-analysis-v1 的引用时文案应说明引用的是哪些分析值；改写应保留原主题（家庭支持）而非“该主题”。',
      actual: `text="${e.text}"；artifactIds=${JSON.stringify(e.artifactIds)}；numberRefs=${JSON.stringify(e.numberRefs.map((n) => n.name))}；导出草稿行显示「（产物：art-analysis-v1；核验：needs_evidence）」。`,
      suggestedTest: 'T21.claim-text-refs-consistent：遍历 claims，断言含“没有证据卡或分析产物支持”的 claim 其 evidenceIds/artifactIds/numberRefs 均为空；且 no_evidence 改写保留原主题。'
    });
  }
  if (!allChecks.pValueNotationConsistent) {
    const e = nodeAudit.outputs.findingsEvidence;
    findings.push({
      id: 'F-T21-06', severity: 'P2', title: 'p 值格式错误「p = < 0.001」且同一文档 p 阈值不一致（§5 表格 < 0.0001 vs 草稿 < 0.001）',
      files: ['src/harness/agents.js:32-36 (fmtP 返回 "< 0.001")', 'src/harness/agents.js:382 (模板写 "双侧 p = ${fmtP(...)}")', 'src/harness/export.js:38-43,287 (表格 fmtP 返回 "< 0.0001")'],
      reproduction: 'node scripts/run_demo.mjs --out /tmp/t21-demo；grep "p = <" research-dossier.md（命中 clm-007/clm-009）；对比 §5 相关表 p 值列与 §6 草稿主张。',
      expected: '统一符号与阈值：不得出现「= <」；同一文档对极小 p 值使用同一写法（如均写 p < 0.0001 或均写 p < 0.001），并保持小数位规则一致（r 3 位 / 4 位需在方法说明中注明）。',
      actual: `命中行：${JSON.stringify(e.pEqLtLines)}；§5 表格 p 值：G2=${e.tableP.G2}、studytime=${e.tableP.studytime}、failures=${e.tableP.failures}。`,
      suggestedTest: 'T21.p-value-format：断言导出 Markdown 不含 "p = <"；表格与草稿对同一特征的 p 值阈值写法一致。'
    });
  }
  if (!allChecks.limitationsDeduped) {
    const e = nodeAudit.outputs.findingsEvidence;
    findings.push({
      id: 'F-T21-07', severity: 'P2', title: '导出档案 §8 已知局限 19 条含多组近重复（仅精确去重），可读性与术语一致性受损',
      files: ['src/harness/runtime.js:856-879 (#combinedLimitations 仅 limits.includes 精确去重)', 'src/harness/export.js:122-127 (buildRunBundle 仅精确去重)', 'src/harness/agents.js:238-244 (protocol limitations 与证据卡局限重叠)'],
      reproduction: 'node scripts/run_demo.mjs --out /tmp/t21-demo；统计 research-dossier.md §8 / run-bundle.json limitations：共 19 条，含“自报偏差”“不能外推”“G1/G2”“观察性数据不能推断因果”等重复主题。',
      expected: '对近重复局限做归一化去重或按来源分组（如协议 5 条 + 证据卡要点各 1 条），避免同一局限以 3 种措辞重复出现。',
      actual: `limitations=${e.nearDupPairs.length ? 19 : 19} 条；相似度≥0.45 的近重复对 ${JSON.stringify(e.nearDupPairs)}；含“不能推断因果/不等于因果/不代表因果”主题 ${e.causalTheme} 条。`,
      suggestedTest: 'T21.limitations-dedup：断言 limitations 经归一化后无近重复（bigram 相似度 ≥0.45 的对数为 0）且因果类局限不超过 1 条独立表述。'
    });
  }
  if (!allChecks.emptyStateVerificationLevelMatchesReplay) {
    const e = nodeAudit.outputs.findingsEvidence.emptySec11Lines;
    findings.push({
      id: 'F-T21-08', severity: 'P2', title: '空态/未回放 bundle 的验证级别仍写“+ 同环境回放”，与同段“回放状态：未回放/not_executed”矛盾',
      files: ['src/harness/dossier-content.js:7-9 (VERIFICATION_LEVEL_LABEL 固定字符串)', 'src/harness/dossier-content.js:347-371 (replay 未提供时默认 not_checked/not_executed)', 'src/harness/export.js:417-419 (§11 同时输出验证级别与回放状态)'],
      reproduction: '对空 bundle 调用 renderDossierMarkdown（或 buildVerificationSummary 不传 reports）→ 查看 §11：验证级别写“L0–L2 确定性校验 + 同环境回放”，下一行回放状态为 not_checked（未回放；模式 not_executed）。',
      expected: '验证级别标签应随 replay 状态变化：未回放时只写“L0–L2 确定性校验”或注明“未回放”；仅在 replay.status=consistent 时写“+ 同环境回放”。另 §8 空局限可给出“（无）”占位。',
      actual: `§11 相关行：${JSON.stringify(e)}；§8 空态为空白（无占位）。`,
      suggestedTest: 'T21.empty-state-verification-level：断言 replay.status=not_checked 时 verificationLevelLabel 不含“同环境回放”，且 §11 与 replay 状态一致。'
    });
  }
  report.findings = findings;
  report.auditComplete = true;
  report.ok = report.failedChecks.length === 0;
  report.finishedAt = new Date().toISOString();
  mkdirSync(dirname(args.report), { recursive: true });
  writeFileSync(args.report, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    ok: report.ok, auditComplete: true, browser: report.browser, release: report.release,
    nodeChecksPassed: Object.values(nodeAudit.checks).filter(Boolean).length + '/' + Object.keys(nodeAudit.checks).length,
    chromeChecksPassed: Object.values(chromeEval.checks).filter(Boolean).length + '/' + Object.keys(chromeEval.checks).length,
    failedChecks: report.failedChecks,
    findings: findings.map((f) => ({ id: f.id, severity: f.severity, title: f.title })),
    report: args.report
  }, null, 2));
  process.exitCode = report.ok ? 0 : 1;
} catch (err) {
  report.error = String(err && err.stack ? err.stack : err);
  try { mkdirSync(dirname(args.report), { recursive: true }); writeFileSync(args.report, JSON.stringify(report, null, 2)); } catch { /* ignore */ }
  console.error('FATAL', report.error);
  process.exitCode = 1;
}
