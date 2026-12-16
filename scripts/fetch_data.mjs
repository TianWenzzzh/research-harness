// T-05：UCI Student Performance 数据来源抓取与离线校验（零依赖、纯 Node 内置模块）
// 用法：
//   node scripts/fetch_data.mjs verify  # 离线校验已提交副本与 public-samples 来源 JSON（CI 使用）
//   node scripts/fetch_data.mjs fetch   # 联网重新下载归档、校验哈希/字节/行列数，并按许可证写入数据副本
// 若本机需经 HTTP(S) 代理联网：NODE_USE_ENV_PROXY=1 node scripts/fetch_data.mjs fetch
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve, isAbsolute, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';

export const MANIFEST_REL = 'public-samples/uci-student-performance.source.json';

export function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function isSafeMemberName(name) {
  if (typeof name !== 'string' || name.length === 0) return false;
  if (name.startsWith('/') || name.startsWith('\\') || isAbsolute(name)) return false;
  if (name.includes('\\')) return false;
  return !name.split('/').includes('..');
}

// 读取 ZIP 中央目录并解压成员（支持 stored=0 与 deflate=8），校验大小与 CRC32。
export function parseZip(buffer) {
  if (!Buffer.isBuffer(buffer)) throw new Error('ZIP 输入必须是 Buffer');
  let eocd = -1;
  const min = Math.max(0, buffer.length - 22 - 0xffff);
  for (let i = buffer.length - 22; i >= min; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('ZIP 缺少中央目录结束记录（EOCD）');
  const count = buffer.readUInt16LE(eocd + 10);
  const cdOffset = buffer.readUInt32LE(eocd + 16);
  if (cdOffset === 0xffffffff) throw new Error('暂不支持 ZIP64');
  if (cdOffset >= buffer.length) throw new Error('ZIP 中央目录偏移越界');

  const members = [];
  let p = cdOffset;
  for (let n = 0; n < count; n++) {
    if (p + 46 > buffer.length || buffer.readUInt32LE(p) !== 0x02014b50) {
      throw new Error(`ZIP 中央目录条目损坏（第 ${n + 1} 项）`);
    }
    const method = buffer.readUInt16LE(p + 10);
    const crc = buffer.readUInt32LE(p + 16);
    const compSize = buffer.readUInt32LE(p + 20);
    const uncompSize = buffer.readUInt32LE(p + 24);
    const nameLen = buffer.readUInt16LE(p + 28);
    const extraLen = buffer.readUInt16LE(p + 30);
    const commentLen = buffer.readUInt16LE(p + 32);
    const localOffset = buffer.readUInt32LE(p + 42);
    const name = buffer.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    if (!isSafeMemberName(name)) throw new Error(`ZIP 成员路径不安全：${name}`);
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`ZIP 本地文件头损坏：${name}`);
    }
    const localNameLen = buffer.readUInt16LE(localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buffer.length) throw new Error(`ZIP 成员数据越界：${name}`);
    const comp = buffer.subarray(dataStart, dataEnd);
    let data;
    if (method === 0) data = Buffer.from(comp);
    else if (method === 8) data = zlib.inflateRawSync(comp);
    else throw new Error(`ZIP 成员 ${name} 使用了不支持的压缩方法 ${method}`);
    if (data.length !== uncompSize) throw new Error(`ZIP 成员 ${name} 解压后大小不一致`);
    if (typeof zlib.crc32 === 'function' && zlib.crc32(data) !== crc) {
      throw new Error(`ZIP 成员 ${name} CRC32 校验失败`);
    }
    members.push({ name, method, size: data.length, data });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return members;
}

function splitDelimited(line, delimiter) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function csvStats(buf, delimiter = ';') {
  let text = buf.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.split(/\r?\n/).filter((line) => line.length > 0);
  if (lines.length === 0) return { rows: 0, columns: 0 };
  return { rows: lines.length - 1, columns: splitDelimited(lines[0], delimiter).length };
}

function isSafeDataPath(rel) {
  if (typeof rel !== 'string' || rel.length === 0) return false;
  if (isAbsolute(rel)) return false;
  const norm = normalize(rel).split(sep).join('/');
  return norm.startsWith('src/data/') && !norm.split('/').includes('..');
}

