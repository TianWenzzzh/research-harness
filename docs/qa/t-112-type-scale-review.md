# T-112 全局字体层级统一 · 独立红队复验（main@4d6a7c8 / PR #202）

- 复验基线：`origin/main` = `4d6a7c821e39a3eed02ee0743badec90d6fcf2f5`（`4d6a7c8`，PR #202，T-112）。对照改前构建：`13fbf356ce22d976db5a9e8cf8535d3ecba68c99`（`13fbf35`，PR #201 T-111 合入点、T-112 之前）的 `release/study-agent-harness.html`（用 `git show 13fbf35:release/study-agent-harness.html` 原字节导出到共享目录离线加载，922,703 B；改后 release 为 925,908 B）。
- 角色与方法：红队独立验收，不读取或运行工程的 `private/t112` 测量脚本，直接由红队自写 Chrome/CDP 脚本逐文本节点读取 `getComputedStyle`；同一状态序列、同一过滤规则先后跑「改前」与「改后」，实现 **1:1 成对样本对比**（四视口样本数前后完全相等，合计各 **14,778** 条可见文本样本）。
- 独立性说明：本节只涉及字体字号/行高/字重/字体栈与画布边标签实测。对 `tests/redteam/t111-canvas.mjs` 的原样重跑（保持 SHA-256 `1237d8cb…` 未改）在 `docs/qa/t-111-canvas.md` §12 报告——其中发现 **1 个与 T-112 字号无关、但与落地页短指纹显示有关的 `P1` 失败项 `static-harness-fingerprint-synced`**，详见 §6 与本文件的区分说明。
- 产品改动范围核对：`git diff 13fbf35 4d6a7c8` 中产品层仅 `src/ui/harness.css` 与重建的 `release/study-agent-harness.html` 改动（其余为 `site/index.html`、指纹同步脚本与 `tests/unit/t112-type-scale.test.js` 等测试/文档同步）；`src/ui/app.js`、`src/ui/styles.css`、`src/ui/template.html`、`src/ui/harness.js` 等未改（`t111-canvas.mjs` 静态固定哈希校验全部通过）。新增 `tests/unit/t112-type-scale.test.js` **8 项单测**，红队单跑 `node --test tests/unit/t112-type-scale.test.js` 实测 **8/8 pass（exit 0）**。

## 1. 实测口径与覆盖界面（为什么不会漏测原 12.5 / 15 / 700）

- 采样规则：在真实 Chrome `157.0.8103.38`（CDP `--headless=new`）中，用 `TreeWalker` 遍历所有可见文本节点，读取其父元素 `getComputedStyle(el)` 的 `fontSize`、`lineHeight`、`fontWeight`、`fontFamily`。
- 可见性过滤：排除 `[hidden]` 祖先、`.sr-only`、`script/style/noscript/template`、任一层祖先 computed `display:none` / `visibility:hidden` / `opacity:0` 的文本；要求元素有布局盒（`rect.width > 0 && rect.height > 0` 且 `getClientRects().length > 0`）。
- 每视口依次真实进入并采样以下状态（`palette/help/newModal/export` 是否打开由脚本断言检查，四视口 flag 全部 `true`，非空采样）：
  1. `idle` 首屏（`.welcome-title`、按钮、侧栏/顶栏）；
  2. `palette` 命令面板（真实 `Ctrl+K` 打开，`#harnessPalette` 非隐藏确认——原 `12.5px` 的 `.hp-item-label` / `.hp-title` 所在）；
  3. `help` 快捷键帮助（真实 `?` 键打开，`#harnessHelp` 非隐藏确认）；
  4. `newModal` 新建研究弹层（点击 `#btnNew`，`#newModal` 非隐藏确认）；
  5. `waitMain` 运行内置演示至「等待人工」主界面（顶栏 `#taskTitle`、阶段条、对话流、闸门、composer）；
  6. 工作台四个页签 `wb-artifacts` / `wb-evidence` / `wb-gate` / `wb-trace`（原 `15px` 的 `.stat-table td.num` 与原 UA `700` 的裸 `<b>` 所在页签均单独进入采样）；
  7. `collabWait` 协作画布面板打开（节点卡片、5 个产物 ID 边标签、小标题、meta、摘要与时间线）；
  8. `exportModal` 处理完 3 条阻断到可定稿后真实导出弹层打开（`#exportModal` 非隐藏确认）；
  9. `replayAfter` 工作台产物页触发真实回放后的回放框文本。
