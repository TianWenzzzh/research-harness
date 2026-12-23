# T-113 · 演示链路只读审计（T-110 自动导览 / 面板生命周期 / 分步高亮挂点 / 预算与测试契约）

## 0. 审计口径与结论速览

- **基线**：`main` = `2dcbe6fa7764438507c825716f3ded2b6c228d1d`（`2dcbe6fa`，T-112 全局字体层级已合入；本机当前分支 `trae/agent-3733742eeaaf6ab3` 与 `main`、`origin/main` 同指该提交）。工作树浅克隆（仅 1 个提交），故基线核对使用提交号与文件 sha256，不用 `git diff` 历史。
- **改动边界**：本次为只读审计，**仅新增本文档 `docs/qa/t-113-demo-hooks.md`**；未改动 `src/`、`site/`、`release/`、`scripts/`、`tests/` 下任何文件；**未执行任何构建命令、未构建发布、未部署**。
- **实测方法（可复算）**：
  1. 源码逐行核对：`src/ui/harness.js`（5,337 行）、`src/ui/app.js`（3,971 行，共享层 sha256 锁定）、`src/ui/harness.css`（87,926 B，共 19 个长行）、`src/ui/harness-template.html`、`site/index.html`（32,620 B）、`scripts/build_harness.mjs`、`scripts/perf_budget.mjs`。
  2. 纯内存字节与 gzip9 测量：直接从 `release/study-agent-harness.html` 提取 `<style>`、`offlineLazyLoader()` 同步脚本、`data-lazy-block="offline-app"` 与 `offline-harness` 四个区块；从 `scripts/build_harness.mjs` 文本中抽取 `minifyCss` / `minifyJsWhitespace` / `compactInlineScript` 纯函数在 `new Function` 沙箱中执行（不运行 `main()`），对源码片段或整段替换后的字符串计算 `Buffer.byteLength` 与 `zlib.gzipSync(buf, { level: 9 }).length`，以及**整页替换后的边际 gzip9 差值**（gzip 跨块共享字典，单块独立 gzip 不可直接相加，本文同时给出两种口径并注明）。替换计算均使用函数 replacer（`str.replace(a, () => b)`）避免源码中 `$'` 等被展开。
  3. 真实 Chrome（`/opt/google/chrome/chrome`，headless CDP）只读探针：本地临时 HTTP 服务直接返回磁盘上现有的 `site/index.html` 与 `release/study-agent-harness.html` 原字节（内存读取，不写盘）；Chrome profile 建在 `/tmp` 并在结束时删除。改造收益验证（摇树 + 死函数删除）也仅在内存拼出 HTML 字符串经本地 HTTP 交给 Chrome 跑功能冒烟，**磁盘 release 未重建**。
- **验证级别说明**：以上均为内部自动化静态/浏览器实测（L0–L2 口径），非真人测试；结构化 5 秒 / 60 秒 / T0–T1 真人测试仍为 `0/0`。

### 六条核心结论（先看这里）

1. **T-110 自动导览的真实宿主是 `initT108Embed()`（`src/ui/harness.js:5259–5318`），不是独立的 T-110 函数**。它只在 URL 含 `?embed=1` 时启用（落地页 `site/index.html:206` 的 `<iframe src="/harness?embed=1">`）。导览本身**不创建任何遮罩、高亮框或说明气泡 DOM**，只在 `<html>` 上加 `embed` class 并写 `data-tour` 状态属性，动作全部通过 `el.click()` 触发真实控件完成。`harness.css` 中没有任何 `[data-tour]` 选择器，`data-tour` 仅供状态表达与测试探针读取。
2. **文档与实现的状态机有两处偏差，并有两个已实测复现的中等屏缺陷**：
   - 设计/QA 文档写的 `boot → run → …` 中的 **`boot` 态在代码里从不出现**（`S` 初值为 `''`，`data-tour` 属性在首次 `start()` 前为 `null`）；`'gate'` 被复用于两个不同画面（初次闸门停 4.2s、以及轮播结束关工作台后重演前停 1.6s），仅靠 `data-tour="gate"` 无法区分。
   - `wb()` 用 `.app` 是否不含 `wb-closed` 判断工作台开关，而 ≤1023px 时 `toggleWorkbench()` 只切 `mobileWbOpen` 与 `#workbench.open`（不动 `.app` 的 `wb-closed`）。**768×1024 实测**：轮播期间抽屉确实打开（`#workbench.open=true`、`aria-expanded=true`），但 `wbClosed` 恒为 `true`、`#center` 被置 `inert`；轮播结束 `if (wb()) click(btnWbToggle)` 因 `wb()` 为 `false` 不关抽屉，导致抽屉盖在闸门画面上直到 1.6s 后 `resetDemo` 才关掉。另外 `'gate'` 轮播窄屏阈值是 `innerWidth < 600`（iframe 内宽），与主工作台移动端断点 `≤1023px` 不一致。
   - 定时器接管存在小窗口竞态：用户只在 `#btnReset` 上按下 `pointerdown`（尚未松开触发 `click`）时 `onUserTakeover` 显式 `return` 不停止导览，**实测按下后 650ms 导览仍在推进阶段**；而测试/脚本通过 `Runtime.evaluate` 调 `el.click()`（不派发 `pointerdown`）时不会触发接管。
3. **插入「分步高亮指引」最合适的挂点**：在 `src/ui/harness.js` 外层 IIFE 内、`boot()`（5319–5332）同一层新增独立引导模块（如 `initT113Guide()`），位于 `initT108Embed()` 旁边；若产品决定用新指引**替换** T-110 循环，也在这里收口替换 `initT108Embed` 的调用，**不要**塞进 `renderCollab` / `openCollab` / `focusGateAction` 等被红队按源码切片锁定的函数体内。遮罩/聚光/气泡节点一律挂在 **`document.body` 直属子节点**，通过 `getBoundingClientRect()` 只读跟踪目标位置，用 `outline` 环 + `clip-path` 挖洞遮罩实现（禁用 `box-shadow`），动作通过真实按钮 `.click()` 或模拟真实指针接管逻辑驱动。
4. **预算瓶颈比表面更紧，且「替换现有导览」本身腾不出多少空间**：
   - Harness 当前实测：`release/study-agent-harness.html` **925,908 B**（sha256 `58fdc3b73615154ca54b6f06e04c016a0a6b253572cd66880cd65f1a686ccf0f`）、gzip9 **222,479 B**。硬上限 `bytes ≤962,086`、`gzip9 ≤224,933` 未上调；另有「距硬上限余量 ≥1,536 B」守卫，故 **gzip9 有效收紧线 ≤223,397 B**，当前净余量确实只有 **918 B**（硬上限余量 2,454 B）。
   - 整段删除 `initT108Embed` 函数（压缩后 2,202 B）+ `boot()` 中的 `initT108Embed();` 调用，整包只省 **2,210 B 原始 / 707 B gzip9**！把 `harness.css` 末尾全部 `html.embed` CSS（1,457 B 压缩后）也删掉也只再省 **277 B gzip9**（而且这些 CSS 是 T-109 嵌入布局契约，不能删）。CSS 同体规则合并、rAF 样板抽取同样只能省几十字节 gzip9（gzip 字典已经压缩了重复文本）。
   - 真正能支撑新分步高亮层（含遮罩/气泡/上一步下一步跳过/键盘/重定位，预计新增 1.8–3.5 KB gzip9）的可行回收来自：**`scripts/build_harness.mjs` 打包期摇掉浏览器运行时不用的导出函数闭包**（不动磁盘上被哈希锁死的 `src/harness/*`、`src/ui/app.js` 文件，Node 单测照常 import 原文件）+ 删除 `harness.js` 内 3 个零调用死函数。本审计已实测：二者合并使整包 **925,908 → 917,275 B（省 8,633 B）**、**gzip9 222,479 → 220,464 B（省 2,015 B）**，距 223,397 收紧线余量从 **918 B 升至 2,933 B**，且该内存产物在真实 Chrome 跑通闸门、处理阻断、导出弹窗、只读回放一致与画布 6 边，`pageErrors=0`、storage=0。
5. **改造可写入的产品文件白名单非常窄**：`src/ui/app.js`、`src/ui/styles.css`、`src/ui/template.html` 以及整个 `src/harness/`（21 个文件）、`src/data/`（4 个文件）、`web/`（3 个文件）均被多组单测/红队哈希锁死（如 `static-forbidden-dirs-and-shared-ui-unchanged` P0）。因此**指引逻辑与样式只能主要落在 `src/ui/harness.js` 与 `src/ui/harness.css`**（或少量 `src/ui/harness-template.html` 静态骨架，但不能静态内嵌 `#collabPanel`/`#agentDetail` 面板本体）；打包摇树可改工程所有的 `scripts/build_harness.mjs`。任何重建都会改变 Harness 的 bytes/sha，进而触发红队 `tests/redteam/` 内硬编码的 EXPECT 指纹表（工程无权改红队脚本），**必须预留「红队 EXPECT 同步」任务卡与 PR 协同窗口**。
6. **样式新规则必须避开「T-111 画布新区块切片」禁项与精确卫生计数**：`tests/unit/t111-canvas.test.js` 把 `harness.css` 从 `.t103b-canvas{position:relative;display:grid` 起到文件末尾的全部内容视为一个切片，禁止出现 `linear-gradient`、`radial-gradient`、`backdrop-filter`、`999px`、`box-shadow`、`!important`、`<12px` 字号、`≥700` 字重；`t103c`/`t111` 红队还从 `'T-103B Agent 详情'` 注释起禁止 `999px`。把新样式追加在 `harness.css` 末尾**全部落在这些切片内**，所以气泡只能做扁平描边（`border:1px solid` + `outline`），不能有投影/毛玻璃/胶囊圆角。同时 `t112-type-scale.test.js` 断言 `duplicateSelectors === 479`、`overriddenDeclarations === 287` **精确相等**（新 CSS 若引入重复选择器或覆盖声明会直接红；即使靠合并旧重复选择器把计数降到 478/286，也同样会因不等于 479/287 而红，需同步更新该单测）。

---

## 1. T-110 自动导览循环的真实实现

### 1.1 入口、触发条件与初始化顺序

- **代码位置**：`src/ui/harness.js:5259–5318`（注释块 5259–5260 写明「T-108 同源内嵌实机演示（?embed=1）」，函数体 `function initT108Embed() { ... }` 在 **5261–5318**）。
- **启用条件**：`if (!/[?&]embed=1(?:&|$)/.test(location.search)) return;`（5262）。正则要求 `embed=1` 后跟 `&` 或字符串结尾：
  - `?embed=1`、`?embed=1&x=2` → 启用；
  - `?x=1&embed=1` → 启用；
  - `?embed=1#hash` → 正则 `(?:&|$)` 不含 `#`，**不启用**（hash 会跟在 `1` 后使正则失败）；
  - `?embed=1` 不带 `embed` 的普通 `/harness` 或 `file://` 直开 → 完全不启用（`t-111-canvas.md` 与 `t111-canvas.mjs` 正是靠不带 `embed=1` 打开避免导览污染 `idle` 基线）。
- **调用链与 T-100 惰性加载耦合**（关键）：
  - `release/study-agent-harness.html` 首屏同步脚本只有 `offlineLazyLoader()`（`scripts/build_harness.mjs:338–419` 生成，共 3,649 B），它把 `offline-app`（`app.js` + `src/harness/*` + 内联 `BUILT_IN_INPUTS` JSON）与 `offline-harness`（整个 `src/ui/harness.js`）作为 `type="text/plain"` 文本块保留。
  - `loadLazy()` 触发时机：首屏 `requestAnimationFrame` → `setTimeout(schedule, 0)` → `requestIdleCallback(loadLazy, { timeout: 300 })`（无 `requestIdleCallback` 则 `setTimeout(60)`）；或者**首次捕获到 `pointerdown` / `keydown` / `focusin` / `click` / `input` 任一事件立即同步注入执行**。
  - `loadLazy()` 先同步执行 `offline-app`（`app.js` 末尾 `init()` 同步 `bindEvents()` + `renderAll()`，把 `#streamInner` 静态欢迎壳替换为 `app.js` 渲染的 `#welcomeCard` / `#btnLoadDemo`），紧接着同步执行 `offline-harness` 外层 IIFE。
  - 外层 IIFE 末尾 `boot()`（`harness.js:5319–5332`）依次执行：`init()`（命令面板/帮助层初始化）、`initEnhancements()`、`initClaimJumpReveal()`、`initFindingDedupe()`、`initCopyPolish()`、`initT92ExportReplay()`、`initT93OfflineHarness()`、`initT95StateCopy()`、`t994Boot()`、`initT103Progressive()`、`initT103AgentCollab()`、最后 `initT108Embed()`（5331）。`boot` 触发时机：`document.readyState === 'loading'` 时监听 `DOMContentLoaded`，否则立即同步执行（内嵌 iframe 空闲注入时通常是立即执行）。
  - `initT108Embed` 自身**没有幂等守卫**（不像 `initT93OfflineHarness` 用 `t93.initialized || window.__studyAgentT93OfflineHarness`，也没有 `window.__...` 标记）。当前靠 `__harnessLazyReady` 只加载一次惰性块确保单次执行；若未来被二次手动调用，会重复绑定 6 组 document 级监听器并叠加定时器。

### 1.2 内部状态与 `data-tour` 状态机

内部闭包变量（5263）：`R = document.documentElement`、`T = []`（定时器句柄池）、`A = 0`（程序内合成点击标志）、`S = ''`（当前导览状态字符串）。

| 函数（行号） | 真实行为 |
|---|---|
| `setTour(s)` (5265) | 令 `S = s` 并写 `R.dataset.tour = s`（即 `<html data-tour="...">`）。 |
| `clr()` (5266) | 遍历 `T`，对每个句柄**同时调用 `clearTimeout(x)` 和 `clearInterval(x)`**（浏览器中两者通用，安全），然后 `T = []`。已触发但未从数组移除的旧句柄也会被一并清一遍（幂等无害）。 |
| `at(ms, fn)` (5267) | `T.push(setTimeout(fn, ms))`：所有一次性定时器都进 `T`，但**回调触发后句柄不会从 `T` 中剔除**（只增不减，直到下次 `clr()` 才清空）。 |
| `click(el)` (5268) | 若 `!el || el.disabled` 返回 `0`；否则 `A = 1` → `try { el.click(); } catch (e) {}` → `A = 0` → 返回 `1`。注意 `try/finally` 未使用：虽然 `el.click()` 同步派发的监听器异常在浏览器 DOM 规范下由浏览器捕获上报（不会让 `el.click()` 向调用方抛异常，所以 `A` 一般都能复位），但若未来换成非 DOM 的可抛异常调用，`A` 会卡在 `1`（此时应使用 `try/finally` 更稳）。 |
| `off()` (5269) | 仅当 `S !== 'idle'` 时 `setTour('idle')`（只改状态，**不清 `T`**）。 |
| `waiting()` (5270) | `!!byId('blockerSummary') && /等待人工/.test(statusChip.textContent)`。强依赖 T-95 文案改写（见 1.5）。 |
| `wb()` (5271) | `document.querySelector('.app')` 存在且**不含 `wb-closed` class**（只看桌面 `view.wbOpen` 映射类，不看移动端 `#workbench.open` / `mobileWbOpen`）。 |
| `stop()` (5272) | `clr()` + `setTour('idle')`：清掉全部已知定时器并置 `idle`，保留当前界面不动。 |
| `replay()` (5273) | `clr()` → `setTour('replay')` → `click(byId('btnReset'))`。`click` 内捕获监听会把 420ms 后的 `start` 重新放进 `T`（详见 1.4 时序）。 |

**实际状态迁移（代码事实）与文档口径对比**：

| 状态值（`html[data-tour]`） | 进入位置 | 停留/触发条件与动作 | 设计文档是否一致 |
|---|---|---|---|
| 无属性（`getAttribute` 为 `null`），`S=''` | `initT108Embed` 初始化至 `at(320, start)` 触发前 | 加 `html.embed` class，注册监听器，排入 320ms 后的 `start` | **不一致**：`design/t-110-qoder-tour.md` 与 `g3-landing-deploy.md:710` 写的是 `boot → run → …`，代码从未写 `'boot'` |
| `run` | `start()`（5294） | 先 `clr()`；点 `#btnLoadDemo`（失败则置 `idle` 返回）；立刻点 `#btnPause`；随后 `setInterval(720ms)` 每 720ms 点一次 `#btnStep` | 一致（逻辑上是自动运行→单步推进） |
| `gate`（首次） | `start()` 的 `iv` 检测到 `gateCard` 或 `blockerSummary` 且 `waiting()` 为真（5300），调 `tourAtGate()` | 停留 4,200ms 后执行 `step()` | 一致 |
| `wb-artifacts` → `wb-evidence` → `wb-gate` → `wb-trace` | `tourAtGate()` 内 `step()`（5288） | 仅 `innerWidth >= 600` 时 `tabs = ['artifacts','evidence','gate','trace']`；`i===0` 且 `!wb()` 先点 `#btnWbToggle` 开工作台；每次点对应 `[data-wb-tab]`，`setTour('wb-' + t)`，2,600ms 后下一步 | 一致（计数实测 6/7、12、3、41） |
| `gate`（复用，轮播后） | `step()` 走到 `i >= tabs.length`（5280–5283） | `if (wb()) click(btnWbToggle)` 尝试关工作台；`setTour('gate')`；排入 1,600ms 后检查 `S==='gate' && waiting()` 则 `replay()` | 名义路径一致（`… → wb-trace → gate → replay`），但状态值与「首停 gate」不可区分 |
| `replay` | `replay()`（5273） | 置 `replay` 后同步点 `#btnReset`；`#btnReset` 的 document 捕获监听负责排 420ms 后 `start()` | 一致 |
| `idle` | `stop()` 或 `off()` 或 `start()` 失败/步数耗尽兜底 | 表示导览停止，不再自动推进；此后只有再次点击 `#btnReset` 会重新排入 420ms `start` | 一致 |

**1440×1000 实测完整周期时间线**（直接打开 `/harness?embed=1`，通过 `Page.addScriptToEvaluateOnNewDocument` 从文档创建起监听 `<html>` 的 `data-tour` 属性，时间相对文档起点 `performance.now()`）：

| 实测时刻 t | `data-tour` | 当前选中 `.wb-tab`（textContent） | `#statusChip` 文本 |
|---:|---|---|---|
| 54 ms（DOMContentLoaded） | `null`（未设置） | — | — |
| 541 ms | `run` | `产物0/7` | `已暂停 · 阶段 1/7` |
| 5,582 ms | `gate` | `审稿闸门3` | `等待人工 · 3 项待处理` |
| 9,800 ms | `wb-artifacts` | `产物6/7` | `等待人工 · 3 项待处理` |
| 12,417 ms | `wb-evidence` | `证据与主张12` | `等待人工 · 3 项待处理` |
| 15,036 ms | `wb-gate` | `审稿闸门3` | `等待人工 · 3 项待处理` |
| 17,651 ms | `wb-trace` | `运行轨迹41` | `等待人工 · 3 项待处理` |
| 20,256 ms | `gate`（轮播后） | `运行轨迹41`（未切回 `gate`） | `等待人工 · 3 项待处理` |
| 21,908 ms | `replay` | `产物0/7`（`resetDemo` 同步重置） | `待运行` |
| 22,325 ms | `run`（下一轮） | `产物0/7` | `已暂停 · 阶段 1/7` |

- 单周期约 **21.8 秒**（22,325 − 541 = 21,784 ms）。
- 进入 `gate` 时工作台虽未打开（`wb-closed`），但选中标签已经是 `审稿闸门`——因为 `enterBlocked()`（`app.js:2537`）把 `view.wbTab` 设成了 `'gate'` 并在 `renderAll()` 里执行了 `renderWorkbench()`。轮播后回到 `'gate'` 时选中的仍是 `trace`，因为轮播结束只点了 `#btnWbToggle` 关抽屉、没有切回 `gate` 标签。

### 1.3 定时器与停止条件明细

1. **入口单次定时器**：`at(320, start)`（5317）进 `T`。
2. **运行期单步 `setInterval`**（5297–5303）：
   - 间隔固定 **720ms**；局部计数器 `n = 0`，同时句柄 `iv` 被 `T.push(iv)`（5303）收纳。
   - 每个 tick 判断顺序：
     - `if (byId('gateCard') || byId('blockerSummary'))`：先 `clearInterval(iv)`；若 `waiting()` 则 `setTour('gate'); tourAtGate()`，否则 `setTour('idle')`。
     - `else if (n++ > 7)`：`clearInterval(iv); setTour('idle')`（**注意此分支没有调 `stop()` 也没有额外 `clr()`**，不过 `iv` 本身已清，其他 `T` 中只剩早已执行过的旧句柄）。
     - `else click(byId('btnStep'))`：每次点击同步执行 `stepRun()`（`app.js:2786–2836`），点击后立即把 `uiPhase` 置回 `'paused'` 并 `renderAll()`。
   - **`#gateCard` 停止条件提前触发的细节**：`gateCardHTML()`（`app.js:1364–1365`）只看 `latestArtifact('review')` 是否存在。`advanceOneStep()`（`app.js:2556–2565`）在 `runNextStep()` 后若发现 `phaseDoneCountFrom(next) >= 6` 会**立刻多调一次 `runNextStep()`** 跨过 HUMAN_GATE 进入 `waiting_human`，因此在 `#btnStep` 正常路径下第 6 次点击就会直接到达 `waiting_human`（实测第 6 步在约 4.98s 完成阶段 6，第 7 个 tick 约 5.58s 扫到 `#gateCard`/`#blockerSummary` 并置 `gate`，间隔约 600ms 而不是整 720ms——实测 5,582 − 541 = 5,041ms 内含 6 个 720ms 间隔 + 第 7 个 tick 前置耗时/采样差，属正常 tick 对齐波动）。若运行时结构变化使 REVIEW 产物生成但未进入 `waiting_human`（比如未来 `runNextStep` 语义调整），`byId('gateCard')` 会**提前终止 interval**，靠 `waiting()` 为 false 落到 `idle` 停住（不会继续走完 7 阶段）。
3. **`tourAtGate()` 链式 `setTimeout`**（5274–5292）：
   - 入口守卫 `if (S !== 'gate' || !waiting()) { off(); return; }`。
   - 首步排 `at(4200, step)`（5291）。
   - `step()` 开头守卫 `if (S === 'idle' || !waiting()) { off(); return; }`（**只调 `off()` 不调 `clr()`**，但因为每次只排一个后续 `step`，链自然终止；`T` 数组里残留已执行句柄直到下次 `clr()`）。
   - 正常切换间隔 `at(2600, step)`（5289）；末段 `at(1600, ...)` 重演检查（5283）的回调内部有 `if (S === 'gate' && waiting()) replay()` 守卫。
4. **`start()` 的重入保护**：`start()` 首行即 `clr()`（5294），因此无论从哪里重入 `start`（420ms 重置触发、320ms 首触发），都会先清掉 `T` 中所有旧 interval/timeout，不会叠加两个导览 interval——只要所有定时器都经过 `at()`/`T.push` 登记。

### 1.4 点击/用户接管的处理与边界

接管监听（`harness.js:5305–5316`）全部绑在 `document` 上，**没有解绑函数**（单页 iframe 生命周期内常驻）：

- **捕获阶段 `pointerdown`**（`true`，5310）和 **`keydown` / `touchstart` / `wheel`**（`{ capture: true, passive: true }`，5311）→ `onUserTakeover(e)`：
  - `var t = e.target && e.target.closest ? e.target : 0;`
  - 若 `(t && t.closest('#btnReset')) || A` 则直接 `return`；否则 `stop()`（`clr()` + `data-tour="idle"`）。
  - 程序化 `el.click()` **不会派发 `pointerdown` / `touchstart`**，所以导览内部 `click()` 永远不会触发这四类接管；`A` 对它们属于双保险。
  - 注意 `keydown` 用了 `passive: true`：本函数不调用 `preventDefault()` 所以合法，不会报错；但 `keydown` 捕获监听是在 `t103bEscHook`（window 捕获，3996–4000）之后才冒泡/捕获到 document——若按 `Escape` 关闭详情，`window` 捕获先执行关闭，`document` 捕获仍会收到同一个事件（除非被 `stopPropagation`/`stopImmediatePropagation` 截断：`t103bEscHook` 在 window 上调用的是 `e.stopImmediatePropagation()`，会阻止后续 window/document 监听——即**打开详情弹窗时按 Escape 关弹窗不会触发导览接管**！这是一个真实的监听阶段/顺序后果：当焦点在 `document` 监听之前被 `window` 捕获的 `initOfflineKeyboard` / 命令面板 / 帮助层用 `stopPropagation()` 截断时，导览可能收不到 `keydown` 接管，只能靠后续自动步骤超时或 `!waiting()` 退出）。

- **捕获阶段 `click` 监听**（5312–5316，`document`，`true`）：
  - 若 `t.closest('#btnReset')`：**无条件** `clr(); at(420, start);`——不看 `A`，也不看当前是否 `idle`！
    - 推论 1：导览运行中或 `replay()` 内部点 `#btnReset`，都在捕获阶段排入 420ms 后的 `start`（此时 `S` 还是 `'replay'` 或原状态），随后 `#btnReset` 目标监听器（`app.js:3881`）同步执行 `resetDemo(true)` 把 UI 清空（420ms 后 `start` 再把 `S` 改为 `'run'`）。
    - 推论 2：**用户一旦手动点过 `#btnReset` 就永远恢复自动导览**——即使此前用户已经接管进入 `idle`，点一次「重置演示」也会在 420ms 后自动开跑。
  - 否则若 `!A && t.closest('#btnRun, #btnStep, #btnPause')` → `stop()`。这是给「没有 `pointerdown` 的程序化点击（例如测试里 `.click()`）点到运行控制按钮」兜底的：因为 `A=0` 且命中这三个按钮，也会停导览。
  - **注意兜底覆盖面有限**：程序化 `.click()` 点击 `#btnWbToggle`、`[data-wb-tab]`、`[data-gate-action]`、`#btnSummaryToggle`、`[data-export]`、`.agent-open`、`#btnCollabPanel` 都**不会**走上述 `stop()` 分支！它们之所以没打乱导览，靠的是其他机制：
    - 若点的是闸门决定并解决了全部阻断 → `waiting()` 变 false，下一次 `step()` / replay 定时器自检退出；
    - 若只解决了部分阻断（`waiting_human` 不变，剩余阻断仍 >0）→ `waiting()` 仍为 true，**若定时器尚未被 `clr()` 清掉，导览仍可能按原计划打开工作台轮播或重置**，与用户操作打架（见下方 `t108-embed` 竞态窗口分析）。

