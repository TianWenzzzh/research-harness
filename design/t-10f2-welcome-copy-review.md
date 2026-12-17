# 欢迎空态文案走查（T-10F2）

> 任务：T-10F2（产品设计，只写 `design/`）  
> 日期：2026-12-17  
> 对照对象：`design/c2-spec.md` v1.1、`design/tokens.json` 1.1.0、当前实现 `src/ui/app.js` / `src/ui/template.html` / `src/ui/styles.css`、单文件产物 `release/study-agent.html`。  
> 走查方法：逐字比对规格 / tokens / 源码常量与模板；用真实 Chrome（headless + CDP，`file://` 加载 `release/study-agent.html`，临时脚本未入库）在 1440×900、320×640 两个视口读取实际渲染文本、布局与空输入 / 载入示例行为。  
> 口径：本走查只评审**文案与渲染一致性**，不代表 G1 Gate 已签核或用户测试通过；结构化 5 秒 / 60 秒 / T0–T1 仍为 **0 / 0**，仅 1 位用户自由反馈（非结构化）。

## 结论

**无需变更。** 当前欢迎空态的标题、3 条机制短句、定位边界句、「载入内置示例任务」（含辅助说明与一键填充并启动行为）、空输入提示均与 `c2-spec.md` v1.1 / `tokens.json` 1.1.0 逐字一致，文案没有超出能力边界或使用未验证声明。

- **未修改** `design/c2-spec.md` 与 `design/tokens.json`。
- **给工程的精确同步清单：无（无需变更）**；本任务未改 `src/`、`tests/`。

---

## 1. 逐条走查

