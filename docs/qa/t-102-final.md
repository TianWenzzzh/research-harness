# T-102 红队终审 · 独立复核报告

> 角色：红队与质量（独立于工程；只读规格、源码与 `release/` 产物，不改产品代码/测试/release/site/design）。  
> 基线：`origin/main` = `2781f3c1f9ca495aaed93e5910fe9756be1eb8f4`（`2781f3c`，`fix(perf): T-101 离线 CLS 归零、懒加载首交互修复与最终三端审计 (#187)`）；已 `git fetch origin` 核对本地 `HEAD` 与 `origin/main` 一致。  
> 环境：Linux 沙箱，Node `v22.23.4`，Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`），日期 2026-12-22。  
> 本次新增文件：`tests/redteam/t102-final.mjs`、`docs/qa/t-102-final.md`；未改 `src/`、`web/`、`site/`、`design/`、`scripts/`、`server/`、`release/`、既有测试。  
> 口径：内部自动化验收 + 真实 Chrome/CDP + 本地 fixture + 只读线上探测；**不是真人测试、不是读屏器人工走查、不是真机/跨浏览器验收、不是部署后公网验收**；真人测试与结构化 5 秒 / 60 秒 / T0–T1 保持 **0/0**；「门禁全绿」不等于「用户可用」。

## 1. 结论摘要

- **审计脚本**：`tests/redteam/t102-final.mjs`（默认写 `private/t102`，支持 `--online` 只读探测线上、`--fail-on-residual` 把遗留 P1 计入退出码、`--sections` 分段复跑）。本轮实跑：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t102-final.mjs --out private/t102 --online` → **EXIT=1**（`failedBlockingCount:7`，全部为同一项新发现 P1 在 7 个视口的检查；P0 失败 **0**；P2 检查失败 **3**；`--fail-on-residual` 未使用）。
- **七条门禁 + 补充检查全部通过**：`harness-ui-selftest` **228/228**、`cloud_ui_smoke` **133/133**、Node **320/320**、`g3_material_check --strict` **25/25**、`t30a --strict --no-network` **20/21（openP0=0 / openP1=0 / openP2=1 已知 `site-link-count-zero`）**、`check`/`privacy` **0 命中**（`filesScanned:323`，含本报告）、`t30b-site-chrome` **3/3 检查（4/4 视口：320×640 / 768×1024 / 1024×768 / 1440×900）**、`perf_budget` **ok:true / problems:[]**。
- **既有红队回归全过**：`t90-crosslink` **100 项 98 通过 / 0 失败 / 2 信息**、`t92-export-replay` **115/115**、`t89-baseline-audit` **60/60**、`t97-final-audit` **exit 0 / 0 失败 / 28 项**、`t101_audit` **20/20**。
- **独立视觉/交互走查（本轮新发现，门禁未覆盖）**：三端 × 四视口（1440×900 / 1024×768 / 768×1024 / 320×640）共 **96 项检查、87 通过 / 9 失败**、**115 张真实截图**。**P0 = 0**；**P1 = 1 项真实可见问题（7 个视口检查失败）**：**命令面板「当前不可用」分组条目文本重叠**（云端 4/4 视口；离线 1024/768/320；离线 1440 不重叠）。根因：`.hp-list` 为 flex column 且 `.hp-item` 未设 `flex-shrink:0`，列表溢出时禁用项被压到 40/44px，而三行内容需 52–86px，导致相邻条目文本相互覆盖；可用命令与核心流程不受影响，但可读性明显受损。**P2 观察 3 项**（离线 320 入口描述列过窄、离线 320 帮助说明列过窄、离线首屏淡入 opacity 口径差异，见 §2/§5）。
- **性能（T-100/T-101 同口径，3 次冷启动中位，1440×900，全新 Chrome 进程 + 禁用缓存）**：离线首屏（布局盒可见口径）**91.1ms**（87.7 / 93.4 / 91.1；T-100 94.9 / T-101 96.4；≤150ms 达标）、云端首屏 **84.3ms**（84.3 / 83.1 / 91.8；T-100 88.0 / T-101 89.0；≤150ms 达标）、云端 CTA 就绪差 **0.0ms**（目标 ≤10ms 达标）、离线 CLS **0.0000**（T-100 0.0243 → T-101 0.0000 → 本轮 0.0000；≤0.001 达标）、云端 CLS **0.0000**。首屏执行 JS gzip：云端 **13,233 B**（基线 57,110，-76.8%）、离线 **1,494 B**（基线 193,166，-99.2%；较 T-100 记录 1,347 B 多 147 B，仍远低于 154,532 上限）。**严格口径差异如实记录**：离线欢迎卡带 `harnessCardIn .22s` 淡入（opacity 0→1）且惰性加载替换时重新触发，面板 `opacity>0` 首次可见中位 **227.8ms**（215.7 / 227.8 / 228.4）、完全显现 **427.9ms**（T-100/T-101 口径不检查 opacity）；归为 P2 观察，不改变 T-100/T-101 口径的达标结论。
- **发布一致性通过**：四份指纹与 `release/`、`docs/qa/g3-landing-deploy.md §31/§4.2`、`site/index.html` 文本、`g3_material_check.mjs`、`deploy_release.mjs` 一致；legacy **699,675 B / `39c4d3fc…13ba`** 逐字节不变；cloud/harness/legacy 构建两次均 `deterministic:true` 且 `matchesRelease:true`。
- **部署就绪：dry-run 通过；实际部署 not-run（阻塞）**：`deploy_release.mjs` dry-run 本地四份指纹校验 `problems:[]`；SSH `root@47.114.38.125:22` → **`ssh: connect to host 47.114.38.125 port 22: Connection timed out`（exit 255，记 `not-run`）**；只读 curl 线上确认仍为 **T-97 部署的 T-96 候选旧指纹**（`/` 42,619 B / `74bedeaa…a67c`；`/harness` 与 `/study-agent.html` 954,598 B / `2958492b…40c2`；`/cloud` 344,573 B / `a7202c77…3f06`；`/api/healthz` 200）。
- **「连续 3 轮无新增 P0/P1」**：**T-98.2、T-99.2、T-99.3、T-99.4、T-100、T-101 连续 6 轮成立**（详见 §8）；**T-102 独立走查新发现 1 项 P1（命令面板禁用项重叠，自 T-99.1 引入、既有自动化只断言存在/计数未查布局重叠），该连续性在 T-102 被打破**——需开修复任务（最小修复：`.hp-list .hp-item{flex-shrink:0}` 或等效）并复验后方可重新宣称连续无新增 P0/P1。
- **遗留 P1**：① 上述命令面板禁用项重叠（代码缺陷，待修复）；② 线上仍 T-96 旧候选、SSH 不可达导致候选未部署（部署阻塞，非代码缺陷）。

