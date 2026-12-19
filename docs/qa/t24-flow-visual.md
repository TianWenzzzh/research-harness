# T-24A 关键流程体验与视觉再走查 · 红队自动化基线

> 日期：2026-12-19  
> 口径：**内部自动化走查（非真人测试；非真实读屏器人工走查；非真实语音播报实测）**。本文不是「读屏器验收通过」，不是「无障碍合规」，也不是「用户可用」证明。  
> 基线：main **`aaa5246`**（T-23 已收口）；release `release/study-agent.html` **686,024 B / SHA-256 `e6fee7ae6f873eec8c41f31da93f4a1d14e22a326b0a3fe093ddfe55d7145a8c`**（未改动）。  
> 口径：**G1 Gate 仍未签核**；本任务非 Gate 签核；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；未改产品代码、现有测试脚本（t21a/t22a/g1/t19c/t20b）、`scripts/`、`release/`、`design/`；未改 T-21A 门控。  
> 分支：`test/t-24a-flow-visual`（从 `aaa5246` 新建）；仅写 `tests/redteam/t24a-flow-visual-selftest.mjs`（新增）与 `docs/qa/t24-flow-visual.md`（新增）。

## 1. 环境与复现

- 环境：Linux 容器（非交互）；Node **`v22.23.4`**；真实 Chrome **157.0.8103.38**（`/opt/google/chrome/chrome`；脚本支持 `CHROME_BIN`）。
- 视口：**1440×900、1024×768、768×1024、320×720**；输入使用内置演示、真实 UCI `src/data/uci-student-performance/student-mat.csv`（与 `public-samples/uci-student-performance.source.json` 校验的同一真实公开数据）及确定性合成宽表（仅用于列名/滚动测试，不冒充真实数据/用户）。
- 复现命令：

```text
$ node tests/redteam/t24a-flow-visual-selftest.mjs --report private/t24a/report.json
```

- 门控策略（写入报告 `policy`/`gating`）：**P0/P1 失败退出码 1；P2 仅记为 findings 并允许退出码 0**。首轮基线允许 findings 非空。
- 本轮结果：**31 项检查，30 通过 / 1 失败；findings 1 条（P0=0 / P1=0 / P2=1）；退出码 0**；4 视口 0 运行时错误、0 外部请求。

## 2. 检查矩阵与结果

