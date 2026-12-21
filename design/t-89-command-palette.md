# T-89 · 云端 ⌘K 命令面板规格 + 命令面板审计清单

> 任务：**T-89**（产品设计 · 并行审计与规格；只写 `design/t-89-*.md`，不改产品代码、测试、`site/` 与历史设计文档）  
> 日期：2026-12-21；基线 `main` `6b83fdd`（T-88 合并后）  
> 现状：**云端没有命令面板**（`web/template.html` 无命令按钮/面板；`web/app.js` 无 palette 逻辑）；**离线 Harness 已有** `⌘K` 面板（`src/ui/harness.js` + `src/ui/harness.css` + `src/ui/harness-template.html:50`）。本文是云端规格（**未实现**）＋离线现状审计。  
> 口径：内部设计规格；不是真人测试；G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 = **0/0**；不编造用户、Session、截图或数据；不写绝对化/合规类结论。完整视觉走查见 [t-89-visual-audit.md](t-89-visual-audit.md)。  
> 边界：不新增业务能力/接口/路由；只把云端**已有动作**做成键盘入口；不改离线命令面板的实现（离线改进项列清单交工程评估）。

---

## 1. 审计清单（问题 / 证据 / 级别 / ROI）

### 1.1 云端缺少 ⌘K 入口（规格驱动）

| ID | 问题 | 证据 | 级别 | ROI |
|---|---|---|---|---|
| CP-01 | 云端无命令面板与顶栏入口：离线顶栏有 `⌘K 命令`（`SHOTS-O/offline-palette-1440x900.png`），云端顶栏只有隐私/工作台/配额（`SHOTS-C/cloud-entry-1440x900.png`、`cloud-gate-card-1440x900.png`） | `web/template.html` 44-58（顶栏无命令按钮）；`audit.json` cloud.entry1440.tabOrder 无 palette 触发 | P1（一致性/效率） | 高 |
| CP-02 | 云端与离线同源动作已存在但仅鼠标可达：运行、暂停展示、工作台三页签、导出、新建、隐私、闸门（`btnCloudRun` / `btnPauseDisplay` / `wbTab*` / `btnCloudExport` / `btnNewRun` / `btnPrivacy*` / `#gateSection`） | `web/template.html` 55-56、121-122、186-190、229-233；`web/app.js` 2516-2630 | P1 | 高 |
| CP-03 | 抽屉打开后焦点在背景、关闭后离屏按钮可被 Tab 聚焦（若面板打开/关闭要内嵌到同一焦点管理体系，必须先补齐） | `audit.json` cloud.sidebarDrawer320 / wbDrawer320 / entry320.closedDrawerFocus；`web/app.js` 801-816、2577-2587；详见 visual-audit C-03 | P1 | 高 |

### 1.2 离线现有命令面板（`src/ui/harness.js`）审计

实拍：`SHOTS-O/offline-palette-1440x900.png`、`offline-palette-1024x768.png`、`offline-palette-320x640.png`、`offline-palette-320x720.png`、`offline-palette-noresult-{vp}.png`。探针：`audit.json` offline.palette1440 / palette320。

| ID | 问题 | 证据 | 级别 | ROI |
|---|---|---|---|---|
| OP-01 | 无结果/结果数量不播报：`#hpList` 无 `aria-live`；输入过滤后结果数变化无 live region；空态只显示文本「没有匹配的命令」/「当前状态下没有可执行命令」 | `audit.json` offline.palette1440.noResult（`ariaLive:null`）；`src/ui/harness.js` 121-134 | P2 | 中 |
| OP-02 | `aria-expanded="true"` 写死在输入框上（无结果时仍为 true；关闭后整个面板隐藏所以不可见） | `src/ui/harness.js:56`；`audit.json` offline.palette1440.noResult（`active:null`） | P2 | 低 |
| OP-03 | 关闭按钮 `#hpClose` 为 26×26（<40 触控）；320×640 面板高 538px 能放下，但页脚隐藏品牌只剩快捷键、字号 9.5px | `audit.json` offline.palette1440.info/palette320.info、targets；`src/ui/harness.css:626-631,656-658,901-902` | P2 | 中 |
| OP-04 | 搜索命中规则为子串（label→keys→hint），无拼音/模糊；输入为 `闸门` 时命中 1 条且高亮 2 处；`Enter`/`↑↓`/`Esc`/`Tab` 循环通过；打开时 `#app` `inert` + `aria-hidden=true`、Esc 后恢复 | `audit.json` offline.palette1440.searchGate / arrowNav（before 0→down 1→up 0→wrap 8）/ tabWalk（`hpClose↔hpInput`）/ escClosed=true | —（现状通过，云端对齐） | — |
| OP-05 | 面板结构/文案：`role=dialog aria-modal=true aria-labelledby=hpTitle aria-describedby=hpDesc`；输入 `role=combobox aria-controls=hpList aria-autocomplete=list`；项 `role=option aria-selected`；分组仅在无查询时显示；footer 提示 `⌘K / Ctrl K 打开 · Esc 关闭` | `src/ui/harness.js` 54-58、137-165；`audit.json` offline.palette1440.info（9 条可用、4 分组、listFits=true、dialog 620px、top 81px） | —（现状通过，云端对齐） | — |
| OP-06 | 命令集面向离线：含「单步推进（演示辅助）/重置演示/载入内置演示/快速画像（本地 CSV）」；云端**不得**照搬演示/调试命令 | `src/ui/harness.js` 7-20；`audit.json` offline.palette1440.info.labels | —（规格边界） | — |

