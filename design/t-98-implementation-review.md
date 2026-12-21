# T-98 实现独立视觉复核（main `8d000a2` / PR #175）

- 日期：2026-12-22
- 复核对象：`origin/main` = `8d000a2`（T-98 视觉语言 v3 实现已合并，PR #175）
- 对照物：`design/t-98-visual-language.md`（V3-AC-01～20）与 T-98 的 after 模拟（`private/t-98/after-v3.css`）
- 范围：只新增本文件与复核截图；**未改任何产品代码、测试、`site/`、`release/`、`scripts/`**
- 口径：设计复核（真实 Chrome 渲染 + 截图走查 + 计算样式测量 + 静态检查），**不是真人测试**；不做绝对化效果宣称，不写通过性/辅助技术实测结论。真人测试仍为 **0/0**。

---

## 0. 基线与对照物核对

| 项 | 实际 | 说明 |
|---|---|---|
| `origin/main` | `8d000a2`（`docs(qa): T-98 视觉语言 v3 实现与审计记录`） | `git fetch origin` 后确认；本复核分支 `design/t-98-implementation-review` 从 `8d000a2` 切出 |
| 规格文件 | `design/t-98-visual-language.md` **不在** `origin/main`（`git cat-file -e origin/main:design/t-98-visual-language.md` → 路径不存在） | 本次对照共享盘副本 `/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-98/t-98-visual-language.md`（SHA-256 `ec4e74a837b7ca52306811f63e280df2d440273b3d7a4584083db7a003eac41b`）与提交 `92c6569`。建议另开文档 PR 将规格与复核记录合入 main |
| 实现审计 | `docs/qa/t-98-visual-audit.md`（2026-12-21） | 其 §6 已列出规格差异与“离线欢迎机制卡改紧凑”等未完成项；本复核独立渲染验证 |
| 产物指纹 | cloud 342,288 B / harness 956,173 B / legacy 699,675 B / site 33,048 B | legacy SHA-256 `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（`39c4d3fc…13ba`），**逐字节未变** |
| 门禁（本机实跑） | `g3_material_check --strict` 25/25（exit 0）；`perf_budget` ok（exit 0）；`npm test` **304/304**；`check` ok（filesScanned 309、privacyFindings 0）；`privacy_scan` ok（309、findings 0） | 输出存 `private/t-98/review/{g3-check,perf-budget,npm-test,check,privacy}.out`；309 含本复核文件，复核前为 308 |

---

## 1. 复核方法

- 真实 Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`，headless + CDP），视口 `1440×900 / 1024×768 / 768×1024 / 320×640`。
- 云端：本地 `createCloudApp` + 本地 fixture（不访问真实外网/模型），驱动 入口 → 命令面板 → 运行至闸门 → 工作台 → 完成 → 导出确认；离线：`file://release/study-agent-harness.html` 驱动 欢迎 → 闸门 → 工作台 → 导出；落地页：本地静态服务 `site/index.html`。
- 每个状态做计算样式扫描：渐变/阴影/backdrop/filter、圆角分布、pill、字重/字号直方图、<12px 文本清单、图标 SVG、字符图标、装饰点、入口尺寸、横向溢出、触控 <40px；用 `CSS.forcePseudoState` 读取按钮 hover/active，用 Tab 实测焦点环，用 `Emulation.setEmulatedMedia` 校验 reduced-motion。
- 脚本与原始数据：`private/t-98/review/scripts/`、`private/t-98/review/{review-metrics,deep-metrics,extra-metrics,misc-metrics,inputs-metrics}.json`。0 console error / 0 page exception。

---

## 2. 结论摘要

**方向成功，但需要一轮小范围视觉打磨（不是重做）。**

- **去 AI 味主目标已达成**：三端 4 视口全部 **0 渐变 / 0 阴影 / 0 backdrop-filter / 0 pill / 0 个 ≥16px 大圆角容器**；入口从居中营销大卡变为左对齐起始面板（标题 22px/600、单主 CTA、无装饰点）；黑白主色、1px 边框、6–10px 圆角、6px 状态 chip 三端统一；4 视口无横向溢出；reduced-motion 过渡为 0；焦点环 2px `#18181B`；legacy 逐字节不变；304/304 测试通过。
- **但有 2 个可见布局破损（P0）**：① 落地页微缩图在 1440/1024 两栏下中文竖排、文本挤碎；② 离线欢迎 320 双入口并排 129px，黑底主入口标题被裁切。
- **3 个系统性 P1**：字重 700/800 与 10–11.5px 小字未收口（AC-03 未达）；云端入口在 ≤1024 不显示配额（AC-08 部分）；1024×768 仍是桌面紧凑控件，触控目标大量 <40px（AC-13 未达）。
- **4 组 P2 打磨**：落地页左列留白失衡；离线 320 顶栏仍两行 91px；离线 1440 机制区仍 3 张卡片；token/组件小漂移（muted、按钮/弹窗圆角、禁用边、按下位移、顶栏环境名、图标尺寸）。

