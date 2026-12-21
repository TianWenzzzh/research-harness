// 请求体读取与输入校验：大小限制、JSON 解析、字段白名单、question/decisions/export 规范化。
import { HttpError } from '../errors.js';

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function mediaType(req) {
  return String(req.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase();
}

export function readRawBody(req, { maxBytes = 32768 } = {}) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers?.['content-length']);
    if (Number.isFinite(declared) && declared > maxBytes) {
      req.resume();
      reject(new HttpError(413, 'BODY_TOO_LARGE', '请求体超过大小限制'));
      return;
    }
    const chunks = [];
    let total = 0;
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      req.removeListener('data', onData);
      req.removeListener('end', onEnd);
      req.removeListener('error', onError);
      req.resume();
      reject(err);
    };
    const onData = (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        fail(new HttpError(413, 'BODY_TOO_LARGE', '请求体超过大小限制'));
        return;
      }
      chunks.push(chunk);
    };
    const onEnd = () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    };
    const onError = () => fail(new HttpError(400, 'VALIDATION_ERROR', '读取请求体失败'));
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
  });
}

export async function parseJsonBody(req, { maxBytes = 32768, allowEmpty = false } = {}) {
  const type = mediaType(req);
  if (type !== 'application/json') {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', '请求 Content-Type 必须为 application/json');
  }
  const raw = await readRawBody(req, { maxBytes });
  if (raw.trim() === '') {
    if (allowEmpty) return {};
    throw new HttpError(400, 'INVALID_JSON', '请求体不能为空');
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'INVALID_JSON', '请求体不是合法 JSON');
  }
  if (!isPlainObject(parsed)) {
    throw new HttpError(400, 'INVALID_JSON', '请求体必须是 JSON 对象');
  }
  return parsed;
}

function normalizeText(value) {
  return String(value)
    .replace(/\u0000/g, '')
    .replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateRunRequest(body, config) {
  if (!isPlainObject(body)) throw new HttpError(400, 'VALIDATION_ERROR', '请求体必须是 JSON 对象');
  const allowed = new Set(['question', 'context']);
  for (const key of Object.keys(body)) {
    if (!allowed.has(key)) {
      throw new HttpError(400, 'VALIDATION_ERROR', `不允许的字段：${key}`, { details: { field: key } });
    }
  }
  if (typeof body.question !== 'string') {
    throw new HttpError(400, 'VALIDATION_ERROR', 'question 必须是非空字符串', { details: { field: 'question' } });
  }
  const question = normalizeText(body.question);
  if (question.length === 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'question 不能为空', { details: { field: 'question' } });
  }
  if (question.length > config.http.maxQuestionChars) {
    throw new HttpError(400, 'VALIDATION_ERROR', `question 超过最大长度 ${config.http.maxQuestionChars}`, { details: { field: 'question', max: config.http.maxQuestionChars } });
  }
  let context = null;
  if (body.context !== undefined) {
    if (typeof body.context !== 'string') {
      throw new HttpError(400, 'VALIDATION_ERROR', 'context 必须是字符串', { details: { field: 'context' } });
    }
    const normalizedContext = normalizeText(body.context);
    if (normalizedContext.length > config.http.maxContextChars) {
      throw new HttpError(400, 'VALIDATION_ERROR', `context 超过最大长度 ${config.http.maxContextChars}`, { details: { field: 'context', max: config.http.maxContextChars } });
    }
    context = normalizedContext === '' ? null : normalizedContext;
  }
  return { question, context };
}

const ALLOWED_ACTIONS = new Set(['accept_fix', 'edit', 'override', 'request_more']);
const DECISION_KEYS = new Set(['findingId', 'action', 'reason', 'actor', 'editedText', 'gateId']);

