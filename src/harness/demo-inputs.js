// Node-only 内置演示输入加载器：读取并复核 UCI student-mat 数据来源清单/哈希，并消费 T-08 证据卡文件（若存在）。
// 不写入 public-samples/evidence-cards.source.json 或 src/data/evidence/cards.json（由 T-08 负责落盘）。
// 无 cards.json 时使用已校验数据来源清单派生的真实公开来源说明卡，不编造文献/作者/结果。

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { normalizeEvidenceCollection } from './evidence.js';
import { parseCsv } from './csv.js';

export const BUILT_IN_MANIFEST_REL = 'public-samples/uci-student-performance.source.json';
export const BUILT_IN_DATASET_REL = 'src/data/uci-student-performance/student-mat.csv';
export const EVIDENCE_CARDS_REL = 'src/data/evidence/cards.json';

export class DemoInputError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'DemoInputError';
    this.code = code;
    this.details = details;
  }
}

export function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function buildMission({ evidenceSource, cardsPath, rowCount }) {
  return {
    id: 'mission-demo-math-factors',
    title: '影响高中生数学成绩的关键因素（Study Agent 内置演示任务）',
    question: '在葡萄牙两所中学的数学课程学生数据中，哪些因素与最终数学成绩（G3）存在关联？',
    scope: [
      `使用已校验的 UCI Student Performance 数学课程数据（student-mat.csv，N=${rowCount}）做确定性描述统计、Pearson 相关与分组均值比较`,
      '证据卡按真实公开/演示语料等类别标注；草稿每条事实与数字主张可追溯到证据卡或分析产物',
      '审稿后必须经过 REVIEW 与 FINALIZE 之间的人工闸门决定，再生成研究档案与可回放 RunBundle'
    ],
    nonGoals: [
      '不做因果推断，不把观察性相关写成因果',
      '不做个体预测、身份识别或再识别',
      '不把演示语料当作真实公开文献；不联网、不调用模型'
    ],
    deliverable: '研究备忘（问题与范围、证据链、研究设计、数据画像与分析、初稿、审稿发现、人工决定、已知局限）与 run-bundle.json / research-dossier.md',
    inputs: {
      datasets: ['ds-uci-student-mat'],
      notes: [
        evidenceSource === 'cards.json'
          ? `证据卡来源：${cardsPath}`
          : '证据卡来源：已校验数据来源清单派生的真实公开数据说明卡（T-08 cards.json 尚未落盘）'
      ],
      constraints: [
        '零外部依赖、零网络、零模型 Key；内置演示确定性可回放',
        '相关不等于因果；所有统计量报告 n 与缺失值处理说明'
      ]
    },
    mode: 'demo',
    status: 'ready'
  };
}

/**
 * 加载内置演示输入。
 * @param {{root: string, evidenceCards?: object[]}} options
 */