- **实测验证（真实 Chrome CDP）**：
  - 在 `gate` 状态对「接受修改」按钮用 `Input.dispatchMouseEvent`（真实 `mousePressed`+`mouseReleased`，含 `pointerdown`）点击：结果 `data-tour` 立即变 `idle`，决定生效（`statusChip` 变为 `等待人工 · 2 项待处理`），焦点落在下一个 `accept` 按钮（`focusGateNext`），2.6s 后仍为 `idle` 且无自动切页。
  - 仅对 `#btnReset` 派发 `pointerdown`（模拟用户按住重置按钮未松开）：派发后立即读 `data-tour` 仍为 `'run'`，等 650ms 后仍为 `'run'` 且状态已推进到 `已暂停 · 阶段 3/7`——**按住期间旧导览定时器继续运行**（若恰在 `wb-*` 或 `replay` 阶段，旧回调会先改一次界面再被随后的 `click` 清掉）。

### 1.5 与 `#stream` / `#statusChip` / `#stages` / `#agentList` 等 DOM 的真实耦合

**直接耦合（`initT108Embed` 函数体内直接读写的选择器）非常少**：

| DOM 目标 | 导览如何耦合 | 耦合性质与脆弱点 |
|---|---|---|
| `<html>`（`document.documentElement`） | `classList.add('embed')`（5264）、`dataset.tour = s`（5265） | `html.embed` 触发 `harness.css:12–17` 的全部内嵌紧凑样式；`data-tour` 无 CSS 消费，只供测试读取 |
| `#statusChip` | `waiting()` 读 `textContent` 匹配 `/等待人工/`（5270） | **字符串文案耦合**：`app.js` 原始文案是 `等你拍板 · N 项`（`app.js:684`），由 `initT95StateCopy()`（`harness.js:3441, 3566–3573`）在 MutationObserver 后用 `setTimeout(0)` 异步改成 `等待人工 · N 项待处理`。因此渲染完成后的一个宏任务内 `statusChip.textContent` 尚不含「等待人工」；对比之下 T-111 的 `statText()`（4030）做了 `.replace(/等你拍板/g, '等待人工')` 同步归一，而导览的 `waiting()` **没有做归一** |
| `#blockerSummary` | `waiting()` 判 `!!byId('blockerSummary')`；`start` interval 判 `byId('blockerSummary')`（5270, 5298） | `blockerSummaryHTML()`（`app.js:963–966`）仅在 `uiPhase === 'waiting_human' && openBlockers().length > 0` 时渲染。它是 `renderStream()` 拼在 `#streamInner` 最前面的节点，每次 `renderAll`/`renderStream` 都会被 `innerHTML` 重建 |
| `#gateCard` | 仅在 `start` interval 中判 `byId('gateCard')` 是否存在以停止单步（5298） | `gateCardHTML()`（`app.js:1365`）只要 `latestArtifact('review')` 存在就渲染，并在 `gateCard` 上渲染 `#gateTitle` 与三栏 `gateBoard`；导览**不点击 `#gateCard` 内部任何元素** |
| `.app`（`document.querySelector('.app')`） | `wb()` 判 `!classList.contains('wb-closed')`（5271） | 类名开关耦合；与 ≤1023px 移动端抽屉状态不一致（768 实测缺陷根因） |
| `#btnLoadDemo`、`#btnPause`、`#btnStep` | 通过 `click()` 触发真实点击（5295–5301） | 依赖 `app.js` `bindEvents`（3879–3881）与 `#btnLoadDemo` 的 `[data-load-demo]` 委托（3563）；`#btnStep.disabled` 由 `renderComposer()`（`app.js:2071`）控制（`waiting_human`/`ready` 时 `disabled=true`，导览 `click` 检查 `el.disabled` 返回 0） |
| `#btnReset` | `replay()` 点击、`#btnReset` 捕获 click 排 420ms `start`、`onUserTakeover` 排除 | 双重监听顺序依赖：`document` 捕获 click（先）排 `at(420, start)`，`#btnReset` 目标 listener（后）执行 `resetDemo` |
| `#btnWbToggle` | `tourAtGate` 开/关工作台（5279, 5281） | 桌面（≥1024px）切换 `view.wbOpen` ↔ `.app.wb-closed`；≤1023px 切换 `mobileWbOpen` ↔ `#workbench.open` + `#scrim.show` + `#center` `inert`（T-93） |
| `[data-wb-tab="artifacts/evidence/gate/trace"]` | `tourAtGate` 轮播点击（5286–5287） | `app.js` `renderWorkbench()` 每次把 `#wbTabs.innerHTML` 整体重建（`app.js:1699`）；导览每次 `querySelector` 现取，没缓存旧句柄，所以能点中新节点 |

**间接耦合（导览本身不直接读写，但新指引层会踩到）**：
- **`#stages`**：`app.js` `renderProgress()`（762）每次 `renderAll()` 都执行 `$('#stages').innerHTML = html`，把 7 个 `<li class="stage">` 整体换成新节点。同时 `initStageFocus()`（`harness.js:114–185`）观察 `#stages` 并把文案写进 `#stageNow`（`#stageNow` 在 `html.embed` 中因 `.progress-head{display:none}`（`harness.css:14`）**在 ≥600px 内嵌模式下隐藏**！新指引若要指向「当前阶段」，在 iframe ≥600px 时目标应选 `#stages .stage` 或 `.stages`/`#gateRail`，而不是隐藏的 `#stageNow`/`#progressText`）。
- **`#agentList`**：`app.js` `renderAgents()` 每次 `renderAll` 重建 `li.agent-row`；`initT103AgentCollab` 的 `wrapAgents()`（`harness.js:4803–4843`）把每行 `li` 的子节点包进新创建的 `<button class="agent-open" data-agent-open="...">`，并由 `#agentList` 上的 `MutationObserver({ childList: true })`（5234）驱动（`state.wrapping` 防止自身包裹动作再次触发自循环）。如果指引想高亮某个 Agent 行，目标应选 `.agent-open[data-agent-open="scout"]` 或 `li.agent-row`，且不能缓存节点引用跨步使用（`renderAgents` 会换掉 `li`）。另外 ≤1023px 侧栏可能是关闭的抽屉（`#sidebar` 无 `.open`），需先点 `#btnMobileAgents` 打开侧栏抽屉或改选其他可见目标。
- **`#stream` 与滚动**：`renderStream()`（`app.js:1466–1496`）每次执行 `inner.innerHTML = buildStreamHTML()`，并按 `view.scrollToGate`（滚到 `#gateCard` 顶减 sticky `#blockerSummary` 高与 8px）/ `keepScroll` / `uiPhase` 设置 `#stream.scrollTop`。`t103` 渐进披露 `applyStream()`（`harness.js:3894–3965`）再把非当前阶段卡片加上 `.t103-collapsed`（内部正文折叠为 `.t103-summary` 单行摘要），并给新激活分组加 `.t103-enter` 200ms（3945 `setTimeout` 移除 class，**未纳入任何外部清理池**）。

---

## 2. 演示会经过的各面板真实入口与生命周期

### 2.1 面板生命周期速查表

| 面板 | 真实 DOM 载体与创建时机 | 打开入口（真实函数 / 触发器） | 渲染/刷新驱动 | 关闭与销毁/隐藏行为 | 与指引层的相互影响 |
|---|---|---|---|---|---|
| 主对话流 / 7 阶段 / 状态芯片 | `#stream` > `#streamInner`（模板静态预置，`harness-template.html:75–80`）；`#stages`（模板静态 7 个 `li`）；`#statusChip` | 首屏 `app.init()`；`loadBuiltInDemo()` / `startOrResumeRun()` / `pauseRun()` / `stepRun()` → `renderAll()` | `renderAll()`（`app.js:2451–2462`）→ `renderTopbar`/`renderProgress`/`renderAlert`/`renderAgents`/`renderComposer`/`renderStream`/`renderWorkbench`/`syncLayout`/`renderExportModalIfOpen` | 无独立卸载；节点每次 `renderAll` 被 `innerHTML` 替换 | **严禁把气泡/标记挂在这些容器内部**；高亮只能外置或用独立 `outline` 环覆盖层按最新 `getBoundingClientRect()` 定位 |
| 协作画布（T-111） | 惰性创建：`ensureCollab()`（`harness.js:4741–4752`）首次打开时向 `document.body` 追加 `#collabPanel.t103b-overlay`（内含 `.t103b-scrim[data-t103b-close=collab]`、`#collabDialog.t103-panel.t103-collab[role=dialog][aria-modal=true]`、`#collabSummary`、`#collabGraph`、`#collabTimeline`）。`harness-template.html` 中**故意不含** `#collabPanel`（`static-collab-trigger-semantics` 断言模板无静态 `#collabPanel`） | 侧栏按钮 `#btnCollabPanel`（委托捕获 click 5170–5174，`state.panel === 'collab'` 时 toggle）；画布内/详情内 `data-t103b-action="collab"` 经 `runAction('collab')`（5077）；详情关闭时 `state.returnToCollab` 为真自动回跳（4885）。函数入口 `openCollab(opts)`（4892） | `openCollab` 先 `ensureCollab()` → `renderCollab()`（4477）→ `wrap.hidden = false` → `updateCollabSize()` → `scheduleDrawEdges()` → `state.panel = 'collab'` → `t93SetInert(#app, true, 't103b')` → `aria-expanded=true` 在 `#btnCollabPanel` → 焦点到 `#collabTitle`。实时更新靠 5 路触发：`window.resize`（5226）、多目标 `liveMo` MutationObserver（5240–5250，观察 `#stream, #statusChip, #stageNow, #stages, #agentList, #alertSlot` 的 childList/subtree/characterData/指定 attributes）、`scheduleDrawEdges()` 的 `edgeRaf`（rAF 去重，`state.panel === 'collab'` 才画） | `closeCollab(skipFocus)`（4922）：`wrap.hidden = true`（**DOM 保留不销毁**）、移除 `data-t103b-in`、解除 `#app` `t103b` inert、`state.panel = null`、`t103bEscHook = null`、恢复触发器焦点；`closeAny()` 供跳工作台/闸门时先关 | `renderCollab` 每次**重写 `collabSummary`/`collabGraph`/`collabTimeline` 三个 section 的 `innerHTML`**（含整个 `.t103b-canvas` 与 `#collabEdges` SVG），并重存/恢复 `dlg.scrollTop` 和按 `id` 或 `data-t103b-node-detail`/`data-t103b-artifact`/`data-t103b-action` 恢复对话框内焦点。因此**不能给画布节点持久挂 class 或 DOM 角标**；画布开着时任何引起 `#stream`/`#statusChip` 文本/类名变化的定时器动作都会触发 `liveMo` → `renderCollab()` 全量重绘 |
| `renderCollab` / `drawCollabEdges` / `scheduleDrawEdges` 专项 | `renderCollab` (4477–4513)、`drawCollabEdges` (4525–4584)、`scheduleDrawEdges` (4515–4523)、`edgeRaf` (4515) | 如上 | `renderCollab` 读 `readModel()`（DOM 反推模型：阶段 class、`statText()` 归一后的 `#statusChip`、tab `.cnt`、`.review-row`/`.gate-decision-item` 等）→ 渲染摘要/画布/时间线 → 恢复滚动与焦点 → **同步调一次 `drawCollabEdges(m)` 再调 `scheduleDrawEdges()`**。`drawCollabEdges(m)` 检查 `#collabPanel` 非 hidden、`.t103b-canvas` 与 `#collabEdges` 存在且 `clientWidth/clientHeight` 非 0 → 量 7 个节点 `getBoundingClientRect()`（相对 canvas padding box 偏移 `clientLeft/clientTop`）→ 按 `<768` 直线 `L`、同行 `|Δcy|<12` 贝塞尔 `C`、跨行单调 S 曲线生成 6 条 `path.t103b-edge` → `svg.setAttribute('viewBox',...)`、`svg.innerHTML = MK_DEFS + paths.join('')` → 更新 5 个 `.t103b-arrow` badge 的 `style.left/top` | `drawCollabEdges` 的 rAF 回调不检查面板 closed 之外的事；`edgeRaf` 句柄在 `closeCollab` 时**不会主动 `cancelAnimationFrame`**（回调里只判 `state.panel === 'collab'`，面板关了就空跑一次退出） | **4 色 marker/状态/产物 ID 均有精确静态断言**（见 §5），不要改 `MK_COLORS`、`EDGE_PFX`、`MK_DEFS` 模板；指引若强调某条边或某个节点，在外部覆盖层画 `outline` 环（`#collabPanel` z-index 为 100，见 §3.4 层级表） |
| Agent 详情 | 惰性创建：`ensureDetail()`（4728–4739）首次打开时向 `document.body` 追加 `#agentDetailScrim.t103b-scrim[data-t103b-close=detail]`（`hidden=true`）和 `<aside id="agentDetail" class="t103-panel t103-agent" role="dialog" aria-modal="false" aria-labelledby="agentDetailTitle" hidden>` | 侧栏 `.agent-open[data-agent-open=...]`（`wrapAgents()` 把 `li.agent-row` 包成按钮并做 roving tabindex：仅 `state.activeRole` 的 `tabIndex=0`）；点击在 document 捕获阶段处理（5162–5169，`Date.now() - state.keyOpenAt < 80` 防键盘 Enter 合成 click 双开，同一角色已开则 toggle 关）；键盘在 `#agentList` 监听 ArrowUp/ArrowDown 移动 roving、Enter/Space 打开（5124–5155，Enter/Space 设 `state.keyOpenAt = Date.now()`）；协作画布节点「查看详情」`[data-t103b-node-detail]`（5183–5190：先 `closeCollab(true)` 再 `openDetail(nr, btnCollabPanel, true)`，设 `returnToCollab=true`）。函数 `openDetail(role, trigger, fromCollab)`（4845） | `openDetail` 检查互斥：`state.panel !== 'detail'` 时若 `othersOpen()` 为 true **直接拒绝打开**；若当前是 `collab` 先 `closeCollab(true)` → 设 `state.panel='detail'`/`openRole`/`opener` → `renderDetail(false)`（4695，写 `panel.innerHTML` 五段：职责与边界/当前任务状态/真实产出/上下游交接/动作，保留 `panel.scrollTop` 与内部 `id` 焦点）→ `p.hidden=false` → `updateDetailChrome()`（4754：`innerWidth >= 1200` 为 `mode="rail"`、`aria-modal="false"`、scrim 隐藏、`#app` 不 inert；`<1200` 为 `mode="modal"`、`aria-modal="true"`、scrim 显示、`#app` 加 `inert`+`aria-hidden`）→ `updateAgentButtons()` → 挂 `t103bEscHook` → 焦点到 `#agentDetailTitle` | `closeDetail(skipRestore, skipReopen)`（4868）：`p.hidden=true`、scrim 隐藏、`t93SetInert(#app, false, 't103b')`、`t103bEscHook=null`；若 `returnToCollab && !skipRestore && !skipReopen` 则自动 `openCollab({focusNode: prevRole})` 回画布，否则回焦 opener（不可见则回退同角色 `.agent-open`）。实时更新：同一个 `liveMo` 在 `state.panel === 'detail'` 时调 `renderDetail(false)`（5243），另有 `#agentList` MO 触发 `wrapAgents`（5234）、`resize` 触发 `renderDetail(false)`（5228） | 详情开着时：`renderDetail(false)` 会在每次上游 DOM 变动（含我们自己改 `#wbPanel`/闸门状态）后整体重写 `panel.innerHTML`（已做 `prevFocusId` 恢复）；`liveMo` 观察的 6 个目标**刻意不包含** `#agentDetail` 与 `#collabPanel`（无反馈回路）。在 `<1200` modal 模式下 `#app` 整体 `inert` + `aria-hidden`——**指引气泡若放在 `#app` 内会失焦且读屏不可见** |
| 工作台四标签（产物 / 证据与主张 / 审稿闸门 / 运行轨迹） | 模板静态 `#workbench`（`<aside>`，`harness-template.html:109–123`），内含 `#wbResizer`、`#btnWbClose`、`#wbTabs[role=tablist]`（JS 填充）、`#wbPanel[role=tabpanel]`（JS 填充） | `#btnWbToggle` → `toggleWorkbench()`（`app.js:2399`）；`#btnWbClose` → `closeWorkbench()`；上下文自动开：`activateWbTab`/`selectClaim`/`data-goto-artifact`/`data-open-evidence`/`openWbForContext()`（`app.js:2421`）会强制开；Harness 层 `openWorkbench(tab, opts)`（`harness.js:4990–5035`，闭包内函数）通过真实 click `#btnWbToggle` 与 tab 按钮驱动 | `activateWbTab(tabId)`（`app.js:1647`）：设 `view.wbTab`、`keepScroll=true` → `renderWorkbench()`（1699 重写 `#wbTabs.innerHTML` 4 个按钮 `#wbtab-{id}`、重写 `#wbPanel.innerHTML` 对应页 HTML、`panel.scrollTop=0`）→ **`renderStream()`（重写 `#streamInner`！）** → `renderAgents()` → `openWbForContext()` → 焦点到新生成的 `#wbtab-{id}`。T-93 接管隔离与默认页签（`t93SyncOpenState`/`t93MaybeDefaultTab`）：初始/重置后 `pendingDefaultTab=true` 时默认页签会改成 `evidence`（除非 `openIntent==='entry'` 或进来已是非 artifacts 如 `enterBlocked` 设的 `gate`） | 关闭：`toggleWorkbench`/`closeWorkbench`（≤1023 只改 `mobileWbOpen` 与 `#workbench.open`，同时关抽屉 `#scrim` 与 `inert`；>1023 改 `view.wbOpen` 与 `.app.wb-closed`） | **切任意工作台标签都会连带重建 `#streamInner` 与 `#wbPanel` 和 `#wbTabs`**！在 `evidence` 页首次渲染还会跑 `t93EnsureClaimMapScanned()`（`harness.js:2809–2907`）：同步切到 `claims` 子页、循环点击 12 条 `.wb-claim` 采集反向映射再切回原 evidence 子页与恢复滚动/焦点，并在 `wasClosedBeforeScan` 时把被合成 click 打开的工作台重新关掉（代码内注释 A-02）。所以气泡 DOM 不能放进 `#wbPanel`，指引去 `evidence` 后也不要假设滚动位置/选中项没变（`renderWorkbench` 每次把 `panel.scrollTop` 重置为 0） |
| 人工闸门（流内卡 + 阻断摘要 + 固定条 + 工作台 gate 页） | `#streamInner` 内：`#blockerSummary`（`app.js:963`）、`#gateCard`（1364，`#gateTitle`、`.gate-board` 三栏 `.gate-col-claim`/`.gate-col-review`/`.gate-col-decision`，列容器 id `#gateColClaim`/`#gateColReview`/`#gateColDecision`）；`#alertSlot` 内 `.gate-fixed-bar` 或 `.alert`（`renderAlert` `app.js:799`）；`#gateRail` 进度轨下提示条（`renderProgress` 779–796） | 进入：阶段 06 REVIEW 完成 → `advanceOneStep()` 跨 HUMAN_GATE → `enterBlocked()`（`app.js:2532`）设 `uiPhase='waiting_human'`、`wbTab='gate'`、`expandedFinding` 首个阻断、`scrollToGate=true` → `renderAll()` → `focusGateEntry()` 聚焦 `#gateTitle`。跳转定位：点 `[data-goto-gate]` 或 `[data-goto-finding]` → `locateGate(findingId)`（`app.js:3113`）重渲染并滚到对应 finding、聚焦 `.finding-head`（**不强制打开工作台**）；Harness 固定条点击额外在 `setTimeout(0)` 聚焦可见 `[data-gate-action="accept"]`（`harness.js:249–267`） | 三栏 DOM 顺序由 `t93ReorderGateColumns()`（`harness.js:2012`）保持 `claim→review→decision`（视觉顺序在 ≤1023 由 CSS 控制：`app.js:1389` `isGateMedium()` 1024–1199 时把 decision HTML 排最前；`html.embed` 在 `<1024` 用 CSS `order:-1` 把 `.gate-col-decision` 视觉置顶）。处理阻断：`[data-gate-action="accept"]`（`app.js:3594–3635`）同步 `runtime.applyGateDecisions` → 若仍 `waiting_human` 则重渲染、`focusGateNext()` 聚焦下一剩余 blocker 的 accept；全部清完时 `next.status==='done'` → `uiPhase='ready'`、`uiPhase` 文案 `可定稿`（T-95 收口）。`rewrite`（手动改写）/`ignore`（写理由覆盖）→ 打开 `#gateForm`（`#gateText` + `#gateConfirm[data-gate-confirm]`，`updateGateConfirmState` 确保理由空/`trim` 空时 `#gateConfirm.disabled=true`，`#gateHint` 提示；`Ctrl/⌘+Enter` 快捷键在 textarea 聚焦或 gate 区域内可触发 `btn.click()`，见 `app.js:3871` 与 `harness.js:66` `initOfflineKeyboard`） | 离开：最后一条阻断处理后 `blockerSummary` 消失（`blockers.length===0` 返回空串），出现 `#finalizeCard`（`uiPhase==='ready' || 'done'` 时渲染，`app.js:1396–1432`）。在 `html.embed` 下 `.gate-fixed-bar` 与 `#toast` **CSS 恒隐藏**（`html.embed .gate-fixed-bar,html.embed #toast{display:none}`），`#blockerSummary` 默认 `.collapsed` 且 `.bs-list{display:none}`（展开靠 `#btnSummaryToggle[data-toggle-summary]` 切 `view.mobileSummaryOpen`，高 ≤40px 契约） | **覆盖理由/手动改写表单高度与可见性有红队断言**（`embed-rewrite-form-visible`）；若指引加全屏遮罩拦截 `pointerdown` 且自身未正确处理，会挡住用户在输入框填理由。另外 `initT95StateCopy` 把 `statusChip` 的 `等你拍板` 异步改写为 `等待人工`，任何「等待人工」文本判断都要做归一化或读 `#blockerSummary`/`.stage.waiting` |
| 导出弹窗 | 模板静态空壳 `<div class="modal-backdrop" id="exportModal" hidden>`（`harness-template.html:127`），内容完全由 JS 填充 | 真实入口：`openExportModal(kind, triggerEl)`（`app.js:2845`）。触发器：`#btnRun`（`uiPhase==='ready'` 时文案 `定稿并导出`，`startOrResumeRun` 调 `openExportModal('run', btnRun)`）、`#finalizeCard [data-export]`、`#alertSlot [data-export]`、命令面板 `export` 项、`runAction('export')` | `openExportModal` 前置守卫：`if (snap()?.status !== 'done' || openBlockers().length > 0)` → toast `'仍有阻断项未处理，暂不能定稿导出'` 并 return。通过后 `view.runtime.exportRun()`（同步生成 bundle/markdown/trace），设 `exportData`、`finalizedUi=true`、`uiPhase='done'`、`modalOpen=true`、`modalTrigger` → `renderAll()`（副作用：**`uiPhase` 变成 `'done'`，`statusChip` 变 `'已完成'`，`#statusChip` 不再匹配 `等待人工`**）→ `renderExportModalIfOpen()` 先填基础 HTML 并 `hidden=false`、聚焦 `#btnCloseModal` → `syncModalBackgroundIsolation()`（`app.js:2276` 给 `#app` 与 `.skip-link` 加 `inert`+`aria-hidden`）→ `MutationObserver`（`t92.modalObserver` 观察 `hidden`/childList）触发 `t92SyncExportModal` → `t92EnhanceExportModal` → `t92RenderExportModal`（`harness.js:1022–1113`）**第二次重写 `modal.innerHTML`** 为增强版（`data-harness-enhanced="1"`、`#exportScopeSummary`、三文件 sha256、`[data-copy-hash]`、`#btnTogglePreview`/`#exportPreview`、`#exportDownloadError`），并把焦点放回 `#btnCloseModal`（fresh）或之前的 copy 按钮 | 关闭：`closeExportModal()`（`app.js:2967`）：`view.modalOpen=false`、`hidden=true`、`innerHTML=''`、`syncModalBackgroundIsolation()` 解除 inert、焦点回 `#alertSlot [data-export]` 或 `#finalizeCard [data-export]`（按 `modalTriggerKind`）或 `prior` 或 `#btnRun`。Esc 由 `app.js` keydown（3857）关闭（T-93 的 Esc 监听见到 `exportModal` 非 hidden 主动让行，`t93` 3388 跳过 Tab 陷阱；T-92 错误态时由 `t92` 1522 优先处理错误框 Esc/Tab 陷阱）。点击 `#exportModal` 自身背景（`e.target.id === 'exportModal'`）也关闭 | 导出弹窗打开时：`#app` **inert**，工作台/闸门/侧栏都不可交互，`othersOpen()` 为 true 会阻止 `openCollab`/`openDetail`；T-92 `t92RenderExportModal` 会整体替换 `modal.innerHTML`（复制哈希等操作后也会重渲染弹窗以刷新状态——见 `t92CopyHash` 相关刷新），气泡不能挂在弹窗内部指望不被重建 |
| 下载文件 | 无独立面板；`t92OfflineDownload(name)`（`harness.js:1357–1379`）在捕获阶段拦截 `#exportModal [data-download]`（`e.preventDefault(); e.stopPropagation()`） | 点击 `data-download="research-dossier.md" / "run-bundle.json" / "trace.jsonl"` | 用 `t92.exportData.files[name]` 内容 `new Blob` + `URL.createObjectURL` + 临时隐藏 `<a download>` 点击下载，**`setTimeout(0)` 里 remove `<a>` 并 `URL.revokeObjectURL(url)`**；成功显示 `t92ShowHarnessToast`（复用 `#toast`，在 `html.embed` 下 toast 被 CSS 隐藏！失败时显示弹窗内 `#exportDownloadError[role=alert]` 而非静默）。注意 `#exportModal` 内共有 **6 个** `[data-download]` 按钮（`.manifest` 每行 1 个 + `.modal-foot` 3 个），选择器要精确到 `.modal-foot` 或 `.manifest` | 失败分支：若导出前未就绪或准备抛错，`t92` 有 `t92CheckExportFailure`（1271，捕获 `[data-export]` click 后 `setTimeout(0)` 检查并渲染 `data-harness-export-error` 错误态，不伪造成功） | 在自动演示中**不要主动触发浏览器文件下载**（会留下下载行为与红点/toast 差异）；指引介绍导出时用 `outline` 高亮按钮、讲清产物即可，是否点开弹窗需配合「下一步」关闭弹窗 |
| 回放（工作台产物页回放块 + trace 页回放 + 时间线） | 两处 UI：① 产物页顶部 `#wbReplayBox`（`t92InjectReplayBox` `harness.js:727–812` 动态插入为 `#wbPanel.firstChild`；非 idle 时存在，idle 时 `remove()`；含「回放记录（只读）」、`#wbReplayResultArtifacts[role=status]`、`[data-replay="artifacts"]` 按钮与三个 `[data-harness-locate]` 定位按钮；`t994Inject` 还会往里追加 `[data-t994-replay-toggle]` 与 `#wbReplayDetailOffline` 详情块）；② trace 页底部 `.replay-box`（`app.js:2017` 内建 `<button data-replay="1">`） | 点击 `[data-replay]` → `app.js` 冒泡委托 `runReplay()`（`app.js:3013`）；T-92 bubble 阶段 document click 监听（`harness.js:1498–1519`）随后 `setTimeout(40)` 恢复按钮焦点并 announce「回放已完成」 | `runReplay()`：`uiPhase==='running'` 直接 return；新建独立 runtime `rt.run()`，把原 `decisions` 回放 `applyGateDecisions` 后 `compareRuns` 对比规范化产物 hash 与事件序列；结果写 `view.replayResult` → **`renderWorkbench()`（只重渲染工作台，不重渲染 `#streamInner`）** → toast 结果。T-92 `t92RefreshWorkbench`（1401）在 `artifacts` tab 时也会重填 `#wbReplayBox`（带 `data-sig` 去重避免死循环，见下） | 只读：明确不修改当前 `view.runtime`、不修改当前决定/草稿/导出；重置/新运行后 `resetDemo` 清空 `replayResult` 并因 trace 事件为 0 移除 `#wbReplayBox`。若回放时不在 `artifacts` 而在 `trace`，看到的是 `.replay-box` 内结果文本而非 `#wbReplayBox` | `t92RefreshWorkbench` 有 `t92.refreshing` 重入标志、`t92.suppress` 抑制标志与 `data-sig` 字符串比对三重防回路（参考它的防自激写法）；在 `trace` 页打开时 `#wbReplayBox` 不在 DOM（它只在 `tab==='artifacts'` 被 `t92RefreshWorkbench` 注入），指引高亮回放按钮要先确保切到 `artifacts`（或选 trace 页 `.replay-box [data-replay]`） |

