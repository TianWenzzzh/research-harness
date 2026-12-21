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
    .replace(/, /g, ',');
  const app = normalizeNewlines(readFileSync(appPath, 'utf8'));
  assertCloudSources(template, styles, app);
  const scriptSafe = compactInlineScript(app).replace(/<\/script/gi, '<\\/script');
  let html = template
    .replace('/*__CLOUD_STYLES__*/', () => styles)
    .replace('/*__CLOUD_APP__*/', () => scriptSafe);
  if (html.includes('/*__CLOUD_STYLES__*/') || html.includes('/*__CLOUD_APP__*/')) {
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
