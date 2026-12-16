// ToolRegistry：工具注册、启动自检、角色白名单、JSON Schema 子集校验、preTool/postTool hooks、事件留痕。
// 契约见 docs/contracts.md v0.2 第 2 节 ToolSpec 与不变量 9、14、15、16。

import { canonicalJson, cloneJsonValue, deepFreeze, hashValue } from './hash.js';

const TOOL_NAME_PATTERN = /^[a-z][a-z0-9_]*$/;
const SCHEMA_TYPES = ['object', 'array', 'string', 'number', 'integer', 'boolean', 'null'];

export class ToolRegistryError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'ToolRegistryError';
    this.code = code;
    this.details = details;
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim() !== '');
}

function sameJson(a, b) {
  try {
    return canonicalJson(a) === canonicalJson(b);
  } catch {
    return Object.is(a, b);
  }
}

function checkSchemaValue(schema, value, path, errors) {
  if (!isPlainObject(schema)) {
    errors.push(`${path}: schema 定义不合法`);
    return;
  }
  if (schema.type !== undefined && !SCHEMA_TYPES.includes(schema.type)) {
    errors.push(`${path}: schema 定义不合法`);
    return;
  }
  if (schema.type === undefined && schema.enum === undefined) {
    errors.push(`${path}: schema 缺少 type 或 enum`);
    return;
  }
  if (schema.enum !== undefined) {
    if (!Array.isArray(schema.enum) || !schema.enum.some((item) => sameJson(item, value))) {
      errors.push(`${path}: 不在 enum 允许值内`);
      return;
    }
    if (schema.type === undefined) return;
  }
  switch (schema.type) {
    case 'object': {
      if (!isPlainObject(value)) {
        errors.push(`${path}: 需要 object`);
        return;
      }
      const props = schema.properties ?? {};
      if (Array.isArray(schema.required)) {
        for (const key of schema.required) {
          if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push(`${path}.${key}: 缺少必填字段`);
        }
      }
      for (const key of Object.keys(value)) {
        if (Object.prototype.hasOwnProperty.call(props, key)) {
          checkSchemaValue(props[key], value[key], `${path}.${key}`, errors);
        } else if (schema.additionalProperties === false) {
          errors.push(`${path}.${key}: 不允许的额外字段`);
        } else if (isPlainObject(schema.additionalProperties)) {
          checkSchemaValue(schema.additionalProperties, value[key], `${path}.${key}`, errors);
        }
      }
      return;
    }
    case 'array': {
      if (!Array.isArray(value)) {
        errors.push(`${path}: 需要 array`);
        return;
      }
      if (schema.items !== undefined) {
        value.forEach((item, index) => checkSchemaValue(schema.items, item, `${path}[${index}]`, errors));
      }
      return;
    }
    case 'string':
      if (typeof value !== 'string') errors.push(`${path}: 需要 string`);
      return;
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) errors.push(`${path}: 需要有限 number`);
      return;
    case 'integer':
      if (!Number.isInteger(value)) errors.push(`${path}: 需要 integer`);
      return;
    case 'boolean':
      if (typeof value !== 'boolean') errors.push(`${path}: 需要 boolean`);
      return;
    case 'null':
      if (value !== null) errors.push(`${path}: 需要 null`);
      return;
    default:
      errors.push(`${path}: 未知 schema 类型 ${String(schema.type)}`);
  }
}

/** 校验值是否符合受支持的 JSON Schema 子集；返回 { valid, errors }。 */
export function validateSchemaValue(schema, value) {
  const errors = [];
  checkSchemaValue(schema, value, '$', errors);
  return { valid: errors.length === 0, errors };
}

