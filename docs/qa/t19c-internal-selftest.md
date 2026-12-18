# T-19C 兼容性补测与独立复验报告（最终复验 R2 · 内部自测 · 非真人测试）

> 日期：2026-12-18（最终复验 R2，被测 head `25e83c7`）  
> 性质：**内部自测（非真人测试）**。本文是自动化浏览器脚本（真实 Chrome/CDP）与独立 Node 复算记录，不是用户研究、不是真人走查、不是读屏器人工验收，也不能替代无障碍合规评估。  
> 角色：红队与质量（独立于工程；只写 `tests/redteam/` 与 `docs/qa/`，未修改产品代码、`scripts/`、`tests/unit/`、`design/`、`release/`）。  
> 被测对象：PR #58 `feat/t-19b-quick-profile` head **`25e83c7bbc9455e06401ad3c573a3537af65afc4`**（父 `26904e4`；含 T-19A `186055e`、T-19B `8dbdee2`、设计走查 `26904e4` 与 T-19C 跟进修复 `25e83c7`）；main 基线 **`bc32a078b7f8721906ce6dcd7dd83903ee0ca5b0`**。  
> Release：`release/study-agent.html` **661,174 bytes / SHA-256 `037ae2525e03e694c0314e0185ed9e672512f970c4995e4c89c5828ab72a1697`**（`node scripts/build.mjs --out /tmp/t19c-rebuild2.html` 重建字节数与 SHA-256 完全一致）。  
> 自测脚本：`tests/redteam/t19c-internal-selftest.mjs`（真实 Chrome/CDP；支持 `CHROME_BIN` 指向 Edge）；`tests/redteam/g1-ui-chrome.redteam.mjs`（既有 379 项保留 + 7 项 `T19A.*`/`T19B.*`，共 386 项）。  
> 口径：**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；本报告不能写成“用户可用 / 无障碍合规 / 已签核”。  
> **最终结论：红队侧通过（0 blocker / 0 major / 0 minor 开放）。** F-T19-01、F-T19-02、F-T19-03、F-T19-04 均已**关闭（verified）**：`g1-ui-chrome.redteam.mjs` **386/386 全绿（退出码 0）**；`t19c-internal-selftest.mjs` **12/12 PASS（退出码 0，nodeOk=true）**；Node **213/213**；`release_smoke` **58/58**；`t18c-internal-selftest` **12/12**；`check`/`privacy` 通过（filesScanned 132，0 命中）。首轮（`8dbdee2`）失败记录保留在 §6/§7 作为历史，最终关闭证据见 §9。

> **历史说明**：§1–§8 为 2026-12-18 首轮复验（head `8dbdee2`）记录，当时发现 F-T19-01..04 并判定红队侧未通过；工程在 `26904e4`/`25e83c7` 修复后，红队已 rebase 到 `25e83c7` 完成最终复验，关闭证据与最终命令输出见 §9。

## 1. 执行环境与浏览器

- 系统：Linux（容器，非交互会话）；Node `v22.23.4`。
- 实际运行浏览器：**Google Chrome 157.0.8103.38**（`/opt/google/chrome/chrome`；`CHROME_BIN` 未指定时脚本自动探测）。
- **Windows Edge：本环境不可用，未运行、未编造结果。** 探针命令与实际输出：

```text
$ for b in microsoft-edge microsoft-edge-stable microsoft-edge-beta microsoft-edge-dev msedge; do command -v "$b" && echo FOUND:$b; done
（无输出）

$ ls -d /opt/microsoft* /usr/lib/microsoft* /snap/bin/microsoft* /usr/bin/microsoft-edge* /opt/microsoft/msedge
ls: cannot access '/opt/microsoft*': 没有那个文件或目录
ls: cannot access '/usr/lib/microsoft*': 没有那个文件或目录
ls: cannot access '/snap/bin/microsoft*': 没有那个文件或目录
ls: cannot access '/usr/bin/microsoft-edge*': 没有那个文件或目录
ls: cannot access '/opt/microsoft/msedge': 没有那个文件或目录

$ find /opt /usr/bin /usr/lib /snap /home /root -maxdepth 4 \( -iname '*msedge*' -o -iname 'microsoft-edge*' \) 2>/dev/null
（无输出）

$ dpkg -l | grep -i -E 'microsoft-edge|msedge'
（无输出）

$ apt-cache policy microsoft-edge-stable
（无输出）

$ /opt/google/chrome/chrome --version
Google Chrome 157.0.8103.38
```

- 负责人本地 Edge 验证结果：**当前共享目录与仓库中未发现任何负责人提供的 Windows Edge 结果/截图/报告**；因此本报告不记录 Edge 通过结论。若后续负责人提供本地结果，应按来源（执行人、日期、Edge 版本、release SHA-256、命令与原始输出/截图路径）单独登记，不得转写为本次环境实测。
- **安装 Edge 后复跑（持有环境者）**：
  `CHROME_BIN=/path/to/msedge node tests/redteam/t19c-internal-selftest.mjs --report private/t19c/edge-report.json`；核对输出 `browser` 为 `Edg/...`。脚本报告中的 `edge` 字段记录本环境探针结果。
- 缩放模拟方法（与 T-18C 相同）：CDP `Emulation.setDeviceMetricsOverride({ width: round(baseW/zoom), height: round(baseH/zoom), deviceScaleFactor: zoom, mobile: false })`，即浏览器页面缩放后的 CSS 视口收缩与 DPR 变化；**不是**操作系统显示缩放、不是读屏器放大、也不是物理手机设备测试。

## 2. 红队改动范围（仅 `tests/redteam/` 与 `docs/qa/`）

