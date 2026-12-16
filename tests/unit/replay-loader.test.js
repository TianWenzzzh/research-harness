'use strict';
// T-06 回放一致性、checkpoint 复算与 T-08 证据卡文件接口消费（不写入 T-08 所属文件）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runBuiltInDemo, replayBuiltInDemo } = require('../../src/harness/demo.js');
const { loadBuiltInDemoInputs } = require('../../src/harness/demo-inputs.js');
const { normalizeArtifacts, normalizeSessionEvents, compareRuns } = require('../../src/harness/replay.js');
const { EvidenceError } = require('../../src/harness/evidence.js');

const root = path.resolve(__dirname, '../..');

test('内置任务回放：固定输入与引擎版本下产物规范化 payload/hash 与事件一致', () => {
  const first = runBuiltInDemo({ root });
  const second = replayBuiltInDemo({ root, original: first.snapshot });
  assert.equal(second.comparison.consistent, true, JSON.stringify(second.comparison.differences, null, 2));
  assert.deepEqual(second.comparison.differences, []);

  const a = normalizeArtifacts(first.snapshot.artifacts);
  const b = normalizeArtifacts(second.snapshot.artifacts);
  assert.deepEqual(a.map((x) => [x.logicalKey, x.version, x.id, x.supersedes ?? null, x.hash]), b.map((x) => [x.logicalKey, x.version, x.id, x.supersedes ?? null, x.hash]));
  assert.equal(a.find((x) => x.id === 'art-draft-v2').hash, b.find((x) => x.id === 'art-draft-v2').hash);

  const eventsA = normalizeSessionEvents(first.snapshot.session);
  const eventsB = normalizeSessionEvents(second.snapshot.session);
  assert.deepEqual(eventsA, eventsB);
  assert.deepEqual(verifyShape(first.snapshot, second.snapshot), []);

  // 从检查点复算：重放后对应产物的哈希与检查点记录一致
  const cp = first.snapshot.checkpoints.find((c) => c.completedStepIds.includes('review'));
  assert.ok(cp);
  const replayed = replayBuiltInDemo({ root, original: first.snapshot, checkpointId: cp.id });
  assert.equal(replayed.checkpoint.ok, true, JSON.stringify(replayed.checkpoint.mismatches));
  assert.equal(replayed.snapshot.status, 'done');
  assert.equal(replayed.snapshot.checkpoints.some((c) => c.id === cp.id && c.lastSeq === cp.lastSeq), true);
});

function verifyShape(a, b) {
  const diffs = [];
  if (a.artifacts.length !== b.artifacts.length) diffs.push('artifacts.length');
  if (a.claims.length !== b.claims.length) diffs.push('claims.length');
  if (a.findings.length !== b.findings.length) diffs.push('findings.length');
  if (a.decisions.length !== b.decisions.length) diffs.push('decisions.length');
  return diffs;
}

test('compareRuns 能检出产物 payload/hash 不一致', () => {
  const first = runBuiltInDemo({ root, autoDecide: false });
  const second = runBuiltInDemo({ root, autoDecide: false });
  const tampered = JSON.parse(JSON.stringify(second.atGate));
  const draft = tampered.artifacts.find((a) => a.id === 'art-draft-v1');
  draft.payload.markdown = '# 被篡改';
  draft.hash = 'fnv1a64:ffffffffffffffff';
  const cmp = compareRuns(first.atGate, tampered);
  assert.equal(cmp.consistent, false);
  assert.ok(cmp.differences.length > 0);
});

test('loadBuiltInDemoInputs：无 cards.json 时由真实来源清单派生证据卡，不伪造来源/结果', (t) => {
  // 隔离仓库当前状态：T-08 的 cards.json 已入库，回退路径必须在没有 cards.json 的临时根上验证
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t06-fallback-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  for (const rel of ['public-samples/uci-student-performance.source.json', 'src/data/uci-student-performance/student-mat.csv']) {
    const dest = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(root, rel), dest);
  }
  assert.equal(fs.existsSync(path.join(tmp, 'src/data/evidence/cards.json')), false);
  const inputs = loadBuiltInDemoInputs({ root: tmp });
  assert.equal(inputs.evidenceSource, 'manifest-fallback');
  assert.ok(inputs.evidenceCards.length >= 1);
  const card = inputs.evidenceCards[0];
  assert.equal(card.category, 'real_public');
  assert.match(card.source, /UCI Machine Learning Repository/);
  assert.match(card.sourceHash, /^sha256:[0-9a-f]{64}$/);
  assert.ok(card.quote.length > 10);
  assert.match(inputs.inputHashes['public-samples/uci-student-performance.source.json'], /^[0-9a-f]{64}$/);
  assert.match(inputs.inputHashes['src/data/uci-student-performance/student-mat.csv'], /^[0-9a-f]{64}$/);
  assert.equal(inputs.dataset.rowCountExpected, 395);
  assert.equal(inputs.provenance.evidenceSource, 'manifest-fallback');
});

