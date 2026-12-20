# T-42 · Harness wave-10：完成态回执层级收口

> 前置：T-41 已合并 main `a8a774f` 并部署。本轮聚焦“人工闸门完成 → 导出 → 完成态”的回执层级：此前顶部成功提示条与定稿卡各有一个“导出研究档案/查看导出清单”按钮，主次不清。

## 1. 评审发现

1. 就绪/完成态顶部 `.alert.success` 是绿色边框盒子，内含主按钮（就绪态为 `.btn.primary`），与下方定稿卡 `.final-card` 的按钮重复，出现两个同等权重 CTA。
2. 定稿卡 `.final-card` 只有边框色微调，缺少“回执”主角感；`ref-chip`（草稿/格式/轨迹）与普通标签无区分。
3. 完成态整体信息层级：提示条、定稿卡、Conductor 完成消息三层，需要让定稿卡成为唯一主视觉。

## 2. 改动（全部 `src/ui/harness.css`，不改 `app.js`）

- `.alert.success`：改为左侧 3px 青色边 + 青色渐变底的细条；文字 `#C9D6E8`、粗体标签 `#8DF2E2`；按钮降为青色次按钮（无渐变），不再与主 CTA 竞争。
- `.msg-card.final-card`：青色顶线（2px 渐变）+ 深青渐变底 + 柔和阴影；`.card-lead` 提亮加粗；`ref-chip` 改青色系；`.final-actions` 加分隔线。
- `.final-card .final-actions .btn[data-export="finalize"]`：升级为蓝色主按钮（渐变 + 光晕），就绪/完成态全页唯一主 CTA。
- `harness-ui-selftest` 新增 `1440-receipt-hierarchy`（定稿按钮有渐变、提示条按钮无渐变、定稿卡存在），共 **71 项**。

## 3. 验证

- `harness-ui-selftest` → **71/71**（6 视口、闸门/弹窗对比度、阶段读数、回执层级全部通过）。
- Node 292/292；`check.mjs` / `privacy_scan.mjs` 通过；`g3_material_check --strict` 25/25；`cloud_ui_smoke` 42/42；`t30b-site-chrome` exit 0。
- 截图：`r-03-done-1440.png`、`r-05-done-320.png`（重拍）。
- 产物指纹（本波合并时）：Harness **776,832 B / `d32915d6…d9ba`**；落地页 **39,089 B / `a6054de3…f5c4`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 不变。（T-43 wave-11 后的最终指纹见 `design/t-43-harness-wave11.md`。）

## 4. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 新增文本颜色均高于 4.5:1；对比度扫描通过。