- `tests/redteam/g1-ui-chrome.redteam.mjs`：
  - release 断言更新为 **652,579 B / `b0a7ae44…b3f2d5`**（`T18B.browser-export-existing-fields-sections-contracts` 的 `releaseOk=true`）。
  - 既有 **379 项断言全部保留、未删改、未弱化**（包括文案禁用清单、W-G1-03/W-G1-06/W-G1-07、T-18 系列、F 系列）。
  - 新增 **7 项**：`T19A.browser-export-preview-bundle-truth-and-export-consistency`、`T19A.browser-workbench-preview-consistent-with-modal-and-bundle`、`T19A.browser-320-preview-accessible-responsive-keyboard`、`T19B.browser-quick-profile-truth-charts-summary-report`、`T19B.browser-quick-profile-report-two-generations-identical`、`T19B.browser-quick-profile-anti-hardcode-modified-csv`、`T19B.browser-quick-profile-abnormal-states`。
- `tests/redteam/t19c-internal-selftest.mjs`：T-19A/T-19B 独立复验 + 12 案例缩放兼容矩阵 + Edge 探针（Node 独立 CSV/统计/哈希实现，不调用产品 quick-profile/dossier-preview/csv/stats 计算）。
- `docs/qa/t19c-internal-selftest.md`（本文件）与 `docs/qa/g1-runtime-report.md` §22 记录。
- **未修改产品代码、`scripts/`、`tests/unit/`、`design/`、`release/`**；未新增 Agent/Flow；未发帖/部署/提交。

## 3. 独立复验 T-19A（应用内研究档案预览）

### 3.1 导出文件哈希与回放语义未变（Node 独立校验）

固定时钟 `2026-12-18T00:00:00.000Z` 下重跑并独立哈希：

```text
research-dossier.md : 47,810 bytes / sha256 1820cdd3e6310bcc24dfbbf657088798d0a4f1a51808a061e5642ca7f42a0d84  （与 T-18B 基线一致）
run-bundle.json     : 316,947 bytes / sha256 7e11273e0b953be8e8c47058ec783cba5b2a41baa2c0b298e3dd9829b883fd5d  （一致）
art-dossier-v1      : fnv1a64:234503a14f7c39b1（一致）
全部 artifacts      : 独立 canonical + FNV-1a 复算 hash 与 artifact.hash/hashes.outputs 全一致
双次运行确定性      : markdown 与 run-bundle 序列化逐字节一致；bundle.charts.datasetSha256 === student-mat.csv SHA-256；图表 n=395
replayBuiltInDemo   : comparison.consistent === true，differences.length === 0
```

结论：T-19A 只增加 UI 预览，**未改变导出文件内容/哈希与回放语义**。

### 3.2 预览数据来自 bundle 真值且与导出文件一致（浏览器实测）

在真实 Chrome 中走主流程到导出弹窗，下载 `run-bundle.json` / `research-dossier.md` 后逐项对照：

- 图表：预览 2 幅图表的 `title / 元信息(n/数据类别/来源/许可) / description` 与 `bundle.charts[i]` 一致；浏览器内对 `bundle.charts[i].svg` 重新 parse 后的 `outerHTML` 与预览内联 SVG **逐字相等**（`svgCompare.equal=true`）；导出 Markdown §10 含两幅完整 SVG 与标题、`样本量 n = 395`、`CC-BY-4.0`。
- 验证摘要：6 个摘要格与 `bundle.verificationSummary` 对齐（证据数 5、主张数 12、审稿发现共 5 条及 open/resolved/overridden、人工决定 3 条、4 项 checks、回放 `status/mode/comparedArtifacts/comparedEvents`、L0–L2 与 L3/L4 未做说明）；导出 Markdown §11 数字一致。
- 证据来源表：5 行 × 7 列，逐单元格严格等于 `bundle.evidenceSources`（`id · title`、类别标签（原始类别）、quote、sourceLocator、sourceHash、source · license、limitations）；`th scope="col"` 7/7；导出 Markdown §12 含 5 条证据的 ID/定位/哈希/引文。
- 工作台与导出弹窗：两侧 `.dossier-preview` 的标题、6 个摘要格、2 幅图表（标题/元信息/描述/SVG outerHTML）、5 行证据来源表**逐项完全一致**；两侧均无 `a/[href]/script/img` 注入。
- 反例/转义（Node 独立合成真值）：`renderDossierPreviewHTML` 透传合成值（7/9/合成图表/ev-syn9/哈希）且不含硬编码 `395/ev-001/ev-004/clm-`；文本 `引文<X>&"结束` 被转义，不产生 `<a>`/`href`/`<script>`；空数据输出“未生成图表 / 未提供验证摘要 / 未提供证据来源”；源码无存储/网络/外链/外部字体。
- 数据面不可信输入隔离：沿用 T-18B 复算（图表来自真实 UCI CSV、`demo_corpus` 证据卡不进入真实图表）与既有 T-15 注入隔离断言，全部保持通过。

### 3.3 可访问名称 / 键盘 / 响应式 / 安全

