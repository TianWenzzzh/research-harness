# T-93 · 离线 Harness 深度打磨规格（工作台调宽 / 页签 / 抽屉隔离 / 闸门列 / 证据工具 / 空态与可访问性）

> 任务：**T-93**（产品设计 · 交互规格 + 4 视口真实状态走查；只写 `design/t-93-offline-harness.md`，不改产品代码、测试、`site/`、`release/` 与历史设计文档）  
> 日期：2026-12-21  
> 基线：`main` `cb7490e`（`git fetch origin` 后本机 `HEAD`、`origin/main` 均为 `cb7490edfc88562b64df37978302d13df6e04f40`；T-92 已合并）  
> 性质：内部设计规格 + 真实 Chrome/CDP 走查（离线为 `file://` 打开 `release/study-agent-harness.html`；**不是真人测试，不构成合规认证、辅助技术实测或对外验收结论**）  
> 口径：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 记录保持 **0/0**；未做真人测试；不编造用户、Session、截图或数据；不写绝对化、合规认证、排名或百分比保证类结论；不把自动化测试通过等同于用户可用。  
> 标记：**D-xx** 为本规格新增/明确的离线决策，**H-xx** 为本次走查问题，**AC-xx** 为实现后验收判据（本任务均未运行）。  
> 关联：[t-91-workbench-tools.md](t-91-workbench-tools.md)（W-03/W-05/W-06/W-08/W-10～W-16 差距清单）、[t-92-export-replay.md](t-92-export-replay.md)、[t-90-evidence-crosslink.md](t-90-evidence-crosslink.md)、[t-89-visual-audit.md](t-89-visual-audit.md)、[t-89-command-palette.md](t-89-command-palette.md)

---

## 1. 走查方法与证据

- 浏览器：真实 Chrome **157.0.8103.38**（`/opt/google/chrome/chrome`）headless + CDP；脚本 `private/t-93/capture.mjs`（只读产品代码，不修改仓库文件）。
- 离线文件：`file:///workspace/research-harness-rd8o4aym/release/study-agent-harness.html`，sha256 `7c8c660e68b6423d2d1104c04a4f5dfbccc8791103df458abfcb8fbc86d692be`；走查前后未变。
- 构建一致性核对（只读）：
  - `node scripts/build_harness.mjs --out /tmp/t93-harness-check.html` 输出 sha256 `7c8c660e…d692be`，与 `release/study-agent-harness.html` 一致；
  - `node scripts/build.mjs --out /tmp/t93-legacy-check.html` 输出 sha256 `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（699,675 B），与 `release/study-agent.html` 一致；
  - `release/study-agent-cloud.html` sha256 `27361e6d2369513da214fa4bda888c5580e9003f262e190f8a54fb57675a6a9f`（本任务未运行/修改云端）。
- 视口：**1440×900、1024×768、768×1024、320×640**；每个视口独立页面、独立运行（`Page.navigate` 重新加载 `file://` 单文件），避免状态串扰。
- 每视口真实走完：
  1. 首屏（空态）→ 打开空工作台 → 页签键盘（→ ← Home End 循环）→ 关闭/重开 → 遮罩关闭（≤1023）→ 重置演示后的默认页签；
  2. 载入内置演示 → 等待人工闸门（3 个阻断项）→ 工作台关闭/打开 → 调宽（手柄可见的 1440/1024）→ 关闭重开保留页签；
  3. 工作台证据与主张页签（主张子视图 / 证据卡子视图）→ 产物页签（7 行占位 + 回放记录）→ 运行轨迹页签 → 闸门态只读回放；
  4. 依次处理 3 个阻断（手动改写 / 写理由覆盖 / 接受修改）→ 可定稿 → 打开导出弹窗 → 展开 Markdown 原文预览 → 关闭；
  5. 导出后产物页签 → 选中研究档案查看详情 → 点击真实 `ev-*` 输入引用定位证据卡 → 产物页签回放记录与定位按钮；
  6. 1440 额外采样 `prefers-reduced-motion: reduce` 的计算样式。
- 截图：**74 张真实 PNG**（`Page.captureScreenshot` 原图，未合成、未裁剪、未修图），位于 `/workspace/research-harness-rd8o4aym/private/t-93/shots/`（`private/` 已忽略，不进仓库）；共享盘副本 `/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-93/shots/`；逐张状态见 §8。探针原始数据：`private/t-93/manifest.json`。
- 脚本运行结果：74 张截图，**`consoleErrors=0`、`pageExceptions=0`**；全部 4 视口结束 `localStorage + sessionStorage` 键数为 **0**；`file://` URL 不变。
- 本次内置演示走查数据（仅用于验收断言，**不代表真实外网返回、真实用户数据或真实测试规模**）：
  - 闸门态：页签计数 `产物 6/7`、`证据与主张 12`、`审稿闸门 3`、`运行轨迹 41`；徽标 `3`；证据卡 **5**（`real_public` 3 + `demo_corpus` 2），主张 **12**（`clm-001→ev-004`、`clm-002→ev-005`、`clm-003→ev-001`、`clm-004→ev-002`、`clm-005→ev-003`、`clm-011→ev-004+ev-005`；`clm-006…010` 仅 `art-analysis-v1`，`clm-012` 无引用）；
  - 闸门态回放：`回放一致：8 个产物的规范化 payload 与 hash 一致；41 条 SessionEvent 序列一致（engine=study-agent-harness@0.2.1）。`；
  - 完成态：产物 **7/7**、SessionEvent **58**；档案记录的回放字段 `comparedArtifacts=11 / comparedEvents=54`（固定为定稿前口径），全量手动回放为 `12 个产物 / 58 条事件`；
  - 导出弹窗：3 个文件（`research-dossier.md` / `run-bundle.json` / `trace.jsonl`），`research-dossier.md` 48,335 B / 34,650 字符（本次 4 视口各自运行，时间与 SHA-256 因运行时钟不同而不同，不在此写死哈希）；
  - 完整走查状态 storage 0。

### 1.1 基线差异（先报告）

- 指定前置文档 `design/t-91-workbench-tools.md`、`design/t-92-export-replay.md`、`design/t-90-evidence-crosslink.md` 均已在 `origin/main`（`cb7490e`）读取，未发现缺失或基线不一致。
- 本任务按任务卡把「新运行 / 重置后的默认页签」统一为 `evidence`，与 T-91 §4.2.1/§4.2.4 中离线默认 `artifacts` 不同，记为 **D-01**（见 §3.4）；实现前需按契约升级补失败测试并同步红队/评审说明。

---

## 2. 问题（现状走查结论，按优先级）

> 级别：P0 = 阻断核心任务或造成错误结论/数据风险；P1 = 明显损害关键视口可用性、可核对性或两端明显不一致，应在本规格中定稿；P2 = 一致性与打磨。**P0：0 项。**

| ID | 级别 | 问题 | 关键证据（文件:行 / 实测 / 截图） | 目标 |
|---|---|---|---|---|
| H-01 | **P1** | 离线 1024–1199 仍是内嵌三栏且显示可调宽手柄：1024 打开工作台后 `.app` 栅格 `244px 432px 348px`、`#center=432`、工作台 348 挤占主区；手柄可见并可聚焦；`End` 后 `aria-valuenow=560` 实际工作台宽 **360**、`Shift+ArrowRight` 报 380 实际 **360**（被 CSS `min(var(--wb-width), 100vw-664px)` 钳制而 ARIA 不同步）；`Esc` 不关闭（实测 1024 `escAtGate.stillOpen=true`）；无遮罩/背景隔离。对照 T-91 W-03：离线应改为覆盖式 360px、不挤压（`#center=780`）、无手柄、Esc 关闭 | `src/ui/harness.css:76-78`（`@media (min-width:1024px)` 三栏 + `min(..., calc(100vw - 664px))`）；`src/ui/styles.css:572-575`（1024+ 显示手柄）；`src/ui/app.js:2123-2129,2131-2214`（`isMobile` ≤1023、`clampWbWidth` 固定 300–560、`End=WB_WIDTH_MAX`）；截图 `offline-t93-02-idle-wb-1024x768.png`、`offline-t93-07-gate-wb-1024x768.png`、`offline-t93-08-gate-wb-resized-1024x768.png` | §4.1.4、AC-06 |
| H-02 | **P1** | 抽屉/覆盖式背景未隔离：768/320 打开工作台时 `#center` `inert=false`、`aria-hidden=null`；`#sidebar` 仅 `inert=true`、`aria-hidden=null`；只有侧栏/工作台本体不可聚焦，主内容仍可被焦点/辅助技术到达。1024 当前桌面分支不启用焦点陷阱（实测连续 Tab 离开 `#workbench` 到 `BODY → btnNew → btnHarnessCmd → btnWbToggle…`）。对照 T-91 W-05：覆盖式/抽屉打开时 `#center` 与 `#sidebar` 均 `inert + aria-hidden="true"`、Tab 陷阱循环 | `src/ui/app.js:2305-2317`（`syncDrawerAccessibility` 只处理 sidebar/workbench）；`src/ui/app.js:3838-3855`（仅在 `isMobile()` 启用陷阱）；实测 `offline 768/320 gateWb.centerInert=false`、`centerAria=null`、`sidebarAria=null`；截图 `offline-t93-07-gate-wb-768x1024.png`、`offline-t93-07-gate-wb-320x640.png` | §4.3、AC-15/16 |
| H-03 | **P1** | 闸门列顺序/阈值不统一（W-06 仍在且更复杂）：① 1440 开 348（center 848）两栏为「主张/审稿在上、决定整行 716 在**下**」（目标：决定整行置顶）；② 1024 工作台关闭（center 780）为两栏「决定整行 648 在上 + 主张/审稿各 317 在下」，但 DOM 被 `isGateMedium()` 重排为 `decision → claim → review`；③ 1024 打开（current 内嵌 center 432）DOM 仍是 `decision → claim → review`，视觉靠 CSS `order:3` 变成 `claim → review → decision`（DOM/焦点顺序与视觉顺序不一致）；④ 阈值有三套：视口媒体 1024–1199 强制两栏、`.stream-inner` 容器 `max-width:1000px` 两栏、`.center` 容器 `max-width:735px` 单列，另有 JS `isGateMedium()` 重排 DOM | `src/ui/app.js:2127-2129,1388-1390`（`isGateMedium() ? decision + claim + review`）；`src/ui/styles.css:876-880`（1024–1199 两栏）；`src/ui/harness.css:522-530`（`.stream-inner` 容器 1000 两栏，DOM 顺序下决定实际在第二行）、`src/ui/harness.css:1034-1037`（`.center` 735 单列）；实测 1440 open：`claim/review y=435.9 w=351`，`decision y=1567.8 w=716`；1024 closed：DOM `decision,claim,review`，`decision y=441.4 w=648`，`claim/review y=1547 w=317`；1024 open：DOM `decision,claim,review`，视觉 `claim/review/decision`；截图 `offline-t93-06-gate-closed-*.png`、`offline-t93-07-gate-wb-*.png`、`offline-t93-08-gate-wb-resized-1440x900.png` | §4.4、AC-19/20/21 |
| H-04 | **P1** | 离线工作台证据页缺少 T-90 对齐能力：实测主张子视图 `#evTools=false`、搜索框 0、下拉 0、`[data-copy-citation]=0`、`[data-jump-evidence]=0`、`.ev-actions=0`；证据卡子视图 5 张卡中仅 2 张有 1 个 `data-jump-claim` 按钮（`被 2 条主张引用`），其余 3 张无操作行；无法搜索/按类别/相关度筛选、无法从主张跳到对应证据卡、无法复制纯文本引用、无「关联主张」行。对照 T-90：离线需同名同语言补齐（保留离线子页签与 D-02 计数模型） | `src/ui/app.js:1749-1780`（`evidenceFullHTML` 仅 refLine/tech，无 `.ev-actions`/复制）、`src/ui/app.js:1908-1942`（`evidencePanelHTML` 无工具栏/筛选/计数）、`src/ui/app.js:1795-1884`（主张详情无「查看证据」按钮）；实测 `evidenceGateCards`: cards 5、copy 0、jumpClaim 2、`evActions=0`、tools `{searchInputs:0,selects:0,evTools:false,filterCount:null}`；截图 `offline-t93-09-gate-evidence-*.png`、`offline-t93-09b-gate-evidence-cards-*.png` | §4.5、AC-24/25/26/28/29 |
| H-05 | **P2** | 默认页签未统一为 `evidence`（W-10 的离线侧仍未按 T-93 口径）：首屏/重置后工作台选中 `artifacts`（实测 `initial defaultTab=artifacts`、`afterReset selected=artifacts`）；关闭重开保留页签当前已正确（视觉切换后重开选中 `evidence`）；页签键盘 `→/←/Home/End` 与回绕、焦点随选中、`#wbPanel aria-labelledby` 同步均通过实测 | `src/ui/app.js:183`（`wbTab:'artifacts'`）、`2645,2697,3470`（重置/返回设为 `artifacts`）；实测 `afterResetDefaults.selectedTab=artifacts`；`offline-t93-02-idle-wb-*.png` | §4.2、AC-12 |
| H-06 | **P2** | 抽屉宽度两端不一致（W-13）：768 实测 `370px`（目标 `min(360px,92vw)=360px`）；320 实测 `294.4px`（一致）；`position:fixed`、遮罩、Esc/遮罩关闭、打开焦点 `#btnWbClose` 已符合 | `src/ui/styles.css:928-932`（`width:min(92vw,370px)`）；实测 768 `wb.rect.width=370`、320 `294.4`；截图 `offline-t93-07-gate-wb-768x1024.png` | §4.3.4、AC-15 |
| H-07 | **P2** | 空态文案未统一（W-11）：证据空仍为 `证据卡与主张尚未生成。运行后先在阶段 02 产出证据卡，阶段 05 产出带引用主张。`；轨迹空仍为 `尚未运行：点击「运行」后，运行记录事件会按 seq 从 1 连续追加记录。`；目标为 T-91 §4.4.1 的统一标题+说明（证据 `尚无证据卡`、轨迹 `尚无运行事件`）；闸门空与产物 7 行占位按 T-91 保留 | `src/ui/app.js:1911-1912,2027-2028`；实测 `evidenceIdle.emptyBlocks`、`traceIdle.empty`；截图 `offline-t93-03-idle-evidence-empty-*.png`、`offline-t93-04-idle-trace-empty-*.png` | §4.6.1、AC-33 |
| H-08 | **P2** | 宽度过渡期采样滞后（W-16）：1440 `End` 后立即读取 `aria-valuenow=560` 但渲染宽 `555.7`、center `640.3`；260ms 后才稳定 `560/636`；1024 同样存在 `359 → 360` 采样差；拖动时已有 `resizing` 类但键盘/双击/复位未禁用过渡 | `src/ui/styles.css:61`（`transition:grid-template-columns 120ms ease`）；`src/ui/app.js:2161-2214`；实测 `resizerTest.endImmediate` vs `endSettled`；截图 `offline-t93-08-gate-wb-resized-1440x900.png` | §4.1.3、AC-02/AC-09 |
| H-09 | **P2** | 回放记录口径与过期结果不一致：① 闸门态产物页签显示 `回放未检查`，但摘要仍用页签计数兜底显示 `对比产物 12 · 事件 58`（无档案回放记录时不应拿当前数量冒充对比字段）；② 闸门态点击回放得到 `8 个产物 / 41 条 SessionEvent`，完成定稿后该结果行仍保留为 `回放一致：8 个产物…41 条…`，而同一回放块显示 `对比产物 12 · 事件 58`（再次点击后变为档案记录的 `11 / 54`），同一卡片出现多套未标注口径的数字 | `src/ui/harness.js:854-932`（`t92InjectReplayBox` 用 `rp.artifacts/rp.events` 兜底、保存 `t92.replayResultText` 未按运行签名失效）、`src/ui/harness.js:759-778`（`t92ParseDossierReplay` 解析定稿前回放字段）；实测 `artifactsGate.replayBox`、`artifactsDone.replayBox`、`artifactsReplayBox.replayBox`；截图 `offline-t93-10-gate-artifacts-*.png`、`offline-t93-16-artifacts-done-*.png`、`offline-t93-19-artifacts-replaybox-*.png` | §4.5.6、AC-31 |
| H-10 | **P2** | 320 触控目标不足：`#btnWbClose` 28×28、导出弹窗关闭按钮 `#btnCloseModal` 28×28、`#btnWbToggle` 高 29.2px、页签高 39.2px（略低于 40）；导出弹窗底部 4 按钮与清单按钮在 320 为 40px、预览开关 40px 已符合；1440/1024/768 清单内「复制哈希 / 下载」按钮高 **30px**（低于 32px 桌面最小目标） | `src/ui/styles.css:580`（`.wb-close` 28px）、`src/ui/harness.css:1440`（`.m-actions .btn min-height:30px`）；实测 `touch` 与 `exportModal.manifestButtons`；截图 `offline-t93-07-gate-wb-320x640.png`、`offline-t93-14-export-modal-320x640.png` | §4.6.4、AC-14/AC-38 |
| H-11 | **P2** | 缺省实现边界风险：离线 Harness 与 legacy 共用 `src/ui/app.js`、`styles.css`、`template.html`，任何共享改动都会改变 `release/study-agent.html` 的字节与 sha256（当前 `39c4d3fc…13ba`，多个 legacy 红队测试写死该值）。本任务要求 legacy 不变，故 T-93 变更必须落在 Harness 专属层（`harness.js`/`harness.css`/`harness-template.html` 或仅由 `build_harness.mjs` 引入的新文件） | `scripts/build.mjs:1-6` 与 `scripts/build_harness.mjs:1-10` 均从 `src/ui` 构建；`tests/redteam/t22a-screenreader-semantics-selftest.mjs:24-25`、`tests/redteam/g1-ui-chrome.redteam.mjs:36`、`scripts/release_smoke.mjs:17` 只读 legacy 并校验固定 sha；实测两构建 sha 一致于当前 release | §5、AC-40 |

