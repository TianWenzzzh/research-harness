# T-89 · 视觉与文案走查（云端增强 + 离线 Harness）

> 任务：**T-89**（产品设计 · 并行审计与规格；只写 `design/t-89-*.md`，不改产品代码、测试、`site/` 与历史设计文档）  
> 日期：2026-12-21  
> 基线：`main` `6b83fdd`（T-88 合并后；`git rev-parse origin/main` 与 `HEAD` 均为 `6b83fdd468075ca29b5017b4240a13774fcc6667`，已确认 `6b83fdd` 为 `origin/main` 祖先）  
> 性质：内部设计走查（真实 Chrome 截图 + DOM/CSS 探针），**不是真人测试**，**不构成无障碍认证或辅助技术实测**。  
> 口径：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 记录保持 **0/0**；未做真人测试；不编造用户、Session、截图或数据；不带对外绝对化口径。  
> 配套规格：[t-89-command-palette.md](t-89-command-palette.md)（云端 ⌘K 规格 + 命令面板审计清单）。

---

## 1. 方法与证据

- 浏览器：真实 Chrome **157.0.8103.38**（`/opt/google/chrome/chrome`）headless + CDP（`/workspace/research-harness-76fcbzks/private/t-89/cdp.mjs`）。截图均为 `Page.captureScreenshot` 实际 PNG，未合成、未裁剪、未修图。
- 云端：本地启动 `server/app.js` 的 `createCloudApp`，注入 fixture（OpenAlex / Crossref / arXiv / 模型 SSE 均为本地桩，**不访问真实外网与模型**）；流程与 `scripts/cloud_ui_smoke.mjs` 同源。
- 离线：直接打开 `release/study-agent-harness.html`（`file://`，只读），未重新构建、未改 `src/ui/`。
- 截图：**云端 88 张 + 离线 66 张 = 154 张**，位于 `private/t-89/shots/cloud/` 与 `private/t-89/shots/offline/`（`private/` 已被 `.gitignore` 忽略，不进仓库）。清单与每张图的视口/标题/状态/焦点/溢出指标见：
  - `private/t-89/shots/cloud/manifest.json`
  - `private/t-89/shots/offline/manifest.json`
- DOM / 样式探针：`private/t-89/audit.json`（对比度、焦点顺序、抽屉、Esc、触控尺寸、图标、枚举泄露、截断、重复标签、reduced-motion、静态 CSS 节奏/圆角/四态覆盖）。脚本：`private/t-89/capture-cloud.mjs`、`capture-offline.mjs`、`audit.mjs`（均只读产品代码）。
- 截图路径前缀（以下简写 `SHOTS-C/` = `private/t-89/shots/cloud/`，`SHOTS-O/` = `private/t-89/shots/offline/`，完整绝对路径前缀 `/workspace/research-harness-76fcbzks/`）。

---

## 2. 截图索引（真实路径）

每个状态覆盖 4 个视口后缀：`1440x900`、`1024x768`、`320x640`、`320x720`。完整列表以两个 `manifest.json` 为准；下表给出状态与命名（`{vp}` 为上述后缀）。

### 2.1 云端（88 张，`private/t-89/shots/cloud/`）

| 状态 | 文件命名 | 备注（示例绝对路径） |
|---|---|---|
| 欢迎 / 入口 | `cloud-entry-{vp}.png` | `/workspace/research-harness-76fcbzks/private/t-89/shots/cloud/cloud-entry-1440x900.png` |
| Key 弹窗 | `cloud-key-modal-{vp}.png` | 1440/1024/320×640/320×720 |
| 无 Key 入口 | `cloud-entry-nokey-{vp}.png` | 未配置 Key 的入口态 |
| Key 校验失败弹窗 | `cloud-key-modal-error-{vp}.png` | `#keyError` 可见 |
| 移动端侧栏抽屉 | `cloud-sidebar-drawer-{vp}.png` | 仅 320×640 / 320×720（23 张/移动视口） |
| 工作区空态（未运行） | `cloud-idle-{vp}.png` | 8 步全部待运行、无证据/产物 |
| 工作台空态 | `cloud-idle-wb-trace-{vp}.png`（桌面）/ `cloud-idle-wb-drawer-artifacts-{vp}.png`（移动） | 空提示 |
| 运行中 | `cloud-running-{vp}.png` | 真实流式事件推进中 |
| 暂停展示 | `cloud-paused-{vp}.png` | 前端暂停展示（服务端继续） |
| 等待人工闸门（顶部） | `cloud-gate-top-{vp}.png` | |
| 等待人工闸门（闸门卡） | `cloud-gate-card-{vp}.png` | |
| 工作台-证据 / 轨迹 | `cloud-gate-wb-evidence-{vp}.png`、`cloud-gate-wb-trace-{vp}.png`（桌面）；`cloud-wb-drawer-evidence-{vp}.png`、`cloud-wb-drawer-trace-{vp}.png`（移动） | |
| 完成（顶部 / 导出区） | `cloud-done-top-{vp}.png`、`cloud-done-export-{vp}.png` | |
| 导出完成 + 产物页签 | `cloud-exported-wb-artifacts-{vp}.png`（桌面/移动）；`cloud-exported-{vp}.png`（移动关闭抽屉） | 导出后自动打开「产物」 |
| 超长标题（运行中 / 闸门） | `cloud-longtitle-running-{vp}.png`、`cloud-longtitle-gate-{vp}.png` | 100+ 字研究问题 |
| 降级-检索为空 | `cloud-degrade-empty-{vp}.png` | fixture `retrieval: 'empty'` |
| 降级-上游 503 | `cloud-degrade-upstream-{vp}.png` | fixture `llm: 'fail', 503` |
| 降级-预算耗尽 | `cloud-degrade-budget-{vp}.png` | `CLOUD_DAILY_LLM_BUDGET_USD=0` |
| 降级-未配置 Key | `cloud-degrade-nokey-{vp}.png` | Key 校验失败后入口降级卡 |