- 12/12 案例 `t19aKeyboard`、`t19aTruthAndConsistency`、`t19aAccessibleNames` 全绿（1440/1366/640/320 × 100%/125%/150%）。
- Chrome AX 树名称核对（均为真实 `Accessibility.getPartialAXTree`）：预览区 `region "研究档案预览"`；图表 figure `group "图表：<标题>"`；SVG `image "<标题>"`；图表滚动区 `region "图表 <标题>（内联 SVG，可滚动查看）"`；证据来源表滚动区 `region "证据来源表（可横向滚动）"`；表格 `table "证据来源表"`；按钮 `展开 Markdown 原文预览 / 导出 Markdown 档案 / 关闭导出清单 / 关闭快速画像 / 生成基础画像（本地）` 名称均非空且准确。
- 键盘：Tab 启动内置演示 → 3 次 Enter 接受 blocker（焦点由产品推进到定稿导出）→ Enter 打开导出弹窗 → 真实 Tab 依次到达图表滚动区、证据表滚动区、原文预览开关、下载按钮，焦点全程在弹窗内且可见（滚动区自身高于视口时按其可见交集判定，下载按钮要求完整在视口内）→ Esc 关闭后焦点回定稿导出按钮；工作台打开档案预览后 Tab 可到达预览滚动区，焦点留在工作台/抽屉内。
- 外链/错误/存储：12/12 案例 `external=0`、`nonLocal=0`（每案例仅 2 个 `file://` 导航请求）、`console/page/log error=0`、`storageWrites=0`、local/sessionStorage 键 0、cookie 空、`fetch/XHR/WebSocket/EventSource/sendBeacon` 计数 0。
- 对比度扫描（预览弹窗 / 工作台预览 / 快速画像结果）：12 案例 × 3 状态 0 违规，最低 5.20:1（自动扫描不等同于无障碍合规）。
- 溢出：1440/1366/640 全档与 1440/1366/640 的 125%/150% 均 0 溢出；**320 下的快速画像弹窗存在 Finding F-T19-03**（见 §6）。

## 4. 独立复验 T-19B（快速画像增强）

### 4.1 真实 CSV 独立复算（不调用产品计算模块）

以仓库真实公开数据 `src/data/uci-student-performance/student-mat.csv`（395 行 × 33 列，真实公开 UCI 数据，非演示语料）在 Node 与浏览器两条路径分别验证：

- 独立解析分号+引号 CSV 并计算：**395 行 × 33 列；数值列 16、分类列 17；缺失合计 0；完整行 395/395**；与产品 `buildQuickProfile` 输出一致；与页面摘要 5 格（样本行数/字段数/数值列 / 分类列/缺失合计/完整行）及 `role="status"` 文案一致。
- 描述统计：前 8 个数值列 `age, Medu, Fedu, traveltime, studytime, failures, famrel, freetime` 的 n/缺失/均值/中位数/样本标准差/最小/最大全部与独立计算一致（如 `age` mean 16.6962→16.70、stdev 1.2760→1.28；`failures` mean 0.3342→0.33）；报告 §3 的 8 行逐项匹配。
- 字段概览：报告 §2 的 33 行（列名/类型/缺失/唯一值/有效数）逐项与独立计算一致。
- 图表：
  - 均值图 `数值字段均值（样本行 n = 395）`：字段顺序与 8 个有效数值列一致，SVG 文本逐项包含独立均值 `toFixed(2) · n=395 · 缺失 0`；caption 标注 `n=395`、`user_provided`、字段名、来源与许可。
  - 覆盖图 `字段有效样本覆盖（n = 395 行）`：按“缺失降序、字段名升序”取前 12 字段（本数据全缺失 0，故为 `Dalc, Fedu, Fjob, G1, G2, G3, Medu, Mjob, Pstatus, Walc, absences, activities`），SVG 文本含每字段 `395/395 · 缺失 0`，并注明“共 33 个字段，展示缺失最多的前 12 个”。
  - SVG 均含 `role="img"`、非空 `aria-label`、`<title>`、`<desc>`、`n = 395`；无 `<script>`/`http(s)://`/`href=`/`@font-face`/`@import`/`Math.random`。
- 报告下载：浏览器内生成并下载 `quick-profile-report.md`；含标题、问题、数据规模、画像状态、33 行列概览、8 行统计、2 幅内联 SVG、§5 边界限制；无存储/网络/外链/脚本；用户问题中的 `<img ...>` 被转义为 `&lt;img` 且不产生 `<img>`。
- 可访问名称（AX 树）：`.qp-status` 为 `status`（DOM 文本含“画像状态”）；摘要网格 `group "画像摘要"`；图表容器 `group "画像图表"`；figure `group "图表：..."`；SVG `image` 名称非空；下载按钮 `button "导出画像报告（Markdown，浏览器内生成）"`。
- 断言结果：12/12 案例 `summaryOk / chartsOk / reportOk / domSame / axOk` 全绿（`layoutOk` 在 320 三档因 F-T19-03 失败）。

### 4.2 确定性 / 反写死 / 边界状态

- **两次生成一致**：同一真实 CSV 连续提交两次，DOM `.quick-profile-extras.outerHTML` 逐字相同、两次下载的 `quick-profile-report.md` 逐字节相同、图表/摘要数据相同（12/12 案例通过）。
- **反写死**：改为 `a,b\n1,10\n2,20\n3,30\n` 后，摘要变为 3 行 × 2 列，均值图变为 `a 2.00 · n=3 · 缺失 0`、`b 20.00 · n=3 · 缺失 0`，报告变为 3 行 × 2 列且不含旧数据 `395`/`16 个`；CI 与浏览器均通过。
- **边界状态（Node 模块 + 真实浏览器 UI 均覆盖）**：

| 输入 | 期望/实际 |
|---|---|
| 空输入 `'   \n'`（快速模式） | 错误 `请先粘贴本地 CSV（第一行表头，逗号或分号分隔）。`，`role=alert`，焦点回 CSV，旧结果清除，无图表/无存储（模块 `status=empty`） |
| 仅表头 `'id,score,hours\n'` | 错误 `CSV 没有可解析的数据行或表头；请检查格式。`，旧结果清除 |
| 重复列 `'a,a\n1,2\n'` | 错误 `CSV 解析失败：CSV 列名重复：a`，旧结果清除 |
| 列数不一致 `'a,b\n1,2,3\n'` | 错误 `CSV 解析失败：第 2 行（数据第 1 行）列数不一致：期望 2，收到 3`，旧结果清除 |
| 无数值列 `name,city\nAlice,Beijing\nBob,Shanghai\n` | `status=no_numeric`，状态文案“未检测到可计算数值的数值列…2 行 × 2 列”，仅覆盖图 1 幅、无均值图、统计区提示“没有可计算描述统计的数值列”，不伪造统计 |
| 单行 `x,y\n5,10\n` | `status=insufficient_n`，文案“有效样本不足（仅 1 行）…不伪造数值”，2 幅图 `n=1`，统计表均值 5.00/10.00、样本标准差 `—`（`stdev=null`） |
| 全缺失 `x,y\n,\n,\n` | `status=no_numeric`，缺失合计 4，仅覆盖图、无均值图、不伪造统计 |

