# T-99.1 键盘优先与命令面板深化记录

- 日期：2026-12-22
- 基线：`origin/main` = `52aae73`（T-99 体感指标基线）；分支 `feat/t-99-1-keyboard-palette`
- 依据：`docs/qa/t-99-metrics.md` Top 3（快捷键/可发现性）与 Top 4（命令面板偏浅）
- 范围：键盘帮助层、`/` 唤起、键位统一、命令面板补全、入口 CLS/预取；不改产品契约语义、不改共享 `src/ui/app.js/styles.css/template.html`、legacy 逐字节不变；不部署。

## 1. 实现结果

| 项 | 结果 |
|---|---|
| 全局 `?` 帮助层 | 云端 `#cloudHelp` / 离线 `#harnessHelp`，同一视觉 class（`.hp-backdrop/.hp-dialog/.hp-help-list/.help-row/.help-keys/.help-desc`）；列出真实键位：⌘K/Ctrl K、/、Enter、Shift+Enter、Ctrl/⌘+Enter、Esc、Tab/Shift+Tab、?、↑↓←→/Home/End；输入框聚焦时不触发；`Esc` 关闭并把焦点还给打开前控件（无有效控件回退命令按钮）；`Tab` 循环焦点 |
| 输入框 `/` 唤起 | 云端 `#cloudQuestion` / 离线 `#questionInput`：仅当值为空、非 Shift、非输入法组合（`isComposing`/keyCode 229）、非 Ctrl/Meta/Alt 时触发，预填 `/` 并打开面板；面板过滤自动剥离前导 `/`，支持 `/help`、`/run`、`/export` 等斜杠前缀 |
| 命令面板补全 | 云端注册 14 条：开始/运行/新建/暂停/Key/隐私/工作台三页签/人工闸门/导出/查看回放/聚焦输入/快捷键帮助；离线注册 20 条：运行/暂停/演示/快速画像/新建/工作台切换/工作台四页签/闸门/导出/回放/帮助/离线隐私(禁用说明)/离线 Key(禁用说明)/单步/重置/聚焦输入/跳到主内容。每条显示快捷键列（`Enter`/`Esc`/`?`/`Ctrl/⌘+Enter`/`—`/`↵`） |
| 禁用原因 | 不可用命令仍展示但 `disabled` + `aria-disabled="true"` + `.is-disabled` + `.hp-reason`（`不可用：…`，说明为何不可用：如“需先进入工作区/未配置 Key/尚未到达人工闸门/需先完成运行/离线无需 Key”等）；可用命令排在前面，其后为“当前不可用”分组 |
| 最近使用 | 仅在页面内存数组中记录最近执行命令（最多 5 条），面板空查询时在“最近使用”分组置顶；不写 `localStorage`/`sessionStorage`（测试断言 storage 长度 0） |
| 键位统一 | 云端 `#cloudQuestion` `Enter` 运行（按钮可用时触发，不可用时阻止默认并保持安全提示）、`Shift+Enter` 换行；云端/离线人工闸门 `Ctrl/⌘+Enter` 触发当前主决定确认（云端 `[data-decision-confirm]`，禁用时聚焦必填文本框；离线 `#gateConfirm`）；运行中（云端 queued/running/waiting_human、离线演示 running）`Esc` 在无浮层且工作台关闭时只暂停前端展示（云端 `state.displayPaused`、离线 `#btnPause`），不中断服务端/不重置状态/不丢进度；桌面工作台打开时 `Esc` 仍按既有语义不暂停不关闭 |
| 入口 CLS/预取 | `web/template.html` `<head>` 预取 `/api/session`（`window.__sp`），`web/app.js` `apiSession()` 优先复用并立即调用；`init()` 先应用会话，再 `setTimeout(0)` 初始化帮助/面板；固定尺寸占位：`.entry-status-inline{min-height:18px}`、`.entry-status-inline .chip{min-width:168px}`、`.entry-quota{min-width:256px}`、`#btnPrimaryAction{min-width:136px}` |
| 离线补齐方式 | 仅改 `src/ui/harness.js`（palette/help/keyboard）+ harness.css 视觉类；共享 `src/ui/app.js/styles.css/template.html` 未改；原有 Enter 运行、闸门 Ctrl/⌘+Enter 仍由共享层生效，harness 捕获层只负责 `?`、`/`、Esc 暂停与工作台/浮层判断，避免重复触发 |

## 2. 测试新增与门禁（2026-12-22 本机实跑）

