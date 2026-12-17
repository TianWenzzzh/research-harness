# T-15D / T-15E · T-15C 运行前路由 / 首屏双入口 / 证据前台化 最终视觉确认记录

> 任务：T-15D / T-15E 最终视觉确认补齐（纯文档 PR）  
> 日期：2026-12-17  
> 分支：`docs/t-15d-final-review`（从 `main` `b0960c9` 切出；仅改 `design/t-15-review.md`）  
> 评审对象：`feat/t-15c-routing-evidence` @ `cf5cd47`（PR #41；T-15D 初查 `b202ce3`、M-01/m-02 修复 `7211f7b`、RT-T15E-01 修复 `cf5cd47`）/ 已合并 `main` `b0960c9`  
> 依据：[c2-spec.md](c2-spec.md) v1.4 §15、[tokens.json](tokens.json) 1.4.0、[t-15b-routing-evidence-notes.md](t-15b-routing-evidence-notes.md)、[docs/qa/g1-runtime-report.md](../docs/qa/g1-runtime-report.md) §14–§15（红队 T-15E / R2）、T-15E RT-T15E-01  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP）；视口 1440×900、1366×768、320×640  
> 范围：本轮只更新 `design/t-15-review.md`；未改 `src/`、`tests/`、`design/c2-spec.md`、`tokens.json`、gate/契约/导出/回放/人工闸门；未新增功能/Agent/Flow；未实现 Composer 居中。  
> 口径：**G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0-T1 仍为 0/0**；不把自动走查写成用户验证或无障碍合规。

## 0. 结论

**结论：视觉走查通过，允许进入红队复验（红队 T-15E 290/290 已通过）。**

- 最终状态：**blocker 0 / major 0 / minor 1（P2 保留观察，不阻塞）**。
- **RT-T15E-01 已关闭**（`cf5cd47` 修复）：流内 finding 展开「证据依据」后 `.f-evidence-details .fe-card` 为无边框 / 无阴影 / 无圆角，仅通过 `.fe-body`（`#f9fafb`）与 `.fe-card` 白底背景分层；容器链最多 2 层（`.finding`、`.msg-card.gate-card`）；演示语料标签、标题、引文、原文定位、短哈希完整可见；1440 与 320 均无横向溢出。红队报告 §15 在 `cf5cd47` 独立复验 `g1-ui-chrome.redteam.mjs` **290/290 通过**、`RT-T15E-01 closed / verified`。
- **M-01（major）已关闭**：`7211f7b` 修复，`cf5cd47` / `main` `b0960c9` 保持；1440 工作台展开并拖到 `396px` 时打开快速画像，弹窗期间保持展开/396，取消后仍展开/396 且焦点回触发按钮；320 抽屉/scrim/宽度/焦点保持；红队 §15 亦确认。
- **m-02（minor）已关闭**：快速画像 `#btnCloseNew` `aria-label` 为「关闭快速画像」，普通新建研究保持「关闭新建研究」。
- **m-01（minor / P2）保留观察**：320 双入口 padding 实测 `4px 12px`（规格 §15.3.2 为 `12px 16px`），属满足 320 首屏两入口可见的紧凑降级；记录为**待设计补规格例外（P2，不阻塞）**。
- 其余 T-15D 项无回归：四类路由、双入口、证据前台化真值、320 布局、对比度（20 状态/视口 0 违规）、0 外链 / 0 console error / 0 存储均保持；`main` `b0960c9` 上 Node 单测 **175/175**、`release_smoke` **41/41**、`check.mjs` / `privacy_scan.mjs` 通过。

### 版本与证据来源说明（如实记录）

- 初检版本 `e9a6854`（结论「需修正」）**曾推送到远端**，因此 `main` `b0960c9` 当前保留的是初检版结论；本地后续最终记录 `1709672`（含 T-15D 复验与 T-15E 确认、结论通过）**未推送**。
- 本次按 `main` `b0960c9` 实际代码、红队报告 `docs/qa/g1-runtime-report.md` §14–§15 与本地已完成的 T-15D/T-15E 走查记录重建本文件；**不伪造截图或数据**，此前本地 `private/` 截图/测量脚本不随本 PR 提交、仓库内不含截图文件。
- 红队报告链路：`7211f7b` 首次 T-15E 为 288/290（RT-T15E-01 minor，`.fe-card` 形成第 3 层边框）→ `cf5cd47` 最小 CSS 去框后 R2 为 **290/290 全绿**、RT-T15E-01 closed、T-15 红队通过；`main` `b0960c9` 已合入 T-15 与红队报告。

## 1. 发现清单（blocker / major / minor）

