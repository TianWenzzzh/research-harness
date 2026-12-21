# T-90 · 截图清单（证据与主张交叉定位走查）

> 配套规格：[t-90-evidence-crosslink.md](t-90-evidence-crosslink.md)  
> 日期：2026-12-21；基线 `main` `297d918`（`origin/main` 已 fetch 核对一致）  
> 性质：内部设计走查截图（真实 Chrome 157.0.8103.38 headless + CDP；本地 `server/app.js` fixture；**不是真人测试，不是真实外网检索/模型结果**）  
> 口径：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 = **0/0**；未做真人测试；不编造用户、Session、截图或数据。

## 1. 位置与生成方式

- 截图目录（绝对路径前缀）：`/workspace/research-harness-08uog106/private/t-90/shots/`
- 共 **41 张真实 PNG**（`Page.captureScreenshot` 原始输出，未合成、未裁剪、未修图）；`private/` 已在 `.gitignore` 中，不提交仓库。
- 元数据：`/workspace/research-harness-08uog106/private/t-90/manifest.json`（每张图的状态、视口、DOM 探针与真实快照）。
- 脚本：`/workspace/research-harness-08uog106/private/t-90/capture.mjs`（只读产品代码；不修改仓库文件）。
- 运行结果：41 张 PNG；`consoleErrors=0`、`pageExceptions=0`。
- 运行条件：每个视口独立临时 `DATA_DIR` + 独立 app 实例；流程为 入口 → 工作区空态 → 发起运行 → 等待人工闸门 → 主张/审稿/决定 → 打开证据页签 → 提交 3 个决定（写理由覆盖 / 手动改写 / 接受修改）→ 完成 → 导出 3 个文件。
- 证据来源：本地 fixture（OpenAlex / Crossref / arXiv / 模型 SSE 均为本地桩；不访问真实外网与模型）；真实快照中的证据卡 3 张、主张 10 条、阻断发现 3 条、决定 3 条（详见规格 §1、§3.1）。

## 2. 截图索引（41 张）

> 以下文件名均相对于 `/workspace/research-harness-08uog106/private/t-90/shots/`；`{vp}` 为 `1440x900` / `1024x768` / `320x640`。

### 2.1 1440×900（14 张）

| # | 文件 | 状态 / 说明 |
|---|---|---|
| 1 | `wb-evidence-empty-1440x900.png` | 空工作区 · 工作台证据页签（无证据卡；无搜索/筛选工具栏） |
| 2 | `wb-artifacts-empty-1440x900.png` | 空工作区 · 工作台产物页签（尚未导出） |
| 3 | `gate-top-1440x900.png` | 等待人工闸门 · 顶部（进度、证据入口、模型建议） |
| 4 | `gate-1440x900.png` | 等待人工闸门 · 闸门三栏（主张 / 审稿 / 决定） |
| 5 | `review-1440x900.png` | 等待人工闸门 · 审稿发现（折叠默认展开） |
| 6 | `claims-1440x900.png` | 等待人工闸门 · 主张与证据（含 `引用：ev-…` 纯文本） |
| 7 | `decision-1440x900.png` | 等待人工闸门 · 你的决定（待处理） |
| 8 | `wb-evidence-1440x900.png` | 等待人工闸门 · 打开工作台证据页签（3 张卡，无关联主张/复制引用） |
| 9 | `gate-wb-open-1440x900.png` | 等待人工闸门 · 工作台打开时闸门布局（容器查询：2 列 374 + 决定整行 760） |
| 10 | `wb-evidence-cards-1440x900.png` | 工作台证据 · 第一张证据卡（字段、DOI/URL 外链、展开摘要、技术详情） |
| 11 | `wb-evidence-nodeio-1440x900.png` | 工作台证据 · 末张证据卡 arXiv（`未提供 DOI` 降级显示） |
| 12 | `decision-records-1440x900.png` | 已完成 · 决定记录（已写理由覆盖 / 已手动改写 / 已接受修改） |
| 13 | `done-export-1440x900.png` | 已完成 · 导出与回放区（回放一致、未解决缺口、导出按钮） |
| 14 | `wb-artifacts-1440x900.png` | 导出完成 · 工作台产物页签（3 个文件 + 字节/sha256 短哈希） |

### 2.2 1024×768（14 张）

| # | 文件 | 状态 / 说明 |
|---|---|---|
| 15 | `wb-evidence-empty-1024x768.png` | 空工作区 · 工作台证据页签（工作台打开后顶栏溢出 216px、标题宽 0 —— C-01） |
| 16 | `wb-artifacts-empty-1024x768.png` | 空工作区 · 工作台产物页签 |
| 17 | `gate-top-1024x768.png` | 等待人工闸门 · 顶部 |
| 18 | `gate-1024x768.png` | 等待人工闸门 · 闸门三栏（工作台关闭：2 列 340 + 决定整行 692） |
| 19 | `review-1024x768.png` | 等待人工闸门 · 审稿发现（折叠默认展开） |
| 20 | `claims-1024x768.png` | 等待人工闸门 · 主张与证据 |
| 21 | `decision-1024x768.png` | 等待人工闸门 · 你的决定（待处理） |
| 22 | `wb-evidence-1024x768.png` | 等待人工闸门 · 打开工作台证据页签（顶栏重叠/溢出 292px、步骤名单字、标题宽 0 —— C-01） |
| 23 | `gate-wb-open-1024x768.png` | 等待人工闸门 · 工作台打开时闸门布局（两列各 166px + 决定整行 344px —— C-01） |
| 24 | `wb-evidence-cards-1024x768.png` | 工作台证据 · 第一张证据卡 |
| 25 | `wb-evidence-nodeio-1024x768.png` | 工作台证据 · 末张证据卡（无 DOI） |
| 26 | `decision-records-1024x768.png` | 已完成 · 决定记录 |
| 27 | `done-export-1024x768.png` | 已完成 · 导出与回放区 |
| 28 | `wb-artifacts-1024x768.png` | 导出完成 · 工作台产物页签（3 个文件） |

