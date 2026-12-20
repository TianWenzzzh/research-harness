# T-39 · Harness wave-7：320 阶段读数、标题焦点与云端滚动偏移

> 前置：T-38 已合并 main `721febe` 并部署。本轮用真实云端运行（缓存问题 + 真实检索 6 卡 / 3 blocker）截取 320/768 云端工作区、证据卡、导出与闸门；离线侧复查工作台审稿闸门/运行轨迹与导出档案图表。

## 1. 评审发现

1. **320 阶段读数被截断**：`#stageNow` 与 `#progressText` 并列时两者都被省略（`06 / 07 · 审稿 · 等待人工...` / `6 / 7 完成 · 等待人工...`），读不全。
2. **程序化聚焦出现“输入框式”描边**：路由卡标题与画像结果标题在脚本/键盘触发聚焦时显示蓝色圆角框（`:focus-visible` 全局规则 / 旧 `:focus` 规则），视觉上像输入框。
3. **云端锚点滚动被粘性顶栏遮挡**：工作区卡片无 `scroll-margin-top`，`scrollIntoView` 后卡片标题被 96px 顶栏压住。
4. 其余：云端 320 入口/闸门/证据卡/导出、工作台审稿闸门与运行轨迹、导出档案图表（wave-6 重映射后）层级清晰。

## 2. 改动

- `src/ui/harness.css`：
  - `≤420` 时 `#progressText` 视觉隐藏（`clip` 技术保留在 DOM，aria-live 不变），`#stageNow` 独占一行且不省略（如 `06 / 07 · 审稿 · 等待人工闸门` 完整显示）。
  - `.route-title` / `.local-result h3` 的 `:focus` 与 `:focus-visible` 描边取消（标题非交互控件，SR 焦点保留）。
- `web/styles.css`：`.workspace > .card{scroll-margin-top:96px}`；`≤480` 为 `16px`（顶栏已非粘性）。
- `harness-ui-selftest`：新增 `stage-readout-not-clipped:<视口>`（4 视口 `scrollWidth ≤ clientWidth+1`），共 44 项。

## 3. 验证

- `harness-ui-selftest` → **44/44**；Node 292/292；`check.mjs` / `privacy_scan.mjs` 通过；`g3_material_check --strict` 25/25；`cloud_ui_smoke` 42/42；`t30b-site-chrome` exit 0。
- 截图：`r-07-wb-gate-1440.png`、`r-08-wb-trace-1440.png`、`r-10-export-dossier-chart-1440.png`、`c2-entry-320.png`、`c2-gate-320.png`、`c2-gate-768.png`、`c2-sources-320.png`、`c2-export-320.png`、`c2-done-top-320.png`。
- 真实云端运行（2026-12-21，缓存问题 + 真实检索）：6 张真实证据卡、3 条 open blocker、接受后 `done`、导出三件套；`TITLE_ONLY_EVIDENCE` 降级如实展示。
- 产物指纹（本波合并时）：Harness **774,569 B / `f85a29d9…fef6`**；云端 **168,806 B / `9f009a5d…bf11`**；落地页 **38,607 B / `d1bbdf3d…655d`**；legacy 699,675 B / `39c4d3fc…13ba` 不变。T-40 后最终值见 `design/t-40-harness-wave8.md`。

## 4. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html` 与共享图表模块；legacy 逐字节不变。
- 真实云端运行只使用已授权服务端 Key 与预算；未新增对外数字。