### 2.2 弹层互斥与 `inert` / Esc / 焦点规则（指引层必须服从的现状）

1. **`othersOpen()`（`harness.js:4038–4052`）**：检测 `#harnessPalette`、`#harnessHelp`、`#exportModal`、`#newModal` 以及**所有 `.modal-backdrop`** 类元素是否可见（非 hidden、display/visibility 非 none、宽高 >0）。`openDetail` 和 `openCollab` 在打开前都会检查它。
   - **教训**：新指引的遮罩或气泡容器**绝不能复用 `.modal-backdrop`、`.hp-backdrop`、`.t103b-scrim` class 或上述 id**，否则会导致后续 `openCollab`/`openDetail` 静默拒绝打开（互斥检查把它当成已打开的模态框），或者触发 `#scrim`/错误关闭逻辑。请用独立前缀（如 `id="t113Guide"`、`class="t113g-*"`）。
   - `t103c` 有 `single-overlay-collab-blocks-palette-${tag}` / `single-overlay-detail-blocks-palette-${tag}` 等互斥测试，若指引层用了命令面板的 class 会误伤这类计数。
2. **多套 `inert` 标记键并存**：
   - `app.js` `syncModalBackgroundIsolation()` 直接对 `#app` 用裸 `inert` / `aria-hidden`（导出/新建弹窗）。
   - T-93 `t93SetInert(el, on, key)`（`harness.js:1809`）用 `data-t93-inert-${key}` 和 `data-t93-aria-${key}` 记账（key 有 `'center'`、`'sidebar'`、`'wb'`），在 overlay/drawer 工作台打开时把 **`#center`**（内含 `#statusChip`、`#stages`、`#stream`、`#composer` 控制区）设为 inert！
   - T-103B `updateDetailChrome` / `openCollab` 用 `t93SetInert(byId('app'), ..., 't103b')` 对 **`#app`** 整体设 inert。
   - **后果**：当工作台是覆盖/抽屉模式（≤1199px 或 overlay 态）时 `#center` inert；当 Agent 详情 modal（<1200px）或协作画布打开时 `#app` inert。即使不用 DOM 属性拦截（`.click()` 不受 `inert` 影响！**注意：程序化 `el.click()` 在 Chrome 中不受祖先 `inert` 阻挡，照样触发监听器**），**真实用户点击和键盘焦点会被 inert 挡住**，且聚焦 inert 子树内的目标会失败回落到 `BODY`。指引若在高亮工作台页签时把焦点移到 `#stream` 内的闸门按钮，在抽屉打开态会失焦失败——必须先关工作台抽屉或改用可见容器内目标。
3. **现有焦点陷阱会拦截 Tab（和 Shift+Tab）**：
   - `app.js:3838–3855`：export/new modal 打开、`isMobile()` 下 `mobileWbOpen`/`mobileAgentsOpen` 时 `trapTabKey`。
   - `harness.js:3386–3391`（T-93 捕获 keydown）：workbench `mode === 'overlay' || 'drawer'` 且其他弹窗未开时 `t93TrapTab` 并 `e.stopPropagation()`。
   - `harness.js:5213–5224`（T-103B 捕获 keydown）：`state.panel==='detail'` 且 `data-t103b-mode==='modal'` 或 `state.panel==='collab'` 时 `trapTab(ev, ...)` + `ev.stopPropagation()`。
   - 命令面板/帮助层自身也有 Tab 陷阱（line 66 `initOfflineHelp` / `init` 内部）。
   - 因此指引气泡若有自己的「上一步 / 下一步 / 跳过」可聚焦按钮，**不能在 modal/overlay 抽屉打开时靠普通 Tab 顺序进入气泡**（焦点会被困在模态框内）。要么气泡自身不抢焦点（`tabindex="-1"` + 非 modal 模式用快捷键 `→`/`←`/`Esc` 切换），要么把气泡纳入焦点管理并在打开 modal 类面板的步骤明确设计焦点归还。切勿用全局 `keydown` 拦截 `Tab` 并 `preventDefault` 去强夺焦点，那会直接撞坏上述所有焦点陷阱测试（`collab-focus-trap`、`overlay-tab-trap`、`t93TrapTab` 等）。

---

## 3. 插入「分步高亮指引」的挂点、复用资产与风险点

### 3.1 代码挂点推荐（按优先级）

**推荐方案 A（首选）：外层 IIFE 独立模块 + `boot()` 注册 + `document.body` 直属 UI 层**

- **挂在哪里**：在 `src/ui/harness.js` 的 `initT108Embed()` 之后（5318 行后）新增 `function initT113Guide() { ... }`，在 `boot()`（5319–5332）末尾调用 `initT113Guide();`（紧挨 `initT108Embed()`）。
- **为什么放这一层**：
  1. 与所有现有增强模块（`initT92ExportReplay`、`initT93OfflineHarness`、`initT103Progressive` 等）平级，直接共享外层 IIFE 内工具函数：`byId`、`qsa`、`escOffT92`、`t93Announce`（1659）、`t93FocusEl`（1674）、`t93IsVisible`（1679）、`t93SetInert`（1809）等。
  2. **避开红队/单测的函数体源码切片锁**：`tests/unit/t111-canvas.test.js` 与 `tests/redteam/t111-canvas.mjs`（`extractFunctionBody`）会截取 `renderCollab`→`outputHTML` 区间、`openCollab`→`closeCollab` 区间、`syncViewport`→`updateAgentButtons` 区间、`focusGateAction`→`runAction` 区间做字符串/顺序断言。独立函数完全不动这些区间，零静态切片冲突。
  3. **如何驱动面板动作**（因为 `openCollab`/`openDetail`/`openWorkbench`/`runGate` 都是 `initT103AgentCollab` 的闭包私有函数，`initT113Guide` 在外面调不到它们，要么真实点击 DOM 触发它们，要么改挂点）：
     - 工作台开关/四标签：点 `#btnWbToggle`（或 `#btnWbClose`）与 `#wbTabs [data-wb-tab="..."]`（和 T-110 一样），或元素不可见/需要精确参数时点击 `[data-t103b-action]` / `[data-goto-artifact]` 等真实入口。
     - 协作画布：点 `#btnCollabPanel`（打开/关闭 toggle）或 `#collabClose` / `[data-t103b-close="collab"]` 关闭。
     - Agent 详情：点 `.agent-open[data-agent-open="scout"]`（窄屏先开 `#btnMobileAgents` 侧栏抽屉）或点协作画布内的 `[data-t103b-node-detail="scout"]`；关闭点 `#agentDetailClose` 或按 Escape（调 `t103bEscHook`）。
     - 闸门定位：点 `#blockerSummary .bs-item[data-goto-finding]` 或 `#alertSlot [data-goto-gate]`（`html.embed` 下固定条 CSS 隐藏但 `.click()` 依然能触发；若要真实可见性优先点 `#blockerSummary` 内的项或先展开摘要）。不要自写滚动覆盖 `locateGate` 的计算，它已处理 sticky 摘要偏移。

**备选方案 B（需要内层 `openWorkbench`/`readModel`/`openCollab` 能力时）**：在 `initT103AgentCollab` 内部仅暴露一个最小只读桥接（例如挂 `window.__t113PanelBridge = { openWorkbench, closeAny, ... }`）供 `initT113Guide` 调用。但这会扩大全局面并触碰 `initT103AgentCollab` 内部区域，且 `t103c` 的 `noStorage` / 内部变量命名静态检查多，**非必要不采用**。DOM 真实点击路线已被 T-110 证明完全够用。

**与现有 `initT108Embed` 的关系（二选一，不能两套自动机同时跑）**：
- 若新指引要**接管**自动演示：保留 `html.embed` 布局类与 `waiting`/接管监听中仍需要的部分，把自动推进权交给新指引单一调度器；绝不能让 `initT108Embed` 的 `at(320, start)` 和新指引同时点 `#btnLoadDemo` / `#btnStep`（双倍单步、`btnPause` 状态互踩、工作台反复开关）。
- 若新指引只是**用户主动开启的说明层**（非 `?embed=1` 自动循环）：那它与 T-110 互斥——`initT108Embed` 仅 `embed=1` 运行，非 embed 打开完整 `/harness` 时没有 T-110 干扰；若希望在 `embed=1` 里也提供手动「上一步/下一步/跳过」的分步指引，则必须在启动指引时调用显式停止逻辑清掉 T-110 的 `T` 定时器（仅把 `<html data-tour>` 改成 `'idle'` **不会停止定时器**，因为代码里判断状态用的是 `S` 闭包变量和定时器句柄池 `T`，外部改 DOM 属性无法让 `S` 或 `T` 变化！这是新指引改造时最容易犯的一个错误：`html.dataset.tour = 'idle'` 只是改了外观属性，`initT108Embed` 内部的 `S` 与 `T` 毫发无损、照常运行）。

### 3.2 可复用的函数与样式资产（附精确位置与约束）

**可复用 JS 函数 / 逻辑模式（外层 IIFE 可直接调用或借鉴）**：

| 资产 | 位置 | 可复用点与注意 |
|---|---|---|
| `byId(id)`、`qsa(sel)` | `harness.js:8–9` | `qsa` 内置 `try/catch` 返回数组，异常安全 |
| `t93FocusEl(el)` | 1674 | 内置 `try { el.focus({preventScroll:true}) }` 容错聚焦 |
| `t93IsVisible(el)` | 1679 | 判断元素是否可见（指引选目标前先过滤，不可见目标不要硬聚光） |
| `t93Announce(text)` / `announceOffT92(text)` | 1659 / 499 | 通过 aria-live 区域播报步骤变化（复用播报比自建 aria-live 节点少改 DOM，但要确认对应 live 节点在 embed 下不被 CSS 隐藏——`#routeAnnounce`/`.sr-only` 是视觉隐藏非 `display:none`，可用） |
| `escOffT92(s)` | 430 | HTML 转义，拼接气泡 HTML 时用 |
| `statText()`（闭包内模式） | 4030 | 内部逻辑仅 1 行：`txt(el).replace(/等你拍板/g, '等待人工')`。新指引判断闸门状态时应复制这种**同步归一**思路（或直接读 `!!byId('blockerSummary')` + `#stages .stage.waiting`），不要照抄 `waiting()` 裸读未归一文本 |
| `t92OfflineLocateEvidence(id)` / `t92OfflineLocate(kind)` | 863–905 / 906–967 | 证据/主张/轨迹定位：内部切页签、调子页签、加 `.harness-ref-highlight` / `.is-crosslink-target`、`scrollIntoView({block:'nearest'})`、聚焦，并用 `t92.highlightTimer`（1600ms，先 clear 再 set）定时移除类。**局限**：它强绑证据/轨迹定位语义，会做面板内 `scrollTop` 调整与 focus；通用步骤指引不宜直接拿它当通用高亮器（会意外切走当前步骤），但可以复用其「容器内可见性检查 + `scrollIntoView` + 限时移除高亮类」的写法 |
| `openWorkbench` / `focusGateAction` / `closeMobileDrawerIfOpen`（模式参考） | 4990 / 5055 / 5047 | `closeMobileDrawerIfOpen()` 的逻辑（检测 `#sidebar.open` 且 `innerWidth<=1023` 时点 `#btnSideClose` 解除 inert）非常值得指引在跨区跳转时复用——直接调用需在同一闭包或复制这 5 行逻辑 |
| `t93` 防自激旗标模式 | `t93.internalClick`（3267, 2641）、`t93.suppressOpenSync`（1957, 1980）、`t93.scanning`（2829）、`t92.suppress` / `t92.refreshing`（1402） | 如果指引主动调用 `.click()` 打开工作台、选证据子页，**务必在指引闭包里维护自己的 `selfDriving` 旗标**，在捕获监听里对 `selfDriving` 期间的合成 click 不计入「用户接管」、也不重复触发步骤推进（避免新指引自己的「下一步」点击被自己的 document click 监听当成用户点击而反复跳步） |

**可复用 CSS tokens / 类 / 规则**：

| 资产 | 位置与内容 | 使用建议 |
|---|---|---|
| T-112 字号/行高/字重变量 | `harness.css:1` `:root`：`--fs-meta:12px`、`--fs-body:13px`、`--fs-secondary:13px`、`--fs-subtitle:14px`、`--fs-title:16px`；`--lh-meta:1.4`、`--lh-body:1.45` 等；`--fw-regular:400`、`--fw-medium:500`、`--fw-semibold:600` | 气泡标题用 `font-size:var(--fs-subtitle);font-weight:var(--fw-semibold);line-height:var(--lh-subtitle)`，正文 `var(--fs-body)`/`var(--lh-body)`，计数徽标 `var(--fs-meta)`。**不要**自写 `font-size:12px` 字面量凑数虽能过（12px 合规），优先用 `var(--fs-*)`；严禁 `12.5px`/`15px`/`11px`/`bold`/`700` |
| 颜色与边框 tokens | `--text:#18181B`、`--text-2:#3F3F46`、`--muted:#71717A`、`--surface:#FFFFFF`、`--surface-2:#FAFAFA`、`--border:#E4E4E7`、`--border-strong:#D4D4D8`、`--primary:#18181B`（Harness 内 primary 是近黑，不是蓝！）、`--ok:#0B5E58`、`--warn:#92400E`、`--danger:#B91C1C`；`--radius:10px`、`--radius-sm:8px`、`--radius-xs:6px` | 复用这些 token 自动符合 v3 扁平单色体系。聚光描边建议 `--primary`（#18181B）或 `--ok`（#0B5E58），不要用蓝紫渐变 |
| `--shadow-xs/sm/md` 在 Harness 中**全部是 `none`** | `harness.css:1` `:root` | Harness 视觉体系本身无阴影，加上 `t111` 切片禁 `box-shadow`，气泡阴影**不要用**，用 `border:1px solid var(--border-strong)` 或 `outline` |
| `.harness-ref-highlight` / `.is-crosslink-target` | `harness.css:1`：`.harness-ref-highlight{outline:2px solid #18181B;outline-offset:2px;border-radius:8px}`、`.is-crosslink-target{background:#F4F4F5;outline:2px solid #18181B;outline-offset:2px}` | **可参考其 `outline:2px solid #18181B;outline-offset:2px` 语言**。不建议直接给目标元素加这两个 class 当持久高亮（理由见下：目标父容器每次 `renderAll` 重建 innerHTML，类会丢失，且 `.is-crosslink-target` 带背景色会改卡片视觉）。更稳的做法是用一个 `position:fixed;pointer-events:none` 的外置聚光环 `div`，按目标 `getBoundingClientRect()` 设置 `left/top/width/height` 和同样式 `outline`（外置 div 不会被 `innerHTML` 抹掉） |
| `.scrim`（`#scrim`） | `styles.css:802`（`z-index:50;background:rgba(16,24,40,.36)`），`harness.js:3348–3356` 在 overlay 模式点 `#scrim` 会触发关工作台 | **不要复用 `#scrim` 当指引遮罩**：它受 `app.js syncLayout`（`classList.toggle('show', anyOverlay)`）和 T-93 MutationObserver（`harness.js:3407–3417`）双重自动增删 `show` 类，你加上 `.show` 会被它们在下一次布局同步时抹掉，或者反过来你动它触发抽屉关闭 |
| `.modal-backdrop` / `.hp-backdrop` / `.t103b-scrim` | `styles.css:713`（z=100）/ `harness.css:1`（z=260 / z=80） | 仅作 z-index 层级参照，**禁止直接复用 class**（触发 `othersOpen()` 与 `.modal-backdrop` 互斥判断、Esc/Tab 陷阱误判） |
| `prefers-reduced-motion` | `harness.css` 末尾已有全局 `@media (prefers-reduced-motion:reduce){...animation:none!important;transition:none!important;scroll-behavior:auto!important...}` | 新指引定位不要用长时间 transition 动画位移（全局已把动画时长清零但仍建议定位直接无过渡），滚动定位用 `scrollIntoView({block:'nearest'})`（若 `reduced-motion` 应避免 `behavior:'smooth'`，用 `'auto'`），并保留 `static-css-v3-banned-patterns-and-reduced-motion` 要求的原媒体查询字符串不动 |

### 3.3 重入、观察器回路与定时器泄漏风险清单（按严重度排序）

**A. 高概率直接踩中的重入 / 自激回路**

1. **T-95 全局文本改写器对新增气泡 DOM 的处理与 `MutationObserver` 放大**
   - `initT95StateCopy()`（`harness.js:3561–3578`）用 MutationObserver 观察 **`document.body` 全子树**（`childList:true, subtree:true, characterData:true, attributes:true, attributeFilter:['title','aria-label','aria-description','aria-valuetext']`），任何变动都 `setTimeout(0)` 执行一次 `t95Apply(document.body, 1)`（3559 还无条件 `stream.setAttribute('aria-busy', ...)`）。
   - `t95Apply`（3491–3560）会：
     - 遍历气泡内所有文本节点跑 `T95_TEXT_MAP`（把 `weak`→`证据较弱`、`needs_evidence`→`需补证据`、`FINALIZE`→`定稿与导出`、`HUMAN_GATE`→`人工闸门`、`seq N`→`第 N 条` 等）。**气泡文案若含这些词会被改写**（通常一次收敛，不会无限循环，因为 `nv !== src` 才写回；但如果指引逻辑每帧又把它写回原字符串，就会形成「指引写 DOM → T-95 定时器改回 → 指引 MutationObserver 又重写」的乒乓回路）。
     - 对 `button, a[href], [role="button"], [role="tab"], summary` 内的文本和 `aria-label` 跑 `t96OrdinalizeA11y`：把 `clm-011`→`主张 11`、`ev-004`→`证据卡 4`、`fnd-003`→`审稿发现 3`（14–21, 23–46）。**气泡按钮的 label/aria-label 不要放 `ev-xxx` 原 ID**。
     - 给 `#taskTitle, #stageNow, #progressText, #statusChip, #taskMeta, #gateRail, .a-meta` 等补 `title` 属性（3538–3552，`title` 恰在 MO 的 attributeFilter 中，靠 `getAttribute('title') !== txt` 判断避免重复写）。
   - `t103d-redteam-fixes.test.js:16` 用 `js.includes("var t95SkipSel = '#agentDetail,#collabPanel'")` 锁死了该变量原字符串。因此**不要改 `t95SkipSel` 那一行**；若确需豁免气泡文案，在 `t95Apply` 内另加独立判断 `if (p.closest && p.closest('#t113Guide')) return;`（保持 `p.closest(t95SkipSel)` 原代码行也在），或者更简单：气泡文案用纯中文、避开枚举英文词与 `xx-123` 编号，让它本来就没有任何改写命中。
2. **`renderStream` / `renderWorkbench` / `renderDetail` / `renderCollab` 的 innerHTML 重建冲掉指引挂载点**
   - 每次 `activateWbTab` 会同时重建 `#wbTabs`、`#wbPanel` **和 `#streamInner`**；每次闸门决定（`accept` / `confirm`）也 `renderAll()` 重建 `#streamInner`；详情/画布开着时 `liveMo` 在任意 `#stream`/`#statusChip` 变动后同步 `renderDetail(false)` / `renderCollab()` 重写其内部 HTML。
   - **后果**：如果把步骤高亮 class（如 `.t113-focus`）加在 `#gateCard`、`#stages .stage`、`.agent-row` 或某个画布节点上，下一步动作刚执行完它就消失了，必须每次重算重挂；如果直接挂气泡 DOM 在那些容器里，会被立刻销毁，并在销毁时触发 `MutationObserver`（指引若监听目标 subtree 来重定位会收到「节点已移除」风暴）。
   - **正确做法**：指引 UI（遮罩、聚光环、气泡）全部放 `document.body` 直属独立容器，定位用 `requestAnimationFrame` 节流读目标 `getBoundingClientRect()`，不依赖在目标元素上持久保留 class。
3. **程序 `.click()` 驱动步骤 → 同步多轮 `renderAll` + 微任务/宏任务风暴 → 指引「下一步」监听误判为重入**
   - 一次 `activateWbTab` 内 `renderStream()` + `renderWorkbench()` + `openWbForContext()` 会产生大量 DOM childList/attribute 变动，排队触发十余个现有 MutationObserver（T-95 body MO、T-92 `panelObserver`/`workbenchObserver`/`tabsObserver`、`t93` 的 `wbPanel`/`wbTabs`/`streamInner`/`app`/`wb` 5 个 MO、`t103` `#streamInner` MO、`liveMo`、T-111 详情 `liveMo`、命令面板 `#stream` MO（line 66，`hp` 打开时才处理）等），随后 rAF（`t93.panelRaf`、`t92ScheduleRefresh`、`scheduleParse`、`edgeRaf`、`schedule`）在同一帧批量执行，`t93ScheduleEnhance` → `t93EnhancePanelNow` 又会再插入/移动工具栏、重排 `#evCardList`、（首次进 evidence 时）同步点击 14+ 次 claim 按钮扫描映射（每次点击都同步跑一遍 `renderWorkbench`）。
   - **指引自身的 document click 捕获监听如果在驱动点击期间没设 `selfDriving = true`，就会把指引刚点出的 tab click 当成用户点击**（T-110 用 `A` 标记防 `#btnRun` 等按钮误判，思路相同但要覆盖指引自己的气泡按钮）。反过来，若指引气泡的「下一步」按钮本身在 document 监听里用 `t.closest('#btnStep')` 之外的选择器匹配，注意不要给气泡按钮加 `data-wb-tab` 等会被 `app.js` 全局委托捕获的属性（`app.js:3500–3503` 在 document 冒泡阶段用 `e.target.closest(...)` 匹配 24 种属性，气泡里任何元素都**不要带 `data-claim`、`data-artifact`、`data-wb-tab`、`data-export`、`data-download`、`data-replay`、`data-gate-action`、`data-toggle-preview`、`data-load-demo` 等属性**，否则点气泡按钮会意外触发底层对应功能！）。气泡按钮只用自定义属性如 `data-t113-act="next"`。

**B. 定时器 / rAF / 观察器泄漏点**

4. **步进轮询或延迟定位定时器未纳入统一清理池**：
   - 现有代码里已有一批游离定时器不受导览 `T` 池管理，新指引若照抄会叠加：
     - `runGate()` 每次调用排 9 个 `setTimeout(focusGateAction, ms)`（`[0, 16, 40, 100, 200, 320, 460, 700, 1000]`，`harness.js:5073`）——连续多次调 `runGate()` 会叠加 18、27 个定时器，虽内部有 `if (ae && gc.contains(ae) ... ) return;` 幂等判断，但指引若直接复用 `runGate` 反复调用就会制造无效回调；指引点一次 `[data-goto-gate]` 后自行在下一帧读 rect 即可，无需复用这 9 连发。
     - `openCollab({focusNode})` 的 `setTimeout(..., 0)`（4914）、`openWorkbench` 的 `setTimeout(finish, 70)` 与 `setTimeout(..., 70)`（5027, 5033）——这些闭包内定时器**不随 `closeCollab` 清理**（`openCollab` 的 timeout 有 `if (state.panel !== 'collab') return;` 守卫，`openWorkbench` 的 `setTimeout` **没有任何取消机制**，70ms 后即使工作台已被指引关掉也会执行 `finish()`：点 tab、再 `setTimeout(70)` 去找行 `.click()` 并 `scrollIntoView` 抢焦点！）。**指引若调用或触发 `openWorkbench` 打开工作台后又在 <140ms 内关闭工作台，游离的 70ms 定时器会重新点中面板内行并把焦点拉走**——这是现有代码里真实存在的跨面板焦点回马枪。指引在自动连续切页时应确保给每步留够 >150ms 稳定窗口，或改用直接 `#wbtab-xxx.click()`（同步无 70ms 游离链）。
     - `t103` `applyStream` 的 `setTimeout(..., 200)` 移除 `.t103-enter`（3945）与 `initClaimJumpReveal` 的 `raf + setTimeout(..., 30)`（337–345）：也是游离的，会在用户已切到别的步骤后改 `panel.scrollTop`（`revealSelected` 只在有选中 claim 且不在视野内时调整 `#wbPanel.scrollTop`）。
