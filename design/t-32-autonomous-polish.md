# T-32 · 自主 UI 打磨循环（给 Super Agent / Agent Team 的持续任务说明）

> 前置：T-31 已完成并合并 main `ccf48ef`、已部署；本文件用于让 Agent Team 在无人值守下继续打磨“顶级 Harness”界面。**无需负责人逐轮回答问题**；只在红线处停下并记录。

## 1. 目标与验收

- 目标：在 Qoder / TRAE SOLO / OpenAI Codex 应用 / DeepSeek Harness 的同一质感层级上，持续打磨 Study Agent 的离线 Harness 工作台、云端增强与 G3 落地页。
- 每轮必须：
  1. 真实 Chrome（及本机 Edge 如可用）在 1440×900 / 1024×768 / 768×1024 / 320×720 截图并对照评审；
  2. 至少解决 3 个高影响视觉/交互问题（信息层级、密度、排版、对比度、状态反馈、动效、空态、可读性），不得只做小间距微调；
  3. 新增/更新测试并跑通：`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`、`node scripts/check.mjs`、`node tests/redteam/harness-ui-selftest.mjs`、`node scripts/g3_material_check.mjs --strict`；
  4. 保持 legacy `release/study-agent.html` 699,675 B / `39c4d3fc…13ba` 不变（除非负责人明确要求替换），保持 0 外链/0 密钥/0 编造数据；
  5. 每轮产出 PR + 截图 + 简短 QA 记录；CI 通过后合并（无权限则留 PR 并在报告标注）。
- 视觉底线：暗色 Harness 语言统一（#090D13 背景、#111722 面板、#7CB3FF/#3B82F6 主色、等宽数据、细边框、克制极光）；文本对比 ≥4.5:1；320 无溢出、首屏双入口可见、首动作 ≤1,200；1024 两栏+决定整行；768 单列主张折叠 ≤1,400；reduced-motion 关闭位移/过渡。
- 口径红线：不写“通用准确率/已通过 L3-L4/无障碍合规/读屏器验收/首创/世界顶尖”；不编造用户/Session/指标；不提交比赛/发帖/操作账号；不新增 Agent/Flow/插件；不把密钥写入仓库/前端/日志/导出；部署由负责人/助手执行（Agent Team 只产出静态文件与部署说明）。

## 2. 持续循环（建议每轮 45–60 分钟，最多 6–8 轮或至收敛）

1. **Research**：检索 Qoder/TRAE/Codex/DeepSeek Harness 最新公开 UI/设计资料（优先官方文档/更新日志），提炼 1–2 个可落地模式。
2. **Critique**：对现有截图做“差在哪”清单（层级/密度/对齐/对比/状态/文案），按影响排序。
3. **Design**：在 `design/t-32-wave-N.md` 写清改动点、验收与风险；不新增功能语义。
4. **Build**：改 `src/ui/harness.css` / `src/ui/harness-template.html` / `web/styles.css` / `site/index.html`（或后续主题文件）；保持 DOM id/aria/测试钩子。
5. **Verify**：Node/Chrome/Edge/对比度/溢出/截图；回归 legacy 测试。
6. **PR**：一个可审 PR，附前后截图与测试数字；合并后进入下一轮。

## 3. 候选打磨清单（按优先级，不限于此）

- 离线 Harness 工作台：
  - 1440 欢迎区/首屏信息层级再提升（标题字阶、Harness 视觉记忆点、双入口卡片层级、示例条）。
  - 阶段轨：当前阶段高亮、完成动效、Hover/焦点提示、移动端可读性。
  - 消息流：Agent 卡片头、证据卡/审稿发现折叠层级、时间线/运行态视觉。
  - 工作台：tab 选中态、证据矩阵可读性、空态引导、滚动条与 sticky 表头。
  - 导出弹窗：复核清单/预览/文件卡片的视觉分组与 320 高度。
  - 微交互：`:active`、focus-visible、Toast、reduced-motion。
- 云端增强：入口/工作区视觉统一、流式进度与日志层级、四类降级卡、三栏闸门、导出区。
- G3 落地页：首屏 1440/320 视觉、真实数据区层级、视频/材料占位区（负责人填入后）。
- 主题：暗色默认 + 可选浅色主题（token 化），但不得破坏默认暗色与现有测试。
- 命令面板（⌘K）/ 快捷操作：如需实现，必须保持键盘可达/aria/无新功能语义越界，并先出设计规格与红队断言。

## 4. 参考来源

- Qoder：https://docs.qoder.com/zh/qoder/overview
- TRAE SOLO：https://docs.trae.cn/ide_solo-mode
- Codex 应用：https://openai.com/zh-Hans-CN/index/introducing-the-codex-app/
- DeepSeek Harness 报道：https://36kr.com/p/3938529497562503
- DeepSeek 透明页（Harness 特性）：https://www.deepseek.com/en/transparency/index.txt
