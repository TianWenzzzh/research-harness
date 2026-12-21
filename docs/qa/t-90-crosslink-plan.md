# T-90 红队独立验收计划 · 证据与主张交叉定位

> 角色：红队与质量（独立于工程；只读规格、源码与 release 产物，不改产品代码，不读作者解释）。  
> 基线：`origin/main` = `297d918f7255f87f754320bb44941822e8168559`（`docs(design): T-89 视觉/文案审计 + 云端 ⌘K 命令面板规格 (#150)`），已 `git fetch origin` 核对一致。  
> 环境：Linux 沙箱，Node `v22.23.4`，Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`），日期 2026-12-21。  
> 本次新增：`docs/qa/t-90-crosslink-plan.md`、`tests/redteam/t90-crosslink.mjs`；未改 `src/`、`web/`、`site/`、`design/`、`scripts/`、`server/` 等产品文件。  
> 口径：自动验收 + 真实 Chrome/CDP；**不是真人测试、不是读屏器人工走查、不是部署后公网验收**；「门禁全绿」不等于「用户可用」。

## 1. 验收目标与范围

T-90 设计规格 `design/t-90-evidence-crosslink.md`（共享盘 handoff `t-90-evidence-crosslink.md`，§5 实现契约）明确：

- **允许改动**：`web/template.html`、`web/app.js`、`web/styles.css`、`release/study-agent-cloud.html`（重建）、`scripts/cloud_ui_smoke.mjs`、`tests/unit/t29b-web-build.test.js`（或新增 `tests/unit/t90-*.test.js`）、必要时 `tests/redteam/`。
- **明确不改**：`src/ui/`、离线 `release/study-agent.html`（及离线 Harness）、`site/index.html`、`server/` 接口与契约、导出格式、闸门语义、模型建议标注。
- 因此本计划以**云端 P1** 为 T-90 验收主体（AC-01…AC-39 中可由黑盒真实 Chrome 验证的部分），离线 Harness 仅做**回归检查**（既有跳转、审稿行/发现卡跳转、1024 内联/320 抽屉焦点、无重复 ID、无错误），不要求离线新增交叉定位功能。

任务卡 6 个覆盖点与规格映射：

| # | 任务卡覆盖点 | 规格 AC | 验收面 | 关键判定 |
|---|---|---|---|---|
| A | 闸门主张「查看证据」→ 工作台证据页签定位/高亮正确证据卡；证据卡「关联主张」→ 正确主张；审稿发现/决定卡 → 正确目标 | AC-01/02/03/05/06/07/08/09/10 | 云端 1440/320/1024 | `#claimsList` 仅 clm-001/002/003 有 `[data-jump-evidence]`；点击 → `#wbTabEvidence` 选中、目标卡 `.is-crosslink-target`+「已定位」+ 面板顶部定位 + 焦点落卡；`#wbCrosslinkBack` 返回来源主张；证据卡 `[data-jump-claim]` 跳 `#claim-<id>`；审稿/待处理/完成态决定「查看主张」跳 `#claim-<id>` |
| B | 「复制引用」纯文本含作者/年份/标题/DOI/URL；缺失字段降级不伪造；成功/失败反馈 | AC-13/14/15/17/31 | 云端 1440/1024/320 | 3 张卡 `[data-copy-citation]`；复制文本逐字等于规格 §4.3.1 三条期望值（arXiv 无 DOI 段）；不含 `ev-`/`sha256`/`真实公开来源`/`中相关`/`未提供`/HTML/换行；成功按钮「已复制」+ hint + 播报 + 焦点留在按钮；失败（reject / clipboard 不存在）按钮「复制失败」+ hint + 只读 textarea 手动复制区 + 播报 + 不抛错 |
| C | 证据搜索与类别/相关度筛选：结果计数、清空、无结果、与页签状态一致 | AC-18…AC-23/34 | 云端 1440/320/1024 | `#evTools`/`#evSearch`/`#evSearchClear`/`#evFilterCategory`/`#evFilterRelevance`/`#evFilterReset`/`#evFilterCount` 存在且 aria 正确；`curie`→1 张 crossref、`doi`→2 张、`10.1234/ui.2001`→0 张；`medium`→3、`high`→0、`demo_corpus`→0；组合 `study+real_public+medium`→openalex；空态「没有匹配的证据卡」+ 重置；清空只清搜索；切页签/关闭重开保留；`#wbEvidenceCount` 始终 3；320 非空搜索 Esc 先清空不关抽屉 |
| D | 320 移动端跳转自动开抽屉、焦点落点、Esc/关闭返回；1024/1440 桌面行为 | AC-24…AC-29 | 云端 320/1024/1440 | 320：`.open`+scrim+`#center inert`+workbench 非 inert+`aria-expanded=true`、焦点落目标证据卡、目标高亮、Esc/关闭按钮/遮罩三路关闭回触发按钮或 `#btnWbToggle`、Tab 陷阱、证据卡「关联主张」关抽屉并聚焦主张；1024：工作台关闭时主张跳转内联 348px 打开并定位/高亮/焦点/返回/复制/筛选；记录 C-01 已知挤压不计失败；1440：348px + 闸门 2 列 + 顶栏溢出 0 |
| E | 键盘可达、aria、focus 不丢、无重复 ID；云端 `localStorage/sessionStorage` 长度 0；Key 不进 DOM/日志/导出 | AC-17/27/34/35/36/37/38 | 云端 + 仓库静态 | Tab 可达复制引用/Enter 触发/`:focus-visible` 实色 2px；`#evFilterCount` role=status aria-live=polite aria-atomic=true；列表无 aria-live；空态无 role=status；reduced-motion 0s/none；交互/导出后 storage=0、URL 不变；伪 Key/服务端 Key/指标 token 不进 DOM/URL/请求/日志/导出；构建一致、legacy/harness/site 未改 |

