# T-97 红队发布终审 · 独立审计报告

> 角色：红队与质量（独立于工程；只读规格、源码与 `release/` 产物，不改产品代码/测试/release/site/design）。  
> 基线：`origin/main` = `9457c569d81d24a2d973ea668aa42accb3751365`（`9457c56`，`feat(ui): T-96 无障碍与性能收尾… (#170)`）；已 `git fetch origin main` 核对本地 `HEAD` 与 `origin/main` 一致。  
> 环境：Linux 沙箱，Node `v22.23.4`，Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`），日期 2026-12-21。  
> 本次新增文件：`tests/redteam/t97-final-audit.mjs`、`docs/qa/t-97-final-audit.md`；未改 `src/`、`web/`、`site/`、`design/`、`scripts/`、`server/`、`release/`、既有测试。  
> 口径：内部自动化验收 + 真实 Chrome/CDP + 本地 fixture；**不是真人测试、不是读屏器人工走查、不是真机/跨浏览器验收、不是部署后公网验收**；G1 Gate 未签核，结构化 5 秒 / 60 秒 / T0–T1 保持 **0/0**；「门禁全绿」不等于「用户可用」。

## 1. 结论摘要

- **审计脚本**：`tests/redteam/t97-final-audit.mjs`（默认写 `private/t97`，可加 `--online` 只读观测线上）。本轮实跑命令：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t97-final-audit.mjs --out private/t97 --online` → **EXIT=0**（`ok:true`；28 项检查，P0/P1 失败 **0**，P2 检查失败 **3**：`regression-t89-script-stale`、`doc-t96-hygiene-claims-match-perf`、`deploy-doc-stale-section4-expectations`；info/not-run 5；遗留清单 P1×1、P2×7；`--fail-on-residual` 可把遗留 P1 计入退出码，本口径下未使用）。
- **七条门禁全部通过**：`harness-ui-selftest` **205/205**、`cloud_ui_smoke` **110/110**、Node **302/302**、`g3_material_check --strict` **25/25**、`t30a --strict --no-network` **openP0=0 / openP1=0 / openP2=1**（既有 `site-link-count-zero`）、`check`/`privacy` **0 命中**（最终含两新文件 `filesScanned:304`）、`t30b` **2/2**；补充 `perf_budget` **ok:true / problems:0**。
- **既有红队回归无产品回退**：`t90-crosslink` 100 项（98 通过 / 0 失败 / 2 信息）；`t92-export-replay` **115/115**（P0/P1/P2 全 0）；`t89-baseline-audit` 因脚本自身硬编码 T-88/T-91 时代文案与指纹（未同步 T-93/T-95/T-96）而失败，**不是产品回退**——调整副本（仅本地 `private/t97/tmp`，不入库）复跑 60 项 59 通过 / 1 失败，唯一失败项系旧检查未识别关闭侧栏 `inert`（键盘 Tab 实测不进入），记录为 P2 测试债。
- **发布一致性通过**：四份指纹与 `release/`、`site/index.html`、`g3_material_check` 锁定值、`docs/qa/g3-landing-deploy.md` T-96 记录一致；legacy **699,675 B / `39c4d3fc…13ba`** 逐字节不变；`perf_budget` 三次构建各跑两次，cloud/harness/legacy 全部 `deterministic:true` 且 `matchesRelease:true`。
- **部署就绪（文档）通过；实际部署 not-run**：`docs/qa/g3-landing-deploy.md` 含目标路径、备份/回滚、curl 验收脚本与最新指纹；SSH 22 端口连接超时（`not-run`，未编造）；可选 `--online` 只读实测确认**线上仍为 T-88**（旧落地页/Harness/云端指纹），列为遗留 **P1（部署阻塞，非代码缺陷）**。
- **连续 3 轮无新增 P0/P1**：以 T-93、T-95、T-96 为连续三轮（T-94 纯落地页亦无新增），本轮 T-97 复核延续；T-89（P1×2）与 T-92（P1×3）的 P1 均已修复并复验，详见 §6。本轮未见新的产品 P0/P1；新增发现均为 **P2 文档/测试债**（t89 脚本过期、部署文档 §4.2 历史期望、T-96 记录 CSS 卫生计数与实测不一致）。
- **遗留 P1**：线上仍 T-88，候选未部署（SSH 阻塞，负责人执行）；`--fail-on-residual` 下会因该遗留 P1 退出 1，本轮默认按「P0/P1 检查失败才退出 1」策略为 EXIT=0。

