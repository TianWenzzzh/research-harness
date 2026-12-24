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

// T-101 离线脚本瘦身：token 级去除注释与多余空白（保留字符串/正则/换行以防 ASI 变化），
// 不改写标识符与字符串；仅用于 harness 惰性块，降低总 gzip 并为硬上限留出 ≥1.5KB 余量。
function needsTokenSpace(prev, next) {
  if (!prev || !next) return false;
  const isWord = (c) => /[A-Za-z0-9_$]/.test(c);
  const last = prev.raw[prev.raw.length - 1];
  const first = next.raw[0];
  if (isWord(last) && isWord(first)) return true;
  if (prev.type === 'word' && next.type === 'regex') return true;
  if (prev.type === 'regex' && isWord(first)) return true;
  if ((last === '+' && first === '+') || (last === '-' && first === '-')) return true;
  if (last === '/' && (first === '/' || first === '*')) return true;
  if (/[0-9]/.test(last) && first === '.') return true;
  return false;
}

// 模板字符串扫描：完整保留字面量与 `${...}` 内嵌表达式（含嵌套模板/字符串/注释），避免误删 `${}` 内空格。
function scanTemplateLiteral(src, start) {
  const len = src.length;
  let j = start + 1;
  while (j < len) {
    const c = src[j];
    if (c === '\\') { j += 2; continue; }
    if (c === '`') return j + 1;
    if (c === '$' && src[j + 1] === '{') {
      j += 2;
      let depth = 1;
      while (j < len && depth > 0) {
        const d = src[j];
        if (d === '\\') { j += 2; continue; }
        if (d === "'" || d === '"') {
          j += 1;
          while (j < len) {
            if (src[j] === '\\') { j += 2; continue; }
            if (src[j] === d) { j += 1; break; }
            j += 1;
          }
          continue;
        }
        if (d === '`') { j = scanTemplateLiteral(src, j); continue; }
        if (d === '{') { depth += 1; j += 1; continue; }
        if (d === '}') { depth -= 1; j += 1; continue; }
        if (d === '/' && src[j + 1] === '/') { j += 2; while (j < len && src[j] !== '\n') j += 1; continue; }
        if (d === '/' && src[j + 1] === '*') { j += 2; while (j < len && !(src[j] === '*' && src[j + 1] === '/')) j += 1; j += 2; continue; }
        j += 1;
      }
      continue;
    }
    j += 1;
  }
  return j;
}