**不在本脚本黑盒覆盖（交工程单测/人工复核，见 §7）**：AC-04/AC-11 合成夹具（finding 关联主张有证据/无 claimId/目标缺失）、AC-16 合成卡缺失字段逐条降级、AC-32 长标题合成卡、AC-33 6 张多证据卡、AC-12 后台 `refreshRun()` 重渲染保持高亮（黑盒无稳定触发入口）、AC-35 全量对比度算法、AC-40 真实截图登记。

## 2. 基线七条门禁实测（T-90 改动前，main `297d918`）

全部在本沙箱实际运行，日志在 `/tmp/t90-baseline/`（本地证据，不入 Git）：

| # | 门禁 | 命令 | 退出码 | 实际结果 |
|---|---|---|---|---|
| 1 | 离线 Harness UI 自检 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/harness-ui-selftest.mjs --report /tmp/t90-baseline/harness-ui-report.json` | 0 | **145/145**（`total:145, passed:145, failed:0`） |
| 2 | 云端 UI smoke | `CHROME_BIN=/opt/google/chrome/chrome node scripts/cloud_ui_smoke.mjs` | 0 | **66/66**（`suite:cloud-p1-ui, mode:chrome-fixture, total:66, passed:66, failed:0`） |
| 3 | G3 材料静态检查 | `node scripts/g3_material_check.mjs --strict` | 0 | **25/25**（`ok:true`） |
| 4 | 红队 G3/G4 材料 | `node tests/redteam/t30a-materials.mjs --strict --no-network --report /tmp/t90-baseline/t30a-report.json` | 0 | `checksPassed 20/21`；`failedChecks:["site-link-count-zero"]`（已知 `data:` favicon P2）；`openP0=0 openP1=0 openP2=1`；`pendingOwner=27`；`links: not-run` |
| 5 | Node 测试 | `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` | 0 | **292/292**（`tests 292 / pass 292 / fail 0`，约 41.4s） |
| 6 | 仓库检查 + 隐私扫描 | `node scripts/check.mjs`；`node scripts/privacy_scan.mjs` | 0 / 0 | `check`: `ok:true, filesScanned:285, privacyFindings:0, dataSource.ok:true (filesVerified 3), problems:[]`；`privacy`: `ok:true, filesScanned:285, findings:[]` |
| 7 | 落地页 Chrome 复核 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t30b-site-chrome.mjs --report /tmp/t90-baseline/t30b-report.json` | 0 | `ok:true, checksPassed:2/2`；320/768/1440 无溢出、0 外部请求、CSP 通过 |

补充：`build_harness.mjs` / `build_cloud.mjs` / `build.mjs` 重建产物与 `release/` 逐字节一致（构建确定性通过，见 §3 指纹）。

## 3. 基线产物指纹（main `297d918`）

