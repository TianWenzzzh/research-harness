# T-90 · 证据与主张交叉定位交互规格（云端工作台 / 闸门 / 审稿 / 决定 / 导出）

> 任务：**T-90**（产品设计 · 交互规格 + 真实状态走查；只写 `design/t-90-evidence-crosslink.md` 与 `design/t-90-screenshots.md`，不改产品代码、测试、`site/`、`release/` 与历史设计文档）  
> 日期：2026-12-21  
> 基线：`main` `297d918`（`git fetch origin` 后 `HEAD`、`origin/main` 均为 `297d918f7255f87f754320bb44941822e8168559`；T-89 已合并）  
> 性质：内部设计规格 + 真实 Chrome/CDP 走查（本地 fixture 服务；不是真人测试；不构成无障碍认证或辅助技术实测）  
> 口径：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 记录保持 **0/0**；未做真人测试；不编造用户、Session、截图或数据；不写绝对化或合规类结论。  
> 关联：[t-89-visual-audit.md](t-89-visual-audit.md)（C-01～C-15）、[t-89-command-palette.md](t-89-command-palette.md)、[t-89-harness-wave1.md](t-89-harness-wave1.md)（A-06 遗留）、[t-88-cloud-workbench.md](t-88-cloud-workbench.md)  
> 配套截图清单：[t-90-screenshots.md](t-90-screenshots.md)

---

## 1. 走查方法与证据

- 浏览器：真实 Chrome **157.0.8103.38**（`/opt/google/chrome/chrome`）headless + CDP；脚本 `private/t-90/capture.mjs`（只读产品代码）。
- 云端：本地启动 `server/app.js` 的 `createCloudApp`，注入 fixture（OpenAlex / Crossref / arXiv / 模型 SSE 均为本地桩，**不访问真实外网与模型**）；流程与 `scripts/cloud_ui_smoke.mjs` 同源。
- 视口：**1440×900、1024×768、320×640**；每个视口使用独立临时 `DATA_DIR` 与独立 run，避免状态串扰。
- 每个视口真实走完：入口 → 进入工作区 → 空态工作台（证据/产物）→ 发起运行 → 等待人工闸门 → 主张/审稿/决定 → 打开工作台证据 → 提交 3 个决定（写理由覆盖 / 手动改写 / 接受修改）→ 完成 → 导出 3 个文件 → 产物页签。
- 截图：**41 张真实 PNG**，位于 `private/t-90/shots/`（`private/` 已忽略，不进仓库），路径前缀 `/workspace/research-harness-08uog106/private/t-90/shots/`；逐张清单、状态与指标见 [t-90-screenshots.md](t-90-screenshots.md)。探针原始数据：`private/t-90/manifest.json`。
- 脚本运行结果：41 张截图，**console error 0、page exception 0**。
- 本次 fixture 的真实数据（只用于走查与验收断言，不代表真实外网返回分布）：
  - 证据卡 3 张：`ev-openalex-5fe0482279`（有 DOI/URL）、`ev-crossref-f4fa506ffc`（有 DOI/URL）、`ev-arxiv-44a470c777`（**无 DOI**、有 URL）；
  - 主张 10 条：`clm-001/002/003` 各引用 1 张证据卡；`clm-004…009` 只引用分析产物 `art-analysis-v1`（**无证据卡**）；`clm-010` 引用为空；
  - 审稿发现 3 条：`fnd-001 → clm-009`、`fnd-002 → clm-010`、`fnd-003 → clm-010`（均为阻断；`clm-009/010` 均无 `evidenceIds`）；
  - 决定 3 条：`override / edit / accept_fix`；导出 3 个文件。

> 说明：以上是本地 fixture 的走查数据，**不是**真实用户数据、真实检索结果或真人测试记录；默认 fixture 中「阻断发现 → 主张」路径有真实数据，但「阻断发现 → 证据卡」路径没有数据覆盖（见 §2 X-12 与 §6 AC-04/AC-11）。

---

## 2. 问题（现状走查结论，按优先级）

> 级别：P0 = 阻断核心任务/误导；P1 = 明显损害理解或关键视口可用性，应在本波规格中解决或明确依赖；P2 = 一致性与打磨项。

| ID | 级别 | 问题 | 关键证据（文件:行 / 实测 / 截图） | 归属与依赖 |
|---|---|---|---|---|
| X-01 | **P1** | 证据卡没有「关联主张」与「复制引用」：卡片内可交互元素只有 DOI/URL 外链、「展开摘要」与「技术详情」；无法从证据反查主张，也无法复制纯文本引用 | `web/app.js:1205-1288`（`renderSources`）；实测 3 张卡 `copyButtons=0`、按钮仅 `打开 DOI ↗` / URL；`wb-evidence-cards-1440x900.png`、`wb-evidence-nodeio-320x640.png` | 本规格 §4.2、§4.3 |
| X-02 | **P1** | 闸门主张没有「查看证据」：`cl-meta` 只输出纯文本 `引用：ev-…`（10 条主张 `buttons=0`）；且 `clm-004…010` 无 `evidenceIds` 时没有任何降级说明，用户无法区分「无证据卡」与「漏渲染」 | `web/app.js:1480-1512`（`renderClaims`，1503 行 `引用：` 拼接）；`claims-1440x900.png`、`claims-1024x768.png`；audit `gate.claims[*].buttons=0` | 本规格 §4.1、§4.6 |
| X-03 | **P1** | 审稿发现与决定卡只显示纯文本 `相关主张：clm-…` / `涉及主张 clm-…`，不能跳到主张；`finding` / `decision` 项内 `buttons=0`；决定卡的 `aria-describedby` 直接指向含整段文本的 `.gd-claim` | `web/app.js:1514-1563`（1541 行）、`web/app.js:1651-1755`（1688-1698、1743 行）；`review-1440x900.png`、`decision-1440x900.png`、`decision-records-1440x900.png`；audit `gate.findings[*].buttons=0`、`gate.decisions[*].claimButtons=0`、`decisionRecords[*].claimButtons=0` | 本规格 §4.2 |
| X-04 | **P1** | 工作台证据页签没有搜索、类别/相关度筛选、计数与无结果态：`#wbPaneEvidence` 只有 `#sourcesNote` + `#sourcesList`；实测 `paneSearch=false`、`paneSelects=0`；3 张卡已让面板 `scrollHeight=1101`（可视 816 @1440；556 @320） | `web/template.html:237-240`；audit `wbOpen.paneSearch=false`、`wbOpen.paneSelects=0`；`wb-evidence-1440x900.png`、`wb-evidence-320x640.png` | 本规格 §4.4 |
| X-05 | **P1** | 320×640 等待人工闸门时主内容区 `#main` 可见高度为 **0px**（`rectH:0, clientH:0`；`scrollTop` 可设到 4445 但不可见）：阶段轨 + Composer 把闸门主张/审稿/决定完全挤出；从闸门发起交叉跳转前必须先有可见闸门 | 实测 `manifest.json` audits.320x640：`gate.main={rectH:0, clientH:0, scrollH:2811}`、`mainAtDecision.scrollTop=4445`；`gate-320x640.png`、`claims-320x640.png`、`decision-320x640.png` 仅见顶栏/阶段轨/Composer | **依赖 C-02（T-89 已报 36px；本基线为 0px）**；布局修复不在 T-90 实现，规格标注依赖 |
| X-06 | **P1** | 1024×768 打开工作台后布局被挤压：`center=432px`、顶栏 `scrollWidth 724 / clientWidth 432`（溢出 **292px**）、`#cloudTitle` 宽 **0**、步骤名宽 **26.3px**、闸门两列各 **166px**（决定区整行 344px）；工作台关闭时闸门为两列 340px + 决定整行 692px | 实测 `wb-evidence-1024x768.png`、`gate-wb-open-1024x768.png`；audit `wbOpen.topbar.overflow=292`、`gateWithWb.cols`；`wb-evidence-empty-1024x768.png`（顶栏溢出 216） | **依赖 C-01，归 T-91**；T-90 不改顶栏/栅格/断点，规格标注依赖 |
| X-07 | **P2** | 交叉定位缺少 DOM 锚点、焦点落点与高亮：主张 `li` 只有 `data-claim-id`（无 `id`/`tabindex`）；发现 `li` 只有 `data-finding-id`；决定项/记录无稳定锚点；证据卡有 `id="evidence-<evId>"` 但不可程序聚焦 | `web/app.js:1220-1224`、`1497`、`1534`、`1681`、`1736` | 本规格 §3.2、§4.1、§4.2 |
| X-08 | **P2** | 移动抽屉焦点模型可复用但需扩展：打开后焦点 `btnWbClose`、`#center` inert、`#scrim.show`、Esc/关闭/遮罩均回焦 `#btnWbToggle`（实测通过）；抽屉内 Tab 会遍历全部卡片链接/折叠（实测序列 `wbTabEvidence → 打开 DOI ↗ → URL → 技术详情…`），新增搜索/筛选/复制/关联按钮后必须纳入陷阱与 ≥40px 触控 | 实测 `wbOpen.{scrimShow:true,centerInert:true,focus:'btnWbClose'}`、`afterCloseWb.focus=btnWbToggle`、`scrimClose.focus=btnWbToggle`、`drawerTabSeq`；`web/app.js:811-855`、`2976-2988` | 本规格 §4.5 |
| X-09 | **P2** | 无 DOI 降级已存在（arXiv 卡显示 `未提供 DOI`、无 `doi.org` 链接），但搜索若按整卡文本匹配会把占位文案「未提供 DOI」当命中；复制引用必须沿用「缺失即省略、不编造」 | `web/app.js:1244-1249`；`wb-evidence-nodeio-1440x900.png`、`wb-evidence-nodeio-320x640.png`；audit `wbOpen.cards[2].hasDoi=false` | 本规格 §4.3、§4.4、§4.6 |
| X-10 | **P2** | 工作台打开时 `#cloudTitle` 在 1440 被截断到 105.8px 且无 `title` 属性（C-08 遗留）；交叉定位播报与 `aria-label` 不能依赖被截断的可见标题 | audit `wbOpen.titleW=105.8`、`gate.titleHasTitleAttr=false`；`wb-evidence-1440x900.png` | 不在 T-90 必改；播报取完整标题并截断到 24 字 |
| X-11 | **P2** | 完成态决定记录与主张会随 `applySnapshot` 重渲染；`syncGateFolds()` 每次按宽度强制开合折叠（`window.innerWidth >= 1024`），会覆盖交叉跳转手动展开的主张折叠 | `web/app.js:1884-1888`、`2003-2069`（2068 行调用）；320 实测折叠默认关闭 | 本规格 §5 实现约束 |
| X-12 | **P2** | 默认 fixture 中 3 条阻断发现只关联 `clm-009/010`，而这两条主张**没有 `evidenceIds`**：审稿发现/决定卡 → 证据卡的路径在默认真实数据中无样本，需单测合成快照覆盖，不能伪造演示数据 | `manifest.json` audits.1440x900.snapshot；`review-1440x900.png`、`decision-1440x900.png` | 本规格 §6 AC-04、AC-11（合成单测夹具，不入演示/截图） |

**P0：0 项**（本次走查未发现阻断核心任务或造成错误结论的 P0）。

---

## 3. 数据与定位契约（实现前先对齐）

### 3.1 只认真实引用关系（不做相似度猜测）

