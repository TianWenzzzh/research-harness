# T-34 · Harness wave-3：指挥台质感、去重与统一外壳

> 前置：T-33 wave-2 已合并 main `fec9230` 并部署。本轮按 `design/t-32-autonomous-polish.md` 继续自主打磨，只动 Harness 专属层（`src/ui/harness.*`）、云端层（`web/*`）与落地页（`site/index.html`）；**不动** `src/ui/app.js` / `styles.css` / `template.html`，保持 legacy `release/study-agent.html` 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 1. 评审发现（wave-2 之后）

1. 欢迎区仍像“设置卡片”：缺少工作区状态眉题、入口按钮缺少图标与方向感、三条机制是竖排列表、示例问题与正文混在一起。
2. 阶段轨在 1440 信息弱、在 320 横向裁切：没有“当前阶段”读数，用户滚到下方后不知道现在在哪一阶段。
3. 闸门页重复：顶部固定条「审稿拦下 3 处…去处理（3）」与流内「阻断摘要 · 3 条待处理」同时可见、同时可点。
4. 导出弹窗窄（440px）且信息扁平：复核清单是一行圆点串、三个文件是单列横条、底部按钮无锚点。
5. 工作台：证据矩阵表头不吸顶、行无斑马纹；空态与选中态缺少层级；tab 选中态弱。
6. 云端入口页与主产品外壳脱节：无站点导航、无能力条、无编号章节；工作区卡片标题缺少统一编号语汇。
7. 落地页右侧 run-panel 更像开发遥测：没有阶段轨与“运行回执”语义；真实数据卡缺少统一的编号/强调层级。

## 2. 改动点（验收）

### 离线 Harness（`src/ui/harness.css` / `harness.js` / `harness-template.html`）

- **指挥台欢迎区**：运行时插入 `welcome-eyebrow`（`WORKSPACE READY / 离线可运行 / 0 模型调用`）；两个入口按钮加图标块与箭头（装饰性 `aria-hidden`）；示例问题加“示例问题”标签；≥1200 时三条机制改为三列迷你卡并带连接线；边界说明加锁形提示。
- **阶段轨**：`progress-head` 新增 `#stageNow` 实时读数（`02 / 07 · 证据侦察 · 运行中`），由 `harness.js` 监听 `#stages` 变化更新；当前阶段自动滚入可视区；`aria-current` 阶段有胶囊高亮；≤420 保留紧凑排布且不产生横向溢出。
- **闸门去重**：`harness.js` 监听 `#stream` 滚动，当 `#blockerSummary` 已进入可视区时给 `.gate-fixed-bar` 加 `.gfb-away`（淡出 + 不可点，焦点在条内时不隐藏）；滚离后恢复。保证任一时刻只有一个主阻断入口可见。
- **导出弹窗**：`#exportModal .modal` 放宽到 `min(720px, 100%)`；复核清单改为芯片网格（`harness.js` 去掉行尾分隔点）；三个文件卡在 ≥720 视口为三列；底部按钮区加分隔与粘性视觉；320 仍单列可滚动。
- **工作台**：证据矩阵表头吸顶、斑马纹与行 hover；tab 选中态加胶囊底；空态虚线框；选中产物卡左侧高亮。
- **触控**：`@media (pointer:coarse)` 下主按钮/图标按钮/命令按钮/辅助链接最小 44px 高。
- **动效**：`prefers-reduced-motion` 覆盖新增动效；不新增外部请求。

### 云端增强（`web/styles.css` / `web/template.html`）

- 顶栏加站点导航（落地页 / 离线 Harness），小屏收起。
- 入口卡加 `CLOUD HARNESS · P1` 眉题与三枚能力标签（真实检索 / 模型建议（非证据） / 人工闸门）；≤480 隐藏新增块，保证 320×640 首屏按钮仍可见。
- 工作区卡片统一 `01…` 编号章节标记；步骤卡/日志/导出文件卡强化层级；不改变任何既有 ID、文案与语义。

### G3 落地页（`site/index.html`）

