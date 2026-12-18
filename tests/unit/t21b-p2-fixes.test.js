'use strict';
// T-21B P2 补修契约（F-T21-03/04/07）：
// 1) 标题层级：route/plan 使用 h2、证据卡标题降为 h3（不跳级、不改变视觉字号）；
// 2) 闸门决策 region 名称简洁（≤80），完整涉及主张通过 aria-describedby 关联；
// 3) limitations 确定性去重/合并，消除 ≥0.45 近重复且保留全部真实风险。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { runBuiltInDemo } = require('../../src/harness/demo.js');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const fixedClock = () => '2026-12-18T00:00:00.000Z';

const norm = (s) => String(s).toLowerCase().replace(/[\s，。；、：（）()「」“”"'·.,;:!?\-—–_/\\]+/g, '');
function grams(s, n) {
  const a = norm(s);
  const out = new Set();
  for (let i = 0; i <= a.length - n; i++) out.add(a.slice(i, i + n));
  return out;
}
function jaccard(a, b, n) {
  const A = grams(a, n);
  const B = grams(b, n);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter += 1;
  return A.size + B.size - inter === 0 ? 1 : inter / (A.size + B.size - inter);
}
function lcsRatio(a, b) {
  const A = norm(a);
  const B = norm(b);
  if (A.length + B.length === 0) return 1;
  let prev = new Uint16Array(B.length + 1);
  for (let i = 1; i <= A.length; i++) {
    const cur = new Uint16Array(B.length + 1);
    for (let j = 1; j <= B.length; j++) {
      cur[j] = A[i - 1] === B[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return (2 * prev[B.length]) / (A.length + B.length);
}
function maxSimilarity(a, b) {
  return Math.max(jaccard(a, b, 1), jaccard(a, b, 2), jaccard(a, b, 3), lcsRatio(a, b));
}
function similarPairs(list, threshold = 0.45) {
  const pairs = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const s = maxSimilarity(list[i], list[j]);
      if (s >= threshold) pairs.push({ i, j, s: Number(s.toFixed(3)) });
    }
  }
  return pairs.sort((a, b) => b.s - a.s);
}

test('T-21B F-T21-03 标题层级不跳级：route/plan 为 h2，证据卡标题为 h3，保持视觉字号', () => {
  const app = read('src/ui/app.js');
  const css = read('src/ui/styles.css');
  assert.match(app, /<h2 class="route-title" id="routeResultTitle"/, '路由结果标题应为 h2');
  assert.match(app, /<h2 class="route-title">/, '路由回执标题应为 h2');
  assert.match(app, /<h2 class="plan-q" id="planQuestion"/, '计划卡问题标题应为 h2');
  assert.equal(/<h3 class="route-title"/.test(app), false, '路由标题不得仍为 h3');
  assert.equal(/<h3 class="plan-q"/.test(app), false, '计划卡标题不得仍为 h3');
  assert.match(app, /<h3>\$\{esc\(c\.title\)\}<\/h3>/, '首屏证据卡条目标题应为 h3（不得从 h2 跳到 h4）');
  assert.equal(/<h4>\$\{esc\(c\.title\)\}<\/h4><p>\$\{esc\(c\.quote\)\}/.test(app), false, '首屏证据卡条目不得保留 h4 跳级');
  assert.match(css, /\.ev-mini h3\{[^}]*font-size:13px/, '证据卡 h3 需保持 13px 既有视觉字号');
  assert.match(css, /\.route-title\{[^}]*font-size:16px/, 'route-title h2 需保持 16px 既有视觉字号');
  assert.match(css, /\.plan-q\{[^}]*font-size:16px/, 'plan-q h2 需保持 16px 既有视觉字号');
});

test('T-21B F-T21-04 闸门决策 region 名称简洁（≤80），完整主张走 aria-describedby', () => {
  const app = read('src/ui/app.js');
  const start = app.indexOf('function gateDecisionColumnHTML()');
  const end = app.indexOf('function gateCardHTML()', start);
  assert.ok(start >= 0 && end > start, '缺少 gateDecisionColumnHTML 区间');
  const fn = app.slice(start, end);
  assert.ok(fn.includes('aria-label="${esc(`处理 ') || fn.includes('aria-label="${esc('), '决策 region 仍保留 aria-label');
  assert.equal(/aria-label="\$\{esc\(`处理[^`]*涉及主张/.test(fn), false, '决策 region 的 aria-label 不得包含完整涉及主张长文本');
  assert.ok(fn.includes('aria-label="${esc(`处理 ${cat}${f.claimId ? `（${f.claimId}）` : \'\'}：${statusLabel}`)}"'),
    '决策 region 名称应为简洁的类别+主张ID+状态');
  assert.ok(fn.includes('aria-describedby="gd-claim-${esc(f.id)}"'), '完整主张需通过 aria-describedby 关联');
  assert.ok(fn.includes(`id="gd-claim-\${esc(f.id)}"`), '被 aria-describedby 引用的涉及主张段落需有对应 id');
  assert.ok(fn.includes('plainTechText(claim?.text'), '完整主张文本仍应保留在可访问描述中');
});

test('T-21B F-T21-07 limitations 确定性去重/合并：无 ≥0.45 近重复且保留真实风险', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'src/harness/limitations.js')).href);
  assert.equal(typeof mod.dedupeLimitations, 'function', '缺少 dedupeLimitations 导出');
  const synthetic = mod.dedupeLimitations([
    '合成文本，不来自任何真实研究；不可作为文献引用；仅用于演示类别门控与 weak/needs_evidence。',
    '合成文本，不来自任何真实研究；不可作为文献引用；仅用于演示仅背景/弱相关与“待补充”。',
    '证据卡 ev-004 类别为 demo_corpus（非真实公开文献/数据），仅用于演示机制。',
    '证据卡 ev-005 类别为 demo_corpus（非真实公开文献/数据），仅用于演示机制。',
    '数据无缺失值（UCI 页面标注 Has Missing Values? No），但仍需在分析产物中写明缺失值处理策略。'
  ]);
  assert.equal(synthetic.length, 3, '近重复合成/证据卡说明书应合并、独立局限应保留');
  assert.equal(similarPairs(synthetic).length, 0, '合并后不得残留 ≥0.45 近重复');
  const joinedSynthetic = synthetic.join('\n');
  assert.ok(joinedSynthetic.includes('weak/needs_evidence') && joinedSynthetic.includes('待补充'), '合并需保留两类演示语料风险信息');
  assert.ok(joinedSynthetic.includes('ev-004') && joinedSynthetic.includes('ev-005'), '证据卡类别局限合并需保留全部证据卡 ID');
  assert.ok(joinedSynthetic.includes('缺失值'), '彼此不同的局限不得被丢弃');
  assert.deepEqual(mod.dedupeLimitations(synthetic), synthetic, '去重结果需幂等确定');

  const first = runBuiltInDemo({ root, clock: fixedClock });
  const second = runBuiltInDemo({ root, clock: fixedClock });
  const lims = first.bundle.limitations;
  assert.ok(Array.isArray(lims) && lims.length > 0 && lims.length < 19, `limitations 应由 19 条确定性合并为更少条目（实际 ${lims.length}）`);
  assert.deepEqual(lims, second.bundle.limitations, '两次运行 limitations 必须一致');
  assert.deepEqual(first.snapshot.limitations, lims, 'snapshot.limitations 应与 RunBundle 一致');
  assert.equal(similarPairs(lims, 0.45).length, 0, `RunBundle limitations 仍含近重复：${JSON.stringify(similarPairs(lims, 0.45))}`);
  const dossier = first.snapshot.artifacts.find((a) => a.type === 'dossier');
  assert.ok(dossier, '缺少 dossier 产物');
  assert.equal(similarPairs(dossier.payload.limitations, 0.45).length, 0,
    `dossier limitations 仍含近重复：${JSON.stringify(similarPairs(dossier.payload.limitations, 0.45))}`);
  const joined = lims.join('\n');
  for (const [label, re] of [
    ['因果', /因果/],
    ['样本外推/葡萄牙', /葡萄牙|两所/],
    ['382 重复学生', /382/],
    ['自报偏差', /自报/],
    ['G1/G2/G3 评分', /0–20|G3/],
    ['缺失值', /缺失/],
    ['演示语料/合成', /演示语料|合成/],
    ['演示语料风险弱化', /weak\/needs_evidence/],
    ['背景/待补充', /待补充/],
    ['证据卡类别 ID', /ev-004/],
    ['证据卡类别 ID', /ev-005/],
    ['来源哈希口径', /哈希/]
  ]) {
    assert.match(joined, re, `合并后丢失真实风险：${label}`);
  }
  for (const lim of lims) assert.ok(first.markdown.includes(lim), `导出 Markdown §8 应包含合并后的局限：${lim.slice(0, 24)}`);
});
