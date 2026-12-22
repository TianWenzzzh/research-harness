# T-103C 红队独立复验（T-103D follow-up）· Agent 详情 + Leader–Partner 协作面板

> 角色：红队与质量（独立于工程；只读规格、源码与 `release/` 产物；只写 `tests/redteam/` 与 `docs/qa/`，不改 `src/`、`web/`、`site/`、`release/`、`scripts/`、`design/`）。  
> 本轮基线：`git fetch origin` 后实测 `origin/main` = `e80f8c50a52f8fbf7b41bbcf7552e8e491356fe4`（`e80f8c5`，`fix(offline): T-103D 修复红队 T-103C 4 P1 + P2（协作图纵向/真实主张/单弹层/文案词表/预算收口） (#191)`）；上一轮基线 `4af086c`（T-103B #190）。仓库为单提交快照（`git rev-list --count origin/main` = 1），跨轮差异以当前 `main` 源码/产物与上轮报告实测值对照。  
> 环境：Linux 沙箱，Node `v22.23.4`，Chrome `157`（`/opt/google/chrome/chrome`，headless + CDP），日期 2026-12-22；`gh auth status` 未登录任何 GitHub 主机（无 push/PR/远端 CI）。  
> 本轮修订：`tests/redteam/t103c-agent-collab.mjs`（按决策 `DEC-103C-01` 修订 `detail-events-visible-enum-1440` 断言定义，检查总数保持 **349** 项不增不减）、`docs/qa/t-103c-agent-collab.md`（更新基线、关闭复核、决策记录）；运行证据写 `private/t103c-r2/`（`.gitignore` 已忽略，不入库）。  
> 口径：内部自动化验收 + 真实 Chrome/CDP（只读本地 `file://release/study-agent-harness.html`）+ 失败态 DOM 注入探针；**不是真人测试、不是读屏器人工走查、不是真机/跨浏览器验收、不是部署后公网验收**；真人测试保持 **0/0**；「门禁全绿」不等于「用户可用」。

## 1. 结论摘要

- **结论：P0 = 0、P1 = 0 成立；T-103C 四轮 4 项 P1（T103C-01～04）与 10 项 P2（T103C-05～14）全部独立复验关闭；T-103 可关闭（建议按本报告补 1 项空闲摘要标签打磨，不阻断关闭）。**
- **独立脚本全量**：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t103c-agent-collab.mjs --out private/t103c-r2` → **EXIT=0**；`private/t103c-r2/t103c-report.json`：**349 项检查全部通过（349 pass / 0 fail / 0 not-run）**；按问题去重：**P0=0 / P1=0 / P2=0 未关闭**（14 个问题全部 `closed`：4 P1 + 10 P2）；真实截图 **57 张**（`private/t103c-r2/shots/`）。
- **P1 关闭复核（真实 Chrome/CDP 四视口）**：
  1. **T103C-01（协作图挤压/截断）→ 关闭**：改纵向整行布局后，Partner 节点宽 **1440=884px / 1024=684px / 768=684px / 320=286px**；全部节点 `scrollWidth<=clientWidth+1`、`查看详情` 单行（高度 ≤40）、产物按钮不折行、无横向溢出；交接箭头标签完整不省略：`art-mission-brief-v1 144/144`、`art-evidence-set-v1 137/137`、`art-protocol-v1 108/108`、`art-analysis-v1 108/108`、`art-draft-v1 86/86`（1440/1024/768/320 一致，`ellipsized=[]`）。截图 `1024x768-waiting-collab.png`、`1440x900-waiting-collab.png`、`320x640-waiting-collab.png`。
  2. **T103C-02（重复文案）→ 关闭**：T-95 增加 `t95SkipSel='#agentDetail,#collabPanel'` 与 `.agent-open` 属性排除；Conductor 详情当前任务与 Leader 节点任务均为 **「等待人工闸门 · 等待你处理 3 项阻断」**，不含重复 `/等待人工\s*·\s*等待人工/`；侧栏 aria-label 为「查看 协调编排 Conductor 详情：等待人工闸门 · 等待你处理 3 项阻断」，Reviewer 同为统一句；四视口 `*-dup-wording-*`、`sidebar-aria-label-dup-1440` 全过。
  3. **T103C-03（Synthesizer 真实主张）→ 关闭**：`readClaims()` 改读 `#stream [data-card="draft"] .claim[data-claim]`、草稿版本读 `#stream [data-card="draft"] .card-lead`；**未打开工作台**的等待态即显示「主张 12 · 第 1 版」+ `clm-001/002/003` 前 3 条摘要（含核验状态词）+「查看全部主张」；完成态显示 `art-draft-v2`、`art-claim-ledger-v2` 与「第 2 版」；四视口 `waiting-detail-claims-list-*` 与 `done-synthesizer-claims-version-1440` 通过。截图 `1440x900-waiting-detail-synthesizer.png`。
  4. **T103C-04（单弹层/ Esc）→ 关闭**：1440 详情打开时真实鼠标点击 `#btnNew` → 先关闭详情再打开新建：可见 `[role=dialog]` 仅 1 个（`newTitle`），`detailOpen=false`、`newModalOpen=true`，焦点 `newQuestion`；按一次 `Esc` 后 `detailOpen=false`、`newModalOpen=false`、`appInert=false`、焦点回到 `#btnNew`；`1440-overlap-newmodal.png` 实测仅新建弹窗；与命令面板/帮助互斥仍通过。