| 产物 | 字节 | SHA-256 | 说明 |
|---|---|---|---|
| `release/study-agent.html`（legacy） | 699,675 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | T-90 后必须逐字节不变 |
| `release/study-agent-harness.html` | 817,164 | `6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12` | T-90 不改离线 Harness，应不变 |
| `release/study-agent-cloud.html` | 253,013 | `282e160588a5703c4232489a9faa112b34509fe1c32f6a51411f50f557b5224b` | T-90 改动后应变化并需与源码重建一致 |
| `site/index.html` | 35,924 | `f00b948fcfc83de7565654d4b4ec2e05cdf6497d15930c126308be8eae236be0` | T-90 不应改动 |

## 4. 独立测试实现（`tests/redteam/t90-crosslink.mjs`）

- **运行方式**：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t90-crosslink.mjs [--report private/t90/report.json]`。默认写 `private/t90/report.json`，关键状态截图写 `private/t90/screenshots/`（本地证据，不入 Git）。
- **真实浏览器**：headless Chrome + CDP（`Emulation.setDeviceMetricsOverride` 320×640 / 1024×768 / 1440×900；真实键盘 `Tab` / `Shift+Tab` / `Escape` / `Enter`；`Emulation.setEmulatedMedia` reduced-motion；`Runtime.evaluate` 只做 DOM 读取、点击与事件派发）。
- **云端 fixture**：本地 `createCloudApp` + 注入 `fetchImpl`，与 `scripts/cloud_ui_smoke.mjs` / T-90 规格默认 fixture 一致：OpenAlex 1 条（长标题/DOI/URL）、Crossref 2 条（含 1 条同 DOI 去重、1 条 Marie Curie）、arXiv 1 条（无 DOI）；最终 3 张证据卡 `ev-openalex-5fe0482279` / `ev-crossref-f4fa506ffc` / `ev-arxiv-44a470c777`、10 条主张 `clm-001…clm-010`、3 条阻断发现 `fnd-001…fnd-003`（`fnd-001→clm-009`，`fnd-002/003→clm-010`）；**不访问真实外网、模型或 ECS**。
- **断言依据**：以规格 §3.2 锚点契约（`#claim-<id>`、`#evidence-<evId>`、`#finding-<fid>`、`#decision-<fid>`、`#evTools` 系列、`#wbCrosslinkBack`、`.is-crosslink-target`、`.crosslink-flag`、`[data-jump-evidence]`、`[data-jump-claim]`、`[data-copy-citation]`、`[data-ev-reset]`）和 §4.3.1 三条逐字引用文本为准，同时保留通用发现兜底。
- **复制拦截**：注入 `navigator.clipboard.writeText` 记录器，支持 `ok` / `fail`（Promise reject）/ `missing`（`navigator.clipboard` 为 undefined）三态；读取按钮文案、`data-copy-state`、hint、`.ev-copy-fallback textarea[readonly]`、`#announcer`、焦点位置。
- **安全校验**：Key 弹窗注入伪造 Key（`sk-t90-FAKEKEY-…`），捕获 CDP `Network.requestWillBeSent`（URL + postData）、服务端日志 `logs`、页面 DOM/URL、`localStorage/sessionStorage`、导出接口回包（包装 `window.fetch` 捕获 `/export` JSON），并扫描服务端配置 Key 与 metrics token 是否泄漏；静态扫描 release 三文件的 `sk-`、`process.env/import.meta.env`、`storage.setItem` 与 `web/app.js` 的 `.innerHTML =`。
- **构建一致性**：运行 `scripts/build_harness.mjs` / `build_cloud.mjs` / `build.mjs` 到临时目录，与 `release/` 比较字节与 SHA-256；并核对 legacy / harness / site 指纹未变。
- **结果策略**：每条检查记录 `{id, area, surface, severity, ac, name, passed, detail}`；`P0/P1` 失败 → 脚本退出码 1；`P2`/信息项仅记录；场景异常单独记为 `*-scenario-error`（当前基线 0 条）。

### 4.1 检查清单（100 条 + 2 条信息项）

