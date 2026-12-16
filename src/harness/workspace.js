// 类型化产物仓库：不可变记录 + 新版本新 id、哈希、引用校验、draft 单写者。
// 契约见 docs/contracts.md v0.2.1 第 2 节、不变量 1、5、7、9、11、13、17（决策 D011）。

import { canonicalJson, deepFreeze, hashValue } from './hash.js';

export const ARTIFACT_TYPES = Object.freeze([
  'mission_brief',
  'evidence_set',
  'protocol',
  'dataset_profile',
  'analysis',
  'claim_ledger',
  'draft',
  'review',
  'dossier'
]);

export const HASH_ALGORITHM = 'fnv1a64';
const KEY_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;
const VERSION_SUFFIX = /^(.*)-v([1-9]\d*)$/;
const ARTIFACT_NAMESPACE_PREFIX = 'art-';

export class WorkspaceError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'WorkspaceError';
    this.code = code;
    this.details = details;
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim() !== '');
}

/** Artifact 命名空间（logicalKey 前缀 `art-` 或 `<key>-v<version>` 版本 id 形状）保留给产物，不能作为 externalId。 */
function isArtifactShapedId(id) {
  return typeof id === 'string' && (id.startsWith(ARTIFACT_NAMESPACE_PREFIX) || VERSION_SUFFIX.test(id));
}

function isValidExternalId(id) {
  return typeof id === 'string' && KEY_PATTERN.test(id) && !isArtifactShapedId(id);
}

/**
 * 产物内容哈希：对 {id, logicalKey, type, version, supersedes, producedBy, toolIds, sourceIds, payload}
 * 做规范 JSON 的 FNV-1a 64（不含 createdAt）。覆盖 id/logicalKey/supersedes 以便检出元数据篡改。
 */
export function computeArtifactHash(artifact) {
  return hashValue({
    id: artifact.id,
    logicalKey: artifact.logicalKey,
    type: artifact.type,
    version: artifact.version,
    supersedes: artifact.supersedes ?? null,
    producedBy: artifact.producedBy,
    toolIds: [...artifact.toolIds],
    sourceIds: [...artifact.sourceIds],
    payload: artifact.payload
  });
}

export class Workspace {
  #artifacts = new Map();
  #order = [];
  #lineages = new Map();
  #externalIds = new Set();
  #draftWriter;
  #session;
  #clock;
  #creationSeqs = new Map();

  constructor({ session = null, draftWriters = ['synthesizer'], externalIds = [], clock } = {}) {
    if (session !== null && (typeof session !== 'object' || typeof session.append !== 'function')) {
      throw new WorkspaceError('INVALID_CONFIG', 'session 必须提供 append()');
    }
    if (!Array.isArray(draftWriters) || draftWriters.length !== 1 || typeof draftWriters[0] !== 'string' || draftWriters[0].trim() === '') {
      throw new WorkspaceError('INVALID_CONFIG', 'draftWriters 必须且只能包含一个授权角色（单一写者）');
    }
    if (!Array.isArray(externalIds) || !isStringArray(externalIds)) {
      throw new WorkspaceError('INVALID_CONFIG', 'externalIds 必须是字符串数组');
    }
    if (clock !== undefined && typeof clock !== 'function') {
      throw new WorkspaceError('INVALID_CONFIG', 'clock 必须是函数');
    }
    this.#session = session;
    this.#draftWriter = draftWriters[0].toLowerCase();
    // 非 Artifact 外部 id 才可登记；logicalKey / artifact 版本 id 形状在构造时忽略，引用校验一律拒绝。
    this.#externalIds = new Set(externalIds.filter(isValidExternalId));
    this.#clock = clock ?? (() => new Date().toISOString());
  }

