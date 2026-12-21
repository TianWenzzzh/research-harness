# T-91 · 工作台工具化与离线/云端一致性规格（调宽 / 页签键盘 / 窄中心 / 空态与焦点）

> 任务：**T-91**（产品设计 · 交互规格 + 4 视口真实状态走查；只写 `design/t-91-workbench-tools.md`，不改产品代码、测试、`site/`、`release/` 与历史设计文档）  
> 日期：2026-12-21  
> 基线：`main` `3f0a744`（`git fetch origin` 后 `HEAD`、`origin/main`、`refs/heads/main` 均为 `3f0a74479aac56d5691cade6626877842e599fd8`；T-90 已合并）  
> 性质：内部设计规格 + 真实 Chrome/CDP 走查（云端为本地 fixture 服务；离线为 `file://` 打开 `release/study-agent-harness.html`；**不是真人测试，不构成合规认证或辅助技术实测**）  
> 口径：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 记录保持 **0/0**；未做真人测试；不编造用户、Session、截图或数据；不写绝对化或合规类结论；不把测试通过等同于用户可用。  
> 关联：[t-90-evidence-crosslink.md](t-90-evidence-crosslink.md)（交叉定位、C-01/C-02 修复后的现状）、[t-89-visual-audit.md](t-89-visual-audit.md)（C-01～C-15）、[t-89-command-palette.md](t-89-command-palette.md)、[t-88-cloud-workbench.md](t-88-cloud-workbench.md)

---

## 1. 走查方法与证据

- 浏览器：真实 Chrome **157.0.8103.38**（`/opt/google/chrome/chrome`）headless + CDP；脚本 `private/t-91/capture.mjs`（只读产品代码，不修改仓库文件）。
- 云端：本地启动 `server/app.js` 的 `createCloudApp`，注入本地 fixture（OpenAlex / Crossref / arXiv / 模型 SSE 均为本地桩，**不访问真实外网与模型**）；流程与 `scripts/cloud_ui_smoke.mjs` 同源。
- 离线：`file:///workspace/research-harness-tq43y2ri/release/study-agent-harness.html`（sha256 `6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12`）；走查内置演示任务：首屏 → 空工作台（产物 / 证据与主张）→ 页签键盘 → 关闭/重开 → 加载内置演示 → 等待人工闸门 → 打开工作台 → 调宽（仅桌面内嵌时可见）→ 页签键盘 → 关闭焦点路径 → 重置演示。
- 视口：**1440×900、1024×768、768×1024、320×640**；每个视口、每端使用独立页面与独立运行（云端每个视口独立临时 `DATA_DIR`），避免状态串扰。
- 截图：**46 张真实 PNG**（云端 24 + 离线 22），位于 `/workspace/research-harness-tq43y2ri/private/t-91/shots/`（`private/` 已忽略，不进仓库）；逐张索引见 §7。探针原始数据：`private/t-91/manifest.json`。
- 脚本运行结果：46 张截图，`consoleErrors=0`、`pageExceptions=0`；全部状态 `localStorage + sessionStorage` 键数为 **0**。
- 本次 fixture 的走查数据（仅用于验收断言，不代表真实外网返回或真实用户数据）：
  - 云端等待闸门：证据卡 **3** 张、轨迹计数 **39**、产物计数 **0**、待处理阻断徽标 **3**、副标题「审稿阻断待处理」；
  - 离线等待闸门：页签计数 `产物 6/7`、`证据与主张 12`、`审稿闸门 3`、`运行轨迹 41`，徽标 **3**，副标题「审稿阻断待处理」。
- 既有 C-01 / C-02 修复复核（云端）：
  - 1024×768 工作台打开：`#center=780px`、顶栏 `scrollWidth-clientWidth=0`、`#cloudTitle=274.2px`、闸门两列 `340px + 340px` + 决定整行 `692px`（C-01 修复保持）；
  - 320×640 等待闸门：`#main` 可见高度 **367.4px**（T-90 走查为 0px），闸门单列 `274px`、`docOverflow=0`（C-02 修复保持）。

---

## 2. 问题（现状走查结论，按优先级）

> 级别：P0 = 阻断核心任务/误导；P1 = 损害关键视口可用性或两端明显不一致，应在本规格中定稿规则；P2 = 一致性与打磨。**P0：0 项。**

| ID | 级别 | 问题 | 关键证据（文件:行 / 实测 / 截图） | 目标 |
|---|---|---|---|---|
| W-01 | **P1** | 云端桌面（≥1200）没有调宽手柄与宽度状态：工作台固定 348px；离线已有 `role=separator` 手柄（默认 348 / 最小 300 / 最大 560） | `web/styles.css:1198-1203`（`grid-template-columns: 244px minmax(0,1fr) 348px`）；实测 1440 `resizer.exists=false`、`wbW=348`。离线：`src/ui/harness-template.html:106-108`、`src/ui/app.js:79-83,2131-2222`、`src/ui/styles.css:551-575` | §4.1、§4.4 |
| W-02 | **P1** | 云端页签键盘不支持 `Home` / `End`：从「证据」聚焦按 `Home` / `End` 后仍停在「证据」；`ArrowLeft/Right` 循环正常 | `web/app.js:3558-3568`（仅判断 `ArrowLeft` / `ArrowRight`）；实测 `tabKeysCloud`：`ArrowRight→trace→artifacts→evidence`，`Home/End` 均保持 `evidence`。离线四键均生效（`src/ui/app.js:3811-3815`；实测 `Home→artifacts`、`End→trace`） | §4.2 |
| W-03 | **P1** | 离线 1024–1199 仍是内嵌三栏且显示可调宽手柄、调宽被视口钳制但 ARIA 不反映：1024 打开后 `center=432`；`End` 报 `aria-valuenow=560` 实际工作台宽 **359.0**，`Shift+ArrowRight` 报 396 实际 **359.2**，拖宽报 488 实际 **360**，`center` 被钳到 420 | `src/ui/styles.css:61`、`src/ui/styles.css:572-575`、`src/ui/harness.css:77`（`min(var(--wb-width,348px), calc(100vw - 664px))`）、`src/ui/app.js:2137-2145`；实测 `offline 1024x768 resizer.keys/dragWiden`。云端 1024–1199 为覆盖式 360px 且不挤压（`web/styles.css:1256-1266`） | §4.1、§4.3、§4.4 |
| W-04 | **P1** | 云端「证据」空页签为空白：入口态与空工作区打开工作台时 `#sourcesList` 子节点 0、文本为空、`#evTools.hidden=true`，没有空态块或提示；离线有 `.wb-empty`「证据卡与主张尚未生成…」 | `web/app.js:1648-1663`（`renderSources` 未被入口/空工作区调用）、`web/app.js:1010-1020`（`enterWorkspace`）；实测 `entryWbPaneText.evidence=""`、`emptyEvidencePane.childCount=0`；`cloud-entry-wb-empty-*`、`cloud-ws-wb-empty-evidence-*` | §4.4、AC-21 |
| W-05 | **P1** | 离线抽屉打开时背景未隔离：768×1024 / 320×640 打开工作台，`#center` 没有 `inert` / `aria-hidden`（实测 `inert.center=false`），仅靠给抽屉内控件设 `tabindex=-1` + Tab 陷阱；云端同类抽屉均设 `#center inert + aria-hidden="true"` | `src/ui/app.js:2305-2318`（`syncDrawerAccessibility` 只处理 sidebar / workbench）；实测 `offline 768/320 gateWb.inert.center=false`；对照 `web/app.js:855-867` | §4.4、AC-25 |
| W-06 | **P1** | 窄中心两栏的闸门列顺序两端不一致：云端两栏（1440 开 348 / 1024 覆盖）为「决定整行在上 + 主张/审稿在下」；离线 1440 开工作台（center 848 → 两栏）为「主张/审稿在上 + 决定整行在下」，仅 1024 因 `isGateMedium()` 重排 DOM 为决定在上；阈值也不同（云端 940；离线 1000 / 735） | 实测 `cloud 1440 gateWb`：`gateDecision y=1131.9 760×957`，`gateClaims/gateReview y=2101.2 374`；`offline 1440 gateWb`：`claim/review y=435.9 351`，`decision y=1567.8 716`；`src/ui/app.js:1388-1391`（`isGateMedium()` 重排 DOM）、`src/ui/styles.css:876-879`、`src/ui/harness.css:524-531,1034-1037`、`web/styles.css:1247-1254` | §4.3、AC-19 |
| W-07 | **P1** | 云端缺「极窄中心」单列下限：中心宽度 <736px 时仍按 ≤940 规则保持两栏（每列将被压到 300px 以下）；离线已有 ≤735 单列规则 | `web/styles.css:1247-1254`（仅 `@container (max-width: 940px)` 两栏；单列只由视口 ≤1023 触发）；`src/ui/harness.css:1034-1037`（`@container center (max-width:735px)` 单列） | §4.3、AC-19/20 |
| W-08 | **P2** | 关闭回焦不统一：云端普通打开（含中心区 `data-open-wb` 按钮 / 工作台按钮）关闭总回 `#btnWbToggle`（`state.wbReturnFocus` 仅交叉跳转时赋值）；离线移动抽屉会回 opener（`drawerTriggerCandidate`），桌面回 toggle | `web/app.js:970,995-1006,1536,1574`；`src/ui/app.js:2327-2346`；实测 cloud/offline 三种关闭方式最终 `focus=btnWbToggle` | §4.4、AC-24 |
| W-09 | **P2** | 工作台按钮可访问名不统一：云端始终 `aria-label="工作台：证据 / 轨迹 / 产物"` 且有 `title`；离线无待处理时无 `aria-label` / `title`（名称取可见文本「工作台」），有待处理时为 `工作台，N 项待处理` | `web/template.html:57`；`web/app.js:944-947`；`src/ui/app.js:713-721`；实测 `cloud empty toggle.ariaLabel="工作台：证据 / 轨迹 / 产物"`、`offline empty ariaLabel=null` | §4.4、AC-26 |
| W-10 | **P2** | 新运行/重置后的页签默认：云端 `returnToEntry()` / `resetWorkspaceRender()` 不重置 `state.wbTab`，新运行后可能停留在上次页签；离线 `resetDemo` 重置为 `artifacts` | `web/app.js:1022-1047,1053-1095,1412-1430`（均无 `wbTab` 赋值；仅初始化 `web/app.js:114` 与显式打开时赋值）；`src/ui/app.js:3470` 附近；实测离线 `afterResetReopen.tab="artifacts"` | §4.2、AC-14 |
| W-11 | **P2** | 空态文案与组件不统一：云端证据空为空白，轨迹与产物用 `.empty-hint` / 纯 `p.meta`；离线证据与轨迹用 `.wb-empty`，产物为 7 行「待生成」占位 + 顶部提示 | 云端 `web/template.html:269-281`、`web/app.js:1655-1661`；离线 `src/ui/app.js:1911-1912,1744,2028`；实测文案见 §4.4 表 | §4.4、AC-21 |
| W-12 | **P2** | 计数口径与格式不同且未成文：云端 `证据 3 / 轨迹 39 / 产物 0`（产物=已导出文件数，导出后 3）；离线 `产物 6/7 / 证据与主张 12 / 审稿闸门 3 / 运行轨迹 41`（证据与主张在有草稿时取主张数；产物=已生成/7） | `web/app.js:909-921`（轨迹数取 `#streamLog .line` DOM；证据取快照卡数）；`src/ui/app.js:1673-1692`（离线条目数/事件长度/已生成数）；实测 `manifest.json` | §4.4、AC-22 |
| W-13 | **P2** | 抽屉宽度两端不一致：云端 `min(360px, 92vw)`；离线 `min(92vw, 370px)`；768×1024 实测 360 vs 370，320×640 两端均 294.4 | `web/styles.css:1262`、`src/ui/styles.css:933` | §3、§4.4、AC-17 |
| W-14 | **P2** | 云端徽标条件未绑定「等待人工闸门」：云端统计任意 `severity=blocker && status=open` 的发现；离线仅在 `uiPhase==='waiting_human' && run.status==='waiting_human'` 时统计 | `web/app.js:936-943`；`src/ui/app.js:713-721`；实测两端闸门态徽标均为 3、空态均隐藏 | §4.4、AC-23 |
| W-15 | **P2** | 离线关闭态把选中页签的 `tabindex` 也改为 `-1`（`setDrawerTabOrder`），打开后再恢复；roving tabindex 仅在打开态成立 | `src/ui/app.js:2257-2277,2305-2318`；实测 `offline gateClosed.tabs` 选中 `gate` 的 `tabindex=-1`，`gateWb` 打开后为 0 | §4.2（明确关闭态全部不可聚焦） |
| W-16 | **P2** | 宽度过渡期采样滞后 120ms（离线 `grid-template-columns 120ms`），按键/拖动后立即可读到中间宽度（实测 End 后 `wbW=555.8`、下一次读数 560） | `src/ui/styles.css:61`；实测 `offline 1440 resizer.keys`；拖拽时已加 `resizing` / `dragging` 类 | §4.1（验收等待 ≥200ms 或禁用过渡） |

