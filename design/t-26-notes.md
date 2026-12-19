# T-26A · 走查结论、4 项观察方案与规格增量说明

> 任务：**T-26A**（产品设计 · 设计走查；只写 `design/`，不改产品代码/测试）  
> 日期：2026-12-19；基线 `main` `74ca1d1`（release `release/study-agent.html` **688,768 B** / SHA-256 `fc781df19480cd06c71060e89cf877196bde82fb5e0016bad95cb11f43b5ab4b`，本轮未改）  
> 输出：[t-26-review.md](t-26-review.md)（走查报告）、[c2-spec.md](c2-spec.md) **v1.6**（§15.11 新增；§15.3.1/§15.3.2、§9.1 同步）、[tokens.json](tokens.json) **1.6.0**（`meta`、`color.disabledInk`、`contrast`、新增 `t26`）、本说明；同步 [README.md](README.md) 索引。  
> 口径：内部走查（非真人测试）；G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0/0；演示/G3 冻结；候选方案通过本地 CDP 临时注入 CSS 模拟验证（不改仓库），**不代表工程已实现或已验证**。

## 1. 四项观察方案（结论：4 项均未达 T-26A 目标，均给出可测方案）

| # | 现状（main `74ca1d1` 实测） | 目标 | 方案 | 本地模拟结果 | 红队可测判据 |
|---|---|---|---|---|---|
| 1 | 320×640 `#welcomeBoundary` 477.7–542.7，`#stream` 底 494.8，**被截 47.9px**（scrollTop=0） | 320×640 首屏完整可见标题 + 双入口 + 边界句，scrollTop=0 | ≤420 欢迎块二次压缩：`#streamInner padding-top:4px`；`.welcome padding:4px 12px`；title/mech/boundary `line-height:1.1`；lead `line-height:1.1;margin-bottom:0`；entries `margin-bottom:0`；入口 label/hint `line-height:1.1`；boundary `margin-top:0;padding-top:2px`（§15.11.1） | boundary 431.7–**487.4**，余量 **7.4px**，scrollTop=0；入口 padding 4px 12px、gap 8、min-height 56、同宽 270、自然高度 63.9 / 56；320×720 余量 87.4；overflow 0 | 320×640：`scrollTop===0`；`#welcomeBoundary.bottom <= #stream.bottom` 且 top ≥ stream.top；标题/两入口/边界句完整可见；入口样式满足约束；无溢出/裁切；320×720 同样通过；≥768 不变 |
| 2 | 320 首动作距 `#gateCard` 顶 **1,273.8px**（320×720 / 320×640），> 1,240 | 320 首动作 ≤ **1,240px** | ≤420 闸门前缀压缩（12 条间距/行高规则，§15.11.2）：msg-head、msg-card padding 8px 12px、blockerIntro、gate-board gap 2px/margin-top 4px、列头 padding 2px 8px + h2 1.2 / p 1.3 + margin-top 2px、列体 padding 2px 8px、finding 间距 4px、decision-item padding 6px/gap 3px、gd-claim line-height 1.35；**保持** `gd-head→gd-claim→f-actions`、按钮 40px、语义/aria 不变 | **1,140.2px**（余量 99.8px）；动作 40/40/40；顺序不变；overflow 0；320×640 同为 1,140.2 | 320×720 与 320×640：首个 accept 动作 `top - gateCard.top ≤ 1,240`；动作高 ≥40；顺序 `gd-head→gd-claim→f-actions`；aria/文案不变；无溢出；去处理后头+标题完整可见 |
| 3 | 768×1024 单列首动作 **1,958.6px**（> 1,400）；4 条主张默认展开（claim 列 881.2） | **纳入移动主目标 ≤ 1,400px**（定稿口径） | 单列（421–1023）**主张默认折叠摘要化**：`narrowGate` 阈值 ≤1023；4 条 details 默认折叠；一行摘要（flag + counts + 单行省略文本 + caret，高 36px，点击可展开）；列顺序 01→02→03、DOM/aria 不变（§15.11.3） | **1,382.3px**（余量 17.7px）；claim 列 881.2→**304.8**；摘要高 36、文本不裁切；展开 body 198.5；overflow 0；≥1024 三栏保持展开 | 768×1024：首个 accept 动作 `top - gateCard.top ≤ 1,400`；4 条 `.gate-claim-details` 默认 `open=false` 且 summary 可见（36±1px、不裁切）；点击可展开；列顺序不变；无溢出；≥1024 主张默认展开 |
| 4 | 闸门禁用主按钮「等待人工处理」`#5d6675` on `#e9edf3` = **4.93:1**（<5.0，全站最低） | ≥ **5.0:1**、0 违规、层级可辨 | **唯一颜色 token 变更**：`color.disabledInk #5d6675 → #586172`；CSS `--disabled-ink:#586172` 用于 `.btn:disabled` 与 `.btn.primary:disabled` 的 `color`（灰底/边框不变）；其余颜色/字号 token 不动（§15.11.4） | 禁用主按钮 **5.31:1**（on `#f2f4f7` 5.66）；全页最低 **5.19:1**（warn on surface2）；**0 项 <5.0、0 项 <4.5**；层级：启用主按钮 6.70 / 次文 7.69 / 禁用 5.31 + 灰底 + not-allowed | 5 视口全状态最低 ≥5.0、0 项 <4.5；`#btnRun` 禁用态 `rgb(88,97,114)` on `rgb(233,237,243)` = 5.31；`tokens.color.disabledInk === '#586172'`；其余颜色/字号 token 未变 |

