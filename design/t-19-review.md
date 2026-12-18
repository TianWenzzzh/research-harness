# T-19 设计走查 · 应用内研究档案预览（PR #57）与快速画像增强（PR #58）

> 任务：T-19 设计走查（产品设计；只写 `design/`，不改代码、不改 `tests/`/`docs/`、不合并）  
> 日期：2026-12-18（第一轮 `8dbdee2`；第二轮复验 `26904e4`）  
> 审查对象（第一轮）：**PR #58 `feat/t-19b-quick-profile` @ `8dbdee2143816bf54951e104758052983ac4e879`**（stacked 在 PR #57 上）；对照 **PR #57 `feat/t-19a-dossier-preview` @ `186055e081be9066f46915440602f7383a08a7b0`**；基线 `main` `bc32a078b7f8721906ce6dcd7dd83903ee0ca5b0`  
> 审查对象（第二轮复验）：**PR #58 @ `26904e4`**（修复提交 `fix(ui): address T-19 design review B-01/M-01..M-06 and minors`，父 `8dbdee2`）；release `release/study-agent.html` **659,624 B**，SHA-256 `249a30cc4efa63a48e850bfa4ad5e47d4784c1d021421721b7164f9bca862102`（与任务卡一致）  
> 产物指纹（第一轮）：B release `release/study-agent.html` 652,579 B，SHA-256 `b0a7ae4448c36d308c4d3e312cf9f6b71bcf05ffb613b94edfff694bb0b3f2d5`（PR #57 @ `186055e` 为 632,187 B，SHA-256 `59a7b4d55d0826e52ec893a3871d1743734377fc9c3256c7db5422550048397c`）  
> 评审依据：[c2-spec.md](c2-spec.md) v1.4（§6.2 术语降噪、§14 T-13 字阶/间距/去嵌套边框/红色预算/图标、§15 T-15 证据前台化）、[tokens.json](tokens.json) 1.4.0、[t-13-review.md](t-13-review.md) 走查口径  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP，`file://` 加载 target 的 `release/study-agent.html`）；视口 **1440×900 / 1366×768 / 640×800 / 320×640**；另测工作台默认宽与最窄 300px（键盘 `Home` 到最小值）  
> 口径：**本轮只做设计走查，未改 `src/`/`tests/`/`docs/`，未新增 Agent/Flow、未接云/模型、未发帖/部署/提交**；**G1 Gate 尚未签核**；**结构化 5 秒 / 60 秒 / T0–T1 仍为 0 / 0**，未做真人测试、未虚构用户反馈；截图与测量仅存本地临时目录 `/tmp/t19-review/`（第一轮）与 `/tmp/t19-review2/`（第二轮），未入库、不随 PR 提交；自动走查不等于无障碍合规或用户可用。

## 0. 第一轮结论（`8dbdee2`，保留记录）

**第一轮结论：不通过，需工程修复后复验（blocker 1 / major 6 / minor 4；无已关闭项）。**

核心问题不是功能逻辑，而是**核心内容在真实视口下不可读 / 信息失真 / 违反既有视觉规则**：

1. **B-01（blocker）**：图表 SVG 以 760px 画布被 `max-width:100%` 等比压缩；模态内 12px 文字实际渲染约 **7.1–7.2px**（1440/1366/640）、320 约 **2.05px**；工作台默认宽约 **2.61px**、最窄 300px **1.85px**。同时滚动容器永远不溢出，`tabindex/“可滚动查看”` 形同虚设。T-19A 与 T-19B 的图表均受影响。
2. **M-01（major）**：证据来源表 7 列挤在 640px 最小宽里，哈希列仅 **59.1px**、类别列 **35.3px**，64 位哈希与中文逐字竖排，单行高 **221.5px**、表高约 1,130–1,320px；1440 弹窗也只多 82px 可滚，仍极难读。
3. **M-02（major）**：工作台档案详情出现 **3 层 1px 边框卡片嵌套**（`.artifact-detail` → `.dossier-preview` → `.dossier-chart`/`.dp-item`），违反 T-13「卡片最多两层、第 2 层内条目只用间距或背景分层」。
4. **M-03（major）**：主可见文案直接暴露内部字段名与英文枚举（`charts / verificationSummary / evidenceSources`、`real_public`、`accept_fix`、`analysis: pass`、`status consistent`、`L3/L4：not_done` 等），与 T-12B 术语降噪规则冲突。
5. **M-04（major）**：快速画像数值列超过 8 列时，均值图静默只画前 8 列且**不披露截断**（状态写「数值列 14 个」，图只出现 c1–c8），科学语境下有误导风险。
6. **M-05（major）**：图表 SVG 文本不换行不截断；用户 CSV 的较长字段名会**左侧被裁掉**（标签 left ≈ -157.9px）、描述/页脚**右侧被裁掉**（right ≈ 926.7px > SVG 宽），多列描述同样溢出。
7. **M-06（major）**：快速画像提交后结果区/导出按钮/状态在 320 首屏外（状态 top 713 > 弹窗底 601），`app.js:3034` 的 `modal.scrollTop = modal.scrollHeight` 作用于不可滚动的 `#newModal` 遮罩而成为空操作；重渲染后焦点落到 `BODY`，键盘焦点丢失。T-19B 把结果拉长到 1,598–3,766px 后问题被放大（该赋值在基线已存在，本轮因长结果成为主要路径问题）。

其余通过项与观察见 §2–§4；**第一轮不具备视觉通过/进入 G1 签核的条件**，建议优先关闭 B-01、M-01～M-06 后复验。

### 0.1 第二轮复验结论（`26904e4`）

**第二轮结论：通过（blocker 0 / major 0；第一轮 11 项中 8 项完全关闭、3 项部分关闭并降级为 minor 遗留；剩余 minor 4 项，均不阻塞）。**

- **B-01、M-01、M-02、M-04、M-05、M-06、m-02 已关闭**；**M-03 主项已关闭**（主可见摘要/导语/报告已中文化、技术枚举折叠；残留措辞降为 R-04 minor）。
- **部分关闭并遗留 minor**：m-01（Toast 在 320 打开导出弹窗与快速画像导出时仍与弹窗重叠 → R-01）、m-03（空态与语义层级已修，但工作台预览标题 14px 仍大于父标题 13px → R-02）、m-04（图表停靠已有效，但来源表容器变为不可滚动却保留可聚焦区域与「可滚动查看」→ R-03）。
- **无新回归**：1440/1366/640/320 与工作台最窄 300px 文档/弹窗/面板横向溢出均为 0；对比度 0 违规（弹窗 76 节点最低 5.40:1、工作台 72 节点最低 5.40:1、快速画像 59 节点最低 5.20:1）；新焦点元素均可见 2px 主色焦点环；0 外链/0 图片/0 存储/0 console 或页面异常；全量单测 209/209、`check.mjs` 129 文件通过、`privacy_scan` 0 findings；release 指纹与任务卡一致。
- **口径**：通过仅指视觉/交互走查通过，可用于后续红队复验/合并流程；**G1 Gate 尚未签核**，**5 秒 / 60 秒 / T0–T1 仍为 0 / 0**，不代表用户可用或无障碍合规。详细记录见 §7。

