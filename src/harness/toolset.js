// 内置工具集：所有 Agent 对 Workspace 的写入、数据解析与统计均经 ToolRegistry 调用。
// 权限与类型边界在 preTool 中固定，不随调用参数中的文本变化。

import { ARTIFACT_TYPES } from './workspace.js';
import { CATEGORIES, searchEvidenceCards } from './evidence.js';
import { parseCsv } from './csv.js';
import { analyzeTable, coerceNumber } from './stats.js';
import { verifyClaims } from './verifier.js';

export const ROLE_TOOL_ALLOWLISTS = Object.freeze({
  conductor: Object.freeze({ allowedTools: Object.freeze(['write_artifact']) }),
  scout: Object.freeze({ allowedTools: Object.freeze(['read_evidence', 'search_evidence', 'write_artifact']) }),
  methodologist: Object.freeze({ allowedTools: Object.freeze(['read_evidence', 'write_artifact']) }),
  analyst: Object.freeze({ allowedTools: Object.freeze(['parse_csv', 'dataset_profile', 'compute_stats', 'write_artifact']) }),
  synthesizer: Object.freeze({ allowedTools: Object.freeze(['read_evidence', 'write_artifact']) }),
  reviewer: Object.freeze({ allowedTools: Object.freeze(['read_evidence', 'verify_claims', 'write_artifact']) })
});

export const ROLE_ARTIFACT_TYPES = Object.freeze({
  conductor: Object.freeze(['mission_brief', 'dossier']),
  scout: Object.freeze(['evidence_set']),
  methodologist: Object.freeze(['protocol']),
  analyst: Object.freeze(['dataset_profile', 'analysis']),
  synthesizer: Object.freeze(['claim_ledger', 'draft']),
  reviewer: Object.freeze(['review'])
});

function lookupDataset(datasets, key) {
  if (!datasets) return undefined;
  if (datasets instanceof Map) {
    if (datasets.has(key)) return datasets.get(key);
    for (const ds of datasets.values()) {
      if (ds && (ds.name === key || ds.id === key)) return ds;
    }
    return undefined;
  }
  if (typeof datasets === 'object') {
    if (Object.prototype.hasOwnProperty.call(datasets, key)) return datasets[key];
    for (const ds of Object.values(datasets)) {
      if (ds && (ds.name === key || ds.id === key)) return ds;
    }
  }
  return undefined;
}

function requireDataset(datasets, name) {
  const ds = lookupDataset(datasets, name);
  if (!ds) throw new Error(`数据集不存在：${name}`);
  if (typeof ds.csvText !== 'string') throw new Error(`数据集 ${name} 缺少 csvText`);
  return ds;
}

function parseDataset(datasets, name, delimiter) {
  const ds = requireDataset(datasets, name);
  const table = parseCsv(ds.csvText, { delimiter: delimiter ?? ds.delimiter ?? 'auto' });
  return { ds, table };
}

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === '';
}

function profileTable(table, ds, datasetName) {
  const columns = table.columns.map((name) => {
    const values = table.rows.map((row) => row[name]);
    const nonMissing = values.filter((v) => !isBlank(v));
    const numeric = nonMissing.length > 0 && nonMissing.every((v) => coerceNumber(v) !== null);
    const missingCount = numeric
      ? values.filter((v) => coerceNumber(v) === null).length
      : values.filter((v) => isBlank(v)).length;
    return {
      name,
      type: numeric ? 'numeric' : 'categorical',
      missingCount,
      uniqueCount: new Set(nonMissing.map((v) => String(v))).size
    };
  });
  return {
    datasetId: ds.id ?? datasetName,
    name: datasetName,
    rowCount: table.rowCount,
    columnCount: table.columnCount,
    missingTotal: columns.reduce((acc, c) => acc + c.missingCount, 0),
    missingStrategy: 'count_empty_or_non_numeric_as_missing',
    columns,
    provenance: ds.provenance ?? {}
  };
}

