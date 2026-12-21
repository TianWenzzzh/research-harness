# T-96 · 无障碍与性能收尾规格（云端 / 离线 Harness / 落地页）

> 任务：**T-96**（产品设计 · 无障碍与性能收尾规格；只写 `design/t-96-a11y-perf.md`，不改产品代码、测试、`site/` 与历史设计文档）
> 日期：2026-12-21
> 基线：`origin/main` = `f139fbd`（`f139fbdd9cb22c6bfbe3f348cd4f54a79cd91053`，`feat(ui): T-95 全状态视觉与文案收口 (#166)`）；`git fetch origin` 后本机 `HEAD` 与 `origin/main` 一致，工作区干净。
> 被测物（走查时实测 `wc -c` + `sha256sum`，走查前后未变）：
> - 落地页 `site/index.html`：**43,471 B** / `c96dfa3a76f89f037d3e0443e7c422df28abd90aef885eafbcd753f02a7ca8af`（短 `c96dfa3a…a8af`）
> - 离线 Harness `release/study-agent-harness.html`：**962,086 B** / `b17fdda7894e03b6f3495c888467bd610350b0c9c9e801161d2753a8bd26d6ce`（短 `b17fdda7…d6ce`）
> - 云端 `release/study-agent-cloud.html`：**348,170 B** / `505c3daa75d74e4268fee64cdd9566b1ebbf0beea4e15990d0b3a496eae8d40d`（短 `505c3daa…d40d`）
> - legacy `release/study-agent.html`：**699,675 B** / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（短 `39c4d3fc…13ba`，未变）
> 性质：内部设计规格 + 真实 Chrome/CDP 走查（云端使用本地 `createCloudApp` + 本地 fixture，**不访问真实外网/模型**；离线为 `file://` 打开只读单文件；落地页为本地静态服务只读 `site/index.html`；**不是真人测试，不构成辅助技术实测或合规结论**）
> 口径：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 记录保持 **0/0**；未做真人测试、未做读屏器人工走查、未做真机/触屏/跨浏览器；不编造用户、Session、截图或数据；不写「无障碍合规 / 读屏器验收 / WCAG 合规 / 保证 / 100% / 首创 / 世界顶尖 / 全面领先」；不把自动化测试通过等同于用户可用。
> 标记：**A-xx** 为本次走查问题，**D-xx** 为规格决策，**AC-xx** 为验收判据（本任务均未运行）。
> 关联：`t-95-state-copy.md`（共享盘：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-95/t-95-state-copy.md`；仓库内暂无此文件）、[t-89-visual-audit.md](t-89-visual-audit.md)、[t-93-offline-harness.md](t-93-offline-harness.md)、[t-94-landing-page.md](t-94-landing-page.md)、[web/app.js](../web/app.js)、[web/styles.css](../web/styles.css)、[web/template.html](../web/template.html)、[src/ui/harness.js](../src/ui/harness.js)、[src/ui/harness.css](../src/ui/harness.css)、[src/ui/app.js](../src/ui/app.js)、[site/index.html](../site/index.html)

---

## 0. 基线核对与前置差异（先报告）

1. **基线一致**：`git fetch origin` 后 `origin/main = HEAD = f139fbd`；当前分支 `trae/agent-2fb9e2da67d3fdc0` 干净。设计侧 `gh auth status` 未登录、无 `GH_TOKEN`，未 push/建 PR/跑 CI；本地提交与 patch/bundle 已导出到共享目录（见 §15 与 HANDOFF）。
2. **T-95 已合并并实现**（`#166`）：实测指纹与 T-95 设计文档记录的「走查时基线」（cloud 337,320 / harness 955,162 / site 43,836 / legacy 699,675）已不同：当前 cloud **348,170**（+10,850，+3.22%）、harness **962,086**（+6,924，+0.72%）、site **43,471**（−365，−0.83%）、legacy **699,675**（0）。本报告一律以当前 main 实测为准，不回改历史文档。
3. **T-95 实现与 T-95 规格的差异（只记录，不在 T-96 范围重开）**：
   - 云端与离线焦点环已按 T-95 D-14 改为实色 `#18181B` 2px（本次实测全部 Tab 停靠点对比度 16.97–17.72:1）；**落地页未同步**，仍为 `rgba(24,24,27,.45)`（2.92:1，见 A-01）。
   - 状态词实际保留 `等待人工决定` / `等待人工决定 · 3 条阻断项待处理`（T-95 规格 §5 写的是 `等待人工 · N 项待处理`）；`#latestEvent` 仍为 `seq N · …`（T-95 规格 §4.2 写的是 `第 N 条 · …`）。T-96 的 aria-live/播报示例按**当前实际文案**描述，不要求 T-96 改文案。
   - T-95 采用「末尾追加 `!important` 覆盖块」实现焦点/禁用态（`web/styles.css:1602-1608`、`src/ui/harness.css:1621-1641`），旧规则仍留在文件内（见 §9、A-17）。
4. **未改动范围**：只新增 `design/t-96-a11y-perf.md`；未改 `web/`、`src/`、`site/`、`release/`、`tests/`、`scripts/`、`server/` 与任何历史设计文档。走查脚本与截图位于 `private/t-96/`（已 `.gitignore`），另复制共享目录。

---

## 1. 方法、覆盖与证据

### 1.1 环境与工具

- 浏览器：真实 Chrome **157.0.8103.38**（`/opt/google/chrome/chrome`）headless + CDP；Node **v22.23.4**。
- 走查脚本（只读产品代码，位于 `private/t-96/`，不入仓库；共享副本 `t-96/scripts/`）：
  - `lib.mjs`（Chrome/CDP 启动与按键/点击/输入；修正 `pressKey` 支持 Ctrl/Meta/Shift 修饰与 Enter/Space 激活）
  - `audit-lib.mjs`（页面内探针：文本/占位符/语义色对比度、浅底 alpha、触控目标、可聚焦清单、live/busy 清单、焦点环读数、live 变更记录器、真实 Tab 走查、陷阱走查、reduced-motion 全元素扫描）
  - `capture-landing.mjs`、`capture-cloud.mjs`、`capture-offline.mjs`（4 视口关键状态 + 截图 + 交互测试）
  - `analyze-css.mjs`（CSS 规则/重复/覆盖/`!important`/`:root`/`outline:none`/token、构建体积/确定性、CDP 规则使用率映射）
  - `dead-selectors.mjs`（静态 token-missing 死选择器候选）
  - `summarize.mjs`、`query.mjs`（manifest 汇总/定向查询）
  - `verify-interactions.mjs`、`verify-2.mjs`、`verify-3.mjs`、`verify-4.mjs`、`verify-5.mjs`、`debug-1024*.mjs`、`debug-clicks.mjs`、`debug-stack.mjs`（补充键盘/回焦/inert/根因验证）
- 视口：**1440×900、1024×768、768×1024、320×640**；每视口独立加载/独立 app 实例/独立跑演示。
- 截图：**154 张真实 PNG**（`Page.captureScreenshot` 原图，未合成、未裁剪、未修图），全部 0 横向溢出（`docOverflow ≤ 0`），三端 **0 console error、0 页面异常**。
  - 落地页 **16 张**：`private/t-96/shots/landing/`（`landing-{vp}-first|full|focus-cta|focus-nav.png`）
  - 云端 **79 张**：`private/t-96/shots/cloud/`（`cloud-{entry|running|gate|gate-card|done|failed|degrade-upstream|wb-evidence|wb-filter-empty|wb-filter-hit|wb-copy|wb-artifacts|palette|sidebar-drawer|export-confirm|export-preview|nokey-entry|key-modal|focus-primary|focus-gate|focus-resizer}-{vp}.png`）
  - 离线 **59 张**：`private/t-96/shots/offline/`（`offline-{welcome|running|paused|gate|gate-card|route-guard|wb-evidence|wb-filter-empty|wb-filter-hit|wb-copy|sidebar-drawer|palette|export-modal|export-preview|done|focus-welcome|focus-gate|focus-resizer}-{vp}.png`）
