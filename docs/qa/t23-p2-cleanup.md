# T-23A · T-22 剩余 12 项 P2 + 1 项观察项的验收断言基线

> 日期：2026-12-19  
> 口径：**内部自动化语义走查（非真人测试；非 NVDA/VoiceOver/JAWS 人工走查；非真实语音播报实测）**。本文不是「读屏器验收通过」，不是「无障碍合规」，也不是「用户可用」证明。  
> 基线：main **`339ee9f`**（T-22 已收口）；release `release/study-agent.html` **676,635 B / SHA-256 `886d7a42d7ba916b633e885f96092bf2124739f612aa6a05853cd84ecda685e8`**（未改动）。  
> 口径：**G1 Gate 仍未签核**；本任务非 Gate 签核；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；未修改产品代码、`scripts/`、`release/`、`design/`，未改 T-21A 脚本门控。  
> 分支：`test/t-23a-p2-acceptance`（从 `339ee9f` 新建）；仅写 `tests/redteam/` 与 `docs/qa/`：修改 `tests/redteam/t22a-screenreader-semantics-selftest.mjs`、新增本文件。

## 1. 环境与复现

- 环境：Linux 容器（非交互）；Node **`v22.23.4`**；真实 Chrome **157.0.8103.38**（`/opt/google/chrome/chrome`；脚本支持 `CHROME_BIN`）。
- 视口：**1440×900、1024×768、768×1024、320×720**；状态：初始空态（含 skip link 首站/激活）、运行中、暂停、继续（含暂停 toast 残留观测）、人工闸门、可定稿、导出预览弹窗、工作台四标签、快速画像弹窗（空提交 / 无数据行 CSV / 真实 UCI CSV 成功）。
- 复现命令：

```text
$ node tests/redteam/t22a-screenreader-semantics-selftest.mjs --report private/t22a/report.json
```

## 2. 基线输出（main `339ee9f` + 本分支加强后的 `t22a`）

- **main 原始 `t22a`（修改前）**：**48 项检查，33 通过 / 15 失败；12 findings（P2=12，P0/P1=0）；退出码 0**（严重级别门控）。
- **T-23A 加强后 `t22a`（本分支，同一 release 未改）**：**48 项检查 ID/数量保持不变；32 通过 / 16 失败；12 findings（全部 P2，P0/P1=0）；退出码 0**。
  - 通过数 33→32 的原因：把「暂停 toast 2.6s 内继续进入闸门残留」观察项并入现有 `liveStatusChipAccurate` 检查（未新增检查 ID、未删除/弱化任何检查），该检查在基线 release 上由通过变为失败。
  - 失败检查 16 项：`mdSingleH1`、`mdNoDuplicateHeadings`、`mdChartsHaveDataTable`、`mdDraftEmbeddedAsH1`、`a11yClaimNamesConcise`、`a11yFindingHeadNameNoDuplicateSeverity`、`resizerSemanticsAndKeys`、`disabledControlsExposeReason`、`liveStatusChipAccurate`、`liveProgressTextIsLive`、`liveGateAnnouncementNotStale`、`tablesCaptionAndScope`、`chartAltHasDataPointsOrTable`、`skipLinkPresent`、`formErrorsLinked`、`ariaDescriptionNotReliedOn`。
  - 实际终端摘要：

```text
T22A_EXIT:0
ok true checks 32/48 failed 16 findings 12
gating {"policy":"only P0/P1 failures exit 1; P2 recorded as findings","openP0":0,"openP1":0,"openP2":12,"openP0P1":0}
failed: ["mdSingleH1","mdNoDuplicateHeadings","mdChartsHaveDataTable","mdDraftEmbeddedAsH1","a11yClaimNamesConcise","a11yFindingHeadNameNoDuplicateSeverity","resizerSemanticsAndKeys","disabledControlsExposeReason","liveStatusChipAccurate","liveProgressTextIsLive","liveGateAnnouncementNotStale","tablesCaptionAndScope","chartAltHasDataPointsOrTable","skipLinkPresent","formErrorsLinked","ariaDescriptionNotReliedOn"]
P: {"P2":12}
```

## 3. 13 项验收断言覆盖（逐条：check id / 期望 / 当前证据 / 建议修复）

> 每项均至少有一个「当前失败、T-23B 修复后应通过」的检查；全部为 P2 或并入现有 live/toast 检查，**不会让 `t22a` 退出码变为 1**。检查总数保持 **48**，无新增/删除 check id。

