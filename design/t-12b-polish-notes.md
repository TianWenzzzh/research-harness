# T-12B · G1 走查打磨规格映射（W-G1-01..07）

> 任务：T-12B（产品设计；只改 `design/`）  
> 日期：2026-12-17  
> 分支：`design/t-12b-g1-polish-spec`  
> 输入：`design/c2-spec.md` v1.1、`design/tokens.json` 1.1.0、`docs/product/g1-internal-walkthrough-20261217.md`（T-12A 内部模拟走查，基线 `main` `ef58490`；该文档在远端分支 `docs/t-12a-g1-walkthrough`，本任务只读未改）。  
> 输出：[c2-spec.md](c2-spec.md) v1.2、[tokens.json](tokens.json) 1.2.0、本映射说明。  
> 口径：**T-12A 为内部模拟走查（非真人、不计入测试数据、不产生用户原话或指标）**；结构化 5 秒 / 60 秒 / T0-T1 仍为 **0/0**；**G1 Gate 尚未签核**；本轮只更新设计规格与 tokens，**未改业务代码、未改 gate/契约逻辑、未新增功能/Agent/Flow、未更新方向稿 HTML**；W-G1 的工程实现与 Chrome/红队验收**待做**，不写成“已修复/已通过”。

## 1. 映射总表（W-G1-01..07 → 规格/tokens）

