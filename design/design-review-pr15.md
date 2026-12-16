# 设计走查记录 · PR #15 / T-07B 生产工作台（C2 还原）

> 评审：产品设计（T-07A） · 日期：2026-12-16  
> 评审对象：PR #15 · 分支 `feat/t-07b-workbench` · head `0f804c5`（`feat(ui): T-07B production Study Agent workbench bound to runtime`）  
> 评审分支：`design/t-07a-review-pr15`（基于 `feat/t-07b-workbench`，**只新增本评审文档**；不改产品代码、不加辅助功能）  
> 对照基准：`design/c2-spec.md`、`design/tokens.json`、`design/brand/logo-mark.svg`、`design/brand/README.md`；构建产物 `release/study-agent.html`（sha256 `fc9d3e57e98520380f713aaf6a178bb8dfaa4c3212a5ee35da6478480054e17f`）。  
> 证据口径：以下截图与数字均来自本轮真实 Chrome 157.0.8103.38（headless + CDP，`file://` 打开 `release/study-agent.html`）实际执行；临时脚本 `/tmp/review-pr15*.mjs` 未入库；截图保存在 `private/review-pr15/`（28 张，**未入库**）。本记录不把设计稿或自检表述为已实现产品/真人验证；**真人测试仍为 0**。

## 0. 结论摘要

**评审结论：Changes requested（需修复后复验）**。整体品牌、C2 结构、7 阶段、Agent 状态、工作台默认收起与数字徽标、三动作人工闸门、真实导出/回放均还原良好；阻断项集中在 **1366×768 人工闸门确认按钮被 Composer 遮挡**、**320px 审稿阻断态关键信息被挤压** 与 **审稿发现未按阻断优先排序**。

| 级别 | 数量 | 编号 | 一句话 |
|---|---|---|---|
| **blocker** | 1 | B1 | 1366×768 点击「手动改写 / 带理由忽略」后，表单被 Composer 遮挡，确认按钮不可见且被覆盖（1440×900 底部亦被裁 7px） |
| **major** | 2 | M1 / M2 | M1：320×640 阻断态顶栏标题仅 53px、审稿发现标题 0–16px（类别/主张不可读）；M2：不阻断的 major 发现排在 3 个 blocker 之前，削弱“哪里要你拍板” |
| **minor** | 6 | m1–m6 | 运行中禁用主按钮 150ms 过渡对比度 1.16:1；320 导出弹窗 manifest 列过窄；导出弹窗“不使用占位”文案；单步/重置演示/示例问题清理与降级不彻底；产物空态“待生成”重复；新增 `gate-rail` 未写入设计规格 |

通过项（细节见 §3）：Study Agent 品牌与方案 A mark、C2 三栏/对话优先布局、7 阶段与 HUMAN_GATE 提示、6 Agent 状态、协作流卡片、Composer、工作台默认收起 + 数字徽标 `3 → 2 → 1 → 隐藏`、审稿阻断/人工闸门三动作/已解决/完成态、真实导出文件与回放一致、静态状态对比度 0 违规、1440/1366/320 无横向溢出、0 外部请求/0 console error、旧品牌与占位清理。

## 1. 评审方法与环境

- 代码/产物对照：`src/ui/template.html`、`src/ui/styles.css`、`src/ui/app.js`、`scripts/build.mjs`、`release/study-agent.html`；与 `design/c2-spec.md`、`design/tokens.json`、`design/brand/logo-mark.svg` 逐项比对。
- 真实 Chrome/CDP 流程（临时脚本，未入库）：
  1. 1440×900：空态 → 单步暂停 → 继续运行 → 手动暂停 → 阻断 → 打开工作台（审稿闸门/证据与主张）→ 接受修改 / 手动改写 / 带理由忽略（三动作）→ 可定稿 → 导出弹窗与真实下载 → Esc 关闭焦点返回 → 回放 → 新建研究（空提交/CSV）→ 空闲工作台；
  2. 1366×768：空态 → 运行至阻断 → 打开工作台 → 人工闸门表单可见性；
  3. 320×640：空态 → 空闲工作台 → 运行至阻断 → 工作台覆盖抽屉 → Agent 抽屉 → 三动作至完成 → 导出弹窗。