5. **指引自身定时器泄漏场景**：
   - 只在气泡「跳过」按钮里 `clearTimeout`，却忘了在：用户按 Escape、用户在 iframe 任意处真实 `pointerdown` 接管、打开导出弹窗/命令面板、`#btnReset` 被外部点击、`window.blur`/页面隐藏、目标元素长时间不存在而超时放弃 等路径清理 `setInterval`/`requestAnimationFrame`。
   - `ResizeObserver` / `MutationObserver` 观察目标元素时，若目标每次 render 都被替换（`#streamInner` 子节点），观察器若绑在已分离的旧节点上就永远不再触发（假死）；若图省事观察整个 `document.body` 并同步 `render()` 写气泡样式/`textContent`，则气泡自身 DOM 写入会再次触发观察器 → **观察器回路**（表现为每帧/每宏任务持续重排，CPU 占用高，CLS 或性能测试失败）。
   - 推荐统一收口：`let guideTimers = new Set()`（或数组）+ 唯一 `stopGuide(reason)` 负责：清 `Set` 内所有 `clearTimeout`/`clearInterval`、 `cancelAnimationFrame(rafId)`、`ro.disconnect()`、`mo.disconnect()`、移除 document 临时监听、隐藏 `guideRoot`（或 `remove()`）、按需清理 `data-guide-step` 属性与恢复 `#app`/`#center` 的临时状态。**不要在 `stopGuide` 里去移除别人（T-93/T-111）加的 `inert`**，只移除指引自己显式加过的属性。

**C. 点击接管与键盘/Esc 冲突**

6. **遮罩拦截 `pointerdown` 的双刃剑**：
   - 若指引遮罩 `pointer-events: auto` 且盖满全屏，用户点「高亮目标上的按钮」实际点到的是遮罩层 div——事件照样在 document 捕获阶段触发（如果指引复用 `pointerdown` 接管监听，用户点遮罩空白处也会被当成「用户接管」而直接关掉指引！）。
   - 若希望「点击高亮目标区域 = 执行该动作并进入下一步」，可在遮罩上用 `clip-path` 挖出目标矩形空洞让真实点击穿透到目标按钮（同时遮罩监听只对非空洞区域响应）；若指引处于只读介绍模式（不想让用户误触底层按钮），则遮罩拦截点击并在点击非气泡区域时执行明确的 `next` 或忽略，**但**这种 `pointerdown` 也会被 T-110 遗留的 `onUserTakeover` 捕获（若 T-110 未停用会立即 `data-tour=idle`）。所以 T-110 与新指引必须明确二选一或让接管监听互相知情。
7. **Escape 键冲突链**（现有 Esc 监听非常多）：
   - `window` 捕获：`t103bEscHook`（3996，若详情/协作开着则 `stopImmediatePropagation`）、命令面板（line 66 `N()`，`stopPropagation`）、`initOfflineKeyboard`（Esc 关帮助层，或若无弹层且工作台未开且 `#btnPause` 可用时——**按 Esc 会触发 `#btnPause.click()` 暂停运行！** line 66 `initOfflineKeyboard`）。
   - `document` 捕获：`t92` 错误框 Esc（1522）、`t93` 抽屉 Esc 关工作台（3357，overlay 时关工作台并 `stopPropagation`）、侧栏 Esc（3231）。
   - `document` 冒泡：`app.js` Esc（3857：关 export modal / new modal / mobile drawers / `gateForm`）。
   - **后果**：用户在指引期间按 Esc 想「跳过指引」，结果很可能先把导览/工作台抽屉关了、把人工闸门表单 `gateForm` 关了、或把正在自动单步的运行暂停了（`#btnPause.click()`）！新指引的 Esc 处理若挂在 `document` 冒泡，很多情况根本收不到（上游已 `stopPropagation`）；若挂在 `window` 捕获无条件拦截 Esc 又会破坏 `t111` / `t103c` / `t92` 的「Esc 关弹窗并归还焦点」断言（如 `esc-closes-and-returns-focus`、`idle-detail-esc-focus-return`、`reg-export-modal-esc-close`、`t92` Esc 断言）。
   - **安全做法**：指引的 Esc 只在**没有任何其他弹层打开**（自行检查 `!byId('exportModal').hidden`? 应为 `byId('exportModal').hidden` 且 `#collabPanel` hidden、`#agentDetail` hidden、`#harnessPalette` hidden、`#harnessHelp` hidden）且**事件目标不在 input/textarea**、指引气泡当前激活时，用捕获监听 `e.stopImmediatePropagation(); e.preventDefault(); skipGuide()` 拦截；其他弹层打开时 Esc 让位给原弹层逻辑（指引保持等待或自动隐藏气泡提示「请先关闭当前弹窗」）。

### 3.4 层级（z-index）与遮罩/聚光画法建议

实测与源码确认的现有 z-index 梯队（从低到高）：

| z-index | 元素 | 来源 |
|---:|---|---|
| -1 | `body::before` | `harness.css` |
| 50 | `.scrim`（`#scrim`，工作台 overlay/drawer 与移动侧栏共用） | `styles.css:802` |
| 60 | `.sidebar`、`.workbench`（`.app:not(.wb-closed) .workbench`） | `styles.css` / `harness.css:1` |
| 70 | `#agentDetail` rail 模式（`.t103-agent[data-t103b-mode="rail"]`） | `harness.css:1` |
| 80 | `.t103b-scrim`（`#agentDetailScrim` 等基础值） | `harness.css:1` |
| 90 | `.t103-agent`（`#agentDetail` modal 模式） | `harness.css:1` |
| 100 | `.modal-backdrop`（`#exportModal`）、`#collabPanel`（`.t103b-overlay`，内部 `#collabPanel .t103b-scrim` 为局部 z=0） | `styles.css:713` / `harness.css:1` |
| 120 | `.toast`（`#toast`，但 `html.embed` 下恒 `display:none`） | `styles.css` |
| 260 | `.hp-backdrop`（`#harnessPalette` 命令面板、`#harnessHelp` 帮助层） | `harness.css:1` |
| 300 | `.skip-link` | `styles.css` |

**由此得出的层级设计约束**：
- 若步骤高亮的是普通主界面（顶栏、阶段轨、对话流、侧栏）且没有弹层：聚光环/气泡用 `z-index: 210/220` 可盖过工作台(60)/抽屉遮罩(50)且不盖命令面板(260)；但气泡若带可点按钮，所在区域不能被自己的半透明暗色遮罩盖住点击。
- 若步骤要**高亮协作画布里的某个节点**（`#collabPanel` z=100，`aria-modal=true` 且 `#app` inert）或 **Agent 详情 modal**（z=90）：一个放在 `body` 上、`z-index:150` 的**整屏暗色遮罩**会盖在 `#collabPanel`（z=100）上面，把整个画布都压暗，高亮环若在遮罩下层就看不见、在遮罩上层就与空洞错位。
- **推荐画法（无需投影、无层级穿透难题）**：
  - 全屏调光层：单个 `position:fixed; inset:0; background:rgba(16,24,40,.32); pointer-events:...`，**用 CSS `clip-path: polygon(...)` 把目标矩形区域挖空**（外框四角 + 绕洞一圈的路径），这样「暗色层」自动位于气泡上层之下，且只有目标空洞内保持原亮度；或更轻量——**不做全屏调光，只用高对比度聚光外框环**（`position:fixed; border:2px solid var(--primary); outline:...` 或纯 `border:2px solid #18181B` + 内层 `2px solid #fff` 双线框，无任何 `box-shadow`），配合独立顶层气泡（`z-index: 240`，低于 `.hp-backdrop` 260，但高于 `#exportModal`/`#collabPanel` 100 与 `#toast` 120）。双线框在白色卡片和浅灰画布背景上都能看清，且不受目标卡片背景色影响。
  - 聚光环与气泡 `pointer-events: none`（气泡内的按钮区单独 `pointer-events: auto`），这样用户随时可以直接点底层真实界面实现「随时接管」，与 T-110 的产品承诺（`lw-note`「自动演示 · 可随时接管」）一致。

### 3.5 新增样式的硬约束汇总（写 CSS 前对照）

1. **放置位置与切片禁项**：追加在 `harness.css` 末尾的所有规则，都位于 `t111-canvas.test.js` 的 `css.slice(css.indexOf('.t103b-canvas{position:relative;display:grid'))` 切片内，因此：
   - 禁 `linear-gradient`、`radial-gradient`、`backdrop-filter`、`999px`、`box-shadow`、`!important`；
   - 禁任何 `font-size` 小于 12px（`t112` 全局还禁 `11.5/12.5/13.5/14.5/15px` 字面量）；
   - 禁任何 `font-weight` 为 `700/800/900/bold` 的字面量（用 `var(--fw-semibold)` 或 `600`）。
   - 同时从 `'T-103B Agent 详情'` 注释（`harness.css` 字符偏移 74,659 处）起到文件末尾也被 `t111`/`t103c` 禁 `linear-gradient|radial-gradient|backdrop-filter|999px`。
2. **CSS 卫生指标（比 `perf_budget.mjs` 自己的 515/350/40 严得多）**：
   - 硬上限守卫（`t100`、`t111` P1、`t111_audit`）：`duplicateSelectors ≤ 479`（当前实测恰好 479，**净余量 0**）、`overriddenDeclarations < 297`（当前 287，余量 9）、`important ≤ 19`（当前恰好 19，**净余量 0**）、`deadTokens === 0`（`rootBlocks === 1`、`outlineNone === 0`）。
   - **额外精确相等锁**：`tests/unit/t112-type-scale.test.js:102–103` 断言 `h.duplicateSelectors === 479` 且 `h.overriddenDeclarations === 287`。因此：
     - 新增选择器**必须是全新唯一选择器**（例如所有规则都写成 `.t113g-root ...` 下的后代选择器且整份 CSS 只出现一次该完整选择器字符串，不同属性合并到同一选择器规则块里写），且**不要给新规则加 `!important`**、不要写已在别处声明过的相同 `选择器|属性` 组合（若新选择器全唯一且只声明一次，`overriddenDeclarations` 不会增加）。
     - 新规则里若选择器带逗号列表（`.t113g-a,.t113g-b{...}`），`cssHygiene` 会按 `,` 拆开分别计数——确保每个拆出的选择器在整个 `harness.css` 中只出现 1 次即可。
     - **`deadTokens` 陷阱**：`deadTokens` 检查用正则 `(?<![\w-])token(?![\w-])` 在 `harness.js`/`app.js`/`harness-template.html`/`template.html`/`styles.css` 拼接文本里找类名 token（`perf_budget` 口径还包含 `harness.css` 自身？看 `perf_budget.mjs:111`：`refFiles` 是 `['src/ui/harness.js', 'src/ui/app.js', 'src/ui/harness-template.html', 'src/ui/template.html', 'src/ui/styles.css']`，不含 `harness.css` 自己！`t111` 与 `t112` 的 `refText` 也同样是这 5 个文件，不含 `harness.css`）。所以**每个新 CSS 类名必须在 JS 字符串或 HTML 模板中完整出现**——例如 CSS 写 `.t113g-bubble` 时，JS 中必须出现完整字符串 `'t113g-bubble'`（拼接成 `'t113g-' + kind` 生成 `t113g-bubble` 会被判定为 **dead token** 而失败！）。
     - 若改造会减少已有 CSS 重复/覆盖导致 `duplicateSelectors` 掉到 478 或 `overriddenDeclarations` 掉到 286，`t112` 的 `assert.equal(..., 479/287)` 会失败——需要同步更新该单测期望值（这属于收紧卫生，需在 PR 说明并经红队复核，不能偷偷改）。
   - `outline`：禁止裸写 `outline: none` 或 `outline:none`（`outlineNone` 必须 = 0）；用 `border` 或 `outline: 2px solid ...`。
   - 触控尺寸：`t111` 画布相关与多处 `touch40` 检查要求可见按钮高度 ≥40px（或检查范围内的按钮如 `.t103b-act`、工作台/弹窗动作按钮）。新指引气泡上的「上一步 / 下一步 / 跳过」按钮建议直接沿用 `.btn` `.btn.sm` 或设置 `min-height:40px;min-width:40px`，避免被通用 `touch40` 选择器扫到报错（查看具体套件的选择器范围——如 `t108` 不管气泡，但 `t102` 与 `selftest` 的通用触控检查可能按 `button` 扫描可见按钮！保险起见把按钮高度统一做成 **≥40px**）。
   - 对比度：`t111` `${prefix}-contrast-all-visible-text`、`t103c` `idle-detail-contrast-${tag}`、`selftest` `contrast` 等会检查可见文本对比度。气泡文字用 `var(--text)`（#18181B）on `var(--surface)`（#FFFFFF），次要说明用 `var(--text-2)`（#3F3F46），不要用浅灰小字（#71717A 在 12px 下对比度约 4.7:1 贴边，能过 4.5:1 但不留余量，优先 `--text-2`）；暗色遮罩上若放文字要用白字并注意半透明叠加后的计算对比度。
   - `harness.js` 源码禁止字符串（含注释）：`/localStorage|sessionStorage|indexedDB/`、`/https?:\/\//`（连 SVG 命名空间字符串 `http://www.w3.org/2000/svg` 都不行，见 `static-harness-no-storage-no-http-literal` 的 note！构造 SVG 请用 `innerHTML` 字符串标签 `<svg ...>` 而不是 `createElementNS('http://...')`）、`ARROW_SVG`、`\barrowHTML\s*\(`、`t103b-chain-label`（`t111` 单测禁止残留）。也不要在 `harness.js` 新代码里写 `>×</button>` 字面量（`t103c` `static-close-button-char-icon` P2 检查 `>×</button>` 数为 0——关闭按钮用 SVG 或 `×` 不带紧贴标签写法，参考现有 `CLOSE_SVG`）。不要在 `harness.js` 写 `只记 overridden`（`static-visible-enum-overridden` P2 禁词）。

---

## 4. 预算实测与可回收空间清单

### 4.1 当前预算与门禁口径核对（实测确认）

对仓库现有 `release/study-agent-harness.html` 直接读字节计算（与 `src` 构建确定性一致性的说明：本审计遵守「不构建」要求未重新跑构建，但用 `build_harness.mjs` 的同一 `minJs`/`minifyCss` 公式在内存验证 `harness.js` 全文件压缩结果与 release 中 `offline-harness` 文本块**逐字节完全一致**，`minifyCss(styles.css + 分隔注释 + harness.css)` 结果与 `<style>` 内文本**逐字节完全一致**，可确认 release 与当前源码同步）：

| 指标 | 实测值 | 上限 / 线 | 当前余量 | 断言来源 |
|---|---:|---:|---:|---|
| Harness 文件字节 | **925,908 B** | ≤ 962,086 B | 36,178 B（原始字节宽裕，瓶颈不在此） | `perf_budget.mjs:18,105`、`t111-canvas.test.js:184`、`t111` `static-gzip-and-byte-budgets-current-release` |
| Harness sha256 | `58fdc3b73615154ca54b6f06e04c016a0a6b253572cd66880cd65f1a686ccf0f`（短 `58fdc3b7…cf0f`） | 指纹同步链 | 重建即变 | `t90 static-harness-unchanged`、`t102 release-four-fingerprints` 等硬编码；`t111 static-harness-fingerprint-synced` 比对一致性 |
| Harness gzip9 | **222,479 B** | 硬上限 ≤ 224,933 B | 2,454 B | `perf_budget.mjs:19,106`、`t100`/`t101`/`t96` |
| Harness gzip9 有效收紧线 | 222,479 B（`224,933 − 1,536 = 223,397`） | **≤ 223,397 B** 且 `224,933 − gz ≥ 1,536` | **918 B** | `t111-canvas.test.js:185–186`、`t112-type-scale.test.js:145–146`、`t111 static-gzip-and-byte-budgets-current-release`、`scripts/t111_audit.mjs` `static-harness-budget` |
| 首屏同步执行 JS gzip9 | 引导器约 1,279–1,494 B（远低于上限） | `off.syncGzip ≤ floor(193166*0.8) = 154,532 B`（`t100`），`t102` `offlineSyncJsGzipMax` 同值 | 极宽 | `t100-first-screen-perf.test.js:55`、`t102` `perf-first-screen-js-gzip` |
| `site/index.html`（落地页，独立预算） | **32,620 B** / sha256 `e91eab59…df0f` / gzip9 **9,868 B** | bytes ≤ 43,600、gzip9 ≤ 12,200（无 1.5KB 余量守卫要求） | raw 10,980 B / gzip9 **2,332 B** | `perf_budget.mjs:18–19`、`t96`/`t111 static-gzip-and-byte-budgets-current-release` |
| `release/study-agent.html`（legacy） | 699,675 B / sha `39c4d3fc…13ba` | **逐字节 + sha 完全锁死** | 0（不能动） | `perf_budget.mjs` `legacySha`、多个单测/红队 |
| `release/study-agent-cloud.html`（云端） | 294,813 B / sha `2e74c782…ab09` / gzip9 76,471 | 字节/sha 锁死（单测直接比 `294813` 和 sha），gzip9 ≤77,949 且余量 ≥1,536 | 0 | `t111`/`t112`/`t103c` |

`site` 与 Harness 预算相互独立：在 `site/index.html` 改 HTML/CSS 只消耗站点预算（9,868/12,200），**不会帮 Harness 省 1 字节**；反之改 `src/ui/harness.js` 只影响 Harness 预算。另外 `site/index.html` 的 CSP 是 `default-src 'none'; script-src 'none'; frame-src 'self'`（`site/index.html:8`），且 `t111` `static-gzip-and-byte-budgets-current-release`、`t98`、`t30a site-static-tags` 强制 `<script>` 数为 0、`script-src 'none'` 不变——**分步高亮 JS 不可能放在落地页父窗口执行**，只能放在 `/harness?embed=1` 这个 iframe 文档里（即 `src/ui/harness.js` 内），受 Harness 918 B gzip 余量约束（这正是本任务预算审计的核心原因）。

### 4.2 Harness 925,908 B / gzip9 222,479 B 的真实构成

从 `release/study-agent-harness.html` 实测拆块（gzip 跨块共享上下文，故「单块独立 gzip」与「从整页删去该块的边际 gzip 变化」略有差异；末行给出外壳差值）：

| 区块 | 原始字节 (B) | 占原始比 | 独立 gzip9 (B) | 从整页移除该块的边际 gzip9 影响 (B) | 内容说明 |
|---|---:|---:|---:|---:|---|
| `<style>` 内联 CSS（`minifyCss(styles.css + harness.css)`） | 161,844 | 17.5% | 26,941 | ~26,945 | 其中 `styles.css` 单独 `minifyCss` 为 **74,126 B**，`harness.css` 单独 `minifyCss` 为 **87,718 B**（合并时边界空白折叠使总长比两者相加少约 90 B）。即 `harness.css` 占 CSS 大头（54%） |
| 首屏同步脚本 `offlineLazyLoader()` | 3,649 | 0.4% | 1,494 | ~1,279 | 惰性加载引导器 + 首次交互转发逻辑（不含任何业务 UI 逻辑） |
| 惰性块 `offline-app`（`harnessLazyApp`） | 515,021 | 55.6% | 127,249 | ~127,513 | `app.js`（min 后 159,588 B，独立 gzip ~43.8 KB）+ `BUILT_IN_INPUTS` JSON 模块（模块整体 min 89,537 B，独立 gzip ~13.7 KB）+ 21 个 `src/harness/*.js` 模块（含 `agents.js` 42.7 KB min、`export.js` 27.8 KB min、`runtime.js` 27.9 KB min、`verifier.js` 22.9 KB min 等）+ `quick-profile.js`/`dossier-preview.js`/`routing.js`。**合计占整包 gzip 约 57%** |
| 惰性块 `offline-harness`（`harnessLazyCode`，即 `harness.js`） | 228,927 | 24.7% | 62,612 | ~62,224 | 完整 `harness.js` 经 `minifyJsWhitespace(compactInlineScript(...))` 压缩后的结果（源码 290,147 B）。全部导览 `initT108Embed` 只占这一块极小一角 |
| 模板外壳 + 3 个 `<script>` 标签包装换行等剩余 HTML | 16,467 | 1.8% | —（与其他块混排） | 整页减以上四块即由外壳与跨块上下文贡献约 2.5–2.8 KB gzip | `harness-template.html` 的 HTML 骨架（含静态 7 个 `<li class="stage">`、welcome 卡片大段 HTML——注意欢迎壳 HTML 在首屏也会被 `app.js` 重绘替换，但静态骨架受 `t101` CLS 断言锁定不能删） |
| **合计** | **925,908** | **100%** | — | **222,479** | 四块内容体之和 909,441 B + 外壳 16,467 B = 925,908 B |

按 `harness.js` 内部大段统计边际 gzip 成本（在整包 `offline-harness` 中删去该段后测整页 gzip9 差值，各段独立测量存在少量上下文交叉，仅供看大头）：

| `harness.js` 区段 | 压缩后 min 字节 | 边际 gzip9 贡献（约） |
|---|---:|---:|
| T-103B Agent 详情 + 协作画布面板整段（`initT103AgentCollab`） | ~58,610 B | **~17,533 B** |
| T-93 离线 Harness 深度打磨（工作台覆盖/隔离/证据工具/默认页签） | ~64,738 B | **~15,687 B** |
| T-92 导出弹窗 / 只读回放 / 定位增强 | ~43,063 B | **~12,277 B** |
| 命令面板 + 快捷键帮助层（line 66 大块） | ~21,150 B | **~6,881 B** |
| T-95 状态文案收口（含 `T95_TEXT_MAP` 长正则表） | ~8,304 B | **~2,890 B** |
| T-103 渐进披露 + T-108/T-110 `initT108Embed` 合并段 | ~8,705 B | **~2,444 B**（其中**纯 `initT108Embed` 函数 + 调用单独精确测得仅 2,210 B min / 707 B gzip9**） |
| T-34 指挥台增强 | ~7,970 B | **~2,163 B** |
| T-79 文案去枚举 | ~1,771 B | **~700 B** |
| T-71 证据链跳转定位 | ~1,483 B | **~370 B** |
| T-77/T-78 去重 | ~723 B | **~131 B** |

**关键认知**：导览循环（707 B gzip9）在 222.5 KB gzip 总包里只占 **0.32%**。它小是因为几乎所有标识符、选择器、字符串（`btnLoadDemo`、`statusChip`、`artifacts`、`gate`、`trace`、`data-wb-tab`、`btnWbToggle`、`btnReset`）都在前面 90 万字节里反复出现过，gzip 用 2–3 字节的距离码就能编码一次引用，删它只剩一点点新字符串和代码结构收益。

### 4.3 现有导览代码与样式占多少字节？替换能腾出多少？

| 对象 | 源码位置 | 源码原始字节 (B) | 构建压缩后 (B) | 从整包移除后的边际 gzip9 节省 (B) | 能否直接删（测试约束） |
|---|---|---:|---:|---:|---|
| `initT108Embed` 函数体（不含注释与 `boot` 调用） | `src/ui/harness.js:5261–5318` | **2,859** | **2,202** | —（见下行合计） | 受 `t98` 与 `t108-embed` 契约限制 |
| `initT108Embed` 注释 + 函数整体 | `src/ui/harness.js:5259–5318` | **3,106** | —（注释在 minify 时被剥掉） | — | 注释不影响产物字节 |
| **`initT108Embed` 函数 + `boot()` 中 `initT108Embed();` 调用** | `harness.js:5261–5318` + `5331` | **约 2,878（含调用文本）** | **2,210**（2,202 + 调用合并净差） | **707 B gzip9** | **不能直接删**（会红 `t98`、`t108-embed` 4 个导览检查及 `embed-reset-replays` 等，见 §5）。若新指引实现了同等契约（或在契约获批后替换），腾出的净空间就是 **约 707 B gzip9** |
| 仅导览「闸门后轮播工作台 + 重演」新增部分（T-110 相对 T-108 纯增量：`tourAtGate` + `replay` + `onUserTakeover` + `wb`/`off` 等） | `harness.js:5269,5271,5272–5292,5305–5311` 等 | 约 1.9 KB 源码 | 约 1.4 KB min | **估计 ~450–520 B gzip9**（单独拆小片段上下文变化大，量级参考） | 同样被 `t98:125` 正则字符串与 `t108-embed` 锁定 |
| `harness.css` 全部 `html.embed` 规则（行 12–17） | `harness.css:12–17`（含 `@media (min-width:600px){html.embed ...}` 与 `@media (max-width:1023px){html.embed ...}` 以及 T-111 修的 `.topbar-right` 两行） | 1,464 B（跨行含换行；纯规则体约 1,450 B） | **1,457 B** | **277 B gzip9** | **不能删**：这是 T-108/T-109 嵌入紧凑布局，被 `t98:120–121` 正则断言和 `t108-embed` 的 `embed-compact-gate-layout`、`embed-rewrite-form-visible`、`embed-320-gate-priority` 布局数值锁死 |
| `harness.css` 中**专属于 `data-tour` 的 CSS** | 无 | **0 B** | **0 B** | **0 B** | 代码里没有任何 `[data-tour]` CSS 选择器；`data-tour` 只是状态标记 |
| `site/index.html` 中 T-110 新增的第 4 张 bento 宽卡 `.b-d` + `.mini-files` 规则 + `.lw-tag::before` 圆点 | `site/index.html:242–247`（`.b-d` 卡片 HTML 601 B）、`:85`（`.mini-files` 64 B）、`:59`（`.lw-tag::before` 106 B），以及 `.bento` 的 `"d d"` 布局调整 | 这三块字面合计 **771 B** | 站点不压缩（静态直出） | 从 `site` 整页删掉这 3 块可省 **约 614 B 原始 / 186 B 站点 gzip9**（去掉多余换行等差异） | **对 Harness 预算 0 帮助**（站点预算独立且余量 2,332 B）；且 `t98:123–124` 明确断言 `.b-d`、`.mini-files`、`.b-d` 网格区域与 `.lw-tag::before` 必须存在，删了单测立刻红 |