function minifyJsWhitespace(src) {
  const tokens = [];
  let prevSig = null;
  const len = src.length;
  const regexAllowed = () => {
    if (!prevSig) return true;
    if (prevSig.type === 'word') return /^(return|throw|case|delete|void|typeof|instanceof|in|of|new|do|else|yield|await)$/.test(prevSig.raw);
    if (prevSig.type === 'punct') return /^[({[;,:=!?&|+\-*%^~<>]$/.test(prevSig.raw) || prevSig.raw === '=>';
    return false;
  };
  let i = 0;
  while (i < len) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\r') { i += 1; continue; }
    if (ch === '\n') {
      if (tokens.length && tokens[tokens.length - 1].type !== 'nl') tokens.push({ type: 'nl', raw: '\n' });
      i += 1;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < len && src[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      let hadNl = false;
      while (i < len && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') hadNl = true; i += 1; }
      i += 2;
      if (hadNl && tokens.length && tokens[tokens.length - 1].type !== 'nl') tokens.push({ type: 'nl', raw: '\n' });
      continue;
    }
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < len) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === ch) { j += 1; break; }
        j += 1;
      }
      tokens.push({ type: 'string', raw: src.slice(i, j) });
      prevSig = tokens[tokens.length - 1];
      i = j;
      continue;
    }
    if (ch === '`') {
      const j = scanTemplateLiteral(src, i);
      tokens.push({ type: 'template', raw: src.slice(i, j) });
      prevSig = tokens[tokens.length - 1];
      i = j;
      continue;
    }
    if (ch === '/' && regexAllowed()) {
      let j = i + 1;
      let inClass = false;
      while (j < len) {
        const c = src[j];
        if (c === '\\') { j += 2; continue; }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) { j += 1; break; }
        else if (c === '\n') break;
        j += 1;
      }
      while (j < len && /[a-z]/i.test(src[j])) j += 1;
      tokens.push({ type: 'regex', raw: src.slice(i, j) });
      prevSig = tokens[tokens.length - 1];
      i = j;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < len && /[A-Za-z0-9_$]/.test(src[j])) j += 1;
      tokens.push({ type: 'word', raw: src.slice(i, j) });
      prevSig = tokens[tokens.length - 1];
      i = j;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < len && /[0-9A-Za-z_.]/.test(src[j])) j += 1;
      tokens.push({ type: 'num', raw: src.slice(i, j) });
      prevSig = tokens[tokens.length - 1];
      i = j;
      continue;
    }
    if ((ch === '+' || ch === '-') && src[i + 1] === ch) {
      tokens.push({ type: 'punct', raw: ch + ch });
      prevSig = tokens[tokens.length - 1];
      i += 2;
      continue;
    }
    tokens.push({ type: 'punct', raw: ch });
    prevSig = tokens[tokens.length - 1];
    i += 1;
  }
  // T-111 预算对冲：token 序列不变，仅折叠非受限产生式换行；保留 { 之后、function/class 之前及受限关键字/++/ -- 前换行，
  // 既杜绝 ASI 语义变化，又保证函数声明独占行首、函数体首语句在下一行（兼容 t92 closureEval 按行下断点）。
  const nextNonNl = new Array(tokens.length).fill(null);
  let pendingNext = null;
  for (let ti = tokens.length - 1; ti >= 0; ti--) {
    if (tokens[ti].type !== 'nl') pendingNext = tokens[ti];
    nextNonNl[ti] = pendingNext;
  }
  let out = '';
  let prev = null;
  for (let ti = 0; ti < tokens.length; ti++) {
    const tk = tokens[ti];
    if (tk.type === 'nl') {
      const nx = nextNonNl[ti];
      if (!prev || !nx) continue;
      if (prev.raw === '{' || nx.raw === 'function' || nx.raw === 'class' || /^(return|throw|break|continue|yield|async|let)$/.test(prev.raw) || nx.raw === '++' || nx.raw === '--') {
        if (!out.endsWith('\n')) out += '\n';
        prev = null;
        continue;
      }
      if (needsTokenSpace(prev, nx)) out += ' ';
      prev = null;
      continue;
    }
    if (prev && needsTokenSpace(prev, tk)) out += ' ';
    out += tk.raw;
    prev = tk;
  }
  return out.replace(/^\n+|\n+$/g, '');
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

// T-113 A2 预算回收：显式白名单剔除「仅 Node 构建期/CLI/Node 单测使用、浏览器运行零引用」的模块声明。
// 只改打包内存字符串，不改 src/harness/*、src/ui/app.js 磁盘字节；逐声明校验边界闭合与零残留词法引用。
const BROWSER_STRIP_DECLS = {
  'src/harness/replay.js': ['verifyReplayCheckpoint'],
  'src/harness/evidence.js': [
    'normalizeEvidenceCard', 'normalizeEvidenceCollection', 'RELEVANCES',
    'ID_PATTERN', 'VERSION_SUFFIX', 'isPlainObject', 'assertNonEmptyString'
  ],
  'src/harness/workspace.js': ['HASH_ALGORITHM'],
  'src/ui/app.js': ['COMPOSER_ROUTE_NOTE']
};