> 离线面板未发现 P0/P1 问题；OP-01/02/03 建议工程在后续离线 wave 评估，本轮不改离线。

### 1.3 复用自视觉走查的相关问题（影响面板设计与验收）

| ID | 摘要 | 证据 | 级别 | ROI |
|---|---|---|---|---|
| C-04 | 云端内部枚举泄露（`FRAME/HUMAN_GATE/step_started` 等）→ 面板不得再展示这些枚举，且命令执行后的状态词需与中文化映射一致 | visual-audit §4.7；`audit.json` cloud.gate1440.enums | P1 | 高 |
| C-10 | 焦点轮廓偏淡（全局 2.92:1、主按钮 2.21:1）→ 面板输入框/选项/关闭按钮需实色 2px 焦点环 | visual-audit §4.11；`web/styles.css:759,1125` | P2 | 中 |
| C-09 | 触控目标 <40px → 面板新增入口/关闭/选项在移动端必须 ≥40–44px | visual-audit §4.13；`audit.json` targets | P2 | 中 |
| C-01 | 1024/1440 工作台打开时顶栏被挤压 → 新增“命令”按钮会进一步挤占顶栏，必须同时做顶栏收敛（≤720 只留图标） | visual-audit §4.10；`SHOTS-C/cloud-gate-wb-evidence-1024x768.png` | P1 | 高 |

---

## 2. 云端 ⌘K 规格

### 2.1 目标与非目标

- **目标**：为云端增强（`/cloud`）提供与离线同语言、同键盘模型的命令面板；只调用**现有动作**，打开/关闭/筛选/执行全部可用键盘完成；桌面 `⌘K` / `Ctrl K` 与顶栏按钮、移动端顶栏入口均可打开。
- **非目标**：不新增接口、不改闸门语义、不改导出格式、不引入模型调用、不增加演示/调试命令（不照搬离线「单步/重置演示/内置演示/快速画像」）、不替换现有按钮/页签/弹窗、不改变 `keyModal` 焦点陷阱与 `#app` 结构语义。
- **前置依赖**：C-03（移动抽屉焦点管理）与 C-01（顶栏收敛）建议同一任务卡或先修；若分拆，面板自身必须满足 §2.7 的焦点隔离，不依赖抽屉修复。

### 2.2 入口与触发

| 项 | 规格 |
|---|---|
| 顶栏按钮 | 新增 `#btnCloudCmd`（`type="button"`，`aria-haspopup="dialog"`，`aria-controls="cloudCmdPalette"`，`aria-expanded="false"`，`title="命令面板（Ctrl/⌘ K）"`）；位置在顶栏右侧、`#btnPrivacyTop` 之前（与离线 `#btnHarnessCmd` 语义一致）。桌面显示 `⌘K` 键帽 + 「命令」；≤720 只留 16×16 线性图标（`aria-label="打开命令面板"`），触控 40×40（移动），桌面最小 32×32。 |
| 快捷键 | `window` 捕获阶段监听 `keydown`：`(e.key === 'k' || 'K') && (e.metaKey || e.ctrlKey) && !e.altKey && !e.isComposing`。命中时 `preventDefault()` 并切换开/关。在输入框/文本域内同样生效（与离线一致）。 |
| 不抢占场景 | `#keyModal` 打开时不打开（或先关闭 Key 弹窗再打开，二选一需实现固定并写断言）；`e.isComposing` 为真时忽略；不拦截复制/粘贴/撤销等浏览器组合键；`Meta+Shift+K` 等未定义组合不处理。 |
| 关闭 | `Esc`、点击遮罩（仅 `e.target === backdrop`）、点击关闭按钮、再次按 `⌘K`/`Ctrl K`、`Enter` 执行命令（执行即关闭）。 |
| 焦点返回 | 打开时记录 `lastFocus = document.activeElement`；关闭时若 `lastFocus` 仍在文档中且可见则 `focus()`，否则回退到 `#btnCloudCmd`。执行类命令若把焦点移到目标（如聚焦输入框、打开工作台），按 §2.6 不再强行拉回。 |
| 移动端入口 | ≤1023 仍显示同一个 `#btnCloudCmd`（位于顶栏第一行右侧，40×40）；打开后为全屏 sheet（§2.8）。移动端侧栏/工作台抽屉打开时若按 ⌘K（外接键盘），先关闭抽屉再打开面板，避免三层叠加。 |

