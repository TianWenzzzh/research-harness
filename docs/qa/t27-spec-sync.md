# T-27B 断言同步与先红基线

> 日期：2026-12-20  
> 口径：**内部自动化走查（非真人测试；非真实读屏器/语音实测）**；不构成「读屏器验收通过」「无障碍合规」或「用户可用」证明。  
> 基线：main **`454cf1f`**；release `release/study-agent.html` **690,692 B / SHA-256 `acc39e9a82fc5f826b4c77c0773a3c950a2b5c59d9524d924d9144d4ac3a6b40`**。  
> 分支：`test/t-27b-spec-sync`（基于 `454cf1f`）；仅改 `tests/redteam/` 与 `docs/qa/`；**未改产品代码、`scripts/`、`release/`**。  
> 状态：**T-27D 最终复验完成 → GO**（工程 PR #83 head `0cd8ad8`，release **691,985 B / `de26d17fb49793638fad48635c8a2535196d067dca7e51965496c865a582ec65`**；`t26a` **26/26、findings 0、exit 0**；`g1` **386/386**；详见 §5）。  
> 口径：**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；Edge 仅负责人本机记录，团队环境未运行 Edge。

## 1. 回填清单

| 文件 | 变更 | 说明 |
|---|---|---|
| `tests/redteam/g1-ui-chrome.redteam.mjs` | 320 首动作阈值 **1,280 → 1,240** | 4 处 320 断言：`T17.320-single-column-stacked-no-overflow-decision-present`、`T17.320-action-hit-test-and-accept-resolved-badge2`、`T17.resize-320-640-320-1440-320-claims-sync-no-blank-evidence-preserved`（`resizeClosed320`，覆盖 at320/back320/final320）、`T17.m05-close-claim-restores-320-summary-and-distance`；`at1440Ok` 仍保持 ≤1,280（其它视口口径不变）；总项数保持 **386** |
| `tests/redteam/t21a-a11y-export-selftest.mjs` | 仅注释补充依据 | main 已有 `expectedGateColH2 = parseInt(v.id, 10) <= 420 ? 13 : 14`（1440/1366/640=14px；320×640=13px）；本轮注释写明依据 `T-26A §15.11.2 / T-26C`；实现未变，**断言未改** |
| `tests/redteam/t26a-experience-selftest.mjs` | ① `activeFeedbackOk` 从 P2 记录改为**门控关闭断言**（失败按 P1 门控、exit 1；工程修后应 PASS）② 新增视口 `640×900`（t26a 视口 5→6，检查项仍 26）③ 新增待定口径断言 `P-T27-01`（320×720 边界句 `scrollHeight===clientHeight`）与 `P-T27-02`（640×900 首动作 ≤1,400），当前 `gating:false` 记录不门控（工程若采纳则在增量复验中转门控） | 320×720 边界句内部 `scrollHeight=59 > clientHeight=57`；640×900 首动作 `1409px`；二者作为 P2 待定记录，不改断言求绿 |

## 2. 口径变化

- **320 首动作**：g1 从 ≤1,280px 收紧为 **≤1,240px**（仅 320 视口；1440 等其它视口口径保持 ≤1,280px）。
- **`:active` 按下态反馈**：T-26D 中按设计 F-T26-07 记为「P2 记录不修」；T-27B 起改为**门控关闭断言**（`activeFeedbackOk` 失败 → P1 门控 → exit 1），工程修复后应 PASS，t26a 目标 **26/26**。
- **320×720 边界句内部溢出 / 640×900 首动作**：新增为待定口径断言（`pendingAssertions`，`gating:false`）：
  - `P-T27-01`：工程若把短视口 `padding-bottom` 规则扩到 ≤420 则应通过；未采纳则保持记录不门控。（T-27D：工程已采纳并修复，已转门控，见 §5）
  - `P-T27-02`：工程若采纳 640×900 首动作 ≤1,400 则转门控；未采纳则保持记录不门控。（T-27D：工程已采纳并修复，已转门控，见 §5）
- **t26a 视口**：新增 `640×900`（共 6 视口）；原有 26 项检查在 6 视口运行，检查项数量不变。

## 3. 先红基线（main `454cf1f` 实测）

### 3.1 实际结果