### 2.3 320×640（13 张）

| # | 文件 | 状态 / 说明 |
|---|---|---|
| 29 | `wb-evidence-empty-320x640.png` | 空工作区 · 工作台证据页签（抽屉打开 + 遮罩；焦点 `btnWbClose`） |
| 30 | `wb-artifacts-empty-320x640.png` | 空工作区 · 工作台产物页签（抽屉） |
| 31 | `gate-top-320x640.png` | 等待人工闸门 · 顶部（顶栏 3 行 + 阶段轨 + Composer） |
| 32 | `gate-320x640.png` | 等待人工闸门 · 闸门三栏（**主内容 `#main` 可见高度 0px —— C-02**，仅见顶栏/阶段轨/Composer） |
| 33 | `review-320x640.png` | 等待人工闸门 · 审稿发现（已展开；受 C-02 限制，主内容不可见） |
| 34 | `claims-320x640.png` | 等待人工闸门 · 主张与证据（已展开；受 C-02 限制，主内容不可见） |
| 35 | `decision-320x640.png` | 等待人工闸门 · 你的决定（待处理；受 C-02 限制，主内容不可见） |
| 36 | `wb-evidence-320x640.png` | 等待人工闸门 · 打开工作台证据页签（抽屉 294.4px + 遮罩；焦点 `btnWbClose`） |
| 37 | `wb-evidence-cards-320x640.png` | 工作台证据 · 第一张证据卡（抽屉内） |
| 38 | `wb-evidence-nodeio-320x640.png` | 工作台证据 · 末张证据卡 arXiv（`未提供 DOI`） |
| 39 | `decision-records-320x640.png` | 已完成 · 决定记录（受 C-02 限制，主内容不可见） |
| 40 | `done-export-320x640.png` | 已完成 · 导出与回放区（受 C-02 限制，主内容不可见） |
| 41 | `wb-artifacts-320x640.png` | 导出完成 · 工作台产物页签（抽屉内 3 个文件） |

## 3. 关键实测指标（来自 `manifest.json`）

| 视口 | 状态 | 指标 |
|---|---|---|
| 1440×900 | 工作台打开 · 证据 | `wb=348px`；`center=848px`；`topbar overflow=0`；`titleW=105.8px`（无 `title` 属性）；`#wbPanel scrollHeight=1101 / clientHeight=816`；3 张卡；`paneSearch=false`；`copyButtons=0` |
| 1440×900 | 工作台打开 · 闸门 | 2 列 `374px + 374px` + 决定整行 `760px`；`docOverflow=0` |
| 1024×768 | 工作台关闭 · 闸门 | 2 列 `340px + 340px` + 决定整行 `692px`；`titleW=37.8px` |
| 1024×768 | 工作台打开 · 证据/闸门 | `center=432px`；`topbar scrollWidth 724 / clientWidth 432`（溢出 **292px**）；`titleW=0`；步骤名宽 `26.3px`；闸门两列各 `166px` + 决定 `344px`（C-01） |
| 320×640 | 等待闸门 | `#main rectH=0 / clientH=0 / scrollH=2811`；`mainAtDecision.scrollTop=4445`（内容存在但不可见 —— C-02） |
| 320×640 | 工作台抽屉打开 · 证据 | `wb=294.4px`；`scrim.show=true`；`#center inert=true`；`#workbench` 非 inert；焦点 `btnWbClose`（在抽屉内）；`docOverflow=0`；`panel scrollHeight=1154 / clientHeight=556` |
| 320×640 | 关闭抽屉（Esc / 遮罩 / 关闭按钮） | 焦点回 `btnWbToggle`；`#workbench inert=true`；`#center` 非 inert；`scrim.show=false` |
| 320×640 | 抽屉内 Tab 采样 | `btnWbClose` → `wbTabEvidence` → `A:打开 DOI ↗` → `A:https://exam…` → `SUMMARY:技术详情…` → …（全部在抽屉内） |
| 全部 | 截图脚本 | 41 张；`consoleErrors=0`；`pageExceptions=0` |

## 4. 未覆盖 / 不能从截图证明的项

- 本组截图是**现状走查**，T-90 规格中的交叉跳转、高亮、复制引用、搜索/筛选尚未实现，截图里**不存在**这些控件；实现后需另拍 `cloud-crosslink-*` 截图并登记到 `private/`。
- 长标题（>120 字）与多证据（6 张卡）未在真实 fixture 中出现，未伪造截图；规格要求由合成单测覆盖，不写成真实数据。
- 320×640 的闸门内容因 C-02（`#main` 0px）无法在截图中展示；仅 `wb-evidence-*` / `wb-artifacts-*` 抽屉态可见真实卡片。C-02 修复后需在 320×640 复拍闸门与交叉跳转。
- 截图未覆盖真实外网/模型返回、真实剪贴板权限、真实辅助技术；不构成真人测试、无障碍认证或辅助技术实测结论。
