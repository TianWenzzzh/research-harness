// 云端 P1 备份：SQLite VACUUM INTO 一致性快照 + files/ 复制 + manifest + 校验。
// 用法：node scripts/cloud_backup.mjs --data-dir <dir> [--out <dir>] [--verify]
import { existsSync, mkdirSync, readdirSync, statSync, readFileSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative, resolve, basename } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

function parseArgs(argv) {
  const args = {
    dataDir: process.env.DATA_DIR || join(root, 'var/cloud'),
    out: null,
    verify: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--data-dir') args.dataDir = resolve(argv[++i]);
    else if (argv[i] === '--out') args.out = resolve(argv[++i]);
    else if (argv[i] === '--verify') args.verify = true;
  }
  return args;
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function walkFiles(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(full, base, out);
    else if (st.isFile()) out.push({ rel: relative(base, full).split('\\').join('/'), bytes: st.size, sha256: sha256File(full) });
  }
  return out;
}

function utcStamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const srcDb = join(args.dataDir, 'cloud.sqlite');
  if (!existsSync(srcDb)) throw new Error(`找不到数据库：${srcDb}`);
  const outDir = args.out || join(args.dataDir, 'backups', utcStamp());
  mkdirSync(outDir, { recursive: true });
  const outDb = join(outDir, 'cloud.sqlite');
  if (existsSync(outDb)) rmSync(outDb, { force: true });

  const src = new DatabaseSync(srcDb);
  let integrity;
  try {
    src.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    integrity = src.prepare('PRAGMA integrity_check').all();
    const escaped = outDb.replace(/'/g, "''");
    src.exec(`VACUUM INTO '${escaped}'`);
  } finally {
    src.close();
  }

  const filesSrc = join(args.dataDir, 'files');
  let filesCount = 0;
  if (existsSync(filesSrc)) {
    cpSync(filesSrc, join(outDir, 'files'), { recursive: true });
    filesCount = walkFiles(join(outDir, 'files')).length;
  }
  const manifest = {
    schemaVersion: 'cloud-p1/0.1',
    createdAt: new Date().toISOString(),
    sourceDataDir: args.dataDir,
    database: { file: 'cloud.sqlite', bytes: statSync(outDb).size, sha256: sha256File(outDb) },
    files: {
      directory: existsSync(join(outDir, 'files')) ? 'files' : null,
      count: filesCount,
      entries: existsSync(join(outDir, 'files')) ? walkFiles(join(outDir, 'files')) : []
    },
    sourceIntegrity: integrity
  };
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  let verified = null;
  if (args.verify) {
    const checkDb = new DatabaseSync(outDb);
    let check;
    try {
      check = checkDb.prepare('PRAGMA integrity_check').all();
    } finally {
      checkDb.close();
    }
    const okIntegrity = Array.isArray(check) && check.length > 0 && String(check[0].integrity_check || '').toLowerCase() === 'ok';
    const manifestNow = JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8'));
    const dbHashOk = sha256File(outDb) === manifestNow.database.sha256;
    const entries = manifestNow.files?.entries ?? [];
    const filesOk = entries.every((entry) => {
      const abs = join(outDir, 'files', entry.rel);
      return existsSync(abs) && sha256File(abs) === entry.sha256 && statSync(abs).size === entry.bytes;
    });
    verified = { ok: okIntegrity && dbHashOk && filesOk, integrity: okIntegrity, dbHash: dbHashOk, files: filesOk, filesChecked: entries.length };
    if (!verified.ok) {
      console.log(JSON.stringify({ ok: false, outDir, verified, manifest }, null, 2));
      process.exit(1);
    }
  }
  console.log(JSON.stringify({
    ok: true,
    outDir,
    database: manifest.database,
    files: { count: manifest.files.count, directory: manifest.files.directory },
    verified
  }, null, 2));
}

try {
  main();
} catch (err) {
  console.error(JSON.stringify({ ok: false, error: err?.message || String(err) }, null, 2));
  process.exit(1);
}