### 2.3 命令分组与命名

分组顺序固定：**运行 → 工作台 → 会话 → 导航**。无查询时显示分组标题；有查询时隐藏分组标题（与离线一致），结果按相关度排序。命名遵循「动词 + 对象」，中文主标签 ≤10 字，hint ≤24 字。

| id | 分组 | 标签（动态） | hint | keys（搜索别名） | 可用条件 | 执行动作（现有入口） |
|---|---|---|---|---|---|---|
| `run-start` | 运行 | 开始云端研究 | 进入工作区并填写研究问题 | 开始 进入 研究 start enter workspace | 入口态且 Key 已配置 | 复用 `#btnPrimaryAction`（若未配置 Key 则此命令不可用，见 `key-config`） |
| `run-go` | 运行 | 运行 / 重新运行 | 提交当前问题，开始云端流程 | 运行 重试 开始 run retry | 工作区可见且 `#btnCloudRun` 未禁用 | `#btnCloudRun.click()` |
| `run-pause` | 运行 | 暂停展示 / 继续展示（按 `state.displayPaused` 切换） | 仅暂停前端滚动与播报，不停止服务端 | 暂停 继续 展示 pause resume | 工作区可见且 `#btnPauseDisplay` 可见 | `#btnPauseDisplay.click()` |
| `run-reconnect` | 运行 | 立即重连 | 重连事件流并补齐缺失事件 | 重连 连接 reconnect | `#reconnectBanner` 可见 | `#btnReconnectNow.click()` |
| `wb-evidence` | 工作台 | 打开工作台 · 证据 | 查看真实来源证据卡（标题/作者/DOI/摘要/局限） | 证据 来源 证据卡 evidence sources | 始终（入口/工作区）；工作台可用 | `openWorkbench('evidence')`（等价 `[data-open-wb="evidence"]`） |
| `wb-trace` | 工作台 | 打开工作台 · 轨迹 | 按 seq 查看运行事件与未解决缺口 | 轨迹 日志 事件 trace log | 始终 | `openWorkbench('trace')` |
| `wb-artifacts` | 工作台 | 打开工作台 · 产物 | 查看导出文件与下载按钮 | 产物 导出 下载 artifact files | 始终 | `openWorkbench('artifacts')` |
| `wb-close` | 工作台 | 收起工作台 | 关闭右侧工作台抽屉 | 收起 关闭 工作台 close workbench | 工作台已打开（桌面 `state.wbOpen` 或移动 `state.mobileWbOpen`） | `closeWorkbench()` |
| `session-new` | 会话 | 新建研究 | 返回入口并清空当前问题/上下文 | 新建 重置 返回 new reset | `#btnNewRun` 可见 | `#btnNewRun.click()`（等同现有按钮行为，提示中写明清空） |
| `key-config` | 会话 | 配置模型 Key | 在服务端会话中保存并验证模型 Key | key 密钥 配置 模型 | Key 未配置或入口态 `#btnOpenKeyFromStatus`/`#btnPrimaryAction` 可见 | `#btnOpenKeyFromStatus.click()`；入口未配置时回退 `#btnPrimaryAction.click()` |
| `export-run` | 会话 | 导出研究档案 / RunBundle / 云端补充 | 生成 3 个文件并在工作台产物页签显示 | 导出 档案 定稿 export dossier bundle | `#btnCloudExport` 可见且未禁用（无 open blocker） | `#btnCloudExport.click()` |
| `privacy-toggle` | 会话 | 打开隐私与数据流向 / 收起隐私与数据流向（按面板是否展开） | 查看发送范围、留存、Key 安全与敏感提醒 | 隐私 数据 流向 privacy | 对应触发按钮可见（`#btnPrivacyTop` 或 `#btnPrivacyComposer` / `#btnPrivacyEntry`） | 点击当前可见的隐私触发按钮；打开后把焦点移到 `#privacyDetails` 标题或收起按钮 |
| `nav-gate` | 导航 | 处理人工闸门 | 跳到阻断摘要与你的决定（等待拍板时可用） | 闸门 阻断 审稿 决定 gate blocker | `#gateSection` 可见且存在待处理阻断或处于 waiting_human | 把 `#main` 滚动到 `#gateSection` 顶部，聚焦首个未处理发现的第一个动作按钮（无发现时聚焦 `#decisionForm` 内首个可聚焦控件） |
| `nav-focus` | 导航 | 聚焦研究问题输入框 | 回到底部 Composer 继续提问 | 输入 问题 聚焦 focus question | `#cloudQuestion` 可见 | `#cloudQuestion.focus()` + 滚动可见 |
| `nav-main` | 导航 | 跳到主内容 | 聚焦内容区（跳过侧栏与顶栏） | 主内容 跳转 main skip | `#main` 存在 | 给 `#main` 临时 `tabindex="-1"` 后 `focus({preventScroll:false})`（与 `skip-link` 目标一致） |

