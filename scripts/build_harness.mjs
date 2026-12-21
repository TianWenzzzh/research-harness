// Study Agent Harness 单文件工作台构建（暗色 Harness 主题；复用同一 Harness 运行时与 app.js，零外部依赖）。
// - 构建期用 Node 侧 T-06 加载器校验数据/证据卡来源与哈希，并把结果内联为浏览器数据模块；
// - 把 src/ui 与纯 JS Harness 运行时（ResearchRuntime / SessionLog / Workspace / Verifier / GateManager / Export）打包为单个 HTML；
// - 不引入 node:fs / node:path / node:crypto 等 Node 内置模块，不产生任何外链资源。
// 用法：node scripts/build.mjs [--out <path>]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { loadBuiltInDemoInputs } from '../src/harness/demo-inputs.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

function parseArgs(argv) {
  const args = { out: join(root, 'release/study-agent-harness.html') };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') args.out = resolve(argv[++i]);
  }
  return args;
}

const ENTRY = 'src/ui/app.js';
const DATA_MODULE_ID = 'src/ui/generated-data.js';

function toPosix(p) {
  return p.split('\\').join('/');
}

// 构建输出统一 LF，保证 Windows（CRLF 工作区）与 Linux 构建逐字节一致。
function normalizeNewlines(text) {
  return text.replace(/\r\n?/g, '\n');
}

// 内联脚本空白压缩：去行首缩进/空行，并在安全标点（; { } , :）后折叠换行（不改变语义/字符串，保持确定性）。
function compactInlineScript(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/^[ \t]+/, '');
    if (!line) continue;
    if (out.length > 0 && /[;{},:]$/.test(out[out.length - 1]) && !line.startsWith('//')) out[out.length - 1] += line;
    else out.push(line);
  }
  return out.join('\n');
}

function resolveImport(fromId, spec) {
  if (spec.startsWith('node:')) {
    throw new Error(`浏览器单文件不得依赖 Node 内置模块：${fromId} -> ${spec}`);
  }
  if (!spec.startsWith('.')) {
    throw new Error(`浏览器单文件不得依赖外部包：${fromId} -> ${spec}`);
  }
  const baseDir = posix.dirname(fromId);
  const resolved = posix.normalize(posix.join(baseDir, spec));
  if (resolved === DATA_MODULE_ID) return DATA_MODULE_ID;
  const abs = join(root, resolved);
  if (!existsSync(abs)) throw new Error(`模块不存在：${fromId} -> ${spec}（解析为 ${resolved}）`);
  return resolved;
}

function parseNamedSpecifiers(raw) {
  const inner = raw.trim();
  if (!inner.startsWith('{') || !inner.endsWith('}')) {
    throw new Error(`仅支持命名导入：${raw}`);
  }
  return inner.slice(1, -1).split(',').map((part) => part.trim()).filter(Boolean).map((part) => {
    const m = part.match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/);
    if (!m) throw new Error(`无法解析导入项：${part}`);
    return { orig: m[1], alias: m[2] || m[1] };
  });
}

function transformModule(source, id, importedIds) {
  let code = source;
  const IMPORT_RE = /^[ \t]*import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]\s*;?[ \t]*$/gm;
  code = code.replace(IMPORT_RE, (full, rawSpec, spec) => {
    const target = resolveImport(id, spec);
    importedIds.add(target);
    const specs = parseNamedSpecifiers(rawSpec);
    const bindings = specs.map((s) => (s.orig === s.alias ? s.orig : `${s.orig}: ${s.alias}`)).join(', ');
    return `const { ${bindings} } = __require(${JSON.stringify(target)});`;
  });
  if (/^[ \t]*import\s+/m.test(code)) {
    throw new Error(`存在未解析的 import 语句：${id}`);
  }
  const exports = [];
  code = code.replace(
    /^([ \t]*)export\s+(async\s+function|function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm,
    (full, indent, decl, name) => {
      exports.push(name);
      return `${indent}${decl} ${name}`;
    }
  );
  if (/^[ \t]*export\s+/m.test(code)) {
    throw new Error(`存在未支持的 export 形式：${id}`);
  }
  const exportList = exports.join(', ');
  return [
    `__modules[${JSON.stringify(id)}] = function(__require) {`,
    `'use strict';`,
    code,
    `return { ${exportList} };`,
    `};`
  ].join('\n');
}

