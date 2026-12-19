# T-22A 读屏器语义走查 · 自动化 AX 树与播报口径基线

> **T-22C 最终复验（PR #66 head `e26fe22`）见 §9**：7 项 P1（T-22A F-T22-01~07）与补修 P2（F-T22-13 移动抽屉 Tab roving）全部关闭 verified；`t22a` **48 项检查 33 通过 / 15 失败、0 开放 P0/P1、12 项 P2 开放、退出码 0**。§1–7 为 T-22A 首轮基线记录，§8 为 `f28cff0` 中间复验记录，保留作历史。
>
> 日期：2026-12-19  
> 性质：**内部自动化语义走查（非真人测试；非 NVDA/VoiceOver/JAWS 人工走查；非真实语音播报实测）**。本文不是「读屏器验收通过」，不是「无障碍合规」结论，也不是「用户可用」证明。  
> 基线：main **`c5ff137`**（T-21 已收口）；release `release/study-agent.html` **671,107 B / SHA-256 `835c1456a812849dbe3e45678af3d32435bccdb06af244c1b4d45165d5d1b53f`**（`node scripts/build.mjs --out /tmp/t22a-rebuild.html` 重建一致）。  
> 口径：**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；本任务非 Gate 签核；未修改产品代码、`scripts/`、`release/`、`design/`、现有测试与 T-21A 脚本。  
> 新增文件：`tests/redteam/t22a-screenreader-semantics-selftest.mjs`、`docs/qa/t22-screenreader-semantics.md`（仅此两项）。

## 1. 环境与复现

- 系统：Linux 容器（非交互）；Node **`v22.23.4`**；真实浏览器 **Google Chrome 157.0.8103.38**（`/opt/google/chrome/chrome`；`/usr/local/bin/google-chrome` 为 `trae-browser` 包装器，未使用）。
- 脚本支持 `CHROME_BIN` 覆盖浏览器路径；自动探测真实 Chrome/Chromium。
- 视口（CDP `Emulation.setDeviceMetricsOverride`，`mobile:false`，非物理设备）：**1440×900、1024×768、768×1024、320×720**。
- 状态（4 视口逐一走完）：初始空态 → 运行中 → 暂停 → 人工闸门（含 finding 展开/收起、忽略表单打开/取消）→ 可定稿 → 导出预览弹窗（打开/Esc 关闭）→ 工作台四标签（产物 / 证据与主张[子视图 主张/证据卡] / 审稿闸门 / 运行轨迹）→ 快速画像弹窗（空提交错误 + 真实 UCI CSV 结果）。
- 方法：真实 Chrome/CDP `Accessibility.getFullAXTree` + `getPartialAXTree`（按 DOM 节点取精确 AX 角色/名称/描述/属性）、DOM 属性/计算样式快照、真实键盘事件（Enter/Escape/ArrowLeft/ArrowRight/Home/End）、`MutationObserver`（toast 重复同文案 / `#statusChip` 重写观测）；Node 侧对固定时钟导出 Markdown 做标题/表格/图表替代文本检查；独立读取真实 UCI CSV 仅用于验证快速画像数据表。
- 复现命令：

```text
$ node tests/redteam/t22a-screenreader-semantics-selftest.mjs
（默认报告：private/t22a/report.json；可选 --html / --report；退出码 0/1）
```

- 本轮结果：`auditComplete=true`、**47 项检查 21 通过 / 26 失败**、**19 条 findings（P0=0 / P1=7 / P2=12）**；脚本退出码 **1**（首轮基线，允许 findings 非空）。4 视口均无脚本错误、0 console/page/log 错误、0 外部请求。

## 2. 检查矩阵与逐项结果

图例：PASS = 本轮通过；FAIL = 触发 finding（编号为最终 findings 编号）。

| 维度 | 检查项 | 方法/口径 | 结果 |
|---|---|---|---|
| 基线 | release 常量（671107 / `835c1456…b53f`） | 读取 release 计算 SHA-256 | PASS |
| A 名称 | 交互控件 AX name 非空（initial/gate/export/quick/workbench × 4 视口） | `getFullAXTree` 交互角色集合 | PASS（0 空名称） |
| A 名称 | 不含控制符/箭头/`undefined`/`null`/`NaN`/`[object Object]` | AX name/description 扫描 | PASS |
| A 名称 | Label in Name（可见主标签包含于 aria-label；含 `#btnNew`、欢迎双入口、finding-head、主张/决策/导出按钮） | DOM 主标签（`.we-label/.f-title/.wc-text/.claim-text/.bs-cat/.new-btn-main/.new-btn-sub`）与 aria-label 归一化比较 | PASS（`#btnNew` 可见「新建研究 本地数据画像」包含于「新建研究 · 本地数据画像（最小能力）」，多出「最小能力」不违反 Label in Name） |
| A 名称 | 同名控件可区分 | AX 交互名称分组计数（4 视口 × 5 状态） | **FAIL → F-T22-05** |
| A 名称 | 主张按钮名称简洁度 | `.wb-claim` aria-label 长度 | **FAIL → F-T22-18**（最长 210 字） |
| A 名称 | finding-head 名称不重复「阻断」 | 5 个 finding-head aria-label | **FAIL → F-T22-19** |
| B 角色 | 工作台 tablist：`aria-selected`/`aria-controls="wbPanel"`/`role=tabpanel`/`aria-labelledby` | DOM + AX | PASS（4 tab、选中唯一、面板 labelledby 随点击更新） |
| B 角色 | 工作台 tablist roving tabindex（选中 0 其余 -1） | 读取 4 个 tab 的 `tabindex` | **FAIL → F-T22-01**（全部 `0`） |
| B 角色 | 工作台 tablist ArrowRight/Home/End | 真实键盘事件，记录 active/selected | **FAIL → F-T22-01**（均未变化） |
| B 角色 | 证据子视图 tab/tabpanel 模式 | `.sub-tab` 属性 + ArrowRight + tabpanel 计数 | **FAIL → F-T22-02**（无 aria-controls/tabpanel/tabindex/方向键） |
| B 角色 | 阶段列表可访问状态（完成/当前/等待/待运行；aria-current 或可读文本） | DOM li 属性 + AX listitem 名称/描述 | **FAIL → F-T22-03**（仅 class/颜色/title；AX 名称无状态词） |
| B 角色 | 人工闸门 finding 展开/收起 `aria-expanded`/`aria-controls` 同步 | 点击第二张 finding 头前后比对；展开体存在可见 | PASS（展开项 controls 指向存在且可见的 body） |
| B 角色 | 闸门决策按钮名称含 claim/严重级别/状态 + 覆盖语义 | 9 个 `[data-gate-action]` aria-label | **FAIL → F-T22-04** |
| B 角色 | 覆盖说明在表单/说明区可读 | `.override-callout` + 打开忽略表单的 label/hint/`aria-describedby` | PASS（表单 label 含「人工覆盖，不算系统通过」；`#gateText` `aria-describedby="gateHint"`） |
| B 角色 | 运行/暂停/继续/单步/重置名称随状态 | 初始/运行/暂停/可定稿快照 | PASS（暂停后 `#btnRun` 变「继续」且可用，`#btnPause` 变「已暂停」且 disabled，`statusChip` 为「已暂停 · 阶段 n/7」；可定稿 `#btnRun`「定稿并导出」） |
| B 角色 | 禁用态原因可感知 | 初始/运行/暂停/可定稿禁用按钮名称+描述 | **FAIL → F-T22-16** |
| B 角色 | resizer `role="separator"`：valuemin/max/now、宽度同步、方向键/Home/End/Enter | 1440/1024 聚焦后真实按键；移动端检查隐藏 | 部分 PASS / **FAIL → F-T22-15**（valuenow 348→332→300→560→348 与面板宽度一致；缺 `aria-valuetext`；移动端 `display:none`） |
| C 播报 | `#statusChip` 文本随状态准确 | 初始/运行/暂停/闸门/可定稿快照 | PASS（待运行 → 运行中 · 阶段 1/7 → 已暂停 · 阶段 1/7 → 等你拍板 · 3 项 → 可定稿 · 阻断已解除） |
| C 播报 | 闸门不双重播报 | `#gateAnnouncement`（alert/assertive）与 `#gateRail`（polite）文本 | **FAIL → F-T22-06** |
| C 播报 | 完成态不双重播报 | 关闭导出弹窗后 `#alertSlot` role=status 与 `#toast` role=status 文本 | **FAIL → F-T22-06** |
| C 播报 | `#gateAnnouncement` 完成后不残留旧断言 | 可定稿态读取文本 | **FAIL → F-T22-08** |
| C 播报 | `#progressText` 进度可播报 | aria-live/role + AX | **FAIL → F-T22-09**（普通 generic） |
| C 播报 | toast 隐藏后不暴露 AX | 触发后等 3s，检查 opacity 与 AX 子树 | **FAIL → F-T22-07**（opacity 0 仍含 role=status + StaticText） |
| C 播报 | 同一 toast 文案连续触发 | MutationObserver 记录两次点击 | PASS（2 次 childList 重建文本节点；仅 DOM 证据，未验证真实 AT 是否重复播报） |
| C 播报 | live region 文本简洁 | 闸门/完成 live 文本长度 | PASS（闸门 alert 37 字、gateRail 30 字、alertSlot 37 字） |
| D 结构 | 数据表 caption/aria-label + th scope | gate/export/quick/workbench 全部 table | **FAIL → F-T22-10**（快速画像两表、分析卡表无 caption/aria-label/scope；导出证据来源表有 aria-label+`scope="col"`） |
| D 结构 | SVG 图表 `role=img` 替代文本含数据要点或等价数据表 | export/quick/workbench SVG 属性 + AX image + details/表格 | **FAIL → F-T22-11**（name=标题、desc=通用说明；quick extras tables=0；Markdown 图表章节无数据表） |
| D 结构 | 装饰性 SVG `aria-hidden="true" focusable="false"` | 非 role=img 的 SVG（导出/快速画像/工作台） | PASS |
| D 结构 | skip link | `a[href^="#"]`/`.skip-link` | **FAIL → F-T22-12**（0 个） |
| D 结构 | landmark 名称可区分 | 各状态 landmark role+name 重复检测 | PASS（无重复；main/complementary/contentinfo/banner/region 名称可区分） |
| D 结构 | 表单错误 aria-invalid/aria-describedby | 空提交快速画像 | **FAIL → F-T22-13**（错误仅 role=alert；输入框无 aria-invalid/describedby） |
| D 结构 | 不依赖 aria-description（ARIA 1.3） | 检查 gateRail/.role 属性与 AX description | **FAIL → F-T22-14**（Chrome 157 可暴露，但兼容性风险） |
| D 结构 | 模态背景隔离 | export/quick 打开时 `#app.inert`/`aria-hidden` | PASS（T-21 修复保持） |
| E 导出 | Markdown 标题无向下跳级 | 解析全部 `#` 行 | PASS（0 处向下跳级） |
| E 导出 | Markdown 单一 h1 / 无重复标题 | h1 计数 + 标题去重 | **FAIL → F-T22-17**（h1=2；「1. 研究问题与范围」「3. 研究设计」各 2 次） |
| E 导出 | Markdown 表格结构 | 表头分隔行/列数一致 | PASS（所有表格 header 分隔合法、列数一致） |
| E 导出 | Markdown 图表替代文本 | 每图 `<svg role="img" aria-label><title><desc>` + 来源 | PASS（2 图均有） |
| E 导出 | Markdown 图表等价数据表 | 图表章节内是否有数据表 | **FAIL → F-T22-11**（无） |
| E 导出 | 数字/符号读法 | `p < 0.0001`、`p = 0.0521`、`n = 395`；无 `p = <`；无 95% CI 项 | PASS（无 CI 字段；未出现畸形比较符） |
| E 导出 | 无 `undefined`/`NaN`/`[object Object]` | 全文扫描 | PASS |
| 安全/稳定性 | 0 console/page/log 错误；0 外部请求 | CDP 事件监听（4 视口） | PASS |

