# T-89 红队基线审计（main `6b83fdd` / T-88）

> 审计角色：红队与质量（独立于工程；只读规格、代码与产物，不改产品代码）。  
> 基线：`origin/main` = `6b83fdd468075ca29b5017b4240a13774fcc6667`（`feat(ui): T-88 云端右侧工作台（证据/轨迹/产物）+ 顶栏与界面收敛 (#147)`），与任务卡一致。  
> 环境：Linux 沙箱，Node `v22.23.4`，Chrome `157.0.8103.38`（`CHROME_BIN=/opt/google/chrome/chrome`），日期 2026-12-21。  
> 口径：本报告为自动审计 + 真实 Chrome/CDP 截图证据，**不是真人测试、不是读屏器人工走查、不是部署后公网验收**；「门禁全绿」不等于「用户可用」。截图与完整 JSON 在本地 `private/t89/`（按证据口径不入公开 Git）。  
> 本次仅改动/新增：`docs/qa/t-89-baseline-audit.md`、`tests/redteam/t89-baseline-audit.mjs`（未改 `src/`、`web/`、`server/`、`site/`、`design/`、`scripts/`、`release/`）。

## 1. 问题

### 结论摘要

- **阻断项 P0：0 个。** 云端主流程（入口→运行→人工闸门→三决定→导出三文件）、离线 Harness 主流程、落地页、安全边界（storage=0、Key 不泄漏、CSP、legacy 字节、构建确定性）均实测通过。
- **P1：2 个（同一根因簇）**——云端 ≤1023px 抽屉（工作台 / 侧栏）缺少焦点管理：关闭态屏幕外控件仍可被 Tab 聚焦；打开不移动焦点、无焦点陷阱、背景未隔离；工作台关闭按钮不归还焦点。离线 Harness 的同类抽屉处理正确，差异说明这是 `web/app.js` / `web/styles.css`（T-87/T-88）的实现缺口，不是框架限制。
- **P2：3 个**——`harness-ui-selftest` 在本环境 `1366-gate-rail-names` 因标题宽度 288px < 300px 阈值失败（144/145）；已知 `t30a` `site-link-count-zero`（1 个 `data:` favicon）；Key 弹窗文案与契约规定的实际行为不一致（不发送/不保存输入，仅查询服务端 `features.llmConfigured`）。

### P1-1 · 云端工作台抽屉（≤1023px）焦点管理缺失

| 子项 | 实际表现（实测） |
|---|---|
| 关闭态仍可聚焦屏幕外控件 | 320×640 入口：`#workbench` `inert=false`，`rect.left=326`（视口 320），仍有 2 个可聚焦元素 `btnWbClose`、`wbTabEvidence`；18 次真实 Tab 中有 4 次落在屏幕外工作台（`vis=false`）。768×1024 同样命中。 |
| 打开不移动焦点 | 320×640 入口/闸门、768×1024 闸门：点击 `#btnWbToggle` 后 `activeElement` 仍为 `btnWbToggle`，`activeInWb=false`。 |
| 无焦点陷阱、背景未隔离 | 抽屉打开后连续 Tab 6–7 次均逃逸到遮罩后的页面控件（`btnOpenKeyFromStatus`、`btnPrimaryAction`、`btnPauseDisplay`、`BODY` 等）；`#center`/`#app` 无 `inert`、无 `aria-hidden`。 |
| 关闭按钮不归还焦点 | 焦点位于 `btnWbClose` 时点击关闭：抽屉关闭后 `activeElement` 仍是屏幕外的 `btnWbClose`（`left=580`、`inViewport=false`）。 |
| Esc 返回焦点 | **通过**：Esc 关闭后焦点回到 `#btnWbToggle`，`aria-expanded=false`。 |
| 页签键盘/aria | **通过**：`role=tablist/tab/tabpanel`，ArrowRight/ArrowLeft 切换选中与焦点，`#wbPanel[aria-labelledby]` 同步。 |