```text
$ node tests/redteam/g1-ui-chrome.redteam.mjs
EXIT:0
{ "ok": true, "summary": { "total": 386, "passed": 386, "failed": 0 } }
# 320 首动作实测 1232 ≤ 1240；1440/1024/768 口径未改；386 项保持

$ node tests/redteam/t21a-a11y-export-selftest.mjs
EXIT:0
{ "ok": true, "nodeChecksPassed": "23/23", "chromeChecksPassed": "28/28", "failedChecks": [], "findings": [] }
# 视口 h2：1440/1366/640=14px，320×640=13px；断言未改

$ node tests/redteam/t26a-experience-selftest.mjs --report private/t26a/report.json
EXIT:1
checksPassed 25/26
failedChecks ["activeFeedbackOk"]
gating { openP0: 0, openP1: 1, openP2: 2, openP0P1: 1 }
findings [
  { id: "F-T26-01", severity: "P1", title: "active 按下态无独立反馈（T-27B 门控关闭项；设计 F-T26-07 由记录改为需修复）" },
  { id: "F-T26-02", severity: "P2", title: "320×720 边界句内部 scrollHeight > clientHeight（待工程采纳 padding-bottom 扩至 ≤420；未采纳前记录不门控）" },
  { id: "F-T26-03", severity: "P2", title: "640×900 首动作距离 > 1,400px（待工程采纳；未采纳前记录不门控）" }
]
pendingAssertions [
  { id: "P-T27-01", name: "welcome320x720BoundaryInternal", viewport: "320x720", expected: "scrollHeight === clientHeight",
    actual: { scrollHeight: 59, clientHeight: 57, marginBottom: 87.41, inStream: true }, pass: false, gating: false },
  { id: "P-T27-02", name: "gate640FirstAction", viewport: "640x900", expected: "<= 1400", actual: 1409, pass: false, gating: false }
]

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 257  # pass 257  # fail 0

$ node scripts/privacy_scan.mjs
# 工程 main 454cf1f 基线 158 文件 0 命中；本分支 + 本文档 = 159 文件 0 命中（见 §3.3）
```

### 3.2 预期红清单（未改断言求绿）

| 预期红项 | 实际值 | 原因 / 归类 | 门控状态 |
|---|---|---|---|
| `:active` 按下态无独立反馈（`activeFeedbackOk`） | base 白 → hover/active 均 `rgb(239,246,255)` | 设计 F-T26-07 由 T-26A「记录不修」改为 T-27B「门控关闭」；`src/ui/styles.css:88-102` 仍无 `:active` 规则 | **门控 P1（失败 → exit 1）**；工程修后应 PASS |
| 320×720 边界句内部溢出（`P-T27-01`） | `scrollHeight=59`、`clientHeight=57`（+2px）；余量 87.41px、inStream=true | 工程当前只对 `max-height:680px` 短视口应用 `padding-bottom:4px`（320×640 已 57=57），320×720 仍 59/57 | **记录不门控**（待工程采纳扩至 ≤420） |
| 640×900 首动作（`P-T27-02`） | **1409px > 1,400px** | 421–1023 单列平板主张已折叠（36px 摘要），但 640 首动作仍略超 1,400；T-26A 仅定稿 768 ≤1,400 | **记录不门控**（待工程确认是否采纳 640 口径） |

> 除上述 3 项外，t26a 其余 25 项在 6 视口（含新增 640×900）均通过：320×640 边界句 57=57/余量 7.41px、320 首动作 1232、768 首动作 1382/折叠 36px/列序不变、对比度禁用 5.31/全页最低 5.19/0 违规、320 按钮 40/桌面·768 28、320 双入口规格、F-T26-05 下载前移、F-T26-06 焦点环 2px、5+1 视口 0 溢出/裁切/重叠/字号越界/错误/外链。

### 3.3 基线说明

- g1 收紧到 1,240 后仍 **386/386**（320 实测 1,232，余量 8px；1440 `at1440Ok` 保持 1,280 未改）。
- t21a 实现未变（320×640 h2=13、1440/1366/640 h2=14），**52/52**。
- t26a 新增 640×900 视口后原有 25 项均通过，仅 `activeFeedbackOk` 门控失败（预期红）；`P-T27-01`/`P-T27-02` 作为待定 P2 记录，不阻塞退出码（退出码 1 来自 active P1 门控）。
- Node 257/257；check/privacy 0 命中（本分支含本文档 159 文件）。

