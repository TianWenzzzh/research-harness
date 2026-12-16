'use strict';
// T-07B 契约测试：Runtime 必须支持按阶段步进（供工作台真实驱动运行/暂停/单步），且与 run() 事件/产物完全一致。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createBuiltInRuntime } = require('../../src/harness/demo.js');
const { ResearchRuntime } = require('../../src/harness/runtime.js');
const { compareRuns, normalizeSessionEvents } = require('../../src/harness/replay.js');

const root = path.resolve(__dirname, '../..');

test('runNextStep：逐阶段推进，事件序列/产物/检查点与 run() 一致，第 7 次调用进入 HUMAN_GATE', () => {
  const batch = createBuiltInRuntime({ root });
  const expected = batch.runtime.run();
  assert.equal(expected.status, 'waiting_human');

  const stepped = createBuiltInRuntime({ root });
  let snapshot = null;
  const progress = [];
  for (let i = 0; i < 10; i++) {
    snapshot = stepped.runtime.snapshot();
    if (snapshot.status === 'waiting_human') break;
    snapshot = stepped.runtime.runNextStep();
    progress.push({
      status: snapshot.status,
      donePhaseCount: snapshot.workflowSteps.filter((s) => s.kind === 'phase' && s.status === 'done').length,
      gateStatus: snapshot.workflowSteps.find((s) => s.id === 'human_gate').status
    });
  }
  assert.equal(progress.length, 7, `应在 6 个阶段后第 7 次调用进入闸门等待，实际 ${JSON.stringify(progress)}`);
  assert.deepEqual(
    progress.slice(0, 6).map((p) => p.donePhaseCount),
    [1, 2, 3, 4, 5, 6],
    '每次 runNextStep 只应完成一个阶段'
  );
  assert.equal(progress[6].status, 'waiting_human');
  assert.equal(progress[6].gateStatus, 'waiting_human');
  assert.equal(progress[6].donePhaseCount, 6);
  assert.equal(snapshot.status, 'waiting_human');
  assert.equal(snapshot.gateWaitState, 'HUMAN_GATE');
  assert.equal(snapshot.finalizeBlocked, true);
  assert.equal(snapshot.artifacts.some((a) => a.type === 'dossier'), false);

  const comparison = compareRuns(expected, snapshot);
  assert.equal(comparison.consistent, true, JSON.stringify(comparison.differences, null, 2));
  assert.deepEqual(normalizeSessionEvents(snapshot.session), normalizeSessionEvents(expected.session));
});

test('runNextStep：可停下保持中间态（暂停语义），再次调用继续；闸门等待后为只读空操作', () => {
  const { runtime } = createBuiltInRuntime({ root });
  let snapshot = runtime.runNextStep();
  snapshot = runtime.runNextStep();
  snapshot = runtime.runNextStep();
  assert.equal(snapshot.status, 'running');
  const doneSteps = snapshot.workflowSteps.filter((s) => s.status === 'done').map((s) => s.id);
  assert.deepEqual(doneSteps, ['frame', 'scout', 'design']);
  assert.equal(snapshot.artifacts.some((a) => a.type === 'analysis'), false);
  const seqWhilePaused = snapshot.session.length;

  // 暂停期间不自动推进；未调用 runNextStep 时快照不变
  const again = runtime.snapshot();
  assert.equal(again.session.length, seqWhilePaused);
  assert.deepEqual(again.workflowSteps.filter((s) => s.status === 'done').map((s) => s.id), doneSteps);

  while (runtime.snapshot().status !== 'waiting_human') runtime.runNextStep();
  const atGate = runtime.snapshot();
  const afterGate = runtime.runNextStep();
  assert.equal(afterGate.status, 'waiting_human');
  assert.equal(afterGate.session.length, atGate.session.length, '进入闸门后继续调用不应产生新事件');
});

test('runNextStep 已启动后不得再调用 run()（避免重复运行/重复事件）', () => {
  const { runtime } = createBuiltInRuntime({ root });
  runtime.runNextStep();
  assert.throws(() => runtime.run(), { code: 'ALREADY_RUN' });
});

test('任务问题输入：mission.question 贯穿研究简报与草稿正文（工作台输入驱动真实 runtime）', () => {
  const { inputs } = createBuiltInRuntime({ root });
  const customQuestion = '数学成绩与学习时间之间有哪些可核对的关联？';
  const runtime = new ResearchRuntime({
    ...inputs,
    mission: { ...inputs.mission, question: customQuestion }
  });
  while (runtime.snapshot().status !== 'waiting_human') runtime.runNextStep();
  const snapshot = runtime.snapshot();
  const brief = snapshot.artifacts.find((a) => a.type === 'mission_brief');
  const draft = snapshot.artifacts.find((a) => a.id === 'art-draft-v1');
  assert.equal(brief.payload.question, customQuestion);
  assert.ok(draft.payload.markdown.includes(customQuestion), '草稿正文应使用任务问题输入，而不是写死旧问题');
});