## 3. 关键实测摘录（AX 节点 / DOM 证据）

- **工作台 tablist（可定稿态，1440）**：`#wbTabs` 4 个 `role=tab`：`产物7/7`、`证据与主张12`、`审稿闸门0`、`运行轨迹58`（AX 名称分别「产物 7/7」「证据与主张 12」「审稿闸门 0」「运行轨迹 58」）；`aria-controls="wbPanel"`；`aria-selected` 仅 `wbtab-gate` 为 true；**4 个 tabindex 均为 `"0"`**；聚焦选中 tab 后 `ArrowRight`/`Home`/`End` 后 active 与 selected 均保持 `wbtab-gate`。`#wbPanel` `role=tabpanel` `aria-labelledby=wbtab-gate`。
- **证据子视图（1440）**：2 个 `role=tab`（「主张 12」「证据卡 5」），`aria-controls=null`、`tabindex=null`（默认进入 Tab 序列）、`#wbPanel [role=tabpanel]` 计数 **0**；聚焦首个子 tab 按 `ArrowRight` 后选中/焦点仍为「主张 12」。
- **阶段列表（人工闸门态）**：7 个 `li.stage` `aria-current` 全为 `null`；阶段 06 `class="stage waiting"`，AX listitem name=`06 审稿 · REVIEW · Reviewer`（来自 `title`），无「等待人工/完成/当前/待运行」状态文本；`#progressText` 文本 `6 / 7 完成 · 等待人工闸门`，AX `role=generic`，`aria-live=null`。
- **闸门决策按钮（9 个）**：例 `接受修改：过度推断（clm-011）`、`手动改写：过度推断（clm-011）`、`带理由忽略：过度推断（clm-011）`（无「阻断/建议」「待处理」「fnd-003」；忽略按钮无「人工覆盖，不算系统通过」）；决策项 region 名称「处理 过度推断（clm-011）：待处理 · 阻断」+ `aria-describedby="gd-claim-fnd-003"` 完整主张；`override-callout` 与忽略表单 label 含「人工覆盖，不算系统通过」。
- **finding-head（5 个）**：`aria-expanded`/`aria-controls` 同步；点击 fnd-004 后 fnd-003 `false`、fnd-004 `true` 且 `fb-fnd-004` 可见；aria-label 例「阻断 · 过度推断 · 待处理 · 阻断 · clm-011 · fnd-003」（「阻断」重复 2 次）。
- **同名控件（可定稿/工作台）**：gate 态「查看证据链」×10、「技术详情」×10；workbench 态「查看证据链」×10、「技术详情」×11、「查看导出清单」×2、「查看分析产物」×4；工作台闸门 tab：「查看证据链」×5、「查看决定」×3、「在对话流中处理」×2、「技术详情」×6、「证据依据：0 张证据卡 · 2 项复算值」×3、「证据依据：1 张证据卡 · 0 项复算值」×2；export/quick「图表技术详情」×2。
- **live regions（人工闸门）**：`#gateAnnouncement` `role=alert aria-live=assertive aria-atomic=true` 文本「审稿拦下 3 处内容，处理前不能定稿，需要你拍板。请到人工闸门逐条处理。」；`#gateRail` `aria-live=polite` 文本「人工闸门（审稿 → 定稿之间）：3 个阻断项待你拍板」，`aria-description`/AX description=`HUMAN_GATE · 人工闸门（REVIEW → FINALIZE 之间）：3 个阻断项待你拍板`；`#statusChip` `aria-live=polite` 文本「等你拍板 · 3 项」；`#alertSlot` 含「审稿拦下 3 处内容，处理前不能定稿去处理（3）」。可定稿后 `#gateAnnouncement` 仍残留原阻断文案；关闭导出弹窗后 `#alertSlot` role=status 与 `#toast` role=status 均含「研究档案已生成」。
- **toast（1440）**：显示时 `opacity=1`、`class="toast show"`、AX 子树 `role=status` + `StaticText`；3s 后 `opacity=0`、`class="toast"`、`visibility:visible`、`display:block`，文本仍保留，AX 子树仍含 `role=status`（live=polite atomic=true）+ `StaticText`（未 ignored）。同一文案连续点击两次触发 2 次 childList 文本重建。
- **resizer（1440）**：`role=separator`、`aria-valuemin=300`、`aria-valuemax=560`、`aria-valuenow=348`、`aria-label=调整工作台宽度`、`tabindex=0`、`aria-valuetext=null`；AX separator `valuemin=300 valuemax=560 valuetext=""`；`ArrowLeft→332/宽332`、`Home→300/宽300`、`End→560/宽560`、`Enter→348/宽348`（同步正常）。1024 同为桌面；768/320 下 resizer 隐藏。
- **数据表**：快速画像「字段概览表」「描述统计表」：`<table class="stat-table">` 无 `caption`/`aria-label`，`th` 无 `scope`（外层 wrapper `role=region aria-label="字段概览表（可横向滚动）"`）；闸门/分析卡 `.stat-table` 同样无 caption/aria-label/scope；导出预览证据来源表：`<table aria-label="证据来源表">`、`th scope="col"`（通过）。
- **SVG 图表**：导出预览/快速画像/工作台 `role=img` 图表 `aria-label` 仅为标题（例「数值字段均值（样本行 n = 395）」），`<desc>` 为通用说明（不含具体数据要点）；AX image name=标题、description=通用说明；快速画像 extras `table` 数 0，只有「图表技术详情」details；装饰性图标 SVG 均 `aria-hidden="true" focusable="false"`。
- **快速画像错误**：空提交后 `.form-error role=alert` 文本「请先粘贴本地 CSV（第一行表头，逗号或分号分隔）。」；`#newCsv` `aria-invalid=null`、`aria-describedby=null`。
- **Label in Name 通过项**：`#btnNew`（可见「新建研究 本地数据画像」vs aria-label「新建研究 · 本地数据画像（最小能力）」）；欢迎双入口、finding-head、主张/决策/导出按钮的主可见标签均包含于 aria-label；`#btnPause` 暂停后变「已暂停」disabled、`#btnRun` 变「继续」。
- **Markdown 导出**：标题序列含 `# Study Agent 研究档案` 与草稿内 `# 研究备忘：影响高中生数学成绩的关键因素（v2）`（第 183 行）两个 h1；重复标题「1. 研究问题与范围」「3. 研究设计」各 2 次；向下跳级 0；表格均合法；2 个图表章节含 `<svg role="img" aria-label><title><desc>` 与来源，但无数据表。

