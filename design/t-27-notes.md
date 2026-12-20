# T-27A · 规格回填（as-built）与未修/观察登记

> 任务：**T-27A**（产品设计 · 规格回填 as-built；只写 `design/`，不改产品代码/测试）  
> 日期：2026-12-20  
> 分支：`design/t-27-spec`；基线 `main` `454cf1f`（T-26D 最终收口：0 开放 P0/P1，P2 仅 `:active` 记录不修）  
> 核对对象：`release/study-agent.html` **690,692 B** / SHA-256 `acc39e9a82fc5f826b4c77c0773a3c950a2b5c59d9524d924d9144d4ac3a6b40`（本轮 `wc -c` + `sha256sum` 复核一致；未改 release）  
> 依据：`src/ui/styles.css`、`src/ui/app.js`（只读核对）+ 本地 Chrome 157.0.8103.38 CDP 实测（脚本与截图在 `/tmp/t27-review/`，不入库）。  
> 输出：[c2-spec.md](c2-spec.md) **v1.6.1**（§15.11.1–15.11.7 回填）、[tokens.json](tokens.json) **1.6.1**（`updated: 2026-12-20`、`t26` 与实现对齐、新增 `t27`）、本说明；同步 [README.md](README.md) 索引。  
> 口径：内部规格回填（非真人测试）；G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 保持 0/0；演示/G3 冻结；**不改既有颜色/字号 token 值**（`color.disabledInk` 仍为 `#586172`）；T-27A 为文档回填，不代表工程新增实现。

## 1. 回填清单（逐项 as-built 证据）