---

## 3. 证据与截图

- 本地目录：`private/t-98/review/shots/`（67 张：主矩阵 60 张 + 落地页滚动 5 张 + 裁切 2 张）；数据 `private/t-98/review/*.json`。
- 共享盘：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-98/review/`（`shots/`、`*.json`、`*.out`、`scripts/`、`t-98-implementation-review.md`）。
- 主矩阵（每项 4 视口，文件名后缀 `-1440x900.png` / `-1024x768.png` / `-768x1024.png` / `-320x640.png`）：
  - 云端：`cloud-entry-*`、`cloud-entry-focus-*`、`cloud-palette-*`、`cloud-gate-*`、`cloud-gate-card-*`、`cloud-workbench-*`、`cloud-export-*`
  - 离线：`offline-welcome-*`、`offline-welcome-focus-*`、`offline-gate-*`、`offline-gate-card-*`、`offline-workbench-*`、`offline-export-*`
  - 落地页：`landing-*-first.png`、`landing-*-full.png`
- 补充：`landing-1440-scroll-0…4.png`、`cloud-workbench-gate-main-crop.png`、`offline-export-close-crop.png`。
- 基线对照（T-98 规格期 before 154 张）：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-98/shots/before/`。

关键实测数字（1440×900，除非另注）：

| 指标 | 云端入口 | 云端闸门 | 云端工作台 | 离线欢迎 | 离线闸门 | 落地页 |
|---|---|---|---|---|---|---|
| 横向溢出（doc/body） | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| 渐变 / 阴影 / backdrop / filter | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 | 0/0/0/0 |
| pill / ≥16px 大圆角 / 圆角>10 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| 字重 700 / 800 节点数 | 13 / 2 | 72 / 2 | 87 / 2 | 20 / 2 | 71 / 2 | **0 / 0** |
| <12px 文本节点 | 0 | 40 | 85 | 0 | 15 | 1（`.small` 10px） |
| 入口面板 | 660×391、r10、1px `#E4E4E7`、无阴影 | — | — | 720×423、r10、1px、无阴影 | — | hero-grid 1080×705、r10、无阴影 |
| 入口标题 | 22px/600 | — | — | 22px/600 | — | h1 22px/600；h2 16px/600 |
| 主按钮 | 36px 高 / r6 / `#18181B` 白字 | 32px 高 / r6 | 32px 高 / r6 | 入口卡 68px 高 / r6 | 32px 高 / r6 | 36px 高 / r6 |
| 焦点环（Tab 实测） | 2px `rgb(24,24,27)` offset 2 | — | — | 2px `rgb(24,24,27)` offset 2 | — | 2px `rgb(24,24,27)` offset 2 |
| 触控 <40px（1440 / 1024 / 768 / 320） | 7 / **11** / 0 / 0 | 42 / **63** / 0 / 0 | 64 / **63** / 0 / 0 | 7 / **7** / 0 / 0 | 47 / **47** / 0 / 0 | 15 / **15** / 2 / 2 |

> 说明：1440 的 <40 多为桌面紧凑控件（工具条 28–32px、内联链接 17px、skip-link 35–37px）；云端/离线 768/320 为 0，落地页 768/320 为 2（skip-link 102×35、24px 宽链接）。**1024 视口**仍按桌面规则渲染，是 AC-13 的缺口（见 P1-3）。
> 离线闸门半径分布中的 999px×1 是工作台计数徽标 `.wb-badge`（20×20 圆形数字），不是胶囊标签。

---

## 4. 逐项对照 V3-AC-01～20

