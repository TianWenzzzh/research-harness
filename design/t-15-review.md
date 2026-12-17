# T-15D · T-15C 运行前路由 / 首屏双入口 / 证据前台化 视觉与交互走查

> 任务：T-15D（产品设计，P0；只新增评审文档与本地截图，不改产品代码、`tests/`、`src/`）  
> 日期：2026-12-17  
> 分支：`design/t-15d-review`（从评审对象 `b202ce3` 切出）  
> 评审对象：`feat/t-15c-routing-evidence` @ `b202ce3`（PR #41，stack 在 `design/t-15b-routing-evidence-spec` @ `aa31e64` 上）  
> 依据：[c2-spec.md](c2-spec.md) v1.4 §15、[tokens.json](tokens.json) 1.4.0、[t-15b-routing-evidence-notes.md](t-15b-routing-evidence-notes.md)  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP，非模拟 DOM）；视口 1440×900、1366×768、320×640  
> 范围：本轮只新增本评审文档与本地 `private/` 截图/测量记录（`private/` 已 `.gitignore`，不入库）；未改产品代码、`tests/`、`src/`、gate/契约/导出/回放/人工闸门；未新增功能/Agent/Flow；未实现 Composer 居中。  
> 口径：**G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0-T1 仍为 0/0**；不把自动走查写成用户验证或无障碍合规。

## 0. 结论

**结论：需修正（暂不进入红队复验）。**

- 发现：**blocker 0 / major 1 / minor 2**。
- **M-01（major）**：从路由卡点击「打开快速画像（本地 CSV）」打开 `quick` 弹窗时，`openQuickProfileModal()` 会关闭已展开的工作台并重置用户拖宽（实测 `396px → 348px`）；取消/关闭后不恢复。与 §15.2.4 / §15.2.6「不改变……工作台与流内容」「关闭弹窗返回打开前状态与焦点」及 §15.5「工作台 300–560 拖宽……不变」不一致，需工程修正后复核。
- 其余核心项通过：首屏双入口等权并列与 320 单列、Composer 底部停靠、F-04 逐字保留、四类路由与下一步/焦点/aria 播报、非可运行类保持「待运行 · 0 / 7 完成」、证据前台化真值核对、0 外链 / 0 console error / 0 存储、三视口对比度 0 违规。
- 修正 M-01（建议同时处理 m-01、m-02）后，按本文件复测点复核，即可明确写「视觉走查通过，允许进入红队复验」。当前**不能**写通过。

## 1. 发现清单（blocker / major / minor）

| 编号 | 级别 | 位置 | 期望（规格） | 实际 | 复现 / 证据 |
|---|---|---|---|---|---|
| **M-01** | **major** | 路由卡 →「打开快速画像（本地 CSV）」；`src/ui/app.js` `openQuickProfileModal()` L2507–2521、`closeNewModal()` L2523–2534 | §15.2.4：`local_profile` 在主界面之外以弹窗运行，「不改变主流程状态、状态芯片、进度、工作台与流内容；关闭弹窗返回打开前状态与焦点」；§15.2.6 关闭/取消焦点返回触发按钮；§15.5 工作台 300–560 拖宽与默认收起不变；T15B-D2 复用 `quick` 模式不改变侧栏既有行为 | 1440×900 实测：先在 idle 打开工作台并用分隔条 `ArrowRight ×3` 拖宽到 `396px`（`aria-valuenow=396`）；提交近似问题进入路由卡；点击路由卡「打开快速画像（本地 CSV）」后，工作台立即被关闭（`wbClosed=true`）且宽度重置为 `348px`；点「取消」关闭弹窗后仍为 `wbClosed=true`、`348px`（`aria-valuenow=348`），未恢复打开前状态。截图可见性：`private/shots/quick-result-1440x900.png`（弹窗打开时右侧工作台已消失） | 复现：1440×900 → 打开工作台 → 焦点到 `#wbResizer`，按 `ArrowRight` 3 次（396px）→ Composer 输入「学习时间对数学成绩的影响？」点运行 → 路由卡点「打开快速画像（本地 CSV）」→ 点「取消」。实测 JSON：`private/t15d-review-results-p1.json`（`viewports["1440x900"].workbenchStateAroundQuick`：`before {wbClosed:false,width:"396px"}` / `during {wbClosed:true,width:"348px"}` / `after {wbClosed:true,width:"348px"}`） |
| **m-01** | minor | 320×640 首屏双入口按钮；`src/ui/styles.css` L823 | §15.3.2：双入口「内边距 `12px 16px`、`min-height:64px`（移动 `min-height:56px`）」；两入口等权同高、同内边距 | 320 实测两入口内边距为 `4px 12px`（非 `12px 16px`）；高度不等：快速画像 `83.7px`、内置演示 `66.3px`（说明文字换行行数不同导致）。视觉可读、两个入口均在 320 首屏可见可点、无溢出；属对规格的紧凑降级。若强制改回 `12px 16px`，按实测高度推算第二个入口底部将超过 `#stream` 可视底（`494.8px`），会破坏「320 首屏两入口无需滚动可见」，需设计侧同步规格/tokens 或工程调整其他纵向间距后复测 | 截图：`private/shots/idle-320x640.png`；实测：`private/t15d-review-results-p1.json`（`viewports["320x640"].idle.quick.style.padding="4px 12px"`、`quick.rect.height=83.7`、`demo.rect.height=66.3`、`entriesInViewport=[true,true]`、`overflow={doc:0,body:0}`） |
| **m-02** | minor | 快速画像弹窗关闭按钮；`src/ui/app.js` L2589 (`#btnCloseNew`) | §15.2.6 弹窗标题为「快速画像 · 本地 CSV」；关闭按钮可访问名称应与当前弹窗语义一致（或中性「关闭弹窗」） | 无论 `mode=new` 还是 `mode=quick`，关闭按钮 `aria-label` 都是 `关闭新建研究`；读屏器在快速画像弹窗中会听到「关闭新建研究」。键盘 Esc/取消、焦点返回均正常 | 复现：任意视口打开「快速画像（本地 CSV）」，检查 `#btnCloseNew.getAttribute('aria-label') === '关闭新建研究'`。实测 JSON：`private/t15d-review-results-p1.json`（`quickModal.closeAria`）；截图：`private/shots/quick-result-1440x900.png` |

