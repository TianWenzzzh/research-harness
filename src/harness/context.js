// ContextAssembler：按角色输入契约从 Workspace/SessionLog 组装最小上下文，并产出可追溯 ContextRefs。
// 契约见 docs/contracts.md v0.2.1 ContextRefs 与不变量 12。

import { cloneJsonValue, deepFreeze } from './hash.js';

export class ContextError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'ContextError';
    this.code = code;
    this.details = details;
  }
}

export const ROLE_INPUT_CONTRACTS = Object.freeze({
  conductor: Object.freeze({
    artifactTypes: Object.freeze([
      'mission_brief',
      'evidence_set',
      'protocol',
      'dataset_profile',
      'analysis',
      'claim_ledger',
      'draft',
      'review'
    ]),
    allowEvidence: true
  }),
  scout: Object.freeze({
    artifactTypes: Object.freeze(['mission_brief']),
    allowEvidence: true
  }),
  methodologist: Object.freeze({
    artifactTypes: Object.freeze(['mission_brief', 'evidence_set']),
    allowEvidence: true
  }),
  analyst: Object.freeze({
    artifactTypes: Object.freeze(['mission_brief', 'protocol']),
    allowEvidence: false
  }),
  synthesizer: Object.freeze({
    artifactTypes: Object.freeze([
      'mission_brief',
      'evidence_set',
      'protocol',
      'dataset_profile',
      'analysis',
      'claim_ledger',
      'draft',
      'review'
    ]),
    allowEvidence: true
  }),
  reviewer: Object.freeze({
    artifactTypes: Object.freeze(['evidence_set', 'protocol', 'analysis', 'claim_ledger', 'draft', 'review']),
    allowEvidence: true
  })
});

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim() !== '');
}

export class ContextAssembler {
  #workspace;
  #evidence;
  #session;
  #contracts;

  constructor({ workspace, evidenceCards = [], session = null, contracts = ROLE_INPUT_CONTRACTS } = {}) {
    if (!workspace || typeof workspace.get !== 'function') {
      throw new ContextError('INVALID_CONFIG', 'ContextAssembler 需要提供 workspace.get()');
    }
    this.#workspace = workspace;
    this.#evidence = new Map(evidenceCards.map((card) => [card.id, card]));
    this.#session = session;
    this.#contracts = contracts;
  }

  setEvidenceCards(evidenceCards) {
    this.#evidence = new Map(evidenceCards.map((card) => [card.id, card]));
  }

  assemble({ roleId, artifactIds = [], evidenceIds = [], eventSeqs = [], task = null } = {}) {
    const contract = Object.prototype.hasOwnProperty.call(this.#contracts, roleId) ? this.#contracts[roleId] : null;
    if (!contract) throw new ContextError('UNKNOWN_ROLE', `未知角色：${String(roleId)}`);
    if (!isStringArray(artifactIds) && artifactIds.length > 0) {
      throw new ContextError('INVALID_REFS', 'artifactIds 必须是非空字符串数组');
    }
    if (!Array.isArray(artifactIds) || !Array.isArray(evidenceIds) || !Array.isArray(eventSeqs)) {
      throw new ContextError('INVALID_REFS', 'artifactIds/evidenceIds/eventSeqs 必须是数组');
    }
    for (const id of evidenceIds) {
      if (typeof id !== 'string' || id.trim() === '') throw new ContextError('INVALID_REFS', 'evidenceIds 元素必须是非空字符串');
    }
    for (const seq of eventSeqs) {
      if (!Number.isInteger(seq) || seq < 1) throw new ContextError('INVALID_REFS', 'eventSeqs 元素必须是正整数');
    }
    if (evidenceIds.length > 0 && !contract.allowEvidence) {
      throw new ContextError('EVIDENCE_NOT_ALLOWED', `角色 ${roleId} 的输入契约不允许装配 evidence`);
    }

    const artifacts = {};
    const artifactList = [];
    for (const id of artifactIds) {
      const artifact = this.#workspace.get(id);
      if (!artifact) throw new ContextError('UNKNOWN_ARTIFACT', `artifact 不存在（必须为具体版本 id）：${id}`);
      if (!contract.artifactTypes.includes(artifact.type)) {
        throw new ContextError('ARTIFACT_TYPE_NOT_ALLOWED', `角色 ${roleId} 输入契约不允许产物类型 ${artifact.type}（${id}）`);
      }
      if (!Object.prototype.hasOwnProperty.call(artifacts, id)) {
        artifacts[id] = artifact;
        artifactList.push(artifact);
      }
    }

    const evidence = {};
    const evidenceList = [];
    for (const id of evidenceIds) {
      const card = this.#evidence.get(id);
      if (!card) throw new ContextError('UNKNOWN_EVIDENCE', `证据卡不存在：${id}`);
      if (!Object.prototype.hasOwnProperty.call(evidence, id)) {
        evidence[id] = card;
        evidenceList.push(card);
      }
    }

    const events = [];
    for (const seq of eventSeqs) {
      if (!this.#session || typeof this.#session.get !== 'function') {
        throw new ContextError('UNKNOWN_EVENT', `无法解析事件 seq=${seq}：未提供 SessionLog`);
      }
      const event = this.#session.get(seq);
      if (!event) throw new ContextError('UNKNOWN_EVENT', `事件不存在：seq=${seq}`);
      events.push(event);
    }

    let taskCopy = null;
    if (task !== null && task !== undefined) {
      try {
        taskCopy = deepFreeze(cloneJsonValue(task));
      } catch (err) {
        throw new ContextError('INVALID_TASK', `task 必须可 JSON 序列化：${err.message}`);
      }
    }

    const contextRefs = deepFreeze({
      roleId,
      artifactIds: [...artifactIds],
      evidenceIds: [...evidenceIds],
      eventSeqs: [...eventSeqs]
    });

    return deepFreeze({
      roleId,
      contextRefs,
      artifacts,
      artifactList,
      evidence,
      evidenceList,
      events,
      task: taskCopy
    });
  }
}