| # | 走查项 | c2-spec / tokens 规定 | T-10C 实现与位置 | 实际渲染 / 行为（Chrome） | 结论 |
|---|---|---|---|---|---|
| 1 | 欢迎空态标题 | **“开始一项科研任务”**；15.5px / 700、`#101828`、行高 snug、字距 -0.01em（`c2-spec.md` §3.3、§5.2；`tokens.states.idle.welcome.title`、`tokens.typography.roles.welcomeTitle`） | `src/ui/app.js:603`：`<h2 class="welcome-title" id="welcomeTitle">开始一项科研任务</h2>`；`src/ui/styles.css:266`：`font-size:15.5px;font-weight:700;line-height:1.35;letter-spacing:-.01em;color:var(--text)` | 文本完全一致；计算样式 `font-size:15.5px`、`font-weight:700`、`color: rgb(16, 24, 40)`；1440 欢迎块宽 512px（≤ 720px 上限） | **一致** |
| 2 | 定位边界句（F-04） | 固定全文：“当前版本：科研协作 Harness + 内置数据分析演示。真实公开证据 3 条 UCI 来源 + 2 条演示语料（demo_corpus）；文献检索、论文全文写作、模型调用不在本版。”；11.5px / 400、`#475467`、行高 1.55；不折叠、不只放 tooltip / placeholder（`c2-spec.md` §2.4、§3.3） | `src/ui/app.js:80`（`WELCOME_BOUNDARY`）、`app.js:604` 渲染为可见 `<p class="welcome-boundary" id="welcomeBoundary">`；`styles.css:267`：`font-size:11.5px;font-weight:400;line-height:1.55;color:var(--text-2);word-break:break-word` | 文本逐字一致；计算样式 `font-size:11.5px`、`line-height:17.825px`；1440 与 320 均完整显示、`scrollWidth ≤ clientWidth`、`scrollHeight ≤ clientHeight`，无截断；320 下自然换行 | **一致** |
| 3 | 机制短句 1 | `多个科研 Agent 分工，接力完成 7 个阶段`（`c2-spec.md` §3.3；`tokens.states.idle.welcome.mechanismLines[0]`） | `src/ui/app.js:82`（`WELCOME_MECHANISMS[0]`），`app.js:599-605` 渲染为 `<ol aria-label="协作机制">` 内 `<li class="welcome-mech">` | 文本逐字一致；`<ol>` 语义、序号徽标 18px、正文 12px / 500、`#101828` on `#f9fafb`；与 `ROLES`（6 个角色）和 `STAGE_DEFS`（7 个阶段）事实一致 | **一致** |
| 4 | 机制短句 2 | `证据与数字可追溯，点开就能看到依据`（`tokens.states.idle.welcome.mechanismLines[1]`） | `src/ui/app.js:83`；同 `app.js:599-605` | 文本逐字一致；实现中草稿主张可点击（`data-claim`）、审稿 finding 与证据卡有“证据 → / 查看证据 → / 在证据台账中查看”入口（`app.js:708, 778, 810, 1230`），“点开就能看到依据”与行为一致，不夸大 | **一致** |
| 5 | 机制短句 3 | `审稿拦截 → 人工拍板：被拦下的内容，处理前不能定稿`（`tokens.states.idle.welcome.mechanismLines[2]`；含 F-02 要求的「审稿拦截 → 人工拍板」） | `src/ui/app.js:84`；同 `app.js:599-605` | 文本逐字一致；与闸门契约一致：open blocker 禁止定稿，处理方式为接受 / 改写 / 写理由覆盖，覆盖记 `overridden` 且不算系统通过（`app.js:870-879`、`gateCardHTML`） | **一致** |
| 6 | 次级入口「载入内置示例任务」 | 按钮文案 **“载入内置示例任务”**；次按钮样式（白底、1px `#cfd5df` 边、`#101828` 字、12.5px/600、`7px 12px`、圆角 6px）；同行 / 下一行辅助说明 11px `#5d6675`：“一键填充内置演示问题并开始运行 · 离线 · 0 模型调用”；仅 idle 与运行失败可重试态显示；点击一键填充并启动（`c2-spec.md` §3.3、§6；`tokens` `welcomeEmptyState.secondaryEntry`） | `src/ui/app.js:607`（按钮）、`app.js:608`（`welcome-hint`）；`styles.css:278-280`（`.welcome-entry`、`.welcome-btn`、`.welcome-hint`）；`.btn` 基础样式 `styles.css:86-91`；`loadBuiltInDemo()` `app.js:1607-1611` 先 `input.value = DEFAULT_QUESTION` 再 `beginRun(DEFAULT_QUESTION)`；`buildStreamHTML()` `app.js:886` 仅在 `idle` / `failed` 显示欢迎块 | 按钮文案与辅助说明逐字一致；样式 `font-size:12.5px`、白底、`#cfd5df` 边框；1440 点击后欢迎块消失、输入框显示内置演示问题且 `disabled=true`、状态芯片进入运行中；320 下按钮整行可见、位于视口内（`left/right` 不越界） | **一致** |
| 7 | 空输入提示 | “请先输入研究问题，或点「载入内置示例任务」一键开始”；点击「▶ 运行」不启动、不自动套用演示问题，焦点回输入框并显示提示 / toast（`c2-spec.md` §3.3、§6；`tokens` `states.idle.emptyInputRunBehavior`） | `src/ui/app.js:79`（`EMPTY_INPUT_HINT`）；`beginRun()` `app.js:1588-1595` 空输入时 `showToast(EMPTY_INPUT_HINT)` 并 `input.focus()`；`stepRun()` `app.js:1644-1651` 空输入亦给同一提示 | 文本逐字一致；1440 离线加载后输入框为空；点击「▶ 运行」后 toast 显示该句、焦点回到 `#questionInput`、输入框仍为空、欢迎块仍在、状态芯片仍为「待运行」 | **一致** |
| 8 | 输入框占位符（关联项） | 默认空值；中性占位符“输入你的研究问题…”，不得把内置演示问题当占位符（`c2-spec.md` §3.3；`tokens.components.composer.placeholder`） | `src/ui/template.html:71`：`<textarea id="questionInput" rows="1" aria-label="研究问题" placeholder="输入你的研究问题…" spellcheck="false"></textarea>`；`app.js:2421` 初始化 `input.value = ''` | 实际 `value === ""`、`placeholder === "输入你的研究问题…"`；与规格一致 | **一致** |

