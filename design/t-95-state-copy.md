# T-95 · 全状态视觉与文案审计（云端 / 离线 Harness / 落地页）

> 任务：**T-95**（产品设计 · 全状态视觉与文案审计；只写 `design/t-95-state-copy.md`，不改产品代码、测试、`site/` 与历史设计文档）
> 日期：2026-12-21
> 基线：`main` `9e20993e3fe177cebb3e185c48dd2b2d775b3b5d`（`git fetch origin` 后本机 `HEAD`、`origin/main` 均为 `9e20993`，工作区干净；T-94 已合并）
> 被测物（走查时实测 `wc -c` + `sha256sum`，走查前后未变）：
> - 落地页 `site/index.html`：**43,836 B** / `f583e7e9ac8d1da706efe5fc8d7e235d6aa64f5e79d76168b2abf784c4ae4212`（短 `f583e7e9…4212`）
> - 离线 Harness `release/study-agent-harness.html`：**955,162 B** / `928ad4ebfd362c5d24db1201ccd19b079e4daa75feade43b40064197798c105e`（短 `928ad4eb…c105e`）
> - 云端 `release/study-agent-cloud.html`：**337,320 B** / `86658198156343dd3be1701591ef532002aaf4e01b0dda5e162356ff556d94b5`（短 `86658198…94b5`）
> - legacy `release/study-agent.html`：**699,675 B** / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（短 `39c4d3fc…13ba`）
> 性质：内部设计规格 + 真实 Chrome/CDP 走查（云端使用本地 `createCloudApp` + 本地 fixture，**不访问真实外网/模型**；离线为 `file://` 打开只读单文件；落地页为本地静态服务只读 `site/index.html`；**不是真人测试，不构成无障碍合规认证或辅助技术实测**）
> 口径：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 记录保持 **0/0**；未做真人测试与读屏器人工走查；不编造用户、Session、截图或数据；不写准确率/已通过 L3-L4/无障碍合规/读屏器验收/首创/世界顶尖/100%；不把自动化测试通过等同于用户可用。
> 标记：**S-xx** 为本次走查问题，**D-xx** 为规格决策，**AC-xx** 为 AC 判据（本任务均未运行）。
> 关联：[t-89-visual-audit.md](t-89-visual-audit.md)、[t-93-offline-harness.md](t-93-offline-harness.md)、[t-94-landing-page.md](t-94-landing-page.md)、[t-89-command-palette.md](t-89-command-palette.md)、[web/app.js](../web/app.js)、[web/template.html](../web/template.html)、[src/ui/app.js](../src/ui/app.js)、[src/ui/harness.js](../src/ui/harness.js)、[site/index.html](../site/index.html)

---

## 0. 基线核对与前置差异（先报告）

1. **基线一致**：`git fetch origin` 后 `HEAD = origin/main = 9e20993e3fe177cebb3e185c48dd2b2d775b3b5d`；当前工作区干净、未改任何仓库文件；设计侧 `gh auth status` 未登录、无 `GH_TOKEN`/SSH 凭据，未 push/建 PR/跑 CI。
2. **先报告指纹漂移**：`design/t-94-landing-page.md` / T-94 记录中的云端 release 指纹为 `336,655 B / 27361e6d…6a9f`，但当前 `main` 实测 `release/study-agent-cloud.html` 为 **337,320 B / 86658198…94b5**（`scripts/g3_material_check.mjs` 的 `EXPECTED.cloud` 与 `site/index.html` 已同步为 337,320 / `86658198…`）。本报告一律以当前 main 实测为准，不回改历史文档。
3. **T-94 落地页已实现**：`site/index.html` 已含 `aside.microcosm`（6 Agent / 7 阶段轨 / 闸门三栏 / 工作台 2 行 / `可核验·可复算·人工拍板` / `静态示意 · 非本次运行状态`），但 320 首屏缩影未落入 640 首屏（见 S-06）。
4. **未改动范围**：只新增 `design/t-95-state-copy.md`；未改 `web/`、`src/`、`site/`、`release/`、`tests/`、`scripts/`、`server/` 与任何历史设计文档。

---

## 1. 方法、覆盖与证据

### 1.1 环境与工具

- 浏览器：真实 Chrome **157.0.8103.38**（`/opt/google/chrome/chrome`）headless + CDP；Node **v22.23.4**。
- 走查脚本（只读产品代码，位于 `private/t-95/`，已被 `.gitignore` 忽略，不入仓库）：
  - `lib.mjs`（Chrome/CDP 启动、通用 DOM/对比度/aria/截断/触控探针、reduced-motion 探针）
  - `capture-landing.mjs`、`capture-cloud.mjs`、`capture-offline.mjs`
  - 辅助：`probe-offline-enums.mjs`、`probe-cloud-320.mjs`
- 视口：**1440×900、1024×768、768×1024、320×640**；每视口独立加载/独立 app 实例/独立跑演示，避免状态与配额串扰。
- 截图：**160 张真实 PNG**（`Page.captureScreenshot` 原图，未合成、未裁剪、未修图），全部 0 横向溢出（`docOverflow ≤ 0`），云端/离线/落地页均为 **0 console error、0 页面异常**。
  - 落地页 **8 张**：`private/t-95/shots/landing/`
  - 云端 **92 张**：`private/t-95/shots/cloud/`
  - 离线 **60 张**：`private/t-95/shots/offline/`
  - 探针原始数据：`private/t-95/manifest-landing.json`、`manifest-cloud.json`、`manifest-offline.json`
- 证据副本（供有凭据/其他沙箱读取）：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-95/`（`shots/` 与 manifests 的 sha256 见 §11 与 handoff）。

### 1.2 覆盖矩阵（状态 × 表面 × 视口）

> 说明：云端 fixture 注入 3 条证据（OpenAlex 1 + Crossref 1 + arXiv 1，均为本地桩返回，标题/作者为测试夹具，不代表真实用户数据）；离线为内置 UCI 演示；落地页为静态页。**落地页无动态状态**（加载/运行/失败/等待人工/导出回放均不适用）；**离线无上游降级、无 Key 降级**（离线 0 模型调用，仅保留「范围守卫」卡）；**云端无独立「范围守卫」**；**离线无运行时失败路径**（内置演示为确定性成功），以「范围守卫（未运行）」替代记录，不伪造失败态。

| 状态 | 云端（fixture） | 离线 Harness（内置演示） | 落地页（静态） |
|---|---|---|---|
| 欢迎 / 空态 | `cloud-entry-{vp}.png`；工作区空态 `cloud-idle-{vp}.png` | `offline-welcome-{vp}.png`；工作台空态含在 welcome / `offline-done-artifacts` 空态结构 | `landing-{vp}-first.png` / `-full.png` |
| 加载 | 入口加载 `cloud-loading-entry-{vp}.png`（暂停 `/api/session`）；创建运行加载 `cloud-loading-run-{vp}.png`（暂停 `POST /api/runs`）；导出加载 `cloud-export-loading-{vp}.png`（暂停 `*/export`） | 无异步加载态；导出清单为同步生成（`offline-export-modal-{vp}.png`，manifest `<ul aria-busy="false">`） | 不适用（无脚本、无网络） |
| 运行中 | `cloud-running-{vp}.png`（`CLOUD_STEP_DELAY_MS=700` 真实逐步推进） | `offline-running-{vp}.png` | 不适用 |
| 暂停 | `cloud-paused-{vp}.png`（「暂停展示」，服务端继续） | `offline-paused-{vp}.png`（会话暂停，可继续/单步） | 不适用 |
| 等待人工闸门 | `cloud-gate-top-{vp}.png`、`cloud-gate-card-{vp}.png`、`cloud-gate-wb-{vp}.png` | `offline-gate-top-{vp}.png`、`offline-gate-card-{vp}.png`、`offline-gate-wb-{vp}.png` | 缩影内静态「等待人工闸门」块（`landing-*-first.png`） |
| 可定稿 | 无此中间态（人工决定完成后直接进入完成） | `offline-ready-top-{vp}.png`、`offline-ready-finalize-{vp}.png` | 不适用 |
| 完成 | `cloud-done-top-{vp}.png` | `offline-done-top-{vp}.png`、`offline-done-finalize-{vp}.png`、`offline-done-artifacts-{vp}.png` | 不适用 |
| 失败 | `cloud-degrade-failed-{vp}.png`、`cloud-degrade-failed-card-{vp}.png`（检索为空 → run failed） | 无失败态；范围守卫 `offline-route-guard-{vp}.png` | 不适用 |
| 上游降级 | `cloud-degrade-upstream-{vp}.png`、`cloud-degrade-upstream-card-{vp}.png`（LLM 503，检索成功并到达闸门） | 不适用（0 模型调用） | 不适用 |
| 无 Key 降级 | `cloud-nokey-entry-{vp}.png`、`cloud-nokey-modal-{vp}.png`、`cloud-nokey-degrade-{vp}.png` | 不适用（无 Key 概念） | 不适用 |
| 长标题 | `cloud-longtitle-gate-{vp}.png`（105 字研究问题；`#cloudTitle`/`#runMeta` 探针） | `offline-longtitle-{vp}.png`（同 105 字问题；`#taskTitle` 探针） | 落地页 H1 固定文案，无用户长标题；`landing-*-first.png` |
| 长证据标题 | `cloud-longev-evidence-{vp}.png`（fixture 证据标题 105 字） | 内置演示证据标题为固定短标题；工作台证据卡按最长现有标题走查（`offline-gate-wb-{vp}.png` / `offline-replay-{vp}.png`） | 不适用 |
| 导出 / 回放 | `cloud-export-confirm-{vp}.png`、`cloud-export-loading-{vp}.png`、`cloud-exported-wb-{vp}.png`、`cloud-replay-{vp}.png` | `offline-export-modal-{vp}.png`、`offline-replay-{vp}.png`、`offline-done-artifacts-{vp}.png` | 不适用 |
| 320 首屏缩影 | 不适用（应用首屏走查见 §6.3） | `offline-welcome-320x640.png`（应用首屏，见 §6.3） | `landing-320x640-first.png`（缩影 bottom 857.5，见 S-06 / §6） |

> `{vp}` = `1440x900` / `1024x768` / `768x1024` / `320x640`。

---

## 2. 问题（现状走查结论，按优先级）

> 级别：P0 = 阻断核心任务或造成错误结论/数据风险；P1 = 明显损害理解、关键视口可用性或与任务规格直接冲突；P2 = 一致性与打磨。**P0：0 项。**

### 2.1 P1

