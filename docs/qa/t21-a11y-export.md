# T-21A 可访问性与导出质量自检报告（内部自测 · 非真人测试）

> 日期：2026-12-18  
> 性质：**内部自测（非真人测试）**。本文为自动化 Chrome/CDP 脚本与独立 Node 复算记录，不是用户研究、不是真人走查、不是读屏器人工验收，也不能替代无障碍合规（WCAG）评估。  
> 角色：红队与质量（独立于工程；只写 `tests/redteam/` 与 `docs/qa/`，未修改产品代码、`scripts/`、`tests/unit/`、`design/`、`release/`）。  
> 基线：main **`8f0fe66c4bf9c7efdbe1b41322d08270f39c20c5`**（PR #60/#61 已合入）；release `release/study-agent.html` **661,329 bytes / SHA-256 `2123ec22c119f3b230af345358e6b983d02ec71bb0dfcac5e077f9886c3b35eb`**（`node scripts/build.mjs --out /tmp/t21-rebuild.html` 重建字节/哈希一致）。  
> 自测脚本：`tests/redteam/t21a-a11y-export-selftest.mjs`（新增；真实 Chrome/CDP + Node 独立复算；报告默认写入 `private/t21a/report.json`）。  
> 口径：**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；本报告不能写成“用户可用 / 无障碍合规 / 已签核”。  
> **T-21B 最终复验（PR #62 head `aebd59a`）见 §10**：F-T21-01/02/05/06/08 与补修 F-T21-03/04/07 全部关闭（verified）；`t21a` 全绿（Node 23/23 + Chrome 28/28，52/52，退出码 0，findings []）。§9 为 `ee392a5` 中间复验记录（当时 F-T21-03/04/07 仍开放 P2），保留作历史。

## 1. 环境、浏览器与 Edge 缺口

- 系统：Linux 容器（非交互会话）；Node **`v22.23.4`**；实际运行浏览器 **Google Chrome 157.0.8103.38**（`/opt/google/chrome/chrome`）。
- 说明：`/usr/local/bin/google-chrome` 在本环境指向 `trae-browser` 包装器，**未使用**；脚本探测真实 Chrome 可执行文件（优先 `/opt/google/chrome/chrome`，可用 `CHROME_BIN` 覆盖）。
- **Edge 缺口（如实记录）**：
  - **负责人本机 Windows Edge 158 当前 main 实测：`release_smoke` 59/59、红队 386/386（首次 EBUSY 竞态重试通过）**。
  - **来源为负责人本地补测、非 Agent Team 沙箱环境；团队环境未运行 Edge**（`tests/redteam/t19c-internal-selftest.mjs` 探针 `edge.available=false`，本环境无 Microsoft Edge 可执行文件）。未将负责人本地结果转写为团队实测，也未编造团队 Edge 结果。
- 被测对象为基线 release `release/study-agent.html`（661,329 B / `2123ec22…c3b35eb`）；未改动产品代码与 `release/`。

## 2. 基线命令与实际输出

```text
$ sha256sum release/study-agent.html && wc -c release/study-agent.html
2123ec22c119f3b230af345358e6b983d02ec71bb0dfcac5e077f9886c3b35eb  release/study-agent.html
661329 release/study-agent.html

$ node scripts/build.mjs --out /tmp/t21-rebuild.html
{ "ok": true, "bytes": 661329, "sha256": "2123ec22c119f3b230af345358e6b983d02ec71bb0dfcac5e077f9886c3b35eb", ... }

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..218
# tests 218  # pass 218  # fail 0   （退出码 0）

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 59, "passed": 59, "failed": 0 } }   （退出码 0）

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }   （退出码 0）

$ node tests/redteam/t19c-internal-selftest.mjs --report /tmp/t21-t19c-report.json
{ "ok": true, "nodeOk": true, "browser": "Chrome/157.0.8103.38",
  "edge": { "available": false, ... }, "total": 12, "failed": 0 }   （退出码 0）

$ node tests/redteam/t20b-visual-selftest.mjs --report /tmp/t21-t20b-report.json
{ "ok": true, "browser": "Chrome/157.0.8103.38", "total": 4, "failed": 0 }   （退出码 0）

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 137, "privacyFindings": 0, "dataSource": { "ok": true, "filesVerified": 3, "problems": [] } }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 137, "findings": [] }

$ node tests/redteam/t21a-a11y-export-selftest.mjs --report /tmp/t21a-report.json
NODE audit done: 18/22 checks passed
CHROME 1440x900 done (errors=0, external=0, storage=0)
CHROME 1366x768 done (errors=0, external=0, storage=0)
CHROME 640x640 done (errors=0, external=0, storage=0)
CHROME 320x640 done (errors=0, external=0, storage=0)
{
  "ok": false, "auditComplete": true,
  "browser": "Chrome/157.0.8103.38",
  "release": { "bytes": 661329, "sha256": "2123ec22c119f3b230af345358e6b983d02ec71bb0dfcac5e077f9886c3b35eb" },
  "nodeChecksPassed": "18/22", "chromeChecksPassed": "20/24",
  "failedChecks": ["pValueNotationConsistent","claimTextConsistentWithRefs","limitationsDeduped","emptyStateVerificationLevelMatchesReplay","a11yModalBackgroundHidden","a11yFocusAfterDemoLaunch","a11yHeadingNoSkip","a11yRegionNamesConcise"],
  "findings": [ F-T21-01 … F-T21-08 ]
}   （退出码 1：8 项 findings 对应断言失败；审计本身完整执行）
```

> 注：`node scripts/run_demo.mjs --out /tmp/t21-demo` 导出 `research-dossier.md` 47,810 B / `run-bundle.json` 316,947 B（真实时钟下含决定时间戳，哈希 `59975ebd…101c` / `eef89e1d…0a80`）；`t21a` 固定时钟（`2026-12-18T00:00:00.000Z`）导出哈希为 `1820cdd3…2a0d84` / `7e11273e…3fd5d`，与 T-19C 固定时钟基线一致（见 §4.1）。

## 3. 可访问性实测（Chrome CDP Accessibility 树）

### 3.1 方法与范围

- 通过 CDP `Accessibility.enable` + `Accessibility.getFullAXTree` 读取真实无障碍树；用 DOM 可见标题（排除 `[hidden]`、`[inert]`、`display:none`、无布局盒）交叉核对标题顺序与层级；用 `Input.dispatchKeyEvent` 发送真实 `Tab`/`Enter`/`Escape` 记录焦点序列；用 `Emulation.setEmulatedMedia({ features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })` 模拟 reduced-motion。
- 视口：1440×900、1366×768、640×640、320×640（CDP `Emulation.setDeviceMetricsOverride`，`mobile:false`，非物理设备测试）。
- 状态：首屏 → 人工闸门（HUMAN_GATE）→ 导出弹窗 → 工作台档案预览（1440）→ 快速画像弹窗（空态与真实 UCI CSV 结果）→ 320 移动抽屉。
- AX 树在 **1440×900 与 320×640** 两个视口逐状态读取（initial/gate/export/quick/workbench）；DOM 标题、焦点顺序、视觉指标在全部 4 视口实测。

### 3.2 标题层级（h1–h6 顺序与跳级）

| 状态 | 可见标题顺序（DOM 顺序，非 inert/hidden） | 结论 |
|---|---|---|
| 首屏（4 视口） | `h1` Study Agent → `h2` 先选一种研究方式 | 通过（无跳级） |
| 闸门（4 视口） | `h1` 研究问题 → **`h3` 路由结果 · 内置证据链演示** → `h3` 研究问题（计划卡）→ `h4`×5 证据卡 → `h2`×3 闸门三列（主张与证据 / Reviewer 审稿发现 / 你的决定）→ `h3`×3 决定图例 | **F-T21-03（P2）**：`h1 → h3` 跳级 1 处（主流程缺 `h2` 分段；`h4 → h2` 为回退不按跳级计） |
| 导出弹窗（4 视口，模态内） | `h2` 研究档案已生成 → `h3` 研究档案预览 → `h4`×3 数据图表 / 验证摘要 / 证据来源表 | 通过（模态内逐级 h2→h3→h4，无跳级） |
| 快速画像（4 视口，模态内） | `h2` 快速画像 · 本地 CSV → `h3` 本地数据画像（仅本地）：… → `h4` 画像图表（确定性内联 SVG，2 幅） | 通过（模态内逐级 h2→h3→h4） |
| 工作台预览（1440） | `h2` 工作台 → `h3` 研究档案（art-dossier-v1 已生成）→ `h4` 研究档案预览 → `h5`×3 数据图表 / 验证摘要 / 证据来源表 | 通过（无跳级） |

- AX 树 `heading` 节点与 DOM 标题一致；未发现缺失 `level` 或空名称标题。
- 背景标题在模态打开时仍留在 AX 树（见 §3.4 / F-T21-01）；模态内标题本身顺序正确。

