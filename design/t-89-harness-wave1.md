# T-89 · 云端 ⌘K 命令面板（Harness 终极打磨 wave-45）

> 基线：`origin/main` = `6b83fdd`（T-88，`git merge-base --is-ancestor 6b83fdd origin/main` 通过；工作树初始干净）。
> 范围：先完整审计云端 + 离线 Harness，再实现云端 ⌘K 命令面板；离线仅做 `src/ui/harness.css` 的最小对比度 / 顶栏修复。
> 口径：内部自动化（Chrome/CDP + fixture / 本地 `file://`），非真人测试；G1 Gate 未签核；结构化 0/0；不写「通用准确率 / 已通过 L3-L4 / 无障碍合规 / 读屏器验收 / 首创 / 世界顶尖 / 100%」。

## 1. 基线与审计方法

- 基线指纹复核（工作区起点）：Harness 816,295 B / `48b9153d…5baf`；云端 226,246 B / `831d7931…76a2`；落地页 35,924 B / `d9261120…cf89`；legacy 699,675 B / `39c4d3fc…13ba`（逐字节不变）。与任务书一致。
- 基线门禁：Node 292/292、`check` ok、`privacy_scan` 0、`cloud_ui_smoke` 46/46、`g3_material_check --strict` 25/25、`t30a --strict --no-network` openP0/P1=0、`t30b` exit 0；`harness-ui-selftest` 在本沙箱 144/145（唯一失败 `1366-gate-rail-names`：`titleW=288 < 300`，见 A-04）。
- 截图：真实 Chrome 157（`/opt/google/chrome/chrome`，`CHROME_BIN` 可覆盖），云端用 `server/app.js` 的测试 fixture（OpenAlex / Crossref / arXiv / SSE 模型，不访问外网、不编造检索），离线用 `file://release/study-agent-harness.html`。截图保存在 `private/t-89/screens/`（不提交仓库）。
- DOM / 布局扫描：每个截图点记录 `overflowX`、可见文本对比度（WCAG 相对亮度阈值 4.5:1 / 大字 3:1）、可交互控件可访问名称、触控尺寸、重复 id、外链资源；结果存 `private/t-89/audit-offline.json`（离线复扫）与 `private/t-89/audit-palette.json`（云端命令面板截图扫描）。
- 审计局限：云端真实 47.114.38.125 线上实例与真实模型 Key 未在沙箱复测；离线为确定性内置演示，没有真实失败/降级路径，失败与降级证据来自云端 fixture（检索为空 / 上游 503 / 未配置 Key），未伪造离线失败态。

### 1.1 截图清单（`private/t-89/screens/`）