| 组 | 检查 ID | 级别 | 通过标准 |
|---|---|---|---|
| 静态/构建（7） | `static-fingerprints`、`static-legacy-unchanged`、`static-harness-unchanged`、`static-site-unchanged`、`static-release-matches-build`、`static-no-key-storage-patterns`、`static-web-no-innerhtml` | P0–P2 | 指纹记录；legacy/harness/site 逐字节不变；release=重建；无 Key/env/storage 写入；`web/app.js` 无 `.innerHTML =` |
| 离线回归（10） | `offline-reg-1440-gate-jump`、`-review-jump`、`-finding-jump`、`-no-dup-ids`、`-console-zero`、`-storage-zero`；`offline-reg-1024-inline-close`；`offline-reg-320-drawer-focus-esc`、`-close-return`、`-no-dup-ids` | P1–P2 | 既有闸门/审稿行/发现卡跳转仍选中 clm-011；1024 内联展开/无溢出/关闭返回；320 抽屉焦点/Esc/关闭返回；无重复 ID/0 错误/不写 storage |
| A 锚点与引用（6） | `cloud-anchor-evidence-cards`、`cloud-anchor-claim-items`、`cloud-claim-view-evidence-buttons`、`cloud-anchor-review-items`、`cloud-anchor-decision-items`、`cloud-model-advisory-no-crosslink` | P0–P1 | 3 张卡有 `.ev-actions`/复制/反向关联；10 条主张有 `id=claim-<id>`/`tabindex=-1`，仅 clm-001/002/003 有查看证据，其余含无证据卡/仅分析产物；审稿/决定项锚点、查看主张按钮、aria-describedby 纯文本 span；模型建议无交叉控件 |
| A/B 主张→证据与返回（9） | `cloud-link-claim-control`、`-opens-evidence-tab`、`-target-highlight`、`-focus-target`、`-announcer-backbar`、`-return-back`、`-close-returns-trigger`、`-filter-reset-on-jump`、`-invalid-target` | P0–P1 | 打开证据页签；目标卡顶部定位 + `.is-crosslink-target` + 「已定位」+ 焦点；播报/返回条；返回条回 clm-001；关闭回触发/工作台按钮并清高亮；跳转重置筛选；无效目标播报未找到且不改高亮 |
| C 证据/审稿/决定→主张（4） | `cloud-link-evidence-back-claim`、`cloud-link-review-claim-jump`、`cloud-link-decision-pending-claim-jump`、`cloud-link-decision-completed-claim-jump` | P0–P1 | 桌面证据卡关联主张保持工作台打开并高亮/聚焦 `#claim-clm-001`；审稿 fnd-001/待处理决定/完成态记录「查看主张 clm-009」均高亮/聚焦 `#claim-clm-009` |
| D 复制引用（13） | `cloud-cite-controls`、`-success-feedback`、`-success-restore`、`-exact-openalex`、`-exact-crossref`、`-exact-arxiv`、`-no-internal-tokens`、`-failure-reject`、`-failure-tab-textarea`、`-failure-missing`、`-keyboard-enter`、`-button-height-desktop`、`cloud-a11y-focus-visible` | P0–P2 | 3 张卡复制按钮与逐字引用文本；无内部 token/占位；成功/失败反馈、手动复制区、焦点；Enter 触发；focus-visible 实色 2px；桌面高度 ≥32 |
| E 搜索与筛选（13） | `cloud-filter-tools-present`、`-search-curie`、`-search-doi`、`-search-no-match`、`-empty-reset`、`-relevance`、`-category-demo`、`-combo`、`-reset-button`、`-search-clear`、`-tab-persist`、`-no-network`、`-storage-url-zero` | P0–P1 | 工具栏/aria/计数初始 `显示 3 / 3 张`；搜索/筛选/组合结果与计数；空态与重置；清空只清搜索；切页签与关闭重开保留；无网络请求；storage=0/URL 不变 |
| E a11y/安全/布局（12） | `cloud-a11y-controls-aria`、`-no-duplicate-ids`、`-focus-not-lost`、`-reduced-motion`、`cloud-desktop-1440-overflow`、`cloud-desktop-1440-layout`、`cloud-key-modal-check`、`cloud-export-three-files`、`cloud-storage-zero-after-export`、`cloud-key-not-leaked`、`cloud-console-page-errors-zero`、`cloud-no-external-requests` | P0–P1 | 控件 aria/type/列表无 live/播报语义；无重复 ID；焦点不落 body；reduced-motion 0s/none；1440 348px+2 列+溢出 0；Key 弹窗；导出 3 文件；storage=0；Key/指标 token 不泄漏；0 console/异常/外链请求 |
| D 移动端 320（16） | `cloud-mobile-320-jump-opens-drawer`、`-target-highlight`、`-focus-target`、`-announcer`、`-esc-close-return`、`-close-button-return`、`-scrim-close-return`、`-tab-trap`、`-closed-drawer-inert`、`-esc-search-priority`、`-evidence-back-claim`、`-touch-targets`、`-overflow`、`-no-duplicate-ids`、`-storage-zero`、`-console-zero` | P0–P1 | 自动开抽屉/open+scrim+center inert+aria-expanded；目标高亮/焦点落卡/播报；Esc/关闭按钮/遮罩三路返回；Tab 陷阱；关闭态 inert；搜索 Esc 优先；证据卡关联主张关抽屉并聚焦主张；触控 ≥40px；无溢出/重复 ID/错误/storage 0 |
| D 桌面 1024（6） | `cloud-desktop-1024-claim-jump`、`-return-back`、`-evidence-to-claim`、`-copy-filter`、`-no-dup-ids`、`-console-zero` | P0–P1 | 工作台关闭时主张跳转内联 348px/证据页签/高亮/焦点/docOverflow≤0；返回条回主张；证据卡关联主张保持打开并高亮/聚焦；复制与筛选可用；无重复 ID/错误 |
| 降级/信息（4） | `cloud-empty-workspace-degraded`、`cloud-degraded-arxiv-no-doi`、`cloud-mobile-320-c02-known`（信息）、`cloud-desktop-1024-c01-known`（信息） | P1–P2 | 空工作区无工具栏/卡/复制/跳转；arXiv 无 DOI 显示未提供 DOI、无 doi.org 链接；显式记录 320 C-02（`#main` 可见高度）与 1024 C-01（顶栏溢出/标题宽/列宽）已知项，不计 T-90 失败 |

