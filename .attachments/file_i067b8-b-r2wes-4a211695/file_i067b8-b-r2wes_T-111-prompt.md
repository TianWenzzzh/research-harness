# 提示词 1 · T-111 协作面板改为画布实时流程图

你是 Study Agent（TRAE AI 全国大学生创造力大赛参赛作品）的 Agent Team 主控，请自主、连续、高标准完成本轮任务，不要停下来问我“是否继续”，遇到问题自行审计、定位、修复并验证到全绿。

## 0. 本轮任务（一句话）

用户反馈：「协作面板展示多 Agent 协作的过程可以使用画布实时流程图这种形式（市面上主流的那种）」。

当前协作面板（T-103B 实现）的协作图区是**纵向卡片列表**：Leader 协调编排卡片 → 5 个 Partner 接力卡片（每张卡片之间用一行文字箭头 `↓` 连接）→ 人工闸门卡片。请把它升级为**主流多 Agent 产品的画布式实时流程图**：节点卡片 + SVG 连线/箭头 + 连线中点产物 ID 边标签 + 状态色/状态动画，并随真实运行状态实时更新；保持只读真实运行记录映射、无假数据/假动效/无 storage/无外链。

随消息附参考截图（T-111 参考实现，达到或超过该效果）：
- `03-协作画布参考-1440.png`：1440 视口等待人工态（2 列蛇形 + 曲线箭头 + 产物 ID 标签 + 状态色 + 闸门跨列）
- `04-协作画布参考-1024.png`：1024 视口中态
- 可选：`05-协作画布参考-768.png`、`06-协作画布参考-320.png`（320 为单列垂直流程）

> 说明：仓库本地可能存在未推送分支 `feat/t111-collab-canvas` 作为参考，但不要依赖或 cherry-pick；请从 `main@db33c92` 干净实现，并自行完成全部测试与验收。

## 1. 项目基线与硬约束（必须遵守）

