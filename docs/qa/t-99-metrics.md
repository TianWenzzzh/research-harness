# T-99 顶尖 Harness 体感指标基线（只读）

- 日期：2026-12-22
- 基线：`origin/main` = `fb2622231e2d71d0aaca11925dd201b3b0ae9f34`（T-98.1 已合并）
- 性质：**只读基线测量**；未改产品代码、测试、release/site、未部署。本文仅新增记录。
- 口径：真实 Chrome/CDP 自动化；3 次冷启动取中位数；不是真人测试、不是读屏器/真机/跨浏览器验收；不做准确率或效果承诺。
- 证据目录（本地，不入库）：`private/t-99/raw/measurements.json`、`sizes.json`、`perf_budget.json`、`measure.out`、`perf_budget.out`、`private/t-99/scripts/measure.mjs`（本次测量脚本副本）。

## 0. 测量环境

| 项 | 值 |
|---|---|
| OS / Arch | Linux 6.18.5 x86_64（容器，无桌面） |
| Node | v22.23.4 |
| 浏览器 | Google Chrome **157.0.8103.38**（`/opt/google/chrome/chrome`，headless=new + CDP） |
| 视口 | 1440×900，DPR 1（稳定性另测 1024×768 / 320×640） |
| 离线入口 | `file:///workspace/research-harness-xtqjzxux/release/study-agent-harness.html` |
| 云端入口 | 本地 `createCloudApp` + 本地 fixture `fetchImpl`（`http://127.0.0.1:<port>/cloud`；不访问真实外网/模型；`/api/session` 本地返回，Key 已配置） |
| 冷启动方法 | 每次运行启动全新 Chrome 进程 + 全新 `user-data-dir` + `Network.setCacheDisabled(true)`；连续 3 次；取中位数（括号为 3 次原始值） |
| 计时定义 | **首屏可见**：注入 rAF 轮询到入口面板可见（有宽高、非 display:none）的 `performance.now()`；**FCP**：Paint Timing `first-contentful-paint`；**DCL / load**：Navigation Timing `domContentLoadedEventEnd` / `loadEventEnd`；**CTA 可见**：主入口按钮可见时刻；**CTA 就绪**：云端按钮启用且 Key 状态为「已配置」时刻；CLS 用 `PerformanceObserver(layout-shift, hadRecentInput=false)` 累加，等待入口稳定 1.2s 后读取 |

## 1. 冷启动（3 次中位，单位 ms）

| 指标 | 离线 Harness `file://` | 云端入口 本地 HTTP |
|---|---:|---:|
| 首屏可见（入口面板） | **191.1**（191.1 / 208.1 / 190.2） | **104.6**（105.9 / 104.6 / 96.2） |
| 首屏 CTA 可见 | **191.1**（与首屏同刻） | **104.6**（与首屏同刻） |
| 首屏 CTA 可操作/就绪 | **191.1**（`#btnLoadDemo` 出现即 `disabled=false`；测量探针未单独记录 ready 时刻） | **126.0**（129.5 / 126.0 / 115.7；首屏后 +21.4ms） |
| DOMContentLoaded | **188.7**（188.7 / 205.1 / 187.7） | **91.5**（91.5 / 92.3 / 84.7） |
| load | **190.9**（190.9 / 208.0 / 190.0） | **99.7**（100.2 / 99.7 / 91.6） |
| FCP | **228**（228 / 236 / 224） | **128**（132 / 128 / 116） |

说明：
- 首屏可见是 rAF 首次检测到面板 DOM 可见的时刻，早于浏览器提交首帧的 FCP 时间戳（FCP 比首屏可见晚约 23–37ms 属本测量口径差异）；两者同时报告，避免把检测时刻当作绘制完成。
- 离线入口 191ms 中，DCL 188.7ms 占绝大部分：943KB 单文件内联脚本解析/执行完成后才渲染欢迎面板；云端入口 DCL 91.5ms、load 99.7ms、入口面板 104.6ms、Key/配额就绪 126ms。
- 云端入口在 104.6ms 已显示主 CTA（初始为「加载中…」，disabled），126.0ms 变为「开始云端研究」可点击；期间产生一次 0.00022 的布局偏移（见 §4）。

