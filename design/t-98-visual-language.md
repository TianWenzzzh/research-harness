# T-98 · 视觉语言 v3（去 AI 味）设计规格

> 任务：T-98 设计任务（视觉语言 v3 · 去 AI 味）。范围：只新增本文件 `design/t-98-visual-language.md`；不改产品代码、测试、`site/`、`release/`、`scripts/` 与历史设计文档。  
> 基线：`origin/main` = `1a4a6b972daaa394ea8a3da5b8306bd6ab16dfab`（`1a4a6b9`，T-97 #174）。任务卡写的 `5bf9f3c` 在本地仓库不存在（见 §0）。  
> 日期：2026-12-21。环境：Linux 沙箱，Node `v22.23.4`，Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`，headless + CDP）。  
> 口径：本文件是**设计规格 + 现状审计 + 方向模拟**，不是工程实现；after 截图来自 CDP 注入的私有模拟样式（`private/t-98/after-v3.css`，不入库、不改产品代码），不代表功能已实现。参考调研只借鉴公开产品页的排版/密度/组件感觉，不复制品牌资产、图标、文案。  
> 禁止口径：不做绝对化排名/效果承诺；不把自动对比度计算写成通过性结论，不把截图走查写成「辅助技术实测」，不做任何准确率/提升类宣称；真人测试仍为 **0/0**。

---

## 0. 基线核对与前置差异（先报告）

| 项 | 任务卡 | 实际 | 处理 |
|---|---|---|---|
| `origin/main` | `5bf9f3c` | `1a4a6b972daaa394ea8a3da5b8306bd6ab16dfab`（`1a4a6b9`） | `git fetch origin` 后 `git rev-parse origin/main`；`git cat-file -t 5bf9f3c` 返回 `Not a valid object name`。以实际 `1a4a6b9` 为基线；若 `5bf9f3c` 来自其他分支或未推送提交，请负责人核对后再决定是否 rebase |
| GitHub 凭据 | — | `gh auth status`：未登录任何 GitHub 主机；无 `GH_TOKEN` | 未 push、未开 PR、未跑远端 CI；本地分支 `design/t-98-visual-language`，补丁/bundle/sha256 写入共享目录 |
| 本任务改动 | 只写 `design/t-98-visual-language.md` | 仅新增该文件；`private/t-98/**` 为本地证据（`.gitignore` 已忽略，不入库） | 产品代码 / 测试 / `site/` / `release/` / 历史设计文档均未改 |
| 既有设计状态 | — | `design/c2-spec.md` v1.7.0 / `design/tokens.json` 1.7.0；T-86 已做过一轮「白底极简」；T-93～T-97 为离线 Harness / 落地页 / 状态文案 / 无障碍性能 / 终审 | 本规格不修改 `tokens.json` / `c2-spec.md` / 历史走查；实现任务再按 §7 迁移并同步测试锁 |

---

## 1. 参考调研（2026-12-21）

### 1.1 访问记录与截图

全部用真实 Chrome 157 headless/CDP 访问（桌面 `1440×900` + 移动 `390×844`），只读公开页面；截图未修图，保存在本地 `private/t-98/shots/ref/`（不入库）。

| 参考 | 访问 URL（最终跳转） | 页面标题（实测） | 截图（本地路径） | 可访问 |
|---|---|---|---|---|
| Trae | `https://www.trae.ai/` → 同址 | `TRAE - Collaborate with Intelligence` | `private/t-98/shots/ref/trae-1440x900-top.png`、`trae-1440x900-scroll.png`、`trae-390x844-top.png` | 是 |
| Qoder | `https://qoder.com/` → `https://qoder.com/zh` | `Qoder - AI 智能编程助手 \| 智能体自主开发平台` | `private/t-98/shots/ref/qoder-1440x900-top.png`、`qoder-1440x900-scroll.png`、`qoder-390x844-top.png` | 是 |
| OpenAI Codex | `https://openai.com/codex/` → `https://openai.com/zh-Hans-CN/codex/` | `Codex \| OpenAI 打造的 AI 编码助手 \| OpenAI` | `private/t-98/shots/ref/codex-1440x900-top.png`、`codex-1440x900-scroll.png`、`codex-390x844-top.png` | 是 |
| WorkBuddy | `https://www.workbuddy.ai/` → 同址 | `WorkBuddy - 日常办公的 AI Agent` | `private/t-98/shots/ref/workbuddy-1440x900-top.png`、`workbuddy-1440x900-scroll.png`、`workbuddy-390x844-top.png` | 是（含 cookie 弹层） |

机器可读统计：`private/t-98/manifests/ref-research.json`（12 张截图、每站计算样式直方图与文本摘要）。访问日期 2026-12-21；页面为营销页 + 内嵌产品界面预览，站点内容可能随时间变化，本记录只对当日快照负责。

### 1.2 实测共同模式（只提炼「感觉」）

| 维度 | Trae | Qoder | Codex | WorkBuddy | 共同点（v3 借鉴） |
|---|---|---|---|---|---|
| 顶栏高度 | header 68px | header 64px（sticky） | nav 64px | header 65px（fixed） | 顶栏 48–68px、单行、左右分组、无装饰底线 |
| 正文字号 | 16px / 14px 导航 | 14px 正文、13px 产品内 | 16px 营销、14px/13px 产品内 | 16px、13.5px 按钮 | 正文 13–16px；产品内 13–14px、辅助 12px |
| 标题字重 | 600（56px 营销标题） | 500（36/32px） | 500（64/48px） | 500（88px 营销）/ 400 | 产品界面以 500–600 为主，极少 700+ |
| 字重分布 | 400/500/600 | 400/500/600（仅 2 处 700） | 仅 400/500 | 300/400/500/600 | 400 / 500 / 600 三档足够 |
| 渐变 | 1 处（遮罩） | 6 处（局部高光/底） | 0 | 3 处（促销标签） | 产品区域不用渐变做按钮/卡片/背景 |
| 阴影 | 2 处 | 21 处（多为产品预览浮层） | 0 | 1 处 | 卡片与按钮基本无阴影；浮层才用单层中性阴影 |
| 圆角 | 几乎全 2px | 产品内 6/8/10/12px，2px 最多 | 4/8px 为主，少量 24/40 | 4/8/12px，胶囊仅导航/促销 | 产品面小圆角 6–10px；胶囊只作极少数标签，不成排出现 |
| 胶囊（pill） | 0 | 13 个（设备切换/标签） | 5 个（导航/搜索） | 7–10 个（导航/促销） | 胶囊不用于状态列、能力列、工具栏 |
| 主色 | 黑底 + 单一亮绿 CTA | 浅底 + 深绿 CTA | 黑白 + 黑/白按钮 | 白底 + 纯黑按钮 | 黑白为主色，语义色只做小面积状态 |
| 工具栏 | 左品牌/导航，右登录+下载 | 左导航，右语言/登录/下载 | 左导航，右登录/试用 | 左品牌/导航，右语言/下载/登录 | 工具栏左右分组、元素数量克制、主 CTA 唯一 |
| 产品界面密度 | 分节编号 `[00][01]`、紧凑卡片 | 侧栏任务列表 + 输入条 + 运行态标签，13px | 侧栏列表 + 单输入区，13–14px | 侧栏 + 任务流 + 文件区，12–14px | 侧栏 240–260px、行高 32–36、面板紧凑、键盘提示（⌘K/⌘N）低调 |

### 1.3 借鉴边界

- **只借鉴**：紧凑字号与密度、1px 细边框、小圆角、黑白主色、克制状态色、工具栏分组、键盘提示的弱化呈现、产品界面优先（首屏即产品而非海报）。
- **不复制**：任何品牌 logo、图标、插画、字体文件、文案、配色数值、布局像素级复刻；不引入外链字体/图片/统计（三端 CSP 与离线约束不变）。
- **不照搬营销页的例外**：参考站营销首屏仍有 56–88px 大标题、渐变与胶囊导航；这些不进入本产品（产品内标题 20–24px，见 §3.2）。

---

## 2. 现状审计（基线 `1a4a6b9`）

### 2.1 读取的文件与证据方法

- 源文件（只读）：`web/template.html`、`web/styles.css`、`src/ui/harness-template.html`、`src/ui/harness.css`、`site/index.html`；参照 `src/ui/styles.css`（legacy 共享）、`scripts/build.mjs`、`scripts/build_harness.mjs`、`scripts/build_cloud.mjs`、`release/*.html`。
- 真实 Chrome/CDP 截图：before 共 **154 张**（云端 79、离线 59、落地页 16），4 视口 `1440×900 / 1024×768 / 768×1024 / 320×640`；状态覆盖入口、闸门、工作台、导出（确认/预览）、命令面板及运行中/完成/失败/降级等。云端走查用本地 `createCloudApp` + 本地 fixture（不访问真实外网/模型）。
- 静态样式审计：`private/t-98/scripts/analyze-css.mjs` → `private/t-98/manifests/css-audit.json`（规则级统计，声明口径）。
- 浏览器 computed style 采样：`private/t-98/scripts/before-probe.mjs` → `private/t-98/manifests/before-probe.json`（1440 与 320）。
- 说明：静态声明统计与 computed style 可能不同（后置覆盖），下文同时标注，避免把已被覆盖的声明当成实际渲染。

### 2.2 Before 截图矩阵（本地路径）

根目录：`private/t-98/shots/before/{cloud,offline,landing}/`。所有文件名后缀为 `-1440x900.png`、`-1024x768.png`、`-768x1024.png`、`-320x640.png`。

| 端 | 状态 | 文件前缀（×4 视口） |
|---|---|---|
| 云端 | 入口 | `cloud-entry-*`（另有 `cloud-focus-primary-*`、`cloud-nokey-entry-*`、`cloud-key-modal-*`） |
| 云端 | 闸门 | `cloud-gate-*`、`cloud-gate-card-*`（另有 `cloud-focus-gate-*`、`cloud-running-*`、`cloud-done-*`、`cloud-failed-*`、`cloud-degrade-upstream-*`） |
| 云端 | 工作台 | `cloud-wb-evidence-*`（另有 `cloud-wb-artifacts-*`、`cloud-wb-filter-*`、`cloud-wb-copy-*`、`cloud-sidebar-drawer-*`） |
| 云端 | 导出 | `cloud-export-confirm-*`、`cloud-export-preview-*` |
| 云端 | 命令面板 | `cloud-palette-*` |
| 离线 Harness | 入口 | `offline-welcome-*`（另有 `offline-focus-welcome-*`、`offline-route-guard-*`） |
| 离线 Harness | 闸门 | `offline-gate-*`、`offline-gate-card-*`（另有 `offline-focus-gate-*`、`offline-running-*`、`offline-paused-*`、`offline-done-*`） |
| 离线 Harness | 工作台 | `offline-wb-evidence-*`（另有 `offline-wb-filter-*`、`offline-wb-copy-*`、`offline-sidebar-drawer-*`） |
| 离线 Harness | 导出 | `offline-export-modal-*`、`offline-export-preview-*` |
| 离线 Harness | 命令面板 | `offline-palette-*` |
| 落地页 | 首屏 / 整页 | `landing-*-first.png`、`landing-*-full.png`（另有 `landing-*-focus-cta.png`、`landing-*-focus-nav.png`） |

### 2.3 具体「AI 味」证据

#### A. 云端入口（用户截图指向的页面；`web/styles.css` + `web/template.html`）

| 证据 | 实测（computed，1440×900） | 静态声明（`web/styles.css`） | 观感问题 |
|---|---|---|---|
| 大圆角大留白卡片 | `.entry-card` 760×462、`border-radius:16px`、`padding: clamp(16px,3vw,28px)`、居中 | 源声明 18px + `box-shadow: 0 28px 70px rgba(24,24,27,.101)` + 伪元素两处 radial-gradient（后被覆盖为 16px/`0 1px 3px`） | 营销 hero 大卡，不是工作台起始面板 |
| 超大标题 | `.entry-card h1` **26px / 800**、`letter-spacing:-0.03em`（320 下 18px/800） | `font-size: clamp(20px,3vw,26px); font-weight:800` | 800 字重 + 大标题层级压过内容 |
| 成排 pill 状态 | `.entry-caps li` 3 个 999px 胶囊（真实检索 / 模型建议（非证据）/ 人工闸门）；`.entry-eyebrow` 10px/700 带装饰点；`.harness-env` 9.5px/700 999px 胶囊；`.harness-cmd-btn` 11px/600 999px；`.token-progress` 999px | 15 处 pill 圆角、98 个 `.chip/.badge` 类选择器规则 | 能力/环境/命令都做成胶囊，像模板化 AI 产品 |
| 彩色光晕/阴影/玻璃 | 顶栏 `rgba(255,255,255,.92)` + `backdrop-filter: blur(14px)`；`brand-mark` 带 `drop-shadow(0 0 10px …)`；入口 6 个 pill、1 个大圆角卡、4 处阴影、2 处 backdrop blur | 30 处渐变（4 radial / 26 linear）、55 处 box-shadow（5 处彩色）、4 处 backdrop-filter、16 处 ≥16px 圆角 | 白底上仍叠「光晕/毛玻璃」，与白底极简目标冲突 |
| 松散顶栏 | `.topbar` 高 55px、`flex-wrap: wrap`；右侧同时放 命令胶囊 + 环境胶囊 + 状态 chip + 额度 + 预算条 + 隐私链接 + 工作台按钮；320 下顶栏折成多行 | 顶栏 `::after` 线性渐变底线；`.quota-line` 11.5px mono | 工具栏未分组、信息密度与层级失衡 |
| 小字过多 | 入口 1440：41 个可见文本节点 <12px（最小 7.5px）；320：34 个（最小 7.5px）；`.chip` 10px/500、`.entry-eyebrow` 10px/700 | 19 处 <12px 字号声明（10.5px×19、10px×17、9.5px×10…） | 用极小号 mono 大写标签营造「技术感」 |
| 字重失衡 | `brand-name` 14px/800；入口 h1 800；按钮 600；`letter-spacing` 宽字距标签 12 处（0.10–0.16em） | 字重 700×39、800×7；无 400 声明 | 到处加粗 + 宽字距，视觉噪音大 |
| 图标/符号 | 侧栏 Agent 用单字色块（编/侦/设/析/稿/审）；云端重连横幅用 `⚠` 字符；关闭用 `×` 字符；顶栏「LOCAL · HARNESS」用发光圆点 | — | 图标语义不统一，字符/emoji 感 |

#### B. 离线 Harness（`src/ui/harness.css` + `src/ui/harness-template.html` + `src/ui/app.js` 的 `welcomeHTML`）

| 证据 | 实测（computed，1440×900） | 静态声明（`src/ui/harness.css`） | 观感问题 |
|---|---|---|---|
| 欢迎大卡 | `#welcomeCard` 820×491、`border-radius:18px`、`box-shadow: 0 28px 70px rgba(24,24,27,.118) + inset`、`background: linear-gradient(155deg,…)` + 伪元素 radial-gradient | `.welcome` 18px + 2 层阴影 + 2 处渐变 | 与云端同款「AI 大卡」 |
| 超大标题/800 字重 | `.welcome-title` 22px/800（320 下 16px/800）；`.brand-name` 14px/800；`.welcome-eyebrow` 10px/700 | 字重 700×16、800×4；`--radius:14px`、`--radius-sm:10px`、`--radius-xs:8px` | 层级靠粗黑大字撑 |
| 入口卡与机制卡嵌套 | `.welcome-entry-btn` 88px 高、12px 圆角、渐变底；`.welcome-mech` 3 张 93px 高卡片（11px 圆角、边框、底色）；`.welcome-example` 11px 示例条；`.welcome-anchor` 装饰 SVG（`filter:hue-rotate(8deg)`） | 49 处渐变（3 radial / 46 linear）、79 处 box-shadow（18 处彩色）、10 处 backdrop-filter、13 处 ≥16px 圆角、62 个 chip/badge 规则 | 卡片套卡片 + 装饰锚点 + 彩色发光点 |
| 发光状态点 | `.dot.done` `0 0 8px rgba(15,118,110,.405)`；`.harness-env i` `0 0 8px rgba(15,118,110,.72)`；`.stage.done .stage-bar` 渐变 + 发光；`.gate-rail.waiting .gr-dot` 发光 | 状态点/进度条多处 `box-shadow` 光晕 | 「AI 仪表盘」感 |
| 顶栏/输入区玻璃与重阴影 | `.topbar` `rgba(255,255,255,.72)` + `blur(14px)`；`.composer-inner` 16px 圆角 + `0 20px 52px` + `blur(12px)`；`.msg-card` 14px 圆角 + `0 12px 34px` | 4 处 backdrop-filter（topbar/progress/composer/hp） | 层层浮起，不像工作台 |
| 小字与字重 | 欢迎 1440：34 个可见文本节点 <12px（最小 7.5px）；320：29 个（最小 7px）；`.welcome-eyebrow` 10px/700、`.welcome-example` 11px、`.welcome-mech-heading` 10.5px/700 uppercase | 21 处 10px、16 处 10.5px、13 处 11px、10 处 9.5px、7 处 9.5px 以下 | 辅助信息靠极小号大写 mono 表达 |
| 320 顶栏松散 | 320×640 `.topbar` 实测高 **91px**（折行） | — | 小屏首屏被顶栏占掉过多高度 |

#### C. 落地页（`site/index.html`）

| 证据 | 实测（computed，1440×900 / 320×640） | 静态声明 | 观感问题 |
|---|---|---|---|
| 超大标题 | `#hero-title` **58px / 800**（320 下 30px/800）；`.section h2` 34px/780；`.sub` 20px | `clamp(30px,4.5vw,58px)`、`clamp(24px,3vw,34px)`；字重 600×12、650×5、700×17、750、780、800 | 营销海报字号，字重档位多达 7 种 |
| 胶囊 eyebrow/标签 | `.eyebrow` 999px 胶囊 + 圆点（11px/600）；`.mc-tag` 999px（11px/650）；`.tag` 999px（11px/600） | 15 个可见 pill 元素；9 处 999px 圆角 | 成排胶囊 + 圆点 |
| 装饰大圆角/阴影 | `.microcosm` 16px 圆角 + `0 1px 3px`；`.card` 16px 圆角 + 阴影；`.panel` 16px 圆角 + 阴影；`.mc-dots` 交通灯圆点；`--radius:16px`、`--radius-sm:12px` | 13 个 ≥16px 大圆角元素、13 处阴影、1 处 backdrop blur（顶栏） | 卡片全带圆角阴影 + 假窗口圆点 |
| 极小字号 | 1440：99 个可见文本节点 <12px（最小 8px）；320：82 个（最小 9px）；`.mc-chrome` 10px、`.mc-stages li` 10px、`.mc-agents` 10px、`.brand-badge` 8px | 10px×16、11px×9、10.5px×3、9.5px×2、8px×1 | 缩影面板靠 10px 文字塞信息 |
| 按钮偏高偏圆 | `.cta .btn` 高 48px、圆角 12px、14.5px/650（320 下 46px/13px/650） | `min-height:48px; border-radius:12px; font-weight:650` | 与产品内按钮（32–40px / 8px）不一致 |

#### D. 共性问题汇总（按严重度）

- **P1（直接造成「AI 味」）**：① 入口/欢迎的居中大卡 + 16–18px 大圆角 + 大阴影/渐变伪元素；② 标题 22–26px/800（落地页 58px/800）；③ 成排 999px 胶囊（能力、环境、命令、标签）；④ 顶栏毛玻璃 + 发光点 + 未分组；⑤ 卡片嵌套 + 装饰圆点/锚点/交通灯；⑥ 字重档位 400/500/600/650/700/750/780/800 混用；⑦ 大量 8–11.5px 极小号大写 mono 标签；⑧ 图标语义不统一（单字块、`⚠`、`×`、发光点）。
- **P2（一致性与打磨）**：① 三端 token 不一致（`--border` 有 `#E6E6EA`、`--muted` 有 `#5F5F6A`、`--radius-card` 16px vs `--radius` 14px vs 18px）；② 落地页按钮 48px/12px 与产品内 32–40px/8–9px 不一致；③ 320 顶栏折行 91px；④ 断点/触控规则分散在多个后置覆盖块。

---

## 3. 视觉语言 v3 · Token（权威值）

> 实施时以本节为唯一 token 源；`design/tokens.json` 与 `design/c2-spec.md` 的同步另开任务卡（本任务不改历史设计文档）。

### 3.1 颜色

| Token | 值 | 用途 | 约束 |
|---|---|---|---|
| `--bg` / `--surface` | `#FFFFFF` | 页面与卡片底 | 纯白，无纹理/网格/渐变 |
| `--surface-2` | `#FAFAFA` | 次级底（说明条、表头、hover 底） | 不用于正文长段 |
| `--surface-3` | `#F4F4F5` | 中性填充（禁用、选中、kbd、头像底） | — |
| `--border` | `#E4E4E7` | 1px 边框/分隔线 | 全站唯一默认边框色 |
| `--border-strong` | `#D4D4D8` | hover/强调边框 | 少量使用 |
| `--text` | `#18181B` | 主文字 | — |
| `--text-2` | `#3F3F46` | 次级文字/正文说明 | — |
| `--muted` | `#71717A` | 辅助文字（时间、元信息、placeholder） | 仅用于 `#FFFFFF` / `#FAFAFA` 底；在 `#F4F4F5` 上改用 `#52525B` |
| `--primary` | `#18181B` | 主按钮底、选中/焦点 | 白字 `#FFFFFF` |
| `--primary-hover` | `#27272A` | 主按钮 hover | — |
| `--primary-active` | `#09090B` | 主按钮 active | — |
| `--focus` | `#18181B`，`2px solid`，`outline-offset: 2px` | 键盘焦点环 | 不使用彩色焦点环/阴影焦点 |
| `--ok` / `--ok-bg` / `--ok-line` | `#0F766E` / `rgba(15,118,110,.06)` / `rgba(15,118,110,.28)` | 完成、可核验、已配置 | 仅状态小面积 |
| `--warn` / `--warn-bg` / `--warn-line` | `#92400E` / `rgba(146,64,14,.06)` / `rgba(146,64,14,.28)` | 待人工、模型建议（非证据）、注意 | 仅状态小面积 |
| `--danger` / `--danger-bg` / `--danger-line` | `#B91C1C` / `rgba(185,28,28,.06)` / `rgba(185,28,28,.28)` | 阻断、失败、危险动作 | 仅状态小面积 |
| `--disabled-bg` / `--disabled-ink` | `#F4F4F5` / `#71717A` | 禁用控件 | 不再用 `#6B6B76` |
| `--scrim` | `rgba(24,24,27,.32)` | 弹窗/抽屉遮罩 | 无模糊 |
| `--shadow-overlay` | `0 8px 24px rgba(24,24,27,.10)` | 仅弹窗/命令面板/toast | 唯一允许的阴影 |

对比度（WCAG 相对亮度公式计算，仅设计值，不等于人工验证结论）：`#18181B` on `#FFFFFF` = 17.72；`#3F3F46` on `#FFFFFF` = 10.44；`#71717A` on `#FFFFFF` = 4.83、on `#FAFAFA` = 4.63、on `#F4F4F5` = 4.40（故 `--muted` 不放在 `#F4F4F5` 上）；`#FFFFFF` on `#18181B` = 17.72；`#0F766E` on `#FFFFFF` = 5.47；`#92400E` on `#FFFFFF` = 7.09；`#B91C1C` on `#FFFFFF` = 6.47。

### 3.2 字体栈与字阶

- 字体栈：`--font-sans: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`。**不加载外链字体**；Inter 仅在系统已安装时生效，否则回退 `system-ui` / `PingFang SC`。
- 等宽：`--font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace`；仅用于 ID、哈希、键帽、代码，不用于标签标题。
- 行高：正文 `1.45`（14px 正文可用 `1.5`）；标题 `1.3`；辅助 `1.5`；代码 `1.5`。
- 字距：正文与标题 `0` 到 `-0.01em`；不使用 `0.06em` 以上宽字距（品牌角标 `0.08em` 例外）。

| 角色 | 字号 | 字重 | 行高 | 用途 |
|---|---|---|---|---|
| 标题 1 | 20px（落地页 24px；≤420 落地页 20px） | 600 | 1.3 | 入口面板标题、落地页 h1 |
| 标题 2 | 15px | 600 | 1.35 | 弹窗标题、区块标题 |
| 标题 3 | 13–14px | 600 | 1.4 | 卡片/列/工作台标题 |
| 正文 | 13px（应用）/ 14px（落地页） | 400 | 1.45–1.5 | 段落、说明、表单 |
| 辅助 | 12px | 400 / 500 | 1.5 | 元信息、时间、提示、kbd、计数、ID |
| 状态 chip | 12px | 500 | 1.5 | 真实状态/来源类别 |
| 按钮 | 13px（sm 12px） | 500 | 1.35 | 所有按钮 |
| 品牌角标 | 10px | 600 | 1 | 仅 `HARNESS` 角标（唯一 <12px 例外） |

### 3.3 字重

只允许 **400 / 500 / 600**。禁止 300、650、700、750、780、800。强调优先级：字号/颜色 > 600 字重 > 背景块；不得靠 700+ 加粗制造层级。

### 3.4 间距

基础刻度 **0 / 4 / 8 / 12 / 16 / 24**。

| 场景 | 值 |
|---|---|
| 图标与文字 | 6（按钮内）/ 8（列表内） |
| 控件内边距（按钮/输入） | 水平 12（sm 10），垂直 0（固定高） |
| 卡片/面板内边距 | 16（紧凑 12） |
| 组件间距 | 8 / 12 |
| 区块间距 | 16 / 24 |
| 页面边距 | 桌面 16–24；≤420 10–14 |
| 落地页区块上下 | 40（原 76） |

禁止用 6/10/14/18/20/28/32 作为布局间距（圆角、图标尺寸、状态点除外）。

### 3.5 圆角

| Token | 值 | 用途 |
|---|---|---|
| `--radius-sm` | 6px | 按钮、chip/badge、kbd、内嵌小控件、列表项 hover |
| `--radius-md` | 8px | 输入/选择、列表项、内嵌卡片、提示条、命令项 |
| `--radius-lg` | 10px | 卡片、入口面板、弹窗、命令面板、工作台容器、落地页卡片 |
| 状态点 | 50%（6px 圆） | 仅状态点 |
| 进度条 | 2px | 仅 4px 高进度条 |

禁止 ≥12px 的装饰性大圆角与 999px 胶囊（`HARNESS` 角标 4px 属品牌例外）。圆角不随视口放大。

> T-98.1 复核回写：按钮圆角保留 **6px**（三端实现与规格统一，不再改 8px）；输入/选择/内嵌卡片/提示条/命令项仍为 8px。

### 3.6 边框、阴影与层级

- 所有卡片/面板/输入/按钮：`1px solid #E4E4E7`；悬停可点卡片 `#D4D4D8`；选中/焦点 `#18181B`。
- 卡片、按钮、输入、顶栏、侧栏、页签、进度条：**无阴影**（`box-shadow: none`），不用内阴影做按下态（按下态用底色加深）。
- 仅弹窗、命令面板、toast 允许单层中性阴影 `0 8px 24px rgba(24,24,27,.10)`；遮罩 `rgba(24,24,27,.32)`，**无模糊**。
- 层级顺序：背景 `#FFFFFF` → 次级底 `#FAFAFA` → 边框 `#E4E4E7` → 浮层（1px 边框 + 单层阴影 + 遮罩）。同一容器内不嵌套超过一层卡片。

### 3.7 动效

- 过渡：`120–160ms ease-out`，只过渡 `color` / `background-color` / `border-color` / `opacity`；不做位移、缩放、弹跳、发光。
- 状态变化不闪烁；加载使用静态文案 + 既有 `aria-busy`，不加旋转动画。
- `prefers-reduced-motion: reduce`：`animation-duration: .001ms`、`transition-duration: .001ms`、`scroll-behavior: auto`。

### 3.8 禁止清单（实现后由 AC 自动检查）

1. 任何渐变：`radial-gradient`、`linear-gradient`、`conic-gradient`（含背景、按钮、进度条、伪元素、文字渐变）。
2. 彩色光晕、彩色阴影、发光点、`drop-shadow`、`filter` 调色。
3. 玻璃拟态：`backdrop-filter` / `-webkit-backdrop-filter`（含顶栏、输入区、遮罩、命令面板）。
4. 装饰性大圆角：卡片/面板 ≥12px、999px 胶囊标签/按钮/状态。
5. 产品内标题 >24px；字重 >600；信息性文本 <12px（品牌角标 10px 例外）。
6. 卡片阴影、按钮阴影、输入阴影、内阴影按下态。
7. emoji 或字符充当图标（`⚠`、`×`、`★`、`✓` 等）；单字彩色头像块。
8. 成排 pill 状态/能力/标签；装饰性圆点（交通灯、发光点、锚点）。
9. 宽字距大写 mono 小标签（如 `10px/700 letter-spacing:.16em`）。

---

## 4. 组件规格

> 通用：桌面指 `≥1025px`（鼠标精度）；触控/窄屏指 `≤1024px` 或 `(pointer: coarse)`。桌面按钮高 32/36，触控统一 ≥40。所有组件焦点环 `2px solid #18181B; outline-offset: 2px`，不靠阴影。

### 4.1 按钮（`primary` / `secondary` / `ghost` / `danger`）

| 属性 | 规格 |
|---|---|
| 高度 | 桌面 32（默认/工具条）、36（入口主 CTA / 表单主操作）；触控/≤1024 统一 40；`sm` 桌面 28 / 触控 40 |
| 内边距 | `0 12px`（`sm` `0 10px`；主 CTA `0 16px`） |
| 圆角 / 字号 / 字重 | 6px / 13px（sm 12px）/ 500 |
| 图标 | 16px 线性 1.5 stroke，与文字间距 6 |
| 焦点 | `outline: 2px solid #18181B; outline-offset: 2px` |
| 过渡 | `background-color 140ms, border-color 140ms, color 140ms` |

| 类型 | 默认 | hover | active | disabled |
|---|---|---|---|---|
| `primary` | 底 `#18181B` / 字 `#FFFFFF` / 边 `#18181B` | 底 `#27272A` / 边 `#27272A` | 底 `#09090B` / 边 `#09090B` | 底 `#F4F4F5` / 边 `#E4E4E7` / 字 `#71717A` / `cursor:not-allowed` |
| `secondary` | 底 `#FFFFFF` / 字 `#18181B` / 边 `#E4E4E7` | 底 `#FAFAFA` / 边 `#D4D4D8` | 底 `#F4F4F5` / 边 `#D4D4D8` | 同 primary disabled |
| `ghost` | 底透明 / 字 `#3F3F46` / 边透明 | 底 `#F4F4F5` / 字 `#18181B` | 底 `#E4E4E7` / 字 `#18181B` | 字 `#A1A1AA` / 底透明 |
| `danger` | 底 `#B91C1C` / 字 `#FFFFFF` / 边 `#B91C1C` | 底 `#991B1B` / 边 `#991B1B` | 底 `#7F1D1D` / 边 `#7F1D1D` | 同 primary disabled |

- 一个区域只放一个 `primary`；`secondary` 与 `ghost` 不抢主色。
- 图标按钮（菜单/关闭/工作台开关/命令）：桌面 28×28（顶栏）或 32×32（面板内），触控 40×40；圆角 6–8px；透明底 + hover `#F4F4F5`。
- 取消按下 `translateY(1px)` 与内阴影；按下只加深底色。
- 文字链接按钮（隐私、配置 Key 等）：12px/500，`#3F3F46`，下划线色 `#A1A1AA`；触控下 `min-height: 40px; min-width: 40px`（内联正文链接除外）。

### 4.2 输入 / 文本域 / 选择

| 属性 | 规格 |
|---|---|
| 高度 | 单行 32（桌面）/ 40（触控）；文本域 `min-height: 72px`，`padding: 8px 12px` |
| 圆角 / 边框 / 底 | 8px / `1px solid #E4E4E7` / `#FFFFFF` |
| 字号 / 行高 | 13px / 1.5（文本域）；占位符 `#71717A` |
| 默认 | 边 `#E4E4E7` |
| hover | 边 `#D4D4D8` |
| focus | 边 `#18181B` + `outline: 2px solid #18181B; outline-offset: 1px`（无外发光） |
| disabled | 底 `#F4F4F5` / 字 `#71717A` / 边 `#E4E4E7` |
| 错误 | 边 `#B91C1C` + 12px 错误文本（不靠红色阴影） |
| 选择框 | 同输入；自绘箭头用 16px 线性 chevron，不用系统蓝 |

- Composer 容器：白底、1px `#E4E4E7`、10px 圆角、无阴影；`:focus-within` 仅边框变 `#18181B` + 2px 焦点环；不再用 16px 圆角/52px 阴影/毛玻璃。

### 4.3 状态 chip / badge（只用于真实状态）

| 属性 | 规格 |
|---|---|
| 高度 / 内边距 / 圆角 | 22px / `1px 6px` / 6px |
| 字号 / 字重 | 12px / 500 |
| 默认 | 底 `#FFFFFF`、边 `#E4E4E7`、字 `#3F3F46` |
| ok | 底 `rgba(15,118,110,.06)`、边 `rgba(15,118,110,.28)`、字 `#0F766E` |
| warn | 底 `rgba(146,64,14,.06)`、边 `rgba(146,64,14,.28)`、字 `#92400E` |
| danger | 底 `rgba(185,28,28,.06)`、边 `rgba(185,28,28,.28)`、字 `#B91C1C` |
| ghost/中性 | 底透明、边 `#E4E4E7`、字 `#71717A` |

- **只允许**承载：运行/闸门/导出真实状态、来源类别（真实公开来源/演示语料/合成反例/用户提供/模型生成）、`模型建议，非证据`、阻断/覆盖/降级。
- **禁止**：把产品能力（真实检索/模型建议/人工闸门）、环境名（LOCAL · HARNESS/CLOUD · HARNESS）、每个标签/字段都做成 chip；禁止成排出现 ≥3 个装饰性 chip；禁止发光点。
- 状态点：6px 实心圆，仅与真实状态文字同现；颜色取语义色；不加 `box-shadow` 光晕。`HARNESS` 角标：10px/600、4px 圆角、1px `#E4E4E7`、字 `#71717A`（品牌例外）。

### 4.4 卡片 / 列表 / 表格

| 组件 | 规格 |
|---|---|
| 卡片 | 底 `#FFFFFF`、1px `#E4E4E7`、10px 圆角、`padding: 16px`（紧凑 12）、**无阴影**、无渐变；可点击卡片 hover 边 `#D4D4D8`，不位移；嵌套内层用 8px 圆角或 1px 分隔线，最多一层 |
| 面板/区块 | 同上；区块标题 15px/600；标题与内容间距 8–12 |
| 列表 | 行高 32（桌面）/ 40（触控）；行间 1px `#F4F4F5` 分隔线；hover `#FAFAFA`；选中 `#F4F4F5` + 左边 2px `#18181B`；不把每行做成独立卡片 |
| 表格 | 表头 12px/500 `#71717A`、底 `#FAFAFA`、下边 1px `#E4E4E7`；单元格 12–13px/400、行高 32/40；数字/ID 用 mono 12px；无斑马纹、无外阴影 |
| 空态 | 标题 13px/600 + 说明 12px `#71717A`，无插图/大图标 |
| 提示条 | 1px `#E4E4E7`、8px 圆角、底 `#FAFAFA`、12px 文本；需要语义时用 2px 左侧色条（`#92400E`/`#B91C1C`/`#0F766E`），不做整块彩色底 |

### 4.5 侧栏

- 宽 244（桌面）；底 `#FFFFFF`；右边 1px `#E4E4E7`；`padding: 12px`；不发光、不渐变。
- 品牌行：22×22 S-Loop 标识（无 `drop-shadow`）+ 13px/600 `study agent` + 10px `HARNESS` 角标 + 12px `#71717A` 副标。
- 分组标题：12px/500 `#71717A`（不再用 9.5px/700 大写 mono）。
- 新建按钮：高 44（触控 44）、1px `#E4E4E7`、8px 圆角、白底、无阴影；左侧 20×20 `#F4F4F5` 圆角 6 加号块；主文案 13px/500、副文案 12px `#71717A`。
- Agent 列表：行高 36（触控 40）、圆角 6；标识 20×20 中性底 `#F4F4F5` + 1px `#E4E4E7`（无渐变、无彩色光晕；同一角色同一标识）；名称 13px/500 + 英文名 12px `#A1A1AA`；状态 12px `#71717A` + 6px 状态点。
- 底部说明 12px `#71717A`，上方 1px `#E4E4E7` 分隔线。

### 4.6 顶栏

- 高 44–48（桌面），`padding: 6px 16px`；sticky；白底；下边 1px `#E4E4E7`；无 blur、无渐变底线、无阴影。
- 左组：菜单按钮（≤1023）+ 标题 13px/600（单行截断，`title` 给全文）+ meta 12px `#71717A`。
- 右组（工具栏分组，gap 6）：`命令` 按钮（⌘K，28px 高、6px 圆角、1px 边框）→ 真实状态 chip（22px）→ 额度/预算 12px `#71717A`（非 mono）→ 4px 进度条（64px 宽）→ `隐私与数据流向`（12px 链接）→ `工作台` 按钮（28px 高，带计数徽标 11–12px）。
- 环境名（`LOCAL · HARNESS` / `CLOUD · HARNESS`）从顶栏移除：离线/云端身份放在入口面板 meta 行与侧栏副标；不再做发光胶囊。
- ≤420：隐藏 `命令` 文字（仅 ⌘K 图标按钮）与顶栏隐私链接（入口面板内隐私链接保留）；按钮 40×40；顶栏单行不折行。

### 4.7 页签

- 下划线式：容器下边 1px `#E4E4E7`；页签高 36（桌面）/ 40（触控），`padding: 0 8px`；文字 12px/500 `#71717A`。
- 选中：12px/600 `#18181B` + 底边 2px `#18181B`；hover 文字 `#18181B`。
- 计数：12px `#71717A`（选中时 `#3F3F46`）；不使用胶囊底。

### 4.8 工作台

- 桌面宽 348（可调 300–560），底 `#FFFFFF`，左边 1px `#E4E4E7`；≤1199 覆盖式/抽屉（沿用既有行为与焦点管理）。
- 头部：`padding: 10px 16px`；标题 13px/600 + 副标 12px `#71717A`；页签按 §4.7。
- 面板：`padding: 12px 16px`；证据卡/主张卡 1px `#E4E4E7`、8px 圆角、白底、无阴影、`padding: 12px`；卡片标题 13px/600；字段名 12px `#71717A`、字段值 12–13px；ID/哈希/DOI mono 12px；标签行用 6px chip，不出现 3 个以上并排装饰 chip。
- 工具条：搜索框/选择框 32（触控 40）、8px 圆角；结果计数 12px `#71717A`。
- 滚动条：8px 宽，滑块 `rgba(24,24,27,.14)`，圆角 4（不用 999px）。

### 4.9 弹窗

- 容器：`min(560px, calc(100vw - 24px))`；白底、1px `#E4E4E7`、10px 圆角、单层阴影 `0 8px 24px rgba(24,24,27,.10)`。
- 结构：头部 `padding: 12px 16px` + 下边 1px `#E4E4E7`（标题 15px/600；关闭按钮 28×28 桌面 / 40×40 触控，16px 线性 X 图标，不用 `×` 字符）；正文 `padding: 14px 16px`（13px，说明 12px `#71717A`）；底部 `padding: 10px 16px` + 上边 1px `#E4E4E7`（动作右对齐，主按钮在右或按既有 DOM 顺序，间距 8）。
- 遮罩：`rgba(24,24,27,.32)`，无 blur；≤420 弹窗占满宽度减 16px 边距，内容可滚动。
- 焦点陷阱/返回/Esc 行为沿用既有 T-96 规格，不改语义。

### 4.10 命令面板

- 容器：`min(560px, calc(100vw - 24px))`、白底、1px `#E4E4E7`、10px 圆角、单层阴影；遮罩同上、无 blur。
- 输入：高 40、13px、无内嵌重边框（仅底边 1px `#E4E4E7` 或整体 1px，focus 用 2px `#18181B` 焦点环）。
- 结果项：高 36（桌面）/ 44（触控）、8px 圆角、`padding: 0 8px`；选中底 `#F4F4F5` + 左边 2px `#18181B`；标题 13px/500、描述 12px `#71717A`；快捷键 12px mono `kbd`（1px `#E4E4E7`、4px 圆角、底 `#FAFAFA`）。
- 底部提示 12px `#71717A`；空结果/状态提示 12px，不加大图标。

### 4.11 图标

- 统一：`16×16 viewBox`、`stroke="currentColor"`、`stroke-width="1.5"`、`fill="none"`、`stroke-linecap="round"`、`stroke-linejoin="round"`；展示尺寸 16px（按钮/列表/输入），品牌标识 20–22px 例外。
- 语义映射（同一语义三端同一图标，不得一处线性一处字符）：

| 语义 | 图标（线性 1.5） | 使用处 |
|---|---|---|
| 运行/开始 | play | 运行按钮、入口主 CTA（可选） |
| 暂停 | pause | 暂停按钮 |
| 新建 | plus | 新建研究、命令面板 |
| 关闭 | x | 弹窗/抽屉/面板关闭、清除 |
| 菜单 | menu | ≤1023 侧栏抽屉入口 |
| 工作台/面板 | panel-right | 工作台开关 |
| 命令 | command（⌘） | 命令面板按钮 |
| 搜索 | search | 证据搜索 |
| 筛选 | sliders | 证据筛选 |
| 复制 | copy | 复制引用 |
| 下载/导出 | download | 导出按钮、产物下载 |
| 外链 | external-link | DOI/来源外链（配合 aria-label） |
| 完成 | check | 阶段完成/已确认 |
| 警告/阻断 | alert-triangle | 重连横幅（替换 `⚠`）、阻断提示 |
| 刷新/重连 | rotate-cw | 立即重连、重置演示 |
| 隐私 | shield | 隐私与数据流向（可选，与文字同现） |
| 拖拽手柄 | grip-vertical | 工作台调宽（保留现有三点手柄，1.5 stroke） |

- 禁止：`⚠`、`×`、`★`、`✓` 等字符/emoji 当图标；单字彩色头像块带渐变；同一语义混用不同图形。
- 纯装饰图标 `aria-hidden="true"`；仅图标按钮必须有 `aria-label`（沿用既有可访问名口径）。

### 4.12 状态点 / 进度条

- 状态点：6px 实心圆，仅真实状态；不加阴影/光晕/外圈。离线欢迎 meta 行的「离线可运行」用 6px `#0F766E` 圆点 + 12px 文字。
- 阶段进度条：高 2px，底 `#E4E4E7`；完成 `#18181B`、当前 `#52525B`、等待人工 `#92400E`、可定稿 `#0F766E`；无渐变、无发光。
- 阶段序号标记：18×18、4px 圆角、1px 边框、12px/500；完成态黑底白字，等待态 `#FEF3C7` 底 + `#92400E` 边/字。

---

## 5. 入口页重构（从「营销 hero 大卡」到「工作台起始面板」）

### 5.1 云端入口（`web/template.html` 的 `#entryView` + `web/styles.css`）

**现状**：`#entryView` 居中 760px 大卡（16px 圆角），h1 26px/800，10px 大写 eyebrow + 3 个能力胶囊 + 带渐变/左侧 3px 条的 `connect-notice` 卡 + Key 状态 chip + 主按钮 + 3 行说明 + 底部边界条；顶栏另有环境胶囊/命令胶囊/状态 chip/额度/进度条/隐私/工作台。

**v3 结构（左对齐起始面板，不居中、不漂浮）**：

```
[main 内容区，左对齐，面板宽 min(640px, 100%)，padding 20 24，1px #E4E4E7，10px 圆角，无阴影]
  ① 12px/500 #71717A  云端增强 / 科研协作 HARNESS            ← 纯文本，无圆点、无胶囊
  ② 标题行（flex，可换行，gap 12）：
       h1 20px/600  Study Agent · 云端增强
       内联状态组（12px）：● 已配置模型 Key（6px 绿点） · 剩余 3/3 次 · 预算 0 / 20k tokens
  ③ 13px/400 #71717A  联网检索真实来源 + 模型辅助草稿与审稿建议；需要联网与模型 Key。
  ④ 内联提示行（12px，非卡片）：6px 警示点 + 需要联网与模型 Key；模型输出仅作建议，不是证据。
  ⑤ 动作行：主按钮 36px「开始云端研究」 + 次 CTA（文字链接「配置模型 Key」；未配置 Key 时显示为 secondary 按钮）
  ⑥ 12px #71717A：匿名会话说明（不登录、HttpOnly Cookie、关闭/过期失效）
  ⑦ 12px #71717A：提交范围说明 + 「隐私与数据流向」链接按钮（保留隐私入口）
  ⑧ 12px #71717A：边界：只做科研辅助与证据整理；模型建议不是证据；未找到来源会标为「未解决缺口」。
```

**删除**：`.entry-eyebrow i` 装饰圆点、`.entry-caps` 能力胶囊行、`.connect-notice` 独立卡片（并入 ④ 内联提示行）、`.entry-card::before` 径向渐变、大阴影、居中布局、26px/800 标题、10px mono 大写标签。  
**保留**：主 CTA（唯一 primary）、Key 配置入口（次 CTA）、隐私入口（入口面板 + >420 顶栏）、匿名/边界/降级说明、全部既有状态逻辑与真实文案（不编造状态）。  
**状态与配额内联**：把 `#quotaRuns` / `#quotaTokens` 的展示值在入口标题行内联呈现（数据仍来自既有 `/api` 响应；不改额度语义/计算）；窄屏（≤768）自动换到标题下一行，不截断关键数字。

### 5.2 离线入口（`#welcomeCard`；实现只能改 `src/ui/harness.*`）

**现状**：820px 大卡（18px 圆角、大阴影、渐变底）、装饰锚点 SVG、22px/800 标题、10px eyebrow、2 张 88px 高渐变入口卡、示例条、3 张机制卡片、边界说明。

**v3 结构（左对齐起始面板，宽 min(720px, 100%)，padding 20 24，1px `#E4E4E7`，10px 圆角，无阴影/渐变）**：

```
① meta 行（12px/500）：● 离线可运行 / 内置演示 / 0 模型调用      ← 6px 绿点 + 纯文本，无胶囊
② h1 20px/600：先选一种研究方式
③ 13px #71717A：离线版只有两种本地能力：…（保留原文案）
④ 双入口（桌面 2 列，≤768 单列，gap 8）：
     主 CTA 卡（左列，纯黑底白字，60px 高，6px 圆角）：[16px 线性图标 28×28 中性块] 证据链研究（内置演示） + 12px 说明 + →
     次 CTA 卡（第二列，白底 1px 边框）：[图标] 快速画像（本地 CSV） + 12px 说明 + →
⑤ 示例问题行：12px #71717A、底 #FAFAFA、1px #E4E4E7、6px 圆角（单行/可换行，不是胶囊）
⑥ 「内置证据链演示能做什么」：12px/500 #71717A 标题 + 3 行紧凑列表（18×18 序号块 12px + 12px 正文），取消 3 张卡片
⑦ 边界说明：12px #71717A，上方 1px #E4E4E7 分隔线
```

**删除**：`.welcome-anchor` 装饰 SVG、`.welcome-eyebrow` 的胶囊化样式与 10px/700、`.welcome-mech` 卡片外框/底色/圆角、18px 圆角与大阴影/渐变、800 字重。  
**保留双 CTA**：`#btnLoadDemo`（证据链研究，主）与 `#btnQuickProfile`（快速画像，次）均保留原 id、原动作、原 `aria-label`；仅调整视觉主次与顺序（DOM 顺序可保持，CSS `order` 或 `harness.js` 的 `decorateWelcome()` 轻量调整；不得改 `src/ui/app.js`）。  
**实现约束**：离线欢迎 DOM 由共享 `src/ui/app.js` 的 `welcomeHTML()` 生成，不能改 `app.js`；只能在 `src/ui/harness.css` 覆写样式 + 在 `src/ui/harness.js` 既有 `decorateWelcome()`（约 L330–347）里补充/包裹节点。

### 5.3 落地页首屏（`site/index.html`）

- `#hero-title`：24px/600（≤420 为 20px/600），行高 1.3，取消 58px/800 与 30px 下限；`grad`/`hdot` 不再区分颜色/字重。
- `.eyebrow`：改为 12px/500 `#71717A` 纯文本行，去掉 999px 胶囊与圆点。
- `.sub`：14px/400 `#3F3F46`，行高 1.5。
- 双 CTA 保留：主「打开离线演示（无需联网/Key）」黑底白字 36px（≤1024 40px）、6px 圆角、13px/500；次「打开云端增强（真实检索+模型建议）」白底 1px `#E4E4E7`、同高；箭头用 16px 线性箭头图标或纯文本 `→`（同一语义统一）。
- 顶栏 `.top`：白底、1px 下边框、高 48、无 blur；导航 13px、链接触控高 ≥40。
- `.microcosm`：16px 圆角 → 10px、去阴影、去 `.mc-dots` 交通灯圆点、正文/标签 ≥12px、`.mc-tag` 6px 圆角、`.mc-stages li` 12px、`.mc-agents b` 18×18 中性底 12px/500；保持静态示意与「非本次运行状态」口径。
- 区块：`.section` 上下 40；`h2` 20px/600；`.card` 10px 圆角、无阴影、padding 16；`.tag` 6px 圆角 12px；`.panel` 10px 圆角无阴影；`.num` 22px 高 12px/600 6px 圆角。
- 保留：双 CTA、隐私区、边界/验证分级、真实数据与原始事实、CSP 与零外链/零脚本。

### 5.4 双 CTA 与隐私入口保留清单

| 端 | 主 CTA（唯一 primary） | 次 CTA / 第二入口 | 隐私入口 |
|---|---|---|---|
| 云端入口 | 「开始云端研究」（`#btnPrimaryAction`） | 「配置模型 Key」（`#btnOpenKeyFromStatus`，未配置 Key 时为 secondary 按钮，已配置时为文字链接） | 入口面板 `#btnPrivacyEntry` + 顶栏 `#btnPrivacyTop`（≤420 顶栏隐藏，面板保留） |
| 离线欢迎 | 「证据链研究（内置演示）」（`#btnLoadDemo`） | 「快速画像（本地 CSV）」（`#btnQuickProfile`） | 侧栏/入口既有边界与隐私说明（保持原文案与入口） |
| 落地页 | 「打开离线演示（无需联网/Key）」 | 「打开云端增强（真实检索+模型建议）」 | 顶栏「隐私」锚点 + 隐私区 |

---

## 6. 三端一致与响应式

### 6.1 同一套 token 与组件

| 项 | 云端（`web/styles.css` → `release/study-agent-cloud.html`） | 离线（`src/ui/harness.css` → `release/study-agent-harness.html`） | 落地页（`site/index.html`） |
|---|---|---|---|
| 边框 / 主文字 / 辅助 | `#E4E4E7` / `#18181B` / `#71717A` | 同左 | 同左 |
| 主按钮 | 32/36，触控 40；`#18181B`；6px 圆角；13px/500 | 同左 | 同左（桌面 36，触控 40） |
| 卡片 | 1px、10px、无阴影 | 同左 | 同左 |
| chip | 6px、12px/500、仅真实状态 | 同左 | 同左（仅数据来源/验证分级等真实标签） |
| 标题 | 入口 20/600；弹窗 15/600；卡片 13–14/600 | 同左 | h1 24/600（≤420 20）；h2 20/600；h3 14/600 |
| 焦点环 | 2px `#18181B` offset 2 | 同左 | 同左 |
| 阴影 | 仅弹窗/命令面板单层中性 | 同左 | 无（无弹窗） |
| 禁止项 | §3.8 全部 | 同左 | 同左 |

- 落地页正文 14px、应用正文 13px 属允许区间（13–14px）；其余 token 完全一致。
- 三端均不加载外链字体/图片/脚本；CSP 保持现状（云端 `connect-src 'self'`，落地页 `script-src 'none'`）。

### 6.2 视口、溢出与触控

| 视口 | 布局要求 | 触控目标 | 无溢出判据 |
|---|---|---|---|
| 1440×900 | 侧栏 244 + 主区 + 工作台（展开 348）；入口面板左对齐 | 桌面鼠标：按钮 32/36、工具条 28、文字链接行高 ≥24 | `documentElement.scrollWidth - innerWidth ≤ 0` 且 `body` 同 |
| 1024×768 | 侧栏 244 + 主区；工作台覆盖式 | 所有按钮/输入/页签/图标按钮/摘要行 ≥40（正文内联链接除外） | 同上 |
| 768×1024 | 侧栏抽屉；入口双入口单列；顶栏单行 | 同上 ≥40 | 同上 |
| 320×640 | 入口面板全宽减 20；顶栏单行（隐藏命令文字/顶栏隐私）；阶段轨横向滚动；弹窗/面板全宽减 16 | 同上 ≥40；工作台/侧栏 40×40 关闭 | 同上 |

- 断点沿用既有：`≤1023` 抽屉/覆盖式、`≤420` 紧凑；v3 新增触控规则作用于 `≤1024`（含 1024 平板横屏）。
- 320 下顶栏不得折成两行（现状离线 91px → 目标 ≤56px）；标题单行截断并保留 `title` 全文。

### 6.3 reduced-motion

- 三端 CSS 均保留 `@media (prefers-reduced-motion: reduce)`：所有元素 `animation-duration: .001ms; animation-iteration-count: 1; transition-duration: .001ms; scroll-behavior: auto`。
- v3 不新增位移动效/循环动画/骨架闪烁；加载用静态文案与既有 `aria-busy`。

---

## 7. 迁移清单与约束

### 7.1 文件级改动与所有权

| 端 | 允许修改 | 禁止修改 | 重建/产物 |
|---|---|---|---|
| 云端 | `web/styles.css`、`web/template.html`；`web/app.js`（仅当入口内联状态/配额需调整 DOM 时） | `src/ui/**`、`site/**`、`release/study-agent.html` | `node scripts/build_cloud.mjs` → `release/study-agent-cloud.html` |
| 离线 Harness | **仅** `src/ui/harness.css`、`src/ui/harness-template.html`、`src/ui/harness.js`（已有 `decorateWelcome()` 钩子） | `src/ui/styles.css`、`src/ui/template.html`、`src/ui/app.js`（legacy 共享；改任一都会改变 legacy 字节）、`release/study-agent.html` | `node scripts/build_harness.mjs` → `release/study-agent-harness.html` |
| 落地页 | `site/index.html`（内联 CSS 与缩影标记） | `release/**`、外链资源、脚本 | 无需构建；静态文件 |
| 设计/文档（后续任务） | `design/tokens.json`、`design/c2-spec.md`、`docs/qa/**`（另开任务卡） | 历史走查文档不改写 | 同步 tokens 版本与验收记录 |

**Legacy 逐字节不变**：`release/study-agent.html` 当前 **699,675 B / SHA-256 `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（`scripts/build.mjs` 读取 `src/ui/template.html` + `src/ui/styles.css` + `src/ui/app.js`）。实现 PR 必须复算该哈希与字节数，不得变化；`scripts/perf_budget.mjs` 的 `legacySha` 与 `scripts/g3_material_check.mjs` 的 legacy 锁定值保持不变。

### 7.2 测试与脚本同步（先写失败测试，不得弱化断言）

| 文件 | 现有锁 | v3 需要的变化 |
|---|---|---|
| `tests/unit/t29b-web-build.test.js` | 断言 `web/styles.css` 含 `#E6E6EA`、`#D4D4D8`、`#5F5F6A`、`#6B6B76`、`#DC2626` 等旧 token；断言无蓝色渐变 | 改为 v3 token（`#E4E4E7`、`#71717A`、`#B91C1C` 等）；新增禁止项断言（无 gradient/backdrop-filter/超限圆角/超限字重/小于 12px 字号） |
| `tests/unit/t13-ui-polish.test.js` | 扫描字号下限（12px/11px 例外）、机制行/卡片圆角与阴影 | 对齐 v3：信息性文本 ≥12px、仅品牌角标例外；机制行无卡片；保留卡片无阴影 |
| `tests/unit/t24b-flow-visual.test.js` | 页签/计数 12px、≤420 机制行 12px | 保留 12px；若 `harness.css` 选择器变化同步更新 |
| `tests/unit/t26c-visual-refine.test.js` | 标题 16px/1.1、机制 12px/1.1、`tokens.meta.version === '1.7.0'` | 仅当同步 `design/tokens.json` 时更新版本断言（另开任务卡）；布局断言按 v3 更新 |
| `tests/unit/t27c-spec-sync.test.js` | 按钮按下态 `box-shadow:inset` | v3 取消内阴影按下态 → 改为断言底色加深且 `box-shadow: none`（先写失败测试） |
| `tests/unit/t28c-highlights.test.js` | sticky 头 `border-radius:12px 12px 0 0` | 改为 10px（若该组件在范围内） |
| `tests/redteam/harness-ui-selftest.mjs` | 欢迎/入口/导出/按钮 computed style、文案与数量断言 | 同步入口新结构、按钮高度（32/40）、无渐变/无阴影、双入口主次、320 无溢出 |
| `scripts/cloud_ui_smoke.mjs` | 入口/Key/闸门/导出/命令面板文案与 DOM id | 若入口 DOM 重排，同步选择器；保留全部 id 与行为断言 |
| `tests/redteam/t30b-site-chrome.mjs` | 落地页 3 视口无溢出、CSP、双 CTA 可见 | 保持；新增 1024 视口与 h1 字号/无 pill 断言 |
| `scripts/g3_material_check.mjs` | 锁定 legacy/cloud/harness/site 字节与 SHA、`RAW_FACTS` | 更新 cloud/harness/site 新指纹与体积文案；legacy 不变；同步 `site/index.html` 内展示的字节/哈希 |
| `scripts/perf_budget.mjs` | 硬预算（cloud ≤348,170 / harness ≤962,086 / site ≤43,600 / legacy 699,675）、`legacySha`、`landingFocusSolid` | 保持硬预算；体积变化后如超限需先获批；同步 `landingFocusSolid` 断言（焦点仍实色） |
| `docs/qa/g3-landing-deploy.md` | 四份指纹与部署验收 | 实现后追加新指纹记录；不得改历史节 |
| `tests/redteam/t90/t92/t97` | 文案/指纹/入口交互 | 实现 PR 复跑；按新指纹/新入口结构同步测试债（不得放宽语义断言） |

### 7.3 实施顺序（建议另开任务卡，每卡 ≤2 小时、一个小 PR）

1. **T-98A · 云端 v3**：`web/styles.css` + `web/template.html`（入口重构/顶栏/chip/按钮/弹窗/命令面板/工作台）+ 测试先行 + 重建 `release/study-agent-cloud.html` + 更新指纹。
2. **T-98B · 离线 Harness v3**：只改 `src/ui/harness.*`（`harness.css` 覆写 + `harness.js` 的 `decorateWelcome()` 轻量 DOM 调整 + `harness-template.html` 顶栏清理）+ 测试先行 + 重建 `release/study-agent-harness.html` + 验 legacy 字节不变。
3. **T-98C · 落地页 v3**：`site/index.html` 首屏/缩影/卡片/按钮/顶栏 + `g3_material_check` 指纹同步。
4. **T-98D · tokens/规格归档**：`design/tokens.json`（v3 token 节点）、`design/c2-spec.md` 增补、`design/README.md` 索引、测试版本断言同步。
5. **T-98E · 红队复验**：独立上下文按 §8 AC 与 §6 视口矩阵复跑；更新 `docs/qa/`。

---

## 8. 设计验收判据（AC；实现后逐条执行）

> 以下 AC 针对**实现后的产品**；本任务只完成规格与模拟验证。每条均需真实命令输出或截图证据。

| ID | 判据 | 验证方式 |
|---|---|---|
| V3-AC-01 | 三端样式无 `radial-gradient`/`linear-gradient`/`conic-gradient`、无 `backdrop-filter`、无 `filter: drop-shadow`；`box-shadow` 仅出现在弹窗/命令面板/toast 的中性单层阴影 | 静态 grep + 浏览器 computed 扫描（gradient=0、shadow ≤ 浮层数） |
| V3-AC-02 | 无 `border-radius` >10px 的面板/卡片/按钮/输入（状态点 50%、进度条 2px、品牌角标 4px 除外）；无 999px 胶囊 | 静态审计 + computed 扫描（pill=0、largeRadius=0） |
| V3-AC-03 | 字重仅 400/500/600；无 `font-weight` ≥700/650/750/780；信息性文本 ≥12px（仅 `HARNESS` 角标 10px 例外） | 静态审计 + computed 扫描（minFont ≥12 或仅角标 10px） |
| V3-AC-04 | 按钮：primary/secondary/ghost/danger 四类，桌面 32/36、≤1024 为 40；四态 + disabled 与 §4.1 表一致；主按钮 `#18181B` 白字；focus 2px `#18181B` offset 2 | 逐状态 computed style + 截图 + Tab 实测 |
| V3-AC-05 | 输入/选择/文本域：32/40、8px 圆角、1px `#E4E4E7`、focus 2px `#18181B`、placeholder `#71717A` | computed style + 焦点截图 |
| V3-AC-06 | chip 仅用于真实状态/来源/模型建议非证据；6px 圆角、12px/500、高 22；无成排装饰性 pill；无发光状态点 | DOM 清单 + 截图走查 |
| V3-AC-07 | 卡片 1px `#E4E4E7`、10px 圆角、无阴影；嵌套 ≤1 层；列表行高 32/40、表头 12px/500 | computed style + 截图 |
| V3-AC-08 | 云端入口：左对齐起始面板（宽 ≤640）、h1 20px/600、状态与配额内联、唯一 primary CTA、无 `.entry-caps`/装饰圆点/大卡阴影；保留 Key 配置次入口与隐私入口 | DOM/截图 4 视口 |
| V3-AC-09 | 离线入口：左对齐面板（宽 ≤720）、h1 20px/600、meta 行内联、双入口保留（内置演示主/快速画像次）、机制为 3 行紧凑列表、无锚点 SVG/大卡阴影/渐变 | DOM/截图 4 视口 |
| V3-AC-10 | 落地页：h1 24px/600（≤420 20px）、无胶囊 eyebrow、无交通灯圆点、缩影与卡片 10px 圆角无阴影、正文 ≥12px、双 CTA 与隐私入口保留、CSP 不变、0 外链/0 脚本 | computed style + `t30b` + `g3_material_check` |
| V3-AC-11 | 三端 token 一致：`#E4E4E7` / `#18181B` / `#71717A` / 主按钮 `#18181B` / 圆角 6-8-10 / 焦点 2px `#18181B` 在三个产物中逐项可查 | 静态审计脚本 |
| V3-AC-12 | 1440/1024/768/320 入口、闸门、工作台、导出、命令面板均无横向溢出（`doc/body ≤ 0`）；320 顶栏单行（≤56px） | CDP 4 视口实测 |
| V3-AC-13 | ≤1024 触控目标：按钮/输入/页签/图标按钮/摘要行 ≥40px（正文内联链接除外）；图标按钮 40×40 | CDP 触控扫描 |
| V3-AC-14 | reduced-motion 下 transition/animation ≈0、无位移动效/循环动画；正常模式过渡 120–160ms 仅颜色/边框/透明度 | `Emulation.setEmulatedMedia` + computed |
| V3-AC-15 | 图标统一 16px 线性 1.5 stroke；无 `⚠`/`×`/emoji 图标；同一语义三端同一图形；图标按钮有可访问名 | DOM 清单 + 截图 |
| V3-AC-16 | Legacy `release/study-agent.html` 逐字节不变：699,675 B / `39c4d3fc…13ba`；离线改动仅 `src/ui/harness.*` | `sha256sum` + `git diff --stat` + `perf_budget` |
| V3-AC-17 | 构建确定性：cloud/harness/legacy 两次构建 sha 一致且与 `release/` 一致；`g3_material_check --strict` 通过（更新指纹后）；`perf_budget` 硬预算通过 | 构建脚本 + 检查脚本 |
| V3-AC-18 | 全量测试：Node 单测+红队、`harness-ui-selftest`、`cloud_ui_smoke`、`t30b`、`check`、`privacy_scan` 全部通过；新增/修改断言先写失败测试，不弱化覆盖 | 实际命令输出入 PR |
| V3-AC-19 | 文案/状态真实：不新增未验证状态/数据；`模型建议，非证据`、`人工覆盖，不算系统通过`、`未解决缺口` 等口径不变；入口不出现虚构配额/在线状态 | 文案 diff + 红队走查 |
| V3-AC-20 | 截图：三端 × 4 视口 × 入口/闸门/工作台/导出/命令面板（适用项）before/after 各一套，未修图；after 仅作实现后验收对照 | 截图清单与本地路径 |

---

## 9. Before / After 截图记录

### 9.1 Before（基线 `1a4a6b9`，真实 Chrome/CDP；154 张，本地证据不入库）

- 目录：`private/t-98/shots/before/cloud/`（79）、`private/t-98/shots/before/offline/`（59）、`private/t-98/shots/before/landing/`（16）。
- 清单：`private/t-98/manifests/before-cloud.json`、`before-offline.json`、`before-landing.json`；computed 采样 `private/t-98/manifests/before-probe.json`；静态样式 `private/t-98/manifests/css-audit.json`。
- 关键对照（每项均有 4 视口版本）：
  - 云端入口：`before/cloud/cloud-entry-{1440x900,1024x768,768x1024,320x640}.png`
  - 云端闸门：`before/cloud/cloud-gate-*`、`cloud-gate-card-*`
  - 云端工作台：`before/cloud/cloud-wb-evidence-*`、`cloud-wb-artifacts-*`
  - 云端导出：`before/cloud/cloud-export-confirm-*`、`cloud-export-preview-*`
  - 云端命令面板：`before/cloud/cloud-palette-*`
  - 离线入口：`before/offline/offline-welcome-*`
  - 离线闸门：`before/offline/offline-gate-*`、`offline-gate-card-*`
  - 离线工作台：`before/offline/offline-wb-evidence-*`
  - 离线导出：`before/offline/offline-export-modal-*`、`offline-export-preview-*`
  - 离线命令面板：`before/offline/offline-palette-*`
  - 落地页：`before/landing/landing-{1440x900,1024x768,768x1024,320x640}-first.png` 与 `-full.png`

### 9.2 After（CDP 注入 `private/t-98/after-v3.css` 的方向模拟；64 张，**非工程实现**）

- 目录：`private/t-98/shots/after/`；清单与实测：`private/t-98/manifests/after-sim.json`；模拟样式：`private/t-98/after-v3.css`（仅本地，未入仓库）。
- 每视口 16 张（4 视口 × 16 = 64）：
  - 云端：`after/cloud-entry-{vp}.png`、`cloud-entry-focus-{vp}.png`、`cloud-palette-{vp}.png`、`cloud-gate-{vp}.png`、`cloud-gate-card-{vp}.png`、`cloud-workbench-{vp}.png`、`cloud-export-{vp}.png`
  - 离线：`after/offline-welcome-{vp}.png`、`offline-welcome-focus-{vp}.png`、`offline-palette-{vp}.png`、`offline-gate-{vp}.png`、`offline-gate-card-{vp}.png`、`offline-workbench-{vp}.png`、`offline-export-{vp}.png`
  - 落地页：`after/landing-{vp}-first.png`、`landing-{vp}-full.png`
  - `{vp}` ∈ `1440x900`、`1024x768`、`768x1024`、`320x640`
- 模拟方法与限制：在只读 `release/study-agent-cloud.html`（本地 `createCloudApp` + fixture）、`release/study-agent-harness.html`（`file://`）、`site/index.html` 上注入覆盖样式；不修改 DOM 顺序/文案逻辑（离线双入口顺序用 CSS `order` 模拟；云端状态/配额内联的 DOM 调整未在模拟中移动，仅在规格 §5.1 定义）；因此 after 截图只用于确认视觉方向与布局约束，不替代实现验收。

### 9.3 实测指标对照（before → after 模拟）

| 指标（computed 扫描） | 云端入口 1440 | 离线欢迎 1440 | 落地页 1440 | 云端 320 入口 | 离线 320 欢迎 |
|---|---|---|---|---|---|
| 横向溢出 | 0 → 0 | 0 → 0 | -10（无溢出）→ -10 | 0 → 0 | 0 → 0 |
| 渐变元素 | 0* → 0 | 5 → 0 | 0 → 0 | 0* → 0 | 5 → 0 |
| 阴影元素 | 4 → 0 | 5 → 0 | 13 → 0 | 6 → 0 | 7 → 0 |
| 999px 胶囊 | 6 → 0 | 2 → 0 | 15 → 0 | 1 → 0 | 1 → 0 |
| ≥16px 大圆角容器 | 1 → 0 | 2 → 0 | 13 → 0 | 1 → 0 | 1 → 0 |
| backdrop blur | 2 → 0 | 2 → 0 | 1 → 0 | 2 → 0 | 2 → 0 |
| <12px 文本节点 | 41 → 1（角标） | 34 → 1（角标） | 99 → 2（角标） | 34 → 4 | 29 → 1（角标） |
| 入口标题 | 26px/800 → 20px/600 | 22px/800 → 20px/600 | 58px/800 → 24px/600 | 18px/800 → 20px/600 | 16px/800 → 20px/600 |
| 入口卡片 | 760px/r16/阴影 → 640px/r10/无阴影 | 820px/r18/大阴影 → 720px/r10/无阴影 | — | 300px/r16 → 280px/r10 | 296px/r18 → 296px/r10 |
| 主按钮 | 40px/r10 → 36px/r8（触控 40） | 36px/r9 → 32px/r8（触控 40） | 48px/r12 → 36px/r8（触控 40） | 42px → 40px | 40px → 40px |
| 弹窗阴影 | — | — | — | — | — |
| 焦点环 | 2px `rgb(24,24,27)` offset 2 | 同左 | 同左 | 同左 | 同左 |
| 触控 <40（1024/768/320） | 12/0/0 → **0/0/0** | 8/0/0 → **0/0/0** | 2/0/0 → **0/0/0** | — | — |

\* 云端 `html` 背景的 radial-gradient 与 `body::before` 网格纹理属于伪元素/根元素，未计入 `body *` 扫描；静态 `web/styles.css` 含 30 处渐变声明（after 模拟中全部被 `background-image:none` 覆盖，`html/body` 纯白）。  
弹窗/命令面板在 after 中保留 1 处中性阴影（`0 8px 24px rgba(24,24,27,.10)`），导出弹窗状态 `shadow=1` 属预期。  
1024 视口 after 扫描中云端/离线/落地页触控 <40 均为 0（`skip-link`、摘要行、路由按钮在 ≤1024 已提到 40）；桌面 1440 保留 28–32px 紧凑控件（鼠标场景，符合 §4.1）。  
reduced-motion 实测（离线欢迎 1440，`Emulation.setEmulatedMedia: prefers-reduced-motion=reduce`）：`matchMedia` 为 true，按钮 `transitionDuration: 0s`、`animationDuration: 1e-06s`。  
after 模拟 0 console error / 0 page exception。

---

## 10. 测试计数与验证（2026-12-21，本机实跑）

| 项 | 命令 | 结果 |
|---|---|---|
| 仓库检查 | `node scripts/check.mjs` | `ok:true`、`filesScanned:307`、`privacyFindings:0`、`dataSource.ok:true`、`problems:[]`（EXIT=0） |
| 隐私扫描 | `node scripts/privacy_scan.mjs` | `ok:true`、`filesScanned:307`、`findings:[]`（EXIT=0） |
| Node 单测 + 红队 | `npm test`（`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`） | **302 / 302 通过**（`tests 302 / pass 302 / fail 0 / skipped 0`，约 38.1s，EXIT=0） |
| 参考调研 | `CHROME_BIN=/opt/google/chrome/chrome node private/t-98/scripts/ref-research.mjs` | 4/4 站点访问成功，12 张截图，`ref-research.json` |
| 现状截图 | `capture-landing.mjs` / `capture-offline.mjs` / `capture-cloud.mjs`（T-96 脚本本地副本，仅改输出路径） | landing 16 张、offline 59 张、cloud 79 张，0 console error / 0 exception |
| 现状样式审计 | `node private/t-98/scripts/analyze-css.mjs`、`before-probe.mjs` | `css-audit.json`、`before-probe.json` |
| After 模拟 | `node private/t-98/scripts/after-sim.mjs` | 64 张、`after-sim.json`；溢出 0、渐变 0、胶囊 0、大圆角 0、1024/768/320 触控 <40 = 0、0 error |
| reduced-motion | `node private/t-98/scripts/rm-check.mjs` | `reduce:true`、`transitionDuration:0s`、`animationDuration:1e-06s` |
| 未跑 | 实现后的 AC（V3-AC-01～20 的实现验证）、真实外网/模型、真人测试（0/0）、真机/跨浏览器、辅助技术人工走查、部署后公网验收 | 未运行，不编造结果 |

**测试计数回填**（写文件后实际输出，2026-12-21）：

- `npm test`：`# tests 302 / # pass 302 / # fail 0 / # skipped 0`（EXIT=0；输出存 `private/t-98/test-outputs/npm-test.out`）
- `node scripts/check.mjs`：`{"ok":true,"filesScanned":307,"privacyFindings":0,"dataSource":{"ok":true,...},"problems":[]}`（EXIT=0）
- `node scripts/privacy_scan.mjs`：`{"ok":true,"filesScanned":307,"findings":[]}`（EXIT=0）

> 本任务只新增设计文件，未触发任何既有测试失败；`t26c-visual-refine.test.js` 仍断言 `tokens.meta.version === '1.7.0'`（本轮未改 `tokens.json`，通过）。实现 v3 时按 §7.2 先写失败测试再改断言。

---

## 11. 禁止项（本规格与后续实现均适用）

1. 不改产品代码/测试/`site/`/`release/`/历史设计文档（本任务）；实现任务按 §7.1 所有权与 PR 流程。
2. 不修改 `src/ui/styles.css`、`src/ui/template.html`、`src/ui/app.js`（legacy 共享）；不改动 `release/study-agent.html` 一个字节。
3. 不引入外链字体/图片/脚本/统计；不改变三端 CSP 语义；不引入构建依赖。
4. 不编造用户、测试数据、配额、在线状态、截图；不把 after 模拟写成「已实现」或「用户可用」。
5. 不删弱既有测试求绿；规则/文案/结构变化先写失败测试；不跳过红队与 `check`。
6. 不做绝对化排名/效果承诺；不写通过性结论、不写「辅助技术实测」或任何准确率/提升类表述。
7. 不把参考站品牌资产/图标/文案/字体复制进仓库。
8. 不直接 push main；不代负责人发布/部署/提交。

---

## 12. 遗留风险与边界（决策卡候选）

| ID | 级别 | 风险/未决项 | 说明 | 建议 |
|---|---|---|---|---|
| R-01 | 基线 | 任务卡 main `5bf9f3c` 不存在 | 实际 `origin/main` 为 `1a4a6b9`；若负责人本地/其他分支有 `5bf9f3c`，需确认是否 rebase | 负责人确认基线 |
| R-02 | 范围 | 落地页标题 58px → 24px 属明显视觉降级 | 营销页可读性与产品一致性取舍；本规格按任务要求统一 20–24px | 负责人确认是否接受；如保留营销大字，需在 `docs/ideas.md` 记录例外 |
| R-03 | 产品 | 离线入口主次调整（内置演示为主、快速画像为次） | 属信息层级变化，不改功能；需产品确认与 5 秒测试复测（真人测试仍 0/0） | 产品确认；不宣称效果 |
| R-04 | 实现 | 离线欢迎 DOM 由共享 `src/ui/app.js` 生成 | 只能通过 `harness.css` + `harness.js` 的 `decorateWelcome()` 覆写/包裹；若需要更深 DOM 变更需决策卡（会触及 legacy 字节） | 优先 CSS + 轻量装饰；避免改 `app.js` |
| R-05 | 测试债 | 现有测试锁旧 token/旧圆角/旧按下阴影/旧文案/旧指纹 | `t29b-web-build`、`t27c-spec-sync`、`t28c-highlights`、`harness-ui-selftest`、`cloud_ui_smoke`、`g3_material_check`、`perf_budget` 等需按 §7.2 同步；`t89` 脚本已过期（T-97 RISK-05） | 先写失败测试；实现 PR 逐项同步，不放宽语义断言 |
| R-06 | 体积 | 新样式可能增加 CSS 体积 | 硬预算 cloud ≤348,170 B / harness ≤962,086 B / site ≤43,600 B；v3 预计删多于增（去渐变/阴影/重复覆盖），但需实测 | 实现后跑 `perf_budget`；超限先清理旧覆盖块 |
| R-07 | 模拟局限 | after 截图为 CSS 注入模拟，未移动 DOM（云端状态/配额内联、离线入口顺序仅 `order` 模拟） | 模拟验证了视觉密度、无溢出、触控与焦点；未验证真实 DOM 重排后的屏幕阅读顺序与状态联动 | 实现任务按 §5 结构落地后重拍 4 视口并跑全套测试 |
| R-08 | 跨端 | 仅在 Linux Chrome 157 验证 | macOS/Windows 字体回退（Inter 不存在时用 system-ui/PingFang SC）、移动真机未测 | 实现后在目标系统复测；不宣称跨端一致 |
| R-09 | 口径 | 对比度为公式计算/局部实测，非完整人工验证 | 本轮未做辅助技术人工走查、未做真机触控、未做真人测试（0/0） | 材料中保持边界口径 |
| R-10 | 凭据 | 无 GitHub 凭据，未 push/PR/CI | 补丁/bundle/sha256 已导出共享目录 | 有凭据一侧按 handoff 应用并开 PR |

---

## 13. 交付与 Handoff

- 本文件：`design/t-98-visual-language.md`（唯一入库改动）。
- 分支：`design/t-98-visual-language`；补丁 `t-98-visual-language.patch`（`git am` 可应用）、bundle `t-98-visual-language.bundle`、`sha256sums.txt`，写入 `/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-98/`；本地证据 `private/t-98/**` 未入库。
- 汇报固定格式：**问题 → 规格 → 截图路径 → 测试计数（未跑注明）→ 遗留风险**。