- 仓库/构建检查（实际执行，均在 `feat/t-07b-workbench` @ `0f804c5`）：
  - `npm test` → `tests 127 / pass 127 / fail 0`
  - `node scripts/check.mjs` → `{"ok":true,"filesScanned":90,"privacyFindings":0,"dataSource":{"ok":true,"filesVerified":3,"problems":[]},"problems":[]}`
  - `node scripts/privacy_scan.mjs` → `{"ok":true,"filesScanned":90,"findings":[]}`
  - `node scripts/build.mjs --out /tmp/t07b-build.html` → `bytes 460770`，sha256 `fc9d3e57e98520380f713aaf6a178bb8dfaa4c3212a5ee35da6478480054e17f`；与 `release/study-agent.html` **逐字节一致**。
  - `release/study-agent.html` 关键词扫描：`研枢 / 追问 / 最近任务 / 演示占位 / 设计稿占位 / 方向稿 / research-archive / 快捷追问 / btnFollow` 均 0 命中；仍有 `示例问题`、`单步`、`重置演示`（见 m4）。
- 对比度：对可见文本节点按有效背景合成 + WCAG 2.x 公式扫描，阈值 4.5:1（大文本 3:1）；静态状态全部 0 违规，运行瞬间捕获 1 处过渡期违规（见 m1）。

## 2. 缺陷与偏差（期望 vs 实际）

### B1 · blocker · 1366×768 人工闸门表单确认按钮被 Composer 遮挡

- **期望**：点击「手动改写 / 带理由忽略」后，表单完整滚入可视区；文本框与「保存改写 / 确认忽略」按钮均可见、可点（`c2-spec.md` §7 审稿阻断态、§12.1 键盘/可点要求）。
- **实际**：
  - 1366×768：点击「手动改写」后，`.stream` 可视区为 y=180–623；`#gateText` y=573–631（底部 8px 被裁），`#gateConfirm` y=637–664 **完全落在 Composer（top=623）之下**；在确认按钮中心做 `elementFromPoint` 命中 `composer-hint`（被遮挡），鼠标无法直接点击；需手动在流内继续滚动约 60px 才可见。截图：`private/review-pr15/1366-gate-rewrite-form.png`。
  - 1440×900：`#gateText` y=662–720 完整可见，但 `#gateForm` y=632–753、`#gateConfirm` y=726–753，而 `.stream` 底边/Composer 顶边为 746 → 确认按钮底部 7px 被裁。截图：`private/review-pr15/1440-gate-rewrite-form.png`、`1440-gate-ignore-form.png`。
- **原因定位**：点击动作时设置 `view.keepScroll = true` 并 `renderStream()`（`src/ui/app.js:1886-1891`），`renderStream()` 在 `keepScroll` 下保持旧 `scrollTop`（`src/ui/app.js:815-835`）；随后仅 `ta.focus()`，在表单位于折叠线附近时不会保证整张表单（尤其底部确认按钮）进入流视口。
- **复现**：1366×768 打开 `release/study-agent.html` → 点「▶ 运行」等待 `等待人工 · 3 阻断` → 展开/定位 open blocker → 点「手动改写」→ 观察底部：文本框只露上半，保存按钮被 Composer 盖住。
- **建议（设计侧）**：打开闸门表单时按 `#gateForm`/`#gateConfirm` 计算并滚动 `.stream`，保证整张表单位于 `.stream` 可视区内（底部留 8px）；窄高视口下可让确认区随表单紧跟或把表单滚动到顶部对齐。键盘 `Ctrl/Cmd+Enter` 可用，但不能替代鼠标路径。

### M1 · major · 320×640 审稿阻断态关键信息被挤压至不可读

- **期望**：`c2-spec.md` §8 要求 320px 可用；顶栏能识别当前研究任务，审稿发现能读出“阻断类别 / 涉及主张”（如“过度推断 overreach · clm-011”）。
- **实际**（320×640 阻断态，截图 `private/review-pr15/320-blocked.png`、`320-blocked-drawer.png`）：
  - 顶栏 `h1` 可用宽仅 **53px**（`scrollWidth=493 / clientWidth=53`，显示为“在葡萄…”）；阻断态状态芯片宽 112px（x=105–217），工作台入口含徽标宽 88px（x=223–310），将标题挤到约 4 个汉字。空闲态 `h1` 宽 129px 尚可。
  - 审稿发现头行 `.f-title`（`white-space:nowrap; overflow:hidden; text-overflow:ellipsis`，`src/ui/styles.css:300`）：两条 major 的标题宽 **0px**（“无依据 no_evidence · clm-001/002”完全消失）；三条 blocker 的标题宽仅 **16px**（只剩“过…”/“无…”）。头行同时塞入严重级别 tag、`fnd-id`、标题、状态 tag、折叠箭头（`.finding-head` 未换行），信息优先级失衡。