**现状已符合 / 本波保留（不可回归）**：

- 页签键盘（离线）：`→`/`←`/`Home`/`End` 自动激活、`#wbPanel aria-labelledby` 同步、关闭态全部页签 `tabindex=-1`（initial tabs 全 `-1`，打开后选中项 `0`）；`Home→wbtab-artifacts`、`End→wbtab-trace`。
- 关闭重开保留页签：切到「证据与主张」关闭再开后仍为 `evidence`；移动抽屉/遮罩关闭焦点回 `#btnWbToggle`，`#center` 无残留 inert，`#scrim` 隐藏。
- 等待闸门徽标：`#wbBadge` 显示 `3`；`#btnWbToggle aria-label="工作台，3 项待处理"`；空态/可定稿时徽标隐藏、`aria-label` 移除（名称取可见文本「工作台」）；副标题 `产物与依据` / `审稿阻断待处理` / `待定稿与导出` / `档案已生成` 与 T-91 映射一致。
- 1440 调宽基础：手柄 8×900、`role=separator`、`aria-valuemin=300`、`aria-valuemax=560`、`aria-valuenow=348`、`aria-valuetext="348 像素"`、`ArrowLeft→332`、`Shift+ArrowRight→380`、`Home→300`、`Enter→348`、焦点保持在 `#wbResizer`、storage 0（仅 `End` 有效最大与过渡采样待修，见 H-08/§4.1）。
- 导出弹窗（T-92 离线增强已落地）：范围摘要、3 文件字节/字符/时间/完整 64 位 SHA-256、`复制哈希`、`下载 <name>`、`预览`↔`收起预览`、预览 `textContent` 纯文本且 `children.length=0`、弹窗背景 `inert + aria-hidden`、焦点在 `#btnCloseModal`、320 弹窗 304×624 内、Toast 与 footer 交叠 0。
- 产物详情真实引用可点击（T-92）：研究档案详情的 `art-*` 与 `ev-*` 已渲染为按钮；点击 `ev-004` 切到证据卡子视图、滚动/聚焦并高亮（`harness-ref-highlight`）、播报 `已定位到证据卡 ev-004`，storage 0。
- 轨迹页回放结果：T-92 增强后结果容器已有 `role=status`、`aria-live=polite`、`aria-atomic=true`；回放前后 `statusChip`、`progressText`、事件数不变。
- `prefers-reduced-motion: reduce`：1440 实测 `#app`、`.wb-resizer-line`、`.wb-resizer-grip i`、`#workbench`、`#scrim`、`#toast`、`.modal-backdrop` 的 `transition-duration=0s`、`transition-property=none`、`animation-name=none`。

---

## 3. 常量、断点、状态与决策（实现前先对齐）

### 3.1 常量

| 常量 | 值 | 说明 |
|---|---|---|
| `WB_WIDTH_DEFAULT` | `348` | 默认宽度；双击 / `Enter` / `Space` 复位；首次加载、重置、新运行值 |
| `WB_WIDTH_MIN` | `300` | 最小逻辑/渲染宽度 |
| `WB_WIDTH_MAX` | `560` | 逻辑最大宽度上限 |
| `MIN_CENTER` | `420` | 内嵌桌面（≥1200）中间列保底宽度 |
| 有效最大宽度 | `min(560, innerWidth - 244 - 420)` | 仅内嵌桌面 ≥1200 生效：1440→560、1280→560、1200→**536**；`<1200` 不提供调宽 |
| 键盘步长 | `16`（`Shift`：`48`） | `ArrowLeft` 减、`ArrowRight` 增；`Home`→300；`End`→**有效最大**；`Enter`/`Space`→348 |
| 覆盖式/抽屉宽度 | `min(360px, 92vw)` | 1024–1199 覆盖式：360；768 抽屉：360；320 抽屉：294.4 |
| 视口模式 | 内嵌 `≥1200` / 覆盖式 `1024–1199` / 抽屉 `≤1023` | 侧栏：≥1024 为桌面侧栏；≤1023 为侧栏抽屉（不变） |
| 闸门列阈值（基准：`.center` 容器宽度；视口 ≤1023 恒单列） | `≥940` 三列 / `736–939` 两列且决定整行置顶 / `<736` 单列 | 736 与 `<736`（即 `≤735`）与 T-91 对齐 |
| 触控最小目标 | ≤420px：≥40×40 或最小高 40px，间距 ≥8px；桌面/平板新区控件最小高 32px | 不改变既有图标视觉尺寸时可扩命中区（透明 padding 不遮挡邻项） |
| 过渡 | 宽度更新期间禁用网格列过渡；`prefers-reduced-motion: reduce` 全部 `none` | 抽屉滑入 200ms 可保留（reduced-motion 置 none） |

### 3.2 视口模式（离线目标，对齐 T-91 §3.2 与云端 W-03/W-07）

| 视口（CSS px） | 布局 | 调宽手柄 `#wbResizer` | 遮罩 / 背景隔离 | 打开焦点 | Esc | Tab 陷阱 |
|---|---|---|---|---|---|---|
| ≥1200 | 内嵌三栏 `244 + minmax(0,1fr) + var(--wb-width)` | **有**（仅打开且内嵌：`display:block`、`tabindex=0`） | 无遮罩；`#center`/`#sidebar` 不设 inert | 不抢焦点（保留触发元素/当前焦点） | 不关闭（防止误触） | 不启用（可 Tab 离开工作台） |
| 1024–1199 | **覆盖式**：`.app` 保持 `244 + minmax(0,1fr)`；`#workbench` `position:fixed; right:0; top:0; bottom:0; width:min(360px,92vw); z-index` 高于主区；不占栅格、不挤压 `#center`（1024 时 780） | **无**（`display:none`、`tabindex=-1`、不在可访问树/不可聚焦） | `#scrim.show`；`#center` + `#sidebar` `inert` + `aria-hidden="true"`；`#workbench` 移除 inert/aria-hidden | `#btnWbClose`（交叉跳转定位目标时按其规格覆盖） | 关闭并回焦（同抽屉） | 启用，焦点循环留在 `#workbench` |
| ≤1023 | 抽屉：`#workbench` `position:fixed; right:0; width:min(360px,92vw)`；保留现有移动端布局（含 C-02 320 紧凑规则） | **无** | 同上（`#sidebar` 关闭态保持 inert；打开时 `#center` 也 inert） | `#btnWbClose` | 关闭并回焦 | 启用 |

> 覆盖式语义按 T-91：1024–1199 视觉不挤压中心，但焦点/遮罩/隔离/关闭模型与抽屉一致；内存中的 `wbWidth` 保留但不作用于覆盖态，回到 ≥1200 且工作台仍打开时应用并钳制。

### 3.3 内存状态（全部只内存；不写 storage / URL / history / Cookie / IndexedDB）

```js
// 现有状态沿用（离线 view 闭包，或等价的 harness 层状态）
view.wbOpen / view.mobileWbOpen / view.mobileAgentsOpen   // 开合状态
view.wbWidth            // 300–有效最大；仅内存；覆盖式/抽屉不修改
view.wbTab              // 'artifacts' | 'evidence' | 'gate' | 'trace'；默认 'evidence'（D-01）
view.evidenceView       // 'claims' | 'evidences'
view.selectedClaim / view.selectedEvidence / view.selectedArtifact
view.mobileWbReturnFocus / view.wbReturnFocus // 关闭回焦 opener；null → 回退 #btnWbToggle
// T-93 新增（仅内存）
view.evidenceQuery      // ''（trim 后匹配）
view.evidenceCategory   // 'all' | 'real_public' | 'demo_corpus' | 'synthetic' | 'model_generated' | 'user_provided'
view.evidenceRelevance  // 'all' | 'high' | 'medium' | 'background' | 'weak'
view.crosslink          // { kind:'evidence'|'claim', ids:[...], primaryId, origin:{kind,id,trigger} } | null
view.copyTimers         // {}；重渲染/重置清理
view.replayResult       // { runSig, consistent, differences[], artifactCount, eventCount, engineVersion } | null；runSig 变化即失效
```

- 刷新/重开页面：`wbWidth=348`、`wbTab='evidence'`、筛选清空、`replayResult=null`；不读取系统宽度偏好。
- 关闭再打开（同一运行、同一视口模式）：保留 `wbTab`、`wbWidth`（仅内嵌）、筛选、`crosslink`（若目标仍在）。
- 新运行 / 重置演示：`wbWidth=348`、`wbTab='evidence'`、清空筛选/选择/`crosslink`/`replayResult`/复制计时器/回放结果；关闭工作台（现有 `resetDemo` 行为保留）。
- 视口模式切换（≥1200 ↔ 1024–1199 ↔ ≤1023）：不重置 `wbTab`/`wbWidth`；若进入覆盖式/抽屉，不应用/不修改 `wbWidth`；回到内嵌且打开时应用并钳制（并同步 ARIA）。

### 3.4 本规格明确决策（D-01～D-07）

| ID | 决策 | 理由 / 影响 |
|---|---|---|
| D-01 | 离线默认页签由 T-91 的 `artifacts` 统一为 **`evidence`**：首次加载、新运行、重置演示后的默认/回落页签均为 `evidence` | 本任务卡明确要求；实现前需按契约升级补失败测试并更新 harness 自检/红队说明；`Home` 仍回页签序列首项 `artifacts`，`End` 为 `trace` |
| D-02 | 保留离线页签计数模型（T-91 已接受差异）：`产物 已生成/7`、`证据与主张` = 有草稿时主张数否则证据卡数、`审稿闸门` = 审稿后 open blocker 数、`运行轨迹` = 事件数；筛选不改变页签计数 | 不改现有计数语义与测试断言；`#evFilterCount` 单独显示 `显示 X / N 张`（N=证据卡总数 5） |
| D-03 | 证据类别下拉选项沿用离线现有分类词：`全部类别 / 真实公开数据/文献 / 演示语料 / 合成反例 / 模型生成内容 / 用户材料`（值与 `CATEGORY_LABELS` 一致）；相关度与动作/按钮/aria/状态文案与 T-90 逐字一致 | 不重命名离线数据类别与既有标签；请求各控件名称、ARIA、空态、按钮文案与 T-90 同名同语言 |
| D-04 | 离线「证据卡 → 关联主张」跳转停留在工作台内：切到「证据与主张 · 主张」子视图并选中/滚动/聚焦该主张；不关闭抽屉，也不跳主区闸门列表（云端 T-90 的移动端先关抽屉行为不照搬到离线） | 离线主张列表位于工作台子视图；保持既有 `selectClaim()`/现有红队断言；按钮文案仍为 `关联主张 <claimId>` |
| D-05 | 回放区分两个口径并显式标注：① 运行记录（定稿前，来自档案 `verificationSummary.replay`，夹具 `11 / 54`）；② 只读回放结果（点击「回放本次运行」的当前运行全量口径，夹具闸门态 `8 / 41`、完成态 `12 / 58`）。手动结果随运行签名失效，不把旧数字展示在新运行状态下 | 消除 H-09 的未标注多口径；不改 runtime/导出格式与固定哈希 |
| D-06 | 离线第三个导出文件保持 `trace.jsonl`（云端为 `cloud-supplement.json`），导出内容/序列化/哈希与下载字节不变 | 沿用 T-92 §3.1 已接受差异；不因 T-93 改变导出文件集合 |
| D-07 | T-93 实现只落在 Harness 专属层（`src/ui/harness.js`、`src/ui/harness.css`、`src/ui/harness-template.html` 或仅由 `scripts/build_harness.mjs` 引入的 Harness 专属模块/样式）；共享 `src/ui/app.js`、`styles.css`、`template.html` 保持不改，确保 `release/study-agent.html` 逐字节不变 | 满足任务「不改 legacy `release/study-agent.html`」；T-92 已建立 harness.js 捕获/MutationObserver 增强模式；若确需共享改动，必须先经任务卡/红队/负责人批准并保持 legacy 构建逐字节不变 |

---

## 4. 交互规格

### 4.1 离线工作台调宽（300–560 / 默认 348 / 1024–1199 覆盖式）

#### 4.1.1 DOM、语义与顺序

- `#wbResizer` 保持在 `#workbench` 内、`.wb-head` 之前（现有 `harness-template.html:106-108`），属性：
  - `role="separator"`、`aria-orientation="vertical"`、`aria-label="调整工作台宽度"`、`aria-controls="workbench"`、`aria-valuemin="300"`、`aria-valuemax="<当前有效最大>"`、`aria-valuenow="<渲染宽度取整>"`、`aria-valuetext="<N> 像素"`、`tabindex="0"`（仅内嵌桌面打开时）。
- Tab 顺序（内嵌打开）：`#btnWbToggle` → …顶栏/主区… → `#wbResizer` → `#btnWbClose` → 选中页签 → `#wbPanel` 内控件；打开内嵌工作台不抢焦点（保持触发元素/当前输入；实测 1440 `focus=BODY` 是可接受的“无强焦点”）。
- 覆盖式/抽屉/关闭态：`#wbResizer` `display:none` 且 `tabindex="-1"`（或 `hidden`），不可 Tab、不在可访问树；关闭态 `#workbench` `inert` + `aria-hidden="true"` 且内部可聚焦元素全部 `tabindex="-1"`（现有关闭态行为保留）。
- `aria-valuemax` 必须随视口有效最大更新（1440→560、1200→536）；`aria-valuenow` 必须等于渲染宽度（`#workbench` `getBoundingClientRect().width` 误差 ≤2px）；`aria-valuetext` 与 `aria-valuenow` 一致。禁止出现「ARIA 报 560/380、实际渲染 360」的分叉。

#### 4.1.2 视觉与命中区（沿用 T-91 §4.1.2 与现有 Harness 语汇）

- 命中区 8px 宽、全高（`left:-4px; top:0; bottom:0; width:8px`），`cursor:col-resize`、`touch-action:none`，`z-index` 高于面板与滚动条。
- 分隔线 1px 默认细弱色，hover / 拖动 / `:focus-visible` 时 2px 实色 `#18181B`；3 根 2×10px 抓手间距 4px，默认 `#5F5F6A`，hover/拖动/聚焦 `#18181B`；无渐变无光晕。
- 聚焦轮廓 `:focus-visible`：`outline:2px solid #18181B; outline-offset:2px; border-radius:4px`（不依赖颜色）。
- 拖动反馈：`.wb-resizer.dragging`、`#app.resizing`、`body.wb-resizing`（`cursor:col-resize; user-select:none`）；结束时全部移除。
- `prefers-reduced-motion: reduce`：线条/抓手/网格列过渡全部 `none`（现状已满足，保持）。

