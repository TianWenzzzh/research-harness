# T-98.1 快速复评（main `fb26222` / PR #178）

- 日期：2026-12-22
- 复核对象：`origin/main` = `fb26222`（`fix(ui): T-98.1 视觉复核修复（P0/P1/P2 小范围打磨） (#178)`）
- 对照：上一轮复核 `design/t-98-implementation-review.md`（基线 `8d000a2`）的 P0/P1 项与 T-98 视觉规格
- 范围：只新增本文件与截图；**未改产品代码、测试、`site/`、`release/`**
- 口径：设计复核（真实 Chrome 渲染 + 截图走查 + 计算样式测量），不是真人测试，也不是辅助技术验收；真人测试仍为 **0/0**

---

## 1. 复核范围与方法

- 真实 Chrome `157.0.8103.38`（headless + CDP），视口 `1440×900 / 1024×768 / 768×1024 / 320×640`。
- 云端：本地 `createCloudApp` + 本地 fixture（不访问真实外网/模型）；离线：`file://release/study-agent-harness.html`；落地页：本地静态服务 `site/index.html`。
- 共 64 张截图（主矩阵 60 张 + 落地页滚动 4 张），0 console error / 0 page exception；数据 `private/t-98/recheck/recheck-metrics.json`、`extra.json`。
- 重点复核上一轮 2 个 P0 与 3 个 P1，并顺带回归 0 渐变/阴影/backdrop/pill/大圆角、溢出、焦点环、reduced-motion。

---

## 2. 逐项结论（上一轮 P0/P1）

| # | 上一轮问题 | 结论 | 实测证据（main `fb26222`） | 截图 |
|---|---|---|---|---|
| 1 | **P0-1** 落地页缩影在 1440/1024 竖排挤碎 | **通过** | 1440：`.hero-grid` 列宽 `522px 500px`，`.microcosm` 500×553；`.mc-agents li` 150×35，中文名 `协调编排/证据侦察/研究设计/数据分析/证据链草稿/审稿` 均 **128×17 单行**，英文名在第二行；`.mc-gate` 3 列各 100.7px；竖排检测仅 1 处 `.mc-col-p`「接受修改 / 手动改写 / 写理由覆盖」87×50（正常 3 行折行，非竖排）。1024：单列 `935px`，`.mc-gate` 3×246px，竖排检测 0；768/320 单列 0。左列文案已垂直居中（`align-items:center`） | `landing-1440x900-first.png`、`landing-1024x768-first.png`（另 `landing-1440-scroll-0/1.png`、`landing-1024-scroll-0/1.png`） |
| 2 | **P0-2** 离线 320 双入口并排、主入口标题被裁切；顶栏两行 | **通过（标题不截断）** | `.welcome-entries` 单列 `266px`；主入口 `.we-label` scrollWidth=clientWidth=**143**（完整显示「证据链研究（内置演示）」）；`#welcomeCard` scrollWidth 295 / clientWidth 294（1px 边框差）；`.topbar` 高 **45px** 单行（原 91px） | `offline-welcome-320x640.png` |
| 3 | **P1-1** 700/800 与 <12px 未收口 | **基本通过（<12px 清零；700/800 残留 5 个 `<b>`）** | **<12px = 0**：全部 4 视口 × 8 状态（云端入口/闸门/工作台/导出、离线欢迎/闸门/导出、落地页）minFont 均为 12px。**700/800 = 0**：1440 与 1024 全部状态（落地页仅 400/500/600）。残留：离线 768/320 闸门/导出 **5 个 `<b>`「建议动作：」仍为 700**（`.fc-msg b`，仅窄屏展开卡出现） | `cloud-gate-1440x900.png`、`cloud-workbench-1440x900.png`、`offline-gate-1440x900.png`、`landing-1440x900-first.png` |
| 4 | **P1-2** 云端入口 ≤1024 不显示配额 | **通过** | `#quotaRuns` 位于 `#entryView` 内且可见（`inEntry:true`、`visible:true`）：1440/1024/768/320 均显示「剩余 3/3 次」+「模型预算 0 / 20k tokens」；320 进度条 28×4 可见 | `cloud-entry-1024x768.png`、`cloud-entry-320x640.png` |
| 5 | **P1-3** 1024 触控目标 <40 | **通过（附注 1 个内联链接）** | 1024×768：云端入口/闸门/工作台/导出 **0**；离线欢迎/闸门/导出 **0**；落地页 **1** 个——页脚内联文字链接 `a[href="#privacy"]`「隐私」**24×40**（高 40、宽 24）。768/320 同为该 1 个；云端入口主按钮 1024 实测高 **40px** | `landing-1024x768-first.png`、`cloud-entry-1024x768.png` |

**结论**：上一轮 **2 个 P0 全部关闭**；**3 个 P1 目标均达到关闭标准**（其中 P1-1 仅余 5 个 `<b>` 字重，属 P2 级）。

---

## 3. 顺带回归核对

