# T-26B 红队体验与微交互自动化基线（预期红）

> 日期：2026-12-19  
> 口径：**内部自动化走查（非真人测试；非真实读屏器 NVDA/VoiceOver/JAWS/TalkBack 人工走查；非真实语音播报实测）**；不构成「读屏器验收通过」「无障碍合规」或「用户可用」证明。  
> 基线：main **`74ca1d1`**（T-25B/T-25C 已并入）；release `release/study-agent.html` **688,768 B / SHA-256 `fc781df19480cd06c71060e89cf877196bde82fb5e0016bad95cb11f43b5ab4b`**。  
> 分支：`test/t-26b-experience-baseline`（基于 `74ca1d1`）；本轮仅新增 `tests/redteam/t26a-experience-selftest.mjs` 与本文档；**未改产品代码、`scripts/`、`release/`、`design/`、`tests/unit/`、既有红队脚本**。  
> 状态：**基线（预期红）→ 门控复验（`2cb47aa`，中间态）→ 最终复验（`6724a4d`，NO-GO）→ 最终收口完成（PR #80 head `bfc3ec5`，GO）**；P0/P1 失败退出码 1；P2 记为 findings 可退出 0；768 首动作已按设计 T-26A 定稿转为硬门控 **≤1,400px**（实测 1,382px）。  
> 最终收口摘要：**0 开放 P0/P1**；`t26a` **25/26、exit 0、P0=0 / P1=0 / P2=1**（`:active` 按设计 F-T26-07 记录不修）；**g1 386/386**（P2-2 已消除：320×640 边界句 `scrollHeight=57=clientHeight`、余量 7.41px）；全部回归绿 → **可合（GO）**；详见 §9。  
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

## 7. T-26B 门控复验（PR #80 head `2cb47aa`，设计 T-26A 追加前的中间态）

> **阶段说明**：本段是**设计 P0/P1 定稿追加前的中间态**门控复验；工程 PR #80（`fix/t-26c-visual-refine`）先收敛了 3 个 P1 与 768 临时低风险项，768 首动作 260px 仅为 **provisional 观察值**，不写成最终设计口径；之后仍需等工程按设计定稿追加后再做最终复验。

- 被测：PR #80 head **`2cb47aaa2668158acae772252a21aa8ae711d251`**；release **689,761 B / `965983ffba7980e7d29af21908fe82f8f9f7e9ad7a9cca6c74b348389c23ba8a`**；`node scripts/build.mjs` 重建逐字节一致（`BUILD_IDENTICAL`）。
- 红队分支：`test/t-26b-experience-gate`（基于 `2cb47aa`，携带基线提交 + 本次同步）；仅改 `tests/redteam/`、`docs/qa/`；未改产品代码。
- 同步内容：`t26a` 增加 release 常量（689761 / `965983…ba8a`）；`t24a/g1/t19c/t20b/t21a/t22a` 同步 release 常量到真实新值；`g1` 同步 320×640 短视口新真实值（welcome padding `4px 12px`、标题 14px、引导 12px、边界 12px、streamInner `0px 12px 16px` 等）；`t21a` 同步 ≤420 闸门列标题 h2 为 13px（≥421 保持 14px）。**未删改/弱化任何断言。**

### 7.1 门控结果（增量）

```text
$ node tests/redteam/t26a-experience-selftest.mjs --report private/t26a/report.json
EXIT:0
checksPassed 22/23
failedChecks ["activeFeedbackOk"]
gating { openP0: 0, openP1: 0, openP2: 1, openP0P1: 0 }
observations [ { id: "O-T26-01", name: "768-first-action-distance", provisionalThreshold: 1400, measured: 260, status: "provisional" } ]
findings [ { id: "F-T26-01", severity: "P2", title: "active 按下态无独立反馈" } ]
```

