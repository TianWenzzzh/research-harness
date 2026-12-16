// 类型化产物仓库：版本、哈希、引用校验、draft 单写者。
// 契约见 docs/contracts.md v0.2 第 2 节、不变量 1、7、9、17。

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
const ID_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;
const VERSION_SUFFIX = /^(.*)-v([1-9]\d*)$/;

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

function splitVersionedId(id) {
  const match = VERSION_SUFFIX.exec(id);
  if (!match) return { base: id, explicitVersion: null };
  return { base: match[1], explicitVersion: Number(match[2]) };
}

/** 产物内容哈希：对 {type, version, producedBy, toolIds, sourceIds, payload} 做规范 JSON 的 FNV-1a 64。 */
export function computeArtifactHash(artifact) {
  return hashValue({
    type: artifact.type,
    version: artifact.version,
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
  #draftWriters;
  #session;
  #clock;

  constructor({ session = null, draftWriters = ['synthesizer'], externalIds = [], clock } = {}) {
    if (session !== null && (typeof session !== 'object' || typeof session.append !== 'function')) {
      throw new WorkspaceError('INVALID_CONFIG', 'session 必须提供 append()');
    }
    if (!Array.isArray(draftWriters) || draftWriters.length === 0 || !draftWriters.every((r) => typeof r === 'string' && r.trim() !== '')) {
      throw new WorkspaceError('INVALID_CONFIG', 'draftWriters 必须是非空角色名数组');
    }
    if (!Array.isArray(externalIds) || !isStringArray(externalIds)) {
      throw new WorkspaceError('INVALID_CONFIG', 'externalIds 必须是字符串数组');
    }
    if (clock !== undefined && typeof clock !== 'function') {
      throw new WorkspaceError('INVALID_CONFIG', 'clock 必须是函数');
    }
    this.#session = session;
    this.#draftWriters = new Set(draftWriters.map((r) => r.toLowerCase()));
    this.#externalIds = new Set(externalIds);
    this.#clock = clock ?? (() => new Date().toISOString());
  }

  registerExternalId(id) {
    if (typeof id !== 'string' || id.trim() === '') {
      throw new WorkspaceError('INVALID_ARTIFACT', '外部引用 id 必须是非空字符串');
    }
    this.#externalIds.add(id);
    return this;
  }

  validateRefs(ids) {
    if (!Array.isArray(ids)) throw new WorkspaceError('INVALID_ARTIFACT', '引用必须是数组');
    for (const id of ids) {
      if (typeof id !== 'string' || id.trim() === '') {
        throw new WorkspaceError('INVALID_ARTIFACT', '引用 id 必须是非空字符串');
      }
      if (!this.#artifacts.has(id) && !this.#externalIds.has(id)) {
        throw new WorkspaceError('UNKNOWN_REFERENCE', `引用不存在：${id}`, { id });
      }
    }
    return true;
  }

  /**
   * 写入产物。不覆盖已有版本：同一产物再次写入时版本号递增、生成新 id 且 supersedes 指向旧 id。
   * 若调用方显式给出 version，则必须等于自动递增结果，否则拒绝。
   */
  writeArtifact(input) {
    if (!isPlainObject(input)) throw new WorkspaceError('INVALID_ARTIFACT', '产物入参必须是普通对象');
    const {
      id,
      type,
      producedBy,
      toolIds = [],
      sourceIds = [],
      payload,
      supersedes,
      version
    } = input;

    if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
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

    if (type === 'draft' && !this.#draftWriters.has(producedBy.toLowerCase())) {
      throw new WorkspaceError('SINGLE_WRITER_VIOLATION', `draft 只允许授权写者写入，收到：${producedBy}`, {
        producedBy,
        allowedWriters: [...this.#draftWriters]
      });
    }

    this.validateRefs(sourceIds);
    if (supersedes !== undefined) {
      if (typeof supersedes !== 'string' || !this.#artifacts.has(supersedes)) {
        throw new WorkspaceError('UNKNOWN_REFERENCE', `supersedes 指向的产物不存在：${String(supersedes)}`, { id: supersedes });
      }
    }

    const { base, explicitVersion } = splitVersionedId(id);
    const existingIds = this.#lineages.get(base) ?? [];
    const latest = existingIds.length > 0 ? this.#artifacts.get(existingIds[existingIds.length - 1]) : null;
    let artifactId;
    let resolvedVersion;
    let resolvedSupersedes;

    if (!latest) {
      const requestedVersion = version !== undefined ? version : (explicitVersion ?? 1);
      if (!Number.isInteger(requestedVersion) || requestedVersion !== 1) {
        throw new WorkspaceError('VERSION_CONFLICT', `新产物首版必须为版本 1，收到：${String(requestedVersion)}`);
      }
      if (supersedes !== undefined) {
        throw new WorkspaceError('SUPERSEDES_MISMATCH', '新产物不能设置 supersedes（应引用同一产物的上一版本）');
      }
      artifactId = id;
      resolvedVersion = 1;
    } else {
      const nextVersion = latest.version + 1;
      if (version !== undefined && version !== nextVersion) {
        throw new WorkspaceError('VERSION_CONFLICT', `版本号冲突：期望 ${nextVersion}，收到 ${String(version)}`);
      }
      if (explicitVersion !== null && explicitVersion > nextVersion) {
        throw new WorkspaceError('VERSION_CONFLICT', `版本号冲突：期望 ${nextVersion}，收到 ${explicitVersion}`);
      }
      if (supersedes !== undefined && supersedes !== latest.id) {
        throw new WorkspaceError('SUPERSEDES_MISMATCH', `supersedes 必须指向上一版本 ${latest.id}`);
      }
      resolvedVersion = nextVersion;
      resolvedSupersedes = latest.id;
      artifactId = explicitVersion === nextVersion ? id : `${base}-v${nextVersion}`;
      if (this.#artifacts.has(artifactId)) {
        throw new WorkspaceError('VERSION_CONFLICT', `产物版本已存在：${artifactId}`);
      }
    }

    const frozenToolIds = deepFreeze([...toolIds]);
    const frozenSourceIds = deepFreeze([...sourceIds]);
    const content = {
      id: artifactId,
      type,
      version: resolvedVersion,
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
      this.#session.append({
        type: 'artifact_created',
        actor: producedBy,
        trust: 'system',
        refs: [artifact.id, ...artifact.sourceIds],
        payload: {
          artifactId: artifact.id,
          type: artifact.type,
          version: artifact.version,
          hash: artifact.hash,
          supersedes: artifact.supersedes ?? null
        }
      });
    }

    this.#artifacts.set(artifact.id, artifact);
    this.#order.push(artifact.id);
    const lineage = this.#lineages.get(base) ?? [];
    lineage.push(artifact.id);
    this.#lineages.set(base, lineage);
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

  /** 返回某产物谱系的全部版本（按版本顺序）。入参可以是产物 id 或逻辑 base id。 */
  lineage(idOrBase) {
    if (typeof idOrBase !== 'string') return Object.freeze([]);
    const { base } = splitVersionedId(idOrBase);
    const ids = this.#lineages.get(base) ?? this.#lineages.get(idOrBase) ?? [];
    return Object.freeze(ids.map((id) => this.#artifacts.get(id)));
  }

  latest(idOrBase) {
    const versions = this.lineage(idOrBase);
    return versions.length > 0 ? versions[versions.length - 1] : undefined;
  }

  artifactHashes() {
    const hashes = {};
    for (const id of this.#order) hashes[id] = this.#artifacts.get(id).hash;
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