- **P2 05～14 复核**：脚本 349 项中 **T103C-05～14 全部关闭（0 项仍存在）**：角色主操作（Scout=查看证据、Methodologist/Analyst=查看产物、Synthesizer=查看主张、仅 Conductor/Reviewer 去处理）、失败态（injected `#statusChip` 经 T-95 归一为「失败」后 Leader/失败阶段=运行失败、错误摘要 `demo_error` 透传、无假导出/假去处理）、运行中重绘焦点保持（采样 `same → agentDetailClose…`，`bodySamples=0`）、方向键切换后 Esc 回焦 `scout`、空闲摘要显示 `—`、中文词表/Reviewer 边界（`只记已写理由覆盖`）、完成态 Reviewer 节点「发现 5 · 3 条阻断已接受修改/解决 · 2 条重要保持公开披露」且无「阻断 0」、关闭按钮 16px SVG（无 `×`）、构建脚本收口、侧栏 Tab 顺序（`#btnNew → 当前 Agent 行`）。
  - **补充走查仍存在的打磨 P2（未计入 349 项检查，非阻断）**：① 空闲态 Leader 摘要中「证据/主张」「人工决定」两项替换为孤立「—」而丢失标签（胶囊显示 `产物 —`、`—`、`待处理阻断 —`、`—`、`事件 —`），建议保留「证据卡 —」「人工决定 —」；② 详情/工作台的审稿发现类别仍显示 `无依据`（来自既有 `src/ui/app.js:68,398` 的 finding category，非英文内部枚举，未触发 T103C-10；但 T-103D 文档中「旧词表 无依据统一为需补证据」的表述与可见界面不一致，建议对齐说明或词表）。
- **决策 `DEC-103C-01`（断言口径修订，不是放宽覆盖）**：上轮唯一残留 P2 `detail-events-visible-enum-1440` 原先对整块详情文本禁用 `role=reviewer`，与 P1（AC-05/AC-08 要求头部副标题显示 `role=<role>`）自相矛盾。本轮修订为：**头部副标题 `.t103b-sub` 必须显示 `role=reviewer`（保留 P1 正向断言）；事件明细与正文（`#agentDetail` 的 `.t103b-sec` + `.t103b-foot`，不含副标题）不得暴露原始枚举 `overridden/major/no_evidence/blocker/minor/accept_fix/needs_evidence/untracked/status=ok/role=`**。仍保留对 `overridden/major/no_evidence` 的检查；检查总数保持 349，严重级别不变。实测副标题 `role=reviewer · 由本次运行记录映射 · 不是 Agent 对话`，事件行 `#31 工具调用 · verify_claims · 角色 审稿 · 状态 正常`、`#35 审稿发现 · fnd-001 · 重要 · clm-001 · 需补证据`，正文/事件 `bodyTokens=[]`、`eventTokens=[]`，通过。
- **门禁全部通过（12/12）**：Node **332/332**、`harness-ui-selftest` **228/228**、`cloud_ui_smoke` **133/133**、`g3_material_check --strict` **25/25**、`t30a --strict --no-network` **20/21（openP0=0 / openP1=0 / openP2=1 已知 `site-link-count-zero`）**、`t30b-site-chrome` **3/3 检查（4/4 视口）**、`perf_budget` **ok:true / problems:[]**、`t102-final --sections visual` **96/96**、`t103_audit` **34/34**、`t103b_audit` **83/83**、`t90-crosslink` **100 项 98 通过 / 0 失败 / 2 信息**、`t92-export-replay` **115/115**。
- **发布指纹**：legacy **699,675 B / `39c4d3fc…13ba`**（逐字节不变）；harness **928,216 B / gzip9 222,671 / `a778376f…92c9`**；cloud **294,813 B / gzip9 76,471 / `2e74c782…ab09`**（未变）；site **34,006 B / gzip9 10,179 / `18aa3c76…007a`**；构建确定性 `deterministic:true / matchesRelease:true`；硬上限未上调。