| 编号 | 级别 | 位置 | 期望（规格） | 实际 / 复验结论 | 证据 |
|---|---|---|---|---|---|
| **M-01** | **major → 已关闭** | 路由卡 →「打开快速画像（本地 CSV）」；`src/ui/app.js` `openQuickProfileModal()` / `closeNewModal()` | §15.2.4 / §15.2.6：`local_profile` 弹窗「不改变主流程状态、状态芯片、进度、工作台与流内容；关闭弹窗返回打开前状态与焦点」；§15.5 工作台 300–560 拖宽不变；T15B-D2 不改变侧栏既有行为 | **初查（`b202ce3`）**：打开弹窗即关闭工作台并把 `396px` 重置为 `348px`，取消后不恢复。**修复（`7211f7b`）**：`quickModalSnapshot` 记录 `wbOpen/mobileWbOpen/mobileAgentsOpen/wbWidth/focus`，关闭时恢复并 `syncLayout()/applyWbWidth()`。**复验（`cf5cd47` / `main`）**：1440 `before=展开/396px` → `during=展开/396px`（弹窗可见，焦点 `newCsv`）→ `after=展开/396px`（焦点回 `open-quick-profile` 触发按钮）；320 抽屉 `wbOpen=true`、`scrimShow=true`、`--wb-width=348px`、抽屉宽 `294.4px` 保持，取消后焦点回触发按钮、路由卡保留 | `src/ui/app.js` `quickModalSnapshot`（L201、L2511、L2531、L2539）；T-15D/T-15E 本地 Chrome 复验记录；红队 §15（M-01 修正经独立复验确认通过） |
| **m-02** | minor → 已关闭 | 快速画像 / 普通新建研究弹窗关闭按钮；`src/ui/app.js` `#btnCloseNew` | `quick` 模式关闭按钮可访问名称与弹窗语义一致（或中性「关闭弹窗」）；侧栏普通新建研究保持既有「关闭新建研究」 | **初查（`b202ce3`）**：两种模式均为「关闭新建研究」。**修复（`7211f7b`）并在 `cf5cd47` / `main` 保持**：快速画像弹窗 `closeAria="关闭快速画像"`（1440 / 320）；侧栏普通新建研究弹窗标题「新建研究 · 本地数据画像（最小能力）」、`closeAria="关闭新建研究"`，关闭焦点回 `btnNew` | `src/ui/app.js` L2607（`quick ? 关闭快速画像 : 关闭新建研究`）；本次 Chrome/本地走查记录；红队 §15 |
| **m-01** | minor / P2（保留观察，不阻塞） | 320×640 首屏双入口按钮；`src/ui/styles.css` L823 | §15.3.2：双入口「内边距 `12px 16px`、min-height 64px（移动 56px）」；两入口等权同高 | 320 实测 padding 仍为 `4px 12px`，高度 `83.7px` / `66.3px`（说明文字换行行数不同）。可读、两入口均在 320 首屏可见可点、无溢出；若强制改回 `12px 16px`，按实测高度推算第二入口底部将超过 stream 可视底 `494.8px`，破坏「320 首屏两入口无需滚动可见」。**记录为待设计补规格例外（P2），不阻塞** | 初查/复验实测：`viewports["320x640"].idle.quick.style.padding="4px 12px"`、`quick.rect.height=83.7`、`demo.rect.height=66.3`、`entriesInViewport=[true,true]`、`overflow={doc:0,body:0,stream:0}` |

> 注：上表 m-02 单元格级别写法仅表示「minor → 已关闭」，最终状态为已关闭。

## 2. T-15E RT-T15E-01 确认记录（`cf5cd47` / `main` `b0960c9`）

**确认结果：通过（RT-T15E-01 已关闭 / verified，不阻塞）。**

代码核对（`main` `b0960c9`）：

- `src/ui/styles.css:462`：`.fe-card{border:0;border-radius:0;box-shadow:none;background:var(--surface);padding:8px 12px;margin-bottom:8px;min-width:0}`；`.f-evidence-details .fe-body` 保留 `background:var(--surface-2)` 背景分层。
- `release/study-agent.html`：559,366 bytes；SHA-256 `4b5e17d817d56c9c1082458e6d7ecc72462b7c5de8bfa63c2a8dbff4d5d6a021`，与红队 §15.4 重建哈希一致。
- 仅 CSS 去框 + release 重建 + 测试断言，无路由/证据真值/gate/契约/导出/回放/工作台行为改动。

红队报告 §15 独立实测（`docs/qa/g1-runtime-report.md`）：