## 2. 逐项核对总表（任务卡 1–6）

| # | 核对项 | 结果 | 关键实测证据（Chrome 157 / CDP @ `b202ce3`，1440×900 / 1366×768 / 320×640） |
|---|---|---|---|
| 1 | 首屏双入口并列等权、Composer 底部停靠、F-04 逐字保留、320 单列无横向溢出 | **通过** | 1440/1366：`#welcomeEntries` 为 `grid` 两列 `329px 329px`、`gap 12px`；两入口同排（top 均 `303.4`/`290.4`、等高 `82.3px`）、同为白底 `#ffffff` / 1px `#1d4ed8` 边 / 主色字 / `13px 600` / `padding 12px 16px` / `min-height 64px` / `text-align:left`，非主色实心；顺序 `快速画像 → 证据链研究`；320 单列 `270px`、`gap 8px`、`min-height 56px`、两入口均首屏可见（bottom `397.1`/`471.4` < stream 底 `494.8`）、`scrollWidth-innerWidth = 0`。Composer 三视口均底部停靠（`bottom = 900 / 768 / 640`），无居中实现。F-04 边界句逐字一致且未折叠（1440/1366 首屏可见；320 滚动后完整可见，见 §3.5）。 |
| 2 | 四类路由：内置演示（仅 UCI 精确匹配）、本地画像（CSV/quick）、证据链研究（离线不可用 + P1 + 下一步）、非科研（礼貌拒答 + 可做什么） | **通过** | 近似问题「学习时间对数学成绩的影响？」→ 路由卡标题「该研究问题当前离线不可运行」+ 理由/P1 说明/三个下一步逐字符合 §15.2.5，状态仍「待运行」/「0 / 7 完成」，无计划/证据/审稿卡，无徽标；「你好」→ 非科研卡逐字符合，同样不启动；内置示例入口 → 回执逐字符合、位于用户气泡与计划卡之间、`role=status` 不抢焦点、进入 7 阶段；快速画像 → `quick` 弹窗标题/副标题/字段/按钮/错误/结果补充句逐字符合，仅本地解析、无 7 阶段/证据/引用/导出。理由清楚、下一步真实按钮、返回修改焦点回输入框并保留文本与光标置末、改后重新提交可重路由。 |
| 3 | 证据前台化：主张 → 证据依据（引文/定位/哈希/类别/相关性/局限）→ 复算值 → 审稿发现 → 技术详情；计数真实；`number_mismatch` 默认展开；完整哈希/许可/技术 ID 折叠；无假数据/外链；真值保留 | **通过（有一项数据未覆盖观察）** | 工作台 `clm-011`：`证据依据（2 张证据卡）→ 审稿发现（1 条）→ 技术详情`；`clm-006`：`证据依据（0 张）→ 复算值（5 项）→ 审稿发现（0 条）→ 技术详情`；顺序、计数、引文全文、`原文定位`、短哈希（前 8 + 末 5）、类别/相关性/局限、完整哈希/许可/URL/ID 仅在默认折叠技术详情、`demo_corpus` 标签、无外链均与运行时真值一致。12 条流内主张计数全部与 runtime `snapshot` 一致；`findingBlock` 证据摘要（普通 finding 默认折叠、`number_mismatch` 代码默认 `open`）与工作台闸门 finding 证据摘要（桌面展开、≤420 折叠）符合。内置演示数据不含 `number_mismatch` 发现（运行时有 2 条 overreach、2 条 no_evidence、1 条 no_evidence 建议项），该默认展开与 >2 证据卡/>5 复算值/>3 发现折叠路径只能静态核对，见 §6。 |
| 4 | 视觉/无障碍：字阶/间距/图标/对比度 ≥4.5:1、320、0 外链/0 console error/0 存储、路由卡/回执不遮挡不抢焦点、T-13 基线无新回归 | **通过（M-01 除外）** | 字阶：标题 18/16、价值句 13/500、边界 12、路由标签 12/600、路由标题 16/700、理由 13、说明 12；对比度扫描 15 个状态/视口全部 0 违规，最低 `4.93:1`（禁用「等待人工处理」），路由/证据卡常规文本 ≥5.20:1；三视口所有走查状态 `scrollWidth - innerWidth = 0`；0 console error / 0 page exception / 0 外部请求 / `localStorage=0` / `sessionStorage=0` / `document.cookie=''` / `a[href]=0`；非可运行卡按规格聚焦 `#routeResultTitle`（320 滚动后卡顶距流顶 `8.1px`），回执 `activeId` 不在回执内（不抢焦点）；遮挡检查：320 路由卡三个按钮均在 `#stream` 可视区（bottom `397.5/445.5/493.5` < `494.8`）。T-12B/T-13 既有行为除 M-01 工作台状态外无新回归（详见 §2.7 与 §4.3）。 |
| 5 | T15B-D1..D7 默认实现是否与规格一致；偏差影响 | **基本一致（D2 受 M-01 影响）** | 详见 §5：D1 严格精确匹配、D3 替换欢迎卡、D4 纯文本+技术详情、D5 仅文字无假按钮、D6 文案+F-04 逐字、D7 底部停靠均一致；D2 `quick` 模式字段/必填/隐藏笔记/文案一致，但弹窗打开时改动了工作台状态与宽度（M-01）。 |
| 6 | 不改 gate/契约/导出/回放/人工闸门；不实现 Composer 居中；不写产品代码 | **通过** | 本轮只新增 `design/t-15-review.md`（截图/测量脚本在 `private/`，`.gitignore` 不入库）；`git diff b202ce3..HEAD -- src tests scripts release docs` 为空；Chrome 冒烟 `node scripts/release_smoke.mjs` 39/39 通过（含 gate/契约/导出哈希/回放/人工闸门/无存储/0 外链）；Composer 始终底部停靠，无居中样式/代码。 |