- 探针原始数据：`private/t-96/manifests/`：`manifest-landing.json`、`manifest-cloud.json`、`manifest-offline.json`、`css-analysis.json`、`dead-selectors.json`、`verify-interactions.json`、`verify-2.json`、`verify-3.json`、`verify-4.out`、`verify-5` 输出；汇总 `summary.txt`、`query.txt`。
- 共享盘副本：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-96/`（`shots/`、`manifests/`、`scripts/`、`t-96-a11y-perf.md`、`t-96-design.patch`、`t-96-design.bundle`、`HANDOFF.md`）。

### 1.2 覆盖矩阵（状态 × 表面 × 视口）

> 说明：云端 fixture 注入 3 条证据（OpenAlex 1 + Crossref 1 + arXiv 1，本地桩返回，标题/作者为测试夹具）；离线为内置 UCI 演示；落地页静态无脚本。**落地页无动态状态、无弹窗/抽屉/命令面板/aria-live**；**离线无上游降级/无 Key 降级/无运行时失败路径**（以范围守卫替代）；**云端无独立范围守卫**。

| 状态 / 交互 | 云端（fixture） | 离线 Harness（内置演示） | 落地页（静态） |
|---|---|---|---|
| 欢迎 / 入口 | `cloud-entry-{vp}.png`、`cloud-focus-primary-{vp}.png` | `offline-welcome-{vp}.png`、`offline-focus-welcome-{vp}.png` | `landing-{vp}-first/full.png`、`landing-{vp}-focus-cta/nav.png` |
| 运行中 / 暂停 | `cloud-running-{vp}.png` | `offline-running-{vp}.png`、`offline-paused-{vp}.png` | 不适用 |
| 等待人工闸门 | `cloud-gate-{vp}.png`、`cloud-gate-card-{vp}.png`、`cloud-focus-gate-{vp}.png` | `offline-gate-{vp}.png`、`offline-gate-card-{vp}.png`、`offline-focus-gate-{vp}.png` | 缩影内静态「等待人工闸门」块 |
| 失败 / 降级 | `cloud-failed-{vp}.png`（检索为空）、`cloud-degrade-upstream-{vp}.png`（LLM 503 到闸门） | `offline-route-guard-{vp}.png`（范围守卫） | 不适用 |
| 无 Key / Key 弹窗 | `cloud-nokey-entry-{vp}.png`、`cloud-key-modal-{vp}.png` | 不适用 | 不适用 |
| 工作台（证据 / 筛选 / 复制 / 产物） | `cloud-wb-evidence|wb-filter-empty|wb-filter-hit|wb-copy|wb-artifacts-{vp}.png` | `offline-wb-evidence|wb-filter-empty|wb-filter-hit|wb-copy-{vp}.png` | 不适用 |
| 工作台抽屉 / 覆盖式 | `cloud-wb-evidence-{vp}.png`（1024 覆盖式、768/320 抽屉；1440 内嵌） | `offline-wb-evidence-{vp}.png`（1024 覆盖式 360、768 抽屉 360、320 抽屉 294、1440 内嵌） | 不适用 |
| 侧栏抽屉 | `cloud-sidebar-drawer-{vp}.png`（768/320） | `offline-sidebar-drawer-{vp}.png`（768/320） | 不适用 |
| 命令面板 | `cloud-palette-{vp}.png` | `offline-palette-{vp}.png` | 不适用 |
| 导出确认 / 预览 | `cloud-export-confirm-{vp}.png`、`cloud-export-preview-{vp}.png` | `offline-export-modal-{vp}.png`、`offline-export-preview-{vp}.png` | 不适用 |
| 完成 | `cloud-done-{vp}.png` | `offline-done-{vp}.png` | 不适用 |
| 调宽手柄焦点 | `cloud-focus-resizer-{vp}.png`（1440） | `offline-focus-resizer-{vp}.png`（1440） | 不适用 |

> `{vp}` = `1440x900` / `1024x768` / `768x1024` / `320x640`。

---

## 2. 问题（现状走查结论，按优先级）

> 级别：P0 = 阻断核心任务或造成错误结论/数据风险；P1 = 明显损害键盘/辅助技术可用性或与任务规格直接冲突；P2 = 一致性与打磨。**P0：0 项。**

### 2.1 P1

| ID | 问题 | 关键证据（实测 / 截图 / 代码） | 目标 |
|---|---|---|---|
| **A-01** | **落地页焦点环对比度不足（2.92:1 < 3:1），T-95 D-14 未落到落地页**：`site/index.html:43` 仍为 `:focus-visible{outline:2px solid rgba(24,24,27,.45);outline-offset:3px}`；4 视口全部 Tab 停靠点（1440/1024/768 各 15 个，320 11 个）实测 `rgba(24,24,27,0.45)` 对白底 **2.92:1**、对浅灰底 **2.89:1**；CTA 与顶栏链接聚焦截图可见但偏淡。云端/离线同项已达标（实色 `rgb(24,24,27)` 2px，16.97–17.72:1）。 | `manifest-landing.json` `viewports.*.tabSeq/ctaRing/navRing`；`shots/landing/landing-*-focus-cta.png`、`-focus-nav.png`；`site/index.html:43`；对照 `web/styles.css:1603`、`src/ui/harness.css:1622` | §3、§8、AC-01、AC-36 |
| **A-02** | **离线 ≤1199：闸门决定后工作台覆盖层/抽屉自行打开（T-93 扫描点击泄漏），并导致导出弹窗关闭后焦点落 `body`**：`src/ui/harness.js:2942` `t93EnsureClaimMapScanned()` 合成 `b.click()` 点击 `.wb-claim[data-claim]`；合成事件冒泡到 `src/ui/app.js:3711-3713`（`[data-claim]` → `selectClaim`）→ `src/ui/app.js:3141-3151` → `openWbForContext()`（`:2421-2433`）把 `view.wbOpen` 置 true；在 1024–1199 被 T-93 解释为覆盖式、≤1023 为抽屉 → 工作台弹出、`#center` 被置 `inert`+`aria-hidden`、`body` 残留 `harness-wb-open harness-t93-overlay-open`。实测 1024 点击 `#gateConfirm`（手动改写）后 `#app` 由 `app wb-closed` 变 `app`、`#center inert=true`、`body` 覆盖层类残留（`debug-1024c.mjs`、`debug-clicks.mjs`、`debug-stack.mjs` 栈指向 `selectClaim→openWbForContext`）；离线 1024/768/320 导出弹窗关闭后 `document.activeElement` 为 `body`（触发按钮 `查看导出清单` 位于被 `inert` 的 `#center` 内，`inertAncestor=true`），仅 1440 回到触发按钮。 | `manifest-offline.json` 1024/768/320 `export.closedActive/closedBtn/preview.closedByEsc` 均为 `body`；`manifests/verify-2.json` `offline.exportEsc1024`（`active=body`、`trigger.inertAncestor=true`）、`wbScrimClose1024`/`wbEscClose1024` 正常；`private/t-96/debug-clicks.mjs`、`debug-1024c.mjs` 输出；`src/ui/harness.js:2915-2989`、`src/ui/app.js:3711-3713,3141-3151,2421-2433` | §5、§6、AC-23、AC-22 |
| **A-03** | **离线命令面板 Ctrl+K 打开后 Esc 关闭，焦点落 `body`**：`src/ui/harness.js:193-200` `closePalette()` 回焦条件为 `(lastFocus && document.contains(lastFocus) ? lastFocus : btn)`，未排除 `document.body`；Ctrl+K 打开时 `lastFocus=body`（`document.contains(body)=true`）→ 关闭后聚焦 `body`。实测 `verify-interactions.offline.escCloseActive=body`；若先聚焦触发按钮再点击打开，关闭可回 `#btnHarnessCmd`（`btnCloseActive=btnHarnessCmd`）。云端同路径正确（`web/app.js:4192` 排除 `document.body`，Esc 回 `#btnPrimaryAction`/`#btnCloudCmd`）。 | `manifests/verify-interactions.json` `offline.ctrlKOpen/ctrlKActive/escCloseActive/btnCloseActive`；`offline.palette.closedActive`（manifest 中字段）；`src/ui/harness.js:193-200`；对照 `web/app.js:4185-4195` | §6、AC-24 |
| **A-04** | **云端 Key 弹窗打开时背景未隔离（`#app` 无 `inert`/`aria-hidden`）**：`web/app.js:461-471 openKeyModal()` 只显示弹窗并聚焦 `#keyInput`，未调用 `setAppModalInert(true)`；4 视口实测 `#app inert=false, aria-hidden=null`（弹窗 `role=dialog aria-modal=true` 存在、Tab 陷阱有效、Esc 回 `#btnPrimaryAction`）。导出确认/预览弹窗有正确隔离（`#app inert=true aria-hidden=true`）。 | `manifest-cloud.json` 各视口 `keyModal.inert.app`、`keyModal.trapFwd/trapBack`、`keyModal.closedActive`；`manifests/verify-interactions.json` `cloud.keyModal.appInert=false`；`web/app.js:461-471,2858-2870,2914` | §5、AC-18 |
| **A-05** | **离线侧栏抽屉（≤1023）打开时主区 `#center` 未隔离（无 `inert`/`aria-hidden`）**：`src/ui/app.js:2306-2317 syncDrawerAccessibility()` 仅切换 `#sidebar`/`#workbench` 的 `inert`/tabindex；768/320 实测打开侧栏后 `#center inert=false aria-hidden=null`、`#workbench inert=true`；Tab 陷阱有效、Esc/遮罩回 `#btnMobileAgents`。云端侧栏抽屉打开时 `#center`/`#workbench` 均 `inert+aria-hidden`（`web/app.js:996-999`，实测通过）。 | `manifest-offline.json` 768/320 `sidebar.inert`；`manifests/verify-2.json` 320 `sideOpen320.inert`；`src/ui/app.js:2306-2317,2366-2397`；对照 `web/app.js:987-1000` | §5、AC-20 |
| **A-06** | **离线完成态决策结果文本对比度 4.48:1 < 4.5**：完成后 `已接受修改`（12px/700）与 `.f-result`（12px/400）颜色 `rgb(15,118,110)` 位于淡绿底上，4 视口均 **4.48:1**（2 处违规）；T-95 扫描未覆盖该状态。其余离线状态 0 违规（最低 4.83–5.94）；云端全部状态 0 违规（最低 4.70）；落地页 0 违规（最低 4.77）。 | `manifest-offline.json` 各视口 `done.probe.contrast.violations`；`offline-done-{vp}.png`；`src/ui/harness.css` 决策结果样式 | §8、AC-34 |
| **A-07** | **离线浅底叠加 alpha > 8%**：含文字元素的非透明浅色叠加背景实测：`.kbd` `rgba(24,24,27,0.114)`、`.tag.primary` `0.114`、`.cnt` `0.153`、`.claim-flag`（ok/warn/override）`0.09`、`.tag .f-status`（danger/warn/ok）`0.09`、`.claim.is-overridden` `0.094`；gate 状态 33–40 个、done 40 个元素 >8%。云端 0 个（有效 token 第二 `:root` 为 0.05/0.06/0.07）；落地页 0 个（0.06–0.07）。根因：`src/ui/harness.css` 规则内直接写 0.09–0.153，未走 ≤8% token。 | `manifest-offline.json` 各视口 `gate/done.probe.tinted`、`tintedOver8Count`；`manifest-cloud.json`、`manifest-landing.json` `tintedOver8Count=0`；`src/ui/harness.css:8-45,1221-1260` 等 | §8、AC-37 |
| **A-08** | **触控目标 <40px 在 768 与 320 仍大量存在**：320：cloud gate 6、done 7、running 7、failed 8、keyModal 5；offline gate **21**、done 10、running 6、welcome 5、paused 8、routeGuard 5。768：cloud gate **42**、upstream 46、done 27、failed 20、running 17、entry 6；offline gate **40**、done 14、paused 12、routeGuard 11、running 10、welcome 7。代表项：`.skip-link` 高 37.2–39；`#btnMobileAgents` 30×30（cloud）/32×32（offline）；`#btnCloudCmd` 76×30、`#btnHarnessCmd` 48×27.3；`#btnWbToggle` 高 29.2–30（cloud 320 为 32×40）；`#btnWbClose` 28×28（768，离线 40px 规则只在 ≤480 生效）；`.wb-tab` 高 39.2（768）；`summary` 17–24.2 高；`.link-btn` 17–27.2 高；`#btnStep` 24×27.2；`#btnSummaryToggle` 76.5×27.2；`#btnRun/#btnPause` 高 35.5；`textarea#cloudQuestion` 高 24；`#wbtab-artifacts` 38×40（320）；`#evtab-*` 高 29.2。根因：40px 规则集中在 `max-width:720/480/420` 与部分控件，768 平板不命中；摘要/行内链/文本域未纳入。**注**：离线 `src/ui/harness.css:799-803` 有 `@media (pointer:coarse)` 44px 规则（覆盖 `.btn/.icon-btn/.wb-toggle/.harness-cmd-btn/.wb-tab/.wb-close/.side-close/.modal-close/.bs-item/.bs-toggle`），真实粗指针平板会命中；但本次 768 走查为 headless 桌面指针（`pointer:fine`），且 `summary`/`.link-btn`/`#btnStep`/文本域等不在该规则内；云端无 `pointer:coarse` 规则。 | `manifest-cloud.json`/`manifest-offline.json` 各视口 `touch.lt40Count/lt40`；`cloud-gate-{vp}.png`、`offline-gate-{vp}.png`、`offline-welcome-{vp}.png`；`web/styles.css:1156-1215,1470-1515`、`src/ui/harness.css:799-803,1597-1616` | §7、AC-31、AC-32 |
| **A-09** | **离线命令面板缺结果计数/空态 live region**：`#harnessPalette` 无 `[role=status]`/`[aria-live]`（`palette.status.hasStatus=false`）；搜索过滤仅重绘列表，不播报结果数或 `没有匹配的命令`。云端有 `#cloudHpStatus role=status aria-live=polite`，实测播报 `可用命令 7 条`/`可用命令 3 条`/`没有匹配的命令`（`cloudHpStatus[status]`）。 | `manifest-offline.json` `palette.status.hasStatus=false`；`manifest-cloud.json` `palette.search.status`、`paletteAnn`；`manifests/verify-3.json` `cloud.paletteEmpty`；`src/ui/harness.js:51-62,144-170`；对照 `web/app.js:3980-3984,4105-4125` | §4、§6、AC-13、AC-24 |
| **A-10** | **云端 320 主状态 live region `#cloudStatus` 被 `display:none` 隐藏**：≤420 时 `#cloudStatus` 计算样式 `display:none`（4 状态均如此），而它是 `role=status aria-live=polite`；工作区状态由可见的 `#latestEvent`（polite atomic）与 `#composerHint`（polite）承载，但**入口态** `#latestEvent`/`#composerHint` 位于 `hidden` 的 `#workspaceView` 内，320 入口无可见/可访问状态 live 区（`#cloudStatus` 不可见）。768 时 `#cloudStatus` 可见。 | `manifests/verify-2.json` `cloud.visEntry320`（`cloudStatus.display=none`、`latestEvent.hiddenAttr=true`、`composerHint.hiddenAttr=true`）、`visGate320`（`cloudStatus.display=none`、`latestEvent/composerHint` 可见）；`manifest-cloud.json` `gate.probe.liveEls`（320 `cloudStatus` `vis=false`，768 `vis=true`）；`web/styles.css:1511`（`@media (max-width:480px) .topbar #cloudStatus { display: none; }`） | §4、AC-14 |
| **A-11** | **云端失败/上游降级无 `#announcer` 播报，且次级降级抢焦点到标题**：检索为空失败与上游 503 到达闸门时，降级卡以 `role=alert` 插入 `#streamDegrade`（`aria-live=off`），`#announcer` 无记录（`failedAnn`/`upAnn` 无 `announcer` 项）；同时焦点被移到卡片标题 `h3#degrade-retrieval-empty-title` / `h3#degrade-upstream-title`（4 视口 `probe.active` 均为该 `h3`）。上游 503 属「等待人工」主状态下的次级降级，此时抢焦点会打断用户正在处理的闸门表单；失败态为主状态，移焦到标题可接受。 | `manifest-cloud.json` `failed.ann/degradeUpstream.ann`、`failed.probe.active`、`degradeUpstream.probe.active`；`web/app.js:800-811`；`cloud-failed-{vp}.png`、`cloud-degrade-upstream-{vp}.png` | §4、AC-09、AC-10 |

### 2.2 P2

| ID | 问题 | 关键证据 | 目标 |
|---|---|---|---|
| **A-12** | **抽屉/覆盖层开关无显式 live 播报**：cloud 侧栏/工作台、离线侧栏/工作台开合时 `#announcer`/`#routeAnnounce` 无对应文本（`sidebar=[]`；`wbOpen` 仅 `traceEmptyHint` 隐藏属性变化或 `progressText/stream` 更新）；但焦点移入 `#btnSideClose`/`#btnWbClose`、关闭回触发按钮、`aria-expanded` 同步均正常。 | `manifest-cloud.json` `palette/sidebar/workbench` `ann`；`manifest-offline.json` `workbench.annOpen/annClose`、`sidebar.ann`；`web/app.js:1028-1041,1100-1156`、`src/ui/app.js:2366-2397` | §4（D-04）、AC-13 |
| **A-13** | **云端跳过链接激活后焦点落 `body`（未显式移焦 `#main`）**：`site` 无脚本不适用；云端 `#main` 无 `tabindex`、无 skip-link 处理，Enter 后 `active=body`、`location.hash=#main`、下一次 Tab 进入 `#btnOpenKeyFromStatus`（功能上跳过侧栏/顶栏，但无可见焦点落点）；离线已实现移焦 `#stream`（`tabindex="-1"`）且焦点环可见（17.72:1）。 | `manifests/verify-5` 输出；`manifests/verify-4.out` `offlineSkip`；`web/template.html:11,87`、`src/ui/harness-template.html:74`、`src/ui/app.js:3892-3901` | §3、AC-06 |
| **A-14** | **离线页签 roving：焦点在非选中页签时方向键按「选中页签」而非「焦点页签」移动**：gate 态选中 `wbtab-gate`，脚本先聚焦 `wbtab-evidence` 再按 `ArrowRight`，焦点跳到 `wbtab-trace`（gate 的下一项）而非 `wbtab-gate`（evidence 的下一项）。正常由选中页签起步时行为正确（ArrowRight/Left/Home/End、自动激活、`aria-selected`/tabindex/`aria-labelledby` 同步均通过）。 | `manifest-offline.json` 各视口 `workbench.tabKey`（`start: active=wbtab-evidence / sel=wbtab-gate` → `ArrowRight: active=wbtab-trace`）；`src/ui/app.js` 页签键盘处理 | §6（D-09）、AC-25 |
| **A-15** | **可访问名残留内部 id（T-95 可见文案清理未覆盖 `aria-label`/按钮文本）**：云端闸门与工作台按钮文本/可访问名 `查看主张 clm-009`、`关联主张 clm-001`；离线闸门可访问名 `阻断fnd-003clm…`、`查看证据链`（aria-label 含 `fnd-*`/`clm-*`）；离线 evidence 卡可访问名含 `ev-*`（`已定位证据卡 ev-004` 类播报）。屏幕阅读器会读出内部 id；与 T-95 AC-07/AC-12 的「主可见不出现内部 id」相邻，属 a11y 名称质量问题。 | `manifest-cloud.json` `gate.probe.focusables`（`查看主张 clm-009/010`）；`manifest-offline.json` 1440/320 `gate.probe.focusables`（`阻断fnd-003clm`、`建议fnd-001clm`）；`manifests/verify-interactions.json` `offline.copy/jump` 播报含 `clm-001`；`web/app.js`、`src/ui/app.js`、`src/ui/harness.js` 文案拼接 | §3.4、AC-03（可访问名规则） |
| **A-16** | **落地页 40–43px 触控目标（≥40 达标、未到 44）**：1440 `lt44=10`、1024/768 `lt44=9`、320 `lt44=6`，`lt40=0`；主要是顶栏链接/页脚链接 44 高以内、按钮 40–43。满足 40 下限；44 为推荐值。 | `manifest-landing.json` 各视口 `probe.touch`；`landing-{vp}-full.png` | §7、AC-31/32 备注 |
| **A-17** | **CSS 卫生：重复/覆盖/`!important`/死选择器/旧焦点规则残留**：见 §9 表。云端 `web/styles.css`：939 规则、3,433 声明、2 个 `:root`、56 `!important`、284 重复选择器、600 被覆盖声明、45 个 token-missing 死选择器候选（`.cloud-badge`、`.top-status`、`.layout`、`.workspace-head*`、`.lead`、`.composer-actions`、`.stream-details*`、`.privacy-constant`、`.fi-actions/.fi-action-row`、`.ef-row/.ef-meta`、`.degrade-card.neutral`、`.cloud-nav*`、`.btn.secondary*`、`.wb-rereplay-box` 等）、6 处 `outline:none`（`:focus-visible` 3 处定义 95/759/1603，旧 `#cloudQuestion` 1106、输入框 808、`.hp-input` 1443 仍留、由末尾 `!important` 覆盖）；离线 `harness.css`：949 规则、2,783 声明、2 `:root`、91 `!important`、262 重复选择器、432 被覆盖声明、6 处 `outline:none`（632/896/908/909）、T-95 覆盖块 1621–1641；`styles.css`：828 规则、118 重复、10 被覆盖、18 `!important`（与 legacy 共享，冻结）；落地页：250 规则、70 重复、3 `!important`、0 被覆盖。 | `manifests/css-analysis.json` `static`；`manifests/dead-selectors.json`；`manifests/query.txt`；`web/styles.css:1,711,759,808,1106,1125,1443,1602-1608`；`src/ui/harness.css:8,632,896,908-909,1221,1621-1641` | §9、AC-39～AC-42 |
| **A-18** | **构建体积增长与未用规则**：相对 T-95 基线，cloud +10,850 B（+3.22%，348,170 B；gzip9 79,449 B；CSS 98,018 / JS 220,493）、harness +6,924 B（+0.72%，962,086 B；gzip9 224,933 B；CSS 180,875 / JS 611,304 / HTML 169,907）、site −365 B（43,471 B；gzip9 12,084 B）、legacy 0（699,675 B；gzip9 162,244 B）。CDP 规则使用率（4 视口走查并集）：cloud 774/939 命中、**165 未命中**；offline 1,483/1,777 命中、**294 未命中**；landing 227/250 命中、23 未命中（含 `:hover`/滚动条伪元素/未走状态，不能直接等同死规则）。构建确定性当前通过（两轮构建 sha 一致且与 `release/` 逐字节一致）。 | `manifests/css-analysis.json` `sizes/usage`；`private/t-96/builds/*`；`scripts/build_cloud.mjs`、`scripts/build_harness.mjs`、`scripts/build.mjs` | §9、AC-41～AC-44 |
| **A-19** | **云端入口自动聚焦主按钮导致首次 Tab 从页面中部开始**：`loadSession()` 完成后若焦点在 `body` 自动聚焦 `#btnPrimaryAction`（`web/app.js:4543-4550`）；随后 `blur` 再 Tab 实测先到 `#btnPrivacyEntry` → 浏览器 UI → 再回 `skip-link`；`focusables` DOM 顺序仍为 skip-link → 侧栏 → 顶栏 → 入口。焦点可见且 Shift+Tab 可回前序控件，但初次 Tab 的感知顺序不是从文档开头。 | `manifest-cloud.json` `entry.probe.focusables`（DOM 顺序 8 项）、`entry.tabSeq`（从 `btnPrivacyEntry` 起）；`web/app.js:4543-4550` | §3（D-01）、AC-05 |

