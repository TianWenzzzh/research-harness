'use strict';
// T-100 首屏性能收口契约（先写失败测试）：首屏执行 JS gzip 降 20%+、非首屏惰性块、
// 空闲/首次交互加载、无重复绑定守卫、CSS 卫生与预算不回退、legacy 逐字节不变。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const readBuf = (rel) => fs.readFileSync(path.join(root, rel));
const gz9 = (buf) => gzipSync(buf, { level: 9 }).length;

// main d36ab69 基线：首屏同步执行 JS（非 text/plain 内联脚本拼接）gzip9。
const CLOUD_SYNC_JS_GZIP_BASE = 57110;
const OFFLINE_SYNC_JS_GZIP_BASE = 193166;
const LEGACY_SHA = '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba';

function scriptsOf(html) {
  return [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => ({
    attrs: m[1] || '',
    body: m[2] || ''
  }));
}

function isLazyBlock(s) {
  return /data-lazy-block\s*=\s*["']/.test(s.attrs) && /type\s*=\s*["']text\/plain["']/i.test(s.attrs);
}

function splitScripts(html) {
  const all = scriptsOf(html);
  const lazy = all.filter(isLazyBlock);
  const sync = all.filter((s) => !isLazyBlock(s));
  return {
    lazy,
    sync,
    syncRaw: sync.reduce((n, s) => n + Buffer.byteLength(s.body, 'utf8'), 0),
    syncGzip: gz9(Buffer.from(sync.map((s) => s.body).join('\n'), 'utf8')),
    lazyText: lazy.map((s) => s.body).join('\n'),
    syncText: sync.map((s) => s.body).join('\n')
  };
}

test('T-100 首屏执行 JS gzip 降 20%+，非首屏代码移入惰性块（云端/离线）', () => {
  const cloudHtml = read('release/study-agent-cloud.html');
  const offHtml = read('release/study-agent-harness.html');
  const cloud = splitScripts(cloudHtml);
  const off = splitScripts(offHtml);
  assert.ok(cloud.lazy.length >= 1, '云端应将非首屏模块放入 data-lazy-block / text/plain 惰性块');
  assert.ok(off.lazy.length >= 1, '离线应将非首屏脚本放入 data-lazy-block / text/plain 惰性块');
  assert.ok(cloud.syncGzip <= Math.floor(CLOUD_SYNC_JS_GZIP_BASE * 0.8), `云端首屏执行 JS gzip 应降 20%+：${cloud.syncGzip} > ${Math.floor(CLOUD_SYNC_JS_GZIP_BASE * 0.8)}（基线 ${CLOUD_SYNC_JS_GZIP_BASE}）`);
  assert.ok(off.syncGzip <= Math.floor(OFFLINE_SYNC_JS_GZIP_BASE * 0.8), `离线首屏执行 JS gzip 应降 20%+：${off.syncGzip} > ${Math.floor(OFFLINE_SYNC_JS_GZIP_BASE * 0.8)}（基线 ${OFFLINE_SYNC_JS_GZIP_BASE}）`);
  // 云端惰性块包含非首屏命令面板/工作台/导出/回放/决定等模块，首屏同步脚本不再包含其定义
  for (const needle of ['initCloudPalette', 'renderWbReplayBox', 'confirmExport', 'renderDecisionForm', 'initCloudLazy', 'replayCycle']) {
    assert.ok(cloud.lazyText.includes(needle), `云端惰性块缺少非首屏模块：${needle}`);
  }
  for (const needle of ['function initCloudPalette', 'function renderWbReplayBox', 'function confirmExport', 'function renderDecisionForm']) {
    assert.equal(cloud.syncText.includes(needle), false, `云端首屏同步脚本不应包含非首屏函数定义：${needle}`);
  }
  // 离线惰性块包含 harness 增强全量（含帮助/命令面板/工作台/导出/回放/链路）
  for (const needle of ['initOfflineHelp', 'initEnhancements', 'initT92ExportReplay', 'initT93OfflineHarness', 't994Boot', 'offlineHelpOpenHandler']) {
    assert.ok(off.lazyText.includes(needle), `离线惰性块缺少 harness 增强模块：${needle}`);
  }
  assert.equal(off.syncText.includes('function initT93OfflineHarness'), false, '离线首屏同步脚本不应包含 harness 增强函数');
  assert.equal(off.syncText.includes('function initT92ExportReplay'), false, '离线首屏同步脚本不应包含导出/回放增强函数');
  // 总包预算：cloud gzip9 ≤77,949 且硬上限 79,449 余量 ≥1.5KB；harness 不超过 224,933
  const cloudGzip = gz9(readBuf('release/study-agent-cloud.html'));
  const offGzip = gz9(readBuf('release/study-agent-harness.html'));
  assert.ok(cloudGzip <= 77949, `cloud gzip9 应 ≤77,949：${cloudGzip}`);
  assert.ok(79449 - cloudGzip >= 1536, `cloud 硬上限余量应 ≥1.5KB：${79449 - cloudGzip}`);
  assert.ok(offGzip <= 224933, `harness gzip9 应 ≤224,933：${offGzip}`);
  // legacy 逐字节不变
  const legacy = readBuf('release/study-agent.html');
  assert.equal(legacy.length, 699675);
  assert.equal(createHash('sha256').update(legacy).digest('hex'), LEGACY_SHA);
});

