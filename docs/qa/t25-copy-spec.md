# T-25C 红队 · 文案与规格独立复验（第一段：断言与基线）

> 日期：2026-12-19  
> 口径：**内部自动化复验（非真人测试；非真实读屏器人工走查；非真实语音播报实测）**；不构成「读屏器验收通过」「无障碍合规」或「用户可用」证明。  
> 基线：main **`48b85c5`**（T-24C 已并入）；release `release/study-agent.html` **688,457 B / SHA-256 `e78e8b2b…cc31`**（未改动）。  
> 分支：`test/t-25c-copy-spec`（从 `48b85c5` 新建）；本轮第一段仅改 `tests/redteam/*.mjs` 与本文档；**未改产品代码、`scripts/`、`release/`、`design/`、`tests/unit/`、`tests/redteam/*.test.js`**。  
> 口径：**G1 Gate 仍未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；团队环境未运行 Edge。  
> 状态：**第一段完成（预期红基线）**；等待 T-25B 工程 head 后进入第二段（`g1-runtime.redteam.test.js` 导出断言）与第三段（最终复验）。

## 1. 断言同步矩阵（不删改、不弱化）

| 脚本 | 项数 | 本轮同步（T-25 文案/规格） | 基线（main `48b85c5`） |
|---|---|---|---|
| `tests/redteam/t24a-flow-visual-selftest.mjs` | 31 → **37**（新增 6 项、保留原有 31 项；原 ID 不删） | 新增/补强：`exportCopySpec`、`welcomeEntriesOk`（≤420 padding 4px 12px / gap 8px / min-height 56px / 同宽 / 自然高度）、`routeReceiptCopyOk`、`gateButtonSizeSpecOk`（≤420 动作与表单按钮 ≥40px；桌面/768 28px）、`gateStateCopyOk`（覆盖/手动改写/接受修改状态与定稿摘要/导出预览）、`oldCopyZeroResidue`（旧文案 9 类零残留，统计提示「相关 ≠ 因果」除外）、`gateJump320TitleVisibleOk`（320 去处理后首条 finding 头+标题完整可见）；保留 320 首动作 ≤1,280px、导出双标签、主张详情、无悬空 `aria-controls` 等 | **29/37 通过；8 项预期红；exit 1** |
| `tests/redteam/g1-ui-chrome.redteam.mjs` | **386**（保持） | `FORBIDDEN_MAIN_COPY` 增补旧文案 8 类（「≠」按闸门/导出语境检查，统计提示「相关 ≠ 因果」不计）；T19 本地化动作名 `接受修改/手动改写/写理由覆盖`；闸门 intro 去旧文案；改写状态 `已手动改写` + toast `手动改写生效`；路由回执 tag `已进入内置演示` 且无「已路由」；导出 md 说明/表头/旧文案断言；320 闸门动作/表单按钮 ≥40px、桌面/768 28px；320 双入口 gap 8px / padding 4px 12px / 自然高度 | **370/386 通过；16 项预期红；exit 1** |
| `tests/redteam/t19c-internal-selftest.mjs` | **12**（保持） | 预览/导出本地化动作名与可见标签更新为 `接受修改/手动改写/写理由覆盖`，并断言旧文案零残留；导出 md 断言新说明 `人工覆盖，不算系统通过（标记为 overridden，不记为已处理）` 与 `手动改写文本`；release 688457 / md 48808 / bundle 317644 / dossier `fbab…` 常量保持当前 main（T-25B 后第三段同步新值） | **12/12 案例失败 `t19aTruthAndConsistency`；exit 1** |
| `tests/redteam/t22a-screenreader-semantics-selftest.mjs` | **48**（保持） | 仅同步可访问名称正则允许 `已手动改写`（不影响当前「待处理」态断言） | **48/48 通过**（基线预期绿） |
| `tests/redteam/t20b-visual-selftest.mjs`、`t21a-a11y-export-selftest.mjs` | 4 / 52 | 本轮无改动（导出哈希常量待 T-25B 后第三段同步） | 基线预期通过 |

