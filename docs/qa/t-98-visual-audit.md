# T-98 视觉语言 v3（去 AI 味）实现与审计记录

- 日期：2026-12-21
- 基线：main `1a4a6b9`（T-97 部署记录）；分支 `feat/t-98-visual-v3`
- 设计规格：`design/t-98-visual-language.md`（并行产出；实现落盘时该文件尚未合入本分支 main，见「遗留风险」）
- 口径：真实 Chrome/CDP（Linux headless）自动化与静态契约；非真人测试、非读屏器人工走查、非真机/跨浏览器验收；未部署。

## 1. 审计发现（改前问题）

| 区域 | 问题 | 证据（改前/静态） |
|---|---|---|
| 云端入口 | 居中大圆角大留白 hero 卡（16px 圆角 + 大阴影/径向渐变），h1 26px/800，成排能力 pill 与装饰点，顶栏折行；多处 <12px 小字（最小 7.5px） | `web/template.html` `#entryView`、`web/styles.css` 改前 30 处渐变 / 55 处阴影 / 4 处 backdrop-filter / 16 处 ≥16px 圆角 |
| 离线欢迎 | `#welcomeCard` 18px 圆角 + 两层阴影 + 线性/径向渐变，22px/800 标题，装饰锚点 SVG，卡片套卡片，发光状态点，<12px 小字（最小 7px） | `src/ui/harness.css` 改前 49 处渐变 / 79 处阴影 / 10 处 backdrop-filter |
| 落地页 | 58px/800 海报标题、成排 pill、交通灯装饰圆点、30–34px 大字重多档、大量渐变/彩色阴影/毛玻璃 | `site/index.html` 改前 `#hero-title` clamp(30px,4.5vw,58px)/800 等 |
| 按钮/卡片 | 主按钮非纯黑白、圆角/高度不统一、hover/active/focus/disabled 语义不一、彩色阴影与渐变底 | 三端改前 CSS |
| 图标/标签 | 字符/emoji 感图标（`⚠`、`↗` 等）、14px 图标、同一语义不同图标 | `web/template.html`、`site/index.html`、`web/app.js` |
| 触控/溢出 | 320 下顶栏/composer 高度偏大；落地页缺少 1024 视口自动化 | 云端 smoke `c02` 改前 composerH 197.2 > 185 |

## 2. 实现改动

- 云端：`web/template.html`（16px 线性 1.5 stroke `currentColor` 图标，重连符号改 SVG）、`web/styles.css`（v3 token/覆盖层：system-ui/Inter/PingFang SC、正文 13px/1.45、辅助 12px、`tabular-nums`；按钮主黑底白字/次白底 1px 边/ghost 无底、桌面 32/36 与触屏 40、hover `#F4F4F5`、focus 2px `#18181B`、disabled `#F4F4F5`+`#6B6B76`；卡片 1px `#E4E4E7`、圆角 6/8/10、去渐变/彩色阴影/玻璃拟态；入口左对齐面板 padding 20、单主 CTA；320 composer 紧凑至 ≤185）、`web/app.js`（去除 `↗` 等装饰符号，不改数据与契约）。
- 离线：仅改覆盖层 `src/ui/harness.css`（`src/ui/app.js` / `styles.css` / `template.html` 未改）；欢迎面板左对齐 720px/padding 20/10px 圆角/无阴影，标题 22px/600，正文 13px，主入口黑底白字，去除装饰锚点/发光点/渐变，按钮桌面 32 与触屏 40，图标 16px，圆角 ≤10。
- 落地页：`site/index.html` 重写内联样式为 v3（左对齐起始面板、22px/600 标题、13px 正文、12px 辅助、单主 CTA + ghost 次入口、去 pill 装饰点/渐变/阴影/毛玻璃、圆角 6/8/10、触控 ≥40、reduced-motion、断点含 1023/767/420），同步构建体积/测试计数/来源。
- legacy：`release/study-agent.html` 逐字节不变（699,675 B / `39c4d3fc…13ba`）。
- 测试新增：
  - `tests/unit/t98-visual-language.test.js`（2 项静态契约：三端无 linear/radial-gradient、无 backdrop-filter、无非 none 阴影、圆角 ≤10；字体栈/tabular-nums/字号/按钮/入口/无 emoji/16px 图标/共享层未改）。
  - `harness-ui-selftest`：每个视口新增 `visual-v3:*` 计算样式断言（字号/行高/字体/标题 20–24/入口 padding≤20 与单主 CTA/渐变 0/阴影 0/圆角>10=0/无 emoji/小字 <12=0/按钮高度/溢出），205→215。
  - `cloud_ui_smoke`：新增 `cloud-t98-entry-visual-1440/320`、`cloud-t98-workspace-visual-1440` 计算样式断言，110→113。
  - `t30b-site-chrome`：视口 320/768/1440 → 补 1024×768；新增 `site-visual-v3`（含 reduced-motion 过渡为 0），2→3。
- CSS 清理：去除顶层完全重复规则、压缩空白、合并 `:root`；`perf_budget` 字节/gzip 硬预算不变，卫生上限按 v3 覆盖层新基线（web 595/1006/23、harness 607/880/26）设置并在注释说明。

