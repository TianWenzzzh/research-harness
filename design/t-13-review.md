# T-13C · T-13B UI 精修视觉走查记录（最终复验）

> **补推记录：基于 `7f238db`，M-01 已关闭；红队 T-13D 175/175 见 `docs/qa/g1-runtime-report.md` §13。**  
> 任务：T-13C（产品设计，P0；只新增/更新评审文档，不改产品代码、`tests/`、`src/`、`docs/`，不实现 Composer 居中）  
> 日期：2026-12-17  
> 分支：`docs/t-13c-review-r2`（从 main `dcdde6c` 切出，补推最终记录；原提交 `e59e47f` 未推远端且本环境不可取得，本文按 `7f238db` 实际状态与红队 T-13D 记录重建，不新增截图、不伪造数据）  
> 评审对象：`feat/t-13b-ui-polish` @ `f3dd441`（初查）+ M-01 修复 `7f238db`（基于 `f3dd441`）  
> 依据：[c2-spec.md](c2-spec.md) v1.3（§14）、[tokens.json](tokens.json) 1.3.0、[t-13-polish-notes.md](t-13-polish-notes.md)、红队 `docs/qa/g1-runtime-report.md` §13（T-13D）  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `Chrome/157.0.8103.38`（headless + CDP，非模拟 DOM）；视口 1440×900、1366×768、320×640。  
> 口径：本轮仅补推文档；截图仍放本地 `private/`（已 `.gitignore`，不入库）；**G1 Gate 未签核，结构化 5 秒 / 60 秒 / T0-T1 仍为 0/0**；不开启 Wave 3，不发帖/部署/提交比赛；两条参考视频未观看、未引用。

## 0. 结论

**结论：视觉走查通过，允许进入红队复验。**  
M-01 已关闭：`7f238db` 将 `src/ui/app.js` `gatePanelHTML()` 的状态标签改为 `tagHtml(info.label, info.cls, 'f-status')`，与主对话流 finding 一致，复用 `.tag.f-status.danger` 中性化；`tests/unit/t13-ui-polish.test.js` 新增 M-01 断言。红队 T-13D 按 T-13A v1.3 独立复验 `7f238db`，Chrome 断言 **175/175 全绿**，1440 与 320 均确认每张 open blocker finding 恰好 1 枚红底「阻断」标签、状态标签为中性底（`rgb(242,244,247)` / `rgb(71,84,103)` / `rgb(227,231,237)`），详见 `docs/qa/g1-runtime-report.md` §13.2、§13.4。  
当前发现：**blocker 0 / major 0 / minor 2（均为 P2 保留观察）**：m-01（320 阶段圆点 14px 内两位数字偏紧）、m-02（320 导出弹窗 Toast 覆盖副标题，T-12 既有，非 T-13 回归）。两项不阻塞进入红队复验。

## 1. 发现清单（blocker / major / minor）

| 编号 | 级别 | 位置 | 期望 | 实际 / 处理 | 复现 / 证据 |
|---|---|---|---|---|---|
| **M-01** | **major → 已关闭** | 右侧工作台 → 审稿闸门 tab → 阻断 finding 卡片头行（`gatePanelHTML()`） | 每张 finding 仅严重级别「阻断」标签为红底红字（`#fef3f2` / `#b42318` / `#f2b8b5`）；状态标签「待处理 · 阻断」为中性底（`#f2f4f7` / `#475467` / `#e3e7ed`），与主对话流 finding 头行一致（§14.4、tokens `components.tag.t13Note`） | **初查（`f3dd441`）**：3 张 open blocker finding 卡片各有 2 枚红底标签；1440 与 320 均复现。**修复（`7f238db`）**：`gatePanelHTML()` 状态标签加 `'f-status'`；**复验（T-13D @ `7f238db`）**：3 张卡片均恰好 1 枚红底「阻断」标签，状态标签中性，未复现双红标签 | 初查本地截图（不入库）：`private/t13c/t13-1440x900-blocked-workbench-gate.png`、`private/t13c/t13-320x640-blocked-workbench-gate.png`。关闭证据：`git show 7f238db -- src/ui/app.js`（第 1299 行附近 `tagHtml(info.label, info.cls, 'f-status')` + `</div>`）、`tests/unit/t13-ui-polish.test.js` M-01 用例、`docs/qa/g1-runtime-report.md` §13.2 / §13.4（红队 Chrome 175/175、`redTags === 1` 且 `statusNeutral`）。 |
| **m-01** | minor / P2（保留观察） | 320×640 阶段轨圆点（`.stage-dot`） | 12px 信息文本在移动圆点内完整、不贴边；16px 图标不溢出圆点容器 | 阶段 06/07 的两位数字文本宽 `12.7px`，圆点外径 `14px`（内容宽约 11px），数字左右几乎贴边；已完成阶段 16×16 勾选 SVG 置于 14×14 圆点内（勾形视觉仍居中）。可读，但较 T-12 变紧；**保留 P2，不阻塞** | 初查本地截图：`private/t13c/zoom-320-stages-right.png`；DOM 实测见 §3.1。T-13D 亦记为已知非阻塞观察（docs/qa §13.4）。 |
| **m-02** | minor / P2（既有，非 T-13 引入） | 320×640 导出弹窗顶部 Toast | Toast 不遮挡弹窗标题/副标题 | 打开导出弹窗瞬间 Toast「研究档案已生成：可下载真实文件」`top:84px` 覆盖弹窗副标题；T-12 同位置亦覆盖标题（T-12 弹窗 top 88px，Toast 同样 top 84px）。两版均存在，**不构成 T-13 新回归**；**保留 P2，不阻塞** | 初查本地截图：`private/t13c/t13-320x640-export.png` 与 `private/t13c/t12-320x640-export.png`。T-13D 亦记为既有非阻塞观察（docs/qa §13.4）。 |

