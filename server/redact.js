// 日志/错误/导出脱敏：清除已知密钥、模型密钥样式串、Bearer 头与键值型凭据。
// 不记录/不返回请求头与 Cookie；本模块只做字符串清洗与对象递归。

const MODEL_KEY_RE = /\bsk-[A-Za-z0-9_-]{8,}/g;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi;
const HEADER_KEY_RE = /\b(x-metrics-token|authorization|proxy-authorization|cookie|set-cookie)\b\s*[:=]\s*[^\r\n,;]+/gi;
const KV_RE = /\b(secret[_-]?key|access[_-]?token|refresh[_-]?token|api[_-]?key|password|llm_key)\b(\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;}\]]+)/gi;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

export function createRedactor({ secrets = [], redactEmail = true } = {}) {
  const known = secrets
    .filter((s) => typeof s === 'string' && s.trim().length >= 4)
    .sort((a, b) => b.length - a.length);
  function redactString(input) {
    if (typeof input !== 'string') return input;
    let out = input;
    for (const secret of known) {
      if (out.includes(secret)) out = out.split(secret).join('[REDACTED]');
    }
    out = out.replace(MODEL_KEY_RE, 'sk-[REDACTED]');
    out = out.replace(BEARER_RE, 'Bearer [REDACTED]');
    out = out.replace(HEADER_KEY_RE, '$1: [REDACTED]');
    out = out.replace(KV_RE, '$1$2[REDACTED]');
    if (redactEmail) out = out.replace(EMAIL_RE, '[REDACTED_EMAIL]');
    return out;
  }
  function redactValue(value, depth = 0) {
    if (depth > 12) return '[TRUNCATED]';
    if (typeof value === 'string') return redactString(value);
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map((item) => redactValue(item, depth + 1));
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (/authorization|cookie|set-cookie|secret|password|api[_-]?key|llm_key|metrics_token/i.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactValue(val, depth + 1);
      }
    }
    return out;
  }
  return { redactString, redactValue, secrets: known };
}

export function redactSecrets(value, secrets = []) {
  return createRedactor({ secrets }).redactValue(value);
}