## 2. 体量

### 2.1 产物与服务端字节（gzip9，Node `zlib.gzipSync(level:9)`）

| 产物 | 总字节 | gzip9 | 内联 CSS 字节 / gzip9 | 内联 JS 字节 / gzip9 | 纯 HTML 字节 | 外部资源 |
|---|---:|---:|---:|---:|---:|---:|
| 离线 Harness `release/study-agent-harness.html` | **943,170** | **217,432** | 151,823 / 25,957 | **781,999 / 188,592**（2 段 script） | 9,299 | 0 |
| 云端 `release/study-agent-cloud.html` | **326,875** | **77,420** | 67,120 / 12,643 | 232,713 / 57,341 | 27,010 | 0 |
| 落地页 `site/index.html` | **33,824** | **10,030** | 12,580 / 3,008 | 0（无脚本） | 21,229 | 0 |
| legacy `release/study-agent.html`（对照） | 699,675 | 162,244 | 79,573 / 13,398 | 611,304 / 146,144 | 8,766 | 0 |

- 离线 JS gzip 188,592 B 占整包 gzip 的 **86.7%**；云 JS gzip 57,341 B 占 **74.1%**。
- cloud gzip9 77,420 / 上限 79,449（余量 2,029 B）；harness gzip9 217,432 / 上限 224,933；site gzip9 10,030 / 上限 12,200；legacy 逐字节不变（`39c4d3fc…13ba`）。

### 2.2 运行期 DOM / 请求 / CSS

| 指标 | 离线 Harness 入口（file://） | 云端入口（本地 HTTP） |
|---|---:|---:|
| DOM 节点数 `querySelectorAll('*')` | **329** | **443** |
| 交互元素总数（DOM 中） | 27（button 24 / link 1 / input,select,textarea 2） | 45（button 35 / link 1 / input 等 8 / summary 1） |
| 可见交互元素（1440×900） | **11** | **8** |
| 请求数（冷启动全程） | **1**（仅 Document；0 外部） | **2**（Document + `/api/session` Fetch；0 外部） |
| CSSOM 顶层规则数 `document.styleSheets[0].cssRules.length` | 1,366（shared `styles.css` + `harness.css` 合并内联） | 719 |
| 源 CSS 规则数（perf_budget 口径） | harness.css 926（另有 shared styles.css 基础层） | web/styles.css 862 |
| 重复选择器 | **506**（harness.css） | **466**（web/styles.css） |
| 声明覆盖（overriddenDeclarations） | **330** | **252** |
| `!important` | **30** | **25** |
| `:root` 块 / 裸 `outline:none` / 死 token | 1 / 0 / 0 | 1 / 0 / 0 |

说明：CSSOM 顶层规则数把 `@media`/`@container` 当 1 条；perf_budget 的 `rules` 计内部规则，故两者不同；重复/覆盖/`!important` 取 `scripts/perf_budget.mjs --json` 结果（`private/t-99/raw/perf_budget.json`）。

## 3. 交互密度

### 3.1 全局快捷键与按键分支（按代码实测清单）

