# T-28A · 亮点方案与保留项规格说明

> 任务：**T-28A**（产品设计 · 亮点方案与规格；只写 `design/`，不改产品代码/测试）  
> 日期：2026-12-20  
> 分支：`design/t-28-spec`；基线 `main` `8744e51`（T-27C 最终收口：0 开放 P0/P1/P2）  
> 核对对象：`release/study-agent.html` **691,985 B** / SHA-256 `de26d17fb49793638fad48635c8a2535196d067dca7e51965496c865a582ec65`（本轮复核一致；未改 release）  
> 依据：`src/ui/styles.css`、`src/ui/app.js`、`src/ui/template.html`、`src/ui/dossier-preview.js`、`src/ui/quick-profile.js`（只读）+ 本地 Chrome 157.0.8103.38 CDP 实测与临时注入模拟（`/tmp/t28-review/`，不入库）。  
> 输出：[t-28-review.md](t-28-review.md)、本说明、[c2-spec.md](c2-spec.md) **v1.7.0**（新增 §15.12）、[tokens.json](tokens.json) **1.7.0**（新增 `t28`、`meta`；既有颜色/字号 token 未改）、[README.md](README.md) 索引。  
> 口径：内部走查非真人测试；G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 保持 0/0；演示/G3 冻结；不新增功能/数据/外链；模拟验证不代表工程已实现。

## 1. 保留项规格（明确数值与取舍）

| # | 项 | 现状（main `8744e51` 实测） | 目标 / 上限 | 定稿方案（详见 c2-spec §15.12.1–15.12.5） | 本地模拟结果 | 结论 |
|---|---|---|---|---|---|---|
| 1 | 320 首动作 | **1,231.55px**（320×720/640）；动作 40px | **目标 ≤1,180px；可接受上限 ≤1,200px** | ≤420 只压缩前缀：`.gate-claim-summary{padding:2px 24px 2px 8px; row-gap:2px; line-height:1.35; min-height:28px}`；`#gateCard .finding + .finding{margin-top:4px}`；`.gate-board{gap:2px; margin-top:2px}`；`.gate-col-head{padding:2px 8px}`；`.gate-decision-item{gap:3px}`；`.gd-claim{line-height:1.25}` | **1,169.98px**（距目标 10.02、距上限 30.02）；闸门高 2,513.4→2,418.9；40/40/40；顺序 `gd-head→gd-claim→f-actions`；裁切 0、溢出 0 | 修（F-T28-01 / P1） |
| 2 | 1024–1199 每栏宽度 | 1024 三栏 **224.66px**；1100 250px；1199 283px；1440 363.3px | 1024×768 每栏 **≥260px**；首动作不回归（≤306.75）；1440 三栏不变 | **1024–1199 两栏 + 决定区整行置顶**：`.gate-board{grid-template-columns:repeat(2,minmax(0,1fr))}`、`.gate-col-decision{grid-column:1 / -1}`、`.gate-col-k{display:none}`；DOM 顺序 **decision → claim → review**；跨断点重渲染 | 1024：决定 **698** / 主张 **343** / 审稿 **343**；首动作 **229.56**（原 306.75，改善）；动作单行 3×28；1100：774/381/381；1199：873/430.5/430.5；1440 不变；溢出 0 | 修（F-T28-02 / P1） |
| 3 | 导出预览开关 | 位于 `dossierPreview` 之后；`topFromModal` 3,409（桌面）/ 5,958（320），`scrollTop=0` 不可见 | 5 视口 `scrollTop=0` 可见可点；aria/焦点顺序不变；导出内容/哈希不变 | `renderExportModalIfOpen()` 的 `.modal-body` 顺序改为 `modal-head → modal-sub → preview-toggle-row → exportPreviewBox → exportReview → manifest → dossierPreview → techDetails` | `topFromModal` **77.1**（1440/1199/1024）、**73.1**（768）、**90.2**（320×720/640）；5 视口 `visible=true / hit=true`；`aria-expanded` 切换正常；预览框 200/180px | 修（F-T28-03 / P1） |
| 4 | 320 快速画像结果态关闭按钮 | 结果态自动滚动 `scrollTop=331`，`.modal-head` 与 `#btnCloseNew` 滚出可视区 | 关闭按钮始终可见可点；Esc/焦点返回/aria 不变 | ≤420 `#newModal .modal-head{position:sticky; top:-12px; z-index:3; background:var(--surface); padding:12px 12px 8px; margin:-12px -12px 4px; border-radius:12px 12px 0 0}`；`renderNewModal()` 结果滚动按 `head.offsetHeight + 8` 偏移 | 头 sticky 于 65（弹窗顶 64）、左 17/右 303 全宽；关闭 28×28 在 77–105，result/mid/max 均可见且 hit；调整后 `scrollTop=288`、标题 top 121 > 头底 113；无内容从上方露出 | 修（F-T28-04 / P1） |
| 5 | 桌面按钮触控 28px | ≥421 `.btn.sm` 28px；≤420 闸门动作/表单 40px | 评估 32 / 36px 或扩大热区 | 若采纳：`@media (min-width:421px){.btn.sm{min-height:32px}}`（推荐 32px；36px 不推荐；`.modal-close` 不在范围） | 32px：首动作全部不变；闸门高 1440 +12、1024 +24（+1.3%）、768 +12、640 +12、320 不变；36px：1024 +48；溢出 0 | **可做（P2，推荐 32px）**；不排期则登记不修（F-T28-05） |