## 3. 详细实测数据

### 3.1 首屏与三视口布局（idle）

| 项 | 1440×900 | 1366×768 | 320×640 |
|---|---|---|---|
| 欢迎块顺序 | `welcome-anchor → welcomeTitle → welcomeLead → welcomeEntries → welcomeMechHeading → welcome-mechs → welcomeBoundary` | 同左 | 同左 |
| 标题 / 价值句 | `先选一种研究方式` 18px/700；13px/500 | 18px/700；13px/500 | 16px/700；13px/500 |
| 双入口布局 | 两列等宽 `329px × 329px`，gap 12px，同排同高 `82.3px` | 两列等宽 `329px × 329px`，gap 12px，同排同高 `82.3px` | 单列 `270px`，gap 8px，高度 `83.7 / 66.3` |
| 入口样式 | 白底 `rgb(255,255,255)` / 边 `rgb(29,78,216)` / 字 `rgb(29,78,216)` / 13px 600 / padding `12px 16px` / min-height `64px` | 同左 | 同左但 padding `4px 12px`、min-height `56px`（m-01） |
| 两入口首屏可见 | `[true, true]` | `[true, true]` | `[true, true]`（bottom `397.1 / 471.4` < stream 底 `494.8`） |
| 机制组标题 / 列表 aria | `内置证据链演示能做什么` 12px/600；`内置证据链演示的协作机制` | 同左 | 同左 |
| F-04 边界句 | 逐字一致；12px `rgb(93,102,117)`；首屏可见、未折叠 | 同左 | 逐字一致；12px；首屏下方滚动可见（滚动后 top `374.3` / bottom `461.7` 在 stream `148.4–494.8` 内），未折叠 |
| Composer | bottom `900`（停靠）；顶部 `749.5`；padding `8px 16px 12px` | bottom `768`；顶部 `633.5`；padding `4px 16px` | bottom `640`；顶部 `494.8`；padding `4px 8px` |
| 占位符 / 范围提示 | `输入研究问题，提交后先判断能否离线运行…`；`提交前先判断：仅内置 UCI 示例可跑 7 阶段；本地 CSV 请用「快速画像」；其他科研问题当前离线不可运行。` 12px visible，`aria-describedby=composerRouteNote` | 同左 | 同左（范围提示 2 行内可见） |
| 横向溢出 | `doc 0 / body 0 / stream 0` | `0 / 0 / 0` | `0 / 0 / 0` |
| 存储 / 外链 / 外图 | local 0 / session 0 / cookie `''`；锚点 0；外图 0 | 同左 | 同左 |

