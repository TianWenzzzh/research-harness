# T-18C 内部自测报告（非真人测试 · Chrome + Edge 计划）

> 日期：2026-12-18（最终复验）  
> 性质：**内部自测（非真人测试）**。本文为自动化浏览器脚本与只读核对记录，不是用户研究、不是真人走查、不是读屏器人工验收，也不能替代无障碍合规评估。  
> 角色：红队与质量（独立于工程；只写入 `tests/redteam/` 与 `docs/qa/`，未修改产品代码、`tests/unit/`、`design/`、`release/`）  
> 验收对象：PR #54 `feat/t-18b-dossier-export` **最终 head `d1dde7ae0488d95df85d0e2bbc3f20db4d498393`**（含 C1 修正 `636c8f3`、C2 修正 `d1dde7a`；main 基线 `0ec0a16c4f5935143cdf628f7c3b8ee9d26a5a63`）；`release/study-agent.html` **618,219 bytes / SHA-256 `ef69d8059f7ca098722e7facf37e880641e33d4c45c1649b22bc3e4d59daf707`**（`build.mjs` 重建与 `d1dde7a` 一致）。  
> 自测脚本：`tests/redteam/t18c-internal-selftest.mjs`（真实 Chrome/CDP；支持 `CHROME_BIN` 指向 Microsoft Edge）。  
> 口径：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；本报告不能写成“用户可用 / 无障碍合规 / 已完成签核”。

## 1. 执行环境与浏览器

- 系统：Linux（容器，非交互会话）；Node `v22.23.4`。
- 实际运行浏览器：**Google Chrome 157.0.8103.38**（`/opt/google/chrome/chrome`；`CHROME_BIN` 未指定时脚本自动探测）。
- **Microsoft Edge：本环境不可用，未运行、未编造结果（环境限制保留）。** 探针命令与实际输出：

```text
$ for b in microsoft-edge microsoft-edge-stable microsoft-edge-beta microsoft-edge-dev msedge; do command -v "$b" && echo FOUND:$b; done
（无输出，退出码 1）

$ ls -d /opt/microsoft* /usr/lib/microsoft* /snap/bin/microsoft* /usr/bin/microsoft-edge* /opt/microsoft/msedge
ls: cannot access '/opt/microsoft*': 没有那个文件或目录
ls: cannot access '/usr/lib/microsoft*': 没有那个文件或目录
ls: cannot access '/snap/bin/microsoft*': 没有那个文件或目录
ls: cannot access '/usr/bin/microsoft-edge*': 没有那个文件或目录
ls: cannot access '/opt/microsoft/msedge': 没有那个文件或目录

$ find /opt /usr/bin /usr/lib /snap /home /root -maxdepth 4 \( -iname '*msedge*' -o -iname 'microsoft-edge*' \) 2>/dev/null
（无输出）

$ dpkg -l | grep -i -E 'microsoft-edge|msedge'
（无输出）

$ apt-cache policy microsoft-edge-stable
（无输出）

$ /usr/local/bin/google-chrome --version
Google Chrome 157.0.8103.38
```

- **Edge 复现步骤（安装 Edge 后由持有环境者补跑；同一脚本、同一 head `d1dde7a`、同一 release）**：
  1. 确认 Edge 可执行路径（Linux 常见 `/usr/bin/microsoft-edge-stable` 或 `/usr/bin/microsoft-edge`；Windows 常见 `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`；macOS 常见 `/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge`）。
  2. 运行：`CHROME_BIN=/path/to/msedge node tests/redteam/t18c-internal-selftest.mjs --report private/t18c/edge-report.json`
  3. 核对输出 JSON 的 `browser` 字段应为 `Edg/...`（而非 `Chrome/...`），并确认 `total: 12`、`ok: true` 与逐 case `flags`；若 Edge 版本不支持 `--headless=new`，仅调整脚本启动参数，不改变断言或 CSS 视口/缩放度量。
  4. 人工补充（非真人测试范围）：在 Edge 里打开 `file://.../release/study-agent.html`，用 Ctrl+加号/浏览器菜单将缩放调到 125%/150%，窗口调到 1440×900、1366×768、640×640、320×640，从页首按 Tab 核对 `closedDrawerNotInTabOrder`（§4.1）与导出弹窗底部按钮可见性（§4.2），同时用 DevTools Console/Network/Application 复核 0 报错、0 外链、无存储写入。

