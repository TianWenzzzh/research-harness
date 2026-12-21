# T-99 · 顶尖 Harness 交互审计与改进路线（命令面板 / 快捷键 / 历史 / 回放 / 证据链 / 导出）

> 任务：T-99 设计任务（顶尖 Harness 交互审计）。范围：只新增本文件 `design/t-99-top-harness.md`；不改产品代码、测试、`site/`、`release/`、`scripts/`、`server/` 与历史设计文档。  
> 基线：`origin/main` = `3e3c532d9a49b60c9449bea6ff0f9dde75634968`（`3e3c532`，`docs(design): T-98 视觉语言 v3（去 AI 味）规格 (#176)`，2026-12-22 00:15:24 +0800；2026-12-22 `git fetch origin` 后实测）。T-98 实现已在该基线（四份产物指纹与 `docs/qa/t-98-visual-audit.md` 一致）；**T-98.1 未出现在 `origin/main`**（见 §0）。  
> 日期：2026-12-22。环境：Linux 沙箱，Node `v22.23.4`，Chrome `157.0.8103.38`（headless + CDP），无 GitHub 凭据（`gh auth status`：未登录任何主机）。  
> 口径：本文件是**参考调研 + 现状审计 + 交互规格 + 波次路线**，不是工程实现；文中 AC 均未实现、未运行。截图全部来自真实 Chrome/CDP；云端走查使用本地 `createCloudApp` + 本地 fixture（不访问真实外网/模型），**不是真实用户 Session，不作为 G4 Session 台账**。G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 保持 **0/0**；真人测试 **0/0**。

---

## 0. 基线核对与前置差异（先报告）

| 项 | 任务卡 / 预期 | 实际 | 处理 |
|---|---|---|---|
| `origin/main` | 以最新 main 为基线（T-98.1 可能刚合入） | `3e3c532d9a49b60c9449bea6ff0f9dde75634968`（`3e3c532`） | `git fetch origin` 后 `git rev-parse origin/main`；本地 `main` / `HEAD` 同为 `3e3c532` |
| T-98 实现 | 视觉语言 v3 已完成 | `release/study-agent-cloud.html` 342,288 B / `0cea45c5…30eb`；`release/study-agent-harness.html` 956,173 B / `dc82ff88…c69c`；`release/study-agent.html` 699,675 B / `39c4d3fc…13ba`；`site/index.html` 33,048 B / `b2ac05c9…81af` | 与 `docs/qa/t-98-visual-audit.md §4` 逐项一致；本规格以该实现为现状基线 |
| T-98.1 | 可能刚合入 | `git log origin/main` 仅有 `3e3c532`（仓库历史为单提交快照）；`grep -rn "T-98.1\|T98.1"`（排除 `private/`）无命中 | 视为**未合入**；若 T-98.1 后续合入，先核对 `web/styles.css`、`src/ui/harness.css`、`web/app.js`、`src/ui/harness.js` 与 §8 测试锁的冲突后再排 Wave 1 |
| GitHub 凭据 | 无凭据时导出 patch/bundle + sha256 | `gh auth status` 未登录；无 `GH_TOKEN` / SSH 凭据 | 未 push、未开 PR、未跑远端 CI；本地分支 `design/t-99-top-harness`，patch / bundle / sha256 写入共享目录（§10） |
| 本任务改动 | 只写 `design/t-99-top-harness.md` | 仅新增该文件；`private/t-99/**` 为本地证据（`.gitignore` 已忽略，不入库） | 产品代码 / 测试 / `site/` / `release/` / `scripts/` / `server/` / 历史设计文档均未改 |
| 线上与部署 | — | 未部署、未访问线上环境；本任务不涉及部署 | 线上状态以 `docs/qa/t-97-final-audit.md` 为准；本规格不宣称线上已更新 |

---

## 1. 参考调研（2026-12-22，真实 Chrome 157 / CDP）

### 1.1 访问记录与截图

全部用真实 Chrome 157（headless + CDP，桌面 `1440×900` + 移动 `390×844`）只读访问公开页面；截图未修图，保存在本地 `private/t-99/shots/ref/`（不入库）。机器可读记录：`private/t-99/manifests/ref-research.json`（9 个页面、28 张 PNG、每页可见文本样本与交互关键词命中统计；1 条 `consoleErrors: ["Failed to fetch"]`，无页面异常）。

| 参考 | 请求 URL | 最终 URL（实测） | 页面标题（实测） | 截图（本地路径） | 可访问性 / 备注 |
|---|---|---|---|---|---|
| OpenAI Codex | `https://openai.com/codex/` | `https://openai.com/zh-Hans-CN/codex/` | `Codex \| OpenAI 打造的 AI 编码助手 \| OpenAI` | `private/t-99/shots/ref/codex-1440x900-top.png`、`codex-1440x900-scroll.png`、`codex-390x844-top.png` | 可访问；营销页 + 产品界面预览；开发者文档 `developers.openai.com` 返回 403，未纳入 |
| Claude（claude.ai） | `https://claude.ai/` | `https://claude.com/app-unavailable-in-region#_` | `App unavailable in region \| Claude by Anthropic` | `private/t-99/shots/ref/claude-ai-1440x900-top.png`、`claude-ai-1440x900-scroll.png`、`claude-ai-390x844-top.png` | 可访问但区域不可用；**如实记录未看到 claude.ai 产品界面** |
| Claude Code 产品页 | `https://claude.com/product/claude-code` | 同左 | `Claude Code by Anthropic \| AI coding agent and assistant` | `private/t-99/shots/ref/claude-product-1440x900-top.png`、`claude-product-1440x900-scroll.png`、`claude-product-390x844-top.png` | 可访问；含产品界面预览（侧栏 / 线程 / composer） |
| Claude Code 交互文档 | `https://code.claude.com/docs/en/interactive-mode` | 同左 | `Interactive mode - Claude Code Docs` | `private/t-99/shots/ref/claude-docs-interactive-1440x900-top.png`、`claude-docs-interactive-1440x900-scroll.png`、`claude-docs-interactive-390x844-top.png` | 可访问；`/docs/en/keyboard-shortcuts` 与 `/docs/en/slash-commands` 实测 302 到本页 / `/docs/en/skills`；仅作快捷键与命令事实来源 |
| DeepSeek Harness 产品页 | `https://www.deepseek.com/harness/` | 同左 | `DeepSeek Harness｜共探智能上限` | `private/t-99/shots/ref/deepseek-harness-1440x900-top.png`、`deepseek-harness-1440x900-scroll.png`、`deepseek-harness-1440x900-scroll2.png`、`deepseek-harness-390x844-top.png` | 可访问；含桌面端产品界面预览（侧栏 / composer / 工具调用 / diff） |
| DeepSeek Harness 官方仓库 | `https://github.com/deepseek-ai/deepseek-harness` | 同左 | `GitHub - deepseek-ai/deepseek-harness: DeepSeek Harness: Everything is a Plugin. · GitHub` | `private/t-99/shots/ref/deepseek-harness-github-1440x900-top.png`、`deepseek-harness-github-1440x900-scroll.png`、`deepseek-harness-github-390x844-top.png` | 可访问；README 实测：`npx @deepseek-ai/dsh web` 启动 Web UI（默认 `http://127.0.0.1:3080`），developer preview，MIT |
| DeepSeek Harness 文档 | `https://deepseek-harness.github.io/deepseek-harness/` | `https://deepseek-harness.github.io/deepseek-harness/guide/quickstart` | `使用 Web UI \| DeepSeek Harness` | `private/t-99/shots/ref/deepseek-docs-1440x900-top.png`、`deepseek-docs-1440x900-scroll.png`、`deepseek-docs-390x844-top.png` | 可访问；Web UI 指南（配置模型 → 选择工作区 → 运行任务 → 审批） |
| Trae | `https://www.trae.ai/` | 同左 | `TRAE - Collaborate with Intelligence` | `private/t-99/shots/ref/trae-1440x900-top.png`、`trae-1440x900-scroll.png`、`trae-390x844-top.png` | 可访问；当日页面仅导航 + 标题 + `Download TRAE` + `TRAE Web`，**未看到产品界面预览**，不据此推断交互 |
| Qoder | `https://qoder.com/` | `https://qoder.com/zh` | `Qoder - AI 智能编程助手 \| 智能体自主开发平台` | `private/t-99/shots/ref/qoder-1440x900-top.png`、`qoder-1440x900-scroll.png`、`qoder-390x844-top.png` | 可访问；含产品界面预览（侧栏 / 任务 / 快捷键提示 / 审批） |

> 外部页面内容会随时间变化；本记录只对 2026-12-22 当日快照负责。未访问需登录的产品内部界面；未复制任何品牌资产、图标、字体或文案进仓库。

### 1.2 交互模式提炼（按维度；只写页面/文档实测所见）

| 维度 | 参考实测（来源与证据） | 对研枢的启示 | 不照搬 / 边界 |
|---|---|---|---|
| 命令面板与可发现性 | Claude 文档：输入 `/` 触发命令/技能、`@` 触发文件路径补全、输入框为空时 `?` 打开快捷键帮助面板、文档站顶栏 `Search… Ctrl K`；DeepSeek 产品预览 composer 占位符明示「描述你想要构建的内容，/调用指令，@文件或对话」；Qoder 侧栏直接标注「新任务 ⌘N」「搜索 ⌘G」与 `Ctrl+1…6`；Codex 产品预览未见命令面板，但空态有「What should we build?」+ 3 条建议任务。 | 命令面板入口要**一直可见**（我们已有 ⌘K 按钮），但覆盖要全、搜索词要能命中「导出/回放/审稿/决定/页签/帮助」；把快捷键提示放在用户会看的位置（按钮、空态、帮助浮层），而不是只藏在 footer。 | 不引入 `/` 斜杠命令解析或 `@` 文件引用（离线无文件系统上下文；会扩大范围）；不抄品牌命令命名。 |
| 快捷键与键盘优先 | Claude 文档实测：`?` 帮助、`Ctrl+O` 转录/详情视图、`Ctrl+R` 历史反向搜索、`Esc Esc` 回退/检查点菜单、`Up/Down` 历史、`Tab` 接受补全、`Shift+Tab` 权限模式、`Ctrl+T` 任务清单、`Ctrl+G` 外部编辑器；转录视图内 `?`、`{`/`}` 上/下一个用户提示、`[` 写入 scrollback、`v` 编辑器、`q` 退出；`Ctrl+K` 在文档站为搜索。Qoder 侧栏 `⌘N` / `⌘G` / `Ctrl+1…6`；DeepSeek 文档：选中工作区前 composer 不可用，需审批的操作先询问。 | 科研 Harness 需要一套**小而稳**的全局键：`⌘/Ctrl+K` 命令、`?` 快捷键帮助、`Esc` 关闭/返回、`↑↓` 选择、`Enter` 执行/提交、`Shift+Enter` 换行、工作台页签 `←/→/Home/End`、调宽 `←/→/Home/End/Enter`、闸门文本框 `Ctrl/Cmd+Enter` 确认；帮助里只列真实存在的键。 | 不做终端 readline/vim 模式、shell 模式（`!`）、语音、图片粘贴、外部编辑器；不把编码 Agent 的权限模式照搬成我们的闸门语义。 |
| 会话 / 运行历史 | Claude 产品预览侧栏：`New / Projects / Artifacts / Customize / More` + `Pinned / Scheduled / Recents`（Recents 行带状态点）；Codex 产品预览：左侧任务列表 + `Projects` 分组（iOS / Miniapp / Superapp）；DeepSeek 产品预览：`新会话`、`插件`、`自动化任务`、`工作区`（含添加/搜索图标）与工作区下会话列表；Qoder 产品预览：侧栏 `新任务 ⌘N / 自动化 / 搜索 ⌘G / 本机工作区` + 工作区分组任务列表 + `需要你`（Ctrl+5）注意力入口 + 顶部状态「运行中 / 自动审批 / 模型 / 分支 / 5%」。 | 科研 Harness 应有：**最近运行列表**（问题摘要、时间、状态、是否完成/失败、是否需要你处理）、**「需要你处理」注意力入口**、**只读回看/切换**；离线只在当前标签页内存保留最近运行，云端只在匿名会话内列出服务端已有运行。 | 不做账号、云同步、多人协作、定时/自动化任务、插件市场、IDE 文件树/分支管理；不把「自动审批」当卖点。 |
| 回放 / 检查点 | Claude：`Esc Esc` 打开 rewind 菜单（基于检查点恢复代码/对话），转录视图支持上/下一个提示跳转与展开全部；DeepSeek 产品预览：`已思考` 可折叠、`已完成工作` 可折叠、开发者工具截图展示运行轨迹/日志与右侧检查面板、代码 diff 带 `+ / −` 行号。 | 科研 Harness 的回放应是**只读复算核对 + 定位**：展示回放一致/差异摘要、真实事件/步骤时间线、上/下一个定位点、一键跳到运行轨迹 / 证据 / 主张 / 审稿发现 / 决定 / 导出文件；保留「回放只读，不修改当前运行」说明。 | 不做代码回退/改写、不做可编辑 checkpoint 恢复、不做 diff 合并；不做时间旅行式修改运行状态。 |
| 引用 / 证据定位 | 参考产品均为编码 Agent：Claude 用折叠工具行（`Read 3 files, searched the checkout flow`）与 diff 审查，Codex 强调「review results in one place / code review surfaces findings」，DeepSeek 营销称「查资料、核对信息，给出有来源的结论」但产品预览未展示证据卡；均无「证据卡—主张—审稿—决定」结构。 | **这是科研 Harness 的差异化主场**：保留并强化现有 claim↔evidence↔finding↔decision 双向定位、复制引用、返回条、高亮；补齐到导出与回放的链路、回退栈与面包屑。 | 不把代码 diff/文件引用当作证据卡替代；不引入相似度猜测引用；不照搬「自动审查 PR」文案。 |
| 工作台密度 | Claude 产品预览：侧栏约 260px，线程内工具调用折叠成一行，composer 底部一行放 `+ / Auto / Opus / Extra high`；DeepSeek：侧栏 229px，消息内「已思考」折叠，工具调用与 diff 行内展示；Qoder：侧栏 229px，任务行紧凑、状态与进度在标题行。 | 我们的密度问题不在字号（T-98 已统一 13px 正文 / 12px 辅助），而在**首屏信息排序与折叠**：闸门/导出等「需要我行动」的卡片不应被进度、来源、模型建议压到首屏之外；长说明/技术细节应折叠；320 入口与顶栏需压缩。 | 不抄参考站的深色主题/大标题/营销首屏；不引入外链字体/图标；不新增渐变/阴影（T-98 禁止清单继续生效）。 |
| 空态 / 错误态 | DeepSeek 文档：全新 Web UI 未选工作区时**会话输入框不可用**，需先「选择工作区」；Codex 空态给出 3 条建议任务；Qoder 输入框占位「一切从这里开始…」；Claude 空态只有输入框。我们的空态：证据「尚无证据卡」、轨迹「尚无运行事件」、产物「尚未导出文件」、命令面板「没有匹配的命令 / 当前状态下没有可执行命令」；错误/降级：云端失败卡有原因 +「修改问题/检索词后重试 / 重试运行 / 导出已有证据」，离线范围守卫有路由回执。 | 空态要回答「下一步做什么」：给出真实可用的下一步按钮/快捷键（例如空证据→去运行；空产物→去导出；空历史→说明仅本次会话）；错误态保留现有原因与恢复动作，并让恢复动作在首屏可达。 | 不预渲染假证据/假事件/假历史来填满空态；空态不写「即将上线」之类占位。 |
| 权限 / 人工闸门 | Claude 权限模式在 composer 底部可见（`Auto`）并可 `Shift+Tab` 切换；DeepSeek composer 显示权限范围「工作区内修改」，需审批的操作先询问；Qoder 显示「自动审批」。我们：人工闸门三动作（接受修改 / 手动改写 / 写理由覆盖）+ 人工覆盖留痕，是科研场景的必需差异。 | 把「等待人工处理」做成首屏可见、可一键直达的状态与动作；在 composer 保留「等待人工处理」提示；不弱化「人工覆盖，不算系统通过」。 | 不把闸门简化成「自动批准」；不引入模型自动决定闸门。 |