| 项 | 基线 `74ca1d1` | 门控 `2cb47aa` | 结论 |
|---|---|---|---|
| 320×640 边界句 | `477.7–542.7`，超出 stream 底 47.9px，`inStream=false` | `432.64–490.39`，stream 底 `494.81`，**余量 4.42px**，`inStream=true`，`scrollTop=0` | **P1 关闭**（F-T26-01） |
| 320 首动作 | 1274px（320×720/640） | **1232px**（320×720/640），≤1,240 | **P1 关闭**（F-T26-02） |
| 对比度 ≥5.0 | 4.93:1「等待人工处理」，5 视口各 1 违规 | **0 违规**；全局最低 **5.19:1**（「审稿」）；禁用主按钮 **5.23:1**（`#596272` on `#e9edf3`） | **P1 关闭**（F-T26-03） |
| 768 首动作 | 1959px | **260px**（provisional，不门控） | 观察记录 O-T26-01；**非最终口径** |
| 320 按钮 | 40/40px；桌面/768 28/28px | 40/40px；桌面/768 28/28px | 保持 |
| 四/五视口溢出·裁切·重叠·字号·错误·外链 | 0 / 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 / 0 | 0 回归 |
| `:active` 独立反馈 | 无（active=hover） | 仍无（active=hover `rgb(239,246,255)`） | **P2 仍开放** |

- 其余 `t26a` 检查全部通过：320×720 与 ≥421 首屏 inStream/scrollTop0；T-25 双入口规格（≤420 与 ≥421）；focus-visible 环（6 目标）；hover；reduced-motion（每视口 286 元素 0 transition/animation、0 运行动画）；Toast 避让（快速画像/闸门/导出重叠 0）；错误 aria 恢复；弹窗焦点返回（`#btnQuickProfile`/`#btnRun`/`#btnWbToggle`）；工作台方向键/roving；去处理定位（`stickyH+8`）；长问题/长主张/宽表/折叠；标题层级；CTA。

### 7.2 回归结果

| 脚本/检查 | 结果 |
|---|---|
| `t24a-flow-visual-selftest.mjs` | **37/37、findings 0、exit 0** |
| `t19c-internal-selftest.mjs` | **12/12、exit 0** |
| `t20b-visual-selftest.mjs` | **4/4、exit 0** |
| `t21a-a11y-export-selftest.mjs` | **52/52（23 node + 28 chrome + release）、exit 0** |
| `t22a-screenreader-semantics-selftest.mjs` | **48/48、exit 0** |
| `g1-ui-chrome.redteam.mjs` | **385/386、exit 1**（唯一失败 `C.wg104-320-welcome-first-screen-order-and-entry-visible`：`boundaryTruncated`，见 F-T26-02；**未改/弱化该断言**） |
| Node | **255/255** |
| smoke | **69/69** |
| check / privacy | 本红队分支 **156 文件 0 命中**（工程 head 2cb47aa 单独 **154 文件 0 命中**；+ `t26a` 与本文档 = 156） |
| build | 重建一致：689,761 B / `965983…ba8a` |

### 7.3 门控 findings（P0/P1 与 P2 分开）

- **P0：0；P1：0 开放**（基线 3 个 P1 均已关闭并有上表实测证据）。
- **P2-1（沿用基线 F-T26-04 → 现 F-T26-01）· `:active` 按下态无独立反馈**
  - 位置：`src/ui/styles.css:88-101`（`.btn` 仍只有 `:hover`，无 `:active` 规则）。
  - 实际：5 视口 base `rgb(255,255,255)` → hover `rgb(239,246,255)` → active 仍 `rgb(239,246,255)`。
  - 建议：增加独立 `:active` 视觉反馈（并遵守 reduced-motion）；建议测试 `T26.active-feedback`。