- 复跑脚本（不进 Git commit，放在持久共享目录并记录 SHA-256 供审计）：
  - `/trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-112-review/t112-type-scale.mjs`（主采样/前后字体栈/边标签/截图；SHA-256 `e35cd593294f775b3b1c65b36e51c3738d1d40f5f3ac4e4c5326d7af28136dc4`）
  - `/trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-112-review/t112-targeted-selectors.mjs`（原异常点位前后逐项抽查；SHA-256 `e2d0cd933499eeb31943a78fb6e549298fc8c35df14fd16b09dd5fee679cb7ad`）
  - 原始 JSON 报告：同目录 `t112-type-scale-report.json` 与 `t112-targeted-selectors.json`（退出码记录 `t112-script.exit-code.txt` = 0）。

## 2. 四视口 computed font-size 集合与样本计数（核心结论：只有 12/13/14/16/20，无 12.5、无 15）

| 视口 | 成对样本数（改前=改后） | 改后 `font-size` 集合（px） | 改后各档样本计数 | 改前出现的非五档值（计数） | 改后 `<12px` / 非五档 |
|---|---:|---|---|---|---|
| 1440×900 | 3,559 | **`[12, 13, 14, 16, 20]`** | 12:3,041；13:411；14:78；16:25；20:4 | 12.5px(22)、15px(13)；改前集合为 7 档 `[12,12.5,13,14,15,16,20]` | **0 / 0** |
| 1024×768 | 3,541 | **`[12, 13, 14, 16, 20]`** | 12:3,023；13:411；14:78；16:25；20:4 | 12.5px(22)、15px(13)；改前同为 7 档 | **0 / 0** |
| 768×1024 | 4,061 | **`[12, 13, 14, 16, 20]`** | 12:3,535；13:419；14:78；16:25；20:4 | 12.5px(22)、15px(13)（改前同为 7 档） | **0 / 0** |
| 320×640 | 3,617 | **`[12, 13, 14, 16, 20]`** | 12:3,123；13:405；14:72；16:13；20:4 | 12.5px(34)、15px(13)；改前同为 7 档 | **0 / 0** |

> 注：改前四视口字体集合均含 12.5 与 15，改后全部清零。本红队采样状态集定义见 §1，前后成对样本数严格相等（合计各 14,778 条），与工程自采样的 14,631 口径不同，红队只报本红队脚本实测数字。
- 全量合并（14,778 样本）改后 `font-size` 集合严格等于 **`[12, 13, 14, 16, 20]`**；12.5px = 0、15px = 0、`<12px` = 0。

## 3. 四视口 computed font-weight 集合与计数（核心结论：无 700，字重集合 `[400,500,600]`）

| 视口 | 改后 `font-weight` 集合 | 改后各字重样本计数 | 改前字重集合 / 700 计数 | 改后 `≥700` 计数 |
|---|---|---|---|---:|
| 1440×900 | **`[400, 500, 600]`** | 400:1,631；500:637；600:1,291 | `[400,500,600,700]` / 5 | **0** |
| 1024×768 | **`[400, 500, 600]`** | 400:1,631；500:637；600:1,273 | `[400,500,600,700]` / 5 | **0** |
| 768×1024 | **`[400, 500, 600]`** | 400:1,915；500:639；600:1,507 | `[400,500,600,700]` / 10 | **0** |
| 320×640 | **`[400, 500, 600]`** | 400:1,757；500:501；600:1,359 | `[400,500,600,700]` / 10 | **0** |

针对性定点复核（原 UA 默认 `700` 漏网点）：工作台「审稿闸门」页签 `#wbPanel` 内无 class 的裸 `<b>`（如「建议动作：」）在四视口下改前 computed `font-weight` 均为 **`700`**，改后均为 **`600`**。

## 4. 四视口 computed line-height 集合（如实记录集合与倍率）

用户要求记录 `line-height` 集合；T-112 契约只对配套倍率作分档（`1.4 / 1.45 / 1.35 / 1.4 / 1.2` 等），未限制单一固定 px。红队按实测原样报告（`line-height` 为 `normal` 的计算值 `-1` 在改后样本中为 **0 条**，全部解析为数值像素行高）：

- **行高倍率（`lineHeight / fontSize`）集合**：四个视口完全一致，均为 **`[1, 1.2, 1.25, 1.3, 1.35, 1.4, 1.45, 1.5, 1.55, 1.6]`**（10 种倍率；无 `1.7`）。
- **computed `line-height` 像素值集合（px）**：
  - 1440×900：`[12, 14.4, 15, 15.6, 16.2, 16.8, 16.9, 17.4, 17.55, 18, 18.2, 18.6, 18.85, 18.9, 19.2, 19.5, 19.6, 20.15, 22.4, 23.2, 26]`（21 种）
  - 1024×768：在上述集合基础上另有 **`16.25`**（22 种；1024 特定控件高度/行高产生）
  - 768×1024：与 1440×900 相同（21 种）
  - 320×640：在 1440 集合基础上另有 **`14.3`** 与 **`16.25`**（23 种）
