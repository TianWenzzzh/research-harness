# T-92 红队独立审计 · 导出与回放体验（含 T-91 / T-90 回归）

> 角色：红队与质量（独立于工程；只读规格、源码与 `release/` 产物，不改产品代码，不读作者解释）。  
> 基线：`origin/main` = `cb7490edfc88562b64df37978302d13df6e04f40`（`feat(ui): T-92 导出与回放体验… (#159)`）；已 `git fetch origin` 核对 `HEAD`、`origin/main` 一致。  
> 环境：Linux 沙箱，Node `v22.23.4`，Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`），日期 2026-12-21。  
> 本次新增：`docs/qa/t-92-export-replay-audit.md`、`tests/redteam/t92-export-replay.mjs`；未改 `src/`、`web/`、`site/`、`design/`、`scripts/`、`server/`、`release/` 等产品/构建文件。  
> 口径：内部自动化验收 + 真实 Chrome/CDP + 本地 fixture；**不是真人测试、不是读屏器人工走查、不是部署后公网验收**；G1 Gate 未签核，结构化 5 秒 / 60 秒 / T0–T1 保持 **0/0**；「门禁全绿」不等于「用户可用」。

## 1. 结论摘要

- 独立审计脚本共 **115 项检查：通过 109 / 失败 6 / 信息 0**（P0 失败 **0**、P1 失败 **3**、P2 失败 **3**；场景异常 0）。完整 JSON：`private/t92/report.json`（本地证据，不入 Git）；截图 20 张：`private/t92/screenshots/`。
- **是否阻断**：**无 P0，不阻断 T-92 合并 / 构建产物冻结**；但 **3 项 P1 检查（2 类问题）** 属规格明确要求的可核对性 / 键盘焦点问题，建议在 G2 冻结前以最小改动修复（或由团队助理/负责人书面接受遗留并建卡跟踪），**3 项 P2 检查（2 类触控打磨）** 记入打磨清单。脚本按红队策略在存在 P0/P1 失败时退出码 1（本次 `EXIT=1`）。
- 七条门禁全部通过：`cloud_ui_smoke` **101/101**、`harness-ui-selftest` **145/145**、Node **297/297**、`g3_material_check --strict` **25/25**、`t30a` **openP0/P1=0 / openP2=1**（既有 `site-link-count-zero`）、`check`/`privacy` **0 命中**、`t30b` **2/2**。
- 指纹：legacy `release/study-agent.html` **699,675 B / `39c4d3fc…13ba`** 逐字节不变；Harness **876,857 B / `7c8c660e…92be`**；云端 **336,655 B / `27361e6d…6a9f`**；`site/index.html` **35,924 B / `ef6920dd…35ce`**；三端 `release` 与源码重建逐字节一致。
- 覆盖点 1–4 的核心路径通过：导出前确认（打开不发请求 / 取消 / Esc / 关闭 / 确认单次请求 / 降级与模型建议文案）、产物卡完整 64 位哈希 / 复制成功与失败回退 / Markdown 纯文本预览与 200k 截断 / 「上次导出」与缺口三处同源、云端只读回放与三向定位、离线统一导出弹窗 / 哈希与下载一致 / 预览 / 失败态 / 回放分层与真实引用定位、T-91 调宽与页签键盘、T-90 交叉定位回归。
- 安全/隐私通过：云端与离线全流程 `localStorage/sessionStorage` 长度 0、URL/历史不变、Key/指标 token 不进 DOM/请求/服务端日志/导出文件、离线 0 外部请求、`web/app.js` 无 `innerHTML =`、云端 `reduced-motion` 与 `:focus-visible` 通过。

## 2. 问题（按优先级；先报风险）

> 级别：P0 = 阻断核心任务 / 数据错误 / 安全泄密；P1 = 明确规格偏差、损害信任或可核对性、键盘可达性受损；P2 = 一致性 / 触控与打磨。

| ID | 级别 | 问题 | 证据（实际输出 / 文件:行） | 影响 | 建议 | 是否阻断 |
|---|---|---|---|---|---|---|
| R-T92-01 | **P1** | 云端确认导出后焦点落到 `document.body` | 检查 `cloud-export-focus-after-confirm`：`{"tag":"BODY","id":null,"isBody":true}`。`web/app.js:2778` `confirmExport()` 调 `closeExportConfirm(true)` 隐藏弹窗且 `skipFocus=true`（`web/app.js:2752-2761` 仅在 `!skipFocus` 时回焦 `#btnCloudExport`）；成功路径 `web/app.js:2788-2817` 在 1440 内嵌桌面按 T-91「不抢焦点」不移动焦点；确认按钮随弹窗隐藏后 `activeElement` 落到 body。违反 T-92 §4.7「任何操作后焦点不落到 body」与 AC-25 | 键盘 / 读屏用户确认导出后丢失位置；下次 Tab 从页面开头开始 | 在 `confirmExport()` 关闭弹窗时把焦点显式移回 `#btnCloudExport`（或在 `openWorkbench` 后按覆盖式/内嵌分别处理；内嵌也至少保证不落 body）；失败路径同理 | 不阻断合并；建议 G2 冻结前修 |
| R-T92-02 | **P1** | 云端导出失败后焦点落到 `document.body` | 检查 `cloud-export-focus-after-failure`：`{"tag":"BODY","id":null,"isBody":true}`。`web/app.js:2792-2797` / `2818-2824` 失败分支仅 `showExportError`（`web/app.js:2762-2774`）写 `role=alert` 与 `重试导出` 按钮，未回焦 `#btnCloudExport` 或重试按钮；确认弹窗已隐藏（`skipFocus=true`）。违反 T-92 §4.2.2「焦点保持在 #btnCloudExport 或由 role=alert 播报，关闭重试不丢焦点到 body」与 AC-25 | 失败后键盘用户需要重新寻路；重试入口对键盘不连续 | `showExportError` 后回焦 `#btnCloudExport` 或把焦点移到 `[data-retry-export]`（至少不落 body）；`#exportError` 已有 `role=alert` 保留 | 不阻断合并；建议 G2 冻结前修 |
| R-T92-03 | **P1** | 离线常驻「产物」页签跨导出后，回放记录徽标停留在过期「回放未检查」 | 检查 `offline-replay-badge-after-export-stale`：导出关闭后 `status="已完成 · 档案已生成"`、`dossierGenerated=true`，但 `#wbReplayBox` 徽标仍为 `回放未检查`（文案仍写「对比产物 12 · 事件 58」），与已生成的档案 `verificationSummary.replay`（回放一致，对比产物 11 · 事件 54）不一致。根因：`src/ui/harness.js:1313` 在 `t92EnhanceExportModal` 写入 `runProbe.runReplay` 后，`:1319` 调 `t92RefreshWorkbench()` → `t92SyncSig()`（`:684-696`）因状态 chip 由「可定稿」变「已完成」重置整个 `runProbe`（含 `runReplay=null`）；`:851-935` `t92InjectReplayBox` 取不到记录则回落 `not_checked`，且 `:873` 的 `data-sig` 命中时不再重绘，保留旧块。`t92ParseDossierReplay`（`:759-778`）只读 `#wbPanel .dossier-preview`，而该预览仅在选中「研究档案」行后渲染。对照检查：`offline-replay-badge-recovers-after-dossier-select` 通过（选中档案行后徽标变为 `回放一致`）；从默认闸门页签导出后再点产物页签的路径（主场景 `offline-replay-record-badge`）也通过 | 用户导出后若一直停留在产物页签，会看到与真实运行记录相反的回放状态（且与下方「只读回放结果：回放一致」自相矛盾），损害可核对性；违反 T-92 §4.4.2「显示运行记录中的回放状态（取 dossier.payload.verificationSummary.replay，若档案未生成显示 回放未检查）」与 AC-17 | 在状态 sig 变化（`ready→done`）重置 `runProbe` 时保留/重取 `runReplay`（例如从导出 bundle 元数据保留，或让 `t92ParseDossierReplay` 在档案已生成时从 dossier 产物 payload 读取而不依赖选中行）；`t92InjectReplayBox` 在 `runReplay` 变化时使 `data-sig` 失效 | 不阻断合并；建议 G2 冻结前修 |
| R-T92-04 | **P2** | 云端 320 确认弹窗 / 预览弹窗右上关闭按钮为 32×32（< 40×40） | 检查 `cloud-320-confirm-close-touch`、`cloud-320-preview-close-touch`：`{"w":32,"h":32}`（`#btnExportConfirmClose` / `#btnExportPreviewClose` 均用 `.modal-close`）。`web/styles.css:523-527` `.modal-close{width:32px;height:32px}`，≤420 规则（`web/styles.css:1347-1356`）未覆盖 `.modal-close`。T-92 §4.7「≤420px 新按钮高度 ≥40px…关闭按钮 ≥40×40」 | 触屏关闭目标偏小；底部「取消/关闭」与 Esc 仍可用，故非阻断 | 在 ≤420 媒体查询为新增导出确认 / 预览弹窗的 `.modal-close` 设 40×40（不改既有全局外观时可用作用域选择器） | 否（P2） |
| R-T92-05 | **P2** | 离线 320 导出弹窗右上关闭按钮 28×28（< 40×40） | 检查 `offline-320-export-close-touch`：`{"closeH":28}`。`src/ui/styles.css:717` `.modal-close{width:28px;height:28px}`；`src/ui/harness.css:1471-1479` 的 ≤420 规则覆盖了 `.modal-foot .btn`、`.m-actions .btn`、预览按钮等，但未覆盖 `#btnCloseModal`。T-92 §4.5.2 对该按钮写「若 320 触控需要可增到 40×40，不改 aria」 | 同上；footer 的「关闭」按钮已为 40px | 在 harness ≤420 规则补 `#exportModal .modal-close{min-width:40px;min-height:40px}` | 否（P2） |

