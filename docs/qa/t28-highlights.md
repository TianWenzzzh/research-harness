# T-28B 亮点与体验自动化基线（预期红）

> 日期：2026-12-20  
> 口径：**内部自动化走查（非真人测试；非真实读屏器 NVDA/VoiceOver/JAWS/TalkBack 人工走查；非真实语音播报实测）**；不构成「读屏器验收通过」「无障碍合规」或「用户可用」证明。  
> 基线：main **`8744e51`**；release `release/study-agent.html` **691,985 B / SHA-256 `de26d17fb49793638fad48635c8a2535196d067dca7e51965496c865a582ec65`**。  
> 分支：`test/t-28b-highlights`（基于 `8744e51`）；仅新增 `tests/redteam/t28a-highlight-selftest.mjs` 与本文档；**未改产品代码、`scripts/`、`release/`，未改既有红队脚本/断言**。  
> 状态：**T-28D 最终复验完成 → GO**（工程 PR #87 head **`18e9cae`**，release **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**；`t28a` **21/21、exit 0**；`g1` **386/386**；详见 §5）。  
> 口径：**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 保持 0/0**；Edge 仅负责人本机记录，团队环境未运行 Edge。

## 1. 回填清单

| 文件 | 变更 | 说明 |
|---|---|---|
| `tests/redteam/t28a-highlight-selftest.mjs` | 新增 | 真实 Chrome/CDP（支持 `CHROME_BIN`）；5 视口 `1440×900 / 1024×768 / 768×1024 / 320×720 / 320×640`；输出 `private/t28a/report.json`；P0/P1 失败退出 1，P2/观察项记录可退出 0；只读 `release/study-agent.html` 与 `src/data` 真实 UCI CSV |
| `docs/qa/t28-highlights.md` | 新增 | 本文件：回填清单、断言口径、先红基线实测/预期红、验收断言、最终复验结论占位、限制 |

> 既有脚本 g1/t26a/t24a/t22a/t21a/t19c/t20b：main `8744e51` 已同步 release 常量 `691985 / de26d17f…ec65`，**本轮未改任何既有脚本/断言**。

## 2. 断言口径（T-28B 基线先断言；未改断言求绿）

| # | 检查项 | 口径 | 门控 | 基线预期 |
|---|---|---|---|---|
| 1 | `gateFirstAction320Ok` | 320×720 / 320×640 首动作距离 **≤1,200px** | P1 | **红**（当前 1,231.55） |
| 2 | `gate1024ColsOk` | 1024×768 三栏每栏 **≥260px**、无裁切/溢出/重叠、1024 首动作 **≤308px**（基线 306.75 不回归） | P1 | **红**（当前 224.66/224.67/224.67） |
| 2b | `gate1440ColsUnchangedOk` | 1440×900 三栏不变：3 栏 362–365px、gap 12px/margin-top 12px、首动作 ≤280px、无裁切/溢出/重叠 | P1 | 绿（当前 363.33×3、278.16） |
| 3 | `exportPreviewToggleOk` | 导出弹窗 `#btnTogglePreview` 在 **4 设计视口**（1440/1024/768/320×720）无需滚动即见可点（`modal-body scrollTop=0`、在弹窗/视口/内容区内、hit-test 命中）；`aria-expanded=false→true→false`、`aria-controls=exportPreviewBox`；Tab 顺序在页脚下载按钮前到达开关；展开后预览可见且 >1,000 字符 | P1 | **红**（当前开关在预览末尾，`topFromModal` 3,408.95–5,958.17） |
| 4 | `quickCloseSticky320Ok` | 320×720 / 320×640 快速画像结果态 `#btnCloseNew` 在结果态与滚动后均 sticky 可见可点（在弹窗/视口内、hit-test 命中、无页面横向溢出） | P1 | **红**（当前 `modal.scrollTop=325`，关闭按钮 top −248） |
| 4b | `quickFocusReturnOk` | 点击关闭与 Esc 后弹窗 hidden、焦点回 `#btnQuickProfile`、`#app` inert/aria 恢复 | P1 | 绿 |
| 5 | 观察 `O-T28-01` | 桌面动作/表单按钮实测 28px；T-28A 定稿 32–36px 或热区后再转门控 | **不门控** | 记录（1440/1024/768 = 28px；320 = 40px） |
| 6a | `highlightsNoNewControlsOk` | 亮点不新增按钮/入口/路由：`[data-entry]` 仍为 2 个既有入口；`[data-route-action]` 仍为 3 个既有动作；`#app button` 数 ≤ 基线（初始 22 / 路由 23） | P1 | 绿 |
| 6b | `highlightsNoExternalOk` | 0 外链资源、0 外部请求、链接均为页内锚点 | P1 | 绿 |
| 6c | `highlights320FirstScreenNoNewScrollOk` | 320×720 / 320×640 首屏不新增滚动：`#stream.scrollTop=0`、标题/双入口/边界句在 stream 内、边界句 `scrollHeight===clientHeight` 且余量 ≥7px、无横向溢出 | P1 | 绿 |
| 6d | `highlightsRealDataOnlyOk` | 无外链数据源；导出预览含真实数据标记（`395` + UCI/student/CC-BY-4.0）；若存在亮点容器（`[data-highlight]/[data-highlights]/#highlights/.highlights/.highlight-card`）则其数字须出现在现有真实 bundle 预览文本中 | P1 | 绿（当前亮点容器 0） |
| 7a | `noOverflowClipOk` | 5 视口 × 9 状态（initial/route/gate/form/export/exportExpanded/quick/quickScrolled/global）0 横向溢出、0 裁切 | P1 | 绿 |
| 7b | `noOverlapOk` | 首屏元素、闸门列/动作按钮、导出弹窗按钮无重叠 | P1 | 绿 |
| 7c | `typographyOk` | 可见文本字号在允许档位（7.5/11/12/13/14/16/18/27） | P1 | 绿 |
| 7d | `zeroErrorsExternalOk` | 0 console/page/log 错误、0 外部请求 | P1 | 绿 |
| — | `releaseConstantMatches` | release 字节/SHA-256 与基线一致 | P1 | 绿 |

