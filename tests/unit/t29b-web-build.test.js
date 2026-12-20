'use strict';
// T-29B 云端前端构建契约：独立单文件、确定性、同源 CSP、零外链、离线主站指纹逐字节不变。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const OFFLINE_BYTES = 699675;
const OFFLINE_SHA = '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba';

function runCloudBuild(outPath) {
  const stdout = execFileSync(process.execPath, [path.join(root, 'scripts/build_cloud.mjs'), '--out', outPath], {
    cwd: root,
    encoding: 'utf8'
  });
  return JSON.parse(stdout);
}

test('T-29B 云端构建：确定性、CSP connect-src self、零外链、无密钥/离线数据', (t) => {
  const offlinePath = path.join(root, 'release/study-agent.html');
  const offlineBuf = fs.readFileSync(offlinePath);
  const offlineBefore = { bytes: offlineBuf.length, sha: createHash('sha256').update(offlineBuf).digest('hex') };
  assert.equal(offlineBefore.bytes, OFFLINE_BYTES);
  assert.equal(offlineBefore.sha, OFFLINE_SHA);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t29-cloudbuild-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const outA = path.join(tmp, 'a.html');
  const outB = path.join(tmp, 'b.html');
  const a = runCloudBuild(outA);
  const b = runCloudBuild(outB);
  assert.equal(a.ok, true);
  assert.equal(a.sha256, b.sha256, '两次云端构建应逐字节一致');
  assert.equal(a.bytes, b.bytes);
  const html = fs.readFileSync(outA, 'utf8');
  assert.equal(createHash('sha256').update(html, 'utf8').digest('hex'), a.sha256);
  assert.equal(a.csp.connectSrc, "'self'");
  assert.equal(a.csp.defaultSrc, "'none'");

  // CSP 与资源边界
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes("connect-src 'self'"));
  assert.ok(html.includes("script-src 'unsafe-inline'"));
  assert.equal(/<script[^>]+\bsrc\s*=/i.test(html), false, '不得外链脚本');
  assert.equal(/<link[^>]+\bhref\s*=\s*["']https?:/i.test(html), false, '不得外链样式/字体');
  assert.equal(/<img[^>]+\bsrc\s*=\s*["']https?:/i.test(html), false, '不得外链图片');
  assert.equal(/@import\s+/i.test(html), false, 'CSS 不得 @import');
  assert.equal(/url\(\s*["']?https?:/i.test(html), false, 'CSS 不得引用外部 URL');
  assert.equal(/https?:\/\//i.test(html), false, '云端静态源不得硬编码外部 URL/检索地址');
  assert.equal(/\bnode:/.test(html), false, '浏览器脚本不得含 node: 模块');
  assert.equal(/require\(\s*['"]/.test(html), false, '浏览器脚本不得 require()');

  // 必需界面要素：入口、匿名额度、SSE 进度、真实来源、降级提示、三栏闸门、导出
  for (const id of [
    'cloudQuestion', 'btnCloudRun', 'quotaText', 'cloudStatus', 'degradeBanner', 'streamLog',
    'sourcesList', 'sourcesSummary', 'llmAdvisory', 'gateSection', 'gateDecision', 'gateClaims', 'gateReview',
    'btnSubmitDecisions', 'exportSection', 'btnCloudExport', 'exportFiles'
  ]) assert.ok(html.includes(`id="${id}"`), `缺少云端界面要素 #${id}`);
  for (const needle of ['真实来源与证据卡', '降级 / 证据不足提示', 'HUMAN_GATE', 'untrusted', 'OpenAlex', 'Crossref', 'arXiv', 'override', 'overridden', '/api/session', '/api/runs']) {
    assert.ok(html.includes(needle), `云端前端缺少：${needle}`);
  }
  // 不内联离线演示数据/密钥/检索地址
  assert.equal(html.includes('mission-demo-math-factors'), false, '云端前端不得内联离线演示数据');
  assert.equal(html.includes('"ev-001"'), false, '云端前端不得内联离线证据卡');
  assert.equal(html.includes('test-llm-key-not-real'), false);
  assert.equal(/replace-with-your-model-key/.test(html), false);
  assert.equal(html.includes('api.openalex.org'), false, '云端前端不得硬编码检索地址（由服务端适配器管理）');
  const appSource = fs.readFileSync(path.join(root, 'web/app.js'), 'utf8');
  assert.equal(/\.innerHTML\s*=/.test(appSource), false, '不可信内容不得用 innerHTML 拼接');

  // 仓库内 release/study-agent-cloud.html 必须与当前源构建结果一致
  const releaseCloudPath = path.join(root, 'release/study-agent-cloud.html');
  assert.ok(fs.existsSync(releaseCloudPath), '缺少 release/study-agent-cloud.html');
  const releaseHtml = fs.readFileSync(releaseCloudPath, 'utf8');
  assert.equal(releaseHtml, html, 'release/study-agent-cloud.html 不是当前 web/ 源的最新构建结果');
  assert.equal(releaseHtml.includes('https://'), false);

  // 构建后离线 release 指纹逐字节不变
  const offlineAfter = fs.readFileSync(offlinePath);
  assert.equal(offlineAfter.length, OFFLINE_BYTES);
  assert.equal(createHash('sha256').update(offlineAfter).digest('hex'), OFFLINE_SHA);
});