| 检查项 | 期望 | 1440×900（红队 §15.3） | 320×640（红队 §15.3） |
|---|---|---|---|
| `.fe-card` 边框 | 无边框 | 2 张卡四边框 `["0px","0px","0px","0px"]` | 同左 |
| `.fe-card` 圆角 / 阴影 | 无圆角、无阴影 | `border-radius: 0px`、`box-shadow: none` | 同左 |
| 背景分层 | 仅背景分层 | `.fe-body` 四边框 `0px`，保留 `surface-2` 浅灰底 + `.fe-card` 白底 | 同左 |
| 容器链层数 | `.msg-card → .finding → .fe-body` 最多 2 层 | 带边框/阴影节点仅 `.finding`（1px/1px/1px/3px）、`.msg-card.gate-card`（1px + sm shadow），**maxLayer = 2** | 同左（**maxLayer = 2**） |
| 内容完整 | 演示语料标签、标题、引文、原文定位、短哈希可见 | 2 张卡内容保留，含 `原文定位：`、`内容校验：`；T-13 嵌套 `max=2, bad=[]` | 字段完整可见；工作台闸门 5 张 `.fc-evidence` 仍全部默认折叠、无横向溢出 |
| 结论 | — | **RT-T15E-01 closed / verified**；无新增视觉/嵌套回归 | 同左 |

- 红队 R2 命令实测（`cf5cd47`）：`g1-ui-chrome.redteam.mjs` **290/290**（`failedIds: []`）、`g1-findings-repro.mjs` **15/15**、Node 测试 **175/175**、`release_smoke.mjs` **41/41**、`check.mjs`/`privacy_scan.mjs` 通过、release 哈希与提交一致。
- 红队 T-15E 首次（`7211f7b`）的 `T13.nesting` 第 3 层边框问题即 RT-T15E-01；`cf5cd47` 修复后旧 290 项脚本按「实际可见卡片层（边框或阴影）」计层并保留全部断言，未删除或弱化规格断言。
- 此前 T-15D/T-15E 本地设计 Chrome 157/CDP 走查记录（1440/1366/320，本地 `private/`，未入库）与红队结论一致：`overflow={doc:0,body:0,stream:0}`、2 张卡无边框/无圆角/无阴影、`maxLayer=2`、五项内容完整。

## 3. T-15D 逐项核对总表（任务卡 1–6；初查 `b202ce3`，复验 `7211f7b` / `cf5cd47` / `main` `b0960c9`）

| # | 核对项 | 结果 | 关键实测证据（Chrome 157 / CDP，1440×900 / 1366×768 / 320×640） |
|---|---|---|---|
| 1 | 首屏双入口并列等权、Composer 底部停靠、F-04 逐字保留、320 单列无横向溢出 | **通过** | 1440/1366：`#welcomeEntries` 为 `grid` 两列 `329px 329px`、`gap 12px`；两入口同排等高 `82.3px`、同白底 `#ffffff` / 1px `#1d4ed8` 边 / 主色字 / `13px 600` / `padding 12px 16px` / `min-height 64px` / `text-align:left`，非主色实心；顺序 `快速画像 → 证据链研究`；320 单列 `270px`、`gap 8px`、`min-height 56px`、两入口首屏可见（bottom `397.1`/`471.4` < stream 底 `494.8`）、`scrollWidth-innerWidth = 0`（padding `4px 12px` 见 m-01）。Composer 三视口底部停靠（`bottom=900/768/640`），无居中实现。F-04 边界句逐字一致未折叠（1440/1366 首屏可见；320 滚动后完整可见）。 |
| 2 | 四类路由：内置演示（仅 UCI 精确匹配）、本地画像（CSV/quick）、证据链研究（离线不可用 + P1 + 下一步）、非科研（礼貌拒答 + 可做什么） | **通过** | 近似问题「学习时间对数学成绩的影响？」→ 路由卡标题/理由/P1 说明/三按钮逐字符合，状态「待运行」/「0 / 7 完成」，无计划/证据/审稿卡，无徽标；「你好」→ 非科研卡逐字符合，不启动；内置示例入口 → 回执逐字符合、位于用户气泡与计划卡之间、`role=status` 不抢焦点；快速画像 → `quick` 弹窗标题/副标题/字段/按钮/错误/结果补充句逐字符合，仅本地解析、无 7 阶段/证据/引用/导出。返回修改焦点回输入框、保留文本与光标置末；改后可重路由；「改用内置示例问题」立即启动。 |
| 3 | 证据前台化：主张 → 证据依据（引文/定位/哈希/类别/相关性/局限）→ 复算值 → 审稿发现 → 技术详情；计数真实；`number_mismatch` 默认展开；完整哈希/许可/技术 ID 折叠；无假数据/外链；真值保留 | **通过（含未覆盖数据观察）** | 工作台 `clm-011` / `clm-006` 顺序、计数、引文全文、`原文定位`、短哈希、类别/相关性/局限、完整哈希/许可/URL/ID 折叠、`demo_corpus` 标签、无外链均与 runtime 真值一致；12 条流内主张计数全部与 runtime `snapshot` 一致；`findingBlock` 证据摘要（普通 finding 默认折叠、`number_mismatch` 代码默认 `open`）与工作台闸门 finding 证据摘要（桌面展开、≤420 折叠）符合；RT-T15E-01 已关闭（§2）。内置数据不含 `number_mismatch` 发现，相关折叠路径仅静态核对（见 §7）。 |
| 4 | 视觉/无障碍：字阶/间距/图标/对比度 ≥4.5:1、320、0 外链/0 console error/0 存储、路由卡/回执不遮挡不抢焦点、T-13 基线无新回归 | **通过** | 字阶：标题 18/16、价值句 13/500、边界 12、路由标签 12/600、路由标题 16/700、理由 13、说明 12；对比度：红队 20 个状态/视口 0 违规（最低 `4.93:1`，均为既有禁用/覆盖标签），`release_smoke` 对比度项 0 违规；三视口走查状态 `scrollWidth - innerWidth = 0`；0 console error / 0 page exception / 0 外部请求 / `localStorage=0` / `sessionStorage=0` / `document.cookie=''` / `a[href]=0`；非可运行卡聚焦 `#routeResultTitle`（320 滚动后卡顶距流顶 `8.1px`），回执不抢焦点；320 路由卡三按钮均在 `#stream` 可视区（bottom `397.5/445.5/493.5` < `494.8`，高 `40px`）。T-12B/T-13 既有项无新回归（`release_smoke` 41/41、红队 290/290）。 |
| 5 | T15B-D1..D7 默认实现是否与规格一致；偏差影响 | **通过** | D1 严格精确匹配、D2 `quick` 模式（字段/必填/隐藏笔记/关闭文案/工作台保持）、D3 替换欢迎卡、D4 纯文本+技术详情、D5 仅文字无假按钮、D6 文案+F-04 逐字、D7 底部停靠均一致；无偏差。（m-01 为 320 视觉紧凑例外，P2 待设计补规格。） |
| 6 | 不改 gate/契约/导出/回放/人工闸门；不实现 Composer 居中；不写产品代码 | **通过** | 本轮只更新 `design/t-15-review.md`；未改 `src/`、`tests/`、`design/c2-spec.md`、`tokens.json`、gate/契约/导出/回放；`main` `b0960c9` 上 `release_smoke` 41/41 通过；Composer 始终底部停靠，无居中样式/代码。 |