- **导出哈希**：T-25B 将改动 `export.js` 第 7 节说明/表头与预览文案，固定时钟 Markdown、dossier 产物哈希、bundle 哈希与 §1–9 归一化哈希都会变化；第一段保持当前 main 常量（`48808 / f55c107f…48a`、`317644 / 05571bf1…d3be`、`fnv1a64:fbab2020f58f1630`、§1–9 `c9a3fad2…1167`）以便基线只暴露文案/规格缺口，第三段在工程 head 上重新计算并同步。
- **CI 保护**：`tests/redteam/g1-runtime.redteam.test.js` 的导出定稿断言（「不伪装成系统通过」→「人工覆盖，不算系统通过（标记为 overridden，不记为已处理）」）**本段未改**，避免当前 main 上 `npm test` 变红；保留到第二段在工程 head 上单独小 PR 处理。

## 2. 旧文案分布（main `48b85c5` 源码）

| 旧文案 | 位置（当前 main） | 影响面 |
|---|---|---|
| `人工改写` | `src/ui/app.js:325,341,371,589,649,1401,1415,1830,1833,1836,1960,3595,3618`；`src/ui/dossier-preview.js:24`；`src/harness/export.js:375`（表头 `人工改写文本`）；`src/harness/agents.js:645`（claim note） | 改写状态/Toast/定稿摘要/主张无证据提示/导出预览/导出 Markdown/运行时 claim note |
| `采纳修改` | `src/ui/app.js:143`（审稿阻断说明）；`src/ui/dossier-preview.js:23,41` | 闸门说明折叠块、导出预览「人工决定」分布 |
| `人工覆盖（不算系统通过）` / `人工覆盖不等同于系统通过` / `覆盖不算系统通过` / `带理由忽略` / `带理由覆盖` | 当前 UI 主流程已基本清零（T-24B/T-24C 后），仅历史文档/演示脚本保留（不在产品可见面） | 回归扫描防回流 |
| `不伪装成系统通过` | `src/harness/export.js:381`（导出说明行） | 导出 Markdown |
| `≠`（旧覆盖文案） | 主流程已无「写理由覆盖 ≠ 系统通过」；`src/ui/app.js:1091` 为统计提示「相关 ≠ 因果」（**保留**，不计旧文案） | 回归扫描防回流（仅闸门/导出/动作语境） |
| `已路由`（重复标签） | `src/ui/app.js:952`（路由回执 `.route-tag`） | 内置演示路由回执 |
| `接受建议 N 条`（与动作名不一致） | `src/ui/app.js:1400` | 定稿摘要 |

> 注：旧文案 9 类指 `人工改写 / 采纳修改 / 人工覆盖（不算系统通过） / 人工覆盖不等同于系统通过 / 覆盖不算系统通过 / ≠ / 不伪装成系统通过 / 带理由忽略 / 带理由覆盖`；统计提示「相关 ≠ 因果」保留，不算旧文案。

## 3. 规格缺口（main `48b85c5` 实测）

| 规格 | 期望 | 基线实测 | 结论 |
|---|---|---|---|
| 旧文案零残留 | 闸门/覆盖/改写/可定稿/导出/工作台/全局可见文本无旧文案 | t24a `oldCopyHits`：`人工改写`（改写/可定稿/导出/工作台/320-768 闸门）、`采纳修改`（闸门/覆盖/改写/导出）；导出 md `mdOldHits=["人工改写","不伪装成系统通过"]` | **缺口** |
| 三动作与状态统一 | 动作/图例/状态/Toast/定稿摘要/导出预览统一 `接受修改/手动改写/写理由覆盖`、`已手动改写`、`人工覆盖，不算系统通过` | 改写后 `headStatus=已人工改写`、`editedResult=已人工改写…`；定稿摘要 `接受建议 1 条 · 人工改写 1 条`；预览 `采纳修改/人工改写` | **缺口** |
| 导出说明唯一写法 | 含 `人工覆盖，不算系统通过（标记为 overridden，不记为已处理）` + `手动改写文本`，保留 `overridden` +「不算系统通过」 | 现有 `> 人工覆盖，不算系统通过（override 标记为 overridden，不伪装成系统通过）`；表头 `人工改写文本`；新说明/新表头缺失 | **缺口** |
| 路由回执 | 无「已路由」；标签 `已进入内置演示` + 标题/aria 含 `内置证据链演示` | tag=`已路由`；title=`路由结果 · 内置证据链演示`；aria=`路由结果：内置证据链演示` | **缺口** |
| ≤420px 闸门按钮 | 动作按钮与表单按钮高度/min-height ≥40px；桌面/768 28px | 320：动作 28px/`min-height:28px`、表单按钮 28px；1440/1024/768：28px（符合） | **缺口（仅 ≤420）** |
| 320 首动作距离 | ≤1,280px | **1274px**（1440=278、1024=307、768=1959 非阈值） | **通过** |
| 320 去处理后首条 finding 头+标题 | 头部与 `.f-title` 完整在 stream 可视区、不裁切 | headVisible=true、titleVisible=true（`过度推断`，scrollW=clientW=226，rel≈8） | **通过**（保持断言） |
| 320 双入口规格 | padding `4px 12px`、gap `8px`、min-height `56px`、同宽、自然高度 | padding 4px 12px ✓、min-height 56px ✓、宽 270=270 ✓、自然高度 71.25/56.25 ✓；**gap=4px** | **缺口（gap）** |
| 320 工作台标签/主张详情/导出双标签/无悬空 aria-controls（T-24 已关闭） | 保持 | t24a 相关断言通过 | 保持 |

