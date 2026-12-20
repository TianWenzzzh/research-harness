// 统一错误类型与映射：HTTP 层只暴露脱敏后的 message/code，不泄露栈或密钥。

export class HttpError extends Error {
  constructor(status, code, message, { details, headers } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.headers = headers || {};
  }
}

export const GATE_ERROR_STATUS = Object.freeze({
  INVALID_DECISION: 400,
  INVALID_ACTION: 400,
  MISSING_ACTOR: 400,
  MISSING_REASON: 400,
  NON_HUMAN_OVERRIDE: 400,
  NON_HUMAN_DISMISS: 400,
  INVALID_REASON: 400,
  INVALID_EDITED_TEXT: 400,
  INVALID_FINDING_ID: 400,
  UNKNOWN_FINDING: 400,
  FINDING_REQUIRED: 400,
  INVALID_TIMESTAMP: 400,
  INVALID_FINDING: 400,
  DUPLICATE_FINDING: 409,
  ALREADY_DECIDED: 409,
  NO_OPEN_BLOCKER: 409,
  DUPLICATE_DECISION: 400
});

export const EXPORT_ERROR_STATUS = Object.freeze({
  NOT_DONE: 409,
  OPEN_BLOCKER: 409,
  EXPORT_BLOCKED: 409,
  FINDINGS_MISMATCH: 409,
  MISSION_NOT_DONE: 409,
  REVIEW_MISSING: 409,
  OVERRIDE_EVIDENCE_MISSING: 409,
  GATE_EVIDENCE_MISSING: 409,
  INVALID_GATE_DECISION: 409,
  INVALID_INPUT: 400,
  INVALID_BUNDLE: 400
});

const RUNTIME_ERROR_STATUS = Object.freeze({
  INVALID_STATE: 409,
  ALREADY_RUN: 409,
  INVALID_CONFIG: 500,
  UNKNOWN_STEP: 500,
  STEP_FAILED: 500
});

const SAFE_PUBLIC_MESSAGES = Object.freeze({
  INTERNAL_ERROR: '服务内部错误（已脱敏）',
  SERVICE_UNAVAILABLE: '服务暂时不可用，请稍后重试',
  QUEUE_FULL: '当前排队任务已满，请稍后重试',
  RUN_BUSY: '该运行正在处理中，请稍后重试',
  REHYDRATION_MISMATCH: '运行状态恢复校验失败，未写入任何变更',
  ARTIFACT_IMMUTABLE_VIOLATION: '产物不可变校验失败，已拒绝覆盖'
});

export function mapExceptionToHttp(err) {
  if (err instanceof HttpError) return err;
  const code = typeof err?.code === 'string' ? err.code : '';
  if (err?.name === 'GateError' && GATE_ERROR_STATUS[code]) {
    return new HttpError(GATE_ERROR_STATUS[code], code, err.message || '闸门决定校验失败', { details: err.details });
  }
  if (err?.name === 'ExportError' && EXPORT_ERROR_STATUS[code]) {
    return new HttpError(EXPORT_ERROR_STATUS[code], code, err.message || '导出校验失败', { details: err.details });
  }
  if (err?.name === 'RuntimeError' && RUNTIME_ERROR_STATUS[code]) {
    return new HttpError(RUNTIME_ERROR_STATUS[code], code, err.message || '运行状态错误', { details: err.details });
  }
  if (code === 'QUEUE_FULL') return new HttpError(503, 'QUEUE_FULL', SAFE_PUBLIC_MESSAGES.QUEUE_FULL, { headers: { 'Retry-After': '5' } });
  if (code === 'RUN_BUSY') return new HttpError(409, 'RUN_BUSY', SAFE_PUBLIC_MESSAGES.RUN_BUSY);
  if (code === 'REHYDRATION_MISMATCH') return new HttpError(500, 'REHYDRATION_MISMATCH', SAFE_PUBLIC_MESSAGES.REHYDRATION_MISMATCH);
  if (code === 'ARTIFACT_IMMUTABLE_VIOLATION') return new HttpError(500, 'ARTIFACT_IMMUTABLE_VIOLATION', SAFE_PUBLIC_MESSAGES.ARTIFACT_IMMUTABLE_VIOLATION);
  if (code === 'BODY_TOO_LARGE') return new HttpError(413, 'BODY_TOO_LARGE', '请求体超过大小限制');
  if (code === 'UNSUPPORTED_MEDIA_TYPE') return new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', '请求 Content-Type 必须为 application/json');
  if (code === 'INVALID_JSON') return new HttpError(400, 'INVALID_JSON', '请求体不是合法 JSON 对象');
  if (code === 'VALIDATION_ERROR') return new HttpError(400, 'VALIDATION_ERROR', err.message || '请求参数校验失败', { details: err.details });
  return new HttpError(500, 'INTERNAL_ERROR', SAFE_PUBLIC_MESSAGES.INTERNAL_ERROR);
}

export function publicErrorMessage(httpError, redactor) {
  const fallback = SAFE_PUBLIC_MESSAGES[httpError.code] || httpError.message || '请求失败';
  return redactor ? redactor.redactString(fallback) : fallback;
}
