// 回放一致性：规范化产物与 Session 事件（忽略时间戳），比较两次运行并校验 checkpoint 哈希。
// 契约见 docs/contracts.md v0.2.1 不变量 5、13。

import { canonicalJson } from './hash.js';

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

export function normalizeArtifact(artifact) {
  return {
    id: artifact.id,
    logicalKey: artifact.logicalKey,
    type: artifact.type,
    version: artifact.version,
    supersedes: artifact.supersedes ?? null,
    producedBy: artifact.producedBy,
    toolIds: [...(artifact.toolIds ?? [])],
    sourceIds: [...(artifact.sourceIds ?? [])],
    payload: clone(artifact.payload),
    hash: artifact.hash
  };
}

export function normalizeArtifacts(artifacts) {
  if (!Array.isArray(artifacts)) return [];
  return artifacts.map(normalizeArtifact);
}

export function normalizeSessionEvent(event) {
  const out = {
    seq: event.seq,
    type: event.type,
    actor: event.actor,
    trust: event.trust,
    refs: [...(event.refs ?? [])],
    payload: clone(event.payload ?? {})
  };
  if (event.stepId !== undefined) out.stepId = event.stepId;
  return out;
}

export function normalizeSessionEvents(events) {
  if (!Array.isArray(events)) return [];
  return events.map(normalizeSessionEvent);
}

function normalizeCheckpoint(checkpoint) {
  return {
    id: checkpoint.id,
    runId: checkpoint.runId,
    lastSeq: checkpoint.lastSeq,
    completedStepIds: [...checkpoint.completedStepIds],
    artifactHashes: { ...checkpoint.artifactHashes },
    ...(checkpoint.baseCheckpointId ? { baseCheckpointId: checkpoint.baseCheckpointId } : {})
  };
}

export function normalizeRun(snapshotOrBundle) {
  const source = snapshotOrBundle ?? {};
  const events = source.session ?? source.events ?? [];
  return {
    artifacts: normalizeArtifacts(source.artifacts ?? []),
    session: normalizeSessionEvents(events),
    claims: clone(source.claims ?? []) ?? [],
    findings: clone(source.findings ?? []) ?? [],
    decisions: (source.decisions ?? []).map((decision) => {
      const copy = clone(decision);
      if (copy && typeof copy === 'object') delete copy.at;
      return copy;
    }),
    checkpoints: (source.checkpoints ?? []).map(normalizeCheckpoint)
  };
}

function deepDiff(a, b, path, out, limit = 20) {
  if (out.length >= limit) return;
  if (a === b) return;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') {
    out.push({ path, left: a, right: b });
    return;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) {
      out.push({ path, left: a, right: b });
      return;
    }
    if (a.length !== b.length) {
      out.push({ path: `${path}.length`, left: a.length, right: b.length });
    }
    const len = Math.min(a.length, b.length);
    for (let i = 0; i < len; i++) {
      deepDiff(a[i], b[i], `${path}[${i}]`, out, limit);
      if (out.length >= limit) return;
    }
    return;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of [...keys].sort()) {
    if (!Object.prototype.hasOwnProperty.call(a, key)) {
      out.push({ path: `${path}.${key}`, left: undefined, right: b[key] });
    } else if (!Object.prototype.hasOwnProperty.call(b, key)) {
      out.push({ path: `${path}.${key}`, left: a[key], right: undefined });
    } else {
      deepDiff(a[key], b[key], `${path}.${key}`, out, limit);
    }
    if (out.length >= limit) return;
  }
}

/** 比较两次运行（产物规范化 payload/hash、SessionEvent、claims/findings/decisions/checkpoints）。 */
export function compareRuns(left, right, { ignoreCheckpoints = false } = {}) {
  const a = normalizeRun(left);
  const b = normalizeRun(right);
  const differences = [];
  const fields = ['artifacts', 'session', 'claims', 'findings', 'decisions'];
  if (!ignoreCheckpoints) fields.push('checkpoints');
  for (const field of fields) {
    const before = differences.length;
    if (canonicalJson(a[field]) !== canonicalJson(b[field])) {
      deepDiff(a[field], b[field], field, differences);
    }
    if (differences.length === before) continue;
  }
  return { consistent: differences.length === 0, differences };
}