> 说明：`key-config` 与 `run-start` 在入口未配置 Key 时互斥提示；`#btnCloudRun` 在运行中禁用 → `run-go` 不出现；`export-run` 仅在人工闸门全部处理后可执行。**不包含**离线的「载入内置演示 / 快速画像 / 单步推进 / 重置演示」。

### 2.4 可用性与刷新

- 沿用离线模型：`resolveTarget()` 检查存在 + 非 hidden + 计算样式非 none/hidden + 有尺寸 + 非 disabled；云端优先用 `state`（`view` / `keyConfigured` / `streamActive` / `wbOpen` / `mobileWbOpen` / `displayPaused` / `snapshot.run.status`）决定可用性，再用 DOM 可见性兜底。
- 默认只显示**当前可用**命令（与离线一致）；无查询时分组内命令全部可用；结果数为 0 时按 §2.9 显示空态。
- 面板打开期间，`MutationObserver` 观察 `#app` 的 `childList/subtree/attributes(class,disabled,hidden,aria-expanded)` + `state` 变更后调用 `refresh()`：重新计算可用命令并渲染，**不改输入框值、不移动焦点、不重置选中项索引超出范围时钳制到末项**；若当前选中项变为不可用，选中索引保持在同一位置（或末项）。
- 执行前再次校验可用性；不可用则忽略并保留面板（与离线 `execute()` 一致）。

### 2.5 搜索与排序

1. 查询 `q = input.value.trim().toLowerCase()`；空查询 → 按固定分组与表内顺序展示全部可用命令。
2. 非空：在 `label + ' ' + hint + ' ' + keys` 中做不区分大小写的子串匹配（中文按字符、英文按小写；不做拼音/模糊）。包含 `q` 才命中。
3. 排序：`rank 0` = `label` 含 `q`；`rank 1` = `keys` 含 `q`；`rank 2` = 仅 `hint` 含 `q`；同 rank 按表内顺序稳定排序。
4. 高亮：对 `label` 与 `hint` 中所有命中片段包 `<mark class="cp-hit">`（`textContent` 构建，禁止 `innerHTML` 拼接用户输入）；命中片段参与 `aria-activedescendant` 所在选项文本。
5. 过滤后隐藏分组标题；结果列表顺序即键盘顺序。

### 2.6 键盘模型

| 按键 | 行为 |
|---|---|
| `⌘K` / `Ctrl K` | 开/关面板（捕获阶段；`isComposing` 忽略）。 |
| `↑` / `↓` | 在可见结果间循环移动选中项（首项再上到末项、末项再下到首项）；同步 `aria-selected`、`aria-activedescendant`、`scrollIntoView({ block: 'nearest' })`；无结果时不报错。 |
| `Home` / `End` | 可选：跳首项/末项（P2）。 |
| `Enter` | 执行当前选中项并关闭；无选中项（无结果/空态）时不动作；`isComposing` 为真时不执行（中文输入法候选确认）。 |
| `Esc` | 关闭并按 §2.2 回焦；阻止事件继续冒泡到抽屉/弹窗 Esc 处理。 |
| `Tab` | 焦点陷阱：输入框 ↔ 关闭按钮（与离线一致；选项 `tabIndex=-1` 靠 `aria-activedescendant`）。Shift+Tab 反向。 |
| 鼠标 | `mouseenter` 更新选中项；点击选项执行；点击遮罩关闭；关闭按钮关闭。 |
| 打开时 | 保存 `lastFocus`；清空输入、选中 0、渲染、`input.focus()`（`setTimeout 0` 或 `requestAnimationFrame` 后，确保移动端键盘弹出前不抢焦点失败）。 |

### 2.7 焦点陷阱与返回（隔离模型）