| 范围 | 快捷键/路径 | 行为 | 证据（源码行） |
|---|---|---|---|
| 云端 | `Ctrl+K` / `⌘K` | 打开/收起命令面板（全局 window） | `web/app.js:4431-4440` |
| 云端 | 命令面板内 `↑/↓` `Enter` `Tab` `Esc` | 环绕选择 / 执行 / 输入↔关闭按钮 / 关闭并回焦 | `web/app.js:4405-4428` |
| 云端 | 工作台调宽手柄 `←/→`（±16，Shift ±48）`Home` `End` `Enter/Space` | 仅 ≥1200 可调；恢复默认 348 | `web/app.js:1298-1307`（文档/测试另含 `dblclick` 复位） |
| 云端 | 工作台页签 `←/→` `Home/End` | 页签环绕与首尾 | `web/app.js:4521-4529` |
| 云端 | `Esc` | 关闭导出确认/预览、Key 弹窗、侧栏/工作台抽屉；清空非空 `#evSearch` | `web/app.js:4547-4550`、`4603-4614`、`4725-4735` |
| 云端 | `Tab` | 打开面板/抽屉/弹窗时焦点陷阱；侧栏/抽屉 overlay trap | `web/app.js:4603-4609`、`4629`、`4729/4734` |
| 云端 | `#keyInput` 内 `Enter` | 检查 Key 配置状态 | `web/app.js:4628` |
| 云端 | 输入框 `#cloudQuestion` `Enter` | **未检索到 Enter 提交运行处理器**（仅按钮/命令面板触发） | `web/app.js` keydown 检索（无 `cloudQuestion` Enter） |
| 离线 | `Ctrl+K` / `⌘K` | 打开/收起 `harnessPalette` | `src/ui/harness.js:292-298` |
| 离线 | 命令面板 `↑/↓` `Enter` `Tab` `Esc` | 选择/执行/焦点/关闭 | `src/ui/harness.js:263-290` |
| 离线 | `#questionInput` `Enter`（非 Shift、非输入法组合） | 启动/继续内置演示 | `src/ui/app.js:3864-3870` |
| 离线 | `#gateText` `Ctrl/⌘+Enter` | 触发 `#gateConfirm`（若可用） | `src/ui/app.js:3871-3875` |
| 离线 | 工作台调宽 `←/→`（16/48）`Home/End` `Enter/Space` | 300–560，默认 348；双击复位 | `src/ui/harness.js:1989-1998`、`src/ui/app.js:2201-2210` |
| 离线 | 页签 `←/→` `Home/End` | 主工作台 4 页签 + 证据子页签环绕 | `src/ui/harness.js:3247-3258`、`src/ui/app.js:3805-3836` |
| 离线 | `Esc` | 关闭导出/新建弹窗、移动抽屉、闸门表单；清空非空 `#evSearch`；关闭 overlay 工作台 | `src/ui/app.js:3857-3862`、`src/ui/harness.js:3361-3389`、`1718-1735` |
| 离线 | `Tab` | 弹窗/抽屉/命令面板焦点陷阱 | `src/ui/app.js:3838-3854`、`src/ui/harness.js:285-291`、`3361-3395` |

**快捷键缺口（实测）**：两端均无 `?` 快捷键帮助、无 `/` slash 命令、无 `@` 提及/跳转、无 `Shift+Tab` 模式切换、无运行中 `Esc` 中断/暂停、无单键跳转人工闸门/导出；离线有输入框 `Enter` 运行与闸门 `Ctrl/⌘+Enter`，云端无；快捷键仅 `⌘K` 在按钮上可见，其余仅在命令面板/弹窗内显式提示或靠标题属性。

### 3.2 命令面板命令数（1440×900 入口态，CDP 实测）

| 端 | 注册命令总数（静态数组） | 入口可用命令数（实测） | 入口命令标签（实测） |
|---|---:|---:|---|
| 云端 | 11（`web/app.js:4251-4261`） | **7** | 开始云端研究、新建研究、配置模型 Key、隐私与数据流向、打开工作台·证据与主张、打开工作台·运行轨迹、打开工作台·产物 |
| 离线 | 12（`src/ui/harness.js:8-19`） | **9** | 运行/继续、载入内置演示、快速画像（本地 CSV）、新建研究、切换工作台、单步推进、重置演示、聚焦研究问题输入框、跳到主内容 |

- 云端闸门态可用命令 8 条（含运行/暂停/聚焦输入/处理人工闸门；既有 `cloud_ui_smoke` 断言）；离线运行/闸门态命令随状态增减（既有 `harness-ui-selftest` 断言 `count >= 4`）。
- 面板为纯文本包含匹配 + 高亮 + 空态提示，无参数补全、无二级菜单、无最近使用/固定项、无快捷键列（`kbd` 仅描述 `⌘K` 打开面板）、无不可用原因显示（不可用命令直接过滤掉）。

### 3.3 页签 / 工作台 / 导出 / 回放的可键盘路径