截图（本地 `private/shots/`，不入库）：`idle-1440x900.png`、`idle-1366x768.png`、`idle-320x640.png`、`idle-320-boundary.png`。

### 3.2 四类路由结果

- **`evidence_chain_research`（近似问题）**：三视口一致。卡片白底 / 1px `#e3e7ed` 边 / 左 3px `rgb(181,71,8)`（`#b54708`）/ 圆角 10px / padding `12px 16px`；标签「未运行」12px/600 `rgb(71,84,103)` on `rgb(242,244,247)`；标题「该研究问题当前离线不可运行」16px/700、`tabindex=-1`、聚焦后 `activeElement=routeResultTitle`；理由/P1 补充/三按钮文案逐字一致；技术详情默认折叠含 `route evidence_chain_research · reason default-offline-unavailable · 未创建运行时`；主可见文本无内部路由代码/任务号。状态「待运行」、进度「0 / 7 完成」、欢迎卡隐藏、计划/证据/审稿卡 0、徽标隐藏、输入框保留原文本且可编辑。`#routeAnnounce` 为 `role=status aria-live=polite aria-atomic=true`，文本「路由结果：该研究问题当前离线不可运行。你的问题不属于内置 UCI 数学成绩影响因素示例。」。按钮高度：桌面 `36px`；320 全部整行 `260×40px`（`min-height 40`），三个按钮均在首屏 stream 可视区内；卡顶滚动偏移 `8.1px`（规格 8px）。
- **返回/重试**：点「返回修改问题」→ `activeElement=questionInput`、值保留「学习时间对数学成绩的影响？」、光标 `selectionEnd=13`、路由卡保留；点「改用内置示例问题（UCI 数学成绩）」→ 填入内置问题并启动 7 阶段（回执出现、路由卡消失、状态「运行中 · 阶段 1/7」）。
- **`non_research`（「你好」）**：三视口标题「这看起来不是科研研究问题」、理由/补充/按钮逐字一致；左强调条 `rgb(207,213,223)`（`#cfd5df`）；状态「待运行」/「0 / 7 完成」、不启动；`#routeAnnounce` 播报一次；320 按钮整行 `40px`、无溢出；主可见文案无内部枚举。
- **`builtin_demo`（点击「证据链研究（内置演示）」）**：回执标题「路由结果 · 内置证据链演示」、理由逐字一致、按钮「查看演示范围」、左强调条 `#1d4ed8`；`role=status aria-live=polite aria-label="路由结果：内置证据链演示"`；位于用户气泡之后、计划卡之前（`afterUser=true` / `beforePlan=true`）；不抢焦点（`activeId=""`，不在回执内）；技术详情默认折叠含 `route builtin_demo · reason explicit_builtin_demo_entry · 已进入内置演示；路由回执不写入事件/产物/导出`；无横向溢出。进入人工闸门时回执仍在，7 阶段正常推进。
- **`local_profile`（快速画像）**：见 §3.3。

截图：`route-evidence-1440x900.png`、`route-evidence-1366x768.png`、`route-evidence-320x640.png`、`route-nonresearch-1440x900.png`、`route-nonresearch-1366x768.png`、`route-nonresearch-320x640.png`、`receipt-and-plan-1440.png`。

### 3.3 快速画像（quick 模式）

| 项 | 实测（1440 / 1366 / 320 一致） |
|---|---|
| 弹窗 | 标题 `快速画像 · 本地 CSV`；副标题逐字一致；字段 `本地 CSV（必填；第一行表头，逗号/分号分隔）` / `这组数据想了解什么（可选）`；`#newNotes` 不存在；按钮 `生成基础画像（本地）` / `取消`；`role=dialog aria-modal=true`；打开聚焦 `#newCsv` |
| 空 CSV 提交 | `role=alert` 错误 `请先粘贴本地 CSV（第一行表头，逗号或分号分隔）。`；焦点回 `#newCsv` |
| 结果 | `用户材料` 标签；列类型/缺失数/唯一值数表；数值列 n/缺失/均值/中位数/样本标准差表；补充句「以上仅为本地数据画像与描述统计，不构成证据链研究，也不包含证据卡、引用、审稿或 7 阶段；证据链研究当前离线不可用，P1 可选云端适配器路线待提供。」；技术详情默认折叠 `路由 local_profile（仅本地画像） · 材料类别 user_provided（用户材料） · 仅本地内存处理，不持久化` |
| 真值/隔离 | 3 行 CSV 均值 `2.00 / 13.50 / 5.33`、样本标准差 `1.00 / 2.12 / 1.53`；问题字段含 `<img src=x onerror=...>` 时按纯文本转义（`imgs=0`、`scripts=0`、`window.__t15dXss` 未赋值）；主状态仍「待运行」/「0 / 7 完成」；无计划/证据/审稿/导出按钮；`local/session/cookie = 0/0/''` |
| 焦点返回 | 从首屏入口/路由卡打开后，取消关闭焦点回到触发按钮（`btnQuickProfile` 或 `open-quick-profile`），路由卡仍在；键盘 Space 可打开、Esc 关闭并返回 `btnQuickProfile` |
| 偏差 | `#btnCloseNew` 的可访问名称仍为 `关闭新建研究`（m-02）；打开弹窗时关闭并重置工作台/拖宽（M-01） |