| ID | 问题 | 关键证据（实测 / 截图 / 代码） | 目标 |
|---|---|---|---|
| **S-01** | **失败 / 降级 / 等待人工 / 完成互斥失效，状态自相矛盾（C-05 未修复，且上游降级出现新矛盾）**：① 检索为空失败的 4 视口：顶栏 `已降级`、阶段 chip `失败`、`#stageNow`/`#latestEvent` 仍写 `尚未开始运行。`、8 步全部 `待运行`、`gateSummary`=`运行失败`、`runMeta` `状态：失败`、Composer `运行失败或证据不足；未显示成功` 并存；② 上游 503 的 4 视口：顶栏 `已连接 · 流式` + `阶段：HUMAN_GATE` + 闸门 `等待人工 · 3 条阻断项待处理` 与降级卡 `已降级 / 上游服务暂时不可用（HTTP 503）`、模型卡 chip `已降级`、降级卡保留文案「未完成阶段标为失败/超时」并存，而 6 个阶段全部显示 `完成`；③ 离线 320 完成态 `font`/`composer` 结构问题见 S-06，状态本身自洽。 | `cloud-degrade-failed-{vp}.png`、`cloud-degrade-failed-card-{vp}.png`、`cloud-degrade-upstream-{vp}.png`、`cloud-degrade-upstream-card-{vp}.png`；`manifest-cloud.json` → `cloud-degrade-failed-1440x900.cloud`、`cloud-degrade-upstream-1440x900.cloud`；源码 `web/app.js:460-647`（降级卡）、`:3218-3240`（状态分支）、`:1242-1274`（步骤渲染） | §3（D-01～D-03）、AC-01～AC-06 |
| **S-02** | **内部枚举 / 内部 id / 英文状态直接出现在主可见文案（C-04 未修复，且扩散到三端）**：① 云端：阶段卡 `FRAME/SCOUT/DESIGN/ANALYZE/DRAFT/REVIEW/HUMAN_GATE/FINALIZE`（含 `aria-label` `阶段 1/7：FRAME 界定问题`、第 8 个步骤 `阶段 8/7：FINALIZE`）、`阶段：HUMAN_GATE`、`已到达人工闸门（HUMAN_GATE），等待人工决定`、`人工闸门 · HUMAN_GATE`、`#latestEvent`/轨迹 `seq 39 · gate_waiting [human_gate] · …`、日志 `阶段 frame`、模型摘要 `UI 模型建议（untrusted）`、建议里的 `ev-openalex-…`、决定列 `fnd-001` / `clm-007`；列头 `01 / CLAIM`、`02 / REVIEW`、`03 / DECISION`；`runMeta` `证据来源：cloud_retrieval`；门控列 aria 仍读英文；② 离线：welcome 卡片 `WORKSPACE READY`（`src/ui/harness.js:293`）、闸门列头 `01 / CLAIM`、`02 / REVIEW`、`03 / DECISION`（`src/ui/app.js:1377-1385`）、技术详情展开后 `HUMAN_GATE 位于 REVIEW 与 FINALIZE 之间`、`verification needs_evidence`、`category overreach`、`status open`、轨迹 `trace-type` 显示 `step_started / step_finished / artifact_created / tool_called / gate_waiting / finding_created / run_started`、闸门摘要按钮 aria 与可见 `fnd-001`/`clm-011`；③ 落地页：缩影 `01 FRAME 界定问题 … 06 REVIEW … HUMAN_GATE 人工闸门 … 07 FINALIZE`、`01 / CLAIM`、`02 / REVIEW`、`03 / DECISION`，亮点/真实数据正文 `3 条 blocker 经 accept_fix 后 done/FINALIZE`（`site/index.html:362-384,420-421,445,451`）。 | 截图 `cloud-gate-top-1440x900.png`、`cloud-gate-card-320x640.png`、`cloud-degrade-upstream-card-1440x900.png`；`offline-welcome-320x640.png`、`offline-gate-card-1440x900.png`、`offline-replay-1440x900.png`、`landing-1440x900-first.png`、`landing-320x640-first.png`；`manifest-cloud.json`、`manifest-offline.json`、`manifest-landing.json` 的 `enumHits`；`probe-offline-enums.out` | §4（D-04～D-06）、AC-07～AC-13 |
| **S-03** | **同一状态多套词并存（C-06 未修复）**：云端等待人工态 1440/1024/768/320 同时出现 7 套表述：顶栏 `已连接 · 流式`、阶段 chip `阶段：HUMAN_GATE`、流程轨 `等待人工`、侧栏协调 Agent `已暂停 · 等待人工闸门`、`#stageNow` `已到达人工闸门（HUMAN_GATE），等待人工决定`、`#gateSummary` `等待人工 · 3 条阻断项待处理`、Composer `已到达 HUMAN_GATE：请处理审稿阻断项`、`runMeta` `状态：等待人工决定`。运行中顶栏只显示 `已连接 · 流式`，没有唯一的「运行中」主状态；`#stageNow` 还写 `已确认阶段 1 / 7；等待事件` 而流程轨仍显示下一步 `待运行`（`step_started` 已到达，但 `.step` 当前步未标 `运行中`，见 `cloud-running-1440x900` 探针 steps=`frame:完成,scout:待运行`）。离线：welcome `待运行` 但卡片 `WORKSPACE READY`；闸门 `等你拍板 · 3 项` 与云端 `等待人工 · 3 条阻断项待处理` 不同；`#progressText` `6 / 7 完成 · 等待人工闸门` 与 chip 不同。 | `cloud-running-1440x900.png`、`cloud-gate-top-1440x900.png`、`cloud-gate-card-320x640.png`、`cloud-paused-1440x900.png`；`offline-gate-top-1440x900.png`、`offline-welcome-320x640.png`；`manifest-cloud.json` 各状态 `cloudStatus/streamStateChip/phaseChip/stageNow/latestEvent/gateSummary/composerHint`；`web/template.html:53,65,158-159,214` | §5（D-07～D-09）、AC-14～AC-19 |
| **S-04** | **加载态缺失或误导，`aria-busy` 仅在导出时存在**：① 入口会话加载（暂停 `/api/session`）：顶栏 `空闲`、`剩余 --/3 次`、`模型预算加载中`，但 `#keyStatusChip` 显示 `未配置 Key`、主按钮 `配置模型 Key`（与真实未配置 Key 无法区分），无 `aria-busy`、无「加载中」状态；② 创建运行（暂停 `POST /api/runs`）：顶栏 `连接中…`，但 `#stageNow`/`#latestEvent` 仍是 `尚未开始运行。`，`#btnCloudRun` 变灰无 `创建中` 文案/无 `aria-busy`，阶段 chip `阶段：—`；③ 导出加载是唯一正确示例：`#exportSection[aria-busy="true"]`、`#exportMessage`=`正在导出并复核…`、按钮禁用（`cloud-export-loading-{vp}.png` 实测）；④ 离线无运行时 loading 语义，导出弹窗 manifest 上的 `aria-busy="false"` 是静态属性（`src/ui/harness.js:1229`），回放同步执行无 `aria-busy`。 | `cloud-loading-entry-{vp}.png`、`cloud-loading-run-{vp}.png`、`cloud-export-loading-{vp}.png`；`manifest-cloud.json` `cloud-loading-entry-1440x900`（`quotaRuns=剩余 --/3 次`、`keyChip=未配置 Key`、`primaryBtn=配置模型 Key`、`ariaBusy=[]`、`progressbars=[{id:"tokenProgress",text:"模型预算加载中"}]`）；`cloud-loading-run-1440x900`（`cloudStatus=连接中…`、`latestEvent=尚未开始运行。`、`ariaBusy=[]`）；`web/app.js:2783-2792`、`web/template.html:53-55,61-69,202-221` | §7.2（D-10）、AC-20～AC-23 |
| **S-05** | **长标题 / 关键信息截断且无 `title` 全文**：① 云端 `#cloudTitle` 无 `title`：105 字问题在 1440 `sw=1448/cw=207`、1024 `1448/274`、768 `1448/222`、320 `1293/148`，工作台打开时 1440 `cw=106`、1024 `cw=171`；② `#runMeta` 无 `title`：所有状态 4 视口均截断（`sw 479–609 / cw 106–363`），运行 id/创建时间/证据来源/状态不可读；③ 320 `#stageNow` `sw=194/cw=126`、`#composerQuota` `sw=184/cw=97–154` 无 `title`；④ 离线 320 `#progressText` 被挤到 `cw=1px`（`0 / 7 完成` 实际不可见）、`#gateRail` `sw=286/cw=282` 无 `title`、`#a-meta`（art-* 列表）`sw 223–353/cw 150–204` 无 `title`；离线 `#taskTitle` 有 `title`（合格），但 320 `sw=1441/cw=260` 仅首行；⑤ 落地页 768 `p.src` `sw=306/cw=302`（4px 溢出，无 `title`）；⑥ 长证据标题（云端 fixture 105 字）4 视口完整折行（1440 `h=91px`、320 `h=109px`、`hSW==hCW`、卡片无横向溢出）——**通过，需保持**。 | `cloud-longtitle-gate-{vp}.png`、`cloud-longev-evidence-{vp}.png`、`cloud-gate-wb-{vp}.png`；`manifest-cloud.json` `clipped` 与 `cloud-longtitle-probe-*`、`cloud-longev-probe-*`；`offline-longtitle-{vp}.png`、`offline-done-artifacts-320x640.png`；`manifest-offline.json` 320 `clipped`；`manifest-landing.json` 768 `clipped`；`web/styles.css` 顶栏/Composer 规则；`web/app.js:3209`；`src/ui/app.js:690-720` | §7.1（D-11）、AC-24～AC-27 |
| **S-06** | **320 首屏与紧凑态超预算**：① **落地页 320 缩影** `top=338.3 / bottom=857.5 / h=519.2`（=1.34 屏；`fine` top 877.5 也在折线下），首屏只露出「标题 + Agent 6 项 + 阶段轨 + 闸门三栏上半」，工作台条与脚注不可见；T-94 AC-07 要求 `bottom ≤ 640` 未达成；1440/1024/768 缩影完整在首屏（bottom 551.7/628.7/776）；② **离线 320**：welcome 卡 `top=171.3 / bottom=690.5`、stream 可见高 290、composer top 457.3；运行/闸门时 `topbar 85 + progress 82.3 + alert 81.8`，闸门 stream 可见高仅 **187.3px**；完成态因输入框保留问题文本自动增高，composer `top=207.3`（高 **432.7px**，占 67.6%），stream 仅剩 208.2px，首屏只见「已进入内置演示」卡片上半；`#progressText` cw=1px（S-05）；③ **云端 320**：顶栏 53 + 流程轨 44.6 + Composer 175 → main 可见高 367.4px（优于离线），但闸门卡本体位于滚动区 `y=1137.9`（前有进度/来源/模型三卡），首屏看不到闸门；④ 触控目标见 S-09。 | `landing-320x640-first.png`、`manifest-landing.json` 320（`microcosm/fine/first`）；`offline-welcome-320x640.png`、`offline-gate-card-320x640.png`、`offline-done-top-320x640.png`；`manifest-offline.json` 320 `first` 与 `offline-welcome/gate-top/done-top` 记录；`probe-cloud-320.mjs` 输出 `GATE320/DONE320`；`site/index.html:335-399` | §6（D-12、D-13）、AC-28～AC-31 |
| **S-07** | **对比度与焦点可见性不足**：① 离线运行中禁用主按钮 `运行中…`（`#btnRun`）`rgb(107,107,118)` 对浅灰底：1440 **4.11:1**、1024/768/320 **3.52:1**，均低于 4.5:1（4 视口各 1 处违规）；② 焦点轮廓：云端全局 `rgba(24,24,27,0.45)`（`web/styles.css:759`）白底约 **2.92:1**，`.btn.primary:focus-visible` `rgba(.35)`（`:1125`）约 **2.21:1**；离线 `src/ui/harness.css:1266` 同为 `.45`（约 2.92:1），另有 `.route-title:focus-visible`/`.local-result h3` 直接 `outline:none`（`:908-909`）；落地页 `:focus-visible` `rgba(24,24,27,.45)`（`site/index.html:43`）约 2.92:1；③ 云端 `#cloudQuestion:focus-visible { outline:none; box-shadow:none }`（`web/styles.css:1106`），仅父容器 `.composer-inner:focus-within` 变 1px 边框 + `rgba(.08)` 阴影，焦点指示过弱；④ 对比度基线：落地页 4 视口最低 4.77:1 / 0 违规；云端本次 92 状态扫描 0 违规（最低 4.70）；离线除 `运行中…` 外最低 4.70 / 0 违规。 | `manifest-offline.json` `offline-running-*` 的 `probe.contrast`；`manifest-cloud.json` 各状态 `probe.contrast`；`manifest-landing.json` `probe.contrast`；`web/styles.css:759,808,1106,1125`；`src/ui/harness.css:282,897-898,1266`；`site/index.html:43` | §7.4～§7.6（D-14）、AC-32～AC-34 |

### 2.2 P2

| ID | 问题 | 关键证据 | 目标 |
|---|---|---|---|
| **S-08** | **文案/术语细节不一致**：① 离线范围守卫卡 `证据链研究（任意科研问题）：P1 将提供可选云端适配器路线…` 暴露内部路线编号 `P1`（`src/ui/app.js:114-116`；`offline-route-guard-*.png`）；② 离线 major 级审稿项徽标为 `重要`（`SEVERITY_LABEL`），但决定列写 `提示项不阻断定稿`，同一等级两种称呼（`src/ui/app.js:1267` 区）；③ 云端顶栏徽标 `云端增强（P1）`、`runMeta` 的 `证据来源：cloud_retrieval` 为内部标识；④ 工作台页签两端不同名：云端 `证据 / 轨迹 / 产物`，离线 `产物 / 证据与主张 / 审稿闸门 / 运行轨迹`（同一页签同一概念不同名）；⑤ 落地页 `blocker`/`accept_fix`/`done/FINALIZE` 与产品内中文（阻断项/接受修改/定稿导出）不一致（见 S-02）；⑥ 离线 `#taskMeta` 有 `title="任务 <mission.id>"`（内部 id 仅 title，可保留但建议改中文）；⑦ 云端 en/zh 混排 `CLOUD · HARNESS`、`LOCAL · HARNESS` 为品牌环境标记，保留但不得与状态词混排（如 `HUMAN_GATE` 不可作环境标记）。 | `offline-route-guard-1440x900.png`、`offline-gate-card-1440x900.png`、`cloud-gate-top-1440x900.png`、`cloud-entry-1440x900.png`、`landing-1440x900-first.png`；`src/ui/app.js:45-53,110-140,1267`；`web/template.html:52,156-175`；`site/index.html:420-421,445,451` | §4、§7.1 |
| **S-09** | **触控目标 <40px（320 与桌面小按钮）**：云端 320 入口 4 个、工作区 5、运行 7、闸门 6、工作台打开 9、导出 1、降级 5–8、长证据 9；离线 320：`#btnMobileAgents 32×32`、`#btnHarnessCmd 48×27.3`、`#btnStep 24×27.2`、闸门摘要按钮 `76.5×27.2`、闸门动作 `104×27.2 / 80×27.2`、`summary` 高 24.2、`#wbtab-artifacts 38×40`、完成态动作按钮高 28；桌面离线也有 7–73 个 <40（多数为行内摘要/按钮，按 32px 桌面最小目标计）；落地页 4 视口 **0 个 <40**（T-94 已修复，保持）。 | `manifest-cloud.json` `smallTargets`（各 320 状态计数 4–9）；`manifest-offline.json` `smallTargets`（320 状态 3–23 个）；`manifest-landing.json` `smallTargets=[]`；`cloud-gate-card-320x640.png`、`offline-gate-card-320x640.png` | §7.6（D-15） |
| **S-10** | **aria-live / 播报缺口**：① 云端 `#entryDegrade`/`#streamDegrade` 为 `aria-live="off"`（`web/template.html:110,137`）；降级卡 `role="alert"` 出现时焦点会移到 `.dc-title`（仅首次，`web/app.js:733-740`），入口无 Key 卡片出现时 `focus:false`（`:733`）且无 `#announcer` 播报；② 加载开始/结束无播报；③ 离线 `#routeAnnounce` 覆盖证据/筛选/复制/回放定位（T-93），但路由守卫/暂停/加载切换主要依赖 `#statusChip`/`#toast`；④ 已合格：云端 `#cloudStatus`、`#latestEvent`、`#composerHint`、`#decisionMessage`、`#exportMessage`、`#toast`、`#announcer` 均为 polite；离线 `#statusChip`/`#progressText` polite、`#gateAnnouncement` assertive、`#routeAnnounce` polite；列表/日志不 `aria-live`（不整表播报）；导出 `aria-busy` 正确。 | `manifest-cloud.json`/`manifest-offline.json` `probe.liveEls`、`ariaBusy`；`web/template.html:53,110,133,136-137,177,191,214,375-376`；`src/ui/template.html:48,56,66-67,120` | §7.3（D-16） |

**现状已符合 / 本波不可回归**：

- 160 张截图全部 `docOverflow ≤ 0`、`bodyOverflow ≤ 0`；三端 `consoleErrors=0`、`pageExceptions=0`。
- 落地页 4 视口：对比度最低 4.77:1 / 0 违规；无 <40px 触控目标；`prefers-reduced-motion` 下 `scroll-behavior:auto`、采样元素 `0s/none`；CSP/静态标签/无外链保持（T-94 检查 25/25、t30a 20/21、t30b 2/2）。
- 云端：`prefers-reduced-motion` 下 `#app/#sidebar/#workbench/#scrim/.topbar/.btn/.composer/.modal-backdrop/.card/.step/#toast` 全部 `0s` + `animation-name:none`；导出加载态 `aria-busy=true` + `正在导出并复核…`；导出确认/预览弹窗焦点陷阱与 Esc 回焦保持；无 Key 入口降级卡 focus/aria 结构合格（仅文案状态词需统一）。
- 离线：`prefers-reduced-motion` 全部 `0s/none`、`html scroll-behavior:auto`；长标题 `#taskTitle` 有 `title` 全文；长证据标题云端 4 视口完整折行；空态统一（`尚无证据卡` / `尚无运行事件` / `尚未导出文件` / `没有匹配的证据卡`）；导出清单弹窗同步生成且 `aria-busy` 正常；回放一致只读不改状态。
- 三端可见文案禁用词扫描（`通用准确率/准确率提升/效率提升/已通过 L3/L3-L4/无障碍合规/读屏器验收/首创/世界顶尖/全面领先/100%/保证通过/已通过 G1`）在本次 160 张截图的 `visibleText` 中 **0 命中**；必须保持。
- 数据诚实：未发现伪造 DOI/作者/用户/会话/测试数字；G1 Gate 未签核、结构化 0/0、未做 L3/L4 等边界文案保持。

---

## 3. 规格 1 · 状态矩阵（发生了什么 + 下一步；互斥）

### 3.1 单一主状态、优先级与正交修饰（D-01）

- 任一时刻界面只显示 **1 个主状态**（顶栏 `#cloudStatus` / `#statusChip`、流程轨进度、Composer 提示、`#stageNow`/`#latestEvent` 必须由同一状态机派生）。
- 主状态枚举（唯一，不可混用）：`加载中`、`待运行`、`连接中`（仅创建运行/重连的过渡态）、`运行中`、`等待人工`、`已暂停`、`可定稿`（离线）、`已完成`、`失败`、`已降级`（仅当运行未进入完成/等待人工且以降级收束时作主状态；能继续进入等待人工/完成时降级只作**次级标记**）。
- 互斥优先级（从高到低，命中即停）：`加载中` → `连接中` → `失败` → `已降级` → `等待人工` → `可定稿` → `已完成` → `运行中` → `已暂停` → `待运行`。
- **正交修饰**（不占用主状态位、不能出现在主状态 chip 文本中，只作副标/徽标/提示）：`展示已暂停`（云端仅暂停前端展示，服务端仍运行）、`模型建议已降级` / `检索降级`（次级降级说明）、`含未解决缺口`、`匿名会话`、`离线 · 0 模型调用`、`连接中断，重连中（n/3）`。
- 判定来源必须唯一：主状态只由 `run.status + 是否已有可用证据/产物 + streamActive + displayPaused + loading flags` 计算一次，禁止模板里到处 `if` 各自写状态词（现状 `web/app.js:3218-3240`、`applySnapshot` 与 `renderProgress` 各写一套）。

### 3.2 状态矩阵（逐字文案；两端相同动作同名）

