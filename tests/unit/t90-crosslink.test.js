'use strict';
// T-90 纯函数契约：复制引用格式（含缺失字段/非法 URL 降级）与证据搜索匹配（含 DOI 值本身）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const src = fs.readFileSync(path.join(root, 'web/app.js'), 'utf8');

function extractFunction(name) {
  const sig = 'function ' + name + '(';
  const start = src.indexOf(sig);
  assert.ok(start >= 0, `web/app.js 缺少函数 ${name}`);
  const brace = src.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < src.length; i += 1) {
    const ch = src[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`函数 ${name} 未闭合`);
}

const names = ['safeHttpUrl', 'normCitationText', 'trimTerminalPunct', 'formatEvidenceCitation', 'matchEvidence'];
const api = vm.runInNewContext(
  names.map(extractFunction).join('\n') + '\n({ safeHttpUrl, normCitationText, trimTerminalPunct, formatEvidenceCitation, matchEvidence })',
  { URL }
);
const { formatEvidenceCitation, matchEvidence } = api;

test('T-90 复制引用纯文本格式：真实 fixture 逐字 + 缺失字段/非法 URL 降级', () => {
  assert.equal(
    formatEvidenceCitation({
      authors: 'Ada Lovelace', year: '2024',
      title: 'Study time and mathematics achievement: an observational analysis',
      venue: 'Journal of Learning Analytics', doi: '10.1234/ui.1001', url: 'https://example.org/ui/1001'
    }),
    'Ada Lovelace (2024). Study time and mathematics achievement: an observational analysis. Journal of Learning Analytics. DOI: 10.1234/ui.1001. URL: https://example.org/ui/1001.'
  );
  assert.equal(
    formatEvidenceCitation({
      authors: 'Marie Curie', year: '2020', title: 'Second record on student outcomes',
      venue: 'Research Methods Quarterly', doi: '10.1234/ui.2002', url: 'https://example.org/ui/cr2002'
    }),
    'Marie Curie (2020). Second record on student outcomes. Research Methods Quarterly. DOI: 10.1234/ui.2002. URL: https://example.org/ui/cr2002.'
  );
  const arxiv = formatEvidenceCitation({
    authors: 'FutureHouse Authors', year: '2024',
    title: 'Language agents achieve superhuman synthesis of scientific knowledge',
    venue: 'arXiv', doi: '', url: 'https://arxiv.org/abs/2409.13740'
  });
  assert.equal(arxiv, 'FutureHouse Authors (2024). Language agents achieve superhuman synthesis of scientific knowledge. arXiv. URL: https://arxiv.org/abs/2409.13740.');
  assert.equal(/DOI:/.test(arxiv), false, '无 DOI 不得生成 DOI 段');

  assert.equal(formatEvidenceCitation({ year: 2024, title: '标题', venue: '期刊', doi: '10.1234/x' }), '(2024). 标题. 期刊. DOI: 10.1234/x.');
  assert.equal(formatEvidenceCitation({ authors: 'Ada Lovelace', title: '标题', venue: '期刊' }), 'Ada Lovelace. 标题. 期刊.');
  assert.equal(formatEvidenceCitation({ authors: 'Ada Lovelace', year: 2024, title: '标题', venue: '期刊' }), 'Ada Lovelace (2024). 标题. 期刊.');
  assert.equal(formatEvidenceCitation({ authors: 'Ada Lovelace', year: 2024, title: '标题', venue: '期刊', url: 'javascript:alert(1)' }), 'Ada Lovelace (2024). 标题. 期刊.');
  assert.equal(formatEvidenceCitation({}), '未提供标题.');
  assert.equal(formatEvidenceCitation({ authors: 'Ada Lovelace.', title: '标题。', venue: '期刊.', year: 2024 }), 'Ada Lovelace (2024). 标题. 期刊.');
  const noPlaceholders = formatEvidenceCitation({ authors: '', year: '', title: '', venue: '', doi: '', url: '' });
  assert.equal(/未提供作者|未提供年份|未提供发表来源|未提供 DOI|未提供 URL|ev-|sha256/.test(noPlaceholders), false);
});

test('T-90 证据搜索匹配：真实字段 + DOI 值本身 + 类别/相关度过滤 + 不搜占位文案', () => {
  const cards = [
    {
      id: 'ev-openalex-5fe0482279', title: 'Study time and mathematics achievement: an observational analysis',
      authors: 'Ada Lovelace', year: '2024', venue: 'Journal of Learning Analytics', doi: '10.1234/ui.1001',
      url: 'https://example.org/ui/1001', abstract: 'This study examines observational data.', limitations: null,
      category: 'real_public', relevance: 'medium'
    },
    {
      id: 'ev-crossref-f4fa506ffc', title: 'Second record on student outcomes', authors: 'Marie Curie',
      year: '2020', venue: 'Research Methods Quarterly', doi: '10.1234/ui.2002', url: 'https://example.org/ui/cr2002',
      abstract: 'Second record abstract.', limitations: null, category: 'real_public', relevance: 'medium'
    },
    {
      id: 'ev-arxiv-44a470c777', title: 'Language agents achieve superhuman synthesis of scientific knowledge',
      authors: 'FutureHouse Authors', year: '2024', venue: 'arXiv', doi: '', url: 'https://arxiv.org/abs/2409.13740',
      abstract: 'PaperQA2 uses tools and evidence gathering.', limitations: null, category: 'real_public', relevance: 'medium'
    }
  ];
  const match = (q, category = 'all', relevance = 'all') => cards
    .filter((card) => matchEvidence(card, { q, category, relevance }))
    .map((card) => card.id);

  assert.deepEqual(match('curie'), ['ev-crossref-f4fa506ffc']);
  assert.deepEqual(match('doi'), ['ev-openalex-5fe0482279', 'ev-crossref-f4fa506ffc']);
  assert.deepEqual(match('10.1234/ui.2002'), ['ev-crossref-f4fa506ffc']);
  assert.deepEqual(match('10.1234/ui.2001'), []);
  assert.deepEqual(match('未提供'), [], '不得匹配占位文案');
  assert.deepEqual(match('study', 'real_public', 'medium'), ['ev-openalex-5fe0482279']);
  assert.deepEqual(match('study', 'demo_corpus'), []);
  assert.deepEqual(match('', 'all', 'high'), []);
  assert.deepEqual(match('', 'all', 'medium'), ['ev-openalex-5fe0482279', 'ev-crossref-f4fa506ffc', 'ev-arxiv-44a470c777']);
  assert.deepEqual(match('  MARIE   curie  '), ['ev-crossref-f4fa506ffc']);
  assert.deepEqual(match('ev-crossref'), [], '不搜索内部 id');
});
