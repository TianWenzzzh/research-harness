# 设计复验记录 · PR #15 / T-07B 生产工作台（R2 最终视觉复验）

> 评审：产品设计（T-07A） · 日期：2026-12-16  
> 评审对象：PR #15 · 分支 `feat/t-07b-workbench` · head `c48c354`（`fix(ui): address T-07A PR #15 visual review (B1/M1/M2/m1-m6)`）  
> 评审分支：`design/t-07a-review-pr15-r2`（基于 `feat/t-07b-workbench` @ `c48c354`，**只新增本评审文档**；不改产品代码、不加辅助功能）  
> 对照基准：`design/c2-spec.md`、`design/tokens.json`、`design/brand/logo-mark.svg`；构建产物 `release/study-agent.html`（sha256 `91ee409ed62f00baf2b63097c30a8ce65f037b934a63d0a4569f9a477b7121c6`）。  
> 证据口径：以下结果均来自本轮真实 Chrome 157.0.8103.38（headless + CDP，`file://` 打开 `release/study-agent.html`）实际执行；临时脚本 `/tmp/review-pr15-r2.mjs` 未入库；截图保存在 `private/review-pr15-r2/`（25 张，**未入库**）。真人测试仍为 0；本记录不替代红队/CI/Gate 签核。

## 0. 最终结论

**设计复验通过，允许合并 PR #15。**

上一轮记录的 **B1 / M1 / M2 / m1–m6 共 9 项全部清零**；本轮未发现新增 blocker / major / minor 缺陷。品牌、C2 布局、7 阶段、Agent 状态、协作流、Composer、工作台默认收起与数字徽标、审稿阻断/人工闸门/完成/导出/回放均保持正常，1440×900 / 1366×768 / 320×640 无横向溢出、静态状态对比度 0 违规、0 外部请求/0 console error。

| 编号 | 级别 | 上一轮问题 | 本轮结果 | 状态 |
|---|---|---|---|---|
| B1 | blocker | 1366/1440 人工闸门表单确认按钮被 Composer 遮挡 | 1440/1366 的改写/忽略表单、文本框、确认按钮全部在流可视区内；`elementFromPoint` 命中自身 | **已清零** |
| M1 | major | 320 阻断态标题 53px、finding 标题 0–16px | 顶栏两行布局：标题宽 264px；finding 标题宽 252px、换行独占一行，类别/clm 可读；无横向溢出 | **已清零** |
| M2 | major | 非阻断 major 排在 blocker 前 | 审稿卡 / 人工闸门卡 / 工作台审稿闸门面板均为 `fnd-003/004/005`（blocker）在前、`fnd-001/002`（major）在后 | **已清零** |
| m1 | minor | 运行中禁用主按钮过渡对比度 1.16:1 | 过渡仅 `box-shadow 0.15s`；进入运行瞬间背景即为 `#e9edf3`、字 `#5d6675`，对比度 4.93:1，0 违规 | **已清零** |
| m2 | minor | 320 导出弹窗 manifest 描述被挤成窄列 | 320 下名称+标签一行、描述独占整行（宽 246px），三条 manifest 高度 68/68/51px | **已清零** |
| m3 | minor | 导出弹窗含“不使用占位”文案 | 文案改为“以下文件由 Study Agent 运行时在本地生成（schemaVersion 0.2.1 · engine …）；点击按钮下载。”；弹窗内 `占位` 0 命中 | **已清零** |
| m4 | minor | 示例问题新增、单步/重置演示未降级 | 无 `示例问题`/`快捷追问`/追问行；主操作区仅运行/暂停，右侧「演示辅助」次要链接组含单步/重置演示；≤1023 隐藏重置演示 | **已清零** |
| m5 | minor | 产物空态“待生成”出现两次 | 空态每行仅 1 次“待生成”（meta 改为“—”） | **已清零** |
| m6 | minor | `gate-rail` 未写入规格/tokens | `design/c2-spec.md` 与 `design/tokens.json` 已回写 gate-rail（14px 高、margin-top 6/5、字号 10/9.5、6px 点、三态）与演示辅助分组 | **已清零** |

**残余问题列表：无（0 blocker / 0 major / 0 minor）。** 非阻塞观察见 §4，不影响合并结论。

## 1. 逐条复验（上一轮 9 项）

### B1 · 人工闸门表单完整可见（1440×900 / 1366×768）— 通过

真实 Chrome 实测（`#stream` 可视区内；`elementFromPoint` 取元素中心）：

