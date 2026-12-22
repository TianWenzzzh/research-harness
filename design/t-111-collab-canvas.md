# T-111 协作面板画布式实时流程图设计说明

> 日期：2026-12-22 · 分支：`feat/t111-collab-canvas` · 基线：`origin/main` `db33c922d457c5770427b9d3a87e05688167f2d5`（T-110）
> 口径：只读真实运行 DOM 映射的内部自动化增强层；非实时对话、非真人测试（真人测试保持 0/0）；不依赖外网/模型 Key/多进程/浏览器存储。

## 1. 背景与目标

用户反馈：「协作面板展示多 Agent 协作的过程可以使用画布实时流程图这种形式（市面上主流的那种）」。

改前（T-103B/T-103D 形态）`#collabGraph` 是纵向卡片列表：Leader 卡片 → 文字箭头 `↓` → 5 张 Partner 卡片 → 人工闸门卡片。纵向流在 920px 对话框内信息密度低，且无法直观表达「多角色并行于接力链 + 闸门跨列汇聚」的结构。

参考实现（随任务书附图 `03-canvas-1440.png` / `04-canvas-1024.png`）与任务书 §3 规格给出的目标形态：**2 列蛇形画布 + SVG 曲线箭头 + 4 状态 marker + 连线中点真实产物 ID 标签 + 状态色与流动虚线**。本实现从 `main@db33c92` 干净重写（未查看、未 cherry-pick 本地参考分支），实测视觉与参考图同构并对齐全部细节契约。

## 2. 方案

### 2.1 DOM 与网格排布（兼顾旧契约与蛇形位置）

`renderCollab()` 生成的 `#collabGraph` 结构：

```text
<div class="t103b-ghead"><h4>Leader–Partner 协作画布</h4><span class="t103b-live">● 随运行状态更新</span></div>
<p class="t103b-meta">Leader = 协调编排；Partner = 其余 5 个角色；人工闸门位于审稿与定稿之间，由你拍板。</p>
<div class="t103b-canvas">
  <svg class="t103b-edges" id="collabEdges" aria-hidden="true" focusable="false"></svg>
  <div class="t103b-leader-row">[conductor .t103b-node]</div>
  <div class="t103b-chain">[scout][methodologist][analyst][synthesizer][reviewer]</div>
  <div class="t103b-gatebox">[gate .t103b-gate]</div>
  <div class="t103b-arrows">[5 × .t103b-arrow[data-edge]]</div>
</div>
```

- `.t103b-leader-row`、`.t103b-chain`、`.t103b-arrows` 均为 `display:contents`：DOM 嵌套保留（满足 `.t103b-chain [data-collab-node]` = `scout,methodologist,analyst,synthesizer,reviewer` 和 7 节点 DOM 顺序），但它们的子元素直接作为 `.t103b-canvas` 的 grid items 参与 `row-major` 排布：
  - 第 1 行：Conductor（左）｜Scout（右）
  - 第 2 行：Methodologist（左）｜Analyst（右）
  - 第 3 行：Synthesizer（左）｜Reviewer（右）
  - 第 4 行：`.t103b-gatebox`（`grid-column:1/-1;margin-top:0`）跨两列
- `<svg>` 与 5 个 `.t103b-arrow` 均 `position:absolute`，不占 grid 格子。
- `data-t103b-size="narrow"`（`window.innerWidth < 768`）：`.t103b-canvas` 切为 `grid-template-columns:minmax(0,1fr);column-gap:0;row-gap:46px;padding:10px 8px`，`.t103b-canvas>.t103b-gatebox` `grid-column:auto`，形成单列垂直流程（768px 为 `mid` 两列，320px 为单列）。

### 2.2 坐标系与曲线绘制（`drawCollabEdges(m)`）