## 2. 测试矩阵与缩放方法

- 基准视口（4 个）：`1440×900`、`1366×768`、`640×640`、`320×640`。
- 缩放（2 档）：`125%`、`150%`，与 4 个基准视口组合共 **12 个 case**。
- 缩放模拟方法（CDP，真实 Chrome 执行）：`Emulation.setDeviceMetricsOverride({ width: round(baseW/zoom), height: round(baseH/zoom), deviceScaleFactor: zoom, mobile: false })`，随后重新加载 release。等价于浏览器页面缩放后的 CSS 视口收缩与 DPR 变化；**不是**操作系统显示缩放、不是读屏器放大、也不是物理手机设备测试。各 case 的实际 CSS 视口见下表，其中 1366@150%（CSS 911×512）、1440@150%（960×600）进入 ≤1023px 移动布局。
- 每个 case 的流程（键盘操作主流程）：
  1. 从 `document.body` 开始真实 CDP `Tab`，直到焦点到达「载入内置示例任务」按钮（`data-load-demo`），按 `Enter` 启动内置演示；
  2. 等待进入 HUMAN_GATE（3 个开放 blocker），按 `Enter` 连续接受 3 条 blocker（第 2/3 次由产品 `focusGateNext` 保留焦点）；
  3. 等待定稿卡出现并确认焦点落在 `#finalizeCard [data-export="finalize"]`，按 `Enter` 打开导出弹窗；
  4. 在导出弹窗内按真实 `Tab` 遍历（核对不逃出弹窗焦点陷阱）直到焦点到达「导出 Markdown 档案」，按 `Enter` 触发真实下载；校验下载的 `research-dossier.md` 含标题、§10 图表 SVG、§11 验证摘要、§12 证据来源表且无脚本/外链 JS/CSS；
  5. 按 `Escape` 关闭导出弹窗并核对焦点回到定稿导出按钮。
- 每个 case 检查：空态/闸门/定稿/导出弹窗四态的横向溢出、对比度（WCAG 相对亮度阈值 4.5:1，字号≥24 或 ≥18.66 粗体按 3:1）；静态扫描外部 `href/src` 属性；CDP `Network.requestWillBeSent` 外链/非本地请求；Console/Page/Log 错误；注入的 `Storage.prototype.setItem` 与 `document.cookie` 写入监控；`localStorage/sessionStorage` 键数与 `document.cookie`。

## 3. 最终自测结果（Chrome 157.0.8103.38 · head `d1dde7a` · 12/12 PASS、退出码 0）

命令与实际输出摘要：

```text
$ node tests/redteam/t18c-internal-selftest.mjs
PASS 1440x900@100% ... PASS 320x640@150% （12 行 PASS）
{
  "ok": true,
  "browser": "Chrome/157.0.8103.38",
  "html": ".../release/study-agent.html",
  "total": 12,
  "failed": 0,
  "failedCases": []
}
退出码 0
```