**现状已符合 / 本波不可回归**：

- 三端 4 视口全部走查状态 `docOverflow ≤ 0`、`bodyOverflow ≤ 0`；0 console error、0 页面异常。
- 云端/离线全部 Tab 停靠点 `:focus-visible` 为实色 `rgb(24,24,27)` 2px，对比度 **16.97–17.72:1**（≥3:1）；输入框/文本域/搜索框/下拉均可见焦点（含 `#cloudQuestion`、`#evSearch`、`#evFilterCategory`、`#hpInput`、`#questionInput`）。
- 云端/落地页文本对比度全状态 0 违规（cloud 最低 4.70，landing 4.77）；禁用按钮/占位符/语义 chip 全部 ≥4.5（cloud `.btn:disabled` 7.03、`.chip.ok` 4.97、`.badge.real` 4.97、placeholder 5.04–5.26）。
- reduced-motion：模拟 `prefers-reduced-motion: reduce` 后全元素扫描（含 `::before/::after`）**0 个**仍有过渡/动画（正常模式 19–72 个），`html scroll-behavior=auto`；三端全部状态/视口通过。
- 陷阱与回焦（除 A-02/A-03/A-04/A-05 外）：cloud 工作台覆盖式/抽屉、侧栏抽屉、导出确认/预览、Key 弹窗 Tab 循环与 Esc 回焦通过；offline 工作台覆盖式/抽屉、导出弹窗（1440 验证）、预览 Esc、命令面板关闭按钮路径通过；1024 覆盖式与 320 抽屉宽度（offline 360/294、cloud 360/294）与 `#center/#sidebar inert+aria-hidden` 通过。
- 键盘可达：命令面板（按钮/Ctrl+K/Meta+K 打开、↑↓ 循环、Enter 执行、Esc 关闭）、页签四键（选中页签起步）、调宽键盘（←/→/Home/End/Enter，`aria-valuenow` 与渲染宽度一致 348/332/300/560/348）、证据筛选/Esc 清空/复制引用/主张↔证据跳转与返回条、导出确认/预览 Enter 触发、离线 Ctrl/Cmd+Enter 提交闸门表单均实测通过（A-02/A-03/A-09/A-14 除外）。
- `aria-busy`：cloud 运行中 `#progressWrap/#progressSection/#streamLog` = true、闸门/完成 = false；导出 `#exportSection` true→false；离线运行中 `#progressText/#stream` = true、闸门/完成 = false；导出 manifest 保持 `aria-busy="false"`（不伪造 loading）。
- 离线路由守卫：焦点落 `#routeResultTitle` 并 `#routeAnnounce` 播报；离线 skip-link 聚焦 `#stream`；云端 `#streamLog` 保持 `aria-live="off"`；列表不整表播报。

---

## 3. 规格 1 · 焦点顺序与可见焦点

### 3.1 可见焦点（D-01）

- **统一焦点环**：三端 + 所有覆盖层/抽屉/弹窗/命令面板：`:focus-visible { outline: 2px solid #18181B; outline-offset: 2px; border-radius: 6px; }`；输入类 `textarea/input/select:focus-visible` 可用 `outline-offset: 0`（或 2px），颜色必须实色 `#18181B`。焦点环对相邻底色的对比度 **≥3:1**（实色 `#18181B` 对 `#FFFFFF` = 17.72:1、对 `#FAFAFA` = 16.97:1、对 `#F4F4F5` = 15.48:1）。
- **落地页必须修复**：`site/index.html:43` 的 `rgba(24,24,27,.45)` 改为实色 `#18181B`（offset 3px 保持或统一 2px）；修复后 4 视口全部 Tab 停靠点 ≥3:1（当前 2.92/2.89 不达标）。
- **禁止裸 `outline:none`**：任何可聚焦控件不得只有 `outline:none` 而无可见替代（实色 outline、或父容器 `:focus-within` 实色 2px outline + 足够对比的边框/阴影）。清理以下旧规则（与 §9 联动）：
  - `web/styles.css:808` `textarea/input/select:focus-visible{outline:none}`、`:1106` `#cloudQuestion:focus,#cloudQuestion:focus-visible{outline:none;box-shadow:none}`、`:1443` `.hp-input{outline:none}`、`:759` `:focus-visible{outline:rgba(.45)}`、`:1125` `.btn.primary:focus-visible{outline:rgba(.35)}`、`:95/:96` 旧定义 —— 必须删除/合并，而不是继续靠 `:1603-1605` 的 `!important` 覆盖。
  - `src/ui/harness.css:632`（`.hp-input`）、`:896/:908/:909`（`.route-title`/`.local-result h3`）、`:1266`（`:focus-visible rgba(.45)`）—— 同上；`#gateTitle:focus` 程序化聚焦目标必须保留可见环。
- **程序化聚焦目标**：`#gateTitle`、`.route-title`、`.local-result h3`、证据卡/主张/审稿/决定目标（`tabindex="-1"`）、`#exportPreviewText`（`pre`）、`#stream`、`#main` 聚焦时同样有可见焦点环（`outline-offset` 可 2–4px）。
- **禁止**：不得为「看起来干净」在焦点态移除 outline；不得用颜色相近的浅 alpha 轮廓；不得把焦点环仅画在会被 `overflow:hidden` 裁掉的位置。

### 3.2 焦点顺序（DOM 顺序 = Tab 顺序；按实测）

> 原则：Tab 顺序跟随视觉/阅读顺序；隐藏或关闭的抽屉/弹窗内部不可 Tab（`inert` + `tabindex="-1"`）；阶段轨/日志/卡片列表本身不进入 Tab（只读内容），仅其内可操作按钮进入；不得为正负 tabindex 打乱主流程。

| 表面 | 焦点顺序（首屏/主状态） | 实测依据 |
|---|---|---|
| **落地页** 1440/1024/768 | `a.skip` → `a.brand` → 顶栏导航（亮点/真实数据/边界/隐私/GitHub）→ 主 CTA「打开离线演示」→ 次 CTA「打开云端增强」→ 正文链接（演示脚本/提交帖文/截图清单/底部 CTA/GitHub/隐私） | `manifest-landing.json` `tabSeq` 15 项 |
| **落地页** 320 | `a.skip` → `a.brand` → `GitHub 仓库` → 主 CTA → 次 CTA → 正文链接 → 底部 CTA/GitHub/隐私（顶栏导航在 320 隐藏） | `manifest-landing.json` 320 `tabSeq` 11 项 |
| **云端 入口** 1440/1024 | `a.skip-link` → 侧栏 `#btnNewRun` → 顶栏 `#btnCloudCmd` → `#btnPrivacyTop` → `#btnWbToggle` → 主区 `#btnOpenKeyFromStatus` → `#btnPrimaryAction` → `#btnPrivacyEntry` →（工作台关闭时其内部不可聚焦） | `manifest-cloud.json` `entry.probe.focusables`（8 项） |
| **云端 入口** 768/320 | `a.skip-link` → `#btnMobileAgents` → `#btnCloudCmd` → `#btnWbToggle` → `#btnOpenKeyFromStatus` → `#btnPrimaryAction` → `#btnPrivacyEntry`（侧栏/工作台抽屉关闭时不可聚焦） | `manifest-cloud.json` 320 `entry.probe.focusables`（7 项） |
| **云端 闸门** 1440/320 | skip-link →（侧栏 `#btnNewRun` 或 `#btnMobileAgents`）→ `#btnCloudCmd` →（`#btnPrivacyTop`）→ `#btnWbToggle` → `#btnPauseDisplay` → 查看轨迹 → 打开证据 → 未解决缺口 summary → 展开主张 summary → 各「查看证据」→ 展开审稿发现 summary → 各「查看主张」→ 接受修改/手动改写/写理由覆盖 → 表单 textarea/确认/取消（逐条）→ 导出缺口 summary → 查看产物 → `#cloudQuestion` → 补充上下文 summary → `#cloudContext` → `#btnPrivacyComposer`（→ `#btnCloudRun` 可用时） | `manifest-cloud.json` `gate.probe.focusables`（1440 44 项 / 320 43 项） |
| **云端 工作台**（内嵌 1440 / 覆盖式 1024 / 抽屉 768·320） | 内嵌：`#btnWbToggle` → …主区… → `#wbResizer`（仅 ≥1200 打开）→ `#btnWbClose` → 选中页签（roving，仅选中项 tabindex=0）→ `#evSearch` → `#evSearchClear` → `#evFilterCategory` → `#evFilterRelevance` → `#evFilterReset` → 证据卡按钮（复制引用/关联主张…）→ 返回条（若显示）；覆盖式/抽屉：焦点入 `#btnWbClose` 后按同一内部顺序循环 | `manifest-cloud.json` `workbench.trapFwd/tabKey/resizer` |
| **云端 命令面板** | 打开焦点 `#cloudHpInput`；Tab/Shift+Tab 仅在 `#cloudHpInput` ↔ `#cloudHpClose` 间循环；选项 `tabIndex=-1` 由 `aria-activedescendant` 指示（combobox 模式，不逐项 Tab） | `manifest-cloud.json` `palette.trapFwd/trapBack` |
| **云端 导出确认 / 预览** | 确认：`#btnExportConfirmClose` → `#btnExportConfirmOk` → `#btnExportConfirmCancel` 循环；预览：`#exportPreviewClose2` → `#exportPreviewClose` → `#exportPreviewText`（可滚动 `pre`）循环 | `manifest-cloud.json` `export.trapFwd/preview.trap` |
| **云端 Key 弹窗** | `#keyProvider`（只读）→ `#keyInput` → `#btnKeySave` → `#btnKeyCancel` → `#btnKeyClose` 循环（打开焦点 `#keyInput`） | `manifest-cloud.json` `keyModal.trapFwd` |
| **离线 欢迎** 1440/320 | `a.skip-link` →（`#btnNew` 或 `#btnMobileAgents`）→ `#btnHarnessCmd` → `#btnWbToggle` → `#btnQuickProfile` → `#btnLoadDemo` → `#questionInput` → `#btnRun` → `#btnPause`（可用时）→ `#btnStep` → `#btnReset`（320 隐藏） | `manifest-offline.json` `welcome.probe.focusables`（1440 10 项 / 320 9 项） |
| **离线 闸门** 1440/320 | skip-link →（`#btnNew` 或 `#btnMobileAgents`）→ `#btnHarnessCmd` → `#btnWbToggle` →（`#btnSummaryToggle` 320）→ 阻断摘要项/查看演示范围 → 证据/主张/审稿折叠 summary 与按钮 → 去人工闸门处理 → 各「查看证据链」→ 各「查看证据」→ 审稿发现头 → 接受修改/手动改写/写理由覆盖（×3）→ `#btnReset`（1440） | `manifest-offline.json` `gate.probe.focusables`（1440 64 项 / 320 52 项） |
| **离线 工作台**（内嵌 1440 / 覆盖式 1024 / 抽屉 768·320） | 内嵌：…主区… → `#wbResizer`（仅 ≥1200 打开）→ `#btnWbClose` → 选中页签 → 面板控件；覆盖式/抽屉：焦点入 `#btnWbClose` 后循环 | `manifest-offline.json` `workbench.trapFwd/tabKey/resizer` |
| **离线 命令面板** | 打开焦点 `#hpInput`；Tab/Shift+Tab 在 `#hpInput` ↔ `#hpClose` 循环；选项 `tabIndex=-1` + `aria-activedescendant` | `manifest-offline.json` `palette.trapFwd/trapBack` |
| **离线 导出弹窗** | `#btnCloseModal` → `#btnTogglePreview` → 清单按钮/复制/下载 → `#btnCloseModal2`（内部顺序按渲染；`#exportPreview` 展开后 `tabindex=0` 可聚焦）循环 | `manifest-offline.json` `export.trapFwd/preview.trap` |
| **阶段轨（云端 `#stepList` / 离线 `#stages`）** | **不进入 Tab 顺序**（无可操作项、不得给步骤加 `tabindex`）；当前步仅 `aria-current="step"`；状态经 `#latestEvent`/`#progressText`/`#statusChip` 播报 | `probe.focusables` 不含任何 `.step`/`.stage` |

### 3.3 焦点管理规则

- **打开**：覆盖式/抽屉/弹窗/命令面板打开必须移焦到规格指定目标（见 §5），不得停留在 `body` 或被 `inert` 的背景控件；内嵌工作台（≥1200）打开不抢焦点（保持当前控件或 `body` 可接受，但关闭后回 opener/`#btnWbToggle`）。
- **关闭**：Esc / 遮罩 / 关闭按钮 / 取消 一律回触发按钮或 opener（见 §5 矩阵）；**不得落 `body`**（A-02/A-03 修复后全路径断言）。
- **初始焦点**（D-01）：云端入口保持自动聚焦 `#btnPrimaryAction`（T-95 行为，不回归），但必须保证 `skip-link` 仍是文档首个 Tab 停靠点（`focusables` 顺序）；首次 Tab 从主按钮向后、Shift+Tab 向前可达前序控件；如改为聚焦 `#main`/标题须同步测试并在 PR 说明。离线欢迎不自动聚焦（焦点在 `body`，首个 Tab 到 skip-link）。落地页不自动聚焦。
- **跳过链接**：离线保持 Enter 聚焦 `#stream`（`tabindex="-1"` + 可见环）；云端为 `#main` 增加 `tabindex="-1"` 并在 skip-link 点击时 `focus({preventScroll:true})`（或等价），使激活后焦点有可见落点（A-13）。
- **页签 roving**：进入 tablist 时焦点应在当前选中页签（或方向键以当前焦点页签为基准），不得出现「焦点在 A、方向键按 B 计算」（A-14）。
- **不丢焦点**：重绘/筛选/复制/跳转/决定后焦点留在原控件或移到明确目标（证据卡/主张/发现/决定/返回按钮），不得因 `renderAll`/重建 DOM 落 `body`（A-02 场景）。

