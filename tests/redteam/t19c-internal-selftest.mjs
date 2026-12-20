// T-19C 内部自测（非真人测试）：T-19A 应用内研究档案预览 + T-19B 快速画像增强 + Chrome 缩放兼容回归。
// 仅在真实 Chrome/CDP 中对 release/study-agent.html 做独立验证：
// - T-19A：预览图表/验证摘要/证据来源表来自本次运行 bundle 真值，并与下载导出文件一致；工作台与导出弹窗一致；
//   1440/1366/640/320 × 100%/125%/150% 无溢出、键盘可达、可访问名称、0 外链、0 console/page/log 错误、无存储写入。
// - T-19B：从仓库真实 UCI CSV 独立复算画像摘要/统计/图表并对照 DOM 与下载报告；空/仅表头/重复列/列数不一致/
//   无数值列/单行/全缺失状态；同一 CSV 两次生成报告逐字节一致；改 CSV 后图表与报告同步变化（反写死）；0 存储、0 外链、0 模型/网络调用。
// - 同步做 Edge 探针记录；本环境无 Edge 时如实记录限制（不编造）。
// 用法：node tests/redteam/t19c-internal-selftest.mjs [--html <path>] [--report <path>]
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runBuiltInDemo, replayBuiltInDemo } from '../../src/harness/demo.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const args = { html: join(root, 'release/study-agent.html'), report: join(root, 'private/t19c/report.json') };
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--html') args.html = resolve(process.argv[++i]);
  else if (process.argv[i] === '--report') args.report = resolve(process.argv[++i]);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

// ---------------- 独立实现（不调用产品 quick-profile / dossier-preview / stats / csv） ----------------
const MISSING_STRINGS = new Set(['', '?', 'na', 'n/a', 'null', 'nan']);
const isBlankValue = (v) => v === null || v === undefined || String(v).trim() === '';
function coerceNumberIndependent(value) {
  if (isBlankValue(value)) return null;
  const trimmed = String(value).trim();
  if (MISSING_STRINGS.has(trimmed.toLowerCase())) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}
function parseCsvIndependent(text) {
  const source = String(text).replace(/^\uFEFF/, '');
  const firstLine = source.replace(/\r\n/g, '\n').split('\n')[0] || '';
  const candidates = [';', ',', '\t'];
  let delimiter = ',', best = -1;
  for (const d of candidates) {
    let count = 0, inQ = false;
    for (let i = 0; i < firstLine.length; i++) {
      const ch = firstLine[i];
      if (ch === '"') {
        if (inQ && firstLine[i + 1] === '"') i++;
        else inQ = !inQ;
      } else if (!inQ && ch === d) count++;
    }
    if (count > best) { best = count; delimiter = d; }
  }
  const records = [];
  let row = [], field = '', inQ = false, fieldStarted = false, hasContent = false;
  const pushField = () => { row.push(field); field = ''; fieldStarted = false; };
  const pushRecord = () => {
    pushField();
    if (hasContent || row.length > 1 || row[0] !== '') records.push(row.slice());
    row = []; hasContent = false;
  };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (inQ) {
      if (ch === '"') {
        if (source[i + 1] === '"') { field += '"'; i++; }
        else inQ = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && !fieldStarted) { inQ = true; fieldStarted = true; hasContent = true; continue; }
    if (ch === delimiter) { pushField(); hasContent = true; fieldStarted = false; continue; }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      pushRecord();
      continue;
    }
    if (!fieldStarted && (ch === ' ' || ch === '\t')) { field += ch; hasContent = true; fieldStarted = true; continue; }
    field += ch; hasContent = true; fieldStarted = true;
  }
  if (hasContent || field !== '' || row.length > 0) pushRecord();
  const header = records[0].map((name) => name.trim());
  const data = records.slice(1).map((r) => {
    if (r.length !== header.length) throw new Error(`列数不一致：期望 ${header.length}，收到 ${r.length}`);
    const obj = {};
    header.forEach((h, i) => { obj[h] = r[i]; });
    return obj;
  });
  return { header, rows: data, rowCount: data.length, columnCount: header.length };
}
function statsOf(nums) {
  const n = nums.length;
  if (n === 0) return { n: 0, mean: null, median: null, stdev: null, min: null, max: null };
  const mean = nums.reduce((a, b) => a + b, 0) / n;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(n / 2);
  const median = n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  let stdev = null;
  if (n > 1) stdev = Math.sqrt(nums.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1));
  return { n, mean, median, stdev, min: sorted[0], max: sorted[n - 1] };
}
function expectedQuickProfile(csvText) {
  const { header, rows, rowCount, columnCount } = parseCsvIndependent(csvText);
  const raw = header.map((name) => {
    const values = rows.map((r) => r[name]);
    const nonMissing = values.filter((v) => !isBlankValue(v));
    const numeric = nonMissing.length > 0 && nonMissing.every((v) => coerceNumberIndependent(v) !== null);
    const missingCount = numeric
      ? values.filter((v) => coerceNumberIndependent(v) === null).length
      : values.filter((v) => isBlankValue(v)).length;
    return {
      name, type: numeric ? 'numeric' : 'categorical', numeric,
      missingCount, validCount: rowCount - missingCount,
      uniqueCount: new Set(nonMissing.map((v) => String(v))).size,
      values
    };
  });
  let completeRows = 0;
  for (const r of rows) {
    let complete = true;
    for (const c of raw) {
      const v = r[c.name];
      if (c.numeric ? coerceNumberIndependent(v) === null : isBlankValue(v)) { complete = false; break; }
    }
    if (complete) completeRows++;
  }
  const numericCols = raw.filter((c) => c.numeric);
  const stats = numericCols.map((c) => {
    const nums = c.values.map(coerceNumberIndependent).filter((n) => n !== null);
    const s = statsOf(nums);
    return { variable: c.name, n: s.n, missing: c.missingCount, mean: s.mean, median: s.median, stdev: s.stdev, min: s.min, max: s.max };
  });
  const summary = {
    rowCount, columnCount,
    numericColumnCount: numericCols.length,
    categoricalColumnCount: raw.length - numericCols.length,
    missingTotal: raw.reduce((a, c) => a + c.missingCount, 0),
    completeRows
  };
  const coverageSorted = raw.map((c) => ({ field: c.name, type: c.type, valid: c.validCount, missing: c.missingCount, total: rowCount }))
    .sort((a, b) => (b.missing !== a.missing) ? b.missing - a.missing : (a.field === b.field ? 0 : (a.field < b.field ? -1 : 1)));
  return { rowCount, columnCount, raw, stats, summary, coverageSorted };
}
const fmt2 = (v) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(2) : '—');
const T19_VISIBLE_ENUM_ZH = [
  ['needs_evidence', '需补证据'], ['accept_fix', '接受修改'], ['edit', '手动改写'], ['request_more', '要求补充'], ['not_checked', '未核验'],
  ['contradicted', '与证据矛盾'], ['unsupported', '无依据'], ['real_public', '真实公开'], ['demo_corpus', '演示语料'],
  ['model_generated', '模型生成'], ['user_provided', '用户提供'], ['synthetic', '合成数据'], ['overridden', '已写理由覆盖'],
  ['supported', '有依据'], ['override', '写理由覆盖'], ['weak', '证据较弱']
];
const localizeVisible = (value) => {
  let text = String(value == null ? '' : value);
  for (const [token, zh] of T19_VISIBLE_ENUM_ZH) text = text.replace(new RegExp(`\\b${token}\\b`, 'g'), zh);
  return text;
};
const T19_FORBIDDEN_VISIBLE = ['charts /', 'verificationSummary', 'evidenceSources', 'real_public', 'demo_corpus', 'synthetic', 'model_generated', 'user_provided', 'accept_fix', 'request_more', 'needs_evidence', 'unsupported', 'contradicted', 'not_checked', 'supported', 'overridden', 'resolved', 'blocker', 'major', 'minor', 'analysis: pass', 'session: pass', 'claims: pass', 'provenance: pass', 'not_done', 'status consistent', 'same_environment', 'charts 为空'];
const canonical = (v) => {
  if (v === null) return 'null';
  const t = typeof v;
  if (t === 'boolean') return v ? 'true' : 'false';
  if (t === 'number') return JSON.stringify(Object.is(v, -0) ? 0 : v);
  if (t === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map((x) => x === undefined ? 'null' : canonical(x)).join(',') + ']';
  const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
};
function fnv1a64(text) {
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(text)) { h ^= BigInt(b); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; }
  return h.toString(16).padStart(16, '0');
}
const artifactHash = (a) => 'fnv1a64:' + fnv1a64(canonical({
  id: a.id, logicalKey: a.logicalKey, type: a.type, version: a.version,
  supersedes: a.supersedes ?? null, producedBy: a.producedBy,
  toolIds: [...a.toolIds], sourceIds: [...a.sourceIds], payload: a.payload
}));