**第一轮条目关闭状态总表**

| 编号 | 原级别 | 第二轮状态 | 复验要点（Chrome 157 / CDP @ `26904e4`） | 遗留 |
|---|---|---|---|---|
| **B-01** | blocker | **已关闭** | 图表 `scale=1`，实际文字 12/16px（最小 12px）；弹窗容器 `scrollWidth 760 > clientW 480/476/156`，工作台默认 `760/191`、最窄 300px `760/143`，`scrollLeft` 实测可滚动；长字段无裁剪；四视口与 300px 工作台 0 横向溢出。 | 320/300px 横向滚动距离长（观察 O-01） |
| **M-01** | major | **已关闭** | 来源表改块级卡片：`display:block`，每行 7 个 `data-label` 字段（证据/类别/引文/原文定位/哈希/来源·许可/局限）由 `td::before` 显示；1440 每格宽 560px、320 宽 236px，单元格横向溢出 0；首行高 253px（1440）/577px（320）；无横向滚动；Chrome AX 树保留 table/row/cell/columnheader（2/12/50/10）。 | 容器死 Tab 停靠见 R-03 |
| **M-02** | major | **已关闭** | 工作台链：`figure.dossier-chart`(1px) → `.dossier-preview`(0px/transparent) → `.artifact-detail`(1px) = **2 层边框**；导出弹窗 chart(1px) → preview(0) → modal(1px)；快速画像 `.local-result`(1px) → `.dossier-chart`(1px) = 2 层。 | — |
| **M-03** | major | **已关闭（主项）** | 验证摘要全部中文（真实公开/演示语料/采纳修改/运行日志：通过/未做/回放一致），导语无内部字段名，报告状态改「画像正常」；内部字段与原始枚举收进默认折叠的 `details.tech-details`（弹窗 4 个、快速画像 3 个，`open=0`；展开可读）。 | 标题「确定性内联 SVG」与运行真值英文枚举残留 → R-04 |
| **M-04** | major | **已关闭** | 14 个数值列 CSV：描述统计表 14 行、均值图 14 根柱（aria 字段含 c1–c14、SVG 高 536px、裁剪 0），报告统计表含 c14 行；不再静默截断为 8 列。 | — |
| **M-05** | major | **已关闭** | 长字段名标签截断为 `a_very_long_questionnai…` / `b_another_extremely_lon…`，SVG 内文本裁剪 0；描述/页脚自动折行（SVG 高 352/336）；完整字段名保留在 `<desc>`、figure `aria-label` 与 `<g><title>`，可访问。 | — |
| **M-06** | major | **已关闭** | 提交后内部 `.modal` `scrollTop` 313/313/309/325；结果标题 top 66.5/58.5/60.5/50.4 在弹窗内并获得焦点（`#localResultTitle`，2px 主色焦点环）；正常数据 320 状态框 top 408.2 在弹窗底 624 内可见；导出按钮滚动后可点（smoke 已验）。 | 长字段/14 列时状态仍较深（观察 O-03） |
| **m-01** | minor | **部分关闭** | 导出弹窗：1440/1366/640 Toast top 4–38 在 modal top 40 之上不重叠；320 短 Toast（下载轨迹）通过。**仍重叠**：320 打开导出弹窗的 2 行 Toast top 4 bottom 56 > modal top 40（重叠 16px）；快速画像导出 Toast 四视口（top 56/48/54/84）仍覆盖弹窗顶部。 | **R-01** |
| **m-02** | minor | **已关闭** | 已移除 `figcaption/.dp-meta/.dp-desc`；标题/描述/来源在可见区仅 SVG 内一份（`<title>/<desc>` 供辅助技术），无 HTML 双重重复。 | — |
| **m-03** | minor | **部分关闭** | 空态文案改为「本次运行未生成图表。」（无 `charts`）；工作台标题语义为 H3 研究档案 → H4 研究档案预览 → H5 分区。**仍存在**：H3 13px < H4 预览标题 14px，视觉字号倒置。 | **R-02** |
| **m-04** | minor | **部分关闭** | 无效图表被过滤不渲染、不可聚焦；图表滚动区现真实可滚动，Tab 停靠有效。**仍存在**：`.dossier-table-wrap` 重排后 `scrollWidth == clientWidth`（不可滚动）但保留 `tabindex="0" role="region" aria-label="证据来源表（可滚动查看）"`，形成无效 Tab 停靠与误导名称。 | **R-03** |

**第二轮剩余问题（均为 minor，非阻塞）**

| 编号 | 级别 | 位置（`26904e4`） | 观察 | 建议 |
|---|---|---|---|---|
| **R-01** | minor | `src/ui/styles.css:701-705`；`src/ui/app.js:2738`；快速画像弹窗 `#newModal` 无对应 Toast 偏移规则 | 320 打开导出弹窗时 2 行 Toast（top 4–56）仍压住 modal 顶部 16px（modal top 40）；快速画像导出报告 Toast 在四视口仍与弹窗顶部重叠（1440 top 56–90 vs modal 54；320 top 84–136 vs modal 38.4）。 | 为 `#newModal` 增加同类 Toast 偏移/顶部留白；320 为 2 行 Toast 预留高度（如 `padding-top` 加高或 Toast 单行限宽）。 |
| **R-02** | minor | `src/ui/styles.css:596`、`717`；`src/ui/app.js:1653,3009` | 语义层级已修，但工作台 `.artifact-detail h3` 13px 仍小于预览 `.dp-head h4` 14px（子标题视觉更大）。 | 工作台内预览标题降为 13px 或改为与父标题同级字阶。 |
| **R-03** | minor | `src/ui/dossier-preview.js:197`；`src/ui/styles.css:736` | 来源表卡片重排后容器不再横向滚动（四视口 `scrollWidth == clientWidth`），但仍有 `tabindex="0"`、`role="region"` 与「证据来源表（可滚动查看）」名称，Tab 会停在不可操作区域。 | 移除该容器 `tabindex/role` 与「可滚动查看」文案（表格本身保留 `<table>` 语义），或改为可聚焦的语义标题。 |
| **R-04** | minor | `src/ui/dossier-preview.js:123`；`src/ui/quick-profile.js:480`；运行真值 `src/harness/dossier-content.js` 图表页脚/证据局限（T-18B） | 两个图表分区标题仍写「确定性内联 SVG」；运行真值图表 SVG 页脚可见 `pairwise_complete`，证据局限可见 `weak/needs_evidence`（来自 T-18B 内容，非 T-19 新代码）；既有字段表类型仍为 `numeric/categorical`（T-15C 既有）。 | 下次文案整理时把标题改为「数据图表 / 画像图表」；运行真值枚举如要中文化需在真值生成层另开任务卡（同时评估导出一致性）。 |

