// OpenAI 兼容适配器：环境变量 baseURL/model/key、SSE 解析、超时/重试/缓存/成本、无 Key/超预算降级。
// 不记录 Key；错误消息脱敏；模型输出只作 advisory（由上层处理）。
import { canonicalJson } from '../../../src/harness/hash.js';
import { newLlmCallId, sha256Hex } from '../../hash.js';
import { createRedactor } from '../../redact.js';

export class SseAccumulator {
  constructor() {
    this.buffer = '';
    this.text = '';
    this.usage = null;
    this.done = false;
  }

  push(chunk) {
    this.buffer += String(chunk ?? '');
    let idx;
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + 1);
      this.processLine(line);
    }
  }

  processLine(rawLine) {
    const line = rawLine.replace(/\r$/, '');
    if (!line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (!payload) return;
    if (payload === '[DONE]') {
      this.done = true;
      return;
    }
    try {
      const obj = JSON.parse(payload);
      const choice = Array.isArray(obj.choices) ? obj.choices[0] : null;
      const delta = choice?.delta?.content ?? choice?.message?.content;
      if (typeof delta === 'string') this.text += delta;
      if (obj.usage && typeof obj.usage === 'object') {
        this.usage = {
          promptTokens: Number(obj.usage.prompt_tokens ?? obj.usage.promptTokens ?? 0) || 0,
          completionTokens: Number(obj.usage.completion_tokens ?? obj.usage.completionTokens ?? 0) || 0
        };
      }
    } catch {
      // 忽略无法解析的 SSE 行（例如注释/心跳）
    }
  }

  finish() {
    if (this.buffer.trim() !== '') {
      this.processLine(this.buffer);
      this.buffer = '';
    }
    return { text: this.text, usage: this.usage, done: this.done };
  }
}

export function parseOpenAISseText(text) {
  const acc = new SseAccumulator();
  acc.push(text);
  return acc.finish();
}

export function estimateTokens(text) {
  return Math.ceil(String(text ?? '').length / 4);
}

export function validateLlmBaseUrl(baseUrl, { allowLocal = false } = {}) {
  let url;
  try {
    url = new URL(String(baseUrl));
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  const https = url.protocol === 'https:';
  const http = url.protocol === 'http:';
  if (!https && !http) return null;
  const host = url.hostname.toLowerCase();
  const local = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  if (!allowLocal && (!https || local)) return null;
  return url.toString().replace(/\/+$/, '');
}

function utcDayStartIso(nowMs) {
  return new Date(Math.floor(nowMs / 86400000) * 86400000).toISOString();
}

async function readResponseTextLimited(response, maxBytes) {
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = value instanceof Uint8Array ? value : new TextEncoder().encode(String(value));
        total += chunk.byteLength;
        if (total > maxBytes) {
          try { await reader.cancel(); } catch { /* ignore */ }
          const err = new Error('响应体超过上限');
          err.code = 'RESPONSE_TOO_LARGE';
          throw err;
        }
        chunks.push(chunk);
      }
    } finally {
      try { reader.releaseLock(); } catch { /* ignore */ }
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder().decode(merged);
  }
  if (typeof response.text === 'function') {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      const err = new Error('响应体超过上限');
      err.code = 'RESPONSE_TOO_LARGE';
      throw err;
    }
    return text;
  }
  return '';
}