- **复现**：320×640 打开 → 运行至 `等待人工 · 3 阻断` → 查看顶栏标题与人工闸门卡 fnd-001~005 头行；或运行截图中的测量脚本。
- **建议**：≤420px 允许 `.finding-head` 换行（严重级别 + id + 状态一行，标题独占一行）或把状态 tag 移入展开体；顶栏在阻断态允许状态芯片收短（如“待人工 · 3”）/允许标题换行或第二行，优先保证研究问题至少可辨认。页面仍无横向溢出，修复时需保持 `overflowX=0`。

### M2 · major · 审稿发现未按“阻断优先”排序，非阻断 major 占据前两位

- **期望**：审稿阻断/人工闸门的第一眼应直接回答“哪里要你拍板”：blocker 优先展示（`c2-spec.md` §1 信息优先级 ③、§6 审稿 finding / §7 审稿阻断态）。
- **实际**：运行时返回的发现顺序为 `fnd-001 major`、`fnd-002 major`、`fnd-003 blocker`、`fnd-004 blocker`、`fnd-005 blocker`；UI 直接按原序渲染：
  - 对话流 Reviewer 卡与人工闸门卡前两条均为“提示 major · 不阻断”（截图 `1440-blocked.png`、`1366-blocked.png`、`320-blocked.png`）；
  - 工作台「审稿闸门」面板同样先列两条 major 再列 blocker（截图 `1440-blocked-drawer-gate.png`、`1366-blocked-drawer.png`、`320-blocked-drawer.png`）；
  - 相关渲染：`src/ui/app.js:682`、`761`、`1099` 均直接 `findings.map(...)`。
- **影响**：阻断态首屏被两条“不阻断定稿”的提示占位，5 秒扫读时会先看到“提示 major”，需要越过两条才能到红色 blocker；在 320px 上进一步放大长度与首屏压力。
- **建议**：展示层按严重级别稳定排序（`blocker → major → minor`，同级按 id）；或阻断态把非阻断项折叠为一行摘要（“另有 2 条提示项，不阻断”）。不改运行时数据顺序即可在 UI 层完成。

### m1 · minor · 运行中禁用主按钮 150ms 过渡期对比度 1.16:1

- **期望**：禁用态文字对比度 ≥4.5:1（tokens 中禁用态为 `#5d6675` on `#e9edf3` = 4.93:1）。
- **实际**：进入“运行中”瞬间，主按钮文本“运行中…”计算色 `rgb(93,102,117)`、背景仍为 `rgb(29,78,216)` → **1.16:1**；约 150ms 后才过渡为 `#e9edf3`（4.93:1）。截图 `1440-running.png` 可见蓝底灰字；220ms 后复测为正常禁用态。点击继续/暂停时反向过渡同样会产生短暂的“白字 on 灰蓝底”。
- **原因**：`.btn` 的 `transition: background .15s`（`src/ui/styles.css:73,77`），而 `:disabled` 只改背景、文字颜色立即切换（`styles.css:80,87`）。
- **建议**：禁用/启用状态切换不加背景过渡（或同时过渡 `color`，或不把 `background` 列入 transition），保证任何中间帧 ≥4.5:1。

### m2 · minor · 320×640 导出弹窗首条 manifest 描述被挤成窄列

- **期望**：≤420px 下文件名与描述可读、不形成过窄文本列（`c2-spec.md` §8）。
- **实际**：`320-done-modal.png` 中 `research-dossier.md` 占左侧固定宽，描述被挤在约 80px 的右侧窄列里连续折行（首条高度约 170px），三条 manifest 明显失衡；`.manifest li{flex-wrap:wrap}` + `.m-desc{flex:1;min-width:0}` 未让描述换到整行（`src/ui/styles.css:468-470,558-559`）。
- **建议**：≤420px 让 `.m-name` 与 `.m-desc` 各占整行（`.m-desc{flex-basis:100%}`），或把名称与描述上下排列。弹窗本身 288×563、无横向溢出、对比度 0 违规。