**第二轮观察（非阻塞）**

- **O-01 窄屏/窄工作台横向滚动幅度**：320 弹窗图表可视 156/760px（约 20%），300px 工作台可视 143/760px（约 19%），用户需横滚约 600px 查看完整图；当前满足 B-01（12px 可读、真实滚动），建议后续加「可横向滚动」视觉提示，或为窄屏提供更紧凑的重排/放大查看入口。
- **O-02 导出弹窗正文更长**：图表恢复自然尺寸 + 来源表卡片化后，弹窗正文滚动高 1440 为 3,452px、320 为 5,957px（底部下载按钮仍固定可见）；可考虑分区折叠。
- **O-03 长字段/多列在 320 的纵向深度**：提交后焦点与标题已可见，但既有字段概览表（T-15C，5 列/15 行）在 320 很长，使长字段样本的状态框 top 1330、14 列样本状态框 top 1242（初始聚焦标题时在视口外）；属既有字段表布局问题，建议移动端将字段表改为少列或折叠。

## 1. 第一轮发现清单（`8dbdee2`，保留）

| 编号 | 级别 | 位置（B 分支文件:行号） | 期望（依据） | 实际与证据 | 建议 |
|---|---|---|---|---|---|
| **B-01** | **blocker** | `src/ui/styles.css:727-728`；`src/ui/dossier-preview.js:55-62`；`src/ui/quick-profile.js:79,143,349-365` | 图表内信息性文字在真实视口下应可读（T-13：信息文本 ≥12px；不足时应保持原尺寸可横向滚动或重排，而不是无限缩小）；既然标了 `tabindex="0" role="region" aria-label="…（可滚动查看）"`，就必须真的可滚动。 | `.dossier-chart-scroll svg{max-width:100%;height:auto}` 把 760 宽 viewBox 等比压缩：导出弹窗 1440/1366 图宽 454px（scale 0.597）→ 12px 文字实际 **7.17px**；640 图宽 450 → **7.11px**；320 图宽 130 → **2.05px**；工作台默认 1440 图宽 165 → **2.61px**；工作台拖到 300 图宽 117 → **1.85px**；工作台 320 图宽 111.4 → **1.76px**。四视口 `scrollWidth == clientWidth`（454/454、450/450、130/130、165/165、117/117），横向滚动根本不触发，图表成为不可读缩略图。T-19A 与 T-19B 图表同源同问题。 | 二选一：① 保持 SVG 自然宽度（如 `.dossier-chart-scroll svg{max-width:none;width:760px}`）并让容器真正横向滚动，同时保留视觉提示；② 为不同容器重排响应式 SVG（按最小 12px 字号重新计算坐标/换行）。不要靠无限缩放。补充断言「有效文字像素 ≥12px」或「容器可滚动且 SVG 不缩小」。 |
| **M-01** | **major** | `src/ui/styles.css:736-739`；`src/ui/dossier-preview.js:140-150` | 证据来源表可扫读：列宽应按内容合理分配，长哈希/许可不应把关键列挤成竖排；窄屏应可横向滚动到接近可读的宽度。 | 导出弹窗 1440：`.dossier-sources-table` 宽 640px（`min-width:640px`），wrapper 可视宽 558px，只能多滚 82px；列宽实测 **证据 54.1 / 类别 35.3 / 引文 103.7 / 原文定位 58.2 / 哈希 59.1 / 来源·许可 181.5 / 局限 148.1px**；首行高 **221.5px**，5 行表高约 1,130px（工作台表高 **1,320.2px**，wrapper 可视宽仅 269px）。`overflow-wrap:anywhere` 让 64 字符哈希在 59px 列里 1–3 字符一行、类别「演示语料（demo_corpus）」在 35px 列里逐字换行；320 弹窗 wrapper 仅 234px。 | 加大表格 `min-width`（如 ≥960–1080px）或给各列设置合理 min-width；按 T-15B 证据前台化规则，哈希在表内用短哈希（完整哈希放技术详情/`title`），许可/来源收窄；窄屏可考虑按证据卡纵向堆叠或保留列优先级 + 明显「可横向滚动」视觉提示。 |
| **M-02** | **major** | `src/ui/styles.css:595,715,722,731,741-746`；`src/ui/dossier-preview.js:162` | T-13 §14.3 / c2-spec:313：卡片最多两层，第 2 层内条目只用间距或背景分层、不再加边框。 | 工作台链实测：`figure.dossier-chart`（border 1px, bg surface-2）→ `section.dossier-preview`（border 1px, bg surface）→ `div.artifact-detail`（border 1px, bg surface）→ `wb-panel`（0）。即 **3 层带边框卡片**，视觉上「框套框」；`.dp-item` 同属第 3 层边框。另：快速画像 `.local-result`（1px 边框 + surface-2）内再放 `.qp-status`、5 个 `.dp-item`、2 个 `.dossier-chart` 共 8 个带边框盒子，虽为两层，但「用块不用框」密度偏高。 | 工作台内去掉其中一层边框：例如预览容器改为无边框（仅靠 `.artifact-detail` 与分区标题/间距），或 `.dossier-chart`/`.dp-item` 改背景分层无边框；快速画像内层卡片改 `background` 分层或只留分隔线。 |
| **M-03** | **major** | `src/ui/dossier-preview.js:16-24,85-106,114-115,164`；`src/ui/quick-profile.js:355-356,390,197,201` | c2-spec §6.2 / §14 T-12B：主可见文案白话中文；技术 ID/枚举进灰色技术 chip 或「技术详情」折叠；Toast/主文案不含英文枚举。 | 验证摘要直接显示机器枚举：`demo_corpus 2 · model_generated 0 · real_public 3 · synthetic 0 · user_provided 0`；`contradicted 0 · needs_evidence 1 · not_checked 0 · supported 9 · unsupported 0 · weak 2`；`open 2 · resolved 3 · overridden 0`；`accept_fix 3 · edit 0 · override 0 · request_more 0`；校验状态 `analysis: pass · claims: pass · provenance: pass · session: pass`；回放 `status consistent · mode same_environment`；脚注 `L3/L4：not_done`。预览导语 `直接读取本次运行导出的 charts / verificationSummary / evidenceSources` 暴露内部字段名；分区标题「确定性内联 SVG」；快速画像图表 meta `数据类别 user_provided`、导出报告 `画像状态：ok`。 | 主视图用中文标签（如「真实公开 3 · 演示语料 2…」「支持 9 · 弱 2…」「已接受修改 3」）；英文键/状态值折叠进「技术详情」或灰 chip；导语改白话（如「与导出文件内容一致」）；报告状态行去掉 `ok` 枚举。 |
| **M-04** | **major** | `src/ui/quick-profile.js:291,328,55-70,100-106` | 图表只展示部分字段时必须显式披露截断（与覆盖图「展示缺失最多的前 12 个」一致）；状态与图表口径一致，不静默省略。 | `stats = rawColumns.filter(numeric).slice(0, 8)` 限制均值图最多 8 列；用 14 个数值列 + 1 分类列 CSV（`c1…c14,grp`）实测：状态写「已从 3 行 × 15 列计算画像：**数值列 14 个**」，均值图 caption/描述/页脚只列 `c1、c2、…、c8`（8 根柱），**无任何「展示前 8 个」提示**；覆盖图则有「共 15 个字段，展示缺失最多的前 12 个」。 | 均值图标题/描述/页脚增加「共 N 个数值列，展示前 8 个」；或让图例/表格可展开其余列；测试断言截断提示存在。 |
| **M-05** | **major** | `src/ui/quick-profile.js:79,82-83,96-98,100-106,143,147,154,156,158-164` | 图表文字应在 SVG 画布内完整可见：字段名过长应截断加省略号/换行，描述与页脚应按宽度折行或缩略；不得被 SVG 视口裁切。 | 固定 760 宽画布 + 单行 `<text>`、无 `textLength`/换行/截断。长字段 CSV（如 `a_very_long_questionnaire_field_name_about_study_hours_per_week`）实测：Y 轴标签 `left=-157.9px`（左侧被裁，文字不可见）；描述行 `right=926.7px`（超出 454px 渲染宽，右侧被裁）；覆盖图同样 `left=-145.9px`、`right=898.1px`。15 列短字段 `c1…c14` 的覆盖图描述也 `right=598.7px` 被裁。图外 `dp-meta`/`dp-desc` 有换行但图内不完整。 | SVG 内字段标签按 `left` 预留宽度截断（`…`）或缩短；描述/页脚拆多行并按画布宽度折行；宽字段多时考虑旋转/换行或用 HTML 列表承载完整字段；测试用长字段断言无裁剪。 |
| **M-06** | **major** | `src/ui/app.js:2979-3009,3030-3034`（`3034` 为既有行，T-19B 放大影响）；`src/ui/quick-profile.js:381-395` | 提交后新结果（状态/摘要/图表）应立即可见或被滚入视口；导出画像报告入口不应埋在千像素之下；重渲染后焦点应有合理落点，不丢到 `BODY`。 | 真实操作（聚焦 `#newSubmit` 后触发）：1440 结果底 1593px、弹窗可视高 790px，导出按钮 top **1442**（不可见）；320 弹窗 bottom 601.6，状态 top **713**（不可见），导出按钮 top **1846**，结果总高 2,126px；长字段 3,766px。提交后 `.modal` `scrollTop=0`，`#newModal`（backdrop，不可滚动）`scrollTop=0`，说明 `modal.scrollTop = modal.scrollHeight` 打在错误元素上；重渲染后 `document.activeElement` 变为 `BODY`，键盘焦点丢失。 | 将自动滚动应用到 `.modal`（或把结果移到表单上方/提交后折叠表单）；提交成功后把焦点移到结果标题或 `role="status"` 画像状态；导出按钮可放到摘要区顶部或粘性操作条；320 建议摘要 2 列并压缩字段表。 |
| **m-01** | minor | `src/ui/app.js:2730-2738,3195-3197`；`src/ui/styles.css:747-752,858,895,1005` | 新 Toast 不应遮挡弹窗标题/内容（参考 T-13 既有 m-02 的同样问题）。 | 点击导出画像报告后 Toast「已导出画像报告（浏览器内生成）」：1440 top 56–90 vs 弹窗 top 54；1366 top 48–82 vs 46.1；640 top 54–88 vs 48；320 top 84–136 vs 38.4；四视口 `overlapsModal=true` 且均覆盖弹窗顶部区域（320 表达式还覆盖标题区域）。属既有 Toast 体系问题，T-19B 新增触发点。 | 使 Toast 避开居中弹窗顶部（如下移到弹窗内顶部下方，或使用弹窗内联成功提示/按钮状态反馈）。 |
| **m-02** | minor | `src/ui/quick-profile.js:79-106,143-164,357-365`；`src/ui/dossier-preview.js:55-66`；`src/harness/dossier-content.js:129-130,222-223`（既有运行时 SVG） | 同一图表内标题/描述/来源不应在 HTML 说明与 SVG 内重复出现；信息层级任一来源即可。 | 每张图可见两次标题（figcaption `strong` + SVG y=26）、两次描述（SVG y=46 + `p.dp-desc`）、多份来源/字段/许可（figcaption `.dp-meta` + SVG 页脚两行 + `dp-desc`）。快速画像 1440 每图额外约 90–110px 说明高度；导出弹窗同样重复。 | 分工：SVG 只保留图形必要标注（轴、柱标签、页脚来源），HTML caption/meta 承担标题与字段元信息；或 SVG 只作图形、HTML 负责全部文字；`<title>/<desc>` 保留给辅助技术（可 `aria-hidden` 视觉文本或避免重复）。 |
| **m-03** | minor | `src/ui/dossier-preview.js:71,164`；`src/ui/styles.css:596,717` | 空态文案用用户语言，不暴露内部字段名；层级字号应父大于子或在同一层级。 | 空态 `本次运行未生成图表（charts 为空）。` 出现内部字段名 `charts`（空态在真实内置运行不可达，但渲染器会输出）；工作台 `.artifact-detail h3` 13px 下方的预览 `.dp-head h3` 14px，子标题比父标题更大，且连续两个 `<h3>`（语义无跳级但视觉层级倒置）。 | 空态改「本次运行未生成数据图表。」；工作台内预览标题降为 13px 或改用 `.dp-head` 非标题样式。 |
| **m-04** | minor | `src/ui/dossier-preview.js:61`；`src/ui/styles.css:727-728` | 只有真正可滚动的区域才设 `tabindex="0"` 与「可滚动查看」；避免无效 Tab 停靠点。 | 导出弹窗 Tab 顺序实测：关闭按钮 → 图表滚动区 1 → 图表滚动区 2 → 证据表 → 预览开关；前两个 `role="region"` 因 `scrollWidth == clientWidth` 完全不可滚动，但仍有焦点停靠与「（内联 SVG，可滚动查看）」名称。工作台同理。 | 随 B-01 修复一并解决（若保留滚动则有效）；若最终改为响应式不滚动，移除这两个 `tabindex`/`role`/「可滚动查看」文案。 |