| 视口 / 表单 | stream 区 | `#gateForm` | `#gateText` | `#gateConfirm` | 中心命中 | 结论 |
|---|---|---|---|---|---|---|
| 1440×900 · 手动改写 | y=190–775（Composer top=775） | 582–703 | 612–670 | 676–703 | 文本框/按钮均命中自身 | 全部完整可见 |
| 1440×900 · 带理由忽略 | 同上 | 582–703 | 612–670 | 676–703 | 均命中自身 | 全部完整可见 |
| 1366×768 · 手动改写 | y=180–652（Composer top=652） | 463–584 | 493–551 | 557–584 | 均命中自身 | 全部完整可见 |
| 1366×768 · 带理由忽略 | 同上 | 463–584 | 493–551 | 557–584 | 均命中自身 | 全部完整可见 |

- 焦点进入 `#gateText`（`activeId=gateText`），且 `ensureGateFormVisible()` 将整张表单滚入流视口；保存/确认按钮不再被 Composer 覆盖。
- 截图：`private/review-pr15-r2/1440-gate-rewrite-form.png`、`1440-gate-ignore-form.png`、`1366-gate-rewrite-form.png`、`1366-gate-ignore-form.png`。
- 附带验证三动作：空内容确认按钮禁用；接受修改 / 手动改写 / 带理由忽略均成功，徽标 `3 → 2 → 1 → 隐藏`、`aria-label` 同步移除。

### M1 · 320×640 阻断态可读性 — 通过

- 顶栏在 ≤420px 换行：第一行 ☰ + 标题（`h1` 宽 **264px**，阻断态不再被挤到 53px），第二行状态芯片（x=10, w=112）与工作台入口（x=128, w=88），顶栏高 83px；页面 `overflowX = 0`。
- 审稿发现按 blocker 在前；每条 `.f-title` 宽 **252px**、`white-space: normal`、标题独占整行，文本完整显示（如 `过度推断 overreach · clm-011`、`无依据 no_evidence · clm-012`）；阻断头行高 52px、major 头行高 71px，无截断、无横向溢出。
- 320 阻断态状态芯片 `等待人工 · 3 阻断`、徽标 `3`（入口 `aria-label="工作台，3 项待处理"`）、告警条与 Composer 均可见；覆盖抽屉宽 294px、带 scrim、Esc 关闭生效；对比度 0 违规（最低 4.93:1）。
- 截图：`private/review-pr15-r2/320-blocked.png`、`320-blocked-drawer.png`、`320-idle.png`、`320-ready.png`、`320-done.png`。

### M2 · 审稿发现阻断优先排序 — 通过

1440×900、1366×768、320×640 三视口的实测 DOM 顺序一致：

- **审稿卡（`#reviewCard .review-row`）**：`fnd-003 blocker → fnd-004 blocker → fnd-005 blocker → fnd-001 major → fnd-002 major`
- **人工闸门卡（`#gateCard .finding`）**：`fnd-003 → fnd-004 → fnd-005 → fnd-001 → fnd-002`（严重级别 blocker→major→minor）
- **工作台审稿闸门面板（`#wbPanel .finding-card`）**：同上顺序；面板首屏从 `阻断 blocker fnd-003` 开始
- 阻断态默认展开 `fnd-003`（首个 open blocker）；告警条 “Reviewer 拦下 2 条主张（3 个阻断项）” 与徽标 3 计数一致。
- 截图：`private/review-pr15-r2/1440-blocked.png`、`1440-blocked-drawer-gate.png`、`1366-blocked.png`、`1366-blocked-drawer.png`、`320-blocked.png`、`320-blocked-drawer.png`。

### m1 · 运行中禁用主按钮对比度 — 通过

- 进入“运行中”瞬间实测：按钮背景 `rgb(233, 237, 243)`（`#e9edf3`）、文字 `rgb(93, 102, 117)`（`#5d6675`）、`transition: box-shadow 0.15s`（已移除背景过渡）；运行态对比度扫描 96 个文本节点，最低 **4.93:1**，**0 违规**；220ms 后复测仍为 4.93:1。
- 截图：`private/review-pr15-r2/1440-running.png`、`1440-paused.png`。

### m2 · 320 导出弹窗 manifest 文本 — 通过

320×640 导出弹窗（288×563，无横向溢出，焦点 `btnCloseModal`）：

| 文件 | 名称/标签行 y | 描述位置 | 描述宽度 | 行高 |
|---|---|---|---|---|
| research-dossier.md | y=151 | y=172（在名称下方） | 246px（近整行） | 68px |
| run-bundle.json | y=223 | y=244（在名称下方） | 246px | 68px |
| trace.jsonl | y=296 | y=317（在名称下方） | 246px | 51px |

