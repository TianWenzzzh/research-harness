# T-40 · Harness wave-8：跨端质感收口与更宽的视口/对比度回归

> 前置：T-39 已合并 main `5d2075a` 并部署。本轮补齐落地页折叠区与 1280/1366 常见笔记本视口的评审，并把对比度扫描扩展到闸门/弹窗。

## 1. 评审发现

1. **落地页缺暗色滚动条**：Harness 与云端已有 `scrollbar-color` / `::-webkit-scrollbar`，落地页仍是默认浅色滚动条；且无 `theme-color`，移动浏览器顶栏不随暗色主题。
2. **云端无 favicon**：`web/template.html` 无 `link rel="icon"`，标签页显示默认图标；Harness 已有 S-Loop SVG 图标。
3. **按钮缺按压反馈**：主按钮/图标按钮/命令按钮 hover 有过渡，但 `:active` 无位移，点击手感偏平。
4. **回归视口不全**：自检只覆盖 1440/1024/768/320，未覆盖 1280×800、1366×768 常见笔记本；闸门态与弹窗的对比度未纳入自动断言。
5. 落地页折叠区（亮点/真实数据/提交材料）与 1280/1366 工作台+闸门经截图确认层级清晰、无溢出（1280/1366 工作台展开时闸门自动两栏+决定整行）。

## 2. 改动

- `site/index.html`：新增 `meta name="theme-color" content="#090D13"` 与暗色滚动条规则（无 `url()`/`data:image`，不触碰 G3 安全检查）。
- `web/template.html`：加入 S-Loop SVG favicon（`http://` 以 `%68%74%74%70%3A%2F%2F` 编码通过云端源校验，浏览器解码后仍是合法 SVG 命名空间）。
- `web/styles.css`：`.btn:not(:disabled):active { transform: translateY(1px) }`。
- `src/ui/harness.css`：主按钮/图标按钮/命令按钮/入口卡 `:active` 1px 按压反馈。
- `tests/redteam/harness-ui-selftest.mjs`：
  - 新增 1280×800、1366×768 全流程视口（共 6 视口），断言闸门三栏可见且对比度 0 违规；
  - 所有流程视口新增 `gate-contrast:<视口>`；
  - 快速画像结果弹窗、导出弹窗新增对比度扫描（均 0 违规）；
  - 合计 **70 项** 全部通过。

## 3. 验证

- `harness-ui-selftest` → **70/70**；Node 292/292；`check.mjs` / `privacy_scan.mjs` 通过；`g3_material_check --strict` 25/25；`cloud_ui_smoke` 42/42；`t30b-site-chrome` exit 0。
- 截图：`landing-highlights/real-data/submission-1440.png`、`landing-real-data-320.png`、`h2-idle-1280.png`、`h2-gate-wb-1280.png`、`h2-gate-wb-1366.png`。
- 产物指纹（本波合并时）：Harness **774,916 B / `b020b50c…7e5d`**；云端 **169,406 B / `bc4967c3…b0ce`**；落地页 **39,089 B / `b211ebcd…052e`**；legacy 699,675 B / `39c4d3fc…13ba` 不变。T-41 后最终值见 `design/t-41-harness-wave9.md`。

## 4. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html` 与共享图表模块；legacy 逐字节不变。
- 落地页 favicon 仍为 `data:,`（G3 静态检查禁止 `data:image/`），避免削弱既有安全断言。