### 3.4 可访问名（A-15）

- 所有按钮/链接的可访问名（`aria-label` 或文本）使用用户语言，不暴露 `clm-*`/`fnd-*`/`ev-*`/`run-*`/`seq` 等内部 id（与 T-95 AC-07/AC-12 同口径）；数据属性（`data-claim`/`data-finding`/`data-evidence-id` 等）与 DOM id 保留原值不变。
- 例：`查看主张 clm-009` → `查看主张 9` 或 `查看主张 9（第 9 条）`；`阻断fnd-003clm-…` → `审稿发现 3 · 阻断项 · 过度推断`；`关联主张 clm-001` → `关联主张 1`；播报 `已定位主张 1（第 1 / 12 条）`（技术详情/导出可保留原 id）。
- 同一列表内多个同名按钮（如多条「查看证据」）必须在可访问名中带上下文（主张/发现序号），避免屏幕阅读器无法区分。

---

## 4. 规格 2 · `aria-live` / `role=status` / `aria-busy`

### 4.1 区域与属性矩阵

| 区域 | 端 | 属性（保持/补齐） | 触发与播报内容（去重、单次） | 现状 |
|---|---|---|---|---|
| `#cloudStatus` | 云端 | `role="status" aria-live="polite"` | 主状态变化（加载/连接中/运行中/等待人工决定/已完成/运行失败/已降级） | 1440/1024/768 可见达标；**320 `display:none`**（A-10，需改 sr-only 或可见） |
| `#latestEvent` | 云端 | `role="status" aria-live="polite" aria-atomic="true"` | 最新一条事件中文摘要（当前实际为 `seq N · …`） | 通过；不逐条朗读 `#streamLog` |
| `#composerHint` / `#decisionMessage` / `#exportMessage` / `#toast` / `#announcer` | 云端 | `role="status" aria-live="polite"`（`#exportError`/`#keyError` `role="alert"`） | 下一步提示、决定结果、导出进度/完成、复制/定位/重置筛选、降级/失败一次性播报 | 通过（`#announcer` 见 A-11） |
| `#cloudHpStatus` | 云端 | `role="status" aria-live="polite"` | 面板打开/搜索：`可用命令 N 条` / `没有匹配的命令` | 通过 |
| `#progressWrap` / `#progressSection` / `#streamLog` | 云端 | `aria-busy` | 运行中 `true`，闸门/完成/失败 `false`；`#streamLog role="log" aria-live="off"` 不整表播报 | 通过（busy 切换实测） |
| `#exportSection` | 云端 | `aria-busy` | 导出请求开始 `true`，完成/失败 `false`；`#exportMessage` `正在导出并复核…` → `导出完成…`；`#announcer` 单次 `导出完成，已在产物页签显示 3 个文件` | 通过 |
| `#entryDegrade` / `#streamDegrade` | 云端 | 容器 `aria-live="off"`（不整块播报） | 降级卡整体 `role="alert"` 插入 + `#announcer` 单次 `<标题>：<下一步>`；上游次级降级**不抢焦点**（D-06） | 卡片 role=alert 有；**无 `#announcer` 且抢焦点**（A-11） |
| `#statusChip` | 离线 | `aria-live="polite"`（建议补 `role="status"`） | 主状态变化（待运行/运行中/已暂停/等待人工决定/可定稿/已完成/失败） | 通过（无 role） |
| `#progressText` | 离线 | `aria-live="polite" aria-atomic="true"` + `aria-busy` | 阶段进度与 `aria-busy`（运行中 true，闸门/完成 false）；320 为 1×1 sr-only 但保留在可访问树（不得 `display:none`） | 通过 |
| `#gateAnnouncement` | 离线 | `role="alert" aria-live="assertive" aria-atomic="true"` | 闸门拦截/等待人工提示（单次） | 通过 |
| `#routeAnnounce` | 离线 | `role="status" aria-live="polite" aria-atomic="true"` | 路由守卫结果、证据/主张定位、返回、筛选重置、复制引用成功/失败、回放定位 | 通过（含内部 id 文案见 A-15） |
| `#evFilterCount` | 两端 | `role="status" aria-live="polite" aria-atomic="true"` | `显示 X / N 张`（筛选/搜索/重置时变化；不播报整表） | 通过（cloud 实测 `显示 0 / 3 张`→`1 / 3 张`；offline `0 / 5`→`3 / 5`） |
| `#wbReplayBox` 结果 / `#routeReceipt` | 离线 | `role="status" aria-live="polite"` | 回放结果/路由回执 | 通过 |
| `#harnessPalette` 状态 | 离线 | **新增** `role="status" aria-live="polite"`（如 `#hpStatus`） | 面板打开/搜索：`可用命令 N 条` / `没有匹配的命令` | **缺失**（A-09） |
| 列表/日志（`#sourcesList`/`#streamLog`/`#reviewList`/`#claimsList`/`#evCardList`/`#wbPanel .trace-list`） | 两端 | 不加 `aria-live`（`#streamLog` 保持 `off`） | 不整表播报 | 通过 |
| 落地页 | — | 无脚本、无 live | — | 不适用 |

### 4.2 事件 → 播报规格（逐项）

| 事件 | 必须发生 | 禁止 |
|---|---|---|
| **运行开始/推进** | `#cloudStatus`/`#statusChip` 主状态更新（polite）；`#latestEvent`（云端）/`#progressText`（离线）更新；当前步 `aria-current="step"`；`#streamLog` 仅追加不播报 | 逐条朗读日志；`aria-busy` 不同步；同一状态重复播报多次 |
| **等待人工** | 主状态 chip 更新 + `#composerHint` 下一步 + 离线 `#gateAnnouncement` assertive 单次；云端 `#gateSummary` 变化（非 live，经 `#composerHint`/`#cloudStatus` 播报） | 闸门出现时抢焦点（除非用户主动触发「去处理」）；重复播报 N 条 |
| **失败（主状态）** | 降级/失败卡 `role="alert"` 整体插入（一次性）；`#announcer` 单次播报 `<标题>：<下一步>`；焦点可移至卡片标题（主失败允许）；`#cloudStatus`=`运行失败`/`失败`；`aria-busy` 置 false | 只把原因放技术详情；卡片逐节点插入导致多次播报；失败写成完成/降级 |
| **降级（次级，如上游 503 到闸门）** | 卡片 `role="alert"`/`role="status"` 插入 + `#announcer` 单次播报原因与「证据与人工闸门不受影响」；**焦点保持在当前控件**（不得抢到降级标题）；模型卡徽标 `已降级`；主状态仍 `等待人工`/`运行中`/`已完成` | 抢焦点；把降级写成主状态覆盖等待人工；重复播报 |
| **导出** | 打开确认弹窗（见 §5）；确认后 `#exportSection aria-busy=true`、`#exportMessage=正在导出并复核…`、按钮禁用；完成 `aria-busy=false`、`#exportMessage` 完成文案、`#announcer` 单次 `导出完成…`；失败 `#exportError role=alert` + `#announcer` + `重试导出` 聚焦 | 假 loading/延迟；完成前显示成功；重复播报 |
| **复制引用** | 成功：按钮 `已复制`、`#announcer`/`#routeAnnounce` 单次 `已复制引用：<标题前 24 字>`；失败：`复制失败` + 单次 `复制失败：请手动复制引用文本` + 显示只读回退 textarea（可聚焦）；1.8–2.4s 后按钮复位（不回退焦点） | 静默失败；焦点落 body；回退文本不可键盘选择 |
| **筛选结果** | `#evFilterCount`（role=status polite atomic）更新 `显示 X / N 张`；无结果时显示 `没有匹配的证据卡` 空态 + `重置筛选` 按钮；重置经 `#announcer`/`#routeAnnounce` 播报 `已重置筛选，显示 N / N 张` | 播报整表；把筛选结果写成总数；Esc 清空时关闭抽屉 |
| **抽屉/覆盖层开关** | **D-04**：以焦点移入 `#btnSideClose`/`#btnWbClose`、关闭回触发按钮、触发器 `aria-expanded` 同步为主；可选：经 `#announcer`/`#routeAnnounce` 单次 polite 播报 `已打开工作台`/`已收起工作台`（或侧栏 `已打开导航`），不得重复、不得替代焦点移动 | 打开后焦点留在背景；关闭后焦点落 body；同一开合多次播报 |
| **命令面板** | 打开焦点入输入框；`#cloudHpStatus`（云端）/新增 `#hpStatus`（离线）播报 `可用命令 N 条` 与 `没有匹配的命令`；关闭回触发/原焦点（排除 `body`） | 离线无结果无播报；关闭落 body（A-03） |
| **路由守卫（离线）** | `#routeAnnounce` 单次播报结果；焦点落 `#routeResultTitle`（有可见环） | 只滚动不移焦；重复播报 |
| **回放（离线/云端）** | 结果 `role=status aria-live=polite`；`回放一致/不一致/失败` 单次；不写成「运行通过」 | 整表播报；把回放一致当核验通过 |
| **Key 校验（云端）** | 失败 `#keyError role=alert` + `#announcer` 单次 `服务端尚未配置可用的模型 Key；请由服务端设置后重试。`；成功 `#announcer` `服务端已配置模型 Key` | 回显 Key；重复播报 |

### 4.3 `aria-busy` 规则

- 仅在真实异步期间置 `true`：云端 `#progressWrap/#progressSection/#streamLog`（创建/运行）、`#exportSection`（导出）；离线 `#progressText/#stream`（运行中）。入口会话加载、导出确认弹窗打开等不伪造 busy。
- 结束（成功/失败/降级/取消/超时）必须置 `false` 或移除；不得残留 `true`；离线导出 manifest 保持静态 `aria-busy="false"`（同步生成不伪造 loading）。
- `aria-busy="true"` 期间仍须有文本状态（`加载中…`/`正在导出并复核…`/`运行中…`），不得只靠旋转/脉冲；reduced-motion 下动画归零但文本保留。

---

## 5. 规格 3 · 抽屉 / 弹窗焦点陷阱与返回

### 5.1 覆盖层矩阵（打开移焦 / 陷阱 / 背景 inert / 关闭回焦）

| 覆盖层 | 触发与视口 | 打开后焦点 | Tab/Shift+Tab | 背景隔离（必须） | Esc | 遮罩点击 | 关闭按钮/取消 | 关闭后清理 |
|---|---|---|---|---|---|---|---|---|
| **云端 侧栏抽屉** | `#btnMobileAgents`，≤1023（768/320） | `#btnSideClose` | 在 `#sidebar` 可见可聚焦项循环（`#btnSideClose`↔`#btnNewRun`） | `#center`、`#workbench` `inert`+`aria-hidden="true"`；`#sidebar` 不 inert；`#scrim.show` | 关闭→`#btnMobileAgents` | 关闭→`#btnMobileAgents` | `#btnSideClose` 关闭→`#btnMobileAgents` | 移除 `#center`/`#workbench` inert+aria-hidden；`#sidebar` 关闭态保持 inert+aria-hidden；`aria-expanded="false"` |
| **云端 工作台** 1024–1199 覆盖式 / ≤1023 抽屉 | `#btnWbToggle` 或入口触发（`[data-open-wb]`/命令面板/跳转） | `#btnWbClose`（跳转类按 §6 落目标卡片/主张，陷阱仍生效） | 在 `#workbench` 内循环（页签仅选中项 tabindex=0、搜索/筛选/卡片按钮/返回条/`#wbPanel` 可聚焦内容） | `#center`、`#sidebar` `inert`+`aria-hidden="true"`；`#workbench` 移除 inert/aria-hidden；`#scrim.show`；`#wbResizer` `display:none` + `tabindex="-1"` | 关闭→opener 或 `#btnWbToggle` | 关闭→opener 或 `#btnWbToggle` | `#btnWbClose` 关闭→opener 或 `#btnWbToggle` | 移除 `#center`/`#sidebar` inert+aria-hidden；`#workbench` 置 `inert`+`aria-hidden="true"`、内部可聚焦项 `tabindex="-1"`；`#scrim` 隐藏；`aria-expanded="false"`；无残留 |
| **云端 工作台** ≥1200 内嵌 | 同上 | 不抢焦点（保持当前控件；`body` 可接受） | 不启用陷阱；自然 DOM 顺序（主区后到 `#wbResizer`→`#btnWbClose`→页签→面板） | 无（内嵌） | **不关闭**（保持打开） | 不适用 | `#btnWbClose` 关闭→opener 或 `#btnWbToggle` | `#workbench` inert+aria-hidden、内部 `tabindex=-1`；`#wbResizer tabindex=-1` |
| **云端 命令面板** | `#btnCloudCmd` 或 Ctrl/⌘K | `#cloudHpInput` | 输入框 ↔ `#cloudHpClose` 循环（选项不 Tab，`aria-activedescendant`） | `#app` `inert`+`aria-hidden="true"`；面板 `role=dialog aria-modal=true aria-labelledby/describedby` | 关闭→`lastFocus`（排除 body）否则 `#btnCloudCmd` | 关闭→同左 | `#cloudHpClose` 关闭→同左 | 移除 `#app` inert/aria-hidden；`aria-expanded="false"`；焦点回原控件/触发 |
| **云端 Key 弹窗** | `#btnOpenKeyFromStatus`/`#btnPrimaryAction`/命令面板 | `#keyInput` | 在弹窗 5 控件循环（`#keyProvider`→`#keyInput`→`#btnKeySave`→`#btnKeyCancel`→`#btnKeyClose`） | **补齐**：`#app` `inert`+`aria-hidden="true"`（当前缺失，A-04）；弹窗 `role=dialog aria-modal=true` | 关闭→触发按钮 | 关闭→触发按钮 | 关闭/取消→触发按钮 | 移除 `#app` inert/aria-hidden；清空输入；`aria-invalid` 复位 |
| **云端 导出确认弹窗** | `#btnCloudExport` | `#btnExportConfirmCancel` | `#btnExportConfirmClose`→`#btnExportConfirmOk`→`#btnExportConfirmCancel` 循环 | `#app` `inert`+`aria-hidden="true"` | 关闭→`#btnCloudExport` | 关闭→`#btnCloudExport` | 取消/关闭→`#btnCloudExport` | 移除 `#app` inert/aria-hidden；`aria-busy` 清理 |
| **云端 导出预览弹窗** | 产物页 `[data-preview-file]` | `#exportPreviewText` | `#btnExportPreviewClose2`→`#btnExportPreviewClose`→`#exportPreviewText` 循环 | `#app` `inert`+`aria-hidden="true"` | 关闭→预览触发按钮（`预览`） | 关闭→预览触发按钮 | 关闭/关闭2→预览触发按钮 | 移除 `#app` inert/aria-hidden（若确认弹窗仍开则保持）；焦点回触发 |
| **离线 侧栏抽屉** | `#btnMobileAgents`，≤1023 | `#btnSideClose` | 在 `#sidebar` 循环（`#btnSideClose`↔`#btnNew`） | **补齐**：`#center` `inert`+`aria-hidden="true"`（当前缺失，A-05）；`#workbench` inert+aria-hidden；`#sidebar` 不 inert | 关闭→`#btnMobileAgents` | 关闭→`#btnMobileAgents` | `#btnSideClose`→`#btnMobileAgents` | 移除 `#center` inert/aria-hidden；`#sidebar` 关闭态 inert；`aria-expanded="false"` |
| **离线 工作台** 1024–1199 覆盖式 / ≤1023 抽屉 | `#btnWbToggle`/入口触发/跳转 | `#btnWbClose`（跳转类落目标卡片/主张） | 在 `#workbench` 内循环（`#btnWbClose`→选中页签→面板控件） | `#center`、`#sidebar` `inert`+`aria-hidden="true"`；`#workbench` 打开；`#scrim.show`；`#wbResizer` 隐藏 `tabindex=-1` | 关闭→opener/来源触发/`#btnWbToggle` | 关闭→同左 | `#btnWbClose`→同左 | 移除 `#center`/`#sidebar` inert+aria-hidden；`#workbench` inert+aria-hidden；`#scrim` 隐藏；无 `harness-t93-overlay-open`/`harness-wb-open` 残留 |
| **离线 工作台** ≥1200 内嵌 | 同上 | 不抢焦点 | 不启用陷阱；自然顺序（`#wbResizer`→`#btnWbClose`→页签→面板） | 无 | 不关闭 | 不适用 | `#btnWbClose`→opener/`#btnWbToggle` | `#workbench` inert+aria-hidden；resizer `tabindex=-1` |
| **离线 命令面板** | `#btnHarnessCmd` 或 Ctrl/⌘K | `#hpInput` | `#hpInput` ↔ `#hpClose` 循环 | `#app` `inert`+`aria-hidden="true"` | 关闭→`lastFocus`（**排除 body**，否则 `#btnHarnessCmd`；修 A-03） | 关闭→同左 | `#hpClose`→同左 | 移除 `#app` inert/aria-hidden；`aria-expanded="false"` |
| **离线 导出弹窗（含预览）** | `[data-export]`（定稿卡/告警条/产物页） | `#btnCloseModal` | 在 `#exportModal` 内循环（关闭/预览开关/清单按钮/下载/复制哈希/关闭2；预览展开含 `#exportPreview`） | `#app` `inert`+`aria-hidden="true"`；弹窗 `role=dialog aria-modal=true` | 关闭→触发按钮（`查看导出清单`/原 `[data-export]`） | 点击遮罩→关闭→触发按钮 | 关闭/关闭2→触发按钮 | 移除 `#app` inert/aria-hidden；预览复位；**不得因后台覆盖层残留而回焦失败**（A-02） |
| **离线 新建/快速画像弹窗** | `#btnNew`/`#btnQuickProfile` | 首个输入（`#newQuestion`/`#newCsv`） | 现有陷阱保持 | `#app`+`.skip-link` inert+aria-hidden（`syncModalBackgroundIsolation`，保持） | 关闭→触发按钮 | 关闭→触发按钮 | 关闭→触发按钮 | 现有逻辑保持；快速画像关闭恢复工作台状态（保持） |