  /** 登记非 Artifact 外部 id（如证据卡 `ev-001`）；拒绝 Artifact 命名空间、版本 id 形状及与已有产物冲突的 id。 */
  registerExternalId(id) {
    if (typeof id !== 'string' || id.trim() === '') {
      throw new WorkspaceError('INVALID_EXTERNAL_ID', '外部引用 id 必须是非空字符串');
    }
    if (!isValidExternalId(id)) {
      throw new WorkspaceError('INVALID_EXTERNAL_ID', `externalId 不能使用 Artifact 命名空间或版本 id 形状：${id}`, { id });
    }
    if (this.#artifacts.has(id) || this.#lineages.has(id)) {
      throw new WorkspaceError('INVALID_EXTERNAL_ID', `externalId 与已有产物/logicalKey 冲突：${id}`, { id });
    }
    this.#externalIds.add(id);
    return this;
  }

  /** 引用必须固定到已存在的具体版本 id，或指向合规的非 Artifact externalId；logicalKey 与产物版本形状 id 不可代替。 */
  validateRefs(ids) {
    if (!Array.isArray(ids)) throw new WorkspaceError('INVALID_ARTIFACT', '引用必须是数组');
    for (const id of ids) {
      if (typeof id !== 'string' || id.trim() === '') {
        throw new WorkspaceError('INVALID_ARTIFACT', '引用 id 必须是非空字符串');
      }
      if (this.#artifacts.has(id)) continue;
      if (this.#externalIds.has(id) && isValidExternalId(id) && !this.#lineages.has(id)) continue;
      if (this.#lineages.has(id)) {
        throw new WorkspaceError('UNKNOWN_REFERENCE', `引用必须固定到具体版本 id，不能使用 logicalKey：${id}`, { id });
      }
      if (isArtifactShapedId(id)) {
        throw new WorkspaceError('UNKNOWN_REFERENCE', `引用必须指向已存在的具体版本产物 id，不能用 externalId 预登记：${id}`, { id });
      }
      throw new WorkspaceError('UNKNOWN_REFERENCE', `引用不存在：${id}`, { id });
    }
    return true;
  }

  /**
   * 写入产物（不可变记录 + 新版本新 id）。
   * - logicalKey 稳定；同一 logicalKey 再次写入时 version 严格递增，并生成新 id `<logicalKey>-v<version>`
   * - 同一 logicalKey 的 type 不可变更；draft 谱系的新版本始终仅允许单一授权写者
   * - supersedes 指向上一版本的具体版本 id；首版省略
   * - 禁止覆盖已有记录：显式传入已存在的 id 直接拒绝
   */
  writeArtifact(input) {
    if (!isPlainObject(input)) throw new WorkspaceError('INVALID_ARTIFACT', '产物入参必须是普通对象');
    const {
      logicalKey,
      id,
      type,
      producedBy,
      toolIds = [],
      sourceIds = [],
      payload,
      supersedes,
      version
    } = input;

    if (typeof logicalKey !== 'string' || !KEY_PATTERN.test(logicalKey) || VERSION_SUFFIX.test(logicalKey)) {
      throw new WorkspaceError('INVALID_ARTIFACT', `logicalKey 不合法（不得带 -vN 版本后缀）：${String(logicalKey)}`);
    }
    if (this.#externalIds.has(logicalKey)) {
      throw new WorkspaceError('INVALID_ARTIFACT', `logicalKey 与已登记 externalId 冲突：${logicalKey}`, { logicalKey });
    }
    if (id !== undefined && (typeof id !== 'string' || !KEY_PATTERN.test(id))) {
      throw new WorkspaceError('INVALID_ARTIFACT', `产物 id 不合法：${String(id)}`);
    }
    if (!ARTIFACT_TYPES.includes(type)) {
      throw new WorkspaceError('INVALID_ARTIFACT', `未知产物类型：${String(type)}`);
    }
    if (typeof producedBy !== 'string' || producedBy.trim() === '') {
      throw new WorkspaceError('INVALID_ARTIFACT', 'producedBy 必须是非空字符串');
    }
    if (!isStringArray(toolIds)) throw new WorkspaceError('INVALID_ARTIFACT', 'toolIds 必须是字符串数组');
    if (!isStringArray(sourceIds)) throw new WorkspaceError('INVALID_ARTIFACT', 'sourceIds 必须是字符串数组');
    if (payload === undefined) throw new WorkspaceError('INVALID_ARTIFACT', 'payload 不能为空');

    let clonedPayload;
    try {
      clonedPayload = deepFreeze(JSON.parse(canonicalJson(payload)));
    } catch (err) {
      throw new WorkspaceError('INVALID_PAYLOAD', `payload 必须可 JSON 序列化：${err.message}`);
    }

    const existingIds = this.#lineages.get(logicalKey) ?? [];
    const latest = existingIds.length > 0 ? this.#artifacts.get(existingIds[existingIds.length - 1]) : null;

    // draft 单写者：不仅看本次 type，还覆盖已有 draft 谱系的任何新版本（防止以其他 type 接管谱系）
    const lineageIsDraft = (latest !== null && latest.type === 'draft') || type === 'draft';
    if (lineageIsDraft && producedBy.toLowerCase() !== this.#draftWriter) {
      throw new WorkspaceError('SINGLE_WRITER_VIOLATION', `draft 谱系只允许授权写者 ${this.#draftWriter} 写入，收到：${producedBy}`, {
        producedBy,
        allowedWriter: this.#draftWriter
      });
    }
    if (latest !== null && latest.type !== type) {
      throw new WorkspaceError('TYPE_MISMATCH', `同一 logicalKey 的产物 type 不可变更：${logicalKey} 原为 ${latest.type}，收到 ${type}`, {
        logicalKey,
        expectedType: latest.type,
        type
      });
    }

    this.validateRefs(sourceIds);
    if (supersedes !== undefined) {
      if (typeof supersedes !== 'string' || !this.#artifacts.has(supersedes)) {
        const hint = typeof supersedes === 'string' && this.#lineages.has(supersedes)
          ? 'supersedes 必须指向具体版本 id，不能使用 logicalKey'
          : 'supersedes 指向的产物不存在';
        throw new WorkspaceError('UNKNOWN_REFERENCE', `${hint}：${String(supersedes)}`, { id: supersedes });
      }
    }

    // 禁止覆盖：显式 id 已存在时直接失败（即使内容相同也不覆盖）
    if (id !== undefined && this.#artifacts.has(id)) {
      throw new WorkspaceError('OVERWRITE_FORBIDDEN', `禁止覆盖已有产物记录：${id}（新版本必须生成新 id）`, { id });
    }

    const nextVersion = latest ? latest.version + 1 : 1;
    if (version !== undefined && (!Number.isInteger(version) || version !== nextVersion)) {
      throw new WorkspaceError('VERSION_CONFLICT', `版本号冲突：期望 ${nextVersion}，收到 ${String(version)}`);
    }
    const expectedId = `${logicalKey}-v${nextVersion}`;
    if (id !== undefined && id !== expectedId) {
      throw new WorkspaceError('ID_MISMATCH', `显式 id 必须等于 ${expectedId}，收到 ${id}`, { id, expectedId });
    }
    if (this.#artifacts.has(expectedId)) {
      throw new WorkspaceError('OVERWRITE_FORBIDDEN', `禁止覆盖已有产物记录：${expectedId}`, { id: expectedId });
    }

    let resolvedSupersedes;
    if (!latest) {
      if (supersedes !== undefined) {
        throw new WorkspaceError('SUPERSEDES_MISMATCH', '首版不能设置 supersedes', { supersedes });
      }
    } else {
      if (supersedes !== undefined && supersedes !== latest.id) {
        throw new WorkspaceError('SUPERSEDES_MISMATCH', `supersedes 必须指向上一版本 ${latest.id}`, {
          supersedes,
          expected: latest.id
        });
      }
      resolvedSupersedes = latest.id;
    }

    const frozenToolIds = deepFreeze([...toolIds]);
    const frozenSourceIds = deepFreeze([...sourceIds]);
    const content = {
      id: expectedId,
      logicalKey,
      type,
      version: nextVersion,
      producedBy,
      toolIds: frozenToolIds,
      sourceIds: frozenSourceIds,
      payload: clonedPayload,
      createdAt: this.#clock()
    };
    if (resolvedSupersedes !== undefined) content.supersedes = resolvedSupersedes;

    const hash = computeArtifactHash(content);
    const artifact = deepFreeze({ ...content, hash });

    if (this.#session) {
      const createdEvent = this.#session.append({
        type: 'artifact_created',
        actor: producedBy,
        trust: 'system',
        refs: [artifact.id, ...artifact.sourceIds],
        payload: {
          artifactId: artifact.id,
          logicalKey: artifact.logicalKey,
          type: artifact.type,
          version: artifact.version,
          hash: artifact.hash,
          supersedes: artifact.supersedes ?? null
        }
      });
      this.#creationSeqs.set(artifact.id, createdEvent.seq);
    }

    this.#artifacts.set(artifact.id, artifact);
    this.#order.push(artifact.id);
    const lineage = this.#lineages.get(logicalKey) ?? [];
    lineage.push(artifact.id);
    this.#lineages.set(logicalKey, lineage);
    return artifact;
  }