test('loadBuiltInDemoInputs：消费 T-08 cards.json 字段（真实公开 + 演示语料），类别门控生效', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t06-cards-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const relManifest = 'public-samples/uci-student-performance.source.json';
  const relDataset = 'src/data/uci-student-performance/student-mat.csv';
  for (const rel of [relManifest, relDataset]) {
    const dest = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(root, rel), dest);
  }
  const cards = {
    schemaVersion: '0.1',
    cards: [
      {
        id: 'ev-001',
        title: 'Student Performance 数据集来源说明',
        authors: 'Cortez, P.',
        year: '2008',
        source: 'UCI Machine Learning Repository, Dataset 320, https://archive.ics.uci.edu/dataset/320/student+performance',
        quote: '真实公开数据集页面记录（测试夹具引用片段）。',
        category: 'real_public',
        relevance: 'high',
        limitations: '观察性数据，不可推断因果。',
        retrievedAt: '2026-12-16T08:00:04Z',
        sourceHash: 'sha256:e47f9ee225e1ee6e69b7564e6dac7123e80b8486677fe111f351964cef5dec80'
      },
      {
        id: 'ev-002',
        title: '【演示语料·非真实文献】学习时间与数学成绩示例',
        source: 'Study Agent 演示语料（合成；非公开文献）',
        quote: '【合成演示文本，不是真实论文】示例摘录。',
        category: 'demo_corpus',
        relevance: 'weak',
        sourceHash: 'fnv1a64:00000000000000cc'
      }
    ]
  };
  const cardsPath = path.join(tmp, 'src/data/evidence/cards.json');
  fs.mkdirSync(path.dirname(cardsPath), { recursive: true });
  fs.writeFileSync(cardsPath, JSON.stringify(cards, null, 2));

  const inputs = loadBuiltInDemoInputs({ root: tmp });
  assert.equal(inputs.evidenceSource, 'cards.json');
  assert.equal(inputs.evidenceCards.length, 2);
  assert.equal(inputs.evidenceCards[1].category, 'demo_corpus');
  assert.match(inputs.inputHashes['src/data/evidence/cards.json'], /^[0-9a-f]{64}$/);
  assert.equal(inputs.provenance.evidenceSource, 'cards.json');

  const result = runBuiltInDemo({ root: tmp });
  assert.equal(result.snapshot.status, 'done');
  const evidenceSet = result.snapshot.artifacts.find((a) => a.type === 'evidence_set');
  assert.equal(evidenceSet.payload.cards.length, 2);
  const demoClaim = result.snapshot.claims.find((c) => c.evidenceIds.includes('ev-002'));
  assert.ok(demoClaim);
  assert.notEqual(demoClaim.verification, 'supported');
  assert.ok(['weak', 'needs_evidence', 'unsupported'].includes(demoClaim.verification));
  assert.ok(result.markdown.includes('演示语料'));
  assert.ok(result.markdown.includes('真实公开数据/文献'));
  assert.equal(result.markdown.includes('研枢'), false);
});

test('loadBuiltInDemoInputs：cards.json 非法（缺 quote）时直接失败，不静默忽略', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t06-badcards-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  for (const rel of ['public-samples/uci-student-performance.source.json', 'src/data/uci-student-performance/student-mat.csv']) {
    const dest = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(root, rel), dest);
  }
  const cardsPath = path.join(tmp, 'src/data/evidence/cards.json');
  fs.mkdirSync(path.dirname(cardsPath), { recursive: true });
  fs.writeFileSync(cardsPath, JSON.stringify({
    cards: [{ id: 'ev-001', title: '缺字段', source: '来源', category: 'real_public', relevance: 'high' }]
  }));
  assert.throws(() => loadBuiltInDemoInputs({ root: tmp }), EvidenceError);
});