### 2.1 非阻断观察（未计入失败）

- 确认弹窗真实 Tab 循环顺序为 `取消 → 关闭 → 确认 → 取消`（`Shift+Tab` 反向），与 §4.1.3 文字列举「关闭 → 取消 → 确认」顺序不同，但始终留在弹窗内、不逃逸到背景、初始焦点为「取消」，按通过计；如需严格逐字顺序可调整 DOM/焦点顺序。
- `web/styles.css:1350` 存在无害拼写 `.wb-rereplay-box .btn`（紧随其后的 `.wb-replay-box .btn` 已生效），不影响 320 触控高度。
- 离线 `1024–1199` 仍为内嵌三栏（非覆盖式）、抽屉背景 inert 差异等为 T-91 验收记录明确「未改离线 Harness，并入 T-93」的已知差距（`docs/qa/cloud-p1-acceptance.md:204`），本次仅回归确认 T-92 未引入新的溢出/错误。
- 离线导出内容使用真实时钟，`research-dossier.md` / `run-bundle.json` 哈希与固定时钟单测（`230aca6b…7254` / `05571bf1…d3be`）不同属预期；本次以「界面显示哈希/字节/字符数 === 实际下载内容经 Node 独立复算」为判据，通过。

## 3. 覆盖与独立检查结果