| 主状态 | 发生了什么（标题） | 说明（含下一步） | 主按钮 | 次按钮 / 出口 | 顶栏主 chip | 流程轨 / 进度 | Composer 提示 | 禁止并存（反例） |
|---|---|---|---|---|---|---|---|---|
| **加载中（入口）** 云端 | `正在准备云端会话…`（入口卡标题保持 `Study Agent · 云端增强`，状态行显示） | `正在读取服务端 Key 状态与剩余额度，请稍候。下一步：加载完成后即可开始研究。` | `加载中…`（禁用，`aria-busy="true"` 在 `#entryView`） | — | `加载中` | 不显示流程轨/步骤（入口无） | 不显示 Composer | 禁止：`未配置 Key`、`剩余 --/3 次`、`模型预算加载中` 与真实未配置混显；禁止同时出现 `空闲` |
| **待运行（空态）** 云端 / 离线 | 云端入口卡 `Study Agent · 云端增强`；工作区空态 `云端研究工作区`；离线 `先选一种研究方式` | 云端：`输入研究问题并点击「运行」，系统将检索真实来源、生成草稿与审稿发现，并在人工闸门等待你决定。`；离线：`离线版只有两种本地能力：内置证据链演示跑通 7 阶段；本地 CSV 只做画像与描述统计。其他问题暂不能离线运行。` | 云端 `开始云端研究`（工作区 `运行`）；离线 welcome 入口 `证据链研究（内置演示）` / Composer `运行` | 云端 `配置模型 Key`（如未配置）；离线 `快速画像（本地 CSV）`；`查看研究问题` | `待运行`（云端不得用 `空闲`） | `0 / 7 完成`；步骤全部 `待运行`（离线 `#stageNow`=`01 / 07 · 界定问题 · 待运行`） | 云端 `输入研究问题后点击「运行」`；离线 `Enter 运行 · Shift+Enter 换行` | 禁止：入口态出现 `尚未创建运行` 与 `空闲` 之外的状态词混用（`尚未创建运行` 仅作 `#runMeta` 说明，不作状态 chip）；禁止把 `待运行` 写成 `未开始`/`未运行`（`未运行` 仅用于前序失败后的跳过步骤） |
| **加载中（创建工作区/连接）** | `正在创建运行…` | `已收到研究问题，正在创建运行并连接事件流；完成后会按序号追加进度。` | 云端 `创建中…`（禁用，`aria-busy="true"` 在 `#workspaceView`） | `修改问题`（聚焦输入框，不取消已发出的创建请求） | `连接中…` | 步骤保持 `待运行`；`#stageNow`=`阶段 0/7 · 准备中`；`#latestEvent`=`连接中…` | `正在创建运行并连接…` | 禁止：`#latestEvent`=`尚未开始运行。` 与 `连接中…` 并存；禁止 8 步全 `待运行` 同时 `gateSummary`=`运行失败` |
| **运行中** 云端 / 离线 | 当前阶段卡：`<阶段名>` + `运行中`；云端阶段 chip `阶段：<阶段名>（n/7）` | `正在执行阶段 n/7 · <阶段名>；已完成阶段的结果已写入运行记录。下一步：自动进入下一阶段，阶段 06 审稿完成后进入人工闸门。` | 运行按钮 `运行中…`（禁用）；云端 `暂停展示`；离线 `暂停` | 云端 `查看轨迹`（工作台-运行轨迹）；离线 `单步`（演示辅助） | `运行中`（可附 `· 阶段 n/7`；不得以 `已连接 · 流式` 作为主状态） | 当前步骤 `当前 · 运行中` + `aria-current="step"`；已完成 `已完成`；未到 `待运行`；`#stageNow`=`阶段 n/7 · <阶段名> · 运行中` | `运行中，事件按序号持续追加` | 禁止：顶栏只写 `已连接 · 流式` 而无 `运行中`；禁止 `#stageNow` 写 `已确认阶段 1 / 7；等待事件`（应写 `阶段 2/7 · 证据侦察 · 运行中`）；禁止当前步骤仍显示 `待运行` |
| **已暂停（运行暂停）** 离线 | `已暂停`（阶段卡/顶栏） | `已暂停在本阶段边界；点击「继续」按阶段推进，或点「单步」逐阶段推进。下一步：继续 / 单步。` | `继续` | `单步`、`重置演示` | `已暂停`（可附 `· 阶段 n/7`） | 下一步骤 `当前 · 已暂停`；`#stageNow`=`阶段 n/7 · <阶段名> · 已暂停` | `已暂停，点击「继续」或「单步」推进` | 禁止：暂停态同时显示 `运行中`；禁止暂停态底部仍保留运行中「已暂停」绿色 toast 不清理（现状已有清理，保持） |
| **展示已暂停（正交修饰）** 云端 | 主状态不变（`运行中` 或 `等待人工`）；暂停条显示 `已暂停展示` | `已暂停前端展示，服务端仍在运行；新事件会照常记录。下一步：点击「继续展示」恢复同步。` | `继续展示` | — | 主状态 chip 不变（**不得**改成 `已暂停`） | 进度按服务端真实状态继续 | Composer 不变；`#pauseNote`=`已暂停展示，服务端仍在运行` | 禁止：把前端展示暂停写成运行暂停 `已暂停 · 阶段 n/7`；禁止隐藏服务端继续推进的事实 |
| **等待人工** 云端 / 离线 | `人工闸门`（闸门卡标题，去掉 `· HUMAN_GATE`） | `Reviewer 拦下 N 项阻断项；逐项选择「接受修改 / 手动改写 / 写理由覆盖」后才能定稿。下一步：处理 N 项阻断（人工覆盖，不算系统通过）。` | `去处理（N）`（定位闸门）；Composer 运行按钮 `等待人工处理`（禁用） | `查看证据`、`查看轨迹`；离线 `展开完整主张（10 条）` / `展开审稿发现（N 条）` | `等待人工`（可附 `· N 项待处理`；两端同一写法） | 闸门步骤 `等待人工` + `aria-current="step"`；`#progressText`=`6 / 7 完成 · 等待人工`；`#stageNow`=`阶段 6/7 · 审稿 · 等待人工`；云端 `#gateSummary`=`N 项阻断待处理` | 云端 `请处理人工闸门中的 N 项阻断`；离线 `去处理（N）` 固定条 | 禁止：`已连接 · 流式` 作为主状态；禁止 `阶段：HUMAN_GATE`；禁止侧栏协调 Agent 写 `已暂停 · 等待人工闸门`（应为 `等待人工 · 等待你处理 N 项阻断`）；禁止 `已到达 HUMAN_GATE`、`等你拍板` 与 `等待人工` 并存；禁止 `3 条阻断项` 与 `3 项` 混用计数单位（统一 `项`） |
| **可定稿（离线）** | `可定稿` | `阻断项已全部处理；人工决定与理由已写入运行轨迹。下一步：导出研究档案（导出清单包含 3 个文件）。` | `定稿并导出`（Composer）/ `导出研究档案`（卡片） | `查看导出清单`、`查看证据` | `可定稿`（副说明 `阻断已解除` 可放 `#alertSlot`，不塞进 chip） | `6 / 7 完成`；07 `当前 · 待导出`；`#stageNow`=`阶段 7/7 · 定稿与导出 · 待导出` | `定稿并导出`（不写「继续」） | 禁止：`可定稿 · 阻断已解除` 与 `等待人工` 并存；禁止仍显示闸门待处理徽标 |
| **已完成** 云端 / 离线 | `已完成`；卡片 `档案已生成` | `研究档案已生成（含已验证内容、人工决定与未解决缺口）。下一步：查看导出清单 / 下载文件，或重新运行。` | `查看导出清单`（导出后）/ 云端 `导出研究档案`（未导出时） | `重新运行`、`新建研究`（云端）；离线 `查看导出清单` | `已完成`（**不再**在 chip 后拼 `· 档案已生成`，统一放工作台副标题/说明） | `7 / 7 完成`；全部 `已完成`；`#stageNow`=`阶段 7/7 · 定稿与导出 · 已完成` | `已完成，可查看或导出研究档案` | 禁止：已完成同时 `运行中`/`等待人工`/`已降级` 作主 chip；禁止运行按钮仍写 `运行`（应为 `重新运行`） |
| **失败** 云端（检索为空 / 无法生成可核验内容） | `运行失败` + 具体原因（如 `未检索到可核验来源`） | `本次没有返回可引用的真实来源；系统不会用模型记忆补造证据。已保留你的问题/检索词。下一步：修改问题/检索词后重试，或重试运行。` | `重试运行` | `修改问题/检索词后重试`、`导出已有证据`（无内容时禁用并 `aria-describedby` 说明 `暂无可导出的证据`） | `失败` | 失败步骤 `失败`，其后步骤 `未运行`；`#progressText`=`0 / 7 完成`；`#stageNow`=`运行失败：未检索到可核验来源`；`#latestEvent`=`运行失败：未检索到可核验来源`；`#gateSummary`=`运行失败`；`#runMeta` `状态：失败` | `运行失败：未检索到可核验来源；可调整后重试` | 禁止：`已降级` + `失败` + `尚未开始运行。` + 8 步全 `待运行` 并存（S-01 反例）；禁止失败态写 `运行成功/已完成`；禁止把失败原因只放技术详情 |
| **已降级（主状态）** 云端 | `已降级` + 具体原因卡（如 `部分检索来源失败或为空` / `模型调用超时`） | `已完成阶段与可用证据已保留；降级原因与缺口会随导出披露。下一步：查看已有证据，或重试运行。` | `重试运行` | `导出已有证据`（仅有内容时启用）、`查看已有证据` | `已降级` | 已完成阶段 `已完成`，未完成阶段 `未运行`（**不得**标 `失败`）；`#latestEvent`=`已降级：<原因>` | `已降级：<原因>；不会显示为成功` | 禁止：`已降级` 与 `已完成` 作主状态并存（完成但有降级时主状态=`已完成`，降级只作次级标记 `模型建议已降级`）；禁止 `已降级` 与 `失败` 并存 |
| **无 Key（入口前置态，非运行态）** 云端 | `未配置模型 Key` | `云端增强需要可用的模型 Key；未配置时不能启动模型辅助。下一步：配置模型 Key（只检查服务端是否已配置），或由服务端设置后重试。` | `配置模型 Key` | `重试`（有 Key 时可用）；`检查配置状态`（弹窗内；键弹窗文案保持） | `未配置 Key`（顶栏入口 `#keyStatusChip`，不与运行主状态混用） | 入口无流程轨 | 入口无 Composer | 禁止：卡片 chip 写 `已停止` / `已降级` / `失败`；禁止写 `已启动运行`；Key 弹窗错误 `服务端尚未配置可用的模型 Key；请由服务端设置后重试。` 保持（诚实） |

### 3.3 降级分类矩阵（互斥归类；D-02、D-03：降级不抢占主状态，只有无法继续且仍有可用内容时才以 `已降级` 作主状态）

| 场景 | 主状态 | 降级呈现（次级） | 标题 / 说明 / 按钮 | 说明 |
|---|---|---|---|---|
| 入口未配置 Key | `未配置 Key`（前置态） | 入口降级卡 | 标题 `未配置模型 Key`；说明见 3.2；按钮 `配置模型 Key` / `重试` | 不是运行失败/降级；不显示运行流程轨 |
| 运行中检索为空（`RETRIEVAL_EMPTY` / `INSUFFICIENT_EVIDENCE`） | **失败** | 原因卡（不再称 `已降级`） | 标题 `未检索到可核验来源`；说明 `本次检索没有返回可引用的真实来源…`；按钮 `修改问题/检索词后重试` / `重试运行` / `导出已有证据`（禁用说明） | 不再同时显示 `已降级` 顶栏与 `待运行`；步骤按失败/未运行标注 |
| 运行中所有检索源失败（`RETRIEVAL_FAILED`） | **失败** | 原因卡 | 标题 `检索来源暂时不可用`；说明含原因；按钮同上 | 不得写成 `已完成` 或只 `已降级` |
| 上游模型 503 / 超时，但检索与证据链可用且到达人工闸门 | **等待人工**（到达闸门）/ **运行中**（未到）/ **已完成**（定稿后） | 模型建议卡徽标 `已降级`；次级降级卡标题 `上游服务暂时不可用（HTTP 503）` | 说明：`模型建议未生成（上游服务暂时不可用）；证据检索、人工闸门与导出不受影响。已完成的阶段与证据卡已保留。` 按钮：`重试运行`、`导出已有证据`（有待人工则主按钮仍是 `去处理（N）`） | 禁止顶栏同时出现 `已连接 · 流式` + `已降级` + `等待人工` 三套主状态；禁止写「未完成阶段标为失败/超时」而实际无失败阶段 |
| 模型预算/会话额度耗尽，但已到人工闸门或有产物 | **等待人工**（已到闸门）/ **已完成**（已定稿）/ **失败**（无可用证据且运行终止） | 额度卡 `本次会话额度已用尽` | 说明 + `等待重置（时间）`（禁用）/ `导出已有证据` / `查看已有证据` | 有可用证据且到达闸门时主状态仍 `等待人工`，不写 `已降级` 作主状态 |
| 部分检索源失败/为空，但仍有可用证据并完成流程 | **等待人工 / 已完成 / 运行中** | 降级说明条 `部分检索来源不可用，已使用可用来源继续` + 未解决缺口 | 缺口卡与导出披露；不抢占主状态 | 导出确认文案 `本次为降级运行（N 项原因）；降级说明会随导出披露。` 保持 |
| 无 Key 运行（服务端运行中途 Key 失效） | 以实际运行结果为准（`失败` 或 `等待人工`/`已完成` 带次级 `模型建议已降级`） | 模型卡 `模型建议已降级` + 原因 `未配置模型 Key` | 同上 | 不伪造模型建议 |

### 3.4 禁止并存组合（实现后由 AC-02 自动检查）

1. `已降级` + `失败` + `尚未开始运行。` + 8 步全部 `待运行`（S-01 现状）。
2. 顶栏主 chip `已连接 · 流式` 与 `已降级` 同时作为状态 chip（S-01/S-03 现状）。
3. `等待人工` 状态同时出现 `已暂停 · 等待人工闸门`（侧栏 agents）或 `阶段：HUMAN_GATE` 或 `已到达 HUMAN_GATE`。
4. `已完成` 同时出现 `运行中…` / `等待人工处理` / `已降级` 作主 chip。
5. `失败` 同时出现 `已完成` / `等待人工` / `正在运行` / 全部步骤 `待运行` 而无 `失败` 或 `未运行`。
6. 入口加载时出现 `未配置 Key` 或 `剩余 --/3 次` 作为最终值。
7. 任何主可见区域出现阶段英文码、事件英文类型、`untrusted/needs_evidence/cache_hit/overreach/accept_fix/human:anonymous`、`seq \d+`、`ev-*`/`clm-*`/`fnd-*`（技术详情折叠区与导出除外）。

---

## 4. 规格 2 · 术语表与枚举映射（D-04）

**总则**：内部键与数据结构（`STAGES[].phase`、`session[].type`、`finding.category` 等）可以保留英文以保证契约/导出/哈希不变；**渲染到主可见界面的文字一律中文用户语言**；同一动作/状态在云端、离线 Harness、落地页使用同一中文名；内部 id 只允许出现在**展开后的「技术详情」**、导出文件（`research-dossier.md` / `run-bundle.json` / `cloud-supplement.json` / `trace.jsonl`）、开发日志与 `aria-describedby` 指向的 sr-only 技术说明中（不得作为默认可见标题/正文）。

### 4.1 阶段、步骤与闸门