### 3.3 Landmark（main / nav / aside 等）与可访问名称

- **首屏 AX landmark**（1440 与 320 相同）：`complementary`「导航与科研 Agent 列表」（`aside#sidebar`）、`banner`（`header.topbar`，无名称，符合预期）、`main`「对话与任务流」（`main#stream`）、`contentinfo`「任务输入与运行控制」（`footer.composer`）、`region`「先选一种研究方式」（欢迎区 `aria-labelledby`）。工作台关闭时 `inert`，未进入 AX 树。
- **工作台打开（1440）**：新增 `complementary`「工作台抽屉」（`aside#workbench`）、`region`「研究档案预览」；无未命名交互节点。
- **导出弹窗（1440）**：`dialog`「研究档案已生成」；`region`：研究档案预览、数据图表（…2 幅）、验证摘要（L0–L2）、证据来源表（5 条）、图表滚动区 ×2（「图表 …（内联 SVG，可横向滚动查看）」）。
- **快速画像（1440，结果态）**：`dialog`「快速画像 · 本地 CSV」；`region`：字段概览表（可横向滚动）、描述统计表（可横向滚动）、图表滚动区 ×2、画像图表（`group`）。
- **闸门（1440/320）**：`region` 共 **10** 个，其中 5 个是每条 finding 的决策项（`section.gate-decision-item[aria-label]`），2 个名称超过 80 字符（拼接整段主张原文，最长约 150+ 字符，例：`处理 无依据（clm-001）：待处理 · 建议；涉及主张：非真实公开语料「…」…`）→ **F-T21-04（P2）**。
- **可访问名称**：
  - 交互节点空名称数：**0**（1440 与 320 的 initial/gate/export/quick/workbench 全部状态；检查角色含 button/textbox/link/checkbox/radio/combobox/listbox/slider/spinbutton/tab/menuitem/switch/searchbox/DisclosureTriangle/separator）。
  - 所有 `region` landmark 名称非空。
  - 关键名称实测：`dialog`「研究档案已生成」/「快速画像 · 本地 CSV」；按钮「关闭导出清单」「展开 Markdown 原文预览」「导出 Markdown 档案」「导出 JSON 数据包」「导出运行轨迹」「关闭」「关闭快速画像」「生成基础画像（本地）」「取消」「导出画像报告（Markdown，浏览器内生成）」；输入框「研究问题」「本地 CSV（必填；第一行表头，逗号/分号分隔）」「这组数据想了解什么（可选）」；图表 SVG 为 `image` 名称=标题，滚动区为 `region` 名称含「可横向滚动查看」。
  - DOM 关系完整性：`aria-labelledby/aria-describedby/aria-controls` 悬空引用 **0**；重复 `id` **0**；`<html lang="zh-CN">` 存在。
- 备注：页面无 `<nav>`，侧栏使用带名称的 `aside`（complementary）；按当前结构不列为缺陷，仅记录结构选择。

### 3.4 焦点顺序（首屏 → 闸门 → 导出 → 快速画像）

> 焦点可见性判定：`visible`（有布局盒且与视口相交）+ `:focus-visible` + 可见指示（outline `solid 2px`，或输入框使用 `.composer-inner:focus-within` 环与主色边框，见 `src/ui/styles.css:511,519`）。

- **首屏 Tab 序列（真实 Tab 键）**：
  - 1440×900：`btnNew` → `btnWbToggle` → `btnQuickProfile` → `btnLoadDemo` → `questionInput` → `btnRun` → `btnStep` → `btnReset` →（循环回 `btnNew`）。
  - 320×640：`btnMobileAgents` → `btnWbToggle` → 阶段进度滚动区（`DIV`，`tabindex=0`）→ `btnQuickProfile` → `btnLoadDemo` → `questionInput` → `btnRun` → `btnStep`。
  - 1366×768 与 1440 同序（`btnNew` 起始）；640×640 与 320×640 为窄屏形态（`btnMobileAgents` 起始，`#sidebar.inert=true`、`#workbench.inert=true`，Tab 序列不含 `btnNew`/`btnSideClose` 等侧栏控件；320 额外含阶段进度滚动区 `DIV`）。桌面/窄屏关闭态 `#workbench.inert=true`，均不含 `#wbResizer`。
  - 全部 Tab 站均可见、`:focus-visible=true`、有可见焦点指示（按钮/滚动区 `outline solid 2px`；`questionInput` 为 `composer :focus-within ring`，`outline:none` 属既有样式设计，不是缺失焦点指示）。
- **闸门焦点**：聚焦 `#btnLoadDemo` 按 Enter 启动内置演示 → 等待 HUMAN_GATE → **`document.activeElement` 为 `BODY`（`focusVisible=false`、无焦点环）**；再按 Tab 首站为 `.bs-item`「处理 clm-011：过度推断」。随后 8 个 Tab 站（`处理 clm-011：过度推断`、`处理 clm-012：过度推断`、`处理 clm-012：无依据`、`查看演示范围`、`技术详情`×2、`在证据台账中查看 5 张证据卡`、`技术详情`）均可见且 `outline solid 2px` → **F-T21-02（P1）**（焦点丢失到 body）。
- **导出弹窗**：打开后焦点落 `#btnCloseModal`；Tab 顺序：图表滚动区 → 图表技术详情 → 图表滚动区 → 图表技术详情 → 技术详情（内部字段）→ 展开 Markdown 原文预览 → 技术详情 → 导出 Markdown 档案 → 导出 JSON 数据包 → 导出运行轨迹 → 关闭 → 关闭导出清单 → 回到图表滚动区（13 步全部在模态内、可见、有焦点指示；`.dossier-table-wrap` 不在 Tab 序列）；Esc 关闭后焦点返回 `#btnRun`（4 视口一致）。**键盘焦点陷阱通过**，但 AX 背景暴露见 F-T21-01。
- **快速画像**：键盘 Enter 打开后焦点落 `#newCsv`（可见、`outline solid 2px`）；空态 Tab 循环 `newQuestion → newSubmit → newCancel → btnCloseNew → newCsv`（全在模态内、可见、有焦点指示）；提交后焦点落 `#localResultTitle`（`h3 tabindex=-1`，`outline solid 2px`）；结果态 Tab 顺序包含 2 个 `.stat-table-wrap`（字段概览/描述统计，可横向滚动）、2 个 `.dossier-chart-scroll`（图表，可横向滚动）、`导出画像报告（Markdown，浏览器内生成）`、技术详情、生成/取消按钮，全部在模态内、可见、有焦点指示；Esc 关闭后焦点返回 `#btnQuickProfile`（4 视口一致）。
- **工作台（1440）**：打开后 Tab 可达档案预览图表滚动区，焦点留在工作台/抽屉相关控件；关闭后焦点返回 `#btnWbToggle`。
- **320 移动抽屉**：首屏 `#sidebar`/`#workbench` 均 `inert`；Enter 打开 Agent 抽屉后焦点落 `#btnSideClose`，Tab 在 `btnNew` ↔ `btnSideClose` 间循环（均在 `#sidebar` 内、可见、`outline solid 2px`）；Esc 关闭后焦点返回 `#btnMobileAgents`。
- 页面级键盘：所有测试状态 0 console/page/log 错误；0 外部请求；0 存储写入/存储键/cookie/fetch/XHR/WebSocket/sendBeacon 调用（4 视口）。

### 3.5 prefers-reduced-motion（CDP 模拟）

- 方法：`Emulation.setEmulatedMedia` 设置 `prefers-reduced-motion: reduce`，遍历 `*` 的 computed `transitionDuration` / `animationName` / `scrollBehavior`，并检查 `matchMedia('(prefers-reduced-motion: reduce)').matches`；对照默认媒体状态证明检测灵敏度。
- **首屏（1440）**：默认 `match=false`、`transitions=16`、`animations=0`；模拟 reduce 后 `match=true`、`transitions=0`、`animations=0`、`scrollBehaviors=0`、`html/body scroll-behavior=auto`。
- **闸门（1440）**：默认 `match=false`、`transitions=48`、`animations=3`、`.dot.waiting` `animationName=pulse`；模拟 reduce 后 `match=true`、`transitions=0`、`animations=0`、`scrollBehaviors=0`、`.dot.waiting` `animationName=none`。
- 源码只读核对：`src/ui/styles.css:1020-1021` 存在 `@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none !important;transition:none !important;scroll-behavior:auto !important}}`；`src/ui/app.js` 滚动使用直接 `scrollTop` 赋值，无 `scrollIntoView({behavior:'smooth'})` / `requestAnimationFrame` 动画；无 `scroll-behavior:smooth`。**通过**。

### 3.6 模态背景与 AX 树（F-T21-01 实测）