## 2. 逐项核对总表

| # | 核对项 | 结果 | 关键实测（Chrome 157 / CDP @ `8dbdee2`） |
|---|---|---|---|
| 1 | 字阶 11/12/13/14/16/18/27；间距 0/4/8/12/16/24/32；卡片最多 2 层；无紫色渐变/外链/外部字体图片 | **部分不通过（B-01、M-02）** | 新 CSS 字阶只用 12/13/14；间距只用 4/8/12/16（含 `padding:12px 12px`、`margin:8px 0 12px`、`gap:8px`、`margin-top:12px`），无魔数；SVG 内 `font-size` 12/16 但被压缩到 7.17/2.05px（B-01）；工作台 3 层边框卡片（M-02）；无紫色渐变、无 `@font-face`/`@import`、无 `<a href>`/外链、无 `<img>`/外部请求（`links=0/hrefs=0`）；图标沿用既有内联 SVG。 |
| 2 | 1440/1366/640/320 布局与溢出 | **通过（溢出）/ 不通过（可读性）** | 四视口 `doc/body` 横向溢出均为 **0**；弹窗无横向溢出（`overflowX=0`）；工作台面板 `scrollW == clientW`（1440: 347/347，320: 293/293）；工作台拖到最窄 300px 仍 0 文档溢出。但图表缩放/表格挤压/长字段裁剪见 B-01、M-01、M-05。 |
| 3 | 对比度 | **通过** | 可见 DOM 文本逐节点合成背景扫描：导出弹窗 93 节点最低 **5.40:1**，工作台 87 节点最低 **5.40:1**，快速画像 69 节点最低 **5.20:1**，四视口违规均为 **0**。SVG 文本：`#475569` on `#ffffff` **7.58:1**、`#0f172a` on `#ffffff` **17.85:1**；图形色 `#0d9488` 3.74:1、`#2563eb` 5.17:1（非文本 ≥3:1）。自动扫描不等于无障碍合规。 |
| 4 | 键盘焦点可见性 | **通过（焦点可见）/ minor（无效停靠 m-04）** | 新焦点元素（图表滚动区、证据表滚动区、导出画像报告按钮、预览开关）聚焦时均为 `outline: solid 2px rgb(29,78,216); outline-offset: 2px`，框内可见；导出弹窗 Tab 可经预览区到达 `#btnTogglePreview`；关闭后焦点回到 `#btnQuickProfile`（`afterClose` 三视口一致）。无效图表停靠见 m-04。 |
| 5 | 信息层级 / 术语降噪 | **不通过（M-03、m-02、m-03）** | 主可见区域出现英文枚举/内部字段名（M-03）；图表标题/描述/来源重复（m-02）；工作台嵌套标题层级倒置（m-03）。其余层级（弹窗 h2 → 预览 h3 → 分区 h4；快速画像 h2 → 结果 h3 → 图表 h4）无跳级。 |
| 6 | 空 / 异常状态呈现 | **通过（含 m-03 文案观察）** | 空 CSV：`请先粘贴本地 CSV…`，`role=alert`，焦点回 `#newCsv`，旧结果清除；仅表头：`CSV 没有可解析的数据行或表头；请检查格式。`，旧结果清除；无数值列：状态说明「未检测到…不计算均值或相关」，只出覆盖图、不伪造均值图；单行：状态「有效样本不足（仅 1 行）…」，不伪造标准差；全缺失：状态「未检测到…缺失合计 4」，覆盖图显示 `0/2 · 缺失 2`。Dossier 渲染器空态有三段提示，文案 `charts 为空` 见 m-03。 |
| 7 | T-19A 工作台与导出弹窗（SVG 图表 / 验证摘要 / 证据来源表） | **不通过（B-01、M-01、M-02、M-03）** | 数据真值一致：与运行时 `bundle.charts/verificationSummary/evidenceSources` 一致（2 幅图、证据 5、主张 12、发现 5、回放一致、DDL 5 行）；导出弹窗与工作台显示同一份数据；无硬编码演示数字、无外链/脚本。呈现问题见 B-01/M-01/M-02/M-03。弹窗内含预览后 body 滚动高 1440: 3,104px（可视 714px）、320: 3,705px（可视 368px）；底部下载按钮固定可见（通过）。 |
| 8 | T-19B 快速画像（图表 / 摘要 / 可导出报告） | **不通过（B-01、M-03、M-04、M-05、M-06）** | 摘要 5 项（样本行数/字段数/数值列·分类列/缺失合计/完整行）与状态文案齐备；2 幅确定性内联 SVG（均值图 / 覆盖图）来自 CSV 实算；导出按钮触发浏览器内下载 `quick-profile-report.md`（含 `# 本地数据画像报告`、摘要/字段/统计/SVG/边界，无外链/存储/脚本，用户问题 HTML 已转义）；0 存储、0 外链、0 外部字体。图表缩放/裁剪/截断/重复与提交后可见性问题见上。 |
| 9 | 范围与红线 | **通过** | 本轮只新增 `design/t-19-review.md`；未改 `src/`/`tests/`/`docs/`，未新增 Agent/Flow，未接云/模型，未发帖/部署/提交；未把 G1 写成已签核；真人测试 0、结构化 5 秒/60 秒/T0–T1 记 0/0。 |