### m3 · minor · 导出弹窗仍含“不使用占位”开发期文案

- **期望**：`c2-spec.md` §11 第 10/11 条要求移除设计稿/占位解释性文案，生产文案只描述真实文件。
- **实际**：弹窗副标题为“以下文件由 Study Agent 确定性运行时（schemaVersion 0.2.1 · engine …）生成；点击按钮下载真实文件，**不使用占位**。”（`src/ui/app.js:1519`；截图 `1440-done-modal.png`、`320-done-modal.png`）。文件本身是真实下载（见 §3），但“不使用占位”仍是对开发过程的解释，且触发关键词“占位”残留。
- **建议**：改为产品文案，如“以下文件由 Study Agent 运行时在本地生成，点击按钮下载。”（技术字段可保留或省略）。

### m4 · minor · 非 P0 / 辅助控件清理与降级不彻底，并新增“示例问题”

- **期望**：`c2-spec.md` §11 第 4–6 条：删除快捷追问；单步降级为演示/调试辅助（默认控制行可只保留运行/暂停）；重置演示降级为演示辅助；不新增辅助功能。
- **实际**：
  - 已删除：追问按钮、快捷追问、最近任务、旧占位导出/文件名、硬编码演示数据（通过，见 §3）。
  - **单步**仍以与「暂停」同级的普通按钮常驻控制行（`src/ui/template.html:82`，`src/ui/app.js:1197-1198`），仅靠 `title` 提示“演示/调试辅助”；**重置演示**仍在顶栏（`template.html:46`），仅靠 `title` 提示；两者视觉上未真正降级。
  - **新增“示例问题”chips**（2 个，位于原 quick-row，`src/ui/app.js:71-74,1208-1213`；`template.html:70-74`）：不在 `c2-spec.md` / `tokens.json` 中，属于原“快捷追问”位置的新辅助入口（点击仅填充研究问题，不是聊天追问）；320px 下该行 `scrollWidth 592 / clientWidth 290`，形成内部横向滚动（页面无横向溢出）。截图 `1440-idle.png`、`320-idle.png`。
- **建议**：移除“示例问题”或经设计确认后补入规格与 tokens；把「单步」「重置演示」移入次要菜单/演示模式区域，或在按钮上显性标注“演示辅助”，避免与 P0 主操作同权。若决定保留现状，需在 `c2-spec.md` §11 中改口径并记录决策。

### m5 · minor · 产物面板空态“待生成”重复显示两次

- **期望**：`c2-spec.md` §3.3 产物未生成：行禁用 + 虚线边 + “待生成”。
- **实际**：空态/未生成行同时渲染左侧 meta“待生成”和右侧状态“待生成”（`src/ui/app.js:1008-1009`），截图中每行出现两次“待生成”（`1440-idle-drawer-artifacts.png`、`320-idle-drawer-artifacts.png`）。
- **建议**：未生成时 `.a-meta` 留空或显示“—”，只保留右侧状态；已生成仍显示 `id · 产出 Agent`。

### m6 · minor · 新增 `gate-rail`（HUMAN_GATE 行）未写入设计规格/tokens

- **期望**：C2 规格与 tokens 未定义阶段轨下的额外状态行；布局尺寸以 tokens 为准。
- **实际**：阶段轨下新增一行 `HUMAN_GATE · 人工闸门（REVIEW → FINALIZE 之间）：…`（`src/ui/template.html:59`、`src/ui/styles.css:185-191`、`src/ui/app.js:425-439`），在所有状态常驻，使对话流起始位置由 C2 基准的约 y=131→137（1440×900）、120→127（1366×768）；1366 紧凑高度下仍可见全部 6 Agent、计划卡与主按钮（实测通过）。作用上有利于 D010 口径与“为什么停”，视觉对比度 0 违规、配色使用现有 warn/ok 令牌。
- **建议**：保留则同步写入 `design/c2-spec.md` 与 `tokens.json`（高度 14px、margin-top 6/5、文案与状态）；或仅在 REVIEW/阻断附近显示，减少首屏占用。请设计负责人确认后由工程/设计文档同步，不在本评审分支改产品代码。

## 3. 逐项走查结果（含通过项与证据）

### 3.1 品牌与标识（D014 / D015）— 通过

