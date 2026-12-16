'use strict';
// T-06 契约测试：ContextAssembler 最小切片可追溯、内置工具注册表与角色权限/单写草稿。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { SessionLog } = require('../../src/harness/session.js');
const { Workspace } = require('../../src/harness/workspace.js');
const { ToolRegistry } = require('../../src/harness/tools.js');
const { RuntimeGuard } = require('../../src/harness/guards.js');
const { ContextAssembler, ContextError, ROLE_INPUT_CONTRACTS } = require('../../src/harness/context.js');
const { createBuiltInToolset } = require('../../src/harness/toolset.js');
const { normalizeEvidenceCollection } = require('../../src/harness/evidence.js');

const fixedClock = () => '2026-12-16T12:00:00.000Z';

const CSV = [
  'id;group;x;y',
  '1;a;1;2',
  '2;a;2;4',
  '3;b;3;6',
  '4;b;4;8'
].join('\n');

const DATASET = {
  id: 'ds-test',
  name: 'test-data',
  csvText: CSV,
  delimiter: ';',
  provenance: { sha256: 'c'.repeat(64), bytes: CSV.length, citation: '测试数据' }
};

const CARDS = normalizeEvidenceCollection([
  {
    id: 'ev-001',
    title: '学习时间与数学成绩示例',
    source: 'UCI 示例来源（测试夹具）',
    quote: '示例引用片段：学习时间与成绩相关。',
    category: 'real_public',
    relevance: 'high',
    sourceHash: 'sha256:' + 'd'.repeat(64)
  },
  {
    id: 'ev-002',
    title: '家庭支持示例',
    source: 'Study Agent 演示语料（合成）',
    quote: '合成演示文本，不是真实研究。',
    category: 'demo_corpus',
    relevance: 'background',
    sourceHash: 'fnv1a64:00000000000000bb'
  }
]);

function makeEnv() {
  const session = new SessionLog({ clock: fixedClock });
  const workspace = new Workspace({ session, clock: fixedClock });
  workspace.registerExternalId('ev-001');
  workspace.registerExternalId('ev-002');
  const brief = workspace.writeArtifact({
    logicalKey: 'art-mission-brief',
    type: 'mission_brief',
    producedBy: 'conductor',
    toolIds: ['write_artifact'],
    sourceIds: [],
    payload: { title: '测试任务' }
  });
  const protocol = workspace.writeArtifact({
    logicalKey: 'art-protocol',
    type: 'protocol',
    producedBy: 'methodologist',
    toolIds: ['write_artifact'],
    sourceIds: [],
    payload: { question: '测试问题' }
  });
  const evidenceSet = workspace.writeArtifact({
    logicalKey: 'art-evidence-set',
    type: 'evidence_set',
    producedBy: 'scout',
    toolIds: ['write_artifact'],
    sourceIds: ['ev-001', 'ev-002'],
    payload: { cards: CARDS }
  });
  return { session, workspace, brief, protocol, evidenceSet };
}

// ---------- ContextAssembler ----------

test('ContextAssembler 不变量 12：只装配已声明的 artifact/evidence/event，输出冻结且可追溯', () => {
  const { session, workspace, brief } = makeEnv();
  const seq1 = session.events[0].seq;
  const assembler = new ContextAssembler({ workspace, evidenceCards: CARDS, session });
  const ctx = assembler.assemble({
    roleId: 'scout',
    artifactIds: [brief.id],
    evidenceIds: ['ev-001'],
    eventSeqs: [seq1],
    task: { query: '数学成绩' }
  });
  assert.deepEqual(ctx.contextRefs, {
    roleId: 'scout',
    artifactIds: ['art-mission-brief-v1'],
    evidenceIds: ['ev-001'],
    eventSeqs: [seq1]
  });
  assert.deepEqual(Object.keys(ctx.artifacts), ['art-mission-brief-v1']);
  assert.deepEqual(Object.keys(ctx.evidence), ['ev-001']);
  assert.equal(ctx.artifacts['art-protocol-v1'], undefined, '未声明的产物不得进入上下文');
  assert.equal(ctx.evidence['ev-002'], undefined, '未声明的证据不得进入上下文');
  assert.equal(ctx.events.length, 1);
  assert.equal(ctx.events[0].seq, seq1);
  assert.equal(ctx.task.query, '数学成绩');
  assert.ok(Object.isFrozen(ctx));
  assert.ok(Object.isFrozen(ctx.contextRefs));
  assert.ok(Object.isFrozen(ctx.artifacts));
  assert.ok(Object.isFrozen(ctx.task));
  assert.ok(Object.isFrozen(ctx.evidence['ev-001']));
  assert.equal(typeof ctx.workspace, 'undefined');
  assert.equal(typeof ctx.session, 'undefined');
  assert.ok(ROLE_INPUT_CONTRACTS.scout.artifactTypes.includes('mission_brief'));
});