| 内部值 | 主可见中文（两端统一） | 云端现状 | 离线现状 | 备注 |
|---|---|---|---|---|
| `FRAME` / `frame` | `界定问题` | `FRAME` + `界定问题` | `界定问题`（title 含 FRAME） | 阶段 1/7；`#s-id` 只放 `01` 或隐藏，不放英文码 |
| `SCOUT` / `scout` | `证据侦察` | `SCOUT` + `证据侦察` | `证据侦察` | 阶段 2/7 |
| `DESIGN` / `design` | `研究设计` | `DESIGN` + `研究设计` | `研究设计` | 阶段 3/7 |
| `ANALYZE` / `analyze` | `数据分析` | `ANALYZE` + `数据分析` | `数据分析` | 阶段 4/7 |
| `DRAFT` / `draft` | `证据链草稿` | `DRAFT` + `草稿与主张`（改名对齐） | `证据链草稿` | 阶段 5/7；同一概念统一为 `证据链草稿` |
| `REVIEW` / `review` | `审稿` | `REVIEW` + `审稿` | `审稿` | 阶段 6/7 |
| `HUMAN_GATE` / `human_gate` | `人工闸门` | `HUMAN_GATE` + `人工闸门`；标题 `人工闸门 · HUMAN_GATE` | `人工闸门`（列头英文见 §4.4） | 门控不是第 8 阶段；不得出现 `阶段 8/7：FINALIZE`（现状云端第 8 项 aria 编号错误） |
| `FINALIZE` / `finalize` | `定稿与导出` | `FINALIZE` + `定稿导出`（改名对齐） | `定稿与导出` | 阶段 7/7 |
| `gate-01` | `人工闸门`（技术详情：`gate-01`） | `人工闸门 · HUMAN_GATE` | 人工闸门 | 不显示 `gate-01` 于主文案 |
| 列头 `01 / CLAIM` | `01 主张与证据`（移动端可仅 `主张与证据`） | `01 / CLAIM` | `01 / CLAIM` | 两端 + 落地页缩影统一；`CLAIM` 不出现 |
| 列头 `02 / REVIEW` | `02 审稿发现` | `02 / REVIEW` | `02 / REVIEW` | 同上 |
| 列头 `03 / DECISION` | `03 你的决定` | `03 / DECISION` | `03 / DECISION` | 同上 |

### 4.2 事件类型（云端 `#latestEvent` / 轨迹、离线轨迹）

| 内部 `event.type` | 主可见中文 | 说明 |
|---|---|---|
| `run_started` | `运行开始` | 轨迹行：`第 N 条 · 运行开始 · <时间>` |
| `step_started` | `阶段开始` | 带阶段中文名，如 `阶段开始 · 证据侦察` |
| `step_finished` | `阶段完成` | 同上 |
| `step_failed` | `阶段失败` | 同上，附中文失败原因 |
| `tool_called` | `工具调用` | 工具名保留中文描述，内部 id 仅技术详情 |
| `artifact_created` | `产物生成` | 产物文件名可显示（`research-dossier.md` 等为对外文件名，允许） |
| `finding_created` | `审稿发现` | 附严重级与类别中文（`阻断 · 过度推断`） |
| `gate_waiting` | `等待人工决定` | `第 N 条 · 等待人工决定 · 人工闸门 ·<时间>` |
| `gate_decided` | `人工决定已记录` | 附动作中文与操作者 `你（匿名会话）` |
| `run_finished` | `运行结束` | 附结果 `已完成` / `失败` / `已降级` |
| `degradation` | `降级说明` | — |
| `snapshot` | `运行快照` | 仅技术详情/导出，不逐条展示 |

- 云端 `#latestEvent` 新格式：`第 <N> 条事件 · <中文事件名> · <中文阶段名> · <YYYY/MM/DD HH:mm:ss>`（空态 `待运行` 时保留 `尚无运行事件。` 或 `尚未开始运行。` 仅在该状态，见 §5）。
- 轨迹日志每行：`第 <N> 条 · <中文事件名> · <中文阶段名/摘要> · <时间>`；`seq` 数字保留为「第 N 条」；原始 `type`/`stepId`/`payload` 只进「技术详情」与导出。
- 离线 `trace-type` 不再直接显示 `step_started` 等英文；改为中文事件名；`trace-detail` 可保留 `fnd-005 · accept_fix` 等原始字段（折叠/技术详情）。

### 4.3 枚举值映射（主可见一律中文）

| 类别 | 内部值 → 中文 |
|---|---|
| 核验状态 `verification` | `supported→已确认`、`weak→证据较弱`、`needs_evidence→需补证据`、`unsupported→不支持`、`contradicted→矛盾`、`not_checked→未核验` |
| 严重级 `severity` | `blocker→阻断项`（徽标可短 `阻断`）、`major→重要项`（徽标 `重要`）、`minor→提示项`（徽标 `提示`） |
| 发现类别 `category` | `overreach→过度推断`、`no_evidence→无依据`、`number_mismatch→数字不一致`、`citation→引用`、`limitation→局限`、`methodology→方法`、`other→其他` |
| 人工动作 `action` | `accept_fix→接受修改`、`edit→手动改写`、`override→写理由覆盖`、`request_more→请求补充` |
| 发现状态 `status` | `open→待处理`、`resolved→已处理`、`overridden→已写理由覆盖（人工覆盖，不算系统通过）` |
| 模型状态 `llm.status` | `ok→成功`、`cache_hit→缓存命中`、`degraded→已降级`、`not_run→未调用` |
| 模型用途 `purpose` | `advisory→模型建议生成` |
| 模型原因 `reason/errorCode` | `NO_LLM_KEY→未配置模型 Key`、`LLM_NOT_CONFIGURED→模型未配置完整`、`LLM_BUDGET_EXCEEDED→模型每日预算已耗尽`、`LLM_TIMEOUT→模型调用超时`、`LLM_ERROR→模型调用失败`、`HTTP_5xx→HTTP 5xx（原样数字可留）` |
| 模型输出标记 | `untrusted→模型输出 · 未信任`（摘要标题 `模型建议摘要（模型输出 · 未信任，非证据）`；不得出现英文 `untrusted`；`cache_hit` 不得出现） |
| 降级原因 `degradeReasons` | `NO_LLM_KEY→未配置模型 Key，已跳过模型建议（证据链照常）`、`LLM_NOT_CONFIGURED→模型未配置完整，已跳过模型建议`、`LLM_BUDGET_EXCEEDED→模型每日预算已耗尽`、`RETRIEVAL_BUDGET_EXCEEDED→每日检索预算已耗尽`、`LLM_TIMEOUT→模型调用超时`、`LLM_ERROR→模型调用失败`、`RETRIEVAL_PARTIAL→部分检索来源失败或为空，已使用可用来源继续`、`RETRIEVAL_EMPTY→所有检索来源均返回空结果`、`RETRIEVAL_FAILED→所有检索来源均失败`、`OFFLINE_DEMO_FALLBACK→检索不可用：已降级为离线内置演示（演示语料不代表真实文献）`、`TITLE_ONLY_EVIDENCE→部分证据仅题录，不足以支撑具体结论` |
| 操作者 `actor` | `human:anonymous→你（匿名会话）`、`human:owner→你（本地演示）`、其他 `human:<x>→人工（<x>）`；不显示 `human:anonymous` |
| 证据类别 `category` | `real_public→真实公开来源`、`demo_corpus→演示语料（非真实文献）`、`synthetic→合成反例`、`user_provided→用户提供`、`model_generated→模型生成内容` |
| 相关度 `relevance` | `high→高相关`、`medium→中相关`、`background→背景`、`weak→弱相关` |
| 证据来源/提供方 `provider` | `openalex→OpenAlex`、`crossref→Crossref`、`arxiv→arXiv`（徽标可显示来源名，属对外品牌，不是内部枚举）；`evidenceSource`：`cloud_retrieval→云端真实检索`、`offline_demo→离线内置演示`、`—→未提供` |
| 回放状态 | `consistent→一致`、`inconsistent→不一致`、`failed→失败`、`not_checked→未检查`；`回放一致` 不等于「运行通过」 |
| 路由枚举 | `evidence_chain_research→科研证据链问题（当前离线不可运行）`、`non_research→非科研问题`、`builtin_demo→内置演示`；`reasonCode` 只进技术详情 |

### 4.4 内部 id、技术标识与展示规则（D-05）

| 内部标识 | 主可见规则 | 允许位置 |
|---|---|---|
| `run-<hex>` | 主界面显示 `本次运行` 或 `运行于 <时间>`；`#runMeta` 不再直接拼 run id | 技术详情、导出、复制/追踪字段（`title` 可含完整 run id） |
| `seq` | 显示 `第 N 条`（事件序号）；不出现英文 `seq` | 技术详情（`seq 39`）、导出 `trace.jsonl`、`#streamLog` 原始字段不展示 |
| `ev-<provider>-<hash>` | 主界面用 `证据 1 / 证据 2`（悬停 `title`/技术详情显示原 id）；同一证据在主张/证据卡用同一中文序号 | 数据属性 `data-evidence-id`、技术详情、导出 |
| `clm-001` 等 | 主界面 `主张 1`（或 `主张 1 · <前 16 字>`）；证据卡「关联主张」按钮 `关联主张 1` | 数据属性 `data-claim`、技术详情、导出、DOM id |
| `fnd-001` 等 | 主界面 `审稿发现 1`；决定卡标题 `阻断项 · 过度推断`（不显示 `fnd-001`） | 数据属性 `data-finding`/`data-decision-for`、技术详情、导出 |
| `req-<hex>` | 不显示 | 技术详情、导出 |
| `sourceHash` / `sourceHash 短哈希` | 不显示 `sourceHash` 英文；折叠标题 `技术详情（来源校验与检索时间）` | 展开后的技术详情、导出 |
| `gate-01` / `engine=study-agent-harness@0.2.1` | 主界面不显示；技术详情/导出可显示 | 技术详情、导出 |
| `cloud_retrieval` / `offline_demo_fallback` / `demo_corpus` | 用 §4.3 中文 | 仅技术详情/导出可保留原值 |
| 导出文件名 `research-dossier.md` / `run-bundle.json` / `cloud-supplement.json` / `trace.jsonl` | 可显示（对外文件名，不是内部枚举） | 主界面/导出 |

- 落地页 `原始实测记录` 行（`<p class="raw-facts">`）：保留 T-94 锁定的原始口径 token（`0 unknown`、`3 blocker` 等）以避免破坏 `g3_material_check` / `t30a`；但**必须**包在默认收起的 `<details>` 中（summary=`原始实测记录（字段名对照，默认收起）`），或由负责人决策后同步更新 `scripts/g3_material_check.mjs` 的 `RAW_FACTS`/`three-highlights` 与 `tests/redteam/t30a-materials.mjs` 的 `metrics-consistency` 后再全量中文化。默认可见叙事（亮点、真实数据卡、缩影）一律用中文（`3 条阻断项经「接受修改」后进入定稿与导出`）。
- 同理，视觉上 `CLOUD · HARNESS` / `LOCAL · HARNESS` / `HARNESS` 品牌环境标记保留（不是状态/阶段枚举），但不得与 `HUMAN_GATE`/`REVIEW` 等混排。

### 4.5 同一动作两端同名（D-06）

| 动作 | 统一中文名 | 云端现状 | 离线现状 |
|---|---|---|---|
| 开始运行 | `运行` | `运行` | `运行` |
| 运行中 | `运行中…`（禁用） | `运行`（禁用） | `运行中…` |
| 暂停（运行） | `暂停` / `已暂停` | 无运行暂停 | `暂停` / `已暂停` |
| 暂停/继续展示 | `暂停展示` / `继续展示` | `暂停展示` / `继续展示` | 无（不新增） |
| 继续运行 | `继续` | 无 | `继续` |
| 等待人工（运行按钮） | `等待人工处理`（禁用） | `运行`（禁用） | `等待人工处理` |
| 定稿导出（可定稿） | `定稿并导出` | 无 | `定稿并导出` |
| 重新运行（完成后） | `重新运行` | `运行` | `重新运行` |
| 失败后重试 | `重试运行` | 降级卡 `重试运行` / `重试` | 无（不新增） |
| 闸门三动作 | `接受修改` / `手动改写` / `写理由覆盖` | 同 | 同 |
| 闸门入口 | `去处理（N）` / `去处理` | `去处理（N）` | `去处理（N）` |
| 导出 | `导出研究档案`（未导出）/ `查看导出清单`（已导出） | `导出研究档案` | `导出研究档案` / `查看导出清单` |
| 导出确认 | `确认导出` / `取消` | 同 | 同 |
| 工作台开关 | `工作台`（开合 `aria-expanded`） | `工作台` | `工作台` |
| 页面页签 | `产物` / `证据与主张` / `审稿闸门` / `运行轨迹` | `产物` / `证据` / `轨迹`（重命名 `证据与主张`、`运行轨迹`；云端无 `审稿闸门` 页签，不新增） | 同左（4 个） |
| 证据工具 | `搜索证据卡` / `清空` / `类别` / `相关度` / `重置筛选` / `显示 X / N 张` | 同 | 同 |
| 复制引用 | `复制引用` → `已复制` / `复制失败` | 同 | 同 |
| 关闭/收起 | `收起工作台` / `关闭` | `收起工作台` | `收起工作台` |

---

## 5. 规格 3 · 顶栏 / 流程轨 / 状态 chip / Composer 状态词统一（D-07）

### 5.1 唯一词表（主状态与正交修饰）

| 概念 | 唯一表述（主词干） | 允许的进度后缀 | 禁止的同义词（主文案/状态 chip） |
|---|---|---|---|
| 连接 | `连接中…` / `已连接` | — | `已连接 · 流式` 作主状态；`空闲`（作待运行）；`未开始` |
| 运行 | `运行中` | `· 阶段 n/7` | `正在运行`、`处理中`、`进行中`、`已连接 · 流式` 替代主状态、`运行中 · 已连接流式` |
| 等待人工 | `等待人工` | `· N 项待处理` | `等你拍板`、`等待人工决定`、`等待人工闸门`、`待人工`、`人工闸门 · HUMAN_GATE`、`阶段：HUMAN_GATE` |
| 暂停 | `已暂停`（运行暂停） | `· 阶段 n/7` | `已暂停 · 等待人工闸门`（等待人工时）、`暂停中` |
| 暂停展示（修饰） | `展示已暂停` / `已暂停展示` | — | 与运行暂停 `已暂停` 混用 |
| 加载 | `加载中` | — | `模型预算加载中` 作为状态词（可作 `aria-valuetext` 细节）、`读取中` 作为唯一词 |
| 待运行 | `待运行` | — | `空闲`、`未开始`、`尚未开始`（作 chip）；`未运行`（仅跳过步骤） |
| 可定稿（离线） | `可定稿` | — | `可定稿 · 阻断已解除` 作 chip（`阻断已解除` 放说明） |
| 完成 | `已完成` | — | `完成`（步骤状态统一 `已完成`）、`已完成 · 档案已生成` 作 chip（`档案已生成` 放副标题/说明） |
| 失败 | `失败` | — | `运行失败` 作 chip（`运行失败` 作标题/说明）、`已超时` 作独立主状态（附原因 `上游响应超时`） |
| 降级 | `已降级` | — | `降级`、`部分降级`；`已降级` 不得与 `失败`/`等待人工`/`已完成` 并列为多主状态 |
| 审批计数 | `N 项`（阻断项） | — | `N 条阻断项`、`N 条`、`N 个阻断`（统一量词 `项`；`条` 仅用于事件 `第 N 条`） |

### 5.2 各表面映射（两端一致；实现时由一个 `deriveUiState()` 输出）