| AC | 判定 | 实测证据 | 说明 |
|---|---|---|---|
| V3-AC-01 无渐变/backdrop/彩色阴影 | **通过** | 三端全部状态 computed：gradient 0、shadow 0、backdrop 0、filter 0；静态 CSS 无 gradient/backdrop | 弹窗全部无阴影（规格允许单层中性阴影，非必须）；边框 + 遮罩区分清楚，观感成立 |
| V3-AC-02 圆角 ≤10、无 999 胶囊 | **通过** | pill 0、largeRadius 0、radiusOver10 0；半径仅 1/4/5/6/7/8/9/10 + 状态点 50% + `.wb-badge` 999（20×20） | 按钮圆角实现为 **6px**（规格 8px），三端一致、观感利落；建议回写规格而非返工 |
| V3-AC-03 字重仅 400/500/600；信息文本 ≥12px | **未达** | 700/800：云端入口 13+2、闸门 72+2、工作台 87+2、导出 66+2；离线欢迎 20+2、闸门 71+2、导出 89+2（代表：`.brand-name` 800、`.brand-badge` 800、`.side-section-label` 700、`.agent-name` 700、`.avatar` 700、`.kbd` 700、`h2/h3` 700、`dt/th` 700、`strong/b` 700、`.claim-flag` 700、`.gate-col-k` 700）。<12px：云端闸门 40（`.gate-col-k` 10×3、`.cl-id` 10.5×10、`.cl-meta` 11×12、`.fi-id` 10.5×3、`.fi-status` 11×3、`.fi-meta` 11×3、`.di-status` 11×3、`.di-message` 11.5×3）；工作台 85（增加 `dt` 10.5×24、`.hash` 10.5×12、`.cnt` 9.5×3、`summary` 11×3、`.ev-filter` 11×2）；离线闸门 15（`.role` 10.5×6、`dt` 10×4 等）；离线导出 42（`.m-hash` 10×3、`.m-facts` 11×3、`.m-name/.m-desc` 11.5 等）；落地页 1（`.small` 10px） | 落地页字重已完全收口（400/500/600）；应用内仍是“局部重字重 + 极小号信息字”，是本次最大系统性差距 |
| V3-AC-04 按钮四型/高度/四态/焦点 | **基本通过** | 主按钮 `#18181B`/白字；hover `rgb(38,38,41)`、active `rgb(19,19,22)`；disabled 底 `#F4F4F5`/字 `#52525B`；入口主 CTA 36、工具条 32、≤768 为 40；焦点 2px `rgb(24,24,27)` offset 2（三端实测，ringContrast 17.72） | 圆角 6（规格 8）；云端主按钮 active 仍 `translateY(1px)`，离线入口 active 仍有 `inset` 阴影 + `translateY(0.7px)`（与落地页不一致）；1024 仍 32/36（见 AC-13） |
| V3-AC-05 输入/选择/文本域 | **基本通过** | 云端 `#cloudHpInput` 13px/r10/h41、`#cloudQuestion` 13px/r8（容器 `.composer-inner` r10）；离线 `#questionInput` 14px/r10/h44、底 `rgba(24,24,27,.055)`、边 `rgba(24,24,27,.08)`；离线 `#hpInput` 13px/r10/h41 | 离线 composer 为灰底大圆角输入（10px、44px），与规格“白底 1px `#E4E4E7`、8px、32/40”不同；属另一套输入语言，观感可接受，记 P2 |
| V3-AC-06 chip 仅真实状态、6px/12px/500 | **通过** | chip 12px/500、r6、高 21–23；`.entry-caps` 已改为 12px/600 纯文本（无边框/底/胶囊）；无装饰 pill；deco 仅 `.gr-dot`/`.sn-dot` 真实状态点；无发光点 | `.entry-caps` 字重 600 略重，但已非胶囊 |
| V3-AC-07 卡片 1px/10px/无阴影、列表/表格 | **通过（附注）** | 入口/欢迎/落地页卡片 r10、1px `#E4E4E7`、无阴影；工作台证据卡 r8（符合 §4.8）；表格/列表可读 | 离线欢迎 1440 机制区仍是 3 张卡片（`.welcome-mech` 219×88、r10、1px `rgba(24,24,27,.08)`、底 3%），形成面板套卡片 → P2 |
| V3-AC-08 云端入口重构 | **部分** | `.entry-card` 660×391、左对齐、r10、无阴影、无渐变；标题 22px/600；唯一主 CTA「开始云端研究」；Key 次入口（`#btnOpenKeyFromStatus`）与隐私入口（`#btnPrivacyEntry`）保留；无 pill/装饰点 | 宽度 660（规格 ≤640，差 20px）；**状态与配额未内联**：`.quota-line` 在 ≤1024 `display:none`（1024/768/320 均不可见），320 进度条也为 0×0；入口面板只显示 Key 状态 |
| V3-AC-09 离线入口重构 | **部分** | `#welcomeCard` 720×423、左对齐、r10、无阴影/渐变/锚点；标题 22px/600；meta 行「离线可运行 / 内置演示 / 0 模型调用」内联；双入口保留（内置演示黑底主 / 快速画像白底次） | **320 破损**：`.welcome-entries` 仍 `129px 129px` 两列，主入口标签被裁切（P0-2）；1440 机制区仍 3 卡（P2） |
| V3-AC-10 落地页重构 | **部分** | h1 22px/600、eyebrow 纯文本无胶囊、无交通灯圆点、无渐变/阴影/backdrop；双 CTA 与隐私入口保留；CSP `script-src 'none'`、无外链；768/320 单栏观感良好 | **微缩图 1024/1440 文字竖排/挤碎**（P0-1）；h1 22（规格 24，落在 20–24 区间）；section h2 16（规格 20）；footer `.small` 10px |
| V3-AC-11 三端 token 一致 | **基本通过** | 三端边框 `#E4E4E7`、主文字/主按钮 `#18181B`、焦点 2px `#18181B`、卡片 10 / 内层 8 / 控件 6、chip 6、圆角 6–10 | muted：云端 `#6B6B76`（`rgb(107,107,118)`，`.quota-line`/`.entry-sub`）≠ 规格 `#71717A`；弹窗圆角云端 8 / 离线 10；禁用按钮边 `#E6E6EA`（旧 token） |
| V3-AC-12 4 视口无溢出；320 顶栏单行 ≤56 | **部分** | 4 视口全部 `doc/body overflow ≤ 0`（含 320 导出弹窗）；云端 320 顶栏单行 57px | 离线 320 顶栏仍 **91px 两行**（`.topbar-right` 在 y=47）；离线 320 欢迎卡内部 `scrollWidth 305 > clientWidth 294`（主入口标题裁切） |
| V3-AC-13 ≤1024 触控 ≥40 | **未达** | 768/320 全部为 0；**1024×768**：云端入口 11、闸门 63、工作台 63、导出 51；离线欢迎 7、闸门 47、工作台 73、导出 56；落地页 15（导航 32、skip 35、CTA 36） | 媒体查询为 `max-width:1023px`，1024 视口仍用桌面紧凑控件；1024 是任务卡明确要求复核的视口 |
| V3-AC-14 reduced-motion | **基本通过** | `prefers-reduced-motion: reduce`：落地页/离线 `transition 0s`、`animation 0s`；无循环/位移动效 | 正常态按下仍有 `translateY(1px)`（云端）与 inset 阴影 + 0.7px（离线入口），规格要求仅颜色变化 |
| V3-AC-15 图标 16px 线性 1.5、无 emoji | **通过（附注）** | SVG `stroke-width` 均 1.5；无 `⚠`/`×`/`★` 字符图标（仅 `⌘` 键帽与文案 `→`）；关闭/警告/重连均为线性 SVG；同语义同图形 | 尺寸不齐：播放图标 13×13、`.we-ico` 14×16、`.wb-close` 12×16；品牌标 26×26 属例外 |
| V3-AC-16 legacy 逐字节不变、离线仅 `harness.*` | **通过** | `release/study-agent.html` 699,675 B / `39c4d3fc…13ba`；离线产物由 `src/ui/harness.*` 构建 | — |
| V3-AC-17 构建确定性与门禁 | **通过** | `g3_material_check --strict` 25/25（exit 0）；`perf_budget` ok（exit 0） | — |
| V3-AC-18 全量测试 | **通过** | `npm test` 304/304（fail 0 / skipped 0）；`check` ok（309 files / privacyFindings 0）；`privacy_scan` ok（309 / findings 0） | 本次复核未改产品代码/测试；309 含本复核文件 |
| V3-AC-19 文案/状态真实 | **通过** | 截图文案保留「模型建议，非证据」「人工覆盖，不算系统通过」「未解决缺口」「离线 · 0 模型调用」；无虚构配额/在线状态 | — |
| V3-AC-20 截图矩阵 | **通过（复核侧）** | 本次 67 张覆盖 4 视口 × 入口/闸门/工作台/导出/命令面板/落地页；规格期 before 154 张在共享盘 | 实现审计截图见 `docs/qa/t-98-visual-audit.md` §5 |