## 2. 问题与未解决项（按优先级；先报风险）

> 级别：P0 = 阻断核心任务 / 数据错误 / 安全泄密；P1 = 明确规格偏差、损害信任或可核对性、键盘可达性受损、部署阻塞；P2 = 一致性 / 触控与打磨 / 文档与测试债。

| ID | 级别 | 问题 | 证据（实际输出 / 文件:行） | 影响 | 建议 | 是否阻断 |
|---|---|---|---|---|---|---|
| RISK-01 | **P1** | 线上仍为 T-88，T-96 候选未部署 | `deploy-ssh` not-run：`ssh: connect to host 47.114.38.125 port 22: Connection timed out`（exit 255）。`--online` 只读实测：`/` **35,924 B / `d9261120…cf89`**（候选 42,619 / `74bedeaa…a67c`）；`/harness` 与 `/study-agent.html` **816,295 B / `48b9153d…5baf`**（候选 954,598 / `2958492b…40c2`）；`/cloud` **226,246 B / `831d7931…76a2`**（候选 344,573 / `a7202c77…3f06`）；`/api/healthz` 200 | 公开链接仍为旧 RC，G3/G4 线上验收不能按 T-96 候选记录 | 有 SSH 凭据后由负责人按 `docs/qa/g3-landing-deploy.md` 备份→上传→重启云端→curl 复核四入口（§3/§4.2 期望值按文档 T-96 节当前指纹，勿照抄 §4.2 历史值） | 部署阻断（非代码/门禁失败；审计脚本记 not-run） |
| RISK-02 | P2 | CSS 卫生与体积 aspirational 目标未达成（硬预算已通过） | `perf_budget`: cloud **344,573 B**（aspirational ≤340,000）、harness **954,598 B**（aspirational ≤950,000）、site 42,619 B；硬预算 cloud ≤348,170 / harness ≤962,086 通过；hygiene：web dup **466** / overridden **759** / important **23**，harness dup **492** / overridden **675** / important **26**；设计稿 AC-39 aspirational：dup ≤180、overridden ≤300/≤240 | 不阻断发布；包体与 CSS 重复仍偏高 | 后续独立清理任务跟进；不得以新增功能抵消体积收益 | 否（P2） |
| RISK-03 | P2 | 落地页 A-16：40–43px 触控目标未统一提升至 44px | `design/t-96-a11y-perf.md:102`；`docs/qa/g3-landing-deploy.md` T-96 节：lt40=0、lt44 仍 10/9/6（1440/1024/768/320 记录） | 44px 为推荐值，满足 40px 下限 | 可选打磨；如需改需重拍走查 | 否（P2） |
| RISK-04 | P2 | 真实读屏器人工走查、真机触屏、跨浏览器未做 | 本轮仅 Linux Chrome 157 headless 自动化（selftest 205/205、cloud 110/110、t30b 2/2）；无 NVDA/VoiceOver/真机记录 | 不得对外宣称读屏器验收/无障碍合规/真机可用 | 由负责人安排真人/设备走查，或在材料中保持边界口径 | 否（P2） |
| RISK-05 | P2 | `tests/redteam/t89-baseline-audit.mjs` 过期，不能直接作为回归 | 脚本仍断言 `等你拍板`（L349）、`阻断项待处理`（L560）、Harness 816,295 / 云端 226,246 / 落地页 35,924 旧指纹（L180-183）、未点击 `#btnExportConfirmOk`；直接运行退出 1：`Error: waitFor timeout: cloud gate waiting`（L560）。本地调整副本（`private/t97/tmp/t89-adjusted.mjs`，未入库）复跑：报告 `ok:false, total:60, passed:59, failed:1`，唯一失败 `cloud-sidebar-drawer-closed-not-focusable`（`count:2`，`btnSideClose`/`btnNewRun`）——旧检查只数 `tabindex`，未识别关闭侧栏的 `inert`（`web/app.js` `syncDrawerAccessibility` → `setDrawerInert(sb, mobile && !sidebarOpen)`），非产品回退 | 旧基线脚本产生假阴性；不影响 t90/t92/selftest 覆盖 | 后续红队维护任务同步 t89 文案/指纹/导出确认，并让关闭抽屉断言识别 `inert` 或实际 Tab 聚焦 | 否（P2） |
| RISK-06 | P2 | 部署文档 §4.2 curl 验收注释仍为 T-30B 历史期望 | `docs/qa/g3-landing-deploy.md:124` 期望 `/study-agent.html` `699675`；`:129` 期望 `/cloud` `152313`；当前候选 Harness **954,598 B / `2958492b…40c2`**、云端 **344,573 B / `a7202c77…3f06`**（文档 T-96 节已列正确值，§4.2 未标注历史） | 负责人照抄 §4.2 会误判部署失败或误回滚 | 部署前将 §4.2 标注为历史并写明以 T-96 节为准，或同步更新期望值 | 否（P2，部署前建议处理） |
| RISK-07 | P2 | `t30a` 已知 P2：`site-link-count-zero` | `checksPassed 20/21`、`failedChecks:["site-link-count-zero"]`、`openP0=0/openP1=0/openP2=1`、`pendingOwner=27`、`links:not-run`；`site/index.html` 仅 1 个 `<link rel="icon" href="data:,">` | 无外部请求（t30b `externalRequests=0`），非阻断 | 可移除或维持已知 P2 记录 | 否（P2） |
| RISK-08 | P2 | T-96 记录中「本脚本口径」CSS 卫生计数与当前 `perf_budget.mjs` 实测不一致 | `docs/qa/g3-landing-deploy.md` T-96 节写 web dup **271** / overridden **538** / important 23、harness dup **288** / overridden 398 / important 26；本轮 `perf_budget` 实测 web **466/759/23**、harness **492/675/26**（均未超硬上限 `perf_budget` ok）；同节 site gzip9 记 11,879，实测 **11,884**（差 5 B，可能 zlib 版本差异） | T-96 文档数字与实测不符，降低记录可信度；不影响门禁 | 建议后续在 QA 记录中更正或注明口径/环境差异；恒硬预算与指纹不受影响 | 否（P2） |