- 0 渐变 / 0 阴影（仅弹窗单层中性阴影）/ 0 backdrop-filter / 0 pill / 0 个 >10px 圆角容器 / 0 个 ≥16px 大圆角容器：三端全部状态 4 视口成立。
- 横向溢出：全部 0（落地页 1440/1024/768 为 -15，为滚动条宽度，无溢出）。
- 焦点环：三端 4 视口 Tab 实测 `2px solid rgb(24, 24, 27)` offset 2。
- 圆角/阴影：按钮 6px（已回写规格）、卡片/弹窗 10px 或 8px、弹窗统一 10px + `0 8px 24px rgba(24,24,27,.10)` 单层阴影；落地页 h1 24px/600、h2 20px/600；`.small` 已 12px。
- reduced-motion：落地页/离线 `transition 0s / animation 0s`。
- 产物指纹与审计一致：legacy `39c4d3fc…13ba`（699,675 B，未变）、cloud `68a023a9…fa05`、harness `a8c2137c…f4c5`、site `a751000c…5d8a`。

---

## 4. 剩余问题（仅 P2；P0 = 0，P1 = 0）

- **P2-a · 离线 320 入口卡描述列过窄**：卡片 266×184，网格 `auto minmax(0,1fr) auto`，标题 nowrap（143px）后 `.we-hint` 仅 **49px 宽、162px 高（约 10 行）**，截图呈窄条换行；标题/CTA 完整、无裁切、无溢出，属观感收尾。截图 `offline-welcome-320x640.png`。
- **P2-b · 离线 768/320 闸门/导出 5 个 `<b>` 仍 700**：`.fc-msg b`「建议动作：」，1440/1024 为 600；补一条覆盖即可。截图 `offline-gate-320x640.png`。
- **P2-c · 落地页页脚内联链接「隐私」24×40**：高 40、宽 24（文字链接，非按钮）；如需严格 ≥40 可加 `min-width:40px; text-align:center`。
- **P2-d · 既定延后项（非本轮回归）**：云端 1440 顶栏仍保留 `CLOUD · HARNESS · 云端增强`、离线保留 `LOCAL · HARNESS`（审计记录已说明因既有测试锁定而延后）；离线 composer 仍为灰底 10px/44px 输入语言；落地页桌面 1440 导航/页脚链接为 32px 高（鼠标场景）。

---

## 5. 关闭结论

**T-98 视觉打磨可关闭。**

上一轮 2 个 P0 与 3 个 P1 目标均已通过复评；当前无 P0、无 P1，剩余 3 项 P2 收尾（320 入口描述列、5 个 `<b>` 字重、页脚 24px 链接）与 2 项既定延后项不阻塞关闭，可在后续任务或下一波 CSS 清理中顺带处理。

---

## 6. 截图路径

- 本地：`private/t-98/recheck/shots/`（64 张）；数据 `private/t-98/recheck/recheck-metrics.json`、`extra.json`。
- 共享盘：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-98/recheck/`（`t-98-recheck.md`、`shots/`、`*.json`、`*.out`、`scripts/`、`sha256sums.txt`）。
- 本轮要求的 7 张：
  - `landing-1440x900-first.png`、`landing-1024x768-first.png`
  - `offline-welcome-320x640.png`
  - `cloud-entry-1024x768.png`、`cloud-entry-320x640.png`
  - `cloud-gate-1440x900.png`、`cloud-workbench-1440x900.png`
- 其余主矩阵（4 视口 × 入口/闸门/工作台/导出/命令面板/落地页）与 `landing-{1440,1024}-scroll-{0,1}.png` 同目录。

---

## 7. 测试计数与未跑项（2026-12-22，本机实跑）

| 项 | 命令 | 结果 |
|---|---|---|
| Node 单测 + 红队 | `npm test` | **304 / 304 通过**（fail 0 / skipped 0，约 36.4s） |
| 仓库检查 | `node scripts/check.mjs` | ok（filesScanned 312、privacyFindings 0；含本复核文件） |
| 隐私扫描 | `node scripts/privacy_scan.mjs` | ok（filesScanned 312、findings []；含本复核文件） |
| 材料门禁 | `node scripts/g3_material_check.mjs --strict` | exit 0（25/25） |
| 体积/确定性 | `node scripts/perf_budget.mjs` | ok，problems []，exit 0 |
| 复核渲染 | `review-capture.mjs`（本地副本，输出到 `private/t-98/recheck/`） | 64 张；0 console error / 0 page exception |
| 未跑 | 真机/跨浏览器、真实外网与模型、真人测试（0/0）、辅助技术人工走查、线上部署验收 | 未运行，不编造结果 |

---

## 8. 口径与边界

本文件是设计复核记录（自动化渲染 + 截图走查），不是真人测试或辅助技术验收；结论只对 Linux Chrome 157 headless 与本地 fixture 负责。线上仍为 T-96 候选（T-98/T-98.1 未部署，见 `docs/qa/t-98-1-polish.md` §6），部署后需另行复核线上指纹与页面。
