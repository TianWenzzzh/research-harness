// T-97 可复跑发布脚本（默认 dry-run；需显式 --execute 才触碰服务器）。
// 前置：本地 release/site 指纹与文档一致；SSH 可用（密钥/agent 或 ssh config）；远端目标路径可写；不改 Caddy/密钥。
// 用法：
//   node scripts/deploy_release.mjs                         # 只打印计划与本地指纹校验
//   node scripts/deploy_release.mjs --execute               # 备份→上传→原子替换→重启→curl 校验
//   node scripts/deploy_release.mjs --execute --stamp 20261221T000000Z
// 环境：可用 --host/--site-dir/--cloud-release/--service/--public-base 覆盖默认值。
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

const EXPECTED = {
  site: { file: 'site/index.html', bytes: 32924, sha256: 'f2ef20cdc01250d87eeb262c57fe6911ec23f6c619b07e37b5feb4bdcea17327' },
  harness: { file: 'release/study-agent-harness.html', bytes: 925829, sha256: 'fe57c77a962b2c33c5fdc15fe95bb64cf0326b7d6f2baf24c3e0043bc0948dad' },
  cloud: { file: 'release/study-agent-cloud.html', bytes: 294813, sha256: '2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09' },
  legacy: { file: 'release/study-agent.html', bytes: 699675, sha256: '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba' }
};

function parseArgs(argv) {
  const a = { execute: false, host: 'root@47.114.38.125', siteDir: '/opt/caddy/config/study-agent', cloudRelease: '/opt/study-agent/release/study-agent-cloud.html', service: 'study-agent-cloud', publicBase: 'http://47.114.38.125', landingPath: '/study/', stamp: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    if (k === '--execute') a.execute = true;
    else if (k === '--host') a.host = argv[++i];
    else if (k === '--site-dir') a.siteDir = argv[++i];
    else if (k === '--cloud-release') a.cloudRelease = argv[++i];
    else if (k === '--service') a.service = argv[++i];
    else if (k === '--public-base') a.publicBase = argv[++i];
    else if (k === '--landing-path') a.landingPath = argv[++i];
    else if (k === '--stamp') a.stamp = argv[++i];
    else if (k === '--help' || k === '-h') { console.log('用法见脚本头部注释'); process.exit(0); }
    else { console.error('未知参数：' + k); process.exit(2); }
  }
  for (const [k, v] of [['siteDir', a.siteDir], ['cloudRelease', a.cloudRelease], ['service', a.service]]) {
    if (!/^\/?[A-Za-z0-9_./-]+$/.test(String(v))) { console.error(`${k} 路径/名称不合法：${v}`); process.exit(2); }
  }
  return a;
}

function localCheck() {
  const problems = [];
  const out = {};
  for (const [k, e] of Object.entries(EXPECTED)) {
    const p = join(root, e.file);
    if (!existsSync(p)) { problems.push(`缺少 ${e.file}`); continue; }
    const buf = readFileSync(p);
    const info = { file: e.file, bytes: buf.length, sha256: sha(buf) };
    if (info.bytes !== e.bytes || info.sha256 !== e.sha256) problems.push(`${e.file} 指纹不符：${info.bytes} ${info.sha256}（期望 ${e.bytes} ${e.sha256}）`);
    out[k] = info;
  }
  return { problems, info: out };
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  return { code: r.status, stdout: (r.stdout || '').trim(), stderr: (r.stderr || '').trim(), error: r.error ? String(r.error.message || r.error) : null };
}

async function fetchFingerprint(url) {
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000) });
    if (!res.ok) return { url, ok: false, status: res.status, error: 'HTTP ' + res.status };
    const buf = Buffer.from(await res.arrayBuffer());
    return { url, ok: true, status: res.status, bytes: buf.length, sha256: sha(buf) };
  } catch (e) {
    return { url, ok: false, status: 0, error: String(e && e.message ? e.message : e) };
  }
}