## 2. 问题与未解决项（按优先级；先报风险）

> 级别：P0 = 阻断核心任务 / 数据错误 / 安全泄密；P1 = 明确规格偏差、损害信任或可核对性、键盘可达性受损、部署阻塞、明显可见的布局/可读性缺陷；P2 = 一致性 / 触控与打磨 / 文档与测试债。

| ID | 级别 | 问题 | 证据（实际输出 / 文件 / 截图） | 影响 | 建议 | 是否阻断 |
|---|---|---|---|---|---|---|
| **T102-01** | **P1（本轮新发现）** | **命令面板「当前不可用」分组条目文本重叠**（云端 4/4 视口；离线 1024/768/320；离线 1440 不重叠） | 脚本检查 `cloud-palette-layout-*` 5 项重叠（1440 每处 10px；1024/768/320 每处 6px；item 高 40/44px vs `.hp-item-main` 52px）；`offline-palette-layout-*` 1024 5 处 8px、768 6 处 8px、320 7 处（最大 40px；main 最高 86px）。根因 CSS：`web/styles.css` / `src/ui/harness.css` 中 `.hp-list{display:flex;flex-direction:column;gap:2px}` 且 `.hp-item{min-height:40px}` 未设 `flex-shrink:0`，溢出时禁用项被压缩，三行内容（label+hint+reason）溢出覆盖下一项。截图：`private/t102/shots/cloud-1440x900-palette-disabled.png`、`cloud-320x640-palette-disabled.png`、`offline-1024x768-palette-disabled.png`、`offline-320x640-palette-disabled.png`（另 `cloud-1440x900-palette.png` 可见） | 禁用命令标签/hint/不可用原因互相覆盖，可读性明显受损；可用命令与核心流程（运行/闸门/工作台/导出/回放）不受影响；读屏 DOM 文本完整 | 开修复任务（仅 CSS）：给 `.hp-list .hp-item` 加 `flex-shrink:0`（或 `flex:0 0 auto`），必要时 `.hp-list` 保持滚动；修复后复跑 `t102-final` 视觉段、`cloud_ui_smoke`、`harness-ui-selftest`、`t97`/`t101` 并同步 release 指纹/文档 | 是（P1 策略下脚本退出 1；不阻断现有门禁） |
| **RISK-01** | **P1（部署阻塞）** | 线上仍为 T-97 部署的 T-96 候选；T-98～T-101 候选未部署 | SSH：`ssh: connect to host 47.114.38.125 port 22: Connection timed out`（exit 255，`not-run`）；只读 curl：`/` 200 42,619 B `74bedeaa48f24d025a5948a8a4675f1ba3131ef1c0a3862af461818b4a07a67c`；`/harness`、`/study-agent.html` 200 954,598 B `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2`；`/cloud` 200 344,573 B `a7202c777c797c0d820ebb195d79621eebdf1b1b52b74bfe798b04e0f8f93f06`；`/api/healthz` 200 491 B。候选：Harness 937,490 B `8b87a50d…de52`、云端 294,770 B `461e6fde…2405`、落地页 33,961 B `349e7770…6c58` | 公开链接仍为旧 RC，G3/G4 线上验收不能按 T-101 候选记录 | SSH 恢复后由负责人执行 `node scripts/deploy_release.mjs --execute`，按 `docs/qa/g3-landing-deploy.md §4.2` 当前候选值 curl 四端并记录；T102-01 修复后需重建/重新部署 | 部署阻断（非代码/门禁失败；脚本记 `not-run`） |
| RISK-02 | P2 | W3-01 运行/会话历史未实现（隐私与新接口） | `design/t-99-top-harness.md` G-09 / W3-01 / R-04（L148、L170、L210、L225、L424-441、L536）；`server/app.js` 仅有 `POST /api/runs`、`GET /api/runs/:id`、`/events`、`/decisions`、`/export`，无 `GET /api/runs` 列表接口；离线重置即清空 | 无法回看/对比上一轮；与参考产品差距最大 | 必须先写决策卡（新 API、匿名会话数据边界、隐私文案、离线快照内存语义、≤3/≤10 上限）；获批后先写失败测试再实现；未获批不得擅自做 | 否（P2） |
| RISK-03 | P2 | CSS 卫生 aspirational 目标未达成（硬预算/确定性已通过）；gzip 余量需持续清理抵消 | `perf_budget`：web rules 874 / dup **445** / overridden **220** / important **17**；harness rules 919 / dup **467** / overridden **273** / important **19**；`rootBlocks 1/1`、`outlineNone 0/0`、`deadTokens 0/0`；设计 aspirational：dup ≤180、overridden ≤300/≤240、important ≤30/≤40。体积：cloud **294,770 B / gzip9 76,453**（硬上限余量 2,996 B；相对 77,949 目标余 1,496 B）；harness **937,490 B / gzip9 220,044**（硬上限余量 4,889 B）；site 33,961 B / gzip9 10,124（余量 2,076 B）；字节 aspirational（cloud ≤340,000、harness ≤950,000）**已达成** | 不阻断发布；CSS 重复/覆盖仍偏高，cloud 距 77,949 目标余量 <2KB | 后续独立清理任务；新增 CSS/JS 必须等量以上清理抵消并保持余量，不得直接调高 LIMITS | 否（P2） |
| RISK-04 | P2 | 离线首屏淡入导致严格口径可见延迟（口径差异） | `perf-offline-visible-opacity-caveat`：布局盒可见中位 **91.1ms**（T-100/T-101 口径，≤150ms 达标）；严格 `opacity>0` 中位 **227.8ms**（3 次 215.7 / 227.8 / 228.4）、完全显现 **427.9ms**；FCP 120ms。根因 `src/ui/harness.css` `.welcome, .route-card{animation:harnessCardIn .22s ease-out both}`（opacity 0→1），惰性加载替换欢迎卡时动画重新触发 | 首屏 0→约 228ms 期间欢迎卡透明；CLS 0、总时长仍 <0.5s，非阻断 | 可选：移除入口淡入，或仅在非首屏重渲染时禁用/缩短动画；复测时同时报告两种口径 | 否（P2 观察） |
| RISK-05 | P2 | 离线 320 入口卡描述列过窄（T-98.2 复评 P2-a 仍存在） | `offline-entry-320-hint-narrow`：`.we-hint` 宽 **52px / 39px**、高 **178px / 210px**（多行窄条换行）；标题与 CTA 完整、无裁切、无横向溢出；截图 `private/t102/shots/offline-320x640-entry.png` | 320 窄屏观感偏挤，可读 | 可选打磨：≤420 让描述跨列或缩为单行说明 | 否（P2） |
| RISK-06 | P2 | 离线 320 快捷键帮助说明列过窄 | `offline-help-320-desc-narrow`：`.help-desc` 最小宽 **50px**，多行折行（无重叠/无溢出）；截图 `private/t102/shots/offline-320x640-help.png` | 320 帮助弹窗观感偏挤 | 可选：≤420 改为上下两行（键位一行、说明一行） | 否（P2） |
| RISK-07 | P2 | 真人测试 0/0；读屏器人工走查、真机触屏、跨浏览器未做；G1 Gate 未签核 | 本轮仅 Linux Chrome 157 headless 自动化 + 本地 fixture；无 NVDA/VoiceOver/真机/跨浏览器记录 | 不得对外宣称读屏器验收、无障碍合规或真机可用 | 由负责人安排真人/设备走查，或材料中保持边界口径 | 否（P2） |
| RISK-08 | P2 | 落地页 A-16：40–43px 触控目标未统一提升至 44px（≥40 下限已满足） | `design/t-96-a11y-perf.md:102`；本轮 4 视口落地页 `height<40=0`；T-98.2 记录页脚内联链接「隐私」约 24×40（本轮首屏视口外未复测） | 44px 为推荐值，满足 40px 下限 | 可选打磨；如需改需重拍走查 | 否（P2） |
| RISK-09 | P2 | `t30a` 已知 P2：`site-link-count-zero` | `checksPassed "20/21"`、`failedChecks:["site-link-count-zero"]`、`openP0=0/openP1=0/openP2=1`、`pendingOwner:27`、`links:not-run`；`site/index.html` 仅 1 个 `<link rel="icon" href="data:,">`；`t30b externalRequests=0` | 无外部请求，非阻断 | 可移除或维持已知 P2 记录 | 否（P2） |

