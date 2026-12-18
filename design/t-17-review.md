# T-17 设计走查 · 审稿闸门三栏（主张与证据 / Reviewer 审稿发现 / 你的决定）

> 任务：T-17 设计走查（仅写 `design/`，本轮只新增 `design/t-17-review.md`）
> 日期：2026-12-18
> 分支：`design/t-17-review`（从最新 `main` `2558b9e` 切出）
> 评审对象：`feat/t-17a-gate-three-column` @ `5cb26de88dbb48d5abf842a864763489b2f7e58e`（基线 `main` `2558b9e`）
> 提交与产物核对：
> - `release/study-agent.html`：**573014 B**，SHA-256 `f4e0e49f9b70a3e87b4484a8fe7ccc7533b5adfd5a442ea6f46d84911e86ce1b`（与任务卡一致）
> - 评审依据：[t-16b-review-adversarial-override-draft.html](t-16b-review-adversarial-override-draft.html)、[c2-spec.md](c2-spec.md) v1.4（§14 T-13、§15 T-15 及既有 T-12B 规则）、[tokens.json](tokens.json) 1.4.0
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP，`file://` 加载 target 的 `release/study-agent.html`）；视口 1440×900 / 1366×768 / 320×640
> 范围：只做视觉/交互走查记录，**未改业务代码、`tests/`、`docs/`**；截图与测量为本地临时脚本产出（`private/t17-review-shots/`，未入库）。
> 口径：**G1 Gate 尚未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0 / 0**；不把自动走查写成用户可用、无障碍合规或 G1 通过。

## 0. 结论

**结论：需修正（允许继续迭代，不建议按当前状态进入下一 Gate）。**

- 统计：**blocker 0 / major 2 / minor 4**。
- 结构与核心行为已具备：桌面三栏（主张与证据 → Reviewer 审稿发现 → 你的决定）、320 单列同顺序、证据真值、三类动作与理由校验、override 文案（「人工覆盖，不算系统通过」）与警告态、对比度、ID/aria 主体均保留；`feat/t-17a` 自身单测 **178/178**、`release_smoke` **45/45** 通过。
- 但有两处 **major 视觉/可达性**问题必须先处理：桌面三栏被窄消息气泡限制为每栏约 **225px 外宽 / 200.7px 内容宽**，导致左栏高达 **3809px**（1440）/ **3760px**（1366），中/右栏结束后出现约 2000px 的单列空白区；320 单列下首个决定动作位于闸门顶部下方约 **4,350–4,700px**（约 18–20 个流视口），虽然滚动后可达可点，但“动作可达”成本过高。
- 次要问题：override 状态卡内文案重复 + 括号/逗号不统一；override 左 3px 语义条颜色被 `border-color` 简写覆盖成浅黄；决定区按钮高 26.2px（既有 `.btn.sm` 基线，现成为主决策控件，低于 T-13 小号 28px 规则）；1366 紧凑模式隐藏三栏列头说明并单行截断涉及主张（首屏动作仍可见）。

## 1. 发现清单（blocker / major / minor）