---

## 3. 常量、断点与状态模型（实现前先对齐）

### 3.1 共享常量（两端一致）

| 常量 | 值 | 说明 |
|---|---|---|
| `WB_WIDTH_DEFAULT` | `348` | 默认宽度；双击 / `Enter` / `Space` 复位值；首次加载与刷新后值 |
| `WB_WIDTH_MIN` | `300` | 最小宽度（逻辑与视觉均不小于 300；中心列由最大宽度约束确保） |
| `WB_WIDTH_MAX` | `560` | 逻辑最大宽度 |
| `MIN_CENTER` | `420` | 内嵌桌面（≥1200）中间列保底宽度；由 `performMax` 约束 |
| 有效最大宽度 | `min(560, innerWidth - 244 - 420)` | 例：1440→560；1280→560；1200→536；1024–1199 不适用（覆盖式不调宽） |
| 键盘步长 | `16`（`Shift`：`48`） | `ArrowLeft` 减、`ArrowRight` 增；`Home`→300、`End`→有效最大；`Enter`/`Space`→348 |
| 覆盖式/抽屉固定宽 | `min(360px, 92vw)` | 1024–1199 覆盖式与 ≤1023 抽屉统一（离线现为 370，见 W-13） |
| 焦点/过渡 | 拖拽与 `prefers-reduced-motion: reduce` 下无宽度过渡 | 普通切换 120ms 可保留（不影响回焦） |

### 3.2 视口模式（目标：两端统一）

| 视口（CSS px） | 云端 | 离线（目标） | 调宽手柄 | 遮罩 / 焦点模型 |
|---|---|---|---|---|
| ≥1200 | 内嵌三栏（244 + 中心 + 工作台） | 内嵌三栏（244 + 中心 + 工作台） | **有**（仅打开且内嵌可见） | 无遮罩；抽屉本体不设 `inert`；Esc 不关闭 |
| 1024–1199 | **覆盖式**（fixed 右侧 360px，不占栅格） | **覆盖式**（同云端；现状为内嵌，W-03） | **无**（`display:none`，不可聚焦） | 与抽屉相同：`#center`/`#sidebar` `inert` + `aria-hidden="true"`，遮罩显示，Tab 陷阱，Esc / 遮罩 / 关闭按钮关闭 |
| ≤1023 | 抽屉（fixed 右侧 `min(360px,92vw)`） | 抽屉（同云端；现状 370px） | **无**（`display:none`，不可聚焦） | 同覆盖式抽屉；保留云端 C-01/C-02 现有修复不回归 |

> 说明：1024–1199 的覆盖式工作台在语义上按「抽屉」处理（焦点进入 `#btnWbClose`、背景隔离、遮罩、Esc 关闭），但视觉不挤压中心；`1024–1199` 不提供调宽，内存中保留的 `wbWidth` 不作用于覆盖态，回到 ≥1200 时再应用（见 §4.1）。

### 3.3 内存状态（全部只内存；不写 storage / URL / history）

```js
state.wbOpen / state.wbDrawerOpen / state.sidebarOpen // 现有开合状态
state.wbTab          // 当前页签：云端 'evidence' | 'trace' | 'artifacts'；离线 'artifacts' | 'evidence' | 'gate' | 'trace'
state.wbWidth        // 云端新增；离线 view.wbWidth 已有。逻辑宽度（300–560），仅内存
state.wbReturnFocus  // 关闭回焦元素；null → 回退 #btnWbToggle（T-90 已有，扩展为所有打开入口）
```

- 刷新/重开页面：`wbWidth = 348`、页签为各自默认（云端 `evidence`；离线 `artifacts`）。
- 不写 `localStorage` / `sessionStorage` / `IndexedDB` / Cookie / URL query / `history.state`；不读取系统宽度偏好。
- 每次走查结束 `storageKeys === 0`、`location.href` 不变（实测 46 张截图对应状态均为 0）。

---

## 4. 交互规格

### 4.1 桌面工作台调宽（≥1200 内嵌桌面；云端新增，离线对齐）

**4.1.1 DOM 与顺序**

- 手柄位于 `#workbench` 内、紧随 `<aside>` 开始标签之后、`.wb-head` 之前（离线现状 `src/ui/harness-template.html:106-108`，云端照此新增）：

```html
<div class="wb-resizer" id="wbResizer" role="separator" aria-orientation="vertical"
     aria-label="调整工作台宽度" aria-controls="workbench"
     aria-valuemin="300" aria-valuemax="560" aria-valuenow="348" aria-valuetext="348 像素" tabindex="0">
  <span class="wb-resizer-line" aria-hidden="true"></span>
  <span class="wb-resizer-grip" aria-hidden="true"><i></i><i></i><i></i></span>
</div>
```

- 工作台打开（内嵌）时 Tab 顺序：`#btnWbToggle`（或打开入口）→ …顶栏/主区… → `#wbResizer` → `#btnWbClose` → 选中页签 → `#wbPanel` 内控件。打开工作台不抢焦点（焦点留在触发按钮/当前输入）；仅覆盖式/抽屉打开时聚焦 `#btnWbClose`。
- 关闭状态（`#app` 无打开类 / 抽屉关闭）：手柄 `display:none` 且不在 Tab 顺序与可访问树中；`#workbench` 设为 `inert` + `aria-hidden="true"` 或等效不可聚焦状态（云端现有 `inert`，离线关闭态 `inert` + 全部 `tabindex=-1`，见 W-15 统一说明：**关闭态工作台内所有可聚焦元素 `tabindex=-1` 且本体 `inert`；打开后恢复 roving tabindex**）。

**4.1.2 视觉与命中区（沿用离线现有语汇，云端使用同一 token）**

