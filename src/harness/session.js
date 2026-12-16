// SessionLog（append-only 事件日志）与 CheckpointStore（快照/fork 基础）。
// 契约见 docs/contracts.md v0.2 第 2.1 节与不变量 11、13。

import { canonicalJson, deepFreeze } from './hash.js';

export const TRUST_LEVELS = Object.freeze([
  'system',
  'user_input',
  'demo_corpus',
  'tool_output',
  'model_output'
]);

export const SESSION_EVENT_TYPES = Object.freeze([
  'run_started',
  'step_started',
  'tool_called',
  'artifact_created',
  'finding_created',
  'gate_waiting',
  'gate_decided',
  'step_finished',
  'step_failed',
  'run_finished'
]);

export class SessionError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'SessionError';
    this.code = code;
    this.details = details;
  }
}

export class CheckpointError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'CheckpointError';
    this.code = code;
    this.details = details;
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function assertNonEmptyString(value, code, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new SessionError(code, `${label} 必须是非空字符串`);
  }
  return value;
}

function clonePayload(payload) {
  if (!isPlainObject(payload)) {
    throw new SessionError('INVALID_EVENT', 'SessionEvent.payload 必须是普通对象');
  }
  try {
    return deepFreeze(JSON.parse(canonicalJson(payload)));
  } catch (err) {
    throw new SessionError('INVALID_EVENT', `SessionEvent.payload 必须可 JSON 序列化：${err.message}`);
  }
}

function normalizeEvent(input, seq, at) {
  if (!isPlainObject(input)) throw new SessionError('INVALID_EVENT', '事件必须是普通对象');
  if (input.seq !== undefined && input.seq !== seq) {
    throw new SessionError('INVALID_SEQUENCE', `事件 seq 必须严格递增：期望 ${seq}，收到 ${input.seq}`);
  }
  if (!SESSION_EVENT_TYPES.includes(input.type)) {
    throw new SessionError('INVALID_TYPE', `未知 SessionEvent 类型：${String(input.type)}`);
  }
  const actor = assertNonEmptyString(input.actor, 'INVALID_EVENT', 'actor');
  if (!TRUST_LEVELS.includes(input.trust)) {
    throw new SessionError('INVALID_TRUST', `trust 必须是 ${TRUST_LEVELS.join(' | ')} 之一`);
  }
  if (input.refs !== undefined && !Array.isArray(input.refs)) {
    throw new SessionError('INVALID_EVENT', 'refs 必须是字符串数组');
  }
  const refs = input.refs === undefined ? [] : input.refs;
  for (const ref of refs) assertNonEmptyString(ref, 'INVALID_EVENT', 'refs 元素');
  if (input.stepId !== undefined) assertNonEmptyString(input.stepId, 'INVALID_EVENT', 'stepId');
  const payload = input.payload === undefined ? deepFreeze({}) : clonePayload(input.payload);
  if (typeof at !== 'string' || at.trim() === '') {
    throw new SessionError('INVALID_EVENT', '事件时间戳必须是非空字符串');
  }

  const event = { seq, type: input.type, at, actor, refs: deepFreeze([...refs]), trust: input.trust };
  if (input.stepId !== undefined) event.stepId = input.stepId;
  event.payload = payload;
  return deepFreeze(event);
}

export class SessionLog {
  #events = [];
  #clock;

  constructor({ clock } = {}) {
    if (clock !== undefined && typeof clock !== 'function') {
      throw new SessionError('INVALID_CONFIG', 'clock 必须是返回 ISO 字符串的函数');
    }
    this.#clock = clock ?? (() => new Date().toISOString());
  }

  /** 只追加事件；seq 由日志分配，从 1 连续递增。返回冻结事件。 */
  append(input) {
    const seq = this.#events.length + 1;
    const at = this.#clock();
    const event = normalizeEvent(input, seq, at);
    this.#events.push(event);
    return event;
  }