## 4. 基线「预期红」实际输出（main `48b85c5`，Chrome 157.0.8103.38 / Node v22.23.4）

### 4.1 `t24a-flow-visual-selftest.mjs`（29/37 通过；8 项预期红；exit 1）

```text
$ node tests/redteam/t24a-flow-visual-selftest.mjs --report /tmp/t25-t24a-main.json
EXIT:1
checksPassed 29/37
failedChecks [
  "exportCopySpec",
  "welcomeEntriesOk",
  "routeReceiptCopyOk",
  "gateButtonSizeSpecOk",
  "gateStateCopyOk",
  "exportPreviewContentOk",
  "workbenchTabsLayoutOk",
  "oldCopyZeroResidue"
]
gating { openP0: 0, openP1: 8, openP2: 0, openP0P1: 8 }
```

- 关键证据：`welcome 320 entriesGap=4px`；`actionButtons=28px/minHeight 28px`、`formButtons=28px/28px`；`receipt.tag=已路由`；`rewrite.headStatus=已人工改写`；`ready.finalizeText` 含 `接受建议 1 条 · 人工改写 1 条`；导出预览含 `采纳修改/人工改写`；导出 md `mdOldHits=["人工改写","不伪装成系统通过"]`、`hasNewExportNote=false`、`hasManualHeader=false`、`hasOldManualHeader=true`；`oldCopyHits` 覆盖 `人工改写`、`采纳修改`。
- 通过项包括：320 首动作 1274px、320 去处理后 head/title 可见、桌面/768 按钮 28px、320 首屏双入口其余规格、工作台四标签、无悬空 `aria-controls`、4 视口溢出/裁切/对比度/字号、零错误零外链。

### 4.2 `g1-ui-chrome.redteam.mjs`（370/386 通过；16 项预期红；exit 1）

```text
$ node tests/redteam/g1-ui-chrome.redteam.mjs
EXIT:1
{ "ok": false, "summary": { "total": 386, "passed": 370, "failed": 16, "failedIds": [
  "A.run-7-phases-human-gate-blocked",
  "A.accept-edit-empty-guard-and-ready-state",
  "A.export-modal-integrity",
  "T19A.browser-export-preview-bundle-truth-and-export-consistency",
  "C.wg104-320-welcome-first-screen-order-and-entry-visible",
  "T13.spacing-computed:320-idle-and-welcome-mech-dedup",
  "C.wg101-320-jump-fixed-bar-collapses-summary-offset8-title-actions-visible",
  "C.wg101-320-jump-summary-item-collapses-offset8-title-actions-visible",
  "C.wg106-320-export-modal-default-summary-preview-collapsed-4-buttons-visible",
  "G.wg103-accept-all-main-copy-no-claim-ids",
  "T15.builtin-demo-receipt-role-position-tech-no-focus-steal",
  "T15.builtin-receipt-persists-at-gate-not-in-export",
  "T17.320-single-column-stacked-no-overflow-decision-present",
  "T17.320-decision-area-reachable-3-actions-visible",
  "T17.320-override-form-visible-focus-reason-guard-cancel",
  "T17.320-action-hit-test-and-accept-resolved-badge2"
] } }
```