## 2. 问题清单与关闭复核

### 2.1 P1（T103C-01～04：全部关闭）

| ID | 原问题（T-103C 首轮） | T-103D 修复位置 | 本轮独立复验证据（四视口真实 Chrome/CDP） | 状态 |
|---|---|---|---|---|
| **T103C-01** | 协作图 1024/768 节点 73px 挤压/横向溢出；1440 交接 ID 全部省略 | `src/ui/harness.css`（`.t103b-chain` 纵向、`.t103b-node` 整行、`.t103b-arrow` 整行横排、标签全量）；`src/ui/harness.js:4295-4317` | 节点宽 1440=884 / 1024=684 / 768=684 / 320=286；`nodeOverflow=[]`、`wrappedDetailBtns=[]`、`wrappedArtifactBtns=[]`；箭头标签 `sw===cw` 且 `ellipsized=[]`（5 个 ID 全量）；截图 `1024x768-waiting-collab.png`、`1440x900-waiting-collab.png` | **closed** |
| **T103C-02** | T-95 改写出现「等待人工 · 等待人工： 3 项阻断」 | `src/ui/harness.js:3492,3506,3516`（`t95SkipSel` 文本/属性排除、`t95Apply` 作用域参数）；`src/ui/harness.js:4203`；`src/ui/harness.js:4651` | Conductor 详情任务 / Leader 节点任务 =「等待人工闸门 · 等待你处理 3 项阻断」；侧栏 aria-label 同句且无重复；`waiting-detail-dup-wording-*`、`waiting-collab-dup-wording-*`、`sidebar-aria-label-dup-1440`、`static-t95-rewrites-t103b-copy` 全过 | **closed** |
| **T103C-03** | Synthesizer 默认无主张列表/版本（`#draftCard` 不存在） | `src/ui/harness.js:4167`（`[data-card="draft"] .claim[data-claim]`）、`4245`（草稿卡 `.card-lead`）、`4506`（前 3 条摘要 +「查看全部主张」） | 未访问工作台等待态：含 `clm-001`、`第 1 版`、`查看全部主张`（`waiting-detail-claims-list-*`）；完成态含 `clm-001`、`第 2 版`、`art-draft-v2`、`art-claim-ledger-v2`（`done-synthesizer-claims-version-1440`）；`static-draftcard-selector-mismatch` 过 | **closed** |
| **T103C-04** | 1440 详情打开时点新建叠开两个 dialog，Esc 先关背后详情 | `src/ui/harness.js:5049`（详情/协作打开时点 `#btnNew` 先 `closeAny()`）；`src/ui/harness.js:3990-3996` | 真实点击 `#btnNew`：可见 dialog 仅 `newTitle` 1 个（`detailOpen=false`、`newModalOpen=true`）；一次 `Esc` 后两个弹层均关、`appInert=false`、焦点回 `#btnNew`；截图 `1440-overlap-newmodal.png`；`single-overlay-newmodal-1440`、`single-overlay-newmodal-esc-1440` 过 | **closed** |

### 2.2 P2（T103C-05～14：全部关闭）

