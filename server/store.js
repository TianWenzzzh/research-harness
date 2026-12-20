// 持久化仓储：唯一写库入口。SQLite 表 + 不可变/只追加触发器；不直接拼用户输入到 SQL。
import { newLlmCallId, newFileId } from './hash.js';

function parseJson(text, fallback) {
  if (text === null || text === undefined || text === '') return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

function jsonOrNull(value) {
  return value === null || value === undefined ? null : JSON.stringify(value);
}

function mapRunRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    anonId: row.anon_id,
    question: row.question,
    context: row.context_text ?? null,
    status: row.status,
    mode: row.mode ?? null,
    phase: row.phase ?? null,
    degraded: row.degraded === 1,
    degradeReasons: parseJson(row.degrade_reasons_json, []),
    gaps: parseJson(row.gaps_json, []),
    evidenceSource: row.evidence_source ?? null,
    steps: parseJson(row.steps_json, []),
    mission: parseJson(row.mission_json, null),
    provenance: parseJson(row.provenance_json, null),
    inputHashes: parseJson(row.input_hashes_json, null),
    extraLimitations: parseJson(row.extra_limitations_json, []),
    config: parseJson(row.config_json, null),
    retrieval: parseJson(row.retrieval_json, null),
    llm: parseJson(row.llm_json, null),
    replay: parseJson(row.replay_json, null),
    export: parseJson(row.export_json, null),
    error: parseJson(row.error_json, null),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at ?? null
  };
}

const RUN_COLUMNS = Object.freeze({
  question: { col: 'question', kind: 'text' },
  context: { col: 'context_text', kind: 'text' },
  status: { col: 'status', kind: 'text' },
  mode: { col: 'mode', kind: 'text' },
  phase: { col: 'phase', kind: 'text' },
  degraded: { col: 'degraded', kind: 'bool' },
  degradeReasons: { col: 'degrade_reasons_json', kind: 'json' },
  gaps: { col: 'gaps_json', kind: 'json' },
  evidenceSource: { col: 'evidence_source', kind: 'text' },
  steps: { col: 'steps_json', kind: 'json' },
  mission: { col: 'mission_json', kind: 'json' },
  provenance: { col: 'provenance_json', kind: 'json' },
  inputHashes: { col: 'input_hashes_json', kind: 'json' },
  extraLimitations: { col: 'extra_limitations_json', kind: 'json' },
  config: { col: 'config_json', kind: 'json' },
  retrieval: { col: 'retrieval_json', kind: 'json' },
  llm: { col: 'llm_json', kind: 'json' },
  replay: { col: 'replay_json', kind: 'json' },
  export: { col: 'export_json', kind: 'json' },
  error: { col: 'error_json', kind: 'json' },
  completedAt: { col: 'completed_at', kind: 'text' },
  updatedAt: { col: 'updated_at', kind: 'text' },
  anonId: { col: 'anon_id', kind: 'text' }
});

function encodeRunValue(kind, value) {
  if (kind === 'bool') return value ? 1 : 0;
  if (kind === 'json') return JSON.stringify(value === undefined ? null : value);
  return value === undefined ? null : value;
}

export class Store {
  constructor({ db, now = () => Date.now() } = {}) {
    if (!db) throw new Error('Store 需要 db');
    this.db = db;
    this.now = now;
  }

  isoNow() {
    return new Date(this.now()).toISOString();
  }

  close() {
    try { this.db.close(); } catch { /* already closed */ }
  }