> 说明：T-89 审计登记 P0=0/P1=2/P2=3（`docs/qa/t-89-baseline-audit.md`）与 T-92 审计登记 P0=0/P1=3/P2=3（`docs/qa/t-92-export-replay-audit.md`）均为历史轮次且已修复；本轮未发现新的产品 P0/P1。上表 RISK-02~08 由脚本检查或遗留清单给出（其中 `regression-t89-script-stale`、`deploy-doc-stale-section4-expectations`、`doc-t96-hygiene-claims-match-perf` 为检查项 `ok:false` 的 3 个 P2；`gate-t30a-known-p2-site-link-count-zero` 检查 `ok:true` 表示仅剩该已知 P2，遗留清单仍列为 RISK-07）。

## 3. 七条门禁复跑（本轮实际运行）

| # | 门禁 | 实际命令 | 退出码 | 实际计数 / 结果 |
|---|---|---|---|---|
| 1 | 离线 Harness UI 自检 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/harness-ui-selftest.mjs --report private/t97/reports/harness-ui-report.json` | 0 | `ok:true, total:205, passed:205, failed:0, failedChecks:[]` |
| 2 | 云端 UI smoke | `CHROME_BIN=/opt/google/chrome/chrome node scripts/cloud_ui_smoke.mjs` | 0 | `ok:true, suite:"cloud-p1-ui", total:110, passed:110, failed:0`（220 子断言） |
| 3 | Node 单测 + 红队 | `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`（脚本内以显式文件列表执行，等价） | 0 | `tests 302 / pass 302 / fail 0 / skipped 0`（约 39.7s） |
| 4 | G3 材料静态检查 | `node scripts/g3_material_check.mjs --strict` | 0 | `ok:true, total:25, passed:25, failed:0` |
| 5 | 红队 G3/G4 材料 | `node tests/redteam/t30a-materials.mjs --strict --no-network --report private/t97/reports/t30a.json` | 0 | `checksPassed "20/21"`, `failedChecks ["site-link-count-zero"]`, `gating {openP0:0, openP1:0, openP2:1}`, `pendingOwner 27`, `links.status "not-run"` |
| 6 | 仓库检查 + 隐私扫描 | `node scripts/check.mjs`；`node scripts/privacy_scan.mjs` | 0 / 0 | 最终复跑（含两新文件）`filesScanned:304, privacyFindings:0, findings:[], dataSource.ok:true (filesVerified:3)` |
| 7 | 落地页 Chrome 复核 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t30b-site-chrome.mjs --report private/t97/reports/t30b.json` | 0 | `ok:true`，检查 **2/2**（`site-chrome-3-viewports`、`site-chrome-csp`）；320/768/1440 `overflow.doc/body=0`、`img/script/iframe=0`、`externalRequests=0`、`cta` 双入口可见 |
| 补充 | 性能/体积硬预算与构建确定性 | `node scripts/perf_budget.mjs --json private/t97/reports/perf_budget.json` | 0 | `ok:true, problems:[]`；cloud 344,573 B（gzip9 79,217）、harness 954,598 B（219,160）、legacy 699,675 B（162,244）、site 42,619 B（gzip9 11,884）；三者 `deterministic:true` 且 `matchesRelease:true`；`landingFocusSolid:true` |