脚本：`tests/redteam/t92-export-replay.mjs`；运行：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t92-export-replay.mjs [--report private/t92/report.json]`。  
实现方式：真实 headless Chrome + CDP（`Emulation.setDeviceMetricsOverride` 1440×900 / 1024×768 / 320×640；真实键盘 `Tab/Shift+Tab/Esc/Arrow/Home/End/Enter`；真实鼠标拖拽与双击；`prefers-reduced-motion` 模拟）；云端本地 `createCloudApp` + 注入 `fetchImpl`（OpenAlex 1 / Crossref 2 / arXiv 1 / 本地 SSE 模型，均本地桩，不访问真实外网与模型）；离线 `file://release/study-agent-harness.html`。合成场景通过页面级 `fetch` 包装或 CDP `Debugger` 在调用帧注入测试替身（不修改产品代码与构建产物）。

| 覆盖点 | 检查组 | 检查数 | 通过 | 失败 | 关键实测 |
|---|---|---|---|---|---|
| 1 云端导出前确认 | `cloud-export-confirm-modal` / `-tab-cycle` / `-esc` / `-cancel` / `-close-btn` / `-ok-loading-single` / `-retry-reopens-confirm` / `-degraded-copy` / `cloud-key-modal-check` | 9 | 9 | 0 | 打开弹窗 0 次 `/export`；`role=dialog`/`aria-modal`/`aria-labelledby=exportConfirmTitle`/`aria-describedby=exportConfirmScope`；`#app inert+aria-hidden`；初始焦点 `btnExportConfirmCancel`；Tab 循环留在弹窗；Esc/取消/关闭回焦 `#btnCloudExport`；3 个文件名与范围说明；`未解决缺口（3 项）` 且 `data-gap-id` 集合与 `#exportGaps` 完全一致（`gap-001/002/003`）；模型建议非证据文案；未降级「本次未标记降级。」；降级合成显示「本次为降级运行（1 项原因）；降级说明会随导出披露。 模型调用超时，已降级」；无复选框/单选框/下拉；确认后同步进入 `aria-busy=true`/按钮禁用/`正在导出并复核…`，连点 3 次仅 1 次请求；成功恢复、消息含 `未解决缺口 3 项`、自动打开产物页签、播报「导出完成，已在产物页签显示 3 个文件」 |
| 2 产物卡 / 预览 / 上次导出 | `cloud-artifact-cards-complete`、`-copy-hash-success-restore`、`-failure-reject`、`-failure-missing`、`-preview-plaintext-focus`、`-preview-200k-truncation-plaintext`、`-export-summary-consistency`、`-synthetic-degraded-summary`、`-workbench-close-reopen-persists`、`-reload-no-history`、`-artifacts-empty-done` | 11 | 11 | 0 | 3 卡顺序 `research-dossier.md → run-bundle.json → cloud-supplement.json`；完整 64 位小写 SHA-256 可见且等于导出响应；`导出时间` 与 `exportedAt` 对应、`大小 <bytes> B`、`字符数 <chars> 字符`；复制成功写入完整哈希、按钮 `已复制` 2s 恢复 `复制哈希`、焦点留在按钮；reject / `navigator.clipboard` 缺失均 `复制失败` + `role=status` + 只读回退 textarea 含完整哈希 + 不显示已复制；预览 `#exportPreviewText` 逐字符等于导出字符串、`children=0`、无 `a/script/iframe/img/link/style`、焦点入 `pre`、Esc 回预览按钮、页签与 `#wbPanel.scrollTop` 不变、0 新增请求；250,000 字符合成：`role=note` 截断说明、`pre.textContent.length=200000`、无 `img/script` 元素、`window.__t92xss===undefined`、可滚动，下载仍为完整 250,000 字符且 SHA-256 与卡片一致；摘要条 `上次导出：<时间> · 3 个文件 · 未解决缺口 3 项`，`data-gap-count` === `#exportGaps` === `#exportMessage` 缺口数，`#exportFiles` 内无第二行「上次导出：」，空态隐藏、计数 3；降级合成摘要含 `含降级说明`、消息含 `本次为降级运行`；关闭重开保留 3 卡同哈希；刷新回入口、无历史恢复、storage 0 |
| 3 云端只读回放与定位 | `cloud-replay-box-readonly`、`-replay-detail-toggle`、`-locate-evidence-keeps-filter`、`-locate-trace`、`-locate-claims-1440-inline`、`cloud-1024-locate-claims-closes-overlay`、`cloud-320-locate-claims`、`-readonly-no-mutation` | 8 | 8 | 0 | 标题 `回放记录（只读）`、徽标 `回放一致`、摘要 `对比产物 12 · 事件 56 · 主张 10 · 发现 3 · 决定 3 · 检查点 12` 与快照一致；说明含只读与 `不含模型建议`；无 `[data-replay]` 假重跑 / 无 `正在回放`；详情展开显示运行 ID、完成时间、引擎版本、`回放模式：同环境确定性回放`、`未发现差异`，`aria-expanded`/`aria-controls=wbReplayDetail`；「查看证据（3）」切证据页签且保留 T-90 搜索 `curie`（`显示 1 / 3 张`、可见 1）；「查看运行轨迹」`scrollTop=0`/焦点页签/`aria-labelledby=wbTabTrace`；「查看主张（10）」1440 内嵌保持工作台打开、展开主张折叠、聚焦首条 `tabindex=-1`、播报；1024/320 覆盖式先关抽屉、遮罩隐藏、解除 `#center` inert、聚焦首条主张；回放详情/定位/预览/复制前后服务端快照（run/replay/export/计数）完全一致、写请求增量 0；回放不一致合成显示 `回放不一致` + 8 条路径 + `另有 1 处差异，详见 run-bundle.json / cloud-supplement.json` |
| 4 离线导出 / 回放 / 定位 | `offline-idle-no-replay-box`、`offline-replay-box-pre-export`、`offline-export-modal-unified`、`-download-hash-consistent`、`-download-toast-retained`、`-copy-hash-success-failure`、`-preview-plaintext-toggle`、`-preview-toggle-collapse`、`-export-close-reopen-stable`、`-dossier-refs-real-buttons`、`-evidence-ref-jump`、`-artifact-ref-jump`、`-replay-record-badge`、`-replay-readonly-result`、`-replay-trace-synced`、`-replay-trace-focus`、`-replay-locators`、`-replay-inconsistent-synthetic`、`-replay-failed-synthetic`、`-replay-restore-consistent`、`-export-failure-modal`、`-export-retry-recovers`、`-download-failure-and-retry`、`-hash-unavailable-fallback`、`-preview-200k-truncation`、`offline-replay-badge-after-export-stale`、`offline-replay-badge-recovers-after-dossier-select` | 27 | 26 | 1 | 弹窗 `role=dialog`/`aria-modal`/`aria-labelledby=exportTitle`/`#app inert`/焦点 `#btnCloseModal`；`#exportScopeSummary` 含 3 文件名、`不上传`、`运行 ID run-001`、`引擎 study-agent-harness@0.2.1`、`导出时间…（本地）`、`已知局限 13 条（随档案披露）`、`本次不含模型建议（离线 · 0 模型调用）`；3 行 `.manifest li` 含完整 64 位哈希、字节、字符、导出时间、`复制哈希`、`下载 <name>`；3 个文件下载文本经 Node 独立 SHA-256/字节/字符复算与界面一致，bundle 可解析、trace 行数=58 且 JSONL 合法；预览开关 `预览↔收起预览`、`aria-expanded`、`aria-controls`、纯文本 `textContent` 等于下载 Markdown、无子元素与可执行标签、焦点留在开关；关闭重开导出时间/哈希/字节/字符稳定、焦点回触发按钮、storage 0；研究档案 `输入引用` 的 `ev-*` / `art-*` 渲染为按钮（`查看证据卡：ev-004` 等），点击 `ev-004` 切证据页签 evidences 子视图、目标临时高亮并聚焦、播报「已定位到证据卡 ev-004」；点击产物引用选中并聚焦对应产物行；产物页签回放结果以 `回放一致：` 开头含 `12 个产物` / `58 条 SessionEvent`、`role=status aria-live=polite aria-atomic=true`、焦点回 `[data-replay="artifacts"]`、`只读回放结果` 分层、运行状态/进度/计数不变、storage 0、URL 不变；轨迹页签保留按钮与标题、结果同步、焦点保持；三个定位分别切 trace/evidence+evidences/evidence+claims 并聚焦/播报；合成不一致/失败显示对应前缀且无 `.lp.ok`；`exportRun` 抛错进入错误弹窗 `导出失败：合成导出准备失败`（`role=alert`、无清单/下载/假哈希、焦点 `btnExportRetry`、重试恢复正常弹窗）；下载失败 `下载失败：无法创建下载文件，请重试。` 保持弹窗、不显示成功 Toast、恢复后可重试；`TextEncoder` 不可用时 `哈希暂不可用（不影响下载）`、复制禁用并 `aria-describedby`、下载可用；250,000 字符合成预览截断 200,000 + `role=note`、不执行 HTML、下载完整 250,000 且哈希一致 |
| 4b T-91 调宽 / 页签 / 关闭重开 | `cloud-t91-resizer-attrs-1440`、`-keyboard-dblclick`、`-pointer-drag`、`-width-memory-1440-1024`、`-width-close-reopen`、`-effective-max-1200`、`-tab-keys-1024`、`-close-reopen-tab-1024`、`cloud-320-reopen-tab-keys`、`offline-t91-resizer-regression`、`-tab-keys`、`-close-reopen-tab-width`、`offline-1024-workbench-no-overflow` | 13 | 13 | 0 | 云端 1440：手柄 `role=separator`、`aria-valuemin=300`/`max=560`/`now=348`/`valuetext=348 像素`、`tabindex=0`；ArrowLeft→332、Shift+ArrowLeft→300 钳制、Home→300（调宽到 300 时 `docOverflow=0`、卡片不溢出、完整哈希与回放块保留、焦点留手柄）、ArrowRight→316、End→560（center 636、闸门单列、无溢出）、Enter→348、双击→348；真实鼠标左拖 100px→约 448、右拖 700px→钳制 300 且 ARIA 同步；1440 调 560 → 1024 覆盖式 360 不改内存（`aria-valuenow=560`、手柄 `display:none`、`tabindex=-1`、center 780、背景 inert、遮罩）→ 回 1440 恢复 560；关闭重开保留 560 与产物页签/3 卡；1200 视口 End→536、center 420；页签 Home/End/ArrowLeft/ArrowRight 的 `aria-selected`/`tabindex`/`aria-labelledby`/`scrollTop`/焦点同步，唯一选中；关闭后页签全 `tabindex=-1`、工作台 inert；离线 1440 调宽 300–560/键盘/双击/宽度内存保持与 348 复位、页签四键与关闭重开保留 evidence 页签（离线过渡 120ms，采样前等待 ≥260ms）；离线 1024 无横向溢出 |
| 5 T-90 交叉定位回归 | `cloud-t90-crosslink-claim-evidence-back`、`-evidence-claim`、`cloud-320-t90-crosslink-regression` | 3 | 3 | 0 | 主张「查看证据」→ 证据页签、目标卡 `.is-crosslink-target` + `.crosslink-flag=已定位`、返回条可见、焦点落卡；返回 → 主张高亮并聚焦；证据卡「关联主张」→ 主张高亮聚焦；320 跳转自动开抽屉、背景 inert/遮罩、返回后抽屉关闭并回焦主张 |
| 5b 320/1024/1440 布局、a11y、reduced-motion | `cloud-1024-confirm-fits`、`-overlay-artifacts`、`-preview-fits`、`-reopen-keeps-artifacts`；`cloud-320-confirm-modal-fit`、`-artifacts-cards`、`-preview-modal-fit`、`-copy-hash`、`-no-dup-ids`、`-confirm-close-touch`、`-preview-close-touch`；`offline-320-export-modal-fit`、`-toast-avoid-footer`、`-preview-internal-scroll`、`-drawer-replay-locate`、`-tab-key-end`、`-export-close-touch`；`offline-1024-export-modal`；`cloud-reduced-motion-new-elements`、`cloud-focus-visible-outline`、`offline-1440-no-dup-ids`、`cloud-1440-no-dup-ids`、`cloud-320-no-dup-ids` | 23 | 20 | 3 | 1024 覆盖式 360 / center 780 / 背景 inert / 遮罩 / 焦点 `btnWbClose` / 3 卡不溢出 / 预览在视口内；320 抽屉 294.4、3 卡完整哈希折行不溢出、操作按钮 ≥40px、预览 `max-height≤56vh/360px` 内部滚动、Esc 回预览按钮、Toast 与 footer 按钮交叠 0；离线 1024 弹窗 ≥700 且清单 3 列；reduced-motion 下摘要条/回放块/文件卡/弹窗/预览与手柄过渡 `0s/none`；`:focus-visible` 2px 实线；无重复 ID；失败项为 320 关闭按钮触控尺寸（R-T92-04/05） |
| 6 安全 / 隐私 / 静态 / 构建 | `static-fingerprints`、`-legacy-unchanged`、`-site-unchanged`、`-release-matches-build`、`-no-key-storage-patterns`、`-web-no-innerhtml`、`-t92-contract-patterns`；`cloud-key-not-leaked`、`-storage-url-zero`、`-no-external-requests`；`offline-no-external-storage-zero`；`cloud-1440/1024/320/offline-1440/320/1024-console-errors-zero` | 19 | 19 | 0 | 见 §6、§7 |