// ---------------- 浏览器 CDP 基础 ----------------
function findBrowser() {
  const candidates = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge-stable', '/usr/bin/microsoft-edge', '/opt/microsoft/msedge/msedge'].filter(Boolean);
  for (const p of candidates) if (existsSync(p)) return p;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge-stable', 'microsoft-edge']) {
    for (const d of (process.env.PATH || '').split(':')) {
      const p = join(d, name);
      if (existsSync(p) && !p.includes('trae-browser')) return p;
    }
  }
  throw new Error('未找到 Chrome/Chromium/Edge（可用 CHROME_BIN 指定）');
}
class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() {
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res);
      this.ws.addEventListener('error', () => rej(new Error('CDP WebSocket 连接失败')));
    });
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
  function over(f, b) {
    const a = f.a + b.a * (1 - f.a); if (a <= 0) return { r: 255, g: 255, b: 255, a: 0 };
    return { r: (f.r * f.a + b.r * b.a * (1 - f.a)) / a, g: (f.g * f.a + b.g * b.a * (1 - f.a)) / a, b: (f.b * f.a + b.b * b.a * (1 - f.a)) / a, a };
  }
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
    while (n && n.nodeType === 1) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0) layers.push(c);
      if (c && c.a >= 1) break;
      n = n.parentElement;
    }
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
    const bg = effBg(el); const r = ratio(over(fg, bg), bg);
    nodes++;
    if (r < min) { min = r; minText = t.slice(0, 50); }
    const size = parseFloat(st.fontSize) || 13, weight = parseInt(st.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const th = large ? 3 : 4.5;
    if (r + 1e-6 < th) bad.push({ text: t.slice(0, 60), ratio: +r.toFixed(2), threshold: th, color: st.color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`, size, weight });
  }
  return { nodes, minRatio: +(Number.isFinite(min) ? min : 0).toFixed(2), minText, violationCount: bad.length, violations: bad.slice(0, 8) };
}

const cases = [];
for (const [w, h] of [[1440, 900], [1366, 768], [640, 640], [320, 640]]) cases.push({ baseW: w, baseH: h, zoom: 1 });
for (const [w, h] of [[1440, 900], [1366, 768], [640, 640], [320, 640]]) for (const zoom of [1.25, 1.5]) cases.push({ baseW: w, baseH: h, zoom });
for (const c of cases) {
  c.cssW = Math.round(c.baseW / c.zoom);
  c.cssH = Math.round(c.baseH / c.zoom);
  c.id = `${c.baseW}x${c.baseH}@${Math.round(c.zoom * 100)}%`;
}

function edgeProbe() {
  const paths = ['/usr/bin/microsoft-edge-stable', '/usr/bin/microsoft-edge', '/opt/microsoft/msedge/msedge', '/snap/bin/microsoft-edge'];
  const found = paths.filter((p) => existsSync(p));
  return {
    platform: process.platform,
    available: found.length > 0,
    foundPaths: found,
    note: found.length ? '检测到 Edge 可执行文件；需以 CHROME_BIN 指向并单独运行后再按来源记录结果' : '本环境未检测到 Microsoft Edge；未运行、未编造 Edge 结果；如需 Windows Edge 本地验证，请负责人提供来源记录'
  };
}

const report = {
  ok: false,
  browser: null,
  browserPath: null,
  html: args.html,
  edge: edgeProbe(),
  node: {},
  cases: [],
  failedCases: [],
  findingsHints: [],
  startedAt: new Date().toISOString()
};
let cdp; let chrome; let tmp;
try {
  // ================= Node 层：导出哈希 / 回放语义未变 + 快速画像独立复算 =================
  const realCsv = readFileSync(join(root, 'src/data/uci-student-performance/student-mat.csv'), 'utf8');
  const realCsvSha = sha256(realCsv);
  const relBuf = readFileSync(args.html);
  const relSha = createHash('sha256').update(relBuf).digest('hex');
  const releaseExpected = { bytes: 691985, sha256: 'de26d17fb49793638fad48635c8a2535196d067dca7e51965496c865a582ec65' };
  report.release = { bytes: relBuf.length, sha256: relSha, expectBytes: releaseExpected.bytes, expectSha: releaseExpected.sha256, ok: relBuf.length === releaseExpected.bytes && relSha === releaseExpected.sha256 };
  const fixedClock = () => '2026-12-18T00:00:00.000Z';
  const fixed1 = runBuiltInDemo({ root, clock: fixedClock });
  const fixed2 = runBuiltInDemo({ root, clock: fixedClock });
  const mdSha = sha256(fixed1.markdown);
  const bundleText = `${JSON.stringify(fixed1.bundle, null, 2)}\n`;
  const bundleSha = sha256(bundleText);
  const dossier = fixed1.bundle.artifacts.find((a) => a.type === 'dossier');
  const artifactHashesOk = fixed1.bundle.artifacts.every((a) => artifactHash(a) === a.hash) &&
    fixed1.bundle.artifacts.every((a) => fixed1.bundle.hashes.outputs[a.id] === a.hash);
  const replay = replayBuiltInDemo({ root, original: fixed1.snapshot, clock: fixedClock });
  const nodeFixed = {
    mdBytes: Buffer.byteLength(fixed1.markdown),
    mdSha256: mdSha,
    mdHashUnchanged: mdSha === '230aca6b53a9783fe80c47e167937185affdc214e07e84c4be649ccef1827254',
    bundleBytes: Buffer.byteLength(bundleText),
    bundleSha256: bundleSha,
    bundleHashUnchanged: bundleSha === '05571bf1d6d2e9c0fec83bdc700db15fd099aad62daafa1ac1461bb633bfd3be',
    dossierHash: dossier?.hash,
    dossierHashUnchanged: dossier?.hash === 'fnv1a64:fbab2020f58f1630',
    artifactHashesOk,
    deterministic: fixed1.markdown === fixed2.markdown && bundleText === JSON.stringify(fixed2.bundle, null, 2) + '\n',
    replayConsistent: replay.comparison?.consistent === true,
    replayDifferences: replay.comparison?.differences?.length ?? null,
    chartsDatasetSha: fixed1.bundle.charts?.every((c) => c.datasetSha256 === realCsvSha),
    chartsSampleSize: fixed1.bundle.charts?.map((c) => c.sampleSize)
  };
  report.node.export = nodeFixed;

  // Node 层快速画像独立复算（不调用产品 quick-profile）
  const quickMod = await import(pathToFileURL(join(root, 'src/ui/quick-profile.js')).href);
  const expReal = expectedQuickProfile(realCsv);
  const q1 = quickMod.buildQuickProfile(realCsv, '学习时间与成绩');
  const q2 = quickMod.buildQuickProfile(realCsv, '学习时间与成绩');
  const nodeQuickOk = q1.ok === true && q1.rowCount === expReal.rowCount && q1.columnCount === expReal.columnCount &&
    JSON.stringify(q1.summary) === JSON.stringify(expReal.summary) &&
    q1.stats.length === expReal.stats.length && q1.stats.length === 16 &&
    q1.stats.every((s, i) => {
      const e = expReal.stats[i];
      return s.variable === e.variable && s.n === e.n && s.missing === e.missing &&
        Math.abs(s.mean - e.mean) < 1e-9 && Math.abs(s.median - e.median) < 1e-9 &&
        Math.abs(s.stdev - e.stdev) < 1e-9 && s.min === e.min && s.max === e.max;
    }) &&
    q1.charts.length === 2 && q1.charts.every((c) => c.sampleSize === expReal.rowCount) &&
    q1.charts.find((c) => c.id === 'chart-profile-means')?.svg.includes(expReal.stats[0].variable) &&
    q1.charts.find((c) => c.id === 'chart-profile-means')?.fields.length === 16 &&
    expReal.stats.every((s) => q1.charts.find((c) => c.id === 'chart-profile-means')?.svg.includes(s.variable)) &&
    q1.reportMarkdown === q2.reportMarkdown && JSON.stringify(q1.charts) === JSON.stringify(q2.charts) &&
    q1.reportMarkdown.includes(`- 数据规模：${expReal.rowCount} 行 × ${expReal.columnCount} 列`) &&
    q1.reportMarkdown.includes('> 用户材料（用户提供）') && !q1.reportMarkdown.includes('user_provided') && !q1.reportMarkdown.includes('dataCategory') &&
    q1.reportMarkdown.includes(`- 数值列：${expReal.summary.numericColumnCount} 个；分类列：${expReal.summary.categoricalColumnCount} 个；缺失合计：${expReal.summary.missingTotal}；完整行：${expReal.summary.completeRows}/${expReal.summary.rowCount}`) &&
    expReal.stats.every((s) => q1.reportMarkdown.includes(`| ${s.variable} | ${s.n} | ${s.missing} | ${fmt2(s.mean)} | ${fmt2(s.median)} | ${fmt2(s.stdev)} | ${fmt2(s.min)} | ${fmt2(s.max)} |`)) &&
    expReal.raw.every((c) => q1.reportMarkdown.includes(`| ${c.name} | ${c.type} | ${c.missingCount} | ${c.uniqueCount} | ${c.validCount} |`)) &&
    !/localStorage|sessionStorage|fetch\(|XMLHttpRequest|https?:\/\//i.test(q1.reportMarkdown);
  const nodeQuick = { ok: nodeQuickOk, rows: q1.rowCount, cols: q1.columnCount, summary: q1.summary, stats: q1.stats.map((s) => ({ v: s.variable, n: s.n, mean: s.mean, stdev: s.stdev })), charts: q1.charts.map((c) => ({ id: c.id, n: c.sampleSize, fields: c.fields })) };
  // 异常/边界状态（Node 层独立期望）
  const abnormalNode = {
    empty: quickMod.buildQuickProfile('   \n'),
    headerOnly: quickMod.buildQuickProfile('id,score,hours\n'),
    duplicate: quickMod.buildQuickProfile('a,a\n1,2\n'),
    mismatch: quickMod.buildQuickProfile('a,b\n1,2,3\n'),
    noNumeric: quickMod.buildQuickProfile('name,city\nAlice,Beijing\nBob,Shanghai\n'),
    singleRow: quickMod.buildQuickProfile('x,y\n5,10\n'),
    allMissing: quickMod.buildQuickProfile('x,y\n,\n,\n')
  };
  const nodeAbnormalOk = abnormalNode.empty.ok === false && abnormalNode.empty.status === 'empty' &&
    abnormalNode.headerOnly.ok === false && abnormalNode.headerOnly.error === 'CSV 没有可解析的数据行或表头；请检查格式。' &&
    abnormalNode.duplicate.ok === false && abnormalNode.duplicate.error === 'CSV 解析失败：CSV 列名重复：a' &&
    abnormalNode.mismatch.ok === false && abnormalNode.mismatch.error === 'CSV 解析失败：第 2 行（数据第 1 行）列数不一致：期望 2，收到 3' &&
    abnormalNode.noNumeric.ok === true && abnormalNode.noNumeric.status === 'no_numeric' && abnormalNode.noNumeric.stats.length === 0 &&
    !abnormalNode.noNumeric.charts.some((c) => c.id === 'chart-profile-means') &&
    abnormalNode.singleRow.ok === true && abnormalNode.singleRow.status === 'insufficient_n' &&
    abnormalNode.singleRow.stats.every((s) => s.n === 1 && s.stdev === null) &&
    abnormalNode.singleRow.charts.every((c) => c.sampleSize === 1) &&
    abnormalNode.allMissing.ok === true && abnormalNode.allMissing.summary.missingTotal === 4 &&
    abnormalNode.allMissing.stats.length === 0;
  const modifiedCsv = 'a,b\n1,10\n2,20\n3,30\n';
  const qMod = quickMod.buildQuickProfile(modifiedCsv, '改值');
  const expMod = expectedQuickProfile(modifiedCsv);
  const nodeModifiedOk = qMod.ok && qMod.rowCount === 3 && qMod.columnCount === 2 &&
    qMod.stats.length === 2 && Math.abs(qMod.stats[0].mean - expMod.stats[0].mean) < 1e-9 &&
    Math.abs(qMod.stats[1].mean - expMod.stats[1].mean) < 1e-9 &&
    qMod.charts.find((c) => c.id === 'chart-profile-means')?.svg.includes('2.00') &&
    qMod.charts.find((c) => c.id === 'chart-profile-means')?.svg.includes('20.00') &&
    !qMod.reportMarkdown.includes('395') && !qMod.reportMarkdown.includes('16 个') && !qMod.reportMarkdown.includes('user_provided');
  report.node.quick = { ...nodeQuick, abnormalOk: nodeAbnormalOk, modifiedOk: nodeModifiedOk };

  // Node 层 T-19A 渲染器独立反例：合成真值透传 / 转义 / 空态 / 无硬编码/外链/存储
  const previewMod = await import(pathToFileURL(join(root, 'src/ui/dossier-preview.js')).href);
  const evilSvg = '<svg viewBox="0 0 10 10" role="img" aria-label="合成"><title>合成</title><desc>d</desc><text>n = 7</text></svg>';
  const evilPreview = previewMod.renderDossierPreviewHTML({
    idPrefix: 'rt19a',
    charts: [{ id: 'c-syn', title: '合成图表<&>', description: '描述"x"', dataCategory: 'synthetic', sampleSize: 7, source: '合成来源', license: 'CC0', svg: evilSvg, data: { target: 'T', rows: [{ feature: 'F' }] } }],
    verificationSummary: {
      evidenceCount: 7, evidenceByCategory: { synthetic: 1, demo_corpus: 0 }, claimCount: 9, claimVerification: { supported: 4, weak: 2, needs_evidence: 1, unsupported: 1, contradicted: 1, not_checked: 0 },
      findings: { total: 6, open: 1, resolved: 3, overridden: 2, dismissedWithReason: 0, bySeverity: { blocker: 2, major: 3, minor: 1 } },
      decisionsCount: 3, decisionsByAction: { accept_fix: 1, edit: 1, override: 1, request_more: 0 },
      verificationLevel: 'L0–L2', verificationLevelLabel: '确定性校验', verificationLevelNote: '未做 L3/L4', l3l4: 'not_done',
      checks: { session: 'pass', claims: 'pass', provenance: 'pass', analysis: 'pass' },
      replay: { status: 'consistent', mode: 'same_environment', comparedArtifacts: 8, comparedEvents: 24 }, replayStatus: 'consistent', replayStatusLabel: '回放一致'
    },
    evidenceSources: [{ id: 'ev-syn9', title: '证据<X>', category: 'synthetic', categoryLabel: '合成', quote: '引文<X>&"结束', sourceLocator: '第 9 页', sourceHash: `sha256:${'a'.repeat(64)}`, source: '来源X', license: 'CC0', limitations: '局限X' }]
  });
  const emptyPreview = previewMod.renderDossierPreviewHTML({ charts: [], verificationSummary: null, evidenceSources: [] });
  const previewSrc = readFileSync(join(root, 'src/ui/dossier-preview.js'), 'utf8');
  const evilVisible = evilPreview.replace(/<details class="tech-details">[\s\S]*?<\/details>/g, '');
  const nodePreviewOk = evilPreview.includes('合成图表&lt;&amp;&gt;') && evilPreview.includes('引文&lt;X&gt;&amp;&quot;结束') &&
    !evilPreview.includes('引文<X>') && !evilPreview.includes('<img') && !/<a\s/i.test(evilPreview) && !/href=/i.test(evilPreview) &&
    !/<script/i.test(evilPreview) && evilPreview.includes(evilSvg) &&
    ['ev-syn9', 'sha256:' + 'a'.repeat(64), '第 9 页', '合成图表', '7', '9', 'L0–L2', '回放一致'].every((x) => evilPreview.includes(x)) &&
    !['395', 'ev-001', 'ev-004', 'clm-'].some((x) => evilPreview.includes(x)) &&
    ['accept_fix', 'needs_evidence', 'real_public', 'synthetic', 'not_done', 'same_environment'].every((tok) => !evilVisible.includes(tok)) &&
    ['合成数据', '演示语料', '接受修改', '手动改写', '写理由覆盖', '需补证据', '运行日志', '通过', '回放一致', '待处理', '已解决', '已写理由覆盖'].every((lbl) => evilVisible.includes(lbl)) &&
    !/人工改写|采纳修改|人工覆盖（不算系统通过）|不伪装成系统通过|带理由忽略|带理由覆盖|已接受建议修改|已人工覆盖/.test(evilVisible) &&
    evilPreview.includes('accept_fix') && evilPreview.includes('needs_evidence') && evilPreview.includes('synthetic') &&
    emptyPreview.includes('未生成图表') && emptyPreview.includes('未提供验证摘要') && emptyPreview.includes('未提供证据来源') &&
    !/localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|XMLHttpRequest|https?:\/\//.test(previewSrc) &&
    !/@font-face|@import/.test(previewSrc);
  report.node.preview = { ok: nodePreviewOk, evilLen: evilPreview.length, emptyLen: emptyPreview.length };

  // ================= 真实 Chrome 启动 =================
  const profileDir = mkdtempSync(join(tmpdir(), 't19c-profile-'));
  tmp = mkdtempSync(join(tmpdir(), 't19c-tmp-'));
  const downloadRoot = join(tmp, 'downloads'); mkdirSync(downloadRoot, { recursive: true });
  report.browserPath = findBrowser();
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
    while (Date.now() - t < timeout) {
      try { if (await evaluate(`Boolean(${expr})`)) return true; } catch { /* ignore */ }
      await sleep(40);
    }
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
  const axFor = async (selector, index = 0) => {
    let obj;
    try {
      obj = await send('Runtime.evaluate', { expression: `document.querySelectorAll(${JSON.stringify(selector)})[${index}] || null` });
    } catch { return null; }
    if (!obj.result || !obj.result.objectId) return null;
    try {
      const ax = await cdp.send('Accessibility.getPartialAXTree', { objectId: obj.result.objectId, fetchRelatives: false }, sessionId);
      const node = ax.nodes && ax.nodes[0];
      return node ? { role: node.role?.value || '', name: node.name?.value || '', ignored: !!node.ignored } : null;
    } catch { return null; }
    finally { try { await cdp.send('Runtime.releaseObject', { objectId: obj.result.objectId }, sessionId); } catch { /* ignore */ } }
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Log.enable'); await send('Accessibility.enable');
  try { await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadRoot, eventsEnabled: true }); } catch { try { await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadRoot }); } catch { /* ignore */ } }
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__storageWrites = [];
      window.__netCalls = [];
      try {
        const orig = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) { try { window.__storageWrites.push({ type: this === window.sessionStorage ? 'session' : (this === window.localStorage ? 'local' : 'other'), key: String(k) }); } catch {} return orig.call(this, k, v); };
      } catch {}
      try {
        const d = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
        if (d && d.set) Object.defineProperty(Document.prototype, 'cookie', {
          configurable: d.configurable, enumerable: d.enumerable, get: d.get,
          set(v) { try { window.__storageWrites.push({ type: 'cookie', key: String(v).slice(0, 24) }); } catch {} return d.set.call(this, v); }
        });
      } catch {}
      try {
        if (window.fetch) { const orig = window.fetch; window.fetch = function (...args) { try { window.__netCalls.push({ type: 'fetch', url: String(args[0]).slice(0, 120) }); } catch {} return orig.apply(this, args); }; }
        const xo = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function (method, url, ...rest) { try { window.__netCalls.push({ type: 'xhr', url: String(url).slice(0, 120) }); } catch {} return xo.call(this, method, url, ...rest); };
        if (window.WebSocket) { const WO = window.WebSocket; window.WebSocket = function (...args) { try { window.__netCalls.push({ type: 'websocket', url: String(args[0]).slice(0, 120) }); } catch {} return new WO(...args); }; window.WebSocket.prototype = WO.prototype; }
        if (window.EventSource) { const EO = window.EventSource; window.EventSource = function (...args) { try { window.__netCalls.push({ type: 'eventsource', url: String(args[0]).slice(0, 120) }); } catch {} return new EO(...args); }; window.EventSource.prototype = EO.prototype; }
        if (navigator.sendBeacon) { const ob = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = function (url, ...rest) { try { window.__netCalls.push({ type: 'beacon', url: String(url).slice(0, 120) }); } catch {} return ob(url, ...rest); }; }
      } catch {}
    })();`
  });
  let requests = []; let consoleErrors = []; let pageErrors = []; let logErrors = [];
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); });
  cdp.on('Runtime.exceptionThrown', (p) => { const d = p.exceptionDetails || {}; pageErrors.push(d.exception?.description || d.text || 'exception'); });
  cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) requests.push(p.request.url); });
  cdp.on('Log.entryAdded', (p) => { const e = p.entry || {}; if (e.level === 'error') logErrors.push(`${e.source || ''}: ${e.text || ''}`); });

  const previewCaptureExpr = (rootSel) => `(() => {
    const root = document.querySelector(${JSON.stringify(rootSel)});
    if (!root) return { missing: true };
    const rectOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
    const clone = root.cloneNode(true);
    clone.querySelectorAll('.tech-details').forEach((d) => d.remove());
    const visibleText = (clone.innerText || clone.textContent || '').replace(/\\s+/g, ' ').trim();
    const charts = Array.from(root.querySelectorAll('.dossier-chart')).map((fig) => {
      const svg = fig.querySelector('svg');
      const scroll = fig.querySelector('.dossier-chart-scroll');
      const tech = fig.querySelector('.tech-details');
      return {
        role: fig.getAttribute('role'), aria: fig.getAttribute('aria-label') || '',
        hasFigcaption: !!fig.querySelector('figcaption'),
        svgOuter: svg ? svg.outerHTML : '',
        svgRole: svg?.getAttribute('role') || '', svgAria: svg?.getAttribute('aria-label') || '',
        svgHasTitle: !!svg?.querySelector('title'), svgHasDesc: !!svg?.querySelector('desc'),
        svgText: svg ? svg.textContent.replace(/\\s+/g, ' ').trim() : '',
        scroll: scroll ? { tag: scroll.tagName, tabindex: scroll.getAttribute('tabindex'), role: scroll.getAttribute('role'), aria: scroll.getAttribute('aria-label') || '', focusable: scroll.tabIndex === 0, rect: rectOf(scroll), fits: (() => { const r = scroll.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.width > 0; })(), scrollW: scroll.scrollWidth, clientW: scroll.clientWidth } : null,
        tech: tech ? { open: tech.open, summary: tech.querySelector('summary')?.textContent.trim() || '', text: tech.textContent.replace(/\\s+/g, ' ').trim() } : null
      };
    });
    const items = Array.from(root.querySelectorAll('.dp-grid .dp-item')).map((it) => ({
      k: it.querySelector('.dp-k')?.textContent.trim() || '',
      v: it.querySelector('.dp-v')?.textContent.trim() || '',
      sub: it.querySelector('.dp-sub')?.textContent.trim() || ''
    }));
    const wrap = root.querySelector('.dossier-table-wrap');
    const table = root.querySelector('.dossier-sources-table');
    const rows = Array.from(table?.querySelectorAll('tbody tr') || []).map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim()));
    const labels = Array.from(table?.querySelectorAll('tbody tr:first-child td') || []).map((td) => td.getAttribute('data-label') || '');
    const headers = Array.from(table?.querySelectorAll('thead th') || []).map((th) => ({ text: th.textContent.trim(), scope: th.getAttribute('scope') }));
    const rootTech = Array.from(root.querySelectorAll(':scope > .tech-details')).map((d) => ({ open: d.open, summary: d.querySelector('summary')?.textContent.trim() || '', text: d.textContent.replace(/\\s+/g, ' ').trim() }));
    const r = root.getBoundingClientRect();
    return {
      missing: false, visibleText,
      sectionTag: root.tagName, sectionAria: root.getAttribute('aria-label'),
      headings: Array.from(root.querySelectorAll('.dp-section-title')).map((x) => x.textContent.trim()),
      lead: root.querySelector('.dp-lead')?.textContent.trim() || '',
      charts, items,
      sources: { count: rows.length, rows, labels, headers, tableAria: table?.getAttribute('aria-label') || '', tableRole: table?.getAttribute('role') || '', wrap: wrap ? { attrs: Array.from(wrap.attributes).map((a) => a.name), tabindex: wrap.getAttribute('tabindex'), role: wrap.getAttribute('role'), aria: wrap.getAttribute('aria-label') || '', focusable: wrap.tabIndex === 0, hasScrollCopy: /可滚动查看/.test(wrap.outerHTML), rect: rectOf(wrap), fits: (() => { const wr = wrap.getBoundingClientRect(); return wr.left >= -1 && wr.right <= innerWidth + 1 && wr.width > 0; })() } : null },
      rootTech,
      links: root.querySelectorAll('a').length, hrefs: root.querySelectorAll('[href]').length, scripts: root.querySelectorAll('script').length,
      rect: rectOf(root), fits: r.left >= -1 && r.right <= innerWidth + 1 && r.width > 0,
      overflowDoc: document.documentElement.scrollWidth - innerWidth, overflowBody: document.body.scrollWidth - innerWidth,
      modalOverflowX: (() => { const m = document.querySelector('#exportModal .modal'); return m ? m.scrollWidth - m.clientWidth : 0; })(),
      activeId: document.activeElement?.id || ''
    };
  })()`;

  const abnormalSpecs = [
    { name: 'empty', csv: '   \n', expectError: '请先粘贴本地 CSV（第一行表头，逗号或分号分隔）。' },
    { name: 'headerOnly', csv: 'id,score,hours\n', expectError: 'CSV 没有可解析的数据行或表头；请检查格式。' },
    { name: 'duplicate', csv: 'a,a\n1,2\n', expectError: 'CSV 解析失败：CSV 列名重复：a' },
    { name: 'mismatch', csv: 'a,b\n1,2,3\n', expectError: 'CSV 解析失败：第 2 行（数据第 1 行）列数不一致：期望 2，收到 3' },
    { name: 'noNumeric', csv: 'name,city\nAlice,Beijing\nBob,Shanghai\n', expectStatusSub: '未检测到', charts: 1, noMeans: true },
    { name: 'singleRow', csv: 'x,y\n5,10\n', expectStatusSub: '有效样本不足', charts: 2, noMeans: false },
    { name: 'allMissing', csv: 'x,y\n,\n,\n', expectStatusSub: '未检测到', charts: 1, noMeans: true }
  ];

  const downloadFile = async (dir, name, timeout = 8000) => {
    const p = join(dir, name);
    const t = Date.now();
    while (!existsSync(p) && Date.now() - t < timeout) await sleep(50);
    if (!existsSync(p)) throw new Error('下载超时：' + name);
    await sleep(120);
    return readFileSync(p, 'utf8');
  };

  for (const c of cases) {
    if (process.env.T19C_ONLY && !c.id.includes(process.env.T19C_ONLY)) continue;
    requests = []; consoleErrors = []; pageErrors = []; logErrors = [];
    const dlDir = join(downloadRoot, c.id.replace(/[^0-9a-zA-Z@x%]+/g, '_')); mkdirSync(dlDir, { recursive: true });
    try { await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir, eventsEnabled: true }); } catch { /* ignore */ }
    await send('Emulation.setDeviceMetricsOverride', { width: c.cssW, height: c.cssH, deviceScaleFactor: c.zoom, mobile: false });
    await sleep(40);
    await send('Page.navigate', { url: pathToFileURL(args.html).href });
    await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '页面初始化');
    await sleep(100);
    const res = { id: c.id, base: [c.baseW, c.baseH], zoom: c.zoom, cssViewport: [c.cssW, c.cssH], flags: {}, details: {} };
    try {
      // ---------- idle 静态扫描 ----------
      const idle = await evaluate(`(() => {
        const links = Array.from(document.querySelectorAll('a[href],link[href],script[src],img[src],iframe,object,embed')).map((el) => el.getAttribute('href') || el.getAttribute('src') || '').filter((v) => /^(https?:)?\\/\\//i.test(v));
        return { links, overflow: document.documentElement.scrollWidth - innerWidth, bodyOverflow: document.body.scrollWidth - innerWidth, quickEntry: !!document.getElementById('btnQuickProfile'), demoEntry: !!document.getElementById('btnLoadDemo') };
      })()`);
      res.details.idle = idle;

      // ---------- T-19A：键盘启动内置演示 → 闸门 → 导出弹窗 ----------
      let reachedDemo = false; let tabCount = 0;
      await evaluate('document.body.focus()');
      for (let i = 0; i < 80; i++) {
        await press('Tab', 'Tab', 9);
        tabCount++;
        const cur = await evaluate("({ id: document.activeElement?.id || '', load: !!document.activeElement?.hasAttribute?.('data-load-demo'), quick: !!document.activeElement?.hasAttribute?.('data-quick-profile'), focusVisible: document.activeElement?.matches?.(':focus-visible') || false })");
        if (cur.load || cur.id === 'btnLoadDemo') { reachedDemo = true; break; }
      }
      await press('Enter', 'Enter', 13, '\r');
      await waitFor("document.getElementById('statusChip').textContent.includes('等你拍板')", '运行到 HUMAN_GATE');
      await sleep(160);
      const acceptSeq = [];
      for (let i = 0; i < 3; i++) {
        const target = await evaluate(`(() => { const b = document.querySelector('#gateCard .f-actions [data-gate-action="accept"]'); if (!b) return null; b.focus(); return { finding: b.getAttribute('data-finding'), active: document.activeElement === b }; })()`);
        if (!target) throw new Error('找不到 accept 按钮');
        await press('Enter', 'Enter', 13, '\r');
        await waitFor(`!document.querySelector('#gateCard .f-actions [data-gate-action="accept"][data-finding="${target.finding}"]') || document.querySelector('#gateCard [data-decision-for="${target.finding}"]')?.getAttribute('data-decision-status') === 'resolved'`, '接受 ' + target.finding);
        await sleep(120);
        acceptSeq.push({ finding: target.finding, active: await evaluate("({ dataExport: document.activeElement?.getAttribute?.('data-export') || '', inFinalize: !!document.activeElement?.closest?.('#finalizeCard') })") });
      }
      await waitFor("Boolean(document.getElementById('finalizeCard'))", '定稿卡出现');
      await sleep(120);
      const readyFocus = await evaluate("({ dataExport: document.activeElement?.getAttribute?.('data-export') || '', inFinalize: !!document.activeElement?.closest?.('#finalizeCard') })");
      await press('Enter', 'Enter', 13, '\r');
      await waitFor("!document.getElementById('exportModal').hidden", '导出弹窗打开');
      await sleep(140);
      const modalPreview = await evaluate(previewCaptureExpr('#exportModal .dossier-preview'));
      const previewAx = {
        section: await axFor('#exportModal .dossier-preview'),
        chartGroup: await axFor('#exportModal .dossier-chart'),
        chartSvg: await axFor('#exportModal .dossier-chart svg'),
        chartScroll: await axFor('#exportModal .dossier-chart-scroll'),
        tableWrap: await axFor('#exportModal .dossier-table-wrap'),
        table: await axFor('#exportModal .dossier-sources-table'),
        toggle: await axFor('#btnTogglePreview'),
        downloadMd: await axFor('#exportModal [data-download="research-dossier.md"]'),
        close: await axFor('#btnCloseModal')
      };
      const modalContrast = await evaluate(`(${contrastScanFn.toString()})()`);

      // 键盘 Tab 经过预览滚动区到折叠开关与下载按钮，焦点不逃出弹窗
      const modalTabSeq = [];
      await evaluate("document.getElementById('btnCloseModal').focus()");
      for (let i = 0; i < 28; i++) {
        await press('Tab', 'Tab', 9);
        await sleep(40);
        const info = await evaluate("(() => { const el = document.activeElement; const r = el?.getBoundingClientRect ? el.getBoundingClientRect() : null; return { id: el?.id || '', cls: typeof el?.className === 'string' ? el.className : '', dl: el?.getAttribute?.('data-download') || '', inside: !!el?.closest?.('#exportModal'), visible: !!r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth, fullInView: !!r && r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, focusVisible: el?.matches?.(':focus-visible') || false }; })()");
        modalTabSeq.push(info);
        if (info.dl === 'research-dossier.md') break;
      }
      const reachedMdTab = modalTabSeq.some((x) => x.dl === 'research-dossier.md');
      const reachedPreviewWrapper = modalTabSeq.some((x) => /dossier-chart-scroll/.test(x.cls));
      const modalTableWrapTabbed = modalTabSeq.some((x) => /dossier-table-wrap/.test(x.cls));
      if (!reachedMdTab) await evaluate("document.querySelector('#exportModal [data-download=\"research-dossier.md\"]').focus()");

      // 下载真实导出的 bundle / dossier，独立对照
      for (const name of ['run-bundle.json', 'research-dossier.md']) {
        await click(`#exportModal [data-download="${name}"]`);
        await sleep(60);
      }
      const dlBundleText = await downloadFile(dlDir, 'run-bundle.json');
      const dlMdText = await downloadFile(dlDir, 'research-dossier.md');
      const bundle = JSON.parse(dlBundleText);
      const expectedCharts = Array.isArray(bundle.charts) ? bundle.charts : [];
      const svgCompare = await evaluate(`(() => {
        const expected = ${JSON.stringify(expectedCharts.map((ch) => ch.svg || ''))};
        const actual = Array.from(document.querySelectorAll('#exportModal .dossier-preview .dossier-chart svg')).map((s) => s.outerHTML);
        const norm = expected.map((s) => { const d = document.createElement('div'); d.innerHTML = s; return d.firstElementChild ? d.firstElementChild.outerHTML : ''; });
        return { count: actual.length, expectedCount: norm.length, equal: actual.length === norm.length && actual.every((a, i) => a === norm[i]) };
      })()`);
      res.details.modalPreview = { flags: { charts: modalPreview.charts?.length, items: modalPreview.items?.length, rows: modalPreview.sources?.rows?.length, svgEqual: svgCompare }, ax: previewAx };

      // 独立校验 bundle 真值：摘要与图表来自下载 bundle
      const sumCount = (list, key, val) => (Array.isArray(list) ? list : []).filter((x) => x && x[key] === val).length;
      const vs = bundle.verificationSummary || {};
      const expectedCounts = {
        evidenceCount: bundle.evidence?.length,
        claimCount: bundle.claims?.length,
        findingsTotal: bundle.findings?.length,
        decisionsCount: bundle.decisions?.length,
        overridden: sumCount(bundle.findings, 'status', 'overridden'),
        resolved: sumCount(bundle.findings, 'status', 'resolved'),
        open: sumCount(bundle.findings, 'status', 'open'),
        acceptFix: sumCount(bundle.decisions, 'action', 'accept_fix'),
        edit: sumCount(bundle.decisions, 'action', 'edit'),
        override: sumCount(bundle.decisions, 'action', 'override')
      };
      const bundleSummaryOk = vs.evidenceCount === expectedCounts.evidenceCount && vs.claimCount === expectedCounts.claimCount &&
        vs.findings?.total === expectedCounts.findingsTotal && vs.decisionsCount === expectedCounts.decisionsCount &&
        vs.findings?.overridden === expectedCounts.overridden && vs.findings?.resolved === expectedCounts.resolved && vs.findings?.open === expectedCounts.open &&
        vs.decisionsByAction?.accept_fix === expectedCounts.acceptFix && vs.decisionsByAction?.edit === expectedCounts.edit && vs.decisionsByAction?.override === expectedCounts.override &&
        vs.replay?.status === 'consistent' && vs.verificationLevel === 'L0–L2' && vs.l3l4 === 'not_done';
      const itemText = (modalPreview.items || []).map((it) => `${it.k}|${it.v}|${it.sub}`).join('\n');
      const T19_ZH = {
        cat: { real_public: '真实公开', demo_corpus: '演示语料', synthetic: '合成数据', model_generated: '模型生成', user_provided: '用户提供' },
        claim: { supported: '有依据', weak: '证据较弱', needs_evidence: '需补证据', unsupported: '无依据', contradicted: '与证据矛盾', not_checked: '未核验' },
        action: { accept_fix: '接受修改', edit: '手动改写', override: '写理由覆盖', request_more: '要求补充' },
        check: { session: '运行日志', claims: '主张核验', provenance: '来源溯源', analysis: '分析复算' },
        status: { pass: '通过', fail: '失败', unknown: '未知' },
        sev: { blocker: '阻断项', major: '重要项', minor: '提示项' }
      };
      const countsZh = (map, zh) => Object.entries(map || {}).map(([k, v]) => `${zh[k] || k} ${v}`).join(' · ');
      const sumItem = (k) => modalPreview.items?.find((it) => it.k === k) || {};
      const summaryPreviewOk = modalPreview.items?.length === 6 &&
        sumItem('证据数').v === String(vs.evidenceCount) && sumItem('证据数').sub === countsZh(vs.evidenceByCategory, T19_ZH.cat) &&
        sumItem('主张数').v === String(vs.claimCount) && sumItem('主张数').sub === countsZh(vs.claimVerification, T19_ZH.claim) &&
        sumItem('审稿发现').v === `共 ${vs.findings?.total} 条（待处理 ${vs.findings?.open} · 已解决 ${vs.findings?.resolved} · 已写理由覆盖 ${vs.findings?.overridden}）` &&
        sumItem('审稿发现').sub === countsZh(vs.findings?.bySeverity, T19_ZH.sev) &&
        sumItem('人工决定').v === String(vs.decisionsCount) && sumItem('人工决定').sub === countsZh(vs.decisionsByAction, T19_ZH.action) &&
        sumItem('校验状态').v === '见下方明细' &&
        Object.entries(vs.checks || {}).every(([k, v]) => sumItem('校验状态').sub.includes(`${T19_ZH.check[k] || k}：${T19_ZH.status[v] || v}`)) &&
        (sumItem('回放状态').v || '').includes(vs.replayStatusLabel || vs.replayStatus || '') &&
        sumItem('回放状态').sub.includes('同环境') &&
        sumItem('回放状态').sub.includes(`产物 ${vs.replay?.comparedArtifacts}`) && sumItem('回放状态').sub.includes(`事件 ${vs.replay?.comparedEvents}`) &&
        modalPreview.headings?.some((h) => h.includes(vs.verificationLevel)) &&
        !modalPreview.lead?.includes('charts / verificationSummary / evidenceSources') &&
        modalPreview.lead?.includes('内部字段与原始枚举收在折叠技术详情中');
      const chartPreviewOk = modalPreview.charts?.length === expectedCharts.length && expectedCharts.length === 2 &&
        modalPreview.charts.every((ch, i) => {
          const e = expectedCharts[i];
          return ch.role === 'group' && ch.aria.startsWith(`图表：${e.title}`) &&
            ch.svgRole === 'img' && (ch.svgAria || '').length > 0 &&
            ch.svgHasTitle && ch.svgHasDesc && ch.svgText.includes(e.title) && ch.svgText.includes(`n = ${e.sampleSize ?? e.n}`) &&
            ch.scroll && ch.scroll.tabindex === '0' && ch.scroll.role === 'region' && /可横向滚动查看/.test(ch.scroll.aria || '') && ch.scroll.focusable && ch.scroll.fits &&
            ch.tech && ch.tech.open === false && /图表技术详情/.test(ch.tech.summary) &&
            ch.tech.text.includes(`原始类别 ${e.dataCategory || e.category || ''}`) &&
            ch.tech.text.includes(`来源 ${e.source || ''}`) && ch.tech.text.includes(`许可 ${e.license || ''}`);
        }) && svgCompare.count === 2 && svgCompare.equal;
      const expectedRows = (Array.isArray(bundle.evidenceSources) ? bundle.evidenceSources : []).map((s) => {
        const cat = localizeVisible(s.categoryLabel || s.category);
        const idTitle = localizeVisible(s.title ? `${s.id} · ${s.title}` : String(s.id));
        const origin = localizeVisible([s.source, s.license].filter((x) => x != null && x !== '').join(' · '));
        return [idTitle, cat, localizeVisible(s.quote), localizeVisible(s.sourceLocator), s.sourceHash, origin, localizeVisible(s.limitations)].map((x) => String(x == null ? '' : x));
      });
      const sourcesPreviewOk = modalPreview.sources?.count === expectedRows.length && expectedRows.length === 5 &&
        modalPreview.sources.rows.every((row, i) => row.length === 7 && expectedRows[i].every((v, j) => row[j] === v)) &&
        modalPreview.sources.labels.join('|') === '证据|类别|引文|原文定位|哈希|来源 / 许可|局限' &&
        modalPreview.sources.headers.length === 7 && modalPreview.sources.headers.every((h) => h.scope === 'col') &&
        modalPreview.sources.tableAria === '证据来源表' &&
        modalPreview.sources.wrap && modalPreview.sources.wrap.tabindex === null && modalPreview.sources.wrap.role === null &&
        modalPreview.sources.wrap.aria === '' && modalPreview.sources.wrap.focusable === false &&
        modalPreview.sources.wrap.hasScrollCopy === false && modalPreview.sources.wrap.attrs.every((a) => a === 'class') &&
        modalPreview.sources.wrap.fits;
      const visibleHits = T19_FORBIDDEN_VISIBLE.filter((tok) => modalPreview.visibleText.includes(tok));
      const rootTech = modalPreview.rootTech?.[0];
      const noVisibleEnums = visibleHits.length === 0 &&
        ['真实公开', '演示语料', '接受修改', '手动改写', '写理由覆盖', '运行日志', '主张核验', '来源溯源', '分析复算', '通过', '未做', '回放一致', '待处理', '已解决', '已写理由覆盖'].every((lbl) => modalPreview.visibleText.includes(lbl));
      const techPreservesRaw = rootTech && rootTech.open === false && /技术详情/.test(rootTech.summary) &&
        rootTech.text.includes('accept_fix') && rootTech.text.includes('needs_evidence') && rootTech.text.includes('real_public');
      const mdSections = {
        sec10: dlMdText.slice(dlMdText.indexOf('## 10. 数据图表'), dlMdText.indexOf('## 11. 验证摘要')),
        sec11: dlMdText.slice(dlMdText.indexOf('## 11. 验证摘要'), dlMdText.indexOf('## 12. 证据来源表')),
        sec12: dlMdText.slice(dlMdText.indexOf('## 12. 证据来源表'))
      };
      const exportOldHits = ['人工改写', '采纳修改', '人工覆盖（不算系统通过）', '人工覆盖不等同于系统通过', '覆盖不算系统通过', '不伪装成系统通过', '带理由忽略', '带理由覆盖', '已接受建议修改', '已人工覆盖'].filter((t) => dlMdText.includes(t));
      if (dlMdText.includes('≠')) exportOldHits.push('≠');
      const exportConsistentOk = expectedCharts.every((ch) => mdSections.sec10.includes(ch.svg) && mdSections.sec10.includes('### ' + ch.title)) &&
        dlMdText.includes('样本量 n = 395') && dlMdText.includes('CC-BY-4.0') &&
        mdSections.sec11.includes(`证据数：${vs.evidenceCount}`) && mdSections.sec11.includes(`主张数：${vs.claimCount}`) &&
        mdSections.sec11.includes(`审稿发现：共 ${vs.findings?.total} 条`) &&
        mdSections.sec11.includes(`人工决定：${vs.decisionsCount} 条`) &&
        mdSections.sec11.includes('L0–L2') && mdSections.sec11.includes('consistent') &&
        (bundle.evidenceSources || []).every((s) => mdSections.sec12.includes(s.id) && mdSections.sec12.includes(s.sourceLocator) && mdSections.sec12.includes(s.sourceHash) && mdSections.sec12.includes(s.quote.slice(0, 24))) &&
        !/<script|https?:\/\/[^\s]*(?:\.js|\.css)/i.test(dlMdText) &&
        dlMdText.includes('人工覆盖，不算系统通过（标记为 overridden，不记为已处理）') && dlMdText.includes('overridden') &&
        dlMdText.includes('手动改写文本') && !dlMdText.includes('人工改写文本') && exportOldHits.length === 0;
      const previewAxOk = previewAx.section && previewAx.section.role === 'region' && previewAx.section.name === '研究档案预览' && !previewAx.section.ignored &&
        previewAx.chartGroup && previewAx.chartGroup.role === 'group' && /^图表：/.test(previewAx.chartGroup.name) &&
        previewAx.chartSvg && ['img', 'image'].includes(previewAx.chartSvg.role) && previewAx.chartSvg.name.length > 0 &&
        previewAx.chartScroll && previewAx.chartScroll.role === 'region' && /可横向滚动查看/.test(previewAx.chartScroll.name) &&
        (!previewAx.tableWrap || (previewAx.tableWrap.role !== 'region' && !/证据来源表/.test(previewAx.tableWrap.name || ''))) &&
        previewAx.table && previewAx.table.role === 'table' && previewAx.table.name === '证据来源表' &&
        previewAx.toggle && previewAx.toggle.role === 'button' && /Markdown 原文预览/.test(previewAx.toggle.name) &&
        previewAx.downloadMd && previewAx.downloadMd.role === 'button' && /导出 Markdown/.test(previewAx.downloadMd.name) &&
        previewAx.close && previewAx.close.role === 'button' && /关闭导出清单/.test(previewAx.close.name);
      const modalStructureOk = modalPreview.missing === false && modalPreview.sectionTag === 'SECTION' &&
        modalPreview.sectionAria === '研究档案预览' && modalPreview.links === 0 && modalPreview.hrefs === 0 && modalPreview.scripts === 0 &&
        modalPreview.fits && modalPreview.overflowDoc <= 0 && modalPreview.overflowBody <= 0 && modalPreview.modalOverflowX <= 0 &&
        noVisibleEnums && techPreservesRaw;

      // Esc 关闭导出弹窗，焦点回定稿导出按钮
      await press('Escape', 'Escape', 27);
      await waitFor("document.getElementById('exportModal').hidden", 'Esc 关闭导出弹窗');
      await sleep(80);
      const afterEsc = await evaluate("({ hidden: document.getElementById('exportModal').hidden, dataExport: document.activeElement?.getAttribute?.('data-export') || '', inFinalize: !!document.activeElement?.closest?.('#finalizeCard') })");

      // ---------- T-19A：工作台档案预览与导出弹窗一致 ----------
      await click('#btnWbToggle');
      await waitFor("getComputedStyle(document.getElementById('workbench')).display !== 'none'", '工作台打开');
      await click('#wbtab-artifacts');
      await waitFor("Boolean(document.querySelector('#wbPanel [data-artifact=\"dossier\"]:not([disabled])'))", '工作台档案入口');
      await click('#wbPanel [data-artifact="dossier"]');
      await waitFor("Boolean(document.querySelector('#workbench .artifact-detail .dossier-preview'))", '工作台档案预览');
      await sleep(120);
      const wbPreview = await evaluate(previewCaptureExpr('#workbench .artifact-detail .dossier-preview'));
      const wbAx = {
        section: await axFor('#workbench .artifact-detail .dossier-preview'),
        chartGroup: await axFor('#workbench .dossier-chart'),
        chartSvg: await axFor('#workbench .dossier-chart svg'),
        tableWrap: await axFor('#workbench .dossier-table-wrap'),
        table: await axFor('#workbench .dossier-sources-table')
      };
      const wbContrast = await evaluate(`(${contrastScanFn.toString()})()`);
      const wbLayout = await evaluate("(() => { const p = document.getElementById('wbPanel'); return { scrollW: p.scrollWidth, clientW: p.clientWidth, overflowDoc: document.documentElement.scrollWidth - innerWidth, overflowBody: document.body.scrollWidth - innerWidth }; })()");
      // 工作台键盘：聚焦档案行后真实 Tab，能到达预览滚动区且焦点不逃出工作台/抽屉
      await evaluate('document.querySelector(\'#wbPanel [data-artifact="dossier"]\').focus()');
      const wbTabSeq = [];
      for (let i = 0; i < 26; i++) {
        await press('Tab', 'Tab', 9);
        const info = await evaluate("(() => { const el = document.activeElement; const r = el?.getBoundingClientRect ? el.getBoundingClientRect() : null; return { id: el?.id || '', cls: typeof el?.className === 'string' ? el.className : '', inside: !!el?.closest?.('#workbench'), visible: !!r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth, focusVisible: el?.matches?.(':focus-visible') || false }; })()");
        wbTabSeq.push(info);
        if (/dossier-chart-scroll|dossier-table-wrap/.test(info.cls)) break;
      }
      const wbReachedPreview = wbTabSeq.some((x) => /dossier-chart-scroll/.test(x.cls) && x.inside && x.visible && x.focusVisible);
      const wbTableWrapTabbed = wbTabSeq.some((x) => /dossier-table-wrap/.test(x.cls));
      const wbTabInside = wbTabSeq.every((x) => x.inside || x.id === 'btnWbClose' || x.id === 'btnWbToggle');
      // 关闭工作台
      await click('#btnWbClose');
      await sleep(120);
      if (await evaluate("document.getElementById('workbench').classList.contains('open') || getComputedStyle(document.getElementById('workbench')).display !== 'none'")) {
        await press('Escape', 'Escape', 27); await sleep(120);
      }

      const chartCompareKey = (c) => ({ role: c.role, aria: c.aria, svgOuter: c.svgOuter, svgText: c.svgText, scrollAria: c.scroll?.aria, techOpen: c.tech?.open, techText: c.tech?.text });
      const previewConsistent = (a, b) => !a.missing && !b.missing &&
        a.visibleText === b.visibleText &&
        JSON.stringify(a.headings) === JSON.stringify(b.headings) &&
        JSON.stringify(a.items) === JSON.stringify(b.items) &&
        JSON.stringify(a.charts.map(chartCompareKey)) === JSON.stringify(b.charts.map(chartCompareKey)) &&
        JSON.stringify(a.sources.rows) === JSON.stringify(b.sources.rows) &&
        JSON.stringify(a.sources.wrap ? { attrs: a.sources.wrap.attrs, tabindex: a.sources.wrap.tabindex, role: a.sources.wrap.role, aria: a.sources.wrap.aria, focusable: a.sources.wrap.focusable, hasScrollCopy: a.sources.wrap.hasScrollCopy } : null) ===
          JSON.stringify(b.sources.wrap ? { attrs: b.sources.wrap.attrs, tabindex: b.sources.wrap.tabindex, role: b.sources.wrap.role, aria: b.sources.wrap.aria, focusable: b.sources.wrap.focusable, hasScrollCopy: b.sources.wrap.hasScrollCopy } : null) &&
        JSON.stringify(a.rootTech) === JSON.stringify(b.rootTech);
      const wbTruthOk = wbPreview.missing === false && wbPreview.sectionAria === '研究档案预览' &&
        wbPreview.links === 0 && wbPreview.hrefs === 0 && wbPreview.scripts === 0 &&
        wbPreview.charts.length === expectedCharts.length &&
        wbPreview.sources.count === expectedRows.length &&
        wbPreview.sources.rows.every((row, i) => JSON.stringify(row) === JSON.stringify(expectedRows[i])) &&
        wbPreview.sources.wrap && wbPreview.sources.wrap.tabindex === null && wbPreview.sources.wrap.role === null &&
        wbPreview.sources.wrap.aria === '' && wbPreview.sources.wrap.focusable === false &&
        wbPreview.sources.wrap.hasScrollCopy === false && wbPreview.sources.wrap.attrs.every((a) => a === 'class') &&
        JSON.stringify(wbPreview.items) === JSON.stringify(modalPreview.items) &&
        T19_FORBIDDEN_VISIBLE.every((tok) => !wbPreview.visibleText.includes(tok)) &&
        wbPreview.fits && wbPreview.overflowDoc <= 0 && wbPreview.overflowBody <= 0 &&
        wbLayout.scrollW <= wbLayout.clientW + 1 && wbLayout.overflowDoc <= 0 && wbLayout.overflowBody <= 0 &&
        wbAx.section && wbAx.section.role === 'region' && wbAx.section.name === '研究档案预览' &&
        wbAx.chartGroup && wbAx.chartGroup.role === 'group' && /^图表：/.test(wbAx.chartGroup.name) &&
        wbAx.chartSvg && ['img', 'image'].includes(wbAx.chartSvg.role) && wbAx.chartSvg.name.length > 0 &&
        (!wbAx.tableWrap || (wbAx.tableWrap.role !== 'region' && !/证据来源表/.test(wbAx.tableWrap.name || ''))) &&
        wbAx.table && wbAx.table.role === 'table' && wbAx.table.name === '证据来源表';
      const storagePhase1 = await evaluate("({ writes: Array.isArray(window.__storageWrites) ? window.__storageWrites.slice() : [], keys: Object.keys(localStorage).length + Object.keys(sessionStorage).length, cookie: document.cookie, netCalls: Array.isArray(window.__netCalls) ? window.__netCalls.slice() : [] })");

      // ---------- T-19B：真实 CSV 快速画像（重新加载到空态） ----------
      await send('Page.navigate', { url: pathToFileURL(args.html).href });
      await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", 'T-19B 页面初始化');
      await sleep(100);
      // 真实 Tab 到达快速画像入口并 Enter 打开
      let reachedQuick = false;
      await evaluate('document.body.focus()');
      for (let i = 0; i < 80; i++) {
        await press('Tab', 'Tab', 9);
        const cur = await evaluate("({ id: document.activeElement?.id || '', quick: !!document.activeElement?.hasAttribute?.('data-quick-profile') })");
        if (cur.quick || cur.id === 'btnQuickProfile') { reachedQuick = true; break; }
      }
      await press('Enter', 'Enter', 13, '\r');
      await waitFor("!document.getElementById('newModal').hidden", 'T-19B 快速画像弹窗打开');
      await sleep(120);
      const quickOpenAx = { close: await axFor('#btnCloseNew'), csv: await axFor('#newCsv'), submit: await axFor('#newSubmit') };
      const setCsv = async (csv, question = '学习时间与成绩') => {
        await evaluate(`(() => { const c = document.getElementById('newCsv'); const q = document.getElementById('newQuestion'); if (!c) throw new Error('no csv'); c.focus(); c.value = ${JSON.stringify(csv)}; c.dispatchEvent(new Event('input', { bubbles: true })); if (q) { q.value = ${JSON.stringify(question)}; q.dispatchEvent(new Event('input', { bubbles: true })); } })()`);
        await click('#newSubmit');
      };
      // 1) 真实 UCI CSV
      await setCsv(realCsv, '学习时间与成绩');
      await waitFor("Boolean(document.querySelector('#localResult .quick-profile-extras'))", 'T-19B 真实 CSV 结果');
      await sleep(140);
      const quickCapExpr = `(() => {
        const r = document.getElementById('localResult'); const extras = r?.querySelector('.quick-profile-extras');
        if (!extras) return { missing: true };
        const modal = document.querySelector('#newModal .modal');
        const extrasClone = extras.cloneNode(true); extrasClone.querySelectorAll('.tech-details').forEach((d) => d.remove());
        const visibleText = (extrasClone.innerText || extrasClone.textContent || '').replace(/\\s+/g, ' ').trim();
        const localClone = r.cloneNode(true); localClone.querySelectorAll('.tech-details').forEach((d) => d.remove());
        const localVisibleText = (localClone.innerText || localClone.textContent || '').replace(/\\s+/g, ' ').trim();
        const charts = Array.from(extras.querySelectorAll('.dossier-chart')).map((fig) => {
          const svg = fig.querySelector('svg'); const scroll = fig.querySelector('.dossier-chart-scroll'); const tech = fig.querySelector('.tech-details');
          return { role: fig.getAttribute('role'), aria: fig.getAttribute('aria-label') || '',
            hasFigcaption: !!fig.querySelector('figcaption'),
            svgOuter: svg ? svg.outerHTML : '', svgText: svg ? svg.textContent.replace(/\\s+/g, ' ').trim() : '',
            svgRole: svg?.getAttribute('role') || '', svgAria: svg?.getAttribute('aria-label') || '',
            scroll: scroll ? { tabindex: scroll.getAttribute('tabindex'), role: scroll.getAttribute('role'), aria: scroll.getAttribute('aria-label') || '', fits: (() => { const q = scroll.getBoundingClientRect(); return q.left >= -1 && q.right <= innerWidth + 1 && q.width > 0; })(), scrollW: scroll.scrollWidth, clientW: scroll.clientWidth } : null,
            tech: tech ? { open: tech.open, summary: tech.querySelector('summary')?.textContent.trim() || '', text: tech.textContent.replace(/\\s+/g, ' ').trim() } : null };
        });
        const items = Array.from(extras.querySelectorAll('.dp-grid .dp-item')).map((it) => ({ k: it.querySelector('.dp-k')?.textContent.trim() || '', v: it.querySelector('.dp-v')?.textContent.trim() || '' }));
        const btn = extras.querySelector('[data-profile-download]');
        const br = btn ? btn.getBoundingClientRect() : null;
        const statWraps = Array.from(r.querySelectorAll('.stat-table-wrap')).map((w) => ({ tabindex: w.getAttribute('tabindex'), role: w.getAttribute('role') || '', aria: w.getAttribute('aria-label') || '', overflowX: getComputedStyle(w).overflowX, focusable: w.tabIndex === 0, fits: (() => { const q = w.getBoundingClientRect(); return q.width > 0 && q.left >= -1 && q.right <= innerWidth + 1; })(), scrollW: w.scrollWidth, clientW: w.clientWidth }));
        const statTables = Array.from(r.querySelectorAll('.stat-table')).map((t) => ({ aria: t.getAttribute('aria-label') || '', rows: t.querySelectorAll('tbody tr').length, headers: Array.from(t.querySelectorAll('thead th')).map((th) => th.textContent.trim()) }));
        return { missing: false, extrasAria: extras.getAttribute('aria-label'), status: extras.querySelector('.qp-status')?.textContent.trim() || '',
          statusRole: extras.querySelector('.qp-status')?.getAttribute('role') || '',
          items, charts, visibleText, localVisibleText, statWraps, statTables,
          btn: btn ? { text: btn.textContent.trim(), aria: btn.getAttribute('aria-label') || '', file: btn.getAttribute('data-profile-download') || '', visible: !!br && br.width > 0 && br.height > 0 && br.left >= -1 && br.right <= innerWidth + 1 } : null,
          localText: r.innerText,
          localHtml: r.innerHTML,
          links: extras.querySelectorAll('a').length, hrefs: extras.querySelectorAll('[href]').length, scripts: extras.querySelectorAll('script').length, imgs: extras.querySelectorAll('img').length,
          overflowDoc: document.documentElement.scrollWidth - innerWidth, overflowBody: document.body.scrollWidth - innerWidth,
          modalOverflowX: modal ? modal.scrollWidth - modal.clientWidth : 0,
          clippedOverflow: Array.from(r.querySelectorAll('*')).filter((el) => {
            if (!(el instanceof HTMLElement)) return false;
            if (el.clientWidth <= 0 || el.scrollWidth <= el.clientWidth + 1) return false;
            const st = getComputedStyle(el);
            if (st.overflowX !== 'visible') return false;
            let p = el.parentElement;
            while (p) {
              const ps = getComputedStyle(p);
              if (ps.overflowX === 'auto' || ps.overflowX === 'scroll') return false;
              if (ps.overflowX === 'hidden' || ps.overflowX === 'clip') {
                const er = el.getBoundingClientRect(); const pr = p.getBoundingClientRect();
                const bl = parseFloat(ps.borderLeftWidth) || 0; const brd = parseFloat(ps.borderRightWidth) || 0;
                return er.right > pr.right - brd + 1 || er.left < pr.left + bl - 1;
              }
              p = p.parentElement;
            }
            const er = el.getBoundingClientRect();
            return er.right > innerWidth + 1 || er.left < -1;
          }).map((el) => ({ tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', over: el.scrollWidth - el.clientWidth, text: (el.textContent || '').trim().slice(0, 30) })).slice(0, 8),
          gridGeom: (() => {
            const g = extras.querySelector('.dp-grid'); if (!g) return null;
            const gr = g.getBoundingClientRect(); const lr = r.getBoundingClientRect(); const lrs = getComputedStyle(r);
            const lrPadR = parseFloat(lrs.paddingRight) || 0; const lrBorderR = parseFloat(lrs.borderRightWidth) || 0;
            const mr = modal ? modal.getBoundingClientRect() : null;
            return { gridRight: Math.round(gr.right), localContentRight: Math.round(lr.right - lrPadR - lrBorderR), localRight: Math.round(lr.right), modalRight: mr ? Math.round(mr.right) : null, fitsLocalBox: gr.right <= lr.right + 1, fitsModal: !mr || gr.right <= mr.right + 1 };
          })(),
          chartFits: charts.every((c) => { const f = document.querySelector('#localResult .dossier-chart'); return !f || (f.getBoundingClientRect().width > 0 && f.getBoundingClientRect().left >= -1 && f.getBoundingClientRect().right <= innerWidth + 1); })
        };
      })()`;
      const quick1 = await evaluate(quickCapExpr);
      const quickOverflowOffenders = quick1.modalOverflowX > 0 ? await evaluate("(() => { const m = document.querySelector('#newModal .modal'); const mr = m.getBoundingClientRect(); return Array.from(m.querySelectorAll('*')).map((el) => { const r = el.getBoundingClientRect(); return { tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', w: Math.round(r.width), left: Math.round(r.left), right: Math.round(r.right), sw: el.scrollWidth, cw: el.clientWidth, over: Math.round(r.right - mr.right) }; }).filter((x) => x.over > 0.5 || x.sw > x.cw + 1).sort((a, b) => b.over - a.over).slice(0, 12); })()") : [];
      const quickAx = {
        extras: await axFor('#localResult .quick-profile-extras'),
        status: await axFor('#localResult .qp-status'),
        summary: await axFor('#localResult .quick-profile-extras .dp-grid[aria-label="画像摘要"]'),
        charts: await axFor('#localResult .quick-profile-charts'),
        chartGroup: await axFor('#localResult .dossier-chart'),
        chartSvg: await axFor('#localResult .dossier-chart svg'),
        statWrapMean: await axFor('#localResult .stat-table-wrap[aria-label^="字段均值等价数据表"]'),
        statWrapCov: await axFor('#localResult .stat-table-wrap[aria-label^="字段覆盖等价数据表"]'),
        statWrapOverview: await axFor('#localResult .stat-table-wrap[aria-label^="字段概览表"]'),
        statWrapDesc: await axFor('#localResult .stat-table-wrap[aria-label^="描述统计表"]'),
        download: await axFor('#localResult [data-profile-download]')
      };
      const quickContrast = await evaluate(`(${contrastScanFn.toString()})()`);
      // 下载画像报告 1
      await click('#localResult [data-profile-download]');
      const report1 = await downloadFile(dlDir, 'quick-profile-report.md');
      try { rmSync(join(dlDir, 'quick-profile-report.md'), { force: true }); } catch { /* ignore */ }
      await sleep(80);
      // 再提交同一 CSV：第二次生成应与第一次完全一致（DOM extras / 报告逐字节）
      await click('#newSubmit');
      await waitFor("Boolean(document.querySelector('#localResult .quick-profile-extras'))", 'T-19B 第二次生成');
      await sleep(120);
      const quick2 = await evaluate(quickCapExpr);
      await click('#localResult [data-profile-download]');
      const report2 = await downloadFile(dlDir, 'quick-profile-report.md');
      try { rmSync(join(dlDir, 'quick-profile-report.md'), { force: true }); } catch { /* ignore */ }

      const quickCharts = Array.isArray(quick1.charts) ? quick1.charts : [];
      const expStatsVars = expReal.stats.map((s) => s.variable).join('、');
      const expCovVars = expReal.coverageSorted.slice(0, 12).map((x) => x.field).join('、');
      const meanChart = quickCharts.find((x) => (x.aria || '').includes(`数值字段均值（样本行 n = ${expReal.rowCount}）`));
      const covChart = quickCharts.find((x) => (x.aria || '').includes(`字段有效样本覆盖（n = ${expReal.rowCount} 行）`));
      const t19bVisibleForbidden = ['user_provided', 'real_public', 'demo_corpus', 'dataCategory', 'numeric', 'categorical'].filter((tok) => (quick1.visibleText || '').includes(tok));
      const t19bLocalVisibleForbidden = ['user_provided', 'real_public', 'demo_corpus', 'dataCategory'].filter((tok) => (quick1.localVisibleText || '').includes(tok));
      const t19bSvgForbidden = quickCharts.filter((ch) => /user_provided|real_public|demo_corpus|dataCategory/i.test(ch.svgOuter));
      // T-24B：快速画像下载区前移后，等价数据表（图表）先于字段概览表/描述统计表渲染；按 aria-label 定位，不弱化原有行数/表头断言。
      const stTable = (name) => (quick1.statTables || []).find((t) => t.aria === name);
      const meanTable = stTable('字段均值等价数据表');
      const covTable = stTable('字段覆盖等价数据表');
      const overviewTable = stTable('字段概览表');
      const descTable = stTable('描述统计表');
      const nq = quick1.missing ? {} : {
        status: quick1.status,
        summaryOk: quick1.items?.length === 5 &&
          quick1.items[0]?.v === String(expReal.summary.rowCount) && quick1.items[1]?.v === String(expReal.summary.columnCount) &&
          quick1.items[2]?.v === `${expReal.summary.numericColumnCount} / ${expReal.summary.categoricalColumnCount}` &&
          quick1.items[3]?.v === String(expReal.summary.missingTotal) &&
          quick1.items[4]?.v === `${expReal.summary.completeRows}/${expReal.summary.rowCount}` &&
          quick1.status.includes(`已从 ${expReal.rowCount} 行 × ${expReal.columnCount} 列计算画像：数值列 ${expReal.summary.numericColumnCount} 个，分类列 ${expReal.summary.categoricalColumnCount} 个，缺失合计 ${expReal.summary.missingTotal}，完整行 ${expReal.summary.completeRows}/${expReal.summary.rowCount}`),
        chartsOk: quickCharts.length === 2 && !!meanChart && !!covChart &&
          meanChart.aria === `图表：数值字段均值（样本行 n = ${expReal.rowCount}）（字段：${expStatsVars}）` &&
          meanChart.svgText.includes(`数值字段均值（样本行 n = ${expReal.rowCount}）`) &&
          meanChart.svgText.includes(`n = ${expReal.rowCount}`) &&
          expReal.stats.every((s) => meanChart.svgText.includes(`${s.variable}`) && meanChart.svgText.includes(`${fmt2(s.mean)} · n=${s.n} · 缺失 ${s.missing}`)) &&
          meanChart.tech && meanChart.tech.open === false && /图表技术详情/.test(meanChart.tech.summary) &&
          meanChart.tech.text.includes('原始类别 user_provided') && meanChart.tech.text.includes('来源 用户本地 CSV（用户提供）') &&
          covChart.aria === `图表：字段有效样本覆盖（n = ${expReal.rowCount} 行）（字段：${expCovVars}）` &&
          covChart.svgText.includes(`字段有效样本覆盖（n = ${expReal.rowCount} 行）`) &&
          covChart.svgText.includes(`n = ${expReal.rowCount} · 列数 ${expReal.columnCount}`) &&
          expReal.coverageSorted.slice(0, 12).every((row) => covChart.svgText.includes(row.field) && covChart.svgText.includes(`${row.valid}/${row.total} · 缺失 ${row.missing}`)) &&
          quickCharts.every((ch) => ch.role === 'group' && /^图表：/.test(ch.aria || '') && ch.svgRole === 'img' && ch.svgAria.length > 0 && ch.scroll && ch.scroll.tabindex === '0' && ch.scroll.role === 'region' && /可横向滚动查看/.test(ch.scroll.aria || '') && ch.scroll.fits && ch.tech && ch.tech.open === false && !/<script|https?:\/\/|href=|@font-face|@import|Math\.random|user_provided|dataCategory/i.test(ch.svgOuter)),
        f04Ok: expReal.stats.length === 16 && quick1.statTables?.length === 4 &&
          descTable?.rows === 16 && overviewTable?.rows === 33 && !!meanTable && !!covTable &&
          descTable?.headers.join('|') === '数值列|n|缺失|均值|中位数|样本标准差' &&
          meanChart?.svgText.includes('G3') && meanChart?.svgText.includes('absences') && meanChart?.svgText.includes('G1') &&
          expReal.stats.every((s) => quick1.localText.includes(s.variable)) &&
          report1.includes('| G3 | 395 | 0 | 10.42 |') && report1.includes('| absences | 395 | 0 |'),
        noEnumLeak: t19bVisibleForbidden.length === 0 && t19bLocalVisibleForbidden.length === 0 && t19bSvgForbidden.length === 0 &&
          quick1.visibleText.includes('用户提供') && quickCharts.every((ch) => ch.tech?.text.includes('原始类别 user_provided')) &&
          !report1.includes('user_provided') && !report1.includes('dataCategory') && !/user_provided|dataCategory/i.test(report1),
        reportOk: report1 === report2 && report1.includes('# 本地数据画像报告') &&
          report1.includes('> 用户材料（用户提供） · 浏览器内本地生成 · 0 模型调用') &&
          report1.includes(`- 数据规模：${expReal.rowCount} 行 × ${expReal.columnCount} 列`) &&
          report1.includes(`- 画像状态：画像正常 — 已从 ${expReal.rowCount} 行 × ${expReal.columnCount} 列计算画像`) &&
          report1.includes(`- 数值列：${expReal.summary.numericColumnCount} 个；分类列：${expReal.summary.categoricalColumnCount} 个；缺失合计：${expReal.summary.missingTotal}；完整行：${expReal.summary.completeRows}/${expReal.summary.rowCount}`) &&
          expReal.raw.every((col) => report1.includes(`| ${col.name} | ${col.type} | ${col.missingCount} | ${col.uniqueCount} | ${col.validCount} |`)) &&
          expReal.stats.every((s) => report1.includes(`| ${s.variable} | ${s.n} | ${s.missing} | ${fmt2(s.mean)} | ${fmt2(s.median)} | ${fmt2(s.stdev)} | ${fmt2(s.min)} | ${fmt2(s.max)} |`)) &&
          report1.includes('数据类别：用户提供') &&
          report1.includes('## 4. 确定性内联 SVG 图表') && report1.includes('## 5. 边界与限制') &&
          report1.includes('不构成证据链研究') && report1.includes('7 阶段') && !/localStorage|sessionStorage|fetch\(|XMLHttpRequest|https?:\/\//i.test(report1),
        domSame: JSON.stringify({ ...quick1, localHtml: undefined }) === JSON.stringify({ ...quick2, localHtml: undefined }) &&
          quick1.localHtml === quick2.localHtml && sha256(report1) === sha256(report2),
        layoutOk: quick1.links === 0 && quick1.hrefs === 0 && quick1.scripts === 0 && quick1.imgs === 0 &&
          quick1.overflowDoc <= 0 && quick1.overflowBody <= 0 && quick1.modalOverflowX <= 0 &&
          (quick1.clippedOverflow?.length || 0) === 0 &&
          quickCharts.every((ch) => ch.scroll && ch.scroll.fits) &&
          quick1.statWraps?.length === 4 &&
          quick1.statWraps.every((w) => w.tabindex === '0' && w.role === 'region' && /横向滚动/.test(w.aria) && w.overflowX === 'auto' && w.focusable && w.fits) &&
          /字段均值等价数据表/.test(quick1.statWraps[0]?.aria || '') && /字段覆盖等价数据表/.test(quick1.statWraps[1]?.aria || '') &&
          /字段概览表/.test(quick1.statWraps[2]?.aria || '') && /描述统计表/.test(quick1.statWraps[3]?.aria || '') &&
          (c.baseW !== 320 || quick1.statWraps[3].scrollW > quick1.statWraps[3].clientW) &&
          quick1.btn && quick1.btn.visible && quick1.btn.file === 'quick-profile-report.md' && /导出画像报告/.test(quick1.btn.aria),
        axOk: quickAx.status && quickAx.status.role === 'status' && quick1.status.includes('画像状态') &&
          quickAx.summary && quickAx.summary.role === 'group' && quickAx.summary.name === '画像摘要' &&
          quickAx.charts && quickAx.charts.role === 'group' && quickAx.charts.name === '画像图表' &&
          quickAx.chartGroup && quickAx.chartGroup.role === 'group' && /^图表：/.test(quickAx.chartGroup.name) &&
          quickAx.chartSvg && ['img', 'image'].includes(quickAx.chartSvg.role) && quickAx.chartSvg.name.length > 0 &&
          quickAx.statWrapMean && quickAx.statWrapMean.role === 'region' && /字段均值等价数据表/.test(quickAx.statWrapMean.name) &&
          quickAx.statWrapCov && quickAx.statWrapCov.role === 'region' && /字段覆盖等价数据表/.test(quickAx.statWrapCov.name) &&
          quickAx.statWrapOverview && quickAx.statWrapOverview.role === 'region' && /字段概览表/.test(quickAx.statWrapOverview.name) &&
          quickAx.statWrapDesc && quickAx.statWrapDesc.role === 'region' && /描述统计表/.test(quickAx.statWrapDesc.name) &&
          quickAx.download && quickAx.download.role === 'button' && /导出画像报告/.test(quickAx.download.name)
      };

      // 2) 反写死：改 CSV 后图表/摘要/报告同步变化
      await setCsv(modifiedCsv, '改值');
      await waitFor("document.querySelector('#newModal .modal .modal-sub') && document.getElementById('localResult')?.innerText.includes('3 行 × 2 列')", 'T-19B 改值结果');
      await sleep(100);
      const quickMod = await evaluate(quickCapExpr);
      await click('#localResult [data-profile-download]');
      const reportMod = await downloadFile(dlDir, 'quick-profile-report.md');
      try { rmSync(join(dlDir, 'quick-profile-report.md'), { force: true }); } catch { /* ignore */ }
      const expMod = expectedQuickProfile(modifiedCsv);
      const antiHardcodeOk = quickMod.missing === false && quickMod.items[0]?.v === '3' && quickMod.items[1]?.v === '2' &&
        quickMod.charts.length === 2 &&
        quickMod.charts[0].aria.includes('数值字段均值（样本行 n = 3）') && quickMod.charts[0].aria.includes('字段：a、b') &&
        quickMod.charts[0].svgText.includes('a') && quickMod.charts[0].svgText.includes('2.00 · n=3 · 缺失 0') &&
        quickMod.charts[0].svgText.includes('b') && quickMod.charts[0].svgText.includes('20.00 · n=3 · 缺失 0') &&
        !quickMod.localText.includes('395') && !quickMod.localText.includes('16 个') &&
        reportMod.includes('- 数据规模：3 行 × 2 列') && reportMod.includes('| a | 3 | 0 | 2.00 | 2.00 | 1.00 | 1.00 | 3.00 |') &&
        !reportMod.includes('395') && !reportMod.includes('16 个') && !reportMod.includes('user_provided') &&
        expMod.stats.every((s) => reportMod.includes(`| ${s.variable} | ${s.n} | ${s.missing} | ${fmt2(s.mean)} | ${fmt2(s.median)} | ${fmt2(s.stdev)} | ${fmt2(s.min)} | ${fmt2(s.max)} |`));

      // 3) 异常/边界状态（真实 UI）
      const abnormalResults = {};
      for (const spec of abnormalSpecs) {
        await setCsv(spec.csv, '边界');
        if (spec.expectError) {
          await waitFor(`document.querySelector('#newModal .form-error')?.textContent === ${JSON.stringify(spec.expectError)}`, `T-19B 错误 ${spec.name}`);
          await sleep(50);
          const st = await evaluate("(() => { const e = document.querySelector('#newModal .form-error'); const m = document.querySelector('#newModal .modal'); return { error: e?.textContent || '', role: e?.getAttribute('role') || '', active: document.activeElement?.id || '', resultGone: !document.getElementById('localResult'), charts: document.querySelectorAll('#localResult .dossier-chart').length, overflowDoc: document.documentElement.scrollWidth - innerWidth, overflowBody: document.body.scrollWidth - innerWidth, modalOverflowX: m ? m.scrollWidth - m.clientWidth : 0, storage: Object.keys(localStorage).length + Object.keys(sessionStorage).length }; })()");
          abnormalResults[spec.name] = { ok: st.error === spec.expectError && st.role === 'alert' && st.resultGone && st.charts === 0 && st.overflowDoc <= 0 && st.overflowBody <= 0 && st.modalOverflowX <= 0 && st.storage === 0, ...st };
        } else {
          await waitFor(`document.querySelector('#localResult .qp-status')?.textContent.includes(${JSON.stringify(spec.expectStatusSub)})`, `T-19B 状态 ${spec.name}`);
          await sleep(60);
          const st = await evaluate("(() => { const r = document.getElementById('localResult'); const extras = r?.querySelector('.quick-profile-extras'); const m = document.querySelector('#newModal .modal'); const charts = Array.from(r?.querySelectorAll('.dossier-chart') || []); const svgs = charts.map((c) => c.querySelector('svg')); const clipped = Array.from(r?.querySelectorAll('*') || []).filter((el) => { if (!(el instanceof HTMLElement)) return false; if (el.clientWidth <= 0 || el.scrollWidth <= el.clientWidth + 1) return false; if (getComputedStyle(el).overflowX !== 'visible') return false; let p = el.parentElement; while (p) { const ps = getComputedStyle(p); if (ps.overflowX === 'auto' || ps.overflowX === 'scroll') return false; if (ps.overflowX === 'hidden' || ps.overflowX === 'clip') { const er = el.getBoundingClientRect(); const pr = p.getBoundingClientRect(); const bl = parseFloat(ps.borderLeftWidth) || 0; const brd = parseFloat(ps.borderRightWidth) || 0; return er.right > pr.right - brd + 1 || er.left < pr.left + bl - 1; } p = p.parentElement; } const er = el.getBoundingClientRect(); return er.right > innerWidth + 1 || er.left < -1; }).map((el) => ({ tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', over: el.scrollWidth - el.clientWidth })).slice(0, 5); return { status: r?.querySelector('.qp-status')?.textContent || '', charts: charts.length, noMeans: !svgs.some((s) => (s?.getAttribute('aria-label') || '').includes('数值字段均值')), text: r?.innerText || '', overflowDoc: document.documentElement.scrollWidth - innerWidth, overflowBody: document.body.scrollWidth - innerWidth, modalOverflowX: m ? m.scrollWidth - m.clientWidth : 0, clipped, storage: Object.keys(localStorage).length + Object.keys(sessionStorage).length, links: extras?.querySelectorAll('a').length || 0, hrefs: extras?.querySelectorAll('[href]').length || 0 }; })()");
          const baseOk = st.status.includes(spec.expectStatusSub) && st.charts === spec.charts && st.noMeans === spec.noMeans &&
            st.overflowDoc <= 0 && st.overflowBody <= 0 && st.modalOverflowX <= 0 && st.clipped.length === 0 && st.storage === 0 && st.links === 0 && st.hrefs === 0;
          let extraOk = true;
          if (spec.name === 'noNumeric') extraOk = st.text.includes('没有可计算描述统计的数值列') && st.text.includes('2 行 × 2 列');
          if (spec.name === 'singleRow') extraOk = st.text.includes('有效样本不足') && st.text.includes('x') && st.text.includes('5.00') && st.text.includes('10.00');
          if (spec.name === 'allMissing') extraOk = st.status.includes('缺失合计 4');
          abnormalResults[spec.name] = { ok: baseOk && extraOk, ...st, text: st.text.slice(0, 260) };
        }
      }
      const abnormalOk = Object.values(abnormalResults).every((x) => x.ok);
      // 关闭快速画像弹窗
      await click('#newCancel');
      await waitFor("document.getElementById('newModal').hidden", '关闭快速画像');
      const storagePhase2 = await evaluate("({ writes: Array.isArray(window.__storageWrites) ? window.__storageWrites.slice() : [], keys: Object.keys(localStorage).length + Object.keys(sessionStorage).length, cookie: document.cookie, netCalls: Array.isArray(window.__netCalls) ? window.__netCalls.slice() : [] })");

      // ---------- 汇总 flags（单 case） ----------
      const external = requests.filter((u) => /^(https?|wss?):/i.test(u));
      const nonLocal = requests.filter((u) => !/^(file:|data:|blob:|about:)/i.test(u));
      const allStorage = [...storagePhase1.writes, ...storagePhase2.writes];
      const allNetCalls = [...storagePhase1.netCalls, ...storagePhase2.netCalls];
      const errors = { console: consoleErrors, page: pageErrors, log: logErrors };
      const flags = {
        zeroExternal: external.length === 0 && nonLocal.length === 0 && idle.links.length === 0 && quick1.links === 0 && quick1.hrefs === 0 && modalPreview.links === 0 && modalPreview.hrefs === 0,
        zeroErrors: consoleErrors.length === 0 && pageErrors.length === 0 && logErrors.length === 0,
        noStorage: allStorage.length === 0 && storagePhase1.keys === 0 && storagePhase2.keys === 0 && storagePhase1.cookie === '' && storagePhase2.cookie === '',
        noModelOrNetworkCalls: allNetCalls.length === 0,
        contrastOk: modalContrast.violationCount === 0 && wbContrast.violationCount === 0 && quickContrast.violationCount === 0,
        noOverflow: idle.overflow <= 0 && idle.bodyOverflow <= 0 && modalPreview.overflowDoc <= 0 && modalPreview.overflowBody <= 0 &&
          wbPreview.overflowDoc <= 0 && wbPreview.overflowBody <= 0 && wbLayout.overflowDoc <= 0 && wbLayout.overflowBody <= 0 &&
          quick1.overflowDoc <= 0 && quick1.overflowBody <= 0 && quick1.modalOverflowX <= 0 && (quick1.clippedOverflow?.length || 0) === 0 &&
          Object.values(abnormalResults).every((x) => x.overflowDoc <= 0 && x.overflowBody <= 0 && x.modalOverflowX <= 0),
        t19aKeyboard: reachedDemo && reachedQuick && acceptSeq.length === 3 && readyFocus.dataExport === 'finalize' && readyFocus.inFinalize &&
          reachedMdTab && reachedPreviewWrapper && !modalTableWrapTabbed && modalTabSeq.every((x) => x.inside && x.visible && x.focusVisible) &&
          modalTabSeq.filter((x) => x.dl).every((x) => x.fullInView) &&
          afterEsc.hidden && afterEsc.dataExport === 'finalize' && afterEsc.inFinalize && wbReachedPreview && !wbTableWrapTabbed && wbTabInside,
        t19aTruthAndConsistency: bundleSummaryOk && summaryPreviewOk && chartPreviewOk && sourcesPreviewOk && exportConsistentOk &&
          modalStructureOk && previewConsistent(modalPreview, wbPreview) && wbTruthOk && svgCompare.equal,
        t19aAccessibleNames: previewAxOk && wbAx.section?.name === '研究档案预览' && wbAx.chartGroup?.name?.startsWith('图表：') &&
          wbAx.table?.name === '证据来源表' && quickOpenAx.close?.name === '关闭快速画像' && quickOpenAx.csv?.role === 'textbox' &&
          quickOpenAx.submit?.role === 'button' && /生成基础画像/.test(quickOpenAx.submit?.name || ''),
        t19bRealCsvTruth: nq.summaryOk && nq.chartsOk && nq.reportOk && nq.domSame && nq.layoutOk && nq.axOk && antiHardcodeOk,
        t19bNoEnumLeak: nq.noEnumLeak,
        t19bAll16Numeric: nq.f04Ok,
        t19bAbnormalStates: abnormalOk
      };
      res.flags = flags;
      res.ok = Object.values(flags).every(Boolean);
      res.details = {
        ...res.details,
        modalPreview: res.details.modalPreview,
        wb: { charts: wbPreview.charts?.length, rows: wbPreview.sources?.count, items: wbPreview.items?.length, wbReachedPreview, wbTabInside },
        network: { total: requests.length, external, nonLocal },
        errors,
        storage: { writesPhase1: storagePhase1.writes, writesPhase2: storagePhase2.writes, keys1: storagePhase1.keys, keys2: storagePhase2.keys, cookie1: storagePhase1.cookie, cookie2: storagePhase2.cookie, netCalls: allNetCalls },
        contrast: [modalContrast, wbContrast, quickContrast].map((x) => ({ nodes: x.nodes, minRatio: x.minRatio, violationCount: x.violationCount, violations: x.violations })),
        t19a: { reachedDemo, reachedQuick, modalTabReachedWrapper: reachedPreviewWrapper, modalTabReachedMd: reachedMdTab, svgCompare, ax: previewAx, wbAx,
          keyboard: { modalTabSeq, afterEsc, readyFocus, wbReachedPreview, wbTabInside },
          breakdown: { bundleSummaryOk, summaryPreviewOk, chartPreviewOk, sourcesPreviewOk, exportConsistentOk, modalStructureOk, previewConsistent: previewConsistent(modalPreview, wbPreview), wbTruthOk, previewAxOk, noVisibleEnums, techPreservesRaw, visibleHits } },
        t19b: { truth: nq, abnormal: abnormalResults, antiHardcode: antiHardcodeOk, reportBytes: Buffer.byteLength(report1), reportSha256: sha256(report1), reportSame: report1 === report2, quickAx, quickOpenAx, overflowOffenders: quickOverflowOffenders,
          visibleForbidden: t19bVisibleForbidden, localVisibleForbidden: t19bLocalVisibleForbidden, svgForbiddenCount: t19bSvgForbidden.length, statWraps: quick1.statWraps, statTables: quick1.statTables, gridGeom: quick1.gridGeom },
        overflow: { idle: [idle.overflow, idle.bodyOverflow], modal: [modalPreview.overflowDoc, modalPreview.overflowBody], wb: [wbPreview.overflowDoc, wbPreview.overflowBody], quick: [quick1.overflowDoc, quick1.overflowBody, quick1.modalOverflowX], clipped: quick1.clippedOverflow }
      };
      if (!res.ok) report.failedCases.push({ id: c.id, flags: Object.fromEntries(Object.entries(flags).filter(([, v]) => !v)) });
      report.cases.push(res);
      console.log((res.ok ? 'PASS ' : 'FAIL ') + c.id + ' ' + JSON.stringify({ failedFlags: Object.fromEntries(Object.entries(flags).filter(([, v]) => !v)), contrastMin: Math.min(modalContrast.minRatio, wbContrast.minRatio, quickContrast.minRatio), overflow: res.details.overflow, req: requests.length }));
    } catch (err) {
      res.ok = false;
      res.error = String(err && err.stack ? err.stack : err);
      report.failedCases.push({ id: c.id, error: res.error });
      report.cases.push(res);
      console.log('ERROR ' + c.id + ' ' + res.error.split('\n')[0]);
    }
  }
  report.nodeOk = report.node.export?.mdHashUnchanged && report.node.export?.bundleHashUnchanged && report.node.export?.dossierHashUnchanged &&
    report.node.export?.artifactHashesOk && report.node.export?.deterministic && report.node.export?.replayConsistent &&
    report.node.export?.chartsDatasetSha && report.node.quick?.ok && report.node.quick?.abnormalOk && report.node.quick?.modifiedOk &&
    report.node.preview?.ok && report.release?.ok === true;
  report.ok = report.failedCases.length === 0 && report.nodeOk === true;
  report.finishedAt = new Date().toISOString();
  mkdirSync(dirname(args.report), { recursive: true });
  writeFileSync(args.report, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, nodeOk: report.nodeOk, browser: report.browser, html: report.html, edge: report.edge, total: report.cases.length, failed: report.failedCases.length, failedCases: report.failedCases, report: args.report }, null, 2));
  cdp.close(); chrome.kill('SIGKILL');
  await sleep(200);
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  process.exitCode = report.ok ? 0 : 1;
} catch (err) {
  console.error('FATAL', err && err.stack ? err.stack : String(err));
  report.error = String(err && err.stack ? err.stack : err);
  try { if (cdp) cdp.close(); } catch { /* ignore */ }
  try { if (chrome) chrome.kill('SIGKILL'); } catch { /* ignore */ }
  if (tmp) { try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ } }
  mkdirSync(dirname(args.report), { recursive: true });
  writeFileSync(args.report, JSON.stringify(report, null, 2));
  process.exitCode = 1;
}