**判定汇总**：通过 10 项（AC-01/02/06/07/15/16/17/18/19/20）、基本通过 4 项（AC-04/05/11/14）、部分 4 项（AC-08/09/10/12）、未达 2 项（AC-03/13），合计 20 项。

---

## 5. 与 after 模拟对照

| 维度 | after 模拟（T-98 规格期） | 实现（`8d000a2`） | 判断 |
|---|---|---|---|
| 入口面板 | 云端 640 / 离线 720、r10、1px、无阴影、左对齐 | 云端 660 / 离线 720、r10、1px、无阴影、左对齐 | 一致（云端宽 20px，不影响观感） |
| 入口标题 | 20px/600 | 22px/600 | 一致（在 20–24 区间） |
| 渐变/阴影/backdrop/pill/大圆角 | 0 | 0 | 一致 |
| 按钮 | 8px 圆角、32/36/40 | 6px 圆角、32/36/40 | 6px 三端统一、观感成立，不判失败；建议回写规格 |
| 入口能力行 | 隐藏成排 pill / 内联纯文本 | `.entry-caps` 12px/600 纯文本 | 一致 |
| 落地页微缩图 | 模拟中同样未根治 1024 挤压 | 1024/1440 文字竖排 | 模拟的局限；按成品判 P0-1 |
| 落地页标题 | 24px/600 | 22px/600 | 可接受 |
| 离线机制区 | 压成 3 行紧凑列表 | 1440 仍 3 张卡片；≤768 为列表 | 部分达成，记 P2 |
| 顶栏 | 移除环境胶囊 | 1440 仍显示 `CLOUD · HARNESS · 云端增强` / `LOCAL · HARNESS`（≤1024 隐藏） | 部分达成，记 P2 |
| 字重/小字 | 全部 600 与 ≥12px | 保留 700/800 与 10–11.5px | 未达成，记 P1-1 |
| 弹窗 | 单层中性阴影 | 无阴影（边框 + 遮罩） | 观感可接受，不判失败 |
| 配额内联 | 规格要求入口内联 | 仅在顶栏，≤1024 隐藏 | 未达成，记 P1-2 |