| 维度 | 检查 id | 方法/口径 | 结果 |
|---|---|---|---|
| 基线 | `releaseConstantMatches` | 读取 release 计算大小/SHA-256（686024 / `e6fee7ae…5a8c`） | PASS |
| 首屏 | `welcomeEntriesOk` | 4 视口双入口可见/可点/在视口内/不重叠/有名称/页面横向溢出 0 | PASS |
| 首屏 | `welcomeBoundaryOk` | `#welcomeBoundary` 文本完整、scrollW≤clientW+1、不与入口/机制列表重叠、在视口内 | PASS（320：scrollW=270=clientW，overlap=0） |
| 长问题 | `longQuestionInputOk` | 输入 296 字含中文/换行/English/符号；valueLen 保持、无横向溢出、高度 ≤120px、页面溢出 0 | PASS（4 视口 valueLen=296，scrollW=clientW，height=108） |
| 长问题 | `longQuestionRouteOk` | 点击运行后路由回执 `#routeResult` 与用户气泡可见/不溢出/不裁切/无 undefined/NaN | PASS（4 视口 scrollW=clientW，page overflow 0） |
| 快速画像 | `quickErrorsOk` | 空/纯空白/仅表头/列数不一致/重复列名 5 类错误：role=alert、errorId、`#newCsv aria-invalid=true`、`aria-describedby` 指向错误、焦点 `#newCsv`、无结果 | PASS（5 类 × 4 视口均 `newFormError`/`newCsv`） |
| 快速画像 | `quickRealCsvOk` | 真实 UCI CSV + 长问题（≥180 字）：4 表（caption/aria-label + `th scope="col"`）、4 个 `.stat-table-wrap` 可滚动适配、2 幅 `role=img` 图表、标题/结果标题不溢出、页面溢出 0、2 张等价数据表 | PASS |
| 快速画像 | `quickWideTableOk` | 12 列宽表含 60+ 字中文列名与 `<>\"&'` 特殊列名：4 表/4 wrap、modal 适配、页面溢出 0、长/特殊列名完整、下载按钮可达 | PASS |
| 快速画像 | `quickModal320ScrollOk` | 320 快速画像结果：modal 在视口内、底部按钮聚焦后可见（scrollH=5490 > clientH=646） | PASS |
| 快速画像 | `quickReopenCleanOk` | Esc 关闭→焦点回 `#btnQuickProfile`、背景恢复；重开无旧结果/输入/错误；取消后焦点回 `#btnQuickProfile` | PASS |
| 快速画像 | `quickToastAvoidOk` | 点击导出画像报告触发 toast：可见、在视口内、与弹窗按钮/弹窗重叠面积 0 | PASS（overlapButtons=0、overlapModal=0） |
| 闸门 | `gateThreeColLayoutOk` | 1440/1024 `gateBoard` 三列同排不重叠；768/320 单列堆叠不重叠；列在视口内、页面横向溢出 0 | PASS（1440/1024 cols=3、distinctLefts=3、sameRow=true；768/320 cols=3、distinctLefts=1、sameRow=false） |
| 闸门 | `gateLongClaimOk` | 最长 `.gd-claim` ≥120 字且不横向裁切/溢出 | PASS（147 字，scrollW=clientW，fits=true） |
| 闸门 | `gateFindingExpandOk` | 5 条 finding 展开/收起；第二张头点击后 `aria-expanded=true` 且 body 可见、页面溢出 0 | PASS |
| 闸门 | `gateFormValidationOk` | 忽略表单：空/纯空格禁用并提示「不能为空」；220+ 字理由启用、不横向溢出；`aria-describedby=gateHint` | PASS（空/空白 disabled=true；252 字 disabled=false） |
| 闸门 | `gateActionCopyConsistent` | 三个动作按钮文本 vs 图例 h3 文案一致性 | **FAIL → F-T24-01（P2）** |
| 闸门 | `gateOverrideWordingOk` | callout、忽略按钮 aria-label、图例均明示「人工覆盖，不算系统通过」/「写理由覆盖」 | PASS |
| 闸门 | `gateFirstActionDistanceOk` | 320 首个 `[data-gate-action="accept"]` 相对 `#gateCard` 顶部距离 ≤1280px | PASS（320=1248px；记录：768=1933px，非本阈值口径） |
| 导出 | `exportModalLayoutOk` | 4 视口弹窗适配视口/页面溢出 0/5 个按钮；320 关闭按钮与底部按钮可见；无 undefined/NaN | PASS（320 modal 64..712 within 720；lastBtn/closeBtn inViewport） |
| 导出 | `exportPreviewContentOk` | 证据来源表（aria-label、5 行、7 个 `scope="col"`、wrap `overflow-x:auto`）、2 幅图表（aria-label+desc 141/122 字）、预览文本 >1000 字 | PASS |
| 导出 | `exportToastAvoidOk` | 导出弹窗点击下载触发 toast：可见/在视口内/与按钮和弹窗重叠 0 | PASS |
| 导出 | `exportCloseFocusReturnOk` | Esc 关闭导出弹窗：焦点回 `#btnRun`，`#app` inert=false/aria-hidden=null | PASS |
| 导出 | `exportMarkdownClean` | 固定时钟导出 Markdown 无 `undefined`/`NaN`/`[object Object]`/`TODO`/`占位`/占位符 | PASS（badTokens=[]、placeholders=[]） |
| 导出 | `exportMarkdownOutline` | 单一 h1、无向下跳级/重复标题；两图表章节均有数据表/SVG/desc/来源；证据来源表存在 | PASS（h1=1、skips=[]、dups=[]、charts 2 均 hasTable=true；bytes=48792、sha=`ae605b8e…5cea6`） |
| 工作台 | `workbenchTabsLayoutOk` | 可定稿/完成后四标签：选中/panel role=tabpanel/抽屉适配/关闭按钮可见/关闭后焦点返回；无 undefined | PASS（4 标签均 selected 对应、wbFits/panelFits=true、关闭焦点 `btnWbToggle`） |
| 工作台 | `workbenchEmptyGuidanceOk` | 初始未运行四标签空态引导文本、无横向溢出 | PASS（evidence/gate/trace `.wb-empty`，文本非空、overflow=0） |
| 全局 | `globalOverflowClipOk` | 4 视口关键状态（初始/快速画像/宽表/闸门/导出/工作台/全局）document/body 横向溢出与真实裁切扫描 | PASS（全部 overflow=0、clip.items=[]） |
| 全局 | `globalContrastOk` | 关键状态文本对比度扫描 | PASS（4 视口最低对比度 5.26:1，0 违规） |
| 全局 | `globalTypographyOk` | 关键状态字号档位扫描（允许 7.5/11/12/13/14/16/18/27） | PASS（offenders=[]） |
| 文案 | `copyLegacyTermsAbsent` | 扫描可见文本旧名「研枢」「对证」；并记录重复句 | PASS（terms=[]；重复句 0） |
| 稳定性 | `zeroRuntimeErrorsAndExternal` | 4 视口 console/page/log 错误与外部请求 | PASS（0/0/0/0） |