> 说明：主流程 major finding 的严重级别「建议」与状态「待处理 · 建议」仍为琥珀底（`.tag.warn`）。§14.4 红色预算未要求琥珀中性化，且与 T-12 一致，本轮不计缺陷；若负责人希望“除「阻断」外全部中性”，需设计另出增量规格，不在本轮擅自改。

## 2. 逐项核对总表（对应任务卡 1–8）

| # | 核对项 | 结果 | 关键实测证据（初查 Chrome 157 / CDP @ `f3dd441`；M-01 关闭见 T-13D @ `7f238db`） |
|---|---|---|---|
| 1 | 字阶收敛 7 级；信息文本 ≥12px；技术 chip ≥11px；品牌角标例外；无临时字号残留 | **通过** | 三视口 idle/blocked/export 扫描 `font-size` 越界 0：实际出现 `7.5`（仅 `.brand-badge`，品牌例外）、`11`（仅 `.tech-chip`，等宽）、`12/13/14/16/18`；`14` 为输入框与 ≤1023 顶栏标题（tokens `pageTitle.usage` 明确“移动 14”）、`16` 顶栏标题、`18` 欢迎标题；无 `9.5/10/10.5/11.5/12.5/13.5/14.5/15.5/17` 残留；27 仅品牌展示未进产品正文。T-13D 独立扫描 15 个状态同样 `offenders=[]`（docs/qa §13.2）。 |
| 2 | 间距只用 4/8/12/16/24/32；`gate-rail` 6/5 例外保留 | **通过** | 静态 CSS/内联样式扫描 0 越界；真实计算样式声明间距均为 `0/4/8/12/16/24/32`（仅剩 `margin:auto` 居中/右对齐的计算值，如 `#streamInner`、`.composer-inner`、`.control-right`，非声明的零散间距）；`#gateRail` `margin-top`：1440 = `6px`、1366 = `5px`、320 = `6px`，唯一例外保留且未扩散。T-13D CSSOM 扫描 14 个状态 `offenders=[]`（docs/qa §13.2）。 |
| 3 | 欢迎机制行、阻断摘要条目、解释 summary 去嵌套边框；卡片最多两层；无“框套框” | **通过** | `.welcome-mech`：`border 0`、`background transparent`、`border-radius 0`、`padding 4px 0`；`.bs-item`：四边 `0`、静止 `transparent`、`padding 4px 8px`（hover `#f2f4f7`）；`.bs-head`：白底、`border-bottom 0`；`.blocker-intro-details`：无边框/透明，`summary` 无底色无边框 `padding 4px 0`，展开 `.bi-text` `#f9fafb` 无边框；卡片容器最大嵌套 2 层（欢迎卡→按钮/输入；闸门卡→finding；工作台面板→finding-card），截图无框套框。 |
| 4 | 阻断红 ≤ 约 10% 点缀（左细条/状态点/单标签/唯一 danger 按钮）；无大面积红底红框；对比度 ≥4.5:1 | **通过（M-01 已关闭）** | 主舞台（初查即达标）：固定条白底 + 左 3px `#b42318`、无整圈边框；摘要中性 1px `#e3e7ed`；类别标签 `#f2f4f7`/`#475467` 无边框；主张行白底 + 左 3px；finding 中性边框 + 左 3px；状态芯片白底 + 中性边 + 红点；固定条唯一 danger 按钮；红像素占比（整屏截图）：阻断顶部 **0.38% / 0.47% / 2.24%**（1440/1366/320），T-12 为 **5.15% / 5.99% / 12.01%**；对比度扫描 0 违规（最低 4.93:1 为禁用态「等待人工处理」，阻断关键组合 6.05–17.75:1）。**M-01（工作台每卡双红标签）已由 `7f238db` 关闭**：T-13D 在 1440 与 320 复验每张 open blocker finding 仅 1 枚红底「阻断」标签，状态标签中性（`rgb(242,244,247)` / `rgb(71,84,103)` / `rgb(227,231,237)`）；整屏红像素占比 1440 顶部 `0.42%`、1440 闸门 `0.68%`、1366 顶部 `0.52%`、320 顶部 `2.44%`（docs/qa §13.2）。 |
| 5 | 10 个内联 SVG 16px 图标统一、`currentColor`、与文字对齐；无字形/emoji/外链图标残留 | **通过** | 10 个清单图标全部在对应状态出现（menu/panel-right/plus/play/pause/close/chevron-down/chevron-up/check/arrow-right）；全部 `viewBox="0 0 16 16"`、实际渲染 16×16、`fill="none" stroke="currentColor" stroke-width="1.5"` 圆头圆角（仅 play `fill="currentColor" stroke="none"`）、`aria-hidden="true"`、`focusable="false"`；按钮/链接内父容器 `inline-flex/flex` + `align-items:center`，图标与文字中线偏差 ≤0.8px；页面无 `☰ ▤ ＋ ▶ ▾ ▴ ✓ ▲ ▼` 字形图标（`×` 仅出现在“行 × 列”数学文案）；无 emoji；`img=0`、`@font-face=0`、外部 `link/script/iframe=0`；纯图标按钮 `aria-label` 保留。 |
| 6 | 空态 S-Loop 七节点锚点 112×28 / 移动 88×22、静态、`aria-hidden`、不抢主入口 | **通过** | 三视口均为 inline `<svg class="welcome-anchor" viewBox="0 0 112 28">`，桌面/1366 实测 `112×28`，320 实测 `88×22`；7 个 `<circle r="2" fill="#98a2b3">`，路径 `#cfd5df` `fill=none`；`aria-hidden="true"`、`focusable="false"`、无 `tabindex`；`animation-name: none`、无 `<animate>/<style>/gradient`；位于 `#welcomeTitle` 上方、左对齐（left 差 0）、间距 12px；320 首屏主入口 `#btnLoadDemo` 可见（top 354 / bottom 394，stream 底 520）。 |
| 7 | 行为/ID/aria/契约未改动；Composer 底部停靠；320 无横向溢出；0 外链 / 0 console error | **通过** | T-12（`b47f77f`）vs T-13（`f3dd441`）在 idle/blocked/ready/export × 3 视口 DOM 元数据对比：`id` 44 个完全一致、`data-*` 38 个完全一致、aria 54 条一致（仅新增 1 个装饰 `.bs-title-dot` 的 `aria-hidden`）；Composer 三视口均底部停靠（bottom = 900/768/640，top 771/647/521），无 `composer-centered` 实现；320 在 idle/blocked/ready/export 的 `document/body scrollWidth - innerWidth = 0`；0 console error、0 page exception、0 外部请求、`performance` 资源条目为空；`release_smoke.mjs` 30/30 通过（含 F-01–F-04、T-12B、gate/契约、导出哈希/seq、M-01 标签审计）。T-13D 独立复验保留原 78 项契约/安全断言并全通过（docs/qa §13.1、§13.2）。 |
| 8 | 与 T-12 对比：首屏层级、阻断态可读性、导出弹窗无新回归 | **通过（含 m-02 既有观察）** | 首屏：新增锚点使欢迎内容下移约 34px，320 主入口仍在首屏（354–394 < 520）；阻断态：红面积降至 T-12 的约 1/7–1/10，文字对比度 0 违规，1366 摘要 112px 显示约 2.6 条（内部滚动），跳转/动作前置由 smoke 复验通过；导出弹窗：1440/1366 620×330、320 288×563，4 按钮全部首屏可见且 320 无内部滚动，关闭按钮为 16px SVG 图标；Toast 遮挡为 T-12/T-13 既有（m-02），非新增回归。 |