- 标题 `Study Agent · 科研协作 Harness`；侧栏 `study agent` + 框形 `HARNESS` + 副标 `科研协作 Harness`；主组合 `[mark] study agent [HARNESS]`（截图 `1440-idle.png`、`1366-idle.png`）。
- mark 几何与 `design/brand/logo-mark.svg` 一致：`d="M29.5 9.5H16.75a6.5 6.5 0 0 0 0 13h6.5a6.5 6.5 0 0 1 0 13H10.5"`、`stroke-width=3.4`、两端 `r=2.4`；`currentColor` 计算值 `rgb(15, 23, 42)`（`#0F172A`）；24×24px（≥16–18px），与文字间距 8px、四周留白 ≥6px；无渐变/阴影/多色。
- favicon 为同一 S-Loop 几何（`#0F172A` 单色、data URI，无外链）；`release/study-agent.html` 0 命中旧工作名/方案 B；`logo-mark-b.svg` 未用于生产。

### 3.2 布局与 C2 结构 — 通过（除 m6 记录项）

- 桌面收起：`212px / 1fr`（`#app.wb-closed`，`#workbench display:none`，`aria-expanded=false`）；展开：`212 / 1fr / 348`（`#workbench` 实测 348px，1440/1366 一致）；`#center` 展开后 1440 宽 880px、1366 宽 806px，无挤压。
- 侧栏 212px、内边距/品牌/新建研究/6 Agent/页脚符合 tokens；未出现最近任务列表或追问入口。
- 对话流最大宽 812px（`#streamInner` 实测 772px 内容 + 20px 内边距 = 812px 容器）；Composer 内卡片 812px、输入框初始 42px 高、圆角 12px、阴影 md；1366×768 紧凑高度规则生效（输入框 38px 等），首屏 6 Agent（y=112–331）、计划卡（y=138–444）、主按钮（y=717–750）全部在视口内。
- 工作台展开后 4 个 tab 与面板正常；关闭 × 生效（`closedAfterX=true`）。

### 3.3 7 阶段与 HUMAN_GATE 表达 — 通过

- 7 阶段名称与顺序：界定问题 / 证据侦察 / 研究设计 / 数据分析 / 证据链草稿 / 审稿 / 定稿与导出；`HUMAN_GATE` 未计为第 8 阶段，作为 REVIEW→FINALIZE 之间门控说明。
- 状态：空态 `0/7 完成`；暂停 `1/7 完成` + 阶段 01 done；阻断 `6/7 完成 · 等待人工闸门` + 01–05 done、06 waiting（琥珀）、07 待定；可定稿 `6/7` + 07 ready（绿）；完成 `7/7` + 07 done（✓）。阶段轨、状态芯片、gate-rail 文案一致。
- 审稿阻断时状态芯片 `等待人工 · 3 阻断`（danger）、告警条 `审稿阻断 · 需要你拍板：Reviewer 拦下 2 条主张（3 个阻断项），定稿已暂停。` + `去处理阻断 →`；可定稿 `可定稿 · 阻断已解除` + 成功条与导出按钮；完成 `已完成 · 档案已生成` + 查看导出清单。

### 3.4 Agent 状态 — 通过

- 6 个角色名称/头像齐全（Conductor/Scout/Methodologist/Analyst/Synthesizer/Reviewer）。
- 空态：待命（Conductor 等待开始、Scout 等待证据检索、Reviewer 尚未审稿）；暂停：Conductor `已暂停 · 阶段 2/7`、Scout `已暂停 · 等待继续`；运行：Conductor `正在编排 · 阶段 2/7`（运行点主色 pulse）、Scout `正在检索证据卡并标注相关性`；阻断：Reviewer waiting `等待你处理 3 个阻断`（琥珀点），其余 done 带真实产物 id（如 `art-evidence-set-v1`）；可定稿/完成：Conductor `待定稿 · 等待你导出` / `已完成 · 档案已生成`，Reviewer done。
- 数据来自真实 runtime 快照（产物 ID 随运行生成），非硬编码文案。

### 3.5 协作流卡片 — 通过