- 截图：`private/review-pr15-r2/320-done-modal.png`；Esc 关闭后焦点返回“查看导出清单”，`overflowX=0`。

### m3 · 导出弹窗占位文案 — 通过

- 弹窗副标题实际文本：`以下文件由 Study Agent 运行时在本地生成（schemaVersion 0.2.1 · engine study-agent-harness@0.2.1）；点击按钮下载。`
- `#exportModal` 内 `占位` 0 命中；`release/study-agent.html` 全文 `占位` / `示例问题` / `快捷追问` / `追问` / `研枢` / `最近任务` / `research-archive` 均 0 命中（测试断言同步更新并通过）。
- 新建研究弹窗标题改为 `新建研究 · 本地数据画像（最小能力）`，副标题无“占位”，明确最小能力边界（截图 `1440-new-modal.png`）。
- 截图：`private/review-pr15-r2/1440-done-modal.png`、`1440-new-modal.png`、`320-done-modal.png`。

### m4 · 示例问题移除与单步/重置演示降级 — 通过

- 空闲 1440×900：`hasQuickRow=false`、`hasQuickChips=false`、页面文本无 `示例问题/快捷追问/追问`；`.control-left` 仅 `#btnRun ▶ 运行`、`#btnPause 暂停`；右侧 `.demo-aux-group` 为 `演示辅助 单步 重置演示`（`#btnStep`/`#btnReset` 均为 `link-btn aux-link` 次要链接，与主按钮区分）。
- 1366×768：控制行左右两组同一行（左组右缘 522 < 右组左缘 760），无换行挤压；`演示辅助 单步 重置演示` 可见。
- 320×640：重置演示 `display:none`（≤1023 隐藏），仅显示 `演示辅助 单步`；控制行高 32px，Composer 高 125px，运行/暂停/单步均在视口内；`overflowX=0`。
- 截图：`private/review-pr15-r2/1440-idle.png`、`1366-idle.png`、`320-idle.png`。

### m5 · 产物空态“待生成”唯一 — 通过

- 1440 与 320 空态工作台产物面板 7 行，每行文本均为 `简报 研究简报 — 待生成` 形式，`pendingCount=1`；不再出现两次“待生成”。
- 截图：`private/review-pr15-r2/1440-idle-drawer-artifacts.png`、`320-idle-drawer-artifacts.png`。

### m6 · `gate-rail` 回写设计规格/tokens — 通过

- `design/c2-spec.md`：布局表新增「HUMAN_GATE 门控行（gate-rail）」行（高 14px、margin-top 6px/紧凑 5px、字号 10px/移动 9.5px、点 6px、三态文案与颜色、7 阶段口径不计第 8 阶段）；Composer 行补充演示辅助分组；≤420px 响应式规则同步顶栏换行、finding 换行、manifest 描述整行。
- `design/tokens.json`：`layout.progress.gateRail`（14/6/5/10/9.5/6 + 三态）与 `layout.composer.demoAux`（演示辅助项、≤1023 隐藏重置演示、不进入示例问题/追问）已入库，JSON 可解析；测试 `tests/unit/build-ui.test.js` 增加回写断言。
- 实测渲染与 tokens 一致：1440 `gateRail` 高 14px、margin-top 6px、字号 10px；1366 高 14px、margin-top 5px；320 字号 9.5px；页面 `streamTop=137`（1440）、`127`（1366），布局正常、对比度 0 违规。
- 截图：`private/review-pr15-r2/1440-idle.png`、`1366-idle.png`、`320-idle.png`、`320-blocked.png`。

## 2. 回归检查（通过项）

