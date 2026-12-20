# T-41 · Harness wave-9：云端模型建议区去重与 1024 闸门复核

> 前置：T-40 已合并 main `6763ab9` 并部署。本轮检索顶级 Harness 模式（Qoder 的「需要我」待办入口/三栏工作台、Codex 应用三栏+右侧交互区、Anthropic 关于 planner/generator/evaluator 的 harness 设计）确认现有结构对齐，并用真实云端运行（缓存问题 + 真实检索 6 卡 / 3 blocker）复核 1024 闸门、降级卡、模型建议区。

## 1. 评审发现

1. **模型建议区徽标重复**：`#llmSection` 中 5 张 `.model-block` 卡片每张都带「模型建议，非证据」琥珀徽标；区块标题已有两枚 chip，320 下连续出现 4 次重复徽标，视觉噪音明显。
2. 云端 1024 闸门：`1024–1199` 断点将「你的决定」放第一行整行、主张/审稿两栏在其后（cloud smoke 首动作 ≤308 的设计），复核无缺陷。
3. 降级卡（`TITLE_ONLY_EVIDENCE`）与运行轨迹在 1440 层级清晰；步骤卡 8 步单行完整。
4. 检索到的外部模式（Qoder「需要我」入口、Codex 三栏右侧交互区、Anthropic harness 的 planner/generator/evaluator 分工）与当前实现（顶栏「等你拍板」+ 固定条 + 阻断摘要 + 侧栏 Agent 状态 + 右工作台）一致，无需新增入口。

## 2. 改动

- `web/styles.css`：`#llmAdvisory .model-block ~ .model-block .badge.model { display: none; }` —— 区块 chip 与首卡徽标保留，每张卡片的 `aria-label="模型建议，非证据"` 与文本保持不变（DOM 文本仍含提示，SR 与断言不受影响）。
- 文档/指纹同步（云端 169,571 B / `8f3eb01c…d2f3`；落地页见 §3；Harness 774,916 B / `b020b50c…7e5d` 未变）。

## 3. 验证

- `cloud_ui_smoke` 42/42；`harness-ui-selftest` 70/70；Node 292/292；`g3_material_check --strict` 25/25；`t30b-site-chrome` exit 0；check / privacy 通过。
- 截图：`c3-gate-1024.png`、`c3-degrade-progress-1440.png`、`c3-llm-1440.png`、`c3-llm-320.png`（重拍后徽标去重）。
- 真实云端运行复核：真实检索 6 卡、3 blocker、接受后 `done`、`TITLE_ONLY_EVIDENCE` 降级如实展示。
- 产物指纹（本波合并时）：Harness **774,916 B / `b020b50c…7e5d`**；云端 **169,571 B / `8f3eb01c…d2f3`**；落地页 **39,089 B / `56ccceeb…e6dc`**；legacy 699,675 B / `39c4d3fc…13ba` 不变。T-42 后最终值见 `design/t-42-harness-wave10.md`。

## 4. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html` 与共享图表模块；legacy 逐字节不变。
- 未新增对外数字；真实云端运行仅使用已授权服务端 Key 与预算。