| 关系 | 来源字段 | 方向 | 约束 |
|---|---|---|---|
| 主张 → 证据卡 | `claim.evidenceIds[]` → `EvidenceCard.id` | 正向 | 每个 id 必须存在于 `snapshot.evidenceCards`；不存在则忽略并在播报中说明 |
| 主张 → 分析产物 | `claim.artifactIds[]` → `artifact.id` | 仅展示 | **本波不实现产物跳转**；主张只显示「仅分析产物，无证据卡」，不伪造证据按钮 |
| 审稿发现 → 主张 | `finding.claimId` → `Claim.id` | 正向 | 可空；为空时显示静态「未关联主张」，不显示跳转 |
| 证据卡 → 主张 | 反向索引：`claims.filter(c => (c.evidenceIds || []).includes(evId))` | 反向 | 按 `snapshot.claims` 原顺序；无引用时显示「未被主张引用」静态文本 |
| 审稿发现/决定 → 证据卡 | 先取 `finding.claimId` 对应主张，再取 `claim.evidenceIds[]` | 间接 | 主张存在且有 `evidenceIds` 时才显示「查看证据」；否则只显示「查看主张」 |
| 模型建议 | `snapshot.llm.advisory` | **不建立** | 模型建议永远不是证据、不进入主张/证据链，**不得**出现交叉跳转按钮或「关联主张」 |

**默认 fixture 实测映射（验收用真实数据）：**

| 证据卡 | 被哪些主张引用（反向） | 主张 | evidenceIds | artifactIds | 审稿发现 |
|---|---|---|---|---|---|
| `ev-openalex-5fe0482279` | `clm-001` | `clm-001` | `ev-openalex-5fe0482279` | — | — |
| `ev-arxiv-44a470c777`（无 DOI） | `clm-002` | `clm-002` | `ev-arxiv-44a470c777` | — | — |
| `ev-crossref-f4fa506ffc` | `clm-003` | `clm-003` | `ev-crossref-f4fa506ffc` | — | — |
| — | — | `clm-004…clm-009` | 无 | `art-analysis-v1` | `clm-009 ← fnd-001` |
| — | — | `clm-010` | 无 | 无 | `clm-010 ← fnd-002、fnd-003` |

### 3.2 目标锚点（DOM 契约）

| 对象 | 现有定位 | T-90 新增/变更 | 用途 |
|---|---|---|---|
| 主张项 | `#claimsList li.claim-item[data-claim-id]` | `id="claim-<claimId>"`（如 `claim-clm-001`）、`tabindex="-1"`、`scroll-margin-top: 12px` | 证据/审稿/决定 → 主张的滚动、聚焦、高亮目标 |
| 证据卡 | `#sourcesList article.evidence-card#evidence-<evId>`（`web/app.js:1221`） | `tabindex="-1"`、`scroll-margin-top: 12px`、`.ev-actions` 操作行 | 主张/审稿/决定 → 证据的滚动、聚焦、高亮目标 |
| 审稿发现项 | `#reviewList li.finding-item[data-finding-id]` | `id="finding-<findingId>"`、`tabindex="-1"`、`scroll-margin-top: 12px` | 证据卡「返回审稿发现」/返回路径目标 |
| 决定项（待处理） | `#decisionForm .decision-item[data-decision-for="<findingId>"]` | `id="decision-<findingId>"`、`scroll-margin-top: 12px` | 证据卡「返回决定」目标 |
| 决定记录（完成态） | `#decisionForm .decision-item[data-decision-record="<findingId>"]` | `id="decision-<findingId>"`、`scroll-margin-top: 12px` | 同上 |
| 证据页签工具栏 | — | `#evTools`（`#evSearch`、`#evSearchClear`、`#evFilterCategory`、`#evFilterRelevance`、`#evFilterReset`、`#evFilterCount`） | 搜索/筛选/计数 |
| 证据页签返回条 | — | `#wbCrosslinkBack`（`hidden` 切换；内含文本 `#wbCrosslinkBackText` 与按钮 `[data-crosslink-back]`） | 从主张/审稿/决定跳到证据后的返回路径 |
| 高亮标记 | — | 目标加 `.is-crosslink-target`，内部插入 `.crosslink-flag`（文本「已定位」） | 视觉 + 非纯颜色提示 |

- ID 安全：`claimId` / `findingId` / `evId` 均符合契约 `^[a-z][a-z0-9-]*$`；生成 DOM id 时仍做 `replace(/[^a-zA-Z0-9_-]/g, '-')` 防御（沿用 `renderSources` 1219 行做法）。
- 不使用 `innerHTML`；所有新节点用 `mk()` / `textContent` 构建（`tests/unit/t29b-web-build.test.js:158` 约束）。

### 3.3 内存状态（不写 storage / URL / history）

```js
state.evidenceQuery = '';          // 搜索框当前值（trim 后参与匹配）
state.evidenceCategory = 'all';    // 'all' | real_public | demo_corpus | synthetic | user_provided | model_generated
state.evidenceRelevance = 'all';   // 'all' | high | medium | background | weak
state.crosslink = null;            // { kind:'evidence'|'claim', ids:[...], primaryId, origin:{kind:'evidence'|'claim'|'finding'|'decision', id, trigger} }
state.wbReturnFocus = null;        // 抽屉关闭时的回焦元素；null → 回退 #btnWbToggle
state.copyTimers = {};             // 每张卡「已复制/复制失败」按钮文案恢复计时器
```

- 全部只在内存；不写 `localStorage` / `sessionStorage`，不改 URL，不写 `history`（与 T-89 红线一致）。
- `state.crosslink` 生命周期：
  1. 新交叉跳转 → 覆盖旧值并清除旧高亮；
  2. 用户手动改动搜索/类别/相关度 → 清除高亮与 `#wbCrosslinkBack`，`crosslink=null`；
  3. 关闭工作台（桌面 `#btnWbClose`、移动 Esc/关闭/遮罩）→ 清除证据高亮与 `#wbCrosslinkBack`（主张高亮在关闭前已被证据跳转覆盖或保留在中心区，见 §4.2）；
  4. `returnToEntry()` / 新建运行 / 重置工作区渲染 → 清空 `crosslink`、`wbReturnFocus`、搜索与筛选、复制计时器；
  5. `applySnapshot()` 后台刷新重渲染后：若 `crosslink` 仍有效且目标存在，**只重新套用高亮/返回条，不滚动、不抢焦点**；目标已不存在则清空 `crosslink` 并隐藏返回条。

---

## 4. 交互规格

### 4.1 闸门主张「查看证据」→ 工作台证据页签（滚动 + 高亮 + 焦点落点 + 返回路径）

**入口（`#claimsList` 主张项 `.cl-meta` 行）**

- 当 `claim.evidenceIds.length >= 1` 且至少 1 个 id 命中快照证据卡时，在 `引用：…` 文本后追加按钮：
  - `<button type="button" class="link-btn cl-jump-ev" data-jump-evidence="<首个存在的 evId>" data-jump-evidence-list="<逗号分隔的全部存在 evId>" data-claim-id="<claimId>" aria-label="查看证据：主张 <claimId>（<n> 张证据卡）">查看证据</button>`
  - 多张时按钮可见文本为 `查看证据（<n>）`；1 张时为 `查看证据`。
- 当 `evidenceIds` 为空（`clm-004…clm-010`）：
  - 不渲染按钮；
  - `cl-meta` 显示：有 `artifactIds` → `引用：art-analysis-v1 · 仅分析产物，无证据卡`；两者都无 → `引用：无 · 无证据卡`（静态文本，不可点）；
  - 不得用 artifact id 冒充证据卡，也不得跳到产物页签。

**点击行为（`jumpToEvidence(ids, origin)`）**

1. **校验**：用 `state.snapshot.evidenceCards` 过滤出存在的 id；全部不存在 → `#announcer` 与 `toast` 输出「未找到对应证据卡」，不改变工作台/焦点/高亮，直接返回。部分不存在 → 只处理存在的，播报中说明缺失数量。
2. **重置筛选**：把 `state.evidenceQuery=''`、`evidenceCategory='all'`、`evidenceRelevance='all'` 写回输入框/两个 select，保证目标卡不被当前搜索/筛选隐藏；若此前有非默认筛选，播报前缀「已重置筛选；」。
3. **打开工作台证据页签**：调用 `openWorkbench('evidence')`：
   - 桌面（≥1024）：`state.wbOpen=true`，`#app.wb-open`，右侧三栏出现（348px），不打开遮罩、不设 inert；
   - 移动（≤1023）：`state.mobileWbOpen=true`，`state.sidebarOpen=false`，`#workbench.open`，`#scrim.show`，`#center` 设 `inert` + `aria-hidden="true"`，`#sidebar` 保持 inert，`#btnWbToggle aria-expanded="true"`。
   - 若当前在轨迹/产物页签：切到证据页签（`#wbTabEvidence aria-selected="true"`、`tabindex="0"`；另两个 `aria-selected="false"`、`tabindex="-1"`；`#wbPaneEvidence.hidden=false`，其余 pane hidden；`#wbPanel aria-labelledby="wbTabEvidence"`）。
4. **套用高亮与返回条**：
   - 所有命中的证据卡加 `.is-crosslink-target`，并在卡片内（`.ev-actions` 行首）插入 `<span class="crosslink-flag" aria-hidden="true">已定位</span>`；其余卡清除；
   - `#wbCrosslinkBack` 取消 `hidden`，文本按来源：
     - 来自主张：`来自主张 clm-009` + 按钮文本 `返回主张`、`aria-label="返回主张 clm-009"`；
     - 来自审稿发现：`来自审稿发现 fnd-001` + 按钮文本 `返回审稿发现`、`aria-label="返回审稿发现 fnd-001"`；
     - 来自决定：`来自决定 fnd-001` + 按钮文本 `返回决定`、`aria-label="返回决定 fnd-001"`。
   - 记录 `state.crosslink = { kind:'evidence', ids:[...], primaryId: ids[0], origin }`；若触发来自移动抽屉内的按钮，记录 `state.wbReturnFocus` 为触发按钮；若来自中心区主张按钮，关闭抽屉时回焦该按钮。
5. **滚动（工作台面板内）**：在 `#wbPanel` 滚动容器内把首个目标卡滚到可见顶部：`panel.scrollTop = card.offsetTop - 12`（或 `card.scrollIntoView({block:'start', behavior:'auto'})` + `scroll-margin-top: 12px`），不得滚动页面/中心区。其余命中卡也高亮，但不强制同时可见（用户可继续滚动看到高亮）。
6. **焦点落点**：焦点移到首个命中证据卡 `article`（`tabindex="-1"`，`focus({ preventScroll: true })`），**不**把焦点放到 `#btnWbClose`（覆盖 `openWorkbench` 移动端默认的 `focusInsideDrawer(workbench, btnWbClose)`，仅在交叉跳转路径覆盖；普通打开仍落 `#btnWbClose`，保持 T-89 断言）。卡片获得实色焦点轮廓。
7. **播报**：`#announcer`（`role="status" aria-live="polite"`）写入：
   - 单张：`已定位证据卡：<标题前 24 字>；来自主张 clm-009`
   - 多张：`已定位证据卡：<首张标题前 24 字> 等 <n> 张；来自主张 clm-009`
   - 有重置筛选：前缀 `已重置筛选；`。