| # | 项（T-22 编号） | 验收 check id（现有，已加强） | 期望（T-23B 通过条件） | 当前基线证据（`339ee9f` / release 676,635 B） | 建议修复（T-23B） |
|---|---|---|---|---|---|
| 1 | F-T22-01（原 08）`#gateAnnouncement` 残留 | `liveGateAnnouncementNotStale` | 可定稿/完成（关闭导出弹窗后）`#gateAnnouncement` 为空或完成类文案（含「完成/解除/已处理/可定稿/通过/结束」），不含「审稿拦下/处理前不能定稿」 | 可定稿与 afterExport 均为「审稿拦下 3 处内容，处理前不能定稿，需要你拍板。请到人工闸门逐条处理。」→ 失败 | ready/done 分支清空或写入完成类文案；保留单一主播报源 |
| 2 | F-T22-02（原 09）`#progressText` 非 live | `liveProgressTextIsLive` | 初始/闸门/可定稿均存在 polite live（`aria-live=polite` 或 `role=status`，非 assertive/alert）的进度节点，文本含 `x / 7`，三个阶段文本不同，且不与 `#statusChip` 同一句 | `progressAudit`：initial `[]`、gate `[]`、ready 仅 toast；`#progressText` 为普通 generic；→ 失败 | 给 `#progressText` 加 `aria-live="polite"` 或新增 sr-only polite 进度节点（如「进度 6 / 7 完成」），避免与 `#statusChip` 重复 |
| 3 | F-T22-03（原 10）表格语义 | `tablesCaptionAndScope` | 所有表有 caption 或 aria-label，`th` 显式 `scope="col"`（行头 `scope="row"`）；快速画像两表、分析卡表、导出证据来源表均满足（导出证据来源表保持 aria-label+scope） | `tableBad`：gate 分析卡 `stat-table`（hasName=false、th scope 空）、quick 两表（无 caption/aria-label/scope）；`tableStructureOk=false`；导出证据来源表已有 `aria-label="证据来源表"` + `scope="col"` | 快速画像两表/分析卡表加 caption 或 aria-label 与 th scope；导出证据表保持 |
| 4 | F-T22-04（原 11）图表数据要点/数据表 | `chartAltHasDataPointsOrTable`、`mdChartsHaveDataTable` | 每个 `role="img"` SVG 的 aria-label/描述含真实数据要点（`r = x.xxx` / `均值 = x.xx` / `n = N`，与现有 analysis/chart data 一致，不编造），或提供等价数据表（含 Markdown 图表章节，表内数值与真实分析一致）；Markdown 图表章节同样满足 | 导出/快速画像/工作台图表 aria-label 仅标题、desc 通用（无数据要点）；quick extras tables=0；Markdown 2 个图表章节 `hasDataTable=false`、`hasDataPoints=false`；`chartBad` 4+ 条 `desc-lacks-data-points`/`no-equivalent-data-table` → 失败 | 在 aria-label/desc 中补充真实数据要点（如「最高 G2 r = 0.905，最低 age r = -0.162，n = 395」），或在 details/Markdown 图表章节增加等价数据表；数值只能取自现有真实分析产物 |
| 5 | F-T22-05（原 12）skip link | `skipLinkPresent` | body 开头有指向 `#stream` 的「跳到主内容」skip link；初始首站 Tab 聚焦该链接且可见（focusVisible 或 outline 非 none）；Enter 激活后焦点进入 `#stream`/main（`inMain=true` 或 `id=stream`）；同步初始 Tab 序列断言 | `skipAudit`：`links=[]`；初始首站 Tab 为 `#btnNew`（桌面）/`#btnMobileAgents`（窄屏）；`skipActivation=null` → 失败 | body 开头加 skip link（默认视觉隐藏、聚焦可见）；Enter/点击时 preventDefault 并聚焦 `#stream`（`tabindex="-1"`）；T-23B 同步 T-21A/T-22A 初始 Tab 序列断言（首站 skip link，其次原首屏控件，不弱化） |
| 6 | F-T22-06（原 13）表单错误关联 | `formErrorsLinked` | 错误节点有 id 且 `role="alert"`；空提交与无数据行 CSV 提交时 `#newCsv` `aria-invalid="true"`、`aria-describedby` 指向错误节点（含错误文本）、焦点在 `#newCsv`；`#newQuestion`（可选）不误报；成功后错误节点与 aria-invalid/describedby 清除 | `formAudit`：空提交 `errorId=""`、`csvInvalid=null`、`csvDescribedby=""`、`activeId=newCsv`；无数据行 `errorId=""`、`csvInvalid=null`（错误文本正常出现）；成功清除已无错误节点 → 失败 | 错误节点加稳定 id；失败时设置 `aria-invalid="true"` + `aria-describedby=错误节点 id` 并聚焦首个错误字段；成功后清除；新研究弹窗必填 `#newQuestion` 同规则（可选字段不报错） |
| 7 | F-T22-07（原 14）`aria-description` 兼容 | `ariaDescriptionNotReliedOn` | `#gateRail` 与 `#gateTitle + .role` 均通过 `aria-describedby` 指向存在且 sr-only 的技术说明节点，文本含 `HUMAN_GATE/人工闸门/审稿/定稿/阻断`；`aria-description` 可保留作渐进增强或移除 | `gateDescAudit`：gateRail 与 gateRole 仅有 `aria-description`，`describedby=""`、`descExists=false`、`descSrOnly=false` → 失败 | 新增 sr-only 说明节点（如 `#gateTechDesc`），两个元素加 `aria-describedby`；保留/移除 `aria-description` 均可 |
| 8 | F-T22-08（原 15）resizer `aria-valuetext` | `resizerSemanticsAndKeys` | `role="separator"`、valuemin=300/max=560、label「调整工作台宽度」、tabindex=0；`aria-valuetext` 含当前值与「像素/px」，并在 ArrowLeft/Home/End/Enter、拖动、双击重置后与 `aria-valuenow`/面板宽度同步（348→332→300→560→348；拖动 -40px→388；双击→348） | 键盘/拖动/双击数值与宽度均同步（332/300/560/348、拖动 388、双击 348），但 `aria-valuetext=null`（base 与全部操作后均 null）→ 失败 | 设置 `aria-valuetext`（如「348 像素」）并在 `applyWbWidth/setWbWidth` 统一更新，覆盖键盘/拖动/重置/双击 |
| 9 | F-T22-09（原 16）禁用原因 | `disabledControlsExposeReason` | 初始态「暂停」、可定稿态「暂停」与「单步」（4 视口 × 3 = 12 个 must 控件）禁用时均有 `aria-describedby` 指向存在且 sr-only 的原因文本，不只靠 title/disabled | `disabledControls` must 12 项全部 `describedby=""`、`descExists=false`、`descSrOnly=false`（如初始/可定稿暂停、可定稿单步仅 disabled；单步仅 title）→ 失败 | 为上述 3 类禁用控件补 sr-only 原因节点 + `aria-describedby`；title 仅作补充 |
| 10 | F-T22-10（原 17）Markdown 草稿标题 | `mdSingleH1`、`mdNoDuplicateHeadings`、`mdDraftEmbeddedAsH1` | 导出 Markdown 单一 h1；草稿标题整体降级（h1 不出现、无重复标题、无向下跳级）；草稿内容不丢失（含「研究备忘：影响高中生数学成绩的关键因素」「主张台账」与 ≥12 个 claim id） | `md`：h1=2（草稿 `# 研究备忘…` 位于第 183 行、draftHeadingLevels=[1]）；重复标题「1. 研究问题与范围」「3. 研究设计」各 2 次；草稿内容保留=true、draftClaimIds=12；→ 失败 | 拼接草稿时整体降级标题（`#`→`###` 并加「草稿」前缀或引用块）避免与主文档重名；保留草稿全部内容；**同步更新导出哈希/常量（g1/t19c/t21a/t22a）** |
| 11 | F-T22-11（原 18）主张名称过长 | `a11yClaimNamesConcise` | 12 个 `.wb-claim` 的 aria-label 均 ≤160 字，含 claim ID 与状态/计数（证据卡/复算值/审稿发现/支持/较弱/待验证等）；选中主张详情 `.dc-text` 含完整主张文本；T-22B 重名控件 0 不回归（`a11ySameNameControlsDistinguishable` 保持 PASS） | 最长 210 字（clm-001 177、clm-002 183、clm-003 210 等超 160）；ID/状态字段存在；选中主张详情含完整文本；`claimBad` 报长度 → 失败 | 将 aria-label 截断为「主张 clm-xxx：<简短摘要>；状态；证据卡 N；复算值 N；审稿发现 N」≤160 字；完整主张放 `.dc-text` 或 `aria-describedby`；保持上下文后缀避免重名 |
| 12 | F-T22-12（原 19）finding-head 重复「阻断」 | `a11yFindingHeadNameNoDuplicateSeverity` | 5 个 finding-head aria-label 中「阻断」最多出现 1 次，且保留严重级别（阻断/建议/提示）、状态（待处理/已处理/已解决/已接受/已改写/人工覆盖）、claimId、findingId | 5 条均含 2 次「阻断」（例「阻断 · 过度推断 · 待处理 · 阻断 · clm-011 · fnd-003」）；字段齐全但 dup=true → 失败 | 状态标签去重（如只保留「待处理」或合并为「阻断 · 待处理」），保留严重级别/状态/claimId/findingId |
| 13 | 观察项：暂停 toast 残留 | `liveStatusChipAccurate`（并入，未新增 check id） | 暂停后 2.6s 内点击「继续」并进入闸门时，状态切换/进入闸门应清理 toast 与定时器；继续后（resume）与闸门态 `#toast` 不应仍可见且文本为「已暂停…」 | `staleToasts`：resumeToast 与 gateToast 均 `opacity=1`、`display=block`、`visibility=visible`、`hidden=false`、text=「已暂停 · 点击「继续」或「单步」推进」；同时 statusChip 文本本身准确 → 检查失败仅因 toast 残留 | 在状态切换（暂停→继续/运行/闸门/可定稿/完成）时统一 `hideToast()` 并清理定时器；保留暂停态显示「已暂停…」提示 |