- 计划卡（真实范围/交付物/数据与证据/不回答 + 产物 id）、证据卡网格（5 张证据卡，逐张带类别标签：演示语料/真实公开数据）、分析卡（真实 n=395、均值/中位数/标准差、r 与 p、缺失策略与来源）、草稿主张（12 条，带 `supported/weak/阻断` 状态与引用 chips）、审稿卡（blocker/major 发现列表 + 证据跳转）、人工闸门卡（3 个动作 + 结果）、定稿卡（决定摘要 + 导出）；运行中阶段骨架卡三点 typing（截图 `1440-running.png`）。
- 依据：`live` 数据 n=395、r=0.905/0.098/-0.360 等由运行时生成；无旧演示硬编码（`n=395` 与 3 blocker 来自真实数据/规则，不是 `395` 写死在 UI）。
- 阶段 03 无独立消息卡、仅在进度与工作台产物体现：符合 `c2-spec.md` §11 第 16 条允许的取舍。

### 3.6 Composer — 通过（辅助控件见 m4）

- 输入框自增高 42–108px、`focus-within` 主色描边 + 3px 光环；空态可编辑，运行/阻断时禁用（`inputDisabled=true`）；Enter 运行/Shift+Enter 换行；无追问按钮。
- 按钮文案与禁用规则逐态一致：`▶ 运行` → `运行中…`（禁用）→ `▶ 继续` → `等待人工处理`（禁用）→ `定稿并导出` → `重新运行`；暂停在运行中可用、暂停态显示“已暂停”禁用；阻断态暂停/单步禁用；单步非阻断态可用（演示辅助，见 m4）。
- 提示/元信息：`Enter 运行 · Shift+Enter 换行`、`内置演示 · 离线 · 0 模型调用`；无外部字体/模型调用。

### 3.7 右侧工作台抽屉与数字徽标 — 通过

- 默认收起：`#app` 带 `wb-closed`、`#workbench display:none`、`aria-expanded=false`、初始徽标隐藏（1440/1366/320 均验证）。
- 入口可见：1440 空态 72×31px（x=1352–1424）、阻断含徽标 93×31px；1366 空态 72×31、阻断 93×31；320 空态 67×30、阻断 88×30，均在视口内。
- 阻断态徽标：实测 `3`（open blocker=3，major 不计），16×16px、底色 `rgb(180,35,24)`、白字；入口 `aria-label="工作台，3 项待处理"`；处理顺序显示 **3 → 2 → 1 → 隐藏**（accept/rewrite/ignore 各步后实测），可定稿/完成后 `aria-label` 移除、徽标隐藏；不自动展开抽屉（阻断态仍 `wbClosed=true`，`aria-expanded=false`）。
- 打开方式：点击入口展开；点击主张/查看证据/「在证据台账中查看」按上下文展开；阻断后内部默认 tab 为「审稿闸门」（阻断态打开即显示“阻断项已处理 0 / 3 · 等待人工决定”）；4 个 tab 均 `tabindex=0`；× 关闭生效；320 覆盖抽屉宽 294px（x=26–320）、带 scrim、Esc 关闭生效；Agent 抽屉 269px、6 行全部在视口内。
- 空态工作台：产物 0/7、证据 0、闸门 0、轨迹 0；产物行 7 项禁用虚线 + 待生成（重复文案见 m5）；证据/闸门空态文案正确；“回放本次运行”在空态禁用。

### 3.8 审稿阻断 / 人工闸门 / 已解决 / 完成 / 导出 — 通过（缺陷见 B1/M2 等）

- 人工闸门三动作均经真实 runtime 执行并留痕：
  - 接受修改（fnd-003）：toast「已接受建议改写（记录为 accept_fix）」，徽标 `3→2`，芯片 `等待人工 · 2 阻断`；
  - 手动改写（fnd-004）：空内容确认按钮禁用 + 提示「内容不能为空：请输入改写后的主张文本。」；填写后可确认，toast「已保存手动改写（记录为 edit）」，徽标 `2→1`；
  - 带理由忽略（fnd-005）：空理由禁用 + 提示「内容不能为空：请填写忽略理由后确认。」；填写后确认，结果条“人工覆盖 overridden（不算系统通过）· 理由：…”，芯片变 `可定稿 · 阻断已解除`、徽标隐藏、`aria-label` 移除。