截图：`quick-result-1440x900.png`、`quick-result-1366x768.png`、`quick-result-320x640.png`。

### 3.4 证据前台化与真值核对（内置演示到人工闸门）

- **流内主张行**：12 条 `.claim` 全部为真实计数（`证据卡 N / 复算值 M / 审稿发现 K`，0 值省略；`artifactIds` 与 `evidenceIds` 均为空时显示「无证据卡」）；`aria-label` 含 `clm-*` 与三项计数，主可见文本不含 `clm-*`；草稿卡导语已补「点击任意主张，在右侧查看证据卡、原文定位、复算值与审稿发现。」；12 条计数与 Node 侧 `createBuiltInRuntime().runtime.run()` 的 snapshot 逐条一致（`all 12 stream claim counts match runtime: true`）。
- **`clm-011` 主张详情**（2 张演示语料证据卡 + 1 条过度推断阻断发现）：头部计数「核验：阻断 · 过度推断 · 证据卡 2 张 · 复算值 0 项 · 审稿发现 1 条」；顺序 `证据依据（2 张证据卡）→ 审稿发现（1 条）→ 技术详情`；两张卡均显示类别「演示语料 · 非真实文献」、相关性、标题、完整引文（与 runtime `quote` 完全一致、`“…”` 不截断）、`原文定位`、`内容校验：SHA-256 f0131a65…90f44 · 目标 quote`、来源/作者、局限、被引用数「被 2 条主张引用」；完整哈希/许可/URL 仅在默认折叠技术详情；锚点 0。
- **`clm-006` 主张详情**（无证据卡、5 项复算值）：顺序 `证据依据（0 张证据卡）→ 复算值（5 项）→ 审稿发现（0 条）→ 技术详情`；5 项值与 runtime `numberRefs` 逐项一致（`summary.n 395.0000`、`summary.mean 10.4152`、`summary.median 11.0000`、`summary.stdev 4.5814`、`summary.missing 0.0000`），均显示 `art-analysis-v1`、`定位：summary.*`、`与运行时分析产物核对一致`；`查看分析产物` 切到「产物」tab 并选中 `analysis`，详情含 `art-analysis-v1`；说明行「复算值来自本地确定性统计产物与 Verifier 核对（按 sourcePath 读取）；相关不等于因果。」；技术详情含 `verification supported`、`numberRefs 5`、`verificationReport pass`。
- **证据卡子 tab**：5 张卡（3 真实公开 + 2 演示语料）；全部具备 `原文定位`、短哈希、类别/相关性、来源/作者/年份、局限；`demo_corpus` 标「演示语料 · 非真实文献」；`ev-004/ev-005` 显示「被 2 条主张引用」；完整 64 位哈希、许可全文、`url`/`licenseUrl` 仅在技术详情，页面 `a[href]=0`；引用文案与 runtime 一致（`ev-001` 来源串中的 URL/DOI 仅纯文本）。
- **审稿卡/闸门卡/展开 finding**：流内 `review-row` 显示「涉及主张 + 证据卡 2 · 复算值 0」与「查看证据链 →」；工作台「审稿闸门」5 张 finding 卡桌面默认展开 `.fc-evidence`（`open=true`），移动 320 默认折叠（`openCount=0/5`）；流内展开 `fnd-003`（当前内置数据无 `number_mismatch`）：桌面 `证据依据：2 张证据卡 · 0 项复算值` 默认折叠（`open=false`），内容含两张卡的类别/标题/引文摘录/定位/短哈希，另有 `查看证据链 →` 与三动作「接受修改 / 手动改写 / 带理由忽略」；320 展开体视觉顺序 `f-actions → f-msg → suggest-box → f-evidence-details → f-claim-line`（实测 top：`395.8 < 429.9 < 518.5 < 605.4 < 645.4`），动作前置生效，证据摘要折叠；技术详情默认折叠。
- **主可见文本**：剔除 `.tech-details`/`.tech-chip`/`.ref-chip`/`.sr-only` 后，无 `fnd-`/`clm-`/`art-`/`ev-`/`overreach`/`no_evidence`/`number_mismatch`/`accept_fix`/`P0-5`/`HUMAN_GATE` 及四类路由内部代码。
- **存储/外链**：`localStorage=0`、`sessionStorage=0`、`document.cookie=''`、`a[href]=0`。

截图：`workbench-claim-clm011-1440.png`、`workbench-claim-clm006-1440.png`、`workbench-evidence-cards-1440.png`、`workbench-gate-1440.png`、`gate-finding-expanded-1440.png`、`gate-stream-1440.png`。