8. **返回路径**（三条，全部可用）：
   - **返回条**：点击 `#wbCrosslinkBack [data-crosslink-back]` → 等价于跳到来源（主张/发现/决定）：滚动 `#main` 到来源项、聚焦并高亮来源项、清除证据高亮并隐藏返回条；移动端先关闭抽屉（`restoreFocus:false`）再定位；播报 `已返回主张 clm-009` / `已返回审稿发现 fnd-001` / `已返回决定 fnd-001`。
   - **证据卡反向按钮**：证据卡的「关联主张 clm-009」直接跳回主张（§4.2）。
   - **关闭工作台**：桌面点 `#btnWbClose`、移动 Esc / `#btnWbClose` / 点击 `#scrim` → 关闭工作台，焦点回到来源触发按钮（`state.crosslink.origin.trigger`，仍在 DOM 且可见时）否则 `#btnWbToggle`；`#workbench` 恢复 `inert` + `aria-hidden="true"`，`#center` 移除 inert，`#scrim` 隐藏，`aria-expanded="false"`。普通打开（`#btnWbToggle` / 命令面板 / 导出自动打开）仍回 `#btnWbToggle`。

**键盘**：按钮原生可 Tab / Enter / Space；`Tab` 从聚焦的卡片（`tabindex="-1"` 不在陷阱列表）进入抽屉首个可聚焦控件；焦点在卡片上时 `Shift+Tab` 回到工具栏/前一个控件。

---

### 4.2 证据卡「关联主张」与审稿发现/决定卡 → 主张或证据

#### 4.2.1 证据卡操作行（`.ev-actions`）

位置：证据卡内 `h3` 标题之后、`<dl class="ev-dl">` 之前（1440/1024/320 首屏可见，无需滚到卡底）。内容：

1. **关联主张按钮**（按 `snapshot.claims` 顺序，反向索引命中的全部主张）：
   - `<button type="button" class="btn sm ev-claim-link" data-jump-claim="<claimId>" data-evidence-id="<evId>" aria-label="关联主张 <claimId>：<主张文本前 20 字>">关联主张 <claimId></button>`
   - 0 条引用：`<span class="ev-no-claim meta">未被主张引用</span>`（静态，不可点）。
   - 多条引用：全部渲染，自动换行（`flex-wrap: wrap`），本波不做折叠/更多弹层。
2. **复制引用按钮**：见 §4.3（同一行右侧或换行）。
3. 高亮时行首显示 `<span class="crosslink-flag">已定位</span>`（见 §4.1）。

#### 4.2.2 证据卡「关联主张」点击行为（`jumpToClaim(claimId, origin)`）

1. **校验**：在 `state.snapshot.claims` 中查找 `claimId`；不存在 → `#announcer` + `toast`「未找到对应主张 <claimId>」，不改变界面，返回。
2. **移动端先关抽屉**：若 `isMobileViewport()` 且抽屉打开 → `closeWorkbench({ restoreFocus:false })`：`#workbench` 加 `inert`+`aria-hidden="true"`，`#center` 移除 inert，`#scrim` 隐藏，`aria-expanded="false"`；焦点不回到触发按钮（即将落到目标主张）。
   **桌面端保持工作台打开**（证据页签仍在右侧，便于回到证据卡或继续比较）；若当前在 1024 出现 C-01 挤压，属已知依赖（§4.5）。
3. **展开折叠**：主张列表在 `details[data-gate-fold="claim"]` 内；窄屏（≤1023）默认关闭（`web/app.js:1491`）。跳转前把该 `details.open = true`，确保主张可见。
4. **滚动与高亮**：在 `#main` 滚动容器内把 `#claim-<claimId>` 滚到可见（`scrollIntoView({block:'start', inline:'nearest', behavior:'auto'})`，`scroll-margin-top: 12px`；或按 `#main.scrollTop` 计算）；目标 `li` 加 `.is-crosslink-target` 与 `.crosslink-flag`「已定位」；清除其它高亮；隐藏 `#wbCrosslinkBack`。
5. **焦点落点**：`#claim-<claimId>`（`tabindex="-1"`）`focus({ preventScroll: true })`。
6. **状态与播报**：`state.crosslink = { kind:'claim', ids:[claimId], primaryId: claimId, origin }`；`#announcer`：`已定位主张 <claimId>（第 <i> / <total> 条）`；若来源为证据卡，省略内部 `ev-` id，不播报技术 id。
7. **返回路径**：
   - 主张的「查看证据」按钮（§4.1）直接回到对应证据卡并高亮；
   - 桌面端工作台未关闭：证据卡仍在右侧，可点卡片上的「关联主张」再次跳转，或点 `#btnWbClose` 关闭后焦点回来源按钮；
   - 从主张继续看审稿发现：同屏审稿栏保留，无额外跳转需求（本波不新增「查看审稿发现」按钮，避免范围膨胀）。

#### 4.2.3 审稿发现卡（`#reviewList li.finding-item`）

- `finding.claimId` 存在且能在快照找到该主张：
  - `.fi-meta` 行：`相关主张：` + `<button type="button" class="link-btn fi-claim-link" data-jump-claim="<claimId>" aria-label="查看主张 <claimId>（审稿发现 <findingId>）">查看主张 <claimId></button>`；
  - 若该主张 `evidenceIds` 非空：追加 ` · ` + `<button type="button" class="link-btn fi-ev-link" data-jump-evidence="<首个 evId>" data-jump-evidence-list="<全部 evId>" data-claim-id="<claimId>" aria-label="查看证据：审稿发现 <findingId> → 主张 <claimId>">查看证据</button>`；
  - 若主张存在但无 `evidenceIds`（默认 fixture 的 `fnd-001/002/003`）：只显示「查看主张」，**不**显示「查看证据」。
- `finding.claimId` 不存在：保持静态文本「未关联主张」（不显示按钮）。
- `finding.claimId` 有值但快照找不到主张：显示静态 `相关主张：<claimId>（未找到）`，不显示按钮（不制造死链）。
- 点击「查看主张」= `jumpToClaim(claimId, { kind:'finding', id: findingId, trigger })`；点击「查看证据」= `jumpToEvidence(ids, { kind:'finding', id: findingId, trigger })`。
- 返回路径：证据页签返回条显示 `来自审稿发现 fnd-001` + `返回审稿发现`；点击后滚动 `#main` 到 `#finding-fnd-001`、聚焦并高亮该发现项（`tabindex="-1"` 已加）、清除证据高亮、播报 `已返回审稿发现 fnd-001`。若审稿折叠在窄屏关闭，返回前把 `details[data-gate-fold="review"].open = true`。

#### 4.2.4 决定卡（待处理 `[data-decision-for]` 与完成态 `[data-decision-record]`）

- `.gd-claim` 行改为：
  ```html
  <p class="gd-claim">
    <span id="decision-claim-<findingId>">涉及主张 clm-009：<主张文本></span>
    <button type="button" class="link-btn di-claim-link" data-jump-claim="clm-009" aria-label="查看主张 clm-009（决定 fnd-001）">查看主张 clm-009</button>
    <!-- 仅当该主张有 evidenceIds 时 -->
    <button type="button" class="link-btn di-ev-link" data-jump-evidence="ev-…" data-jump-evidence-list="ev-…" data-claim-id="clm-009" aria-label="查看证据：决定 fnd-001 → 主张 clm-009">查看证据</button>
  </p>
  ```
- 待处理项的 `aria-describedby` 继续指向 `decision-claim-<findingId>`，该 `<span>` 只含纯文本，不嵌套按钮/链接（避免描述里混入可交互元素）。
- `f.claimId` 为空：保持静态 `未关联主张：未提供主张文本`，无按钮。
- 完成态决定记录（`data-decision-record`）同样渲染「查看主张」（及有证据时的「查看证据」），位置在 `涉及主张 …` 文本后；记录项加 `id="decision-<findingId>"`。
- 点击行为与返回路径同 §4.2.3（来源 `{kind:'decision', id: findingId, trigger}`；返回条 `来自决定 fnd-001` / `返回决定`，返回后滚动并聚焦 `#decision-<findingId>`）。
- **默认 fixture 数据事实**：`fnd-001/002/003 → clm-009/010`，这两条主张 `evidenceIds` 为空，因此默认走查中审稿/决定卡只出现「查看主张」；「查看证据」由单测合成快照覆盖（§6 AC-04、AC-11），不修改真实 fixture 数据。

#### 4.2.5 高亮与重渲染

- 高亮样式（非纯颜色）：
  - `.is-crosslink-target`：`background:#F4F4F5; outline:2px solid #18181B; outline-offset:2px;`（证据卡可叠加 `border-color:#18181B`）；`:focus { outline:2px solid #18181B; outline-offset:2px; }`；
  - `.crosslink-flag`：`display:inline-flex; padding:1px 6px; border-radius:999px; background:#18181B; color:#FFFFFF; font-size:10px; font-weight:700; line-height:1.5;` 文本固定「已定位」；`aria-hidden="true"`（语义由 `#announcer` 承担，避免重复朗读）。
- 重渲染：`applySnapshot()` 每次调用 `renderSources / renderClaims / renderReview / renderDecisionForm` 后执行 `reapplyCrosslink()`：
  - 若 `state.crosslink` 为空 → 不做；
  - 目标存在 → 重新套用 `.is-crosslink-target`、`.crosslink-flag`、`#wbCrosslinkBack` 文本；**不滚动、不移动焦点、不抢焦点**；
  - 目标不存在（如主张被改写后 id 变化）→ 清空 `state.crosslink`、隐藏返回条、清除全部高亮。
- `syncGateFolds()`：若当前有 `crosslink.kind==='claim'` 且目标在某个 `details[data-gate-fold]` 内，则该 `details.open` 保持 `true`，不按宽度强制关闭。

---

### 4.3 证据卡「复制引用」

#### 4.3.1 纯文本格式（唯一规范，单行）

对 `card` 的字段先规范化：`norm(v) = String(v == null ? '' : v).replace(/\s+/g, ' ').trim()`；标题/作者/发表来源再去掉尾部句号（`replace(/[.。]\s*$/, '')`）。

```
authors = norm(card.authors) 去尾部句号
year    = norm(card.year)
title   = norm(card.title) 去尾部句号，空则用「未提供标题」
venue   = norm(card.venue) 去尾部句号
doi     = norm(card.doi)                      // 原样字符串，不补 https://doi.org/
url     = safeHttpUrl(card.url) || ''         // 仅 http/https；缺失或非法一律省略
head    = [authors, year ? '(' + year + ')' : ''].filter(Boolean).join(' ')
body    = [title, venue, doi ? 'DOI: ' + doi : '', url ? 'URL: ' + url : ''].filter(Boolean).join('. ')
citation = (head ? head + '. ' : '') + body + '.'
```

- **字段顺序固定**：作者 → (年份) → 标题 → 发表来源 → `DOI: …` → `URL: …`。
- **缺失即省略，不编造**：缺作者/年份/发表来源/DOI/URL 时省略对应片段；标题缺失回退「未提供标题」；不使用「未提供作者」等占位文案进入引用；不生成未提供的 DOI 链接。
- **不包含**：`ev-…` 内部 id、`sourceHash`、`retrievedAt`、`category`（真实公开来源）、`relevance`（中相关）、`provider`、`quoteType`、`未提供…` 占位；不含 Markdown/HTML/换行；不调用模型补全。
- **不是正式引用样式**：本波只做纯文本一行，不实现 GB/T 7714 / APA 等格式（仍留在 `docs/ideas.md` 未排期，不写成已支持）。

**默认 fixture 精确期望值（验收逐字断言）：**

1. `ev-openalex-5fe0482279`：
   `Ada Lovelace (2024). Study time and mathematics achievement: an observational analysis. Journal of Learning Analytics. DOI: 10.1234/ui.1001. URL: https://example.org/ui/1001.`
