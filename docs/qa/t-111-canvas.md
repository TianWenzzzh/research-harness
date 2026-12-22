# T-111 协作画布 · 独立红队验收准备与基线报告

> 角色：红队与质量（独立于工程；不读工程解释、不 cherry-pick 或参考本地 `feat/t111-collab-canvas` 分支）
> 任务性质：独立编写画布验收脚本、在实现前基线实测记录 `not-implemented`、输出基线截图与门禁证据；**不是 T-111 验收通过证明**。
> 允许写入范围：仅 `tests/redteam/t111-canvas.mjs` 与 `docs/qa/t-111-canvas.md`（均在红队所有权目录 `tests/redteam/`、`docs/qa/` 内）。未修改任何产品代码、`src/`、`web/`、`site/`、`release/`、`scripts/`、`design/` 或其他测试文件；未部署、未发帖、未提交比赛、未直推 `main`。

## 0. 一句话结论

- 基线核对：`git fetch origin --prune` 后实际 `origin/main` = `db33c922d457c5770427b9d3a87e05688167f2d5`（`db33c92`，PR #200，T-110），与任务书所写 `main@db33c92` **完全一致（差异 0）**。
- 实现判定：`implementationStatus = "not-implemented"`，`ok = false`，脚本退出码 `1`。当前 main 仍是 `.t103b-leader-row` + `.t103b-chain` 纵向卡片列表 + `.t103b-arrow` 内联旋转 `↓` SVG，无 `.t103b-canvas`、无 `#collabEdges`、无 `drawCollabEdges`/`scheduleDrawEdges`。**未把任何 `not-implemented` 记为通过。**
- 红队脚本 `static,ui` 基线实测：**615 项 = 312 pass / 68 fail / 235 not-implemented / 0 not-run**；其中 `blocker(P0)` **53/53 全过、0 fail**；连续两次完整运行计数逐字一致。
- 新抓到 2 个基线既有真实缺陷（不是“画布未写”造成的空白断言，T-110 当前 main 已存在、可干净复现）：
  - `T111-10`（major）：运行中打开协作面板并持续打开到「等待人工」，节点全部停在「待命 / 尚未轮到」、闸门显示「未到达」，不随终态自动重绘（4/4 视口复现，有配对截图与面板外真值铁证）。
  - `T111-11`（major）：768×1024 与 320×640 点击面板「去处理（N）」后，面板关闭但键盘焦点永久掉到 `document.body`（干净页面独立复现，持续 1200ms 未恢复；1440/1024 正常）。
- 外部基线门禁与任务书口径存在 3 处实测差异（如实记录、不粉饰）：
  - `t108-embed.mjs` 任务书写 `15/15`，本环境实测 **`14/15`（exit 1）**，**隔离单跑同样 `14/15`**（`embed-320-gate-priority`，`streamH=314<340`、`gateVisibleH=306<320`）。
  - `t102-final.mjs --sections visual,release,perf` 任务书写「113 checks 0 failed」，实测 **阻断判定全过**（exit 0、`failedBlockingCount=0`、`visual 96/96`），但 `checksTotal=113` 中有 **2 个非阻断 `ok:false`**（1 个 `info` + 1 个 `P2`），`ok:true` 实为 111。
  - `t90-crosslink.mjs` 实测 `checks=100, passed=98, info=2, failed=0`（2 项 `info` 不计 pass）；`t30a` 实测 21 项 20 pass（1 个已知非阻断 P2 `site-link-count-zero`）。

## 1. 基线、环境与范围核验

### 1.1 Git 基线核对

- 执行：`git fetch origin --prune`。
- `git rev-parse origin/main`、`main`、`HEAD` 均为 `db33c922d457c5770427b9d3a87e05688167f2d5`；`git log -1` 主题为 `feat(harness,site): T-110 自主导览循环（自动运行→闸门→工作台四标签轮播→重演，点击即接管）+ Qoder 式「如何工作」bento + 构建期 CSS 压缩 (#200)`。
- 与任务书 `db33c92` 差异：**无（0）**。本地参考分支：`git branch -a` 未见 `feat/t111-collab-canvas`，且本验收未查找、未读取、未依赖任何工程实现分支。
- 分支与提交：本地分支 `test/t111-canvas-acceptance`（基于 `origin/main@db33c92` 新建），不直推 `main`。仓库当前为 **浅克隆**（`git rev-parse --is-shallow-repository` = `true`，深度 1，`.git/shallow` 仅 `db33c92`），因此禁区/锁定文件未改动证明采用**固定 SHA-256 与目录树哈希常量**（写入脚本 `LOCKED_FILES` / `LOCKED_TREES`），不依赖 `git diff db33c92` 的祖先历史。
- 无 GitHub 凭据：`gh auth status` 返回 `You are not logged into any GitHub hosts`，无 credential helper → **未 push、未建 PR、未合 PR**；按派活要求导出 `patch` + `bundle` + `sha256sums.txt` 到共享目录（见 §8）。

### 1.2 运行环境

- OS：Linux x64（沙箱）；Node：`v22.23.4`；Chrome：真实 Google Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`，`--headless=new`，每轮独立临时 `user-data-dir`，CDP 驱动，跑完清理）。
- 被测产物：`release/study-agent-harness.html`（`file://` 打开，不带 `?embed=1`，避免 T-108 自动导览循环自动开跑污染 `idle` 基线；T-108 自动导览只在 `location.search` 含 `embed=1` 时启动，见 `src/ui/harness.js:5144`）。
- 截图与报告落盘：全部写到沙箱外/共享目录（`--out /tmp/...`、`--shots-dir /trae/shared/...`），仓库 `private/` 内由既有审计脚本生成的临时产物已移至 `/tmp` 归档，仓库工作树最终只保留两个红队交付文件（及派活前已存在的未跟踪 `.attachments/`，未触碰）。

### 1.3 基线指纹与预算/卫生实测（`scripts/perf_budget.mjs`）

| 项 | 字节 | gzip9 | SHA-256（完整/前缀） | 备注 |
|---|---:|---:|---|---|
| `release/study-agent-harness.html` | 926,056 | 222,007 | `f864abc69faf18c56b5eac29c7e54a2bf31e7b64e21fe6a861198c57edc4427c` | 构建 `deterministic:true`、`matchesRelease:true`；硬上限 962,086 / 224,933 |
| `release/study-agent.html`（legacy） | 699,675 | 162,244 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | 逐字节未变；硬上限 699,675 |
| `release/study-agent-cloud.html`（云端） | 294,813 | 76,471 | `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09` | 本轮不应改；硬上限 348,170 / 79,449 |
| `site/index.html`（落地页） | 32,620 | 9,863 | `e1d08d5b4069940f4f1b9100521cbf79f5fadcf8409dea01531f8b6dbbc1e3ab` | 0 `<script>`、CSP `default-src 'none'` / `script-src 'none'`、无 `url(`；硬上限 43,600 / 12,200 |

