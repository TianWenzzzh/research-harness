# T-114 T-113 红队独立验收修复与上线闭环（2026-12-24）

> 范围：`T-113`（演示分步指引 `#tgBar`）合并进 `main`（PR #205，`a046acf`）后，红队独立验收脚本 `tests/redteam/t113-guide-review.mjs` 首次真正执行暴露出的产品缺陷修复、脚本环境修复、全量门禁复验与阿里云 ECS 部署线上核验。
> 约束不变：只改 `src/ui/harness.js`、`src/ui/harness.css`（增强层）与 `site/index.html` 数字；`src/ui/app.js` / `styles.css` / `template.html` / `src/harness/*` / `src/data/*` / `web/*` 零改动；`release/study-agent.html`（legacy）与 `release/study-agent-cloud.html` 逐字节不变；所有硬预算与 CSS 卫生上限未上调。

## 1. 红队独立验收六轮实测轨迹

| 轮次 | 结果 | 说明 |
|---|---|---|
| 第 1 轮（`private/accept/t113-review/`） | 102 项中 **22 项失败** | 其中 8 项为脚本自身观察器竞态（`gotoUrl` 在旧文档/`about:blank` 上过早装 MutationObserver，导致 `tour-order-sequence` / `manual-trace-next-*` 误报 `lpVersion=0`、`actualTours=[null]`）；其余为真实产品缺陷（见 §2） |
| 第 2 轮（`private/accept/t113-review2/`，中途停止） | 大面积 `auto-*` 失败 | 修复竞态时把 `gotoUrl` 的 `inIframe` 就绪条件写错（拿外层 `/` 去比对 iframe `/harness?embed=1`，8s 超时才装观察器，错过 `run` 段）；本轮失败全部由脚本就绪判定引起，产品侧无新增回归 |
| 第 3 轮（`private/accept/t113-review3/`） | 102 项中 **7 项失败**（95 PASS） | 全部集中在 `1440×1000` 落地页：`goto-gate-cta-click-reaches-cta` 失败引发连锁（`auto-wb-*` 4 项 + `auto-trace-replay-executed` + `tour-order-sequence`）；由此又发现 CTA 被吸顶摘要遮挡与 CTA 点击误判接管两处缺陷（§2.7、§2.8） |
| 第 4 轮（`private/accept/t113-review4/`） | **102/102 全过** | 采用「上移 51px 露出 CTA」方案，但 `t108-embed` 的 `embed-compact-gate-layout` 报 `gateVisibleH=360<380`（t108 字节冻结，必须两全）→ 改为最小上移 34px + composer 纵向留白收紧（§2.7） |
| 第 5 轮（`private/accept/t113-review5/`，中途停止） | 102 项中 2 项失败（768×1024） | composer 收紧后 703 内宽下导览条回落舞台顶，条 `[8,127 398×48]` 恰好盖住下移后的 CTA 中心（`hit=DIV.tgp`）；修复：停靠阈值 380→300（703 标题槽 369px 可停靠 `[52,2 369×48]`）+ `revealGateCta` 基准纳入未停靠条底（§2.1、§2.7） |
| 第 6 轮（`private/accept/t113-review6/`，最终） | **102/102 全过，0 失败**；`ok:true`、零外链请求、零 console/page error、零 download 事件 | 分段：S 7 / NE 4 / L 58 / D 6 / ST 4 / K 4 / E 5 / M 8 / RM 3 / G 3；同构建 `t108-embed` 15/15 |

## 2. 真实产品缺陷与修复（全部在 `harness.js` / `harness.css` / `site/index.html` 增强层内）

