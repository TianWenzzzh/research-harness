# T-103C 红队独立复验 · Agent 详情 + Leader–Partner 协作面板

> 角色：红队与质量（独立于工程；只读规格、源码与 `release/` 产物；只写 `tests/redteam/` 与 `docs/qa/`，不改 `src/`、`web/`、`site/`、`release/`、`scripts/`、`design/`）。  
> 基线：`git fetch origin` 后实测 `origin/main` = `4af086c2c25f4c46162eee12be86a4ca320d6745`（`4af086c`，`feat(offline): T-103B Agent 详情与 Leader–Partner 协作面板 (#190)`），与本地 `HEAD` 一致（任务卡所述上一轮 `4af086c` 即当前 `main`）。仓库为单提交快照（`git rev-list --count HEAD` = 1），无法直接 `git diff` 更早基线；共享层未改以 T-103B 单测锁定哈希 + 确定性构建核对为证。  
> 环境：Linux 沙箱，Node `v22.23.4`，Chrome `157`（`/opt/google/chrome/chrome`，headless + CDP），日期 2026-12-22；`gh auth status` 未登录任何 GitHub 主机（无 push/PR/远端 CI）。  
> 本次新增：`tests/redteam/t103c-agent-collab.mjs`、`docs/qa/t-103c-agent-collab.md`；运行证据写 `private/t103c/`（`.gitignore` 已忽略，不入库）。  
> 口径：内部自动化验收 + 真实 Chrome/CDP（只读本地 `file://release/study-agent-harness.html`）；**不是真人测试、不是读屏器人工走查、不是真机/跨浏览器验收、不是部署后公网验收**；真人测试保持 **0/0**；「门禁全绿」不等于「用户可用」。

## 1. 结论摘要

- **独立脚本**：`tests/redteam/t103c-agent-collab.mjs`（`static` + `ui` + `gates` 三段；默认写 `private/t103c`，支持 `--sections` / `--strict-p2`）。
  - 实际运行：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t103c-agent-collab.mjs --out private/t103c` → **EXIT=1**（因未关闭 P1 发现；非门禁失败）。
  - 报告：`private/t103c/t103c-report.json`：**349 项检查，279 通过 / 70 失败 / 0 not-run**；失败按严重级别：`P0=0 / P1=24 / P2=46`；**按问题去重：P0=0、P1=4、P2=10**（14 个问题；失败检查全部归属这 14 个问题，非发现类失败 0）；真实截图 **57 张**（`private/t103c/shots/`）。
- **门禁全部通过（12/12）**：Node **327/327**、`harness-ui-selftest` **228/228**、`cloud_ui_smoke` **133/133**、`g3_material_check --strict` **25/25**、`t30a --strict --no-network` **20/21（openP0=0 / openP1=0 / openP2=1 已知 `site-link-count-zero`）**、`t30b-site-chrome` **3/3 检查（4/4 视口）**、`perf_budget` **ok:true / problems:[]**、`t102-final --sections visual` **96/96**、`t103_audit` **34/34**、`t103b_audit` **83/83**、`t90-crosslink` **100 项 98 通过 / 0 失败 / 2 信息**、`t92-export-replay` **115/115**。
  - **注意**：工程自带的 `t103b_audit` 83/83 全绿，但本轮独立复验仍发现 4 项 P1（见 §2）——现有 83 项未覆盖协作图 1024/768 布局、T-95 文案二次改写、`#draftCard` 选择器与新建弹窗叠加。
- **P1 = 4 项（均未关闭）**：
  1. **T103C-01** 协作面板接力图在 1024/768 被压到 **73px** 节点宽（高 462px）、Methodologist/Synthesizer 节点横向溢出、按钮与 `art-*` 折成 4–6 行；1440 节点 113px，5 个交接产物 ID 在箭头上全部被省略为 `art-miss…` 等。
  2. **T103C-02** T-95 文案归一化对 `document.body` 全量改写（含新面板），把 Conductor 等待任务「等待人工闸门 · 等待你处理 3 项阻断」改写成 **「等待人工 · 等待人工： 3 项阻断」**（Conductor 详情、协作面板 Leader 节点、侧栏 aria-label 均复现）。
  3. **T103C-03** Synthesizer 详情默认读不到真实主张列表与草稿版本：`#stream` 已有 12 条 `[data-claim]`，但 `readClaims()`/`readModel()` 查询不存在的 `#draftCard`（草稿卡只有 `data-card="draft"`）→ 等待/完成态只显示「主张 12」+ 空列表，无前 3 条主张摘要、无「查看全部主张」、无第 1/2 版（访问工作台主张页签后才出现）。
  4. **T103C-04** 1440 详情（非模态停靠）打开时，真实鼠标点侧栏「新建研究」会同时打开 `#newModal` 与 `#agentDetail` 两个 dialog（z 100/70，`aria-modal=true` 与 `false` 并存）；第一次 `Esc` 被 T-103B 捕获钩子先关闭背后的详情，`#newModal` 仍在，需第二次 `Esc`。