test('T-100 首屏懒初始化契约：空闲/首次交互触发、单次加载守卫、仅入口首屏绑定', () => {
  const cloudHtml = read('release/study-agent-cloud.html');
  const offHtml = read('release/study-agent-harness.html');
  const cloud = splitScripts(cloudHtml);
  const off = splitScripts(offHtml);
  const cloudBoot = cloud.syncText;
  const offBoot = off.syncText;
  // 云端首屏同步脚本包含调度器：空闲（requestIdleCallback）+ 兜底（setTimeout）+ 首次交互触发 + 单次加载守卫
  for (const needle of ['requestIdleCallback', 'setTimeout', 'pointerdown', 'keydown', 'focusin', '__cloudLazyReady', '__cloudLazyLoads', 'data-lazy-block']) {
    assert.ok(cloudBoot.includes(needle), `云端首屏引导缺少惰性加载要素：${needle}`);
  }
  assert.ok(/__cloudLazyLoads\s*(\+\+|=)/.test(cloudBoot), '云端加载器需记录单次加载次数');
  // 云端入口首屏保留：会话/配额、主 CTA、Key 弹窗、隐私入口
  for (const needle of ['loadSession', 'renderQuota', 'updateEntryButtons', 'btnPrimaryAction', 'togglePrivacy', 'btnPrivacyEntry', 'openKeyModal']) {
    assert.ok(cloudBoot.includes(needle), `云端首屏引导缺少入口必需逻辑：${needle}`);
  }
  // 非首屏绑定与渲染应移入惰性块（首屏同步脚本不包含工作台页签/导出确认/回放绑定）
  assert.equal(cloudBoot.includes("querySelectorAll('[data-wb-tab]')"), false, '云端首屏不应绑定工作台页签');
  assert.equal(cloudBoot.includes("byId('btnCloudExport')"), false, '云端首屏不应绑定导出按钮');
  assert.ok(cloud.lazyText.includes('function initCloudLazy'), '云端惰性块需定义 initCloudLazy');
  assert.equal((cloudBoot.match(/function initCloudPalette/g) || []).length, 0, '云端首屏不得包含命令面板构造函数');
  assert.equal((cloud.lazyText.match(/function initCloudPalette/g) || []).length, 1, '云端命令面板构造函数应仅在惰性块出现一次');
  assert.equal((cloud.lazyText.match(/function initCloudLazy/g) || []).length, 1, '云端惰性初始化只应定义一次（无重复绑定）');
  // 离线首屏脚本为引导器：含懒加载调度/首次交互/守卫，且不含 harness 增强绑定
  for (const needle of ['requestIdleCallback', 'setTimeout', 'pointerdown', 'keydown', 'focusin', '__harnessLazyReady', '__harnessLazyLoads', 'data-lazy-block']) {
    assert.ok(offBoot.includes(needle), `离线首屏引导缺少惰性加载要素：${needle}`);
  }
  assert.ok(/__harnessLazyLoads\s*(\+\+|=)/.test(offBoot), '离线加载器需记录单次加载次数');
  assert.equal(offBoot.includes("addEventListener('keydown'"), true, '离线首屏引导应监听首次交互 keydown');
  // 双端 source 契约：标记、构建切分、无外链/无 storage
  const cloudSrc = read('web/app.js');
  assert.ok(cloudSrc.includes('/*__CLOUD_LAZY_START__*/') && cloudSrc.includes('/*__CLOUD_LAZY_END__*/'), 'web/app.js 需有惰性切分标记');
  const bc = read('scripts/build_cloud.mjs');
  assert.ok(bc.includes('__CLOUD_LAZY_START__') && bc.includes('data-lazy-block') && bc.includes("type=\"text/plain\""), 'build_cloud 需切分惰性块并写入 text/plain');
  const bh = read('scripts/build_harness.mjs');
  assert.ok(bh.includes('data-lazy-block') && bh.includes("type=\"text/plain\"") && bh.includes('__harnessLazyReady'), 'build_harness 需输出离线惰性块与引导器');
  for (const file of ['web/app.js', 'src/ui/harness.js']) {
    assert.equal(/localStorage|sessionStorage/.test(read(file)), false, `${file} 不得写 storage`);
  }
  // 无重复绑定守卫仍在
  for (const guard of ['window.__studyAgentHarnessPalette', 'window.__t991CloudKeys', '__cloudLazyReady']) {
    assert.ok(cloudSrc.includes(guard) || read('src/ui/harness.js').includes(guard) || read('scripts/build_cloud.mjs').includes(guard), `缺少重复绑定守卫：${guard}`);
  }
});