### 2.2 离线 Harness（66 张，`private/t-89/shots/offline/`）

| 状态 | 文件命名 | 备注（示例绝对路径） |
|---|---|---|
| 欢迎 / 空态 | `offline-welcome-{vp}.png` | `/workspace/research-harness-76fcbzks/private/t-89/shots/offline/offline-welcome-1440x900.png` |
| 现有离线命令面板 | `offline-palette-{vp}.png` | `⌘K` 打开，9 条可用命令 / 4 分组 |
| 命令面板无结果 | `offline-palette-noresult-{vp}.png` | 输入 `不存在命令xyz` |
| 移动端侧栏抽屉 | `offline-sidebar-drawer-{vp}.png` | 仅移动视口 |
| 工作台空态 | `offline-wb-empty-{vp}.png` | |
| 运行中 / 暂停 | `offline-running-{vp}.png`、`offline-paused-{vp}.png` | |
| 等待人工闸门（顶部 / 闸门卡） | `offline-gate-top-{vp}.png`、`offline-gate-card-{vp}.png` | |
| 闸门态工作台 | `offline-gate-wb-{vp}.png` | |
| 可定稿（顶部 / 定稿卡） | `offline-ready-top-{vp}.png`、`offline-ready-finalize-{vp}.png` | 阻断全部接受后 |
| 导出弹窗 | `offline-export-modal-{vp}.png` | 真实导出清单 + 预览 |
| 完成（顶部 / 定稿卡） | `offline-done-top-{vp}.png`、`offline-done-finalize-{vp}.png` | 弹窗关闭后 |
| 超长标题 | `offline-longtitle-{vp}.png` | 空态输入长问题 |
| 范围守卫 / 降级提示 | `offline-degrade-route-{vp}.png` | 任意问题不可离线运行 |

---

## 3. 问题总表（按风险优先）

> 级别：P0 = 阻断核心任务/误导；P1 = 明显损害理解或关键视口可用性，应在本波修复；P2 = 一致性与打磨项。ROI = 修复收益/成本主观评估（高/中/低），供派单排序。