| ID | 原问题 | 修复后独立复核结果 | 状态 |
|---|---|---|---|
| **T103C-05** | 等待态所有角色主按钮都为去处理（3） | 四视口各角色 `data-t103b-action` 主动作：Scout=`evidence:查看证据`、Methodologist/Analyst=`artifacts:查看产物`、Synthesizer=`claims:查看主张`；Conductor/Reviewer=`handle:去处理（3）`（16 项检查全过） | **closed** |
| **T103C-06** | 失败态 Leader 显示待命/尚未轮到、错误摘要不显示 | DOM 注入真实失败相形态（statusChip 运行失败→T95 失败）：Conductor 详情 chip=运行失败、任务=「运行失败 · 等待重新运行」、透传 `demo_error` 错误文本；协作 Leader 节点=运行失败、摘要含 `demo_error`；无假导出/假去处理（8 项检查全过） | **closed** |
| **T103C-07** | 运行中重绘丢焦点 | 运行中打开详情聚焦 `#agentDetailClose`，22 次采样：`same → agentDetailClose × 20 → gateTitle`，`bodySamples=0`；`renderDetail` 重绘前记录焦点 id 并恢复（`harness.js:4612,4629`） | **closed** |
| **T103C-08** | 方向键切换后 Esc 回焦旧行 | 1440 Conductor→ArrowDown→Scout→Esc：焦点 `data-agent-open=scout`；`state.opener` 随方向键同步当前行（`harness.js:5038`） | **closed** |
| **T103C-09** | 空闲摘要显示 0 计数而非「—」 | 空闲 Leader 摘要：`产物 —`、`证据卡/主张 → —`、`待处理阻断 —`、`人工决定 → —`、`事件 —`，无 0 计数，含 `—`（4 视口 `idle-collab-summary-dash-*` 过）；补充观察见 §2.3 | **closed** |
| **T103C-10** | 可见正文残留英文枚举 `overridden`/`major`/`no_evidence`/`role=`/`status=ok` | Reviewer 边界=「只记已写理由覆盖」；事件行中文：`#31 工具调用 · verify_claims · 角色 审稿 · 状态 正常`、`#35 审稿发现 · fnd-001 · 重要 · clm-001 · 需补证据`；按 `DEC-103C-01` 断言：副标题含 `role=reviewer`，正文/事件 `bodyTokens=[]`、`eventTokens=[]`；`static-visible-enum-overridden`、`waiting-detail-visible-enum-*`、`detail-events-visible-enum-1440` 过 | **closed** |
| **T103C-11** | 完成态 Reviewer 节点「发现 5（阻断 0）」 | 完成态节点：「发现 5 · 3 条阻断已接受修改/解决 · 2 条重要保持公开披露 · art-review-v1」，无「阻断 0」（4 视口 `done-collab-reviewer-node-copy-*` 过） | **closed** |
| **T103C-12** | 关闭按钮用字面「×」而非 SVG | `CLOSE_SVG` 16px 线性 SVG（`harness.js:4020`），源码无 `>×</button>`；`static-close-button-char-icon` 过；按钮 40×40 触控仍满足 | **closed** |
| **T103C-13** | 构建脚本超出 AC-29 白名单（新增 CSS 压缩） | `scripts/build_harness.mjs` 移除 `minifyCssWhitespace` 与旧 `bundleProtected` 标记，仅复用既有 `minifyJsWhitespace`（`bundleForMin`）并保留 t92 定位签名；`static-build-script-outside-whitelist` 过；AC-29 说明已在 T-103D 更新为「允许复用既有 JS 空白清理（不改标识符/语义/硬上限），不新增 CSS 压缩」 | **closed** |
| **T103C-14** | 侧栏 Tab 顺序中间插入协作按钮 | DOM 顺序改为 `#btnNew → #agentList → #btnCollabPanel → #sideFoot`；1440 真实 Tab：`#btnNew` 后首个焦点为当前 Agent 行（conductor），再 Tab 到协作按钮后离开列表；`sidebar-tab-order-1440`、`sidebar-tab-leaves-list-1440` 过 | **closed** |

### 2.3 仍存在的 P2 与决策记录

- **脚本 349 项中仍存在的 P2：0 项**（T103C-05～14 全部关闭；无新增 P0/P1/P2 检查失败）。
- **补充人工走查观察（P2 打磨，未计入 349 项检查，非阻断）**：
  1. **空闲 Leader 摘要两项缺标签**：`evidence` 与 `decisions` 在空闲时直接显示「—」，可见胶囊为 `产物 —` / `—` / `待处理阻断 —` / `—` / `事件 —`（截图 `1440x900-idle-collab.png`）；建议改为「证据卡 —」「人工决定 —」，保持每个计数有来源语义（设计 §3.3）。
  2. **审稿发现类别词表**：详情与工作台审稿发现仍显示 `无依据`（来自 `src/ui/app.js:68,398` 既有 DOM 文本；非英文枚举，不触发 T103C-10）；T-103D 文档 `不得回退旧词表 无依据（统一为需补证据）` 仅约束 `harness.js` 源字符串，与可见界面不完全一致，建议在文档或 T-95 词表中对齐。
- **决策记录 `DEC-103C-01`（2026-12-22，写入脚本 `DECISIONS` 并随报告输出）**：
  - 背景：T-103C 首轮 P2 检查 `detail-events-visible-enum-1440` 对整块详情文本禁用 `role=reviewer`，与 P1（设计 §2.1/AC-05/AC-08 要求头部副标题 `role=<role>`）互相矛盾，成为 T-103D 后唯一残留 P2。
  - 决定：保留 P1 对副标题 `role=reviewer` 的正向断言；P2 改为两层——副标题 `.t103b-sub` 允许/必须含 `role=reviewer`，事件明细与正文（`.t103b-sec` + `.t103b-foot`）不得暴露原始枚举 `overridden/major/no_evidence/blocker/minor/accept_fix/needs_evidence/untracked/status=ok/role=`。
  - 边界：仅修正断言定义；未删检查、未降级严重度、未放宽 `overridden/major/no_evidence` 覆盖；总检查数保持 **349**。实测通过（`subtitleOk=true`，`bodyTokens=[]`，`eventTokens=[]`）。