### 3.5 320×640 移动走查

- 内置演示到人工闸门：状态「等你拍板 · 3 项」、进度「6 / 7 完成 · 等待人工闸门」、Composer 仍底部停靠；`document/body/stream` 横向溢出均 0。
- 展开 `fnd-003`：动作按钮前置；动作按钮实测高度 `26.2px`（沿用 T-13 基线 `.btn.sm` 4px 8px / 12px，非 T-15C 引入，未在本轮改动范围内）；证据依据默认折叠，摘要「证据依据：2 张证据卡 · 0 项复算值」。
- 移动工作台抽屉：宽 `294.4px`（`min(92vw,370px)`），打开「证据与主张」选中 `clm-006`：主张详情顺序正确，5 项复算值换行正常，`doc/wb/panel` 横向溢出均 0；`nr-path` 无溢出；「审稿闸门」5 张 `.fc-evidence` 在 ≤420px 全部默认折叠（`openCount=0/5`）。
- F-04 边界句：初始首屏只显示到机制组标题（规格要求 320 首屏可见标题与两个入口即可），滚动后边界句完整显示在 stream 视口内（top `374.3` / bottom `461.7`）。

截图：`gate-stream-320.png`、`gate-finding-expanded-320.png`、`mobile-workbench-claim-clm006-320.png`、`mobile-workbench-gate-320.png`。

### 3.6 对比度扫描（真实 Chrome 计算色 + 逐层背景合成）

| 状态 / 视口 | 文本节点数 | 最低对比度 | 最低项 | 违规（<4.5:1；大字 <3:1） |
|---|---|---|---|---|
| idle 1440 / 1366 / 320 | 78 / 78 / 34 | 5.26 / 5.26 / 5.26 | 禁用「暂停」 | 0 / 0 / 0 |
| 路由卡（证据链研究）1440 / 1366 / 320 | 75 / 75 / 32 | 5.26 / 5.26 / 5.26 | 禁用「暂停」 | 0 / 0 / 0 |
| 路由卡（非科研）1440 / 1366 / 320 | 75 / 75 / 32 | 5.26 / 5.26 / 5.26 | 禁用「暂停」 | 0 / 0 / 0 |
| 快速画像结果 1440 / 1366 / 320 | 127 / 124 / 55 | 5.20 / 5.20 / 5.26 | 结果补充句（1440/1366）/ 禁用「暂停」（320） | 0 / 0 / 0 |
| 内置演示回执 1440 | 91 | 4.93 | 禁用「运行中…」 | 0 |
| 闸门 finding 展开 1440 | 171 | 4.93 | 禁用「等待人工处理」 | 0 |
| 移动工作台闸门 320 | 71 | 4.93 | 禁用「等待人工处理」 | 0 |

违规总数：**0**。自动对比度扫描不等于读屏器/真人无障碍合规。

### 3.7 T15B-D1..D7 默认实现核对

| 编号 | 规格默认 | 实现实测 | 结论 / 影响 |
|---|---|---|---|
| T15B-D1 | 仅规范化后精确等于内置 UCI 问题才 `builtin_demo`；近似问题不得直接跑 | `src/ui/routing.js` `normalizeQuestionText`（NFKC → trim → 去空白 → 去末尾标点）精确比较；Chrome 输入「学习时间对数学成绩的影响？」落 `evidence_chain_research`，不启动；输入内置问题（含末尾标点/空白变体）启动演示并归一为 `DEFAULT_QUESTION` | 一致 |
| T15B-D2 | `quick` 模式复用 `#newModal`：CSV 必填主位、问题可选、隐藏笔记；侧栏 `新建研究` 原模式不变 | 字段/必填/隐藏 `#newNotes`/提交与空错误/焦点/结果补充句均一致；`node scripts/release_smoke.mjs` 验证侧栏 `新建研究` 仍为原标题/三字段/`生成基础产物（本地）` | 功能一致；**但 `openQuickProfileModal()` 改变工作台展开态与拖宽（M-01）** |
| T15B-D3 | 非可运行结果替换欢迎卡 | 近似/非科研路由后 `welcome=false`、`#routeResult` 显示；内置回执时欢迎卡隐藏、回执与计划卡同屏 | 一致 |
| T15B-D4 | 证据 `url`/`licenseUrl` 仅纯文本；许可全文/完整哈希/完整来源收进技术详情；不渲染外链 | 主卡无 `<a>`；完整哈希/许可/URL/licenseUrl/quoteType/checkedBy 在 `<details>` 默认折叠；`anchors=0` | 一致 |
| T15B-D5 | P1 只保留文字说明，不做假按钮/假入口 | 路由卡仅「补充」文字含 P1，无 P1 按钮；无可点击假入口 | 一致 |
| T15B-D6 | 首屏标题/价值句更新，F-04 边界句逐字保留；本轮不改 `docs/` | 标题「先选一种研究方式」、价值句/机制组标题与 §15.3 一致；F-04 逐字一致；本轮只新增评审文档，未改 `docs/` | 一致 |
| T15B-D7 | 维持 Composer 底部停靠，不实现居中 | 三视口 `dockedBottom=true`、无居中布局/样式；本轮未实现居中 | 一致 |

