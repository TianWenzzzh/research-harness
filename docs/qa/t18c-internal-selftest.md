# T-18C 内部自测报告（非真人测试 · Chrome + Edge 计划）

> 日期：2026-12-18  
> 性质：**内部自测（非真人测试）**。本文为自动化浏览器脚本与只读核对记录，不是用户研究、不是真人走查、不是读屏器人工验收，也不能替代无障碍合规评估。  
> 角色：红队与质量（独立于工程；本轮只写入 `tests/redteam/` 与 `docs/qa/`，未修改产品代码、`tests/unit/`、`design/`、`release/`）  
> 验收对象：PR #54 `feat/t-18b-dossier-export` @ `761cf36a274e3f34aa6fb308eea2fdb7d115311f`（main 基线 `0ec0a16c4f5935143cdf628f7c3b8ee9d26a5a63`）；`release/study-agent.html` **617,437 bytes / SHA-256 `bccd04d599580a5e2505f0165956c87f8c8641a9d54d0c5b584cf185fde804dd`**（`build.mjs` 重建与 `761cf36` 提交一致）。  
> 自测脚本：`tests/redteam/t18c-internal-selftest.mjs`（真实 Chrome/CDP；支持 `CHROME_BIN` 指向 Microsoft Edge）。  
> 口径：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；本报告不能写成“用户可用 / 无障碍合规 / 已完成签核”。

## 1. 执行环境与浏览器

- 系统：Linux（容器，非交互会话）；Node `v22.23.4`。
- 实际运行浏览器：**Google Chrome 157.0.8103.38**（`/opt/google/chrome/chrome`；`CHROME_BIN` 未指定时脚本自动探测）。
- **Microsoft Edge：本环境不可用，未运行、未编造结果。** 探针命令与实际输出：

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

- **Edge 复现步骤（安装 Edge 后由持有环境者补跑；同一脚本、同一 head、同一 release）**：
  1. 确认 Edge 可执行路径（Linux 常见 `/usr/bin/microsoft-edge-stable` 或 `/usr/bin/microsoft-edge`；Windows 常见 `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`；macOS 常见 `/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge`）。
  2. 运行：`CHROME_BIN=/path/to/msedge node tests/redteam/t18c-internal-selftest.mjs --report private/t18c/edge-report.json`
  3. 核对输出 JSON 的 `browser` 字段应为 `Edg/...`（而非 `Chrome/...`），并确认 `total: 12` 与逐 case `flags`；若 Edge 版本不支持 `--headless=new`，仅调整脚本启动参数，不改变断言或 CSS 视口/缩放度量。
  4. 人工补充（非真人测试范围）：在 Edge 里打开 `file://.../release/study-agent.html`，用 Ctrl+加号/浏览器菜单将缩放调到 125%/150%，窗口调到 1440×900、1366×768、640×640、320×640，从页首按 Tab 并核对 `closedDrawerNotInTabOrder`（见 §4.1）与导出弹窗底部按钮可见性（见 §4.2），同时用 DevTools Console/Network/Application 复核 0 报错、0 外链、无存储写入。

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

## 3. 自测结果（Chrome 157.0.8103.38 · 12/12 case 已执行）

命令与实际输出摘要：