export function createBuiltInToolset({ workspace, getEvidenceCards = () => [], datasets = new Map() } = {}) {
  if (!workspace || typeof workspace.writeArtifact !== 'function') {
    throw new TypeError('createBuiltInToolset 需要 workspace.writeArtifact()');
  }
  const roles = ROLE_TOOL_ALLOWLISTS;
  const allRoles = Object.keys(roles);

  const specs = [];

  specs.push({
    name: 'read_evidence',
    description: '按证据卡 id 读取完整卡片（只读，确定性）',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        source: { type: 'string' },
        quote: { type: 'string' },
        category: { type: 'string' },
        relevance: { type: 'string' }
      },
      required: ['id', 'title', 'source', 'quote', 'category', 'relevance'],
      additionalProperties: true
    },
    allowedRoles: ['scout', 'methodologist', 'synthesizer', 'reviewer'],
    deterministic: true,
    handler: (args) => {
      const card = getEvidenceCards().find((c) => c.id === args.id);
      if (!card) throw new Error(`证据卡不存在：${args.id}`);
      return card;
    }
  });

  specs.push({
    name: 'search_evidence',
    description: '按关键词检索已加载证据卡，返回匹配卡片摘要（确定性）',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        limit: { type: 'integer' },
        categories: { type: 'array', items: { type: 'string', enum: [...CATEGORIES] } }
      },
      required: ['query'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        total: { type: 'integer' },
        matched: { type: 'integer' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              category: { type: 'string' },
              relevance: { type: 'string' },
              source: { type: 'string' }
            },
            required: ['id', 'title', 'category', 'relevance', 'source'],
            additionalProperties: false
          }
        }
      },
      required: ['query', 'total', 'matched', 'items'],
      additionalProperties: false
    },
    allowedRoles: ['scout'],
    deterministic: true,
    preTool: (call) => {
      if (typeof call.args.query !== 'string' || call.args.query.trim() === '') {
        return { ok: false, reason: 'query 不能为空' };
      }
      if (call.args.limit !== undefined && (call.args.limit < 1 || call.args.limit > 50)) {
        return { ok: false, reason: 'limit 必须在 1–50 之间' };
      }
      return { ok: true };
    },
    handler: (args) => {
      const cards = getEvidenceCards();
      const hits = searchEvidenceCards(cards, { query: args.query, limit: args.limit ?? 6, categories: args.categories });
      return {
        query: args.query,
        total: cards.length,
        matched: hits.length,
        items: hits.map((c) => ({ id: c.id, title: c.title, category: c.category, relevance: c.relevance, source: c.source }))
      };
    }
  });

  specs.push({
    name: 'parse_csv',
    description: '解析内置数据集的 CSV 文本为列名与行记录（确定性）',
    inputSchema: {
      type: 'object',
      properties: {
        dataset: { type: 'string' },
        delimiter: { type: 'string' }
      },
      required: ['dataset'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: {
        dataset: { type: 'string' },
        columns: { type: 'array', items: { type: 'string' } },
        rows: { type: 'array', items: { type: 'object' } },
        rowCount: { type: 'integer' },
        columnCount: { type: 'integer' },
        delimiter: { type: 'string' },
        hasHeader: { type: 'boolean' }
      },
      required: ['dataset', 'columns', 'rows', 'rowCount', 'columnCount', 'delimiter', 'hasHeader'],
      additionalProperties: false
    },
    allowedRoles: ['analyst'],
    deterministic: true,
    handler: (args) => {
      const { table } = parseDataset(datasets, args.dataset, args.delimiter);
      return { dataset: args.dataset, ...table };
    }
  });

  specs.push({
    name: 'dataset_profile',
    description: '生成数据集画像：行列数、列类型、缺失计数与来源信息（确定性）',
    inputSchema: {
      type: 'object',
      properties: { dataset: { type: 'string' } },
      required: ['dataset'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: {
        datasetId: { type: 'string' },
        name: { type: 'string' },
        rowCount: { type: 'integer' },
        columnCount: { type: 'integer' },
        missingTotal: { type: 'integer' },
        missingStrategy: { type: 'string' },
        columns: { type: 'array', items: { type: 'object' } },
        provenance: { type: 'object' }
      },
      required: ['datasetId', 'name', 'rowCount', 'columnCount', 'missingTotal', 'missingStrategy', 'columns', 'provenance'],
      additionalProperties: false
    },
    allowedRoles: ['analyst'],
    deterministic: true,
    handler: (args) => {
      const { ds, table } = parseDataset(datasets, args.dataset);
      return profileTable(table, ds, args.dataset);
    }
  });

  specs.push({
    name: 'compute_stats',
    description: '计算描述统计、Pearson 相关（含 n/缺失说明）与分组均值（确定性，相关不代表因果）',
    inputSchema: {
      type: 'object',
      properties: {
        dataset: { type: 'string' },
        target: { type: 'string' },
        features: { type: 'array', items: { type: 'string' } },
        groupVariables: { type: 'array', items: { type: 'string' } }
      },
      required: ['dataset', 'target'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: {
        datasetId: { type: 'string' },
        n: { type: 'integer' },
        target: { type: 'string' },
        missingStrategy: { type: 'string' },
        missingNote: { type: 'string' },
        causalInference: { type: 'boolean' },
        summary: { type: 'object' },
        correlations: { type: 'object' },
        groupComparisons: { type: 'object' }
      },
      required: ['n', 'target', 'missingStrategy', 'missingNote', 'causalInference', 'summary', 'correlations', 'groupComparisons'],
      additionalProperties: true
    },
    allowedRoles: ['analyst'],
    deterministic: true,
    handler: (args) => {
      const { ds, table } = parseDataset(datasets, args.dataset);
      const result = analyzeTable(table.rows, {
        target: args.target,
        numericFeatures: args.features ?? [],
        groupVariables: args.groupVariables ?? []
      });
      return { datasetId: ds.id ?? args.dataset, ...result };
    }
  });

  specs.push({
    name: 'verify_claims',
    description: '对 claims 台账执行确定性校验（引用/数字/类别/统计字段）',
    inputSchema: {
      type: 'object',
      properties: {
        claimLedgerId: { type: 'string' },
        draftId: { type: 'string' }
      },
      required: ['claimLedgerId'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['pass', 'fail', 'unknown'] },
        failures: { type: 'array', items: { type: 'object' } },
        checks: { type: 'array', items: { type: 'object' } },
        checkedClaims: { type: 'integer' }
      },
      required: ['status', 'failures', 'checks', 'checkedClaims'],
      additionalProperties: false
    },
    allowedRoles: ['reviewer'],
    deterministic: true,
    handler: (args) => {
      const ledger = workspace.get(args.claimLedgerId);
      if (!ledger || ledger.type !== 'claim_ledger') {
        throw new Error(`claim_ledger 产物不存在：${args.claimLedgerId}`);
      }
      if (args.draftId !== undefined) {
        const draft = workspace.get(args.draftId);
        if (!draft || draft.type !== 'draft') throw new Error(`draft 产物不存在：${args.draftId}`);
      }
      const claims = ledger.payload?.claims;
      if (!Array.isArray(claims)) throw new Error(`claim_ledger ${args.claimLedgerId} 缺少 claims 数组`);
      return verifyClaims({
        claims,
        evidenceCards: getEvidenceCards(),
        artifacts: workspace.list()
      });
    }
  });

  specs.push({
    name: 'write_artifact',
    description: '通过不可变 Workspace 写入产物（新版本生成新 id；producedBy/类型受角色约束）',
    inputSchema: {
      type: 'object',
      properties: {
        logicalKey: { type: 'string' },
        type: { type: 'string', enum: [...ARTIFACT_TYPES] },
        producedBy: { type: 'string' },
        sourceIds: { type: 'array', items: { type: 'string' } },
        payload: { type: 'object' }
      },
      required: ['logicalKey', 'type', 'producedBy', 'sourceIds', 'payload'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        logicalKey: { type: 'string' },
        type: { type: 'string' },
        version: { type: 'integer' },
        producedBy: { type: 'string' },
        toolIds: { type: 'array', items: { type: 'string' } },
        sourceIds: { type: 'array', items: { type: 'string' } },
        payload: { type: 'object' },
        hash: { type: 'string' },
        createdAt: { type: 'string' },
        supersedes: { type: 'string' }
      },
      required: ['id', 'logicalKey', 'type', 'version', 'producedBy', 'toolIds', 'sourceIds', 'payload', 'hash'],
      additionalProperties: false
    },
    allowedRoles: allRoles,
    deterministic: true,
    preTool: (call) => {
      const { roleId, args } = call;
      if (args.producedBy !== roleId) {
        return { ok: false, reason: `producedBy 必须等于调用角色 ${roleId}，不得伪造` };
      }
      const allowed = ROLE_ARTIFACT_TYPES[roleId] ?? [];
      if (!allowed.includes(args.type)) {
        return { ok: false, reason: `角色 ${roleId} 不允许写产物类型 ${args.type}` };
      }
      if (args.type === 'draft' && roleId !== 'synthesizer') {
        return { ok: false, reason: 'draft 只允许 synthesizer 写入' };
      }
      return { ok: true };
    },
    handler: (args) => {
      const artifact = workspace.writeArtifact({
        logicalKey: args.logicalKey,
        type: args.type,
        producedBy: args.producedBy,
        toolIds: ['write_artifact'],
        sourceIds: args.sourceIds,
        payload: args.payload
      });
      // 工具输出不包含 createdAt：使 tool_called 的 outputHash 不随注入时钟变化，保证回放事件一致
      const { createdAt, ...stable } = artifact;
      return stable;
    }
  });

  return { roles, specs };
}