**结论**：如果「替换现有导览」指的是把 `initT108Embed` 的自动循环部分换成新的分步高亮层，那么**旧代码能腾出的净空间上限只有约 707 B gzip9**，甚至还抵不上当前 918 B 的既有余量！新分步高亮指引（DOM 创建 + 步骤表 + 上一步/下一步/跳过按钮 + 键盘支持 + rect 跟踪/rAF + 重定位与清理）即便写得很紧凑，压缩后通常也要 **4–9 KB 源码/minified（约 1.3–2.8 KB gzip9）**。因此**必须先做下面 §4.4 的外部回收，再替换/新增导览**，只靠删导览本身在预算上走不通。

### 4.4 可回收空间清单（具体位置 + 实测/估算字节 + 风险与已验证程度）

以下所有 gzip9 节省均为在整页 `release/study-agent-harness.html` 字符串上替换对应区块后用 `zlib.gzipSync(level:9)` 实测的**边际 gzip9 变化**，不是拍脑袋估算。

#### A 组：立即可用、低风险的真实 gzip 回收（合计实测省 2,015 B gzip9）

**A1. `harness.js` 内 3 个零调用顶层死函数（工程直接改 `src/ui/harness.js`，无需动构建器）**

用 `build_harness.mjs` 自身的 tokenizer 对外层 IIFE 全部 170 个顶层语句建引用图做可达性分析（根 = `boot()`/`init*()` 调用与事件绑定等非声明语句；并人工核对函数名出现次数与 tests/scripts 引用），全文件顶层仅这 3 个函数在定义外零引用：

| 死函数 | 位置（`src/ui/harness.js`） | 源码字节 | 压缩后净减少（含外层调用/换行） | 单独整包 gzip9 节省 | 测试引用情况 |
|---|---|---:|---:|---:|---|
| `resolveTarget(cmd)` | L47–64（`function resolveTarget` 669 B 源码） | 672 B（含尾部换行） | — | 单删：min 492 B / gzip9 **159 B** | `tests/`、`scripts/` 零引用（命令面板有自己的内层 `b(...)` 函数实现同名查找，不用它） |
| `t93EnhanceClaimDataOnly()` | L3135–3145 | 445 B | — | 单删：min 379 B / gzip9 **34 B** | 零引用（实际走的是 `t93EnhancePanelNow` → `t93EnhanceEvidence`） |
| `t93ApplyOpenFromEntry(entry)` | L3187–3193 | 167 B | — | 单删：min 125 B / gzip9 **33 B** | 零引用（残留半成品空逻辑函数） |
| **三者合并删除** | 同上三处 | ~1,284 B | **996 B** | **230 B gzip9** | 合并 gzip 非线性（230 < 159+34+33=226? 实测合并 230 B ≥ 226，属上下文边界正常浮动） |

**A2. `scripts/build_harness.mjs` 打包期摇掉浏览器包内不可达导出闭包（不改任何 `src/harness/*` 或 `src/ui/app.js` 磁盘文件，全部哈希锁保持不动！）**

原理：`build_harness.mjs` 的 `transformModule`（252–284）目前把每个模块**全文**原样包进 `__modules["..."]`，不做 tree-shaking。而 `src/harness/` 与 `app.js` 里有一批导出函数是给 **Node 侧** `demo-inputs.js`（构建期加载数据用）或 `demo.js`（Node CLI 演示脚本）或 Node 单测直接 `require('../../src/harness/replay.js')` 用的，**浏览器 bundle 运行时一次也不调用**：

| 所属模块（磁盘文件哈希不变） | 可在浏览器打包期摇掉的声明（min 后长度） | 为什么浏览器运行时不用（已逐行 grep 核实） | 磁盘 Node 单测是否受影响 |
|---|---|---|---|
| `src/harness/replay.js` | `verifyReplayCheckpoint`（约 **4,132 B** min，本函数自含大部分校验逻辑） | 浏览器 `app.js` 与 `runtime.js` 只从 `replay.js` import `{ compareRuns }`；`verifyReplayCheckpoint` 仅被 `demo.js`（不在 23 个浏览器模块内）与 Node 测试 import | **不受影响**：`g1-fix-regressions.test.js`、`g1-runtime.redteam.test.js`、`g1-findings-repro.mjs` 都是直接 `require/import` 磁盘 `src/harness/replay.js`，文件字节未改 |
| `src/harness/evidence.js` | 闭合死簇共 7 个声明：`normalizeEvidenceCard`（1,703 B）、`normalizeEvidenceCollection`（692 B）及仅被它们调用的私有 `RELEVANCES`（70 B）、`ID_PATTERN`（55 B）、`VERSION_SUFFIX`（35 B）、`isPlainObject`（173 B，仅这两函数用）、`assertNonEmptyString`（200 B） | 浏览器包内 `evidence.js` 只被 import `CATEGORIES`、`CATEGORY_LABELS`（`agents.js`/`dossier-content.js`/`export.js`/`app.js`/`verifier.js`）与 `searchEvidenceCards`（`toolset.js`）。`normalizeEvidenceCollection` 只被 `demo-inputs.js` import，而 `demo-inputs.js` 只在 Node 构建期运行生成 `BUILT_IN_INPUTS` JSON（不进浏览器模块表） | **不受影响**：`context-tools.test.js`、`g1-runtime.redteam.test.js` 直接 import 磁盘 `evidence.js`；构建期 Node `loadBuiltInDemoInputs` 在 Node 下先跑（用的是磁盘原文件），只有打包输出给浏览器时才剥未引用函数 |
| `src/harness/workspace.js` | `HASH_ALGORITHM`（31 B const） | 定义后模块内零引用，也无任何模块 import 它（外部 import 的是 `Workspace`/`computeArtifactHash` 等） | 不受影响 |
| `src/ui/app.js` | `COMPOSER_ROUTE_NOTE`（85 B const） | 定义后全文件零引用（composer 提示语硬编码在 `harness-template.html:87` 且 `app.js` 不覆写它） | 不受影响（仅打包时省略该未用常量；`app.js` 磁盘 sha 不变） |
| **合计（含同步从各模块尾部 `return{...}` 导出表里移除这些名字以免引用未声明标识符）** | **10 个声明** | 上述均经交叉核对 | — |

- **实测整包效果**：
  - 仅做 A2（`lazyApp` 摇树 + `return` 表修剪）：整包 **925,908 → 918,271 B（省 7,637 B 原始）**，**gzip9 222,479 → 220,708 B（省 1,771 B gzip9）**。
  - 仅做 A1（删 `harness.js` 3 个死函数）：整包省 **996 B 原始 / 230 B gzip9**。
  - **A1 + A2 合并（实测）**：整包 **925,908 → 917,275 B（省 8,633 B 原始）**，**gzip9 222,479 → 220,464 B（省 2,015 B gzip9）**；新余量：
    - 距收紧线 223,397：**2,933 B**（原 918 B，增加 2,015 B）；
    - 距硬上限 224,933：**4,469 B**（原 2,454 B，远大于 1,536 B 守卫）；
    - 字节余量：962,086 − 917,275 = 44,811 B。
  - **真实 Chrome 冒烟验证（对该内存产物执行，未落盘）**：`__ensureHarnessLazy()` 加载 → 点 `#btnLoadDemo` → `#btnPause` → 连点 6 次 `#btnStep` 到 `等待人工 · 3 项待处理`、3 个 `accept` 按钮 → 3 次点 `accept` 到 `可定稿`（0 个剩余 accept）→ 点导出按钮打开 `#exportModal`（`hidden=false`、`data-harness-enhanced="1"`、含完整 manifest）→ 关闭弹窗 → 切工作台 `artifacts` 并点 `#wbReplayBox [data-replay]` 回放 → 返回 `回放一致：12 个产物的规范化 payload 与 hash 一致；58 条 SessionEvent 序列一致（engine=study-agent-harness@0.2.1）。` → 打开协作面板 `#collabEdges` 有 6 条 `.t103b-edge` → 关闭画布。全程 `localStorage.length + sessionStorage.length = 0`、`Runtime.exceptionThrown` 为 **0**。
- **实施与测试注意（A2）**：
  1. 不要用「正则匹配 `export function xxx` 到下一个 `export`」这种粗糙写法改源码字符串再 minify——必须基于 `minifyJsWhitespace` 同一套 tokenizer 按 AST 等价的 token 边界删除整个函数/const 声明及 `return{...}` 中对应项，确保**不改标识符与保留字符串**。
  2. **`t92` 的 `closureEval` 断点兼容性**：`tests/redteam/t92-export-replay.mjs` 用 `script.source.split('\n')` 找 `openExportModal` 行并在 `columnNumber: 0` 下断点（依赖 `minifyJsWhitespace` 在 `function` 前保留换行的特性）。摇树只删整段未用函数、不动保留函数内部任何字符，因此 `function openExportModal(kind, triggerEl)` 依然独占行首 column 0，`scripts/build_harness.mjs:477–480` 的 `openExportModal` 签名保护替换必须原样保留。
  3. `t100`/`t101`/`t111` 对 `build_harness.mjs` 的字符串守卫（`minifyJsWhitespace(bundleForMin)`、不含 `minifyJsWhitespace(bundleProtected)`、不含 `minifyCssWhitespace(` 等）必须全部满足——新增摇树函数用不同名字（如 `stripUnreferencedModuleDecls`），并确保**两次构建 sha 完全一致**（遍历顺序固定、结果确定性）。
  4. 若团队对构建器改动较谨慎，还有一个备选：A2 只针对上面**明确列名的这 10 个声明做静态白名单剔除**（硬编码清单 + 断言这些声明仍存在且未被 import，若未来源码变动导致断言失败则构建报错提醒复核），比全自动通用摇树器更容易评审、更可控（同样能拿到约 **1.75–1.77 KB** 的 A2 gzip 收益）。

#### B 组：理论上有字节、但对 gzip9 几乎无效的「伪回收」（实测证伪，不建议为它花预算风险）

| 回收设想 | 位置 | 原始/min 字节变化 | 实测整包边际 gzip9 节省 | 为什么没用 / 附带代价 |
|---|---|---:|---:|---|
| `harness.css` 相同属性体规则合并为逗号选择器列表（挑当前出现次数=1 的选择器、非 `!important`、相同特异度签名，41 组） | `src/ui/harness.css`（含 38 个元信息字号选择器同体组等） | 压缩后 CSS 省 **1,725 B**（规则数 1,092→1,018，`duplicateSelectors` 仍为 **479**、`overriddenDeclarations` 仍为 **287**、`important` 仍 **19**） | **仅 53 B**（整页 gzip9 222,479 → 222,426） | 重复的 CSS 声明体 gzip 早已用 LZ77 距离编码压掉了，去掉重复文本对 gzip 几乎零收益；且合并跨位置选择器还需逐一验证中间无同属性级联覆盖，为 53 B 冒视觉回归风险不值得 |
| 仅相邻同体规则合并（9 处相邻且选择器唯一、同属性体） | `harness.css` | 压缩后 CSS 省 **126 B** | **0 B**（实测差值 0） | 完全不值得 |
| 把 7 处 `var raf = window.requestAnimationFrame \|\| function (fn) { return setTimeout(fn, 16); }` 抽成一个共享 `rafFn` 变量 | `harness.js` 7 处（`initClaimJumpReveal`、`initEnhancements`、`t92ScheduleRefresh`、`t93ScheduleEnhance`、`initT103Progressive`、T-103B 内等） | 压缩后 JS 省 **368 B** | **仅 52 B** | 长表达式 `window.requestAnimationFrame` 高度重复，gzip 已压缩得很好；为 52 B 改动多个模块闭包结构不划算 |
| 全删 `html.embed` CSS（行 12–17） | `harness.css:12–17` | min 省 **1,457 B** | **277 B** | 会直接打红 `t98`（L120–121）与 `t108-embed` 布局契约，且破坏落地页 iframe 内嵌视觉。**不是死代码，禁止当回收源删** |
| 保留 T-108 原自动运行到闸门，只删 T-110 的工作台四标签轮播和 replay（如「新指引只接管轮播段」） | `initT108Embed` 中 `tourAtGate` 内部轮播 `step`/`replay` | 部分 min 减少 | 估算约 **250–380 B gzip9** | 无法同时满足 `t108-embed` 的 `embed-tour-workbench-artifacts` / `embed-tour-workbench-cycles`（它们明确要求 `wb-artifacts → wb-evidence → wb-gate → wb-trace` 自动轮播）——若新指引本来就要依次展示这 4 个标签，这部分**逻辑本就可复用**，不必另起炉灶重写一套 |

#### C 组：指纹同步与哈希锁定附带成本（不是 gzip 回收，但决定能否合入）

任何产品源码或样式改动都要重建 `release/study-agent-harness.html`，一旦其 `bytes` 或 `sha256` 改变，下面这条链就会被触发（详见 §5.3 完整矩阵）：
- **必须工程侧同步的文件**（`scripts/` 归工程）：`scripts/deploy_release.mjs` 的 `EXPECTED.harness`（`bytes` 与 `sha256`，且格式要保持 `harness: { file: 'release/study-agent-harness.html', bytes: N, sha256: '...' }`，因为 `t111` 用正则抓它的 bytes/sha 对比实际文件）。如果还改了 `site/index.html`，`EXPECTED.site` 也要同步，但 `site` 改字节/哈希会额外打中红队多处硬编码 `32620`/`e91eab59…`，**强烈建议本次改造不要碰 `site/index.html`**（新指引全在 iframe 内部实现，落地页 iframe `src`、高度 680/620/580/560、CSP、`lw-note` 文案全不用动！）。
- **不改 `site/index.html` 的前提下**，`t111` `static-harness-fingerprint-synced` 还要求：
  - `siteHtml.includes('离线 ' + har.bytes.toLocaleString('en-US') + ' B')`：即 `site/index.html` 必须包含新字节数的 `离线 N,NNN,NNN B`（现有 `site` 里有多处 `离线 925,908 B` 与一处 `离线版 925,908 B`，把其中一处或全部旧字节标签更新为新值即可——但若改动 `site/index.html` 哪怕 1 个字节，`site` 的 sha 就变，`t90 static-site-unchanged`、`t89 fingerprint-site`、`t102 release-four-fingerprints`、`g3_material_check` 的 `EXPECTED.site` 全部立刻红！**注意 `t111` `static-harness-fingerprint-synced` 与 `t90/t89/t102` 对 `site` 的锁组合起来形成一个死结：改 Harness 字节 → `t111` 要求 `site` 显示新字节 → 改 `site` → 红队硬编码 `site` sha 检查红**）。
  - 唯一不碰 `site/index.html` 也能满足 `t111` `siteHasByteLabel` 的数学可能：**新 Harness 的字节数仍然恰好是 925,908 B**（例如改造后通过微调让最终文件字节数正好凑回 925,908 B——但这只能满足 `siteHasByteLabel`，满足不了 `siteHasShortSha`：`t111` 还要求 `siteHtml.includes(har.short)`，即 `site/index.html` 必须包含新 Harness sha 的前 8 位 + `…` + 后 4 位，而新 sha 极不可能恰好还是 `58fdc3b7…cf0f`！）。
  - **因此得出的硬性结论是：只要 `release/study-agent-harness.html` 的任何字节变化（哪怕只改 1 行注释后 min 字节变了），就必然改变其 sha256，进而 `t111` `static-harness-fingerprint-synced` 要求 `site/index.html` 必须写入新的短 sha 与新的字节标签，从而 `site/index.html` 的 sha256 和 bytes 也会改变！** 由此必然打红的红队硬编码检查包括：
    - `t90-crosslink.mjs`：`static-harness-unchanged`（硬编码 harness 925908+sha）、`static-site-unchanged`（硬编码 site 32620+sha）。
    - `t89-baseline-audit.mjs`：`fingerprint-harness`、`fingerprint-site`（`EXPECT` 硬编码 bytes/sha，记录形式 `record(\`fingerprint-${k}\`, ...)`）。
    - `t97-final-audit.mjs`：`release-doc-site-g3-consistency`（P0，`EXPECT.harness` 硬编码且要求 `g3Src` 含 `/bytes:\s*32620/`、`siteHtml.includes('925,908 B') && siteHtml.includes('58fdc3b7')` 等）。
    - `t102-final.mjs`（`release` 段）：`release-four-fingerprints`（P0，`EXPECT` 硬编码 4 端指纹）、`release-site-text-consistency`（硬编码 `siteText` 含 `'925,908'`、`'58fdc3b7…cf0f'`）、`release-g3-material-check-consistency`（要求 `g3Src` 含 `'离线 925,908 B'`、`'32620'`、`actual.site.sha256`）、`release-doc-consistency` 与 `release-deploy-script-consistency`（这两个比的是 `actual` 实际值，只要文档/脚本同步新 sha 就能过，但文档里还要保留 `'925,908'`/`'32,620'` 字符串——`g3-landing-deploy.md` 历史段落里本来就有，所以只要文档历史段不删就能过）。
  - 而 `scripts/g3_material_check.mjs`（工程可改）的 `release-fingerprints-unchanged-and-in-page` 与 `raw-data-facts-present` 会校验 `EXPECTED.site`（脚本内自改即可同步）和 `RAW_FACTS` 里的 `'离线 925,908 B'` 是否出现在 `site/index.html` 文本里——若 `site/index.html` 所有 `离线 925,908 B` 都换成新字节，`RAW_FACTS` 里也要同步更新；但红队 `t97`/`t102` 又对 `g3Src.includes('离线 925,908 B')` 做硬编码子串检查。
  - **实操建议**：这不是靠产品代码技巧能绕开的（也不应该用「保留注释塞旧哈希」这种擦边球去骗过红队脚本），而是**在立项/任务卡阶段就必须把「红队同步 EXPECT 哈希表与文案常量」列为显式前置/并行子任务**（由红队角色改 `tests/redteam/t89`/`t90`/`t97`/`t102` 以及如有必要的 `t30a` EXPECT，工程改 `scripts/`、`site/index.html` 文案与 `docs/qa/g3-landing-deploy.md` 当前候选段）。在旧 `release` 哈希未刷新前，本地验证新产品功能时可用 `--sections` 先跑不受指纹锁影响的段落（如 `t111` 的 `ui` 段不查 `static` 指纹、`t108-embed`、`t111_audit` 中动态段等），合并前必须全量绿。

---

## 5. 现有测试覆盖清单与改造时必须保持的断言

### 5.1 导览与落地页内嵌链路覆盖（最直接相关）

#### A. `tests/redteam/t108-embed.mjs`（真实 Chrome/CDP，15 项检查，`P1` 为主；测 `release/study-agent-harness.html` 与 `site/index.html` 原文件）

| 检查 ID | 检查内容 / 必须保持的断言 | 改造时的回归雷区 |
|---|---|---|
| `embed-iframe-loads` | `site` 仅 1 个 `<iframe src="/harness?embed=1">`（title ≥8 字符，`referrerpolicy="no-referrer"`），`site` `<script>`=0、`<img>`=0；iframe 内 `window.__harnessLazyReady === true` 且 `document.documentElement.classList.contains('embed')` | 不能把 `embed` class 去掉，不能破坏 T-100 惰性加载器单次就绪；不要往 `site` 加 `<script>` |
| `embed-auto-running` | **固定 `Page.navigate` 后 `sleep(800)` 采一次状态**（再轮询最多 3.5s 直到 `embedClass && ready && /已暂停 · 阶段 [1-6]\/7/` 后退出循环）断言：采到的状态 `/已暂停 · 阶段 [1-6]\/7/`、`s1.gate === false`（无 `#gateCard`）、`/已暂停/.test(s1.stageNow)` | 若新指引开场太慢（800ms 时还没点 `btnLoadDemo`+`btnPause`，状态还是 `待运行`）会失败；若开场点 `#btnRun` 连续自动跑而没先 `btnPause`（状态显示 `运行中`）会失败；若 800ms 内就跑完 6 阶段到 `gate`（`s1.gate=true`）也会失败！**保持「载入→立即暂停→按节奏单步」的前 1s 行为节奏** |
| `embed-reaches-human-gate` | 上一步后 `sleep(5600)`（合计约 6.4s 量级），要求 `gate === true && blockerSummary === true && acceptBtns === 3 && openFindings === 3 && /等待人工/.test(status) && /6 \/ 7 完成/.test(progress)` | 到达闸门不能晚于该采样点太多（当前 1440 实测 ~5.6s 到达，安全余量 ~0.8–1.5s）；**到达闸门后也不能立刻自动推进或自动重置**（6.4s 时仍在等待人工）。如果新指引在闸门只停 2 秒就开始自动处理或切走，可能破坏此断言（当前 4.2s 停留设计正好覆盖） |
| `embed-compact-gate-layout` | iframe 内 `alertH === 0`（`#alertSlot` 内固定条在 embed 下 `display:none`）、`gfbDisp === 'none'`、`toastDisp === 'none'`、`summaryCls` 含 `collapsed`、`bsListDisp === 'none'`、`summaryH ≤ 40`、`composerH ≤ 130`、`streamH ≥ 420`、`gateVisibleH ≥ 380` | **不能往 `#alertSlot`、`.topbar`、`#composer` 里插常驻元素**把 `composerH` 撑过 130px 或压缩 `streamH`/`gateVisibleH`；也不要给 `.gate-fixed-bar` 写覆盖 `display` 的新 CSS 让它重新显示。指引气泡 `position:fixed` 不占据文档流高度就不会撑大 `composerH` |
| `embed-summary-toggle` | 用 `.click()`（无 `pointerdown`）点两次 `#btnSummaryToggle`，断言展开后 `.expanded`、`bsListDisp === 'flex'`、`summaryH > 80`，收起后回到 `collapsed`、`bsListDisp === 'none'`、`summaryH ≤ 40` | **这两次是 `.click()` 不触发导览 `pointerdown` 接管**！此刻距进入闸门约 0.8–1.4s，必须在 `tourAtGate` 首次 4.2s 停留窗口内完成（若新指引把首停缩短到 <2s，会在测试展开摘要期间切走工作台导致后续断言抖动）；另外不要遮挡 `#btnSummaryToggle` |
| `embed-rewrite-form-visible` | `.click()` 点 `[data-gate-action="rewrite"]` → 400ms 后测 `#gateForm`（或 `gateText`）的 `getBoundingClientRect()` 完整落在 `#stream` 可视区内（`fr.top >= sr.top-2 && fr.bottom <= sr.bottom+2`）；随后 `.click()` `[data-gate-cancel]` | 若指引的全屏遮罩拦截了后续 `.click()`（注意 `.click()` 不被 CSS 遮罩拦截，**但若指引在捕获 click 监听里 `e.stopImmediatePropagation()` 拦截非气泡点击，就会直接挡死这里的 `.click()`**！——重要结论：**指引拦截用户点击应通过遮罩层视觉覆盖，不要用 document 捕获 click `stopPropagation` 阻断程序化 `.click()`，否则会打死所有用 `evaluate(el.click())` 的红队测试**） |
| `embed-human-decisions-to-ready` | 连续 3 次 `.click()` 首个可见 `[data-gate-action="accept"]`，每次间隔 `sleep(360)`，断言 3 次都点到、`gate===true`、`acceptBtns===0`、`finalize===true`、`exportBtn===true`、`/可定稿/.test(status)` | 这 3 次 accept 发生在首停 `gate` 后约 3.2–4.0s（含前面 summary toggle 与 rewrite 表单耗时），**当前距离 4.2s 首停结束只有约 0.5–1.0s 余量**！因为 `.click()` 不触发 `pointerdown` 接管，若新指引把首停缩短到 <4.2s（例如 3s），`step()` 会在第 2 或第 3 次 accept 之间触发自动开工作台/切 tab，引发 flake。若首停加长（如 5s）则必须检查是否超过后续 `waitTour('wb-artifacts', 7000)` 预算（首停 + 7s 窗口内必须完成首停）——**新指引在无人点击时从进入 `gate` 到进入 `wb-artifacts` 的总间隔保持在约 4.2s（建议 4.0–4.6s 区间）最稳妥** |
| `embed-reset-replays` | 上面做完后 `.click()` `#btnReset` → `sleep(1500)` → 断言 `/已暂停 · 阶段 [1-3]\/7/.test(status)` 且 `!gate`、无 `finalize` | 说明重置后 **420ms 左右重新开始跑、1.5s 时已完成第 1 步左右并处于 `paused`**。若改成重置后静止等用户手动点开始，此检查立刻失败；若改成重置后立即连续自动运行（`btnRun`）状态为 `运行中` 也失败。必须保留「`#btnReset` 点击 → 约 0.42s 后重新 `btnLoadDemo` + `btnPause` → ~0.72s 单步推进」的节奏（或更新红队契约） |
| `embed-zero-external-zero-errors` | 全程 0 外部 URL 请求、0 `console.error`/`assert`、0 未捕获异常、落地页 `localStorage.length === 0` 和 `sessionStorage.length === 0` | 任何新代码不得抛未捕获异常（如在目标为 null 时读 `getBoundingClientRect`），不得发 `fetch` 外链，不得写 storage |
| `embed-tour-gate` | 重新导航落地页，轮询（150ms 间隔，最长 9,000ms）`tourProbe().tour === 'gate'`，断言找到且 `状态 /等待人工/` | **显式锁定 `data-tour="gate"` 状态值**！新指引如果完全废弃 `data-tour` 属性或改名 `guide`，此断言必红 |
| `embed-tour-workbench-artifacts` | 从找到 `gate` 起最长 7,000ms 内等到 `tour === 'wb-artifacts'`，断言 `data-tour==='wb-artifacts'`、`wbOpen===true`（`!app.classList.contains('wb-closed')`，桌面口径）、选中 tab 文本含 `/产物/`、`#wbPanel` 高 >200、`docW <= 1`（无横向溢出） | ① 若新指引步进到这一步改高亮别的面板而不切到工作台 `artifacts`，失败；② 若把工作台宽度/抽屉打开后产生横向滚动（`scrollWidth - innerWidth > 1`）失败；③ 若新遮罩/气泡导致 `#wbPanel` 高度被压缩到 ≤200 失败（fixed 气泡不占文档流就不会） |
| `embed-tour-workbench-cycles` | 依次 `waitTour('wb-evidence', 4000)` → `waitTour('wb-gate', 4000)` → `waitTour('wb-trace', 4000)`，断言每个状态出现且对应 tab 文本含「证据与主张」「审稿闸门」「运行轨迹」、`panelH > 200` | **每个状态必须在一个名为 `wb-xxx` 的 `data-tour` 状态下停留足够久以便 150ms 间隔的轮询抓到**（停留 2.6s 很安全；若新指引每步只停 300ms，单次 CDP `evaluate` 往返 + 150ms 轮询容易漏抓或 4s 内错过了该窗口！**每个轮播状态停留时间建议 ≥1.8–2.6s**，且状态名保持 `wb-artifacts`/`wb-evidence`/`wb-gate`/`wb-trace`） |
| `embed-tour-user-takeover` | 在 `wb-trace` 后通过 CDP 向 `d.body` 派发 `new PointerEvent('pointerdown', { bubbles: true })`，500ms 后读 `take`、再等 2,800ms 读 `take2`，断言 `take.tour === 'idle'`、`take2.tour === 'idle'`、`take2.tab === take.tab`、`take2.wbOpen === true`、`consoleErrors=0`、`pageErrors=0` | ① **必须保留 `pointerdown` 接管后写 `data-tour="idle"` 的契约**；② 接管后**必须清掉全部待执行的自动切页/重置定时器**（2.8s 内不再切标签、不重演——比 `at(2600)` 间隔还长，就是专门验证旧 `wb-trace` 之后的 `step` 回调和 `at(1600)` replay 回调都不会再执行！）；③ 接管时工作台保持打开（不要为了「收拾界面」在接管回调里主动关工作台或重置演示，否则 `take2.wbOpen === true` 失败！）；④ `tour` 进入 `idle` 后不能又自动跳回 `gate` |
| `embed-320-no-overflow` | 320×640 视口：落地页无横向溢出、iframe 宽 ≥280（实测 288）高恰为 **560**、iframe 内 `embedClass===true`、`__harnessLazyReady===true`、`iframeDocW <= 1` | `site` 的 `.lw-frame` 四档高度（680/620/580/560）不能改（`t98` 也锁）；新指引层不得引起文档级横向溢出（气泡用 `position:fixed` 且限制在 `innerWidth` 内，长文本 `max-width` + `overflow-wrap:anywhere`） |
| `embed-320-gate-priority` | 320×640 等 `#gateCard` 与 `#blockerSummary` 出现（最长轮询 8s + 450ms）后断言：`alertH===0`、`summaryH ≤ 40`（保持折叠！）、`decisionFirst === true`（`.gate-col-decision` 视觉 y 比 `.gate-col-claim` 小 2px 以上）、`streamH ≥ 340`、`gateVisibleH ≥ 320`、`iframeDocW ≤ 1` | ① 320px 下**不能自动展开 `#blockerSummary`**（否则 `summaryH > 40`）；② 不能往流内插额外块把 `streamH` 压到 <340 或 `gateVisibleH` 压到 <320（注意当前 `t108` 已知 T-110 基线曾在此翻过车，`T-111` 通过 `html.embed .topbar .topbar-right{flex-wrap:nowrap}` 修复了 288px iframe 顶栏换行——不要覆盖那两条 `harness.css:16–17` 规则）；③ `<600px` 自动跳过工作台轮播的行为虽未被 320 此断言直接锁死，但若新指引在 320 自动打开工作台抽屉，后续测试无抽屉假设可能受影响，建议 `<600px` 继续保持不自动开工作台轮播 |