## 3. 逐项详细数据

### 3.1 字阶（item 1）

- 计算字号出现集合（1440/1366 idle）：`12`×55、`13`×14、`14`×1（输入框）、`16`×1（顶栏标题）、`18`×1（欢迎标题）、`7.5`×1（HARNESS 角标）；320 idle：`12`×79、`13`×19、`14`×2（输入框 + 顶栏标题，tokens `pageTitle.usage` “移动 14”）、`16`×1、`7.5`×1。
- 阻断态：`.tech-chip` 实测 `11px` 等宽；`.bs-title` `12px`；`.bs-cat` `12px`；`.bs-claim` `13px`；`.gfb-text` `13px`；`.gate-fixed-bar .gfb-btn` `13px`（移动 `12px`）；`.brand-badge` `7.5px`。
- 越界/临时字号扫描：`fontOffenders = []`（三视口 × idle/blocked/export）；静态 `tests/unit/t13-ui-polish.test.js` 通过。
- 320 阶段圆点（m-01）：`.stage-dot` 14×14、`font-size:12px`；`06`/`07` 文本 Range 宽 12.7px、高 17px；已完成圆点内 `svg.ico` 16×16（相对 14px 圆点溢出 2px，勾形路径实际在 10px 内）。截图 `private/t13c/zoom-320-stages-right.png`。保留 P2。