## 4. 验收断言（工程 PR head 后增量复验用）

- `g1`：**386/386、exit 0**；320 首动作 ≤1,240（实测 1,232）；其它视口口径不变。
- `t21a`：**52/52、exit 0**；视口 h2 14/13 不变。
- `t26a`：
  - `activeFeedbackOk` 必须 PASS；检查项 **26/26**；`openP0=0 / openP1=0`。
  - 若工程把 `padding-bottom` 规则扩至 ≤420：`P-T27-01` 应 PASS（`scrollHeight===clientHeight`），增量复验中将其转门控并记录。
  - 若工程采纳 640×900 首动作 ≤1,400：`P-T27-02` 应 PASS，增量复验中将其转门控并记录；未采纳则保持 `gating:false` 记录不门控，不阻塞。
  - 若两项均采纳并修复：`pendingAssertions` 全 pass、`findings=[]`、t26a 26/26、`openP0=openP1=openP2=0`。
- Node、check/privacy 不退化；不改产品代码/scripts/release；不删改/弱化既有断言。

## 5. 最终复验结论（T-27D，工程 PR #83 head `0cd8ad8`）

> 日期：2026-12-20  
> 被测：工程 T-27C PR #83 head **`0cd8ad8d7af564f067e6a90f50a4a798b14d6533`**；release **691,985 B / `de26d17fb49793638fad48635c8a2535196d067dca7e51965496c865a582ec65`**；`node scripts/build.mjs` 重建逐字节一致（691,985 B / `de26d17f…ec65`）。  
> 红队分支：`test/t-27d-spec-sync-final`（基于 `0cd8ad8`；含 T-27B 断言同步提交 + T-27D 最终复验提交）；仅改 `tests/redteam/` 与 `docs/qa/`；**未改产品代码、`scripts/`、`release/`**。  
> 工程采纳：① `:active` 独立按下态（`src/ui/styles.css:99-102,317,360-363`，含 reduced-motion `transform:none`）② 320×720 边界句内部 57=57（`padding-top:0;padding-bottom:4px` 扩到全部 ≤420，移除 `max-height:680px` 专用规则）③ 640×900 首动作 1,373px（`@media 421–767` 收紧 `.gate-board` 间距与 `.gate-col-head` 内边距）。

### 5.1 口径落地（门控断言）

- **`P-T27-01` 转门控**：并入 `welcomeOtherViewportsOk` —— 320×720 边界句要求 `scrollHeight === clientHeight` 且首屏余量 `marginBottom >= 7px`；其余非 320×640 视口（1440/1024/768/640）要求边界句 `scrollHeight <= clientHeight + 1`。
- **`P-T27-02` 转门控**：`gate768FirstActionOk` 扩展并更名为 `gateTabletFirstActionOk` —— 640×900 与 768×1024 首动作均须 `≤ 1,400px`。
- **`activeFeedbackOk` 保持门控 P1**：并补充「active 不改变按钮尺寸（宽高与 hover 差 <0.01px）」。
- **`reducedMotionOk` 增强**：除零 transition/animation 外，新增 reduced-motion 下 CDP 按下 `#btnLoadDemo` 的 hover/active 实测：`transform === 'none'`、宽高不变、仍有颜色/边框/阴影反馈。
- `pendingAssertions` 字段移除（两项均已转门控）；检查项总数保持 **26**。

### 5.2 最终复验结果

```text
$ node tests/redteam/t26a-experience-selftest.mjs --report private/t26a/report.json
EXIT:0
checksPassed 26/26
failedChecks []
gating { openP0: 0, openP1: 0, openP2: 0, openP0P1: 0 }
findings []

$ node tests/redteam/g1-ui-chrome.redteam.mjs
EXIT:0
summary { total: 386, passed: 386, failed: 0 }

$ node tests/redteam/t21a-a11y-export-selftest.mjs
EXIT:0
nodeChecksPassed 23/23; chromeChecksPassed 28/28; failedChecks []; findings []

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 260  # pass 260  # fail 0

$ node scripts/release_smoke.mjs
EXIT:0
summary { total: 71, passed: 71, failed: 0 }

$ node scripts/check.mjs / node scripts/privacy_scan.mjs
# 本分支 160 文件 0 命中（工程 0cd8ad8 单独 159 文件 0 命中；+ docs/qa/t27-spec-sync.md = 160）
```