### 1.3 借鉴边界

- 只借鉴**交互模式与信息组织**：可见快捷键提示、空态下一步、注意力入口（需要你）、折叠进度/思考、只读回放与定位、首屏行动优先。
- 不复制：任何品牌 logo、图标、插画、字体、文案、配色数值、像素级布局；不引入外链字体/图片/脚本/统计；三端 CSP 与离线约束不变。
- 不扩大范围：不做插件市场、自动化任务、账号/云同步/多人协作、IDE/终端/文件树、模型自动审批、代码回滚。

---

## 2. 现状审计（基线 `3e3c532`）

### 2.1 方法与证据

- 只读源文件：`web/template.html`、`web/styles.css`、`web/app.js`、`src/ui/harness-template.html`、`src/ui/harness.css`、`src/ui/harness.js`、`src/ui/app.js`、`src/ui/styles.css`、`site/index.html`、`scripts/build_*.mjs`、`server/app.js`、`server/http/validate.js`、`server/harness/cloud_runner.js`、`docs/cloud-p1/contracts.md`、`design/t-90/91/92/93/95/96/98-*.md`。
- 真实 Chrome/CDP 现状截图：**154 张**（云端 79、离线 59、落地页 16），4 视口 `1440×900 / 1024×768 / 768×1024 / 320×640`，覆盖入口、运行中、闸门、工作台（证据/筛选/复制/产物/回放）、导出确认/预览、命令面板、侧栏抽屉、失败/降级、无 Key、范围守卫、落地页首屏/整页；**0 console error / 0 page exception**。
- 交互探针（只读 + 本地 fixture）：`private/t-99/scripts/audit-probe.mjs`、`audit-probe2.mjs` → `private/t-99/manifests/audit-probe.json`、`audit-probe2.json`（命令面板逐条命令与 25 个搜索词、快捷键 10 键、4 视口布局/闸门位置、页签/筛选、导出确认、回放定位、320 入口裁切）。
- 截图根目录：`private/t-99/shots/audit/{cloud,offline,landing}/`；补充 5 张：`private/t-99/shots/audit/extra/`。
- 说明：云端截图与探针使用本地 `createCloudApp` + 本地 fixture（OpenAlex/Crossref/arXiv/LLM mock）；不是真实外网检索、不是真实模型、不是真实用户 Session。离线读取 `release/study-agent-harness.html`（`file://`）。落地页读取 `site/index.html`。

### 2.2 覆盖矩阵

| 端 | 状态 | 截图前缀（×4 视口，除注明外） |
|---|---|---|
| 云端 | 入口（含无 Key / Key 弹窗 / 焦点） | `cloud-entry-*`、`cloud-nokey-entry-*`、`cloud-key-modal-*`、`cloud-focus-primary-*` |
| 云端 | 运行中 / 完成 / 失败 / 降级 | `cloud-running-*`、`cloud-done-*`、`cloud-failed-*`、`cloud-degrade-upstream-*` |
| 云端 | 闸门（顶部 / 闸门卡 / 焦点） | `cloud-gate-*`、`cloud-gate-card-*`、`cloud-focus-gate-*` |
| 云端 | 工作台（证据 / 筛选空态 / 命中 / 复制 / 产物 / 侧栏抽屉） | `cloud-wb-evidence-*`、`cloud-wb-filter-empty-*`、`cloud-wb-filter-hit-*`、`cloud-wb-copy-*`、`cloud-wb-artifacts-*`、`cloud-sidebar-drawer-*` |
| 云端 | 导出确认 / 预览 / 命令面板 / 调宽焦点 | `cloud-export-confirm-*`、`cloud-export-preview-*`、`cloud-palette-*`、`cloud-focus-resizer-1440x900.png` |
| 离线 | 入口（欢迎 / 焦点 / 范围守卫） | `offline-welcome-*`、`offline-focus-welcome-*`、`offline-route-guard-*` |
| 离线 | 运行中 / 暂停 / 闸门（顶部 / 闸门卡 / 焦点） | `offline-running-*`、`offline-paused-*`、`offline-gate-*`、`offline-gate-card-*`、`offline-focus-gate-*` |
| 离线 | 工作台（证据 / 筛选 / 复制 / 侧栏抽屉 / 调宽） | `offline-wb-evidence-*`、`offline-wb-filter-empty-*`、`offline-wb-filter-hit-*`、`offline-wb-copy-*`、`offline-sidebar-drawer-*`、`offline-focus-resizer-1440x900.png` |
| 离线 | 导出弹窗 / 预览 / 完成 / 命令面板 | `offline-export-modal-*`、`offline-export-preview-*`、`offline-done-*`、`offline-palette-*` |
| 落地页 | 首屏 / 整页 / 焦点 | `landing-*-first.png`、`landing-*-full.png`、`landing-*-focus-cta.png`、`landing-*-focus-nav.png` |
| 补充（单视口） | 离线 320 入口、离线导出预览、离线产物+回放、云端 1024 闸门卡、云端回放详情 | `extra/offline-entry-320.png`、`extra/offline-export-preview-1440.png`、`extra/offline-artifacts-1440.png`、`extra/cloud-gate-card-1024.png`、`extra/cloud-replay-detail-1440.png` |

### 2.3 关键实测指标（2026-12-22，本机 Chrome 157）

**A. 体积、预算与样式卫生（`node scripts/perf_budget.mjs`，EXIT=0，`ok:true`、`problems:[]`）**

| 产物 | 字节 | gzip9 | 硬预算（字节 / gzip9） | 余量（字节 / gzip9） | 指纹短 | 确定性 / 与 release 一致 |
|---|---:|---:|---|---|---|---|
| `release/study-agent-cloud.html` | 342,288 | 79,439 | 348,170 / 79,449 | 5,882 / **10 B** | `0cea45c5…30eb` | true / true |
| `release/study-agent-harness.html` | 956,173 | 218,928 | 962,086 / 224,933 | 5,913 / 6,005 | `dc82ff88…c69c` | true / true |
| `release/study-agent.html`（legacy） | 699,675 | 162,244 | 699,675 / 162,244 | 0 / 0 | `39c4d3fc…13ba` | true / true（逐字节未变） |
| `site/index.html` | 33,048 | 9,828 | 43,600 / 12,200 | 10,552 / 2,372 | `b2ac05c9…81af` | — |

- CSS 卫生（`perf_budget` 实测）：`web/styles.css` 969 规则 / 重复选择器 595 / 被覆盖声明 1006 / `!important` 23；`src/ui/harness.css` 1059 规则 / 607 / 880 / 26。
- **结论**：云端 gzip9 仅剩 **10 B** 余量；Wave 1 任何新增 CSS/JS 前必须先做无视觉变化的清理（W1-05），否则 `perf_budget` 会硬失败；不得以放宽预算代替清理（如需放宽须走决策卡）。

**B. 布局与闸门可发现性（`audit-probe.json`，等待人工闸门态）**

| 视口 | 云端 topbar / composer | 离线 topbar / composer | 工作台（默认宽，打开后） | 云端闸门位置（`#gateSection` top / 首屏可见） | 离线闸门位置（`#gateCard` top / 首屏可见） | 离线顶部阻断条 |
|---|---|---|---|---:|---|
| 1440×900 | 59 / 165 | 56 / 159 | 348 / 中心 848 | **891px / 9px（≈0%）** | 3865px / 0% | `#alertSlot` top **143px**，「审稿拦下 3 处内容，处理前不能定稿」+「去处理（3）」 |
| 1024×768 | 59 / 190 | 56 / 184 | 360（覆盖式）/ 中心 780 | **909px / 0%** | 4058px / 0% | 同上 |
| 768×1024 | 59 / 250 | 59 / 163 | 360（覆盖式）/ 中心 768 | **1000px / 24px（1%）** | 4359px / 0% | 同上 |
| 320×640 | 57 / 168 | **91** / 103 | 294（覆盖式）/ 中心 320 | **1139px / 0%** | 6694px / 0% | 同上 |

- 云端闸门栅格：1440 三列（363px×3）；1024 两列（346px×2）；768/320 单列。离线无三列栅格，以顶部阻断摘要 + 流内闸门卡呈现。
- 云端 `#cloudStatus` 是 `<span role="status">`（cursor `auto`，不可点）；顶栏与 composer 中**没有**「去处理」类按钮（`gateEntry.jumpBtns: []`）；composer 只显示「等待人工处理 / 请处理人工闸门中的 3 项阻断」。
- 从页面起点按 Tab 到第一个闸门动作按钮的步数（`gateTab`）：云端 **45 / 45 / 39 / 38**；离线 **33 / 33 / 23 / 23**（1440 / 1024 / 768 / 320）。
- 离线点击顶部「去处理（3）」：`#stream.scrollTop` 3521 → 3705，`#gateCard` top 344 → 160，闸门可见 703 / 1459px。

**C. 命令面板与快捷键（`audit-probe*.json`）**

| 项 | 云端 | 离线 | 差距 |
|---|---|---|---|
| 命令定义总数 | 11（`web/app.js:4245-4257`） | 12（`src/ui/harness.js:7-20`） | 两端集合不同 |
| 入口态可用数 | 7 | 9 | 可用性规则不同 |
| 闸门态可用数 | 8（含「处理人工闸门」） | 5（含「处理人工闸门」） | 离线缺工作台直达/回放等 |
| 搜索「导出」 | 1（只命中「打开工作台 · 产物」） | 入口态 0；完成后有「打开导出 / 定稿」 | 云端无导出命令 |
| 搜索「回放」 | **0** | **0** | 两端均无回放命令 |
| 搜索「审稿」/「决定」 | 0 / 0 | 1（切换工作台）/ 0 | 云端无审稿闸门命令 |
| 搜索「历史」「快捷键」「帮助」「预览」「哈希」「复制」 | 全部 **0** | 全部 **0** | 可发现性缺口 |
| 搜索「工作台」 | 3（证据 / 轨迹 / 产物） | 1（切换工作台） | 离线无页签直达 |
| 全局快捷键 | `⌘/Ctrl+K` 切换面板；`Esc` 关面板/弹窗；`↑↓`、`Tab`（输入↔关闭）；页签 `←→ Home End`；调宽 `←→ Home End Enter`（桌面） | 同云端 + 输入框 `Enter` 提交（`src/ui/app.js:3864`）+ 闸门文本 `Ctrl/Cmd+Enter` 确认（`src/ui/app.js:3871`） | 云端输入框 `Enter` 只换行不提交（实测 value 末尾为 `\n`，状态仍「待运行」） |
| 其它键实测（`?`、`/`、`g`、`j`、`k`、`n`、`F1`、`Alt+1`、`Ctrl+/`、`Ctrl+Shift+P`） | 全部无效果（焦点在 `BODY` 时） | 全部无效果 | 无 `?` 快捷键帮助；无页签/闸门直达键 |
| 面板空态 | 「没有匹配的命令」/「当前状态下没有可执行命令」 | 同左 | 无下一步建议/快捷键提示 |
| 面板焦点陷阱 | 输入 ↔ 关闭按钮；打开 `inert` app；Esc 回焦 | 同左 | 基础已可用（T-89/T-96 已测） |