- **0 存储 / 0 外链 / 0 模型调用**：12/12 案例 `storageWrites=0`、存储键 0、cookie 空、`fetch/XHR/WebSocket/EventSource/sendBeacon` 调用 0、外部/非本地网络请求 0、页面外链 0、console/page/log 报错 0；无模型适配器/网络调用路径。

## 5. T-19C 兼容性矩阵（真实 Chrome · 12 案例）

每个案例执行：键盘启动内置演示 → 接受 3 blocker → 导出弹窗（预览核对 + 下载 bundle/md + Tab 路径）→ Esc → 工作台档案预览一致性；再重载进入快速画像，粘贴真实 UCI CSV → 复算对照 + 两次生成/下载 → 改值反写死 → 7 个边界状态。缩放 125%/150% 覆盖 1440/1366/640/320（含 320/640/1440）。

| 案例 | CSS 视口（模拟） | 结果 | 对比度最低/违规 | 快速画像弹窗横向溢出(modal) | 裁切元素（无滚动容器） | 请求/外链/错误 | 存储/网络调用 |
|---|---|---|---|---|---|---|---|
| 1440×900@100% | 1440×900 | PASS | 5.20:1 / 0 | 0 | — | 2 / 0 / 0 | 0 / 0 |
| 1366×768@100% | 1366×768 | PASS | 5.20:1 / 0 | 0 | — | 2 / 0 / 0 | 0 / 0 |
| 640×640@100% | 640×640 | PASS | 5.23:1 / 0 | 0 | — | 2 / 0 / 0 | 0 / 0 |
| 320×640@100% | 320×640 | **FAIL**（noOverflow / t19bRealCsvTruth / t19bAbnormalStates） | 5.23:1 / 0 | 1px | 统计表包裹 div 超出 26px | 2 / 0 / 0 | 0 / 0 |
| 1440×900@125% | 1152×720 | PASS | 5.23:1 / 0 | 0 | — | 2 / 0 / 0 | 0 / 0 |
| 1440×900@150% | 960×600 | PASS | 5.23:1 / 0 | 0 | — | 2 / 0 / 0 | 0 / 0 |
| 1366×768@125% | 1093×614 | PASS | 5.23:1 / 0 | 0 | — | 2 / 0 / 0 | 0 / 0 |
| 1366×768@150% | 911×512 | PASS | 5.23:1 / 0 | 0 | — | 2 / 0 / 0 | 0 / 0 |
| 640×640@125% | 512×512 | PASS | 5.23:1 / 0 | 0 | — | 2 / 0 / 0 | 0 / 0 |
| 640×640@150% | 427×427 | PASS | 5.26:1 / 0 | 0 | — | 2 / 0 / 0 | 0 / 0 |
| 320×640@125% | 256×512 | **FAIL**（noOverflow / t19bRealCsvTruth / t19bAbnormalStates） | 5.23:1 / 0 | 65px | `.stat-table` 超 90px；`.quick-profile-extras` 5px；`.qp-actions` 5px | 2 / 0 / 0 | 0 / 0 |
| 320×640@150% | 213×427 | **FAIL**（noOverflow / t19bRealCsvTruth / t19bAbnormalStates） | 5.26:1 / 0 | 108px | `.stat-table` 超 133px；`.quick-profile-extras` 48px；`.dp-grid` 11px；`.qp-actions` 48px；`.dossier-chart-cap`/`strong` 3px | 2 / 0 / 0 | 0 / 0 |

- 12/12 案例：T-19A 键盘/真值一致性/可访问名称全通过；空态/导出弹窗/工作台/快速画像的 `documentElement`/`body` 页面级横向溢出均为 0；0 外链、0 报错、0 存储、0 模型/网络调用、对比度 36 次扫描 0 违规（最低 5.20:1）。
- **320 三档失败均归因 F-T19-03**（快速画像弹窗内部裁切：既有统计表在 320 全部缩放档溢出，T-19B 新增增强区在 125%/150% 追加溢出）；T-19A 预览本身在 320 三档无溢出、可键盘聚焦（`T19A.browser-320-preview-accessible-responsive-keyboard` 通过）。

## 6. Findings（首轮 8dbdee2 记录；最终状态见 §9）

> 以下为首轮发现的原始记录（保留历史，不追溯改写）；四项在最终复验 `25e83c7` 中均已关闭（verified），详见 §9。

### F-T19-01 · **major** · T-19A 应用内档案预览把内部枚举直接暴露到主可见文案（2 项既有 Chrome 断言失败）

