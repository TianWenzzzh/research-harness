# T-20B QA 记录与应用内视觉自检报告（内部自测 · 非真人测试）

> 日期：2026-12-18  
> 性质：**内部自测（非真人测试）**。本文为自动化 Chrome/CDP 脚本与只读核对记录，不是用户研究、不是真人走查、不是读屏器人工验收，也不能替代无障碍合规评估。  
> 角色：红队与质量（独立于工程；只写 `tests/redteam/` 与 `docs/qa/`，未修改产品代码、`scripts/`、`tests/unit/`、`design/`、`release/`）。  
> 被测对象（最终复验 R2）：PR #60 head **`33491f7a736464a0b4a519e7d96e174866c59e31`**（`fix/t-20a-ui-minors`，父 `ce3cb25`）；首轮对象 `ce3cb25` 的记录保留在 §2–§7，最终复验见 §8。  
> Release（最终）：`release/study-agent.html` **661,329 bytes / SHA-256 `2123ec22c119f3b230af345358e6b983d02ec71bb0dfcac5e077f9886c3b35eb`**（`node scripts/build.mjs` 重建字节/哈希完全一致）。首轮 `ce3cb25` 为 661,170 B / `d63feaac…e5a56`。  
> 自测脚本：`tests/redteam/t20b-visual-selftest.mjs`（新增视觉自检）、`tests/redteam/g1-ui-chrome.redteam.mjs`（386 项）、`tests/redteam/t19c-internal-selftest.mjs`（12 案例）、`tests/redteam/t18c-internal-selftest.mjs`。  
> 口径：**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；本报告不能写成“用户可用 / 无障碍合规 / 已签核”。

## 1. Edge 补测记录（负责人来源，非团队环境）

> **负责人 Windows 本地补测，非 Agent Team 沙箱环境，团队环境未复现。**

- **来源**：负责人本机 Windows 补测结果，由本次任务指令提供（「负责人本机 Windows Edge 158 补测 `release_smoke` 58/58、红队 386/386」）；**不是** Agent Team 沙箱实测，也不写成团队验证结果。
- **记录结果（按来源）**：Windows Edge 158 本机补测 `release_smoke` **58/58**、红队 **386/386**（针对对应 PR #60/release 口径，按负责人报告登记）。
- **团队环境未复现**：本 Agent Team 沙箱为 Linux 容器，无 Microsoft Edge 可执行文件；团队侧实际只在 **Google Chrome 157.0.8103.38** 上运行脚本（探针见 `docs/qa/t19c-internal-selftest.md` §1；本环境 `t19c`/`t20b` 报告 `edge.available=false`）。团队未在 Edge 中复跑 58/58 或 386/386。
- **证据边界**：负责人本机原始命令输出/截图未随本次任务传入本环境；如需归档，请负责人自行放入 `private/`（不进 Git）或提供本机日志路径/版本信息。未附原始日志前，本记录仅按“负责人报告”口径引用，不得转写为团队实测证据。
- **复跑方式（Windows Edge 本机）**：`CHROME_BIN="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" node tests/redteam/g1-ui-chrome.redteam.mjs`、`node scripts/release_smoke.mjs`；确认输出浏览器标识为 `Edg/158...`。

## 2. T-20A 断言同步（不删改、不弱化）与回归结果

### 2.1 T-20A 变更核对（只读）

- `src/ui/dossier-preview.js:223`：来源表卡片外层容器改为 `<div class="dossier-table-wrap">`，移除 `tabindex="0" role="region" aria-label="证据来源表（可滚动查看）"`；表格 `aria-label="证据来源表"`、7 个 `th scope="col"` 保留。
- `src/ui/styles.css:700-707`：导出弹窗 `#exportModal` `padding-top:32px;padding-bottom:8px`，`#exportModal .modal` `margin-top:32px;max-height:calc(100vh - 72px)`，`#exportModal:not([hidden]) ~ .toast{top:4px}`（Toast 避让）。
- `src/ui/styles.css:722-724`：`.dp-head h3{font-size:14px}`；`.dp-head h4,.dp-head h5{font-size:13px}`（工作台预览标题不高于父标题 13px）。
- `release/study-agent.html`：661,170 B / `d63feaac…e5a56`。

### 2.2 红队脚本断言同步（仅更新受影响断言，未删改/未弱化）