| 状态 | 云端（1440 / 320 / 其他） | 离线（1440 / 320 / 其他） |
| --- | --- | --- |
| 欢迎 / 入口 | `cloud-entry-1440.png`、`cloud-entry-320x640.png`、`cloud-entry-1024.png` | `offline-welcome-1440.png`、`offline-welcome-320x640.png`、`offline-welcome-1024.png` |
| 工作区空态 | `cloud-workspace-empty-1440.png`、`cloud-workspace-empty-320x720.png` | 欢迎即空态；工作台空态 `offline-wb-empty-artifacts-1440.png` |
| 运行中 | `cloud-running-1440.png`、`cloud-running-320x720.png` | `offline-running-or-early-1440.png` |
| 等待人工闸门 | `cloud-gate-1440.png`、`cloud-gate-320x720.png`、`cloud-gate-wb-evidence-1440.png` | `offline-gate-1440.png`、`offline-gate-320x720.png` |
| 暂停 | `cloud-paused-1440.png`（暂停展示） | `offline-paused-1440.png`（单步暂停） |
| 完成 / 可定稿 | `cloud-done-1440.png` | `offline-ready-1440.png`（修复前副本 `offline-ready-1440-before-t89.png`） |
| 失败 / 降级 | `cloud-failed-retrieval-empty-1440.png`、`cloud-failed-retrieval-empty-320x720.png`、`cloud-degrade-upstream-1440.png`、`cloud-degrade-nokey-entry-1440.png`、`cloud-degrade-nokey-modal-1440.png`、`cloud-degrade-nokey-entry-card-1440.png` | 无真实失败路径；路由拒绝 / 表单校验见 `offline-long-title-or-error-1440.png`、`offline-long-title-or-error-320x720.png` |
| 导出弹窗 / 产物 | `cloud-export-artifacts-1440.png`、`cloud-export-artifacts-320x720.png`（无预览弹窗，见 A-08） | `offline-export-modal-1440.png`、`offline-export-modal-320x720.png`、`offline-export-preview-1440.png` |
| 长标题 | `cloud-long-title-1440.png`、`cloud-long-title-320x720.png` | `offline-long-title-or-error-1440.png`、`offline-long-title-or-error-320x720.png` |
| 命令面板 | `cloud-palette-entry-1440.png`、`cloud-palette-search-1440.png`、`cloud-palette-empty-1440.png`、`cloud-palette-gate-1440.png`、`cloud-palette-gate-filter-1440.png`、`cloud-palette-gate-320x720.png`、`cloud-palette-search-320x720.png`（T-89 后） | `offline-palette-1440.png`、`offline-palette-320x720.png`（对照语汇） |

## 2. T-89 审计清单

等级口径：P0 = 阻断 T-89 目标或 Gate；P1 = 明显影响可用性/可访问性/门禁；P2 = 打磨项。ROI 为「用户感知 × 实现风险」的主观排序，供后续任务卡取舍。