补充：`scripts/check.mjs` 在加入 `docs/qa/t-97-final-audit.md` 后单独复跑结果：`{"ok":true,"filesScanned":304,"privacyFindings":0,"dataSource":{"ok":true,"filesVerified":3},"problems":[]}`；`privacy_scan`：`{"ok":true,"filesScanned":304,"findings":[]}`。`t97-final-audit.mjs` 内也运行上述全部门禁并解析计数，完整 JSON 见 `private/t97/t97-final-audit-report.json`（本地证据，不入 Git）。

## 4. 既有红队回归

| 回归 | 命令 | 退出码 | 结果 | 说明 |
|---|---|---|---|---|
| T-90 交叉定位 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t90-crosslink.mjs --report private/t97/reports/t90.json` | 0 | 100 项：**98 通过 / 0 失败 / 2 信息**（`p0Failed:0, p1Failed:0, p2Failed:0`）；信息项 `cloud-mobile-320-c02-known`、`cloud-desktop-1024-c01-known` | 无 P0/P1/P2 回退 |
| T-92 导出与回放 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t92-export-replay.mjs --report private/t97/reports/t92.json` | 0 | **115/115**（P0 20/20、P1 75/75、P2 20/20；`failedBySeverity {P0:0,P1:0,P2:0}`） | 无 P0/P1/P2 回退 |
| T-89 基线审计（原脚本） | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t89-baseline-audit.mjs --out-dir private/t97/t89` | 1 | 超时失败：`waitFor timeout: cloud gate waiting`（脚本 L560 断言旧文案「阻断项待处理」；另有旧指纹/旧「等你拍板」） | 过期脚本导致，非产品回退（RISK-05） |
| T-89 基线审计（本地调整副本） | `node private/t97/tmp/t89-adjusted.mjs --out-dir private/t97/t89-adjusted` | 0（脚本完成） | 报告 `ok:false, total:60, passed:59, failed:1`；唯一失败 `cloud-sidebar-drawer-closed-not-focusable`（旧检查只数 `tabindex`，未识别关闭侧栏 `inert`） | 调整仅更新 T-96 指纹、T-95 文案并补点 `#btnExportConfirmOk`，未入库、未放宽断言；无产品回退 |

截图（真实 PNG，`Page.captureScreenshot`，未修图；本地证据，未入 Git）：
- `private/t97/reports/screenshots/` **26 张**（T-90 + T-92 共用目录）：含 `cloud-1440-claim-jump.png`、`cloud-320-evidence-back-claim.png`、`cloud-confirm-1440.png`、`cloud-confirm-degraded-1440.png`、`cloud-preview-320.png`、`cloud-artifacts-w300-1440.png`、`cloud-replay-1440.png`、`offline-export-modal-1440.png`、`offline-export-preview-1440.png`、`offline-export-error-1440.png`、`offline-replay-1440.png` 等（完整清单见目录）。
- `private/t97/t89/screenshots/` **26 张**（原脚本在云端闸门等待处超时前的离线 6 视口 + 云端入口截图）。
- `private/t97/t89-adjusted/` **41 个文件**（1 份 `audit-report.json` + 40 张截图，含 `cloud-done-1440x900.png`、`cloud-gate-1440x900-wb.png`、`landing-1440x900.png` 等）。

## 5. 发布一致性与部署就绪

### 5.1 四份指纹（逐字节实测）