1. **导览条遮挡可点控件（1440 / 320 gate 与手动工作台态）**
   - 现象：固定条 `left:8px; right:8px` 贴在舞台顶缘，压住侧栏 `#btnNew`、审稿卡 CTA「去人工闸门处理（3）」与摘要「什么是审稿阻断？」中心；320 下条高 129px 还压到 `.gate-col-decision`，并劫持 summary 点击（`elementFromPoint` 命中 `#tgBar` 而不是 summary）。
   - 修复：
     - 新增 `place()`：`K>=2` 交回工作台内静态布局；工作台打开（`wb()`）时隐藏；否则优先停靠顶栏 `.title-wrap` 标题槽（宽 `>=300px` 且条高 `<= topbar 高-2` → 垂直居中覆盖标题，不压任何控件）；槽不够宽时退回 `#stream` 顶缘安全带（`left:8px; top:streamTop+8; maxWidth=innerWidth-16`）。768 外层（iframe 703）标题槽 369px 恰好可停靠：1070 实测条 `[260,2 398×40]`、703 实测条 `[52,2 369×48]`（4 个按钮 `scrollWidth===clientWidth` 零截断，仅条目文案按 `.tgp` 省略号截断），不再落回舞台顶压到审稿卡 CTA。
     - `paint()` 统一调用 `place()`；6 个文案面板 div 加 `.tgp` 类（CSS 省略号截断，不挤压按钮行）。
     - `harness.css` `#tgBar` 改单行紧凑（`flex-direction:row; gap:6px; padding:3px 8px; border-radius:4px`），按钮行 `flex:0 0 auto`，`.tgp` 可收缩省略；`#workbench #tgBar` 恢复纵向换行；`html.embed` 下 `<=380px` 两行收紧（`gap:3px; padding:2px 6px; line-height:16px`），271 内宽闸门驻停实测条 `[8,116 255×65]`，summary 中心仍命中自身；1070 内宽条停靠标题槽 `[260,2 398×40]`，四个按钮（跳过/重播/协作画布/下一步）`scrollWidth===clientWidth` 零截断。
     - `tests/unit/t113-demo-guidance.test.js` U5 的 CSS 规则锁定数组同步为新的 9 条（断言未放宽，仍逐条 `includes` 并校验违禁视觉属性）。

2. **自动导览在工作台抽屉态按 Esc 只关抽屉、3.3s 后自动重开**
   - 现象：768/1024 自动轮到 `wb-artifacts` 时按 Esc，T-93 只关闭工作台，`tourAtGate` 的 `at(2600, step)` 仍会重新打开。
   - 修复：`keydown` 统一改捕获阶段；Esc 且 `wb()` 且 `data-tour!=='idle'` → `stop()` 并 `at(200, rp)` 把 K 收回 1 重绘（工作台由 T-93 正常关闭、解除 inert），6s 内不复活。

3. **键盘激活 `#btnStep` / `#btnRun` 不接管自动导览**
   - 现象：仅监听 `pointerdown` 时，键盘 Enter/Space 激活运行控制按钮不会停止 720ms 单步计时器，出现双驱动。
   - 修复：捕获阶段 `keydown`：弹窗打开（`dialogOpen()`）时让位；`e.target` 在 `#tgBar` 内或按键为 `Tab/Shift/Control/Alt/Meta` 时忽略（Tab 移焦不杀导览）；其余按键 `stop()`。

4. **导出弹窗按 Esc 连带把导览永久跳过（`ON=0` / `.tgOff`）**
   - 修复：新增 `dialogOpen()` 检查 `.modal-backdrop,.hp-backdrop,#collabPanel,#agentDetail` 任一可见即直接 return，Esc 只由弹窗自身关闭；弹窗关闭后导览自动恢复（`rp()` 在需要时把 K 归位）。

5. **`#agentDetail`（`aria-modal=true` 但不在原 `:has()` 白名单）打开时导览条仍暴露在无障碍树**
   - 修复：CSS `:has()` 隐藏条件补 `#agentDetail:not([hidden])`；`dialogOpen()` 纳入 `#agentDetail`；Esc 只关详情不跳过导览。

6. **K=1 手动打开工作台时导览条（z-index 70）压在抽屉（z-index 60）之上**
   - 现象：红队实测 `overlapWbArea` 768 = 23,196、1024 = 1,988（契约要求 0）。
   - 修复：`place()` 在 `wb()` 打开且 `K<=1` 时 `display:none`；关闭工作台后 `at(80, rp)` 重新停靠回闸门条（K=1）。

7. **闸门驻停时审稿卡「去人工闸门处理（3）」CTA 被吸顶阻断摘要盖住**
   - 现象：应用 `scrollToGate` 让 `#gateCard` 顶贴吸顶 `#blockerSummary` 下沿，`#reviewCard` 底部 CTA 恰好落在吸顶区内，真实鼠标点其中心命中 `.bs-head`（只发生摘要折叠区误触），红队判定 CTA 不可达。
   - 修复：新增 `revealGateCta()`：到达闸门（`setTour('gate')` 时、`innerWidth>=600`）把 `#stream` **最小幅度**向上微调，只让 `#reviewCard [data-goto-gate]` 的**中心**落到「流顶 / 吸顶摘要底 / 导览条底（仅未停靠回落时）」三者较大值之下 7px（公式 `base = max(streamTop, summaryBottom, barBottom+2); wantTop = base + 7 - cta.height/2`，1070 实测上移 34px → CTA `[305,130 159×32]`，中心 y=146，`elementFromPoint` = `BUTTON.btn`；703 停靠后 CTA `[61,138 159×40]` 中心 y=158 同样命中 `BUTTON.btn`）。
   - 配套：`html.embed` ≥600 收紧 composer 纵向留白（`#composer` 内边距 6/8→4/5、`.composer-inner` 8/8→5/5、`#questionInput` min-height 44→38、`.control-row` 上边距 8→6），composer 121→106px、`#stream` 452→467px；闸门驻停时闸门卡可见高度实测 **393px**（t108 `embed-compact-gate-layout` 要求 ≥380，含 13px 余量），既满足 T-109 纵向空间契约（t108 字节冻结不可改）又让 CTA 中心可点。

