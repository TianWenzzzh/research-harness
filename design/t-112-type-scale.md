# T-112 全局字体层级统一（Type Scale）

## 1. 目标与边界

用户反馈「注意字体大小控制好，要有整体大局观念」。本轮不局限协作画布局部，而是对离线单文件工作台（`release/study-agent-harness.html`）全部可见文本做一次全局字号、行高、字重实测与层级收敛。

- 允许改动范围：`src/ui/harness.css`（集中 `:root` 变量 + 现有规则值收编 + 1 条字重兜底规则），不动 `src/ui/app.js`、`src/ui/styles.css`、`src/ui/template.html`、`src/ui/harness.js`、`src/ui/harness-template.html`、核心 Harness、云端与 legacy。
- 保持红线：正文与元信息字号 ≥12px、computed 字重不超过 600、不改圆角/间距体系、不换字体栈、不新增 `!important`。
- 不改任何既有测试断言、不放宽阈值：既有 343 项 Node 单测原样全部通过，新增 `tests/unit/t112-type-scale.test.js` 8 项纯增量契约测试（Node 总数 351）。

## 2. 实测方法与覆盖范围

- 工具：Chrome（CDP）只读打开本地 `release/study-agent-harness.html`，在 **1440×900 / 1024×768 / 768×1024 / 320×640** 四个视口逐一走完以下真实界面状态并抽取所有可见且有直接文本节点的元素之 `getComputedStyle`（字号、行高像素值与倍率、字重、字体栈）及获胜 `font-size` CSS 规则：
  1. 入口首屏（idle：`.welcome-title`、`.welcome-lead`、入口按钮与机制说明、侧栏/顶栏初始态）；
  2. 快速画像 / 新建研究弹层（`#newModal`）；
  3. 运行内置演示至「等待人工」主界面（顶栏、侧栏 6 角色、阶段条、对话流与流程区、人工闸门三栏与阻断摘要、底部 composer）；
  4. 协作画布面板（节点卡片、5 个产物 ID 边标签、`.t103b-canvas` 小标题与 meta、摘要条、`#collabTimeline` 时间线）；
  5. Agent 详情面板（`#agentDetail`）；
  6. 工作台 4 个页签（`artifacts` 产物、`evidence` 证据与主张、`gate` 审稿闸门、`trace` 运行轨迹）、页签条与产物页内「回放本次运行」（`.replay-box`）；
  7. 导出弹层（`#exportModal`）；
  8. 命令面板（`#harnessPalette`）与快捷键帮助弹层（`#harnessHelp`）及页面其余可见浮标/导览提示。
- 每个视口每轮采集 14 个状态，四视口合计每轮 **14,631 个可见文本节点样本**；改前与改后使用同一脚本、同一状态序列与同一采样条件。
- 原始证据：`private/t112/metrics-before.json`、`private/t112/metrics-after.json`（gitignored 本地验收产物），前后对照截图在 `private/t112/before/` 与 `private/t112/after/`。

## 3. 集中字体层级表（落地值）

所有层级在 `src/ui/harness.css` 唯一 `:root{...}` 块末尾集中声明 CSS 自定义属性，规则体内统一引用变量，不再逐处硬编码游离值：

