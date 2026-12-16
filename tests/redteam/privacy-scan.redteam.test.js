'use strict';
// 红队反例（T-04 · 独立断言）：校验仓库隐私/凭据扫描器本身能拦住真实泄露形态。
// 目的不是“测试全绿”，而是防止发布门禁的扫描器漏报。
// 说明：合成敏感串在临时目录运行时拼接生成，测试文件自身不写入可被扫描命中的字面量，
// 也不包含任何真实个人信息或凭据。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const repoRoot = path.resolve(__dirname, '../..');
const scannerUrl = pathToFileURL(path.join(repoRoot, 'scripts/privacy_scan.mjs')).href;

async function loadScanner() {
  return import(scannerUrl);
}

function withFixtureDir(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-redteam-privacy-'));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// 合成测试串（运行时拼接，避免在仓库文本中出现连续敏感形态）
const FAKE_PHONE = ['138', '0013', '8000'].join('');
const FAKE_ID = ['110105', '19491231', '123', '1'].join('');
const FAKE_SESSION_DOT_T = ['.T(', '2026/12/16', ' 09:30:00)'].join('');
const FAKE_SESSION_NO_TRACE = ['no', '_trace_', 'ab12cd34ef56'].join('');
const FAKE_API_ASSIGN = ['api', 'key', ':', 'sk', '-demo'].join('');
const FAKE_BEARER = ['Bearer', ' ', 'AbCdEfGhIjKlMnOpQrStUvWx'].join('');
const FAKE_PRIVATE_KEY_HEAD = ['-----BEGIN ', 'PRIVATE KEY', '-----'].join('');

test('RT-SCAN-01 手机号与 18 位证件号必须被扫描命中', async (t) => {
  const { scanRepository } = await loadScanner();
  const dir = withFixtureDir(t, {
    'leak/contact.md': `联系人：${FAKE_PHONE}\n证件号：${FAKE_ID}\n`
  });
  const res = scanRepository(dir);
  assert.equal(res.ok, false, '含手机号/证件号的夹具不应通过扫描');
  const kinds = new Set(res.findings.map((f) => f.kind));
  assert.ok(kinds.has('phone'), '未命中手机号规则');
  assert.ok(kinds.has('id_number'), '未命中证件号规则');
  for (const f of res.findings) {
    assert.equal(f.file, 'leak/contact.md', '命中文件路径应为仓库相对 POSIX 路径');
    assert.ok(f.line >= 1, '命中行号应 >= 1');
  }
});

test('RT-SCAN-02 Session 标识片段必须被扫描命中', async (t) => {
  const { scanRepository } = await loadScanner();
  const dir = withFixtureDir(t, {
    'notes/trace.txt': `工具输出：${FAKE_SESSION_DOT_T}\n标识：${FAKE_SESSION_NO_TRACE}\n`
  });
  const res = scanRepository(dir);
  assert.equal(res.ok, false, '含 Session 标识片段的夹具不应通过扫描');
  const sessionHits = res.findings.filter((f) => f.kind === 'session_marker');
  assert.ok(sessionHits.length >= 2, `应命中两类 Session 标记，实际 ${sessionHits.length}`);
});

test('RT-SCAN-03 凭据赋值、Bearer 令牌、私钥头必须被扫描命中', async (t) => {
  const { scanRepository } = await loadScanner();
  const dir = withFixtureDir(t, {
    'config/settings.md': `配置 ${FAKE_API_ASSIGN}\n请求头 ${FAKE_BEARER}\n${FAKE_PRIVATE_KEY_HEAD}\n`
  });
  const res = scanRepository(dir);
  assert.equal(res.ok, false, '含凭据/私钥头的夹具不应通过扫描');
  const kinds = new Set(res.findings.map((f) => f.kind));
  assert.ok(kinds.has('secret'), '未命中凭据赋值或 Bearer 规则');
  assert.ok(kinds.has('private_key'), '未命中私钥头规则');
});

test('RT-SCAN-04 良性科研文本不得误报', async (t) => {
  const { scanRepository } = await loadScanner();
  const cleanHash = '0'.repeat(64);
  const dir = withFixtureDir(t, {
    'docs/note.md': [
      '# 研究备忘',
      '',
      '日期：2026-12-16；版本：v0.2；样本量 n = 1044；相关系数 r = 0.24；p < 0.001。',
      `内容哈希（SHA-256）：${cleanHash}`,
      '数据来源：https://archive.ics.uci.edu/ （示例链接，仅作格式验证）',
      '缺失值处理：按字段成对删除，并在产物中记录 n。'
    ].join('\n')
  });
  const res = scanRepository(dir);
  assert.equal(res.ok, true, `良性文本被误报：${JSON.stringify(res.findings)}`);
  assert.equal(res.findings.length, 0);
});

test('RT-SCAN-05 private/release/screenshots-local 等跳过目录不被扫描', async (t) => {
  const { scanRepository } = await loadScanner();
  const dir = withFixtureDir(t, {
    'private/raw.md': `手机号 ${FAKE_PHONE}\n`,
    'release/bundle.html': `手机号 ${FAKE_PHONE}\n`,
    'screenshots-local/shot.md': `手机号 ${FAKE_PHONE}\n`,
    '.git/config.txt': `手机号 ${FAKE_PHONE}\n`,
    'docs/clean.md': '无敏感信息。\n'
  });
  const res = scanRepository(dir);
  assert.equal(res.ok, true, `跳过目录不应产生命中：${JSON.stringify(res.findings)}`);
  assert.equal(res.filesScanned, 1, '应只扫描 docs/clean.md 这一个文本文件');
});

test('RT-SCAN-06 当前仓库必须通过隐私扫描', async () => {
  const { scanRepository } = await loadScanner();
  const res = scanRepository(repoRoot);
  assert.equal(res.ok, true, `仓库存在隐私扫描命中：${JSON.stringify(res.findings, null, 2)}`);
  assert.ok(res.filesScanned > 0, '应扫描到仓库文本文件');
});

test('RT-SCAN-07 tests/redteam 目录不得被隐私扫描跳过', async (t) => {
  const { scanRepository } = await loadScanner();
  const dir = withFixtureDir(t, {
    'tests/redteam/leak.redteam.test.js': `// ${FAKE_PHONE}\n`
  });
  const res = scanRepository(dir);
  assert.equal(res.ok, false, '红队测试目录中的疑似敏感串也必须被扫描命中');
  assert.ok(res.findings.some((f) => f.file === 'tests/redteam/leak.redteam.test.js' && f.kind === 'phone'));
});