- **P2 = 10 项**：主动作矩阵（§2.3）、失败态映射（T-95「失败」vs `/运行失败/`）、运行中重绘丢焦点、方向键切换后 Esc 回焦旧行、空闲摘要 0 计数、可见英文枚举 `overridden`/`major`/`no_evidence`、完成态 Reviewer 节点「阻断 0」、字符 `×` 关闭图标、构建脚本超出 AC-29 白名单、侧栏 Tab 顺序插入协作按钮（详见 §2）。
- **通过面（真实 Chrome/CDP 四视口 1440×900 / 1024×768 / 768×1024 / 320×640）**：
  - 侧栏 6 个 Agent 为真实可聚焦按钮：`role="list"`、roving tabindex（仅 1 个 `tabindex=0`）、真实 `ArrowDown/ArrowUp/Home/End`（不循环）、`Space/Enter` 打开、`aria-expanded/controls/current` 同步、真实 Tab 焦点环 `2px solid rgb(24, 24, 27)` offset 2px、Tab 可离开列表；**演示运行重绘 `#agentList` 后焦点恢复到同角色按钮**。
  - Agent 详情：六角色均显示职责/边界、当前任务/状态、触发阶段、真实产物/证据/主张计数/审稿发现/人工决定/事件、上下游交接、真实动作跳转；空闲/未轮到空态与触发阶段正确，无 0 假列表；全部标注「由(本次)运行记录映射」（≥3 处/详情）；**无假聊天/假时间戳/假进度/假用户**。
  - 协作面板：Leader + 5 Partner + 人工闸门共 7 节点、真实状态与计数（等待态 `产物 6/7 · 主张 12 · 待处理阻断 3 · 人工决定 0/3 · 事件 41 条`；完成态 `产物 6~7/7 · 待处理阻断 0 · 人工决定 3/3 · 事件 58 条`）；「人工闸门（审稿 → 定稿之间）」「不是第 7 个 Agent，也不是第 8 阶段」「人工覆盖，不算系统通过」；无假聊天气泡；轨迹缓存未读取时显示真实降级提示（共 41 条 + 「打开运行轨迹」），点击后打开工作台轨迹并聚焦首行，随后时间线显示 41 条真实事件 `#1…#41` 且无时间戳。
  - 形态与焦点：1440 详情停靠 `left=244 / width=380 / shadow none / 无 scrim / #app 不 inert` 且 `#center` 宽度不变；1024/768 覆盖式 `width=400 / left=0 / scrim / inert / aria-modal=true / Tab 陷阱`；320 全宽抽屉 `width=320 / 关闭 40×40 / header sticky`，关闭详情后侧栏抽屉保持打开并回焦原行；协作面板 1440 宽 920 居中、1024/768 宽 720、320 全屏；`Esc`/关闭按钮/scrim 回焦触发控件；面板与命令面板/帮助互斥。
  - 视觉/无障碍：空闲/等待/完成三态详情与协作面板对比度扫描 **0 违规**；v3 计算样式（渐变 0、`backdrop-filter` 0、非 none 阴影 0、>10px 圆角 0、<12px 文本 0、字重 ≥700 0、emoji 0、999px 胶囊 0）；≤1024 触控控件高度 ≥40；`prefers-reduced-motion: reduce` 下详情/协作全部新元素 `animation-name:none`、`animation-duration:0s`、`transition-duration:0s`；四视口横向溢出 `documentElement.scrollWidth - innerWidth = 0`。
  - 回归/边界：入口渐进披露（欢迎卡精简、详情默认折叠、工作台不自动打开、无自动弹层）；演示运行后流式摘要仍折叠（8 卡片 / 6 折叠 / 7 摘要）；工作台仍 4 页签 `产物,证据与主张,审稿闸门,运行轨迹` 与方向键切换；导出动作打开真实只读预览（1 个弹层、含 64 位 SHA-256）；全程 `localStorage/sessionStorage = 0`、0 外链请求、0 console error / page exception；legacy 逐字节不变；gzip 硬上限未上调。
- **发布指纹**：legacy **699,675 B / `39c4d3fc…13ba`**；harness **917,699 B / gzip9 219,715 / `eec727fe…165c`**；cloud **294,813 B / gzip9 76,471 / `2e74c782…ab09`**；site **34,040 B / gzip9 10,165 / `54bcac60…16f1`**；构建确定性 `deterministic:true / matchesRelease:true`。

## 2. 问题清单（P0/P1/P2；文件:行号 + 复现 + 期望 vs 实际 + 建议失败测试）

**P0 = 0**（未发现数据错误、安全泄密、核心任务阻断或伪造数据）。

### 2.1 P1（4 项，均建议阻断 T-103B 验收/合并前修复）