**D. 工作台、导出、回放、历史（`audit-probe*.json` + 截图）**

> 说明：回放对比计数（产物/事件/主张/发现/决定/检查点）来自本地 fixture 的单次运行，会随输入与 fixture 变化；此处只用于说明「有真实回放摘要、但定位目标只有 3 类」，不作为固定数值口径。

| 项 | 云端 | 离线 | 差距 |
|---|---|---|---|
| 顶部页签 | 3 个：证据与主张 / 运行轨迹 / 产物（`web/template.html:224-229`） | 4 个：产物 / 证据与主张 / 审稿闸门 / 运行轨迹（`src/ui/harness.js:1689-1693`） | 云端缺「审稿闸门」；顺序/数量不同 |
| 证据与主张子视图 | 仅证据卡 + 搜索/类别/相关度；无主张子页签 | 有「证据 / 主张」子页签 + 证据搜索/类别/相关度 | 云端缺主张视图；两端均无主张核验状态筛选 |
| 默认打开页签 | 证据与主张（手动 toggle） | 闸门态打开落在「审稿闸门」 | 默认规则需统一 |
| 调宽 | 300–560，默认 348；桌面内嵌、1024–1199 覆盖式 360；键盘 `←→ Home End Enter` | 同左（T-93 已实现） | 基础一致；需补「重置/快捷键提示」可发现性 |
| 导出确认弹窗 | 控件仅 `× / 确认导出 / 取消`；**无预览、无哈希** | 弹窗内有「预览」（34,650 字符）+ 5 处 SHA-256，下载前可见 | 云端缺导出前预览/哈希 |
| 导出后产物 | 3 文件 + SHA-256 + 复制哈希 + 下载；仅 `research-dossier.md` 有「预览」 | 3 文件 + SHA-256 + 复制哈希 + 下载 + 预览 | 云端预览仅 md；两端入口命名/位置不同 |
| 回放块 | 产物页签内「回放记录（只读）」：回放一致 + 对比产物 12 / 事件 56 / 主张 10 / 发现 3 / 决定 3 / 检查点 12；按钮「查看回放详情 / 查看运行轨迹 / 查看证据（3）/ 查看主张（10）」；详情「未发现差异」 | 产物页签内「回放记录（只读）」：回放一致 + 运行 ID + 引擎 + 对比产物 11 / 事件 54；按钮「回放本次运行 / 查看运行轨迹 / 查看证据 / 查看主张」 | 两端定位目标只有 3 类；无事件/步骤时间线、无上/下一个、无 finding/decision/file 定位；回放只在产物页签 |
| 运行历史 | 侧栏仅「新建研究 + 6 Agent」；无列表；`server/app.js` 中 runs 相关路由仅 `POST /api/runs`、`GET /api/runs/:id`、`/events`、`/decisions`、`/export`，无列表接口 | 单次运行；重置/新建清空；无历史列表 | 两端均无运行/会话历史与切换（需决策卡，见 W3-01） |
| 一键链路 | 闸门有「查看证据」「查看主张」；证据卡有「关联主张」「复制引用」；回放可定位 trace/evidence/claims；导出确认缺口不可点 | 同类；另有顶部「去处理」与「查看证据链」 | 缺「决定/审稿 → 导出/回放」直达；多跳无面包屑/回退栈；云端无审稿闸门页签承接 |

**E. 320 入口与首屏（`audit-probe2.json` + 截图）**

| 项 | 实测 | 影响 |
|---|---|---|
| 离线 320 入口 | `#btnQuickProfile` / `#btnLoadDemo` 各 129×149px 并排；`scrollWidth` 140 / 153 > `clientWidth` 127（文字横向裁切）；`#welcomeCard` bottom 786 > 640；composer top 537 | 两个入口文字被裁切，首屏拥挤（`extra/offline-entry-320.png`） |
| 离线 320 topbar | 高 **91px**（折行）；云端 57px | 小屏首屏被顶栏占用过多 |
| 云端 320 入口 | 卡片 296×607，top 179，bottom 786；主 CTA 在首屏内；composer 隐藏（入口态） | 主 CTA 可见；长说明占位偏多 |
| 落地页 | 1440：首屏左文右「Harness 产品缩影」静态示意 + 双入口；320：标题/主 CTA/次入口/缩影依次堆叠，无横向溢出；文档 `overflow` 0 | 入口可用；静态缩影不参与交互（已标注「静态示意 · 非本次运行状态」） |

### 2.4 交互问题清单（按优先级；证据均可复跑）

| ID | 级别 | 问题 | 证据（实测 / 路径） | 影响 | 对应项 |
|---|---|---|---|---|---|
| I-01 | **P1** | 云端等待人工时，闸门卡在首屏之外（top 891–1139px，可见 0–1%），顶栏状态 chip 不可点，页面无「去处理」直达；离线有顶部阻断条 +「去处理（3）」 | `audit-probe.json` 4 视口 `viewports.*.gate`；`audit-probe2.json` `cloud.gateEntry.jumpBtns: []`、`statusCursor: auto`；`cloud-gate-*.png` vs `offline-gate-*.png` | 用户看到「等待人工」却不知道点哪里；首屏 Tab 到闸门需 45 步（云端） | W1-01 |
| I-02 | **P1** | 命令面板覆盖浅且两端不一致：云端 11 / 离线 12；云端缺导出/回放/审稿/决定/页签/帮助；离线缺页签直达/回放/帮助；「回放/历史/快捷键/帮助/预览/哈希/复制」搜索 0 命中 | `audit-probe.json` `*.palette`、`*.paletteGate`；`web/app.js:4245-4257`、`src/ui/harness.js:7-20` | 命令面板像「快捷按钮」而非工作台入口；熟练用户无法只靠键盘走完流程 | W1-02 |
| I-03 | **P1** | 键盘模型不完整/不一致：无 `?` 快捷键帮助；云端输入框 Enter 只换行、离线 Enter 提交；无页签直达键；`?`/`/`/`g`/`j`/`k`/`n`/`F1`/`Alt+1` 均无效果；只显示 ⌘K 与离线 Enter 提示 | `audit-probe2.json` `offline.enterSubmit.route=true` vs `cloud.enterSubmit.value` 末尾 `\n`、`status=待运行`；`shortcuts` 全 false | 键盘优先停留在「能开面板」，未形成可发现、可记忆的键盘路径 | W1-03 |
| I-04 | **P1** | 导出前预览/哈希两端不一致：云端确认弹窗只有「确认导出/取消」，无预览、无哈希；离线弹窗有预览 + 5 处 SHA-256 | `audit-probe.json` `cloud.export`（`hasHashBeforeExport:false`、`hasPreviewBtn:false`）vs `offline.export`（`true/true`）；`cloud-export-confirm-*.png`、`offline-export-modal-*.png` | 云端用户在不可逆导出前无法核对将导出的内容与哈希口径 | W2-02 |
| I-05 | **P1** | 工作台页签/子视图/筛选不一致：云端 3 页签、无审稿闸门页签、无主张子视图；离线 4 页签 + 证据/主张子页签；两端均无主张核验状态筛选；核验状态词云端（已确认/不支持/矛盾）与离线（有依据/无依据/与证据矛盾）不一致 | `web/template.html:224-229`、`src/ui/harness.js:1689-1693`；`audit-probe.json` `cloud.workbench` vs `offline.workbench`；`web/app.js:53` vs `src/ui/harness.js:580-581` | 同一能力两端路径不同；审稿发现/决定只能在主流里找；主张台账难筛选 | W2-01 |
| I-06 | **P1** | 一键链路不完整：决定/审稿/缺口无法直达导出或回放；多跳后只有一个「返回」；回放只定位 trace/evidence/claims 三类；导出确认里的缺口不可点 | `audit-probe.json` `cloud.replay.locate`（trace/evidence/claims）、`offline.replay`；`cloud-export-confirm-*.png` 缺口列表无链接；`web/app.js:3394-3430`、`src/ui/harness.js:994` | 「证据→主张→审稿→决定→导出」需要靠记忆找位置；复核路径断裂 | W2-03 |
| I-07 | **P1** | 无运行/会话历史与切换：侧栏只有「新建研究 + 6 Agent」；云端无 `GET /api/runs` 列表；离线重置即清空；失败/完成后的上一轮无法回看 | `audit-probe.json` `cloud.gate.sidebarText`、`hasRunHistoryList:false`；`server/app.js:250-470` 路由清单；`docs/cloud-p1/contracts.md:15-19` | 无法对比多次运行/回到上一轮；与参考产品的 Recents/Projects/需要你 差距最大 | W3-01（需决策卡） |
| I-08 | **P1** | 320 离线入口文字被裁切（`scrollWidth` 140/153 > `clientWidth` 127）、入口卡 bottom 786 > 640；离线 320 topbar 91px；云端 320 入口卡 bottom 786 | `audit-probe2.json` `offline.entry320`；`audit-probe.json` `offline.viewports.320x640.topbarH=91`；`extra/offline-entry-320.png`、`cloud-entry-320x640.png` | 小屏首屏可读性差；入口文案不完整 | W1-04 |
| I-09 | **P2** | 回放定位偏浅：只有摘要 + 3 个定位按钮；无事件/步骤时间线、无上/下一个定位、无 finding/decision/文件定位；回放只在产物页签；命令面板无回放入口 | `audit-probe.json` `cloud.replay`、`offline.replay`；`extra/cloud-replay-detail-1440.png`、`extra/offline-artifacts-1440.png` | 「可回放」成立，但「回放里定位到某一步/某条决定」体验弱 | W2-04 |
| I-10 | **P2** | 空态多为被动说明：证据/轨迹/产物空态无下一步真实动作；命令面板空态无建议；离线欢迎缺少「先选哪种方式」的快捷键提示 | `cloud-wb-evidence-*.png`、`offline-welcome-*.png`、`audit-probe.json` `palette` 空态 | 新用户不知道下一步；与 DeepSeek「未选工作区前输入框不可用 + 明示下一步」、Codex 建议任务有差距 | W1-02 / W1-04 顺带 |
| I-11 | **P2** | 云端顶栏信息密度偏高：1440 同时放命令、环境徽标、主状态、额度、预算条、隐私、工作台 7 组；离线 320 顶栏折行 91px | `cloud-entry-1440x900.png`、`cloud-gate-1440x900.png`、`offline-welcome-320x640.png`；`web/template.html:46-58` | 视觉噪音；小屏挤压 | W1-04 |
| I-12 | **P2** | 预算余量极小 + 样式债：云端 gzip9 仅剩 10 B；web 重复选择器 595 / 覆盖声明 1006；harness 607 / 880 | `perf_budget.out`、`perf-budget.json` | 任何新功能前必须先清理；否则无法通过硬预算 | W1-05 |
| I-13 | **P2** | 部署口径待核对（非 T-99 改动）：`site/index.html` 的离线入口指向 `/study-agent.html`；`deploy/nginx/study-agent-cloud.conf:29-38` 将其映射到 `release/study-agent.html`（699,675 B legacy），而 `docs/qa/g3-landing-deploy.md:125` T-98 节写 `/study-agent.html` 候选 956,173 B（Harness） | `deploy/nginx/study-agent-cloud.conf`、`docs/qa/g3-landing-deploy.md:122-129`、`site/index.html` | 部署后用户从落地页主 CTA 进入的是 legacy 还是 Harness 存在文档/配置不一致 | 遗留风险 R-05；负责人/工程核对，不在 T-99 修改 |
| I-14 | **P2** | 两端同能力命名/文案未完全统一：页签顺序与数量、回放按钮（「查看回放详情」vs「回放本次运行」）、核验状态词（已确认/不支持/矛盾 vs 有依据/无依据/与证据矛盾）、命令标签（「切换工作台」vs「打开工作台 · …」） | `web/template.html`、`src/ui/harness.js`、`web/app.js:53`、`src/ui/harness.js:580-581` | 用户跨端切换需要重新学习；测试锁分散 | W2-01 / W3-02 一致性锁 |

### 2.5 与参考 Harness 的差距：科研 Harness 应有 vs 编码 Agent 不适用