- 右侧面板改为“运行回执”：加 7 阶段迷你轨（含 HUMAN_GATE 节点）与状态灯，保留全部真实数字与口径。
- 真实数据卡统一编号/强调层级；不新增数字、不改口径、不触碰禁用词。

## 3. 验证（2026-12-21 实测）

- `node scripts/build_harness.mjs`、`node scripts/build_cloud.mjs`（legacy 不重建，仍为 699,675 B / `39c4d3fc…13ba`）。
- `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` → **292/292**；`node scripts/check.mjs` → ok；`node scripts/privacy_scan.mjs` → 238 文件 0 命中。
- `node tests/redteam/harness-ui-selftest.mjs` → **37/37**（新增：欢迎眉题 + `#stageNow` 初始读数、闸门阶段读数 `06 / 07 · 审稿 · 等待人工闸门`、闸门固定条与摘要去重、导出复核芯片无尾点 + 3 列文件卡 + 720px 弹窗）。
- `node scripts/cloud_ui_smoke.mjs` → **42/42**；`node scripts/g3_material_check.mjs --strict` → **25/25**；`CHROME_BIN=… node tests/redteam/t30b-site-chrome.mjs` → exit 0。
- 产物指纹（T-34 合并时）：Harness **768,896 B / `51e0312c…bce9`**；云端 **168,342 B / `03a9888d…91e5`**；落地页 **38,411 B / `6e69b025…dab5`**。
- 线上验收（curl，2026-12-21）：`/` 200 38,411 B；`/harness` 与 `/study-agent-harness.html` 200 768,896 B；`/study-agent.html` 200 699,675 B；`/cloud` 200 168,342 B；`/api/healthz` 200（`llmConfigured=true`）；`/server/app.js` 404。部署前已在服务器备份旧文件（`*.bak-20261220T235035Z`）。
- T-35~T-73 追加（见 `design/t-35-harness-wave4.md` … `t-73-harness-wave29.md`）：完成态/暂停态读数、侧栏状态与对比度、移动端 toast/顶栏、统计表 320 堆叠、统一 `/study-agent.html` 入口、快速画像弹窗与暗色图表重映射、320 阶段读数不省略、云端滚动偏移、落地页暗色滚动条与云端 favicon、模型建议徽标去重、完成态回执层级、命令面板「处理人工闸门」、产物列表图标单行徽标、图表卡外边距与弹窗容纳 760px 图表、粘性阻断摘要与闸门板同宽、命令面板分组与高亮、≤420 七段步进条、中间列容器查询（≤580）与工作台宽度钳制、窄中间列欢迎卡单列、窄中间列闸门板单列与矮屏阻断摘要不裁切、768–1023 平板弹窗/图表适配与快速画像结果标题栏固定、581–720 边界阶段轨编号化与欢迎卡单列、命令面板标签优先排序与提示高亮、581–740 边界顶栏让位研究问题标题、发现头待处理态状态词去重、证据链跳转滚动定位与工作台主张点选保留滚动、超宽屏闸门板与阻断摘要限宽、横屏手机/矮视口紧凑布局；最终指纹 Harness 796,373 B / `f1cf1bb2…ab14`、云端 169,571 B / `8f3eb01c…d2f3`、落地页 39,089 B / `b863ff77…6b2f`。
- 截图：`d:/AIC智能体互联/输出/harness-preview/`（`h-01`…`h-08`、`landing-1440/320`、`cloud-1440/320`、`cloud-workspace-1440/320`）。评审后追加修复：320 导出弹窗 toast 遮挡标题 → 弹窗打开时 toast 移到底部；320 阶段读数 `.ps` 可省略以优先显示当前阶段。

## 4. 风险与边界

- 不改 `app.js`，所有离线增强只在 `harness.js` 运行时注入且可被重复渲染覆盖（幂等、带存在性判断）。
- 新文本颜色均 ≥ `#8A98AD`，保持文本对比 ≥4.5:1；320 无横向溢出。
- 口径红线不变：不写“通用准确率/已通过 L3-L4/无障碍合规/读屏器验收/首创/世界顶尖”；不编造用户/Session/指标；部署由助手执行，提交/发帖仍由负责人本人完成。
