'use strict';
// T-05 数据来源契约测试：来源 JSON、离线校验、篡改检测、ZIP 解析与 check.mjs 集成。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const MANIFEST_REL = 'public-samples/uci-student-performance.source.json';
const loadManifest = () => JSON.parse(fs.readFileSync(path.join(root, MANIFEST_REL), 'utf8'));
const loadScript = () => import(pathToFileURL(path.join(root, 'scripts/fetch_data.mjs')).href);
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const EXPECTED_HEADER = [
  'school', 'sex', 'age', 'address', 'famsize', 'Pstatus', 'Medu', 'Fedu', 'Mjob', 'Fjob',
  'reason', 'guardian', 'traveltime', 'studytime', 'failures', 'schoolsup', 'famsup', 'paid',
  'activities', 'nursery', 'higher', 'internet', 'romantic', 'famrel', 'freetime', 'goout',
  'Dalc', 'Walc', 'health', 'absences', 'G1', 'G2', 'G3'
];
const DIRECT_IDENTIFIER_COLUMNS = ['name', 'student_name', 'email', 'phone', 'mobile', 'student_id', 'id_card', 'cpf'];

// 生成最小 ZIP（支持 method 0 stored 与 method 8 deflate），仅用于离线单测 ZIP 解析器。
function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const method = entry.method ?? 0;
    const raw = entry.data;
    const comp = method === 8 ? zlib.deflateRawSync(raw) : raw;
    const crc = zlib.crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, comp);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);

    offset += local.length + name.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, cd, eocd]);
}

