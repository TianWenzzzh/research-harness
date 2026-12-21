'use strict';
// T-101 性能回归修复与最终审计契约（先写失败测试）：
// 离线静态入口壳需与 app 空闲首屏几何一致（顶栏 meta/7 阶段轨/闸门轨），CLS ≤0.001；
// Harness gzip9 硬上限余量 ≥1.5KB；云端/预算/legacy 不回归。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const readBuf = (rel) => fs.readFileSync(path.join(root, rel));
const gz9 = (buf) => gzipSync(buf, { level: 9 }).length;
const LEGACY_SHA = '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba';

test('T-101 离线首屏几何骨架：顶栏 meta / 7 阶段轨 / 人工闸门轨与 app 空闲渲染同构', () => {
  const tpl = read('src/ui/harness-template.html');
  const html = read('release/study-agent-harness.html');
  const expectMeta = '<p class="task-meta" id="taskMeta"><span>等待开始</span><span class="sep">·</span><span>离线 · 0 模型调用</span></p>';
  assert.ok(tpl.includes(expectMeta), 'harness 模板首屏应预置空闲 taskMeta 骨架（避免 title-wrap 高度变化）');
  assert.ok(tpl.includes('<ol class="stages" id="stages" aria-label="7 阶段进度"><li class="stage " data-stage="1"'), 'harness 模板首屏应预置 7 阶段轨静态骨架（避免 progress-wrap 高度变化）');
  assert.equal((tpl.match(/<li class="stage /g) || []).length, 7, '首屏静态阶段轨应恰好 7 项');
  assert.ok(tpl.includes('<span class="gr-text">人工闸门（审稿 → 定稿之间）：未到达</span>'), 'harness 模板首屏应预置人工闸门轨骨架（避免 progress-wrap 高度变化）');
  assert.ok(tpl.includes('id="progressText" aria-live="polite" aria-atomic="true">0 / 7 完成</span>'), '首屏进度文案应为空闲态 0 / 7 完成');
  // release 产物同样内联静态骨架（位于 script 之前）
  const beforeScripts = html.split('<script')[0];
  assert.ok(beforeScripts.includes(expectMeta), 'release harness 首屏 HTML 应含空闲 taskMeta 骨架');
  assert.ok(beforeScripts.includes('<li class="stage " data-stage="7" data-phase="FINALIZE"'), 'release harness 首屏 HTML 应含 7 阶段轨骨架');
  assert.ok(beforeScripts.includes('<span class="gr-text">人工闸门（审稿 → 定稿之间）：未到达</span>'), 'release harness 首屏 HTML 应含人工闸门轨骨架');
});

test('T-101 Harness gzip 余量 ≥1.5KB（清理注释/空白），云端余量保持 ≥1.5KB', () => {
  const harnessGzip = gz9(readBuf('release/study-agent-harness.html'));
  const cloudGzip = gz9(readBuf('release/study-agent-cloud.html'));
  assert.ok(224933 - harnessGzip >= 1536, `Harness gzip9 硬上限余量应 ≥1.5KB：gzip=${harnessGzip} 余量=${224933 - harnessGzip}`);
  assert.ok(cloudGzip <= 77949, `cloud gzip9 应 ≤77,949：${cloudGzip}`);
  assert.ok(79449 - cloudGzip >= 1536, `cloud 硬上限余量应 ≥1.5KB：${79449 - cloudGzip}`);
  const perf = read('scripts/perf_budget.mjs');
  assert.ok(perf.includes('harness: 224933') && perf.includes('cloud: 79449'), 'perf_budget 硬上限不得上调');
  // 构建器应对离线 harness 惰性块做注释/空白清理（不改字符串与语义）
  const bh = read('scripts/build_harness.mjs');
  assert.ok(bh.includes('minifyJsWhitespace'), 'build_harness 需对离线脚本做 token 级空白/注释清理');
});

test('T-101 legacy 逐字节不变 + 懒加载单次守卫保持', () => {
  const legacy = readBuf('release/study-agent.html');
  assert.equal(legacy.length, 699675);
  assert.equal(createHash('sha256').update(legacy).digest('hex'), LEGACY_SHA);
  const html = read('release/study-agent-harness.html');
  assert.ok(html.includes('__harnessLazyReady') && html.includes('__harnessLazyLoads'), '离线构建保留单次加载守卫');
  assert.equal(/localStorage|sessionStorage/.test(read('src/ui/harness.js')), false);
});