/** 校验原运行 checkpoint 的 artifactHashes（具体版本 id）在重放产物中逐一一致，且 lastSeq/步骤一致。 */
export function verifyReplayCheckpoint(original, replayed, checkpointId) {
  const originalCheckpoints = original?.checkpoints ?? [];
  const replayedCheckpoints = replayed?.checkpoints ?? [];
  const checkpoint = originalCheckpoints.find((c) => c.id === checkpointId);
  if (!checkpoint) {
    return { ok: false, checkpointId, mismatches: [{ reason: 'checkpoint_not_found', checkpointId }] };
  }
  const mismatches = [];
  const originalArtifacts = new Map((original?.artifacts ?? []).map((a) => [a.id, a]));
  const replayHashes = {};
  for (const artifact of replayed?.artifacts ?? []) replayHashes[artifact.id] = artifact.hash;
  const originalSession = Array.isArray(original?.session) ? original.session : (Array.isArray(original?.events) ? original.events : null);
  const replaySession = Array.isArray(replayed?.session) ? replayed.session : (Array.isArray(replayed?.events) ? replayed.events : null);

  if (!Number.isInteger(checkpoint.lastSeq) || checkpoint.lastSeq < 0) {
    mismatches.push({ reason: 'invalid_lastSeq', expected: 'non-negative integer', actual: checkpoint.lastSeq });
  } else {
    if (originalSession && checkpoint.lastSeq > originalSession.length) {
      mismatches.push({ reason: 'lastSeq_out_of_range', source: 'original', expected: originalSession.length, actual: checkpoint.lastSeq });
    }
    if (replaySession && checkpoint.lastSeq > replaySession.length) {
      mismatches.push({ reason: 'lastSeq_out_of_range', source: 'replayed', expected: replaySession.length, actual: checkpoint.lastSeq });
    }
  }

  // 原 checkpoint 的产物哈希集合必须与 lastSeq 时点的原产物集合一致（空集/缺键/多余键均可检出）
  let expectedOriginalHashes = null;
  if (originalSession && Number.isInteger(checkpoint.lastSeq) && checkpoint.lastSeq >= 0) {
    expectedOriginalHashes = {};
    for (const event of originalSession) {
      if (!event || event.type !== 'artifact_created' || !Number.isInteger(event.seq) || event.seq > checkpoint.lastSeq) continue;
      const artifactId = event.payload?.artifactId;
      const artifact = typeof artifactId === 'string' ? originalArtifacts.get(artifactId) : undefined;
      if (artifact) expectedOriginalHashes[artifactId] = artifact.hash;
    }
  } else if (originalArtifacts.size > 0) {
    expectedOriginalHashes = {};
    for (const [artifactId, artifact] of originalArtifacts) expectedOriginalHashes[artifactId] = artifact.hash;
  }

  const checkpointHashes = checkpoint.artifactHashes;
  if (!checkpointHashes || typeof checkpointHashes !== 'object' || Array.isArray(checkpointHashes)) {
    mismatches.push({ reason: 'invalid_artifact_hashes', expected: 'object', actual: typeof checkpointHashes });
  } else {
    if (expectedOriginalHashes) {
      for (const [artifactId, expected] of Object.entries(expectedOriginalHashes)) {
        if (!Object.prototype.hasOwnProperty.call(checkpointHashes, artifactId)) {
          mismatches.push({ artifactId, expected, actual: null, reason: 'checkpoint_missing_hash' });
          continue;
        }
        if (checkpointHashes[artifactId] !== expected) {
          mismatches.push({ artifactId, expected, actual: checkpointHashes[artifactId], reason: 'original_hash_mismatch' });
        }
      }
      for (const [artifactId, actual] of Object.entries(checkpointHashes)) {
        if (!Object.prototype.hasOwnProperty.call(expectedOriginalHashes, artifactId)) {
          mismatches.push({ artifactId, expected: null, actual, reason: 'checkpoint_unexpected_hash' });
        }
      }
    }
    for (const [artifactId, expected] of Object.entries(checkpointHashes)) {
      const actual = Object.prototype.hasOwnProperty.call(replayHashes, artifactId) ? replayHashes[artifactId] : null;
      if (actual !== expected) mismatches.push({ artifactId, expected, actual });
    }
    if (expectedOriginalHashes) {
      for (const [artifactId, expected] of Object.entries(expectedOriginalHashes)) {
        const actual = Object.prototype.hasOwnProperty.call(replayHashes, artifactId) ? replayHashes[artifactId] : null;
        if (actual !== expected && !mismatches.some((m) => m.artifactId === artifactId && m.expected === expected && m.actual === actual)) {
          mismatches.push({ artifactId, expected, actual });
        }
      }
    }
  }

  const replayCheckpoint = replayedCheckpoints.find((c) => c.id === checkpointId);
  if (!replayCheckpoint) {
    mismatches.push({ reason: 'replay_checkpoint_missing', checkpointId });
  } else {
    if (replayCheckpoint.lastSeq !== checkpoint.lastSeq) {
      mismatches.push({ reason: 'lastSeq_mismatch', expected: checkpoint.lastSeq, actual: replayCheckpoint.lastSeq });
    }
    if (canonicalJson(replayCheckpoint.completedStepIds) !== canonicalJson(checkpoint.completedStepIds)) {
      mismatches.push({ reason: 'completedStepIds_mismatch', expected: checkpoint.completedStepIds, actual: replayCheckpoint.completedStepIds });
    }
  }
  return { ok: mismatches.length === 0, checkpointId, mismatches };
}