### 3.2 间距（item 2）

- 静态扫描（`styles.css` 所有 `padding/margin/gap*` 与 `app.js` 内联 `style`）0 个非 `{0,4,8,12,16,24,32}` 值；`gate-rail` `margin-top:6px`（紧凑 5px）为唯一例外且保留。
- 计算样式抽查（真实 Chrome）：`.welcome` 24px（紧凑 `16px 24px`、移动 `16px 12px`）、`.msg-card` `12px 16px`、`.stream-inner` `16px 24px 16px`（紧凑 `12px 24px 16px`）、`.welcome-mech` `4px 0`、`.bs-list` `4px 12px`（紧凑 `4px 8px`）、`.bs-item` `4px 8px`、`.blocker-intro-details > summary` `4px 0`、`.bi-text` `8px 12px`、`.modal` `16px`（移动 `12px`）、`.welcome-boundary` `margin-top 16px / padding-top 12px`（紧凑 `margin-top 12px`）；`#gateRail` margin-top = 6 / 5 / 6 px。
- 计算样式扫描中出现的 `margin-left/right` 大值均为 `margin:auto` 居中或 `margin-left:auto` 右对齐的结果（如 `#streamInner` 208px、`.composer-inner` 192px、`.control-right` 129px、`#sideFoot` margin-top:auto），不是声明的间距魔数。

### 3.3 去嵌套边框（item 3）

| 容器 | 计算样式（1440 blocked / 320） | 结论 |
|---|---|---|
| `.welcome-mech` | border `0px`；bg `rgba(0,0,0,0)`；radius `0px`；padding `4px 0px` | 去框去底 ✅ |
| `.bs-item` | 四边 border `0px`；静止 bg `rgba(0,0,0,0)`；padding `4px 8px`；min-height 30px（紧凑 28px / 移动 32px）；hover `#f2f4f7` | 去框去底 ✅ |
| `.bs-head` | bg `rgb(255,255,255)`；border-bottom `0px`；padding `8px 12px`（紧凑 `4px 8px`） | 无底边线 ✅ |
| `.blocker-intro-details` | 外层 bg 透明、border `0px`；`summary` bg 透明、border `0px`、padding `4px 0px`；展开 `.bi-text` bg `rgb(249,250,251)`、border `0px` | 去浅蓝框，背景分层 ✅ |
| 卡片层数 | 欢迎卡（1）→ 按钮/输入（控件）；闸门卡 msg-card（1）→ finding（2）；工作台面板（背景层）→ finding-card（1）；证据卡 msg-card（1）→ ev-mini（2） | 最多 2 层 ✅ |

截图（初查，本地 `private/t13c/`，不入库）：`t13-1440x900-idle.png`、`t13-1440x900-blocked-top.png`、`t13-1440x900-blocked-gate.png`、`t13-1440x900-blocked-intro.png`、`t13-320x640-idle.png`、`t13-320x640-blocked-intro.png`；对比 T-12 的 `t12-320x640-idle.png`（机制行带框）与 `t12-1440x900-blocked-top.png`（红底红框）。

### 3.4 阻断红预算与对比度（item 4）

**红像素占比（初查整屏截图，危险色系像素 / 总像素；T-13 @ `f3dd441` vs T-12）**