export function loadBuiltInDemoInputs({ root, evidenceCards: evidenceCardsOverride } = {}) {
  if (typeof root !== 'string' || root.trim() === '') {
    throw new DemoInputError('INVALID_ROOT', '需要仓库根目录 root');
  }
  const manifestAbs = join(root, BUILT_IN_MANIFEST_REL);
  if (!existsSync(manifestAbs)) {
    throw new DemoInputError('MANIFEST_MISSING', `缺少数据来源清单：${BUILT_IN_MANIFEST_REL}`);
  }
  const manifestBuf = readFileSync(manifestAbs);
  const manifestSha256 = sha256Hex(manifestBuf);
  let manifest;
  try {
    manifest = JSON.parse(manifestBuf.toString('utf8'));
  } catch (err) {
    throw new DemoInputError('MANIFEST_INVALID', `来源清单 JSON 解析失败：${err.message}`);
  }
  if (manifest.category !== 'real_public') {
    throw new DemoInputError('MANIFEST_INVALID', '内置演示数据来源必须为 real_public');
  }
  if (manifest.license?.redistributionAllowed !== true) {
    throw new DemoInputError('LICENSE_RESTRICTED', '许可证不允许再分发，不能内置演示数据副本');
  }
  const fileMeta = (manifest.files ?? []).find((f) => f.member === 'student-mat.csv' || f.path === BUILT_IN_DATASET_REL);
  if (!fileMeta) throw new DemoInputError('DATASET_META_MISSING', '来源清单缺少 student-mat.csv 条目');
  const datasetAbs = join(root, BUILT_IN_DATASET_REL);
  if (!existsSync(datasetAbs)) {
    throw new DemoInputError('DATASET_MISSING', `缺少数据副本：${BUILT_IN_DATASET_REL}`);
  }
  const datasetBuf = readFileSync(datasetAbs);
  if (datasetBuf.length !== fileMeta.bytes) {
    throw new DemoInputError('DATASET_BYTES_MISMATCH', `数据字节不一致：清单 ${fileMeta.bytes}，实际 ${datasetBuf.length}`);
  }
  const datasetSha256 = sha256Hex(datasetBuf);
  if (datasetSha256 !== fileMeta.sha256) {
    throw new DemoInputError('DATASET_HASH_MISMATCH', `数据 SHA-256 不一致：清单 ${fileMeta.sha256}，实际 ${datasetSha256}`);
  }
  const csvText = datasetBuf.toString('utf8');
  let parsed;
  try {
    parsed = parseCsv(csvText, { delimiter: fileMeta.delimiter || ';' });
  } catch (err) {
    throw new DemoInputError('DATASET_PARSE_FAILED', `数据 CSV 解析失败：${err.message}`);
  }
  if (typeof fileMeta.rows === 'number' && parsed.rowCount !== fileMeta.rows) {
    throw new DemoInputError('DATASET_ROWS_MISMATCH', `数据行数不一致：清单 ${fileMeta.rows}，实际 ${parsed.rowCount}`);
  }
  if (typeof fileMeta.columns === 'number' && parsed.columnCount !== fileMeta.columns) {
    throw new DemoInputError('DATASET_COLUMNS_MISMATCH', `数据列数不一致：清单 ${fileMeta.columns}，实际 ${parsed.columnCount}`);
  }

  const inputHashes = {
    [BUILT_IN_MANIFEST_REL]: manifestSha256,
    [BUILT_IN_DATASET_REL]: datasetSha256
  };
  const provenance = {
    manifestPath: BUILT_IN_MANIFEST_REL,
    manifestSha256,
    datasetPath: BUILT_IN_DATASET_REL,
    datasetSha256,
    datasetBytes: datasetBuf.length,
    license: manifest.license.spdx,
    citation: manifest.citation,
    evidenceSource: 'manifest-fallback'
  };
  const extraLimitations = [];

  let evidenceCards;
  let evidenceSource;
  if (evidenceCardsOverride !== undefined) {
    evidenceCards = normalizeEvidenceCollection(evidenceCardsOverride);
    evidenceSource = 'override';
    provenance.evidenceSource = 'override';
  } else {
    const cardsAbs = join(root, EVIDENCE_CARDS_REL);
    if (existsSync(cardsAbs)) {
      const cardsBuf = readFileSync(cardsAbs);
      const cardsSha256 = sha256Hex(cardsBuf);
      let raw;
      try {
        raw = JSON.parse(cardsBuf.toString('utf8'));
      } catch (err) {
        throw new DemoInputError('CARDS_INVALID', `证据卡文件 JSON 解析失败：${err.message}`);
      }
      evidenceCards = normalizeEvidenceCollection(raw);
      evidenceSource = 'cards.json';
      inputHashes[EVIDENCE_CARDS_REL] = cardsSha256;
      provenance.evidenceSource = 'cards.json';
      provenance.evidenceCardsPath = EVIDENCE_CARDS_REL;
      provenance.evidenceCardsSha256 = cardsSha256;
    } else {
      const fallbackCard = {
        id: 'ev-uci-student-mat',
        title: 'Student Performance（UCI 数学课程数据）',
        authors: (manifest.authors ?? []).join(', '),
        year: String(manifest.year ?? ''),
        source: `${manifest.repository?.name ?? 'UCI Machine Learning Repository'}, Dataset ${manifest.repository?.datasetId ?? 320}, ${manifest.repository?.landingPage ?? ''}${manifest.repository?.doi ? `, DOI: ${manifest.repository.doi}` : ''}`,
        quote: manifest.license?.note ?? manifest.citation,
        category: 'real_public',
        relevance: 'high',
        limitations: (manifest.limitations ?? [])[0] ?? '观察性数据，不能推断因果。',
        retrievedAt: manifest.retrievedAt,
        sourceHash: `sha256:${datasetSha256}`
      };
      evidenceCards = normalizeEvidenceCollection([fallbackCard]);
      evidenceSource = 'manifest-fallback';
      provenance.evidenceSource = 'manifest-fallback';
      extraLimitations.push('当前仓库尚无 T-08 冻结证据卡文件（src/data/evidence/cards.json），演示证据集由已校验的数据来源清单（public-samples/uci-student-performance.source.json）自动派生；T-08 证据卡落盘后会自动消费。');
    }
  }

  if (evidenceCards.length === 0) {
    throw new DemoInputError('CARDS_EMPTY', '证据卡集合为空，演示任务缺少证据卡');
  }
  for (const card of evidenceCards) {
    if (card.sourceHash === undefined) {
      throw new DemoInputError('CARDS_UNVERIFIED', `证据卡 ${card.id} 缺少 sourceHash，无法作为已校验演示语料`);
    }
  }

  const dataset = {
    id: 'ds-uci-student-mat',
    name: 'uci-student-mat',
    csvText,
    delimiter: fileMeta.delimiter || ';',
    rowCountExpected: parsed.rowCount,
    columnCountExpected: parsed.columnCount,
    manifest,
    manifestPath: BUILT_IN_MANIFEST_REL,
    fileMeta,
    provenance: {
      manifestPath: BUILT_IN_MANIFEST_REL,
      manifestSha256,
      datasetPath: BUILT_IN_DATASET_REL,
      datasetSha256,
      sha256: datasetSha256,
      bytes: datasetBuf.length,
      datasetBytes: datasetBuf.length,
      license: manifest.license.spdx,
      citation: manifest.citation
    }
  };

  for (const lim of manifest.limitations ?? []) {
    if (typeof lim === 'string' && lim.trim() !== '') extraLimitations.push(lim);
  }

  return {
    mission: buildMission({ evidenceSource, cardsPath: EVIDENCE_CARDS_REL, rowCount: parsed.rowCount }),
    dataset,
    evidenceCards,
    evidenceSource,
    inputHashes,
    provenance,
    extraLimitations
  };
}
