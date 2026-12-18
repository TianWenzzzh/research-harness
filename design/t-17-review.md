# T-17 设计走查 · 审稿闸门三栏（主张与证据 / Reviewer 审稿发现 / 你的决定）

> 任务：T-17 设计走查 + 修正版复验（仅写 `design/`，本轮只更新 `design/t-17-review.md`）
> 日期：2026-12-18（第一轮针对 `5cb26de`；修正版复验针对 `f4266ef`）
> 分支：`design/t-17-review`（从最新 `main` `2558b9e` 切出）
> 评审对象：
> - 第一轮：`feat/t-17a-gate-three-column` @ `5cb26de88dbb48d5abf842a864763489b2f7e58e`，release **573014 B**，SHA-256 `f4e0e49f9b70a3e87b4484a8fe7ccc7533b5adfd5a442ea6f46d84911e86ce1b`
> - **修正版复验（当前）**：`feat/t-17a-gate-three-column` @ `f4266ef70d33cd67715c633480f98571539f590f`（基线 `main` `2558b9e`），release **575883 B**，SHA-256 `298a988beae8f64310c274395752a1c5762c10dab896eb9185ccd7ea2c2173d3`（与任务卡一致）
> 评审依据：[t-16b-review-adversarial-override-draft.html](t-16b-review-adversarial-override-draft.html)、[c2-spec.md](c2-spec.md) v1.4（§14 T-13、§15 T-15 及既有 T-12B 规则）、[tokens.json](tokens.json) 1.4.0
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP，`file://` 加载 target 的 `release/study-agent.html`）；视口 1440×900 / 1366×768 / 320×640；另测 1440×900 工作台展开（348px）
> 范围：只做视觉/交互走查记录，**未改业务代码、`tests/`、`docs/`**；截图与测量为本地临时脚本产出（`private/t17-review-shots/`，未入库）。
> 口径：**G1 Gate 尚未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0 / 0**；不把自动走查写成用户可用、无障碍合规或 G1 通过。

## 0. 结论（修正版 `f4266ef` 复验）

**结论：仍需修正（blocker 0 / major 1 / 已关闭 minor 4；当前不建议通过）。**

- **M-01 已关闭**：桌面三栏已脱离 764px 聊天气泡；1440 闸门 1180px / 板 1114px / 三栏 363.3px，1366 闸门 1106px / 板 1040px / 三栏 338.7px，工作台展开 1440 闸门 832px / 板 766px / 三栏 247.3px，均无横向溢出；列高从 3809/1169/1653 收敛到 1106/897/1300（1440），不再有大面积单列空白。
- **M-02 仍开放（major）**：320 首个决定动作距闸门顶部由 4,675px 降到 **2,628.4px（-43.8%）**，确实明显改善；但 **2,628px 仍不可接受**：320×640 的 `#stream` 实际可视高仅 **240.3px**，2,628px ≈ **10.9 个流视口**（约 11 屏；按完整 640px 视口计也需 **4.1 屏**），且首屏没有跳到决定区的入口（固定条「去处理」只跳到 finding 头）。**明确阈值/最小改造要求见 §6.1**：必须做到（A）首屏提供「跳到你的决定」一次点击可达，或（B）无跳转时闸门顶部到首个决定动作 ≤ **1,280px**（2×320×640 视口高度）；当前为阈值的 **2.05×**。
- **m-01 已关闭（决定卡内）**：override 结论在决定卡内只出现 **1 次**（`countNew=1 / countOld=0`），保留理由；finding 头 / claim flag / toast 仍沿用既有括号写法（`人工覆盖（不算系统通过）`），全页逐字统一见 §6.5 观察。
- **m-02 已关闭**：override 左 3px 强调条实测 `border-left-color = rgb(181, 71, 8)`（`#b54708`），其余边框 `#f3d08a`，背景 `rgb(255,250,235)`。
- **m-03 已关闭**：`.btn.sm` 增加 `min-height:28px`；决定区动作与表单按钮实测高 **28px**（宽 66/66/78；320 下 101/101/210），满足 T-13 小号 ≥28px 与任务要求。
- **m-04 已关闭**：1366 紧凑模式不再隐藏列头说明（三栏 `headP` 均 `display:block`，高 18.6px），`gd-claim` 不再单行截断；首条 finding 与 3 个动作仍在 1366 首屏内（动作 top 594.2–622.2 < stream bottom 633.5）。
- 修正版自身验证：单测 **178/178**、`release_smoke` **45/45**、0 console/page/外部请求、对比度 0 违规（最低 4.93:1）、证据真值与折叠展开一致、ID/aria 主体保留。