## 3. 七条门禁与补充检查（本轮实际运行）

| # | 门禁/检查 | 实际命令 | 退出码 | 实际计数 / 结果 |
|---|---|---|---|---|
| 1 | 离线 Harness UI 自检（≥228） | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/harness-ui-selftest.mjs --report private/t102/reports/harness-ui-report.json` | 0 | `ok:true, total:228, passed:228, failed:0, failedChecks:[]` |
| 2 | 云端 UI smoke（≥133） | `CHROME_BIN=/opt/google/chrome/chrome node scripts/cloud_ui_smoke.mjs` | 0 | `ok:true, suite:"cloud-p1-ui", total:133, passed:133, failed:0` |
| 3 | Node 单测 + 红队（≥320） | `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`（脚本内显式文件列表等价） | 0 | `tests 320 / pass 320 / fail 0 / skipped 0` |
| 4 | G3 材料静态检查 | `node scripts/g3_material_check.mjs --strict` | 0 | `ok:true, total:25, passed:25, failed:0` |
| 5 | 红队 G3/G4 材料 | `node tests/redteam/t30a-materials.mjs --strict --no-network --report private/t102/reports/t30a.json` | 0 | `checksPassed "20/21"`, `failedChecks ["site-link-count-zero"]`, `gating {openP0:0, openP1:0, openP2:1}`, `pendingOwner 27`, `links.status "not-run"` |
| 6 | 仓库检查 + 隐私扫描 | `node scripts/check.mjs`；`node scripts/privacy_scan.mjs` | 0 / 0 | `filesScanned:323, privacyFindings:0, findings:[], problems:[], dataSource.ok:true (filesVerified:3)`（含本报告；最终复跑一致，见 §10） |
| 7 | 落地页 Chrome 复核 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t30b-site-chrome.mjs --report private/t102/reports/t30b.json` | 0 | `ok:true`，检查 **3/3**（`site-chrome-4-viewports`、`site-chrome-csp`、`site-visual-v3`），视口 **4/4**（320×640 / 768×1024 / 1024×768 / 1440×900）全部 `ok:true`，`overflow.doc/body=0`、`externalRequests=0` |
| 补充 | 性能/体积硬预算与构建确定性 | `node scripts/perf_budget.mjs --json private/t102/reports/perf_budget.json` | 0 | `ok:true, problems:[]`；cloud 294,770 B / gzip9 76,453、harness 937,490 / 220,044、legacy 699,675 / 162,244、site 33,961 / 10,124；cloud/harness/legacy 均 `deterministic:true` 且 `matchesRelease:true`；`landingFocusSolid:true` |