### 3.8 与 T-13 基线对比

- `node scripts/release_smoke.mjs` **39/39 通过**（含 T-12B/T-13 既有项、F-01–F-04、7 阶段、gate/契约、导出哈希/`seq`、回放、人工闸门、工作台 300–560 拖宽、320 无溢出、0 外链/0 console error）。
- T-15C 为让双入口在 320 首屏可见，收紧了 ≤420px 顶栏 `padding 8px → 4px`、`.welcome-anchor/title/lead` 下边距与 Composer 内边距；数值均落在 §14.2 的 `4/8/12/16` 允许集合内，300–560 拖宽与默认收起静态逻辑未改，实测除 M-01（打开快速画像时重置）外无其他新回归。
- 既有非本轮引入观察：320 finding `.btn.sm` 动作高度 `26.2px`（T-13 基线样式），本轮不改。

## 4. 实际验证输出

### 4.1 仓库检查与测试

```text
$ node scripts/check.mjs
{
  "ok": true,
  "filesScanned": 113,
  "privacyFindings": 0,
  "dataSource": {
    "ok": true,
    "manifest": "public-samples/uci-student-performance.source.json",
    "filesVerified": 3,
    "problems": []
  },
  "problems": []
}

$ node scripts/privacy_scan.mjs
{
  "ok": true,
  "filesScanned": 113,
  "findings": []
}

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..174
# tests 174
# pass 174
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3700.748
```

### 4.2 Chrome 冒烟（工程既有脚本，真实 Chrome/CDP）

```text
$ node scripts/release_smoke.mjs
...
  "summary": {
    "total": 39,
    "passed": 39,
    "failed": 0
  },
  "expectedRuntime": {
    "blockers": 3,
    "majors": 2,
    "claims": 12,
    "evidence": 5,
    "findings": 5,
    "eventsAtGate": 41
  }
```

### 4.3 本轮 Chrome/CDP 走查（`b202ce3`，三视口）

```text
$ node private/t15d_review.mjs      # 本地私有脚本（不入库）
phase1 done 1440x900
phase1 done 1366x768
phase1 done 320x640
phase2 done
phase3 done

# Node 侧与运行时真值对照（desktopGate.truthCompare）
{
  "evidenceCountMatch": true,
  "evidenceQuotesFull": true,
  "evidenceLocators": true,
  "evidenceShortHash": true,
  "evidenceFullHashTech": true,
  "evidenceTechClosed": true,
  "evidenceNoAnchors": true,
  "demoCorpusTagged": true,
  "clm011Counts": true,
  "clm011EvidenceCards": true,
  "clm011Findings": true,
  "clm006Counts": true,
  "clm006NumberValues": true,
  "clm006NoFailuresConsistent": true,
  "clm011CardsLocators": true,
  "clm011CardsTechClosed": true,
  "gatePanelEvidenceOpenDesktop": true,
  "findingEvidenceCollapsed": true,
  "findingEvidenceSummary": true,
  "findingActions": true,
  "findingClaimBtn": true,
  "mainNoForbidden": true,
  "storageClean": true,
  "anchorsZero": true
}

# 主张详情顺序（实测）
clm-011: dc-head → dc-text → evidence → findings → tech-details
clm-006: dc-head → dc-text → evidence → number-refs → findings → tech-details
12 条流内主张计数与 runtime 逐条一致：true（claims: 12）

# 控制台 / 异常 / 外部请求
consoleErrors: []
pageExceptions: []
externalRequests: []

# 三视口无溢出（关键状态）
idle 1440/1366/320: doc 0 / body 0 / stream 0
route-evidence 1440/1366/320: doc 0 / body 0 / stream 0
route-nonresearch 1440/1366/320: doc 0 / body 0
quick-result 1440/1366/320: doc 0 / modal 0
gate 320: doc 0 / body 0 / stream 0
mobile workbench claim 320: doc 0 / wb 0 / panel 0

# 发现复现实测（1440×900）
workbenchStateAroundQuick = {
  "before":  {"wbClosed": false, "width": "396px", "ariaNow": "396"},
  "during":  {"wbClosed": true,  "width": "348px"},
  "after":   {"wbClosed": true,  "width": "348px", "ariaNow": "348"}
}
```

```text
$ node private/t15d_supp.mjs       # 本地补充测量（不入库）
320 F-04 边界句滚动后：top 374.3 / bottom 461.7 在 stream 148.4–494.8 内（未折叠、完整可见）
320 路由卡三按钮：heights [40, 40, 40]，均 visibleInStream=true（bottom 397.5 / 445.5 / 493.5 < 494.8）
320 路由卡顶距流顶：8.1px；activeElement=routeResultTitle
receipt 1440：回执存在；afterUser=true、beforePlan=true；storage 0/0/''；anchors 0；extImgs 0
```

