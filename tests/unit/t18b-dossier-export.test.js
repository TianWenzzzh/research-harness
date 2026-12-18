'use strict';
// T-18B 研究档案输出升级：确定性内联 SVG 图表、验证摘要、证据来源表。
// 数值必须来自真实 UCI student-mat.csv 的实际统计结果；demo_corpus 不进入真实数据图表；
// 不硬编码结果数字；保持导出与回放确定性。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runBuiltInDemo, createBuiltInRuntime, replayBuiltInDemo } = require('../../src/harness/demo.js');
const { ResearchRuntime } = require('../../src/harness/runtime.js');

const root = path.resolve(__dirname, '../..');
const fixedClock = () => '2026-12-18T00:00:00.000Z';

function readMatRows() {
  const text = fs.readFileSync(path.join(root, 'src/data/uci-student-performance/student-mat.csv'), 'utf8');
  const lines = text.trimEnd().split(/\r?\n/);
  const header = lines[0].split(';');
  return lines.slice(1).map((line) => {
    const parts = line.split(';').map((v) => v.replace(/^"|"$/g, ''));
    const row = {};
    header.forEach((name, i) => { row[name] = parts[i]; });
    return row;
  });
}

function mean(values) {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function pearson(xs, ys) {
  const n = xs.length;
  const mx = mean(xs);
  const my = mean(ys);
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  return sxy / Math.sqrt(sxx * syy);
}

function findChart(charts, kind) {
  return (charts || []).find((c) => c && (c.kind === kind || String(c.id).includes(kind)));
}

test('T-18B 确定性内联 SVG 图表：真实 UCI 数值、标注样本量/来源/许可、无外链/随机/外部字体、不混入 demo_corpus', () => {
  const result = runBuiltInDemo({ root, clock: fixedClock });
  const { snapshot, bundle, markdown } = result;
  const dossier = snapshot.artifacts.find((a) => a.type === 'dossier');
  assert.ok(dossier, '缺少 dossier 产物');
  const charts = dossier.payload.charts;
  assert.ok(Array.isArray(charts) && charts.length >= 2, 'dossier 应包含至少 2 幅内联 SVG 图表');
  assert.deepEqual(bundle.charts, charts, 'RunBundle.charts 应与 dossier.payload.charts 一致');
  assert.ok(markdown.includes('<svg'), 'Markdown 档案应内联 SVG 图表');
  assert.ok(markdown.includes('## 10. 数据图表（确定性内联 SVG）'));

  const rows = readMatRows();
  assert.equal(rows.length, 395);
  const g3 = rows.map((r) => Number(r.G3));
  const g2 = rows.map((r) => Number(r.G2));
  const failures = rows.map((r) => Number(r.failures));
  const expectedG2 = pearson(g2, g3);
  const expectedFailures = pearson(failures, g3);
  const expectedMean = mean(g3);
  const higherYes = g3.filter((_, i) => rows[i].higher === 'yes');
  const higherNo = g3.filter((_, i) => rows[i].higher === 'no');
  const expectedYesMean = mean(higherYes);
  const expectedNoMean = mean(higherNo);

  for (const chart of charts) {
    assert.equal(typeof chart.id, 'string');
    assert.equal(typeof chart.title, 'string');
    assert.equal(typeof chart.kind, 'string');
    assert.equal(chart.dataCategory, 'real_public', '真实数据图表必须标注 real_public');
    assert.equal(chart.sampleSize, 395, '图表必须标注真实样本量 n=395');
    assert.match(chart.source, /UCI|Student Performance/i);
    assert.match(chart.license, /CC[- ]BY[- ]4\.0/i);
    assert.equal(typeof chart.svg, 'string');
    assert.ok(chart.svg.startsWith('<svg'), '图表必须是内联 SVG 字符串');
    assert.match(chart.svg, /viewBox="0 0 \d+ \d+"/);
    assert.match(chart.svg, /<title>/);
    assert.match(chart.svg, /<desc>/);
    assert.match(chart.svg, /n\s*=\s*395/);
    assert.match(chart.svg, /CC-BY-4\.0/);
    assert.match(chart.svg, /UCI|Student Performance/i);
    // 无随机数/外链/外部字体/网络/脚本
    assert.doesNotMatch(chart.svg, /Math\.random|https?:\/\/|<image|<use|@font-face|@import|url\(|<script|onload=/i);
    // demo_corpus 不得混入真实数据图表
    assert.equal(chart.svg.includes('ev-004'), false);
    assert.equal(chart.svg.includes('ev-005'), false);
    assert.equal(chart.svg.includes('合成演示文本'), false);
    assert.equal(chart.svg.includes('demo_corpus'), false);
  }

  const corrChart = findChart(charts, 'correlation');
  assert.ok(corrChart, '缺少 Pearson 相关图');
  assert.ok(corrChart.svg.includes(expectedG2.toFixed(3)), `相关图应包含由 CSV 实算的 G2 r=${expectedG2.toFixed(3)}`);
  assert.ok(corrChart.svg.includes(expectedFailures.toFixed(3)), `相关图应包含由 CSV 实算的 failures r=${expectedFailures.toFixed(3)}`);
  const g2Row = corrChart.data.rows.find((r) => r.feature === 'G2');
  assert.ok(g2Row);
  assert.ok(Math.abs(g2Row.r - expectedG2) < 1e-9);
  assert.equal(g2Row.n, 395);

  const groupChart = findChart(charts, 'group');
  assert.ok(groupChart, '缺少分组均值图');
  assert.ok(groupChart.svg.includes(expectedYesMean.toFixed(2)), `分组图应包含由 CSV 实算的 higher=yes 均值 ${expectedYesMean.toFixed(2)}`);
  assert.ok(groupChart.svg.includes(expectedNoMean.toFixed(2)), `分组图应包含由 CSV 实算的 higher=no 均值 ${expectedNoMean.toFixed(2)}`);
  const yesRow = groupChart.data.rows.find((r) => r.variable === 'higher' && r.group === 'yes');
  assert.ok(yesRow);
  assert.ok(Math.abs(yesRow.mean - expectedYesMean) < 1e-9);
  assert.equal(yesRow.n, higherYes.length);

  // 图表摘要中也应带真实总体均值（来自 summary）
  assert.ok(markdown.includes(expectedMean.toFixed(2)), 'Markdown 图表区应包含真实 G3 均值');
});

test('T-18B 图表数值随真实数据变化（反写死）：修改 G3 与截取 N=100 时图表同步变化', () => {
  const built = createBuiltInRuntime({ root, clock: fixedClock });
  const base = runBuiltInDemo({ root, clock: fixedClock });
  const baseGroup = findChart(base.snapshot.artifacts.find((a) => a.type === 'dossier').payload.charts, 'group');
  assert.ok(baseGroup);

  const lines = built.inputs.dataset.csvText.trimEnd().split(/\r?\n/);
  const header = lines[0].split(';');
  const g3Idx = header.indexOf('G3');
  const modCsv = lines.map((line, idx) => {
    if (idx === 0) return line;
    const parts = line.split(';');
    parts[g3Idx] = String(Number(parts[g3Idx]) + 5);
    return parts.join(';');
  }).join('\n') + '\n';
  const mod = new ResearchRuntime({ ...built.inputs, dataset: { ...built.inputs.dataset, csvText: modCsv }, clock: fixedClock });
  mod.run();
  for (const b of mod.findings.filter((f) => f.severity === 'blocker' && f.status === 'open')) {
    mod.applyGateDecisions([{ gateId: 'gate-01', findingId: b.id, action: 'accept_fix', actor: 'human:owner', reason: '采纳修改' }]);
  }
  const modExport = mod.exportRun();
  const modGroup = findChart(modExport.bundle.charts, 'group');
  assert.ok(modGroup);
  const baseYes = baseGroup.data.rows.find((r) => r.variable === 'higher' && r.group === 'yes');
  const modYes = modGroup.data.rows.find((r) => r.variable === 'higher' && r.group === 'yes');
  assert.ok(Math.abs((modYes.mean - baseYes.mean) - 5) < 1e-9, 'G3 + 5 后分组均值应 +5');
  assert.ok(modGroup.svg.includes(modYes.mean.toFixed(2)));
  assert.equal(modGroup.svg.includes(baseYes.mean.toFixed(2)), false, '图表不得残留旧数据数值');

  const csv100 = lines.slice(0, 101).join('\n') + '\n';
  const small = new ResearchRuntime({ ...built.inputs, dataset: { ...built.inputs.dataset, csvText: csv100 }, clock: fixedClock });
  small.run();
  for (const b of small.findings.filter((f) => f.severity === 'blocker' && f.status === 'open')) {
    small.applyGateDecisions([{ gateId: 'gate-01', findingId: b.id, action: 'accept_fix', actor: 'human:owner', reason: '采纳修改' }]);
  }
  const smallExport = small.exportRun();
  const smallCharts = smallExport.bundle.charts;
  assert.ok(Array.isArray(smallCharts) && smallCharts.length >= 2);
  for (const chart of smallCharts) {
    assert.equal(chart.sampleSize, 100, 'N=100 时图表样本量必须为 100');
    assert.match(chart.svg, /n\s*=\s*100/);
    assert.equal(chart.svg.includes('n = 395'), false, '不得残留硬编码 n=395');
  }
});

test('T-18B 验证摘要：证据数/主张数/审稿发现/L0–L2/回放状态均取自当前运行真实结果', () => {
  const { snapshot, bundle, markdown } = runBuiltInDemo({ root, clock: fixedClock });
  const dossier = snapshot.artifacts.find((a) => a.type === 'dossier');
  const summary = dossier.payload.verificationSummary;
  assert.ok(summary, 'dossier 缺少 verificationSummary');
  assert.deepEqual(bundle.verificationSummary, summary, 'RunBundle.verificationSummary 应与 dossier 一致');
  assert.equal(summary.evidenceCount, bundle.evidence.length);
  assert.equal(summary.evidenceCount, 5);
  assert.equal(summary.evidenceByCategory.real_public, 3);
  assert.equal(summary.evidenceByCategory.demo_corpus, 2);
  assert.equal(summary.claimCount, bundle.claims.length);
  assert.equal(summary.claimCount, 12);
  assert.equal(Object.values(summary.claimVerification).reduce((a, b) => a + b, 0), summary.claimCount);
  assert.equal(summary.findings.total, bundle.findings.length);
  assert.equal(summary.findings.total, 5);
  assert.equal(summary.findings.bySeverity.blocker, 3);
  assert.equal(summary.findings.bySeverity.major, 2);
  assert.equal(summary.findings.bySeverity.minor, 0);
  assert.equal(summary.findings.resolved, 3);
  assert.equal(summary.findings.overridden, 0);
  assert.equal(summary.findings.open, 2);
  assert.equal(summary.decisionsCount, bundle.decisions.length);
  assert.equal(summary.decisionsByAction.accept_fix, bundle.decisions.length);
  assert.equal(summary.verificationLevel, 'L0–L2');
  assert.match(summary.verificationLevelLabel, /L0–L2/);
  assert.match(summary.verificationLevelLabel, /确定性校验/);
  assert.match(summary.verificationLevelLabel, /同环境回放/);
  assert.match(summary.verificationLevelNote, /L3\/L4/);
  assert.match(summary.verificationLevelNote, /未做/);
  assert.equal(summary.checks.session, 'pass');
  assert.equal(summary.checks.claims, 'pass');
  assert.equal(summary.checks.provenance, 'pass');
  assert.equal(summary.checks.analysis, 'pass');
  assert.equal(summary.replay.status, 'consistent');
  assert.equal(summary.replayStatus, 'consistent');
  assert.equal(summary.replay.mode, 'same_environment');
  assert.ok(summary.replay.comparedArtifacts >= 1);
  assert.equal(summary.replay.comparedArtifacts, bundle.artifacts.length - 1);
  assert.ok(summary.replay.comparedEvents >= 20);
  assert.equal(summary.replay.comparedClaims, bundle.claims.length);
  assert.equal(summary.replay.comparedFindings, bundle.findings.length);
  assert.equal(summary.replay.comparedDecisions, bundle.decisions.length);
  assert.deepEqual(summary.replay.differences, []);

  assert.ok(markdown.includes('## 11. 验证摘要'));
  assert.ok(markdown.includes(`证据数：${bundle.evidence.length}`));
  assert.ok(markdown.includes(`主张数：${bundle.claims.length}`));
  assert.ok(markdown.includes('审稿发现：共 5 条'));
  assert.ok(markdown.includes('L0–L2'));
  assert.ok(markdown.includes('L3/L4 未做'));
  assert.ok(markdown.includes('回放状态：consistent'));
  assert.ok(markdown.includes('blocker 3'));
  assert.ok(markdown.includes('major 2'));
});

test('T-18B 验证摘要随人工决定变化：override 流程如实统计 overridden 且回放仍一致', () => {
  const { runtime, atGate } = runBuiltInDemo({ root, clock: fixedClock, autoDecide: false });
  const blockers = atGate.findings.filter((f) => f.severity === 'blocker' && f.status === 'open');
  const decisions = blockers.map((b) => ({
    gateId: 'gate-01',
    findingId: b.id,
    action: 'override',
    reason: `人工确认保留并披露（${b.category}）`,
    actor: 'human:owner'
  }));
  const final = runtime.applyGateDecisions(decisions);
  assert.equal(final.status, 'done');
  const exported = runtime.exportRun();
  const summary = exported.bundle.verificationSummary;
  assert.equal(summary.findings.total, 5);
  assert.equal(summary.findings.overridden, blockers.length);
  assert.equal(summary.findings.resolved, 0);
  assert.equal(summary.findings.open, 2);
  assert.equal(summary.decisionsByAction.override, blockers.length);
  assert.equal(summary.replay.status, 'consistent');
  assert.equal(exported.markdown.includes(`overridden ${blockers.length}`), true);
});

test('T-18B 证据来源表：引文/原文定位/哈希/类别/局限逐项来自真实证据卡', () => {
  const { snapshot, bundle, markdown } = runBuiltInDemo({ root, clock: fixedClock });
  const dossier = snapshot.artifacts.find((a) => a.type === 'dossier');
  const sources = dossier.payload.evidenceSources;
  assert.ok(Array.isArray(sources), 'dossier 缺少 evidenceSources');
  assert.deepEqual(bundle.evidenceSources, sources, 'RunBundle.evidenceSources 应与 dossier 一致');
  assert.equal(sources.length, bundle.evidence.length);
  assert.equal(sources.filter((s) => s.category === 'real_public').length, 3);
  assert.equal(sources.filter((s) => s.category === 'demo_corpus').length, 2);
  for (const card of bundle.evidence) {
    const row = sources.find((s) => s.id === card.id);
    assert.ok(row, `证据来源表缺少 ${card.id}`);
    assert.equal(row.quote, card.quote);
    assert.equal(row.sourceLocator, card.sourceLocator ?? null);
    assert.equal(row.sourceHash, card.sourceHash);
    assert.equal(row.category, card.category);
    assert.equal(row.limitations, card.limitations);
    assert.equal(row.source, card.source);
    assert.equal(row.license ?? null, card.license ?? null);
    assert.ok(row.quote && row.quote.length > 0);
    assert.ok(row.sourceLocator && row.sourceLocator.length > 0);
    assert.match(row.sourceHash, /^(?:sha256:)?[0-9a-f]{64}$/);
    assert.ok(row.limitations && row.limitations.length > 0);
  }
  assert.ok(markdown.includes('## 12. 证据来源表'));
  for (const needle of ['引文', '原文定位', '哈希', '类别', '局限', 'real_public', 'demo_corpus']) {
    assert.ok(markdown.includes(needle), `证据来源表缺少列/类别：${needle}`);
  }
  for (const card of bundle.evidence) {
    assert.ok(markdown.includes(card.sourceLocator), `证据来源表缺少原文定位：${card.id}`);
    assert.ok(markdown.includes(card.sourceHash), `证据来源表缺少哈希：${card.id}`);
  }
  const demoRow = sources.find((s) => s.category === 'demo_corpus');
  assert.match(demoRow.limitations, /合成|演示/);
  assert.equal(demoRow.source.includes('演示语料'), true);
});

test('T-18B 导出与回放确定性：两次运行输出一致、既有章节/文件契约保持、无旧品牌/占位', () => {
  const first = runBuiltInDemo({ root, clock: fixedClock });
  const second = runBuiltInDemo({ root, clock: fixedClock });
  assert.equal(first.markdown, second.markdown, '两次运行 Markdown 档案应逐字一致');
  assert.deepEqual(first.bundle.charts, second.bundle.charts);
  assert.deepEqual(first.bundle.verificationSummary, second.bundle.verificationSummary);
  assert.deepEqual(first.bundle.evidenceSources, second.bundle.evidenceSources);
  assert.deepEqual(Object.keys(first.files).sort(), ['research-dossier.md', 'run-bundle.json']);

  const replayed = replayBuiltInDemo({ root, original: first.snapshot, clock: fixedClock });
  assert.equal(replayed.comparison.consistent, true, JSON.stringify(replayed.comparison.differences, null, 2));

  for (const heading of [
    '## 1. 研究问题与范围', '## 2. 证据卡', '## 3. 研究设计', '## 4. 数据画像', '## 5. 分析结果',
    '## 6. 草稿与主张台账', '## 7. 审稿与人工决定', '## 8. 已知局限', '## 9. 来源与哈希',
    '## 10. 数据图表（确定性内联 SVG）', '## 11. 验证摘要', '## 12. 证据来源表'
  ]) {
    assert.ok(first.markdown.includes(heading), `Markdown 缺少章节：${heading}`);
  }
  assert.equal(first.markdown.includes('研枢'), false);
  assert.equal(first.markdown.includes('占位'), false);
  assert.equal(JSON.stringify(first.bundle).includes('研枢'), false);
  assert.equal(JSON.stringify(first.bundle).includes('占位'), false);
});
