# design/ · Study Agent（C2「对话优先」生产方向 · 设计规格与方向记录）

> 状态：**方向已锁定**（T-07A）。负责人拍板：视觉方向选定 **C2「对话优先」** 为生产方向，**C1「三栏工作台」仅作参考**，T-02 的 **A/B 弃用并保留记录**（D013）；产品名对外统一 **Study Agent**，旧工作名不再用于 UI / README / PRD / 导出等对外文案（D014）；标识选定方案 A「S-Loop 双节点」，规范文件 [brand/logo-mark.svg](brand/logo-mark.svg)，方案 B 归档停用（D015）。
>
> 当前设计规格版本：**v1.7.0 / tokens 1.7.0（T-28A 亮点方案与保留项规格）**。T-28A 基于 main `8744e51`（release 691,985 B `de26d17f…ec65`）完成 5 视口走查（[t-28-review.md](t-28-review.md)，P0=0 / P1=4 / P2=2），在 §15.12 写入保留项规格（320 首动作 ≤1,200 → 模拟 1,169.98；1024–1199 两栏+决定区整行 → 698/343/343、首动作 229.56；导出预览开关上移 77.1/90.2；320 快速画像 sticky 全宽头；桌面按钮 32px 评估）与 3 个亮点（A 首屏可核验闭环微示例 / B 证据矩阵 / C 导出复核清单，均只用真实产物、不改导出哈希）；既有颜色/字号 token 未改；tokens 1.7.0 仅 `meta` + 新增 `t28`；只改 `design/`（[t-28-notes.md](t-28-notes.md)）。以下为历史说明：**v1.6.1 / tokens 1.6.1（T-27A as-built 回填）**。T-27A 基于 main `454cf1f`（release 690,692 B `acc39e9a8…6b40`）按 `src/ui/styles.css` / `src/ui/app.js` 回填 §15.11.1（`.welcome-boundary` padding-top 4px + `.mech-idx` 18×18 + 短视口覆盖）、§15.11.2（实测 1,232px 余量 8px + 真实前缀规则 + 未落地标注 + 跨字体/OS 风险）、§15.11.3（摘要 padding 4px 24px 4px 8px + 640×900 目标 ≤1,400）、关闭 F-T26-05/06 并保留 `:active` 记录与方案（[t-27-notes.md](t-27-notes.md)）；tokens 1.6.1（`t26` 对齐实现、新增 `t27`，不改既有颜色/字号 token 值）；只改 `design/`。以下为 T-26A 历史说明：**v1.6 / tokens 1.6.0（T-26A 走查增量：320×640 首屏 + 320 首动作 ≤1,240px + 768 单列首动作 ≤1,400px + 对比度 ≥5.0:1）**。T-26A 基于 main `74ca1d1` 完成 5 视口设计走查（[t-26-review.md](t-26-review.md)，P0=0 / P1=4 / P2=7），在 §15.11 写入 4 项观察方案（320×640 欢迎块二次压缩、≤420 闸门前缀压缩、421–1023 主张默认折叠摘要、`color.disabledInk #5d6675→#586172`）与微交互基线；仅 `disabledInk` 一个颜色 token 变更，其余颜色/字号 token 不动；只改 `design/`。以下为 T-25A 历史说明：**v1.5 / tokens 1.5.0（T-25A 术语/状态口径 + 320 双入口紧凑例外 + 规格例外）**。T-25A 按 T-24A 走查与 T-24B/T-24C 收口结论登记：§15.3.2 的 320 双入口紧凑例外（padding `4px 12px`、gap `8px`、min-height `56px`、同宽、高度随说明自然增长；≥421px 保持 `12px 16px` 且等高）、§15.10 术语/状态口径（接受修改/手动改写/写理由覆盖；已接受修改/已手动改写/已写理由覆盖；override 唯一主文案「人工覆盖，不算系统通过」；导出「人工覆盖，不算系统通过（标记为 overridden，不记为已处理）」）、首条 finding 口径（点「去处理」后头部+标题完整可见，不要求整卡一屏）、≤420px 闸门动作/表单按钮 min-height 40px（桌面 28px）与保留不修项（F-T24-04 / F-T24-06 / F-T24-09 / F-T24-10 / F-T24-12）；**只改 `design/`，未改 `src/`/`tests/`/`docs/`/`release/`**；不改任何既有颜色/字号 token；T-15B 路由/双入口/证据前台化仍为权威规格（T-24B 已落地主要视觉/文案修复，T-25A 规范目标待工程并行对齐，见 [t-25-notes.md](t-25-notes.md) §4）。
>
> 口径：**结构化 5 秒 / 60 秒 / T0-T1 仍为 0/0**（真人测试尚未执行）；**G1 Gate 尚未签核**；T-15B 参考对象（华为云 AgentArts）截图未进入环境、未查看、未引用；T-13 两条参考视频当前环境无法播放，未观看、未引用；离线单文件、0 模型调用；方向稿内任务、证据卡、统计数值、运行轨迹与文本全部是**演示占位**，不是真实研究结论、不是真实文献引用；T-12B/T-13/T-15B 规格变更的工程实现与视觉走查待做。`design/` 下文件不是已实现产品界面。
>
> **G3 落地页 / 对外叙事（T-16B 更新）**：[g3-landing-narrative-draft.md](g3-landing-narrative-draft.md) 与 [g3-landing-draft.html](g3-landing-draft.html) 已写入 T-15 已落地能力（运行前路由守卫四类、首屏双入口「快速画像（本地 CSV）」/「证据链研究（内置演示）」、证据前台化）；另出可选静态设计稿 [t-16b-review-adversarial-override-draft.html](t-16b-review-adversarial-override-draft.html)（审稿对抗三栏对照 + override 不算系统通过；仅设计稿、不改 gate/契约）。仅改 `design/` 下这三份文件与本索引；未改 `src/`/`tests/`/`docs/`。