| 区域 | 可键盘路径（源码与既有自动化验证） | 体感缺口 |
|---|---|---|
| 页签 | 工作台页签 `role=tablist/role=tab`，`Tab` 进入，`←/→/Home/End` 切换且焦点随页签；证据子页签同样支持方向键；aria-selected/tabindex roving | 无数字快捷键直接切页签；`Tab` 进入后需方向键，页签数 3（云端）/4（离线）+ 子页签，当前页签无快捷键提示 |
| 工作台 | 桌面 ≥1200 有 `role=separator` 调宽手柄，方向键/Home/End/Enter/Space、双击复位；≤1023 抽屉 `Tab` 陷阱、`Esc` 关闭并回焦；命令面板可直接打开 3 个页签 | 隐藏工作台/抽屉关闭时仍保留 DOM 内大量控件（DOM 329/443 节点）；键盘用户切换页签需先聚焦 tablist；调宽只在 ≥1200 可用（1024 无宽度调节） |
| 导出 | 导出按钮 → 确认弹窗（焦点陷阱、`Esc` 关闭、关闭/确认后焦点回导出按钮）；预览弹窗支持 `Esc`/`Tab` 陷阱；离线导出错误可 `Esc` 关闭 | 无快捷键直接打开导出；需经过“打开工作台 → 产物 → 导出”或主按钮；确认弹窗步骤多、无“记住选择”快捷路径 |
| 回放 | 云端 `#btnOpenReplay` / 产物页回放卡按钮可 `Tab+Enter` 打开工作台产物页，回放详情用 `aria-expanded` 按钮展开；离线产物页回放区同样可聚焦展开 | 无独立回放快捷键、无键盘对比/逐条跳转、无回放弹窗焦点陷阱（内嵌展开），与“一键回看”体感有差距 |

### 3.4 与 Codex / Claude / DeepSeek-Harness 公开交互模式定性对照（只写差距，不抄）

> 公开资料为 2026-12-22 通过公开网页检索所得（见文末 Sources），仅用于交互模式定性差距；未安装/未实测这些产品，不引用其内部实现或品牌资产。

| 维度 | 公开可见模式（简述） | 研枢当前差距 |
|---|---|---|
| 快捷键帮助与可发现性 | Claude Code 支持 `?` 快捷键帮助、`/` 命令、`@` 提及、`!` shell 模式；快捷键可在 `~/.claude/keybindings.json` 自定义 | 研枢只有 `⌘K` 一个全局入口，无 `?` 帮助面板、无 `/`/`@` 语法、无用户键位自定义；命令面板里也无快捷键列 |
| 运行控制与安全模式 | Claude Code `Shift+Tab` 循环权限模式、`Esc` 中断生成、`Esc Esc` 回退检查点、`Ctrl+C` 取消输入；Codex CLI 有 `/plan`、`/model`、`/compact` 等 slash 命令与可配置 TUI keymap | 研枢运行中无 `Esc` 中断/取消快捷键、无模式切换（计划/审批）快捷键、无会话回退/检查点；暂停/继续只能按钮或命令面板 |
| 输入效率 | Claude Code/Codex 支持输入框直接 slash 命令、历史/恢复（`/resume`、`--resume`、`--list`）、外部编辑器 `Ctrl+G` | 研枢输入框无 `/` 命令自动补全；云端无 `Enter` 运行（离线有），两端键位不对称；无会话列表/恢复入口（只有新建/回放导出） |
| 会话与任务管理 | DeepSeek Harness CLI 公开命令以子命令/会话为中心（`chat`、`chat --resume`、`chat --list`、`--tui`、离线 `validate`/`estimate`）；Codex 有 `/new`、`/resume`、`/rename`、`/compact` | 研枢是单页工作台：新建/重跑/回放存在，但缺少“运行历史/会话恢复/重命名/压缩上下文”的键盘直达层；离线 12 命令、云端 11 命令中偏重导航与面板切换 |
| 反馈与状态提示 | 公开 CLI 以状态行/审批提示/计划模式显式反馈；命令面板通常带分组与快捷键提示 | 研枢状态 chip/闸门/焦点环较完整，但命令面板无快捷键列、无禁用原因，入口态仅 7（云）/9（离线）条可用命令，无“最近操作” |