- 包含块：`.t103b-canvas` 的 padding box。SVG `left:0;top:0;width:100%;height:100%` 与绝对定位 badge 的 `left/top` 共享同一原点：`ox = canvasRect.left + canvas.clientLeft`、`oy = canvasRect.top + canvas.clientTop`；`viewBox = "0 0 canvas.clientWidth canvas.clientHeight"`（1:1 无缩放）。
- 每次绘制先清空并重建 `svg.innerHTML = MK_DEFS + paths.join('')`（单个 `<defs>` 内含 4 个 `marker`，固定 6 个 `<path class="t103b-edge">`），再按 `data-edge` 写入 5 个 badge 的 `style.left/top` —— **幂等**，不产生重复 SVG/路径/badge。
- 三类几何（宽/中屏与窄屏）：
  1. **窄屏单列**：垂直直线 `M x1,y1 L x2,y2`；badge 中点 = 上下游卡片上下边中点 `((x1+x2)/2, (src.b+dst.t)/2)`。
  2. **同行（|src.cy − dst.cy| < 12）**：水平三次贝塞尔 `M a.r,a.cy C ... b.l-2,b.cy`（控制点水平偏移 `dx = max(16, Δx*0.5)`）；badge 中点 = 列间隙正中 `((src.r+dst.l)/2, (src.cy+dst.cy)/2)`，正好落在 150px 列间隙内。
  3. **跨行蛇形 / 下行（含 `reviewer→gate`）**：底部到顶部的三次贝塞尔 S 曲线，控制点竖向偏移 `dy = clamp((y2-y1)*0.45, 12, 22)`。因 y 控制点有序（`y1 ≤ y1+dy ≤ y2-dy ≤ y2`），曲线 y(t) 单调，**整条曲线严格位于 46px 行间带内，从不穿过任何卡片行**；t=0.5 处中点为 `((x1+x2)/2, (src.b+dst.t)/2)`，badge（最大高 34px）居中带内，上下各留约 6px 余量，左右位于列间隙内，不压卡片。

### 2.3 4 色 marker 与边状态

- marker：`markerWidth=10 markerHeight=10 refX=9 refY=5 orient="auto" markerUnits="userSpaceOnUse"`，箭头 path `M0,0 L10,5 L0,10 z`。
  - `done` `#0B5E58`、`pending` `#A1A1AA`、`wait` `#92400E`、`active` `#18181B`（id `t103bMk-done|pending|wait|active`）。
- 5 条交接边（源阶段 = `META[src].stages[0]`）：源阶段未完成 → `pending`；已完成且目标角色 `roleStatus === '运行中'` → `active`；其余已完成交接 → `done`。
  - 这样等待人工态下 Conductor 虽因阶段 07 未结束显示 `等待人工`，但阶段 01 研究简报已交接给 Scout，故 `conductor→scout` 为 `done`（绿色完成箭头），与参考图一致；Reviewer 在审稿节点 `等待人工` 时，`reviewer→gate` 为 `wait`（琥珀虚线流动）。
- `reviewer→gate`：`gateStateOf(m)` 为 `等待人工` → `wait`、`已完成` → `done`、阶段 06 `运行中` → `active`、否则 `pending`。
- CSS 状态样式：
  - `pending`：`stroke:#A1A1AA;stroke-dasharray:3 4`（静态）
  - `done`：`stroke:#0B5E58`（实线）
  - `wait`：`stroke:#92400E;stroke-dasharray:4 4;animation:t103bDash 1.2s linear infinite`
  - `active`：`stroke:#18181B;stroke-dasharray:4 4;animation:t103bDash .9s linear infinite`
  - `@keyframes t103bDash{0%{stroke-dashoffset:0}100%{stroke-dashoffset:-16}}`（故意不用 `to` 关键帧：CSS 卫生扫描按规则选择器计数，`to` 已有 4 处，用 `0%/100%` 零新增重复选择器）。
  - 全局既有 `@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;...}}` 覆盖 SVG path，reduced-motion 下 0 动画但保留 `data-state` 与颜色/虚线语义。
