# T-13A · UI 精修规格说明（去 AI 味 + 用块不用框 + 视觉减法）

> 任务：T-13A（产品设计，P0；只改 `design/`）  
> 日期：2026-12-17  
> 分支：`design/t-13-ui-polish-spec`；基线 `main` `b47f77f`  
> 输入：负责人 T-13 精修要求（去 AI 味 + 用块不用框 + 视觉减法）、`design/c2-spec.md` v1.2、`design/tokens.json` 1.2.0。  
> 输出：[c2-spec.md](c2-spec.md) v1.3（新增 §14）、[tokens.json](tokens.json) 1.3.0、[t-13-composer-centered.html](t-13-composer-centered.html)（静态对比稿）、本说明；并更新 [README.md](README.md) 索引。  
> 口径：**仅视觉/排版/图标/文案层级，不改 gate/契约/行为，不改 ID/aria，不新增功能/Agent/Flow**；**F-01–F-04 与 T-12B 已落地行为保留**；两条参考视频（BV1pP4y1R7cM、BV1nbe16SESV）当前环境无法播放，**未观看、未引用**；**G1 Gate 未签核，结构化 5 秒/60 秒/T0-T1 仍为 0/0**；T-13 目标 12/18–12/19，12/20 正式真人测试；不开启 Wave 3，不发帖/部署/提交比赛。本轮**未改** `src/`、`tests/`、`docs/`，未跑构建/Chrome。

## 1. 变更映射总表

| 维度 | v1.2 / 1.2.0（旧） | v1.3 / 1.3.0（新） | 规格 / tokens 落点 |
|---|---|---|---|
| **字阶** | 9.5–18px 共 14 级（含 9.5/10/10.5/11.5/12.5/13.5/14.5/15.5/17 等过小或临时字号） | 7 级：11（tech chip/等宽技术值）→ 12（元信息/标签/芯片/阶段名/门控轨/边界次注）→ 13（正文/按钮/机制/摘要 claim）→ 14（输入/品牌）→ 16（页面标题/计划问题/移动欢迎标题）→ 18（欢迎标题）→ 27（品牌展示）；**信息性文本 ≥12px；技术 chip ≥11px；仅品牌角标 HARNESS（7.5/6/9.5）与品牌字标例外** | c2-spec §5.2、§14.1；tokens `typography.sizePx / sizeScalePx / legacySizeMap / roles` |
| **间距** | 2–32px 共 23 个零散值；常用卡片 `11/13`、欢迎块 `26/24`、流间距 14 | 只用 **0/4/8/12/16/24/32**；卡片 `12/16`、欢迎块 `24/24`（移动 `16/12`、紧凑 `16/24`）、流间距 16、行内 8、摘要 gap 4；旧值→新值映射见 §14.2；**gate-rail `margin-top` 6/5 为 `tests/unit/build-ui.test.js` 锁定的唯一例外** | c2-spec §5.3、§14.2；tokens `spacing.scalePx / allowedPx / legacyToNewPx / common / frozenException` |
| **去嵌套边框** | 欢迎机制行 = `surface2` 底 + 1px 边框 + 圆角 8 卡片；阻断摘要条目 = 1px 边框 + 白底卡片；解释 summary = 浅蓝底 + 边框 | 机制行**无边框、无底色、无圆角**（20px 序号 + 13px 文本 + 8px 间距）；摘要条目**无边框、无底色**（静止透明，hover `#f2f4f7`，gap 4）；摘要头部无底色无底边线；解释 summary 无底色无边框、正文 `#f9fafb` 背景分层；**卡片最多两层**；三类容器（1px 边框 / 背景分层 / 纯间距）清单见 §14.3 | c2-spec §3.3、§3.4、§14.3；tokens `border.t13Nesting`、`layout.welcome`、`layout.blockerSummary`、`layout.blockerIntro` |
| **阻断红色预算** | 固定条 `dangerBg` 红底 + `dangerLine` 整圈红框；摘要红框红头；类别红 chip；状态芯片红底；主张行 `blockedRowBg` 浅红底；finding 整圈红框 | 红色降至约 **10% 点缀**：只保留 **状态点（6px）、左侧 3px 细条、单个「阻断」严重级别标签、固定条唯一 danger 主按钮**；固定条白底 + 左 3px 细条 + 中性墨色；摘要中性边框 + 白底 + 红点 + 中性类别标签；状态芯片白底 + 中性边 + 红点；主张行/覆盖行去浅红/浅黄底；finding 中性边框 + 左 3px 红条；全部替代组合 ≥4.5:1 | c2-spec §3.4、§5.1、§9.1、§14.4；tokens `t13.blockedRedBudget`、`layout.gateBar`、`layout.blockerSummary`、`components.chip / tag / claimRow / finding / messageCard` |
| **图标** | Unicode 字形（☰ ▤ ＋ ▶ × ▾ ▴ ✓ →） | 统一**内联 SVG 16px**（`viewBox 0 0 16 16`、`stroke="currentColor"`、默认 `fill="none"`、1.5px 圆头圆角、仅 `play` 填充）；清单 10 个：menu / panel-right / plus / play / pause / close / chevron-down / chevron-up / check / arrow-right；与文字 gap 4/8 居中或 `vertical-align:-3px`；不用图标字体/外链/emoji | c2-spec §14.5；tokens `t13.icons`、`components.button.icon` |
| **空态锚点** | 无 | 新增极简 **S-Loop / 7 阶段 inline SVG 锚点**：`viewBox 0 0 112 28`、112×28（移动 88×22）、路径 `#cfd5df` 1.5px + 7 节点 `#98a2b3` r=2；欢迎卡左上、标题上方、`margin-bottom:12px`；`aria-hidden`、静态无动效；不抢主入口 | c2-spec §3.3、§14.6；tokens `layout.welcome.anchor`、`t13.emptyAnchor` |
| **Composer 居中** | 底部停靠（当前实现） | 另出静态对比稿 [t-13-composer-centered.html](t-13-composer-centered.html)（单文件离线、0 外部请求/字体/图片、无 JS）；展示 A 当前 vs B 空态居中；明确标注“仅对比稿，不改行为/不直接进产品”；适用条件/风险/选择点见 §14.7 与 §3；**未采纳前工程保持 A** | c2-spec §14.7、§14.9；tokens `layout.composer.t13ComposerCentered`、`t13.composerCentered`、`t13.ownerDecisions` |
| **不变项** | C2 中性浅色/克制蓝；F-01–F-04；T-12B 行为；ID/aria；gate/契约；导出三文件；0 外部请求 | **全部保留**；不加紫色渐变/纸纹衬线/深色霓虹；不新增功能/Agent/Flow；不改 `src/`/`tests/`/`docs/` | c2-spec 头部冲突规则、§14 开头、§14.8；tokens `t13.scope / nonGoals` |