## 3. Findings（P0 = 0；P1 = 0；P2 = 1）

### F-T24-01 · P2 · 三动作文案不一致：按钮「带理由忽略」vs 图例「写理由覆盖」

- **文件/行号**：`src/ui/app.js:1319-1321`（动作按钮可见文本：`接受修改` / `手动改写` / `带理由忽略`）、`src/ui/app.js:1356-1360`（图例 `gd-legend-item h3`：`接受修改` / `手动改写` / `写理由覆盖`）、`src/ui/app.js:1349-1352`（override callout 标题「写理由覆盖 ≠ 系统通过」）。
- **复现**：加载内置演示 → 进入人工闸门 → 对比 `#gateCard [data-gate-action]` 的可见文本与 `#gateCard .gd-legend-item h3` 文本。
- **DOM 证据**：4 视口一致：`actionTexts = ["接受修改","手动改写","带理由忽略"]`；`legend = ["接受修改","手动改写","写理由覆盖"]`。前两个动作一致，第三个按钮称「带理由忽略」，图例/callout 称「写理由覆盖」。
- **期望 vs 实际**：期望三个动作在按钮、图例、callout 使用同一动作名称（或显式标注同义映射），避免用户/读屏在操作与说明间建立错误对应；实际第三个动作存在「带理由忽略」与「写理由覆盖」两套名称（按钮 aria-label 为「带理由忽略：… · 人工覆盖，不算系统通过」）。
- **建议修复**：统一动作名称（例如统一为「带理由忽略」并在图例/callout 说明「即人工覆盖，不算系统通过」；或统一为「写理由覆盖」并同步按钮/aria-label/轨迹标签）。本任务只记录，不改产品。
- **建议失败测试**：`T24.gate-action-copy`：断言三个 `[data-gate-action]` 的可见文本/aria-label 动作名与图例 `h3` 一一对应（或存在显式同义映射表），且忽略/覆盖按钮含「人工覆盖，不算系统通过」。

### 观察（非 findings，供 T-24B/后续参考）