## 4. T-15D 详细实测数据（初查 `b202ce3`，`7211f7b` 复验一致；`main` `b0960c9` 代码未回退）

### 4.1 首屏与三视口布局（idle）

| 项 | 1440×900 | 1366×768 | 320×640 |
|---|---|---|---|
| 欢迎块顺序 | `welcome-anchor → welcomeTitle → welcomeLead → welcomeEntries → welcomeMechHeading → welcome-mechs → welcomeBoundary` | 同左 | 同左 |
| 标题 / 价值句 | `先选一种研究方式` 18px/700；13px/500 | 18px/700；13px/500 | 16px/700；13px/500 |
| 双入口布局 | 两列等宽 `329px × 329px`，gap 12px，同排同高 `82.3px` | 两列等宽 `329px × 329px`，gap 12px，同排同高 `82.3px` | 单列 `270px`，gap 8px，高度 `83.7 / 66.3` |
| 入口样式 | 白底 `rgb(255,255,255)` / 边 `rgb(29,78,216)` / 字 `rgb(29,78,216)` / 13px 600 / padding `12px 16px` / min-height `64px` | 同左 | 同左但 padding `4px 12px`、min-height `56px`（m-01，P2） |
| 两入口首屏可见 | `[true, true]` | `[true, true]` | `[true, true]`（bottom `397.1 / 471.4` < stream 底 `494.8`） |
| 机制组标题 / 列表 aria | `内置证据链演示能做什么` 12px/600；`内置证据链演示的协作机制` | 同左 | 同左 |
| F-04 边界句 | 逐字一致；12px `rgb(93,102,117)`；首屏可见、未折叠 | 同左 | 逐字一致；12px；首屏下方滚动可见（滚动后 top `374.3` / bottom `461.7` 在 stream `148.4–494.8` 内），未折叠 |
| Composer | bottom `900`（停靠）；顶部 `749.5`；padding `8px 16px 12px` | bottom `768`；顶部 `633.5`；padding `4px 16px` | bottom `640`；顶部 `494.8`；padding `4px 8px` |
| 占位符 / 范围提示 | `输入研究问题，提交后先判断能否离线运行…`；`提交前先判断：仅内置 UCI 示例可跑 7 阶段；本地 CSV 请用「快速画像」；其他科研问题当前离线不可运行。` 12px visible，`aria-describedby=composerRouteNote` | 同左 | 同左（范围提示 2 行内可见） |
| 横向溢出 | `doc 0 / body 0 / stream 0` | `0 / 0 / 0` | `0 / 0 / 0` |
| 存储 / 外链 / 外图 | local 0 / session 0 / cookie `''`；锚点 0；外图 0 | 同左 | 同左 |