> 合计 9+11+8+27+13+3+23+19 = **113**；另有 2 项跨组检查（`cloud-export-focus-after-confirm`、`-after-failure`）归入 a11y，合计 **115**。按脚本 `area` 汇总：`static` 5、`security` 7、`a11y` 11（6 过 / 5 败）、`regression` 17、`cloud-export` 27、`stability` 6、`cloud-1024` 5、`cloud-320` 5、`offline-export` 27（26 过 / 1 败）、`offline-320` 4、`offline-1024` 1。

### 3.1 截图（真实 PNG，`Page.captureScreenshot`，未修图；位于 `private/t92/screenshots/`，不入 Git）

- 云端 1440：`cloud-confirm-1440.png`、`cloud-confirm-degraded-1440.png`、`cloud-preview-1440.png`、`cloud-preview-trunc-1440.png`、`cloud-replay-1440.png`、`cloud-artifacts-w300-1440.png`
- 云端 1024：`cloud-confirm-1024.png`、`cloud-artifacts-1024.png`、`cloud-preview-1024.png`
- 云端 320：`cloud-confirm-320.png`、`cloud-artifacts-320.png`、`cloud-preview-320.png`
- 离线 1440：`offline-export-modal-1440.png`、`offline-export-preview-1440.png`、`offline-export-preview-trunc-1440.png`、`offline-export-error-1440.png`、`offline-replay-1440.png`
- 离线 1024：`offline-export-1024.png`
- 离线 320：`offline-export-320.png`、`offline-export-preview-320.png`
- 共 **20 张**；每张对应真实状态（确认/降级确认/产物/预览/截断/回放/300 宽/错误态/320 抽屉），未用合成截图冒充实现验收。