| ID | 级别 | 类别 | 问题 | 关键证据 | ROI |
|---|---|---|---|---|---|
| C-01 | **P1** | 布局/响应式 | 1024×768 打开工作台后顶栏横向溢出 208px、标题宽 0px；闸门两列各仅 166px、步骤名截成单字；1440 打开工作台时标题也被挤到 0–15px | `SHOTS-C/cloud-gate-wb-evidence-1024x768.png`、`cloud-gate-wb-evidence-1440x900.png`、`cloud-exported-wb-artifacts-1440x900.png`；`audit.json` cloud.gateWb1024/exported1440 | 高 |
| C-02 | **P1** | 状态一致性 | 320×640 等待闸门时主内容可视高仅 **36px**（顶栏 87 + 流程轨 288 + Composer 229）；闸门卡几乎不可见 | `SHOTS-C/cloud-gate-card-320x640.png`；`audit.json` cloud.gate320.layout | 高 |
| C-03 | **P1** | 焦点/抽屉 | 移动端抽屉打开时焦点留在背景（BODY / `#cloudQuestion`），无 inert / 焦点陷阱，Tab 可走到背景；关闭状态下离屏 `#workbench` / `#sidebar` 内按钮仍可被 Tab 聚焦（各 6 次 / 4 次） | `audit.json` cloud.entry320.closedDrawerFocus、sidebarDrawer320、wbDrawer320；`web/app.js` 801-812、2577-2587 | 高 |
| C-04 | **P1** | 文案/枚举泄露 | 主流程可见内部枚举：`FRAME/SCOUT/DESIGN/ANALYZE/DRAFT/REVIEW/HUMAN_GATE/FINALIZE`（步骤卡、`阶段：HUMAN_GATE`、`人工闸门 · HUMAN_GATE`）、事件名 `step_finished/gate_waiting/run_finished` 与 `[human_gate]`、英文 `untrusted` | `SHOTS-C/cloud-running-1440x900.png`、`cloud-gate-card-1440x900.png`、`cloud-gate-wb-trace-1440x900.png`；`audit.json` enums；`web/app.js` 991-1001、1035、1062、2140-2151 | 高 |
| C-05 | **P1** | 状态一致性 | 失败/降级态自相矛盾：顶栏「已降级」、流程卡「失败」，但最新事件写「尚未开始运行。」、8 步全「待运行」、阶段码「—」 | `SHOTS-C/cloud-degrade-empty-1440x900.png`、`cloud-degrade-empty-320x640.png`；`audit.json` cloud.degradeEmpty1440.statusTexts | 高 |
| C-06 | **P1** | 语义/状态词 | 顶栏状态 chip 在等待闸门时仍显示「已连接 · 流式」，与「运行中 / 等待人工 · 3 条阻断项待处理」并存；同一状态出现 3 套词 | `SHOTS-C/cloud-gate-card-1440x900.png`；`audit.json` cloud.gate1440.statusTexts | 中 |
| C-07 | P2 | 文案/技术词 | 可见技术标识：模型摘要「UI 模型建议（untrusted）」、证据徽标 `openalex / crossref / arxiv`、`技术详情（sourceHash 短哈希 / 检索时间）`、引用 id `ev-openalex-…` | `SHOTS-C/cloud-gate-wb-evidence-1440x900.png`、`cloud-running-1440x900.png`；`audit.json` cloud.gate1440.enums | 中 |
| C-08 | P2 | 截断/可读 | `#runMeta` 椭圆截断且无 `title`（sw 578/cw 320）；`#stageNow` 在 1024 工作台（16px）与 320 闸门（92px）截断；`#cloudTitle` 无 `title`，超长问题无法查看全文；Composer 文本域固定单行高度 | `SHOTS-C/cloud-longtitle-running-320x640.png`、`cloud-gate-wb-evidence-1024x768.png`；`audit.json` clipped | 中 |
| C-09 | P2 | 触控 | 移动端触控目标普遍 <40px：侧栏/工作台关闭 28/26、菜单 30×30、工作台按钮 34×30、页签高 34、工作台下载按钮 32、内联文字链 18–19；桌面小按钮 32 | `audit.json` cloud.entry320/gate320/exported320.targets（gate1440 36 个控件中 31 个高度 <40） | 中 |
| C-10 | P2 | 对比度/焦点 | 运行中禁用「运行」文本 4.19:1；全局 `:focus-visible` 轮廓 rgba(24,24,27,.45) 对白底约 2.92:1，`.btn.primary:focus-visible`（.35）约 2.21:1（均低于 3:1 非文本对比） | `audit.json` cloud.running1440.contrast、`web/styles.css` 759、1125；`SHOTS-C/cloud-running-1440x900.png` | 中 |
| C-11 | P2 | 图标 | 图标被 flex 压扁：`.wb-close .ico` 12×16、`.side-close .ico` 14×16；Composer 运行图标 14 属性 → 计算 13×13；其余 16×16 / 1.5 | `audit.json` cloud.gateWb1440.icons.bad、entry320.icons.bad；`web/template.html` 209、`web/styles.css` 1119 | 中 |
| C-12 | P2 | 间距/圆角/字号 | 云端间距 443 个取值中仅 21.4% 为 8 的倍数、44.7% 为 4 的倍数（离线基础样式为 48.3% / 98.6%）；圆角 19 种取值；闸门态可见 25 组字号/行高、9 档字号含 7.5/8.5/9.5/10/10.5 | `audit.json` staticCss.cloud、cloud.gate1440.fontSizes、cards | 中 |
| C-13 | P2 | 四态 | `.wb-toggle/.wb-tab/.wb-close/.icon-btn/.side-close/.modal-close/.top-privacy/.new-btn` 仅有 hover，无按压 `:active`；`:focus-visible` 仅全局规则；禁用态仅 `.btn` 覆盖 | `audit.json` staticCss.cloud.stateCoverage；`web/styles.css` 1180-1229 | 中 |
| C-14 | P2 | 重复标签 | 闸门每张发现卡含「接受修改 / 手动改写 / 写理由覆盖 / 确认接受修改」×3（业务使然，但首个动作按钮标题与折叠区要求同名 3 次）；证据卡「技术详情（sourceHash…）」×3；「隐私与数据流向」入口+顶栏+Composer ×2–3（规格要求三处，保留） | `audit.json` cloud.gate1440.dupLabels；`SHOTS-C/cloud-gate-card-1440x900.png` | 低 |
| C-15 | P2 | 控制台噪声 | 模板 `<meta http-equiv="Content-Security-Policy">` 含 `frame-ancestors 'none'`，Chrome 每次载入记 1 条「ignored when delivered via a <meta> element」错误日志（服务端响应头已有 CSP，见 `server/http/responses.js:6`，非防护缺口） | `private/t-89/shots/cloud/manifest.json` errors.log（20+ 条）；`web/template.html` 8 | 低 |
| O-01 | P2 | 对比度 | 离线运行中禁用主按钮「运行中…」2.75:1（#6B6B76 on ~#BBBBBD）；可定稿阶段码 `07` 4.42:1（#0F766E on 浅底，10px 700） | `SHOTS-O/offline-running-1440x900.png`、`offline-ready-top-1440x900.png`；`audit.json` offline.running1440/ready1440.contrast | 中 |
| O-02 | P2 | 触控 | 320×640 下离线：命令按钮 48×27.3、单步 24×27.2、工作台 74×29.2、侧栏关闭 28、工作台关闭 28、菜单 32、页签高 39.2、面板关闭 26；主运行/暂停 84×35.5 / 72×35.5 | `audit.json` offline.welcome320/palette1440.targets；`SHOTS-O/offline-welcome-320x640.png` | 中 |
| O-03 | P2 | 命令面板语义 | 离线面板无结果时输入框仍 `aria-expanded="true"`、无 `aria-live` 结果播报；`hpClose` 26×26；移动端页脚隐藏品牌只剩快捷键 | `audit.json` offline.palette1440.info/noResult、palette320.info；`src/ui/harness.js` 54-58、121-134 | 中 |
| O-04 | P2 | 可见技术词 | 离线闸门列标题可见 `02 / REVIEW`；`HUMAN_GATE` 仅出现在 `sr-only` 技术说明；`技术详情` 在闸门态重复 10 次 | `SHOTS-O/offline-gate-card-1440x900.png`；`audit.json` offline.gate1440.enums/dupLabels | 低 |
| O-05 | — | 基线自检差异 | `tests/redteam/harness-ui-selftest.mjs` 在本机（Linux Chrome 157）**144/145**，失败项 `1366-gate-rail-names`：`titleW=288 < 300`（字体回退导致测量差 12px，同屏 `topbarSw=topbarCw`、无溢出）；不影响本次设计结论，需工程/红队确认是否环境阈值 | `private/t-89/harness-ui-report.json`；`tests/redteam/harness-ui-selftest.mjs` 402 | — |

**P0：0 项**（本次走查未发现阻断核心任务或造成错误结论的 P0）。

---

## 4. 逐项证据与说明