- 新增 `tests/unit/t991-keyboard-palette.test.js`（2 项）：帮助层/斜杠/禁用原因/最近使用/预取/占位/同视觉静态契约；不写 storage、legacy 逐字节不变、无硬编码外网地址（DOI 解析除外）。
- `cloud_ui_smoke`：113→**118**（新增 `cloud-t991-entry-cls`、`cloud-t991-help-overlay`、`cloud-t991-slash-disabled-recent`、`cloud-t991-enter-gate-esc`；更新入口/闸门命令面板断言为 14 条含禁用原因/快捷键列/最近使用）。
- `harness-ui-selftest`：217→**221**（新增 `t991-offline-help-overlay`、`t991-offline-slash-disabled-recent`、`t991-offline-esc-pause-running`、`t991-offline-gate-ctrl-enter`；命令面板列表由“必须不滚动”调整为允许 `overflow-y:auto` 滚动以容纳 20 条命令，其余断言保留）。
- 全量：selftest **221/221**；cloud smoke **118/118**；Node **306/306**；g3 **25/25**；t30a **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；t30b **3/3**；perf_budget **ok true**；t90 **98/0/2**；t92 **115/115**；t89 **60/60**；t97 **ok true（P0/P1/P2 失败 0）**；check/privacy **0 命中**。

## 3. 入口 CLS / CTA 就绪实测（`private/t-99-1/raw/measurements.json`）

| 指标（Chrome 157/CDP，1440×900，3 次冷启动新 profile） | 云端入口 | 离线 Harness |
|---|---|---|
| 首屏可见（中位） | 96.2ms（90.2 / 96.9 / 96.2） | 190.1ms（190.1 / 188.3 / 203.4） |
| DOMContentLoaded（中位） | 85.1ms（78.2 / 85.8 / 85.1） | 200.9ms（206.5 / 186.0 / 200.9） |
| load（中位） | 89.9ms（82.2 / 89.9 / 90.2） | 203.2ms（208.8 / 188.1 / 203.2） |
| **CLS 近似**（3 次） | **0 / 1.48e-05 / 1.48e-05（中位 1.48e-05 ≤ 0.0001 达标）** | **0 / 0 / 0** |
| **CTA 就绪 − 首屏可见**（3 次） | **0.0 / 13.0 / 18.9ms（中位 13.0ms，目标 ≤10ms 未达标）** | 0ms（入口出现即启用） |

说明：已把 `/api/session` 预取前移到 `<head>` 并固定 Key/配额/CTA 占位，首轮可出现 0ms；但部分轮次浏览器在底部大脚本执行前已提交首帧，会话 Promise 微任务要等初始化后才更新按钮，故中位 13.0ms 未达到 ≤10ms。按任务要求如实记录，不通过改写测量口径或隐藏数据达标；后续若要稳定 ≤10ms 需在入口 DOM 后内联轻量会话水合（会继续增加字节，需先解决体积余量）。

## 4. 四份指纹（2026-12-22 实测，未部署）

| 产物 | 字节 | SHA-256 | gzip9 |
|---|---:|---|---:|
| `release/study-agent-harness.html` | 953,011 | `5b7295620b578cf9c82b9ca8abe3ffb958685ceabd07da4fe232840297038184` | 220,736 |
| `release/study-agent-cloud.html` | 330,586 | `c92bd312b930a7e05dab7f12fbe0a11efc960eefd436f28f246484ec21e5081b` | 79,419 |
| `release/study-agent.html`（legacy） | 699,675 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | 162,244 |
| `site/index.html` | 33,854 | `83feea978ce85c847793c38dbe3059b7a916af66264832c61b647561af55344f` | 10,056 |

- 构建确定性：cloud/harness/legacy 各两次构建一致且与 `release/` 一致（perf_budget）。
- **体积风险**：cloud gzip9 79,419 / 上限 79,449，余量仅 **30 B**；未上调预算，但 T-98.1 的 2KB 余量已被本波新增 JS/CSS 消耗。后续必须清理/拆分（决策卡）后才能继续加功能。

## 5. 遗留风险与部署

1. CTA 就绪与首屏差中位 13.0ms > 10ms 目标（诚实记录）；CLS 1.48e-05 达标。
2. cloud gzip 余量 30 B，无缓冲；后续波次需先做体积清理/拆分决策。
3. SSH `root@47.114.38.125:22` 实测仍超时 → **未部署**；线上保持 T-97 部署的 T-96 候选（见 g3 §23）；部署由负责人在 SSH 恢复后执行 `--execute` 并 curl 四端。
4. 未做真人测试（0/0）、读屏器人工走查、真机/跨浏览器；G1 Gate 未签核。
5. 云端新代码为满足 gzip 硬预算对新增块做了压缩（保留现有源码契约字符串与可维护行为，但可读性低于旧代码）；后续修改该块建议先解包或迁移到可 minify 的独立构建源。