| 层级 | 变量（字号 / 行高） | 字号 | 配套行高 | 字重 | 典型落位（全局，非局部） |
|---|---|---|---|---|---|
| **元信息 meta** | `--fs-meta` / `--lh-meta` | **12px** | **1.4**（多行说明）/ 1.2（单行紧凑标签） | 400（`--fw-regular`，强调徽标 500/600） | 侧栏 meta、阶段点/状态标签、composer 提示、时间线辅助文本、Agent 卡片次要信息、协作 5 个产物 ID 边标签（`--fs-meta`）、kbd、页脚 |
| **正文 body** | `--fs-body` / `--lh-body` | **13px** | **1.45** | 400 | `body` 基准（13px/1.45）、`.welcome-lead`、Agent 职责/边界/任务正文（`.t103b-duty` 等）、面板正文段落（`.t103-agent`、`.t103-panel.t103-collab`）、输入框 `.hp-input` |
| **次级 secondary** | `--fs-secondary` / `--lh-secondary` | **13px** | **1.4** | 500（强调项 600） | 侧栏角色名（`.agent-name`）、画布节点名（`.t103b-node-name`）、列表主文案与项标题、命令面板主项 `.hp-item-label`（原 12.5px 收编）、闸门固定条文案与按钮 `.gfb-text`/`.gfb-btn`（原 12.5px 收编） |
| **小标题 subtitle** | `--fs-subtitle` / `--lh-subtitle` | **14px** | **1.35** | 600（`--fw-semibold`） | 品牌名 `.brand-name`、闸门列标题 `.gate-col-head h2`、协作画布小标题 `.t103b-ghead h4`、Agent 详情小节 `.t103b-sec h3`、时间线标题 `.t103b-tl-h` / `.t103b-tl-head strong`、摘要标题 `.t103-summary-title`、空态标题 `.wb-empty-title`/`.ev-empty-title`、命令面板与快捷键帮助标题 `.hp-title`（原 12.5px 收编）、统计表强调数字 `.stat-table td.num`（原 15px 收编） |
| **标题 title** | `--fs-title` / `--lh-title` | **16px** | **1.4** | 600 | 顶栏主标题 `#taskTitle`（原 15px 收编）、协作/Agent 详情面板主标题 `.t103b-head-main h2`（原 15px 收编）、路线标题 `.route-title`、导出/快速画像弹窗标题 `.modal-head h2` |

**配套原则**：多行阅读倍率随层级上升收敛（正文 1.45 → 次级/元信息多行 1.4 → 小标题 1.35 → 展示大标题 1.3）；标题倍率保持舒展不拥挤（标题 16px 用 1.4，与共享样式既有 `.route-title`/`.modal-head h2` 一致）；字重全局只用 400 / 500 / 600 三档（`--fw-regular` / `--fw-medium` / `--fw-semibold`）。

## 4. 例外说明（明确登记，不含糊）

1. **入口展示大标题（唯一展示级，20px）**：`.welcome-title` = **20px / 1.3 / 600**。由既有 T-98 单测正则与 `selftest` `visual-v3`（`title.fs` 须 ∈ [20,24]）双重锁定，保留 `--fs-display:20px` 作登记变量，`.welcome-title` 规则原样不动。
2. **单行控件与徽标紧凑行高（1 / 1.2 / 1.25）**：按钮（`.btn` `line-height:1.2`）、键盘键帽/圆点徽标（`line-height:1` 如 `.stage-dot`、`.wb-badge`）与协作产物 ID 边标签（`.t103b-arrow-label` `line-height:1.25`，被 `t103d`/`t111` 单测精确字符串锁定）为保持固定按钮高度（桌面 32/36px、移动端 ≥40px）、圆点与键帽内联居中所需的组件行高，不改它们的行高以免破坏触控与对齐几何；其字号仍属于 12px 元信息档或 13px 档位。
3. **图标/符号字符字号**：`.t103b-close`（关闭字符图标 `font-size:16px;line-height:1`）与 `.welcome-entry-btn .we-arrow`（箭头符号 `font-size:14px`）是符号图形尺寸而非阅读文本层级，保留原字面量；数值本身也在 16px/14px 整数刻度上。
4. **只读锁定共享样式表 `src/ui/styles.css` 的行高来源**：`src/ui/styles.css`（SHA-256 锁定，任务红线禁改）对 `.modal-sub`、`.route-reason`、`.f-msg`、`.gate-claim-text`、`.tag` 等既有规则写了固定 `line-height:1.5/1.55` 或紧凑徽标行高；`harness.css` 内自主声明的 17 处松散元信息行高（1.5/1.55/1.6/1.7）本轮已收编到 `var(--lh-meta)`（1.4），共享样式表中未重复声明行高的既有段落沿用其 1.5/1.55 倍率（均属 1.4–1.55 舒适阅读区间，且无间距/溢出回归）。
5. **锁字面量但值已在档位的规则**：`body`（13px/1.45）、`.welcome-lead`（13px/1.45）、`.t103b-arrow-label`（12px）、`.t103b-live`（12px）因既有单测断言其精确 `font-size:XXpx` 字符串而保留原字面量，数值与本层级表对应档位完全一致。