| 参考能力 | 参考做法（实测） | 对科研 Harness 的判断 | 理由 | 对应 |
|---|---|---|---|---|
| 命令面板 | Claude `/` + `?`；Qoder 侧栏快捷键提示；DeepSeek `/` `@` 提示 | **应有**（沿用 ⌘K，补覆盖 + `?` 帮助） | 科研工作台有多面板/多阶段，键盘入口降低寻找成本 | W1-02 / W1-03 |
| 全局快捷键 | Claude `Ctrl+O/Ctrl+R/Esc Esc/Up/Down`；Qoder `Ctrl+1..6` | **应有（精简版）** | 只保留与本产品真实动作对应的键；不照搬终端编辑键 | W1-03 |
| 会话 / 运行历史 | Claude Recents/Pinned/Scheduled；Codex 任务+Projects；DeepSeek 工作区+会话；Qoder 工作区任务 + 需要你 | **应有**（最近运行 + 需要你 + 只读切换；不含定时/同步/账号） | 科研常需对比多轮问题/数据；离线仅本次会话内存，云端仅匿名会话 | W3-01 |
| 回放 / 检查点 | Claude rewind + transcript viewer；DeepSeek trace/inspector + diff | **应有（只读版）**：回放摘要 + 事件时间线 + 定位；**不做**代码回退/编辑 | 科研要求可复核、可定位到证据/决定；不需要改写历史运行 | W2-04 |
| 引用 / 证据定位 | 编码 Agent 以文件引用/diff 为主，无证据卡结构 | **科研主场，应强化**：证据↔主张↔审稿↔决定↔导出↔回放全链路 | 这是本产品与编码 Agent 的核心差异；不照搬 diff | W2-03 |
| 工作台密度 | 参考侧栏 229–260px、折叠进度、composer 底部模式/模型 | **应有**：折叠长说明、行动卡片前置、320 压缩 | 密度应服务「现在该做什么」；不抄深色/大标题 | W1-04 / W2-01 |
| 空态 / 错误态 | DeepSeek 未选工作区禁用输入并说明下一步；Codex 建议任务 | **应有**：空态给真实下一步；错误保留原因 + 恢复动作 | 降低首次使用卡点；不预渲染假数据 | W1-02 / W1-04 |
| 权限 / 人工闸门 | Claude 权限模式、DeepSeek 审批、Qoder 自动审批 | **已有且应保持**：三动作 + 理由留痕；**不做**自动审批 | 科研结论需人负责；人工覆盖不算系统通过 | 不弱化；W1-01 只做可达性 |
| 多 Agent 并行进度 | Codex 并行 agents；Claude subagent 面板；DeepSeek 子智能体 | **部分适用**：现有 6 Agent 状态列表已够；不做并行调度/子智能体编排 | 底座是确定性 DAG；增加并行会改运行时契约与回放语义，超出 9h 窗口 | 不做 |
| 代码 diff / 文件树 / 终端 | Claude/Codex/Qoder/DeepSeek 均有代码面板 | **不适用** | 科研 Harness 不编辑代码库；草稿 diff 已在 `docs/ideas.md` 记录为未排期想法 | 不做 |
| 插件市场 / 自动化任务 / 定时 | DeepSeek 插件/自动化；Claude Scheduled | **不适用** | 与 `docs/00-brief.md` 非目标冲突（不做多 Agent 市场/运维平台） | 不做 |
| 账号 / 云同步 / 多人协作 | 参考产品均有账号与云端项目 | **不适用** | Brief 非目标；云端保持匿名会话 | 不做（W3-01 仅匿名会话内列表） |

---

## 3. Gap Matrix（能力 / 现状 / 差距 / ROI / 风险）

| ID | 能力 | 现状（证据见 §2） | 差距 | ROI | 风险 | 波次 |
|---|---|---|---|---|---|---|
| G-01 | 等待人工闸门首屏直达 | 云端闸门 top 891–1139px、可见 0–1%；无顶部「去处理」；状态 chip 不可点 | 首屏无行动入口；需滚动/记位置 | **高**：直接决定核心闭环是否卡住 | 低：复用现有 DOM/文案/焦点逻辑；需同步 cloud smoke 与静态测试 | W1-01 |
| G-02 | 命令面板覆盖与可发现性 | 云端 11 / 离线 12；搜索回放/历史/帮助/预览/哈希/复制 0 命中 | 覆盖浅、两端不一致、无帮助/历史/回放 | **高**：一次改动同时提升键盘效率与可发现性 | 低：命令只触发既有真实动作；可用性门控防假命令 | W1-02 |
| G-03 | 全局快捷键与焦点模型 | 仅 ⌘K / Esc / 方向键 / 离线 Enter；无 `?`；云端 Enter 不提交；Tab 到闸门 45/33 步 | 缺帮助面板、提交不一致、无页签直达 | **高**：键盘优先的基础设施 | 中：需测试真实按键；避免与浏览器/输入法冲突；帮助只列真实键 | W1-03 |
| G-04 | 320 入口/顶栏/首屏密度 | 离线入口按钮 129px 宽、文字裁切；离线 topbar 91px；云端入口卡 bottom 786 | 小屏可读性差、首屏被说明占满 | **高**：移动/小窗是评审与演示常见视口 | 低：仅 CSS/轻量 DOM；不得删隐私/边界说明；需重拍 4 视口 | W1-04 |
| G-05 | 工作台页签/子视图/筛选 | 云端 3 页签无审稿闸门/主张子视图；离线 4 页签 + 子页签；无主张状态筛选；核验词不一致 | 同一能力两端路径不同；审稿/决定难集中查看 | **高**：工作台是证据链主舞台 | 中：新增页签/子视图需复用真实 snapshot 数据；T-90/T-92 回归需同步 | W2-01 |
| G-06 | 导出前预览与哈希 | 云端确认弹窗无预览/哈希；离线有预览 + 5 处 SHA-256；云端导出后仅 md 可预览 | 云端不可逆导出前无法核对 | **高**：导出是最终交付物；哈希口径是可信度核心 | 中高：需新增只读 dry-run 契约（不改导出产物、不落盘）；需红队与契约更新 | W2-02 |
| G-07 | 证据↔主张↔审稿↔决定↔导出↔回放一键链路 | 现有单跳交叉定位可用（T-90/T-92 回归通过）；缺到导出/回放直达、多跳回退、缺口可点 | 复核路径需靠记忆；链路断在导出/回放 | **高**：科研 Harness 的核心卖点 | 中：只认真实引用关系；不得猜测；需 T-90/T-92 同步 | W2-03 |
| G-08 | 回放定位 | 回放摘要 + 3 个定位按钮；无时间线/上一下/多目标；只在产物页签 | 「可回放」到「可定位到某一步」之间缺一层 | **中高**：复核与答辩场景常用 | 中：数据源必须真实（replay/events/artifacts）；无差异时如实显示；不修改运行 | W2-04 |
| G-09 | 运行/会话历史与切换 | 单次运行；无列表；云端无 `GET /api/runs`；离线重置清空 | 无法回看/对比/回到上一轮；与参考差距最大 | **中高**：多次运行是真实使用刚需 | **高**：涉及服务端 API、匿名会话数据边界、隐私文案、离线快照语义；必须先决策卡 + 失败测试 + 红队 | W3-01 |
| G-10 | 性能预算与两端一致性锁 | 云端 gzip9 余量 10 B；CSS 重复/覆盖高；核验词/命令/页签/回放按钮命名有差异 | 新功能易被预算卡住；两端漂移无自动锁 | **高（前置）**：决定其他项能否落地 | 低：清理不改视觉；一致性锁只加测试不改行为 | W1-05 + W3-02 |

> ROI 说明：高 = 直接改善核心闭环（入口→运行→闸门→导出→回放）或解锁后续改动；中高 = 明显提升复核/复用效率但需契约或更多测试。风险为工程与口径风险，不代表对用户的成功率。

---

## 4. Top 10 高 ROI 改动与 3 个可独立实现的波次

### 4.1 波次总览

| 波次 | 目标 | 包含项 | 独立交付标准（Wave Exit） | 依赖 / 预算 |
|---|---|---|---|---|
| **Wave 1** | 可发现性、键盘优先、320 密度；先清理预算 | W1-01 闸门直达；W1-02 命令面板覆盖；W1-03 `?` 帮助 + 键盘统一；W1-04 320 入口/顶栏/密度；W1-05 CSS 卫生/预算前置 | 每个 PR 单独可合并；W1 全量后：云端闸门首屏一键直达、两端命令搜索命中一致、`?` 帮助可用、320 入口不裁切、`perf_budget` 通过且余量可容纳 W2 | **W1-05 必须最先合入**（云端 gzip9 仅 10 B）；不改服务端/存储；不改 legacy |
| **Wave 2** | 工作台、导出预览、链路、回放定位 | W2-01 工作台页签/子视图/筛选；W2-02 导出前预览+哈希；W2-03 一键链路+回退栈；W2-04 回放定位增强 | 每个 PR 独立可合并（W2-03/04 可基于现有锚点，不强制依赖 W2-01）；全量后：云端确认可预览、工作台 4 页签同名同序、链路可回退、回放可定位多目标 | W2-02 需 `docs/cloud-p1/contracts.md` 契约更新与红队；W2-03/04 不改运行数据；所有 PR 重跑 T-90/T-92 |
| **Wave 3** | 运行历史与只读切换 + 一致性收口 | W3-01 运行历史/只读切换（决策卡先行）；W3-02 两端一致性锁 + 性能/指纹收口 | W3-01 决策卡获批后实现并过红队；W3-02 不依赖 W3-01，可在 W1/W2 后单独合入 | **W3-01 涉及服务端 API + 隐私口径 + 离线快照，必须先写决策卡**；若负责人不批，W3 只做 W3-02 收口 |

**每个实现 PR 的统一门禁**（先写失败测试；不得删弱断言）：`npm test`、`harness-ui-selftest`、`cloud_ui_smoke`、`t90-crosslink`、`t92-export-replay`、`t30b-site-chrome`、`g3_material_check --strict`、`perf_budget`、`check.mjs`、`privacy_scan.mjs`；重建 `release/*` 后同步 `scripts/g3_material_check.mjs` 锁定指纹、`site/index.html` 中的体积/哈希/测试计数、`docs/qa/g3-landing-deploy.md` 对应记录；`release/study-agent.html` 必须保持逐字节不变（699,675 B / `39c4d3fc…13ba`）；不得引入外链/新依赖/新 CSP 语义。

---

### 4.2 Wave 1 — 可发现性、键盘优先与密度

#### W1-05（先做）· CSS 卫生清理与预算护栏（无视觉变化）

- **问题**：云端 gzip9 79,439 / 上限 79,449（仅 10 B）；web 重复选择器 595 / 被覆盖声明 1006；harness 607 / 880。任何 W1/W2 新增样式都会先撞硬预算。
- **规格**：
  1. 只做**等价清理**：合并/删除完全重复规则、压缩空白、去除被后续同选择器完全覆盖的声明、合并 `:root`；不改选择器命中结果、不改计算样式。
  2. 清理前先落盘「清理前 computed-style 快照」作为对照（本地 `private/`，不入库）；清理后 4 视口关键状态的计算样式（字号、颜色、圆角、边框、布局宽度）与清理前一致。
  3. 不修改 T-98 token/禁止清单；不新增视觉规则。
  4. `perf_budget.mjs` 的字节/gzip 硬上限**不得放宽**；卫生上限按清理后的新实测收紧或保持（先写失败测试再更新锁定值，注明口径）。
- **AC**：
  - `AC-W1-05a`：`node scripts/perf_budget.mjs` → `ok:true`、`problems:[]`；cloud gzip9 ≤ 79,439 且余量 ≥ 800 B（目标 ≥ 1,000 B；以实测为准，不伪造）；harness gzip9 不增加。
  - `AC-W1-05b`：清理前后 4 视口截图/计算样式对比无视觉差异（字体/颜色/圆角/间距/布局关键项一致；0 console error）。
  - `AC-W1-05c`：`web/styles.css` / `src/ui/harness.css` 的 `duplicateSelectors` 与 `overriddenDeclarations` 均低于清理前实测（记录清理前后数值）；`outlineNone:0`、`deadTokens:0` 不变。
  - `AC-W1-05d`：全部现有门禁通过；四份产物指纹变化只来自 CSS 体积变化（legacy 不变）。
- **涉及文件**：`web/styles.css`、`src/ui/harness.css`、`release/study-agent-cloud.html`、`release/study-agent-harness.html`（重建）、`scripts/perf_budget.mjs`（仅卫生上限/注释，如需要）、`scripts/g3_material_check.mjs`、`site/index.html`、`docs/qa/g3-landing-deploy.md`。
- **测试同步**：`scripts/perf_budget.mjs`、`tests/unit/t98-visual-language.test.js`（T-98 禁止清单/字号/圆角/按钮）、`tests/unit/t96-a11y-perf.test.js`、`harness-ui-selftest`、`cloud_ui_smoke`、`t30b-site-chrome`；新增静态测试断言清理后的重复/覆盖计数上限（写失败测试在前）。
- **不得新增假功能**：不得借清理改任何 DOM/文案/交互；不得删除 `!important` 若会改变优先级；不得放宽预算求绿。

#### W1-01 · 云端「待你处理」闸门首屏直达 + 待处理条（G-01）

- **问题**：云端等待人工时闸门 top 891/909/1000/1139px，首屏可见 0–1%；无顶部「去处理」；`#cloudStatus` 不可点；Tab 到闸门 45/45/39/38 步。
- **规格**：
  1. 在云端工作区（`#workspaceView` 内、进度卡之后、其他卡片之前）增加动态「待处理条」容器（如 `#cloudAttention`，复用离线 `#alertSlot` 语义/样式语汇）：仅当存在真实 `open` 且 `severity=blocker` 的 findings 时显示；文案与离线同义同语言：`审稿拦下 N 处内容，处理前不能定稿` + 按钮 `去处理（N）`；N 来自真实 snapshot。
  2. 点击/Enter「去处理（N）」：滚动 `#gateSection` 到视口（`scrollIntoView({block:'start'})` 或居中），把焦点落到第一个未处理 finding 的第一个可用动作按钮（`#decisionForm [data-decision-for] button:not(:disabled)`）；通过现有 announcer 播报（如「已定位到人工闸门，3 项待处理」）。
  3. 无 open blocker 时隐藏；全部处理后隐藏；`run.status` 非 waiting_human 且无 blocker 不显示；失败/降级运行不显示假数量。
  4. 待处理条为真实 `<button>`（非 `span`），可键盘聚焦，触控高度 ≥40px（≤1023），焦点环沿用 v3；`aria-controls="gateSection"`；reduced-motion 下滚动不强制动画。
  5. 顶栏 `#cloudStatus` 保持 `role=status`，不做假按钮；composer 现有「等待人工处理 / 请处理人工闸门中的 3 项阻断」保留。
  6. 不改离线行为（离线已有 `#alertSlot`）；不新增 API/存储。