| 元素 | 规格 |
|---|---|
| 命中区 | 8px 宽、全高（`top:0;bottom:0`），跨工作台左边界居中覆盖（`left:-4px;width:8px`），`z-index` 高于面板与滚动条；`cursor:col-resize`；`touch-action:none` |
| 分隔线 | 1px 竖线，默认色 `#D4D4D8`（细弱）；hover / 拖动 / `:focus-visible` 时 2px 实色 `#18181B`，无渐变无光晕（云端白底墨色；离线沿用 `--primary`，harness 覆盖为 `#18181B`） |
| 抓手 | 3 根 2×10px 竖条，间距 4px，垂直居中；默认 `#5F5F6A`，hover / 拖动 / 聚焦 `#18181B` |
| 聚焦轮廓 | `:focus-visible`：`outline: 2px solid #18181B; outline-offset: 2px; border-radius: 4px`（可感知，不依赖颜色） |
| 拖动反馈 | 拖动中手柄加 `.dragging`、`#app` 加 `.resizing`、`body` 加 `.wb-resizing`（`cursor:col-resize; user-select:none`）；移除网格宽度过渡；结束后清理全部类 |
| 动效 | `prefers-reduced-motion: reduce`：线条/爪手 transition 置 `none`，网格列 transition 置 `none` |

**4.1.3 宽度与钳制**

- 初始 `348`；宽度只在 `[300, 有效最大]` 内取值；**有效最大 = `min(560, innerWidth - 244 - 420)`**，仅内嵌桌面成立。
- 触发钳制的时机：指针移动、键盘步进、窗口 resize、从覆盖式切回内嵌。钳制后状态值、渲染宽度、`aria-valuenow`、`aria-valuetext`、`aria-valuemax` 必须一致：
  - `aria-valuemin="300"`；
  - `aria-valuemax` = 当前有效最大（整数，随视口更新；例：1440→`560`，1200→`536`）；
  - `aria-valuenow` = 渲染宽度取整（与 `#workbench` 的 `getBoundingClientRect().width` 误差 ≤2px）；
  - `aria-valuetext` = `"<N> 像素"`。
- 内嵌布局：`grid-template-columns: 244px minmax(0,1fr) var(--wb-width)`，且工作台列不得大于 `innerWidth - 664`，使中心列 ≥420、`docOverflow == 0`。中心列不足时按 §4.3 自动切闸门列数，不做横向滚动。
- 覆盖式（1024–1199）与抽屉（≤1023）：忽略 `wbWidth`，固定 `min(360px, 92vw)`；不修改内存中的 `wbWidth`。

**4.1.4 指针与键盘**

- 指针：仅主键（鼠标左键 / 主触点）`pointerdown` 开始；`setPointerCapture`；`pointermove` 以 `startWidth - (clientX - startX)` 计算（向左拖变宽，向右拖变窄）；`pointerup` / `pointercancel` / `lostpointercapture` 结束并释放捕获；拖动中不发散到卡片交互，不触发页签切换。
- 键盘（仅手柄聚焦且内嵌桌面时生效；覆盖式/抽屉下手柄不可聚焦，键盘不产生调宽）：

| 键 | 行为 | 边界 |
|---|---|---|
| `ArrowLeft` | 宽度 `-16` | 不小于 300；已到边界不报错、不滚动页面 |
| `ArrowRight` | 宽度 `+16` | 不大于有效最大 |
| `ArrowLeft/Right` + `Shift` | 步长 `48` | 同上 |
| `Home` | 300 | — |
| `End` | 有效最大 | 不是固定 560（1200 宽视口时为 536） |
| `Enter` / `Space` | 复位 348 | `preventDefault` |
| 双击手柄 | 复位 348 | 覆盖式/抽屉下不发生 |

- 所有已处理的按键 `preventDefault()`；焦点保持在 `#wbResizer`；每次变更仅更新 CSS 变量与 ARIA，不重渲染卡片、不清除 T-90 交叉定位高亮/返回条、不改变 `wbTab`。
- 仅内存：关闭再打开同一页面保留当前宽度；`returnToEntry()` / 新运行 / 离线重置演示 / 刷新页面 → 348。覆盖式不改变内存宽度；回到 ≥1200 且工作台仍打开时应用并钳制。

### 4.2 页签键盘、漫游焦点与默认页签

**4.2.1 页签集合（保留两端各自数据范围）**

| 端 | 顺序（从左到右 / 键盘顺序） | 标签与计数 | 默认页签 |
|---|---|---|---|
| 云端 | 1→2→3 | `证据 <N>`、`轨迹 <N>`、`产物 <N>`（`#wbTabEvidence` / `#wbTabTrace` / `#wbTabArtifacts`，`data-wb-tab` = `evidence` / `trace` / `artifacts`） | `evidence` |
| 离线 | 1→2→3→4 | `产物 <x/7>`、`证据与主张 <N>`、`审稿闸门 <N>`、`运行轨迹 <N>`（`wbtab-artifacts` / `wbtab-evidence` / `wbtab-gate` / `wbtab-trace`，`data-wb-tab` = `artifacts` / `evidence` / `gate` / `trace`） | `artifacts` |

**4.2.2 语义**

- `#wbTabs`：`role="tablist"` + `aria-label="工作台视图"`；
- 每个页签：`<button type="button" role="tab" aria-selected="true|false" aria-controls="wbPanel" tabindex="0|-1" data-wb-tab="…">`；
- 面板：`#wbPanel` `role="tabpanel"`，`aria-labelledby` 始终等于当前选中页签的 `id`（云端 `wbTabEvidence/Trace/Artifacts`；离线 `wbtab-…`）；仅当前页签内容可见（云端其余 `[data-wb-pane]` `hidden`；离线切换面板内容），同一时刻只有一个 `aria-selected="true"`、一个 `tabindex="0"`。
- 关闭态（工作台不可见/抽屉关闭）：所有工作台内控件含页签 `tabindex="-1"` 且 `inert`；重新打开后由 roving 规则恢复（选中页签 0，其余 -1）。

**4.2.3 键盘模型（自动激活：选中与焦点同步）**

| 按键（焦点在页签上） | 行为 |
|---|---|
| `ArrowRight` | 下一项；末项回绕到首项 |
| `ArrowLeft` | 上一项；首项回绕到末项 |
| `Home` | 首项（云端 `evidence`；离线 `artifacts`） |
| `End` | 末项（云端 `artifacts`；离线 `trace`） |
| `Tab` / `Shift+Tab` | 离开 tablist 进入面板 / 上一个控件（不在页签间移动） |

- 每次按键：`preventDefault()`；立即切换 `state.wbTab`；选中项 `aria-selected="true"` + `tabindex="0"`，其余 `false` + `-1`；`document.activeElement` 移到新选中页签（云端 `#wbTab*`；离线 `#wbtab-*`，注意离线每次重建按钮，必须在重建后聚焦新节点）；`#wbPanel aria-labelledby` 同步；`#wbPanel.scrollTop = 0`；内容区域立即显示对应页签；`#main` 的滚动位置不变；页签计数不变。
- 点击页签：与键盘结果一致（选中、tabindex、面板、`aria-labelledby`、`scrollTop=0`）；点击后焦点在页签上。
- 现状差距：云端仅实现 `ArrowLeft/ArrowRight`（W-02），需补 `Home/End`；离线四键已实现（实测），保持。
- 额外命名（不新增功能）：标签文本去掉尾部计数后的词根保持上表；计数作为页签内独立 `.cnt` 元素显示（可加 `aria-label` 用于完整朗读，非必需）。

**4.2.4 关闭 / 重开后的页签默认（明确规则）**

| 场景 | 规则 | 现状 |
|---|---|---|
| 首次加载 / 刷新 | 默认页签：云端 `evidence`；离线 `artifacts` | 符合 |
| 同一运行内关闭（关闭按钮 / Esc / 遮罩）再通过「工作台」按钮重新打开 | **保留关闭前的当前页签**（内存态）；不强制跳回默认 | 云端/离线均符合（实测 cloud trace 保留、offline evidence 保留） |
| 通过具体入口打开（`data-open-wb` 按钮、命令面板「打开工作台 · 证据/轨迹/产物」、T-90 交叉跳转、导出完成自动开「产物」、离线闸门定位） | 切到入口指定页签，并把它作为当前页签 | 云端/离线符合（T-89/T-90 已覆盖） |
| 新运行 / 返回入口后重新开始 / 离线重置演示 | **重置为默认页签**（云端 `evidence`；离线 `artifacts`） | 离线符合（`afterResetReopen.tab=artifacts`）；云端缺（W-10）→ 在 `returnToEntry()` 与 `resetWorkspaceRender()` 同步重置 `state.wbTab='evidence'`，并关闭工作台 |
| 覆盖式（1024–1199）↔ 内嵌（≥1200）切换 | 页签保持不变；宽度按 §4.1 处理 | 不适用 |
| 工作台关闭时点击页签 | 不可达（工作台 inert / 隐藏） | 符合 |

### 4.3 窄中心布局与闸门列规则

**4.3.1 1024–1199 覆盖式工作台**

- 工作台 `position:fixed; right:0; top:0; bottom:0; width:min(360px,92vw); z-index` 高于主区；不占栅格列，主区（`#center`）宽度保持 `视口宽 - 244`（1024 时 780px）。
- **不提供调宽**：`#wbResizer` 在 1024–1199 为 `display:none`，不可 Tab / 不可聚焦 / 不在可访问树；已存内存宽度不应用、不修改。
- 打开后：`#center` 与 `#sidebar` `inert` + `aria-hidden="true"`；`#workbench` 非 inert；遮罩显示；焦点 `#btnWbClose`；`#btnWbToggle aria-expanded="true"`；Tab / Shift+Tab 在 `#workbench` 内循环（陷阱），背景控件不可达。
- 关闭（按钮 / Esc / 遮罩）：恢复焦点（见 §4.4.4）；移除背景 inert 与 `aria-hidden`；遮罩隐藏；`aria-expanded="false"`；不改变页签与内存宽度。
- 10xx 现状已符合（实测 1024：center 780、topbar overflow 0、title 274.2、闸门 340+340 + 决定 692）。
- 离线目标：1024–1199 改为与云端一致的覆盖式（现状内嵌三栏 + 360px 钳制手柄，W-03）；1024 以下（≤1023）保持抽屉。