#### B. `tests/unit/t98-visual-language.test.js`（2 个大 `test()`，内部对 `site`/`src/ui`/`release` 做源码正则断言）

- 文件内两个测试名：`T-98 三端 CSS：无渐变/无彩色阴影/无玻璃拟态/圆角 ≤10`、`T-98 字体/字号/密度/按钮/入口契约`。
- 与导览/内嵌直接相关的**字面源码正则断言**（改源码文本时必须保留这些精确子串/正则特征，否则即便运行逻辑等价也会红）：
  - iframe 与窗口结构：`/\bsrc="\/harness\?embed=1"/`、`title="..."`、`referrerpolicy="no-referrer"`、`<a class="lw-open" href="/harness" target="_blank" rel="noopener">`、`site` 无 `<script\b`、CSP 含 `frame-src 'self'`。
  - iframe 高度规则：`.lw-frame{display:block;width:100%;height:680px;border:0` 及 `@media (max-width:1023px){.lw-frame{height:620px}`、`@media (max-width:767px){...height:580px}`、`@media (max-width:420px){...height:560px}` 原样存在。
  - 窗口头部文案：`<p id="livewin-title" class="lw-title">Study Agent · Harness 实机演示</p>`、`自动演示 · 可随时接管 · 0 外部请求` 及 `@media (max-width:767px){... .lw-note,.lw-tag{display:none}`；`.lw-tag{display:inline-flex;align-items:center;gap:5px` 与 `.lw-tag::before{content:"";width:6px;height:6px;border-radius:3px;background:#0b5e58`（live 圆点）。
  - T-109 内嵌 CSS 正则（对构建后的 `harness` 文本检查，即检查 release 的 CSS）：`html.embed .gate-fixed-bar,html.embed #toast{display:none}`、`html.embed .blocker-summary.collapsed .bs-list{display:none}`、`@media (min-width:600px){html.embed .task-meta,html.embed .progress-head,html.embed .composer-route-note,html.embed .composer-hint,html.embed .composer-meta{display:none`、`.topbar{padding-top:5px;padding-bottom:5px}` 上下文正则、`html.embed #btnReset{display:inline-flex}`、`html.embed .gate-board>.gate-col-decision{order:-1`。注意这些正则要求压缩后 CSS 中保留规则间原有拼接顺序（`minifyCss` 后相邻规则直接相连），所以**不要调整这些已有 CSS 规则的先后顺序或拆写**。
  - `src/ui/harness.js` 源码正则（第 118、125 行）：
    - `/function initT108Embed\(\)/` 必须匹配 `src/ui/harness.js` 源码（即**函数声明名 `initT108Embed` 不能改名或改成箭头函数 `const initT108Embed = () =>`**！）且源码含 `embed=1`、`classList.add('embed')`、`btnLoadDemo`、`gateCard`。
    - 第 125 行要求 `harnessJs` 同时包含：`/function tourAtGate\(\)/`（函数声明名不能改）、`/setTour\('gate'\)/`、`/data-wb-tab/`、`/tabs = innerWidth < 600 \? \[\] : \['artifacts', 'evidence', 'gate', 'trace'\]/`（**这行 `var tabs = innerWidth < 600 ? [] : ['artifacts', 'evidence', 'gate', 'trace'], i = 0;` 里的空格与数组字面量写法被正则锁死**，格式化器若把空格改掉就会挂！）、`/addEventListener\('pointerdown', onUserTakeover, true\)/`（**接管函数名 `onUserTakeover` 及 `addEventListener('pointerdown', onUserTakeover, true)` 原调用形式被锁**）、`/setTour\('wb-' \+ t\)/`（变量名 `t` 被锁）、`/function replay\(\)/`（函数声明名 `replay` 被锁）。
  - **含义**：如果产品决定**保留 T-110 的自动演示状态名与骨架**，新「分步高亮指引」作为叠加层挂进去，只需在函数外部/独立模块加代码，完全不碰上述字符串，单测零改动；如果要彻底删改 T-110 结构，需要走契约变更同步 `t98` 单测（`tests/unit/` 归工程可改，但须先写失败测试/契约更新说明，不能为求绿乱删）并协调红队改 `t108-embed.mjs`。

#### C. 其他涉及 `site` 内嵌与构建预算的单测/脚本

- `tests/unit/t100-first-screen-perf.test.js`（3 个测试）：
  - `T-100 首屏执行 JS gzip 降 20%+，非首屏代码移入惰性块（云端/离线）`：检查 `off.lazyText`（两个惰性块文本拼接）**必须包含** `'initOfflineHelp'`、`'initEnhancements'`、`'initT92ExportReplay'`、`'initT93OfflineHarness'`、`'t994Boot'`、`'offlineHelpOpenHandler'`，且 `off.syncText` **不得包含** `'function initT93OfflineHarness'` 与 `'function initT92ExportReplay'`（即 `harness.js` 不能挪进首屏同步脚本，保持惰性块加载）；`offGzip <= 224933`、legacy sha 不变。
  - `T-100 首屏懒初始化契约：空闲/首次交互触发、单次加载守卫、仅入口首屏绑定`：`scripts/build_harness.mjs` 含 `data-lazy-block`、`type="text/plain"`、`__harnessLazyReady`；`src/ui/harness.js` 不含 `localStorage|sessionStorage`；保留 `window.__studyAgentHarnessPalette` 守卫。
  - `T-100 性能预算不上调 + CSS 卫生清理（云端硬上限余量 ≥1.5KB）`：实际运行 `scripts/perf_budget.mjs`（临时目录构建），要求 `report.ok === true` 且 `report.hygiene['src/ui/harness.css']` 满足 `duplicateSelectors <= 479 && overriddenDeclarations < 297 && important <= 19`，`rootBlocks=1`、`outlineNone=0`。
- `tests/unit/t101-cls-final-audit.test.js`（3 个测试）：
  - `T-101 离线首屏几何骨架：顶栏 meta / 7 阶段轨 / 人工闸门轨与 app 空闲渲染同构`：`harness-template.html` 与 release `<script` 之前静态 HTML 必须包含 `<p class="task-meta" id="taskMeta"><span>等待开始</span><span class="sep">·</span><span>离线 · 0 模型调用</span></p>`、`<ol class="stages" id="stages" aria-label="7 阶段进度"><li class="stage " data-stage="1"`、恰好 **7 个** `<li class="stage `、`人工闸门（审稿 → 定稿之间）：未到达`、`id="progressText" aria-live="polite" aria-atomic="true">0 / 7 完成</span>`。**不要往 `<script` 前的模板骨架里加指引气泡 HTML 或第 8 个 stage li**，也不要改这些文案属性。
  - `T-101 Harness gzip 余量 ≥1.5KB（清理注释/空白），云端余量保持 ≥1.5KB`：`224933 - harnessGzip >= 1536`（此字符串还被 `t111` 红队 P0 检查保护，不能删改放宽）；`build_harness.mjs` 含 `minifyJsWhitespace`。
  - `T-101 legacy 逐字节不变 + 懒加载单次守卫保持`：release 含 `__harnessLazyReady` 和 `__harnessLazyLoads`。
- `scripts/t101_audit.mjs`（动态 ID `t101-offline-early-first-interaction-${tag}`、`t101-offline-listeners-once-${tag}`、`t101-offline-features-${tag}`、`t101-site-no-overflow-${w}x${h}` 等）：专门测**首屏加载未完成时就发生首次交互（click/keydown/pointerdown）**会立即触发惰性块注入且只注入一次、监听器只绑定一次。如果新指引在首屏静态壳阶段就提前注入并绑定 document 监听，或和 `offlineLazyLoader()` 的 `onFirst` 转发逻辑（对 `#btnLoadDemo` 首次点击的 `preventDefault` + 重派新 click）抢事件，会导致 `t101` 早期交互测试双跑或丢点击——**指引若随 `harness.js` 在惰性块内初始化则天然安全；若试图在首屏静态壳里提前运行指引（改模板同步 HTML），就会破坏 T-100/T-101 首屏与早期交互契约，强烈不建议**。

### 5.2 协作画布、Agent 详情、工作台四标签、闸门、导出回放的测试覆盖清单

#### A. Node 单测（`tests/unit/`，`npm test` 运行 `tests/unit/*.test.js` + `tests/redteam/*.test.js`；当前基线总计 **351 个测试**）

| 文件 | 测试名 / 数量 | 覆盖路径与必须保持的断言 |
|---|---|---|
| `tests/unit/t111-canvas.test.js`（10 个测试） | ① `T-111 画布 JS 结构：drawCollabEdges/scheduleDrawEdges/collabEdges/arrowBadgeHTML/arrowLayerHTML 齐备，旧纵向箭头已移除`<br>② `T-111 实时触发点与幂等：renderCollab/openCollab(unhide 后)/syncViewport 均触发重绘，隐藏/0 尺寸安全返回`<br>③ `T111-10 实时不重开更新：statText 归一「等你拍板→等待人工」、角色与闸门状态实时识别、重绘保持节点按钮焦点`<br>④ `T111-11 闸门跳转焦点稳定：runGate 多次复核聚焦可见 data-gate-action 按钮，不回落 BODY`<br>⑤ `T-111 768 口径与构建安全压缩：768 属 mid 两列、<768 才 narrow 单列；minifyJsWhitespace 保留受限产生式换行`<br>⑥ `T-111 边状态与产物 ID：4 色 marker、5 个真实交接产物前缀、边状态机与窄屏直线/宽屏曲线规则`<br>⑦ `T-111 画布 CSS：网格蛇形、闸门跨列、窄屏单列、节点 z-index、边 4 态、中点标签换行与 reduced-motion`<br>⑧ `T-111 CSS 卫生与设计红线：零余量线全达标、不新增 !important、T-111 新区块无违禁视觉属性`<br>⑨ `T-111 预算与共享层锁定：Harness gzip9 ≤223,397 且硬上限余量 ≥1.5KB，legacy/云端/共享 UI/云端源码不变`<br>⑩ `T-111 Chrome 审计脚本 scripts/t111_audit.mjs 存在且覆盖任务书关键检查项` | 关键精确断言（前已详述，汇总）：<br>• 函数签名 `function drawCollabEdges(m)`、`function scheduleDrawEdges()`、`function renderCollab()`、`function openCollab(opts)`、`function syncViewport()` 原样保留；<br>• `rc`（`renderCollab` 到 `outputHTML` 切片）包含 `'scheduleDrawEdges();\n    }'`（4 空格缩进闭合花括号原格式！）；<br>• `openCollab` 中 `wrap.hidden = false;` 在首个 `scheduleDrawEdges();` 之前；<br>• `syncViewport` 含 `else if (state.panel === 'collab') { updateCollabSize(); scheduleDrawEdges(); }`；`liveMo` 列表字面量 `['#stream', '#statusChip', '#stageNow', '#stages', '#agentList', '#alertSlot']` 原样保留；<br>• `focusGateAction`→`runAction` 切片中：`setTimeout(focusGateAction, ms)`、`[0, 16, 40, 100, 200, 320, 460, 700, 1000]` 原样保留，且 **`rg.includes('260') === false`**（**该切片内连 `'260'` 三个字符都不能出现，例如写个 `1260` 都会挂**！）；<br>• `MK_COLORS`、`EDGE_PFX`、`EDGE_SRC` 数组字面量与 `marker-end="url(#t103bMk-`、`viewBox` 等原样保留；<br>• CSS 切片（`.t103b-canvas{...` 至 EOF）禁 `box-shadow`/`!important`/渐变/毛玻璃/`999px`/小字/≥700 字重，且 24 个画布 CSS 规则字面量原样存在（含 `font-size:12px` 的 `.t103b-arrow-label` 与 `.t103b-live`，这两条在 `t112` 也是白名单保留项）；<br>• 卫生 `dup≤479, overridden<297, important≤19, deadTokens===0`；legacy `699675`+sha、cloud `294813`+sha、`app.js`/`styles.css`/`template.html` 固定 sha 不变；`harness.js` 无 storage 字样、无 `http(s)://` 字样 |
| `tests/unit/t112-type-scale.test.js`（8 个测试） | ① 集中层级变量（`:root` 15 个变量精确值）<br>② 层级数值自洽<br>③ 半档与小数字号清零<br>④ 字重 ≤600 收编覆盖 UA 裸 b/strong（**`assert.equal(h.duplicateSelectors, 479)`、`assert.equal(h.overriddenDeclarations, 287)`**）<br>⑤ 变量优先避免逐处硬编码（`font-size:var(--fs-` ≥130 处等）<br>⑥ 例外归位与既有契约兼容（5 条 `css.includes(keep)` 原样保留）<br>⑦ CSS 卫生零余量线、字体栈与共享样式表不改（`styles.css`/`app.js` sha 锁）<br>⑧ 预算硬线、收紧 gzip9 与 legacy/云端指纹保持不变（`gz <= 223397`、`224933 - gz >= 1536`） | **新 CSS 不得让 `duplicateSelectors` 变成 ≠479 或 `overriddenDeclarations` ≠287**（必须全新唯一选择器、不覆写自己已有的 `选择器|属性` 对）；新增规则字号用 `var(--fs-*)` 还能顺手增加变量引用计数；不得改动被 `keep` 数组锁定的 5 条规则文本；不得新增 `<12px` 或半档字号或 `bold`/`700+` 字面量 |
| `tests/unit/t103b-agent-collab.test.js`（4 个测试） | ① 设计规格文件哈希<br>② `T-103B 侧栏入口与真实控件契约：模板含协作入口，JS 包裹 agent-row 为按钮且可键盘操作`<br>③ `T-103B 详情与协作面板只读真实 DOM，禁止假内容/假动效/storage/外链`<br>④ `T-103B 范围与预算` | `harness-template.html` 含 `#btnCollabPanel` 与 `aria-haspopup="dialog"`、`aria-controls="collabPanel"`、`aria-expanded="false"`；`harness.js` 包裹 `agent-row`、键盘 roving、禁 `ARROW_SVG` 等旧符号、禁 storage/外链字符串；`app.js`/`styles.css`/`template.html` sha 锁 |
| `tests/unit/t103d-redteam-fixes.test.js`（6 个测试） | ① `T-103D P1-02：T-95 排除 #agentDetail/#collabPanel 与 .agent-open 属性，等待文案统一且不再无条件全局改写`<br>② `P1-03：主张/草稿版本从真实 [data-card="draft"]/[data-claim] 读取，不依赖不存在的 #draftCard`<br>③ `P1-04/P2-06/P2-07/P2-08：新建互斥、失败识别、重绘保焦点、方向键回当前行`<br>④ `P2-05/P2-09/P2-10/P2-11/P2-12：角色主操作、空闲 —、中文词表、完成态审稿文案、SVG 关闭图标`<br>⑤ `P2-13/P2-14：构建白名单收口与侧栏 Tab 顺序；T-111 画布蛇形/窄屏单列可读布局`<br>⑥ `T-103E R2` | 锁死 `var t95SkipSel = '#agentDetail,#collabPanel'` 原字符串与 `p.closest(t95SkipSel)`；禁用 `#draftCard` 错误选择器；详情/画布保留 `cFocusSel` 重绘焦点恢复；关闭按钮用 SVG 不用 `>×</button>` 字符；构建脚本不出现旧 `minifyCssWhitespace(` |
| `tests/unit/t103-progressive.test.js`（2 个测试） | `T-103 入口精简` / `T-103 运行时渐进展开契约：折叠摘要 / 当前阶段展开 / 入场 ≤160ms / reduced-motion` | `#btnLoadDemo` 主 CTA 文案 `开始内置演示`、`#btnWelcomeDetails` 次级入口、`.t103-summary` 折叠结构、当前 gate/review 展开。指引如果靠操作流内卡片按钮，要意识到非激活卡片正文被 `.t103-collapsed` 折叠（先点对应 `[data-t103-summary]` 展开再指向内部元素，或高亮 `.t103-summary` 本身） |
| `tests/unit/t93-offline-harness.test.js`（3 个测试） | `T-93 离线 Harness：覆盖式工作台 / 调宽有效最大 / 抽屉隔离 / 页签默认 evidence`<br>`T-93 离线 Harness：证据筛选/复制引用/跳转/空态与云端同名同语言`<br>`T-93 legacy 逐字节不变` | 锁 T-93 默认页签 `evidence`、覆盖层 `inert`/Tab 陷阱、调宽手柄属性、`t93EnhanceEvidence` 函数名存在。指引在工作台自动切标签后若想停在某页签，要确认不会被 `t93MaybeDefaultTab` 再改回 `evidence`（T-110 通过先点 tab 把 `pendingDefaultTab` 置 false 避免了它） |
| `tests/unit/t92-export-replay.test.js`（3 个测试） | `T-92 云端...` / `T-92 离线 Harness：仅 harness 层增强，导出弹窗/回放/定位/320 与失败态齐全` / `T-92 legacy...` | `harness.js` 含 `initT92ExportReplay`、导出预览/哈希/回放/`data-replay` 等字符串契约；不破坏 `t92` 函数声明位置（`openExportModal`） |
| `tests/unit/t994-chain-replay.test.js`（4 个测试） | 含 `T-99.4 离线增强契约：回放时间线与 [ ] 键、链路返回栈`、`T-99.4 构建压缩确定性：保守空白压缩保留行内文案与确定性` | 锁 `t994Boot`/`data-t994-replay-toggle`/`[` `]` 键逻辑与压缩确定性 |
| `tests/unit/t993-w2-workbench-export.test.js`（4 个测试） | 含 `W2-01 静态契约：离线 harness 统一核验词表与主张筛选（不改共享 app.js）` 等 | 工作台核验词表统一（`t993` 相关函数）不能被新指引改掉 |
| `tests/unit/t991-keyboard-palette.test.js`（2 个测试） | `T-99.1 帮助层/斜杠命令/禁用原因/最近使用/入口预取与布局占位契约`、`T-99.1 不写 storage、不改 legacy、无新增外部依赖` | 指引全局面板/快捷键不要与 `?`、`/`、`⌘K`/`Ctrl+K` 冲突 |
| `tests/unit/t17a-gate-three-column.test.js`（3 个测试） / `t18a-gate-a11y-polish.test.js` / `t21b-a11y-export.test.js`（5 个测试） / `t21b-p2-fixes.test.js` / `t22b-screenreader-p1.test.js` / `t22c-focusable-roving.test.js` | 覆盖闸门三栏顺序与 aria、闸门动作按钮与输入理由可访问性、`T-21B F-T21-01 模态打开隔离 #app（inert + aria-hidden），关闭恢复`、`F-T21-02 键盘启动进入闸门后焦点落点可见且 Tab 顺延在闸门内` 等 | 这些测试部分读源码静态结构、部分构建/跑 Node 模拟 DOM（检查 `inert`/`aria-hidden` 恢复配对）。指引层**绝不能留下未恢复的 `#app`/`#center` `inert` 或 `aria-hidden="true"`**，也不能修改闸门三栏 `aria-labelledby`/`aria-describedby` 结构 |
| `tests/unit/t96-a11y-perf.test.js` / `t100` / `t101`（见 §5.1 C） | `T-96 性能预算/CSS 卫生/构建确定性` 直接调用 `runPerfBudget()` 等 | `perf_budget.mjs` 要求两次临时构建 sha 相同且与 `release/study-agent-harness.html` 一致（`deterministic` & `matchesRelease`），所以**改了 `src` 必须同步重建 `release/study-agent-harness.html` 提交**（不能在源码改了但没构建的情况下跑测试——本审计遵守要求未改 `src`，故无需构建） |

#### B. 红队 Chrome/CDP 套件与审计脚本（`tests/redteam/*.mjs` 与 `scripts/*audit.mjs`）