| 位置 | 加载中 | 待运行 | 连接中 | 运行中 | 已暂停（运行） | 展示已暂停 | 等待人工 | 可定稿（离线） | 已完成 | 失败 | 已降级（主） |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 顶栏主 chip（云端 `#cloudStatus` / 离线 `#statusChip`） | `加载中` | `待运行` | `连接中…` | `运行中` | `已暂停`（可附 `· 阶段 n/7`） | 主状态不变；旁注 `展示已暂停` | `等待人工 · N 项待处理` | `可定稿` | `已完成` | `失败` | `已降级` |
| 云端流程头 `#streamStateChip` / `#phaseChip` | `加载中` | `未开始`（隐藏流程轨） | `连接中…` | 主状态 `运行中`；阶段 chip `阶段：<中文阶段名>（n/7）` | 主状态不变 | 主状态不变 | 主状态 `等待人工`；阶段 chip `阶段：审稿（6/7）· 人工闸门` | — | 主状态 `已完成`；阶段 chip `阶段：定稿与导出（7/7）` | 主状态 `失败`；阶段 chip `运行失败` | 主状态 `已降级`；阶段 chip `已降级` |
| 离线 `#progressText` | — | `0 / 7 完成` | — | `n / 7 完成` | `n / 7 完成` | — | `6 / 7 完成 · 等待人工` | `6 / 7 完成` | `7 / 7 完成` | `0 / 7 完成`（或 `n / 7 完成 · 失败`） | — |
| 流程轨步骤状态 | — | `待运行` | `待运行` | 当前 `当前 · 运行中`；完成 `已完成`；未到 `待运行` | 下一步 `当前 · 已暂停` | 按服务端状态 | 闸门 `等待人工`；前 6 步 `已完成`；07 `待运行` | 07 `当前 · 待导出`；其余 `已完成` | 7 步 + 闸门 `已完成` | 失败步 `失败`；其后 `未运行`；之前 `已完成` | 完成步 `已完成`；未完成 `未运行`（不标失败） |
| `#stageNow` / 步骤说明 | `正在加载…` | `阶段 0/7 · 待运行` | `正在创建运行…` | `阶段 n/7 · <阶段名> · 运行中`（两端同一格式） | `阶段 n/7 · <阶段名> · 已暂停` | 按服务端状态 | `阶段 6/7 · 审稿 · 等待人工` | `阶段 7/7 · 定稿与导出 · 待导出` | `阶段 7/7 · 定稿与导出 · 已完成` | `运行失败：<中文原因>` | `已降级：<中文原因>` |
| 工作台副标题 `#wbSub` | — | `产物与依据` | `产物与依据` | `产物与依据`（或 `运行中 · 产物与依据` 若需；默认保留 `产物与依据`） | `产物与依据` | 同主状态 | `审稿阻断待处理` | `待定稿与导出` | `档案已生成` | `运行失败` | `已降级 · 产物与依据` |
| Composer 提示 `#composerHint` / 离线 route note | `正在加载…`（入口无 Composer） | 云端 `输入研究问题后点击「运行」`；离线 `Enter 运行 · Shift+Enter 换行` | `正在创建运行并连接…` | `运行中，事件按序号持续追加`（离线显示阶段/下一步；运行按钮 `运行中…`） | 离线 `已暂停，点击「继续」或「单步」推进` | `已暂停展示，服务端仍在运行` | `请处理人工闸门中的 N 项阻断` | `下一步：定稿并导出研究档案` | `已完成，可查看或导出研究档案` | `运行失败：<中文原因>；可调整后重试` | `已降级：<中文原因>；不会显示为成功` |
| 运行主按钮（云端 `#btnCloudRun` / 离线 `#btnRun`） | 入口无：`加载中…`（禁用） | `运行` | `创建中…`（禁用） | `运行中…`（禁用） | `继续` | `运行中…`（禁用，服务端仍在跑） | `等待人工处理`（禁用） | `定稿并导出`（离线） | `重新运行` | `重试运行` | `重试运行` |
| 侧栏协调 Agent 动作 | `待命 · 等待开始` | `待命 · 等待开始` | `正在连接与创建运行` | `正在编排 · 阶段 n/7` | `已暂停 · 阶段 n/7` | 按服务端状态 | `等待人工 · 等待你处理 N 项阻断` | `待定稿 · 等待你导出` | `已完成 · 档案已生成` | `运行失败 · 等待重新运行` | `已降级 · 等待重试或导出` |

### 5.3 连接指示与运行状态分离（D-08）

- 顶栏主 chip 永远显示「运行状态」；连接健康只通过独立辅助位或横幅表达：
  - 正常连接：不显示第二个 `已连接 · 流式` chip（避免与主状态抢位）；如需保留，只显示小字 `连接正常`，且不参与主状态词表。
  - 断线重连：横幅 `连接中断，正在重连（已收到至第 N 条）…` + `第 n/3 次重连` + `立即重连`；主状态保持 `运行中`（不改成 `连接中…`，仅首次创建为 `连接中…`）。
  - 连接失败 ≥3 次：主状态 `失败`（若未到终态）→ 标题 `连接失败，未能恢复进度`；或保留已有证据 + 次级 `已降级`，按 §3.3 归类；禁止顶栏 `已连接` 与实际失败并存。
- 自动重连成功：追加一行 `已重新连接，按序号续接，不重复第 N 条`，不重复播报。

### 5.4 跨端对齐要点（D-09）

- 离线 `#statusChip`：`待运行 / 运行中（· 阶段 n/7）/ 已暂停（· 阶段 n/7）/ 等待人工 · N 项待处理 / 可定稿 / 已完成 / 失败`。
- 离线 welcome `WORKSPACE READY` 改为 `离线可运行`（并保留 `0 模型调用`），可保留 `WORKSPACE READY` 仅作 `aria-hidden` 装饰？不推荐：直接改中文，避免英文状态词。
- 云端 `#cloudStatus` 不再用 `空闲`；待运行统一 `待运行`。
- 云端 `gateSummary`：`N 项阻断待处理` / `人工闸门已完成` / `运行失败` / `待运行`（未运行）——与离线 `#gateRail` 的 `人工闸门（审稿 → 定稿之间）：N 项阻断项待你拍板` 不冲突：离线 `#gateRail` 作为说明句保留 `N 个阻断项待你拍板` 改为 `N 项阻断待你拍板`（量词统一 `项`）。

---

## 6. 规格 4 · 320 首屏缩影压缩方案（D-12、D-13）

### 6.1 现状实测（落地页 `site/index.html`，320×640）

- header `0–49`；eyebrow `63.3–86.8`；h1 `94.8–159.5`（2 行）；sub `167.5–212.3`；主 CTA `222.3–268.3`（46 高）；次 CTA `274.3–320.3`（46 高）；**缩影 `top=338.3 / bottom=857.5 / h=519.2`（1.34 屏）**；`fine` `top=877.5`（折线下）。
- 首屏 640 内可见：缩影标题/静态示意、窗口条、6 Agent、7 阶段轨、闸门三栏上半（`01/02/03` 标题与部分正文）；**不可见**：闸门三栏下半、工作台两行、脚注、`fine`。
- 1440/1024/768 缩影整块在首屏（bottom 551.7 / 628.7 / 776），不得回归；`staticNotice`、6 Agent、7 阶段、三栏、工作台两行、脚注均须保留在 DOM。

### 6.2 320 压缩方案（D-12）

**目标**：首选 `aside.microcosm` `bottom ≤ 640`（高度 ≤ 301.7px，当前 519.2px，需压缩 218px ≈ 42%）；若 640 实在不可达，保底 `bottom ≤ 768`（首屏 1.2 屏）且**不得**再低；不新增横向滚动、不隐藏 `可核验 / 可复算 / 人工拍板` 与 `静态示意 · 非本次运行状态`。

**保留 / 压缩 / 取舍清单（仅在 `≤420px` 媒体查询生效；≥768 保持现状）**：

| 块 | 现状（320 估算） | 压缩后（320） | 取舍与理由 |
|---|---|---|---|
| 标题行（`Harness 产品缩影` + `静态示意 · 非本次运行状态`） | ~20px | 18px，单行、字号 10px，`静态示意` 可缩为 `静态示意·非运行`（或保留短句换行 2 行 ≤24px） | 必须保留防误导标注 |
| 窗口条（study agent / HARNESS / LOCAL · 离线 / 等待人工闸门） | ~26px | 22px，字号 10px，去掉窗口点装饰或缩到 4px | 保留 `等待人工闸门` 状态 |
| 6 Agent 区 | ~100px（2 列×3 行含英文名） | **56px**：3×2 网格单行紧凑项，格式 `编 协调编排`（中文名 + 单字徽标），英文名（Conductor/Scout/…）在 ≤420 隐藏（保留 `title` 或 sr-only 英文，DOM 文本仍存在） | 6 个角色中文名与单字徽标必须全保留；英文名仅作识别辅助，可在窄屏收起 |
| 7 阶段轨 | ~92px（4+3 两行，含英文码与中文名两行） | **44px**：每项单行 `01 界定`（编号 + 中文短名）或 `01 界定问题` 10px；`HUMAN_GATE` 标记改为 `闸门`（或 `人工闸门` 11px/600，独占一格）；去英文码（D-04） | 保留 01–07 顺序与全部中文阶段名（可用短名：界定 / 检索 / 设计 / 分析 / 草稿 / 审稿 / 定稿）；`HUMAN_GATE` 中文 `人工闸门` 保留 |
| 闸门区 | ~190px（三栏并排，每栏内边距 6px，标题/正文换行） | **68px**：**只保留 1 张闸门卡**（全宽）：`人工闸门 · 3 项阻断待你决定` + 动作行 `接受修改 / 手动改写 / 写理由覆盖` + `人工拍板` 标签 + `人工覆盖，不算系统通过` 11px；删除三栏并排（`01 主张与证据 / 02 审稿发现 / 03 你的决定` 在 320 收起为 1 行 `主张 → 审稿 → 决定`） | **取舍**：320 不再展示三栏结构，换取首屏完整；三栏仍在 ≥768 完整展示；`可核验` 仍由工作台条承载，`人工拍板` 保留 |
| 工作台条 | ~70px（2 行 + 标签） | **44px**：1 行 `工作台 · 产物 / 证据与主张 / 审稿闸门 / 运行轨迹` + 1 行合并 `可核验 证据 6 张 · 可复算 3 个产物`（`模型建议，非证据` 可缩为 `模型建议非证据` 10px） | 保留 4 个页签文案与 `可核验/可复算` 标注；`OpenAlex / Crossref` 来源名可保留或缩为 `真实来源` |
| 脚注 | ~16px | 12px 单行（或与 `静态示意` 合并） | 保留 `静态示意（结构取自离线 Harness）`；数值来源见下方真实数据 |
| 内边距/间距 | ~40px | 20px（padding 8、gap 6） | — |
| **合计** | **519.2px** | **≈ 18+22+56+44+68+44+12+20 = 284px** | `top 338.3 + 284 = 622.3 ≤ 640`（余量 ~18px）；`fine` 可在折线下（T-94 允许） |

- 若实现后 `top` 因字体回退上移/下移，允许 `bottom ≤ 640` 为硬目标，超过时优先压缩 Agent 英文/窗口条装饰，**不得**删 6 角色、7 阶段、3 动作、`可核验/可复算/人工拍板`、`静态示意` 五类信息。
- 落地页 768/1024/1440 保持完整四部分缩影（不应用 320 压缩规则）。
- `fine` 在 320 可折线下，但必须仍在 DOM/页面文本中（T-94 AC-15 已要求逐字保留）。

### 6.3 应用内 320 首屏与紧凑态（D-13，离线/云端）

| 项目 | 现状 320 实测 | 目标 | 方案（不新增功能） |
|---|---|---|---|
| 离线 welcome 卡 | `top=171.3 / bottom=690.5`；stream 可见 290；composer `top=457.3` | 两入口与提示在 composer 上方可完整看到（首屏无需滚动即可见 2 entry 按钮与 `运行`） | 压缩 welcome padding/gap；`welcome-example` 折行 ≤2 行；`welcome-mechs` 可折叠为 `查看协作机制（3 条）` `<details>`（保留 DOM 文本）；Composer 在 320 默认高度 ≤170（route note 单行，`textarea` 1–2 行） |
| 离线 运行/闸门 | topbar 85 + progress 82.3 + alert 81.8 → stream **187.3px**；`#progressText` cw=1px | stream ≥ 280px；`#progressText` 完整可见 | 320 顶栏压缩到 ≤56；流程轨折叠为单行阶段条（可保留 7 个点/短名 + `6 / 7`，`aria-label` 完整）；`#alertSlot` 固定条与闸门卡合并或缩为 1 行（含 `去处理（N）` 按钮）；`#progressText` `flex-shrink:0; white-space:nowrap` |
| 离线 完成 | composer `top=207.3`（高 432.7）因问题文本 3 行撑高；stream 208.2 | composer ≤ 140px；stream ≥ 260px | 320 `#questionInput` `max-height: 72px`（内部滚动）或完成后收起为 `重新运行` 单行摘要；route note 2 行内截断并 `title`；`demo-aux-group` 收进 `更多` 或保持单行 |
| 云端 320 闸门 | main 367.4（topbar 53 + 流程轨 44.6 + composer 175）；闸门卡本体 `y=1137.9`，首屏需滚动 | 保持 main ≥ 280、首屏可见闸门标题/摘要或顶部固定条 `去处理（N）` | 320 将「进度与轨迹/真实来源/模型建议」三卡压缩为折叠摘要（保留 DOM/技术详情）；闸门卡前只保留 1 行摘要条 + 闸门卡上移；Composer 保持 ≤180 |
| 触控 | 见 S-09 | 320 所有可见交互 ≥40×40 或高 ≥40，间距 ≥8 | 扩命中区（透明 padding/`min-height`），不改视觉尺寸 |

---

## 7. 规格 5 · 长标题 / 空态 / 加载 / aria / focus / reduced-motion / 对比度

### 7.1 长标题、截断与 `title` 全文（D-11）

**规则**：任何使用 `text-overflow: ellipsis`、`-webkit-line-clamp`、`overflow:hidden` 造成内容不可见的元素，必须满足以下之一：① 允许换行完整显示；② 带 `title="<完整文本>"`（或可聚焦/可展开的等价方式，如 `<details>`）；不得只截断不给全文。

| 元素（文件） | 现状（320 / 1440） | 规格 |
|---|---|---|
| 云端 `#cloudTitle`（`web/app.js` h1） | 105 字时 `sw=1448`，`cw=148`(320) / `207`(1440) / `106`(工作台打开)；`title=null` | 设置 `h1.title = 当前问题全文`；≤420 单行省略，≥421 `-webkit-line-clamp:2`；工作台打开时仍保留至少 1 行 + `title`；`aria-label` 含问题全文（若 h1 文本被 clamp，文本节点仍须完整） |
| 云端 `#runMeta`（`web/app.js:3209`） | 全部状态截断 `sw 479–609`；`title=null` | 主文案改为 `运行于 <YYYY/MM/DD HH:mm> · <主状态中文>`（≤1023 隐藏 run id 与证据来源）；`title` 放完整 `运行 <run-id> · 创建于 <时间> · 证据来源：<中文> · 状态：<中文>`；`runMeta` 允许换行 2 行或省略 + `title` |
| 云端 `#stageNow`（`web/template.html:64`） | 320 `sw=194/cw=126`，`title=null`；`aria-hidden=true` | 设置 `title=完整文本`；320 可隐藏（`display:none`）但信息必须由 `#latestEvent`/`#gateSummary` 完整承载；`latestEvent` 不截断（允许 2 行） |
| 云端 `#composerQuota`（`web/template.html:217`） | 320 `sw=184/cw=97–154`，`title=null` | 320 缩略为 `2/3 次 · 70/20k tokens` 或换成两行；`title` 完整 `剩余 2/3 次 · 模型预算 70 / 20k tokens` |
| 云端 `#latestEvent`（`web/template.html:133`） | 桌面正常；320 可能长 | 新格式中文；允许 2 行换行；`title` 完整；不得回到 `seq ...` 原始串 |
| 离线 `#taskTitle`（`src/ui/app.js:690-692`） | 320 `sw=1441/cw=260`，`title`=全文（合格） | 保持 `title`；320 单行省略 + `title`；确保工作台打开时仍 `title` |
| 离线 `#progressText` | 320 `cw=1px`（`0 / 7 完成` 不可见） | `flex:0 0 auto; white-space:nowrap; min-width:max-content`；320 完整显示 `0 / 7 完成` / `6 / 7 完成 · 等待人工`（可缩写 `6/7 · 等待人工` 但不得 1px） |
| 离线 `#gateRail .gr-text` | 320 `sw=286/cw=282`，`title` 仅技术说明 | 允许 2 行换行或省略 + `title=完整 rail 文本`（现有 `#gateRail.title` 为技术说明 + 状态，补齐完整可见文本） |
| 离线 `#a-meta`（产物列表） | 320 `sw 173–353 / cw 150–204`，`title=null` | 允许换行或省略 + `title=完整 meta`；产物 id 可保留（文件名/产物 id 属技术标识，若主界面改为中文名则同步测试） |
| 离线 `.gate-claim-summary-text` | 320 `sw 1617/208` 等长摘要省略 | 保留省略但 `title` 完整主张摘要；不加 `title` 则必须可展开 |
| 云端/离线 证据标题 `h3` | 云端 105 字证据标题 4 视口完整折行（`hSW==hCW`，h=91/109）；离线证据卡标题固定短 | 保持 `overflow-wrap:anywhere`，不得对证据标题加 ellipsis；长证据标题不得被裁切（AC 复验 105 字 fixture） |
| 落地页 `p.src` | 768 `sw=306/cw=302`（4px，无 `title`） | 该行 `overflow-wrap:anywhere` 已存在但需修 4px 溢出（如 `word-break:break-word` / 允许断行 `wc -c +` 处）；不新增 `title` 需求（完整可见为目标） |