## 3. 关键度量明细

### 3.1 图表可读性（B-01）

| 场景 | 视口 | SVG 渲染宽 / viewBox | 缩放比 | 12px 文字实际像素 | 容器 scrollW / clientW |
|---|---|---|---|---|---|
| 导出弹窗 | 1440×900 | 454 / 760 | 0.597 | **7.17px** | 454 / 454 |
| 导出弹窗 | 1366×768 | 454 / 760 | 0.597 | **7.17px** | 454 / 454 |
| 导出弹窗 | 640×800 | 450 / 760 | 0.592 | **7.11px** | 450 / 450 |
| 导出弹窗 | 320×640 | 130 / 760 | 0.171 | **2.05px** | 130 / 130 |
| 工作台（默认 347px 面板） | 1440/1366 | 165 / 760 | 0.217 | **2.61px** | 165 / 165 |
| 工作台（拖到最窄 300px） | 1440/1366 | 117 / 760 | 0.154 | **1.85px** | 117 / 117 |
| 工作台 | 640/320 | 187 / 111.4 | 0.246 / 0.147 | **2.95 / 1.76px** | 187/187, 111/111 |
| 快速画像弹窗 | 1440/1366/640/320 | 454/454/450/130 | 同弹窗 | **7.17 / 7.17 / 7.11 / 2.05px** | 等于 clientW |

### 3.2 证据来源表（M-01）