function collectSchemaProblems(schema, path, problems) {
  if (!isPlainObject(schema)) {
    problems.push(`${path}: schema 必须是对象`);
    return;
  }
  if (schema.type !== undefined && !SCHEMA_TYPES.includes(schema.type)) {
    problems.push(`${path}.type 不合法：${String(schema.type)}`);
    return;
  }
  if (schema.type === undefined && schema.enum === undefined) {
    problems.push(`${path} 必须声明 type 或 enum`);
    return;
  }
  if (schema.enum !== undefined) {
    if (!Array.isArray(schema.enum) || schema.enum.length === 0) {
      problems.push(`${path}.enum 必须是非空数组`);
    } else {
      try {
        canonicalJson(schema.enum);
      } catch {
        problems.push(`${path}.enum 必须可 JSON 序列化`);
      }
    }
  }
  if (schema.type === 'object') {
    if (schema.properties !== undefined) {
      if (!isPlainObject(schema.properties)) {
        problems.push(`${path}.properties 必须是对象`);
      } else {
        for (const [key, sub] of Object.entries(schema.properties)) {
          collectSchemaProblems(sub, `${path}.properties.${key}`, problems);
        }
      }
    }
    if (schema.required !== undefined && !isStringArray(schema.required)) {
      problems.push(`${path}.required 必须是非空字符串数组`);
    }
    if (schema.additionalProperties !== undefined && typeof schema.additionalProperties !== 'boolean') {
      if (isPlainObject(schema.additionalProperties)) {
        collectSchemaProblems(schema.additionalProperties, `${path}.additionalProperties`, problems);
      } else {
        problems.push(`${path}.additionalProperties 必须是布尔值或 schema 对象`);
      }
    }
  }
  if (schema.type === 'array' && schema.items !== undefined) {
    collectSchemaProblems(schema.items, `${path}.items`, problems);
  }
}

function assertSchemaDefinition(schema, label) {
  const problems = [];
  collectSchemaProblems(schema, label, problems);
  if (problems.length > 0) {
    throw new ToolRegistryError('INVALID_SCHEMA', `${label} 定义不合法：${problems.join('; ')}`, { problems: deepFreeze(problems) });
  }
}

function normalizeRoles(roles) {
  if (roles === null || roles === undefined) return null;
  if (!isPlainObject(roles)) throw new ToolRegistryError('INVALID_CONFIG', 'roles 必须是普通对象');
  const normalized = {};
  for (const [roleId, def] of Object.entries(roles)) {
    if (typeof roleId !== 'string' || roleId.trim() === '') {
      throw new ToolRegistryError('INVALID_CONFIG', '角色 id 必须是非空字符串');
    }
    const allowedTools = Array.isArray(def) ? def : (isPlainObject(def) ? def.allowedTools : undefined);
    if (!isStringArray(allowedTools)) {
      throw new ToolRegistryError('INVALID_CONFIG', `角色 ${roleId} 的 allowedTools 必须是非空字符串数组`);
    }
    normalized[roleId] = { allowedTools: [...allowedTools] };
  }
  return deepFreeze(normalized);
}

export class ToolRegistry {
  #tools = new Map();
  #session;
  #guard;
  #roles;

  constructor({ session = null, guard = null, roles = null } = {}) {
    if (session !== null && (typeof session !== 'object' || typeof session.append !== 'function')) {
      throw new ToolRegistryError('INVALID_CONFIG', 'session 必须提供 append()');
    }
    if (guard !== null && (typeof guard !== 'object' || typeof guard.consumeToolCall !== 'function')) {
      throw new ToolRegistryError('INVALID_CONFIG', 'guard 必须提供 consumeToolCall()');
    }
    this.#session = session;
    this.#guard = guard;
    this.#roles = normalizeRoles(roles);
  }

  setRoles(roles) {
    this.#roles = normalizeRoles(roles);
    return this;
  }

