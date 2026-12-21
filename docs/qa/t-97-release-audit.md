# T-97 发布审计（收尾波，不再加新功能）

> 日期：2026-12-21  
> 基线：`main` = `9457c56`（`feat(ui): T-96 无障碍与性能收尾（A-01～A-19 / AC-01～AC-48） (#170)`）  
> 分支：`chore/t-97-release-audit`（仅新增本审计文档、QA 当前记录、可复跑部署脚本 `scripts/deploy_release.mjs`；不改产品代码/release/site/legacy）  
> 口径：本报告为仓库自动化门禁 + 只读线上探测 + 真实错误记录；**不是真人测试、不是读屏器人工走查、不是部署后验收**；未部署、未伪造线上结果。`private/` 全部不入公开仓库。

## 1. 全量门禁（本轮 main `9457c56` 实跑）

| 门禁 | 命令 | 结果 | 日志（本地 private，不入库） |
|---|---|---|---|
| 离线 Harness 自检 | `node tests/redteam/harness-ui-selftest.mjs --report private/t-97/logs/selftest-report.json` | **205/205**，fail 0 | `private/t-97/logs/selftest.out`、`selftest-report.json` |
| 云端 UI 冒烟 | `node scripts/cloud_ui_smoke.mjs` | **110/110**，fail 0 | `private/t-97/logs/cloud-smoke.out` |
| Node 单测/契约 | `npm test`（`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`） | **302/302**，fail 0 | `private/t-97/logs/node-test.out` |
| 材料静态检查 | `node scripts/g3_material_check.mjs --strict` | **25/25**，ok true | `private/t-97/logs/g3.out` |
| 材料一致性红队 | `node tests/redteam/t30a-materials.mjs --strict --no-network --report private/t-97/logs/t30a-report.json` | **20/21**，`openP0=0 / openP1=0 / openP2=1`（仅已知 `site-link-count-zero`） | `private/t-97/logs/t30a.out`、`t30a-report.json` |
| 仓库检查/隐私 | `npm run check`；`npm run privacy` | 均 **ok true**，filesScanned 304（含本任务新增文档/脚本），隐私命中 **0** | `private/t-97/logs/check.out`、`privacy.out` |
| 落地页 Chrome | `node tests/redteam/t30b-site-chrome.mjs` | **2/2**，ok true；320/768/1440 无溢出、0 外部请求、0 错误 | `private/t-97/logs/t30b.out` |
| 性能/体积/卫生 | `node scripts/perf_budget.mjs` | **ok true**，problems [] | `private/t-97/logs/perf-budget.json` |
| 交叉定位红队 | `node tests/redteam/t90-crosslink.mjs --report private/t-97/logs/t90-report.json` | **100 项：98 通过 / 0 失败 / 2 信息项**；P0/P1/P2 failed=0 | `private/t-97/logs/t90.out`、`t90-report.json` |
| 导出/回放红队 | `node tests/redteam/t92-export-replay.mjs --report private/t-97/logs/t92-report.json` | **115/115**；P0/P1/P2 failed=0 | `private/t-97/logs/t92.out`、`t92-report.json` |

- 本轮**未发现新的 P0/P1**；不触发修复 PR。P2 仅记录（见 §7）。
- `perf_budget` 实测：cloud 344,573 B / gzip9 79,217；harness 954,598 B / gzip9 219,160；site 42,619 B / gzip9 11,884；legacy 699,675 B / gzip9 162,244；三端 `deterministic=true` 且 `matchesRelease=true`；`web/styles.css` 与 `src/ui/harness.css`：`rootBlocks=1`、`outlineNone=0`。

## 2. 构建确定性与 legacy 边界

显式两次构建到临时目录并与 `release/` 逐字节比较（日志 `private/t-97/logs/build-determinism.out`）：

| 构建 | 两次输出 sha256 | 与 release cmp |
|---|---|---|
| `scripts/build_cloud.mjs` | 两次均 `a7202c777c797c0d820ebb195d79621eebdf1b1b52b74bfe798b04e0f8f93f06` | 一致 |
| `scripts/build_harness.mjs` | 两次均 `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2` | 一致 |
| `scripts/build.mjs`（legacy） | 两次均 `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | 一致 |

- legacy `release/study-agent.html` **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`** 逐字节不变；`src/ui/styles.css`、`src/ui/app.js`、`src/ui/template.html` 未改动。

## 3. 四份指纹（仓库当前，最终）