### 7.2 空态 / 无结果 / 加载与 `aria-busy`（D-10）

**空态与无结果（两端统一；已基本达标，保持逐字）**：

| 场景 | 标题 | 说明 | 下一步按钮 |
|---|---|---|---|
| 云端工作台证据空 | `尚无证据卡` | `运行并完成检索后，证据卡会逐字段显示在这里；缺失字段写「未提供」，不编造。` | — |
| 两端证据筛选无结果 | `没有匹配的证据卡` | `试试更短的关键词，或重置类别/相关度筛选。` | `重置筛选` |
| 两端运行轨迹空 | `尚无运行事件` | `运行开始后，事件会按序号追加显示在这里。`（原 `按 seq` 改 `按序号`；同步测试） | — |
| 两端产物未导出 | `尚未导出文件` | `尚未导出。完成人工闸门后，在「导出与回放」中确认导出 research-dossier.md / run-bundle.json / cloud-supplement.json。` | （导出按钮在导出卡） |
| 离线主张空 / 闸门空 | `主张尚未生成。` / `暂无需要人工决定的事项。` | — | — |
| 离线范围守卫 | `该研究问题当前离线不可运行` | 保留原因 + 额外说明（去掉 `P1` 路线编号，改 `云端增强版将提供真实检索与模型建议；当前离线版不接云、不调用模型。`） | `改用内置示例问题（UCI 数学成绩）` / `打开快速画像（本地 CSV）` / `返回修改问题` |

**加载态与 `aria-busy`（新增，必须真实反映异步）**：

| 表面 | 加载对象 | 容器 `aria-busy` | 可见文案 | 结束时 |
|---|---|---|---|---|
| 云端入口 | `GET /api/session`（配额/Key/能力） | `#entryView` / `#entryCard` `aria-busy="true"` | 主状态 chip `加载中`；`#keyStatusChip`=`读取中…`；`#quotaRuns`=`额度读取中…`；`#quotaTokens`=`预算读取中…`；`#tokenProgress aria-valuetext="模型预算加载中"`；主按钮 `加载中…`（禁用） | 移除/置 `false`；填入真实值；主按钮恢复 `开始云端研究` / `配置模型 Key` |
| 云端创建运行 | `POST /api/runs` | `#workspaceView`（或 `#streamInner`）`aria-busy="true"` | 主状态 chip `连接中…`；`#latestEvent`=`连接中…`；`#btnCloudRun`=`创建中…`（禁用）；`#composerHint`=`正在创建运行并连接…` | 首个事件到达或 `snapshot` 后置 `false`；进 `运行中` |
| 云端导出 | `POST /api/runs/:id/export` | `#exportSection aria-busy="true"`（现状已实现，保持） | `#exportMessage`=`正在导出并复核…`；按钮禁用 | `aria-busy="false"`；`导出完成…`；打开产物页签 |
| 云端重连 | SSE 断线（1–3 次） | `#reconnectBanner`（`role=status`） | `连接中断，正在重连（已收到至第 N 条）… 第 n/3 次重连` + `立即重连` | 重连成功隐藏；第 4 次失败转 `失败`/`已降级` |
| 离线回放 | 点击 `回放本次运行` | 结果容器 `#wbReplayBox`（或结果区）`aria-busy="true"`（若同步执行可即时置 `false`，但须有属性语义） | 按钮禁用 + `正在回放…`（若 0ms 不可见则保持即时结果；不伪造延迟） | `aria-busy="false"`；结果 `role=status aria-live=polite` |
| 离线导出弹窗 | 同步生成清单 | 保持 `<ul class="manifest" aria-busy="false">`（若未来异步再置 true） | 不新增假 loading | — |

- 加载态禁止：在未完成时把 `--` 或 `未配置 Key` 当作最终值；禁止按钮可点击但无响应；禁止微动效作为唯一加载指示（必须有文本 `加载中…`）。
- 加载转场时焦点：保持焦点在触发按钮/输入框，不落到 `body`；入口加载完成不抢焦点；创建运行后焦点仍在 `#btnCloudRun`/Composer（禁用后浏览器保持）。

### 7.3 `aria-live` 与播报（D-16）

| 区域 | 属性要求（保持/补齐） | 播报内容（去重、不刷屏） |
|---|---|---|
| 云端 `#cloudStatus` | `role="status" aria-live="polite"`（已有） | 主状态变化时自动播报（`运行中`、`等待人工 · 3 项待处理`、`已完成`、`失败`） |
| 云端 `#latestEvent` | `role="status" aria-live="polite" aria-atomic="true"`（已有） | 最新一条中文事件；不逐条朗读全日志 |
| 云端 `#composerHint` / `#decisionMessage` / `#exportMessage` / `#toast` / `#announcer` | polite（已有） | 状态/操作结果 |
| 云端 `#entryDegrade` / `#streamDegrade` | 保持容器不整块播报（`aria-live="off"` 或移除）；降级/失败卡 `role="alert"` 或 `role="status"` + 首次出现时 `#announcer` 文本：`<卡片标题>：<下一步>`；入口无 Key 卡由关闭 Key 弹窗后的焦点返回按钮触发 `announce` | 例：`未配置模型 Key：配置后可重试`；`未检索到可核验来源：可修改问题后重试`；不得重复播报同一卡片（`focusedAlertIds` 保留） |
| 云端列表（`#sourcesList`/`#streamLog`/`#reviewList`） | 不加 `aria-live`（保持 `#streamLog aria-live="off"`） | 不整表播报 |
| 离线 `#statusChip` / `#progressText` / `#gateAnnouncement` / `#routeAnnounce` / `#toast` | 保持 T-93 设置（polite / assertive / polite） | 状态切换、闸门拦截 `审稿拦下 N 处内容，处理前不能定稿，需要你拍板。请到人工闸门逐条处理。`、路由守卫（焦点到 `#routeResultTitle` + `#routeAnnounce` 播报 `该研究问题当前离线不可运行`） |
| 离线 `#wbReplayBox` | `aria-busy` + 结果 `role=status aria-live=polite aria-atomic=true`（已有） | `回放一致 / 不一致 / 失败` |
| 落地页 | 无脚本；静态示意不加 `aria-live` | — |

### 7.4 焦点可见性（D-14）

- 统一焦点环：`:focus-visible { outline: 2px solid #18181B; outline-offset: 2px; }`（三端 + Harness 覆盖层）；移除低 alpha 轮廓（`rgba(24,24,27,.45/.35/.522/.475)`）与 `.btn.primary` 的 `.35` 覆盖；实色 `#18181B` 对白底约 16.7:1（远高于 3:1 非文本要求）。
- 云端 `#cloudQuestion:focus-visible`：不得 `outline:none`；改为 `outline:2px solid #18181B; outline-offset:2px; border-radius:8px`（或 `.composer-inner:focus-within { outline:2px solid #18181B; outline-offset:2px }`），保留现有边框变化。
- 离线 `#gateTitle:focus`（程序化聚焦，`tabindex=-1`）保留可见焦点环（实色 `#18181B`）；`.route-title:focus-visible` / `.local-result h3` 不再 `outline:none`（若为程序化聚焦目标，给 `2px solid #18181B; outline-offset:4px`）。
- 弹窗/抽屉/命令面板焦点陷阱与 Esc 回焦保持 T-89/T-91/T-93 现状（云端移动抽屉 inert/焦点陷阱已由 T-91/88 补齐，不在本任务削弱）。
- 落地页 `:focus-visible` 改实色 `#18181B`（offset 3px 保持）；Tab 顺序不变。

### 7.5 `prefers-reduced-motion`

- 保持三端现有全局规则（`html{scroll-behavior:auto}` + `transition:none/animation:none`；本次实测：云端 11 个采样点 `0s` + `animation-name:none`，离线全部 `0s/none`，落地页 `0s/none` + `scroll-behavior:auto`）。
- 新增加载指示（若有 spinner/骨架）必须：① reduced-motion 下 `animation:none` 并显示静态文本 `加载中…`；② 不使用无限闪烁/脉冲（尤其 `#tokenProgress`、骨架屏）；③ 焦点/内容变化保持即时切换。
- 新增过渡（如 320 折叠展开）在 reduced-motion 下 `none`。
- 复验选择器：`#app, #sidebar, #workbench, #scrim, .topbar, .btn, .composer, .modal-backdrop, .card, .step, #toast, .microcosm, .loading-*, .skeleton`。

### 7.6 对比度与触控（D-15、D-17）

- 文本对比度：正常文本 ≥4.5:1、大字（≥24px 或 ≥18.66px 且 700）≥3:1；禁用按钮文本也纳入扫描（本次离线 `运行中…` 违规即因禁用态）。目标：三端 4 视口全部状态 0 违规。
  - 离线 `#btnRun:disabled`（`运行中…`）：改为深色文本（如 `#3F3F46` on `#E4E4E7`/`#F4F4F5` + 边框）或主按钮保持实底 + 白字（`opacity` 不低于保住 4.5 的值）；禁止 `#6B6B76` on `#BBBBBD`。
  - 云端运行按钮禁用态（`创建中…`/`运行中…`/`等待人工处理`）同样使用 ≥4.5:1 的禁用样式；`#composerHint`/`#composerQuota` 使用 `#5F5F6A` 以上。
  - 状态 chip（ok/warn/danger）文字保持深色 token；不得只靠颜色区分状态（必须文字 + 可选图标）。
  - 落地页保持最低 4.77:1 / 0 违规；新增/改动文案不降低。
- 触控目标：
  - 落地页 4 视口所有可见交互 ≥40×40（当前已 0 个 <40，保持）。
  - 云端 320 修复代表项：`#btnMobileAgents`、`#btnCloudCmd`、`#btnWbToggle`、`.wb-tab`、工作台关闭/页签、导出清单按钮、降级卡按钮（`重试`/`导出已有证据`）、`去处理（N）`、闸门三动作；桌面最小高 ≥32（保留 40 更佳）。
  - 离线 320 修复代表项：`#btnMobileAgents 32→40`、`#btnHarnessCmd 高 27.3→40`、`#btnStep 24×27.2→40`、`#btnSummaryToggle`、`#btnWbToggle 高 29.2→40`、`#btnWbClose 28→40`、`#wbtab-* 高 39.2→40`、闸门动作 `高 27.2→40`、`summary` 行高 24.2→≥40（可扩命中区）、完成态 `查看导出清单/重新运行` 高 28→40；桌面/平板操作按钮最小高 32。
  - 触控扩展只扩命中区（透明 padding/`min-height`），不放大图标视觉尺寸、不造成相邻重叠（间距 ≥8）。

---

## 8. 验收判据（AC；实现后逐条执行，本任务均未运行）

### A. 状态互斥与矩阵

- **AC-01** 每个状态的主状态 chip、流程轨、阶段 chip/`#stageNow`、工作台副标题、Composer 提示、主按钮文案与 §3.2/§5.2 逐字一致（云端/离线分别断言；4 视口）。
- **AC-02** 禁止并存：在 `cloud-degrade-failed-*`（检索为空）状态中，不得同时出现 `已降级`、`失败`、`尚未开始运行。`、8 步全 `待运行`；失败时至少一个步骤为 `失败`，其后步骤为 `未运行`，`#latestEvent`/`#stageNow` 含 `运行失败：未检索到可核验来源`，主状态 chip=`失败`。
- **AC-03** 上游 503 到达人工闸门时：主状态 chip=`等待人工 · N 项待处理`；模型建议卡徽标=`已降级` 或 `模型建议已降级`；**不得**出现顶栏 `已连接 · 流式` 作为主状态、`阶段：HUMAN_GATE`、`已到达 HUMAN_GATE`；降级卡保留文案不得声称「未完成阶段标为失败/超时」而实际无失败步骤。
- **AC-04** 无 Key 入口：主状态 chip=`未配置 Key`，降级卡标题=`未配置模型 Key`、chip 不得为 `已停止`/`已降级`/`失败`；按钮 `配置模型 Key`；Key 校验失败弹窗保持原文案与 `role=alert`。
- **AC-05** 展示已暂停：主状态 chip 保持 `运行中` 或 `等待人工`；`#pauseNote`=`已暂停展示，服务端仍在运行`；按钮 `继续展示`；无 `已暂停 · 阶段 n/7` 主 chip。
- **AC-06** 运行中：顶栏主状态=`运行中`（可由 `已连接` 单独表示连接），阶段 chip=`阶段：<中文阶段名>（n/7）`，`#stageNow`=`阶段 n/7 · <阶段名> · 运行中`；当前步骤 DOM 类含 `running` 且 `aria-current="step"`（流式 `step_started` 到达后 200ms 内，不等待整阶段完成）。

### B. 术语与枚举

- **AC-07** 三端主可见文本（排除展开的技术详情、导出、`sr-only` 技术说明、`raw-facts` 收起区）中 0 命中：`FRAME|SCOUT|DESIGN|ANALYZE|DRAFT|REVIEW|HUMAN_GATE|FINALIZE`、`step_started|step_finished|step_failed|gate_waiting|gate_decided|run_started|run_finished|finding_created|artifact_created|tool_called`、`untrusted|needs_evidence|cache_hit|overreach|accept_fix|human:anonymous`、`seq \d+`、`\bev-[a-z]+-[a-z0-9]+\b`、`\bclm-\d+\b`、`\bfnd-\d+\b`、`sourceHash`、`requestId`、`cloud_retrieval`、`WORKSPACE READY`、`01 / CLAIM`、`02 / REVIEW`、`03 / DECISION`。
- **AC-08** 阶段/步骤：两端 7 阶段中文名为 `界定问题 / 证据侦察 / 研究设计 / 数据分析 / 证据链草稿 / 审稿 / 定稿与导出`；人工闸门=`人工闸门`；步骤编号不出现 `阶段 8/7`（闸门项 aria-label 只写 `人工闸门，等待人工/待运行/已完成`）。
- **AC-09** 事件：云端 `#latestEvent` 与轨迹、离线轨迹行均为 `第 N 条 · 中文事件名 · 中文阶段 · 时间`（或等价中文格式）；`gate_waiting` 显示 `等待人工决定`、`run_finished` 显示 `运行结束`；原始类型与 `[stepId]` 仅在技术详情/导出。
- **AC-10** 模型摘要标题为 `模型建议摘要（模型输出 · 未信任，非证据）` 或等价中文，不出现 `untrusted`；模型状态行不出现 `cache_hit`、`advisory`；决定记录操作者为 `你（匿名会话）`/`你（本地演示）`，不出现 `human:anonymous`。
- **AC-11** 列头：云端/离线闸门列头为 `01 主张与证据`、`02 审稿发现`、`03 你的决定`（或含中文编号等价，不含 `CLAIM/REVIEW/DECISION`）；落地页缩影同步中文（或经负责人批准的 D-18 变体）。
- **AC-12** 内部 id：主界面不出现 `run-`/`ev-*`/`clm-*`/`fnd-*`/`req-*`/`gate-01`；技术详情展开、导出文件与 DOM `data-*` 保留原值；证据卡「关联主张」按钮显示 `关联主张 1` 等中文序号且 `data-jump-claim` 仍为原 `clm-*`；闸门决定仍提交 `finderId=fnd-*`/`action=accept_fix`（契约不变）。
- **AC-13** 同一动作两端同名表（§4.5）逐项核对：运行/暂停/继续/等待人工处理/定稿并导出/重新运行/重试运行/导出研究档案/查看导出清单/接受修改/手动改写/写理由覆盖/工作台页签 `产物 / 证据与主张 / 审稿闸门 / 运行轨迹`（云端 3 个同名；离线 4 个）。