- `tests/redteam/g1-ui-chrome.redteam.mjs`（保持 386 项）：
  - release 常量更新为 **661,170 / `d63feaace86c6cef348b5528b2ded4005a7fbdaf84d73feba80f70a7ac1e5a56`**。
  - `T19A.browser-export-preview-bundle-truth-and-export-consistency`、`T19A.browser-320-preview-accessible-responsive-keyboard`：来源表容器按新契约断言无 `tabindex`/`role`/`aria-label`（仅 `class` 属性）、不可聚焦、无「可滚动查看」文案、仍在视口内；仍校验表格 `aria-label="证据来源表"`、7 个 `th scope="col"`、5 行逐单元格真值；图表滚动区仍 `tabindex="0" role="region" aria-label="…可横向滚动查看"`、可聚焦、可滚动；表格容器不进入 Tab 序列。
  - `C.wg105-320-toast-no-overlap-export-modal-buttons`：在上轮 `top=4px` 基础上**加强** `gap >= 8`（弹窗顶部预留净空）。
- `tests/redteam/t19c-internal-selftest.mjs`（12 案例）：
  - 预览/工作台来源表容器按新契约断言无属性（仅 `class`）、不可聚焦、无「可滚动查看」、不可滚动（卡片布局）且 `fits`；AX 断言容器不再是 `region`/无「证据来源表」名称，表格 AX 名称/语义保留；键盘路径断言 `dossier-table-wrap` 不再进入 Tab 顺序（图表滚动区仍可达）；工作台与导出弹窗一致性继续校验；同时保留 T-19A/B 真值、16 数值列、报告确定性、反写死、7 边界状态与 0 外链/报错/存储。
- 新增 `tests/redteam/t20b-visual-selftest.mjs`：1440/1366/640/320 视觉自检 + T-20A 三个 minor 逐项验证。

### 2.3 回归结果（PR #60 head `ce3cb25`）

```text
$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }   退出码 0

$ node tests/redteam/t19c-internal-selftest.mjs
{ "ok": true, "nodeOk": true, "browser": "Chrome/157.0.8103.38",
  "total": 12, "failed": 0, "failedCases": [], "edge": { "available": false } }   退出码 0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..217  # tests 217  # pass 217  # fail 0   退出码 0

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 58, "passed": 58, "failed": 0 } }   退出码 0

$ node tests/redteam/t18c-internal-selftest.mjs     # 12/12，退出码 0
$ node tests/redteam/g1-findings-repro.mjs          # 15/15，退出码 0
$ node scripts/check.mjs        # ok true, filesScanned 135, privacyFindings 0
$ node scripts/privacy_scan.mjs # ok true, filesScanned 135, findings []
$ sha256sum release/study-agent.html && stat -c '%s' release/study-agent.html
d63feaace86c6cef348b5528b2ded4005a7fbdaf84d73feba80f70a7ac1e5a56  release/study-agent.html
661170
```

## 3. 应用内视觉自检（1440/1366/640/320 · 真实 Chrome 157 CDP）

脚本：`node tests/redteam/t20b-visual-selftest.mjs`（每个视口：内置演示 → 导出弹窗预览 → 工作台预览 → 快速画像真实 UCI CSV + 7 个边界状态；报告 `private/t20b/report.json`）。  
**结果：4/4 视口核心检查通过（溢出/裁切、字号层级、焦点可见性、对比度、异常状态、T-20A minor1/2/3 全部通过）；仅 1 项 P2 视觉 finding（F-T20-01：快速画像导出 Toast 与快速画像弹窗重叠）导致脚本 `quickToastAvoidance=false`、退出码 1。**

