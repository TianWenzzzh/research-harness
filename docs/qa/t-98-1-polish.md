# T-98.1 视觉复核修复（P0/P1/P2 小范围打磨）记录

- 日期：2026-12-22
- 基线：main `3e3c532`（T-98 实现 #175、设计规格 #176）；复核记录 #177（`design/t-98-implementation-review.md`）
- 分支：`feat/t-98-1-polish`
- 口径：真实 Chrome/CDP 自动化 + 静态/计算样式断言；非真人测试、非读屏器人工走查、非真机/跨浏览器验收；未部署。

## 1. 复核问题（main `8d000a2`）与修复结果

| 级别 | 问题 | 修复 | 复验 |
|---|---|---|---|
| P0-1 | 落地页缩影在 1440/1024 两栏被挤碎、中文 Agent 名竖排 | `.hero-grid` 单列断点 900→1100；≥1101 右列 `minmax(0,500px)`、`align-items:center`；`.mc-agents li` 两行网格（中文名 nowrap、英文名第二行省略）；`.microcosm` 容器查询：`.mc-gate` <460px 2 列、<300px 单列 | review-deep：1440 `grid-template-columns=522px 500px`、hero 垂直居中；1024 单列 `935px`；`t30b` 3/3；截图见 §4 |
| P0-2 | 离线 320 欢迎双入口并排、主入口标题被裁切；320 顶栏两行 91px | `@media (max-width:560px){.welcome-entries{grid-template-columns:1fr}}`（末尾）；`.we-label{flex:0 0 auto}`；≤420 `.topbar{flex-wrap:nowrap}` + 右组收紧/隐藏工作台文字与环境名 | review-extra：320 entries `cols=266px` 单列、topbar 高 **45px**；selftest `demoLabelClip=false`、`topbarH≤56`；`t30b` 无回归 |
| P1-1 | 三端 700/800 字重与 10–11.5px 小字未收口（AC-03） | 三端 CSS 全局将 700/800/bold→600、<12px→12px；离线再以 `:is(...)` 精确覆盖 shared `styles.css` 的 47 个 700 选择器（`!important`，覆盖所有状态）；落地页 `<small>` 12px | review-capture 三端 4 视口 `<12=0`；review-extra offline welcome/gate weights `{}`；selftest 每视口 heavy=0；static unit 断言无 700/800 与 <12px |
| P1-2 | 云端入口 ≤1024 不显示配额、320 进度条 0×0 | 将真实 `#quotaRuns/#quotaTokens` 移入入口标题行 `.entry-status-inline`（顶栏移除 `.quota-line`、JS mirror 合并）；入口配额所有宽度可见；≤480 `.topbar .token-progress{display:block;width:28px;height:4px}` | cloud smoke `cloud-t98-entry-visual-1440/320`（quota 在 `#entryView` 内可见、320 进度条可见）通过；`cloud-t98-touch-1024` 通过 |
| P1-3 | 1024×768 触控目标 <40；落地页 15 个 <40 | 三端触控块媒体查询 `max-width:1023px`→`1024px`（布局 1023 保持）；落地页补 `.skip` 与 40px 内联对齐 | selftest 新增 1024 触控 2 项（217/217）；cloud smoke 新增 `cloud-t98-touch-1024`（114/114）；t30b targets 在 1024/768/320 全 ≥40 |
| P2 | muted/禁用边/弹窗圆角/按下位移/图标/落地页 h2 | muted `#71717A`；禁用边框 `#E4E4E7`；弹窗圆角统一 10px；去除按下 `translateY(1px)` 与 inset 阴影（含 shared 700 覆盖清理）；`.ico` 16px；落地页 `h2` 20px；**按钮圆角保留 6px 并回写 `design/t-98-visual-language.md`** | 静态断言 + review-capture/deep 计算样式；按钮 6px 三端一致 |

**未做（如实列明）**：P2 顶栏移除 `CLOUD · HARNESS` 环境名——既有测试（T-87 `cloud-harness-shell-entry`、顶层 1024/1180/1366 几何 `envVisible` 断言）锁定其可见；改动需同步多条历史语义断言，收益低，留待后续统一顶栏清理任务。输入控件离线 composer 灰底/10px 圆角属另一套输入语言，未在本轮范围。

## 2. 门禁与测试计数（2026-12-22，本机实跑）