| 编号 | 级别 | 位置 / 期望（T-16B / c2-spec） | 实际 / 复现 | 截图 / 证据 |
|---|---|---|---|---|
| **M-01** | **major** | **桌面三栏宽度与列高失衡**。期望：三栏在可用对话流宽度内均衡展开（T-16B 静态稿最大宽约 1180px，三栏约 370px；每栏可读、列高相近，不应出现大面积单列空白）。c2-spec §15 也要求证据前台化可读、内容不溢出。 | 1440×900：`#gateCard` 仅 764px 宽，`#gateBoard` 698px，三栏外宽 `224.7 / 224.7 / 224.7px`（内容宽 200.7px；`boardStyle=grid 224.656px 224.672px 224.672px gap 12px`）。左栏 4 张主张卡（clm-011 含 2 张完整证据卡 1430.6px 高；clm-012 260.2px；clm-001 964px；clm-002 982.6px）使左栏高 **3808.8px**；中栏 **1169.3px**、右栏 **1653.2px**；`align-items:start` 导致右两栏结束后约 2000px 只剩左栏，右侧空白。左栏完整引文/局限在 200px 宽下频繁断行；同一证据卡 `ev-004`（clm-011、clm-001）与 `ev-005`（clm-011、clm-002）在左栏重复完整展开。1366×768 同样 764px / 三栏 224.7px，左栏 3759.6px vs 中 1056.1px vs 右 1280px。复现：打开 release → 点「证据链研究（内置演示）」→ 等到「等你拍板 · 3 项」→ 滚动到闸门三栏；在 1440 滚动到三栏中部可见右侧 2/3 空白。 | `private/t17-review-shots/02-gate-1440-board-top.png`、`07-gate-1366-board-top.png`、`16-gate-1440-mid-empty-right.png`、`17-gate-1440-board-bottom.png`；自定义测量 JSON（本地 `/tmp/t17-review-clean.json`）。 |
| **M-02** | **major** | **320 单列同顺序下决定动作被推到极深位置**。期望：保持 T-17 要求的顺序（主张与证据 → Reviewer 审稿发现 → 你的决定），同时“动作可达”不应需要约 20 屏滚动；应与 T-12B/T-13 的移动可达目标一致或明确给出替代（紧凑证据、折叠、跳转）。 | 320×640：`#gateBoard` 单列 262px，高 **5893.6px**；左栏 3325.3px（clm-011 1229.1 + clm-012 260.2 + clm-001 832.3 + clm-002 832.3）、中栏 1001.5px、右栏 1542.9px。首个开放 blocker（fnd-003）决定卡 top **4812.2px**，首个动作按钮（接受修改）top **4916.4px**；闸门顶部在 241.5px（stream 可视区 233.5–473.8，仅 240.3px 高）→ 从闸门顶部到首个动作约 **4,675px**，约 **19–20 个流视口**。动作本身：3 个按钮均在 320 内、无横向溢出、滚动到可视区后 `elementFromPoint` 命中按钮（hit=true），点击可打开理由表单；但默认滚动成本过高。另：T-12B/c2-spec 既有“≤420px 动作前置可见”与 T-17“同顺序”冲突，需产品/负责人确认取舍。复现：320×640 打开内置演示到闸门 → 从闸门顶部向下滚动到“03 / DECISION”。 | `private/t17-review-shots/08-gate-320-first-screen.png`、`11-gate-320-decision-top.png`、`12-gate-320-actions.png`、`13-gate-320-ignore-form.png`。 |
| **m-01** | minor | **override 状态文案重复且标点不统一**。期望（T-16B / 任务卡）：决策处清楚显示一次「人工覆盖，不算系统通过」+ 理由；同一状态不重复刷屏，标点统一。 | override 后同一张决定卡内出现 3 次：① 状态标签 `人工覆盖（不算系统通过）`；② 记录行 `人工覆盖（不算系统通过） · 理由：仅作课程示例保留原文，并在局限中说明`；③ 额外 `.gd-override` 行 `人工覆盖，不算系统通过`。同时 finding 头、claim flag、toast 继续用 `人工覆盖（不算系统通过）`（与任务卡要求的 `人工覆盖，不算系统通过` 括号/逗号不一致）。`mainHasCommaOverride=true`、`mainHasParenOverride=true`。复现：任意 blocker 点「带理由忽略」→ 填非空理由 → 确认忽略。 | `private/t17-review-shots/05-gate-1440-after-override.png`、`14-gate-320-after-override.png`；测量 `afterOverride1440` / `after320`。 |
| **m-02** | minor | **override 卡片左 3px 警告强调条颜色被覆盖**。期望：T-16B 覆盖态使用琥珀警告语义，左 3px 强调条为 `#b54708`（`--warn`），区别于浅色边框。 | `src/ui/styles.css` `.gate-decision-item.is-override{border-left-color:var(--warn);background:var(--warn-bg);border-color:var(--warn-line)}` 中后者 `border-color` 简写覆盖左色；计算样式 `borderLeftColor = rgb(243,208,138)`（`#f3d08a`，浅黄 `--warn-line`），而非 `rgb(181,71,8)`。视觉上覆盖态左侧强调弱化。背景 `rgb(255,250,235)` 与文字色对比本身通过（5.20:1）。复现：override 后检查 `.gate-decision-item.is-override` 的 `border-left-color`。 | `14-gate-320-after-override.png`、`05-gate-1440-after-override.png`；测量 `afterOverride1440.borderLeft`。 |
| **m-03** | minor | **决定区/表单按钮高度 26.2px**。期望：T-13 按钮规范小号 `min-height ≥28px`、普通按钮 32px（移动端动作按钮可更大）；作为新的主决策控件（接受修改 / 手动改写 / 带理由忽略 / 取消 / 确认忽略）不应低于规范。 | 1440 / 1366 / 320 三处动作按钮实测高 **26.2px**（`接受修改` 66×26.2、`手动改写` 66×26.2、`带理由忽略` 78×26.2；320 为 101×26.2 / 101×26.2 / 210×26.2），表单 `确认忽略` 66×26.2、`取消` 42×26.2。来自既有 `.btn.sm`（`padding:4px 8px; font-size:12px`）基线，T-15 走查亦记录为 26.2px，但 T-17 将其作为三栏“你的决定”唯一操作控件；触控高度偏小。 | 测量 `top1440` / `action320` / `form1440` / `form320`；`13-gate-320-ignore-form.png`。 |
| **m-04** | minor | **1366 紧凑模式隐藏三栏列头说明并截断“涉及主张”**。期望：1366×768 优先保证首条 finding 与动作首屏可见（已满足），但 T-16B 列头中的范围提示（如“三种既有动作；写理由覆盖不算系统通过。”）不应全部消失。 | `@media (max-height:800px) and (min-width:1024px)` 下 `.gate-col-head p{display:none}`（三栏说明高度 0）且 `.gd-claim` 单行截断（显示“涉及主张：学习时间越长，数…”）。1366 首屏右栏仅见“带理由忽略”按钮，看不到 override 说明；说明仍在表单标签/hint 与下方 legend/callout 中。 | `06-gate-1366-first-screen.png`、`07-gate-1366-board-top.png`；`top1366.cols[].headP.display="none"`。 |