  transaction(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      try { this.db.exec('ROLLBACK'); } catch { /* ignore */ }
      throw err;
    }
  }

  // ---- 匿名会话 ----

  ensureSession(anonId) {
    const at = this.isoNow();
    this.db.prepare(`
      INSERT INTO sessions(anon_id, created_at, last_seen_at) VALUES (?, ?, ?)
      ON CONFLICT(anon_id) DO UPDATE SET last_seen_at = excluded.last_seen_at
    `).run(anonId, at, at);
    return anonId;
  }

  // ---- runs ----

  createRun({ id, anonId, question, context = null, mode = null, status = 'queued', steps = [] }) {
    const at = this.isoNow();
    this.db.prepare(`
      INSERT INTO runs(id, anon_id, question, context_text, status, mode, phase, degraded,
        degrade_reasons_json, gaps_json, evidence_source, steps_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, NULL, 0, '[]', '[]', NULL, ?, ?, ?)
    `).run(id, anonId, question, context, status, mode, JSON.stringify(steps), at, at);
    return this.getRunRow(id);
  }

  getRunRow(id) {
    const row = this.db.prepare('SELECT * FROM runs WHERE id = ?').get(id);
    return mapRunRow(row);
  }

  updateRun(id, fields = {}) {
    const sets = [];
    const params = [];
    for (const [key, value] of Object.entries(fields)) {
      const spec = RUN_COLUMNS[key];
      if (!spec) throw new Error(`updateRun 不支持的字段：${key}`);
      sets.push(`${spec.col} = ?`);
      params.push(encodeRunValue(spec.kind, value));
    }
    if (!Object.prototype.hasOwnProperty.call(fields, 'updatedAt')) {
      sets.push('updated_at = ?');
      params.push(this.isoNow());
    }
    if (sets.length === 0) return this.getRunRow(id);
    params.push(id);
    this.db.prepare(`UPDATE runs SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    return this.getRunRow(id);
  }

  // ---- 只追加事件 ----

  appendEvents(runId, events) {
    if (!Array.isArray(events) || events.length === 0) return [];
    const maxRow = this.db.prepare('SELECT COALESCE(MAX(seq), 0) AS maxSeq FROM events WHERE run_id = ?').get(runId);
    let maxSeq = maxRow ? Number(maxRow.maxSeq) : 0;
    const fresh = events.filter((event) => event && Number.isInteger(event.seq) && event.seq > maxSeq);
    if (fresh.length === 0) return [];
    return this.transaction(() => {
      const stmt = this.db.prepare(`
        INSERT INTO events(run_id, seq, type, at, actor, trust, step_id, refs_json, payload_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const inserted = [];
      for (const event of fresh) {
        const expected = maxSeq + 1;
        if (event.seq !== expected) {
          const err = new Error(`SessionEvent seq 必须连续递增：期望 ${expected}，收到 ${event.seq}`);
          err.code = 'EVENT_SEQUENCE_MISMATCH';
          throw err;
        }
        stmt.run(
          runId,
          event.seq,
          event.type,
          event.at,
          event.actor,
          event.trust,
          event.stepId ?? null,
          JSON.stringify(event.refs ?? []),
          JSON.stringify(event.payload ?? {})
        );
        maxSeq = event.seq;
        inserted.push(event);
      }
      return inserted;
    });
  }

  listEvents(runId) {
    const rows = this.db.prepare('SELECT * FROM events WHERE run_id = ? ORDER BY seq ASC').all(runId);
    return rows.map((row) => {
      const event = {
        seq: row.seq,
        type: row.type,
        at: row.at,
        actor: row.actor,
        trust: row.trust,
        refs: parseJson(row.refs_json, []),
        payload: parseJson(row.payload_json, {})
      };
      if (row.step_id !== null && row.step_id !== undefined) event.stepId = row.step_id;
      return event;
    });
  }

  maxEventSeq(runId) {
    const row = this.db.prepare('SELECT COALESCE(MAX(seq), 0) AS maxSeq FROM events WHERE run_id = ?').get(runId);
    return row ? Number(row.maxSeq) : 0;
  }

  // ---- 不可变产物 ----

  insertArtifacts(runId, artifacts) {
    if (!Array.isArray(artifacts) || artifacts.length === 0) return [];
    return this.transaction(() => {
      const existingRows = this.db.prepare('SELECT id, hash FROM artifacts WHERE run_id = ?').all(runId);
      const existing = new Map(existingRows.map((row) => [row.id, row.hash]));
      let ordinalRow = this.db.prepare('SELECT COALESCE(MAX(ordinal), -1) AS maxOrdinal FROM artifacts WHERE run_id = ?').get(runId);
      let ordinal = ordinalRow ? Number(ordinalRow.maxOrdinal) + 1 : 0;
      const stmt = this.db.prepare(`
        INSERT INTO artifacts(run_id, id, logical_key, type, version, produced_by, tool_ids_json,
          source_ids_json, payload_json, hash, supersedes, created_at, ordinal)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const inserted = [];
      for (const artifact of artifacts) {
        if (existing.has(artifact.id)) {
          if (existing.get(artifact.id) !== artifact.hash) {
            const err = new Error(`产物不可变：${artifact.id} 已存在不同哈希`);
            err.code = 'ARTIFACT_IMMUTABLE_VIOLATION';
            throw err;
          }
          continue;
        }
        stmt.run(
          runId,
          artifact.id,
          artifact.logicalKey,
          artifact.type,
          artifact.version,
          artifact.producedBy,
          JSON.stringify(artifact.toolIds ?? []),
          JSON.stringify(artifact.sourceIds ?? []),
          JSON.stringify(artifact.payload ?? {}),
          artifact.hash,
          artifact.supersedes ?? null,
          artifact.createdAt,
          ordinal
        );
        ordinal += 1;
        existing.set(artifact.id, artifact.hash);
        inserted.push(artifact);
      }
      return inserted;
    });
  }

  listArtifacts(runId) {
    const rows = this.db.prepare('SELECT * FROM artifacts WHERE run_id = ? ORDER BY ordinal ASC').all(runId);
    return rows.map((row) => {
      const artifact = {
        id: row.id,
        logicalKey: row.logical_key,
        type: row.type,
        version: row.version,
        producedBy: row.produced_by,
        toolIds: parseJson(row.tool_ids_json, []),
        sourceIds: parseJson(row.source_ids_json, []),
        payload: parseJson(row.payload_json, {}),
        hash: row.hash,
        createdAt: row.created_at
      };
      if (row.supersedes !== null && row.supersedes !== undefined) artifact.supersedes = row.supersedes;
      return artifact;
    });
  }

  artifactHashes(runId) {
    const rows = this.db.prepare('SELECT id, hash FROM artifacts WHERE run_id = ? ORDER BY ordinal ASC').all(runId);
    const out = {};
    for (const row of rows) out[row.id] = row.hash;
    return out;
  }

  // ---- checkpoints ----

  insertCheckpoints(runId, checkpoints) {
    if (!Array.isArray(checkpoints) || checkpoints.length === 0) return [];
    return this.transaction(() => {
      const existingRows = this.db.prepare('SELECT id, last_seq, artifact_hashes_json, completed_step_ids_json FROM checkpoints WHERE run_id = ?').all(runId);
      const existing = new Map(existingRows.map((row) => [row.id, row]));
      const maxRow = this.db.prepare('SELECT COALESCE(MAX(ordinal), -1) AS maxOrdinal FROM checkpoints WHERE run_id = ?').get(runId);
      let ordinal = maxRow ? Number(maxRow.maxOrdinal) + 1 : 0;
      const stmt = this.db.prepare(`
        INSERT INTO checkpoints(run_id, id, last_seq, completed_step_ids_json, artifact_hashes_json, created_at, base_checkpoint_id, ordinal)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const inserted = [];
      for (const cp of checkpoints) {
        const prev = existing.get(cp.id);
        if (prev) {
          if (Number(prev.last_seq) !== cp.lastSeq
            || prev.artifact_hashes_json !== JSON.stringify(cp.artifactHashes ?? {})
            || prev.completed_step_ids_json !== JSON.stringify(cp.completedStepIds ?? [])) {
            const err = new Error(`checkpoint 不可变：${cp.id} 与已存内容不一致`);
            err.code = 'ARTIFACT_IMMUTABLE_VIOLATION';
            throw err;
          }
          continue;
        }
        stmt.run(
          runId,
          cp.id,
          cp.lastSeq,
          JSON.stringify(cp.completedStepIds ?? []),
          JSON.stringify(cp.artifactHashes ?? {}),
          cp.createdAt,
          cp.baseCheckpointId ?? null,
          ordinal
        );
        ordinal += 1;
        inserted.push(cp);
      }
      return inserted;
    });
  }

  listCheckpoints(runId) {
    const rows = this.db.prepare('SELECT * FROM checkpoints WHERE run_id = ? ORDER BY ordinal ASC').all(runId);
    return rows.map((row) => {
      const cp = {
        id: row.id,
        runId: row.run_id,
        lastSeq: row.last_seq,
        completedStepIds: parseJson(row.completed_step_ids_json, []),
        artifactHashes: parseJson(row.artifact_hashes_json, {}),
        createdAt: row.created_at
      };
      if (row.base_checkpoint_id !== null && row.base_checkpoint_id !== undefined) cp.baseCheckpointId = row.base_checkpoint_id;
      return cp;
    });
  }

  // ---- 证据卡 ----

  insertEvidenceCards(runId, cards) {
    if (!Array.isArray(cards) || cards.length === 0) return [];
    return this.transaction(() => {
      const existingRows = this.db.prepare('SELECT id, source_hash FROM evidence_cards WHERE run_id = ?').all(runId);
      const existing = new Map(existingRows.map((row) => [row.id, row.source_hash]));
      const maxRow = this.db.prepare('SELECT COALESCE(MAX(ordinal), -1) AS maxOrdinal FROM evidence_cards WHERE run_id = ?').get(runId);
      let ordinal = maxRow ? Number(maxRow.maxOrdinal) + 1 : 0;
      const stmt = this.db.prepare(`
        INSERT INTO evidence_cards(run_id, id, title, authors, year, venue, doi, url, abstract,
          source, quote, category, relevance, limitations, retrieved_at, source_hash,
          provider, origin, quote_type, payload_json, ordinal)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const inserted = [];
      for (const card of cards) {
        if (existing.has(card.id)) {
          if (existing.get(card.id) !== card.sourceHash) {
            const err = new Error(`证据卡不可变：${card.id} 已存在不同来源哈希`);
            err.code = 'ARTIFACT_IMMUTABLE_VIOLATION';
            throw err;
          }
          continue;
        }
        stmt.run(
          runId,
          card.id,
          card.title,
          card.authors ?? null,
          card.year ?? null,
          card.venue ?? null,
          card.doi ?? null,
          card.url ?? null,
          card.abstract ?? null,
          card.source,
          card.quote,
          card.category,
          card.relevance,
          card.limitations ?? null,
          card.retrievedAt ?? null,
          card.sourceHash,
          card.provider ?? null,
          card.origin ?? 'retrieval',
          card.quoteType ?? null,
          JSON.stringify(card),
          ordinal
        );
        ordinal += 1;
        existing.set(card.id, card.sourceHash);
        inserted.push(card);
      }
      return inserted;
    });
  }

  listEvidenceCards(runId) {
    const rows = this.db.prepare('SELECT payload_json FROM evidence_cards WHERE run_id = ? ORDER BY ordinal ASC').all(runId);
    return rows.map((row) => parseJson(row.payload_json, {}));
  }

  // ---- findings（状态可变） ----

  upsertFindings(runId, findings) {
    if (!Array.isArray(findings)) return [];
    return this.transaction(() => {
      const existingRows = this.db.prepare('SELECT id, ordinal FROM findings WHERE run_id = ?').all(runId);
      const ordinals = new Map(existingRows.map((row) => [row.id, row.ordinal]));
      let nextOrdinal = existingRows.reduce((m, r) => Math.max(m, Number(r.ordinal)), -1) + 1;
      const at = this.isoNow();
      const insertStmt = this.db.prepare(`
        INSERT INTO findings(run_id, id, claim_id, severity, category, message, suggested_action, status, ordinal, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const updateStmt = this.db.prepare(`
        UPDATE findings SET claim_id = ?, severity = ?, category = ?, message = ?, suggested_action = ?, status = ?, updated_at = ?
        WHERE run_id = ? AND id = ?
      `);
      for (const finding of findings) {
        if (ordinals.has(finding.id)) {
          updateStmt.run(
            finding.claimId ?? null,
            finding.severity,
            finding.category,
            finding.message,
            finding.suggestedAction ?? null,
            finding.status,
            at,
            runId,
            finding.id
          );
        } else {
          insertStmt.run(
            runId,
            finding.id,
            finding.claimId ?? null,
            finding.severity,
            finding.category,
            finding.message,
            finding.suggestedAction ?? null,
            finding.status,
            nextOrdinal,
            at
          );
          nextOrdinal += 1;
          ordinals.set(finding.id, nextOrdinal - 1);
        }
      }
      return this.listFindings(runId);
    });
  }

  listFindings(runId) {
    const rows = this.db.prepare('SELECT * FROM findings WHERE run_id = ? ORDER BY ordinal ASC').all(runId);
    return rows.map((row) => {
      const f = {
        id: row.id,
        severity: row.severity,
        category: row.category,
        message: row.message,
        status: row.status
      };
      if (row.claim_id !== null && row.claim_id !== undefined) f.claimId = row.claim_id;
      if (row.suggested_action !== null && row.suggested_action !== undefined) f.suggestedAction = row.suggested_action;
      return f;
    });
  }

  // ---- decisions（只追加） ----

  appendDecisions(runId, decisions) {
    if (!Array.isArray(decisions) || decisions.length === 0) return [];
    return this.transaction(() => {
      const existing = this.db.prepare('SELECT * FROM decisions WHERE run_id = ? ORDER BY seq ASC').all(runId);
      for (let i = 0; i < existing.length; i += 1) {
        const row = existing[i];
        const d = decisions[i];
        if (!d) {
          const err = new Error('decision 前缀缺失');
          err.code = 'DECISION_PREFIX_MISMATCH';
          throw err;
        }
        const same = row.gate_id === (d.gateId ?? 'gate-01')
          && (row.finding_id ?? null) === (d.findingId ?? null)
          && row.action === d.action
          && (row.reason ?? '') === (d.reason ?? '')
          && row.actor === d.actor
          && (row.edited_text ?? null) === (d.editedText ?? null);
        if (!same) {
          const err = new Error(`decision 前缀不一致：seq=${row.seq}`);
          err.code = 'DECISION_PREFIX_MISMATCH';
          throw err;
        }
      }
      const stmt = this.db.prepare(`
        INSERT INTO decisions(run_id, seq, gate_id, finding_id, action, reason, actor, edited_text, at, batch_no)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const maxBatchRow = this.db.prepare('SELECT COALESCE(MAX(batch_no), 0) AS maxBatch FROM decisions WHERE run_id = ?').get(runId);
      const newBatchNo = Number(maxBatchRow?.maxBatch ?? 0) + 1;
      const inserted = [];
      for (let i = existing.length; i < decisions.length; i += 1) {
        const d = decisions[i];
        const at = d.at || this.isoNow();
        stmt.run(
          runId,
          i + 1,
          d.gateId ?? 'gate-01',
          d.findingId ?? null,
          d.action,
          d.reason ?? '',
          d.actor,
          d.editedText ?? null,
          at,
          newBatchNo
        );
        inserted.push({ ...d, gateId: d.gateId ?? 'gate-01', at });
      }
      return inserted;
    });
  }

  mapDecisionRow(row) {
    const d = {
      gateId: row.gate_id,
      action: row.action,
      reason: row.reason,
      actor: row.actor,
      at: row.at
    };
    if (row.finding_id !== null && row.finding_id !== undefined) d.findingId = row.finding_id;
    if (row.edited_text !== null && row.edited_text !== undefined) d.editedText = row.edited_text;
    return d;
  }

  listDecisions(runId) {
    const rows = this.db.prepare('SELECT * FROM decisions WHERE run_id = ? ORDER BY seq ASC').all(runId);
    return rows.map((row) => this.mapDecisionRow(row));
  }

  /** 按原始 HTTP 提交批次返回决定（用于重建 Runtime：一次 applyGateDecisions 对应一个批次）。 */
  listDecisionGroups(runId) {
    const rows = this.db.prepare('SELECT * FROM decisions WHERE run_id = ? ORDER BY seq ASC').all(runId);
    const groups = [];
    let currentBatch = null;
    let group = null;
    for (const row of rows) {
      if (row.batch_no !== currentBatch) {
        currentBatch = row.batch_no;
        group = [];
        groups.push(group);
      }
      group.push(this.mapDecisionRow(row));
    }
    return groups;
  }

  // ---- LLM 调用 ----

  recordLlmCall(call = {}) {
    const row = {
      id: call.id || newLlmCallId(),
      run_id: call.runId || null,
      provider: call.provider ?? 'openai-compatible',
      model: call.model ?? null,
      purpose: call.purpose ?? 'advisory',
      status: call.status ?? 'degraded',
      cache_hit: call.cacheHit ? 1 : 0,
      attempts: call.attempts ?? 0,
      prompt_tokens: call.promptTokens ?? 0,
      completion_tokens: call.completionTokens ?? 0,
      cost_usd: call.costUsd ?? 0,
      latency_ms: call.latencyMs ?? 0,
      error_code: call.errorCode ?? null,
      request_hash: call.requestHash ?? null,
      suggestion_json: call.suggestion === undefined ? null : jsonOrNull(call.suggestion),
      validation_json: call.validation === undefined ? null : jsonOrNull(call.validation),
      created_at: call.createdAt || this.isoNow()
    };
    this.db.prepare(`
      INSERT INTO llm_calls(id, run_id, provider, model, purpose, status, cache_hit, attempts,
        prompt_tokens, completion_tokens, cost_usd, latency_ms, error_code, request_hash,
        suggestion_json, validation_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      row.id, row.run_id, row.provider, row.model, row.purpose, row.status, row.cache_hit, row.attempts,
      row.prompt_tokens, row.completion_tokens, row.cost_usd, row.latency_ms, row.error_code,
      row.request_hash, row.suggestion_json, row.validation_json, row.created_at
    );
    return row;
  }

  updateLlmCall(id, { suggestion = undefined, validation = undefined } = {}) {
    const sets = [];
    const params = [];
    if (suggestion !== undefined) { sets.push('suggestion_json = ?'); params.push(jsonOrNull(suggestion)); }
    if (validation !== undefined) { sets.push('validation_json = ?'); params.push(jsonOrNull(validation)); }
    if (sets.length === 0) return;
    params.push(id);
    this.db.prepare(`UPDATE llm_calls SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  }

  listLlmCalls(runId) {
    const rows = this.db.prepare('SELECT * FROM llm_calls WHERE run_id = ? ORDER BY rowid ASC').all(runId);
    return rows.map((row) => ({
      id: row.id,
      runId: row.run_id,
      provider: row.provider,
      model: row.model,
      purpose: row.purpose,
      status: row.status,
      cacheHit: row.cache_hit === 1,
      attempts: row.attempts,
      promptTokens: row.prompt_tokens,
      completionTokens: row.completion_tokens,
      costUsd: row.cost_usd,
      latencyMs: row.latency_ms,
      errorCode: row.error_code ?? null,
      requestHash: row.request_hash ?? null,
      suggestion: parseJson(row.suggestion_json, null),
      validation: parseJson(row.validation_json, null),
      createdAt: row.created_at
    }));
  }

  // ---- usage / rate limits ----

  recordUsage({ anonId = null, runId = null, kind, provider = null, units = 0, tokensIn = 0, tokensOut = 0, costUsd = 0, createdAt }) {
    this.db.prepare(`
      INSERT INTO usage(anon_id, run_id, kind, provider, units, tokens_in, tokens_out, cost_usd, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(anonId, runId, kind, provider, units, tokensIn, tokensOut, costUsd, createdAt || this.isoNow());
  }

  sumUsageSince({ since, kind, anonId = null, provider = null }) {
    const clauses = ['created_at >= ?'];
    const params = [since];
    if (kind) { clauses.push('kind = ?'); params.push(kind); }
    if (anonId) { clauses.push('anon_id = ?'); params.push(anonId); }
    if (provider) { clauses.push('provider = ?'); params.push(provider); }
    const row = this.db.prepare(`
      SELECT COALESCE(SUM(units), 0) AS units,
             COALESCE(SUM(tokens_in), 0) AS tokensIn,
             COALESCE(SUM(tokens_out), 0) AS tokensOut,
             COALESCE(SUM(cost_usd), 0) AS costUsd
      FROM usage WHERE ${clauses.join(' AND ')}
    `).get(...params);
    return {
      units: Number(row?.units ?? 0),
      tokensIn: Number(row?.tokensIn ?? 0),
      tokensOut: Number(row?.tokensOut ?? 0),
      tokens: Number(row?.tokensIn ?? 0) + Number(row?.tokensOut ?? 0),
      costUsd: Number(row?.costUsd ?? 0)
    };
  }

  peekRateLimit({ key, windowSeconds, limit, nowMs }) {
    const windowMs = windowSeconds * 1000;
    const windowStart = Math.floor(nowMs / windowMs) * windowMs;
    const resetAt = new Date(windowStart + windowMs).toISOString();
    const row = this.db.prepare('SELECT window_start, count FROM rate_limits WHERE key = ?').get(key);
    const used = row && Number(row.window_start) === windowStart ? Number(row.count) : 0;
    return {
      key,
      limit,
      used,
      remaining: Math.max(0, limit - used),
      windowSeconds,
      windowStart,
      resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil((windowStart + windowMs - nowMs) / 1000))
    };
  }

  /**
   * 原子消费多条窗口限流/预算；任一条超限则全部回滚，不消耗额度。
   * checks: [{ key, windowSeconds, limit }]
   */
  consumeRateLimits({ checks, nowMs, nowIso }) {
    if (!Array.isArray(checks) || checks.length === 0) return { allowed: true, results: [] };
    return this.transaction(() => {
      const windowMsByCheck = checks.map((c) => c.windowSeconds * 1000);
      const windowStartByCheck = checks.map((c, i) => Math.floor(nowMs / windowMsByCheck[i]) * windowMsByCheck[i]);
      const usedByCheck = [];
      for (let i = 0; i < checks.length; i += 1) {
        const check = checks[i];
        const row = this.db.prepare('SELECT window_start, count FROM rate_limits WHERE key = ?').get(check.key);
        const sameWindow = row && Number(row.window_start) === windowStartByCheck[i];
        const used = sameWindow ? Number(row.count) : 0;
        usedByCheck.push(used);
        if (used >= check.limit) {
          const windowEnd = windowStartByCheck[i] + windowMsByCheck[i];
          return {
            allowed: false,
            key: check.key,
            results: checks.map((c, idx) => ({
              key: c.key,
              limit: c.limit,
              used: idx === i ? used : 0,
              remaining: 0,
              resetAt: new Date(windowStartByCheck[idx] + windowMsByCheck[idx]).toISOString(),
              retryAfterSeconds: Math.max(1, Math.ceil((windowEnd - nowMs) / 1000))
            })),
            exceeded: {
              key: check.key,
              limit: check.limit,
              used,
              remaining: 0,
              resetAt: new Date(windowStartByCheck[i] + windowMsByCheck[i]).toISOString(),
              retryAfterSeconds: Math.max(1, Math.ceil((windowStartByCheck[i] + windowMsByCheck[i] - nowMs) / 1000))
            }
          };
        }
      }
      const upsert = this.db.prepare(`
        INSERT INTO rate_limits(key, window_start, count, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = excluded.count, updated_at = excluded.updated_at
      `);
      const results = [];
      for (let i = 0; i < checks.length; i += 1) {
        const check = checks[i];
        const nextCount = usedByCheck[i] + 1;
        upsert.run(check.key, windowStartByCheck[i], nextCount, nowIso || this.isoNow());
        const windowEnd = windowStartByCheck[i] + windowMsByCheck[i];
        results.push({
          key: check.key,
          limit: check.limit,
          used: nextCount,
          remaining: Math.max(0, check.limit - nextCount),
          resetAt: new Date(windowEnd).toISOString(),
          retryAfterSeconds: Math.max(1, Math.ceil((windowEnd - nowMs) / 1000))
        });
      }
      return { allowed: true, results };
    });
  }

  // ---- 缓存 ----

  getRetrievalCache(cacheKey, nowMs) {
    const row = this.db.prepare('SELECT * FROM retrieval_cache WHERE cache_key = ? AND expires_at > ?').get(cacheKey, nowMs);
    if (!row) return null;
    return {
      cacheKey: row.cache_key,
      provider: row.provider,
      query: row.query,
      items: parseJson(row.items_json, []),
      errors: parseJson(row.errors_json, []),
      fetchedAt: row.fetched_at,
      expiresAt: row.expires_at
    };
  }

  setRetrievalCache({ cacheKey, provider, query, items, errors = [], fetchedAt, expiresAt }) {
    this.db.prepare(`
      INSERT INTO retrieval_cache(cache_key, provider, query, items_json, errors_json, fetched_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(cache_key) DO UPDATE SET
        provider = excluded.provider, query = excluded.query, items_json = excluded.items_json,
        errors_json = excluded.errors_json, fetched_at = excluded.fetched_at, expires_at = excluded.expires_at
    `).run(cacheKey, provider, query, JSON.stringify(items), JSON.stringify(errors), fetchedAt, expiresAt);
  }

  getLlmCache(cacheKey, nowMs) {
    const row = this.db.prepare('SELECT * FROM llm_cache WHERE cache_key = ? AND expires_at > ?').get(cacheKey, nowMs);
    if (!row) return null;
    return {
      cacheKey: row.cache_key,
      model: row.model,
      responseText: row.response_text,
      usage: parseJson(row.usage_json, null),
      createdAt: row.created_at,
      expiresAt: row.expires_at
    };
  }

  setLlmCache({ cacheKey, model, responseText, usage, createdAt, expiresAt }) {
    this.db.prepare(`
      INSERT INTO llm_cache(cache_key, model, response_text, usage_json, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(cache_key) DO UPDATE SET
        model = excluded.model, response_text = excluded.response_text, usage_json = excluded.usage_json,
        created_at = excluded.created_at, expires_at = excluded.expires_at
    `).run(cacheKey, model, responseText, JSON.stringify(usage ?? null), createdAt, expiresAt);
  }

  // ---- 文件登记 ----

  recordFile({ id = newFileId(), runId, kind, name, relPath, bytes, sha256, createdAt }) {
    const at = createdAt || this.isoNow();
    this.db.prepare(`
      INSERT INTO files(id, run_id, kind, name, rel_path, bytes, sha256, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, runId, kind, name, relPath, bytes, sha256, at);
    return { id, runId, kind, name, relPath, bytes, sha256, createdAt: at };
  }

  listFiles(runId) {
    const rows = this.db.prepare('SELECT * FROM files WHERE run_id = ? ORDER BY created_at ASC, id ASC').all(runId);
    return rows.map((row) => ({
      id: row.id,
      runId: row.run_id,
      kind: row.kind,
      name: row.name,
      relPath: row.rel_path,
      bytes: row.bytes,
      sha256: row.sha256,
      createdAt: row.created_at
    }));
  }

  // ---- 指标聚合 ----

  getDbMetrics() {
    const runsByStatus = {};
    for (const row of this.db.prepare('SELECT status, COUNT(*) AS c FROM runs GROUP BY status').all()) {
      runsByStatus[row.status] = Number(row.c);
    }
    const count = (sql) => Number(this.db.prepare(sql).get()?.c ?? 0);
    const usage = this.db.prepare(`
      SELECT COALESCE(SUM(CASE WHEN kind = 'retrieval' THEN units ELSE 0 END), 0) AS retrievalUnits,
             COALESCE(SUM(tokens_in), 0) AS llmTokensIn,
             COALESCE(SUM(tokens_out), 0) AS llmTokensOut,
             COALESCE(SUM(cost_usd), 0) AS llmCostUsd
      FROM usage
    `).get();
    return {
      runsByStatus,
      eventsTotal: count('SELECT COUNT(*) AS c FROM events'),
      artifactsTotal: count('SELECT COUNT(*) AS c FROM artifacts'),
      llmCallsTotal: count('SELECT COUNT(*) AS c FROM llm_calls'),
      usage: {
        retrievalUnits: Number(usage?.retrievalUnits ?? 0),
        llmTokensIn: Number(usage?.llmTokensIn ?? 0),
        llmTokensOut: Number(usage?.llmTokensOut ?? 0),
        llmCostUsd: Number(usage?.llmCostUsd ?? 0)
      }
    };
  }
}
