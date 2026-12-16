// 运行守卫：步骤状态机（非法转移拒绝）、每步重试上限、工具调用预算、最大轮次。
// 契约见 docs/contracts.md v0.2 不变量 16 与 architecture.md graph.js / guards.js。

export const STEP_STATUSES = Object.freeze([
  'pending',
  'ready',
  'running',
  'waiting_human',
  'done',
  'failed',
  'skipped'
]);

export const STEP_TRANSITIONS = Object.freeze({
  pending: Object.freeze(['ready', 'running', 'skipped']),
  ready: Object.freeze(['running', 'failed', 'skipped']),
  running: Object.freeze(['done', 'failed', 'waiting_human']),
  waiting_human: Object.freeze(['running', 'failed', 'skipped']),
  done: Object.freeze([]),
  failed: Object.freeze([]),
  skipped: Object.freeze([])
});

const TRANSITION_EVENT_TYPES = Object.freeze({
  running: 'step_started',
  done: 'step_finished',
  failed: 'step_failed',
  waiting_human: 'gate_waiting'
});

export class GuardError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'GuardError';
    this.code = code;
    this.details = details;
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function assertStepId(stepId) {
  if (typeof stepId !== 'string' || stepId.trim() === '') {
    throw new GuardError('INVALID_STEP', 'stepId 必须是非空字符串');
  }
}

function assertStatus(status) {
  if (!STEP_STATUSES.includes(status)) {
    throw new GuardError('INVALID_STATUS', `未知步骤状态：${String(status)}`);
  }
}

/** 步骤状态机：只允许声明的转移；非法转移抛 GuardError(ILLEGAL_TRANSITION) 且不改变状态。 */
export class StepStateMachine {
  #statuses = new Map();

  constructor(initial = {}) {
    if (!isPlainObject(initial)) throw new GuardError('INVALID_STEP', 'initial 必须是普通对象');
    for (const [stepId, status] of Object.entries(initial)) this.addStep(stepId, status);
  }

  addStep(stepId, status = 'pending') {
    assertStepId(stepId);
    assertStatus(status);
    if (this.#statuses.has(stepId)) {
      throw new GuardError('STEP_ALREADY_EXISTS', `步骤已存在：${stepId}`, { stepId });
    }
    this.#statuses.set(stepId, status);
    return status;
  }

  statusOf(stepId) {
    return this.#statuses.get(stepId);
  }

  canTransition(from, to) {
    return STEP_STATUSES.includes(from) && STEP_STATUSES.includes(to) && STEP_TRANSITIONS[from].includes(to);
  }

  allowedNext(stepId) {
    const status = this.#requireStatus(stepId);
    return Object.freeze([...STEP_TRANSITIONS[status]]);
  }

  transition(stepId, to, { session = null, actor = 'system', eventPayload = {}, refs = [] } = {}) {
    const from = this.#requireStatus(stepId);
    assertStatus(to);
    if (!this.canTransition(from, to)) {
      throw new GuardError('ILLEGAL_TRANSITION', `非法步骤转移：${stepId} ${from} → ${to}`, { stepId, from, to });
    }
    if (session !== null) {
      if (typeof session !== 'object' || typeof session.append !== 'function') {
        throw new GuardError('INVALID_CONFIG', 'session 必须提供 append()');
      }
      if (typeof actor !== 'string' || actor.trim() === '') {
        throw new GuardError('INVALID_CONFIG', 'actor 必须是非空字符串');
      }
      const eventType = TRANSITION_EVENT_TYPES[to];
      if (eventType) {
        session.append({
          type: eventType,
          actor,
          trust: 'system',
          stepId,
          refs,
          payload: { from, to, ...eventPayload }
        });
      }
    }
    this.#statuses.set(stepId, to);
    return to;
  }

