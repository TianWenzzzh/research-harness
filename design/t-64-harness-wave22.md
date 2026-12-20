# T-64 · Harness wave-22：768–1023 平板弹窗/图表适配 + 快速画像结果标题栏固定

> 前置：T-63 已合并 main `6ac2a8b` 并部署。本轮复查「弹窗」在 1024×768 与 768×1024 两个未覆盖视口下的表现（此前仅覆盖 1440 与 320）。

## 1. 评审发现

1. **768×1024 两个弹窗的内联图表被裁切**：
   - 快速画像弹窗宽 640px、导出弹窗宽 720px；图表卡内容宽仅 **588 / 694px**，而 SVG 固定 `width="760"` 且 `styles.css` 设 `max-width:none` → 每个图表 `scrollWidth > clientWidth`（`overScrollers 2/2`）；
   - 截图 `ac-01-quick-768.png`、`ac-02-export-768.png`（修复前）：右侧「不代…」「缺失…」「4.00 ·」「r = 0.905 · n=39…」被切掉一半，只能横向滚动才能看到完整刻度。
2. **快速画像生成结果后桌面端关闭按钮不可见**：
   - 生成结果后 `app.js` 自动把弹窗滚到结果标题（实测 `scrollTop 271`），而 `.modal-head` 仅在 `≤420px` 有 sticky 规则；1024 / 1440 下实测 `head.top = -190`、`closeVisible = false`，标题与 ✕ 关闭按钮滚出视口；
   - 弹窗右上角只剩第二个输入框 `textarea#newQuestion` 的 `resize: vertical` 原生手柄残角（截图 `ad-close-1024.png` 放大 3×），看起来像渲染破损。
3. 已确认正常、不改：1024×768 两个弹窗（880px、图表 820/846 宽、`overScrollers 0`）、320 移动端（`.modal-head` 既有 sticky、图表可横向滚动）、快速画像初始表单态。

## 2. 改动（全部 `src/ui/harness.css` 末尾追加）

```css
@media (min-width:768px) and (max-width:1023px){
  #newModal .modal{width:min(820px,100%)}
  #exportModal .modal{width:min(820px,100%)}
  .dossier-chart-scroll svg{max-width:100%;height:auto}
}
@media (min-width:421px){
  #newModal .modal-head{
    position:sticky;top:-16px;z-index:3;background:#131B28;
    padding:16px 16px 8px;margin:-16px -16px 4px;border-radius:16px 16px 0 0;
    box-shadow:0 1px 0 rgba(255,255,255,.06);
  }
}
```

- 平板区间弹窗 820px：768 视口受 backdrop 16px 内边距约束实际 736px（占满可用宽度）；900+ 视口可达 820px，图表 764px ≈ 原尺寸 760px 不再缩放。
- SVG 等比缩放：`max-width:100%;height:auto` 对带 `viewBox` 的内联 SVG 生效，768 时缩放比约 0.87（12px 字号 → 约 10.4px），`overScrollers` 2 → 0。
- 标题栏固定：背景取弹窗渐变顶部 `#131B28`，下沿 1px 分隔线；`≥421` 才生效，不覆盖 `≤420` 的既有 sticky 规则（`styles.css:1089`）；app.js 的自动滚动偏移使用 `headEl.offsetHeight + 8`，sticky 内边距计入后结果标题恰好落在标题栏下方 8px。

### `tests/redteam/harness-ui-selftest.mjs`

- 快速画像测量由 `fullFlow` 扩展为 `fullFlow || quick`，新增 `headSticky / headPinned / closeVisible / scrollTop`；
- 768×1024 流程启用 `fullFlow`（覆盖弹窗、工作台、导出全链路）；
- 新增 `768-quick-charts-fit`（2 图表、`chartOverflow 0`、弹窗 ≥700、暗色文字 0、✕ 可见）、`768-export-charts-fit`（导出弹窗 2 图表不溢出、manifest 三列）、`1440-quick-header-pinned`（sticky 标题栏吸顶、✕ 可见、已滚动）。共 **85 项**。

## 3. 验证

- 实测（修复后，768×1024）：快速画像弹窗 736px、图表卡 684px、SVG 658px、`overScrollers 0`；导出弹窗 736px、图表卡 710px、SVG 684px、`overScrollers 0`；截图 `ac-01-quick-768.png`、`ac-02-export-768.png`（修复后）右侧刻度与标注完整。
- 实测（1024×768 / 1440×900）：结果态 `head y 65–117`、`close y 81–109`、`headSticky sticky`、`closeVisible true`、`scrollTop 255`；初始表单态外观不变（截图 `ad-open-1024.png`）。
- `harness-ui-selftest` → **85/85**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **786,242 B / `1f05eb11…9f67`**；落地页 **39,089 B / `e745577c…38cb`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- ≥1024 仍为 880px 弹窗 + 760px 原尺寸图表（T-47）；≤767 手机端图表保持可横向滚动，不改动。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