**4.3.2 ≤1023 抽屉**

- 不提供调宽（`display:none`），固定宽 `min(360px, 92vw)`（320 时 294.4px；768 时 360px）。
- 打开焦点 `#btnWbClose`、背景隔离、遮罩、Tab 陷阱、Esc / 遮罩 / 关闭按钮与回焦规则同 §4.3.1；另保持 `#sidebar` 关闭态 inert。
- 云端 C-01/C-02 修复不回归：1024 覆盖不挤压；320×640 紧凑顶栏 + 步骤条 + 压缩 Composer，等待闸门 `#main` 可见高度 ≥320px（实测 367.4px，原 0px），`docOverflow==0`。
- 离线抽屉保留现有移动端布局；本轮只补「`#center` inert + `aria-hidden`」「宽度 360」「页签/空态/回焦统一」，不重排离线移动端其它组件。

**4.3.3 闸门列自动规则（窄中心是否两栏：明确规则）**

判定基准：**中间列内容宽度**（云端 `#center` 的 inline-size；离线主内容容器宽度），容器查询实时生效；不使用工具条/开关，不重载页面；拖动工作台或窗口 resize 时即时重排，焦点留在手柄/原控件。

| 条件 | 列数 | 视觉顺序 | 说明 |
|---|---|---|---|
| 视口 ≤1023 | **1 列** | 01 主张 → 02 审稿 → 03 决定 | 无论中间列宽度，移动/平板抽屉态一律单列（离线折叠摘要保持现有折叠逻辑） |
| 视口 ≥1024 且 中间列 ≥940px | **3 列** | 左→右：01 主张 / 02 审稿 / 03 决定 | 例：1440 关闭 1196 → 三列各 359.3；1200 关闭 956 → 三列 |
| 视口 ≥1024 且 736px ≤ 中间列 < 940px | **2 列**（自动两栏） | 第 1 行：**03 决定整行**；第 2 行：01 主张（左） / 02 审稿（右） | 例：1440 工作台 348 → center 848 → 决定整行 760 + 主张/审稿各 374；1024–1199 覆盖式 → center 780 → 决定整行 692 + 各 340 |
| 视口 ≥1024 且 中间列 < 736px | **1 列** | 01 主张 → 02 审稿 → 03 决定 | 例：1440 工作台拖到 560 → center 636 → 单列；1200 拖到 536 → center 420 → 单列 |

- **两栏定义**：2 列 = 决定整行（跨两列）置顶 + 主张/审稿并排；两端统一采用这一布局（离线 1440 工作台打开态现状为决定置底，需按此对齐；离线 1024 现状已为决定置顶但靠 DOM 重排，需改为与三列/单列同一份 DOM + 显式 grid 定位）。
- **DOM 与焦点顺序固定为 01 主张 → 02 审稿 → 03 决定**（不随列数重排 DOM 节点，避免焦点丢失）；两栏时通过 CSS grid 显式行列定位实现视觉置顶；单列时用 `order` / grid-row 使视觉顺序为 01→02→03。Tab 顺序始终保持 01→02→03。
- 语义：不新增「两栏开关」；不隐藏/删除任何列；折叠（`details`）状态保持现有逻辑；卡片内按钮不因列宽变化被裁切（每列最小可读宽度 ≥ 300px 时保持两栏，低于 736 列宽即切单列——由阈值约束）。
- 阈值来源与兼容：940 沿用云端现有 `@container (max-width:940px)`；736 与离线现有 `@container (max-width:735px)` 对齐（`<736` 即 `≤735`）；离线 `@media (min-width:1024px) and (max-width:1199px)` 的两栏规则与云端覆盖式合并为同一容器规则，不再以视口媒体查询强制两栏。

### 4.4 离线 / 云端一致性

#### 4.4.0 一致性矩阵（目标）

| 项 | 云端现状 | 离线现状 | 目标 / 差异 |
|---|---|---|---|
| 内嵌调宽手柄 | 无（W-01） | 有；1024–1199 也显示且 ARIA 未随钳制更新（W-03） | 两端：≥1200 内嵌可调；1024–1199 与 ≤1023 不显示；ARIA 始终等于渲染宽度 |
| 页签键盘 | ←→ 循环；无 Home/End（W-02） | ←→ Home End 全支持 | 两端均支持四键 + 换行回绕；自动激活；焦点随选中 |
| 新运行默认页签 | 不重置（W-10） | 重置为 `artifacts` | 两端新运行/重置 → 各自默认页签 |
| 关闭再开页签 | 保留 | 保留 | 两端一致（保留） |
| 证据空态 | 空白（W-04） | `.wb-empty` 有提示 | 两端同一空态块与统一文案（见 4.4.1） |
| 轨迹空态 | `.empty-hint` 一段文字 | `.wb-empty` 两段 | 统一标题 + 说明 + 同一虚线卡片样式 |
| 产物空态 | `.empty-hint` 一段文字 | 7 行占位 + 顶部提示 | 两端均有明确引导；离线保留 7 行占位（D-01 已接受差异），云端保留导出文件说明 |
| 计数 | 卡数 / 事件数 / 导出文件数 | 主张或卡数 / 事件数 / 已生成÷7 / 待处理阻断 | 规则统一：取该页签数据源总数、显示 0、不随筛选变化；格式差异见 4.4.2 |
| 徽标 | 任意 open blocker（W-14） | 仅等待闸门时 open blocker | 两端：等待人工闸门且 open blocker >0 才显示 N；否则隐藏 |
| 副标题 | 审稿阻断待处理 / 档案已生成 / 产物与依据 | 另有「待定稿与导出」 | 状态映射表统一（4.4.3） |
| 打开焦点 | 内嵌不抢焦点；覆盖/抽屉 → `#btnWbClose` | 内嵌不抢焦点；抽屉 → `#btnWbClose` | 一致（实测） |
| 关闭回焦 | 普通路径恒回 `#btnWbToggle`（W-08） | 移动抽屉回 opener；桌面回 toggle | 统一：回 opener（可见可用时），否则 `#btnWbToggle`；T-90 交叉跳转按原规格 |
| 抽屉背景隔离 | `#center` + `#sidebar` inert + aria-hidden | 仅 sidebar（W-05） | 两端均为 `#center` + `#sidebar` inert + `aria-hidden="true"` |
| Tab 陷阱 | 覆盖/抽屉内循环 | 抽屉内循环 | 一致（打开态循环；关闭态背景不可达） |
| Esc / 遮罩 | 覆盖/抽屉关闭并回焦；内嵌 Esc 无操作 | 抽屉关闭并回焦；内嵌无遮罩 | 一致 |
| 抽屉宽度 | `min(360px,92vw)` | `min(92vw,370px)`（W-13） | 统一 `min(360px,92vw)` |
| 开关按钮命名 | 始终带描述型 aria-label（W-09） | 仅待处理时 aria-label | 统一：待处理 `工作台，N 项待处理`；否则名称取可见文本「工作台」 |
| 收起按钮 | aria-label/title「收起工作台」 | 同 | 一致 |
| 存储/外链 | 0 storage / CSP 无外链 | 0 storage / 单文件无外链 | 不新增 |

#### 4.4.1 工作台空态（组件与文案）

- 组件统一为虚线提示卡（云端 `.empty-hint` 与离线 `.wb-empty` 合并为同一视觉 token）：`border:1px dashed #D4D4D8; border-radius:10px; padding:12px; font-size:12px; line-height:1.6; color:#5F5F6A;`；标题 `13px / 700 / #18181B`，说明可为 `<p class="meta">` 或同一块内换行。空态不得空白，不得把「无结果」写成「无证据」。
- 统一文案（两端逐字一致；实现后由测试断言）：

| 状态 | 标题 / 主文案 | 说明 / 次文案 | 备注 |
|---|---|---|---|
| 证据空（未运行、运行中尚无卡、入口态工作台） | `尚无证据卡` | `运行并完成检索后，证据卡会逐字段显示在这里；缺失字段写「未提供」，不编造。` | 云端入口态与空工作区当前为空白（W-04），必须显示；`#evTools` 仍隐藏 |
| 证据空（运行失败且 `INSUFFICIENT_EVIDENCE`） | `尚无证据卡` | `未检索到可核验来源：本次没有生成证据卡，也未生成伪造来源或档案。` | 仅云端；不伪造来源 |
| 证据筛选无结果（仅云端） | `没有匹配的证据卡` | `试试更短的关键词，或重置类别/相关度筛选。` + `重置筛选` 按钮 | 沿用 T-90；页签计数仍为总数 |
| 轨迹空 | `尚无运行事件` | `运行开始后，事件会按 seq 追加显示在这里。` | 云端/离线统一；离线不再写「点击运行后…从 1 连续追加」的旧句 |
| 产物空（云端） | `尚未导出文件` | `完成人工闸门并导出后，research-dossier.md / run-bundle.json / cloud-supplement.json 会显示在这里。` | 仅云端有导出文件列表 |
| 产物未运行（离线） | 顶部提示保持 `任务尚未运行：产物会在各阶段完成后逐条出现，可点开查看产出 Agent、工具与引用。` | 7 行产物占位（`待生成`，禁用） | D-01：离线产物页签同时承担流程产物列表，不属于空态；不得删除 7 行 |
| 审稿闸门空（仅离线） | 保持现有 `.wb-empty`（Reviewer 在阶段 06 检查…） | — | 离线专属页签，文案不要求与云端逐字一致 |