## 1. 当前交付与事实源（T-07A）

| 文件 | 状态 | 说明 |
|---|---|---|
| [t-103-agent-collaboration.md](t-103-agent-collaboration.md) | **T-103A 规格（最新 · 未实现）** | 子 Agent 可用化 + Leader–Partner 协作面板：侧栏 6 Agent 审计（DOM/可访问性/点击行为）、真实数据映射（DOM 源 / 缺失字段 / 推导规则，标注「由运行记录映射」）、Agent 详情（点击/键盘/焦点陷阱与回返、职责与边界、真实产物/证据/主张/发现/计数、上下游交接、空态与响应式 1440/1024/320）、协作面板（Leader+5 Partner+人工闸门、真实时间线、两个布局方案与推荐 B、空态/降级/失败、禁止假聊天/假进度）、与 7 阶段/6 Agent/证据门控/三动作/override/v3 token 一致性、云端边界、5 项高 ROI 建议、AC-01…AC-30、实现落点（仅 `src/ui/harness.js`/`harness.css`/`harness-template.html`）与测试同步清单；基线 `e0ef7c2`；只写 `design/` |
| [t-103-wireframe.html](t-103-wireframe.html) | **T-103A 静态线框（设计示意）** | 纯 HTML/CSS、无 JS、无外链：1440 侧栏停靠详情（等待人工/未轮到/完成）、1024 覆盖式、320 全宽抽屉、Leader–Partner 协作面板（推荐方案 B：Leader 摘要/6 节点/交接箭头/人工闸门/时间线/空态）、方案 A 工作台第 5 页签对比、明确禁止项；数值来自基线内置演示真实运行并标注「由运行记录映射」；不是已实现界面 |
| [c2-spec.md](c2-spec.md) | **当前设计规格 v1.7.0（P0）** | 品牌规范、布局尺寸、色彩/字阶/间距/组件、7 个关键状态（空态/运行中/暂停/待人工/审稿阻断/已解决/完成 + 导出弹窗）、右侧工作台抽屉交互（默认收起 + 待处理数字徽标）、响应式断点、动效、无障碍对比度、C2 稿需删除/降级的占位与非 P0 元素、工程验收清单；**§14 为 T-13 UI 精修规格**；**§15 为 T-15B 任务路由/首屏双入口/证据前台化规格（权威增量）**；**§15.3.2（v1.5）为 320 双入口紧凑例外、§15.10（v1.5）为 T-25A 术语/状态口径、首条 finding 口径、≤420px 闸门按钮 40px 与保留不修项（权威增量）** |
| [tokens.json](tokens.json) | **机器可读 tokens 1.7.0** | 品牌、色彩、字阶（7 级 + 品牌例外）、间距、圆角、阴影、布局（欢迎块双入口/Composer 范围提示）、断点、动效、组件、状态（含 T-15B 路由结果态）、对比度（含 T-15B 新组合公式计算）、T-12B 映射、T-13 精修节点（`t13`）、T-15B 节点（`t15b`）、**T-25A 节点（`t25`：术语/320 双入口例外/首条 finding 口径/闸门按钮高度/保留不修项/变更映射）**；`deprecated` 记录 A/B/C1 与待删除项 |
| [t-26-review.md](t-26-review.md) | **T-26A 设计走查报告**（5 视口：1440×900 / 1024×768 / 768×1024 / 320×720 / 320×640） | 首屏、快速画像（错误态/真实 UCI/宽表/长问题）、审稿三栏、工作台四标签、导出弹窗；P0=0 / P1=4 / P2=7；4 项观察方案与模拟数据、微交互清单、期望 vs 实际、修/不修 |
| [t-28-review.md](t-28-review.md) | **T-28A 亮点方案与保留项规格走查报告**（5 视口） | 基线实测（320 首动作 1,231.55 / 1024 三栏 224.66 / 导出开关 3,409·5,958 / 快速画像关闭滚出）；P0=0 / P1=4 / P2=2；5 个保留项规格与模拟验证、3 个亮点（A/B/C）文案与验收、DOM/aria 变化、限制 |
| [t-28-notes.md](t-28-notes.md) | **T-28A 亮点与保留项规格说明**（设计评审） | 保留项数值/取舍、亮点 A/B/C 规格、DOM/aria 变化清单、旧→新映射、测试同步清单、验证实际输出 |
| [cloud-p1/ux.md](cloud-p1/ux.md) | **云端 P1 体验设计规格（T-29A；独立云端前端，未实现）** | 云端入口与离线关系、匿名会话/限额/隐私、流式 7 阶段+人工闸门与重连/失败/超时、真实来源证据卡与未解决缺口、`模型建议，非证据`、四类降级与出口、三栏闸门与 5 视口降级、tokens/aria/验收判据；不改离线 §1–§15 数值 |
| [g3-landing-spec.md](g3-landing-spec.md) | **G3 落地页规格与文案（T-30A）** | 首屏 `Study Agent · 科研协作 Harness` + 副标 + 双 CTA（`/study-agent.html`、`/cloud`）+ GitHub；3 亮点；真实数据（6 证据卡/DeepSeek 13,055ms·1,486+1,497 tokens/6+6 建议/47,344 字符/1,170px/1024 两栏+决定整行/699,675 B·152,313 B）；边界与 L0–L2、隐私、视频占位与提交入口、5 视口与验收判据 |
| [g3-landing-draft.html](g3-landing-draft.html) | **G3 落地页静态视觉稿（T-30A）** | 单文件、内联 CSS、0 外部资源、不依赖图片/字体/统计；首屏/亮点/真实数据/边界/隐私/视频与提交入口/页脚；静态草案未上线 |
| [g3-demo-script.md](g3-demo-script.md) | **G3 3 分钟演示分镜与旁白（T-30A）** | 0:00–0:20 定位 / 0:20–0:50 离线演示 / 0:50–1:30 云端真实检索+DeepSeek 建议非证据+闸门+导出 / 1:30–2:10 亮点 / 2:10–2:40 真实 E2E 数据与边界 / 2:40–3:00 价值与链接；含字幕、操作、离线兜底与脱敏规范 |
| [g3-post-draft.md](g3-post-draft.md) | **G3 提交帖文草稿（T-30A）** | 标题三选一、正文、两个体验链接、视频占位、TRAE 实践、Session ID ≥3 占位（负责人提供）、真实数据/边界/隐私、发布前检查清单；未发布 |
| [g3-screenshot-list.md](g3-screenshot-list.md) | **G3 截图清单（T-30A）** | 已有 8 张真实截图（01-idle-1440…08-cloud-public-live，负责人提供/2026-12-20）+ ≥3 张开发过程截图（待负责人提供）；来源/日期/状态/脱敏规则；不用示意图替代、不写 `d:/` 路径 |
| [t-27-notes.md](t-27-notes.md) | **T-27A 规格回填（as-built）说明**（设计评审） | 回填清单与逐项证据（styles.css/app.js 行号 + CDP 实测）、旧→新映射、未修/观察登记（640×900 目标 ≤1,400 与 `:active` 方案）、验证实际输出与限制 |
| [t-26-notes.md](t-26-notes.md) | **T-26A 走查结论与规格增量说明**（设计评审） | 4 项观察方案与红队判据、c2-spec v1.6 §15.11 / tokens 1.6.0 增量、旧→新变更映射、测试同步清单、验证与限制 |
| [t-25-notes.md](t-25-notes.md) | **T-25A 术语与规格例外说明**（设计评审） | 术语表（三动作/三状态/override 唯一主文案/导出说明/表单/Toast/导出动作）、320 双入口紧凑例外、首条 finding 口径、≤420px 闸门按钮 40px、保留不修项、旧→新变更映射、与 main `48b85c5` 的并行工程对齐清单、验证输出 |
| [g3-landing-narrative-draft.md](g3-landing-narrative-draft.md) | **G3 落地页 / 对外叙事草案**（T-10F2 · T-16B 更新） | 对外叙事、首屏主张与双入口、运行前路由守卫四类、证据前台化、能力边界与不可宣称清单、验证状态口径；已写入 T-15 能力 |
| [g3-landing-draft.html](g3-landing-draft.html) | **G3 落地页静态草案**（单文件离线） | 静态叙事页，不接产品功能；0 外部请求 / 字体 / 图片 / 外链；首屏双入口、路由守卫四卡、证据追溯路径、边界与验证状态 |
| [t-16b-review-adversarial-override-draft.html](t-16b-review-adversarial-override-draft.html) | **T-16B 可选静态设计稿** | 审稿对抗三栏对照（主张与证据 / Reviewer 发现 / 你的决定）+ override 不算系统通过；**仅设计稿、不改 gate/契约**；单文件离线 |
| [t-15b-routing-evidence-notes.md](t-15b-routing-evidence-notes.md) | **T-15B 路由与证据说明**（设计评审） | 变更映射、四类路由与文案/状态/aria、双入口与 Composer 关系、证据前台化层级/折叠/追溯、工程实现清单、红队验收点、需负责人确认项（T15B-D1..D7）、本轮实际验证输出 |
| [t-13-polish-notes.md](t-13-polish-notes.md) | **T-13A 精修说明**（历史设计评审） | 旧→新变更映射、工程实现清单、红队验收点、需负责人选择事项（Composer 居中 T13-D1/D2、S-Loop 锚点 T13-D3）、本轮实际验证输出 |
| [t-13-composer-centered.html](t-13-composer-centered.html) | **静态对比稿（未采纳）** | 空态 Composer 当前底部停靠（A）vs 居中（B）单文件离线对比；**仅对比稿，不改行为/不直接进产品**；0 外部请求/字体/图片；含适用条件、风险与负责人选择点 |
| [direction-d-chat-first.html](direction-d-chat-first.html) | **C2 生产方向基准稿**（单文件离线可点） | 已替换为 Study Agent 品牌与 S-Loop mark；桌面工作台改为**默认收起**，到达 blocker/待人工时入口显示**数字徽标**；其余演示占位/非 P0 元素按 `c2-spec.md` §11 由工程实现时处理 |
| [brand/logo-mark.svg](brand/logo-mark.svg) | **正式生产标识**（D015） | 方案 A「S-Loop 双节点」，`currentColor`，`viewBox="0 0 40 40"` |
| [brand/logo-mark-a.svg](brand/logo-mark-a.svg) | 参考源文件（保留不删） | 方案 A 原探索文件，几何与 `logo-mark.svg` 一致 |
| [brand/logo-mark-b.svg](brand/logo-mark-b.svg) | **归档停用**（只加标注，不删除） | 方案 B「Book Node」，不用于生产；历史记录 |
| [brand/logo-preview.html](brand/logo-preview.html) | 本地预览（已更新） | 展示主组合/浅底/深底/小尺寸；B 标为归档停用 |
| [brand/README.md](brand/README.md) | 品牌规范摘要 | Study Agent 主组合、颜色 `#0F172A`/`#F8FAFC`、最小尺寸与留白、禁用项 |
| [direction-c-workspace.html](direction-c-workspace.html) | **仅作参考**（D013） | C1「三栏工作台」；不作为生产 UI 依据，不删除 |
| [direction-a-archive.html](direction-a-archive.html)、[direction-b-console.html](direction-b-console.html) | **已弃用**（D012/D013，不删改） | A「纸面档案」/ B「任务指挥舱」历史记录，不再做 5 秒测试、不基于它们写生产 UI |