- **768 闸门首动作距离 1933px**（1440=234、1024=226、320=1248）：任务口径仅要求 320 ≤1,280px（通过）；768 单列时决策区仍在主张/审稿之后，若后续希望移动端更早触达动作，可评估列顺序/折叠策略。未列 finding。
- **导出预览 HTML 表格 1 张**（证据来源表 5 行、7 个 `scope="col"`）：图表数据表仅在导出 Markdown 章节（T-23B 设计）；预览中图表以 SVG + `<desc>` 数据要点呈现，未列 finding。
- **工作台初始 artifacts 标签**：`wb-empty` 类不在 artifacts 面板（显示产物概览/说明文本 112 字），evidence/gate/trace 有 `.wb-empty`；四标签均有可读引导，未列 finding。

## 4. 实际命令与输出

```text
$ sha256sum release/study-agent.html && wc -c release/study-agent.html
e6fee7ae6f873eec8c41f31da93f4a1d14e22a326b0a3fe093ddfe55d7145a8c  release/study-agent.html
686024 release/study-agent.html

$ node tests/redteam/t24a-flow-visual-selftest.mjs --report private/t24a/report.json
EXIT:0
ok true checks 30/31 failed ["gateActionCopyConsistent"]
gating {"policy":"P0/P1 failures exit 1; P2 recorded as findings and exit 0","openP0":0,"openP1":0,"openP2":1,"openP0P1":0}
findings ["F-T24-01 P2 三动作文案不一致（按钮「带理由忽略」vs 图例「写理由覆盖」）"]
```

### 回归基线（本轮未改现有脚本/常量，仅新增脚本与文档）

```text
$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 239  # pass 239  # fail 0

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 63, "passed": 63, "failed": 0 } }

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }

$ node tests/redteam/t19c-internal-selftest.mjs
{ "ok": true, "total": 12, "failed": 0 }

$ node tests/redteam/t20b-visual-selftest.mjs
{ "ok": true, "total": 4, "failed": 0 }

$ node tests/redteam/t21a-a11y-export-selftest.mjs
{ "ok": true, "nodeChecksPassed": "23/23", "chromeChecksPassed": "28/28", "failedChecks": [], "findings": [] }

$ node tests/redteam/t22a-screenreader-semantics-selftest.mjs
{ "ok": true, "checksPassed": "48/48", "failedChecks": [], "findings": [] }

$ node scripts/check.mjs        # ok true, filesScanned 148, privacyFindings 0（新增本文档前 147；任务给定回归基线 146 + 新脚本）
$ node scripts/privacy_scan.mjs # ok true, filesScanned 148, findings []
```

> 说明：T-24A 仅新增 `tests/redteam/t24a-flow-visual-selftest.mjs` 与 `docs/qa/t24-flow-visual.md`，因此 check/privacy 文件数由基线 146 → 147（新增脚本）→ **148（新增文档）**，0 命中；既有 8 项回归数字（239/63/386/12/4/52/48、privacy 0 命中）保持。

## 5. 限制与未覆盖项

- **非真人、非真实读屏器人工走查**：未运行 NVDA/VoiceOver/JAWS/TalkBack；未验证真实语音顺序/打断/延迟；不构成无障碍合规或「读屏器验收通过」。
- **自动化浏览器限制**：仅 Chrome 157.0.8103.38（Linux 容器）；未覆盖 Edge/Firefox/Safari、真实移动设备/触屏手势、高对比度/强制色、屏幕放大、语音控制软件。
- **未覆盖流程**：非可运行路由的其它问题类型（仅测长问题触发的一种）、失败态、人工改写/覆盖提交后的完整闸门与最终导出、回放结果详情、证据卡子视图展开细节、下载文件落盘内容逐字节校验（T-19C/T-21A/T-22A 已覆盖导出哈希与下载）；文件上传不存在（快速画像为粘贴 CSV，无长文件名输入控件），"长文件名/弹窗标题" 以长问题结果标题、长/特殊列名与固定导出清单名称验证。
- **宽表 CSV 为确定性合成数据**（仅用于列名/滚动/布局测试，不冒充真实用户数据或文献）；真实数据使用仓库 UCI `student-mat.csv`。
- **只记录不改产品**：F-T24-01 文案不一致仅记录，等待 T-24B/负责人决定是否修；不编造用户、截图或真实测试数据。
- **口径**：结构化 5 秒/60 秒/T0-T1 保持 0/0；**G1 Gate 尚未签核**；本任务非 Gate 签核。
- **Edge**：负责人本机 Windows Edge 158 当前 main 实测 smoke 59/59、红队 386/386（首次 EBUSY 竞态重试通过），来源为负责人本地补测、非团队环境；团队环境未运行 Edge。