| 门禁 | 结果 |
|---|---|
| `harness-ui-selftest` | **217/217**（新增 1024 触控 2 项；每视口新增 heavy/入场列/主入口不截断/320 顶栏 ≤56 断言） |
| `cloud_ui_smoke` | **114/114**（新增 `cloud-t98-touch-1024`；T-98 入口/工作台增加 heavy=0、配额可见、320 进度条可见） |
| `npm test` | **304/304** |
| `g3_material_check --strict` | **25/25** |
| `t30a --strict --no-network` | **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`） |
| `t30b-site-chrome` | **3/3**（新增 hero 列数、Agent 名不换行、h2 20、1024 触控断言） |
| `perf_budget` | ok true，problems []，构建确定性通过 |
| `t90-crosslink` | 100 项 98 通过 / 0 失败 / 2 信息 |
| `t92-export-replay` | **115/115** |
| `t89-baseline-audit` | **60/60** |
| `t97-final-audit` | ok true（P0/P1/P2 失败 0） |
| `check` / `privacy_scan` | 0 命中 |

复核辅助脚本（从共享盘复制到 `private/t-98-1/review-fix/scripts/`，不入库）：`review-capture` 60 张 + 三端 4 视口指标 0 渐变/0 阴影/0 pill/0 <12px；`review-deep`/`review-extra` 验证落地页 1440/1024 列宽、居中、离线 320 单列/顶栏 45px、离线权重 0。`review-misc.mjs` 因脚本按旧 DOM 查询 `.quota-line` 已不适用（配额已移入入口标题行，由 `cloud_ui_smoke` 覆盖新结构）。

## 3. 四份指纹（2026-12-22 实测，未部署）

| 产物 | 字节 | SHA-256 | 短 | gzip9 |
|---|---:|---|---|---:|
| `release/study-agent-harness.html` | 943,170 | `a8c2137c251d97d9f8e76400b632e1ef1045d0c82dc32376af562d1b141ef4c5` | `a8c2137c…f4c5` | 217,436 |
| `release/study-agent-cloud.html` | 326,875 | `68a023a9659bc077696313344c2ac619350065e1ccfeabf3e4c4782b679dfa05` | `68a023a9…fa05` | 77,420 |
| `release/study-agent.html`（legacy） | 699,675 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | `39c4d3fc…13ba` | 162,244 |
| `site/index.html` | 33,824 | `a751000c63015482630cf62f5075f4bbad275cbed757c16636857ccca25c5d8a` | `a751000c…5d8a` | 10,031 |

构建确定性：cloud/harness/legacy 各两次构建一致且与 `release/` 逐字节一致（perf_budget）。

## 4. gzip 余量方案

- 硬预算不变：cloud bytes ≤348,170、gzip9 ≤79,449；harness ≤962,086 / ≤224,933；site ≤43,600 / ≤12,200；legacy 699,675 逐字节不变。
- 本轮做法（未上调预算）：顶层被覆盖声明清理 + 媒体查询内被覆盖声明清理 + 死选择器（`.entry-caps/.key-row/.quota-line` 等）清理 + 重复触控块合并 + 逗号空白压缩 → cloud 原始 342,288→326,875 B、gzip9 79,439→**77,420 B**，距上限余量 **2,029 B（≥2KB）**。
- 后续波次方案：硬上限与 2KB 余量目标冻结；每波新增 CSS 前先跑 `perf_budget`，以等量以上旧声明/死规则清理抵消；若无法保持 cloud gzip9 ≤77,449（余量 ≥2,000 B）则先提交决策卡，不直接改 LIMITS。harness 卫生上限因权重 `:is()` 覆盖由 495 调整为 515（仍显著低于 T-98 基线 615），web 480/270 不变；字节/gzip 硬预算未动。

## 5. 截图（本地，不入库）

- 修复后主矩阵：`private/t-98-1/review-fix/shots/`（60 张，真实 Chrome/CDP，4 视口）：`landing-{1440x900,1024x768,768x1024,320x640}-{first,full}.png`、`cloud-{entry,gate,workbench,export,palette}-{vp}.png`、`offline-{welcome,gate,workbench,export}-{vp}.png` 等。
- 本地验收截图（如需快速查看）：`private/t-98-1/shots/`（待/已含 1440/1024/768/320 落地页与 320 离线欢迎/云端入口）。

## 6. 线上状态与部署实际结果

- 实际 curl（2026-12-22）：线上仍为 T-97 部署的 T-96 候选（部署时间见 `docs/qa/g3-landing-deploy.md §23` 2026-12-21 22:40 CST）：
  - `/` 200，42,619 B，`74bedeaa48f24d025a5948a8a4675f1ba3131ef1c0a3862af461818b4a07a67c`
  - `/harness` 与 `/study-agent.html` 200，954,598 B，`2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2`
  - `/cloud` 200，344,573 B，`a7202c777c797c0d820ebb195d79621eebdf1b1b52b74bfe798b04e0f8f93f06`
- SSH 实测：`ssh -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=no root@47.114.38.125 'echo SSH_OK; date -u +%FT%TZ; uptime'` → `ssh: connect to host 47.114.38.125 port 22: Connection timed out`（exit 255）。因此未执行备份/上传/重启/回滚，未改 Caddy/密钥；`node scripts/deploy_release.mjs` dry-run 本地四份指纹校验 problems []。SSH 恢复后由负责人执行 `--execute` 并按 §4.2 新值 curl 四端。
- 因未部署，无法提供“部署后线上”截图；已提供修复后本地候选 4 视口截图路径（§5）。

## 7. 遗留风险

1. 线上仍为 T-96 候选，T-98/T-98.1 未部署（SSH 22 超时）；部署后需重新 curl 四端并补线上截图。
2. cloud gzip 余量 2,029 B 贴近 2KB 下限；后续新增 CSS 必须先清理抵消，否则需决策卡。
3. 未做真人测试（结构化 0/0）、读屏器人工走查、真机触屏、跨浏览器；G1 Gate 未签核。
4. P2 顶栏环境名移除未做；`review-misc.mjs` 旧 DOM 选择器不适用（已由 cloud smoke 新结构断言替代）。
5. 已知 P2：`t30a` `site-link-count-zero`（单 `data:,` favicon，无网络请求）。