8. **真实点击「去人工闸门处理」CTA 被当作接管直接停掉自动导览**
   - 现象：点击 CTA 触发的 `pointerdown` 命中 `onUserTakeover` → `stop()`，后续自动工作台四页轮播不再发生（红队 `auto-wb-*`、`tour-order-sequence` 连锁失败）。
   - 修复：`onUserTakeover` 中 `e.type==='pointerdown' && waiting() && target.closest('[data-goto-gate]')` 豁免——该 CTA 只调用 `locateGate(null)`（滚动+聚焦闸门，不改运行状态），属导览推荐动作；真正的闸门操作（`accept/rewrite/ignore`、摘要开关、改写表单、重置按钮等）以及 t108 契约的 `body` 上 `pointerdown` 仍一律 `stop()`。

9. **落地页公开 Node 测试计数不一致**
   - 现象：`site/index.html` raw facts 写 `Node 351/351`，统计卡写 `333/333`，最新实际 361。
   - 修复：两处统一为 `361/361`（字节数不变）。

## 3. 红队脚本与测试环境修复（不改断言、不放宽）

- `tests/redteam/t113-guide-review.mjs`（自远端分支 `origin/trae/agent-70875c994bd2debe` 原件入库，只做三处环境/时序修复）：
  1. 动态 `import()` 绝对路径改 `pathToFileURL(join(root, 'scripts/perf_budget.mjs')).href`（Windows 下 ESM 不支持裸盘符路径）。
  2. `gotoUrl` 观察器安装竞态：导航前给旧 top/iframe `contentWindow` 打 `__rtOldDoc=1` 标记；新 top 文档无标记且 `readyState==='complete'` 且 `location.pathname+search` 匹配目标后才安装观察器。
  3. `inIframe` 模式就绪判定：不再拿外层目标路径（`/`）错误比对 iframe 路径，改为 iframe 文档 `readyState==='complete'`、非 `about:blank`、`#app` 与 `#tgBar` 存在即就绪。
- `scripts/t103_audit.mjs`、`scripts/t103b_audit.mjs`：spawn Chrome 的硬编码 `/opt/google/chrome/chrome` 改为 `process.env.CHROME_BIN || '/opt/google/chrome/chrome'`（Linux CI 行为不变，Windows 本地可复跑）。
- 未修改/未删除/未弱化任何既有断言；`t108-embed` 字节级冻结（sha256 `13274b42…a15e`）。

## 4. 最终构建指纹与门禁

| 产物 | bytes | gzip9 | sha256 |
|---|---|---|---|
| Harness `release/study-agent-harness.html` | **922,422** | **221,926** | `f67a99842da69292eb49e7802be7fe2a77c20c90f320a115e5cbd5ecdeaca894` |
| 落地页 `site/index.html` | **32,634** | **9,865** | `1e024cecb8ea4267d4a56115bedab46a807be5c8c9eb3b04815bd4ffefc4abde` |
| 云端 `release/study-agent-cloud.html` | 294,813 | 76,471 | `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`（未变） |
| legacy `release/study-agent.html` | 699,675 | 162,244 | `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变） |

- 预算：Harness 硬上限 962,086 / 224,933 未上调；gzip9 221,926 距收紧线 223,397 余量 1,471 B，距硬上限 224,933 余量 3,007 B；site 上限 43,600 / 12,200 未上调（raw 32,634 / gzip9 9,865）。
- CSS 卫生（`perf_budget`）：`duplicateSelectors=479`、`overriddenDeclarations=287`、`important=19`、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`（与 T-112/T-113 零增量）。
- 红队独立验收第 6 轮（最终）**102/102 通过**（`static 7` / `nonembed 4` / `landing` 四视口 + `drawer` / `kbd` / `esc` / `modal` / `rm` / 全局零外链零报错零下载）。
- 作者侧 `scripts/t113_guide_check.mjs` **122/122**；Node 单测 **361/361**；其余门禁见 `docs/qa/g3-landing-deploy.md` §48。