// 校验清单中所有 committed=true 的副本文件：存在性、字节、SHA-256、CSV 行列数、再分发许可。
export function verifyManifestFiles(manifest, { root }) {
  const problems = [];
  if (!manifest || typeof manifest !== 'object') return { ok: false, filesVerified: 0, problems: ['来源清单不是 JSON 对象'] };
  if (!Array.isArray(manifest.files)) return { ok: false, filesVerified: 0, problems: ['来源清单缺少 files 数组'] };
  const committed = manifest.files.filter((f) => f.committed === true);
  if (committed.length > 0 && manifest.license?.redistributionAllowed !== true) {
    problems.push('许可证不允许再分发（license.redistributionAllowed !== true），但来源清单标记了 committed 数据副本');
  }
  let filesVerified = 0;
  for (const file of committed) {
    const before = problems.length;
    const label = file.path || file.member || '(未命名)';
    if (!isSafeDataPath(file.path)) {
      problems.push(`数据副本路径不合法（必须位于 src/data/ 下）：${label}`);
      continue;
    }
    const abs = join(root, file.path);
    if (!existsSync(abs)) {
      problems.push(`缺失数据副本：${label}`);
      continue;
    }
    const buf = readFileSync(abs);
    if (buf.length !== file.bytes) {
      problems.push(`文件字节不一致：${label} 期望 ${file.bytes} 实际 ${buf.length}`);
    }
    const actualHash = sha256Hex(buf);
    if (actualHash !== file.sha256) {
      problems.push(`sha256 不一致：${label} 期望 ${file.sha256} 实际 ${actualHash}`);
    }
    if (/\.csv$/i.test(file.path) && (typeof file.rows === 'number' || typeof file.columns === 'number')) {
      const stats = csvStats(buf, file.delimiter || ';');
      if (typeof file.rows === 'number' && stats.rows !== file.rows) {
        problems.push(`CSV 行数不一致：${label} 期望 ${file.rows} 实际 ${stats.rows}`);
      }
      if (typeof file.columns === 'number' && stats.columns !== file.columns) {
        problems.push(`CSV 列数不一致：${label} 期望 ${file.columns} 实际 ${stats.columns}`);
      }
    }
    if (problems.length === before) filesVerified++;
  }
  return { ok: problems.length === 0, filesVerified, problems };
}

export function verifyCommittedData({ root }) {
  const manifestPath = join(root, MANIFEST_REL);
  if (!existsSync(manifestPath)) {
    return { ok: false, manifest: MANIFEST_REL, filesVerified: 0, problems: [`缺少来源清单：${MANIFEST_REL}`] };
  }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    return { ok: false, manifest: MANIFEST_REL, filesVerified: 0, problems: [`来源清单 JSON 解析失败：${err.message}`] };
  }
  const problems = [];
  if (manifest.verification?.status !== 'verified') {
    problems.push('来源清单 verification.status 不是 verified');
  }
  const res = verifyManifestFiles(manifest, { root });
  return {
    ok: problems.length === 0 && res.ok,
    manifest: MANIFEST_REL,
    filesVerified: res.filesVerified,
    problems: [...problems, ...res.problems]
  };
}

function checkFileAgainstManifest(buf, file, origin) {
  const problems = [];
  const label = `${origin}::${file.member || file.path}`;
  if (buf.length !== file.bytes) {
    problems.push(`${label} 字节不一致：期望 ${file.bytes} 实际 ${buf.length}`);
  }
  const actualHash = sha256Hex(buf);
  if (actualHash !== file.sha256) {
    problems.push(`${label} sha256 不一致：期望 ${file.sha256} 实际 ${actualHash}`);
  }
  if (/\.csv$/i.test(file.member || file.path || '') && (typeof file.rows === 'number' || typeof file.columns === 'number')) {
    const stats = csvStats(buf, file.delimiter || ';');
    if (typeof file.rows === 'number' && stats.rows !== file.rows) {
      problems.push(`${label} 行数不一致：期望 ${file.rows} 实际 ${stats.rows}`);
    }
    if (typeof file.columns === 'number' && stats.columns !== file.columns) {
      problems.push(`${label} 列数不一致：期望 ${file.columns} 实际 ${stats.columns}`);
    }
  }
  return problems;
}