> 注：检查数合计 7+10+6+9+4+13+13+12+16+6+4 = 100（含 2 条信息项 `cloud-mobile-320-c02-known`、`cloud-desktop-1024-c01-known`；`cloud-cite-success-restore`、`cloud-cite-failure-tab-textarea`、`cloud-cite-button-height-desktop`、`offline-reg-1440-storage-zero` 为 P2）。

## 5. 当前基线执行结果（T-90 未实现，失败属预期）

命令：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t90-crosslink.mjs --report private/t90/report.json`  
实际结果：**EXIT 1；100 条检查：通过 37 / 失败 61 / 信息 2；P0 失败 28 / P1 失败 30 / P2 失败 3；场景异常 0**（完整 JSON 在 `private/t90/report.json`，截图在 `private/t90/screenshots/`）。新增本计划与脚本后复跑 `node scripts/check.mjs` / `node scripts/privacy_scan.mjs`：`filesScanned:287`（基线 285 + 本次 2 个新文件）、`privacyFindings:0`、`findings:[]`、`ok:true`（均 EXIT 0）。

### 5.1 已通过（静态/离线回归/云端既有能力）

- 静态 7 项全部通过（legacy/harness/site 逐字节不变、release 与源码重建一致、无 Key/env/storage 写入、`web/app.js` 无 `.innerHTML =`）。
- 离线回归 10 项全部通过（既有闸门/审稿行/发现卡跳转、1024 内联与关闭返回、320 抽屉焦点/Esc/关闭、无重复 ID、0 console/页面异常、不写 storage）。
- 云端既有能力通过：Key 弹窗仅检查配置、模型建议块无交叉控件、arXiv 卡未提供 DOI 且无 doi.org 链接、storage 交互/导出后长度 0、Key/指标 token 不泄漏、导出 3 文件、0 console/异常/外链请求、1440 布局（348px+2 列+顶栏溢出 0）、reduced-motion（现有卡片/主张）、无重复 ID、焦点不落 body、320 关闭态抽屉 inert、320/1024 无溢出/无重复 ID/0 错误。

### 5.2 预期失败（T-90 待实现，共 61 项）

| 组 | 失败 ID（摘要） | 当前实际证据（基线 DOM 实测） |
|---|---|---|
| 锚点与引用（5） | `cloud-anchor-evidence-cards`、`cloud-anchor-claim-items`、`cloud-claim-view-evidence-buttons`、`cloud-anchor-review-items`、`cloud-anchor-decision-items` | 3 张卡无 `.ev-actions`/`[data-copy-citation]`/`[data-jump-claim]`/`tabindex=-1`；10 条主张无 `id=claim-*`/`tabindex=-1`、无 `[data-jump-evidence]`、无「无证据卡/仅分析产物」降级文案；审稿 3 项无 `id=finding-*`/`查看主张` 按钮；待处理决定 3 项无 `id=decision-*`/`查看主张` 按钮（aria-describedby 纯文本已符合） |
| 主张→证据与返回（9） | `cloud-link-claim-control`、`-opens-evidence-tab`、`-target-highlight`、`-focus-target`、`-announcer-backbar`、`-return-back`、`-close-returns-trigger`、`-filter-reset-on-jump`、`-invalid-target` | `#claimsList` 无 `[data-jump-evidence]`（`no data-jump-evidence`）；无 `.is-crosslink-target`/`.crosslink-flag`/`#wbCrosslinkBack`；无跳转/返回/重置筛选逻辑 |
| 证据/审稿/决定→主张（4） | `cloud-link-evidence-back-claim`、`cloud-link-review-claim-jump`、`cloud-link-decision-pending-claim-jump`、`cloud-link-decision-completed-claim-jump` | 证据卡无 `[data-jump-claim]`；审稿项/决定项（含完成态记录）无 `[data-jump-claim]` |
| 复制引用（13） | `cloud-cite-controls`、`-success-feedback`、`-success-restore`、`-exact-openalex`、`-exact-crossref`、`-exact-arxiv`、`-no-internal-tokens`、`-failure-reject`、`-failure-tab-textarea`、`-failure-missing`、`-keyboard-enter`、`-button-height-desktop`、`cloud-a11y-focus-visible` | 证据卡无 `[data-copy-citation]`，无剪贴板写入、成功/失败反馈与手动复制区 |
| 搜索与筛选（12） | `cloud-filter-tools-present`、`-search-curie`、`-search-doi`、`-search-no-match`、`-empty-reset`、`-relevance`、`-category-demo`、`-combo`、`-reset-button`、`-search-clear`、`-tab-persist`、`-no-network`（注：`cloud-filter-storage-url-zero` 基线通过） | `#wbPaneEvidence` 无 `#evTools`/`#evSearch`/`#evSearchClear`/`#evFilterCategory`/`#evFilterRelevance`/`#evFilterReset`/`#evFilterCount`/`#evEmptyState` |
| a11y/降级（3） | `cloud-empty-workspace-degraded`、`cloud-a11y-controls-aria`、`cloud-a11y-reduced-motion` | 空工作区无 `#evTools`（`toolsHidden:null`）；新增控件清单为空（0 个）；无 `.ev-copy-btn` 可检查 reduced-motion（`cloud-a11y-focus-visible` 见复制引用组） |
| 移动端 320（11） | `cloud-mobile-320-jump-opens-drawer`、`-target-highlight`、`-focus-target`、`-announcer`、`-esc-close-return`、`-close-button-return`、`-scrim-close-return`、`-tab-trap`、`-esc-search-priority`、`-evidence-back-claim`、`-touch-targets` | 因无「查看证据」入口导致跳转未发生；无证据卡/工具栏/复制控件，相关焦点/高亮/触控断言失败；`cloud-mobile-320-c02-known` 已记录当前 `#main` 可见高度（信息项） |
| 桌面 1024（4） | `cloud-desktop-1024-claim-jump`、`-return-back`、`-evidence-to-claim`、`-copy-filter` | 同因无入口/无控件；`cloud-desktop-1024-c01-known` 记录当前 C-01 指标（信息项） |

