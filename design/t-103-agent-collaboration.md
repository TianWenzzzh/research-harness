# T-103A · 子 Agent 可用化 + Leader–Partner 协作面板设计规格

> 任务：T-103A（产品设计）。范围：**只写 `design/`**（本文件、静态线框 [`t-103-wireframe.html`](t-103-wireframe.html)、[`README.md`](README.md) 索引）；不改产品代码、测试、`release/`、`site/`、`scripts/`、`server/`、`web/`。
> 基线：`git fetch origin` 后实测 `origin/main` = `e0ef7c2d4bae763bf78b7a8de57effd1fe1f5b7c`（`e0ef7c2`，`fix(palette): T-102 修复命令面板禁用项重叠并合入红队终审报告 (#188)`），与任务卡一致。
> 日期：2026-12-22。环境：Linux 沙箱，Node `v22.23.4`，Chrome `157`（headless + CDP，`/opt/google/chrome/chrome`）；无 GitHub 凭据（`gh auth status`：未登录任何主机）。
> 口径：本文件是**现状审计 + 交互/视觉规格 + 验收判据**，不是工程实现；文中 AC 均**未实现、未运行**。线框是静态示意（纯 HTML/CSS、无 JS、无外链），**不是已实现产品界面**；线框/截图里的数值来自基线内置演示的真实运行记录与真实 DOM（2026-12-22 实测），并标注「由运行记录映射」。真人测试 **0/0**；无用户反馈可引用；不编造 Agent 消息、任务、产物、进度或时间戳。

---

## 0. 基线核对（先报告）

| 项 | 任务卡 | 实际（2026-12-22） | 处理 |
|---|---|---|---|
| `origin/main` | 上一轮 `e0ef7c2`，不同则以实际为准并报告 | `e0ef7c2d4bae763bf78b7a8de57effd1fe1f5b7c`（`e0ef7c2`） | 一致；本地新分支 `design/t-103-agent-collaboration` 建在该提交 |
| 离线产物 | — | `release/study-agent-harness.html` **937,648 B** / gzip9 **220,079** / `31d4f34b…4771f` | `perf_budget.mjs` 实测 `deterministic:true`、`matchesRelease:true` |
| 云端产物 | — | `release/study-agent-cloud.html` **294,813 B** / gzip9 **76,471** / `2e74c782…6ab09` | 同上 |
| legacy | 699,675 B / `39c4d3fc…13ba` 不变 | `release/study-agent.html` **699,675 B** / gzip9 162,244 / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | 与任务卡一致；本轮不改 legacy 及其共享源文件 |
| 预算上限（`perf_budget.mjs`） | — | harness 962,086 B / 224,933 gz（余量 **24,438 B / 4,854 gz**）；cloud 348,170 / 79,449（余量 53,357 / **2,978 gz**）；site 43,600 / 12,200（余量 9,676 / 2,074 gz） | 本设计只新增离线增强层（harness）；云端本轮不动 |
| 既有测试 | — | `npm test` **321 / 321 通过**（0 fail，约 38s）；`check.mjs` ok（324 文件，0 隐私命中）；`privacy_scan.mjs` ok（324 文件，0 findings） | 基线全绿；本轮只加设计文件，写入后复跑 |
| GitHub 凭据 | 无凭据时导出 patch/bundle 到共享目录并给 sha256 | `gh auth status` 未登录；无 `GH_TOKEN` | 未 push / 未开 PR / 未跑远端 CI；本地提交后导出 patch、bundle、sha256 到共享目录（§7.8） |
| 本任务改动 | 只写 `design/` | 仅新增本文件、`design/t-103-wireframe.html`、更新 `design/README.md` 索引；`private/t-103/**` 为本地审计证据（`.gitignore` 已忽略，不入库） | 产品代码 / 测试 / `release/` / `site/` / `scripts/` / `server/` / `web/` 均未改 |

---

## 1. 现状审计（问题）

### 1.1 方法与证据

- **真实 Chrome / CDP 审计**（只读 `release/study-agent-harness.html`，`file://`）：
  - 视口：`1440×900`、`1024×768`、`320×640`；状态：空闲欢迎、侧栏抽屉（320 打开）、等待人工闸门、完成（仅 1440 走完闸门→导出弹层→完成）；共 **12 张截图**、**0 console error / 0 外链请求**。
  - 证据：`private/t-103/audit.json`（侧栏 DOM / 计算样式 / 可访问性树 / 点击探针 / 工作台页签计数 / 闸门与完成态）、`private/t-103/stream-probe.json`（`#stream` 内真实锚点与计数）、`private/t-103/cards-probe.json`（各消息卡、finding 状态、卡片文本）、`private/t-103/shots/*.png`（12 张）。
- **运行时真值核对**（Node 直接跑 `src/harness/demo.js` 的 `runBuiltInDemo`，只读输出，不入库）：闸门时刻 **41 条事件**、完成时刻 **58 条事件**；产物记录 12 个不可变版本（9 个 logicalKey：`mission_brief` / `evidence_set` / `protocol` / `dataset_profile` / `analysis` / `claim_ledger` / `draft` / `review` / `dossier`；其中 `claim_ledger` / `draft` / `review` 有 v1→v2）；证据卡 5 张（3 张 `real_public` + 2 张 `demo_corpus`）；主张 12 条；审稿发现 5 条（3 `blocker` + 2 `major`）；人工决定 3 条（均为 `accept_fix`）；检查点 10 个。
- 说明：以上是**内置演示任务**在一次真实运行中的结果，会随运行与人工决定不同而变化；本规格只把它当**映射样例**，不写死任何数字。

### 1.2 侧栏 DOM / 可访问性 / 点击行为实测

**源码事实**（`src/ui/harness-template.html:18-40`、`src/ui/app.js:45-64`、`src/ui/app.js:830-904`、`web/template.html:19-42`、`web/app.js:12-19, 868-928`）：

- 离线侧栏：`<aside class="sidebar" id="sidebar" aria-label="导航与科研 Agent 列表">`，内含品牌、`#btnNew`、`.side-head`（`科研 Agent` + `6 个角色`）、`<ul class="agent-list" id="agentList" aria-label="6 个科研 Agent 及其当前状态">`、`#sideFoot`。
- 6 行由 `app.js` 的 `renderAgents()` 每次整段替换 `#agentList.innerHTML` 生成：
  ```html
  <li class="agent-row" data-role="reviewer" data-status="waiting">
    <span class="avatar alert" aria-hidden="true">审</span>
    <span class="agent-info">
      <span class="agent-name">审稿 <em>Reviewer</em></span>
      <span class="agent-action"><i class="dot waiting"></i><span>等待人工： 3 个阻断</span></span>
    </span>
  </li>
  ```
- `ROLES` 固定 6 个：`conductor` 协调编排 / `scout` 证据侦察 / `methodologist` 研究设计 / `analyst` 数据分析 / `synthesizer` 证据链草稿 / `reviewer` 审稿；`STAGE_DEFS` 固定 7 阶段（`frame / scout / design / analyze / draft / review / finalize`），`STAGE_ROLE_INDEX` 把 `frame` 与 `finalize` 都映到 `conductor`。
- 云端同壳：`web/template.html` 的 `#cloudAgentList` 与 `web/app.js` 的 `ROLES` / `cloudAgentStates()` / `renderCloudAgents()` 生成同样的 6 行 `<li class="agent-row" data-role data-status>`；云端每角色额外带 `stages` 数组。

**实测（基线 `e0ef7c2`，真实 Chrome）**：

| 维度 | 1440×900 | 1024×768 | 320×640 | 结论 |
|---|---|---|---|---|
| 侧栏形态 | 固定左栏 244×900，`x=0`；底 `#FAFAFA`；右边 1px | 固定左栏 244×768 | 离屏抽屉：`left=-282`，打开后 `left=0`、宽 **269**；`aria-expanded=true`，scrim 显示，焦点移到 `#btnSideClose`；关闭时 `inert` | 320 抽屉已有完整开合/焦点/遮罩行为，可复用 |
| `#agentList` | `<ul>`，`aria-label="6 个科研 Agent 及其当前状态"`，6 个 `<li>` | 同 | 同 | 列表语义存在，但**元素本身不可操作** |
| 行属性 | `data-role`、`data-status`；**无** `role` / `tabindex` / `aria-label` / `aria-current` / `aria-expanded` / `aria-controls` | 同 | 同 | 非按钮、非选项、非链接 |
| 可聚焦性 | 6 行均不可聚焦：`li.focus()` 后 `document.activeElement` 仍为 `BODY`；侧栏唯一可聚焦交互控件是 `#btnNew`（`#btnSideClose` 仅抽屉显示） | 同 | 抽屉打开后焦点在 `#btnSideClose`；6 行仍不可聚焦 | 键盘用户**无法到达**任何 Agent |
| 点击行为 | `li.click()` 后：无弹层、无面板、`#stream` HTML 长度不变（3,440）、无 `aria-expanded` 变化、`cursor:auto` | 同 | 同 | 「只有展示效果」的根因：**没有点击处理、没有目标 DOM、没有语义** |
| 键盘 Enter | 行上派发 `Enter` 无任何效果 | 同 | 同 | 同上 |
| 可访问性树 | 角色名/状态以 `StaticText` 暴露；状态点 `<i class="dot">` 在 CSS 中 `display:none`（T-98 去除装饰点），无 `aria-hidden` | 同 | 同 | 读屏可听到文字，但听不到「可打开/已展开」 |
| 行尺寸/样式 | 行高 **48px**、宽 219（1440） / 244（320 抽屉），圆角 10px；头像 24×24；名 13px/600 `#18181B`；状态 12px `#5F5F6A` | 同 | 同 | 48px 已满足触控 ≥40；无需改行高（T-98 §4.5 的 36/20 与现状有偏差，本轮不为对齐而回退） |

**闸门态实测（三视口一致）**：`#statusChip` = `等待人工 · 3 项待处理`；`#stageNow` = `阶段 6/7 · 审稿 · 等待人工`；行状态：`conductor:idle`（文案「等待人工 · 等待人工：阻断项」，存在重复措辞）、`scout/methodologist/analyst/synthesizer:done`、`reviewer:waiting`（「等待人工： 3 个阻断」）。**完成态**：6 行全部 `done`，`#statusChip` = `已完成`，`#stageNow` = `阶段 7/7 · 定稿与导出 · 已完成`。

### 1.3 真实数据可得性（关键约束）

- `src/ui/app.js` 与 Harness 运行时被打包进闭包（`scripts/build_harness.mjs:263-280`），**未向 `window` 暴露 `view` / `snapshot`**；`harness.js` 是同一页面后加载的独立 `<script>`，只能读 **DOM** 与监听 DOM 变化。本任务又明确**不改共享 `app.js`**，因此：**所有「真实数据」必须从已渲染的真实 DOM 映射，按运行记录映射；不得在 `harness.js` 内重算或编造证据、主张、发现、决定。**
- 已确认的**真实 DOM 数据源**（三视口实测）：