### C. 状态词统一

- **AC-14** 顶栏主 chip 唯一词表（§5.1）：禁用 `空闲`、`流式` 作主状态、`等你拍板`、`等待人工闸门`、`等待人工决定` 作 chip、`可定稿 · 阻断已解除` 作 chip、`已完成 · 档案已生成` 作 chip、`完成`（步骤沿用 `已完成`）。
- **AC-15** 等待人工（4 视口）：`#cloudStatus`/`#statusChip`=`等待人工 · N 项待处理`；`#stageNow`=`阶段 6/7 · 审稿 · 等待人工`（两端同一格式）；`#progressText`=`6 / 7 完成 · 等待人工`；侧栏协调 Agent=`等待人工 · 等待你处理 N 项阻断`；`#gateSummary`=`N 项阻断待处理`（云端）/ `人工闸门（审稿 → 定稿之间）：N 项阻断待你拍板`（离线说明句）。
- **AC-16** 运行中（4 视口）：主 chip=`运行中`（可附 `· 阶段 n/7`）；Composer 提示=`运行中，事件按序号持续追加`；运行按钮=`运行中…` 禁用；不存在 `已连接 · 流式` 作为主 chip；当前步 `running`。
- **AC-17** 加载中：入口 `#entryView[aria-busy=true]`、主 chip=`加载中`、key chip=`读取中…`、quota=`额度读取中…`/`预算读取中…`、主按钮=`加载中…`；完成移除 `aria-busy`；创建运行 `#workspaceView[aria-busy=true]`、主 chip=`连接中…`、`#latestEvent`=`连接中…`、按钮=`创建中…`；导出保持 `aria-busy=true` + `正在导出并复核…`。
- **AC-18** 离线 320 首屏：`#progressText` 完整可见（`clientWidth ≥ scrollWidth`，不为 1px）；welcome 两入口在 Composer 上方首屏可见；运行/闸门 stream 可见高 ≥280px；完成态 Composer 高 ≤140px。
- **AC-19** 落地页术语：缩影与主叙事无英文阶段/列头/动作枚举（按 D-18 决策落地）；`原始实测记录` token 仍被 `g3_material_check`/`t30a` 校验（若保留则默认收起）。

### D. 320 缩影、标题截断与可读性

- **AC-20** 落地页 320：`aside.microcosm bottom ≤ 640`（硬目标；若实现评审接受保底则 ≤768 且说明）；6 Agent 中文名、7 阶段中文名、单张闸门卡（`人工闸门`、`3 项阻断`、`接受修改 / 手动改写 / 写理由覆盖`、`人工覆盖，不算系统通过`、`人工拍板`）、工作台条（4 页签 + `可核验`/`可复算`）、`静态示意 · 非本次运行状态` 全部可见；`fine` 可在折线下但仍在 DOM；无横向滚动、无裁切/重叠；字号 ≥10px、关键标注 ≥11px/600。
- **AC-21** 落地页 1440/1024/768：缩影四部分与脚注保持完整在首屏（bottom ≤ 900/768/1024）；320 压缩规则不泄漏到 ≥768。
- **AC-22** 长标题：云端 `#cloudTitle.title`=`当前问题全文`（105 字 fixture 4 视口一致）；`#runMeta.title` 含完整 run id/时间/来源/状态；320 `#stageNow.title`、`#composerQuota.title` 完整；离线 `#taskTitle.title` 保持全文；`#progressText` 不截断；`#gateRail` 完整文本可读（换行或 `title`）；`#a-meta` 截断项均有 `title`。
- **AC-23** 截断扫描：三端 4 视口所有可见单行省略元素均满足「无溢出 或 有 `title`/可展开」；除 `.gate-claim-summary-text`（允许省略+`title`）与 `.mc-*` 320 允许的省略外无未标注截断；云端长证据标题 105 字 4 视口完整折行（无 `text-overflow:ellipsis`、`scrollWidth ≤ clientWidth+1`）。
- **AC-24** 落地页 768 `p.src` 无 4px 溢出（`scrollWidth ≤ clientWidth+1`）；全页 4 视口 0 横向溢出。

### E. 加载、aria、焦点、动效、对比度、触控

- **AC-25** `aria-busy`：入口/创建/导出加载态为 `true`，完成后为 `false` 或移除；不得残留；离线导出 manifest 不伪造 busy。
- **AC-26** `aria-live`：按 §7.3 属性表逐项一致；日志/列表不加 `aria-live`；降级/失败首次出现经 `#announcer` 播报一次（不重复）；离线 `#routeAnnounce`/`#gateAnnouncement` 保持；`#routeResult` 焦点到标题。
- **AC-27** 焦点：`:focus-visible` 计算值 `outline-style: solid`、`outline-width: 2px`、`outline-color: rgb(24,24,27)`（实色）于三端；`#cloudQuestion:focus-visible` 有可见轮廓（自身或 `.composer-inner:focus-within` 实色 2px）；`.btn.primary` 不再为 `.35` alpha；离线 `.route-title`/`.local-result h3` 若可聚焦有可见轮廓。
- **AC-28** reduced-motion：模拟 `prefers-reduced-motion: reduce`，三端采样元素 `transition-duration=0s`、`animation-name=none`、`html scroll-behavior=auto`；新增 loading/折叠控件同样；无脉冲/无限闪烁。
- **AC-29** 对比度：三端 4 视口全部走查状态文本对比度 0 违规；离线 `运行中…` 禁用按钮修复至 ≥4.5:1；云端禁用按钮/焦点环达标；落地页最低 ≥4.5（基线 4.77）。
- **AC-30** 触控：落地页 4 视口 0 个 <40×40；云端/离线 320 可见交互 ≥40×40 或高 ≥40 且间距 ≥8（列明例外仅非交互装饰）；桌面新/改控件最小高 ≥32。
- **AC-31** 回归与诚实：三端 4 视口 0 横向溢出、0 console error/异常；禁用词扫描 0 命中；G1 Gate 未签核、结构化 0/0、未做 L3/L4、非真人测试等边界文案保持；导出文件集合/文件名/哈希与契约不变；`release/study-agent.html` legacy 逐字节不变（若走 Harness-only 实现）。

---

## 9. 测试同步清单（改 `HUMAN_GATE`/`seq`/状态词前必读；先写失败测试，不得弱化覆盖）

> 原则：只改测试里对「旧文案/旧格式」的期望，不删除、不跳过、不放宽核心断言（计数、互斥、断言对象、4 视口覆盖保留）；每项同步须在实现 PR 中与 UI 同 PR 完成，并由红队复验。

### 9.1 云端（`web/` + `scripts/cloud_ui_smoke.mjs`）

| 位置 | 现有断言（旧值） | 同步要求 |
|---|---|---|
| `scripts/cloud_ui_smoke.mjs:291,678,832` | `gateSummary.includes('阻断项待处理')`；`model.blockers.includes('阻断项待处理')` | 改新 gateSummary（如 `N 项阻断待处理`）后同步为 `阻断待处理` / 正则 `\d+\s*项阻断待处理`；保留 `decisionItems.length >= 2`、`waiting-has-open-blockers` 计数 |
| `scripts/cloud_ui_smoke.mjs:668,672-676` | `latestEvent` 匹配 `/^seq \d+ ·/`、`seqCount >= 8`、日志 `^seq \d+ ·` 计数 | 改新中文格式 `第 N 条事件 · …` 后同步正则与计数；**新增**断言 `latestEvent`/日志无 `gate_waiting/step_finished/run_finished/\[human_gate\]` 等英文；保留「无假百分比」「步骤 done 数 ≥6」「闸门步骤 waiting_human + aria-current」 |
| `scripts/cloud_ui_smoke.mjs:1460-1490` | 降级卡标题/按钮字符串（`未配置模型 Key`、`未检索到可核验来源`、`本次会话额度已用尽`、`上游服务暂时不可用（HTTP 503）`、`重试`/`重试运行`/`导出已有证据`/`导出已有证据` 等） | 本规格保留这些标题/主要按钮字面，预计无需改；若动按钮字面（如 `重试`→`重试运行`）同步并保留 role/alert/focus/退出项/技术详情/不得含「离线」等全部断言 |
| `scripts/cloud_ui_smoke.mjs:394,402,418,642,644` | 入口 badge/标题/主按钮、quota `剩余 3/3 次`、workspace 标题 `云端研究工作区`、8 步 | 本规格保留，不破坏；若改 `#runMeta` 格式需同步任何依赖 `runMeta` 的断言（当前未见） |
| `scripts/cloud_ui_smoke.mjs:805,808,829,843` | 证据卡字段缺失/摘要/缺口三处/模型标注（含 `模型建议，非证据`、`建议摘要` 等） | 改模型摘要标题/字段标签后同步对应字符串；保留缺失字段、三处同源、`模型建议，非证据`、未解决缺口断言 |
| `scripts/cloud_ui_smoke.mjs:1096-1210` | 工作台调宽/页签/窄中心断言（基于 `data-wb-tab`/id，不基于中文标签） | 页签文改名（`证据与主张`/`运行轨迹`）不影响 id 断言；若 `#wbTabs` 文本检查存在于其他脚本，逐条同步并保留 roving/trap/宽度断言 |
| `scripts/cloud_ui_smoke.mjs:1262,1296,1301,1362` | 导出提示/加载态/`aria-busy`/回放块 | 保持导出 `aria-busy`/文案；若改产物空态/回放块文案同步并保留单请求、3 文件、readonly 断言 |
| `tests/unit/t29b-web-build.test.js:147-188` | 构建 HTML 必含空态文案；第 162 行必含 `HUMAN_GATE` 等；模型状态不直出 `cache_hit`/`untrusted advisory` | 保留内部常量 `phase: 'HUMAN_GATE'` 可让 162 行继续过；如移除常量，改断言为 `人工闸门` 并**新增**「可见模板不得输出 `HUMAN_GATE`」；同步模型摘要中文（`模型输出 · 未信任`），保留 `LLM_STATUS_LABEL` 中文化/不直出枚举断言并升级覆盖 `untrusted` |
| `tests/unit/t29b-server.test.js:367,503-506` | 服务端 fixture 与导出保留 `untrusted`（仅导出/内部） | **不改**（内部数据/导出保留 `untrusted` 标记；只改渲染），除非负责人决定导出文案中文化 |
| `tests/unit/t29a-cloud-docs.test.js:31` | 文档含 `untrusted` 口径 | 不改 |

### 9.2 离线 Harness（`src/ui/harness*` 优先；legacy 不动）

> 边界：`release/study-agent.html`（legacy）必须保持 `39c4d3fc…13ba` / 699,675 B。T-93 D-07 约定离线增强落在 Harness 专属层（`src/ui/harness.js`、`harness.css`、`harness-template.html` 及仅由 `scripts/build_harness.mjs` 引入的文件）。若 T-95 必须改共享 `src/ui/app.js`/`template.html`，将同时改变 legacy 产物，需另开任务卡、同步下列 legacy 测试与全部固定 sha（**不得**在未获批准时修改 legacy 求绿）。

| 位置 | 现有断言（旧值） | 同步要求 |
|---|---|---|
| `tests/redteam/harness-ui-selftest.mjs:414` | trace 空态含 `运行开始后，事件会按 seq 追加显示在这里。` | 改为 `按序号追加` 后同步；保留 `尚无运行事件` |
| `tests/redteam/harness-ui-selftest.mjs:675` | `stageNow` 匹配 `^02 / 07 · 证据侦察 · 已暂停$` | 按 D-07 统一为 `阶段 n/7 · <阶段名> · <状态>` 后改为 `^阶段 2/7 · 证据侦察 · 已暂停$`；保留暂停/重置/阶段读数断言 |
| `tests/redteam/harness-ui-selftest.mjs:676` | `^06 / 07 · 审稿 · 等待人工闸门$` | 同步为 `^阶段 6/7 · 审稿 · 等待人工$`；保留 gate 焦点检测 |
| `tests/redteam/harness-ui-selftest.mjs:702` | `^07 / 07 · 定稿与导出 · 已完成$` | 同步为 `^阶段 7/7 · 定稿与导出 · 已完成$` |
| `tests/redteam/harness-ui-selftest.mjs:429` | 页签顺序 `['evidence','gate','trace','artifacts',…]`（id 不变） | 仅改标签时无需改；若改顺序/默认页签不得弱化，先更新断言并说明契约升级 |
| `tests/redteam/harness-ui-selftest.mjs` 全量 178 项 | 含 `t93-*` 文案/默认页签/闸门列/工具等 | 保持 178 项不减少；新增 T-95 断言（可见英文 0、状态互斥、320 首屏、`aria-busy`、focus）使总数上升 |
| `tests/unit/t93-offline-harness.test.js:34` | 期望 `尚无运行事件`、`运行开始后，事件会按 seq 追加显示在这里。` | 同步新空态文案（`按序号`）；保留 `尚无证据卡`/`尚无运行事件` 检查 |
| `tests/unit/c2-t10c-ui.test.js:88,99` | `src/ui/app.js` 含 `等你拍板 · ` 且不写死 `等你拍板 · 3` | 状态词统一为 `等待人工 · ` 后同步（保留动态 N 检查） |
| `tests/redteam/t22a-screenreader-semantics-selftest.mjs:769` | 四视口状态 chip：`待运行` / `运行中 · 阶段` / `已暂停 · 阶段` / `等你拍板 · 3 项` / `可定稿 · 阻断已解除` | 同步为 `待运行` / `运行中`（可附阶段） / `已暂停`（可附阶段） / `等待人工 · 3 项待处理` / `可定稿`；保留四视口、toast 清理、live 语义；若 `#gateTechDesc` 去掉 `HUMAN_GATE`，L879 `descOk` 仍含 `人工闸门|审稿|定稿|阻断`，保留 describedby 存在性检查 |
| `tests/redteam/t22a-...:682,746,757` | 状态词正则 `等待|运行中|已暂停|待运行` | 统一后仍匹配（`等待人工` 含 `等待`）；验证并保留 |
| `tests/redteam/t22a-...:1046` 等 | 禁用原因 sr-only 文案（`暂不能`/`等待人工` 等） | 若按钮文案改 `等待人工处理`/`运行中…`，保留 `aria-describedby` 指向原因文本的断言并同步正则 |
| `tests/redteam/t21a-a11y-export-selftest.mjs:697,762` 等 | `statusChip.includes('等你拍板')` / `includes('可定稿')` | 改 `等待人工` 后同步 wait 条件（`可定稿` 不变）；不减少断言 |
| `tests/redteam/t28a-highlight-selftest.mjs:275` 等 | `includes('等你拍板')` | 同上同步 `等待人工`；保留首动作/列宽/对比度断言 |
| `tests/redteam/t90-crosslink.mjs:667,800` + `:625` | 离线 wait `等你拍板`；云端 wait `gateSummary.includes('阻断项待处理')`；`static-site-unchanged` 落地页指纹 `43836 / f583e7e9…4212` | 同步 wait 条件；改 `site/index.html` 后必须同步 `static-site-unchanged` 新指纹（如 T-94 实现时同步流程）；保留证据交叉跳转/筛选断言 |
| `tests/redteam/t92-export-replay.mjs:387,846,1224,1232` | 云端 `阻断项待处理`；降级确认文案 `本次为降级运行（1 项原因）；降级说明会随导出披露。 模型调用超时，已降级`；离线 `等你拍板` | 同步状态词/降级文案；保留导出确认范围/3 文件/哈希/回放断言；不得删除 `degradedConfirm` 用例与精确原因断言（可更新为中文等价并保持 1 项原因） |
| `tests/redteam/t20b-visual-selftest.mjs:330,341`、`t18c-internal-selftest.mjs:228` 等 | `includes('等你拍板')` / `可定稿` | 同步 wait 条件；保留其余断言 |
| `tests/redteam/g1-ui-chrome.redteam.mjs:186,1422-1433,1807,2653…`（legacy） | `FORBIDDEN_MAIN_COPY` 禁 `HUMAN_GATE`/`REVIEW → FINALIZE` 等；chip 精确 `等你拍板 · N 项`、`可定稿 · 阻断已解除`；`A.*` 等数十处 | **若 legacy 逐字节不变则不改**；该测试本身要求 legacy 主文案不含 `HUMAN_GATE`（现主文案技术详情/列头除外），T-95 规格与之一致。若改共享 `src/ui/app.js`，需在批准的任务中逐项同步全部 `等你拍板/可定稿/已完成` 断言并同步 `t22a`/`g1-ui-chrome`/`release_smoke` 的 legacy sha；不得通过改测试为宽松正则规避 |
| `tests/redteam/g1-runtime.redteam.test.js` / `demo-e2e.test.js` / `t19*` | 运行时/导出保留 `FRAME`/`SCOUT`/`accept_fix`/`needs_evidence`/`overreach` 等内部枚举（非 UI 可见） | **不改**（契约/导出不变）；仅新增 UI 层断言 |
| release 指纹（`scripts/g3_material_check.mjs` EXPECTED、`tests/redteam/t30a-materials.mjs` CANON、`t22a`/`g1` 固定 legacy sha、`t90-crosslink` 等） | cloud `337,320/86658198…`、offline legacy `699,675/39c4d3fc…`、site `43,836/f583e7e9…` | 实现 PR 若重建 `release/study-agent-harness.html` / `release/study-agent-cloud.html` / `site/index.html`，按「先改测试/记录再改实现」同步新指纹，保持 legacy 不变；`docs/qa/g3-landing-deploy.md` 只追加 |