## 4. 七条门禁实测（基线 `cb7490e`，本沙箱实际运行）

| # | 门禁 | 命令 | 退出码 | 实际计数 / 结果 |
|---|---|---|---|---|
| 1 | 云端 UI smoke | `CHROME_BIN=/opt/google/chrome/chrome node scripts/cloud_ui_smoke.mjs` | 0 | `ok:true, suite:"cloud-p1-ui", mode:"chrome-fixture", total:101, passed:101, failed:0` |
| 2 | 离线 Harness UI 自检 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/harness-ui-selftest.mjs --report /tmp/t92-audit/harness-ui-report.json` | 0 | `ok:true, total:145, passed:145, failed:0` |
| 3 | Node 单测 + 红队 | `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` | 0 | `tests 297 / pass 297 / fail 0 / skipped 0` |
| 4 | G3 材料静态检查 | `node scripts/g3_material_check.mjs --strict` | 0 | `ok:true, total:25, passed:25, failed:0` |
| 5 | 红队 G3/G4 材料 | `node tests/redteam/t30a-materials.mjs --strict --no-network --report /tmp/t92-audit/t30a.json` | 0 | 检查 21 项：通过 20 / 失败 1（既有 `site-link-count-zero`：`site/index.html` 仅 1 个 `data:,` favicon）；`gating.openP0=0, openP1=0, openP2=1`；`pendingOwner=27`；`links.status="not-run"` |
| 6 | 仓库检查 + 隐私扫描 | `node scripts/check.mjs`；`node scripts/privacy_scan.mjs` | 0 / 0 | `check`: `ok:true, filesScanned:295（含本次 2 个新文件）, privacyFindings:0, dataSource.ok:true（filesVerified:3）, problems:[]`；`privacy`: `ok:true, filesScanned:295, findings:[]` |
| 7 | 落地页 Chrome 复核 | `CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t30b-site-chrome.mjs --report /tmp/t92-audit/t30b.json` | 0 | `ok:true`，检查 2/2（`site-chrome-3-viewports`、`site-chrome-csp`）：320/768/1440 无横向溢出、0 外部请求、CSP 通过 |

补充：独立审计脚本 `tests/redteam/t92-export-replay.mjs` 本次 `EXIT=1`（P0/P1 失败策略：0 P0、3 P1、3 P2）；`node scripts/check.mjs` / `privacy_scan.mjs` 在加入本文件与脚本后复跑为 `filesScanned:295`、0 命中。

## 5. 产物指纹（基线 `cb7490e`）

| 产物 | 字节 | SHA-256 | 说明 |
|---|---|---|---|
| `release/study-agent.html`（legacy） | 699,675 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | **逐字节不变**（`39c4d3fc…13ba`） |
| `release/study-agent-harness.html` | 876,857 | `7c8c660e68b6423d2d1104c04a4f5dfbccc8791103df458abfcb8fbc86d692be` | 离线 Harness；与 `build_harness.mjs` 重建逐字节一致 |
| `release/study-agent-cloud.html` | 336,655 | `27361e6d2369513da214fa4bda888c5580e9003f262e190f8a54fb57675a6a9f` | 云端；与 `build_cloud.mjs` 重建逐字节一致 |
| `site/index.html` | 35,924 | `ef6920dd4a744f2a700dd2370f62f458510a1527b5725f636672d4a68a9335ce` | 未改 |
| 构建重建（`build.mjs` / `build_harness.mjs` / `build_cloud.mjs` → 临时目录） | — | 三端与 `release/` 完全一致 | `static-release-matches-build` 通过 |

## 6. 安全 / 隐私 / 只读 / 可访问性专项

- **云端 storage / URL**：全流程（进入工作区、运行、人工决定、确认弹窗、导出、复制、预览、回放详情、定位、失败、合成导出、关闭重开）后 `localStorage.length===0 && sessionStorage.length===0`，`location.href` 不变，刷新后回入口态且不恢复旧导出。
- **Key / token 隔离**：Key 弹窗注入伪 Key 仅检查配置状态、输入清空、不保存；伪 Key、服务端 LLM Key、metrics token 均未出现在页面 DOM、浏览器网络请求 URL/postData、服务端 `logs`、导出 3 文件内容；导出内容无 `sk-` 模式、无 `Authorization`/`Cookie` 头；错误块无堆栈/内部路径。
- **离线**：0 外部请求；DOM 无 `sk-` 模式；`localStorage/sessionStorage` 长度 0；`file://` URL 不变；无重复 ID；0 console error / 0 页面异常。
- **只读**：云端回放详情/三向定位/预览/复制前后服务端快照（run.status、replay、export、证据/主张/发现/决定计数）逐字段一致，写请求增量 0；离线回放前后 `#statusChip`、`#progressText`、页签计数不变、不写 storage、URL 不变；回放结果以 `回放一致：` 开头且容器 `role=status aria-live=polite aria-atomic=true`。
- **reduced-motion / focus-visible**：`prefers-reduced-motion: reduce` 下 `.wb-resizer-line`、`#exportSummaryBar`、`#wbReplayBox`、`.export-file`、`#exportConfirmModal .modal`、`#exportPreviewText` 过渡 `0s`/`none`；新增按钮 `:focus-visible` 2px 实线轮廓。
- **200k 截断与纯文本**：云端与离线均以 `textContent` 写入；250,000 字符合成 Markdown（含 `<img onerror>` / `<script>` 文本）在预览中只渲染前 200,000 字符、`children=0`、无可执行元素、无脚本执行标记；下载/哈希/字符数按完整 250,000 计算并与 Node 独立复算一致。

