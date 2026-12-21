import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const read = (p) => readFileSync(join(root, p), 'utf8');

test('T-99.4 W2-03 云离线链路契约：返回栈/导出与回放直达/真实 id 门槛', () => {
  const app = read('web/app.js');
  const tpl = read('web/template.html');
  assert.match(app, /wbBackStack/, '云端需内存返回栈');
  assert.match(app, /返回上一步/, '多步返回条需显示返回上一步');
  assert.match(app, /data-chain-export/, '发现/决定需有查看导出链路');
  assert.match(app, /data-chain-replay/, '发现/决定需有查看回放链路');
  assert.match(app, /chainExportState/, '导出链路需真实状态判定');
  assert.match(app, /运行尚未完成|仍有待处理阻断/, '未导出时需有真实禁用原因');
  assert.match(app, /data-chain-gap-claim/, '缺口仅对真实关联主张提供跳转');
  assert.match(app, /function jumpToExport|function chainJumpExport/, '需实现导出跳转');
  assert.match(app, /function jumpToReplay|function chainJumpReplay/, '需实现回放跳转');
  const backIdx = tpl.indexOf('id="wbCrosslinkBack"');
  const evIdx = tpl.indexOf('id="wbPaneEvidence"');
  assert.ok(backIdx > 0 && evIdx > 0 && backIdx < evIdx, '返回条应位于工作台面板顶部，非仅证据页内');
  // 返回栈最多 8 跳；不得写 storage/URL
  assert.match(app, /wbBackStack\.length\s*>\s*8|length\s*>\s*8/, '返回栈需限制最多 8 跳');
  assert.doesNotMatch(app.match(/function wbChainPush[\s\S]{0,600}/)?.[0] || '', /localStorage|sessionStorage|history\.pushState|location\.hash/);
});

test('T-99.4 W2-04 云端回放定位契约：真实事件时间线、[ ] 键与多目标定位', () => {
  const app = read('web/app.js');
  const tpl = read('web/template.html');
  assert.match(app, /wbReplayTimeline/, '回放详情需渲染真实事件时间线');
  assert.match(app, /data-replay-seq/, '时间线条目需带真实事件序号');
  assert.match(app, /revealReplayTarget|replayCycle|replayTargets/, '需支持回放多目标上/下一个');
  assert.match(app, /k\s*!==\s*'\['\s*&&\s*k\s*!==\s*'\]'|ev\.key\s*!==\s*'\['\s*&&\s*ev\.key\s*!==\s*'\]'/, '需支持 [ / ] 键位');
  assert.match(app, /尚无运行事件|时间线不可用|未发现差异/, '无事件/无差异需真实空态');
  assert.ok(tpl.includes("id=\"exportConfirmGaps\""), '导出确认缺口语义保持');
  // 回放只读、不写 storage
  const replayFn = app.match(/function renderWbReplayBox[\s\S]{0,5000}/)?.[0] || '';
  assert.doesNotMatch(replayFn, /localStorage|sessionStorage/, '回放面板不得写 storage');
});

test('T-99.4 离线增强契约：回放时间线与 [ ] 键、链路返回栈', () => {
  const harness = read('src/ui/harness.js');
  assert.match(harness, /wbReplayTimeline/, '离线回放详情需真实事件时间线');
  assert.match(harness, /data-replay-seq/, '离线时间线需真实事件序号');
  assert.match(harness, /k\s*!==\s*'\['\s*&&\s*k\s*!==\s*'\]'|ev\.key\s*!==\s*'\['\s*&&\s*ev\.key\s*!==\s*'\]'/, '离线需支持 [ / ] 回放定位');
  assert.match(harness, /t994/, '离线增强层需命名可测');
  assert.doesNotMatch(harness.match(/function t994Boot[\s\S]{0,2500}/)?.[0] || '', /localStorage|sessionStorage/);
});

test('T-99.4 构建压缩确定性：保守空白压缩保留行内文案与确定性', async () => {
  const build = read('scripts/build_cloud.mjs');
  assert.match(build, /compactInlineScript/, '需保守压缩内联脚本');
  assert.match(build, /不改变行内空格/, '压缩不得改写行内空格/字符串（静态契约依赖）');
  assert.match(build, /\[;\{\},:\]\$/, '仅安全标点后折叠换行');
});