- **历史说明**：`T-103D` 修改了 `harness.js` 事件/边界文案与 CSS 协作图布局、`harness-template.html` 侧栏顺序、`scripts/build_harness.mjs` 收口、`release/study-agent-harness.html` 与 `site/index.html` 及 `docs/qa/g3-landing-deploy.md`/`cloud-p1-acceptance.md` 记录；本轮未改产品代码，仅更新脚本断言与 QA 文档。

## 3. 对照设计 AC-01…AC-30 的独立判定（e80f8c5）

| AC | 判定 | 证据/说明 |
|---|---|---|
| AC-01 侧栏 6 真按钮 | 通过 | 四视口 6/6 包裹 `button.agent-open[data-agent-open]`、`role=list`、重绘后 6/6 与 1 个 `tabindex=0` |
| AC-02 键盘可达/roving/焦点环 | 通过 | 真实 CDP 方向键/Home/End/Space/Enter/Esc、不循环、焦点环 `2px solid rgb(24,24,27)` offset 2px；Tab 顺序 `#btnNew → 当前 Agent 行`（T103C-14 已修） |
| AC-03 详情只用真实数据 | 通过 | 等待/完成计数与 DOM 一致（产物 6/7→7/7、阻断 3→0、事件 41→58、决定 0→3、发现 5、主张 12）；Synthesizer 真实主张/版本已读 `[data-card="draft"]` |
| AC-04 无假内容 | 通过 | 全部面板文本扫描无假消息/时间戳/进度/用户/示例；空闲不填充假记录 |
| AC-05 详情信息完整 | 通过 | 六角色职责/边界/任务/状态/触发阶段/真实产出/交接/动作；Synthesizer 默认含 `clm-001…` 摘要、第 1/2 版、「查看全部主张」；头部副标题 `role=<role>` |
| AC-06 未轮到空态 | 通过 | 空闲/运行未轮到显示「尚未轮到/尚未开始运行」+ 触发阶段，动作仅真实可用项 |
| AC-07 动作真实可达 | 通过 | 产物/证据/主张/轨迹/审稿闸门/去处理/导出/回到当前阶段/协作全部真实跳转并聚焦目标；各角色主动作矩阵符合 §2.3（T103C-05 已修）；无假禁用动作 |
| AC-08 打开焦点与状态 | 通过 | `activeElement=#agentDetailTitle`、`aria-expanded/controls/current` 同步、播报「已打开 <中文名> <English> 详情」 |
| AC-09 关闭回焦与陷阱 | 通过 | 四视口 Esc/关闭按钮回焦触发行、1024/768/320 模态 Tab 陷阱/inert、320 抽屉保持；运行中重绘保焦点（T103C-07）、方向键切换回焦当前行（T103C-08）已修 |
| AC-10 三视口无溢出 | 通过 | 四视口 `overflow=0`、详情无裁切；协作图纵向整行：节点 884/684/286px、节点无溢出、按钮单行、箭头 ID 全量不截断（T103C-01 已修） |
| AC-11 1440 停靠形态 | 通过 | `l=244 / w=380 / h=900 / shadow none / 无 scrim / #app 不 inert / #center 宽度不变` |
| AC-12 1024 覆盖形态 | 通过 | `w=400 / l=0 / scrim / inert / aria-modal=true / Tab 陷阱` |
| AC-13 320 全宽抽屉 | 通过 | `w=320 / close 40×40 / header sticky / scrim / inert`；关闭后抽屉保持打开并回焦原行；无 storage |
| AC-14 协作面板内容 | 通过 | 7 节点（6 Agent + 人工闸门）、Leader/Partner 链顺序、真实状态/计数、真实交接 ID（源产物存在才显示）；空闲/等待/完成均无溢出 |
| AC-15 时间线 | 通过 | 7 阶段 + 闸门 8 项；等待态阶段 06 等待人工 + 5 条发现、闸门等待人工 · 3 项待处理；完成态 3 条决定；缓存后 41/58 条真实事件升序无时间戳；轨迹缓存缺失真实降级提示与「打开运行轨迹」 |
| AC-16 人工闸门/去处理 | 通过 | 等待态 `去处理（3）`（与 gate 计数一致 >0），点击关闭面板、闸门在视口、焦点落首个未处理 blocker 动作；完成态无 `去处理`、无 `去处理（0）` |
| AC-17 跳转与回退 | 通过 | 节点→详情→Esc 回协作聚焦原节点；art/clm/fnd/时间线动作打开对应工作台页签/聚焦；不存在目标不渲染 |
| AC-18 空态与失败态 | 通过 | 空闲真实 CTA/无占位事件；失败 DOM 探针：Leader/失败阶段运行失败、错误摘要透传、无假导出/假成功（T103C-06 已修；失败态为注入探针） |
| AC-19 语义/层级/单弹层 | 通过 | dialog 语义/宽度/`#app inert`/Tab 陷阱/Esc 回焦 `#btnCollabPanel`；与 palette/help/newModal 均互斥，新建点击先关详情再开且 Esc 回焦 `#btnNew`（T103C-04 已修） |
| AC-20 reduced-motion | 通过 | reduce 下全部新元素 `animation-name:none`、`animation-duration:0s`、`transition-duration:0s` |
| AC-21 无存储/网络/报错 | 通过 | 每视口 `localStorage/sessionStorage=0`、无 cookie 变化、0 外链请求、0 console error/exception |
| AC-22 词表一致 | 通过 | 7 阶段/6 角色/三动作/「人工覆盖，不算系统通过」/状态词；头部副标题 `role=<role>`（允许）；事件明细与正文中文词表无原始枚举（T103C-02/10 已修）；补充观察：审稿发现类别仍为既有「无依据」（非英文枚举，见 §2.3） |
| AC-23 v3 视觉 | 通过 | 渐变 0、backdrop 0、非 none 阴影 0、>10px 圆角 0、999px 胶囊 0、字重 ≥700 0、<12px 文本 0、emoji 0；主按钮唯一；关闭按钮 16px SVG（T103C-12 已修）；触控 ≥40；焦点环合规 |
| AC-24 对比度 | 通过 | 空闲/等待/完成三态详情与协作面板对比度扫描 0 违规 |
| AC-25 首屏/CLS | 通过 | 四视口入口精简/无自动弹层/CLS ≤0.001（0）；侧栏 `#agentList{min-height:312px}` 与协作按钮位置无挤压 |
| AC-26 预算/确定性 | 通过 | `perf_budget` ok/problems:[]；harness 928,216 B / gzip9 222,671（上限 962,086/224,933；余量 33,870 B / 2,262 gz）；deterministic/matchesRelease true；硬上限未上调 |
| AC-27 legacy/共享源 | 通过 | legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变；`src/ui/app.js`/`styles.css`/`template.html` 哈希与锁定值一致；cloud 294,813/`2e74c782…ab09` 未变 |
| AC-28 现有交互不回归 | 通过 | `t102-final visual` 96/96、`harness-ui-selftest` 228/228、`t90`、`t92`、`t103_audit` 34/34、`t103b_audit` 83/83；工作台 4 页签/方向键/流式摘要折叠/导出预览/回放无回归 |
| AC-29 范围边界 | 通过 | 仅离线增强层/模板/构建收口/release/材料；`scripts/build_harness.mjs` 仅复用既有 `minifyJsWhitespace`（移除新增 CSS 压缩）；`static-build-script-outside-whitelist` 过；AC-29 白名单说明已同步 |
| AC-30 门禁/测试同步 | 通过 | 门禁 12/12 全过（§4）；T-103D 新增 `tests/unit/t103d-redteam-fixes.test.js` 5 项；红队 349 项保持不增不减、全部通过 |