```text
$ node tests/redteam/t18c-internal-selftest.mjs
...（每 case 一行 PASS/FAIL；JSON 结果写入 private/t18c/report.json）
{
  "ok": false,
  "browser": "Chrome/157.0.8103.38",
  "total": 12,
  "failed": 3,
  "failedCases": [
    { "id": "640x640@150%", "flags": { "closedDrawerNotInTabOrder": false } },
    { "id": "320x640@125%", "flags": { "modalButtonsInView": false } },
    { "id": "320x640@150%", "flags": { "closedDrawerNotInTabOrder": false, "modalButtonsInView": false } }
  ]
}
退出码 1（因记录到下方 P1 finding 与附加观察 flag；非脚本环境崩溃）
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
| 640×640@150% | 427×427 | **sidebar（关闭的侧栏，离屏）** | 6 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | **P1 finding C1** |
| 320×640@125% | 256×512 | btnMobileAgents | 5 | 0/0/0/0 | 4.93:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | 观察 C2：弹窗底部按钮在初始视口外（弹窗内可滚动/键盘可达） |
| 320×640@150% | 213×427 | **sidebar（关闭的侧栏，离屏）** | 6 | 0/0/0/0 | 5.19:1 | 1 / 0 / 0 | 0 | 0 / 0 / 空 | 通过 | 47,715 B，含 §10–§12 | **P1 finding C1** + 观察 C2 |

汇总（12 case）：

- **0 外链**：静态 `a/link/script/img/iframe/object/embed` 外部 `href/src` 命中 0；每 case 实际只请求 1 个 `file://.../release/study-agent.html`（无 http/ws、无非本地请求）。
- **0 报错**：12/12 case `consoleErrors=[]`、`pageErrors=[]`、`logErrors=[]`。
- **无存储写入**：12/12 case `window.__storageWrites=[]`、localStorage+sessionStorage 键数 0、`document.cookie=''`。
- **对比度**：48 次扫描（4 态 × 12 case）违规 0；最低 4.93:1（11 个 case）；320×640@150% 最低 5.19:1。注意：自动对比度扫描不等同于无障碍合规。
- **无横向溢出**：12/12 case 在空态、闸门、定稿、导出弹窗均为 `documentElement.scrollWidth - innerWidth = 0`（`body.scrollWidth` 亦为 0）。
- **键盘主流程**：12/12 case 通过——Tab 到达并 Enter 启动演示；Enter 接受 3 条 blocker；定稿导出按钮获得焦点；Enter 打开导出弹窗；弹窗内 Tab 不逃逸且到达 Markdown 下载按钮（即使初始在视口外，浏览器将焦点滚入视口，`focusedDownloadInView=true`）；Enter 触发真实下载；Esc 关闭后焦点回到 `#finalizeCard [data-export="finalize"]`。
- **未覆盖/限制**：Edge 未运行（见 §1）；未做真实 Chrome 图形界面菜单缩放（使用 CDP 设备度量模拟 CSS 视口+DPR，建议人工在真实浏览器菜单缩放复核）；未做读屏器/真人测试；未做 Windows/macOS 字体差异与高 DPI 真机验证。

## 4. Findings（T-18C 内部自测）

### 4.1 Finding C1 — **P1 / major**：150% 缩放下，关闭的离屏侧栏抽屉进入 Tab 顺序并吞掉首个焦点

- **文件与行号**：
  - `src/ui/template.html:16`：`<aside class="sidebar" id="sidebar" aria-label="导航与科研 Agent 列表">`（关闭态未设 `inert` / `aria-hidden` / `hidden`）。
  - `src/ui/styles.css:67-71`：基础 `.sidebar{...overflow-y:auto;overflow-x:hidden;...}`（侧栏是可滚动容器）；`src/ui/styles.css:829-833`：≤1023px 移动布局 `.sidebar{position:fixed;...transform:translateX(-105%);...}` 与 `.sidebar.open{transform:translateX(0)}`（关闭时只是移出视口、仍在布局中）。
  - `src/ui/app.js:2082-2097`（`setDrawerTabOrder`）：关闭时只把侧栏内后代控件设 `tabindex="-1"`，未处理容器自身可滚动可聚焦；`src/ui/app.js:2099-2111`（`syncDrawerAccessibility`）：只同步 ☰ 的 `aria-expanded/aria-label`，未设置侧栏 `inert/aria-hidden/visibility`；`src/ui/app.js:2179-2191`（`closeMobileDrawers`）。