- **AC**：
  - `AC-W1-01a`：等待人工态 1440/1024/768/320：待处理条在首屏内（top + height ≤ viewport 高度），文案含真实阻断数；`docOverflow=0`；`#cloudAttention` 按钮 ≥40px（≤1023）。
  - `AC-W1-01b`：点击/Enter「去处理（N）」后：`#gateSection` 在视口内（top ≥ 0 且可见高度 ≥ 60% 或闸门卡顶部可见），`document.activeElement` 是 `#decisionForm [data-decision-for] button:not(:disabled)`；announcer 文本包含「人工闸门」。
  - `AC-W1-01c`：全部阻断处理完后待处理条隐藏；无 blocker 的完成态/失败态不显示待处理条；无假数量。
  - `AC-W1-01d`：0 console error / 0 page exception；不写 localStorage/sessionStorage/URL/history；`t90-crosslink`、`t92-export-replay` 全通过。
- **涉及文件**：`web/template.html`（如需要容器占位）、`web/styles.css`、`web/app.js`、`release/study-agent-cloud.html`（重建）。
- **测试同步**：`scripts/cloud_ui_smoke.mjs`（新增待处理条显示/隐藏、点击滚动+焦点、4 视口断言；更新 total 计数）；`tests/unit/t29b-web-build.test.js`（静态类名/文案/aria）；`tests/unit/t98-visual-language.test.js`（新样式无渐变/阴影/大圆角）；`tests/redteam/t97-final-audit.mjs`（若检查 release 指纹/门禁）；`scripts/g3_material_check.mjs`、`site/index.html`、`docs/qa/g3-landing-deploy.md`（指纹/计数同步）。
- **不得新增假功能**：待处理条只在真实 blocker 存在时出现；计数来自 snapshot；不得预置「去处理」按钮或假倒计时；不得把「已处理」显示成系统通过。

#### W1-02 · 命令面板覆盖补齐与两端对齐（G-02）

- **问题**：云端 11 / 离线 12 条命令；云端缺导出/回放/审稿/决定/页签/帮助；离线缺页签直达/回放/帮助；搜索「回放/历史/快捷键/帮助/预览/哈希/复制」0 命中；空态无下一步。
- **规格**：
  1. 建立**共享命令字典**（同一动作两端同名/同 hint/同分组；动作不存在的一端不定义该命令，而不是定义不可用命令）：
     - 运行：`运行 / 继续`、`暂停`（离线）/`暂停 / 继续展示`（云端）、`新建研究`、`载入内置演示`（离线）、`快速画像（本地 CSV）`（离线）、`开始云端研究`（云端入口）、`配置模型 Key`（云端）。
     - 工作台：`打开工作台 · 产物`、`打开工作台 · 证据与主张`、`打开工作台 · 审稿闸门`、`打开工作台 · 运行轨迹`（两端在页签存在后统一；W1 阶段云端先补已有 3 个页签直达 + `处理人工闸门`，离线补 4 个页签直达；`W2-01` 落地后云端补齐 4 页签并自动对齐）。
     - 链路：`导出研究档案`（云端：仅当 `exportEligible` 时可用，打开 `#exportConfirmModal`；离线：仅当可导出/已完成时可用，打开导出弹窗/定稿）；`查看回放`（仅当真实回放存在时可用，打开产物页签并展开/聚焦回放块）；`处理人工闸门`（有 open blocker 时可用，滚动并聚焦决定按钮）。
     - 导航：`聚焦研究问题输入框`、`跳到主内容`。
     - 帮助：`快捷键帮助`（打开 W1-03 帮助浮层；W1-03 未合入前不定义此命令）。
  2. 每条命令的 `available()` 必须检查**真实可见且未禁用的目标**（沿用现有 `targetReady` / `resolveTarget`）；不满足则不显示（不是显示后点不动）。搜索 `keys` 增加同义词：`导出 export 下载 档案`、`回放 replay 校验 一致`、`审稿 闸门 决定 阻断 gate review`、`页签 证据 轨迹 产物 审稿`、`帮助 快捷键 help ?`、`预览 哈希 hash`（仅当对应命令存在）。
  3. 统一分组名与顺序（运行 → 工作台 → 链路/导航 → 配置与隐私 → 演示辅助）；统一空态文案（`没有匹配的命令` / `当前状态下没有可执行命令`）；面板 footer 增加 `? 快捷键` 提示（W1-03 可用时）；不新增 storage。
  4. 搜索命中高亮沿用现有 `<mark class="hp-hit">`；`aria-activedescendant`/`aria-live` 保持。
- **AC**：
  - `AC-W1-02a`：两端在入口/闸门/完成态打开面板，命令 id 集合与可用矩阵符合规格表；同一动作 label/hint/keys 两端一致（用测试断言字典等价）。
  - `AC-W1-02b`：搜索以下词在目标存在时返回 ≥1 条真实命令且可执行：`导出`（仅 eligible 时）、`回放`（仅 replay 存在时）、`审稿`/`决定`、`页签`、`帮助`/`快捷键`（W1-03 后）；目标不存在时返回 0 条或「当前状态下没有可执行命令」。
  - `AC-W1-02c`：任何命令执行后只触发既有真实动作（打开弹窗/页签/滚动/聚焦/导出确认），不写 storage/URL/history，不产生新 API 请求（除既有动作本来会发的）。
  - `AC-W1-02d`：空态、键盘 ↑↓/Enter/Esc、焦点陷阱、`aria-live` 状态文本全部保持；0 console error。
- **涉及文件**：`web/app.js`（`COMMANDS` 约 L4245-4257）、`src/ui/harness.js`（`COMMANDS` L7-20）、`web/styles.css`/`src/ui/harness.css`（footer 提示/新 class 如需）、`web/template.html`/`src/ui/harness-template.html`（如静态 footer 文案）、重建 release。
- **测试同步**：`scripts/cloud_ui_smoke.mjs`（面板搜索新增词、可用矩阵、空态）、`tests/redteam/harness-ui-selftest.mjs`（离线面板标签/分组/搜索/闸门态）、`tests/unit/t29b-web-build.test.js`、`tests/unit/t93-offline-harness.test.js`；新增 `tests/unit/t99-palette-parity.test.js`（先写失败测试：两端命令 id/label/hint 字典对齐、无重复 id、每个命令有 available 门控）；`tests/unit/t96-a11y-perf.test.js`（若改 aria/焦点）；指纹同步。
- **不得新增假功能**：不得出现「历史/回放/导出/预览」等没有真实目标的命令；不得用假 target 或隐藏元素让命令「看起来可用」；不得把「帮助」做成只有标题的空面板（见 W1-03）。

#### W1-03 · 全局 `?` 快捷键帮助 + 键盘提交/焦点统一（G-03）

- **问题**：无 `?` 帮助；云端输入框 Enter 只换行、离线 Enter 提交；无页签直达；`?`/`/`/`g`/`j`/`k`/`n`/`F1`/`Alt+1` 无效；只显示 ⌘K 与离线 Enter 提示。
- **规格**：
  1. 顶栏在 ⌘K 按钮旁增加「?」帮助按钮（两端同位置/同语义；320 可 icon-only，保留 `aria-label="快捷键帮助"`、`title="快捷键帮助（?）"`、`aria-keyshortcuts="?"`、`aria-haspopup="dialog"`、`aria-controls`）。
  2. 全局按 `?`（`Shift+/`）当焦点不在 `input/textarea/select/[contenteditable]` 时，打开「快捷键帮助」只读对话框；在输入框内（含空输入框）按 `?` 正常输入字符，不拦截。说明：Claude 文档采用「空输入时 `?` 打开帮助、有文本时输入 `?`」，本规格选择更保守的「非可编辑元素才拦截」，避免破坏研究问题/闸门理由输入（该差异已在测试中固定）。
  3. 帮助对话框列出**仅真实存在**的键：
     - `⌘K` / `Ctrl K`：打开/关闭命令面板
     - `?`：打开/关闭快捷键帮助
     - `Esc`：关闭面板/弹窗/抽屉，或从工作台返回
     - `↑` / `↓`：在命令面板中选择
     - `Tab` / `Shift+Tab`：移动焦点（弹窗/抽屉内循环）
     - `Enter`：执行选中的命令；在「研究问题」输入框提交运行（云端对齐离线；`Shift+Enter` 换行）
     - `Ctrl/Cmd+Enter`：在闸门理由/改写文本框确认（离线已有；云端如无则只列离线可用项，不得列未实现键）
     - 工作台页签（焦点在页签上）：`←` / `→` / `Home` / `End`
     - 工作台调宽（桌面，焦点在调宽条上）：`←` / `→` / `Home` / `End` / `Enter`
  4. 对话框：`role=dialog`、`aria-modal=true`、标题 + 说明「只列出当前真实可用的快捷键」；打开时 `app` 设 `inert`/`aria-hidden`，焦点进对话框；`Tab` 陷阱；`Esc`/关闭按钮关闭并回焦到触发元素；320 无横向溢出、可滚动；reduced-motion 无动画；不写 storage。
  5. 云端 composer 提交对齐离线：`#cloudQuestion` 上 `Enter`（非 Shift、非 IME composing）触发与点击「运行」相同逻辑（仅在按钮可用时）；`Shift+Enter` 换行；增加可见提示 `Enter 运行 · Shift+Enter 换行`（桌面；320 可缩短为 `Enter 运行` 或收入 placeholder，不得删隐私说明）。
  6. 离线保持现有 Enter/Ctrl+Enter 行为；帮助对话框由 `src/ui/harness.js` 增强层实现（避免改 `src/ui/app.js`）。
- **AC**：
  - `AC-W1-03a`：焦点在 `BODY`/按钮/链接时按 `?` 打开帮助；焦点在 `#questionInput`/`#cloudQuestion` 时按 `?` 输入字符且不打开；帮助按钮点击同样打开。
  - `AC-W1-03b`：帮助内每一条键都在测试中实际触发并验证效果（⌘K、Esc、↑↓、Tab、Enter 提交、Shift+Enter 换行、页签箭头、调宽键、Ctrl/Cmd+Enter）；不存在「列了但没实现」的键。
  - `AC-W1-03c`：云端 `#cloudQuestion` 输入文本按 Enter → 发起真实运行（状态进入运行中/等待人工），`Shift+Enter` → 插入换行且不提交；IME composing 时不提交。
  - `AC-W1-03d`：帮助对话框焦点陷阱、Esc 回焦、`inert`、4 视口无溢出、0 console error、无 storage 写入。
- **涉及文件**：`web/template.html`、`web/styles.css`、`web/app.js`、`src/ui/harness.js`、`src/ui/harness.css`、重建 release。
- **测试同步**：`scripts/cloud_ui_smoke.mjs`（`?`/帮助按钮/Enter 提交/Shift+Enter/Tab 陷阱/回焦）、`tests/redteam/harness-ui-selftest.mjs`（离线 `?`/输入框不拦截/焦点）、`tests/unit/t29b-web-build.test.js`、`tests/unit/t93-offline-harness.test.js`、`tests/unit/t96-a11y-perf.test.js`（焦点/aria/reduced-motion）、新增 `tests/unit/t99-shortcuts.test.js`（帮助列表与实现键一致、云端 Enter 逻辑、无假键）；指纹同步。
- **不得新增假功能**：帮助只列真实键；不得列 vim/readline/`/`/`@` 等未实现键；不得宣称读屏器/合规结论；不得把 `?` 拦截在输入框内。

#### W1-04 · 320 入口 / 顶栏 / 首屏密度修复（G-04）

- **问题**：离线 320 入口按钮 129px 宽，`scrollWidth` 140/153 > `clientWidth` 127（文字裁切），入口卡 bottom 786 > 640；离线 320 topbar 91px；云端入口卡 bottom 786；空态缺下一步。
- **规格**：
  1. 离线 ≤480：`.welcome-entries` 改为单列（每个入口全宽，宽度 ≥ 260px，文字不裁切：`scrollWidth <= clientWidth + 1`）；保持现有 DOM 顺序与 `btnLoadDemo` 主按钮样式（深色），不修改 `src/ui/app.js` 的入口 DOM（用 `harness.css` 覆盖；若需 `order` 调整视觉顺序须保证焦点顺序与视觉一致，或经产品确认后另开任务）。
  2. 离线 320 顶栏压缩到单行 ≤64px：隐藏/折叠次要徽标（如 `LOCAL · HARNESS` 在 ≤480 可隐藏或缩为图标+aria-label），标题不折行，保留 ⌘K、状态 chip、工作台按钮与 ≥40px 命中区；`.topbar` 不再 91px 折行。
  3. 离线 320 入口卡：减少顶部留白/说明行距，使两个入口在 composer top（约 537px）之上完整可见；隐私/边界/能力说明保留但可折成紧凑行（不得删除）。
  4. 云端 320 入口：压缩 `.entry-card` 垂直节奏（padding/行距/说明合并），主 CTA 在首屏 640px 内；保留隐私与边界入口；顶栏保持 ≤64px。
  5. 空态下一步（真实动作，不做假）：证据空态（若有运行按钮可见/可运行状态）提供「运行」按钮或「去运行」焦点链接；轨迹空态说明运行后追加；产物空态在可导出时提供「去导出」按钮；不可用时只保留说明，不显示禁用假按钮。命令面板空态已有文案，可补一行 `按 ? 查看快捷键`（W1-03 后）。
  6. 不改桌面 1440 的既有布局；不改落地页（`site/index.html` 仅同步指纹数字）。
- **AC**：
  - `AC-W1-04a`：离线 320：两个入口 `scrollWidth <= clientWidth + 1`；每个入口宽 ≥260px；入口 bottom ≤ composer top；`.topbar` 高度 ≤64px；`docOverflow=0`；入口/顶栏可聚焦控件触控 ≥40px。
  - `AC-W1-04b`：云端 320：主 CTA 在首屏（top+height ≤ 640）；`docOverflow=0`；顶栏 ≤64px；隐私/边界入口仍可达。
  - `AC-W1-04c`：768/1024/1440 无布局回退（入口卡/按钮/顶栏尺寸不劣化）；reduced-motion 下过渡为 0；0 console error。
  - `AC-W1-04d`：空态按钮只在真实可执行时出现；点击后触发真实动作（运行/导出/打开面板），无假按钮。