> 观察项（不门控）：`O-T28-02` 320×640 导出预览开关（4 视口口径外，仅记录）；`O-T28-03` 亮点具体联动/矩阵/目录断言待 T-28A 定稿后补充。

## 3. 先红基线（main `8744e51` 实测）

### 3.1 实际结果

```text
$ node tests/redteam/t28a-highlight-selftest.mjs --report private/t28a/report.json
EXIT:1
CHROME 1440x900 / 1024x768 / 768x1024 / 320x720 / 320x640 done
checksPassed 11/15
failedChecks [
  "gateFirstAction320Ok",
  "gate1024ColsOk",
  "exportPreviewToggleOk",
  "quickCloseSticky320Ok"
]
gating { openP0: 0, openP1: 4, openP2: 0, openP0P1: 4 }
observations [
  O-T28-01 desktop-action-form-button-size (28px @1440/1024/768; 40px @320)
  O-T28-02 export-preview-toggle-320x640 (inViewport=false, topFromModal=5958.17)
  O-T28-03 highlights-specific-assertions-pending (containers=0)
]
findings [F-T28-01..04，均 P1]

$ node tests/redteam/g1-ui-chrome.redteam.mjs
EXIT:0  summary { total: 386, passed: 386, failed: 0 }

$ node tests/redteam/t26a-experience-selftest.mjs --report private/t26a/report.json
EXIT:0  checksPassed 26/26; failedChecks []; openP0/P1/P2 = 0/0/0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 260  # pass 260  # fail 0

$ node scripts/check.mjs / node scripts/privacy_scan.mjs
# 本分支 163 文件 0 命中（main 8744e51 单独 161 文件 0 命中；+ t28a + 本文档 = 163）
```

### 3.2 预期红（逐项实际值 / 失败原因）