### 4.1 白底墨色细边一致性（通过，附注）

- 云端实际计算值：`color-scheme: light`、`body` 背景 `rgb(255,255,255)`、文字 `rgb(24,24,27)`、卡片背景白 / 边框 `rgb(230,230,234) 1px`、侧栏 `#FAFAFA`；`web/styles.css:711-751` 的 wave-42 token 覆盖了早期暗色规则，最终观感为白底墨色细边，与离线 Harness 同一语言（`SHOTS-C/cloud-entry-1440x900.png` vs `SHOTS-O/offline-welcome-1440x900.png`）。
- 附注：`web/styles.css` 早期仍保留暗色变量与渐变/阴影规则（如 294-305 行的 `.btn` 渐变与阴影、`body::before` 网格），被后续 wave 覆盖但增加维护噪声；卡片圆角 16 / 闸门列 14 / 按钮 10 / 芯片 8 与 token 基本一致，但全文件存在 19 种圆角取值（见 C-12）。

### 4.2 按钮四态（hover / active / focus / disabled）

静态规则扫描（`audit.json` staticCss.cloud.stateCoverage，`web/styles.css`）：

| 控件 | hover | active（按压） | focus-visible | disabled | 证据行 |
|---|---|---|---|---|---|
| `.btn` | 有（815） | 有（816/702） | 仅全局（759） | 有（822） | 294-309, 814-822 |
| `.btn.primary` | 有（818） | 有（819） | 有（1125，alpha .35） | 有（822） | |
| `.wb-toggle` | 有（1187） | **无** | 仅全局 | 无（不适用） | 1180-1190 |
| `.wb-tab` | 有（1222） | **无** | 仅全局 | 无 | 1216-1229 |
| `.wb-close` | 有（1213） | **无** | 仅全局 | 无 | 1208-1213 |
| `.icon-btn` | 有（1006） | **无** | 仅全局 | 无 | 1005-1007 |
| `.side-close` | 有（962） | **无** | 仅全局 | 无 | 957-963 |
| `.modal-close` | 有（919） | **无** | 仅全局 | 无 | 918-919 |
| `.link-btn` | 有（824） | **无** | 有（312，solid `--primary`） | 无 | 311-312 |
| `.top-privacy` | 有（1032） | **无** | 仅全局 | 无 | 1031-1032 |
| `.new-btn` | 有（969） | **无** | 仅全局 | 无 | 969 |

- 离线对照：线下 `.btn/.btn.primary/.wb-toggle/.icon-btn` 有 `:active`（`src/ui/harness.css` 141/301/919/1301），`.link-btn` 在 harness.css 无 hover/active 显式规则，但全局 focus-visible 存在。
- 结论：hover 全覆盖；按压态与逐组件焦点样式缺失（C-13）；焦点轮廓颜色偏淡（C-10）。

### 4.3 字体 / 字号 / 行高

- 云端 `body`：`font-size: 14px; line-height: 1.5`（21px）；字体栈 `Inter, SF Pro Text, -apple-system, … "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", Arial`。仓库未内置字体（符合零外链）；Linux 截图实际回退到系统无衬线，与 Windows/macOS 字形宽度会不同（见 §6 风险）。
- 云端闸门态可见 25 组 `font-size/line-height`、9 档字号：7.5 / 8.5 / 9.5 / 10 / 10.5 / 11 / 11.5 / 12 / 13 / 14（`audit.json` cloud.gate1440.fontSizes）；同屏常见 12/18、11/16.5、10.5/15.75、9.5/14.25 等 1.5 倍行高，也有 10px/11px、12px/12px、9.5px/9.5px 等硬编码（徽标/计数）。
- 离线基础 `src/ui/styles.css` 的字号阶为 12 / 13 / 14 / 16 + 少量 10/10.5/11（`audit.json` offline.gate1440.fontSizes 以 12/19.2、12/18、12/16.2、12/18.6 为主），明显更收敛。建议云端收敛为 12 / 13 / 14 / 16 / 20（技术注记最低 11px），品牌徽标 7.5px 改为 9px 或图形化。
- 孤字：本次 154 张截图中未见单字成行孤字；已见截断见 C-08。

### 4.4 8pt 节奏

- 静态统计（`audit.json` staticCss，只统计 `padding/margin/gap` 的 px 值，不含 `0`）：

| 文件 | px 取值数 | 8 的倍数 | 4 的倍数 | 高频值 |
|---|---|---|---|---|
| `web/styles.css` | 443 | 95（21.4%） | 198（44.7%） | 8:84、6:74、10:55、4:53、12:46 |
| `src/ui/styles.css` | 625 | 302（48.3%） | 616（98.6%） | 8:269、4:197、12:117、16:23 |
| `src/ui/harness.css` | 284 | 56（19.7%） | 123（43.3%） | 8:42、6:40、4:37、10:35 |

- 结论：离线基础样式接近 4pt 网格；云端与 harness 覆盖层混合 6/10/14/18 等半阶，造成闸门卡与工作台内边距观感略不齐（C-12）。建议新增 4/8/12/16/24/32 token 并只在组件层复用，不在本轮设计文档内改实现。

### 4.5 圆角

- 云端 19 种取值：`999px`×10、`10px`×9、`12px`×7、`14px`×5、`8px`×4、`var(--radius-btn)`×4、`9px`×4、`50%`×4、`4px`×3、`11px`×3、`6px`×2、`18px`×2 等；实际卡片 16、闸门列 14、入口卡 16、工作台 0（贴边）、按钮 10（sm 10）、芯片 999/8、关闭按钮 8。
- 离线基础 20 种但以 `--radius-xs`（27 次）、8px（20）、4px（15）、6px（13）为主。
- 结论：云端主容器圆角体系统一（16/14/10/8），但存在 9/11/12/18 等过渡值；在 C-12 一并收敛为 4 / 8 / 10 / 14 / 16 / 999。