| 指标 | 1440 弹窗 | 640 弹窗 | 320 弹窗 | 1440 工作台 |
|---|---|---|---|---|
| wrapper clientW / table scrollW | 558 / 640 | 554 / 640 | 234 / 640 | 269 / 640 |
| 表格实际宽 / 表高 | 640 / ~1,130px | 640 / ~1,130px | 640 / ~1,130px | 640 / **1,320.2px** |
| 首行高 | 221.5px | 221.5px | 221.5px | 221.5px |
| 列宽（证据/类别/引文/原文定位/哈希/来源许可/局限） | 54.1 / 35.3 / 103.7 / 58.2 / 59.1 / 181.5 / 148.1px | 同 | 同 | 同 |
| 可横向滚动距离 | 82px | 86px | 406px | 371px |

### 3.3 卡片嵌套链（M-02，工作台）

```text
figure.dossier-chart   border 1px  bg rgb(249,250,251)   ← 第 3 层
  section.dp-section    border 0    bg transparent
    section.dossier-preview border 1px bg rgb(255,255,255)  ← 第 2 层
      div.artifact-detail   border 1px bg rgb(255,255,255)  ← 第 1 层
        div.wb-panel        border 0   bg rgb(249,250,251)
```

### 3.4 空 / 异常状态矩阵（T-19B）

| 输入 | 状态框文案要点 | 图表 | 结果/焦点 | 溢出 |
|---|---|---|---|---|
| 正常 3 行 × 3 列 | 已从 3 行 × 3 列计算画像：数值列 2，分类列 1，缺失合计 0，完整行 3/3 | 均值图 + 覆盖图（2 幅） | 保留；导出按钮 1442px（1440）/1846px（320）屏外 | 0 |
| 无数值列（name,city） | 未检测到可计算数值的数值列…不计算均值或相关 | 仅覆盖图（1 幅），无均值图 | 保留 | 0 |
| 单行（x,y） | 有效样本不足（仅 1 行）…不伪造数值 | 均值图 + 覆盖图（n=1） | 保留；`stdev=null` | 0 |
| 全缺失 | 未检测到…缺失合计 4 | 仅覆盖图（0/2 · 缺失 2） | 保留 | 0 |
| 仅表头 | 错误 `CSV 没有可解析的数据行或表头；请检查格式。` role=alert | — | 旧结果清除，焦点 `#newCsv` | 0 |
| 空内容 | 错误 `请先粘贴本地 CSV（第一行表头，逗号或分号分隔）。` role=alert | — | 旧结果清除，焦点 `#newCsv` | 0 |
| 长字段名（5 列） | 正常画像 | 2 幅；SVG 标签左裁、描述右裁（M-05） | 保留 | 0 |
| 多列（14 数值 + 1 分类） | 数值列 14 个 | 均值图只画前 8 列无提示（M-04）；覆盖图列前 12 且披露 | 保留 | 0 |

### 3.5 快速画像提交后可见性（M-06）

| 视口 | `.modal` clientH / scrollH / scrollTop | 状态框 top（是否可见） | 导出按钮 top（是否可见） | 提交后活动元素 |
|---|---|---|---|---|
| 1440×900 | 790 / 1,598 / 0 | 680（可见） | 1,442（不可见） | `BODY`（重渲染移除焦点） |
| 1366×768 | 674 / 1,598 / 0 | 672（可见） | 1,434（不可见） | `BODY` |
| 640×800 | 702 / 1,587 / 0 | 670（可见） | 1,430（不可见） | `BODY` |
| 320×640 | 561 / 2,126 / 0 | 713（**不可见**，弹窗底 601.6） | 1,846（不可见） | `BODY` |

`#newModal`（`.modal-backdrop`）不可滚动，`app.js:3034` 写入 `modal.scrollTop = modal.scrollHeight` 后仍为 0。

## 4. 通过项与观察记录

**通过项**

- **数据真值**：T-19A 工作台与导出弹窗复用同一份运行真值（`charts / verificationSummary / evidenceSources`），无硬编码；T-19B 摘要/图表/报告随 CSV 实算变化，确定性一致（两次调用相同），空/异常状态明确。
- **安全与离线**：0 外部请求、0 外链 `<a href>`、0 `<img>`、0 `@font-face`/`@import`、0 `localStorage/sessionStorage/cookie` 写入；用户 CSV 字段名、问题与证据文本均做 HTML/XML 转义；单文件产物与源码重建哈希一致；`node scripts/check.mjs` 通过（128 文件，隐私问题 0），`privacy_scan` 0 findings。
- **对比度与焦点可见性**：见 §2 第 3/4 项（DOM 最低 5.20:1，违规 0；焦点环统一 2px `#1d4ed8` offset 2）。
- **响应式宽度**：1440/1366/640/320 均无文档/弹窗横向溢出；工作台最窄 300px 仍不撑破面板（仅表格内部滚动）；640 非桌面断点布局与 1440 一致可用。
- **错误状态与结果清理**：空输入、仅表头错误均用 `role=alert`、焦点回 `#newCsv`、清除旧结果，避免残留旧画像误导。
- **T-19A/T-19B 视觉语言一致**：两处图表共享同一套中性浅色 + 既有 T-18B 图表色板与系统无衬线字体，无紫色渐变/深色霓虹，新增 CSS 字号/间距全部落在 T-13 规则内（问题在渲染缩放与嵌套/文案，不在 token 值本身）。
- **可导出画像报告**：Markdown 结构完整（摘要、字段概览、描述统计、确定性内联 SVG、边界与限制），含样本量/字段/数据类别与「不构成证据链研究」声明，转义用户问题，无外链/存储/脚本。

**观察（非阻塞，供后续优化）**

- **O-01 导出弹窗内预览很长**：预览使弹窗正文滚动高 1440 达 3,104px（可视 714px）、320 达 3,705px（可视 368px）；下载按钮固定在弹窗底部仍随时可用，但 Markdown 原文预览开关被推到预览之后，需长滚动才能到达。可考虑分区折叠（图表/验证/来源默认折叠或“展开全部”）。
- **O-02 快速画像摘要网格**：桌面 3 列 5 项会在第 2 行留 1 个空位；320 单列 5 项占约 300px 高度，增大 M-06 的滚动距离。可改 2 列或合并为一行元信息。
- **O-03 工作台预览密度**：347px 面板内同时展示 2 图 + 6 张摘要卡 + 7 列表格，即便修复缩放，信息密度仍高；可默认折叠非首要区块，只保留“查看完整预览”或导出弹窗入口。
- **O-04 图表配色来源**：SVG 内硬编码 `#0f172a/#475569/#2563eb/#0d9488/#b45309` 与 `font-family="sans-serif"`，与 T-18B 既有运行时图表一致，未引入外部字体；后续若统一 token 可在生成器侧收敛。
- **O-05 T-19B 新增测试通过但未覆盖视觉**：`tests/unit/t19a-dossier-preview.test.js` / `t19b-quick-profile.test.js` 与 `release_smoke.mjs` 覆盖了结构/真值/转义/溢出/对比度，但未断言图表有效字号、表格列宽可读性或截断披露；建议工程修复时补相应断言（由红队独立复验）。
- **O-06 既有 `modal.scrollTop` 目标问题**：`app.js:3034` 在基线 `bc32a07` 已存在（旧行 3004），并非 T-19B 引入；但 T-19B 新增长结果后成为主路径问题，建议在本次修复一并处理，并注明来源以免误归因。