// 与 minifyJsWhitespace 同一套字符串/模板/正则扫描规则的词法 token 化（保留原字符区间，不改写 token 文本）。
function tokenizeForStrip(src) {
  const tokens = [];
  const len = src.length;
  let prevSig = null;
  const regexAllowed = () => {
    if (!prevSig) return true;
    if (prevSig.type === 'word') return /^(return|throw|case|delete|void|typeof|instanceof|in|of|new|do|else|yield|await)$/.test(prevSig.raw);
    if (prevSig.type === 'punct') return /^[({[;,:=!?&|+\-*%^~<>]$/.test(prevSig.raw) || prevSig.raw === '=>';
    return false;
  };
  let i = 0;
  while (i < len) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') { i += 1; continue; }
    if (ch === '/' && src[i + 1] === '/') {
      i += 2; while (i < len && src[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2; while (i < len && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
      i += 2; continue;
    }
    let j = i + 1, type = 'punct';
    if (ch === "'" || ch === '"') {
      type = 'string';
      while (j < len) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === ch) { j += 1; break; }
        j += 1;
      }
    } else if (ch === '`') {
      type = 'template'; j = scanTemplateLiteral(src, i);
    } else if (ch === '/' && regexAllowed()) {
      type = 'regex';
      let inClass = false;
      while (j < len) {
        const c = src[j];
        if (c === '\\') { j += 2; continue; }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) { j += 1; break; }
        else if (c === '\n') break;
        j += 1;
      }
      while (j < len && /[a-z]/i.test(src[j])) j += 1;
    } else if (/[A-Za-z_$]/.test(ch)) {
      type = 'word'; while (j < len && /[A-Za-z0-9_$]/.test(src[j])) j += 1;
    } else if (/[0-9]/.test(ch)) {
      type = 'num'; while (j < len && /[0-9A-Za-z_.]/.test(src[j])) j += 1;
    } else if ((ch === '+' || ch === '-') && src[i + 1] === ch) {
      j = i + 2;
    }
    const tk = { type, raw: src.slice(i, j), start: i, end: j };
    tokens.push(tk);
    prevSig = tk;
    i = j;
  }
  return tokens;
}

function stripUnreferencedModuleDecls(code, id, names) {
  const tokens = tokenizeForStrip(code);
  const depthBefore = new Array(tokens.length);
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    depthBefore[i] = depth;
    if (tokens[i].type === 'punct') {
      if (tokens[i].raw === '{') depth += 1;
      else if (tokens[i].raw === '}') depth -= 1;
    }
  }
  const ranges = [];
  for (const name of names) {
    const hits = [];
    for (let i = 0; i < tokens.length; i++) {
      if (depthBefore[i] !== 0) continue;
      let startIdx = -1, endIdx = -1;
      if (tokens[i].raw === 'const' && tokens[i + 1] && tokens[i + 1].raw === name) {
        if (!tokens[i + 2] || tokens[i + 2].raw !== '=') throw new Error(`A2 白名单 const 声明形态变化：${id} ${name}`);
        startIdx = i;
        let d = 0;
        for (let k = i + 3; k < tokens.length; k++) {
          const r = tokens[k].raw, isP = tokens[k].type === 'punct';
          if (isP && d === 0 && r === ';') { endIdx = k; break; }
          if (isP && d === 0 && r === ',') throw new Error(`A2 白名单 const 多声明需复核：${id} ${name}`);
          if (isP && (r === '(' || r === '[' || r === '{')) d += 1;
          else if (isP && (r === ')' || r === ']' || r === '}')) d -= 1;
        }
      } else if (tokens[i].raw === 'function' && tokens[i + 1] && tokens[i + 1].raw === name) {
        startIdx = tokens[i - 1] && tokens[i - 1].type === 'word' && tokens[i - 1].raw === 'async' && depthBefore[i - 1] === 0 ? i - 1 : i;
        let d = 0, entered = false;
        for (let k = i + 2; k < tokens.length; k++) {
          if (tokens[k].type !== 'punct') continue;
          if (tokens[k].raw === '{') { d += 1; entered = true; }
          else if (tokens[k].raw === '}') {
            d -= 1;
            if (entered && d === 0) { endIdx = k; break; }
          }
        }
        if (endIdx >= 0 && tokens[endIdx + 1] && tokens[endIdx + 1].raw === ';' && tokens[endIdx + 1].start === tokens[endIdx].end) endIdx += 1;
      }
      if (startIdx >= 0) {
        if (endIdx < 0) throw new Error(`A2 白名单声明边界未闭合：${id} ${name}`);
        hits.push({ start: tokens[startIdx].start, end: tokens[endIdx].end });
      }
    }
    if (hits.length !== 1) throw new Error(`A2 白名单顶层声明数量异常（期望 1，实得 ${hits.length}）：${id} ${name}`);
    ranges.push(hits[0]);
  }
  ranges.sort((a, b) => a.start - b.start);
  for (let i = 1; i < ranges.length; i++) {
    if (ranges[i].start < ranges[i - 1].end) throw new Error(`A2 白名单声明区间重叠：${id}`);
  }
  let out = code;
  for (let i = ranges.length - 1; i >= 0; i--) {
    out = out.slice(0, ranges[i].start) + '\n' + out.slice(ranges[i].end);
  }
  const remainWords = new Set(tokenizeForStrip(out).filter((t) => t.type === 'word').map((t) => t.raw));
  for (const name of names) {
    if (remainWords.has(name)) throw new Error(`A2 删除后模块内仍存在对 ${name} 的词法引用（非闭合死簇）：${id}`);
  }
  return out;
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
  const stripList = BROWSER_STRIP_DECLS[id];
  if (stripList) code = stripUnreferencedModuleDecls(code, id, stripList);
  const exportList = (stripList ? exports.filter((name) => !stripList.includes(name)) : exports).join(', ');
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
  // 共享 app.js 初始化期会创建 ResearchRuntime（依赖 dataset/证据卡），因此内置数据保持在首屏 bundle；
  // T-100 首屏瘦身改为把 harness.js 增强层整体延迟到惰性块。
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

// T-100 首屏引导器：仅负责在首屏后（requestIdleCallback/setTimeout）或首次交互时注入离线惰性块；
// 单文件、零外链、零 storage；加载次数守卫避免重复绑定。
function offlineLazyLoader() {
  return `<script>
(function () {
  'use strict';
  if (window.__harnessLazyReady || window.__harnessLazyLoads) return;
  window.__harnessLazyLoads = 0;
  var blocks = ['offline-app', 'offline-harness'];
  var events = ['pointerdown', 'keydown', 'focusin', 'click', 'input'];
  var pendingEntry = null;
  function loadLazy() {
    if (window.__harnessLazyReady) return;
    window.__harnessLazyLoads += 1;
    // 清掉首屏静态入口壳，紧接着由离线 app 惰性块同步渲染真实入口（同一任务内，不产生中间闪烁）。
    var shell = document.getElementById('streamInner');
    if (shell && !window.__offlineAppReady) shell.textContent = '';
    for (var i = 0; i < blocks.length; i += 1) {
      var block = document.querySelector('script[data-lazy-block="' + blocks[i] + '"]');
      if (!block) continue;
      var s = document.createElement('script');
      // 追加 sourceURL 便于真实 Chrome/CDP 调试与断点（t92 closureEval 依赖脚本 URL）；不发起网络请求。
      s.textContent = block.textContent + '\\n//# sourceURL=study-agent-' + blocks[i] + '.js';
      document.body.appendChild(s);
    }
    window.__harnessLazyReady = true;
    for (var j = 0; j < events.length; j += 1) window.removeEventListener(events[j], onFirst, true);
  }
  window.__ensureHarnessLazy = loadLazy;
  function replayShortcut(ev) {
    if (!ev || ev.type !== 'keydown' || ev.__t100Replay || ev.defaultPrevented) return;
    var k = ev.key;
    var shortcut = ((k === 'k' || k === 'K') && (ev.ctrlKey || ev.metaKey) && !ev.altKey) || k === '?' || k === '/' || k === '[' || k === ']';
    if (!shortcut) return;
    try {
      var ev2 = new KeyboardEvent('keydown', { key: ev.key, code: ev.code, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, shiftKey: ev.shiftKey, altKey: ev.altKey, bubbles: true, cancelable: true });
      ev2.__t100Replay = true;
      (ev.target || window).dispatchEvent(ev2);
    } catch (e) { /* ignore */ }
  }
  function onFirst(ev) {
    var wasReady = window.__harnessLazyReady;
    if (!wasReady && ev && ev.type === 'pointerdown') {
      var p = ev.target && ev.target.closest ? ev.target.closest('#btnLoadDemo,#btnQuickProfile') : null;
      if (p) pendingEntry = p.id;
    }
    loadLazy();
    if (ev && ev.type === 'click' && !ev.__t100Forward) {
      var targetBtn = ev.target && ev.target.closest ? ev.target.closest('#btnLoadDemo,#btnQuickProfile') : null;
      var id = (targetBtn && targetBtn.id) || pendingEntry;
      if (id) {
        var fresh = document.getElementById(id);
        if (fresh && fresh !== targetBtn) {
          try {
            ev.preventDefault();
            ev.stopPropagation();
            var ev2 = new MouseEvent('click', { bubbles: true, cancelable: true });
            ev2.__t100Forward = true;
            fresh.dispatchEvent(ev2);
          } catch (e) { /* ignore */ }
        }
      }
      pendingEntry = null;
    }
    replayShortcut(ev);
  }
  window.addEventListener('pointerdown', onFirst, true);
  window.addEventListener('keydown', onFirst, true);
  window.addEventListener('focusin', onFirst, true);
  window.addEventListener('click', onFirst, true);
  window.addEventListener('input', onFirst, true);
  function schedule() {
    if (window.requestIdleCallback) window.requestIdleCallback(loadLazy, { timeout: 300 });
    else setTimeout(loadLazy, 60);
  }
  function afterPaint() {
    if (window.requestAnimationFrame) window.requestAnimationFrame(function () { setTimeout(schedule, 0); });
    else setTimeout(schedule, 0);
  }
  if (document.readyState === 'complete') afterPaint();
  else window.addEventListener('load', afterPaint);
})();
</script>`;
}

function minifyCss(src) {
  let out = '';
  let i = 0;
  let pendingSpace = false;
  const len = src.length;
  const isWs = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';
  while (i < len) {
    const ch = src[i];
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < len && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
      i += 2;
      pendingSpace = true;
      continue;
    }
    if (ch === '"' || ch === "'") {
      if (pendingSpace && out && !/[{};,(]$/.test(out)) out += ' ';
      pendingSpace = false;
      let j = i + 1;
      while (j < len) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === ch) { j += 1; break; }
        j += 1;
      }
      out += src.slice(i, j);
      i = j;
      continue;
    }
    if (isWs(ch)) { pendingSpace = true; i += 1; continue; }
    if (ch === '{' || ch === '}' || ch === ';' || ch === ',') {
      if (out.endsWith(' ')) out = out.slice(0, -1);
      out += ch;
      i += 1;
      while (i < len && isWs(src[i])) i += 1;
      pendingSpace = false;
      continue;
    }
    if (pendingSpace && out && !/[{};,(]$/.test(out)) out += ' ';
    pendingSpace = false;
    out += ch;
    i += 1;
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const template = normalizeNewlines(readFileSync(join(root, 'src/ui/harness-template.html'), 'utf8'));
  const baseCss = normalizeNewlines(readFileSync(join(root, 'src/ui/styles.css'), 'utf8'));
  const themeCss = normalizeNewlines(readFileSync(join(root, 'src/ui/harness.css'), 'utf8'));
  const css = minifyCss(baseCss + '\n\n/* ===== Harness dark theme overlay ===== */\n' + themeCss);
  const { bundle, moduleIds, inputs } = buildBundle();

  // T-103B 预算对冲：对离线 app bundle 同样做 token 级注释/空白清理（不改标识符/字符串/语义），
  // 释放 gzip 余量以容纳 Agent 详情 + 协作面板，硬上限不上调。
  // 保留 t92 closureEval 依赖的函数声明签名（仅此一处测试可定位字符串）。
  // T-116：打包期将共享 app.js 定位边界句中的工程名统一为公开名称（不改磁盘 app.js / legacy）。
  const bundleForMin = bundle
    .replace('function openExportModal(kind, triggerEl)', 'function openExportModal(__T103BEXPORTARGS__)')
    .replace('科研协作 Harness', '科研协作工作台');
  const scriptSafe = minifyJsWhitespace(bundleForMin)
    .replace('function openExportModal(__T103BEXPORTARGS__)', 'function openExportModal(kind, triggerEl)')
    .replace(/<\/script/gi, '<\\/script');
  // 惰性块内容保持为未执行文本（type=text/plain），由首屏引导器在空闲/首次交互时注入执行。
  const harnessJs = minifyJsWhitespace(compactInlineScript(normalizeNewlines(readFileSync(join(root, 'src/ui/harness.js'), 'utf8')))).replace(/<\/script/gi, '<\\/script');
  // 首屏仅保留轻量引导器 + 静态入口壳；离线 app/runtime/data 与 harness 增强层均在惰性块内（零外链）。
  let html = template
    .replace('/*__STYLES__*/', () => css)
    .replace(
      '<!--__APP_SCRIPT__-->',
      () => `${offlineLazyLoader()}\n<script type="text/plain" data-lazy-block="offline-app" id="harnessLazyApp">\n${scriptSafe}\n</script>\n<script type="text/plain" data-lazy-block="offline-harness" id="harnessLazyCode">\n${harnessJs}\n</script>`
    );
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
