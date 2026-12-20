// SQLite（node:sqlite）打开、PRAGMA 与幂等 schema/触发器；WAL 模式；事件/产物/决定只追加。
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const SCHEMA_VERSION = 'cloud-p1/0.1';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  anon_id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  anon_id TEXT NOT NULL,
  question TEXT NOT NULL,
  context_text TEXT,
  status TEXT NOT NULL,
  mode TEXT,
  phase TEXT,
  degraded INTEGER NOT NULL DEFAULT 0,
  degrade_reasons_json TEXT NOT NULL DEFAULT '[]',
  gaps_json TEXT NOT NULL DEFAULT '[]',
  evidence_source TEXT,
  steps_json TEXT NOT NULL DEFAULT '[]',
  mission_json TEXT,
  provenance_json TEXT,
  input_hashes_json TEXT,
  extra_limitations_json TEXT,
  config_json TEXT,
  retrieval_json TEXT,
  llm_json TEXT,
  replay_json TEXT,
  export_json TEXT,
  error_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_runs_anon ON runs(anon_id, created_at);

CREATE TABLE IF NOT EXISTS events (
  run_id TEXT NOT NULL REFERENCES runs(id),
  seq INTEGER NOT NULL,
  type TEXT NOT NULL,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  trust TEXT NOT NULL,
  step_id TEXT,
  refs_json TEXT NOT NULL DEFAULT '[]',
  payload_json TEXT NOT NULL DEFAULT '{}',
  PRIMARY KEY (run_id, seq)
);

CREATE TABLE IF NOT EXISTS artifacts (
  run_id TEXT NOT NULL REFERENCES runs(id),
  id TEXT NOT NULL,
  logical_key TEXT NOT NULL,
  type TEXT NOT NULL,
  version INTEGER NOT NULL,
  produced_by TEXT NOT NULL,
  tool_ids_json TEXT NOT NULL DEFAULT '[]',
  source_ids_json TEXT NOT NULL DEFAULT '[]',
  payload_json TEXT NOT NULL,
  hash TEXT NOT NULL,
  supersedes TEXT,
  created_at TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  PRIMARY KEY (run_id, id)
);

CREATE TABLE IF NOT EXISTS checkpoints (
  run_id TEXT NOT NULL REFERENCES runs(id),
  id TEXT NOT NULL,
  last_seq INTEGER NOT NULL,
  completed_step_ids_json TEXT NOT NULL,
  artifact_hashes_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  base_checkpoint_id TEXT,
  ordinal INTEGER NOT NULL,
  PRIMARY KEY (run_id, id)
);

CREATE TABLE IF NOT EXISTS evidence_cards (
  run_id TEXT NOT NULL REFERENCES runs(id),
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  authors TEXT,
  year TEXT,
  venue TEXT,
  doi TEXT,
  url TEXT,
  abstract TEXT,
  source TEXT NOT NULL,
  quote TEXT NOT NULL,
  category TEXT NOT NULL,
  relevance TEXT NOT NULL,
  limitations TEXT,
  retrieved_at TEXT,
  source_hash TEXT NOT NULL,
  provider TEXT,
  origin TEXT,
  quote_type TEXT,
  payload_json TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  PRIMARY KEY (run_id, id)
);

CREATE TABLE IF NOT EXISTS findings (
  run_id TEXT NOT NULL REFERENCES runs(id),
  id TEXT NOT NULL,
  claim_id TEXT,
  severity TEXT NOT NULL,
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  suggested_action TEXT,
  status TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (run_id, id)
);

CREATE TABLE IF NOT EXISTS decisions (
  run_id TEXT NOT NULL REFERENCES runs(id),
  seq INTEGER NOT NULL,
  gate_id TEXT NOT NULL,
  finding_id TEXT,
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  actor TEXT NOT NULL,
  edited_text TEXT,
  at TEXT NOT NULL,
  batch_no INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (run_id, seq)
);