## 7. 遗留风险与边界

1. **P1 未修**：R-T92-01/02（云端确认成功/失败后焦点落 body）、R-T92-03（离线常驻产物页签跨导出回放徽标过期）本次未修（红队不改产品代码）；建议团队助理派工程最小修复并复验，修复前不得把「T-92 全绿」写入对外材料。
2. **P2 未修**：320 新弹窗关闭按钮 32×32（云端确认/预览）、28×28（离线导出弹窗），属触控打磨；已有底部「取消/关闭」与 Esc 兜底。
3. **离线 1024–1199 覆盖式与抽屉背景 inert 差距**：按 `docs/qa/cloud-p1-acceptance.md:204` 记录为 T-91 遗留并入 T-93，本审计未将其计为 T-92 失败，但对外不应宣称「两端 1024 完全一致」。
4. **合成边界非真实数据**：降级、回放不一致/失败、250,000 字符大导出、哈希不可用、导出准备/下载失败、剪贴板拒绝均由本地桩/页面替身合成，仅证明 UI 分支与只读/截断/回退语义，不代表真实外网检索、真实模型失败率或真实用户数据；fixture 数字（3 证据 / 10 主张 / 3 发现 / 3 决定 / 12 产物 / 56 事件 / 离线 12 产物 58 事件）不代表真实规模。
5. **真实剪贴板/读屏/触屏未测**：复制哈希以注入 `navigator.clipboard` 记录器验证成功 / reject / 缺失三态，不验证系统剪贴板跨应用粘贴与权限弹窗；未做 NVDA/VoiceOver 人工走查、真机触屏与缩放；自动化通过不等于辅助技术验收。
6. **未部署**：本沙箱无 GitHub 凭据，未 push / 建 PR / 跑远端 CI；改动仅以 patch/bundle 导出到共享目录（见 §8）；未部署、未发帖、未提交比赛（线上仍为负责人此前状态）。
7. **门禁口径**：`t30a` 既有 `site-link-count-zero` P2 与 `pendingOwner=27` 未处理；`links` 为 `not-run`（`--no-network`）；`G1 Gate` 未签核，结构化 5 秒 / 60 秒 / T0–T1 保持 0/0。

