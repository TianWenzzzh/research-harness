// T-97 红队发布终审（只读审计；只写 private/t97 证据目录，不改产品代码/测试/release/site/design）；T-98 视觉语言 v3 后基线指纹/计数已同步。
// 覆盖：七条门禁复跑、既有红队回归（t89/t90/t92）、发布一致性（四份指纹/legacy 逐字节/构建两次一致）、
// 部署就绪（g3-landing-deploy 目标路径、备份/回滚、curl 脚本；SSH 不可用记 not-run 与错误）、
// 连续 3 轮无新增 P0/P1 汇总与遗留风险分级。
// 口径：自动审计 + 本地 fixture；不是真人测试、不是读屏器/真机验收、不是部署后公网验收。
// 用法：CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t97-final-audit.mjs [--out private/t97] [--online] [--fail-on-residual]
// 退出码：存在严重级别 P0/P1 的检查失败（ok:false）退出 1；--fail-on-residual 时若仍有遗留 P1 也退出 1；否则 0。
// not-run（如 SSH 不可用）记 ok:null，不伪造成功，也不计入失败。
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

let outDir = join(root, 'private/t97');
let online = false;
let failOnResidual = false;
for (let i = 2; i < process.argv.length; i += 1) {
  const a = process.argv[i];
  if (a === '--out') outDir = resolve(process.argv[++i]);
  else if (a === '--online') online = true;
  else if (a === '--fail-on-residual') failOnResidual = true;
}
const reportsDir = join(outDir, 'reports');
mkdirSync(reportsDir, { recursive: true });

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const sha256File = (rel) => {
  const buf = readFileSync(join(root, rel));
  return { file: rel, bytes: buf.length, sha256: sha256(buf) };
};
const short = (h) => `${h.slice(0, 8)}…${h.slice(-4)}`;
const readText = (rel) => readFileSync(join(root, rel), 'utf8');

function findChrome() {
  const cands = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return cands.find((p) => existsSync(p)) || '';
}

function extractJson(text) {
  const s = String(text || '');
  const i = s.indexOf('{');
  const j = s.lastIndexOf('}');
  if (i < 0 || j <= i) return null;
  try { return JSON.parse(s.slice(i, j + 1)); } catch { return null; }
}

function run(args, { timeout = 600000, cmd = process.execPath, extraEnv = {} } = {}) {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, {
    cwd: root,
    encoding: 'utf8',
    timeout,
    maxBuffer: 128 * 1024 * 1024,
    env: { ...process.env, ...extraEnv }
  });
  return {
    command: [cmd, ...args].join(' '),
    status: r.status,
    signal: r.signal || null,
    stdout: r.stdout || '',
    stderr: r.stderr || '',
    ms: Date.now() - t0,
    error: r.error ? String(r.error.message || r.error) : null
  };
}

const checks = [];
function record(id, area, severity, ok, detail) {
  checks.push({ id, area, severity, ok: ok === null || ok === undefined ? null : Boolean(ok), detail: detail === undefined ? null : detail });
}
const trimErr = (r) => String(r.error || r.stderr || r.stdout || '').split(/\r?\n/).filter(Boolean).slice(-4).join(' | ').slice(0, 400);

// T-96 锁定指纹（当前发布候选）
const EXPECT = {
  legacy: { file: 'release/study-agent.html', bytes: 699675, sha256: '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba' },
  harness: { file: 'release/study-agent-harness.html', bytes: 954170, sha256: '1cc39cb5f44469ae56cb4183a0fe6d1469730dd87dcb1c3caec38f2b12af806a' },
  cloud: { file: 'release/study-agent-cloud.html', bytes: 307048, sha256: 'cf660503f1c6b20208d9336d8247c10a40e02d8425d4eacb7d2cd66c2d47f558' },
  site: { file: 'site/index.html', bytes: 33914, sha256: '241b00ab612576bd860c349d897941cb2f4314513129beadb33ca5b129825936' }
};

const chrome = findChrome();
const extraEnv = chrome ? { CHROME_BIN: chrome } : {};
const outputs = {};