> 决策依据：D013（C2 选定、C1 仅参考、A/B 弃用）、D014（Study Agent 命名）、D015（方案 A 标识）。当前 `main` 的 `docs/03-decisions.md` 只到 D012，D013–D015 由团队助理/产品与用户研究补充入库。

## 2. 方向与选择结论

| 方向 | 文件 | 状态 | 定位 / 取舍 |
|---|---|---|---|
| **C2 · 对话优先** | [direction-d-chat-first.html](direction-d-chat-first.html) | **已选定 · 生产方向（D013）** | 窄左栏 212px（品牌/新建研究/6 个 Agent/当前任务）+ 大对话流 + 右侧工作台抽屉（桌面默认收起、展开 348px；≤1023 覆盖抽屉）+ 突出 Composer。取舍：对话感更强、围绕“个人 Agent 团队”的主舞台；工作台信息通过明显入口与数字徽标按需展开。 |
| **C1 · 三栏工作台** | [direction-c-workspace.html](direction-c-workspace.html) | **仅作参考（D013）** | 三栏同屏（左 256 / 中自适应 / 右 372），信息密度更高；保留作对比参考，不再作为生产依据。 |
| **A · 纸面档案** | [direction-a-archive.html](direction-a-archive.html) | **已弃用（D012）** | 纸质档案编辑语言，不符合前沿多 Agent 个人助手产品语言；保留不删改。 |
| **B · 任务指挥舱** | [direction-b-console.html](direction-b-console.html) | **已弃用（D012）** | 深色控制台语言；保留不删改。 |