#### 4.1.3 宽度、钳制与键盘/指针（对齐 T-91 W-03/W-16）

- 初始 `348`；宽高只在 `[300, 有效最大]` 取值，有效最大 `min(560, innerWidth - 244 - 420)`。
- 触发钳制：指针移动、键盘步进、窗口 resize、从覆盖式/抽屉切回内嵌。钳制结果必须同时写入状态/渲染/ARIA；`End` 取有效最大而不是固定 560（1200 视口为 536）。
- 指针：仅主键/主触点开始；`setPointerCapture`；`Width = clamp(startWidth - (clientX - startX))`（向左拖变宽）；`pointerup`/`pointercancel`/`lostpointercapture` 结束；拖动不触发卡片交互/页签切换。
- 键盘（仅手柄聚焦且内嵌桌面生效）：`ArrowLeft -16`、`ArrowRight +16`、`+Shift 48`、`Home→300`、`End→有效最大`、`Enter/Space→348`；全部 `preventDefault()`；焦点保持 `#wbResizer`；不滚动页面；不重渲染卡片、不清除 `crosslink`/筛选/页签/面板滚动位置。
- 双击手柄复位 `348`（覆盖式/抽屉下不可发生）。
- 仅内存：同页关闭再开保留宽度；重置演示/新运行/刷新页面 → 348；覆盖式不改变内存宽度；回到 ≥1200 应用并钳制。
- **过渡（W-16 / H-08）**：宽度更新期间必须禁用网格列过渡，保证按键/拖动/双击/复位后立即可读到与 `aria-valuenow` 一致的渲染宽度（误差 ≤2px）：
  - 指针拖动继续使用 `#app.resizing`；
  - 键盘步进、双击复位、重置：在更新 `--wb-width` 前加 `#app.resizing`，在当前同步更新完成后的至少一帧（或 160ms 内）移除；或直接移除网格列过渡——二选一，但验收以「操作后立即读取即一致」为准，不允许 555.7→560 的滞后读数。

#### 4.1.4 1024–1199 覆盖式（W-03 / 对齐云端 W-03/W-07）

- 目标：与云端 1024–1199 一致的**覆盖式 360px、不挤压主区**，替换当前离线 1024–1199 内嵌三栏：
  - `.app` 在 1024–1199 栅格保持 `244px minmax(0,1fr)`（`#center` 1024 时宽 780，不因工作台打开而变 432）；
  - `#workbench` `position:fixed; right:0; top:0; bottom:0; width:min(360px,92vw); z-index` 高于主区；关闭态完全隐藏（不可见/不可聚焦/无残留占位，且不产生 `docOverflow`）；
  - `#wbResizer` `display:none`，不占 Tab、不可聚焦；
  - 打开：`#scrim.show`、`#center` 与 `#sidebar` `inert` + `aria-hidden="true"`、`#workbench` 移除 inert/aria-hidden、`#btnWbToggle aria-expanded="true"`、焦点落 `#btnWbClose`（交叉跳转等指定焦点路径除外）、Tab/Shift+Tab 在 `#workbench` 内循环；
  - 关闭（`#btnWbClose` / `Esc` / 点击 `#scrim`）：移除隔离/遮罩、`aria-expanded="false"`、回焦 opener（见 §4.2.4）、不改变页签与内存宽度；
  - 顶栏不溢出（`topbar.scrollWidth-clientWidth<=0`）、标题可见（`#taskTitle` 宽度 >0）、`docOverflow==0`；
  - 闸门在 1024 覆盖式打开时按 §4.4 的 `center=780` 走两列「决定整行在上」。
- 覆盖式与内嵌/抽屉切换（`resize` 事件）：不丢页签/焦点兜底；若焦点因 `display`/`fixed` 变化落到 `document.body`，回焦 `#btnWbClose`（打开时）或 `#btnWbToggle`（关闭时）；回到内嵌且仍打开时重新应用 `wbWidth` 与有效最大钳制。

#### 4.1.5 ≤1023 抽屉保留与统一

- 抽屉宽统一为 `min(360px,92vw)`（768→360、320→294.4；W-13）。
- 保留现有移动端布局与 320 紧凑规则（C-02 不回归）；本轮只补「宽度 360、`#center inert + aria-hidden`、`#sidebar aria-hidden`、焦点陷阱/Esc/遮罩/回焦统一、页签/空态/触控」，不重排其它移动组件。
- 320 实测现状：`#main` 在等待闸门可见（`gateClosed.mainVisibleH` >0，viewport 640）、`docOverflow=0`、闸门单列 262；实现后保持 `#main` 可见高度不显著变差（AC 以 `>0` 且 `docOverflow<=0` 断言，不写未经测量的绝对高度承诺）。

---

### 4.2 页签键盘、默认页签、关闭/重开与回焦（对齐 T-91 §4.2 / W-08 / W-10 / W-15）

#### 4.2.1 页签集合与默认值

| 项 | 规格 |
|---|---|
| 顺序（从左到右 / 键盘） | `1→4`：`产物 <x/7>`（`wbtab-artifacts` / `data-wb-tab="artifacts"`）、`证据与主张 <N>`（`wbtab-evidence` / `evidence`）、`审稿闸门 <N>`（`wbtab-gate` / `gate`）、`运行轨迹 <N>`（`wbtab-trace` / `trace`） |
| 默认页签（D-01） | **`evidence`**：首次加载、新运行（`beginRun`/`resetRunUiState`/非运行路由回入口）、`resetDemo` 后 `wbTab='evidence'`；`Home` 仍为序列首项 `artifacts`，`End` 为 `trace` |
| 运行上下文自动切换（非默认） | 进入人工闸门（`enterBlocked`）仍把当前页签设为 `gate`；导出完成自动打开 `artifacts`；`data-goto-artifact` / `selectClaim` / 交叉跳转 / 回放定位按入口切到指定页签。这些是“入口/上下文指定”，不得改变「重置/新运行默认值 = evidence」的规则 |
| 关闭再开 | 同一运行内通过 `工作台` 按钮重新打开 → **保留关闭前的当前页签**（含筛选/选中）；不强制跳默认 |
| 刷新/重开页面 | 回到默认 `evidence`、宽度 348、筛选清空、回放结果为空（内存态） |

#### 4.2.2 语义

- `#wbTabs`：`role="tablist"` + `aria-label="工作台视图"`；
- 每个页签 `<button type="button" class="wb-tab" role="tab" id="wbtab-<id>" aria-selected="true|false" aria-controls="wbPanel" tabindex="0|-1" data-wb-tab="<id>">`；
- `#wbPanel`：`role="tabpanel"`，`aria-labelledby` 始终等于当前选中页签 `id`；同一时刻仅一个 `aria-selected="true"`、一个 `tabindex="0"`；
- 关闭态（工作台隐藏/抽屉关闭）：`#workbench` `inert` + `aria-hidden="true"`，内部所有可聚焦元素（含页签）`tabindex="-1"`；打开后恢复 roving（选中 0、其余 -1）。

#### 4.2.3 键盘模型（自动激活，现状已实现，保持）

| 按键（焦点在页签上） | 行为 |
|---|---|
| `ArrowRight` | 下一项；末项回绕首项 |
| `ArrowLeft` | 上一项；首项回绕末项 |
| `Home` | 首项 `artifacts` |
| `End` | 末项 `trace` |
| `Tab` / `Shift+Tab` | 离开 tablist（进面板/上一控件），不在页签间移动 |

- 每次按键 `preventDefault()`；立即切换 `wbTab`；选中项 `aria-selected=true`+`tabindex=0`，其余 `false`+`-1`；焦点移到新选中页签（离线每次重建按钮，必须在重建后聚焦新节点）；`#wbPanel aria-labelledby` 同步；`#wbPanel.scrollTop=0`；计数不变；`#stream`/`#main` 滚动位置不变；不触发运行/请求。
- 点击页签与键盘结果一致；点击后焦点在页签上。

#### 4.2.4 关闭 / 重开与回焦矩阵（W-08）

- 打开时记录 opener（`wbReturnFocus`）：
  1. 显式传入触发元素优先（`data-goto-artifact`、`selectClaim`、`data-jump-claim`、交叉跳转、导出触发的）且仍在 DOM/可见；
  2. 否则取打开瞬间 `document.activeElement`（不在 `#workbench` 内、非 `body`、可见有效）；
  3. 否则 `#btnWbToggle`（工作台按钮自身打开时 opener 即它）。
- 关闭方式：`#btnWbClose`（全部模式）、`Esc`（仅覆盖式/抽屉）、点击 `#scrim`（仅覆盖式/抽屉）、重置/新运行（关闭但不回焦已移除节点，焦点兜底 `#btnRun` 或 `#btnWbToggle`）。
- 回焦解析顺序（三种关闭路径一致）：
  1. opener 仍在 DOM、可见、未 `inert`、不在当前隐藏抽屉内 → 聚焦 opener；
  2. 否则若 `crosslink.origin.trigger` 仍有效 → 聚焦来源触发按钮；
  3. 否则聚焦 `#btnWbToggle`；
  4. 关闭后焦点不得落 `document.body`；用后清空 `wbReturnFocus`。
- 关闭后状态：`#workbench` `inert` + `aria-hidden="true"`、页签全部 `tabindex=-1`；`#center`/`#sidebar` 移除 inert 与 aria-hidden；`#scrim` 隐藏；`#btnWbToggle aria-expanded="false"`、`.active` 移除；`#wbResizer` 隐藏。
- 内嵌桌面（≥1200）`Esc` 不关闭工作台；覆盖式（1024–1199）与抽屉（≤1023）`Esc` 关闭。
- 打开焦点：内嵌不抢焦点；覆盖式/抽屉普通打开聚焦 `#btnWbClose`；交叉跳转/定位按 §4.5 落目标（卡片/主张），Tab 陷阱仍生效。

**回焦矩阵（验收采样）**

| 打开来源 | 关闭路径 | 期望焦点 | 备注 |
|---|---|---|---|
| `#btnWbToggle` | `#btnWbClose` / `Esc` / 遮罩 | `#btnWbToggle` | 当前 3 路径实测一致（768/320；1440 按钮关闭） |
| 中心区 `[data-goto-artifact]` / 产物跳转 | 同上 | 原触发按钮（若可见）否则 `#btnWbToggle` | 内嵌关闭不能总硬编码 toggle（修 W-08 离线侧） |
| 证据卡 `data-jump-claim` / `selectClaim` | 同上 | 原触发按钮（工作台保持打开的场景不涉及关闭）；关闭后回触发项或 toggle | 目标聚焦发生在开关闭前 |
| 交叉跳转（主张/审稿/决定→证据） | 桌面关闭按钮 / 覆盖/抽屉 `Esc`/遮罩 | 来源触发按钮（`crosslink.origin.trigger`）否则 toggle | 同 T-90 |
| 导出完成自动打开产物 | 关闭按钮/Esc/遮罩 | 触发导出按钮（若仍在）否则 toggle | 不因导出弹窗关闭链丢失焦点 |
| 新运行/重置演示 | 自动关闭 | 不聚焦已移除节点；焦点落 `#btnRun`（或 `#btnWbToggle`） | 不做回焦动画 |

---

### 4.3 抽屉/覆盖式隔离、Tab 陷阱、Esc/遮罩与 360 宽（W-05 / W-13）

#### 4.3.1 打开/关闭状态

| 状态 | `#center` | `#sidebar` | `#workbench` | `#scrim` | `#btnWbToggle` |
|---|---|---|---|---|---|
| 关闭（覆盖式/抽屉） | 无 `inert`、无 `aria-hidden` | ≤1023 抽屉关闭态保持 `inert`；≥1024 桌面侧栏正常可聚焦 | `inert` + `aria-hidden="true"`，内部可聚焦元素 `tabindex=-1` | 隐藏 | `aria-expanded="false"` |
| 打开（覆盖式/抽屉） | **`inert` + `aria-hidden="true"`** | **`inert` + `aria-hidden="true"`**（≤1023 打开时保持；1024–1199 侧栏在覆盖层下同样隔离） | 移除 `inert`/`aria-hidden`；roving 页签恢复 | `.show` | `aria-expanded="true"` |
| 关闭（内嵌 ≥1200） | 无隔离 | 无隔离 | `inert` + `aria-hidden="true"`，内部 `tabindex=-1` | 隐藏 | `aria-expanded="false"` |
| 打开（内嵌 ≥1200） | 无隔离 | 无隔离 | 移除 `inert`/`aria-hidden`；手柄 `tabindex=0` | 隐藏 | `aria-expanded="true"` |

- 顺序：设置背景 `inert` 前先把焦点移入 `#workbench`（`#btnWbClose` 或指定目标），避免把焦点留在即将 inert 的子树中；关闭时先移除背景隔离再回焦。
- 关闭后不得残留 `inert`/`aria-hidden` 在 `#center`/`#sidebar`；打开后不得残留 `aria-hidden="true"` 在 `#workbench`。

#### 4.3.2 Tab 陷阱

- 仅覆盖式（1024–1199）与抽屉（≤1023）且工作台打开时启用；内嵌桌面不启用。
- 候选集：`#workbench` 内可见且可聚焦的原生控件（排除 `hidden`、`disabled`、`tabindex="-1"`、`display:none`、`visibility:hidden`、被 `[inert]` 包裹）；包含页签（仅选中项）、关闭按钮、搜索/筛选/重置、证据卡操作按钮、复制/回退 textarea、回放与定位按钮、产物行与详情按钮、滚动区域（`tabindex=0`）。
- `Tab` 从最后一个回第一个；`Shift+Tab` 从第一个回最后一个；焦点在 `tabindex="-1"` 的目标（卡片/主张）时 `Tab` 进入陷阱内首个可聚焦控件（`#btnWbClose`），`Shift+Tab` 回最后一个；焦点始终不逃出 `#workbench`。
- 关闭态工作台内元素不可 Tab 进入（`inert` + 全部 `tabindex="-1"`）。

#### 4.3.3 Esc 优先级（离线，由高到低）

1. Harness 命令面板打开 → 关闭面板（现有捕获阶段行为保持）；
2. 导出弹窗（含 T-92 导出失败弹窗）/ 新建/快速画像弹窗打开 → 关闭弹窗并回焦触发按钮；
3. 焦点在 `#evSearch` 且值非空 → `preventDefault()` + 停止冒泡，只清空搜索（不关闭抽屉/覆盖式，不把清空当关闭）；
4. 覆盖式/抽屉打开 → 关闭工作台并回焦（§4.2.4）；
5. 闸门内表单（`#gateForm`）打开 → 关闭表单（现有）；
6. 其余无动作；内嵌桌面工作台打开时 Esc 无动作（不关闭）。

#### 4.3.4 遮罩与宽度

- `#scrim` 点击仅关闭覆盖式/抽屉，不关闭内嵌；点击 `#workbench` 内部不关闭。`#scrim` 层级在 `#center` 之上、`#workbench` 之下；`#toast` 仍可见（沿用现有层级）。
- 宽度 `min(360px, 92vw)`：768→360、320→294.4、1024–1199→360；`docOverflow==0`；不改变 320 顶栏/阶段轨/Composer 现有紧凑规则。
- `#btnWbClose` / `#btnCloseModal` 在 ≤420 扩到 ≥40×40 触控目标（视觉图标可保持 16px，扩命中区；见 §4.6.4）。

---

### 4.4 闸门列阈值与顺序统一（W-06 / W-07，离线 + 云端同一规则）

#### 4.4.1 规则表（判定基准：`.center` 内容宽度；视口 ≤1023 恒单列）

| 条件 | 列数 | 视觉顺序（从上到下 / 从左到右） | DOM 顺序（固定） | 焦点/Tab 顺序（固定） |
|---|---|---|---|---|
| 视口 ≤1023 | **1 列** | 01 主张 → 02 审稿 → 03 决定 | claim → review → decision | claim → review → decision |
| 视口 ≥1024 且 `.center` ≥940px | **3 列** | 左→右 01 主张 / 02 审稿 / 03 决定 | claim → review → decision | claim → review → decision |
| 视口 ≥1024 且 736px ≤ `.center` < 940px | **2 列**（决定整行在上） | 第 1 行：**03 决定整行（跨两列）**；第 2 行：01 主张（左）/ 02 审稿（右） | claim → review → decision | claim → review → decision |
| 视口 ≥1024 且 `.center` <736px | **1 列** | 01 主张 → 02 审稿 → 03 决定 | claim → review → decision | claim → review → decision |