| 编号 | 问题 | 证据（截图 / 文件:行） | 等级 | ROI | 预计改动文件 | 验证方式 | T-89 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A-01 | 云端无 ⌘K 命令面板：顶栏没有命令入口，无法搜索/键盘跳转工作台页签、运行、新建、Key、隐私、聚焦输入、人工闸门 | 基线 `web/template.html@6b83fdd` 顶栏无 `#btnCloudCmd`；`web/app.js@6b83fdd` 无 palette 逻辑；`web/styles.css` 无 `.hp-*`；对照离线 `src/ui/harness-template.html:50`、`src/ui/harness.js:7-265` | P0 | 高 | `web/template.html`、`web/app.js`、`web/styles.css`、`scripts/cloud_ui_smoke.mjs`、`tests/unit/t29b-web-build.test.js` | 59/59 smoke 含 13 项新面板断言；1440/320 截图无溢出 | **已修**（T-89） |
| A-02 | 云端研究问题输入框无可访问名称：`#cloudQuestion` 只有 `placeholder`，无 `<label>` / `aria-label`；`.topbar-right` 的 `aria-label` 挂在无 role 的 `div` 上不暴露 | 审计扫描 `cloud-palette-gate-1440` 未命名控件 `#cloudQuestion`；`web/template.html@6b83fdd` `#cloudQuestion` 无 aria-label；对照离线 `#questionInput` 有 `aria-label="研究问题"` | P1 | 高 | `web/template.html` | 扫描未命名控件归零；`cloud_ui_smoke` 原有 aria 断言保持 | **已修**（`aria-label="研究问题"`、`.topbar-right role="group"`） |
| A-03 | 离线 ready 态阶段点文字对比度不足：`.stage.ready .stage-dot` 文字 `#0F766E` 在 `rgba(15,118,110,.08)` 浅底上 4.42:1（<4.5:1） | 扫描 `offline-ready-1440`：`07` / `.stage-dot` ratio 4.42、threshold 4.5；`private/t-89/screens/offline-ready-1440-before-t89.png`；`src/ui/harness.css:1313` | P1 | 中 | `src/ui/harness.css` | 阶段点改白底后静态计算 5.48:1；复扫 ready 态 0 违规 | **已修** |
| A-04 | 离线 1366×768 工作台展开（center 774）时研究问题标题仅 288px（<300px），本机 Chrome/Linux 字宽下 `harness-ui-selftest` 144/145 | 基线 selftest 失败 `1366-gate-rail-names` `{titleW:288, namesVisible:7, envVisible:true}`；`src/ui/harness.css:1089-1106`（581–740 规则）未覆盖 741–800 | P1 | 中 | `src/ui/harness.css` | 741–800 容器隐藏「命令」文字并收紧内边距；`harness-ui-selftest` 145/145 | **已修** |
| A-05 | 云端 1199 宽顶栏加入 ⌘K 后溢出 9px（`quota-line` 仍可见） | `cloud_ui_smoke` 首跑 `gate-1199-two-cols-decision-full-row` `overflow=9`；`web/styles.css:1130` 仅在 ≤1160 隐藏 `.quota-line` | P1 | 中 | `web/styles.css` | 容器 ≤980 隐藏 `.quota-line`；复跑 59/59、1199 无溢出 | **已修**（T-89 实现中回归发现） |
| A-06 | 云端证据 ↔ 主张 ↔ 审稿 ↔ 决定 ↔ 导出之间缺跳转 / 高亮 / 复制引用：证据卡在右侧工作台、主张/审稿/决定在闸门三栏，互不联动；离线有 `[data-jump-claim]`（`src/ui/app.js:1146,1181,1289`），云端 `renderClaims` / `renderReview` 仅输出文本 `claimId` / `f.claimId`（`web/app.js:1396-1480`），无「查看证据链 / 查看证据卡」；证据卡无「复制引用」 | `web/app.js:1396-1480`、`web/app.js:1567-1668`；截图 `cloud-gate-wb-evidence-1440.png`、`offline-gate-1440.png` | P1 | 中高 | `web/app.js`、`web/template.html`、`web/styles.css`、`scripts/cloud_ui_smoke.mjs` | 新增跳转/高亮/复制断言；1440 与 320 无溢出 | **遗留**（建议 T-90 小任务卡） |
| A-07 | 云端工作台不可调宽、页签不记忆：离线有 `#wbResizer`（`src/ui/harness-template.html:106`、`src/ui/app.js:2140`），云端无 resizer；`state.wbTab` 仅内存，刷新后回「证据」 | `web/template.html:223-252` 无 resizer；`web/app.js:108-112`、`831-888` | P1 | 中 | `web/template.html`、`web/app.js`、`web/styles.css` | 键盘 ←/→/Home/End 调宽与 aria-valuenow、窄屏单列钳制；页签记忆受「不写 storage」约束，若做需 URL/服务端方案并单列任务卡 | **遗留**（页签记忆受红线约束） |
| A-08 | 云端导出无 Markdown 预览、无哈希一键复制、无可靠「上次导出」区块：仅导出 3 个文件卡（短哈希 `shortHash(...,16)`），`snapshot.export` 仅在 `exportFiles` 为空时插一行 meta 文 | `web/app.js:1870-1916`、`web/app.js:1824-1829`；对照离线 `btnTogglePreview`（`src/ui/app.js:2941`）与截图 `offline-export-preview-1440.png`、`cloud-export-artifacts-1440.png` | P2 | 中 | `web/app.js`、`web/template.html`、`web/styles.css` | 新增预览/复制哈希/上次导出断言；复制内容为既有导出文本，不新增存储 | **遗留** |
| A-09 | 密度与空态语法不统一、中英/版本眉题混排：工作台空态用虚线框 `.empty-hint`，闸门空态用 `.meta` 纯文本，来源卡用说明句；入口/顶栏同时出现 `CLOUD HARNESS · P1 / 云端增强`、`CLOUD · HARNESS · 云端增强（P1）`、「P1」内部阶段感 | `web/template.html:51,90-112,237-248`；截图 `cloud-entry-1440.png`、`cloud-wb-empty-trace-1440.png` | P2 | 低中 | `web/template.html`、`web/app.js`、`web/styles.css` | 文案清单复核 + 1440/320 截图；不改契约与口径 | **遗留** |
| A-10 | 落地页缺产品缩影：`site/index.html` 只有文字/指标卡（`#highlights`、`#real-data`），无工作台界面示意；落地页 CSP `default-src 'none'`，不能外链图片/脚本 | `site/index.html:281-390`；截图目录无落地页（本轮未要求改落地页布局，仅改当前指纹数字） | P2 | 中 | `site/index.html`（纯 HTML/CSS 或内联 SVG 示意）、`scripts/g3_material_check.mjs`、`tests/redteam/t30a-materials.mjs` | `g3_material_check --strict`、`t30b-site-chrome`、CSP 静态检查、1440/320 无溢出 | **遗留**（需负责人确认对外口径） |
| A-11 | CSS 死规则与体积：`.cloud-badge` 规则（`web/styles.css:137,769,1017,1130`）未被模板使用（模板用 `.harness-env #cloudBadge`）；T-86~T-89 规则追加叠加，源样式 77KB+ | `web/styles.css:137,769,1017,1130`；`web/template.html:51`；构建后云端 HTML 253,013 B | P2 | 低 | `web/styles.css`（清理需谨慎）、`scripts/cloud_ui_smoke.mjs` | 清理后全量 smoke/截图对比；体积记录 | **遗留** |
| A-12 | 离线命令面板小触控控件：`.hp-close` 桌面 26px、移动端未放大到 40px；`hp-item` 无最小高度；扫描 `offline-palette-1440` 报 7 个小目标、`offline-palette-320x720` 报 6 个 | `src/ui/harness.css:626-631,639-643`；截图 `offline-palette-1440.png`、`offline-palette-320x720.png` | P2 | 低 | `src/ui/harness.css`（≤720 放大 close/item，与云端 T-89 对齐） | selftest 新增 320 触控断言；现有 145 项保持 | **遗留**（云端 T-89 已按 40/44px 实现） |
| A-13 | 离线确定性演示无真实失败/降级路径：`uiPhase='failed'` 仅运行时异常可达，审计无法在不伪造的前提下截取离线失败/降级 | `src/ui/app.js:687,823`；截图 `offline-long-title-or-error-1440.png`（路由拒绝）、`cloud-failed-retrieval-empty-1440.png`、`cloud-degrade-upstream-1440.png` | — | — | — | 记录为审计观察；失败/降级证据只引用云端真实 fixture 流程 | **观察项** |