- **P2-2（新发现）· 320×640 边界句内部 `scrollHeight 59 > clientHeight 57`（+2px），导致 g1 严格裁切代理失败**
  - 位置：`src/ui/styles.css:1053`（`@media (max-width:420px) and (max-height:680px)` 的 `.welcome-boundary{line-height:1.1;margin-top:0;padding-top:4px}`）。
  - 复现：320×640 加载页面，读取 `#welcomeBoundary` 的 `scrollWidth/scrollHeight/clientHeight` 与 rect。
  - 期望：边界句在 `#stream` 内且无内部溢出/裁切代理失败（g1 386/386）。
  - 实际：边界句 rect `432.64–490.39`、在 stream `148.38–494.81` 内（余量 4.42px）、`scrollWidth=270=clientWidth`，但 **`scrollHeight=59`、`clientHeight=57`（+2px，行高 1.1 取整）**；`overflow` 为 `visible`，文字未被实际裁切、视觉可读；g1 `C.wg104` 的 `boundaryTruncated` 代理判定为 true → g1 **385/386**。另在未隐藏滚动条（宽度 -15px 换行增加）下边界句底部会到 ~515，超出 stream 底 ~20px（真机桌面窄窗需注意；移动端 overlay scrollbar 影响较小）。
  - 建议：短视口边界句 `line-height` 调至 ≥1.15（或增加 `padding-bottom`/减少上方间距 2–4px）以消除内部 scrollHeight 溢出并给滚动条留余量；建议测试 `T26.welcome-320x640-boundary-no-internal-overflow`。
  - 说明：本项按 P2 记录（视觉未裁切、边界句仍 inStream 余量 4.42px），但 g1 严格断言未弱化、保持红；需工程修复后最终复验转绿。

## 8. T-26D 最终复验（PR #80 head `6724a4d`，rebase main `b7c2061`）

- 被测：PR #80 `fix/t-26c-visual-refine` 最终 head **`6724a4d3d5010e39a27f7b5c14880bebde525460`**（rebase 到设计合并后 main **`b7c2061`**）；release **690,397 B / `efa20456cf193412a41ea5fd527dad0cfb5197e9aa08cd7c953b51e831f4e582`**；`node scripts/build.mjs` 重建逐字节一致（`BUILD_IDENTICAL`）。
- 红队分支：`test/t-26d-experience-final`（基于 `6724a4d`）；仅改 `tests/redteam/` 与 `docs/qa/`；**未改产品代码**。
- 同步（只更新真实新值/按定稿口径补强，不弱化）：7 个脚本 release 常量 → 690397 / `efa20456…e582`；`g1` 320×640 欢迎块 spacing 同步 T-26A 定稿真实值（padding 4px 12px、标题 16px·17.6、引导 13px·14.3、边界 12px·13.2、mech 12px·13.2、entries marginBottom 0、streamInner `4px 12px 16px`）并同步 `T17.resize` 在 640 单列默认折叠；`t26a` 增加 768 硬门控（首动作 ≤1,400、主张折叠 36px/可展开/列序不变）、320×640 边界余量 ≥7px、禁用主按钮对比度 ≥5.0、输入框焦点环 outline 2px、快速画像下载前移/320×640 立即可见；`t21a` 保持 ≤420 gate h2=13px 同步。**g1 `boundaryTruncated` 断言未改。**

### 8.1 最终结果（`t26a`）

```text
$ node tests/redteam/t26a-experience-selftest.mjs --report private/t26a/report.json
EXIT:0
checksPassed 25/26
failedChecks ["activeFeedbackOk"]
gating { openP0: 0, openP1: 0, openP2: 1, openP0P1: 0 }
findings [ { id: "F-T26-01", severity: "P2", title: "active 按下态无独立反馈（设计 F-T26-07，记录不修）" } ]
```