### 5.2 焦点陷阱与返回通用规则

- 陷阱候选集：容器内可见、未 `disabled`、`tabindex !== "-1"`、不在 `[hidden]`/`[inert]`、`display/visibility` 可见、`getClientRects().length > 0` 的控件；`Tab` 从末项回首项、`Shift+Tab` 从首项回末项；焦点在 `tabindex="-1"` 目标（卡片/主张/标题）时，Tab 进入陷阱首项、Shift+Tab 进末项；焦点始终不逃出容器。
- 打开顺序：**先移焦进容器，再对背景设 `inert`**（避免把焦点留在即将 inert 的子树）；关闭顺序：先移除背景 `inert`，再回焦触发按钮。
- 背景隔离必须同时有 `inert` 与 `aria-hidden="true"`（两者一起；关闭后都清除）；不得只靠 Tab 陷阱而不隔离背景。
- 遮罩点击：仅覆盖式/抽屉/弹窗的 `#scrim`/`.modal-backdrop` 自身点击关闭；点击面板内部不关闭；内嵌桌面工作台无遮罩。
- 1024 覆盖式与 320 抽屉：宽度 `min(360px, 92vw)`（offline 1024/768=360、320=294；cloud 1024/768=360、320=294）；`#wbResizer` 不可见且 `tabindex="-1"`；`aria-valuenow` 在覆盖式/抽屉下等于渲染宽度（360/294），不与内嵌 `--wb-width` 混淆；关闭后恢复内嵌宽度并钳制。
- **无自开/无残留（A-02 修复要求）**：任何内部刷新、扫描、重绘、闸门决定、导出完成都不得把已关闭的工作台覆盖层/抽屉重新打开；`body` 的 `harness-wb-open`/`harness-t93-overlay-open` 与 `#center/#sidebar` 的 `inert`/`aria-hidden` 必须与真实打开状态严格一致。修复优先在 Harness 专属层（`src/ui/harness.js`）内消除合成点击泄漏（例如扫描不触发 `click`，或让 `app.js` 点击委托忽略内部扫描标记）；若必须改共享 `src/ui/app.js`，需另走决策卡并评估 legacy 字节（见 §11、§15）。
- **回焦兜底**：若触发按钮已不在 DOM/被 `inert`/不可见，按优先级回退：opener → 来源触发按钮 → 对应开关（`#btnWbToggle`/`#btnCloudExport`/`#btnMobileAgents`）；**任何路径不得落 `body`**（修复后断言）。

---

## 6. 规格 4 · 键盘可达（无鼠标依赖）

### 6.1 命令面板

- 打开：触发按钮 Enter/Space；全局 `Ctrl+K` / `⌘K`（`aria-keyshortcuts="Meta+K Control+K"` 保持）；打开时 `aria-expanded="true"`、焦点入输入框、背景 inert。
- 输入/导航：`ArrowDown`/`ArrowUp` 循环移动选中项并更新 `aria-activedescendant`（`cloud-hp-opt-N`/`hp-opt-N`）与 `aria-selected`；`Enter` 执行选中项（若焦点在关闭按钮上 Enter 只触发关闭）；`Esc` 关闭并回焦（排除 body）；`Tab`/`Shift+Tab` 在输入框与关闭按钮间循环；输入过滤实时重绘；空结果显示 `没有匹配的命令`/`当前状态下没有可执行命令`，移除 `aria-activedescendant`。
- 鼠标等价：点击选项执行、点击遮罩/关闭按钮关闭（保持）；选项 `tabindex=-1` 不进入 Tab（combobox 模式）。
- 状态播报：云端 `#cloudHpStatus`；离线新增 `#hpStatus`（A-09）。
- 回归：打开/关闭不改变页面滚动位置；执行「打开工作台」后焦点按跳转规则落目标（页签/`#btnWbClose`）；执行「聚焦研究问题」焦点落输入框。

### 6.2 页签（工作台）

- 云端 3 个：`证据`（`wbTabEvidence`）→ `轨迹`（`wbTabTrace`）→ `产物`（`wbTabArtifacts`）；离线 4 个：`产物`（`wbtab-artifacts`）→ `证据与主张`（`wbtab-evidence`）→ `审稿闸门`（`wbtab-gate`）→ `运行轨迹`（`wbtab-trace`）。
- `ArrowRight` 下一项、`ArrowLeft` 上一项（首尾回绕）、`Home` 首项、`End` 末项；自动激活；每次按键 `preventDefault()`；`aria-selected`、`tabindex`（选中 0、其余 -1）、`#wbPanel aria-labelledby` 同步；焦点移到新选中页签；`#wbPanel.scrollTop=0`；不改变运行状态/筛选数据。
- 进入 tablist 时焦点对齐当前选中页签；若焦点位于非选中页签（脚本/异常），方向键以**焦点页签**为基准（或先把焦点归位到选中页签）——修复 A-14。
- 关闭/重开工作台保留当前页签（T-93 现状保持）；离线进入闸门自动切 `gate`、导出完成自动切 `artifacts`（保持）；默认/重置/新运行回到 `evidence`（离线保持）。

### 6.3 工作台调宽（`#wbResizer`）

- 仅内嵌 ≥1200 且工作台打开：`role="separator" aria-orientation="vertical" aria-label="调整工作台宽度" aria-controls="workbench" aria-valuemin="300" aria-valuemax="<有效最大>" aria-valuenow="<渲染宽度>" aria-valuetext="<N> 像素" tabindex="0"`。
- 键位：`ArrowLeft` −16、`ArrowRight` +16、`Shift+Arrow` ±48、`Home` 300、`End` 有效最大（`min(560, innerWidth-244-420)`）、`Enter`/`Space` 复位 348；全部 `preventDefault()`；焦点留在手柄；不滚动页面；不重渲染卡片/不清筛选/页签/面板滚动。
- `aria-valuenow` 与 `#workbench` 渲染宽度误差 ≤2px；`aria-valuemax` 随视口更新（1440→560、1200→536）；拖动/键盘后立即可读（禁用过渡或同帧更新）。
- 覆盖式/抽屉/关闭态：`display:none` 且 `tabindex="-1"`，不可 Tab；指针拖动仅主键/主触点、`setPointerCapture`、结束清理 `.dragging`/`body.wb-resizing`/`#app.resizing`；双击复位 348（仅内嵌）。
- 实测通过：1440 两端 348→332→300→560→348，焦点保持，`focusVisible=true`（`manifest-cloud/offline` `workbench.resizer`）。

### 6.4 证据筛选 / 复制 / 跳转 / 返回

- 筛选：`#evSearch` 可 Tab 聚焦并输入；`Esc` 在输入框且值非空时只清空搜索并保持焦点（不关闭抽屉/覆盖层）；`#evSearchClear`、`#evFilterReset`、类别/相关度下拉均可 Tab/Enter/方向键操作；`#evFilterCount` 实时更新并播报；无结果空态含 `重置筛选` 按钮可键盘触发；筛选不改变页签计数。
- 复制引用：按钮 Enter/Space 触发；成功 `已复制` + 播报；失败 `复制失败` + 播报 + 回退 textarea（`readonly`、`tabindex` 可聚焦、聚焦/点击自动全选）；焦点不落 body（留在按钮或回退 textarea）。
- 跳转：
  - 证据卡 `关联主张`（`[data-jump-claim]`）Enter → 切到主张并聚焦目标主张（`tabindex="-1"`），播报 `已定位主张 …`。
  - 主张/审稿/决定 `查看证据`（`[data-jump-evidence]`/`[data-harness-jump-evidence]`）Enter → 打开工作台并切到证据卡子视图（离线切 `evidence`→`evidences`），聚焦首张证据卡，显示返回条 `来自主张 … / 返回主张`，播报 `已定位证据卡：…；来自主张 …`。
  - 返回条按钮 Enter → 回到来源主张/发现/决定并聚焦，播报 `已返回主张 …`；返回条移除；焦点不落 body。
  - 实测：云端/离线均通过（`verify-3`、`verify-2`、`verify-interactions`）。
- 离线证据子视图：`#evtab-claims`/`#evtab-evidences` 为原生按钮，Enter/Space 切换；切到证据卡子视图后筛选/复制/跳转可用（本次走查已实测）。

### 6.5 导出确认 / 预览 / 产物

- 云端：`#btnCloudExport` Enter → 确认弹窗（焦点 `取消`）；`确认导出`/`取消`/关闭/遮罩/Esc 均键盘可达；导出完成自动开产物页签；`[data-preview-file]` Enter → 预览弹窗（焦点 `pre`，可滚动/选中复制）；Esc/关闭回预览触发按钮；`复制哈希`/`下载` 为原生按钮可键盘触发。
- 离线：定稿卡/告警条 `[data-export]` Enter → 导出弹窗；`#btnTogglePreview` Enter 切换预览（`aria-expanded`/`aria-controls` 同步）；`#exportPreview` `tabindex="0"` 可聚焦滚动；关闭/关闭2/遮罩/Esc 均回触发按钮；下载/复制哈希按钮键盘可达；导出失败弹窗（若触发）保持键盘可达（现有 T-92 行为不回归）。
- 闸门：接受修改/手动改写/写理由覆盖为原生按钮 Enter/Space；表单 textarea 聚焦后输入；离线 `Ctrl/Cmd+Enter` 提交（保持）；云端 `确认接受修改`/`取消` 键盘可达；决定后焦点落下一可处理项或结果（不落 body，A-02 修复后断言）。

---

## 7. 规格 5 · reduced-motion / 触控 / 溢出

### 7.1 `prefers-reduced-motion`

- 保持三端全局规则：`html { scroll-behavior: auto }` + `*, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important }`（云端 `web/styles.css:1609-1612`、离线 `src/ui/harness.css:1627`、落地页 `site/index.html:303`）。
- 所有新增/改动的过渡、动画、脉冲、骨架、加载指示必须遵守：reduce 下 `transition-duration=0s`、`animation-name=none`；加载仅用静态文本（`加载中…`/`正在导出并复核…`）而不是无限闪烁；打开/关闭/抽屉/弹窗/面板即时切换无残留中间态；滚动用即时（`behavior:'auto'`）。
- 验收采样：全元素扫描（含伪元素）在 4 视口 × 走查状态（entry/running/gate/export、welcome/running/gate/export、landing）reduce 下违规数 **0**（当前基线：normal 19–72 个 → reduce 0 个，已通过）；新增选择器（`.hp-*`、`.modal-*`、`.wb-*`、`.ev-*`、`.toast`、`.scrim`、`.kbd`）同样为 0。

### 7.2 触控目标（D-02）

- **口径**：
  - 触控视口（320×640、768×1024，以及 `@media (pointer:coarse)`）：所有可见交互控件（`a[href]`、`button`、`summary`、`[role=button]`、`[role=tab]`、`input`、`select`、`textarea`）命中区 **≥40×40px**；主要动作（顶栏开关、主按钮、闸门三动作、导出/复制/返回、弹窗关闭）建议 **≥44×44px**。
  - 桌面指针视口（1440/1024）：操作按钮最小高度 ≥32px；行内文字链可保持视觉行高但须有 ≥32px 命中区（或文档明示不适用触控）。
  - 扩展方式：透明 padding / `min-height` / `min-width` / 伪元素扩命中区，不放大图标与字号视觉尺寸；相邻命中区间距 ≥8px、不重叠、不遮挡相邻文字；不得造成横向溢出。