- **位置**：`src/ui/dossier-preview.js:84-118`（`verificationSection`：`countsText(vs.claimVerification)` / `vs.evidenceByCategory` / `vs.decisionsByAction` 直接输出原始键；`checks` 输出原始键值；`replay.status/mode` 原样输出；`findings` 含 `blocker/major/minor` 与 `open/resolved/overridden`；`chartHTML` 第 52 行输出 `dataCategory` 原值；`sourcesSection` 第 130 行输出 `categoryLabel（raw category）`），经 `src/ui/app.js:1650-1657`（工作台）与 `src/ui/app.js:2661-2666`（导出弹窗）渲染到主内容区（非技术详情折叠区）。
- **复现**：`node tests/redteam/g1-ui-chrome.redteam.mjs` →
  - `A.export-modal-integrity`：`modalMainCopyHits: ["accept_fix"]`（预览“人工决定”格 sub 为 `accept_fix 1 · edit 1 · override 1`）；
  - `C.wg106-320-export-modal-default-summary-preview-collapsed-4-buttons-visible`：同一预览在 320 导出弹窗主可见文案出现 `accept_fix`，`modal320Main.hits.length !== 0`。
  - 默认全接受流程下，`verificationSummary.claimVerification.needs_evidence = 1`、`decisionsByAction.accept_fix = 3` 还会在预览中显示 `needs_evidence 1`、`accept_fix 3`（`needs_evidence` 同样在 `FORBIDDEN_MAIN_COPY` 中）。
- **期望 vs 实际**：期望遵循既有 W-G1-03 主文案禁用清单与术语降噪契约——主可见预览使用中文白话标签（接受修改/人工改写/带理由覆盖/请求补充；阻断/重要/次要；待处理/已解决/人工覆盖；已支持/较弱/需证据/不支持/矛盾/未核验；真实公开数据/文献、演示语料、合成反例、模型生成内容、用户材料；通过/一致/同环境等），原始枚举仍保留在 bundle、导出文件、技术详情与可追溯区域；实际直接把 `accept_fix` 等内部枚举放在预览主文案，导致既有红队断言失败（属于回归，不是测试过时）。
- **建议修复/失败测试**：在 `dossier-preview.js` 的展示层做枚举→中文标签映射（不改变 bundle/导出 markdown 的原始值与本轮导出哈希）；补失败测试 `T19A.preview-main-copy-no-internal-enums`（对默认/override/accept/edit 三种流程扫描 `.dossier-preview` 主文案不含 `FORBIDDEN_MAIN_COPY` 与 `accept_fix/needs_evidence/demo_corpus/real_public`，并断言中文标签出现；工作台与导出弹窗同时覆盖）。

### F-T19-02 · **major** · T-19B 快速画像增强把 `user_provided` 内部类别暴露到主可见文案与 SVG（既有 T-15 断言失败）

- **位置**：`src/ui/quick-profile.js:44-51`（`category/dataCategory: 'user_provided'`，`source: '用户本地 CSV（user_provided）'`）、`99-105` 与 `158-161`（SVG `<text>`/footer 可见文本含 `user_provided`）、`355-356`（`renderChart` caption 元信息输出 `数据类别 ${item.dataCategory}` 与 `来源：…user_provided`）；由 `src/ui/app.js:2993` 渲染到快速画像结果主内容。
- **复现**：`node tests/redteam/g1-ui-chrome.redteam.mjs` → `T15.quick-profile-result-truth-isolation-no-runtime` 失败：`hits: ["user_provided"]`（该断言按 W-G1-07 要求主文案用“用户材料”，`user_provided` 只保留在默认折叠技术详情）。完整 CSV 浏览器路径同样在 `.dp-meta` 与内联 SVG 可见文本出现 `user_provided`。
- **期望 vs 实际**：期望主可见 UI/SVG 使用“用户材料 / 用户本地 CSV（用户材料）”，原始 `dataCategory: 'user_provided'` 保留在数据对象、报告/导出溯源与技术详情中；实际主可见文本与 SVG 直接出现 `user_provided`，违反既有文案契约并让 T-15 红队断言红灯。
- **建议修复/失败测试**：`quick-profile.js` 展示层（chart meta/SVG title/desc/footer）改用中文标签，数据字段与报告溯源保持 `user_provided` 以便可追溯；补失败测试 `T19B.quick-profile-main-copy-no-raw-enum`（`.dp-meta`、`#localResult` 可见文本、SVG visible text 不含 `user_provided`，技术详情/报告仍含 `user_provided`）。

### F-T19-03 · **major** · 320 宽度下快速画像弹窗横向溢出并裁切内容（100%/125%/150% 全部复现；125%/150% 含 T-19B 新增区溢出）

- **位置/根因**：
  1. 既有列画像/描述统计表（T-15 已存在，非 T-19B 新增）：`src/ui/app.js:2983-2987`；`src/ui/styles.css:412-416` `.stat-table th{white-space:nowrap}`、`.stat-table td.num{white-space:nowrap}`、`width:100%` 但最小内容宽度约 262px；`.local-result`（`styles.css:710-712`）无横向滚动/换行；`.modal`（`styles.css:685`）`overflow-x:hidden` 直接裁切。
  2. T-19B 新增增强区：`src/ui/styles.css:730` `.dp-grid{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}` 在 320@150% 的 `.local-result` 内容宽度（约 129px）下最小列 140px 溢出 11px；`src/ui/styles.css:745` `.qp-actions` 内 `.btn{white-space:nowrap}`（`styles.css:82-87`）与按钮文案“导出画像报告（Markdown）”最小宽度大于内容宽度，溢出 5px（125%）/48px（150%）；`.dossier-chart-cap`/`strong` 3px 溢出。
- **复现**：`node tests/redteam/t19c-internal-selftest.mjs`（或用 Chrome 打开 release 设 320×640 缩放 100%/125%/150%）：打开快速画像，粘贴真实 UCI `student-mat.csv`（或 `id,score,hours\n1,12,3\n2,15,2\n3,7,1\n`）提交。实测：
  - `320@100%`（CSS 320）：`.modal` `scrollWidth-clientWidth=1px`；统计表包裹 div `scrollWidth 262 > clientWidth 236`，**右侧裁切 26px**（中位数/样本标准差列被截）；
  - `320@125%`（CSS 256）：`.modal` 溢出 **65px**；`.stat-table` 超出 90px；`.quick-profile-extras`/`.qp-actions` 溢出 5px；异常单行状态同样 51px；
  - `320@150%`（CSS 213）：`.modal` 溢出 **108px**；`.stat-table` 超出 133px；`.quick-profile-extras`/`.qp-actions` 48px；`.dp-grid` 11px；无数字段/全缺失 23px、单行 94px。