- 导出弹窗打开时：`#app.inert=false`、`#app aria-hidden=null`；`Accessibility.getFullAXTree` 仍包含背景 landmark：`complementary:导航与科研 Agent 列表`、`banner`、`main:对话与任务流`、`contentinfo:任务输入与运行控制`，`role=textbox` 计数 1（背景「研究问题」输入框）。
- 快速画像结果打开时：`#app.inert=false`、`aria-hidden=null`；AX 树仍含上述 4 个背景 landmark、背景标题「Study Agent」「先选一种研究方式」，`role=textbox` 共 3 个（2 个模态内 + 1 个背景「研究问题」）。
- 键盘 Tab 已被 `trapTabKey`（`src/ui/app.js:3518-3537`）限制在模态内；问题在于**屏幕阅读器虚拟光标/无障碍树仍可访问背景**（未设 `inert`/`aria-hidden`）。`aria-modal="true"` 已设置（`src/ui/app.js:2668,3029`），但 AX 树实测仍暴露背景。→ **F-T21-01（P1）**。

## 4. 导出质量审查（文案、字段、数字、来源、类别与局限）

### 4.1 方法

- Node 侧使用固定时钟 `() => '2026-12-18T00:00:00.000Z'` 调用 `runBuiltInDemo` 得到 `research-dossier.md` / `run-bundle.json`；用 `buildQuickProfile(student-mat.csv, …)` 得到 `quick-profile-report.md`。
- 独立复算：脚本自带独立 CSV 解析（分号/引号）、独立均值/中位数/样本标准差/最小最大/Pearson r/分组统计，**不调用产品统计或 quick-profile 模块**；逐项对照真实 `src/data/uci-student-performance/student-mat.csv`、`student-por.csv`、`student.txt`、`cards.json`、`public-samples/uci-student-performance.source.json`。
- 导出产物（固定时钟）：`research-dossier.md` **47,810 B / SHA-256 `1820cdd3e6310bcc24dfbbf657088798d0a4f1a51808a061e5642ca7f42a0d84`**；`run-bundle.json` **316,947 B / SHA-256 `7e11273e0b953be8e8c47058ec783cba5b2a41baa2c0b298e3dd9829b883fd5d`**；`quick-profile-report.md` **15,293 B / SHA-256 `340f7e77948df7dedd2912cfe133e3f3eda7cf7498b1094d5ac162a25cda784b`**。

### 4.2 与真实 UCI 数据 / 运行真值对照（全部通过）

- **数据事实**：独立解析 `student-mat.csv` 得 **395 行 × 33 列**；`student-por.csv` **649 行**；`student.txt` 第 38 行含 382 名重叠学生；与导出/清单一致（`uciRowCountsTruth=true`）。
- **G3 描述统计**：独立复算均值 **10.415190**、中位数 **11**、样本标准差 **4.581443**、范围 **0–20**；档案 §5 行 `均值 = 10.4152 / 中位数 = 11 / 样本标准差 = 4.5814 / 范围 [0, 20]` 一致；草稿 clm-006 `10.42 / 11.00 / 4.58` 一致。
- **相关矩阵**：15 个候选数值特征的 Pearson r 与独立复算逐项一致（4 位小数；如 G2 `0.9049`、studytime `0.0978`、failures `-0.3604`、age `-0.1616`）；`n=395`、缺失对数 0；草稿 clm-007/008/009 的 `0.905 / 0.098 / -0.360` 一致。
- **分组均值**：address/famsup/higher/paid/school/schoolsup/sex 共 7 个变量 14 组的 n/均值/中位数/样本标准差与独立复算一致（如 higher yes 375/10.6080、no 20/6.8000）。
- **run-bundle.json**：`schemaVersion=0.2.1`、`mission.status=done`；`session=58`（`seq` 1..58 连续、actor/refs/trust 完整）、`events=58`（seq/type 对齐）、`artifacts=12`、`evidence=5`、`claims=12`、`findings=5`、`decisions=3`、`limitations=19`；`artifact_created` 事件均可解析到 artifact；`hashes.outputs` 键与 artifact id/hash 一一对应；`verificationSummary` 按数组重算逐项一致（证据 5 = real_public 3 + demo_corpus 2；主张 12 = supported 9 + weak 2 + needs_evidence 1；发现 5 = blocker 3 + major 2，open 2 / resolved 3；决定 3 = accept_fix 3；checks 全 pass；replay consistent、differences=[]）；claims 的 evidenceIds/artifactIds/numberRefs 均可解析；demo_corpus 证据卡未用于任何 `supported` 结论。
- **来源与哈希**：`provenance.datasetSha256` / `evidenceCardsSha256` / `manifestSha256` 与 `hashes.inputs` 均与实际文件 SHA-256 一致；图表 2 幅 `sampleSize=395`、`dataCategory=real_public`、`datasetSha256` 一致；`evidenceSources=5`；图表数据行 15/14 与 analysis 一致。
- **证据卡引文与类别**：ev-001/002/003 引文分别与 `student.txt` 第 1/15/36 行逐字一致，来源含 DOI `10.24432/C5TG7T`、许可 CC BY 4.0；ev-004/005 明确标注「演示语料·非真实文献（合成）」，未伪装真实文献；`category` 与 UI/导出/清单一致。
- **档案清洁性**：`research-dossier.md` 无 Markdown 外链（`](http`）、无 `<script>`/`<img>`/`href=`、无「首创/世界顶尖/保证/全面领先」；来源 URL 仅作为纯文本引用出现，不产生网络请求。
- **快速画像报告（真实 UCI CSV）**：`395 行 × 33 列；数值列 16、分类列 17；缺失合计 0；完整行 395/395`；报告 §2 33 行、§3 16 个数值列 n/缺失/均值/中位数/样本标准差/最小/最大全部与独立复算一致（如 age 16.70/17.00/1.28/15.00/22.00，absences 5.71/4.00/8.00/0.00/75.00，G3 10.42/11.00/4.58/0.00/20.00）；2 幅图 `n=395`、字段齐全；两次生成逐字节一致；无 `user_provided`/`dataCategory`/http/@font-face/@import/script；用户问题中的 `<img ...>` 被转义为 `&lt;img` 且不产生 `<img>`。
- **空态/异常态（快速画像）**：无数字段 `no_numeric`（统计 0 行、1 幅覆盖图、报告「无数值列…不计算均值」）；单行 `insufficient_n`（样本标准差 `—`、报告「有效样本不足（仅 1 行）」）；全缺失 `no_numeric`（缺失合计 4、1 幅图）；空输入/仅表头/重复列/列数不一致均返回明确错误且不生成报告。**通过**。
- **空态（档案）**：空 bundle 渲染包含「（无证据卡）」「（无 protocol 产物）」「（无 dataset_profile 产物）」「（无 analysis 产物）」「（无 draft 产物）」「（无 finding）」「（无人工决定）」「（无可用图表数据）」占位。**通过**（但 §11 验证级别存在 F-T21-08）。

### 4.3 文案/字段一致性问题（详见 §6 Findings）

- **F-T21-05（P1）**：`clm-012` 文案与引用自相矛盾（见 §6）。
- **F-T21-06（P2）**：`p = < 0.001` 格式错误 + 同文档 p 阈值不一致（`< 0.0001` vs `< 0.001`）。
- **F-T21-07（P2）**：§8 已知局限 19 条近重复（精确去重不足）。
- **F-T21-08（P2）**：空态/未回放 bundle 的验证级别标签与回放状态矛盾；§8 空态无占位。

### 4.4 术语与格式观察（非开放 finding）

- 导出 `research-dossier.md` §11 保留内部枚举（`real_public 3`、`supported 9`、`accept_fix 3`、`session=pass`、`consistent`、`same_environment`），§2/§3/§4/§5/§7 也有 `demo_corpus`、`pairwise_complete`、`observational_secondary_analysis`、`ok` 等原始值；而应用内预览已将这些主文案中文化。**既有红队/单测断言锁定这些原始值**（如 `tests/redteam/g1-ui-chrome.redteam.mjs:2047,2137`、`tests/unit/t18b-dossier-export.test.js:213`），本报告仅记录为「人读导出与预览术语不统一」的观察，不建议在未更新契约/测试前直接修改。
- 快速画像报告/UI 的「本地数据画像报告」「画像正常」「`numeric`/`categorical`」「样本行 n」等术语同样被既有测试锁定（`tests/unit/t19b-quick-profile.test.js:163`、`tests/redteam/g1-ui-chrome.redteam.mjs:3448-3451`），属既有约定，不列 finding；若后续统一术语需先改契约与测试。
- 证据卡 ev-001 引文为 `student.txt` 第 1 行标题注释（`# Attributes for both … datasets:`），逐字真实但信息量较低；不构成编造引用，仅作记录。
- 数值精度按场景不同：档案 §5 表格 4 位小数（`10.4152`、`0.9049`）、草稿主张 2/3 位（`10.42`、`0.905`）、图表 2/3 位；数值经四舍五入一致，但 `p` 阈值不统一已单列为 F-T21-06。