export function validateDecisionsRequest(body, config) {
  if (!isPlainObject(body)) throw new HttpError(400, 'VALIDATION_ERROR', '请求体必须是 JSON 对象');
  for (const key of Object.keys(body)) {
    if (key !== 'decisions') throw new HttpError(400, 'VALIDATION_ERROR', `不允许的字段：${key}`, { details: { field: key } });
  }
  if (!Array.isArray(body.decisions) || body.decisions.length === 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'decisions 必须是非空数组', { details: { field: 'decisions' } });
  }
  if (body.decisions.length > config.http.maxDecisions) {
    throw new HttpError(400, 'VALIDATION_ERROR', `decisions 最多 ${config.http.maxDecisions} 条`, { details: { field: 'decisions', max: config.http.maxDecisions } });
  }
  const out = [];
  body.decisions.forEach((raw, index) => {
    if (!isPlainObject(raw)) throw new HttpError(400, 'VALIDATION_ERROR', `decisions[${index}] 必须是对象`);
    for (const key of Object.keys(raw)) {
      if (!DECISION_KEYS.has(key)) {
        throw new HttpError(400, 'VALIDATION_ERROR', `decisions[${index}] 不允许字段：${key}`, { details: { field: `decisions[${index}].${key}` } });
      }
    }
    if (typeof raw.action !== 'string' || !ALLOWED_ACTIONS.has(raw.action)) {
      throw new HttpError(400, 'INVALID_ACTION', `未知决策 action：${String(raw.action)}`);
    }
    if (raw.gateId !== undefined && raw.gateId !== 'gate-01') {
      throw new HttpError(400, 'VALIDATION_ERROR', 'gateId 必须为 gate-01', { details: { field: `decisions[${index}].gateId` } });
    }
    if (raw.findingId !== undefined) {
      if (typeof raw.findingId !== 'string' || raw.findingId.trim() === '') {
        throw new HttpError(400, 'INVALID_FINDING_ID', 'findingId 必须是非空字符串');
      }
    }
    let actor = 'human:anonymous';
    if (raw.actor !== undefined) {
      if (typeof raw.actor !== 'string' || raw.actor.trim() === '') {
        throw new HttpError(400, 'MISSING_ACTOR', 'actor 必须是非空字符串');
      }
      actor = raw.actor.trim();
      if (!actor.startsWith('human:')) {
        if (raw.action === 'override') throw new HttpError(400, 'NON_HUMAN_OVERRIDE', 'override 只能由 human:* actor 执行');
        throw new HttpError(400, 'VALIDATION_ERROR', '云端人工闸门 actor 必须以 human: 开头', { details: { field: `decisions[${index}].actor` } });
      }
    }
    let reason = '';
    if (raw.reason !== undefined) {
      if (typeof raw.reason !== 'string') throw new HttpError(400, 'VALIDATION_ERROR', 'reason 必须是字符串', { details: { field: `decisions[${index}].reason` } });
      reason = raw.reason.trim();
      if (reason.length > config.http.maxReasonChars) {
        throw new HttpError(400, 'VALIDATION_ERROR', `reason 超过最大长度 ${config.http.maxReasonChars}`, { details: { field: `decisions[${index}].reason` } });
      }
    }
    if (raw.action === 'override' && reason === '') {
      throw new HttpError(400, 'MISSING_REASON', 'override 必须提供非空 reason');
    }
    let editedText;
    if (raw.editedText !== undefined) {
      if (typeof raw.editedText !== 'string') {
        throw new HttpError(400, 'INVALID_EDITED_TEXT', 'editedText 必须是字符串');
      }
      if (raw.editedText.length > config.http.maxEditedTextChars) {
        throw new HttpError(400, 'VALIDATION_ERROR', `editedText 超过最大长度 ${config.http.maxEditedTextChars}`, { details: { field: `decisions[${index}].editedText` } });
      }
      editedText = raw.editedText;
    }
    const decision = { gateId: 'gate-01', action: raw.action, reason, actor };
    if (raw.findingId !== undefined) decision.findingId = raw.findingId.trim();
    if (editedText !== undefined) decision.editedText = editedText;
    out.push(decision);
  });
  return out;
}

export function validateExportBody(body) {
  if (!isPlainObject(body)) throw new HttpError(400, 'VALIDATION_ERROR', '请求体必须是 JSON 对象');
  let preview = false;
  for (const key of Object.keys(body)) {
    if (key !== 'preview') throw new HttpError(400, 'VALIDATION_ERROR', `不允许的字段：${key}`, { details: { field: key } });
    if (body.preview !== true) throw new HttpError(400, 'VALIDATION_ERROR', 'preview 仅允许为 true', { details: { field: 'preview' } });
    preview = true;
  }
  return { preview };
}