- **必须修复项（现状 <40 的代表；实现时按走查脚本全量清零）**：
  - 通用：`.skip-link` 高 ≥40（cloud 37.5、offline 37.2）；`summary`（技术详情/未解决缺口/展开主张/展开审稿发现/证据矩阵/补充上下文/演示范围等）命中高 ≥40（现 16.5–24.2）；内容区 `.link-btn`（查看证据/查看主张/查看证据链/在证据台账中查看/查看分析产物/查看决定/去人工闸门处理/隐私与数据流向/配置模型 Key）命中高 ≥40（现 17–28）；`textarea#cloudQuestion`/`#questionInput`/`#cloudContext`/`#evSearch`/下拉 `min-height:40`（现 24–36）。
  - 云端：`#btnMobileAgents` 30→40；`#btnCloudCmd` 高 30→40（768 也生效，不只 ≤480）；`#btnWbToggle` 30→40 且 320 宽 ≥40（现 32×40）；`#btnPauseDisplay`/`查看轨迹`/`打开证据`/降级卡按钮/导出按钮/`查看产物`/`查看回放记录` 高 32–34→40；`#btnWbClose`/`#btnSideClose`/`.modal-close` 40×40（768 也生效）；`.wb-tab` 高 40；证据卡 `.btn`/复制引用/关联主张/返回条按钮 40；`#btnExportConfirmOk`/`Cancel`/`Close` 40。
  - 离线：`#btnMobileAgents` 32→40；`#btnHarnessCmd` 高 27.3→40；`#btnWbToggle` 高 29.2→40；`#btnWbClose`/`#btnCloseModal`/`.modal-close` 40×40（768 也生效，现仅 ≤480）；`#btnStep` 24×27.2→40；`#btnRun`/`#btnPause` 高 35.5→40；`#btnSummaryToggle` 76.5×27.2→40；`.bs-item` 31.2→40；`.route-btn` 32–36→40；`#btnLoadDemo`/`#btnQuickProfile` 保持 ≥40；`.wb-tab` 39.2→40；`#wbtab-artifacts` 宽 38→40；`#evtab-claims`/`#evtab-evidences` 高 29.2→40；闸门三动作 40；`.ev-copy-btn`/`.ev-claim-link`/`.cl-jump-ev`/`.fi-*`/`.di-*`/返回条按钮 40；导出弹窗清单/底部按钮 40（保持）；`summary` 类同上。
- 注意：768 平板不能只依赖 `max-width:720/480/420` 规则；需新增 `max-width:1023px` 或 `pointer:coarse` 的 40px 规则，并保证 768 布局不挤压/不溢出（见 §7.3）。离线已有 `harness.css:799-803` 的 `pointer:coarse` 44px 规则（真实粗指针设备生效），但仍需覆盖 `summary`/`.link-btn`/`#btnStep`/文本域/证据工具等缺口，并在 `pointer:fine` 的 768 平板/小窗场景达到 ≥40；云端目前无 `pointer:coarse` 规则，需补齐。
- 落地页：保持 0 个 <40（现状）；可选把主要 CTA/顶栏链接从 40–43 提到 44（A-16，不阻塞）。

### 7.3 320 / 768 无横向溢出

- 4 视口全部走查状态 `docOverflow ≤ 0`、`bodyOverflow ≤ 0`（当前实测全部 ≤0；落地页 1440/1024/768 为 −10 即无溢出，320 为 0）。
- 扩大命中区、增加 768 触控规则后必须复测：不得出现新的横向滚动、控件重叠、文字裁切；覆盖层/弹窗宽度 `min(360px, 92vw)` 在 320/768 内；`#wbPanel` 内长标题/长哈希 `overflow-wrap:anywhere`；固定条/Toast 不遮挡弹窗底部按钮。
- 320 关键首屏与 stream 可见高度按 T-95/T-93 现状保持，不因命中区扩展而显著变差；如必须增加高度，优先用透明 padding 外扩而不改布局高度。

---

## 8. 规格 6 · 对比度全状态扫描

### 8.1 判据与口径

- 文本：正常文本（<24px 且非 18.66px/700）≥ **4.5:1**；大字（≥24px 或 ≥18.66px 且 700）≥ **3:1**；**禁用态文本同样纳入**；placeholder 文本 ≥4.5:1。
- 非文本焦点指示：焦点环对相邻底色 ≥ **3:1**（实色 `#18181B` 达标）。
- 语义色：成功（`#0F766E` 系）、警示（`#92400E`/`#B45309` 系）、危险（`#DC2626`/`#B91C1C` 系）文字与淡底组合均需 ≥4.5:1（或大字 ≥3:1）；状态不得只靠颜色（保留文字/图标）。
- **浅底 ≤8%**：含文字元素的非透明浅色叠加背景（`rgba(…)` 且 `0<alpha<1`，排除纯白/纯黑遮罩）alpha **≤0.08**；文字对比度按与底层合成后的实际颜色计算。当前离线多处 0.09–0.153 超限（A-07）；云端/落地页 0 个超限。

### 8.2 现状全状态扫描结果（4 视口 × 状态）

| 表面 / 状态 | 文本节点 | 最低比值 | 违规数 | 说明 |
|---|---|---|---|---|
| 云端 entry / running / gate / done / failed / upstream / keyModal | — | 4.70–5.90 | **0** | 最低 done 4.70、running 4.77、gate 4.83、entry 4.97、failed 5.66；placeholder 5.04–5.26；语义抽样 `.btn.primary` 17.72、`.chip.ok` 4.97、`.badge.real` 4.97、`.btn:disabled` 7.03、`.chip.warn` 6.47、`.badge.danger` 5.90、`.chip.danger` 5.90 |
| 离线 welcome / running / paused / gate / routeGuard | — | 4.83–5.94 | **0** | 最低 gate 4.83、running 4.97、welcome 5.47、routeGuard 5.94 |
| 离线 done | — | **4.48** | **2** | `已接受修改`（12px/700）与 `.f-result`（12px/400）`rgb(15,118,110)` 位于淡绿底 → **A-06** |
| 落地页 4 视口 | — | 4.77 | **0** | `.btn.primary` 17.72；无 placeholder |
| 焦点环（三端 Tab 停靠点） | — | 16.97–17.72（cloud/offline） / **2.89–2.92（landing）** | **landing 15/11 处 <3** | A-01 |
| 浅底 >8%（含文字元素） | — | — | 离线 33–40 个/状态；cloud 0；landing 0 | `.kbd` 0.114、`.tag.primary` 0.114、`.cnt` 0.153、`.claim-flag` 0.09、`.tag .f-status` 0.09、`.claim.is-overridden` 0.094（A-07） |

### 8.3 修复规格

- **落地页焦点环**：`site/index.html:43` `outline:2px solid #18181B`（保留 `outline-offset:3px` 或统一 2px）；复测全部 Tab 停靠点 ≥3:1。
- **离线完成态 4.48 → ≥4.5**：`.f-result` 与「已接受修改」文字改深色（如 `#0B5E58`/`#0F5F58` 或 `#18181B`）或去掉淡绿底改白底；改动后复扫 done 状态 0 违规。
- **浅底统一 ≤8%**：
  - 离线：`.kbd`/`.tag.primary` 0.114→≤0.08；`.cnt` 0.153→≤0.08 或改实色浅面 `#F4F4F5`（若为不透明背景则不受 alpha 规则，但需重算对比度）；`.claim-flag`/`.tag .f-status` 0.09→≤0.08；`.claim.is-overridden` 0.094→≤0.08；`harness.css` 首 `:root` 与规则内直接 rgba 统一到 ≤0.08 的 token（第二 `:root` 已有 0.05/0.06/0.07，优先合并为一套）。
  - 云端：有效第二 `:root` 已 ≤0.08（`--primary-soft 0.05`、`--ok-bg 0.07`、`--warn-bg 0.06`、`--danger-bg 0.06`）；清理时删除第一 `:root` 的 0.085/0.086 死值，避免回归；任何新增淡底 ≤0.08。
  - 落地页：保持 0.06–0.07。
- 任何 token/颜色改动必须同步全状态复扫（正文/次要/禁用/语义/占位符/焦点环/浅底），0 违规后才可合入；不得以降低阈值或排除禁用态求绿。

---

## 9. 规格 7 · 性能与代码卫生

### 9.1 实测基线（2026-12-21，本机）

| 文件 | 字节 | 规则 | 唯一选择器 | 重复选择器 | 被覆盖声明 | `!important` | `:root` 块 | `outline:none` | token-missing 候选 | 走查未命中规则 |
|---|---|---|---|---|---|---|---|---|---|---|
| `web/styles.css` | 98,016 | 939 | 634 | 284 | 600 | 56 | 2（L1, L711） | 6（L808×3, L1106×2, L1443） | **45** | 165 / 939 |
| `src/ui/harness.css` | 101,255 | 949 | 688 | 262 | 432 | 91 | 2（L8, L1221） | 6（L632, L896, L908×2, L909×2） | 5（多为误报） | 294 / 1,777（合并 styles.css 后） |
| `src/ui/styles.css`（legacy 共享，冻结） | 79,571 | 828 | 695 | 118 | 10 | 18 | 1 | 0 | 2 | — |
| `site/index.html` 内联 `<style>` | 22,170 | 250 | 172 | 70 | 0 | 3 | 1 | 0 | 0 | 23 / 250 |

| 构建产物 | 当前字节 | T-95 基线 | 变化 | gzip9 | CSS / JS / 其余 | 构建确定性 |
|---|---|---|---|---|---|---|
| `release/study-agent-cloud.html` | 348,170 | 337,320 | **+10,850（+3.22%）** | 79,449 | 98,018 / 220,493 / 29,659 | 2 次构建 sha 一致，与 release 逐字节一致 |
| `release/study-agent-harness.html` | 962,086 | 955,162 | **+6,924（+0.72%）** | 224,933 | 180,875 / 611,304 / 169,907 | 同上 |
| `release/study-agent.html`（legacy） | 699,675 | 699,675 | 0 | 162,244 | 79,573 / 611,304 / 8,798 | 同上；sha `39c4d3fc…13ba` |
| `site/index.html` | 43,471 | 43,836 | −365（−0.83%） | 12,084 | 22,170 / 0 / 21,301 | 静态文件 |

> 说明：gzip9 为 Node `zlib.gzipSync({level:9})` 结果；「走查未命中」来自 CDP `CSS.startRuleUsageTracking` 在 4 视口走查状态并集，含 `:hover`/`:active`/滚动条伪元素/未触发的配额耗尽与重连态，**不能直接等同死规则**；与 `dead-selectors.json` 的 token-missing 列表交叉确认后再删。

### 9.2 清理规格（可执行；实现另开任务卡，先写失败测试/预算检查）

1. **合并 `:root` 与 token**：`web/styles.css` 合并 L1 与 L711 为唯一 `:root`（保留有效浅色值 ≤0.08）；`harness.css` 合并 L8 与 L1221；删除未引用的重复 token；`:root` 块数 = 1。
2. **折叠 T-95 追加覆盖块**：把 `web/styles.css:1602-1608`、`src/ui/harness.css:1621-1641` 的焦点/禁用/可定稿/顶栏间距规则并入对应基础规则（删旧规则而非继续 `!important` 叠加）；清理后目标 `!important`：web ≤30（现 56）、harness ≤40（现 91）；`outline:none` 仅保留在「有同规则可见替代」的不可聚焦装饰上（可聚焦控件 0 处）。
3. **删除死选择器（token-missing）**：
   - 云端 45 项（完整见 `manifests/dead-selectors.json`）：`.cloud-badge`（L137/769/1017/1130）、`.top-status`（L144/694）、`.layout`（L178/572）、`.workspace-head` 及子项（L226-228/596/646-647/802-803）、`.lead`（L269/837）、`.composer-actions`（L284/579）、`.stream-details*`（L315-317/353/660/861）、`.privacy-constant`（L317）、`.finding-item .fi-actions/.fi-action-row`（L462-463）、`.export-file .ef-row/.ef-meta`（L486/488）、`.degrade-card.neutral`（L498/884）、`.cloud-nav*`（L607-610/924-925）、`.btn.secondary*`（L305-306/820-821/1607）、`.wb-rereplay-box`（L1349，疑为 `.wb-replay-box` 拼写错）等。
   - 离线 `harness.css` 5 项复核（`#exportSummaryBar`、`.modal-actions` 等是否由模板/动态生成提供；若无则删）；`styles.css` 共享冻结不改。
   - 删除前用 `cloud_ui_smoke`/`harness-ui-selftest`/`t90`/`t92`/`t22a` 全量回归；不得删除动态拼接的类名（如 `hp-*`、`ev-*`、`t93-*`）。
4. **收敛重复/覆盖**：按选择器 + 属性合并重复声明；按媒体查询重排基础/覆盖顺序；删除被后续同选择器完全覆盖的早期声明（web 600→≤300；harness 432→≤240；目标值先写预算测试再改）；保留全部响应式断点语义，不改变 320/768/1024/1440 布局。
5. **未用规则**：结合 token-missing 与 CDP 使用率清单，逐条确认后删除（cloud 165→≤100、offline 294→≤200、landing 23→≤20）；`:hover`/`:active`/`:focus-visible`/伪元素/未走状态（额度耗尽、重连、导出失败、新建/快速画像弹窗）不得按未命中删除，除非补充走查/单测证明不再存在。
6. **构建体积预算与确定性**：
   - 硬预算（不得增长）：cloud ≤ **348,170 B**（gzip9 ≤ 79,449）、harness ≤ **962,086 B**（gzip9 ≤ 224,933）、site ≤ **43,600 B**（gzip9 ≤ 12,200）、legacy 必须 **699,675 B / `39c4d3fc…13ba`**。
   - 清理目标（建议）：cloud ≤ **340,000 B**、harness ≤ **950,000 B**（gzip9 同步下降）；清理 PR 不得以新增功能抵消体积收益。
   - 确定性：`scripts/build_cloud.mjs`、`scripts/build_harness.mjs`、`scripts/build.mjs` 连续两次 `--out` 到临时目录 sha256 完全一致，且与 `release/` 文件一致；输出 LF、无时间戳/随机/本机路径/环境差异；构建脚本继续做 CSP/无外链/无 Node 内置模块校验。
   - 可执行检查：在 `scripts/check.mjs`（或新增只读 `scripts/perf_budget.mjs`，仅写临时目录）中加入：三端构建到临时路径 → 比对 sha256 与 `release/` 一致 → 字节/gzip 预算 → CSS 卫生阈值（重复/覆盖/`!important`/`:root`/裸 `outline:none`/token-missing 计数）→ legacy 指纹；失败非零退出；不修改 `release/`。所有阈值变更须走任务卡 + 红队复评，不得静默放宽。

---

## 10. 验收判据（AC；实现后逐条执行，本任务均未运行）

### A. 焦点顺序与可见焦点

- **AC-01** 三端 4 视口真实 Tab 走查：全部停靠点 `:focus-visible` 计算值 `outline-style:solid`、`outline-width:2px`、`outline-color:rgb(24,24,27)`，轮廓色对相邻底色对比度 ≥3:1；落地页 `site/index.html:43` 修复后 15/11 个停靠点全部 ≥3:1（当前 2.92/2.89 不达标）。
- **AC-02** 无裸奔 `outline:none`：`web/styles.css`、`src/ui/harness.css` 中可聚焦控件不存在「仅 `outline:none` 且无可见替代」的规则；`#cloudQuestion`、输入框/文本域/下拉、`.hp-input`、`#gateTitle:focus`、`.route-title`、`.local-result h3`、`#exportPreviewText` 聚焦均有可见环（自身或父容器实色 2px）。
- **AC-03** 焦点顺序：cloud/offline/landing 4 视口 `focusables` DOM 顺序与 §3.2 一致；阶段轨 `.step`/`.stage` 不在 Tab 顺序、无 `tabindex≥0`；`skip-link` 为文档第一个停靠点；可访问名不含 `clm-*`/`fnd-*`/`ev-*`/`run-*`/`seq` 内部 id（A-15）。
- **AC-04** 程序化聚焦目标（`#gateTitle`、`.route-title`、证据卡/主张/发现/决定、`#exportPreviewText`、`#stream`、`#main`）聚焦有可见环；操作后焦点不落 `body`（A-02/A-03 修复后全路径）。
- **AC-05** 入口初始焦点：cloud 入口初始焦点在 `#btnPrimaryAction`（或文档化改为 `#main`/标题），`skip-link` 仍为 DOM 首项，Shift+Tab 可达前序控件；离线欢迎初始焦点 `body`、首个 Tab 为 skip-link；落地页不自动聚焦。
- **AC-06** 跳过链接：离线 Enter 后焦点 `#stream` 且有可见环；云端 Enter 后焦点落 `#main`（`tabindex="-1"`）或有可见焦点落点，下一次 Tab 进入主内容（当前 `active=body` 不达标，A-13）。