- 已解决：阶段 07 ready（绿）、成功条 +「导出研究档案 →」、定稿卡显示 `接受建议 1 条 · 人工改写 1 条 · 带理由覆盖 1 条（人工覆盖 overridden，不算系统通过）；提示项保持 open 披露 2 条（不阻断定稿）`、草稿产物 `art-draft-v2`（新版本新 id）与 `art-dossier-v1`、轨迹 58 条、人工决定 3 条。
- 完成/导出：告警条切换“研究档案已生成：包含 12 条主张、3 条人工决定与运行轨迹”；阶段 7/7 ✓；导出弹窗 manifest 为 `research-dossier.md` / `run-bundle.json` / `trace.jsonl`（均标“真实导出”，无 `research-archive`）；关闭按钮聚焦（`focusId=btnCloseModal`）；Esc 关闭后焦点返回触发按钮（“查看导出清单”）；320 弹窗 288×563、无横向溢出。
- **真实下载验证**：点击 3 个下载按钮，`/tmp/t07b-downloads/` 生成：`research-dossier.md` 29535 bytes、`run-bundle.json` 257513 bytes、`trace.jsonl` 19597 bytes；内容分别以 `# Study Agent 研究档案`、`{"schemaVersion":"0.2.1",...`、`{"seq":1,"type":"run_started",...` 开头；非占位/假下载。
- 回放：运行轨迹面板点击「回放本次运行」显示“回放一致：12 个产物的规范化 payload 与 hash 一致；58 条 SessionEvent 序列一致（engine=study-agent-harness@0.2.1）。”（截图 `1440-trace-replay.png`）。
- 新建研究（P0-5 最小本地实现）：弹窗含研究问题（必填）、粘贴 CSV、粘贴资料/笔记；空提交报错“请输入研究问题（必填）。”并聚焦；填写问题 + 3 行 CSV 后生成“本地基础产物”，带 `用户材料 user_provided` 标签、列画像与描述统计（3 行×2 列；score n=3，均值 73.67），并明确说明完整 7 阶段需补充资料或模型，不伪造证据/引用；关闭后回到“新建研究”。无账号/上传/持久化/模型调用。

### 3.9 字体 / 间距 / 颜色 / 对比度 — 基本通过（m1 例外）

- CSS 变量与 `tokens.json` 一致：`--bg #f4f5f7`、`--surface #ffffff`、`--primary #1d4ed8`、`--brand-ink #0F172A`、`--text #101828`、`--radius 10px`、系统无衬线字体栈；body 13px / 行高 20.15px（1.55）；组件尺寸/圆角/阴影与 tokens 对应；0 外部字体。
- 真实 Chrome 对比度扫描（可见文本，阈值 4.5:1）：

| 视口 / 状态 | 文本节点 | 最低对比度 | 违规 |
|---|---|---|---|
| 1440×900 空态 | 87 | 5.26（“暂停”禁用） | 0 |
| 1440×900 暂停 | 90 | 5.20（`warn` 芯片） | 0 |
| 1440×900 运行中（**进入瞬间**） | 97 | **1.16**（“运行中…”过渡，见 m1） | 1 |
| 1440×900 运行中（220ms 后稳定） | — | 4.93（`#5d6675` on `#e9edf3`） | 0 |
| 1440×900 阻断（抽屉收起） | 287 | 4.93 | 0 |
| 1440×900 阻断（抽屉展开/证据） | 348 / 369 | 4.93 | 0 |
| 1440×900 闸门表单 | 291 | 4.93 | 0 |
| 1440×900 可定稿 | 297 | 5.20 | 0 |
| 1440×900 完成 + 导出弹窗 | 314 | 5.20 | 0 |
| 1366×768 空态 / 阻断 / 抽屉 | 87 / 286 / 347 | 5.26 / 4.93 / 4.93 | 0 |
| 320×640 空态 / 阻断 / 导出 | 114 / 327 / 361 | 5.26 / 4.93 / 5.20 | 0 |

- 关键组合：白字 on 红色徽标 `#b42318` = 6.57:1；主按钮白字 on `#1d4ed8` = 6.70；警告文字 `#b54708` on `#fffaeb` = 5.20；正文 `#101828` on 白 = 17.75；品牌墨色 `#0F172A` on 白 = 17.85。

### 3.10 响应式（1440 / 1366 / 320）— 布局通过，320 内容挤压见 M1