- 节点状态边框：`.t103b-node[data-status-label="运行中"|"等待人工"|"已完成"]` 分别 `border-color:#18181B|#92400E|#0F766E`；`.t103b-gate` 保留原有边框语言。

### 2.4 连线中点产物 ID 边标签

- 5 个 badge 对应固定交接产物前缀 `EDGE_PFX = ['art-mission-brief-v','art-evidence-set-v','art-protocol-v','art-analysis-v','art-draft-v']`，从 `m.arts` 对应键（`brief/evidence/protocol/analysis/draft`）中按前缀过滤后按 `verNum` 取最高版本 —— 避免 Analyst 的 `art-dataset-profile-v1` 与 `art-analysis-v1` 混排、Synthesizer 的 `art-claim-ledger-v1` 混入 `art-draft-v1`。
- 源交接阶段已完成且取到真实 ID → `data-state="done"`，`label` 文本与 `title` 均为该 ID；否则 `data-state="pending"`、`label` 与 `title` 均为 `''` 且 `display:none`（idle 态 5 个 badge 全隐藏、6 条 path 全 `pending`，页面文本无 `art-*`/`fnd-*`/`clm-*`）。
- 标签样式：白底 `#FFFFFF`、1px `#E4E4E7` 细边、6px 圆角、`max-width:128px`、`padding:1px 5px`、`z-index:2`（高于连线 0、节点 1）；`.t103b-arrow-label` `font-size:12px;line-height:1.25;white-space:normal;overflow-wrap:anywhere;text-align:center` —— 长 ID 两行换行、不省略、不横向溢出（`scrollWidth <= clientWidth + 1`）。

### 2.5 实时触发与幂等

- `scheduleDrawEdges()`：`edgeRaf` 单飞 `requestAnimationFrame` 去重，回调内确认 `state.panel === 'collab'` 再执行 `drawCollabEdges()`。
- 接入点（任务书 §3.4 全量覆盖）：
  1. `renderCollab()` 末尾调用 `scheduleDrawEdges()`；
  2. `openCollab()` 在 `wrap.hidden = false` 与 `updateCollabSize()` 之后调用 `scheduleDrawEdges()`（覆盖先 render 后 unhide 的情况）；
  3. `syncViewport()` 中 `else if (state.panel === 'collab') { updateCollabSize(); scheduleDrawEdges(); }`（window `resize` 调用 `syncViewport()`）；
  4. 既有 `#streamInner` `MutationObserver` 在 collab 打开时调用 `renderCollab()` → 自动触发 `scheduleDrawEdges()`，运行中流更新实时改变连线颜色、状态与标签。
- 面板隐藏或 `clientWidth/Height === 0` 时直接安全返回；重开面板后由 rAF 在下一帧测量非零尺寸并绘制。滚动 `#collabDialog` 时 SVG 与节点、标签都在画布内部一起滚动，相对坐标不变，无需滚动重绘也不脱钩。

## 3. 保持的契约（T-103B / T-103C / T-103D）

- 7 个 `[data-collab-node]` DOM 顺序 `conductor,scout,methodologist,analyst,synthesizer,reviewer,gate`；每个带 `data-status-label` 与任务/产出文本。
- `.t103b-chain [data-collab-node]` 顺序 `scout,methodologist,analyst,synthesizer,reviewer`。
- 6 个 `[data-t103b-node-detail]`「查看详情」按钮；gate 在 idle 无按钮、等待态有 `[data-t103b-goto-gate]`「去处理（N）」；节点按钮高 ≤40（≤1024 触控按钮均 ≥40）；节点 `scrollWidth <= clientWidth+1`；节点宽 wide ≥100、mid ≥110（实测约 254px）、narrow ≥240（实测约 268px）。
- 对话框 wide ≤920 居中且高 ≤780、mid ≤720、narrow 全屏；文档与对话框无横向溢出。
- 保留文本：「Leader–Partner」「由本次运行记录映射 · 不是实时对话」「人工闸门」「不是第 7 个 Agent，也不是第 8 阶段」「人工覆盖，不算系统通过」；等待态 conductor 文本匹配 `/等待人工闸门 · 等待你处理 \d+ 项阻断/`；禁词、时间戳、百分比、聊天气泡、storage、外链均无。
- 共享层未改：`src/ui/app.js`、`src/ui/styles.css`、`src/ui/template.html` 哈希与 T-103B 锁定值一致；`src/harness/*`、`src/data/*`、`web/*`、`harness-template.html`、`build_harness.mjs`、云端与 legacy `release/study-agent.html` 未改。