> 以上截图路径均为本地 `private/t17-review-shots/`（已 gitignore，不随 PR 提交、不公开），仅用于走查复现；不构成对外证据。

## 2. 通过项与实测数据

### 2.1 三栏布局与响应式

| 视口 | 布局 | 列顺序 / 标题 | 横向溢出 | 首屏（进入闸门时） |
|---|---|---|---|---|
| 1440×900 | `grid` 3 列 `224.7px × 3`，gap `12px`，列顶对齐 | `主张与证据 → Reviewer 审稿发现 → 你的决定`，标题与 `aria-labelledby` 对应 `#gateColClaimTitle / #gateColReviewTitle / #gateColDecisionTitle` | `doc / body / stream / gate / board / cols` 全部 **0** | stream 可视区 205.5–749.5；三栏从 440.6 开始；首组动作 top 668.2–728.5（可见）；但列宽与列高问题见 M-01 |
| 1366×768 | `grid` 3 列 `224.7px × 3`，gap `12px` | 同上 | 全部 **0** | stream 可视区 204.5–633.5；三栏从 411.4 开始；首条 finding（fnd-003）标题与 3 个动作按钮 top 553.8–614.2 **在首屏内可见**（满足 T-12B 1366 规则）；紧凑隐藏列头说明见 m-04 |
| 320×640 | 单列 `262px`，同顺序堆叠 | `主张与证据 → Reviewer 审稿发现 → 你的决定`，`claim.top 356.7 < review.top 3694 < decision.top 4707.4` | 全部 **0** | 首屏只到「01 / CLAIM」标题；动作位置见 M-02，滚动后可达可点 |

- 桌面三栏容器 `.gate-col` 无边框/阴影（背景 `rgb(249,250,251)`，圆角 8px），未引入第三层卡片外框；仅既有 `.suggest-box` 左 3px 语义条 + `.finding` + `.msg-card` 为既有结构。
- 320 单列：动作按钮均在 320 内（left ≥ 56，right ≤ 266），3 个/开放 blocker，滚动到可视区后中心命中按钮（`hit=true`），可点开理由表单；表单打开后 `gateText` 自动聚焦、`gateForm` 完整在 stream 内、无横向溢出。