## 5. 视觉细节（1440 / 1366 / 640 / 320）

方法：每个视口真实 Chrome 走完「内置演示 → 接受 blocker → 导出弹窗档案预览」「快速画像真实 UCI CSV 结果」；测量页面/弹窗横向溢出、内容盒裁切（`clipScan`）、可见文本字号越界（允许字阶 7.5/11/12/13/14/16/18/27）、对比度（WCAG 相对亮度，正文 4.5:1 / 大字 3:1）、焦点序列可见性与指示；工作台预览在 1440 测量。

| 视口 | 对象 | 溢出（doc/body/modal/body） | 裁切 | 字号越界 | 对比度最低 / 违规 | 字号层级（modal h2 / 预览标题 / 分区） | 焦点序列 |
|---|---|---|---|---|---|---|---|
| 1440×900 | 导出档案预览 | 0 / 0 / 0 / 0 | 0 | 0 | 5.20:1 / 0 | 16 / h3 14 / h4 13×3 | 通过 |
| 1440×900 | 快速画像结果 | 0 / 0 / 0 / —（无 .modal-body） | 0 | 0 | 5.26:1 / 0 | 16 / h3 13 / h4 13 | 通过 |
| 1366×768 | 导出档案预览 | 0 / 0 / 0 / 0 | 0 | 0 | 5.20:1 / 0 | 16 / h3 14 / h4 13×3 | 通过 |
| 1366×768 | 快速画像结果 | 0 / 0 / 0 / — | 0 | 0 | 5.26:1 / 0 | 16 / h3 13 / h4 13 | 通过 |
| 640×640 | 导出档案预览 | 0 / 0 / 0 / 0 | 0 | 0 | 5.26:1 / 0 | 16 / h3 14 / h4 13×3 | 通过 |
| 640×640 | 快速画像结果 | 0 / 0 / 0 / — | 0 | 0 | 5.26:1 / 0 | 16 / h3 13 / h4 13 | 通过 |
| 320×640 | 导出档案预览 | 0 / 0 / 0 / 0 | 0 | 0 | 5.26:1 / 0 | 16 / h3 14 / h4 13×3 | 通过 |
| 320×640 | 快速画像结果 | 0 / 0 / 0 / — | 0 | 0 | 5.26:1 / 0 | 16 / h3 13 / h4 13 | 通过 |

- **工作台预览（1440）**：溢出 0、裁切 0、字号越界 0、对比度 5.20:1 / 0 违规；标题 `h2 工作台 → h3 研究档案 → h4 研究档案预览 → h5×3`；landmark `complementary 工作台抽屉` + `region 研究档案预览`；无未命名交互节点。
- 全部视口档案预览与快速画像均无 `a`/`href`/`script` 注入；图表滚动区/表格滚动区可聚焦且有 `solid 2px` 焦点环；预览内容不缩放（SVG 渲染宽度/viewBox 比例 1）由 `t20b` 既有断言在基线复跑 4/4 通过。
- 与既有回归一致：`t20b-visual-selftest.mjs` 4/4 PASS（含 7 个空/异常状态、Toast 避让、对比度、裁切），`t19c-internal-selftest.mjs` 12/12 PASS（1440/1366/640/320 × 100%/125%/150%）。

## 6. Findings（按 P0/P1/P2）

### P0（阻断）：无

### P1（严重）：3 项

#### F-T21-01 · P1 · 导出/快速画像模态打开时背景未从无障碍树隐藏（缺 inert / aria-hidden）

- **文件与行号**：`src/ui/app.js:2611-2647`（`openExportModal`）、`src/ui/app.js:2890-2924`（`openNewModal`/`openQuickProfileModal`）、`src/ui/app.js:2971-3053`（`renderNewModal`）、`src/ui/app.js:3518-3537`（仅 `trapTabKey` 限制键盘焦点，未对 `#app` 设 `inert`/`aria-hidden`）；`src/ui/template.html:113-116`（`#exportModal`/`#newModal` 位于 `#app` 之后）。
- **复现步骤**：真实 Chrome 打开 `release/study-agent.html` → 运行内置演示并接受 blocker 打开导出弹窗（或打开快速画像并提交 CSV）→ 检查 `document.getElementById('app').inert` / `getAttribute('aria-hidden')`，并调用 CDP `Accessibility.getFullAXTree`。
- **期望 vs 实际**：
  - 期望：模态打开时背景 `#app` 设为 `inert` 或 `aria-hidden="true"`；AX 树只保留 `dialog` 及其内容，背景 landmark/标题/输入框不可被读屏器虚拟光标访问。
  - 实际：导出/快速画像打开时 `#app.inert=false`、`aria-hidden=null`；AX 树仍含 `complementary:导航与科研 Agent 列表`、`banner`、`main:对话与任务流`、`contentinfo:任务输入与运行控制` 与背景标题「Study Agent」「先选一种研究方式」；快速画像态 `role=textbox` 共 3 个（含背景「研究问题」输入框）。键盘 Tab 陷阱本身通过（焦点不逃逸）。
- **建议补的失败测试**：`T21.modal-background-hidden-from-ax` —— 模态打开后断言 `#app.inert===true || #app.getAttribute('aria-hidden')==='true'`，且 `getFullAXTree` 不含 `main`、背景 `textbox "研究问题"` 与背景标题；关闭后断言恢复可访问。

#### F-T21-02 · P1 · 键盘启动内置演示后焦点落到 body（无可见焦点）

- **文件与行号**：`src/ui/app.js:869-872`（欢迎入口 `#btnLoadDemo`）、`src/ui/app.js:2301-2321`（`enterBlocked` 仅写 `#gateAnnouncement` 文本，未移动焦点）、`src/ui/app.js:2516-2520`（`loadBuiltInDemo`）、`src/ui/app.js:3270-3272`（`data-load-demo` 分支）。
- **复现步骤**：1440×900 首屏聚焦 `#btnLoadDemo` → 真实按 `Enter` → 等待 `statusChip` 进入「等你拍板」（HUMAN_GATE）→ 读取 `document.activeElement`；再按一次 `Tab`。
- **期望 vs 实际**：
  - 期望：启动演示并进入人工闸门后焦点移到闸门标题或首个待处理 blocker 动作（可参考 `focusGateNext` `src/ui/app.js:2795` / `focusRouteResultCard` `2376`），保持可见焦点环；不应落到 `body`。
  - 实际：`activeElement=BODY`（`focusVisible=false`、`outline="none 3px"`、无焦点指示）；首站 Tab 落在 `.bs-item`「处理 clm-011：过度推断」（阻断摘要按钮），而非闸门主操作；4 视口均复现。
- **建议补的失败测试**：`T21.focus-after-demo-launch` —— 键盘 `Enter` 激活 `#btnLoadDemo` 并进入 HUMAN_GATE 后断言 `document.activeElement !== document.body`，焦点位于 `#gateCard`/`#finalizeCard` 或闸门动作上且 `:focus-visible` 有可见焦点指示。

#### F-T21-05 · P1 · clm-012 文案称“没有证据卡或分析产物支持”，但同条主张仍挂 art-analysis-v1 与 studytime numberRefs（且丢失原主题“家庭支持”）

- **文件与行号**：`src/harness/agents.js:674-681`（`finding.category === 'no_evidence'` 分支把文案改写为泛化“该主题…当前没有证据卡或分析产物支持”，未清理 `artifactIds`/`numberRefs`，也未保留原主题）；`src/harness/agents.js:631-709`（按决定顺序处理：fnd-004 `overreach` 先为 clm-012 写入 `art-analysis-v1` 与 studytime `numberRefs`，fnd-005 `no_evidence` 随后覆盖文案但保留引用）。
- **复现步骤**：`node scripts/run_demo.mjs --out /tmp/t21-demo`（或 `tests/redteam/t21a-a11y-export-selftest.mjs` 固定时钟）→ 查看 `run-bundle.json` 的 `claims[clm-012]` 与 `research-dossier.md` §6 草稿 clm-012 / 主张台账 clm-012。
- **期望 vs 实际**：
  - 期望：主张文案、`artifactIds`、`numberRefs` 自洽——若文案声明“没有证据卡或分析产物支持”，则 `artifactIds` 与 `numberRefs` 应为空；若保留对 `art-analysis-v1` 的引用，文案应说明引用的是哪些分析值；`no_evidence` 改写应保留原主题（“家庭支持”），而不是泛化为“该主题”。
  - 实际：`text="待验证假设（原主张 clm-012）：该主题与研究问题的关系需要补充可核对证据后再讨论；当前没有证据卡或分析产物支持，不作为研究结论。"`；`artifactIds=["art-analysis-v1"]`；`numberRefs=["correlations.studytime.r","correlations.studytime.n"]`；导出草稿同段显示「（产物：art-analysis-v1；核验：needs_evidence）」，与“没有…分析产物支持”直接矛盾；原主张主题“家庭支持”在改写后丢失。