| Case | CSS 视口（模拟） | 首个 Tab 落点 | 到「载入演示」Tab 次数 | 横向溢出 空态/闸门/定稿/弹窗 | 对比度最低（4 态 0 违规） | 请求数/外链/非本地 | Console+Page+Log 错误 | 存储写入/键数/cookie | 键盘主流程 | 下载 dossier | 备注 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1440×900@100% | 1440×900 | btnNew | 4 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | — |
| 1366×768@100% | 1366×768 | btnNew | 4 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | — |
| 640×640@100% | 640×640 | btnMobileAgents | 4 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | — |
| 320×640@100% | 320×640 | btnMobileAgents | 5 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | — |
| 1440×900@125% | 1152×720 | btnNew | 4 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | — |
| 1440×900@150% | 960×600 | btnMobileAgents | 4 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | ≤1023 移动布局 |
| 1366×768@125% | 1093×614 | btnNew | 4 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | — |
| 1366×768@150% | 911×512 | btnMobileAgents | 4 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | ≤1023 移动布局 |
| 640×640@125% | 512×512 | btnMobileAgents | 5 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | — |
| 640×640@150% | 427×427 | btnMobileAgents | 5 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | C1 已修验证 |
| 320×640@125% | 256×512 | btnMobileAgents | 5 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | C2 已修验证（按钮全部在视口内） |
| 320×640@150% | 213×427 | btnMobileAgents | 5 | 0/0/0/0 | 5.19:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | C1 + C2 已修验证 |

汇总（12 case）：

- **0 外链**：静态 `a/link/script/img/iframe/object/embed` 外部 `href/src` 命中 0；每 case 实际只请求 1 个 `file://.../release/study-agent.html`（无 http/ws、无非本地请求）。
- **0 报错**：12/12 case `consoleErrors=[]`、`pageErrors=[]`、`logErrors=[]`。
- **无存储写入**：12/12 case `window.__storageWrites=[]`、localStorage+sessionStorage 键数 0、`document.cookie=''`。
- **对比度**：48 次扫描（4 态 × 12 case）违规 0；最低 4.93:1（11 个 case）；320×640@150% 最低 5.19:1。注意：自动对比度扫描不等同于无障碍合规。
- **无横向溢出**：12/12 case 在空态、闸门、定稿、导出弹窗均为 `documentElement.scrollWidth - innerWidth = 0`（`body.scrollWidth` 亦为 0）。
- **键盘主流程**：12/12 case 通过——Tab 到达并 Enter 启动演示；Enter 接受 3 条 blocker；定稿导出按钮获得焦点；Enter 打开导出弹窗；弹窗内 Tab 不逃逸且到达 Markdown 下载按钮（`focusedDownloadInView=true`）；Enter 触发真实下载；Esc 关闭后焦点回到 `#finalizeCard [data-export="finalize"]`。
- **未覆盖/限制**：Edge 未运行（见 §1）；未做真实 Chrome 图形界面菜单缩放（使用 CDP 设备度量模拟 CSS 视口+DPR，建议人工在真实浏览器菜单缩放复核）；未做读屏器/真人测试；未做 Windows/macOS 字体差异与高 DPI 真机验证。

## 4. Findings 状态（T-18C 内部自测）

### 4.1 C1 — **已关闭（verified）**：150% 缩放下关闭的离屏侧栏抽屉曾进入 Tab 顺序并吞掉首个焦点

- **原问题（`761cf36` 基线）**：`640×640@150%`（CSS 427×427）与 `320×640@150%`（CSS 213×427）时，关闭侧栏 `#sidebar` 因 `overflow-y:auto` 且 `scrollHeight 490/506 > clientHeight 427` 成为可聚焦滚动区，首 Tab 落到离屏 `aside#sidebar` 而非 ☰ `#btnMobileAgents`。位置：`src/ui/template.html:16`、`src/ui/styles.css:67-71,829-833`、`src/ui/app.js:2082-2097,2099-2111`。
- **工程修正（只读核对，`636c8f3`）**：`src/ui/app.js:2082-2098` `setDrawerTabOrder(container, tabbable)` 在关闭态对容器设 `inert` 并将容器自身纳入 `tabindex=-1` 管理，打开态移除 `inert` 并恢复原 `tabindex`；仍由 `syncDrawerAccessibility`（`src/ui/app.js:2105`）按侧栏/工作台状态调用。新增单测 `tests/unit/t18c-closed-drawer-focus.test.js`（3 项）与 smoke `t18c-150pct-zoom-closed-drawer-not-focusable`。
- **最终实测（`d1dde7a`，Chrome 157，`t18c-internal-selftest.mjs` 12/12）**：
  - `640×640@150%`：CSS 427×427，`#sidebar` `inert=true`、`tabIndex=-1`、`scrollHeight 490 > clientHeight 427`；首 Tab = **`btnMobileAgents`**（非 sidebar，`closedDrawerNotInTabOrder=true`），到演示按钮共 5 次 Tab。
  - `320×640@150%`：CSS 213×427，`#sidebar` `inert=true`、`tabIndex=-1`、`scrollHeight 506 > 427`；首 Tab = **`btnMobileAgents`**（`closedDrawerNotInTabOrder=true`），到演示按钮共 5 次 Tab。
  - 12/12 case `closedDrawerNotInTabOrder=true`；原 379 项 Chrome 脚本中 T-18A/T-18C 抽屉相关项（打开/关闭/焦点返回/关闭移出 Tab 顺序/断点）均通过，无弱化。