### 4.6 图标（16px / 1.5 线性）

- 离线 Harness 31 个可见 SVG 中仅品牌标（40 viewBox / 26px）与欢迎页锚线（112×28，装饰）例外；其余图标均 `viewBox 0 0 16 16`、16×16、`stroke-width 1.5`（`audit.json` offline.gate1440.icons）。
- 云端：
  - 品牌标 `viewBox 0 0 40 40`、26px（品牌资源，非功能图标，不计缺陷）。
  - `#btnCloudRun .ico`：`width="14" height="14"` 且 CSS 第 1119 行压到 `13×13` → **13×13**（模板 209 行）。
  - `#btnWbClose .ico`、`#btnSideClose .ico`：因父级 `width:26/28px` + flex 收缩，计算为 **12×16 / 14×16**（非正方、描边 1.5）→ C-11；`#btnWbClose` 模板 227 行、`#btnSideClose` 25 行。
- 结论：主体图标规格成立，需修 2 处尺寸/压缩问题（C-11，低风险）。

### 4.7 状态词与内部枚举泄露

**云端（可见文案，`audit.json` enums 上下文）：**

1. 步骤卡 `s-id` 直接显示 `FRAME / SCOUT / DESIGN / ANALYZE / DRAFT / REVIEW / HUMAN_GATE / FINALIZE`（`web/app.js:991` `s.phase || 'HUMAN_GATE'`；截图 `SHOTS-C/cloud-gate-card-1440x900.png`、`cloud-running-1440x900.png`）。ARIA 标签同样带 `阶段 1/7：FRAME 界定问题，…`（`web/app.js:995`）。
2. `#phaseChip` 显示「阶段：HUMAN_GATE / FINALIZE / FRAME」（`web/app.js:1059`）；`#stageNow` 显示「已到达人工闸门（HUMAN_GATE），等待人工决定」（`web/app.js:1035`）。
3. 闸门标题「人工闸门 · HUMAN_GATE」（`web/template.html:157`）与列头「03 / DECISION」「01 / CLAIM」「02 / REVIEW」。
4. `#latestEvent` 直接显示事件类型与 stepId：`seq 39 · gate_waiting [human_gate] · 2026/12/21 …`、`seq 56 · run_finished · …`、`seq 5 · step_finished [frame] · …`（`web/app.js:1062`、`:2151`）。
5. 轨迹日志每条显示 raw 类型 + `p.artifactId / p.type / p.action / p.findingId / p.severity / p.status`（`web/app.js:2140-2151`），如 `人工决定 override · fnd-…`（若不中文化会泄露 accept_fix 等）。
6. 模型建议摘要显示 `UI 模型建议（untrusted）`（fixture 内容，但前端未标「模型输出·未信任」中文标签；若真实模型返回 untrusted 标记位置在 `renderLlm` 的 «建议摘要»）。
7. 证据卡徽标与引用：`openalex` / `crossref` / `arxiv`、`ev-openalex-5fe0482279`、`技术详情（sourceHash 短哈希 / 检索时间）`。

**离线：** 主可见流仅 `02 / REVIEW` 列头含英文（`SHOTS-O/offline-gate-card-1440x900.png`）；`HUMAN_GATE` 仅存在于 `sr-only` 技术说明（`gateTechDesc`，aria-describedby），不属于可见泄露。

**建议映射（供工程最小改动，不改语义）：**
- 步骤码：`FRAME→界定`、`SCOUT→检索`、`DESIGN→设计`、`ANALYZE→分析`、`DRAFT→草稿`、`REVIEW→审稿`、`HUMAN_GATE→闸门`、`FINALIZE→定稿`（或直接隐藏 `s-id`，保留中文 `s-label`）。
- 事件：`step_started→阶段开始`、`step_finished→阶段完成`、`step_failed→阶段失败`、`gate_waiting→等待人工决定`、`gate_decided→人工决定已记录`、`finding_created→审稿发现`、`run_finished→运行结束`、`run_started→运行开始`、`tool_called→工具调用`、`artifact_created→产物生成`；`stepId`/`findingId` 只留在「技术详情」折叠区。
- 枚举值：`severity blocker/major/minor→阻断/重要/提示`（已有 `SEVERITY_LABEL` 可用于日志）、`action→ACTION_LABEL`、`status→已完成/失败`、`source provider→检索源：OpenAlex/Crossref/arXiv`。
- 标题：「人工闸门 · HUMAN_GATE」→「人工闸门」（`HUMAN_GATE` 只保留在技术详情/导出）。
- 列头：「01 / 主张与证据」「02 / 审稿发现」「03 / 你的决定」（与离线中文优先一致）。

### 4.8 状态词一致性