- 入口态（云端尚未进入工作区）：打开工作台与空工作区显示同一空态与计数 0，不显示残留计数/残留卡片。

#### 4.4.2 计数与徽标

- 计数规则（两端一致）：
  1. 显示该页签**数据源总数**，不是筛选后/折叠后/DOM 可见条数；搜索/类别/相关度筛选只改变「显示 X / N 张」，页签计数仍为 N（T-90 已实现，须保持）；
  2. 数字为整数、无前导空格、不出现 `undefined` / `NaN` / 空串；0 显示 `0`（或 `0/7`）；
  3. 数据变化与列表更新在同一渲染周期完成（打开工作台、运行事件到达、导出完成、决定提交后立即可见）；
  4. 两端对应关系：

| 页签 | 云端计数 | 离线计数 | 说明 |
|---|---|---|---|
| 证据（离线：证据与主张） | 快照 `evidenceCards.length`（实测闸门态 3） | 有草稿产物时 `claims.length`，否则证据集时 `cards.length`，否则 0（实测 12） | 离线页签同时含主张与证据卡，故取主张数；已接受差异 D-02 |
| 轨迹（离线：运行轨迹） | `#streamLog .line` 条数（实测 39） | 会话事件数（实测 41） | 同源语义：已记录事件总数 |
| 产物 | 已导出文件数 0–3（实测闸门 0，导出后 3） | `已生成产物数/7`（实测闸门 6/7，重置 0/7） | 已接受差异 D-02（列表模型不同，不改现有测试断言） |
| 审稿闸门 | 无此页签 | 审稿产物产出后 open blocker 数（实测 3） | 离线专属 |

- 徽标（`#wbBadge`）：
  - 条件：`run.status === 'waiting_human'` 且 `open blocker` 数 `N > 0`；否则 `hidden=true`、文本为空；
  - 文本：`String(N)`；`major/minor` 与已解决/已覆盖不计入；
  - 同步：`#btnWbToggle` 的 `aria-label` 在 `N>0` 时为 `工作台，N 项待处理`，否则去掉 `aria-label`（名称取可见文本「工作台」）；`aria-expanded` 仍表示开合；徽标视觉为 16px 红色圆点内数字（两端同一 token）；
  - 现状差距：云端条件未绑定 `waiting_human`（W-14）；离线已符合。
- 副标题（`#wbSub`）映射（两端一致）：

| 运行状态 | 文案 |
|---|---|
| 等待人工闸门（`waiting_human`） | `审稿阻断待处理` |
| 离线可定稿（`ready`） | `待定稿与导出`（仅离线；云端无此状态） |
| 已完成（`done`） | `档案已生成` |
| 其它（空闲 / 运行中 / 失败 / 暂停） | `产物与依据` |

#### 4.4.3 关闭按钮与回焦

- 关闭按钮：`#btnWbClose`，`aria-label="收起工作台"`、`title="收起工作台"`；图标 16×16、描边 1.5、不压缩；桌面 26–28px（现有），≤1023/≤480 为 40×40 触控目标（云端保持现有 40px 规则；离线移动端按现有 28px 或后续触控项单独处理，不在本规格扩大）。
- 打开时记录 opener（`state.wbReturnFocus` / 离线 `mobileWbReturnFocus` 等价机制）：传入的明确触发元素优先；否则取打开瞬间的 `document.activeElement`（不在 `#workbench` 内且有效时）；「工作台」按钮自身打开时 opener 即 `#btnWbToggle`。
- 关闭回焦（关闭按钮 / Esc / 遮罩三种路径一致）：
  1. 若 opener 仍在 DOM、可见、未 `inert`、不在当前被隐藏的抽屉内 → 聚焦 opener；
  2. 否则若 T-90 交叉跳转设置了来源触发按钮（且仍有效）→ 按 T-90 规格聚焦来源；
  3. 否则聚焦 `#btnWbToggle`；
  4. 关闭后焦点不得落到 `document.body`；`#wbReturnFocus` 用后清空。
- 内嵌桌面（≥1200）Esc 不关闭工作台（避免误触）；覆盖式（1024–1199）与抽屉（≤1023）Esc 关闭。遮罩仅覆盖式/抽屉显示，点击遮罩关闭；点击抽屉内部不关闭。
- 覆盖式抽屉打开时焦点落 `#btnWbClose`；内嵌打开不移动焦点（若经命令面板/入口指定页签则按 T-89 聚焦对应页签）。

#### 4.4.4 抽屉焦点陷阱与背景隔离

- 适用：云端 1024–1199 覆盖式、云端 ≤1023 抽屉、离线目标 1024–1199 覆盖式与 ≤1023 抽屉。
- 打开：`#workbench` 移除 `inert`/`aria-hidden`；`#center`、`#sidebar` 同时 `inert` + `aria-hidden="true"`（若侧栏已关）；`#scrim.show`；`aria-expanded="true"`；`#btnWbClose` 聚焦。关闭：反向恢复，背景 `inert` 与 `aria-hidden` 全移除。
- Tab 陷阱：仅当覆盖式/抽屉打开时启用；`Tab` 从最后一个可聚焦元素回到第一个，`Shift+Tab` 从第一个回到最后一个；候选集排除 `hidden`、`disabled`、`tabindex="-1"`、`display:none`、`visibility:hidden`、被 `[inert]` 包裹的节点；焦点不逃出 `#workbench`；关闭态工作台内元素不可 Tab 进入（`inert` + 全部 `tabindex=-1`）。
- 实测基线：云端 1024/768/320 已满足 `centerInert=true`、`centerHidden="true"`、`sidebarInert=true`、`scrim=true`、打开焦点 `btnWbClose`；离线抽屉缺 `centerInert/aria-hidden`（W-05），需补齐。

#### 4.4.5 同一动作两端同名（文案字典）

| 动作 / 元素 | 云端 | 离线 | 统一目标 |
|---|---|---|---|
| 工作台开关（顶栏按钮） | 可见「工作台」；aria-label 恒有描述 | 可见「工作台」；仅待处理时有 aria-label | 可见文本 `工作台`；`N>0` 时 `aria-label="工作台，N 项待处理"`，否则无 `aria-label`；`title` 两端一致（建议 `工作台`，或两端都保留说明型 title——二选一需实现时定稿；验收以可访问名为准） |
| 收起工作台 | `收起工作台`（aria-label / title） | 同 | 保持 |
| 调整宽度（仅内嵌桌面） | 新增 | `调整工作台宽度` | 两端均 `role=separator` + `aria-label="调整工作台宽度"` + `aria-orientation="vertical"` + `aria-controls="workbench"` + `aria-valuemin/max/now/valuetext` |
| 页签词根 | 证据 / 轨迹 / 产物 | 产物 / 证据与主张 / 审稿闸门 / 运行轨迹 | 概念同名映射：证据、轨迹、产物；离线因含主张/闸门而加限定词，保留；不新增第五个页签 |
| 空态标题词 | `尚无证据卡` / `尚无运行事件` / `尚未导出文件` | 「尚未运行」产物提示 | 见 4.4.1 表 |
| 副标题状态词 | `产物与依据` / `审稿阻断待处理` / `档案已生成` | 同 + `待定稿与导出` | 见 4.4.2 表 |
| 证据搜索 / 清空 / 重置筛选 | `搜索证据卡` / `清空` / `重置筛选` | 无（离线无搜索） | 保持 T-90；离线不新增搜索 |
| 返回（交叉定位） | `返回` / `返回主张` / `返回审稿发现` / `返回决定`（T-90） | 离线「查看证据链」返回走既有 `data-jump-claim` | 保持各自既有 |
| 闸门三动作 | 接受修改 / 手动改写 / 写理由覆盖 | 同 | **不改**（契约与测试已覆盖） |

> 本规格不重命名闸门动作、导出文件名、阶段名或历史命令面板标签；不把测试中的既有断言字符串当作可随意修改的文案。

---

## 5. 实现落点（后续工程任务卡参考；本任务不改代码）