## 4. Findings（P0 = 0；P1 = 7；P2 = 12）

### P0（阻断）：无

### P1（严重）：7 项

#### F-T22-01 · P1 · 工作台 tablist 无 roving tabindex，方向键/Home/End 无效

- **文件/行号**：`src/ui/app.js:1627-1631`（`wb-tab` 全部 `tabindex="0"`）、`src/ui/app.js:3461-3464`（仅点击切换）、`src/ui/template.html:107`（`role=tablist`）。
- **复现**：可定稿 → 打开工作台 → 聚焦当前 tab → 按 `ArrowRight`/`Home`/`End`；读 `aria-selected`/`tabindex`/activeElement。
- **期望 vs 实际**：期望选中 tab `tabindex=0`、其余 `-1`，方向键/Home/End 移动并激活，焦点与选中同步；实际 4 个 tab 全为 `0`，按键后 active/selected 均保持 `wbtab-gate`。
- **建议修复**：实现 roving tabindex + ArrowLeft/Right/Home/End（自动激活），同步 `aria-selected`/`aria-labelledby`；或降级为按钮组。
- **建议失败测试**：`T22.wb-tabs-roving-keyboard`：断言仅选中 tab `tabindex=0`；ArrowRight/Home/End 改变 selected 与面板 labelledby。

#### F-T22-02 · P1 · 证据子视图 `role=tab` 无 `aria-controls`/tabpanel/方向键（误导读屏器）

- **文件/行号**：`src/ui/app.js:1814-1816`（`sub-tab` `role=tab`，无 aria-controls/tabindex）、`src/ui/app.js:1802-1834`（无 tabpanel 容器）。
- **复现**：可定稿 → 工作台 → 证据与主张 → 读 `.sub-tab` 属性，聚焦首个子 tab 按 `ArrowRight`。
- **期望 vs 实际**：期望完整 tab 模式（aria-controls→tabpanel、aria-labelledby、roving tabindex、方向键/Home/End）或改为按钮组（`role=group` + `aria-pressed`）；实际 `aria-controls=null`、`tabindex=null`、tabpanel 数 0、ArrowRight 无变化。
- **建议修复**：二选一——补全 tab/tabpanel 语义与键盘；或去掉 `role=tab`/`tablist` 改 `role=group` + `aria-pressed`。
- **建议失败测试**：`T22.subtabs-pattern`：断言子视图要么具备完整 tab/tabpanel/aria-controls/roving/方向键，要么为 `aria-pressed` 按钮组。

#### F-T22-03 · P1 · 阶段列表仅靠 class/颜色/title 表达状态，AX 名称无完成/当前/等待人工状态

- **文件/行号**：`src/ui/app.js:704-731`（`renderProgress` li 仅 class/title）、`src/ui/template.html:57-58`、`src/ui/styles.css:180-200`。
- **复现**：加载内置演示 → 人工闸门 → 读取 `#stages .stage` 的 `aria-current`/`aria-label`/`title` 与 AX listitem 名称/描述。
- **期望 vs 实际**：期望当前/等待阶段有 `aria-current="step"` 或可访问状态文本（完成/当前/等待人工/待运行）；实际 7 个 li `aria-current=null`，阶段 06 `stage waiting` 的 AX name=`06 审稿 · REVIEW · Reviewer`，无状态词；`title` 是唯一状态来源且不含状态。
- **建议修复**：为阶段 li 增加 `aria-current="step"`（当前/等待）与 sr-only/aria-label 状态（如「阶段 06 审稿：等待人工闸门」），完成/待运行分别可读。
- **建议失败测试**：`T22.stage-status`：断言各阶段具备 aria-current 或可访问状态文本，AX listitem 名称/描述可区分完成/当前/等待/待运行。

#### F-T22-04 · P1 · 闸门决策按钮名称缺严重级别/状态/finding id，忽略按钮未读出「人工覆盖，不算系统通过」

- **文件/行号**：`src/ui/app.js:1280-1286`（`actionCtx` 仅类别+claimId；aria-label「接受修改：…/手动改写：…/带理由忽略：…」）、`src/ui/app.js:1307-1312`（状态仅在 section aria-label）。
- **复现**：加载内置演示 → 人工闸门 → 读取 9 个 `[data-gate-action]` 的 aria-label。
- **期望 vs 实际**：期望名称含 claim/finding、严重级别（阻断/建议）、状态（待处理/已处理），忽略/覆盖按钮读清「人工覆盖，不算系统通过」；实际例 `接受修改：过度推断（clm-011）`、`带理由忽略：过度推断（clm-011）`，缺严重级别/状态/finding id；表单与 callout 有覆盖说明，但按钮本身无该文案/aria-describedby。
- **建议修复**：`actionCtx` 补严重级别/状态/finding id；忽略按钮名称或 `aria-describedby` 增加「人工覆盖，不算系统通过」。
- **建议失败测试**：`T22.gate-decision-names`：断言每个决策按钮含 claimId/严重级别/状态；ignore 按钮含「人工覆盖，不算系统通过」。

#### F-T22-05 · P1 · 同名控件不可区分（查看证据链×10、技术详情×10/11、工作台闸门多组重复）

- **文件/行号**：`src/ui/app.js:1875-1876`（工作台闸门「在对话流中处理/查看决定」「查看证据链」）、`src/ui/app.js:1130-1160`（对话流 finding/claim 的「查看证据链」「技术详情」）、`src/ui/app.js:1750-1798` / `src/ui/dossier-preview.js`（多处同名 summary/证据依据）。
- **复现**：可定稿 → 工作台 → 审稿闸门；读取 AX 按钮名称计数。
- **期望 vs 实际**：期望同名控件带对象上下文（如「查看决定：fnd-003 过度推断」「查看证据链：clm-011」）；实际 gate「查看证据链」×10、「技术详情」×10；workbench「查看证据链」×10、「技术详情」×11、「查看导出清单」×2、「查看分析产物」×4；工作台闸门「查看证据链」×5、「查看决定」×3、「在对话流中处理」×2、「技术详情」×6、「证据依据…」×3/×2；export/quick「图表技术详情」×2。
- **建议修复**：给「查看决定/查看证据链/查看导出清单/查看分析产物/技术详情」加对象前缀（finding id、claimId、图表/产物名）。
- **建议失败测试**：`T22.same-name-controls`：断言同一状态内交互控件名称无不可区分重复（或重复项均带对象上下文）。