- **结论**：**C1 关闭（verified）**。

### 4.2 C2 — **已关闭（verified）**：320×640@125%/150% 导出弹窗底部按钮曾初始在视口外

- **原问题（`761cf36` 基线）**：`320×640@125%`（CSS 256×512）modal `scrollH 603 > clientH 449`、`320×640@150%`（CSS 213×427）`660 > 374`，底部 4 按钮需滚动弹窗才可见（125% 仅首个可见，150% 全在视口外）。
- **工程修正（只读核对，`d1dde7a`）**：`src/ui/app.js:2648-2668` 导出弹窗拆分为 `.modal-body`（独立可滚动内容区）+ 固定 `.modal-foot`；`src/ui/styles.css:700-703` `#exportModal .modal{display:flex;flex-direction:column;overflow:hidden}`、`.modal-body{flex:1 1 auto;min-height:0;overflow-y:auto}`、`.modal-foot{flex:none;margin-top:8px}`。`openExportModal` 同时重置 `.modal-body.scrollTop=0`；技术详情清单补齐 `charts/verificationSummary/evidenceSources`（`src/ui/app.js:2657-2664`）。新增单测 `tests/unit/t18c-closed-drawer-focus.test.js`（C2 + 技术详情）与 smoke `t18c-320-zoom-export-modal-footer-visible`。
- **最终实测（`d1dde7a`，Chrome 157，`t18c-internal-selftest.mjs` 12/12）**：
  - `320×640@125%`（CSS 256×512）：`modal` 450.5px 高、`overflowY=hidden`、`scrollOverflow=0`；`.modal-body` `scrollH 418 > clientH 256`（`overflowY=auto`，内容可滚动）；底部 4 按钮 rect y `307.5..468.3` 全部在视口 `512` 内且顺序纵向堆叠，`modalButtonsInView=true`；Tab 可达 Markdown 并成功下载 47,715 B。
  - `320×640@150%`（CSS 213×427）：`modal` 375.75px 高、`overflowY=hidden`；`.modal-body` `scrollH 475 > clientH 181`（可滚动）；底部 4 按钮 rect y `227.6..388.4` 全部在视口 `427` 内，`modalButtonsInView=true`；Tab 可达、下载成功。
  - 12/12 case `modalButtonsInView=true`，四态横向溢出均 0；键盘焦点陷阱不逃逸。
- **结论**：**C2 关闭（verified）**。

### 4.3 新增回归 finding F1 — **P1 / major（仍开放，阻塞 379 项全绿）**：从移动侧栏打开「新建研究」弹窗后关闭，焦点丢失到 `body`（原返回目标 `#btnNew` 已因 C1 `inert` 不可聚焦）