## 4. 门禁（本轮实际运行，e80f8c5）

| 门禁 | 命令（脚本内等价） | 结果 |
|---|---|---|
| Node 单测+红队 | `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` | **332/332**（fail 0） |
| 离线 Harness UI 自检 | `node tests/redteam/harness-ui-selftest.mjs --report …/selftest.json` | **228/228** |
| 云端 UI smoke | `node scripts/cloud_ui_smoke.mjs` | **133/133** |
| G3 材料静态 | `node scripts/g3_material_check.mjs --strict` | **25/25** |
| 红队材料 | `node tests/redteam/t30a-materials.mjs --strict --no-network --report …` | **20/21**；`openP0=0 / openP1=0 / openP2=1`（已知 `site-link-count-zero`） |
| 落地页 Chrome | `node tests/redteam/t30b-site-chrome.mjs --report …` | **3/3 检查，4/4 视口**（externalRequests 0） |
| 性能/体积/确定性 | `node scripts/perf_budget.mjs --json …` | **ok:true / problems:[]**（见 §6） |
| T-102 独立视觉 | `node tests/redteam/t102-final.mjs --sections visual --out …` | **96/96**（failedBlocking 0） |
| T-103 渐进披露 | `node scripts/t103_audit.mjs` | **34/34** |
| T-103B 工程审计 | `node scripts/t103b_audit.mjs` | **83/83**（已扩展 T-103D 断言） |
| T-90 交叉定位 | `node tests/redteam/t90-crosslink.mjs --report …` | **100 项：98 通过 / 0 失败 / 2 信息** |
| T-92 导出回放 | `node tests/redteam/t92-export-replay.mjs --report …` | **115/115** |
| 仓库/隐私（含本轮文件后复跑） | `node scripts/check.mjs`；`node scripts/privacy_scan.mjs` | `ok:true / filesScanned:333 / privacyFindings:0 / problems:[]`；privacy `ok:true / filesScanned:333 / findings:[]` |