2. `ev-crossref-f4fa506ffc`：
   `Marie Curie (2020). Second record on student outcomes. Research Methods Quarterly. DOI: 10.1234/ui.2002. URL: https://example.org/ui/cr2002.`
3. `ev-arxiv-44a470c777`（无 DOI）：
   `FutureHouse Authors (2024). Language agents achieve superhuman synthesis of scientific knowledge. arXiv. URL: https://arxiv.org/abs/2409.13740.`

**降级示例（单测合成卡）：**

| 输入 | 输出 |
|---|---|
| 无作者、有年份/标题 | `(2024). 标题. 期刊. DOI: 10.1234/x.` |
| 无年份、有作者/标题 | `Ada Lovelace. 标题. 期刊.` |
| 无 DOI、无 URL | `Ada Lovelace (2024). 标题. 期刊.` |
| URL 为 `javascript:alert(1)` | 省略 URL 段（不生成链接、不写入引用） |
| 全部缺失 | `未提供标题.` |

#### 4.3.2 按钮、成功/失败反馈与键盘

- 按钮：`<button type="button" class="btn sm ev-copy-btn" data-copy-citation="<evId>" aria-label="复制引用：<完整标题>" aria-describedby="ev-copy-hint-<safeId>">复制引用</button>`；每张卡都有（即使字段缺失）。桌面最小 32px 高；≤720 最小 40px 高。
- 内联提示：`<span class="ev-copy-hint meta" id="ev-copy-hint-<safeId>"></span>`（不带 `aria-live`，避免与 `#announcer` 重复播报）。
- **复制实现**：优先 `navigator.clipboard.writeText(citation)`（返回 Promise）。不写 storage，不发网络请求，不调用 `execCommand`。
- **成功**（Promise resolve）：
  - 按钮文本 → `已复制`，`data-copy-state="ok"`；约 1800ms 后恢复 `复制引用` 并移除 `data-copy-state`（计时器存 `state.copyTimers[safeId]`，重渲染/重置时清理，恢复前检查按钮仍在 DOM）；
  - 内联提示文本 → `已复制引用（纯文本）`；
  - `#announcer` → `已复制引用：<标题前 24 字>`；
  - 焦点保持在按钮上（不移动焦点）。
- **失败**（`navigator.clipboard` 不存在、`writeText` 非函数、Promise reject 或同步抛错）：
  - 按钮文本 → `复制失败`，`data-copy-state="error"`；约 2400ms 后恢复 `复制引用`；
  - 内联提示文本 → `复制失败：无法写入剪贴板，请在下方手动复制。`；
  - 在提示后插入/显示手动复制区（同一卡片内，位于按钮之后、`<dl>` 之前）：
    ```html
    <div class="ev-copy-fallback">
      <label for="ev-copy-fallback-<safeId>">纯文本引用（手动复制）</label>
      <textarea id="ev-copy-fallback-<safeId>" class="ev-copy-fallback-text" readonly rows="2"></textarea>
    </div>
    ```
    textarea 的 `value` 为同一 `citation`；聚焦或点击时 `select()` 全选；成功后移除该区（下次失败再显示）；
  - `#announcer` → `复制失败：请手动复制引用文本`；
  - 不抛出未捕获异常、不产生 console error；焦点仍在按钮，Tab 下一步进入 textarea（可手动 Ctrl/Cmd+C）。
- **键盘可达**：原生 `<button>`，Tab 可达，Enter / Space 触发；`:focus-visible` 为实色 `#18181B` 2px、offset 2px（不使用 C-10 的低 alpha 轮廓）；复制后不自动关闭抽屉/不移动焦点。
- **状态清理**：`renderSources` 重渲染时重建卡片，旧计时器回调不得写入已移除节点；`returnToEntry`/新运行清空 `state.copyTimers`。

---

### 4.4 工作台证据搜索与类别/相关度筛选

#### 4.4.1 结构与顺序（`#wbPaneEvidence` 内）

顺序固定：`#evTools` → `#sourcesNote`（原文案保留）→ `#sourcesList`。

```html
<div class="ev-tools" id="evTools" role="group" aria-label="证据搜索与筛选">
  <div class="ev-search-row">
    <input id="evSearch" type="search" aria-label="搜索证据卡" aria-controls="sourcesList"
           placeholder="搜索标题、作者、年份、发表来源、DOI、URL、摘要、局限"
           autocomplete="off" spellcheck="false">
    <button type="button" class="btn sm" id="evSearchClear" aria-label="清空证据搜索" hidden>清空</button>
  </div>
  <div class="ev-filter-row">
    <label class="ev-filter" for="evFilterCategory">类别</label>
    <select id="evFilterCategory">
      <option value="all">全部类别</option>
      <option value="real_public">真实公开来源</option>
      <option value="demo_corpus">演示语料</option>
      <option value="synthetic">合成反例</option>
      <option value="user_provided">用户提供</option>
      <option value="model_generated">模型生成</option>
    </select>
    <label class="ev-filter" for="evFilterRelevance">相关度</label>
    <select id="evFilterRelevance">
      <option value="all">全部相关度</option>
      <option value="high">高相关</option>
      <option value="medium">中相关</option>
      <option value="background">背景</option>
      <option value="weak">弱相关</option>
    </select>
    <button type="button" class="btn sm" id="evFilterReset" hidden>重置筛选</button>
    <span id="evFilterCount" class="meta" role="status" aria-live="polite" aria-atomic="true">显示 0 / 0 张</span>
  </div>
</div>
```

- 工具栏只在证据总数 `N > 0` 时显示；`N = 0` 时 `#evTools hidden`，沿用现有空态文案（`renderSources` 1211-1216）。
- 选项标签与 `CATEGORY_LABEL` / `RELEVANCE_LABEL` 完全一致；`全部…` 为默认。
- 输入框/下拉/按钮均为原生控件；`#evSearchClear` 在查询 `trim()` 为空时 `hidden`；`#evFilterReset` 在查询与两个下拉均为默认时 `hidden`。

#### 4.4.2 匹配规则

1. 查询规范化：`q = state.evidenceQuery.trim().toLowerCase().replace(/\s+/g, ' ')`；`q === ''` 视为不过滤。
2. 搜索字段（只取真实字段值，缺失按空字符串）：`title`、`authors`、`year`、`venue`、`doi`（匹配文本为 `DOI: <doi 值>`，包含 DOI 值本身；缺失 DOI 时为空、不匹配占位文案）、`url`、`abstract || quote`、`limitations`。
   - 大小写不敏感子串匹配；中文按字符直接子串；**不做**拼音、模糊、同义词、语义检索、相关度重排；
   - **不搜索**：`id`、`sourceHash`、`provider`、`retrievedAt`、`quoteType`、类别/相关度枚举、占位文案（`未提供 DOI`、`未说明局限`、`未提供摘要` 等）。
3. 类别过滤：`state.evidenceCategory !== 'all'` 时要求 `card.category === state.evidenceCategory`；缺 `category` 的卡只在「全部类别」出现。
4. 相关度过滤：`state.evidenceRelevance !== 'all'` 时要求 `card.relevance === state.evidenceRelevance`；缺 `relevance` 的卡只在「全部相关度」出现。
5. 组合：搜索 AND 类别 AND 相关度；结果顺序 = 快照原始顺序（不按查询重排）。
6. 默认 fixture 断言样例：`curie` → 仅 `ev-crossref-f4fa506ffc`；`doi` → 2 张有 DOI 的卡（不含 arXiv 卡）；`medium` → 3 张；`high` → 0 张；`study` + `real_public` + `medium` → 仅 `ev-openalex-5fe0482279`；`zzzz` → 0 张。

#### 4.4.3 输入、清空、重置、无结果、计数

- **输入**：`input` 事件立即更新 `state.evidenceQuery`、重绘 `#sourcesList`、更新计数/清空按钮/重置按钮可见性；不重建输入框本身（保持焦点与输入法组合状态）；每次手动输入都清除 `state.crosslink` 高亮并隐藏 `#wbCrosslinkBack`。不做防抖（卡片上限默认 6、最大 20，无需）。
- **清空**（`#evSearchClear`）：只清空 `#evSearch.value` 与 `state.evidenceQuery`；保留两个下拉；重绘；焦点保持在 `#evSearch`。
- **重置**（`#evFilterReset` 或空态里的 `[data-ev-reset]`）：清空查询并把两个下拉恢复 `all`；重绘；因 `#evFilterReset` 随后隐藏，焦点移到 `#evSearch`；`#announcer` 写 `已重置筛选，显示 <N> / <N> 张`。
- **Esc 优先级**：焦点在 `#evSearch` 且值非空时按 Esc → `preventDefault()` + `stopPropagation()`，只清空搜索（等价 `#evSearchClear`），**不关闭**移动抽屉；值为空时 Esc 按原逻辑冒泡，由文档级监听关闭抽屉（`web/app.js:2982-2987`）。
- **计数**：`#evFilterCount` 文本始终为 `显示 <X> / <N> 张`（X=当前渲染卡数，N=证据总数）；`X=0` 时为 `显示 0 / <N> 张`；该元素 `role="status" aria-live="polite" aria-atomic="true"`，筛选变化由它播报，`#announcer` 不重复播报计数。
- **页签计数不变**：`#wbEvidenceCount` 始终显示总数 `N`（不是 X）；`#sourcesSummary` 仍为 `N 张`。
- **无结果态**（`N > 0 && X === 0`）：
  - `#sourcesList` 渲染：
    ```html
    <div class="ev-empty" id="evEmptyState" role="status">
      <p class="ev-empty-title">没有匹配的证据卡</p>
      <p class="ev-empty-hint meta">试试更短的关键词，或重置类别/相关度筛选。</p>
      <button type="button" class="btn sm" data-ev-reset>重置筛选</button>
    </div>
    ```
  - 工具栏、输入值、下拉选择保持可见；`#sourcesList .evidence-card` 数量为 0；`#evFilterCount` 为 `显示 0 / N 张`；`#wbEvidenceCount` 仍为 N。
  - 空态 `role="status"` 与 `#evFilterCount` 同时变化可能造成重复播报 → 实现时给 `#evEmptyState` 去掉 `role="status"`（仅作可见块），播报统一由 `#evFilterCount` 承担；`data-ev-reset` 按钮可 Tab 聚焦，点击等同重置。
- **空态区分**：证据总数 `N = 0`（未运行/检索为空）→ 不显示工具栏与无结果块，仍显示现有空态文案；`N > 0` 但筛选后 0 → 显示无结果块。

#### 4.4.4 与页签/运行状态的关系

| 动作 | 查询/筛选状态 | 证据列表 | 计数 |
|---|---|---|---|
| 切到「轨迹」/「产物」再切回「证据」 | 保留 | 保留过滤结果 | `#wbEvidenceCount` 始终 N；`#evFilterCount` 保留 X / N |
| 关闭工作台再打开（同一 run） | 保留 | 保留 | 同上 |
| 导出完成自动打开「产物」页签后再切回证据 | 保留 | 保留 | 同上 |
| 交叉跳转到证据卡 | **重置为默认**（空/`all`/`all`） | 显示全部，目标高亮 | `显示 N / N 张` |
| 手动修改搜索/筛选 | 更新 | 重绘；清除交叉高亮与返回条 | 更新 |
| 新建研究 / 返回入口 / 新运行 | 重置默认 | 清空/新 run 重绘 | `0 / 0` 或新 N |
| 页面刷新 | 不保留（无 storage） | 重新由服务端快照渲染 | 以服务端为准 |