### 2.1 扫描结果摘要

- 横向溢出：所有已截云端 / 离线状态在 1440、1024、320 宽均 `overflowX=0`（`cloud-entry-1024`、`cloud-long-title-320x720`、`offline-welcome-320x640` 等）。
- 对比度：可见文本最低 4.70:1（云端）/ 4.70:1（离线复扫，ready 态修复前 4.42:1 见 A-03；修复后 `offline-ready-1440` 0 违规、全页最低 4.70:1）。
- 可访问名称：离线 0 个未命名；云端仅 `#cloudQuestion` 1 个真实未命名（A-02，已修）；截断输出的 `accept-reason-*` / `edit-text-*` / `override-reason-*` 均有 `<label for>`，为扫描器未解析 label 的假阳性。
- 外链资源 / 控制台错误：所有审计页面 0 外链资源、0 console error / page exception。
- 小触控目标：主要是文本链接、输入框与桌面级图标按钮；主操作按钮云端入口 40px+、离线 320 入口按既有规则；剩余项见 A-12。

## 3. 实现（T-89 云端 ⌘K 命令面板）

### 3.1 `web/template.html`

- 顶栏 `.topbar-right`：新增 `#btnCloudCmd`（`class="harness-cmd-btn"`，`aria-haspopup="dialog"`、`aria-controls="cloudPalette"`、`aria-expanded="false"`、`aria-keyshortcuts="Meta+K Control+K"`，内含 `<span class="kbd">⌘K</span><span class="hcmd-label">命令</span>`），与离线 `#btnHarnessCmd` 同结构、同视觉语汇；`.topbar-right` 加 `role="group"` 使 `aria-label` 生效。
- `#cloudQuestion` 补 `aria-label="研究问题"`（A-02）。