## 5. 本轮实际验证（设计侧）

环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`；审查对象为 `/tmp` 临时 worktree 中的 `8dbdee2`（PR #58）与 `186055e`（PR #57，对照）；截图与原始测量 JSON 保存在本地 `/tmp/t19-review/`（未入库）。

```text
$ cd /tmp/t19b && node --test tests/unit/t19a-dossier-preview.test.js tests/unit/t19b-quick-profile.test.js
1..11
# tests 11
# pass 11
# fail 0

$ cd /tmp/t19b && node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..203
# tests 203
# pass 203
# fail 0

$ cd /tmp/t19b && node scripts/check.mjs
{ "ok": true, "filesScanned": 128, "privacyFindings": 0, "problems": [] }

$ cd /tmp/t19b && node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 128, "findings": [] }

$ cd /tmp/t19b && sha256sum release/study-agent.html
b0a7ae4448c36d308c4d3e312cf9f6b71bcf05ffb613b94edfff694bb0b3f2d5  release/study-agent.html
```

Chrome/CDP 走查脚本、截图与测量 JSON 仅作本地证据（`/tmp/t19-review/measure.json` 等），未复制进仓库、未提交 PR；全量 203 测试通过仅说明现有结构/契约/安全断言未回归，不代表视觉走查通过或用户可用。

## 6. 边界与未验证事项

1. **结论范围**：本文件是 T-19 视觉/交互走查记录，不构成 G1 Gate 签核、无障碍合规或发布批准；**G1 Gate 尚未签核**；结构化 **5 秒 / 60 秒 / T0–T1 仍为 0 / 0**，真人测试为 0，未引用任何虚构用户反馈。
2. **Stacked 分支说明**：审查对象为 PR #58（包含 PR #57 提交）；`git diff 186055e..8dbdee2` 显示仅改动 `release/study-agent.html`、`scripts/release_smoke.mjs`、`src/ui/app.js`（移出 CSV 解析逻辑并接入优化渲染）、`src/ui/quick-profile.js`、`src/ui/styles.css`（+7 行）、`tests/unit/t19b-quick-profile.test.js`，未发现对 T-19A 预览渲染器的回退；T-19A 的发现同样适用于 PR #57 单独评审。
3. **未验证**：未做读屏器/键盘全流程人工无障碍测试；未在真实高 DPI/移动触屏/系统字体差异下复测；未对导出 Markdown 在外部渲染器的最终排版截图；未运行部署/发帖/提交类动作。
4. **口径提醒**：修复后需重新走查四视口并回归 §2 全部项；建议优先处理 B-01、M-01～M-06，m-01～m-04 可与工程任务卡合并处理，但不得弱化既有测试或契约断言。

## 7. 第二轮复验记录（`26904e4`，2026-12-18）

> 复验对象：PR #58 `feat/t-19b-quick-profile` @ `26904e4`，release **659,624 B**，SHA-256 `249a30cc4efa63a48e850bfa4ad5e47d4784c1d021421721b7164f9bca862102`。  
> 变更范围：`git diff 8dbdee2..26904e4` 共 8 个文件（`release/study-agent.html`、`scripts/release_smoke.mjs`、`src/ui/app.js`、`src/ui/dossier-preview.js`、`src/ui/quick-profile.js`、`src/ui/styles.css` +29 行、`tests/unit/t19-design-review.test.js` 新增 208 行、`tests/unit/t19a-dossier-preview.test.js` 2 行）；未改 PR #57 契约/导出哈希。  
> 口径：与第一轮相同；截图/测量保存在本地 `/tmp/t19-review2/`（未入库）；**G1 Gate 尚未签核，5 秒 / 60 秒 / T0–T1 仍为 0 / 0**。

### 7.1 逐项修复验证

**B-01（已关闭）**

| 场景 | 视口 | SVG 渲染宽 | 缩放 | 实际最小字号 | 容器 scrollW / clientW | 可滚 |
|---|---|---|---|---|---|---|
| 导出弹窗 | 1440×900 | 760 | 1.0 | **12px**（最大 16px） | 760 / 480 | 是（`scrollLeft` 生效） |
| 导出弹窗 | 1366×768 | 760 | 1.0 | **12px** | 760 / 480 | 是 |
| 导出弹窗 | 640×800 | 760 | 1.0 | **12px** | 760 / 476 | 是 |
| 导出弹窗 | 320×640 | 760 | 1.0 | **12px** | 760 / 156 | 是 |
| 工作台（默认 348px） | 1440/1366 | 760 | 1.0 | **12px** | 760 / 191 | 是 |
| 工作台（最窄 300px） | 1440/1366 | 760 | 1.0 | **12px** | 760 / 143 | 是 |
| 快速画像弹窗 | 1440/1366/640/320 | 760 | 1.0 | **12px** | 760 / 454·454·450·130 | 是 |

CSS 改为 `.dossier-chart-scroll svg{max-width:none;width:auto}`，容器 `overflow-x:auto`；四视口与 300px 工作台无文档/面板横向溢出。

**M-01（已关闭）**：来源表 `display:block` 卡片式重排，7 个 `td[data-label]` + `td::before` 显示标签，`thead` 视觉隐藏但保留语义。1440 弹窗：表宽 584、表高 1,480、首行高 253、每格宽 560、格高 26–44px、哈希 `scrollWidth-clientWidth=0`；640 表宽 580；320 表宽 260、首行高 577、格宽 236（哈希/引文换行但不再竖排挤压）。Chrome Accessibility 树仍有 table/row/cell/columnheader 角色（2/12/50/10），标签伪元素文字 `--muted #5d6675` on white = **5.80:1**。

**M-02（已关闭）**：`.dossier-preview` 改为 `border:0; background:transparent; padding:0`。工作台嵌套链 = `figure.dossier-chart`(1px) → `section.dossier-preview`(0px) → `div.artifact-detail`(1px) → `wb-panel`(0px) = **2 层边框**；导出弹窗 = chart(1px) → preview(0) → modal(1px)；快速画像 = `.local-result`(1px) → `.dossier-chart`(1px) = 2 层。