1. **`tests/redteam/t111-canvas.mjs`**（当前契约 `--sections static,ui` 为 **615 项**；另 `gates` 外部门禁段）：
   - **`static` 段共 20 个检查 ID**（红队测试，工程不得改；全部列出以便核对）：
     `static-legacy-byte-identical`、`static-forbidden-dirs-and-shared-ui-unchanged`（P0：`app.js`/`styles.css`/`template.html` 文件 sha + `web`/`src/harness`/`src/data` 目录树 sha 与文件数锁定）、`static-cloud-release-unchanged`、`static-harness-no-storage-no-http-literal`（**P0**：`harness.js` 无 storage 词、无 `http(s)://` 子串）、`static-canvas-js-and-css-symbols`、`static-old-arrow-svg-removed-source`、`static-schedule-draw-hooks-in-render-open-sync`、`static-css-canvas-base-grid-rule`、`static-css-wrappers-display-contents`、`static-css-narrow-single-col-and-gate-span`、`static-css-edge-4-states-and-keyframes`、`static-css-node-status-border-colors`、`static-css-badge-and-node-canvas-rules`、`static-css-ghead-live-rule`、`static-css-v3-banned-patterns-and-reduced-motion`、`static-css-hygiene-strict-t100-limits`、`static-budget-limits-and-tests-not-weakened`（**P0**：除检查 `perf_budget.mjs` 上限字符串外，还显式断言 `tests/unit/t100-first-screen-perf.test.js` 里仍含 `'har.duplicateSelectors <= 479'`、`'har.overriddenDeclarations < 297'`、`'har.important <= 19'`，以及 `t101` 里含 `'224933 - harnessGzip >= 1536'` 等——**所以 `t100`/`t101` 的那几句卫生与余量断言文本被红队 P0 锁死，连工程自己也改不了它们**）、`static-gzip-and-byte-budgets-current-release`（含 `site` 字节/gzip/无 `<script>`/`siteNoUrl`（`site/index.html` 全文不得出现 `url(`）/CSP 检查）、`static-harness-fingerprint-synced`、`static-collab-trigger-semantics`。
   - **`ui` 段**：按视口 `VPS = [[1440,900],[1024,768],[768,1024],[320,640]]` 循环，`tag = "${w}x${h}"`（即 `1440x900`、`1024x768`、`768x1024`、`320x640`），主要检查 ID 模板（把 `${tag}` 代入即得真实检查 ID）：
     - 打开与布局：`${tag}-idle-panel-opened`、`${tag}-node-order-7`（通过 `checkCanvasSnapshotCore` 等，前缀为 `${tag}-idle`、`${tag}-wait`、`${tag}-done-ready`）、`${tag}-chain-order-preserved`、`${tag}-node-detail-buttons-present`、`${tag}-ghead-title-and-live`、`${tag}-canvas-root-present`、`${tag}-canvas-layout-mode`、`${tag}-wrappers-display-contents-computed`、`${tag}-no-horizontal-overflow-all-levels`、`${tag}-node-border-colors-by-status`、`${tag}-dialog-size-contract`、`${tag}-timeline-8-items-preserved`、`${tag}-data-no-art-fnd-clm-in-idle`（**idle 态禁止伪造产物 ID**）、`${tag}-data-redline-copy-timestamps-pct-chat`（禁聊天体、时间戳、假百分比进度等违禁词：`BANNED_TEXT_RE` 禁 `正在思考|正在输入|正在加载|预计剩余|模拟进度|模拟数据|假数据|...`，`TIME_RE` 禁 `HH:MM:SS` 时间戳格式文本出现在面板数据里，`CHAT_RE` 禁 `@Scout`/`气泡`/`chat-bubble` 等字样——**注意 `CHAT_RE` 含 `/气泡/i` 字样检查**：若红队此检查扫描的是面板文本则气泡文案不要出现在被扫描容器里；我们挂 `document.body` 独立 id 容器不在 `collabDialog`/`agentDetail` 内，不会被它的面板 textContent 扫描命中，但仍建议指引文案用「分步说明 / 提示卡」措辞，避免在画布/详情里出现「气泡」二字）。
     - 边与 badge：`${tag}-edges-svg-present-unique`（画布内只能有 1 个 `#collabEdges` SVG，**指引不要往画布 SVG 里塞高亮元素**）、`${tag}-edges-6-paths-count`（**恰好 6 条 `.t103b-edge` path**）、`${tag}-markers-4-colors-and-attrs`、`${tag}-edges-geometry-pairing`、`${tag}-edges-data-state-rule`、`${tag}-badge-count-5`（恰好 5 个 `.t103b-arrow`）、`${tag}-badge-position-at-edge-midpoint` 等。
     - 焦点 / Esc / 互斥 / 键盘回归：`${tag}-idle-focus-and-chrome`、`${tag}-focus-trap-and-visible-ring`（**可见焦点环检查，不能破坏 `:focus-visible` 样式**）、`${tag}-esc-closes-and-returns-focus`、`${tag}-close-button-returns-focus`、`${tag}-reg-agent-detail-from-node-roundtrip`、`${tag}-drawer-320-roundtrip-summary`。
     - 实时性 / 幂等 / resize：`${tag}-rt-stream-redraw-idempotent-svg-badges`、`${tag}-rt-auto-update-to-wait-edges-no-reopen`、`${tag}-rt-auto-update-to-wait-badges-no-reopen`、`${tag}-rt-auto-update-wait-nodes-and-conductor-no-reopen`（**运行中打开画布→不关闭重开就自动更新到等待人工，且不重新弹开面板**——指引若在这个测试期间对 DOM 做额外写入干扰采样会出问题；但这些 `rt-*` 测试通常在独立无 `embed=1` 页面跑，不在 T-110 导览页面上跑）、`${tag}-resize-redraw-layout-endpoints-badges`、`${tag}-redraw-storm-no-duplicate-svg-badge-marker`、`${tag}-idempotent-after-resize-chain`、`${tag}-reopen-after-hidden-resize-nonzero-redraw`。
     - 闸门 / 工作台四标签 / 导出 / 回放端到端回归（**改导览时最容易被忽略的外部回归源**）：
       - `${tag}-reg-progressive-lazy-entry`、`${tag}-reg-progressive-summary-toggle-works`
       - `${tag}-gate-goto-button-jump-and-focus`（`runGate`/去处理跳转后 50–1200ms 焦点稳定在可见 `data-gate-action` 按钮而非 BODY）
       - `${tag}-p0-no-enabled-export-while-blockers-open`（阻断未清不得有可导出成功路径）
       - `${tag}-blockers-resolved-gate-state`
       - `${tag}-reg-workbench-four-tabs-keyboard`（四标签顺序与方向键切换）
       - `${tag}-reg-replay-readonly-consistent`（回放只读一致，不改运行真值）
       - `${tag}-reg-workbench-closed-cleanly`
       - `${tag}-reg-export-modal-real-bundle-preview`（导出弹窗真实 bundle 与预览）
       - `${tag}-reg-export-modal-esc-close`（Esc 关导出弹窗）
       - `${tag}-finalized-canvas-all-done-and-gate-done`
       - `${tag}-zero-console-pageerror-external-storage`（0 console/page 错误、0 外部请求、0 storage）
     - 固定字面 ID：`drawer-320-mobile-agents-opens-sidebar`、`reduced-motion-edges-wait-no-animation`、`reduced-motion-active-edge-no-animation`、`normal-motion-wait-edge-dashoffset-advances`、`special-probes-zero-console-and-external`、`ui-required-screenshots-4-viewports-idle-wait` 等（外加兜底错误分支 `ui-chrome-available`、`ui-section-fatal-error`）。
   - **`gates` 段 `gate-*` 检查（`runGates()`）**：`gate-node-unit-redteam-all-green`、`gate-selftest`（要求 `harness-ui-selftest` ≥228 且全过）、`gate-cloud-ui-smoke`、`gate-g3-material-strict-25`、`gate-t30a-open-p0-p1-zero`、`gate-t30b-site-chrome`、`gate-t108-embed`、`gate-t102-visual-release-perf`、`gate-t103b-audit-83`、`gate-t103-audit-34`、`gate-t103c-static-ui-regression`、`gate-t90-crosslink`、`gate-t92-export-replay`、`gate-perf-budget-deterministic-strict-hygiene`、`gate-check-mjs`、`gate-privacy-scan-zero-findings`、`gate-t103c-gates-12-section`。**这意味着一旦改了产品代码，`t111-canvas.mjs` 的 `gates` 段会把下面列的几乎所有外部套件串起来重跑一遍**。

2. **`scripts/t111_audit.mjs`**（工程所有的 Chrome 审计脚本，共 **35 项通过检查**，不写红队预留文件名）：
   - **31 个正常路径字面 `check` ID**（源码共 32 个字面 `check`，第 32 个 `audit-script-completed-without-exception` 在 `catch` 分支且恒传 `false`）：
     - static 6 项：`static-legacy-locked`、`static-cloud-locked`、`static-shared-ui-locked`、`static-harness-budget`（bytes ≤962086、gz ≤223397、224933−gz ≥1536、`perf_budget` 上限未上调）、`static-css-hygiene`（dup≤479/overridden<297/important≤19/deadTokens=0/rootBlocks=1/outlineNone=0）、`static-no-storage-no-external-no-old-arrow`。
     - 场景与实时 25 项：`idle-nodes-order`、`idle-display-contents`、`idle-svg-viewbox-markers`、`idle-paths-all-pending`、`idle-badges-hidden-empty`、`idle-copy-clean`、`idle-node-contract`、`idle-canvas-style-storage`、`wait-nodes-order-states`、`wait-6-edges-states-markers`、`wait-flow-dash-animation`、`wait-5-badges-midpoint-text-overflow`、`wait-node-border-colors`、`probe-active-edge-and-running-border-color`、`wait-copy-clean-conductor-gate`、`wait-1440-geometry-no-overflow`、`idempotent-redraw-no-duplicates`、`scroll-dialog-coords-stay-attached`、`resize-1024-mid-redraw-2col`、`resize-320-single-column-vertical-lines`、`resize-back-1440-restored`、`fresh-768-mid-2col-contract`、`reduced-motion-disables-edge-and-panel-anim`、`override-empty-and-whitespace-reason-blocked`、`global-zero-external-requests-console-page-errors`。
     - 计数核对：6 + 25 = **31**。
   - **4 个视口动态 ID**：`t111-10-live-no-reopen-sync-1440`、`t111-10-live-no-reopen-sync-768`（循环 `[[1440,900],[768,1024]]`），`t111-11-goto-gate-focus-stable-1200ms-768`、`t111-11-goto-gate-focus-stable-1200ms-320`（循环 `[[768,1024],[320,640]]`）。31 + 4 = **35**，与 `35/35` 完全吻合。
   - 注：`scripts/t111_audit.mjs` 里也有 `'localStorage'` 字符串检查（它检查页面 storage 为 0，不是禁自身源码出现这个词）；改画布 `renderCollab` 或重绘链路时要保持 `idempotent-redraw-no-duplicates`（高频触发重绘后 DOM 节点数/innerHTML 不膨胀）。

3. **`tests/redteam/t103c-agent-collab.mjs`**（Agent 详情 + 协作面板专项红队；`static` 段 + `ui` 段合计 **337 项**（`static,ui` 337/337），`gates` 段 **12 项**）：
   - `static` 检查 ID：`static-legacy-unchanged`(P0)、`static-gzip-limits-not-raised`、`static-shared-ui-locked-hashes`、`static-cloud-release-unchanged`、`static-harness-release-lazy`（release 惰性块且模板无静态面板）、`static-no-storage-no-external`、`static-css-v3-and-reduced-motion`、`static-t95-rewrites-t103b-copy`（避免 T-95 与面板文案冲突的四项组合条件）、`static-draftcard-selector-mismatch`、`static-build-script-outside-whitelist`(P2)、`static-close-button-char-icon`(P2)、`static-visible-enum-overridden`(P2) 等。
   - `ui` 检查 ID 模板（`tag = "${w}x${h}"` 四视口，role 为具体角色名）：
     - 入口与无自动弹层：`reg-entry-progressive-${tag}`、`reg-no-auto-overlay-${tag}`（**空闲加载完成不得自动打开 Agent 详情/协作面板/工作台——这条在非 embed 页面测，说明不要把新指引默认设成自动弹详情/画布**；若在 `embed=1` 内自动演示，这些测试页面不带 `embed=1` 所以不会冲突，但仍要避免非 embed 下自动弹层）、`reg-entry-cls-${tag}`（CLS ≤0.001，**指引层不能引起页面布局位移，fixed 定位不占流**）。
     - 侧栏与键盘：`sidebar-6-real-controls-${tag}`、`sidebar-collab-btn-${tag}`、`keyboard-roving-space-enter-${tag}`、`waiting-sidebar-rerender-${tag}`。
     - 详情 idle/waiting/done/running 各态：`idle-detail-content-${tag}`、`idle-detail-geometry-${tag}`、`idle-rail-no-center-shift-${tag}`（桌面 rail 模式不得挤压 `#center` 宽度）、`idle-detail-contrast-${tag}`、`idle-detail-v3-style-${tag}`、`idle-detail-touch40-${tag}`、`idle-detail-esc-focus-return-${tag}`、`idle-detail-close-btn-return-${tag}`、`running-detail-not-yet-${tag}`、`running-sidebar-state-${tag}`、`waiting-real-model-${tag}`（审稿发现 5、gate 阻断计数 3、主张 12 等真实 DOM 映射计数）、`waiting-detail-common-${role}-${tag}`、`waiting-detail-role-${role}-${tag}`、`waiting-detail-visible-enum-${tag}`（禁 `overridden`/`无依据` 英文枚举出现在可见文案）、`waiting-detail-dup-wording-${tag}`、`waiting-detail-primary-${role}-${tag}`、`waiting-detail-claims-list-${tag}`、`waiting-detail-contrast-${tag}`、`waiting-detail-v3-style-${tag}`、`waiting-detail-esc-focus-return-${tag}`、`done-real-model-${tag}`、`done-conductor-detail-${tag}`、`done-synthesizer-detail-${tag}`、`done-reviewer-detail-${tag}`。
     - 协作与跳转：`idle-collab-structure-${tag}`、`idle-collab-geometry-${tag}`、`idle-collab-summary-dash-${tag}`（空闲计数显示 `—`）、`idle-collab-contrast-${tag}`、`idle-collab-v3-style-${tag}`、`idle-collab-touch40-${tag}`、`collab-focus-trap-${tag}`、`collab-blank-scrim-${tag}`、`single-overlay-collab-blocks-palette-${tag}`、`waiting-collab-structure-${tag}`、`waiting-collab-geometry-${tag}`、`waiting-collab-dup-wording-${tag}`（**禁出现 `等待人工 · 等待人工` 或 `等待人工：3 项阻断` 叠词**，指引如果改 DOM 文案别造成这种拼接）、`waiting-collab-node-width-${tag}`、`waiting-collab-node-overflow-${tag}`、`waiting-collab-action-wrap-${tag}`、`waiting-collab-narrow-layout-${tag}`、`waiting-collab-arrow-labels-${tag}`、`waiting-collab-contrast-${tag}`、`waiting-collab-v3-style-${tag}`、`waiting-collab-touch40-${tag}`、`waiting-collab-trace-hint-jump-${tag}`、`waiting-collab-events-after-cache-${tag}`（**打开过 trace 工作台后画布时间线缓存出现真实事件序号明细**——T-110 轮播最后一站就是 `trace`，因此轮播后再看画布时间线缓存已经填满；如果新指引跳过 `trace` 标签，用户进入画布时间线就会看到 `尚未读取到逐条事件明细` 提示，演示效果会变差！建议新指引保留至少一次 `trace` 页停留以暖 `cache.trace`）、`waiting-collab-node-detail-roundtrip-${tag}`、`waiting-collab-timeline-gate-jump-${tag}`、`action-artifacts-jump-${tag}`、`waiting-collab-gate-jump-${tag}`、`done-collab-${tag}`、`done-collab-reviewer-node-copy-${tag}`、`failed-no-fake-actions-${tag}`、`failed-leader-status-${tag}`、`failed-collab-no-fake-${tag}`、`failed-collab-leader-status-${tag}`、`failed-zero-console-${tag}`、`zero-console-storage-external-${tag}`(P0)。
   - `gates` 段 12 项：`gate-node`、`gate-selftest`、`gate-cloud-ui-smoke`、`gate-g3-material-25`、`gate-t30a-open-p0-p1-zero`、`gate-t30b-4-viewports`、`gate-perf-budget`、`gate-t102-visual-96`、`gate-t103-audit-34`、`gate-t103b-audit-83`、`gate-t90-crosslink`、`gate-t92-export-replay`（注：`gates` 段的 Node 测试计数门槛 `m.tests >= 327`、selftest `>=228`——**新增单测只能增不能删到跌破下限**）。

4. **`tests/redteam/harness-ui-selftest.mjs`**（Chrome 自检，基线 **228/228**，被 `t103c`/`t102`/`t97` 等门禁断言 `passed === total >= 228`）：
   - 覆盖路径的关键检查 ID（按前缀族）：
     - 工作台调宽/覆盖/抽屉/隔离/焦点/Esc/页签：`t93-1440-resizer-aria-and-default-tab`、`t93-1440-resizer-keyboard`、`t93-1440-resizer-drag-clamp`、`t93-1440-close-reopen-preserve`、`t93-1440-reset-width-default-evidence-empty`、`t93-1440-artifacts-idle-hint-and-7-rows`、`t93-1440-reduced-motion`、`t93-1440-trace-empty-copy`、`t93-1440-tab-keyboard`、`t93-1200-effective-max`、`t93-1440-gate-three-cols`、`t93-1440-close-focus-opener`、`t93-1024-gate-two-cols-closed`、`t93-1024-overlay-layout-isolation`、`t93-1024-overlay-tab-trap`、`t93-1024-overlay-esc-close`、`t93-1024-overlay-scrim-close`、`t93-1024-entry-opener-close-focus`、`t93-1024-overlay-tab-persist`、`t93-768-drawer-isolation-width360`、`t93-768-drawer-tab-trap`、`t93-768-drawer-esc-close`、`t93-320-drawer-touch-close`、`t93-320-evidence-touch-and-filter`。
     - 证据/交叉定位/高亮：`t93-1440-evidence-tools-and-claim-actions`、`t93-1440-evidence-filter`、`t93-1440-copy-citation-success-failure`、`t93-1440-claim-evidence-jump-back`、`t93-1440-evidence-to-claim-d04`。
     - T-95 文案与无障碍属性：`t95-1440-state-copy-consistent-and-enum-free`、`t95-1440-long-title-full-tooltip-and-busy`。
     - 闸门/四标签/导出/回放/快捷键：`t992-offline-gate-bar-copy-focus-1440`、`t992-offline-gate-bar-copy-focus-320`、`t993-offline-four-tabs-claims-filter-unified`、`t993-offline-export-preview-wording-hash`、`t994-offline-replay-timeline-bracket-targets`、`t991-offline-help-overlay`、`t991-offline-slash-disabled-recent`、`t991-offline-esc-pause-running`、`t991-offline-gate-ctrl-enter`、`1440-flow-gate-export`、`1440-command-palette`、`1440-export-modal-contrast`、`1440-gate-palette-command`、`1440-gate-summary-covers-board`、`1440-export-review-cards`、`1024-gate-workbench-compact`、`1024-workbench-width-clamp`、`1024-idle-welcome-stack`、`t100-offline-lazy-init-once-no-dup`、`t101-offline-cls-stable`，以及布局/触控/对比度族 `no-errors`、`no-external`、`no-overflow`、`contrast`、`touch40-gate`、`touch40-welcome`、`stage-readout-not-clipped`、`gate-contrast`、`visual-v3` 等。
   - 它们都在**非 `?embed=1`** 环境运行（不会触发 T-110 导览）。因此：**新指引如果只在 `?embed=1` 启动且非 embed 完全不改变布局/样式/DOM，`selftest` 天然不受影响**；若新指引在非 embed 也默认开启或修改了全局 `:focus`、`.btn`、`#app` 样式，则必须过以上 228 项。这也是推荐「新指引默认只在 `?embed=1`（或显式 URL 参数/按钮触发）激活，非 embed 零行为变化」的最有力论据（符合现有 `initT108Embed` 头部注释「非 embed 模式零行为变化」原则）。

5. **`tests/redteam/t92-export-replay.mjs`**（导出/回放红队，正常路径 **115 项**检查通过；源码共 123 个 `record('...')` 调用点，其中 8 个 `*-scenario-error` / `global-scenario-error` 仅在异常 `catch` 分支以 `passed=false` 记录）：
   - 静态 7 项：`static-fingerprints`、`static-legacy-unchanged`、`static-site-unchanged`（**硬编码 `site` 指纹，改 `site` 必红**）、`static-release-matches-build`（**硬检查 release 与重建一致，改 `src` 不重建 release 必红**）、`static-no-key-storage-patterns`、`static-web-no-innerhtml`、`static-t92-contract-patterns`。
   - 离线导出/回放/定位关键 ID（全部 `record` 字面值，与导出回放路径直接相关）：
     - 导出前/弹窗：`offline-idle-no-replay-box`、`offline-replay-box-pre-export`、`offline-export-modal-unified`。
     - 哈希/下载/预览：`offline-download-hash-consistent`、`offline-download-toast-retained`（**检查下载后 toast 保留——注意在非 embed 下测，`#toast` 可见；若在 embed 下手动加 toast 样式覆盖会被 `html.embed #toast{display:none}` 与 `t98` 冲突**）、`offline-copy-hash-success-failure`、`offline-preview-plaintext-toggle`、`offline-preview-toggle-collapse`、`offline-export-close-reopen-stable`、`offline-preview-200k-truncation`。
     - 引用跳转：`offline-dossier-refs-real-buttons`、`offline-evidence-ref-jump`、`offline-artifact-ref-jump`。
     - 回放：`offline-replay-record-badge`、`offline-replay-readonly-result`、`offline-replay-trace-synced`、`offline-replay-trace-focus`、`offline-replay-locators`、`offline-replay-inconsistent-synthetic`、`offline-replay-failed-synthetic`、`offline-replay-restore-consistent`、`offline-replay-badge-after-export-stale`、`offline-replay-badge-recovers-after-dossier-select`。
     - 失败态与恢复：`offline-export-failure-modal`、`offline-export-retry-recovers`、`offline-download-failure-and-retry`、`offline-hash-unavailable-fallback`。
     - 工作台/调宽回归与 320/1024 视口：`offline-t91-resizer-regression`、`offline-t91-tab-keys`、`offline-t91-close-reopen-tab-width`、`offline-320-export-modal-fit`、`offline-320-export-close-touch`、`offline-320-toast-avoid-footer`、`offline-320-preview-internal-scroll`、`offline-320-drawer-replay-locate`、`offline-320-tab-key-end`、`offline-1024-export-modal`、`offline-1024-workbench-no-overflow`。
     - 底线：`offline-no-external-storage-zero`、`offline-1440-no-dup-ids`（**DOM 内不得出现重复 id**：指引层若重复挂载且写死 `id="t113Guide"` 而不先移除旧节点，会直接触发 `no-dup-ids` 检查——挂载前必须先 `byId('t113Guide')?.remove()` 或复用单例节点！）、`offline-1024-console-errors-zero` 等。
   - **注意 `t92` 使用 `closureEval`**（`Debugger.setBreakpointByUrl` 在 `function openExportModal` 行 column 0 打断点）来读写 `app.js` 闭包内的 `view` / `createRuntime` 做合成回放不一致/导出失败测试——再次强调不要改变 `app.js` 或破坏 `minifyJsWhitespace` 保留 `function` 前换行与 `openExportModal(kind, triggerEl)` 签名保护的逻辑。

6. **`tests/redteam/t90-crosslink.mjs`（交叉定位红队，100 项记录：98 pass + 2 info）、`scripts/t103b_audit.mjs`（83 项）、`scripts/t103_audit.mjs`（34 项）**：
   - `t90` 与离线定位相关的 ID：`offline-reg-1440-gate-jump`、`offline-reg-1440-review-jump`、`offline-reg-1440-finding-jump`、`offline-reg-1440-no-dup-ids`、`offline-reg-1440-console-zero`、`offline-reg-1440-storage-zero`、`offline-reg-1024-inline-close`、`offline-reg-320-drawer-focus-esc`、`offline-reg-320-close-return`、`offline-reg-320-no-dup-ids`；其余 `cloud-link-*`/`cloud-filter-*`/`cloud-cite-*` 覆盖云端跳转/高亮/返回条（如 `cloud-link-claim-target-highlight`、`cloud-mobile-320-target-highlight`）。静态 `static-harness-unchanged` / `static-site-unchanged` / `static-release-matches-build` 为指纹与确定性锁。
   - `t103b_audit.mjs` 83 项：由 24 个字面 ID 模板在多视口展开，例如 `t103b-sidebar-controls-${tag}`、`t103b-idle-open-${tag}`、`t103b-idle-detail-content-${tag}`、`t103b-idle-detail-geometry-${tag}`、`t103b-rail-no-center-shift-${tag}`、`t103b-idle-esc-focus-return-${tag}`、`t103b-320-drawer-detail-return-${tag}`、`t103b-modal-focus-trap-${tag}`、`t103b-keyboard-roving-enter-${tag}`、`t103b-keyboard-esc-return-${tag}`、`t103b-waiting-sidebar-rerender-${tag}`、`t103b-waiting-reviewer-real-data-${tag}`、`t103b-waiting-collab-structure-${tag}`、`t103b-waiting-collab-geometry-single-overlay-${tag}`、`t103b-node-detail-roundtrip-${tag}`、`t103b-collab-esc-return-trigger-${tag}`、`t103b-trace-cache-timeline-${tag}`、`t103b-collab-gate-jump-${tag}`、`t103b-done-conductor-detail-${tag}`、`t103b-done-collab-${tag}`、`t103b-single-overlay-detail-blocks-palette-${tag}`、`t103b-single-overlay-palette-blocks-detail-${tag}`、`t103b-reduced-motion-respected`、`t103b-zero-console-storage-external`。
   - `t103_audit.mjs` 34 项：渐进披露 `t103-first-interaction-single-init-${tag}`、`t103-entry-collapsed-progressive-${tag}`、`t103-details-toggle-motion-${tag}`、`t103-start-first-frame-${tag}`、`t103-running-collapsed-${tag}`、`t103-waiting-gate-current-others-collapsed-${tag}`、`t103-summary-user-expand-collapse-${tag}`、`t103-done-finalize-current-others-collapsed-${tag}`、`t103-reduced-motion-respected`、`t103-zero-console-storage-external`（多视口展开凑成 34）。

7. **`tests/redteam/t102-final.mjs` / `t97-final-audit.mjs` / `t89-baseline-audit.mjs` / `t30a-materials.mjs` / `t30b-site-chrome.mjs` 与 `scripts/g3_material_check.mjs`**：
   - 落地页结构/材料：
     - `t30b` 3 项：`site-chrome-4-viewports`（320×640 / 768×1024 / 1024×768 / 1440×900 无横向溢出、img/script=0、1 个同源 iframe 且宽高足够、双 CTA 可见等）、`site-chrome-csp`（`default-src none` + `connect-src none` + `frame-src self`）、`site-visual-v3`（body 13px/1.45/system-ui 等计算样式）。
     - `t30a`（本地段）：`t30a site-csp-strong`、`t30a site-static-tags`（img/script/audio/video/source/object/embed 均为 0，仅 1 个 `/harness?embed=1` iframe 带 title/referrerpolicy，除 data: favicon 外无其他 `<link>`）、`t30a site-link-count-zero`（已知非阻断 P2）、`t30a site-http-urls-allowed`、`t30a materials-metrics-consistency`、`t30a checklist-canonical-values` 等。
     - `g3_material_check.mjs` 25 项：`csp-strong`、`no-script-image-video-external-resources`、`three-highlights`（检查 `site` 文本含 `证据门控`、`审稿对抗 + 人工闸门`、`离线可复现 + 云端增强双轨` 及 `离线单文件 925,908 B` 等——**注意 `three-highlights` 硬编码要求 `site` 里出现 `'离线单文件 925,908 B'` 原句**！所以改 Harness 字节后若 `site` 里 `离线单文件 925,908 B` 被改掉，`g3_material_check` 自己的 `three-highlights` 也会失败，除非同步改 `scripts/g3_material_check.mjs`（工程可改）——而改 `g3_material_check` 里那个字符串又会触发 `t97`/`t102` 对 `'离线 925,908 B'` 的源码子串断言，进一步印证必须走「红队 + 工程联合指纹同步」流程，不能零成本偷改 `site` 字节标签）、`raw-data-facts-present`（要求 `RAW_FACTS` 中 `'离线 925,908 B'` 出现在 `site` 文本）、`release-fingerprints-unchanged-and-in-page`（锁 `EXPECTED.offline` legacy、`EXPECTED.cloud`、`EXPECTED.site` 的精确 bytes+sha 及页面内短哈希）、`no-exaggeration-or-unverified-claims`（禁夸张词）等。
   - 性能与发布指纹检查 ID：
     - `t102` `perf` 段：`perf-offline-first-screen`、`perf-offline-visible-opacity-caveat`（已知非阻断 P2）、`perf-cloud-first-screen`、`perf-offline-cls`、`perf-cloud-cls`、`perf-cloud-cta-ready`、`perf-first-screen-js-gzip`、`perf-css-gzip-margin`（要求 `224933 - harnessGzip >= 1536`）、`perf-size-aspirational-bytes`（P2）。`visual` 段模板 ID：`offline-waiting-human-${tag}`、`offline-workbench-tabs-${tag}`、`offline-replay-timeline-${tag}`、`offline-export-preview-${tag}`、`offline-crosslink-${tag}`、`offline-console-storage-${tag}` 等（以及 landing 系列 `landing-entry-${tag}`）。
     - `t102` `release` 段：`release-four-fingerprints`(P0)、`release-legacy-byte-identical`(P0)、`release-doc-consistency`、`release-site-text-consistency`、`release-g3-material-check-consistency`、`release-deploy-script-consistency`。
     - `t97`：`release-doc-site-g3-consistency`(P0)、`fingerprint-legacy-bytes-sha-unchanged`(P0)、`gate-harness-ui-selftest`(P0)、`gate-t30b-site-chrome` 等。
     - `t89`：`fingerprint-harness`、`fingerprint-site`、`fingerprint-legacy`、`fingerprint-cloud`（模板 `record(\`fingerprint-${k}\`, ...)` 硬编码 `EXPECT` bytes/sha）。