说明：`t30a` 在 stdout 汇总 JSON 中提供 `checksPassed:"20/21"`；报告文件 `private/t102/reports/t30a.json` 含 21 项明细（20 通过 / 1 已知 P2 失败）。`check`/`privacy` 的最终复跑命令与输出见 §10。

## 4. 既有红队回归（本轮实际运行）

| 回归 | 命令 | 退出码 | 结果 | 说明 |
|---|---|---|---|---|
| T-90 交叉定位 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t90-crosslink.mjs --report private/t102/reports/t90.json` | 0 | 100 项：**98 通过 / 0 失败 / 2 信息**（`p0Failed:0, p1Failed:0, p2Failed:0`） | 无 P0/P1/P2 回退 |
| T-92 导出与回放 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t92-export-replay.mjs --report private/t102/reports/t92.json` | 0 | **115/115**（`failedBySeverity {P0:0,P1:0,P2:0}`） | 无 P0/P1/P2 回退 |
| T-89 基线审计 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t89-baseline-audit.mjs --out-dir private/t102/t89` | 0 | **60/60**（`ok:true, total:60, passed:60, failed:0`） | T-98.1 后已同步，可直接作为回归 |
| T-97 发布终审 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t97-final-audit.mjs --out private/t102/t97-run` | 0 | **28 项，0 阻断失败、0 P2 失败**（`summary.ok:true, exitCode:0, failedBlockingCount:0, p2FailedCount:0`）；其内部门禁：selftest 228/228、cloud 133/133、Node 320/320、g3 25/25、t30a 20/21、t30b 3/3、perf ok | 与 T-102 门禁一致 |
| T-101 懒加载/交互审计 | `CHROME_BIN=/opt/google/chrome/chrome node scripts/t101_audit.mjs` | 0 | **20/20**（`ok:true, total:20, passed:20, failed:0`） | 首交互/四页签/导出预览/回放时间线/链路返回栈无回退 |

