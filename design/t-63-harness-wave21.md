# T-63 · Harness wave-21：窄中间列闸门板单列 + 矮屏阻断摘要不裁切

> 前置：T-62 已合并 main `651c764` 并部署。本轮复查「闸门态」在两种未覆盖组合下的表现：① 1024×768 + 工作台展开（中间列 432px）；② 视口高 ≤800 的常见笔记本（1366×768、1280×800）。

## 1. 评审发现

1. **1024 + 工作台展开，闸门板两列各 148px**：`centerW 432`、`boardW 310`、`.gate-board` 仍是 `148px 148px` 两列。主张列被拉高到 **2353px**（`claimTextW 102px`，每行约 8 字），审稿发现卡 **122×747**，「接受修改 / 手动改写 / 写理由覆盖」按钮竖排换行；截图 `ab-03-gate-1024-wb-open-board.png`（修复前）。
   - 根因：`styles.css` 的 `@media (min-width:1024px) and (max-width:1199px)` 两列规则按**视口**命中，未感知中间列已被工作台压到 432px；harness.css 现有 `@container (max-width:1000px)` 又只在 `@media (min-width:1200px)` 内生效。
2. **矮屏阻断摘要第 3 条被裁切**：`@media (max-height:800px) and (min-width:1024px)` 下 `styles.css` 把 `.blocker-summary` 上限压到 112px，而 Harness 暗色下标题 + 3 条阻断实际需要 **137px**（实测 `clientHeight 110 / scrollHeight 137`，`bs-item` 各 31px）。1366×768、1280×800、1024×768 均复现，第三条「无依据 家庭支持是决定数学成绩差异的主要原因。」只露出上半行；截图 `ab-06-gate-1366-wb-closed.png`（修复前）。
   - 1024/1200/1280 工作台展开时（center 432/608/688 > 580）容器查询也不覆盖，同样被裁。
3. 已确认正常、不改：1024 工作台关闭（center 780，两列 322px + 决定整行）、1280 工作台关闭（450/450 + 决定整行）、1366/1440 三栏（324/349px）、≤1023 单列。

## 2. 改动（全部 `src/ui/harness.css` 末尾追加）

```css
@container center (max-width:735px){
  .gate-board{grid-template-columns:minmax(0,1fr)}
  .gate-col-decision{order:3}
}
@media (min-width:1024px) and (max-height:800px){
  .blocker-summary{max-height:220px}
}
```

- 阈值 735px：两列时每列宽 = `(center − 136) / 2`，center 735 → 约 300px；≤735 一律单列。1024 工作台关闭 center 780（两列 322px）不受影响。
- `order:3`：1024–1199 的 `isGateMedium()` 把决定列排在 DOM 首位；单列堆叠时改为 **主张 → 审稿 → 决定**，与移动端 ≤1023 的阅读顺序一致。
- 阻断摘要：与窄容器查询同口径放宽到 220px（3 条 137px，5 条约 200px 仍可容纳）。

### `tests/redteam/harness-ui-selftest.mjs`

- `metrics.gate` 新增 `sumSH / sumCH`；
- `metrics.gateWb` / `metrics.gateWbMax` 新增 `boardW / boardCols / colW`；
- 新增 `1024-gate-workbench-single-col`：1024 工作台展开 `boardCols === 1`、`boardW ≥ 300`、三列最小宽 ≥280；钳制后（center 420）≥270；1366 拖宽到 560（center 540）同样单列；
- 新增 `gate-summary-not-clipped`：1440 / 1280 / 1366 / 1024 闸门态及 1024/1366 工作台展开时 `sumSH ≤ sumCH + 1`。共 **82 项**。

## 3. 验证

- 实测（修复后）：1024 工作台展开 → 单列 **310px**，主张列 1180px（原 2353）、审稿列 908px（原 1550）、决定列 1438px，发现卡 284×387（原 122×747），顺序 主张 → 审稿 → 决定；1200 工作台展开 → 单列 486px；1280 工作台展开 → 单列 566px；1024 工作台关闭仍两列 322px；1366 三栏 324px。
- 阻断摘要：1024/1280/1366 闸门态 `sumSH/sumCH = 137/137`（原 137/110），截图 1366×768 三条完整可见。
- `harness-ui-selftest` → **82/82**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **784,575 B / `a7f4c035…3e76`**；落地页 **39,089 B / `56d382f4…4cc7`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 单列仅作用于中间列 ≤735px；移动端既有单列规则与桌面宽屏三栏/两栏保持原样。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