### 4.2 四类路由结果

- **`evidence_chain_research`（近似问题）**：三视口一致。卡片白底 / 1px `#e3e7ed` 边 / 左 3px `rgb(181,71,8)`（`#b54708`）/ 圆角 10px / padding `12px 16px`；标签「未运行」12px/600 `rgb(71,84,103)` on `rgb(242,244,247)`；标题「该研究问题当前离线不可运行」16px/700、`tabindex=-1`、聚焦后 `activeElement=routeResultTitle`；理由/P1 补充/三按钮文案逐字一致；技术详情默认折叠含 `route evidence_chain_research · reason default-offline-unavailable · 未创建运行时`；主可见文本无内部路由代码/任务号。状态「待运行」、进度「0 / 7 完成」、欢迎卡隐藏、计划/证据/审稿卡 0、徽标隐藏、输入框保留原文本且可编辑。`#routeAnnounce` 为 `role=status aria-live=polite aria-atomic=true`，文本「路由结果：该研究问题当前离线不可运行。你的问题不属于内置 UCI 数学成绩影响因素示例。」。按钮高度：桌面 `36px`；320 全部整行 `260×40px`（`min-height 40`），三个按钮均在首屏 stream 可视区内；卡顶滚动偏移 `8.1px`（规格 8px）。
- **返回/重试**：点「返回修改问题」→ `activeElement=questionInput`、值保留「学习时间对数学成绩的影响？」、光标 `selectionEnd=13`、路由卡保留；点「改用内置示例问题（UCI 数学成绩）」→ 填入内置问题并启动 7 阶段（回执出现、路由卡消失、状态「运行中 · 阶段 1/7」）。
- **`non_research`（「你好」）**：三视口标题「这看起来不是科研研究问题」、理由/补充/按钮逐字一致；左强调条 `rgb(207,213,223)`（`#cfd5df`）；状态「待运行」/「0 / 7 完成」、不启动；`#routeAnnounce` 播报一次；320 按钮整行 `40px`、无溢出；主可见文案无内部枚举。
- **`builtin_demo`（点击「证据链研究（内置演示）」）**：回执标题「路由结果 · 内置证据链演示」、理由逐字一致、按钮「查看演示范围」、左强调条 `#1d4ed8`；`role=status aria-live=polite aria-label="路由结果：内置证据链演示"`；位于用户气泡之后、计划卡之前（`afterUser=true` / `beforePlan=true`）；不抢焦点（`activeId=""`，不在回执内）；技术详情默认折叠含 `route builtin_demo · reason explicit_builtin_demo_entry · 已进入内置演示；路由回执不写入事件/产物/导出`；无横向溢出；进入人工闸门时回执仍在；`role=status` 不重复 assertive 播报。
- **`local_profile`（快速画像）**：标题 `快速画像 · 本地 CSV`；副标题/字段/按钮/空 CSV 错误/结果补充句逐字一致；`#newNotes` 不存在；打开聚焦 `#newCsv`；取消/关闭焦点回触发按钮；仅本地解析与描述统计，主状态保持「待运行」/「0 / 7 完成」，无计划/证据/审稿/导出；注入内容按纯文本转义（`imgs=0`、`scripts=0`）；无存储。关闭按钮 `aria-label=关闭快速画像`；普通新建研究弹窗保持 `关闭新建研究`（m-02 已关闭）。

### 4.3 证据前台化与真值核对（演示到人工闸门）