## 5. 四视口 × 状态矩阵与截图（真实 Chrome/CDP，57 张）

- 视口：`1440×900`、`1024×768`、`768×1024`、`320×640`；每视口：空闲、运行中、等待人工（轨迹缓存未读 → 真实降级）、完成/待定稿、失败态（**DOM 注入真实失败相形态，非真实失败运行**；离线内置演示无失败路径）。
- 每视口全部状态：`document.documentElement.scrollWidth - innerWidth = 0`；`localStorage/sessionStorage = 0`；console error 0；page exception 0；外链请求 0。
- 截图目录：`private/t103c-r2/shots/`（57 张，未修图）：每视口 `<vp>-{idle,idle-detail,idle-collab,running,running-detail,waiting-detail-conductor,waiting-detail-reviewer,waiting-detail-synthesizer,waiting-collab,waiting-collab-bottom,done-detail,done-collab,failed-detail,failed-collab}.png`（`<vp>` ∈ `1440x900`、`1024x768`、`768x1024`、`320x640`）；专项 `1440-overlap-newmodal.png`。
- 关键实测：

| 视口 | 详情形态 | 协作面板 | 本轮关键结果 |
|---|---|---|---|
| 1440×900 | `rail l=244 w=380 h=900 shadow none`，无 scrim，`#center` 宽不变 | `920×780` 居中 | Partner 节点 884px 整行、ID 全量；单弹层/新建互斥通过；等待文案无重复；Synthesizer 显示 12 主张/第 1 版/摘要 |
| 1024×768 | `modal l=0 w=400 h=768`，scrim，inert，Tab 陷阱 | `720×720` | Partner 节点 684px 整行、`nodeOverflow=[]`、按钮单行、箭头 ID 137/137 等全量（上轮 73px 挤压已消除） |
| 768×1024 | 同 1024 模态（w=400） | `720×780` | Partner 节点 684px 整行、无溢出/无截断（上轮挤压已消除） |
| 320×640 | 全宽 `320×640`，close 40×40，sticky，关闭后抽屉保持打开回焦原行 | 全屏 `320×640`，Partner 纵向 286px、箭头整行完整标签 | 布局无回归；等待文案统一；Synthesizer 主张列表/版本可见 |

失败态探针（四视口一致）：Conductor 详情与 Leader 节点=运行失败、`demo_error` 错误摘要透传、gate=运行失败、无假导出/假去处理、无溢出/无 console error → T103C-06 关闭。

## 6. 指纹、预算与范围核对

| 产物 | 字节 | gzip9 | SHA-256 | 核对 |
|---|---:|---:|---|---|
| `release/study-agent.html`（legacy） | **699,675** | 162,244 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | 逐字节不变（`39c4d3fc…13ba`） |
| `release/study-agent-harness.html` | **928,216** | **222,671** | `a778376f106248b30986466c242648cb15265e95334aeaa604ac6079e62d92c9` | 确定性 `deterministic:true / matchesRelease:true`；上限 962,086/224,933（余量 **33,870 B / 2,262 gz**） |
| `release/study-agent-cloud.html` | **294,813** | **76,471** | `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09` | 未变（云端未改）；上限 348,170/79,449（余量 53,357 / **2,978 gz**） |
| `site/index.html` | **34,006** | **10,179** | `18aa3c76e95e5104cfd1b3bd56ba6c0ac903402451cec06fc5892844c89a007a` | 与 `g3-landing-deploy.md §35` 一致；上限 43,600/12,200（余量 9,594 / 2,021 gz） |

- 硬上限（`scripts/perf_budget.mjs`）：`harness 962086/224933`、`cloud 348170/79449`、`site 43600/12200`、`legacy 699675/162244`、legacy SHA 锁定——**与基线一致，未上调**。
- 共享 UI 锁定哈希：`src/ui/app.js = d684ac03…fbe6`、`src/ui/styles.css = 8f0f4759…13ff`、`src/ui/template.html = 360d36a8…ffe9`；cloud release 未变且确定性重建 `matchesRelease:true`。
- 构建脚本：`scripts/build_harness.mjs` 移除 `minifyCssWhitespace` 与旧 `bundleProtected` 标记，仅复用既有 `minifyJsWhitespace(bundleForMin)` 并保留 t92 的 `openExportModal(kind, triggerEl)` 签名；确定性/legacy/全部门禁无回归。