### 2.2 证据真值（对照 Node 侧 `createBuiltInRuntime` 门控快照）

- 左栏 4 条主张（按 findings 顺序去重）：`clm-011 → clm-012 → clm-001 → clm-002`，与 runtime `claims` 一致，主张文本逐字一致。
- 证据卡挂接数量：`2 / 0 / 1 / 1`，与 `claim.evidenceIds` 一致；`clm-012` 显示“未挂接可引用证据卡”。
- 左栏 4 处证据卡实例（ev-004 两次、ev-005 两次）逐项匹配 runtime：
  - `title`、完整 `quote`、`sourceLocator`（原文定位）、`limitations`（局限）全部包含；
  - `sourceHash` 短哈希首 8 + 末 5 位匹配（如 `f0131a65…90f44`），算法/目标与完整哈希在默认折叠的技术详情；
  - 类别标签匹配：`demo_corpus` 显示「演示语料 · 非真实文献」。
- 中栏 5 条 finding 顺序与属性匹配 runtime：`fnd-003 blocker overreach open`、`fnd-004 blocker overreach open`、`fnd-005 blocker no_evidence open`、`fnd-001 major no_evidence open`、`fnd-002 major no_evidence open`；均保留 `data-finding` / `data-severity` / `data-status` / `data-toggle-finding`。
- 右栏 5 条决定项顺序与属性一致：3 个开放 blocker 各有 3 个动作（`accept / rewrite / ignore`，`data-finding` 对应正确）；2 个 major 无动作、显示提示项说明。
- 主可见文案（剔除 `.tech-details` / `.tech-chip` / `.ref-chip` 后）无 `overreach / no_evidence / number_mismatch / accept_fix / overridden / RunBundle / SessionLog / supersedes / P0-5 / HUMAN_GATE` 等内部枚举；`#gateCard a[href]` = 0；0 外部请求 / 0 console error / 0 page exception / 0 localStorage+sessionStorage+cookie 写入。
- **覆盖说明**：当前闸门关联的 4 条主张 `numberRefs` 均为 0，因此闸门左栏未触发“复算值”区块（不是缺陷，未编造）；`number_mismatch` 与复算值分支在本轮内置数据中仍无真实覆盖。

### 2.3 决定区与 override 文案 / 校验

- 按钮文案保留：`接受修改`、`手动改写`、`带理由忽略`（`data-gate-action=accept/rewrite/ignore`）；`接受修改` 为 primary，其余为次按钮。
- 理由校验：打开「带理由忽略」表单时 `#gateConfirm` 初始 `disabled=true`；输入纯空格后仍 `disabled=true`；输入非空理由后 `disabled=false`；标签 `忽略理由（必填；记录为人工覆盖，不算系统通过）`，提示 `理由不能为空；人工覆盖不等同于系统通过。`（初始 hint 在不同状态显示“内容不能为空：请填写忽略理由后确认。”）。
- 提交 override 后：
  - finding `data-status=overridden`，头行与 claim flag 显示 `人工覆盖（不算系统通过）`；右栏状态标签同步；
  - 决定卡 class `gate-decision-item is-override`，背景 `rgb(255,250,235)`、文字含理由；
  - `.gd-override` 文本 `人工覆盖，不算系统通过`（符合任务卡要求），背景/文字对比 5.20:1，未使用绿色成功态；
  - badge `3 → 2`、状态芯片 `等你拍板 · 2 项`、toast `已记录为人工覆盖（不算系统通过）`。
- 1440 点击「带理由忽略」后（不手工滚动）：表单 `top 506.1 / bottom 684.7` 完全在 stream 可视区 `205.5–749.5` 内，未与 sticky 阻断摘要（`205.5–345.7`）重叠；焦点在 `#gateText`；确认按钮中心命中 `gateConfirm`。桌面依既有规则保留 sticky 摘要；手动把表单滚到流顶时摘要会覆盖内容，属既有 sticky 行为，不是 T-17 新增缺陷。
- 文案问题见 m-01 / m-02。

