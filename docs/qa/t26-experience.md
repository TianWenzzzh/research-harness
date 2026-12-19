# T-26B 红队体验与微交互自动化基线（预期红）

> 日期：2026-12-19  
> 口径：**内部自动化走查（非真人测试；非真实读屏器 NVDA/VoiceOver/JAWS/TalkBack 人工走查；非真实语音播报实测）**；不构成「读屏器验收通过」「无障碍合规」或「用户可用」证明。  
> 基线：main **`74ca1d1`**（T-25B/T-25C 已并入）；release `release/study-agent.html` **688,768 B / SHA-256 `fc781df19480cd06c71060e89cf877196bde82fb5e0016bad95cb11f43b5ab4b`**。  
> 分支：`test/t-26b-experience-baseline`（基于 `74ca1d1`）；本轮仅新增 `tests/redteam/t26a-experience-selftest.mjs` 与本文档；**未改产品代码、`scripts/`、`release/`、`design/`、`tests/unit/`、既有红队脚本**。  
> 状态：**基线完成（预期红）**；P0/P1 失败退出码 1；P2 记为 findings 可退出 0；768 首动作在设计 T-26A 定稿前仅作 **≤1,400px 观察记录**，不写成硬门控。  
> 口径：**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；Edge 仅负责人本机记录，团队环境未运行 Edge。

## 1. 环境

- Node **v22.23.4**；真实 Chrome/CDP **Chrome/157.0.8103.38**（headless Linux 容器；脚本支持 `CHROME_BIN`）。
- 视口（5）：`1440×900`、`1024×768`、`768×1024`、`320×720`、`320×640`。
- 输入：内置演示、真实 UCI `student-mat.csv`、确定性宽表 CSV（长中文列名/特殊字符列名）、长问题（296 字符含换行/英文/符号）、长理由（重复文本）。
- 输出：`private/t26a/report.json`；CLI 支持 `--html` / `--report`。
- 策略：`P0/P1 failures exit 1; P2 recorded as findings and exit 0; 768 first-action is provisional observation only (not gating)`。

## 2. 检查矩阵（22 项；基线 18/22 通过）

| # | 检查 | 覆盖内容 | 基线 |
|---|---|---|---|
| 1 | `welcomeT25EntriesSpecOk` | ≤420 双入口 padding `4px 12px` / gap `8px` / min-height `56px` / 同宽 / 自然高度（宽 ≥260）；≥421 保持 `12px 16px` / gap `12px` / min-height `64px` / 自然高度 | 通过 |
| 2 | `welcome320x640InStreamOk` | 320×640 标题+双入口+边界句完整在 `#stream` 内、`scrollTop=0`、不重叠、无横向溢出 | **失败 P1** |
| 3 | `welcomeOtherViewportsOk` | 320×720 与 1440/1024/768 首屏标题/双入口/边界句 inStream、`scrollTop=0`、不重叠 | 通过 |
| 4 | `gateFirstAction320Ok` | 320×720 / 320×640 首动作距离 ≤1,240px | **失败 P1** |
| 5 | `gateButtonSizesOk` | ≤420 闸门动作与表单按钮 ≥40px；1440/1024/768 保持 28px | 通过 |
| 6 | `contrast5Ok` | 5 视口关键状态可见文本对比度 ≥5.0:1、0 违规 | **失败 P1** |
| 7 | `noOverflowClipOk` | 5 视口各状态 0 横向溢出、0 裁切 | 通过 |
| 8 | `noOverlapOk` | 首屏元素、闸门列/动作按钮、弹窗按钮、工作台标签、Toast 与按钮无重叠 | 通过 |
| 9 | `typographyOk` | 可见文本字号在允许档位 | 通过 |
| 10 | `zeroErrorsExternalOk` | 0 console/page/log 错误、0 外链请求 | 通过 |
| 11 | `focusVisibleOk` | 键盘模态下 `:focus-visible` 环（按钮 outline ≥2px；输入框通过 composer focus-within 环） | 通过 |
| 12 | `hoverFeedbackOk` | hover 与基础态有可感知差异 | 通过 |
| 13 | `activeFeedbackOk` | active 按下态与 hover 有独立可感知差异 | **失败 P2** |
| 14 | `reducedMotionOk` | `prefers-reduced-motion: reduce` 下零 transition/animation、`getAnimations()=0` | 通过 |
| 15 | `toastAvoidOk` | 快速画像/导出/闸门 Toast 可见、在视口内、不遮挡关键按钮 | 通过 |
| 16 | `errorAriaRecoveryOk` | 快速画像错误 role=alert/aria-invalid/aria-describedby/焦点；输入有效后错误与 aria 清除；闸门表单禁用/提示/焦点/恢复 | 通过 |
| 17 | `modalFocusReturnOk` | 快速画像 Esc→`#btnQuickProfile`；导出 Esc→导出触发；工作台关闭→`#btnWbToggle`；`#app` inert/aria 恢复 | 通过 |
| 18 | `workbenchTabKeyboardOk` | 工作台 tab ArrowRight/ArrowLeft/End/Home 与 roving tabindex（当前 0 其余 -1） | 通过 |
| 19 | `gotoGateScrollOk` | 点「去处理」展开首条 finding，头部/标题完整可见，头部位于 sticky 摘要下 +8px（0–24px 内） | 通过 |
| 20 | `longContentOk` | 长问题输入/路由、长问题标题截断+`title` 全文+`完整研究问题`折叠展开、宽表滚动、闸门长主张、finding 展开/收起 | 通过 |
| 21 | `headingsOk` | 各状态可见标题层级无跳级、可见 h1 ≤1 | 通过 |
| 22 | `ctaPositionOk` | 首屏双入口在 stream 内、快速画像下载按钮可达、导出按钮可见 | 通过 |