| 状态 / 视口 | T-13 1440×900 | T-13 1366×768 | T-13 320×640 | T-12 1440×900 | T-12 1366×768 | T-12 320×640 |
|---|---|---|---|---|---|---|
| 阻断顶部（固定条 + 摘要 + 首屏） | **0.382%** | **0.471%** | **2.240%** | 5.148% | 5.989% | 12.007% |
| 阻断闸门卡（滚动后） | **0.558%** | **0.697%** | **2.752%** | 5.972% | 6.750% | 13.220% |
| 阻断解释展开 | **0.626%** | **0.670%** | **2.449%** | 5.972% | 7.009% | 13.152% |
| 空态 / 导出弹窗 | 0% / 0.02% | 0% / 0.024% | 0% / 0% | 0% / 0.03% | 0% / 0.014% | 0% / 0% |

> 方法：CDP `Page.captureScreenshot` PNG → 纯 Node PNG 解码，逐像素判定“红/危险色系”（r 明显高于 g、b，排除琥珀黄 r/g/b 比例），未使用第三方库；T-12 基线为 `b47f77f` 的 `release/study-agent.html`。T-13D 在 `7f238db` 独立复算：整屏红像素 1440 顶部 `0.42%` / 1440 闸门 `0.68%` / 1366 顶部 `0.52%` / 320 顶部 `2.44%`（docs/qa §13.2）。

**主舞台计算样式（初查，三视口一致）**

- `.gate-fixed-bar`：bg `rgb(255,255,255)`，border-top/right/bottom `0px`，border-left `3px rgb(180,35,24)`，文字 `rgb(16,24,40)` 13px，阴影 xs；唯一 danger 按钮 `rgb(180,35,24)` 底 / 白字 13px（320 12px）+ `arrow-right` 图标。
- `.blocker-summary`：bg 白、border `1px rgb(227,231,237)`、sticky、max-height 148px（1366 为 112px）；`.bs-head` 白底无底边线；`.bs-title-dot` 6px `rgb(180,35,24)`；`.bs-cat` `rgb(242,244,247)` / `rgb(71,84,103)` 无边框；`.bs-dot` 6px 红点。
- `.claim.is-blocked`：bg 白、border-left `3px rgb(180,35,24)`、top border `rgb(227,231,237)`。
- `.finding[data-severity="blocker"][data-status="open"]`：border-top `1px rgb(227,231,237)`、border-left `3px rgb(180,35,24)`、头行 bg `rgb(249,250,251)`；严重级别标签「阻断」`rgb(254,243,242)` / `rgb(180,35,24)`；状态标签 `rgb(242,244,247)` / `rgb(71,84,103)`。
- `.chip.danger`（顶栏）：白底、中性边 `rgb(227,231,237)`、文字 `rgb(16,24,40)`、红点 `rgb(180,35,24)`；`.review-row.blocker` bg `rgb(249,250,251)`、边 `rgb(227,231,237)`。
- 工作台入口徽标 `#wbBadge`：20×20 红底白字（允许的小面积状态点/徽标）。

**M-01 实测与关闭**

初查（`f3dd441`）问题记录：

```
#wbPanel .finding-card[data-severity="blocker"][data-status="open"] ×3：
  card: border-top 1px rgb(227,231,237), border-left 3px rgb(180,35,24), bg rgb(255,255,255)
  tag 1: text="阻断"          class="tag danger"  bg rgb(254,243,242) color rgb(180,35,24) border rgb(242,184,181)
  tag 2: text="待处理 · 阻断" class="tag danger"  bg rgb(254,243,242) color rgb(180,35,24) border rgb(242,184,181)   ← 应为中性底
```

修复与复验（`7f238db` / T-13D）：

- 代码：`src/ui/app.js` `gatePanelHTML()` 状态标签改为 `tagHtml(info.label, info.cls, 'f-status')`，复用 `.tag.f-status.danger` 中性化；不改文案/结构/aria/契约；`release/study-agent.html` 同步重建。
- 单测：`tests/unit/t13-ui-polish.test.js` 新增“工作台审稿闸门状态标签带 f-status（中性底），每张 finding 仅严重级别「阻断」为红底”，断言 `.tag.f-status.danger` 使用 `--surface-3` / `--text-2` 且无残留 `tagHtml(info.label, info.cls)`。
- 红队：T-13D `g1-ui-chrome.redteam.mjs` **175/175 通过**；1440 与 320 实测工作台审稿闸门 3 张 open blocker 卡片均恰好 1 枚红底「阻断」标签，状态标签 `rgb(242,244,247)` / `rgb(71,84,103)` / `rgb(227,231,237)`，`gatePanelTagsOk` 通过（docs/qa §13.2、§13.4）。
- 截图口径：初查问题截图仅存本地 `private/t13c/`（不入库）；T-13D 复验截图仅存本地 `private/g1-redteam/`（不入库）；本轮补推**不新增截图入库**。