### B. `aria-live` / `role=status` / `aria-busy`

- **AC-07** 运行开始/推进：主状态 chip 更新、`#latestEvent`（云端）/`#progressText`（离线）更新、当前步 `aria-current="step"`；`#streamLog` 保持 `aria-live="off"`；列表/日志无整表播报。
- **AC-08** 等待人工：主状态 chip/`#composerHint` 更新；离线 `#gateAnnouncement` assertive 单次；闸门出现不重复播报、不抢焦点。
- **AC-09** 失败（主状态）：降级/失败卡 `role="alert"` 整体插入一次 + `#announcer` 单次播报标题与下一步；`#cloudStatus` 为 `运行失败`/`失败`；`aria-busy=false`；焦点可移标题。
- **AC-10** 次级降级（上游 503 到闸门）：`#announcer` 单次播报（含原因与「证据/人工闸门不受影响」）；**焦点保持当前控件**（不再被抢到 `h3#degrade-upstream-title`）；主状态保持 `等待人工决定`；模型徽标 `已降级`。
- **AC-11** 导出：确认后 `#exportSection aria-busy=true`、`#exportMessage=正在导出并复核…`、按钮禁用；完成 `aria-busy=false`、`#exportMessage` 完成文案、`#announcer` 单次 `导出完成，已在产物页签显示 3 个文件`；失败 `#exportError role=alert` + `#announcer` + `重试导出` 聚焦。
- **AC-12** 复制/筛选：复制成功/失败按钮文案 `已复制`/`复制失败` + `#announcer`/`#routeAnnounce` 单次播报 + 失败回退 textarea；筛选 `#evFilterCount`（role=status polite atomic）播报 `显示 X / N 张`，无结果空态含 `重置筛选`，Esc 清空不关抽屉。
- **AC-13** 命令面板与抽屉：云端 `#cloudHpStatus` 保持；离线新增 `#hpStatus role=status aria-live=polite`，打开/搜索播报 `可用命令 N 条`/`没有匹配的命令`；抽屉/覆盖层开关以焦点移入/回焦 + `aria-expanded` 为准（若加播报须单次且不替代焦点）。
- **AC-14** 320 主状态 live：≤420 时 `#cloudStatus` 不得 `display:none`（改 sr-only 或可见）；入口态存在可访问（可见或 sr-only）的 `role=status aria-live=polite` 状态区；工作区 `#latestEvent`/`#composerHint` 可见。
- **AC-15** `aria-busy` 清理：运行/创建/导出结束 `aria-busy=false` 或移除；无残留 `true`；离线导出 manifest 保持 `aria-busy="false"`；`#progressText`/`#stream` 运行中 true、闸门/完成 false。

### C. 抽屉 / 弹窗焦点陷阱与返回

- **AC-16** 云端侧栏抽屉（768/320）：打开焦点 `#btnSideClose`；Tab/Shift+Tab 在 `#sidebar` 循环；`#center`/`#workbench` inert+aria-hidden；Esc/遮罩/关闭回 `#btnMobileAgents`；关闭后清除。
- **AC-17** 云端工作台：1024 覆盖式 / 768·320 抽屉打开焦点 `#btnWbClose`、Tab 在 `#workbench` 循环、`#center`/`#sidebar` inert+aria-hidden、Esc/遮罩/关闭回 opener/`#btnWbToggle`、关闭清除 inert；1440 内嵌不抢焦点、Esc 不关闭、关闭回 opener/`#btnWbToggle`；resizer 仅 1440 打开时 `tabindex=0`。
- **AC-18** 云端 Key 弹窗：打开焦点 `#keyInput`；Tab 在 5 控件循环；**`#app` inert+aria-hidden**（A-04）；Esc/遮罩/关闭回触发按钮；关闭后清除 inert/aria-hidden。
- **AC-19** 云端导出确认/预览：打开焦点 `#btnExportConfirmCancel`/`#exportPreviewText`；Tab 循环；`#app` inert+aria-hidden；Esc/取消/关闭/遮罩回 `#btnCloudExport`/预览触发按钮；关闭后清除。
- **AC-20** 离线侧栏抽屉（768/320）：打开焦点 `#btnSideClose`；Tab 循环；**`#center`/`#workbench` inert+aria-hidden**（A-05）；Esc/遮罩/关闭回 `#btnMobileAgents`；关闭清除。
- **AC-21** 离线工作台：1024 覆盖式（360）/768 抽屉（360）/320 抽屉（294）打开焦点 `#btnWbClose`、Tab 循环、`#center`/`#sidebar` inert+aria-hidden、Esc/遮罩/关闭回 opener/来源触发/`#btnWbToggle`、关闭清除；1440 内嵌不抢焦点、Esc 不关闭、resizer 隐藏/`tabindex=-1` 于覆盖式/抽屉。
- **AC-22** 离线导出弹窗/预览：打开焦点 `#btnCloseModal`；Tab 循环；`#app` inert+aria-hidden；Esc/关闭按钮/遮罩回触发按钮（`查看导出清单`/原 `[data-export]`），**不得落 `body`**；预览展开/收起焦点与 Esc 行为正确。
- **AC-23** 无自开/无残留：离线 1024/768/320 完成闸门决定（手动改写/写理由覆盖/接受修改）后，工作台覆盖层/抽屉不得自行打开；`body` 无 `harness-wb-open`/`harness-t93-overlay-open`；`#center`/`#sidebar` 无残留 inert/aria-hidden；随后打开并关闭导出弹窗，焦点回触发按钮（不落 body）（A-02）。

### D. 键盘可达

- **AC-24** 命令面板：按钮与 Ctrl/⌘K 打开、焦点入输入框；↑↓ 循环、`aria-activedescendant`/`aria-selected` 同步；Enter 执行；Esc 关闭并回原焦点/触发（**不得落 body**，A-03）；Tab/Shift+Tab 在输入框↔关闭循环；空结果显示 `没有匹配的命令` 且无 activedescendant；离线有状态播报。
- **AC-25** 页签：云端 3 / 离线 4；ArrowLeft/Right 循环、Home/End 首末；自动激活；`aria-selected`/roving tabindex/`#wbPanel aria-labelledby` 同步；焦点在新选中页签；焦点位于非选中页签时方向键以焦点页签为基准或自动归位选中页签（A-14）。
- **AC-26** 调宽：≥1200 且打开时 `#wbResizer tabindex=0`；←/→ ±16、Shift ±48、Home 300、End 有效最大、Enter/Space 348；`aria-valuenow` 与渲染宽度误差 ≤2px、`aria-valuemax` 随视口更新；焦点留在手柄；覆盖式/抽屉/关闭时 `display:none` + `tabindex=-1`。
- **AC-27** 证据工具：搜索输入、Esc 非空只清空、清空/重置按钮、类别/相关度下拉键盘可达；复制引用 Enter/Space → `已复制`/`复制失败` + 播报 + 回退 textarea；`data-jump-claim`/`data-jump-evidence` Enter 跳转并聚焦目标；返回条 Enter 返回并播报；焦点不落 body。
- **AC-28** 导出确认/预览/产物：确认/取消/关闭/预览/下载/复制哈希全部原生按钮 Tab+Enter/Space 可达；`#exportPreviewText`/`#exportPreview` 可聚焦滚动；离线预览开关 `aria-expanded`/`aria-controls` 同步。
- **AC-29** 闸门：三动作 Enter/Space 可用；改写/覆盖表单 textarea 可聚焦、离线 Ctrl/Cmd+Enter 提交；不依赖悬停/拖拽；决定后焦点落下一项或结果，不落 body。

### E. reduced-motion / 触控 / 溢出

- **AC-30** reduced-motion：4 视口全部走查状态全元素（含伪元素）`transition-duration=0s`、`animation-name=none`、`html scroll-behavior=auto`；违规 0；无无限脉冲/闪烁；新增样式同样。
- **AC-31** 触控 320：320×640 所有可见交互控件命中区 ≥40×40（`<40` 计数 = 0；当前 cloud gate 6、offline gate 21）；主要动作建议 ≥44；间距 ≥8、不重叠。
- **AC-32** 触控 768：768×1024（headless `pointer:fine` 与模拟 `pointer:coarse` 两种条件）所有可见交互控件命中区 ≥40×40（`<40` 计数 = 0；当前 cloud gate 42、offline gate 40）；离线 `pointer:coarse` 现有 44px 规则可保留但需补 `summary`/`.link-btn`/`#btnStep`/文本域等缺口；云端需补等价 40px 规则；桌面操作控件最小高 ≥32。
- **AC-33** 溢出：4 视口全部走查状态 `docOverflow ≤ 0`、`bodyOverflow ≤ 0`；扩大命中区/新增 768 规则后仍为 0；无裁切/重叠/遮挡。

### F. 对比度 / 浅底

- **AC-34** 文本对比度：三端 4 视口全部走查状态 0 违规（正常 ≥4.5、大字 ≥3）；离线 done `已接受修改`/`.f-result` 修至 ≥4.5（当前 4.48）；云端（最低 4.70）与落地页（4.77）不回归。
- **AC-35** 次要/禁用/语义/占位符：次要文字、禁用按钮/输入、状态 chip/badge/告警/错误/成功组合全部 ≥4.5；`#cloudQuestion`/`#evSearch`/`#questionInput` placeholder ≥4.5（当前 5.04–5.26 保持）；语义不只靠颜色。
- **AC-36** 焦点环对比度：三端全部停靠点 ≥3:1（cloud/offline 16.97–17.72 保持；landing 修复后 ≥3:1）。
- **AC-37** 浅底 ≤8%：所有含文字元素的非透明浅色叠加背景 alpha ≤0.08（离线 `.kbd`/`.tag.primary`/`.cnt`/`.claim-flag`/`.tag .f-status`/`.claim.is-overridden` 等清零；cloud/landing 保持 0 个 >8%）；其上文字对比度按合成底色复算 ≥4.5。
- **AC-38** 状态标识不只用颜色（文字/图标保留）；不把淡底/语义色改成不可辨识。

### G. CSS 卫生 / 构建 / 确定性

- **AC-39** 重复/覆盖收敛：`web/styles.css` 重复选择器 ≤180（现 284）、被覆盖声明 ≤300（现 600）、`!important` ≤30（现 56）、`:root`=1（现 2）；`harness.css` 重复选择器 ≤180（现 262）、被覆盖声明 ≤240（现 432）、`!important` ≤40（现 91）、`:root`=1（现 2）；预算测试先失败后实现。
- **AC-40** 裸 outline 清理：`web/styles.css`、`src/ui/harness.css` 可聚焦控件 0 处仅 `outline:none` 无替代；T-95 追加 `!important` 覆盖块折叠入基础规则（不靠继续叠加）；`styles.css` 不改（legacy 冻结）。
- **AC-41** 死选择器清理：`dead-selectors.json` 云端 45 项逐项确认删除（或注明动态生成并加注释）；离线 5 项复核；删除后 `web/styles.css` 规则数下降且 `cloud_ui_smoke` 全过；不误删动态类（`hp-*`/`ev-*`/`t93-*`）。
- **AC-42** 未用规则：CDP 使用率走查并集 cloud ≤100（现 165）、offline ≤200（现 294）、landing ≤20（现 23）；不得删除 hover/active/focus/伪元素/未走状态规则求数。
- **AC-43** 体积预算：cloud ≤348,170 B（目标 ≤340,000）且 gzip9 ≤79,449；harness ≤962,086 B（目标 ≤950,000）且 gzip9 ≤224,933；site ≤43,600 B 且 gzip9 ≤12,200；legacy = 699,675 B / `39c4d3fc…13ba` 不变。
- **AC-44** 构建确定性：三构建脚本连续两次 `--out` 临时目录 sha256 一致且与 `release/` 逐字节一致；LF、无时间戳/随机/环境依赖；CSP/无外链/无 Node 内置校验保持。
- **AC-45** 检查可执行：`scripts/check.mjs`（或只读 `scripts/perf_budget.mjs`）覆盖构建确定性/字节与 gzip 预算/legacy 指纹/CSS 卫生阈值；不改 `release/`；失败非零退出；检查本身确定性；阈值变更走任务卡与红队。

### H. 回归与诚实

- **AC-46** 回归：`npm test` 全过（基线 300 + 新增失败先行测试）、`npm run check` ok、`npm run privacy` 0 命中、`harness-ui-selftest` ≥180 全过、`cloud_ui_smoke` ≥103 全过、`g3_material_check` 25/25、`t30a` openP0/P1=0、`t30b` 2/2、`t90/t92/t22a/t21a/t28a` 不回归；legacy 字节不变（若需改共享 `src/ui/app.js`/`styles.css`，先走决策卡并评估全部 legacy 断言/指纹）。
- **AC-47** 证据与隐私：4 视口走查 0 console error/0 page exception；离线 `localStorage/sessionStorage` 0 键、URL/history 不变；无外链/CSP 不放松；截图/探针 JSON 不入库（`private/`）；不含真实姓名/Key/Session。
- **AC-48** 口径：不写「无障碍合规」「读屏器验收」「WCAG 合规」「保证」「100%」「首创」「世界顶尖」「全面领先」；自动化通过不等于用户可用或辅助技术可用；G1 Gate 未签核、真人测试 0/0 保持；走查截图为基线图，不冒充实现验收图。

---

## 11. 测试同步清单（实现 PR 必读；先写失败测试，不得弱化覆盖）