## 7. 边界、复现与交付

- **改动范围（本轮）**：仅更新 `tests/redteam/t103c-agent-collab.mjs` 与 `docs/qa/t-103c-agent-collab.md`；未改 `src/`、`web/`、`site/`、`release/`、`scripts/`、`design/`、`server/` 与既有测试；运行证据在 `private/t103c-r2/`（gitignored）。
- **复现命令**：
  ```bash
  CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t103c-agent-collab.mjs --out private/t103c-r2
  # 可选：--sections static,ui,gates；--strict-p2（P2 失败也置退出码 1）
  # 本轮 349 项全过 → 退出码 0；not-run 不计失败。
  ```
- **证据**：`private/t103c-r2/t103c-report.json`（349 检查/14 发现全部 closed/`DECISIONS`/门禁/指纹）；`private/t103c-r2/reports/`（门禁原始输出）；`private/t103c-r2/shots/`（57 张截图）。
- **隐私/仓库检查（含本轮文件后复跑）**：`node scripts/check.mjs` → `ok:true, filesScanned:333, privacyFindings:0, dataSource.ok:true (filesVerified:3), problems:[]`；`node scripts/privacy_scan.mjs` → `ok:true, filesScanned:333, findings:[]`。
- **共享目录导出（无 GitHub 凭据，未 push/未开 PR）**：本地分支 `test/t103c-agent-collab-r2`（基于 `e80f8c5`）仅含本轮 2 文件更新；导出目录 `/trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-103c-r2/`：`t-103c-agent-collab.patch`、`t-103c-agent-collab.bundle`（prerequisite `e80f8c5`）、`t-103c-agent-collab.md`、`t103c-agent-collab.mjs`、`t103c-report.json`、`sha256sums.txt`；sha256 见 `sha256sums.txt` 与交付回复（§9）。
- **口径边界**：未做真人测试（0/0）、读屏器人工走查、真机触屏、跨浏览器、部署后公网验收；失败态为 DOM 注入探针；自动化 349/349 通过不等于用户可用或无障碍合规。

## 8. 遗留风险

1. **空闲摘要标签打磨（P2，非阻断）**：空闲态 Leader 摘要「证据/主张」「人工决定」两项只剩孤立「—」，建议保留标签后再交付演示（§2.3）。
2. **词表表述一致性（P2，非阻断）**：审稿发现类别仍显示既有「无依据」；T-103D 文档「统一为需补证据」仅对 `harness.js` 源字符串成立，建议文档/界面口径对齐。
3. **失败态仍无真实触发路径**：离线内置演示无失败路径，失败态结论来自按 `app.js` 失败相真实 DOM 形态的注入探针（已标注）；后续建议提供可测夹具。
4. **DOM 耦合与预算余量**：增强层仍依赖既有 DOM/文案/T-95 映射；harness gzip 余量 **2,262 B** 偏紧，后续新改动需先清理抵消或等量回收，不得放宽硬上限。
5. **单提交快照**：无法 `git diff` 上轮 `4af086c`；跨轮结论基于上轮报告实测值 + 当前源码/产物复核。
6. **未验证项**：真人测试 0/0；读屏器人工走查、真机触屏、跨浏览器、部署后公网/线上验收未运行；不构成发布批准。

## 9. 共享导出 sha256

无 GitHub 凭据（`gh auth status` 未登录），未 push / 未开 PR / 未跑远端 CI；本地分支 `test/t103c-agent-collab-r2` 基于 `e80f8c5`，改动仅 `tests/redteam/t103c-agent-collab.mjs` 与 `docs/qa/t-103c-agent-collab.md`。  
导出目录：`/trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-103c-r2/`，文件清单与 sha256 见该目录 `sha256sums.txt` 及交付回复：

| 文件 | 说明 |
|---|---|
| `t-103c-agent-collab.patch` | `git format-patch` 单提交补丁（可 `git am`，基于 `e80f8c5`） |
| `t-103c-agent-collab.bundle` | `git bundle`（`main..HEAD`，prerequisite `e80f8c5`） |
| `t-103c-agent-collab.md` | 本报告副本 |
| `t103c-agent-collab.mjs` | 修订断言后的独立复验脚本副本（349 项） |
| `t103c-report.json` | 349 项检查 / 14 发现 closed / DECISIONS / 门禁 / 指纹 |
| `sha256sums.txt` | 以上文件 sha256（`sha256sum -c` 可校验） |