---

# T-24C 独立复验（T-24B 修复关闭确认）

> 日期：2026-12-19  
> 口径：**内部自动化复验（非真人测试；非真实读屏器人工走查；非真实语音播报实测）**；不构成「读屏器验收通过」「无障碍合规」或「用户可用」证明。  
> 复验基线：main **`060bb461a03e977f893300df3a336c5f516f5a5e`**（T-24A 红队脚本 PR #71 + 设计走查 PR #72 已并入）；T-24B PR #73 head **`d7b37d9`**（分支 `fix/t-24b-flow-visual`；完整 40 位 SHA 见共享交接 `expected-head.txt`/`PR_BODY.md`）；release `release/study-agent.html` **688,457 B / SHA-256 `e78e8b2bf27c9c7adb6b6806329c92baf4496b2006988859ccc6f7d11c58cc31`**。  
> 本轮分支：`test/t-24c-flow-visual-reverify`（从 `d7b37d9` 新建）；仅改 `tests/redteam/` 6 个脚本的 release/导出哈希/文案与结构预期（不删改、不弱化检查项数）与本文档；**未改产品代码、`scripts/`、`release/`、`design/`**。  
> 口径：**G1 Gate 仍未签核**；本任务非 Gate 签核；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；团队环境未运行 Edge（仅负责人本机补测，见上）。

## 6. 脚本同步（保持 386 / 12 / 4 / 52 / 48 / 31 不删改、不弱化）

| 脚本 | 同步内容 | 结果 |
|---|---|---|
| `tests/redteam/t24a-flow-visual-selftest.mjs` | release 常量 688457 / `e78e8b2b…cc31`；固定时钟 Markdown 48808 / `f55c107f…48a`；**在既有 31 项检查内补强**：工作台四标签宽度/内边距/字号/计数隐藏、clm-006/012 主张派生文案与真实状态比对、320×720 边界句首屏（stream 内、scrollTop=0）、快速画像下载区先于图表/等价表/字段概览表/描述统计表、导出 ready/done 双标签、长问题标题 20 字截断+`title` 全文+`完整研究问题`详情、折叠 finding 无悬空 `aria-controls`、决策项 `gd-head → 涉及主张 → 动作/记录` 顺序、override 标点统一 | **31/31、findings 0、exit 0** |
| `tests/redteam/g1-ui-chrome.redteam.mjs` | release 与导出哈希常量（dossier 48808/`f55c…`、bundle 317644/`0557…`、dossier hash `fbab…`、§1–9 `c9a3…`）；旧文案 → 新口径（写理由覆盖 / 人工覆盖，不算系统通过 / 确认覆盖 / 覆盖理由 / 写理由覆盖：人工覆盖，不算系统通过）；320 紧凑欢迎块（padding 8px 12px、入口 gap 4px、锚点 `display:none` DOM 保留、保留 56px 双入口规格）；快速画像标题截断+详情、表格按 aria-label 定位；finding 折叠无悬空 `aria-controls`；T19A 本地化动作名 | **386/386** |
| `tests/redteam/t19c-internal-selftest.mjs` | release 与 md 哈希；`override → 写理由覆盖` 本地化与可见标签；快速画像 4 表按 aria-label 定位（字段概览 33 行 / 描述统计 16 行及表头不变）；4 个 `.stat-table-wrap` 新顺序（均值等价、覆盖等价、字段概览、描述统计）与 320 描述统计表滚动；AX 四个 region 名称全部断言 | **12/12** |
| `tests/redteam/t20b-visual-selftest.mjs` | release 常量；描述统计表 16 行按 aria-label 取数（新增字段概览表 33 行断言）；wrap 新顺序与 320 滚动表 `wraps[3]`；快速画像 Tab 焦点序列在下载按钮前移后继续走到表格/图表滚动区再结束 | **4/4** |
| `tests/redteam/t21a-a11y-export-selftest.mjs` | release 与导出哈希常量 | **52/52（23 node + 28 chrome + release）** |
| `tests/redteam/t22a-screenreader-semantics-selftest.mjs` | release 常量；`gateFindingExpandedSync` 同步为「展开项必须有有效 `aria-controls` 目标且可见；折叠项不得指向不存在目标（可无 `aria-controls`）」 | **48/48** |