async function fetchWithRetry(url, expected, attempts = 15, delayMs = 1000) {
  let last = null;
  for (let i = 0; i < attempts; i += 1) {
    last = await fetchFingerprint(url);
    if (last.ok && last.bytes === expected.bytes && last.sha256 === expected.sha256) return last;
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, delayMs));
  }
  return last;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const stamp = args.stamp || new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const local = localCheck();
  console.log(JSON.stringify({ mode: args.execute ? 'execute' : 'dry-run', target: { host: args.host, siteDir: args.siteDir, cloudRelease: args.cloudRelease, service: args.service, publicBase: args.publicBase }, stamp, local }, null, 2));
  if (local.problems.length > 0) { console.error('本地指纹校验失败：' + local.problems.join('；')); process.exit(1); }
  if (!args.execute) {
    console.error('DRY-RUN：未连接服务器、未改任何文件。加 --execute 执行；前置条件：SSH 可用、远端目录可写、未改 Caddy/密钥。');
    process.exit(0);
  }
  const pre = run('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', args.host, 'true']);
  if (pre.code !== 0) {
    console.error('SSH 前置检查失败：' + (pre.stderr || pre.error || 'exit ' + pre.code));
    console.error('未执行备份/上传/重启/线上校验；未修改 Caddy 或密钥。');
    process.exit(2);
  }
  const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
  const siteDir = args.siteDir.replace(/\/+$/, '');
  const backup = `set -e; STAMP=${q(stamp)}; cd ${q(siteDir)}; for f in index.html study-agent-harness.html study-agent.html; do if [ -f "$f" ]; then cp -a "$f" "$f.bak-$STAMP"; fi; done; CLOUD=${q(args.cloudRelease)}; if [ -f "$CLOUD" ]; then cp -a "$CLOUD" "$CLOUD.bak-$STAMP"; fi; echo BACKUP_OK:$STAMP`;
  let r = run('ssh', [args.host, backup]);
  if (r.code !== 0) { console.error('远端备份失败：' + (r.stderr || r.error)); process.exit(3); }
  console.log(r.stdout);
  const uploads = [
    [join(root, 'site/index.html'), `${siteDir}/index.html.new`],
    [join(root, 'release/study-agent-harness.html'), `${siteDir}/study-agent-harness.html.new`],
    [join(root, 'release/study-agent-harness.html'), `${siteDir}/study-agent.html.new`],
    [join(root, 'release/study-agent-cloud.html'), `${args.cloudRelease}.new`]
  ];
  for (const [src, dst] of uploads) {
    r = run('scp', ['-q', src, `${args.host}:${dst}`]);
    if (r.code !== 0) { console.error('上传失败：' + dst + ' ' + (r.stderr || r.error)); console.error(`回滚：远端用 *.bak-${stamp} 恢复`); process.exit(4); }
  }
  const apply = `set -e; cd ${q(siteDir)}; mv -f index.html.new index.html; mv -f study-agent-harness.html.new study-agent-harness.html; mv -f study-agent.html.new study-agent.html; mv -f ${q(args.cloudRelease + '.new')} ${q(args.cloudRelease)}; systemctl restart ${q(args.service)}; echo APPLY_OK`;
  r = run('ssh', [args.host, apply]);
  if (r.code !== 0) { console.error('应用/重启失败：' + (r.stderr || r.error)); console.error(`回滚：按 docs/qa/t-97-release-audit.md 使用 *.bak-${stamp}`); process.exit(5); }
  console.log(r.stdout);
  const base = args.publicBase.replace(/\/+$/, '');
  const landingPath = args.landingPath.startsWith('/') ? args.landingPath : '/' + args.landingPath;
  if (!/^\/[A-Za-z0-9_./-]*$/.test(landingPath)) { console.error(`landingPath 不合法：${landingPath}`); process.exit(2); }
  const exp = [EXPECTED.site, EXPECTED.harness, EXPECTED.harness, EXPECTED.cloud];
  // 重启后服务/Caddy 可能有短暂 502：逐个 URL 重试到指纹匹配或超时（约 15s），避免误报失败。
  const verify = await Promise.all([
    fetchWithRetry(base + landingPath, exp[0]),
    fetchWithRetry(base + '/harness', exp[1]),
    fetchWithRetry(base + '/study-agent.html', exp[2]),
    fetchWithRetry(base + '/cloud', exp[3])
  ]);
  const checks = verify.map((v, i) => ({ ...v, expected: { bytes: exp[i].bytes, sha256: exp[i].sha256 }, match: v.ok && v.bytes === exp[i].bytes && v.sha256 === exp[i].sha256 }));
  console.log(JSON.stringify({ verify: checks }, null, 2));
  if (!checks.every((c) => c.match)) {
    console.error(`线上校验不一致；回滚：使用远端 *.bak-${stamp} 恢复并 systemctl restart ${args.service}`);
    process.exit(6);
  }
  const health = await fetch(base + '/api/healthz', { signal: AbortSignal.timeout(10000) }).then((res) => ({ status: res.status })).catch((e) => ({ status: 0, error: String(e.message || e) }));
  console.log(JSON.stringify({ health }, null, 2));
  console.log('DEPLOY_OK');
}

main().catch((e) => { console.error(String(e && e.stack ? e.stack : e)); process.exit(1); });