// 联网：下载原始归档并逐层校验（归档 → 嵌套 student.zip → 成员），全部通过后按许可证写入副本。
export async function fetchDataset({ root, fetchImpl = globalThis.fetch } = {}) {
  const manifestPath = join(root, MANIFEST_REL);
  if (!existsSync(manifestPath)) {
    return { ok: false, problems: [`缺少来源清单：${MANIFEST_REL}`], written: [] };
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const url = manifest.archive?.url || manifest.repository?.downloadUrl;
  if (!url) return { ok: false, problems: ['来源清单缺少下载地址'], written: [] };
  if (typeof fetchImpl !== 'function') return { ok: false, problems: ['当前 Node 环境不支持 fetch'], written: [] };

  let resp;
  try {
    resp = await fetchImpl(url, { redirect: 'follow' });
  } catch (err) {
    const hint = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy
      ? '；检测到代理环境变量，可尝试 NODE_USE_ENV_PROXY=1 node scripts/fetch_data.mjs fetch'
      : '';
    return { ok: false, problems: [`下载请求失败：${err.cause?.code || err.message}（${url}）${hint}`], written: [] };
  }
  if (!resp.ok) return { ok: false, problems: [`下载失败：HTTP ${resp.status} ${url}`], written: [] };
  const archiveBuf = Buffer.from(await resp.arrayBuffer());
  const problems = [];
  if (archiveBuf.length !== manifest.archive.bytes) {
    problems.push(`归档字节不一致：期望 ${manifest.archive.bytes} 实际 ${archiveBuf.length}`);
  }
  const archiveHash = sha256Hex(archiveBuf);
  if (archiveHash !== manifest.archive.sha256) {
    problems.push(`归档 sha256 不一致：期望 ${manifest.archive.sha256} 实际 ${archiveHash}`);
  }
  if (problems.length > 0) return { ok: false, problems, written: [] };

  let outerMembers;
  try {
    outerMembers = parseZip(archiveBuf);
  } catch (err) {
    return { ok: false, problems: [`归档解析失败：${err.message}`], written: [] };
  }
  const nestedMeta = manifest.nestedArchive;
  if (!nestedMeta?.member) return { ok: false, problems: ['来源清单缺少 nestedArchive.member'], written: [] };
  const nestedEntry = outerMembers.find((m) => m.name === nestedMeta.member);
  if (!nestedEntry) return { ok: false, problems: [`归档缺少嵌套成员：${nestedMeta.member}`], written: [] };
  if (nestedEntry.data.length !== nestedMeta.bytes) {
    problems.push(`嵌套归档字节不一致：期望 ${nestedMeta.bytes} 实际 ${nestedEntry.data.length}`);
  }
  const nestedHash = sha256Hex(nestedEntry.data);
  if (nestedHash !== nestedMeta.sha256) {
    problems.push(`嵌套归档 sha256 不一致：期望 ${nestedMeta.sha256} 实际 ${nestedHash}`);
  }
  if (problems.length > 0) return { ok: false, problems, written: [] };

  let nestedMembers;
  try {
    nestedMembers = parseZip(nestedEntry.data);
  } catch (err) {
    return { ok: false, problems: [`嵌套归档解析失败：${err.message}`], written: [] };
  }
  const byName = new Map(nestedMembers.map((m) => [m.name, m]));
  const verifiedBuffers = [];
  for (const file of manifest.files || []) {
    const member = byName.get(file.member);
    if (!member) {
      problems.push(`嵌套归档缺少成员：${file.member}`);
      continue;
    }
    const fileProblems = checkFileAgainstManifest(member.data, file, 'archive');
    if (fileProblems.length > 0) {
      problems.push(...fileProblems);
      continue;
    }
    verifiedBuffers.push({ file, data: member.data });
  }
  if (problems.length > 0) return { ok: false, problems, written: [] };

  const written = [];
  if (manifest.license?.redistributionAllowed === true) {
    for (const { file, data } of verifiedBuffers) {
      if (file.committed !== true) continue;
      if (!isSafeDataPath(file.path)) {
        problems.push(`数据副本路径不合法（必须位于 src/data/ 下）：${file.path}`);
        continue;
      }
      const dest = join(root, file.path);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, data);
      written.push(file.path);
    }
    const post = verifyCommittedData({ root });
    for (const p of post.problems) if (!problems.includes(p)) problems.push(p);
  }
  return {
    ok: problems.length === 0,
    source: url,
    archive: { bytes: archiveBuf.length, sha256: archiveHash },
    nestedArchive: { member: nestedMeta.member, bytes: nestedEntry.data.length, sha256: nestedHash },
    written,
    redistributionAllowed: manifest.license?.redistributionAllowed === true,
    note: manifest.license?.redistributionAllowed === true
      ? '许可证允许再分发（CC BY 4.0），已按清单写入并复核副本'
      : '许可证不允许再分发：仅完成下载校验，未写入数据副本',
    problems
  };
}

const isCli = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (isCli) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const cmd = process.argv[2] || 'verify';
  if (cmd === 'verify') {
    const result = verifyCommittedData({ root });
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  } else if (cmd === 'fetch') {
    const result = await fetchDataset({ root });
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  } else {
    console.error('用法：node scripts/fetch_data.mjs <verify|fetch>');
    process.exit(2);
  }
}