## 2. 一致性与证据

- **单文件产物同步**：`release/study-agent.html` 由当前源码构建，`tests/unit/c2-t10c-ui.test.js` 第 85–92 行校验“源码重建 = release 文件逐字节一致”；第 34–47 行校验标题、边界句、3 条机制短句、次级入口文案与提示、占位符、`读文献` / `写论文平台` 不出现。本轮 `node --test` 结果见任务回复。
- **文案事实核对**：
  - “3 条 UCI 来源 + 2 条演示语料（demo_corpus）”与 `public-samples/evidence-cards.source.json` 的 `real_public: 3`、`demo_corpus: 2` 及 `docs/product/prd-v1.md` v1.3 一致。
  - “0 模型调用 / 离线”与当前运行时（确定性规则与工具、无网络 / 模型调用）及 `docs/02-evidence-protocol.md` 口径一致。
  - 标题、机制句未出现“读文献 / 写论文平台”“AI 科学家全自动”“接管体力活”等越界或未验证表述。
- **真实 Chrome 渲染走查（临时脚本未入库）**：
  - 环境：Node v22.23.4；Google Chrome（`/opt/google/chrome/chrome`，headless + CDP）；`file://` 加载 `release/study-agent.html`；截图存 `private/t10f2-shots/product-welcome-1440x900.png`、`product-welcome-320x640.png`（按证据口径只存本地，不提交）。
  - 1440×900：欢迎块存在且宽度 512px；`#welcomeTitle` = “开始一项科研任务”；边界句完整无截断；3 条机制短句逐字匹配；按钮与辅助说明逐字匹配；输入框为空且可编辑；空输入点运行 → toast 精确匹配、焦点回输入框、未启动；点「载入内置示例任务」→ 欢迎块隐藏、输入框被填充且禁用、进入运行中；0 console error / JS 异常。
  - 320×640：页面无横向溢出（`scrollWidth - innerWidth = 0`）；边界句完整换行无截断；「载入内置示例任务」可见且可点、不越界；0 console error / JS 异常。
  - 备注：本轮 Chrome 走查聚焦文案、可见性、一键启动与空输入行为；未重跑产品全页对比度扫描（对比度口径见 `c2-spec.md` §9；欢迎块边界句 `#475467` on `#ffffff` = 7.69:1、辅助说明 `#5d6675` on `#ffffff` = 5.80:1、机制句 `#101828` on `#f9fafb` = 16.98:1）。

## 3. 非文案观察（本轮不改）

1. **文档任务标记早于实现**：`c2-spec.md` 头部与 `tokens.json` 的 `meta` 仍以 T-10B 为规格版本、状态写“待工程实现”，而 F-01–F-04 已由 T-10C 落地。这是文档元数据时点问题，不是欢迎文案冲突；本轮只做文案走查，不改规格 / tokens，避免引入无关变更。
2. **空输入提示同时覆盖「单步」**：`app.js:1644-1651` 在空输入点击「单步」时也给出同一提示；规格只明确「▶ 运行」行为，单步为非 P0 辅助，此延伸不改变文案且行为更保守，不构成偏差。
3. **“多个科研 Agent”未见误解证据**：当前唯一自由反馈未对该句提出异议；是否改为“6 个科研 Agent”需以后续结构化 5 秒 / 60 秒复测为准。当前不改 P0 文案，避免在 G3 前造成规格—实现—测试三方同步成本。

## 4. 建议（不产生同步清单）

- 保持当前欢迎空态文案冻结，直到 G3 前的结构化复测出现真实误解再单独立项。
- G3 正式落地页（[g3-landing-narrative-draft.md](g3-landing-narrative-draft.md) / [g3-landing-draft.html](g3-landing-draft.html)）沿用同一套定位边界句与「审稿拦截 → 人工拍板」表达，保证落地页与工作台首屏口径一致。
- 本走查不得被写成“5 秒 / 60 秒通过”或“G1 Gate 已签核”；结构化测试仍为 **0 / 0**，等待负责人按 `docs/research/user-test-kit.md` 复测。
