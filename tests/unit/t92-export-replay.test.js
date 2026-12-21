// T-92 导出与回放契约静态断言：云端确认/预览/产物卡/回放 + 离线 Harness 层增强 + legacy 逐字节不变。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');

test('T-92 云端：导出确认 / 预览 / 产物卡完整哈希 / 只读回放与定位', () => {
  const tpl = read('web/template.html');
  const app = read('web/app.js');
  const css = read('web/styles.css');
  for (const id of ['exportConfirmModal', 'exportPreviewModal', 'exportError', 'exportSummaryBar', 'wbReplayBox', 'artifactsEmptyText', 'btnOpenReplay', 'exportPreviewText', 'exportConfirmGaps', 'btnExportConfirmOk', 'btnExportConfirmCancel']) {
    assert.ok(tpl.includes(`id="${id}"`), `云端模板缺少 #${id}`);
  }
  for (const text of ['确认导出研究档案', '导出会生成 3 个文件并保存到本次运行；未解决缺口与模型建议标注会随文件公开披露。', 'Markdown 原文预览（只读）', '查看回放记录', '重试导出', '正在导出并复核…']) {
    assert.ok(tpl.includes(text) || app.includes(text), `云端缺少契约文案/逻辑：${text}`);
  }
  assert.ok(app.includes("pre.textContent = chars > 200000 ? content.slice(0, 200000) : content"), 'Markdown 预览必须用 textContent 并 200k 截断');
  assert.ok(app.includes('文件较大（共 ') && app.includes('预览仅显示前 200,000 字符；完整内容请下载原文件。'), '大文件预览必须明示截断');
  assert.ok(app.includes("copyTextToClipboard") && app.includes('复制失败，请手动选择上方哈希复制'), '复制哈希必须有成功/失败回退');
  assert.ok(app.includes('回放记录（只读）') && app.includes('不会修改当前运行的证据、主张、决定或导出'), '回放块必须标只读');
  assert.ok(!/data-replay=["']/.test(tpl) && !/重新回放/.test(app), '云端不新增假重跑接口/按钮');
  assert.ok(css.includes('.export-file .ef-hash') && css.includes('word-break: break-all') && css.includes('#exportPreviewText'), '云端需完整哈希折行与预览样式');
});

test('T-92 离线 Harness：仅 harness 层增强，导出弹窗/回放/定位/320 与失败态齐全', () => {
  const hjs = read('src/ui/harness.js');
  const hcss = read('src/ui/harness.css');
  const legacyTpl = read('src/ui/template.html');
  for (const needle of ['sha256HexT92', 't92EnhanceExportModal', 'exportPreviewTruncNote', 'data-copy-hash', 'data-goto-wb-evidence', 'data-harness-locate', 'wbReplayBox', 'exportDownloadError', '下载失败：无法创建下载文件，请重试。', '导出失败：', '哈希暂不可用（不影响下载）', 'Markdown 原文预览：research-dossier.md（只读）']) {
    assert.ok(hjs.includes(needle), `离线 Harness 增强缺少：${needle}`);
  }
  assert.ok(hjs.includes('function t92EnhanceExportModal') && hjs.includes('window.Blob = function') && hjs.includes('URL.createObjectURL = function'), '离线需捕获与下载一致的精确导出字符串计算哈希');
  assert.ok(hcss.includes('#exportModal .modal-foot .btn{min-height:40px}') && hcss.includes('body.harness-wb-open .toast') && hcss.includes('top:10px;bottom:auto'), '离线需 320 触控高度与 Toast 避让');
  assert.ok(!legacyTpl.includes('data-copy-hash') && !legacyTpl.includes('exportScopeSummary') && !legacyTpl.includes('wbReplayBox'), 'legacy 模板不得新增 T-92 节点');
});

test('T-92 legacy 逐字节不变：release/study-agent.html 699,675 B / 39c4d3fc…13ba', () => {
  const buf = readFileSync(join(root, 'release/study-agent.html'));
  assert.equal(buf.length, 699675);
  assert.equal(createHash('sha256').update(buf).digest('hex'), '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba');
});