---

## 6. 问题清单（只列真实可见问题）

### P0（首屏/关键入口可见破损，建议尽快修）

**P0-1 · 落地页微缩图在 1440/1024 两栏下文字竖排、挤碎**
- 位置：`site/index.html` 首屏 `.hero-grid` → `.microcosm`（1440×900 与 1024×768）。
- 实测：`.hero-grid` 列宽 `592px 430px`（1440）/ `481px 430px`（1024）；`.microcosm` 固定 430px；`.mc-body` 固定 `138px 256px`；`.mc-gate` 3 列各 81.3px，列内文本仅 67px 宽。中文 Agent 名被挤成竖排：`研究设计` 元素 **16×70px（4 行）**、`证据链草稿` **31×52px（3 行）**、`工作台` 竖排；`.mc-col` 高 230px，三行折行（「人工闸门 · 3 项阻断待你决定」「接受修改 / 手动改写 / 写理由覆盖」各 50px 高/3 行）。
- 根因：`.hero-grid` 单列断点是 `@media (max-width:900px)`，901–1440 保持两栏且右列固定 430px；微缩图内部列宽仍按旧 10px 字号尺寸设计，字号升到 12px 后放不下。
- 截图：`private/t-98/review/shots/landing-1440x900-first.png`、`landing-1024x768-first.png`（对照 `landing-768x1024-first.png`、`landing-320x640-first.png` 正常）。

**P0-2 · 离线欢迎 320 双入口并排，主入口标题被裁切**
- 位置：`src/ui/harness.css` → `.welcome-entries`（320×640）。
- 实测：computed `grid-template-columns: 129px 129px`（应单列）；两张 `.welcome-entry-btn` 各 129×149；黑底主入口 `.we-label` clientWidth **107** / scrollWidth **143**，标题「证据链研究（内置演示）」在卡片右缘被截断；`#welcomeCard` scrollWidth 305 > clientWidth 294。
- 根因：v3 覆盖层末尾 `.welcome-entries{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));…}` 后置且同优先级，覆盖了前面 `@container` 的单列规则；缺少窄屏单列覆盖。
- 截图：`private/t-98/review/shots/offline-welcome-320x640.png`（对照 `offline-welcome-768x1024.png` 正常）。

### P1（明显影响观感/一致性，建议第二轮修）