**共同视觉语言**：浅色中性底 `#f4f5f7`、白卡片、细边框 `#e3e7ed`、小圆角 6–12px、轻阴影、单一克制主色蓝 `#1d4ed8`、系统无衬线字体（0 外部字体）；首屏即产品界面，无海报式大标题；无纸纹复古、无深色霓虹大屏、无紫色 AI 渐变；全部离线、0 外部请求。

**C2 基准稿的当前交互要点**（T-07A 规范）：

- 工作台抽屉桌面**默认收起**，顶栏“▤ 工作台”入口常驻明显；点击“主张/查看证据/在证据台账中查看”才按上下文展开。
- 阶段 06 完成进入 `HUMAN_GATE` / 审稿阻断时：状态芯片“等待人工 · 2 阻断”、阻断条出现，工作台入口显示**红色数字徽标 `2`**（open blocker 数，minor 不计），处理后 `2 → 1 → 隐藏`；不强制弹开抽屉。
- 品牌统一 `[mark] study agent [HARNESS]` + 副标 `科研协作 Harness`，单色 `#0F172A`，无渐变/阴影。
- 完整尺寸、状态、响应式、动效、对比度与“需删除/降级的占位与非 P0 元素”见 [c2-spec.md](c2-spec.md) 与 [tokens.json](tokens.json)。

**T-13 精修要点（v1.3，仅视觉/排版/图标/文案层级；不改 gate/契约/行为）**：

- 字阶收敛：信息性文本 ≥12px、技术 chip ≥11px、仅品牌角标例外；间距收敛到 0/4/8/12/16/24/32（gate-rail 6/5 测试锁定例外）。
- 去嵌套边框：欢迎机制行、阻断摘要条目不再用嵌套卡片/边框；卡片最多两层；阻断解释 summary 去框。
- 阻断红色降为约 10% 点缀：只保留状态点、左 3px 细条、单个「阻断」标签、固定条 danger 主按钮；替代组合 ≥4.5:1。
- 图标统一内联 SVG 16px（10 个清单，`currentColor`，不用图标字体/外链）；空态新增极简 S-Loop/7 阶段 SVG 锚点（装饰、静态、不抢主入口）。
- 空态 Composer 居中仅出静态对比稿 [t-13-composer-centered.html](t-13-composer-centered.html)，标注“仅对比稿，不改行为/不直接进产品”，待负责人选择；未定前工程保持底部停靠。
- 详见 [c2-spec.md](c2-spec.md) §14 与 [t-13-polish-notes.md](t-13-polish-notes.md)。

## 3. 关键状态与设计规格索引

- 7 个关键状态：空态、运行中、暂停、待人工（HUMAN_GATE）、审稿阻断、已解决（可定稿）、完成；加导出弹窗 → [c2-spec.md](c2-spec.md) §7。
- 右侧工作台抽屉交互与数字徽标规则 → [c2-spec.md](c2-spec.md) §4。
- 响应式断点：≥1024 桌面、≤800 高紧凑、≤1023 覆盖抽屉、≤420/320 手机 → §8。
- 无障碍对比度：实测最低 4.93:1（禁用态），全状态 0 违规；未做读屏器人工走查 → §9。
- 需删除/降级/替换的占位与非 P0 元素（确保不加辅助功能）→ §11。
- 工程还原验收清单与视觉走查记录（待工程实现 PR）→ §12。
- T-13 UI 精修规格（字阶/间距/去嵌套边框/阻断红色预算/图标/空态锚点/Composer 居中对比稿）→ §14；变更映射与负责人选择点 → [t-13-polish-notes.md](t-13-polish-notes.md)。
- T-15B 运行前研究任务路由/范围守卫、首屏双入口、证据前台化 → §15；变更映射、工程清单、红队验收与负责人确认项 → [t-15b-routing-evidence-notes.md](t-15b-routing-evidence-notes.md)。

## 4. 本地验证记录（历史 T-02R / T-07A + 本轮 T-13A）

### 4.0 本轮 T-103A（子 Agent 可用化 + Leader–Partner 协作面板设计；仅 `design/`）