## 5. 独立视觉/交互走查（真实 Chrome/CDP + 本地 fixture，115 张截图）

- **范围**：云端（本地 `createCloudApp` fixture，`CLOUD_STEP_DELAY_MS=120` 仅让「运行中」状态稳定可截）、离线（`file://release/study-agent-harness.html`）、落地页（`file://site/index.html`）× 视口 `1440×900 / 1024×768 / 768×1024 / 320×640`。
- **覆盖状态**：入口；命令面板（Ctrl+K）；快捷键帮助（?）；运行中；等待人工（含 320/768 闸门「去处理」跳转+聚焦）；工作台四页签（产物 / 证据与主张 / 审稿闸门 / 运行轨迹，含方向键切换）；导出只读预览（≥100 字符、≥3 个 SHA-256）；回放真实时间线（`data-replay-seq`）与 `[` / `]` 定位播报；交叉链路返回；完成态。
- **结果**：视觉/交互检查 **96 项：87 通过 / 9 失败**（7 项 P1 为同一问题 T102-01 的 7 个视口检查；2 项 P2 为 RISK-05/RISK-06）；**P0 = 0**；**P1 = 1 个问题（T102-01，7 个视口检查失败）**。
- **三端通用核对（全部通过）**：四视口横向溢出 `doc/body <= 1`（实测 0）；v3 计算样式（渐变 0、非 none 阴影 0、圆角 >10 容器 0、`<12px` 文本 0、字重 ≥700 文本 0、emoji 0）；关键按钮/标签无裁切；触控高度 `<40` = 0（≤1024）；控制台错误/页面异常 0；外部请求 0；`localStorage/sessionStorage` 长度 0；懒加载 `loads=1`。
- **离线/云端流程核对（全部通过）**：工作台四页签顺序与标签均为 `产物,证据与主张,审稿闸门,运行轨迹`、内容非空、方向键 ←/→ 可切换；导出预览有内容与 3 个完整 SHA-256；回放时间线条目序号为整数且非空，`]`/`[` 焦点与播报（`第 1/2/3/2 个回放目标`）一致；离线/云端交叉链路「来自… / 返回」与焦点恢复一致；等待人工闸门跳转后首个决定按钮进入视口并聚焦（离线 320/768 通过 `.gfb-btn`；云端 320 通过 `#btnGateJump`）；入口 CTA 可见可点（云端 Key 已配置、配额可见）。
- **截图证据（本地，不入 Git）**：`private/t102/shots/` 共 **115 张**真实 PNG（`Page.captureScreenshot`，未修图）。关键文件：
  - 落地页：`landing-{1440x900,1024x768,768x1024,320x640}-entry.png`
  - 离线：`offline-{vp}-entry.png`、`offline-{vp}-palette.png`、`offline-{vp}-palette-disabled.png`、`offline-{vp}-help.png`、`offline-{vp}-running.png`、`offline-{vp}-waiting-human.png`、`offline-{768x1024,320x640}-waiting-human-jump.png`、`offline-{vp}-wb-{artifacts,evidence,gate,trace}.png`、`offline-{vp}-export-preview.png`、`offline-{vp}-replay.png`、`offline-{vp}-replay-target.png`、`offline-{vp}-done.png`
  - 云端：`cloud-{vp}-entry.png`、`cloud-{vp}-palette.png`、`cloud-{vp}-palette-disabled.png`、`cloud-{vp}-help.png`、`cloud-{vp}-running.png`、`cloud-{vp}-waiting-human.png`、`cloud-320x640-waiting-human-jump.png`、`cloud-{vp}-wb-{artifacts,evidence,gate,trace}.png`、`cloud-{vp}-export-preview.png`、`cloud-{vp}-replay.png`、`cloud-{vp}-replay-target.png`、`cloud-{vp}-done.png`
- **T102-01 逐视口证据**：