  register(spec) {
    if (!isPlainObject(spec)) throw new ToolRegistryError('INVALID_TOOL', 'ToolSpec 必须是普通对象');
    const { name, description, inputSchema, outputSchema, allowedRoles, deterministic, handler, preTool, postTool } = spec;
    if (typeof name !== 'string' || !TOOL_NAME_PATTERN.test(name)) {
      throw new ToolRegistryError('INVALID_TOOL', `工具名不合法：${String(name)}`);
    }
    if (this.#tools.has(name)) {
      throw new ToolRegistryError('DUPLICATE_TOOL', `工具名称重复：${name}`, { name });
    }
    if (typeof description !== 'string' || description.trim() === '') {
      throw new ToolRegistryError('INVALID_TOOL', `工具 ${name} 缺少 description`);
    }
    if (!isStringArray(allowedRoles)) {
      throw new ToolRegistryError('INVALID_TOOL', `工具 ${name} 的 allowedRoles 必须是字符串数组（可为空数组）`);
    }
    if (typeof deterministic !== 'boolean') {
      throw new ToolRegistryError('INVALID_TOOL', `工具 ${name} 的 deterministic 必须是布尔值`);
    }
    if (typeof handler !== 'function') {
      throw new ToolRegistryError('INVALID_TOOL', `工具 ${name} 缺少 handler 函数`);
    }
    if (preTool !== undefined && typeof preTool !== 'function') {
      throw new ToolRegistryError('INVALID_TOOL', `工具 ${name} 的 preTool 必须是函数`);
    }
    if (postTool !== undefined && typeof postTool !== 'function') {
      throw new ToolRegistryError('INVALID_TOOL', `工具 ${name} 的 postTool 必须是函数`);
    }
    assertSchemaDefinition(inputSchema, 'inputSchema');
    assertSchemaDefinition(outputSchema, 'outputSchema');

    let clonedInput;
    let clonedOutput;
    try {
      clonedInput = cloneJsonValue(inputSchema);
      clonedOutput = cloneJsonValue(outputSchema);
    } catch (err) {
      throw new ToolRegistryError('INVALID_SCHEMA', `工具 ${name} 的 schema 必须可 JSON 序列化：${err.message}`);
    }

    const stored = deepFreeze({
      name,
      description,
      inputSchema: clonedInput,
      outputSchema: clonedOutput,
      allowedRoles: [...allowedRoles],
      deterministic,
      handler,
      ...(preTool !== undefined ? { preTool } : {}),
      ...(postTool !== undefined ? { postTool } : {})
    });
    this.#tools.set(name, stored);
    return stored;
  }

  get(name) {
    return this.#tools.get(name);
  }

  has(name) {
    return this.#tools.has(name);
  }

