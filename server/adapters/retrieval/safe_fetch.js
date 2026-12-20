// 检索安全抓取：URL 白名单防 SSRF、仅 HTTPS/443、拒绝凭证与重定向、超时、响应体上限、有限重试。
import { isIP } from 'node:net';

export class SafeFetchError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'SafeFetchError';
    this.code = code;
    this.details = details;
  }
}

const LOCAL_HOST_RE = /^(localhost|.*\.local|.*\.internal)$/i;

export function assertAllowedUrl(input, { allowedHosts = [], allowHttp = false, allowLocal = false } = {}) {
  let url;
  try {
    url = input instanceof URL ? new URL(input.toString()) : new URL(String(input));
  } catch {
    throw new SafeFetchError('INVALID_URL', 'URL 无法解析');
  }
  if (url.username || url.password) {
    throw new SafeFetchError('SSRF_BLOCKED', 'URL 不得包含凭证');
  }
  const isHttps = url.protocol === 'https:';
  const isHttp = url.protocol === 'http:';
  if (!isHttps && !(isHttp && allowHttp)) {
    throw new SafeFetchError('SSRF_BLOCKED', `仅允许 HTTPS：${url.protocol}`);
  }
  const hostname = url.hostname.toLowerCase();
  if (!allowLocal) {
    if (isIP(hostname) !== 0) throw new SafeFetchError('SSRF_BLOCKED', '不允许 IP 字面量主机');
    if (LOCAL_HOST_RE.test(hostname) || hostname.endsWith('.localhost')) {
      throw new SafeFetchError('SSRF_BLOCKED', '不允许本地/内网主机名');
    }
  }
  if (url.port !== '') {
    const okPort = (isHttps && url.port === '443') || (isHttp && allowHttp && url.port === '80');
    if (!okPort) throw new SafeFetchError('SSRF_BLOCKED', `不允许端口：${url.port}`);
  }
  if (!Array.isArray(allowedHosts) || allowedHosts.length === 0) {
    throw new SafeFetchError('SSRF_BLOCKED', '缺少主机白名单');
  }
  const allowed = allowedHosts.map((h) => String(h).toLowerCase());
  if (!allowed.includes(hostname)) {
    throw new SafeFetchError('SSRF_BLOCKED', `主机不在白名单：${hostname}`);
  }
  return url;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readLimitedBody(response, maxBytes) {
  const declared = response.headers?.get ? response.headers.get('content-length') : null;
  if (declared && Number(declared) > maxBytes) {
    throw new SafeFetchError('RESPONSE_TOO_LARGE', `响应体超过上限：${declared} > ${maxBytes}`);
  }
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
          throw new SafeFetchError('RESPONSE_TOO_LARGE', `响应体超过上限：>${maxBytes} 字节`);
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
  if (typeof response.arrayBuffer === 'function') {
    const buf = await response.arrayBuffer();
    if (buf.byteLength > maxBytes) throw new SafeFetchError('RESPONSE_TOO_LARGE', `响应体超过上限：>${maxBytes} 字节`);
    return new TextDecoder().decode(new Uint8Array(buf));
  }
  const text = await response.text();
  if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new SafeFetchError('RESPONSE_TOO_LARGE', `响应体超过上限：>${maxBytes} 字节`);
  return text;
}

/**
 * 抓取文本响应；失败抛出 SafeFetchError（code: SSRF_BLOCKED/INVALID_URL/REDIRECT_BLOCKED/
 * RESPONSE_TOO_LARGE/HTTP_ERROR/TIMEOUT/NETWORK_ERROR）。仅 2xx 成功。
 */
export async function safeFetch(input, {
  fetchImpl = globalThis.fetch,
  allowedHosts = [],
  timeoutMs = 8000,
  maxBytes = 1024 * 1024,
  retries = 1,
  retryDelayMs = 100,
  headers = {},
  allowHttp = false,
  allowLocal = false
} = {}) {
  const url = assertAllowedUrl(input, { allowedHosts, allowHttp, allowLocal });
  if (typeof fetchImpl !== 'function') throw new SafeFetchError('NETWORK_ERROR', 'fetch 不可用');
  let lastError = null;
  const maxAttempts = Math.max(0, Number.isInteger(retries) ? retries : 0) + 1;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(1, timeoutMs));
    try {
      const response = await fetchImpl(url.toString(), {
        method: 'GET',
        headers: { accept: 'application/json, application/atom+xml, text/xml, */*', ...headers },
        redirect: 'manual',
        signal: controller.signal
      });
      if (response.status >= 300 && response.status < 400) {
        throw new SafeFetchError('REDIRECT_BLOCKED', `上游返回重定向（${response.status}），已拒绝跟随`);
      }
      if (response.status === 429 || response.status >= 500) {
        const err = new SafeFetchError('HTTP_ERROR', `上游暂时不可用（HTTP ${response.status}）`, { status: response.status, retryable: true });
        throw err;
      }
      if (!response.ok) {
        throw new SafeFetchError('HTTP_ERROR', `上游返回错误（HTTP ${response.status}）`, { status: response.status, retryable: false });
      }
      const text = await readLimitedBody(response, maxBytes);
      return { ok: true, status: response.status, text, bytes: Buffer.byteLength(text, 'utf8'), attempts: attempt };
    } catch (err) {
      let wrapped;
      if (err instanceof SafeFetchError) {
        wrapped = err;
      } else if (err && (err.name === 'AbortError' || err.code === 'ABORT_ERR')) {
        wrapped = new SafeFetchError('TIMEOUT', `请求超时（${timeoutMs} ms）`);
      } else {
        wrapped = new SafeFetchError('NETWORK_ERROR', '上游网络请求失败');
      }
      lastError = wrapped;
      const retryable = wrapped.code === 'TIMEOUT' || wrapped.code === 'NETWORK_ERROR'
        || (wrapped.code === 'HTTP_ERROR' && wrapped.details.retryable === true);
      if (!retryable || attempt >= maxAttempts) break;
      if (retryDelayMs > 0) await sleep(retryDelayMs * attempt);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}