## 2. 亮点方案（选定 A + B + C；不新增功能/数据/外链）

| 亮点 | 位置 | 文案 / 内容（只用真实产物） | DOM / aria | 320 / 768 降级 | 模拟 / 验收要点 |
|---|---|---|---|---|---|
| **A 首屏可核验闭环微示例** | `#welcomeCard` 内、`#welcomeEntries` 之后、机制标题之前 | `可核验闭环微示例：clm-011 → ev-004（演示语料）+ 复算 r=0.098（n=395）→ 审稿拦过度推断 → 你决定 → 研究档案`（clm-011 / ev-004 / clm-008 r=0.098 / fnd-003 均来自内置演示真实产物） | `<p class="welcome-example" id="welcomeExample">` 纯文本；无 role/link/button/tabindex；不新增可聚焦元素 | ≤420 `display:none`（320 首屏高度与 7.41px 余量不变）；421–767 可 2 行；≥768 1 行 | 1440 高 26.2 / 余量 126.55；**1024 高 26.2 / 余量 27.55（边界句仍首屏）**；768 余量 270.73；640 高 42.4 / 余量 93.02；320 隐藏、余量 7.41/87.41；溢出 0 |
| **B 证据矩阵** | 工作台「证据与主张」：`.wb-summary` 之后、`.wb-list` 之前，默认折叠 `<details id="evMatrix">` | summary `证据矩阵（12 条主张 × 5 张证据卡）`；列：主张 / 状态 / ev-001…ev-005 / 复算值 / 审稿发现；单元格 `引用`/`—` 文本 + 真实计数（clm-011 引 ev-004/ev-005、复算 0、发现 1；clm-006 证据 0、复算 5；clm-012 证据 0、复算 0、发现 2） | 原生 details/summary；`.ev-matrix-wrap tabindex="0" role="region" aria-label="证据矩阵（可横向滚动）"`；`table` + `th scope=col/row`；首列 sticky；无新增按钮/链接/请求 | 320（294px）/768（370px）/1440（348px）在 wrap 内横向滚动（min-width 约 720px），首列 sticky；默认折叠不增面板高度 | 12 行 × 5 证据列 + 2 计数列；`引用` 与 `claims[].evidenceIds` 完全一致；无溢出/裁切；键盘可聚焦滚动区 |
| **C 导出复核清单** | 导出弹窗 `.modal-body`：`exportPreviewBox` 之后、`.manifest` 之前 | 标题 `复核清单（来自本次运行真值）`；动态列表：产物 x/7、主张 12 条（有依据 8 · 证据较弱 2 · 需补证据 2）、证据卡 5 张（真实公开 3 · 演示语料 2）、审稿发现 5 条（阻断项 3 · 重要项 2）、人工决定 x 条（按决定动态）、图表 2 幅、证据来源 5 条、回放 一致 | `<section id="exportReview" aria-label="导出复核清单">` + `ul/li` 纯文本；无新增按钮/链接/焦点停靠点 | 320×640 列表自然换行约 121px 高；开关仍在其上方 90.2px 可见；无横向溢出 | 1440 高 60.4、开关 77.1 可见；320×640 清单 126.2–247.0 可见、开关 90.2 可见；无硬编码；不改导出 md/JSON/trace/哈希 |