### 0.1 两轮状态总表

| 编号 | 第一轮（5cb26de） | 修正版（f4266ef）实测 | 状态 |
|---|---|---|---|
| **M-01** | 三栏 224.7px、左栏 3808.8px、右侧约 2000px 空白 | 1440：三栏 **363.3px**，列高 1105.9 / 897.4 / 1300；1366：三栏 **338.7px**；工作台展开 247.3px；溢出全 0 | **已关闭** |
| **M-02** | 320 首个决定动作距闸门顶部 4,674.9px | **2,628.4px**（板顶起 2,513.2px）；gate 高 4058.1px；仍 ≈10.9 个 240px 流视口；无跳转入口（见 §6.1 阈值） | **仍开放（major）** |
| **m-01** | override 决定卡 3 次重复 + 标点不统一 | 决定卡 `人工覆盖，不算系统通过` **1 次**、旧括号 **0 次**；理由保留；全页 finding/claim/toast 仍用括号版（观察） | **已关闭（决定卡）** |
| **m-02** | override 左强调条 `rgb(243,208,138)` | 左 3px `rgb(181,71,8)`（`#b54708`） | **已关闭** |
| **m-03** | 按钮 26.2px | 决定区/表单按钮 **28px**（`min-height:28px`） | **已关闭** |
| **m-04** | 1366 隐藏列头说明 + 截断涉及主张 | 1366 三栏 `headP` 可见（18.6px），`gd-claim` 完整；首屏 3 动作可见 | **已关闭** |
| 附加 | — | 左栏证据按 id 去重（2 个唯一证据详情）、默认折叠；`.gate-claim .nr-item` 静态 0 边框/0 阴影（当前 gate 关联主张 `numberRefs=0` 未触发） | **通过（附覆盖说明）** |

## 1. 第一轮发现清单（5cb26de，历史记录；修正状态见 §0.1 / §6）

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

## 4. 第一轮实际验证命令与结果（5cb26de，历史记录）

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

## 5. 第一轮未覆盖与残余风险（历史记录；修正版复验见 §6）

1. **1366 首屏**：首条 finding（fnd-003）标题与 3 个动作按钮实测在首屏内可见，但三栏内容量导致整板仍需长滚动；加宽后需重新确认 1366 首屏仍满足“首条 finding + 3 动作可见”。（修正版已复验：仍满足，见 §6.6。）
2. **数据覆盖**：当前闸门关联主张无 `numberRefs`、内置数据无 `number_mismatch` finding；复算值区块、`number_mismatch` 默认展开、>2 张证据卡折叠等分支仅在代码层存在，未用真实门控数据触发；不为此编造数据。（修正版同样未触发，见 §6.7。）
3. **无障碍口径**：对比度与焦点/命中测试通过，但未做 NVDA/VoiceOver 人工走查；既有折叠 finding `aria-controls` 指向未渲染 body 的情况未清理。（修正版保留同一既有观察，见 §6.7。）
4. **口径不变**：**G1 Gate 尚未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0 / 0**；未发布、未发帖、未改产品代码或 `tests/`；本评审不构成对外发布授权。

---

## 6. 修正版复验（f4266ef，2026-12-18）

### 6.1 重点判定：2,628px 是否仍不可接受

**判定：仍不可接受，M-02 维持 major，不关闭。**

- 实测：320×640 下 `#gateCard` 高 4058.1px，`#gateBoard` 高 3930px，单列从 claim→review→decision；首个开放 blocker（fnd-003）的「接受修改」按钮 top 2869.7px、gate 顶 top 241.3px → **距闸门顶部 2,628.4px**（距板顶 2,513.2px）。相比第一轮 4,674.9px 降低 43.8%，但：
  - 320×640 的 `#stream` 可视区仅 **233.5–473.8 = 240.3px 高**（顶栏 + 流程条 + 固定条 + 136px 级 Composer 占去其余空间），2,628px ≈ **10.9 个流视口**；
  - 即使按完整 640px 视口计，也需滚过 **4.1 屏**才能看到第一个决策按钮；
  - 首屏无“跳到你的决定”入口：固定条「去处理（3）」只跳 finding 头（在中栏，位于 decision 栏之前），从该处到决定动作仍需再经过中栏剩余内容与决定栏头；
  - 当前必须连续滚动 2,628px 才能开始处理第一个阻断项，而三个动作与理由表单是闸门核心操作；这只能算“可滚到”，不能算合理的“动作可达”。