**对比度（WCAG 2.x 相对亮度公式，真实 Chrome 计算色 + 逐层合成背景；文本节点扫描）**

| 状态 / 视口 | 扫描文本节点数 | 最低对比度 | 最低项 | 违规数（<4.5:1，大字号 <3:1） |
|---|---|---|---|---|
| 空态 1440 / 1366 / 320 | 75 / 75 / 31 | 5.26 / 5.26 / 5.26 | 禁用「暂停」 | 0 / 0 / 0 |
| 阻断态 1440 / 1366 / 320 | 101 / 94 / 29 | 4.93 / 4.93 / 4.93 | 禁用「等待人工处理」 | 0 / 0 / 0 |
| 导出弹窗 1440 / 1366 / 320 | 129 / 118 / 55 | 5.20 / 5.20 / 5.20 | 次要说明/建议 | 0 / 0 / 0 |
| 工作台审稿闸门（颜色核算） | — | 6.05（红标签） / 6.98（中性状态标签） | — | 0 |

> T-13D 独立对比度扫描（`7f238db`）：1440 空态 75/5.26、可定稿 112/5.20、导出弹窗 129/5.20；320 空态 31/5.26、阻断 37/4.93、抽屉 71/4.93、导出弹窗 58/5.20；新建 1440 83/5.26；全部 0 违规（docs/qa §13.3）。自动扫描不等于读屏器/真人无障碍合规。

### 3.5 图标（item 5）

- 清单 10 个全部命中：`menu`（320 顶栏）、`panel-right`（工作台入口）、`plus`（新建研究）、`play`（运行，仅此填充）、`pause`（暂停）、`close`（工作台关闭/导出关闭/新建关闭）、`chevron-down`（finding 折叠/移动摘要展开）、`chevron-up`（展开态）、`check`（已完成阶段圆点）、`arrow-right`（去处理/证据/导出等动作尾部）。
- 统一属性实测：所有 `svg.ico` `viewBox="0 0 16 16"`、`width/height=16`、渲染 16×16；描边类 `fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"`；`play` `fill="currentColor" stroke="none"`；全部 `aria-hidden="true" focusable="false"`；颜色继承正确（主按钮 `rgb(255,255,255)`、次按钮/禁用 `rgb(93,102,117)`、链接 `rgb(29,78,216)`、工作台 `rgb(71,84,103)`）。
- 对齐：`.gfb-btn`/`.bs-go`/`.link-btn`/`.btn` 父容器 `display:flex|inline-flex; align-items:center; gap:4px`，图标与文字中线差 0–0.8px；`#btnRun/#btnPause` 中线差 0px；`.new-btn` gap 8px。
- 残留检查：可见文本无 `☰ ▤ ＋ ▶ ▾ ▴ ✓ ▲ ▼`；`×` 仅来自“r（… × …）/ 行 × 列”等数据文案（源码 4 处均为数学乘号，非按钮）；无 emoji（Unicode emoji 扫描空）；无 `<img>`、无外链图标/字体、无 `@font-face`；纯图标按钮 `#btnMobileAgents`「打开 Agent 列表与导航」、`#btnWbClose`「收起工作台」、`#btnCloseModal`「关闭导出清单」、`#btnCloseNew`「关闭新建研究」保留。

### 3.6 空态锚点（item 6）

- 三视口：`tag=svg`、`viewBox="0 0 112 28"`、7 个 `<circle>`、`aria-hidden="true"`、`focusable="false"`、path `stroke="#cfd5df"` `fill="none"`、`animation-name: none`；1440/1366 实测 112×28，320 实测 88×22；`margin-bottom:12px`；与标题左对齐差 0px，位于标题上方 12px；不在 Tab 顺序（无 tabindex，`aria-hidden`）。
- 不抢主入口：`#btnLoadDemo` 在三视口首屏内（1440 top 303 / 1366 top 290 / 320 top 354，320 stream 底 520）；欢迎顺序 `锚点 → 标题 → 价值句 → 主入口 → 3 条机制 → 边界次注` 由 `tests/unit/c2-t10c-ui.test.js` 与 DOM 实测确认。
- 观察（非缺陷）：锚点 `pointer-events` 为 `auto`（纯装饰 SVG，无事件绑定、不聚焦）；如需彻底“不拦截指针”可后续加 `pointer-events:none`，不影响本轮结论。