  /** 返回冻结的事件快照（数组与事件本身均不可变）。 */
  get events() {
    return Object.freeze([...this.#events]);
  }

  get size() {
    return this.#events.length;
  }

  get lastSeq() {
    return this.#events.length;
  }

  get(seq) {
    return this.#events[seq - 1];
  }

  toJSON() {
    return this.events;
  }

  /** 从已记录事件恢复日志（用于回放/导入），严格校验 seq 从 1 连续递增。 */
  static fromEvents(events) {
    if (!Array.isArray(events)) throw new SessionError('INVALID_EVENT', 'events 必须是数组');
    const log = new SessionLog({ clock: () => '1970-01-01T00:00:00.000Z' });
    const restored = [];
    events.forEach((raw, index) => {
      if (!isPlainObject(raw)) throw new SessionError('INVALID_EVENT', '事件必须是普通对象');
      const expected = index + 1;
      if (raw.seq !== expected) {
        throw new SessionError('INVALID_SEQUENCE', `事件 seq 必须从 1 连续递增：期望 ${expected}，收到 ${raw.seq}`);
      }
      restored.push(normalizeEvent(raw, expected, raw.at));
    });
    log.#events = restored;
    return log;
  }
}

function requireClock(clock) {
  if (clock !== undefined && typeof clock !== 'function') {
    throw new CheckpointError('INVALID_CONFIG', 'clock 必须是返回 ISO 字符串的函数');
  }
  return clock ?? (() => new Date().toISOString());
}

function normalizeStepIds(completedStepIds) {
  if (!Array.isArray(completedStepIds)) {
    throw new CheckpointError('INVALID_CHECKPOINT', 'completedStepIds 必须是字符串数组');
  }
  for (const id of completedStepIds) {
    if (typeof id !== 'string' || id.trim() === '') {
      throw new CheckpointError('INVALID_CHECKPOINT', 'completedStepIds 元素必须是非空字符串');
    }
  }
  return deepFreeze([...completedStepIds]);
}

function normalizeHashes(hashes) {
  if (!isPlainObject(hashes)) {
    throw new CheckpointError('INVALID_CHECKPOINT', 'artifactHashes 必须是普通对象');
  }
  try {
    JSON.parse(canonicalJson(hashes));
  } catch (err) {
    throw new CheckpointError('INVALID_CHECKPOINT', `artifactHashes 必须可序列化：${err.message}`);
  }
  return deepFreeze({ ...hashes });
}

export class CheckpointStore {
  #checkpoints = new Map();
  #order = [];
  #counter = 0;
  #clock;

  constructor({ clock } = {}) {
    this.#clock = requireClock(clock);
  }

  #nextId() {
    this.#counter += 1;
    return `ckpt-${String(this.#counter).padStart(3, '0')}`;
  }

  create({ runId, session, workspace, completedStepIds = [], baseCheckpointId } = {}) {
    if (typeof runId !== 'string' || runId.trim() === '') {
      throw new CheckpointError('INVALID_CHECKPOINT', 'runId 必须是非空字符串');
    }
    if (!session || typeof session !== 'object' || !Number.isInteger(session.lastSeq) || session.lastSeq < 0) {
      throw new CheckpointError('INVALID_CHECKPOINT', 'session 必须是有效的 SessionLog');
    }
    if (!workspace || typeof workspace.artifactHashes !== 'function') {
      throw new CheckpointError('INVALID_CHECKPOINT', 'workspace 必须提供 artifactHashes()');
    }
    if (baseCheckpointId !== undefined && !this.#checkpoints.has(baseCheckpointId)) {
      throw new CheckpointError('UNKNOWN_CHECKPOINT', `baseCheckpointId 不存在：${String(baseCheckpointId)}`);
    }
    const completed = normalizeStepIds(completedStepIds);
    const artifactHashes = normalizeHashes(workspace.artifactHashes());
    const at = this.#clock();
    if (typeof at !== 'string' || at.trim() === '') {
      throw new CheckpointError('INVALID_CHECKPOINT', 'createdAt 必须是非空字符串');
    }
    const checkpoint = {
      id: this.#nextId(),
      runId,
      lastSeq: session.lastSeq,
      completedStepIds: completed,
      artifactHashes,
      createdAt: at
    };
    if (baseCheckpointId !== undefined) checkpoint.baseCheckpointId = baseCheckpointId;
    deepFreeze(checkpoint);
    this.#checkpoints.set(checkpoint.id, checkpoint);
    this.#order.push(checkpoint.id);
    return checkpoint;
  }

  /** 从已有检查点 fork：生成新检查点并记录 baseCheckpointId，不修改原检查点。 */
  fork(baseCheckpointId, { runId } = {}) {
    const base = this.#checkpoints.get(baseCheckpointId);
    if (!base) throw new CheckpointError('UNKNOWN_CHECKPOINT', `检查点不存在：${String(baseCheckpointId)}`);
    if (typeof runId !== 'string' || runId.trim() === '') {
      throw new CheckpointError('INVALID_CHECKPOINT', 'fork 需要新的 runId');
    }
    const at = this.#clock();
    if (typeof at !== 'string' || at.trim() === '') {
      throw new CheckpointError('INVALID_CHECKPOINT', 'createdAt 必须是非空字符串');
    }
    const forked = deepFreeze({
      id: this.#nextId(),
      runId,
      lastSeq: base.lastSeq,
      completedStepIds: deepFreeze([...base.completedStepIds]),
      artifactHashes: deepFreeze({ ...base.artifactHashes }),
      createdAt: at,
      baseCheckpointId: base.id
    });
    this.#checkpoints.set(forked.id, forked);
    this.#order.push(forked.id);
    return forked;
  }

  get(id) {
    return this.#checkpoints.get(id);
  }

  list() {
    return Object.freeze(this.#order.map((id) => this.#checkpoints.get(id)));
  }

  /**
   * 校验检查点：artifactHashes 必须与 checkpoint.lastSeq 时点的产物集合逐键一致
   * （缺失键/额外键/错误哈希均报错），且 lastSeq 不得超出 SessionLog 事件上界。
   */
  verify(checkpointOrId, workspace) {
    const checkpoint = typeof checkpointOrId === 'string' ? this.#checkpoints.get(checkpointOrId) : checkpointOrId;
    if (!checkpoint) throw new CheckpointError('UNKNOWN_CHECKPOINT', `检查点不存在：${String(checkpointOrId)}`);
    if (!workspace || typeof workspace.artifactHashes !== 'function') {
      throw new CheckpointError('INVALID_CHECKPOINT', 'workspace 必须提供 artifactHashes()');
    }
    const mismatches = [];
    if (!isPlainObject(checkpoint.artifactHashes)) {
      mismatches.push({ reason: 'invalid_artifact_hashes', expected: 'object', actual: typeof checkpoint.artifactHashes });
    }
    if (!Number.isInteger(checkpoint.lastSeq) || checkpoint.lastSeq < 0) {
      mismatches.push({ reason: 'invalid_lastSeq', expected: 'non-negative integer', actual: checkpoint.lastSeq });
    } else {
      const sessionLastSeq = Number.isInteger(workspace.sessionLastSeq) ? workspace.sessionLastSeq : null;
      if (sessionLastSeq !== null && checkpoint.lastSeq > sessionLastSeq) {
        mismatches.push({ reason: 'lastSeq_out_of_range', expected: sessionLastSeq, actual: checkpoint.lastSeq });
      }
    }
    if (isPlainObject(checkpoint.artifactHashes)) {
      const expectedHashes = typeof workspace.artifactHashesUpToSeq === 'function' && Number.isInteger(checkpoint.lastSeq)
        ? workspace.artifactHashesUpToSeq(checkpoint.lastSeq)
        : null;
      const basis = expectedHashes ?? workspace.artifactHashes();
      for (const [artifactId, expected] of Object.entries(basis)) {
        if (!Object.prototype.hasOwnProperty.call(checkpoint.artifactHashes, artifactId)) {
          mismatches.push({ artifactId, expected, actual: null, reason: 'missing_hash' });
          continue;
        }
        const actual = checkpoint.artifactHashes[artifactId];
        if (actual !== expected) mismatches.push({ artifactId, expected, actual });
      }
      for (const [artifactId, actual] of Object.entries(checkpoint.artifactHashes)) {
        if (!Object.prototype.hasOwnProperty.call(basis, artifactId)) {
          mismatches.push({ artifactId, expected: null, actual, reason: 'unexpected_hash' });
        }
      }
    }
    return { ok: mismatches.length === 0, mismatches };
  }
}