| 端/视口 | 重叠条目数（最大重叠） | 被压缩条目数 | item 高 / 内容高 | 截图 |
|---|---|---|---|---|
| 云端 1440×900 | 5（10px） | 6 | 40 / 52px | `cloud-1440x900-palette-disabled.png`、`cloud-1440x900-palette.png` |
| 云端 1024×768 | 5（6px） | 6 | 44 / 52px | `cloud-1024x768-palette-disabled.png` |
| 云端 768×1024 | 5（6px） | 6 | 44 / 52px | `cloud-768x1024-palette-disabled.png` |
| 云端 320×640 | 5（6px） | 6 | 44 / 52px | `cloud-320x640-palette-disabled.png` |
| 离线 1440×900 | 0 | 0 | 68 / 54px | `offline-1440x900-palette-disabled.png` |
| 离线 1024×768 | 5（8px） | 6 | 44 / 54px | `offline-1024x768-palette-disabled.png` |
| 离线 768×1024 | 6（8px） | 7 | 44 / 54px | `offline-768x1024-palette-disabled.png` |
| 离线 320×640 | 7（最大 40px） | 8 | 44 / 86px | `offline-320x640-palette-disabled.png` |

## 6. 性能（冷启动 3 次中位，1440×900，全新 Chrome 进程 + 全新 profile + 禁用缓存；与 T-100/T-101 对比）

| 指标 | T-100 | T-101 | **T-102 本轮** | 目标 | 结论 |
|---|---:|---:|---:|---|---|
| 离线首屏可见（T-100/T-101 口径：布局盒可见） | 94.9ms | 96.4ms | **91.1ms**（87.7 / 93.4 / 91.1） | ≤150ms | 达标（较 T-101 -5.3ms，属测量波动） |
| 离线首屏严格口径（`opacity>0`） | — | — | **227.8ms**（215.7 / 227.8 / 228.4）；完全显现 427.9ms | — | P2 口径差异（RISK-04） |
| 云端首屏可见 | 88.0ms | 89.0ms | **84.3ms**（84.3 / 83.1 / 91.8） | ≤150ms | 达标（较 T-101 -4.7ms） |
| 云端 CTA 就绪 − 首屏 | 0.0ms | 0.0ms | **0.0ms**（3 次均同刻） | ≤10ms | 达标 |
| 离线 CLS（3 次中位） | 0.0243 | 0.0000 | **0.0000**（0/0/0） | ≤0.001 | 达标（T-101 修复保持） |
| 云端 CLS（3 次中位） | 0.0000 | 0.0000 | **0.0000**（0/0/0） | ≤0.001 | 达标 |
| 首屏执行 JS gzip（云端） | 13,233 B | — | **13,233 B**（同步脚本 2 段；惰性块 1 个；基线 57,110，-76.8%） | ≤45,688（降 20%+） | 达标 |
| 首屏执行 JS gzip（离线） | 1,347 B | — | **1,494 B**（同步脚本 1 段；惰性块 2 个；基线 193,166，-99.2%） | ≤154,532（降 20%+） | 达标（较 T-100 记录 +147 B） |
| 离线 FCP / DCL / load | — | — | 120 / 52.5 / 90.8ms | — | 参考 |
| 云端 FCP / DCL / load | — | — | 112 / 37.8 / 75.1ms | — | 参考 |
| 运行期 console error / exception / 外部请求 | 0 / 0 / 0 | 0 / 0 / 0 | **0 / 0 / 0**（6 次冷启动） | 0 | 达标 |

**体积与 CSS 余量（`perf_budget` + 本轮复算）**：

| 产物 | 字节 | gzip9 | 硬上限 / 余量 | 目标/aspirational | 说明 |
|---|---:|---:|---|---|---|
| `release/study-agent-cloud.html` | **294,770**（T-101 294,770） | **76,453**（T-101 76,453） | 348,170 / gzip 79,449 → 余量 **2,996 B** | 77,949 目标余量 **1,496 B**；字节 aspirational ≤340,000 已达成（余 45,230 B） | 硬预算通过；相对 77,949 目标余量 <2KB |
| `release/study-agent-harness.html` | **937,490**（T-101 937,490） | **220,044**（T-101 220,044） | 962,086 / gzip 224,933 → 余量 **4,889 B** | 字节 aspirational ≤950,000 已达成（余 12,510 B） | 硬预算通过 |
| `site/index.html` | **33,961** | **10,124** | 43,600 / 12,200 → 余量 **2,076 B** | — | 通过 |
| `release/study-agent.html`（legacy） | **699,675** | 162,244 | 699,675（逐字节锁定） | 逐字节不变 | SHA `39c4d3fc…13ba` |

**CSS 卫生（本脚本口径，`perf_budget` 硬上限未上调）**：`web/styles.css` rules 874 / duplicateSelectors **445**（上限 480）/ overriddenDeclarations **220**（上限 270）/ important **17**（上限 30）/ rootBlocks 1 / outlineNone 0 / deadTokens 0；`src/ui/harness.css` rules 919 / **467**（上限 515）/ **273**（上限 350）/ **19**（上限 40）/ rootBlocks 1 / outlineNone 0 / deadTokens 0。设计 aspirational（dup ≤180、overridden ≤300/≤240）未达成，记为 RISK-03（P2）。

## 7. 发布一致性与构建确定性