| 检查项 | 1440×900 | 1366×768 | 640×640 | 320×640 |
|---|---|---|---|---|
| 导出弹窗预览：裁切/溢出（页面/弹窗/内容） | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| 工作台预览：裁切/溢出（页面/面板） | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| 快速画像：裁切/溢出（页面/弹窗） | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| 字号层级（预览 h2 16 / h3 14 / 分区 13；工作台 artifact h3 13 / 预览 h4 13 / 分区 h5 13；快速画像 h2 16 / h3 13 / h4 13） | 通过 | 通过 | 通过 | 通过 |
| 字号扫描（可见 HTML 文本仅 T-13 字阶 12/13/14/16，0 越界） | 通过 | 通过 | 通过 | 通过 |
| 焦点可见性（Tab 路径；`:focus-visible` + solid 2px outline；弹窗/工作台内不逃逸；焦点返回触发按钮） | 8 步通过 | 8 步通过 | 8 步通过 | 8 步通过 |
| 快速画像焦点（9 步 Tab 可达下载；表格/图表滚动区可达；提交后焦点落 `#localResultTitle` 且 outline solid；320 聚焦滚动容器 ArrowRight 后 `scrollLeft=20`） | 通过 | 通过 | 通过 | 通过（ArrowRight 生效） |
| 对比度（弹窗预览 / 工作台预览 / 快速画像；0 违规） | 5.20 / 5.20 / 5.26 | 5.20 / 5.20 / 5.26 | 5.26 / 5.23 / 5.26 | 5.26 / 5.23 / 5.26 |
| 导出 Toast 避让（top 4px、gap 26px、overlapModal/head/buttons/composer=0、role=status/live=polite/pointer-events=none） | 通过 | 通过 | 通过 | 通过 |
| 快速画像导出 Toast 避让 | **P2 重叠** | **P2 重叠** | **P2 重叠** | **P2 重叠** |
| 空/异常状态（空输入/仅表头/重复列/列数不一致/无数值列/单行/全缺失；错误 `role=alert` + 焦点回 CSV + 旧结果清除；对比度/裁切 0） | 7/7 通过 | 7/7 通过 | 7/7 通过 | 7/7 通过 |
| 0 外链 / 0 报错 / 0 存储 / 0 模型网络调用 | 通过 | 通过 | 通过 | 通过 |

- 补充：预览空态（`charts=[]`、`verificationSummary=null`、`evidenceSources=[]`）在内置演示运行时不会自然出现；其空态文案/结构由 `t19c` Node 渲染器反例与 `tests/unit/t19a-dossier-preview.test.js` 覆盖（浏览器视觉路径不伪造数据；记录为覆盖限制）。
- 图表不缩放且横向可滚动：两图表滚动区均 `tabindex=0 role=region aria-label="图表 …（内联 SVG，可横向滚动查看）"`，SVG 渲染宽度/`viewBox` 宽（760）比例为 1（未压缩），滚动容器可横向滚动；快速画像/预览均如此。

## 4. T-20A 三个 minor 逐项确认

| Minor | 结论 | 证据（head `ce3cb25`） |
|---|---|---|
| **minor1：导出弹窗 Toast 不遮挡弹窗顶部** | **关闭（verified）** | 4 视口实测导出 Toast `top=4px`、高 34px、与弹窗 `gap=26px`（≥8）、`overlapModal/Head/Buttons/Composer=0`，`role=status/aria-live=polite/pointer-events=none`，2.6s 后自动隐藏；`tests/unit/t20a-ui-minors.test.js` 另验证最坏两行 Toast 净空（32+32 ≥ 56+8）与 `max-height:calc(100vh - 72px)`（Node 217/217 通过）；`styles.css:700-707`。 |
| **minor2：工作台预览标题字号不高于父标题** | **关闭（verified）** | 4 视口实测：工作台 `.artifact-detail h3` 13px、预览 `.dp-head h4` 13px（≤13）、分区 `.dp-head/h5` 13px；导出弹窗 `.modal-head h2` 16px、预览 h3 14px、分区 13px；无字号倒置、字阶均在 12/13/14/16 允许集；预览区 `aria-label="研究档案预览"` 保留；`styles.css:722-724`。 |
| **minor3：来源表卡片容器移除无效 Tab 停靠与「可滚动查看」** | **关闭（verified）** | 导出弹窗与工作台来源表容器均只有 `class` 属性：无 `tabindex`/`role`/`aria-label`，`tabIndex=-1`、`focus()` 不生效、`scrollable=false`、`outerHTML` 无「可滚动查看」、宽度在视口内；仍保留 `table aria-label="证据来源表"` 与 7 个 `th scope="col"`、卡片布局 `display:block`；图表滚动区仍 `tabindex=0 role=region` 且可横向滚动（未误删）；Tab 序列中不再出现 `.dossier-table-wrap`；`dossier-preview.js:223`、`styles.css` 来源表卡片规则。 |