差距结论：研枢的**焦点管理、aria、页签/调宽/弹窗键盘路径**已经较扎实；差距主要在**全局快捷键层与可发现性**（仅 1 个 `⌘K`、无帮助层/slash/模式切换/中断/可配置键位）和**会话级导航**（无历史/恢复/回退/压缩），而不是单页工作台内部的 Tab 可达性。

## 4. 稳定性

| 指标 | 离线 Harness | 云端入口 | 备注 |
|---|---|---|---|
| CLS 近似（3 次中位） | **0.0000**（0/0/0） | **0.00022**（3 次均 0.00022） | 云端仅 1 次 layout-shift（t≈130ms，值 0.00022，来自入口 Key/配额异步就绪后的文本更新）；远低于 0.1 “良好”阈值 |
| 字体回退 | `document.fonts.size=0`；无外部字体请求；computed body 字体栈 `ui-sans-serif, system-ui, -apple-system, Inter, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`；本机实际渲染字体（`CSS.getPlatformFontsForNode`）**Noto Sans CJK SC**（探测到 Bold 变体） | 同左字体栈；实际渲染 **Noto Sans CJK SC**（Regular）；`document.fonts.size=0` | Linux 容器未安装 Inter/PingFang，回退到 Noto Sans CJK SC；macOS/Windows 预期回退 PingFang/YaHei，未实测 |
| 1440 溢出（doc/body） | 0 / 0 | 0 / 0 | 测量同一页面 resize |
| 1024×768 溢出（doc/body） | **0 / 0** | **0 / 0** | 同上 |
| 320×640 溢出（doc/body） | **0 / 0** | **0 / 0** | 同上 |
| 落地页 1024 / 320 溢出 | — | — | 复核脚本 `private/t-98-1/review-fix/review-metrics.json`：1024 `doc=-15`（scrollWidth 小于 innerWidth，无横向溢出），320 `0/0` |
| console error / page exception | **0 / 0**（3 次） | **0 / 0**（3 次） | 捕获 `Runtime.consoleAPICalled` error/assert 与 `Runtime.exceptionThrown` |
| 外部网络请求 | 0 | 0 | 离线仅 file 文档；云端仅本地 Document + `/api/session` |

## 5. Top 5 体感瓶颈与建议

1. **离线首屏 JS 体量主导冷启动（离线 191ms vs 云端 105ms）**
   - 证据：离线 JS 781,999 B（gzip 188,592 B，占整包 gzip 86.7%）；DCL 188.7ms，首屏可见 191.1ms；云端 JS 232,713 B / gzip 57,341 B，首屏 104.6ms。`private/t-99/raw/sizes.json`、`measurements.json`。
   - 建议：把非首屏必需的演示数据/工作台/导出/回放逻辑从首屏同步脚本中拆出（保持单文件约束下可用 `type="application/json"` 数据块 + 首屏后 `requestIdleCallback`/点击时解析初始化）；先量化可延迟模块体积，目标首屏脚本 gzip 降 30%+。
2. **CSS 覆盖层与重复声明偏重，维护与解析成本高**
   - 证据：离线 CSS 151,823 B（gzip 25,957 B），源 harness.css 926 规则、重复选择器 506、覆盖声明 330、`!important` 30；云端 CSS 67,120 B（gzip 12,643 B），web/styles.css 862 规则、重复 466、覆盖 252、`!important` 25；cloud gzip 余量仅 2,029 B。`private/t-99/raw/perf_budget.json`、`sizes.json`。
   - 建议：继续按 T-98.1 的“清理抵消”规则治理；把 harness.css 拆为“必要覆盖层 + 可生成的基础层差异”，对 shared `styles.css` 不直接修改但减少重复选择器覆盖；云端将 `:root`/组件 token 合并进单一规则块并清理旧媒体块，目标把离线/云端重复选择器再降 25% 且保持 gzip 余量 ≥2KB。