- 阈值兼容：940 沿用云端 `@container (max-width:940px)` 语义（`<940` 两列、`≥940` 三列）；736 与离线既有 `≤735` 单列对齐（`736` 两列、`≤735` 单列）。
- `.center` 是现有容器名（`harness.css:1007` `container-type:inline-size; container-name:center`）；阈值只按 `.center` 宽度判定，**不再**使用 `.stream-inner` 的 1000px 容器规则或视口 1024–1199 媒体查询强制两栏；`@media (min-width:1024px)` 仅用于排除 ≤1023 的移动布局。
- 不重排 DOM：移除/中和 `isGateMedium()` 对 `gateCardHTML` 的 DOM 重排（`src/ui/app.js:1388-1390`）；若保留共享 `app.js` 不变（D-07），Harness 层必须在渲染后把 `#gateBoard` 子节点归一为 `claim → review → decision`（且不影响焦点/滚动）或在 Harness 渲染管线里覆盖该分支；最终 DOM 顺序断言必须通过。
- 两列 CSS 显式定位（Harness 样式覆盖）：
  - `.gate-board{grid-template-columns:repeat(2,minmax(0,1fr))}`；
  - `.gate-col-decision{grid-column:1 / -1; grid-row:1}`；
  - `.gate-col-claim{grid-column:1; grid-row:2}`；
  - `.gate-col-review{grid-column:2; grid-row:2}`；
  - `.gate-col-k{display:none}`（两列时隐藏 01/02/03 kicker，避免决定置顶却显示 03 在最前造成编号误导）。
- 单列：`grid-template-columns:minmax(0,1fr)`；`grid-column:auto; grid-row:auto; order:0`（DOM 即顺序）；不隐藏任何列/卡片/按钮；折叠逻辑保持现有（≤1023 主张折叠；内嵌默认展开；交叉定位展开目标折叠，不覆盖）。两列/三列不强制折叠。
- 拖动/调整宽度或窗口 resize：容器查询实时重排，焦点留在 `#wbResizer`/原控件；不重载页面、不重排 DOM、不跳滚动；卡片内按钮不被裁切、无横向溢出。

#### 4.4.2 实测基线对照（实现后目标值来自同一走查）

| 视口/状态 | 现状实测 | 实现后目标 |
|---|---|---|
| 1440 关闭（center 1196） | 3 列 `345.3×3`；DOM claim/review/decision | 保持 3 列等宽，DOM/视觉 claim→review→decision |
| 1440 打开 348（center 848） | 2 列 `351 + 351`，决定整行 716 在**下**（y claim/review 435.9 → decision 1567.8） | 2 列：决定整行 y 在最上（跨两列），主张/审稿 y 在其下；DOM 仍 claim/review/decision；Tab 顺序 claim→review→decision |
| 1024 关闭（center 780） | 两列：决定 648 y=441.4 在上；claim/review 317 y=1547；DOM 为 `decision,claim,review` | 两列视觉相同，但 DOM 改为 `claim,review,decision`（视觉由 grid 定位实现） |
| 1024 覆盖式打开（center 仍 780） | 现状内嵌 center 432、单列 300、DOM `decision,claim,review` | 覆盖式不挤压：center 780 → 两列（决定 648 整行在上、claim/review 各约 317）；无手柄；遮罩/隔离 |
| 1440 打开 560（center 636） | 单列 504；视觉 claim→review→decision；`order:3` | 单列（<736）：视觉/DOM 均 claim→review→decision，无依赖 order 重排 |
| 1200 最大 536（center 420） | 单列 | 单列（<736），`center>=420`，无横向溢出 |
| 768 / 320（视口 ≤1023） | 单列 636 / 262；claim→review→decision | 保持单列；不因 center≥736 变两列（768 center=768 但视口 ≤1023） |

---

### 4.5 离线证据筛选 / 跳转 / 复制引用、产物详情、回放定位（与 T-90/T-92 同名同语言）

> 原则：离线保留「证据与主张」页签内的两个子视图（`主张 N` / `证据卡 N`），新增能力、属性、ARIA 与可见文案与云端 T-90/T-92 对齐；差异见 D-02/D-03/D-04/D-05。所有 DOM 用 `createElement`/`textContent` 或 `esc()`，不使用不可信 `innerHTML`；不联网、不写 storage、不调用模型。

#### 4.5.1 证据卡子视图：工具栏、筛选与计数（同名同结构）

- 顺序（证据卡子视图内）：子页签 → `#evTools` → `.wb-summary`（`N 张证据卡 · 类别统计…` + 技术 chip 保留）→ 卡片列表（保留 `class="ev-full" data-evidence-id="ev-xxx"`）。
- 工具栏只在证据卡总数 `N>0` 时显示；`N=0`（未运行/无证据集）不显示工具栏与无结果块，显示空态（§4.6.1）。
- DOM/属性（与 T-90 §4.4.1 对齐，ID 不冲突因为离线只有一个页面）：

```html
<div class="ev-tools" id="evTools" role="group" aria-label="证据搜索与筛选">
  <div class="ev-search-row">
    <input id="evSearch" type="search" aria-label="搜索证据卡" aria-controls="evCardList"
           placeholder="搜索标题、作者、年份、发表来源、DOI、URL、摘要、局限"
           autocomplete="off" spellcheck="false">
    <button type="button" class="btn sm" id="evSearchClear" aria-label="清空证据搜索" hidden>清空</button>
  </div>
  <div class="ev-filter-row">
    <label class="ev-filter" for="evFilterCategory">类别</label>
    <select id="evFilterCategory">
      <option value="all">全部类别</option>
      <option value="real_public">真实公开数据/文献</option>
      <option value="demo_corpus">演示语料</option>
      <option value="synthetic">合成反例</option>
      <option value="model_generated">模型生成内容</option>
      <option value="user_provided">用户材料</option>
    </select>
    <label class="ev-filter" for="evFilterRelevance">相关度</label>
    <select id="evFilterRelevance">
      <option value="all">全部相关度</option>
      <option value="high">高相关</option>
      <option value="medium">中相关</option>
      <option value="background">背景</option>
      <option value="weak">弱相关</option>
    </select>
    <button type="button" class="btn sm" id="evFilterReset" hidden>重置筛选</button>
    <span id="evFilterCount" class="meta" role="status" aria-live="polite" aria-atomic="true">显示 0 / 0 张</span>
  </div>
</div>
<div class="ev-card-list" id="evCardList" aria-label="证据卡列表">…</div>
```

- 匹配规则（对齐 T-90 §4.4.2，字段按离线卡片真实字段）：
  1. `q = value.trim().toLowerCase().replace(/\s+/g, ' ')`；空串不过滤；
  2. 搜索字段：`title`、`authors`、`year`、`source`、`doi`（离线无独立 `doi` 字段时，从 `source` 中真实存在的 `DOI:` 文本参与匹配，不造值）、`url`、`quote`、`limitations`；大小写不敏感子串；不做拼音/模糊/同义/语义/重排；
  3. 不搜索：`id`、`sourceHash`、`license*`、`retrievedAt`、`quoteType`、`checkedBy`、`checkedAt`、`category`/`relevance` 枚举值、占位符（`—`、`未提供…`、`未说明局限`）；字段值为 `—`/空/缺失时按空字符串处理；
  4. 类别/相关度过滤分别要求精确匹配；缺失字段只在「全部」出现；组合为 AND；结果顺序 = 快照原始顺序；
  5. 夹具验收样例：`Cortez` → 3 张（ev-001/002/003）；`DOI` → 3 张（ev-001/002/003）；`合成` → 2 张（ev-004/005）；`zzzz` → 0 张；类别 `demo_corpus` → 2 张；相关度 `high` → 2 张（ev-001/ev-003）；`weak` → 1 张（ev-004）；`Cortez`+`real_public`+`high` → ev-001/ev-003；`—` 不命中 ev-004/ev-005 的年份占位。
- 输入/清空/重置/无结果：与 T-90 §4.4.3 一致：
  - `input` 立即重绘卡片（不重建输入框本身，保持焦点/IME）；每次手动改动搜索或筛选清除 `crosslink` 高亮与 `#wbCrosslinkBack`；
  - `#evSearchClear` 只清空查询，保留下拉，焦点留 `#evSearch`；`#evFilterReset` 或空态 `[data-ev-reset]` 重置全部并聚焦 `#evSearch`，播报 `已重置筛选，显示 N / N 张`；
  - 无结果（N>0, X=0）渲染 `没有匹配的证据卡` / `试试更短的关键词，或重置类别/相关度筛选。` / `重置筛选` 按钮（`data-ev-reset`）；不隐藏工具栏、不清空输入；可见块不加 `role=status`（由 `#evFilterCount` 播报）；
  - 计数 `#evFilterCount` 文本始终 `显示 X / N 张`（X=当前卡数，N=证据卡总数 5）；页签计数 `证据与主张 12` 始终为总数据源数（D-02），不随筛选变化。
- 状态关系（同 T-90 §4.4.4）：切页签/关闭重开保留查询与筛选；交叉跳转（主张→证据）重置为默认；新运行/重置清空；刷新不保留（无 storage）。不写 storage/URL/history。

#### 4.5.2 证据卡操作行、关联主张与复制引用

- 每张证据卡 `.ev-full` 内、标题**之后**、`quote` 之前插入 `.ev-actions`（首屏可见、可换行，≤420 按钮最小高 40px）：
  1. 关联主张按钮（按 `claims` 原顺序，反向索引 `claims.filter(c => (c.evidenceIds||[]).includes(evId))`）：
     - 每命中一条：`<button type="button" class="btn sm ev-claim-link" data-jump-claim="<claimId>" data-evidence-id="<evId>" aria-label="关联主张 <claimId>：<主张文本前 20 字>">关联主张 <claimId></button>`；
     - 0 条引用：`<span class="ev-no-claim meta">未被主张引用</span>`（静态）；
     - 全部渲染不折叠；不按相似度猜关系。夹具：ev-004 → clm-001、clm-011；ev-005 → clm-002、clm-011；ev-001 → clm-003；ev-002 → clm-004；ev-003 → clm-005。
  2. 复制引用按钮：`<button type="button" class="btn sm ev-copy-btn" data-copy-citation="<evId>" aria-label="复制引用：<完整标题>" aria-describedby="ev-copy-hint-<safeId>">复制引用</button>` + `<span class="ev-copy-hint meta" id="ev-copy-hint-<safeId>"></span>`（hint 不加 `aria-live`，避免与 `#routeAnnounce` 重复）；
  3. 高亮时行首显示 `<span class="crosslink-flag" aria-hidden="true">已定位</span>`。
- 复制引用纯文本格式（对齐 T-90 §4.3.1，按离线字段适配）：
  - 规范化：`norm(v)=String(v==null?'':v).replace(/\s+/g,' ').trim()`；`trimDot` 去尾部 `.`/`。`；占位 `—`、空串、`未提供…` 视为缺失并省略；
  - 字段：
    ```
    authors = trimDot(norm(card.authors))
    year    = missing(card.year) ? '' : norm(card.year)
    title   = trimDot(norm(card.title)) || '未提供标题'
    source  = trimDot(norm(card.source))
    doi     = missing(card.doi) ? extract(/(?:DOI:|doi:)\s*([^\s；;，,）)]+)/ from card.source) : norm(card.doi)
    url     = safeHttpUrl(card.url)   // 仅 http/https；缺失/非法省略
    // source 已包含 DOI/URL 文本时不重复追加；source 缺失而 doi/url 存在时按 T-90 顺序追加
    head    = [authors, year ? '(' + year + ')' : ''].filter(Boolean).join(' ')
    body    = [title, source,
               (doi && !(source && source.includes(doi))) ? 'DOI: ' + doi : '',
               (url && !(source && source.includes(url))) ? 'URL: ' + url : ''].filter(Boolean).join('. ')
    citation = (head ? head + '. ' : '') + body + '.'
    ```
  - 单行纯文本；不含 `ev-…`、`sourceHash`、类别/相关度、来源标签、占位符；不调用模型、不补 DOI/URL、不写 Markdown/HTML；不是正式引用样式（不宣称 GB/T 等格式）；
  - 夹具逐字期望：
    - `ev-001`：`Paulo Cortez；UCI Machine Learning Repository (2008). UCI Student Performance 数据集：数学与葡萄牙语课程学生记录. UCI Machine Learning Repository — Student Performance（DOI: 10.24432/C5TG7T；https://archive.ics.uci.edu/dataset/320/student+performance）.`
    - `ev-004`：`演示语料（非真实作者）. 【演示语料·非真实文献】学习时间与数学成绩示例摘录（合成）. Study Agent 演示语料（合成；非公开文献、非真实研究）.`
    - 合成降级：作者/年份/来源缺失 → 只保留存在片段；标题缺失 → `未提供标题.`；`javascript:` URL → 省略 URL 段（单测覆盖，不改演示数据）。
- 复制行为（同 T-90 §4.3.2）：
  - 成功（`navigator.clipboard.writeText` resolve）：按钮 `已复制` + `data-copy-state="ok"`，约 1800ms 恢复 `复制引用`；hint `已复制引用（纯文本）`；`#routeAnnounce` 播报 `已复制引用：<标题前 24 字>`；焦点留在按钮；
  - 失败（无 clipboard / 非函数 / reject / 同步抛错）：按钮 `复制失败` + `data-copy-state="error"`，约 2400ms 恢复；hint `复制失败：无法写入剪贴板，请在下方手动复制。`；卡片内显示 `<div class="ev-copy-fallback"><label for="ev-copy-fallback-<safeId>">纯文本引用（手动复制）</label><textarea id="ev-copy-fallback-<safeId>" class="ev-copy-fallback-text" readonly rows="2"></textarea></div>`（value 为同 citation；focus/click 时 `select()`；成功后移除）；`#routeAnnounce` 播报 `复制失败：请手动复制引用文本`；不抛未捕获异常、不产生 console error；焦点留在按钮，Tab 下一步到 textarea；
  - 不使用 `execCommand`；不写 storage；不联网；重渲染/重置清理计时器且恢复前检查节点仍在 DOM。
- 高亮与重渲染：目标卡加 `.is-crosslink-target` + `.crosslink-flag`（`已定位`，`aria-hidden="true"`）；重渲染后若 `crosslink` 仍有效只重套高亮/返回条，不滚动、不抢焦点；目标消失则清空 `crosslink` 并隐藏返回条。

#### 4.5.3 主张 → 证据跳转与返回条

- 在主张子视图的「主张」详情卡（`.detail-card` 的「证据依据」区，`[data-section="evidence"]` 标题行或 `wb-claim` 选中项）为**真实引用**渲染按钮：
  - 当 `claim.evidenceIds` 至少命中 1 张真实证据卡：`<button type="button" class="link-btn cl-jump-ev" data-jump-evidence="<首个存在 evId>" data-jump-evidence-list="<逗号分隔的全部存在 evId>" data-claim-id="<claimId>" aria-label="查看证据：主张 <claimId>（<n> 张证据卡）">查看证据</button>`；多张显示 `查看证据（<n>）`，1 张显示 `查看证据`；
  - `evidenceIds` 为空/全部不存在：不渲染按钮；保持离线既有降级说明（`未挂接可引用证据卡。…` / `仅分析产物` 对应文本），不得把 `art-analysis-v1` 伪装成证据卡；
  - 夹具：6 条主张有证据（clm-001→ev-004、clm-002→ev-005、clm-003→ev-001、clm-004→ev-002、clm-005→ev-003 为 `查看证据`；clm-011→ev-004+ev-005 为 `查看证据（2）`）；clm-006…010、clm-012 无按钮。