## 5. Findings（按 P0/P1/P2）

### P0（阻断）：无

### P1（严重）：无

### P2（一般/演示细节）：1 项开放

#### F-T20-01 · **P2** · 快速画像导出 Toast 与快速画像弹窗内容重叠（1440/1366/640/320 全部复现）

- **文件与行号**：
  - `src/ui/styles.css:757-762`：`.toast{position:fixed;left:50%;top:56px;...}`；
  - `src/ui/styles.css:868`（`@media` 小高度 `.toast{top:48px}`）、`905`（≤1023 `.toast{top:54px}`）、`1015`（≤420 `.toast{top:84px}`）；
  - `src/ui/styles.css:707`：仅导出弹窗有避让规则 `#exportModal:not([hidden]) ~ .toast{top:4px}`；
  - `src/ui/template.html:115-116`：`#newModal` 后紧邻 `#toast`，但无对应 `#newModal:not([hidden]) ~ .toast` 规则；
  - `src/ui/app.js:2731-2738`：`downloadQuickProfileReport()` 在快速画像弹窗仍打开时调用 `showToast('已导出画像报告（浏览器内生成）')`。
- **复现输入**：真实 Chrome 打开 `release/study-agent.html`，在 1440×900 / 1366×768 / 640×640 / 320×640 点击「快速画像（本地 CSV）」→ 粘贴任一有效 CSV（如 `score,hours\n12,3\n15,5\n18,7\n` 或真实 UCI CSV）→ 提交生成结果 → 点击「导出画像报告（Markdown）」→ 观察顶部 Toast 与 `#newModal .modal` 矩形。
- **期望 vs 实际**：
  - 期望：Toast 不覆盖快速画像弹窗内容（可参考导出弹窗的 `#exportModal:not([hidden]) ~ .toast` 避让/预留顶部净空，或弹窗打开时把 Toast 移到不重叠位置）。
  - 实际：Toast 固定在顶部，与弹窗矩形重叠，弹窗顶部到 Toast 底边间距为负：
    - 1440×900：Toast `top=56px`（rect top 55.66 / bottom 89.66），`modalTop=54`，gap **-35.66**，重叠面积约 **6,936.5 px²**；
    - 1366×768：Toast `top=48px`（47.32–81.32），`modalTop=46.08`，gap **-35.24**，重叠约 **6,936.5 px²**；
    - 640×640：Toast `top=54px`（53.32–87.32），`modalTop=38.41`，gap **-48.92**，重叠约 **6,936.5 px²**；
    - 320×640：Toast `top=84px`（82.11–134.11，两行高 52px），`modalTop=38.41`，gap **-95.7**，重叠约 **8,320 px²**。
  - 影响评估：`pointer-events:none`、2.6s 自动消失、不遮挡弹窗底部按钮/下载按钮（`overlapButtons=0`、`overlapComposer=0`），但短暂遮挡快速画像弹窗顶部内容；按演示细节定为 **P2**（非阻断、非功能性错误）。T-20A minor1 只覆盖导出弹窗，未覆盖快速画像弹窗。
- **建议补的失败测试/修复方向**（红队未改产品代码）：在 `t20b-visual-selftest.mjs` 保留 `quickToastAvoidance` 断言；工程可在 `#newModal:not([hidden]) ~ .toast` 增加与导出弹窗一致的避让/净空（或弹窗打开时统一调整 Toast 位置），并补充 `tests/unit/t20a-ui-minors.test.js` 的 `#newModal` Toast 净空测试。

### 观察（非开放 finding）

- 320@150%（T-19C 既有记录）`.dp-grid` 内容盒溢出 11px 仅落入 `.local-result` 内边距区域，实测在局部/弹窗框内无裁切、无横向滚动；T-19C 已记录并按无裁切处理，本轮不重复列为 finding。
- 来源表 `thead` 使用 1px 视觉隐藏样式保留可访问表头（`overflow:hidden;clip:rect(0 0 0 0)`），视觉自检的裁切检测已排除该 sr-only 模式；`table aria-label`/`th scope=col` 语义保留。

## 6. 验证命令与输出（PR #60 head `ce3cb25`）