### 覆盖核对

- 13/13 项均有「当前失败、修复后应通过」的断言；12 项 P2 对应 12 条 findings；观察项并入 `liveStatusChipAccurate`（`failedChecks` 可见，不新增 finding 编号，不改变 P0/P1=0 与退出码 0）。
- 未删除/未弱化任何既有断言；`t22a` 检查数保持 **48**、check id 不变；`g1`/`t19c`/`t20b`/`t21a` 未修改（本任务不需要改 release 常量或导出哈希；T-23B 修改 Markdown 导出后需按新值同步这些脚本常量）。
- 修复后验收口径：**`t22a` 48/48 全部通过、failedChecks=[]、findings=[]、退出码 0**（届时不再只是「0 开放 P0/P1」）。

## 4. 回归基线（T-23A 分支，产品代码/既有脚本未改）

```text
$ sha256sum release/study-agent.html && wc -c release/study-agent.html
886d7a42d7ba916b633e885f96092bf2124739f612aa6a05853cd84ecda685e8  release/study-agent.html
676635 release/study-agent.html

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 234  # pass 234  # fail 0   （退出码 0）

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 63, "passed": 63, "failed": 0 } }

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }

$ node tests/redteam/t21a-a11y-export-selftest.mjs
{ "ok": true, "nodeChecksPassed": "23/23", "chromeChecksPassed": "28/28", "failedChecks": [], "findings": [] }

$ node tests/redteam/t19c-internal-selftest.mjs
{ "ok": true, "total": 12, "failed": 0 }

$ node tests/redteam/t20b-visual-selftest.mjs
{ "ok": true, "total": 4, "failed": 0 }

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 145, "privacyFindings": 0, ... }
$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 145, "findings": [] }
```