- **文件与行号（`d1dde7a`）**：
  - `src/ui/app.js:2860-2873`（`openNewModal`）：打开新建研究弹窗时执行 `view.mobileAgentsOpen = false; syncLayout()`（第 2863 行），把仍含触发按钮 `#btnNew` 的侧栏关闭并置 `inert`。
  - `src/ui/app.js:2896-2921`（`closeNewModal`）：`target = (trigger && trigger.isConnected) ? trigger : ...`（2917 行）仍选中 `#btnNew`；`target.focus()`（2920 行）作用于 `inert` 子树内元素失败，且没有回退到可见入口 `#btnMobileAgents`，弹窗隐藏后焦点停在 `body`。
  - `src/ui/app.js:2082-2098`（`setDrawerTabOrder`）：C1 给关闭态抽屉加 `inert` + 容器 `tabIndex=-1`（正确）；与 2917-2920 旧返回逻辑冲突。
- **期望**：关闭新建研究弹窗（取消/Esc/关闭按钮）后，焦点应返回**可见且可聚焦**的入口：推荐 `#btnMobileAgents`（☰，移动端打开侧栏的可见入口）或重新打开侧栏并聚焦 `#btnNew`；不得停在 `body` 或离屏/`inert` 控件。
- **实际（真实 Chrome，`320×640@100%` 真实抽屉流程）**：
  1. 打开 `release/study-agent.html`（head `d1dde7a`，618,219 B / `ef69d805…f707`），视口 320×640；
  2. 点 ☰ `#btnMobileAgents` 打开侧栏（焦点入 `#btnSideClose`，`sidebar.inert=false`）；
  3. 点 `#btnNew` 打开新建研究弹窗（`newQuestion` 获焦，侧栏自动关闭：`sideOpen=false, inert=true, btnNewTab=-1`）；
  4. 点 `#newCancel`（或按 Esc）关闭弹窗 → **`document.activeElement` 为 `BODY`（`id=""`）**，`inert=true`、`sideOpen=false`、`btnNewTab=-1`。
  - 自动复现：`node tests/redteam/g1-ui-chrome.redteam.mjs` → **378/379**，唯一失败 `C.wg107-320-new-research-close-focus-return`（detail `{"newFocusReturn":""}`）；该断言在 `761cf36` 基线通过（返回 `btnNew`）。
  - 说明：这是 C1 修正（`636c8f3`）引入的交互回归；`t18c-internal-selftest.mjs` 12 个缩放/主流程 case 未覆盖新建研究弹窗，既有 379 项回归断言捕获了它。未修改/未弱化该断言。
- **建议（本轮红队不改产品代码）**：
  - 在 `closeNewModal` 选择焦点返回目标时判断目标是否可见/不在 `inert` 子树；若触发按钮位于关闭的移动侧栏内，回退到 `#btnMobileAgents`（或将 `view.mobileAgentsOpen` 恢复为 true 后聚焦 `#btnNew`）。
  - 修复后与本轮红队确认 `C.wg107-320-new-research-close-focus-return` 的期望（旧断言固定 `btnNew`；若采用回退 ☰，需红队按新可见契约同步断言并保留「焦点不得为 body/不得落入 inert」的加强项），并补 1440 桌面与 320/640 移动 Esc/取消/关闭按钮路径。

## 5. 结论与边界（T-18C 最终复验 `d1dde7a`）

- **Chrome 内部自测 12/12 通过、退出码 0**：0 外链、0 console/page/log 报错、无存储写入、对比度 48 次扫描 0 违规（最低 4.93:1）、无横向溢出、键盘主流程全部完成。
- **C1、C2 均已关闭（verified）**：150% 缩放下关闭侧栏不再进入 Tab 顺序；320×640@125%/150% 导出弹窗底部按钮初始全部在视口内且内容区可滚动。
- **新增 1 项 P1（F1，开放）**：移动侧栏「新建研究」弹窗关闭后焦点丢失到 `body`（`src/ui/app.js:2896-2921` 与 C1 `inert` 冲突）；导致 379 项 Chrome 套件 **378/379**，需工程修复后再合并。
- **Edge 未运行**（环境无 Edge，已保留探针输出与复现步骤，未编造结果）。
- **性质与口径**：本报告为**内部自测（非真人测试）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动检查通过不等于用户可用或无障碍合规。