CREATE TABLE IF NOT EXISTS llm_calls (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES runs(id),
  provider TEXT,
  model TEXT,
  purpose TEXT NOT NULL,
  status TEXT NOT NULL,
  cache_hit INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  request_hash TEXT,
  suggestion_json TEXT,
  validation_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_llm_calls_run ON llm_calls(run_id, created_at);

CREATE TABLE IF NOT EXISTS usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  anon_id TEXT,
  run_id TEXT,
  kind TEXT NOT NULL,
  provider TEXT,
  units INTEGER NOT NULL DEFAULT 0,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_created ON usage(created_at, kind);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS retrieval_cache (
  cache_key TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  query TEXT NOT NULL,
  items_json TEXT NOT NULL,
  errors_json TEXT,
  fetched_at TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS llm_cache (
  cache_key TEXT PRIMARY KEY,
  model TEXT NOT NULL,
  response_text TEXT NOT NULL,
  usage_json TEXT,
  created_at TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES runs(id),
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  rel_path TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_files_run ON files(run_id, created_at);

CREATE TRIGGER IF NOT EXISTS events_append_only_update
BEFORE UPDATE ON events
BEGIN
  SELECT RAISE(ABORT, 'append_only_events');
END;

CREATE TRIGGER IF NOT EXISTS events_append_only_delete
BEFORE DELETE ON events
BEGIN
  SELECT RAISE(ABORT, 'append_only_events');
END;

CREATE TRIGGER IF NOT EXISTS artifacts_immutable_update
BEFORE UPDATE ON artifacts
BEGIN
  SELECT RAISE(ABORT, 'immutable_artifacts');
END;

CREATE TRIGGER IF NOT EXISTS artifacts_immutable_delete
BEFORE DELETE ON artifacts
BEGIN
  SELECT RAISE(ABORT, 'immutable_artifacts');
END;

CREATE TRIGGER IF NOT EXISTS checkpoint_immutable_update
BEFORE UPDATE ON checkpoints
BEGIN
  SELECT RAISE(ABORT, 'immutable_checkpoints');
END;

CREATE TRIGGER IF NOT EXISTS checkpoint_immutable_delete
BEFORE DELETE ON checkpoints
BEGIN
  SELECT RAISE(ABORT, 'immutable_checkpoints');
END;

CREATE TRIGGER IF NOT EXISTS decisions_append_only_update
BEFORE UPDATE ON decisions
BEGIN
  SELECT RAISE(ABORT, 'append_only_decisions');
END;

CREATE TRIGGER IF NOT EXISTS decisions_append_only_delete
BEFORE DELETE ON decisions
BEGIN
  SELECT RAISE(ABORT, 'append_only_decisions');
END;

CREATE TRIGGER IF NOT EXISTS evidence_immutable_update
BEFORE UPDATE ON evidence_cards
BEGIN
  SELECT RAISE(ABORT, 'immutable_evidence_cards');
END;

CREATE TRIGGER IF NOT EXISTS evidence_immutable_delete
BEFORE DELETE ON evidence_cards
BEGIN
  SELECT RAISE(ABORT, 'immutable_evidence_cards');
END;
`;

export function openDatabase({ dataDir, dbPath } = {}) {
  if (!dbPath && !dataDir) throw new Error('openDatabase 需要 dataDir 或 dbPath');
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const path = dbPath || join(dataDir, 'cloud.sqlite');
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA_SQL);
  const insertMeta = db.prepare('INSERT OR IGNORE INTO schema_meta(key, value) VALUES (?, ?)');
  insertMeta.run('schema_version', SCHEMA_VERSION);
  insertMeta.run('created_at', new Date().toISOString());
  return db;
}

export function checkDatabase(db) {
  try {
    const row = db.prepare('SELECT 1 AS ok').get();
    return row && row.ok === 1;
  } catch {
    return false;
  }
}