## 2. 关键设计决策

1. **字阶先保可读**：信息性文本一律 ≥12px，技术 chip 保 11px 下限（等宽 11px 在 `#f2f4f7` 上仍 5.26:1）；仅品牌角标 HARNESS（7.5/6/9.5）与品牌展示字标（27）例外，不把品牌组合误当信息文本。
2. **间距统一 4 的倍数阶**：4/8/12/16/24/32（+0）覆盖所有 padding/margin/gap；组件尺寸（图标 16、头像 24、输入高 42、徽标 20、圆点 16、阶段条 3、弹窗宽 620）不属于间距；`gate-rail` margin-top 6/5 为测试锁定例外，不改测试、不扩散。
3. **用块不用框**：去掉机制行与摘要条目的嵌套卡片/边框；第 2 层卡片内条目只用间距或背景分层；阻断解释 summary 去浅蓝框，展开正文用 `#f9fafb` 背景分层；工作台“未生成”空态保留虚线仅作状态语义。
4. **红色当信号不当底色**：阻断态红色预算 ≤10%，仅状态点、左 3px 细条、单个「阻断」标签、固定条 danger 主按钮；中性化后所有文本组合仍 ≥4.5:1（最低仍是全站禁用态 4.93:1；T-13 新组合最低 6.70:1）。
5. **图标去字形依赖**：10 个内联 SVG 16px 替换 Unicode 字形；`currentColor` 继承、`aria-hidden` + `focusable=false`、纯图标按钮保留既有 `aria-label`；play 填充、其余描边；不引入图标字体/外链/emoji。
6. **空态锚点克制**：S-Loop 七节点 SVG 是装饰（`aria-hidden`、静态、无渐变），放在标题上方，视觉权重最低，不抢「载入内置示例任务」主入口，不改变 F-01/F-04 文案顺序与行为。
7. **Composer 居中只做对比稿**：不直接改产品；对比稿单文件离线、0 外部请求；明确适用条件（仅 idle、建议桌面 ≥1024、≤420 不适用）、风险（启动跳动、5 秒/60 秒需重测、焦点/Toast 断言、通用聊天框误解）与负责人选择点（T13-D1/D2/D3）；未选前按 A 实现。
8. **不改行为/契约**：所有 ID/class/aria/data-* 钩子、gate 规则（open blocker 禁定稿；override 需 `human:*` + 非空理由记 `overridden`）、导出三文件内容/哈希/seq、回放一致、工作台拖宽 300–560、无存储策略保持不变。

