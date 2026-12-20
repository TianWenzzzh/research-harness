# T-47 · Harness wave-13：图表布局修复（figure 默认外边距 + 弹窗容纳 760px 图表）

> 前置：T-45 已合并 main `eadedcf` 并部署。本轮复查快速画像结果弹窗与导出弹窗预览时，发现图表卡被浏览器默认 `<figure>` 外边距压窄 80px，且 760px 内联 SVG 在 640/720px 弹窗内被横向裁切、标题说明文字在卡片右缘截断。

## 1. 评审发现

1. `quick-profile.js` / `dossier-preview.js` 输出的图表容器是 `<figure class="dossier-chart">`；全局 reset 未包含 `figure`，UA 默认 `margin: 1em 40px` 生效，`.dossier-chart` 只覆盖了 `margin-bottom` → 图表卡左右各缩进 40px（实测：父容器 570px、图表卡仅 490px）。
2. 内联 SVG 固定 `width=760`（带 viewBox），而快速画像弹窗宽 640px、导出弹窗宽 720px → `.dossier-chart-scroll` 仅 488/650px，图表右半部分需横向滚动才能看到，未滚动时副标题在卡片右缘被硬裁切，观感像布局损坏。
3. 这两个问题都只在打开含图表的弹窗（快速画像结果 / 导出预览）时出现，之前 6 视口流程测试未覆盖图表宽度断言。

## 2. 改动（全部 `src/ui/harness.css`，不改 `app.js` / `quick-profile.js` / `styles.css`）

- `.dossier-chart{margin-left:0;margin-right:0;margin-top:0}`：清除 UA 默认左右 40px 与上 16px 外边距，保留下边距规则（含 `:last-child` 0）。
- `@media (min-width:1024px){ #newModal .modal{width:min(880px,100%)} #exportModal .modal{width:min(880px,100%)} }`：
  - 快速画像：880 − 32(弹窗 padding) − 2(border) − 24(local-result padding) − 26(图表卡 padding+border) = 796 ≥ 760 → 图表完整显示。
  - 导出预览：880 → 图表滚动容器 810 ≥ 760 → 完整显示。
  - <1024px 视口保持 640/720 宽度与横向滚动（细滚动条仍可用）。
- `harness-ui-selftest` 新增 `1440-dossier-charts-fit`：快速画像与导出弹窗各 ≥2 个 `.dossier-chart-scroll` 均无横向溢出（`scrollWidth <= clientWidth + 1`），且 `.dossier-chart` 的 `margin-left === '0px'`；共 **74 项**。

## 3. 验证

- `harness-ui-selftest` → **74/74**（6 视口、对比度、阶段读数、回执层级、闸门命令面板、产物图标、图表适配）。
- `g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 截图复核：`w-01-quickprofile-1440.png`（图表卡与摘要卡左右对齐、两张图完整显示、5 张摘要卡单行）、`w-02-quickprofile-bottom-1440.png`、`x-01-export-top-1440.png`、`x-02-export-chart-1440.png`（Pearson 相关图 14 条标签完整可见）、`w-03`…`w-05`（新建弹窗与路由卡未受影响）。
- 实测宽度（`private/t47-measure.mjs`）：快速画像 `.modal` 880 / 图表卡 810 / `.dossier-chart-scroll` 810 vs SVG 760；导出 `.modal` 880 / 图表卡 836 / 滚动容器 810 vs SVG 760。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹（本波合并时；T-51 wave-14 后的最终指纹见 `design/t-51-harness-wave14.md`）

- Harness **778,426 B / `1e19d82c…ebbd`**；落地页 **39,089 B / `f6026158…7f51`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html` / `quick-profile.js` / `dossier-preview.js`；legacy 逐字节不变。
- 图表仍保留横向滚动容器（<1024px 视口需要）；≥1024px 下无需滚动。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