#### F-T22-06 · P1 · 同一状态切换在多个 live region 重复播报

- **文件/行号**：`src/ui/app.js:742-759`（`#gateRail` aria-live=polite 整段重写）、`src/ui/app.js:2357-2358`（`#gateAnnouncement` role=alert assertive）、`src/ui/template.html:60,64,116`、`src/ui/app.js:778-784`（`#alertSlot` role=status）与 `2678-2680`/`showToast`（完成 toast）。
- **复现**：进入人工闸门同时读 `#gateAnnouncement`/`#gateRail`；关闭导出弹窗后读 `#alertSlot`/`#toast`。
- **期望 vs 实际**：期望同一状态切换只由一个 live region 播报；实际闸门同时触发 assertive「审稿拦下 3 处内容…」与 polite「人工闸门…3 个阻断项待你拍板」；完成态 `#alertSlot` 与 `#toast` 均含「研究档案已生成」。
- **建议修复**：闸门只保留一个主播报源（或明确 assertive 仅用于阻断、polite 不重复同信息）；完成态二选一。
- **建议失败测试**：`T22.live-no-duplicate`：断言闸门/完成态无两个 live region 同时包含同一关键信息。

#### F-T22-07 · P1 · toast 隐藏后仅 `opacity:0`，仍以 `role=status` + StaticText 暴露在 AX 树

- **文件/行号**：`src/ui/styles.css:761-766`（`.toast` opacity:0 无 visibility:hidden/display:none）、`src/ui/app.js:2303-2318`（`showToast`/`hideToast` 仅切换 `.show`，不清文本/aria-hidden）。
- **复现**：初始页空输入点「单步」触发 toast → 等 3s → 检查 computed opacity 与 CDP AX 子树。
- **期望 vs 实际**：期望隐藏后从 AX 树移除或清空文本（visibility:hidden/hidden/aria-hidden/textContent=""）；实际 3s 后 `opacity=0`、`cls="toast"`、`visibility=visible`、文本仍为「请先输入研究问题，或选择…」，AX 子树仍含 `role=status`（live=polite atomic=true）与 `StaticText`（未 ignored）。
- **建议修复**：隐藏时加 `visibility:hidden` 或 `aria-hidden="true"` 并清空文本（显示时再恢复）；注意 live region 重建策略。
- **建议失败测试**：`T22.toast-hidden-ax`：断言 toast 隐藏后 AX 子树不含其 role=status/StaticText 过期文本。

### P2（一般）：12 项

#### F-T22-08 · P2 · `#gateAnnouncement` 完成后未清除/更新，残留旧阻断断言

- **文件/行号**：`src/ui/app.js:2357-2358`（进入闸门写入）、`src/ui/app.js:2463-2464,2515-2516,3241-3242`（仅新路由/重置清空）、`src/ui/app.js:762-791`（ready 未清空）。
- **复现**：接受全部 blocker → 可定稿 → 读 `#gateAnnouncement.textContent`。
- **期望 vs 实际**：期望完成后清空或更新为完成类状态；实际仍为「审稿拦下 3 处内容，处理前不能定稿，需要你拍板。请到人工闸门逐条处理。」。
- **建议修复**：在 ready/done 分支清空或更新 `#gateAnnouncement`。
- **建议失败测试**：`T22.live-stale-alert`：断言 ready/done 态不含「审稿拦下」旧文案。

#### F-T22-09 · P2 · `#progressText`（x / 7 完成）不在 live region，进度变化不播报

- **文件/行号**：`src/ui/template.html:55`、`src/ui/app.js:738-740`、`src/ui/app.js:693`。
- **复现**：运行演示 → 闸门/可定稿 → 读 `#progressText` 的 `aria-live`/`role` 与 AX live。
- **期望 vs 实际**：期望进度摘要变化可被读屏获知（polite live 或专用 sr-only 进度节点）；实际 `aria-live=null`、`role=null`，AX 为普通 generic（闸门文本「6 / 7 完成 · 等待人工闸门」）。
- **建议修复**：给 `#progressText` 或专用 sr-only 节点加 `aria-live="polite"`，避免与 `#statusChip` 重复同一句。
- **建议失败测试**：`T22.progress-live`：断言进度节点具备 polite live 语义且随阶段更新。

#### F-T22-10 · P2 · 数据表缺 caption/aria-label 与 th scope（快速画像两表、分析卡表）

- **文件/行号**：`src/ui/app.js:3031-3036`（快速画像字段概览/描述统计表无 caption/aria-label、th 无 scope）、`src/ui/app.js:1056`（分析卡 `stat-table` th 无 scope）；`src/ui/dossier-preview.js:224-225`（导出证据来源表已有 aria-label 与 `scope="col"`）。
- **复现**：快速画像提交真实 CSV → 检查 `#newModal table`；闸门态检查 `#stream table`。
- **期望 vs 实际**：期望每表有 caption/aria-label，表头显式 `scope="col"/"row"`；实际快速画像两表与分析卡表 `hasName=false`、`th scope=""`；导出证据来源表通过。
- **建议修复**：快速画像/分析卡表加 caption 或 aria-label，并给 th 加 `scope="col"`（行头 `scope="row"`）。
- **建议失败测试**：`T22.table-semantics`：断言所有数据表具备 caption/aria-label 且 th 均有显式 scope。

#### F-T22-11 · P2 · SVG 图表 `role=img` 仅标题，desc 通用，无数据要点/等价数据表

- **文件/行号**：`src/harness/dossier-content.js:135-139,228-232`、`src/ui/quick-profile.js:145-147,214-216`、`src/ui/dossier-preview.js:138-139`、`src/ui/quick-profile.js:431-450`。
- **复现**：导出预览/快速画像结果 → 读 SVG 属性与 AX image 节点；检查等价数据表。
- **期望 vs 实际**：期望 aria-label/描述含关键数据要点或提供等价数据表；实际 aria-label 仅标题（例「数值字段均值（样本行 n = 395）」），AX description 为通用说明；quick extras tables=0；Markdown 图表章节无数据表。
- **建议修复**：提供等价数据表（或 details 内可读数据行）；aria-label 补充关键要点（最高/最低 r、均值等）。
- **建议失败测试**：`T22.chart-equivalent-text`：断言每个 `role=img` 图表具备数据要点描述或关联等价数据表。

#### F-T22-12 · P2 · 页面无 skip link

- **文件/行号**：`src/ui/template.html:13-70`（body 直接进入 `#app`，无跳转链接）、`src/ui/template.html:67`（`<main id="stream">`）。
- **复现**：初始页检查 `a[href^="#"],.skip-link`；首屏 Tab 首站。
- **期望 vs 实际**：期望有「跳到主内容」skip link（聚焦可见，指向 `#stream`）；实际 0 个，首屏 Tab 首站为侧栏/顶栏控件。
- **建议修复**：body 开头加 `<a class="skip-link" href="#stream">跳到主内容</a>` 与聚焦可见样式。
- **建议失败测试**：`T22.skip-link`：断言存在指向 `#stream` 的 skip link，聚焦可见且激活后焦点进入 main。

#### F-T22-13 · P2 · 快速画像表单错误仅 `role=alert` 整体播报，输入框无 `aria-invalid`/`aria-describedby`

- **文件/行号**：`src/ui/app.js:3079`（`.form-error role=alert`）、`src/ui/app.js:3065-3070`（输入框无 aria-invalid/describedby）、`src/ui/app.js:3075-3090`。
- **复现**：打开快速画像 → 直接点「生成基础画像（本地）」→ 检查错误与输入框属性。
- **期望 vs 实际**：期望出错输入框 `aria-invalid="true"` 且 `aria-describedby` 指向带 id 的错误文本，焦点移到首个错误字段；实际 error `role=alert` 文本存在，但 `#newCsv` `aria-invalid=null`、`aria-describedby=null`。
- **建议修复**：错误节点加 id；失败时设置 `aria-invalid` + `aria-describedby`，并把焦点移到首个错误字段。
- **建议失败测试**：`T22.form-error-linked`：提交空 CSV 后断言 `#newCsv aria-invalid="true"` 且 `aria-describedby` 指向含错误文本节点。

#### F-T22-14 · P2 · 使用 `aria-description`（ARIA 1.3）表达闸门技术说明，存在兼容性风险

