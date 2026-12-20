# T-51 · Harness wave-14：粘性阻断摘要与闸门板同宽

> 前置：T-47 已合并 main `a6d8c7e` 并部署。本轮复查「展开闸门发现 → 滚动阅读」路径时发现：宽屏下粘性阻断摘要（800/820px）悬浮在全宽三栏闸门板（1074px）中间，两侧露出被裁切的主张列/审稿列文字。

## 1. 评审发现

1. `#gateCard` 在宽屏为全宽（`styles.css` `.stream-inner > #gateCard{max-width:none}`），三栏闸门板实测宽 1074px（1440、工作台关闭）。
2. `#blockerSummary` 是 `.stream-inner` 的直接子元素，受 `.stream-inner > *{max-width:800px/820px}` 限制，实测宽 820px；`position:sticky; top:0; z-index:10`。
3. 当用户向下滚动阅读闸门板时，摘要吸顶悬浮在闸门板中部：左侧主张列文字被摘要圆角边框切断（如「学习时间越长，…」在摘要左缘截断），右侧决定列从摘要右侧露出，观感杂乱；未滚动时摘要（820px）也比闸门板（1074px）窄，左右边缘不对齐。
4. 复查展开发现卡与 320 窄屏：320 下摘要本就全宽（≤420 规则），布局正常；桌面宽屏才有此问题。

## 2. 改动（全部 `src/ui/harness.css`，不改 `app.js`）

- 新增：
  ```css
  @media (min-width:1024px){
    .stream-inner > #blockerSummary{max-width:none}
  }
  ```
  使 ≥1024px 时摘要与 `#gateCard` 一样占满 `.stream-inner` 内容宽度（1440 实测 1140px ≥ 闸门板 1074px）：
  - 未滚动：摘要与闸门板左右边缘对齐；
  - 滚动吸顶：摘要整齐覆盖闸门板顶部，不再两侧露出被裁切的列内容。
- `<1024px` 保持不变（窄屏摘要与闸门板本就同宽）。
- `harness-ui-selftest` 的 `metrics.gate` 新增 `summaryW` / `boardW`，新增检查 `1440-gate-summary-covers-board`（`summaryW >= boardW` 且 `boardW > 0`），共 **75 项**。

## 3. 验证

- `harness-ui-selftest` → **75/75**（6 视口、对比度、阶段读数、回执层级、闸门命令面板、产物图标、图表适配、摘要宽度）。
- `g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 截图复核：`aa-00-gate-top-1440.png`（顶部摘要与卡片关系）、`aa-01-gate-finding-expanded-1440.png`（滚动后摘要整齐覆盖闸门板顶部）、`aa-03-gate-crop.png`（裁剪细看无两侧裁切文字）、`aa-02-gate-finding-expanded-320.png`（窄屏不受影响）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹（本波合并时；T-53 wave-15 后的最终指纹见 `design/t-53-harness-wave15.md`）

- Harness **779,082 B / `b8215808…c385`**；落地页 **39,089 B / `abc17fea…428c`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 仅调整宽屏摘要宽度；摘要粘性行为、去重固定条逻辑、闸门决定语义均未变。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