### 7.1 四份指纹（逐字节实测）

| 产物 | 字节 | SHA-256 | 短指纹 | 核对 |
|---|---:|---|---|---|
| `release/study-agent.html`（legacy） | **699,675** | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | `39c4d3fc…13ba` | 逐字节不变；与文档/`g3_material_check`/`deploy_release` 一致 |
| `release/study-agent-harness.html` | **937,490** | `8b87a50ded5002cb0ab5d99a83d5ee1777609c3076ad22b9bcc81a74bab1de52` | `8b87a50d…de52` | 与文档 §31/§4.2、`site/index.html` 文案、`deploy_release`、构建重建一致 |
| `release/study-agent-cloud.html` | **294,770** | `461e6fde1faa78f3de1525fd0cda414ee339db7b5e6a799fd7f261f6925a2405` | `461e6fde…2405` | 与文档、`site/index.html`、`g3_material_check`、`deploy_release`、构建重建一致 |
| `site/index.html` | **33,961** | `349e7770b19295b8903f009871d95cb8b3e501aa7f2570b134652a447a5e6c58` | `349e7770…6c58` | 与文档、`g3_material_check`、`deploy_release` 一致 |

- **一致性核对明细**：
  - `docs/qa/g3-landing-deploy.md`：§31 与 §4.2 均含四份完整 SHA 与字节数（937,490 / 294,770 / 699,675 / 33,961）。
  - `site/index.html`：含 Harness `937,490` + `8b87a50d…de52`、云端 `294,770` + `461e6fde…2405`、legacy `699,675` + `39c4d3fc…13ba`；落地页无法内嵌自身 sha256，自身指纹由 `g3_material_check` 与 `deploy_release` 锁定。
  - `scripts/g3_material_check.mjs`：`EXPECTED` 锁定 offline `699675/39c4d3fc…`、cloud `294770/461e6fde…`、site `33961/349e7770…`；`RAW_FACTS` 含 `离线 937,490 B`、`云端 294,770 B`；harness 完整 SHA 不在该脚本 `EXPECTED`（历史口径，以 `deploy_release`/文档/落地页短指纹交叉校验）。
  - `scripts/deploy_release.mjs`：`EXPECTED` 四份（site/harness/cloud/legacy）字节与完整 SHA 全部与实测一致。
- **构建两次一致**：`perf_budget.mjs` 对 `build_cloud.mjs` / `build_harness.mjs` / `build.mjs` 各构建两次到临时目录（不写 `release/`）：cloud/harness/legacy 全部 `deterministic:true` 且 `matchesRelease:true`；legacy SHA 保持 `39c4d3fc…13ba`。

## 8. 「连续 3 轮无新增 P0/P1」证据汇总

| 轮次 | 独立审计/门禁结论 | P0/P1 | 证据 |
|---|---|---|---|
| T-98.2（T-98.1 快速复评） | 设计复核：上一轮 2 个 P0 与 3 个 P1 均关闭；仅余 3 项 P2 + 2 项既定延后 | **0 / 0** | `design/t-98-recheck.md`（L45「剩余问题（仅 P2；P0 = 0，P1 = 0）」；仓库无名为 `t-98.2` 的独立 QA 文件，按内容对应此复评） |
| T-99.2 | selftest 223/223、cloud 125/125、Node 306/306、t30b 3/3、t90 98/0/2、t92 115/115、t89 60/60、t97 ok | **0 / 0** | `docs/qa/g3-landing-deploy.md` §27（L437-454） |
| T-99.3 | selftest 225/225、cloud 128/128、Node 310/310、t90/t92/t89/t97 全过 | **0 / 0** | `docs/qa/g3-landing-deploy.md` §28（L456-475） |
| T-99.4 | selftest 226/226、cloud 131/131、Node 314/314、t90/t92/t89/t97 全过 | **0 / 0** | `docs/qa/g3-landing-deploy.md` §29（L477-498） |
| T-100 | selftest 227/227、cloud 132/132、Node 317/317、t30b 4/4、perf ok | **0 / 0** | `docs/qa/g3-landing-deploy.md` §30（L500-518） |
| T-101 | selftest 228/228、cloud 133/133、Node 320/320、t101_audit 20/20、t90/t92/t89/t97 全过 | **0 / 0** | `docs/qa/g3-landing-deploy.md` §31（L520-536）；本轮复跑一致 |
| **T-102（本轮）** | 七条门禁 + 补充检查 + 既有红队回归全部通过（§3/§4）；独立视觉/交互走查 96 项：P0=0，**新发现 P1=1 个问题（T102-01，7 个视口检查失败）** + P2 观察 3 项 | **新发现 P1（命令面板禁用项重叠）** | 本报告 §2/§5；`private/t102/t102-final-report.json`；截图 `private/t102/shots/*-palette-disabled.png` |

