# T-72 · Harness wave-28：超宽屏闸门板与阻断摘要限宽（保持 1440 三栏阅读尺度）

> 前置：T-71 已合并 main `c6cf951` 并部署。本轮首次在 1920×1080 与 2560×1440 下做真实 Chrome 截图评审（此前只覆盖到 1440×900）。

## 1. 评审发现

- `styles.css` 在 ≥1024px 把 `#gateCard` 与 `#blockerSummary` 设为 `max-width:none`（全宽），1440 下两者为 1140px、三栏各 349px 刚好；但超宽屏没有任何上限：
  - **1920×1080**（最常见的桌面分辨率）：闸门板宽 1554px（三栏各 509px）、阻断摘要宽 1620px；
  - **2560×1440**：闸门板宽 2194px（三栏各 722px）、阻断摘要宽 2260px。
- 后果：
  1. 阻断摘要每行左侧是主张文本、右侧「去处理 →」被推到 1500–2100px 之外，视线横跨整屏；
  2. 三栏被拉成大片空白（审稿/决定卡文字只占一两行，卡片却 500–720px 宽），中文行长 55 字以上，远超舒适阅读尺度；
  3. 与同列 820px 居中的欢迎卡 / 消息卡 / 812px composer 失衡。
- 对照：欢迎卡（820）、消息卡（788）、composer（812）在所有宽度下都保持居中定宽，只有闸门板与摘要随视口无限拉伸。

## 2. 改动（`src/ui/harness.css` 末尾追加）

```css
@media (min-width:1024px){
  .stream-inner > #gateCard,
  .stream-inner > #blockerSummary{max-width:1140px;margin-left:auto;margin-right:auto}
}
```

- 1140px 即 1440 视口下两者的自然宽度（center 1196 − stream-inner 左右 28px），因此 **1440 及以下完全不变**；仅当视口 >1440 时生效，把闸门板与阻断摘要钳在 1440 的三栏比例并居中。
- 覆盖 T-51 的 `#blockerSummary{max-width:none}`（同媒体查询、同选择器，后写生效）；`#gateCard` 原为 `max-width:none`（styles.css），同样被覆盖。
- 粘性摘要仍与闸门板同宽（摘要 1140 ≥ 闸门板 1074），吸顶时继续整块覆盖闸门板（T-51 口径）。
- 仅 CSS，不改 DOM / JS / 文案 / 语义。

### `tests/redteam/harness-ui-selftest.mjs`

- 新增 1920×1080 视口（`flow: true`，走完整演示到闸门态）。
- 新增 `1920-gate-measure-capped`：三栏可见、摘要宽 1136–1142、闸门板宽 1066–1082、三栏各 330–370、`overflowDoc <= 0`。共 **110 项**。

## 3. 验证

- 实测（修复后）：
  - 1920×1080：闸门板 1074（x 561）、三栏 349/349/349、摘要 1140（x 512，居中）、`overflowDoc 0`、`sumSH 140 / sumCH 140`；与 1440 完全一致（1440：板 1074 x 321、栏 349、摘要 1140 x 272）。
  - 2560×1440：闸门板 1074（x 881）、三栏 349/349/349、摘要 1140（x 832，居中）。
  - 粘性吸顶（1920/2560，`stream.scrollTop = 700`）：摘要仍 sticky 于 stream 顶部（y 199）、x/宽不变，`covered true`（摘要 1140 完整覆盖闸门板 1074）。
  - 1440 及以下回归：`1440-flow-gate-export`、`1440-gate-summary-covers-board`、`1024-gate-workbench-single-col` 等既有断言全部保持通过。
- `harness-ui-selftest` → **110/110**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **793,834 B / `2ad86d108c4312f4b29554b8c6092a8a8baf49e7fb38c78a5eda441018e2fe7a`**（短 `2ad86d10…fe7a`）；落地页 **39,089 B / `8ad5540b1d92251d8a9dffde9b1ddc142803a915bc052abd28be0758473d345c`**（短 `8ad5540b…345c`）；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变（g1-ui-chrome 等 legacy 断言不受影响）。
- 仅调整超宽屏下闸门板/摘要的最大宽度与居中，不改 1440 及以下布局、不改任何交互语义。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