export function createOpenAIAdapter({
  config,
  fetchImpl = globalThis.fetch,
  store = null,
  metrics = null,
  now = () => Date.now(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
} = {}) {
  const llm = config?.llm ?? {};
  const key = typeof llm.key === 'string' ? llm.key : '';
  const model = typeof llm.model === 'string' && llm.model.trim() !== '' ? llm.model.trim() : '';
  const baseUrlRaw = typeof llm.baseUrl === 'string' && llm.baseUrl.trim() !== '' ? llm.baseUrl.trim() : '';
  const normalizedBase = baseUrlRaw ? validateLlmBaseUrl(baseUrlRaw, { allowLocal: Boolean(config?.allowLocalLlm) }) : null;
  const configured = Boolean(key && model && normalizedBase);
  const redactor = createRedactor({ secrets: [key].filter(Boolean), redactEmail: false });
  const timeoutMs = Number.isInteger(llm.timeoutMs) ? llm.timeoutMs : 20000;
  const maxRetries = Number.isInteger(llm.maxRetries) ? llm.maxRetries : 2;
  const retryDelayMs = Number.isInteger(llm.retryDelayMs) ? llm.retryDelayMs : 300;
  const maxTokens = Number.isInteger(llm.maxTokens) ? llm.maxTokens : 900;
  const cacheTtlSeconds = Number.isInteger(llm.cacheTtlSeconds) ? llm.cacheTtlSeconds : 3600;
  const inputUsdPer1k = Number.isFinite(llm.inputUsdPer1k) ? llm.inputUsdPer1k : 0;
  const outputUsdPer1k = Number.isFinite(llm.outputUsdPer1k) ? llm.outputUsdPer1k : 0;
  const dailyCostBudgetUsd = Number.isFinite(llm.dailyCostBudgetUsd) ? llm.dailyCostBudgetUsd : 1;
  const dailyTokenBudget = Number.isInteger(llm.dailyTokenBudget) ? llm.dailyTokenBudget : 200000;

  function inc(name, labels) {
    if (!metrics || typeof metrics.inc !== 'function') return;
    if (labels === undefined) metrics.inc(name);
    else metrics.inc(name, labels);
  }

  function persist({ runId, purpose, requestHash, result }) {
    if (!store || !runId) return null;
    const row = store.recordLlmCall({
      id: newLlmCallId(),
      runId,
      provider: 'openai-compatible',
      model: result.model,
      purpose,
      status: result.status === 'ok' ? 'ok' : (result.status === 'cache_hit' ? 'cache_hit' : 'degraded'),
      cacheHit: Boolean(result.cached),
      attempts: result.attempts || 0,
      promptTokens: result.usage?.promptTokens ?? 0,
      completionTokens: result.usage?.completionTokens ?? 0,
      costUsd: result.costUsd || 0,
      latencyMs: result.latencyMs || 0,
      errorCode: result.errorCode || result.reason || null,
      requestHash,
      createdAt: new Date(now()).toISOString()
    });
    return row.id;
  }

  function baseResult(overrides = {}) {
    return {
      ok: false,
      status: 'degraded',
      text: '',
      usage: { promptTokens: 0, completionTokens: 0 },
      costUsd: 0,
      cached: false,
      attempts: 0,
      latencyMs: 0,
      model: model || null,
      errorCode: null,
      ...overrides
    };
  }

  async function complete({ runId = null, messages = [], purpose = 'advisory', maxTokens: callMaxTokens } = {}) {
    const started = now();
    const requestHash = sha256Hex(canonicalJson({
      baseUrl: normalizedBase,
      model,
      messages,
      temperature: 0.2,
      maxTokens: callMaxTokens ?? maxTokens
    }));
    const cacheKey = `llm:${requestHash}`;
    inc('llm_calls_total');

    if (!configured) {
      const reason = !key ? 'NO_LLM_KEY' : (!normalizedBase || !model ? 'LLM_NOT_CONFIGURED' : 'LLM_NOT_CONFIGURED');
      const result = baseResult({ reason, errorCode: reason, latencyMs: 0, status: 'degraded' });
      result.callRowId = persist({ runId, purpose, requestHash, result });
      inc('llm_degraded_total');
      return result;
    }

    const nowMs = now();
    if (store && cacheTtlSeconds > 0) {
      const cached = store.getLlmCache(cacheKey, nowMs);
      if (cached) {
        const usage = cached.usage || { promptTokens: 0, completionTokens: 0 };
        const result = baseResult({
          ok: true,
          status: 'cache_hit',
          text: cached.responseText,
          usage,
          costUsd: 0,
          cached: true,
          attempts: 0,
          latencyMs: 0,
          model: cached.model || model
        });
        result.callRowId = persist({ runId, purpose, requestHash, result });
        inc('llm_cache_hits_total');
        return result;
      }
    }

    if (store) {
      const dayStart = utcDayStartIso(nowMs);
      const used = store.sumUsageSince({ since: dayStart, kind: 'llm' });
      if (used.costUsd >= dailyCostBudgetUsd || used.tokens >= dailyTokenBudget) {
        const result = baseResult({ reason: 'LLM_BUDGET_EXCEEDED', errorCode: 'LLM_BUDGET_EXCEEDED', latencyMs: 0 });
        result.callRowId = persist({ runId, purpose, requestHash, result });
        inc('llm_degraded_total');
        return result;
      }
    }

    const endpoint = `${normalizedBase}/chat/completions`;
    const body = JSON.stringify({
      model,
      messages,
      stream: true,
      temperature: 0.2,
      max_tokens: callMaxTokens ?? maxTokens
    });
    const maxAttempts = maxRetries + 1;
    let lastReason = 'LLM_ERROR';
    let attempts = 0;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      attempts = attempt;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), Math.max(1, timeoutMs));
      try {
        const response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream, application/json',
            Authorization: `Bearer ${key}`
          },
          body,
          redirect: 'error',
          signal: controller.signal
        });
        if (response.status === 429 || response.status >= 500) {
          lastReason = 'LLM_ERROR';
          if (attempt < maxAttempts) {
            clearTimeout(timer);
            if (retryDelayMs > 0) await sleep(retryDelayMs * attempt);
            continue;
          }
          const result = baseResult({ reason: lastReason, errorCode: `HTTP_${response.status}`, attempts, latencyMs: Math.max(0, now() - started) });
          result.callRowId = persist({ runId, purpose, requestHash, result });
          inc('llm_degraded_total');
          inc('llm_errors_total');
          return result;
        }
        if (!response.ok) {
          const result = baseResult({ reason: 'LLM_ERROR', errorCode: `HTTP_${response.status}`, attempts, latencyMs: Math.max(0, now() - started) });
          result.callRowId = persist({ runId, purpose, requestHash, result });
          inc('llm_degraded_total');
          inc('llm_errors_total');
          return result;
        }
        // 推理型 OpenAI 兼容模型（如 DeepSeek Flash）会流式输出较长 reasoning_content；
        // 64KB 上限会误判 RESPONSE_TOO_LARGE，这里放宽到 1MB（仍受 maxTokens 与超时约束）。
        const rawBody = await readResponseTextLimited(response, Math.max(1024 * 1024, maxTokens * 64));
        const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase();
        let parsed;
        const trimmed = rawBody.trim();
        if (contentType.includes('application/json') || (!contentType.includes('event-stream') && trimmed.startsWith('{') && !trimmed.includes('data:'))) {
          const data = JSON.parse(trimmed);
          const choice = Array.isArray(data.choices) ? data.choices[0] : null;
          const content = choice?.message?.content ?? choice?.delta?.content ?? '';
          parsed = {
            text: typeof content === 'string' ? content : '',
            usage: data.usage ? {
              promptTokens: Number(data.usage.prompt_tokens ?? data.usage.promptTokens ?? 0) || 0,
              completionTokens: Number(data.usage.completion_tokens ?? data.usage.completionTokens ?? 0) || 0
            } : null
          };
        } else {
          parsed = parseOpenAISseText(rawBody);
        }
        const text = redactor.redactString(String(parsed.text ?? ''));
        const promptTokens = parsed.usage?.promptTokens && parsed.usage.promptTokens > 0
          ? parsed.usage.promptTokens
          : estimateTokens(JSON.stringify(messages));
        const completionTokens = parsed.usage?.completionTokens && parsed.usage.completionTokens > 0
          ? parsed.usage.completionTokens
          : estimateTokens(text);
        const costUsd = (promptTokens / 1000) * inputUsdPer1k + (completionTokens / 1000) * outputUsdPer1k;
        const latencyMs = Math.max(0, now() - started);
        const result = baseResult({
          ok: true,
          status: 'ok',
          text,
          usage: { promptTokens, completionTokens },
          costUsd: Number(costUsd.toFixed(8)),
          cached: false,
          attempts,
          latencyMs,
          model
        });
        if (store) {
          if (cacheTtlSeconds > 0) {
            store.setLlmCache({
              cacheKey,
              model,
              responseText: text,
              usage: result.usage,
              createdAt: new Date(now()).toISOString(),
              expiresAt: now() + cacheTtlSeconds * 1000
            });
          }
          if (runId) {
            store.recordUsage({
              runId,
              kind: 'llm',
              provider: 'openai-compatible',
              units: 1,
              tokensIn: promptTokens,
              tokensOut: completionTokens,
              costUsd: result.costUsd,
              createdAt: new Date(now()).toISOString()
            });
          }
        }
        result.callRowId = persist({ runId, purpose, requestHash, result });
        return result;
      } catch (err) {
        const aborted = err && (err.name === 'AbortError' || err.code === 'ABORT_ERR' || controller.signal.aborted);
        lastReason = aborted ? 'LLM_TIMEOUT' : 'LLM_ERROR';
        const retryable = err?.code !== 'RESPONSE_TOO_LARGE';
        if (retryable && attempt < maxAttempts) {
          clearTimeout(timer);
          if (retryDelayMs > 0) await sleep(retryDelayMs * attempt);
          continue;
        }
        const result = baseResult({
          reason: lastReason,
          errorCode: lastReason,
          attempts,
          latencyMs: Math.max(0, now() - started)
        });
        result.callRowId = persist({ runId, purpose, requestHash, result });
        inc('llm_degraded_total');
        inc('llm_errors_total');
        return result;
      } finally {
        clearTimeout(timer);
      }
    }
    const fallback = baseResult({ reason: lastReason, errorCode: lastReason, attempts, latencyMs: Math.max(0, now() - started) });
    fallback.callRowId = persist({ runId, purpose, requestHash, fallback });
    inc('llm_degraded_total');
    return fallback;
  }

  return {
    name: 'openai-compatible',
    configured,
    model: model || null,
    baseUrl: normalizedBase,
    redactor,
    complete
  };
}