**P1-1 · 字重与最小字号未收口（AC-03 未达）**
- 700/800 节点：云端入口 13×700 + 2×800、闸门 72×700 + 2×800、工作台 87×700 + 2×800、导出 66×700 + 2×800；离线欢迎 20×700 + 2×800、闸门 71×700 + 2×800、导出 89×700 + 2×800。
- 代表选择器：`.brand-name` 800、`.brand-badge` 800（12px，高 20）、`.side-section-label` 700、`.new-btn-main` 700、`.agent-name` 700、`.avatar` 700、`.kbd` 700、`.harness-env` 700、`.quota-strong` 700；离线 `h2` 16px/700、`h3` 13px/700、`dt/th` 700、`strong/b` 700、`.claim-flag` 700、`.gate-col-k` 700、`.bs-title` 700、`.route-title` 700、`.mech-idx` 700、`.stage-dot` 700。
- <12px 信息文本：云端闸门 40（`.gate-col-k` 10×3、`.cl-id` 10.5×10、`.cl-meta` 11×12、`.fi-id` 10.5×3、`.fi-status` 11×3、`.fi-meta` 11×3、`.di-status` 11×3、`.di-message` 11.5×3）；云端工作台 85（增加 `dt` 10.5×24、`.hash` 10.5×12、`.cnt` 9.5×3、`summary` 11×3、`.ev-filter` 11×2）；离线闸门 15（`.role` 10.5×6、`dt` 10×4、`.gate-col-k` 10×3 等）；离线导出 42（`.m-hash` 10×3、`.m-facts` 11×3、`.m-name/.m-desc` 11.5、`.er-title` 10 等）；落地页 1（`.small` 10px 页脚「G1 Gate 未签核…」）。
- 观感：侧栏品牌/Agent 名/闸门标题比 v3 设想更“重”；工作台与导出靠 9.5–11.5px 塞信息，阅读吃力。
- 截图：`cloud-entry-1440x900.png`、`cloud-gate-1440x900.png`、`cloud-workbench-1440x900.png`、`offline-gate-1440x900.png`、`offline-export-1440x900.png`、`landing-1440x900-full.png`。

**P1-2 · 云端入口「状态与配额内联」未落地（AC-08 部分）**
- 位置：`web/styles.css` `.quota-line` / `#entryView`。
- 实测：1440 `.quota-line` 246×17 可见；**1024/768/320 `display:none`**；进度条 1024/768 为 48×5，320 为 0×0。入口面板只显示 Key 状态（`.chip`「已配置 · 服务端会话」），不显示剩余次数/预算；工作区 composer 底部才出现「剩余 x/y 次 · 预算 …」。
- 截图：`cloud-entry-1440x900.png`（顶栏有配额）对照 `cloud-entry-1024x768.png`、`cloud-entry-768x1024.png`、`cloud-entry-320x640.png`（仅进度条或空白）。

**P1-3 · 1024 视口触控目标未达 40px（AC-13 未达）**
- 位置：`web/styles.css`、`src/ui/harness.css`、`site/index.html` 的触控媒体查询为 `max-width:1023px`。
- 实测（1024×768 可见交互元素 <40px）：云端入口 11（`#btnCloudCmd` 82×32、`#btnPrivacyTop` 88×17、skip-link 91×37 等）、闸门 63、工作台 63、导出 51；离线欢迎 7（`#btnHarnessCmd` 52×32、`#btnWbToggle` 70×32 等）、闸门 47、工作台 73、导出 56；落地页 15（导航链接 40×32、skip 102×35、CTA 高 36）。768/320 全部为 0。
- 截图：`cloud-entry-1024x768.png`、`cloud-gate-1024x768.png`、`offline-welcome-1024x768.png`、`landing-1024x768-first.png`。

### P2（打磨项）

**P2-1 · 落地页首屏左列留白失衡**
- `.hero-copy` 592×129（底部 y=219），`.hero-grid` 1080×705，`.microcosm` 430×620（底部 y=710）→ 左列 CTA 下方约 490px 空白；1440 与 1024 均明显。截图 `landing-1440x900-first.png`、`landing-1024x768-first.png`。

**P2-2 · 离线 320 顶栏仍两行（91px）**
- 离线 `.topbar` 高 91px（标题行 y=13 + `.topbar-right` 40px 换到 y=47）；云端 320 为单行 57px。离线 320 欢迎卡从 y=179 才开始，首屏可用高度被压缩。截图 `offline-welcome-320x640.png`、`offline-gate-320x640.png`。

**P2-3 · 离线 1440 机制区仍 3 张卡片；落地页页脚 10px**
- `.welcome-mech` 219×88、r10、1px `rgba(24,24,27,.08)`、底 3%（3 张），与“紧凑 3 行列表”不同；≤768 已是列表（`.welcome-mech` 250×34 无边框）。截图 `offline-welcome-1440x900.png` 对照 `offline-welcome-768x1024.png`。落地页 `.small` 10px 页脚为全站唯一 <12px 文本。