- **流内主张行**：12 条 `.claim` 全部为真实计数（`证据卡 N / 复算值 M / 审稿发现 K`，0 值省略；`artifactIds` 与 `evidenceIds` 均为空时显示「无证据卡」）；`aria-label` 含 `clm-*` 与三项计数，主可见文本不含 `clm-*`；草稿卡导语已补「点击任意主张，在右侧查看证据卡、原文定位、复算值与审稿发现。」；12 条计数与 Node 侧 `createBuiltInRuntime().runtime.run()` 的 snapshot 逐条一致。
- **`clm-011` 主张详情**（2 张演示语料证据卡 + 1 条过度推断阻断发现）：头部计数「核验：阻断 · 过度推断 · 证据卡 2 张 · 复算值 0 项 · 审稿发现 1 条」；顺序 `证据依据（2 张证据卡）→ 审稿发现（1 条）→ 技术详情`；两张卡均显示类别「演示语料 · 非真实文献」、相关性、标题、完整引文（与 runtime `quote` 完全一致、`“…”` 不截断）、`原文定位`、`内容校验：SHA-256 f0131a65…90f44 · 目标 quote`、来源/作者、局限、被引用数「被 2 条主张引用」；完整哈希/许可/URL 仅在默认折叠技术详情；锚点 0；工作台证据卡保留既有 1px 边框 / 8px 圆角（工作台基线，非流内第三层问题）。
- **`clm-006` 主张详情**（无证据卡、5 项复算值）：顺序 `证据依据（0 张证据卡）→ 复算值（5 项）→ 审稿发现（0 条）→ 技术详情`；5 项值与 runtime `numberRefs` 逐项一致（`summary.n 395.0000`、`summary.mean 10.4152`、`summary.median 11.0000`、`summary.stdev 4.5814`、`summary.missing 0.0000`），均显示 `art-analysis-v1`、`定位：summary.*`、`与运行时分析产物核对一致`；`查看分析产物` 切到「产物」tab 并选中 `analysis`；说明行「复算值来自本地确定性统计产物与 Verifier 核对（按 sourcePath 读取）；相关不等于因果。」；技术详情含 `verification supported`、`numberRefs 5`、`verificationReport pass`。
- **证据卡子 tab**：5 张卡（3 真实公开 + 2 演示语料）；全部具备 `原文定位`、短哈希、类别/相关性、来源/作者/年份、局限；`demo_corpus` 标「演示语料 · 非真实文献」；`ev-004/ev-005` 显示「被 2 条主张引用」；完整 64 位哈希、许可全文、`url`/`licenseUrl` 仅在技术详情，页面 `a[href]=0`；引用文案与 runtime 一致（`ev-001` 来源串中的 URL/DOI 仅纯文本）。
- **审稿卡/闸门卡/展开 finding**：流内 `review-row` 显示「涉及主张 + 证据卡 2 · 复算值 0」与「查看证据链 →」；工作台「审稿闸门」5 张 finding 卡桌面默认展开 `.fc-evidence`，移动 320 默认折叠（`openCount=0/5`）；流内展开 `fnd-003` 证据摘要默认折叠，内容含两张卡的类别/标题/引文摘录/定位/短哈希，另有 `查看证据链 →` 与三动作「接受修改 / 手动改写 / 带理由忽略」；320 展开体视觉顺序 `f-actions → f-msg → suggest-box → f-evidence-details → f-claim-line`（实测 top：`395.8 < 429.9 < 518.5 < 605.4 < 645.4`），动作前置生效，证据摘要折叠；技术详情默认折叠。RT-T15E-01 去第三层外框已按 §2 确认关闭。
- **主可见文本**：剔除 `.tech-details`/`.tech-chip`/`.ref-chip`/`.sr-only` 后，无 `fnd-`/`clm-`/`art-`/`ev-`/`overreach`/`no_evidence`/`number_mismatch`/`accept_fix`/`P0-5`/`HUMAN_GATE` 及四类路由内部代码。
- **存储/外链**：`localStorage=0`、`sessionStorage=0`、`document.cookie=''`、`a[href]=0`。

### 4.4 320×640 移动走查

- 内置演示到人工闸门：状态「等你拍板 · 3 项」、进度「6 / 7 完成 · 等待人工闸门」、Composer 仍底部停靠；`document/body/stream` 横向溢出均 0。
- 展开 `fnd-003`：动作按钮前置；动作按钮实测高度 `26.2px`（沿用 T-13 基线 `.btn.sm` 4px 8px / 12px，非 T-15C 引入）；证据依据默认折叠，摘要「证据依据：2 张证据卡 · 0 项复算值」；展开后按 §2 内容完整、无溢出。
- 移动工作台抽屉：宽 `294.4px`（`min(92vw,370px)`），打开「证据与主张」选中 `clm-006`：主张详情顺序正确，5 项复算值换行正常，`doc/wb/panel` 横向溢出均 0；「审稿闸门」5 张 `.fc-evidence` 在 ≤420px 全部默认折叠（`openCount=0/5`）；快速画像弹窗无溢出、关闭按钮 `关闭快速画像`。
- F-04 边界句：初始首屏只显示到机制组标题（规格要求 320 首屏可见标题与两个入口即可），滚动后边界句完整显示在 stream 视口内（top `374.3` / bottom `461.7`）。

### 4.5 对比度与无障碍

- 本地 Chrome/CDP 逐层背景合成扫描：idle 1440/1366/320 最低 5.26；路由卡 5.26；快速画像结果 5.20/5.20/5.26；回执 4.93；闸门 finding 展开 4.93；移动工作台闸门 4.93；全部 0 违规。
- 红队报告 §15.4：对比度 20 个状态/视口全部 0 违规（最低 `4.93:1`，均为既有禁用/覆盖标签）；红像素占比 1440 顶 0.42% / 闸门 0.67%、1366 顶 0.52%、320 顶 2.42%；0 外部请求 / 0 console/page/log 错误 / 0 localStorage+sessionStorage+cookie 写入。
- 自动对比度扫描不等于读屏器/真人无障碍合规；本轮未做 NVDA/VoiceOver 人工走查。

### 4.6 T15B-D1..D7 默认实现核对