## 7. 两个 P1 关闭确认

| 设计走查项 | 关闭证据（4 视口） | 结论 |
|---|---|---|
| **F-T24-01 · P1** 工作台四标签被裁切 | `#wbTabs`：1440/1024 `scrollWidth=clientWidth=323`、768 `345`、320 `269`；四标签全部 `inTabs=true`、`overflow=false`、宽高 >0；`.wb-tabs gap=0px`、`.wb-tab` 桌面/768 `padding 8px 4px`、`font-size 12px`、内部 `gap 0px`；320 保留既有左右 8px 内边距且计数 `display:none`，四标签总宽 244px ≤ 269px 完整可见；`prefers`/横向滚动兜底保留（`overflow-x:auto`） | **关闭** |
| **F-T24-02 · P1** 主张详情自相矛盾 | clm-006（`supported`，证据卡 0、复算值 5、分析产物 1）：`未挂接可引用证据卡。该主张由5 项复算值与1 个分析产物支持（见下方）；…`；clm-012（`needs_evidence`，证据卡 0、复算值 2、分析产物 1、阻断发现 2）：`未挂接可引用证据卡。该主张有2 项复算值与1 个分析产物可核对，但尚未达到证据支持门槛（核验：待核验），Reviewer 已生成 2 条阻断发现；…`；两者均不再出现「该主张未被证据卡或分析产物支持」；计数行保持 `证据卡 0 张 · 复算值 N 项 · 审稿发现 N 条`；证据/支持语义未改（`t19c` 12/12、`t21a` 52/52、`t22a` 48/48、`g1` 386/386） | **关闭** |

## 8. 低风险 P2 关闭确认与按记录不修项