## 8. 交付与复验

- 本审计新增文件：
  - `docs/qa/t-92-export-replay-audit.md`（本文件）
  - `tests/redteam/t92-export-replay.mjs`（独立红队脚本；不依赖外部网络；默认写 `private/t92/report.json` 与 `private/t92/screenshots/`）
- 复验命令：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t92-export-replay.mjs --report private/t92/report.json`；通过标准：P0/P1 失败为 0（当前 3 项 P1 需先修复）；3 项 P2 可记录接受。
- 无凭据导出：patch/bundle 已写入共享目录 `/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-92-audit/`（接收方消费后清理）：
  - `t-92-export-replay-audit.md`（本文件）
  - `t92-export-replay.mjs`（独立红队脚本）
  - `t92-export-replay.patch`（新增两文件的 unified patch）
  - `t92-report.json`（本次完整检查结果，含每条 detail）
  - `sha256sums.txt`（以上文件 SHA-256）
- 边界：本文件仅记录 T-92 红队独立审计过程、问题与证据，不构成用户可用性、合规认证、辅助技术验收或对外口径结论。

## 9. T-92 P1/P2 工程收口复验（2026-12-21，`fix/t-92-p1-focus`）

- 审计两文件已随 #162 合并 main `acb64b1`；工程修复分支 `fix/t-92-p1-focus`：
  - **R-T92-01/02（P1 焦点）**：云端 `web/app.js` 导出成功后在焦点落 `body` 时回 `#btnCloudExport`（1024 覆盖式仍按 T-91 落 `#btnWbClose`）；失败后 `showExportError` 聚焦 `#btnExportRetry`（`role=alert` 保留），均不再落 `body`。
  - **R-T92-03（P1 离线回放徽标过期）**：T-93 已实现回放双口径（运行记录 `verificationSummary.replay` 11/54 与手动全量结果分区）与 `runSig` 失效；本次复验通过，不再显示过期「回放未检查」或旧 8/41 结果。
  - **R-T92-04/05（P2 320 关闭按钮）**：云端 `web/styles.css` 在 ≤420px 下 `#exportConfirmModal`/`#exportPreviewModal` `.modal-close` 32→40×40；离线导出弹窗 `#btnCloseModal` 沿用 T-93 40×40；审计 `cloud-320-confirm-close-touch` / `cloud-320-preview-close-touch` / `offline-320-export-close-touch` 全部通过。
  - **复验脚本对齐 T-93 契约（不放宽断言）**：`offline-idle-no-replay-box` 默认页签 `artifacts`→`evidence`（T-93 D-01）；`offline-replay-readonly-result` 结果标题→`只读回放结果（当前运行全量）`（T-93 D-05）；`offline-replay-locators` 证据卡选择器 `#wbPanel [data-evidence-id]`→`#wbPanel .ev-full[data-evidence-id]`（T-93 D-03 在主张按钮上新增同名属性）；`static-site-unchanged` 更新为 T-93/T-92 P1 后落地页指纹；焦点断言由「非 body」收紧为 `#btnCloudExport` / `#btnExportRetry`。