| # | 规格位置 | 项目 | 回填结果（as-built） | 证据（源码 / 实测） |
|---|---|---|---|---|
| 1 | §15.11.1 | `.welcome-boundary` `padding-top` | `2px` → **`4px`**；另补登短视口 `@media (max-width:420px) and (max-height:680px)`：`padding-top:0; padding-bottom:4px` | `styles.css:1013`（`line-height:1.1;margin-top:0;padding-top:4px`）、`styles.css:1057-1059`（T-26D P2-2 短视口）；CDP：320×640 `padding-top 0px / padding-bottom 4px`、边界句 429.7–487.4、流底 494.8、余量 **7.41px**、`scrollHeight 57 = clientHeight 57`；320×720 `padding-top 4px / padding-bottom 0`、余量 **87.41px**、`scrollHeight 59 > clientHeight 57`（`overflow:visible`，未裁切，观察） |
| 2 | §15.11.1 | `.welcome-mech .mech-idx` | 补登 **`width:18px; height:18px`**（≤420；基础 20×20） | `styles.css:1012`；CDP 实测 18×18 |
| 3 | §15.11.2 | `.gate-board` | `gap:4px; margin-top:4px`（设计稿 gap 2px 未落地） | `styles.css:934`；CDP 实测 rowGap 4px / marginTop 4px（320×720/640） |
| 4 | §15.11.2 | `.gate-col-head` | `padding:4px 8px`（设计稿 2px 8px 未落地） | `styles.css:935`；CDP 实测 4px 8px |
| 5 | §15.11.2 | `.gate-col-head h2` | **≤420：`font-size:13px; line-height:1.25`（16.25px）；桌面/768（≥421）：`font-size:14px; line-height:1.4`（19.6px）** | `styles.css:787`（14px/1.4）、`styles.css:936`（≤420 13px/1.25）；CDP：320 13px/16.25px；1440/1024/768/640 14px/19.6px |
| 6 | §15.11.2 | `.gate-col-head p` | **≤420：`margin-top:0; line-height:1.25`（15px）；≥421：`margin-top:4px; line-height:1.55`（18.6px）** | `styles.css:788`、`styles.css:937`；CDP 实测 |
| 7 | §15.11.2 | `.gate-col-body` | `padding:4px 8px; gap:0`（设计稿 2px 8px 未落地） | `styles.css:938`；CDP 实测 4px 8px / rowGap 0px |
| 8 | §15.11.2 | `.gate-decision-item` | `padding:4px 8px; gap:4px`（设计稿 6px/gap 3px 未落地） | `styles.css:955`；CDP 实测 4px 8px / rowGap 4px |
| 9 | §15.11.2 | `.gd-claim` | `line-height:1.35`（16.2px）——与设计一致 | `styles.css:956`；CDP 实测 16.2px |
| 10 | §15.11.2 | 未落地规则（标注，不得作为验收断言） | `.msg-head`（未改：margin-bottom 4px / row-gap 8px / line-height 1.35）、`#gateCard .msg-card`（未改：`.msg-card` padding 12px 16px）、`.blocker-intro-details`（未改：details 32px、summary min-height 32px、margin-bottom 8px）、`#gateCard .finding + .finding`（未改：基础 8px） | `styles.css:363-374,455,268-275`（无 ≤420 覆盖）；CDP 实测 |
| 11 | §15.11.2 | 320 首动作 | **实测 1,231.55px（登记 1,232px），距 1,240 余量 8.45px（登记 8px）**；不写设计模拟 1,140.2px；登记跨字体/OS 风险 | CDP 320×720 与 320×640：首动作 top−gateCard.top **1,231.55**、闸门 296×2513.4、板顶起 1,120.36；动作 40/40/40；顺序 `gd-head → gd-claim → f-actions`；`overflow=0`；T-26C 实测 1,232 ≤1,240 |
| 12 | §15.11.3 | `.gate-claim-summary`（421–1023） | padding **`4px 24px 4px 8px`**（设计稿 `6px 26px 6px 8px` 未落地）；min-height 36px；`narrowGate = innerWidth <= 1023` | `styles.css:921-931`（padding 4px 24px 4px 8px）、`app.js:1249`；CDP 768：4 条主张默认 `open=false`、summary `display:flex`、padding `4px 24px 4px 8px`、min-height 36px；首动作 **1,382.27px**（登记 1,382px，余量 17.73px） |
| 13 | §15.11.3 | 640×900 首动作 | **明确目标 ≤1,400px**；as-built **1,408.86px（登记 1,409px）**，超目标 8.86px → 未修/观察（见 §3） | CDP 640×900：首动作 1,408.86、闸门 616×2384.5、4 条主张默认折叠（摘要 36px）、`overflow=0`；T-26C 观察 1,409px |
| 14 | §15.11.4 | 对比度 | 已落地：`styles.css:11` `--disabled-ink:#586172`、`:101-102` 用于 `.btn:disabled` / `.btn.primary:disabled`；`tokens.color.disabledInk === '#586172'` | T-26C 实测：禁用主按钮 5.31:1（on `#e9edf3`）、全页最低 5.19:1、0 项 <5.0、0 AA 违规；T-27A 核对源码一致 |
| 15 | §15.11.5 / §15.11.6 | F-T26-05 / F-T26-06 | **已修关闭（T-26B）**：下载按钮 `.qp-actions` 前移到 `.dp-grid` 之前（`quick-profile.js:493-497`；CDP 320×640 `visibleNow=true`、`topFromModal 188.3`）；textarea 焦点环 `outline:2px solid var(--primary); outline-offset:0` + 主色边（`styles.css:489-490,524-525,722-723`） | T-26C 实测 + T-27A CDP 核对 |
| 16 | §15.11.5 / §15.11.6 | F-T26-07 `:active` | **仍未修**：T-27A 扫描 `:active` 规则 0 条；记录不修；补方案（见 §3） | CDP styleSheets 扫描 `activeRules=[]`；`styles.css:88-102` 无 `:active` |
| 17 | tokens.json | `t26` 节点与版本 | `t26` 对齐实现（padding-top 4、mech-idx 18、gate 前缀值、摘要 padding、h2 14/13、disabledInk `#586172`）；`meta.version 1.6.0 → 1.6.1`、`updated 2026-12-19 → 2026-12-20`、`meta/notes` 记 T-27；新增 `t27` 节点；`color` / `typography` 与 main 逐项一致 | `JSON.parse` 通过；diff 核对 `color diff {}`、`typography unchanged: true` |

- **T-27A 未改任何产品代码/测试**；release 690,692 B / `acc39e9a8…6b40` 与 main `454cf1f` 一致。
- **T-26D 收口状态**：0 开放 P0/P1；F-T26-01..06 已关闭；P2 仅 F-T26-07（`:active`，设计记录不修）；320×720 边界句内部 `scrollHeight 59 > 57` 为观察（`overflow:visible`，未裁切；短视口 ≤680 已修 57=57）；640×900 首动作 1,409px 为观察（T-27A 现明确目标 ≤1,400，未达）。

## 2. 旧 → 新映射（设计稿 v1.6.0 → as-built v1.6.1）