- **建议补的失败测试**：`T21.claim-text-refs-consistent` —— 遍历 `bundle.claims`，断言含「没有证据卡或分析产物支持」的 claim 其 `evidenceIds/artifactIds/numberRefs` 均为空；`no_evidence` 改写保留原主题关键词（或显式说明原主张主题）；并校验导出草稿与 claim 字段一致。

### P2（一般/演示细节）：5 项

#### F-T21-03 · P2 · 闸门状态主内容标题跳级（h1 后直接 h3 路由/计划，再 h4 证据卡，无 h2 分段）

- **文件与行号**：`src/ui/app.js:898`（`routeResultTitle` 为 `h3`）、`src/ui/app.js:981`（`planQuestion` 为 `h3`）、`src/ui/app.js:1012`（证据卡标题 `h4`）、`src/ui/app.js:1331-1339`（闸门三列为 `h2`）。
- **复现步骤**：加载内置演示进入 HUMAN_GATE → 收集可见且非 inert/hidden 的 DOM 标题序列：`h1`（研究问题）→ `h3`（路由结果 · 内置证据链演示）→ `h3`（计划问题）→ `h4`×5（证据卡）→ `h2`×3（闸门列）→ `h3`×3（决定图例）；4 视口一致。
- **期望 vs 实际**：期望标题层级逐级递增不跳级（例如路由/计划改 `h2`、证据卡改 `h3`，或为流式主内容设 `h2` 分段）；实际 `h1 → h3` 跳级 1 处，主流程缺少 `h2` 层。首屏 `h1→h2`、导出/快速画像/工作台模态内层级均通过。
- **建议补的失败测试**：`T21.heading-no-skip` —— 对首屏/闸门/导出/快速画像/工作台的可见标题序列断言任意相邻标题 `level` 递增 ≤ 1（回退允许），且首个标题为 `h1`（模态内从 `h2` 起）。

#### F-T21-04 · P2 · 闸门决策项为 region landmark 且可访问名称过长（拼接整段主张原文）

- **文件与行号**：`src/ui/app.js:1302`（`<section class="gate-decision-item" aria-label="处理 ${cat}（${claimId}）：${statusLabel}；涉及主张：${claimText}">`）。
- **复现步骤**：加载内置演示进入 HUMAN_GATE → CDP `Accessibility.getFullAXTree` → 过滤 `role=region`，统计名称长度。
- **期望 vs 实际**：期望 landmark 列表简洁可导航——决策项不必作为 `region`（可用 `div`/`group`），或 `aria-label` 仅保留「finding id + 类别 + 状态」；实际闸门状态共 10 个 region，其中 5 个为 finding 决策项，2 个名称超过 80 字符（拼接 clm-001/002 整段主张原文，约 150+ 字符）。
- **建议补的失败测试**：`T21.region-landmarks-concise` —— 断言 AX `region` 名称长度 ≤ 80 且不含整段主张正文（或决策项不再是 `region`）。

#### F-T21-06 · P2 · p 值格式错误「p = < 0.001」且同一文档 p 阈值不一致

- **文件与行号**：`src/harness/agents.js:32-36`（`fmtP` 返回 `'< 0.001'`）、`src/harness/agents.js:382`（模板写 `双侧 p = ${fmtP(c.pValue)}`）；`src/harness/export.js:38-43,287`（表格 `fmtP` 返回 `'< 0.0001'`）。
- **复现步骤**：`node scripts/run_demo.mjs --out /tmp/t21-demo` → `grep "p = <" research-dossier.md`（命中 clm-007、clm-009）；对比 §5 相关表 p 值列与 §6 草稿主张。
- **期望 vs 实际**：期望统一符号与阈值（不得出现「= <」；同一文档对极小 p 值使用同一写法，如均写 `p < 0.0001` 或均写 `p < 0.001`；小数位规则一致）；实际草稿出现 `双侧 p = < 0.001`（clm-007/clm-009），而 §5 表格同一特征 G2/failures 写 `< 0.0001`，studytime 写 `0.0521`。
- **建议补的失败测试**：`T21.p-value-format` —— 断言导出 Markdown 不含 `p = <`；表格与草稿对同一特征的 p 值阈值写法一致；p 值保留位与阈值写法在方法说明中固定。

#### F-T21-07 · P2 · 导出档案 §8 已知局限 19 条含多组近重复（仅精确去重）

- **文件与行号**：`src/harness/runtime.js:856-879`（`#combinedLimitations` 仅用 `limits.includes(text)` 精确去重）、`src/harness/export.js:122-127`（`buildRunBundle` 同样仅精确去重）、`src/harness/agents.js:238-244`（protocol limitations 与证据卡局限主题重叠）。
- **复现步骤**：`node scripts/run_demo.mjs --out /tmp/t21-demo` → 查看 `run-bundle.json.limitations` / `research-dossier.md` §8：共 19 条，含多组近重复。
- **期望 vs 实际**：期望对近重复局限做归一化去重或按来源分组（协议 5 条 + 证据卡要点各 1 条）；实际 19 条中相似度 ≥ 0.45 的近重复对有 5 组：`(3,8) 0.71`、`(6,17) 0.62`、`(9,19) 0.48`、`(13,15) 0.95`、`(14,16) 0.64`；含“不能推断因果/不等于因果/不代表因果”主题共 5 条（如 #1、#11、#17 语义重复）。
- **建议补的失败测试**：`T21.limitations-dedup` —— 对 `limitations` 归一化后断言 bigram 相似度 ≥ 0.45 的对数为 0，且因果类局限仅保留 1 条独立表述（其余信息合并且不丢失）。

#### F-T21-08 · P2 · 空态/未回放 bundle 的验证级别仍写“+ 同环境回放”，与同段“回放状态：未回放”矛盾

- **文件与行号**：`src/harness/dossier-content.js:7-9`（`VERIFICATION_LEVEL_LABEL = 'L0–L2 确定性校验 + 同环境回放'` 固定字符串）、`src/harness/dossier-content.js:347-371`（未提供 `reports.replay` 时默认 `{ status:'not_checked', mode:'not_executed' }`）、`src/harness/export.js:417-419`（§11 同时输出验证级别与回放状态）。
- **复现步骤**：对空 bundle 调用 `renderDossierMarkdown`（或 `buildVerificationSummary` 不传 `reports`）→ 查看 §11：验证级别写「L0–L2 确定性校验 + 同环境回放」，下一行回放状态为 `not_checked（未回放；模式 not_executed…）`。
- **期望 vs 实际**：期望验证级别标签随 replay 状态变化（未回放时只写「L0–L2 确定性校验」或注明「未回放」；仅 `replay.status=consistent` 时写「+ 同环境回放」）；实际固定标签与回放状态矛盾；另 §8 空态仅空白标题，无「（无）」占位。
- **建议补的失败测试**：`T21.empty-state-verification-level` —— 断言 `replay.status=not_checked` 时 `verificationLevelLabel` 不含「同环境回放」，且 §11 文案与 `verificationSummary.replay.status` 一致；§8 空态含占位文案。

## 7. 通过项清单

- 无障碍：空名称交互节点 0（initial/gate/export/quick/workbench × 1440/320）；dialog 名称正确；region 名称非空；无悬空 `aria-labelledby/describedby/controls`；无重复 id；`lang=zh-CN`；首屏/导出/快速画像/工作台标题层级无跳级；首屏 Tab 序列顺序合理且排除隐藏/inert 项；导出弹窗与快速画像焦点陷阱、焦点可见性、Esc 焦点返回通过；快速画像提交后焦点落结果标题、表格/图表滚动区可聚焦可滚动；320 移动抽屉焦点陷阱与 Esc 返回通过；`prefers-reduced-motion` 下 transition/animation 全部 0、`scroll-behavior:auto`、`matchMedia=true`（默认态确有 16 个 transition / 闸门 3 个 animation 作对照）；0 console/page/log 错误、0 外部/非本地请求、0 存储/网络调用（4 视口）。
- 导出质量：UCI 数据事实、描述统计、15 个相关、7 组分组均值、草稿数字、证据引文/哈希/类别、bundle 结构与 `verificationSummary` 重算、图表/来源/哈希、快速画像 16 个数值列统计与 2 幅图、7 个异常状态、空态占位、XSS 转义、两次生成逐字节一致、无外链/脚本/禁用宣传语——全部通过。
- 视觉：1440/1366/640/320 导出档案预览与快速画像结果溢出 0、裁切 0、字号越界 0、对比度违规 0（最低 5.20:1）、焦点序列可见；工作台预览 1440 同样通过。

## 8. 结论与边界