1. 打开：`#app.setAttribute('inert', '')`、`#app.setAttribute('aria-hidden', 'true')`，同时 `#scrim` 若显示则保持遮罩视觉；面板容器（`#cloudCmdPalette`）作为 `document.body` 直接子元素，位于 `#app` 之外（与离线 `harnessPalette`、云端 `#keyModal` 同构）。
2. 面板内可聚焦顺序：`#cloudCmdInput` → `#cloudCmdClose` → 回绕；文档层 `document.addEventListener('keydown', trap)` 在面板打开时拦截 `Tab`/`Shift+Tab`（不可依赖输入框自身的 `keydown` 覆盖全部路径）。
3. 关闭：移除 `inert` 与 `aria-hidden`；若 `restoreFocus !== false`，回焦 `lastFocus`（仍在文档且可见）否则 `#btnCloudCmd`。
4. 执行（`execute(cmd)`）：先关闭（`restoreFocus:false`），再执行；执行后由动作决定焦点：
   - `nav-focus` → `#cloudQuestion.focus()`；
   - `nav-gate` → 首个发现的 `[data-gate-action]` 或 `#decisionForm` 内首个可聚焦控件；
   - `nav-main` → `#main`；
   - `wb-*` → 桌面聚焦新激活的 `#wbTabEvidence|Trace|Artifacts`；移动端 `openWorkbench(tab)` 后聚焦 `#btnWbClose`，并启用与离线一致的抽屉 `trapTabKey` + `inert`（依赖 C-03 修复；未修前至少聚焦到激活页签）；
   - `privacy-toggle` → `#btnPrivacyClose`（展开时）或原触发按钮（收起时）；
   - `run-pause` / `run-go` / `export-run` 等动作按钮 → 保持浏览器默认（按钮仍可见时回到被点击元素），不强制盖住状态播报；
   - `key-config` → 交给 `openKeyModal(trigger)` 现有焦点逻辑（焦点落 `#keyInput`）。
5. 与 `#keyModal` 互斥：打开面板前若 `#keyModal` 可见则不打开；若面板打开期间 `#keyModal` 被其他路径打开（不应发生）则先关闭面板。面板与导出/隐私无弹窗冲突（云端无导出弹窗）。

### 2.8 移动端入口与布局（320×640 / 320×720 必须成立）

- 顶栏：≤720 时 `#btnCloudCmd` 只显示 16×16 图标（与 `#btnWbToggle` 图标一致），按钮 40×40（≤480 可用 40×40，建议 44×44）；与 `#btnMobileAgents`、标题、`#btnWbToggle` 同行；第二行保留状态 chip 与隐私链接（配合 C-01 顶栏收敛，避免 320 溢出）。
- 面板：固定定位 sheet，`left: 8px; right: 8px; top: 12px; max-height: calc(100dvh - 24px)`，宽度自适应（320 下约 304px）；内部纵向 flex：头部（标题 + 关闭 44×44）→ 输入（高 44）→ 列表（`flex:1; min-height:0; overflow-y:auto`）→ 页脚（≤480 隐藏品牌与长提示，仅保留「Esc 关闭」或整行隐藏）。
- 列表项：最小高度 44px，padding `8px 10px`；label 13px/1.4、hint 11px/1.45 单行省略；分组标题 10px。
- 遮罩：`position: fixed; inset: 0; background: rgba(24,24,27,0.28); backdrop-filter: blur(6px)`；`z-index: 60`（高于 `#workbench` z45、`#sidebar` z40、`#scrim` z35；低于 toast 层则按现有层级保持 toast 可见）。
- 键盘弹出/短视口：列表可内部滚动，输入框不被推到屏幕外；`env(safe-area-inset-bottom)` 计入底部 padding。
- 不新增外部资源；不使用外部字体；动画遵循 `prefers-reduced-motion: reduce`（直接无动画）。

### 2.9 空态 / 无结果态文案

| 场景 | 主文案 | 辅助文案 | 说明 |
|---|---|---|---|
| 查询无匹配（`available` 也为 0） | 没有匹配的命令 | 试试：运行、暂停、工作台、导出、隐私 | 与离线主文案一致；清空输入恢复全部 |
| 查询看似匹配但当前状态都不可用 | 当前状态下没有可执行命令 | 等待人工闸门时可处理闸门；需要 Key 时可配置模型 Key | 与离线「当前状态下没有可执行命令」对齐；不暴露不可用命令的禁用按钮 |
| 无查询且零可用命令（极端：如页面异常） | 当前没有可执行命令 | 请刷新页面或检查云端服务状态 | 防御文案 |
| 正常无查询 | 不显示空态 | — | 至少应有导航/工作台命令 |

- 空态容器：`.cp-empty`（主文案）＋ `.cp-empty-hint`（辅助文案），不带 `role=option`，不写入 `aria-activedescendant`；输入框移除 `aria-activedescendant`。

### 2.10 aria-live 与语义