**观察项（不计入 checks/findings 门控）**：`O-T26-01` 768×1024 首动作距离 **1959px**（设计 T-26A 定稿口径未回前按 ≤1,400px 观察记录，status=`provisional`）。

## 3. 基线预期红（main `74ca1d1`，P0/P1 与 P2 分开）

```text
$ node tests/redteam/t26a-experience-selftest.mjs --report private/t26a/report.json
EXIT:1
checksPassed 18/22
failedChecks [
  "welcome320x640InStreamOk",
  "gateFirstAction320Ok",
  "contrast5Ok",
  "activeFeedbackOk"
]
gating { openP0: 0, openP1: 3, openP2: 1, openP0P1: 3 }
observations [ { id: "O-T26-01", name: "768-first-action-distance", provisionalThreshold: 1400, measured: 1959, status: "provisional" } ]
```

### 3.1 P0（0 项）

无。

### 3.2 P1（3 项）

#### F-T26-01 · P1 · 320×640 首屏标题/双入口/边界句未完整进入 `#stream`
- **位置**：`src/ui/styles.css:916-1014`（`@media (max-width:420px)` welcome 规则；`.welcome-entries` 986、`.welcome-entry-btn` 987、`.welcome-boundary` 993；无短视口高度媒体查询）。
- **复现**：320×640 加载 `release/study-agent.html`，读取 `#welcomeTitle` / `#welcomeEntries` / `#welcomeBoundary` 相对 `#stream` 的 rect 与 `scrollTop`。
- **期望**：标题、双入口、边界句完整在 `#stream` 可视区内且 `scrollTop=0`、不重叠、无横向溢出。
- **实际**：`#stream` 底 `494.8125`；标题 `165.4–184.6`（inStream=true）、双入口 inStream=true（270×71.25 / 270×56.25）；**边界句 `477.7–542.7`，`inStream=false`**（底部超出 stream 可视区 **47.9px**，需滚动才能完整阅读）；`scrollTop=0`；overlaps 全 0。
- **建议修复**：在 ≤420 且短高度（如 `@media (max-width:420px) and (max-height:680px)`）压缩 welcome 上下间距/边界句换行或字号，确保边界句底部 ≤ stream 底；保持 320×720 与 ≥421 不变。
- **建议失败测试**：`T26.welcome-320x640-in-stream`（断言标题/双入口/边界句 inStream 且 `scrollTop=0`）。