| 项 | 实测（5 视口） | 结论 |
|---|---|---|
| 320×640 边界句 | rect `429.66–487.41`，stream 底 `494.81`，**余量 7.41px**，`inStream=true`，`scrollTop=0`；但 `scrollHeight=59 > clientHeight=57`（见 P2-2） | 余量达标；内部溢出未消除 |
| 320 首动作 | **1232px**（320×720/640）≤1,240 | 通过 |
| 对比度 | 禁用主按钮「等待人工处理」**5.31:1**（`#586172` on `#e9edf3`）；全页最低 **5.19:1**（「审稿」）；0 违规 | 通过 |
| 768 首动作 | **1382px** ≤1,400（硬门控；不再 provisional） | 通过 |
| 768 主张折叠 | 4 条默认 `open=false`、摘要 `summaryH=36`、`bodyH=0`；点击展开 `open=true`、`bodyH=198.5`；再点收起；列 DOM/视觉顺序 `claim→review→decision`、单列 `left=61`、`order=0` | 通过 |
| 320 按钮 / 桌面·768 | 320 动作与表单 40/40px；1440/1024/768 28/28px | 通过 |
| 320 双入口 | padding `4px 12px`、gap `8px`、min-height `56px`、同宽 270/270、自然高度 63.86/56、无裁切；320×720 与 ≥421 无回归 | 通过 |
| F-T26-05 下载前移 | 下载按钮在 `.dp-grid`/图表/等价表/字段概览/描述统计之前；320×640 结果态 `inViewportNow=true`（`296.6–324.6`） | 通过 |
| F-T26-06 焦点环 | 按钮/标签 + `#questionInput` / `#newCsv` / `#gateText` 均 `outline: 2px solid` 主色（8 目标/视口） | 通过 |
| `:active` | base 白 → hover/active 均 `rgb(239,246,255)` | **P2 记录（F-T26-07 不修）** |
| 5 视口全局 | 横向溢出 0、裁切 0、重叠 0、字号越界 0、对比度违规 0、console/page/log 错误 0、外链 0；reduced-motion 每视口 286 元素 0 transition/animation、0 运行动画；长问题 296/路由 241/长主张 147/宽表 4 表 4 wrap/折叠展开/标题层级/CTA 均通过 | 通过 |

### 8.2 最终回归

| 脚本/检查 | 结果 |
|---|---|
| `t24a` | **37/37、findings 0、exit 0** |
| `t19c` | **12/12、exit 0** |
| `t20b` | **4/4、exit 0** |
| `t21a` | **52/52（23 node + 28 chrome + release）、exit 0** |
| `t22a` | **48/48、exit 0** |
| `g1` | **385/386、exit 1**（唯一失败 `C.wg104-320-welcome-first-screen-order-and-entry-visible`：`boundaryTruncated`；**断言未改/未弱化**） |
| Node | **257/257** |
| smoke | **70/70** |
| check / privacy | 本红队分支 **158 文件 0 命中**（工程 head `6724a4d` 单独 **156 文件 0 命中**；+ `t26a` 与本文档 = 158） |
| build | 重建一致：690,397 B / `efa20456…e582` |

### 8.3 最终 findings（P0/P1/P2 分开）与合并判断

- **P0：0；P1：0 开放**（T-26A 4 个 P1 全部关闭；768 1,382px、320 1,232px、对比度 5.31/5.19、320×640 余量 7.41px 均有实测）。
- **P2-1（开放，设计已记录不修）· `:active` 按下态无独立反馈（设计 F-T26-07）**
  - `src/ui/styles.css:88-102` 无 `:active` 规则；hover/active 均 `rgb(239,246,255)`；按设计记录不修，保留为 P2 记录项。
- **P2-2（开放，阻塞项）· 320×640 边界句内部 `scrollHeight 59 > clientHeight 57` 未消除 → g1 385/386**
  - 位置：`src/ui/styles.css:1013`（`@media (max-width:420px)` `.welcome-boundary{font-size:12px;line-height:1.1;margin-top:0;padding-top:4px}`）。
  - 复现：320×640 加载页面，读取 `#welcomeBoundary` 的 rect / `scrollWidth` / `scrollHeight` / `clientHeight`。
  - 期望：边界句在 stream 内且无内部溢出（g1 `boundaryTruncated=false`，g1 386/386）。
  - 实际：rect `429.66–487.41`、stream `148.38–494.81`（余量 7.41px）、`scrollWidth=270=clientWidth`，但 **`scrollHeight=59`、`clientHeight=57`（+2px）**；`overflow:visible` 未实际裁切文字、视觉可读；g1 `boundaryTruncated` 代理仍判 true → **g1 385/386**。另在未隐藏滚动条（宽度 -15px 换行增加）下边界句底约 515、超出 stream ~20px（桌面窄窗需注意）。
  - 建议：≤420 `.welcome-boundary` 行高调至 ≥1.15（或增加 `padding-bottom`/减少上方间距 2–4px，并给滚动条留余量）；建议测试 `T26.welcome-320x640-boundary-no-internal-overflow`。
  - 说明：**按用户要求作为阻塞项报回；未修改/弱化 g1 断言求绿。**
