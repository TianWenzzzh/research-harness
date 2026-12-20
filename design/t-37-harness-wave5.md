# T-37 · Harness wave-5：运行中/暂停态与 320 统计表打磨

> 前置：T-36 已合并 main `de7c2f3` 并部署。本轮通过 `#btnStep` 单步推进 + 自动运行中截帧，逐屏评审运行中、证据、分析、草稿、审稿各卡片在 1440/320 的表现。

## 1. 评审发现

1. **320 统计表被挤成竖排字**：分析卡 `.stat-table` 三列在 262px 卡片内挤压，「样本量 n」逐字换行、「G3 均值 / 中位数 / 样本标准差」竖排 6 行，数值与说明重叠，明显劣质。
2. **Toast 遮挡阶段读数**：`top:56px` 的 toast 在单步推进时盖住 `#stageNow` 与进度轨（桌面与移动端均如此）。
3. **暂停态读数语义不清**：暂停在阶段 2 时 `#stageNow` 显示 `02 / 07 · 证据侦察 · 当前阶段`，与顶栏「已暂停 · 阶段 2/7」不一致，应为 `已暂停`。
4. 运行中骨架卡、计划卡、证据卡、分析表、草稿主张、审稿卡在暗色主题下层级清晰，无需大改。

## 2. 改动

- `src/ui/harness.js`：
  - 暂停态（`aria-current="step"` 且无状态类）读取 `#statusChip`，含「已暂停」时读数标签显示 `已暂停`。
  - `ResizeObserver` 监听 `#composer` 高度写入 `--composer-h`，供 toast 动态定位。
- `src/ui/harness.css`：
  - Toast 默认改为 `bottom: calc(var(--composer-h, 96px) + 12px)`（浮在 composer 上方，不再遮挡阶段读数）；导出弹窗打开时桌面回到顶部 `top:10px`、≤420 在底部 `bottom:10px`。
  - ≤520：`.stat-table` 改为堆叠卡片（thead 视觉隐藏、每行一张圆角卡：指标 mono 小标签 → 数值 mono 加粗 → 说明），320 不再挤压。
- `tests/redteam/harness-ui-selftest.mjs`：新增 `1440-paused-readout-and-toast`（单步后读数 `02 / 07 · 证据侦察 · 已暂停`、toast 可见且位于 composer 上方 12px、重置回「待运行」），共 39 项。

## 3. 验证

- `harness-ui-selftest` → **39/39**（4 视口 0 溢出；最小文本对比 5.47/5.58；320 首动作 1,176 ≤ 1,200）。
- `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` → 292/292；`check.mjs` / `privacy_scan.mjs` 通过；`g3_material_check --strict` → 25/25；`t30b-site-chrome` exit 0。
- 截图：`p-01-step1-1440.png`、`p-02-step2-evidence-1440.png`、`p-03-step4-analysis-1440.png`、`p-04-step5-draft-1440.png`、`p-05-step6-review-1440.png`、`p-06-running-1440.png`、`p-07-draft-320.png`（320 统计表已为堆叠卡片）。
- 产物指纹（本波合并时）：Harness **772,548 B / `d6156fd3…9ce1`**；落地页 **38,607 B / `08fb547e…3777`**；云端 168,604 B / `5656e840…3452`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 不变。T-38 后最终值见 `design/t-38-harness-wave6.md`。

## 4. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 仅 CSS/增强层与测试文档改动；口径红线不变。
