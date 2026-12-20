// HTTP 响应辅助：统一 JSON/错误/安全头；不泄露栈/密钥。
export function applySecurityHeaders(res, { html = false, csp = null } = {}) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  if (html && csp) res.setHeader('Content-Security-Policy', csp);
  if (!html) res.setHeader('Cache-Control', 'no-store');
}

export function sendJson(res, status, payload, { headers = {}, requestId = null } = {}) {
  if (res.writableEnded) return;
  if (!res.hasHeader('X-Content-Type-Options')) applySecurityHeaders(res);
  if (requestId && !res.hasHeader('X-Request-Id')) res.setHeader('X-Request-Id', requestId);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(headers || {})) {
    if (v !== undefined && v !== null) res.setHeader(k, v);
  }
  res.end(JSON.stringify(payload));
}

export function sendError(res, httpError, { requestId = null, message = null } = {}) {
  const error = { code: httpError.code, message: message || httpError.message };
  if (httpError.details !== undefined && httpError.details !== null) error.details = httpError.details;
  sendJson(res, httpError.status, { error, requestId: requestId || null }, { headers: httpError.headers || {}, requestId });
}

export function sendHtml(res, status, html, { headers = {}, requestId = null, csp = null } = {}) {
  if (res.writableEnded) return;
  applySecurityHeaders(res, { html: true, csp });
  if (requestId && !res.hasHeader('X-Request-Id')) res.setHeader('X-Request-Id', requestId);
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  for (const [k, v] of Object.entries(headers || {})) res.setHeader(k, v);
  res.end(html);
}

export function sendMethodNotAllowed(res, allow, { requestId = null } = {}) {
  sendJson(res, 405, {
    error: { code: 'METHOD_NOT_ALLOWED', message: `方法不允许，允许：${allow.join(', ')}` },
    requestId: requestId || null
  }, { headers: { Allow: allow.join(', ') }, requestId });
}

export function parseCookies(req) {
  const header = req.headers?.cookie;
  const out = {};
  if (typeof header !== 'string' || header.trim() === '') return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function buildAnonCookie(anonId, { secure = false, maxAgeSeconds = 2592000 } = {}) {
  const parts = [`sa_anon=${anonId}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSeconds}`];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}