- **观察（非门控）**：640×900 单列首动作 1409px（T-26A 仅定稿 768 ≤1,400；640 未定口径，仅 g1 `T17` 观察记录）；320×640 边界句内部 2px 行高溢出为阻塞项 P2-2。

### 8.4 是否可合

**当前不可合（NO-GO）**：P0/P1=0 且 t24a/t19c/t20b/t21a/t22a/Node/smoke/build 全绿、t26a 25/26（仅设计已记录不修的 P2-1），但 **P2-2 未消除导致 g1 385/386**（`C.wg104` `boundaryTruncated`）；按本轮要求 P2-2 为阻塞项。工程修复 ≤420 `.welcome-boundary` 内部行高溢出（并建议顺手给滚动条留余量）后，复验 g1 应转 **386/386**，其余断言无需改动即可转可合。

## 9. T-26D 最终收口（PR #80 head `bfc3ec5`，P2-2 已修复 → GO）

- 被测：PR #80 `fix/t-26c-visual-refine` 最终 head **`bfc3ec5e405e44dd2f5a9476281f74945ddbae05`**（rebase 到 main `b7c2061`）；release **690,692 B / `acc39e9a82fc5f826b4c77c0773a3c950a2b5c59d9524d924d9144d4ac3a6b40`**；`node scripts/build.mjs` 重建逐字节一致（`BUILD_IDENTICAL`）。
- 红队分支：`test/t-26d-experience-final` rebase 到 `bfc3ec5`；仅改 `tests/redteam/` 与 `docs/qa/`；**未改产品代码**。
- 工程修复：`src/ui/styles.css:1056-1058` 新增 `@media (max-width:420px) and (max-height:680px){ .welcome-boundary{padding-top:0;padding-bottom:4px} }`——保持 1.1 行高/盒高/首屏余量不变，仅把 4px 上内边距移至下内边距，消除内部 scrollHeight 溢出。
- 同步：7 个脚本 release 常量 → 690692 / `acc39e9a…6b40`；导出哈希常量不变（md 48,791 / `230aca6b…7254`、bundle 317,644 / `05571bf1…d3be`、quick report 15,293 / `340f7e77…784b`、dossier `fnv1a64:fbab2020f58f1630`）；断言未删改/弱化。

### 9.1 收口实测（`t26a` 25/26、exit 0）

```text
$ node tests/redteam/t26a-experience-selftest.mjs --report private/t26a/report.json
EXIT:0
checksPassed 25/26
failedChecks ["activeFeedbackOk"]
gating { openP0: 0, openP1: 0, openP2: 1, openP0P1: 0 }
findings [ { id: "F-T26-01", severity: "P2", title: "active 按下态无独立反馈（设计 F-T26-07，记录不修）" } ]
```

| 复核项 | 实测（`bfc3ec5`） | 结论 |
|---|---|---|
| 320×640 边界句 | rect `429.66–487.41`，stream 底 `494.81`，**余量 7.41px**，`inStream=true`，`scrollTop=0`；**`scrollHeight=57 = clientHeight=57`** | **P2-2 关闭** |
| 320 首动作 | **1232px**（320×720/640）≤1,240 | 通过 |
| 768 首动作 / 折叠 | **1382px ≤1,400**；4 条主张默认折叠摘要 **36px**、点击展开 `bodyH=198.5`、再点收起；列顺序 `claim→review→decision`、单列 `order=0` | 通过 |
| 对比度 | 禁用主按钮 **5.31:1**；全页最低 **5.19:1**；0 违规 | 通过 |
| 320 按钮 / 桌面·768 | 40/40px；28/28px | 通过 |
| 320 双入口 | padding `4px 12px`、gap `8px`、min-height `56px`、同宽 270/270、自然高度 63.86/56、无裁切 | 通过 |
| F-T26-05 / F-T26-06 | 下载按钮前移且 320×640 结果态立即可见；按钮/标签/输入框焦点环 `outline 2px solid` 主色（8 目标/视口） | 通过 |
| 5 视口全局 | 横向溢出 0、裁切 0、重叠 0、字号越界 0、对比度违规 0、console/page/log 错误 0、外链 0；reduced-motion 286 元素/视口 0 transition/animation、0 运行动画 | 通过 |
| `:active` | base 白 → hover/active 均 `rgb(239,246,255)` | P2 记录（F-T26-07 不修） |