- 状态不写 storage、URL、history；刷新后回到默认（可接受，符合不写 storage 的红线）。
- 搜索/筛选不触发任何服务端请求。

---

### 4.5 移动端（≤1023 / 320×640）与 1024 布局依赖

#### 4.5.1 320×640 交叉跳转（自动开抽屉 / 遮罩 / Esc / 关闭返回）

1. **主张 → 证据**：
   - 点击主张「查看证据」→ 自动打开工作台抽屉：`state.mobileWbOpen=true`、`#workbench.open`、`#scrim.show`、`#center` `inert` + `aria-hidden="true"`、`#sidebar` inert、`#workbench` 移除 inert/aria-hidden、`#btnWbToggle aria-expanded="true"`；
   - 切到证据页签、重置筛选、滚动 `#wbPanel` 到目标卡、高亮、**焦点落目标证据卡**（不落 `#btnWbClose`）；
   - 播报同桌面。
2. **抽屉内 Tab 陷阱**：`drawerFocusables`（`web/app.js:811-821`）会纳入新增的 `#evSearch`、`#evSearchClear`、两个 `<select>`、`#evFilterReset`、每张卡的关联主张/复制引用/DOI/URL/展开摘要/技术详情；`tabindex="-1"` 的证据卡与主张项不在陷阱列表。焦点在卡片上按 Tab 进入抽屉内首个可聚焦控件（`#btnWbClose`），`Shift+Tab` 反向循环；焦点不会逃到背景（`#center` inert）。
3. **关闭与返回**（三种方式等价）：
   - 点击 `#scrim`、点击 `#btnWbClose`、按 Esc（且焦点不在非空 `#evSearch` 内）；
   - 关闭后：`#workbench` 加 `inert` + `aria-hidden="true"`、`#scrim` 隐藏、`#center` 移除 inert/aria-hidden、`#btnWbToggle aria-expanded="false"`；
   - 焦点返回：若本次打开来自交叉跳转且有 `origin.trigger` 且仍在 DOM/可见 → 回焦该触发按钮（主张「查看证据」/ 审稿「查看证据」/ 决定「查看证据」）；否则回 `#btnWbToggle`；
   - 通过 `#btnWbToggle`、命令面板、导出自动打开等普通路径 → 保持 T-89 行为回 `#btnWbToggle`（不破坏现有 smoke 断言）。
4. **证据 → 主张**：
   - 点击证据卡「关联主张 clm-xxx」→ 先关闭抽屉（`restoreFocus:false`，无回焦动画/无回焦到按钮），展开主张折叠，`#main` 滚动到 `#claim-clm-xxx`，高亮并聚焦主张项；播报 `已定位主张 clm-xxx（第 i / N 条）`；
   - **已知布局依赖 C-02**：当前基线 320×640 等待闸门时 `#main` 可见高度 0px（X-05），DOM/滚动/焦点逻辑可执行但目标不可见；T-90 只做交互规格，**不**在本波修 320 布局。验收在 320 断言 DOM/焦点/scrollTop，并标注 `blockedByC02`；C-02 修复后要求目标主张在视口内可见。
5. **320 工具栏与卡片**：
   - `#evTools` 宽度自适应：搜索行输入框 `flex:1` + 清空按钮；筛选行允许换行（两个 select 可并排或上下堆叠），所有控件高 ≥40px；`#evFilterCount` 可单独一行；
   - 证据卡 `.ev-actions` 换行；标题完整换行不截断；URL/DOI `overflow-wrap:anywhere`；`#wbPanel` 与页面 `docOverflow <= 0`；
   - 不改变 320 顶栏/阶段轨/Composer 布局（C-02/C-09 不在本波）。
6. **遮罩/层级**：`#scrim`（z35）在抽屉（z45）之下、`#center` 之上；`#toast` z70 可见；抽屉宽 `min(360px, 92vw)`（320 下 294.4px）不变。

#### 4.5.2 1024×768 布局依赖（C-01 归 T-91，不在本波实现）

- 实测（`297d918` 基线）：
  - 工作台**关闭**、等待闸门：`#center=768px`，闸门为两列 `340px + 340px` + 决定整行 `692px`（`web/styles.css:1247-1254` 容器查询生效），无横向溢出；
  - 工作台**打开**（348px）：`#center=432px`，顶栏 `scrollWidth 724 / clientWidth 432`（溢出 292px），`#cloudTitle` 宽 0，8 个步骤名各 26.3px，闸门两列各 166px + 决定整行 344px；`docOverflow=0` 但顶栏内部溢出（C-01）。
- T-90 规格：
  - **不修改**顶栏、栅格、断点、工作台宽度、容器查询阈值；C-01 由 T-91 处理；
  - 1024 验收分两类：
    1. **闸门发起**（工作台关闭）：主张「查看证据」→ 工作台打开、证据页签定位/高亮/聚焦、返回路径、复制、筛选全部功能通过；
    2. **证据发起**（工作台打开）：证据卡「关联主张」→ 工作台保持打开、主张高亮/聚焦、复制/筛选通过；**视觉挤压（顶栏溢出/标题 0 宽/闸门 166px）记为 `c01Known=true`，不计入 T-90 失败**，但测试输出必须显式记录该已知项，不得静默忽略；
  - 1440×900 工作台打开：`#center=848px`，顶栏溢出 0，`#cloudTitle` 宽 105.8px（C-08 截断，本波不改）；容器查询下闸门为两列 `374px + 374px` + 决定整行 `760px`，全部功能通过。

---

### 4.6 空态 / 无结果 / 长标题 / 多证据 / 无 DOI 的降级与 aria/focus/键盘/reduced-motion

#### 4.6.1 降级显示矩阵

| 场景 | 显示与行为 | 禁止 |
|---|---|---|
| 证据总数 0（未运行/检索为空） | `#evTools hidden`；`#sourcesList` 保留现有空态文案（`尚无证据卡（检索或运行尚未完成）。` / 检索为空降级文案）；`#wbEvidenceCount=0`；无复制/关联按钮 | 不显示假证据卡、不显示「0 / 0」工具栏、不生成可点按钮 |
| 搜索/筛选无结果（N>0, X=0） | 无结果块（`没有匹配的证据卡` + 提示 + `重置筛选`）；计数 `显示 0 / N 张`；页签计数仍 N | 不清空输入/下拉；不把无结果写成「无证据」；不隐藏工具栏 |
| 长标题（>120 字，真实检索可能出现） | 卡片 `h3` 完整换行，无 `ellipsis`/`line-clamp`/`max-height`；`overflow-wrap:anywhere`；`aria-labelledby` 指向完整标题；复制含完整标题（空白折叠为单空格）；搜索匹配完整标题；320 不横向溢出 | 不截断标题；复制不截断；不用标题长度推断证据质量 |
| 多证据（默认上限 6，配置最大 20） | 主张按钮 `查看证据（n）`；全部命中卡高亮，首张聚焦；证据被 m 条主张引用时渲染 m 个「关联主张」按钮并换行；全部卡按快照顺序渲染，无分页/虚拟列表（≤20 可接受） | 不折叠隐藏跳转；不按相关度重排造假排序；不省略计数 |
| 无 DOI（fixture 的 arXiv 卡） | 卡片 `未提供 DOI`（现有），无 `doi.org` 链接；复制省略 `DOI:` 段；搜索 `doi` 不命中该卡 | 不编造 DOI；不生成空 `https://doi.org/` 链接；不把「未提供 DOI」当搜索命中 |
| 无 URL / 非 http(s) URL | 卡片沿用 `未提供 URL` / `未提供 URL（仅支持 http/https）`；复制省略 `URL:` 段；不生成 `href` | 不渲染 `javascript:`/`data:`；不补默认 URL |
| 无作者/年份/发表来源/摘要/局限 | 卡片沿用 `未提供…` / `未说明局限`；复制省略缺失的作者/年份/发表来源段；标题缺失回退 `未提供标题` | 不用模型补全缺失字段；不把占位文案写入引用 |
| 主张无证据卡（`clm-004…010`） | 无「查看证据」；`引用：art-analysis-v1 · 仅分析产物，无证据卡` 或 `引用：无 · 无证据卡`；主张文本、审稿/决定跳转仍正常 | 不把 `art-analysis-v1` 伪装成证据卡；不新增产物跳转 |
| 证据卡 0 条主张引用 | `.ev-actions` 显示 `未被主张引用` 静态文本；复制引用仍可用 | 不隐藏复制；不按标题相似度猜主张 |
| 审稿发现无 `claimId` | 保持静态「未关联主张」，无按钮 | 不生成死链 |
| 审稿/决定关联的主张无 `evidenceIds`（默认 `fnd-001/002/003`） | 只显示「查看主张」；不显示「查看证据」 | 不跳到无关证据卡；不伪造证据关系 |
| 目标缺失/陈旧 ID | 不抛错；`#announcer` + `toast`「未找到对应证据卡/主张」；不改高亮/焦点/工作台开合 | 不打开空白高亮、不清空当前列表 |
| 模型建议块 | 不生成任何交叉跳转或关联按钮；保持 `模型建议，非证据` 标注 | 不把模型建议接入证据/主张链 |
| 后台刷新重渲染 | `reapplyCrosslink()` 保留高亮/返回条；不滚动、不抢焦点；目标消失则清空 | 不在后台刷新时移动用户焦点 |

#### 4.6.2 aria / 语义

| 元素 | 语义/属性 |
|---|---|
| `#evTools` | `role="group"` `aria-label="证据搜索与筛选"` |
| `#evSearch` | `type="search"` `aria-label="搜索证据卡"` `aria-controls="sourcesList"` `autocomplete="off"` `spellcheck="false"` |
| `#evSearchClear` | `type="button"` `aria-label="清空证据搜索"`；`hidden` 随查询切换 |
| `#evFilterCategory` / `#evFilterRelevance` | 原生 `<select>` + 可见 `<label for>`（`类别` / `相关度`） |
| `#evFilterReset` | `type="button"`；`hidden` 随是否有非默认筛选切换 |
| `#evFilterCount` | `role="status"` `aria-live="polite"` `aria-atomic="true"`；文本 `显示 X / N 张` |
| 关联主张/复制引用/查看证据/查看主张/返回按钮 | 原生 `<button type="button">`；带上下文 `aria-label`（含 `clm-…`/`fnd-…` 与目标对象，避免同名按钮不可区分） |
| 高亮目标 | `tabindex="-1"`；`.is-crosslink-target` + `.crosslink-flag`（`aria-hidden="true"`）；`scroll-margin-top: 12px` |
| `#wbCrosslinkBack` | `hidden` 切换；文本 `来自…` + 按钮 `[data-crosslink-back]` 带 `aria-label` |
| `#evEmptyState` | 可见块，不加 `role="status"`（避免与 `#evFilterCount` 重复播报） |
| `#announcer` | 既有 `sr-only` `role="status" aria-live="polite"`；只播报动作结果（定位/返回/复制/重置/缺失目标） |
| 列表 `#sourcesList` / `#claimsList` / `#reviewList` / `#decisionForm` | 不加 `aria-live`；列表重绘不播报整表 |

#### 4.6.3 焦点、键盘与 reduced-motion