  get(id) {
    return this.#artifacts.get(id);
  }

  has(id) {
    return this.#artifacts.has(id);
  }

  get size() {
    return this.#artifacts.size;
  }

  list({ type } = {}) {
    const all = this.#order.map((id) => this.#artifacts.get(id));
    return Object.freeze(type === undefined ? all : all.filter((a) => a.type === type));
  }

  /** 返回某产物谱系的全部版本（按版本顺序）。入参可以是具体版本 id 或 logicalKey（仅用于查询）。 */
  lineage(keyOrId) {
    if (typeof keyOrId !== 'string') return Object.freeze([]);
    let key = keyOrId;
    if (!this.#lineages.has(key)) {
      const artifact = this.#artifacts.get(key);
      if (artifact) key = artifact.logicalKey;
    }
    const ids = this.#lineages.get(key) ?? [];
    return Object.freeze(ids.map((id) => this.#artifacts.get(id)));
  }

  latest(keyOrId) {
    const versions = this.lineage(keyOrId);
    return versions.length > 0 ? versions[versions.length - 1] : undefined;
  }

  artifactHashes() {
    const hashes = {};
    for (const id of this.#order) hashes[id] = this.#artifacts.get(id).hash;
    return hashes;
  }

  /** 当前绑定 SessionLog 的最后事件 seq（未绑定 session 时为 null）。 */
  get sessionLastSeq() {
    return this.#session && Number.isInteger(this.#session.lastSeq) ? this.#session.lastSeq : null;
  }

  /**
   * 返回事件 seq <= maxSeq 时已创建的产物哈希集合（用于校验历史 checkpoint 的完整产物集合）。
   * 未绑定 SessionLog 或无法确定创建 seq 时返回 null。
   */
  artifactHashesUpToSeq(maxSeq) {
    if (!this.#session || !Number.isInteger(maxSeq) || maxSeq < 0) return null;
    const hashes = {};
    for (const id of this.#order) {
      const seq = this.#creationSeqs.get(id);
      if (seq === undefined) return null;
      if (seq <= maxSeq) hashes[id] = this.#artifacts.get(id).hash;
    }
    return hashes;
  }

  verifyHash(artifactOrId) {
    const artifact = typeof artifactOrId === 'string' ? this.#artifacts.get(artifactOrId) : artifactOrId;
    if (!artifact || typeof artifact !== 'object') return false;
    try {
      return artifact.hash === computeArtifactHash(artifact);
    } catch {
      return false;
    }
  }
}