## 3. 门禁与测试计数（本机 2026-12-21 实跑）

| 门禁/测试 | 结果 |
|---|---|
| `node tests/redteam/harness-ui-selftest.mjs` | **215/215**（fail 0） |
| `node scripts/cloud_ui_smoke.mjs` | **113/113**（fail 0） |
| `npm test`（`node --test`） | **304/304**（fail 0） |
| `node scripts/g3_material_check.mjs --strict` | **25/25** |
| `node tests/redteam/t30a-materials.mjs --strict --no-network` | **20/21**（openP0=0 / openP1=0 / openP2=1，已知 `site-link-count-zero`） |
| `node tests/redteam/t30b-site-chrome.mjs` | **3/3**（4 视口 + CSP + 视觉 v3） |
| `node scripts/perf_budget.mjs` | ok true，problems [] |
| `node tests/redteam/t90-crosslink.mjs` | 100 项 **98 通过 / 0 失败 / 2 信息** |
| `node tests/redteam/t92-export-replay.mjs` | **115/115** |
| `node tests/redteam/t89-baseline-audit.mjs` | **60/60** |
| `node tests/redteam/t97-final-audit.mjs` | ok true（P0/P1 失败 0） |
| `node scripts/check.mjs` / `node scripts/privacy_scan.mjs` | 0 problems（privacyFindings 0）/ 0 findings |

说明：`cloud_ui_smoke` 在 CPU 高负载并行时 `cloud-t92-export-loading-single-request` 偶发时序抖动（112/113），单独复跑为 113/113；非产品回归。

## 4. 四份指纹（2026-12-21 实测，未部署）

| 产物 | 字节 | SHA-256 | 短 | gzip9 |
|---|---:|---|---|---:|
| `release/study-agent-harness.html` | 956,173 | `dc82ff88eef8f68d389593da459a3b9c9adbbc2c4aade679a64f90c0e588c69c` | `dc82ff88…c69c` | 218,928 |
| `release/study-agent-cloud.html` | 342,288 | `0cea45c56421a4325f3b23daec969f10503319e06c61455bdb0579416c1930eb` | `0cea45c5…30eb` | 79,439 |
| `release/study-agent.html`（legacy） | 699,675 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | `39c4d3fc…13ba` | 162,244 |
| `site/index.html` | 33,048 | `b2ac05c92b5638075f4456fe7b0c8295110bd285ac7671892d4c16f1f36c81af` | `b2ac05c9…81af` | 9,828 |

构建确定性：cloud/harness/legacy 各两次临时构建 sha 一致且与 `release/` 逐字节一致（`perf_budget` 实测）。

## 5. 截图（本地，不入库）

- 落地页 4 视口：`private/t-98/shots/landing/landing-{1440x900,1024x768,768x1024,320x640}.png`
- 离线欢迎 4 视口：`private/t-98/shots/offline/offline-entry-{1440x900,1024x768,768x1024,320x720}.png`（另有 `metrics.json`）
- 云端入口与工作台：`private/t-98/shots/cloud/cloud-t98-entry-1440.png`、`cloud-t98-entry-320.png`、`cloud-t98-workspace-1440.png`；同批 `cloud-t95-waiting-human.png`、`cloud-t95-failed-state.png`、`cloud-1440-artifacts-*.png`、`cloud-1440-export-confirm.png`、`cloud-1440-markdown-preview.png`、`cloud-1440-replay-detail.png`、`cloud-320-artifacts.png`

## 6. 遗留风险

1. **设计规格晚到且细节有差异**：`design/t-98-visual-language.md`（设计并行产出，当前在共享盘，未合入 main）中部分细节与任务卡/本实现不同：muted `#71717A`（实现按任务卡 `#6B6B76`）、按钮圆角 8px（实现 6px）、落地页 h1 24px（实现 22px）、允许弹窗单层中性阴影（实现全部无阴影）、离线欢迎机制卡改紧凑列表与入口 60px 高（实现保留双入口紧凑行、未改 DOM 结构）、云端入口状态/配额内联 DOM 重排（实现保留既有 DOM 与真实状态逻辑）。如需完全对齐 V3-AC-01～20 与 `tokens.json`/`c2-spec.md` 归档，建议另开对齐任务卡。
2. **CSS 卫生预算上调**：v3 覆盖层使重复/覆盖声明较 T-96 基线增加（web 595/1006/23、harness 607/880/26），`perf_budget` 卫生上限按新基线重设；字节/gzip 硬预算未放宽，cloud gzip9 79,439 距上限 79,449 仅 10 B，后续再加 CSS 需先压缩或清理。
3. **未做人工验收**：无真人测试（0/0）、无读屏器人工走查、无真机触屏/跨浏览器；G1 Gate 未签核。
4. **未部署**：按任务要求不部署；线上仍为 T-97 部署的 T-96 候选。部署后需按 `docs/qa/g3-landing-deploy.md §4.2` 的新指纹 curl 复核，并更新线上记录。
5. **已知 P2**：`t30a` `site-link-count-zero`（单 `data:,` favicon，无网络请求），非阻断。
