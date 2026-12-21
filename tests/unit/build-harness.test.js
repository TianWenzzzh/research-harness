'use strict';
// T-31 Harness 暗色主题离线单文件构建契约：确定性、零外部请求、不修改 legacy 离线 release。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const LEGACY_BYTES = 699675;
const LEGACY_SHA = '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba';

function runBuild(outPath) {
  const stdout = execFileSync(process.execPath, [path.join(root, 'scripts/build_harness.mjs'), '--out', outPath], { cwd: root, encoding: 'utf8' });
  return JSON.parse(stdout);
}

test('T-31 Harness 构建：确定性、单文件零外链、暗色主题与功能钩子、legacy release 不变', (t) => {
  const legacyPath = path.join(root, 'release/study-agent.html');
  const before = fs.readFileSync(legacyPath);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t31-harness-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const outA = path.join(tmp, 'a.html');
  const outB = path.join(tmp, 'b.html');
  const a = runBuild(outA);
  const b = runBuild(outB);
  assert.equal(a.ok, true);
  assert.equal(a.sha256, b.sha256, '两次构建应逐字节一致');
  assert.equal(a.bytes, b.bytes);
  const html = fs.readFileSync(outA, 'utf8');
  assert.equal(createHash('sha256').update(html, 'utf8').digest('hex'), a.sha256);

  const releasePath = path.join(root, 'release/study-agent-harness.html');
  assert.ok(fs.existsSync(releasePath), '缺少 release/study-agent-harness.html');
  const releaseHtml = fs.readFileSync(releasePath, 'utf8');
  assert.equal(releaseHtml, html, 'release/study-agent-harness.html 不是当前源码构建结果');

  // 零外部资源/脚本
  assert.equal(/<script[^>]+\bsrc\s*=/i.test(html), false, '不得外链脚本');
  assert.equal(/<link[^>]+\bhref\s*=\s*["']https?:/i.test(html), false, '不得外链样式/字体');
  assert.equal(/<img[^>]+\bsrc\s*=\s*["']https?:/i.test(html), false, '不得外链图片');
  assert.equal(/@import\s+/i.test(html), false, 'CSS 不得 @import');
  assert.equal(/url\(\s*["']?https?:/i.test(html), false, 'CSS 不得引用外部 URL');
  assert.equal(/<(?:script|link|img|iframe)[^>]+(?:src|href)\s*=\s*["']https?:/i.test(html), false, '不得通过标签加载外部资源');
  assert.equal(/\bfetch\s*\(|XMLHttpRequest|new WebSocket|EventSource/.test(html), false, '离线单文件不得发起网络请求');
  assert.equal(/\bnode:/.test(html), false, '浏览器脚本不得含 node: 模块');
  assert.equal(/(?<![A-Za-z0-9_$])require\(\s*['"]/.test(html), false, '浏览器脚本不得 require()');

  // 白色极简 Harness 主题与功能钩子保留
  assert.ok(html.includes('color-scheme" content="light"'), '应声明 light color-scheme');
  assert.ok(html.includes('--bg:#FFFFFF') || html.includes('--bg: #FFFFFF'), '应包含 Harness 白色主题变量');
  assert.ok(html.includes('harness-env'), '应包含 Harness 环境徽标');
  assert.ok(html.includes('side-section-label'), '应包含工作区标签');
  for (const id of ['btnLoadDemo', 'btnQuickProfile', 'welcomeCard', 'gateCard', 'workbench', 'wbTabs', 'exportModal', 'questionInput', 'btnRun', 'btnWbToggle', 'statusChip', 'btnHarnessCmd']) {
    assert.ok(html.includes(`id="${id}"`), `缺少功能钩子 #${id}`);
  }
  assert.equal(html.includes('研枢'), false, '不得残留旧名');

  // legacy 离线 release 逐字节不变
  const after = fs.readFileSync(legacyPath);
  assert.equal(after.length, LEGACY_BYTES);
  assert.equal(createHash('sha256').update(after).digest('hex'), LEGACY_SHA);
});