- 阅读提示：`line-height` 的 px 值是小数或含 `.5`（如 `19.5px = 13px × 1.5`、`18.85px = 13px × 1.45`）属于正常排版倍率计算结果，**不代表字号是 15px**（15px 字号实测已为 0 条）。

## 5. 字体栈前后一致性（静态声明 + 运行时 computed `font-family` 双证据）

- **CSS 源码声明层面**：`src/ui/harness.css` 的 `font-family` 声明在改前（`13fbf35`）与改后（`4d6a7c8`）均为 **50 条，逐条排序后完全相同（差异 0）**；`:root` 的 `--font` 与 `--mono` 自定义属性字符串**逐字一致**：
  - `--font`: `ui-sans-serif,system-ui,-apple-system,"Inter","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`
  - `--mono`: `ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace`
- **浏览器 computed `font-family` 层面**：
  - 改前与改后的全局 computed `font-family` 集合完全相同，**严格只有 2 组字体栈**：
    1. 无衬线栈：`ui-sans-serif, system-ui, -apple-system, Inter, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`
    2. 等宽栈（产物 ID、数值等）：`ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace`
  - 对 14,778 对配对样本按 `(viewport, state, tag#id.class)` 元素键逐一比对 `font-family` 值集合：**不一致元素键数 = 0**（`ffPerElementKeyDiffCount = 0`）。
- 结论：**字体栈前后一致通过**（字号/行高/字重已收敛，但字体家族未更换）。

## 6. 原异常点位逐项迁移抽查（改前 → 改后，四视口一致）

| 点位（选择器） | 改前 computed（font-size / line-height / font-weight） | 改后 computed（font-size / line-height / font-weight） | 是否落入五档/字重契约 |
|---|---|---|---|
| 命令面板主项 `.hp-item-label` | `12.5px / 18.125px / 600` | **`13px / 18.2px / 500`** | 是（13px 档，无 12.5） |
| 命令面板标题 `.hp-title`（`#hpTitle`） | `12.5px / 18.125px / 600` | **`14px / 18.9px / 600`** | 是（14px 小标题档） |
| 顶栏主标题 `#taskTitle` | `15px / 19.5px / 600` | **`16px / 22.4px / 600`** | 是（16px 标题档） |
| 协作面板主标题 `.t103b-head-main h2`（`#collabTitle`） | `15px / 20.25px / 600` | **`16px / 22.4px / 600`** | 是（16px 标题档） |
| 画布小标题 `.t103b-ghead h4` | `13px / 18.85px / 600` | **`14px / 18.9px / 600`** | 是（14px 档） |
| 工作台统计强调数字 `.stat-table td.num`（多类单元格） | 存在 `15px` 档（如 320 视口样本集合 `{15px, 12px}`） | **无 `15px`**（样本集合 `{14px, 12px}`，15px 子集迁移至 14px） | 是（全部在 `[12,14]` 内） |
| 工作台 `gate` 页裸 `<b>`（`建议动作：` 等） | `font-weight: 700`（UA 默认） | **`font-weight: 600`**（`12px` 字号不变） | 是（无 700） |
| 展示大标题 `.welcome-title` | `20px / 26px / 600` | **`20px / 26px / 600`**（保持不变） | 是（20px 展示档） |

## 7. 协作画布 5 个产物 ID 边标签实测（12px、不溢出、不压卡）

对四视口等待态下 5 个 `.t103b-arrow` / `.t103b-arrow-label` 的 computed 样式与几何逐张测量：

| 视口 | 数量（badge / label） | 5 个 label computed `font-size` | `line-height` / `font-weight` | 不溢出（`scrollWidth ≤ clientWidth+1`、无 `…`、在画布内） | 与 7 张卡片交叠面积 | 与相邻 badge 重叠 | badge 距最近卡片边界最小间隙（px） |
|---|---|---|---|---|---|---|---|
| 1440×900 | 5 / 5 | 全部 **`12px`** | `15px`（1.25 倍）/ `400` | 全部通过 | **全部 0 px²** | 无 | **17.0 – 31.8** |
| 1024×768 | 5 / 5 | 全部 **`12px`** | `15px` / `400` | 全部通过 | **全部 0 px²** | 无 | **17.0 – 31.8** |
| 768×1024 | 5 / 5 | 全部 **`12px`** | `15px` / `400` | 全部通过 | **全部 0 px²** | 无 | **17.0 – 31.8** |
| 320×640 | 5 / 5 | 全部 **`12px`** | `15px` / `400` | 全部通过 | **全部 0 px²** | 无 | **8.0 – 15.5** |