- **文件/行号**：`src/ui/app.js:758`（`#gateRail.setAttribute('aria-description', …)`）、`src/ui/app.js:1352`（`.role title + aria-description`）、`src/ui/template.html:60`。
- **复现**：人工闸门 → 检查 `#gateRail`/`.role` 属性与 AX description。
- **期望 vs 实际**：期望技术说明用稳定支持的 `aria-describedby` 指向 sr-only 文本（aria-description 仅渐进增强）；实际 Chrome 157 AX description 可见，但 `aria-description` 为 ARIA 1.3，NVDA/JAWS/VoiceOver 旧版可能忽略，`title` 在触屏/部分 AT 不可靠。
- **建议修复**：增加 sr-only 说明节点并用 `aria-describedby` 关联，保留或移除 aria-description。
- **建议失败测试**：`T22.aria-description-compat`：断言关键说明通过 `aria-describedby` 指向存在节点，而非仅 `aria-description`。

#### F-T22-15 · P2 · 工作台宽度调整条缺 `aria-valuetext`

- **文件/行号**：`src/ui/template.html:97`（无 `aria-valuetext`）、`src/ui/app.js:1986-1991`（仅设 `aria-valuenow`）、`src/ui/app.js:2047-2059`（键盘逻辑）。
- **复现**：1440 打开工作台 → 读 `#wbResizer` 属性/AX separator；聚焦后按 ArrowLeft/Home/End/Enter。
- **期望 vs 实际**：期望 separator 提供 `aria-valuetext`（如「348 像素」）并随键盘同步；实际 `aria-valuetext=null`、AX `valuetext=""`；valuenow 348→332→300→560→348 与面板宽度 348→332→300→560→348 同步，键盘正常。
- **建议修复**：设置并在 `setWbWidth` 更新 `aria-valuetext`。
- **建议失败测试**：`T22.resizer-valuetext`：断言 `#wbResizer` 具备 `aria-valuetext` 且键盘操作后 valuenow/valuetext/宽度同步。

#### F-T22-16 · P2 · 部分禁用按钮无原因说明

- **文件/行号**：`src/ui/app.js:1952-1964`（renderComposer 设置 disabled 无原因描述）、`src/ui/template.html:80,86`（`#btnPause`/`#btnStep` 无 aria-describedby）。
- **复现**：初始/运行/暂停/可定稿态读取禁用按钮 name/description/title。
- **期望 vs 实际**：期望禁用控件让读屏知道不可用原因；实际初始/可定稿态「暂停」、可定稿态「单步」仅 disabled（无原因描述）；运行中「运行中…」与暂停态「已暂停」名称自带原因。
- **建议修复**：为禁用态补 `aria-describedby` 原因说明（或 sr-only 文本）。
- **建议失败测试**：`T22.disabled-reason`：断言禁用按钮 accessible description 含禁用原因。

#### F-T22-17 · P2 · 导出 Markdown 将草稿以 `#` 一级标题嵌入，产生多个 h1 与重复章节名

- **文件/行号**：`src/harness/export.js`（`renderDossierMarkdown` §6 直接插入 draft.markdown）、`src/harness/agents.js`（draft markdown 以 `# 研究备忘…` 开头）。
- **复现**：运行内置演示 → 导出 `research-dossier.md` → 解析全部 `#` 标题行。
- **期望 vs 实际**：期望单一 h1、草稿正文降级为 h3/h4 或引用块；实际 h1=2（草稿 h1 位于第 183 行），重复标题「1. 研究问题与范围」「3. 研究设计」各 2 次；向下跳级 0。
- **建议修复**：拼接草稿时整体降级标题（`#`→`###`）或作为引用块/代码块。
- **建议失败测试**：`T22.md-single-h1`：断言导出 Markdown 仅 1 个 h1，无重复章节标题/跳级。

#### F-T22-18 · P2 · 主张按钮 aria-label 过长（最长 210 字）

- **文件/行号**：`src/ui/app.js:456-459`（`claimAriaLabel` 拼接完整主张文本 + 三类计数）、`src/ui/app.js:1821`（`.wb-claim` aria-label）。
- **复现**：可定稿 → 工作台 → 证据与主张 → 读 `.wb-claim` 的 aria-label 长度。
- **期望 vs 实际**：期望按钮名称含主张 ID + 简短摘要 + 状态/计数，完整文本放详情；实际最长 210 字，逐条播报整段主张与计数。
- **建议修复**：aria-label 截断摘要（如首 40 字），完整文本放详情区或 aria-describedby。
- **建议失败测试**：`T22.claim-name-length`：断言主张按钮 aria-label 长度 ≤ 160 且含 claim ID/状态。

#### F-T22-19 · P2 · finding-head aria-label 重复「阻断」

- **文件/行号**：`src/ui/app.js:1129-1131`（`findingSeverityLabel(f)="阻断"` 与 `findingStatusInfo(f).label="待处理 · 阻断"` 同时拼接）。
- **复现**：人工闸门 → 读取 5 个 `.finding-head` 的 aria-label。
- **期望 vs 实际**：期望不重复同一状态词（如「阻断 · 过度推断 · 待处理 · clm-011 · fnd-003」）；实际每条含 2 次「阻断」（例「阻断 · 过度推断 · 待处理 · 阻断 · clm-011 · fnd-003」）。
- **建议修复**：状态标签去重（只保留「待处理」或「阻断 · 待处理」）。
- **建议失败测试**：`T22.finding-head-name`：断言 finding-head 名称中「阻断」不重复出现。

## 5. 通过项与观察

- **通过**：release 常量；交互控件无空名称；无非法 token/控制符/箭头；Label in Name（主可见标签包含于 aria-label，含 `#btnNew`）；工作台 tablist 的 `aria-selected`/`aria-controls`/tabpanel `aria-labelledby`；finding 展开/收起同步；覆盖说明在表单/callout 可读；运行/暂停/继续名称随状态；`#statusChip` 文案准确；toast 同文案重复触发会重建文本节点；live 文本简洁；装饰性 SVG 隐藏；landmark 可区分；模态背景隔离；Markdown 标题无向下跳级；Markdown 表格结构合法；Markdown 图表含替代文本与来源；p 值/数字记号无畸形；0 运行时错误/0 外部请求。
- **观察（未列 finding）**：
  - `#statusChip` 每次 `renderAll` 都以 `innerHTML` 重写（`src/ui/app.js:690-693`）；本轮在闸门点击 finding 头未触发 `renderAll`，未观测到无关重写，但后续改动若扩大 `renderAll` 调用面需注意重复 polite 播报风险。
  - 工作台 tab 计数 AX 名称由 Chrome 自动分词为「产物 7/7」「证据与主张 12」等，读法自然；`aria-controls` 四个 tab 共用 `wbPanel`（动态面板，labelledby 随选中更新），可接受。
  - `#btnNew` 的 aria-label 比可见文本多「（最小能力）」，可见主标签包含在名称中，符合 Label in Name（记录为通过）。
  - 导出 Markdown 无 95% CI 字段（演示分析不输出 CI）；`p < 0.0001`、`p = 0.0521`、`n = 395` 记号自然，无 `p = <`。

## 6. 回归与基线（本分支含新增 2 文件）

```text
$ sha256sum release/study-agent.html && wc -c release/study-agent.html
835c1456a812849dbe3e45678af3d32435bccdb06af244c1b4d45165d5d1b53f  release/study-agent.html
671107 release/study-agent.html

$ node scripts/build.mjs --out /tmp/t22a-rebuild.html
{ "ok": true, "bytes": 671107, "sha256": "835c1456a812849dbe3e45678af3d32435bccdb06af244c1b4d45165d5d1b53f", ... }

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 226  # pass 226  # fail 0   （退出码 0）

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 62, "passed": 62, "failed": 0 } }   （退出码 0）

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }   （退出码 0）

$ node tests/redteam/t21a-a11y-export-selftest.mjs
{ "ok": true, "nodeChecksPassed": "23/23", "chromeChecksPassed": "28/28",
  "failedChecks": [], "findings": [] }   （退出码 0；T-21A 脚本未修改）

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 142, "privacyFindings": 0, "dataSource": { "ok": true, "filesVerified": 3, "problems": [] } }
$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 142, "findings": [] }
```