function copyCommittedFiles(manifest, targetRoot, { tamper } = {}) {
  for (const file of manifest.files.filter((f) => f.committed)) {
    const dest = path.join(targetRoot, file.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    let buf = fs.readFileSync(path.join(root, file.path));
    if (tamper === file.member) {
      buf = Buffer.from(buf);
      buf[0] = buf[0] === 0x61 ? 0x62 : 0x61;
    }
    fs.writeFileSync(dest, buf);
  }
  const manifestDest = path.join(targetRoot, MANIFEST_REL);
  fs.mkdirSync(path.dirname(manifestDest), { recursive: true });
  fs.writeFileSync(manifestDest, JSON.stringify(manifest, null, 2));
}

test('T-05 来源 JSON 记录来源、获取日期、许可证、字节与 SHA-256', () => {
  const m = loadManifest();
  assert.equal(m.id, 'uci-student-performance');
  assert.equal(m.category, 'real_public');
  assert.equal(m.title, 'Student Performance');
  assert.equal(m.year, 2008);
  assert.ok(m.authors.includes('Paulo Cortez'));
  assert.equal(m.repository.datasetId, 320);
  assert.equal(m.repository.landingPage, 'https://archive.ics.uci.edu/dataset/320/student+performance');
  assert.equal(m.repository.downloadUrl, 'https://archive.ics.uci.edu/static/public/320/student+performance.zip');
  assert.equal(m.repository.doi, '10.24432/C5TG7T');
  assert.match(m.citation, /Cortez, P\. \(2008\)/);
  assert.match(m.citation, /10\.24432\/C5TG7T/);
  assert.match(m.retrievedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.match(m.verifiedAt, /^\d{4}-\d{2}-\d{2}/);

  assert.equal(m.license.spdx, 'CC-BY-4.0');
  assert.equal(m.license.redistributionAllowed, true);
  assert.equal(m.license.attributionRequired, true);
  assert.match(m.license.url, /^https:\/\/creativecommons\.org\/licenses\/by\/4\.0\//);
  assert.equal(m.license.evidenceUrl, m.repository.landingPage);
  assert.match(m.license.note, /CC BY 4\.0/);

  assert.equal(m.verification.status, 'verified');
  assert.match(m.verification.command, /scripts\/fetch_data\.mjs fetch/);
  assert.match(m.verification.offlineCommand, /scripts\/fetch_data\.mjs verify/);

  assert.equal(m.archive.bytes, 40735);
  assert.match(m.archive.sha256, /^[0-9a-f]{64}$/);
  assert.equal(m.archive.committed, false);
  assert.equal(m.nestedArchive.member, 'student.zip');
  assert.equal(m.nestedArchive.bytes, 20478);
  assert.match(m.nestedArchive.sha256, /^[0-9a-f]{64}$/);

  const files = Object.fromEntries(m.files.map((f) => [f.member, f]));
  assert.equal(files['student-mat.csv'].rows, 395);
  assert.equal(files['student-mat.csv'].columns, 33);
  assert.equal(files['student-por.csv'].rows, 649);
  assert.equal(files['student-por.csv'].columns, 33);
  for (const f of m.files) {
    assert.ok(f.bytes > 0, `${f.member} bytes`);
    assert.match(f.sha256, /^[0-9a-f]{64}$/, `${f.member} sha256`);
    assert.equal(f.committed, true, `${f.member} committed`);
    assert.ok(f.path.startsWith('src/data/uci-student-performance/'), `${f.member} path`);
  }

  assert.ok(Array.isArray(m.limitations) && m.limitations.length >= 3);
  const limitations = m.limitations.join('\n');
  assert.match(limitations, /因果/);
  assert.match(limitations, /葡萄牙|两所/);
  assert.match(limitations, /395|649/);
  assert.equal(m.privacy.directIdentifiers, false);
  assert.ok(m.privacy.note.length > 10);
});

test('T-05 内置数据副本与来源 JSON 的字节、SHA-256、行数、列数一致', async () => {
  const { verifyCommittedData } = await loadScript();
  const manifest = loadManifest();
  const result = verifyCommittedData({ root });
  assert.equal(result.ok, true, JSON.stringify(result.problems));
  assert.equal(result.filesVerified, manifest.files.length);
  for (const file of manifest.files) {
    const abs = path.join(root, file.path);
    const buf = fs.readFileSync(abs);
    assert.equal(buf.length, file.bytes, `${file.member} bytes`);
    assert.equal(sha256(buf), file.sha256, `${file.member} sha256`);
  }
  for (const member of ['student-mat.csv', 'student-por.csv']) {
    const file = manifest.files.find((f) => f.member === member);
    const lines = fs.readFileSync(path.join(root, file.path), 'utf8').trimEnd().split(/\r?\n/);
    const header = lines[0].split(';').map((s) => s.replace(/^"|"$/g, ''));
    assert.deepEqual(header, EXPECTED_HEADER, `${member} 列名必须与数据字典一致`);
    assert.equal(lines.length - 1, file.rows, `${member} 行数`);
    assert.equal(header.length, file.columns, `${member} 列数`);
    for (const col of DIRECT_IDENTIFIER_COLUMNS) {
      assert.ok(!header.map((h) => h.toLowerCase()).includes(col), `${member} 不应含直接身份标识列 ${col}`);
    }
  }
});

test('T-05 许可证允许再分发才可提交数据副本；大文件不得入库', () => {
  const manifest = loadManifest();
  assert.equal(manifest.license.redistributionAllowed, true);
  const dataDir = path.join(root, 'src/data/uci-student-performance');
  const names = fs.readdirSync(dataDir);
  assert.ok(!names.some((n) => /\.zip$/i.test(n)), '不得提交 zip 归档');
  let total = 0;
  for (const name of names) {
    const full = path.join(dataDir, name);
    const st = fs.statSync(full);
    assert.ok(st.isFile());
    assert.ok(st.size <= 128 * 1024, `${name} 单文件不得超过 128KB`);
    total += st.size;
  }
  assert.ok(total <= 256 * 1024, 'src/data 下 UCI 数据总大小不得超过 256KB');
});

test('T-05 校验函数能发现篡改、缺失与许可证不允许再分发的情况', async () => {
  const { verifyCommittedData } = await loadScript();
  const base = loadManifest();

  const tamperedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-data-tamper-'));
  try {
    copyCommittedFiles(base, tamperedRoot, { tamper: 'student-mat.csv' });
    const res = verifyCommittedData({ root: tamperedRoot });
    assert.equal(res.ok, false);
    assert.ok(res.problems.some((p) => /sha256/i.test(p) && /student-mat\.csv/.test(p)), JSON.stringify(res.problems));
  } finally {
    fs.rmSync(tamperedRoot, { recursive: true, force: true });
  }

  const missingRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-data-missing-'));
  try {
    fs.mkdirSync(path.dirname(path.join(missingRoot, MANIFEST_REL)), { recursive: true });
    fs.writeFileSync(path.join(missingRoot, MANIFEST_REL), JSON.stringify(base, null, 2));
    const res = verifyCommittedData({ root: missingRoot });
    assert.equal(res.ok, false);
    assert.ok(res.problems.length >= base.files.filter((f) => f.committed).length);
  } finally {
    fs.rmSync(missingRoot, { recursive: true, force: true });
  }

  const noLicenseRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-data-nolicense-'));
  try {
    const noLicense = JSON.parse(JSON.stringify(base));
    noLicense.license.redistributionAllowed = false;
    copyCommittedFiles(noLicense, noLicenseRoot);
    const res = verifyCommittedData({ root: noLicenseRoot });
    assert.equal(res.ok, false);
    assert.ok(res.problems.some((p) => /许可|再分发/.test(p)), JSON.stringify(res.problems));
  } finally {
    fs.rmSync(noLicenseRoot, { recursive: true, force: true });
  }
});

test('T-05 ZIP 解析器支持 stored 与 deflate 成员（离线）', async () => {
  const { parseZip } = await loadScript();
  const mat = Buffer.from('school;sex\n"GP";"F"\n');
  const por = Buffer.from('school;sex\n"GP";"M"\n');
  const zip = buildZip([
    { name: 'student-mat.csv', data: mat, method: 0 },
    { name: 'student-por.csv', data: por, method: 8 }
  ]);
  const members = parseZip(zip);
  assert.deepEqual(members.map((m) => m.name).sort(), ['student-mat.csv', 'student-por.csv']);
  assert.deepEqual(members.find((m) => m.name === 'student-mat.csv').data, mat);
  assert.deepEqual(members.find((m) => m.name === 'student-por.csv').data, por);

  const nested = buildZip([{ name: 'student.zip', data: zip, method: 0 }]);
  const outer = parseZip(nested);
  assert.equal(outer.length, 1);
  assert.equal(outer[0].name, 'student.zip');
  assert.deepEqual(outer[0].data, zip);
});

test('T-05 scripts/check.mjs 集成数据来源离线校验', () => {
  const out = execFileSync(process.execPath, ['scripts/check.mjs'], { cwd: root, encoding: 'utf8' });
  const report = JSON.parse(out);
  assert.equal(report.ok, true, JSON.stringify(report.problems));
  assert.equal(report.dataSource.ok, true);
  assert.equal(report.dataSource.manifest, MANIFEST_REL);
  assert.ok(report.dataSource.filesVerified >= 2);
  assert.deepEqual(report.dataSource.problems, []);
});
