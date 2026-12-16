// 人工闸门：finding 状态机、GateDecision 校验、override 必须人类 + 非空理由并留痕。
// 契约见 docs/contracts.md v0.2.1 第 2 节 ReviewFinding / GateDecision 与不变量 4。

export const FINDING_SEVERITIES = Object.freeze(['blocker', 'major', 'minor']);
export const FINDING_STATUSES = Object.freeze(['open', 'resolved', 'overridden', 'dismissed_with_reason']);
export const GATE_ACTIONS = Object.freeze(['accept_fix', 'edit', 'override', 'request_more']);
export const FINDING_CATEGORIES = Object.freeze([
  'no_evidence',
  'overreach',
  'number_mismatch',
  'citation',
  'limitation',
  'methodology',
  'other'
]);

export class GateError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'GateError';
    this.code = code;
    this.details = details;
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function normalizeFinding(raw, index = 0) {
  if (!isPlainObject(raw)) throw new GateError('INVALID_FINDING', `finding[${index}] 必须是普通对象`);
  if (!nonEmptyString(raw.id)) throw new GateError('INVALID_FINDING', `finding[${index}] id 必须是非空字符串`);
  if (!FINDING_SEVERITIES.includes(raw.severity)) {
    throw new GateError('INVALID_FINDING', `finding ${raw.id} severity 非法：${String(raw.severity)}`);
  }
  if (!FINDING_CATEGORIES.includes(raw.category)) {
    throw new GateError('INVALID_FINDING', `finding ${raw.id} category 非法：${String(raw.category)}`);
  }
  if (!nonEmptyString(raw.message)) throw new GateError('INVALID_FINDING', `finding ${raw.id} 缺少 message`);
  const status = raw.status ?? 'open';
  if (!FINDING_STATUSES.includes(status)) {
    throw new GateError('INVALID_FINDING', `finding ${raw.id} status 非法：${String(status)}`);
  }
  const finding = {
    id: raw.id,
    severity: raw.severity,
    category: raw.category,
    message: raw.message,
    status
  };
  if (raw.claimId !== undefined) finding.claimId = raw.claimId;
  if (raw.suggestedAction !== undefined) finding.suggestedAction = raw.suggestedAction;
  return finding;
}

/**
 * 校验单条 GateDecision 的字段与业务约束；不修改 finding 状态。
 * - action 必须是 accept_fix / edit / override / request_more
 * - actor 必填
 * - override 必须有非空 reason 且 actor 以 `human:` 开头
 */
export function validateGateDecision(decision, { findings = [], gateId } = {}) {
  if (!isPlainObject(decision)) throw new GateError('INVALID_DECISION', 'GateDecision 必须是普通对象');
  if (!GATE_ACTIONS.includes(decision.action)) {
    throw new GateError('INVALID_ACTION', `未知 GateDecision.action：${String(decision.action)}`);
  }
  if (!nonEmptyString(decision.actor)) {
    throw new GateError('MISSING_ACTOR', 'GateDecision.actor 必须是非空字符串');
  }
  const resolvedGateId = decision.gateId ?? gateId;
  if (!nonEmptyString(resolvedGateId)) {
    throw new GateError('MISSING_GATE_ID', 'GateDecision.gateId 必须是非空字符串');
  }
  if (decision.reason !== undefined && typeof decision.reason !== 'string') {
    throw new GateError('INVALID_REASON', 'GateDecision.reason 必须是字符串');
  }
  const reason = decision.reason ?? '';
  if (decision.action === 'override') {
    if (reason.trim() === '') {
      throw new GateError('MISSING_REASON', 'override 必须提供非空 reason');
    }
    if (!decision.actor.startsWith('human:')) {
      throw new GateError('NON_HUMAN_OVERRIDE', 'override 只能由 human:* actor 执行');
    }
  }
  if (decision.findingId !== undefined && !nonEmptyString(decision.findingId)) {
    throw new GateError('INVALID_FINDING_ID', 'findingId 必须是非空字符串');
  }
  if (decision.findingId !== undefined && Array.isArray(findings)) {
    const found = findings.find((f) => f.id === decision.findingId);
    if (!found) {
      throw new GateError('UNKNOWN_FINDING', `finding 不存在：${decision.findingId}`, { findingId: decision.findingId });
    }
  }
  if (decision.editedText !== undefined && typeof decision.editedText !== 'string') {
    throw new GateError('INVALID_EDITED_TEXT', 'editedText 必须是字符串');
  }
  return {
    gateId: resolvedGateId,
    ...(decision.findingId !== undefined ? { findingId: decision.findingId } : {}),
    action: decision.action,
    reason,
    actor: decision.actor,
    ...(decision.editedText !== undefined ? { editedText: decision.editedText } : {})
  };
}

export class GateManager {
  #gateId;
  #clock;
  #findings = new Map();
  #order = [];
  #decisions = [];