| 产物 | 字节 | SHA-256 | 短指纹 | 核对 |
|---|---|---|---|---|
| `release/study-agent.html`（legacy） | **699,675** | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | `39c4d3fc…13ba` | 逐字节不变；与 g3_material_check / site / 部署文档 T-96 节一致 |
| `release/study-agent-harness.html` | **954,598** | `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2` | `2958492b…40c2` | 与 site 文案、部署文档、构建重建一致 |
| `release/study-agent-cloud.html` | **344,573** | `a7202c777c797c0d820ebb195d79621eebdf1b1b52b74bfe798b04e0f8f93f06` | `a7202c77…3f06` | 与 g3_material_check 锁定值、site 文案、部署文档、构建重建一致 |
| `site/index.html` | **42,619** | `74bedeaa48f24d025a5948a8a4675f1ba3131ef1c0a3862af461818b4a07a67c` | `74bedeaa…a67c` | 与 g3_material_check 锁定值、部署文档一致 |

- 构建两次一致：`perf_budget.mjs` 对 `build_cloud.mjs` / `build_harness.mjs` / `build.mjs` 各构建两次到临时目录（不写 `release/`），cloud / harness / legacy 三次结果均 `deterministic:true` 且 `matchesRelease:true`；legacy SHA 保持 `39c4d3fc…13ba`。
- `g3_material_check.mjs` 源码锁定：offline `699675 / 39c4d3fc…`、cloud `344573 / a7202c77…`、site `42619 / 74bedeaa…`，RAW_FACTS 含 `离线 954,598 B`、`云端 344,573 B`；`site/index.html` 含 `954,598 B` + `2958492b`、`344,573 B` + `a7202c77`、`699,675 B` + `39c4d3fc`；`docs/qa/g3-landing-deploy.md` T-96 节含四份完整 SHA 与体积。

### 5.2 部署就绪核对（`docs/qa/g3-landing-deploy.md`）

| 项 | 结果 | 证据/位置 |
|---|---|---|
| 目标路径 | 通过 | §1/§2 目标 `/config/study-agent/index.html`；§7 记录宿主路径 `/opt/caddy/config/study-agent/index.html`（容器 `/config/study-agent/index.html`） |
| 备份步骤 | 通过 | §3：`mkdir -p /config/study-agent/.backup`、`STAMP`、`cp -a … .backup/index.${STAMP}.html`、`sha256sum … | tee … .sha256` |
| 回滚步骤 | 通过 | §5.2：恢复 `.backup/index.<STAMP>.html`、Caddy 配置备份恢复、回滚验收 `curl -fsSI` 三入口 |
| curl 脚本 | 通过（占位符） | §4.2 使用 `https://<HOST>/<G3_PATH>`、`curl -fsSI`、`curl -fsS | sha256sum`、`wc -c`，覆盖 `/`、`/study-agent.html`、`/cloud` |
| 最新指纹记录 | 通过 | 文档 T-96 节列四份指纹与需复核的 `/`、`/study-agent.html`、`/harness`、`/cloud` 值 |
| §4.2 历史期望 | **P2 不一致** | §4.2 仍期望 `/study-agent.html` 699,675、`/cloud` 152,313（RISK-06） |
| SSH | **not-run** | `timeout 12 ssh -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=no root@47.114.38.125 'echo ok'` → exit 255，`ssh: connect to host 47.114.38.125 port 22: Connection timed out`；沙箱无 `~/.ssh` 与 GitHub 凭据 |
| 线上状态（只读 `--online`） | 已观测，仍 T-88 | `/` 200 35,924 B / `d9261120…cf89`；`/harness` 200 816,295 B / `48b9153d…5baf`；`/study-agent.html` 200 816,295 B / `48b9153d…5baf`；`/cloud` 200 226,246 B / `831d7931…76a2`；`/api/healthz` 200（491 B）；均带 `Cache-Control: no-cache, must-revalidate`（healthz `no-store`） |

结论：部署文档结构与操作步骤就绪；实际部署未执行（SSH 不可用，按 `not-run` 记录真实错误，不编造线上结果）；线上仍 T-88，候选未上线。

## 6. 「连续 3 轮无新增 P0/P1」汇总与证据