- `T-21A` 脚本未修改（`git diff c5ff137 -- tests/redteam/t21a-a11y-export-selftest.mjs` 为空）；未改产品代码；release 保持 671,107 B / `835c1456…b53f`。
- `check`/`privacy` 文件数随新增脚本与本文档从 140 变为 **142**（0 命中）。

## 7. 限制与未覆盖项

- **非真实读屏器人工走查**：未运行 NVDA、VoiceOver、JAWS、TalkBack；结论基于 Chrome 157 的 AX 树与 DOM/live 属性，**不能推断真实读屏器的实际语音顺序、语调、打断、重复播报体验**，也不构成 WCAG 合规或「读屏器验收通过」。
- **未做真实语音/音频验证**：live region 只核对 DOM/AX 属性与文本；未测量真实播报延迟、打断与队列。
- **未覆盖**：Edge/Firefox/Safari、Windows/macOS/iOS/Android 真实设备；触屏读屏手势；高对比度/强制色模式；语音控制软件（Label in Name 仅按归一化文本比对）；屏幕放大镜；完整键盘焦点遍历（T-21A 已覆盖 52 项焦点/视觉/动效，本脚本仅覆盖本任务相关键盘路径）。
- **未覆盖状态**：非可运行路由结果页、失败态、人工改写/覆盖提交后的完整闸门态、证据卡子视图（`evidences`）展开细节、回放结果详情、导出下载文件落盘内容（T-21A/T-19C 已覆盖导出哈希与下载）；Markdown 内嵌 HTML 解析器差异未测（仅文本/属性解析）。
- **数据与口径**：快速画像 CSV 仅用真实 UCI `student-mat.csv` 验证表格/图表语义，不验证统计正确性（T-19C/T-21A 已覆盖）；结构化 5 秒/60 秒/T0-T1 保持 0/0；**G1 Gate 尚未签核**；本任务非 Gate 签核。
- **建议下一步**：按 P1（F-T22-01~07）拆 T-22B 修复与 T-22C 复验；P2 可随批次处理；修复前请先补各 finding 所列失败测试。

## 8. T-22C 独立复验（PR #66 head `f28cff0` · 7 项 P1 全部关闭 verified；0 开放 P0/P1；13 项 P2 开放）

> 日期：2026-12-19  
> 对象：PR #66 `fix/t-22b-screenreader-p1` head **`f28cff0c0d61427890e1a22813daf480234184c2`**（父 `b6eedbd04c589bb5f6b6c1a4432baf1e26ca971b`，即 T-22A 已合并 main）；release **676,604 B / SHA-256 `478229c9dae0a6f6c1789f6ed59a0e5d4126bc5410ac0f292453d5d93e40041d`**（`node scripts/build.mjs --out /tmp/t22c-rebuild.html` 重建一致）。  
> 红队分支：`test/t-22c-screenreader-reverify`（已 rebase 到 `f28cff0`；相对 `f28cff0` 仅改 `tests/redteam/` 与 `docs/qa/`，产品代码 0 改动；最终 head 见共享目录 `expected-head.txt`）。  
> 口径：**内部自动化语义走查（非真人、非真实 NVDA/VoiceOver/JAWS 人工走查、非真实语音实测）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**。

### 8.1 T-22B 只读核对（`git diff b6eedbd..f28cff0`）

- `src/ui/app.js`：工作台 `wb-tab` 改 roving tabindex（选中 0 其余 -1）+ `activateWbTab` 与 ArrowLeft/Right/Home/End；证据子视图加 `id="evtab-*"`/`aria-controls="evPanel"`/roving tabindex + `activateEvidenceSub` 与方向键 + `#evPanel role=tabpanel aria-labelledby`；阶段 `li` 加 `aria-label="阶段：状态"`、当前/等待 `aria-current="step"`、`title` 含状态；决策按钮 `actionCtx` 加入严重级别/类别/claim/finding id/状态，忽略按钮追加「人工覆盖，不算系统通过」；技术详情/证据依据/查看决定/查看证据链/查看导出清单/查看分析产物加对象上下文；`#gateRail` 移除 `aria-live`（`src/ui/template.html`），ready/done 的 `#alertSlot` 移除 `role="status"`；`showToast` 显示时恢复 role/live，隐藏后先 `aria-hidden="true"` 再 `hidden=true`、移除 role/live、清空文本。
- `src/ui/dossier-preview.js`、`src/ui/quick-profile.js`：图表技术详情 summary 加图表标题上下文；`tests/unit/t22b-screenreader-p1.test.js`（新增 125 行）；`scripts/release_smoke.mjs` 61→63；release 671,107→676,604 B。
- 导出数据/哈希未变：固定时钟 dossier 47,311 B / `95bf4486…60ee`、bundle 317,138 B / `8c8f8457…c8c1`、`art-dossier-v1` `fnv1a64:da8e67f3cbc78dde`、§1–9 归一化 `ee356546…4f85`。

### 8.2 7 项 P1 关闭证据（T-22C 独立实测，Chrome 157.0.8103.38，4 视口）

| T-22A Finding | 状态 | 独立实测证据（`f28cff0`） |
|---|---|---|
| **F-T22-01** 工作台 tab roving + Arrow/Home/End | **关闭 verified** | 可定稿态选中 `wbtab-gate`：`tabindex` 为 `[-1,-1,0,-1]`（仅选中 0）；聚焦选中 tab 按 `ArrowRight` → active/selected 均 `wbtab-trace`（tabindex `[-1,-1,-1,0]`）；`Home` → `wbtab-artifacts`；`End` → `wbtab-trace`；`aria-controls="wbPanel"`、panel `role=tabpanel`/`aria-labelledby` 同步。 |
| **F-T22-02** 证据子视图 tab/tabpanel 关联与方向键 | **关闭 verified** | 子视图 `主张 12`/`证据卡 5`：`role=tab`、`aria-controls="evPanel"`、`tabindex=[0,-1]`；`#evPanel role=tabpanel aria-labelledby="evtab-claims"`（tabpanel 计数 1）；聚焦首个子 tab 按 `ArrowRight` → active/selected 均 `证据卡 5`、tabindex `[-1,0]`。 |
| **F-T22-03** 阶段 `aria-current="step"` 与状态文本 | **关闭 verified** | 闸门态 7 个 `li`：`aria-label` 依次为「01 界定问题：已完成」…「06 审稿：等待人工闸门」「07 定稿与导出：待运行」；阶段 06 `aria-current="step"`、`class="stage waiting"`、`title` 含「等待人工闸门」；初始态全部 `title`/`aria-label` 含「待运行」；AX listitem 名称含状态词。 |
| **F-T22-04** 决策按钮名称 + override 可读 | **关闭 verified** | 9 个决策按钮名称例：`接受修改：阻断 · 过度推断（clm-011） · fnd-003 · 待处理`、`手动改写：…`、`带理由忽略：阻断 · 过度推断（clm-011） · fnd-003 · 待处理 · 人工覆盖，不算系统通过`；均含 claimId、严重级别（阻断/建议）、finding id、状态；忽略按钮含「人工覆盖，不算系统通过」。 |
| **F-T22-05** 同类控件重名 0 | **关闭 verified** | 4 视口 × 5 状态 AX 交互控件名称重复组数 **0**（`dupControls=[]`）；工作台闸门 tab 重复组 **0**（`gateDups=[]`）；技术详情/图表技术详情/证据依据/查看决定/查看证据链/查看导出清单/查看分析产物均已带对象上下文。 |
| **F-T22-06** 闸门/完成态单一播报源 | **关闭 verified** | `#gateRail` 已移除 `aria-live`（仅静态文本）；闸门态 live 区域中含阻断播报的仅 `#gateAnnouncement`（alert/assertive）1 处；完成态 role=status 含「研究档案已生成」的仅 `#toast` 1 处（`#alertSlot` ready/done 无 role=status）；`liveGateNoDuplicateAnnouncements` / `liveDoneNoDuplicateAnnouncements` 均 PASS。 |
| **F-T22-07** toast 隐藏后移出 AX 树 | **关闭 verified** | 3s 后 toast：`text=""`、`opacity=0`、`display=none`、`aria-hidden`/`hidden` 生效；AX 子树仅剩 `ignored=true` 的 `role=none` 节点，无 `status`/`StaticText`；`liveToastHiddenNotExposedToAx` PASS。 |

### 8.3 T-22C 脚本与断言更新（不删改/不弱化）