- 复跑：`t92-export-replay.mjs` **115/115**（`ok:true`，P0 20/20、P1 75/75、P2 20/20；`failedBySeverity` 全 0，`blockingFailedIds: []`）。
- 七条门禁：`cloud_ui_smoke` 101/101（既有导出检查补 `focusId === 'btnCloudExport'`）、`harness-ui-selftest` 178/178、Node 300/300、g3 25/25、t30a 20/21（openP0/P1=0，仅已知 `site-link-count-zero`）、t30b 2/2、check/privacy 0 命中、`t90-crosslink` 100 项 98 通过/0 失败/2 信息。
- 当前指纹（待部署）：云端 **337,320 B / `86658198156343dd3be1701591ef532002aaf4e01b0dda5e162356ff556d94b5`**（短 `86658198…94b5`）；落地页 **35,925 B / `7e59f29a060eaf33409a198d88fed62422395b155a7c1ac3d3268c1d2c9002e7`**（短 `7e59f29a…02e7`）；Harness **955,162 B / `928ad4ebfd362c5d24db1201ccd19b079e4daa75feade43b40064197798c105e`**（短 `928ad4eb…c105e`，T-93 后未变）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变）。
- 边界不变：未部署（SSH 仍阻塞），线上仍为 T-88；未做真实触屏/读屏器/跨浏览器测试；G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 0/0。
- T-94 后续（2026-12-21）：`site/index.html` 更新为落地页产品缩影（43,836 B / `f583e7e9ac8d1da706efe5fc8d7e235d6aa64f5e79d76168b2abf784c4ae4212`），本审计脚本 `static-site-unchanged` 已同步到该指纹；复跑仍 115/115（P0/P1/P2 全 0）。

- T-95 后续（2026-12-21）：`site/index.html` 更新为 T-95 指纹（随后规格对齐为 43,824 B / `2cdb9fd39c15dada73a630553180a431f61b57e4b69256d20fa865046a764d31`），`static-site-unchanged` 已同步；离线等待态断言更新为「等待人工」；`t92-export-replay.mjs` 复跑仍 **115/115**（P0/P1/P2 全 0）。

- T-95 规格对齐后续（2026-12-21，`feat/t-95-spec-align`）：`site/index.html` 更新为 43,824 B / `2cdb9fd39c15dada73a630553180a431f61b57e4b69256d20fa865046a764d31`（D-18 全中文化/320 缩影 632.7px），`static-site-unchanged` 已同步；`t92-export-replay.mjs` 同步新口径（run id 从 `#runMeta.title` 读取、`gateSummary` 为 `N 项阻断待处理`、离线等待 `等待人工`、轨迹 `第 N 条`），复跑 **115/115**（P0/P1/P2 全 0）。T-94 文档中的云端 337,320 B 为历史基线，当前指纹见 `docs/qa/g3-landing-deploy.md` §21。


## T-96 同步说明（2026-12-21）

- T-96 将离线「输入引用」证据按钮可访问名与播报从内部 id 改为用户语言序数（例如 `证据卡 4` / `已定位到证据卡 4`），数据属性 `data-goto-wb-evidence="ev-004"` 与 DOM id 保持不变；`tests/redteam/t92-export-replay.mjs` 同步对应期望（115/115）。
- 当前指纹（T-96）：Harness 954,598 B / `2958492b…40c2`；云端 344,573 B / `a7202c77…3f06`；legacy 699,675 B / `39c4d3fc…13ba`；落地页 42,619 B / `74bedeaa…a67c`。