- 失败归类：① 旧文案（`A.run-7…` intro「采纳修改」；`A.accept-edit…` 已人工改写/人工改写生效/定稿 mini-note；`A.export-modal-integrity` 预览 `人工改写/采纳修改`；`T19A…` 预览与导出 md；`C.wg106…` 320 导出预览旧文案；`G.wg103…` 可定稿主文案 `人工改写`）；② 路由回执 `T15` ×2（`已路由`）；③ 320 闸门按钮高度 `C.wg101` ×2、`T17.320-*` ×4（28px < 40px）；④ 320 双入口 gap `C.wg104` + `T13.spacing-computed:320`（4px ≠ 8px）。

### 4.3 `t19c-internal-selftest.mjs`（12/12 案例失败 `t19aTruthAndConsistency`；exit 1）

```text
$ node tests/redteam/t19c-internal-selftest.mjs
EXIT:1
# 12 cases × t19aTruthAndConsistency=false
# breakdown: summaryPreviewOk=false, exportConsistentOk=false, modalStructureOk=false, noVisibleEnums=false
# 其余 flags（t19aKeyboard / t19aAccessibleNames / t19b* / zeroExternal / zeroErrors / noStorage / contrastOk / noOverflow）全部 true
```

- 原因：预览/导出仍为 `采纳修改/人工改写`，导出 md 仍为 `不伪装成系统通过` + `人工改写文本`，缺少新说明行与新表头；导出哈希 `mdHashUnchanged` 仍与当前 main 一致（T-25B 后第三段同步）。

## 5. CI 与第一段 PR 约束

- 第一段 PR 仅包含 `.mjs` 脚本（`t24a`、`g1`、`t19c`、`t22a` 的预期同步）与本文档；**不含** `tests/redteam/g1-runtime.redteam.test.js` 修改。
- CI 命令实测（main `48b85c5` + 本分支改动）：`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` → **247/247 通过**（`.mjs` 不参与 `npm test`；`g1-runtime` 旧导出断言在 T-25B 前保持绿）；`node scripts/check.mjs` → `ok true, filesScanned 151, privacyFindings 0, dataSource ok`；`node scripts/privacy_scan.mjs` → `ok true, filesScanned 151, findings []`（新增本文档后文件数 150→151，0 命中）。
- **第二段**：工程 head 提供后，以其为 base 单独小 PR 只改 `g1-runtime.redteam.test.js` 导出定稿断言（仍断言 `overridden` 与「不算系统通过」），CI 通过后由工程并入其分支。
- **第三段**：工程合入新 main 后，独立复验旧文案零残留、三动作/状态/导出一致、320 ≥40px 与首动作 ≤1,280px、首条 finding 头+标题可见、双入口规格；同步 release/导出哈希常量；`t24a` 全绿 findings 0；`g1` 386、`t19c` 12、`t20b` 4、`t21a` 52、`t22a` 48、Node ≥247、smoke ≥64、privacy 0、build 一致；四视口 0 溢出/裁切/对比度回归。

## 6. 限制

- 内部自动化断言与真实 Chrome 检查；非真人、非真实读屏器（NVDA/VoiceOver/JAWS/TalkBack）人工走查，不构成无障碍合规或用户可用证明。
- 仅 Chrome 157.0.8103.38（Linux 容器）；未覆盖 Edge/Firefox/Safari、真实移动设备/触屏手势、高对比度/强制色、语音控制软件；团队环境未运行 Edge。
- 统计提示「相关 ≠ 因果」按 T-25 口径保留，不作为旧文案「≠」命中；如负责人要求全页零「≠」需另行确认规格。
- 第一段预期红为设计内结果，不代表产品回归；在 T-25B 合入前不应将 `.mjs` 全绿作为合并门槛。
- 口径：**G1 Gate 尚未签核**；结构化 5 秒/60 秒/T0-T1 保持 0/0。