function buildBundle() {
  const inputs = loadBuiltInDemoInputs({ root });
  // 直接构造数据模块，避免依赖 export 转换细节
  const modules = new Map();
  modules.set(DATA_MODULE_ID, [
    `__modules[${JSON.stringify(DATA_MODULE_ID)}] = function(__require) {`,
    `'use strict';`,
    `const BUILT_IN_INPUTS = ${JSON.stringify(inputs)};`,
    `return { BUILT_IN_INPUTS };`,
    `};`
  ].join('\n'));

  const pending = [ENTRY];
  const seen = new Set();
  while (pending.length > 0) {
    const id = pending.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    if (id === DATA_MODULE_ID) continue;
    const source = normalizeNewlines(readFileSync(join(root, id), 'utf8'));
    const imported = new Set();
    const wrapped = transformModule(source, id, imported);
    modules.set(id, wrapped);
    for (const dep of imported) {
      if (!seen.has(dep)) pending.push(dep);
    }
  }

  const moduleCode = [...modules.values()].join('\n\n');
  const bundle = [
    '(function(){',
    `'use strict';`,
    `var __modules = Object.create(null);`,
    `var __cache = Object.create(null);`,
    `function __require(id){`,
    `  if (__cache[id]) return __cache[id];`,
    `  var factory = __modules[id];`,
    `  if (!factory) throw new Error('Module not found: ' + id);`,
    `  var exports = factory(__require);`,
    `  __cache[id] = exports;`,
    `  return exports;`,
    `}`,
    moduleCode,
    `__require(${JSON.stringify(ENTRY)});`,
    '})();'
  ].join('\n');
  return { bundle, moduleIds: [...modules.keys()], inputs };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const template = normalizeNewlines(readFileSync(join(root, 'src/ui/harness-template.html'), 'utf8'));
  const baseCss = normalizeNewlines(readFileSync(join(root, 'src/ui/styles.css'), 'utf8'));
  const themeCss = normalizeNewlines(readFileSync(join(root, 'src/ui/harness.css'), 'utf8'));
  const css = baseCss + '\n\n/* ===== Harness dark theme overlay ===== */\n' + themeCss;
  const { bundle, moduleIds, inputs } = buildBundle();

  const scriptSafe = bundle.replace(/<\/script/gi, '<\\/script');
  const harnessJs = compactInlineScript(normalizeNewlines(readFileSync(join(root, 'src/ui/harness.js'), 'utf8'))).replace(/<\/script/gi, '<\\/script');
  let html = template
    .replace('/*__STYLES__*/', () => css)
    .replace('<!--__APP_SCRIPT__-->', () => `<script>\n${scriptSafe}\n</script>\n<script>\n${harnessJs}\n</script>`);
  if (html.includes('<!--__APP_SCRIPT__-->') || html.includes('/*__STYLES__*/')) {
    throw new Error('模板占位符替换失败');
  }
  mkdirSync(dirname(args.out), { recursive: true });
  writeFileSync(args.out, html, 'utf8');
  const bytes = Buffer.byteLength(html, 'utf8');
  const sha256 = createHash('sha256').update(html, 'utf8').digest('hex');
  const summary = {
    ok: true,
    out: toPosix(args.out),
    bytes,
    sha256,
    modules: moduleIds,
    inputs: {
      evidenceSource: inputs.evidenceSource,
      evidenceCards: inputs.evidenceCards.length,
      datasetRows: inputs.dataset.rowCountExpected,
      datasetColumns: inputs.dataset.columnCountExpected,
      datasetSha256: inputs.provenance.datasetSha256
    }
  };
  console.log(JSON.stringify(summary, null, 2));
}

main();