  constructor({ gateId = 'gate-01', clock } = {}) {
    if (!nonEmptyString(gateId)) throw new GateError('INVALID_CONFIG', 'gateId 必须是非空字符串');
    if (clock !== undefined && typeof clock !== 'function') throw new GateError('INVALID_CONFIG', 'clock 必须是函数');
    this.#gateId = gateId;
    this.#clock = clock ?? (() => new Date().toISOString());
  }

  get gateId() {
    return this.#gateId;
  }

  loadFindings(findings) {
    if (!Array.isArray(findings)) throw new GateError('INVALID_FINDING', 'findings 必须是数组');
    this.#findings = new Map();
    this.#order = [];
    findings.forEach((raw, index) => {
      const finding = normalizeFinding(raw, index);
      if (this.#findings.has(finding.id)) throw new GateError('DUPLICATE_FINDING', `finding id 重复：${finding.id}`);
      this.#findings.set(finding.id, finding);
      this.#order.push(finding.id);
    });
    return this.getFindings();
  }

  getFindings() {
    return Object.freeze(this.#order.map((id) => Object.freeze({ ...this.#findings.get(id) })));
  }

  getFinding(id) {
    const finding = this.#findings.get(id);
    return finding ? Object.freeze({ ...finding }) : undefined;
  }

  getDecisions() {
    return Object.freeze(this.#decisions.map((d) => Object.freeze({ ...d })));
  }

  pendingBlockers() {
    return this.#order
      .map((id) => this.#findings.get(id))
      .filter((f) => f.severity === 'blocker' && f.status === 'open')
      .map((f) => Object.freeze({ ...f }));
  }

  canFinalize() {
    const blockers = this.pendingBlockers();
    return Object.freeze({ ok: blockers.length === 0, blockers });
  }

  validateDecision(raw, { at } = {}) {
    const decision = validateGateDecision(raw, {
      findings: this.#order.map((id) => this.#findings.get(id)),
      gateId: this.#gateId
    });
    if (decision.action !== 'request_more' && decision.findingId === undefined) {
      throw new GateError('FINDING_REQUIRED', `action=${decision.action} 必须指定 findingId`);
    }
    if (decision.findingId !== undefined) {
      const finding = this.#findings.get(decision.findingId);
      if (!finding) throw new GateError('UNKNOWN_FINDING', `finding 不存在：${decision.findingId}`);
      if (finding.status !== 'open' && decision.action !== 'request_more') {
        throw new GateError('ALREADY_DECIDED', `finding ${decision.findingId} 已处理（status=${finding.status}）`);
      }
    }
    const timestamp = at ?? this.#clock();
    if (!nonEmptyString(timestamp)) throw new GateError('INVALID_TIMESTAMP', '决定时间戳必须是非空字符串');
    return { ...decision, at: timestamp };
  }

  /** 单条决定：校验并应用到 finding 状态，记录决定。 */
  decide(raw, options = {}) {
    const decision = this.validateDecision(raw, options);
    this.#apply(decision);
    return Object.freeze({ ...decision });
  }

  /** 批量原子决定：先全部校验，再统一应用（避免部分成功）。 */
  decideAll(inputs, options = {}) {
    if (!Array.isArray(inputs) || inputs.length === 0) {
      throw new GateError('INVALID_DECISION', '至少需要一条 GateDecision');
    }
    const seenFindings = new Set();
    const validated = inputs.map((raw) => {
      const decision = this.validateDecision(raw, options);
      if (decision.findingId !== undefined) {
        if (seenFindings.has(decision.findingId)) {
          throw new GateError('DUPLICATE_DECISION', `同一批次重复决定：${decision.findingId}`);
        }
        seenFindings.add(decision.findingId);
      }
      return decision;
    });
    for (const decision of validated) this.#apply(decision);
    return Object.freeze(validated.map((d) => Object.freeze({ ...d })));
  }

  #apply(decision) {
    if (decision.findingId !== undefined) {
      const finding = this.#findings.get(decision.findingId);
      if (decision.action === 'override') finding.status = 'overridden';
      else if (decision.action === 'accept_fix' || decision.action === 'edit') finding.status = 'resolved';
      // request_more 保持 open
    }
    this.#decisions.push(decision);
  }

  dismiss(findingId, { reason, actor, at } = {}) {
    if (!nonEmptyString(findingId)) throw new GateError('INVALID_FINDING_ID', 'findingId 必须是非空字符串');
    const finding = this.#findings.get(findingId);
    if (!finding) throw new GateError('UNKNOWN_FINDING', `finding 不存在：${findingId}`);
    if (!nonEmptyString(reason)) throw new GateError('MISSING_REASON', 'dismissed_with_reason 必须提供非空 reason');
    if (!nonEmptyString(actor)) throw new GateError('MISSING_ACTOR', 'dismiss 需要 actor');
    if (!actor.startsWith('human:')) throw new GateError('NON_HUMAN_DISMISS', 'dismiss 只能由 human:* actor 执行');
    finding.status = 'dismissed_with_reason';
    const timestamp = at ?? this.#clock();
    return Object.freeze({ ...finding, dismissedBy: actor, dismissReason: reason, dismissedAt: timestamp });
  }
}