- **品牌**：`Study Agent · 科研协作 Harness`；`study agent` + `HARNESS` + `科研协作 Harness`；S-Loop 方案 A mark（24×24，`currentColor` → `rgb(15,23,42)`），无渐变/阴影；旧品牌 0 命中。
- **结构与抽屉**：侧栏 212 / 中栏自适应 / 工作台 348（展开）；默认收起（`wb-closed`、`display:none`、`aria-expanded=false`、无徽标）；工作台入口 1440 空态 72×31、阻断 93×31；1366 阻断 93×31；320 阻断入口可见；阻断态不自动弹开，4 个 tab 均 `tabindex=0`。
- **7 阶段 / Agent / 卡片**：7 阶段顺序与状态（0/7 → 1/7 暂停 → 6/7 阻断/可定稿 → 7/7 完成）；HUMAN_GATE 行三态；6 Agent 空闲/暂停/运行/等待/完成动作与状态点；计划/证据/分析/草稿/审稿/闸门/定稿卡；运行骨架卡 typing。
- **人工闸门与导出**：接受修改（accept_fix）、手动改写（edit，空内容禁用）、带理由忽略（override，空理由禁用且显示“不算系统通过”）；徽标 `3→2→1→隐藏`；可定稿后定稿卡 `art-draft-v2` / `art-dossier-v1`；导出弹窗 manifest 三项均“真实导出”，实际下载生成 `research-dossier.md` 29499 bytes、`run-bundle.json` 257297 bytes、`trace.jsonl` 19579 bytes；焦点打开在关闭按钮、Esc 关闭后返回“查看导出清单”。
- **回放**：运行轨迹面板点击「回放本次运行」→“回放一致：12 个产物的规范化 payload 与 hash 一致；58 条 SessionEvent 序列一致（engine=study-agent-harness@0.2.1）。”，轨迹 58 条。
- **对比度**：1440 空态 86 节点最低 5.26；暂停 / 运行中 96 节点最低 4.93/5.20；阻断（抽屉收起/展开）286/347 节点最低 4.93；可定稿 296 节点最低 5.20；完成+弹窗 313 节点最低 5.20；1366 空态/阻断/抽屉 86/285/346 节点最低 5.26/4.93/4.93；320 空态/阻断/抽屉/导出 114/329/329/363 节点最低 5.26/4.93/4.93/5.20；**全部 0 违规**。
- **响应式**：1440×900 / 1366×768 / 320×640 全部测试状态 `scrollWidth - innerWidth = 0`；1366 紧凑高度生效；320 阶段轨内部滚动（480/300）、覆盖抽屉 294px、scrim 与 Esc 关闭、Agent 抽屉正常；导出弹窗 288×563 无溢出。
- **离线/构建/测试**：0 外部请求（仅本地 `file://` 页面）、0 JS 异常、0 console error、0 error 日志；`npm test` **128 / 128 通过**；`node scripts/check.mjs` `ok:true, filesScanned:90, privacyFindings:0`；`node scripts/privacy_scan.mjs` `ok:true, filesScanned:90, findings:[]`；`node scripts/build.mjs` 输出与 `release/study-agent.html` 逐字节一致（sha256 `91ee409e…b7121c6`）。

## 3. 截图清单（`private/review-pr15-r2/`，未入库）

- 1440：`1440-idle.png`、`1440-idle-drawer-artifacts.png`、`1440-paused.png`、`1440-running.png`、`1440-blocked.png`、`1440-blocked-drawer-gate.png`、`1440-gate-rewrite-form.png`、`1440-gate-ignore-form.png`、`1440-ready.png`、`1440-done-modal.png`、`1440-done.png`、`1440-trace-replay.png`、`1440-new-modal.png`（13 张）
- 1366：`1366-idle.png`、`1366-blocked.png`、`1366-blocked-drawer.png`、`1366-gate-rewrite-form.png`、`1366-gate-ignore-form.png`（5 张）
- 320：`320-idle.png`、`320-idle-drawer-artifacts.png`、`320-blocked.png`、`320-blocked-drawer.png`、`320-ready.png`、`320-done-modal.png`、`320-done.png`（7 张）

## 4. 非阻塞观察与边界（不影响本次通过）

- **非阻塞观察（可选后续打磨，不计入残余缺陷）**：
  1. 320×640 打开导出弹窗瞬间，toast“研究档案已生成：可下载真实文件”在 2.6s 内叠在弹窗底部按钮区域上方（`pointer-events:none`，不阻断点击；为既有 tokens `toast z=120 > modal z=100` 设定），后续可考虑弹窗打开时不弹 toast 或降低 toast 层级。
  2. 侧栏页脚新增“已知限制：未做完整焦点陷阱与读屏器人工走查；自动对比度扫描不等于无障碍合规”，属诚实披露的 QA 文案，未写入 `c2-spec.md` 侧栏文案；如不希望出现在生产 UI 可后续移至说明页（不影响本轮视觉通过）。
- **未在本轮范围**：读屏器（NVDA/VoiceOver）人工走查、完整 focus trap、真人 5 秒/60 秒测试（仍为 0）、数据来源/许可证/哈希审计、模型适配器（P1）。
- **交接**：本评审分支只新增 `design/design-review-pr15-r2.md`；沙箱无 GitHub 推送凭据，未 push / 未开 PR；patch 与 bundle 已导出到共享盘任务目录 `t-07a-review-r2/`（路径见交接说明），请团队助理/负责人推送并在 PR #15 上记录本复验结论，合并由负责人/团队助理执行。