**P2-4 · token / 组件小漂移**
- muted：云端 `#6B6B76`（`rgb(107,107,118)`，`.quota-line`/`.entry-sub`）vs 规格 `#71717A`；离线 `.welcome-lead` 用 `#3F3F46`。
- 圆角：按钮 6px（规格 8px，三端一致）；弹窗云端 8px vs 离线 10px；禁用按钮边框 `#E6E6EA`（旧 token，应为 `#E4E4E7`）。
- 输入：离线 composer `#questionInput` 为灰底填充 + 10px 圆角 + 44px 高；云端 composer 容器 r10、内部文本域 13px/r8（规格白底 1px `#E4E4E7`、8px、32/40）；观感可用但属另一套输入语言。
- 按下态：云端主按钮 active `translateY(1px)`；离线入口 active 仍有 `inset` 阴影 + `translateY(0.7px)`；落地页无。
- 顶栏：云端 1440 仍保留 `.harness-env`「CLOUD · HARNESS · 云端增强」（221×27、700 字重），右组 7 项共 839px；离线保留「LOCAL · HARNESS」；≤1024 隐藏。
- 图标尺寸：播放图标 13×13、`.we-ico` 14×16、`.wb-close` 12×16（stroke 均 1.5）；品牌标 26×26 属例外。
- 落地页 section `h2` 16px（规格 20px）；h1 22px（规格 24px，可接受）。

---

## 7. 是否需要第二轮视觉打磨

**需要：一轮小范围视觉打磨（建议 1 个 CSS/标记 PR，必要时拆 2 个），不需要重做或新功能。**

理由：去 AI 味的主要观感已经成立（无渐变/阴影/毛玻璃/胶囊/大圆角，入口与工作台整体干净、克制、黑白统一）；问题集中在两处局部布局破损（P0-1/P0-2）和三处系统性 CSS 收口（字重与小字、入口配额、1024 触控断点），均可在现有 v3 覆盖层内修复，无需改产品逻辑、文案、数据结构或新增功能。

### 最高 ROI 改动（3–5 项，不扩成新功能）

1. **落地页微缩图两栏修复 + 首屏垂直平衡（P0-1、P2-1）** — `site/index.html` 内联 CSS
   - 把 `.hero-grid` 单列断点从 `max-width:900px` 提到 `max-width:1100px`（1024 直接堆叠，与 768 一致）；≥1101 时右列从 `minmax(0,430px)` 放宽到约 `minmax(0,500px)`。
   - `.mc-agents li` 名称不换行（英文名折到第二行或截断）；`.mc-gate` 在容器 <300px 时改 2 列/单列；`align-items:center` 让左列文案与微缩图垂直居中。
   - 收益：直接消除公开落地页首屏最刺眼的破损，同时缓解左列 490px 空白；不动文案/数据。

2. **离线 320 欢迎单列 + 顶栏单行（P0-2、P2-2）** — `src/ui/harness.css`
   - 在 v3 覆盖层末尾补 `@media (max-width:560px){ .welcome-entries{grid-template-columns:1fr} .welcome-entry-btn{min-height:56px} }`（或把基础两列规则限定在 `min-width:561px`），消除主入口标题裁切。
   - 离线 ≤420 顶栏压缩右组（隐藏环境名/次要文字、允许标题收缩），目标单行 ≤56px，与云端 320 对齐。
   - 收益：修复关键入口裁切 + 释放首屏高度；只改 `harness.css`，legacy 字节不受影响。

3. **字重与最小字号收口（P1-1、AC-03）** — 三端 v3 覆盖层（`web/styles.css`、`src/ui/harness.css`、`site/index.html`）
   - 700/800 → 600：`.brand-name`、`.brand-badge`、`.side-section-label`、`.new-btn-main`、`.agent-name`、`.avatar`、`.kbd`、`.harness-env`、`.quota-strong`；离线 `h2/h3`、`dt/th`、`strong/b`、`.claim-flag`、`.gate-col-k`、`.bs-title`、`.route-title`、`.stage-dot`、`.mech-idx`。
   - 把 `.gate-col-k`、`.cl-id`、`.cl-meta`、`.fi-id/.fi-status/.fi-meta`、`.di-status/.di-message`、`.m-*`、`.cnt`、`summary`、`.role/.msg-you`、`.small` 统一到 12px（仅 `HARNESS` 角标保留 10–11px）。
   - 收益：一次 CSS 覆盖直接对齐 AC-03，观感从“重+碎”变为统一克制；不改变信息结构。

