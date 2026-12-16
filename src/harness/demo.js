// 内置演示任务入口：加载真实 UCI 数据与证据卡、创建 Runtime、运行到 HUMAN_GATE 并按人工决定完成/导出。
// 纯确定性；不联网、不调用模型；可用于 Node 测试与后续单文件工作台。

import { loadBuiltInDemoInputs } from './demo-inputs.js';
import { ResearchRuntime } from './runtime.js';
import { compareRuns, verifyReplayCheckpoint } from './replay.js';

export const DEFAULT_GATE_DECISIONS = Object.freeze([
  Object.freeze({
    gateId: 'gate-01',
    action: 'accept_fix',
    actor: 'human:demo-operator',
    reason: '演示模式：采纳审稿修改建议（替换无依据/过度推断表述）'
  })
]);

export function createBuiltInRuntime({
  root,
  clock,
  guardConfig,
  runId = 'run-001',
  evidenceCards,
  scoutQuery,
  scoutLimit
} = {}) {
  const inputs = loadBuiltInDemoInputs({ root, evidenceCards });
  const runtime = new ResearchRuntime({
    ...inputs,
    clock,
    guardConfig,
    runId,
    scoutQuery,
    scoutLimit
  });
  return { runtime, inputs };
}

export function runBuiltInDemo({
  root,
  clock,
  guardConfig,
  runId = 'run-001',
  evidenceCards,
  autoDecide = true,
  gateDecisions,
  scoutQuery,
  scoutLimit
} = {}) {
  const { runtime, inputs } = createBuiltInRuntime({
    root,
    clock,
    guardConfig,
    runId,
    evidenceCards,
    scoutQuery,
    scoutLimit
  });
  const atGate = runtime.run();
  if (!autoDecide || atGate.status !== 'waiting_human') {
    return { runtime, inputs, atGate, snapshot: atGate, bundle: null, markdown: null, files: null };
  }
  const decisions = gateDecisions ?? DEFAULT_GATE_DECISIONS;
  const snapshot = runtime.applyGateDecisions(decisions);
  if (snapshot.status !== 'done') {
    return { runtime, inputs, atGate, snapshot, bundle: null, markdown: null, files: null };
  }
  const exported = runtime.exportRun();
  return {
    runtime,
    inputs,
    atGate,
    snapshot,
    bundle: exported.bundle,
    markdown: exported.markdown,
    files: exported.files
  };
}

export function replayBuiltInDemo({
  root,
  original,
  checkpointId,
  ...options
} = {}) {
  if (!original || typeof original !== 'object') {
    throw new TypeError('replayBuiltInDemo 需要 original 运行快照用于比对');
  }
  const result = runBuiltInDemo({ root, ...options });
  const comparison = compareRuns(original, result.snapshot);
  let checkpoint = null;
  if (checkpointId !== undefined) {
    checkpoint = verifyReplayCheckpoint(original, result.snapshot, checkpointId);
  }
  return { snapshot: result.snapshot, result, comparison, checkpoint };
}