- 等待闸门时（1440）：`#cloudStatus` =「已连接 · 流式」、`#streamStateChip` =「已连接 · 流式」、`#phaseChip` =「阶段：HUMAN_GATE」、`#gateSummary` =「等待人工 · 3 条阻断项待处理」、`#composerHint` =「已到达 HUMAN_GATE：请处理审稿阻断项」、进度卡状态 =「运行中」→ 6 套并存。等待人工时主状态应改为「等待人工决定」（`RUN_STATUS_LABEL` 已有），连接状态只保留在「连接」辅助位。
- 降级为空时：顶栏「已降级」、进度卡「失败」、`latestEvent`「尚未开始运行。」、8 步「待运行」、阶段码「—」、hint「运行失败或证据不足；未显示成功」→ C-05。建议：失败阶段标 `failed`、其后标 `skipped`（渲染逻辑已有 `skipped` 分支，`web/app.js:988`，但快照 steps 未带 failed 状态）；`latestEvent` 显示降级卡标题「未检索到可核验来源」。
- 暂停展示：按钮文案在「暂停展示 ↔ 继续展示」切换、`aria-pressed` 正确、`#pauseNote` 与 `#announcer` 播报「已暂停展示，服务端仍在运行」；`#streamStateChip` 仍为「运行中 / 已连接 · 流式」属于合理（服务端未停），但建议在 `#pauseNote` 前加「前端展示」徽标以免误解。
- 离线状态词自洽：`待运行 / 运行中 · 阶段 n/7 / 已暂停 · 阶段 n/7 / 等你拍板 · n 项 / 可定稿 · 阻断已解除 / 已完成 · 档案已生成`，`audit.json` 与 `SHOTS-O/offline-*-{vp}.png` 一致。

### 4.9 重复标签

- 云端闸门每条发现卡内「接受修改 / 手动改写 / 写理由覆盖」以及展开后的「确认接受修改」重复 3 次（3 条阻断，属内容重复非组件重复）；`技术详情（sourceHash 短哈希 / 检索时间）` 每张证据卡 1 次（3 张卡 → 3 次 Tab 停留）；「隐私与数据流向」在顶栏、入口/Composer 各 1 处（产品规格要求三处，保留但建议在顶栏用图标+短词「隐私」以减压）。
- 离线：`技术详情` 在闸门态出现 10 次（每条主张/发现各有折叠）；`查看证据链` 10 次；`接受修改` 4 次。属于内容丰富度的代价，建议保持但可用 `aria-label` 补足上下文（例如「查看证据链：clm-011」）。
- 结论：无重复标题/重复按钮缺陷；C-14 为可选打磨。

### 4.10 截断 / 孤字

- `#runMeta`（`.task-meta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis }`）：1440 运行态 sw=578 / cw=320、闸门态 609/298、done 578/363；无 `title` 属性 → 运行 id / 创建时间 / 证据来源 / 状态只显示前半段（C-08）。
- `#stageNow`：1024 打开工作台 cw=16（几乎只剩「已…」）、320 闸门 cw=92 / sw=204；元素本身 `aria-hidden="true"`（信息另有 `#latestEvent`/`#gateSummary` 兜底），但视觉上仍为截断。
- `#cloudTitle`：1440 工作台打开时 cw=0（`SHOTS-C/cloud-gate-wb-evidence-1440x900.png`）、导出后打开产物页签 cw=15（仅剩首字「学」，`cloud-exported-wb-artifacts-1440x900.png`）；1024 工作台打开时 cw=0（`cloud-gate-wb-evidence-1024x768.png`）；无 `title` 属性。
- 320 超长问题：标题椭圆截断为单行（`SHOTS-C/cloud-longtitle-running-320x640.png` 显示「在葡萄牙两所中学的数学课程学生数据中，…」），正文输入域只显示前两行（文本框可内部滚动，无自适应高度）→ C-08。
- 孤字：未观察到单字成行；「学习时间与数学成绩的观察性关联如何表述？」在 1440/1024 正常单行。

### 4.11 对比度

自动扫描（`audit.json`，阈值 4.5:1 普通文本 / 3:1 大字；背景按祖先 alpha 合成）：

| 状态 | 节点数 | 最低比值 | 违规数 | 说明 |
|---|---|---|---|---|
| 云端入口 / 弹窗 / 空态 / 闸门 / 完成 / 导出 / 降级 | — | 4.70–4.97 | 0 | 正文/次级文字达标（最低为 4.70） |
| 云端运行中（1440） | — | **4.19** | 1 | 禁用态「运行」按钮文本（`rgb(112,112,122)` 13px 600）→ C-10 |
| 离线欢迎 / 暂停 / 闸门 / 导出弹窗 | — | 4.64–4.79 | 0 | |
| 离线运行中（1440） | — | **2.75** | 1 | 禁用态主按钮「运行中…」（#6B6B76 on ~#BBBBBD）→ O-01 |
| 离线可定稿（1440） | — | **4.42** | 1 | 阶段码 `07`（#0F766E on 浅底 10px 700）→ O-01 |

- 焦点轮廓：全局 `:focus-visible { outline: 2px solid rgba(24,24,27,0.45) }` 合成到白底约 **2.92:1**；`.btn.primary:focus-visible` 为 rgba(.35) 约 **2.21:1**（`web/styles.css:759,1125`）；`.link-btn:focus-visible` 为实色 `#18181B` 达标。建议统一为实色 `#18181B` 2px + 2px offset（C-10）。
- 非文本/组件边界（卡片/输入框）未做逐项 3:1 计算，属于后续如做正式审计需补测项；本报告不声明合规。

### 4.12 焦点顺序