### 3.2 `web/app.js` · `initCloudPalette()`（`web/app.js:2511-2825`）

- 动态构建 `.hp-backdrop#cloudPalette` > `.hp-dialog`（`role=dialog`、`aria-modal=true`、`aria-labelledby=cloudHpTitle`、`aria-describedby=cloudHpDesc`）> `.hp-head`（标题、Esc/↑↓/Enter 说明、`#cloudHpClose`）、`#cloudHpInput`（`role=combobox`、`aria-expanded=true`、`aria-controls=cloudHpList`、`aria-autocomplete=list`）、`#cloudHpList`（`role=listbox`，选项为 `role=option` 的 `.hp-item`）、`.hp-foot`、`#cloudHpStatus`（`sr-only` 实时状态）。全部用 `mk()` / `append()` 构建，**不使用 `innerHTML`**（满足 `t29b-web-build` 约束）。
- 命令（`COMMANDS`，11 条，分组：运行 / 配置与隐私 / 工作台 / 导航）：
  - 运行：`运行`（仅工作区且 `#btnCloudRun` 可用）、`开始云端研究`（仅入口且 `#btnPrimaryAction` 可用）、`新建研究`（`#btnNewRun`）、`暂停 / 继续展示`（`#btnPauseDisplay`）；
  - 配置与隐私：`配置模型 Key`（入口或未配置 Key 时调用 `openKeyModal`）、`隐私与数据流向`（调用 `togglePrivacy` 并聚焦 `#btnPrivacyClose`；已展开时聚焦关闭按钮）；
  - 工作台：`打开工作台 · 证据 / 轨迹 / 产物`（调用 `openWorkbench(tab)` 并聚焦对应 `[data-wb-tab]`）、`跳转人工闸门`（仅等待人工或已有决定时可用；滚动到 `#gateSection` 并聚焦首个可操作决定控件）；
  - 导航：`聚焦研究问题输入框`（仅工作区；聚焦 `#cloudQuestion`）。
- 可用性按当前视图 / 控件真实可用状态过滤；`MutationObserver` 仅在面板打开时监听 `#main` 刷新可用命令。
- 搜索：标签命中优先（rank 0）> 关键词命中（rank 1）> 提示命中（rank 2）；命中文本用 `<mark class="hp-hit">` 高亮；有查询时隐藏分组标题；空态区分「没有匹配的命令」与「当前状态下没有可执行命令」。
- 键盘与焦点：输入框初始聚焦；↑↓ 环绕选择并更新 `aria-selected` / `aria-activedescendant`；Enter 执行；Esc 关闭；Tab 在输入框与关闭按钮间循环（焦点陷阱）；打开时 `#app` 设置 `inert` 与 `aria-hidden="true"`，关闭时移除并把焦点还给打开前元素；遮罩点击关闭；全局 `⌘K` / `Ctrl+K` 开关（Key 弹窗打开时不拦截）；`prefers-reduced-motion` 下关闭入场动画。
- 红线：不写 `localStorage` / `sessionStorage`，不读 Key，不新增假功能——所有命令只调用页面既有动作。

### 3.3 `web/styles.css`（`T-89 wave-45`，`web/styles.css:1277` 起）