| 设计走查项 | 关闭证据 | 结论 |
|---|---|---|
| **F-T24-03 · P2** 320 边界句首屏可读 | 320×720：`#welcomeBoundary` rect `473.7–538.7`，`#stream` `148.4–574.8`，`scrollTop=0`，`inStream=true`、`inViewportY=true`、`scrollWidth=clientWidth`、无重叠；1440/1024/768 同样 `inStream=true` | **关闭**（另见观察 O-1） |
| **F-T24-05 · P2** 快速画像下载区前移 | 4 视口真实 UCI 与宽表：`[data-profile-download]` 均在 `.quick-profile-charts`、等价数据表、字段概览表、描述统计表之前（`dlBefore*=true`）；1440/1024/768 `dlTop=351 < chartsTop=437 < colsTop=2725 < statsTop=3934`；320 `627 < 731 < 3084 < 4293` | **关闭** |
| **F-T24-07 · P2** override 标点与动作命名统一 | 4 视口动作按钮/图例均为 `接受修改 / 手动改写 / 写理由覆盖`；ignore `aria-label` 以 `写理由覆盖：` 开头并含 `人工覆盖，不算系统通过`；callout `写理由覆盖：人工覆盖，不算系统通过`；表单 label `覆盖理由（必填；记录为人工覆盖，不算系统通过）`、确认按钮 `确认覆盖`、空提示 `内容不能为空：请填写覆盖理由后确认。`、非空提示 `理由不能为空；人工覆盖，不算系统通过。`；闸门可见文案无旧变体（括号版/不等同/覆盖不算/≠）；导出 Markdown 含 `> 人工覆盖，不算系统通过（override 标记为 overridden，不伪装成系统通过）` | **关闭** |
| **F-T24-08 · P2** 导出动作双标签统一 | ready：顶部提示按钮可见 `导出研究档案` / aria `导出研究档案：完成提示`，定稿卡 `导出研究档案` / aria `导出研究档案：定稿卡`；done：两处均 `查看导出清单` / aria `查看导出清单：完成提示` 与 `查看导出清单：定稿卡`；4 视口一致且可见 | **关闭** |
| **F-T24-13 · P2** 长问题结果标题整段回显 | 4 视口长问题（114 字）结果标题为 `本地数据画像（仅本地）：` + 前 20 字 + `…`；`title` 属性保留全文（144 字符）；折叠 `<details class="lr-question-full"><summary>完整研究问题</summary>` 文本与输入全文一致，默认折叠；2 行截断样式生效且无横向溢出 | **关闭** |
| **F-T24-14 · P2** 折叠 finding 悬空 `aria-controls` | 初始/展开后 5 个 finding 头：展开项均有真实目标且 body 可见，折叠项 `aria-controls=null`（无悬空）；`t22a` 48/48、`g1` T18 Enter 展开/收起通过 | **关闭** |
| **F-T24-11 · P2** 决定卡「涉及主张」顺序 | 4 视口 5 个 `.gate-decision-item` 均 `gd-head → .gd-claim → body(.f-actions/.gd-note)`（`claimAfterHead=true`、`claimBeforeBody=true`）；320 首个动作距 `#gateCard` 顶部 **1274px ≤ 1280px** | **关闭** |
| T-24A 红队 finding（三动作文案不一致） | `gateActionCopyConsistent` 通过；`t24a` findings 0 | **关闭** |

**按 T-24B 记录仍不修（本轮确认未新增回归，不列 finding）**：设计走查 **F-T24-04**（1024 三栏 224.7px 偏窄）、**F-T24-06**（导出弹窗「展开 Markdown 原文预览」仍在长预览末尾）、**F-T24-09**（320/1024 首条 blocker 整卡仍需滚动）、**F-T24-10**（动作/表单按钮仍 28px 触控高度）、**F-T24-12**（320 双入口 padding 4px 12px 规格例外与高度不等，`min-height 56px` 保留）。

## 9. 实际命令与输出（T-24C 最终复验）

```text
$ node scripts/build.mjs && sha256sum release/study-agent.html && wc -c release/study-agent.html
e78e8b2bf27c9c7adb6b6806329c92baf4496b2006988859ccc6f7d11c58cc31  release/study-agent.html
688457 release/study-agent.html          # 构建可复现，与 T-24B head 一致

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 247  # pass 247  # fail 0

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 64, "passed": 64, "failed": 0 } }

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 150, "privacyFindings": 0, "dataSource": { "ok": true, "filesVerified": 3, "problems": [] }, "problems": [] }
$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 150, "findings": [] }

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }
$ node tests/redteam/t19c-internal-selftest.mjs
{ "ok": true, "total": 12, "failed": 0, "failedCases": [] }
$ node tests/redteam/t20b-visual-selftest.mjs
{ "ok": true, "total": 4, "failed": 0, "failedCases": [] }
$ node tests/redteam/t21a-a11y-export-selftest.mjs
{ "ok": true, "nodeChecksPassed": "23/23", "chromeChecksPassed": "28/28", "failedChecks": [], "findings": [] }
$ node tests/redteam/t22a-screenreader-semantics-selftest.mjs
{ "ok": true, "checksPassed": "48/48", "failedChecks": [], "gating": { "openP0": 0, "openP1": 0, "openP2": 0, "openP0P1": 0 }, "findings": [] }
$ node tests/redteam/t24a-flow-visual-selftest.mjs --report private/t24a/report.json
EXIT:0
{ "ok": true, "auditComplete": true, "checksPassed": "31/31", "failedChecks": [], "gating": { "openP0": 0, "openP1": 0, "openP2": 0, "openP0P1": 0 }, "findings": [] }
```