| 位置 | 现状断言/风险 | 同步要求 |
|---|---|---|
| `scripts/cloud_ui_smoke.mjs` | 103 项（焦点/陷阱/导出/降级/复跑）；首次运行 `cloud-t92-export-loading-single-request` 出现 1 次时序失败，重跑 103/103（见 §14） | 修复 A-01/A-04/A-09/A-10/A-11 后新增/加强断言：落地页焦点环对比度、Key 弹窗 `#app inert+aria-hidden`、320 `#cloudStatus` 可访问、失败/降级 `#announcer` 单次且上游不抢焦点；保留既有 103 项不删减；评估并稳定导出 loading 用例的时序（不改断言语义求绿） |
| `tests/redteam/harness-ui-selftest.mjs` | 180 项全过（Chrome/CDP） | 新增 T-96 断言：离线 1024/768/320 决定后不自动打开工作台、导出关闭回触发按钮；离线 Ctrl+K→Esc 回焦；侧栏抽屉 `#center inert+aria-hidden`；done 对比度 ≥4.5；浅底 ≤8%；320/768 触控 <40=0；命令面板状态 live；页签 roving；保留 180 项不减少 |
| `tests/redteam/t22a-screenreader-semantics-selftest.mjs`、`t21a-a11y-export-selftest.mjs`、`t28a-highlight-selftest.mjs`、`t90-crosslink.mjs`、`t92-export-replay.mjs`、`t20b-visual-selftest.mjs`、`t18c-internal-selftest.mjs` | 既有 live/焦点/陷阱/导出/回放/高亮断言 | 不删减；若焦点环/遮罩/Esc/aria 属性变更导致精确匹配失效，只更新对应期望并保留核心不变量；t90 的 `static-site-unchanged` 在改 `site/index.html` 后同步新指纹（43,471 → 新值） |
| `scripts/g3_material_check.mjs` `EXPECTED`、`tests/redteam/t30a-materials.mjs` `CANON` | cloud 348,170/`505c3daa…`；harness 962,086/`b17fdda7…`；site 43,471/`c96dfa3a…`；legacy 699,675/`39c4d3fc…` | 实现 PR 重建 release/site 后按「先改测试/记录再改实现」同步新字节与 sha；legacy 保持不变；`docs/qa/g3-landing-deploy.md` 只追加 |
| `tests/unit/*.test.js`（t29b-web-build、t93-offline-harness、c2-t10c-ui 等） | 构建产物包含文案/结构/legacy 边界断言 | 若清理 CSS/HTML 触及构建产物断言，仅同步结构期望，不弱化 legacy 边界；新增构建确定性/体积预算/CSS 卫生单测（先失败） |
| 新增只读检查 | 无 | `scripts/perf_budget.mjs`（或扩展 `check.mjs`）：构建到临时目录→sha 对比→体积/gzip→CSS 卫生→legacy 指纹；输出 JSON；不写 `release/` |
| 走查脚本 | `private/t-96/*.mjs`（不入库） | 实现后按 §13 重拍并登记新截图/哈希；AC 逐条执行；不得用本基线截图充当实现验收图 |

> 边界：`src/ui/styles.css`、`src/ui/template.html`、`src/ui/app.js` 与 legacy 共享；修改任一都会改变 `release/study-agent.html` 字节（当前 `39c4d3fc…13ba` / 699,675 B）并触发 `t22a`/`g1-ui-chrome`/`release_smoke` 固定 sha 与文案断言。A-02 修复优先在 `src/ui/harness.js` 层消除泄漏（不改共享文件）；若必须改 `src/ui/app.js`，须另开任务卡并获负责人/团队助理批准，不得静默改 legacy。

---

## 12. 禁止项（本规格与后续实现均适用）

1. **范围**：本任务只写 `design/t-96-a11y-perf.md`；不得改 `web/`、`src/`、`site/`、`release/`、`tests/`、`scripts/`、`server/` 与历史设计文档；实现另开任务卡。
2. **不删改/弱化测试求绿**：不删除断言、不跳过用例、不放宽对比度/触控/陷阱/预算阈值；规则/契约/统计/预算改动先写失败测试；不得用 `display:none` 隐藏可聚焦控件来「清零」触控或焦点检查。
3. **不破坏既有可达性**：不移除 `:focus-visible`/reduced-motion/`aria-live`/`aria-busy`/`inert`/`aria-hidden`；不把焦点环改成低 alpha；不把背景隔离从 `inert+aria-hidden` 降级为仅 Tab 陷阱；不把 live 区域改成 `display:none`。
4. **不改契约与数据**：不改导出文件名/字段/哈希/事件类型；不改 `data-*`/DOM id 与 API 契约；可访问名中文化只改渲染名称，不删数据属性；不改 `release/study-agent.html`（legacy）字节，除非走批准决策卡。
5. **不新增功能/外链**：不加新页面/新按钮/新弹窗/新轮播/新快捷键（除规格明确的 `#hpStatus` live 区与 `#main tabindex` 等最小修复）；不引入外链字体/脚本/图片/CDN/遥测/第三方依赖；CSP 不放松。
6. **不伪造/不夸大**：不编造用户、原话、测试数据、准确率、效率提升、Session、截图、DOM 读数；不把走查脚本结果写成读屏器/真机/合规结论；不写「无障碍合规」「读屏器验收」「WCAG 合规」「保证」「100%」「首创」「世界顶尖」「全面领先」；不把自动化测试通过写成用户可用。
7. **不掩盖问题**：A-01～A-19 未修前不得在报告/材料中声称已解决；不把 768/320 触控例外写成「已达标」；不把 `cloud_ui_smoke` 首次 102/103 隐去或只报重跑结果（须注明重跑）。
8. **流程与凭据**：不直接 push `main`、不代开/合并 PR（无凭据时导出 patch/bundle 到共享目录并给 sha256，由有凭据一侧开 PR + CI check + 红队/团队助理评审）；不部署、不发帖、不提交比赛。

---

## 13. 截图记录（154 张真实 PNG）

- 工作区路径：`/workspace/research-harness-1mbxobxr/private/t-96/shots/`（`private/` 已 `.gitignore`，不入仓库）。
- 共享盘副本：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-96/shots/`（同名文件）；另含 `manifests/`、`scripts/`、`t-96-a11y-perf.md`、`t-96-design.patch`、`t-96-design.bundle`、`HANDOFF.md`。
- 清单：
  - 落地页 16 张：`landing-{vp}-{first|full|focus-cta|focus-nav}.png`（4 视口 × 4）
  - 云端 79 张：`cloud-{entry|running|gate|gate-card|done|failed|degrade-upstream|wb-evidence|wb-filter-empty|wb-filter-hit|wb-copy|wb-artifacts|palette|sidebar-drawer|export-confirm|export-preview|nokey-entry|key-modal|focus-primary|focus-gate|focus-resizer}-{vp}.png`（`sidebar-drawer` 仅 768/320；`focus-resizer` 仅 1440；其余 4 视口）
  - 离线 59 张：`offline-{welcome|running|paused|gate|gate-card|route-guard|wb-evidence|wb-filter-empty|wb-filter-hit|wb-copy|sidebar-drawer|palette|export-modal|export-preview|done|focus-welcome|focus-gate|focus-resizer}-{vp}.png`（`sidebar-drawer` 仅 768/320；`focus-resizer` 仅 1440；其余 4 视口）
- 探针 manifests（工作区 `private/t-96/manifests/` 与共享 `t-96/manifests/`）：
  - `manifest-landing.json`、`manifest-cloud.json`、`manifest-offline.json`、`css-analysis.json`、`dead-selectors.json`、`verify-interactions.json`、`verify-2.json`、`verify-3.json`
- 样例指纹（便于核对）：
  - `shots/landing/landing-320x640-focus-cta.png`（以共享目录 `sha256sum` 为准，见 HANDOFF）
  - `shots/cloud/cloud-gate-1440x900.png`
  - `shots/offline/offline-gate-320x640.png`
- 说明：截图为当前 main `f139fbd` 基线（未含 T-96 规格实现），用于记录问题；实现后须按 AC 重拍并登记。所有图为 `Page.captureScreenshot` 原始 PNG，未合成、未裁剪、未修图。

---

## 14. 测试计数与验证（2026-12-21 本机实跑）

> 本任务只读设计，未改产品代码/测试/`site/`；以下为基线实跑结果，输出保存在 `private/t-96/test-outputs/`（并复制共享 `t-96/test-outputs/`）。

| 命令 | 结果 | 输出文件 |
|---|---|---|
| `npm test`（unit + redteam） | **300 / 300 通过，0 fail**（39.3s） | `private/t-96/test-outputs/npm-test.out` |
| `npm run check`（`node scripts/check.mjs`） | **ok: true**，filesScanned 298（新增本文档后复跑为 299，结果相同），privacyFindings 0，problems `[]` | `private/t-96/test-outputs/check.out` |
| `npm run privacy` | **ok: true**，filesScanned 298（加文档后 299），findings `[]` | `private/t-96/test-outputs/privacy.out` |
| `node tests/redteam/harness-ui-selftest.mjs --report …` | **180 / 180 通过，0 fail** | `harness-ui-report.json`、`harness-ui-selftest.out` |
| `node scripts/cloud_ui_smoke.mjs`（首跑） | **102 / 103 通过，1 fail**：`cloud-t92-export-loading-single-request`（时序：导出已完成，未捕获 loading 态；`reqBeforeExport=0/reqAfter=1`） | `private/t-96/test-outputs/cloud_ui_smoke.out` |
| `node scripts/cloud_ui_smoke.mjs`（重跑） | **103 / 103 通过，0 fail**（同一代码/环境，判为时序抖动，已在 §11/§15 标注） | `private/t-96/test-outputs/cloud_ui_smoke-rerun.out` |
| `node scripts/g3_material_check.mjs` | **ok: true，25 / 25** | `private/t-96/test-outputs/g3-material-check.json` |
| `node tests/redteam/t30a-materials.mjs --no-network --report …` | **20 / 21 通过**；失败 `site-link-count-zero`（P2，已知）；`gating: {openP0:0, openP1:0, openP2:1}`；`links` 未跑 | `t30a-report.json`、`t30a.out` |
| `node tests/redteam/t30b-site-chrome.mjs --report …` | **2 / 2 通过**；320/768/1440 无溢出、0 外部请求、0 错误 | `t30b-report.json`、`t30b.out` |
| 构建确定性（`build_cloud`/`build_harness`/`build` 各两次 `--out` 到 `private/t-96/builds/`） | 三端两次 sha 一致，且与 `release/` 当前文件逐字节一致（cloud `505c3daa…`、harness `b17fdda7…`、legacy `39c4d3fc…`） | `private/t-96/builds/`、`manifests/css-analysis.json` `sizes` |
| 走查脚本 `capture-landing.mjs` | **16 张 PNG**；4 视口 0 溢出、0 console error/异常；焦点环 2.92:1（A-01） | `manifests/manifest-landing.json`、`shots/landing/` |
| 走查脚本 `capture-cloud.mjs` | **79 张 PNG**；0 溢出、0 console error/异常 | `manifests/manifest-cloud.json`、`shots/cloud/` |
| 走查脚本 `capture-offline.mjs` | **59 张 PNG**；0 溢出、0 console error/异常；storage 0 | `manifests/manifest-offline.json`、`shots/offline/` |
| 补充验证 `verify-interactions/2/3/4/5` | 全部运行完成（Enter/Space、Ctrl/⌘K、复制/跳转/返回、inert/回焦、skip-link、done 对比度等）；结论见 §2 | `manifests/verify-*.json`、`verify-4.out`、`verify-5` 输出 |

- **未运行 / 未验证（如实注明）**：
  - T-96 规格实现后的 AC-01～AC-48（本任务只写设计）；
  - 真实读屏器人工走查、真机/触屏/手写笔、系统缩放/高对比模式、跨浏览器（本机仅 Chrome 157 headless）；
  - 真实外网 OpenAlex/Crossref/arXiv 与真实模型返回路径（云端为本地 fixture）；
  - 真人测试、5 秒/60 秒/T0–T1 计时（**0/0**）；
  - 线上部署与公网 curl（无 SSH 凭据）；`t30a` 的 `links-public` 公网检查（`--no-network`）；
  - `release_smoke.mjs` 全量、`g1-ui-chrome.redteam.mjs`（本次只读设计，未触及 legacy/共享代码）。

---

## 15. 遗留风险与边界（决策卡候选）

1. **规格未实现即风险**：A-01～A-19 均存在于当前 main `f139fbd`；实现前演示/录屏应避免用「落地页键盘焦点」「离线 1024/320 决定后导出回焦」「离线 done 决策结果」「离线 320 闸门触控」「云端 Key 弹窗」作为主画面。实现需另开任务卡并按 §11 先写失败测试。
2. **A-02 根因跨层（决策卡候选）**：`t93EnsureClaimMapScanned()` 的合成 `b.click()` 被 `app.js` 的 document 点击委托接收，是 T-93 增强层与共享 `app.js` 的交互缺陷。首选在 `src/ui/harness.js` 内消除（扫描不派发可冒泡点击，或与 `app.js` 约定内部标记）；若必须修改 `src/ui/app.js`，会改变 legacy `release/study-agent.html` 字节（`39c4d3fc…13ba` / 699,675 B），触发 `t22a`/`g1-ui-chrome`/`release_smoke` 固定指纹与断言，需负责人/团队助理决策后再实施，不得静默改 legacy。
3. **T-95 遗留文案差异不属 T-96**：落地页焦点环（A-01 属 a11y，纳入本规格）、状态词 `等待人工决定` vs T-95 规格 `等待人工 · N 项待处理`、`latestEvent` 的 `seq N`、可访问名内部 id（A-15 部分与 T-95 AC-07/AC-12 重叠）需在后续任务卡统一；本规格不重开 T-95 文案矩阵。
4. **CSS 清理风险**：token-missing 45 项可能包含动态拼接类或仅由测试/未来状态使用的类（如 `.degrade-card.neutral`、`.btn.secondary`）；删除前需结合 `cloud_ui_smoke`/`harness-ui-selftest`/`t90`/`t92` 与手工检索确认；`:hover`/`:active`/伪元素/未走状态（额度耗尽、重连、导出失败、新建/快速画像弹窗）不可按使用率误删。`src/ui/styles.css` 与 legacy 共享，冻结不动。
5. **触控与布局取舍**：768 平板需新增 40px 规则（目前只在 ≤720/480/420），可能改变顶栏/闸门/工作台排布；实现后须用 320/768 真实几何与 `docOverflow ≤ 0`、无重叠断言约束，不得压缩文字或隐藏必需信息；真机触屏未测。
6. **浅底 ≤8% 与对比度联动**：降低 alpha 会改变合成底色，必须重算文字对比度（尤其离线 `#0F766E` 系文字与 `.kbd`/`.tag`）；不得只降 alpha 不复扫。
7. **自动化 ≠ 可用/合规**：焦点/对比度/aria/触控均为 Linux Chrome 157 headless 脚本测量；字体回退（无 Inter/PingFang）、真机触屏、读屏器、缩放/高对比、跨浏览器未验证；不得据此宣称无障碍合规、WCAG 合规或读屏器验收通过。
8. **`cloud_ui_smoke` 时序抖动**：首跑 102/103（`cloud-t92-export-loading-single-request`），重跑 103/103；实现/CI 复跑需记录每次结果，若复现须排查测试等待条件而不是放宽断言。
9. **测试计数随 main 漂移**：300/180/103/25/21/2 为 2026-12-21 `f139fbd` 本机实测；后续合并会变，材料引用需重跑并记录日期/来源。
10. **无 GitHub 凭据**：未 push/建 PR/跑 CI；本地分支、提交、patch/bundle 已导出到共享 `t-96/`（路径与 sha256 见 HANDOFF），需有凭据一侧应用并开 PR（任务号 T-96）。
11. **证据边界**：154 张截图与 manifests 为当前基线（未含实现），位于 `private/t-96/` 与共享 `t-96/shots/`，未入 Git；实现后须重拍并记录新路径/哈希。