#### F-T26-02 · P1 · 320 首动作距离超过 1,240px
- **位置**：`src/ui/styles.css:776,880,918`（gate-board 三列/单列/≤420 间距）；`src/ui/app.js:1372-1385`（闸门列顺序）。
- **复现**：320×720 与 320×640 加载内置演示进入人工闸门，测量首个 `[data-gate-action="accept"]` 相对 `#gateCard` 顶部距离。
- **期望**：320 首动作距离 ≤1,240px。
- **实际**：320×720 **1274px**、320×640 **1274px**（超出阈值 34px；T-25C 记录 1274px 仍 >1240）。
- **建议修复**：压缩 320 闸门审稿/主张前置信息或摘要化，使首动作 ≤1,240px；不得弱化「涉及主张」顺序与长主张可读性。
- **建议失败测试**：`T26.gate-first-action-320`。

#### F-T26-03 · P1 · 关键状态文本对比度低于 5.0:1
- **位置**：`src/ui/styles.css:100-101`（`.btn:disabled` / `.btn.primary:disabled{color:var(--muted);background:#e9edf3}`）；`src/ui/app.js:2035`（`等待人工处理` 禁用运行按钮）。
- **复现**：5 视口闸门态扫描可见文本对比度（阈值 5.0:1，含大字统一按 5.0 口径）。
- **期望**：全部可见文本对比度 ≥5.0:1，0 违规。
- **实际**：5 视口均 1 处违规：**「等待人工处理」4.93:1**（`#e9edf3` 背景 + `--muted` 文本；13px/12px）；其余状态与元素均 ≥5.0。
- **建议修复**：提高禁用主按钮文本色/背景对比至 ≥5.0:1（保持禁用态可辨识）。
- **建议失败测试**：`T26.contrast-5`。

### 3.3 P2（1 项）

#### F-T26-04 · P2 · active 按下态无独立反馈
- **位置**：`src/ui/styles.css:88-98`（`.btn` 仅 `transition:box-shadow .15s` 与 `:hover` 规则；无 `:active` 规则）。
- **复现**：CDP `mouseMoved` / `mousePressed` 到 `#btnLoadDemo`，比较基础/hover/active 的 computed 背景/边框/阴影/位移/透明度。
- **期望**：active 按下态相对 hover 有独立可感知反馈（如更深背景/边框/位移/阴影）。
- **实际**：5 视口一致：base `rgb(255,255,255)` → hover `rgb(239,246,255)` → **active 仍为 `rgb(239,246,255)`**（与 hover 相同，无按下反馈）。
- **建议修复**：为 `.btn` / 交互控件增加 `:active` 视觉反馈，并在 `prefers-reduced-motion` 下保持无 transition/animation。
- **建议失败测试**：`T26.active-feedback`。

### 3.4 观察项（非 findings，不作硬门控）

- **O-T26-01 · 768×1024 首动作距离 1959px**：设计 T-26A 定稿口径未回前按 ≤1,400px 观察记录（超出 559px）；status=`provisional`；不进入 `checks`/`findings` 门控，待设计回稿后再决定是否升级为硬断言。

## 4. 已通过基线证据（main `74ca1d1`）

