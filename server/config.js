// 云端服务配置：只从环境变量与显式覆盖读取；不把密钥写入日志/文件。
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(here, '..');

function intEnv(env, key, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const raw = env[key];
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const v = Math.trunc(n);
  if (v < min || v > max) return fallback;
  return v;
}

function numEnv(env, key, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const raw = env[key];
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  if (n < min || n > max) return fallback;
  return n;
}

function boolEnv(env, key, fallback) {
  const raw = env[key];
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const v = String(raw).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  return fallback;
}

function listEnv(env, key, fallback) {
  const raw = env[key];
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  return String(raw).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

function mergeConfig(base, overrides = {}) {
  const out = { ...base };
  for (const [key, value] of Object.entries(overrides || {})) {
    if (value && typeof value === 'object' && !Array.isArray(value) && out[key] && typeof out[key] === 'object' && !Array.isArray(out[key])) {
      out[key] = { ...out[key], ...value };
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

export function loadConfig(env = process.env, overrides = {}) {
  const root = resolve(overrides.root || env.CLOUD_REPO_ROOT || REPO_ROOT);
  const dataDir = resolve(String(overrides.dataDir || env.DATA_DIR || resolve(root, 'var/cloud')));
  const rawProviders = listEnv(env, 'CLOUD_RETRIEVAL_PROVIDERS', ['openalex', 'crossref', 'arxiv']);
  const providers = rawProviders.filter((p) => ['openalex', 'crossref', 'arxiv'].includes(p));
  const llmKey = String(env.LLM_KEY || env.OPENAI_API_KEY || '');
  const metricsToken = String(env.CLOUD_METRICS_TOKEN || '');

  const base = {
    version: 'cloud-p1/0.1',
    serviceName: 'study-agent-cloud',
    root,
    env: env.NODE_ENV || 'development',
    host: env.HOST || '127.0.0.1',
    port: intEnv(env, 'PORT', 8787, { min: 0, max: 65535 }),
    dataDir,
    cookieSecure: boolEnv(env, 'CLOUD_COOKIE_SECURE', false),
    trustProxy: boolEnv(env, 'CLOUD_TRUST_PROXY', false),
    metricsToken,
    logLevel: env.CLOUD_LOG_LEVEL || 'info',
    shutdownTimeoutMs: intEnv(env, 'CLOUD_SHUTDOWN_TIMEOUT_MS', 5000, { min: 0, max: 60000 }),
    sseHeartbeatMs: intEnv(env, 'CLOUD_SSE_HEARTBEAT_MS', 15000, { min: 1000, max: 120000 }),
    degradeToDemo: boolEnv(env, 'CLOUD_DEGRADE_TO_DEMO', true),
    allowLocalLlm: boolEnv(env, 'CLOUD_ALLOW_LOCAL_LLM', false),
    http: {
      maxBodyBytes: intEnv(env, 'CLOUD_MAX_BODY_BYTES', 32768, { min: 256, max: 1048576 }),
      maxExportBodyBytes: intEnv(env, 'CLOUD_MAX_EXPORT_BODY_BYTES', 4096, { min: 0, max: 65536 }),
      maxQuestionChars: intEnv(env, 'CLOUD_MAX_QUESTION_CHARS', 1200, { min: 10, max: 8000 }),
      maxContextChars: intEnv(env, 'CLOUD_MAX_CONTEXT_CHARS', 4000, { min: 0, max: 20000 }),
      maxDecisions: intEnv(env, 'CLOUD_MAX_DECISIONS', 20, { min: 1, max: 100 }),
      maxReasonChars: intEnv(env, 'CLOUD_MAX_REASON_CHARS', 2000, { min: 1, max: 8000 }),
      maxEditedTextChars: intEnv(env, 'CLOUD_MAX_EDITED_TEXT_CHARS', 4000, { min: 1, max: 20000 })
    },
    rate: {
      // T-29A UX 定稿默认：匿名会话 3 次完整运行 / 24h；界面数字始终读服务端。
      anonRunsPerWindow: intEnv(env, 'CLOUD_ANON_RUNS_PER_WINDOW', 3, { min: 1, max: 10000 }),
      ipRunsPerWindow: intEnv(env, 'CLOUD_IP_RUNS_PER_WINDOW', 12, { min: 1, max: 100000 }),
      windowSeconds: intEnv(env, 'CLOUD_RATE_WINDOW_SECONDS', 86400, { min: 1, max: 86400 }),
      dailyRunBudget: intEnv(env, 'CLOUD_DAILY_RUN_BUDGET', 200, { min: 1, max: 1000000 })
    },
    queue: {
      maxConcurrent: intEnv(env, 'CLOUD_MAX_CONCURRENCY', 2, { min: 1, max: 64 }),
      maxQueue: intEnv(env, 'CLOUD_MAX_QUEUE', 32, { min: 0, max: 10000 }),
      jobTimeoutMs: intEnv(env, 'CLOUD_JOB_TIMEOUT_MS', 60000, { min: 100, max: 600000 }),
      stepDelayMs: intEnv(env, 'CLOUD_STEP_DELAY_MS', 0, { min: 0, max: 10000 })
    },
    retrieval: {
      providers,
      perSource: intEnv(env, 'CLOUD_RETRIEVAL_PER_SOURCE', 5, { min: 1, max: 20 }),
      maxResults: intEnv(env, 'CLOUD_RETRIEVAL_MAX_RESULTS', 6, { min: 1, max: 20 }),
      timeoutMs: intEnv(env, 'CLOUD_RETRIEVAL_TIMEOUT_MS', 8000, { min: 50, max: 60000 }),
      retries: intEnv(env, 'CLOUD_RETRIEVAL_RETRIES', 1, { min: 0, max: 5 }),
      retryDelayMs: intEnv(env, 'CLOUD_RETRIEVAL_RETRY_DELAY_MS', 200, { min: 0, max: 10000 }),
      cacheTtlSeconds: intEnv(env, 'CLOUD_RETRIEVAL_CACHE_TTL_SECONDS', 86400, { min: 0, max: 2592000 }),
      maxBytes: intEnv(env, 'CLOUD_RETRIEVAL_MAX_BYTES', 1048576, { min: 256, max: 8388608 }),
      dailyBudget: intEnv(env, 'CLOUD_DAILY_RETRIEVAL_BUDGET', 300, { min: 0, max: 1000000 }),
      mailto: env.OPENALEX_MAILTO || '',
      limiter: {
        openalex: intEnv(env, 'CLOUD_RETRIEVAL_MIN_INTERVAL_OPENALEX_MS', 100, { min: 0, max: 60000 }),
        crossref: intEnv(env, 'CLOUD_RETRIEVAL_MIN_INTERVAL_CROSSREF_MS', 1000, { min: 0, max: 60000 }),
        arxiv: intEnv(env, 'CLOUD_RETRIEVAL_MIN_INTERVAL_ARXIV_MS', 3000, { min: 0, max: 60000 })
      }
    },
    llm: {
      key: llmKey,
      baseUrl: env.LLM_BASE_URL || 'https://api.openai.com/v1',
      model: env.LLM_MODEL || 'gpt-4o-mini',
      timeoutMs: intEnv(env, 'CLOUD_LLM_TIMEOUT_MS', 20000, { min: 50, max: 120000 }),
      maxRetries: intEnv(env, 'CLOUD_LLM_MAX_RETRIES', 2, { min: 0, max: 5 }),
      retryDelayMs: intEnv(env, 'CLOUD_LLM_RETRY_DELAY_MS', 300, { min: 0, max: 10000 }),
      maxTokens: intEnv(env, 'CLOUD_LLM_MAX_TOKENS', 900, { min: 16, max: 8000 }),
      cacheTtlSeconds: intEnv(env, 'CLOUD_LLM_CACHE_TTL_SECONDS', 3600, { min: 0, max: 2592000 }),
      inputUsdPer1k: numEnv(env, 'CLOUD_LLM_INPUT_USD_PER_1K', 0, { min: 0, max: 1000 }),
      outputUsdPer1k: numEnv(env, 'CLOUD_LLM_OUTPUT_USD_PER_1K', 0, { min: 0, max: 1000 }),
      dailyCostBudgetUsd: numEnv(env, 'CLOUD_DAILY_LLM_BUDGET_USD', 1, { min: 0, max: 100000 }),
      // T-29A UX 定稿默认：20,000 tokens / 24h；界面数字始终读服务端。
      dailyTokenBudget: intEnv(env, 'CLOUD_DAILY_LLM_TOKEN_BUDGET', 20000, { min: 0, max: 100000000 })
    }
  };
  return mergeConfig(base, overrides);
}

export function publicLimits(config) {
  return {
    maxQuestionChars: config.http.maxQuestionChars,
    maxContextChars: config.http.maxContextChars,
    maxBodyBytes: config.http.maxBodyBytes,
    maxConcurrentRuns: config.queue.maxConcurrent,
    maxQueue: config.queue.maxQueue,
    degradeToDemo: config.degradeToDemo,
    runsPerWindow: config.rate.anonRunsPerWindow,
    windowSeconds: config.rate.windowSeconds,
    modelTokenBudget: config.llm.dailyTokenBudget
  };
}

export function publicHealthLimits(config) {
  return {
    runsPerWindow: config.rate.anonRunsPerWindow,
    windowSeconds: config.rate.windowSeconds,
    ipRunsPerWindow: config.rate.ipRunsPerWindow,
    dailyRunBudget: config.rate.dailyRunBudget,
    modelTokenBudget: config.llm.dailyTokenBudget,
    maxConcurrentRuns: config.queue.maxConcurrent,
    maxQueue: config.queue.maxQueue,
    maxQuestionChars: config.http.maxQuestionChars,
    maxContextChars: config.http.maxContextChars,
    maxBodyBytes: config.http.maxBodyBytes
  };
}

export function publicFeatures(config) {
  return {
    llmConfigured: Boolean(config.llm.key),
    retrievalProviders: [...config.retrieval.providers],
    degradeToDemo: config.degradeToDemo
  };
}