> 模拟方式：Chrome 157.0.8103.38 headless + CDP，在 `release/study-agent.html` 上临时 `document.head.appendChild(style)` 注入候选 CSS（并关闭 768 主张 details 模拟默认折叠），测量后即销毁；**未改仓库代码**。证据在 `/tmp/t26-review/`（`p1-layout.json`、`p2b-welcome.json`、`p3-gate-sim.json`、`p3b-contrast.json` 及 `shots/sim-*.png`）。

## 2. 规格与 tokens 增量清单

- `design/c2-spec.md` **v1.5 → v1.6**：
  - 头部版本/日期/冲突规则：新增 §15.11 为 T-26A 权威增量；§15.10.6 第 4 条 320 首动作阈值注明收紧为 ≤1,240px（以 §15.11.2 为准）。
  - §15.3.1 移动行、§15.3.2「首屏与边界」与例外说明：同步 ≤420 二次压缩后的间距/行高与 320×640 首屏可见；入口 `padding:4px 12px`、`gap:8px`、`min-height:56px`、同宽、自然高度不变。
  - §9.1 对比度：禁用底/字改为 `#e9edf3` / `#586172`（5.31:1）；新增 warn on `#f9fafb` 5.19 行；新增 T-26A 复测说明（4.93→5.31、最低 5.19、0 <5.0、0 AA 违规）；T-25A 备注同步。
  - **新增 §15.11**：15.11.1 观察 1、15.11.2 观察 2、15.11.3 观察 3、15.11.4 观察 4、15.11.5 微交互基线、15.11.6 保留不修项与口径、15.11.7 T-26A 验收点。
- `design/tokens.json` **1.5.0 → 1.6.0**（`updated: 2026-12-19`）：
  - `meta.version/task/status/feedbackSource/notes` 记录 T-26A；
  - **唯一颜色变更**：`color.disabledInk #5d6675 → #586172`；`contrast.pairs` 更新 `disabledInk #586172 on disabledBg #e9edf3` = 5.31、新增 `on #f2f4f7` = 5.66；`contrast.minimumMeasured 4.93 → 5.19` + `t26Note`；
  - 新增 `t26` 节点（observations / microInteractions / keptUnfixed / changeMap / redTeamAcceptance / testSyncNotes / verification）；
  - 已核对：`brand / spacing / radius / border / shadow / zIndex / layout / breakpoints / motion / typography / components / accessibility` 与 main `74ca1d1` 逐项一致；`color` 仅 `disabledInk` 变化。

## 3. 口径确认

- **首条 finding**：沿用 T-25A §15.10.2——点「去处理（N）」后 `.finding-head` 头部+标题完整可见、焦点在头、`aria-expanded=true`，**不要求整卡一屏**；T-26A 5 视口复测通过（320×640 头 242–294、标题 271.2–290 均在流内）。
- **320 双入口**：保持 T-25A §15.3.2 例外（padding `4px 12px`、gap `8px`、min-height `56px`、同宽、自然高度 63.9 / 56，不强制等高）；≥421px 保持 `12px 16px` 且等高。T-26A 只压缩外围间距/行高，不改入口规则。
- **320×640 与 320×720**：320×640 首屏边界句按 §15.11.1 纳入必达；320×720 同步更宽松（余量 87.4px）。
- **768 单列**：正式纳入移动主目标 ≤1,400px；采用「主张默认折叠摘要化」，不改变列顺序、不重排 DOM、不删除内容。
- **对比度**：≥5.0 自设目标（高于 AA 4.5）；仅调整 `disabledInk` 一个颜色 token 并记录；层级通过底色/边框/光标/语义保持可辨。
- **保留不修**：F-T26-08（导出预览开关位置，沿用 F-T24-06）、F-T26-09（1024 三栏 224.7px，沿用 F-T24-04）、F-T26-10（首条 finding 整卡，口径关闭 F-T24-09）、F-T26-07（无 `:active`，记录）、F-T26-11（320 结果态快速画像关闭按钮滚出，记录）；桌面 28px 按钮保持；F-T26-05 / F-T26-06 为建议 P2 修（不阻塞）。

## 4. 变更映射（旧值/旧文案 → 新值/新规则）