截图清单（全部仅存本地 `private/shots/`，不入库）：
`idle-1440x900.png`、`idle-1366x768.png`、`idle-320x640.png`、`idle-320-boundary.png`、`route-evidence-1440x900.png`、`route-evidence-1366x768.png`、`route-evidence-320x640.png`、`route-nonresearch-1440x900.png`、`route-nonresearch-1366x768.png`、`route-nonresearch-320x640.png`、`quick-result-1440x900.png`、`quick-result-1366x768.png`、`quick-result-320x640.png`、`receipt-running-1440.png`、`receipt-and-plan-1440.png`、`gate-stream-1440.png`、`gate-stream-320.png`、`workbench-claim-clm011-1440.png`、`workbench-claim-clm006-1440.png`、`workbench-evidence-cards-1440.png`、`workbench-gate-1440.png`、`gate-finding-expanded-1440.png`、`gate-finding-expanded-320.png`、`mobile-workbench-claim-clm006-320.png`、`mobile-workbench-gate-320.png`。

## 5. 工程修正项（当前不通过，暂不进入红队复验）

1. **M-01（必须）**：`quick` 模式弹窗不得改变工作台展开状态与拖宽，关闭后回到打开前状态。建议在 `openQuickProfileModal()` 中记录当前 `wbOpen/mobileWbOpen/mobileAgentsOpen/wbWidth`（或直接不改这些字段，仅显示遮罩弹窗；若遮罩需要隐藏工作台，则在 `closeNewModal()` 恢复打开前快照），并保留侧栏 `新建研究` 模式既有行为；修正后复测 1440 工作台展开 396px → 路由卡打开快速画像 → 取消，仍为展开且 396px、焦点回触发按钮。
2. **m-02（建议）**：`quick` 模式下 `#btnCloseNew` 的 `aria-label` 改为与弹窗一致（如「关闭快速画像」或中性「关闭弹窗」），避免读屏器播报「关闭新建研究」。
3. **m-01（设计/规格确认）**：320 入口 padding `4px 12px` 是对 §15.3.2 `12px 16px` 的紧凑降级，用于满足 §15.3.1「320 首屏两个入口可见」；直接改回会超出 320 可视高度。建议由设计侧在 T-15B 规格/tokens 中确认 320 允许 `4px 12px`（或调整其他纵向间距）后再决定是否改代码；确认前不阻塞进入红队复验的核心结论（但 M-01 必须先修）。

## 6. 未覆盖项、残余风险与边界

1. **数据覆盖**：当前内置演示运行时（`eventsAtGate=41`）只有 `overreach`（2 条阻断）与 `no_evidence`（2 条阻断 + 1 条建议）发现，没有 `number_mismatch` finding；单条主张最多 2 张证据卡、5 项复算值、2 条审稿发现。因此「`number_mismatch` 默认展开复算值」「第 3 张起证据卡折叠」「第 6 项起复算值折叠」「第 4 条起审稿发现折叠」仅完成代码静态核对（`src/ui/app.js` 中 `findingEvidenceDetailsHTML`/`gateEvidenceDetailsHTML` 的 `open = f.category === 'number_mismatch'`、`ev-more`/`nr-more`/`fd-more` 逻辑），**未用真实数据在 Chrome 触发**；不得为此编造假数据。另留意：`findingEvidenceDetailsHTML` 对 `number_mismatch` 使用 `numberRefsRowsHTML(..., { limit: 5 })`，若未来真实数据 >5 项复算值，finding 展开体只显示前 5 项且无「展开其余」入口（当前数据不触发，建议后续任务卡确认）。
2. **无障碍口径**：对比度扫描基于真实 Chrome 计算色与 WCAG 2.x 相对亮度公式，全部 0 违规；键盘测试覆盖欢迎入口 Space 打开、Esc 关闭、路由卡按钮、返回修改焦点/光标、弹窗焦点返回；**未做 NVDA/VoiceOver 人工读屏走查**，自动扫描不等于无障碍合规。
3. **视觉观察**：320 首屏 F-04 边界句需滚动查看（规格只要求标题与两个入口首屏可见；边界句未折叠、滚动后完整可见）。320 finding 动作按钮高度 `26.2px` 属 T-13 基线既有样式，非 T-15C 引入，未在本次修改。
4. **口径**：本轮仅视觉/交互走查；未改产品代码、`tests/`、`src/`、gate/契约/导出/回放/人工闸门；未新增功能/Agent/Flow；未实现 Composer 居中；**G1 Gate 未签核，结构化 5 秒 / 60 秒 / T0-T1 仍为 0/0**；不把自动走查写成用户可用或已通过用户验证。