- **焦点环**：新控件与目标项 `:focus-visible` / `:focus` 用实色 `outline: 2px solid #18181B; outline-offset: 2px`；不使用 `rgba(24,24,27,.35/.45)` 低 alpha 轮廓（C-10 遗留只在新控件上避免，不宣称全局已修）。
- **焦点落点**：跳转目标 `focus({ preventScroll: true })`；复制按钮成功/失败后焦点留在按钮；重置后因按钮隐藏焦点移到 `#evSearch`；移动端抽屉普通打开仍落 `#btnWbClose`，交叉跳转落目标卡。
- **Tab 顺序**：证据页签：`#wbTabEvidence`（选中项 `tabindex=0`）→ `#evSearch` → `#evSearchClear`（可见时）→ `#evFilterCategory` → `#evFilterRelevance` → `#evFilterReset`（可见时）→ 卡片 1（关联主张按钮 → 复制引用 → DOI → URL → 展开摘要 → 技术详情）→ 卡片 2 …；无结果时 Tab 到空态 `重置筛选`；移动抽屉打开时 Tab 陷阱覆盖上述全部并循环。
- **Esc 优先级**（由高到低）：命令面板（捕获阶段）→ Key 弹窗 → `#evSearch` 非空（清空并阻止冒泡）→ 移动端抽屉（关闭并回焦）→ 无动作。
- **reduced-motion**：全局规则已把 `transition` 设为 `0s`、`animation:none`（`web/styles.css:599-602`）；T-90 不使用平滑滚动（`behavior:'auto'`），高亮为静态样式，不新增脉冲/闪烁动画；在 `prefers-reduced-motion: reduce` 下新控件与高亮的 `transition-duration` 为 `0s`、`animation-name` 为 `none`。
- **触控**：桌面新按钮/下拉/输入最小高 32px；≤720 与 ≤420 最小高 40px（复制/关联/查看证据/清空/重置/搜索/下拉）；内联 `link-btn` 在移动端作为跳转按钮时同样保证 ≥40px 点击区域（可用 padding/min-height 实现，不改变文字）。
- **对比度**：新提示/计数文字用 `#5F5F6A` on `#FFFFFF`（T-89 测得 ≥4.70:1）；成功文本可用 `#0F766E`（白底约 5.48:1）；失败文本 `#B91C1C`；高亮背景 `#F4F4F5` 上正文仍为 `#18181B`；高亮同时有「已定位」文字与 2px 实色描边，不仅靠颜色区分。以上为脚本/静态核对项，不构成合规结论。

---

### 4.7 新增可见文案（逐字）

| 场景 | 文案 |
|---|---|
| 主张 → 证据按钮 | `查看证据` / `查看证据（n）` |
| 主张无证据降级 | `引用：art-analysis-v1 · 仅分析产物，无证据卡` / `引用：无 · 无证据卡` |
| 证据卡关联主张 | `关联主张 clm-001`；无引用 `未被主张引用` |
| 复制按钮 | `复制引用` → `已复制` / `复制失败` |
| 复制提示 | `已复制引用（纯文本）` / `复制失败：无法写入剪贴板，请在下方手动复制。` |
| 手动复制区标签 | `纯文本引用（手动复制）` |
| 搜索框 | `aria-label="搜索证据卡"`；placeholder `搜索标题、作者、年份、发表来源、DOI、URL、摘要、局限` |
| 清空/重置 | `清空` / `重置筛选` |
| 筛选标签 | `类别` / `全部类别` / `相关度` / `全部相关度` |
| 计数 | `显示 X / N 张` |
| 无结果 | `没有匹配的证据卡` / `试试更短的关键词，或重置类别/相关度筛选。` |
| 返回条 | `来自主张 clm-009` / `来自审稿发现 fnd-001` / `来自决定 fnd-001`；按钮 `返回主张` / `返回审稿发现` / `返回决定` |
| 审稿/决定跳转 | `查看主张 clm-009`；有证据时 `查看证据` |
| 高亮标记 | `已定位` |
| 播报（`#announcer`） | `已定位证据卡：<标题前24字>；来自主张 clm-009`；`已定位证据卡：<首张标题前24字> 等 n 张；来自…`；`已定位主张 clm-009（第 9 / 10 条）`；`已返回主张 clm-009`；`已返回审稿发现 fnd-001`；`已返回决定 fnd-001`；`已复制引用：<标题前24字>`；`复制失败：请手动复制引用文本`；`已重置筛选，显示 N / N 张`；`未找到对应证据卡`；`未找到对应主张 clm-999` |

- 可见文案不新增英文枚举（`evidence / claim / finding / blocker / untrusted` 等），不写绝对化或误导性成功措辞（如“已核验/已通过/保证成功”）；`clm-…` / `fnd-…` 沿用现有可见 id 风格（C-07 的 `ev-…` 技术 id 仍留在引用文本中，本波不扩大）。

---

## 5. 实现契约（交工程，不在本任务执行）

1. **允许改动文件**：`web/template.html`、`web/app.js`、`web/styles.css`、`release/study-agent-cloud.html`（`node scripts/build_cloud.mjs` 重建）、`scripts/cloud_ui_smoke.mjs`、`tests/unit/t29b-web-build.test.js`（或新增 `tests/unit/t90-*.test.js`）、必要时 `tests/redteam/` 反例；不改 `src/`、`site/`、`server/` 接口与契约、导出格式、闸门语义、历史设计文档。
2. **纯函数与状态**：
   - `formatEvidenceCitation(card)`：按 §4.3.1 生成纯文本；
   - `matchEvidence(card, { q, category, relevance })`：按 §4.4.2；
   - `evidenceClaims(evId)`、`claimById(claimId)`、`evidenceById(evId)`：只读 `state.snapshot`；
   - `applyEvidenceFilter()`：重绘 `#sourcesList`、更新 `#evFilterCount`、按钮可见性、空态；不重建输入框；
   - `jumpToEvidence(ids, origin)` / `jumpToClaim(claimId, origin)` / `goBackCrosslink()`；
   - `copyCitation(evId, btn)`：剪贴板 + 成功/失败反馈 + 手动复制区；
   - `reapplyCrosslink()`：`applySnapshot` 后只恢复高亮/返回条。
3. **改动现有函数（只列要点）**：
   - `renderSources`（`web/app.js:1205-1288`）：证据卡加 `tabindex="-1"`、`.ev-actions`（关联主张按钮/未被主张引用/复制引用/内联提示/高亮 flag）；按 `matchEvidence` 渲染过滤结果；`#evTools` 显示/隐藏与计数；空态分支区分「无证据」与「无结果」；
   - `renderClaims`（`1480-1512`）：`li` 加 `id`、`tabindex="-1"`；`cl-meta` 增加「查看证据」或降级文本；保留 `data-claim-id`；
   - `renderReview`（`1514-1563`）：`li` 加 `id`、`tabindex="-1"`；`fi-meta` 用按钮替换纯文本 claimId，并可选追加「查看证据」；
   - `renderDecisionForm`（`1651-1755`）：待处理与记录项的 `.gd-claim` 拆成纯文本 `<span id="decision-claim-…">` + 跳转按钮；`aria-describedby` 保持指向纯文本 span；项加 `id="decision-<fid>"`；
   - `openWorkbench(tab, opts)`（`949-961`）：支持 `opts.focusTarget` / 交叉跳转覆盖焦点（默认行为不变：移动新开聚焦 `#btnWbClose`）；`closeWorkbench(opts)`（`962-972`）：关闭时清除证据高亮/返回条，回焦 `opts.restoreFocus === false ? 不回焦 : (state.wbReturnFocus || #btnWbToggle)`；
   - `renderWorkbench`（`906-948`）：移动/桌面开合、页签、计数保持；`updateWbCounts` 仍按 `#sourcesList .evidence-card` 计数——**注意**：`#wbEvidenceCount` 要显示总数 N，不能用过滤后的 DOM 数；改为读取 `state.snapshot.evidenceCards.length`（或保留原始总数），避免搜索后页签计数变小；
   - `syncGateFolds`（`1884-1888`）：不关闭含当前 `crosslink` 目标的折叠；
   - `applySnapshot`（`2003-2069`）：渲染后调用 `reapplyCrosslink()`；
   - `resetWorkspaceRender` / `resetRunStateForNewRun` / `returnToEntry`：重置搜索/筛选/`crosslink`/`wbReturnFocus`/复制计时器；
   - 事件委托（`web/app.js:2971-2975` 附近）：`[data-jump-evidence]`、`[data-jump-claim]`、`[data-copy-citation]`、`[data-crosslink-back]`、`[data-ev-reset]`；`#sourcesList` 既有 `.ev-more-btn` 委托保留（`3033-3044`）。
4. **测试先行**：先写失败断言（`cloud_ui_smoke.mjs` 新 `cloud-crosslink-*` 检查 + 单测纯函数/合成快照），再实现；不删改既有断言求绿；T-89 的 66 项 smoke 与 `t29b-web-build` 断言保持通过。
5. **构建与指纹**：实现后运行 `node scripts/build_cloud.mjs` 重建 `release/study-agent-cloud.html`（`t29b-web-build` 要求与源一致）；离线 `release/study-agent.html` 逐字节不变；`site/index.html` 不改。
6. **实现顺序建议**：① 锚点/按钮/跳转与高亮（§4.1/4.2）→ ② 复制引用（§4.3）→ ③ 搜索/筛选/计数（§4.4）→ ④ 移动抽屉/返回路径与焦点（§4.5）→ ⑤ 重渲染/降级/aria/reduced-motion 回归（§4.6）。

---

## 6. 验收判据（可执行，逐条）

> 规则：先在 `scripts/cloud_ui_smoke.mjs` 增加 `cloud-crosslink-*` 断言（真实 Chrome/CDP + fixture），纯函数/合成场景放 `tests/unit/`；测试通过不等于用户可用；不修改闸门语义、导出格式或模型建议标注。视口默认 1440×900 / 1024×768 / 320×640。

### A. 锚点与真实引用

| 编号 | 判据（可断言） | 视口/状态 |
|---|---|---|
| AC-01 | 3 张真实证据卡均含 `.ev-actions` 与 `[data-copy-citation="<evId>"]`；`[data-jump-claim]` 数量与反向引用一致：openalex→1（`clm-001`）、arxiv→1（`clm-002`）、crossref→1（`clm-003`）；无引用的合成卡显示 `未被主张引用` 且无 `[data-jump-claim]` | 1440 闸门态 + 单测 |
| AC-02 | 10 条主张中恰有 3 条（`clm-001/002/003`）含 `[data-jump-evidence]` 且文本为 `查看证据`；`clm-004…clm-010` 不含 `[data-jump-evidence]`，其 `.cl-meta` 含 `无证据卡`；`clm-009` 含 `仅分析产物，无证据卡` | 1440 闸门态 |
| AC-03 | `fnd-001/002/003` 各含 `[data-jump-claim]`（`clm-009`/`clm-010`）文本 `查看主张 clm-xxx`；待处理 3 项与完成态 3 条记录均含 `[data-jump-claim]`；`aria-describedby` 指向的 `#decision-claim-<fid>` 内无 `button/a` | 1440 闸门态 + 完成态 |
| AC-04 | 合成单测快照：finding 的 claimId 对应主张有 1 个 `evidenceIds` → 发现卡含 `[data-jump-evidence]`；claimId 为空 → 无跳转按钮；claimId 不在快照 → 静态 `未找到` 文本、无按钮 | 单测（合成夹具，不入演示/截图） |

### B. 主张 → 证据