| ID | 问题 | 文件:行号 | 复现步骤 | 期望 vs 实际 | 建议补的失败测试 |
|---|---|---|---|---|---|
| **T103C-01** | 协作面板接力图在 1024/768 严重挤压并横向溢出；1440 交接产物 ID 全部省略 | `src/ui/harness.css:103,105,107-109,120-123`；`src/ui/harness.js:4295-4317` | 真实 Chrome 打开 `release/study-agent-harness.html` → 1024×768 或 768×1024 → 侧栏点「协作」→ 运行内置演示到「等待人工」；或跑脚本看 `1024x768-waiting-collab.png`、`768x1024-waiting-collab.png` | 期望（设计 §3.3/AC-10）：920 宽每节点约 140px、可读、无溢出/无关键裁切。实际：1024/768 面板宽 720，5 个 Partner 节点被 4 个固定 72px 箭头挤到 **73px 宽 / 462px 高**；`methodologist` 节点 `scrollWidth 89 > clientWidth 71`、`synthesizer 73 > 71`；「查看详情」折成 2 行（高 41px）；`art-*` 产物按钮折成 4–6 行（高 40–84px）；1440 节点 113px，5 个箭头标签 `scrollWidth 86–144 > clientWidth 72`，全部省略为 `art-miss…/art-evid…/art-prot…/art-anal…/art-draf…` | Chrome 断言：≥768 时每个 Partner 节点 `scrollWidth<=clientWidth+1`、宽 ≥110（1024/768）、`查看详情` 单行（高 ≤40）、产物按钮不折行；箭头标签 `scrollWidth<=clientWidth+1`（或窄屏/中屏改纵向布局） |
| **T103C-02** | T-95 文案归一化改写 T-103B 新面板，出现「等待人工 · 等待人工： 3 项阻断」重复措辞 | `src/ui/harness.js:3443,3445,3490-3534,3559,3566`（T-95 映射与 `t95Apply(document.body)`）；`src/ui/harness.js:4203`（原始文案）；`src/ui/harness.js:4651`（侧栏 aria-label） | 运行内置演示到「等待人工」→ 打开协调编排 Conductor 详情或协作面板；截图 `1440x900-waiting-detail-conductor.png`、`1440x900-waiting-collab.png`；或 `--sections ui` 的 `*-dup-wording-*` | 期望（设计 §1.5/§2.4/I-04）：Conductor 任务「等待人工闸门 · 等待你处理 3 项阻断」，无重复措辞。实际：`roleTask()` 生成「等待人工闸门 · 等待你处理 3 项阻断」，被 T-95 映射改写为 **「等待人工 · 等待人工： 3 项阻断」**（Conductor 详情当前任务、协作面板 Leader 节点任务；侧栏 aria-label 为「…详情：等待人工 · 等待人工：阻断项」）；`t95Apply` 未排除 `#agentDetail`/`#collabPanel` | `t95Apply` 排除新面板或新面板文案不经 T-95；断言 Conductor 详情与 Leader 节点任务 `===「等待人工闸门 · 等待你处理 3 项阻断」` 且不含 `/等待人工\s*·\s*等待人工/`；同步断言侧栏 aria-label |
| **T103C-03** | Synthesizer 详情读不到真实主张列表与草稿版本（`#draftCard` 选择器不存在） | `src/ui/harness.js:4159-4162,4225-4226,4434-4436`；`src/ui/app.js:1101-1119`（`<article class="msg" data-card="draft">` 无 `id="draftCard"`） | 运行内置演示到「等待人工」（不要打开工作台）→ 打开「证据链草稿 Synthesizer」→ 真实产出区只有「主张 12」+ 空列表；完成态同样无「第 2 版」；对比：打开工作台「证据与主张 → 主张」后再开详情才出现 `clm-001…` | 期望（设计 §2.1(5)/§2.3/AC-05）：显示「主张 12 · 第 1/2 版」+ 前 3 条真实主张摘要（含核验状态词）+「查看全部主张」。实际：`readClaims()` 对 `#draftCard .claims .claim[data-claim]` 返回 0，`draftLead` 为 null → `draftVer` 为空；等待/完成态均只给计数，无摘要/无版本/无「查看全部主张」；脚本核对 `#stream [data-claim]` 实际有 12 条 | 选择器改 `[data-card="draft"]`（或给草稿卡补 `id="draftCard"`）；断言等待态/完成态 Synthesizer 详情在未访问工作台时即含 `clm-001`、`第 1 版/第 2 版`、查看全部主张 |
| **T103C-04** | 单弹层契约在 1440 详情打开时失效：点「新建研究」叠开 `#newModal`，Esc 先关背后的详情 | `src/ui/harness.js:3990-3996,4029-4032,4661-4674,4956-4971`；`src/ui/app.js:2279-2296` | 1440×900 打开离线 release → 点任一 Agent 行打开详情 → 用真实鼠标点侧栏「新建研究」→ 同时出现 `newTitle` dialog（`aria-modal=true`）与 `agentDetail` dialog（`aria-modal=false`）；按一次 `Esc`：`#agentDetail` 关闭而 `#newModal` 仍在；截图 `1440-overlap-newmodal.png` | 期望（AC-19/任务卡）：一次只开一个弹层；Esc 关闭当前最上层弹层。实际：两个 `[role=dialog]` 同时可见（z-index 100 / 70，`#app` inert 仅由 newModal 设置），T-103B 的捕获 Esc 钩子先关背后详情，`#newModal` 需第二次 Esc | 真实点击 `#btnNew` 断言可见 `[role=dialog]` 数量 `=== 1`（先关详情再开新建）；按一次 Esc 断言最上层可见 dialog 关闭且焦点回到 `#btnNew` |