test('T-100 性能预算不上调 + CSS 卫生清理（云端硬上限余量 ≥1.5KB）', () => {
  const perf = read('scripts/perf_budget.mjs');
  assert.ok(perf.includes('cloud: 348170') && perf.includes('cloud: 79449'), 'perf_budget 不得上调云端硬上限');
  assert.ok(perf.includes('harness: 962086') && perf.includes('harness: 224933'), 'perf_budget 不得上调离线硬上限');
  assert.ok(perf.includes('site: 43600') && perf.includes('site: 12200') && perf.includes('legacy: 699675'), 'perf_budget 其余预算不得上调');
  const out = execFileSync(process.execPath, [path.join(root, 'scripts/perf_budget.mjs')], { cwd: root, encoding: 'utf8', timeout: 120000 });
  const report = JSON.parse(out);
  assert.equal(report.ok, true, `perf_budget 应通过：${JSON.stringify(report.problems)}`);
  assert.ok(report.sizes.cloud.gzip9 <= 77949, `cloud gzip9 应 ≤77,949：${report.sizes.cloud.gzip9}`);
  assert.ok(79449 - report.sizes.cloud.gzip9 >= 1536, 'cloud 硬上限余量应 ≥1.5KB');
  // CSS 卫生清理后不得回退到基线之上，且覆盖声明应实际下降
  const web = report.hygiene['web/styles.css'];
  const har = report.hygiene['src/ui/harness.css'];
  assert.ok(web.duplicateSelectors <= 455 && web.overriddenDeclarations < 239 && web.important <= 17, `web/styles.css 卫生未清理：${JSON.stringify(web)}`);
  assert.ok(har.duplicateSelectors <= 479 && har.overriddenDeclarations < 297 && har.important <= 19, `src/ui/harness.css 卫生未清理：${JSON.stringify(har)}`);
  assert.equal(web.rootBlocks, 1);
  assert.equal(har.rootBlocks, 1);
  assert.equal(web.outlineNone, 0);
  assert.equal(har.outlineNone, 0);
  // 构建确定性/指纹一致由 perf_budget 断言；legacy 不变
  assert.equal(report.sizes.legacy.sha256, LEGACY_SHA);
});