| 发现 | 级别 | 规格变更（c2-spec.md v1.2） | tokens 1.2.0 | 验收要点（工程/红队） |
|---|---|---|---|---|
| **W-G1-01** 320×640 人工闸门首条 finding 被 sticky 摘要挤出，标题/动作不可见 | P0 | §3.1 对话流；§3.4 B（≤420px 摘要 `position:static`、默认折叠 36px 一行、展开 `max-height:min(30vh,176px)` 内部滚动、每条单行）；§3.4 E 跳转/滚动（移动端先折叠摘要，偏移 8px；finding 动作前置）；§6 finding；§7.5；§8 ≤420px | `layout.blockerSummary.mobile`；`layout.gateCard.mobileBodyOrder`；`components.blockerSummary`；`components.finding.mobileBodyOrder`；`t12b.mapping[W-G1-01]`；`t12b.redTeamAcceptance` | 320×640 点击「去处理（N）→」/摘要条目后，目标 finding 头 `top >= stream.top + 8` 且不被摘要遮挡；首条 finding 标题完整可见（不截断）且 3 个动作按钮在可视区内；摘要默认折叠 ≤36px；无横向溢出 |
| **W-G1-02** 固定条/门控轨/摘要/解释/闸门卡重复；1366×768 摘要占流区 57%，首条 finding 动作需滚动 | P1 | §3.1 固定条/门控行/对话流；§3.4 A 固定条仅一句 + 按钮；§3.4 B 摘要头删「处理前不能定稿」、桌面 `max-height:148px`、紧凑 `112px`、每条一行；§3.4 C 解释卡移入闸门卡顶部 `<details>` 默认折叠；§3.4 E 去重表；§6 组件；§7 waiting_human/review_blocked；§7.5；§8 紧凑高度 | `layout.gateBar.singleSentence`；`layout.blockerSummary.{headNote,headHeightPx,itemHeightPx,maxHeightPx,compactHeight}`；`layout.blockerIntro.{placement,element,defaultOpen}`；`layout.gateCard.{blockedLead,chipBlocked}`；`blockerCopyDedup`；`t12b.mapping[W-G1-02]` | 固定条只一句；主文案「处理前不能定稿」只在固定条出现 1 次；摘要头无该句；解释卡在闸门卡内 details 默认 `open=false` 且每轮 1 个；gate-rail 可见文本不含 `HUMAN_GATE/REVIEW/FINALIZE`；1440 摘要 N=3 ≤148px；1366×768 ≤112px 且 `overflow-y:auto`，进入闸门首屏首条 finding 标题与 3 动作无需滚动可见 |
| **W-G1-03** 技术 ID/枚举进入主文案（`fnd-003`、`clm-011`、`overreach`、`accept_fix`、`RunBundle`、`SessionLog`、`supersedes`、`P0-5` 等） | P1 | §1；§3.4 B 摘要不显示 claim id（仅 aria-label/技术详情）；§5.1 新颜色；§5.2 新字阶；§6 新增 `techChip`/`techDetails` 组件、更新 finding/主张/表单/Toast/导出/新建/Agent 动作；§6.2 术语映射与主文案禁用清单；§7 状态；§9.2 ARIA | `terminology`（policy/mappings/forbiddenInMainCopy/toastCopy）；`color.techChip*`；`typography.roles.techChip/techDetails*`；`components.techChip`；`components.techDetails`；`components.finding.techDetails`；`layout.gateCard`；`t12b.mapping[W-G1-03]` | 主可见文案（除文件名与工作台技术区）不含 `fnd-`/`clm-`/`overreach`/`no_evidence`/`accept_fix`/`RunBundle`/`SessionLog`/`supersedes`/`P0-5`/`HUMAN_GATE`/`REVIEW → FINALIZE`；技术详情/灰 chip/aria-label/工作台/导出仍可追溯 `fnd-003`、`clm-011`；`P0-5` 全页面（含技术详情）不出现；Toast 白话无英文枚举 |
| **W-G1-04** 首屏未价值/结果先行，标题空泛，边界句排在主价值前 | P1 | §1；§2.4 边界句展示要求（下移、11px `#5d6675`、5.80:1、不折叠）；§3.3 欢迎块重排（标题「从一个科研问题开始」→ 价值句 → 主入口 → 3 条机制 → 边界次注）；§3.3.1 脚本文案；§5/§6 组件；§7 idle；§11 #23；§12.1 | `layout.welcome`（order/title/valueLead/secondaryEntry/mechanismTexts/boundaryNote/compactHeight/mobile）；`color.welcome*`；`typography.roles.welcomeHeadline/welcomeLead/welcomeBoundaryNote`；`components.welcomeEmptyState`；`states.idle.welcome`；`t12b.mapping[W-G1-04]` | 三视口首屏顺序正确；标题/价值句含 7 阶段、证据链、人工拍板、研究档案；F-04 边界句逐字可见未折叠、非 tooltip/placeholder、对比度 ≥4.5；主入口首屏可见可点、一键填充启动；空输入不启动/焦点回输入框/提示不变；无「读文献」「写论文平台」 |
| **W-G1-05** Toast 遮挡 Composer；320×640 还遮挡导出弹窗底部按钮 | P1 | §3.1 Toast；§6 Toast；§9.1/§9.2；§10 动效；§11 #27；§12.4/12.5 | `layout.toast`（topPx/topCompactPx/topTabletPx/topMobilePx/enterFromTranslateYPx）；`components.toast`；`motion.toast`；`color.toastBg/toastInk`；`t12b.mapping[W-G1-05]` | 1440/1366/320 Toast 与 `.composer-inner` 无重叠；320×640 导出弹窗打开时与弹窗底部按钮无重叠；`role=status aria-live=polite`、`pointer-events:none`、2.6s 自动消失保留 |
| **W-G1-06** 导出弹窗默认信息多、原文预览未折叠；320 按钮/长描述裁切 | P2 | §3.1 导出弹窗；§6 导出弹窗；§7.1；§7.5；§8 ≤420px；§9.1/§9.2；§10；§11 #28 | `layout.modal`；`layout.exportModal`（subtitle/techDetails/manifest/downloadButtons/preview）；`components.exportModal`；`states.export_modal`；`terminology.mappings`；`t12b.mapping[W-G1-06]` | 默认预览折叠（`aria-expanded=false`）；3 项文件名 + 白话描述；副标题/清单无 `RunBundle`/字段枚举/`schemaVersion`（在技术详情内）；320×640 4 按钮无需滚动可见、描述换行不裁切、无横向溢出；展开预览限高可滚动可聚焦；关闭焦点返回/focus trap/下载三文件内容哈希不变 |
| **W-G1-07** 新建研究副标题暴露 `P0-5` 且说明过长 | P2 | §3.1 新建研究入口；§3.2 侧栏按钮；§6 新建研究入口/弹窗；§7.4；§7.5；§11 #29 | `layout.sidebar.newButton`；`layout.newResearchModal`；`components.newResearchModal`；`states.new_research_modal`；`t12b.mapping[W-G1-07]` | 侧栏入口两行含「本地数据画像（最小能力）」；弹窗标题含该表述；副标题 2 句白话且无 `P0-5`；CSV 画像/无存储/注入隔离/字段保留行为不变；320 无溢出 |

## 2. 关键设计决策