### 2.2 P2（10 项；一致性问题/打磨/文档范围，不单独阻断核心流程）

| ID | 问题 | 文件:行号 | 复现 / 期望 vs 实际 | 建议失败测试 |
|---|---|---|---|---|
| **T103C-05** | 等待人工时所有角色详情主按钮都变成「去处理（3）」 | `src/ui/harness.js:4497-4508` | 等待态打开 Scout/Methodologist/Analyst/Synthesizer 详情：首个黑底主按钮均为 `handle:去处理（3）`。期望（§2.3）：Scout=`查看证据`、Methodologist/Analyst=`查看产物`、Synthesizer=`查看主张`；仅 Reviewer/Conductor 主按钮为去处理 | 断言等待态各角色 `data-t103b-action` 主动作映射 |
| **T103C-06** | 失败态映射不完整：T-95 把「运行失败」归一为「失败」后 T-103B 只识别「运行失败」 | `src/ui/harness.js:3528-3531,4170-4188,4189-4208,4319-4334` | **DOM 注入探针**（离线内置演示无真实失败路径；按 app.js 失败相真实 DOM 形态注入 statusChip=运行失败→T95=失败、rows idle、alertSlot 错误文本）：Conductor 详情/Leader 节点显示「待命」+「尚未轮到：将在 阶段 01 界定问题 开始」；错误摘要 `demo_error` 未显示；人工闸门为「未到达」。期望（AC-18/§3.4）：Leader 运行失败、失败阶段运行失败、摘要显示真实错误 | roleStatus 同时识别「失败」与「运行失败」，失败态把 Leader/失败阶段映射为运行失败并透传 `#alertSlot` 错误文本；补失败态夹具测试 |
| **T103C-07** | 运行中重绘详情/协作面板会丢失面板内焦点 | `src/ui/harness.js:5037-5040,4522-4548,4403-4418` | 1440 演示「运行中」打开 Scout 详情并聚焦 `#agentDetailClose` → 每 40ms 采样：`same` 后连续 **20 次 BODY**，最终被应用移到 `gateTitle`。期望：重绘不丢焦点 | 重绘前记录焦点稳定标识并在 `renderDetail/renderCollab` 后恢复；断言不落入 `document.body` |
| **T103C-08** | 方向键切换角色后 Esc 回焦到最初触发行 | `src/ui/harness.js:4670-4671,4691-4705,4947-4952` | 1440 打开 Conductor 详情 → 焦点回 Conductor 行 → 真实 `ArrowDown`（详情切到 Scout）→ `Esc` → 焦点回 `conductor` 而非 `scout` | 方向键切换时同步 `state.opener` 或关闭时优先当前 `openRole` 行 |
| **T103C-09** | 空闲态协作面板 Leader 摘要显示 0 计数而非「—」 | `src/ui/harness.js:4273-4287` | 空闲打开协作面板：`产物 0/7 · 证据卡 0 · 待处理阻断 0 · 人工决定 0 · 事件 0 条`；期望（§3.4）：计数 `—` | 空闲态断言计数文本为 `—` |
| **T103C-10** | 可见正文残留英文内部枚举/技术字段 | `src/ui/harness.js:4010`（Reviewer 边界 `overridden`）；`src/ui/harness.js:4391-4393`（事件明细直出 trace detail） | Reviewer 详情边界含「人工覆盖只记 overridden（人工覆盖，不算系统通过）」（设计 §2.3 原文与 AC-22 冲突）；缓存轨迹后 Reviewer 详情事件行含 `#35 审稿发现 · fnd-001 · major · clm-001 · no_evidence`、`#31 工具调用 · verify_claims · role=reviewer · status=ok`（设计 §3.3 事件示例本身含 `major`）。期望（AC-22/§4.1）：可见正文用中文口径，原始字段仅技术折叠区/title | 可见正文改用「已写理由覆盖 / 重要 / 无依据」；同步修订设计文档口径 |
| **T103C-11** | 完成态 Reviewer 节点显示「发现 5（阻断 0）」 | `src/ui/harness.js:4291` | 完成态协作面板 Reviewer 节点：`发现 5（阻断 0） · art-review-v2`；期望（§1.5/§3.3）：说明 3 条阻断已接受修改/解决、2 条重要保持公开披露 | 断言完成态节点含「已接受修改/已解决 3」与「重要 2 保持披露」，不出现「阻断 0」 |
| **T103C-12** | 关闭按钮使用字面字符「×」而非内联 SVG 16px | `src/ui/harness.js:4538,4570`；`src/ui/harness.css:66` | `#agentDetailClose`/`#collabClose` innerHTML 仅含 `×`；设计 §2.1/§3.3/AC-23 要求内联 SVG 线性图标、禁止字符图标 | 静态+DOM 断言关闭按钮包含 16px `<svg aria-hidden="true">` 且无裸「×」文本 |
| **T103C-13** | 构建脚本超出 AC-29 文件白名单 | `scripts/build_harness.mjs:100-217,420-431` | 新增/启用 `minifyCssWhitespace` 与 `minifyJsWhitespace(bundleProtected)` 压缩离线 app bundle 与 CSS 以换 gzip 余量；AC-29/§7.1 写明不改构建脚本（工程 QA 文档已注明「构建对冲」，`perf_budget` 验证确定性/逐字节一致、全部门禁通过） | 接受则更新 AC-29/§7.1 白名单并保留确定性断言；否则回退构建脚本并精简实现 |
| **T103C-14** | 侧栏 Tab 顺序中间插入「协作」按钮 | `src/ui/harness-template.html:36`；`src/ui/harness.js:4625-4659` | 1440 空闲聚焦 `#btnNew` 按一次 Tab → `activeElement = #btnCollabPanel`（设计 §2.2 写「#btnNew → 当前 Agent 行」；§3.2 又把按钮放 `.side-head`，设计自身冲突） | 负责人确认顺序后更新设计文档并加键盘顺序断言（或调整 DOM 顺序） |