- `tests/redteam/t22a-screenreader-semantics-selftest.mjs`：
  - **严重级别门控**：新增 `report.gating = { policy: 'only P0/P1 failures exit 1; P2 recorded as findings', openP0, openP1, openP2, openP0P1 }`；`report.ok = openP0+openP1===0`，退出码按此返回；**P2 仍完整执行并列入 findings/failedChecks**（未删除/未跳过任何检查）。
  - release 常量更新为 676,604 / `478229c9…041d`；`liveGateNoDuplicateAnnouncements` / `liveDoneNoDuplicateAnnouncements` 改为按实际 live 区域（role/live 属性）判定重复播报，不再把已移除 `aria-live` 的 `#gateRail` 计为播报源；新增 `wbTabFromCloseSkipsUnselectedTabs`（移动抽屉内从 `#btnWbClose` 按 Tab 的 roving 检查，48 项检查）。
  - 结果：**48 项检查 32 通过 / 16 失败；findings 13 条全部 P2；openP0=0 / openP1=0 / openP2=13；退出码 0**。
- `tests/redteam/g1-ui-chrome.redteam.mjs`：release 常量更新 676,604 / `478229c9…041d`；`t18ExpectedActions` 同步新决策按钮名称（含严重级别/finding id/状态/忽略覆盖语义）；移动抽屉焦点陷阱 `allTabIndexOk` 同步 roving 语义（`wb-tab` 选中 0、未选中 -1，其余焦点元素 `tabIndex>=0`）；**386 项总数与既有断言保持**。
- `tests/redteam/t19c-internal-selftest.mjs`：release 常量更新 676,604 / `478229c9…041d`；12 案例保持。
- `tests/redteam/t20b-visual-selftest.mjs`：release 常量更新 676,604 / `478229c9…041d`；4 视口断言保持。
- `tests/redteam/t21a-a11y-export-selftest.mjs`：仅更新 release 常量（676,604 / `478229c9…041d`）以复跑 52/52；其余断言未改。
- 说明：移动抽屉 `trapTabKey` 的 `getFocusable`（`src/ui/app.js:2122-2126`）未排除 `tabindex="-1"` 的 button，导致 roving 后在 768/320 抽屉内从 `#btnWbClose` 按 Tab 会落到未选中 `wbtab-artifacts`（T-22A 无此断言；T-22C 新增检查并以 **P2** 记录，不阻断本轮 P1 关闭；g1 焦点陷阱仍验证不逃逸且已按 roving 同步）。

### 8.4 复跑实际输出（`f28cff0`，Chrome 157.0.8103.38 / Node v22.23.4）

```text
$ sha256sum release/study-agent.html && wc -c release/study-agent.html
478229c9dae0a6f6c1789f6ed59a0e5d4126bc5410ac0f292453d5d93e40041d  release/study-agent.html
676604 release/study-agent.html

$ node scripts/build.mjs --out /tmp/t22c-rebuild.html
{ "ok": true, "bytes": 676604, "sha256": "478229c9dae0a6f6c1789f6ed59a0e5d4126bc5410ac0f292453d5d93e40041d", ... }

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 233  # pass 233  # fail 0   （退出码 0）

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }   （退出码 0）

$ node tests/redteam/t19c-internal-selftest.mjs
{ "ok": true, "nodeOk": true, "browser": "Chrome/157.0.8103.38",
  "edge": { "available": false }, "total": 12, "failed": 0 }   （退出码 0）

$ node tests/redteam/t20b-visual-selftest.mjs
{ "ok": true, "browser": "Chrome/157.0.8103.38",
  "release": { "bytes": 676604, "sha256": "478229c9…041d", "ok": true },
  "total": 4, "failed": 0 }   （退出码 0）

$ node tests/redteam/t21a-a11y-export-selftest.mjs
{ "ok": true, "nodeChecksPassed": "23/23", "chromeChecksPassed": "28/28",
  "failedChecks": [], "findings": [] }   （退出码 0）

$ node tests/redteam/t22a-screenreader-semantics-selftest.mjs
{ "ok": true, "auditComplete": true, "browser": "Chrome/157.0.8103.38",
  "checksPassed": "32/48",
  "gating": { "policy": "only P0/P1 failures exit 1; P2 recorded as findings", "openP0": 0, "openP1": 0, "openP2": 13, "openP0P1": 0 },
  "findings": 13 }   （退出码 0；无开放 P0/P1）

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 63, "passed": 63, "failed": 0 } }   （退出码 0）

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 143, "privacyFindings": 0, "dataSource": { "ok": true, "filesVerified": 3, "problems": [] } }
$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 143, "findings": [] }
```

- 回归确认：焦点陷阱（导出/快速画像/新建研究/320 抽屉）、Esc 焦点返回（`#btnRun`/`#btnQuickProfile`）、F1 返回（`#btnNew`/`#btnMobileAgents`）、320 抽屉、`prefers-reduced-motion`、4 视口视觉均在 `t21a` 52/52 / `t20b` 4/4 / `g1` 386/386 中保持通过。

### 8.5 剩余 P2 清单（13 项，全部由 t22a 继续执行并列入 findings，不阻断退出码）

> 编号为 T-22C `t22a` 报告当前编号；括号内为 T-22A 原编号（首轮基线）。

1. **F-T22-01（原 F-T22-08）** `#gateAnnouncement` 在闸门完成后未清除/更新，残留「审稿拦下 3 处内容…」（`src/ui/app.js:2427,762-810`）。
2. **F-T22-02（原 F-T22-09）** `#progressText` 不在 live region，`x / 7 完成` 变化不播报（`src/ui/template.html:55`、`src/ui/app.js:738-740`）。
3. **F-T22-03（原 F-T22-10）** 数据表缺 caption/aria-label 与 th scope（快速画像两表、分析卡表；`src/ui/app.js:3031-3036,1056`）。
4. **F-T22-04（原 F-T22-11）** SVG 图表 `role=img` 仅标题、desc 通用，无数据要点/等价数据表（`src/harness/dossier-content.js:135-139,228-232`、`src/ui/quick-profile.js:145-147,214-216`）。
5. **F-T22-05（原 F-T22-12）** 无 skip link（`src/ui/template.html:13-70`）。
6. **F-T22-06（原 F-T22-13）** 快速画像错误仅 `role=alert`，输入框无 `aria-invalid`/`aria-describedby`（`src/ui/app.js:3079,3065-3070`）。
7. **F-T22-07（原 F-T22-14）** 依赖 `aria-description`（ARIA 1.3）表达闸门技术说明（`src/ui/app.js:758,1352`）。
8. **F-T22-08（原 F-T22-15）** 工作台 resizer 缺 `aria-valuetext`（valuenow/宽度同步与键盘正常；`src/ui/template.html:97`、`src/ui/app.js:1986-1991`）。
9. **F-T22-09（原 F-T22-16）** 初始/可定稿态「暂停」与可定稿态「单步」禁用无原因说明（`src/ui/app.js:1952-1964`）。
10. **F-T22-10（原 F-T22-17）** 导出 Markdown 将草稿以 `#` 一级标题嵌入：h1=2、重复标题「1. 研究问题与范围」「3. 研究设计」各 2 次（`src/harness/export.js`/`agents.js`）。
11. **F-T22-11（原 F-T22-18）** 主张按钮 aria-label 最长 210 字（`src/ui/app.js:456-459,1821`）。
12. **F-T22-12（原 F-T22-19）** finding-head aria-label 重复「阻断」（`src/ui/app.js:1129-1131`）。
13. **F-T22-13（T-22C 新增 P2）** 移动工作台抽屉内从 `#btnWbClose` 按 Tab 落到 `tabindex="-1"` 的未选中 tab（768/320 实测 active=`wbtab-artifacts`，选中=`wbtab-gate`；`src/ui/app.js:2122-2143` 的 `getFocusable` 未排除 `[tabindex="-1"]`）。

### 8.6 T-22C 结论与边界

