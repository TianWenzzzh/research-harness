# T-66 · Harness wave-24：命令面板标签优先排序 + 提示命中高亮

> 前置：T-65 已合并 main `6c02742` 并部署。本轮复查 1440 闸门态命令面板：输入「闸门」时排序与命中反馈不符合直觉。

## 1. 评审发现

- 闸门态打开命令面板（⌘K）输入「闸门」，结果顺序为 **① 切换工作台（默认选中）② 处理人工闸门**：
  - 「切换工作台」只因 hint「产物 / 证据与主张 / 审稿闸门 / 运行轨迹」含「闸门」而排在前面；
  - 真正 label 命中的「处理人工闸门」排在第二且不默认选中，用户回车会误触发「切换工作台」；
  - 且 hint 中的命中词没有高亮（只有 label 高亮），第二项看起来像"莫名其妙匹配"。
- 根因：`src/ui/harness.js` 的 `filtered()` 只做 `label + hint + keys` 的 `indexOf` 过滤并保持 `COMMANDS` 原顺序；`makeLabel()` 只作用于 label。

## 2. 改动（`src/ui/harness.js`）

```js
function rankOf(cmd, q) {
  if (String(cmd.label || '').toLowerCase().indexOf(q) >= 0) return 0;
  if (String(cmd.keys || '').toLowerCase().indexOf(q) >= 0) return 1;
  return 2;
}
function filtered(query) {
  var q = String(query || '').trim().toLowerCase();
  if (!q) return COMMANDS.slice();
  var scored = [];
  COMMANDS.forEach(function (cmd, i) {
    if ((cmd.label + ' ' + cmd.hint + ' ' + cmd.keys).toLowerCase().indexOf(q) < 0) return;
    scored.push({ cmd: cmd, rank: rankOf(cmd, q), i: i });
  });
  scored.sort(function (a, b) { return a.rank - b.rank || a.i - b.i; });
  return scored.map(function (x) { return x.cmd; });
}
```

- `makeLabel(text, q, cls)` 增加自定义类名参数；渲染时 `hint = makeLabel(cmd.hint, rawQ, 'hp-item-hint')`，hint 内命中同样包 `<mark class="hp-hit">`。
- 无查询词时 `COMMANDS.slice()` 保持原顺序与分组；有查询词时不渲染分组标题（原逻辑不变）。

### `tests/redteam/harness-ui-selftest.mjs`

- `metrics.gateCmd` 增加 `hitsGate`（命中高亮总数）与 `hintHit`（hint 内高亮文本）；
- `1440-gate-palette-command` 增加断言：`filtered[0]` 必须包含「处理人工闸门」、`hitsGate >= 2`、`hintHit` 含「闸门」。共 98 项（数量不变）。

## 3. 验证

- 实测（修复后，1440 闸门态，查询「闸门」）：items = `[处理人工闸门(active), 切换工作台]`，`hits 2`，截图 `ao-palette-gate-1440.png`：第一项 label「闸门」高亮并默认选中，第二项 hint「审稿**闸门**」高亮。
- 无查询词：12 条命令、4 个分组（运行 / 工作区 / 演示辅助 / 导航）顺序不变；查询「聚焦」仍唯一命中「聚焦研究问题输入框」并 Enter 聚焦 `#questionInput`。
- `harness-ui-selftest` → **98/98**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **788,086 B / `b1431651…6c87`**；落地页 **39,089 B / `60bc2815…eba8`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 仅改命令面板过滤/排序/高亮，不新增命令、不改 `COMMANDS` 顺序与 selector。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