## 3. 对照设计 AC-01…AC-30 的独立判定

| AC | 判定 | 证据/差异 |
|---|---|---|
| AC-01 侧栏 6 真按钮 | 通过 | 四视口 `sidebar-6-real-controls-*`：6 行全部包裹 `button.agent-open[data-agent-open]`、`role=list`、`data-role/data-status` 保留；`waiting-sidebar-rerender-*` 运行重绘后仍 6/6 且 1 个 `tabindex=0` |
| AC-02 键盘可达/roving/焦点环 | 部分 | 真实 CDP 按键 `keyboard-roving-space-enter-*` 全过（不循环、Home/End、Space/Enter、Esc）；`sidebar-focus-ring-1440` 计算 `2px solid rgb(24,24,27)` offset 2px、Tab 可离开；差异：Tab 顺序插入协作按钮（T103C-14）、方向键切换后 Esc 回焦旧行（T103C-08） |
| AC-03 详情只用真实数据 | 通过 | 等待/完成态计数与 DOM 一致（产物 6/7→7/7、阻断 3→0、事件 41→58、决定 0→3、发现 5、主张 12）；六角色产出 ID 与真实产物匹配；差异见 AC-05（Synthesizer 列表） |
| AC-04 无假内容 | 通过 | 全部面板文本扫描 0 假消息/假时间戳/假进度/假用户/假示例；空闲空态不填假记录；静态职责与「由运行记录映射」分区明确 |
| AC-05 详情信息完整 | 部分 | 六角色职责/边界/任务/状态/触发阶段/产物/证据/发现/决定/事件/交接/动作均存在；差异：Synthesizer 默认无主张摘要列表/版本/查看全部主张（T103C-03） |
| AC-06 未轮到空态 | 通过 | 空闲六角色「尚未开始运行」+ 触发阶段 + 输出空态；运行中捕获的 Reviewer 详情「尚未轮到 + 阶段 06 + 触发」；动作仅 demo/stage/collab 或 stage/collab |
| AC-07 动作真实可达 | 通过 | 1440 全量动作：产物（protocol 行选中聚焦）、证据（evidences 子页签）、主张（claims 子页签）、轨迹（trace-item）、审稿闸门、去处理（聚焦首个未处理 blocker 动作）、回到当前阶段（聚焦 stage + 播报）、导出（1 个模态含 SHA-256）、查看协作面板；其余三视口抽测产物跳转；空闲/失败无假禁用动作 |
| AC-08 打开焦点与状态 | 通过 | `activeElement=#agentDetailTitle`、`aria-expanded=true`、`aria-current=true`、`aria-controls=agentDetail`、播报「已打开 <中文名> <English> 详情」 |
| AC-09 关闭回焦与陷阱 | 部分 | 四视口 Esc/关闭按钮回焦触发行、1024/768/320 模态 Tab 陷阱、`#app inert` 与解除、320 抽屉保持打开均通过；差异：运行中重绘丢焦点（T103C-07）、方向键切换回焦旧行（T103C-08） |
| AC-10 三视口无溢出 | 部分 | 四视口全部面板 `overflow=0`、详情无裁切；协作图 1024/768 节点内部溢出与逐字折行（T103C-01），1440 箭头标签全部省略（T103C-01 P2 子项） |
| AC-11 1440 停靠形态 | 通过 | `l=244 / w=380 / t=0 / b=900 / shadow none / 无 scrim / #app 不 inert / #center 宽度不变` |
| AC-12 1024 覆盖形态 | 通过 | `w=400 / l=0 / scrim / inert / aria-modal=true / Tab 陷阱` |
| AC-13 320 全宽抽屉 | 通过 | `w=320 / close 40×40 / header sticky / scrim / inert`；关闭后 `sidebar.open=true`、焦点回原行；无 storage |
| AC-14 协作面板内容 | 部分 | 7 节点（6 Agent + 人工闸门）、链顺序、状态、真实计数、交接箭头（源产物存在才显示真实 ID）均通过；差异：1024/768 卡片挤压/溢出（T103C-01）、闲置 0 计数（T103C-09） |
| AC-15 时间线 | 通过 | 7 阶段 + 闸门 8 项；等待态阶段 06 等待人工 + `5 条发现`、闸门 `等待人工 · 3 项待处理`；完成后 `3 条决定`、阶段 07 待导出/已完成；无时间戳；缓存后 41 条事件 `#1…#41` 升序 |
| AC-16 人工闸门/去处理 | 通过 | 等待态显示 `去处理（3）`（与 gate 计数一致 >0），点击关闭面板、闸门进入视口、焦点落首个未处理 blocker 的 `[data-gate-action]` 且播报；完成态无 `去处理`；未出现 `去处理（0）` |
| AC-17 跳转与回退 | 通过 | 节点→详情→Esc 回协作并聚焦原节点；产物 ID/时间线 `art-*` 打开产物并选中聚焦；`查看主张`/`查看发现`/`查看决定` 打开对应工作台页签；不存在 ID 不渲染 |
| AC-18 空态与失败态 | 部分 | 空闲无占位事件/产物、真实 CTA「开始内置演示」；失败探针下无假导出/假去处理、无假成功；差异：Leader/失败阶段未映射为运行失败、错误摘要不显示（T103C-06，注入探针） |
| AC-19 语义/层级/单弹层 | 部分 | `role=dialog/aria-modal/labelledby/describedby`、宽度（1440≤920 居中、1024/768≤720、320 全屏）、`#app inert`、Tab 陷阱、Esc 回焦 `#btnCollabPanel`、与 palette/help 互斥均通过；差异：1440 详情 + 新建研究叠开（T103C-04） |
| AC-20 reduced-motion | 通过 | reduce 下详情/遮罩/协作对话框/节点/箭头/时间线/按钮 `animation-name:none`、`animation-duration:0s`、`transition-duration:0s` |
| AC-21 无存储/网络/报错 | 通过 | 每视口主流程与失败探针后 `localStorage/sessionStorage=0`、无 cookie 变化、无 `file:/data:` 之外请求、0 console error / exception |
| AC-22 词表一致 | 部分 | 7 阶段/6 角色/三动作/「人工覆盖，不算系统通过」/状态词正确；差异：T-95 改写造成重复「等待人工 · 等待人工」，可见 `overridden` 与 trace detail 英文枚举（T103C-02、T103C-10） |
| AC-23 v3 视觉 | 部分 | 计算样式扫描：渐变 0、backdrop 0、非 none 阴影 0、>10px 圆角 0、999px 胶囊 0、字重 ≥700 0、<12px 文本 0、emoji 0；主按钮唯一；桌面 32 / 触控（≤1024）按钮 ≥40；焦点环合规；差异：关闭按钮用字符 `×`（T103C-12） |
| AC-24 对比度 | 通过 | 空闲/等待/完成三态详情与协作面板文本节点对比度扫描 0 违规 |
| AC-25 首屏/CLS | 通过 | 四视口入口精简（欢迎卡可见、详情默认折叠、`#btnLoadDemo` 可见可用）、无自动工作台/弹层、CLS ≤0.001（0）、`#btnCollabPanel` 在侧栏不挤压/溢出 |
| AC-26 预算/确定性 | 通过 | `perf_budget` `ok:true / problems:[]`；harness 917,699 B / gzip9 219,715（上限 962,086 / 224,933，余量 44,387 B / 5,218 B）；`deterministic:true / matchesRelease:true`；硬上限未上调 |
| AC-27 legacy/共享源 | 部分 | legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变；`src/ui/app.js`、`styles.css`、`template.html` 哈希与 T-103B 锁定值一致；cloud 294,813 / `2e74c782…ab09` 未变；差异：构建脚本 `scripts/build_harness.mjs` 超出 AC-29 白名单（T103C-13） |
| AC-28 现有交互不回归 | 通过 | `t102-final visual` 96/96、`harness-ui-selftest` 228/228、`t90`、`t92`、`t103_audit` 34/34 全过；独立核对工作台 4 页签顺序/方向键、流式摘要折叠、导出预览、回放（t92 115/115） |
| AC-29 范围边界 | 部分 | `web/*`、cloud release、legacy、site 未变（哈希/确定性核对）；差异：`scripts/build_harness.mjs` 新增压缩函数（T103C-13） |
| AC-30 门禁/测试同步 | 通过 | 门禁 12/12 全过（§4）；T-103B 新增 `t103b_audit` 83/83 但未捕获本轮 4 项 P1（建议按其修复补失败测试） |