| 维度 | 旧值 / 旧规则 | 新值 / 新规则 | 落点 | 状态 |
|---|---|---|---|---|
| 禁用态字色 | `#5d6675` on `#e9edf3` = 4.93:1 | **`#586172`** on `#e9edf3` = **5.31:1**（on `#f2f4f7` 5.66） | `color.disabledInk`；`.btn:disabled`、`.btn.primary:disabled` | T-26A 规范目标（待工程/红队） |
| 320×640 欢迎块 | boundary bottom 542.7（截 47.9px） | boundary bottom **487.4**（余量 7.4px，scrollTop=0） | ≤420 `#streamInner`/`.welcome`/title/lead/entries/mech/boundary | T-26A 规范目标（模拟验证） |
| 320 首动作 | 1,273.8px（阈值 1,280） | **1,140.2px**（阈值 **1,240**） | ≤420 闸门前缀 12 条规则 | T-26A 规范目标（模拟验证） |
| 768 单列主张 | 默认展开，claim 列 881.2；首动作 1,958.6px | **默认折叠一行摘要**（36px），claim 列 304.8；首动作 **1,382.3px**（≤1,400） | 421–1023 `.gate-claim-summary` + `narrowGate ≤1023` | T-26A 规范目标（模拟验证） |
| 输入框焦点环（建议 P2） | composer `outline:none` + 12% 光圈 + 1px 边；表单 textarea 18% outline + 1px 边 | 建议 `outline:2px solid #1d4ed8`（offset 0/2px）+ 主色边 | `textarea:focus-visible` | 建议 P2（待确认） |
| 320×640 快速画像下载（建议 P2） | 位于 `.dp-grid` 后，`topFromModalTop 563`，差 25px 被折叠 | 建议 `.qp-actions` 移到 `.dp-grid` 之前 | `quick-profile.js` 渲染顺序（工程） | 建议 P2（待确认） |

> 术语/状态/导出文案沿用 T-25A §15.10，无新增变更；T-26A 复核 override 主文案「人工覆盖，不算系统通过」、导出说明句、三动作/三状态、Toast、`已手动改写/已写理由覆盖` 均与 main `74ca1d1` 一致（旧变体命中 0）。

## 5. 工程与红队同步清单（不弱化）

1. `g1-ui-chrome.redteam.mjs`：`T13.spacing-computed:320-idle-and-welcome-mech-dedup` 的 320 精确值按 §15.11.1 更新（welcome padding `4px 12px`、title `17.6px`、lead `14.3px/0px`、boundary/mech `13.2px`、entries marginBottom `0px`、streamInner padding `4px 12px 16px`）；`t17_320.firstActionTopFromGate <= 1280` → `<= 1240`；若存在 320 闸门间距精确断言按 §15.11.2 更新。
2. 768 单列：原断言主张默认展开/列高/首屏位置的测试改为「默认折叠 + 点击展开」；保留展开后正文、证据、复算值断言；≥1024 仍断言三栏 + 默认展开。
3. 对比度：相关断言 `4.93` → `5.31`；最低值 `5.19`；`tokens.color.disabledInk === '#586172'`；不得弱化 gate/契约/证据/安全断言。
4. 若采纳 F-T26-05 / F-T26-06：补 320×640 下载按钮无需滚动可见断言与 textarea 焦点环 `2px solid rgb(29,78,216)` 断言。
5. 保留不修项不回归：1024 三栏、导出预览开关位置、桌面 28px、≥421px 双入口等高、320 去处理后头+标题可见。

## 6. 本轮验证

- 设计走查（本地 CDP，5 视口）：0 横向溢出、0 真实裁切、0 字号越界、0 console/page/log 错误、0 外部请求；对比度仅禁用主按钮 4.93（1 项 <5.0、0 项 <4.5）；详细矩阵见 [t-26-review.md](t-26-review.md)。
- 候选方案模拟（本地临时注入 CSS，不改仓库）：见 §1 表；截图 `/tmp/t26-review/shots/sim-welcome-B-320x640-final.png`、`sim320-gate-320x720.png`、`sim768-gate-768x1024.png`、`sim320-contrast-320x720.png`。
- 仓库校验（仅新增/修改 `design/` 后执行，结果见交付报告）：`tokens.json` `JSON.parse` 通过（1.6.0）；`node scripts/check.mjs`、`node scripts/privacy_scan.mjs`、`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`。
- 未改产品代码、`tests/`、`scripts/`、`docs/`、`release/`；未跑 Chrome 红队脚本（g1/t19c/t20b/t21a/t22a/t24a）与 smoke；release 字节/哈希与 main `74ca1d1` 一致。

## 7. 限制

1. 内部走查与本地模拟，非真人测试、非读屏器人工走查、非无障碍合规；G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 保持 0/0；演示/G3 冻结。
2. 模拟为候选 CSS 注入，非工程实现；行高/间距在真实实现中可能因盒模型/字体度量有 ±1–2px 偏差，320×640 余量 7.4px、768 余量 17.7px 需工程实现后复测；若不足，可再收紧 2–4px（如 `.welcome-mech .mech-idx` 20→18 或 `.gate-board` gap 8px@421–1023）。
3. 对比度按可见文本 + 有效背景合成计算（阈值 5.0 / AA 4.5）；滚动后内容与隐藏状态未逐节点扫描；`disabledInk` 调整后全站最低 5.19（warn on surface2）仍 ≥5.0。
4. 仅 Linux Chrome 157.0.8103.38；未测 Edge/Firefox/Safari、真实触屏/读屏器；未验证导出 JSON/trace 内容（仅校验 Markdown 48,902 B 与文案/结构）。