| 元素 | 语义/属性 |
|---|---|
| 容器 `#cloudCmdPalette` | `.cp-backdrop`，`hidden` 切换；`mousedown` 仅点自身关闭 |
| 对话框 `.cp-dialog` | `role="dialog"` `aria-modal="true"` `aria-labelledby="cloudCmdTitle"` `aria-describedby="cloudCmdDesc"` |
| 标题 `#cloudCmdTitle` | `云端命令`（与离线「Harness 命令」对应） |
| 说明 `#cloudCmdDesc` | `Esc 关闭 · ↑↓ 选择 · Enter 执行` |
| 关闭 `#cloudCmdClose` | `type="button"` `aria-label="关闭命令面板"`，40×40 桌面 / 44×44 移动 |
| 输入 `#cloudCmdInput` | `type="text"` `role="combobox"` `aria-expanded="true"`（打开期间；关闭时销毁/隐藏容器） `aria-controls="cloudCmdList"` `aria-autocomplete="list"` `aria-label="搜索云端命令"` `placeholder="搜索命令：运行、暂停、工作台、导出…"` `autocomplete="off"` `spellcheck="false"`；有结果时 `aria-activedescendant="cloud-cmd-opt-N"`，无结果移除 |
| 列表 `#cloudCmdList` | `role="listbox"` `aria-label="可用命令"`（**不**加 `aria-live`，播报交给下一行） |
| 分组标题 | `<div class="cp-group" role="presentation">`（不进入选项计数） |
| 选项 | `<button type="button" role="option" id="cloud-cmd-opt-N" aria-selected="true|false" tabindex="-1">`；内部 label + hint + 右侧 `↵`（`aria-hidden="true"`） |
| 状态播报 `#cloudCmdStatus` | `class="sr-only" role="status" aria-live="polite" aria-atomic="true"`；每次渲染后写入：有查询且结果 N>0 → `找到 N 条命令`；空结果 → `没有匹配的命令`；仅不可用 → `当前状态下没有可执行命令`；无查询 → `可用命令 N 条`（防抖 150ms 或每输入一次直接写，避免与输入法冲突） |
| 页脚 `.cp-foot` | `Study Agent · 云端增强` + `<kbd>⌘K</kbd> / <kbd>Ctrl K</kbd> 打开 · <kbd>Esc</kbd> 关闭`（移动端按 §2.8 精简） |

> 说明：以上为设计与脚本可验证的语义属性，不构成无障碍认证；仍建议后续做键盘-only 人工走查。

### 2.11 视觉 tokens（沿用云端白底墨色细边，8pt 节奏）

| 元素 | 规格 |
|---|---|
| 遮罩 | `rgba(24,24,27,0.28)` + `backdrop-filter: blur(6px)`；`z-index: 60` |
| 对话框 | `#FFFFFF`；`border: 1px solid #E6E6EA`；`border-radius: 14px`；`box-shadow: var(--shadow-md)`（`0 12px 32px rgba(24,24,27,.10), 0 1px 2px rgba(24,24,27,.04)`） |
| 尺寸 | 桌面 `width: min(620px, calc(100vw - 32px))`；`margin-top: 12vh` 居中；`max-height: min(72vh, 640px)` |
| 间距 | 头部 padding `12px 16px 8px`；输入区 `8px 12px 12px`；列表 `8px 8px`；选项 padding `8px 10px`、gap `2px`；页脚 `8px 16px` —— 均为 4/8 的倍数 |
| 字体 | 标题 `13px/1.4 700 #18181B`；说明 `10.5px/1.45 mono #5F5F6A`；输入 `13px/1.5 #18181B`；选项 label `13px/1.4 600 #18181B`；hint `11px/1.45 #5F5F6A`；分组 `10px/1.3 700 letter-spacing .10em #5F5F6A`；页脚 `10px mono #5F5F6A` |
| 圆角 | 对话框 14px；输入 10px；选项 8px；`kbd` 5px；`mark` 3px |
| 选中/悬停 | 选项 hover `#F4F4F5`；`[aria-selected="true"]` `#F4F4F5` + `1px solid rgba(24,24,27,0.16)`；`mark.cp-hit` `rgba(24,24,27,0.12)` + `#18181B` |
| 焦点 | `:focus-visible { outline: 2px solid #18181B; outline-offset: 2px }`（输入框 `outline: none` 但 `border-color:#18181B; box-shadow: 0 0 0 3px rgba(24,24,27,0.08)`，与 Composer 一致）；不使用 C-10 的低 alpha 轮廓 |
| 图标 | 顶栏命令按钮 16×16 线性 `stroke-width 1.5`（与 `#btnWbToggle` 同规格）；关闭按钮 16×16；`↵` 10px mono |
| 动效 | 允许 `opacity 120ms ease` 淡入；`prefers-reduced-motion: reduce` 下 `animation:none; transition:none`（与云端全局规则一致） |
| 暗色/主题 | 仅浅色（`color-scheme: light`）；不新增外链资源 |

### 2.12 与离线命令面板对齐