- 基线 `origin/main` = `e0ef7c2`（任务卡一致）；新增 `design/t-103-agent-collaboration.md`、`design/t-103-wireframe.html`（静态线框，纯 HTML/CSS、无 JS/无外链），更新本索引；未改产品代码 / 测试 / `release/` / `site/` / `scripts/` / `server/` / `web/`。
- 审计：真实 Chrome/CDP 三视口（1440/1024/320）× 空闲/闸门/完成，12 张截图、0 console error / 0 外链；实测侧栏 6 个 Agent 行是不可聚焦、无点击处理的 `<li>`（`audit.json`）；真实 DOM 数据源 9 类、缺失字段 6 类；内置演示真值：闸门 41 事件 / 完成 58 事件、12 产物版本、5 证据卡、12 主张、5 发现（3 阻断 + 2 重要）、3 决定。
- 规格：Agent 详情（button 列表 + roving tabindex、Enter/Esc、焦点陷阱与回焦、角色职责与边界、真实产物/证据/主张/发现/决定/事件、上下游交接、空态、1440 停靠 / 1024 覆盖 / 320 抽屉、不写 storage）；Leader–Partner 协作面板（Leader 摘要 + 5 Partner + 人工闸门节点「去处理」+ 真实时间线 + 空态/降级/失败 + 禁止假聊天/假消息/假进度/假时间戳）；两布局方案对比（A 工作台第 5 页签 vs B 独立面板，**推荐 B**）；AC-01…AC-30；实现落点仅 `src/ui/harness.js`/`harness.css`/`harness-template.html`，不改共享 `app.js/styles.css/template.html`；云端 parity 建议另开任务卡。
- 验证：`npm test` 321/321 通过；`check.mjs` ok（写入后 326 文件，0 隐私命中）；`privacy_scan.mjs` ok（写入后 326 文件，0 findings）；`perf_budget.mjs` ok（harness 937,648 B / gzip9 220,079；legacy 699,675 B / `39c4d3fc…13ba` 不变）；线框 Chrome 实测 1440/320 横向溢出 0、0 脚本/0 外链。
- 口径：设计规格与静态线框，不代表工程已实现；各 AC 未运行；无 GitHub 凭据，patch/bundle/sha256 导出到共享目录；真人测试 0/0。

### 4.0 本轮 T-30A（G3/G4 材料设计：落地页/分镜/帖文/截图清单；仅 `design/`）

- 基线 main `3d71af1`；新增 `design/g3-landing-spec.md`、`design/g3-demo-script.md`、`design/g3-post-draft.md`、`design/g3-screenshot-list.md`；重写 `design/g3-landing-draft.html`（静态视觉稿，0 外部资源、不依赖图片）；旧 `g3-landing-narrative-draft.md` 标注历史；`design/README.md` 索引；未改产品代码/测试/release/服务器。
- 真实数据（2026-12-20，来源 `docs/qa/cloud-p1-acceptance.md §9`、`docs/qa/t28-highlights.md`）：真实检索 6 张证据卡（OpenAlex/Crossref）；DeepSeek `deepseek-flash` 13,055ms、1,486+1,497 tokens；6 suggestedClaims、6 reviewNotes、0 rejected/unknown；3 blocker `accept_fix` → done/FINALIZE；导出 47,344 字符含「模型建议（非证据）」；320 首动作 1,170px、1024 两栏+决定整行；离线 699,675 B、云端 152,313 B。
- 边界：L0–L2 + 真实检索/LLM 已实测（无 fixture）；未做 L3/L4；真实反馈 1 位（自由反馈）；结构化 5 秒/60 秒/T0–T1 = 0/0；G1 Gate 未签核；未做真人测试/读屏器人工走查；视频占位、Session ID ≥3 与开发过程截图待负责人提供；无外链字体/图片/统计、无 `d:/` 路径。
- 口径：设计草案未上线；发布/部署/发帖仅由负责人本人执行。

### 4.0（历史）T-29A（云端 P1 体验设计；独立云端前端，仅 `design/`）

- 基线 main `2b4906f`；新增 `design/cloud-p1/ux.md`（云端入口与离线关系、匿名会话/限额/隐私、流式进度与重连/失败/超时、真实来源证据卡与未解决缺口、模型建议标注、四类降级、三栏闸门 5 视口降级、tokens/aria/验收判据）；`design/c2-spec.md` 追加 §16 云端附注（**不改变 §1–§15 离线规格数值**）；`design/README.md` 索引；未改产品代码/测试/tokens/离线 release。
- 口径：云端 P1 未实现（设计规格）；不新增功能/页面/路由（云端前端本身除外）；不编造数据/来源/进度；G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 仍 0/0；演示/G3 冻结。

### 4.0（历史）T-28A（亮点方案 A/B/C + 5 项保留项规格；仅 `design/`）

