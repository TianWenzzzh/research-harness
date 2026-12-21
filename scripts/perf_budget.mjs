// T-96 只读性能与 CSS 卫生预算检查：构建到临时目录（不写 release/）→ 确定性/指纹/字节/gzip/CSS 卫生。
// 用法：node scripts/perf_budget.mjs [--json <path>]；失败退出 1。
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const read = (rel) => readFileSync(join(root, rel));
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

export const LIMITS = {
  bytes: { cloud: 348170, harness: 962086, site: 43600, legacy: 699675 },
  gzip9: { cloud: 79449, harness: 224933, site: 12200, legacy: 162244 },
  legacySha: '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba',
  hygiene: {
    // 预算为本脚本口径的 T-98.1 视觉复核修复后硬上限（字节/gzip 预算保持 T-96 硬值不变；按 T-98.1 实测 web 466/252/25、harness 506/330/30 设上限；harness 权重覆盖 :is() 选择器列表使重复计数略升）
    'web/styles.css': { duplicateSelectors: 480, overriddenDeclarations: 270, important: 30, rootBlocks: 1, outlineNone: 0, deadTokens: 0 },
    'src/ui/harness.css': { duplicateSelectors: 515, overriddenDeclarations: 350, important: 40, rootBlocks: 1, outlineNone: 0, deadTokens: 0 }
  }
};

function cssHygiene(file, refFiles) {
  const raw = stripComments(readFileSync(join(root, file), 'utf8'));
  const selectors = new Map();
  const seenProps = new Map();
  let overriddenDeclarations = 0;
  let rules = 0;
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(raw))) {
    const header = m[1].trim();
    if (!header || header.startsWith('@')) continue;
    const body = m[2];
    rules += 1;
    const parts = header.split(',').map((x) => x.trim()).filter(Boolean);
    for (const sel of parts) {
      selectors.set(sel, (selectors.get(sel) || 0) + 1);
      for (const decl of body.split(';')) {
        const idx = decl.indexOf(':');
        if (idx < 0) continue;
        const prop = decl.slice(0, idx).trim().toLowerCase();
        if (!prop || prop.startsWith('--')) continue;
        const key = sel + '|' + prop;
        if (seenProps.has(key)) overriddenDeclarations += 1;
        else seenProps.set(key, true);
      }
    }
  }
  let duplicateSelectors = 0;
  for (const c of selectors.values()) if (c > 1) duplicateSelectors += c - 1;
  const important = (raw.match(/!important/g) || []).length;
  const rootBlocks = (raw.match(/(?:^|[}\s]):root\s*\{/g) || []).length;
  const outlineNone = (raw.match(/outline\s*:\s*none/g) || []).length;
  const refText = refFiles.map((f) => readFileSync(join(root, f), 'utf8')).join('\n');
  const classTokens = new Set([...raw.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((x) => x[1]));
  const deadTokens = [...classTokens].filter((c) => !new RegExp(`(?<![\\w-])${c.replace(/[-]/g, '\\-')}(?![\\w-])`).test(refText));
  return { file, rules, duplicateSelectors, overriddenDeclarations, important, rootBlocks, outlineNone, deadTokens: deadTokens.length, deadSample: deadTokens.slice(0, 10) };
}

function buildCheck(name, script, releaseRel) {
  const tmp = mkdtempSync(join(tmpdir(), `t96-perf-${name}-`));
  try {
    const run = () => {
      const out = join(tmp, `${name}-${Math.random().toString(36).slice(2)}.html`);
      const stdout = execFileSync(process.execPath, [join(root, script), '--out', out], { cwd: root, encoding: 'utf8' });
      const info = JSON.parse(stdout);
      return { bytes: info.bytes, sha256: info.sha256, fileSha: sha(readFileSync(out)) };
    };
    const a = run();
    const b = run();
    const rel = read(releaseRel);
    return {
      deterministic: a.sha256 === b.sha256 && a.fileSha === a.sha256 && b.fileSha === b.sha256,
      matchesRelease: a.sha256 === sha(rel) && a.bytes === rel.length,
      bytes: rel.length,
      gzip9: gzipSync(rel, { level: 9 }).length,
      sha256: sha(rel)
    };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

export function runPerfBudget() {
  const problems = [];
  const builds = {
    cloud: buildCheck('cloud', 'scripts/build_cloud.mjs', 'release/study-agent-cloud.html'),
    harness: buildCheck('harness', 'scripts/build_harness.mjs', 'release/study-agent-harness.html'),
    legacy: buildCheck('legacy', 'scripts/build.mjs', 'release/study-agent.html')
  };
  const siteBuf = read('site/index.html');
  const site = { bytes: siteBuf.length, gzip9: gzipSync(siteBuf, { level: 9 }).length, sha256: sha(siteBuf) };
  const sizes = { cloud: builds.cloud, harness: builds.harness, legacy: builds.legacy, site };
  for (const name of ['cloud', 'harness', 'legacy']) {
    if (!builds[name].deterministic) problems.push(`${name} 构建不确定（两次 sha 不一致）`);
    if (!builds[name].matchesRelease) problems.push(`${name} 构建产物与 release/ 不一致`);
  }
  for (const name of ['cloud', 'harness', 'legacy', 'site']) {
    if (sizes[name].bytes > LIMITS.bytes[name]) problems.push(`${name} 字节超预算：${sizes[name].bytes} > ${LIMITS.bytes[name]}`);
    if (sizes[name].gzip9 > LIMITS.gzip9[name]) problems.push(`${name} gzip9 超预算：${sizes[name].gzip9} > ${LIMITS.gzip9[name]}`);
  }
  if (sizes.legacy.sha256 !== LIMITS.legacySha) problems.push('legacy 指纹变化（必须逐字节不变）');
  const hygiene = {
    'web/styles.css': cssHygiene('web/styles.css', ['web/template.html', 'web/app.js']),
    'src/ui/harness.css': cssHygiene('src/ui/harness.css', ['src/ui/harness.js', 'src/ui/app.js', 'src/ui/harness-template.html', 'src/ui/template.html', 'src/ui/styles.css'])
  };
  for (const [file, limit] of Object.entries(LIMITS.hygiene)) {
    const h = hygiene[file];
    for (const key of Object.keys(limit)) {
      if (h[key] > limit[key]) problems.push(`${file} ${key} 超阈值：${h[key]} > ${limit[key]}`);
    }
  }
  const siteCss = (read('site/index.html').toString().match(/<style[^>]*>([\s\S]*?)<\/style>/i) || [])[1] || '';
  const landingFocusSolid = /:focus-visible\{outline:2px solid #18181b/i.test(siteCss);
  if (!landingFocusSolid) problems.push('落地页 :focus-visible 必须为实色 #18181b');
  return { ok: problems.length === 0, problems, sizes, hygiene, landingFocusSolid, limits: LIMITS };
}

function main() {
  const args = process.argv.slice(2);
  let jsonOut = null;
  for (let i = 0; i < args.length; i += 1) if (args[i] === '--json') jsonOut = resolve(args[++i]);
  const report = runPerfBudget();
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