| 维度 | 离线 `src/ui/harness.js`（现状） | 云端规格（目标） |
|---|---|---|
| 入口 | 顶栏 `#btnHarnessCmd`（`⌘K` 键帽 + 「命令」） | 顶栏 `#btnCloudCmd`（同位置/同样式；≤720 仅图标） |
| 快捷键 | `⌘K` / `Ctrl K`（捕获，切换开/关） | 同；额外忽略 `isComposing`、Key 弹窗互斥 |
| 分组 | 运行 / 工作区 / 演示辅助 / 导航 | 运行 / 工作台 / 会话 / 导航（**无演示辅助**） |
| 命令 ID 语义 | `run/pause/demo/quick/new/workbench/gate/export/step/reset/focus/stream` | `run-start/run-go/run-pause/run-reconnect/wb-evidence/wb-trace/wb-artifacts/wb-close/session-new/key-config/export-run/privacy-toggle/nav-gate/nav-focus/nav-main` |
| 相同动作命名 | 运行 / 继续、暂停、新建研究、切换工作台、处理人工闸门、导出/定稿、聚焦研究问题输入框、跳到主内容 | 保持相同中文词根（运行 / 重新运行、暂停展示 / 继续展示、新建研究、处理人工闸门、导出研究档案 / RunBundle / 云端补充、聚焦研究问题输入框、跳到主内容）；工作台拆成三页签命令以对应 T-88 |
| 搜索/高亮 | 子串 + rank(label→keys→hint) + `mark.hp-hit` | 同（`.cp-hit`）；隐藏分组标题 |
| 键盘 | ↑↓ 循环、Enter、Esc、Tab 在 input↔close 循环 | 同，另明确 Home/End 可选与 IME 保护 |
| 焦点隔离 | `#app.inert` + `aria-hidden`；关闭回焦 `lastFocus` | 同；执行后按 §2.7 定向聚焦 |
| aria-live | 无（OP-01） | 新增 `#cloudCmdStatus` `role=status aria-live=polite` 播报结果数/空态 |
| 无结果文案 | 没有匹配的命令 / 当前状态下没有可执行命令 | 同主文案 + 辅助提示（§2.9） |
| 触控/移动 | 320 可放下（538px），关闭 26px（OP-03） | 移动 sheet，关闭/选项 ≥44px，页脚精简 |
| 视觉 | 白底细边 + 黑字 + mono 辅助 | 同语言 + 云端 token（14px 圆角、`--shadow-md`） |

---

## 3. 验收判据（建议新增测试，实现时逐条断言）

> 规则：先写失败测试/规格断言再改实现；不删改既有断言求绿；测试通过 ≠ 用户可用；本规格不改变闸门/导出语义。建议在 `scripts/cloud_ui_smoke.mjs` 增加 `cloud-cmds-*` 检查，并在 `tests/unit/t29b-web-build.test.js` 增补 DOM id 清单。

