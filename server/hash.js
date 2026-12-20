// 服务端哈希与 ID 工具（Node 内置 crypto；不进入离线单文件）。
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function sha256Hex(input) {
  return createHash('sha256').update(typeof input === 'string' ? input : Buffer.from(input)).digest('hex');
}

export function sha256Prefixed(input) {
  return `sha256:${sha256Hex(input)}`;
}

export function randomHex(bytes = 8) {
  return randomBytes(bytes).toString('hex');
}

export function newRunId() {
  return `run-${randomHex(8)}`;
}

export function newAnonId() {
  return randomHex(16);
}

export function newFileId() {
  return `file-${randomHex(8)}`;
}

export function newLlmCallId() {
  return `llm-${randomHex(8)}`;
}

export function timingSafeEqualText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}