**结论**：自 T-89/T-92 的 P1 关闭后，**T-98.2、T-99.2、T-99.3、T-99.4、T-100、T-101 连续 6 轮无新增 P0/P1 成立**；**T-102 独立走查新发现 1 项 P1（T102-01），「连续无新增」在 T-102 被打破**。T102-01 是真实可见的布局缺陷（自 T-99.1 增加禁用原因行起存在），既有自动化只断言命令数量/禁用原因存在，未检查条目高度与文本重叠，因此未被前几轮门禁捕获。需开最小修复任务并复验后，方可重新宣称连续无新增 P0/P1。

## 9. 遗留风险分级（P0/P1/P2）

- **P0（0）**：无。
- **P1（2）**：
  1. **T102-01** 命令面板「当前不可用」分组条目文本重叠（云端 4/4 视口；离线 1024/768/320）；根因 `.hp-list` flex column + `.hp-item` 缺 `flex-shrink:0`；修复后需复跑视觉/门禁并重建 release 指纹。
  2. **RISK-01** 线上仍 T-96 旧候选、候选 T-101（及修复后新候选）未部署；SSH 22 端口超时 `not-run`，属部署阻塞（非代码缺陷）。
- **P2（8）**：
  1. **RISK-02** W3-01 运行/会话历史未实现：新 API `GET /api/runs`、匿名会话隐私边界、离线快照内存语义 → 必须先决策卡 + 失败测试 + 红队，未获批不得实现。
  2. **RISK-03** CSS 卫生 aspirational 未达成（web 445/220/17、harness 467/273/19 vs dup≤180 等）；硬预算通过；字节 aspirational 已达成；cloud gzip9 硬上限余量 2,996 B / 77,949 目标余量 1,496 B，后续新增需先清理抵消。
  3. **RISK-04** 离线首屏淡入 opacity 口径差异（布局盒 98.8ms 达标；`opacity>0` 240.5ms；完全显现 440.3ms）。
  4. **RISK-05** 离线 320 入口描述列过窄（52/39px 宽，178/210px 高）——T-98.2 P2-a 仍存在。
  5. **RISK-06** 离线 320 快捷键帮助说明列过窄（最小宽 50px）。
  6. **RISK-07** 真人测试 0/0；读屏器人工走查、真机触屏、跨浏览器未做；G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 保持 0/0。
  7. **RISK-08** 落地页 A-16 44px 推荐触控未统一（≥40 已满足）。
  8. **RISK-09** `t30a` 已知 P2 `site-link-count-zero`（单 `data:,` favicon，无外部请求）。
  9. 以上 P2 均为非阻断，不改变本轮门禁/发布一致性结论。

## 10. 安全 / 隐私 / 边界与交付复验

- **改动范围**：仅新增 `tests/redteam/t102-final.mjs` 与 `docs/qa/t-102-final.md`；未改 `src/`、`web/`、`site/`、`design/`、`scripts/`、`server/`、`release/` 与既有测试。
- **最终隐私/仓库检查（含本报告后复跑）**：`node scripts/check.mjs` → `ok:true, filesScanned:323, privacyFindings:0, dataSource.ok:true (filesVerified:3), problems:[]`；`node scripts/privacy_scan.mjs` → `ok:true, filesScanned:323, findings:[]`。
- **边界**：未做真人测试（0/0）、读屏器人工走查、真机触屏、跨浏览器、真实外网/模型、部署后公网验收；G1 Gate 未签核；自动化通过不等于用户可用；本报告不构成对外口径或发布批准。
- **脚本用法与退出码**：
  ```bash
  CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t102-final.mjs --out private/t102 --online
  # 退出码：存在 P0/P1 检查 ok:false 退出 1；--fail-on-residual 时遗留 P1 也退出 1；not-run/info 不计失败。
  ```
  本轮因 T102-01（P1，7 个视口检查）退出 **1**；若只统计门禁与既有回归则全部通过。
- **证据（本地，不入 Git）**：
  - 完整报告：`private/t102/t102-final-report.json`
  - 分段报告：`private/t102/reports/harness-ui-report.json`、`t30a.json`、`t30b.json`、`perf_budget.json`、`t90.json`、`t92.json`、`visual-report.json`、`performance.json`
  - 回归报告：`private/t102/t89/audit-report.json`、`private/t102/t97-run/t97-final-audit-report.json`、`private/t-101/audit-report.json`
  - 截图：`private/t102/shots/`（115 张）
  - 控制台日志：`private/t102-final-run.out`
- **共享目录导出**：无 GitHub 推送凭据，未 push / 建 PR；改动以本地分支提交 + patch/bundle 导出到 `/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-102/`，含 `t-102-final.patch`、`t-102-final.bundle`、`t-102-final.md`、`t102-final.mjs`、`t102-final-report.json`、`sha256sums.txt`（哈希见交接回复）。