| 编号 | 判据（可断言） | 视口/状态 |
|---|---|---|
| AC-05 | 点击 `clm-001` 的「查看证据」→ `#wbTabEvidence aria-selected="true"`、`#wbPaneEvidence` 可见、`#wbPanel` 滚动后 `#evidence-ev-openalex-5fe0482279` 的 `top - panel.top ∈ [0, 40]`、该卡有 `.is-crosslink-target` 与 `.crosslink-flag` 文本 `已定位`、其余卡无高亮、`document.activeElement === 该卡`、`#announcer` 含 `已定位证据卡` 与 `来自主张 clm-001` | 1440 闸门态 |
| AC-06 | 返回路径：`#wbCrosslinkBack` 可见且含 `来自主张 clm-001`；点 `[data-crosslink-back]` → `#claim-clm-001` 高亮且聚焦、证据卡高亮清除、`#announcer` 含 `已返回主张 clm-001`；再点主张「查看证据」后关闭工作台（桌面 `#btnWbClose` / 移动 Esc）→ 焦点回原主张按钮（或 `#btnWbToggle`） | 1440 + 320 |
| AC-07 | 合成多证据主张（2 个 `evidenceIds`）→ 按钮文本 `查看证据（2）`；点击后 2 张卡均 `.is-crosslink-target`、首张聚焦、`#announcer` 含 `2 张`；若此前有搜索/筛选，跳转后 `#evSearch.value===''`、两个 select=`all`、`#evFilterCount` 为 `显示 N / N 张` | 1440 + 单测 |
| AC-08 | 把 `data-jump-evidence` 改为不存在的 id 后点击 → 无异常、无高亮、`#announcer`/toast 含 `未找到对应证据卡` | 1440 |

### C. 证据 / 审稿 / 决定 → 主张或证据

| 编号 | 判据（可断言） | 视口/状态 |
|---|---|---|
| AC-09 | 点击 openalex 卡「关联主张 clm-001」→ 桌面：工作台保持打开、`#claim-clm-001` 在 `#main` 可见、`.is-crosslink-target` + `已定位`、`document.activeElement === #claim-clm-001`、`#announcer` 含 `已定位主张 clm-001`；320：抽屉关闭（无 `.open`、`inert`、scrim 隐藏、`#center` 非 inert）、`details[data-gate-fold="claim"].open===true`、主张聚焦/高亮 | 1440 + 320 |
| AC-10 | 点击 `fnd-001` 的「查看主张 clm-009」、待处理决定 `fnd-001` 的「查看主张 clm-009」、完成态记录 `fnd-001` 的「查看主张 clm-009」→ 均使 `#claim-clm-009` 聚焦/高亮 | 1440 闸门态 + 完成态 |
| AC-11 | 合成夹具：finding/决定关联的主张含 1 个 `evidenceIds` → 显示「查看证据」；点击后证据页签定位/高亮/聚焦，`#wbCrosslinkBack` 含 `来自审稿发现 fnd-xxx` / `来自决定 fnd-xxx`；点返回 → 对应 `#finding-…` / `#decision-…` 聚焦并高亮 | 单测/合成 smoke |
| AC-12 | 跳转后触发一次 `refreshRun()`（真实 GET 快照）→ 高亮仍在、`document.activeElement` 不被抢走；手动改搜索词或筛选 → 高亮清除、`#wbCrosslinkBack.hidden===true` | 1440 |

### D. 复制引用

| 编号 | 判据（可断言） | 视口/状态 |
|---|---|---|
| AC-13 | 在页面内 stub `navigator.clipboard.writeText` 捕获参数；逐张点击 3 个 `[data-copy-citation]`，文本逐字等于 §4.3.1 三条期望值；均不含 `ev-`、`sha256`、`真实公开来源`、`中相关`、`未提供`；arXiv 卡不含 `DOI:` | 1440 闸门态 |
| AC-14 | 成功反馈：按钮文本 `已复制`、`data-copy-state="ok"`、hint `已复制引用（纯文本）`、`#announcer` 含 `已复制引用`；约 1800ms 后按钮恢复 `复制引用`；焦点仍在按钮 | 1440 |
| AC-15 | 失败反馈：stub `writeText` reject（及 `navigator.clipboard` 为 undefined 两种）→ 按钮 `复制失败`、`data-copy-state="error"`、hint 含 `复制失败`、出现 `textarea[readonly]`（值等于 citation、label `纯文本引用（手动复制）`）、`#announcer` 含 `复制失败`、无未捕获异常/console error；焦点仍在按钮，Tab 可进入 textarea | 1440 |
| AC-16 | 合成卡单测：缺作者/年份/发表来源/DOI/URL/标题、`javascript:` URL → 输出符合 §4.3.1 降级示例，不编造；空标题回退 `未提供标题` | 单测 |
| AC-17 | Tab 可到「复制引用」，Enter/Space 触发；`:focus-visible` 计算轮廓为实色 `rgb(24, 24, 27)` 2px；按钮高度桌面 ≥32、≤720 ≥40 | 1440 + 320 |

### E. 搜索与筛选

| 编号 | 判据（可断言） | 视口/状态 |
|---|---|---|
| AC-18 | 3 张卡时 `#evTools` 可见，`#evFilterCount` 文本 `显示 3 / 3 张`；`#evSearchClear` 与 `#evFilterReset` 初始 `hidden`；`#wbEvidenceCount`=`3` | 1440 / 320 |
| AC-19 | 搜索 `curie` → 仅 `#evidence-ev-crossref-f4fa506ffc` 1 张，计数 `显示 1 / 3 张`，`#wbEvidenceCount` 仍 `3`，`#evSearchClear` 可见；搜索 `doi` → 2 张（不含 arXiv 卡）；搜索 `10.1234/ui.2001` → 0 张 | 1440 |
| AC-20 | 相关度 `medium` → 3 张；`high` → 0 张；类别 `demo_corpus` → 0 张；组合 `study` + `real_public` + `medium` → 仅 openalex 卡；`#evFilterCount` 同步 | 1440 |
| AC-21 | 搜索 `zzzz` → 0 张 `.evidence-card`、`#evEmptyState` 含 `没有匹配的证据卡` 与 `重置筛选`、计数 `显示 0 / 3 张`；点空态 `重置筛选` 或 `#evFilterReset` → 恢复 3 张、`#evSearch.value===''`、两个 select=`all`、`#evFilterReset hidden`、`document.activeElement===#evSearch`、`#announcer` 含 `已重置筛选` | 1440 + 320 |
| AC-22 | 输入 `curie` 后点 `#evSearchClear` → 输入空、恢复 3 张、焦点在 `#evSearch`；若同时选类别 `real_public`，清空只清搜索、类别保留；在非空 `#evSearch` 按 Esc → 只清空搜索且抽屉不关闭（320）；再按 Esc（空）→ 抽屉关闭 | 1440 + 320 |
| AC-23 | 搜索 `curie` → 切轨迹 → 切产物 → 切回证据：值仍 `curie`、1 张、`显示 1 / 3 张`；关闭工作台再打开：保留；导出自动开产物页签后切回证据：保留；`returnToEntry`/新运行：重置默认、`显示 N / N 张`；`localStorage.length===0 && sessionStorage.length===0`、URL 未变 | 1440 |

### F. 移动端 / 1024 / 1440

| 编号 | 判据（可断言） | 视口/状态 |
|---|---|---|
| AC-24 | 320×640：触发主张「查看证据」（DOM click）→ `#workbench.open`、`#scrim.show`、`#center` `inert`+`aria-hidden="true"`、`#workbench` 非 inert、`#btnWbToggle aria-expanded="true"`、`#wbTabEvidence` 选中、目标卡高亮、`document.activeElement` 为目标卡且在 `#workbench` 内、`docOverflow<=0`、`#wbPanel.scrollWidth<=clientWidth` | 320×640 |
| AC-25 | 320：Esc / `#btnWbClose` / 点击 `#scrim` 三种关闭方式：`#workbench` inert+aria-hidden、scrim 隐藏、`#center` 非 inert、`aria-expanded="false"`、焦点回原触发按钮（存在时）否则 `#btnWbToggle`；经 `#btnWbToggle` 打开的回归路径仍回 `#btnWbToggle`（保持 T-89 断言） | 320×640 |
| AC-26 | 320：点击证据卡「关联主张 clm-001」→ 抽屉关闭、主张折叠展开、`#claim-clm-001` 高亮且聚焦、`#announcer` 含 `已定位主张 clm-001`；同时记录 `#main` 可见高度（当前 0px，标 `blockedByC02`，不据此判失败但必须输出） | 320×640 |
| AC-27 | 320：抽屉打开后连续 Tab 6 次均落在 `#workbench` 内且可经过 `#evSearch`/下拉/`复制引用` 等新控件；Shift+Tab 反向；关闭态抽屉内控件不可聚焦（inert） | 320×640 |
| AC-28 | 1024×768：工作台关闭时从主张「查看证据」→ 工作台打开（348px）、定位/高亮/聚焦/返回/复制/筛选通过、无 console error、`docOverflow<=0`；从证据卡「关联主张」→ 工作台保持打开、主张高亮/聚焦；输出记录 `c01Known`（顶栏溢出、标题宽 0、闸门 166px），不计 T-90 失败 | 1024×768 |
| AC-29 | 1440×900：工作台打开（348px）且闸门为 2 列 374px + 决定整行 760px；全部跳转/复制/筛选/返回断言通过；顶栏溢出 0 | 1440×900 |

### G. 降级 / aria / reduced-motion / 安全 / 门禁

| 编号 | 判据（可断言） | 视口/状态 |
|---|---|---|
| AC-30 | 空态（未运行或检索为空）：`#sourcesList` 无 `.evidence-card`、`#evTools hidden`、`#wbEvidenceCount`=`0`、无 `[data-copy-citation]`/`[data-jump-claim]`，既有空态文案保留 | 1440 / 320 空工作区 |
| AC-31 | arXiv 无 DOI 卡：卡内 `未提供 DOI`、无 `a[href^="https://doi.org/"]`；复制文本无 `DOI:`；搜索 `doi` 不命中该卡 | 1440 |
| AC-32 | 长标题（合成卡 >120 字）：`h3` 完整文本、计算样式无 `ellipsis`/line-clamp、`scrollWidth<=clientWidth`；复制含完整标题；320 无横向溢出 | 单测 + 320 合成 |
| AC-33 | 多证据（合成 6 张卡，符合默认检索上限 6）：6 张 `.evidence-card`；搜索/筛选计数 `X / 6`；无分页/无省略；卡片操作换行不溢出；多张高亮时全部 `.is-crosslink-target` | 单测/合成 smoke |
| AC-34 | aria：`#evSearch` 有 `aria-label` 与 `aria-controls="sourcesList"`；两个 select 有 `<label for>`；`#evFilterCount` `role=status aria-live=polite aria-atomic=true`；`#announcer` 在跳转/复制/重置/缺失目标时更新；`#sourcesList`/`#claimsList` 无 `aria-live`；`#evEmptyState` 无 `role=status`；新按钮均 `type="button"` 且有上下文 `aria-label` | 1440 |
| AC-35 | 焦点/对比度：新控件 `:focus-visible` 为实色 `rgb(24, 24, 27)` 2px + offset 2px；高亮目标含可见文字 `已定位`；新 hint/计数文字对比度按现有算法 ≥4.5:1 | 1440 |
| AC-36 | `prefers-reduced-motion: reduce` 下 `.evidence-card`/`.claim-item`/`.wb-crosslink-back`/`.ev-copy-btn` 的 `transition-duration` 为 `0s`、`animation-name` 为 `none`；滚动无平滑 | 1440 |
| AC-37 | 跳转/复制/筛选/重置期间无新增网络请求（测试 `refreshRun` 除外）；无外部资源、无 console error/page exception；`localStorage/sessionStorage` 长度 0；`web/app.js` 无 `.innerHTML =`；`npm test`、`npm run check`、`npm run privacy`、`cloud_ui_smoke` 无回退（smoke ≥66 + 新增全过） | 全部 |
| AC-38 | 构建：`node scripts/build_cloud.mjs` 两次输出 sha256 一致；`release/study-agent-cloud.html` 与源一致；`release/study-agent.html` 逐字节不变；`site/index.html` 未改 | 构建 |
| AC-39 | 口径：新增文案无绝对化/合规类宣称；跳转/复制不写成「已核验/已通过」；不改变闸门语义、导出格式、模型建议标注；不改 `src/`、`site/`、`server/` | 静态/评审 |
| AC-40 | 实现后新增真实截图（`cloud-crosslink-*`，1440/1024/320）登记到 `private/`，不提交原图；不改历史设计文档 | 人工/脚本 |

