# T-92 · 导出与回放体验规格（云端产物页签 / 导出前确认 / 回放定位 / 离线导出弹窗）

> 任务：**T-92**（产品设计 · 导出与回放交互规格 + 3 视口真实状态走查；只写 `design/t-92-export-replay.md`，不改产品代码、测试、`site/`、`release/` 与历史设计文档）  
> 日期：2026-12-21  
> 基线：`main` `112643b`（`git fetch origin` 后 `HEAD`、`origin/main`、`refs/remotes/origin/main` 均为 `112643b90fa0dd80c30c81480b29e648f3b14644`；T-91 已合并）  
> 前置文档说明：`design/t-91-workbench-tools.md` 当前**不在 main 树中**，仅存在于远端分支 `design/t-91-workbench-tools`（`2997d0f`，`docs(design): T-91 工作台工具化规格与走查`）；本规格已 fetch 并读取该分支版本作为前置（下称 T-91 规格），未将其合入/复制进 main。`design/t-90-evidence-crosslink.md`、`design/t-89-visual-audit.md` 在 main 上已读。  
> 性质：内部设计规格 + 真实 Chrome/CDP 走查（云端为本地 fixture 服务；离线为 `file://` 打开 `release/study-agent-harness.html`；**不是真人测试，不构成无障碍认证、辅助技术实测或对外验收结论**）  
> 口径：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 记录保持 **0/0**；未做真人测试；不编造用户、Session、截图或数据；不写绝对化、合规认证、排名或百分比保证类结论；不把测试通过等同于用户可用。  
> 关联：[t-91-workbench-tools.md](https://github.com/TianWenzzzh/research-harness/blob/design/t-91-workbench-tools/design/t-91-workbench-tools.md)（工作台工具化）、[t-90-evidence-crosslink.md](t-90-evidence-crosslink.md)（交叉定位）、[t-89-visual-audit.md](t-89-visual-audit.md)（视觉与文案基线）、`docs/cloud-p1/contracts.md` §2.6（导出契约）、`docs/qa/t21-a11y-export.md`

---

## 1. 走查方法与证据

- 浏览器：真实 Chrome **157.0.8103.38**（`/opt/google/chrome/chrome`）headless + CDP；脚本 `private/t-92/capture.mjs`（只读产品代码，不修改仓库文件）。
- 云端：本地启动 `server/app.js` 的 `createCloudApp`，注入本地 fixture（OpenAlex / Crossref / arXiv / 模型 SSE 均为本地桩，**不访问真实外网与模型**）；流程与 `scripts/cloud_ui_smoke.mjs` 同源。
- 离线：`file:///workspace/research-harness-sg1rfpp7/release/study-agent-harness.html`（sha256 `6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12`）；`release/study-agent-cloud.html` sha256 `1506a473ba340606f9659703cfff796527bbc765be43e52c604007548dd61cff`；`release/study-agent.html`（legacy）sha256 `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`。走查前后三文件未变。
- 视口：**1440×900、1024×768、320×640**；每个视口、每端使用独立页面与独立运行（云端每个视口独立临时 `DATA_DIR`），避免状态串扰。
- 每视口云端真实走完：入口 → 进入工作区 → 发起运行 → 等待人工闸门 → 提交 3 个决定（写理由覆盖 / 手动改写 / 接受修改）→ 完成态 → 导出前（导出与回放区）→ 产物页签空态 → 导出失败（CDP `Fetch.failRequest` 仅失败 `/export` 请求）→ 导出 loading（CDP `Fetch` 挂起 `/export` 请求）→ 导出成功 → 自动打开产物页签 → 关闭/重开 → 刷新页面。
- 每视口离线真实走完：首屏 → 加载内置演示 → 等待人工闸门（3 个阻断项：手动改写 / 写理由覆盖 / 接受修改）→ 可定稿 → 定稿卡/工作台产物（导出前）→ 打开导出弹窗 → 展开 Markdown 原文预览 → 关闭弹窗 → 产物页签选中研究档案 → 运行轨迹页签 → 点击「回放本次运行」→ 回放结果。
- 截图：**48 张真实 PNG**（云端 18 + 离线 30），`Page.captureScreenshot` 原图，未合成、未裁剪、未修图；位于 `/workspace/research-harness-sg1rfpp7/private/t-92/shots/`（`private/` 已忽略，不进仓库），共享盘副本见 §8；探针原始数据 `private/t-92/manifest.json`。
- 脚本运行结果：48 张截图，**`consoleErrors=0`、`pageExceptions=0`**；走查到的导出/预览/回放/定位状态 `localStorage + sessionStorage` 键数均为 **0**。
- 本次 fixture 的走查数据（仅用于验收断言，**不代表真实外网返回分布、真实用户数据或真实导出规模**）：
  - 云端完成态：证据卡 **3**、主张 **10**、审稿发现 **3**（均已决定）、决定 **3**、产物 **12**、未解决缺口 **3**（类型：`未核验` / `缺证据` / `仅模型建议`）、回放 `consistent`（对比产物 12、事件 56、主张 10、发现 3、决定 3、检查点 12）；`snapshot.export.gaps = []`（仅检索缺口字段）而 `snapshot.unresolvedGaps.length = 3`；
  - 云端 1440 导出（run `run-e3e2bfeb4042f3d7`）：`research-dossier.md` 41,403 B / 31,192 字符、`run-bundle.json` 273,184 B / 247,072 字符、`cloud-supplement.json` 7,304 B / 6,417 字符；`exportHash` 前 12 位 `533a9034f064`；1024/320 的 `cloud-supplement.json` 为 7,303 B / 6,416 字符（runId 不同导致文本略异）；
  - 离线完成态：阻断 3 + 重要 2、主张 12、证据卡 5、审稿发现 5、决定 3、产物 7/7、SessionEvent 58 条、Markdown 原文 34,650 字符、`回放一致`（12 个产物 / 58 条事件）。

### 1.1 基线差异（先报告）

- 任务卡指定的 `design/t-91-workbench-tools.md` 在 `origin/main`（`112643b`）不存在；`git fetch origin design/t-91-workbench-tools` 后在 `FETCH_HEAD` 读到（提交 `2997d0f`）。其余基线一致：`origin/main = 112643b`。
- `design/t-92-export-replay.md` 为本任务新建；未发现既有 T-92 文档。

---

## 2. 问题（现状走查结论，按优先级）

> 级别：P0 = 阻断核心任务或造成错误结论/数据风险；P1 = 明显损害信任、可核对性或两端明显不一致，应在本波规格中定稿；P2 = 一致性与打磨。**P0：0 项。**

| ID | 级别 | 问题 | 关键证据（代码 / 实测 / 截图） | 目标 |
|---|---|---|---|---|
| E-01 | **P1** | 云端导出前没有任何确认：点击 `#btnCloudExport` 直接 `POST /api/runs/:id/export` 并把 3 个文件落盘；用户无法在落盘前确认导出范围（dossier / bundle / cloud-supplement）、未解决缺口与「模型建议，非证据」标注、降级状态 | `web/app.js:2638-2656`（`onExport` 直接 `api(.../export)`）；`web/template.html:180-192`（导出区只有说明 + 缺口折叠 + 按钮）；实测导出前 `visibleDialogs=[]`、`exportSectionButtons=["导出研究档案 / RunBundle / 云端补充","查看产物"]`，点击后直接进入 `正在导出并复核…`；导出在服务端写入 `DATA_DIR/files/runs/<runId>/exports/<sha12>/` 且更新 `runs.export_json`（`server/harness/cloud_runner.js:643-745`、`docs/cloud-p1/contracts.md` §2.6） | §4.1、AC-01～AC-03 |
| E-02 | **P1** | 云端产物页签文件卡信息不足：导出后每张卡只有「文件名 + 字节数 + 截断哈希（前 16…后 4）+ 下载按钮」；无「预览」、无「复制哈希」、无导出时间、无字符数；完整 64 位哈希在 DOM 中不存在（`metaTitle=null`，按钮无 `data-*`，卡片无额外属性），截断哈希也不能选中复制 | `web/app.js:2660-2677`（`shortHash(info.sha256, 16)` 写入 `.ef-meta`）；`web/styles.css:484-489`；实测 `artifactsPost.previewButtons=0`、`copyHashButtons=0`；卡片文本 `research-dossier.md 41,403 B · sha256 d3bbc7b282a9c9f7…0c2a 下载 research-dossier.md`；截图 `cloud-artifacts-exported-{vp}.png` | §4.3、AC-04～AC-08 |
| E-03 | **P1** | 「上次导出」信息缺失且与未解决缺口不一致：`renderReplayExport` 仅在 `#exportFiles` 为空时追加一行 `上次导出：<时间>（含降级说明）`，不含文件数/缺口数/哈希；导出后 `#exportFiles` 已有 3 张卡，该行不会出现；刷新页面后 `entryVisible=true / workspaceHidden=true / runMeta=尚未创建运行 / exportFiles=""`，运行与导出都不可恢复。同时 `snapshot.export.gaps=[]`（仅 `run.gaps` 检索缺口），`snapshot.unresolvedGaps` 为 3 项，`#exportMessage` 写「未解决缺口 3 项」——三处字段语义不一致，易被误读为 0 缺口 | `web/app.js:2592-2597`、`web/app.js:925-930`、`web/app.js:2661`；`server/harness/cloud_runner.js:725-737`（`gaps: row.gaps`）；实测 `snapshotAfterExport.export.gaps=[]`、`unresolvedGaps=[未核验,缺证据,仅模型建议]`；`afterReload` 实测；截图 `cloud-post-export-{vp}.png` | §3.2、§4.3、AC-07～AC-08 |
| E-04 | **P1** | 云端没有可用的回放视图与定位入口：完成态仅 `#replayChip`（`回放一致`）与一段 `#replaySummary` 长句；实测 `replayButtons=0`、`replayBox=false`；产物页签只有 3 个「下载」按钮，无法从产物定位到对应运行/证据/主张，也无法查看回放模式、对比计数、检查点与差异；回放结果与「当前运行状态」混排在同一张卡 | `web/app.js:2575-2590`；`web/template.html:180-192,282-286`；实测 `artifactsPost.replayButtons=0`、`replayBox=false`、卡片按钮仅 `下载 <name>`；截图 `cloud-pre-export-1440x900.png`、`cloud-artifacts-exported-1440x900.png` | §4.4.1、AC-09～AC-11 |
| E-05 | **P1** | 离线导出弹窗与云端语言/信息结构不一致：弹窗只有 3 行静态清单（文件名 + 说明 + `真实导出` 标签），可见文本没有 SHA-256、字节数、字符数、导出时间、复制哈希；下载按钮叫 `导出 Markdown 档案 / 导出 JSON 数据包 / 导出运行轨迹`，与云端 `下载 <文件名>` 不同；Markdown 原文折叠在顶部按钮，弹窗其余空间被图表/来源表等档案预览占据 | `src/ui/app.js:2941-2962`；实测 1440 弹窗 `copyHashButtons=0`、清单 `["research-dossier.md…真实导出", …]`；可见文本无 `sha256`/字节/时间（`hashMentions` 来自隐藏 `#exportPreview` 正文）；截图 `offline-export-modal-{vp}.png` | §4.5、AC-12～AC-16 |
| E-06 | **P1** | 离线回放与产物/运行状态割裂：回放只在「运行轨迹」页签内（`[data-replay]`）；产物页签研究档案详情 `detailButtons=[]`、`anchors=0`、`replayBtn=null`，`输入引用` 的 `art-* / ev-*` 全是纯文本，无法从产物定位到运行/证据/主张；回放结果无 `aria-live`（实测 `replayLive=null`）；结果说明含 `payload / hash / SessionEvent / engine=` 技术词；回放块缺少「只读记录」标题层级，仅在说明句写「不修改当前运行」 | `src/ui/app.js:1706-1746`（`artifactsPanelHTML` 详情无按钮）、`src/ui/app.js:2013-2036`（`tracePanelHTML` 回放块）、`src/ui/app.js:3013-3041`（`runReplay`）；实测 `artifactsDossier.detailButtons=[]`、`detailAnchors=0`、`replayLive=null`；截图 `offline-artifacts-dossier-detail-1440x900.png`、`offline-replay-result-1440x900.png` | §4.4.2、§4.4.3、AC-17～AC-19 |
| E-07 | **P2** | 导出失败态不完整：云端失败只有 `导出失败（网络错误）。` 或 `导出失败：CODE — message` 一行，无「重试导出」入口，失败后不保留/说明已有导出；离线 `openExportModal` 捕获 `exportRun()` 失败仅 `showToast('导出准备失败：…')` 并返回，无弹窗内错误态、无重试；下载函数无失败反馈 | `web/app.js:2648-2653,2678-2682`；`src/ui/app.js:2843-2856,2987-3000`；实测 `exportFailed.msg="导出失败（网络错误）。"`、`dialogs=[]`；截图 `cloud-export-failed-{vp}.png` | §4.2、§4.5.4、AC-15、AC-21 |
| E-08 | **P2** | 加载态缺少 aria 语义：云端导出中仅按钮 `disabled=true` + `#exportMessage` 文案 `正在导出并复核…`（`role=status`），`#exportSection` 无 `aria-busy`；离线无导出准备/哈希计算加载态定义 | `web/app.js:2644-2646`；`web/template.html:180-192`；实测 `exportLoading={msg:"正在导出并复核…",btnDisabled:true}`；截图 `cloud-export-loading-{vp}.png` | §4.2.1、§4.5.4、AC-21 |
| E-09 | **P2** | 320 窄屏问题：① 云端产物卡短哈希被换行拆断（`sha256 53a8e1a97415616c…` 后 `01fd` 掉到下一行），`.ef-meta` 无 `overflow-wrap` 约束；② 离线 Harness 320 导出弹窗底部 Toast「研究档案已生成：可下载真实文件」覆盖 `.modal-foot` 的关闭按钮（弹窗 bottom 632、footer 445.3–619，toast 固定在 `bottom:10px`）；③ 预览框无「共 X 字符 / 显示范围」说明 | `web/styles.css:486-488`；`src/ui/harness.css:828-831,859`；实测 320 弹窗 `footRect.bottom=619`、modal bottom 632、`previewBox` scrollH 27,274 / clientH 238；截图 `cloud-artifacts-exported-320x640.png`、`offline-export-modal-320x640.png`、`offline-export-preview-320x640.png` | §4.3.4、§4.6.2、AC-16、AC-27 |
| E-10 | **P2** | 格式口径未统一：云端字节数用 `toLocaleString('en-US')`（`41,403 B`），无字符数；离线未展示任何大小/字符数/导出时间；两端时间与大小格式尚无成文规则 | `web/app.js:2668`；实测云端卡片 `41,403 B`、离线无；`lastExport.files[*].chars` 与 `bytes` 差异明显（如 Markdown 41,403 B / 31,192 字符） | §3.2、§4.8 |
| E-11 | **P2** | 云端产物页签空态文案在「已完成但未导出」时已过时：仍写「尚未导出。完成人工闸门后，在「导出与回放」中导出…」，此时人工闸门已完成；且未提示导出后可预览原文/复制完整哈希 | `web/template.html:284`（静态文案）；实测 `artifactsPre.hintText="尚未导出。完成人工闸门后…"`；截图 `cloud-artifacts-pre-export-{vp}.png` | §4.3.3、AC-20 |
| E-12 | **P2** | 320 离线产物抽屉中，导出后的瞬时 Toast 停留在视口中部遮挡「研究档案预览」标题（toast 在抽屉之上，约 2.6s） | 截图 `offline-artifacts-dossier-detail-320x640.png`；`src/ui/app.js` toast 逻辑 | §4.6.2、AC-16 |
| E-13 | **P2** | 320 云端导出前「导出与回放」区信息密度高：`#replaySummary` 长句 6 行 + 缺口折叠 + 两枚整宽按钮；回放/缺口/导出三个动作并列，主按钮与次按钮视觉层级依赖 `primary`，尚可但回放不可展开查看 | 截图 `cloud-pre-export-320x640.png`；实测 `preExport.exportSectionText` 约 500+ 字 | §4.1、§4.4.1 |

---

## 3. 数据、状态与只读契约（实现前先对齐）

### 3.1 导出对象与内容范围（不改后端、不改格式）

| 端 | 文件（固定 3 个，不改名/不增删/不合并） | 内容范围（以现有契约为准） |
|---|---|---|
| 云端 | `research-dossier.md` | 现有研究档案 Markdown + 云端章节（来源计数、检索时间、未解决缺口、降级、模型建议状态与「模型建议（非证据）」声明、回放）；**不复述模型建议正文、草稿引用或未命中假引用**（`docs/cloud-p1/contracts.md` §2.6） |
| 云端 | `run-bundle.json` | 可回放 RunBundle：`mission / session / events / artifacts / evidence / claims / findings / decisions / hashes / limitations / charts / verificationSummary / evidenceSources` |
| 云端 | `cloud-supplement.json` | `schemaVersion: "cloud-p1/0.1"`、`runId / question / mode / degraded / degradeReasons / gaps / retrieval / llm / llmCalls / replay / unresolvedGaps / modelNotice / sources / exportNotice`；模型建议正文/调用记录仅在此留痕并标「模型建议，非证据」 |
| 离线（Harness） | `research-dossier.md`、`run-bundle.json`、`trace.jsonl` | 保持现有离线导出内容与字节不变（`t19a` 固定哈希：fixture 下 `research-dossier.md` `230aca6b…7254`、`run-bundle.json` `05571bf1…d3be`）；`trace.jsonl` 为现有 `buildTraceJsonl()` 输出（含末尾换行） |

- 两端第三文件不同（云端 `cloud-supplement.json`，离线 `trace.jsonl`）是已接受的数据模型差异（T-91 D-02），本规格**不**强行统一文件集合；统一的是文件行结构、元数据、按钮命名、哈希/预览/失败语义。
- 导出前独立复核与闸门规则不变：仅 `status=done` 且无 open blocker 可导出；云端复核失败不落盘、不伪装成功；离线 `exportRun()` 与闸门规则不变。
- 导出文件内不得出现：模型 Key、`Authorization`/请求头、Cookie、匿名会话标识、完整环境变量、原始模型响应、`private/` 内容；沿用现有 `redactor` 与既有契约测试（`tests/unit/t29b-server.test.js`、`tests/redteam/cloud-p1-security.mjs`）。
- 证据搜索/筛选不影响导出：导出始终包含完整运行结果与全部证据卡；确认层必须明示（§4.1）。

### 3.2 元数据来源与一致性（单一事实源）

| 字段 | 云端来源 | 离线来源（Harness） | 显示规则 |
|---|---|---|---|
| 文件名 | `export` 响应 `files` 键 / `snapshot.export.files` 键 | `view.exportData` 的文件键 | 固定顺序：`research-dossier.md`、`run-bundle.json`、第三文件（`cloud-supplement.json` 或 `trace.jsonl`）；等宽字体，完整显示不省略 |
| 导出时间 | `POST /export` 响应与 `snapshot.export.exportedAt`（ISO 8601，服务端时钟） | 打开导出弹窗时记录 `view.exportData.exportedAt`（浏览器本地时钟，仅内存） | 主显示 `YYYY/MM/DD HH:mm:ss`（本地时区，沿用 `fmtTime` 风格）；`title` 与 `data-exported-at` 保留完整 ISO；离线标注为本地生成时间（不写入文件内容） |
| 大小（字节） | `hashes[name].bytes`（服务端 `Buffer.byteLength`） | 对**将要下载的精确字符串**做 UTF-8 字节长度计算（`new TextEncoder().encode(str).length`） | `41,403 B`（千分位逗号，固定 `en-US` 规则，不随系统 locale 变化） |
| 字符数 | `files[name].length`（JS 字符串长度，即 UTF-16 码元数） | 同左：精确下载字符串的 `.length` | `31,192 字符`；不得估算；须与实际下载字符串完全一致 |
| SHA-256 | `hashes[name].sha256`（64 位小写十六进制） | 对精确下载内容的 UTF-8 字节计算 SHA-256（如 `crypto.subtle.digest('SHA-256', bytes)`；若运行环境不可用则用确定性纯 JS 实现；不可用/失败时明确显示不可用，不编造） | 完整 64 位十六进制可见、可选中（`overflow-wrap:anywhere`），同时提供「复制哈希」；禁止只显示截断哈希 |
| 未解决缺口数 | `snapshot.unresolvedGaps` 数组（与 `#exportGaps` 的 `data-gap-count` 同源；**不得**用 `snapshot.export.gaps`（仅检索缺口）冒充） | 离线无云端未解决缺口概念；显示 `bundle.limitations.length` 为「已知局限 N 条」 | 云端统一文案「未解决缺口 N 项」；`#exportMessage`、`#exportGaps[data-gap-count]`、产物页签「上次导出」摘要三处数值必须相等；缺失时显示「不可用」，不得显示 0 |
| 模型建议标注 | `snapshot.llm` / `unresolvedGaps` 中 `type==="仅模型建议"` 条目 / `cloud-supplement.json` 真值 | 离线为 `离线 · 0 模型调用`，无模型建议 | 有则：「模型建议（非证据）：仅作草稿/审稿提示，不进入证据链；明细仅在 cloud-supplement.json 留痕。」无则：「本次未包含模型建议。」不自行编造条数 |
| 降级状态 | `run.degraded`、`run.degradeReasons`、`snapshot.export.degraded` | 不适用（离线确定性演示） | 降级：显示「本次为降级运行（N 项原因）」并列出可读原因；未降级显示「本次未标记降级」 |
| 回放状态 | `snapshot.replay`：`{ status, mode, comparedArtifacts, comparedEvents, comparedClaims, comparedFindings, comparedDecisions, checkpointsChecked, differences[], note }` | ① 运行记录：`dossier.payload.verificationSummary.replay`（完成时记录）；② 用户点击「回放本次运行」后的 `view.replayResult` | 只展示真实字段；`status` 映射：`consistent→回放一致`、`inconsistent→回放不一致`、`failed→回放失败`、`not_checked→回放未检查`；不得用「已通过/已核验」替代 |

- **「上次导出」定义**：仅指**当前页面会话内**最近一次导出（云端：`snapshot.export` + 内存中的导出响应缓存；离线：`view.exportData`）。刷新/重开后不恢复、不伪造历史（现状 `afterReload` 无运行恢复；见 §10 风险 9）。
- **字符数与字节数**：中文多字节导致二者不同（例：41,403 B / 31,192 字符），界面必须分列标注，不得互相替代或四舍五入。
- **离线哈希与下载一致**：哈希、字节数、字符数、预览必须基于同一份字符串：`markdown = data.markdown`；`run-bundle.json = JSON.stringify(data.bundle, null, 2) + "\n"`；`trace.jsonl = buildTraceJsonl()`。下载函数直接写这同一份字符串；禁止另行格式化为不同内容。

### 3.3 只读与内存状态（不写 storage / 不新增 API）

```js
// 云端（仅内存，刷新即清）
state.exportConfirmOpen   // 导出确认弹窗
state.lastExport          // 最近一次 POST /export 响应：{ runId, exportedAt, files, hashes, degraded }（内存缓存，供预览/下载/字符数）
state.exportPreviewFile   // 正在预览的 Markdown 原文（仅 research-dossier.md；null = 关闭）
state.wbReplayOpen        // 产物页签内回放详情展开（默认折叠）

// 离线（仅内存）
view.exportData           // { bundle, markdown, traceJsonl, exportedAt, meta }（新增 meta：每文件 bytes/chars/sha256）
view.exportPreviewOpen    // 现有
view.exportError          // 导出准备/下载失败的弹窗错误态（null = 无）
view.replayResult         // 现有
view.replayTrigger        // 触发回放的按钮（用于回放后回焦）
```

- 不写 `localStorage` / `sessionStorage` / `IndexedDB` / Cookie / URL query / `history.state`；不读取系统偏好；每次走查结束 `storageKeys===0`、URL/history 不变。
- 回放严格只读：不修改 `run` 状态、证据、主张、审稿发现、决定、产物、哈希、事件 `seq` 与时间戳；不新增事件；不触发导出；不写历史；云端不新增「重新回放」接口或按钮。
- 预览严格只读：不修改文件内容、哈希、导出元数据；预览内容来自与下载相同的内存字符串。
- 云端复用现有 `POST /api/runs/:id/export` 与 `GET /api/runs/:id` 返回的 `replay / export / unresolvedGaps`，**不新增/不修改服务端接口与契约**。

---

## 4. 交互规格

### 4.1 云端导出前确认（新增 `#exportConfirmModal`）

**4.1.1 触发与流程**

1. 完成态（`status=done` 且无 open blocker）点击 `#btnCloudExport`（可见文本统一为 `导出研究档案`，保留 `id="btnCloudExport"`）→ 打开确认弹窗 `#exportConfirmModal`，**此时不发任何请求**（`/export` 请求数 0）。
2. 弹窗内点「取消」/ 右上关闭 / `Esc`：关闭弹窗，不发请求，焦点回到 `#btnCloudExport`。
3. 点主按钮 `确认导出`：关闭弹窗 → 按钮禁用 → `#exportSection aria-busy="true"` → `#exportMessage` = `正在导出并复核…` → 发起唯一一次 `POST /api/runs/:id/export`。
4. 未完成/失败/仍有阻断：按钮保持 `disabled`，不打开确认弹窗；不新增其他入口。

**4.1.2 弹窗结构（语义与文案逐字）**

- 容器：`role="dialog" aria-modal="true" aria-labelledby="exportConfirmTitle" aria-describedby="exportConfirmScope"`；打开时 `#app` 设 `inert` + `aria-hidden="true"`，关闭恢复。
- 标题：`确认导出研究档案`
- 副标题（`id="exportConfirmScope"`）：`导出会生成 3 个文件并保存到本次运行；未解决缺口与模型建议标注会随文件公开披露。`
- **导出范围**（3 行，固定顺序）：

| 文件 | 展示文案 |
|---|---|
| `research-dossier.md` | `研究档案 Markdown：问题、证据、分析、草稿、审稿、人工决定，以及云端来源、未解决缺口、降级与回放章节；不复述模型建议正文。` |
| `run-bundle.json` | `可回放 RunBundle：产物、证据、主张、审稿发现、人工决定、哈希、限制与验证摘要。` |
| `cloud-supplement.json` | `云端补充：检索来源、模型调用记录、回放、未解决缺口与降级说明；模型建议仅在此留痕并标注「模型建议，非证据」。` |

- **未解决缺口**：小标题 `未解决缺口（N 项）`（`N` 来自 `clientUnresolvedGaps(snapshot)`；`N=0` 时写 `未发现未解决缺口`）；列表内容与 `#exportGaps` 完全同源（同一数组、同一 `data-gap-id` / 类型 / 文本，最多 200px 内滚，或展开全部）；说明：`以下缺口会在导出中公开披露，不会被隐藏或改写。`
- **模型建议**：若存在 `type==="仅模型建议"` 的缺口或 `snapshot.llm.advisory`：`模型建议（非证据）：仅作草稿/审稿提示，不进入证据链；明细仅在 cloud-supplement.json 留痕。` 否则：`本次未包含模型建议。`
- **降级**：`run.degraded===true` → `本次为降级运行（N 项原因）；降级说明会随导出披露。` 并列出可读原因；否则 `本次未标记降级。`
- **范围与复核说明**（小字）：`导出包含完整运行结果与全部证据卡，不受当前证据筛选影响；导出前会独立复核运行日志、主张与溯源，复核失败则不落盘。`
- **按钮**：`确认导出`（primary）、`取消`（default）、右上角关闭按钮（`aria-label="关闭导出确认"`）。不提供「隐藏缺口」「不导出某文件」等假选项（导出集合固定）。

**4.1.3 焦点与键盘**

- 打开后焦点落在 `取消`（避免误按回车直接落盘）；`Tab`/`Shift+Tab` 在弹窗内循环（关闭 → 取消 → 确认），`Esc` 关闭；关闭后焦点回 `#btnCloudExport`。
- 禁用「确认导出」的时机仅限请求中（弹窗已关闭，不适用）；无假进度条、无百分比。

### 4.2 云端导出中 / 失败 / 成功

**4.2.1 加载（进行中）**

- `#btnCloudExport.disabled=true`；`#exportSection` `aria-busy="true"`；`#exportMessage`（`role="status" aria-live="polite"`）文本 `正在导出并复核…`；重复点击被禁用与内存 `busy` 双重拦截，只发一次请求。
- 可保留上一次成功的文件卡与「上次导出」摘要（若存在），不显示假文件行/假哈希/假百分比。

**4.2.2 失败**

- 错误块 `#exportError`（`role="alert"`，位于 `#exportSection` 操作行下方）：
  - 网络错误：`导出失败：网络错误，未生成文件。请检查连接后重试。`
  - 业务/HTTP 错误：`导出失败：<code> — <message>`（沿用现有错误映射，例如 `NOT_DONE` / `OPEN_BLOCKER` / `EXPORT_BLOCKED` / `RUN_BUSY` / `HTTP_5xx`；消息取服务端 `error.message`，不得回显堆栈、Key、Cookie、内部路径）。
- 失败时：`aria-busy="false"`；按钮恢复可用；不自动打开产物页签；不改变 `#wbArtifactsCount`；若此前已有导出，保留原文件卡与摘要不变；不出现「导出完成」文案或成功 Toast；`#exportMessage` 清空（避免重复播报）。
- 错误块内含 `重试导出` 按钮（`data-retry-export`）：点击重新打开 `#exportConfirmModal`（每次落盘前仍须确认）；焦点保持在 `#btnCloudExport` 或由 `role=alert` 播报，关闭重试不丢焦点到 `body`。

**4.2.3 成功**

- 关闭错误块（`#exportError` 清空/隐藏）；`aria-busy="false"`；按钮恢复可用。
- `#exportMessage`：`导出完成：<YYYY/MM/DD HH:mm:ss>（未解决缺口 N 项，来源/降级见补充文件<；本次为降级运行>）`（沿用现有格式与 `N = clientUnresolvedGaps(snapshot).length`）。
- 将响应缓存到 `state.lastExport`（含 `files / hashes / exportedAt / degraded` 与 `runId`）；渲染产物页签并自动打开「产物」页签（`openWorkbench('artifacts')`，保留 T-91：内嵌桌面不抢焦点，覆盖式/抽屉聚焦 `#btnWbClose`）；`#wbArtifactsCount` 立即为 `3`；`#wbSub` 为 `档案已生成`。
- `#exportMessage` 的 live region 播报成功；另在 `#announcer` 播报 `导出完成，已在产物页签显示 3 个文件`（不抢焦点）。

### 4.3 云端产物页签（导出后）

**4.3.1 结构与顺序（`#wbPaneArtifacts` 内）**

1. 面板头（现有）：`导出文件` + `导出前复核 · 哈希登记`。
2. `#exportSummaryBar`（「上次导出」摘要，`snapshot.export` 存在时显示）：
   - 文本：`上次导出：<YYYY/MM/DD HH:mm:ss> · 3 个文件 · 未解决缺口 N 项< · 含降级说明>`。
   - `data-exported-at="<ISO>"`、`data-gap-count="<N>"`、`data-file-count="3"`；`N` 与 `#exportGaps[data-gap-count]` 相等；`unknown/unavailable` 时显示 `未解决缺口数不可用`。
   - 若 `snapshot.export.degraded` 为真，显示 `含降级说明`；不显示「全部通过」等表述。
   - 不再把 `上次导出：…` 段落插入 `#exportFiles` 内（避免与文件卡混排、重复或永不显示）。
3. `#wbReplayBox`（只读回放记录，见 §4.4.1）。
4. `#exportFiles` 文件卡（3 张，固定顺序 `research-dossier.md` → `run-bundle.json` → `cloud-supplement.json`）。
5. 导出前/未导出时显示 `#artifactsEmptyHint`（见 §4.3.3），不显示摘要与文件卡。

**4.3.2 文件卡结构（每张 `.export-file`）**

| 区域 | 内容 | 规格 |
|---|---|---|
| 文件名 `.ef-name` | `research-dossier.md` 等 | 等宽 700；`overflow-wrap:anywhere; word-break:break-word`；完整显示，不省略；超长文件名（>28 字符）允许换行，不撑破卡片 |
| 事实行 `.ef-facts` | `导出时间 2026/12/21 16:00:51` · `大小 41,403 B` · `字符数 31,192 字符` | 12px 左右；可换行（每项 `white-space:nowrap` 或整体 `overflow-wrap:anywhere`）；320 可分行显示，不截断数值 |
| 哈希行 `.ef-hash` | `SHA-256 <64 hex>`（完整） | 等宽 10.5–11px；`overflow-wrap:anywhere; word-break:break-all`；可选中复制；完整 64 hex 必须在文本中（`title` 不能作为唯一载体）；320 允许折成 2–3 行且不拆出卡片 |
| 操作行 `.ef-actions` | `预览`（仅 `research-dossier.md`，`data-preview-file="research-dossier.md"`，`aria-label="预览 Markdown 原文：research-dossier.md"`）+ `复制哈希`（`data-copy-hash="<name>"`，`aria-label="复制 SHA-256 哈希：<name>"`）+ `下载 <name>`（现有类与行为，`aria-label="下载 <name>"`） | 按钮可换行；≤420px 高度 ≥40px，间距 ≥8px；1440/1024 桌面可保持 32px 紧凑高度（沿用现有 `.wb-pane .export-file .btn`）；长按钮文本不得裁切 |
| 复制反馈 | 成功：按钮文字临时变 `已复制`（2s 后恢复 `复制哈希`），`#announcer` 播报 `已复制 <name> 的 SHA-256 哈希`，焦点留在复制按钮 | 失败：按钮文字 `复制失败` + 卡片内错误提示 `复制失败，请手动选择上方哈希复制`（`role="status"`）并展开只读文本区（含完整哈希可全选）；**不得**静默失败或显示「已复制」 |
| 预览行为 | 见 §4.3.5 | 仅 `research-dossier.md` 提供原文预览；其余文件只提供复制哈希与下载（预览按钮不存在，不显示禁用假按钮） |

- 文件卡由 `state.lastExport` 渲染；若 `snapshot.export` 存在但内存缓存缺失（未来恢复场景，当前不出现）：仅渲染摘要元数据行（名字/大小/哈希/时间）并禁用预览与下载，提示 `需重新导出后预览或下载`；不伪造内容。
- 下载：继续用 `downloadTextFile(name, state.lastExport.files[name])`，Blob 内容与预览/字符数/哈希同源；下载按钮不在完成后消失或禁用。

**4.3.3 空态（`#artifactsEmptyHint`）**

| 状态 | 文案 |
|---|---|
| 未运行 / 运行中 / 等待人工闸门（拉取/失败除外） | `尚未导出。完成人工闸门后，在「导出与回放」中确认导出 research-dossier.md / run-bundle.json / cloud-supplement.json。`（保留 T-91 词根，补「确认」） |
| 已完成但尚未导出（`status=done && !snapshot.export`） | `尚未导出。在「导出与回放」中确认导出后，research-dossier.md / run-bundle.json / cloud-supplement.json 会显示在这里，可预览 Markdown 原文并复制完整 SHA-256 哈希。` |
| 运行失败且 `INSUFFICIENT_EVIDENCE` | 保持 T-91 失败态文案（不新增假导出） |
| 已导出 | 隐藏 `#artifactsEmptyHint`；显示摘要 + 回放块 + 3 张文件卡 |

**4.3.4 320 / 1024 布局**

- 320：产物抽屉宽 294.4px（T-91 `min(360px,92vw)`）；卡片内边距 10px；事实行分行；完整哈希折行；操作按钮整行或两列换行且 ≥40px 高；`docOverflow<=0`；无横向滚动条；`close` 按钮 40×40（保持 T-91）。
- 1024：覆盖式抽屉 360px（T-91）；卡片单列；不挤压主区；`#wbResizer` 不存在/隐藏（T-91 保持）。
- 1440：内嵌 348px（可调宽 300–560，T-91）；宽度变化时卡片文本重排，不丢焦点、不清空回放/预览状态；调宽到 300 仍不溢出。

**4.3.5 Markdown 原文预览（`#exportPreviewModal`，仅云端 research-dossier.md）**

- 点击文件卡 `预览` 打开只读弹窗：`role="dialog" aria-modal="true" aria-labelledby="exportPreviewTitle" aria-describedby="exportPreviewMeta"`；`#app` `inert` + `aria-hidden="true"`。
- 标题 `Markdown 原文预览（只读）`；副标题（`#exportPreviewMeta`）：`research-dossier.md · 共 31,192 字符 · 纯文本显示：不执行 HTML，不加载外部链接、图片或字体。`
- 正文：单个 `<pre id="exportPreviewText" tabindex="0" aria-label="Markdown 原文预览：research-dossier.md（只读）">`，内容以 `textContent`（或 `createTextNode`）写入**精确导出字符串**；**禁止** `innerHTML`、Markdown 解析为 HTML、链接自动识别、`<img>/<script>/<iframe>`、外部字体/CSS/图片；URL 保留为普通文本、不可点击。
- 样式：`white-space: pre-wrap; overflow-wrap:anywhere; word-break:break-word; font-family: var(--mono); font-size: 12px; line-height: 1.55; color: #3F3F46; background: #FFFFFF; border: 1px solid var(--border); border-radius: 9px; padding: 8px 12px; max-height: min(68vh, 560px); overflow: auto;` 320 下 `max-height: min(56vh, 360px)`；`tabindex=0` 支持键盘滚动；不产生横向溢出。
- 大导出边界：`chars > 200000` 时，弹窗内正文前显示常驻说明（`role="note"`）：`文件较大（共 <X> 字符），预览仅显示前 200,000 字符；完整内容请下载原文件。` 预览只渲染前 200,000 字符；**下载、字符数、SHA-256 仍按完整文件**，不截断、不改哈希。`chars <= 200000` 时显示全部原文。
- 打开/关闭：打开后焦点移到 `#exportPreviewText`；`Tab` 在弹窗内循环（关闭按钮 ↔ pre）；`Esc` 或 `关闭` 按钮关闭；关闭后焦点回到触发的 `预览` 按钮；打开/关闭不改变页签、筛选、搜索词、`#wbPanel.scrollTop`、导出数据或哈希；不发起网络请求。
- 内容缺失（无内存缓存）：`预览` 禁用并带 `title` 说明，不打开空弹窗。

### 4.4 回放与定位（只读；与当前运行状态区分）

**4.4.1 云端：只读回放记录 + 定位（不新增重跑）**

- 位置：产物页签内 `#wbReplayBox`（位于摘要条之后、文件卡之前）；`#exportSection` 保留现有 `#replayChip` 与 `#replaySummary`（既有 smoke 断言依赖 `回放一致` 与计数文本，保持），并在操作行增加次按钮 `查看回放记录`（`data-open-replay`）：点击打开工作台「产物」页签并聚焦 `#wbReplayBox` 的详情切换按钮；不新增 `/replay` API。
- 结构：
  - 标题行：`回放记录（只读）` + 状态徽标（`回放一致` / `回放不一致` / `回放失败` / `回放未检查`，文本取自 `snapshot.replay.status`，不得扩展为「已通过/已核验」）。
  - 摘要行：`对比产物 12 · 事件 56 · 主张 10 · 发现 3 · 决定 3 · 检查点 12`（全部取自 `snapshot.replay` 真实字段；缺失字段显示 `—`，不补 0 冒充真值）。
  - 说明行：`由服务端在完成时同环境复算并持久化；只读，不会修改当前运行的证据、主张、决定或导出。` + 若 `replay.note` 存在则原样展示（如「不含模型建议」）。
  - 详情切换按钮 `查看回放详情` / `收起回放详情`（`aria-expanded`、`aria-controls="wbReplayDetail"`）：展开显示 `运行 ID`、`完成时间`、`引擎版本`、`回放模式`（`same_environment→同环境确定性回放`，其他原样中文/`—`）、`回放说明`、差异列表（`differences` 最多显示前 8 条 `path`；超出写 `另有 X 处差异，详见 run-bundle.json / cloud-supplement.json`；为空时 `未发现差异`）；`status=not_checked` 时不渲染差异列表，显示 `回放未检查（运行尚未完成或未生成回放校验）`。
  - 定位操作行（始终可见，不依赖详情展开）：`查看运行轨迹`、`查看证据（N）`（`N = snapshot.evidenceCards.length`）、`查看主张（M）`（`M = snapshot.claims.length`）。
- 只读/状态区分规则：
  - 标题必须含 `只读`；徽标词只用 `回放…`，不复用当前运行徽标（`已完成/运行中/等待人工`）；不显示「正在回放 / 重新运行中 / 进度」或任何百分比。
  - 不提供云端「重新回放」按钮（现有服务端只在完成/决定时计算并持久化 `replay`，不新增假重跑）。
  - 打开回放详情、切换定位、预览、复制哈希均不修改 `state.snapshot`、`run.status`、`replay`、`export`、证据/主张/决定，不触发导出或任何写请求。
- 定位行为（从产物页签出发，全部只读，不伪造目标）：
  - `查看运行轨迹`：切到 `trace` 页签（`#wbTabTrace aria-selected="true" tabindex="0"`，其余 `false/-1`，`#wbPanel aria-labelledby="wbTabTrace"`，`#wbPanel.scrollTop=0`，`#wbPaneTrace.hidden=false`）；焦点移到选中页签；`#announcer` 播报 `已定位到运行轨迹`。覆盖式/抽屉保持打开。
  - `查看证据（N）`：切到 `evidence` 页签；**保留** T-90 搜索词、类别与相关度筛选及计数显示（不重置）；焦点移到 `#wbTabEvidence`；播报 `已定位到证据卡（N 张）`。
  - `查看主张（M）`：若当前为覆盖式/抽屉（≤1199）先按 T-91 关闭工作台并解除背景 inert/遮罩；随后将 `#main` 滚动到 `#gateClaims`，展开 `[data-gate-fold="claim"]`（`open=true`），聚焦第一个 `#claimsList .claim-item`（`tabindex="-1"`），`#announcer` 播报 `已定位到主张列表（M 条）`；内嵌桌面（≥1200）保持工作台打开仅滚动/聚焦主区；不得改动主张文本/核验状态，不新增「全部通过」暗示。
  - 所有定位完成后焦点不得落到 `document.body`；`docOverflow<=0`；320 下关闭抽屉后 `#center`/`#sidebar` 解除 `inert` 且遮罩隐藏。

**4.4.2 离线：回放（只读重放）**

- 入口与位置：
  - 保留现有「运行轨迹」页签中的 `[data-replay]` 按钮（文本 `回放本次运行`、`.replay-box` 结构、结果文本以 `回放一致：` 开头，保证既有 harness/release 断言与截图可读）。
  - 在产物页签顶部新增 `#wbReplayBox`（同一 `.replay-box` 视觉，标题 `回放记录（只读）`）：显示 ① 运行记录中的回放状态（取自 `dossier.payload.verificationSummary.replay`，若档案未生成显示 `回放未检查`）与 `运行 ID / 引擎版本 / 对比产物 N / 事件 N`（真实字段，缺失显示 `—`）；② 用户触发的回放结果（`view.replayResult`，与轨迹页签同一结果、同一函数，换行显示 `回放结果（只读）：…` 或沿用结果行 + 上方小标题 `只读回放结果`）；③ 操作行：`回放本次运行`（`data-replay="artifacts"`，与轨迹页签同一动作；运行中 / 无事件时禁用）、`查看运行轨迹`、`查看证据`、`查看主张`。
- 回放动作（`runReplay()`，保持只读）：
  - 触发后只重算并写 `view.replayResult`；不修改 `view.runtime` 当前快照（实测回放前后 `statusChip`、`progressText` 不变）、不追加事件、不改当前选中页签；`view.replayTrigger` 记录触发按钮，`renderWorkbench()` 后用相同 `data-replay` 上下文恢复焦点到触发按钮（保持实测“焦点留在回放按钮”）。
  - 结果行容器加 `role="status" aria-live="polite" aria-atomic="true"`，播报一致/不一致/失败；保留现有结果文案开头（`回放一致：12 个产物的规范化 payload 与 hash 一致；58 条 SessionEvent 序列一致（engine=…）。`），并把技术词放进可折叠「技术详情」或保留现有行（不删改既有断言）；不一致时显示 `回放不一致：发现 N 处差异（…）`（最多 8 条路径，超出写 `另有 X 处`）；失败显示 `回放失败：<原因>`；不得在失败/不一致时显示「回放一致」或绿色状态。
  - 一个字面区分：「回放结果（只读）」只是本次运行的复算记录，不替代当前运行状态徽标；回放期间不显示假进度条/假百分比；若未来耗时超过 200ms，仅在按钮上显示 `正在回放…` 并禁用，完成立即恢复。
- 定位行为（同 §4.4.1 语义，离线实现）：
  - `查看运行轨迹`：`view.wbTab='trace'` → `renderWorkbench()` → 焦点选中页签，`#wbPanel.scrollTop=0`，播报 `已定位到运行轨迹`；抽屉（≤1023）保持打开。
  - `查看证据`：`view.wbTab='evidence'`、`view.evidenceView='evidences'` → 渲染并渲染流，焦点 `#wbtab-evidence`，播报 `已定位到证据卡（N 张）`。
  - `查看主张`：`view.wbTab='evidence'`、`view.evidenceView='claims'`；若有主张：若当前 `view.selectedClaim` 不存在则取第一条主张（真实数据 `claims[0]`），渲染后滚动到 `#wbPanel [data-claim="<id>"]` 并聚焦/高亮；无主张时显示空态 `主张尚未生成。`，不伪造目标；播报 `已定位到主张（M 条）`。
- 不新增 storage、不联网、不回写历史；legacy 构建不出现上述新增（见 §4.5.5）。

**4.4.3 离线：产物详情与真实引用定位**

- 研究档案（dossier）及各产物详情保持现有 `产出 Agent / 工具 / 输入引用 / 版本` 与档案预览（不删改既有字段与 T-19A 预览）。
- `输入引用`（`sourceIds`）按真实存在性渲染：
  - 若 ID 命中当前运行证据卡（`evidenceCards()` 中存在 `id`）→ 渲染为按钮（`.link-btn`，`data-goto-wb-evidence="<id>"`，`aria-label="查看证据卡：<id>"`）；点击后切到证据页签 `evidenceView='evidences'`，滚动到对应 `data-evidence-id` 卡片（为其加临时 `id`/`tabindex="-1"` 与高亮类，约 1.6s 后移除高亮），聚焦该卡并播报 `已定位到证据卡 <id>`。
  - 若 ID 命中当前运行主张（`claims` 中存在 `id`）→ 复用既有 `data-jump-claim="<id>"` / `selectClaim()`。
  - 若 ID 命中当前运行产物（`latestArtifact` 之外的历史产物 `art-*`）→ 按钮 `data-artifact="<key>"`（仅当能映射到现有 7 类产物行）；不能映射或 ID 不存在时保持纯文本，不伪造链接/不报错。
  - 未命中任何真实对象的 ID（如历史版本 ID 不在当前快照）：保持纯文本原样展示，不加可点击样式。
- 版本行/当前产物已有自己的详情；不新增“跳转到导出文件”等假入口。

### 4.5 离线导出弹窗（仅 Harness；legacy 不变）

**4.5.1 入口与前置**

- `#finalizeCard [data-export]` 或 `#alertSlot [data-export]` 打开 `#exportModal`（现有）；仅 `ready/done` 且无阻断可打开；仍有阻断时保持既有 Toast `仍有阻断项未处理，暂不能定稿导出`，不打开弹窗、不生成假文件。
- 打开时在 `view.exportData` 一次生成并冻结：`markdown`、`traceJsonl`、`bundle`（保持现有序列化）、`exportedAt`（ISO，本地时钟）、`meta`（每文件 `bytes/chars/sha256`；SHA-256 计算中先置 `null`）。
- 文件内容与现有导出逐字节一致；不新增/删减文件，不改 `downloadTextFile` 写入内容。

**4.5.2 弹窗结构与文案（与云端统一语言）**

- 头部保持：标题 `研究档案已生成`；副标题 `以下文件由本地运行时生成，点击按钮即可下载。`；关闭按钮 `aria-label="关闭导出清单"`（若 320 触控需要可增到 40×40，不改 aria）。
- 新增「导出范围」摘要块（`#exportScopeSummary`，位于副标题后、预览开关前）：
  - `本次导出 3 个文件：research-dossier.md、run-bundle.json、trace.jsonl；文件仅由本地运行时生成，不上传、不写浏览器存储。`
  - `运行 ID <runId> · 引擎 <engineVersion> · 导出时间 <YYYY/MM/DD HH:mm:ss>（本地）`
  - 局限与模型：`已知局限 N 条（随档案披露）`（`N = (bundle.limitations || []).length`，0 时写 `已知局限 0 条`）；`本次不含模型建议（离线 · 0 模型调用）。`（离线确实 0 模型调用才显示）
- 文件清单 `.manifest`（保留 `<ul class="manifest">` 与 3 个 `<li>` 结构，供既有选择器/测试；桌面 3 列网格保持）每行包含：
  - `.m-name` 文件名（完整显示，可折行）；`.m-desc` 现有说明（`research-dossier.md` / `run-bundle.json` / `trace.jsonl` 的现有文案与 `真实导出` 标签保留）；
  - `.m-facts`：`<bytes> B · <chars> 字符 · 导出时间 <time>`（每文件同一导出时间）；
  - `.m-hash`：`SHA-256 <64 hex>`（完整、等宽、`overflow-wrap:anywhere`，可选中）；
  - `.m-actions`：`复制哈希`（`data-copy-hash="<name>"`，`aria-label="复制 SHA-256 哈希：<name>"`）+ `下载 <name>`（`data-download` 保留；可见文本统一为 `下载 research-dossier.md` / `下载 run-bundle.json` / `下载 trace.jsonl`）。
  - 预览：`research-dossier.md` 的原文预览由顶部 `#btnTogglePreview` 控制（见 §4.5.3）；`run-bundle.json` / `trace.jsonl` 不提供原文预览、不显示禁用假按钮。
- 复核清单 `#exportReview`、档案预览（`renderDossierPreviewHTML`）、技术详情（含 `schemaVersion` / `engine` / RunBundle 字段清单）：保留现有内容与层级，不删除。
- 底部动作（`.modal-foot`）：保持 3 个下载按钮 + `关闭`（`#btnCloseModal2`）；顺序、`data-download` 不丢；可见文本改为 `下载 research-dossier.md` / `下载 run-bundle.json` / `下载 trace.jsonl`。旧文案 `导出 Markdown 档案` 等仅在 legacy 保留。

**4.5.3 Markdown 原文预览（统一命名）**

- `#btnTogglePreview` 保留 id、`aria-expanded`、`aria-controls="exportPreviewBox"`；可见文案统一为 `预览` ↔ `收起预览`；`aria-label` 为 `预览 Markdown 原文：research-dossier.md` ↔ `收起 Markdown 原文预览：research-dossier.md`。
- 展开后 `#exportPreviewBox` 内显示说明 `Markdown 原文预览（只读） · 共 34,650 字符 · 纯文本显示：不执行 HTML，不加载外部链接、图片或字体。` + `<pre id="exportPreview" tabindex="0" aria-label="Markdown 原文预览：research-dossier.md（只读）">`（以 `esc()`/`textContent` 写入精确 `data.markdown`；`children.length===0`、无 `<a>/<script>/<iframe>/<img>`；不联网）。
- 大导出：`chars > 200000` 时同上显示 `文件较大（共 X 字符），预览仅显示前 200,000 字符；完整内容请下载原文件。` 且只渲染前 200,000 字符；下载/哈希/字符数仍按完整文件；≤200,000 显示全部。
- 焦点：点击开关后焦点留在 `#btnTogglePreview`；`pre` 可聚焦滚动（`tabindex=0`）；关闭弹窗后焦点回到触发导出按钮（现有逻辑保持）。
- 不新增「复制全文」等假功能；不把 Markdown 渲染成 HTML 页面。

**4.5.4 加载 / 失败 / 下载反馈**

- 加载：若哈希计算为异步（`crypto.subtle`），弹窗清单 `aria-busy="true"`、下载/复制按钮禁用、哈希位置显示 `正在计算…`；全部就绪后 `aria-busy="false"`、按钮恢复；无假百分比。同步计算可无可见加载态，但仍需正确设置 `aria-busy="false"`。
- 导出准备失败（`exportRun()` 抛错等）：打开/保持 `#exportModal` 错误态（或等价对话框）：标题 `导出失败`，错误块 `role="alert"` 文案 `导出失败：<可读原因>`（不显示堆栈/内部对象），不渲染文件清单/下载按钮/假哈希；按钮 `重试`（重新调用导出准备并回到正常弹窗）与 `关闭`；焦点落 `重试`；关闭回焦触发按钮；不显示成功 Toast。
- 下载失败：`downloadTextFile` 抛错或不可用 → 弹窗内 `#exportDownloadError`（`role="alert"`）`下载失败：无法创建下载文件，请重试。`，保持弹窗打开；不显示 `已导出…` Toast；再次点击可重试。
- 下载成功：保持现有 Toast `已导出 Markdown 档案` 等（harness 可统一为 `已下载 research-dossier.md`？**否**：保留现有成功 Toast 文案，避免无必要契约变更；仅按钮命名统一为 `下载 <name>`）。
- 哈希失败：该文件哈希位置显示 `哈希暂不可用（不影响下载）`，`复制哈希` 禁用并带 `aria-describedby` 说明；不显示假哈希、不阻塞下载。
- 320 Toast 避让：`#exportModal:not([hidden]) ~ .toast` 在 ≤420px 改为顶部 `top:10px; bottom:auto`（与桌面一致）或任何不覆盖弹窗头部/底部按钮的位置；AC 断言 Toast 与 `.modal-foot`、弹窗按钮无矩形交叠。
- 产物抽屉内可加导出后的瞬时 Toast 避让：抽屉打开（`#workbench.open`）时 Toast 不遮挡 `#wbPanel` 内标题/操作（固定在顶部或选择 `pointer-events:none` 且不覆盖主要操作；桌面/抽屉一致）。不改 legacy。

**4.5.5 legacy 不变（硬约束）**

- `release/study-agent.html` 必须保持逐字节不变（sha256 仍为 `39c4d3fc…13ba`）；legacy 的导出弹窗文案/按钮/结构/行为完全不改（`导出 Markdown 档案`、`展开 Markdown 原文预览` 等保持；`g1-ui-chrome.redteam.mjs` 针对 legacy 的断言不得删改）。
- 实现仅在 Harness 构建生效：例如在 `src/ui/harness.js`（仅 harness 追加的脚本）增强，或在 `src/ui/app.js` 以 harness 独有标记（`#btnHarnessCmd` / 仅 harness 存在的节点 / 构建注入标记）分支；禁止用全局改动顺带改变 legacy 输出。`src/ui/template.html`（legacy）不新增节点；新节点/新样式放 harness 模板或由 `harness.js` 运行时注入。

### 4.6 状态矩阵（空 / 加载 / 失败 / 降级 / 长文件名 / 大导出）

| 状态 | 云端目标 | 离线 Harness 目标 |
|---|---|---|
| 空（未运行 / 运行中 / 闸门等待） | 产物页签显示 §4.3.3 空态；计数 0；导出按钮禁用（未完成）；无假文件 | 产物页签保持 T-91 的 7 行占位 + 顶部提示；档案行禁用「待定稿」；不能打开导出弹窗 |
| 空（已完成未导出） | 产物空态改为 §4.3.3「已完成但尚未导出」文案；导出区按钮可用；回放块仅在导出后出现（或导出前也在导出区，不重复） | ready 态定稿卡/提示条显示「导出研究档案」；产物「档案」行仍未生成（`— 待定稿`） |
| 加载 | 确认后按钮禁用、`aria-busy="true"`、`正在导出并复核…`；不可重复提交；无假进度 | 打开弹窗生成 `exportData`；若异步哈希：清单 `aria-busy` + 按钮禁用 + `正在计算…`；无假进度 |
| 失败 | 错误块 `role=alert` `导出失败：…` + `重试导出`（重开确认弹窗）；保留旧导出卡；不改变产物计数；无成功文案 | 弹窗错误态 `导出失败：…` + `重试` + `关闭`；无文件清单/下载；下载失败行内提示；不伪装成功 |
| 降级 | `run.degraded=true`：确认弹窗显示「本次为降级运行（N 项原因）」；导出完成消息带 `本次为降级运行`；摘要条带 `含降级说明`；导出文件仍 3 个 | 不适用（离线无降级状态）；不编造降级 |
| 模型建议（云端） | 有：确认弹窗与产物页签摘要提示「模型建议（非证据）」；无：明确写「本次未包含模型建议」；正文仅在 supplement 留痕 | 明确写「本次不含模型建议（离线 · 0 模型调用）」 |
| 长文件名（>28 字符，合成单测） | 文件卡名字 `overflow-wrap:anywhere` 完整换行；按钮不溢出；`docOverflow<=0`；`scrollWidth<=clientWidth+1` | 同一规则适用于 `.manifest .m-name`；长路径不撑破 3 列网格/320 单列 |
| 大导出（>200,000 字符，合成单测） | 预览显示前 200,000 字符 + 明确说明；下载/字符数/SHA-256 按完整内容；预览容器内部滚动；不卡死 | 同一阈值与说明；`#exportPreview` 内部滚动；下载字节与哈希按完整文件 |
| 320 移动 | 产物抽屉 294.4；事实行换行；完整哈希折行；按钮 ≥40px；确认/预览弹窗不溢出、底部按钮可见；Toast 不遮操作 | 弹窗 304×624 内；底部 4 按钮完整可见且 ≥40px；Toast 不遮 footer；预览框内部滚动；抽屉内 Toast 不遮关键操作 |

### 4.7 aria / focus / 键盘 / reduced-motion

- 场所语义：新增弹窗均 `role="dialog" aria-modal="true"` + `aria-labelledby`/`aria-describedby`；打开时背景（云端 `#app`；离线现有 `#app`）`inert` + `aria-hidden="true"`，关闭恢复；关闭后背景无残留 `inert`。
- 焦点陷阱：Tab / Shift+Tab 在弹窗内循环；初始焦点按各弹窗规定（确认弹窗→`取消`；预览→`#exportPreviewText`；离线错误→`重试`）；`Esc` 关闭；关闭回焦触发按钮；任何操作后焦点不落到 `body`。
- 焦点可见：`:focus-visible` 轮廓 2px 实色 `#18181B`（offset 2px），不依赖颜色；遮罩/弹窗内按钮不改 token。
- 页签/定位：遵守 T-91 §4.2（roving tabindex、`aria-selected`、`#wbPanel aria-labelledby`、`scrollTop=0`）；返回路径不破坏 T-90 交叉定位返回条与高亮。
- 复制：按钮保持可聚焦（不改 `disabled`）；成功/失败均通过 `#announcer`/`role=status` 播报；手动复制回退区可键盘全选（只读 `input`/`textarea` 或可选 `<code>`）。
- 触控：≤420px 新按钮高度 ≥40px、间距 ≥8px；关闭按钮 ≥40×40；`touch-action` 不阻断弹窗滚动。
- `prefers-reduced-motion: reduce`：新增弹窗/遮罩/预览/文件卡/Toast 的 `transition`/`animation` 置 `none !important`，打开与关闭即时呈现（不依赖动画完成事件）；现有 T-91 规则不回归。
- 320 键盘：确认/预览/离线弹窗在 320 可完整 Tab 到所有按钮，`.modal-body` 滚动时焦点不丢；`Esc` 关闭后回焦对应触发按钮（在视口内并滚动到可见）。

### 4.8 统一文案与按钮字典（两端 Harness）

| 动作 / 元素 | 云端 | 离线 Harness | 说明 |
|---|---|---|---|
| 导出触发 | `导出研究档案`（`#btnCloudExport`） | `导出研究档案`（现有 `[data-export]`，不变） | 云端原「导出研究档案 / RunBundle / 云端补充」改为短名，范围移入确认弹窗；离线不改触发 |
| 导出前确认 | 弹窗标题 `确认导出研究档案`，按钮 `确认导出` / `取消` | 弹窗即复核（无第二次确认）；范围摘要块 `本次导出 3 个文件…` | 离线打开弹窗不落盘，只有点击下载才写文件 |
| 导出中 | `正在导出并复核…` | `正在计算…`（仅异步哈希时） | 无假进度 |
| 导出成功（云端） | `导出完成：<时间>（未解决缺口 N 项，来源/降级见补充文件…）` | 文件下载成功 Toast 保持现有 `已导出 …` | 不新增假成功 |
| 上次导出 | `上次导出：<时间> · 3 个文件 · 未解决缺口 N 项[ · 含降级说明]` | `本次导出（会话内）：<时间> · 3 个文件` | 仅会话内，不伪造历史 |
| 文件元数据 | `导出时间 … · 大小 41,403 B · 字符数 31,192 字符` | 同格式 | 固定千分位与 `B` / `字符` |
| 哈希 | `SHA-256 <64 hex>` | 同 | 完整可见、可选中 |
| 复制 | `复制哈希` → `已复制` / `复制失败` | 同 | 失败给出手动复制回退 |
| 预览 | 按钮 `预览`；弹窗标题 `Markdown 原文预览（只读）`；开关 `收起预览` 不适用（弹窗） | 按钮 `预览` ↔ `收起预览`；区域标题 `Markdown 原文预览（只读）` | 仅 `research-dossier.md`；纯文本 |
| 下载 | `下载 research-dossier.md` / `下载 run-bundle.json` / `下载 cloud-supplement.json` | `下载 research-dossier.md` / `下载 run-bundle.json` / `下载 trace.jsonl` | 离线替换旧「导出 Markdown 档案」等（仅 Harness） |
| 关闭 | `关闭` / 关闭按钮 `aria-label="关闭…"` | `关闭`（现有 `#btnCloseModal2`）/ 关闭按钮 `aria-label="关闭导出清单"` | — |
| 失败 | `导出失败：<原因>` + `重试导出` | `导出失败：<原因>` + `重试` | 不显示假成功 |
| 回放块 | `回放记录（只读）` + `回放一致/不一致/失败/未检查` | 标题 `回放记录（只读）`；轨迹页签按钮 `回放本次运行`（不变）；结果行以 `回放一致：`/`回放不一致：`/`回放失败：` 开头 | 只读；不新增云端重跑 |
| 定位 | `查看运行轨迹` / `查看证据（N）` / `查看主张（M）` | 同 | 只读定位，真实目标 |

> 不重命名闸门三动作、导出文件名、阶段名、既有 `#replayChip`/`#replaySummary` 与离线回放结果前缀；不把测试里的既有断言字符串当作可随意修改的文案。

---

## 5. 实现落点（后续工程任务卡参考；本任务不改代码）

| 文件 | 变更要点 | 备注 |
|---|---|---|
| `web/template.html` | `#exportSection` 增确认弹窗 `#exportConfirmModal`、预览弹窗 `#exportPreviewModal`、次按钮 `查看回放记录`、错误块 `#exportError`、`#artifactsEmptyHint` 动态文案容器、`#wbPaneArtifacts` 内 `#exportSummaryBar`/`#wbReplayBox` 容器 | 不新增页签；保留现有 id（`btnCloudExport`/`replayChip`/`replaySummary`/`exportGaps`/`exportMessage`/`exportFiles`/`artifactsEmptyHint`） |
| `web/app.js` | `openExportConfirm`/`confirmExport`/`cancel`；`onExport` 改为确认后 POST；失败/加载态；`renderExportSummary` 从 `snapshot.export` + `unresolvedGaps`；`renderExportFiles` 从 `state.lastExport` 渲染完整哈希/时间/字节/字符 + 复制/预览/下载；`openMarkdownPreview`（`textContent`、200k 截断、焦点回焦）；`renderWbReplayBox`（只读记录 + locator + 详情）；`locateFromReplay`（trace/evidence/claims）；`#announcer` 播报 | 不新增 `innerHTML =`（T-90 红线保持）；不改 `src/`、`server/`、导出格式 |
| `web/styles.css` | `.ef-facts/.ef-hash/.ef-actions`、确认/预览弹窗、回放块、`pre-wrap` 预览、320 ≥40px 触控、长文件名/长哈希换行、reduced-motion、`docOverflow<=0` | 沿用 T-91 token；新增动画全部受 reduced-motion 约束 |
| `src/ui/app.js` | **仅 Harness 生效**的导出弹窗增强：`exportData.meta`（bytes/chars/sha256/exportedAt）、哈希计算、复制哈希、预览统一文案/200k 截断/字符数说明、统一按钮命名 `下载 <name>`、失败态/重试、下载失败反馈、Toast 避让；产物页签 `#wbReplayBox`、locator、`输入引用` 真实 ID 可点击定位；结果行 `aria-live`、焦点恢复 `view.replayTrigger` | legacy 分支逐字保留；不得改导出序列化/pinned 哈希；不写 storage |
| `src/ui/harness.js` / `harness-template.html` / `harness.css` | 可把新节点/增强放在 harness 层；弹窗/清单/预览/回放块/Toast 避让/触控/reduced-motion 样式 | 需确认 Harness 检测方式不依赖加载时序陷阱；不改 `template.html`/`styles.css` 共享默认外观导致 legacy 变化 |
| `tests/unit/*`、`scripts/cloud_ui_smoke.mjs`、`tests/redteam/harness-ui-selftest.mjs` | **先写失败测试**：新增 `cloud-export-confirm-*`、`cloud-export-preview-*`、`cloud-export-copy-hash-*`、`cloud-export-replay-*`、harness 导出弹窗 hash/预览/失败/回放定位断言；更新云导出流程为「点击导出 → 确认」（保留原 `export-three-files-and-gaps-same-count` 断言并扩展，不得删除/弱化）；保留 `t19a` 固定哈希、`g1-ui-chrome` legacy 断言、`release_smoke` 回放前缀与事件数 | 规则/契约变更先写失败测试；现有 `c2-t10c-ui.test.js`/`t28c-highlights.test.js` 的源码级断言需保留 legacy 分支字符串或按契约升级（同步说明） |
| `release/study-agent-cloud.html`、`release/study-agent-harness.html` | 实现任务用 `node scripts/build_cloud.mjs` / `scripts/build_harness.mjs` 重建并更新指纹；`release/study-agent.html` 必须不动 | 本设计任务不改 `release/`、`site/` |

---

## 6. 验收判据（可执行；实现后逐条验证）

> 以下 AC 在**本任务未运行**（本任务只出规格，未改产品代码/测试）。实现任务须先写失败测试，再实现，再按本表在 3 视口 + 两端验证。选择器/数值来自本规格与 §1 实测基线。

### A. 导出前确认（云端）

| ID | 判据（可执行断言） | 端 / 视口 | 验证方式 |
|---|---|---|---|
| AC-01 | 完成态点击 `#btnCloudExport`：出现 `#exportConfirmModal`（`role=dialog`、`aria-modal=true`、`aria-labelledby` 指向标题、`#app` `inert`+`aria-hidden=true`）；**未发起** `POST /api/runs/*/export`（Network 采样 0）；按钮未被禁用；焦点在「取消」；Tab/Shift+Tab 在弹窗内循环；`Esc` 或取消关闭后焦点回 `#btnCloudExport`、`#app` 解除 inert、无请求 | 1440 / 1024 / 320 | CDP 点击 + Network 事件 + DOM/焦点探针 |
| AC-02 | 确认弹窗文本含：`确认导出研究档案`、3 个文件名（`research-dossier.md`/`run-bundle.json`/`cloud-supplement.json`）及各自范围说明、`未解决缺口（3 项）` 且列表 `data-gap-id` 集合与 `#exportGaps` 完全一致、`模型建议（非证据）` 说明（fixture 有 `仅模型建议` 缺口时）、`不受当前证据筛选影响`、`复核失败则不落盘`；不存在可改变导出文件集合的开关/复选项 | 1440 | 文本/DOM 断言（对照 `#exportGaps`） |
| AC-03 | 点「确认导出」：弹窗关闭、`#btnCloudExport.disabled=true`、`#exportSection aria-busy="true"`、`#exportMessage` 为 `正在导出并复核…`；连续触发 3 次点击只产生 1 次 `/export` 请求；成功后 `aria-busy` 移除/false、按钮恢复、`#exportMessage` 以 `导出完成：` 开头且含 `未解决缺口 3 项` | 1440 / 320 | CDP Fetch 挂起注入延迟 + 请求计数 + DOM 探针 |

### B. 云端导出完成后产物页签

| ID | 判据（可执行断言） | 端 / 视口 | 验证方式 |
|---|---|---|---|
| AC-04 | 导出成功自动打开「产物」页签（`#wbTabArtifacts aria-selected=true`、`#wbArtifactsCount==='3'`）；3 张 `.export-file` 顺序为 `research-dossier.md`、`run-bundle.json`、`cloud-supplement.json`；每张卡可见文本包含：格式化导出时间（与 `lastExport.exportedAt` 对应）、`大小 <hashes[name].bytes 千分位> B`、`字符数 <files[name].length 千分位>`、完整 64 位 `hashes[name].sha256`（`card.textContent.includes(fullSha)` 为真）、`复制哈希`、`下载 <name>`；仅 `research-dossier.md` 有 `预览`（`[data-preview-file]`），另两张无预览按钮 | 1440 / 1024 / 320 | 导出响应（`window.__lastExport` 或拦截）与 DOM 全等/包含断言 |
| AC-05 | 点 `复制哈希`：stub `navigator.clipboard.writeText` 成功 → 收到参数 === 该文件完整 64 位十六进制；按钮文字变 `已复制` 后 2s 恢复 `复制哈希`，`#announcer` 文本含 `已复制` 与文件名，焦点仍在复制按钮；stub reject → 不出现 `已复制`，按钮/提示显示 `复制失败` 且卡片内出现含完整哈希的只读手动复制区，`role=status` 播报失败 | 1440；320 | CDP 注入 clipboard stub + 点击 + DOM/焦点断言 |
| AC-06 | 点 `预览`：出现 `#exportPreviewModal`（`role=dialog`、`aria-modal=true`、标题 `Markdown 原文预览（只读）`）；`#exportPreviewText` `children.length===0`、`textContent===files['research-dossier.md']`（逐字符相等）、`querySelectorAll('a,script,iframe,img,link,style').length===0`；`#exportPreviewMeta` 含 `共 31,192 字符`；打开/关闭/滚动期间无新增网络请求、无 `http(s)` 资源加载；`Esc`/关闭后焦点回触发 `预览` 按钮；`#wbPanel.scrollTop` 与选中页签不变；用单测把 `<img src=x onerror=...>`/`<script>` 文本合成进 Markdown，预览仍为文本、DOM 无元素、无执行 | 1440 / 1024 / 320 + 单测 | DOM 等价断言 + Network + 合成单测 |
| AC-07 | `#exportSummaryBar` 文本匹配 `上次导出：<时间> · 3 个文件 · 未解决缺口 3 项`；`data-gap-count` === `#exportGaps[data-gap-count]` === `#exportMessage` 中的缺口数；`data-exported-at` === `snapshot.export.exportedAt`；`snapshot.export.degraded=false` 时不出现 `含降级说明`；关闭再开工作台仍为 3 张卡 + 同摘要；`#exportFiles` 内不出现第二行 `上次导出：…`；降级合成（mock 响应/快照 `degraded=true`）时摘要含 `含降级说明`、`#exportMessage` 含 `本次为降级运行` | 1440 / 1024 / 320 + 单测/合成 | DOM 断言 + 模拟降级 |
| AC-08 | 一致性：导出后 `#wbArtifactsCount` === 卡片数 === `data-file-count`；`#artifactsEmptyHint.hidden===true`；`刷新页面`后为入口态且 `#exportFiles` 空（不伪造历史、不显示过期上次导出）；全程 `localStorage+sessionStorage` 键数 0、URL/`history.length` 不变 | 1440 / 1024 / 320 | DOM/storage/URL 探针 |

### C. 回放记录与定位（云端）

| ID | 判据（可执行断言） | 端 / 视口 | 验证方式 |
|---|---|---|---|
| AC-09 | 产物页签存在 `#wbReplayBox`，标题含 `回放记录（只读）`；状态徽标为 `回放一致`（与 `snapshot.replay.status==='consistent'` 对应）；摘要含 `对比产物 12`、`事件 56`、`主张 10`、`发现 3`、`决定 3`、`检查点 12`（与快照字段一致）；说明含 `只读` 与 `不会修改当前运行`；`note` 含 `不含模型建议`；不存在 `[data-replay]` 重跑按钮与 `正在回放` 文案；`not_checked`/`inconsistent` 合成快照分别显示 `回放未检查`（无差异列表）/`回放不一致` + 差异路径（≤8 条 + 溢出说明） | 1440 / 320 + 单测合成 | DOM 断言 + 合成快照 |
| AC-10 | 定位：`查看运行轨迹` → `trace` 页签选中、`tabindex=0`、`#wbPanel[aria-labelledby="wbTabTrace"]`、`scrollTop===0`、焦点为 `#wbTabTrace`；`查看证据（3）` → `evidence` 页签选中且搜索框保留先前关键词/结果（T-90 AC-23 回归）、焦点为 `#wbTabEvidence`；`查看主张（10）` → `#main` 滚到 `#gateClaims`、`[data-gate-fold="claim"].open===true`、焦点在第一个 `.claim-item`（`tabindex="-1"` 存在）；≤1199 时执行后抽屉关闭、`#scrim` 隐藏、`#center`/`#sidebar` 无 `inert`；焦点不在 `body`；`docOverflow<=0` | 1440 / 1024 / 320 | CDP 点击 + DOM/几何/焦点断言 |
| AC-11 | 只读：打开回放详情、定位、预览、复制前后，`state.snapshot`（run.status、replay、export、claims/findings/decisions 数量、导出文件哈希）不变；无 `/export` 或写请求；`storageKeys===0`；`#wbPanel` 关闭再开仍 3 张卡且哈希一致 | 1440 / 320 | 快照对比 + Network + storage |

### D. 离线导出弹窗（Harness）

| ID | 判据（可执行断言） | 端 / 视口 | 验证方式 |
|---|---|---|---|
| AC-12 | Harness 可定稿后点击导出：弹窗打开（`role=dialog`、`aria-modal=true`、`aria-labelledby=exportTitle`、`#app` inert+aria-hidden、焦点 `#btnCloseModal`）；`#exportScopeSummary` 含 3 个文件名、`不上传`、运行 ID、引擎、导出时间、`已知局限 N 条`、`本次不含模型建议`；每个 `.manifest li` 含：完整 64 位 SHA-256（`textContent.includes(sha)`）、`<bytes> B`、`<chars> 字符`、`导出时间`、`复制哈希`、`下载 <name>`（按钮可见文本为 `下载 research-dossier.md` 等）；三个 SHA-256 与 Node 对**实际下载文件字节**计算的 sha256 完全一致；`bytes===文件字节数`、`chars===文件字符串长度`；下载的 `research-dossier.md`/`run-bundle.json` 内容与现有固定哈希（fixture `230aca6b…` / `05571bf1…`）一致 | 1440 / 1024 / 320 | CDP 下载目录取文件 + Node `crypto.createHash('sha256')` + DOM 断言 |
| AC-13 | 预览开关：按钮文案 `预览` ↔ `收起预览`，`aria-expanded` 同步，`aria-controls="exportPreviewBox"`；展开后 `#exportPreviewBox` 可见、含 `Markdown 原文预览（只读）` 与 `共 34,650 字符`；`#exportPreview` 文本 === `data.markdown`、`children.length===0`、无 `a/script/iframe/img`；开关后焦点仍为 `#btnTogglePreview`；无新增网络请求；合成 250,000 字符 Markdown → 显示截断说明与前 200,000 字符，下载内容仍为完整 250,000 字符且哈希对应完整内容 | 1440 / 1024 / 320 + 单测 | DOM/文本/Network + 合成单测 |
| AC-14 | 卸载后重开（同页面关闭再开弹窗）导出时间/大小/字符数/哈希稳定（不重算变动，哈希相同的同内容）；刷新页面后无 storage/无历史恢复；`storageKeys===0`、`file://` URL 不变 | 1440 | 关闭重开 + reload + storage 探针 |
| AC-15 | 失败：单测/DOM 合成令 `exportRun` 抛错 → 弹窗错误态 `role=alert` 文案以 `导出失败：` 开头、无文件清单/下载按钮/假哈希、按钮 `重试` 与 `关闭`、焦点在 `重试`；点 `重试` 恢复正常弹窗；令 `downloadTextFile` 抛错 → 弹窗内 `下载失败` 提示、不出现 `已导出` Toast；哈希不可用 → 显示 `哈希暂不可用（不影响下载）`、复制按钮 disabled、下载仍可用 | 1440 + 单测 | 注入失败 + DOM 断言 |
| AC-16 | 320 弹窗：`.modal` 矩形在 320×640 内（`left>=0,right<=320,top>=0,bottom<=640`）；`docOverflow<=0`；`.modal-foot` 所有按钮（下载×3 + 关闭）在视口内、可见、高度 ≥40px、任意两按钮矩形不重叠；Toast 与 `.modal-foot`/按钮矩形交叠面积为 0；完整哈希折行不撑破卡片（`scrollWidth<=clientWidth+1`）；预览框内部可滚动；1024/1440 下 `.manifest` 3 列、弹窗宽 ≥700 不回归；抽屉内 Toast 不遮挡 `#wbPanel` 标题/操作 | 320 / 1024 / 1440 | 几何 + 交叠计算 + DOM 探针 |

### E. 离线回放与定位

| ID | 判据（可执行断言） | 端 / 视口 | 验证方式 |
|---|---|---|---|
| AC-17 | 产物页签顶部存在 `#wbReplayBox`（标题含 `回放记录（只读）`），显示运行记录回放状态（取 `verificationSummary.replay`）、运行 ID/引擎、对比计数；含 `回放本次运行`、`查看运行轨迹`、`查看证据`、`查看主张`；轨迹页签 `[data-replay]` 仍存在且文案仍为 `回放本次运行`；在任一处点击后，两处结果行同时反映同一 `view.replayResult`（切页签后仍在），一致时文本以 `回放一致：` 开头且含 `12 个产物` / `58 条 SessionEvent`（fixture） | 1440 / 1024 / 320 | DOM 断言（点击前后、切换页签） |
| AC-18 | 只读与可访问：点击 `回放本次运行` 前后 `#statusChip`、`#progressText`、事件数（`#wbtab-trace` 计数）、决定/产物文本不变；`storageKeys===0`、`location.href` 不变；结果容器 `role=status`、`aria-live=polite`；触发按钮仍为 `document.activeElement`；合成不一致/异常时显示 `回放不一致：发现 N 处差异` / `回放失败：…` 且不出现 `回放一致` | 1440 / 1024 / 320 + 单测 | 点击前后快照对比 + focus/aria 断言 + 合成 |
| AC-19 | 定位：`查看运行轨迹` → `wbtab-trace` 选中、焦点页签、`#wbPanel.scrollTop===0`；`查看证据` → `evidence` 页签 `evidences` 子视图（`evtab-evidences aria-selected=true`）；`查看主张` → `claims` 子视图且 `.wb-claim[aria-pressed="true"]` 存在并聚焦；dossier 详情 `输入引用` 中真实存在的 `ev-*`/`clm-*`/`art-*` 渲染为可点击按钮，点击后切到对应页签/子视图并滚动聚焦目标（证据卡有临时高亮）；未命中的 ID 保持纯文本、无按钮；320 抽屉保持打开且焦点在 `#workbench` 内；`docOverflow<=0` | 1440 / 1024 / 320 | CDP 点击 + DOM/焦点/几何断言 |

### F. 状态 / 语义 / 键盘 / reduced-motion / 320

| ID | 判据（可执行断言） | 端 / 视口 | 验证方式 |
|---|---|---|---|
| AC-20 | 云端空态文案分状态：完成未导出时 `#artifactsEmptyHint` 文本为 §4.3.3「已完成但尚未导出」版本且不含 `完成人工闸门后`；等待闸门/运行中保持 T-91 文案；未运行时计数 0、无摘要/文件卡/回放块；导出后 hint 隐藏 | 1440 / 320 | 状态流程 + 文本断言 |
| AC-21 | 云端加载与失败：挂起请求时 `aria-busy="true"`、按钮 disabled、消息 `正在导出并复核…`；失败后 `#exportError[role=alert]` 文本以 `导出失败：` 开头、无成功文案、`aria-busy` 清除、按钮可用、`#wbArtifactsCount` 与卡片数不变、旧导出卡（先成功后失败合成）保持不变；点 `重试导出` 重新打开 `#exportConfirmModal`（不发请求直到再次确认） | 1440 / 320 | CDP Fetch 挂起/失败 + DOM 断言 |
| AC-22 | 降级态合成：`run.degraded=true` 且 `degradeReasons` 非空时，确认弹窗含 `本次为降级运行` 与原因；导出成功消息含 `本次为降级运行`；摘要条 `含降级说明`；文件仍为 3 个且可预览/复制/下载；未降级不出现上述文案 | 1440 / 单测 | 模拟降级快照/响应 |
| AC-23 | 长文件名合成（80 字符文件名）：卡片 `.ef-name` 与离线 `.m-name` `scrollWidth <= clientWidth+1`、`docOverflow<=0`、完整文件名在 `textContent` 中、按钮不溢出/不重叠（320 特别检查） | 1440 / 320 + 单测 | 合成 DOM 夹具截图/几何（不入演示数据） |
| AC-24 | 大导出合成（Markdown 250,000 字符）：两端预览显示 `文件较大（共 250,000 字符），预览仅显示前 200,000 字符；完整内容请下载原文件。` 且 `pre.textContent.length===200000`；实际下载/哈希/字符数按完整 250,000；预览容器 `scrollHeight>clientHeight`、`overflow-y:auto`；无横向溢出 | 1440 / 320 + 单测 | 合成大文本单测 + DOM 断言 |
| AC-25 | 键盘与焦点：确认弹窗 / 预览弹窗 / 离线导出弹窗均可 Tab/Shift+Tab 循环、Esc 关闭、关闭回焦触发按钮；所有新增按钮可 Tab 到达且 `:focus-visible` 有 2px 实色轮廓；复制成功/失败焦点不被抢走；定位后焦点不在 `body`；弹窗打开时背景不可 Tab 进入（inert） | 1440 / 320 + 单测 | CDP 键盘采样 + `getComputedStyle` |
| AC-26 | `prefers-reduced-motion: reduce`：新增弹窗/遮罩/预览/文件卡/Toast 的 `transition-duration` 为 `0s` 或 `transition-property: none`，打开/关闭后无中间态残留；现有 T-91 对手柄/页签/网格的 reduced-motion 断言不回归 | 1440 | `Emulation.setEmulatedMedia` + `getComputedStyle` |
| AC-27 | 3 视口 × 2 端所有导出/回放状态：`docOverflow<=0`；云端工作台宽度符合 T-91（1440 内嵌 348 可调、1024 覆盖 360、320 抽屉 294.4）；离线抽屉宽度 360/294.4（T-91 目标）不回归；≤420 新按钮高度 ≥40px；所有新增文本无裁切重叠；重新生成 48+ 张截图且 `consoleErrors=0`、`pageExceptions=0` | 全部 | CDP 几何 + 截图 + 日志断言 |

### G. 安全 / 隐私 / 构建 / 口径

| ID | 判据（可执行断言） | 端 / 视口 | 验证方式 |
|---|---|---|---|
| AC-28 | 全流程（走查脚本）`localStorage.length===0 && sessionStorage.length===0`；URL 与 `history.length` 不变；不写 Cookie/IndexedDB（探针或静态检查）；无新增 `fetch` 域名（仅本地 app 自身接口） | 全部 | 走查脚本 + Network 采样 |
| AC-29 | 导出内容与预览不含 Key/敏感信息：cloud 导出 3 文件与预览文本不含测试 LLM Key（`ui-llm-key-not-real`/`test-llm-key-not-real`）、`Authorization`、`Cookie`、`anon-` 会话 ID；离线弹窗不显示任何 Key/路径；`复制哈希` 只写 64 位十六进制；导出确认/失败错误不显示堆栈或内部文件路径 | 全部 | 静态扫描 + 导出文本断言（沿用 `t29b-server` 安全断言） |
| AC-30 | 无外链/无外部资源：云端新增代码不硬编码 `http(s)://`（DOI 动态链接除外）；CSP 不变；预览/弹窗不新增网络请求；离线单文件不新增外部脚本/样式/字体/图片；`node scripts/build_cloud.mjs` 内置外链校验通过 | 全部 | 构建脚本 + Network + 静态检查 |
| AC-31 | 构建与回归：`node scripts/build_cloud.mjs` 两次输出 sha256 一致且与 `release/study-agent-cloud.html` 一致；`build_harness.mjs` 输出与 `release/study-agent-harness.html` 一致；`release/study-agent.html` 逐字节不变（sha256 `39c4d3fc…13ba`）；`site/` 未改；`npm test` 全过（≥294 + 新增）、`npm run check` ok、`npm run privacy` 0 命中、`cloud_ui_smoke` 全过（≥84 + 新增）；既有断言未删除/弱化（见 §7.5） | 构建 | 命令输出留档 |
| AC-32 | 口径与材料：新增文案无绝对化/合规认证/排名类宣称，无「已通过/已核验/保证」式表述；不把回放一致写成「运行通过」；T-92 实现后重新拍摄真实截图并登记 `private/`（不提交原图），不改历史设计文档；G1 Gate 未签核与结构化 0/0 不变 | 静态/评审 | 文案检查 + 截图登记 |

---

## 7. 禁止项（本规格与后续实现均适用）

1. **不新增假功能**：云端不新增「重新回放」接口/按钮与假进度；不伪造历史运行/「上次导出」跨会话恢复；不提供不能改变导出集合的勾选项；不新增导出格式/第四文件/压缩包/分享链接/云盘上传/JSON 编辑器；不改闸门三动作、导出文件名、阶段名、限流语义；不引入模型。
2. **不伪造哈希、预览与成功**：不显示截断哈希却宣称可复制完整哈希；不以 `title` 代替可见完整哈希；预览必须用 `textContent` 展示与下载完全一致的原文，禁止 `innerHTML`/Markdown→HTML/自动链接/执行脚本/加载图片与字体；截断必须明示且不影响下载/哈希/字符数；复制失败不得显示「已复制」；导出/下载失败不得显示成功或假文件行。
3. **不改写历史与当前运行**：回放严格只读，不修改 `run/snapshot/replay/export/claims/findings/decisions/artifacts` 与 `seq`/时间戳；不把回放结果写成当前运行状态；定位只做滚动/聚焦/高亮，不改数据；目标不存在时不伪造链接或高亮。
4. **不写存储、不外链、不泄密**：不写 `localStorage`/`sessionStorage`/`IndexedDB`/Cookie/URL/`history`；不新增外部脚本/样式/字体/图片/CDN/遥测；不放松 CSP；导出/预览/UI 不出现 Key、请求头、Cookie、匿名会话 ID、内部路径或堆栈；不改导出脱敏与安全断言。
5. **不改 legacy、不删改或弱化测试**：`release/study-agent.html` 必须逐字节不变；legacy 导出弹窗/文案/行为不改；离线新能力只在 Harness 构建生效；不删除/弱化既有断言求绿——需保留的既有断言至少包括：`scripts/cloud_ui_smoke.mjs` 的 `export-three-files-and-gaps-same-count`、`decisions-three-actions-state-and-done`、`all-phases-zero-external-requests`；`tests/unit/t19a-dossier-preview.test.js` 的 Markdown/RunBundle 固定哈希与下载内容；`tests/redteam/g1-ui-chrome.redteam.mjs` 针对 legacy 的弹窗按钮/预览开关/下载断言；`tests/redteam/harness-ui-selftest.mjs` 的导出弹窗与回放计数断言；`scripts/release_smoke.mjs` 的 `回放一致` 与事件数断言。契约变更先写失败测试并同步文档说明。
6. **不扩大范围**：本任务只写 `design/t-92-export-replay.md`；不改产品代码、测试、`site/`、`release/` 与历史设计文档；不顺手修 T-89 C-03～C-15 或 T-91 遗留，不改 T-90 搜索/交叉定位语义，不新增工作台页签，不改后端/契约/导出格式，不做跨运行/跨会话历史与账户体系。
7. **口径**：不写绝对化、合规认证、辅助技术验收、排名类或百分比保证类结论；不把自动化测试通过写成用户可用；G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 保持 0/0；不编造用户、原话、截图、数据或测试结果；对外动作只由负责人执行，不部署、不发帖、不提交比赛。

---

## 8. 截图记录（48 张真实 PNG）

- 目录前缀（本机，`private/` 已忽略、不进 Git）：`/workspace/research-harness-sg1rfpp7/private/t-92/shots/`；共享盘副本：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-92/shots/`。
- 脚本：`private/t-92/capture.mjs`；探针原始数据：`private/t-92/manifest.json`；生成时间 2026-12-21。
- 每视口 `{vp}` = `1440x900` / `1024x768` / `320x640`；全部为真实 Chrome 157 headless + 云端本地 fixture / 离线 `file://release/study-agent-harness.html`；`consoleErrors=0`、`pageExceptions=0`。

### 8.1 云端（18 张：每视口 6 张）

| 文件 | 状态 / 说明 |
|---|---|
| `cloud-pre-export-{vp}.png` | 已完成 · 导出前「导出与回放」区：回放 chip/摘要、未解决缺口折叠（3）、主按钮（点击即导出，无确认弹窗）、无回放入口 |
| `cloud-artifacts-pre-export-{vp}.png` | 已完成 · 工作台产物页签空态：`尚未导出。完成人工闸门后…`（E-11 过时文案）、计数 `产物 0` |
| `cloud-export-failed-{vp}.png` | 导出失败（CDP 令 `/export` 请求失败）：仅一行 `导出失败（网络错误）。`，无重试按钮、无错误块语义（E-07） |
| `cloud-export-loading-{vp}.png` | 导出中（CDP 挂起 `/export`）：`正在导出并复核…`、按钮禁用、无 `aria-busy`（E-08） |
| `cloud-artifacts-exported-{vp}.png` | 导出完成 · 自动打开产物页签：3 张文件卡（截断哈希 + 下载按钮），无预览/复制哈希/时间/字符数（E-02）；320 短哈希折行（E-09） |
| `cloud-post-export-{vp}.png` | 导出完成 · 导出与回放区：`导出完成：…（未解决缺口 3 项…）`、回放 chip/摘要仍在，无回放记录视图（E-04） |

### 8.2 离线 Harness（30 张：每视口 10 张）

| 文件 | 状态 / 说明 |
|---|---|
| `offline-pre-export-{vp}.png` | 可定稿未导出：状态 `可定稿 · 阻断已解除`、定稿卡/提示条「导出研究档案」 |
| `offline-artifacts-pre-export-{vp}.png` | 导出前产物页签：7 行产物，`档案 研究档案 — 待定稿` 禁用 |
| `offline-export-modal-{vp}.png` | 导出弹窗默认态：静态 3 行清单（无哈希/大小/字符数/导出时间）、顶部 `展开 Markdown 原文预览`；320 Toast 覆盖 footer（E-05/E-09） |
| `offline-export-preview-{vp}.png` | 导出弹窗展开 Markdown 原文预览：`<pre>` 纯文本 34,650 字符、内部滚动 |
| `offline-post-export-{vp}.png` | 关闭弹窗后：状态 `已完成 · 档案已生成`，定稿卡变「查看导出清单」，提示条「研究档案已生成…」 |
| `offline-artifacts-post-export-{vp}.png` | 导出后产物页签：`档案 art-dossier-v1 · conductor 已生成` 可点 |
| `offline-artifacts-dossier-{vp}.png` | 产物页签选中研究档案：详情 + 档案预览（图表/验证摘要/来源表） |
| `offline-artifacts-dossier-detail-{vp}.png` | 产物页签研究档案详情：产出 Agent/工具/输入引用（纯文本 `art-*`/`ev-*`）/版本；无按钮/无定位（E-06）；320 Toast 遮挡（E-12） |
| `offline-trace-before-replay-{vp}.png` | 运行轨迹页签回放前：`回放本次运行` 按钮 + 只读说明（`payload / hash / SessionEvent`） |
| `offline-replay-result-{vp}.png` | 回放结果：`回放一致：12 个产物的规范化 payload 与 hash 一致；58 条 SessionEvent 序列一致（engine=…）`；无 `aria-live`（E-06） |

### 8.3 关键实测指标（`manifest.json` 摘要）

| 端 / 视口 | 状态 | 指标 |
|---|---|---|
| 云端 1440 | 导出前 | `replayChip=回放一致`；`exportGaps.data-gap-count=3`；`visibleDialogs=[]`；按钮 2 个；`replayButtons=0`；`replayBox=false` |
| 云端 1440 / 1024 / 320 | 导出成功 | 卡片 3 张；每张仅 1 个按钮 `下载 <name>`；`previewButtons=0`、`copyHashButtons=0`；`metaTitle=null`；`wbArtifactsCount=3`；`#exportMessage` 含 `未解决缺口 3 项`；`snapshot.export.gaps=[]` vs `unresolvedGaps=3` |
| 云端 1440 | 导出响应（run `run-e3e2bfeb4042f3d7`） | md 41,403 B / 31,192 字符；bundle 273,184 B / 247,072 字符；supplement 7,304 B / 6,417 字符；`exportedAt=2026-12-21T08:00:51.346Z`（显示 16:00:51）；哈希完整 64 hex（UI 仅显示 16…4） |
| 云端 全部 | 失败 / 加载 | 失败 `导出失败（网络错误）。`、按钮恢复、`files=0`；加载 `正在导出并复核…`、按钮 disabled、`files=0`、无 `aria-busy` |
| 云端 全部 | 刷新 | `entryVisible=true`、`workspaceHidden=true`、`runMeta=尚未创建运行`、`exportFiles=""`、`storageKeys=0` |
| 离线 1440 / 1024 / 320 | 导出弹窗 | `modal rect 880×828 / 880×696 / 304×624`；footer 可见；`previewChars=34650`；`copyHashButtons=0`；可见文本无 sha256/字节/时间；320 footer `bottom=619`、Toast 覆盖（E-09） |
| 离线 全部 | 预览 | `#exportPreview` `children=0`、`anchors=0`、`white-space=pre-wrap`、`chars=34650`；1440 box `scrollH=12158/clientH=238`；320 `scrollH=27274/clientH=238` |
| 离线 全部 | 产物/回放 | 详情 `detailButtons=[]`、`anchors=0`、`replayBtn=null`；轨迹回放前 `replayLive=null`；点击回放后 `回放一致（12 产物 / 58 事件）`、焦点仍在回放按钮、`statusChip/progressText` 不变、`panelText` 4166→4257；`storageKeys=0` |
| 全部 | 稳定性 | 48 PNG；`consoleErrors=0`、`pageExceptions=0`；storage 0 |

### 8.4 未覆盖 / 不能从截图证明的项

- 本组截图是**现状走查**；§4 的确认弹窗、完整哈希/复制、预览弹窗、上次导出摘要、回放记录与定位、离线统一弹窗与失败态等均**尚未实现**，实现后必须另拍 `cloud-export-confirm-*` / `cloud-export-preview-*` / `cloud-export-replay-*` / `offline-export-*` 新图并登记 `private/`，不得用本组截图冒充实现验收。
- 降级运行、长文件名、超大导出（>200,000 字符）、回放不一致/失败、剪贴板失败等只给规格与合成单测/脚本判据；本次 fixture 未自然产生这些状态，未拍摄伪造截图。
- 真实外网检索与模型返回、真实用户数据、真人测试、真实读屏/辅助技术、触屏/手写笔、浏览器缩放与系统字体差异未在本轮实测；不把本机 `file://` 与 `127.0.0.1` fixture 等同于公开部署环境。

---

## 9. 测试计数与验证（本任务只读；2026-12-21 本机复跑）

> 本任务只新增设计文档，未改产品代码/测试；以下为基线实际复跑输出，原始输出保存于 `private/t-92/`（共享盘副本同名）。

| 命令 | 结果 | 输出文件 |
|---|---|---|
| `npm test`（`tests/unit/*.test.js` + `tests/redteam/*.test.js`） | **294 / 294 通过**（`pass 294 / fail 0 / skipped 0`，约 37.7s） | `private/t-92/npm-test.out` |
| `npm run check` | **ok**：`filesScanned=291`（含本文档）、`privacyFindings=0`、`dataSource.ok=true`、`problems=[]` | `private/t-92/check.out` |
| `npm run privacy` | **ok**：`filesScanned=291`（含本文档）、`findings=[]` | `private/t-92/privacy.out` |
| `node scripts/cloud_ui_smoke.mjs` | **84 / 84 通过**（`ok=true`、`mode=chrome-fixture`、`failed=0`） | `private/t-92/cloud_ui_smoke.out` |
| `node private/t-92/capture.mjs` | **48 张 PNG**；`consoleErrors=0`、`pageExceptions=0`；走查状态 `storageKeys=0` | `private/t-92/manifest.json` |
| T-92 AC-01…AC-32（本规格） | **未运行**（规格尚未实现；需按 §5 先写失败测试） | — |
| 其它（`scripts/release_smoke.mjs`、`tests/redteam/harness-ui-selftest.mjs`、`g1_material_check`、全量红队 Chrome 脚本） | **未跑**（本任务只读设计，未改产品/测试） | — |

- 说明：`npm test` / `cloud_ui_smoke` 在加入本文档前后均为 `294/294`、`84/84`；`check`/`privacy` 加入本文档后 `filesScanned` 由 290 变为 291（本文档计入扫描，均 ok / 0 命中）。未改产品代码/测试/`site/`/`release/`。
- **口径**：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 = **0/0**；未做真人测试；未做辅助技术实测；不把自动化测试通过写成用户可用。

---

## 10. 遗留风险与未解决项

1. **规格尚未实现**：E-01～E-13 仍存在。确认弹窗、完整哈希/复制、Markdown 预览、上次导出摘要、回放记录与定位、离线统一弹窗/失败态、320 Toast 避让均需后续工程任务卡实现并过红队与负责人 Gate。
2. **云端导出流程变更会影响既有 smoke**：`scripts/cloud_ui_smoke.mjs` 当前点击 `#btnCloudExport` 后直接等待 `#exportFiles .export-file`（`scripts/cloud_ui_smoke.mjs:1157`）；新增确认弹窗后必须同步更新测试流程为先确认，并保留/扩展 `export-three-files-and-gaps-same-count` 等断言；属契约升级，须先写失败测试并说明，不得删除断言或加隐藏默认放行绕过确认。
3. **离线 legacy/harness 共用 `src/ui/app.js`**：导出弹窗增强若直接改共享代码会改变 `release/study-agent.html`，破坏「legacy 逐字节不变」与 `g1-ui-chrome.redteam.mjs` 既有断言；必须先确定 Harness 检测/增强层方案（`harness.js` 注入或显式构建标记），并用构建哈希与 legacy 红队验证。
4. **离线 SHA-256 实现**：`file://` 下 `crypto.subtle` 可用性依赖浏览器安全上下文策略（需在 Chrome/Edge/Firefox 实测确认）；若不可用需纯 JS 同步实现或明确降级态；哈希必须对 UTF-8 字节计算且与下载内容完全一致（注意换行 LF、末尾换行），否则用户核对失败。本轮未在真实浏览器下载后比对离线哈希（尚无该显示）。
5. **预览纯文本与大文本性能**：必须坚持 `textContent`，Markdown 内含 `<`/`>`/`&`（本次 `#exportPreview` 实测首行转义为 `&gt;`）与潜在 HTML/脚本样式文本时不得执行；200,000 字符截断阈值与截断说明的体验、低端手机滚动性能未实测，需实现后真机/多视口复核。
6. **剪贴板权限**：`navigator.clipboard.writeText` 依赖安全上下文与权限；headless 仅能以 stub 验证；失败回退（手动选择完整哈希）需在真实桌面/手机浏览器人工核对。本轮未测真实剪贴板。
7. **回放数据的边界**：云端回放是服务端完成时计算并持久化的记录，当前未出现 `not_checked`/`inconsistent` 的 UI 样本；差异结构（`differences` 元素字段）与 `note` 文案需实现时按真实契约适配，不得把「回放一致」写成运行通过或验证级别结论；离线回放为同环境确定性重放，不覆盖真实外网/模型路径。
8. **定位交互与 T-90/T-91 的交互回归**：云端「查看主张」需在 ≤1199 先关闭抽屉再滚动/聚焦主区，需确保解除 `inert`、回焦与 T-90 交叉定位返回条/高亮不冲突；离线「查看证据/主张」与 `selectClaim()`、抽屉焦点陷阱、`#wbPanel` 重渲染回焦需回归，避免焦点落到 `body`。
9. **无跨会话历史**：当前云端刷新即回入口（实测 `afterReload.entryVisible=true`）、离线刷新清空；本规格的「上次导出」仅限当前页面会话，不提供历史恢复。若负责人希望「刷新后仍可查看上次导出/回放」，需要新的服务端/账户/运行列表设计，属于范围外，先写入决策卡/`docs/ideas.md`，不得在实现中伪造历史。
10. **320 Toast 与旧测试**：离线 Harness ≤420 Toast 底部定位会遮弹窗 footer，需仅修 Harness 样式；legacy 的 T-20A/g1 断言保持不动；修复后需复核 1440/1024/320 弹窗与抽屉 Toast。
11. **fixture 代表性**：走查仅覆盖本地 fixture 的 3 证据卡 / 10 主张 / 3 发现 / 3 决定 / 1 种模型建议；真实检索的长标题/大量证据/更多主张/降级/空缺口/超长导出、真实 LLM 失败等会触发不同高度、换行与滚动；需用合成单测和后续真实运行复验，不把 fixture 数字当真实数据。
12. **未合并/未部署**：本任务无 GitHub 凭据，未 push / 建 PR / 跑 CI；改动仅以 patch/bundle 导出到共享目录（见汇报）；未改 `release/` 与 `site/`，未执行任何部署、发帖或比赛提交。`design/t-91-workbench-tools.md` 仍在远端分支未合入 main，若后续以 main 为基线派单，需要先合并该分支或明确以分支版本为准。

---

## 11. 边界

- 本文件只记录 T-92 设计规格、走查证据与验收判据；不构成对用户可用性、合规认证、辅助技术验收或对外口径的结论。
- 截图均为内部走查素材，位于 `private/`，不提交仓库；共享盘副本供父级审阅与工程交接，用后由接收方清理。