### 2.4 对比度、字号与 T-13/T-15 规则

- 对比度（全页可见文本节点合成背景，Chrome 计算色）：
  - 闸门初始：1440 **430 节点，最低 4.93:1**；1366 **427 节点，最低 4.93:1**；320 **467 节点，最低 4.93:1**；违规均为 **0**；
  - 表单打开（1440）：434 节点，最低 4.93:1，违规 0；override 后（1440）428 节点、320 470 节点，最低 4.93:1，违规 0。最低项为既有「等待人工处理 / 确认忽略」禁用态文字。
  - 新组合公式核对：`#b54708` on `#fffaeb` 5.20:1；`#475467` on `#f9fafb` 7.36:1；`#5d6675` on `#f9fafb` 5.55:1；`#1d4ed8` on `#ffffff` 6.70:1。
- 字号：`#gateCard` 内可见文本字号仅 **12 / 13 / 14px**（无 <12px 信息文本；`.gate-col-k` 12px、`.gate-field`/`.gate-note` 12px、`.gate-claim-text` 13px），符合 T-13 信息字号 ≥12 的收敛规则。
- T-13：
  - 去嵌套边框：`.gate-col` 0 边框/0 阴影，`.gate-ev` 无边框；外框仅 `.msg-card.gate-card` + 内层卡片两层；未见新增第三层卡片框；
  - 阻断红色预算：Review 列头仅 3px 顶边、finding 左 3px 细条 + 小标签，无大面积红底；override 使用警告琥珀而非成功绿；
  - 图标沿用内联 `arrow-right`；无新增动画；`prefers-reduced-motion` 未改动。
- T-15：
  - 证据前台化继续以 runtime `evidenceIds / numberRefs / Verifier` 为真值，左栏展示引文 / 原文定位 / 内容校验短哈希 / 类别 / 相关性 / 局限 / 来源，完整哈希与许可收进折叠技术详情，不渲染外链；
  - 3 条 UCI `real_public` + 2 条 `demo_corpus` 口径未被改动（当前闸门相关主张只引用 demo 语料卡，未伪造真实文献）；
  - T-15 首屏双入口、路由守卫、工作台 T-15 证据视图在本分支 diff 中未被修改；本次走查通过 `#btnLoadDemo` 路径进入闸门，路由与运行时无改动。

### 2.5 ID / ARIA 保留核对

- 新增标记：`#gateBoard`、`#gateColClaim`、`#gateColReview`、`#gateColDecision`、`#gateColClaimTitle / ReviewTitle / DecisionTitle`；三栏 `<section aria-labelledby=...>` 指向存在的标题；无重复 ID。
- 决定项：`data-decision-for` / `data-decision-severity` / `data-decision-status`，`aria-label="处理 {类别}（{claimId}）：{状态}"`（claim ID 仅保留在 aria-label，符合 T-15 技术 ID 规则）；动作按钮保留 `data-gate-action`、`data-finding`。
- finding：保留 `data-finding` / `data-severity` / `data-status` / `data-toggle-finding` / `aria-expanded` / `aria-controls`；展开 `fnd-004` 后 `aria-expanded=true` 且 `#fb-fnd-004` 存在（body 高 393.3px），finding 内 `data-gate-action` 数量为 0（动作已移至右栏）。
- 表单：`#gateForm`、`#gateText`、`#gateConfirm`、`#gateHint`、`label[for="gateText"]`、`data-gate-cancel` 均保留；`#gateConfirm` 禁用/启用逻辑不变。
- **既有观察（非 T-17 引入）**：初始折叠状态下除首个展开 finding 外，其余 `finding-head` 的 `aria-controls="fb-fnd-00x"` 指向尚未渲染的 body id（`fnd-004/005/001/002` 命中）；展开后目标存在。T-17 沿用既有 `findingBlockHTML` 行为，不列为本轮缺陷，但建议后续可访问性任务评估。

## 3. 最小工程修正清单（建议按此顺序）