| 脚本/检查 | 结果 |
|---|---|
| `g1` | **386/386、exit 0**（320 首动作阈值 1,240，实测 1,232） |
| `t26a` | **26/26、exit 0、findings 0、P0=0 / P1=0 / P2=0** |
| `t24a` | **37/37、findings 0、exit 0** |
| `t19c` | **12/12、exit 0**（Edge 本环境不可用，未运行/未编造） |
| `t20b` | **4/4、exit 0** |
| `t21a` | **52/52（23 node + 28 chrome + release）、exit 0** |
| `t22a` | **48/48、findings 0、exit 0** |
| Node | **260/260** |
| smoke | **71/71** |
| check / privacy | 本分支 **160 文件 0 命中**（`0cd8ad8` 单独 159 文件 0 命中；+ 本文档 = 160） |
| build | 重建逐字节一致：691,985 B / `de26d17fb49793638fad48635c8a2535196d067dca7e51965496c865a582ec65` |

### 5.3 复核实测值（`private/t26a/report.json`，6 视口）

| 复核项 | 实测（`0cd8ad8`） | 结论 |
|---|---|---|
| 320×640 边界句 | `scrollHeight=57 = clientHeight=57`；余量 **7.41px**；`inStream=true`、`scrollTop=0` | 通过 |
| 320×720 边界句 | `scrollHeight=57 = clientHeight=57`；余量 **87.41px**；`inStream=true`、`scrollTop=0` | **P-T27-01 关闭** |
| 640×900 首动作 | **1,373px ≤ 1,400px** | **P-T27-02 关闭** |
| 768×1024 首动作 | **1,382px ≤ 1,400px** | 通过 |
| 320 首动作 | 320×720 / 320×640 均 **1,232px ≤ 1,240px** | 通过 |
| 1440×900 三栏 | 闸门 3 列（`colsDom` 3 列）；首动作 278px；1024 首动作 307px | 通过 |
| 对比度 | 禁用主按钮「等待人工处理」**5.31:1**；全页最低 **5.19:1**；6 视口 0 违规 | 通过 |
| `:active`（正常） | hover 边框 `rgb(29,78,216)` → active `rgb(30,64,175)` + inset 阴影 + `translateY(1px)`；宽高不变（1440 `329×82.33`、640 `277×99.72`、320 `270×56`） | **关闭（F-T26-13）** |
| reduced-motion `:active` | active `transform=none`、宽高不变、边框/阴影仍变化；`runningAnimations=0`、`badTransitions=0`、`badAnimations=0`（286 元素/视口） | 通过 |
| 6 视口全局 | 横向溢出 0、裁切 0、重叠 0、字号越界 0、对比度违规 0、console/page/log 错误 0、外链 0 | 通过 |

### 5.4 最终 findings 与结论

- **P0：0 开放；P1：0 开放；P2：0 开放**（T-27B 基线 3 项预期红全部关闭：`:active` F-T26-13 已修复并保持门控；320×720 边界内部 `P-T27-01` 57=57；640×900 首动作 `P-T27-02` 1,373px）。
- **合并判断：可合（GO）** —— `t26a` 26/26、findings 0、exit 0；`g1` 386/386；t24a/t19c/t20b/t21a/t22a/Node/smoke/build 全绿；check/privacy 0 命中；未改产品代码。
- 口径不变：内部自动化（非真人测试、非真实读屏器/语音实测）；**G1 Gate 尚未签核**；结构化 5 秒/60 秒/T0-T1 保持 **0/0**；Edge 仅负责人本机记录，团队环境未运行 Edge。合并顺序与发布由负责人安排。

## 6. 限制

- 内部自动化断言与真实 Chrome 检查；非真人、非真实读屏器（NVDA/VoiceOver/JAWS/TalkBack）人工走查，不构成无障碍合规或用户可用证明。
- 仅 Chrome 157.0.8103.38（Linux 容器）；未覆盖 Edge/Firefox/Safari、真实移动设备/触屏手势、高对比度/强制色、屏幕放大、语音控制；团队环境未运行 Edge。
- 320×720 边界句内部溢出与 640×900 首动作在工程采纳前仅为非门控记录；若工程不采纳，不作为阻塞项。
- 口径：**G1 Gate 尚未签核**；结构化 5 秒/60 秒/T0-T1 保持 0/0。
