'use strict';
// T-29A 云端 P1 文档契约测试：架构/接口/评测文档必须覆盖关键端点、表、降级与安全语义；
// 文档只是设计与契约，不代表真实外网/模型/部署已执行。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('T-29A：docs/cloud-p1 三份文档存在且覆盖关键架构/契约/评测内容', () => {
  const arch = read('docs/cloud-p1/architecture.md');
  const contracts = read('docs/cloud-p1/contracts.md');
  const evalDoc = read('docs/cloud-p1/eval.md');

  for (const needle of [
    'Nginx', 'Node', 'SQLite', 'WAL', 'systemd', '备份', '回滚', '健康检查',
    'http/', 'adapters/', 'store.js', 'jobs/', 'metrics', '降级路径',
    '699,675', '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba'
  ]) assert.ok(arch.includes(needle), `architecture.md 缺少：${needle}`);

  for (const needle of [
    'POST /api/runs', 'GET /api/runs/:id', 'GET /api/runs/:id/events', 'POST /api/runs/:id/decisions',
    'POST /api/runs/:id/export', 'GET /api/healthz', 'GET /api/metrics',
    'rate_limits', 'retrieval_cache', 'llm_cache', 'runs', 'events', 'artifacts', 'checkpoints',
    'evidence_cards', 'findings', 'decisions', 'llm_calls', 'usage',
    'NO_LLM_KEY', 'LLM_BUDGET_EXCEEDED', 'RETRIEVAL_PARTIAL', 'RETRIEVAL_EMPTY', 'OFFLINE_DEMO_FALLBACK',
    'INSUFFICIENT_EVIDENCE', 'RATE_LIMITED', 'BUDGET_EXCEEDED', 'CROSS_ORIGIN_FORBIDDEN',
    'override', 'overridden', 'open blocker', 'append-only', '不可变', 'connect-src', 'SSRF',
    'untrusted', 'textContent', '真实 E2E 未跑'
  ]) assert.ok(contracts.includes(needle), `contracts.md 缺少：${needle}`);

  const questionRows = evalDoc.split('\n').filter((line) => /^\|\s*E\d+\s*\|/.test(line));
  assert.ok(questionRows.length >= 5, `eval.md 至少 5 个公开可核验问题，实际 ${questionRows.length}`);
  for (const needle of [
    '2026-12-20', '2026-12-16', '10.24432/C5TG7T', '2409.13740', '2402.14207', '2502.18864',
    '证据门控', '反幻觉', '降级', '并发', '安全', '离线矩阵', '未跑'
  ]) assert.ok(evalDoc.includes(needle), `eval.md 缺少：${needle}`);
});

test('T-29A：文档不写入真实密钥/令牌/手机号等隐私材料', () => {
  const files = ['docs/cloud-p1/architecture.md', 'docs/cloud-p1/contracts.md', 'docs/cloud-p1/eval.md'];
  for (const rel of files) {
    const text = read(rel);
    assert.equal(/(?:secret[_-]?key|access[_-]?token|api[_-]?key|password)\s*[:=]\s*\S+/i.test(text), false, `${rel} 疑似密钥赋值`);
    assert.equal(/Bearer\s+[A-Za-z0-9._-]{20,}/.test(text), false, `${rel} 疑似 Bearer 令牌`);
    assert.equal(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text), false, `${rel} 疑似私钥`);
    assert.equal(/\bsk-[A-Za-z0-9_-]{16,}/.test(text), false, `${rel} 不得包含模型密钥样式串`);
  }
});