> **未选 D**：本轮控制范围，仅选 A/B/C 三项；D 类低风险呈现增强留待后续。

## 3. DOM / aria 变化清单

| 项 | 变化 | 不变 |
|---|---|---|
| R2 1024–1199 闸门 | `.gate-col` DOM 顺序改为 `decision → claim → review`（仅 1024–1199）；`.gate-col-k` 隐藏；跨断点需重渲染 | `aria-labelledby` / h2 文案；1440 / 768 / 320 顺序；`aria-describedby`；动作 aria-label |
| R3 导出弹窗 | `.modal-body` 子节点顺序：`preview-toggle-row` / `exportPreviewBox` 上移到 `modal-sub` 之后；新增 `#exportReview` | `aria-expanded` / `aria-controls` / `#exportPreview` tabindex / 下载按钮 / 焦点顺序相对关系（无新增停靠点）/ 导出内容与哈希 |
| R4 快速画像 | 仅 CSS sticky 头 + 结果滚动偏移 | `#btnCloseNew` aria-label / Esc / 焦点返回 / `#localResultTitle` 聚焦 |
| R1 320 闸门 | 仅 ≤420 间距/行高 | DOM 顺序、aria、文案、40px 按钮、信息完整 |
| 亮点 A | 新增 `<p id="welcomeExample">` 纯文本 | 无新按钮/入口/路由/可聚焦元素；≤420 隐藏 |
| 亮点 B | 证据面板新增默认折叠 `<details id="evMatrix">` 表格 | 既有列表/详情/选中逻辑；无新数据 |
| 亮点 C | 导出弹窗新增 `#exportReview` 文本列表 | 导出内容/哈希；无新焦点停靠点 |

## 4. 旧 → 新映射

| 维度 | 旧（main `8744e51`） | 新（T-28A 规格） |
|---|---|---|
| 320 首动作 | 1,231.55px（≤1,240 阈值） | **1,169.98px（目标 ≤1,180 / 上限 ≤1,200）** |
| 320 主张摘要 | padding `4px 24px 4px 8px`、gap 4、lh 1.45、min-h 32 | padding `2px 24px 2px 8px`、gap 2、lh 1.35、min-h 28 |
| 320 发现间距 / 板 / 列头 / 决定卡 / 主张行高 | 8 / gap 4+mt 4 / padding 4px 8px / gap 4 / lh 1.35 | **4 / gap 2+mt 2 / padding 2px 8px / gap 3 / lh 1.25** |
| 1024–1199 布局 | 三栏 224.66–283px；DOM claim→review→decision | **两栏 + 决定区整行置顶**：决定 698、主张 343、审稿 343；DOM **decision→claim→review**；kicker 隐藏 |
| 1024 首动作 | 306.75px | **229.56px**（动作单行） |
| 导出预览开关 | 位于档案预览之后（3,409 / 5,958px） | **位于 `modal-sub` 之后**（77.1 / 90.2px），`scrollTop=0` 可见 |
| 320 快速画像头 | 随内容滚动（结果态 scrollTop 331 滚出） | **sticky 全宽头**（top:-12px 等）+ 结果滚动偏移 `head.offsetHeight+8` |
| 桌面 `.btn.sm` | 28px | **建议 32px（≥421px）**；36px 不推荐；不排期则保留 28px 登记不修 |
| 首屏 | 无微示例 | 新增 `welcome-example`（≥421 可见；≤420 隐藏） |
| 工作台证据 | 主张列表 + 详情 / 证据卡列表 | 新增默认折叠 **证据矩阵**（12×5 + 计数） |
| 导出弹窗 | 清单 + 预览 + 下载 | 新增 **复核清单**（动态真值，无导出哈希变化） |