| 文件 | 变更要点 | 备注 |
|---|---|---|
| `web/template.html` | `#workbench` 内 `.wb-head` 前增加 `#wbResizer`（与离线同构）；其余页签/空态节点保持 | 不新增页签 |
| `web/styles.css` | 新增 `.wb-resizer*`（白底墨色 token、8px 命中、hover/drag/focus、reduced-motion）；`--wb-width` 驱动网格；1024–1199 覆盖式隐藏手柄；`@container` 940/736 两档 + 两栏显式 grid 定位；抽屉宽 `min(360px,92vw)` | 不破坏 `tests/unit/t29b-web-build.test.js` 的既有 id/覆盖式断言 |
| `web/app.js` | `state.wbWidth`；clamp/apply/set/reset；`initResizer`（pointer/keyboard/dblclick/resize）；`openWorkbench` 记录 opener；`renderWorkbench` 空态调用 `renderSources` 或初始化空态；`Home/End` 页签键；`returnToEntry`/`resetWorkspaceRender` 重置 `wbTab='evidence'`、`wbWidth=348`；徽标绑定 `waiting_human`；副标题/空态文案统一；`#center`/`#sidebar` inert 已有；抽屉宽度 CSS | 注意 `renderSources` 在无快照时也要渲染空态 |
| `src/ui/harness-template.html` / `template.html` | 已有 `#wbResizer`；无需改结构 | legacy 与 harness 共用 `src/ui/app.js` |
| `src/ui/styles.css` / `src/ui/harness.css` | 1024–1199 改覆盖式（隐藏 resizer、fixed 360、grid 不挤压）；≥1200 有效最大 `min(560, 100vw-664)`；容器阈值统一 940/736；抽屉宽 360；抽屉打开时 `#center` inert 由 JS 负责 | 影响两个离线构建；需同步 `release/` 构建与材料指纹（由后续工程/发布任务执行） |
| `src/ui/app.js` | `syncDrawerAccessibility` 增加 `#center` `inert`+`aria-hidden`；关闭回焦统一 opener→toggle；resizer ARIA 随有效最大/实际宽度同步；空态文案统一；徽标条件已有；重置页签已有；闸门 DOM/grid 顺序统一（DOM 固定 01→02→03，CSS 显式定位） | 不弱化现有红队断言；改动前先写失败测试 |
| `tests/unit/t29b-web-build.test.js`、`scripts/cloud_ui_smoke.mjs`、`tests/redteam/t22a-*` / `g1-ui-chrome.redteam.mjs` | 先补失败测试（AC-01…AC-28 对应），再实现；现有「3 页签」「C-01 1024 覆盖」「工作台抽屉 60/70 行断言」不得删除，只做契约升级说明 | 红线：不删改或弱化测试求绿 |

---

## 6. 验收判据（可执行；实现后逐条验证）

> 以下 AC 在**本任务未运行**（本任务只出规格）。实现任务须先写失败测试，再实现，再按本表在 4 视口 + 两端验证。选择器与数值来自本规格与 §1 实测基线。

| ID | 判据（可执行断言） | 端 / 视口 | 验证方式 |
|---|---|---|---|
| AC-01 | 内嵌桌面打开工作台：`#wbResizer` 存在，`role="separator"`、`aria-orientation="vertical"`、`aria-label="调整工作台宽度"`、`aria-controls="workbench"`、`tabindex="0"`、`aria-valuemin="300"`、`aria-valuemax="560"`、`aria-valuenow="348"`、`aria-valuetext="348 像素"`；`display` 非 none，宽度 8px、高等于视口 | 云端 1440；离线 1440 | CDP `evaluate` 读属性与 `getBoundingClientRect` |
| AC-02 | 鼠标从手柄中心向左拖 120px：`#workbench` 宽 ≈468（±3），`#center` 相应变窄，`docOverflow<=0`，`aria-valuenow` 与渲染宽度误差 ≤2，`aria-valuetext="<N> 像素"`，拖动结束 `.dragging`/`.resizing`/`body.wb-resizing` 全部移除，`localStorage+sessionStorage` 键数 0 | 云端 1440；离线 1440 | `Input.dispatchMouseEvent`（按下→分段移动→释放），等待 ≥200ms 后读数 |
| AC-03 | 钳制：1440 向右拖到底 → 宽 `>=300` 且 `<=560`，拖过头停在 300；向左拖到最大 → `aria-valuemax="560"`、`aria-valuenow="560"`、实际宽 560±2；1200 视口 `End`/拖到最大 → `aria-valuemax="536"`、`aria-valuenow="536"`、实际宽 536±2、`center>=420` | 云端/离线 1440、1200 | 同上；resize 视口后重读；ARIA 必须等于渲染宽度（现状离线 1024 失败，W-03） |
| AC-04 | 键盘：手柄聚焦，`ArrowLeft`→332、`ArrowRight`→348、`Shift+ArrowRight`→396、`Home`→300、`End`→有效最大、`Enter`→348、`Space`→348；每步 `activeElement===#wbResizer`、ARIA 同步、页面未滚动、`docOverflow<=0` | 云端 1440；离线 1440 | `Input.dispatchKeyEvent` 逐键，等待 ≥200ms 读宽度与 ARIA |
| AC-05 | 双击手柄（`dblclick`）从任意宽度（如 560 或 300）复位 348；`aria-valuenow="348"`、`aria-valuetext="348 像素"`；焦点仍在手柄 | 云端/离线 1440 | `MouseEvent('dblclick')` 或真实双击；读宽度与 ARIA |
| AC-06 | 关闭/隐藏：关闭工作台后 `#wbResizer` `display:none` 且不在 Tab 序列（连续 Tab 不出现）；1024×768 覆盖式与 768×1024、320×640 抽屉打开时 `#wbResizer` `display:none`、无法聚焦、`aria-hidden`/不可访问（`tabIndex=-1` 或不在 DOM 可聚焦集） | 云端/离线 1024/768/320 | 打开/关闭两态各 Tab 采样 + `getComputedStyle` |
| AC-07 | 仅内存：调宽到 500 后 `location.reload()` → 工作台重新打开宽 348、`aria-valuenow="348"`；不刷新时关闭再开宽保持 500；`returnToEntry()`/新运行/离线重置演示后宽回到 348；`localStorage.length===0 && sessionStorage.length===0`、URL 与 `history.length` 不变 | 云端/离线 1440 | 刷新前后读数；storage 与 `location.href` 断言 |
| AC-08 | `prefers-reduced-motion: reduce`：手柄线条/爪手及网格列 `transition-duration` 为 `0s`/`transition-property: none`（或等价的 `transition:none`），拖拽/键盘变更后立即稳定 | 云端/离线 1440 | CDP `Emulation.setEmulatedMedia` + `getComputedStyle` |
| AC-09 | 页签语义：两端各自页签均为 `role="tab"`、有 `aria-selected`、`aria-controls="wbPanel"`；选中项 `tabindex="0"`、其余 `-1`；`#wbPanel` `role="tabpanel"` 且 `aria-labelledby===选中页签 id`；仅一个 pane 可见；关闭态工作台内所有 tabindex 为 -1 | 云端 1440；离线 1440/768；云端 320 | DOM 属性断言（两端页签顺序按 §4.2.1） |
| AC-10 | 页签键盘：焦点在选中页签，`ArrowRight` 末项回绕首项、`ArrowLeft` 首项回绕末项、`Home` 首项、`End` 末项；每步 `document.activeElement` 为新选中页签、`aria-selected` 与 `tabindex` 同步、`#wbPanel[aria-labelledby]` 同步、`#wbPanel.scrollTop===0`、仅对应内容可见。云端顺序 `evidence→trace→artifacts`；离线 `artifacts→evidence→gate→trace` | 云端/离线 1440、1024、768、320（至少 1440 与 320） | CDP 键盘事件逐键采样（Home/End 为云端新增，W-02 必须通过） |
| AC-11 | 页签点击与键盘结果一致；切换页签不改变 `#main`/`#stream` 滚动位置、不改变计数、不触发运行或请求 | 两端 1440 | 点击前后读数对比 |
| AC-12 | 关闭再开保留页签：云端切「轨迹」→ `#btnWbClose` 关闭 → `#btnWbToggle` 打开 → `trace` 选中；离线切「证据与主张」→关闭 →重开 → `evidence` 选中；焦点在两种路径下符合 §4.4.3 | 云端 1440/1024；离线 1440/768 | 点击/键盘流程 + 选中态与焦点读数 |
| AC-13 | 入口覆盖：`data-open-wb="trace"` / 命令面板「打开工作台 · 轨迹」→ `trace` 选中且聚焦（T-89 既有）；导出完成自动打开「产物」；T-90 交叉跳转打开 `evidence` 且不抢页签默认规则 | 云端 1440/320 | 复用 T-89/T-90 验收脚本断言 |
| AC-14 | 新运行重置页签：云端切「轨迹」→ 关闭 → `#btnNewRun` 返回入口 → 再进入工作区 → 打开工作台 → 默认 `evidence`；离线重置演示 → 打开工作台 → 默认 `artifacts` | 云端 1440；离线 1440 | 流程断言（云端 W-10 必须修复） |
| AC-15 | 1024–1199 覆盖式：打开工作台后 `position:fixed`、宽 360、`#app` 无三栏（`#center` 宽 780 不变）、顶栏 `scrollWidth-clientWidth===0`、`#cloudTitle` 宽 >0、闸门两列 340+340 + 决定整行 692、`#wbResizer` `display:none`、`scrim.show`、`#center`/`#sidebar` `inert`+`aria-hidden="true"`、`#workbench` 非 inert、焦点 `btnWbClose`、`docOverflow===0`；关闭（按钮/Esc/遮罩）后 `expanded="false"`、背景解除 inert、焦点回 opener 或 toggle | 云端 1024×768（离线目标同） | 几何 + 属性 + 三种关闭路径，复用 `c01-1024*` 断言并扩展 |
| AC-16 | 覆盖式不调宽且不改内存宽度：1440 调到 560 → resize 到 1024 并打开工作台 → 宽 360、无手柄；再 resize 回 1440 → 工作台仍开时恢复为有效最大 560（或未超过 560 的值）、ARIA 同步；storage 0 | 云端/离线 1440↔1024 | `Emulation.setDeviceMetricsOverride` 往返 + 读数 |
| AC-17 | ≤1023 抽屉：768×1024 与 320×640 打开后宽分别 360 / 294.4（`min(360,92vw)`）、`position:fixed`、无手柄、`scrim.show=true`、`#center`+`#sidebar` inert/aria-hidden、焦点 `btnWbClose`、`docOverflow=0`；Tab 6 次与 Shift+Tab 均在 `#workbench` 内；Esc、遮罩、`#btnWbClose` 三种关闭均回焦 opener 或 toggle 且背景解除隔离 | 云端/离线 768、320 | 键盘/点击流程 + 几何与属性（离线 W-05/W-13 必须通过） |
| AC-18 | C-01/C-02 不回归：1024 打开工作台 `#center=780`、顶栏溢出 0、标题宽 >0、闸门 2 列 + 决定整行；320×640 等待闸门 `#main` 可见高度 ≥320（当前 367.4）、`docOverflow=0`、闸门单列 274；768×1024 等待闸门单列 685.3 | 云端 1024/768/320 | 几何断言（与 `cloud_ui_smoke` C-01/C-02 断言并存） |
| AC-19 | 闸门列规则：1440 关闭（center 1196）三列 359×3，左→右 主张/审稿/决定；1440 开 348（center 848）两列：决定整行在上（w 760）、主张/审稿并排在下（w 374）；1024 覆盖式（center 780）两列：决定整行 692 在上、各 340 在下；768/320 单列；DOM 顺序固定为 claim→review→decision，Tab 顺序 01→02→03 | 云端/离线 1440/1024/768/320 | `getBoundingClientRect`（y 顺序、宽）+ DOM 顺序断言（离线 1440 现状失败，W-06） |
| AC-20 | 极窄中心自动单列：1440 工作台拖到 560（center 636）或 1200 拖到 536（center 420）→ 闸门自动切 1 列，顺序 主张→审稿→决定、无横向溢出、焦点仍在手柄；拖回 ≤ 528（1440 下 center ≥736）恢复两栏 | 云端/离线 1440、1200 | 拖拽/键盘+resize 后读 `getComputedStyle(#gateGrid/#gateBoard).gridTemplateColumns`（云端 W-07 必须通过） |
| AC-21 | 空态：云端入口态与空工作区打开工作台 → 证据页显示 `尚无证据卡` + 说明、轨迹显示 `尚无运行事件` + 说明、产物显示 `尚未导出文件` + 说明；计数均 0；`#evTools.hidden===true`；离线证据空显示同一标题/说明（`.wb-empty`）、轨迹空同一标题/说明；两端空态组件 border/radius/padding 一致；`INSUFFICIENT_EVIDENCE` 失败态显示专用说明 | 云端/离线 1440、320 | 文本与样式断言（云端 W-04 必须通过） |
| AC-22 | 计数：闸门态云端 `证据 3 / 轨迹 39 / 产物 0`（fixture），离线 `产物 6/7 / 证据与主张 12 / 审稿闸门 3 / 运行轨迹 41`；云端在证据搜索 `curie` 后页签证据计数仍为 3、显示 `显示 1 / 3 张`；计数均非空、无 `undefined/NaN`、与对应数据源总数一致 | 云端/离线 1440 | 读计数 + 过滤前后对比（T-90 AC-23 回归） |
| AC-23 | 徽标与副标题：等待闸门且 open blocker=3 → `#wbBadge.hidden===false`、文本 `3`、`#btnWbToggle[aria-label="工作台，3 项待处理"]`、`#wbSub="审稿阻断待处理"`；空态/完成后 `hidden===true`、文本空、`aria-label` 为 null（名称「工作台」）、空态副标题 `产物与依据`、完成 `档案已生成`；离线 ready `待定稿与导出`；非 blocker 不计入徽标 | 云端/离线 1440、320 | 闸门/完成/空态三态读数（W-09/W-14 必须通过） |
| AC-24 | 关闭回焦：分别从 `#btnWbToggle`、中心区 `[data-open-wb]` 按钮打开工作台后，用关闭按钮 / Esc（覆盖或抽屉）/ 遮罩（覆盖或抽屉）关闭：焦点分别回 opener（`#btnWbToggle` / 原按钮，存在且可见时），opener 被移除/不可见时回 `#btnWbToggle`；T-90 交叉跳转仍回来源触发按钮；关闭后 `#workbench` inert+aria-hidden、`#center`/`#sidebar` 无 inert、`scrim=false`、`expanded=false`；内嵌桌面按 Esc 不关闭 | 两端 1440、1024、768、320 | 三种打开源 × 三种关闭方式矩阵采样（W-08 必须通过） |
| AC-25 | 抽屉隔离与陷阱：覆盖/抽屉打开时 `#center`、`#sidebar` 均 `inert` + `aria-hidden="true"`；连续 Tab 6 次、Shift+Tab 3 次焦点始终在 `#workbench`；关闭后工作台内控件不可 Tab 进入（inert；`document.querySelectorAll('#workbench [tabindex="-1"]')` 覆盖可聚焦控件） | 云端 1024/768/320；离线 1024/768/320 | 键盘采样 + 属性断言（离线 W-05 必须通过） |
| AC-26 | 同名：工作台按钮在无待处理时无可访问名覆盖（名称为「工作台」），有 N 项待处理时为 `工作台，N 项待处理`；`#btnWbClose` 两端 `aria-label/title="收起工作台"`；手柄两端 `aria-label="调整工作台宽度"`；副标题/空态标题与 §4.4 表逐字一致；页签词根映射按 §4.2.1 | 两端 1440 | 读 `aria-label` / `textContent` 对照字典表 |
| AC-27 | 不加功能 / 不写存储 / 不外链：`npm run build:cloud` 成功且其内置外链校验通过（新增代码无硬编码 `http(s)://`，DOI 解析链接除外）；CSP 不变；两端走查随机操作后 storage 键数 0；无新增页签/面板/按钮（除手柄自身）；无新增网络请求（云端走查请求域仅本地 app） | 云端/离线 | 构建脚本 + storage 断言 + Network 域采样（捕获脚本已记录 `all-phases-zero-external-requests` 模式） |
| AC-28 | 稳定性：4 视口 × 2 端走查脚本 `consoleErrors=0`、`pageExceptions=0`；46+ 张截图重新生成；`npm test` ≥294/294、`npm run check` ok、`npm run privacy` 0 命中、`node scripts/cloud_ui_smoke.mjs` 79/79（含本次新增检查，且既有工作台/C-01 断言未删改） | 全部 | 命令输出留档 |