| 编号 | 规格默认 | 实现实测（`cf5cd47` / `main` `b0960c9`） | 结论 / 影响 |
|---|---|---|---|
| T15B-D1 | 仅规范化后精确等于内置 UCI 问题才 `builtin_demo`；近似问题不得直接跑 | `src/ui/routing.js` `normalizeQuestionText`（NFKC → trim → 去空白 → 去末尾标点）精确比较；「学习时间对数学成绩的影响？」落 `evidence_chain_research`，不启动；内置问题（含末尾标点/空白变体）启动演示并归一为 `DEFAULT_QUESTION` | 一致 |
| T15B-D2 | `quick` 模式复用 `#newModal`：CSV 必填主位、问题可选、隐藏笔记；侧栏 `新建研究` 原模式不变 | 字段/必填/隐藏 `#newNotes`/提交与空错误/焦点/结果补充句一致；关闭按钮 `quick=关闭快速画像`、`new=关闭新建研究`；侧栏 `新建研究` 仍为原标题/三字段/`生成基础产物（本地）`；快速画像打开/关闭保持工作台展开态与拖宽 | 一致（M-01/m-02 已关闭） |
| T15B-D3 | 非可运行结果替换欢迎卡 | 近似/非科研路由后 `welcome=false`、`#routeResult` 显示；内置回执时欢迎卡隐藏、回执与计划卡同屏 | 一致 |
| T15B-D4 | 证据 `url`/`licenseUrl` 仅纯文本；许可全文/完整哈希/完整来源收进技术详情；不渲染外链 | 主卡无 `<a>`；完整哈希/许可/URL/licenseUrl/quoteType/checkedBy 在 `<details>` 默认折叠；`anchors=0` | 一致 |
| T15B-D5 | P1 只保留文字说明，不做假按钮/假入口 | 路由卡仅「补充」文字含 P1，无 P1 按钮；无可点击假入口 | 一致 |
| T15B-D6 | 首屏标题/价值句更新，F-04 边界句逐字保留；本轮不改 `docs/` | 标题「先选一种研究方式」、价值句/机制组标题与 §15.3 一致；F-04 逐字一致；本轮只更新评审文档，未改 `docs/` | 一致 |
| T15B-D7 | 维持 Composer 底部停靠，不实现居中 | 三视口 `dockedBottom=true`、无居中布局/样式；本轮未实现居中 | 一致 |

### 4.7 与 T-13 基线及初查对比

- `release_smoke` 41/41 通过（含 T-12B/T-13 既有项、F-01–F-04、7 阶段、gate/契约、导出哈希/`seq`、回放、人工闸门、工作台 300–560 拖宽、320 无溢出、T-15D M-01/m-02 断言、T-15E `.fe-card` 去外框断言、0 外链/0 console error）。
- `7211f7b` 修复 M-01/m-02；`cf5cd47` 仅改 `src/ui/styles.css` `.fe-card` 去第三层外框（+ release 重建、smoke/单测断言），未改 gate/契约/导出/回放逻辑；工作台证据卡（`.ev-full`）未受影响，层级未回退；`main` `b0960c9` 代码与 release 哈希与 `cf5cd47` 一致。
- 既有非本轮引入观察：320 finding `.btn.sm` 动作高度 `26.2px`（T-13 基线样式），本轮不改；320 移动抽屉不支持拖宽到 396px（`min(92vw,370px)`），M-01 已验证抽屉/scrim/宽度状态/焦点保持。

## 5. 实际验证输出

### 5.1 本轮纯文档分支（`docs/t-15d-final-review`，基线 `main` `b0960c9`）

```text
$ node scripts/check.mjs
{
  "ok": true,
  "filesScanned": 114,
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
  "filesScanned": 114,
  "findings": []
}

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..175
# tests 175
# pass 175
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3610.070579

$ sha256sum release/study-agent.html
4b5e17d817d56c9c1082458e6d7ecc72462b7c5de8bfa63c2a8dbff4d5d6a021  release/study-agent.html
# 559366 bytes，与红队报告 §15.4 一致
```

### 5.2 红队报告 §15（`cf5cd47`，已合入 `main` `b0960c9`）

```text
$ node tests/redteam/g1-findings-repro.mjs
{ "script": "tests/redteam/g1-findings-repro.mjs", "total": 15, "passed": 15, "failed": 0, "failedIds": [] }

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 290, "passed": 290, "failed": 0, "failedIds": [] } }

$ node scripts/release_smoke.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "viewports": ["1440x900","1366x768","320x640"],
  "summary": { "total": 41, "passed": 41, "failed": 0 } }

# 红队 §15.5 结论：RT-T15E-01 closed / verified；剩余 findings 0 blocker / 0 major / 0 minor；T-15 红队通过
# G1 Gate 尚未签核；结构化 5 秒/60 秒/T0-T1 仍为 0/0
```