| 文件 | 字节 | sha256 | 短 |
|---|---:|---|---|
| `release/study-agent-harness.html` | 954,598 | `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2` | `2958492b…40c2` |
| `release/study-agent-cloud.html` | 344,573 | `a7202c777c797c0d820ebb195d79621eebdf1b1b52b74bfe798b04e0f8f93f06` | `a7202c77…3f06` |
| `release/study-agent.html`（legacy） | 699,675 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | `39c4d3fc…13ba` |
| `site/index.html` | 42,619 | `74bedeaa48f24d025a5948a8a4675f1ba3131ef1c0a3862af461818b4a07a67c` | `74bedeaa…a67c` |

历史 T-56…T-96 记录中的旧指纹保留不回改；当前以本表为准。

## 4. 截图归档（本地 private，不入公开仓库）

- 归档目录：`private/t-97/archive/`（被 `.gitignore` 的 `private/` 忽略；未提交仓库）。
- 索引：`private/t-97/archive/index.json`（机器可读：task / archivePath / sourcePath / bytes / sha256）与 `private/t-97/archive/INDEX.md`（人读表格）。
- 数量：**50 张真实 PNG**（11 MB），仅复制既有文件，未合成、未裁剪、未修图。
- 覆盖：
  - T-89：本环境与共享 `t-89/` 均无 PNG 文件（仅有 `t-89-audit.json`、`t-89-baseline-audit.md` 与 shots manifest）；**归档 PNG 0 张，不伪造、不补造**；索引中如实注明。
  - T-90：`private/t90/screenshots/` 3 张（claim jump / copy success / 320 evidence back-claim）。
  - T-90 P1 前置（C-01/C-02）：`private/t90-p1/before`、`after` 各 2 张（gate 320 / wb-open 1024）。
  - T-91：`private/t91/shots/` 5 张（调宽 default/max/hidden、tabs trace、done-export 320）。
  - T-92：`private/t92/shots/` 5 张（云端 export confirm / markdown preview / artifacts replay、离线 export modal 320 / replay 1440）。
  - T-93：`private/t93/shots/` 全部 10 张（离线空闲/证据/闸门/覆盖式/抽屉/320 触控）。
  - T-94：`private/t94/shots/` 4 张（landing 1440 first/full、320 first/full）。
  - T-95：`private/t95/shots/` 5 张（cloud waiting/failed、offline 320 gate、landing 320/1440 first）。
  - T-96：`private/t-96-impl/scripts/shots/` 14 张（landing 1440 first/focus、cloud gate/failed/key-modal/sidebar-drawer/wb-evidence/focus-gate、offline gate 320/done/export-modal/sidebar-drawer/palette/focus-gate）。
- 说明：截图为各任务当时真实 Chrome/CDP 证据图，**不冒充当前实现验收图**；T-96 审计复跑截图见 `private/t-96-impl/scripts/shots/`。

## 5. 部署尝试与可复跑脚本（§5.4 已在具备 SSH 凭据环境执行并验收）

### 5.1 本轮实际尝试与真实错误

```text
$ timeout 15 ssh -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new root@47.114.38.125 'echo SSH_OK'
ssh: connect to host 47.114.38.125 port 22: Connection timed out
ssh_exit=255

$ node scripts/deploy_release.mjs --execute
SSH 前置检查失败：ssh: connect to host 47.114.38.125 port 22: Connection timed out
未执行备份/上传/重启/线上校验；未修改 Caddy 或密钥。
exit=2
```

日志：`private/t-97/logs/deploy-attempt.out`、`private/t-97/logs/deploy-script-execute.out`、`private/t-97/logs/deploy-dry-run.out`。

- **未执行命令**（SSH 失败即停）：远端备份 `cp -a *.bak-<STAMP>`；`scp` 上传落地页/Harness/云端；远端原子 `mv` 替换；`systemctl restart study-agent-cloud`；部署后线上 curl 指纹比对。
- **未修改** Caddy 配置、`/etc/study-agent/cloud.env`、任何密钥；未创建远端备份（因未连上）。
- 只读线上探测（部署未执行；记录当前线上真实状态，仍为 T-88 旧指纹）：

| 路径 | 线上字节 | 线上 sha256 | 与仓库当前对比 |
|---|---:|---|---|
| `/` | 35,924 | `d92611200e31aa577f0cfc71ca40933a9ad2d533dbaff640fba049af6782cf89` | 旧（仓库 `site/index.html` 42,619 / `74bedeaa…a67c`） |
| `/harness` | 816,295 | `48b9153d45907af205bf25e8a5e2a1f62d7e8a007b7f6acd794a1a8de5265baf` | 旧（仓库 954,598 / `2958492b…40c2`） |
| `/study-agent.html` | 816,295 | `48b9153d45907af205bf25e8a5e2a1f62d7e8a007b7f6acd794a1a8de5265baf` | 旧（同上） |
| `/cloud` | 226,246 | `831d7931c59c020661516d54e2b3275d2b4f55bab1802e9fb7e46dd7044a76a2` | 旧（仓库 344,573 / `a7202c77…3f06`） |

