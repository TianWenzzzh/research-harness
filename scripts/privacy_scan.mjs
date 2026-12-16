// 隐私/凭据扫描：排除 .git、node_modules、private、dist、release 与二进制文件
// 用法：node scripts/privacy_scan.mjs
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TEXT_EXT = new Set(['.md', '.txt', '.js', '.mjs', '.cjs', '.json', '.html', '.css', '.yml', '.yaml', '.csv', '.gitignore', '']);
const SKIP_DIRS = new Set(['.git', 'node_modules', 'private', 'dist', 'release', 'screenshots-local']);
const MAX_BYTES = 2 * 1024 * 1024;

const RULES = [
  { kind: 'session_marker', re: /\.T\(20\d{2}\/\d{1,2}\/\d{1,2} /, note: '疑似完整 Session ID 片段' },
  { kind: 'session_marker', re: /no_trace_[a-z0-9]{8,}/i, note: '疑似 TRAE Session 标识' },
  { kind: 'phone', re: /(?<![\d.,])1[3-9]\d{9}(?![\d.,])/, note: '疑似中国大陆手机号' },
  { kind: 'id_number', re: /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/, note: '疑似 18 位身份证号' },
  { kind: 'secret', re: /(?:secret[_-]?key|access[_-]?token|api[_-]?key|password)\s*[:=]\s*\S+/i, note: '疑似密钥/令牌赋值' },
  { kind: 'secret', re: /Bearer\s+[A-Za-z0-9._-]{20,}/, note: '疑似 Bearer 令牌' },
  { kind: 'private_key', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, note: '疑似私钥' }
];

function walk(dir, root, out) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, root, out);
    else if (st.size <= MAX_BYTES) {
      const ext = extname(name).toLowerCase();
      if (TEXT_EXT.has(ext)) out.push({ full, rel: relative(root, full).split('\\').join('/') });
    }
  }
}

export function scanRepository(root) {
  const files = [];
  walk(root, root, files);
  const findings = [];
  for (const f of files) {
    let text;
    try { text = readFileSync(f.full, 'utf8'); } catch { continue; }
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const lines = text.split(/\r?\n/);
    for (const rule of RULES) {
      for (let i = 0; i < lines.length; i++) {
        if (rule.re.test(lines[i])) findings.push({ file: f.rel, line: i + 1, kind: rule.kind, note: rule.note });
      }
    }
  }
  return { ok: findings.length === 0, filesScanned: files.length, findings };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const result = scanRepository(root);
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}