```text
$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }   退出码 0

$ node tests/redteam/t19c-internal-selftest.mjs
12/12 PASS（1440/1366/640/320 × 100%/125%/150%）   退出码 0

$ node tests/redteam/t20b-visual-selftest.mjs
FAIL 1440x900/1366x768/640x640/320x640：仅 quickToastAvoidance=false（F-T20-01 P2）
t20aMinors: minor1ExportToastAvoidance=true, minor2WorkbenchHeadingHierarchy=true, minor3SourceTableWrapNotFocusable=true
其余 flags（溢出/裁切/字号/焦点/对比度/异常/0 外链/0 报错/0 存储/0 模型调用）全部 true
退出码 1（仅因 1 项 P2；报告 private/t20b/report.json）

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"   # 217/217，退出码 0
$ node scripts/release_smoke.mjs                                 # 58/58，退出码 0
$ node tests/redteam/t18c-internal-selftest.mjs                  # 12/12，退出码 0
$ node tests/redteam/g1-findings-repro.mjs                       # 15/15，退出码 0
$ node scripts/check.mjs        # ok true, filesScanned 135, privacyFindings 0
$ node scripts/privacy_scan.mjs # ok true, filesScanned 135, findings []
$ sha256sum release/study-agent.html && stat -c '%s' release/study-agent.html
d63feaace86c6cef348b5528b2ded4005a7fbdaf84d73feba80f70a7ac1e5a56  release/study-agent.html
661170
$ node scripts/build.mjs --out /tmp/t20b-rebuild.html
{ "ok": true, "bytes": 661170, "sha256": "d63feaace86c6cef348b5528b2ded4005a7fbdaf84d73feba80f70a7ac1e5a56" }
```

## 7. 结论与边界

- **T-20A 三个 minor**：minor1（导出 Toast 避让）、minor2（工作台标题字号）、minor3（来源表容器移除无效焦点/文案）均**真实关闭（verified）**；断言同步未删改/未弱化，386/386、T-19C 12/12、Node 217/217、`release_smoke` 58/58、check/privacy 全部通过。
- **视觉自检**：1440/1366/640/320 四视口的预览/工作台/快速画像在溢出与裁切、字号层级、焦点可见性、对比度、导出 Toast 避让、快捷画像异常状态均通过；**新发现 1 项 P2（F-T20-01）**：快速画像导出 Toast 与快速画像弹窗内容重叠（四视口复现），不阻断操作但需产品/工程评估是否随 T-20 修复；P0/P1 为 0。
- **Edge**：**负责人 Windows 本地补测，非 Agent Team 沙箱环境，团队环境未复现**；按负责人来源记录 Edge 158 `release_smoke` 58/58、红队 386/386；团队环境实际只在 Linux Chrome 157 上验证，未运行 Edge，未编造 Edge 结果；原始日志/截图未随任务传入。
- **口径**：本报告为**内部自测（非真人测试）**；未做读屏器/真人验收；CDP 缩放/视口模拟不等同真机；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动检查通过不等于用户可用或无障碍合规。

## 8. R2 最终复验（PR #60 head `33491f7` · F-T20-01 关闭 verified）

> 日期：2026-12-18  
> 对象：PR #60 head **`33491f7a736464a0b4a519e7d96e174866c59e31`**（父 `ce3cb25`）；release **661,329 B / SHA-256 `2123ec22c119f3b230af345358e6b983d02ec71bb0dfcac5e077f9886c3b35eb`**（`node scripts/build.mjs` 重建 661329 B / 同哈希）。  
> 红队分支 `test/t-20b-qa-visual` 已 rebase 到 `33491f7`；相对 `33491f7` 仅改 `tests/redteam/g1-ui-chrome.redteam.mjs`（仅 release 常量 2 行）与 `docs/qa/`（本报告、`g1-runtime-report.md`），产品代码 0 改动。  
> 口径：**内部自测（非真人测试）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**。

### 8.1 修复核对（只读）

- `src/ui/styles.css:708-710`：新增 `#newModal{padding-top:32px;padding-bottom:8px}`、`#newModal .modal{margin-top:32px;max-height:calc(100vh - 72px)}`、`#newModal:not([hidden]) ~ .toast{top:4px}`——与导出弹窗 `#exportModal`（`:700-707`）同构的 Toast 避让。
- `scripts/release_smoke.mjs` 新增快速画像 Toast 避让检查（58 → 59 项）；`tests/unit/t20a-ui-minors.test.js` 新增 `#newModal` 净空断言（Node 217 → 218）；release 更新为 661,329 B / `2123ec22…c3b35eb`。