- 复用离线组件类名：`.harness-cmd-btn`、`.hp-backdrop`、`.hp-dialog`、`.hp-head`、`.hp-title`、`.hp-desc`、`.hp-close`、`.hp-input`、`.hp-list`、`.hp-item`、`.hp-item-main`、`.hp-item-label`、`.hp-item-hint`、`.hp-kbd`、`.hp-empty`、`.hp-group`、`.hp-hit`、`.hp-foot`。
- 视觉：白底 `#FFFFFF`、细边 `#D4D4D8`、圆角 16、墨色文字；无渐变 / 光晕 / 彩色阴影；hover/选中 `#F4F4F5`；遮罩 `rgba(24,24,27,.28)`；8pt 间距；16px 线性图标语汇（关闭按钮 × 沿用既有样式）。
- 响应式：≤1023 触发按钮最小高 40px；≤720 隐藏「命令」文字仅留 `⌘K` 芯片、关闭按钮 40×40、选项最小高 44px、`.topbar-right` 允许换行；容器 ≤980 隐藏 `.quota-line` 防止 1199 宽溢出（A-05）；`prefers-reduced-motion: reduce` 关闭动画与过渡。

### 3.4 离线最小修复（`src/ui/harness.css:1410` 起，T-89 wave-45 · Offline polish）

- `.stage.ready .stage-dot` 改白底：`#0F766E` 文字对比度 4.42 → 5.48（A-03）。
- `@container center (min-width:741px) and (max-width:800px)` 隐藏 `.topbar .hcmd-label` 并收紧内边距：1366×768 工作台展开标题 288 → ≥300px（A-04）。
- 未改 `src/ui/app.js`、`src/ui/styles.css`、`src/ui/template.html`、`src/harness/*`、`src/data/*`、legacy。

### 3.5 红队基线补修（同分支 `feat/t-89-cloud-command-palette`）

- **P1-1 云端工作台抽屉（≤1023px）**：`web/app.js` 新增 `setDrawerInert()` / `syncDrawerAccessibility()`；关闭态 `#workbench` 设 `inert` + `aria-hidden="true"`，焦点无法进入；移动端打开时移除抽屉 `inert`/`aria-hidden`，焦点移入 `#btnWbClose`，背景 `#center` 设 `inert` + `aria-hidden="true"`（侧栏已 `inert`），文档级 Tab 陷阱 `trapFocusIn()` 在抽屉内循环（含 Shift+Tab）；点击关闭按钮 / 遮罩 / Esc 后焦点返回 `#btnWbToggle`。桌面 ≥1024 关闭态同步 `inert`，打开态移除，不改变既有三栏布局。
- **P1-2 云端移动侧栏抽屉**：关闭态 `#sidebar` 设 `inert` + `aria-hidden="true"`（`btnSideClose`、`btnNewRun` 等屏幕外控件不可聚焦、Tab 跳过）；移动端打开时焦点移入 `#btnSideClose`，背景 `#center` 设 `inert` + `aria-hidden="true"`，Tab/Shift+Tab 在 `#btnSideClose` 与 `#btnNewRun` 间循环；Esc / 关闭按钮 / 遮罩关闭后焦点返回 `#btnMobileAgents`，`aria-expanded` 与 `aria-label` 同步。
- **P2 Key 弹窗文案与契约对齐**：`web/template.html` 主按钮「保存并验证」→「检查配置状态」；说明改为「本弹窗只检查服务端是否已配置模型 Key；你输入的内容不会被发送到服务端，也不会保存到浏览器或服务端」；`#keyStoreNote`、placeholder、`aria-describedby` 同步；`web/app.js` 将 `saveKey()` 改为 `checkKeyStatus()`：请求前清空输入、不读取/不发送/不保存输入，只 GET `/api/session` 检查 `features.llmConfigured`；未配置时提示「服务端尚未配置可用的模型 Key；请由服务端设置后重试。」；同步更新 `docs/cloud-p1/contracts.md` 与 `design/cloud-p1/ux.md`。

## 4. 测试与门禁