- **期望**：移动布局下侧栏关闭时完全不在 Tab 顺序中；从页首按 Tab 应直接落到可见主界面入口（☰ `#btnMobileAgents`），不出现不可见焦点。
- **实际**：当视口高度缩到 **427 CSS px**（150% 缩放下的 640×640 或 320×640 窗口）时，侧栏内容高度大于视口（`scrollHeight 490/506 > clientHeight 427`），Chrome 把可滚动的关闭侧栏当作可聚焦区域；从 `body` 按第一次 Tab，焦点落到 `aside#sidebar`（`tabIndex=-1`，矩形位于视口左侧之外 `left≈-300.30..-14.30` @640@150、`-187.85..-8.94` @320@150）而不是 `#btnMobileAgents`；第二次 Tab 才到 ☰。焦点落在离屏区域，无可见焦点指示，违反 T-18A「关闭抽屉移出 Tab 顺序」与键盘焦点可见要求。
- **复现输入**：
  1. 打开 `release/study-agent.html`（head `761cf36`，617,437 B / `bccd04d5…04dd`）；
  2. CDP 设置 `width=427, height=427, deviceScaleFactor=1.5`（或 `width=213, height=427, deviceScaleFactor=1.5`），重新加载；
  3. 执行 `document.body.focus()` 后发送真实 `Tab` 键；
  4. 实际 `document.activeElement` 为 `ASIDE#sidebar`（`scrollHeight=490/506, clientHeight=427`）；期望为 `BUTTON#btnMobileAgents`。
  - 自动复现：`node tests/redteam/t18c-internal-selftest.mjs` → case `640x640@150%`、`320x640@150%` 的 `closedDrawerNotInTabOrder=false`（退出码 1）。
  - 说明：该问题由 T-18A 移动抽屉实现与可滚动容器行为暴露，非 T-18B 引入（在 `0ec0a16..761cf36` 中 `template.html/styles.css` 未改，`app.js` 仅改 `uiArtifacts` 档案产物说明文字；`setDrawerTabOrder` 在 T-18A 引入/保持）。
- **建议（不在本轮修改产品代码）**：
  - 关闭态对抽屉容器（`#sidebar`、`#workbench`）加 `inert` 或 `aria-hidden="true"` + `visibility:hidden`（配合过渡结束）或在该状态下 `overflow:hidden`，使容器自身不可聚焦；或对容器设 `tabindex="-1"` 并确保不进入顺序焦点（`inert` 更彻底）。
  - 建议先补失败测试：在已有 T-18C 脚本/后续单测中加入「高度 ≤490px、移动布局、关闭态侧栏首 Tab 不得进入 `#sidebar`」，并复验 1440/1366/640/320 与 125%/150% 缩放。

### 4.2 观察 C2 — minor（非 P0/P1）：320×640 窗口在 125%/150% 缩放下导出弹窗底部按钮初始在视口外（弹窗内可滚动）

- 现象：320×640@125%（CSS 256×512）导出弹窗 `modalScrollHeight=603 > clientHeight=449`；320×640@150%（CSS 213×427）`660 > 374`。四个底部按钮初始只有第 1 个（Markdown）在视口内（125%），150% 时四个都在弹窗滚动区下方（`top≈514..675 > innerHeight 427`）。弹窗具备 `overflow-y:auto`（`src/ui/styles.css:685`）与窄屏 `.modal-foot{flex-direction:column}`（`src/ui/styles.css:963-964`），可滚动到达；键盘 Tab 到达 Markdown 按钮时浏览器自动把焦点滚入视口（`focusedDownloadInView=true`），下载成功，焦点陷阱不逃逸。
- 影响：在极小窗口叠加高缩放时，底部「导出 JSON/轨迹/关闭」需要用户滚动弹窗；非阻断，不丢功能，但可访问性/可见性体验偏弱。
- 文件：`src/ui/styles.css:685`（`.modal{max-height:88vh;overflow-y:auto}`）、`src/ui/styles.css:963-964`（窄屏 footer 纵向按钮列）；`src/ui/app.js:2648-2663`（导出清单与底部按钮模板）。
- 建议：若后续收口小屏高缩放，可压缩弹窗头部/预览或在窄高视口固定底部按钮区；当前仅记录，不改产品代码。

## 5. 结论与边界（T-18C）

- **Chrome 自测核心项 12/12 通过**：0 外链、0 console/page/log 报错、无存储写入、对比度 48 次扫描 0 违规（最低 4.93:1）、无横向溢出、键盘主流程（启动→闸门→接受→定稿→导出弹窗→Tab 下载→Esc 返回）全部完成。
- **发现 1 项 P1（C1）**：150% 缩放下（CSS 高 427px）关闭的离屏 `#sidebar` 进入 Tab 顺序并吞掉首页首个焦点，违反 T-18A 关闭抽屉移出 Tab 顺序与焦点可见要求；另有 1 项 minor 观察 C2（导出弹窗底部按钮在高缩放下需内部滚动）。**未发现 P0。**
- **Edge 未运行**（环境无 Edge，已记录探针输出与复现步骤，未编造结果）。
- **性质与口径**：本报告为**内部自测（非真人测试）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动检查通过不等于用户可用或无障碍合规。