| # | DOM 源 | 能读到的真实字段 | 可用时机 / 限制 |
|---|---|---|---|
| D1 | `#stages .stage[data-phase]`（7 项）class / `aria-label` | 各阶段 `done` / `active` / `waiting` / `ready` / 待运行；阶段序号与中文名 | **始终可用**；无时间戳 |
| D2 | `#agentList .agent-row[data-role][data-status]` + `.agent-action` 文本 | 6 角色当前状态与原状态文案 | 始终可用；每次 `renderAgents()` 会整体替换 |
| D3 | `#statusChip` / `#progressText` / `#stageNow` | 全局运行状态、完成数 `x / 7`、当前阶段 | 始终可用 |
| D4 | `#wbTabs .wb-tab[data-wb-tab] .cnt` | 4 个计数：产物 `6/7`→`7/7`（已生成行/7 行）、证据与主张 `12`（有草稿后=主张数，此前=证据卡数）、审稿闸门 `3`→`0`（**open blocker 数**，不是发现总数）、运行轨迹 `41`→`58`（事件总数） | **始终可用**（即使工作台关闭，`#wbTabs` 已渲染）；需按语义解读，不能当「证据卡数/发现总数」 |
| D5 | `#stream` 消息卡 `[data-card]`：`plan`(#planCard) / `evidence` / `analysis` / `draft` / `review`(#reviewCard) / `gate`(#gateCard) / `finalize`(#finalizeCard)，及 `#blockerSummary`、`#alertSlot` | 界定问题与范围、证据卡文本「检索到 5 张证据卡（2 张演示语料 · 非真实文献、3 张真实公开数据/文献）」、确定性统计值、草稿「当前 12 条主张…（第 1 版/第 2 版…）」、审稿发现原文、闸门与最终导出提示 | **始终可用**（运行后）；**没有独立的「研究设计」消息卡**（Methodologist 无 `[data-card]`，只能从工作台产物行与轨迹获得） |
| D6 | `#stream .finding[data-finding][data-severity][data-status]` | 发现总数 5、严重度（`blocker` 3 / `major` 2）、状态（闸门 `open` → 完成后 3 条 `resolved`、2 条 `major` 仍 `open`） | 始终可用（阶段 06 后）；重复的 `.finding` 类可去重 |
| D7 | `#stream .gd-record`（闸门决定记录） | 已完成决定 3 条及理由文本（如「已接受修改 · 理由：采纳 Reviewer 建议改写（工作台人工闸门）」） | 完成后可用；闸门态为 0 条 |
| D8 | `#wbPanel` 当前激活页签的真实子 DOM（`MutationObserver` 观察缓存，**仅内存**） | 产物行 `.artifact-row[data-artifact]`（key / 真实产物 ID / producer / 已生成或待生成）；产物详情 `.artifact-detail`（版本链与 `输入引用`）；证据赞成/主张子页签 `[data-evidence-sub]`（「主张 12」「证据卡 5」）；审稿闸门 `[data-panel-finding]`；轨迹 `.trace-item`（`#seq`、中文事件类型、actor、step、detail） | **只有该页签被渲染过才可读**；必须缓存，缺失时显示真实空态 + 打开对应页签的真实动作 |
| D9 | 320 抽屉 `#btnMobileAgents` / `#btnSideClose` / `#scrim` 与 `#sidebar` 的 `open` / `inert` | 抽屉开合、返回焦点 | 复用之 |

- **缺失字段（DOM 不提供，必须不编造）**：
  1. 具体时间戳（`traceItem` 只渲染 `#seq` 与中文类型，不渲染 `at`；时间线**不显示时间**）。
  2. `step_finished.payload.contextRefs` 的完整内容（轨迹 detail 只写「contextRefs 已记录」；交接只能按**固定工作流 + 真实产物**推导）。
  3. Methodologist 的独立消息卡（无 `[data-card]`；只能读工作台 `protocol` 产物行/详情或轨迹 `artifact_created`）。
  4. 完整不可变版本链默认不可见（产物行只显示最新 `art-…-vN`；v1/v2 全量只在选中产物详情/导出清单/轨迹中出现）。
  5. 未打开过的页签里的列表（产物/证据/轨迹/闸门面板）。
  6. 单角色事件条数与 token/耗时（DOM 无；不显示）。

### 1.4 每个 Agent 可映射的真实数据（由运行记录映射）

> 下表「闸门态 / 完成态」为本次内置演示实测（2026-12-22）；实现时一律动态读取，不写死。

| Agent | 阶段（D1/D3） | 产物（D4/D5/D8） | 证据（D5/D8） | 主张（D5/D4/D8） | 发现（D6/D4） | 决定（D7/D5） | 事件（D8） | 交接（推导） |
|---|---|---|---|---|---|---|---|---|
| **协调编排 Conductor（Leader）** | 阶段 01 界定问题；阶段 07 定稿与导出（闸门态 01 done / 07 待运行；完成态 01+07 done） | `brief`：`art-mission-brief-v1 · conductor`；`dossier`：闸门态 `— · 待生成` → 完成态 `art-dossier-v1 · conductor` | —（引用「5 张证据卡」于 plan 卡） | —（引用「12 条主张」于 completed 摘要） | —（不改写发现） | 完成态 3 条（接受修改 3；提示 2 条公开披露）；闸门态 0 条 | 运行开始 `#1`、各阶段 `step_started / step_finished`、运行结束 `#58`（actor 为 `conductor`）；仅轨迹缓存可读 | 01 输出 `art-mission-brief-v1` → 02；06 + 人工闸门 + 复核 → 07 输出 `art-dossier-v1` → 导出 3 文件 |
| **证据侦察 Scout（Partner）** | 阶段 02 证据侦察（闸门态/完成态均 done） | `evidence`：`art-evidence-set-v1 · scout` | 5 张：真实公开 3 + 演示语料 2（evidence 卡原文；工作台证据子页签「证据卡 5」） | —（不改写主张） | — | — | `#7 search_evidence`、`#9 write_artifact`、`#8 artifact_created`（轨迹缓存） | 接收 `art-mission-brief-v1` → 输出 `art-evidence-set-v1` + 5 张证据卡 → 03 |
| **研究设计 Methodologist（Partner）** | 阶段 03 研究设计（done） | `protocol`：`art-protocol-v1 · methodologist`（详情：`observational_secondary_analysis`，目标 G3，计划 4 项，缺失策略 `pairwise_complete` 成对完整） | —（引用 5 张 evidenceIds） | — | — | — | `#12 artifact_created`、`#13 write_artifact`（轨迹缓存） | 接收 `art-mission-brief-v1` + `art-evidence-set-v1` → `art-protocol-v1` → 04 |
| **数据分析 Analyst（Partner）** | 阶段 04 数据分析（done） | `analysis` 行：`art-dataset-profile-v1, art-analysis-v1 · analyst` | —（统计数字来源） | — | — | — | `#16 parse_csv`、`#17 dataset_profile`、`#20 compute_stats`、`#18/#21 artifact_created`（轨迹缓存） | 接收 `art-protocol-v1` → 输出 `art-dataset-profile-v1` + `art-analysis-v1` → 05 |
| **证据链草稿 Synthesizer（Partner）** | 阶段 05 证据链草稿（done）；人工闸门后**再触发修订** | 闸门态 `art-claim-ledger-v1, art-draft-v1`；完成态 `art-claim-ledger-v2, art-draft-v2`（`supersedes` 旧版；草稿「第 2 版，基于上一版修订（新版本保留旧版）」） | —（12 条主张挂接 5 张证据卡/分析产物） | 12 条（D4 `evidence` 计数 12；草稿卡「当前 12 条主张…」；工作台主张子页签「主张 12」）；完成态 clm-011 改为关联表述（`r = 0.098, n = 395`）、clm-012 降级为待验证假设 | 接受 5 条审稿发现（3 条 blocker 经 3 条决定修订） | 闸门态 0 条 → 完成态 3 条 `accept_fix` | `#25/#27` 写 v1、`#46/#48` 写 v2、`#47/#49 tool_called`（轨迹缓存） | 05 输出 `art-claim-ledger-v1` + `art-draft-v1` → 06；人工闸门 3 条决定 → 修订 v2 → 06 复核 |
| **审稿 Reviewer（Partner）** | 阶段 06 审稿（闸门态 UI 为 `waiting`；完成态 `done`/「已解除」） | `review`：闸门态 `art-review-v1 · reviewer` → 完成态 `art-review-v2` | —（校验证据卡类别） | 涉及 5 条发现对应的 clm-001/002/011/012（`[data-jump-claim]`） | **5 条**：闸门态 3 `blocker open`（fnd-003/004/005）+ 2 `major open`（fnd-001/002）；完成态 3 `blocker resolved` + 2 `major open`（保持公开披露） | 闸门态 0 → 完成态 3 条 | `#31 verify_claims`、`#32 artifact_created`、`#35–39 finding_created`、`#50–52` 复核（轨迹缓存） | 接收 `art-draft-v1` + `art-claim-ledger-v1` → 输出 `art-review-v1` + 5 发现 → **人工闸门**；决定后复核 → `art-review-v2` → 07 |
| **人工闸门（不是 Agent）** | 位于阶段 06 与 07 之间（不计入 7 阶段） | — | — | 3 条待处理阻断涉及的主张 | 待处理阻断 `3`（D4 `gate` 计数 = `3`→`0`） | 3 条：接受修改/手动改写/写理由覆盖；写理由覆盖必须显示「人工覆盖，不算系统通过」 | `gate_waiting #41`、`gate_decided #42–44`、`step_finished(human_gate) #53`（轨迹缓存） | 06 → 人工闸门 → 05 修订 + 07 定稿 |

### 1.5 缺失字段与推导规则（实现必须遵守）

| 目标字段 | 真实来源 | 缺失 / 未到达时 | 推导规则（全部标注「由运行记录映射」） |
|---|---|---|---|
| 角色状态（归一化 6 档） | D2 `data-status` + D1 阶段 class + D3 `#statusChip` | `#statusChip` 含「待运行」→ `待命` | 优先级：`运行失败`（含「运行失败」）> `等待人工`（含「等待人工」且角色为 Reviewer 或 Conductor）> `运行中`（含「运行中」且该角色阶段有 `active`）> `已暂停`（含「已暂停」且下一阶段属于该角色）> `待定稿`（含「待导出」→ 仅 Conductor）> `已完成`（该角色全部阶段 `done`：Conductor 需 01 与 07 均 done；Reviewer 需 06 done 且无 open blocker）> `待命`。闸门态 Conductor 的原始文案「等待人工 · 等待人工：阻断项」在增强层归一为「等待人工 · 等待人工闸门」，不改 `#agentList` 原始生成逻辑（如需改文案归工程）。 |
| 当前任务 | D2 `.agent-action` 文本；D1 阶段名；D5 卡片摘要 | 无运行 → 「尚未开始」 | 运行中/已暂停：直接显示 `.agent-action`（如「正在拆解研究问题与范围」）；完成后：显示「已完成 · 阶段 0N <阶段名>」+ 真实产出摘要（如「证据集 `art-evidence-set-v1` · 5 张证据卡」）；等待人工：Reviewer 显示「等待人工 · 3 项待处理」、Conductor 显示「等待人工闸门」。**不生成新句子冒充 Agent 话语。** |
| 产物计数与列表 | D8 `.artifact-row` 缓存（`data-artifact` + `.a-meta`）；D4 `artifacts` `x/7`；D5 卡片文本 | 缓存未命中 → 显示 `产物 x/7（已生成）` + 按钮「打开产物查看列表」，列表区写「尚未读取到产物列表」 | 行 key→角色：`brief`→conductor、`evidence`→scout、`protocol`→methodologist、`analysis`→analyst、`draft`→synthesizer、`review`→reviewer、`dossier`→conductor（完成态才 ready）。一行内逗号分隔的 `art-…-vN` 计入该角色产物 ID 列表；`待生成` 行不计入。**不把 12 个版本记录说成 12 个产物行**：版本数只在轨迹缓存/导出清单中出现时显示。 |
| 证据计数与类别 | D5 evidence 卡原文「5 张证据卡（2 张演示语料 · 非真实文献、3 张真实公开数据/文献）」；D8 证据子页签「证据卡 N」 | 未到阶段 02 → 空态 | 仅 Scout 显示证据区；其他角色显示「由证据侦察产出（5 张证据卡）」的只读引用，不重复计数。证据卡类别用现有词：真实公开来源 / 演示语料 / 合成反例 / 用户提供 / 模型生成；**不得把演示语料写成真实文献**。 |
| 主张计数与列表 | D5 draft 卡「当前 N 条主张（第 v 版…）」；D4 `evidence` 计数（有草稿时）；D8 主张子页签 `[data-claim]`；D5 `[data-jump-claim]` | 改动前（无 draft）无主张区 | 仅 Synthesizer 显示主张区；计数优先用 draft 卡的正则 `当前 (\d+) 条主张`，缺失时用 D4 `evidence` 计数；列表用 D8 缓存（全部），未缓存时列出去重后的 D5 可见主张（如实标注「当前页可见 N 条」）。核验状态词沿用现有口径（已确认/证据较弱/需补证据/不支持/矛盾/未核验）。 |
| 发现计数与列表 | D6 `#stream .finding[data-finding]`（去重）；D4 `gate` 计数（open blocker） | 阶段 06 前为空 | 发现总数 = 去重后的 `data-finding` 数；待处理阻断 = `data-severity=blocker` 且 `data-status=open` 的条数（应与 D4 `gate` 一致；不一致时以 D6 为准并在 dev 注记，不写入界面）。完成态展示「3 已接受修改/解决 · 2 重要项保持公开披露」。 |
| 决定计数与列表 | D7 `.gd-record`；D5 finalize 卡「接受修改 N 条；提示项保持公开披露 M 条」 | 闸门处理前 0 条 | 只统计 `.gd-record` 真实记录；动作词只用「接受修改 / 手动改写 / 写理由覆盖」，结果词只用「已接受修改 / 已手动改写 / 已写理由覆盖（人工覆盖，不算系统通过）」。 |
| 事件计数与列表 | D4 `trace` 计数（总数）；D8 `.trace-item` 缓存（`#seq`、中文类型、actor、step、detail） | 缓存未命中 → 显示总数 + 「打开运行轨迹」动作；不显示假事件 | 仅缓存可用时展示事件行；按 `#seq` 升序；**不显示时间戳**；角色归并：`阶段开始/阶段完成/阶段失败` → 由 `detail` 里的 `step=` 经阶段→角色映射（`frame/finalize`→conductor 等）；`工具调用 / 产物生成 / 审稿发现` → 用 actor（`conductor/scout/...`）；`运行开始 / 运行结束` → 系统（归 Conductor 汇总）；`等待人工决定 / 人工决定已记录` → 人工闸门节点。 |
| 上下游交接 | 固定 7 阶段顺序 + 真实产物行/卡片/闸门状态 | 源阶段未完成 → 显示「尚未交接 · 轮到阶段 0N」 | 不读取、不编造自由文本交接消息；每条交接标注「由运行记录映射」，并只在**源产物真实存在**时显示产物 ID（见 §1.4 交接列）。人工闸门后「回到 05 修订」的箭头只在 `.gd-record` > 0 时出现。 |
| 阶段进度 | D1 classes / `aria-label` + D3 | 未运行 → `0 / 7` | `x / 7` 用 D3 `#progressText`；不要自行数（等待人工时显示 `6 / 7 完成 · 等待人工`）。 |

### 1.6 问题清单（按优先级）

| ID | 级别 | 问题 | 证据 | 影响 | 对应 |
|---|---|---|---|---|---|
| I-01 | **P0** | 6 个 Agent 行只是不可聚焦、不可点击的 `<li>`；没有真实入口 | `audit.json` `idle.clickProbe`：点击前后 activeElement=BODY、无弹层、无 DOM 变化；`tabIndex:null` | 用户原话「仅仅有展示效果」；键盘/触屏都无法进入 | §2 |
| I-02 | **P0** | 没有「Agent 在做什么/产出了什么」的聚合视图；6 行只有一句状态 | 截图 `1440x900-gate.png` 侧栏 vs 真实 5 发现/12 主张/3 决定/58 事件只在工作台与长消息流里 | 无法 5 秒看懂 6 个角色如何分工与接力 | §3 |
| I-03 | **P1** | 无协作过程视图：7 阶段、交接、审稿阻断、人工闸门分散在进度条、消息流、工作台四页签 | `audit.json` `gate.wbDom` / `cards-probe.json` | Leader–Partner 如何工作只能靠逐段阅读长流 | §3 |
| I-04 | **P1** | 角色状态文案有重复/不统一：Conductor 闸门态「等待人工 · 等待人工：阻断项」；Reviewer「等待人工： 3 个阻断」 | `audit.json` `gate.sidebar.rows` | 读起来像占位；与顶部「等待人工 · 3 项待处理」不同构 | §2.3、§4.1（增强层归一，不改 app.js） |
| I-05 | **P1** | 状态点 `.dot` 被全局 `display:none`，但仍在 DOM 且无 `aria-hidden`；行内滚动/焦点无样式 | `harness.css` `.dot{…display:none}`；`audit.json` `dotStyle.w=0` | 无障碍树噪声；新按钮需自带焦点环 | §2.2、§7.3 |
| I-06 | **P2** | 无「运行记录真实字段」与「静态角色定义」的视觉区分；易让用户以为 Agent 在实时对话 | 现状行只有短句；线框/文案需明确边界 | 容易滑向「假聊天/假进度」 | §3.7、§4.2 |
| I-07 | **P2** | 真实数据无时间戳、无 `contextRefs` 文本、Methodologist 无消息卡；若实现者不察会臆造 | `cards-probe.json`（7 张卡无 design）；`traceDetail` 不输出 `at` | 编造风险 | §1.3、§1.5 |
| I-08 | **P2** | 预算余量偏紧：harness gzip 余量 4,854 B，新增代码须克制 | `perf_budget` 实测 | 若实现臃肿会撞硬预算 | §7.7、AC-26 |

---

## 2. Agent 详情规格

### 2.1 目标与信息架构

**目标**：点击/键盘进入任一 Agent 后，能在一个面板里回答四个问题——「它负责什么、现在到哪一步、真实产出了什么、下一步交给谁」，并能一键跳到真实产物/证据/主张/发现/事件。

**面板结构（自上而下，固定顺序）**：

1. **Header**：角色标识（20×20 中性底单字，沿用现有 `.avatar` 风格，不新增彩色头像）+ `协调编排` + `Conductor` + `role=conductor`（mono 12px）+ 状态 chip（§1.5）+ 关闭按钮（内联 SVG 16px，`aria-label="关闭 Agent 详情"`）。
2. **来源说明**：12px `#71717A`「由本次运行记录映射 · 不是 Agent 对话」。
3. **职责与边界**（静态角色定义）：2–3 条职责 + 1 条「边界」；固定文案见 §2.3 表；不随运行变化。
4. **当前任务 / 状态**：归一化状态 + 真实任务句（§1.5）+ 阶段行「阶段 01 界定问题 · 阶段 07 定稿与导出」+ 触发说明（未轮到时空态：见 §2.4）。
5. **真实产出（由运行记录映射）**：按角色显示真实类型区块：
   - 「产物」列表：每行 `art-…-vN`（mono 12px）+ 类型中文名 + 状态（已生成/待生成）；行可点=打开工作台对应产物。
   - 「证据」（仅 Scout）：「证据卡 5 · 真实公开 3 · 演示语料 2」+ 可点的证据标题摘要（取 D5/D8 真实文本）。
   - 「主张」（仅 Synthesizer）：「主张 12」+ 核验状态分布（来自 D8/D5 可读部分；读不到就只给计数）+ 前 3 条真实主张摘要（截断 44 字）+「查看全部主张」。
   - 「审稿发现」（仅 Reviewer；Synthesizer/Conductor 只读引用计数）：「5 条 · 待处理阻断 3 · 重要 2」（完成态「3 已接受修改 · 2 重要项公开披露」）+ 逐条 `fnd-00N · 类别 · 状态`（可点=打开审稿闸门）。
   - 「人工决定」（Conductor / Synthesizer / Reviewer 在完成后显示）：「3 条 · 接受修改 3」+ 理由摘要；等待人工时显示「等待人工 · 3 项待处理 → 去处理（3）」。
   - 「运行事件」：显示 D4 总数；若 D8 轨迹缓存可用，列出该角色前 5 条真实事件 `#seq · 类型 · detail`；否则显示「打开运行轨迹查看」。
6. **上下游交接**（由运行记录映射）：两行——
   - 上游：`阶段 01 · 协调编排（art-mission-brief-v1）`；未到达则「— · 尚未接收」。
   - 下游：`阶段 03 · 研究设计（→ art-protocol-v1）`；未完成则「等待你/前序产物」。
   - 每行带状态词：`已交接` / `待交接` / `未到达`；箭头用内联 SVG（不用字符/emoji）。
7. **动作区**：仅显示当前真实可用的动作（见 §2.3）；主按钮至多 1 个。最后固定一个次要动作「查看协作面板」。
8. **Footer 注记**：12px `#71717A`「离线 · 0 模型调用 · 不写浏览器存储」。

### 2.2 入口、列表语义与键盘模型

- **入口改造（仅增强层，不改 app.js）**：
  - `harness.js` 监听 `#agentList` 的 `childList`（`MutationObserver`，rAF 合并），对每个 `li.agent-row` 幂等处理：若尚未包裹，则创建 `<button type="button" class="agent-open" data-agent-open="<role>" aria-expanded="false" aria-controls="agentDetail">`，把原有的 `.avatar` 与 `.agent-info` 两个 `<span>` 原样移入按钮，按钮追加到 `li` 内；`li` 保留 `data-role` / `data-status` / `.agent-row`（`app.js` 再次整段重绘后会自动重新包裹）。
  - `#agentList` 设 `role="list"`（显式保留列表语义）；按钮带 `aria-label="查看 <中文名> <English> 详情：<状态或任务>"`（文本来自 D2，由增强层拼装）。
  - **Roving tabindex**：6 个按钮中仅「当前 active」一个 `tabindex="0"`，其余 `tabindex="-1"`；侧栏 Tab 顺序为：`#btnNew` → 当前 Agent 行 →（工作台/主内容）。320 抽屉打开时，`#btnSideClose` 仍在最前，依次 `#btnNew` → 当前 Agent 行。注意 `app.js` 的 `setDrawerTabOrder` 会按保存的 `tabindex` 恢复，roving 值必须写回 `tabindex` 属性（不是只剩内存）。
  - `#agentList` 上做**事件委托**（click / keydown），避免重绘后丢监听；若重绘发生时焦点正落在某个 Agent 按钮上（`document.activeElement === body` 且记录过 `activeRole`），重包裹后把焦点恢复到同角色按钮（防止运行中状态刷新把焦点丢回 body）。
- **键盘**：

| 场景 | 键 | 行为 |
|---|---|---|
| Agent 列表（焦点在行按钮） | `ArrowDown` / `ArrowUp` | 移动到下一/上一个 Agent（不循环；`Home`/`End` 到首/尾）；更新 roving tabindex 与焦点；**不**自动打开详情（避免误触），但若详情已打开则**同步切换**到新角色并播报 |
| 同上 | `Enter` / `Space` | 打开该 Agent 详情（原生 button click）；若已打开同一角色则关闭 |
| 同上 | `Home` / `End` | 首个 / 最后一个 Agent |
| 详情打开（1440 非模态） | `Esc` | 关闭详情并把焦点还给触发行 |
| 详情打开（1024 / 320 模态） | `Tab` / `Shift+Tab` | 焦点在面板内循环（关闭按钮 → 动作按钮 → 可点条目 → 回到关闭按钮）；面板设 `role="dialog" aria-modal="true"`，`#app` 设 `inert` + `aria-hidden="true"` |
| 详情打开（1024 / 320） | `Esc` | 关闭详情、解除 `inert`、焦点还给触发行；320 下**不关闭**侧栏抽屉（回到列表继续选） |
| 详情内 | `Enter` / `Space` | 激活当前条目/动作（原生 button） |
| 全局输入框/弹层 | — | 焦点在 `input/textarea/select/[contenteditable]` 或命令面板/帮助/导出/新建弹窗打开时，不响应 Agent 快捷键；`?` 帮助浮层保留现有逻辑（实现后可在帮助列表追加一行 Agent 列表键位——只列已实现键） |

- **重绘/播报**：复用现有 `t93Announce`（`#routeAnnounce`/live region）或新建 `#agentAnnounce`（`role=status aria-live=polite`）；打开播报「已打开 审稿 Reviewer 详情」；切换播报「审稿 Reviewer · 等待人工」；关闭播报「已关闭 Agent 详情」。
- **焦点落点**：打开后焦点落在 `#agentDetailTitle`（`tabindex="-1"`），避免直接落到关闭按钮造成「刚打开就想关」；关闭回焦到触发按钮（记录 `t103.lastTrigger`）。
- **`aria-expanded` / `aria-current`**：打开某角色时，该行按钮 `aria-expanded="true"`、`aria-current="true"`；关闭后移除。

### 2.3 六角色内容规格（静态定义 + 真实输出）

> 「职责/边界」是产品固定角色定义（与 `src/harness/agents.js` 的真实能力一致）；「真实输出」按 §1.5 动态映射，不写死。

| 角色 | 职责（固定） | 边界（固定） | 角色相关真实输出区块 | 主动作（随状态） |
|---|---|---|---|---|
| **协调编排 Conductor**（Leader） | 阶段 01 拆解研究问题、范围与不回答；编排 7 阶段顺序与交接；阶段 07 汇总研究档案并触发导出 | 不替代人工闸门拍板；不写证据卡/主张/草稿；不改写审稿发现 | 产物（研究简报、研究档案）；人工决定（完成后）；事件（运行开始/结束、阶段事件）；Leader 摘要 | 等待人工：「去处理（N）」；完成：「查看研究档案」（打开产物·研究档案）；未运行：「载入内置演示」 |
| **证据侦察 Scout** | 阶段 02 装配证据卡，逐张标注来源、类别、相关性与局限 | 不写主张；不判定 `supported`；非真实公开来源不得支撑 `supported`（证据门控） | 产物（证据集）；证据卡（5 张：3 真实公开 + 2 演示语料）；事件 | 已生成：「查看证据」→ 工作台·证据与主张（证据卡子页签）；未轮到：「回到当前阶段」 |
| **研究设计 Methodologist** | 阶段 03 产出研究设计：设计类型、目标变量、候选变量、分析计划、缺失策略、局限 | 不运行统计；不改写证据卡/主张；不编造变量 | 产物（研究设计 `art-protocol-v1`）；事件（`artifact_created`/`write_artifact`） | 已生成：「查看产物」→ 工作台·产物并选中「研究设计」；未轮到：「回到当前阶段」 |
| **数据分析 Analyst** | 阶段 04 解析数据集并运行确定性统计：数据画像、n 与缺失、Pearson 相关、分组均值；相关只作关联描述 | 不做因果推断；不写主张/草稿；不改写设计 | 产物（数据画像 + 分析结果）；统计摘要（来自 analysis 卡真实值）；事件 | 已生成：「查看产物」→ 选中「分析结果」；「查看事件」 |
| **证据链草稿 Synthesizer** | 阶段 05 产出主张台账与草稿（`draft` 唯一写者）；人工闸门后按决定修订并生成新版本（旧版保留） | 不给无依据主张标 `supported`；不自行通过审稿；不跳过人工闸门 | 产物（主张台账 + 草稿，v1→v2）；主张（12 条）；人工决定（3 条）；事件 | 已生成：「查看主张」→ 工作台·证据与主张（主张子页签）；完成：「查看草稿产物」；未轮到：「回到当前阶段」 |
| **审稿 Reviewer** | 阶段 06 校验主张与证据/数字引用，输出审稿发现；有阻断时阻塞人工闸门；决定后复核并更新状态 | 不修改原始产物/主张/草稿；open blocker 未清不得定稿；人工覆盖只记 `overridden`（「人工覆盖，不算系统通过」） | 产物（审稿意见 `art-review-v1/v2`）；审稿发现（5 条：3 阻断 + 2 重要）；人工决定（完成态）；事件 | 等待人工：「去处理（3）」；完成：「查看审稿发现」→ 工作台·审稿闸门；未轮到：「回到当前阶段」 |

**动作白名单**（只在这些目标真实存在时渲染，目标不存在则**不渲染**，不退化成假禁用按钮）：

| 动作 | 真实目标 | 行为 |
|---|---|---|
| 查看产物 | `#wbTabs [data-wb-tab="artifacts"]` 存在且本角色有已生成产物 | 关闭详情（模态下）→ 打开工作台 → 切到「产物」→ 点击对应 `.artifact-row[data-artifact]` → 聚焦该行；播报「已打开产物：研究设计」 |
| 查看证据 | `[data-wb-tab="evidence"]` 存在且存在证据卡/主张 | 打开工作台·证据与主张 → 若角色=Scout 切到证据卡子页签，若=Synthesizer 切到主张子页签 → 聚焦首个真实条目 |
| 查看主张 | 同「查看证据」，目标=主张子页签 | 同上；完成后定向到首条 |
| 查看事件 | `[data-wb-tab="trace"]` 存在且 `trace` 计数 > 0 | 打开工作台·运行轨迹 → 若轨迹缓存有本角色事件则滚动/聚焦首条；否则聚焦列表首行；播报「已打开运行轨迹（共 N 条）」 |
| 查看审稿发现 / 查看决定 | 审稿/人工闸门存在（`#reviewCard` 或 `.finding` 或 `.gd-record`） | 打开工作台·审稿闸门；若等待人工且有阻断 → 等价「去处理（N）」 |
| 去处理（N） | `#alertSlot [data-goto-gate]` 或 `#blockerSummary .bs-item[data-goto-finding]` 存在 | 关闭详情 → 点击该真实按钮（复用现有定位/聚焦/播报） |
| 查看研究档案 / 导出 | `#finalizeCard [data-export]` 或 `#alertSlot [data-export]` 存在 | 关闭详情 → 打开工作台·产物并选中「研究档案」，或点击该导出按钮（以真实存在者为准） |
| 回到当前阶段 | `#stages .stage[aria-current="step"], .stage.active, .stage.waiting` 之一存在 | 关闭详情（模态下）→ 滚动到当前阶段并聚焦 `.stage`（加 `tabindex="-1"` 临时）→ 播报「已定位到 阶段 6/7 · 审稿」 |
| 查看协作面板 | `#btnCollabPanel` 存在 | 关闭详情并打开协作面板（§3） |

### 2.4 状态矩阵与空态

| 运行状态 | 详情主状态 | 当前任务区 | 真实产出区 | 动作区 |
|---|---|---|---|---|
| 空闲（`#statusChip` 含「待运行」） | 待命 | 「尚未开始运行。轮到本角色时自动开始。」+ 触发阶段（如「阶段 02 · 证据侦察」） | 全部空态：「尚无真实产出 · 运行后会在这里显示证据」；**不显示 0 计数的假列表** | 仅「载入内置演示」（若 `#btnLoadDemo` 可用）与「回到当前阶段」/关闭 |
| 未轮到（前序阶段未完成） | 待命 · 尚未轮到 | 「将在阶段 0N <阶段名> 开始；触发：阶段 0(N-1) 完成后接收真实产物。」 | 空态文案「尚未轮到：轮到本阶段并完成后，这里会出现真实产物与交接。」 | 仅「回到当前阶段」/关闭（若前序产物可看可给「查看上游产物」） |
| 运行中（该角色阶段 active） | 运行中 | `.agent-action` 真实文案（如「正在检索证据卡并标注相关性」）；无百分比、无假进度 | 已产出的显示；未产出的空态 | 当前可用的真实动作（如「回到当前阶段」） |
| 已暂停（下一阶段属于该角色） | 已暂停 | 「已暂停 · 等待继续」；无自动动画 | 保留已生成 | 回到当前阶段/关闭 |
| 等待人工（Reviewer / Conductor） | 等待人工 | Reviewer：「等待人工 · 3 项待处理」；Conductor：「等待人工闸门 · 等待你处理 3 项阻断」 | 审稿意见 + 5 发现；Conductor 显示研究简报与待定稿状态 | **主按钮「去处理（3）」**；查看发现/事件；查看协作面板 |
| 待定稿（`待导出`） | 待定稿（Conductor）/ 已完成（其他） | Conductor：「人工闸门已完成 · 等待定稿与导出」 | 全部产物；3 决定；12 主张 | 主按钮「查看研究档案」/「导出研究档案」 |
| 已完成 | 已完成 | 「已完成 · 阶段 07 定稿与导出」/ 各角色「已完成」 | 全部真实产物/发现/决定/事件（含 v2） | 查看产物/主张/发现/事件/档案 |
| 运行失败 | 运行失败（失败阶段及之后）/ 已完成（已过阶段） | 「运行失败 · 等待重新运行」+ 真实错误摘要（取自 `#alertSlot` 中可见的「运行失败：…」文本；读不到就只写状态） | 已完成阶段保留真实产出；失败阶段空态 | 回到当前阶段/关闭；不提供「重试」假按钮 |

- 空态视觉：标题 13px/600 + 说明 12px `#71717A`，无插图、无大图标（T-98 §4.4）；空态必须回答「什么时候会有数据」。
- 不使用 loading 骨架（离线同步）；若实现中出现异步延迟，只显示静态文案「正在读取本次运行记录…」+ `aria-busy="true"`，不转圈。

### 2.5 响应式（320 / 1024 / 1440）

| 断点 | 形态 | 尺寸与定位 | 模态/焦点 | 关闭后 |
|---|---|---|---|---|
| **≥1200（1440）** | **侧栏式停靠面板**（不遮挡侧栏） | `position:fixed; left:244px; top:0; bottom:0; width:380px`（`max-width:calc(100vw - 244px - 24px)`）；白底、右边 1px `#E4E4E7`、**无阴影**、无 scrim；覆盖在 `#center` 左侧之上，**不改变中心流宽度/位置**（避免 CLS）；内部纵向滚动；`role="dialog" aria-modal="false"` + `aria-labelledby="agentDetailTitle"` | 非模态：不设 `inert`；焦点进入面板；`Esc` 关闭；Tab 自然移动（面板内 → 主内容）；侧栏保持可见可用 | 焦点回到触发行；`aria-expanded=false` |
| **768–1199（1024）** | **覆盖式对话框** | `left:0; top:0; bottom:0; width:min(400px, calc(100vw - 24px))`；scrim `rgba(24,24,27,.32)`（无模糊）；右边 1px；面板可纵向滚动 | `aria-modal="true"`；`#app` 设 `inert` + `aria-hidden="true"`；焦点陷阱（Tab/Shift+Tab 循环）；`Esc` 关闭 | 解除 `inert`；焦点回到触发行 |
| **≤767（320）** | **全宽抽屉** | `left:0; top:0; bottom:0; width:100vw; max-width:360px`；白底；无圆角；header sticky（高 ≥56px）；close 按钮 40×40；底部安全区留 12px | 同上模态 + 焦点陷阱；`Esc` 或返回按钮关闭 | 解除 `inert`；**保留侧栏抽屉 `open`**，焦点回到列表中的触发行 |

- 通用：header 内关闭按钮桌面 32×32、触控 40×40；正文 13px、辅助 12px；卡片/条目圆角 ≤8px；按钮圆角 6px；无渐变/无装饰阴影/无 999px 胶囊；焦点环 `2px solid #18181B; outline-offset:2px`；动效仅允许 `opacity/color/background-color/border-color 140ms ease-out`（若要做抽屉滑入，仅 160ms `opacity` 淡入，不做位移/缩放；`prefers-reduced-motion: reduce` 下 0.001ms 或禁用）。
- **不写 storage**：面板开关、上次查看角色只保存在内存变量（页面刷新即清空）；不写 `localStorage/sessionStorage/cookie/IndexedDB/URL/history`。

### 2.6 从协作面板进入详情

- 在协作面板点击某节点 → **先关闭协作面板**（记录 `returnToCollab=true` 与该节点 role），再打开详情（打开时把 `t103.detailOrigin='collab:<role>'` 存内存）。
- 详情关闭（Esc/关闭按钮）时：若 `returnToCollab` 为真 → 重新打开协作面板并把焦点放到原节点按钮上；否则回焦侧栏对应行（若详情是从侧栏打开的）。
- 协作面板与详情**不同时叠加**，避免双层 `aria-modal` 与两个焦点陷阱。

---

## 3. Leader–Partner 协作面板

### 3.1 概念边界

- **Leader = 协调编排 Conductor**：负责阶段 01 界定与阶段 07 定稿；在协作图中作为编排者展示，不伪造「给 Partner 下指令」的对话。
- **Partner = 其余 5 个角色**：证据侦察 Scout → 研究设计 Methodologist → 数据分析 Analyst → 证据链草稿 Synthesizer → 审稿 Reviewer，按固定 7 阶段顺序接力；人工闸门后可回到 Synthesizer 修订、Reviewer 复核。
- **人工闸门 = 你（人类）**，位于阶段 06 与 07 之间，**不是第 7 个 Agent，也不是第 8 阶段**；节点明确写「人工闸门（审稿 → 定稿之间）」。
- 面板的所有内容只来自 §1.3 的真实 DOM 数据源，并统一标注「由本次运行记录映射 · 不是实时对话」；不做聊天记录、不做模型生成摘要。

### 3.2 两个布局方案与取舍

| 维度 | 方案 A：工作台第 5 页签「协作」 | 方案 B：独立「协作面板」（对话框/抽屉）**【推荐】** |
|---|---|---|
| 入口 | 工作台页签行新增 `协作`（第 5 个），命令面板加「打开工作台 · 协作」 | 侧栏「科研 Agent」标题行新增 `协作面板` 按钮（`#btnCollabPanel`）；Agent 详情内「查看协作面板」；命令面板加「打开协作面板」 |
| 画布 | 宽 300–560（默认 348），≥1200 与消息流并排 | ≥1200 居中 `min(920px, 100vw-48px)`；768–1199 `min(720px, 100vw-32px)`；≤767 全屏 |
| 协作图表达 | 只能单列纵排（Leader → 5 Partner → 闸门），交接箭头+产物标签较长，920 宽的两维「Leader + 接力链 + 闸门回流」放不下；时间线与节点挤在同一窄列 | 可做「Leader 摘要条 + 5 Partner 横向接力链 + 人工闸门回流 + 时间线」；920px 下每节点约 140px，一眼看清谁交给谁 |
| 与现有能力的关系 | 工作台语义是「产物与依据」（4 页签有专属测试：`t93` 键盘序列 `artifacts→evidence→gate→trace`、页签计数、页签焦点 roving）；加第 5 页签要拦截 `app.js` 的页签渲染与 `#wbPanel` 重绘，测试需改且易回归 | 不改工作台 4 页签契约、不改 `app.js` 渲染循环；复用现有弹层模式（命令面板/帮助/导出弹窗均已在 `harness.js` 里用 `role=dialog` + `inert` + 焦点陷阱实现） |
| 实现成本 | 中高：拦截页签、维护 5 页签 roving、`#wbPanel` 每次重绘后重新接管、命令面板/测试同步 | 中：一个对话框 + 焦点管理 + 与现有弹层互斥；入口按钮放 `harness-template.html` |
| 演示/理解 | 需要先打开工作台再切页签，且与证据页签争夺注意力 | 侧栏一键打开，聚焦「团队如何协作」这一叙事时刻；关闭后回到原工作台状态 |
| 风险 | 页签重绘竞争、窄列可读性差、T-99/T-102 回归面大 | 多一个弹层需做互斥与回焦；需确保 320 全屏滚动与对比度 |
| 结论 | 若负责人坚持「都在工作台里」可作为后续选项；**本轮不建议** | **推荐：本轮采用 B**。理由：画布够、不改共享契约、不动工作台 4 页签测试、演示路径最短（侧栏 → 协作面板 → 点节点 → 详情 → 去处理） |

**推荐方案 B 的入口与互斥**：
- `#btnCollabPanel`（`type=button`，`aria-haspopup="dialog"`，`aria-controls="collabPanel"`）放在 `.side-head` 右侧，替换/并列现有 `6 个角色` 文本（建议：保留 `6 个角色`，按钮文案 `协作` 或 `协作面板`；桌面 32px 高、触控 ≥40px；图标用 16px 内联 SVG，不用字符）。320 抽屉内同样可见（drawer 打开后可见）。
- 当命令面板/快捷键帮助/导出弹窗/新建研究弹窗/Agent 详情任一打开时：`#btnCollabPanel` 在 `inert` 的 `#app` 内自然不可用；若从脚本触发，先检查再打开（不叠开）。允许 `⌘K` 面板中有命令「打开协作面板」（仅当 `#btnCollabPanel` 存在且当前无其他弹层）。

### 3.3 推荐方案 B：面板结构与规格

```
#collabPanel（.t103-backdrop[hidden] → 打开时去 hidden）
└─ .t103-collab-dialog[role=dialog][aria-modal=true][aria-labelledby=collabTitle][aria-describedby=collabDesc]
   ├─ header：协作面板 · Leader–Partner ｜ 由本次运行记录映射 · 不是实时对话 ｜ ×关闭
   ├─ #collabSummary（Leader 摘要条）
   ├─ #collabGraph（协作图）
   │   ├─ Leader 节点（Conductor）
   │   ├─ Partner 链（Scout → Methodologist → Analyst → Synthesizer → Reviewer）＋交接箭头/产物标签
   │   └─ 人工闸门节点（＋完成后回流到 Conductor 的定稿箭头）
   ├─ #collabTimeline（真实运行记录时间线）
   └─ footer 注记
```

**头部**：标题 15px/600 `协作面板 · Leader–Partner`；副标题 12px `#71717A` `由本次运行记录映射 · 不是实时对话`；关闭按钮 32/40px。遮罩 `rgba(24,24,27,.32)` 无模糊；对话框白底、1px `#E4E4E7`、圆角 10px、唯一允许的阴影 `0 8px 24px rgba(24,24,27,.10)`；`#app` 设 `inert` + `aria-hidden="true"`；关闭恢复并回焦 `#btnCollabPanel`（若从详情进入则回焦详情触发点）。

**Leader 摘要条**（全部来自真实 DOM，无新增字段）：
- 一行：`Leader 协调编排` + 状态 chip（§1.5）+ `阶段 6/7 · 审稿 · 等待人工`（D3 `#stageNow`）
- 计数行（每个数字标注来源语义）：`产物 6/7`（D4 artifacts）· `证据/主张 12`（D4 evidence，按语义显示为「主张 12」或「证据卡 5」）· `待处理阻断 3`（D4 gate）· `人工决定 0/3`（D7 `.gd-record` 数）· `事件 41 条`（D4 trace）。
- 一句话状态（来自真实状态，不生成新叙述）：如等待人工 →「审稿拦下 3 处内容，处理前不能定稿」；完成 →「人工闸门已完成：接受修改 3 条；提示项保持公开披露 2 条（不阻断定稿）」；空闲 →「尚未运行」。

**协作图**：

- **节点卡（Leader / Partner 共用）**：白底、1px `#E4E4E7`、圆角 8px、padding 8–10px；结构：
  1. 顶行：20×20 中性单字标识 + 中文名（13px/600）+ English（12px `#71717A`）；Leader 节点额外加一个 6px 高的小标签 `Leader`（12px/500，`#F4F4F5` 底，不用 999px 胶囊）。
  2. 状态行：6px 状态点（`#A1A1AA` 待命 / `#18181B` 运行中 / `#92400E` 等待人工 / `#0F766E` 已完成 / `#B91C1C` 失败）+ 状态词（12px/500）。
  3. 当前任务：12px `#3F3F46`，1–2 行截断（来自 `.agent-action` 或 §1.5 推导）。
  4. 真实输出：12px `#71717A`，按角色只列真实类型：Scout `证据卡 5`；Methodologist `产物 art-protocol-v1`；Analyst `产物 art-dataset-profile-v1 + art-analysis-v1`；Synthesizer `主张 12 · 产物 v2`；Reviewer `发现 5（阻断 3）· 产物 art-review-v1`；Conductor `产物 2 · 档案 …`。
  5. 节点底部：`查看详情` 文字（整卡主按钮=打开 Agent 详情）+ 产物 ID 若是真实存在则作为独立小按钮（`art-draft-v2`，点击→打开工作台·产物并选中），**不在按钮里嵌套按钮**（节点卡用 `<div>` 承载：主按钮为「查看详情」，产物 ID 是兄弟按钮，或整卡为 button + 旁边小按钮）。
- **交接箭头**（节点之间）：
  - 水平链桌面：节点间 28–36px 空隙，内含 1px 线 + 16px 内联 SVG 箭头（`#D4D4D8`，激活/已交接用 `#71717A`），下方 12px mono 标签（真实产物 ID；超长截断 `title` 给全量）。
  - 已交接（源阶段 done 且产物存在）：实线箭头 + 产物标签（例：`art-mission-brief-v1`、`art-evidence-set-v1`、`art-protocol-v1`、`art-analysis-v1`、`art-draft-v1`）。
  - 待交接（源阶段 done 但下游未开始？在顺序确定性流程里通常不会出现；若出现）：实线箭头 + 「待接收」。
  - 未到达（源阶段 pending）：虚线 `#E4E4E7` + 无标签。
  - 人工闸门回流箭头：闸门 → Synthesizer 标注 `人工决定 N 条`（仅 N>0 时）；闸门 → Conductor（定稿）标注 `art-review-v2`（仅复核完成/可定稿时）；未到达不画回流箭头。
  - 320 / 窄屏：节点纵向排列，箭头改为节点间垂直 20px 连接线 + 下方标签；不用旋转字符。
- **人工闸门节点**（`#collabGateNode`）：
  - 结构：`人工闸门`（13px/600）+ `（审稿 → 定稿之间）` + 状态：`等待人工 · 3 项待处理` / `已完成 · 3 条决定` / `未到达` / `运行失败`。
  - 真实细节：`审稿发现 5 · 阻断 3 待处理 · 重要 2`（D6）；完成态 `接受修改 3 条`（D7 动作分布）。
  - 主按钮：**`去处理（3）`**（仅等待人工且有 open blocker 时出现，数量= D4 `gate` 计数，必须 >0；按钮 40px 触控）；点击：关闭协作面板 → 触发 `#alertSlot [data-goto-gate]` 或 `#blockerSummary .bs-item[data-goto-finding]` 的真实点击（复用既有滚动/聚焦/播报）→ 焦点落到首个未处理 finding 的动作按钮。无 open blocker 但等待人工（如只有提示项）→ 文案「等待闸门确认」+ 按钮 `去人工闸门`（同目标）；完成后不显示 `去处理`。
- **点击跳转**：
  - 节点「查看详情」→ 打开该 Agent 详情（§2.6 回退规则）。
  - 节点上的真实产物 ID → 关闭协作面板 → 打开工作台·产物并选中对应行（`brief/evidence/protocol/analysis/draft/review/dossier`），聚焦行；播报。
  - 时间线里的 `fnd-…` → 关闭面板 → 打开工作台·审稿闸门并聚焦 `[data-panel-finding="fnd-…"]`（若存在）或滚动到 `#gateCard .finding[data-finding="fnd-…"]`；`clm-…` → 工作台·证据与主张（主张子页签）；`art-…` → 产物页签；`#seq` 事件 → 运行轨迹并定位（若缓存可映射）。
  - 以上目标不存在时不渲染可点样式，退化为纯文本。

**时间线（`#collabTimeline`）**：

- 标题：`运行记录时间线` + 小注 `按阶段与真实产物整理 · 由运行记录映射 · 无时间戳（运行轨迹不渲染时间）`。
- **两层内容**：
  1. **阶段/节点条目（始终可用）**：按 7 阶段 + 人工闸门顺序列出；每条显示：编号与名称（`03 研究设计`）、状态词（已完成 / 等待人工 / 进行中 / 未运行）、真实输出摘要（来自 D5/D8：如 `art-protocol-v1`、`art-evidence-set-v1 · 5 张证据卡`、`12 条主张 · 第 2 版`、`5 条发现（3 阻断已接受修改 · 2 重要项公开披露）`）、以及定位按钮（`查看产物` / `查看发现` / `查看决定`，目标存在才出现）。
  2. **事件明细（仅当 D8 轨迹缓存可用）**：按 `#seq` 升序显示真实事件（`#2 阶段开始 · step=frame · ready → running`、`#3 产物生成 · art-mission-brief-v1 · mission_brief · v1`、`#35 审稿发现 · fnd-001 · major · clm-001`、`#41 等待人工决定 · gate=gate-01 · 3 项阻断`、`#42 人工决定已记录 · fnd-003 · accept_fix`、`#58 运行结束 · status=done · artifacts=12 · decisions=3`）；**不显示时间**；可按阶段折叠（`<details>` 或按钮），默认展开当前/等待阶段。
  - 若轨迹缓存不可用：显示一条真实提示「尚未读取到逐条事件明细（当前运行记录共 41 条）。打开一次工作台「运行轨迹」后，这里会显示真实事件序号与明细。」+ 按钮 `打开运行轨迹`（关闭面板 → 打开工作台·trace、聚焦首行）；**不渲染任何占位事件**。
- 阶段条目不是「聊天记录」：每项以「阶段/产物/发现/决定」为主体，不带气泡、不带头像对话、不带「正在思考」。

### 3.4 状态规格（空态 / 加载 / 降级 / 失败）

| 状态 | 触发（真实条件） | 协作面板表现 |
|---|---|---|
| **空态（未运行）** | `#statusChip` 含「待运行」或 `trace` 计数为 0 | 6 个节点全部「待命」；Leader 摘要显示 `阶段 0/7 · 待运行`、计数 `—`；人工闸门节点「未到达」；无任何箭头/产物标签；说明「尚未运行：运行后这里会按真实记录显示 7 阶段、6 个角色与人工闸门的交接」；真实 CTA：`载入内置演示`（`#btnLoadDemo` 存在且可用时；点击关闭面板并触发它）或 `运行`（`#btnRun` 可用时）；时间线为空态说明。**无示例事件/示例产物** |
| **加载** | 仅云端 parity 时可能出现（离线同步，不显示） | 静态文案「正在读取本次运行记录…」+ `aria-busy="true"`；无 spinner；超过一帧仍无数据 → 落到「降级」 |
| **降级（部分数据缺失）** | 未打开过对应工作台页签（D8 缓存缺失），或 `trace` 缓存缺失 | 对应区块显示计数 + 真实提示「当前尚未读取到该列表」+ 按钮打开对应工作台页签；**其余区块正常显示**；不隐藏整个面板、不编造列表 |
| **失败（运行失败）** | `#statusChip` 含「运行失败」 | Leader 状态「运行失败」；失败阶段及之后节点「未运行」/失败阶段「运行失败」；人工闸门「未到达」；摘要区显示真实错误摘要（`#alertSlot` 可见文本，如「运行失败：<code>: <message>」；DOM 无则只写状态）；不显示假成功、不显示可导出的假按钮 |
| **等待人工** | `#statusChip` 含「等待人工」 | Reviewer 节点「等待人工」+ 阻断数；人工闸门节点高亮（`#92400E` 左边 2px 条 + 状态 chip），主按钮 `去处理（N）`；Leader 节点「等待人工闸门」；交接箭头到闸门为激活态 |
| **已完成** | `#statusChip` 含「已完成」 | 6 节点全部「已完成」；人工闸门节点「已完成 · 3 条决定」；显示回流箭头与 `art-dossier-v1`；时间线展示完整阶段与（若有缓存）事件；摘要显示「7 / 7 完成」 |

### 3.5 明确禁止（实现与走查都按此判）

1. **禁止假聊天气泡 / 假消息 / 假对话**：不得出现「Conductor：@Scout 请检索…」这类气泡、打字机、头像对话流、时间分隔符；节点只显示状态/真实产物摘要，不显示捏造的自然语言发言。
2. **禁止假任务 / 假进度**：不得出现百分比进度条、ETA、排队位次、「正在思考…」旋转/脉冲动画；「运行中」只能来自真实 `#statusChip` 与 `.stage.active` / `.agent-row[data-status=running]`，进度只用 `x / 7` 真实阶段数。
3. **禁止假产物 / 假计数**：不得写死 12/5/58/3 等数字；不得在未运行时展示示例证据/事件/发现；不得用「示例数据」填充空态；不得把回放摘要的「对比产物 11 · 事件 54」当总事件数（总事件看 `trace` 计数 58）。
4. **禁止把 AI 说成自动通过闸门**：人工闸门节点必须写「审稿 → 定稿之间」与「人工覆盖，不算系统通过」的适用语义；不得出现「已自动解决」「AI 已批准」；Reviewer 是拦截者不是决策者。
5. **禁止模型生成文本冒充 Agent 输出**：离线 0 模型调用；不新增任何 LLM/网络请求；不把角色定义写成「Agent 对你说」。
6. **禁止装饰性动效/emoji 图标/字符箭头/渐变/发光/玻璃拟态/大圆角/成排胶囊**（T-98 §3.8 继续生效）；箭头用内联 SVG，图标统一 16px 线性 1.5 stroke。
7. **禁止暗示后台常驻**：不显示「在线/离线」在线点、心跳、待命动画；关闭面板不改变任何运行状态。

---

## 4. 一致性与边界

### 4.1 术语与结构（唯一口径）

- **7 阶段**：`01 界定问题`（FRAME）→ `02 证据侦察`（SCOUT）→ `03 研究设计`（DESIGN）→ `04 数据分析`（ANALYZE）→ `05 证据链草稿`（DRAFT）→ `06 审稿`（REVIEW）→ `07 定稿与导出`（FINALIZE）；**人工闸门位于 06 与 07 之间**，写作「人工闸门（审稿 → 定稿之间）」，**不是第 8 阶段**（D010）。
- **6 个 Agent**（不改名/不增减）：`协调编排 Conductor`、`证据侦察 Scout`、`研究设计 Methodologist`、`数据分析 Analyst`、`证据链草稿 Synthesizer`、`审稿 Reviewer`。Leader=协调编排；Partner=其余 5 个；**不新增「Planner/Writer/Supervisor」等别名**。
- **角色状态词**（与现有 `#agentList` / `#statusChip` 同词）：待命 / 运行中 / 已暂停 / 等待人工 / 待定稿 / 已完成 / 运行失败；阶段状态：待运行 / 运行中 / 等待人工 / 已完成 / 未运行。
- **人工闸门三动作**：接受修改 / 手动改写 / 写理由覆盖；结果态：已接受修改 / 已手动改写 / 已写理由覆盖；**override 唯一主文案：「人工覆盖，不算系统通过」**（不写「人工忽略」「已通过」）。
- **核验状态词**（沿用现有）：已确认 / 证据较弱 / 需补证据 / 不支持 / 矛盾 / 未核验；不把内部枚举（`supported`/`needs_evidence` 等）放进可见正文或 aria-label（技术详情折叠区除外，沿用 T-95 规则）。

### 4.2 证据门控与人工闸门

- 面板/详情只**展示**证据门控结果，不改变它：非真实公开来源（演示语料/合成/模型生成）不得支撑「已确认」；open blocker 存在时「定稿与导出」不可用；人工闸门必须在 06 之后由人处理。
- 协作面板的闸门节点与 Agent 详情里的「去处理」都复用既有真实控件（`#alertSlot [data-goto-gate]` / `#blockerSummary .bs-item[data-goto-finding]` / 工作台闸门页签），不新建一套决定逻辑、不新增 API/字段。
- 任何「可定稿/已完成」的文字只在真实 `#statusChip` 为「待导出/已完成」时显示；不根据动画或预期时间推断。

### 4.3 v3 视觉 token（沿用 T-98，新增样式只用这些）

| 用途 | Token / 值 |
|---|---|
| 底/次级底/填充 | `#FFFFFF` / `#FAFAFA` / `#F4F4F5` |
| 边框 | `1px solid #E4E4E7`；hover `#D4D4D8`；焦点 `#18181B` |
| 文字 | 主 `#18181B`；次 `#3F3F46`；辅助 `#71717A`（仅白/`#FAFAFA` 底） |
| 语义色 | ok `#0F766E`（底 `rgba(15,118,110,.06)`）、warn `#92400E`、danger `#B91C1C` |
| 字阶/字重 | 标题 15px/600、区块 13px/600、正文 13px/400、辅助 12px/400–500；仅 400/500/600；信息文本 ≥12px |
| 圆角 | 控件/按钮 6px；条目/输入 8px；对话框/卡片 10px；状态点 50%（6px）；**无 ≥12px 装饰大圆角、无 999px 胶囊** |
| 间距 | 0/4/8/12/16/24（允许 6/10 仅用于图标文案间距/局部紧凑） |
| 阴影 | 仅协作面板对话框 `0 8px 24px rgba(24,24,27,.10)`；侧栏详情、卡片、按钮、节点一律 `none` |
| 遮罩 | `rgba(24,24,27,.32)`，无模糊 |
| 焦点 | `2px solid #18181B; outline-offset:2px` |
| 动效 | 仅 `color/background-color/border-color/opacity 120–160ms ease-out`；无位移/缩放/弹跳/发光；`prefers-reduced-motion: reduce` → `0.001ms` 且无动画 |
| 禁止 | 渐变、彩色光晕/阴影、`backdrop-filter`、装饰大圆角、emoji/字符图标、成排 pill、宽字距大写 mono 小标签、`<700` 字重、加载旋转动画 |

- 行高/密度参照现有侧栏：Agent 行保持 48px（触控 ≥40）、头像 24×24（中性底 `#F4F4F5` + 1px `#E4E4E7`，不加彩色光晕）；新节点卡最小高度 96px（桌面）/ 内容自适应（320）；按钮桌面 32px、≤1024/触控 40px；文字链接触控 `min-height:40px; min-width:40px`。

### 4.4 云端同壳 6 Agent：可复用 / 仅离线先行的边界

| 项 | 说明 | 本轮 |
|---|---|---|
| 云端现状 | `web/template.html:19-42` 有同壳 6 行 `#cloudAgentList`；`web/app.js:868-928` 由 `cloudAgentStates()`（基于 `state.steps`、`snapshot.findings`、`runStatus`）生成 `li.agent-row`，同样不可点；云端有 3 个工作台页签（无独立审稿闸门页签，T-99 记录）、SSE 实时事件、`queued/connecting/degraded` 等状态与 `snapshot.{steps,artifacts,claims,findings,decisions,session,retrieval,llm,degradeReasons,gaps}` | 不改 `web/*`、`release/study-agent-cloud.html` |
| 可复用 | ① 角色定义/职责边界与 7 阶段/交接映射表（同一份文案字典）；② 状态归一规则（加 `queued/connecting/degraded/reconnecting` 分支）；③ 节点卡/时间线/详情的信息架构与 ARIA 键位；④ v3 token 与新 `.t103-*` 样式的类名约定（可整体迁入 `web/styles.css` 或共享）。 | 写进本规格，供云端 parity 任务复用 |
| 仅离线先行 | ① `harness.js` 对 `#agentList` 的 DOM 包裹 + `MutationObserver` 重绘恢复（因不能改 `app.js`）；② 离线 4 页签工作台缓存；③ 离线 `#alertSlot [data-goto-gate]` 跳转；④ 离线「无运行历史/单次运行」空态。 | 只在离线实现 |
| 云端 parity 建议（另开任务卡） | 在 `web/app.js` 的 `renderCloudAgents()` 直接把行渲染成按钮（`data-agent-open`），并直接从 `state.snapshot` 读取角色产物/主张/发现/决定/事件（比离线 DOM 解析更完整，无需缓存）；协作面板复用同一布局/文案/ARIA；闸门「去处理」走现有 `#btnGateJump` / `#gateSection`；降级态显示真实 `degradeReasons/gaps`；SSE 追事件时时间线只追加真实 `session` 事件；`cloud_ui_smoke.mjs` 同步新增用例。**本轮不做，避免同时改离线与云端导致回归面失控。** | 仅建议 |

---

## 5. 额外高 ROI 建议（3–5 项）

| # | 建议 | 价值 | 成本 | 是否本轮做 | 边界 |
|---|---|---|---|---|---|
| 1 | **Leader 摘要条**（协作面板顶部 + Conductor 详情）：真实进度 `x/7`、产物 `x/7`、证据/主张、待处理阻断、决定、事件数；不生成新叙述 | **高**：5 秒看懂「现在到哪、卡在哪、能否定稿」 | 低：全部取自 D3/D4/D7 | **做** | 只读 DOM；无数据时显示 `—`，不填假数 |
| 2 | **贡献徽标**：在工作台产物行、审稿发现卡、主张卡上显示产出角色（`conductor`/`scout`/… 的单字标识 + 中文名，hover/aria 有全名） | **中高**：把「谁产出了这条证据/判断」直接贴在条目上，强化可追溯与 6 角色存在感 | 低：产物行已有 producer；其余由真实 `data-role`/固定映射推导；不改数据 | **做（轻量）**：先做产物行 + 发现卡 + 主张卡；不改卡片结构，只加 20×20 中性小标识与 `title`/sr-only 文本 | 不改导出文件/哈希；不新增字段；不用彩色头像 |
| 3 | **协作说明（可折叠）**：协作面板首次打开显示 3 行「7 阶段接力 / 6 个角色分工 / 人工闸门在 06 与 07 之间，必须由你拍板」；用 `<details>` 折叠 | **中高**：第一次打开就知道「这不是聊天，是一条可核验流水线」 | 低：静态文案 + 复用 `<details>` 样式 | **做** | 只写事实口径；不写营销词；默认展开一次（内存记忆，不写 storage） |
| 4 | **Agent 维度筛选**（运行轨迹 + 审稿发现按 Agent 过滤：Scout 只看 `tool_called/artifact_created`，Reviewer 只看 `finding_created` 等） | **中**：复核时快速回答「这个角色做了什么」 | 中：需要解析轨迹 DOM 文本并按角色归类、增加筛选控件与测试；且轨迹 DOM 无 data-* 属性，解析脆弱 | **不做本轮**（登记后续；本轮用「详情→查看事件」做单角色定位即可） | 若做，需先请工程给 `.trace-item` 补 `data-seq/data-type/data-actor/data-step`（契约/测试先行），不在本轮扩 |
| 5 | **时间线↔产物/发现双向定位**：时间线条目上的 `fnd-…`/`art-…`/`#seq` 可点，且可复制真实 ID | **中高**：把「时间线看到一条」变成「一键回到证据/发现」；演示时可直接点 `fnd-003` 回到审稿闸门 | 低–中：复用既有 `data-jump-claim`/`data-goto-finding`/工作台页签/回放定位；缺锚点时退化为纯文本 | **做（最小）：阶段/节点条目 → 产物行/闸门/审稿页签；事件明细行的 ID 可点仅当目标真实存在** | 不新增数据、不猜关系；目标不存在不显示可点样式 |

---

## 6. 验收判据（AC-01…AC-30）

> 全部为**实现后**必须由自动化测试（Chrome/CDP + Node 静态/单测）验证的判据；本设计任务未实现、未运行，均视为「未满足」。除非注明，测试断言应「先写失败测试」。

| ID | 判据（可测试） |
|---|---|
| **AC-01** | 侧栏 6 个 Agent 行都成为真实可操作按钮：`#agentList .agent-row` 仍为 6 个，每个含 `button.agent-open[data-agent-open]`，行保留 `data-role`/`data-status`；`app.js` 重绘 `#agentList` 后 1 帧内自动恢复；不新增/重命名角色。 |
| **AC-02** | 键盘可达：`#agentList` 采用 roving tabindex（仅 1 个按钮 `tabindex="0"`）；焦点在列表时 `ArrowDown/ArrowUp/Home/End` 按顺序移动且不循环，`Enter`/`Space` 打开详情；焦点环计算为 `2px solid rgb(24,24,27)`（`outline-offset:2px`）；Tab 可离开列表。 |
| **AC-03** | 详情只用真实数据：面板内每个计数/ID 都能在测试中回溯到当前 DOM 源（`#stages`、`#wbTabs .cnt`、`#stream` 卡片/`.finding`/`.gd-record`、工作台缓存）；不出现硬编码演示数字；闸门→完成状态变化后，待处理阻断 `3→0`、产物 `6/7→7/7`、事件 `41→58`（同一次运行）随面板实时更新或下次打开更新。 |
| **AC-04** | 无假内容：详情与协作面板 DOM/可见文本中不存在「正在思考/正在输入/进度条百分比/预计剩余/在线状态/示例事件/占位证据/聊天消息」等；无 mock/示例数据分支；空态不填充假记录；静态职责文案与数据区有明确标签区分（「角色定义」/「由运行记录映射」）。 |
| **AC-05** | 详情信息完整：每个角色面板含 Header（zh/en）、职责与边界、当前状态/任务、按角色相关的真实输出（产物/证据/主张/发现/决定/事件计数与列表）、上下游交接、动作区、来源说明；Scout 不显示 Reviewer 的发现列表，Reviewer 不显示草稿主张列表（只读引用除外）。 |
| **AC-06** | 未轮到空态：空闲/前序阶段未完成时，任一未开始角色详情显示「尚未轮到」+ 具体触发阶段（02–06 / 07）与上游依赖；输出区为空态说明而非 `0` 假列表；动作区只含真实可用项（如 `载入内置演示`、`回到当前阶段`）或不含动作。 |
| **AC-07** | 动作真实可达：点击「查看产物/查看证据/查看主张/查看事件/查看审稿发现/查看人工决定/回到当前阶段/去处理」后，对应真实目标出现在视口/激活且焦点落在目标上（或既有真实按钮被触发）；目标不存在时该动作不渲染（无假禁用按钮）。 |
| **AC-08** | 打开焦点与状态：打开详情后 `document.activeElement` 为 `#agentDetailTitle`（或面板内首个可聚焦控件），`aria-expanded="true"`、`aria-controls="agentDetail"`、`aria-current="true"` 同步，live region 播报「已打开 <中文名> <English> 详情」。 |
| **AC-09** | 关闭回焦与焦点陷阱：1440 按 `Esc`/关闭按钮后焦点回到触发行；1024/320 为模态：`Tab`/`Shift+Tab` 在面板内循环、背景 `#app` `inert`、`Esc` 关闭并解除 `inert`、焦点回到触发行；320 关闭详情后侧栏抽屉仍为打开态且原行聚焦（不把焦点丢到 body）。 |
| **AC-10** | 三视口无溢出：1440/1024/320 在「空闲 / 等待人工 / 完成」三态分别打开详情与协作面板，`document.documentElement.scrollWidth <= innerWidth`，无横向滚动、无关键文字被裁切（标题/计数 `scrollWidth <= clientWidth + 1`）；面板内容可纵向滚动到底部关闭/动作区。 |
| **AC-11** | 1440 形态：详情为停靠侧栏（`left:244px`、宽 380±2、`top:0; bottom:0`、右边 1px、无阴影、无 scrim），不设 `#app` `inert`，不改变 `#center`/`#stream` 宽度与首屏布局（`#center` 的 `getBoundingClientRect` 前后不变）。 |
| **AC-12** | 1024 形态：详情为覆盖式对话框（`role=dialog`、`aria-modal=true`、含 scrim、宽度 `min(400px, 100vw-24px)`、`#app` `inert`、焦点陷阱）。 |
| **AC-13** | 320 形态：详情为全宽抽屉（`width:100vw`、`max-width:360px`、header sticky、关闭/返回按钮 ≥40×40）；从侧栏抽屉点入后关闭，抽屉保持打开并回焦原行；不写 storage。 |
| **AC-14** | 协作面板内容：显示 Leader（协调编排）+ 5 个 Partner + 人工闸门共 7 个节点（6 Agent + 1 人工闸门，不把闸门算成 Agent）；每个节点显示真实状态、当前任务（来自真实状态/推导）、按角色的真实输出计数；交接箭头只在源产物真实存在时显示并带真实产物 ID（如 `art-draft-v1`）。 |
| **AC-15** | 协作面板时间线：阶段条目覆盖 7 阶段 + 人工闸门；等待人工时显示阶段 06 为等待人工与 `审稿发现 5 · 阻断 3 待处理`；完成后显示 3 条决定（`g.d-record` 真实文本/动作汇总）与阶段 07 完成；无假事件、无假时间戳（DOM 无时间则不渲染时间）；轨迹缓存存在时事件行显示真实 `#seq`/类型/actor/detail。 |
| **AC-16** | 人工闸门节点与「去处理」：等待人工且 open blocker>0 时显示 `去处理（N）`（N 与 `#wbTabs gate .cnt` 一致且 >0）；点击后协作面板关闭、`#gateCard` 进入视口、焦点为第一个未处理 blocker 的 `[data-gate-action]` 按钮且 live region 播报；完成后节点显示「已完成 · 3 条决定」且不再出现 `去处理`；无 blocker 时不显示 `去处理（0）`。 |
| **AC-17** | 协作面板跳转与回退：点节点打开详情；详情关闭后协作面板重新打开并聚焦原节点；点节点上的真实产物 ID / 时间线里的 `art-…` 打开工作台对应产物并选中、聚焦；点 `fnd-…` 打开审稿闸门并聚焦对应发现；不存在的 ID 不可点。 |
| **AC-18** | 协作面板空态与失败态：空闲时显示 6 节点待命 + 闸门未到达 + 「尚未运行」说明 + 真实 CTA（`载入内置演示` 或可用的 `运行`），无任何占位事件/产物；运行失败时显示失败状态与真实错误摘要，不显示假成功/假导出入口。 |
| **AC-19** | 协作面板语义与层级：`role=dialog`、`aria-modal=true`、`aria-labelledby`、副标题含「由本次运行记录映射 · 不是实时对话」；≥1200 宽度 ≤920 且居中；768–1199 覆盖宽 ≤720；≤767 全屏；打开时 `#app` `inert`、焦点进标题/关闭、`Tab` 陷阱、`Esc` 关闭并回焦 `#btnCollabPanel`；与命令面板/帮助/导出/新建/详情不叠加（一次只开一个弹层）。 |
| **AC-20** | reduced-motion：在 `prefers-reduced-motion: reduce` 下，详情/协作面板/节点/箭头/时间线所有新增元素 `transition-duration` 与 `animation-duration` 为 0（或 0.001ms）、`animation-name:none`；无自动轮播/闪烁/过渡；不强制平滑滚动。 |
| **AC-21** | 无存储/无网络/无报错：打开、切换、关闭详情与协作面板及点击全部动作后，`localStorage.length===0`、`sessionStorage.length===0`、`document.cookie` 未新增、`location.href`/`history.length` 未变、无 IndexedDB 写入；CDP 期间无 `file:/data:` 以外的请求；0 console error / 0 page exception。 |
| **AC-22** | 词表一致：可见正文与 aria-label 使用 7 阶段名、6 Agent 名、三动作（接受修改/手动改写/写理由覆盖）、override 文案「人工覆盖，不算系统通过」、状态词（待运行/运行中/等待人工/待导出/已完成/运行失败）；不出现 `FRAME/SCOUT/step_started/accept_fix/needs_evidence` 等内部枚举（技术详情折叠区与 `title` 中的 ID 除外，沿用 T-95 规则）。 |
| **AC-23** | v3 视觉：新增可见元素无非 `none` 渐变、无 `backdrop-filter`、除协作面板对话框外 `box-shadow:none`、圆角 ≤10px（状态点 50% 除外）、无 999px 胶囊、字重 ≤600、信息文本 ≥12px、无 emoji/字符图标、无成排 pill；主按钮唯一、桌面高 32（或 36）且触控 ≥40；焦点环计算为 2px `#18181B`。 |
| **AC-24** | 对比度：对空闲/等待人工/完成三态 + 详情/协作面板打开态运行现有 contrast scan，可见文本节点对比度 ≥4.5:1（大文本 ≥3:1），0 违规；新增辅助文字不得用 `#71717A` 放到 `#F4F4F5` 上（改用 `#52525B`）。 |
| **AC-25** | 首屏与 CLS 不回退：T-101 的 CLS 观测保持 ≤0.001；首屏欢迎卡可见、两个入口可见、首屏高度/位置与基线一致（不因新增侧栏按钮/脚本改变首屏布局）；`#btnCollabPanel` 在侧栏内不高于/不挤压既有「新建研究」与 6 行。 |
| **AC-26** | 预算与确定性：`node scripts/perf_budget.mjs` → `ok:true`、`problems:[]`；`release/study-agent-harness.html` ≤ 962,086 B 且 gzip9 ≤ 224,933；`deterministic:true`、`matchesRelease:true`；**不放宽任何硬上限**（若超限先精简实现/复用现有类与 helper，而非改预算）。 |
| **AC-27** | legacy 与共享源不变：`release/study-agent.html` 仍为 699,675 B、SHA-256 `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（`39c4d3fc…13ba`），逐字节未变；`src/ui/app.js`、`src/ui/styles.css`、`src/ui/template.html` 未改。 |
| **AC-28** | 现有交互不回归：工作台仍 4 页签（顺序 `artifacts→evidence→gate→trace`）且键盘 roving 序列不变；`#agentList` 的 `data-role`/`data-status` 与原 `app.js` 文本一致；命令面板「处理人工闸门」、导出/回放、T-90 交叉定位、T-92 导出回放、抽屉 inert 与焦点逻辑全部通过；`t102-palette-overlap` 通过。 |
| **AC-29** | 范围边界：本实现只改 `src/ui/harness.js`、`src/ui/harness.css`、`src/ui/harness-template.html`（以及重建的 `release/study-agent-harness.html` 与指纹/材料同步所需文件）；`web/app.js`、`web/styles.css`、`web/template.html`、`release/study-agent-cloud.html`、`site/index.html`、`server/` 未改；云端 6 Agent 行为保持原样。 |
| **AC-30** | 门禁与测试同步：`npm test`、`node scripts/check.mjs`、`node scripts/privacy_scan.mjs`、`tests/redteam/harness-ui-selftest.mjs`、`scripts/cloud_ui_smoke.mjs`、`t90-crosslink.mjs`、`t92-export-replay.mjs`、`t102` 全部通过；新增测试（先失败后通过）覆盖 AC-01…AC-29 的关键点；真实 Chrome 三视口（1440/1024/320）截图存档、0 console error / 0 外链；`g3_material_check` / 落地页体积与指纹同步（如流程要求）。 |

---

## 7. 实现落点、测试同步与交付

### 7.1 文件白名单（离线）

| 文件 | 允许改动 | 说明 |
|---|---|---|
| `src/ui/harness.js` | ✅ 新增 T-103 模块并挂到 `boot()` | 现有增强层单文件；复用 `byId`/`qsa`/`t93Announce`/`t92TabCount`/工作台开关与页签点击等既有 helper（若签名不匹配，抽小包装，不重写运行时逻辑） |
| `src/ui/harness.css` | ✅ 新增 `/* ===== T-103 Agent详情与协作面板 ===== */` 段 | 类名前缀 `t103-`；复用既有 `:root` token；含 reduced-motion；不引入渐变/阴影/大圆角/外链字体 |
| `src/ui/harness-template.html` | ✅ 仅在 `.side-head` 增加 `#btnCollabPanel`（可选：也可由 JS 注入） | 静态按钮不依赖 app.js；不改变首屏欢迎卡与入口；不新增弹层 DOM（弹层由 JS 创建，打开时才插入） |
| `release/study-agent-harness.html` | 由 `scripts/build_harness.mjs` 重建 | 确定性构建；不改构建脚本 |
| `src/ui/app.js` / `styles.css` / `template.html` | ❌ 不改 | 共享层改动会影响 legacy 字节不变约束 |
| `web/*` / `release/study-agent-cloud.html` / `site/*` / `server/*` | ❌ 不改（云端 parity 另开任务卡） | `site/index.html` 仅在流程要求同步体积/指纹时由工程任务处理 |
| `tests/*` / `scripts/*` | 由工程/红队任务同步（本设计任务不改） | 先写失败测试再实现；不放宽断言/预算 |

### 7.2 `harness.js` 模块草图（实现参考，非最终代码）

```js
// boot() 中追加：initT103AgentCollab();
function initT103AgentCollab() {
  if (window.__studyAgentT103) return;
  window.__studyAgentT103 = true;
  // 1) 内存模型（不写 storage）
  var t103 = {
    roles: [ /* conductor, scout, methodologist, analyst, synthesizer, reviewer */ ],
    cache: { artifactRows: null, findings: null, decisions: null, claims: null, trace: null, runSig: '' },
    openRole: null, activeRole: null, origin: null, returnToCollab: false,
    observer: null, raf: 0
  };
  // 2) 包裹 #agentList：li.agent-row -> button.agent-open（幂等；MutationObserver 监听 childList）
  // 3) 事件委托：#agentList click/keydown（roving tabindex；Enter/Space 原生；Arrow/Home/End）
  // 4) 读取真实 DOM：readStages()/readStatus()/readTabs()/readCards()/readFindings()/readDecisions()
  //    + observe #wbPanel/#wbTabs 缓存对应面板子 DOM（artifacts/evidence/gate/trace）
  // 5) 渲染详情：#agentDetail（1440 停靠；<=1199 模态对话框；<=767 全宽抽屉）
  // 6) 渲染协作面板：#collabPanel（dialog + 节点 + 箭头 + 闸门节点 + 时间线）
  // 7) 动作：复用现有真实控件 click / 打开工作台页签（btnWbToggle + [data-wb-tab]）
  // 8) 弹层互斥：打开前检查 #harnessPalette/#harnessHelp/#exportModal/#newModal 是否可见
}
```

实现要点（避免踩坑）：

- **缓存签名**：用 `#wbTabs` 计数拼接 + `#statusChip` 文本作为 `runSig`；签名变化时清空 `cache` 中未观察到的列表，避免上一状态残留；同一运行内不跨轮混用（离线只有单次运行；重置演示时 `#statusChip` 回「待运行」→ 清空）。
- **DOM 解析健壮性**：`.artifact-row` 的 `.a-meta` 文本形如 `art-mission-brief-v1 · conductor`，按 ` · ` 切分；`待生成` 行（disabled）不计数；D4 计数文本形如 `6/7`、`12`、`3`、`41`，用 `parseInt`；`.trace-item` 内部 `.trace-type` 已由 T-95 中文化（`运行开始`/`阶段开始`/`阶段完成`/`工具调用`/`产物生成`/`审稿发现`/`等待人工决定`/`人工决定已记录`/`阶段失败`/`运行结束`），按这些中文词映射回语义（不要依赖英文枚举，DOM 里已被替换）；`.trace-actor` 形如 `conductor` 或 `conductor · frame`。
- **不要触发额外重绘**：读取工作台不应通过点击 `[data-wb-tab]` 暗中切换当前页签；只读当前已有 DOM + 缓存。动作里的页签切换必须由用户点击触发。
- **幂等**：MutationObserver 回调里用 `data-t103-wrapped` 标记；包裹时把原 `.avatar`/`.agent-info` 直接移入按钮，不复制节点（避免重复文本/屏幕阅读器读两遍）。
- **焦点稳定**：`renderAgents()` 重绘后，若 `t103.openRole` 或 `document.activeElement === document.body` 且列表原本有焦点，恢复焦点到 `button[data-agent-open="<activeRole>"]`。
- **事件委托**：所有新按钮用 `data-t103-*` 属性 + `#agentDetail`/`#collabPanel` 上的单个 click 监听，避免重绘后监听丢失。
- **无网络、无 storage、无计时器循环**：仅 `requestAnimationFrame`/`MutationObserver` 节流；不要 `setInterval` 轮询。

### 7.3 `harness.css` 要点

- 新样式统一 `.t103-` 前缀；颜色/圆角/间距直接写 v3 值或 `var(--border)`/`var(--muted)` 等现有变量；不要重复定义 `:root`。
- 关键规则：
  - `.agent-row .agent-open{display:flex;gap:8px;align-items:flex-start;width:100%;padding:0;border:0;background:transparent;text-align:left;cursor:pointer;font:inherit;color:inherit;border-radius:6px}`；`.agent-open:focus-visible{outline:2px solid #18181B;outline-offset:2px}`；hover 用现有 `.agent-row:hover`；保持 48px 行高。
  - 桌面详情：`@media (min-width:1200px){#agentDetail.t103-rail{position:fixed;left:244px;top:0;bottom:0;width:380px;max-width:calc(100vw - 268px);z-index:70;background:#fff;border-right:1px solid #E4E4E7;border-radius:0;box-shadow:none;overflow-y:auto}}`。
  - 1024：`@media (min-width:768px) and (max-width:1199px){.t103-backdrop{position:fixed;inset:0;z-index:80;background:rgba(24,24,27,.32)} .t103-dialog{position:fixed;left:0;top:0;bottom:0;width:min(400px,calc(100vw - 24px));background:#fff;border-right:1px solid #E4E4E7;overflow-y:auto}}`。
  - 320：`@media (max-width:767px){.t103-dialog{width:100vw;max-width:360px;left:0}}`。
  - 协作面板：`@media (min-width:1200px){.t103-collab{width:min(920px,calc(100vw - 48px));max-height:min(780px,calc(100vh - 48px))}}`；`768–1199`：`width:min(720px,calc(100vw - 32px))`；`≤767`：`inset:0;width:100vw;height:100vh;max-height:none`。对话框圆角 10、边框 1px、阴影仅 `0 8px 24px rgba(24,24,27,.10)`。
  - 节点/箭头/时间线：`display:grid`；箭头用内联 SVG（`aria-hidden="true"`），连线 1px；状态色只用于 6px 点与左 2px 条；不写 `linear-gradient`/`radial-gradient`/`backdrop-filter`。
  - reduced-motion：在末尾追加 `@media (prefers-reduced-motion: reduce){.t103-backdrop,.t103-dialog,.t103-rail,.t103-collab,.t103-node,.t103-arrow,.t103-timeline *{transition-duration:.001ms!important;animation-duration:.001ms!important;animation-name:none!important;scroll-behavior:auto!important}}`（确认不覆盖既有 `!important` 语义；`outlineNone`/`deadTokens` 仍为 0）。
- 预算：新增 CSS 目标 ≤ 6 KB 原始（gzip 约 +1.2–1.8 KB）；JS 目标 ≤ 14 KB 原始（gzip 约 +2.2–2.8 KB）；合计落在 harness gzip 余量 4,854 B 内；启用构建后复跑 `perf_budget.mjs`。

### 7.4 `harness-template.html` 要点

- 在 `.side-head` 内（`<span class="c">6 个角色</span>` 之后）加：
  ```html
  <button type="button" class="t103-collab-btn" id="btnCollabPanel" aria-haspopup="dialog" aria-controls="collabPanel" aria-expanded="false" title="打开协作面板（Leader–Partner）">
    <svg class="ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="4" cy="8" r="1.8"/><circle cx="12" cy="4" r="1.8"/><circle cx="12" cy="12" r="1.8"/><path d="M5.6 7.2 10.4 4.9M5.6 8.8l4.8 2.3"/></svg>
    <span>协作</span>
  </button>
  ```
  （图标为线性节点图；若 244px 宽放不下 `6 个角色` + `协作`，改为只保留角色计数在标题 `title` 或把 `6 个角色` 收进按钮 `aria-label`，不得折行超过 1 行或挤压 Agent 列表；320 抽屉宽 269 可容纳。）
- 不把 `#agentDetail` / `#collabPanel` 写进模板（由 `harness.js` 在首次打开时创建并插入 `body`，减少首屏 DOM 与 CLS 风险）。

### 7.5 云端 parity 建议（另开任务卡，本轮不做）

- 在 `web/app.js` 的 `renderCloudAgents()` 直接把每个 `li.agent-row` 渲染为 `button.agent-open`（不再需要增强层包裹），用 `cloudAgentStates()` 的同一套归一状态并补 `queued / connecting / degraded / reconnecting` 分支。
- 直接以 `state.snapshot`（`steps / artifacts / claims / findings / decisions / session / degradeReasons / gaps`）建模型，不解析 DOM；SSE `session` 事件到达时只向时间线追加真实事件（`seq` 单调），不显示假时间/假进度。
- 复用本规格 §2/§3 的布局类名、文案与 ARIA；闸门节点「去处理（N）」走现有 `#btnGateJump` / `#gateSection`（T-99 W1-01 口径）；`模型建议，非证据` 保持独立于 6 Agent 输出；降级时显示真实 `degradeReasons/gaps`。
- `scripts/cloud_ui_smoke.mjs` 新增与离线等价的用例；注意云端工作台只有 3 页签（无独立审稿闸门页签），动作需映射到 `#gateSection`。

### 7.6 测试同步清单（实现 PR 用）

| 测试/脚本 | 同步内容 |
|---|---|
| 新增 `tests/unit/t103-agent-collab.test.js`（先失败） | 静态锁：模板含 `#btnCollabPanel`；`harness.js` 含 `initT103AgentCollab`、无 `localStorage/sessionStorage/indexedDB`、无「正在思考/loading 假进度」类文案；`harness.css` 含 `.t103-` 规则、reduced-motion、无 gradient/999px；`release/study-agent.html` 仍 699,675 B / `39c4d3fc…13ba`；`src/ui/app.js`/`styles.css`/`template.html` 未被本任务改动（可用哈希/白名单断言）；预算在上限内。 |
| `tests/redteam/harness-ui-selftest.mjs` | 新增 T-103 套件：包裹/roving/Enter/Esc/回焦；三视口详情与协作面板；闸门→完成数字变化（3→0、6/7→7/7、41→58 在真实运行内）；「去处理」定位与聚焦；空态/失败态；contrast/touch40/visual-v3/CLS/0 storage/0 error；现有 215 项断言保持（尤其 4 页签键盘序列与 `#agentList` 文本）。 |
| `scripts/cloud_ui_smoke.mjs` | 本轮不改云端，必须全绿（回归）；云端 parity 时再加等价套件。 |
| `tests/unit/t90-crosslink.test.js`、`tests/unit/t92-export-replay.test.js`、`tests/redteam/t90-crosslink.mjs`、`tests/redteam/t92-export-replay.mjs` | 回归：工作台页签、交叉定位、导出弹层、回放只读不被新层遮挡/抢焦点。 |
| `tests/unit/t93-offline-harness.test.js`、`t96-a11y-perf.test.js`、`t98-visual-language.test.js`、`t991-keyboard-palette.test.js`、`t993-w2-workbench-export.test.js`、`t994-chain-replay.test.js`、`t100-first-screen-perf.test.js`、`t101-cls-final-audit.test.js`、`t102-palette-overlap.test.js` | 回归：抽屉 inert/焦点、对比度、v3 禁止清单、命令面板/帮助键位、工作台与导出、回放链、首屏、CLS、禁用项布局。若在帮助浮层追加 Agent 键位，同步 `t991`/selftest 的键位断言。 |
| `scripts/perf_budget.mjs` | 上限不放宽；如锁定值包含新构建指纹/字节，按既有流程更新（仅限锁定常量，不改上限）。 |
| `scripts/g3_material_check.mjs`、`site/index.html`、`docs/qa/g3-landing-deploy.md` | 离线产物重建后按流程同步体积/指纹/测试计数（本设计任务不做）。 |
| 红队 | 独立复核 AC-04（无假内容）、AC-09/AC-12/AC-13（焦点与 inert）、AC-21（无 storage/外链）、AC-27（legacy 不变）、AC-29（范围）。 |

### 7.7 预算估算（实现前提醒）

- 当前 harness gzip 余量 **4,854 B**（字节余量 24,438 B）。本设计新增：详情面板 + 协作面板 + 节点/箭头/时间线 + DOM 缓存（约 350–500 行 JS、180–260 行 CSS）。估算 gzip 增量约 **3.2–4.4 KB**（JS 压缩后 2.2–2.8 KB + CSS 1.0–1.6 KB），**接近上限**。
- 实现要求：① 复用现有 helper/类名（`.btn`/`.chip`/`.avatar`/`.hp-backdrop` 的遮罩思路等，不重复造）；② 新 DOM 只在打开时创建，首屏只多一个 `#btnCollabPanel`；③ 文案集中为常量以避免重复字符串；④ 每次 PR 跑 `perf_budget.mjs`，若超限先精简（不删无障碍/不去 reduced-motion），不得改硬上限求绿。若确实无法容纳，走决策卡请负责人确认（不建议）。

### 7.8 交付与 Handoff

- 入库文件：`design/t-103-agent-collaboration.md`、`design/t-103-wireframe.html`、`design/README.md`（索引）；分支 `design/t-103-agent-collaboration`（基于 `e0ef7c2`）。
- 本地证据（不入库）：`private/t-103/audit.json`、`stream-probe.json`、`cards-probe.json`、`shots/*.png`（12 张审计截图）、`wireframe-*.png`（线框截图）。
- 共享目录（`/trae/shared/<team-agent-id>/t-103/`）：本规格与线框副本、`t-103-agent-collaboration.patch`（`git am` 可应用）、`t-103-agent-collaboration.bundle`、`manifests/`（audit/probe JSON）、`shots/`、`sha256sums.txt`、`HANDOFF.md`。
- 汇报固定格式：**问题 → 2 方案取舍 → 规格路径 → 截图/线框路径 → 共享导出 sha256 → 遗留风险**。

---

## 8. 本轮实际验证记录（2026-12-22）

| 项 | 命令 / 方法 | 结果 |
|---|---|---|
| 基线 fetch | `git fetch origin; git log --oneline -1 origin/main` | `e0ef7c2`（与任务卡一致） |
| 发布指纹 | `sha256sum release/*.html site/index.html` + `wc -c` | harness `937,648 B` / `31d4f34b…4771f`；cloud `294,813 B` / `2e74c782…6ab09`；legacy `699,675 B` / `39c4d3fc…13ba`；site `33,924 B` / `6e94bc96…a24a` |
| 预算/确定性 | `node scripts/perf_budget.mjs` | `ok:true`、`problems:[]`（h/c/l/s 明细见 §0） |
| 单测 | `npm test` | **321 / 321 通过**（0 fail；约 38s） |
| 仓库/隐私 | `node scripts/check.mjs`；`node scripts/privacy_scan.mjs` | 写入前 324 文件、写入本文件与线框后 **326 文件**，均 0 隐私命中 / 0 findings（首次写入曾因共享路径里的团队 Agent ID 触发一次手机号误报，已改为占位符 `<team-agent-id>` 后复跑通过） |
| Chrome 审计 | 临时 CDP 脚本（只读 `release/study-agent-harness.html`，3 视口） | 12 张截图；0 console error / 0 外链；`audit.json`、`stream-probe.json`、`cards-probe.json` |
| 运行时真值 | Node 调 `runBuiltInDemo`（只读输出） | 闸门 41 事件 / 完成 58 事件；12 产物版本；5 证据卡；12 主张；5 发现；3 决定；10 检查点 |
| 线框 | 静态 `design/t-103-wireframe.html`（无 JS/外链），Chrome 三视口渲染核对 | 1440 / 320 横向溢出均 **0**；`<script>` 0、`a[href]/link/img` 0、外链请求 0、console error 0；截图 `private/t-103/wireframe-*.png`，记录 `private/t-103/wireframe-audit.json` |
| **未跑** | 各 AC 的实现验证；云端 parity；读屏器人工走查；真人测试（0/0）；真机/触屏/跨浏览器 | 未运行，不编造结果 |

---

## 9. 遗留风险

| ID | 级别 | 风险 | 说明 | 建议 |
|---|---|---|---|---|
| R-01 | 高 | **DOM 耦合脆弱** | 不能改 `app.js`，角色/产物/轨迹映射依赖现有 class 与文本格式（如 `.artifact-row .a-meta`、`.trace-type` 中文标签）；`app.js` 后续重构会静默破坏映射 | 实现时对每类解析加「解析失败 → 显示真实计数 + 打开对应页签」的降级；新增 Node 静态测试锁关键 class/文本形状；后续如允许改 `app.js`，改为只读 `window.__harnessSnapshot()` 桥（需决策卡） |
| R-02 | 中高 | **预算余量紧** | harness gzip 余量 4,854 B；详情 + 协作面板代码若超预算会卡住实现 | 严格按 §7.7 控制体量；复用 helper/CSS；PR 先测 gzip；不放宽预算 |
| R-03 | 中 | **轨迹明细默认不可见** | 轨迹 DOM 仅在「运行轨迹」页签激活时存在；时间线逐条事件依赖缓存，首次打开协作面板可能只有阶段/发现/决定层 | 规格已定义两层时间线 + 真实降级提示；如负责人希望首开即见 `#seq`，需工程评估在 `harness.js` 以只读方式获取事件（当前无桥，需改 `app.js`，超范围） |
| R-04 | 中 | **「等待人工」多义** | 只有提示项（major/minor）无 blocker 时 API 仍可能 `waiting_human` 或直接进入可定稿，DOM 文案不同；`gate` 计数为 0 但状态仍等待 | 闸门节点按「open blocker>0 → 去处理（N）；=0 且等待 → 去人工闸门；非等待 → 已完成」三分支处理；AC-16 覆盖 |
| R-05 | 中 | **侧栏宽度拥挤** | 244px 放 `科研 Agent / 6 个角色 / 协作` 可能折行或挤压；320 抽屉宽 269 | 桌面按钮用 `协作`（短标签）+ 图标，`aria-label="打开协作面板（Leader–Partner）"`；窄屏单行校验（AC-10/AC-25） |
| R-06 | 中 | **与既有弹层的互斥/回焦** | 现有命令面板、帮助、导出、新建、Quick Profile 都各自管理 `#app` inert；新层若叠开会破坏焦点/读屏 | 统一「一次只开一个弹层」检查函数；打开前若其它弹层可见则不打开；关闭只恢复自己设置的 inert/aria（不要误删他人的） |
| R-07 | 低–中 | **共享 `#agentList` 重绘与焦点丢失** | `renderAgents()` 每次整段替换；若用户正聚焦 Agent 行时运行态更新，DOM 被替换导致焦点掉落 | 记录 `activeRole`，重包裹后恢复焦点；selftest 覆盖运行态切换时焦点保持（AC-09/AC-28） |
| R-08 | 低 | **云端与离线漂移** | 云端同壳 6 Agent 本轮不改，两端口径可能不一致 | 本轮验收后另开云端 parity 任务卡；本规格 §4.4 已列可复用清单；在文档中明确「仅离线先行」 |
| R-09 | 低 | **无真实用户验证** | 全部结论来自基线自动化审计 + 设计判断；真人测试 0/0 | 实现后按 `docs/research/user-test-kit.md` 做 5 秒/60 秒测试并如实记录；不把本规格当作用户验证 |
| R-10 | 低 | **无 GitHub 凭据** | 未 push / 未开 PR / 未跑远端 CI | 由有凭据一侧按 Handoff 应用 patch/bundle 并开 PR |

---

## 10. 静态线框与截图索引

| 文件 | 内容 |
|---|---|
| [`design/t-103-wireframe.html`](t-103-wireframe.html) | 纯 HTML/CSS 静态线框（无 JS、无外链）：1440 Agent 详情（等待人工/未轮到/完成）、1024 覆盖式、320 抽屉、Leader–Partner 协作面板（推荐方案 B，含节点/箭头/闸门/时间线/空态）、方案 A（工作台第 5 页签）对比、禁止项说明；数据为本次演示真实字段并标注「由运行记录映射」 |
| `private/t-103/shots/1440x900-idle.png`、`-gate.png`、`-gate-wb-trace.png`、`-done.png`、`-done-wb-artifacts.png` | 基线审计截图（1440） |
| `private/t-103/shots/1024x768-idle.png`、`-gate.png`、`-gate-wb-trace.png` | 基线审计截图（1024） |
| `private/t-103/shots/320x640-idle.png`、`-drawer-open.png`、`-gate.png`、`-gate-wb-trace.png` | 基线审计截图（320） |
| `private/t-103/wireframe-1440-full.png`、`wireframe-1440-part1.png`…`part6.png`、`wireframe-320-full.png` | 静态线框真实 Chrome 截图（1440 整页 + 分段；320 整页；0 横向溢出） |
| `private/t-103/audit.json`、`stream-probe.json`、`cards-probe.json`、`wireframe-audit.json` | 机器可读审计记录（截图清单、DOM 尺寸/样式、点击探针、真实计数与卡片文本、线框渲染核对） |