- 基线 main `8744e51` / release 691,985 B `de26d17f…ec65`（T-27C 最终收口：0 开放 P0/P1/P2；320×720 边界 57=57；640×900 首动作 1,373px；`:active` 已落地）。
- 更新 `design/c2-spec.md`（v1.7.0：新增 §15.12；头部/冲突规则/索引）、`design/tokens.json`（1.7.0：`meta` + 新增 `t28`；既有颜色/字号 token 未改）、`design/README.md`；新增 `design/t-28-review.md`、`design/t-28-notes.md`；未改产品代码/测试。
- 保留项：320 首动作 1,231.55 → 模拟 **1,169.98**（目标 ≤1,180 / 上限 ≤1,200）；1024–1199 两栏+决定区整行置顶（1024 决定 698 / 主张 343 / 审稿 343，首动作 306.75 → **229.56**；DOM `decision→claim→review`）；导出预览开关上移到 `modal-sub` 后（3,409/5,958 → **77.1/90.2**，5 视口可见可点）；320 快速画像 sticky 全宽头（关闭任意滚动可见）；桌面按钮 28→32 评估（可做，推荐 32px；36px 不推荐；不排期登记不修）。
- 亮点：A 首屏可核验闭环微示例（≥421 可见、≤420 隐藏、1024 余量 27.55）；B 证据矩阵（12 主张 × 5 证据卡，默认折叠、横滚 + 首列 sticky）；C 导出复核清单（动态真值、无新增焦点停靠点、不改导出哈希）。
- 验证：`check.mjs` ok（163 文件、0 隐私命中）、`privacy_scan.mjs` ok（163 文件、0 命中）、`node --test` 260 项 / 259 通过 / 1 失败——唯一失败为 `tests/unit/t26c-visual-refine.test.js` 仍断言 `tokens.meta.version === '1.6.1'`（实际 1.7.0），因只写 `design/` 未改测试，待工程/红队同步版本断言。
- 口径：内部走查非真人测试；G1 Gate 尚未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0/0；演示/G3 冻结；模拟验证不代表工程已实现。

### 4.0（历史）T-27A（规格回填 as-built；仅 `design/`）

- 基线 main `454cf1f` / release 690,692 B `acc39e9a8…6b40`（T-26D 收口：0 开放 P0/P1；P2 仅 `:active` 记录不修）。
- 更新 `design/c2-spec.md`（v1.6.1：§15.11.1 边界句 padding-top 4px + mech-idx 18×18 + 短视口覆盖；§15.11.2 按实现回填 gate 前缀值、标注未落地规则、320 首动作实测 1,232px 余量 8px + 跨字体/OS 风险；§15.11.3 摘要 padding 4px 24px 4px 8px + 640×900 目标 ≤1,400；§15.11.5/6/7 关闭 F-T26-05/06、`:active` 方案与未修登记）、`design/tokens.json`（1.6.1：`updated 2026-12-20`、`t26` 对齐实现、新增 `t27`；不改既有颜色/字号 token 值）、`design/README.md`；新增 `design/t-27-notes.md`；未改产品代码/测试。
- 实测回填：320×640 边界句余量 7.41px、`scrollHeight=57=clientHeight`；320 首动作 1,231.55px（登记 1,232，≤1,240）；768 首动作 1,382.27px（≤1,400）；640×900 1,408.86px（目标 ≤1,400，未达 8.86px，未修/观察）；1440 278.16 / 1024 306.75；`:active` 规则 0 条。
- 验证：`check.mjs` ok（159 文件、0 隐私命中）、`privacy_scan.mjs` ok（159 文件、0 命中）、`node --test` 257 项 / 256 通过 / 1 失败——唯一失败为 `tests/unit/t26c-visual-refine.test.js:101` 仍断言 `tokens.meta.version === '1.6.0'`（实际 1.6.1），因只写 `design/` 未改测试，待工程/红队同步版本断言。
- 口径：内部规格回填，非真人测试；G1 Gate 尚未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0/0；演示/G3 冻结。

### 4.0（历史）T-26A（5 视口设计走查 + 4 项观察方案 + 微交互基线；仅 `design/`）

- 更新 `design/c2-spec.md`（v1.6：新增 §15.11、同步 §15.3.1/§15.3.2/§15.10.6/§9.1/头部）、`design/tokens.json`（1.6.0：`meta`、`color.disabledInk #5d6675→#586172`、`contrast` 5.31/5.66、`minimumMeasured 5.19`、新增 `t26`；其余颜色/字号/间距/布局 token 未变）、`design/README.md`；新增 `design/t-26-review.md`、`design/t-26-notes.md`；未改 `src/`、`tests/`、`scripts/`、`docs/`、`release/`。
- 4 项观察方案（本地 CDP 临时注入 CSS 模拟，未改仓库）：① 320×640 首屏边界句 542.7→487.4（余量 7.4px，scrollTop=0；保持入口 padding 4px 12px / gap 8 / min-height 56 / 自然高度）；② 320 首动作 1,273.8→1,140.2px（≤1,240）；③ 768 单列主张默认折叠摘要化，首动作 1,958.6→1,382.3px（≤1,400）；④ 禁用主按钮对比度 4.93→5.31:1，全页最低 5.19，0 违规。
- 走查结论：P0=0 / P1=4（4 项观察项）/ P2=7（F-T26-05 320×640 快速画像下载差 25px 建议修；F-T26-06 输入框焦点环弱建议修；F-T26-07 无 :active、F-T26-08 导出预览开关、F-T26-09 1024 三栏、F-T26-10 整卡口径、F-T26-11 320 快速画像关闭滚出 记录/不修）；5 视口 × 8 状态裁切/字号越界/报错/外链均为 0。
- 口径：内部走查非真人测试；G1 Gate 尚未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0/0；演示/G3 冻结；T-26A 为设计规格增量，不代表工程已实现或已验证。

### 4.0（历史）T-25A（术语/状态口径 + 320 双入口紧凑例外 + 规格例外；仅 `design/`）