- **Findings 汇总**：**P0 = 0；P1 = 3（F-T21-01 模态背景 AX 暴露、F-T21-02 启动演示后焦点落 body、F-T21-05 clm-012 文案与引用自相矛盾）；P2 = 5（F-T21-03 标题跳级、F-T21-04 region 名称过长、F-T21-06 p 值格式、F-T21-07 局限近重复、F-T21-08 空态验证级别矛盾）**。`tests/redteam/t21a-a11y-export-selftest.mjs` 因上述 8 项断言失败而退出码 1（Node 18/22、Chrome 20/24 通过，审计完整执行）。
- **红队侧结论**：存在 3 项 P1 与 5 项 P2，**在修复/确认前不建议将 T-21A 视为通过**；未修改产品代码、未合并、未改动 `release/`。建议工程优先评估 P1（模态背景 `inert`/`aria-hidden`、演示启动焦点管理、clm-012 改写与引用一致性），P2 可随 T-21 后续小修一并处理；所有修复均需补对应失败测试后再改产品代码。
- **Edge**：**负责人本机 Windows Edge 158 当前 main 实测 `release_smoke` 59/59、红队 386/386（首次 EBUSY 竞态重试通过），来源为负责人本地补测、非 Agent Team 沙箱环境；团队环境未运行 Edge**，团队仅在 Linux Chrome 157.0.8103.38 实测（本报告 §2 命令输出）。
- **口径**：本报告为**内部自测（非真人测试）**；未做读屏器/真人验收；CDP 模拟视口与 reduced-motion 不等同真机/OS/读屏器；自动检查通过不等同于用户可用或无障碍合规；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**。

## 9. T-21B 最终复验（PR #62 head `ee392a5` · F-T21-01/02/05/06/08 关闭 verified；F-T21-03/04/07 仍开放 P2）

> 日期：2026-12-18  
> 对象：PR #62 `fix/t-21b-a11y-export` head **`ee392a521ea0ce768d5b70c6978a2895b4734a91`**（父 `8f0fe66c4bf9c7efdbe1b41322d08270f39c20c5`）；release **665,670 bytes / SHA-256 `18d21c48f1c6c2a9eae9e05a7ce44af8197c3d38ae9bef3b2f31524a3d79007c`**（`node scripts/build.mjs --out /tmp/t21b-rebuild.html` 重建字节/哈希一致）。  
> 红队分支：`test/t-21b-a11y-export-reverify`（已 rebase 到 `ee392a5`；相对 `ee392a5` 仅改 `tests/redteam/` 与 `docs/qa/`，产品代码 0 改动；最终 head 见共享目录 `expected-head.txt`）。  
> 口径：**内部自测（非真人测试）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**。

### 9.1 工程修复只读核对（`git diff 8f0fe66..ee392a5`）

- `src/ui/app.js`：新增 `syncModalBackgroundIsolation()`，在 `openExportModal`/`closeExportModal`/`openNewModal`/`openQuickProfileModal`/`closeNewModal`/`resetDemo` 调用，对 `#app` 设/恢复 `inert` + `aria-hidden`；新增 `focusGateEntry()` 在 `enterBlocked()` 末尾聚焦 `#gateTitle`；`#gateTitle` 加 `tabindex="-1"` 与 `:focus` 可见 outline；`fmtP` 阈值统一 `< 0.0001` + `fmtPExpression`；分析卡片使用 `fmtPExpression`。
- `src/harness/agents.js`：`fmtP` 统一 `< 0.0001`；相关主张改为 `双侧 p < 0.0001 / p = 0.xxxx`；`no_evidence` 改写读取 `originalClaimTexts`、按 `numberRefs` 生成 studytime 背景复算值说明、保留原主张主题，不再写“没有证据卡或分析产物支持”。
- `src/harness/dossier-content.js`：新增 `verificationLevelLabelFor(replay)`（consistent → `+ 同环境回放`；inconsistent/failed/未回放分别如实表述）；`buildVerificationSummary` 使用该标签。
- `src/harness/export.js`：§11 使用 `verificationLevelLabelFor`；§8 空局限输出「（无已知局限）」；`fmtP` 移除冗余分支。
- `src/ui/styles.css`：`#gateTitle:focus{outline:2px solid var(--primary);outline-offset:2px;border-radius:4px}`。
- `src/ui/template.html`：`<body tabindex="-1">`（不进入顺序 Tab）。
- `tests/unit/t21b-a11y-export.test.js`（134 行，新增）；`scripts/release_smoke.mjs` 新增 2 项（59 → 61）；`release/study-agent.html` 更新为 665,670 B / `18d21c48…d07c`。

### 9.2 P1 / P2 关闭独立复验（真实 Chrome 157 CDP + Node 独立复算）

| Finding | 最终状态 | 独立实测证据（`ee392a5`） |
|---|---|---|
| **F-T21-01**（P1）模态背景 AX 暴露 | **关闭 verified** | 4 视口导出/快速画像打开时 `#app.inert=true`、`aria-hidden="true"`；1440/320 AX 树 `backgroundLandmarks=[]`、`backgroundHeadings=[]`、`backgroundExposed=false`（快速画像 `role=textbox` 仅 2 个模态内输入框；导出 0 个背景 textbox）。Esc 关闭后 `#app.inert=false`、`aria-hidden=null`，AX 树恢复 `main:对话与任务流`（1440/320 `backgroundRestored=true`）；1366/640 DOM 恢复亦通过。新建研究模态同样隔离/恢复（见下）。 |
| **F-T21-02**（P1）启动演示焦点落 body | **关闭 verified** | 4 视口首屏聚焦 `#btnLoadDemo` 真实 `Enter` 进入 HUMAN_GATE：`document.activeElement` 为 `#gateTitle`（`B`「人工闸门」），`visible=true`、`:focus-visible=true`、`outline solid 2px`；随后 8 个 Tab 站均可见且有焦点指示（首站「什么是审稿阻断？」summary）。 |
| **F-T21-05**（P1）clm-012 文案/引用矛盾 | **关闭 verified** | `run-bundle.json` `clm-012`：`claimType=hypothesis`、`verification=needs_evidence`、`section=open_questions`、`artifactIds=["art-analysis-v1"]`、`numberRefs` 为 studytime r/n（值与 analysis 一致）；文案为「待验证假设（原主张 clm-012）：原主张内容「家庭支持是决定数学成绩差异的主要原因。」所指主题，现有分析产物仅提供 studytime 与最终成绩 G3 的观察性关联（r = 0.098，n = 395，不代表因果）作为背景复算值，不能作为该主题的证据或结论；未挂接证据卡，需补充可核对证据后再讨论，不作为研究结论。」——保留「家庭支持」、说明真实复算值与局限、不再声称无分析产物；导出档案含同文案。 |
| **F-T21-06**（P2）p 值格式/阈值 | **关闭 verified** | `research-dossier.md` 无 `p = <`；§5 表格 G2/failures 为 `< 0.0001`、studytime 为 `0.0521`；草稿 clm-007/clm-009 为 `双侧 p < 0.0001`、clm-008 为 `双侧 p = 0.0521`；UI 分析卡片使用 `fmtPExpression`（源码检查 `p = ${esc(fmtP` 已不存在）。 |
| **F-T21-08**（P2）空态验证级别与回放矛盾 | **关闭 verified** | 空 bundle §11：`验证级别：L0–L2 确定性校验（未回放）` 与 `回放状态：not_checked（未回放；模式 not_executed…）` 一致，且不含「同环境回放」；§8 输出「（无已知局限）」；正常演示 bundle 仍为 `L0–L2 确定性校验 + 同环境回放` / `回放状态：consistent（回放一致…）`。 |
| **F-T21-03**（P2）标题跳级 | **仍开放** | 4 视口闸门可见标题仍为 `h1` → `h3`（路由结果）跳级 1 处；`ee392a5` diff 未触及标题层级。 |
| **F-T21-04**（P2）region 名称过长 | **仍开放** | 1440/320 闸门仍 10 个 region，其中 2 个名称 >80 字符（166/172 字符，clm-001/002 决策项拼接整段主张）；`ee392a5` 未改 `gate-decision-item` `aria-label`。 |
| **F-T21-07**（P2）局限近重复 | **仍开放** | `limitations=19` 条，相似度 ≥0.45 近重复对仍为 5 组（(3,8) 0.71、(6,17) 0.62、(9,19) 0.48、(13,15) 0.95、(14,16) 0.64），因果主题 5 条；`ee392a5` 未改 `#combinedLimitations` 去重逻辑。 |

### 9.3 无回归独立确认

