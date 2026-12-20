// 结构化日志与进程内指标（只含聚合计数，不含问题文本/证据/模型内容/密钥）。
import { createRedactor } from './redact.js';

const DEFAULT_COUNTERS = [
  'runs_created_total', 'runs_started_total', 'runs_completed_total', 'runs_failed_total',
  'runs_degraded_total', 'rate_limited_total', 'budget_exceeded_total',
  'retrieval_calls_total', 'retrieval_cache_hits_total', 'retrieval_errors_total', 'retrieval_empty_total',
  'llm_calls_total', 'llm_degraded_total', 'llm_cache_hits_total', 'llm_errors_total',
  'sse_connections_opened_total', 'sse_events_sent_total', 'queue_rejected_total'
];

const DEFAULT_GAUGES = [
  'active_runs', 'queue_depth', 'queue_active', 'sse_connections_open', 'runtime_cache_size'
];

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createMetrics({ now = () => Date.now() } = {}) {
  const startedAtMs = now();
  const counters = {};
  for (const name of DEFAULT_COUNTERS) counters[name] = 0;
  counters.http_requests_total = {};
  const gauges = {};
  for (const name of DEFAULT_GAUGES) gauges[name] = 0;

  function inc(name, labels = undefined, value = 1) {
    if (typeof labels === 'number' && value === 1) {
      value = labels;
      labels = undefined;
    }
    if (labels === undefined || labels === null) {
      counters[name] = (typeof counters[name] === 'number' ? counters[name] : 0) + value;
      return;
    }
    if (typeof counters[name] !== 'object' || counters[name] === null) counters[name] = {};
    const key = typeof labels === 'string'
      ? labels
      : Object.entries(labels).map(([k, v]) => `${k}=${v}`).join('|');
    counters[name][key] = (counters[name][key] || 0) + value;
  }

  function setGauge(name, value) {
    gauges[name] = Number.isFinite(value) ? value : 0;
  }

  function addGauge(name, delta) {
    gauges[name] = (gauges[name] || 0) + delta;
  }

  function snapshot() {
    return {
      startedAt: new Date(startedAtMs).toISOString(),
      uptimeSeconds: Math.max(0, Math.round((now() - startedAtMs) / 100) / 10),
      counters: cloneJson(counters),
      gauges: cloneJson(gauges)
    };
  }

  return { inc, setGauge, addGauge, snapshot };
}

export function createLogger({ stream = process.stdout, now = () => Date.now(), base = {}, redactor, level = 'info' } = {}) {
  const safeBase = base || {};
  const r = redactor || createRedactor({ secrets: [] });
  const levels = { debug: 10, info: 20, warn: 30, error: 40 };
  const threshold = levels[level] ?? levels.info;
  function emit(lvl, fields = {}, message = '') {
    if ((levels[lvl] ?? 20) < threshold) return;
    const record = {
      time: new Date(now()).toISOString(),
      level: lvl,
      ...safeBase,
      ...fields
    };
    if (message) record.message = message;
    const line = JSON.stringify(r.redactValue(record));
    try {
      stream.write(`${line}\n`);
    } catch {
      // 日志写入失败不应影响主流程
    }
  }
  return {
    debug: (fields, msg) => emit('debug', fields, msg),
    info: (fields, msg) => emit('info', fields, msg),
    warn: (fields, msg) => emit('warn', fields, msg),
    error: (fields, msg) => emit('error', fields, msg),
    redactor: r
  };
}