- 1440×900：无横向溢出；侧栏 212、工作台 348、流容器 812；首屏与各状态布局正常。
- 1366×768：无横向溢出；紧凑高度规则生效（`gateRail` y=107–121、流 127–623、Composer 623–768）；6 Agent 全部在视口（y=112–331）、计划卡完整可见（138–444）、主按钮可见（717–750）；阻断态告警条 44px、gate 卡滚动可见。
- 320×640：所有测试状态 `scrollWidth - innerWidth = 0`（空态/暂停/阻断/抽屉/Agent 抽屉/完成/导出弹窗）；阶段轨内部滚动 480/300；顶栏 ☰、状态芯片、工作台入口（含徽标）均可见；覆盖抽屉 294px 与 scrim 正常；Agent 抽屉 269px 6 行全部可见；导出弹窗 288×563 正常；审稿发现与标题挤压问题见 M1。

### 3.11 占位清理与硬编码 — 部分通过（m4/m5 见上）

- 通过：`release/study-agent.html` 0 命中 `研枢 / 追问 / 最近任务 / 演示占位 / 设计稿占位 / 方向稿 / research-archive / 快捷追问 / btnFollow`；无“最近任务”第二条示例；无“追问”输入/离线规则回复；导出为真实下载且文件名与 PRD/contracts 一致；运行数据/统计/证据/主张/finding/产物均由内联 runtime 现算生成（5 证据卡、12 主张、3 blocker + 2 major、58 条事件）；错误路径有“需要补充资料/需要模型”说明，不伪造引用。
- 待处理：`示例问题` chips 为新增非规格入口；`单步` / `重置演示` 仅 title 标注辅助、视觉未降级；产物空态“待生成”重复（m4/m5）。
- 说明：运行时实际产生 5 张证据卡、12 条主张、3 blocker + 2 major（与 C2 稿占位示例的 4/6/2+1 不同），属运行时真实数据差异，不视为硬编码；`c2-spec.md` §4.2/§7.2 的示例数字可在下次文档维护时标注“以运行时为准”。

### 3.12 离线与运行健康 — 通过

- 0 外部网络请求（仅 `file:///.../release/study-agent.html` 本身，无 http/https/字体/图片/脚本请求）。
- 0 JS 异常（`Runtime.exceptionThrown`）、0 console error、0 error 级日志（跨 1440/1366/320 全流程）。
- 构建可复现且 `release/study-agent.html` 与当前源码构建结果逐字节一致；测试 127/127、check/privacy 0 findings。

## 4. 截图清单（`private/review-pr15/`，未入库）

| 分组 | 文件 |
|---|---|
| 1440 主流程 | `1440-idle.png`、`1440-paused.png`、`1440-running.png`、`1440-blocked.png`、`1440-blocked-drawer-gate.png`、`1440-blocked-drawer-evidence.png`、`1440-gate-rewrite-form.png`、`1440-gate-ignore-form.png`、`1440-ready.png`、`1440-done-modal.png`、`1440-done.png`、`1440-trace-before-replay.png`、`1440-trace-replay.png`、`1440-idle-drawer-artifacts.png`、`1440-new-modal.png`、`1440-new-result.png` |
| 1366 | `1366-idle.png`、`1366-blocked.png`、`1366-blocked-drawer.png`、`1366-gate-rewrite-form.png` |
| 320 | `320-idle.png`、`320-idle-drawer-artifacts.png`、`320-blocked.png`、`320-blocked-drawer.png`、`320-agents-drawer.png`、`320-ready.png`、`320-done-modal.png`、`320-done.png` |

## 5. 复验建议与边界

1. **合并前必须修复**：B1（表单确认可见/可点）、M1（320 阻断态标题与 finding 标题可读）、M2（blocker 优先排序）。修复后请在同一分支复跑 1440/1366/320 截图与对比度扫描，由设计复验并在本文件追加记录；本评审分支不修改产品代码。
2. minor 项（m1–m6）建议在 G1 前处理或由设计确认口径（尤其 m4 的“示例问题/单步/重置演示”是否保留需写入 `c2-spec.md`/`tokens.json`；m6 的 `gate-rail` 需回写规格）。
3. 未在本次验证范围（沿用已知边界）：读屏器人工走查、完整 focus trap、真人 5 秒/60 秒测试（0 人）、数据来源/许可证/哈希审计（由工程/红队/产品口径负责）、真实模型适配器（P1）。
4. 本记录仅为设计走查结论，不替代红队/CI 或负责人 Gate 决策；截图仅存 `private/`，不提交仓库。