### 3.7 行为/ID/aria/契约、Composer、溢出、外链与 console（item 7）

- **T-12 vs T-13 DOM 元数据对比**（`b47f77f` vs `f3dd441`；idle / blocked / ready / export × 1440 / 1366 / 320）：`id` 44=44、`data-*` 38=38、aria 属性 54=54（T-13 仅多 1 个装饰元素 `<span class="bs-title-dot" aria-hidden="true">`，属 T-13 规格新增）；无 ID 改名/缺失、无 aria 语义变化。
- **Composer**：三视口 `bottom` 等于视口高（900/768/640），`docked: true`；CSS `.composer{flex:none…}`；无 `composer-centered` 类/布局；空态输入框为空、占位符中性。
- **320 溢出**：idle/blocked/ready/export `documentElement.scrollWidth - innerWidth = 0`、`body.scrollWidth - innerWidth = 0`；工作台移动抽屉（294px）内容不横向溢出。
- **外链/console**：`consoleErrors=[]`、`pageExceptions=[]`、`externalRequests=[]`、`performance.getEntriesByType('resource')=[]`；仅品牌 favicon 为内联 `data:image/svg+xml`；`release_smoke.mjs` 独立记录 `requestCount=11` 且全部 `file:/data:`、0 外部请求、0 console error。
- **回归套件**：初查 `node --test` 168/168 通过；`7f238db` 增加 M-01 单测后当前为 **169/169**；`release_smoke.mjs` 30/30 通过（含 M-01 标签审计、F-01–F-04、T-12B、gate/契约、导出哈希/seq、320 无溢出）；T-13D 独立 Chrome 复验 **175/175**、`g1-findings-repro.mjs` 15/15（docs/qa §13.3）。
- **构建一致性**：初查 `node scripts/build.mjs --out /tmp/build-check.html` 与仓库 `release/study-agent.html` 逐字节一致（`BUILD_MATCH`）；T-13D 在 `7f238db` 重建 518,876 bytes / SHA-256 `2d27d70f7f6bb7f1b0df98da0fd17ac42f335401256759090381685bef1d3ed9` 与提交一致（docs/qa §13.3）。

### 3.8 与 T-12 对比（item 8）

- **首屏层级**：T-13 在欢迎卡标题上方增加 22–28px 锚点 + 12px 间距，320 主入口仍完整在首屏（top 354 / bottom 394，可见流底 520）；T-12 主入口同样在首屏；标题 18px（移动 16px）、价值句 13px 层级未变；锚点颜色克制（`#cfd5df`/`#98a2b3`），截图未出现抢焦点。
- **阻断态可读性**：红像素从 5.15–12.01% 降到 0.38–2.24%（顶部视口），固定条/摘要/闸门卡文字对比度最低 4.93:1（禁用态），关键阻断文本 6.05–17.75:1；1366 摘要 112px 显示约 2.6 条并可内部滚动；工作台审稿闸门 tab 的双红标签（M-01）已由 `7f238db` 修复并由 T-13D 复验关闭。
- **导出弹窗**：T-13 1440/1366 620×330（T-12 620×293），320 288×563（T-12 288×464）；三视口 4 个按钮全部在视口内、320 无内部滚动、描述换行正常；关闭按钮由 `×` 换为 16px SVG，`aria-label` 保留；副标题 13px（320 12px）；无新回归；Toast 遮挡为两版既有（m-02，保留 P2）。

## 4. 工程修正项与状态

| 编号 | 级别 | 文件 / 位置 | 内容 | 状态 / 验收 |
|---|---|---|---|---|
| **F-01（对应 M-01）** | **P0 / major** | `src/ui/app.js` `gatePanelHTML()` 约 1299 行；`release/study-agent.html` 同步重建 | 状态标签改为 `tagHtml(info.label, info.cls, 'f-status')`，复用 `.tag.f-status.danger` 中性化；不改文案/结构/aria/契约 | **已关闭（`7f238db`）**：单测断言通过；T-13D Chrome 175/175 在 1440 与 320 确认每张 open blocker finding 仅 1 枚红底「阻断」标签、状态标签中性；见 `docs/qa/g1-runtime-report.md` §13.2 / §13.4。 |
| F-02（对应 m-01） | P2 / minor，可选 | `src/ui/styles.css` `@media (max-width:420px)` `.stage-dot`（14px） | 建议后续评估移动阶段圆点 16px（与桌面一致）或接受当前 14px；若改需同步 c2-spec §8 / tokens（字号不得低于 12px，勿把数字降回 11px 以下） | **保留 P2，不阻塞**；未在本轮改动；由后续任务视优先级评估。 |
| F-03（对应 m-02） | P2 / minor，既有 | 导出弹窗 / Toast 层级（非 T-13B 引入） | 可选：打开导出弹窗时 Toast 下移/避让副标题，或移动端不弹同文案 Toast；属既有问题，不在 T-13B 必改范围 | **保留 P2，不阻塞**；未在本轮改动；T-12 同问题可一并评估。 |