- **涉及文件**：`src/ui/harness.css`、`src/ui/harness.js`（如空态增强/装饰）、`web/styles.css`、`web/template.html`（如需空态按钮容器）、`web/app.js`、重建 release。
- **测试同步**：`tests/redteam/harness-ui-selftest.mjs`（320 入口 scrollW/clientW、topbarH、入口位置、空态）、`scripts/cloud_ui_smoke.mjs`（320 入口/顶栏/空态）、`tests/unit/t93-offline-harness.test.js`、`tests/unit/t29b-web-build.test.js`、`tests/unit/t98-visual-language.test.js`（圆角/渐变/阴影/字号约束）、`tests/unit/t96-a11y-perf.test.js`（触控/焦点）；指纹同步。
- **不得新增假功能**：不得删除隐私/边界/口径说明来「压缩」；不得隐藏主 CTA 或入口；不得用占位假数据填充空态；不得改 legacy 文件。

---

### 4.3 Wave 2 — 工作台、导出预览、一键链路与回放定位

#### W2-01 · 工作台 4 页签 + 证据/主张子视图与筛选统一（G-05）

- **问题**：云端 3 页签（无审稿闸门）、无主张子视图；离线 4 页签 + 证据/主张子页签；两端无主张核验状态筛选；核验状态词不一致（云端 已确认/不支持/矛盾 vs 离线 有依据/无依据/与证据矛盾）。
- **规格**：
  1. 统一顶部页签集合与顺序（两端一致）：`产物` / `证据与主张` / `审稿闸门` / `运行轨迹`，带真实计数；云端新增 `审稿闸门` 页签（数据来自真实 `snapshot.findings` 与 `snapshot.decisions`，不新造字段），离线保留现有 4 页签。
  2. 云端「证据与主张」增加「证据 / 主张」子页签（与离线同名同结构，`role=tablist`/`tab`/`tabpanel` 键盘 ←→ Home End）：证据子页签保留现有搜索/类别/相关度筛选；主张子页签列出真实 claims，每条展示核验状态、挂接证据/产物数、关联 finding 数，点击可跳转证据或审稿闸门（沿用 T-90 锚点与高亮）。
  3. 两端主张子页签新增**核验状态筛选**（真实枚举）：`全部` / `已确认`（supported）/ `证据较弱`（weak）/ `需补证据`（needs_evidence）/ `不支持`（unsupported）/ `矛盾`（contradicted）/ `未核验`（not_checked）；选项按真实数据动态显示或全量列出并计数；与证据筛选互不影响；筛选只影响当前视图，不影响导出；不写 storage。
  4. 统一核验状态词：以 T-95 §4.3 为唯一词表（`supported→已确认`、`weak→证据较弱`、`needs_evidence→需补证据`、`unsupported→不支持`、`contradicted→矛盾`、`not_checked→未核验`）；离线 `harness.js` 现有「有依据/无依据/与证据矛盾」改为同一词表，并同步相关测试与文案（先写失败测试）。
  5. 统一默认页签规则（两端相同）：从证据/主张跳转 → 证据与主张（对应子页签）；从轨迹/回放「查看运行轨迹」→ 运行轨迹；从导出/产物 → 产物；从审稿发现/决定/处理人工闸门 → 审稿闸门；手动 toggle 默认 → 证据与主张；关闭再打开保持上次页签（仅内存）。
  6. 调宽保持 300–560 / 默认 348 / 1024–1199 覆盖式 360；在调宽条 `aria-valuetext` 与 title 中保持现有读数；不新增持久化。
- **AC**：
  - `AC-W2-01a`：两端工作台均显示 4 个同名同序页签；计数来自真实数据；键盘 ←→/Home/End 可切换，焦点跟随；`aria-selected` 互斥。
  - `AC-W2-01b`：云端审稿闸门页签展示真实 findings/decisions；点击「去处理」定位到主流对应 `[data-decision-for]` 并聚焦；无 finding 时显示空态（不预渲染假发现）。
  - `AC-W2-01c`：两端主张子页签可按核验状态筛选；计数与显示条数一致；筛选后导出仍包含全部主张（导出不受筛选影响）；无 storage 写入。
  - `AC-W2-01d`：两端核验状态词一致且不含内部枚举；T-90 交叉定位（98 项）、T-92（115 项）回归通过；0 console error。
- **涉及文件**：`web/template.html`（新增审稿闸门面板/子页签/筛选控件）、`web/styles.css`、`web/app.js`、`src/ui/harness.js`、`src/ui/harness.css`、重建 release。
- **测试同步**：`tests/unit/t90-crosslink.test.js`、`tests/unit/t92-export-replay.test.js`、`tests/unit/t93-offline-harness.test.js`、`tests/unit/t29b-web-build.test.js`、`tests/unit/t95-*`（若无则 `t25b-copy-spec.test.js`/新增 `t99-workbench-parity.test.js`）；`scripts/cloud_ui_smoke.mjs`、`tests/redteam/harness-ui-selftest.mjs`、`tests/redteam/t90-crosslink.mjs`、`tests/redteam/t92-export-replay.mjs`；指纹同步。
- **不得新增假功能**：审稿闸门/主张数据必须来自真实 snapshot；不得预置假 finding/claim；不得改变导出内容或运行语义；不得引入相似度关联；筛选不得写入持久化。

#### W2-02 · 导出前预览 + 哈希口径统一（G-06）

- **问题**：云端确认弹窗仅 `× / 确认导出 / 取消`，无预览、无哈希；离线弹窗有「预览」（34,650 字符）+ 5 处 SHA-256；云端导出后仅 `research-dossier.md` 可预览。
- **规格**：
  1. **契约先行**（`docs/cloud-p1/contracts.md` 新增条目，先写失败测试）：新增只读预览能力，推荐 `POST /api/runs/:id/export` 请求体允许 `{ "preview": true }`（`validateExportBody` 白名单仅允许 `preview` 且必须为布尔 `true`；其余字段仍 400），或在既有路径下新增 `POST /api/runs/:id/export/preview`（二选一由工程与红队定，须在契约记录）。前置条件与真实导出一致（`done`、无 open blocker、独立复核通过）；**不写文件、不更新 run.export、不追加 export 事件、不改变 run 状态**；返回 `{ preview: true, exportedAt, files: { name: { sha256, bytes } }, hashes, markdown: { 'research-dossier.md': '…' } }`（至少含 `research-dossier.md` 全文或受控截断说明；其余文件只给哈希/字节，或按同一函数生成后不落盘）。
  2. 云端确认弹窗新增「预览研究档案（只读）」按钮：调用预览接口，在弹窗内（或复用 `#exportPreviewModal` 样式）展示 Markdown 原文预览 + 3 个文件预期字节/字符/SHA-256；加载中/失败有明确状态与重试（失败不得显示假哈希）；关闭预览回到确认弹窗并回焦；不改变「确认导出」才落盘的语义。
  3. 导出后产物区：3 个文件均提供「预览」（至少 Markdown；JSON 可只读展开/折叠或说明不可预览）与完整 SHA-256 + 复制哈希 + 下载；复制失败降级提示沿用现有；预览内容与真实导出文件逐字节一致（测试断言）。
  4. 离线保持现有弹窗预览 + 哈希；统一按钮/标题文案（如 `预览研究档案（只读）`、`确认导出`），统一哈希展示格式（`SHA-256 <64位>`）；离线预览不重新计算导致与下载文件不一致（测试断言 hash 与下载内容一致）。
  5. 不修改导出文件格式、章节、脱敏逻辑；预览接口同样经 `redactor`；不新增存储。
- **AC**：
  - `AC-W2-02a`：云端等待人工/仍有 open blocker 时预览接口返回 409（与导出一致），不落盘；完成且无 blocker 时预览返回 200，`run.export` 仍为 `null`、无新文件、无新增 export 事件。
  - `AC-W2-02b`：预览返回的 3 个文件 SHA-256/字节与随后真实导出一致（同一 fixture 下逐项相等）；`research-dossier.md` 预览文本与下载文件一致。
  - `AC-W2-02c`：云端确认弹窗含「预览研究档案（只读）」；点击后显示预览与哈希；失败时显示错误与重试且不显示假哈希；关闭回焦；焦点陷阱/Esc 正常。
  - `AC-W2-02d`：离线预览与下载哈希一致；两端按钮/哈希格式一致；`t92-export-replay` 115/115 与 `cloud-p1-*` 红队通过；0 console error。
- **涉及文件**：`docs/cloud-p1/contracts.md`、`server/http/validate.js`、`server/app.js`、`server/harness/cloud_runner.js`、`web/template.html`、`web/styles.css`、`web/app.js`、重建 release。
- **测试同步**：先写失败测试：`tests/unit/t29b-server.test.js`（预览不改状态/不落盘/409/哈希一致）、`tests/unit/t92-export-replay.test.js`（弹窗预览/哈希/失败态）、`tests/redteam/cloud-p1-api.mjs`、`tests/redteam/cloud-p1-security.mjs`（跨匿名会话不可预览、无泄漏）、`tests/redteam/cloud-p1-evidence.mjs`（导出证据不变）；`scripts/cloud_ui_smoke.mjs`、`tests/redteam/t92-export-replay.mjs`、`tests/redteam/harness-ui-selftest.mjs`；指纹同步。
- **不得新增假功能**：预览必须由真实导出函数/同一数据生成；不得在前端拼假预览/假哈希；不得因预览写入导出状态/事件/文件；不得放宽导出前置条件；不得改变导出内容。

#### W2-03 · 一键链路与回退栈（证据↔主张↔审稿↔决定↔导出↔回放）（G-07）

- **问题**：现有单跳交叉定位可用，但决定/审稿/缺口无法直达导出或回放；多跳只有一个「返回」；回放只定位 3 类；导出确认缺口不可点。
- **规格**：
  1. 在现有交叉定位（`data-jump-claim`、`data-harness-jump-evidence`、`data-goto-finding`、`data-goto-gate`、`data-copy-citation`、`data-crosslink-back`）基础上，增加**内存回退栈**（最多 8 跳；不写 storage/URL/history）：每次跳转记录 `{kind: claim|evidence|finding|decision|export|replay, id}`；工作台返回条显示 `返回上一步（N）` 或面包屑 `主张 9 › 证据卡 2 › 审稿发现 1`；支持连续返回，关闭工作台清空。
  2. 补链路动作（仅真实关系/状态存在时出现）：
     - 审稿闸门页签/决定卡：`查看证据`、`查看主张`（已有则复用），完成后显示 `查看导出`（跳到产物页签；若尚未导出且 eligible，打开导出确认）；`查看回放`（回放存在时跳到产物页签回放块）。
     - 导出确认弹窗中的未解决缺口条目：若带真实 `claimId`/`evidenceIds`，提供 `查看主张` / `查看证据` 链接（点击前需先关闭确认弹窗并保留可返回路径；无关联 id 则纯文本，不猜）。
     - 回放块：`查看运行轨迹 / 查看证据 / 查看主张 / 查看审稿发现 / 查看决定 / 查看导出文件`（目标存在才显示，W2-04 提供更细定位）。
     - 证据卡/主张卡：在已有「关联主张」「复制引用」旁，若有真实关联 finding/decision，显示 `查看审稿发现 N` / `查看决定 N`。
  3. 所有跳转必须：打开对应页签（必要时）、滚动到真实元素、高亮（沿用 `.is-crosslink-target`/`.crosslink-flag`）、移动焦点到目标（`tabindex=-1` 可聚焦）、播报（沿用 announcer）、提供返回；目标不存在时提示「未找到对应…」且不改变状态。
  4. 云端无审稿闸门页签时（W2-01 未合入）退回跳到主流 `#gateSection` 对应锚点；不强制依赖 W2-01。
- **AC**：
  - `AC-W2-03a`：链路可达：闸门主张 → 证据卡 → 关联主张 → 审稿发现 → 决定 → 产物/导出 → 回放块，每一跳目标存在且焦点/高亮/播报正确；返回栈可逐步回到起点。
  - `AC-W2-03b`：不存在的关联不显示链接；点击无效目标给出明确提示，不跳错、不改数据、不写 storage/URL。
  - `AC-W2-03c`：导出确认缺口带 id 时可跳转对应主张/证据（先关弹窗，Esc/返回可回到导出确认或原位置）；无 id 缺口保持纯文本。
  - `AC-W2-03d`：T-90（98 项）与 T-92（115 项）回归通过；0 console error；320 抽屉模式下跳转自动打开抽屉并可 Esc 返回。
- **涉及文件**：`web/app.js`、`web/styles.css`、`src/ui/harness.js`、`src/ui/harness.css`、`web/template.html`（如需缺口链接容器）、重建 release。
- **测试同步**：`tests/unit/t90-crosslink.test.js`、`tests/unit/t92-export-replay.test.js`、`tests/unit/t93-offline-harness.test.js`、`scripts/cloud_ui_smoke.mjs`、`tests/redteam/t90-crosslink.mjs`、`tests/redteam/t92-export-replay.mjs`、`tests/redteam/harness-ui-selftest.mjs`；新增 `tests/unit/t99-chain.test.js`（回退栈、缺口链接、无关联不显示）；指纹同步。
- **不得新增假功能**：只认真实 id 关系；不做相似度/文本猜测关联；不新增数据字段；不把无关联缺口变成可点；回退栈只内存。

#### W2-04 · 回放定位增强（G-08）