- **P0 开放 = 0；P1 开放 = 0**（T-22A F-T22-01~07 全部关闭 verified）；**P2 开放 = 13**（含 1 项 T-22C 新增 roving 抽屉 Tab 顺序 P2）。
- **回归全绿**：`g1` 386/386、`t19c` 12/12、`t20b` 4/4、`t21a` 52/52、Node 233/233、`release_smoke` 63/63、`check`/`privacy` 143 文件 0 命中、`build.mjs` 重建一致。
- **观察**：暂停 toast 定时 2.6s；若用户在 2.6s 内点击继续并到达闸门，闸门态 `#toast` 仍可能短暂显示「已暂停 · 点击「继续」…」（本轮实测 timing 命中）；未列入 P2 findings，建议后续统一状态切换时清理 toast。
- **Edge**：负责人本机 Windows Edge 158 当前 main 实测 `release_smoke` 59/59、红队 386/386（首次 EBUSY 竞态重试通过），来源为负责人本地补测、非 Agent Team 沙箱环境；团队环境未运行 Edge（本环境仍为 Linux Chrome 157.0.8103.38，`t19c` `edge.available=false`）。
- **口径**：内部自动化语义走查（非真人、非真实读屏器人工走查、非真实语音实测）；不是「读屏器验收通过」/「无障碍合规」/「用户可用」；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；未修改产品代码、未合并；未新增 Agent/Flow；未接云/模型；未发帖/部署/提交。

## 9. T-22C 最终补修复验（PR #66 head `e26fe22` · F-T22-13 关闭 verified；0 开放 P0/P1；12 项 P2 开放）

> 日期：2026-12-19  
> 对象：PR #66 `fix/t-22b-screenreader-p1` 新 head **`e26fe2265d856c0d284e627494f94b7c95aa91ef`**（父 `f28cff0`）；release **676,635 B / SHA-256 `886d7a42d7ba916b633e885f96092bf2124739f612aa6a05853cd84ecda685e8`**（`node scripts/build.mjs --out /tmp/t22d-rebuild.html` 重建一致）。  
> 红队分支：`test/t-22c-screenreader-reverify`（已 rebase 到 `e26fe22`；相对 `e26fe22` 仅改 `tests/redteam/` 与 `docs/qa/`，产品代码 0 改动；最终 head 见共享目录 `expected-head.txt`）。  
> 口径：**内部自动化语义走查（非真人、非真实 NVDA/VoiceOver/JAWS 人工走查、非真实语音实测）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**。

### 9.1 补修只读核对（`git diff f28cff0..e26fe22`）

- `src/ui/app.js:2122-2126`：`getFocusable()` 改为先取 `[tabindex]` 与按钮/链接/表单控件/summary，再在过滤阶段排除 `getAttribute('tabindex') === '-1'` 与不可见/inert 元素；`trapTabKey` 仅使用该结果。
- `tests/unit/t22c-focusable-roving.test.js`（新增 29 行）：静态断言 `getFocusable` 排除 `tabindex="-1"`、保留 `isVisibleFocusable`、`trapTabKey` 只用 `getFocusable`、工作台选中 tab 保持 `tabindex="0"` 未选中 `-1`。
- `scripts/release_smoke.mjs` 新增 1 项（63 项保持/扩充）；`release/study-agent.html` 676,604→676,635 B / `886d7a42…85e8`；导出数据/哈希未变（dossier 47,311 B / `95bf4486…60ee`、bundle 317,138 B / `8c8f8457…c8c1`、`art-dossier-v1` `fnv1a64:da8e67f3cbc78dde`）。

### 9.2 F-T22-13 关闭与 P1 保持

- **F-T22-13（T-22C 新增 P2）关闭 verified**：768/320 移动工作台抽屉内聚焦 `#btnWbClose` 按 Tab 后不再落入未选中 `wbtab-artifacts`；`t22a` `wbTabFromCloseFails=[]`（`wbTabFromCloseSkipsUnselectedTabs` PASS）；`g1` 640/320 抽屉焦点陷阱通过，且候选序列仅包含选中 tab（`wbtab-gate`）一个 `wbtab-*` 元素、焦点不逃逸；`t22a` 48 项检查 33 通过 / 15 失败，findings **12 条全部 P2**，`gating={openP0:0, openP1:0, openP2:12, openP0P1:0}`，退出码 **0**。
- **前 7 项 P1 保持关闭**：F-T22-01~07 对应检查全部 PASS（roving + 方向键、子视图 tab/tabpanel、阶段状态、决策按钮名称/覆盖语义、重名 0、单一播报源、toast 移出 AX）。
- **脚本同步（不删改/不弱化）**：`g1`/`t19c`/`t20b`/`t21a`/`t22a` release 常量更新为 676,635 / `886d7a42…85e8`；`g1` 移动抽屉焦点陷阱候选集合过滤 `tabindex="-1"` 并断言仅含选中 tab（`wbtab-*` 计数 1），386 项保持；其余断言未改。
- **剩余 P2（12 项，T-22C 当前编号 / 原 T-22A 编号）**：01/08 gateAnnouncement 残留、02/09 progressText 非 live、03/10 表格 caption/scope、04/11 图表数据要点/数据表、05/12 skip link、06/13 表单错误 aria-invalid/describedby、07/14 aria-description 兼容、08/15 resizer aria-valuetext、09/16 禁用原因、10/17 Markdown 多 h1、11/18 主张名称过长、12/19 finding-head 重复「阻断」。

### 9.3 复跑实际输出（`e26fe22`，Chrome 157.0.8103.38 / Node v22.23.4）

```text
$ sha256sum release/study-agent.html && wc -c release/study-agent.html
886d7a42d7ba916b633e885f96092bf2124739f612aa6a05853cd84ecda685e8  release/study-agent.html
676635 release/study-agent.html

$ node scripts/build.mjs --out /tmp/t22d-rebuild.html
{ "ok": true, "bytes": 676635, "sha256": "886d7a42d7ba916b633e885f96092bf2124739f612aa6a05853cd84ecda685e8", ... }

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 234  # pass 234  # fail 0

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }

$ node tests/redteam/t19c-internal-selftest.mjs
{ "ok": true, "nodeOk": true, "total": 12, "failed": 0 }

$ node tests/redteam/t20b-visual-selftest.mjs
{ "ok": true, "release": { "bytes": 676635, "ok": true }, "total": 4, "failed": 0 }

$ node tests/redteam/t21a-a11y-export-selftest.mjs
{ "ok": true, "nodeChecksPassed": "23/23", "chromeChecksPassed": "28/28", "failedChecks": [], "findings": [] }

$ node tests/redteam/t22a-screenreader-semantics-selftest.mjs
{ "ok": true, "auditComplete": true, "checksPassed": "33/48",
  "gating": { "policy": "only P0/P1 failures exit 1; P2 recorded as findings", "openP0": 0, "openP1": 0, "openP2": 12, "openP0P1": 0 },
  "findings": 12 }   （退出码 0）

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 63, "passed": 63, "failed": 0 } }

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 144, "privacyFindings": 0, "dataSource": { "ok": true, "filesVerified": 3, "problems": [] } }
$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 144, "findings": [] }
```

### 9.4 最终结论与边界

- **Findings：P0 = 0 / P1 = 0 / P2 开放 = 12**；F-T22-13 关闭 verified；T-22A 首轮 7 项 P1 保持关闭；T-22C 中间轮其余 12 项 P2 保持开放。
- **回归全绿**：`g1` 386/386、`t19c` 12/12、`t20b` 4/4、`t21a` 52/52、Node 234/234、`release_smoke` 63/63、`check`/`privacy` 144 文件 0 命中、`build.mjs` 重建一致；焦点陷阱、Esc 返回、F1、320 抽屉、reduced-motion 无回归；640/320 抽屉 Tab 循环不再落入 `tabindex=-1`。
- **观察（保留）**：暂停 toast 定时 2.6s，若 2.6s 内继续并进入闸门，闸门态 toast 可能短暂显示「已暂停…」；未列 P2，建议后续统一清理。
- **Edge**：负责人本机 Windows Edge 158 当前 main 实测 `release_smoke` 59/59、红队 386/386（首次 EBUSY 竞态重试通过），来源为负责人本地补测、非 Agent Team 沙箱环境；团队环境未运行 Edge（本环境仍为 Linux Chrome 157.0.8103.38，`t19c` `edge.available=false`）。
- **口径**：内部自动化语义走查（非真人、非真实读屏器人工走查、非真实语音实测）；不是「读屏器验收通过」/「无障碍合规」/「用户可用」；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；未修改产品代码、未合并；未新增 Agent/Flow；未接云/模型；未发帖/部署/提交。