### 5.2 可复跑脚本与前置条件

- 脚本：`scripts/deploy_release.mjs`（默认 **dry-run**，只校验本地四份指纹并打印计划，不连接服务器；`--execute` 才执行）。
- 前置条件：
  1. 本机/授权环境可 SSH 到 `root@47.114.38.125:22`（密钥/agent/ssh config；`BatchMode=yes` 可非交互登录），且账号可写目标目录且可 `systemctl restart study-agent-cloud`；
  2. 仓库在当前 `main`（或包含相同四份指纹）且 `node scripts/perf_budget.mjs`、`node scripts/g3_material_check.mjs --strict` 通过；
  3. 确认远端目标路径（默认沿用 §12：`/opt/caddy/config/study-agent`、`/opt/study-agent/release/study-agent-cloud.html`；如服务器实际路径不同，用 `--site-dir` / `--cloud-release` 显式覆盖，先 dry-run 核对）；
  4. 不改 Caddy 配置、不改密钥与环境变量文件。
- 命令：
  ```bash
  node scripts/deploy_release.mjs                 # dry-run：本地指纹校验 + 计划
  node scripts/deploy_release.mjs --execute --stamp 20261221T000000Z
  ```
- 脚本步骤（`--execute` 且通过 SSH 前置检查后）：
  1. 远端备份现有 `index.html`、`study-agent-harness.html`、`study-agent.html` 为 `*.bak-<STAMP>`，云端 `study-agent-cloud.html.bak-<STAMP>`；
  2. `scp` 上传 `site/index.html`、`release/study-agent-harness.html`（同时写 `study-agent-harness.html.new` 与 `study-agent.html.new`，保持 `/study-agent.html` 与 `/harness` 同文件）、`release/study-agent-cloud.html.new`；
  3. 远端原子 `mv` 替换 → `systemctl restart study-agent-cloud`；
  4. 只读 `fetch` 校验 `/`、`/harness`、`/study-agent.html`、`/cloud` 的字节与 SHA 与仓库一致，并查询 `/api/healthz`；任一不一致非零退出并提示回滚。

### 5.3 回滚（部署后如验收失败）

```bash
STAMP=<实际时间戳>
# 在服务器上（不要改 Caddy/密钥）：
cd /opt/caddy/config/study-agent
cp -a index.html.bak-$STAMP index.html
cp -a study-agent-harness.html.bak-$STAMP study-agent-harness.html
cp -a study-agent.html.bak-$STAMP study-agent.html
cp -a /opt/study-agent/release/study-agent-cloud.html.bak-$STAMP /opt/study-agent/release/study-agent-cloud.html
systemctl restart study-agent-cloud
# 只读复核回到部署前线上指纹（本轮记录为：/ 35,924 d9261120…cf89；/harness 与 /study-agent.html 816,295 48b9153d…5baf；/cloud 226,246 831d7931…76a2）
```

### 5.4 部署执行记录（2026-12-21 22:39 CST，具备 SSH 凭据环境）

- 环境：`root@47.114.38.125:22` 可 `BatchMode=yes` 登录（与 §5.1 沙箱网络不同；未改 Caddy/密钥/环境变量）。
- 命令：`node scripts/deploy_release.mjs --execute`（本地四份指纹校验通过 → 远端备份 → 上传 `.new` → 原子替换 → `systemctl restart study-agent-cloud`）。
- 结果：`BACKUP_OK:20261221T143932Z`、`APPLY_OK`；服务 `active (running)`，`llmConfigured:true`。
- 瞬态：脚本重启后立即并发校验，`/cloud` 首次返回 **502**（服务尚未监听完成），脚本按设计提示回滚但未执行回滚；约 1–2 秒后服务就绪。已将 `scripts/deploy_release.mjs` 校验改为逐 URL 重试（约 15s）避免误报；未改产品产物。
- 部署后只读 curl 复核（2026-12-21 22:40 CST）：