- **问题**：回放只有摘要 + 3 个定位按钮；无事件/步骤时间线、无上/下一个、无 finding/decision/文件定位；只在产物页签；命令面板无回放。
- **规格**：
  1. 回放块保持只读语义与「回放一致/不一致/失败/未检查」真实状态；新增「回放详情」面板（云端现有 `#wbReplayDetail` 扩展；离线复用 `#wbReplayBox`）：
     - 摘要：对比产物/事件/主张/发现/决定/检查点数量（来自真实 replay 数据）；差异列表：有 `differences` 时逐条展示（kind、id、说明）；无差异时明确「未发现差异」；`not_checked`/`failed` 不伪装成一致。
     - 时间线：列出真实事件/检查点（云端来自已加载的 run events / snapshot；离线来自本次运行记录），显示序号、类型（中文词表）、时间、关联产物/主张/发现/决定（有则显示）；不生成不存在的事件。
     - 定位：每条时间线/差异项提供「定位」按钮，跳到运行轨迹对应行/产物/证据/主张/审稿发现/决定/导出文件（有真实目标才可点）；沿用 W2-03 回退栈。
     - 键盘：面板内 `[` / `]`（或 `←`/`→`）上/下一个定位点，`Home`/`End` 首尾；Esc 关闭详情回焦「查看回放详情」；`aria-live` 播报当前定位（如「第 12 / 56 条事件」）；按钮触控 ≥40（≤1023）。
  2. 回放入口统一：产物页签回放块 + 命令面板「查看回放」（W1-02）+ 完成/决定卡「查看回放」（W2-03）；离线「回放本次运行」按钮保持；云端回放仍由服务端完成时同环境复算并持久化，不在前端重跑/修改运行。
  3. 离线：保持现有只读回放结果文本与定位；把「查看运行轨迹/证据/主张」扩展为真实可用的多目标（finding/decision/file 有则显示）；不修改 `src/ui/app.js` 的运行/回放逻辑（增强层只读 DOM/内存状态）。
- **AC**：
  - `AC-W2-04a`：两端回放详情显示真实摘要；有差异时逐条可见；无差异显示「未发现差异」；`not_checked`/`failed` 文案正确且不显示假「一致」。
  - `AC-W2-04b`：时间线条目数 >0 且与真实事件/记录一致（无占位/假事件）；点击定位后目标元素滚动入视口、高亮、焦点落点正确；`[`/`]` 上/下一个生效并播报序号。
  - `AC-W2-04c`：回放定位不修改当前运行/证据/主张/决定/产物；定位到导出文件时只打开产物页签并聚焦对应卡片；关闭详情回焦触发按钮。
  - `AC-W2-04d`：320 详情面板无横向溢出、可滚动、触控 ≥40；0 console error；`t92-export-replay` 通过。
- **涉及文件**：`web/template.html`、`web/styles.css`、`web/app.js`、`src/ui/harness.js`、`src/ui/harness.css`、重建 release；无需新 API（云端事件已有 `/api/runs/:id/events` 与 snapshot）。
- **测试同步**：`tests/unit/t92-export-replay.test.js`、`tests/unit/t93-offline-harness.test.js`、`tests/redteam/t92-export-replay.mjs`、`tests/redteam/harness-ui-selftest.mjs`、`scripts/cloud_ui_smoke.mjs`；新增 `tests/unit/t99-replay-locate.test.js`（时间线数据来源、键盘、无假事件）；指纹同步。
- **不得新增假功能**：时间线只能来自真实事件/检查点；无数据时显示空态/未检查；不得在前端伪造回放一致；不得新增回放修改能力；不得把 `[`/`]` 做成输入框内拦截。

---

### 4.4 Wave 3 — 运行历史与只读切换 + 一致性收口

#### W3-01 · 运行 / 会话历史与只读切换（G-09；决策卡先行）

- **问题**：两端均无运行历史；云端无列表 API；离线重置即清空；无法回看/对比上一轮。
- **决策卡（实现前必须负责人拍板，写入 `docs/03-decisions.md` 只追加）**：
  - 云端是否新增 `GET /api/runs`（仅返回当前匿名 cookie 的 runs；字段：`id / question 摘要（截断） / createdAt / status / degraded / hasExport / needsHuman`；默认最近 10 条；不返回模型 Key/完整上下文；沿用现有匿名会话与留存口径，更新隐私说明）。
  - 离线是否保留「最近 3 次已完成运行」的内存快照（不写 storage；刷新即清空；只读回看，不恢复运行中状态）。
  - 明确不做：账号、跨设备同步、多人共享、删除历史 API（除非负责人要求）。
- **规格（获批后）**：
  1. 侧栏「工作区」下增加「最近运行」列表（两端同名同结构）：每条显示问题摘要（截断 + title 全文）、时间、状态 chip（已完成 / 失败 / 等待人工 / 运行中）、`需要你处理` 标记（有 open blocker 时）；空态文案「暂无历史运行（仅保留本次会话内的运行）」；当前运行高亮 `aria-current`。
  2. 点击历史项：切换为只读回看该运行（云端用既有 `GET /api/runs/:id` + events 快照；离线用内存快照对象重渲染）；顶部显示 `只读回看 · 返回当前运行`；不覆盖/不续跑当前运行；若该运行仍有 open blocker，只读展示不提供新决定（或按契约仅允许对当前运行决定，需在契约写清）；导出仅对该运行已有导出文件可下载，不触发新导出。
  3. 切换期间清空筛选/展开/回退栈；不写 storage/URL/history；`aria-live` 播报「已切换到运行 …（只读）」；`Esc` 或返回按钮回到当前运行。
  4. 命令面板新增「查看最近运行」/「返回当前运行」（W1-02 字典扩展；目标真实存在时可用）。
  5. 隐私文案同步：云端隐私说明增加「匿名会话内历史运行列表用于回看，仅当前匿名会话可见」；离线说明「历史仅保存在本次标签页内存，刷新/关闭即清除」。
- **AC**：
  - `AC-W3-01a`（服务端）：`GET /api/runs` 仅返回当前匿名会话 runs、按时间倒序、默认 ≤10、字段白名单无敏感信息；无 cookie 不返回他人运行；跨匿名会话访问返回空/404；红队 `cloud-p1-security` 新增用例通过。
  - `AC-W3-01b`（云端 UI）：完成 2 次运行后列表出现 2 条；点击切换显示对应问题/产物/决定/导出；「返回当前运行」恢复；只读回看不修改当前运行；等待人工运行显示「需要你处理」并可跳转当前运行闸门（仅当前运行可决定）。
  - `AC-W3-01c`（离线 UI）：完成运行后「最近运行」出现 1 条；重置后再完成 1 次出现 2 条（内存上限 3）；切换只读不改变当前 runtime；刷新页面后清空；不写 storage。
  - `AC-W3-01d`：隐私文案更新；两端命名/空态一致；0 console error；全部既有回归与红队通过。
- **涉及文件**：`docs/cloud-p1/contracts.md`、`server/app.js`、`server/store.js`、`web/template.html`、`web/styles.css`、`web/app.js`、`src/ui/harness.js`、`src/ui/harness.css`、`docs/03-decisions.md`（决策卡记录，由负责人/团队助理追加）、重建 release。
- **测试同步**：先写失败测试：`tests/unit/t29b-server.test.js`（列表作用域/排序/上限/字段）、`tests/redteam/cloud-p1-api.mjs`、`tests/redteam/cloud-p1-security.mjs`（跨匿名隔离）、`tests/unit/t29b-web-build.test.js`、`tests/unit/t93-offline-harness.test.js`、`tests/unit/t92-export-replay.test.js`（只读回看不触发导出）、`scripts/cloud_ui_smoke.mjs`、`tests/redteam/harness-ui-selftest.mjs`、`tests/redteam/t90-crosslink.mjs`、`tests/redteam/t92-export-replay.mjs`、`docs/cloud-p1/contracts.md` 文档锁（`tests/unit/t29a-cloud-docs.test.js` 如有）；指纹同步。
- **不得新增假功能**：历史只来自真实已创建运行；不得预置示例历史/假时间；不得跨匿名会话；不得写 storage/URL；不得把只读回看做成可编辑/续跑；不得引入账号/同步。

#### W3-02 · 两端一致性锁 + 性能/指纹收口（G-10）

- **规格**：
  1. 新增静态/运行时一致性测试（`tests/unit/t99-consistency.test.js`）：两端命令 id/label/hint/分组字典对齐（按能力表）；工作台页签名称/顺序一致；同一动作按钮文案一致（导出确认/预览/复制哈希/返回/去处理/回放定位）；空态文案一致；核验状态词一致；快捷键帮助列表与实现一致；禁止内部枚举/技术标识出现在可见文案（沿用 T-95 词表）。
  2. 性能复测：`perf_budget` 全绿，记录四份产物字节/gzip/指纹与 CSS 卫生前后值；若任一预算超标，先清理而非放宽；`release/study-agent.html` 逐字节不变。
  3. 更新 `site/index.html` 中的体积/指纹/测试计数、`scripts/g3_material_check.mjs` 锁定值、`docs/qa/g3-landing-deploy.md` 记录；不修改历史设计文档。
- **AC**：一致性测试通过；`perf_budget` ok；全部门禁通过；0 console error；legacy 未变；文档/指纹与实际一致（`g3_material_check --strict` 25/25）。
- **涉及文件**：新增 `tests/unit/t99-consistency.test.js`、`scripts/g3_material_check.mjs`、`site/index.html`、`docs/qa/g3-landing-deploy.md`（仅新增记录段）。
- **不得新增假功能**：一致性锁只约束真实行为，不靠删断言/放宽预算求绿。

---

## 5. 重点方向逐项对照（任务卡 4 的 9 项）

| 方向 | 现状（§2 证据） | 目标（本规格） | 对应项 | 验收要点 |
|---|---|---|---|---|
| 命令面板覆盖与可发现性 | 云端 11 / 离线 12；回放/历史/帮助/预览/哈希/复制 0 命中；无页签直达 | 共享命令字典 + 真实可用性门控 + 搜索同义词 + footer `?` 提示 + 空态建议 | W1-02（+ W1-03 帮助命令） | 可用矩阵测试；搜索命中；无假命令 |
| 全局快捷键与焦点 | 仅 ⌘K/Esc/方向键/离线 Enter；无 `?`；云端 Enter 不提交；Tab 到闸门 45/33 步 | `?` 帮助（只列真实键）+ 帮助按钮 + 云端 Enter 提交/Shift+Enter 换行 + 页签/调宽键保持 + 闸门直达（W1-01 缩短到 1 步） | W1-03、W1-01 | 每键实测；焦点陷阱/回焦；4 视口 |
| 运行 / 会话切换与历史 | 单次运行；无列表；云端无 `GET /api/runs`；离线重置清空 | 最近运行列表 + 需要你标记 + 只读回看/返回当前；离线内存 ≤3；云端匿名会话 ≤10 | W3-01（决策卡） | 作用域隔离；不写 storage；只读不触发新导出 |
| 回放定位 | 摘要 + 3 定位按钮；无时间线/上一下/多目标 | 回放详情：真实摘要/差异 + 事件时间线 + `[`/`]` + 定位 trace/evidence/claim/finding/decision/file | W2-04（+ W2-03 回退栈） | 数据真实；无假一致；不改运行 |
| 证据↔主张↔审稿↔决定↔导出一键链路 | 单跳可用；无导出/回放直达；无多跳返回；缺口不可点 | 回退栈/面包屑 + 决定/审稿→导出/回放 + 缺口→主张/证据 + 证据/主张→审稿/决定 | W2-03（+ W2-01 审稿页签） | 全链路可达；无关联不显示；T-90/T-92 回归 |
| 工作台调宽 / 页签 / 筛选 | 调宽两端 300–560 默认 348；云端 3 页签无审稿/主张子视图；无主张状态筛选；核验词不一致 | 两端 4 页签同名同序；证据/主张子页签；证据搜索/类别/相关度 + 主张核验状态筛选；默认页签规则统一 | W2-01 | 计数一致；筛选不影响导出；词表统一 |
| 导出前预览与哈希 | 云端确认无预览/哈希；离线有预览+5 处 SHA-256 | 云端只读 dry-run 预览（不落盘）+ 预期字节/哈希；导出后 3 文件哈希/预览统一；离线保持并统一文案 | W2-02（契约） | 预览不改状态；哈希与真实导出一致；失败不显示假哈希 |
| 云端 / 离线一致 | 页签数/顺序、命令集、回放按钮、核验词、导出预览不一致；320 topbar 57 vs 91 | 同名字典/同结构/同词表/同默认规则；一致性锁测试 | W1-02/04、W2-01/02/03/04、W3-02 | `t99-consistency` 通过；跨端走查 |
| 性能与密度 | 云端 gzip9 余量 10 B；CSS 重复 595/607、覆盖 1006/880；云端首屏被说明/建议占满；离线 320 入口裁切 | 先清理换余量；行动条前置；长说明折叠；320 单列入口 + 顶栏 ≤64；空态给下一步 | W1-05（先）、W1-01、W1-04 | `perf_budget` 通过且余量可容纳 W2；4 视口无裁切/无溢出 |

---

## 6. 口径、禁止项与测试纪律（本规格与后续实现均适用）