| 预期红项 | 实际值（`8744e51`） | 失败原因 | 门控 |
|---|---|---|---|
| **F-T28-01** 320 首动作 >1,200px | 320×720 与 320×640 均 **1,231.55px**（超 31.55px） | `src/ui/styles.css` ≤420 闸门间距/前置信息；T-27C 后仍为 1,232 | **P1** |
| **F-T28-02** 1024×768 三栏 <260px | 三栏 **224.66 / 224.67 / 224.67px**（超窄 35.3px）；1024 首动作 306.75；无裁切/溢出/重叠 | `src/ui/styles.css` 1024–1279 仍为 348px 侧栏 + 流内边距导致 `#gateCard` 764px；F-T24-04/F-T26-09 旧记录项 | **P1** |
| **F-T28-03** 导出预览开关需滚到末尾 | `topFromModal`：1440 **3,408.95**、1024 **3,408.95**、768 **3,404.95**、320×720 **5,958.17**；`inViewport/inModal/inBody/hitSelf` 全 false；`modal-body` 最大滚动 2,702/2,834/2,570/5,552 | `src/ui/app.js:2881-2883` 开关在档案预览（图表/验证摘要/来源表）之后；F-T24-06/F-T26-08 旧记录项 | **P1** |
| **F-T28-04** 320 快速画像关闭按钮滚出 | 结果态 `modal.scrollTop=325`，`#btnCloseNew` top **−248 / bottom −220**（320×720 与 320×640 同）；滚动到中部（scrollTop 2,366 / 2,406）后 top −2,289 / −2,329 | `src/ui/styles.css` `#newModal .modal` 整体滚动、`.modal-head` 非 sticky；F-T26-11 旧记录项 | **P1** |

> 除上述 4 项外，t28a 其余 11 项在 5 视口均通过（见 §3.3）；**未改断言求绿**。

### 3.3 已通过基线证据（`8744e51`）

- **1440 三栏不变**：三栏 `363.33 / 363.33 / 363.34px`、gap `12px`、margin-top `12px`、首动作 **278.16px**、无重叠/溢出/裁切。
- **768 首动作**：**1,382.27px**（不在本次新门控范围，旧 t26a 门控保持通过）。
- **320 首屏**：320×720 边界句 `scrollHeight=57=clientHeight=57`、余量 **87.4px**；320×640 `57=57`、余量 **7.4px**；`scrollTop=0`、标题/双入口/边界句均在 stream 内、无横向溢出。
- **导出预览行为（视觉位置除外）**：初始 `aria-expanded=false`、`aria-controls=exportPreviewBox` 且目标存在；从 `#btnCloseModal` 起 Tab 第 6 步到达 `#btnTogglePreview`（早于页脚下载按钮）；点击展开 `aria-expanded=true`、`#exportPreviewBox` 可见、预览 34,903 字符含 `395` 与 UCI/CC-BY-4.0 真实标记；再次点击收起 `aria-expanded=false`、`hidden=true`；Esc 关闭焦点回 `#btnRun`（重新运行），`#app` inert/aria 恢复。
- **快速画像焦点返回**：点击 `#btnCloseNew` 与 Esc 均 `modalHidden=true`、焦点回 `#btnQuickProfile`、`#app` inert=false / aria-hidden=null（5 视口一致）。
- **亮点通用不变量**：`[data-entry]` 仍为 `btnQuickProfile:quick-profile`、`btnLoadDemo:builtin-demo`；`#app button` 初始 22 / 路由后 23；路由动作仍为 `use-demo / open-quick-profile / focus-input`；链接仅页内 `#stream`；外链资源/请求 0；亮点容器 0。
- **全局扫描**：5 视口 × 9 状态横向溢出 0、裁切 0、字号越界 0、重叠 0、console/page/log 错误 0、外部请求 0。
- **观察项**：桌面动作/表单按钮 1440/1024/768 均 **28px**（320 为 40px）；320×640 导出预览开关 `topFromModal=5,958.17`、不可见（4 视口口径外，记录不门控）。

### 3.4 基线说明

- t28a 基线预期红 4 项（P1×4）为设计内结果；`g1` 386/386、`t26a` 26/26、Node 260/260、check/privacy 0 命中。
- 本轮未改既有红队脚本与产品代码；`docs/qa/t27-spec-sync.md` 的 T-27D 最终状态不变。

## 4. 验收断言（工程 PR head 后增量复验用）