- **四视口回归**（1440×900 / 1024×768 / 768×1024 / 320×720）：`document/body` 横向溢出 0、真实裁切扫描 0、字号越界 0、运行时错误 0、外部请求 0；文本对比度最低 **4.93:1**（闸门状态「等待人工处理」，0 违规，≥4.5）。`t20b` 4 视口（1440/1366/640/320）最低对比度 5.20:1，裁切 0。
- **导出 Markdown**：固定时钟 `2026-12-18T00:00:00.000Z` 下 **48,808 B / SHA-256 `f55c107f8fc2c2b4a4b4da83c3a68ff2fe6e25fe15b241798e34a89027d9248a`**；单一 `h1`（1 个）、无跳级/重复标题、2 幅图表章节均含数据表 + SVG + `<desc>` + 来源、证据来源表存在；无 `undefined`/`NaN`/`[object Object]`/占位符。
- **320 首动作距离**：**1274px ≤ 1,280px**（1440=278、1024=307、768=1959 非阈值口径）。

## 10. 观察项（非 findings，不阻断 T-24C 结论）

- **O-1 · 320×640 旧 g1 视口下边界句需滚动约 4px**：320×720 首屏完整可读（473.7–538.7 在 stream 148.4–574.8 内）；但在 g1 的 320×640 视口，`#welcomeBoundary` 顶部 498.7 略低于 `#stream` 底部 494.8（约 3.9px），需滚 ~4px 才完全进入 stream 可视区（仍位于 640px 视口内）。T-24A 口径为 320×720，故 F-T24-03 关闭；记录供后续如需覆盖 320×640 时参考。
- **O-2 · 320 首动作距离余量 6px**：T-24A 记录 1248px，T-24B 因「涉及主张」前置到动作之前增至 1274px（+26px），仍 ≤1280；后续若再加高决定卡前缀内容可能触线。
- **O-3 · 768 首动作距离 1959px**（T-24A 记录 1933px）：任务阈值仅约束 320，768 单列决策区仍在主张/审稿之后，未列 finding。
- **O-4 · 最低对比度 4.93:1**：闸门状态「等待人工处理」低于 T-24A 文档记录的 5.26:1，但仍高于 4.5:1 普通文本阈值且 0 违规。
- **O-5 · 320 工作台标签内边距**：≤420 既有规则保留 `padding 8px 8px 8px`（桌面/768 为 T-24B 的 `8px 4px`）；320 四标签总宽 244px < 269px，完整可见无需滚动。

## 11. 限制

- 沿用 §5 全部限制：非真人、非真实读屏器（NVDA/VoiceOver/JAWS/TalkBack）人工走查，不构成无障碍合规或用户可用证明；仅 Chrome 157.0.8103.38（Linux 容器），未覆盖 Edge/Firefox/Safari/真实移动设备/高对比度/屏幕放大/语音控制；团队环境未运行 Edge。
- 本轮仅做 T-24B 修复的独立复验与脚本预期同步，未新增产品功能测试范围；未改产品代码与契约/统计/证据内容。
- 口径：结构化 5 秒/60 秒/T0-T1 保持 0/0；**G1 Gate 尚未签核**。
