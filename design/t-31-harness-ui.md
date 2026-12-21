# T-31 · Harness 暗色工作台 UI 重构（2026-12-20）

> 目标：把 Study Agent 从浅色工具页升级为“顶级 Agent Harness 工作台”质感；参考 Qoder、TRAE SOLO、OpenAI Codex 应用、DeepSeek Harness 的信息架构与视觉语言，不复制其素材/品牌。

## 1. 参考拆解（公开资料）

| 参考 | 可借鉴的模式 | 本项目落点 |
|---|---|---|
| Qoder 智能工作台 | 侧边导航坞（首页/新任务/工作区/需要我/知识库/自动化/扩展）、任务管理、模型选择、工具面板、差异审查、安全授权 | 侧栏“工作区”分区、Harness 环境徽标、工作台四视图、三栏审稿闸门、导出复核清单 |
| TRAE SOLO | 任务管理面板 + AI 对话面板 + 工具面板；任务规划/待办节点、自动折叠、Diff 视图 | 7 阶段轨道、流式任务流、右侧工作台（产物/证据/闸门/轨迹）、闸门三栏 |
| OpenAI Codex 应用 | “智能体指挥中心”：按项目组织并行线程、查看/评论差异、技能库、自动化与审核队列 | 多角色 Agent 列表、证据卡与审稿发现、复核清单、可回放/可导出审计包 |
| DeepSeek Harness | 左侧新建会话/工作区/会话；模型/推理等级/权限；Agent 预设；插件化；append-only 会话日志与可追踪 | 6 角色确定性分工、SessionLog/回放、模型建议“非证据”标注、离线/云端双轨 |

## 2. 设计系统（Obsidian Harness）

- 背景：`#090D13`，面板 `#111722 / #0D131C`，浮层 `#131B28`；细网格与克制的蓝/青/紫极光。
- 强调：主蓝 `#7CB3FF / #3B82F6`，青 `#67E8F9`，紫 `#A78BFA`，成功 `#5EEAD4`，警告 `#F6C177`，危险 `#FF8A8A`。
- 文本：主 `#E9EFF8`、次 `#B3BFD1`、弱 `#8A98AD`；全页文本对比度 ≥4.5:1（大标题 ≥3:1）。
- 字体：Inter/系统中文无衬线 + JetBrains Mono/等宽数据；标题紧字距，等宽小标签/ID/指标。
- 形态：细边框 `rgba(255,255,255,.075)`、14–18px 圆角、玻璃面板、轻内高光、克制动效；`prefers-reduced-motion` 下关闭位移/过渡。
- 布局：桌面侧栏 244px + 主区 + 右侧工作台；1024–1199 闸门两栏+决定整行；≤1023 抽屉；≤420 保留紧凑首屏与 40px 动作按钮。

## 3. 实现映射

- 离线 Harness 主题：`src/ui/harness.css`（覆盖层）+ `src/ui/harness-template.html` + `scripts/build_harness.mjs` → `release/study-agent-harness.html`（复用同一 `src/ui/app.js` 与 Harness 运行时，功能/aria/测试钩子不变）。
- 云端前端：`web/styles.css` 重写为暗色 Harness 主题，`web/template.html` 仅改 color-scheme/theme-color；`release/study-agent-cloud.html` 重建。
- G3 落地页：`site/index.html` 暗色重设计（纯 HTML/CSS、零 JS、零外链、严格 CSP），主 CTA `/harness`，保留 `/study-agent.html` 经典入口与 `/cloud`。
- 校验：`tests/redteam/harness-ui-selftest.mjs`（29/29）、`tests/unit/build-harness.test.js`、`tests/unit/t29b-web-build.test.js`、`g3_material_check.mjs --strict`（25/25）、`t30b-site-chrome.mjs`（exit 0）、全量 Node 292/292。
- Wave 2（2026-12-20）：工作台展开时闸门容器查询自动两栏+决定整行；320 composer 重排/欢迎区行高；1440 编辑级字阶；`⌘K` 命令面板（`src/ui/harness.js`，11 条命令/键盘导航/焦点陷阱）；G3 落地页双 CTA 与标题断行修复；harness-ui-selftest 30/30。
- 兼容：legacy `release/study-agent.html` 699,675 B / `39c4d3fc…13ba` 逐字节不变，既有 386 项红队/73 项 smoke 回归继续针对 legacy 运行。

## 4. 线上部署（2026-12-20）

- 落地页：`https://study.47.114.38.125.sslip.io/` → T-89 本地构建 35,924 B / `f00b948f…6be0`（待部署；线上仍为 T-88 的 `d9261120…cf89`；T-31 时为 36,360 B）。
- Harness 离线工作台：`https://study.47.114.38.125.sslip.io/harness`（及 `/study-agent-harness.html`、`/study-agent.html`）→ T-89 本地构建 817,164 B / `6379f16e…ff12`（待部署；线上仍为 T-86 wave-42 的 816,295 B / `48b9153d…5baf`；T-31 时为 752,107 B）。
- 经典离线版：`https://study.47.114.38.125.sslip.io/study-agent.html` → T-36 起统一为 Harness（T-40 后 774,916 B / `b020b50c…7e5d`）；legacy `release/study-agent.html` 699,675 B / `39c4d3fc…13ba` 仅保留仓库作回归/兼容附件。
- 云端增强：`https://study.47.114.38.125.sslip.io/cloud` → T-89 本地构建 253,013 B / `282e1605…224b`（云端 Harness 外壳 + 右侧工作台 + ⌘K 命令面板；待部署，线上仍为 T-88 wave-44 的 226,246 B / `831d7931…76a2`；T-31 时为 162,885 B；T-41 wave-9 时为 169,571 B / `8f3eb01c…d2f3`）；`llmConfigured=true`（DeepSeek `deepseek-flash`）。
- Caddy 备份：`/opt/caddy/Caddyfile.bak-before-t31-*`；`/opt/caddy/config/study-agent/.backup/`。

## 5. 后续自主迭代建议（T-32+，供 Agent Team 继续）

1. 命令面板（⌘K）与工作区/会话导航：对齐 Qoder/Codex 的“指挥中心”体验，但不新增功能语义、不破坏现有测试钩子。
2. 主题切换（暗/亮）与主题 token 化：把 `harness.css` 抽成可切换主题，保持暗色为默认；补视觉回归截图。
3. 细节打磨：消息流时间线/连接状态、流式输出态、空态插画（CSS/SVG 内联、零外链）、移动端手势/抽屉动效。
4. 2C4G 并发压测与真实三问 E2E、自有域名 HTTPS、视频/截图/Session ID 等提交材料（负责人执行）。

## 6. 参考来源

- Qoder 文档：https://docs.qoder.com/zh/qoder/overview
- TRAE SOLO 模式：https://docs.trae.cn/ide_solo-mode
- OpenAI Codex 应用发布说明：https://openai.com/zh-Hans-CN/index/introducing-the-codex-app/
- DeepSeek Harness 报道：https://36kr.com/p/3938529497562503
- 公开透明页（Harness 特性）：https://www.deepseek.com/en/transparency/index.txt