| 轮次 | 红队/审计结果 | P0/P1 结论 | 证据 |
|---|---|---|---|
| T-89 | 60 项 50 通过 / 10 失败：**P0=0、P1=2、P2=3** | 曾有问题（云工作台/侧栏抽屉焦点） | `docs/qa/t-89-baseline-audit.md:13-15,89,144`；修复 `fix/t-89-p1-layout`（C-01/C-02） |
| T-92 | 115 项 109 通过 / 6 失败：**P0=0、P1=3、P2=3** | 曾有问题（导出焦点、离线回放徽标） | `docs/qa/t-92-export-replay-audit.md §1-2`；修复 `fix/t-92-p1-focus` 后复验 **115/115** |
| T-93 | selftest 178/178、cloud 101/101、Node 300/300、t30a openP0/P1=0 | **无新增 P0/P1** | `docs/qa/g3-landing-deploy.md §18`；T-92 收口记录 §19 |
| T-94 | 纯落地页改动（site/index.html） | **无新增 P0/P1**（记录未登记红队失败项） | `docs/qa/g3-landing-deploy.md §20` |
| T-95 | selftest 180/180、cloud 103/103、Node 300/300、t30a openP0/P1=0；t90 0 失败、t92 115/115 | **无新增 P0/P1** | `docs/qa/g3-landing-deploy.md §21` |
| T-96 | selftest 205/205、cloud 110/110、Node 302/302、g3 25/25、t30a openP0/P1=0、t30b 2/2、perf_budget ok | **无新增 P0/P1** | `docs/qa/g3-landing-deploy.md` T-96 节 |
| **T-97（本轮）** | 7 门禁 + perf_budget 全通过；t90 98/0/2、t92 115/115；脚本 P0/P1 失败 0；新发现均为 P2（文档/测试债） | **无新增产品 P0/P1**；遗留 P1 仅「线上仍 T-88 / 未部署」 | 本报告 §3–§5；`private/t97/t97-final-audit-report.json` |

结论：**连续 3 轮（T-93、T-95、T-96）无新增 P0/P1 成立**，T-97 复核延续（T-94 亦无）；T-89/T-92 的 P1 已修复，不能将 T-89/T-92 首轮 P1 计入「无新增」轮次。线上仍 T-88 属部署阻塞（P1 遗留），不是新代码缺陷。

## 7. 安全 / 隐私 / 边界

- 本轮只新增 `tests/redteam/t97-final-audit.mjs` 与 `docs/qa/t-97-final-audit.md`；未改产品代码、构建脚本、`release/`、`site/`、`design/` 与既有红队脚本。
- `check`/`privacy` 在加入本报告后复跑：`filesScanned:304`、`privacyFindings:0`、`findings:[]`、`dataSource.ok:true（filesVerified:3）`。
- 云/离线安全边界由 t90 / t92 / selftest / cloud smoke 本轮复跑覆盖：storage 长度 0、Key/指标 token 不落 DOM/请求/日志/导出、离线 0 外部请求、CSP 与 reduced-motion 通过（详见各脚本报告路径）。
- 未做：真人测试、读屏器人工走查、真机触屏、跨浏览器、部署后公网验收；G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 保持 0/0。
- 沙箱无 GitHub 推送凭据（`~/.ssh` 不存在、无 credential helper），未 push / 建 PR；改动以分支提交 + patch/bundle 导出到共享目录（见 §8）。

## 8. 交付与复验

- 本审计新增文件：
  - `docs/qa/t-97-final-audit.md`（本文件）
  - `tests/redteam/t97-final-audit.mjs`（独立终审脚本：七条门禁 + perf_budget + t89/t90/t92 + 发布一致性 + 部署就绪/SSH/可选线上只读观测 + 遗留分级；只写 `--out` 证据目录，默认 `private/t97`）
- 复验命令：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t97-final-audit.mjs --out private/t97 --online`；通过标准：无 P0/P1 检查 `ok:false`（本轮 EXIT=0；保留 `--fail-on-residual` 可在存在遗留 P1 时退出 1）。
- 证据（本地，不入 Git）：
  - 完整报告：`private/t97/t97-final-audit-report.json`、控制台日志 `private/t97/final-run.log`
  - 各门禁/回归报告：`private/t97/reports/harness-ui-report.json`、`t30a.json`、`t30b.json`、`perf_budget.json`、`t90.json`、`t92.json`
  - 截图：`private/t97/reports/screenshots/`（26 张）、`private/t97/t89/screenshots/`（26 张）、`private/t97/t89-adjusted/`（40 张 + 报告）
- 边界：本文件仅记录 T-97 红队独立终审过程、问题与证据，不构成用户可用性、合规认证、读屏器验收或对外口径结论；发布/部署/提交仍由负责人本人执行。
