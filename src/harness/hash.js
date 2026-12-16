// 规范化 JSON 序列化 + FNV-1a 64 位内容哈希。
// 零依赖、同步、可在 Node 与浏览器中运行；不依赖真实时钟/网络/DOM。

const FNV_OFFSET_BASIS = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const MASK_64 = 0xffffffffffffffffn;
const encoder = new TextEncoder();

export const HASH_PREFIX = 'fnv1a64';

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function serialize(value, seen, topLevel) {
  if (value === null) return 'null';
  const kind = typeof value;
  if (kind === 'boolean') return value ? 'true' : 'false';
  if (kind === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('canonicalJson: 不支持非有限数字');
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (kind === 'string') return JSON.stringify(value);
  if (kind === 'undefined') {
    if (topLevel) throw new TypeError('canonicalJson: 不支持顶层 undefined');
    return undefined;
  }
  if (kind === 'function' || kind === 'symbol' || kind === 'bigint') {
    throw new TypeError(`canonicalJson: 不支持类型 ${kind}`);
  }
  if (seen.has(value)) throw new TypeError('canonicalJson: 不支持循环引用');
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const parts = value.map((item) => {
        if (item === undefined) return 'null';
        return serialize(item, seen, false);
      });
      return `[${parts.join(',')}]`;
    }
    if (!isPlainObject(value)) throw new TypeError('canonicalJson: 仅支持 JSON 兼容的普通对象');
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort();
    const parts = keys.map((key) => `${JSON.stringify(key)}:${serialize(value[key], seen, false)}`);
    return `{${parts.join(',')}}`;
  } finally {
    seen.delete(value);
  }
}

/** 将 JSON 兼容值序列化为键排序、无多余空白的规范字符串。 */
export function canonicalJson(value) {
  return serialize(value, new Set(), true);
}

/** 计算 UTF-8 文本的 FNV-1a 64 位哈希，返回 16 位十六进制字符串。 */
export function fnv1a64(text) {
  let hash = FNV_OFFSET_BASIS;
  for (const byte of encoder.encode(String(text))) {
    hash ^= BigInt(byte);
    hash = (hash * FNV_PRIME) & MASK_64;
  }
  return hash.toString(16).padStart(16, '0');
}

/** 对 JSON 兼容值计算带算法前缀的内容哈希，例如 `fnv1a64:0123456789abcdef`。 */
export function hashValue(value) {
  return `${HASH_PREFIX}:${fnv1a64(canonicalJson(value))}`;
}

/** 通过规范 JSON 深拷贝，确保输入与内部状态解耦，同时拒绝不可序列化值。 */
export function cloneJsonValue(value) {
  return JSON.parse(canonicalJson(value));
}

/** 递归冻结普通对象/数组，防止调用方篡改已存储状态。 */
export function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}