| 路径 | 状态 | 字节 | sha256 | 与仓库对比 |
|---|---|---:|---|---|
| `/` | 200 | 42,619 | `74bedeaa48f24d025a5948a8a4675f1ba3131ef1c0a3862af461818b4a07a67c` | 一致 |
| `/harness` | 200 | 954,598 | `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2` | 一致 |
| `/study-agent-harness.html` | 200 | 954,598 | `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2` | 一致 |
| `/study-agent.html` | 200 | 954,598 | `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2` | 一致（已指向新 Harness，不再是 legacy） |
| `/cloud` | 200 | 344,573 | `a7202c777c797c0d820ebb195d79621eebdf1b1b52b74bfe798b04e0f8f93f06` | 一致 |
| `/api/healthz` | 200 | — | — | 正常 |
| `/server/app.js` | 404 | — | — | 不暴露源码 |

- 备份：远端 `*.bak-20261221T143932Z`（落地页 / Harness / study-agent.html / 云端）；回滚方式见 §5.3。
- 本地复核：`harness-ui-selftest` 205/205、`cloud_ui_smoke` 110/110、Node 302/302、`g3_material_check --strict` 25/25、`t30a --strict --no-network` openP0/P1=0（P2 `site-link-count-zero`）、`check` 0 problems、`privacy_scan` 0 findings、`t30b` exit 0、`perf_budget` 通过。

## 6. 「连续 3 轮无新增 P0/P1」证据汇总

| 轮次 | 独立审计 / 门禁结论 | P0/P1 |
|---|---|---|
| T-89 基线审计 | `docs/qa/t-89-baseline-audit.md`：P0=0；P1=2（云端移动抽屉焦点同源簇，随后 T-89 wave-45 补修 / T-90 P1 前置修复关闭）；P2=3 | 基线 P1=2（已关闭） |
| T-92 红队 | `tests/redteam/t92-export-replay.mjs` **115/115**（P0=0/P1=0/P2=0）；`docs/qa/t-92-export-replay-audit.md` | 0 / 0 |
| T-93 红队/自检 | `harness-ui-selftest` 178/178、`cloud_ui_smoke` 101/101、`t90` 98/0/2、`t92` 115/115、g3 25/25、t30a openP0/P1=0（`docs/qa/g3-landing-deploy.md` §18） | 0 / 0 |
| T-95 对齐 | `harness-ui-selftest` 180/180、`cloud_ui_smoke` 103/103、`t90` 98/0/2、`t92` 115/115、g3 25/25、t30a openP0/P1=0 | 0 / 0 |
| T-96 无障碍/性能 | 设计走查 A-01～A-19：P0=0；实现后 `harness-ui-selftest` 205/205、`cloud_ui_smoke` 110/110、`t90` 98/0/2、`t92` 115/115、320/768 `lt40=0`、对比度 0 违规、浅底 0 个 >8%（排除遮罩） | 0 / 0 |
| **T-97 本轮** | 上表全量门禁：selftest 205/205、cloud 110/110、Node 302/302、g3 25/25、t30a 20/21（openP0/P1=0）、check/privacy 0、t30b 2/2、perf_budget ok、t90 98/0/2、t92 115/115 | **0 / 0** |

- 结论：自 T-89 的 2 项 P1 在 T-89/T-90 关闭后，**T-92、T-93、T-95、T-96、T-97 连续 ≥3 轮未新增 P0/P1**；本轮无 P0/P1，无需开修复 PR。
- P2 仅记录（不阻断）：① `t30a` 已知 `site-link-count-zero`（落地页保留唯一 `data:,` favicon，不产生外部请求）；② T-96 遗留：AC-39 重复/覆盖/`!important` 严格数值目标与 cloud ≤340,000 B / harness ≤950,000 B 清理目标未完全达到、落地页 40–43px 触控未统一到 44px（P2 可选）；③ 本环境 T-89 截图 PNG 缺失（审计 JSON/MD 与 manifest 在共享盘）。

## 7. 未解决项与边界

- **部署已执行并验收**：§5.1 的 SSH 超时为沙箱网络限制；已在具备 SSH 凭据环境执行 `node scripts/deploy_release.mjs --execute`（§5.4），线上 `/`、`/harness`、`/study-agent-harness.html`、`/study-agent.html`、`/cloud` 指纹与仓库逐字节一致，`/api/healthz` 200。首次并发校验的 `/cloud` 502 为重启瞬态，已修复脚本校验重试；未改 Caddy/密钥，未伪造线上结果。
- 未做真人测试、读屏器人工走查、真机触屏、跨浏览器；G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 保持 0/0；截图归档为历史任务证据图，非本轮新拍。
- `t30a` P2 `site-link-count-zero` 保留；`t30a` 的 `links` 公网项在 `--no-network` 下未跑。
- `cloud_ui_smoke` 偶发时序抖动历史记录保留；本轮 110/110 通过。
- 本报告不改历史 T-56…T-96 旧指纹；当前指纹以 §3 为准。