- `jumpToEvidence(ids, origin)`：
  1. 过滤存在的证据卡；全部不存在 → `#routeAnnounce` + toast `未找到对应证据卡`，不改界面/焦点；部分缺失只处理存在项并在播报说明缺失数；
  2. 重置筛选（`evidenceQuery=''`、`evidenceCategory='all'`、`evidenceRelevance='all'`，同步输入框/下拉与 `#evFilterCount=显示 N / N 张`）；此前有非默认筛选时播报前缀 `已重置筛选；`；
  3. 切到 `wbTab='evidence'`、`evidenceView='evidences'`；覆盖式/抽屉保持打开（焦点目标卡，不强制聚焦 `#btnWbClose`）；
  4. 面板内滚动到首个命中卡（`panel.scrollTop = card.offsetTop - 12` 或 `scrollIntoView({block:'start', behavior:'auto'})` + `scroll-margin-top:12px`），不滚页面/主区；全部命中卡加 `.is-crosslink-target` + `.crosslink-flag`，其余清除；聚焦首个命中卡（`tabindex="-1"`，`focus({preventScroll:true})`）；
  5. 显示返回条 `#wbCrosslinkBack`（位于证据面板顶部、子页签之前；默认 `hidden`）：文本 `来自主张 <claimId>` + `<button type="button" data-crosslink-back aria-label="返回主张 <claimId>">返回主张</button>`；记录 `crosslink={kind:'evidence', ids:[...], primaryId, origin}`；
  6. 播报（`#routeAnnounce`，`role=status aria-live=polite aria-atomic=true`）：单张 `已定位证据卡：<标题前 24 字>；来自主张 <claimId>`；多张 `已定位证据卡：<首张标题前 24 字> 等 <n> 张；来自主张 <claimId>`；含重置前缀 `已重置筛选；`；
  7. 返回条点击 → 清除证据高亮/返回条、切回 `evidenceView='claims'`、选中并滚动/聚焦 `.wb-claim[data-claim="<claimId>"]`（加 `.is-crosslink-target` + `.crosslink-flag`）、播报 `已返回主张 <claimId>`；不改变筛选（已在跳转时重置）。
- 关闭工作台（按钮/Esc/遮罩）→ 清除证据高亮与 `#wbCrosslinkBack`；新运行/重置清空 `crosslink`、筛选、复制计时器。

#### 4.5.4 证据 → 主张（离线差异 D-04）

- 点击 `.ev-claim-link` → `jumpToClaim(claimId, origin)`：校验存在；切到 `wbTab='evidence'`、`evidenceView='claims'`，选中该主张并滚动/聚焦 `.wb-claim[data-claim="<claimId>"]`（加 `.is-crosslink-target` + `.crosslink-flag`，清除证据高亮与返回条），播出 `已定位主张 <claimId>（第 <i> / <N> 条）`；覆盖式/抽屉**保持打开**（D-04）；不伪造链接、不报错；目标缺失 → `#routeAnnounce` + toast `未找到对应主张 <claimId>`，不改界面。
- 保留既有 `data-jump-claim` 入口（闸门主区 `查看证据链`、产物详情 `clm-*`、回放定位 `查看主张` 等）走同一 `selectClaim/jumpToClaim` 语义并补播报与高亮；不重命名既有闸门三动作/`查看证据链` 文案。

#### 4.5.5 产物详情（延续 T-92，补齐高亮/语言一致）

- 产物页签保持 7 行顺序与状态（`简报/证据/研究设计/分析/草稿/审稿/档案`；未运行 `待生成`、ready 档案 `待定稿`、导出后 `已生成`）；空态提示保持 `任务尚未运行：产物会在各阶段完成后逐条出现，可点开查看产出 Agent、工具与引用。`（D-01/T-91）；不删除 7 行占位。
- 选中产物详情保持 `产出 Agent / 工具 / 输入引用 / 版本` 与档案预览（T-19A）不变；`输入引用` 按真实 ID 渲染可点击按钮（T-92 §4.4.3）：
  - `ev-*` 命中当前证据卡 → `data-goto-wb-evidence="<id>"`，切到证据页签证据卡子视图、重置筛选、滚动/高亮（`.is-crosslink-target` + `.crosslink-flag`；保留 `harness-ref-highlight` 作为兼容类或同步样式）、聚焦卡片并播报 `已定位到证据卡 <id>`（保留 T-92 文案与测试）；约 1.6s 后移除临时高亮；
  - `clm-*` 命中主张 → `data-jump-claim="<id>"`（走 §4.5.4）；
  - `art-*` 命中 7 类产物 → `data-artifact="<key>"`（切行/详情）；无法映射或不存在 → 纯文本，不加按钮/样式；
  - 不新增假链接/外链；不新增「跳转到导出文件」假入口。
- 夹具：dossier 输入的 5 个 `ev-*`（ev-004/ev-005/ev-001/ev-002/ev-003）均已成为 `data-goto-wb-evidence` 按钮，点击 ev-004 后 `evidenceView=evidences`、高亮 1 张、焦点 `.ev-full`、播报 `已定位到证据卡 ev-004`。

#### 4.5.6 回放记录、口径与定位（修复 H-09 / D-05）

- 产物页签顶部 `#wbReplayBox`（保留 T-92 结构与 `data-harness-locate`；可同时提供 `data-replay-locate` 别名，不删除旧属性以保既有测试）：
  - 标题 `回放记录（只读）`；状态徽标：运行记录状态（`回放一致/不一致/失败/未检查`，来自档案 `verificationSummary.replay`）与手动回放结果状态分别展示，不混用；
  - 摘要行（运行记录口径）：`运行 ID <runId> · 引擎 <engine> · 运行记录（定稿前）对比产物 <n|—> · 事件 <n|—>`；`n` 仅取 `verificationSummary.replay.comparedArtifacts/comparedEvents`（夹具 11 / 54）；档案未生成或无该字段时显示 `—`，**不得**用当前页签计数/事件数兜底冒充（修 H-09 ①）；
  - 说明行：`运行记录来自本次运行真值；回放只读重算，不修改当前运行状态、证据、主张、决定或产物。`；
  - 手动结果区：仅显示 `view.replayResult` 且其 `runSig` 等于当前运行签名时显示：小标题 `只读回放结果（当前运行全量）` + 结果行 `role="status" aria-live="polite" aria-atomic="true"`：
    - 一致：`回放一致：<artifactCount> 个产物的规范化 payload 与 hash 一致；<eventCount> 条 SessionEvent 序列一致（engine=<engineVersion>）。`（保留既有前缀与 T-92 断言）；
    - 不一致：`回放不一致：发现 <N> 处差异（<最多 8 条 path>）`；失败：`回放失败：<原因>`；
    - 过期：若运行签名已变化（新决定、定稿/导出生效、新运行/重置），清空 `view.replayResult`（或显示 `上次回放对应旧快照；当前运行已变化，请重新点击「回放本次运行」。` 并移除旧结果数字），不得展示与当前运行不匹配的 `8 / 41`；不得显示绿色一致状态；无假进度/百分比。
  - 操作行：`回放本次运行`（`data-replay="artifacts"`，无事件/运行中禁用）、`查看运行轨迹`、`查看证据`、`查看主张`（点击不改变运行状态）。
  - 运行签名 `runSig` 建议由 `statusChip` 文本、页签计数（artifacts/evidence/gate/trace）、`uiPhase`、已处理决定数/`decisions` 文本、导出是否已完成组成；只在同一签名内复用结果。
- 轨迹页签保留 `[data-replay]` 按钮与 `回放本次运行` 文案（T-92 既有断言）；结果行同样绑定 `view.replayResult.runSig`，并有 `role=status aria-live=polite aria-atomic=true`（T-92 已加，保持）；两处显示同一结果（同 runSig 时文本一致）。
- `runReplay()`：只读重算并写 `view.replayResult`（含 runSig）；不修改 runtime 快照、状态徽标、进度、事件数、决定、产物；不追加事件、不写 storage、不触发导出；重渲染后焦点回到触发按钮（`data-replay` 同上下文；T-92 已实现，保持）；失败不抛未捕获异常。
- 定位行为（`data-harness-locate`，可加 `data-replay-locate` 别名；全部只读、真实目标）：
  - `查看运行轨迹` → 切 `trace` 页签、选中 `wbtab-trace`、焦点页签、`#wbPanel.scrollTop=0`、播报 `已定位到运行轨迹`；覆盖式/抽屉保持打开；
  - `查看证据` → 切 `evidence` 页签 + `evidenceView='evidences'`、焦点 `wbtab-evidence`、`#wbPanel.scrollTop=0`、播报 `已定位到证据卡（N 张）`；不重置已有搜索/筛选（保留 T-90 语义）；
  - `查看主张` → 切 `evidence` 页签 + `evidenceView='claims'`；有主张时选中存在的主张（默认第一条或当前选中）并滚动/聚焦 `.wb-claim[aria-pressed="true"]`，无主张显示 `主张尚未生成。`；播报 `已定位到主张（M 条）`；
  - 所有定位后焦点不得落 `body`；320/抽屉焦点仍在 `#workbench` 内；`docOverflow<=0`。

#### 4.5.7 同名同语言对照（离线 vs T-90/T-92）

| 元素/动作 | 云端（T-90/T-92） | 离线 Harness 目标 |
|---|---|---|
| 证据工具栏容器 | `#evTools` `role=group` `aria-label="证据搜索与筛选"` | 同 |
| 搜索框 / 清空 / 重置 | `#evSearch` `aria-label="搜索证据卡"`；`#evSearchClear` `清空`；`#evFilterReset` `重置筛选` | 同（placeholder 逐字同 T-90） |
| 筛选标签/选项 | `类别`/`相关度`；`全部类别`/`全部相关度` 等 | 同；类别选项词按 D-03 用离线现有分类标签 |
| 计数/无结果 | `显示 X / N 张`；`没有匹配的证据卡` / `试试更短的关键词，或重置类别/相关度筛选。` | 同 |
| 关联主张 / 无引用 | `关联主张 clm-001`；`未被主张引用` | 同 |
| 复制引用 / 失败 | `复制引用`→`已复制`/`复制失败`；`已复制引用（纯文本）`；`复制失败：无法写入剪贴板，请在下方手动复制。`；`纯文本引用（手动复制）` | 同 |
| 主张→证据 | `查看证据` / `查看证据（n）`；返回条 `来自主张 clm-009` + `返回主张` | 同（离线返回条 `#wbCrosslinkBack`） |
| 播报 | `已定位证据卡：…；来自主张 clm-…`；`已定位主张 …（第 i / N 条）`；`已重置筛选，显示 N / N 张`；`已复制引用：…` | 同（离线使用既有 `#routeAnnounce` 替代云端 `#announcer`） |
| 产物详情引用 | T-92 §4.4.3 真实 ID 按钮、未知纯文本 | 保持；`harness-ref-highlight` 与 `.is-crosslink-target` 可并存 |
| 回放块 | 标题 `回放记录（只读）`；徽标 `回放一致/不一致/失败/未检查` | 同；离线有 `回放本次运行` 按钮与运行记录/手动结果双口径（D-05） |
| 回放定位 | `查看运行轨迹` / `查看证据` / `查看主张` | 同；保留 `data-harness-locate`，可加 `data-replay-locate` 别名 |
| 导出弹窗（T-92 已落地） | `导出研究档案`；确认弹窗；`下载 <name>`；`预览`；`复制哈希`；`导出失败：…` + `重试` | 离线保持现有 T-92 增强文案/按钮命名（`下载 research-dossier.md` 等）；不新增二次确认弹窗（离线打开弹窗不落盘） |

---

### 4.6 空态、计数、徽标、文案统一与可访问性（W-11 / W-12 / W-14 / W-16）

#### 4.6.1 空态文案与组件（离线）

- 统一虚线提示卡（`.wb-empty` / 空态样式与 T-91 §4.4.1 同 token：`border:1px dashed #D4D4D8; border-radius:10px; padding:12px; font-size:12px; line-height:1.6; color:#5F5F6A;`，标题 `13px/700/#18181B`）。空态不得空白；不把「无结果」写成「无证据」。

| 场景 | 标题 / 主文案 | 说明 / 次文案 | 备注 |
|---|---|---|---|
| 证据空（未运行/运行中暂无证据集） | `尚无证据卡` | `运行并完成检索后，证据卡会逐字段显示在这里；缺失字段写「未提供」，不编造。` | 替换旧 `证据卡与主张尚未生成…`（H-07）；`#evTools` 不显示 |
| 证据筛选无结果（仅证据卡 N>0 且 X=0） | `没有匹配的证据卡` | `试试更短的关键词，或重置类别/相关度筛选。` + `重置筛选` 按钮 | 见 §4.5.1；页签计数仍 12 |
| 主张空 | `主张尚未生成。` | — | 保留现有 |
| 轨迹空 | `尚无运行事件` | `运行开始后，事件会按 seq 追加显示在这里。` | 替换旧 `尚未运行：点击「运行」后…`（H-07）；回放按钮保留但禁用 |
| 审稿闸门空 | 保持现有离线专属：`Reviewer 会在阶段 06 检查无依据、过度推断与数字不一致。发现阻断项后，在这里查看状态并定位到对话流中的人工闸门卡。` | — | T-91 允许离线专属，不要求与云端逐字一致 |
| 产物未运行（离线） | 顶部提示保持 `任务尚未运行：产物会在各阶段完成后逐条出现，可点开查看产出 Agent、工具与引用。` | 7 行产物占位（`待生成`，禁用） | D-01/T-91：不删 7 行、不改成空态块 |
| 闸门内无主张/无决定 | 保持 `暂无关联主张。` / `暂无需要人工决定的事项。` | 保留 | 不伪造数据 |

#### 4.6.2 计数、徽标与副标题（对齐 T-91 §4.4.2）

- 计数规则：
  1. 页签计数显示该页签**数据源总数**，非筛选/折叠/DOM 可见数；筛选只改变 `#evFilterCount` 的 `显示 X / N 张`；页签计数不变；
  2. 整数、无前导空格、不出现 `undefined`/`NaN`/空串；0 显示 `0` 或 `0/7`；
  3. 数据变化与列表更新同周期（打开工作台、事件到达、导出完成、决定提交后立即可见）；
  4. 离线映射（D-02）：产物 `已生成/7`（闸门态 6/7、完成 7/7、重置 0/7）；证据与主张 = 有草稿时 `claims.length`（闸门 12）否则有证据集时 `cards.length` 否则 0；审稿闸门 = 审稿后 open blocker 数（闸门 3，完成后 0）；运行轨迹 = SessionEvent 数（闸门 41，完成 58）。过滤/搜索不得改变任何页签计数。
- 徽标 `#wbBadge`：
  - 条件：`uiPhase==='waiting_human' && run.status==='waiting_human'` 且 open blocker `N>0`；否则 `hidden=true`、文本空；
  - 文本 `String(N)`；仅 `blocker` 未处理计入；`major/minor`、已解决/已覆盖/已改写不计入；
  - 同步 `#btnWbToggle`：`N>0` → `aria-label="工作台，N 项待处理"`；`N=0` → 移除 `aria-label`（可访问名取可见文本 `工作台`）；不新增与 `aria-label` 冲突的 `title`；`aria-expanded` 只表示开合；
  - 视觉：16px 红色圆点内数字（沿用现有 token）。
- 副标题 `#wbSub`：`waiting_human→审稿阻断待处理`；`ready→待定稿与导出`；`done→档案已生成`；其它→`产物与依据`。
- 底部/按钮文案不改：闸门三动作 `接受修改 / 手动改写 / 写理由覆盖`；阶段名、导出文件名、`查看证据链`、`导出研究档案`、`打开导出清单`、`运行/继续/重新运行` 等保持。

#### 4.6.3 新增可见文案字典（逐字；实现后由测试断言）