- 云端 1440 入口 Tab 序列（`audit.json` cloud.entry1440.tabOrder）：`A.skip-link` → `#btnNewRun`（侧栏）→ `#btnPrivacyTop` → `#btnWbToggle` → `#btnOpenKeyFromStatus` → `#btnPrimaryAction` → `#btnPrivacyEntry` → 回到浏览器 UI。跳过链接可用；顺序与视觉基本一致（侧栏在 DOM 最前）；`#cloudTitle` 在 `h1`，入口卡内也有 `h1#entryTitle`（两个 h1，建议入口态仅保留一个）。
- Key 弹窗：打开焦点落 `#keyInput`；Tab 从末元素 `#btnKeyClose` 回绕到 `#btnCancel`（前向），Shift+Tab 反向回绕正确；Esc 关闭并回焦触发按钮（`audit.json` cloud.keyModal1440.trap；`web/app.js:345-436`）。
- 移动端抽屉（C-03，重点）：
  - 关闭状态：`#sidebar`（`transform: translateX(-102%)`）与 `#workbench`（`display:flex; transform: translateX(102%)`）仍在 Tab 序列内。320 入口 28 次 Tab 中 `inClosedSidebar=4`、`inClosedWorkbench=6`；可见离屏按钮 `btnSideClose`、`btnNewRun`、`btnWbClose`、`wbTabEvidence`（`audit.json` cloud.entry320.closedDrawerFocus）。`web/styles.css:1131-1135,1256-1264` 只做了位移，没有 `visibility`/`inert`/`[aria-hidden]`。
  - 打开侧栏：焦点仍在 `BODY`（未移入抽屉）；Tab 依次 `skip-link → btnSideClose → btnNewRun → btnMobileAgents（背景）→ btnPrivacyTop → btnWbToggle → btnOpenKeyFromStatus → btnPrimaryAction → btnPrivacyEntry → btnWbClose（离屏工作台）`；无 inert、无焦点陷阱；`state.sidebarOpen` 只在视觉/`aria-expanded` 同步（`web/app.js:801-816`）。Esc 关闭并回焦 `#btnMobileAgents`（通过）；遮罩点击关闭（通过）。
  - 打开工作台抽屉：焦点仍在 `#cloudQuestion`；Tab 先走背景 `btnPrivacyComposer`，再进工作台 `btnWbClose → wbTabEvidence → …`；无陷阱。Esc 关闭并回焦 `#btnWbToggle`（通过）。
  - 离线对照：`src/ui/app.js:3845-3858` 在移动端对 `#workbench` / `#sidebar` 调用 `trapTabKey`，并配合 `setInertForModal`（`src/ui/app.js:2228,2259` 设置 `inert`），`viewport` 打开时焦点入抽屉。建议云端按同样模式补齐，并在关闭抽屉时给抽屉容器加 `inert` 或 `visibility:hidden`（带过渡延迟）。
- 工作台页签：方向键左右切换并把焦点移到新页签（`web/app.js:2556-2571`），符合 tablist 预期。

### 4.13 触控目标（40–44px）

- 云端 320×640（`audit.json` cloud.entry320/gate320/exported320.targets）：
  - <40 的代表：`#btnWbClose` 26×26、`#btnSideClose` 28×28、`#btnMobileAgents` 30×30、`#btnWbToggle` 34×30（≤720 只剩图标时仍 30 高）、`.wb-tab` 63×34、工作台下载按钮 169×32 / 144×32 / 186×32（`.wb-pane .export-file .btn { min-height:32px }`，`web/styles.css:1244` 覆盖了 ≤480 的 40px 规则）、内联文字链 18–19 高。
  - 达标的：`#btnPrimaryAction` 270×42、`.btn.sm` 按钮（如接受修改）高 40（≤480 规则）。
- 离线 320×640（`audit.json` offline.welcome320/palette1440.targets）：`#btnHarnessCmd` 48×27.3、`#btnStep` 24×27.2、`#btnReset` 48×27.2、`#btnWbToggle` 74×29.2、`#btnSideClose`/`#btnWbClose` 28×28、`#btnMobileAgents` 32×32、`.wb-tab` 高 39.2、`#hpClose` 26×26、`#btnRun/#btnPause` 高 35.5。
- 结论：两端均未系统满足 40–44px 触控目标；优先修云端移动端抽屉按钮/页签/下载按钮、离线顶栏命令/工作台/关闭按钮（P2，ROI 中）。

### 4.14 reduced-motion

- 云端：`Emulation.setEmulatedMedia(prefers-reduced-motion: reduce)` 后 `btn / sidebar / workbench / scrim / toast` 的 `transition-duration` 均为 `0s`、`animation-name: none`（`audit.json` cloud.reducedMotion；规则 `web/styles.css:599-602`）。通过。
- 离线：同样 `0s / none`（`audit.json` offline.reducedMotion；`src/ui/styles.css:1098`、`src/ui/harness.css:660,822,850,877`）。通过。
- 附注：云端 `.sidebar` / `.workbench` 的位移依赖 `transition: transform`，reduced-motion 下变为瞬时切换（0s），可接受；如新增命令面板动画需遵守同一规则。

### 4.15 移动抽屉、遮罩与 Esc

| 检查 | 云端 | 离线 |
|---|---|---|
| 遮罩层 | `#scrim` z35，侧栏 z40，工作台 z45；`.show` 才可点 | 移动抽屉有独立遮罩（`src/ui/harness.css`），z-index 层级在截图中成立 |
| 点击遮罩关闭 | 通过（`cloud.sidebarDrawer320.scrimClickCloses=true`） | 通过（代码与 selftest 覆盖） |
| Esc 关闭并回焦 | 侧栏 → `#btnMobileAgents`；工作台 → `#btnWbToggle`（通过） | `closeMobileDrawers` + 焦点回触发（`src/ui/app.js:3857-3860`） |
| 焦点入抽屉 | **未实现**（焦点停留 BODY / 输入框）→ C-03 | 已实现（`trapTabKey`） |
| 背景隔离 | **未实现**（无 inert/aria-hidden）→ C-03 | `inert` + `aria-hidden` 已实现 |
| 关闭后离屏可聚焦 | **是**（Tab 进入离屏按钮）→ C-03 | 否（抽屉关闭时 inert/display 处理） |
| Key 弹窗 Esc / 焦点陷阱 | 通过 | 通过 |
| 导出弹窗 Esc | 云端无导出弹窗（导出即生成 3 文件 + 打开产物页签） | 离线 `#exportModal` Esc 关闭通过（`audit.json` offline.exportModal1440.escClosed=true），背景 inert=true，焦点 `#btnCloseModal` |
| 移动端命令入口 | **无**（见 command-palette 规格） | `#btnHarnessCmd`（⌘K）在顶栏可见 |