## 3. 工程实现清单（供工程任务卡；只改 `src/ui/` 与受影响的 `tests/`）

1. **字阶**：按 `c2-spec.md` §14.1 与 `tokens.typography.legacySizeMap` 替换 `src/ui/styles.css` 中 9.5/10/10.5/11.5/12.5/13.5/14.5/15.5/17px；信息性文本 ≥12px、tech-chip 11px、品牌角标 7.5/6/9.5 保留；不改文案与语义结构。
2. **间距**：按 §14.2 与 `tokens.spacing.legacyToNewPx` 收敛 padding/margin/gap 到 0/4/8/12/16/24/32；`gate-rail` margin-top 6/5 保持（测试锁定）；组件高度/图标尺寸不强行套间距表。
3. **去嵌套边框**：`.welcome-mech` 移除 background/border/radius（改 `padding:4px 0` 间距分隔）；`.bs-item` 移除 border/background（静止透明，hover `#f2f4f7`）；`.bs-head` 去底色与底边线；`.blocker-intro summary` 去底色/边框；卡片嵌套 ≤2 层。
4. **阻断红降点缀**：`.gate-fixed-bar` 白底 + 左 3px danger 细条 + 中性文字（去 dangerBg/dangerLine 整圈）；`.blocker-summary` 中性 1px 边框 + 标题中性色 + 红点；`.bs-cat` 中性 `#f2f4f7` / `#475467`；状态芯片 danger 变体白底 + 中性边 + `#101828` + 红点；`.claim.is-blocked` 去 blockedRowBg 浅红底；finding 阻断态中性边框 + 左 3px danger；仅严重级别「阻断」标签与固定条 danger 按钮保留红色块。
5. **图标**：用 §14.5 清单的内联 SVG 16px 替换 `template.html`/`app.js` 中 ☰ ▤ ＋ ▶ × ▾ ▴ ✓ 与动作 `→`；`stroke="currentColor"`、`fill="none"`（play 例外）、`aria-hidden="true"`、`focusable="false"`；纯图标按钮保留 aria-label；不引入图标字体/外链/emoji；暂停按钮补 pause 图标（仅视觉）。
6. **空态锚点**：`welcomeHTML()` 在标题前插入 §14.6 inline SVG（112×28，移动 88×22，7 节点 S 曲线，`aria-hidden`，静态）；不改变标题/价值句/主入口/机制/边界文案与顺序。
7. **Composer 居中**：本轮不实现；[t-13-composer-centered.html](t-13-composer-centered.html) 仅存档，待负责人选择后另开任务卡。
8. **保持不变**：F-01–F-04、T-12B 已落地行为、所有 ID/class/aria/data-* 钩子、gate/契约、导出三文件内容/哈希/seq、回放一致、工作台拖宽 300–560、无存储、0 外部请求/0 console error、C2 中性浅色/克制蓝。
9. **测试同步**：工程任务卡内更新因字号/图标/颜色/去边框变更受影响的既有单测/红队断言（红队独立复验，不得弱化契约/安全断言）；设计不修改 `tests/`。

## 4. 红队验收点（独立复验；建议扩展 Chrome 脚本断言）

1. **字阶**：全部可见信息性文本计算字号 ≥12px；`.tech-chip` ≥11px；仅 `.brand-badge`（7.5/6/9.5）例外；无 9.5/10/10.5/11.5/12.5/13.5/14.5/15.5/17px 残留（`getComputedStyle` 扫描）。
2. **间距**：抽查关键容器 padding/margin/gap ∈ {0,4,8,12,16,24,32}（gate-rail margin-top 6/5 除外）；无零散魔数。
3. **去嵌套边框**：`.welcome-mech` 无边框、无背景；`.bs-item` 静止态无边框、无背景；`.bs-head` 无底边线、无红底；解释 summary 无底色无边框；DOM 嵌套卡片 ≤2 层。
4. **阻断红预算**：阻断态无大面积红底/红框（固定条白/中性底、无整圈红边；摘要中性边框；`.bs-cat` 中性底；主张行无浅红底；finding 阻断态中性边框 + 左 3px 红条）；红色仅出现在状态点、3px 细条、单个「阻断」标签、固定条 danger 按钮；全部文本对比度 ≥4.5:1。
5. **图标**：页面无 ☰ ▤ ＋ ▶ × ▾ ▴ ✓ 作为图标；界面图标为内联 SVG 16×16、`currentColor`、`aria-hidden`；纯图标按钮 aria-label 保留；0 外部图标字体/图片/请求。
6. **空态锚点**：空态欢迎卡内存在 `aria-hidden` 的 inline SVG（112×28，移动 88×22，7 节点，静态无动画），位于标题上方；不抢主入口（主入口首屏可见可点）；欢迎文案逐字与 T-12B 一致。
7. **Composer 居中对比稿**：`design/t-13-composer-centered.html` 单文件离线、0 外部请求/字体/图片；明确标注「仅对比稿，不改行为/不直接进产品」；产品 UI 中 Composer 仍在底部（未采纳前）。
8. **回归不变量**：F-01–F-04、T-12B 全部红队验收点（欢迎顺序/阻断去重/摘要尺寸/跳转可见性/术语降噪/Toast/导出弹窗/新建研究）、ID/aria/data-* 钩子、gate/契约（open blocker 禁定稿；override 需 `human:*` + 非空理由记 `overridden`）、导出三文件哈希/seq、回放一致、工作台拖宽 300–560、320 无横向溢出、0 外部请求/0 console error 全部保持。
9. **三视口**：1440×900、1366×768、320×640 截图与 DOM 测量记录放本地 `private/`；结构化 5 秒/60 秒/T0-T1 仍为 0/0，不得写成已验证。