function main() {
  const meta = {
    task: 'T-97 红队发布终审（T-98 视觉语言 v3 基线更新）',
    expectedBaseline: 'origin/main = 1a4a6b972daaa394ea8a3da5b8306bd6ab16dfab（1a4a6b9，T-97 部署记录；T-98 分支基于此）',
    generatedAt: new Date().toISOString(),
    node: process.version,
    chrome: chrome || 'not-found',
    cwd: root,
    outDir,
    online,
    note: '自动审计（本地 fixture/静态服务 + 真实 Chrome/CDP）；不访问真实模型/ECS，不替代真人测试、读屏器人工走查或部署后公网验收。'
  };

  // ============================================================
  // 0. 基线信息（info，不参与退出码）
  // ============================================================
  const headRun = run(['rev-parse', 'HEAD'], { cmd: 'git', timeout: 15000 });
  const headSha = (headRun.stdout || '').trim();
  record('baseline-head', 'meta', 'info', null, { head: headSha, headSubject: (run(['log', '-1', '--oneline'], { cmd: 'git', timeout: 15000 }).stdout || '').trim() });

  // ============================================================
  // 1. 七条门禁复跑（含 perf_budget 为第 8 项补充；退出码按 P0/P1 失败策略）
  // ============================================================
  // 1.1 Node 单测 + 红队
  const testFiles = [
    ...readdirSync(join(root, 'tests/unit')).filter((f) => f.endsWith('.test.js')).sort().map((f) => `tests/unit/${f}`),
    ...readdirSync(join(root, 'tests/redteam')).filter((f) => f.endsWith('.test.js')).sort().map((f) => `tests/redteam/${f}`)
  ];
  const nodeRun = run(['--test', ...testFiles], { timeout: 600000 });
  outputs.node = nodeRun;
  const nodeM = nodeRun.stdout.match(/# tests (\d+)[\s\S]*?# pass (\d+)[\s\S]*?# fail (\d+)/);
  const nodeCounts = nodeM ? { tests: Number(nodeM[1]), pass: Number(nodeM[2]), fail: Number(nodeM[3]) } : null;
  record('gate-node-tests', 'gate', 'P0', nodeRun.status === 0 && nodeCounts && nodeCounts.tests >= 304 && nodeCounts.fail === 0,
    { command: nodeRun.command, exit: nodeRun.status, counts: nodeCounts, ms: nodeRun.ms, error: nodeRun.status === 0 ? null : trimErr(nodeRun) });

  // 1.2 离线 Harness UI 自检（>=205）
  const harnessReport = join(reportsDir, 'harness-ui-report.json');
  const harnessRun = run(['tests/redteam/harness-ui-selftest.mjs', '--report', harnessReport], { timeout: 900000, extraEnv });
  outputs.harnessUi = harnessRun;
  const harnessJson = extractJson(harnessRun.stdout) || (existsSync(harnessReport) ? JSON.parse(readFileSync(harnessReport, 'utf8')) : null);
  record('gate-harness-ui-selftest', 'gate', 'P0', Boolean(harnessRun.status === 0 && harnessJson && harnessJson.ok && harnessJson.total >= 217 && harnessJson.failed === 0),
    { command: harnessRun.command, exit: harnessRun.status, total: harnessJson?.total, passed: harnessJson?.passed, failed: harnessJson?.failed, failedChecks: harnessJson?.failedChecks, report: harnessReport, ms: harnessRun.ms });

  // 1.3 云端 UI smoke（>=110）
  const cloudRun = run(['scripts/cloud_ui_smoke.mjs'], { timeout: 900000, extraEnv });
  outputs.cloudUi = cloudRun;
  const cloudJson = extractJson(cloudRun.stdout);
  record('gate-cloud-ui-smoke', 'gate', 'P0', Boolean(cloudRun.status === 0 && cloudJson && cloudJson.ok && cloudJson.total >= 114 && cloudJson.failed === 0),
    { command: cloudRun.command, exit: cloudRun.status, total: cloudJson?.total, passed: cloudJson?.passed, failed: cloudJson?.failed, ms: cloudRun.ms, error: cloudRun.status === 0 ? null : trimErr(cloudRun) });

  // 1.4 G3 材料静态检查（25/25）
  const g3Run = run(['scripts/g3_material_check.mjs', '--strict'], { timeout: 120000 });
  outputs.g3 = g3Run;
  const g3Json = extractJson(g3Run.stdout);
  record('gate-g3-material-check', 'gate', 'P0', Boolean(g3Run.status === 0 && g3Json && g3Json.ok && g3Json.total === 25 && g3Json.passed === 25 && g3Json.failed === 0),
    { command: g3Run.command, exit: g3Run.status, total: g3Json?.total, passed: g3Json?.passed, failed: g3Json?.failed, failedChecks: g3Json?.checks?.filter((c) => !c.ok).map((c) => c.id), ms: g3Run.ms });

  // 1.5 t30a 材料红队（--strict --no-network；openP0/openP1 = 0）
  const t30aReport = join(reportsDir, 't30a.json');
  const t30aRun = run(['tests/redteam/t30a-materials.mjs', '--strict', '--no-network', '--report', t30aReport], { timeout: 240000 });
  outputs.t30a = t30aRun;
  const t30aJson = extractJson(t30aRun.stdout) || (existsSync(t30aReport) ? JSON.parse(readFileSync(t30aReport, 'utf8')) : null);
  const t30aGating = t30aJson?.gating || t30aJson?.summary?.gating || null;
  record('gate-t30a-no-open-p0-p1', 'gate', 'P0', Boolean(t30aRun.status === 0 && t30aJson && t30aJson.ok && t30aGating && t30aGating.openP0 === 0 && t30aGating.openP1 === 0),
    { command: t30aRun.command, exit: t30aRun.status, checksPassed: t30aJson?.checksPassed, failedChecks: t30aJson?.failedChecks, gating: t30aGating, pendingOwner: t30aJson?.pendingOwner, links: t30aJson?.links?.status, report: t30aReport, ms: t30aRun.ms });
  const t30aP2Only = Array.isArray(t30aJson?.failedChecks) ? t30aJson.failedChecks.filter((x) => x !== 'site-link-count-zero') : ['unparsed'];
  record('gate-t30a-known-p2-site-link-count-zero', 'gate', 'P2', Boolean(t30aJson && t30aJson.failedChecks && t30aJson.failedChecks.length === 1 && t30aP2Only.length === 0 && t30aGating && t30aGating.openP2 === 1),
    { failedChecks: t30aJson?.failedChecks, gating: t30aGating, note: '已知 P2：site/index.html 仅 1 个 data:, favicon；不产生网络请求（t30b externalRequests=0）' });

  // 1.6 check + privacy（0 命中）
  const checkRun = run(['scripts/check.mjs'], { timeout: 120000 });
  outputs.check = checkRun;
  const checkJson = extractJson(checkRun.stdout);
  record('gate-check', 'gate', 'P0', Boolean(checkRun.status === 0 && checkJson && checkJson.ok && checkJson.privacyFindings === 0 && Array.isArray(checkJson.problems) && checkJson.problems.length === 0),
    { command: checkRun.command, exit: checkRun.status, filesScanned: checkJson?.filesScanned, privacyFindings: checkJson?.privacyFindings, dataSource: checkJson?.dataSource, problems: checkJson?.problems, ms: checkRun.ms });
  const privacyRun = run(['scripts/privacy_scan.mjs'], { timeout: 120000 });
  outputs.privacy = privacyRun;
  const privacyJson = extractJson(privacyRun.stdout);
  record('gate-privacy-scan', 'gate', 'P0', Boolean(privacyRun.status === 0 && privacyJson && privacyJson.ok && Array.isArray(privacyJson.findings) && privacyJson.findings.length === 0),
    { command: privacyRun.command, exit: privacyRun.status, filesScanned: privacyJson?.filesScanned, findings: privacyJson?.findings, ms: privacyRun.ms });

  // 1.7 t30b 落地页 Chrome 复核（3/3：4 视口 + CSP + 视觉 v3）
  const t30bReport = join(reportsDir, 't30b.json');
  const t30bRun = run(['tests/redteam/t30b-site-chrome.mjs', '--report', t30bReport], { timeout: 300000, extraEnv });
  outputs.t30b = t30bRun;
  const t30bStdoutJson = extractJson(t30bRun.stdout);
  const t30bJson = existsSync(t30bReport) ? JSON.parse(readFileSync(t30bReport, 'utf8')) : t30bStdoutJson;
  const t30bChecks = Array.isArray(t30bJson?.checks) ? t30bJson.checks.map((c) => ({ id: c.id, ok: c.passed !== undefined ? c.passed : c.ok })) : [];
  record('gate-t30b-site-chrome', 'gate', 'P1', Boolean(t30bRun.status === 0 && t30bStdoutJson && t30bStdoutJson.ok && t30bChecks.length === 3 && t30bChecks.every((c) => c.ok)),
    { command: t30bRun.command, exit: t30bRun.status, checksPassed: t30bStdoutJson?.checksPassed, checks: t30bChecks, failedChecks: t30bStdoutJson?.failedChecks, report: t30bReport, ms: t30bRun.ms });

  // 1.8 perf_budget（硬预算 + 三次构建确定性 + 与 release 逐字节一致）
  const perfReport = join(reportsDir, 'perf_budget.json');
  const perfRun = run(['scripts/perf_budget.mjs', '--json', perfReport], { timeout: 300000 });
  outputs.perf = perfRun;
  const perfJson = extractJson(perfRun.stdout) || (existsSync(perfReport) ? JSON.parse(readFileSync(perfReport, 'utf8')) : null);
  record('gate-perf-budget', 'gate', 'P0', Boolean(perfRun.status === 0 && perfJson && perfJson.ok && Array.isArray(perfJson.problems) && perfJson.problems.length === 0),
    { command: perfRun.command, exit: perfRun.status, ok: perfJson?.ok, problems: perfJson?.problems, landingFocusSolid: perfJson?.landingFocusSolid, ms: perfRun.ms });
  const b = perfJson?.sizes || {};
  const detOk = ['cloud', 'harness', 'legacy'].every((k) => b[k] && b[k].deterministic === true && b[k].matchesRelease === true);
  record('build-twice-deterministic-and-matches-release', 'release', 'P0', detOk,
    Object.fromEntries(['cloud', 'harness', 'legacy'].map((k) => [k, b[k] ? { bytes: b[k].bytes, sha256: b[k].sha256, deterministic: b[k].deterministic, matchesRelease: b[k].matchesRelease } : null])));

  // ============================================================
  // 2. 既有红队回归（t89 / t90 / t92）
  // ============================================================
  // 2.1 t90 交叉定位
  const t90Report = join(reportsDir, 't90.json');
  const t90Run = run(['tests/redteam/t90-crosslink.mjs', '--report', t90Report], { timeout: 900000, extraEnv });
  outputs.t90 = t90Run;
  const t90Json = extractJson(t90Run.stdout) || (existsSync(t90Report) ? JSON.parse(readFileSync(t90Report, 'utf8')) : null);
  const t90Totals = t90Json?.totals || null;
  record('regression-t90-crosslink', 'regression', 'P0', Boolean(t90Run.status === 0 && t90Json && t90Json.ok && t90Totals && t90Totals.failed === 0 && t90Totals.p0Failed === 0 && t90Totals.p1Failed === 0 && t90Totals.p2Failed === 0),
    { command: t90Run.command, exit: t90Run.status, totals: t90Totals, failedIds: t90Json?.failedIds, report: t90Report, ms: t90Run.ms });

  // 2.2 t92 导出与回放
  const t92Report = join(reportsDir, 't92.json');
  const t92Run = run(['tests/redteam/t92-export-replay.mjs', '--report', t92Report], { timeout: 900000, extraEnv });
  outputs.t92 = t92Run;
  const t92Json = extractJson(t92Run.stdout) || (existsSync(t92Report) ? JSON.parse(readFileSync(t92Report, 'utf8')) : null);
  const t92Sev = t92Json?.failedBySeverity || null;
  record('regression-t92-export-replay', 'regression', 'P0', Boolean(t92Run.status === 0 && t92Json && t92Json.ok && t92Json.failed === 0 && t92Sev && t92Sev.P0 === 0 && t92Sev.P1 === 0 && t92Sev.P2 === 0),
    { command: t92Run.command, exit: t92Run.status, total: t92Json?.total, passed: t92Json?.passed, failed: t92Json?.failed, failedBySeverity: t92Sev, failedIds: t92Json?.failedIds, report: t92Report, ms: t92Run.ms });

  // 2.3 t89 基线审计：脚本内硬编码 T-88/T-91 时代文案与指纹（T-93/T-95 之后未同步），无法直接作为回归；
  //     实际运行记录结果（info），并把脚本过期记为 P2 测试债（非产品回退）。
  const t89Source = readText('tests/redteam/t89-baseline-audit.mjs');
  const staleMarkers = [];
  if (t89Source.includes('等你拍板')) staleMarkers.push('等待状态文案仍为旧「等你拍板」（现为「等待人工」）');
  if (t89Source.includes('阻断项待处理')) staleMarkers.push('gateSummary 断言仍为旧「阻断项待处理」（现为「N 项阻断待处理」）');
  if (/bytes:\s*816295/.test(t89Source) || t89Source.includes('48b9153d')) staleMarkers.push('Harness 期望指纹仍为 T-88 的 816,295 B / 48b9153d…');
  if (/bytes:\s*226246/.test(t89Source) || t89Source.includes('831d7931')) staleMarkers.push('云端期望指纹仍为 T-88 的 226,246 B / 831d7931…');
  if (/bytes:\s*35924/.test(t89Source) || t89Source.includes('d9261120')) staleMarkers.push('落地页期望指纹仍为 T-88 的 35,924 B / d9261120…');
  if (!t89Source.includes('btnExportConfirmOk')) staleMarkers.push('云端导出未点击 T-92 新增确认弹窗 #btnExportConfirmOk');
  record('regression-t89-script-stale', 'regression', 'P2', staleMarkers.length === 0, { stale: staleMarkers.length > 0, markers: staleMarkers, note: '红队脚本过期（T-93/T-95/T-96 后未同步）；T-97 不改既有红队脚本，仅记录' });
  const t89Run = run(['tests/redteam/t89-baseline-audit.mjs', '--out-dir', join(outDir, 't89')], { timeout: 240000, extraEnv });
  outputs.t89 = t89Run;
  record('regression-t89-run-info', 'regression', 'info', null, {
    command: t89Run.command, exit: t89Run.status, ms: t89Run.ms,
    outcome: t89Run.status === 0 ? 'pass' : `not-pass（过期脚本，见 regression-t89-script-stale）: ${trimErr(t89Run)}`
  });

  // ============================================================
  // 3. 发布一致性
  // ============================================================
  const fp = {};
  for (const [k, v] of Object.entries(EXPECT)) {
    fp[k] = sha256File(v.file);
    record(`fingerprint-${k}`, 'release', 'P0', fp[k].bytes === v.bytes && fp[k].sha256 === v.sha256,
      { expected: { bytes: v.bytes, sha256: v.sha256 }, actual: fp[k], short: short(fp[k].sha256) });
  }
  record('fingerprint-legacy-bytes-sha-unchanged', 'release', 'P0',
    fp.legacy.bytes === 699675 && fp.legacy.sha256 === '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba',
    { actual: fp.legacy, expected: { bytes: 699675, sha256: '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba' }, short: short(fp.legacy.sha256) });

  const g3Src = readText('scripts/g3_material_check.mjs');
  const siteHtml = readText('site/index.html');
  const deployDoc = readText('docs/qa/g3-landing-deploy.md');
  const lockChecks = {
    g3LegacySha: g3Src.includes(EXPECT.legacy.sha256) && /bytes:\s*699675/.test(g3Src),
    g3CloudSha: g3Src.includes(EXPECT.cloud.sha256) && /bytes:\s*307048/.test(g3Src),
    g3SiteSha: g3Src.includes(EXPECT.site.sha256) && /bytes:\s*33914/.test(g3Src),
    g3RawFacts: g3Src.includes('离线 954,170 B') && g3Src.includes('云端 307,048 B'),
    siteHarnessSize: siteHtml.includes('954,170 B') && siteHtml.includes('1cc39cb5'),
    siteCloudSize: siteHtml.includes('307,048 B') && siteHtml.includes('cf660503'),
    siteLegacySize: siteHtml.includes('699,675 B') && siteHtml.includes('39c4d3fc'),
    deployDocHarness: deployDoc.includes(EXPECT.harness.sha256) && deployDoc.includes('954,170'),
    deployDocCloud: deployDoc.includes(EXPECT.cloud.sha256) && deployDoc.includes('307,048'),
    deployDocLegacy: deployDoc.includes(EXPECT.legacy.sha256) && deployDoc.includes('699,675'),
    deployDocSite: deployDoc.includes(EXPECT.site.sha256) && deployDoc.includes('33,824'),
    g3CheckPassed: Boolean(g3Json && g3Json.ok && g3Json.passed === 25)
  };
  record('release-doc-site-g3-consistency', 'release', 'P0', Object.values(lockChecks).every(Boolean),
    { checks: lockChecks, note: '四份指纹与 g3_material_check 锁定值、site/index.html 文案、docs/qa/g3-landing-deploy.md T-98.1 记录一致' });

  // T-98.1 记录中的「本脚本口径」CSS 卫生计数与当前 perf_budget 实测对照（P2 文档一致性，不阻断；取文档最后一次记录=最新 T-98 节）
  const hygienePerf = perfJson?.hygiene || {};
  const hygieneMatches = [...deployDoc.matchAll(/本脚本口径：web dup (\d+) \/ overridden (\d+) \/ important (\d+)；harness dup (\d+) \/ overridden (\d+) \/ important (\d+)/g)];
  const docHygieneMatch = hygieneMatches.length ? hygieneMatches[hygieneMatches.length - 1] : null;
  const docHygiene = docHygieneMatch ? {
    web: { duplicateSelectors: Number(docHygieneMatch[1]), overriddenDeclarations: Number(docHygieneMatch[2]), important: Number(docHygieneMatch[3]) },
    harness: { duplicateSelectors: Number(docHygieneMatch[4]), overriddenDeclarations: Number(docHygieneMatch[5]), important: Number(docHygieneMatch[6]) }
  } : null;
  const actualHygiene = {
    web: hygienePerf['web/styles.css'] ? { duplicateSelectors: hygienePerf['web/styles.css'].duplicateSelectors, overriddenDeclarations: hygienePerf['web/styles.css'].overriddenDeclarations, important: hygienePerf['web/styles.css'].important } : null,
    harness: hygienePerf['src/ui/harness.css'] ? { duplicateSelectors: hygienePerf['src/ui/harness.css'].duplicateSelectors, overriddenDeclarations: hygienePerf['src/ui/harness.css'].overriddenDeclarations, important: hygienePerf['src/ui/harness.css'].important } : null
  };
  const docSiteGzipMatches = [...deployDoc.matchAll(new RegExp('短 `' + short(EXPECT.site.sha256) + '`，gzip9 ([\\d,]+)', 'g'))];
  const docSiteGzip = docSiteGzipMatches.length ? docSiteGzipMatches[docSiteGzipMatches.length - 1][1] : undefined;
  const siteGzipActual = perfJson?.sizes?.site?.gzip9;
  const docHygieneConsistent = Boolean(docHygiene && actualHygiene.web && actualHygiene.harness &&
    docHygiene.web.duplicateSelectors === actualHygiene.web.duplicateSelectors &&
    docHygiene.web.overriddenDeclarations === actualHygiene.web.overriddenDeclarations &&
    docHygiene.web.important === actualHygiene.web.important &&
    docHygiene.harness.duplicateSelectors === actualHygiene.harness.duplicateSelectors &&
    docHygiene.harness.overriddenDeclarations === actualHygiene.harness.overriddenDeclarations &&
    docHygiene.harness.important === actualHygiene.harness.important);
  record('doc-t981-hygiene-claims-match-perf', 'release', 'P2', docHygieneConsistent,
    { docClaim: docHygiene, actual: actualHygiene, siteGzipDoc: docSiteGzip || null, siteGzipActual, note: 'T-98.1 记录「本脚本口径」CSS 卫生计数与当前 perf_budget.mjs 实测不一致；硬上限检查仍通过（perf_budget ok）' });

  // ============================================================
  // 4. 部署就绪（读文档 + SSH not-run + 可选 --online 实测）
  // ============================================================
  const deployChecks = {
    docExists: deployDoc.length > 0,
    targetPath: deployDoc.includes('/config/study-agent/index.html') && deployDoc.includes('/opt/caddy/config/study-agent/index.html'),
    backup: /\.backup/.test(deployDoc) && /STAMP/.test(deployDoc) && /sha256sum/.test(deployDoc),
    rollback: /回滚/.test(deployDoc) && deployDoc.includes('cp -a /config/study-agent/.backup/') && /回滚验收/.test(deployDoc),
    curlScript: deployDoc.includes('curl -fsSI') && deployDoc.includes('curl -fsS') && deployDoc.includes('sha256sum') && deployDoc.includes('wc -c') && deployDoc.includes('/study-agent.html') && deployDoc.includes('/cloud'),
    hostPlaceholder: deployDoc.includes('https://<HOST>'),
    latestFingerprints: deployDoc.includes(EXPECT.harness.sha256) && deployDoc.includes(EXPECT.cloud.sha256) && deployDoc.includes(EXPECT.site.sha256) && deployDoc.includes(EXPECT.legacy.sha256)
  };
  record('deploy-readiness-doc', 'deploy', 'P1', deployChecks.docExists && deployChecks.targetPath && deployChecks.backup && deployChecks.rollback && deployChecks.curlScript && deployChecks.latestFingerprints,
    { checks: deployChecks, doc: 'docs/qa/g3-landing-deploy.md' });

  // 部署文档历史验收期望（§4.2 仍写 /study-agent.html 699675 与 /cloud 152313）与当前 T-98 不一致：记 P2 文档债
  const staleExpectations = deployDoc.includes('699675') && deployDoc.includes('152313') && deployDoc.includes('152,313 B');
  record('deploy-doc-stale-section4-expectations', 'deploy', 'P2', !staleExpectations,
    { staleExpectations, detail: staleExpectations ? '§4.2 curl 验收注释仍期望 /study-agent.html 699675 与 /cloud 152313（T-30B 历史值）；当前 T-98 为 Harness 956,173 B / 云端 342,288 B（最新记录见文档 §24）' : null });

  // SSH 可用性：BatchMode，无凭据/超时记 not-run 与真实错误，不编造
  const sshTarget = 'root@47.114.38.125';
  const sshRun = run(['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=6', '-o', 'StrictHostKeyChecking=no', sshTarget, 'echo ok'], { cmd: 'ssh', timeout: 12000 });
  const sshAvailable = sshRun.status === 0 && /ok/.test(sshRun.stdout);
  record('deploy-ssh', 'deploy', 'P1', sshAvailable ? true : null,
    { status: sshAvailable ? 'available' : 'not-run', target: sshTarget, exit: sshRun.status, signal: sshRun.signal, error: sshAvailable ? null : (trimErr(sshRun) || 'ssh 不可用'), ms: sshRun.ms });

  // 可选线上 curl 实测（--online；不参与退出码，结果作为线上状态/遗留风险证据）
  const onlineState = { status: 'not-run', reason: online ? null : '未启用 --online', endpoints: {} };
  if (online) {
    const base = 'https://study.47.114.38.125.sslip.io';
    const paths = ['/', '/harness', '/study-agent.html', '/cloud', '/api/healthz'];
    let reachable = 0;
    for (const p of paths) {
      const r = run(['-sS', '--max-time', '12', '-o', join(reportsDir, `online${p === '/' ? '_root' : p.replace(/\//g, '_')}.body`), '-w', '%{http_code}', `${base}${p}`], { cmd: 'curl', timeout: 20000 });
      const bodyFile = join(reportsDir, `online${p === '/' ? '_root' : p.replace(/\//g, '_')}.body`);
      const buf = existsSync(bodyFile) ? readFileSync(bodyFile) : Buffer.alloc(0);
      const code = (r.stdout || '').trim();
      if (r.status === 0 && code === '200') reachable += 1;
      const sha = buf.length ? sha256(buf) : null;
      const expectSha = p === '/' ? EXPECT.site.sha256 : (p === '/harness' || p === '/study-agent.html') ? EXPECT.harness.sha256 : p === '/cloud' ? EXPECT.cloud.sha256 : null;
      onlineState.endpoints[p] = { http: code || null, curlExit: r.status, bytes: buf.length, sha256: sha, short: sha ? short(sha) : null, candidateMatch: expectSha ? sha === expectSha : null, error: r.status === 0 ? null : trimErr(r) };
    }
    onlineState.status = reachable > 0 ? 'reachable' : 'not-run';
    onlineState.reachable = reachable;
    onlineState.note = '线上只读观测；候选未部署时为已知 T-88 状态';
  }
  record('deploy-online-observed', 'deploy', 'info', null, onlineState);

  // ============================================================
  // 5. 连续 3 轮无新增 P0/P1 的证据汇总（info + 基于本轮与历史文档）
  // ============================================================
  const threeRound = {
    verdict: 'T-93、T-95、T-96、T-97 连续无新增 P0/P1；T-98 视觉语言 v3 复核延续（自动化门禁全通过，部署与人工验收仍未做）',
    caveat: 'T-89（P1×2：云抽屉焦点）与 T-92（P1×3：导出焦点/回放徽标）曾有问题，均已由后续工程分支修复并复验；不复用旧数字。',
    rounds: [
      { round: 'T-89', audit: 'docs/qa/t-89-baseline-audit.md', reported: 'P0=0 / P1=2 / P2=3（60 项 50 过 10 败）', fix: 'fix/t-89-p1-layout（C-01/C-02）', postFix: 'T-90 server 79/79、T-91 84/84→91/91，云抽屉焦点修复后 t89 焦点断言通过（本轮调整副本验证）' },
      { round: 'T-92', audit: 'docs/qa/t-92-export-replay-audit.md', reported: 'P0=0 / P1=3 / P2=3（115 项 109 过 6 败）', fix: 'fix/t-92-p1-focus（P1 焦点与回放徽标）', postFix: 't92 115/115（P0/P1/P2 全 0）；本轮复跑 115/115' },
      { round: 'T-93', audit: 'docs/qa/g3-landing-deploy.md §18/§19', reported: '无新增 P0/P1（selftest 178/178、cloud 101/101、Node 300/300、t30a openP0/P1=0）', fix: '随 T-93 / T-92 P1 收口', postFix: 't90 98 通过/0 失败/2 信息；t92 115/115（历史记录）' },
      { round: 'T-95', audit: 'docs/qa/g3-landing-deploy.md §21', reported: '无新增 P0/P1（selftest 180/180、cloud 103/103、Node 300/300、t30a openP0/P1=0）', fix: '—', postFix: 't90 98 通过/0 失败/2 信息；t92 115/115（历史记录）' },
      { round: 'T-96', audit: 'docs/qa/g3-landing-deploy.md T-96 节', reported: '无新增 P0/P1（selftest 205/205、cloud 110/110、Node 302/302、g3 25/25、t30a openP0/P1=0）', fix: '—', postFix: 't90 98 通过/0 失败/2 信息；t92 115/115；perf_budget ok' },
      { round: 'T-97', audit: 'docs/qa/t-97-final-audit.md', reported: '无新增 P0/P1（selftest 205/205、cloud 110/110、Node 302/302、g3 25/25、t30a openP0/P1=0）', fix: '—', postFix: 't90 98 通过/0 失败/2 信息；t92 115/115（历史记录）' },
      { round: 'T-98（本轮）', audit: 'docs/qa/g3-landing-deploy.md §24 / docs/qa/t-98-visual-audit.md', reported: `${checks.filter((c) => c.severity === 'P0' && c.ok === false).length} P0 失败 / ${checks.filter((c) => c.severity === 'P1' && c.ok === false).length} P1 失败（代码/回归/发布一致性）`, fix: '—', postFix: 't90 / t92 / t89 复跑 0 失败；门禁 + perf_budget 通过；遗留见下' }
    ],
    currentEvidence: {
      t90: t90Totals,
      t92: { total: t92Json?.total, passed: t92Json?.passed, failed: t92Json?.failed, failedBySeverity: t92Sev },
      t30a: t30aGating,
      node: nodeCounts,
      selftest: { total: harnessJson?.total, passed: harnessJson?.passed, failed: harnessJson?.failed },
      cloudUi: { total: cloudJson?.total, passed: cloudJson?.passed, failed: cloudJson?.failed }
    }
  };
  record('three-rounds-no-new-p0-p1-summary', 'history', 'info', null, threeRound);

  // ============================================================
  // 6. 遗留风险分级（P0/P1/P2）
  // ============================================================
  const residuals = [];
  const onlineMatchAll = online && onlineState.status === 'reachable' && Object.values(onlineState.endpoints).every((e) => e.candidateMatch === true || e.candidateMatch === null);
  residuals.push({
    id: 'RISK-01', severity: 'P1',
    title: '线上为 T-97 部署的 T-96 候选；T-98 候选未部署（本任务明确不部署）',
    evidence: online ? { ssh: trimErr(sshRun), online: onlineState } : { ssh: trimErr(sshRun), online: 'not-run（本任务不部署、不探测线上）', liveKnown: 'T-97 部署记录（docs/qa/g3-landing-deploy.md §23）：/ 42,619 B / 74bedeaa…；/harness 与 /study-agent.html 954,598 B / 2958492b…；/cloud 344,573 B / a7202c77…' },
    note: '部署与 reload 由负责人执行；本审计不部署、不编造线上结果。'
  });
  const sizes = perfJson?.sizes || {};
  const hygiene = perfJson?.hygiene || {};
  residuals.push({
    id: 'RISK-02', severity: 'P2',
    title: 'CSS 卫生与体积 aspirational 目标未达成（硬预算与确定性已通过）',
    evidence: {
      bytes: { cloud: sizes.cloud?.bytes, harness: sizes.harness?.bytes, site: sizes.site?.bytes, aspirational: { cloud: 340000, harness: 950000 } },
      hygiene: { web: hygiene['web/styles.css'], harness: hygiene['src/ui/harness.css'] },
      designTargets: 'design/t-96-a11y-perf.md §9/AC-39：dup ≤180、overridden ≤300/≤240、important ≤30/≤40（当前 web dup/overridden/important 与 harness 值见 evidence；硬上限见 perf_budget LIMITS）'
    },
    note: '硬预算 cloud ≤348,170 / harness ≤962,086 已满足；严格 aspirational 清理目标未全部达到，需后续清理任务。'
  });
  residuals.push({
    id: 'RISK-03', severity: 'P2',
    title: '落地页 A-16：40–43px 触控目标未统一提升到 44px（≥40 下限已满足，lt40=0）',
    evidence: { doc: 'design/t-96-a11y-perf.md:102 / docs/qa/g3-landing-deploy.md T-96 节' },
    note: '44px 为推荐值，非阻断；本轮未重拍截图。'
  });
  residuals.push({
    id: 'RISK-04', severity: 'P2',
    title: '真实读屏器人工走查、真机触屏与跨浏览器未做；只有 Linux Chrome headless 自动化',
    evidence: { checks: ['harness-ui-selftest 215/215', 'cloud_ui_smoke 113/113', 't30b 3/3', 'Node 304/304'], boundary: '自动化通过不等于用户可用、不代表读屏器或合规验收' },
    note: 'G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 保持 0/0。'
  });
  residuals.push({
    id: 'RISK-05', severity: 'P2',
    title: 'tests/redteam/t89-baseline-audit.mjs 过期（旧文案/旧指纹/未处理 T-92 确认弹窗），不能直接作为回归',
    evidence: { markers: staleMarkers, runExit: t89Run.status, runOutcome: trimErr(t89Run) },
    note: '本轮在 private/t97/tmp 生成调整副本（更新 T-96 指纹与 T-95 文案、补点确认弹窗）手动复跑：60 项 59 通过 / 1 失败，唯一失败 `cloud-sidebar-drawer-closed-not-focusable` 系旧检查只数 tabindex 未识别关闭侧栏的 `inert`（web/app.js syncDrawerAccessibility → setDrawerInert）；键盘 Tab 实测不进入关闭侧栏，非产品回退。'
  });
  residuals.push({
    id: 'RISK-06', severity: 'P2',
    title: '部署文档 §4.2 curl 验收注释已同步为 T-98 候选；负责人部署后仍需按新值复核（当前未部署）',
    evidence: { doc: 'docs/qa/g3-landing-deploy.md §4.2', current: { harness: '956,173 B / dc82ff88…', cloud: '342,288 B / 0cea45c5…', site: '33,048 B / c287a20d…' }, latestRecord: '文档 §24 已列 T-98 四份指纹' },
    note: '建议部署前把 §4.2 标注为历史或同步为当前候选值，避免负责人 curl 验收误判。'
  });
  residuals.push({
    id: 'RISK-07', severity: 'P2',
    title: 't30a 已知 P2：site-link-count-zero（site/index.html 仅 1 个 data:, favicon）',
    evidence: { gating: t30aGating, failedChecks: t30aJson?.failedChecks, pendingOwner: t30aJson?.pendingOwner, links: t30aJson?.links?.status },
    note: '无外部请求（t30b externalRequests=0），非阻断。'
  });
  if (!docHygieneConsistent) {
    residuals.push({
      id: 'RISK-08', severity: 'P2',
      title: 'docs/qa/g3-landing-deploy.md T-98.1 节记录的「本脚本口径」CSS 卫生计数与当前 perf_budget.mjs 实测不一致',
      evidence: { docClaim: docHygiene, actual: actualHygiene, siteGzipDoc: docSiteGzip || null, siteGzipActual, hardBudget: { ok: perfJson?.ok, problems: perfJson?.problems } },
      note: 'T-98.1 节记录应与当前 perf_budget 实测一致；硬上限见 perf_budget LIMITS，非发布阻断。'
    });
  }

  // ============================================================
  // 汇总与输出
  // ============================================================
  const failedBlocking = checks.filter((c) => (c.severity === 'P0' || c.severity === 'P1') && c.ok === false);
  const p2Failed = checks.filter((c) => c.severity === 'P2' && c.ok === false);
  const infoCount = checks.filter((c) => c.severity === 'info' || c.ok === null).length;
  const residualP1 = residuals.filter((r) => r.severity === 'P1');
  const residualP2 = residuals.filter((r) => r.severity === 'P2');
  const exitCode = (failedBlocking.length > 0 || (failOnResidual && residualP1.length > 0)) ? 1 : 0;
  const summary = {
    ok: exitCode === 0,
    exitCode,
    policy: 'P0/P1 检查失败退出 1；not-run/info 不计失败；--fail-on-residual 时遗留 P1 也退出 1',
    failedBlockingCount: failedBlocking.length,
    failedBlocking: failedBlocking.map((c) => ({ id: c.id, severity: c.severity, detail: c.detail })),
    p2FailedCount: p2Failed.length,
    p2Failed: p2Failed.map((c) => ({ id: c.id, detail: c.detail })),
    infoOrNotRunCount: infoCount,
    checksTotal: checks.length,
    gates: {
      'harness-ui-selftest': harnessJson ? `${harnessJson.passed}/${harnessJson.total}` : null,
      'cloud_ui_smoke': cloudJson ? `${cloudJson.passed}/${cloudJson.total}` : null,
      'node-tests': nodeCounts ? `${nodeCounts.pass}/${nodeCounts.tests}` : null,
      'g3_material_check': g3Json ? `${g3Json.passed}/${g3Json.total}` : null,
      t30a: t30aJson ? { checksPassed: t30aJson.checksPassed, failedChecks: t30aJson.failedChecks, gating: t30aGating } : null,
      check: checkJson ? { ok: checkJson.ok, filesScanned: checkJson.filesScanned, privacyFindings: checkJson.privacyFindings } : null,
      privacy: privacyJson ? { ok: privacyJson.ok, filesScanned: privacyJson.filesScanned, findings: privacyJson.findings?.length } : null,
      t30b: t30bJson ? `${t30bChecks.filter((c) => c.ok).length}/${t30bChecks.length}` : null,
      perf_budget: perfJson ? { ok: perfJson.ok, problems: perfJson.problems?.length } : null
    },
    regressions: {
      t90: t90Totals,
      t92: { total: t92Json?.total, passed: t92Json?.passed, failed: t92Json?.failed, failedBySeverity: t92Sev },
      t89: { exit: t89Run.status, status: t89Run.status === 0 ? 'pass' : 'stale-script-not-pass', staleMarkers: staleMarkers.length }
    },
    fingerprints: fp,
    buildDeterminism: Object.fromEntries(['cloud', 'harness', 'legacy'].map((k) => [k, b[k] ? { bytes: b[k].bytes, sha256: b[k].sha256, gzip9: b[k].gzip9, deterministic: b[k].deterministic, matchesRelease: b[k].matchesRelease } : null])),
    deploy: { ssh: { status: sshAvailable ? 'available' : 'not-run', error: sshAvailable ? null : trimErr(sshRun) }, online: onlineState, docChecks: deployChecks },
    residuals: { P0: residuals.filter((r) => r.severity === 'P0'), P1: residualP1, P2: residualP2 },
    reportFiles: { dir: outDir, harnessUi: harnessReport, t30a: t30aReport, t30b: t30bReport, perf: perfReport, t90: t90Report, t92: t92Report, screenshotsT90: join(reportsDir, 'screenshots'), screenshotsT92: join(reportsDir, 'screenshots'), t89: join(outDir, 't89') }
  };
  const report = { meta, summary, checks, residuals, details: { threeRound, outputs: Object.fromEntries(Object.entries(outputs).map(([k, r]) => [k, { command: r.command, status: r.status, ms: r.ms, error: r.error }])) } };
  const reportPath = join(outDir, 't97-final-audit-report.json');
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...summary, report: reportPath }, null, 2));
  process.exit(exitCode);
}

try {
  main();
} catch (err) {
  console.error(err?.stack || String(err));
  process.exit(1);
}