- **明确通过阈值（二选一，必须满足其一）**：
  1. **跳转方案（推荐，最小改造）**：在 320（建议 ≤420px 或全视口）闸门顶部首屏可见位置（闸门卡头部/固定条内）提供一个真实可聚焦的「**跳到你的决定（N）**」按钮/锚点，保留现有三栏 DOM 顺序不变；一次激活后把 `#gateColDecision` 首个开放 blocker 决定卡滚入 `#stream` 可视区，使 3 个动作按钮完整可见并移动焦点（到决定卡标题或首动作），且不遮挡 Composer；键盘 Enter/Space 可达、`aria-controls`/`aria-label` 明确。这样距离不再是阻塞条件，但仍须复验 320 一次点击后 3 动作可见、无横向溢出。
  2. **压缩方案（不加跳转时）**：将 **闸门顶部 → 首个开放 blocker 决定动作** 的距离压到 **≤ 1,280 CSS px（2 × 320×640 视口高度；约 5 个当前 240px 流视口；更理想 ≤ 960px）**。当前 2,628.4px 为阈值的 **2.05×**；需继续在移动端压缩左栏 4 条主张 + 中栏 5 条 finding（如默认仅显示摘要/折叠），但不得隐藏 3 个动作、理由校验、证据真值展开与 `data-*` / aria。
- 复验要求（修正后）：320×640 实测给出「闸门顶部→首个决定动作」像素值；若选 A，给出首屏按钮位置、点击后首个决定卡与三动作 rect、焦点落点、命中测试、0 溢出；若选 B，给出 ≤1,280px 的实测值；截图放本地 `private/`。

### 6.2 逐项核对（对应第一轮编号）

| 编号 | 核对项 | 修正版实测（Chrome 157 / CDP） | 结论 |
|---|---|---|---|
| **M-01** | 三栏脱离 764px / 列宽 / 列高 / 溢出 | 1440×900：`#gateCard` **1180px**，`#gateBoard` **1114px**，三栏 `363.328px × 3` gap 12，列高 `1105.9 / 897.4 / 1300`，板高 1300px（原 3808.8）；1366×768：闸门 **1106px**、板 **1040px**、三栏 `338.7px × 3`，列高 `1138.2 / 818.2 / 1401.1`；1440 工作台展开（348px）：闸门 **832px**、板 **766px**、三栏 `247.3px × 3`，列高 `1508.2 / 1110.4 / 1662.3`，0 溢出（doc/body/stream/gate/board/cols），首屏动作 top 649.4–713.4 < stream bottom 749.5 | **已关闭** |
| **M-02** | 320 单列同顺序 / 动作可达 | 单列 262px，顺序 `claim top 356.5 → review top 1665.9 → decision top 2660.8`；首动作距闸门顶 **2,628.4px**；动作 28px 高、hit-test=true；仍需改造（见 §6.1） | **仍开放（major）** |
| **m-01** | override 文案去重与统一 | 320/1440 override 后决定卡：`countNew=1`（`人工覆盖，不算系统通过`）、`countOld=0`；文本 `人工覆盖，不算系统通过 · 理由：保留原文并说明局限`；理由保留。全页 `mainHasNew=true` & `mainHasOld=true`（finding 头 / claim flag / toast 仍为括号版） | **已关闭（决定卡）**；全页统一见观察 O-01 |
| **m-02** | override 左 3px 强调条 | 计算样式 `border-left-width:3px`、`border-left-color:rgb(181, 71, 8)`；其余边 `rgb(243,208,138)`；背景 `rgb(255,250,235)`；`.gd-override` p 色 `rgb(181,71,8)`，strong 色 `rgb(16,24,40)` | **已关闭** |
| **m-03** | 决定/表单按钮 ≥28px | `.btn.sm{min-height:28px}`；1440/1366 动作 `66/66/78 × 28`，320 动作 `101/101/210 × 28`；表单确认 66×28、取消 42×28 | **已关闭** |
| **m-04** | 1366 列头说明 / 涉及主张 | 1366 三栏 `headP` 均 `display:block`、高 18.6px（“运行时草稿与证据集；不重算、不编造” / “只在真实运行时产生；不预渲染假发现” / “三种既有动作；覆盖不算系统通过”）；`gd-claim` 完整文本不再 clamp | **已关闭** |
| 附加 | `.gate-claim .nr-item` 层级 2 | CSS 设置 `border:0;border-radius:0;box-shadow:none;background:var(--surface-2)`；闸门内结构层级扫描最大链为 `msg-card.gate-card → 内层卡片`（2 层），无新增第 3 层；但当前 gate 关联 4 条主张 `numberRefs=0`，未触发真实 `.nr-item`（仅静态核对，未造数据） | **静态通过（覆盖说明）** |