1. **首屏**：保留 F-01 全部行为（空输入、无演示计划卡、3 条机制短句含「审稿拦截 → 人工拍板」、一键填充并启动、空输入提示）与 F-04 边界句逐字文案；只调整信息顺序与视觉层级。主入口改用 `elevated-secondary`（白底、1px 主色边、主色字 13px/600、min-height 36px；移动整行 40px），仍非主色实心，Composer「▶ 运行」仍是主操作。
2. **阻断减负**：桌面/紧凑保留 sticky 摘要但严格限高（148/112px）与每条单行；≤420px 取消 sticky 常驻、默认折叠为 36px 一行、展开内部滚动；解释卡移入闸门卡 `<details>` 默认折叠；闸门卡阻断期不渲染导语；门控轨主文案白话。跳转偏移按实际 sticky 高度计算（移动端 0 + 8px），移动端 finding 展开体动作按钮前置，确保标题与动作可见。
3. **术语降噪**：新增 `techChip`（灰色等宽小 chip）与 `techDetails`（原生 `<details>` 默认折叠）；主文案白话；`P0-5` 全 UI 删除；ID 保留在 `aria-label`、技术详情、工作台与导出。契约字段、导出内容/哈希/seq 不变。
4. **Toast**：从 `bottom:22px` 改为顶栏下方居中（桌面 56 / 紧凑 48 / 平板 54 / 移动 84），进入方向 `-8px→0`；2.6s 自动消失、`pointer-events:none`、`role=status` 不变。
5. **导出/新建**：导出弹窗默认摘要 + 文件清单，Markdown 原文默认折叠（展开限高 200px，移动 `min(180px,28vh)`）；320 按钮纵向整行、描述换行；新建研究入口两行标明「本地数据画像（最小能力）」，弹窗副标题 2 句白话并删 `P0-5`。
6. **不变**：C2 中性浅色/克制蓝；无紫色渐变/外部图片/字体；F-03 拖宽 300–560/默认 348/无存储不变；gate/契约逻辑不变（open blocker 禁定稿；override 需 `human:*` + 非空理由记 `overridden`）；不新增功能/Agent/Flow。

## 3. 工程实现与红队验收

- 工程实现清单：见 `design/c2-spec.md` §12.4 与 `tokens.json` `t12b.engineeringChecklist`（10 项：欢迎块、阻断去重、摘要压缩/移动折叠、跳转/动作前置、术语降噪、Toast、导出弹窗、新建研究、不变项、测试同步）。
- 红队验收点：见 `design/c2-spec.md` §12.5 与 `tokens.json` `t12b.redTeamAcceptance`（10 项：空态三视口、阻断去重、摘要尺寸/单行、跳转可见性、术语降噪、Toast、导出弹窗、新建研究、回归不变量、三视口覆盖）。
- 测试同步提示：现有 `tests/unit/c2-t10c-ui.test.js` 与 `tests/redteam/g1-ui-chrome.redteam.mjs` 仍断言旧欢迎/阻断/术语文案；工程任务卡需同步更新对应断言（红队独立复验，不得弱化契约/安全断言）。本任务未修改 `tests/`。
- 三视口尺寸/可见性口径：见 `design/c2-spec.md` §7.5（1440×900、1366×768、320×640）与 `tokens.json` `breakpoints.responsiveRules.t12bViewports`。

## 4. 本轮实际验证（设计侧）

环境：Linux；Node `v22.23.4`；仅 `design/` 变更；未做 Chrome 实测（本轮无 T-12B UI 实现）。

```text
$ node -e "JSON.parse(require('fs').readFileSync('design/tokens.json','utf8'))"
（JSON.parse 通过；version=1.2.0；t12b.mapping=W-G1-01..07 共 7 条；engineeringChecklist=10；redTeamAcceptance=10）

$ node scripts/check.mjs
{
  "ok": true,
  "filesScanned": 104,
  "privacyFindings": 0,
  "dataSource": {
    "ok": true,
    "manifest": "public-samples/uci-student-performance.source.json",
    "filesVerified": 3,
    "problems": []
  },
  "problems": []
}

$ node scripts/privacy_scan.mjs
{
  "ok": true,
  "filesScanned": 104,
  "findings": []
}

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..160
# tests 160
# suites 0
# pass 160
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

## 5. 未解决与边界

1. **仅设计规格**：W-G1-01..07 的工程实现与 Chrome/红队验收待做；`design/direction-d-chat-first.html` 仍为 T-07A 基线，未同步 T-10B/T-12B；工程须按 `c2-spec.md` v1.2 实现。
2. **口径**：T-12A 是内部模拟走查（非真人）；结构化 5 秒/60 秒/T0-T1 仍为 **0/0**；**G1 Gate 尚未签核**；本文件不构成用户验证、无障碍合规或 Gate 结论。
3. **对比度**：T-12B 新组合仅为 WCAG 公式计算（最低 5.19:1 门控轨等待态 / 5.26:1 技术 chip，均 ≥4.5:1），未在真实 Chrome 复测；自动检查不等于无障碍合规。
4. **测试口径**：全量 160 测试通过仅说明现有代码/契约未受本轮设计文档改动影响；不代表 T-12B 规格已实现或用户可用。
