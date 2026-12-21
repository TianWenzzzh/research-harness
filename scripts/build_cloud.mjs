// 云端前端独立构建：web/ → release/study-agent-cloud.html（确定性、同源 CSP、零外链）。
// 不读取/不修改 src/ui 与离线 release/study-agent.html。
// 用法：node scripts/build_cloud.mjs [--out <path>]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

function parseArgs(argv) {
  const args = { out: join(root, 'release/study-agent-cloud.html') };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out') args.out = resolve(argv[++i]);
  }
  return args;
}

function normalizeNewlines(text) {
  return text.replace(/\r\n?/g, '\n');
}

// 内联脚本空白压缩：去除行首缩进/空行与行尾空白，并在安全标点（; { } , :）后折叠换行
// （不改变行内空格、字符串与语义，保持确定性；保留测试锁定的源码片段）。
function compactInlineScript(text) {
  const lines = text
    .split('\n')
    .map((line) => line.replace(/^[ \t]+/, '').replace(/[ \t]+$/, ''))
    .filter((line) => line.length > 0);
  const out = [];
  for (const line of lines) {
    if (out.length > 0 && /[;{},:]$/.test(out[out.length - 1])) out[out.length - 1] += line;
    else out.push(line);
  }
  return out.join('\n');
}

// T-100 首屏脚本瘦身：token 级去除代码空白（保留字符串/正则/换行以防 ASI 变化），
// 不改写标识符与字符串；测试锁定的精确代码片段先替换为占位符，压缩后原样恢复。
const CLOUD_PROTECTED_SNIPPETS = [
  "FINDING_CAT_LABEL = { overreach: '过度推断', no_evidence: '无依据', number_mismatch: '数字不一致', citation: '引用', limitation: '局限', methodology: '方法', other: '其他' }",
  "LLM_STATUS_LABEL = { ok: '成功', cache_hit: '缓存命中', degraded: '已降级', not_run: '未调用' }",
  "LLM_PURPOSE_LABEL = { advisory: '模型建议生成' }",
  "REPLAY_STATUS_LABEL = { consistent: '一致', inconsistent: '不一致', failed: '失败', not_checked: '未检查' }",
  "function fmtNumEn(n) { var v = Number(n); return isFinite(v) ? v.toLocaleString('en-US') : '—'; }",
  "function fmtBytes(n) { return Number(n) >= 0 ? fmtNumEn(n) + ' B' : '—'; }",
  "setText('phaseChip', '阶段：—')",
  "// AC-19：DOI 值参与搜索。",
  "setAttribute('role', 'combobox')",
  "setAttribute('role', 'listbox')",
  "setAttribute('aria-hidden', 'true')",
  "runStatus === 'waiting_human' ? '审稿阻断待处理'",
  "panel.scrollTop = 0",
  "state.wbTab = 'evidence'",
  "ev.key === 'End'",
  "主张标为「' + (VERIFY_LABEL[k] || k) + '」且缺少证据/产物支持：",
  "WB_WIDTH_MIN = 300",
  "WB_WIDTH_MAX = 560",
  "WB_WIDTH_DEFAULT = 348",
  "WB_KEY_STEP = 16",
  "WB_KEY_SHIFT_STEP = 48",
  "FINDING_CAT_LABEL",
  "LLM_STATUS_LABEL",
  "LLM_PURPOSE_LABEL",
  "REPLAY_STATUS_LABEL",
  "STATE_COPY",
  "VERIFY_LABEL",
  "humanizeVisibleText",
  "sanitizeVisibleEnums"
];

function protectSnippets(source, snippets) {
  let text = source;
  const saved = [];
  snippets.forEach((snip, idx) => {
    if (!snip) return;
    const sentinel = `__T100PROTECT${idx}__`;
    if (text.includes(snip)) {
      text = text.split(snip).join(sentinel);
      saved.push([sentinel, snip]);
    }
  });
  return {
    text,
    restore(out) {
      let res = out;
      for (const [sentinel, snip] of saved) res = res.split(sentinel).join(snip);
      return res;
    }
  };
}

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

function minifyJsWhitespace(src) {
  const tokens = [];
  let prevSig = null;
  const len = src.length;
  const regexAllowed = () => {
    if (!prevSig) return true;
    if (prevSig.type === 'word') {
      return /^(return|throw|case|delete|void|typeof|instanceof|in|of|new|do|else|yield|await)$/.test(prevSig.raw);
    }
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
      let j = i + 1;
      while (j < len) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '`') { j += 1; break; }
        j += 1;
      }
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
    tokens.push({ type: 'punct', raw: ch });
    prevSig = tokens[tokens.length - 1];
    i += 1;
  }
  let out = '';
  let prev = null;
  for (const tk of tokens) {
    if (tk.type === 'nl') {
      if (!out.endsWith('\n')) out += '\n';
      prev = null;
      continue;
    }
    if (prev && needsTokenSpace(prev, tk)) out += ' ';
    out += tk.raw;
    prev = tk;
  }
  return out.replace(/^\n+|\n+$/g, '');
}

function prepareCloudScript(source) {
  const guarded = protectSnippets(source, CLOUD_PROTECTED_SNIPPETS);
  const compacted = compactInlineScript(guarded.text);
  return guarded.restore(minifyJsWhitespace(compacted));
}