3. **全局快捷键密度低、可发现性不足**
   - 证据：两端仅 `⌘K` 一个全局快捷键（`web/app.js:4431`、`src/ui/harness.js:292`）；无 `?` 帮助/`/` 命令/`Shift+Tab` 模式/`Esc` 中断；离线 `Enter` 运行与 `Ctrl/⌘+Enter` 闸门确认在云端缺失（`web/app.js` 无对应处理器）；快捷键仅 `⌘K` 在按钮可见。§3.1/§3.4。
   - 建议：增加 `?` 快捷键帮助浮层（列出当前状态可用键）、`/` 在输入框唤起命令面板/参数提示、云端补齐 `Enter` 运行与 `Ctrl/⌘+Enter` 闸门确认、运行态 `Esc` 暂停/中断（仅前端展示暂停，不伪造服务端取消）、命令面板显示每个命令的快捷键/别名。
4. **命令面板命令偏少且缺少上下文与快捷键提示**
   - 证据：入口实测仅云端 7 条（注册 11）、离线 9 条（注册 12）；无参数/子命令、无 recent、无快捷键列、无不可用原因；状态相关命令（运行/暂停/闸门/聚焦）在入口不可见。§3.2；`web/app.js:4251-4261`、`src/ui/harness.js:8-19`。
   - 建议：补“最近使用”、命令快捷键提示列、禁用但可见的命令与原因（如“处理人工闸门：当前未到人工闸门”）、斜杠命令快捷前缀；把导出/回放/新建/切换页签等高频动作纳入并支持直接跳转。
5. **云端入口异步态造成 CTA 就绪延迟与一次微小布局偏移；离线/云端状态呈现不对称**
   - 证据：云端首屏 104.6ms 时 CTA 仍禁用「加载中…」，126.0ms 才可用（+21.4ms）；1 次 layout-shift 0.00022（t≈130ms）；离线 CTA 首屏即可点；无 web 字体（0 自定义字体）但 Linux 实际回退 Noto Sans CJK SC，与 Inter/PingFang 设计意图存在跨平台观感差异。`measurements.json`、§1/§4。
   - 建议：为入口 Key/配额文案预留固定宽高或骨架占位（消除 shift）；将 `/api/session` 请求前移到 HTML 头部/预连接并减少等待链；为离线/云端统一输入框 `Enter` 行为与加载态文案；在 Linux/Windows 记录一次实际回退字体截图作为跨平台基线。

## 6. 未测项与限制

- 未做真机触屏、读屏器人工走查、跨浏览器（Safari/Firefox/Edge）、macOS/Windows 字体回退实测；未做真实外网/模型冷启动（云端为本地 fixture，入口只依赖本地 `/api/session`）。
- 未测量工作台/闸门/导出态的 DOM 节点数与性能（本轮为入口首屏基线；后续可补状态矩阵）。
- 对比的 Codex/Claude/DeepSeek-Harness 为公开网页资料/公开包命令的定性对照，未安装实测，不作为官方规格结论。
- 基线提交为 `fb26222`；本文件仅记录，不改变产品行为。

## Sources（公开交互模式检索，2026-12-22）

- [Claude Code cheatsheet | Claude Help Center](https://support.claude.com/en/articles/14553413-claude-code-cheatsheet)
- [Interactive mode - Claude Code Docs](https://code.claude.com/docs/en/interactive-mode#ask-btw-about-a-subagent)
- [Customize keyboard shortcuts - Claude Code Docs](https://code.claude.com/docs/en/keybindings/)
- [Codex CLI Cheatsheet](https://linuxize.com/cheatsheet/codex/codex-cheatsheet.pdf)
- [Configurable TUI Keymaps in Codex CLI](https://codex.danielvaughan.com/2026/05/06/codex-cli-configurable-tui-keymaps-custom-keyboard-shortcuts/)
- [deepseek-harness-cli · PyPI](https://pypi.org/project/deepseek-harness-cli/)
- [DeepSeek Harness | LobeHub](https://lobehub.com/mcp/tylerbuilds-deepseek-harness)