- `t28a`：**21/21、exit 0、P0=0 / P1=0**（T-28D 扩展：基线 15 项 + 亮点 A/B/C、resize、按钮尺寸、对比度；详见 §5）；4 项预期红关闭：
  - 320 首动作 **≤1,200px**；
  - 1024 三栏 **≥260px** 且无裁切/溢出/重叠、1024 首动作 ≤308px；
  - 导出预览开关在 1440/1024/768/320×720 无需滚动可见可点、aria/焦点顺序/展开收起保持；
  - 320×720/320×640 快速画像结果态关闭按钮 sticky 可见可点，Esc/焦点返回/滚动不回归。
- 1440 三栏不变（362–365px、gap 12px、首动作 ≤280px）；768 首动作 ≤1,400px；320×640/720 边界句 57=57、余量 ≥7px。
- 亮点通用不变量保持：无新增按钮/入口/路由、0 外链、320 首屏不新增滚动、展示数据仅来自现有真实 bundle；T-28A 定稿后再补具体联动/矩阵/目录断言。
- 旧脚本不退化：g1 386/386、t26a 26/26、Node、smoke、check/privacy 0 命中；不删改/弱化既有断言；不改产品代码/scripts/release。

## 5. 最终复验结论（T-28D，工程 PR #87 head `18e9cae`）

> 日期：2026-12-20  
> 被测：工程 T-28C PR #87 head **`18e9caed18fbe207626f55c57762955268e8b044`**；release **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**；`node scripts/build.mjs` 重建逐字节一致（699,675 B / `39c4d3fc…13ba`）。  
> 说明：该 head 含 cherry-pick 的 `design/t-28-spec` 5 个 `design/` 文件（作者 product-design，内容未改；为 tokens 1.7.0 单测通过）；工程改动仅在 `src/`、`tests/unit/`、`scripts/`、`release/`。  
> 红队分支：`test/t-28d-highlights-final`（基于 `18e9cae`；含 T-28B 基线提交 + T-28D 最终复验提交）；仅改 `tests/redteam/` 与 `docs/qa/`；**未改产品代码、`scripts/`、`release/`**。  
> 工程落地：① 320 闸门压缩（首动作 **1,169.98px** ≤1,200/目标 ≤1,180）② 1024–1199 两栏 + 决定区整行置顶（DOM `decision→claim→review`、kicker 隐藏、跨断点重渲染）③ 导出预览开关上移到弹窗顶部 + `#exportReview` 复核清单 ④ 320 快速画像 sticky 头部 + 结果滚动偏移 ⑤ ≥421 `.btn.sm` 32px ⑥ 亮点 A `#welcomeExample`、B `#evMatrix`、C `#exportReview`。

### 5.1 断言落地与旧脚本同步（不删改/不弱化）

- **t28a 扩展为 21 项门控检查**：
  - 保留/收紧：`gateFirstAction320Ok`（≤1,200）、`gate1024ColsOk`（两栏+决定整行、每栏 ≥260、首动作 ≤308、无裁切/溢出/重叠）、`gate1440ColsUnchangedOk`（顺序/宽度/gap/首动作不变）、`exportPreviewToggleOk`（4 设计视口）、`quickCloseSticky320Ok`（结果/中部/滚到底 + 标题不被遮挡）、`quickFocusReturnOk`。
  - 新增：`resizeSequenceOk`（1440→1024→1100→1199→1200→1023→1024→1440）、`buttonSizesOk`（≥421 32px / ≤420 40px）、`highlightWelcomeExampleOk`（A）、`highlightEvidenceMatrixOk`（B）、`highlightExportReviewOk`（C，全接受 vs 含覆盖）、`contrast5Ok`；通用不变量与 5 视口扫描延续。
  - 亮点 B/C 用 **Node 侧同一内置 runtime 真值**（`claims[].evidenceIds`/`numberRefs`/`findings` 与全接受/含覆盖 `verificationSummary`）逐项对比页面展示，防写死。
