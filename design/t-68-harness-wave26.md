# T-68 · Harness wave-26：发现头状态词去重（待处理态）

> 前置：T-67 已合并 main `f168862` 并部署。本轮复查闸门审稿列 / 工作台「审稿闸门」页签 / 对话流审稿卡 / 导出预览 / 768 与 320 状态的视觉冗余。

## 1. 评审发现

- 审稿发现的头部同时渲染 **严重级别标签**（`findingSeverityLabel`：阻断 / 建议）与 **状态标签**（`findingStatusInfo().label`：待处理 · 阻断 / 待处理 · 建议），同一词在首屏出现两次：
  - 闸门审稿列 `.finding-head`：`[阻断] fnd-003 clm-011 过度推断 [待处理 · 阻断]`；
  - 工作台「审稿闸门」页签 `.finding-card .fc-top`：`[阻断] [待处理 · 阻断]`；
  - 对话流审稿卡 `.review-row.blocker .rr-top`：`[阻断] fnd-003 clm-011 [待处理 · 阻断]`。
- 待处理态两者同词同色（danger / warn），严重级别标签纯属重复；已处理 / 已覆盖态状态标签变为「已接受修改 / 已手动改写 / 已写理由覆盖」，此时原严重级别标签有信息量，应保留。
- 该重复在 `t22a` 中记为 legacy F-T22-20（aria-label 重复），本波只做**视觉**去重，DOM 文本与 `aria-label` 保持不变。

## 2. 改动（`src/ui/harness.css` 末尾追加）

```css
.finding[data-status="open"] .finding-head > .tag:not(.f-status),
.finding-card[data-status="open"] .fc-top > .tag:not(.f-status),
.review-row.blocker .rr-top > .tag:not(.f-status){display:none}
```

- 仅待处理态隐藏严重级别标签（`.finding` 与 `.finding-card` 自带 `data-status`；`.review-row` 仅在 open blocker 时带 `blocker` 类）。
- 状态标签保留原色（blocker → danger，major/minor → warn），卡片红/黄边框与左侧色条不变。

### `tests/redteam/harness-ui-selftest.mjs`

- `metrics.gate` 新增 `dupOpen`（`#gateCard .finding[data-status="open"] .finding-head > .tag:not(.f-status)` 的 count / visible / textKept）；
- `wbAtGate` 打开工作台（自动切到「审稿闸门」页签）时新增 `metrics.gateWbFc`（`#wbPanel .finding-card[data-status="open"] .fc-top > .tag:not(.f-status)` 的 count / visible / textKept）；
- 新增 `gate-finding-severity-dedup`：gate 5 个标签全部隐藏、文本保留；工作台 5 个标签全部隐藏、文本保留。共 **99 项**。

## 3. 验证

- 实测（修复后）：1440 闸门审稿列头部为 `fnd-003 clm-011 [待处理 · 阻断] ^` + 换行「过度推断」，无重复「阻断」；1024 工作台展开「审稿闸门」页签头部为 `[待处理 · 阻断]` + 「过度推断」；768 工作台抽屉同样；审稿列高度 908 → **808px**（-100）。
- 已确认正常、不改：320 导出预览展开（`pre-wrap` 无横向溢出）、1024/768 预览（846/710 宽，`pre` 820/684 不溢出）、长问题输入（composer 高 108 封顶，内部滚动，无页面溢出）、跳过链接聚焦（top 8、86×37）、快速画像空 CSV 错误态、非数值 CSV 画像态、运行回放一致（8 产物 + 41 事件）、768 工作台抽屉与就绪态、线上云端 768 工作区。
- `harness-ui-selftest` → **99/99**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **790,196 B / `523b799d…f8c4`**；落地页 **39,089 B / `e6ea4165…df17`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变（g1-ui-chrome 等 legacy 断言不受影响）。
- 仅隐藏待处理态重复的严重级别标签；DOM 文本、aria-label、`g1` legacy 断言均保持原样。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