- 更新 `design/c2-spec.md`（v1.5：§15.3.1/§15.3.2 320 紧凑例外、§15.10 术语/口径/例外/对齐清单、§6/§7/§15 旧文案同步）、`design/tokens.json`（1.5.0：`meta`、`terminology`/`states` 同步、新增 `t25` 节点；**不改任何既有颜色/字号 token**）、`design/README.md`；新增 `design/t-25-notes.md`；**未改** `src/`、`tests/`、`scripts/`、`docs/`、`release/`、`public-samples/`；未跑构建/Chrome。
- 内容：320 双入口紧凑例外（padding `4px 12px`、gap `8px`、min-height `56px`、同宽、高度随说明自然增长；≥421px 保持 `12px 16px` 且等高）；术语/状态口径（接受修改/手动改写/写理由覆盖；已接受修改/已手动改写/已写理由覆盖；override 唯一主文案「人工覆盖，不算系统通过」；导出「人工覆盖，不算系统通过（标记为 overridden，不记为已处理）」）；首条 finding 口径（点「去处理」后头部+标题完整可见，不要求整卡一屏）；≤420px 闸门动作/表单按钮 min-height 40px（桌面 28px）；保留不修项（F-T24-04 / F-T24-06 / F-T24-09 / F-T24-10 桌面 / F-T24-12）。
- 实际验证：`tokens.json` 可被 `JSON.parse`（1.5.0，`updated: 2026-12-19`）；`node scripts/check.mjs` 通过（filesScanned 151、privacyFindings 0）；`node scripts/privacy_scan.mjs` 通过（filesScanned 151、findings 0）；`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` **247/247** 通过。完整说明见 [t-25-notes.md](t-25-notes.md)。
- 口径：结构化 5 秒 / 60 秒 / T0–T1 仍为 0/0；G1 Gate 尚未签核；T-25A 为设计规格任务，不代表工程已实现或已通过验收；与工程并行、不等待工程。

### 4.0（历史）T-16B（G3 落地页叙事更新 T-15 能力 + 可选审稿对抗设计稿；仅 `design/`）

- 更新 `design/g3-landing-narrative-draft.md`、`design/g3-landing-draft.html`、`design/README.md`；新增 `design/t-16b-review-adversarial-override-draft.html`（仅设计稿、不改 gate/契约）；**未改 `src/`/`tests/`/`docs/`**，未新增功能 / Agent / Flow。
- 内容：运行前路由守卫四类（`builtin_demo` / `local_profile` / `evidence_chain_research` 离线不可用 + P1 可选云端适配器路线 / `non_research`）、首屏双入口「快速画像（本地 CSV）」/「证据链研究（内置演示）」、证据前台化（主张 → 证据卡 / 引文 / `sourceLocator` / `sourceHash` / 复算值 / 审稿发现，保留 runtime 真值）；保留 3 条 UCI `real_public` + 2 条 `demo_corpus`、文献检索 / 论文全文写作 / 模型调用不在本版；G1 Gate 尚未签核；结构化 5 秒 / 60 秒 / T0–T1 仍为 0/0。
- 实际验证：`node scripts/check.mjs` 通过（filesScanned 115、privacyFindings 0）；`node scripts/privacy_scan.mjs` 通过（filesScanned 115、findings 0）；`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` **175/175** 通过；真实 Chrome 157 / CDP 三视口（1440×900 / 1366×768 / 320×640）两页横向溢出 0、外部请求 0、外链 0、对比度违规 0。完整输出见 [g3-landing-narrative-draft.md](g3-landing-narrative-draft.md) §13。

### 4.0（历史）T-15B（路由/双入口/证据前台化设计规格；仅 `design/`）

- 更新 `design/c2-spec.md`（v1.4，新增 §15）、`design/tokens.json`（1.4.0，新增 `t15b` 并同步欢迎块双入口 tokens）、`design/README.md`，新增 `design/t-15b-routing-evidence-notes.md`；**未改 `src/`/`tests/`/`docs/`，未跑构建/Chrome**。
- 实际验证：`tokens.json` 可被 `JSON.parse`（1.4.0）；`node scripts/check.mjs` 通过；`node scripts/privacy_scan.mjs` 通过；`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` 169/169 通过。完整输出见 [t-15b-routing-evidence-notes.md](t-15b-routing-evidence-notes.md) §7。
- 口径：结构化 5 秒/60 秒/T0-T1 仍为 0/0；G1 Gate 尚未签核；参考截图未进入环境、未查看；Composer 居中未采纳、本轮不实现；离线单文件、0 模型调用；不开启 Wave 3、不发帖/部署/提交。

### 4.1 历史 T-13A（UI 精修设计规格；仅 `design/`）

- 仅更新 `design/c2-spec.md`（v1.3）、`design/tokens.json`（1.3.0）、`design/README.md`，新增 `design/t-13-polish-notes.md` 与 `design/t-13-composer-centered.html`；**未改 `src/`/`tests/`/`docs/`，未跑构建/Chrome**（本轮只做规格）。
- 实际验证：`tokens.json` 可被 `JSON.parse`（1.3.0）；`node scripts/check.mjs` 通过（filesScanned 107、privacyFindings 0）；`node scripts/privacy_scan.mjs` 通过（filesScanned 107、findings 0）；`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` 162/162 通过。完整输出见 [t-13-polish-notes.md](t-13-polish-notes.md) §6。
- 口径：结构化 5 秒/60 秒/T0-T1 仍为 0/0；G1 Gate 尚未签核；参考视频未观看；T-13 新组合对比度仅公式计算，未做 Chrome 复测；Composer 居中对比稿未采纳、不改行为。

### 4.2 历史 T-07A（品牌替换 + 工作台默认收起 + 数字徽标）

验证环境：Node v22.23.4；Google Chrome 157.0.8103.38（headless + CDP，临时脚本未入库）；`file://` 直接加载更新后的 C2 基准稿。