- **首屏**：320×720 标题 `165.4–184.6`、双入口 `239.2–310.5 / 318.5–374.7`、边界句 `477.7–542.7` 均在 `#stream` `148.4–574.8` 内、`scrollTop=0`、overlaps 0；≥421 同样 inStream、scrollTop 0。
- **双入口规格**：320×720/640 gap `8px`、padding `4px 12px`、min-height `56px`、宽 `270/270`、自然高度 `71.25/56.25`（无固定 height、无裁切）；≥421 gap `12px`、padding `12px 16px`、min-height `64px`、同宽、自然高度。
- **按钮**：320 动作与表单 `40/40px`；1440/1024/768 动作与表单 `28/28px`。
- **微交互**：focus 环 6 目标均命中（按钮 outline 2px solid；`#questionInput` 通过 `.composer-inner:focus-within` 边框/阴影变化）；hover 有背景变化；`prefers-reduced-motion` 每视口检查 286 个元素，badTransitions=0 / badAnimations=0 / runningAnimations=0。
- **Toast 与焦点**：快速画像/闸门/导出 Toast 均 shown、视口内、与按钮重叠 0；Esc 关闭快速画像→`#btnQuickProfile`、导出→`#btnRun`、工作台关闭→`#btnWbToggle`；`#app` inert/aria 恢复。
- **错误态**：快速画像空提交 role=alert、aria-invalid=true、aria-describedby 指向错误、焦点 `#newCsv`；输入有效 CSV 后 error 消失、aria-invalid/describedby 清除；闸门空理由禁用+提示+焦点 `#gateText`，输入有效理由后启用。
- **工作台键盘**：ArrowRight→`wbtab-evidence`、ArrowLeft→`wbtab-artifacts`、End→`wbtab-trace`、Home→`wbtab-artifacts`；roving tabindex 当前 0 其余 -1；tab 重叠 0。
- **去处理定位**：5 视口首条 finding 展开、头部/标题完整可见；`headRelTop = stickyH + 8`（1440 148/140、1024 120/112、768 148/140、320 8/0）。
- **长内容/折叠**：长问题 296 字符输入与路由（241 字符）无溢出；快速画像长问题标题 33 字符截断、`title` 144 字符全文、`完整研究问题` 展开/收起正常；宽表 4 表/4 wrap 可横向滚动；闸门长主张 147 字符完整；finding 展开/收起正常。
- **全局**：5 视口 0 横向溢出、0 裁切、0 字号越界、0 重叠、0 console/page/log 错误、0 外链；标题层级无跳级且可见 h1 ≤1；CTA 位置通过。

## 5. 旧断言不退化（main `74ca1d1` 基线）

| 脚本 | 结果 |
|---|---|
| `t24a-flow-visual-selftest.mjs` | **37/37、findings 0、exit 0** |
| `t22a-screenreader-semantics-selftest.mjs` | **48/48、findings 0、exit 0** |
| `t21a-a11y-export-selftest.mjs` | **52/52（23 node + 28 chrome + release）、exit 0** |
| `g1-ui-chrome.redteam.mjs` | **386/386、exit 0** |
| `t19c-internal-selftest.mjs` | **12/12、exit 0** |
| `t20b-visual-selftest.mjs` | **4/4、exit 0** |

> 本轮未改既有脚本；其 release/导出哈希常量已与 main `74ca1d1` 一致（688,768 / `fc781d…ab4b`；md 48,791 / `230aca6b…7254`），无需同步。

## 6. CI 与第一段 PR 约束

- 第一段 PR 仅新增 `tests/redteam/t26a-experience-selftest.mjs` 与 `docs/qa/t26-experience.md`；**不含**产品代码或既有测试修改。
- `.mjs` 不参与 `npm test`（`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`）；CI 仍为 Node 全绿 + `scripts/check.mjs` + `scripts/privacy_scan.mjs`（基线 153 文件 + 新增 `t26a-experience-selftest.mjs` 与本文档 = **155 文件、0 命中**）。
- 基线预期红（P1×3、P2×1、观察 1）为设计内结果；工程 T-26B head 出来后做**增量门控复验**：只重跑 `t26a` 及受影响脚本，不同全量重复无关脚本；新 release 哈希在复验时同步真实新值。

## 7. 限制

- 内部自动化断言与真实 Chrome 检查；非真人、非真实读屏器（NVDA/VoiceOver/JAWS/TalkBack）人工走查，不构成无障碍合规或用户可用证明。
- 仅 Chrome 157.0.8103.38（Linux 容器）；未覆盖 Edge/Firefox/Safari、真实移动设备/触屏手势、高对比度/强制色、屏幕放大、语音控制；团队环境未运行 Edge（仅负责人本机记录）。
- 对比度按 5.0:1 统一阈值（含大字）；若设计对大字另有口径需另行确认。
- 768 首动作 1959px 仅为 provisional 观察记录，设计 T-26A 定稿口径未回前不作为硬门控或 finding。
- 口径：**G1 Gate 尚未签核**；结构化 5 秒/60 秒/T0-T1 保持 0/0。