- **期望 vs 实际**：期望 320×640 在 100%/125%/150% 下快速画像弹窗内表格与增强区不裁切列：可对表格使用与证据来源表一致的横向滚动容器（`role="region" tabindex="0" aria-label` 可键盘滚动），或窄屏允许表头/数值换行并让 `.dp-grid`/按钮在 ≤~160px 内容宽度下换行/降列；`.modal` 内部内容不超出内容盒；实际右侧列与按钮在 320@125%/150% 被裁切，100% 也裁切 26px（属既有兼容性缺口；T-19B 新增区在 125%/150% 追加溢出）。
- **建议修复/失败测试**：窄屏媒体查询调整 `.stat-table th/td.num` 换行或加可滚动 wrapper；`.quick-profile-extras .dp-grid` 用 `minmax(min(140px,100%),1fr)`；`.qp-actions .btn` 允许 `white-space:normal`/`min-width:0`；补 `T19C.320-quick-profile-no-clipped-columns`（在 320 三档提交真实 CSV 与单行/无数字段，断言 `modal.scrollWidth<=clientWidth`、统计表/按钮/增强区无 `overflowX:visible` 裁切，若采用滚动容器则断言其 `tabindex=0` 且可键盘滚动）。

### F-T19-04 · **minor** · 数值列超过 8 个时，描述统计与均值图静默截取前 8 列且未在 UI/报告注明

- **位置**：`src/ui/quick-profile.js:291` `rawColumns.filter((c) => c.numeric).slice(0, 8)`；`src/ui/app.js:2985-2987` 统计表无截断说明；`src/ui/quick-profile.js:187-251` 报告 §3 无截断说明；均值图 `55-115` 仅使用截断后的 `stats`，标题/描述未说明“仅前 8 个数值列”。
- **复现**：真实 UCI CSV（33 列中 16 个数值列）快速画像：摘要显示“数值列 16 个”，但统计表/均值图/报告 §3 只有 `age, Medu, Fedu, traveltime, studytime, failures, famrel, freetime` 共 8 列，无“前 8”或“共 16 个，展示前 8 个”说明（覆盖图对 33 列→前 12 有明确“缺失最多的前 12 个”披露，对比之下更明显）。`G1,G2,G3,absences` 等其余 8 个数值列无描述统计。
- **期望 vs 实际**：期望在统计区标题/报告 §3/均值图标题或描述中明确“共 N 个数值列，展示前 8 个”（或取消截断/提供全部），避免用户误以为 16 个数值列都已完成描述统计；实际静默截断，不伪造数值但透明度不足。
- **建议修复/失败测试**：加截断说明或展示全部；补测试对 >8 数值列断言文案包含“共 N 个数值列/前 8 个”，并核对统计行数/报告声明一致。

### 其他观察（非开放 finding / 限制）

- `quick-profile.js` 的 `status='numeric_no_values'` 分支在当前类型判定下实际不可达（全缺失列被判定为 categorical → `no_numeric`）；不造成伪造统计，但建议工程清理或补显式单测。
- Chrome AX 树中 `role="status"` 的 live region `name` 为空属正常（文本通过子节点/live region 播报），已用 DOM 文本核对。
- 自动对比度、CDP 缩放模拟、自动 AX 名称核对不等同于读屏器人工验收/无障碍合规/物理设备测试；本环境无 Edge，未做 Windows Edge、macOS/高 DPI 真机验证。

## 7. 首轮验证命令与输出（被测 head `8dbdee2` · 历史保留）

```text
$ sha256sum release/study-agent.html && stat -c '%s' release/study-agent.html
b0a7ae4448c36d308c4d3e312cf9f6b71bcf05ffb613b94edfff694bb0b3f2d5  release/study-agent.html
652579

$ node scripts/build.mjs --out /tmp/t19c-rebuild.html
{ "ok": true, "bytes": 652579, "sha256": "b0a7ae4448c36d308c4d3e312cf9f6b71bcf05ffb613b94edfff694bb0b3f2d5", "modules": [ …22 个模块… ] }  # 与提交内 release 一致

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{
  "ok": false,
  "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 386, "passed": 383, "failed": 3,
    "failedIds": [
      "A.export-modal-integrity",
      "C.wg106-320-export-modal-default-summary-preview-collapsed-4-buttons-visible",
      "T15.quick-profile-result-truth-isolation-no-runtime"
    ] }
}
退出码 1
# 既有 379 项全部保留：376 PASS + 3 FAIL（均见 F-T19-01/F-T19-02）；新增 7 项 T19A.*/T19B.* 全部 PASS；
# T18B release 断言 652579/…b3f2d5 PASS；F.zero-console-errors / F.zero-external-requests / F.no-browser-storage-or-cookie-writes PASS。

$ node tests/redteam/t19c-internal-selftest.mjs
PASS 1440x900@100% / 1366x768@100% / 640x640@100% / 1440/1366/640 ×125%/150% （9 PASS）
FAIL 320x640@100% / 320x640@125% / 320x640@150% （均 noOverflow + t19bRealCsvTruth + t19bAbnormalStates；见 F-T19-03）
{ "ok": false, "nodeOk": true, "browser": "Chrome/157.0.8103.38", "total": 12, "failed": 3,
  "edge": { "platform": "linux", "available": false, "foundPaths": [] },
  "report": ".../private/t19c/report.json" }
退出码 1
# Node 层：导出哈希/回放/图表 SHA/独立快速画像复算/边界/反写死/预览转义全部 true。

$ node tests/redteam/t18c-internal-selftest.mjs
{ "ok": true, "browser": "Chrome/157.0.8103.38", "total": 12, "failed": 0, "failedCases": [] }  # 12/12，退出码 0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..203  # tests 203  # pass 203  # fail 0   退出码 0

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 55, "passed": 55, "failed": 0 } }   退出码 0

$ node tests/redteam/g1-findings-repro.mjs
{ "script": "tests/redteam/g1-findings-repro.mjs", "total": 15, "passed": 15, "failed": 0 }   退出码 0

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 130, "privacyFindings": 0, "dataSource": { "ok": true, "filesVerified": 3, "problems": [] } }
$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 130, "findings": [] }
```