- 证据（文件:行）：
  - [web/styles.css:1256-1265](file:///workspace/research-harness-hjsnks34/web/styles.css#L1256-L1265)：≤1023px 工作台改为 `position:fixed; transform:translateX(102%)`，但始终 `display:flex`，无 `visibility:hidden`/`inert`，关闭态仍留在 DOM 与 Tab 序。
  - [web/template.html:222](file:///workspace/research-harness-hjsnks34/web/template.html#L222)：`<aside class="workbench" aria-label="工作台抽屉">`（无 `role=dialog`/`aria-modal`）。
  - [web/app.js:801-819](file:///workspace/research-harness-hjsnks34/web/app.js#L801-L819)：`syncOverlays()` 只切换 `open/scrim/aria-expanded`，无焦点移动/返回/背景隔离。
  - [web/app.js:874-888](file:///workspace/research-harness-hjsnks34/web/app.js#L874-L888)：`openWorkbench()` / `closeWorkbench()` 只改状态与重渲染，无 `focus()`、无焦点陷阱、无 `inert`。
  - [web/app.js:2548-2571](file:///workspace/research-harness-hjsnks34/web/app.js#L2548-L2571)：切换/关闭/页签监听；仅 Esc 分支回到焦点（[web/app.js:2577-2586](file:///workspace/research-harness-hjsnks34/web/app.js#L2577-L2586)），关闭按钮路径无返回。
  - 截图：`private/t89/screenshots/cloud-entry-320x640-wb-open.png`、`cloud-entry-768x1024-wb-open.png`、`cloud-gate-320x640-wb.png`、`cloud-gate-768x1024-wb.png`、`cloud-gate-320x720-wb.png`。
  - 对照（离线 Harness 正确实现）：[src/ui/app.js:2240-2262](file:///workspace/research-harness-hjsnks34/src/ui/app.js#L2240-L2262) `trapTabKey`、[src/ui/app.js:2307-2317](file:///workspace/research-harness-hjsnks34/src/ui/app.js#L2307-L2317) `setDrawerTabOrder`（关闭态 `inert` + `tabindex=-1`）、[src/ui/app.js:2364-2385](file:///workspace/research-harness-hjsnks34/src/ui/app.js#L2364-L2385) 打开时移焦到 `btnWbClose`、关闭恢复焦点；[src/ui/app.js:3846-3850](file:///workspace/research-harness-hjsnks34/src/ui/app.js#L3846-L3850) Tab 陷阱。
- 复现步骤：
  1. `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t89-baseline-audit.mjs --out-dir private/t89`；
  2. 或手工：本地启动 server，Chrome 设 320×640 打开 `/cloud`；从 `body` 连按 Tab，会落到屏幕外 `btnWbClose`/`wbTabEvidence`（`getBoundingClientRect().left > innerWidth`）；点击工作台按钮后连按 Tab，焦点仍停留在 `btnWbToggle` 并继续走到遮罩后的页面按钮；聚焦 `btnWbClose` 点击关闭，`document.activeElement` 仍为该屏幕外按钮。
- 影响：≤1023px（手机/平板/窄窗口）键盘用户与读屏用户无法进入/困在抽屉：关闭态会出现「不可见焦点」，打开态无法到达抽屉内容且背景仍可操作；直至验收的 E2E 只测了桌面三栏与按钮可点，未覆盖抽屉键盘路径。
- 建议（交工程，不由红队修改）：在 `web/app.js` 复用离线 Harness 口径（关闭态对抽屉设 `inert`/`tabindex=-1`；打开移焦到 `btnWbClose`，Tab 陷阱；关闭按钮、遮罩、Esc 三条路径都归还触发按钮；`#center` 在抽屉打开时 `inert`/`aria-hidden`）；补失败测试后再修。

### P1-2 · 云端移动侧栏抽屉（≤1023px）同源焦点问题

- 证据：320×640 入口关闭态 `#sidebar` 仍有 2 个屏幕外可聚焦控件 `btnSideClose`（`left=-51`）、`btnNewRun`（`left=-269`）；打开后 `activeElement` 仍为 `btnMobileAgents`（`activeInSidebar=false`），连续 6 次 Tab 全部逃逸到主区域；`#center` 无 `inert`。Esc 返回焦点**通过**（回到 `#btnMobileAgents`）。代码位置：[web/app.js:813-819](file:///workspace/research-harness-hjsnks34/web/app.js#L813-L819) `setSidebarOpen()`、[web/app.js:2540-2545](file:///workspace/research-harness-hjsnks34/web/app.js#L2540-L2545) 按钮监听；截图 `private/t89/screenshots/cloud-entry-320x640.png`。
- 复现：同 P1-1；在 320×640 入口点击菜单按钮后连按 Tab。
- 影响：与 P1-1 同属移动/平板键盘与读屏可用性缺口；建议与 P1-1 一并修（同一抽屉焦点管理函数）。

### P2-1 · `harness-ui-selftest` 本环境 144/145：`1366-gate-rail-names`（标题宽度阈值）

- 证据：
  - 命令：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/harness-ui-selftest.mjs --report /tmp/harness-ui-report.json` → EXIT 1，`total 145 / passed 144 / failed 1`，失败项 `1366-gate-rail-names`：`{namesVisible:7, snTextClip:false, envVisible:true, titleW:288}`（阈值 `>=300`，[tests/redteam/harness-ui-selftest.mjs:402](file:///workspace/research-harness-hjsnks34/tests/redteam/harness-ui-selftest.mjs#L402)）。
  - 实测布局（1366×768 闸门 + 工作台展开）：`titleW=288`，顶栏右区 `rightW=446`（`btnHarnessCmd 76 + harness-env 132 + statusChip 116 + btnWbToggle 98 + 间距 24`），`h1 clientWidth=288 / scrollWidth=600`（长研究问题按 `text-overflow:ellipsis` 截断），`topbarOverflow=0`，`documentElement overflow=0`。工作台关闭时 `titleW=636`、标题完整。
  - 对照：T-88 验收记录写 `145/145`（[docs/qa/cloud-p1-acceptance.md:199](file:///workspace/research-harness-hjsnks34/docs/qa/cloud-p1-acceptance.md#L199)），T-67 注释预期 1366 展开时标题 304px（[src/ui/harness.css:1090-1108](file:///workspace/research-harness-hjsnks34/src/ui/harness.css#L1090-L1108)）。本环境 `h1Font` 回退到 Noto Sans CJK SC，顶栏右区四项实测合计 446px（较预期多约 12–16px）；**推测**与字体度量差异相关，是硬阈值对运行环境敏感。
  - 截图：`private/t89/screenshots/offline-gate-1366x768-wb.png`（可见标题被省略号截断但无溢出）。
- 复现：基线 `6b83fdd` 上运行 `harness-ui-selftest`（Linux/Chrome 157）。
- 影响：本沙箱内该门禁无法复现「145/145」；1366×768 工作台展开时标题缩短 16px 并被截断（`title` 属性仍有全文），不影响操作与无横向溢出。建议：断言改为「不溢出 + 标题可见宽度 ≥ 可读下限（如 260）」或按字体度量留余量；不要用固定 300 误报/掩盖真实回归。不阻断发布，但验收记录需写明环境差异。

### P2-2 · 已知 `t30a` P2 `site-link-count-zero`（非阻断）

- 证据：`node tests/redteam/t30a-materials.mjs --strict --no-network` → EXIT 0，`checksPassed 20/21`，`failedChecks ["site-link-count-zero"]`，`gating {openP0:0,openP1:0,openP2:1}`，`pendingOwner 27`；详情 `{linkCount:1, linkTags:["<link rel=\"icon\" href=\"data:,\">"]}`；源码 [site/index.html:11](file:///workspace/research-harness-hjsnks34/site/index.html#L11)。该 `data:` favicon 不产生网络请求（`t30b` 实测 requests=1、externalRequests=0）。
- 影响：无功能/安全影响；属于已知非阻断 P2。可移除该 `<link>` 或维持记录。

### P2-3 · Key 弹窗文案与实际行为不一致

- 证据：模板写「Key 仅提交到云端服务端会话」「保存到本次匿名会话」与「保存并验证」（[web/template.html:263](file:///workspace/research-harness-hjsnks34/web/template.html#L263)、[web/template.html:268](file:///workspace/research-harness-hjsnks34/web/template.html#L268)、[web/template.html:271](file:///workspace/research-harness-hjsnks34/web/template.html#L271)）；实际 `saveKey()` 只发 `GET /api/session`（无 body，不携带输入）（[web/app.js:372-403](file:///workspace/research-harness-hjsnks34/web/app.js#L372-L403)），且契约明确「只检查 `features.llmConfigured`，不把 Key 发给后端/不保存输入」（[docs/cloud-p1/contracts.md:675](file:///workspace/research-harness-hjsnks34/docs/cloud-p1/contracts.md#L675)）。实测：输入伪造 Key 点击保存后唯一请求为 `GET /api/session`（`postData=""`），服务端已配置时提示「已配置 · 服务端会话」；输入框清空、无 storage/URL/DOM/日志/导出泄漏。
- 影响：不泄漏凭据（通过安全项），但用户会误以为输入的 Key 被保存并验证；建议文案改为「仅检查服务端 Key 配置状态；本页不提交/不保存输入的 Key」或去掉「保存并验证」表述。

## 2. 门禁实测（七条，实际命令/计数/输出）

| # | 门禁 | 实际命令 | 退出码 | 实际结果（非臆测） |
|---|---|---|---|---|
| 1 | 离线 Harness UI 自检 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/harness-ui-selftest.mjs --report /tmp/harness-ui-report.json` | **1** | **144/145**；失败 `1366-gate-rail-names`（`titleW:288 < 300`）；任务卡基线 145 在本环境未复现（见 P2-1） |
| 2 | 云端 UI smoke | `CHROME_BIN=/opt/google/chrome/chrome node scripts/cloud_ui_smoke.mjs` | 0 | **46/46**（`mode: chrome-fixture`，total 46 passed 46 failed 0） |
| 3 | G3 材料静态检查 | `node scripts/g3_material_check.mjs --strict` | 0 | **25/25**；`site/index.html` 35,924 B / `d9261120…cf89` |
| 4 | 红队 G3/G4 材料 | `node tests/redteam/t30a-materials.mjs --strict --no-network --report /tmp/t30a-report.json` | 0 | `checksPassed 20/21`；`failedChecks:["site-link-count-zero"]`；`openP0=0 openP1=0 openP2=1`；`pendingOwner=27`；`links: not-run` |
| 5 | Node 测试 | `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` | 0 | **292/292**（pass 292 / fail 0，约 33.3s） |
| 6 | 仓库检查 | `node scripts/check.mjs` | 0 | `ok:true`；`filesScanned:280`；`privacyFindings:0`；`dataSource.ok:true`（filesVerified 3）；`problems:[]` |
| 7 | 隐私扫描 | `node scripts/privacy_scan.mjs` | 0 | `ok:true`；`filesScanned:280`；`findings:[]` |
| 8 | 落地页 Chrome 复核 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t30b-site-chrome.mjs --report /tmp/t30b-report.json` | 0 | `ok:true`；`checksPassed 2/2`；320×640 / 768×1024 / 1440×900：overflow doc/body=0、img/script/iframe=0、link=1、requests=1、externalRequests=0、双 CTA 可见；CSP meta 3/3 通过 |

补充：`harness-ui-selftest` 除 `1366-gate-rail-names` 外其余 144 项通过（含 10 视口无溢出、对比度、键盘、导出、reduced-motion 静态等）；其失败仅指向标题宽度阈值，不是运行时错误或控制台错误。  
新增本报告与审计脚本后复跑 `node scripts/check.mjs` / `node scripts/privacy_scan.mjs`：`filesScanned:282`（基线 280 + 本次 2 个新文件）、`privacyFindings:0`、`findings:[]`、`ok:true`（均 EXIT 0）。

## 3. 证据（独立审计）

### 3.1 方法与环境

- 独立脚本：[tests/redteam/t89-baseline-audit.mjs](file:///workspace/research-harness-hjsnks34/tests/redteam/t89-baseline-audit.mjs)（新上下文独立编写，不读作者解释、不改产品代码；`createCloudApp({fetchImpl})` 注入本地 fixture 与静态服务，**不访问真实外网/模型/ECS**）。
- 运行：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t89-baseline-audit.mjs --out-dir private/t89` → 脚本退出 0（审计执行完成）；**60 项独立检查 50 通过 / 10 失败**（失败项 = P1-1/P1-2 的 9 项 + P2-1 的 1 项；非脚本崩溃）。
- 完整结果：`private/t89/audit-report.json`；截图 40 张在 `private/t89/screenshots/`（PNG，本地证据，未入 Git）：
  - 离线：`offline-welcome-{1440x900,1366x768,1024x768,768x1024,320x640,320x720}.png`、`offline-gate-<同上>.png`、`offline-gate-<同上>-wb.png`；
  - 云端：`cloud-entry-{1440x900,1024x768,768x1024,320x640,320x720}.png`、`cloud-entry-{320x640,768x1024}-wb-open.png`、`cloud-keymodal-1440x900.png`、`cloud-gate-{1440x900,1024x768,768x1024,320x640,320x720}.png`（`cloud-gate-1024x768.png` 为工作台展开的桌面态）、`cloud-gate-{1440x900,768x1024,320x640,320x720}-wb.png`、`cloud-done-1440x900.png`；
  - 落地页：`landing-{1440x900,768x1024,320x640,320x720}.png`。
- 视觉走查（自动截图人工目检）：入口/闸门/工作台/完成态排版正常，无横向溢出、无文字叠压；320 首屏主操作可见；云工作台打开时证据卡可读；离线 1366 工作台展开时标题截断可见（P2-1）。

### 3.2 响应式 / DOM / 对比度 / 键盘焦点 / aria / reduced-motion

| 项 | 离线 Harness | 云端 P1 | 落地页 |
|---|---|---|---|
| 视口覆盖 | 1440×900、1366×768、1024×768、768×1024、320×640、320×720 | 入口/闸门 1440×900、1024×768、768×1024、320×640、320×720 | 1440×900、768×1024、320×640、320×720 |
| 横向溢出（doc/body） | 全 0 | 全 0 | ≤0（`-10` 为滚动条宽度） |
| 文本对比度阈值 4.5:1 | 全通过，最低 4.79（欢迎/闸门） | 入口最低 4.97、闸门最低 4.77 | 最低 4.77 |
| 未命名可见交互控件 | 0 | 0（入口/闸门；`#cloudContext` 有 `<label for>`，已按可访问名计入） | 0 |
| 重复 ID | 0 | — | — |
| 1440 键盘焦点顺序 | 16 次 Tab 全部在视口内（skip link → 新建 → 命令 → 工作台 → 闸门处理…） | 闸门 16 次 Tab 全部在视口内（补充上下文 → 隐私 → skip link → 新建 → 工作台 → 暂停 → 闸门动作…） | — |
| 抽屉焦点陷阱/返回 | **通过**：关闭态 `inert`、0 可聚焦、0 误入；打开移焦 `btnWbClose`；8 次 Tab 0 逃逸；Esc 与关闭按钮均返回 `btnWbToggle` | **失败**：见 P1-1/P1-2 | — |
| 页签键盘/aria | 通过（selftest 与截图） | 通过：`role=tablist/tab/tabpanel`，ArrowLeft/Right 切换选中/焦点与 `aria-labelledby` | — |
| reduced-motion（`prefers-reduced-motion: reduce`） | 0 个元素残留非零 transition/animation；运行中动画 0 | 0 个元素残留非零 transition/animation；运行中动画 0 | CSS 含 `@media (prefers-reduced-motion:reduce)`（t30b/静态检查通过） |
| 外部请求 / console 错误 / 页面异常 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |

### 3.3 云端存储 / Key / CSP / 资产指纹

- **storage 长度 0**：入口 5 视口、闸门 5 视口、完成导出后均为 `localStorage.length=0`、`sessionStorage.length=0`；`document.cookie` 不含 `sa_anon`（匿名 Cookie 实测 `HttpOnly=true, SameSite=Lax`）。
- **Key 不在前端/日志/URL/导出**：
  - 静态扫描 `release/study-agent-cloud.html`、`release/study-agent-harness.html`、`release/study-agent.html`：无 `sk-…` 形态密钥、无 `process.env`/`import.meta.env`、无 `localStorage/sessionStorage.setItem`（云端唯一 `localStorage` 字样在隐私说明文案「不写 localStorage」）。
  - 运行时向 `#keyInput` 注入伪造 Key `sk-t89-FAKEKEY-9f3a7c2e1b`：输入框 `type=password autocomplete=off`；保存后请求仅 `GET /api/session`（`postData=""`、URL 不含 Key）；输入框清空；DOM/HTML/URL/storage 均无该 Key；服务端日志无该 Key、无配置密钥/指标 token；导出回包（3 个文件响应体）不含 Key 与配置密钥。
  - 导出：完成三决定（接受修改）→ 回放一致 → 导出 3 文件 `research-dossier.md` / `run-bundle.json` / `cloud-supplement.json`，提示「导出完成…（未解决缺口 2 项…）」。
- **落地页 CSP / 外链**：DOM 读取 `meta[http-equiv=Content-Security-Policy]` = `default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src data:; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`；页面 `script=0 / img=0 / iframe=0 / link=1`（仅 `data:,` favicon）；外部 `<a>` 仅 4 个白名单 GitHub 链接（`rel="noopener noreferrer"`）；Chrome 实测 0 外部请求、0 console/page 错误。注：静态部署文件仅以 `<meta>` 承载 CSP；`deploy/nginx/study-agent-cloud.conf` 未对落地页加 CSP 响应头（页面级无外链资源，未见实际风险，记录供部署核对）。
- **legacy 字节不变**：`release/study-agent.html` = **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（`39c4d3fc…13ba`）；`GET /study-agent.html` 实测同字节/同哈希。

## 4. 指纹（release 与构建确定性）

| 产物 | 字节 | SHA-256 | 与基线 |
|---|---|---|---|
| `release/study-agent.html`（legacy） | 699,675 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | 逐字节不变 |
| `release/study-agent-harness.html` | 816,295 | `48b9153d45907af205bf25e8a5e2a1f62d7e8a007b7f6acd794a1a8de5265baf` | 一致 |
| `release/study-agent-cloud.html` | 226,246 | `831d7931c59c020661516d54e2b3275d2b4f55bab1802e9fb7e46dd7044a76a2` | 一致 |
| `site/index.html` | 35,924 | `d92611200e31aa577f0cfc71ca40933a9ad2d533dbaff640fba049af6782cf89` | 一致 |

构建确定性（重构到 `/tmp` 两次，未触碰工作区 `release/`）：

```text
$ node scripts/build.mjs --out /tmp/t89-build{1,2}/study-agent.html            # EXIT 0 ×2
$ node scripts/build_harness.mjs --out /tmp/t89-build{1,2}/study-agent-harness.html  # EXIT 0 ×2
$ node scripts/build_cloud.mjs --out /tmp/t89-build{1,2}/study-agent-cloud.html      # EXIT 0 ×2
$ sha256sum /tmp/t89-build1/* /tmp/t89-build2/* release/*.html
831d7931…76a2  cloud  ×3（build1 / build2 / release 完全一致）
48b9153d…5baf  harness ×3（完全一致）
39c4d3fc…13ba  legacy ×3（完全一致）
```

## 5. 遗留风险与边界

1. **P1 抽屉焦点问题尚未修复**（`web/app.js`/`web/styles.css`）：T-88 新增的云工作台抽屉与既有移动侧栏均受影响；在修复并复验前，不应把云端称为「键盘/读屏可用」。本次按任务卡只审计、不改产品代码。
2. **`harness-ui-selftest` 环境敏感性**：本沙箱 144/145（`1366-gate-rail-names`），与验收记录 145/145 不一致；需工程确认是放宽/修正字体敏感阈值还是调整 1366 顶栏布局，并在记录中注明运行环境（Chrome 157 / Linux / Noto Sans CJK SC）。
3. **自动审计不替代真人**：无真人 5 秒/60 秒/T0–T1 记录（当前仍 0/0）；未做读屏器（NVDA/VoiceOver）人工走查；未访问真实公网检索/真实模型/线上 ECS；无痕+手机网络未验；截图与 JSON 位于本地 `private/t89/`，未进公开仓库。
4. **`t30a --no-network`**：本次未访问公网校验线上链接（`links: not-run`）；公开链接可用性以负责人部署后实测为准。
5. **Key 弹窗文案**（P2-3）可能造成误解，但无凭据发送/持久化/回显（已实测）。
6. **`cloud_ui_smoke` 的 fixture 边界**：46/46 只证明注入 fixture 下的 UI 行为，不证明真实检索质量或模型输出正确性；模型输出仍按契约标「建议（非证据）」。

## 6. 复验方式

- 复跑独立审计：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t89-baseline-audit.mjs --out-dir private/t89`
  - 当前基线预期：60 项中 50 通过；10 项失败 = P1-1/P1-2（9 项）+ P2-1（1 项）。修复 P1 后对应 9 项应转通过；P2-1 取决于工程对阈值/布局的处置。
- 复跑门禁：见 §2 表格逐条命令；本报告所有计数均取自上述实际输出（`/tmp/harness-ui-report.json`、`/tmp/cloud_ui.log`、`/tmp/t30a-report.json`、`/tmp/t30b-report.json`、`/tmp/node-tests.log` 为本次运行产物）。