- 5 个标签文本与 `title` 一致（分别为 `art-mission-brief-v1`、`art-evidence-set-v1`、`art-protocol-v1`、`art-analysis-v1`、`art-draft-v1`），文字与 `title` 均无省略号，标签位于对应边中点区间且不压卡。320 单列最紧的一处离卡片也有 8px 净距。

## 8. 四视口截图证据（均已存持久共享目录，附 sha256 清单）

截图目录：`/trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-112-review/screenshots/`
- 红队 T-112 改后截图（`screenshots/after/`）：
  - 四视口画布截图：`t112-1440x900-canvas.png`、`t112-1024x768-canvas.png`、`t112-768x1024-canvas.png`、`t112-320x640-canvas.png`（像素尺寸经 PNG IHDR 校验严格等于视口宽高，全部 `dimOk: true`）；
  - 四视口主界面截图：`t112-1440x900-main-screen.png`、`t112-1024x768-main-screen.png`、`t112-768x1024-main-screen.png`、`t112-320x640-main-screen.png`（均 `dimOk: true`），另有 `t112-1440x900-main-wait.png` 与 `t112-768x1024-main-wait.png`。
- 改前（`13fbf35`）对照截图在 `screenshots/before/`（同名规则）；`t111-canvas.mjs` 在 `4d6a7c8` 原样重跑生成的 24 张截图另存于 `screenshots/t111-on-4d6a7c8/`。
- 全部 44 张截图的 SHA-256 清单文件：`/trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-112-review/screenshots/sha256sums.txt`。
- 红队已肉眼阅读原图：1440 画布两列蛇形清晰、`Leader–Partner 协作画布` 小标题归位 14px 层级，5 个等宽字体 12px 产物 ID 标签在白底圆角标签内清晰无省略、不压卡；320 画布单列垂直排布与边标签换行整洁、无横向溢出。

## 9. T-112 字体契约结论与关联发现区分

- **T-112 字体层级与字体栈目标：红队实测全部达成（PASS）**——四视口 computed 字号集合均为 `[12,13,14,16,20]`（12.5/15 清零、无 `<12px`）、字重集合均为 `[400,500,600]`（无 `700`）、字体栈前后完全一致、5 个画布产物 ID 边标签全部保持 `12px` 且不溢出不压卡、T-112 新增 8 项单测单跑 8/8 通过。
- **但同一提交 `4d6a7c8` 不能记为「红队全量复验全绿」**，原因是与 T-112 字号无关的另一项落地页短指纹错误：
  - 在 `t111-canvas.mjs`（SHA `1237d8cb…` 原样未改）上，`static,ui --strict` 为 **614 pass / 1 fail（检查项 severity = P1）**；失败检查 ID 为 **`static-harness-fingerprint-synced`**（`tests/redteam/t111-canvas.mjs:616` 的 `ck('static-harness-fingerprint-synced', 'static', 'P1', ...)`，复现命令见 `docs/qa/t-111-canvas.md` §12）。
  - 复现事实：`site/index.html:284` 把 Harness 短哈希显示为 `58fdc3b7…ccf0`（`docs/qa/g3-landing-deploy.md` 的短指纹文本也写成 `…ccf0`），而 `release/study-agent-harness.html` 真实 sha256 为 `58fdc3b73615154ca54b6f06e04c016a0a6b253572cd66880cd65f1a686ccf0f`，按 `前8+…+后4` 正确短写应为 **`58fdc3b7…cf0f`**。全量 sha256（`deploy_release.mjs` `EXPECTED.harness`）与字节标签 `离线 925,908 B` 都是正确的，因此只查全哈希/字节数的既有门禁可能不报警；该项属于面向公众的证据指纹显示错误（P1 口径/证据一致性，非 P0 数据/安全红线失败）。
  - 另一方面，`--sections gates --strict`（同一未改脚本）在 `4d6a7c8` 上实测 **17/17 全过、嵌套 `t103c` gates 12/12 全过、Node 351/351、exit 0**——原因是该检查属于 `static` 段（不在 `gates` 段内），且外部 `g3` 校验全量哈希/字节标签而非页面短指纹文本。完整门禁表与解释见 `docs/qa/t-111-canvas.md` §12.2。