test('ContextAssembler 不变量 12：悬空 artifact/evidence/eventSeq 或越权类型直接失败', () => {
  const { session, workspace, evidenceSet } = makeEnv();
  const assembler = new ContextAssembler({ workspace, evidenceCards: CARDS, session });
  assert.throws(
    () => assembler.assemble({ roleId: 'scout', artifactIds: ['art-ghost-v1'] }),
    (err) => err instanceof ContextError && err.code === 'UNKNOWN_ARTIFACT'
  );
  assert.throws(
    () => assembler.assemble({ roleId: 'scout', artifactIds: ['art-mission-brief'] }),
    (err) => err instanceof ContextError && err.code === 'UNKNOWN_ARTIFACT'
  );
  assert.throws(
    () => assembler.assemble({ roleId: 'scout', evidenceIds: ['ev-404'] }),
    (err) => err instanceof ContextError && err.code === 'UNKNOWN_EVIDENCE'
  );
  assert.throws(
    () => assembler.assemble({ roleId: 'scout', artifactIds: ['art-mission-brief-v1'], eventSeqs: [999] }),
    (err) => err instanceof ContextError && err.code === 'UNKNOWN_EVENT'
  );
  // analyst 输入契约不包含 evidence_set 类型
  assert.throws(
    () => assembler.assemble({ roleId: 'analyst', artifactIds: [evidenceSet.id] }),
    (err) => err instanceof ContextError && err.code === 'ARTIFACT_TYPE_NOT_ALLOWED'
  );
  assert.throws(
    () => assembler.assemble({ roleId: '', artifactIds: [] }),
    (err) => err instanceof ContextError && err.code === 'UNKNOWN_ROLE'
  );
});

// ---------- Toolset ----------

function makeTools() {
  const { session, workspace } = makeEnv();
  const guard = new RuntimeGuard({ maxRetriesPerStep: 1, maxToolCallsPerRun: 100, maxTurns: 50 });
  const state = { cards: CARDS };
  const toolset = createBuiltInToolset({
    workspace,
    getEvidenceCards: () => state.cards,
    datasets: new Map([[DATASET.name, DATASET]])
  });
  const registry = new ToolRegistry({ session, guard, roles: toolset.roles });
  for (const spec of toolset.specs) registry.register(spec);
  return { session, workspace, guard, registry, toolset, state };
}

test('Toolset：注册自检通过、工具全部确定性、白名单与角色边界正确', () => {
  const { registry, toolset } = makeTools();
  const report = registry.selfCheck();
  assert.equal(report.ok, true);
  assert.ok(report.toolCount >= 7);
  for (const name of ['search_evidence', 'parse_csv', 'dataset_profile', 'compute_stats', 'write_artifact', 'verify_claims']) {
    assert.ok(registry.has(name), `缺少工具 ${name}`);
    assert.equal(registry.get(name).deterministic, true);
  }
  for (const role of ['conductor', 'scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer']) {
    assert.ok(toolset.roles[role].allowedTools.length > 0, `角色 ${role} 无工具白名单`);
  }
});

test('Toolset：角色只能调用白名单工具，越权调用被拒绝并写事件', () => {
  const { registry, session } = makeTools();
  assert.throws(
    () => registry.call({ toolName: 'compute_stats', roleId: 'reviewer', args: { dataset: 'test-data', target: 'y' } }),
    { code: 'ROLE_NOT_ALLOWED' }
  );
  assert.throws(
    () => registry.call({ toolName: 'search_evidence', roleId: 'analyst', args: { query: '数学' } }),
    { code: 'ROLE_NOT_ALLOWED' }
  );
  const rejected = session.events.filter((e) => e.type === 'tool_called' && e.payload.status === 'rejected');
  assert.ok(rejected.some((e) => e.payload.code === 'ROLE_NOT_ALLOWED'));
});

test('Toolset：scout 检索证据按关键词命中并标注类别', () => {
  const { registry } = makeTools();
  const res = registry.call({ toolName: 'search_evidence', roleId: 'scout', args: { query: '学习时间 成绩', limit: 5 } });
  assert.equal(res.total, 2);
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].id, 'ev-001');
  assert.equal(res.items[0].category, 'real_public');
  assert.ok(res.items.some((i) => i.id === 'ev-002' && i.category === 'demo_corpus'));
});