## 4. 门禁（本轮实际运行）

| 门禁 | 命令（脚本内等价） | 结果 |
|---|---|---|
| Node 单测+红队 | `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` | **327/327**（fail 0） |
| 离线 Harness UI 自检 | `node tests/redteam/harness-ui-selftest.mjs --report …/selftest.json` | **228/228** |
| 云端 UI smoke | `node scripts/cloud_ui_smoke.mjs` | **133/133** |
| G3 材料静态 | `node scripts/g3_material_check.mjs --strict` | **25/25** |
| 红队材料 | `node tests/redteam/t30a-materials.mjs --strict --no-network --report …` | **20/21**；`openP0=0 / openP1=0 / openP2=1`（已知 `site-link-count-zero`） |
| 落地页 Chrome | `node tests/redteam/t30b-site-chrome.mjs --report …` | **3/3 检查，4/4 视口**（320×640 / 768×1024 / 1024×768 / 1440×900，externalRequests 0） |
| 性能/体积/确定性 | `node scripts/perf_budget.mjs --json …` | **ok:true / problems:[]**（见 §6） |
| T-102 独立视觉 | `node tests/redteam/t102-final.mjs --sections visual --out …` | **96/96**（failedBlocking 0，115 张截图） |
| T-103 渐进披露 | `node scripts/t103_audit.mjs` | **34/34** |
| T-103B 工程审计 | `node scripts/t103b_audit.mjs` | **83/83**（未覆盖 T103C-01…04） |
| T-90 交叉定位 | `node tests/redteam/t90-crosslink.mjs --report …` | **100 项：98 通过 / 0 失败 / 2 信息** |
| T-92 导出回放 | `node tests/redteam/t92-export-replay.mjs --report …` | **115/115** |
| 仓库/隐私（本轮另跑） | `node scripts/check.mjs`；`node scripts/privacy_scan.mjs` | `problems:[]` / 0 findings（复跑见 §7） |