  snapshot() {
    return Object.freeze(Object.fromEntries(this.#statuses));
  }

  #requireStatus(stepId) {
    assertStepId(stepId);
    if (!this.#statuses.has(stepId)) {
      throw new GuardError('UNKNOWN_STEP', `未注册步骤：${stepId}`, { stepId });
    }
    return this.#statuses.get(stepId);
  }
}

function readBudget(config, key, min) {
  const value = config[key];
  if (!Number.isInteger(value) || value < min) {
    throw new GuardError('INVALID_GUARD_CONFIG', `配置 ${key} 必须是 >= ${min} 的整数`, { key, value });
  }
  return value;
}

/**
 * 运行守卫：三类预算必须在 Runtime 配置中显式声明。
 * - maxRetriesPerStep：每步在首次尝试之外允许的重试次数（总尝试次数 = 1 + maxRetriesPerStep）
 * - maxToolCallsPerRun：单次运行允许的工具调用总次数
 * - maxTurns：单次运行允许的最大轮次
 */
export class RuntimeGuard {
  #maxRetriesPerStep;
  #maxToolCallsPerRun;
  #maxTurns;
  #attempts = new Map();
  #toolCalls = 0;
  #turns = 0;

  constructor(config) {
    if (!isPlainObject(config)) {
      throw new GuardError('INVALID_GUARD_CONFIG', 'RuntimeGuard 需要显式配置对象');
    }
    this.#maxRetriesPerStep = readBudget(config, 'maxRetriesPerStep', 0);
    this.#maxToolCallsPerRun = readBudget(config, 'maxToolCallsPerRun', 1);
    this.#maxTurns = readBudget(config, 'maxTurns', 1);
  }

  get maxRetriesPerStep() {
    return this.#maxRetriesPerStep;
  }

  get maxAttemptsPerStep() {
    return this.#maxRetriesPerStep + 1;
  }

  get maxToolCallsPerRun() {
    return this.#maxToolCallsPerRun;
  }

  get maxTurns() {
    return this.#maxTurns;
  }

  get toolCallsUsed() {
    return this.#toolCalls;
  }

  get toolCallsRemaining() {
    return Math.max(0, this.#maxToolCallsPerRun - this.#toolCalls);
  }

  get turnsUsed() {
    return this.#turns;
  }

  attemptsUsed(stepId) {
    return this.#attempts.get(stepId) ?? 0;
  }

  canRetryStep(stepId) {
    return this.attemptsUsed(stepId) < this.maxAttemptsPerStep;
  }

  beginStepAttempt(stepId) {
    assertStepId(stepId);
    const used = this.attemptsUsed(stepId);
    if (used >= this.maxAttemptsPerStep) {
      throw new GuardError(
        'RETRY_LIMIT_EXCEEDED',
        `步骤 ${stepId} 超过重试上限：已尝试 ${used} 次，最多 ${this.maxAttemptsPerStep} 次`,
        { stepId, attempts: used, maxRetriesPerStep: this.#maxRetriesPerStep, maxAttemptsPerStep: this.maxAttemptsPerStep }
      );
    }
    const next = used + 1;
    this.#attempts.set(stepId, next);
    return next;
  }

  consumeToolCall() {
    if (this.#toolCalls >= this.#maxToolCallsPerRun) {
      throw new GuardError(
        'TOOL_BUDGET_EXCEEDED',
        `工具调用超过预算：已用 ${this.#toolCalls} 次，上限 ${this.#maxToolCallsPerRun} 次`,
        { used: this.#toolCalls, max: this.#maxToolCallsPerRun }
      );
    }
    this.#toolCalls += 1;
    return this.#toolCalls;
  }

  beginTurn() {
    if (this.#turns >= this.#maxTurns) {
      throw new GuardError(
        'TURN_BUDGET_EXCEEDED',
        `运行轮次超过上限：已用 ${this.#turns} 轮，上限 ${this.#maxTurns} 轮`,
        { used: this.#turns, max: this.#maxTurns }
      );
    }
    this.#turns += 1;
    return this.#turns;
  }
}