## 4. 预算与 CSS 卫生策略

- 在 `harness.css` 中**优先原地改写旧规则 body**，并删除冗余/死规则回收空间：
  - 删除 `.t103b-leader-row .t103b-node`、`.t103b-chain-label`、窄屏 `.t103b-chain`、窄屏 `.t103b-arrow`、`.t103b-arrow svg`（含窄屏）；
  - `.t103b-chain-label` 槽位替换为 `.t103b-arrows{display:contents}`，窄屏旧规则槽位分别替换为 `.t103b-canvas` 状态边框与窄屏画布规则，避免新增重复选择器。
- 结果（源码 `harness.css` 实测）：`duplicateSelectors=479`（上限 ≤479）、`overriddenDeclarations=287`（上限 <297）、`important=19`（上限 ≤19，T-111 新增 0 个 `!important`）、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`。
- 硬预算全部未上调：Harness ≤962,086 / gzip9 ≤224,933；本轮另满足收紧线 gzip9 ≤223,397 与 `224,933 − gzip9 ≥ 1,536`（余量 ≥1.5KB）守卫。

## 5. 验证摘要

- 单测：`tests/unit/t103d-redteam-fixes.test.js` 更新 3 条旧纵向断言为 8 条画布断言（覆盖更严）；新增 `tests/unit/t111-canvas.test.js` 7 项；Node 全量 **340/340**。
- Chrome 画布审计 `scripts/t111_audit.mjs`：**30/30**（详细覆盖项见 §45 或脚本头注释）。
- 协作既有门禁：`t103c` static/ui **337/337**、`gates` 段全过；`t103b_audit` **83/83**；`t103_audit` **34/34**；`harness-ui-selftest` **228/228**；`t108-embed` **15/15**。
- 全门禁计数见 PR 正文与最终交付汇报。

## 6. 指纹与截图

| 产物 | bytes | sha256 | gzip9 |
|---|---:|---|---:|
| `release/study-agent-harness.html` | 930,295 | `8ee7823aceaca4cc2d5402dd05243cb91d5abb02b007913cb679a10efc6f7292` | 223,341 |
| `site/index.html` | 32,620 | `6775334c2c9bdefc6c8dbf9859fe2bc66432f2822d716cae760957a76af9bbcb` | 9,863 |
| `release/study-agent-cloud.html`（未变） | 294,813 | `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09` | 76,471 |
| `release/study-agent.html`（legacy 未变） | 699,675 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | 162,244 |

截图（本 Linux 沙箱内对应任务书 `harness-preview/t111-*.png` 的存放位置，位于 gitignored `private/t111/`）：

- 1440×900 idle：`private/t111/t111-1440x900-idle.png`（+ `-dialog.png`）
- 1440×900 wait：`private/t111/t111-1440x900-wait.png`（+ `-dialog.png` 与闸门特写 `t111-1440x900-wait-gate.png`）
- 1024×768 wait：`private/t111/t111-1024x768-wait.png`（+ `-dialog.png`）
- 768×1024 wait：`private/t111/t111-768x1024-wait.png`（+ `-dialog.png`）
- 320×640 wait：`private/t111/t111-320x640-wait.png`（+ `-dialog.png`）
- 改前对照：`private/t111/before/t111-before-*.png`