## 5. 实际验证命令与输出

本轮（`docs/t-13c-review-r2`，基于 main `dcdde6c` + 仅更新本评审文档，仅文档改动）：

```text
$ git diff --stat main...HEAD
 design/t-13-review.md | 129 ++++++++++++++++++++++++++------------------------
 1 file changed, 68 insertions(+), 61 deletions(-)

$ node scripts/check.mjs
{
  "ok": true,
  "filesScanned": 109,
  "privacyFindings": 0,
  "dataSource": {
    "ok": true,
    "manifest": "public-samples/uci-student-performance.source.json",
    "filesVerified": 3,
    "problems": []
  },
  "problems": []
}
退出码 0

$ node scripts/privacy_scan.mjs
{
  "ok": true,
  "filesScanned": 109,
  "findings": []
}
退出码 0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..169
# tests 169
# suites 0
# pass 169
# fail 0
# cancelled 0
# skipped 0
# todo 0
退出码 0
```

> 说明：本轮只改文档，不运行 build/Chrome；红队 T-13D 的 Chrome 175/175、`g1-findings-repro` 15/15、`release_smoke` 30/30、build 哈希一致性见 `docs/qa/g1-runtime-report.md` §13.3（复验基线 `7f238db`），本轮未重跑。`check.mjs` / `privacy_scan.mjs` 扫描结果均 0 findings。

## 6. 截图清单（本地 `private/`，不入库）

- 初查 T-13（本地 `private/t13c/`）：`t13-1440x900-{idle,running,blocked-top,blocked-gate,blocked-intro,ready,export,blocked-workbench-gate,blocked-workbench-evidence}.png`；`t13-1366x768-{idle,running,blocked-top,blocked-gate,blocked-intro,ready,export}.png`；`t13-320x640-{idle,running,blocked-top,blocked-gate,blocked-intro,ready,export,blocked-workbench-gate,blocked-workbench-evidence}.png`
- T-12 基线对比（本地 `private/t13c/`）：`t12-{1440x900,1366x768,320x640}-{idle,running,blocked-top,blocked-gate,blocked-intro,ready,export}.png`
- 放大核对（本地 `private/t13c/`）：`zoom-1440-stages.png`、`zoom-1440-blocked-bar-summary.png`、`zoom-1440-finding.png`、`zoom-320-stages.png`、`zoom-320-stages-right.png`、`zoom-320-blocked-bar-summary.png`
- T-13D 复验截图（本地 `private/g1-redteam/`，不入库，见 docs/qa §13.3）：`t13d-blocked-top-1440/1366/320.png`、`t13d-blocked-gate-1440.png` 等
- 证据 JSON（本地临时，不入库）：`/tmp/t13c-report.json`、`/tmp/t13c-detail.json`、`/tmp/t13c-verify.json`
- **本轮补推不新增任何截图，不将截图纳入仓库。**

## 7. 未解决与边界

1. **结论为“视觉走查通过，允许进入红队复验”**：M-01 已关闭；红队 T-13D 已在 `7f238db` 独立复验 175/175（见 docs/qa §13）；m-01、m-02 两项 P2 保留为已知非阻塞观察。视觉走查通过不等于 G1 Gate 签核。
2. **范围**：本轮只更新本评审文档；未改 `src/`、`tests/`、`scripts/`、`docs/`、`release/`，未实现 Composer 居中，未新增功能/Agent/Flow，未改 gate/契约；`private/` 截图不入库；未删改 T-13A / T-13B / T-13D 文档。
3. **口径**：G1 Gate 尚未签核；结构化 5 秒 / 60 秒 / T0-T1 仍为 **0/0**；本记录不是用户验证、无障碍合规或 Gate 结论；自动对比度扫描不等于人工读屏器验收。
4. **环境边界**：初查仅在 Linux Chrome 157 验证三视口；未做 macOS/Windows/移动真机字形与行高检查；T-12 对比为同环境 `b47f77f` 静态产物；本轮文档补推未重跑 Chrome/build。
5. **未开启事项**：不开启 Wave 3；不新增 Agent/Flow/功能；不发帖、不部署、不提交比赛；不代负责人做任何账号操作。