---

## 7. 禁止项（本规格与后续实现均适用）

1. **不新增假功能**：不新增第四个云端页签、第五个离线页签、不做拖拽排序/折叠记忆/宽度预设/主题切换/右键菜单/悬浮预览/假快捷键；不改闸门三动作、导出文件清单、阶段名与限流语义；不引入模型或新接口。
2. **不写持久化**：不写 `localStorage`/`sessionStorage`/`IndexedDB`/Cookie/URL/`history`，不读取系统偏好；宽度与页签仅内存（刷新复位；关闭再开保留页签与宽度；新运行重置）。
3. **不引入外链**：不新增外部脚本/样式/字体/图片/图标库/CDN/遥测；不放松 CSP；新增代码除既有 DOI `https://doi.org/` 动态构造外不得硬编码 `http(s)://`；不改 `release/` 与 `site/`。
4. **不扩大范围**：本任务（T-91 设计）只写 `design/t-91-workbench-tools.md`；不改产品代码、测试、`site/`、`release/` 与历史设计文档；不顺手修 C-03～C-15 其它项或触控目标（另立任务卡）。
5. **不破坏既有修复与测试**：不删除/弱化 C-01（1024 覆盖不挤压）、C-02（320 紧凑布局）、T-90 交叉定位/搜索/焦点断言与既有测试；规则/契约改动先写失败测试（红线：不删改或弱化测试求绿）；不通过隐藏元素、移除 `inert`、跳过焦点检查换取测试通过。
6. **不编造**：不伪造截图、DOM 读数、用户、Session、测试结果或效率数字；截图只来自真实 Chrome + 本地 fixture / 离线单文件；AC 未运行就写「未运行」。
7. **口径**：不写绝对化或合规认证类结论（不对准确率、验证级别、合规性、辅助技术验收作结论）；不把「测试全绿」写成「用户可用」；G1 Gate 未签核与结构化 0/0 保持；对外动作只由负责人执行。
8. **不做不可逆动作**：不 push `main`、不代开/合并 PR（无凭据时导出 patch/bundle）、不部署、不发帖、不提交比赛。

---

## 8. 截图记录（46 张真实 PNG）

- 目录前缀（本机）：`/workspace/research-harness-tq43y2ri/private/t-91/shots/`；共享盘副本：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-91/shots/`（`private/` 已忽略，不提交仓库）。
- 脚本：`private/t-91/capture.mjs`；探针原始数据：`private/t-91/manifest.json`；生成时间 2026-12-21。
- 全部为 `Page.captureScreenshot` 原始 PNG（未合成、未裁剪、未修图）；`consoleErrors=0`、`pageExceptions=0`。

### 8.1 云端（24 张：每视口 6 张）

| 文件（`{vp}` = `1440x900` / `1024x768` / `768x1024` / `320x640`） | 状态 / 说明 |
|---|---|
| `cloud-entry-wb-empty-{vp}.png` | 入口态打开工作台：证据页**空白**（W-04）、轨迹/产物静态提示；内嵌 348，1024 覆盖 360，768/320 抽屉 |
| `cloud-ws-wb-empty-evidence-{vp}.png` | 工作区空态 · 证据页签（无证据卡，无空态块 —— W-04） |
| `cloud-ws-wb-empty-artifacts-{vp}.png` | 工作区空态 · 产物页签（`尚未导出。完成人工闸门后…` 提示） |
| `cloud-ws-wb-empty-trace-{vp}.png` | 工作区空态 · 轨迹页签（`运行开始后，服务端事件会按 seq 追加…`） |
| `cloud-gate-closed-{vp}.png` | 等待人工闸门 · 工作台关闭：1440 三列 359；1024 两列 340+340 + 决定 692；768 单列 685.3；320 单列 274、`#main` 高 367.4 |
| `cloud-gate-wb-evidence-{vp}.png` | 等待人工闸门 · 工作台打开证据页签：1440 两列 374+374 + 决定 760；1024 覆盖 360 不挤压；768/320 抽屉 + 遮罩（无调宽手柄） |