### 5.3 指纹/哈希锁定「必改 vs 可保」矩阵（改造规划必读）

| 改动动作 | 立即失败的门禁（不改 `tests/redteam/` 时） | 能否靠工程侧同步 `scripts/`/`site`/文档绕过？ |
|---|---|---|
| **只改 `src/ui/harness.js` / `harness.css`，不重建 `release/study-agent-harness.html`** | `perf_budget`（`matchesRelease:false` 或确定性差异）、`t96` / `t100`（`perf_budget` ok 断言）、`t90 static-release-matches-build`(P0)、`t92 static-release-matches-build`、`t102 build-twice-deterministic-and-matches-release`、以及任何读取 `release` 检查新行为的测试 | **不能**。源码与 release 必须同步重建提交（`release/` 归工程） |
| **重建后 `release/study-agent-harness.html` bytes/sha 改变**（哪怕只删一个死函数） | ① `t90 static-harness-unchanged`（硬编码 `925908` + `58fdc...`）<br>② `t89 fingerprint-harness`（`EXPECT.harness` 硬编码）<br>③ `t97 release-doc-site-g3-consistency`(P0)（`EXPECT.harness` + `g3Src` 硬编码子串）<br>④ `t102 release-four-fingerprints`(P0)（`EXPECT` 硬编码）<br>⑤ `t111 static-harness-fingerprint-synced`（`deploy_release.mjs` 必须匹配新 bytes/sha；`site/index.html` 必须含 `离线 新字节 B` 与**新短 sha**） | **不能仅靠工程侧绕过**：`t90`/`t89`/`t97`/`t102` 直接拿文件实际 sha 比脚本里的硬编码旧 sha，除红队更新这些脚本中的 `EXPECT`/`925908` 值外无解。工程侧可做的是同步 `scripts/deploy_release.mjs` `EXPECTED.harness` 并配合红队把 `site` 文案、`g3_material_check` 一起更新到新指纹 |
| **连带修改 `site/index.html`**（字节从 32620 改变、sha 从 `e91eab59…` 改变） | 上述全部之外再追加：<br>• `t90 static-site-unchanged`(P1)<br>• `t89 fingerprint-site`<br>• `t92 static-site-unchanged`<br>• `t102 release-four-fingerprints`（site 项）<br>• `g3_material_check` 的 `EXPECTED.site`（脚本可工程改，但红队 t97/t102 又检查 `g3Src` 含旧 `32620` 与新 site sha） | **强烈建议本次不改 `site/index.html` 的非必要内容**；若仅为通过 `t111` 而不得不把 Harness 新字节/新短 sha 写进 `site`，则同样必须红队同步上述 site EXPECT。这也是「任务卡必须先派红队同步 EXPECT 或给工程明确的哈希同步授权边界」的原因 |
| **尝试修改 `src/ui/app.js`、`src/ui/styles.css`、`src/ui/template.html`、`src/harness/*`、`src/data/*`、`web/*`** | `t111 static-forbidden-dirs-and-shared-ui-unchanged`(P0)、`t103c static-shared-ui-locked-hashes`、`t111-canvas.test.js`（共享 UI sha 锁）、`t112`（sha 锁）、`t103b`（sha 锁）、`t100` 等 | **禁止**（除特殊任务书显式解禁并经红队契约先行确认外；本次审计结论就是全部绕开这些文件，用 `harness.js`/`harness.css` + `build_harness.mjs` 打包层完成） |
| **修改 `scripts/build_harness.mjs`** | `t111`/`t103d`/`t100`/`t101` 的源码片段断言（保留 `minifyJsWhitespace(bundleForMin)`、不出现 `minifyCssWhitespace(` 或 `bundleProtected`、保留 `data-lazy-block` 等）；`t92 closureEval` 对 `function openExportModal(kind, triggerEl)` 行号/column 0 断点；`perf_budget` 两次构建确定性 | **工程可以做（`scripts/` 归工程）**，前提是满足上述字符串保留、行首断点与确定性约束（§4.4 A2 的摇树方案已按此设计） |
| **新增指引 CSS 导致 `duplicateSelectors` 从 479 增加 / 或减少（≠479）或 `overriddenDeclarations` ≠287** | `t112-type-scale.test.js`（`assert.equal` 479/287）；若减少 `overriddenDeclarations` 到 <297 但仍 `!==287` 也只撞 `t112`，不影响 `t111`（`t111` 是 `<=479` 和 `<297`，只要不低于没问题——但减少 `duplicateSelectors` 到 `<479` 满足 `t111`/`t100`，只是撞 `t112` 的精确 `===479`） | **工程可以改 `tests/unit/t112-type-scale.test.js`**（`tests/unit/` 归工程，但须走 PR 并说明这是收紧/同步精确计数而非放宽上限；`t100` 的 `<=479` 字符串因 `t111` P0 不能动，保持原样即可） |

### 5.4 推荐的改造顺序（供后续任务卡参考，本次不执行）

1. **先定契约与红队任务卡**：明确新「分步高亮指引」是**替换 T-110 自动循环**还是**叠加于其上**。若希望改动最小、最快过门禁，推荐**保留 T-110 的 `data-tour` 状态名（`run`/`gate`/`wb-*`/`replay`/`idle`）、首停 4.2s 节奏、720ms 单步间隔、`<600px` 跳过工作台轮播、`pointerdown`/`keydown`/`touchstart`/`wheel` 写 `idle` 并清定时器的接管行为、`#btnReset` 点击恢复自动演示的行为**，只把「纯自动切界面」升级为「自动切界面 + 当前步骤高亮环与说明气泡（上一步/下一步/跳过）」。这样 `t108-embed` 15/15 和 `t98` 源码正则都能**零改动保留**，工程量与红队协调成本最低。
2. **顺带修复 T-110 已实测的 `wb()` 窄屏 bug 时要注意**：如果把 `wb()` 改为同时识别 `#workbench.open`（≤1023 抽屉态），768px 下轮播结束后抽屉会被正确关闭（体验更好），且不影响 `t108-embed`（它只在 1440 断言 `wbOpen`）；但**不要改变 `<600px` 跳过轮播的 `tabs = innerWidth < 600 ? [] : [...]` 字面量**（`t98:125` 正则锁定该字面量）。`data-tour="boot"` 也不要随便补——虽然 `t108` 目前不测 `boot`，但若加 `boot` 会延迟 `run` 出现时间（需保持 `embed-auto-running` 在 800ms 时已处于 `已暂停`），如要补 `boot` 必须在 `start()` 内同步转入 `run` 或保留极短初始态。
3. **预算先行（先写失败测试）**：在动指引代码前，先把 §4.4 A1（`harness.js` 3 个死函数）+ A2（`build_harness.mjs` 白名单式摇掉 10 个浏览器不用声明）做进分支，跑一次临时目录构建（不先提交 release 时可用 `--out /tmp/...` 验证）确认 gzip9 降到约 **220,464 B**（余量 ~2,933 B），再叠加指引 UI 代码；指引 CSS 严格按 §3.5 全新唯一选择器编写，确保 `duplicateSelectors=479`、`overriddenDeclarations=287` 不变（或同步更新 `t112` 精确计数测试）、`important=19`、`deadTokens=0`。
4. **同步构建 `release` 并走红队 EXPECT 哈希同步 PR 流程**：由工程更新 `scripts/deploy_release.mjs`、`scripts/g3_material_check.mjs`（如需）、`site/index.html` 指纹展示文字与 `docs/qa/g3-landing-deploy.md` 追加新章节（不删改历史段落，因为 `t102`/`t97` 的 `g3Doc.includes(...)` 仍检查历史 `'925,908'` 与 `'32,620'` 字符串存在），由红队同步 `t89`/`t90`/`t92`/`t97`/`t102` 中锁旧指纹的 `EXPECT` 后跑全量门禁（`npm test`、`selftest`、`t108-embed`、`t111_audit`、`t111-canvas.mjs`、`t103c`、`t103b_audit`、`t103_audit`、`t90`、`t92`、`t102 --sections visual,release,perf`、`g3`、`t30a --no-network`、`t30b`、`perf_budget`、`check`、`privacy`）。

---

## 6. 工程实现后验证记录（T-113 追加章节，非审计原文）

> 本章节为工程负责人按用户 T-113 实现任务卡在本分支完成后追加的实测记录；上方 §0–§5.4（前 624 行）为审计原件原文，未改一字。所有结果均来自本沙箱真实 Node / 真实 Chrome 命令，非设计隔离副本数字转述。结构化真人 5 秒 / 60 秒 / T0–T1 仍为 **0/0**；本轮**未部署**（不尝试 SSH、不伪造线上结果）。

### 6.1 分支、红态先行与改动范围

- 分支：`feat/t-113-demo-guidance`，从 `origin/main` = `2dcbe6fa7764438507c825716f3ded2b6c228d1d` 拉出。
- 提交顺序：① 入库两份原件（`design/t-113-demo-guidance.md`、`docs/qa/t-113-demo-hooks.md`，SHA-256 分别为 `ca2b803959904fc9ad4a06a3633cc659e29158d9bff0e30341ebcbe9fc7d8b21`、`43727075ae1f867e4a109a877a7b0c3e26248fbff950ff94d0c4ea7782b04712`）；② 先提交失败测试 `2a3d4df`（`t113-demo-guidance.test.js` 10 项 + `t98` 站点边框增强断言：实测 **3 pass / 9 fail**，其中 3 项为旧代码已满足的非 embed / `wb-trace` pointerdown 回归项）；③ 最小实现使其全绿并补齐用户要求的缺陷修复与预算回收。
- 改动文件（均在任务卡显式授权范围内）：
  - 产品层：`src/ui/harness.js`（删 A1 三死函数 + 替换 `initT108Embed`）、`src/ui/harness.css`（末尾追加 5 条规则，原规则一字未改）、`src/ui/harness-template.html`（`<!--__APP_SCRIPT__-->` 紧前插入静态 `#tgBar`）、`site/index.html`（`--bd` 自引用修复 + Harness 数字/短哈希/整页 gzip 标签同步）、`release/study-agent-harness.html`（确定性重建产物）。
  - 构建与脚本：`scripts/build_harness.mjs`（新增 `tokenizeForStrip` / `stripUnreferencedModuleDecls` 与显式白名单 `BROWSER_STRIP_DECLS`，`minifyJsWhitespace` 本体与 `openExportModal(kind, triggerEl)` 保护未动）、`scripts/deploy_release.mjs`、`scripts/g3_material_check.mjs`（指纹常量同步）、新增 `scripts/t113_guide_check.mjs`（真实 Chrome 验收与截图脚本）。
  - 测试与文档：`tests/unit/t113-demo-guidance.test.js`（新增 10 项纯增量测试）、`tests/unit/t98-visual-language.test.js`（新增 `--bd` 定义与 21 处消费点断言，原断言全保留）；按用户第 6 条显式授权仅更新 `t89`/`t90`/`t92`/`t97`/`t102`/`t30a` 中锁旧 `bytes`/`sha256`/字节标签的常量（布尔逻辑与阈值零改动，`t30a` 允许字节数组只追加不删除；`t30a` `CANON.urls` 同步为新候选值，门禁统一用 `--no-network`，不声称线上已更新）；`docs/qa/g3-landing-deploy.md` 末尾追加 §47（历史 §1–§46 不动）与本文件追加 §6。
- 未触碰硬约束禁改文件：`src/ui/app.js`、`src/ui/styles.css`、`src/ui/template.html`、`src/harness/*`、`src/data/*`、`web/*`、`scripts/perf_budget.mjs` 阈值、`tests/redteam/t108-embed.mjs`（一字未改）、legacy `release/study-agent.html`（逐字节不变，`699,675 B` / `39c4d3fc…13ba`）与云端 `release/study-agent-cloud.html`（`294,813 B` / `2e74c782…ab09`）。

### 6.2 相对两份规格的显式偏离（均由用户任务卡覆盖或修正参考实现缺陷）

1. **自动终点停驻位置与关抽屉**：设计附录 C 在自动轮播结束时停在 K=5 工作台 trace 打开态；用户任务卡明确要求「自动段走完永久停驻闸门」并「轮播结束关抽屉并解除 `inert`」。实现为 `i >= tabs.length` 时若 `wb()` 为真则真实点击 `#btnWbClose`，随后 `stop(); K = 1; paint()`：`data-tour='idle'`、抽屉关闭、`#center` 无 `inert`、导览条回到 `body` 显示 `2/3 · 人工闸门拍板定稿`，永久停驻（内宽 `<600` 在 4.2s 闸门首停后直接走到同一终点）。`trace` 步进入时仍自动触发一次 `#wbPanel [data-replay]` 真实只读回放。
2. **落地页 `--bd` 修复与 A1+A2 构建摇树**：设计规格原文曾建议不改 `site/index.html`、不改构建脚本；用户任务卡第 3、4、6 条明确推翻该范围限制。实现时仍遵守：不改 `minifyJsWhitespace` 算法与换行策略（t92 断点兼容）、不动 `perf_budget` 任何上限与收紧线、不在 `site` 加 `<script>` 或改 CSP。
3. **`wb()` 用真实打开态而非 rect 启发式**：设计附录 C `wb()` 用 `getBoundingClientRect()` 宽度与位置判断；实现改为 `w.classList.contains('open') || b.getAttribute('aria-expanded') === 'true'`（`syncLayout` 中 `aria-expanded` 在 ≤1023 精确映射 `mobileWbOpen`、在 >1023 精确映射 `view.wbOpen`，`#workbench.open` 同时覆盖抽屉 DOM 类）。轮播中的页签点击限定 `#wbTabs [data-wb-tab=...]`，避免误点流内 `app.js:1152` 同名 `data-wb-tab` 快捷按钮。`waiting()` 用 `/等待人工|等你拍板/` 同步兼容 T-95 异步改写前后的真实文本。
4. **`#tgBar` 首帧防闪现**：附录 C 尾行在初始化时立即 `BAR.style.display = ''`，会让非 RM 模式在 `at(320, start)` 前的 320ms 内 6 块面板无 `top` 同时堆叠显示。实现保留模板内联 `display:none` 直到首次 `paint()`（`start()` 内同步只显当前面板后清内联样式），跳过后才用 `.tgOff` 隐藏，不破坏 CSS `:has()` 弹窗隐藏。
5. **单次用户重置只执行一次 `resetDemo` + 按住重置即停**：附录 C 对 `#btnReset` 捕获 click 直接调 `replay()`（内部再 `click(btnReset)`）会让一次真实用户点击触发两次重置。实现拆为 `restart()`（清定时器、恢复 `ON`、关工作台、`setTour('replay')`、`at(420, start)`）与无参签名 `function replay() { restart(); click(byId('btnReset')); }`（保留 t98 `/function replay\(\)/` 正则）：用户点真实 `#btnReset` 走捕获 `restart()` 并让原事件自然到达原生 handler（`resetClicks === 1` 由单测与 Chrome 锁定）；导览「重播」按钮走 `replay()`。`onUserTakeover` 不再排除 `#btnReset` 的 `pointerdown`，按住重置按钮未松开也立即停旧单步（修本审计 §1.4 实测竞态）。

### 6.3 预算、CSS 卫生与指纹实测

- Harness：基线 `925,908 B / gzip9 222,479 B` → 最终 **`920,035 B / gzip9 221,303 B`**（净省 **5,873 B raw / 1,176 B gzip9**），sha256 **`14d54d94a3653b7bab6ee53d35a9b0baa2a086d2c457bc52d9ac70b56befc1ac`**（短 `14d54d94…c1ac`）。收紧线 `223,397` 余量 **2,094 B**；硬上限 `224,933` 余量 **3,630 B（≥1,536）**；raw 上限 `962,086` 余量 **42,051 B**。`deterministic: true`、`matchesRelease: true`。
- CSS 卫生（`perf_budget` 实测）：`rules=1097`（+5 新规则）、`duplicateSelectors=479`（精确等于 479）、`overriddenDeclarations=287`（精确等于 287）、`important=19`、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`。
- 落地页：最终 **`32,634 B / gzip9 9,868 B`**，sha256 **`f3cfc20c3567fa6d90eb78b82b20d7d8f29c56e511f1995e8a4c9c4cd4d88edc`**（短 `f3cfc20c…8edc`）。`--bd` 计算值为 `1px solid #e6e6ea`；全样式表 `var(--bd)` 恰好 **21 处**（修复前 22 处含 1 处自引用），分别位于 21 条规则的边框声明中。

### 6.4 两个缺陷修复的实测证据

1. **768 抽屉不关修复（`#workbench.open` / `mobileWbOpen` / inert）**：
   - 落地页外层 `768×1024`（iframe 内宽 720，drawer 模式）实测：轮播 `wb-artifacts` 时抽屉确实打开（`#workbench.open === true`、`#btnWbToggle aria-expanded === 'true'`、`#center` `inert` 存在）；轮播自然结束后（`data-tour === 'idle'`）：`#workbench.open === false`、`aria-expanded === 'false'`、`#center` 无 `inert`、`#scrim` 无 `.show`，`#gateCard` 与 `等待人工 · 3 项待处理` 保留、`#tgBar` 可见且挂在 `body`；再隔 6s 仍不重置。独立内宽 768 单页同项通过。
   - 对照不破坏接管契约：`wb-trace` 时向 `body` 派发 `pointerdown`（`t108` 原断言路径）工作台仍保持打开、页签 2.8s 内不变（`t108-embed` `embed-tour-user-takeover` pass）。
   - 截图：`private/t113/screenshots/landing-768x1024-carousel-drawer-open.png` 与 `landing-768x1024-drawer-closed-gate-dwell.png`。
2. **落地页 `--bd` 自引用修复**：
   - 真实 Chrome 计算样式实测：`--bd = 1px solid #e6e6ea`；21 条规则覆盖的所有边框边中 **248 个边**计算为 `≥1px solid`，**3 个**精确对应既有显式设计规则 `.def-row:first-child,.pr-row:first-child{border-top:0}` 与 `.links li:first-child{border-top:0}`（首项去顶边），**意外 0px/none 为 0**；`.snapshot` 四边计算值实测为 `["1px","1px","1px","2px"]`（顶/右/底来自 `--bd` 的 1px，左边为同规则后续 2px 强调边）。
   - 复核提示（供红队复现时避开假阴性）：Chrome CSSOM 对 `.snapshot` 这种「`border:var(--bd)` 后跟 `border-left` 长值覆盖」的规则会把 `border` 序列化为空 pending-substitution 长值文本（`cssText` 中不含 `var(--bd)`），因此验证 21 条规则应从作者 `<style>` 源计数，再查 `getComputedStyle` 判定真实渲染，不能靠 `style.cssText.includes('var(--bd)')`。

### 6.5 已完成门禁实测行（命令均在本分支真实执行）

| 门禁命令 | 实测退出码与结果 |
|---|---|
| `npm test` | **exit 0**，`tests 361` / `pass 361` / `fail 0`（既有 351 全保留 + T-113 纯增量 10 项；其中 `t98` 在原有测试内增加断言） |
| `node scripts/perf_budget.mjs` | **exit 0**，`ok:true`、`problems:[]`、deterministic 与 `matchesRelease` 全 true，CSS 卫生 `479/287/19/dead 0` |
| `node scripts/check.mjs` / `node scripts/privacy_scan.mjs` | 均 **exit 0**，`ok:true`，`privacyFindings:0` / `findings:[]`，数据源校验 ok |
| `node scripts/g3_material_check.mjs --strict` | **exit 0**，`ok:true`、`passed:25 / total:25`、`failed:0`（25/25） |
| `node scripts/deploy_release.mjs`（dry-run） | **exit 0**，本地四端 EXPECTED 与磁盘一致，输出 `DRY-RUN：未连接服务器、未改任何文件` |
| `node tests/redteam/t30a-materials.mjs --strict --no-network` | **exit 0**，`ok:true`、`openP0:0, openP1:0`（20/21，仅既有非阻断 P2 `site-link-count-zero`；links `not-run` 如实记录） |
| `node tests/redteam/harness-ui-selftest.mjs` | **exit 0**，**228/228**（`ok:true, passed:228, failed:0`） |
| `node scripts/cloud_ui_smoke.mjs` | **exit 0**，**133/133**（`ok:true, passed:133, failed:0`） |
| `node tests/redteam/t30b-site-chrome.mjs` | **exit 0**，**3/3**（`ok:true`，3 个 check 全通过） |
| `node tests/redteam/t108-embed.mjs`（未改红队脚本原文件） | **exit 0**，**15/15**（最终 `920,035 B` 构建） |
| `node scripts/t111_audit.mjs` | **exit 0**，**35/35**（报告 `ok:true, passed:35, total:35, failed:0`） |
| `node tests/redteam/t111-canvas.mjs --sections static,ui --strict` | **exit 0**，**615/615**（`total:615, pass:615, fail:0, notImplemented:0, notRun:0`；P0 53/53、P1 545/545、P2 17/17） |
| `node tests/redteam/t90-crosslink.mjs` | **exit 0**，100 项 **0 failed**（98 pass + 2 info，P0/P1/P2 failed 均 0） |
| `node tests/redteam/t92-export-replay.mjs` | **exit 0**，**115/115**（`passed:115, total:115, failed:0`，含 `closureEval` 行首断点合成态） |
| `node scripts/t103b_audit.mjs` / `node scripts/t103_audit.mjs` | 均 **exit 0**，**83/83** 与 **34/34**（`failed:0`） |
| `node scripts/t113_guide_check.mjs`（新增 T-113 Chrome 验收） | **exit 0**，**122/122**（`ok:true`），共产出 **63 张**四视口完整路径截图（`private/t113/screenshots/`）与 `private/t113/t113-chrome-report.json` |

### 6.6 补充套件实测行与基线说明（全部跑完后如实回填）

| 门禁命令 | 实测退出码与结果 |
|---|---|
| `node tests/redteam/t103c-agent-collab.mjs --sections all --out /tmp/t113-logs/t103c-all` | **exit 0**，报告 `ok:true`、`exitCode:0`、`summary: { checksTotal: 349, passed: 349, failed: 0, notRun: 0, failedBySeverity: { P0:0, P1:0, P2:0 } }`：非 gates 共 **337/337**（`static` 12 + `ui` 261 + `a11y` 50 + `regression` 14）+ `gates` **12/12**，即任务卡要求的 **337 + 12 全绿**（含 gate 内复跑 Node 361、selftest 228、cloud 133、g3 25、t30a openP0/P1=0、t30b、perf、t102 visual 96、t103b 83、t103 34、t90、t92 全过） |
| `node tests/redteam/t102-final.mjs --sections visual,release,perf --out /tmp/t113-logs/t102-vrp` | **exit 0**，`ok:true`、`exitCode:0`、`failedBlockingCount:0`、`checksTotal:113`、`visual` **96/96**；两条 `ok:false` 分别为：`severity:"info"` 的 `baseline-head-equals-origin-main`（特性分支提交 `2a3d4df` 未合并前 `HEAD !== origin/main` 的如实提示，合并回 `main` 后相等）与既有非阻断 P2 `perf-offline-visible-opacity-caveat`（`.welcome` 入场淡入 opacity 严格口径 ~227ms 中位，T-111 §45 / T-112 §46 已记录的同一既有项；本轮未改 `app.js`/`styles.css` 动画）。未运行 `t102` `deploy`/`regression` 段，因其中 `t102:1085` 与 `t97` 会主动发起 `ssh ... root@47.114.38.125` 探测，遵守本轮「不部署、不尝试 SSH」硬约束 |

- **`t89-baseline-audit.mjs` 说明（只读实跑，未改其非指纹断言）**：更新 `EXPECT` 后实测 `exit 0`、**58/60**，四个 `fingerprint-{legacy,harness,cloud,site}` 全部 `ok:true`；失败的 2 项 `static-site-no-external-resources` 与 `landing-zero-external-requests-and-resources` 为 T-89 旧脚本在基线 `2dcbe6fa` 上即存在的口径不符：`detail` 显示 `external: []`（真实外部请求为 **0**），失败仅因它把同源 iframe 请求 `/harness?embed=1` 计入「请求数 ≠ 1」，以及静态 `link:1` 就是 `<link rel="icon" href="data:,">`（与 t30a 已知 P2 `site-link-count-zero` 同源）。`git show 2dcbe6fa:site/index.html` 已含同样 1 个 `<link>` 与 1 个 `<iframe>`；本轮未新增标签/外链，按红线不删改这两处非指纹断言求绿。官方现行门禁 `t111-canvas`（615）、`t103c`（349）、`t102`（visual/release/perf）均已全绿。
- **PR 后验证计划**：本分支 PR CI（`.github/workflows/ci.yml`：`node --test` 全量、`scripts/check.mjs`、`scripts/privacy_scan.mjs`）通过后 squash merge 回 `main`；合并在本地切回 `main` 拉最新提交后，可在 `main` 复跑 `t102 --sections visual,release,perf`（此时 `baseline-head-equals-origin-main` 信息项亦满足），并启动本地预览实测 200；线上仍保持未部署状态。