> 说明：`check`/`privacy` 在新增本文档前为 144 文件 0 命中（任务给定回归基线）；新增 `docs/qa/t23-p2-cleanup.md` 后为 **145 文件 0 命中**。

## 5. 限制与未覆盖项

- **非真实读屏器人工走查**：未运行 NVDA、VoiceOver、JAWS、TalkBack；结论仅基于 Chrome 157 的 AX 树、DOM 属性、live 属性、真实键盘/鼠标事件与 Markdown 文本解析；不构成无障碍合规或「读屏器验收通过」。
- **T-23A 只建立验收断言基线**：不修产品代码；当前 16 个失败检查是 T-23B 的修复目标；修复后应 48/48 全部通过。
- **未覆盖**：Edge/Firefox/Safari、真实移动设备/触屏读屏手势、高对比度/强制色、语音控制软件、真实语音播报顺序/打断/延迟；非可运行路由结果页、失败态、人工改写/覆盖提交后的完整闸门态、证据卡子视图展开细节、回放结果详情、下载落盘内容。
- **T-23B 需同步的相邻断言**：(a) 添加 skip link 后初始 Tab 序列首站变为 skip link，需同步 `t21a`/`t22a` 初始焦点断言（不弱化，保留原控件可达）；(b) 草稿标题降级会改变导出 Markdown 字节/哈希，需同步 `g1`/`t19c`/`t21a`/`t22a` 的导出哈希与 release 常量；(c) `aria-valuetext`/`aria-describedby` 变更后确认 `g1` 的 386 项与 `t20b` 4 视口断言不回归。
- **数据与口径**：图表数据要点校验基于固定时钟内置演示的真实分析产物（correlations/group means/n，UCI 395 行）；不编造数值；快速画像 CSV 仅用真实 UCI `student-mat.csv`；结构化 5 秒/60 秒/T0-T1 保持 0/0；**G1 Gate 仍未签核**。
- **Edge**：负责人本机 Windows Edge 158 当前 main 实测 smoke 59/59、红队 386/386（首次 EBUSY 竞态重试通过），来源为负责人本地补测、非团队环境；团队环境未运行 Edge。