## 8. 结论与边界

- **T-19A**：预览数据真值（图表 SVG/验证摘要/证据来源表）与下载 bundle/md 逐项一致；工作台与导出弹窗展示一致；导出哈希与回放语义未变；12/12 缩放案例可访问名称、键盘路径、0 外链/0 报错/0 存储、对比度全部通过。**但 F-T19-01（major）导致 2 项既有文案断言失败**。
- **T-19B**：真实 UCI CSV 独立复算摘要/统计/图表/报告一致；两次生成逐字节一致；改 CSV 同步变化；7 个边界状态与可访问名称通过；0 存储/0 外链/0 模型调用。**但 F-T19-02（major）导致 1 项既有文案断言失败；F-T19-03（major）导致 320 三档兼容案例失败；F-T19-04（minor）为统计截断披露不足**。
- **T-19C 兼容性**：1440/1366/640 全档（100%/125%/150%）通过；320@100%/125%/150% 均因快速画像弹窗内部裁切失败（F-T19-03）；Edge 环境不可用如实记录，未编造；未收到负责人本地 Edge 验证结果。
- **Findings 汇总**：**0 blocker / 3 major（F-T19-01/02/03）/ 1 minor（F-T19-04）**；在修复并复验前，红队侧不通过，不建议合并 PR #57/#58 或标记 G1 签核。
- **口径**：本报告为**内部自测（非真人测试）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；未做读屏器/真人验收；自动检查通过不等于用户可用或无障碍合规。

## 9. 最终复验 R2（PR #58 head `25e83c7` · F-T19-01–04 关闭 verified）

### 9.1 被测对象与工程修复只读核对

- 被测 head：`25e83c7bbc9455e06401ad3c573a3537af65afc4`（父 `26904e4`）；release **661,174 bytes / `037ae2525e03e694c0314e0185ed9e672512f970c4995e4c89c5828ab72a1697`**（`build.mjs` 重建一致）。红队分支已 rebase 到 `25e83c7`（相对 `25e83c7` 仅改 `tests/redteam/` 与 `docs/qa/`，产品代码 0 改动）。
- 设计走查 `26904e4` 同时调整了预览/快速画像结构与文案（可见文案中文化、原始枚举/技术字段收入折叠 `.tech-details`、无 figcaption 重复、来源表响应式卡片、数值列全量展示、图片不缩放+横向滚动、焦点移至结果标题）；`25e83c7` 追加可见文本枚举本地化、快速画像结果表格 `.stat-table-wrap` 可滚动区域、按钮换行与 320 冒烟。
- 红队脚本更新（保持 386 项、未删改/未弱化断言）：
  - `g1-ui-chrome.redteam.mjs`：release 断言更新为 `661174 / 037ae252…1697`；受设计走查影响的选择器改为定位正确 `.tech-details`（导出/画像根技术详情，原断言 `schemaVersion/RunBundle/路由 local_profile/user_provided` 保持）；320 导出弹窗 Toast 按新设计契约由 `top 84px` 更新为 `top 4px` 并**加强**断言 `role=status/live=polite`、`modalOverlap=0`、矩形在视口内；新增 7 项 `T19A.*`/`T19B.*` 适配新结构（预览无 figcaption 时校验图表 SVG 真值/ARIA/技术详情、中文标签、折叠区保留原始枚举、无可见内部枚举、来源表逐行真值、表格滚动容器可访问属性、16 数值列全保留、报告无 `user_provided` 等）。
  - `t19c-internal-selftest.mjs`：独立期望更新为 16 个数值列全量、中文标签映射、`.stat-table-wrap` 可访问滚动区域；裁切检测改为“元素内容溢出且被 `overflow hidden/clip` 祖先裁切或超出视口”，滚动容器 `overflow auto/scroll` 内可滚动内容不计裁切（同时仍校验 320 弹窗 `modalOverflowX=0`、文档/主体溢出 0、统计表滚动容器 `scrollW > clientW`）。

### 9.2 F-T19-01–04 关闭证据（真实实测）