function assertCloudSources(template, styles, app) {
  const problems = [];
  if (!template.includes("connect-src 'self'")) problems.push('模板 CSP 缺少 connect-src \'self\'');
  if (!template.includes("default-src 'none'")) problems.push('模板 CSP 缺少 default-src \'none\'');
  if (/<script[^>]+\bsrc\s*=/i.test(template)) problems.push('模板不得包含外链脚本');
  if (/<link[^>]+\bhref\s*=\s*["']https?:/i.test(template)) problems.push('模板不得包含外链样式/字体');
  if (/<img[^>]+\bsrc\s*=\s*["']https?:/i.test(template)) problems.push('模板不得包含外链图片');
  if (/@import\s+/i.test(styles) || /url\(\s*["']?https?:/i.test(styles)) problems.push('样式不得引用外部资源');
  const all = `${template}\n${styles}\n${app}`;
  // 仅允许 DOI 解析链接（https://doi.org/）由检索数据动态构造；禁止其他硬编码外部地址/资源。
  const withoutDoiResolver = all.replace(/https:\/\/doi\.org\//g, '');
  if (/https?:\/\//i.test(withoutDoiResolver)) problems.push('云端前端源不得硬编码外部 URL（DOI 解析链接除外）');
  if (/\bnode:/.test(app)) problems.push('浏览器脚本不得依赖 node: 内置模块');
  if (/require\(\s*['"]/.test(app)) problems.push('浏览器脚本不得使用 require()');
  if (/\bimport\s+.*from\s+['"]/.test(app)) problems.push('浏览器脚本应为独立内联脚本，不得使用 import');
  if (/<script[^>]+\bsrc\s*=/i.test(all)) problems.push('不得注入外部脚本');
  if (problems.length > 0) {
    const err = new Error(`云端前端源校验失败：${problems.join('; ')}`);
    err.problems = problems;
    throw err;
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const templatePath = join(root, 'web/template.html');
  const stylesPath = join(root, 'web/styles.css');
  const appPath = join(root, 'web/app.js');
  for (const p of [templatePath, stylesPath, appPath]) {
    if (!existsSync(p)) throw new Error(`缺少云端前端源：${posix.relative(root.split('\\').join('/'), p.split('\\').join('/'))}`);
  }
  const template = normalizeNewlines(readFileSync(templatePath, 'utf8'));
  const styles = normalizeNewlines(readFileSync(stylesPath, 'utf8'))
    .replace(/;\}/g, '}')
    .replace(/ !important/g, '!important')
    .replace(/@media\s*\(/g, '@media(')
    .replace(/:\s+/g, ':')
    .replace(/;\s+/g, ';')
    .replace(/\s*\{\s*/g, '{')
    .replace(/\s*\}\s*/g, '}')
    .replace(/\s*,\s*/g, ',')
    .replace(/\s*>\s*/g, '>');
  const app = normalizeNewlines(readFileSync(appPath, 'utf8'));
  assertCloudSources(template, styles, app);
  // T-100 首屏脚本切分：/*__CLOUD_LAZY_START__*/ … /*__CLOUD_LAZY_END__*/ 之间的非首屏模块
  // 输出为 <script type="text/plain" data-lazy-block="cloud"> 惰性块，由首屏引导器按需注入执行。
  const LAZY_START = '/*__CLOUD_LAZY_START__*/';
  const LAZY_END = '/*__CLOUD_LAZY_END__*/';
  const ls = app.indexOf(LAZY_START);
  const le = app.indexOf(LAZY_END);
  if (ls < 0 || le < 0 || le <= ls) throw new Error('云端 app.js 缺少惰性切分标记');
  const bootSource = `${app.slice(0, ls)}\n${app.slice(le + LAZY_END.length)}`.trim();
  const lazySource = `'use strict';\n${app.slice(ls + LAZY_START.length, le).trim()}\n`;
  if (/__CLOUD_LAZY_(START|END)__/.test(bootSource) || /__CLOUD_LAZY_(START|END)__/.test(lazySource)) {
    throw new Error('云端惰性切分标记残留');
  }
  const scriptSafe = prepareCloudScript(bootSource).replace(/<\/script/gi, '<\\/script');
  const lazySafe = prepareCloudScript(lazySource).replace(/<\/script/gi, '<\\/script');
  const lazyHtml = `<script type="text/plain" data-lazy-block="cloud" id="cloudLazyCode">\n${lazySafe}\n</script>`;
  let html = template
    .replace('/*__CLOUD_STYLES__*/', () => styles)
    .replace('/*__CLOUD_APP__*/', () => scriptSafe)
    .replace('<!--__CLOUD_LAZY__-->', () => lazyHtml);
  if (html.includes('/*__CLOUD_STYLES__*/') || html.includes('/*__CLOUD_APP__*/') || html.includes('<!--__CLOUD_LAZY__-->')) {
    throw new Error('云端模板占位符替换失败');
  }
  const withoutDoiResolverHtml = html.replace(/https:\/\/doi\.org\//g, '');
  if (/https?:\/\//i.test(withoutDoiResolverHtml)) throw new Error('构建产物疑似包含外部 URL（DOI 解析链接除外）');
  mkdirSync(dirname(args.out), { recursive: true });
  writeFileSync(args.out, html, 'utf8');
  const bytes = Buffer.byteLength(html, 'utf8');
  const sha256 = createHash('sha256').update(html, 'utf8').digest('hex');
  console.log(JSON.stringify({
    ok: true,
    out: posix.relative(root.split('\\').join('/'), args.out.split('\\').join('/')),
    bytes,
    sha256,
    csp: { connectSrc: "'self'", defaultSrc: "'none'" },
    sources: { template: 'web/template.html', styles: 'web/styles.css', app: 'web/app.js' }
  }, null, 2));
}

main();