### 4.16 空态与错误态

- 云端空态：`SHOTS-C/cloud-idle-1440x900.png`、`cloud-idle-wb-trace-1440x900.png`、`cloud-idle-wb-drawer-artifacts-320x640.png`。工作台空提示文案明确（「运行开始后，服务端事件会按 seq 追加显示在这里。」「尚未导出。完成人工闸门后…」），通过；空工作区 5 张卡均有占位说明，无假数据。
- 云端降级：4 类降级卡在 1440/1024/320 均出现（`cloud-degrade-nokey/empty/upstream/budget-*`），按钮文案不含「离线演示」出口、技术详情可展开，通过；但状态区自相矛盾见 C-04/C-05。
- 离线降级/范围守卫：`SHOTS-O/offline-degrade-route-1440x900.png`、`-320x640.png`——"该研究问题当前离线不可运行" 卡 + 3 个出口，未见编造证据；通过。
- 离线空态：`offline-welcome-*` + `offline-wb-empty-*`；欢迎卡含 2 入口与边界说明，通过。

---

## 5. 验证与测试计数（2026-12-21，本机）

> 只读运行，未修改产品代码/测试/`site/`/历史设计文档；具体输出保存在 `private/t-89/`。

| 命令 | 结果 | 输出/证据 |
|---|---|---|
| `npm test`（unit + redteam，`node --test`） | **292/292 通过** | `1..292 / pass 292 / fail 0`（约 35.5s） |
| `npm run check` | **ok**，280 文件、privacyFindings 0、数据源 3 文件校验通过 | `scripts/check.mjs` 输出 `"ok": true` |
| `npm run privacy` | **ok**，280 文件、findings `[]` | `scripts/privacy_scan.mjs` |
| `node scripts/cloud_ui_smoke.mjs` | **46/46 通过** | `private/t-89/cloud_ui_smoke.out.json` |
| `node tests/redteam/harness-ui-selftest.mjs` | **144/145**；失败 `1366-gate-rail-names`（`titleW=288 < 300`） | `private/t-89/harness-ui-report.json`（见 O-05） |
| 本次截图脚本 `capture-cloud.mjs` | 88 张 PNG；页面无 console error / 无未捕获异常；Log 域有 CSP meta + 关闭本地服务后的重连 `ERR_CONNECTION_REFUSED` | `private/t-89/shots/cloud/manifest.json` |
| 本次截图脚本 `capture-offline.mjs` | 66 张 PNG；`console []`、`exceptions []`、`log []`、`docOverflow<=0` | `private/t-89/shots/offline/manifest.json` |
| 本次审计探针 `audit.mjs` | 完成，无脚本错误 | `private/t-89/audit.json` |

未运行：真实外网检索/模型调用、真人测试、辅助技术（读屏器）实测、`release_smoke.mjs` 全量（未涉及本次只读审计范围）。结构化 5 秒 / 60 秒 / T0–T1 记录仍为 **0/0**；G1 Gate 未签核。

---

## 6. 遗留风险与未解决项

1. **C-01 / C-02 属实现层问题，本次只出规格与证据，未改代码**：1024 工作台与 320×640 闸门的布局挤压需工程任务卡修复；在修复合入前，对外录屏/演示应避免在 1024 打开工作台、避免用 320×640 展示闸门。
2. **字体回退差异**：Linux headless Chrome 没有 Inter / PingFang / 微软雅黑，截图字形与 Windows/macOS 不同；`1366-gate-rail-names` 的 12px 差值即由此产生（O-05）。需在 Windows Chrome 复跑 `harness-ui-selftest.mjs` 核对是否恢复到 145/145，再决定是否调整阈值（阈值改动需走红队/工程，不在设计侧）。
3. **未做辅助技术实测**：焦点顺序、aria 属性、对比度均为脚本/静态检查；未做键盘-only 人工走查与辅助技术实测，不能据此声明任何合规结论。
4. **未核验真实外网/模型返回**：云端截图用 fixture；真实 OpenAlex/Crossref/arXiv 返回的标题长度、摘要、DOI 缺失分布可能触发新的截断或长文溢出，需在真实环境复拍。
5. **工作台打开后的顶栏信息取舍**是设计决策：C-01 建议在 ≥1024 打开工作台时隐藏配额/进度条/环境徽标，仅保留标题（可截断但保留 `title`）、状态、隐私与工作台按钮；或在 1024–1199 改为覆盖式抽屉。需负责人/工程确认取舍。
6. **命令面板**：云端尚无 ⌘K（见 [t-89-command-palette.md](t-89-command-palette.md)）；离线面板有 O-03 小项待工程评估，本轮不改离线。
7. **C-04 文案中文化需与测试断言同步**：`cloud_ui_smoke.mjs` 现有断言检查 `seq \d+ ·`、`HUMAN_GATE` 等字符串；任何文案修改需先改契约/测试并走红队复验（规则：不弱化测试求绿）。

---

## 7. 边界

- 只写 `design/t-89-visual-audit.md` 与 `design/t-89-command-palette.md`；未改 `web/`、`src/`、`scripts/`、`tests/`、`site/`、`release/`、`design/g3-*`、`design/t-31*`、`design/t-34*`、`design/t-56…t-88`。
- 截图与审计 JSON 位于 `private/t-89/`（已忽略，不入 Git）；截图只给路径与文字摘要，不提交原始图片。
- 口径：G1 Gate 未签核；结构化 0/0；未做真人测试；不编造用户、Session、截图或数据；本报告不构成无障碍认证或辅助技术实测结论。