## 5. 测试同步清单（不弱化）

1. `g1`：320 首动作阈值 1,240 → **1,200**（目标 ≤1,180）；320 闸门精确间距断言按 §15.12.1 更新；320×640 首屏余量 7.41px 不变。
2. `t17a` / `g1`：1024–1199 列宽/DOM 顺序断言更新为 `decision → claim → review`、kicker 隐藏、三列宽 ≥260、首动作 ≤306.75（实测 229.56）；1440 三栏与顺序 `claim → review → decision` 不变；新增跨断点 resize 重渲染断言。
3. 导出弹窗：原「滚动到末尾才见预览开关」断言改为「`scrollTop=0` 可见可点（`topFromModal ≤100`）」；保留导出 md 字节/哈希不变断言。
4. 320 快速画像：新增 sticky 头、任意滚动位置关闭按钮可见可点、标题不被遮挡断言；保留 Esc/焦点返回/aria 断言。
5. 桌面按钮：若采纳 32px，原「桌面/768 28px」断言同步为 32px（≤420 保持 40px）；若登记不修则保留 28px 断言。
6. 亮点 A/B/C：新增对应验收断言（A 隐藏/余量、B 矩阵数据一致性、C 动态清单与哈希不变）；不得弱化 gate/契约/证据/安全/导出哈希断言。

## 6. 本轮验证（实际执行，2026-12-20）

- `design/tokens.json`：`JSON.parse` 通过；`meta.version === '1.7.0'`、`meta.updated === '2026-12-20'`、`t28` 存在；`color` / `typography` 相对 main `8744e51` 无变化。
- `node scripts/check.mjs`：`{ "ok": true, "filesScanned": 161, "privacyFindings": 0, "dataSource": { "ok": true, ... }, "problems": [] }`
- `node scripts/privacy_scan.mjs`：`{ "ok": true, "filesScanned": 161, "findings": [] }`
- `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`：见下方「实际值」（本轮执行后回填）。
- 本地 CDP 实测（Chrome 157.0.8103.38，`/tmp/t28-review/probe1–5.json`）：5 视口基线 + 模拟值见 §1/§2 表。

**实际值（2026-12-20 执行）**：
- `check.mjs`：`ok: true`；`filesScanned: 163`；`privacyFindings: 0`；`dataSource.ok: true`（filesVerified 3，problems []）；`problems: []`。
- `privacy_scan.mjs`：`ok: true`；`filesScanned: 163`；`findings: []`。
- `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`：**tests 260 / pass 259 / fail 1**。唯一失败为 `tests/unit/t26c-visual-refine.test.js` 中 tokens 版本断言仍期望 `'1.6.1'`，实际 `'1.7.0'`（T-28A 按任务要求升版；本任务只写 `design/`，未改测试；对比度/`disabledInk`/其余断言通过）。需工程/红队把版本断言同步为 `'1.7.0'`（不得弱化其他断言）。
- `tokens.json`：`JSON.parse` 通过（1.7.0 / 2026-12-20 / `t28` 存在）；`color` 与 `typography` 相对 main `8744e51` 无变化。

## 7. 限制

1. 内部设计走查与本地模拟（临时注入 CSS/DOM，不改仓库），非工程实现、非真人测试、非读屏器人工走查、非无障碍合规；G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 保持 0/0；演示/G3 冻结。
2. 模拟基于 Linux Chrome 157 + 当前系统字体；R1 目标余量 10.02px / 上限余量 30.02px，跨字体/OS 仍建议预留；R2 需工程实现跨断点重渲染（1023↔1024↔1199↔1200）；R5 为评估建议。
3. 未修改任何既有颜色/字号 token；tokens 1.7.0 仅 `meta` 与新增 `t28`；未改导出内容/哈希；未逐字段校验导出 JSON/trace。
4. 未验证跨浏览器/真机/读屏器；亮点 A 的微示例文案绑定内置演示真实产物（clm-011 / ev-004 / clm-008 r=0.098 / fnd-003），如演示数据变化需同步文案。