- 仓库：`d:\AIC智能体互联\research-harness`；当前 `main`：`db33c92`（T-110）。先 `git fetch && git checkout main && git pull --ff-only`，再新建独立分支 `feat/t111-collab-canvas`；禁止直推 main。
- 线上：`https://study.47.114.38.125.sslip.io/`（落地页）；`/harness`、`/study-agent-harness.html`、`/study-agent.html` 为同一离线 Harness；`/cloud` 云端；`/api/healthz`。
- 构建：`node scripts/build_harness.mjs` → `release/study-agent-harness.html`（必须确定性、可复现）；`node scripts/build_cloud.mjs` → 云端（本轮不改云端）；`site/index.html` 直接维护；legacy `release/study-agent.html` 不重建、逐字节不变（699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`）。
- 基线指纹（T-110）：Harness 926,056 B / `f864abc69faf18c56b5eac29c7e54a2bf31e7b64e21fe6a861198c57edc4427c`（gzip9 222,007）；落地页 32,620 B / `e1d08d5b4069940f4f1b9100521cbf79f5fadcf8409dea01531f8b6dbbc1e3ab`（gzip9 9,863）；云端 294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`（gzip9 76,471）；legacy 699,675 B / `39c4d3fc…13ba`。
- 预算硬上限（严禁上调）：Harness ≤962,086 B / gzip9 ≤224,933，且 t100/t102 要求 gzip9 余量 ≥1.5KB → **gzip9 ≤223,397**（当前 222,007，本轮可用增长约 1.39KB）；落地页 ≤43,600 B / gzip9 ≤12,200；云端 ≤348,170 / 79,449。
- CSS 卫生硬线（`perf_budget` + `t100`）：`src/ui/harness.css` 当前 `duplicateSelectors=479`（上限 ≤479，**零余量**）、`overriddenDeclarations=287`（上限 <297，仅 9 余量）、`important=19`（上限 ≤19，**零余量**）、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`；`web/styles.css` 不得改动。
  → 新样式尽量**直接修改现有规则**（改数值/属性不增加覆盖计数）；新增规则必须使用此前不存在的唯一选择器（如 `.t103b-canvas`、`.t103b-edge`、`.t103b-ghead`、`.t103b-live`、`.t103b-arrows`、`.t103-collab[data-t103b-size="narrow"] .t103b-canvas` 等）；**不要新增 `!important`**；不要重复同一选择器；不要留下未被 JS/模板引用的死 class token；如超线，只能合并/清理旧规则，不得改阈值。
- 允许修改：`src/ui/harness.js`、`src/ui/harness.css`、`src/ui/harness-template.html`（非必要不改）、`scripts/build_harness.mjs`（仅在确需压缩时，保持确定性）、`site/index.html`（仅同步数字/短指纹）、`tests/**`、`scripts/g3_material_check.mjs`、`scripts/deploy_release.mjs`、`tests/redteam/**`、`scripts/t103_audit.mjs` / `scripts/t103b_audit.mjs`（仅可移植性修复，不得放宽断言）、`docs/**`、`design/**`。
- 禁止修改：`src/ui/app.js`、`src/ui/styles.css`、`src/ui/template.html`、`src/harness/*`、`src/data/*`、`web/*`、legacy `release/study-agent.html`。落地页保持 0 `<script>`、CSP `default-src 'none'`、`script-src 'none'`、无外部请求、无 `url(`。
- 设计红线：白底 `#FFFFFF` + 墨色 `#18181B` + 细边 `#E4E4E7/#D4D4D8`；语义色 ok `#0F766E` / warn `#92400E` / danger `#B91C1C` 只用于状态；禁止 gradient / backdrop-filter / 999px 胶囊 / 内部元素 box-shadow / 小字 <12px / 字重 ≥700 / emoji / >24px 元素圆角 >10px；保留 focus-visible、`prefers-reduced-motion`（全局禁用动画）、触控 ≥40px（≤1024）。
- 数据与口径红线：只读真实运行 DOM 映射；禁止假数据/假消息/假进度/假动效/时间戳/百分比/聊天气泡；禁止 `localStorage`/`sessionStorage`/`indexedDB`；`harness.js` 内禁止任何 `http(s)://` 外链；不编造用户、Session、指标；真人测试保持 0/0。
- 门禁（T-110 基线，全部必须绿；允许为有意的设计变更更新断言，但必须保持或提高覆盖，**禁止放宽/删除断言**）：
  - `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` → 333/333
  - `CHROME_BIN="C:/Program Files/Google/Chrome/Application/chrome.exe" node tests/redteam/harness-ui-selftest.mjs` → 228/228
  - `CHROME_BIN=... node scripts/cloud_ui_smoke.mjs` → 133/133
  - `node scripts/g3_material_check.mjs --strict` → 25/25
  - `node tests/redteam/t30a-materials.mjs --strict --no-network` → openP0/P1=0（已知非阻断 P2：`site-link-count-zero`）
  - `CHROME_BIN=... node tests/redteam/t30b-site-chrome.mjs` → 3/3
  - `CHROME_BIN=... node tests/redteam/t108-embed.mjs` → 15/15
  - `CHROME_BIN=... node tests/redteam/t102-final.mjs --sections visual,release,perf --out private/t111-t102` → 113 checks 0 failed（visual 96/96）
  - `CHROME_BIN=... node tests/redteam/t103c-agent-collab.mjs --sections static,ui --out private/t111-t103c` → 337/337；再加 `gates` 段 12 项全过（Windows 下若 `scripts/t103_audit.mjs` / `t103b_audit.mjs` 硬编码 `/opt/google/chrome/chrome`，可改为 `process.env.CHROME_BIN || '/opt/google/chrome/chrome'`；若 `t103c` 的 `gate-node` 依赖 bash，可改为直接 `spawnSync(process.execPath, ['--test', ...])` 并兼容 `ℹ tests` / `# tests` 输出，不得放宽阈值）
  - `node scripts/t103b_audit.mjs` → 83/83；`node scripts/t103_audit.mjs` → 34/34
  - `node scripts/perf_budget.mjs` → ok；`node scripts/check.mjs` → ok；`node scripts/privacy_scan.mjs` → 0
- 指纹同步清单（改 site/harness 后）：`site/index.html` 内数字与短指纹；`scripts/g3_material_check.mjs`（`EXPECTED.site`、`RAW_FACTS`、`hero-spec-copy-verbatim`、`three-highlights`）；`scripts/deploy_release.mjs`（`EXPECTED`）；`tests/redteam/t30a-materials.mjs`（`expectBytes/expectSha` + 允许字节数组追加新值，保留历史值）；`tests/redteam/t102-final.mjs`、`t89`/`t90`/`t92`/`t97` 对应断言；`docs/qa/g3-landing-deploy.md`（当前行 + curl 注释 + 追加新章节 §）；`docs/qa/submission-checklist.md`；`docs/qa/cloud-p1-acceptance.md`；新建 `design/t-111-collab-canvas.md`。**不要改历史章节里的旧指纹**。
- 流程：先审计截图 → 独立分支 → 实现 → 测试 → 构建 → 同步指纹/文档 → 显式 `git add`（避免误提交无关 CRLF 文件）→ commit → push → `gh pr create` → `gh pr checks N --watch --interval 10` → `gh pr merge N --squash --delete-branch` → `git checkout main && git pull --ff-only` → `node scripts/deploy_release.mjs --execute`（备份+失败回滚；不改 Caddy/密钥）→ curl 核对 `/`、`/harness`、`/study-agent-harness.html`、`/study-agent.html`、`/cloud` 的 bytes/sha256 及 `/harness` 响应头 `X-Frame-Options: SAMEORIGIN` → 汇报。

## 2. 现状定位（先读代码确认）

- 入口：`src/ui/harness.js` 内 `initT103AgentCollab`（守卫 `window.__studyAgentT103B`）；协作面板 `#collabPanel` 惰性创建，内含 `#collabSummary` / `#collabGraph` / `#collabTimeline`；`renderCollab()` 渲染，`MutationObserver` 观察 `#stream` childList 后重渲染，`openCollab()` 打开，`syncViewport()` 处理尺寸。
- 旧实现：`renderCollab()` 的 `#collabGraph` 为 `.t103b-leader-row`（Leader 节点）+ `.t103b-chain`（5 个 Partner 节点，`display:flex;flex-direction:column`）+ 每节点间 `.t103b-arrow`（`flex-direction:row`，内含旋转 90° 的 `ARROW_SVG` 与 `.t103b-arrow-label` 文字）+ `.t103b-gatebox`（闸门节点）。
- 相关 CSS：`src/ui/harness.css` 中 `/* ===== T-103B Agent 详情 + Leader–Partner 协作面板 ===== */` 之后的 `.t103b-*` 规则（注意该文件已是紧凑单行格式，文件末尾还有 T-108/T-109/T-110 的 `html.embed` 规则）。
- 相关测试：`tests/unit/t103b-agent-collab.test.js`、`tests/unit/t103d-redteam-fixes.test.js`（其中有旧 CSS 字符串断言，如 `.t103b-chain{display:flex...`、`.t103b-arrow{display:flex...`，需要更新为画布契约并保持/提高覆盖）、`scripts/t103b_audit.mjs`（83 项）、`tests/redteam/t103c-agent-collab.mjs`（static/ui 337 项 + gates 12 项）。

## 3. 目标设计规格（必须实现）

### 3.1 画布布局

- 新增 `.t103b-canvas`：`position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:150px;row-gap:46px;align-items:stretch;padding:12px;border:1px solid #E4E4E7;border-radius:10px;background:#FAFAFA;overflow:hidden`（1px 边框 + 10px 圆角，符合设计红线）。
- 把 `.t103b-leader-row`、`.t103b-chain` 改为 `display:contents`，并新增 `.t103b-arrows{display:contents}`（或等效结构），让 7 个节点直接成为 grid 项，形成**蛇形顺序**：
  - 第 1 行：Conductor（Leader）｜Scout
  - 第 2 行：Methodologist ｜ Analyst
  - 第 3 行：Synthesizer ｜ Reviewer
  - 第 4 行：人工闸门（`.t103b-gatebox{grid-column:1/-1;margin-top:0}`，跨两列）
- 窄屏（`data-t103b-size="narrow"`，<768px）单列垂直流程：用唯一选择器 `.t103-collab[data-t103b-size="narrow"] .t103b-canvas{grid-template-columns:minmax(0,1fr);column-gap:0;row-gap:46px;padding:10px 8px}` 与 `.t103-collab[data-t103b-size="narrow"] .t103b-canvas>.t103b-gatebox{grid-column:auto}`（**不要**再用 `@media` 重复 `.t103b-canvas`/`.t103b-gatebox` 选择器，避免 duplicateSelectors 超线）。
- 节点 `.t103b-node` 增加 `position:relative;z-index:1`（保持 `width:100%` 占满格）；可删除已无意义的 `.t103b-leader-row .t103b-node` 旧规则以回收 overridden 计数。
- 标题行：`#collabGraph` 顶部新增 `.t103b-ghead`：`<h4>Leader–Partner 协作画布</h4>` + `.t103b-live` 文本 `● 随运行状态更新`（`display:inline-flex;align-items:center;gap:4px;font-size:12px;color:#3F3F46`）；保留原有 meta 说明（`Leader = 协调编排；Partner = 其余 5 个角色；人工闸门位于审稿与定稿之间，由你拍板。`）。
- 节点状态边框色：`.t103b-canvas .t103b-node[data-status-label="运行中"]{border-color:#18181B}`、`[data-status-label="等待人工"]{border-color:#92400E}`、`[data-status-label="已完成"]{border-color:#0F766E}`。

### 3.2 SVG 连线与箭头

- 在画布内新增 `<svg class="t103b-edges" id="collabEdges" aria-hidden="true" focusable="false"></svg>`（绝对定位铺满画布：`position:absolute;left:0;top:0;width:100%;height:100%;z-index:0;pointer-events:none;overflow:visible`），位于节点下方（节点 `z-index:1`，边标签 `z-index:2`）。
- JS 新增 `scheduleDrawEdges()`（用 `requestAnimationFrame` 去重）与 `drawCollabEdges(m)`：读取 `ROLES.concat(['gate'])` 节点相对 `.t103b-canvas` 的 rect，按真实几何绘制：
  - 5 条交接边：`conductor→scout`、`scout→methodologist`、`methodologist→analyst`、`analyst→synthesizer`、`synthesizer→reviewer`；
  - 1 条 `reviewer→gate` 边；
  - 同行相邻用三次贝塞尔水平曲线（控制点水平偏移），换行/下行用 S 曲线，窄屏单列用垂直直线；
  - 每次重绘先设置 `svg` 的 `viewBox` 为画布宽高、清空并重建 `<defs>` 箭头 marker 与 `<path>`；
  - 4 色 marker：done `#0B5E58`、pending `#A1A1AA`、wait `#92400E`、active `#18181B`（`markerWidth=10 markerHeight=10 refX=9 refY=5 orient=auto`，path 箭头形状如 `M0,0 L10,5 L0,10 z`）；
  - `<path class="t103b-edge" data-state="done|pending|wait|active" marker-end="url(#t103bMk-...)">`；
  - 边状态：源节点已完成时，若目标节点“运行中”则 `active`，否则 `done`；源未完成则 `pending`；`reviewer→gate` 按闸门状态：等待人工 `wait`、已完成 `done`、审查阶段运行中 `active`、否则 `pending`。
- CSS：`.t103b-edge{fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}`；`[data-state="pending"]{stroke:#A1A1AA;stroke-dasharray:3 4}`；`[data-state="done"]{stroke:#0B5E58}`；`[data-state="wait"]{stroke:#92400E;stroke-dasharray:4 4;animation:t103bDash 1.2s linear infinite}`；`[data-state="active"]{stroke:#18181B;stroke-dasharray:4 4;animation:t103bDash .9s linear infinite}`；`@keyframes t103bDash{to{stroke-dashoffset:-16}}`（全局 `prefers-reduced-motion` 已禁用动画，不要另加 `!important`）。

### 3.3 边标签（产物 ID）

- 删除旧 `ARROW_SVG` / 旧内联 SVG 箭头渲染；新增 `arrowBadgeHTML(idx, srcRole, m)` 与 `arrowLayerHTML(m)`，按 `['conductor','scout','methodologist','analyst','synthesizer']` 生成 5 个 `.t103b-arrow[data-edge="idx"]`，结构：
  `<div class="t103b-arrow" data-edge="0" data-state="done|pending"><span class="t103b-arrow-label" title="art-mission-brief-v1">art-mission-brief-v1</span></div>`
- 标签文本与 `title` 均为真实产物 ID：`art-mission-brief-v1`、`art-evidence-set-v1`、`art-protocol-v1`、`art-analysis-v1`、`art-draft-v1`（源节点已完成才显示；未完成 `data-state="pending"`、label 为空）。
- CSS：把旧 `.t103b-arrow{display:flex;...}` 直接改写为绝对定位标签：`position:absolute;z-index:2;display:inline-flex;align-items:center;justify-content:center;width:auto;min-height:0;max-width:128px;padding:1px 5px;border:1px solid #E4E4E7;border-radius:6px;background:#FFFFFF;color:#3F3F46;transform:translate(-50%,-50%);pointer-events:auto`；`.t103b-arrow[data-state="pending"]{display:none}`；旧 `.t103b-arrow svg{...}` 及窄屏 `.t103-collab[data-t103b-size="narrow"] .t103b-arrow{...}` / `.t103b-arrow svg` 规则删除（避免与画布标签冲突）。
- `.t103b-arrow-label` 改写为：`display:block;max-width:100%;font-family:var(--mono,monospace);font-size:12px;line-height:1.25;color:#3F3F46;white-space:normal;overflow-wrap:anywhere;text-align:center`（长 ID 两行换行，不省略、不溢出，`scrollWidth <= clientWidth+1`）。
- `drawCollabEdges(m)` 同时把每个 badge 绝对定位到对应连线中点（水平边在行间/连线中点；换行边在行间中点；窄屏在行间中心），坐标相对 `.t103b-canvas`；注意 `.t103b-arrow` 在 DOM 中位于 `.t103b-arrows`（`display:contents`）内，使用 `style.left/top` 定位。

### 3.4 实时性与触发点

- `renderCollab()` 末尾调用 `scheduleDrawEdges()`；
- `openCollab()` 中在 `wrap.hidden=false`（unhide）之后调用 `scheduleDrawEdges()`（若先 render 再 unhide，必须 unhide 后补一次）；
- `syncViewport()` 中 `else if (state.panel === 'collab') { updateCollabSize(); scheduleDrawEdges(); }`；
- 保持原有 `MutationObserver` 重渲染逻辑（运行中流更新自动重绘连线/标签/状态色）；
- 若面板隐藏时测量会得到 0 尺寸，需在打开后下一帧重绘；所有重绘必须幂等、不产生重复 SVG/重复 badge。

## 4. 必须保持的 T-103B/T-103C 契约（不得破坏）

- `#collabPanel [data-collab-node]` 共 7 个，DOM 顺序严格为 `conductor, scout, methodologist, analyst, synthesizer, reviewer, gate`；每个带 `data-status-label`；节点内保留任务/产出文本。
- 6 个 Agent 节点内 `[data-t103b-node-detail="<role>"]` 按钮文本「查看详情」；gate 在 idle 无按钮，等待态有 `[data-t103b-goto-gate]`「去处理（N）」等；节点按钮高度 ≤40；节点 `scrollWidth <= clientWidth+1`；宽度阈值 desktop ≥100、mid ≥110、narrow ≥240；对话框 wide(≥1200) ≤920 宽居中/高 ≤780、mid(768–1199) ≤720、narrow(<768) 全屏；文档无横向溢出。
- `.t103b-chain [data-collab-node]` 顺序 = `scout, methodologist, analyst, synthesizer, reviewer`（`.t103b-chain` 现在 `display:contents` 但 DOM 结构保留）。
- `.t103b-arrow` 共 5 个，各含 `.t103b-arrow-label`，text 与 title 相同且为真实产物 ID（见 3.3）；未完成 label 为空；`sw <= cw+1`；不得省略（t103c 允许换行）。
- 必须保留文本：「Leader–Partner」「由本次运行记录映射 · 不是实时对话」「人工闸门」「不是第 7 个 Agent，也不是第 8 阶段」「人工覆盖，不算系统通过」；禁止词：`正在思考`/`正在输入`/`预计剩余`/`模拟进度`/`假消息`/`localStorage`/`sessionStorage`/`indexedDB`/`http(s)://` 外链；禁止时间戳/百分比/聊天气泡；idle 不得出现 `art-*`/`fnd-*`/`clm-*`；等待态 conductor 节点文本匹配 `/等待人工闸门 · 等待你处理 \d+ 项阻断/`。
- 样式扫描：无 gradient/backdrop/999px/内部 box-shadow/radiusOver/smallFont(<12px)/heavyFont(≥700)/emoji；对比度达标；≤1024 按钮高 ≥40；`prefers-reduced-motion` 全局禁用动画。

## 5. 测试与验证要求

- 更新 `tests/unit/t103d-redteam-fixes.test.js` 中旧 CSS 断言（原断言 `.t103b-chain{display:flex...}`、`.t103b-arrow{display:flex...}`、`.t103b-node{flex:none;width:100%` 已过时），改为断言 T-111 画布契约（`.t103b-chain{display:contents}`、`.t103b-canvas{...grid...}`、窄屏单列、`.t103b-arrow{position:absolute;z-index:2;`、`max-width:128px`、`.t103b-arrow-label` 换行、`.t103b-node{position:relative;z-index:1;flex:none;width:100%`），保持/提高覆盖。
- 新增/加强测试（unit 与 Chrome 均可）：
  - 静态：`harness.js` 含 `drawCollabEdges` / `scheduleDrawEdges` / `collabEdges` / `t103b-canvas`；无旧 `ARROW_SVG`；CSS 含 canvas/edge 4 状态/keyframes；不新增 `!important`。
  - 真实 Chrome（可放 `tests/redteam/` 或扩展 `t103c`）：等待人工态下 `#collabEdges` 存在且 `path.t103b-edge` 数量 = 6（5 交接 + 1 gate）、5 个 badge 可见且 `sw<=cw+1`、状态色/边框色正确、节点 7 个顺序正确、无横向溢出、resize 后重绘、idle 态 badge 隐藏且 path 全 pending、320 窄屏单列垂直连线。
- 全门禁必须全绿（见第 1 节列表）；截图：1440×900 idle/wait、1024×768 wait、768×1024 wait、320×640 wait，保存到 `d:/AIC智能体互联/输出/harness-preview/t111-*.png`。
- 文档：新建 `design/t-111-collab-canvas.md`（背景、方案、契约、验证、指纹）；更新 `docs/qa/g3-landing-deploy.md`（当前行 + curl 注释 + 追加 §45）、`docs/qa/submission-checklist.md`、`docs/qa/cloud-p1-acceptance.md`（追加 T-111 行）；同步所有指纹/断言（见第 1 节清单），历史章节旧指纹不改。

## 6. 交付与汇报

完成后按固定格式汇报：
1) 本轮问题与方案；2) 改动文件与关键实现；3) 截图路径；4) 全部门禁计数（含 t103c static/ui/gates、t103b_audit、Node、selftest、cloud smoke、g3、t30a、t30b、t108-embed、t102、perf_budget/卫生计数、check/privacy）；5) 新指纹（落地页/Harness gzip9 与余量/云端/legacy）；6) 线上 curl 结果与 PR 链接；7) 遗留风险。

注意：gzip 余量极紧（≤223,397），如果新增 CSS/JS 导致超出，优先合并/精简规则或安全压缩（字符串安全、确定性、不改语义、不放宽任何上限）；如果确实做不到，先在汇报里明确说明并给出最小合规方案，不要悄悄放宽预算或删除断言。