### 5.3 此前 T-15D/T-15E 本地设计 Chrome 157 / CDP 走查记录（本地私有，截图/JSON 未入库，本 PR 不提交截图）

```text
# T-15E RT-T15E-01 @ cf5cd47（本地 t15e_confirm.mjs：error:null，shots:6）
1440 第一条 open blocker（fnd-003）证据依据：detailsOpen=true；cardCount=2
每张 .fe-card: borderTop/Right/Bottom/Left="0px", radius="0px", shadow="none",
  background="rgb(255,255,255)", padding="8px 12px", overflowX=0
.fe-body: border 0px, radius 8px, shadow none, background="rgb(249, 250, 251)"
链: finding(border=true,shadow=false) → msg-card gate-card(border=true,shadow=true)；maxLayer=2
内容: 2/2 卡 hasDemoLabel/hasTitle/hasQuote/hasLocator/hasHash 均 true
摘要: "证据依据：2 张证据卡 · 0 项复算值"；overflow={doc:0, body:0, stream:0}
320: cardCount=2；同上 border/radius/shadow 全 0、五项内容完整、overflow={doc:0,body:0,stream:0}
工作台: clm-011 order=[dc-head,dc-text,evidence,findings,tech-details]；clm-006 numberItems=5 均核对一致；
  审稿闸门 5 卡 evidenceOpenDesktop=[true×5]；320 openCount=0/5；320 drawerWidth=294.4；overflow={doc:0,wb:0,panel:0}
M-01: before/during/after 均 wbClosed:false,width:"396px",ariaNow:"396"；after activeAction=open-quick-profile
m-02: quick closeAria="关闭快速画像"；new closeAria="关闭新建研究"
storage={local:0,session:0,cookie:""}；anchors=0；consoleErrors=[]；pageExceptions=[]；externalRequests=[]
```

## 6. 工程修正项与设计待办

- 本轮**无 blocker / major 修正项**：M-01、m-02 已由 `7211f7b` 修复并经 T-15D/红队复验确认；RT-T15E-01 已由 `cf5cd47` 修复、红队 §15 R2 290/290 关闭；`main` `b0960c9` 代码与 release 一致。
- **m-01（P2，设计待办，不阻塞）**：请设计侧在后续任务卡确认 320 双入口 padding `4px 12px` 为规格例外并同步 `c2-spec.md` §15.3.2 / `tokens.json`（或调整其他纵向间距后再统一为 `12px 16px`）；确认前保持现状。

## 7. 未覆盖项、残余风险与边界

1. **数据覆盖**：当前内置演示运行时（`eventsAtGate=41`）只有 `overreach`（2 条阻断）与 `no_evidence`（2 条阻断 + 1 条建议）发现，没有 `number_mismatch` finding；单条主张最多 2 张证据卡、5 项复算值、2 条审稿发现。因此「`number_mismatch` 默认展开复算值」「第 3 张起证据卡折叠」「第 6 项起复算值折叠」「第 4 条起审稿发现折叠」仅完成代码静态核对（`src/ui/app.js` 中 `findingEvidenceDetailsHTML`/`gateEvidenceDetailsHTML` 的 `open = f.category === 'number_mismatch'`、`ev-more`/`nr-more`/`fd-more` 逻辑），**未用真实数据在 Chrome 触发**；不得为此编造假数据。另留意：`findingEvidenceDetailsHTML` 对 `number_mismatch` 使用 `numberRefsRowsHTML(..., { limit: 5 })`，若未来真实数据 >5 项复算值，finding 展开体只显示前 5 项且无「展开其余」入口（当前数据不触发，建议后续任务卡确认）。
2. **无障碍口径**：对比度扫描基于真实 Chrome 计算色与 WCAG 2.x 相对亮度公式，全部 0 违规；键盘/焦点检查覆盖欢迎入口、路由卡按钮、返回修改、弹窗焦点返回；**未做 NVDA/VoiceOver 人工读屏走查**，自动扫描不等于无障碍合规。
3. **视觉观察**：320 首屏 F-04 边界句需滚动查看（规格只要求标题与两个入口首屏可见；边界句未折叠、滚动后完整可见）。320 finding 动作按钮高度 `26.2px` 属 T-13 基线既有样式，非 T-15C 引入，未在本次修改。320 移动抽屉不支持拖宽到 396px（移动端抽屉宽度 `min(92vw,370px)`），复验覆盖抽屉/scrim/宽度状态/焦点保持。
4. **口径**：本轮为最终视觉确认文档补齐；未改产品代码、`tests/`、`src/`、`design/c2-spec.md`、`tokens.json`、gate/契约/导出/回放/人工闸门；未新增功能/Agent/Flow；未实现 Composer 居中；**G1 Gate 未签核，结构化 5 秒 / 60 秒 / T0-T1 仍为 0/0**；不把自动走查写成用户可用或已通过用户验证。