- 真实 Chrome 交互/响应式/对比度自检（临时脚本 38 项）：**38 / 38 通过**。覆盖：品牌主组合与旧名清除、桌面工作台默认收起（`display:none`、`aria-expanded=false`）、入口可见（1440×900 实测 72×31px）、阻断时徽标 `2` 可见（16×16px）/`aria-label="工作台，2 项待处理"`、不强制弹开、抽屉展开 348px 且 `审稿闸门` 为活动 tab、4 个 tab 均 `tabindex=0`、接受修改后徽标 `2 → 1`、带理由忽略空理由禁用确认/填理由后可确认、已解决状态徽标隐藏且 override 显示“人工覆盖 overridden（不算系统通过）”、完成态 7/7 与导出弹窗、Esc 关闭弹窗、320×640 无横向溢出与覆盖抽屉（宽 294px）、0 外部请求、0 console error/JS 异常。
- 对比度（可见文本节点 ≥4.5:1）：1440 空态 98 节点最低 5.26；1440 阻断（收起）246 节点最低 4.93；1440 阻断（抽屉展开）284 节点最低 4.93；1440 完成+弹窗 274 节点最低 5.20；320 空态 125 节点最低 5.26；320 阻断 266 节点最低 4.93；全部 0 违规。
- 已知缺口（如实记录）：弹窗关闭后焦点回到 `BODY` 而非触发按钮（规格要求工程补全）；工程实现 PR 视觉走查待做；真人测试 0。
- 仓库检查与隐私扫描结果见本轮 T-07A PR。

### 4.3 T-02R 方向稿历史验证记录（记录保留，针对品牌/抽屉更新前的 C1/C2 方向稿）

验证环境：Node v22.23.4；Google Chrome 157.0.8103.38（真实 headless，经 CDP 驱动；临时脚本未入库）。两稿以 `file://` 直接加载；JS 语法、0 外部依赖、52/52 项交互/响应式、1440/1366/320 布局与完整流程、对比度（C1 最低 4.93–5.26；C2 初始 140 节点最低 5.26 / 阻断 284 节点 4.93 / 导出 313 节点 5.20，0 违规）、0 外部请求、0 console error 均通过（当时为方向对比稿，C2 工作台默认展开；本轮 T-07A 已改为默认收起并重新验证，见 4.1）。
- 截图本地留存、未提交：`private/shots-t02r/`（C1/C2 各 12 张，历史记录；按证据口径只放 `private/`）。
- 未做：真人 5 秒/60 秒测试（0 人）；读屏器人工验证；真实数据与运行时接入；真实文件导出/回放；真实证据卡冻结。

## 5. 弃用与参考记录（保留不删改）

| 方向 | 文件 | 状态 |
|---|---|---|
| A · 纸面档案（Dossier Editorial） | [direction-a-archive.html](direction-a-archive.html) | **已弃用**（D012 起）；文件保留作历史记录 |
| B · 任务指挥舱（Mission Console） | [direction-b-console.html](direction-b-console.html) | **已弃用**（D012 起）；文件保留作历史记录 |
| C1 · 三栏工作台 | [direction-c-workspace.html](direction-c-workspace.html) | **仅作参考**（D013）；不基于它写生产 UI，文件保留 |
| 标识方案 B · Book Node | [brand/logo-mark-b.svg](brand/logo-mark-b.svg) | **归档停用**（D015）；只加标注不删除，不用于生产 |

## 6. 证据与边界（写进稿子里的标注）

- 所有证据卡标“演示语料 · 非真实文献”，所有统计数值标“演示占位数值”（n=395、r=0.80 / −0.32 / 0.24 均为占位）；未引用或伪造任何真实论文、作者、DOI 或数据集统计结果；UCI 数据来源清单与校验由工程侧维护，本设计稿未接入真实数据。
- 不支持/未接入真实导出、回放、模型调用：导出按钮在当前 C2 基准稿只弹占位提示；运行轨迹为演示动画生成的占位事件，不是真实运行时日志。**生产实现必须按 `c2-spec.md` §11 移除占位并接入真实运行时/导出/回放（P0-4）**。
- 人工忽略明确显示为“人工覆盖 overridden（不算系统通过）”，与 accepted / rewritten 区分；空理由/空改写禁用确认，与 `docs/contracts.md` 人工决定留痕口径对齐。
- 页内保留“演示占位”与“真人测试 0”标识，不把稿内内容表述为真实用户反馈或真实运行结果；验证数字全部来自实际命令输出（临时脚本未入库）。

## 7. 未解决风险与下一步

1. **真人测试仍为 0**：C2 由负责人拍板选定，但 5 秒/60 秒真人测试尚未执行；不得把设计自检当成用户验证。
2. **决策记录缺号**：`docs/03-decisions.md` 当前只到 D012；D013–D015 需团队助理/产品与用户研究追加。
3. **工程实现与视觉走查待做**：`src/ui/` 尚未实现、无工程实现 PR；设计规格与 C2 基准稿已就绪，待工程按 `c2-spec.md` §12.1 还原后由设计做视觉走查并补 §12.2 记录。
4. **C2 基准稿中的非 P0 元素**：追问/最近任务/单步/重置演示/硬编码演示数据仍在基准稿中；工程必须按 `c2-spec.md` §11 删除或降级，不得直接照搬，避免引入辅助功能。
5. **导出/回放与契约对齐**：生产文件名按 PRD/contracts 使用 `research-dossier.md` + `run-bundle.json` + `trace.jsonl`，并补 P0-4 回放入口（C2 稿写作 `research-archive.*` 且无回放入口）。
6. **无障碍未尽项**：弹窗焦点返回、focus trap、读屏器人工走查、真人无障碍验收未做；自动对比度通过不等于合规。
7. **跨系统字形差异**：仅在本机 Linux Chrome 157 验证；macOS / Windows / 移动真机未人工检查。
8. **T-13 规格待实现与选择**：T-13 字阶/间距/去嵌套边框/阻断红色预算/图标/空态锚点尚未在 `src/ui/` 实现，Chrome/红队验收待做；空态 Composer 居中仅为对比稿 [t-13-composer-centered.html](t-13-composer-centered.html)，待负责人选择（T13-D1/D2）；`direction-d-chat-first.html` 未同步 T-13。