  names() {
    return Object.freeze([...this.#tools.keys()]);
  }

  list() {
    return Object.freeze([...this.#tools.values()]);
  }

  /** 启动/测试自检：handler、名称唯一、schema、角色白名单引用未知工具均在此失败。 */
  selfCheck() {
    const problems = [];
    for (const spec of this.#tools.values()) {
      if (typeof spec.handler !== 'function') problems.push({ code: 'MISSING_HANDLER', toolName: spec.name });
      if (typeof spec.description !== 'string' || spec.description.trim() === '') {
        problems.push({ code: 'INVALID_TOOL', toolName: spec.name, message: '缺少 description' });
      }
      if (typeof spec.deterministic !== 'boolean') {
        problems.push({ code: 'INVALID_TOOL', toolName: spec.name, message: 'deterministic 必须是布尔值' });
      }
      if (!isStringArray(spec.allowedRoles)) {
        problems.push({ code: 'INVALID_TOOL', toolName: spec.name, message: 'allowedRoles 必须是字符串数组' });
      }
      if (spec.preTool !== undefined && typeof spec.preTool !== 'function') {
        problems.push({ code: 'INVALID_TOOL', toolName: spec.name, message: 'preTool 必须是函数' });
      }
      if (spec.postTool !== undefined && typeof spec.postTool !== 'function') {
        problems.push({ code: 'INVALID_TOOL', toolName: spec.name, message: 'postTool 必须是函数' });
      }
      const schemaProblems = [];
      collectSchemaProblems(spec.inputSchema, `${spec.name}.inputSchema`, schemaProblems);
      collectSchemaProblems(spec.outputSchema, `${spec.name}.outputSchema`, schemaProblems);
      for (const message of schemaProblems) problems.push({ code: 'INVALID_SCHEMA', toolName: spec.name, message });
    }
    if (this.#roles !== null) {
      for (const [roleId, def] of Object.entries(this.#roles)) {
        for (const toolName of def.allowedTools) {
          const spec = this.#tools.get(toolName);
          if (!spec) {
            problems.push({ code: 'UNKNOWN_TOOL_IN_ALLOWLIST', roleId, toolName });
          } else if (!spec.allowedRoles.includes(roleId)) {
            problems.push({ code: 'ROLE_NOT_IN_TOOL_ALLOWED_ROLES', roleId, toolName });
          }
        }
      }
    }
    if (problems.length > 0) {
      const summary = problems
        .map((p) => `${p.code}${p.roleId ? `[${p.roleId}]` : ''}${p.toolName ? `(${p.toolName})` : ''}${p.message ? `: ${p.message}` : ''}`)
        .join('; ');
      throw new ToolRegistryError('SELF_CHECK_FAILED', `ToolRegistry 自检失败：${summary}`, { problems: deepFreeze(problems) });
    }
    return deepFreeze({
      ok: true,
      toolCount: this.#tools.size,
      roleCount: this.#roles === null ? 0 : Object.keys(this.#roles).length,
      tools: [...this.#tools.keys()]
    });
  }

  /**
   * 调用工具。权限由显式 roleId + 注册表配置决定，不随 args/文本内容变化。
   * 每次调用尝试（成功/拒绝/失败）都会写 tool_called SessionEvent。
   */
  call(options = {}) {
    if (!isPlainObject(options)) throw new ToolRegistryError('INVALID_CALL', 'call 参数必须是普通对象');
    const {
      toolName,
      roleId,
      args: rawArgs,
      actor,
      session: callSession,
      guard: callGuard
    } = options;
    const args = rawArgs === undefined ? {} : rawArgs;
    const session = callSession ?? this.#session;
    const guard = callGuard ?? this.#guard;
    const eventActor = typeof actor === 'string' && actor.trim() !== ''
      ? actor
      : (typeof roleId === 'string' && roleId.trim() !== '' ? roleId : 'system');
    const spec = typeof toolName === 'string' ? this.#tools.get(toolName) : undefined;

    const record = (status, extra = {}) => {
      if (!session) return;
      const payload = {
        toolName: typeof toolName === 'string' ? toolName : null,
        roleId: typeof roleId === 'string' ? roleId : null,
        status,
        deterministic: spec ? spec.deterministic : null,
        code: extra.code ?? null,
        reason: extra.reason ?? null
      };
      if (extra.inputHash !== undefined) payload.inputHash = extra.inputHash;
      if (extra.outputHash !== undefined) payload.outputHash = extra.outputHash;
      session.append({
        type: 'tool_called',
        actor: eventActor,
        trust: 'system',
        refs: extra.refs ?? [],
        payload
      });
    };

    const reject = (code, message, extra = {}) => {
      record(extra.status ?? 'rejected', { ...extra, code, reason: extra.reason ?? message });
      return new ToolRegistryError(code, message, extra.details ?? {});
    };

    if (typeof toolName !== 'string' || toolName.trim() === '') {
      throw reject('INVALID_CALL', 'toolName 必须是非空字符串');
    }
    if (!spec) {
      throw reject('UNKNOWN_TOOL', `未注册工具：${toolName}`);
    }
    if (typeof roleId !== 'string' || roleId.trim() === '') {
      throw reject('INVALID_CALL', 'roleId 必须是非空字符串');
    }

    if (this.#roles !== null) {
      const roleDef = Object.prototype.hasOwnProperty.call(this.#roles, roleId) ? this.#roles[roleId] : null;
      if (!roleDef || !roleDef.allowedTools.includes(toolName)) {
        throw reject('ROLE_NOT_ALLOWED', `角色 ${roleId} 无权调用工具 ${toolName}`, {
          details: { roleId, toolName }
        });
      }
    }
    if (!spec.allowedRoles.includes(roleId)) {
      throw reject('ROLE_NOT_ALLOWED', `工具 ${toolName} 不允许角色 ${roleId} 调用`, {
        details: { roleId, toolName }
      });
    }

    if (guard) {
      try {
        guard.consumeToolCall({ toolName, roleId });
      } catch (err) {
        record('rejected', { code: err.code ?? 'TOOL_BUDGET_EXCEEDED', reason: err.message });
        throw err;
      }
    }

    let argsJson;
    try {
      argsJson = cloneJsonValue(args);
    } catch (err) {
      throw reject('TOOL_INPUT_INVALID', `args 必须可 JSON 序列化：${err.message}`);
    }
    const inputCheck = validateSchemaValue(spec.inputSchema, argsJson);
    if (!inputCheck.valid) {
      throw reject('TOOL_INPUT_INVALID', `工具 ${toolName} 入参不符合 schema：${inputCheck.errors.join('; ')}`);
    }
    const inputHash = hashValue(argsJson);
    const callContext = deepFreeze({ toolName, roleId, actor: eventActor, args: argsJson });

    if (spec.preTool) {
      let decision;
      try {
        decision = spec.preTool(callContext);
      } catch (err) {
        throw reject('PRE_TOOL_REJECTED', `preTool 拒绝：${err?.message ?? String(err)}`, { inputHash });
      }
      if (!decision || typeof decision !== 'object' || decision.ok !== true) {
        const reason = decision && typeof decision.reason === 'string' && decision.reason
          ? decision.reason
          : 'preTool 未返回 ok:true';
        throw reject('PRE_TOOL_REJECTED', `preTool 拒绝：${reason}`, { inputHash, reason });
      }
    }

    let result;
    try {
      result = spec.handler(cloneJsonValue(argsJson));
    } catch (err) {
      throw reject('TOOL_EXECUTION_FAILED', `工具 ${toolName} 执行失败：${err?.message ?? String(err)}`, {
        status: 'failed',
        inputHash
      });
    }
    if (result && typeof result.then === 'function') {
      throw reject('TOOL_EXECUTION_FAILED', `工具 ${toolName} 必须同步返回（不支持 Promise）`, {
        status: 'failed',
        inputHash
      });
    }

    let resultJson;
    try {
      resultJson = cloneJsonValue(result);
    } catch (err) {
      throw reject('TOOL_OUTPUT_INVALID', `工具 ${toolName} 返回值必须可 JSON 序列化：${err.message}`, {
        status: 'failed',
        inputHash
      });
    }
    const outputCheck = validateSchemaValue(spec.outputSchema, resultJson);
    if (!outputCheck.valid) {
      throw reject('TOOL_OUTPUT_INVALID', `工具 ${toolName} 输出不符合 schema：${outputCheck.errors.join('; ')}`, {
        status: 'failed',
        inputHash
      });
    }
    const outputHash = hashValue(resultJson);

    if (spec.postTool) {
      let decision;
      try {
        decision = spec.postTool(callContext, deepFreeze(cloneJsonValue(resultJson)));
      } catch (err) {
        throw reject('POST_TOOL_REJECTED', `postTool 拒绝：${err?.message ?? String(err)}`, {
          status: 'failed',
          inputHash,
          outputHash
        });
      }
      if (!decision || typeof decision !== 'object' || decision.ok !== true) {
        const reason = decision && typeof decision.reason === 'string' && decision.reason
          ? decision.reason
          : 'postTool 未返回 ok:true';
        throw reject('POST_TOOL_REJECTED', `postTool 拒绝：${reason}`, {
          status: 'failed',
          inputHash,
          outputHash,
          reason
        });
      }
    }

    record('ok', { inputHash, outputHash });
    return cloneJsonValue(resultJson);
  }
}
