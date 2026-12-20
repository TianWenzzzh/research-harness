# T-38 · Harness wave-6：快速画像弹窗与暗色图表可读性

> 前置：T-37 已合并 main `0aea446` 并部署。本轮截取命令面板、快速画像结果、不可运行路由卡、导出 Markdown 预览（1440/320）逐屏评审。

## 1. 评审发现

1. **图表文字在暗色下不可读**：`quick-profile.js` 与 `src/harness/dossier-content.js` 的 SVG 图表用 legacy 浅色主题配色——文字 `fill="#0f172a"`（近黑）在暗底几乎不可见，说明/刻度 `#475569` 对比不足；柱色 `#2563eb / #b45309 / #0d9488` 偏暗。
2. **快速画像弹窗过窄**：`.modal` 宽 440px，统计卡与两幅图表被压缩；标题还被 `.local-result h3:focus` 强制描出蓝框，像输入框。
3. **画像状态框层级弱**：`.qp-status` 为普通灰底粗体，缺少信息提示条语义。
4. **320 画像摘要单列过长**：5 张摘要卡逐行堆叠，图表被推到很下方。
5. **命令面板 320 页脚换行凌乱**：`Study Agent · Harness` 被挤成两行。

## 2. 改动（全部在 `src/ui/harness.css`，不改共享图表模块）

- `@media (min-width:768px){ #newModal .modal{ width:min(640px,100%) } }`。
- 暗色 SVG 重映射（CSS 覆盖 SVG 呈现属性）：
  - `text[fill="#0f172a"] → #E9EFF8`；`text[fill="#475569"] → #A9B8CD`；
  - `rect[fill="#2563eb"] → #60A5FA`、`rect[fill="#b45309"] → #F6C177`、`rect[fill="#0d9488"] → #2DD4BF`；
  - 轴线 `line[stroke="#cbd5e1"] → rgba(255,255,255,.32)`、`line[stroke="#94a3b8"] → rgba(255,255,255,.20)`；
  - `svg text{ font-family:var(--sans) }`。
- `.quick-profile-extras .qp-status` 改为蓝边信息条；`.local-result h3:focus` 取消强制描边（仅 `:focus-visible` 保留柔和描边）；`.route-title:focus-visible` 柔化。
- ≤420：`.dp-grid` 两列；命令面板页脚隐藏品牌段，快捷键单行显示。
- `harness-ui-selftest` 新增 `1440-quick-profile-dark-charts`（结果存在、图表 ≥2、SVG 文字无深色、弹窗宽 ≥600、关闭后 hidden），共 40 项。

## 3. 验证

- `harness-ui-selftest` → **40/40**；Node 292/292；`check.mjs` / `privacy_scan.mjs` 通过；`g3_material_check --strict` 25/25；`t30b-site-chrome` exit 0。
- 截图：`q-01-palette-1440.png`、`q-02-palette-320.png`、`q-03-quickprofile-result-1440.png`、`q-04-quickprofile-result-320.png`、`q-05-route-1440.png`、`q-06-route-320.png`、`q-07-export-preview-1440.png`。
- 产物指纹（本波合并时）：Harness **773,927 B / `52b7c4c6…6f7b`**；落地页 **38,607 B / `fc6e8d73…1cdf`**；云端 168,604 B / `5656e840…3452`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 不变。T-39 后最终值见 `design/t-39-harness-wave7.md`。

## 4. 边界

- 不修改 `quick-profile.js` / `dossier-content.js`（legacy 共用），仅通过 Harness 专属 CSS 做暗色重映射；legacy 附件逐字节不变。
- 图表描述行在 SVG 视口内被截断属生成器既有行为，本轮未改数据/结构。