## 5. 改前实测清单（4 视口 × 全界面共 14,631 样本）

- **实测字号共 7 种**：`12px`（12,098）、`12.5px`（106）、`13px`（2,201）、`14px`（125）、`15px`（53）、`16px`（40）、`20px`（8）。
  - **例外值 1 — `12.5px`（106 样本）**：`.hp-item-label`（命令面板主项标签，80 样本）、`.hp-title`（命令面板/快捷键帮助标题，8 样本）、`.gate-fixed-bar .gfb-text` 与 `.gfb-btn`（人工闸门底部固定条文案与按钮，各 9 样本）。定义于 `harness.css` 的 4 条规则。
  - **例外值 2 — `15px`（53 样本）**：`#taskTitle`（顶栏研究主标题，33 样本，15px 与小标题 14px 只差 1px 层级模糊）、`.t103b-head-main h2`（协作/详情面板主标题，8 样本）、`.stat-table td.num`（工作台证据统计表强调数字，12 样本）。定义于 `harness.css` 的 3 条规则。
  - **小字**：改前 computed **无 `<12px` 可见文本**（`styles.css` 里的 7.5px `.brand-badge` 与 11px `.tech-chip` 已被 `harness.css` 既有 12px 规则覆盖）。
- **实测字重共 4 种**：`400`（5,741）、`500`（2,839）、`600`（6,001）、**`700`（50）**。
  - **例外值 — `700`（50 样本）**：全部来自工作台「审稿闸门」页签里无 class 的裸 `<b>`（如「建议动作：」，规则命中为空），浏览器 UA 默认样式 `b{font-weight:bold}` 给它 700，因无 class 规则覆盖而漏网；虽然 CSS 文件内没有 `700` 字面量，**浏览器 computed 字重实际超标 700**。
- **实测行高倍率共 12 种**：`1`、`1.1`、`1.2`、`1.25`、`1.3`、`1.35`、`1.4`、`1.45`、`1.5`、`1.55`、`1.6`、`1.7`。其中 `harness.css` 内自声明的 `1.5`（9 处）、`1.55`（4 处）、`1.6`（3 处）、`1.7`（1 处，`.side-foot`）分散在 17 条元信息规则里，无统一倍率。
- **四个视口各自的字号集合完全相同**（均为上述 7 种）——不是响应式断点问题，而是规则层本身的半档与游离值问题。
- **补充专项：导出弹层与回放结果实测**（独立脚本 `private/t112/metrics-modal-extra-{before,after}.json` 与同名 `-export.png` / `-replay.png` 对照截图）：先用真实闸门 UI（`#gateConfirm`「接受修改 + 确认」）把 3 个阻断处理到 `可定稿`，再点击真实 `[data-export]` 按钮打开 `#exportModal`：
  - 改前导出弹层 4 视口共 **836 个可见文本样本**，字号 `[12, 13, 14, 16]`px、字重 `[400, 500, 600]`；改后同为 **836 样本**，字号同样 `[12, 13, 14, 16]`px、字重同样 `[400, 500, 600]`（12px 复核清单/局限说明 = 元信息档；13px `.modal-sub`/`.dp-section-title` = 正文/次级档；14px `.dp-head-title`「研究档案预览」= 小标题档；16px「研究档案已生成」h2 与内联 SVG 图表标题 `<text>` = 标题档字号）。
  - 点击工作台产物页 `.replay-box` 真实触发回放后，回放框实测 44 样本：改前/改后字号均为 **12px**（元信息档），字重均为 `400/500/600`。

## 6. 改后实测清单与前后差异

- **字号收敛为 5 种整数 px（四个视口均一致为 `[12, 13, 14, 16, 20]`）**：