### 6.3 桌面与工作台展开数据

| 视口 / 状态 | 闸门宽 | 板宽 | 三栏宽 | 列高（claim / review / decision） | 横向溢出 | 首屏动作 |
|---|---|---|---|---|---|---|
| 1440×900 | 1180px | 1114px | 363.3px ×3 | 1105.9 / 897.4 / 1300 | 全 0 | top 631.4–659.4（stream 205.5–749.5） |
| 1366×768 | 1106px | 1040px | 338.7px ×3 | 1138.2 / 818.2 / 1401.1 | 全 0 | top 594.2–622.2（stream 204.5–633.5） |
| 1440 工作台展开（348px） | 832px | 766px | 247.3px ×3 | 1508.2 / 1110.4 / 1662.3 | 全 0 | top 649.4–713.4（stream 205.5–749.5） |
| 320×640 | 296px | 262px（单列） | 262px | 1297.4 / 982.9 / 1625.7 | 全 0 | 首动作 top 2869.7（距闸门顶 2628.4） |

### 6.4 证据真值与折叠/去重

- 左栏 4 条主张 `clm-011 / clm-012 / clm-001 / clm-002`：id、主张文本与 runtime 完全一致；`gate-claim-foot` 分别显示“证据：2 / 1 / 1 张证据卡（见下方摘要）”与“未挂接可引用证据卡”。
- 证据按 id 去重后仅 **2 个唯一 `<details class="gate-ev-details">`**：`ev-004`、`ev-005`，默认 `open=false`（高度各 78.9px）；摘要含类别标签「演示语料 · 非真实文献」、标题、引用计数「被 2 条主张引用」（与 runtime 全量 12 条主张引用数一致）；展开后正文包含完整 `quote`、`sourceLocator`（原文定位）、`sourceHash` 短哈希首 8 + 末 5 位、`limitations`、来源与完整技术详情；无假哈希/假引用/外链。
- `evTruth` 逐项通过：2 个详情 id 匹配、默认折叠、摘要标题/类别/引用数、展开正文引文/定位/短哈希/局限全部匹配 runtime。无 `numberRefs` 关联主张，故复算值区未渲染；不造数据。
- 中栏 5 条 finding 顺序与属性（`fnd-003/004/005 blocker open`、`fnd-001/002 major open`）与 runtime 一致；右栏 5 条决定项顺序、状态、3 动作/0 动作与 `data-finding` 一致；主可见文案无禁用技术枚举；`#gateCard a[href]=0`；0 外部请求。

### 6.5 决定区 / override / 表单

- 320 首个开放 blocker 动作按钮：接受修改 101×28、手动改写 101×28、带理由忽略 210×28；滚动后中心 `elementFromPoint` 命中按钮；表单打开后 `#gateForm` 全在 stream 内（top 285.7 / bottom 466.1，stream 233.5–473.8），`#gateText` 聚焦，确认按钮初始 disabled，`hit=true`，无溢出。
- override 后：决定卡 `gate-decision-item is-override`，背景 `rgb(255,250,235)`，左边 3px `rgb(181,71,8)`；卡内文本 `过度推断 / 涉及主张：… / 人工覆盖，不算系统通过 · 理由：保留原文并说明局限`；`countNew=1 / countOld=0`；badge 3→2、状态芯片 `等你拍板 · 2 项`。
- **观察 O-01（非阻塞，既有文案口径）**：决定卡已统一为「人工覆盖，不算系统通过」，但 finding 头 / claim flag / toast 仍为 `人工覆盖（不算系统通过）`（`mainHasOld=true`）；如要求全页逐字统一，需单列文案任务卡并同步既有测试断言，不在本轮视觉阻塞项内。
- **观察 O-02**：动作按钮 28px 满足 T-13 小号 ≥28px 与任务要求，但仍低于移动端常见 40–44px 触控示例；如需提升触控可用性，可另评估移动端将 `.f-actions .btn.sm` 提到 32–40px（需复测 320 无溢出）。