| 场景 | 文案 |
|---|---|
| 证据/轨迹空态 | `尚无证据卡` / `运行并完成检索后，证据卡会逐字段显示在这里；缺失字段写「未提供」，不编造。`；`尚无运行事件` / `运行开始后，事件会按 seq 追加显示在这里。` |
| 证据工具 | `搜索证据卡`（aria/placeholder 见 §4.5.1）；`清空`；`类别`；`全部类别`；`相关度`；`全部相关度`；`重置筛选`；`显示 X / N 张` |
| 无结果 | `没有匹配的证据卡` / `试试更短的关键词，或重置类别/相关度筛选。` / `重置筛选` |
| 关联/复制 | `关联主张 clm-001`；`未被主张引用`；`复制引用` → `已复制` / `复制失败`；`已复制引用（纯文本）`；`复制失败：无法写入剪贴板，请在下方手动复制。`；`纯文本引用（手动复制）` |
| 主张→证据 | `查看证据` / `查看证据（n）`；`来自主张 clm-001`；`返回主张`（aria `返回主张 clm-001`）；`已定位` |
| 回放 | `回放记录（只读）`；`回放未检查`/`回放一致`/`回放不一致`/`回放失败`；`运行记录（定稿前）对比产物 11 · 事件 54`；`只读回放结果（当前运行全量）`；`回放本次运行`；`查看运行轨迹`；`查看证据`；`查看主张`；过期提示（若采用）`上次回放对应旧快照；当前运行已变化，请重新点击「回放本次运行」。` |
| 播报（`#routeAnnounce`） | `已定位证据卡：<标题前 24 字>；来自主张 clm-001`；`已定位证据卡：<首张标题前 24 字> 等 2 张；来自主张 clm-011`；`已定位主张 clm-001（第 1 / 12 条）`；`已返回主张 clm-001`；`已重置筛选，显示 5 / 5 张`；`已复制引用：<标题前 24 字>`；`复制失败：请手动复制引用文本`；`未找到对应证据卡`；`未找到对应主张 clm-999`；`已定位到证据卡 ev-004`；`已定位到证据卡（5 张）`；`已定位到主张（12 条）`；`已定位到运行轨迹` |
| 触控/关闭 | `收起工作台`（aria/title 保持）；`关闭导出清单`（保持）；`关闭`（保持） |

#### 4.6.4 aria / 焦点 / 键盘 / reduced-motion / 320 触控

- aria-live 与语义：
  - `#statusChip aria-live="polite"`、`#progressText aria-live="polite" aria-atomic="true"`、`#gateAnnouncement role="alert" aria-live="assertive" aria-atomic="true"`、`#routeAnnounce role="status" aria-live="polite" aria-atomic="true"`（离线播报统一用 `#routeAnnounce`；保留 `#gateAnnouncement` 用于闸门拦截提示）；
  - `#evFilterCount` `role=status aria-live=polite aria-atomic=true`；回放结果 `role=status aria-live=polite aria-atomic=true`；`#toast` 保持 `role=status aria-live=polite`；列表 `#evCardList`/`.ev-card-list`/`.wb-list`/`#wbPanel .trace-list` 不加 `aria-live`（重绘不播报整表）；`.crosslink-flag` `aria-hidden="true"`；
  - 弹窗 `role="dialog" aria-modal="true" aria-labelledby/aria-describedby`，背景 `#app` `inert` + `aria-hidden="true"`，关闭恢复（现有 T-92 行为保持）；`#workbench` `aside aria-label="工作台抽屉"`；`#wbPanel role=tabpanel aria-labelledby`；`#evTools role=group aria-label="证据搜索与筛选"`；搜索/下拉/按钮使用原生元素 + 明确 `aria-label`/`<label for>`；证据卡 `tabindex="-1"` 可聚焦目标、`scroll-margin-top:12px`；
  - 高亮非纯颜色：`.is-crosslink-target` 使用实线 outline/边框 + 「已定位」文字标记；`:focus-visible` 用 `2px solid #18181B` + `offset:2px`；不使用低 alpha 轮廓；不声称全局低 alpha 项已修。
- 焦点规则：目标聚焦用 `focus({preventScroll:true})`；复制/筛选后焦点留在原控件（重置因按钮隐藏移到 `#evSearch`）；关闭弹窗回触发按钮；关闭工作台按 §4.2.4；任何操作后焦点不落 `body`；弹窗/抽屉打开期间背景不可 Tab 进入；模态与抽屉 Tab 循环。
- 键盘：页签四键（§4.2.3）；调宽键（§4.1.3）；证据工具 `Esc` 清空优先（§4.3.3）；弹窗 Tab 循环/Esc；所有新按钮原生 `<button>`，Enter/Space 触发。
- reduced-motion：`prefers-reduced-motion: reduce` 下新增/既有弹窗、遮罩、抽屉、预览、证据卡操作、回放块、Toast、宽度网格列全部 `transition:none`/`animation:none`（现状全局规则已覆盖，T-93 新增样式必须遵守；不使用平滑滚动 `behavior:'auto'`；高亮静态无脉冲）。
- 320 触控与布局：
  - 触控目标：≤420px 时 `#btnWbClose`、`#btnCloseModal`、`#btnWbToggle`、`.wb-tab`（可视觉保持 28/12px 文字但命中区/最小高 ≥40px）、`#evSearch`、`#evSearchClear`、`#evFilterCategory`、`#evFilterRelevance`、`#evFilterReset`、`.ev-copy-btn`、`.ev-claim-link`、`.cl-jump-ev`、回放/定位按钮、`#wbPanel` 内 `.link-btn` 作为动作时（含回退 textarea）均最小高 ≥40px、相邻间距 ≥8px；导出弹窗清单按钮/底部按钮保持 40px（现状已满足）；
  - 桌面/平板（>420px）新的工具与操作按钮最小高 ≥32px（修 H-10 的 30px 清单按钮）；
  - 320 弹窗 304×624 在视口内；`.modal-foot` 按钮不重叠、不被 Toast 遮挡（现状交叠 0 保持）；长标题/长哈希 `overflow-wrap:anywhere`；`docOverflow<=0`；`#wbPanel` 内文字不裁切、不横向溢出；焦点按 Tab 可达全部控件。
- 文案/口径：无绝对化/排名/合规/百分比保证类措辞；不把回放一致写成「运行通过/已核验」；不把伪演示语料写成真实文献；不显示 `undefined`/`NaN`/`[object Object]`；不改既有成功 Toast 文案（T-92 保留）。

---

## 5. 实现落点（后续工程任务卡参考；本任务不改代码）

> 硬边界（D-07）：T-93 的离线变更**不得**改变 `release/study-agent.html` 的字节与 sha256；不得修改共享 `src/ui/app.js`、`src/ui/styles.css`、`src/ui/template.html` 后直接重建 legacy。优先在 Harness 专属层实现（现有 T-92 增强模式：捕获阶段事件 + MutationObserver + `harness.css` 覆盖 + `harness-template.html` 仅 Harness 模板节点；必要时新增仅由 `scripts/build_harness.mjs` 打包的 `src/ui/harness-*.js`）。

| 文件 | 变更要点 | 备注 |
|---|---|---|
| `src/ui/harness.css` | 1024–1199 覆盖式规则（`.app` 2 列、`.workbench` fixed 360、隐藏 resizer、不挤压）；≤1023 抽屉宽 360；`.center` 容器 940/736/735 闸门列规则 + 两列 grid 显式定位 + 隐藏 kicker（中和 `.stream-inner` 1000 规则与 1024–1199 媒体强制两栏）；证据工具/操作行/高亮/回退/返回条/空态样式；320 触控命中区与桌面 32px；reduced-motion 补充 | 只进 Harness 构建；不得用 `!important` 破坏 legacy 或既有对比度/布局断言 |
| `src/ui/harness.js`（或仅 Harness 的 `harness-*.js`） | 视口模式判定（内嵌/覆盖式/抽屉）：1024–1199 打开关闭/隔离/陷阱/回焦/Esc；抽屉 `#center`+`#sidebar` inert+aria-hidden；有效最大/ARIA 同步/键盘与指针钳制/过渡禁用；默认页签 `evidence`（初始化、重置、新运行捕获后恢复，保留关闭重开与入口指定）；闸门 DOM 归一为 claim→review→decision（不重排减少焦点风险，必要时渲染后归一）；证据工具栏/筛选/计数/无结果、`.ev-actions` 关联主张/复制引用/回退、主张→证据跳转与返回条、证据→主张（D-04）、产物详情引用高亮/播报；回放 `runSig` 失效与双口径文案、`data-replay-locate` 别名 | 保留 T-92 既有属性/函数/文案断言（`data-copy-hash`、`data-goto-wb-evidence`、`data-harness-locate`、`wbReplayBox`、`已定位到证据卡 <id>` 等）；全部用 `createElement`/`textContent`，不新增 `innerHTML` 拼接不可信内容；不联网、不写 storage |
| `src/ui/harness-template.html` | 如需新增静态节点（如空态模板/返回条容器）仅放 Harness 模板；不向 `src/ui/template.html` 加 T-93 节点 | T-92 测试已断言 legacy 模板不得含新节点 |
| `scripts/build_harness.mjs` | 如新增 Harness 专属文件，仅在此脚本引入；构建输出确定性、零外链；不改 `build.mjs` | 实现后重建 `release/study-agent-harness.html` 并更新指纹/材料登记 |
| 测试（**先写失败测试再实现**） | `tests/redteam/harness-ui-selftest.mjs` 或其新增检查：AC-01…AC-43 Chrome/CDP；`tests/unit/` 新增 T-93 纯函数/静态断言（引用格式化、匹配规则、runSig 失效、harness-only 边界）；保留 `tests/unit/t92-export-replay.test.js`、`tests/redteam/harness-ui-selftest.mjs` 既有 145 项、`tests/redteam/t22a-*`/`g1-ui-chrome` 针对 legacy 的全部断言 | 更新契约（默认页签 `artifacts→evidence`、1024 覆盖式、闸门 DOM/阈值、抽屉 360、空态文案）须先改/加失败断言并说明；不得删除/弱化既有断言求绿；legacy 测试与固定 sha 保持 |
| 文档/材料 | 如需记录 D-01～D-07，写入后续任务卡/评审记录与 `docs/ideas.md`（超范围项不得夹带实现）；本任务不改 `docs/`、`site/`、`release/` | 本任务只写 `design/t-93-offline-harness.md` |

---

## 6. 验收判据（可执行；实现后逐条验证）

> 以下 AC 在**本任务未运行**（只出规格，未改产品代码/测试）。实现任务须先写失败测试，再实现，再在 4 视口（1440×900 / 1024×768 / 768×1024 / 320×640）验证。选择器与基线数值来自 §1/§2 实测；实现后数值以同一走查脚本重拍与 manifest 为准。

### A. 离线工作台调宽（1440 / 1200 / 1024）

| ID | 判据（可执行断言） | 验证方式 |
|---|---|---|
| AC-01 | 1440 打开内嵌工作台：`#wbResizer` 存在，`role="separator"`、`aria-orientation="vertical"`、`aria-label="调整工作台宽度"`、`aria-controls="workbench"`、`aria-valuemin="300"`、`aria-valuemax="560"`、`aria-valuenow="348"`、`aria-valuetext="348 像素"`、`tabindex="0"`；`display:block`、宽 8px、高 900；打开不抢焦点（焦点不在 body 亦可，若原触发元素仍在则保持） | CDP 属性 + `getBoundingClientRect` |
| AC-02 | 1440 手柄聚焦：`ArrowLeft→332`、`ArrowRight→348`、`Shift+ArrowRight→396`、`Home→300`、`End→560`、`Enter→348`、`Space→348`；每步 `activeElement===#wbResizer`、ARIA 与渲染宽度误差 ≤2px、页面未滚动、`docOverflow<=0`；操作后**立即**读取与 200ms 后读取一致（无 555.7 滞后） | CDP 键盘逐键 + 立即/延迟读数 |
| AC-03 | 1200 视口：`End` / 拖到最大 → `aria-valuemax="536"`、`aria-valuenow="536"`、渲染宽 536±2、`#center>=420`、`docOverflow==0`；1440 向右拖到底停 300、向左拖到最大停 560；拖动结束 `.dragging`/`.resizing`/`body.wb-resizing` 全移除 | resize + 鼠标拖动 + 读数 |
| AC-04 | 双击手柄从 560/300 复位 348，`aria-valuenow="348"`、`aria-valuetext="348 像素"`、焦点仍 `#wbResizer`；`Enter` 复位同 | 双击/键盘 |
| AC-05 | 仅内存：调到 500 后关闭再开仍 500；`location.reload()` 后重开为 348；重置演示/新运行为 348；`localStorage.length===0 && sessionStorage.length===0`、URL 与 `history.length` 不变 | 刷新/重置 + storage 探针 |
| AC-06 | 1024–1199 覆盖式：1440 调到 560 → resize 1024 打开工作台：`position:fixed`、宽 360、`#wbResizer display:none` 且无法 Tab/聚焦、`.app` 栅格不含工作台列、`#center=780`（不挤压）、顶栏 `scrollWidth-clientWidth===0`、`#taskTitle` 宽 >0、`scrim.show=true`、`#center`/`#sidebar` `inert`+`aria-hidden="true"`、`#workbench` 非 inert、焦点 `#btnWbClose`；连续 Tab 6 次 / Shift+Tab 3 次焦点始终在 `#workbench`；关闭按钮 / `Esc` / `#scrim` 三路径关闭：`expanded=false`、背景解除 inert/aria-hidden、scrim 隐藏、焦点回 opener 或 `#btnWbToggle`；`docOverflow==0`；关闭/打开均不改变内存 `wbWidth` | 1440↔1024 resize + 键盘/点击/几何探针 |
| AC-07 | 1024↔1200↔1440 往返：1024 覆盖式期间宽 360 且不改内存宽度；回 1440 工作台仍开时恢复 560（或未超过有效最大）、`aria-valuenow` 同步；回 1200 时钳到 536；模式切换后焦点不落 `body`（落 `#btnWbClose` 或 `#btnWbToggle`/原焦点） | 视口往返 |
| AC-08 | 关闭内嵌工作台：`#wbResizer display:none`、连续 Tab 不出现；`#workbench inert` + `aria-hidden="true"`、内部控件全部 `tabindex="-1"`；内嵌打开时 `Esc` 不关闭（`stillOpen=true`） | 属性/Tab 采样 |
| AC-09 | `prefers-reduced-motion: reduce`：`#app`、`.wb-resizer-line`、`.wb-resizer-grip i`、`#workbench`、`#scrim`、`#toast`、`.modal-backdrop` 及 T-93 新增控件 `transition-duration=0s` 或 `transition-property:none`、`animation-name:none`；键盘调宽立即稳定 | CDP `Emulation.setEmulatedMedia` |

### B. 页签、默认页签与关闭回焦

| ID | 判据（可执行断言） | 验证方式 |
|---|---|---|
| AC-10 | 页签语义：4 个 `role=tab`、`aria-controls="wbPanel"`、顺序 `artifacts→evidence→gate→trace`；选中项 `aria-selected=true`+`tabindex=0`、其余 `false`+`-1`；`#wbPanel role=tabpanel` 且 `aria-labelledby===选中页签 id`；关闭态工作台内全部页签 `tabindex=-1` 且 `#workbench inert` | DOM 属性（4 视口） |
| AC-11 | 页签键盘：初始聚焦选中项，`ArrowRight` 末项回绕首项、`ArrowLeft` 首项回绕末项、`Home`=首项 `wbtab-artifacts`、`End`=末项 `wbtab-trace`；每步 `activeElement`=新选中页签、`aria-selected/tabindex` 同步、`#wbPanel[aria-labelledby]` 同步、`#wbPanel.scrollTop===0`；`#stream` 滚动、计数不变；无请求 | CDP 键盘（4 视口） |
| AC-12 | 默认页签（D-01）：首屏打开工作台选中 `evidence`；重置演示后打开选中 `evidence`；新运行（重置/清空后重新开始）后默认 `evidence`；`wbWidth=348`；`#wbPanel` 显示证据空态；进入人工闸门时的 `gate` 页签为上下文切换（允许）；导出完成自动打开 `artifacts`、`查看证据`/`selectClaim` 指定页签不受默认影响 | 流程断言（4 视口） |
| AC-13 | 关闭重开与回焦矩阵：切到 `trace` → 关闭 → `#btnWbToggle` 打开仍为 `trace`；分别从 `#btnWbToggle`、`[data-goto-artifact]`、证据/裁决触发按钮、交叉跳转打开后，用 `#btnWbClose`、`Esc`（覆盖/抽屉）、`#scrim`（覆盖/抽屉）关闭：焦点回有效 opener，否则 toggle；关闭后焦点不为 `body`；内嵌打开不因关闭抢焦点以外的行为破坏 | 1440/1024/768/320 矩阵采样 |
| AC-14 | 320 触控目标：`#btnWbClose`、`#btnCloseModal`、`#btnWbToggle`、`.wb-tab`、`#evSearch`、`#evSearchClear`、两个 `select`、`#evFilterReset`、`.ev-copy-btn`、`.ev-claim-link`、`.cl-jump-ev`、回放/定位按钮在 320 下最小高 ≥40px（或 40×40）、间距 ≥8px；320 `docOverflow<=0`；弹窗 304×624 内；Toast 与 footer 无交叠 | 几何 + 截图（320） |