## 5. 四视口 × 状态矩阵与截图（真实 Chrome/CDP，57 张）

- 视口：`1440×900`、`1024×768`、`768×1024`、`320×640`；每视口覆盖：空闲、运行中、等待人工（轨迹缓存未读 → 真实降级）、完成/待定稿（1440 经导出动作到达已完成 7/7；其余视口保持待定稿 6/7）、失败态（**DOM 注入真实失败相形态，非真实失败运行**；离线内置演示无失败路径）。
- 每视口全部状态：`document.documentElement.scrollWidth - innerWidth = 0`；`localStorage/sessionStorage = 0`；console error 0；page exception 0；外链请求 0。
- 截图目录：`private/t103c/shots/`（57 张，未修图）：
  - 每视口 `<vp>-{idle,idle-detail,idle-collab,running,running-detail,waiting-detail-conductor,waiting-detail-reviewer,waiting-detail-synthesizer,waiting-collab,waiting-collab-bottom,done-detail,done-collab,failed-detail,failed-collab}.png`（`<vp>` ∈ `1440x900`、`1024x768`、`768x1024`、`320x640`）
  - 专项：`1440-overlap-newmodal.png`（T103C-04 叠开证据）
- 关键几何实测：

| 视口 | 详情形态 | 协作面板 | 关键发现 |
|---|---|---|---|
| 1440×900 | `rail l=244 w=380 h=900 shadow none`，无 scrim，`#center` 宽不变 | `920×780` 居中（偏差 ≤3px） | 节点 113px；5 个箭头标签全部省略（T103C-01 P2 子项）；T103C-02/03/04 复现 |
| 1024×768 | `modal l=0 w=400 h=768`，scrim，inert，Tab 陷阱 | `720×720` | 5 个 Partner 节点 **73px** 宽、高 462px、横向溢出、按钮/ID 折行（T103C-01 P1） |
| 768×1024 | 同 1024 模态（w=400） | `720×780` | 同 1024 挤压/溢出（T103C-01 P1） |
| 320×640 | 全宽 `320×640`，close 40×40，header sticky，关闭后抽屉保持打开回焦原行 | 全屏 `320×640`，Partner 纵向 `286px` 宽、箭头旋转 90°、标签完整 | 布局正常；T103C-02/03/05 等文案/数据问题仍存在 |

失败态探针结果（四视口一致）：`failed-no-fake-actions-*`、`failed-collab-no-fake-*` 通过（无导出/去处理/假成功；无溢出）；`failed-leader-status-*`、`failed-collab-leader-status-*` 失败（Leader=待命/尚未轮到，错误摘要未显示）→ T103C-06。

## 6. 指纹、预算与范围核对

| 产物 | 字节 | gzip9 | SHA-256 | 核对 |
|---|---:|---:|---|---|
| `release/study-agent.html`（legacy） | **699,675** | 162,244 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | 逐字节不变（`39c4d3fc…13ba`） |
| `release/study-agent-harness.html` | **917,699** | **219,715** | `eec727fea2ef8728e7f6502f1fa1854b589556c2ad45d1f531cb01fb44b8165c` | 确定性构建 `deterministic:true`、`matchesRelease:true`；上限 962,086 / 224,933（余量 **44,387 B / 5,218 gz**） |
| `release/study-agent-cloud.html` | **294,813** | **76,471** | `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09` | 与 T-103A 基线一致（云端未改）；上限 348,170 / 79,449（余量 53,357 / **2,978 gz**） |
| `site/index.html` | **34,040** | **10,165** | `54bcac605bb85543601574059bd5d529ee151044458959a6be39b3b2b79516f1` | 上限 43,600 / 12,200（余量 9,560 / 2,035 gz） |