| 项 | 旧（设计稿/模拟） | 新（as-built 回填） | 备注 |
|---|---|---|---|
| `.welcome-boundary` padding-top（≤420） | `2px` | **`4px`**（短视口 ≤680 高：`0`，`padding-bottom:4px`） | 320×640 边界句余量 7.41px、`scrollHeight=57=clientHeight`；320×720 余量 87.41px |
| `.welcome-mech .mech-idx` | 未登记（基础 20×20） | **18×18** | 补登 |
| `.gate-board` | `gap:2px; margin-top:4px` | **`gap:4px; margin-top:4px`** | 已落地 |
| `.gate-col-head` padding | `2px 8px` | **`4px 8px`** | 已落地 |
| `.gate-col-head h2` | `line-height:1.2`（未写字号） | **≤420 `13px/1.25`；≥421 `14px/1.4`** | 已落地 |
| `.gate-col-head p` | `line-height:1.3; margin-top:2px` | **≤420 `margin-top:0; line-height:1.25`；≥421 `margin-top:4px; line-height:1.55`** | 已落地 |
| `.gate-col-body` | `padding:2px 8px` | **`padding:4px 8px; gap:0`** | 已落地 |
| `.gate-decision-item` | `padding:6px; gap:3px` | **`padding:4px 8px; gap:4px`** | 已落地 |
| `.msg-head` / `#gateCard .msg-card` / `.blocker-intro-details` / `#gateCard .finding + .finding` | 设计稿压缩规则 | **未落地**（按现状登记，不作验收断言） | msg-head 4px/8px/1.35；msg-card 12px 16px；intro 32px/32px/8px；finding 间距 8px |
| 320 首动作 | 现状 1,273.8px / 设计模拟 1,140.2px | **实测 1,231.55px（登记 1,232px，余量 8.45px）** | 不写模拟值；跨字体/OS 风险 |
| `.gate-claim-summary` padding（421–1023） | `6px 26px 6px 8px` | **`4px 24px 4px 8px`** | 768 首动作 1,382.27px |
| 640×900 首动作 | 无口径（观察 1,409px） | **目标 ≤1,400px；as-built 1,408.86px（超 8.86px，未修/观察）** | 见 §3 |
| F-T26-05 / F-T26-06 | 建议 P2 修 | **已修关闭** | 下载前移；textarea 焦点环 2px solid 主色 |
| F-T26-07 `:active` | 记录不修 | **仍未修；补方案** | 见 §3 |
| tokens 版本 | 1.6.0 / 2026-12-19 | **1.6.1 / 2026-12-20** | 不改既有颜色/字号 token 值 |

## 3. 未修 / 观察登记与方案

### 3.1 640×900 首动作目标 ≤1,400px（当前未达，未修/观察）

- **目标**：640×900 单列首个 `[data-gate-action="accept"]` 距 `#gateCard` 顶 **≤1,400px**（T-27A 明确口径，写入 c2-spec §15.11.3）。
- **as-built**：**1,408.86px（登记 1,409px）**，超目标 **8.86px**；4 条主张默认折叠（摘要 `4px 24px 4px 8px`、min-height 36px）；闸门 616×2384.5；`overflow=0`。
- **建议方案（后续工程任务卡，不改本轮回填）**：在 `@media (min-width:421px) and (max-width:1023px)` 微调 −9px 以上，例如 `.gate-claim-summary{min-height:34px}`（4 条 −8px）+ `.gate-board{gap:10px}`（2 个列间隔 −4px）→ 预计约 **1,397px** ≤1,400；或等效压缩 `.gate-col-head` 间距。实现后由红队按 `≤1,400` 断言并复测 768（仍 ≤1,400）与 1024 三栏不变。

### 3.2 `:active` 按下反馈方案（F-T26-07；仍未修，P2 记录不修）

- **现状**：全站无 `:active` 规则（T-27A 扫描 0 条）；base → hover/active 相同（如入口 hover/active 均 `#eff6ff`）。
- **方案**：**背景加深 / 阴影 / 最多 1px 位移**，仅按下期间生效：
  - 背景加深：`.btn:active:not(:disabled){background:var(--surface-3)}`；`.btn.primary:active:not(:disabled){background:#1e3a8a}`（比 hover `#1e40af` 更深）；`.welcome-entry-btn:active{background:#dbeafe}`；`.wb-tab:active,.finding-head:active{background:#e9edf3}`；
  - 阴影：`.btn:active:not(:disabled){box-shadow:inset 0 1px 2px rgba(16,24,40,.12)}`；
  - 位移：`transform:translateY(1px)`（**最多 1px**，不改变盒尺寸/布局）。
- **reduced-motion**：`@media (prefers-reduced-motion:reduce)` 下**不位移（`transform:none`）、不加过渡（`transition:none`）**，仅保留背景/阴影即时变化。
- **约束**：文字与背景对比 ≥4.5:1（禁用态 ≥5.0:1）；不改变尺寸/布局/aria/语义；不覆盖焦点环（`:focus-visible` 仍 2px solid 主色）。
- **可测判据**：base / hover / active 三态计算样式至少背景或阴影不同；active 位移 ≤1px；reduced-motion 下 `transform:none` 且 `transition-duration:0s`；焦点环不受影响。

### 3.3 其他观察 / 保留不修