> 信息项（不计门禁）：`cloud-mobile-320-c02-known`（320 等待闸门 `#main` 可见高度，已知 C-02）、`cloud-desktop-1024-c01-known`（1024 打开工作台顶栏溢出/标题宽/列宽，已知 C-01）。

## 6. 复验流程（收到工程 T-90 PR head 后）

1. `git fetch origin`，确认 `origin/main` 与 PR base；切到 PR head（或本地临时分支），记录 `git rev-parse HEAD`；确认改动范围符合规格 §5（`web/*`、`release/study-agent-cloud.html`、`scripts/cloud_ui_smoke.mjs`、`tests/unit/*`，未改 `src/`、`site/`、`server/` 契约与历史设计文档；若删改既有 `cloud_ui_smoke` 66 项或弱化断言，按红线记 P0 阻断）。
2. 核对 `static-release-matches-build`、`static-legacy-unchanged`、`static-harness-unchanged`、`static-site-unchanged` 必须全部为 true；记录新指纹。
3. 复跑七条门禁（命令见 §2），记录实际计数与退出码；与基线对比（selftest 145、cloud 66、g3 25、t30a openP0/P1=0、Node 292、check/privacy、t30b 2/2）。注意规格要求 `cloud_ui_smoke` ≥66 且新增 `cloud-crosslink-*` 全过。
4. 复跑本计划脚本：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t90-crosslink.mjs --report private/t90/report-pr.json`。通过标准：
   - 所有 P0/P1 检查通过（`ok:true`、`failedIds:[]`；2 条信息项为 null 允许）；
   - 3 条复制引用文本逐字等于 §4.3.1 期望值，失败反馈含只读手动复制 textarea；
   - 锚点/跳转/高亮/返回条/焦点落点符合 §3.2 与 §4.1/4.2；
   - 搜索/筛选计数、空态、重置、清空、页签与关闭重开保持符合 §4.4；
   - 320 抽屉焦点/三路关闭/Tab 陷阱/搜索 Esc 优先符合 §4.5；
   - 1024/1440 桌面行为通过且 C-01/C-02 已知项被显式记录；
   - 云端 storage=0、Key 不进 DOM/URL/请求/日志/导出、导出 3 文件、0 console/异常/外链请求；
   - 0 场景异常。
5. 如仍失败：按「问题 → 证据（文件:行 / 实际输出 / 截图路径）→ 影响 → 建议」写复验记录，交团队助理派工程最小修复；红队不修改产品代码，不删改失败用例求绿。
6. 若本沙箱无 GitHub 凭据：把 `docs/qa/t-90-crosslink-plan.md` 与 `tests/redteam/t90-crosslink.mjs` 的 `git diff`/bundle 导出到共享目录 `/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-90/`，并给出文件路径与 SHA-256。

## 7. 口径、边界与遗留风险

- 本计划与脚本是内部自动验收，不替代真人 5 秒/60 秒测试、读屏器（NVDA/VoiceOver）人工走查、真实公网检索或部署后验收；当前真人测试记录仍为 0/0。
- 云端 fixture 只证明注入本地数据下的 UI 行为，不证明真实检索质量或模型输出正确性；模型输出仍按契约标「建议（非证据）」。
- 复制引用只验证 UI 写入剪贴板的文本与反馈（注入 `navigator.clipboard` 记录器，覆盖成功/reject/undefined 三态），不验证系统剪贴板跨应用粘贴；AC-15 的真实浏览器安全上下文/权限弹窗需人工复核。
- 黑盒脚本不覆盖合成夹具项（AC-04/11/16/32/33）与后台 `refreshRun()` 重渲染（AC-12）：需工程在 `tests/unit/t90-*.test.js` 或 `cloud_ui_smoke` 中提供对应断言，复验时检查其存在与结果；AC-35 全量对比度与 AC-40 截图登记由既有自检/人工复核承担。
- 规格 §4.4.2 搜索字段不含 `source`，而 AC-19 期望搜索 `doi` 命中 2 张有 DOI 卡；若实现严格按字段列表（DOI 值不含 "doi" 字面）返回 0，本脚本会按 AC-19 报失败，需设计与工程确认口径后同步更新用例，不得静默放宽。
- 规格 §4.5.2 的 C-01（1024 顶栏挤压）与 §4.5.1 的 C-02（320 等待闸门 `#main` 可见高度 0）归 T-91，本脚本仅记录 `c01Known`/`blockedByC02`，不计 T-90 失败；若 T-90 实现意外修复或改变这些布局，复验时需人工确认。
- 高亮/焦点判定按规格 `.is-crosslink-target` + `.crosslink-flag` + `document.activeElement` 执行；若实现偏离规格，按实际 DOM 证据记录问题并回派工程，不降低“定位到正确目标”的要求。
- 所有截图/JSON 位于本地 `private/t90/`，按证据口径不入公开 Git；不写入真实姓名、手机号、学号、Session ID 或密钥。