### 9.2 收口回归

| 脚本/检查 | 结果 |
|---|---|
| **`g1`** | **386/386、exit 0**（`C.wg104` 通过：320×640 `boundaryTruncated=false`；断言未改） |
| `t24a` | **37/37、findings 0、exit 0** |
| `t19c` | **12/12、exit 0** |
| `t20b` | **4/4、exit 0** |
| `t21a` | **52/52（23 node + 28 chrome + release）、exit 0** |
| `t22a` | **48/48、exit 0** |
| Node | **257/257** |
| smoke | **70/70** |
| check / privacy | 本红队分支 **158 文件 0 命中**（工程 head `bfc3ec5` 单独 **156 文件 0 命中**；+ `t26a` 与本文档 = 158） |
| build | 重建一致：690,692 B / `acc39e9a…6b40` |

### 9.3 最终 findings（P0/P1/P2 分开）与不修理由

- **P0：0 开放；P1：0 开放**（T-26A 4 个 P1 全部关闭；P2-2 阻塞项已关闭）。
- **P2-1（记录不修，不阻塞合并）· `:active` 按下态无独立反馈（设计 F-T26-07）**
  - 位置：`src/ui/styles.css:88-102` 无 `:active` 规则；base 白 → hover/active 均 `rgb(239,246,255)`。
  - 不修理由：设计 T-26A 已将 F-T26-07 明确登记为「P2 记录不修」；按下期间仍有 hover 视觉反馈，无功能/可读性/可达性阻断；保留为 P2 记录项，不阻塞合入。
- **P2-2（已关闭）**：320×640 `.welcome-boundary` 内部 scrollHeight 溢出已由 `padding-top:0;padding-bottom:4px` 修复（57=57），g1 由 385 转 386。
- **观察（非门控，不阻塞）**：320×720 边界句 `scrollHeight=59 > clientHeight=57`（余量 87.41px、`overflow:visible` 未实际裁切；工程修复仅针对 `max-height:680px` 短视口，g1/设计定稿未要求 320×720 该代理）；640×900 首动作 1409px（T-26A 仅定稿 768 ≤1,400）。

### 9.4 最终合并判断

**可合（GO）**：**0 开放 P0/P1**；P2 仅 F-T26-07（设计记录不修，理由见上）；`t26a` 25/26、exit 0；**g1 386/386**；t24a/t19c/t20b/t21a/t22a/Node/smoke/build 全绿；check/privacy 0 命中。可提交 PR #80 合并（G1 Gate 签核与对外发布仍由负责人执行）。

## 10. 限制

- 内部自动化断言与真实 Chrome 检查；非真人、非真实读屏器（NVDA/VoiceOver/JAWS/TalkBack）人工走查，不构成无障碍合规或用户可用证明。
- 仅 Chrome 157.0.8103.38（Linux 容器）；未覆盖 Edge/Firefox/Safari、真实移动设备/触屏手势、高对比度/强制色、屏幕放大、语音控制；团队环境未运行 Edge（仅负责人本机记录）。
- 对比度按 5.0:1 统一阈值（含大字）；若设计对大字另有口径需另行确认。
- 768 首动作在 T-26A 定稿后已按 ≤1,400px 硬门控（实测 1,382px）；640 首动作 1,409px 仅为观察记录（T-26A 未对 640 定口径）。
- 口径：**G1 Gate 尚未签核**；结构化 5 秒/60 秒/T0-T1 保持 0/0。