### 6.6 对比度 / 字号 / ID & ARIA / T-13 / T-15

- 对比度（全页可见文本合成背景扫描）：1440 / 1366 各 375 节点、320 412 节点、320 override 后 413 节点；最低均 **4.93:1**（既有「等待人工处理」禁用态/状态字），违规 **0**。override 组合：`#b54708` on `#fffaeb` = 5.20:1。
- 字号：`#gateCard` 可见信息字号仅 **12 / 13 / 14px**；无 <12px 信息文本；`.gate-ev-summary` 12px、`.gate-claim-text` 13px（320 12px）。
- 层级：`.gate-col` 无边框/阴影；`.gate-ev-details` 无边框；结构链最大为 `msg-card.gate-card → gate-claim / gate-decision-item / gate-col-head` 两层，无新增第三层卡片框；`.gate-claim .nr-item` 静态去框。
- 阻断红色预算/语义：未增加大面积红底；review 列头 3px 顶条、finding 左 3px + 小标签；override 警告态琥珀而非绿色。
- ID/aria：`gateBoard` / 三栏 id / 三栏标题 id 均存在且无重复；`aria-labelledby` 可解析；决定项 `aria-label` 含类别、状态与主张文本（不再仅截断 100 字）；finding 保留 `data-* / data-toggle-finding / aria-expanded / aria-controls`；`#gateForm/#gateText/#gateConfirm/#gateHint` 保留。既有折叠 finding `aria-controls` 指向未渲染 body（`fnd-004/005/001/002`）仍为既有行为（展开后存在），非 T-17 引入。
- 0 console error / 0 page exception / 0 log error / 0 外部请求 / 0 localStorage+sessionStorage+cookie 写入。

### 6.7 修正版验证命令与结果

在 `f4266ef` 快照（`git archive f4266ef` 解包到 `/tmp/t17a2`）执行：

```text
$ sha256sum release/study-agent.html && wc -c release/study-agent.html
298a988beae8f64310c274395752a1c5762c10dab896eb9185ccd7ea2c2173d3  release/study-agent.html
575883 release/study-agent.html

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..178
# tests 178
# pass 178
# fail 0
# duration_ms 4105.121237

$ node scripts/release_smoke.mjs --html release/study-agent.html
summary: { total: 45, passed: 45, failed: 0 }
expectedRuntime: { blockers: 3, majors: 2, claims: 12, evidence: 5, findings: 5, eventsAtGate: 41 }
```

修正版截图（本地 `private/t17-review-shots/`，未提交）：`18-r2-gate-1440-first-screen.png`、`19-r2-gate-1440-board-top.png`、`20-r2-gate-1440-evidence-expanded.png`、`21-r2-gate-1440-wb-open.png`、`22-r2-gate-1366-first-screen.png`、`23-r2-gate-1366-board-top.png`、`24-r2-gate-320-first-screen.png`、`25-r2-gate-320-board-top.png`、`26-r2-gate-320-actions.png`、`27-r2-gate-320-ignore-form.png`、`28-r2-gate-320-after-override.png`。

### 6.8 修正版结论与下一步

- **当前结论：仍需修正（blocker 0 / major 1：M-02；minor 0 开放，O-01/O-02 为观察）**。M-01 与全部 4 项 minor 已关闭，证据真值、折叠去重、override 文案/语义/色条、对比度、ID/aria 与 T-13/T-15 规则均已通过复核。
- **唯一阻塞项**：320 首个决定动作 2,628.4px，仍不可接受；按 §6.1 完成（A）一次点击「跳到你的决定」跳转 **或**（B）压到 ≤1,280px，并附 320 实测与截图后即可申请复验关闭。
- **口径**：**G1 Gate 尚未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0 / 0**；本轮只改 `design/t-17-review.md`，未改产品代码 / `tests/` / `docs/`；未发布、未发帖。