- 硬上限（`scripts/perf_budget.mjs`）：`harness 962086/224933`、`cloud 348170/79449`、`site 43600/12200`、`legacy 699675/162244`、legacy SHA 锁定——**均与基线一致，未上调**。
- 共享 UI 锁定哈希：`src/ui/app.js = d684ac03…fbe6`、`src/ui/styles.css = 8f0f4759…13ff`、`src/ui/template.html = 360d36a8…ffe9`（与 `tests/unit/t103b-agent-collab.test.js` 锁定值一致）；cloud release 未变且确定性重建 `matchesRelease:true`。
- 范围差异：`scripts/build_harness.mjs` 新增 app bundle/CSS 空白压缩（T103C-13，P2），与 AC-29 白名单不一致；已验证确定性、legacy 字节与全部门禁无回归。

## 7. 边界、复现与交付

- **改动范围**：仅新增 `tests/redteam/t103c-agent-collab.mjs` 与 `docs/qa/t-103c-agent-collab.md`；未改 `src/`、`web/`、`site/`、`release/`、`scripts/`、`design/`、`server/` 与既有测试；运行证据在 `private/t103c/`（gitignored）。
- **复现命令**：
  ```bash
  CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t103c-agent-collab.mjs --out private/t103c
  # 可选：--sections static,ui,gates；--strict-p2（P2 失败也置退出码 1）
  # 退出码：存在 P0/P1 检查失败 → 1（本轮因 4 项 P1 退出 1）；--strict-p2 时 P2 失败也 → 1；not-run 不计失败。
  ```
- **报告与证据**：`private/t103c/t103c-report.json`（含 349 项检查、14 个发现、门禁结果、指纹）；`private/t103c/reports/`（各门禁原始输出/报告）；`private/t103c/shots/`（57 张截图）。
- **隐私/仓库检查（含本文件与脚本后复跑）**：`node scripts/check.mjs` → `ok:true, filesScanned:332, privacyFindings:0, dataSource.ok:true (filesVerified:3), problems:[]`；`node scripts/privacy_scan.mjs` → `ok:true, filesScanned:332, findings:[]`。
- **共享目录导出（无 GitHub 凭据，未 push/未开 PR）**：`/trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-103c/` 下 `t-103c-agent-collab.patch`、`t-103c-agent-collab.bundle`（prerequisite `4af086c`）、`t-103c-agent-collab.md`、`t103c-agent-collab.mjs`、`t103c-report.json`、`sha256sums.txt`；各文件 sha256 见共享目录 `sha256sums.txt` 与交付回复（§9）。
- **口径边界**：未做真人测试（0/0）、读屏器人工走查、真机触屏、跨浏览器、部署后公网验收；失败态为 DOM 注入探针；自动化通过不代表用户可用或无障碍合规。

## 8. 遗留风险

1. **DOM 耦合脆弱**（设计 R-01 已预见）：本轮 T103C-02（T-95 全局改写）与 T103C-03（`#draftCard` 不存在）都源于离线增强层依赖/改写现有 DOM 与文案；后续 `app.js`/文案小改动可能再次静默破坏映射。建议为每类解析/改写加失败测试与降级断言。
2. **工程审计盲区**：`t103b_audit` 83/83 全过但未覆盖协作图窄宽布局、T-95 二次改写、`#draftCard` 与新建弹窗叠加；本轮 4 项 P1 均需补入自动化后才能宣称门禁充分。
3. **失败态无法真实触发**：离线内置演示没有失败路径，本报告对失败态的结论来自按 `app.js:822-870` 失败相真实 DOM 形态的注入探针（已标注）；真实失败相仍建议由工程提供可测夹具或真实失败用例。
4. **单提交快照**：无法 `git diff` 上轮 `4af086c` 之前基线；共享层/云端未改以锁定哈希、release 哈希与确定性构建间接证明。
5. **性能余量**：harness gzip 余量 5,218 B（仍紧）；修复 T103C-01/02/03/04 若新增 CSS/JS 需先清理或等量抵消，不得放宽上限（`build_harness.mjs` 压缩对冲本身超白名单，见 T103C-13）。
6. **未验证项**：真人测试 0/0；读屏器（NVDA/VoiceOver）人工走查、真机触屏、跨浏览器、部署后公网/线上验收未运行；不构成发布批准。

## 9. 共享导出 sha256

无 GitHub 凭据（`gh auth status` 未登录），未 push / 未开 PR / 未跑远端 CI；本地分支 `test/t103c-agent-collab` 基于 `4af086c`，改动仅含 `tests/redteam/t103c-agent-collab.mjs` 与 `docs/qa/t-103c-agent-collab.md` 两个新增文件（本地 commit）。  
导出目录：`/trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-103c/`，文件清单与 sha256 见该目录 `sha256sums.txt` 及交付回复：

| 文件 | 说明 |
|---|---|
| `t-103c-agent-collab.patch` | `git format-patch` 单提交补丁（可 `git am`） |
| `t-103c-agent-collab.bundle` | `git bundle`（`main..HEAD`，prerequisite `4af086c`） |
| `t-103c-agent-collab.md` | 本报告副本 |
| `t103c-agent-collab.mjs` | 独立复验脚本副本 |
| `t103c-report.json` | 349 项检查/14 发现/门禁/指纹机器可读报告副本 |
| `sha256sums.txt` | 以上文件 sha256（`sha256sum -c` 可校验） |