### C. 抽屉/覆盖式隔离与焦点

| ID | 判据（可执行断言） | 验证方式 |
|---|---|---|
| AC-15 | 768/320 抽屉打开：`#center` 与 `#sidebar` 均 `inert`+`aria-hidden="true"`、`#workbench` 非 inert、`#scrim.show`、焦点 `#btnWbClose`、`#btnWbToggle aria-expanded=true`；`#workbench` 宽 768→360、320→294.4、`position:fixed`、`#wbResizer display:none`；连续 Tab 6 次/Shift+Tab 3 次焦点始终在 `#workbench`（含面板内控件）；`Esc`、`#scrim`、`#btnWbClose` 三路径关闭后背景隔离移除、焦点回 opener/toggle、`expanded=false` | 768/320 键盘+点击+几何 |
| AC-16 | 1024 覆盖式同 AC-06 的隔离/陷阱/Esc/遮罩/回焦；关闭后 `#center`/`#sidebar` 无 `inert`/`aria-hidden` 残留；`#workbench` 关闭态 `inert`+`aria-hidden`+内部 `tabindex=-1`；打开时 `#center` inert 不会把当前焦点吞在 inert 子树（焦点在 `#workbench`） | 1024/1199 边界采样 |
| AC-17 | `Esc` 优先级：焦点在非空 `#evSearch` 按 `Esc` 只清空搜索、不关闭抽屉；值为空再按 `Esc` 关闭抽屉（覆盖/抽屉）；导出弹窗打开时 `Esc` 关闭弹窗而非工作台；内嵌桌面 `Esc` 不关闭工作台；命令面板优先关闭面板 | 键盘流程 |
| AC-18 | `#scrim` 点击关闭覆盖/抽屉但不关闭内嵌；点击 `#workbench` 内部不关闭；`#toast` 在抽屉/遮罩之上可见；`docOverflow<=0` | 点击/层级探针 |

### D. 闸门列规则与 DOM 顺序

| ID | 判据（可执行断言） | 验证方式 |
|---|---|---|
| AC-19 | 阈值唯一基准 `.center`：1440 关闭（center 1196）→ 三列 `getComputedStyle(#gateBoard).gridTemplateColumns` 为 3 个等宽列、DOM 顺序 `claim,review,decision`、y 坐标同行；1440 打开 348（center 848）→ 两列（`repeat(2,minmax(0,1fr))` 计算值两列）、`decision` 整行 y 在 `claim`/`review` 之上且宽==board 宽（约 716）、`claim/review` 并排等宽在下（约 351）；1024 关闭（center 780）→ 两列：决定整行 648 在上、claim/review 各约 317 在下，**DOM 仍 `claim,review,decision`**；1024 覆盖式打开（center 仍 780）布局与 1024 关闭一致；无任何宽度出现 `decision` 在 DOM 首位的重排 | 4 视口 + 1024 覆盖式 + 几何/DOM |
| AC-20 | 极窄中心：1440 手柄 `End`（width 560 → center 636）→ 单列（grid 1 列），视觉与 DOM 顺序 `claim→review→decision`（y 递增）、无 `order` 错序、无横向溢出；1200 最大 536（center 420）→ 单列；1440 拖回 ≤528（center ≥736）恢复两列；容器查询实时，焦点不丢 | 拖动/键盘 + grid/rect 读数 |
| AC-21 | 视口 ≤1023：768×1024 关闭/打开均单列（board 宽约 636，即使 center 768 ≥736 也不得两列）；320×640 单列 262，`claim→review→decision`；折叠状态保持现有（≤1023 主张折叠可展开），不隐藏列/按钮；`docOverflow<=0`；`#main` 可见高度 >0 | 768/320 几何 |
| AC-22 | 两列/三列/单列均不隐藏任何列或控件；卡片按钮不被裁切（`scrollWidth<=clientWidth+1`）；拖动工作台跨阈值时焦点仍 `#wbResizer`、`#wbPanel` 滚动位置与 `crosslink` 高亮/搜索不被清除；不重载页面 | 跨阈值拖动/键盘 |
| AC-23 | 既有云端/离线闸门断言保持：1024 关闭 780 两列决定整行、320 单列 262、1440 关闭三列、连续 Tab 顺序的 DOM = claim→review→decision；不删改既有闸门三动作与文案 | 回归 |

### E. 证据工具、跳转、复制引用、产物详情与回放定位

| ID | 判据（可执行断言） | 验证方式 |
|---|---|---|
| AC-24 | 证据工具栏：证据卡子视图 `N=5` 时 `#evTools` 存在、`role=group`、`aria-label="证据搜索与筛选"`；`#evSearch` 无 `aria-label` 错配、placeholder 逐字；`#evSearchClear`/`#evFilterReset` 隐藏逻辑；两个 `<select>` 选项与 label 正确（类别按 D-03）；`#evFilterCount` 文本 `显示 5 / 5 张`、`role=status aria-live=polite aria-atomic=true`；`N=0` 时不显示工具栏 | DOM 断言（4 视口） |
| AC-25 | 搜索/筛选匹配：`Cortez`→3 张（ev-001/002/003）；`DOI`→3 张；`合成`→2 张（ev-004/005）；`zzzz`→0 张并显示无结果块 `没有匹配的证据卡` + 提示 + `重置筛选`，工具栏/输入仍可见；类别 `demo_corpus`→2 张；相关度 `high`→2 张（ev-001/003）、`weak`→1 张（ev-004）；组合 `Cortez`+`real_public`+`high`→2 张；`—` 不命中；`#evFilterCount` 同步 `显示 X / 5 张`；**页签计数仍为 `12`**；结果顺序与快照一致；清空/重置/焦点/播报按 §4.5.1；Esc 清空不关抽屉 | CDP 输入/选择 + DOM 断言 |
| AC-26 | 证据卡操作行：5 张卡均有 `.ev-actions` + `[data-copy-citation]`；反向关联按钮：ev-004 → clm-001、clm-011；ev-005 → clm-002、clm-011；ev-001→clm-003；ev-002→clm-004；ev-003→clm-005；按钮文案 `关联主张 <id>` 与 aria-label 含 id 与主张前 20 字；合成单测 0 引用卡显示 `未被主张引用` 且无 `data-jump-claim`；不按相似度新增关系 | DOM + 合成单测 |
| AC-27 | 复制引用：纯文本与 §4.5.2 夹具逐字一致（ev-001、ev-004）；stub `navigator.clipboard.writeText` resolve：参数===citation、按钮 `已复制` 约 1800ms 恢复、hint `已复制引用（纯文本）`、`#routeAnnounce` 含 `已复制引用`、焦点仍在按钮；reject/无 clipboard：按钮 `复制失败`、hint 失败文案、出现 `纯文本引用（手动复制）` textarea（value===citation）、`#routeAnnounce` 播报失败、无未捕获异常；不写 storage/不联网 | CDP clipboard stub + 合成单测 |
| AC-28 | 主张→证据：主张子视图 6 条有证据按钮（clm-001/002/003/004/005 文本 `查看证据`；clm-011 `查看证据（2）`），其余 6 条无 `data-jump-evidence` 且保留无证据降级说明；点击 clm-001 → `evidenceView=evidences`、筛选重置为默认、`#evFilterCount` 显示 `显示 5 / 5 张`、`#evidence-ev-004` 类卡片有 `.is-crosslink-target` + `.crosslink-flag`「已定位」、其余无高亮、`activeElement` 为该卡、`#wbCrosslinkBack` 可见含 `来自主张 clm-001` 与 `返回主张`（aria `返回主张 clm-001`）、`#routeAnnounce` 含 `已定位证据卡` 与 `来自主张 clm-001`；点返回条 → `evidenceView=claims`、`.wb-claim[data-claim="clm-001"]` 选中聚焦并高亮、证据高亮清除、返回条隐藏、播报 `已返回主张 clm-001`；关闭工作台后高亮/返回条清除；多证据合成（2 张）→ `查看证据（2）`、2 张同时高亮、首张聚焦、播报含 `2 张`；缺失 id 不报错 | CDP 点击 + 合成单测 |
| AC-29 | 证据→主张（D-04）：点击 ev-004 的 `关联主张 clm-001` → 工作台保持打开（不关闭抽屉/覆盖式）、`evidenceView=claims`、`.wb-claim[data-claim="clm-001"]` 选中聚焦并高亮、证据高亮/返回条清除、播报 `已定位主张 clm-001（第 1 / 12 条）`；目标缺失不崩溃不伪造；0 引用静态文本不可点 | 4 视口 + 单测 |
| AC-30 | 产物详情：7 行顺序/状态/提示不变；选中档案详情保留 `产出 Agent/工具/输入引用/版本` 与预览；输入引用 5 个 ev-* 为 `data-goto-wb-evidence` 按钮、art-* 为 `data-artifact` 按钮、未知 ID 纯文本；点击 ev-004 → `evidenceView=evidences`、筛选重置、卡片高亮（含兼容类）、焦点卡片、播报 `已定位到证据卡 ev-004`、`docOverflow<=0`；不新增假入口/外链 | 1440/1024/320 点击 + DOM |
| AC-31 | 回放口径与失效（D-05）：闸门态产物回放块标题 `回放记录（只读）`、徽标 `回放未检查`、摘要 `运行记录（定稿前）对比产物 — · 事件 —`（不得用 12/58 兜底）；闸门态点击回放 → 结果以 `回放一致：8 个产物` 与 `41 条 SessionEvent` 开头（真实字段），`#routeAnnounce`/结果 `role=status aria-live=polite`；处理后完成定稿：闸门态旧结果被清空或标记过期（不得继续显示 `8 / 41` 作为当前结果）；完成态点击回放 → 结果 `12 个产物`/`58 条 SessionEvent`；档案记录显示 `运行记录（定稿前）对比产物 11 · 事件 54`（或 `—` 若字段缺失），与手动结果分区标注；回放前后 `statusChip`/`progressText`/事件数/产物/决定不变，storage 0，焦点回触发按钮；`#wbReplayBox` 与轨迹页结果同源一致 | 4 视口流程 + 单测（合成不一致/失败/缺失字段） |
| AC-32 | 回放定位：产物回放块 `查看运行轨迹`→`wbtab-trace` 选中、焦点页签、`#wbPanel.scrollTop=0`、播报 `已定位到运行轨迹`；`查看证据`→`evidence` 页签 + `evidences` 子视图、焦点页签、播报 `已定位到证据卡（5 张）`、不重置已有搜索/筛选；`查看主张`→`claims` 子视图、`.wb-claim[aria-pressed="true"]` 存在并聚焦、播报 `已定位到主张（12 条）`；覆盖式/抽屉保持打开、焦点在 `#workbench` 内、焦点不在 body；无数据时 `主张尚未生成。` 不伪造目标 | 1440/1024/320 点击 + 焦点断言 |

### F. 空态、计数、徽标、文案、aria/focus/reduced-motion/320

| ID | 判据（可执行断言） | 验证方式 |
|---|---|---|
| AC-33 | 空态：未运行证据页 `尚无证据卡` + 说明（无 `证据卡与主张尚未生成` 旧句）；轨迹页 `尚无运行事件` + 说明；主张空 `主张尚未生成。`；闸门空保持离线专属文案；产物未运行保持顶部提示 + 7 行占位；空态虚线卡样式 token 与 §4.6.1 一致；`N=0` 不显示 `#evTools` | 文本/样式断言（4 视口） |
| AC-34 | 计数：初始 `产物 0/7、证据与主张 0、审稿闸门 0、运行轨迹 0`；闸门 `6/7、12、3、41`；完成 `7/7、12、0、58`；过滤后页签计数不变、`#evFilterCount` 更新；无 `undefined/NaN`/空串；计数与对应数据源总数一致 | DOM 读数 |
| AC-35 | 徽标/副标题/开关：闸门态徽标可见文本 `3`、`#btnWbToggle[aria-label="工作台，3 项待处理"]`；空态/可定稿/完成态徽标隐藏、文本空、`aria-label` 为 null（可访问名「工作台」）；副标题四态文案正确；仅 blocker 未处理计入（合成 major/minor 不计） | 状态流程 + 单测 |
| AC-36 | aria/live/focus：`statusChip`、`progressText`、`gateAnnouncement`、`routeAnnounce`、`#evFilterCount`、回放结果、`#toast` 的 role/live 属性符合 §4.6.4；卡片/轨迹/主张列表无 `aria-live`；`.crosslink-flag` aria-hidden；弹窗背景 inert+aria-hidden 且关闭恢复；`#workbench` 打开时非 inert、关闭时 inert+aria-hidden；`:focus-visible` 2px 实色轮廓；操作后焦点不落 body | DOM/AX/键盘 |
| AC-37 | reduced-motion：1440 模拟 reduce，关键元素与新增控件 `transition-duration:0s`/`transition-property:none`、`animation-name:none`；无平滑滚动/脉冲动画；打开关闭即时呈现，无中间态残留 | Emulation + `getComputedStyle` |
| AC-38 | 320 布局与触控：`docOverflow<=0`；弹窗 304×624、`modal-foot` 4 按钮 40px 内且不重叠、Toast 交叠 0；清单按钮 40px；工作台抽屉 294.4、`#btnWbClose` 40×40、页签/工具/卡片操作 ≥40；长标题/长哈希折行不撑破；`#wbPanel` 文本不裁切；Tab 可达全部控件；焦点回焦正确 | 320 几何 + 截图 |
| AC-39 | 文案字典：§4.6.3 所有新增文案逐字一致；无绝对化/合规认证/排名/百分比保证类措辞；不把回放一致写成运行通过；无英文内部枚举泄漏到可见文案；导出成功 Toast 保持既有文案 | 静态/评审 + 文本断言 |

### G. 构建、legacy、隐私与稳定性

| ID | 判据（可执行断言） | 验证方式 |
|---|---|---|
| AC-40 | 只改 Harness：`release/study-agent.html` 逐字节不变（sha256 `39c4d3fc…13ba`、699,675 B）；`release/study-agent-cloud.html` 未改；`site/` 未改；`src/ui/app.js`/`styles.css`/`template.html` 未改（或经批准但 legacy 产物仍逐字节一致）；`node scripts/build_harness.mjs` 两次输出 sha 一致且与 `release/study-agent-harness.html` 一致 | 构建 sha 比对 |
| AC-41 | 安全/隐私：全流程 `localStorage+sessionStorage` 键数 0、URL/`history.length` 不变、无 Cookie/IndexedDB 写入；无外链/外部字体/脚本/样式/图片/遥测请求（单文件 `file://` 请求仅自身/data）；新增代码无硬编码 `http(s)://`（既有 DOI 动态构造/源数据除外）；不显示 Key、Cookie、匿名会话 ID、内部路径、堆栈；导出内容与固定哈希不因 T-93 改变（`t19a` 固定时钟哈希保持） | 走查脚本 + 单测/静态扫描 |
| AC-42 | 回归命令：`npm test` 全过（基线 297 + 新增失败先行测试）、`npm run check` ok、`npm run privacy` 0 命中、`node tests/redteam/harness-ui-selftest.mjs` 全过（基线 145 + 新增/升级断言，既有断言未删除/弱化）；legacy 相关脚本（`tests/redteam/g1-ui-chrome.redteam.mjs`、`t22a`、`release_smoke.mjs`）不回归；`consoleErrors=0`、`pageExceptions=0`；重拍 74+ 张真实截图并登记 `private/` | 命令输出留档 |
| AC-43 | 口径与材料：不写绝对化/合规/排名/百分比保证类结论；G1 Gate 未签核保持；结构化 5 秒 / 60 秒 / T0–T1 仍 0/0；未做真人测试/辅助技术实测；不把截图或测试计数写成用户可用；不改历史设计文档；对外动作只由负责人执行 | 静态/评审 |

---

## 7. 禁止项（本规格与后续实现均适用）