### 9.3 落地页（`site/index.html`）

| 位置 | 现有断言 | 同步要求 |
|---|---|---|
| `scripts/g3_material_check.mjs` `three-highlights`（L222） | 必须含 `blocker 未处理不得定稿` | 若落地页亮点正文改 `阻断项未处理不得定稿`：先更新 `g3_material_check` 与 T-94 相关记录，再改页面；同 PR 保持 `证据门控` 等其余 token |
| `scripts/g3_material_check.mjs` `raw-data-facts-present`（`RAW_FACTS` L43-55） | `<p class="raw-facts">` 与正文必须含 `3 blocker` 等 11 个 token（含 `云端 337,320 B`） | 方案 A（推荐）：`raw-facts` 保留原 token 包进默认收起的 `<details>`，`text` 提取仍包含；方案 B：全量中文化则同步 `RAW_FACTS`+`t30a` 并保持数值与计数不被削弱 |
| `scripts/g3_material_check.mjs` `required-copy-and-boundaries` / `hero-spec-copy-verbatim` / `release-fingerprints-unchanged-and-in-page` | 锁 H1/副标/CTA/首屏小字逐字与 release 指纹 | 不改 H1/副标/双 CTA/首屏小字与 release 文件；改 `site/index.html` 后更新脚本 `EXPECTED.site` 指纹（T-94 已要求同 PR 同步） |
| `tests/redteam/t30a-materials.mjs` `materials-metrics-consistency`（L375-407） | `/(\d+)\s*条?\s*blocker/` 计数必须=3；`materials-no-exaggeration` 等 | 若全量中文化，正则同步为 `(\d+)\s*条?\s*阻断项?` 仍校验=3；保留所有材料文件数值一致性；`links-public` 的 `CANON.urls.root` 改站点后同步新字节/哈希 |
| `tests/redteam/t30b-site-chrome.mjs` | 检查 320/768/1440 无溢出、双 CTA 可见、0 外链/0 错误 | 实现后应仍 2/2；320 缩影压缩不得破坏 CTA/无溢出 |
| `tests/redteam/t90-crosslink.mjs:625` | `static-site-unchanged` 38,836? 实际 `43836 / f583e7e9…4212` | 改 `site/index.html` 后同步新指纹（与 T-94 实现流程一致） |
| T-94 设计文档 AC-03/AC-04/AC-13 与 g3 语义 | 要求缩影含 `FRAME 界定问题`、`HUMAN_GATE 人工闸门`、`01 / CLAIM` 等 | **冲突需负责人拍板（D-18）**：T-95 建议缩影改中文（`01 界定问题` … `人工闸门` … `01 主张` / `02 审稿发现` / `03 你的决定`），同步上表脚本/测试；历史 T-94 文档不改，只在 handoff/决策卡记录差异 |

---

## 10. 禁止项（本规格与后续实现均适用）

1. **范围**：本任务只写 `design/t-95-state-copy.md`；不得改 `web/`、`src/`、`site/`、`release/`、`tests/`、`scripts/`、`server/` 与历史设计文档；实现另开任务卡。
2. **不改契约与数据**：不改变 `run-bundle.json`/`trace.jsonl`/`research-dossier.md`/`cloud-supplement.json` 的字段、文件名、哈希、事件 `type` 值与导出格式；不改变 `action=accept_fix/edit/override`、`finderId=fnd-*`、`claim=clm-*`、`evidenceIds=ev-*` 的服务端/API 契约；中文化只作用于可见渲染与技术详情标题。
3. **不伪造**：不编造用户、原话、测试数据、准确率、效率提升、Session、截图、DOI、作者、论文标题；不把 fixture 当真实外网/真实用户；不把 0/0 写成已完成；G1 Gate 未签核保持；不写 L3/L4 已做、无障碍合规、读屏器验收、首创、世界顶尖、100%。
4. **不隐藏/误导**：失败不得写成完成或降级；降级不得写成成功；`已降级` 不得与 `失败/等待人工/已完成` 并列成多个主状态；`回放一致` 不得写成「运行通过」；不删减未解决缺口/模型建议非证据/人工覆盖不算系统通过等边界文案。
5. **不删改或弱化测试求绿**：规则/契约/统计改动先写失败测试；文案改动先同步测试期望再改实现；不得删除断言、跳过用例、改阈值/正则放水；legacy `release/study-agent.html` 不因 T-95 改变字节。
6. **不新增功能/外链**：不新增第五/第四页签、不加新按钮/弹窗/轮播/假进度/假 loading 延迟；不引入外链字体/脚本/图片/CDN/遥测；落地页 CSP 与无脚本/无图片保持。
7. **不破 320/无障碍**：不靠 `display:none` 隐藏必须信息来“压缩”（隐藏内容须保留在 DOM/可访问文本或明确允许折线下）；不用浅灰作正文；不降低对比度；不移除 focus-visible/reduced-motion；320 触控 ≥40。
8. **流程与凭据**：不直接 push main、不开/合 PR（无凭据时导出 patch/bundle 到共享目录并给 sha256，由有凭据一侧开 PR + CI check + 红队/团队助理评审）；不部署、不发帖、不提交比赛。

---

## 11. 截图记录（160 张真实 PNG）

- 工作区路径：`/workspace/research-harness-2wtm17en/private/t-95/shots/`（`private/` 已 `.gitignore`，不提交仓库）。
- 共享盘副本：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-95/shots/`（同名文件）；含 `manifests/`、`t-95-state-copy.md`、`t-95-design.patch`、`t-95-design.bundle`、`HANDOFF.md`。
- 清单：
  - 落地页 8 张：`landing-{vp}-first.png`、`landing-{vp}-full.png`
  - 云端 92 张：命名 `cloud-<状态>-<vp>.png`，状态集合见 §1.2（23 个状态 × 4 视口）
  - 离线 60 张：命名 `offline-<状态>-<vp>.png`，15 个状态 × 4 视口
- 探针 manifests（位于 `private/t-95/` 与共享 `t-95/manifests/`）：
  - `manifest-landing.json` 48,929 B / `9d6f03f721a18e49ce23ec5152814485a62754cc4650c6bb5ca739df10516a53`
  - `manifest-cloud.json` 1,617,762 B / `3e0ccf786715c81ea95f84c045da147f03bf28814dc896dc43b0171efd97caa1`
  - `manifest-offline.json` 4,409,719 B / `c5656229ffca4a5294496b098671b8c857703523e83e9e8bdb1f06abce08fbc6`
- 样例指纹（便于核对）：
  - `shots/landing/landing-320x640-first.png` `fc19b3a98a171a5523870a917034abd796bc2753eb2aed4f1340a51f888eece3`
  - `shots/cloud/cloud-gate-top-1440x900.png` `b2a12b79aac3eace979cd8c7b51b14ffd7372ae774a3b248284e556edf225a3a`
  - `shots/cloud/cloud-degrade-failed-1440x900.png` `f55643573c673c96978b7c4766b68a72c218bdaffe2417835087f72a880e666f`
  - `shots/offline/offline-welcome-320x640.png` `4e735590e365e029325778d65006c6331944bdec6c88671972dd6e1a210b831e`
- 说明：截图是当前 main 基线（未含 T-95 规格实现），用于记录问题；实现后须按 AC 重拍并登记。所有图为 `Page.captureScreenshot` 原始 PNG，未合成、未裁剪、未修图。

---

## 12. 测试计数与验证（2026-12-21 本机实跑）

> 本任务只读设计，未改产品代码/测试/`site/`；以下为基线实跑结果，输出保存在 `private/t-95/`（并复制共享 `t-95/`）。

| 命令 | 结果 | 输出文件 |
|---|---|---|
| `npm test`（unit + redteam） | **300 / 300 通过，0 fail**（44.6s） | `private/t-95/npm-test.out` |
| `npm run check` | **ok: true**，filesScanned 298（新增本文档后复跑为 299，结果相同），privacyFindings 0，数据源 3 文件校验通过，problems `[]` | `private/t-95/check.out` |
| `npm run privacy` | **ok: true**，filesScanned 298（新增本文档后复跑为 299，findings 仍 `[]`） | `private/t-95/privacy.out` |
| `node tests/redteam/harness-ui-selftest.mjs --report private/t-95/harness-ui-report.json` | **178 / 178 通过，0 fail** | `private/t-95/harness-ui-report.json`、`harness-ui-selftest.out` |
| `node scripts/cloud_ui_smoke.mjs` | **101 / 101 通过，0 fail**（Chrome fixture 模式；未访问真实外网/模型/ECS） | `private/t-95/cloud_ui_smoke.out` |
| `node scripts/g3_material_check.mjs` | **ok: true，25 / 25** | `private/t-95/g3-material-check.json` |
| `node tests/redteam/t30a-materials.mjs --no-network --report private/t-95/t30a-report.json` | **20 / 21 通过**；失败 `site-link-count-zero`（P2，已知）；`gating: {openP0:0, openP1:0, openP2:1}`；`links` 未跑（`--no-network`） | `private/t-95/t30a-report.json`、`t30a.out` |
| `node tests/redteam/t30b-site-chrome.mjs --report private/t-95/t30b-report.json` | **2 / 2 通过**；320/768/1440 无溢出、0 外部请求、0 错误 | `private/t-95/t30b-report.json`、`t30b.out` |
| 走查脚本 `capture-landing.mjs` | 8 张 PNG；4 视口 0 溢出、0 console error、0 异常 | `private/t-95/manifest-landing.json` |
| 走查脚本 `capture-cloud.mjs` | 92 张 PNG；0 溢出、0 console error、0 异常 | `private/t-95/manifest-cloud.json` |
| 走查脚本 `capture-offline.mjs` | 60 张 PNG；0 溢出、0 console error、0 异常；storage 键 0 | `private/t-95/manifest-offline.json` |

- **未运行 / 未验证（如实注明）**：
  - T-95 规格实现后的 AC-01～AC-31（本任务只写设计）；
  - 真实外网 OpenAlex/Crossref/arXiv 与真实模型返回路径（云端为本地 fixture；真实记录仍以 `docs/qa/cloud-p1-acceptance.md` §9 为准）；
  - 真人测试、5 秒/60 秒/T0–T1 计时（**0/0**）、读屏器人工走查、真机/触屏/跨浏览器/高对比模式（未做）；
  - 线上部署与公网 curl（无 SSH 凭据；线上部署状态仍以 `docs/qa/g3-landing-deploy.md` §18 为准）；
  - `t30a` 的 `links-public` 公网链接检查（`--no-network`）。

---

## 13. 遗留风险与边界（决策卡候选）

1. **规格未实现**：本任务未改任何产品代码；S-01～S-10 均在当前 main 存在，需后续工程任务卡实现并补失败测试。实现前演示/录屏应避免把「检索为空失败态」「上游降级态」「320 落地页首屏」作为主画面。
2. **D-18（需负责人拍板）**：T-94 刚合并的落地页缩影明确要求 `FRAME/SCOUT/…/HUMAN_GATE`、`01 / CLAIM|REVIEW|DECISION` 等英文码（T-94 AC-03/AC-04），而 T-95 任务要求全部转中文用户语言且不暴露内部枚举。本规格建议按 T-95 中文化并同步 §9.3 的检查/测试；但改动会触碰刚合并的 T-94 验收口径（`g3_material_check` / `t30a` / `t90-crosslink` 指纹），需负责人确认是否在下一任务卡执行，或保留缩影英文仅作静态示意并豁免。落地页 `raw-facts` 保留英文 token 亦需确认「默认收起 + 中文叙事」方案。
3. **文案改动与测试强耦合**：`HUMAN_GATE`/`seq`/`等你拍板`/`可定稿 · 阻断已解除`/`已完成 · 档案已生成`/`blocker`/`accept_fix` 被 `cloud_ui_smoke`、`harness-ui-selftest`、`t22a/t28a/t21a/t90/t92/t20b/t18c`、unit tests 与 `g3_material_check/t30a` 大量断言；必须按 §9 先写失败测试、同 PR 同步、红队复验，不得删减/放水。
4. **legacy 边界**：离线 Harness 与 legacy 共用 `src/ui/*`；若在共享层实现 T-95，`release/study-agent.html` 的 `39c4d3fc…13ba` 会变，触发 `t22a`/`g1-ui-chrome`/`release_smoke` 等大量固定 sha 与旧文案断言。建议 T-93 D-07 模式落 Harness 专属层；否则另开任务卡并获批准，不默认改 legacy。
5. **T-94 文档云端指纹过期**：`design/t-94-landing-page.md` 写 336,655 / `27361e6d…6a9f`，当前 main 为 337,320 / `86658198…94b5`；后续引用以当前 release 与 `scripts/g3_material_check.mjs` 为准，历史文档不回改。
6. **自动化 ≠ 可用/合规**：对比度/焦点/aria/触控均为 Linux Chrome 157 headless 脚本测量；字体回退（无 Inter/PingFang）、真机触屏、读屏器、缩放/高对比未验证；不得据此宣称无障碍合规或读屏器验收通过。
7. **320 压缩取舍待验证**：落地页 320 缩影压到 ≤640 需要 10px 字号与隐藏 Agent 英文名/三栏结构，密度高；需实现后真机/多字体复核，若不可读则采用保底 ≤768（1.2 屏）并标注取舍，不得删必需信息。
8. **测试计数随 main 漂移**：300/178/101/25/21/2 为 2026-12-21 main `9e20993` 本机实测；后续合并会变，材料引用需重跑并记录日期/来源。
9. **无 GitHub 凭据**：未 push/建 PR/跑 CI；本地分支、提交、patch/bundle 已导出到共享 `t-95/`（路径与 sha256 见 HANDOFF），需有凭据一侧应用并开 PR（任务号 T-95）。
10. **证据边界**：160 张截图与 manifests 为当前基线（未含实现），位于 `private/t-95/` 与共享 `t-95/shots/`，未入 Git；实现后须重拍并记录新路径/哈希。