- **旧脚本同步真实值**：
  - 7 个脚本 release 常量 → `699675 / 39c4d3fc…13ba`；导出 md/JSON 哈希常量不变（t21a/t19c/g1 通过）。
  - `g1`：`welcomeExample` 加入 welcome 子节点顺序（5 处）；桌面/1366/1440 动作与表单按钮 28→**32px**（3 处）；320 首动作阈值 1,240→**1,200**（4 处，T-28A §15.12.1）；T13 间距扫描新增仅 ≤420 闸门压缩的 2px/3px 例外（`.gate-board/.gate-col-head/.gate-claim-summary/.gate-decision-item`，范围化不放开全局）。
  - `t26a`：`gateButtonSizesOk` ≥421（1440/1024/768/640）28→**32px**，≤420 保持 40px。
  - `t24a`：`gateThreeColLayoutOk` 增加 1024–1199 两栏+决定整行判定；按钮 28→**32px**；导出预览选择器显式指向 `.dossier-preview`（避免开关上移后误选 `#exportPreview`）；320 首动作阈值 1280→1200。

### 5.2 最终复验结果

```text
$ node tests/redteam/t28a-highlight-selftest.mjs --report private/t28a/report.json
EXIT:0
checksPassed 21/21
failedChecks []
gating { openP0: 0, openP1: 0, openP2: 0, openP0P1: 0 }
findings []
observations [ O-T28-01 export-preview-toggle-320x640: inViewport=true/inModal=true/hitSelf=true/topFromModal=90.19（4 视口口径外，记录不门控） ]

$ node tests/redteam/g1-ui-chrome.redteam.mjs
EXIT:0  summary { total: 386, passed: 386, failed: 0 }

$ node tests/redteam/t26a-experience-selftest.mjs
EXIT:0  checksPassed 26/26; failedChecks []; openP0/P1/P2 = 0/0/0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 268  # pass 268  # fail 0

$ node scripts/release_smoke.mjs
EXIT:0  summary { total: 73, passed: 73, failed: 0 }

$ node scripts/check.mjs / node scripts/privacy_scan.mjs
# 本分支 167 文件 0 命中（工程 18e9cae 单独 165 文件 0 命中；+ t28a + 本文档 = 167）
```

| 脚本/检查 | 结果 |
|---|---|
| **`t28a`** | **21/21、exit 0、findings 0、P0=0 / P1=0 / P2=0** |
| **`g1`** | **386/386、exit 0** |
| **`t26a`** | **26/26、exit 0、findings 0** |
| `t24a` | **37/37、exit 0** |
| `t22a` | **48/48、exit 0** |
| `t21a` | **52/52（23 node + 28 chrome + release）、exit 0** |
| `t19c` | **12/12、exit 0**（Edge 本环境不可用，未运行/未编造） |
| `t20b` | **4/4、exit 0** |
| Node | **268/268** |
| smoke | **73/73** |
| check / privacy | 本分支 **167 文件 0 命中**（`18e9cae` 单独 165 文件 0 命中；+ t28a + 本文档 = 167） |
| build | 重建逐字节一致：699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` |

### 5.3 复核实测值（`private/t28a/report.json`，5 视口）

| 复核项 | 实测（`18e9cae`） | 结论 |
|---|---|---|
| 320 首动作 | 320×720 与 320×640 均 **1,169.98px**（≤1,200，距目标 ≤1,180 余量 10.02px） | 通过（F-T28-01 关闭） |
| 1024×768 | 决定 **698** / 主张 **343** / 审稿 **343**（每栏 ≥260）；DOM `decision→claim→review`；kicker 隐藏；首动作 **229.56px**；无裁切/溢出/重叠 | 通过（F-T28-02 关闭） |
| 1440×900 不变 | 三栏 `363.33/363.33/363.34`、gap 12px、顺序 `claim→review→decision`、首动作 **278.16px** | 通过 |
| resize 序列 | 1024/1100/1199：两栏+决定整行（698/343/343、774/381/381、873/430.5/430.5，首动作 229.56）；1200：三栏 283.33×3；1023：单列；回 1024 一致；回 1440 与初始一致 | 通过 |
| 按钮尺寸 | 1440/1024/768 动作/表单 **32px**（min-height 32px）；320 动作/表单 **40px** | 通过 |
| 导出预览开关 | `scrollTop=0` 可见可点：`topFromModal` 1440/1024 **77.14**、768 **73.14**、320×720 **90.19**；首 Tab 即达 `#btnTogglePreview`；`aria-expanded` false→true→false、`aria-controls=exportPreviewBox`；展开 34,903 字符含 `395` 真实标记 | 通过（F-T28-03 关闭） |
| 320 快速画像 | 结果态 `scrollTop=289`、关闭 top **77**（弹窗/视口内、hit）；中部与滚到底仍可见可点；结果标题 top 119.97 > sticky 头底 113；点击/Esc 焦点回 `#btnQuickProfile` | 通过（F-T28-04 关闭） |
| 亮点 A 微示例 | 文案逐字 72 字符；≥421 可见且 inStream（高 26.19）；≤420 `display:none`；welcome 可聚焦仍 2 个；边界余量 1440 126.54 / 1024 27.54 / 768 270.73 / 320×720 87.4 / 320×640 7.4，均 57=57（≥421 为 49=49）；重叠 0 | 通过 |
| 亮点 B 证据矩阵 | 默认折叠 27.39px；summary `证据矩阵（12 条主张 × 5 张证据卡）`；表头 `主张/状态/ev-001…ev-005/复算值/审稿发现`；12 行；`引用/—` 与 `claims[].evidenceIds` 完全一致（clm-011→ev-004/ev-005、复算 0、发现 1；clm-006 复算 5；clm-012 发现 2）；首列 sticky 保持；wrap 可横滚（720 > 321/343/267）；无新增按钮/链接；0 溢出/裁切 | 通过 |
| 亮点 C 导出复核清单 | 预览盒后、manifest 前且可见；8 条动态计数：全接受 `主张 12 条（有依据 9 · 证据较弱 2 · 需补证据 1）`、`人工决定 3 条（接受修改 3）`；含覆盖 `主张 12 条（有依据 8 · 证据较弱 2 · 需补证据 2）`、`人工决定 3 条（接受修改 2 · 写理由覆盖 1）`；无新增焦点停靠；Markdown 预览不含复核清单（mdHasReview=false） | 通过 |
| 5 视口全局 | 5 视口 × 11 状态：横向溢出 0、裁切 0、重叠 0、字号越界 0、对比度违规 0（最低 **5.19:1**）、console/page/log 错误 0、外部请求 0 | 通过 |