- `scripts/cloud_ui_smoke.mjs`：**66/66**（原 46 + 13 项命令面板 + 7 项红队补修断言：`key-modal-copy-honest-no-save`、`key-input-never-sent-no-storage`、`cloud-mobile-drawers-closed-inert`、`cloud-sidebar-open-focus-trap`、`cloud-sidebar-esc-close-scrim-return`、`cloud-workbench-drawer-open-focus-trap`、`cloud-workbench-drawer-esc-close-scrim-return`；命令面板 13 项：`cloud-palette-entry-open-aria-trap`、`cloud-palette-search-highlight`、`cloud-palette-empty-state`、`cloud-palette-exec-privacy-focus`、`cloud-palette-close-focus-return`、`cloud-palette-exec-key-modal`、`cloud-palette-key-close-focus`、`cloud-palette-mobile-320`、`cloud-palette-gate-commands-and-wrap`、`cloud-palette-exec-focus-question`、`cloud-palette-exec-workbench-tab`、`cloud-palette-exec-gate-jump`、`cloud-palette-esc-focus-return`），覆盖入口/闸门两态命令集合、搜索高亮、空态、↑↓ 环绕、Tab 陷阱、Esc 焦点返回、执行隐私/Key/聚焦输入/工作台页签/人工闸门、320 触控与无溢出、`localStorage/sessionStorage` 为 0。
- `tests/unit/t29b-web-build.test.js`：新增 `#btnCloudCmd` 与面板 id/命令/空态文案/零 storage/reduced-motion 断言。
- `tests/redteam/harness-ui-selftest.mjs`：**145/145**（含此前本机失败的 `1366-gate-rail-names`）。
- `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`：**292/292**。
- `node scripts/check.mjs` ok；`node scripts/privacy_scan.mjs` 0 命中。
- `node scripts/g3_material_check.mjs --strict`：**25/25**；`node tests/redteam/t30a-materials.mjs --strict --no-network`：openP0/P1=0（仅已知非阻断 P2 `site-link-count-zero`）；`node tests/redteam/t30b-site-chrome.mjs` exit 0。
- 审计截图与脚本输出见 `private/t-89/`（未提交）。

## 5. 产物指纹（T-89 wave-45 本地构建）

- 云端：**253,013 B / `282e160588a5703c4232489a9faa112b34509fe1c32f6a51411f50f557b5224b`**（短 `282e1605…224b`）
- Harness：**817,164 B / `6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12`**（短 `6379f16e…ff12`）
- 落地页：**35,924 B / `f00b948fcfc83de7565654d4b4ec2e05cdf6497d15930c126308be8eae236be0`**（短 `f00b948f…6be0`）
- legacy：**699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变）
- 已同步当前指纹：`site/index.html`、`scripts/g3_material_check.mjs`、`tests/redteam/t30a-materials.mjs`、`docs/qa/submission-checklist.md`、`docs/qa/g3-landing-deploy.md`、`docs/qa/cloud-p1-acceptance.md`、`design/t-31-harness-ui.md`、`design/t-34-harness-wave3.md`、`design/g3-screenshot-list.md`、`design/g3-post-draft.md`、`design/g3-demo-script.md`；历史 `design/t-56…t-88` 旧指纹未改。

## 6. 分支、部署与遗留风险

- 分支：`feat/t-89-cloud-command-palette`（基于 `6b83fdd`），改动本地提交；**未能 push / 建 PR / CI / squash merge**：沙箱 `gh auth status` 未登录、无 GitHub token、`origin` 为 HTTPS 且无凭据。
- 部署：**未执行**。沙箱到 `root@47.114.38.125:22` 连接超时且无 SSH 密钥；未做任何线上变更，未伪造 curl 结果；线上仍为 T-88。待有凭据后按备份 → scp → `systemctl restart study-agent-cloud` → curl 比对执行。
- 遗留风险：A-06/A-07/A-08/A-09/A-10/A-11/A-12 未在 T-89 处理；页签记忆受「云端前端不写 storage」约束需另定方案；CSS 清理需完整回归；真实线上 curl 与新指纹比对尚未发生。
