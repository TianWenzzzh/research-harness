'use strict';
// T-99.3 W2 契约测试（先写失败测试）：四页签/子视图/核验筛选统一词表 + 导出预览 dry-run 契约与 UI 语言。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateExportBody } = require('../../server/http/validate.js');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('W2-02 契约：validateExportBody 仅允许 preview:true（其余仍 400）', () => {
  assert.deepEqual(validateExportBody({}), { preview: false });
  assert.deepEqual(validateExportBody({ preview: true }), { preview: true });
  for (const bad of [{ preview: false }, { preview: 'true' }, { preview: 1 }, { preview: true, x: 1 }, { x: 1 }]) {
    assert.throws(() => validateExportBody(bad), (err) => err && err.status === 400 && err.code === 'VALIDATION_ERROR', JSON.stringify(bad));
  }
  const contracts = read('docs/cloud-p1/contracts.md');
  for (const needle of ['preview', '只读', '不写文件', '不更新 run.export', '不追加', 'research-dossier.md']) {
    assert.ok(contracts.includes(needle), `contracts.md 缺少预览 dry-run 契约：${needle}`);
  }
});

test('W2-01 静态契约：云端四页签同序、证据/主张子视图、核验筛选与统一词表', () => {
  const tpl = read('web/template.html');
  const app = read('web/app.js');
  const order = [...tpl.matchAll(/data-wb-tab="(artifacts|evidence|gate|trace)"/g)].map((m) => m[1]);
  assert.deepEqual(order, ['artifacts', 'evidence', 'gate', 'trace'], '云端工作台页签顺序应为 产物/证据与主张/审稿闸门/运行轨迹');
  for (const label of ['产物', '证据与主张', '审稿闸门', '运行轨迹']) assert.ok(tpl.includes(label), `缺少页签文案：${label}`);
  assert.ok(tpl.includes('id="wbTabGate"') && tpl.includes('id="wbPaneGate"'), '缺少审稿闸门页签/面板');
  assert.ok(tpl.includes('id="evSubTabs"') && tpl.includes('data-evidence-sub="claims"') && tpl.includes('data-evidence-sub="evidences"'));
  assert.ok(tpl.includes('id="claimVerifyFilter"') && tpl.includes('id="claimFilterCount"') && tpl.includes('id="wbClaimList"'));
  for (const label of ['全部', '已确认', '证据较弱', '需补证据', '不支持', '矛盾', '未核验']) assert.ok(app.includes(`'${label}'`) || tpl.includes(label), `缺少统一核验词：${label}`);
  for (const rawEnum of ["'supported'", "'contradicted'", "'needs_evidence'"]) assert.ok(app.includes(rawEnum), `云端应保留内部枚举用于逻辑：${rawEnum}`);
  assert.ok(app.includes('VERIFY_LABEL') && app.includes("supported: '已确认'") && app.includes("weak: '证据较弱'") && app.includes("needs_evidence: '需补证据'") && app.includes("unsupported: '不支持'") && app.includes("contradicted: '矛盾'") && app.includes("not_checked: '未核验'"));
  assert.ok(app.includes('claimVerifyFilter') && app.includes('claimFilterReset') && app.includes('wbGateList') && app.includes('renderWbGate'));
  assert.ok(app.includes('data-wb-goto-decision') && app.includes('data-wb-jump-finding'));
  assert.equal(/localStorage\.setItem|sessionStorage\.setItem/.test(app), false, '筛选/页签只存内存，不写 storage');
});

test('W2-01 静态契约：离线 harness 统一核验词表与主张筛选（不改共享 app.js）', () => {
  const hjs = read('src/ui/harness.js');
  for (const oldWord of ["'有依据'", "'无依据'", "'与证据矛盾'"]) {
    assert.equal(hjs.includes(oldWord), false, `离线 harness 仍残留旧词表：${oldWord}`);
  }
  for (const label of ['已确认', '证据较弱', '需补证据', '不支持', '矛盾', '未核验']) assert.ok(hjs.includes(`'${label}'`), `离线 harness 缺少统一核验词：${label}`);
  assert.ok(hjs.includes('claimVerifyFilter') && hjs.includes('claimFilterCount') && hjs.includes('data-claim-reset'));
  assert.equal(/localStorage\.setItem|sessionStorage\.setItem/.test(hjs), false, '离线筛选只存内存，不写 storage');
});

test('W2-02 静态契约：云端确认弹窗只读预览/哈希与离线同语言同哈希口径', () => {
  const tpl = read('web/template.html');
  const app = read('web/app.js');
  const hjs = read('src/ui/harness.js');
  assert.ok(tpl.includes('id="btnExportPreview"') && tpl.includes('预览研究档案（只读）'), '云端确认弹窗缺少只读预览按钮');
  assert.ok(tpl.includes('id="exportPreviewHashes"') && tpl.includes('id="exportPreviewError"') && tpl.includes('id="exportPreviewState"'));
  assert.ok(app.includes('/export') && app.includes('preview: true') && app.includes('正在生成只读预览') && app.includes('重试预览'), '云端缺 preview dry-run 调用/加载/失败重试');
  assert.ok(app.includes('SHA-256 ') && app.includes('复制哈希'), '哈希展示/复制口径缺失');
  assert.ok(app.includes('200,000') && app.includes('preview') === true);
  assert.ok(hjs.includes('预览研究档案（只读）') && hjs.includes('收起研究档案预览'), '离线预览按钮语言未与云端统一');
  assert.ok(hjs.includes('SHA-256 '), '离线哈希格式不是 SHA-256 <64位>');
});