1. **M-01 宽度/列高**：让闸门三栏突破普通聊天气泡的 `max-width:764px`，使用对话流可用宽度（T-16B 参考约 1180px；1366 流区 1154px 时可让板宽约 1050–1100px，三栏各约 330–350px），同时验证 1440 / 1366 无横向溢出、首屏首条 finding 与 3 动作仍可见；必要时增加 `min-width:0` / `overflow-wrap:anywhere` 保证长引文不撑破。
2. **M-01 / M-02 左栏去重与紧凑**：避免同一证据卡在左栏按主张重复完整展开（当前 `ev-004`、`ev-005` 各重复出现），或在闸门左栏将重复/多张证据收进原生 `<details>`（保留引文/定位/哈希/局限真值与可访问文本）；≤420px 默认折叠次要证据或提供“跳到你的决定”锚点，使 320 首个决定动作不再需要约 20 个视口滚动。**保持三栏同顺序、不改 gate/契约/动作校验/导出/回放。**
3. **m-01**：override 后决定卡只保留一处主文案（例如保留 `.gd-override` 的「人工覆盖，不算系统通过」与理由行，去掉与状态标签重复的记录句，或合并为一行）；与产品确认后统一全页括号/逗号写法（当前 `（不算系统通过）` 与 `，不算系统通过` 并存）。
4. **m-02**：`.gate-decision-item.is-override` 调整声明顺序：先 `border-color:var(--warn-line)`，再 `border-left-color:var(--warn)`（或直接 `border-left:3px solid var(--warn)`），使左 3px 强调条为 `rgb(181,71,8)`。
5. **m-03**：给决定区/闸门表单按钮 `.f-actions .btn.sm`、`#gateConfirm`、`[data-gate-cancel]` 增加 `min-height`（至少 28px；移动建议 32–40px），并复测 320 无溢出、动作仍在可视区可点。
6. **m-04**：确认 1366 紧凑模式是否必须隐藏全部列头说明；若不希望隐藏，可至少保留 Decision 列头短提示（如「写理由覆盖不算系统通过」）或把该紧凑降级写入 `c2-spec.md` / `tokens.json` 作为明确例外（本轮设计不擅改产品代码）。

## 4. 实际验证命令与结果（target 分支快照）

在 `5cb26de` 快照（`git archive 5cb26de` 解包到临时目录；工作区仅新增本评审文档）执行：

```text
$ sha256sum release/study-agent.html && wc -c release/study-agent.html
f4e0e49f9b70a3e87b4484a8fe7ccc7533b5adfd5a442ea6f46d84911e86ce1b  release/study-agent.html
573014 release/study-agent.html

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..178
# tests 178
# pass 178
# fail 0
# duration_ms 3927.385444

$ node scripts/release_smoke.mjs --html release/study-agent.html
summary: { total: 45, passed: 45, failed: 0 }
expectedRuntime: { blockers: 3, majors: 2, claims: 12, evidence: 5, findings: 5, eventsAtGate: 41 }
```

设计侧 Chrome 157 / CDP 走查（本地临时脚本，未入库）：见 §1/§2 三视口数据与 `private/t17-review-shots/` 截图；结果 ≠ 产品验收，也 ≠ 无障碍合规或用户验证。

## 5. 未覆盖与残余风险

1. **1366 首屏**：首条 finding（fnd-003）标题与 3 个动作按钮实测在首屏内可见，但三栏内容量导致整板仍需长滚动；加宽后需重新确认 1366 首屏仍满足“首条 finding + 3 动作可见”。
2. **数据覆盖**：当前闸门关联主张无 `numberRefs`、内置数据无 `number_mismatch` finding；复算值区块、`number_mismatch` 默认展开、>2 张证据卡折叠等分支仅在代码层存在，未用真实门控数据触发；不为此编造数据。
3. **无障碍口径**：对比度与焦点/命中测试通过，但未做 NVDA/VoiceOver 人工走查；既有折叠 finding `aria-controls` 指向未渲染 body 的情况未清理。
4. **口径不变**：**G1 Gate 尚未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0 / 0**；未发布、未发帖、未改产品代码或 `tests/`；本评审不构成对外发布授权。