| 编号 | 判据（可在 Chrome/CDP 断言） | 覆盖视口 |
|---|---|---|
| AC-01 | 顶栏存在 `#btnCloudCmd`：`aria-haspopup="dialog"`、`aria-controls="cloudCmdPalette"`、`aria-expanded` 随开关切换；入口与工作区均可见；≤720 仅图标且按钮 ≥40×40 | 1440 / 1024 / 320×640 / 320×720 |
| AC-02 | 点击按钮或按 `Ctrl K` / `⌘K` 打开；再按一次关闭；焦点落 `#cloudCmdInput` | 1440 / 320 |
| AC-03 | 打开时 `#app` 有 `inert` 与 `aria-hidden="true"`；关闭后两者移除 | 1440 / 320 |
| AC-04 | 入口态（已配置 Key）命令含「开始云端研究」；工作区态含「运行 / 重新运行」与工作台三命令；**不含**「内置演示 / 快速画像 / 单步 / 重置演示」 | 1440 |
| AC-05 | 入口未配置 Key 时含「配置模型 Key」且不含「开始云端研究」；Key 弹窗打开时按 `⌘K` 不叠加打开面板 | 1440 |
| AC-06 | 等待人工闸门时含「处理人工闸门」，执行后 `#main` 滚动到 `#gateSection` 且焦点进入首个发现动作控件 | 1440 / 320 |
| AC-07 | 运行中「暂停展示」切换为「继续展示」并 `aria-pressed` 同步；`#btnCloudRun` 禁用时无「运行 / 重新运行」 | 1440 |
| AC-08 | 导出可用时含「导出研究档案 / RunBundle / 云端补充」；完成后执行会生成 3 个导出文件并打开产物页签（与现有导出断言不冲突） | 1440 |
| AC-09 | 搜索「闸门」只保留「处理人工闸门」且 `mark.cp-hit` 高亮命中片段；分组标题隐藏；`aria-activedescendant` 指向唯一选中项 | 1440 |
| AC-10 | 搜索 `zzzz` 显示「没有匹配的命令」+ 提示；`#cloudCmdStatus` 文本为「没有匹配的命令」；输入框无 `aria-activedescendant` | 1440 / 320 |
| AC-11 | `↑/↓` 循环（首项上→末项、末项下→首项），`aria-selected` 仅 1 项为 true | 1440 |
| AC-12 | `Enter` 执行选中项并关闭；`isComposing` 期间按 Enter 不执行 | 1440 |
| AC-13 | `Esc` 关闭并回焦打开前元素（例如 `#btnCloudCmd` 或 `#cloudQuestion`）；点击遮罩关闭；点击面板内部不关闭 | 1440 / 320 |
| AC-14 | 焦点陷阱：面板打开时 Tab 序列只在 `#cloudCmdInput` ↔ `#cloudCmdClose` 循环（Shift+Tab 反向） | 1440 |
| AC-15 | 移动端 320×640：面板无横向溢出（`docOverflow<=0`），关闭按钮/选项高度 ≥44，输入框 ≥44，列表可滚动；`#cloudCmdPalette` 关闭后无隐藏可聚焦项 | 320×640 / 320×720 |
| AC-16 | 打开面板时 `transition`/`animation` 在 `prefers-reduced-motion: reduce` 下为 `0s/none` | 1440 |
| AC-17 | 面板 DOM 使用 `textContent` 构建、无外链请求、无 console error / 异常、不写 `localStorage`/`sessionStorage`、不改变 URL | 全部 |
| AC-18 | 无障碍属性：dialog `role/aria-modal/aria-labelledby/aria-describedby`；combobox `role/aria-controls/aria-autocomplete/aria-label`；listbox `role`；option `role/aria-selected`；`#cloudCmdStatus` `role=status aria-live=polite aria-atomic=true` | 1440 / 320 |
| AC-19 | 视觉回归截图（真实 Chrome）：`cloud-cmd-open-{1440x900,1024x768,320x640,320x720}.png`、`cloud-cmd-search-1440x900.png`、`cloud-cmd-noresult-1440x900.png`、`cloud-cmd-gate-1440x900.png`，路径登记到 `private/`，不编造 | 全部 |
| AC-20 | 文案/隐私口径：面板文案符合 `docs/02-evidence-protocol.md` 与 T-89 口径（无绝对化/合规类宣称、不编造数据）；无内部枚举（`FRAME/HUMAN_GATE/step_started` 等）；`npm run privacy` 0 命中；`npm test` 与 `cloud_ui_smoke` 无回退 | — |

---

## 4. 实施建议（不在本任务执行）

1. **顺序**：先修 C-01（顶栏收敛）/ C-03（抽屉焦点），或与命令面板同一工程任务卡，避免新增按钮加重 1024/320 顶栏挤压与焦点泄漏。
2. **范围控制**：命令面板只封装既有动作，不改 `startRun`、`submitDecision`、`onExport`、`openWorkbench`、`openKeyModal` 语义；不改离线 `src/ui/harness.js`。
3. **测试先行**：在 `scripts/cloud_ui_smoke.mjs` 追加 AC-01…AC-18 的可执行检查；在 `tests/unit/t29b-web-build.test.js` 追加 `btnCloudCmd` / `cloudCmdPalette` / `cloudCmdInput` / `cloudCmdList` / `cloudCmdClose` / `cloudCmdStatus` 等 id 断言；同步 `design/t-88` 之后的实现说明（工程写）与截图。
4. **文案中文化与 C-04 联动**：若本波同时修枚举泄露，现有 `cloud_ui_smoke` 中检查 `seq \d+ ·`、`HUMAN_GATE` 的断言须先改契约/测试（红队复验），不得静默删断言。
5. **风险**：移动端 320 顶栏宽度、软键盘遮挡、与 `#keyModal` 焦点陷阱的互斥、`openWorkbench` 在移动端与抽屉 `inert` 的叠加；均列入实现时的回归清单。

---

## 5. 测试计数与遗留风险（本任务只读）

- 本次未实现任何代码，故**未跑实现相关的新测试**；对基线运行：`npm test` **292/292**、`npm run check` **ok（280 文件）**、`npm run privacy` **0 命中**、`cloud_ui_smoke` **46/46**、`harness-ui-selftest` **144/145**（`1366-gate-rail-names`，Linux 字体回退致 `titleW=288<300`，详见 visual-audit O-05）。
- 遗留：① 云端命令面板尚未实现（本规格为待派单）；② 离线 OP-01/02/03 待工程评估；③ 移动抽屉焦点隔离（C-03）是面板可用性的前置；④ 未做真人键盘走查与辅助技术实测。
- 口径：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 = 0/0；未编造用户、Session、截图或数据。