| Finding | 最终状态 | 关闭证据（head `25e83c7`） |
|---|---|---|
| **F-T19-01**（major）T-19A 预览可见文案内部枚举 | **closed (verified)** | `dossier-preview.js` 增加中文标签映射 + `localizeEnums`，预览主内容不再出现 `accept_fix/needs_evidence/real_public/demo_corpus/blocker/major/minor/...`，原始枚举/字段仅在默认折叠 `.tech-details`；`g1`：`A.export-modal-integrity`、`C.wg106-320-export-modal…`、`T19A.browser-export-preview…`（`noVisibleInternalEnums=true`, `visibleHits=[]`, `techPreservesRaw=true`）、`T19A.browser-workbench-preview…` 全 PASS；`t19c` 12/12 案例 `noVisibleEnums=true`、`techPreservesRaw=true`、`visibleHits=[]`；Node 合成预览转义/无可见枚举 PASS。 |
| **F-T19-02**（major）T-19B 可见 `user_provided` | **closed (verified)** | `quick-profile.js` 可见来源/类别改为“用户提供”，移除 `.dp-meta`，SVG/报告不含 `user_provided`/`dataCategory`；`g1`：既有 `T15.quick-profile-result-truth-isolation-no-runtime` PASS（`hits=[]`）、`T19B.browser-quick-profile-truth-charts-summary-report` PASS（`visibleForbidden=[]`、报告无 `user_provided`）；`t19c` 12/12 案例 `t19bNoEnumLeak=true`（extras/局部可见/SVG/报告 0 泄漏，折叠技术详情仍含 `原始类别 user_provided`）。 |
| **F-T19-03**（major）320 快速画像弹窗裁切 | **closed (verified)** | `app.js` 将字段概览/描述统计表包裹 `.stat-table-wrap`（`tabindex=0 role=region aria-label="…（可横向滚动）"`），CSS `overflow-x:auto`/表格 `width:max-content`；`.qp-actions .btn` 允许换行；`t19c` **320×640@100%/125%/150% 全部 PASS**：`modalOverflowX=0`、`clipped=[]`、2 个 `.stat-table-wrap` 均 `overflowX=auto/focusable/fits`，描述统计表 `scrollW 283 > clientW`（100%: 283/236；125%: 283/172；150%: 283/129），字段概览表在 125%/150% 亦可滚动（235/172、235/129），异常状态（单行/无数字段/全缺失）无裁切；`g1` `T19A.browser-320-preview-accessible-responsive-keyboard`、`T15.320-quick-result-no-overflow-no-runtime-local-only`、`C.wg107-320…` 全 PASS。320@150% `.dp-grid` 内容盒溢出 11px 仅落入 `.local-result` 内边距区域，实测 `gridRight=171 === localContentRight=171` 且 `localRight=184`、`modalRight=197`（`fitsLocalBox=true/fitsModal=true`，无裁切/无滚动），不构成裁切缺陷（记录为观察）。 |
| **F-T19-04**（minor）数值列 >8 静默截断 | **closed (verified)** | `quick-profile.js:363` 取消 `.slice(0,8)`；真实 UCI CSV 16 个数值列 `age,Medu,Fedu,traveltime,studytime,failures,famrel,freetime,goout,Dalc,Walc,health,absences,G1,G2,G3` 全部保留：Node `stats.length=16`、均值图 `fields.length=16`；`t19c` 12/12 案例 `t19bAll16Numeric=true`（UI 描述统计表 16 行、均值图 SVG/rpt 含 G3/absences/G1、报告 16 行全匹配独立复算）；`quick-profile` 单测 `t19c-redteam-fixes` 通过。 |

### 9.3 最终实测命令与输出（`25e83c7`，Chrome 157.0.8103.38 / Node 22.23.4）

```text
$ sha256sum release/study-agent.html && stat -c '%s' release/study-agent.html
037ae2525e03e694c0314e0185ed9e672512f970c4995e4c89c5828ab72a1697  release/study-agent.html
661174

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 386, "passed": 386, "failed": 0, "failedIds": [] } }
退出码 0
# 既有 379 项（含 3 项原失败断言，现全 PASS）+ 7 项 T19A.*/T19B.* 全 PASS；
# 0 console/page/log 错误、0 外链、0 存储写入。

$ node tests/redteam/t19c-internal-selftest.mjs
PASS 1440x900@100% / 1366x768@100% / 640x640@100% / 320x640@100% /
     1440/1366/640/320 ×125%/150% （12/12 PASS）
{ "ok": true, "nodeOk": true, "browser": "Chrome/157.0.8103.38",
  "total": 12, "failed": 0, "failedCases": [],
  "edge": { "platform": "linux", "available": false, "foundPaths": [] } }
退出码 0
# 12/12：0 外链/0 报错/0 存储/0 模型网络调用/对比度 0 违规（最低 5.20:1）/四态溢出 0；
# T19A 键盘+AX 名称+真值一致 12/12；T19B 真实 UCI 独立复算/16 列/两次报告逐字节一致/反写死/7 边界状态 12/12。

$ node tests/redteam/t18c-internal-selftest.mjs
{ "ok": true, "browser": "Chrome/157.0.8103.38", "total": 12, "failed": 0, "failedCases": [] }  # 12/12，退出码 0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..213  # tests 213  # pass 213  # fail 0   退出码 0

$ node scripts/release_smoke.mjs
{ "ok": true, "summary": { "total": 58, "passed": 58, "failed": 0 } }   退出码 0

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 132, "privacyFindings": 0, "dataSource": { "ok": true, "filesVerified": 3, "problems": [] } }
$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 132, "findings": [] }

$ node scripts/build.mjs --out /tmp/t19c-rebuild2.html
{ "ok": true, "bytes": 661174, "sha256": "037ae2525e03e694c0314e0185ed9e672512f970c4995e4c89c5828ab72a1697" }
# 与提交 release 一致；T-19A 固定时钟导出哈希/回放（47810/1820cdd3…、316947/7e11273e…、fnv1a64:234503a14f7c39b1、consistent/差异 0）保持未变。
```

### 9.4 最终结论与边界

- **Findings 状态**：F-T19-01/02/03/04 全部 **关闭（verified）**；**最终 0 blocker / 0 major / 0 minor 开放**。
- **红队结论**：红队侧通过，可进入负责人合并/签核流程（PR #57/#58 与红队复验分支）；红队不代替负责人签核 G1 Gate。
- **范围与口径**：本报告及本轮验证为**内部自测（非真人测试）**；未做读屏器/真人验收；CDP 缩放模拟不等同 OS/读屏器/真机；**Edge 本环境不可用**，未运行、未编造，负责人本地 Edge 结果未提供（若提供须按来源另行登记）；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动检查通过不等于用户可用或无障碍合规。