### 5.4 最终 findings 与结论

- **P0：0 开放；P1：0 开放；P2：0 开放**（T-28B 基线 4 项 P1 全部关闭：320 首动作 1,169.98px、1024 两栏 698/343/343 首动作 229.56、导出预览开关 4 视口顶部可见、320 快速画像 sticky 关闭；亮点 A/B/C 与桌面 32px 均通过）。
- 观察项（不门控）：`O-T28-01` 320×640 导出预览开关可见可点（`topFromModal=90.19`），4 视口口径外仅记录。
- **合并判断：可合（GO）** —— `t28a` 21/21、findings 0、exit 0；`g1` 386/386；t26a/t24a/t22a/t21a/t19c/t20b/Node/smoke/build 全绿；check/privacy 0 命中；未改产品代码。
- 口径不变：内部自动化（非真人测试、非真实读屏器/语音实测）；**G1 Gate 尚未签核**；结构化 5 秒/60 秒/T0-T1 保持 **0/0**；Edge 仅负责人本机记录，团队环境未运行 Edge。合并顺序与发布由负责人安排。

## 6. 限制

- 内部自动化断言与真实 Chrome 检查；非真人、非真实读屏器人工走查，不构成无障碍合规或用户可用证明。
- 仅 Chrome 157.0.8103.38（Linux 容器）；未覆盖 Edge/Firefox/Safari、真实移动设备/触屏手势、高对比度/强制色、屏幕放大、语音控制；团队环境未运行 Edge。
- T-28A 亮点设计已定稿并落地：已补 A/B/C 具体断言（微示例文案/显隐/首屏余量、证据矩阵与真实 claims 对比、导出复核清单全接受/含覆盖动态计数与哈希不变）；具体目录类断言如后续设计追加需再同步。
- 320×640 导出预览开关仅记录不门控（实测已可见可点 `topFromModal=90.19`）；320 首动作 1,169.98px 的跨字体/OS 风险见 `docs/qa/t27-spec-sync.md`（目标 ≤1,180，距上限 1,200 余量 30.02px）。
- 口径：**G1 Gate 尚未签核**；结构化 5 秒/60 秒/T0-T1 保持 0/0。