**M-03（主项关闭，遗留 R-04）**：DOM 可见文本（剔除 `.tech-details`）核对：原英文枚举 `real_public / demo_corpus / accept_fix / request_more / analysis: pass / session: pass / not_done / status consistent` 均不再出现，改为「真实公开 3 · 演示语料 2 · …」「采纳修改 3」「运行日志：通过 · 主张核验：通过 · 来源溯源：通过 · 分析复算：通过」「回放一致」「同环境 · 产物 11 · 事件 54」「L3/L4：未做」；导语不再出现字段名。弹窗内 4 个、快速画像内 3 个 `details.tech-details` 默认全部关闭（`open=0`），展开后显示原始枚举与 JSON，内容可读。导出报告状态行改「画像状态：画像正常 — …」，旧 `ok` 枚举不再出现。残留：两处分区标题仍含「确定性内联 SVG」；运行真值图表页脚仍可见 `pairwise_complete`、证据局限含 `weak/needs_evidence`（T-18B 内容）→ R-04。

**M-04（已关闭）**：`stats` 不再 `slice(0,8)`。14 数值列 + 1 分类列 CSV：状态「数值列 14 个」；描述统计表 14 行；均值图 14 根柱（SVG 高 536px，figure `aria-label` 字段含 c1–c14，裁剪 0）；覆盖图 12 行且仍披露「共 15 个字段，展示缺失最多的前 12 个」；`reportMarkdown` 的描述统计表含 c14 行。

**M-05（已关闭）**：新增长标签宽度估算/截断（`fitLabel`）与描述/页脚折行（`wrapByWidth`）。长英/中文字段实测：均值图标签 `a_very_long_questionnai…`、`b_another_extremely_lon…`，覆盖图同；SVG 文本裁剪数 **0**（先前 left -157.9px / right 926.7px 不再复现）；SVG 高 352 / 336（描述与页脚换行）；完整字段名保留在 `<desc>`、figure `aria-label` 与每个标签 `<g><title>`；四视口图表均无越界。

**M-06（已关闭）**：提交后滚动改为操作内部 `.modal` 并按结果标题定位，焦点移至 `#localResultTitle`（`tabindex="-1"`，CSS 显示 2px 主色焦点环）。实测四视口：`modal.scrollTop = 313 / 313 / 309 / 325`；标题 top `66.5 / 58.5 / 60.5 / 50.4` 在弹窗内；`activeElement.id = localResultTitle`，`outline: solid 2px rgb(29,78,216)`；正常 3 行样本在 320 状态框 top 408.2（弹窗底 624）可见；导出按钮可由 `scrollIntoView` 滚入并可见可点；关闭后焦点仍回 `#btnQuickProfile`。

**m-01 / m-03 / m-04（部分关闭，见 §0.1 R-01～R-03）**：m-02 已关闭（移除 `figcaption`、`.dp-meta`、`.dp-desc`；可见区标题/描述/来源只出现于 SVG 内，`<title>/<desc>` 仅作辅助技术语义）。m-01/m-03/m-04 复验数据见 §0.1 表与 §7.2。

### 7.2 无新回归核对

- **布局/溢出**：1440/1366/640/320 导出弹窗、工作台、快速画像弹窗 `doc/body/模态` 横向溢出均为 0；工作台 300px 面板宽 300、图表容器 143px 可横滚、面板无溢出；导出弹窗 1440 高 844（top 40）、320 高 584（top 40），底部下载按钮仍固定可见。
- **对比度**：可见文本节点（剔除折叠技术详情与视觉隐藏 `thead`）——导出弹窗 76 节点最低 **5.40:1**、工作台 72 节点最低 **5.40:1**、快速画像 59 节点最低 **5.20:1**，违规均为 **0**；SVG 文本 `#475569`/`#0f172a` on white 7.58/17.85:1；来源表标签 5.80:1；图形色 3.74/5.17:1（非文本 ≥3:1）。自动检查不等于无障碍合规。
- **键盘与焦点**：图表滚动区（现真实可滚）、图表/总技术详情 `<summary>`、预览开关、导出画像报告按钮、结果标题均可聚焦且显示 `outline: solid 2px rgb(29,78,216); offset 2px`；导出弹窗 Tab 顺序为 图表滚动区 1 → 图表技术详情 → 图表滚动区 2 → 图表技术详情 → 来源表容器 → 技术详情 → 预览开关（来源表容器为唯一无效停靠，见 R-03）。
- **空/异常状态**：空 CSV、仅表头错误仍为 `role=alert`、焦点回 `#newCsv`、清除旧结果；无数值列/单行/全缺失状态与图表同第一轮（无数值列仅覆盖图，单行无伪造标准差，全缺失显示 0/2）；长字段/14 列状态正常。
- **安全/离线**：弹窗与快速画像内 `a[href]=0`、`img=0`、`localStorage+sessionStorage=0`、`console/page error=0`；单文件产物指纹与任务卡一致。
- **Toast 位置（R-01）**：导出弹窗 1440/1366/640 打开时 Toast top 4、bottom 38 ≤ modal top 40（不重叠）；320 打开时 Toast 换 2 行 bottom 56 > modal top 40（重叠 16px）；快速画像导出 Toast 四视口 top 56/48/54/84，均与弹窗顶部重叠。

### 7.3 本轮实际验证输出

```text
$ sha256sum release/study-agent.html          # /tmp/t19b2（26904e4）
249a30cc4efa63a48e850bfa4ad5e47d4784c1d021421721b7164f9bca862102  release/study-agent.html
659624 bytes

$ node --test tests/unit/t19-design-review.test.js tests/unit/t19a-dossier-preview.test.js tests/unit/t19b-quick-profile.test.js
1..17
# pass 17
# fail 0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..209
# pass 209
# fail 0

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 129, "privacyFindings": 0, "problems": [] }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 129, "findings": [] }
```

Chrome/CDP 第二轮脚本与截图、`measure.json` 保存在本地 `/tmp/t19-review2/`，未复制/入库；未改业务代码、未合并 PR。

### 7.4 第二轮边界

1. **结论边界**：第二轮结论为「视觉/交互走查通过，剩 4 项 minor 非阻塞」，不构成 G1 Gate 签核、无障碍合规或发布批准；**G1 Gate 尚未签核；5 秒 / 60 秒 / T0–T1 仍为 0 / 0**，真人测试 0。
2. **未验证**：仅用 Chrome 157 Accessibility 树核对表语义，未做读屏器人工走查；未测试 Chrome 以外浏览器对 `display:block` 表格的辅助技术表现；未做真实触屏横向滚动手势测试；未对导出 Markdown 做外部渲染器截图。
3. **后续建议**：优先在下一轮修 R-01/R-03（Toast 遮挡与来源表死 Tab 停靠，改动小、影响明确），R-02/R-04 可与文案整理合并；O-01～O-03 作为体验优化另排，不阻塞当前流程。