test('Toolset：analyst 通过工具完成 parse_csv/dataset_profile/compute_stats（真实计算带 n）', () => {
  const { registry } = makeTools();
  const parsed = registry.call({ toolName: 'parse_csv', roleId: 'analyst', args: { dataset: 'test-data' } });
  assert.equal(parsed.rowCount, 4);
  assert.deepEqual(parsed.columns, ['id', 'group', 'x', 'y']);
  const profile = registry.call({ toolName: 'dataset_profile', roleId: 'analyst', args: { dataset: 'test-data' } });
  assert.equal(profile.rowCount, 4);
  assert.equal(profile.columnCount, 4);
  assert.equal(profile.missingTotal, 0);
  assert.equal(typeof profile.missingStrategy, 'string');
  const stats = registry.call({
    toolName: 'compute_stats',
    roleId: 'analyst',
    args: { dataset: 'test-data', target: 'y', features: ['x'], groupVariables: ['group'] }
  });
  assert.equal(stats.n, 4);
  assert.equal(stats.summary.n, 4);
  assert.equal(stats.summary.mean, 5);
  assert.equal(stats.correlations.x.r, 1);
  assert.equal(stats.correlations.x.n, 4);
  assert.equal(stats.causalInference, false);
  assert.equal(stats.groupComparisons.group.groups.a.n, 2);
  assert.equal(stats.groupComparisons.group.groups.a.mean, 3);
  assert.equal(stats.groupComparisons.group.groups.b.mean, 7);
});

test('Toolset：write_artifact 通过 Registry 写入；producedBy 不可伪造、draft 单写者受保护', () => {
  const { registry, workspace, session } = makeTools();
  const created = registry.call({
    toolName: 'write_artifact',
    roleId: 'synthesizer',
    args: {
      logicalKey: 'art-draft',
      type: 'draft',
      producedBy: 'synthesizer',
      sourceIds: ['ev-001'],
      payload: { markdown: '# 初稿' }
    }
  });
  assert.equal(created.id, 'art-draft-v1');
  assert.equal(created.producedBy, 'synthesizer');
  assert.equal(workspace.get('art-draft-v1').payload.markdown, '# 初稿');

  // 伪造 producedBy 被 preTool 拒绝
  assert.throws(
    () => registry.call({
      toolName: 'write_artifact',
      roleId: 'reviewer',
      args: { logicalKey: 'art-draft', type: 'draft', producedBy: 'synthesizer', sourceIds: [], payload: { markdown: '# hacked' } }
    }),
    { code: 'PRE_TOOL_REJECTED' }
  );
  // 非授权角色写 review 之外的产物类型被拒绝
  assert.throws(
    () => registry.call({
      toolName: 'write_artifact',
      roleId: 'reviewer',
      args: { logicalKey: 'art-analysis', type: 'analysis', producedBy: 'reviewer', sourceIds: [], payload: {} }
    }),
    { code: 'PRE_TOOL_REJECTED' }
  );
  // Reviewer 也不能直接写 draft（即使 preTool/type 允许，Workspace 单写者也拒绝）
  assert.throws(
    () => registry.call({
      toolName: 'write_artifact',
      roleId: 'reviewer',
      args: { logicalKey: 'art-draft', type: 'draft', producedBy: 'reviewer', sourceIds: [], payload: { markdown: '# hijack' } }
    }),
    { code: 'PRE_TOOL_REJECTED' }
  );
  assert.equal(workspace.get('art-draft-v1').payload.markdown, '# 初稿');
  const rejected = session.events.filter((e) => e.type === 'tool_called' && e.payload.status === 'rejected');
  assert.ok(rejected.length >= 3);
  assert.ok(rejected.every((e) => e.refs.length >= 0));
});

test('Toolset：reviewer 的 verify_claims 返回确定性校验报告', () => {
  const { registry, workspace } = makeTools();
  const analysis = workspace.writeArtifact({
    logicalKey: 'art-analysis',
    type: 'analysis',
    producedBy: 'analyst',
    sourceIds: [],
    payload: {
      n: 4,
      missingStrategy: 'pairwise_complete',
      missingNote: '逐对剔除，不填补',
      causalInference: false,
      summary: { variable: 'y', n: 4, missing: 0, mean: 5, median: 5, stdev: 2.581988897471611, min: 2, max: 8 },
      correlations: {},
      groupComparisons: {}
    }
  });
  const ledger = workspace.writeArtifact({
    logicalKey: 'art-claim-ledger',
    type: 'claim_ledger',
    producedBy: 'synthesizer',
    sourceIds: [analysis.id],
    payload: {
      claims: [
        {
          id: 'clm-001', text: 'y 均值为 5', section: 'results', claimType: 'empirical',
          evidenceIds: [], artifactIds: [analysis.id], verification: 'supported',
          numberRefs: [{ name: 'summary.mean', value: 5, sourceArtifactId: analysis.id, sourcePath: 'summary.mean' }]
        },
        {
          id: 'clm-002', text: 'y 均值为 99', section: 'results', claimType: 'empirical',
          evidenceIds: [], artifactIds: [analysis.id], verification: 'supported',
          numberRefs: [{ name: 'summary.mean', value: 99, sourceArtifactId: analysis.id, sourcePath: 'summary.mean' }]
        }
      ]
    }
  });
  const report = registry.call({ toolName: 'verify_claims', roleId: 'reviewer', args: { claimLedgerId: ledger.id } });
  assert.equal(report.status, 'fail');
  assert.ok(report.failures.some((f) => f.code === 'number_mismatch' && f.claimId === 'clm-002'));
});