## 5. 需负责人选择的事项

| 编号 | 问题 | 建议 | 未定前工程口径 |
|---|---|---|---|
| **T13-D1** | 是否采纳「空态 Composer 居中」（对比稿方案 B），还是保持当前底部停靠（方案 A）？ | 先做 5 秒测试再定 | 按 A 实现，不直接改产品 |
| **T13-D2** | 若采纳：适用范围（仅桌面 ≥1024 还是含平板）与启动运行时是否允许过渡动画？ | 仅桌面 ≥1024；启动切换 0ms 直接切换 | 不实现居中分支 |
| **T13-D3** | 空态 S-Loop 七节点锚点是否保留在最终版本？ | 保留（纯装饰、aria-hidden、静态、不抢主入口）；若 5 秒测试显示分散注意可移除 | 按规格实现锚点（装饰） |

## 6. 本轮实际验证（设计侧）

环境：Linux；Node `v22.23.4`；仅 `design/` 变更；**未跑构建/Chrome**（本轮只做规格）；参考视频未观看。

```text
$ node -e "JSON.parse(require('fs').readFileSync('design/tokens.json','utf8'))"
（JSON.parse 通过；version=1.3.0；t13 节点存在；typography.sizePx=tech,meta,body,input,brand,title,welcomeTitle,display）

$ node scripts/check.mjs
{
  "ok": true,
  "filesScanned": 107,
  "privacyFindings": 0,
  "dataSource": {
    "ok": true,
    "manifest": "public-samples/uci-student-performance.source.json",
    "filesVerified": 3,
    "problems": []
  },
  "problems": []
}

$ node scripts/privacy_scan.mjs
{
  "ok": true,
  "filesScanned": 107,
  "findings": []
}

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..162
# tests 162
# suites 0
# pass 162
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3175.291074
```

## 7. 未解决与边界

1. **仅设计规格**：T-13 的字阶/间距/去嵌套边框/红色预算/图标/空态锚点均未在 `src/ui/` 实现，Chrome 与红队验收待做；`design/direction-d-chat-first.html` 仍为 T-07A 基线，未同步 T-10B/T-12B/T-13；不写成“已精修/已通过”。
2. **Composer 居中未定**：对比稿仅静态展示，未采纳、不改行为；是否采纳及范围待负责人 5 秒测试后决定（T13-D1/D2）。
3. **口径**：结构化 5 秒/60 秒/T0-T1 仍为 **0/0**；**G1 Gate 尚未签核**；本文件不构成用户验证、无障碍合规或 Gate 结论；T-13 目标 12/18–12/19、12/20 正式真人测试；不开启 Wave 3，不发帖/部署/提交比赛。
4. **对比度**：T-13 新组合仅为 WCAG 2.x 公式计算（最低 6.70:1，均 ≥4.5:1），未在真实 Chrome 复测；自动检查不等于无障碍合规。
5. **测试口径**：全量 162 测试通过仅说明现有代码/契约未受本轮设计文档改动影响；不代表 T-13 规格已实现或用户可用；`tests/unit/build-ui.test.js` 仍锁定 `gate-rail` margin-top 6/5，本轮未改测试。
6. **参考视频未观看**：BV1pP4y1R7cM、BV1nbe16SESV 当前环境无法播放，本规格未引用其内容；如负责人后续提供可播放入口，仅作补充参考，不改变已签核的 C2 方向与既有 Gate 口径。