- Harness gzip9 有效硬线：`224,933` 与「余量 ≥1.5KB（1536 B）」共同约束 → **gzip9 ≤ 223,397 B**。基线余量 `224,933 - 222,007 = 2,926 B`（本轮净可用增长 `2,926 - 1,536 = 1,390 B ≈ 1.36 KiB`，任务书写“约 1.39KB”一致）。
- `src/ui/harness.css` 卫生实测：`rules=1077`、`duplicateSelectors=479`（t100/T-111 上限 `≤479`，**零余量**）、`overriddenDeclarations=287`（上限 `<297`，余量 9）、`important=19`（上限 `≤19`，**零余量**）、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`。
- `web/styles.css` 卫生实测：`445 / 220 / 17`，文件本身锁定 SHA-256 `81ee79b289ce7d534a87068d3ba29be034d6c964b00cac958e9b3c4ee0bd1166`（任务书明确 `web/*` 不得改动）。
- **口径陷阱提醒**：`scripts/perf_budget.mjs:24` 自带的 `LIMITS.hygiene` 写的是 `515 / 350 / 40`（比 `t100` 与任务书宽松 36/53/21）。只看 `perf_budget.ok=true` 会放过超出 479/297/19 的回退。本红队脚本**独立复算**同一卫生算法，并按严格的 `dup≤479`、`overridden<297`、`important≤19` 判定，同时静态守卫 `perf_budget.mjs` 与 `t100`/`t101` 源码阈值不得被上调/削弱。

## 2. 交付物与运行方式

- 验收脚本：`tests/redteam/t111-canvas.mjs`
  - 本次基线实测所用字节 SHA-256：`041f014b1936940605b557da15ae7d7514904ea4fa70d38dbd152f57a80176af`（提交时若未改动则与该值一致；patch 内含完整 diff 可校验）。
  - 纯 Node ESM，零 npm 依赖；仅用 `node:*` 内建模块与 Node 22 全局 `WebSocket` 驱动 CDP。
  - 辅助函数自测：CSS 规则解析器（含 `@media` / `@keyframes` 与注释剥离）、JS 函数体花括号匹配器（跳过字符串/注释内 `{}`）、6 边↔6 期望源目标对 **720 排列最优配对**（打乱 DOM path 顺序也能配对回正确源/目标）、ground-truth 边状态公式（idle/阶段 2 运行/阶段 6 运行/`等你拍板` 原文/`等待人工` 改写后/可定稿）均已用合成夹具在 `/tmp` 单测通过。
- QA 文档：`docs/qa/t-111-canvas.md`（本文件）。
- 脚本参数：
  - `--out <dir>`：报告 JSON（`t111-canvas-report.json`）与门禁段日志/报告输出目录，默认 `private/t111-canvas`（gitignored）。
  - `--shots-dir <dir>`：截图输出目录，默认 `<out>/shots`。
  - `--sections all|static,ui,gates`：选择执行段（默认 `all` = 三段全跑）。`static` 为纯 Node 静态/CSS/预算/锁定检查（<1s）；`ui` 为真实 Chrome 四视口全流程；`gates` 串行跑任务书 §1 外部门禁。
  - `--viewports 1440,...`：**仅用于调试子集冒烟**（基线脚本调试时用过一次 1440 冒烟，正式基线与正式复跑均未用此参数，跑满 4 视口）；正式验收不要传。
  - `--strict`：P2/minor 失败也令退出码为 1。正式复跑必须加 `--strict`。
  - `--no-t103c-gates`：跳过 `gates` 末尾嵌套的 `t103c --sections gates` 12 项（该段自身又会串行重跑 12 个套件，约 13 分钟）。正式全量复跑不要加此参数。
- 退出码与四态口径（诚实、不伪造通过）：
  - `pass`（`ok:true`）：断言在真实环境成立。
  - `fail`（`ok:false`）：断言在已存在的 DOM/源码/外部命令上实测不成立。
  - `not-implemented`（`ok:null`）：目标载体（`.t103b-canvas` 或 `#collabEdges`）尚不存在，几何/动画/中点等子断言**无法评估**；绝不等同通过。
  - `not-run`（`ok:null`）：未捕获到可选窗口或未执行段；本次基线 `notRun = 0`。
  - 默认只要存在 P0/P1 `fail` 或任意 `not-implemented`，`ok:false` 且 `exitCode = 1`；`--strict` 时 P2 `fail` 也退出 1。

## 3. 基线 `t111-canvas.mjs --sections static,ui` 实测结果

### 3.1 执行命令与总结果

```bash
CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t111-canvas.mjs \
  --sections static,ui \
  --out /tmp/t111-canvas-baseline \
  --shots-dir /trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-111/screenshots/baseline
# 真实退出码：1（报告 ok:false, exitCode:1, implementationStatus:"not-implemented"）
# ui-section-fatal-error：0；required screenshots dimOk 失败：0
```

- 总计：**615 = 312 pass + 68 fail + 235 not-implemented + 0 not-run**。连续两次完整 4 视口运行（第二次仅把 canonical `wait` 截图移到重开后拍摄并细分 finding 归属，检查条件与总数未变）计数完全相同。
- 按严重级别（红队口径 `blocker/major/minor` 与仓库 `P0/P1/P2` 对应）：

| 级别 | 对应 | 总数 | pass | fail | not-implemented | not-run |
|---|---|---:|---:|---:|---:|---:|
| blocker | P0 | 53 | 53 | 0 | 0 | 0 |
| major | P1 | 545 | 259 | 67 | 219 | 0 |
| minor | P2 | 17 | 0 | 1 | 16 | 0 |
| **合计** | | **615** | **312** | **68** | **235** | **0** |

- 按检查域（报告 `area` 字段）精确分解：

| area | 总数 | pass | fail | not-implemented | 含义与基线情况 |
|---|---:|---:|---:|---:|---|
| `static` | 20 | 10 | 10 | 0 | 禁区/legacy/预算未上调/CSS 卫生/当前 gzip/指纹同步/no storage·http 全过；T-111 静态符号与 CSS 规则 10 项缺失 fail |
| `layout` | 96 | 12 | 24 | 60 | 7 节点严格顺序在全部快照通过；`.t103b-canvas` 根、蛇形/单列/跨列、`display:contents`、节点宽等未实现 |
| `edges` | 113 | 0 | 12 | 101 | `#collabEdges` 12 个存在性断言 fail；其余 101 项因 SVG 不存在记 NI，**0 伪造 pass** |
| `badges` | 72 | 44 | 16 | 12 | 5 个数量、wait 5 个真实 ID 与 text===title 等基线已有项 pass；idle pending 不隐藏、残留内联 SVG、无 `data-edge`/绝对定位等 16 fail；中点定位 12 NI |
| `realtime` | 44 | 8 | 4 | 32 | 真实运行采样、面板保持打开等 8 项 pass；4 视口 `T111-10` 实时陈旧面板 4 fail；边/resize/幂等 32 NI |
| `data` | 73 | 73 | 0 | 0 | 全部数据红线与真实计数通过（含 blocker 未清无可用导出入口、0 storage 写入、0 外链/0 控制台错误、idle 无 `art-*`/`fnd-*`/`clm-*`） |
| `visual` | 36 | 24 | 0 | 12 | 对比度、无 gradient/backdrop/shadow/radius>10/小字/重字重/emoji 等 24 项 pass；画布节点 4 状态边框计算值 12 NI |
| `a11y` | 64 | 50 | 0 | 14 | 焦点陷阱、`:focus-visible` 环、Esc/关闭回焦、触控 ≥40、对话框 wide/mid/narrow 尺寸等 50 项 pass；画布内溢出项 14 NI |
| `regression` | 32 | 32 | 0 | 0 | 渐进披露惰性入口、Agent 详情往返、工作台四页签、只读回放一致、导出弹层三件套、Esc 关弹层、渐进折叠展开全过 |
| `contract` | 64 | 58 | 2 | 4 | T-103B/C 保留契约大部分通过；2 fail 为 768/320 `去处理` 后焦点落 BODY（`T111-11`）；4 NI 为 `reviewer→gate` 实时自动更新边 |
| `ui` | 1 | 1 | 0 | 0 | 4 视口 × idle/wait 共 8 张必需截图全部生成且 PNG 尺寸精确 |

- **68 项 fail 全量对账（无一项不明来源）**：
  - 10 项静态 T-111 符号/CSS 契约 fail；
  - 36 项 DOM 根缺失 fail：4 视口 × 3 状态（`idle` / `wait` / `done-ready`）× 3 检查（`ghead-title-and-live`、`canvas-root-present`、`edges-svg-present-unique`）= 36；
  - 16 项 badge 结构/可见性 fail：idle `badge-visibility-by-state` 4 + idle/wait/done-ready 三态 `badge-structure-no-inline-svg` 各 4 = 16；
  - 4 项实时陈旧状态 fail：`rt-auto-update-wait-nodes-and-conductor-no-reopen`（4 视口，`T111-10`）；
  - 2 项焦点返回 fail：`768x1024-gate-goto-button-jump-and-focus`、`320x640-gate-goto-button-jump-and-focus`（`T111-11`）。
  - 合计 `10 + 36 + 16 + 4 + 2 = 68`，与报告完全一致。
- **312 项 pass 的正确解读**：这些是当前 T-110 已经满足的保留契约/红线（详见上表），证明我们的脚本**没有**为了制造“全红”而错误地否定既有功能，也证明基线数据红线/legacy/预算/渐进披露/导出回放本身是健康的；它们**不能**被引用为 T-111 画布已实现或验收通过。
- **235 项 `not-implemented` 精确对账（按 finding 归属）**：`T111-01` 48（网格/蛇形/单列/跨列/display:contents）+ `T111-02` 88（SVG 属性/6 边/marker/状态色/边 CSS 关联 NI）+ `T111-03` 15（动画与 reduced-motion）+ `T111-04` 12（badge 中点定位）+ `T111-05` 32（resize/隐藏重开/幂等实时检查）+ `T111-06` 12（画布节点状态边框计算色）+ `T111-07` 24（画布内宽度/溢出/局部响应断言）+ `T111-10` 4（不重开时 `reviewer→gate` 自动更新边）= **235**。精确检查 ID 数组见报告 JSON 各 `finding` 的 `notImplementedChecks` 及 `checks[].state`。

### 3.2 红队 findings 状态汇总（基线）

> 状态口径：`open` = 有关联 `fail`；`not-implemented` = 无 `fail` 但有 `not-implemented`（可能同时包含已通过的保留项）；`closed` = 关联检查全部执行且 pass。基线 `findingsOpen` = `{blocker:0, major:7, minor:0}`。

| ID | 级别 | 基线状态 | fail / NI / pass 概况 | 标题摘要 |
|---|---|---|---|---|
| T111-01 | major | open | fail 29 / NI 48 | `.t103b-canvas`、两列蛇形、768/320 单列、闸门跨两列、`ghead/live` 未实现 |
| T111-02 | major | open | fail 13 / NI 88 | `#collabEdges`、6 条 `path.t103b-edge`、4 marker/状态色与静态边 CSS 未实现 |
| T111-03 | major | not-implemented | fail 0 / NI 15 | wait/active 虚线动画与 reduced-motion 下禁用动画（目标边不存在，待实现后实测） |
| T111-04 | major | open | fail 18 / NI 12 | idle pending badge 未隐藏、残留旧 `ARROW_SVG` 内联 svg、缺 `data-edge`、静态定位非绝对定位与画布中点 |
| T111-05 | major | open | fail 1 / NI 32 | `renderCollab`/`openCollab`/`syncViewport` 无 `scheduleDrawEdges` 钩子与 RAF 去重；resize/隐藏重开幂等待实现 |
| T111-06 | major | open | fail 1 / NI 12 | 静态 3 状态节点边框色规则缺失（`borderRules` 全 null）；画布作用域计算边框色 12 NI；对比度/v3 样式/触控已测项全过 |
| T111-07 | major | not-implemented | fail 0 / NI 24 | 画布内无横向溢出与节点宽度阈值（宽度 desktop≥100/mid≥110/768·320≥240）待画布存在后实测；对话框档位/焦点/抽屉保留项通过 |
| T111-08 | blocker | closed（仅就 `static,ui`） | fail 0 / NI 0（相关项全 pass） | 数据红线：无假消息/时间戳/百分比/气泡、idle 无 ID、0 storage/外链、真实计数一致 |
| T111-09 | blocker | closed（仅就 `static,ui`） | fail 0 / NI 0（相关 105 项 pass） | legacy 与共享禁区哈希、预算/严格 CSS 卫生、渐进披露/详情/四页签/导出回放保留回归；**外部门禁另见 §5（含 `t108` 基线 14/15）** |
| T111-10 | major | open | fail 4 / NI 4 | **基线既有缺陷**：运行中开面板持续打开到等待人工时节点/闸门状态陈旧不重绘 |
| T111-11 | major | open | fail 2 / NI 0 | **基线既有缺陷**：768/320 从面板点「去处理」后焦点丢到 BODY（1440/1024 通过） |

## 4. 详细发现（含行号、复现、期望 vs 实际、建议失败测试）

### 4.1 基线既有真实缺陷（T-110 `db33c92` 已存在；T-111 必须一并修复并回归）

#### T111-10（major / P1）运行中保持协作面板打开到「等待人工」，节点与闸门状态陈旧为「待命 / 尚未轮到 / 未到达」

- 文件与行号：
  - `src/ui/app.js:684`（`statusChipInfo` 在 `view.uiPhase === 'waiting_human'` 时产出 ``等你拍板 · ${pending} 项``）、`src/ui/app.js:708-712`（`renderTopbar` 用 `chipEl.innerHTML` 写入 `#statusChip`）。
  - `src/ui/harness.js:4199-4208`（`roleStatus`：`/等待人工/.test(raw)` 分支不命中「等你拍板」，后续 `if (anyActive ...)` 也不命中时落入 `return '待命'`）、`src/ui/harness.js:4222-4225`（`roleTask` 对 `待命` 输出「尚未轮到：将在 阶段 01…开始」）。
  - `src/ui/harness.js:4383-4388`（`gateStateOf` 同样只认 `/等待人工/` → 返回 `'未到达'`）。
  - `src/ui/harness.js:4373-4381`（`arrowHTML` 的 done 判定用 `stageByNum(...).done`，与 `roleStatus` 不同源 → 出现「badge 产物 ID 已显示、`产物 6/7`，但节点写「待命」」的自相矛盾画面）。
  - `src/ui/harness.js:5128-5132`（实际 `MutationObserver` 只观察 `#streamInner` 的 `{ childList: true }`——注意任务书 §2 写的是 `#stream`，代码实际是 `#streamInner`；不观察 `#statusChip` 的 childList/characterData，也不观察 `#stages`/`#agentList` 的 class/data-status 属性变化）。
  - `src/ui/harness.js:3441-3442`（T-95 规则把 `等你拍板 · N 项` 异步映射为 `等待人工 · N 项待处理`）。最终 `#statusChip` 变成「等待人工」的那次 DOM 变更发生在 `#statusChip` 上，不触发 `#streamInner` childList 观察器，陈旧面板就此定格。
- 复现输入 / 步骤：
  1. 干净打开 `release/study-agent-harness.html`（1440×900 / 1024×768 / 768×1024 / 320×640 均复现）；
  2. 先点「运行内置演示」，立即点侧栏「协作」打开面板（`#collabPanel` 可见），**之后不关闭、不重开、不缩放窗口**，一直等到 `#statusChip` 为「等待人工 · 3 项待处理」并稳定 480ms；
  3. 读取 `#statusChip`、`#stages .stage[data-stage="6"]` class 与 `#collabPanel [data-collab-node]` 的 `data-status-label`。
- 实测期望 vs 实际（4/4 视口一致）：
  - 期望：conductor=`等待人工`、scout/methodologist/analyst/synthesizer=`已完成`、reviewer/gate=`等待人工`；conductor 文本匹配 `/等待人工闸门 · 等待你处理 \d+ 项阻断/`（N=真实 openBlockers=3）；摘要 `待处理阻断 3`。
  - 实际：同一快照时刻面板外真值 `statusChipAtSnap = "等待人工 · 3 项待处理"`、`stage6 = {cls:"stage waiting", waiting:true}`、`openBlockers = 3`，但面板内 `renderedNodeStatuses` 为 conductor/scout/methodologist/analyst/synthesizer/reviewer **全部 `"待命"`**、gate **`"未到达"`**；conductor 任务文本为「尚未轮到：将在 阶段 01 界定问题 开始…」。
  - 关闭面板（Esc）再打开同一时刻状态：立即恢复为全部正确状态（`wait-node-statuses` 4/4 pass）——证明这是**重绘未在终态触发/读取了改写前文案**，不是运行时数据本身错误。
- 截图铁证（同一页面、同一闸门状态、仅差“是否重开过”）：
  - `screenshots/baseline/t111-1440-wait-live.png`（不重开，全部节点 `待命`）vs `screenshots/baseline/t111-1440-wait.png`（关闭重开，Conductor/Reviewer `等待人工`、Scout 等 `已完成`）；两张里背景 `#statusChip` 都是 `等待人工 · 3 项待处理`。
- 对 T-111 的直接影响：若按任务书 §3.4 只沿用现有 MutationObserver 并在 `renderCollab` 里以 `m = readModel()` 驱动 `drawCollabEdges(m)`，`renderCollab` 不触发时连 `drawCollabEdges` 也不会调用；即便只在 RAF 里调 `drawCollabEdges`，只要内部读取的还是这套 `roleStatus`/`gateStateOf` 语义（不识别 `等你拍板`），`reviewer→gate` 就会算成 `pending` 而不是 `wait`，gate 节点仍显示 `未到达`。
- 建议补的失败测试（已内置本脚本）：
  - `<vp>-rt-auto-update-wait-nodes-and-conductor-no-reopen`（4 视口，断言期望从面板外 `#stages`/`#statusChip`/`openBlockers` 独立推导，不用面板自己的 label 循环自证）；
  - `<vp>-rt-auto-update-to-wait-edges-no-reopen`（不重开面板，`reviewer→gate` 必须自动为 `wait`、5 交接为 `done`）；
  - 静态期望校验：边 `data-state` 与 gate 状态的推导不得依赖未经 `等你拍板` 归一化的 `#statusChip` 文本，或必须在 T-95 归一化之后再触发一次幂等绘制。
- 修复方向建议（供工程参考，红队不改产品代码）：让 `roleStatus`/`gateStateOf` 识别 `等你拍板`（或改读阶段 `.waiting` 等稳定类名/状态），并让重绘监听覆盖 `#statusChip` childList 与 `#stages`、`#agentList` 的 class/属性变化（或在 T-95 批次后的下一帧调度幂等重绘）。

#### T111-11（major / P1）768/320 从协作面板点「去处理（N）」后键盘焦点永久掉到 `BODY`

- 文件与行号：
  - `src/ui/harness.js:4952-4963`（`runGate`：`g.click()` 后只在 `setTimeout(..., 260)` 做一次 `if (ae === document.body)` 兜底聚焦）、`src/ui/harness.js:5080-5085`（点击 `[data-t103b-goto-gate]` 先 `closeAny()` 再 `runGate()`）。
  - `src/ui/app.js:3567-3569`（`data-goto-gate` → `locateGate(null)`）、`src/ui/app.js:3113-3137`（`locateGate`：`renderAll()` 后 `head.focus()` 聚焦 `.finding-head`）、`src/ui/app.js:1471-1472`（`renderStream` 通过 `inner.innerHTML = buildStreamHTML()` 整块替换流 DOM，后续重绘会使已被聚焦的旧节点脱离文档，焦点回落 `body`）。
- 复现输入 / 步骤（干净页面最小路径，无需任何前置缓存或缩放）：
  1. 视口设为 `768×1024` 或 `320×640`，打开离线 release；
  2. 侧栏抽屉打开「协作」再关闭 → 运行内置演示到「等待人工」→ 再打开「协作」；
  3. 点击 `#collabPanel [data-t103b-goto-gate]`（「去处理（3）」），在 50/150/250/400/550/800/1200ms 采样 `document.activeElement`。
- 实测期望 vs 实际：
  - 期望：面板关闭（这点满足：`collabHidden: true`），且焦点稳定进入 `#gateCard` 内可见可聚焦控件（首个「接受修改」按钮或带 tabindex 的闸门标题），键盘用户可从该位置继续操作。
  - 实际（独立干净页面探针 7 个时间点采样）：768×1024 与 320×640 七个采样点全部 `{"tag":"BODY","inGate":false,"action":null}`，直到 1200ms 焦点仍在 `BODY`。在 4 视口全流程脚本中同样 768/320 fail、1440/1024 pass。
  - 备注：`t103c` 既有 `waiting-collab-gate-jump-*` 在基线通过（`t103c` 流程在点击前已多次打开/缓存工作台与详情），说明既有测试的路径组合没有触发这条干净路径下的焦点竞争——红队建议不要因 `t103c` 绿就忽略本项。
- 建议补的失败测试：`<vp>-gate-goto-button-jump-and-focus`（4 视口均断言 `activeInGate && activeAction`，已实现于本脚本）；修复方向应保证在流 DOM 重建完成后对可见、可聚焦目标幂等聚焦并在下一帧确认（例如聚焦 `#gateCard` 内首个可见 `[data-gate-action]` 或 `tabindex="-1"` 的标题，并处理抽屉/inert 时序）。

### 4.2 T-111 画布未实现对应的预期基线失败（实现后应全部转 pass）

1. **布局与顺序（`T111-01`）**
   - 基线通过：`#collabPanel [data-collab-node]` 严格 `conductor,scout,methodologist,analyst,synthesizer,reviewer,gate`（全部快照 pass），`.t103b-chain [data-collab-node]` 5 个顺序保持 pass，6 个 `查看详情` 按钮存在 pass。
   - 基线 fail：`.t103b-canvas` 不存在（4 视口 × 3 状态根检查 fail）；`ghead` / `h4 Leader–Partner 协作画布` / `.t103b-live` `● 随运行状态更新` 不存在；静态 `.t103b-canvas` 网格规则、`.t103b-leader-row`/`.t103b-chain`/`.t103b-arrows` `display:contents`、窄屏单列唯一选择器与 `grid-column` 跨列规则缺失。
   - 基线 NI（60 layout NI 中的相关部分）：两列蛇形坐标（r1 conductor|scout、r2 methodologist|analyst、r3 synthesizer|reviewer）、闸门跨两列且 `grid-column:1/-1`、768/320 单列、computed `gridTemplateColumns` track 数、`columnGap`/`rowGap` 等。
2. **SVG 连线、marker、状态与动画（`T111-02`、`T111-03`）**
   - 基线 fail：`#collabEdges` 不存在（12 项存在性检查 fail）；静态 `.t103b-edge` 基础规则、4 状态 stroke/dasharray/animation 规则、`@keyframes t103bDash` 全部缺失（`static-css-edge-4-states-and-keyframes` fail）。
   - 基线 NI：6 条 path 数、viewBox、SVG 定位/z-index/pointer-events/aria-hidden/focusable、marker `10×10 / refX 9 / refY 5 / orient=auto` 与 4 色、marker URL 引用 `t103bMk-` 与文档内 marker id 唯一、720 配对源/目标端点距离（`dStart ≤18px`、`dEnd ≤30px`）、面板外真值推导的 `data-state` 公式、stroke/dash 样式、普通媒体动画与 `getAnimations()` 运行态、reduced-motion 下无动画、正常媒体 `stroke-dashoffset` 在 200ms 内实际推进（验证非假静态虚线）。
   - `data-state` 真值规则（脚本统一实现，读取面板外 DOM）：
     - 5 交接边（srcStage 分别为 1..5，目标阶段为 `srcStage+1`）：源阶段 `.done` 不成立 → `pending`；成立则目标阶段 `.active` 或目标角色 `#agentList .agent-row` `data-status="running"` → `active`，否则 `done`。
     - `reviewer→gate`：闸门已完成（阶段 6 `.done` 或 `#finalizeCard` 存在或终态文案）→ `done`；否则闸门等待（阶段 6 `.waiting` 或 `#statusChip` 含 `等待人工|等你拍板` 且无运行态）→ `wait`；否则审查阶段运行中（阶段 6 `.active` 或 reviewer `data-status="running"`）→ `active`；否则 `pending`。
3. **5 个产物 ID 边标签（`T111-04`）**
   - 基线碰巧通过（T-103B 已有逻辑）的部分：`.t103b-arrow` 数量为 5；等待态 5 个 label 为 `art-mission-brief-v1`、`art-evidence-set-v1`、`art-protocol-v1`、`art-analysis-v1`、`art-draft-v1` 且 text===title、无省略；label 标签样式换行。
   - 基线实测 fail（当前真实违反 T-111）：
     - idle 态 5 个 pending `.t103b-arrow` computed `display` 均为 `"flex"`（应为 `none` 隐藏），4/4 视口 fail；
     - 每个 `.t103b-arrow` 仍含 1 个内联 `svg`（`svgCount:1`、`childElementCount:2`，旧 `ARROW_SVG` 未删），4 视口 × 3 状态全 fail；
     - `.t103b-arrow` 缺 `data-edge="0..4"`（`actual: null`）、computed `position: "static"`、`z-index: "auto"`、`max-width: "none"`（应为 `absolute / ≥2 / 128px`）；
     - 静态 CSS 同样断言 `position:absolute`、`z-index:2`、`max-width:128px`、`translate(-50%,-50%)`、pending `display:none`、0 条 `.t103b-arrow svg` 规则、`.t103b-node` `position:relative;z-index:1;width:100%` 与 SVG 层规则，全部在基线 fail（只有 label 换行两项子条件 pass）。
   - 基线 NI：5 个 badge 绝对定位 `style.left/top` 位于对应 path `getPointAtLength(len/2)` 弧长中点附近（距离 ≤48px）、同列/换行/单列对应间隙区间、不压源/目标节点、不越出 `overflow:hidden` 画布。
   - 真 ID 校验：非硬编码幻想——脚本要求 label 匹配真实 `art-*-vN` 且出现在 `#stream` 文本或运行产物属性集合（`streamArtIds`）内；`wait` 精确卡 §3.3 的 5 个 `v1`；闸门处理后草稿升 `v2` 时允许真实 `v2`（通过 `streamArtIds` 交叉验证），不要求实现方伪造固定版本号。
4. **实时性与幂等（`T111-05` + `T111-10`）**
   - 静态钩子（§3.4）：检查 `renderCollab()` 含 `scheduleDrawEdges(`、`openCollab()` 在 `wrap.hidden = false` **之后**调用 `scheduleDrawEdges(`、`syncViewport()` 在 collab 分支含 `scheduleDrawEdges()`、`scheduleDrawEdges` 使用 `requestAnimationFrame` 去重；基线 4 项全 false（fail）。
   - 运行时测量项（基线 NI）：运行中面板保持打开时逐 45ms 紧凑采样（`.canvas` 存在后每帧 `svg#collabEdges` 文档内总数恒为 1、path 恒 6、badge 恒 5、viewBox 非 0），逐帧用面板外真值核对 `data-state`，捕获真实 `active` 边且 `stroke` 为 `#18181B` 且 `运行中` 节点边框为 `#18181B`，badge 完成标签进度单调不回退；resize 双向链（含跨 1024/768 断点切换）后 path 端点贴合新节点、viewBox 匹配、标签不丢且在中点；面板关闭后改视口再打开按真实非 0 尺寸补绘；10 次合成 resize + RAF 风暴后 `svg/badge/path/defs` 数量恒定且无重复 marker id。
   - 注：为覆盖 `active` 态，本脚本在普通媒体运行中高频真实采样（不在基线做 DOM 伪造状态注入）。基线采集到真实 `运行中 · 阶段 1/7`…`阶段 6/7` 共 18 个运行样本（`rt-running-samples-captured` pass），证明采样窗口足以捕获 `active`。
5. **视觉与可访问性（`T111-06`、`T111-07`）**
   - 4 状态边框色：静态卡 §3.1 三条 `.t103b-canvas .t103b-node[data-status-label="运行中"|"等待人工"|"已完成"]` 的 `border-color`（`#18181B`/`#92400E`/`#0F766E`）；运行时对第 4 态默认/待命边框 `rgb(228, 228, 231)`（`#E4E4E7`）与 3 个显式状态在所有节点四边 `borderTop/Right/Bottom/LeftColor` 实测验算；`运行中` 另在普通运行样本中核对。基线静态规则全 null（fail），画布内计算值 12 NI。
   - 溢出与宽度：四视口 `documentElement/body` 无横向溢出（`scrollWidth - innerWidth ≤ 0`）、对话框与画布与 7 节点 `scrollWidth ≤ clientWidth + 1`；节点宽阈值按任务书与派活：1440 ≥100、1024 ≥110、768（单列）与 320 ≥240。基线这些被归入画布内检查故 NI 14 项，但对话框档位 wide≤920 居中高≤780 / mid≤720 / narrow(320) 全屏 `w=320,h≈640,l=0,t=0` 在基线全部 pass。
   - 按钮与触控：节点内可见按钮高 `≤40px`；`innerWidth ≤1024` 时 `#collabDialog` 内**全部可见按钮**高 `≥40px`（含 `#collabClose` 宽和高 ≥40）。基线在 idle 与 wait 快照全部 pass。
   - 焦点与键盘：打开后焦点 `#collabTitle`、`#app` inert、`aria-expanded=true`；真实 CDP Shift+Tab/Tab 焦点陷阱（从 `#collabClose` Shift+Tab 跳到对话框内末项、再 Tab 回到 `#collabClose`）；`:focus-visible` 实线 outline（实测 `2px solid rgb(24,24,27)`）；Esc 与关闭按钮均回焦 `#btnCollabPanel` 且解除 inert；节点「查看详情」→ `#agentDetail` → Esc 重开协作并聚焦原节点按钮；320 抽屉初始关闭、`#btnMobileAgents` 打开抽屉、进入全屏协作面板再 Esc 返回。以上基线全 pass。
   - 对比度与样式红线：TreeWalker 逐文本节点混合背景计算 WCAG 对比度（正文 ≥4.5，≥24px 大字 ≥3）；计算样式扫 `gradient`、`backdrop-filter`（含前缀取值）、内部 `box-shadow`（排除对话框外框本身，但基线外框实测也为 `none`）、非圆点圆角 `>10px`、`>24px` 元素的 `%` 胶囊圆角、`999px`、直接文本 `<12px`、`font-weight ≥700`、emoji 区间（不误伤任务书要求的 `●` U+25CF 与 `→` U+2192）。基线已测范围内全 pass。
6. **数据红线（`T111-08`）——基线全过，实现后不得回退**
   - 禁词：`正在思考/正在输入/正在加载/预计剩余/模拟进度/模拟数据/假数据/假消息/假进度/假动效/示例事件/占位证据/聊天消息/AI 已批准/自动通过/已自动解决`；
   - 时间戳（ISO 日期时间、`HH:MM:SS`、`YYYY-MM-DD`）、`%`/`％`（另由 style/DOM 检查无 `progressbar`）、聊天气泡词与 `@Scout` 类聊天提及；
   - idle 面板可见文本与**全部 `title` 属性**均不得含 `art-*`/`fnd-*`/`clm-*`（防止把空文本的 hidden badge `title` 藏 ID）；
   - 存储：注入前 hook `Storage.prototype.setItem/removeItem/clear` 计数（`writes=0`）+ `localStorage.length/sessionStorage.length === 0` + `cookie` 为空；源码 `harness.js` 不含 `localStorage/sessionStorage/indexedDB`；
   - 外链与报错：源码 `harness.js` 不含任何 `https?://` 字面量；CDP `Network.requestWillBeSent` 除 `file:`/`data:`/`blob:` 外 0 请求；`Runtime.consoleAPICalled(type=error)` 与 `Runtime.exceptionThrown` 全视口全程累计为 0；
   - 真实计数交叉核对（独立读 `#wbTabs` 计数、`#stream` 真实 finding/claim/evidence 卡片、`#gateCard .gd-record` 决定记录）：
     - idle：`产物 — / 证据卡 — / 待处理阻断 — / 人工决定 — / 事件 —`（继承 T-103D 契约，基线 pass）；
     - 非 idle：`产物 <artifactsTab>`、`待处理阻断 <openBlockers>`、`人工决定 <decisions>(/T)?`、`事件 <traceCnt> 条`、`主张 <claimCount>` 或 `证据卡 <evidenceCount>` 与真值一致；闸门 `去处理（N）` 的 N 等于真实 open blockers（无阻断时不得有此按钮）；Scout 节点 `证据卡 N`、Synthesizer 节点 `主张 N` 与真值一致；
     - 保留文案：`Leader–Partner`、`由本次运行记录映射 · 不是实时对话`（`#collabDesc` 在面板内）、`人工闸门`、`不是第 7 个 Agent，也不是第 8 阶段`、`人工覆盖，不算系统通过`，以及时间线 8 项 `stage-1..7,stage-gate`。
7. **回归与禁区（`T111-09`，`static,ui` 105 项全 pass；外部门禁见 §5）**
   - legacy `699,675 B` + 固定 SHA-256；共享锁定 `src/ui/app.js`、`src/ui/styles.css`、`src/ui/template.html` 固定 SHA-256；`web/`（3 文件）、`src/harness/`（21 文件）、`src/data/`（4 文件）目录树哈希锁定；云端 `294,813 B` + 固定 SHA-256。
   - 预算未上调 + `t100`/`t101` 断言未削弱静态守卫 + 当前 gzip9 满足 `≤223,397`（余量 ≥1536 B）+ CSS 严格卫生 + 指纹同步（`deploy_release.mjs` `EXPECTED.harness`、`site/index.html` 的 `离线 N,NNN,NNN B` 与短 sha、`g3_material_check.mjs` `RAW_FACTS`）+ 面板惰性（`harness-template.html` 不含静态 `#collabPanel`）。
   - 运行时回归：渐进披露（未自动开弹层、欢迎块详情折叠、无自动 stream 消息、`#collabPanel`/`#agentDetail` 未打开前 DOM 不存在；跑完流摘要 `.t103-collapsed` 真实点击展开/收起双向切换且 `aria-expanded` 同步）；Agent 详情；工作台四页签点击 + ArrowRight 键盘切换；T-92 只读回放（`#wbReplayBox [data-replay="artifacts"]` 真实点击，结果以 `回放一致` 开头且 trace 计数不变）；导出弹层（3 个 `data-download`：`research-dossier.md`、`run-bundle.json`、`trace.jsonl`，预览 `textContent > 5000`，64 位 sha 或 `data-copy-hash`，焦点在弹层内，Esc 可关）；blocker 未清时 `#app` 内 0 个可见可用 `[data-export]`。

## 5. 门禁计数（当前 `origin/main@db33c92` 实测）

### 5.1 执行方式说明（为什么没有把并行池数字直接当最终基准）

- 第一轮批量跑了全部任务书门禁（2–3 条 Chrome 泳道并行，目的是覆盖全部命令并节省时间），完成后对其中出现差异/非零退出的项做了**无其他测试进程抢占的隔离复跑**：
  - `t108-embed.mjs` 隔离单跑（前后无任何其他 Chrome 套件）→ **仍是 `14/15`、exit 1，布局测量值逐数字相同**，确认不是并行干扰。
  - `t103c-agent-collab.mjs --sections gates`（内部串行跑 12 项门禁）由独立泳道单独执行，避免外层再并行跑重套件。
- 本红队脚本自带的 `gates` 段（`runGates()`）设计为**全部串行执行**（并在 `t102`/`t103c` 口径上同时记录阻断数与 `ok:false` 明细），供实现合入后一键复跑；本次基线为了不重复多跑十几轮已验证的外部套件，`t111-canvas.mjs` 本体跑的是 `--sections static,ui`（`report.sections = ["static","ui"]`，报告内 `gates` 字段为 `{}`，**不伪造脚本内 gates 段已跑**），下表外部门禁来自同一 `origin/main@db33c92` 上实际执行的对应命令（原始日志与 JSON 报告已复制到共享目录 `gates-baseline/`）。

### 5.2 门禁计数全表（实测，含非阻断明细）

| # | 门禁命令（`CHROME_BIN=/opt/google/chrome/chrome`） | 任务书声称 | 本次在 `origin/main@db33c92` 实测 | exit | 判定与差异说明 |
|---|---|---|---|---|---|
| 1 | `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` | 333/333 | **tests 333 / pass 333 / fail 0**（skip/todo/cancelled 全 0） | 0 | 符合；注意 `t103d` 仍断言旧竖排 CSS，工程改画布 CSS 后必须按 §5 同步更新该测试，否则此项会变红 |
| 2 | `node tests/redteam/harness-ui-selftest.mjs` | 228/228 | **228/228，failed 0** | 0 | 符合 |
| 3 | `node scripts/cloud_ui_smoke.mjs` | 133/133 | **133/133，failed 0** | 0 | 符合（云端产物未改） |
| 4 | `node scripts/g3_material_check.mjs --strict` | 25/25 | **25/25，failed 0** | 0 | 符合；改指纹后须按 §1 同步 `site/index.html` 等 |
| 5 | `node tests/redteam/t30a-materials.mjs --strict --no-network` | openP0/P1=0（已知 P2 `site-link-count-zero`） | **21 checks，20 pass / 1 fail**：`openP0=0, openP1=0, openP2=1`；唯一失败 `site-link-count-zero`（`site/index.html` 含 `<link rel="icon" href="data:,">`，0 网络请求） | 0 | 阻断口径符合；如实写明 20/21 而非 21/21 |
| 6 | `node tests/redteam/t30b-site-chrome.mjs` | 3/3 | **3/3 passed，ok=true，viewports 4 个全 ok** | 0 | 符合 |
| 7 | `node tests/redteam/t108-embed.mjs` | 15/15 | **14/15，failed 1（`embed-320-gate-priority`，P1）**；隔离单跑同样 **14/15** | **1** | **不符合任务书基线声称**；详见 §5.3 |
| 8 | `node tests/redteam/t102-final.mjs --sections visual,release,perf --out ...` | 113 checks 0 failed（visual 96/96） | exit 0，`ok:true`，`failedBlockingCount=0`，`visual 96/96`；`checksTotal=113`，其中 **`ok:true` 为 111，非阻断 `ok:false` 为 2**（1 `info` + 1 `P2`，`p2FailedCount=1`） | 0 | **阻断口径通过，但“0 failed / 113 全 pass”字面表述不实**；明细见 §5.3 |
| 9a | `node tests/redteam/t103c-agent-collab.mjs --sections static,ui` | 337/337 | **checksTotal 337 / passed 337 / failed 0 / notRun 0**（P0/P1/P2 fail 全 0，open findings 0） | 0 | 符合 |
| 9b | `node tests/redteam/t103c-agent-collab.mjs --sections gates` | gates 12 项全过 | **12/12 passed，failed 0，notRun 0**（`gate-node/selftest/cloud/g3/t30a/t30b/perf/t102-visual/t103/t103b/t90/t92` 全 pass） | 0 | 符合（内部串行独立泳道运行，耗时约 13.4 分钟） |
| 10a | `node scripts/t103b_audit.mjs` | 83/83 | **83/83，failed 0** | 0 | 符合（硬编码 `/opt/google/chrome/chrome` 在本沙箱存在；Windows 需按 §1 做 `CHROME_BIN` 可移植性） |
| 10b | `node scripts/t103_audit.mjs` | 34/34 | **34/34，failed 0** | 0 | 符合（同上路径问题） |
| 11 | `node scripts/perf_budget.mjs` | ok | `ok:true`，`problems:[]`；`deterministic:true`、`matchesRelease:true`（含 legacy/cloud）；hygiene `harness.css` = **479 / 287 / 19 / 0 / 1 / 0**，`web/styles.css` = 445 / 220 / 17 | 0 | 通过；但脚本内 hygiene 上限 515/350/40 比 t100 宽松（见 §1.3），脚本已额外按严格值检查 |
| 12 | `node scripts/check.mjs` | ok | 最终两文件落盘后复跑 `ok:true`、`privacyFindings:0`、`filesScanned:344`、`problems:[]` | 0 | 符合 |
| 13 | `node scripts/privacy_scan.mjs` | 0 findings | 最终两文件落盘后复跑 `ok:true`、`findings:[]`（0 命中）、`filesScanned:344` | 0 | 符合 |
| 14 | `node tests/redteam/t90-crosslink.mjs`（用户派活第 7 项显式要求） | 通过 | `ok:true`，`totals = {checks:100, passed:98, failed:0, info:2, p0Failed:0, p1Failed:0, p2Failed:0}` | 0 | 阻断项 0 fail；如实记录 98 pass + 2 info，不写 100/100 |
| 15 | `node tests/redteam/t92-export-replay.mjs`（导出/回放全量回归） | 通过 | `ok:true`，`total:115, passed:115, failed:0, info:0`（P0 20、P1 75、P2 20 全 pass，`failedBySeverity` 全 0） | 0 | 符合 |

### 5.3 外部基线门禁两处关键差异的证据

1. **`t108-embed.mjs`（`14/15`，隔离复跑确认）**
   - 失败检查 ID：`embed-320-gate-priority`，severity `P1`（`tests/redteam/t108-embed.mjs:129-145`）。
   - 断言阈值：`alertH===0`、`summaryH<=40`、`decisionFirst===true`、`streamH>=340`、`gateVisibleH>=320`、`iframeDocW<=1`。
   - 实测 `detail.layout`（并行批次与隔离单跑完全一致）：`{"vh":560,"topbarH":88,"alertH":0,"streamH":314,"summaryH":36,"summaryCls":"blocker-summary collapsed","bsListDisp":"none","gateVisibleH":306,"composerH":95,"toastDisp":"none","firstCol":"gate-col gate-col-claim","decisionFirst":true,"gfbDisp":"none"}`。
   - 不达标量：`streamH=314` 比 `340` 少 26px；`gateVisibleH=306` 比 `320` 少 14px（`gateVisibleH` 按 `#gateCard` 与 `#stream` 可视交集高度计算，见 `t108-embed.mjs:59`）。
   - 为什么 PR #200 能带 CI 绿合入：`.github/workflows/ci.yml:17-21` 的 CI 只执行 `node --test`、`node scripts/check.mjs`、`node scripts/privacy_scan.mjs` 三步，**不执行任何 Chrome 验收套件**（`t108`、`t102`、`t103*`、`selftest` 等都不在 CI 内）。
   - 红队处置原则：不隐瞒、不自行从复跑清单里删掉 `t108`、不擅自降低阈值。列入 `blocker` 级基线门禁差异（属于仓库门禁 P1 失败）：请工程/负责人在工程基准环境（Windows Chrome 与项目约定 Linux Chrome 版本）核对是浏览器版本/字体度量差异还是 T-110 后嵌入布局回退；若确认为环境差，需有负责人明确决策记录说明验收环境与通过标准，不能静默跳过。T-111 本轮虽不改 `site/` 主框，但会改 `harness.css` 全局紧凑规则且要求“全门禁绿”，因此复跑时 `t108` 必须给出实测结果。

2. **`t102`（`--sections visual,release,perf`）的「113 checks 0 failed」口径**
   - `t102-final.mjs:1201-1228` 判定 `exitCode` 只看 `failedBlocking`（P0/P1 失败）与 `failedBlockingCount`；`info` 与 `P2` 不计阻断。
   - 实测 `checksTotal=113` 中两个 `ok===false` 项：
     - `baseline-head-equals-origin-main`（`severity: "info"`, `area: "meta"`）：`detail.head` 与 `detail.originMain` 都是 `db33c922d457c5770427b9d3a87e05688167f2d5`，但 `matchesExpected:false`（t102 内固化的期望基线 commit 仍是 T-102 历史提交）。属非阻断 `info` 项。
     - `perf-offline-visible-opacity-caveat`（`severity: "P2"`, `area: "perf"`）：严格可见口径 `opacity>0` 中位数 `221.5ms`（目标 `150ms`，三次运行 `[221.5, 221.8, 209.1]`，`opacityFullMedianMs=420.8`），原因是 `.welcome, .route-card{animation:harnessCardIn .22s ease-out both}` 的 0→1 淡入在惰性替换欢迎卡时重新触发；t102 自己注明“归为 P2 观察（非阻断）”。
   - 红队结论：按 t102 契约它是**通过（exit 0，阻断失败 0，visual 96/96）**；按字面“113 checks 0 failed”则不准确（实际 111 个 `ok:true`，2 个非阻断 `ok:false`）。复跑文档/汇报应写 `113 checks, failedBlockingCount=0, visual 96/96, P2 caveat=1`，避免虚报。

### 5.4 本交付两个红队文件落盘后的仓库自检

- 本红队脚本 SHA-256：`041f014b1936940605b557da15ae7d7514904ea4fa70d38dbd152f57a80176af`（与 §3 基线报告同源字节）。
- 落盘后最终复跑 `node scripts/check.mjs` 与 `node scripts/privacy_scan.mjs`（覆盖全部仓库文本，含这两个新文件）：
  - `check.mjs`：`ok = true`，`privacyFindings = 0`，`filesScanned = 344`，`problems = []`，exit 0。
  - `privacy_scan.mjs`：`ok = true`，`findings = []`（0 命中），`filesScanned = 344`，exit 0。
- 两文件之外的产品代码与既有测试/脚本改动数：**0**（`git diff origin/main` 的提交 diff 仅含 `tests/redteam/t111-canvas.mjs` 与 `docs/qa/t-111-canvas.md` 两个新增文件）。

## 6. 派活 7 项覆盖矩阵与对抗性设计要点

| 派活要求 | 脚本覆盖手段（关键检查前缀/方法） | 基线结果摘要 |
|---|---|---|
| 1. 7 节点顺序、1440/1024 两列蛇形+闸门跨两列、768/320 单列 | DOM `querySelectorAll('#collabPanel [data-collab-node]')` 严格顺序 + computed `gridTemplateColumns` track 数 + 7 节点 client rect 行列位置/列左对齐/行间隙/`.t103b-gatebox` 左右边界跨列 + 静态唯一窄屏选择器与 `display:contents` | 顺序 pass；画布根 12 fail、ghead 12 fail；蛇形/跨列/单列几何 NI |
| 2. `#collabEdges`、6 `path.t103b-edge`、4 marker/状态色、`data-state`、虚线动画与 reduced-motion | SVG 属性/computed style/`<defs>` marker 属性与填充色/URL `url(#t103bMk-...)` 解析/文档 marker id 唯一性；720 排列把 6 条真实 path（`getPointAtLength` 经 viewBox 映射到 client 坐标）配对到 5 交接+gate；`data-state` 只按面板外真值计算；`stroke-dashoffset` 200ms 实差 + `getAnimations()`；CDP `Emulation.setEmulatedMedia` 模拟 `prefers-reduced-motion: reduce` 真实跑运行与等待 | `#collabEdges` 12 fail；边 CSS 静态 fail；其余边/动画/reduced-motion 全 NI（0 伪造 pass） |
| 3. 5 个 `.t103b-arrow` 真实产物 ID、text/title、未完成空 label、不省略、中点附近 | label `textContent` 与 `title` 严格相等 + `streamArtIds` 真产物集合交叉验证 + `wait` 精确 5 个 v1 + 未完成空且 `display:none` + `sw<=cw+1`/`text-overflow!=ellipsis`/`nowrap` 禁用 + path 弧长中点距离 ≤48px + 间隙带位置 + 不重叠节点 + `data-edge` | 数量/ID 文本 pass；idle 未隐藏 4 fail、旧 SVG/无 data-edge/非绝对定位 12 fail；中点 12 NI |
| 4. 实时性（等待→完成、resize、打开后重绘、幂等、idle pending、等待 conductor 文案） | 运行中打开面板持续 45ms 采样到等待（不重开验证 MutationObserver 自动重绘，额外抓出 `T111-10`）→ 点「去处理」处理 3 阻断到可定稿与导出定稿后两次完成态验证；视口双向 resize 链与隐藏 resize 后重开；resize 风暴与 marker id 查重；`idle` 全 pending；等待 conductor 正则 + N 与真实阻断数一致 | 静态钩子 1 fail；实时陈旧节点 4 fail（`T111-10`）；其余画布实时项 32 NI；conductor 文案在重开后基线 pass |
| 5. 视觉/可访问性（四视口溢出、宽度、4 状态边框、按钮 ≤40/≥40、焦点返回、320 抽屉、对比度、样式禁项） | computed 计算样式 + TreeWalker 对比度混合背景 + styleScan + DOM 按钮全量尺寸 + 真实 CDP 鼠标/键盘（Tab/Shift+Tab/ArrowRight/Escape）+ 320 抽屉往返 | P0/已测对比度/触控/焦点陷阱/回焦/抽屉/对话框档位全 pass；边框 CSS 静态 1 fail；画布内宽度/溢出/状态边框 NI |
| 6. 数据红线（假数据/时间戳/百分比/气泡、idle 无 ID、无 storage/外链、真实计数） | 词表正则 + `title` 属性扫描 + `Storage.prototype` 写拦截计数 + storage/cookie 实测 + 源码 `http(s)://`/storage 扫描 + CDP Network/Runtime 全周期监听 + 面板外真值计数交叉核对 | **73/73 `data` 域全 pass，P0 共 53/53 全 pass，0 fail / 0 NI** |
| 7. 回归（渐进披露、详情、四页签、导出回放、T-90/T-92、legacy、CSS 卫生、gzip） | 脚本内 `regression`/`contract`/`data`/静态预算/锁定哈希检查 + `gates` 段串行跑 T-90、T-92、t108、selftest、cloud、g3、t30a/b、t102（visual,release,perf）、t103c static/ui 与 gates、t103b/t103 audit、Node、perf、check、privacy | 脚本内 `static,ui` 的 `T111-09` 关联 105 项全 pass；外部门禁实测见 §5（`t108` 基线 14/15、`t102` 2 非阻断 `ok:false`、t90 98+2info 均已单列） |

对抗性/防绕过细节（防工程“只对测试字符串做表面满足”）：
- 几何与状态期望取自**面板外**真值 DOM（`#stages`、`.agent-row[data-status]`、`#statusChip`、真实 findings/产物 ID），不拿面板自己渲染出来的 `data-status-label` 去验证它自己的边状态（防循环自证）。
- 边与 label 的配对不依赖 path DOM 顺序或工程自定义的 `data-from`（任务书没要求 `data-from`），而用真实曲线起点/终点到候选源/目标矩形边界的距离做 **720 排列全局最优配对**，打乱 path 顺序或重排 DOM 也照样验对。
- 动画验证不只看 CSS 文本：普通媒体用 `getAnimations()` 确认 `playState==='running'` 且 duration 符合 1.2s/0.9s/infinite/linear，并实测 `stroke-dashoffset` 数值随时间推进；reduced-motion 用 CDP 真实媒体模拟后看计算样式、`getAnimations()` 与运行中捕获的 `active` 边。
- 幂等性在**流持续更新期间逐帧采样**检查 SVG/badge/path 数量，并在 resize 风暴后查 `defs`/marker id 文档级唯一性，防止只在静止态凑数量。
- 红队脚本自身的 `openCollab`/`btnLoadDemo` 仅调用应用已有真实按钮的事件，不写入任何假运行数据、不伪造产物 DOM 节点、不改 `statusChip`（全程 0 DOM 注入造假；因此 `active` 与状态色都来自真实内置演示运行）。

## 7. 截图证据（已输出到共享目录）

### 7.1 位置与命名

- 目录（共享持久盘）：`/trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-111/screenshots/baseline/`
- 共 **24 张 PNG**，全部由真实 Chrome `Page.captureScreenshot`（`captureBeyondViewport:false`，deviceScaleFactor=1）生成；脚本逐张解析 PNG IHDR 校验像素宽高严格等于视口宽高且文件非空，全部 `dimOk:true`（`dimFailures:[]`）。
- 每个视口（`1440×900`、`1024×768`、`768×1024`、`320×640`）6 张：
  - `t111-<w>-idle.png`：**canonical idle 视口截图**（面板内滚动至 `#collabGraph` 画布区位于粘性标题下方，便于看流程图主体）。
  - `t111-<w>-wait.png`：**canonical wait 视口截图**（关闭重开后的稳定等待态，节点与真实运行一致；便于和参考图 `03-canvas-1440.png`、`04-canvas-1024.png` 对照版式）。
  - `t111-<w>-idle-top.png`、`t111-<w>-wait-top.png`：对话框 `scrollTop=0` 顶部视图（含标题、状态副标题与 Leader 摘要计数区）。
  - `t111-<w>-wait-live.png`、`t111-<w>-wait-live-top.png`：**运行中打开后从未重开的实时等待态画面**——在基线上它记录了 `T111-10`（所有节点 `待命/尚未轮到` 而背景是 `等待人工 · 3 项待处理`）；在修复后的 T-111 实现上，它必须与 canonical `-wait.png` 一样正确，作为“运行中打开即实时同步”的视觉证据。

### 7.2 派活要求的 8 张（4 视口 × idle/wait）文件清单与 SHA-256

| 文件（均在上节目录下） | 像素 | 字节 | SHA-256 |
|---|---|---:|---|
| `t111-1440-idle.png` | 1440×900 | 130,947 | `11529420291c62e6d8f6ffdbd1b147d1b8ac2e26167af04ee0f1b880456ffcca` |
| `t111-1440-wait.png` | 1440×900 | 176,818 | `45d567ee2e8ed2af33cc14533d6b63918309cf68545417936c1fd42f8cbb661e` |
| `t111-1024-idle.png` | 1024×768 | 106,854 | `184d8287f90c4f81c02b6bf18a8dd0b2b7514ef589c0bf56d1db688793f7ec74` |
| `t111-1024-wait.png` | 1024×768 | 122,949 | `2c4b598eb5d50589b5047bf9a903e75ea5e70ee812e3f56a829e4d619d56ee68` |
| `t111-768-idle.png` | 768×1024 | 93,103 | `898e72870a5245617e072f151bee81a03a476ee32de8247b274d28ba1a96220f` |
| `t111-768-wait.png` | 768×1024 | 111,531 | `fabfdeffab47c34689dd15b779c412518e6a274d016268fce68143b329a30a59` |
| `t111-320-idle.png` | 320×640 | 47,044 | `5f315e752bcb1522cdba58ceaf81edb6f9eee3a5d46ac672c2b38ca4e8adbe93` |
| `t111-320-wait.png` | 320×640 | 53,598 | `86192c806d3ab54f3ce74db20a81b916e48b050a7dfd7b30e3b7500e04350816` |

- 其余 16 张（`-top` 与 `-wait-live`）的 SHA-256 也已写入 `t111-canvas-report.json` 的 `screenshots[]`（并可在共享目录校验）。
- 任务书 §5 写的 Windows 路径 `d:/AIC智能体互联/输出/harness-preview/t111-*.png` 属于负责人 Windows 本机路径；本执行环境为 Linux 沙箱，按派活“输出到共享目录”要求写到上述 `/trae/shared/...` 共享盘，接收方在 Windows 侧可直接复制为 `t111-*.png`。
- 视觉复核摘要（红队已肉眼查看 PNG 原图）：基线截图清晰无黑屏/无裁切异常，能清楚看到旧版纵向卡片链、旋转 `↓` 小 SVG、`.t103b-leader-row` 与 `5 Partner 接力` 文字、每张卡内 `查看详情` 与产物按钮，以及 `t111-1440-wait.png`（重开）与 `t111-1440-wait-live.png`（不重开）之间鲜明的节点状态差异。

## 8. 无 GitHub 凭据导出与校验

- 共享导出根目录：`/trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-111/`
- 交付文件（与团队既往红队导出约定一致）：
  - `t-111-canvas.patch`：`git format-patch -1` 单提交补丁（前置提交 `db33c922d457c5770427b9d3a87e05688167f2d5`），可用 `git am` 或 `git apply` 应用；
  - `t-111-canvas.bundle`：git bundle，包含本地提交分支 `test/t111-canvas-acceptance` 且以 `db33c92` 为 prerequisite（已在临时目录实际执行 `git bundle verify` 与 fetch/apply 验证可消费，不交付未验证文件）；
  - `t-111-canvas.md`（本文件副本）、`t111-canvas.mjs`（脚本副本）、`t111-canvas-report.json`（基线 `static,ui` 完整 615 项报告 JSON）；
  - `sha256sums.txt`：上述 5 个文件的 SHA-256 清单（避免哈希自引用循环，patch/bundle/commit SHA 不内嵌进被提交的文档正文，统一在 `sha256sums.txt` 与交付回复给出）；
  - `expected-head.txt`：本地提交完整 commit SHA；
  - `screenshots/baseline/`（24 张基线截图）与 `gates-baseline/`（外部门禁原始 `.log`、各 JSON 报告、含 `t108` 隔离复跑报告与 `t103`/`t103b` audit 报告副本）。
- 接收方（在仓库目录内）消费方式：
  - 补丁：`git fetch origin` 后 `git checkout -b test/t111-canvas-review <base>`，再 `git am < /trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-111/t-111-canvas.patch`（或 `git apply`）。
  - Bundle：`git bundle verify /trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-111/t-111-canvas.bundle` 后 `git fetch <bundle路径> refs/heads/test/t111-canvas-acceptance:refs/remotes/redteam/t111`，再 `git checkout -b test/t111-canvas-review FETCH_HEAD`（或直接 `git pull <bundle路径> test/t111-canvas-acceptance`）。注意本沙箱为浅克隆，若接收方也是浅克隆且 prerequisite `db33c92` 本地已存在，`git fetch` 直接取 bundle 即可。
- 分支合并纪律提醒：本分支基于 `origin/main@db33c92`，若工程 T-111 已先合入 `main`，**不要直接把本分支当产品实现 merge 进去后强行关闭覆盖**——红队文件与工程文件路径不冲突（工程不应创建同名 `tests/redteam/t111-canvas.mjs`），可正常 PR 合并或把本分支 2 文件 cherry-pick 到新红队分支后对齐最新 `main` 复跑；若工程对同名路径有冲突先由团队助理协调。验收应以**合入后的最新 `origin/main`** 为准运行脚本。

## 9. 实现合入后的复跑清单（给负责人 / 工程 / 红队下一轮）

> 目标：实现合入 `main` 后，在最终 `main` 上证明画布契约、实时性、数据红线、保留回归与全部 §1 门禁实测全绿，而不是只看 CI（当前 CI 不含 Chrome 套件）。

### A. 复跑前置核对（先决条件，不满足先记录差异）

1. **核对实际 `origin/main`**：`git fetch origin --prune && git rev-parse origin/main`，确认 T-111 已 squash merge 进 `main` 的 merge commit；记录 SHA（不再等于 `db33c92` 是正常的，说明 T-111 已合入），`git checkout main && git pull --ff-only` 在干净工作树进行（或另开只读验收 worktree，避免覆盖他人未提交文件）。
2. **确认本红队脚本未被人为放宽**：校验 `tests/redteam/t111-canvas.mjs` 与本次交付 patch 中版本一致（基线脚本 SHA-256 应为 `041f014b1936940605b557da15ae7d7514904ea4fa70d38dbd152f57a80176af`；若经团队助理+红队正式修订单独记录新哈希与理由，禁止工程单方删改断言求绿）。把本脚本与文档通过 PR 合入（红队不直推 main）或在隔离验收分支合并两者后跑。
3. **确认工程已按任务书 §5 更新过时单测断言，且未降覆盖**：`tests/unit/t103d-redteam-fixes.test.js:66-68` 旧断言 `.t103b-chain{display:flex...`、`.t103b-arrow{display:flex...`、`.t103b-node{flex:none;width:100%` 必须替换为 §5 的画布契约断言（含 `.t103b-chain{display:contents}`、`.t103b-canvas` grid、窄屏单列、`.t103b-arrow{position:absolute;z-index:2;`、`max-width:128px`、label 换行、`.t103b-node{position:relative;z-index:1;...`），且保留该测试其余关于 Tab 顺序/`#agentList` 高度/reduced-motion/构建白名单的断言。若看到测试总数比基线 333 减少或断言被删，直接记 `P1`。
4. **确认 `t108` 基线 14/15 问题有明确处置**：在目标验收环境复跑 `node tests/redteam/t108-embed.mjs`；若在 Chrome 157/Linux 仍为 14/15，需负责人给出书面决策（修产品嵌入布局或明确环境口径），不能由测试脚本忽略。
5. **确认 768 单列口径决策**：当前脚本按派活强制 `768` 与 `320` 实际单列且 `mid` 对话框宽 `≤720`。任务书 §3.1 的 `narrow` 定义为 `<768px`（即 768 为 `mid` 两列）与此冲突。请负责人/产品明确：
   - 若维持派活「768/320 单列」：工程须在 `data-t103b-size="mid"`（或 768 专属唯一选择器）下实现 768 单列，同时保持 `updateCollabSize` 的 `mid` 对话框 `≤720` 不被改成 100vw；
   - 若裁定 768 两列：需先更新派活契约并同步修订 `layoutModeMatches` 与 `twoColExpected`（不得由工程私下改脚本求绿）。

### B. 产品侧必查的定点风险（本基线已暴露，工程实现时重点自查）

1. `T111-10` 实时刷新链：面板在运行中打开并持续打开到闸门等待时，节点/conductor 文案/gate 状态与 `reviewer→gate` 的 `wait` 边必须在不重开面板的情况下自动变对；`roleStatus`/`gateStateOf` 不得漏掉 `#statusChip` 原始文案 `等你拍板` 的时间窗，重绘触发源不能只盯 `#streamInner` childList。
2. `T111-11` 窄屏跳转焦点：768/320 点击「去处理（N）」后焦点必须落在可见闸门动作上而非 `BODY`。
3. `harness.js` 禁 `http(s)://` 子串：画 SVG 不要用字面 `'http://www.w3.org/2000/svg'`（`createElementNS` 参数会命中 `!/https?:\/\//.test(js)`），改用内联 `<svg class="t103b-edges" ...>` 字符串拼接 + `innerHTML`（注意 `innerHTML` 解析 `<svg>` 会自动进入 SVG 命名空间，`querySelector`/`getTotalLength`/`getPointAtLength` 均可用）。
4. `harness.js` 禁 `localStorage/sessionStorage/indexedDB` 子串、禁外链；`harness.css` 严格卫生零余量：`duplicateSelectors ≤479`、`overriddenDeclarations <297`、`important ≤19`、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`。注意按 §3.1 用唯一窄屏选择器 `.t103-collab[data-t103b-size="narrow"] .t103b-canvas`（以及若需 768 单列的唯一 mid 选择器，不要重复裸 `.t103b-canvas` 到 `@media` 里叠加 duplicateSelectors）；旧 `.t103b-leader-row .t103b-node`、`.t103b-arrow svg`、旧窄屏 `.t103b-arrow` 规则按 §3 清理可回收 overridden/重复计数，但**不能留下未被引用的死 class token**（`deadTokens=0` 硬线）。
5. gzip9 `≤223,397 B`（净增预算约 1.36 KiB）且 `bytes ≤962,086`；改完必须跑 `node scripts/perf_budget.mjs` 确认两次构建 sha 相同且与 `release/study-agent-harness.html` 一致，并把新指纹同步到 §1 清单全部文件（`site/index.html` 的 `离线 N,NNN B` 与短 sha、`g3_material_check.mjs` `EXPECTED.site`/`RAW_FACTS`/文案断言、`deploy_release.mjs` `EXPECTED`（harness 与 site 均要更新！）、`t30a`、`t102`、`t89/t90/t92/t97` 中对应断言、`docs/qa/g3-landing-deploy.md`（当前行 + curl 注释 + 新增 §45，历史指纹不改）、`docs/qa/submission-checklist.md`、`docs/qa/cloud-p1-acceptance.md`、新建 `design/t-111-collab-canvas.md`）。本脚本 `static` 会立即拦截 `deploy_release`/`site`/`RAW_FACTS` 未同步。

### C. 执行复跑命令（按顺序，正式复跑不加 `--viewports`、不加 `--no-t103c-gates`）

1. 单独串行跑红队脚本（避免与其他 Chrome 任务并行争抢 CPU）：
   ```bash
   # 第一轮：快速拿到画布 static+ui 615 项判定与最终截图（约 4–6 分钟）
   CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t111-canvas.mjs \
     --sections static,ui --strict \
     --out private/t111-final \
     --shots-dir /trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-111/screenshots/final-main

   # 第二轮（机器无其他任务）：外部门禁全量串行复跑（或跑 --sections gates，脚本默认含 t103c gates 12 项）
   CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t111-canvas.mjs \
     --sections gates --strict \
     --out private/t111-final-gates
   ```
   说明：`--sections gates` 会写 `private/t-103b`/`private/t-103` 等 gitignored 临时目录（由 `t103b_audit`/`t103_audit` 自身硬编码路径产生），跑完不 `git add private/`；`perf_budget.mjs` 构建在系统 `/tmp` 临时目录，不污染 `release/`。
2. 全绿通过判据（必须逐项同时满足，不能只看 exit code）：
   - `t111-canvas-report.json`（两轮各自报告）：`implementationStatus === "implemented"`、`ok === true`、`exitCode === 0`；
   - `summary.fail === 0`（含 P2）、`summary.notImplemented === 0`、`summary.notRun === 0`（总检查数若与基线 615 有差异需有明确新增测试来源且绝不为减少断言导致）；`findingsOpen` 全 0；
   - 8 张必需截图与全部 `screenshots[].dimOk` 为 true；人工打开 `t111-{1440,1024,768,320}-{idle,wait}.png` 和 `t111-{1440,1024,768,320}-wait-live.png` 逐张核对视觉；
   - `report.gates` 各项计数达到或超过基线且 0 阻断失败：Node ≥333 全 pass；selftest ≥228 全 pass；cloud ≥133 全 pass；g3 25/25；t30a `openP0/P1=0`；t30b 3/3 四视口全过；**t108 15/15（或附负责人明确环境决策记录）**；t102 `failedBlockingCount=0, visual 96/96`（同时记录非阻断 `ok:false` 数，不写成字面 0 failed）；t103c `static,ui` 337 全 pass 且 P0/P1 0 fail、t103c `gates` 12/12；`t103b_audit` 83/83、`t103_audit` 34/34；t90 `failed=0`（记录 `passed/info` 原值）；t92 115/115；`perf_budget` ok 且严格卫生 479/<297/19；`check.mjs` ok；`privacy_scan` 0。
3. 对照任务书 §1 原始命令再核对关键数字（尤其 `t103b_audit`、`t103_audit` 若 Windows 路径问题已按 §1 做 `CHROME_BIN` 可移植性修复，确认 diff 仅改路径解析，没有放宽断言阈值）。

### D. 人工复核（自动化不可替代，G2/G3 Gate 要求）

1. **视觉走查对照参考图**：对照派活提供的 `03-canvas-1440.png`、`04-canvas-1024.png` 人工检查最终截图（`design/` 与 `docs/qa` 均不放 `private` 截图到 Git，仓库公开红线遵守 `ownership.md`）：
   - 1440/1024：节点是否均匀占满格、曲线箭头方向正确（Conductor→Scout 向右、Scout→Methodologist 从右上回折到下一行左的 S 曲线、Methodologist→Analyst 向右、Analyst→Synthesizer 回折、Synthesizer→Reviewer 向右、Reviewer→下方跨列人工闸门）；
   - 连线中点 badge 是否遮挡箭头本身可读性、长 ID 两行换行是否美观且不超 128px、与卡片边框是否有足够留白（columnGap 150px 容纳 128px badge）；
   - 1024×768 对话框 `max-height: min(780px, 100vh-48px)` 内首屏可见信息量（参考图 04 显示前 2 行 + 第 3 行顶部）；768/320 单列时行间中点 badge 是否落在间隙不压卡、闸门全宽显示；320 抽屉能否正常打开/关闭、键盘能否关闭全屏弹层；
   - `T111-10`/`T111-11` 手测复核：运行中开面板不重开直到「等待人工」看节点/边实时跳变；768/320 点「去处理」后按 Tab/Shift+Tab 看焦点是否从闸门内继续移动而不是从页面顶部重来；覆盖一次「写理由覆盖」路径验证 override 必须写理由、且文案仍为「人工覆盖，不算系统通过」。
2. **真实系统级 reduced-motion 与键盘**：除 CDP 模拟外，在系统/浏览器设置开启“减少动态效果”实机看一眼 dash 不动、面板开合无位移动画；全程只用 Tab/Enter/Space/Esc 走一遍协作画布 → 节点详情 → 返回 → 去处理闸门 → 关闭回焦。
3. **Gate 与对外纪律**：G3 发布候选只能由负责人本人批准与发布；红队不执行 `deploy_release.mjs --execute`、不 ssh、不 curl 写操作。负责人合并 PR（先看本地 Chrome 门禁全绿，不只看 GitHub `check` 绿，因为 `ci.yml` 只跑 Node/check/privacy）并部署后，由负责人本人核对线上 `/`、`/harness`、`/study-agent-harness.html`、`/study-agent.html`、`/cloud` 的 bytes/sha256 与 `/harness` 响应头 `X-Frame-Options: SAMEORIGIN`，再通知红队做只读线上复验。

## 10. 遗留风险汇总（基线时点）

1. `not-implemented` 的 235 项尚未经过真实 T-111 实现验证：虽然纯函数配对/公式/解析器已通过合成单测，但首次对上工程实现时仍可能暴露测试侧需团队助理+红队会签澄清的口径细节（典型如 768 单列断点冲突、跨行 badge 相对曲线中点的 48px 容差与自定义 S 曲线偏移量）。届时处理纪律：先核实是实现偏离任务书还是断言超出任务书——只有后者才能在红队评审下修订断言定义并保留或提高覆盖，严禁为求绿删除覆盖。
2. `T111-10` 与 `T111-11` 是基线既有缺陷，若工程只按“加画布 DOM/CSS”做最小改动而沿用旧刷新与焦点代码，T-111 验收必然在 `realtime`（4 项）与 `contract`（2 项）红；任务书必须明确把这两项纳入 T-111 修复范围（本报告已给出精确行号与建议失败测试）。
3. `t108` 在 Linux Chrome 157 基线 14/15，与任务书“基线全绿”前提不一致；在 Chrome 门禁不纳入 CI 的现状下，同类“本地红但 CI 绿”的门禁回退还可能存在于合并冲突中，发布前必须在本沙箱同类环境完整跑一遍 Chrome 门禁清单。
4. `duplicateSelectors=479` 与 `important=19` 零余量、`overriddenDeclarations=287` 仅 9 余量、gzip9 仅约 1.36 KiB 净增长预算：T-111 新增 CSS/JS 极易触线；若工程通过新写 CSS 压缩器绕过，需额外审计压缩器字符串安全性与构建确定性（任务书只允许在确需时改 `scripts/build_harness.mjs` 且保持确定性，不得改 `app.js`/`styles.css`）。