### 8.2 断言更新与不弱化说明

- `tests/redteam/g1-ui-chrome.redteam.mjs`：仅更新 `T18B_RELEASE_BYTES=661329` 与 `T18B_RELEASE_SHA=2123ec22…c3b35eb`（L710-711）；386 项断言未删改、未弱化；T-20A 来源表容器与 Toast `gap >= 8` 断言原样保留。
- `tests/redteam/t19c-internal-selftest.mjs`：未改断言（仍 12 案例）。
- `tests/redteam/t20b-visual-selftest.mjs`：未改断言/阈值（仍要求 `quickToastAvoidance` 且 `overlapModal/Head/Buttons/Composer=0`、`arrowGap >= 8`、`top=4px`）；F-T20-01 关闭由真实浏览器测量证明，而非放宽断言。

### 8.3 回归结果（`33491f7`，实际输出）

```text
g1-ui-chrome.redteam.mjs   : 386/386 PASS，退出码 0（failedIds []）
t19c-internal-selftest.mjs : 12/12 PASS，退出码 0，nodeOk=true（1440/1366/640/320 × 100%/125%/150%）
t20b-visual-selftest.mjs   : 4/4 PASS，退出码 0，findings []（1440x900/1366x768/640x640/320x640）
Node 全量 (npm test)       : 218/218 PASS，退出码 0
release_smoke              : 59/59 PASS，退出码 0
t18c-internal-selftest     : 12/12 PASS，退出码 0
g1-findings-repro          : 15/15 PASS，退出码 0
check / privacy            : ok（filesScanned 135，privacyFindings 0 / findings []）
release                    : 661329 B / 2123ec22c119f3b230af345358e6b983d02ec71bb0dfcac5e077f9886c3b35eb
```

### 8.4 F-T20-01 关闭验证（逐视口实测）

| 视口 | Toast `top` | 与弹窗 gap | overlapModal / head / buttons | 结论 |
|---|---|---|---|---|
| 1440×900 | 4px | 26.68px | 0 / 0 / 0 | 关闭 |
| 1366×768 | 4px | 26.68px | 0 / 0 / 0 | 关闭 |
| 640×640 | 4px | 26.34px | 0 / 0 / 0 | 关闭 |
| 320×640 | 4px | 9.18px | 0 / 0 / 0 | 关闭 |

- 四视口溢出/裁切（导出弹窗/工作台/快速画像）均为 0、字号扫描 0 越界、对比度最低 5.20:1（0 违规）、7 个空/异常状态通过、0 外链/报错/存储/模型调用；`quickToastAvoidance=true` 且 `t20aMinors`（minor1/2/3）仍全部 true；无新回归。
- 注：红队 CDP 实测 gap 为 26.68 / 26.68 / 26.34 / 9.18px（与工程自测 26.68 / 26.68 / 26.68 / 8.68px 存在 0.34–0.5px 测量差，均 ≥ 8px 且 overlap=0；按本脚本实测记录）。
- **T-20A 三个 minor**：本轮复跑仍全部关闭（verified），无回归。
- **Findings**：F-T20-01 **关闭（verified）**；P0 = 0、P1 = 0、P2 开放 = 0（"新发现"仅有 1 项 P2 已在本轮关闭）。

### 8.5 Edge 来源记录（保留）

- §1 记录保持不变：**负责人 Windows 本地补测，非 Agent Team 沙箱环境，团队环境未复现**（负责人报告 Windows Edge 158：`release_smoke` 58/58、红队 386/386，对应其测试时的 PR #60 口径）。
- 本次 `33491f7` 最终复验**未收到负责人新的 Edge 本机结果**；团队环境仍无 Microsoft Edge（`t19c` 报告 `edge.available=false`），团队未在 Edge 运行，未将 Edge 结果写成团队实测，也未编造 `33491f7` 上的 Edge 结果。如需更新 Edge 记录，请负责人本机复跑并注明版本/输出。
- 口径不变：本报告为内部自测（非真人测试），不是用户研究/真人验收/无障碍合规证明，也不能替代负责人 Gate 签核。