### 8.2 离线 Harness（22 张）

| 文件 | 状态 / 说明 |
|---|---|
| `offline-welcome-{vp}.png`（4 张） | 离线首屏（未运行）；1440/1024 为内嵌两栏，768/320 为抽屉收起 |
| `offline-ws-wb-empty-artifacts-{vp}.png`（4 张） | 空工作台 · 产物页签：7 行「待生成」+ 顶部提示；1440/1024 可见 `wbResizer`（8px 命中区，`separator`），768/320 隐藏 |
| `offline-ws-wb-empty-evidence-{vp}.png`（4 张） | 空工作台 · 证据与主张页签：`.wb-empty`「证据卡与主张尚未生成…」 |
| `offline-gate-closed-{vp}.png`（4 张） | 等待人工闸门 · 工作台关闭：1440 三列 345.3；1024 两列 317（决定整行 648 在上）；768/320 单列 636 / 262 |
| `offline-gate-wb-evidence-{vp}.png`（4 张） | 等待人工闸门 · 工作台打开证据与主张：1440 两栏 351，决定整行 716 **在下**（W-06）；1024 内嵌 center 432、单列 300；768/320 抽屉 370 / 294.4（`#center` 未 inert，W-05） |
| `offline-gate-wb-resized-{vp}.png`（仅 1440、1024，2 张） | 真实鼠标向左拖 140px：1440 宽 488、center 708、闸门单列 576；1024 宽被钳到 360、center 420、`aria-valuenow=488`（钳制与 ARIA 不一致，W-03） |

### 8.3 关键实测指标（`manifest.json` 摘要）

| 端 / 视口 | 状态 | 指标 |
|---|---|---|
| 云端 1440 | 闸门 · 工作台关闭 | 三列 `359.3×3`；`mainH=579.6`；顶栏溢出 0；`docOverflow=0` |
| 云端 1440 | 闸门 · 工作台打开 | `wb=348`、`center=848`、两列 `374+374` + 决定整行 `760`（y 在上）；无 resizer |
| 云端 1024 | 闸门 · 工作台打开 | 覆盖式 `fixed 360`；`center=780`；顶栏溢出 0；标题宽 `274.2`；两列 `340+340` + 决定 `692`；`center/sidebar inert=true`；遮罩显示；焦点 `btnWbClose`；Esc/遮罩/关闭后焦点 `btnWbToggle` |
| 云端 768 | 闸门 · 工作台打开 | 抽屉 `360`；`center=768`；单列 `685.3`；遮罩/隔离/焦点同上 |
| 云端 320 | 闸门 · 工作台打开 | 抽屉 `294.4`；`#main` 高 `367.4`；单列 `274`；关闭按钮 40×40；遮罩/隔离/焦点同上 |
| 云端 全部 | 页签键盘 | →→→ 循环 evidence→trace→artifacts→evidence；Home/End **无效**（W-02）；面板 `aria-labelledby` 同步、`scrollTop=0` |
| 离线 1440 | 闸门 · 工作台打开 | `wb=348`、`center=848`；两栏 `351×2`，决定整行 `716` 在**下**（W-06）；`resizer` 8×900，ARIA `300/560/348/348 像素`；ArrowLeft 332 / Shift+Right 396 / Home 300 / End 560 / Enter 348 / 双击 348 / 拖动 488 / 拖回 300 全部同步；storage 0 |
| 离线 1024 | 闸门 · 工作台打开 | 内嵌 `center=432`、`wb=348`、单列 300；`End` 报 560 实际 359；拖宽报 488 实际 360（W-03） |
| 离线 768 / 320 | 闸门 · 工作台打开 | 抽屉 `370` / `294.4`；resizer 隐藏；`center` 无 inert（W-05）；遮罩显示；焦点 `btnWbClose`；Esc/遮罩/关闭回 `btnWbToggle` |
| 离线 全部 | 页签键盘 | →→ / End / Home / ← 全部正确并回绕；焦点随选中；面板 `aria-labelledby` 同步 |
| 离线 重置演示 | 重置后 | 页签回 `artifacts`；宽度回 348 |

### 8.4 未覆盖 / 不能从截图证明的项

- 截图是**现状走查**；本规格中的云端调宽手柄、Home/End、统一空态、离线 1024–1199 覆盖式、离线 `#center` inert、统一回焦等均**尚未实现**，实现后需另拍 `cloud-resizer-*` / `offline-*` 新图并登记到 `private/`，不能用本组截图冒充实现验收。
- `prefers-reduced-motion`、触屏/手写笔拖动、真实读屏/辅助技术、真实外网检索与模型返回未在本轮实测；合成边界（1200 视口、1366 笔记本、560px 宽下闸门列）由单测/脚本覆盖，不能写成真实用户数据。
- 真实浏览器地址栏/缩放/系统字体导致的像素差未测；不把本机会话（`file://` 与 `127.0.0.1` fixture）等同于公开部署环境。

---

## 9. 测试计数与验证（本任务只读；基线 2026-12-21）

| 检查 | 结果 | 输出文件 |
|---|---|---|
| `npm test`（`tests/unit/*.test.js` + `tests/redteam/*.test.js`） | **294 / 294 通过**（fail 0；约 36.6s） | `private/t-91/npm-test.out` |
| `npm run check` | **ok**：`filesScanned=290`、`privacyFindings=0`、dataSource 3 文件校验通过、`problems=[]` | `private/t-91/check.out` |
| `npm run privacy` | **ok**：`filesScanned=290`、`findings=[]` | `private/t-91/privacy.out` |
| `node scripts/cloud_ui_smoke.mjs` | **79 / 79 通过**（`mode=chrome-fixture`，fail 0） | `private/t-91/cloud_ui_smoke.out` |
| T-91 走查脚本 `private/t-91/capture.mjs` | 46 张 PNG；`consoleErrors=0`、`pageExceptions=0`；storage 0 | `private/t-91/manifest.json` |
| T-91 AC-01…AC-28（本规格） | **未运行**（规格未实现；需按 §5 先写失败测试） | — |
| 其它（`release_smoke.mjs`、`g1_material_check`、全量红队 Chrome 脚本） | **未跑**（本任务只读设计，未改产品/测试） | — |

---

## 10. 遗留风险与边界

1. **未实现即风险**：本任务只出规格；W-01～W-16 仍存在。云端调宽、Home/End、空态、离线 1024–1199 覆盖式、离线 `#center` inert、统一回焦与闸门两栏顺序需后续工程任务卡实现并过红队/负责人 Gate。
2. **离线改动面**：离线 `src/ui/app.js`/`styles.css` 同时产出 `release/study-agent.html`（legacy）与 `release/study-agent-harness.html`；1024–1199 改覆盖式、宽度 360、`#center` inert、闸门 DOM 顺序调整会影响既有红队断言与材料指纹（如 `tests/redteam/g1-ui-chrome.redteam.mjs` 的 `C.1023-breakpoint-mobile-drawer-no-resizer`、`t22a-screenreader-semantics-selftest.mjs` 的 resizer 断言、`scripts/release_smoke.mjs` 的 768 抽屉 370px 注释）。实现必须按「先改契约/失败测试 → 实现 → 复验」推进，不得弱化断言。
3. **云端既有断言的兼容**：`scripts/cloud_ui_smoke.mjs` 的 `cloud-workbench-tabs-toggle`（3 页签）、`cloud-workbench-live-counts`（`artifactsCount==='0'`）、`c01-*` 几何断言与 T-90/AC 断言需保持；新增 `Home/End`、手柄、空态、统一回焦只做**追加**断言。
4. **ARIA 与视口钳制**：离线现实现把逻辑宽度直接写入 `aria-valuenow`（1024/1200 时与实际宽度不符，W-03）；若实现只改 CSS 不改 ARIA，会留下可访问性/测试不一致。需在 resize 与键盘/拖动后统一由「有效宽度」写入。
5. **模式切换焦点**：1024↔1200 切换时工作台从覆盖式变回内嵌（或反向），焦点可能因 `display`/`fixed` 变化落到 body；需 AC-16 覆盖测试并保留回焦兜底。
6. **拖拽在真实设备**：本轮仅 headless 鼠标事件；触屏/手写笔、浏览器缩放、iframe/移动浏览器地址栏收缩未测；在 1024–1199 不提供调宽可规避触控拖动风险。
7. **T-90 与 T-91 交互**：调宽不得清除 `state.crosslink`、返回条、搜索词或卡片高亮；宽变触发重排时 `#wbPanel` 滚动位置与焦点不应跳变（需回归 T-90 AC-23/AC-29）。离线 1024–1199 改覆盖式后，T-90 云端 1024 交叉跳转的「主区保持打开/不挤压」语义需在离线对齐时复核（离线现有 `selectClaim` 行为与云端不同，另立差异记录）。
8. **口径**：本规格与截图均为内部设计走查；G1 Gate 仍未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0/0；未做真人测试、未做辅助技术实测、未做公开部署；不得把任何截图或测试计数写成用户可用或对外验收结论。后续对外材料仍由负责人确认。