1. **只写本设计文件**：本任务不修改产品代码/测试/`site/`/`release/`/`scripts/`/`server/`/历史设计文档；实现任务按 `docs/ownership.md` 与 PR 流程另开任务卡。
2. **不得新增假功能**：不预置假历史/假事件/假证据/假回放/假哈希/假进度；命令/按钮只在真实目标存在且可用时出现；不把「未检查」显示成「一致」；不把「人工覆盖」显示成系统通过；不伪造用户/数据/Session/截图。
3. **口径**：不写绝对化效果承诺、排名、合规认证、人工验收结论；不写任何准确率/提升类数字；不把自动化走查写成人工/辅助技术实测；G1 Gate 未签核、结构化 5 秒 / 60 秒 / T0–T1 保持 0/0、真人测试 0/0 如仓库现状。
4. **先写失败测试**：规则、文案、契约、统计、DOM 契约变化先写失败测试；不删弱既有测试求绿；红队用例由红队维护；契约变更先更新 `docs/contracts.md` / `docs/cloud-p1/contracts.md` 并经团队助理 + 红队确认。
5. **隐私与安全**：不写 localStorage/sessionStorage/Cookie/IndexedDB/URL/history（W3-01 的云端列表仅沿用现有匿名 HttpOnly Cookie 会话，不新增客户端存储）；不把 Key/问题/历史写入持久化位置；不新增外链/统计/字体；CSP 语义不变；不复制参考品牌资产。
6. **预算**：不改硬预算求绿；不引入构建依赖；不修改 `release/study-agent.html` legacy 一个字节；每次重建后同步指纹/体积/测试计数与部署记录。
7. **不直接 push main**：分支 + PR + CI `check`；本任务因无凭据只导出 patch/bundle/sha256。
8. **不代负责人执行**发布、部署、发帖、提交比赛。

---

## 7. 截图与证据清单（本地，不入库）

| 类别 | 路径 | 数量 / 说明 |
|---|---|---|
| 参考调研截图 | `private/t-99/shots/ref/` | 28 张 PNG（9 个页面；Codex / Claude / DeepSeek Harness / Trae / Qoder）；每张对应 §1.1 |
| 参考调研记录 | `private/t-99/manifests/ref-research.json` | 9 站访问结果、最终 URL/标题、可见文本样本、字号/关键词统计 |
| 现状截图（云端） | `private/t-99/shots/audit/cloud/` | 79 张（4 视口 × 入口/运行/闸门/工作台/导出/面板/抽屉/失败/降级等） |
| 现状截图（离线） | `private/t-99/shots/audit/offline/` | 59 张（4 视口 × 欢迎/范围守卫/运行/暂停/闸门/工作台/导出/面板/抽屉） |
| 现状截图（落地页） | `private/t-99/shots/audit/landing/` | 16 张（4 视口 × 首屏/整页/焦点） |
| 补充截图 | `private/t-99/shots/audit/extra/` | 5 张：`offline-entry-320.png`、`offline-export-preview-1440.png`、`offline-artifacts-1440.png`、`cloud-gate-card-1024.png`、`cloud-replay-detail-1440.png` |
| 现状清单 | `private/t-99/manifests/audit-{cloud,offline,landing}.json` | 截图清单、探针、规则使用率、announcements、console/page errors |
| 交互探针 | `private/t-99/manifests/audit-probe.json`、`audit-probe2.json` | 命令面板全量命令/25 词搜索、快捷键 10 键、4 视口布局/闸门位置、页签/筛选、导出确认、回放、320 裁切 |
| 测试输出 | `private/t-99/test-outputs/` | `npm-test.out`、`check.out`、`privacy.out`、`perf-budget.out`、`g3-material.out`、`t30b.out/json`、`harness-ui-report.json`、`cloud-ui-smoke.out`、`t90.json/out`、`t92.json/out` |
| 复跑脚本（本地副本） | `private/t-99/scripts/` | `lib.mjs`、`ref-research.mjs`、`capture-cloud/offline/landing.mjs`、`audit-probe.mjs`、`audit-probe2.mjs`（基于 T-98 走查脚本改输出路径；只读） |

> 关键截图索引：云端闸门首屏问题见 `audit/cloud/cloud-gate-1440x900.png`、`cloud-gate-1024x768.png`、`cloud-gate-320x640.png`；离线顶部阻断条见 `audit/offline/offline-gate-1440x900.png`；导出差异见 `audit/cloud/cloud-export-confirm-1440x900.png` vs `audit/offline/offline-export-modal-1440x900.png`；工作台页签差异见 `audit/cloud/cloud-wb-evidence-1440x900.png` vs `audit/offline/offline-wb-evidence-1440x900.png`；回放见 `audit/extra/cloud-replay-detail-1440.png`、`audit/extra/offline-artifacts-1440.png`；320 裁切见 `audit/extra/offline-entry-320.png`；参考产品见 `shots/ref/deepseek-harness-1440x900-top.png`、`qoder-1440x900-top.png`、`claude-product-1440x900-top.png`、`codex-1440x900-scroll.png`、`claude-docs-interactive-1440x900-top.png`。

---

## 8. 测试计数与验证（2026-12-22 本机实跑）

| 项 | 命令 | 结果 | 输出 |
|---|---|---|---|
| Node 单测 + 红队 | `npm test`（`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`） | **304 / 304 通过**（tests 304 / pass 304 / fail 0 / skipped 0；约 37.2s；EXIT=0） | `private/t-99/test-outputs/npm-test.out` |
| 仓库检查 | `node scripts/check.mjs` | 写入本文件前：`ok:true`、`filesScanned:309`、`privacyFindings:0`、`problems:[]`；写入本文件后复跑：`ok:true`、`filesScanned:310`、`privacyFindings:0`、`problems:[]`（均 EXIT=0） | `private/t-99/test-outputs/check.out`、`check-after.out` |
| 隐私扫描 | `node scripts/privacy_scan.mjs` | 写入本文件前：`ok:true`、`filesScanned:309`、`findings:[]`；写入本文件后复跑：`ok:true`、`filesScanned:310`、`findings:[]`（均 EXIT=0） | `private/t-99/test-outputs/privacy.out`、`privacy-after.out` |
| 性能/预算/确定性 | `node scripts/perf_budget.mjs` | `ok:true`、`problems:[]`；cloud 342,288 B / gzip9 79,439；harness 956,173 / 218,928；legacy 699,675 / 162,244；site 33,048 / 9,828；cloud/harness/legacy `deterministic:true` 且 `matchesRelease:true`（EXIT=0） | `private/t-99/test-outputs/perf-budget.out` |
| G3 材料静态检查 | `node scripts/g3_material_check.mjs --strict` | `ok:true`、total 25 / passed 25 / failed 0（EXIT=0） | `private/t-99/test-outputs/g3-material.out` |
| 落地页 Chrome | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t30b-site-chrome.mjs --report …` | `ok:true`，3/3（`site-chrome-4-viewports`、`site-chrome-csp`、`site-visual-v3`）（EXIT=0） | `private/t-99/test-outputs/t30b.json` |
| 离线 Harness UI 自检 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/harness-ui-selftest.mjs --report …` | **215 / 215 通过**（ok:true，failed:0）（EXIT=0） | `private/t-99/test-outputs/harness-ui-report.json` |
| 云端 UI smoke | `CHROME_BIN=/opt/google/chrome/chrome node scripts/cloud_ui_smoke.mjs` | **113 / 113 通过**（ok:true，suite cloud-p1-ui，failed:0）（EXIT=0） | `private/t-99/test-outputs/cloud-ui-smoke.out` |
| T-90 交叉定位回归 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t90-crosslink.mjs --report …` | `ok:true`；98 通过 / 0 失败 / 2 信息（EXIT=0） | `private/t-99/test-outputs/t90.json` |
| T-92 导出/回放回归 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t92-export-replay.mjs --report …` | **115 / 115 通过**（EXIT=0） | `private/t-99/test-outputs/t92.json` |
| 参考调研截图 | `CHROME_BIN=/opt/google/chrome/chrome node private/t-99/scripts/ref-research.mjs` | 9/9 页面可访问、28 张截图（1 条 `Failed to fetch` console error，0 页面异常） | `private/t-99/manifests/ref-research.json` |
| 现状截图 | `capture-landing.mjs` / `capture-offline.mjs` / `capture-cloud.mjs` | 16 + 59 + 79 = 154 张；0 console error / 0 page exception | `private/t-99/manifests/audit-*.json` |
| 交互探针 | `audit-probe.mjs` / `audit-probe2.mjs` | 完成；0 console error / 0 page exception | `private/t-99/manifests/audit-probe*.json` |
| **未跑** | 本规格各波 AC 的实现验证；W3-01 决策卡；真实外网/真实模型云端走查；部署后公网验收；真人测试（0/0）；读屏器人工走查；真机触屏/跨浏览器 | 未运行，不编造结果 | — |

> 本任务只新增设计文件，未触发既有测试失败；`check`/`privacy` 已在写入本文件后复跑（`filesScanned:310`、0 命中/0 findings）。设计文件本身不含产品实现，故未重跑 Chrome 门禁（其结果对应写入本文件前的同一代码基线 `3e3c532`）。

---

## 9. 遗留风险与决策卡候选

| ID | 级别 | 风险 / 未决项 | 说明 | 建议 |
|---|---|---|---|---|
| R-01 | 基线 | T-98.1 未在 `origin/main` | 实际 head `3e3c532`；若 T-98.1 分支存在并修改了 `web/styles.css` / `src/ui/harness.css` / `web/app.js` / `src/ui/harness.js`，本规格的实测数字（顶栏高度、体积、页签/面板结构）需重跑 §2 脚本核对后再排 Wave 1 | 负责人确认 T-98.1 状态；合入后先复跑 `private/t-99/scripts/audit-probe*.mjs` 与 `capture-*.mjs` |
| R-02 | 预算 | 云端 gzip9 仅剩 10 B | 任何 W1/W2 新增样式/脚本都会先撞硬预算；W1-05 清理是前置；若清理后余量仍不足，需负责人决定是否调整硬预算（不建议）或进一步压缩/拆分 | W1-05 最先合入；每个 PR 实测 gzip 余量；不放宽预算 |
| R-03 | 契约 | 导出预览 dry-run 需新增契约 | `validateExportBody` 目前拒绝任何字段（`server/http/validate.js:189-196`）；需在 `docs/cloud-p1/contracts.md` 明确路径/字段/不落盘/不更新 run.export/不追加事件/哈希一致；红队需验证跨匿名隔离与无副作用 | 决策卡确认方案（`preview:true` 或新路由）；先写失败测试 |
| R-04 | 隐私/范围 | 云端运行历史涉及服务端 API 与匿名会话数据 | 虽 `runs` 表已有 `anon_id` 索引（`server/db.js:47`），但新增 `GET /api/runs` 属于对外 API 与隐私文案变化；离线快照内存上限与只读语义也需产品确认 | 先写决策卡（W3-01）；不获批则只做 W3-02 |
| R-05 | 部署 | 落地页离线入口与部署映射待核对 | `site/index.html` 主 CTA 指向 `/study-agent.html`；`deploy/nginx/study-agent-cloud.conf:29-38` 映射到 legacy `release/study-agent.html`（699,675 B），而 `docs/qa/g3-landing-deploy.md:125` T-98 节写 `/study-agent.html` 候选 956,173 B（Harness） | 负责人/工程在部署前核对实际目标与期望；不在 T-99 修改 |
| R-06 | 口径 | 参考站快照会变化；claude.ai 区域不可用；Trae 当日无产品预览 | 参考结论只对 2026-12-22 快照负责；未看到 claude.ai 产品界面，未据此推断 | 材料引用时标注日期/URL/截图路径；不把参考页内容写成永久事实 |
| R-07 | 人工验收 | 未做真人测试、读屏器人工走查、真机/跨浏览器、部署后公网验收 | 本规格只有自动化 Chrome/CDP 与本地 fixture；G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 0/0 | 材料中保持边界；实现后由负责人安排真人/设备验证 |
| R-08 | 实现范围 | 离线多处增强在 `src/ui/harness.js` 增强层；深层 DOM 改动可能触及共享 `src/ui/app.js` | T-98 R-04 已提示：共享 `app.js` 生成的欢迎 DOM 尽量用 CSS/装饰层覆盖；若 W1-04 需重排入口 DOM 或 W3-01 需多运行快照，需评估是否修改共享层（会影响 legacy 字节不变约束） | 优先 CSS/增强层；必须改共享层时先确认 legacy 构建隔离与测试锁 |
| R-09 | 测试债 | 现有测试锁分散且部分脚本过期（T-97 RISK-05） | `t89-baseline-audit.mjs` 曾因硬编码旧文案/指纹过期（T-98 记录已修到 60/60，本轮未复跑）；`cloud_ui_smoke` 高负载并行时曾偶发时序抖动（T-98 记录） | 实现 PR 逐项同步测试锁；不删弱断言；Chrome 测试串行跑；记录真实输出 |
| R-10 | 凭据 | 无 GitHub 凭据 | 未 push/PR/CI；patch/bundle/sha256 在共享目录 | 有凭据一侧按 Handoff 应用并开 PR |

---

## 10. 交付与 Handoff

- 本文件：`design/t-99-top-harness.md`（唯一入库改动）。
- 分支：`design/t-99-top-harness`（基于 `origin/main` `3e3c532`）；提交只含本文件；`private/t-99/**` 本地证据不入库。
- 共享目录（`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-99/`）：`t-99-top-harness.md`、`t-99-top-harness.patch`（`git am` 可应用）、`t-99-top-harness.bundle`、`sha256sums.txt`、`HANDOFF.md`、`manifests/`、`scripts/`、`test-outputs/`（大体积截图保留在 workspace `private/t-99/shots/`，按需复制）。
- 汇报固定格式：**问题 → 规格/路线图 → 截图路径 → 测试计数（未跑注明）→ 遗留风险**。
- 实现顺序建议：先确认 R-01（T-98.1）与 R-02（预算）→ W1-05 → W1-01 / W1-02 / W1-03 / W1-04（可并行但同文件 `web/app.js` / `src/ui/harness.js` 单写者串行合并）→ W2-01 / W2-02（契约先行）/ W2-03 / W2-04 → W3-01 决策卡 → W3-02 收口。
