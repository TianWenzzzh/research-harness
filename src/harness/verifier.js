// 确定性校验器（非 Agent）：主张引用、数字一致性、证据类别、统计字段、来源与 Session 事件一致性。
// 契约见 docs/contracts.md v0.2.1 不变量 2、3、6、7、8、10、11。
// 数字比较规则：绝对容差 1e-6 或相对容差 1e-6（取较大者）；字符串去掉首尾空白精确比较；
// 百分比字符串（如 "90%"）按 /100 归一为小数后比较；文件哈希以具体版本 id 为键。

import { CATEGORIES } from './evidence.js';
import { computeArtifactHash } from './workspace.js';
import { ROLE_INPUT_CONTRACTS } from './context.js';

export const NUMBER_TOLERANCE = Object.freeze({ absolute: 1e-6, relative: 1e-6 });
const VERIFICATION_VALUES = Object.freeze([
  'supported',
  'weak',
  'needs_evidence',
  'unsupported',
  'contradicted',
  'not_checked'
]);

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function toArtifactList(artifactsOrWorkspace) {
  if (Array.isArray(artifactsOrWorkspace)) return artifactsOrWorkspace;
  if (artifactsOrWorkspace && typeof artifactsOrWorkspace.list === 'function') return artifactsOrWorkspace.list();
  return [];
}

function toEvidenceList(evidenceCards) {
  if (Array.isArray(evidenceCards)) return evidenceCards;
  if (evidenceCards instanceof Map) return [...evidenceCards.values()];
  return [];
}

function parseNumericValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === '') return null;
  if (trimmed.endsWith('%')) {
    const n = Number(trimmed.slice(0, -1).trim());
    return Number.isFinite(n) ? n / 100 : null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function valuesMatch(claimed, actual) {
  const a = parseNumericValue(claimed);
  const b = parseNumericValue(actual);
  if (a !== null && b !== null) {
    const diff = Math.abs(a - b);
    const limit = Math.max(NUMBER_TOLERANCE.absolute, NUMBER_TOLERANCE.relative * Math.max(Math.abs(a), Math.abs(b)));
    return diff <= limit;
  }
  if (typeof claimed === 'string' && typeof actual === 'string') {
    return claimed.trim() === actual.trim();
  }
  return claimed === actual;
}

export function resolvePath(root, pathStr) {
  if (!nonEmptyString(pathStr)) return { found: false, value: undefined };
  const normalized = pathStr.replace(/\[(\d+)\]/g, '.$1');
  const parts = normalized.split('.').filter((p) => p.length > 0);
  let current = root;
  for (const part of parts) {
    if (current === null || current === undefined) return { found: false, value: undefined };
    if (Array.isArray(current)) {
      const idx = Number(part);
      if (!Number.isInteger(idx) || idx < 0 || idx >= current.length) return { found: false, value: undefined };
      current = current[idx];
    } else if (typeof current === 'object' && Object.prototype.hasOwnProperty.call(current, part)) {
      current = current[part];
    } else {
      return { found: false, value: undefined };
    }
  }
  return { found: true, value: current };
}

function collectNumericLeaves(value, out = [], depth = 0) {
  if (depth > 30 || value === null || value === undefined) return out;
  if (typeof value === 'number' && Number.isFinite(value)) {
    out.push(value);
    return out;
  }
  if (typeof value === 'string') {
    const n = parseNumericValue(value);
    if (n !== null) out.push(value);
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectNumericLeaves(item, out, depth + 1);
  } else if (isPlainObject(value)) {
    for (const v of Object.values(value)) collectNumericLeaves(v, out, depth + 1);
  }
  return out;
}

function buildOverriddenClaimIds({ decisions, findings }) {
  const set = new Set();
  if (!Array.isArray(decisions)) return set;
  const findingById = new Map((findings ?? []).map((f) => [f.id, f]));
  for (const decision of decisions) {
    if (!decision || decision.action !== 'override') continue;
    if (typeof decision.actor !== 'string' || !decision.actor.startsWith('human:')) continue;
    if (typeof decision.reason !== 'string' || decision.reason.trim() === '') continue;
    const finding = findingById.get(decision.findingId);
    if (finding?.claimId) set.add(finding.claimId);
    if (typeof decision.claimId === 'string') set.add(decision.claimId);
  }
  return set;
}

/** 校验 analysis 产物是否携带 n 与缺失值说明（不变量 8）。 */
export function verifyAnalysisArtifacts({ artifacts = [] } = {}) {
  const failures = [];
  const list = toArtifactList(artifacts);
  const fail = (artifactId, code, message) => failures.push({ claimId: null, artifactId, code, message });
  for (const artifact of list) {
    if (!artifact || artifact.type !== 'analysis') continue;
    const payload = artifact.payload;
    if (!isPlainObject(payload)) {
      fail(artifact.id, 'stat_payload_invalid', `${artifact.id} payload 必须是对象`);
      continue;
    }
    if (!Number.isInteger(payload.n) || payload.n < 0) {
      fail(artifact.id, 'stat_missing_n', `${artifact.id} 缺少样本量 n（必须是非负整数）`);
    }
    if (!nonEmptyString(payload.missingStrategy)) {
      fail(artifact.id, 'stat_missing_strategy', `${artifact.id} 缺少缺失值处理说明 missingStrategy`);
    }
    if (isPlainObject(payload.summary) && !Number.isInteger(payload.summary.n)) {
      fail(artifact.id, 'stat_missing_n', `${artifact.id} summary 缺少样本量 n`);
    }
    if (isPlainObject(payload.correlations)) {
      for (const [feature, entry] of Object.entries(payload.correlations)) {
        if (!isPlainObject(entry)) continue;
        if (!Number.isInteger(entry.n)) {
          fail(artifact.id, 'stat_missing_n', `${artifact.id} 相关结果 ${feature} 缺少样本量 n`);
        }
        if (!nonEmptyString(entry.missingStrategy)) {
          fail(artifact.id, 'stat_missing_strategy', `${artifact.id} 相关结果 ${feature} 缺少缺失值处理说明`);
        }
        const hasNumericR = typeof entry.r === 'number' && Number.isFinite(entry.r);
        if (Number.isInteger(entry.n) && entry.n < 2) {
          if (entry.status === 'ok' || hasNumericR || entry.r === 0) {
            fail(artifact.id, 'stat_insufficient_n', `${artifact.id} 相关结果 ${feature} 样本量 n=${entry.n} < 2，不得输出相关系数`);
          }
        }
        if (entry.status === 'ok') {
          const hasP = typeof entry.pValue === 'number' && Number.isFinite(entry.pValue);
          if (!hasNumericR || !hasP) {
            fail(artifact.id, 'stat_correlation_invalid', `${artifact.id} 相关结果 ${feature} status=ok 但缺少有效的 r/pValue`);
          }
        }
      }
    }
    if (isPlainObject(payload.groupComparisons)) {
      for (const [variable, entry] of Object.entries(payload.groupComparisons)) {
        if (!isPlainObject(entry)) continue;
        if (!nonEmptyString(entry.missingStrategy)) {
          fail(artifact.id, 'stat_missing_strategy', `${artifact.id} 分组比较 ${variable} 缺少缺失值处理说明`);
        }
        if (isPlainObject(entry.groups)) {
          for (const [groupName, group] of Object.entries(entry.groups)) {
            if (!isPlainObject(group) || !Number.isInteger(group.n)) {
              fail(artifact.id, 'stat_missing_n', `${artifact.id} 分组 ${variable}.${groupName} 缺少样本量 n`);
            }
          }
        }
      }
    }
  }
  return { status: failures.length === 0 ? 'pass' : 'fail', failures };
}

/**
 * 校验 Claim 集合：引用存在性、supported 支持、非 real_public 类别门控、numberRefs 与统计字段。
 */
export function verifyClaims({
  claims = [],
  evidenceCards = [],
  artifacts = [],
  findings = [],
  decisions = []
} = {}) {
  const failures = [];
  const checks = [];
  const artifactList = toArtifactList(artifacts);
  const artifactMap = new Map(artifactList.map((a) => [a.id, a]));
  const evidenceMap = new Map(toEvidenceList(evidenceCards).map((c) => [c.id, c]));
  const overridden = buildOverriddenClaimIds({ decisions, findings });
  const fail = (claimId, code, message, details = {}) => {
    failures.push({ claimId, code, message, ...details });
    checks.push({ claimId, code, status: 'fail', message });
  };
  const pass = (claimId, code, message) => checks.push({ claimId, code, status: 'pass', message });

  if (!Array.isArray(claims)) {
    return { status: 'fail', failures: [{ claimId: null, code: 'invalid_claims', message: 'claims 必须是数组' }], checks, checkedClaims: 0 };
  }

  for (const claim of claims) {
    if (!isPlainObject(claim) || !nonEmptyString(claim.id)) {
      fail(null, 'invalid_claim', 'claim 必须是含非空 id 的对象');
      continue;
    }
    const claimId = claim.id;
    const evidenceIds = Array.isArray(claim.evidenceIds) ? claim.evidenceIds : [];
    const artifactIds = Array.isArray(claim.artifactIds) ? claim.artifactIds : [];
    if (claim.evidenceIds !== undefined && !Array.isArray(claim.evidenceIds)) fail(claimId, 'invalid_claim', 'evidenceIds 必须是数组');
    if (claim.artifactIds !== undefined && !Array.isArray(claim.artifactIds)) fail(claimId, 'invalid_claim', 'artifactIds 必须是数组');
    if (!VERIFICATION_VALUES.includes(claim.verification)) {
      fail(claimId, 'invalid_verification', `未知 verification 值：${String(claim.verification)}`);
    }

    let refsOk = true;
    for (const id of evidenceIds) {
      if (!nonEmptyString(id)) {
        fail(claimId, 'evidence_missing', 'evidenceIds 含非法引用');
        refsOk = false;
        continue;
      }
      if (!evidenceMap.has(id)) {
        fail(claimId, 'evidence_missing', `证据卡不存在：${id}`, { refKind: 'evidence', ref: id });
        refsOk = false;
      }
    }
    for (const id of artifactIds) {
      if (!nonEmptyString(id)) {
        fail(claimId, 'evidence_missing', 'artifactIds 含非法引用');
        refsOk = false;
        continue;
      }
      if (!artifactMap.has(id)) {
        fail(claimId, 'evidence_missing', `产物不存在（必须为具体版本 id）：${id}`, { refKind: 'artifact', ref: id });
        refsOk = false;
      }
    }
    if (refsOk) pass(claimId, 'refs_exist', '引用存在');

    if (claim.verification === 'supported') {
      if (evidenceIds.length === 0 && artifactIds.length === 0) {
        fail(claimId, 'no_evidence', 'supported 主张缺少 evidenceIds/artifactIds 支持');
      }
      for (const id of evidenceIds) {
        const card = evidenceMap.get(id);
        if (!card) continue;
        if (!nonEmptyString(card.source) || !nonEmptyString(card.quote)) {
          fail(claimId, 'evidence_invalid', `证据卡 ${id} 缺少 source/quote`);
        }
        if (card.category !== 'real_public' && !overridden.has(claimId)) {
          fail(claimId, 'category_not_real_public', `证据卡 ${id} 类别为 ${card.category}，不能支撑 supported 结论（除非人类 override 留痕）`, {
            evidenceId: id,
            category: card.category
          });
        } else if (card.category === 'real_public') {
          pass(claimId, 'category_real_public', `证据卡 ${id} 为 real_public`);
        }
      }
    }

    if (claim.numberRefs !== undefined) {
      if (!Array.isArray(claim.numberRefs)) {
        fail(claimId, 'invalid_number_refs', 'numberRefs 必须是数组');
      } else {
        for (const ref of claim.numberRefs) {
          if (!isPlainObject(ref)) {
            fail(claimId, 'invalid_number_refs', 'numberRef 必须是对象');
            continue;
          }
          const sourceId = ref.sourceArtifactId;
          const sourceArtifact = typeof sourceId === 'string' ? artifactMap.get(sourceId) : undefined;
          if (!sourceArtifact) {
            fail(claimId, 'number_source_missing', `numberRef ${String(ref.name)} 的 sourceArtifactId 不存在（必须为具体版本 id）：${String(sourceId)}`, {
              refKind: 'artifact',
              ref: typeof sourceId === 'string' ? sourceId : String(sourceId)
            });
            continue;
          }
          if (nonEmptyString(ref.sourcePath)) {
            const resolved = resolvePath(sourceArtifact.payload, ref.sourcePath);
            if (!resolved.found) {
              fail(claimId, 'number_source_unresolved', `numberRef ${String(ref.name)} 的 sourcePath 无法解析：${ref.sourcePath}`);
              continue;
            }
            if (!valuesMatch(ref.value, resolved.value)) {
              fail(claimId, 'number_mismatch', `numberRef ${String(ref.name)} 不一致：claim=${JSON.stringify(ref.value)}，产物=${JSON.stringify(resolved.value)}`, {
                name: ref.name,
                claimed: ref.value,
                actual: resolved.value,
                sourcePath: ref.sourcePath
              });
            } else {
              pass(claimId, 'number_match', `numberRef ${String(ref.name)} 与产物一致`);
            }
          } else {
            const leaves = collectNumericLeaves(sourceArtifact.payload);
            if (!leaves.some((actual) => valuesMatch(ref.value, actual))) {
              fail(claimId, 'number_mismatch', `numberRef ${String(ref.name)} 未在产物 ${sourceId} 中找到匹配值`, {
                name: ref.name,
                claimed: ref.value
              });
            } else {
              pass(claimId, 'number_match', `numberRef ${String(ref.name)} 与产物一致`);
            }
          }
        }
      }
    }
  }

  const analysisReport = verifyAnalysisArtifacts({ artifacts: artifactList });
  for (const failure of analysisReport.failures) failures.push(failure);
  if (analysisReport.failures.length > 0) {
    for (const f of analysisReport.failures) checks.push({ claimId: null, code: f.code, status: 'fail', message: f.message });
  }

  return {
    status: failures.length === 0 ? 'pass' : 'fail',
    failures,
    checks,
    checkedClaims: claims.length
  };
}

/** 校验证据卡来源字段与内置数据来源清单/哈希（不变量 10）。 */
export function verifyProvenance({ evidenceCards = [], provenance } = {}) {
  const failures = [];
  const list = toEvidenceList(evidenceCards);
  for (const card of list) {
    const id = card && typeof card.id === 'string' ? card.id : null;
    const fail = (message) => failures.push({ evidenceId: id, code: 'provenance_invalid', message });
    if (!isPlainObject(card)) {
      fail('证据卡必须是对象');
      continue;
    }
    if (!nonEmptyString(card.id)) fail('证据卡缺少 id');
    if (!nonEmptyString(card.title)) fail(`证据卡 ${id ?? '(无 id)'} 缺少 title`);
    if (!nonEmptyString(card.source)) fail(`证据卡 ${id ?? '(无 id)'} 缺少 source`);
    if (!nonEmptyString(card.quote)) fail(`证据卡 ${id ?? '(无 id)'} 缺少 quote`);
    if (!CATEGORIES.includes(card.category)) fail(`证据卡 ${id ?? '(无 id)'} category 非法`);
    if (!nonEmptyString(card.sourceHash)) fail(`证据卡 ${id ?? '(无 id)'} 缺少 sourceHash`);
  }
  if (!isPlainObject(provenance)) {
    failures.push({ evidenceId: null, code: 'provenance_missing', message: '缺少数据/语料来源清单 provenance' });
  } else {
    if (!nonEmptyString(provenance.manifestPath)) failures.push({ evidenceId: null, code: 'provenance_invalid', message: 'provenance 缺少 manifestPath' });
    if (typeof provenance.manifestSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(provenance.manifestSha256)) {
      failures.push({ evidenceId: null, code: 'provenance_invalid', message: 'provenance.manifestSha256 必须是 64 位小写十六进制 SHA-256' });
    }
    if (!nonEmptyString(provenance.datasetPath)) failures.push({ evidenceId: null, code: 'provenance_invalid', message: 'provenance 缺少 datasetPath' });
    if (typeof provenance.datasetSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(provenance.datasetSha256)) {
      failures.push({ evidenceId: null, code: 'provenance_invalid', message: 'provenance.datasetSha256 必须是 64 位小写十六进制 SHA-256' });
    }
    if (!Number.isInteger(provenance.datasetBytes) || provenance.datasetBytes <= 0) {
      failures.push({ evidenceId: null, code: 'provenance_invalid', message: 'provenance.datasetBytes 必须是正整数' });
    }
    if (!nonEmptyString(provenance.license)) failures.push({ evidenceId: null, code: 'provenance_invalid', message: 'provenance 缺少许可证 license' });
    if (!nonEmptyString(provenance.citation)) failures.push({ evidenceId: null, code: 'provenance_invalid', message: 'provenance 缺少引用 citation' });
    if (provenance.evidenceSource === 'cards.json') {
      if (!nonEmptyString(provenance.evidenceCardsPath)) {
        failures.push({ evidenceId: null, code: 'provenance_invalid', message: 'provenance 缺少 evidenceCardsPath' });
      }
      if (typeof provenance.evidenceCardsSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(provenance.evidenceCardsSha256)) {
        failures.push({ evidenceId: null, code: 'provenance_invalid', message: 'provenance.evidenceCardsSha256 必须是 64 位小写十六进制 SHA-256' });
      }
    }
  }
  return { status: failures.length === 0 ? 'pass' : 'fail', failures, checkedCards: list.length };
}

function extractDecision(eventPayload) {
  if (!isPlainObject(eventPayload)) return null;
  if (isPlainObject(eventPayload.decision)) return eventPayload.decision;
  return eventPayload;
}

function decisionMatchesEvent(decision, event) {
  const payload = event.payload ?? {};
  const d = extractDecision(payload);
  if (!isPlainObject(d)) return false;
  if (d.action !== decision.action) return false;
  if ((d.findingId ?? null) !== (decision.findingId ?? null)) return false;
  if (d.actor !== decision.actor) return false;
  if ((d.reason ?? '') !== (decision.reason ?? '')) return false;
  return true;
}

/** 校验 SessionLog 事件序列、对象-事件对应与 refs 可解析（不变量 7/11）。 */
export function verifySession({
  sessionEvents,
  session = null,
  events = null,
  artifacts = [],
  workspace = null,
  evidenceCards = [],
  claims = [],
  findings = [],
  decisions = [],
  extraIds = []
} = {}) {
  const failures = [];
  const fail = (code, message, extra = {}) => failures.push({ code, message, ...extra });
  const eventList = Array.isArray(sessionEvents)
    ? sessionEvents
    : (session && Array.isArray(session.events) ? session.events : (Array.isArray(events) ? events : null));
  if (!eventList) {
    return { status: 'fail', failures: [{ code: 'invalid_session', message: '缺少 SessionEvent 数组' }], checkedEvents: 0 };
  }
  const validEvents = [];
  for (let i = 0; i < eventList.length; i++) {
    const event = eventList[i];
    if (!isPlainObject(event)) {
      fail('invalid_event', `事件必须是普通对象：位置 ${i + 1}`, { index: i });
      continue;
    }
    if (event.seq !== i + 1) {
      fail('sequence_invalid', `事件 seq 必须从 1 连续递增：位置 ${i + 1} 实际 ${String(event.seq)}`, { index: i });
    }
    validEvents.push(event);
  }
  for (const event of validEvents) {
    if (event.trust !== 'system') {
      fail('trust_violation', `事件 seq=${String(event.seq)}（${String(event.type)}）trust 必须为 system，收到 ${String(event.trust)}`, {
        seq: event.seq,
        type: event.type,
        trust: event.trust
      });
    }
  }

  const artifactList = workspace ? toArtifactList(workspace) : toArtifactList(artifacts);
  const artifactMap = new Map(artifactList.map((a) => [a.id, a]));
  const evidenceMap = new Map(toEvidenceList(evidenceCards).map((c) => [c.id, c]));

  const findingMap = new Map();
  for (const f of Array.isArray(findings) ? findings : []) if (f?.id) findingMap.set(f.id, f);
  for (const artifact of artifactList) {
    if (artifact.type === 'review' && isPlainObject(artifact.payload) && Array.isArray(artifact.payload.findings)) {
      for (const f of artifact.payload.findings) if (f?.id && !findingMap.has(f.id)) findingMap.set(f.id, f);
    }
  }
  const claimIds = new Set();
  for (const c of Array.isArray(claims) ? claims : []) if (c?.id) claimIds.add(c.id);
  for (const artifact of artifactList) {
    if (artifact.type === 'claim_ledger' && isPlainObject(artifact.payload) && Array.isArray(artifact.payload.claims)) {
      for (const c of artifact.payload.claims) if (c?.id) claimIds.add(c.id);
    }
  }
  const decisionList = Array.isArray(decisions) ? decisions : [];

  const known = new Set();
  for (const id of artifactMap.keys()) known.add(id);
  for (const id of evidenceMap.keys()) known.add(id);
  for (const id of claimIds) known.add(id);
  for (const id of findingMap.keys()) known.add(id);
  for (const id of extraIds ?? []) known.add(id);
  for (const d of decisionList) if (d?.gateId) known.add(d.gateId);

  // Refs 可解析
  for (const event of validEvents) {
    if (!Array.isArray(event.refs)) {
      fail('invalid_refs', `事件 seq=${event.seq} 的 refs 必须是数组`, { seq: event.seq });
      continue;
    }
    for (const ref of event.refs) {
      if (!known.has(ref)) {
        fail('unresolved_ref', `事件 seq=${event.seq} 引用不存在：${ref}`, { seq: event.seq, ref });
      }
    }
  }

  // ContextRefs 可追溯（不变量 12）：每个 step_finished 必须携带可解析 ContextRefs
  const eventSeqSet = new Set(validEvents.map((e) => e.seq));
  const validateContextRefs = (refs, seq) => {
    if (!isPlainObject(refs)) {
      fail('context_refs_invalid', `事件 seq=${String(seq)} 的 contextRefs 必须是对象`, { seq });
      return;
    }
    if (typeof refs.roleId !== 'string' || !Object.prototype.hasOwnProperty.call(ROLE_INPUT_CONTRACTS, refs.roleId)) {
      fail('context_refs_invalid', `事件 seq=${String(seq)} 的 contextRefs.roleId 非法：${String(refs.roleId)}`, { seq, roleId: refs.roleId });
    }
    for (const key of ['artifactIds', 'evidenceIds', 'eventSeqs']) {
      if (!Array.isArray(refs[key])) {
        fail('context_refs_invalid', `事件 seq=${String(seq)} 的 contextRefs.${key} 必须是数组`, { seq, field: key });
      }
    }
    for (const id of Array.isArray(refs.artifactIds) ? refs.artifactIds : []) {
      if (typeof id !== 'string' || !artifactMap.has(id)) {
        fail('context_refs_unresolved', `事件 seq=${String(seq)} 的 contextRefs 引用不存在的产物：${String(id)}`, { seq, refKind: 'artifact', ref: id });
      }
    }
    for (const id of Array.isArray(refs.evidenceIds) ? refs.evidenceIds : []) {
      if (typeof id !== 'string' || !evidenceMap.has(id)) {
        fail('context_refs_unresolved', `事件 seq=${String(seq)} 的 contextRefs 引用不存在的证据卡：${String(id)}`, { seq, refKind: 'evidence', ref: id });
      }
    }
    for (const eventSeq of Array.isArray(refs.eventSeqs) ? refs.eventSeqs : []) {
      if (!Number.isInteger(eventSeq) || !eventSeqSet.has(eventSeq)) {
        fail('context_refs_unresolved', `事件 seq=${String(seq)} 的 contextRefs 引用不存在的事件 seq：${String(eventSeq)}`, { seq, refKind: 'eventSeq', ref: eventSeq });
      }
    }
  };
  for (const event of validEvents) {
    if (event.type !== 'step_finished') continue;
    const rawContextRefs = event.payload?.contextRefs;
    if (rawContextRefs === undefined || rawContextRefs === null) {
      fail('context_refs_missing', `step_finished 事件 seq=${String(event.seq)} 缺少 contextRefs`, { seq: event.seq });
      continue;
    }
    if (Array.isArray(rawContextRefs)) {
      if (rawContextRefs.length === 0) {
        fail('context_refs_missing', `step_finished 事件 seq=${String(event.seq)} 的 contextRefs 为空数组`, { seq: event.seq });
        continue;
      }
      for (const refs of rawContextRefs) validateContextRefs(refs, event.seq);
    } else {
      validateContextRefs(rawContextRefs, event.seq);
    }
  }

  // artifact_created 对应关系
  const createdCounts = new Map();
  for (const event of validEvents) {
    if (event.type !== 'artifact_created') continue;
    const payload = event.payload ?? {};
    const artifactId = payload.artifactId;
    const artifact = artifactMap.get(artifactId);
    if (!artifact) {
      fail('artifact_event_mismatch', `artifact_created 指向不存在的产物版本：${String(artifactId)}`, { seq: event.seq, artifactId });
      continue;
    }
    createdCounts.set(artifactId, (createdCounts.get(artifactId) ?? 0) + 1);
    if (payload.logicalKey !== artifact.logicalKey || payload.version !== artifact.version || payload.hash !== artifact.hash || (payload.supersedes ?? null) !== (artifact.supersedes ?? null)) {
      fail('artifact_event_mismatch', `artifact_created 元数据与产物记录不一致：${artifactId}`, { seq: event.seq, artifactId });
    }
    if (event.actor !== artifact.producedBy) {
      fail('artifact_event_mismatch', `artifact_created actor 与 producedBy 不一致：${artifactId}`, { seq: event.seq, artifactId });
    }
    if (event.trust !== 'system') {
      fail('artifact_event_mismatch', `artifact_created trust 必须为 system：${artifactId}`, { seq: event.seq, artifactId });
    }
    if (!Array.isArray(event.refs) || !event.refs.includes(artifactId)) {
      fail('artifact_event_mismatch', `artifact_created refs 必须包含具体版本 id：${artifactId}`, { seq: event.seq, artifactId });
    }
    try {
      if (computeArtifactHash(artifact) !== artifact.hash) {
        fail('artifact_hash_invalid', `产物哈希不可复算：${artifactId}`, { artifactId });
      }
    } catch (err) {
      fail('artifact_hash_invalid', `产物哈希校验失败：${artifactId}（${err.message}）`, { artifactId });
    }
  }
  for (const artifact of artifactList) {
    const count = createdCounts.get(artifact.id) ?? 0;
    if (count === 0) fail('artifact_event_missing', `产物缺少 artifact_created 事件：${artifact.id}`, { artifactId: artifact.id });
    if (count > 1) fail('artifact_event_duplicate', `产物存在多个 artifact_created 事件：${artifact.id}`, { artifactId: artifact.id });
  }

  // finding_created 对应关系
  const findingEventIds = new Set();
  const findingEventCounts = new Map();
  for (const event of validEvents) {
    if (event.type !== 'finding_created') continue;
    const findingId = event.payload?.findingId;
    if (typeof findingId !== 'string' || !findingMap.has(findingId)) {
      fail('finding_event_mismatch', `finding_created 指向不存在的 finding：${String(findingId)}`, { seq: event.seq });
      continue;
    }
    const count = (findingEventCounts.get(findingId) ?? 0) + 1;
    findingEventCounts.set(findingId, count);
    if (count > 1) {
      fail('finding_event_duplicate', `finding_created 事件重复：${findingId}`, { seq: event.seq, findingId });
    }
    findingEventIds.add(findingId);
  }
  for (const findingId of findingMap.keys()) {
    if (!findingEventIds.has(findingId)) {
      fail('finding_event_missing', `finding 缺少 finding_created 事件：${findingId}`, { findingId });
    }
  }

  // gate_decided 对应关系
  const gateEvents = validEvents.filter((e) => e.type === 'gate_decided');
  for (const decision of decisionList) {
    if (!gateEvents.some((event) => decisionMatchesEvent(decision, event))) {
      fail('gate_event_missing', `人工决定缺少对应 gate_decided 事件：${decision.action}/${String(decision.findingId)}`, {
        action: decision.action,
        findingId: decision.findingId ?? null
      });
    }
  }
  for (const event of gateEvents) {
    const d = extractDecision(event.payload);
    if (!isPlainObject(d) || !decisionList.some((decision) => decisionMatchesEvent(decision, event))) {
      fail('gate_event_mismatch', `gate_decided 事件不对应任何 GateDecision：seq=${event.seq}`, { seq: event.seq });
    }
    if (d && d.findingId !== undefined && findingMap.size > 0 && !findingMap.has(d.findingId)) {
      fail('gate_event_mismatch', `gate_decided 指向不存在的 finding：${String(d.findingId)}`, { seq: event.seq });
    }
  }

  return {
    status: failures.length === 0 ? 'pass' : 'fail',
    failures,
    checkedEvents: eventList.length
  };
}