1. **不新增假功能**：不新增第五个离线页签/第四个云端页签、不做拖拽排序/折叠记忆/宽度预设/主题切换/右键菜单/悬浮预览/假快捷键/假进度；不改闸门三动作、导出文件清单/文件名/导出格式、阶段名、限流与既有开关文案；不引入模型或新接口；不新增二次导出确认弹窗到离线。
2. **不写持久化**：不写 `localStorage`/`sessionStorage`/`IndexedDB`/Cookie/URL query/`history.state`；不读系统宽度或主题偏好；宽度、页签、筛选、复制计时器、回放结果仅内存；刷新复位、关闭重开保留、新运行/重置复位。
3. **不引入外链/不放松 CSP**：不新增外部脚本/样式/字体/图片/图标库/CDN/遥测；公开样例 DOI 仅动态构造；不改 `release/` 与 `site/`（实现任务仅重建 `release/study-agent-harness.html` 并更新记录）。
4. **不改 legacy**：`release/study-agent.html` 必须逐字节不变；legacy 模板/导出弹窗/回放/文案/行为完全不改；T-93 能力仅在 Harness 构建生效；不得在 `src/ui/template.html` 新增 T-93 节点。
5. **不编造引用与数据**：缺失字段省略或回退「未提供标题」，不补 DOI/URL、不把演示语料写成真实文献/公开数据或论文、不伪造热链/关联主张/筛选结果排序；不把过滤后数量写成总数；不伪造截图、DOM 读数、用户、Session、测试结果或效率数字；AC 未运行就写「未运行」。
6. **不删改或弱化测试求绿**：规则/统计/契约变更先写失败测试；升级默认页签 `artifacts→evidence`、1024 覆盖式、闸门 DOM/阈值、抽屉 360、空态文案须保留既有有效断言并说明升级，不得删除/静默跳过；不通过隐藏元素、移除 `inert`、跳过焦点检查或伪造 `aria-valuenow` 换测试通过。
7. **不隐藏/误导**：空态不得空白；筛选无结果不得写成无证据；回放一致不得写成运行通过；回放过期数字不得冒充当前结果；不把「关联主张」按相似度猜测；未命中的 ID 保持纯文本。
8. **不扩大范围/不做不可逆动作**：本任务（T-93 设计）只写 `design/t-93-offline-harness.md`；不改产品代码、测试、`site/`、`release/` 与历史设计文档；不顺手修 T-93 之外的视觉/内容项；不 push `main`、不代开/合并 PR（无凭据时导出 patch/bundle 到共享目录并给 sha256）、不部署、不发帖、不提交比赛。
9. **口径**：不写绝对化、合规认证、排名或百分比保证类结论；不宣称辅助技术实测/验收；不把自动化测试通过写成用户可用；G1 Gate 未签核与结构化 0/0 保持；对外材料由负责人确认。

---

## 8. 截图记录（74 张真实 PNG）

- 工作区路径前缀：`/workspace/research-harness-rd8o4aym/private/t-93/shots/`；共享盘副本：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-93/shots/`（`private/` 已忽略，不提交仓库）。
- 脚本：`private/t-93/capture.mjs`；探针原始数据：`private/t-93/manifest.json`；生成时间 2026-12-21；全部为 `Page.captureScreenshot` 原始 PNG（未合成、未裁剪、未修图）；`consoleErrors=0`、`pageExceptions=0`。
- 文件命名：`offline-t93-<序号>-<状态>-<视口>.png`，视口为 `1440x900` / `1024x768` / `768x1024` / `320x640`。

| 状态文件前缀 | 张数 | 状态 / 说明 |
|---|---|---|
| `offline-t93-01-welcome-{vp}.png` | 4 | 离线首屏（未运行）；工作台收起 |
| `offline-t93-02-idle-wb-{vp}.png` | 4 | 空工作台打开：默认页签 `artifacts`（现状，待统一 `evidence`）、工作台几何、手柄/抽屉宽度与隔离现状 |
| `offline-t93-03-idle-evidence-empty-{vp}.png` | 4 | 空工作台 · 证据与主张页签（旧空态文案，H-07） |
| `offline-t93-04-idle-trace-empty-{vp}.png` | 4 | 空工作台 · 运行轨迹页签（旧空态文案，H-07） |
| `offline-t93-06-gate-closed-{vp}.png` | 4 | 等待人工闸门 · 工作台关闭：1440 三列、1024 决定整行在上（DOM 重排）、768/320 单列 |
| `offline-t93-07-gate-wb-{vp}.png` | 4 | 等待人工闸门 · 工作台打开：1440 两列决定在下（H-03）、1024 内嵌挤压 432（H-01）、768/320 抽屉 370/294.4 且 `#center` 无 inert（H-02/H-06） |
| `offline-t93-08-gate-wb-resized-{vp}.png` | 2（1440、1024） | 键盘 `End` 后：1440 宽 560 → 单列（过渡瞬时 555.7，H-08）；1024 ARIA=560 实际 360、center 420（H-01） |
| `offline-t93-09-gate-evidence-{vp}.png` | 4 | 等待人工闸门 · 工作台证据与主张页签（主张子视图；无搜索/筛选/复制/查看证据，H-04） |
| `offline-t93-09b-gate-evidence-cards-{vp}.png` | 4 | 等待人工闸门 · 证据卡子视图（5 张卡；无 `.ev-actions`/复制/完整关联主张，H-04） |
| `offline-t93-10-gate-artifacts-{vp}.png` | 4 | 等待人工闸门 · 产物页签（7 行 + 回放记录 `回放未检查` 但显示 12/58，H-09） |
| `offline-t93-11-gate-trace-{vp}.png` | 4 | 等待人工闸门 · 运行轨迹页签（回放前） |
| `offline-t93-12-gate-trace-replay-{vp}.png` | 4 | 等待人工闸门 · 轨迹页只读回放结果（8 个产物 / 41 条事件） |
| `offline-t93-13-ready-main-{vp}.png` | 4 | 3 个阻断处理完成 · 可定稿 |
| `offline-t93-14-export-modal-{vp}.png` | 4 | 导出弹窗（T-92 增强：范围/哈希/字节/字符/时间/复制哈希/下载；320 按钮 40px，桌面清单按钮 30px，H-10） |
| `offline-t93-15-export-preview-{vp}.png` | 4 | 导出弹窗 · 展开 Markdown 原文预览（`收起预览`，34,650 字符） |
| `offline-t93-16-artifacts-done-{vp}.png` | 4 | 导出后 · 产物页签（7 行已生成 + 回放记录；旧回放结果 8/41 未失效且口径混排，H-09） |
| `offline-t93-17-artifacts-dossier-detail-{vp}.png` | 4 | 导出后 · 研究档案详情（产出 Agent/工具/输入引用/版本；`ev-*` 可点击） |
| `offline-t93-18-evidence-located-{vp}.png` | 4 | 产物详情点击 `ev-004` → 证据卡定位（`evidenceView=evidences`、高亮、焦点、播报） |
| `offline-t93-19-artifacts-replaybox-{vp}.png` | 4 | 导出后 · 产物页回放记录与定位操作（回放后头部 11/54 vs 结果 8/41 口径未标注，H-09） |

### 8.1 关键实测指标（`manifest.json` 摘要）

| 端 / 视口 | 状态 | 指标 |
|---|---|---|
| 离线 1440 | 空工作台打开 | `wb=348`、`center=848`、grid `244px 848px 348px`、focus `BODY`、resizer 8×900（`300/560/348/348 像素`）、sidebar/center 无 inert、scrim false、默认页签 `artifacts` |
| 离线 1440 | 闸门关闭 / 打开 | 关闭 center 1196 三列 `345.3×3`；打开 center 848 两列 claim/review `351+351 y=435.9`、decision `716 y=1567.8`（在下）；`escAtGate.stillOpen=true`；`End` 立即 555.7→稳定 560、center 636 单列 504 |
| 离线 1024 | 空工作台打开 | grid `244px 432px 348px`、center 432、resizer 可见、默认页签 `artifacts`、无隔离/遮罩 |
| 离线 1024 | 闸门关闭 / 打开 | 关闭 center 780、DOM `decision,claim,review`、两列 decision 648 在上 + claim/review 317；打开内嵌 center 432、单列 300、DOM `decision,claim,review` 视觉 claim→review→decision；`End` ARIA 560 实际 360、center 420；Esc 不关闭 |
| 离线 768 | 空工作台打开 | 抽屉 fixed 370、center 768、center inert false、sidebar inert true 无 aria-hidden、scrim true、focus `btnWbClose`；Tab 陷阱循环仅 `wbtab-artifacts ↔ btnWbClose`（空闲面板无控件） |
| 离线 320 | 空工作台打开 | 抽屉 fixed 294.4、center 320、center inert false、scrim true、focus `btnWbClose`；`#btnWbClose` 28×28、toggle 高 29.2、页签高 39.2；导出弹窗 304×624、底部/清单按钮 40 |
| 离线 全部 | 页签 | `→/←/Home/End` 正确并回绕；`Home→wbtab-artifacts`、`End→wbtab-trace`；关闭重开选中 `evidence`；重置后默认 `artifacts`（H-05） |
| 离线 全部 | 证据/回放/导出 | 证据卡 5、主张 12；0 搜索/筛选/复制引用/查看证据；`.ev-actions=0`；轨迹回放结果 `role=status/live=polite/atomic=true`；导出弹窗范围/哈希/复制/预览/`下载 <name>` 就绪，`app inert+aria-hidden`，预览 `children=0` 34,650 字符；storage 0 |
| 离线 1440 | reduced-motion | `#app`/resizer/工作台/scrim/toast/backdrop 全部 `0s`、`none`、`animation-none` |

### 8.2 未覆盖 / 不能从截图证明的项

- 本组截图是**现状走查**；T-93 规格中的 1024–1199 覆盖式、`#center/#sidebar` 隔离、360 宽、默认页签 `evidence`、闸门两列决定置顶/DOM 固定、证据搜索/筛选/复制引用/查看证据/返回条/关联主张、回放口径修复与 320 触控等均**尚未实现**；实现后需另行重拍新图并登记 `private/`，不能用本组截图冒充实现验收。
- 未实测：真实读屏/辅助技术人工走查、真实触屏/手写笔、真实系统缩放与字体差异、真实外网检索/模型返回、跨浏览器（本机仅真实 Chrome 157 headless）；剪贴板成功/失败通过 CDP stub 在实现后验收，本走查未触发复制按钮（按钮尚未存在）。
- 合成边界（1200 视口、736/735/939/940 精确边界、>200k 大导出、长文件名、0 引用证据卡、目标缺失）需单测/脚本覆盖，不能写成真实用户数据或真实截图。
- `file://` 单文件与本地 headless 会话不等同公开部署环境；不把本机会话截图写成公开链接验收。
- `release/study-agent-cloud.html`、云端 smoke/红队脚本本任务未跑；T-92 已报告的云端基线（84/84）保持为历史记录，本任务未重新验证。

---

## 9. 测试计数与验证（本任务只读设计；2026-12-21 本机复跑）

| 检查 | 结果 | 输出文件 |
|---|---|---|
| `npm test`（`tests/unit/*.test.js` + `tests/redteam/*.test.js`） | **297 / 297 通过**（fail 0、skipped 0；约 41.2s） | `private/t-93/npm-test.out` |
| `npm run check` | **ok**：`filesScanned=293`、`privacyFindings=0`、`problems=[]`、数据源校验通过 | `private/t-93/check.out` |
| `npm run privacy` | **ok**：`filesScanned=293`、`findings=[]` | `private/t-93/privacy.out` |
| `node tests/redteam/harness-ui-selftest.mjs`（基线 Harness 自检） | **145 / 145 通过**（failed 0） | `private/t-93/harness-ui-selftest.out` |
| `node scripts/build_harness.mjs --out /tmp/t93-harness-check.html` | 成功；输出 sha256 `7c8c660e…d692be` 与当前 `release/study-agent-harness.html` 一致 | `private/t-93/capture.out`（构建摘要另见命令输出） |
| `node scripts/build.mjs --out /tmp/t93-legacy-check.html` | 成功；输出 sha256 `39c4d3fc…13ba` 与 `release/study-agent.html` 一致 | 同上 |
| T-93 走查脚本 `private/t-93/capture.mjs` | **74 张 PNG**；`consoleErrors=0`、`pageExceptions=0`；4 视口 storage 0 | `private/t-93/manifest.json`、`private/t-93/shots/` |
| T-93 AC-01…AC-43（本规格） | **未运行**（规格未实现；实现任务须先写失败测试再逐条验证） | — |
| 云端/其它（`cloud_ui_smoke`、`release_smoke`、`g1-ui-chrome`、`t22a`、全量红队 Chrome 脚本、真实读屏/触屏） | **未跑**（本任务只读设计，未改产品/测试/云端） | — |

---

## 10. 遗留风险与边界

1. **规格未实现即风险**：H-01～H-11 仍存在；1024 覆盖式、抽屉隔离、闸门阈值/DOM 固定、证据工具/复制引用/跳转/返回条、默认页签 `evidence`、回放口径与 320 触控需后续工程任务卡实现并过红队/负责人 Gate。
2. **legacy 边界与构建指纹（D-07）**：`src/ui/app.js`/`styles.css`/`template.html` 同时进入 legacy 与 Harness 构建；任何共享改动都会改变 `release/study-agent.html` 字节并触发多个写死 sha 的 legacy 红队断言。工程实现必须用 Harness 专属层（`harness.js`/`harness.css`/`harness-template.html` 或仅 `build_harness.mjs` 引入的新模块）；若无法在不改共享文件的情况下实现某条规格（如闸门 DOM 归一、覆盖式状态），需先出任务卡/决策卡并补失败测试，不得私自放宽 legacy 不变约束。
3. **既有测试契约升级**：T-93 改变离线默认页签（`artifacts→evidence`）、1024 布局模式（内嵌→覆盖式）、闸门 DOM/阈值（移除 `isGateMedium` 重排）、抽屉 360、空态文案与回放口径；`tests/redteam/harness-ui-selftest.mjs`（145 项）与 `t92-export-replay.test.js` 中相关断言需按新契约升级（保留有效断言、先红后绿、不弱化）。实现顺序建议：① 先补失败测试与契约说明 → ② 采样/常量/模式与调宽 → ③ 抽屉隔离/陷阱/回焦 → ④ 闸门容器阈值与 DOM 归一 → ⑤ 证据工具/复制引用/跳转/返回条 → ⑥ 回放口径与定位 → ⑦ 空态/计数/触控/reduced-motion → ⑧ 重拍与全量复验。
4. **不重排 DOM 的焦点风险**：闸门两列需「视觉决定置顶、DOM 保持 claim→review→decision」；CSS grid 显式行列与现有折叠/焦点逻辑需回归（拖动跨阈值、交叉定位高亮、面板滚动位置不被清除）。若 Harness 层需在渲染后归一 DOM，必须保证焦点不落 `body`、不打断输入法/滚动。
5. **回放口径**：D-05 的两个口径来自现有 runtime（定稿前 11/54、全量 12/58、闸门态 8/41），不是数据错误而是范围不同；实现时不得改 runtime/导出/固定哈希，只能通过 `runSig` 失效与明确标签解决混排。若负责人希望统一为单一数字，需另立决策卡与契约变更。
6. **真实设备/辅助技术未测**：本走查仅真实 Chrome headless 鼠标/键盘事件（CDP）；触屏/手写笔、真实读屏、系统缩放、浏览器地址栏收缩、跨浏览器未测；`#center`/`#sidebar` inert + aria-hidden 的读屏实际播报未人工验证，只按 DOM 语义与自动化断言验收。
7. **320 触控与布局平衡**：将 `#btnWbClose`、`#btnCloseModal`、`#btnWbToggle`、页签等扩大到 40px 命中区可能影响顶栏/页签排布，需用 320 真实几何与 `docOverflow=0`、无重叠断言约束；不得压缩文字或引入横向滚动。
8. **材料与截图**：本任务 74 张截图为现状走查，不能作为实现后验收图；实现后需按 §8 重新拍摄并登记（截图留 `private/`，只给文字摘要与本地路径）；T-92 当前导出弹窗的哈希/字节（如 48,335 B / 34,650 字符）随运行时钟与 fixture 变化，不写成固定对外数字。
9. **外部动作**：本任务无 GitHub 凭据，未 push/建 PR/开 CI；本轮只做本地分支提交并向共享盘导出 patch/bundle 与 sha256，由有凭据一侧应用补丁、开 PR、跑 CI 并交红队/负责人评审。不部署、不发帖、不提交比赛。
10. **口径**：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0/0；未做真人测试、未做辅助技术实测；本规格与截图仅内部设计走查材料，不构成对外验收或合规结论；对外口径由负责人确认。