| 字号 | 改前样本数 | 改后样本数 | 变化与归属说明 |
|---:|---:|---:|---|
| **12px** | 12,098 | **12,098** | 净变化 0：元信息档 `--fs-meta`，原有 12px 文本全部保持 12px |
| **12.5px** | 106 | **0** | 净变化 −106（清零）：迁移明细 `12.5→13` **98**（命令面板 `.hp-item-label` 主项标签与 `.gfb-text`/`.gfb-btn` 固定条文案按钮）+ `12.5→14` **8**（`#hpTitle` / `#harnessHelpTitle` 弹层小节标题） |
| **13px** | 2,201 | **2,099** | 净变化 −102：原有 13px 中有 **200** 样本（fw600 小节标题 `.t103-summary-title`、`.t103b-ghead h4`、`.t103b-tl-head strong`、`.t103b-sec h3` 等）升入 14px 小标题档，同时承接了 `12.5→13` 的 **98** 样本；2,201 − 200 + 98 = 2,099 |
| **14px** | 125 | **345** | 净变化 +220：承接 `13→14` **200** + `12.5→14` **8**（`.hp-title`）+ `15→14` **12**（`.stat-table td.num` 统计强调数字从 15px 半档降入小标题整数档）；125 + 200 + 8 + 12 = 345 |
| **15px** | 53 | **0** | 净变化 −53（清零）：迁移明细 `15→16` **41**（`h1#taskTitle` 顶栏主标题与 `h2#collabTitle` / `h2#agentDetailTitle` 面板主标题）+ `15→14` **12**（`td.num` 统计数字） |
| **16px** | 40 | **81** | 净变化 +41：原 40 样本（`.route-title` 与弹窗 `.modal-head h2`）保持 16px 不变，加上 `15→16` **41** 样本升入标题档；40 + 41 = 81 |
| **20px** | 8 | **8** | 净变化 0：唯一展示标题例外 `.welcome-title` 保持不变 |

> 迁移对账校验：总行数 14,631 前后一致；所有非零迁移仅上述 5 条路径（`12.5→13` 98、`12.5→14` 8、`13→14` 200、`15→16` 41、`15→14` 12），无其它字号迁移残留。

- **字重收敛为 3 种**：`400`（5,741）、`500`（2,919）、`600`（5,971），**`700` 样本从 50 降为 0**。`500` 增加来自 `.hp-item-label` 按次级档 `var(--fw-medium)` 对齐；所有原 UA `700` 的裸 `<b>` 由顶层唯一新规则 `body b,body strong{font-weight:var(--fw-semibold)}` 收为 600（特异性 `(0,0,2)` 只压 UA 默认样式，不覆盖任何 class 规则的 500/600）。
- **行高收敛**：倍率种类由 **12 种降为 11 种**（`1.7` 消除；`.side-foot` 及 16 处元信息松散行高全部归 `--lh-meta` 1.4，`line-height:1.4` 样本由 855 增至 **1,256**，`line-height:1.45` 样本由 5,254 增至 **5,630**；剩余 `1`/`1.2`/`1.25` 为第 4 节登记的控件/内联标签紧凑行高，`1.5`/`1.55` 主要来自锁定 `styles.css` 段落规则）。五档各自有明确 `--lh-*` 配套变量与集中规则。
- **字体栈完全不变**：改前/改后 computed `font-family` 均严格为同一组两个字体栈（`ui-sans-serif, system-ui, -apple-system, Inter, "PingFang SC", "Hiragino Sans GB"…` 与 `ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace`），`--font` 变量原样未动。

## 7. 预算、卫生与构建约束核对

- CSS 卫生（`perf_budget` 权威口径）：`duplicateSelectors=479`（≤479，零增量）、`overriddenDeclarations=287`（<297，零增量）、`important=19`（≤19，零新增）、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`。
- 构建与预算：离线构建确定性（两次构建 sha 一致且 `matchesRelease=true`）；Harness 未压缩字节 ≤962,086、gzip9 ≤223,397（收紧线）且硬上限 224,933 余量 ≥1,536 B；硬上限未上调。legacy `699,675 B` 与云端 `294,813 B` 逐字节不变；共享 `app.js`/`styles.css`/`template.html` 哈希锁定不变。