4. **云端入口显示配额 + 把 1024 纳入触控断点（P1-2、P1-3、AC-08/AC-13）** — `web/styles.css`、`web/template.html`（仅把既有 `#quotaRuns/#quotaTokens` 展示移到入口标题行，不改逻辑）、三端媒体查询
   - 入口面板标题行内联「剩余 x/y 次 · 预算 …」，≤1024 不再隐藏（可复用现有文本节点，不新增请求）；320 至少显示次数。
   - 触控媒体查询由 `max-width:1023px` 改为 `max-width:1024px`（或补 `(pointer: coarse)`），覆盖 1024×768 的按钮/导航/图标按钮/链接按钮（目标 ≥40px）。
   - 收益：1024 平板横屏可达标，入口在窄屏也能看到配额；风险低。

5. **一致性清理（P2-4 选做，可并入同一 CSS 清理 PR）**
   - muted `#6B6B76` → `#71717A`（或统一回写规格）；禁用边框 `#E6E6EA` → `#E4E4E7`；弹窗圆角统一 10px（云端 8 → 10）；去掉云端/离线按下态 `translateY` 与 inset 阴影；1440 顶栏移除 `.harness-env` 环境名；播放/入口/关闭图标统一 16px；落地页 section h2 16 → 20px。
   - 收益：收掉“最后一公里”的拼凑感；建议同时把按钮 6px 圆角回写进 `design/t-98-visual-language.md`（或统一改 8px），避免规格与成品长期分叉。

---

## 8. 测试计数与未跑项（2026-12-22，本机实跑）

| 项 | 命令 | 结果 |
|---|---|---|
| Node 单测 + 红队 | `npm test` | **304 / 304 通过**（tests 304、pass 304、fail 0、skipped 0，约 37.9s） |
| 仓库检查 | `node scripts/check.mjs` | ok（filesScanned 309、privacyFindings 0、problems []；含本复核文件） |
| 隐私扫描 | `node scripts/privacy_scan.mjs` | ok（filesScanned 309、findings []；含本复核文件） |
| 材料门禁 | `node scripts/g3_material_check.mjs --strict` | 25/25，exit 0 |
| 体积/确定性 | `node scripts/perf_budget.mjs` | ok，problems []，exit 0 |
| 复核渲染 | `review-capture.mjs` / `review-deep.mjs` / `review-extra.mjs` / `review-misc.mjs` / `review-inputs.mjs` | 67 张截图；0 console error / 0 page exception |
| 未跑 | 真机/跨浏览器、真实外网与模型、真人测试（0/0）、辅助技术人工走查、部署后公网验收、实现修复后的复验（本轮未改产品代码） | 未运行，不编造结果 |

---

## 9. 边界与遗留风险

1. **规格未入 main**：`design/t-98-visual-language.md` 只在共享盘/提交 `92c6569`；本次对照共享盘副本（sha256 `ec4e74a8…`）。合入 main 后再对齐实现审计与本复核的引用路径。
2. **环境边界**：仅 Linux Chrome 157 headless/CDP；未覆盖 macOS/Windows 字体回退、真机触控、跨浏览器差异；云端走查为本地 `createCloudApp` + fixture，不是线上环境。
3. **模拟局限**：上一轮 after 模拟未发现落地页微缩图挤压与离线 320 入口问题（模拟未移动 DOM/未覆盖微缩图内部列宽），说明截图走查需以真实实现为准。
4. **测试盲区**：`harness-ui-selftest` / `cloud_ui_smoke` / `t30b` 的 `visual-v3` 断言未捕获：落地页 1024/1440 微缩图文字竖排、离线 320 `.welcome-entries` 两列裁切、1024 触控 <40、应用内 700/800 与 <12px（现有断言仅覆盖入口态/部分元素）。建议修复时补失败断言。
5. **观感判断**：P0/P1/P2 为设计复核判断，不是功能缺陷；入口/工作台/闸门/导出整体已可用且风格统一，问题集中且可局部修复。
6. **口径**：本文件是设计复核记录，不是真人测试；不构成辅助技术实测或任何效果/准确率结论。

---

## 10. Handoff

- 本文件：`design/t-98-implementation-review.md`（分支 `design/t-98-implementation-review`，基于 `8d000a2`）。
- 共享盘：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-98/review/`（`t-98-implementation-review.md`、`shots/` 67 张、`*.json`、`*.out`、`scripts/`、`sha256sums.txt`）。
- 本地证据：`private/t-98/review/`（`private/` 已忽略，不入库）。