- **既有焦点陷阱**：导出弹窗 13 步 Tab 全在模态内、可见、有焦点指示（图表滚动区/技术详情/预览开关/三个下载/关闭/关闭按钮），`.dossier-table-wrap` 不在 Tab 序列；快速画像空态 6 步与结果态 18 步 Tab 全在模态内，含 2 个 `.stat-table-wrap`、2 个 `.dossier-chart-scroll`、导出画像报告按钮；Esc 后焦点分别返回 `#btnRun`、`#btnQuickProfile`（4 视口一致）。320 移动抽屉焦点陷阱保持（`btnNew` ↔ `btnSideClose`，Esc 回 `#btnMobileAgents`）。
- **F1 焦点返回 / `#btnNew` 行为**：桌面 1440 打开新建研究（焦点 `#newQuestion`，`#app` inert/aria-hidden）→ Esc 与「取消」关闭后焦点均回 `#btnNew`（可见、outline solid 2px），`#app` 恢复；移动 640/320 从侧栏 `#btnNew` 打开新建研究 → Esc 关闭后焦点回 `#btnMobileAgents`（可见、不在侧栏/模态、outline solid 2px），侧栏关闭且 `inert=true`，`#app` 恢复；三种入口/尺寸行为无回归。
- **导出内容/视觉**：固定时钟导出哈希更新为 dossier **48,025 B / `7404ec05bfa6a58c809659d362e619bf490497ace42fab3efd52c377c1adfae8`**、bundle **318,018 B / `0d2824c5b6d9ef291424bee563e8b2b9008150c4bc9f2f00d273ae137a706771`**、`art-dossier-v1` `fnv1a64:1dbe390fe1d3e72b`；quick-profile-report 仍 15,293 B / `340f7e77948df7dedd2912cfe133e3f3eda7cf7498b1094d5ac162a25cda784b`。UCI 独立复算（395×33、G3 均值 10.41519/标准差 4.581443、15 相关、7 组均值）、16 数值列统计、证据引文/哈希/类别、bundle 计数/哈希/回放、7 个异常状态、XSS 转义全部保持通过。
- **视觉/动效/安全**：1440/1366/640/320 导出档案预览与快速画像溢出 0、裁切 0、字号越界 0、对比度违规 0（最低 5.20:1）；工作台 1440 通过；`prefers-reduced-motion` 通过；4 视口 0 console/page/log 错误、0 外部/非本地请求、0 存储/网络调用。

### 9.4 红队脚本更新（不删改、不弱化断言）

- `tests/redteam/g1-ui-chrome.redteam.mjs`：更新常量 `T18B_RELEASE_BYTES=665670`、`T18B_RELEASE_SHA=18d21c48…d07c`；`T18B_EXPECT_DOSSIER_BYTES/SHA=48025/7404ec05…fae8`、`T18B_EXPECT_BUNDLE_BYTES/SHA=318018/0d2824c5…6771`、`T18B_EXPECT_DOSSIER_HASH=fnv1a64:1dbe390fe1d3e72b`、`T18B_BASELINE_SECTIONS1_9_SHA=da218578e322f8bc4308d5c886d4006a04e712868d194da3ca9cc1d424915f64`；386 项断言保持。
- `tests/redteam/t19c-internal-selftest.mjs`：更新固定时钟导出哈希常量（dossier/bundle/dossier hash）；新增 release 常量断言（665670 / `18d21c48…d07c`）并纳入 `nodeOk`；12 案例断言未删改/未弱化。
- `tests/redteam/t20b-visual-selftest.mjs`：新增 release 常量断言（665670 / `18d21c48…d07c`）纳入 `ok`；4 视口视觉断言与阈值未改。
- `tests/redteam/t21a-a11y-export-selftest.mjs`：新增 release/导出哈希常量断言（dossier/bundle/quick report/art-dossier-v1）；**加强** F-T21-01（关闭恢复 + AX 背景恢复）、F-T21-02（`#gateTitle` 可见/焦点）、F-T21-05（保留家庭支持 + studytime r/n + 引用一致）、F-T21-06（`p < 0.0001` / `p = 0.0521` 表与草稿一致）、F-T21-08（未回放/一致两种标签 + §8 占位）；新增新建研究模态与 F1 焦点返回检查；F-T21-03/04/07 断言原样保留（未删除/未弱化）。

### 9.5 复跑实际输出（`ee392a5`，Chrome 157.0.8103.38 / Node v22.23.4）

```text
$ sha256sum release/study-agent.html && wc -c release/study-agent.html
18d21c48f1c6c2a9eae9e05a7ce44af8197c3d38ae9bef3b2f31524a3d79007c  release/study-agent.html
665670 release/study-agent.html

$ node scripts/build.mjs --out /tmp/t21b-rebuild.html
{ "ok": true, "bytes": 665670, "sha256": "18d21c48f1c6c2a9eae9e05a7ce44af8197c3d38ae9bef3b2f31524a3d79007c", ... }

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 223  # pass 223  # fail 0   （退出码 0）

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }   （退出码 0）

$ node tests/redteam/t19c-internal-selftest.mjs --report /tmp/t21b-t19c-final.json
{ "ok": true, "nodeOk": true, "browser": "Chrome/157.0.8103.38",
  "edge": { "available": false }, "total": 12, "failed": 0 }   （退出码 0）

$ node tests/redteam/t20b-visual-selftest.mjs --report /tmp/t21b-t20b-final.json
{ "ok": true, "browser": "Chrome/157.0.8103.38",
  "release": { "bytes": 665670, "sha256": "18d21c48…d07c", "ok": true },
  "total": 4, "failed": 0 }   （退出码 0）

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 61, "passed": 61, "failed": 0 } }   （退出码 0）

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 138, "privacyFindings": 0, "dataSource": { "ok": true, "filesVerified": 3, "problems": [] } }
$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 138, "findings": [] }

$ node tests/redteam/t21a-a11y-export-selftest.mjs --report /tmp/t21b-t21a-final.json
NODE audit done: 22/23 checks passed
CHROME 1440x900 / 1366x768 / 640x640 / 320x640 done (errors=0, external=0, storage=0)
{
  "ok": false, "auditComplete": true,
  "release": { "bytes": 665670, "sha256": "18d21c48…d07c", "ok": true },
  "nodeChecksPassed": "22/23", "chromeChecksPassed": "24/26",
  "failedChecks": ["limitationsDeduped", "a11yHeadingNoSkip", "a11yRegionNamesConcise"],
  "findings": [ F-T21-03, F-T21-04, F-T21-07 ]
}   （退出码 1：仅剩未在 T-21B 范围的 3 项 P2；F-T21-01/02/05/06/08 对应检查全部 PASS）
```

> 说明：T-21B 要求的 5 项修复（F-T21-01/02/05/06/08）全部通过；但 `t21a` 严格口径为 **Node 22/23、Chrome 24/26、退出码 1**，未达到任务指令中的“24/24 且退出码 0”——原因仅是 F-T21-03 / F-T21-04 / F-T21-07 三项 P2 在 PR #62 diff 中未修复，红队按“不删改、不弱化断言”原则未移除/未跳过这些断言。若需 `t21a` 全绿退出码 0，需工程补修这三项或由负责人明确将三项 P2 转为接受风险后另行调整口径。

### 9.6 T-21B 最终结论与边界

- **P0 = 0；P1 开放 = 0**（F-T21-01 / F-T21-02 / F-T21-05 全部关闭 verified）；**P2 关闭 = 2**（F-T21-06 / F-T21-08）；**P2 仍开放 = 3**（F-T21-03 / F-T21-04 / F-T21-07，均为非阻断、非 T-21B diff 范围）。
- **回归**：`g1` 386/386、`t19c` 12/12、`t20b` 4/4、Node 223/223、`release_smoke` 61/61、`check`/`privacy`（138 文件 0 命中）全部通过；既有焦点陷阱、Esc 焦点返回、F1 焦点返回与 `#btnNew` 行为无回归。
- **Edge**：**负责人本机 Windows Edge 158 当前 main 实测 `release_smoke` 59/59、红队 386/386（首次 EBUSY 竞态重试通过），来源为负责人本地补测、非 Agent Team 沙箱环境；团队环境未运行 Edge**（本环境仍为 Linux Chrome 157.0.8103.38，`t19c` `edge.available=false`）。
- **口径**：本报告为**内部自测（非真人测试）**；未做读屏器/真人验收；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；未修改产品代码、未合并；未新增 Agent/Flow；未接云/模型；未发帖/部署/提交。

## 10. T-21B P2 补修最终复验（PR #62 head `aebd59a` · F-T21-03/04/07 关闭 verified；0 开放 findings）

> 日期：2026-12-18  
> 对象：PR #62 `fix/t-21b-a11y-export` 新 head **`aebd59aa651bc3fd2b4448862b5b8f0b1db42029`**（父 `ee392a5`）；release **671,107 bytes / SHA-256 `835c1456a812849dbe3e45678af3d32435bccdb06af244c1b4d45165d5d1b53f`**（`node scripts/build.mjs --out /tmp/t21c-rebuild.html` 重建字节/哈希一致）。  
> 红队分支：`test/t-21b-a11y-export-reverify`（已 rebase 到 `aebd59a`；相对 `aebd59a` 仅改 `tests/redteam/` 与 `docs/qa/`，产品代码 0 改动；最终 head 见共享目录 `expected-head.txt`）。  
> 口径：**内部自测（非真人测试）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**。

### 10.1 补修内容只读核对（`git diff ee392a5..aebd59a`）