---

## 7. 不能做的假功能（明确不做 / 禁止）

- **不伪造引用与关联**：只认 `claim.evidenceIds` / `finding.claimId`；不按标题相似度、关键词或模型输出猜「关联主张/证据」；不把 `art-analysis-v1` 冒充证据卡；不把模型建议接入交叉跳转。
- **不编造缺失字段**：复制引用与卡片都不补造作者/年份/标题/DOI/URL；无 DOI 不生成 `doi.org` 链接；非法 URL 不进入 `href` 或引用。
- **不假装复制成功**：剪贴板失败必须显示失败并提供手动复制区；不静默吞错、不弹「已复制」。
- **不把跳转/高亮当核验**：跳转只做定位与高亮，不修改 `verification`、finding 状态、决定记录或导出内容；不出现已核验、全部通过或保证成功类文案。
- **不做假计数/假排序**：计数只统计真实渲染数与快照总数；搜索不做拼音/模糊/语义/相关度重排；不显示估算或虚构匹配分数。
- **不做假入口**：不为无证据主张显示「查看证据」；不为无主张引用显示「关联主张」；不为无 `claimId` 发现显示跳转；不为不存在的目标显示高亮。
- **不新增后端/契约/存储**：不新增 API、不改 `docs/cloud-p1/contracts.md` 数据字段、不改导出格式、不写 `localStorage`/`sessionStorage`/URL/history、不发网络请求、不引外链资源/字体。
- **不照搬离线实现**：不改 `src/ui/` 与离线 `release/study-agent.html`；不把离线「证据链」整页逻辑复制进云端；不使用 `innerHTML`。
- **不扩范围**：不做产物/导出文件 → 主张跳转、不做 GB/T 7714/APA 正式引用、不做分页/虚拟列表、不做跨运行/跨会话定位、不做拖拽调整工作台宽度、不做 1024/320 布局修复（C-01/C-02 归 T-91）。
- **不宣称合规**：脚本检查只证明可断言行为，不写成无障碍认证、辅助技术实测或真人测试结论。

---

## 8. 截图路径（本次走查）

- 目录：`/workspace/research-harness-08uog106/private/t-90/shots/`（`private/` 已忽略，不进 Git）；共 41 张真实 PNG；逐张说明见 [t-90-screenshots.md](t-90-screenshots.md)。
- 探针与截图元数据：`/workspace/research-harness-08uog106/private/t-90/manifest.json`；脚本：`/workspace/research-harness-08uog106/private/t-90/capture.mjs`。
- 每个视口的 14/13 张关键截图（`{vp}` = `1440x900` / `1024x768` / `320x640`）：
  - `wb-evidence-empty-{vp}.png`、`wb-artifacts-empty-{vp}.png`
  - `gate-top-{vp}.png`、`gate-{vp}.png`、`review-{vp}.png`、`claims-{vp}.png`、`decision-{vp}.png`
  - `wb-evidence-{vp}.png`、`wb-evidence-cards-{vp}.png`、`wb-evidence-nodeio-{vp}.png`
  - `decision-records-{vp}.png`、`done-export-{vp}.png`、`wb-artifacts-{vp}.png`
  - 仅 1440/1024：`gate-wb-open-{vp}.png`（工作台打开时闸门布局，C-01 证据）
- 关键说明：
  - `320x640` 等待闸门时 `#main` 可见高度为 **0px**（X-05/C-02），因此 `gate-320x640.png`、`claims-320x640.png`、`review-320x640.png`、`decision-320x640.png` 仅显示顶栏/阶段轨/Composer；`wb-evidence-320x640.png`、`wb-evidence-cards-320x640.png`、`wb-evidence-nodeio-320x640.png`、`wb-artifacts-320x640.png` 为抽屉打开态（可见遮罩与真实卡片）。
  - `1024x768` 的 `wb-evidence-1024x768.png`、`gate-wb-open-1024x768.png` 显示 C-01 挤压（顶栏重叠、步骤名单字、闸门两列 166px）；T-90 不修布局，仅标注依赖。
  - 截图使用本地 fixture（`ev-openalex-…` / `ev-crossref-…` / `ev-arxiv-…`、`clm-001…010`、`fnd-001…003`），不是真实外网检索结果，也不是真人测试证据。

---

## 9. 测试计数（本任务只读设计，未实现代码）

> 本任务只新增设计文档，未改产品代码/测试；以下为基线只读复跑结果（实际输出见 §9 命令行记录），**T-90 实现相关的新测试未编写、未运行**。

| 命令 | 结果 | 说明 |
|---|---|---|
| `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`（`npm test`） | 见 §9.1 | 基线复跑；T-90 未新增测试 |
| `npm run check` | 见 §9.1 | 含隐私扫描与数据源校验 |
| `npm run privacy` | 见 §9.1 | 0 命中 |
| `node scripts/cloud_ui_smoke.mjs` | 见 §9.1 | T-89 基线 66 项；T-90 未改 smoke |
| `node private/t-90/capture.mjs` | **41 张 PNG**；console error 0、page exception 0 | 本次走查脚本（只读产品代码） |
| T-90 实现验收（§6 AC-01…AC-40） | **未运行**（待工程任务卡实现后执行） | 本规格待派单 |

### 9.1 基线复跑输出（2026-12-21，本机，只读）

```text
$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 292 / pass 292 / fail 0 / skipped 0（约 39.7s）

$ npm run check
{"ok": true, "filesScanned": 287, "privacyFindings": 0, "dataSource": {"ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": []}, "problems": []}

$ npm run privacy
{"ok": true, "filesScanned": 287, "findings": []}

$ node scripts/cloud_ui_smoke.mjs
{"ok": true, "suite": "cloud-p1-ui", "total": 66, "passed": 66, "failed": 0}

$ node private/t-90/capture.mjs
{"ok": true, "shots": 41, "audits": ["1440x900", "1024x768", "320x640"], "consoleErrors": 0, "pageExceptions": 0}
```

- 说明：`filesScanned=287` 已包含本次新增的 `design/t-90-evidence-crosslink.md` 与 `design/t-90-screenshots.md`；未改产品代码/测试，因此 `npm test`、`check`、`privacy`、`cloud_ui_smoke` 均与基线一致（`cloud_ui_smoke` 66/66）。
- 未运行：T-90 实现验收（AC-01…AC-40，待实现后执行）、`tests/redteam/harness-ui-selftest.mjs`（本任务未改离线 UI）、真实外网/模型调用、真人测试、辅助技术实测。
- 原始输出保存：`private/t-90/smoke.out.json`、`private/t-90/manifest.json`（均不入 Git）。

**口径**：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 = **0/0**；未做真人测试；未做辅助技术实测；不把自动化测试通过写成用户可用。

---

## 10. 遗留风险与未解决项

1. **C-01（1024 工作台打开）与 C-02（320×640 闸门主内容 0px）是布局前置**：C-01 明确归 T-91；C-02 本次实测从 T-89 的 36px 变为 **0px**（顶栏加入 ⌘K 后换行更高），需 T-91 或同批布局任务修复。修复前：1024 工作台打开态与 320×640 闸门发起态不可视觉验收；T-90 测试需输出 `c01Known` / `blockedByC02`，不得静默忽略或伪造通过。
2. **T-90 规格尚未实现**：本任务只写设计文档；跳转/高亮/复制/搜索/筛选/返回路径均待工程任务卡实现，当前线上与本地代码均无这些能力。
3. **真实检索/模型分布未核验**：走查只用本地 fixture（3 张卡、标题 33–68 字、全部 `real_public`/`medium`）；真实 OpenAlex/Crossref/arXiv 的长标题、缺失作者/年份/DOI、多证据（默认上限 6、配置最大 20）与多主张引用分布可能触发新的换行/溢出；长标题与多证据用合成单测覆盖，不写成真实数据。
4. **剪贴板权限与安全上下文**：`navigator.clipboard.writeText` 依赖 HTTPS/localhost 与浏览器权限；headless Chrome 需通过 stub 或 `Browser.grantPermissions` 验证；失败回退（只读 textarea）需在真实桌面/手机浏览器人工核对，本规格不保证所有浏览器表现一致。
5. **重渲染与折叠交互**：`applySnapshot` → `syncGateFolds()` 会重置折叠；已规定 `syncGateFolds` 不关闭含交叉目标的折叠、`reapplyCrosslink` 不抢焦点，但需在实现后用真实 `refreshRun()` 与决定提交回归验证，防止高亮丢失或焦点被抢。
6. **默认 fixture 未覆盖「审稿/决定 → 证据卡」**：`fnd-001/002/003 → clm-009/010` 均无 `evidenceIds`；该路径只能由合成单测覆盖。若希望演示中展示「发现 → 证据」，需负责人/产品决定是否调整演示数据或改用其他 run，不在本规格内伪造。
7. **只读产物引用（`clm-004…009`）无跳转**：这些主张只引用 `art-analysis-v1`，本波不做产物/导出页跳转；用户可能期望点 `art-analysis-v1` 跳产物，已明确列为非目标（可进 `docs/ideas.md`，不默认实现）。
8. **`ev-…` 技术 id 仍在主张引用文本中可见（C-07 P2）**：T-90 不处理 C-04/C-07 的中文化/去技术 id；复制引用已排除内部 id，但页面可见文本与搜索/播报仍有 `clm-`/`fnd-` 等 id 风格。
9. **可访问性仅脚本/静态检查**：未做键盘-only 人工走查与辅助技术实测；新控件的焦点顺序/aria 断言通过不等于真实辅助技术体验；不声明合规结论。
10. **字体回退差异**：Linux headless Chrome 无 Inter/PingFang/微软雅黑，宽度指标（顶栏溢出 292px、标题 0/105.8px、步骤名 26.3px）在 Windows/macOS 可能略有差异，但 C-01 的挤压结论不受影响；T-89 O-05 的 selftest 字体阈值问题仍按原记录保留。
11. **未部署/未合并**：本任务无 GitHub 凭据，未 push/建 PR/跑 CI；改动以 patch/bundle 导出到共享目录（见汇报）；未改 `release/` 与 `site/`，未执行任何部署或对外动作。

---

## 11. 边界

- 只写 `design/t-90-evidence-crosslink.md` 与 `design/t-90-screenshots.md`；未改 `web/`、`src/`、`scripts/`、`tests/`、`site/`、`release/`、`server/`、历史设计文档（`design/t-88*`、`design/t-89*` 等未改）。
- 截图与走查脚本位于 `private/t-90/`（已忽略，不入 Git）；截图只给路径与文字摘要，不提交原始图片。
- 口径：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 = **0/0**；未做真人测试；不编造用户、Session、截图或数据；本规格不构成无障碍认证或辅助技术实测结论。
