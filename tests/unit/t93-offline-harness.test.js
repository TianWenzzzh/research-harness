// T-93 离线 Harness 深度打磨契约静态断言：调宽/覆盖式/页签/抽屉隔离/闸门容器顺序/证据筛选与复制引用/空态与 legacy 不变。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');

test('T-93 离线 Harness：覆盖式工作台 / 调宽有效最大 / 抽屉隔离 / 页签默认 evidence', () => {
  const hjs = read('src/ui/harness.js');
  const hcss = read('src/ui/harness.css');
  const tpl = read('src/ui/harness-template.html');
  assert.ok(tpl.includes('id="wbResizer"') && tpl.includes('role="separator"') && tpl.includes('aria-valuemin="300"') && tpl.includes('aria-valuemax="560"') && tpl.includes('aria-valuenow="348"') && tpl.includes('aria-valuetext="348 像素"'), '模板需保留调宽手柄语义');
  for (const needle of ['initT93OfflineHarness', 'T93_WB_MIN', 'T93_WB_MAX', 'T93_WB_DEFAULT', 't93EffectiveMaxWidth', 't93ApplyWidth', 't93SyncOpenState', 't93TrapTab', 't93ReorderGateColumns', 't93EnhanceEvidence', 't93CopyCitation', 'aria-valuemax', 'pendingDefaultTab', 'harness-t93-overlay-open', 'inert']) {
    assert.ok(hjs.includes(needle), `T-93 离线实现缺少：${needle}`);
  }
  for (const needle of ['@media (min-width:1024px) and (max-width:1199px)', 'width:min(360px,92vw)', '@container center (min-width:940px)', '@container center (min-width:736px) and (max-width:939px)', '@container center (max-width:735px)', '.ev-tools', '.is-crosslink-target', '.crosslink-flag', '.wb-empty']) {
    assert.ok(hcss.includes(needle), `T-93 离线样式缺少：${needle}`);
  }
});

test('T-93 离线 Harness：证据筛选/复制引用/跳转/空态与云端同名同语言', () => {
  const hjs = read('src/ui/harness.js');
  for (const text of [
    '搜索证据卡', '清空', '重置筛选', '显示 ', ' 张', '全部类别', '全部相关度',
    '没有匹配的证据卡', '试试更短的关键词，或重置类别/相关度筛选。',
    '复制引用', '已复制', '复制失败', '已复制引用（纯文本）', '纯文本引用（手动复制）',
    '关联主张', '未被主张引用', '查看证据', '返回主张', '已定位',
    '尚无证据卡', '运行并完成检索后，证据卡会逐字段显示在这里；缺失字段写「未提供」，不编造。',
    '尚无运行事件', '运行开始后，事件会按 seq 追加显示在这里。'
  ]) {
    assert.ok(hjs.includes(text), `T-93 离线文案/功能缺少：${text}`);
  }
});

test('T-93 legacy 逐字节不变：release/study-agent.html 699,675 B / 39c4d3fc…13ba', () => {
  const buf = readFileSync(join(root, 'release/study-agent.html'));
  assert.equal(buf.length, 699675);
  assert.equal(createHash('sha256').update(buf).digest('hex'), '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba');
});