| 项 | 状态 | 说明 |
|---|---|---|
| 320×720 边界句内部 `scrollHeight 59 > clientHeight 57` | 观察（不阻塞） | `overflow:visible` 未实际裁切；余量 87.41px；短视口（≤680 高）已由 T-26D P2-2 修复为 57=57 |
| 320 首动作余量 8.45px（1,231.55 vs 1,240） | **已知风险** | 依赖当前 Linux Chrome 157 + 系统字体度量；跨字体/OS 可能超限；跨平台验收建议预留 ≥16px 或再压缩 8–16px 后复测 |
| F-T24-04 / F-T26-09 | 保留不修 | 1024×768 三栏 224.7px（无裁切/重叠/溢出） |
| F-T24-06 / F-T26-08 | 保留不修 | 导出弹窗「展开 Markdown 原文预览」在预览末尾（下载按钮固定 footer） |
| F-T24-09 / F-T26-10 | 口径关闭 | 首条 finding 只要求点「去处理」后头+标题完整可见，不要求整卡一屏 |
| F-T26-11 | 记录不修 | 320 结果态快速画像关闭按钮随内容滚出（Esc/遮罩可用） |
| 桌面按钮 28px | 保留 | ≤420 动作/表单按钮 40px；≥421 保持 28px |
| ≥421px 双入口 | 保留 | `padding:12px 16px` 且等高；≤420 紧凑例外（4px 12px / gap 8 / min-height 56 / 自然高度 63.86、56） |

## 4. 本轮验证（实际执行结果）

- `design/tokens.json`：`JSON.parse` 通过；`meta.version === '1.6.1'`、`meta.updated === '2026-12-20'`、`color.disabledInk === '#586172'`、`t26` 对齐、`t27` 存在；`color` 与 `typography` 相对 main `454cf1f` 无变化。
- `node scripts/check.mjs`：见下方「实际输出」。
- `node scripts/privacy_scan.mjs`：见下方「实际输出」。
- `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`：见下方「实际输出」。
- 本地 CDP 实测（Chrome 157.0.8103.38，`/tmp/t27-review/probe.json`）：320×720/640 首动作 1,231.55；768 1,382.27；640×900 1,408.86；1440 278.16；1024 306.75；320×640 边界句余量 7.41px、`scrollHeight=57=clientHeight`；320×720 余量 87.41px、`scrollHeight 59 / clientHeight 57`；mech-idx 18×18；`activeRules=[]`；320×640 快速画像下载 `visibleNow=true`（`topFromModal 188.3`）。
- **实际输出**（本轮执行，2026-12-20）：
  - `node scripts/check.mjs`：`{ "ok": true, "filesScanned": 159, "privacyFindings": 0, "dataSource": { "ok": true, "filesVerified": 3, "problems": [] }, "problems": [] }`
  - `node scripts/privacy_scan.mjs`：`{ "ok": true, "filesScanned": 159, "findings": [] }`
  - `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`：`tests 257 / pass 256 / fail 1 / cancelled 0 / skipped 0`。
    - **唯一失败**：`tests/unit/t26c-visual-refine.test.js:101` `T-26C/A 禁用主按钮对比度：tokens 1.6.0 disabledInk #586172…` 断言 `tokens.meta.version === '1.6.0'`，实际 `'1.6.1'`（`ERR_ASSERTION`）。
    - **原因与处理**：T-27A 任务要求版本由 `1.6.0` 递增到 `1.6.1`；本任务只写 `design/`，**未改测试**。需工程/红队同步把该断言改为 `'1.6.1'`（仅版本号，不得弱化对比度/`disabledInk`/其余断言）；`tokens.color.disabledInk` 仍为 `#586172`、对比度断言本身通过。

> 本轮未改产品代码/测试/脚本/文档（design/ 除外）；未跑 Chrome 红队脚本与 smoke（T-26D 收口：t26a 25/26、g1 386/386、t24a/t19c/t20b/t21a/t22a 全绿，按基线登记）。

## 5. 限制

1. 内部规格回填与本地测量，非真人测试、非读屏器人工走查、非无障碍合规；G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 保持 0/0；演示/G3 冻结。
2. 实测基于 Linux Chrome 157.0.8103.38 + 当前系统字体；320 首动作余量 8.45px 的跨字体/OS 风险见 §3.3；640×900 目标 ≤1,400 当前未达（1,408.86），需后续工程任务卡处理。
3. 未修改任何既有颜色/字号 token 值；`tokens.json` 仅 `meta`、`t26` 对齐、新增 `t27` 变化；`contrast` 对应对沿用 T-26A（5.31 / 5.66 / minimumMeasured 5.19）。
4. 未验证跨浏览器/真机/读屏器；未逐字段校验导出 JSON/trace。