- `src/ui/app.js`：路由结果/回执与计划卡标题 `h3 → h2`，首屏证据卡条目标题 `h4 → h3`；闸门决策项 `aria-label` 精简为 `处理 ${cat}（${claimId}）：${statusLabel}`，完整主张段落加 `id="gd-claim-${f.id}"` 并由 `aria-describedby` 关联。
- `src/ui/styles.css`：`.ev-mini h4 → .ev-mini h3`（`font-size:13px` 保持不变）。
- `src/harness/limitations.js`（新增，175 行）：确定性 `dedupeLimitations`（字符 n-gram / LCS / edit 相似度阈值 0.42；子句级合并保留独立风险；证据卡 ID 合并为 `ev-004、ev-005`）；`agents.js`（Finalize）、`export.js`（buildRunBundle）、`runtime.js`（#combinedLimitations）统一调用。
- `tests/unit/t21b-p2-fixes.test.js`（新增 136 行）；`scripts/release_smoke.mjs` 新增 1 项（61 → 62）；`release/study-agent.html` 更新为 671,107 B / `835c1456…b53f`。

### 10.2 P2 关闭独立复验（真实 Chrome 157 CDP + Node 独立复算）

| Finding | 最终状态 | 独立实测证据（`aebd59a`） |
|---|---|---|
| **F-T21-03**（P2）标题跳级 | **关闭 verified** | 4 视口闸门可见标题序列：`h1` 研究问题 → `h2` 路由结果/回执 → `h2` 计划问题 → `h3`×5 证据卡 → `h2`×3 闸门三列 → `h3`×3 决定图例，相邻标题向下递增均 ≤1（0 处跳级）；视觉字号保持不变：route-title `16px`、plan-q `16px`、`.ev-mini h3` `13px`、`.gate-col-head h2` `14px`、`.gd-legend-item h3` `13px`（4 视口一致）；标签为 `H2/H2/H3`。 |
| **F-T21-04**（P2）region 名称过长 | **关闭 verified** | 4 视口闸门 5 个决策项 `aria-label` 长度均为 **24–25 字符**（例：「处理 过度推断（clm-011）：待处理 · 阻断」25、「处理 无依据（clm-001）：待处理 · 建议」24），不含「涉及主张」全文；每项 `aria-describedby="gd-claim-fnd-00x"` 指向存在的段落且含「涉及主张：…」完整描述（desc 长度 24/38/141/147 等）；1440/320 AX 树 `longRegions=[]`（>80 字符 region 0 个，region 总数 10）。 |
| **F-T21-07**（P2）局限近重复 | **关闭 verified** | `bundle.limitations` **19 → 13** 条、`dossier.payload.limitations` **12 → 10** 条；两条列表经独立相似度（bigram Dice，阈值 0.45）均 **0 对近重复**；独立风险与证据卡 ID 均保留：因果、葡萄牙/两所、382 重复学生、自报偏差、0–20/G3、缺失值、演示语料/合成、`weak/needs_evidence`、`待补充`、`ev-004`、`ev-005`、哈希口径（bundle 全 12 项；dossier payload 10 条含其非证据卡核心风险）；导出 `research-dossier.md` §8 共 **13** 条且逐条包含在 Markdown 中（含 `ev-004、ev-005` 合并条）。 |

### 10.3 无回归与脚本更新

- **无回归**：F-T21-01（模态背景隔离/关闭恢复/AX 隐藏）、F-T21-02（`#gateTitle` 焦点可见）、F-T21-05（clm-012 文案与引用一致）、F-T21-06（p 值格式统一）、F-T21-08（空态回放标签）全部保持通过；导出/快速画像焦点陷阱与 Esc 返回、F1 焦点返回与 `#btnNew`（1440 回 `#btnNew`、640/320 回 `#btnMobileAgents`）、320 移动抽屉、reduced-motion、4 视口视觉（溢出 0/裁切 0/字号越界 0/对比度 0 违规）保持通过；0 console/page/log 错误、0 外部/非本地请求、0 存储/网络调用。
- **红队脚本更新（不删改、不弱化断言）**：
  - `g1-ui-chrome.redteam.mjs`：release `671107 / 835c1456…b53f`；dossier `47311 / 95bf4486…60ee`、bundle `317138 / 8c8f8457…c8c1`、`art-dossier-v1` `fnv1a64:da8e67f3cbc78dde`、§1–9 归一化哈希 `ee356546…4f85`；386 项保持。
  - `t19c-internal-selftest.mjs`：release 断言与固定时钟导出哈希更新为上述新值；12 案例保持。
  - `t20b-visual-selftest.mjs`：release 断言更新为 `671107 / 835c1456…b53f`；并等待移动抽屉 `#workbench` transform 稳定后再测量（不删改断言；修复并发 Chrome 负载下 640 测量竞态，首轮并发 640 偶发 `rootFits=false`、单独复跑与最终复跑均 4/4）。
  - `t21a-a11y-export-selftest.mjs`：release/导出哈希更新；F-T21-07 检查加强为 `13/10` 条数 + 两列表 0 近重复 + 12 项独立风险/证据卡 ID + §8 13 条；新增 F-T21-03 视觉字号检查与 F-T21-04 `aria-describedby`/名称长度检查；共 52 项检查（Node 23 + Chrome 28 + release 常量 1）全部通过。
- **导出哈希（固定时钟新值）**：`research-dossier.md` **47,311 B / `95bf4486270f797b398a9e19118ae3d83c41bf69fe1ae48618a629cb7fa360ee`**；`run-bundle.json` **317,138 B / `8c8f8457fa87e0f0e4ac85bfd4ed9a6247293f8f749770bda925cf9dce02c8c1`**；`art-dossier-v1` `fnv1a64:da8e67f3cbc78dde`；quick-profile-report 仍 `15,293 B / 340f7e77…cda784b`。

### 10.4 复跑实际输出（`aebd59a`，Chrome 157.0.8103.38 / Node v22.23.4）

```text
$ sha256sum release/study-agent.html && wc -c release/study-agent.html
835c1456a812849dbe3e45678af3d32435bccdb06af244c1b4d45165d5d1b53f  release/study-agent.html
671107 release/study-agent.html

$ node scripts/build.mjs --out /tmp/t21c-rebuild.html
{ "ok": true, "bytes": 671107, "sha256": "835c1456a812849dbe3e45678af3d32435bccdb06af244c1b4d45165d5d1b53f", ... }

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 226  # pass 226  # fail 0   （退出码 0）

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }   （退出码 0）

$ node tests/redteam/t19c-internal-selftest.mjs
{ "ok": true, "nodeOk": true, "browser": "Chrome/157.0.8103.38",
  "edge": { "available": false }, "total": 12, "failed": 0 }   （退出码 0）

$ node tests/redteam/t20b-visual-selftest.mjs
{ "ok": true, "browser": "Chrome/157.0.8103.38",
  "release": { "bytes": 671107, "sha256": "835c1456…b53f", "ok": true },
  "total": 4, "failed": 0 }   （退出码 0；4/4 PASS）

$ node tests/redteam/t21a-a11y-export-selftest.mjs
NODE audit done: 23/23 checks passed
CHROME 1440x900 / 1366x768 / 640x640 / 320x640 done (errors=0, external=0, storage=0)
{ "ok": true, "auditComplete": true,
  "release": { "bytes": 671107, "sha256": "835c1456…b53f", "ok": true },
  "nodeChecksPassed": "23/23", "chromeChecksPassed": "28/28",
  "failedChecks": [], "findings": [] }   （退出码 0）

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 62, "passed": 62, "failed": 0 } }   （退出码 0）

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 140, "privacyFindings": 0, "dataSource": { "ok": true, "filesVerified": 3, "problems": [] } }
$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 140, "findings": [] }
```

### 10.5 最终结论与边界

- **Findings：P0 = 0 / P1 = 0 / P2 开放 = 0**；F-T21-01/02/03/04/05/06/07/08 全部关闭（verified）。
- **回归全绿**：`g1` 386/386、`t19c` 12/12、`t20b` 4/4、`t21a` 52/52（Node 23/23 + Chrome 28/28 + release 常量）退出码 0、Node 226/226、`release_smoke` 62/62、`check`/`privacy` 通过（filesScanned 140，0 命中）、`build.mjs` 重建一致。
- **Edge**：**负责人本机 Windows Edge 158 当前 main 实测 `release_smoke` 59/59、红队 386/386（首次 EBUSY 竞态重试通过），来源为负责人本地补测、非 Agent Team 沙箱环境；团队环境未运行 Edge**（本环境仍为 Linux Chrome 157.0.8103.38，`t19c` `edge.available=false`）。
- **口径**：本报告为**内部自测（非真人测试）**；未做读屏器/真人验收；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；未修改产品代码、未合并；未新增 Agent/Flow；未接云/模型；未发帖/部署/提交。
