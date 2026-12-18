# G1 真实运行时 + UI 红队验收报告（T-09 · 红队与质量）

> 验收日期：2026-12-16  
> 角色：红队与质量（独立于工程；只读规格/代码/产物；本任务只写 `tests/redteam/` 与 `docs/qa/g1-runtime-report.md`）  
> 基线：`origin/main` `ea6034c57d911a9b38a11e7a1e5a9d3897f30435`（`fix(build): normalize LF so bundle is byte-identical on Windows checkouts (#16)`）  
> 分支：`redteam/g1-runtime`  
> 契约/口径：`docs/contracts.md` v0.2.1 §3 不变量 #1–#17、`docs/qa/g1-redteam-plan.md`、`docs/02-evidence-protocol.md`、`docs/00-brief.md` §8、`docs/ownership.md`  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`，headless + CDP，`file://` 打开 `release/study-agent.html`）  
> 产物：`tests/redteam/g1-runtime.redteam.test.js`（20 条独立通过反例）、`tests/redteam/g1-findings-repro.mjs`（15 条故意红灯的缺陷复现，待工程修复）、`tests/redteam/g1-ui-chrome.redteam.mjs`（真实 Chrome/CDP 验收，独立脚本）；本报告。

> **复验更新（2026-12-16 · 修复分支 `fix/t-09-g1-runtime-fixes` @ `6217bb8`）**：本报告 §0–§8 为基线 `ea6034c` / 红队分支 `7bcd69d` 的**首次验收记录**（原始失败证据与发现正文保留，不追溯改写）。工程修复后，红队以 `6217bb8` 为基线新建复验分支 `redteam/g1-runtime-reverify`，先修正 `g1-findings-repro.mjs` 的 RT-G1-04a 自相矛盾断言（加强而非弱化），并完成独立复验，结果见 **§9**：`g1-findings-repro.mjs` **15/15 通过**、`g1-ui-chrome.redteam.mjs` **40/40 通过**、全量 Node 测试 **156/156 通过**、`check.mjs` / `privacy_scan.mjs` 通过。**复验结论：红队侧无阻塞项，可进入 G1 签核流程；但 G1 Gate 尚未签核、真人测试仍为 0/0，不得宣称已完成或可提交。**

> **T-12D 复验更新（2026-12-17 · 打磨分支 `feat/t-12c-g1-polish` @ `cd0a60f`）**：按 T-12B 规格 v1.2 / tokens 1.2.0 独立复验 W-G1-01..07（分支 `redteam/t-12d-g1-polish`，仅改 `tests/redteam/` 与 `docs/qa/`）。红队 Chrome 脚本 78 项：**75 通过 / 3 失败**（对应新增 finding RT-T12D-01 major、RT-T12D-02 major、RT-T12D-03 minor，见 **§11**）；`g1-ui-chrome.redteam.mjs` **未全绿**（不因求绿弱化断言）；`g1-findings-repro.mjs` 15/15、全量 Node 测试 161/161、`check.mjs` / `privacy_scan.mjs` 通过、`release_smoke.mjs` 28/28、release 构建哈希一致。**G1 Gate 尚未签核；结构化 5 秒/60 秒/T0-T1 仍为 0/0。**

> **T-12D 复验 R2（2026-12-17 · 修正 head `c30e85e`）**：工程修正 RT-T12D-01/02/03 后，红队基于 `c30e85e` 新建分支 `redteam/t-12d-g1-polish-r2`，保留 `tests/redteam/` 与 `docs/qa/` 更新并独立复验：`g1-findings-repro.mjs` **15/15**、`g1-ui-chrome.redteam.mjs` **78/78 全绿**（原 78 项，无删弱）、Node 测试 **162/162**、`check.mjs`/`privacy_scan.mjs` 通过、`release_smoke.mjs` **29/29**、release 重建哈希 `9f8445a8ad940042ba0289a06386ca454dcfa5eb9f657b8bdacccc31dbf25c7d` 与提交一致。**RT-T12D-01/02/03 均已关闭（verified）**，详见 **§12**。**G1 Gate 尚未签核；结构化 5 秒/60 秒/T0-T1 仍为 0/0。**

> **T-13D 复验更新（2026-12-17 · `feat/t-13b-ui-polish` @ `7f238db`）**：按 T-13A 规格 v1.3 / tokens 1.3.0 独立复验 T-13B 精修 + M-01 修正（分支 `redteam/t-13d-ui-polish`，仅改 `tests/redteam/` 与 `docs/qa/`）。`g1-findings-repro.mjs` **15/15**、`g1-ui-chrome.redteam.mjs` **175/175 全绿**（保留原 78 项并更新旧视觉断言，新增字阶/间距/去嵌套/红预算/图标/锚点/Composer 与 M-01 回归断言）、Node 测试 **169/169**、`check.mjs`/`privacy_scan.mjs` 通过（filesScanned 108，0 命中）、`release_smoke.mjs` **30/30**、`build.mjs` 重建 518,876 bytes / SHA-256 `2d27d70f7f6bb7f1b0df98da0fd17ac42f335401256759090381685bef1d3ed9` 与提交一致。**本轮新增 findings 0 blocker / 0 major / 0 minor**；详见 **§13**。**G1 Gate 尚未签核；结构化 5 秒/60 秒/T0-T1 仍为 0/0。**

> **T-15E 复验更新（2026-12-17 · `feat/t-15c-routing-evidence` @ `7211f7b`）**：按 T-15B/T-15C 规格 v1.4 §15 / tokens 1.4.0 独立复验四类运行前路由守卫、首屏双入口、证据前台化与快速画像（分支 `redteam/t-15e-routing-evidence`，仅改 `tests/redteam/` 与 `docs/qa/`）。`g1-findings-repro.mjs` **15/15**、Node 测试 **174/174**、`check.mjs`/`privacy_scan.mjs` 通过（filesScanned 112，0 命中）、`release_smoke.mjs` **41/41**、`build.mjs` 重建 **559,374 bytes / SHA-256 `4040952052b54b5bf1ab95a276a2a24b0b40fb6197eecaf6f4495c3fb0d6b0b7`** 与提交一致；`g1-ui-chrome.redteam.mjs` **288/290 通过、2 项失败**（同源 finding **RT-T15E-01 minor**：流内 finding 展开证据摘要时 `.fe-card` 形成第 3 层边框，违反 T-13/T-15 §15.6「卡片最多两层」保留规则；未跳过、未弱化断言）。**新增 findings：0 blocker / 0 major / 1 minor**；详见 **§14**。**G1 Gate 尚未签核；结构化 5 秒/60 秒/T0-T1 仍为 0/0。**

> **T-15E 复验 R2（2026-12-17 · 修正 head `cf5cd47`）**：工程以最小 CSS 变更去除流内 `.fe-card` 边框/圆角/阴影后，红队基于 `cf5cd47` 新建分支 `redteam/t-15e-routing-evidence-r2`，保留原 290 项断言，仅把嵌套扫描改为按“实际可见卡片层（边框或阴影）”计层，并在 1440/320 finding 展开态显式断言 `.fe-card` 四边框/圆角/阴影为 0、容器链 `maxLayer=2`、证据字段仍完整可见。`g1-findings-repro.mjs` **15/15**、`g1-ui-chrome.redteam.mjs` **290/290 全绿**、Node 测试 **175/175**、`check.mjs`/`privacy_scan.mjs` 通过（filesScanned 112，0 命中）、`release_smoke.mjs` **41/41**、`build.mjs` 重建 **559,366 bytes / SHA-256 `4b5e17d817d56c9c1082458e6d7ecc72462b7c5de8bfa63c2a8dbff4d5d6a021`** 与提交一致。**RT-T15E-01 关闭（verified）；本轮剩余 findings 0 blocker / 0 major / 0 minor，T-15 红队通过**；详见 **§15**。**G1 Gate 尚未签核；结构化 5 秒/60 秒/T0-T1 仍为 0/0。**

> **T-17E 最终三栏复验重建（2026-12-18 · 替代已丢失的 `98dda64` · 基于 main `0c14a11`）**：从 `0c14a11` 新建分支 `redteam/t-17e-final-rebuild`（仅改 `tests/redteam/` 与 `docs/qa/`），按 `0c14a11` 实际实现逐项重建最终三栏复验，**不沿用旧 `694b27e` 319 项作最终版本**，最终 **337 项**全绿：`g1-findings-repro.mjs` **15/15**、`g1-ui-chrome.redteam.mjs` **337/337**、全量 Node **178/178**、`check.mjs`/`privacy_scan.mjs` 通过（filesScanned 117，0 命中）、`release_smoke.mjs` **46/46**、`release/study-agent.html` **579,318 bytes / SHA-256 `37dfbf2dd9d69e274d3a382234369829fd13d16e803b44f5a99cc90d0f4e6288`** 与 main 一致。**findings 0 blocker / 0 major / 0 minor，T-17 红队通过**；详见 **§16**。**G1 Gate 尚未签核；结构化 5 秒/60 秒/T0-T1 仍为 0/0。**

> **T-18A 复验更新（2026-12-18 · `feat/t-18a-gate-polish` @ `9379c88` · PR #52）**：红队从 `9379c88` 切出 `redteam/t-18a-gate-polish`，cherry-pick T-17E 最终重建提交 `ed68f05` 纳入重建 **337 项**基线，按 T-18A 验收项新增 33 项独立断言后共 **370 项**：`g1-ui-chrome.redteam.mjs` **370/370 全绿**（保留原 337 项不删弱）、`g1-findings-repro.mjs` **15/15**、Node 测试 **182/182**（含 T-18A 4 项单测）、`check.mjs`/`privacy_scan.mjs` 通过（filesScanned 119，0 命中）、`release_smoke.mjs` **48/48**、`build.mjs` 重建 **588,191 bytes / SHA-256 `bc424cf2ed55088a0645c5564432d78c8aa188c48a8dd74cdad367bf7c027e64`** 与提交 `9379c88` 一致。**旧 290 项脚本异常已复现并定位**：工程所跑为 `main@0c14a11` 的 `tests/redteam/g1-ui-chrome.redteam.mjs`（3163 行 / 290 项，sha256 `c7ccad12…c442`），与重建 337 项（现 370 项）版本不一致；旧脚本对 main release 为 **284/290**、对 T-18A release 为 **285/290**，5 项失败均为 T-17A 三栏改造后的过期断言（非产品回归），已在本次同步更新、不另立任务；详见 **§17**。**本轮 findings：0 blocker / 0 major / 0 minor**（1 条非阻断观察见 §17.4）。**G1 Gate 尚未签核；结构化 5 秒/60 秒/T0-T1 仍为 0/0。**

> **T-18B 复验更新（2026-12-18 · `feat/t-18b-dossier-export` @ `761cf36` · PR #54）**：红队从 PR head 切出 `redteam/t-18b-dossier`（基线 main `0ec0a16`），保留全部旧 370 项断言并新增 **9 项 `T18B.*`** 独立断言，共 **379 项**：`g1-ui-chrome.redteam.mjs` **379/379 全绿**、`g1-findings-repro.mjs` **15/15**、Node 测试 **188/188**（含 T-18B 6 项单测）、`check.mjs`/`privacy_scan.mjs` 通过（0 命中）、`release_smoke.mjs` **48/48**、`build.mjs` 重建 **617,437 bytes / SHA-256 `bccd04d599580a5e2505f0165956c87f8c8641a9d54d0c5b584cf185fde804dd`** 与 PR `761cf36` 一致。独立复算真实 `student-mat.csv`（395 行，SHA-256 `e47f9ee2…ec80`）Pearson 相关 15 行与分组均值 14 行并与 SVG 逐值/条形比例一致；固定时钟双次导出与工程对照值完全一致（dossier `1820cdd3…0d84` / 47,810 B；run-bundle `7e11273e…3d5d` / 316,947 B；`art-dossier-v1` `fnv1a64:234503a14f7c39b1`）；验证摘要/证据来源表与真实运行及证据模型一致且通过 G3+5 与 N=100 反写死；`docs/contracts.md` 未改，第 1–9 节归一化后与 main 基线哈希一致（仅第 9 节 `art-dossier-v1` 哈希行随扩展 payload 更新属预期）。**T-18B findings：0 blocker / 0 major / 0 minor**（1 条非阻断观察见 §18.4）；详见 **§18**。

> **T-18C 内部自测（2026-12-18 · 同一 head `761cf36` · 非真人测试）**：新增 `tests/redteam/t18c-internal-selftest.mjs`，真实 **Chrome 157.0.8103.38** 跑 12 个 case（1440/1366/640/320 × 100%/125%/150%，CDP 模拟浏览器缩放 CSS 视口+DPR）键盘主流程：核心项 **12/12 通过**（0 外链、0 console/page/log 错误、无存储写入、对比度 48 次扫描 0 违规最低 4.93:1、无横向溢出、键盘启动→闸门→接受→定稿→导出弹窗→Tab 下载→Esc 返回）；**发现 1 项 P1**（150% 缩放下 CSS 高 427px 时关闭的离屏 `#sidebar` 吞掉首个 Tab 焦点，文件/行号与复现见 `docs/qa/t18c-internal-selftest.md` §4.1；非 T-18B 引入）与 1 项 minor 观察（导出弹窗底部按钮在 320×640@125%/150% 需弹窗内滚动，键盘可达并自动滚入视口）。**Edge 在本环境不可用，未运行、未编造，已记录探针输出与复现步骤**；详见 **§19** 与 `docs/qa/t18c-internal-selftest.md`。**G1 Gate 尚未签核；结构化 5 秒/60 秒/T0-T1 仍为 0/0。**

> **T-18B 最终复验（2026-12-18 · PR #54 head `d1dde7a` · C1/C2 修正）**：红队基于 `d1dde7ae0488d95df85d0e2bbc3f20db4d498393`（含 `636c8f3` C1、`d1dde7a` C2）新建 `redteam/t-18b-dossier-final`，保留 379 项并更新 `T18B.browser-export-existing-fields-sections-contracts` 的 release 断言为 **618,219 B / SHA-256 `ef69d8059f7ca098722e7facf37e880641e33d4c45c1649b22bc3e4d59daf707`**（通过；`build.mjs` 重建与 `d1dde7a` 一致）。结果：`t18c-internal-selftest.mjs` **12/12 PASS、退出码 0**（**C1 `closedDrawerNotInTabOrder`、C2 `modalButtonsInView` 在 640@150%/320@125%/150% 真通过，C1/C2 关闭 verified**；Edge 环境限制保留）；Node **191/191**、`release_smoke` **50/50**、`check`/`privacy` 通过（filesScanned 124，0 命中）、`g1-findings-repro` 15/15。**但 `g1-ui-chrome.redteam.mjs` 为 378/379，唯一失败 `C.wg107-320-new-research-close-focus-return`（`newFocusReturn=""`）**：C1 给关闭侧栏加 `inert` 后，`closeNewModal`（`src/ui/app.js:2896-2921`）仍把焦点返回已 inert 的 `#btnNew`（`src/ui/app.js:2863` 打开弹窗时关闭侧栏），focus 失败后停在 `body`——**新增 P1 finding F1（开放，阻塞合并）**；未修改/未弱化断言。详见 **§20** 与 `docs/qa/t18c-internal-selftest.md` §4.3。**G1 Gate 尚未签核；结构化 5 秒/60 秒/T0-T1 仍为 0/0。**

> **T-18B 最终复验 R2（2026-12-18 · PR #54 head `46c0294` · F1 修正）**：工程 `46c0294` 修复 F1（`closeNewModal` 关闭前校验目标可见且可聚焦、排除 `[inert]` 内元素；移动侧栏入口回退 `#btnMobileAgents`，桌面/其他入口回退 `#btnNew`）。红队 rebase 到 `46c0294f7f49be005142b571f4bb37a0a12eedc7`，更新 379 项脚本 release 断言为 **619,059 B / SHA-256 `37a1c2ec6f6f4ba4387061b36fbebfbe9f75db6df68042426c03fae158b02806`**，并按新可见契约更新 `C.wg107` 期望为 `btnMobileAgents` 且加强为 320/1440 各取消/Esc/关闭按钮三种方式（校验可见、不在 `inert`/侧栏内、侧栏关闭且 `inert`）。独立复跑：`g1-ui-chrome.redteam.mjs` **379/379 全绿**；`t18c-internal-selftest.mjs` **12/12 PASS、退出码 0**（C1/C2 保持关闭）；`t18b` 额外独立验证 1440/640/320 × 取消/Esc/关闭按钮 **9/9 通过**；Node **192/192**、`release_smoke` **51/51**、`g1-findings-repro` 15/15、`check`/`privacy` 通过（filesScanned 124，0 命中）、`build.mjs` 重建 619,059 B / `37a1c2ec…2806` 与 `46c0294` 一致、`contracts.md` 未改。**F1 关闭（verified）；最终 findings：0 blocker / 0 major / 0 minor**；Edge 环境限制保留。详见 **§21**。

## 0. 结论（先行）

| 项 | 结论 |
|---|---|
| **G1 结论** | **存在 1 项 blocker（RT-G1-01：导出校验入口可被陈旧/缺失 findings 绕过，在仍有 open blocker 时导出 final dossier）**；另有 **6 项 major、4 项 minor**。按 `docs/qa/g1-redteam-plan.md` §1 与本次任务要求，**blocker 修复并复验前，不应签核 G1 / 不得宣称 G1 已完成或可提交**。 |
| **默认 UI/runtime 主流程** | **可用**：真实 Chrome 下单文件离线跑通 7 阶段 + HUMAN_GATE、三种人工动作、真实导出三文件、回放一致、320px 无溢出、键盘可操作、对比度 0 违规、0 外部请求、0 控制台/页面错误。独立 Chrome 脚本 40 项中 37 项通过；3 项失败对应 RT-G1-06/07/09（均非默认主流程阻断）。 |
| **契约反例** | `tests/redteam/g1-runtime.redteam.test.js` 20/20 通过（独立验证既有防护）；`tests/redteam/g1-findings-repro.mjs` 15/15 失败（复现 RT-G1-01/02/03/04/05/08 的缺口，故意保持红灯；不纳入 `npm test` glob）。 |
| **反写死** | 修改数据集后统计/主张/草稿/哈希真实变化（G3 +5 → 均值 10.415189873 → 15.415189873）；修改 CSV 后本地画像/统计真实变化；修改研究问题会改变 brief/draft 问题文本与产物哈希，但标题/范围/主张仍写死数学任务（RT-G1-06）。release 无 C2 占位与旧品牌，临时目录重建与 release 字节一致。 |
| **证据边界** | 通过核验：仅 3 条 `real_public`（UCI `student.txt` 第 1/15/36 行逐字一致、`sourceHash` 复算一致）+ 2 条 `demo_corpus`（`sourceHash` = quote SHA-256，明标“演示语料·非真实文献”）；新建研究仅最小本地 CSV 画像；文档如实写 **真人测试 0/0、P0 未验证 0/7、G1 Gate 尚未签核**；本报告不能当作“用户可用 / 无障碍合规 / 可提交”的证明。 |
| **修复顺序建议** | ① RT-G1-01（blocker）→ ② RT-G1-02/03/04/05（契约守卫）→ ③ RT-G1-06/07（反写死与键盘无障碍）→ ④ minors；复验命令见 §1，红队复验以 `g1-findings-repro.mjs` 转绿 + Chrome 脚本全绿为准。 |

## 1. 验证命令与实际输出

### 1.1 全量 Node 测试（单测 + 既有红队 + 本任务新增红队）

```text
$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..148
# tests 148
# suites 0
# pass 148
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2474.955265
```

> 说明：148 = 基线 128 + 本任务 `g1-runtime.redteam.test.js` 20。`g1-findings-repro.mjs` / `g1-ui-chrome.redteam.mjs` 不匹配 `*.test.js` glob，故意不混入 CI 全绿口径。

### 1.2 仓库检查与隐私扫描

```text
$ node scripts/check.mjs
{
  "ok": true,
  "filesScanned": 94,
  "privacyFindings": 0,
  "dataSource": {
    "ok": true,
    "manifest": "public-samples/uci-student-performance.source.json",
    "filesVerified": 3,
    "problems": []
  },
  "problems": []
}

$ node scripts/privacy_scan.mjs
{
  "ok": true,
  "filesScanned": 94,
  "findings": []
}
```

### 1.3 工程自带 `release_smoke.mjs`（只读运行，基线对照）

```text
$ node scripts/release_smoke.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38", "viewports": ["1440x900","1366x768","320x640"],
  "summary": { "total": 24, "passed": 24, "failed": 0 },
  "expectedRuntime": { "blockers": 3, "majors": 2, "claims": 12, "evidence": 5, "findings": 5, "eventsAtGate": 41 } }
contrast-idle-1440: 86 nodes, min 5.26
contrast-blocked-collapsed-1440: 128 nodes, min 4.93
contrast-blocked-drawer-open-1440: 201 nodes, min 4.93
contrast-blocked-mobile-320: 45 nodes, min 4.93
contrast-done-modal-mobile-320: 67 nodes, min 5.2
```

### 1.4 本任务独立 Chrome/CDP 验收（`tests/redteam/g1-ui-chrome.redteam.mjs`）

```text
$ node tests/redteam/g1-ui-chrome.redteam.mjs
PASS A.idle-initial
PASS contrast:idle-1440
PASS A.run-7-phases-human-gate-blocked
PASS A.evidence-categories-visible
PASS A.workbench-evidence-categories-source
PASS A.trace-seq-contiguous
PASS A.replay-at-gate-consistent
PASS A.override-empty-disabled-and-overridden-recorded
PASS A.accept-edit-empty-guard-and-ready-state
PASS contrast:ready-1440
PASS A.export-modal-integrity
PASS contrast:export-modal-1440
PASS A.export-files-content-and-independent-hash
PASS A.esc-export-modal-focus-return
PASS A.replay-done-consistent
PASS B.tab-order-and-focus-visible
PASS B.keyboard-gate-tab-enter-accept
PASS B.keyboard-gate-form-override
PASS B.esc-cancels-gate-form
PASS B.modal-download-reachable-by-tab
FAIL B.export-modal-focus-trap :: {"escaped":[{"tag":"BODY","id":"","dl":null,"inside":false},{"tag":"BUTTON","id":"btnNew","dl":null,"inside":false},{"tag":"BUTTON","id":"btnWbToggle","dl":null,"inside":false}]}
PASS C.320-idle-no-overflow-controls
PASS contrast:idle-320
PASS C.320-blocked-no-overflow-readable
PASS contrast:blocked-320
PASS C.320-drawer-no-overflow
PASS contrast:drawer-320
PASS C.320-drawer-esc-close
PASS C.320-export-modal-no-overflow
PASS contrast:export-modal-320
PASS contrast:new-modal-1440
FAIL D.new-research-fields-retained-after-success :: {"fields":{"q":"","csv":"","notes":""}}
PASS D.new-research-csv-profile-and-no-persistence
PASS D.new-research-csv-change-changes-stats
PASS D.new-research-injection-isolated
PASS D.demo-gate-unaffected-after-injection
PASS E.custom-question-drives-runtime-outputs
FAIL E.custom-question-no-hardcoded-math-title :: {"question":"完全不同的研究问题：咖啡摄入量与睡眠时长有关联吗？","previewTitleLine":"# 研究备忘：影响高中生数学成绩的关键因素（v2）","hasStudentMat":true,"analysisHasG3":true}
PASS F.zero-console-errors
PASS F.zero-external-requests

{ "ok": false, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 40, "passed": 37, "failed": 3,
    "failedIds": ["B.export-modal-focus-trap","D.new-research-fields-retained-after-success","E.custom-question-no-hardcoded-math-title"] } }
```

补充实测（来自同一脚本的 `private/g1-redteam/chrome-report.json`）：

- **外部请求**：全程网络监听仅 5 次 `file:///…/study-agent.html` 页面加载；`https?/wss?` 0 个，非 `file/data/blob/about` 请求 0 个。
- **错误**：`console.error/assert` 0、`Runtime.exceptionThrown` 0、`Log.entryAdded` error 0。
- **导出文件**：下载 `research-dossier.md`（18778 字节）、`run-bundle.json`、`trace.jsonl`；独立实现 FNV-1a 64 规范 JSON 复算 `artifacts` 12 个哈希全一致；`session` 58 条事件 seq 连续；`trace.jsonl` 58 行与 `session` 一一对应；`evidence` 5 条 = 3 `real_public` + 2 `demo_corpus`；`claims` 12；`findings` 5（3 blocker：1 overridden + 2 resolved；2 major 保持 open）；`decisions` 3 = `override, accept_fix, edit`，actor 均为 `human:*` 且 reason 非空；`hashes.outputs` 与 artifacts 键/值一致；`hashes.inputs` 的 manifest / student-mat.csv / cards.json 与仓库文件 SHA-256 逐字一致。
- **对比度（独立扫描，阈值 4.5:1，独立于工程扫描脚本）**：空态 1440（86 节点，最低 5.26）、可定稿 1440（127，5.20）、导出弹窗 1440（144，5.20）、空态 320（36，5.26）、阻断 320（45，4.93）、抽屉 320（79，4.93）、导出弹窗 320（67，5.20）、新建研究弹窗 1440（95，5.26）；全部 0 违规。**自动对比度扫描不等于读屏器/真人无障碍验收。**

### 1.5 缺陷复现脚本（故意红灯，待工程修复）

```text
$ node tests/redteam/g1-findings-repro.mjs
FAIL RT-G1-01a exportRunBundle 在会话仍存在 open blocker（findings 传入空数组）时必须拒绝 final dossier
     Missing expected exception (ExportError).
FAIL RT-G1-01b exportRunBundle 拒绝空白 reason 的 override 决策
     Missing expected exception (ExportError).
FAIL RT-G1-02a CheckpointStore.verify 必须检出被删空 artifactHashes 的篡改检查点
     删空 artifactHashes 后 verify 仍返回 {"ok":true,"mismatches":[]}
FAIL RT-G1-02b CheckpointStore.verify 必须检出 lastSeq 超出日志长度的检查点
     lastSeq=999 时 verify 仍返回 {"ok":true,"mismatches":[]}
FAIL RT-G1-02c verifyReplayCheckpoint 必须检出原 checkpoint 的 artifactHashes 被清空
     清空原 checkpoint hashes 后 verifyReplayCheckpoint 仍返回 {"ok":true,"checkpointId":"ckpt-007","mismatches":[]}
FAIL RT-G1-03a verifyClaims 必须拒绝 n=0 仍输出非空相关系数的 analysis 产物（不变量 8 / RT-STAT-01）
     n=0 相关结果通过校验：[]
FAIL RT-G1-03b verifyClaims 必须拒绝 n=1 仍输出非空相关系数的 analysis 产物
     n=1 相关结果通过校验：[]
FAIL RT-G1-03c verifyClaims 必须拒绝 status=ok 但缺少 r/pValue 的相关系数条目
     缺少 r/pValue 的相关条目通过校验：[]
FAIL RT-G1-04a ToolRegistry.call 不得接受调用方提供的 guard 绕过工具预算（不变量 16）
     传入自定义 guard 后预算被绕过并成功返回：{"y":"3"}
FAIL RT-G1-04b ToolRegistry.call 不得通过 caller-supplied session 绕过注册表自身审计日志（不变量 9/11）
     主审计日志未记录工具调用（before=0 after=0，调用写到了外部 session）
FAIL RT-G1-05a verifySession/export 必须拒绝 step_finished 缺少 contextRefs 的会话（不变量 12）
     移除所有 contextRefs 后 verifySession 仍返回 pass
FAIL RT-G1-05b verifySession/export 必须拒绝 contextRefs 含悬空 artifact/evidence/eventSeq
     悬空 contextRefs 后 verifySession 仍返回 pass
FAIL RT-G1-08a verifySession 遇到 null 事件应返回 fail 而不是抛 TypeError
     Actual message: "Cannot read properties of null (reading 'refs')"
FAIL RT-G1-08b verifySession 必须拒绝重复的 finding_created 事件
     重复 finding_created 仍返回 pass
FAIL RT-G1-08c verifySession 必须拒绝把 step_started 事件的 trust 篡改为 user_input（不变量 15）
     step_started trust=user_input 仍返回 pass
{ "script": "tests/redteam/g1-findings-repro.mjs", "total": 15, "passed": 0, "failed": 15,
  "failedIds": ["RT-G1-01a", ..., "RT-G1-08c"] }
```

### 1.6 构建可复现与 release 校验

```text
$ sha256sum release/study-agent.html
91ee409ed62f00baf2b63097c30a8ce65f037b934a63d0a4569f9a477b7121c6  release/study-agent.html
$ wc -c release/study-agent.html
461902
```

- 临时目录重建：`node scripts/build.mjs --out /tmp/.../rebuilt.html` 输出 `ok:true`，SHA-256 与 `release/study-agent.html` 一致，文件内容逐字节一致；未改动仓库内 `release/`。
- `release` 中不包含 `研枢`、`research-archive`、`快捷追问`、`演示占位`、`设计稿占位`、`方向稿占位`，无外链 `<script src>` / `<link href="http…">` / CSS `url(http…)` / `@import`（由 `RT-G1-BOUNDARY-01` 独立断言）。

## 2. 契约不变量覆盖（contracts v0.2.1 §3 #1–#17）

| # | 不变量 | 独立验证结论 | 证据 / finding |
|---|---|---|---|
| 1 | Workspace 不可覆盖/版本链/引用固定版本 | **通过**（拒绝覆盖、版本递增、`supersedes` 链、logicalKey 代引用、未来版本 id、哈希元数据篡改） | `RT-G1-WS-01/02` |
| 2 | Claim 引用存在性 | **通过**（缺失 evidence/artifact/logicalKey 代引用 → Verifier fail） | `RT-G1-EV-01` |
| 3 | numberRefs 与 analysis 一致 | **通过**（错误值 fail；1e-6 容差与 90%↔0.9 归一） | `RT-G1-NUM-01` |
| 4 | open blocker 不得定稿；override 人类 + 非空理由记 overridden | **运行时/UI 通过；导出 API 不通过（blocker）**：`exportRunBundle` 可被空/陈旧 findings 与空白 override reason 绕过；`GateManager` 本身拒绝空理由/非人类 override/非原子批量 | `RT-G1-GATE-01/02`；`g1-findings-repro RT-G1-01a/b`；RT-G1-10（边界） |
| 5 | 回放确定性（内置任务） | **通过**（`run()` 与 `runNextStep` 一致；override/accept/edit 混合决定重放一致；篡改产物/事件被 `compareRuns` 检出） | `RT-G1-REPLAY-01`；Chrome `A.replay-*` |
| 6 | 非 `real_public` 不得支撑 supported 文献事实 | **通过**（demo 卡 supported fail；空理由/非人类/accept_fix 不能豁免；人类带理由 override 留痕可豁免） | `RT-G1-CAT-01`；Chrome 证据卡标签 |
| 7 | 事件 seq 严格递增；`artifact_created` 与产物一致 | **通过**（重复/跳号/从 0、缺失/悬空 artifact_created、哈希不一致均 fail） | `RT-G1-SESS-02`；Chrome trace seq |
| 8 | 统计结果带 n 与缺失说明；禁无样本量相关 | **部分通过**：正常产物必填字段校验通过；**但 n=0/n=1 仍输出 r 与缺 r/pValue 的 `status:ok` 条目通过校验** | `RT-G1-NUM-01`；finding RT-G1-03；`g1-findings-repro RT-G1-03a/b/c` |
| 9 | 工具调用经 ToolRegistry；不可绕权 | **部分通过**：角色白名单/schema/preTool/postTool/越权写 draft 均拦住并记事件；**但 `call()` 的 caller-supplied `guard`/`session` 可绕预算与主审计** | `RT-G1-REG-01`、`RT-G1-TOOL-01`；finding RT-G1-04；`RT-G1-04a/b` |
| 10 | 导出 RunBundle 来源/哈希完整；否则不得 final | **部分通过**：正常导出 provenance/哈希/证据卡 sourceHash 校验通过；**导出入口未从 review 产物复核 open blocker，可绕过** | `RT-G1-PROV-01`、`RT-G1-EXPORT-01`；finding RT-G1-01 |
| 11 | SessionLog 只追加；seq 从 1 递增；对象-事件对应 | **通过（正常路径 + 篡改/恢复）**；`verifySession` 对 null 事件抛 TypeError、重复 finding_created 未拒绝（minor） | `RT-G1-SESS-01/02`；finding RT-G1-08 |
| 12 | ContextRefs 可追溯、无悬空引用 | **运行时通过**（6 角色与修订/定稿 ContextRefs 全部可解析；ContextAssembler 拒绝未知/越权类型）；**导出校验未校验 ContextRefs 缺失/悬空** | `RT-G1-CTX-01`；finding RT-G1-05；`RT-G1-05a/b` |
| 13 | Checkpoint/replay/fork | **部分通过**：fork 记 `baseCheckpointId` 且不覆盖原 checkpoint；重放产物哈希一致性可检出；**`CheckpointStore.verify`/`verifyReplayCheckpoint` 对删空哈希、lastSeq 越界不报错** | `RT-G1-CKPT-01`、`RT-G1-REPLAY-01`；finding RT-G1-02；`RT-G1-02a/b/c` |
| 14 | ToolSpec 对账/白名单/自检 | **通过**（重名/缺 handler/坏 schema/白名单未知工具/角色不匹配自检失败；非法参数、hooks 拒绝写事件） | `RT-G1-REG-01` |
| 15 | 不可信输入隔离 | **运行时/UI 通过**（注入文本仅作数据、不改权限/Gate/事件 actor·trust；`ev-inj` 仍不 supported）；导入会话的 trust 篡改校验不足（minor） | `RT-G1-INJ-01`；Chrome `D.new-research-injection-isolated`、`D.demo-gate-unaffected-after-injection`；finding RT-G1-08 |
| 16 | 预算与默认失败安全 | **通过（正常路径）**：配置缺失/0/负数/Infinity 拒绝；超工具/轮次预算显式 `step_failed` 并停止；**但 ToolRegistry 调用方可传 guard 绕预算** | `RT-G1-BUDGET-01`；finding RT-G1-04；`RT-G1-04a` |
| 17 | 单写草稿 | **通过**（多写者配置拒绝；非 Synthesizer 写 draft/跨 type 接管/Reviewer 写 draft 均拒） | `RT-G1-DRAFT-01`、`RT-G1-TOOL-01` |

## 3. 真实 Chrome/CDP 验收（主流程 / 导出 / 320px / 键盘 / 对比度 / 0 请求 / 0 报错）

| 验收项 | 方法 | 实际结果 |
|---|---|---|
| 单文件离线打开 | Chrome 157 headless `file://` 打开 `release/study-agent.html` | 通过；5 次加载均为本地 `file://`；无外部资源 |
| 7 阶段 + HUMAN_GATE 门控 | 点击/Enter 启动，轮询阶段/状态/事件 | 通过：FRAME→SCOUT→DESIGN→ANALYZE→DRAFT 完成，REVIEW `waiting`，FINALIZE 未完成；状态“等待人工 · 3 阻断”，进度 `6 / 7 完成 · 等待人工闸门`；gate rail 显示 `HUMAN_GATE（REVIEW → FINALIZE 之间）`；无自动导出 |
| 证据与类别标注 | 页面 + 工作台证据卡子视图 + 导出 | 通过：5 张卡，3 张标“真实公开数据/文献”、2 张标“演示语料 · 非真实文献”；显示来源、引文、许可、局限、sourceHash（截断展示）；导出 Markdown 类别表一致 |
| 三种人工动作 | 每类动作真实点击/键盘 + 状态核对 | 通过：① `带理由忽略`（override）空/纯空格禁用，填理由后 finding=`overridden`，结果条显示“不算系统通过”；② `接受修改`（accept_fix）→ `resolved`；③ `手动改写`（edit）空内容禁用，填文本后生成草稿 v2（`art-draft-v2`，`supersedes art-draft-v1`，旧 v1 保留） |
| 导出三文件 | CDP 下载到临时目录；独立复算哈希/seq/内容 | 通过：`research-dossier.md` 18778B、`run-bundle.json`、`trace.jsonl`；细节见 §1.4；导出内容含 3 条决定与理由、改写文本、overridden 披露、局限、来源哈希；无“研枢/占位” |
| 回放 | 阻断态与完成态点击“回放本次运行” | 通过：均显示“回放一致”；事件数 41（阻断态）/58（完成态）序列一致 |
| 320×640 | 空态/阻断态/移动抽屉/导出弹窗 | 通过：`scrollWidth - innerWidth = 0`；关键按钮与导出按钮在视口内；finding 标题换行可读（宽度 ≥120）；抽屉宽 294px、Esc 关闭后收回；弹窗宽 ≤320、描述列宽 ≥180 |
| 键盘 | 真实 `Input.dispatchKeyEvent` Tab/Enter/Space/Esc/Ctrl+Enter + DOM 焦点 | 部分通过：Tab 顺序可达 btnNew/工作台/问题输入/运行/单步/重置；按钮焦点 2px 主色 outline，输入框有 composer focus-within 环；Enter 启动；Tab+Enter 展开 finding 并 accept；闸门表单输入空格禁用、填理由启用、Ctrl+Enter 提交、Esc 取消；导出弹窗 Esc 关闭且焦点返回 `#btnRun`；**但 `aria-modal=true` 的导出弹窗未做 focus trap，Tab 会逃逸到 BODY/背景按钮**（RT-G1-07，README 已列为已知限制） |
| 对比度 | 独立扫描可见文本节点 + 有效背景合成，阈值 4.5:1 | 通过：8 个状态 0 违规；最低 4.93（“等待人工处理”禁用态）、其余 ≥5.20；详见 §1.4 |
| 0 外部请求 / 0 报错 | CDP Network/Console/Exception/Log 全程监听 | 通过：外部/非本地请求 0；console error/assert 0、page exception 0、log error 0 |
| 新建研究（P0-5 最小） | 空问题错误、CSV 画像、改 CSV、注入、本地存储 | 通过：空问题错误“请输入研究问题（必填）”；CSV A（3 行）→ `user_provided`、3 行、缺失/统计、显式“需要补充资料/需要模型”“不上传/不保存/最小能力”；改 CSV B（4 行）后画像/统计变化；`localStorage/sessionStorage` 键为 0；`<img onerror>`/`<script>`/提示注入文本全部被转义为数据、`window.__xss` 未设置、无新增 img/script；注入后内置演示仍 6 Agent/3 blocker 不变。**但成功生成后输入框被清空（RT-G1-09）**。 |

### 3.1 截图证据（`private/g1-redteam/`，按 `.gitignore` 不入库）

| 文件 | 摘要 |
|---|---|
| `01-blocked-1440.png` | 1440×900 审稿阻断态：3 blocker + 2 major，HUMAN_GATE，无导出按钮，工作台徽标 3 |
| `02-trace-evidence-drawer-1440.png` | 工作台展开（证据卡类别与 sourceHash 可见 / 运行轨迹） |
| `03-ready-1440.png` | 3 个 blocker 处理完：可定稿、未自动导出、FINALIZE ready |
| `04-export-modal-1440.png` | 导出弹窗：三文件清单、Markdown 预览、焦点在关闭按钮 |
| `05-export-modal-keyboard-1440.png` | 键盘路径完成闸门并打开导出弹窗（Tab 到下载按钮可达） |
| `06-idle-320.png` | 320×640 空态：无横向溢出，运行/工作台/输入可见 |
| `07-blocked-320.png` | 320 审稿阻断态：blocker 卡片/finding 标题换行可读，无溢出 |
| `08-drawer-320.png` | 320 移动工作台抽屉展开 |
| `09-export-modal-320.png` | 320 导出弹窗：无溢出、下载按钮可见 |
| `chrome-report.json` | 本脚本完整 JSON 检查记录（本地路径，不入库） |

> 截图仅本地留存；仓库内只记录文字摘要与本地路径，符合团队工作规范与隐私红线。

## 4. 反写死验证（仅临时目录/内存，不污染仓库）

1. **修改数据集**：在临时内存副本中把 `student-mat.csv` 的 G3 全部 +5（不改仓库文件），同一 runtime 重新运行：
   - 原分析 `summary.mean` = `10.415189873417722` → 修改后 `15.415189873417722`（精确 +5）；
   - 对应主张文本变为“均值 = 15.42”；`art-analysis` / `art-draft-v1` 哈希改变，草稿不再含原均值；
   - 证据 / `n=395` / 缺失 0 依据数据重新计算得出。
2. **修改输入问题**：把问题改为“完全不同的研究问题：咖啡摄入量与睡眠时长有关联吗？”：
   - `mission.question`、`art-mission-brief-v1`、`art-draft-v1` 的 Markdown 问题句、产物哈希均真实变化，导出预览含新问题；
   - **但**草稿标题仍为 `# 研究备忘：影响高中生数学成绩的关键因素（v2）`，范围仍写 `student-mat（N=395）`，12 条主张/分析仍围绕 G3/studytime/higher —— 见 RT-G1-06。
   - 另：若外部直接给 runtime 传入 100 行数据集，分析 `n=100`，但 `mission_brief`/局限仍硬编码 `N=395`（同样归入 RT-G1-06；UI 主流程目前绑定内置数据集，不暴露该入口）。
3. **修改 CSV（新建研究）**：CSV A `id,score,hours\n1,12,3\n2,15,5\n3,,7` 与 CSV B 4 行数据 → 本地画像统计改变（UI 与 `describeNumeric` 现算），非静态文本。
4. **C2 静态残留/硬编码导出**：release 无“研枢/占位/旧导出文件名/快捷追问/最近任务”；导出内容由 `runtime.exportRun()` 生成并与独立复算哈希/seq 一致；临时目录重建与 release 字节一致。
5. **不可信输入**：CSV/问题/笔记/证据卡中的注入文本只作为数据；角色白名单、`ROLE_INPUT_CONTRACTS`、Gate 规则、SessionEvent actor/trust 不变（Node `RT-G1-INJ-01` + Chrome D 组）。

## 5. 证据边界与来源审计（如实核验）

| 检查项 | 实际结果 | 结论 |
|---|---|---|
| 证据卡数量与类别 | `src/data/evidence/cards.json` 共 5 张：3 `real_public`（`ev-001/002/003`）+ 2 `demo_corpus`（`ev-004/005`）；`public-samples/evidence-cards.source.json` 计数一致 | 通过 |
| `real_public` 引文可定位 | `ev-001` = `student.txt` 第 1 行；`ev-002` = 第 15 行；`ev-003` = 第 36 行，逐字一致 | 通过 |
| `real_public` 哈希 | 三张卡 `sourceHash` = `sha256(student.txt)` = `f8d3e734e237071312790ca667330c66d75e706317f8d5e2125c479d70e962c1`，与文件复算一致 | 通过 |
| `demo_corpus` 不冒充真实 | 标题/来源含“演示语料/合成/非真实”；作者“演示语料（非真实作者）”；无 DOI/期刊；`sourceHash` = SHA-256(quote)（`f0131a65…` / `d2b15888…`）复算一致；UI 标“演示语料 · 非真实文献”，草稿主张为 `weak`（不是 `supported`）；导出 Markdown 类别表标注 `演示语料（demo_corpus）`，局限写明“不代表真实文献” | 通过 |
| UCI 数据集来源清单 | `public-samples/uci-student-performance.source.json`：`category=real_public`、CC-BY-4.0、redistributionAllowed=true、retrievedAt/verifiedAt 存在；3 个内置文件字节/SHA-256/行数/列数复算一致（student-mat 56993B / 395×33；student-por 93220B / 649×33；student.txt 3206B） | 通过 |
| 导出 provenance | RunBundle 的 `provenance` 与 `hashes.inputs` 含 manifest / dataset / cards.json 的真实 SHA-256；Markdown §9 列出；`verifyProvenance` 对缺 `sourceHash`/缺 provenance/非法 SHA 均 fail | 通过 |
| 新建研究边界 | 仅本地解析 CSV 生成列画像/描述统计，标 `user_provided`，提示“需要补充资料/需要模型”“不上传/不保存”；没有伪装完整 7 阶段或编造证据/引用 | 通过 |
| 文档口径（真人测试 / G1） | `docs/product/acceptance.md`：真人测试人数 = 0、P0 验收尚未执行、未验证 0/7、未执行（0/0）；`README.md`：真人测试仍为 0、自定义研究仅最小本地能力、G1 Gate 尚未签核、未提交比赛；无“首创/第一/保证/世界顶尖/全面领先”等夸大词 | 通过（见 RT-G1-11 的文档时效 note） |
| 隐私与仓库卫生 | `node scripts/privacy_scan.mjs`：filesScanned 94 / findings []；`private/` 被 `.gitignore` 忽略；本报告与测试未写入真实个人信息/Session/密钥 | 通过 |
| 当前不能宣称 | 正式 G1 Gate 签核、用户可用/无障碍合规、真人 5 秒/60 秒测试、可提交比赛 —— **均未完成/不得宣称**；真人测试仍 **0/0**；本报告仅为红队独立验收记录 | 必须如实 |

> 文档时效观察（RT-G1-11）：`docs/qa/data-provenance-checklist.md` §5 仍写“`src/data/` 不存在、UCI 未拉取”为 2026-12-16 首次审计快照，已落后于当前 5 卡 + UCI 落地；下次 T-04 更新应改为本次审计结果（不阻断 G1）。

## 6. Findings（按 `docs/qa/g1-redteam-plan.md` §1 格式）

> 严重级别口径沿用 `docs/qa/pr7-verification.md` §0：默认/正常路径即可触发或直接命中 blocker 判定项为 blocker；需显式错误输入/跨层组合或 API 防御纵深缺口为 major；不影响不变量的文案/健壮性/UX 为 minor。**未因进度降低任何级别**。

### RT-G1-01 · **blocker** · 导出校验入口可被陈旧/缺失 findings 绕过：open blocker 未清仍导出 final dossier；空白 reason 的 override 仍可导出

- **对应不变量**：`docs/contracts.md` §3 #4（open blocker 不得定稿/override 必须非空理由）、#10（导出 final dossier 前校验）；`g1-redteam-plan.md` §1 blocker 判定“open blocker 未清仍可定稿/导出”。
- **位置**：`src/harness/export.js:327-388`（`exportRunBundle` 的 openBlockers 只看调用方传入的 `findings`：`:342-347`；未看 `workspace`/review 产物中的 findings，也未校验 `mission.status`/`decisions`）；`src/harness/verifier.js:387-535`（`verifySession` 不校验 finding 当前状态与 review 产物/gate_decided 的一致性）。
- **复现输入**：`node tests/redteam/g1-findings-repro.mjs` 的 `RT-G1-01a/b`；核心最小复现：

```js
const { runtime, inputs } = createBuiltInRuntime({ root, clock });
const at = runtime.run(); // status=waiting_human，review 产物内仍有 3 个 open blocker
exportRunBundle({
  mission: at.mission, sessionEvents: at.session, checkpoints: at.checkpoints,
  workspace: runtime.workspace, evidenceCards: at.evidenceCards, claims: at.claims,
  findings: [], decisions: [], inputHashes: inputs.inputHashes,
  limitations: at.limitations, engineVersion: at.engineVersion,
  provenance: at.provenance, extraIds: ['ds-uci-student-mat', 'gate-01']
});
// 实际未抛 ExportError，返回 bundle（mission.status='waiting_human'，findings=[]，Markdown 研究报告）
```

  另：先合法 override 完成并导出，再仅把导出包中某条 `override` 的 `reason`（及对应 `gate_decided` payload）改成 `'   '` 后调用 `exportRunBundle`，仍成功导出。
- **期望 vs 实际**：期望导出入口从 `workspace` 的 review 产物/SessionLog 复核：存在 open blocker 或 `mission.status !== 'done'` 时抛 `ExportError`；override 决策必须非空 reason 且记录为 `overridden`。实际仅信任调用方 `findings`/`decisions`，传入 `[]` 或空白 reason 即绕过并返回 final dossier 文本。
- **说明**：默认 UI（`openExportModal` 检查 `snap().status==='done'` 与 `openBlockers()`）与 `runtime.exportRun()`（`status!=='done'` 抛 `NOT_DONE`）路径当前拦截；缺陷在于公共导出校验入口未 fail-safe，任何调用方传入陈旧/被裁剪 findings 或篡改决策即绕过硬门禁。
- **建议补的失败测试**：`tests/redteam/g1-findings-repro.mjs` RT-G1-01a（open blocker + `findings:[]` 必须抛 `ExportError`）、RT-G1-01b（空白 override reason 必须抛 `ExportError`）；转绿后并入 `g1-runtime.redteam.test.js`。另建议导出前校验 `mission.status==='done'`、从 review artifact 汇总 finding 并与 `findings` 对齐、对每个 decision 调 `validateGateDecision`。
- **状态**：verified（6217bb8 修复；独立复验见 §9）

### RT-G1-02 · **major** · Checkpoint 篡改检测不全：删空 `artifactHashes` / `lastSeq` 越界仍 `verify ok`；回放 checkpoint 校验同样接受清空哈希

- **对应不变量**：`docs/contracts.md` §3 #13（Checkpoint `artifactHashes` 必须与对应版本一致；`lastSeq`/完成步骤记录可复算）、#5（回放一致性）；`g1-redteam-plan.md` RT-CKPT-01（篡改 checkpoint 哈希、`lastSeq` 超出日志必须失败）。
- **位置**：`src/harness/session.js:271-284`（`CheckpointStore.verify` 只遍历 `checkpoint.artifactHashes` 的键，空对象天然通过；不接收/校验 session 的 `lastSeq`）；`src/harness/replay.js:129-155`（`verifyReplayCheckpoint` 同样只遍历原 checkpoint 的键，清空即通过）。
- **复现输入**：`node tests/redteam/g1-findings-repro.mjs` 的 `RT-G1-02a/b/c`：

```js
// 1) 删空哈希
const tampered = { ...cp, artifactHashes: {} };
store.verify(tampered, ws); // 实际 { ok: true, mismatches: [] }
// 2) lastSeq 越界
store.verify({ ...cp, lastSeq: 999 }, ws); // 实际 { ok: true, mismatches: [] }
// 3) 原 checkpoint 哈希被清空
verifyReplayCheckpoint({ ...snap, checkpoints: [{ ...cp, artifactHashes: {} }] }, snap, cp.id);
// 实际 { ok: true, mismatches: [] }
```

- **期望 vs 实际**：期望 `verify` 要求 checkpoint 的 `artifactHashes` 与 workspace 当前对应版本集合逐键相等（含“缺失键”），并校验 `lastSeq <= session.lastSeq`（或传入 session 校验）；`verifyReplayCheckpoint` 至少要求原 checkpoint 的非空哈希集合全部存在/匹配。实际缺失键与越界 `lastSeq` 均被忽略。
- **建议补的失败测试**：`g1-findings-repro.mjs` RT-G1-02a/b/c；并将“错误哈希/额外未知 artifactId”作为对照组保留。
- **状态**：verified（6217bb8 修复；独立复验见 §9）

### RT-G1-03 · **major** · 统计校验放过 n=0/n=1 的相关系数与缺 r/pValue 的 `status:ok` 条目

- **对应不变量**：`docs/contracts.md` §3 #8（统计结果必须携带 `n` 与缺失值处理说明；禁止输出无样本量的相关系数）；`g1-redteam-plan.md` RT-STAT-01（`n = 0` 或 `n = 1` 仍输出相关系数应拒绝）。
- **位置**：`src/harness/verifier.js:123-171`（`verifyAnalysisArtifacts` 的 `correlations` 检查仅要求 `entry.n` 为整数和 `missingStrategy` 非空，`:143-153`）；`src/harness/stats.js:196`（正确实现本身在 `n<2` 返回 `insufficient_n`，但 verifier 未校验导入/篡改产物）。
- **复现输入**：`node tests/redteam/g1-findings-repro.mjs` 的 `RT-G1-03a/b/c`：构造 `analysis` 产物 `correlations.G2 = { r:0.99, pValue:0.01, n:0 (或 1), status:'ok', missingStrategy:'pairwise_complete' }`，`summary.n` 同步为 0/1，claim `supported` + `numberRefs` 引用 `correlations.G2.r`；`verifyClaims` 返回 `pass`。另 `status:'ok'` 但删除 r/pValue 也返回 `pass`。
- **期望 vs 实际**：期望 `verifyAnalysisArtifacts`/`verifyClaims` 对 `n < 2`（或 `status:'ok'` 但 `r`/`pValue` 非有限数字）报 `fail`（如 `stat_insufficient_n` / `stat_correlation_invalid`）。实际仅检查“有整数 n 与字符串 missingStrategy”。
- **建议补的失败测试**：`g1-findings-repro.mjs` RT-G1-03a/b/c；正常统计产物（n=395）回归保持 pass。
- **状态**：verified（6217bb8 修复；独立复验见 §9）

### RT-G1-04 · **major** · `ToolRegistry.call` 允许调用方传入 `guard`/`session` 覆盖：绕过工具预算与主审计日志

- **对应不变量**：`docs/contracts.md` §3 #9（工具调用必须经 Registry 并留审计）、#16（工具调用预算超限必须停止/显式失败）、#11（SessionLog 记录）；默认失败安全/complete mediation。
- **位置**：`src/harness/tools.js:339-352`（`const session = callSession ?? this.#session; const guard = callGuard ?? this.#guard;`）；`:357-376`（`record` 写入调用方传入的 session）；`:407-414`（budget 用调用方传入的 guard）。
- **复现输入**：`node tests/redteam/g1-findings-repro.mjs` 的 `RT-G1-04a/b`：

```js
const guard = new RuntimeGuard({ maxRetriesPerStep: 0, maxToolCallsPerRun: 1, maxTurns: 1 });
const tr = new ToolRegistry({ guard, roles: { scout: { allowedTools: ['echo'] } } });
// ...register echo...
tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '1' } }); // 用掉唯一预算
tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '2' } }); // 正确抛 TOOL_BUDGET_EXCEEDED
tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '3' },
  guard: { consumeToolCall() { return 1; } } }); // 实际成功返回 { y: '3' }
// 审计覆盖：主 session 的 size 不增加，事件写到外部 fake session
```

- **期望 vs 实际**：期望 Registry 始终使用构造时的受控 guard/session（或明确拒绝调用级覆盖），任何调用都消耗预算并写入注册表绑定的 SessionLog；对传入 replaceable session/guard 应拒绝或忽略。实际调用方可直接替换，预算/审计被绕过（角色白名单/preTool/outTool/schema 仍生效）。
- **建议补的失败测试**：`g1-findings-repro.mjs` RT-G1-04a/b；建议断言即使传入 `guard`/`session` 字段也不得覆盖（或抛出 `INVALID_CALL`），且主 session 事件数 +1。
- **状态**：verified（6217bb8 修复；RT-G1-04a 断言已按加强方式修正；独立复验见 §9）

### RT-G1-05 · **major** · ContextRefs 未被导出/会话校验：缺少 `contextRefs` 或悬空引用仍 `verifySession pass`

- **对应不变量**：`docs/contracts.md` §3 #12（每个角色执行必须产生 `ContextRefs`；引用必须存在；否则校验失败）；`g1-redteam-plan.md` RT-CTX-01。
- **位置**：`src/harness/verifier.js:387-535`（`verifySession` 未读取/校验 `step_finished.payload.contextRefs`，也未校验角色执行覆盖）；`src/harness/export.js:348-356`（导出前只调 `verifySession`/`verifyClaims`/`verifyProvenance`，没有 ContextRefs 校验）。
- **复现输入**：`node tests/redteam/g1-findings-repro.mjs` 的 `RT-G1-05a/b`：取内置流程到闸门的 session，删除所有 `step_finished.payload.contextRefs`，或改成 `{ roleId:'conductor', artifactIds:['art-ghost-v1'], evidenceIds:['ev-ghost'], eventSeqs:[9999] }`，调用 `verifySession` 均返回 `pass`。
- **期望 vs 实际**：期望 `verifySession`（及导出前）对每个 `step_finished` / 角色执行校验 `contextRefs` 存在、`roleId` 合法、所有 artifact/evidence/eventSeq 可解析；缺失或悬空报 `context_refs_missing` / `context_refs_unresolved`。实际完全不检查。运行时自身 ContextRefs 正常（`RT-G1-CTX-01` 通过），缺陷在校验/导出入口。
- **建议补的失败测试**：`g1-findings-repro.mjs` RT-G1-05a/b；正常运行时上下文回归保持 pass。
- **状态**：verified（6217bb8 修复；独立复验见 §9）

### RT-G1-06 · **major** · 反写死不完整：任意研究问题只改问题句，草稿标题/范围/主张/分析仍写死数学任务；外部改数据集行数仍写死 N=395

- **对应**：`docs/00-brief.md` §7 P0-1/`docs/product/acceptance.md` A1-04（改变输入或演示变异数据可观察到对应产物变化）、任务卡“反写死验证；确认无硬编码导出内容”；证据口径（不让用户误以为回答了其问题）。
- **位置**：`src/ui/app.js:112-116`（`createRuntime` 只覆盖 `mission.question`，`scope/nonGoals/deliverable` 仍取 `BUILT_IN_INPUTS.mission`）；`src/harness/agents.js:361-371`（`renderDraftMarkdown` 标题写死“影响高中生数学成绩的关键因素”，范围写死“student-mat（N=395）”；`:242-359` 主张固定 G2/studytime/failures/higher 与待审稿句子）；`src/harness/demo-inputs.js:28-59`（built-in mission 范围/非目标写死）；`src/harness/agents.js:93-95` 与 `125-128` 局限/伦理写死 N=395/数学课程。
- **复现输入**：
  1. UI（Chrome 脚本 `E.custom-question-no-hardcoded-math-title`）：把问题改为“完全不同的研究问题：咖啡摄入量与睡眠时长有关联吗？”→ 跑完流程 → 导出预览：

```text
question: 完全不同的研究问题：咖啡摄入量与睡眠时长有关联吗？
previewTitleLine: # 研究备忘：影响高中生数学成绩的关键因素（v2）
hasStudentMat: true
analysisHasG3: true
（12 条主张仍围绕 G3 / studytime / higher，分析仍是 UCI student-mat n=395）
```

  2. Node：把内置 CSV 截为 100 行传入 `ResearchRuntime` → 分析 `n=100`，但 `mission_brief` 与局限仍含硬编码 `N=395`；把 G3 全部 +5 时统计/主张/哈希真实变化（正常）。
- **期望 vs 实际**：期望（任一）① 对任意问题明确在前端提示“完整 7 阶段仅绑定内置 UCI 数学任务，问题输入只改任务标题/简报”，且草稿标题/范围不冒用无关问题；或 ② 让标题/范围/局限/主张由输入数据与问题生成，数据集行数变化时 N 等数字同步。实际只改问题句，其余写死“数学成绩/student-mat/N=395”。
- **建议补的失败测试**：Chrome 脚本 `E.custom-question-no-hardcoded-math-title`（已红灯）；Node 新增：截断数据集 100 行后 `brief.payload.limitations`/导出的 `N=395` 动态为 100，或断言 UI 显示固定内置任务提示。
- **状态**：verified（6217bb8 修复；任意问题降级/动态 N 独立复验见 §9）

### RT-G1-07 · **major** · 导出弹窗（`aria-modal="true"`）无焦点陷阱：键盘 Tab 可逃逸到背景控件

- **对应**：`docs/product/acceptance.md` A6-04（键盘可完成流程、焦点可见）与 c2-spec §9.2/§6 弹窗无障碍；README.md:57 已列为已知限制（“未做完整 focus trap”）。
- **位置**：`src/ui/app.js:1504-1533`（渲染 `role="dialog" aria-modal="true"` 的弹窗）、`:2061-2086`（keydown 只处理 Esc/Enter/Ctrl+Enter，无 Tab 循环/背景 inert）；`src/ui/template.html:105`。
- **复现输入**：Chrome 脚本 `B.export-modal-focus-trap`：完成闸门 → 打开导出弹窗 → 焦点在 `#btnCloseModal` → 连续 `Tab` 16 次；实际焦点序列逃逸到 `BODY`、`#btnNew`、`#btnWbToggle`（背景仍可聚焦/可操作）；下载按钮与 Esc 返回触发按钮正常。
- **期望 vs 实际**：期望弹窗打开时焦点限制在弹窗内（或背景 `inert`），关闭后返回触发按钮。实际无陷阱，键盘/读屏用户可能离开对话框并操作背景（含“新建研究”）。
- **建议补的失败测试**：Chrome 脚本 `B.export-modal-focus-trap`（已记录 3 个逃逸元素）；修复后断言 16 次 Tab 全程 `closest('#exportModal')`。
- **状态**：verified（6217bb8 已为导出/新建弹窗补 focus trap；移动工作台抽屉 focus trap 仍为 README 已知限制，未发现新重点阻断；见 §9）

### RT-G1-08 · **minor** · `verifySession` 健壮性/一致性边界：null 事件抛 TypeError；重复 `finding_created` 与 trust 篡改未拒绝

- **对应不变量**：`docs/contracts.md` §3 #11（事件-对象对应/seq 校验）、#15（SessionEvent actor/trust 不被覆盖）；`g1-redteam-plan.md` RT-SESS/RT-INJ。
- **位置**：`src/harness/verifier.js:401-445`（缺失 `isPlainObject(event)` 防护，`:443-445` 直接访问 `event.refs`）；`:493-508`（无重复 finding_created 检测、不比对 payload severity/status 与 finding；也不校验 step/actor 的 trust 策略）。
- **复现输入**：`g1-findings-repro.mjs` RT-G1-08a/b/c：`verifySession({ sessionEvents: [null] })` 抛 `TypeError: Cannot read properties of null (reading 'refs')`；复制 `finding_created` 事件并重排 seq 后仍 pass；把某 `step_started` 的 `trust` 改为 `user_input` 仍 pass。
- **期望 vs 实际**：期望 `verifySession` 对畸形事件返回 `status:'fail'` 不崩溃；重复 `finding_created` 报错；非系统事件类型不得带 `user_input` 等非预期 trust（或至少暴露不一致）。实际 null 崩溃，其余静默 pass。正常运行时 SessionLog 不可变且 trust 正确（`RT-G1-SESS-01`、`RT-G1-INJ-01` 通过），影响主要在导入/篡改会话的校验防线。
- **建议补的失败测试**：`g1-findings-repro.mjs` RT-G1-08a/b/c；修复后并入主测试。
- **状态**：verified（6217bb8 修复；独立复验见 §9）

### RT-G1-09 · **minor** · 新建研究成功生成后清空问题/CSV/笔记输入框，继续改 CSV 重试会报“请输入研究问题（必填）”

- **对应**：P0-5 最小新建研究可用性（A5-05 边界输入；非契约不变量）。
- **位置**：`src/ui/app.js:1678-1721`（`renderNewModal` 每次重新 `innerHTML`，textarea 无 value 绑定）、`:1732-1794`（`submitNewResearch` 仅在错误分支调 `restoreNewFields`，`:1742/1755/1761`；成功分支 `:1793` 未恢复）。
- **复现输入**：Chrome 脚本 `D.new-research-fields-retained-after-success`：新建研究输入问题+CSV+笔记，点击“生成基础产物（本地）”成功显示结果后读取 `#newQuestion/#newCsv/#newNotes` → 均为空字符串；只改 CSV 再点提交 → 触发“请输入研究问题（必填）”而不是更新画像。
- **期望 vs 实际**：期望成功渲染结果时保留用户输入（错误分支已保留），便于修改后重试；或清空时明确提示。实际静默清空。
- **建议补的失败测试**：Chrome 脚本 `D.new-research-fields-retained-after-success`（已红灯）。
- **状态**：verified（6217bb8 修复；独立复验见 §9）

### RT-G1-10 · **minor** · 闸门 API 边界语义：`accept_fix`/`edit` 不要求 `human:*` actor；`edit` 可无 `editedText` 通过 API（UI 侧已拦截）

- **对应不变量**：`docs/contracts.md` §3 #4 / `GateDecision` 语义；`gate-decision.actor` 示例 `human:owner`，UI 规约“人工闸门三种人工动作”；契约仅明文要求 `override` 人类 + 理由。
- **位置**：`src/harness/gates.js:68-112`（只有 `action==='override'` 检查 `actor.startsWith('human:')` 与 reason；`:101-103` 仅校验 `editedText` 类型，不要求 edit 必填）、`:217-225`（`#apply` 直接置 resolved）。
- **复现输入**：`GateManager` 加载 open blocker，调用 `decide({gateId:'gate-01', findingId:'fnd-001', action:'accept_fix', actor:'agent:synthesizer', reason:''})` 成功；`decide({..., action:'edit', actor:'human:owner', reason:''})`（无 `editedText`）成功。UI（`app.js:1922-1932`）在页面层禁用了空 edit 文本并使用 `human:owner`。
- **期望 vs 实际**：期望与产品/契约确认：是否为所有 GateDecision 统一要求 `human:*`（或明确编辑动作 reason 可空），并为 `edit` 规定非空 `editedText`（或文档明确 runtime 会自动回退改写）；当前 API 边界与 UI 口径不一致，导入/脚本调用可产生非人类 accept_fix 或空 edit。
- **建议补的失败测试**：若确认统一人工动作：`GateManager` 测试断言 `accept_fix`/`edit` 非 `human:*` 抛 `NON_HUMAN_*`、`edit` 缺 `editedText` 抛 `MISSING_EDITED_TEXT`；先更新 `docs/contracts.md` 并会签。
- **状态**：verified（`docs/contracts.md` §3.1 已显式澄清边界，红队确认；保留后续收紧建议，不阻断 G1；见 §9）

### RT-G1-11 · **minor** · 文档时效：`data-provenance-checklist.md` §5 仍写“无 src/data、UCI 未拉取”；README 写“通过红队”需随本次 findings 更新

- **位置**：`docs/qa/data-provenance-checklist.md:116-127`；`README.md:4`、`:25`、`:57`。
- **复现输入**：`grep -n "不存在" docs/qa/data-provenance-checklist.md`；对照当前 `src/data/`（3 个 UCI 文件 + 5 张卡）与本次 findings。
- **期望 vs 实际**：期望清单快照注明“已由 T-05/T-08 落地并由 T-09 复核”，README 的“已通过红队”改为“既有断言通过；T-09 存在 1 blocker/6 major/4 minor 待修”或修复后再写通过。实际清单仍为首次审计快照；README 概述未反映本次红队结果。属文档口径/时效问题，不阻断代码不变量。
- **建议补的失败测试**：非代码；在 `tests/redteam/repo-invariants.redteam.test.js` 可补文档一致性断言（数据落地后清单不得再写“不存在/UCI 未拉取”）。
- **状态**：verified（README 已更新为“T-09 finding 已修复待复验/Chrome 40/40”；`data-provenance-checklist.md` §5 保留首次审计历史快照，建议后续 T-04 更新，不阻断 G1；见 §9）

## 7. 非缺陷观察与正向确认

- `Workspace`（不可覆盖/新版本新 id/`supersedes`/单写草稿）、`SessionLog`（append-only/冻结/seq）、`ContextAssembler`（类型/角色/引用校验）、`ToolRegistry` 自检与 pre/post hooks（正常调用路径）、`RuntimeGuard` 配置与超限 `step_failed`、`verifyClaims` 引用/数字/类别/来源主路径、`verifyProvenance`、正常导出链与回放一致性均通过独立反例。
- 真实 Chrome：`release/study-agent.html` 单文件离线可用、0 外部请求/0 报错、320px 无横向溢出、对比度最低 4.93（≥4.5）、键盘主路径可完成并焦点可见（除 RT-G1-07 弹窗焦点陷阱）。
- 证据卡/数据来源实际哈希与引文一致；`demo_corpus` 未冒充真实文献；新建研究只作本地最小画像且无持久化/上传；注入文本只作数据。
- 测试全绿不等于用户可用/无障碍合规：本次未做读屏器（NVDA/VoiceOver）人工走查、未做真人 5 秒/60 秒测试（仍 0/0）；自动对比度扫描与自动化检查不能替代人工无障碍与用户验证。

## 8. 签核与交接

| 角色 | 对象 | 结论 | 日期 | 证据 |
|---|---|---|---|---|
| 红队与质量 | G1 `release/study-agent.html`（基线 `ea6034c`） | **不通过（存在 blocker）**：RT-G1-01 blocker；RT-G1-02/03/04/05/06/07 major；RT-G1-08/09/10/11 minor。核心 UI 主流程可跑通但导出门禁/校验缺口需先修。 | 2026-12-16 | 本报告 §1–§6；`tests/redteam/g1-runtime.redteam.test.js`、`tests/redteam/g1-findings-repro.mjs`、`tests/redteam/g1-ui-chrome.redteam.mjs`；截图本地 `private/g1-redteam/` |

**交接/下一步**：

1. 团队助理：按本报告建工程修复任务卡，**blocker RT-G1-01 优先**；修复后由红队复验 `node tests/redteam/g1-findings-repro.mjs`（目标 15/15 转绿）与 Chrome 脚本（目标 40/40），再更新本报告 finding 状态；工程不得删改红队断言求绿。
2. 工程修复建议（仅建议，红队未改产品代码）：① `exportRunBundle` 从 review 产物/工作区核对 open blocker、`mission.status==='done'`、逐条验证 `GateDecision`；② `CheckpointStore.verify`/`verifyReplayCheckpoint` 要求哈希集合完全一致并校验 `lastSeq`；③ `verifyAnalysisArtifacts` 拒绝 `n<2` 的相关系数与缺 r/pValue；④ `ToolRegistry.call` 禁用/忽略调用级 session/guard 覆盖；⑤ `verifySession` 校验 ContextRefs、finding_created 唯一性与 trust 策略并防 null；⑥ 明确问题输入与内置任务边界/去写死标题与 N=395；⑦ 导出弹窗加 focus trap；⑧ 新建研究成功保留输入。
3. 产品/设计：确认 RT-G1-10 的契约边界（accept_fix/edit 是否统一人类 actor、edit 是否必填 editedText），更新 `docs/product/acceptance.md` 的 P0 证据状态（当前仍如实为 0/7、真人 0/0，不得提前勾选）。
4. 不得据本报告宣称：G1 Gate 已签核、用户可用、无障碍合规、真人测试完成或比赛可提交；对外与 Gate 决策仍由负责人本人执行。

## 9. 复验记录（修复分支 `fix/t-09-g1-runtime-fixes` @ `6217bb8`）

> 复验日期：2026-12-16

> 复验基线：`6217bb86c0aeebc992969032080e34332628138c`（`fix/t-09-g1-runtime-fixes`，含 `f5b7c9e` 修复 + `6217bb8` 回归/契约澄清；父提交 `7bcd69d`）

> 复验分支：`redteam/g1-runtime-reverify`（从 `6217bb8` 切出；只改 `tests/redteam/` 与 `docs/qa/g1-runtime-report.md`，不改产品代码）

> 修复件取件：`git fetch origin fix/t-09-g1-runtime-fixes`（与共享 bundle `/trae/shared/agv2_328879f0199959dbf791abb40d39d5991be95326/t-09-fix/t-09-g1-runtime-fixes.bundle` head `6217bb8` 一致）

> 原始失败证据保留：§0–§8、`7bcd69d` 提交历史、以及本节 §9.1 在旧代码上重跑仍 15/15 失败的输出；未删除/弱化任何断言，未降低严重级别。

### 9.1 RT-G1-04a 断言自相矛盾复核与修正（加强而非弱化）

**复核结论：工程判定成立，原断言确实自相矛盾。** 原 `tests/redteam/g1-findings-repro.mjs` 第 184–187 行（`7bcd69d`）：

```js
tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '1' }, session }); // 已用完唯一预算
assert.throws(() => tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '2' }, session }), { code: 'TOOL_BUDGET_EXCEEDED' });
const bypass = tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '3' }, session, guard: { consumeToolCall() { return 1; } } });
assert.fail(`传入自定义 guard 后预算被绕过并成功返回：${JSON.stringify(bypass)}`);
```

- 若产品修复正确：第 3 次调用必须被预算拒绝并抛出 `TOOL_BUDGET_EXCEEDED` → 异常在到达 `assert.fail` 前抛出 → `check()` 捕获任意异常并判该 check **FAIL**；
- 若产品未修复：第 3 次调用返回结果 → 执行 `assert.fail` 抛 `AssertionError` → `check()` 捕获后仍判 **FAIL**。
- 因此该复现断言在任何实现下都不可能通过，属于复现脚本自身缺陷，不是产品漏修；RT-G1-04 问题本身与严重级别不变（major），RT-G1-04b 已在 6217bb8 上验证通过。

**修正（加强）：** 将第 3 次调用改为 `assert.throws(..., { code: 'TOOL_BUDGET_EXCEEDED' })`，即要求“即使调用方传入伪造 guard，也必须被注册表绑定的预算守卫以精确错误码拒绝”——比原断言更强（原断言只希望“不能成功返回”，新断言要求精确拒绝码；任何成功返回/其他错误码/不抛错都 FAIL）。实际 diff（`7bcd69d..redteam/g1-runtime-reverify`）：

```diff
--- a/tests/redteam/g1-findings-repro.mjs
+++ b/tests/redteam/g1-findings-repro.mjs
@@ -183,8 +183,11 @@ check('RT-G1-04a', 'ToolRegistry.call 不得接受调用方提供的 guard 绕
   });
   tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '1' }, session });
   assert.throws(() => tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '2' }, session }), { code: 'TOOL_BUDGET_EXCEEDED' });
-  const bypass = tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '3' }, session, guard: { consumeToolCall() { return 1; } } });
-  assert.fail(`传入自定义 guard 后预算被绕过并成功返回：${JSON.stringify(bypass)}`);
+  assert.throws(
+    () => tr.call({ toolName: 'echo', roleId: 'scout', args: { x: '3' }, session, guard: { consumeToolCall() { return 1; } } }),
+    { code: 'TOOL_BUDGET_EXCEEDED' },
+    '即使调用方传入自定义 guard，也必须被注册表绑定的预算守卫以 TOOL_BUDGET_EXCEEDED 拒绝'
+  );
 });
```

- **不在旧代码上变绿（保留失败证据）**：在 `7bcd69d` 产品代码 + 修正后脚本上运行 `node tests/redteam/g1-findings-repro.mjs` → 仍 **15/15 FAIL**（`RT-G1-04a` 因第 3 次调用返回而被 `assert.throws` 判 FAIL），退出码 1；原失败记录 §1.5 保留。
- **在修复分支上转绿**：`6217bb8` 的 `src/harness/tools.js` 已忽略调用级 `session`/`guard` 覆盖（`const session = this.#session; const guard = this.#guard;`），`RT-G1-04a` 通过。

### 9.2 在 `6217bb8` 上的实际验证命令与输出

复验工作树由 `git archive 6217bb8` 导出到临时目录，并叠加本复验分支的断言修正（等价于 `redteam/g1-runtime-reverify` @ `116f151` 的 `tests/redteam/` 内容）；未改任何产品代码。

```text
$ node tests/redteam/g1-findings-repro.mjs
PASS RT-G1-01a exportRunBundle 在会话仍存在 open blocker（findings 传入空数组）时必须拒绝 final dossier
PASS RT-G1-01b exportRunBundle 拒绝空白 reason 的 override 决策
PASS RT-G1-02a CheckpointStore.verify 必须检出被删空 artifactHashes 的篡改检查点
PASS RT-G1-02b CheckpointStore.verify 必须检出 lastSeq 超出日志长度的检查点
PASS RT-G1-02c verifyReplayCheckpoint 必须检出原 checkpoint 的 artifactHashes 被清空
PASS RT-G1-03a verifyClaims 必须拒绝 n=0 仍输出非空相关系数的 analysis 产物（不变量 8 / RT-STAT-01）
PASS RT-G1-03b verifyClaims 必须拒绝 n=1 仍输出非空相关系数的 analysis 产物
PASS RT-G1-03c verifyClaims 必须拒绝 status=ok 但缺少 r/pValue 的相关系数条目
PASS RT-G1-04a ToolRegistry.call 不得接受调用方提供的 guard 绕过工具预算（不变量 16）
PASS RT-G1-04b ToolRegistry.call 不得通过 caller-supplied session 绕过注册表自身审计日志（不变量 9/11）
PASS RT-G1-05a verifySession/export 必须拒绝 step_finished 缺少 contextRefs 的会话（不变量 12）
PASS RT-G1-05b verifySession/export 必须拒绝 contextRefs 含悬空 artifact/evidence/eventSeq
PASS RT-G1-08a verifySession 遇到 null 事件应返回 fail 而不是抛 TypeError
PASS RT-G1-08b verifySession 必须拒绝重复的 finding_created 事件
PASS RT-G1-08c verifySession 必须拒绝把 step_started 事件的 trust 篡改为 user_input（不变量 15）
{
  "script": "tests/redteam/g1-findings-repro.mjs",
  "total": 15,
  "passed": 15,
  "failed": 0,
  "failedIds": []
}
退出码 0
```

```text
$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..156
# tests 156
# suites 0
# pass 156
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3012.010854
```

```text
$ node scripts/check.mjs
{
  "ok": true,
  "filesScanned": 95,
  "privacyFindings": 0,
  "dataSource": {
    "ok": true,
    "manifest": "public-samples/uci-student-performance.source.json",
    "filesVerified": 3,
    "problems": []
  },
  "problems": []
}

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 95, "findings": [] }
```

```text
$ node tests/redteam/g1-ui-chrome.redteam.mjs --shots private/g1-redteam-reverify
Chrome/157.0.8103.38
PASS A.idle-initial / contrast:idle-1440
PASS A.run-7-phases-human-gate-blocked / A.evidence-categories-visible / A.workbench-evidence-categories-source
PASS A.trace-seq-contiguous / A.replay-at-gate-consistent
PASS A.override-empty-disabled-and-overridden-recorded / A.accept-edit-empty-guard-and-ready-state / contrast:ready-1440
PASS A.export-modal-integrity / contrast:export-modal-1440
PASS A.export-files-content-and-independent-hash / A.esc-export-modal-focus-return / A.replay-done-consistent
PASS B.tab-order-and-focus-visible / B.keyboard-gate-tab-enter-accept / B.keyboard-gate-form-override / B.esc-cancels-gate-form
PASS B.modal-download-reachable-by-tab / B.export-modal-focus-trap
PASS C.320-idle-no-overflow-controls / contrast:idle-320 / C.320-blocked-no-overflow-readable / contrast:blocked-320
PASS C.320-drawer-no-overflow / contrast:drawer-320 / C.320-drawer-esc-close
PASS C.320-export-modal-no-overflow / contrast:export-modal-320 / contrast:new-modal-1440
PASS D.new-research-fields-retained-after-success / D.new-research-csv-profile-and-no-persistence / D.new-research-csv-change-changes-stats
PASS D.new-research-injection-isolated / D.demo-gate-unaffected-after-injection
PASS E.custom-question-drives-runtime-outputs / E.custom-question-no-hardcoded-math-title
PASS F.zero-console-errors / F.zero-external-requests
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 40, "passed": 40, "failed": 0, "failedIds": [] } }
退出码 0
```

- `release/study-agent.html`（`6217bb8`）：490329 字节，SHA-256 `9b11b73dc87d5e968a42013191883fc082b94ba9c9b4a3c78b01ca5207d6ea82`。
- 导出三文件（Chrome 实测）：12 产物 / 58 事件 / 5 证据（3 `real_public` + 2 `demo_corpus`）/ 12 主张 / 5 findings / 3 decisions；独立复算哈希 0 不一致、seq 连续、trace 对齐；`research-dossier.md` 18966 字节。
- 对比度（独立扫描）：1440 空态 86 节点/5.26，可定稿 127/5.20，导出弹窗 144/5.20；320 空态 36/5.26，阻断 45/4.93，抽屉 79/4.93，导出弹窗 67/5.20，新建弹窗 95/5.26；全部 0 违规。
- 0 外部请求（仅本地 `file://` 加载）、0 console/page/log 错误；截图与 `chrome-report.json` 存本地 `private/g1-redteam-reverify/`（`.gitignore` 忽略，不入库）。
- 反写死独立复核（`6217bb8` 临时工作树）：截断数据集为 100 行后 `analysis.n=100`、brief scope `N=100`、protocol 局限 `N=100`（不再写死 395）；不支持的问题（咖啡因/睡眠）输出 `questionSupport.supported=false`、`reportTitle` 带“内置演示数据不支持，已降级说明”、草稿标题同步、6 条 claim 带降级/不构成回答说明，未伪造结论。

### 9.3 逐项复验状态（`6217bb8`）

| Finding | 级别 | 复验结果 | 证据 |
|---|---|---|---|
| RT-G1-01 | blocker | **已关闭（verified）** | `g1-findings-repro` RT-G1-01a/b PASS；`exportRunBundle` 新增 `verifyExportGate`：校验 `mission.status==='done'`、从最新 review 产物复核 open blocker/findings 对齐、逐条 `validateGateDecision`、复核 `gate_decided` 与 override 人类+理由证据 |
| RT-G1-02 | major | **已关闭（verified）** | RT-G1-02a/b/c PASS；`CheckpointStore.verify`/`verifyReplayCheckpoint` 校验缺失/多余哈希、`lastSeq` 上界与原产物集合 |
| RT-G1-03 | major | **已关闭（verified）** | RT-G1-03a/b/c PASS；`verifyAnalysisArtifacts` 拒绝 `n<2` 相关与非有限 r/pValue 的 `status:ok` |
| RT-G1-04 | major | **已关闭（verified）** | RT-G1-04a（修正后）/04b PASS；`ToolRegistry.call` 固定使用注册表绑定的 `#session`/`#guard`，忽略调用级覆盖 |
| RT-G1-05 | major | **已关闭（verified）** | RT-G1-05a/b PASS；`verifySession` 校验每个 `step_finished` 的 ContextRefs 存在、角色合法、artifact/evidence/eventSeq 可解析 |
| RT-G1-06 | major | **已关闭（verified）** | Chrome `E.custom-question-no-hardcoded-math-title` PASS；`assessQuestionSupport` 不支持时显式降级并改标题/范围/主张；行数 `N=` 动态；100 行/不支持问题独立复核通过 |
| RT-G1-07 | major | **已关闭（verified）** | Chrome `B.export-modal-focus-trap` PASS（40 次 Tab 无逃逸）；新建研究弹窗亦补焦点陷阱；移动抽屉 focus trap 仍为 README 已知限制（非本次 P0 阻断） |
| RT-G1-08 | minor | **已关闭（verified）** | RT-G1-08a/b/c PASS；`verifySession` 对 null 事件返回 fail 不崩溃、拒绝重复 `finding_created`、校验事件 `trust==='system'` |
| RT-G1-09 | minor | **已关闭（verified）** | Chrome `D.new-research-fields-retained-after-success` PASS；成功渲染后保留问题/CSV/笔记输入 |
| RT-G1-10 | minor | **已关闭（verified，契约澄清）** | `docs/contracts.md` §3.1 + D016 显式澄清：override 强制 `human:*`+非空 reason；accept_fix/edit 仅要求非空 actor/reason、UI 与验收统一 `human:*`、edit 缺文本回退确定性改写。**红队确认该边界语义**；后续如需强制 `human:*`/硬校验 editedText 应走契约变更 + 失败测试，不阻断 G1 |
| RT-G1-11 | minor | **已处理（verified，非阻断）** | README 已更新为“T-09 finding 已修复待红队复验（Chrome 40/40）”；`data-provenance-checklist.md` §5 仍保留首次审计历史快照，建议 T-04 后续同步，不影响当前结论 |

### 9.4 复验结论

- **红队复验通过：RT-G1-01（blocker）与 RT-G1-02..07（major）、RT-G1-08..11（minor）均已核实修复或澄清，无剩余阻塞项。**
- **可进入 G1 签核流程（红队侧条件满足）**：真实 Chrome 40/40、15/15 复现转绿、156/156 Node 测试通过、check/privacy 通过、0 外部请求/0 报错、320px/键盘/对比度通过；仍不得替代负责人/产品 Gate 签核与真人测试。
- **边界不变**：真人测试仍 0/0、读屏器人工走查未做、移动抽屉 focus trap 待后续；不得宣称“用户可用/无障碍合规/G1 已签核/可提交”。

---

## 10. T-10E 复验记录（C2 UI · T-10B F-01–F-04 新规格）

> 日期：2026-12-17  
> 角色：红队与质量（独立于工程；只读规格/代码/产物；本任务只写 `tests/redteam/` 与 `docs/qa/`）  
> 基线：`main` `238954ce6117016b428c7337652ae2e5da80c47e`（含 T-10C F-01–F-04 工程实现与 T-10D）  
> 分支：`redteam/t-10e-c2-ui`  
> 规格依据：`design/c2-spec.md` v1.1（F-01–F-04）与 `docs/contracts.md` v0.2.1；未修改产品代码、`tests/unit/`、`design/` 与既有契约/安全断言。  
> 产物：更新 `tests/redteam/g1-ui-chrome.redteam.mjs`（旧规格失败保留在下方，随后按新规格扩展）；本记录。

### 10.1 旧规格脚本先跑并记录失败（预期，未跳过）

在基线 `238954c` 上、更新断言前先原样运行现有脚本：

```text
$ node tests/redteam/g1-ui-chrome.redteam.mjs
PASS A.idle-initial
PASS contrast:idle-1440
FATAL Error: 等待超时：运行到 HUMAN_GATE
    at waitFor (file:///workspace/research-harness-0km6vj4x/tests/redteam/g1-ui-chrome.redteam.mjs:203:11)
    at async file:///workspace/research-harness-0km6vj4x/tests/redteam/g1-ui-chrome.redteam.mjs:257:3
退出码 1
```

- **原因（与 T-10B F-01 一致）**：旧脚本假设首屏输入框预填内置演示问题，聚焦输入框后直接按 Enter 即启动并等待旧芯片文案 `等待人工`。新规格要求默认空态（输入为空、无预填、无演示计划卡）且空输入不启动；因此旧脚本未按新入口启动，等待 HUMAN_GATE 超时。**这是规格变更导致的旧断言失效，不是产品回归；未跳过该失败。**

### 10.2 哪些旧 UI 断言因规格变更更新，为何不是弱化

| 旧断言/流程（`238954c` 版脚本） | 新规格更新 | 为何不是弱化 |
|---|---|---|
| 首屏只检查标题/品牌/7 阶段/6 Agent；随后聚焦 `#questionInput` 按 Enter 启动 | 新增 `A.idle-empty-welcome-boundary-mechs`：默认 `value=""`、占位符中性、无预填/无 `data-card`、边界句逐字可见（11.5px）、3 条机制短句逐字可见（`OL/LI`）、真实 `<button>`「载入内置示例任务」可见；新增 `A.empty-input-run-step-enter-does-not-start-with-hint`：空输入点运行/单步/Enter 均不启动并出现固定提示且焦点回输入框；以「载入内置示例任务」一键填充并启动（`A.load-demo-fills-and-starts`）；键盘路径改为 Tab/Enter 激活该真实按钮（`B.keyboard-start-shows-f02-components`） | 旧首屏检查（品牌、7 阶段、6 Agent、无旧名/占位）全部保留；从“预填+直接运行”改为同时验证“空态不预填/不启动 + 次级入口一键填充并启动”，覆盖面增加 |
| 就绪等待与芯片：`statusChip` 含 `等待人工`；阻断期只检查 `等待人工 · N` / `去处理阻断 →` | 按 F-02 更新为 `等你拍板 · N 项`、顶部固定条「审稿拦下 N 处内容，处理前不能定稿」+ danger 主按钮「去处理（N）→」、状态芯片、流顶部 sticky「阻断摘要 · N 条待处理」（N 条 open blocker 的 claim 摘要/类别/claim id/直达）、首次「什么是审稿阻断？」解释每轮仅 1 个、`role=alert aria-live=assertive aria-atomic=true` 的 `.sr-only` 播报；断言固定条在流外且滚动时位置不变、主按钮与摘要条目直达并聚焦对应 finding 且不强制打开工作台；断言旧文案 `等待人工 · ` / `去处理阻断 →` 不再出现 | 旧门控不变量全部保留并加强：仍断言 7 阶段与 HUMAN_GATE（5 done、REVIEW waiting、FINALIZE 未完成、`gateRail` 含等待人工 N）、5 条 finding 顺序（前 3 blocker open、后 2 major）、阻断期无导出按钮、工作台默认收起且徽标 N 与 `aria-label` 一致；`N` 不写死：由 DOM 中 open blocker finding 数推导，并校验固条/按钮/芯片/摘要标题与条目数/徽标/`gateRail`/播报全部与 N 一致，且在 override 一条后同步变为 `N-1` |
| 三种人工动作只检查 chip 含 `等待人工` | 保留空理由禁用→写入 `overridden` 且含“不算系统通过”、空改写禁用→`accept_fix`/`edit` 与 `resolved`；增加动作后固定条/主按钮/摘要标题/条目数/徽标同步递减、首次解释仍仅 1 份且播报文本保持进入时一次写入；就绪后断言固定条/摘要/解释消失、成功告警条出现、徽标隐藏 | 未删除任何旧断言；新增对 F-02 动态 N 与组件生命周期的一致性的独立验证；同时继续由真实导出文件复核 3 条 decision 的 actor/reason/action 与 blocker 状态 |
| 新建研究/注入后关闭弹窗直接点 `#btnRun` 启动内置演示 | 改为点击「载入内置示例任务」启动内置演示（空态默认无预填，`#btnRun` 不应自动套用示例问题） | 新建研究字段保留、CSV 画像变化、无存储、提示注入隔离、注入后门控不受影响（6 Agent、3 blocker open、摘要/芯片 N 一致）全部保留；只是按 F-01 改用了次级入口，未降低注入/隔离断言强度 |
| 320px 只检查空态控件与阻断 finding 可读；阻断起点点 `#btnRun` | 改为点「载入内置示例任务」；新增 320 空态欢迎块/边界句/3 条机制/次级入口可见且不溢出、阻断固定条与按钮在视口内、摘要 `sticky/top=0/overflow-y=auto/max-height`、N 条条目、首次解释 1 份、来源播报、`-webkit-line-clamp:2`、无分隔条、N 与 open blocker 一致；新增 `C.1023-breakpoint-mobile-drawer-no-resizer` 验证 ≤1023 仍为覆盖抽屉、无分隔条、Esc 关闭且无横向溢出 | 320 无溢出、抽屉宽度/遮罩/aria-expanded/Esc、导出弹窗与三下载按钮可点、对比度扫描等旧断言全部保留并增加新组件检查 |
| 无桌面工作台拖宽检查 | 新增 `A.f03-desktop-resizer-range-keyboard-pointer-no-storage` 与 `B.reset-demo-resets-workbench-width-348`：默认 348、仅桌面展开可见 8px 命中带、`role=separator`/`aria-orientation=vertical`/`aria-label`/`aria-controls`/`aria-valuemin=300`/`aria-valuemax=560`/`aria-valuenow`/`tabindex=0`；键盘 ←/→ ±16、Shift ±48、Home=300、End=560、Enter/Space 复位 348；鼠标拖动到上下界并钳制；双击复位；收起/再展开保留内存宽度、重置演示回到 348；注入脚本监听 `Storage.prototype.setItem`/cookie 写入并全程断言 `localStorage`/`sessionStorage` 键为 0、无任何写入（含瞬时写入） | 新增能力按 §4.4 逐项验证；未修改任何既有安全断言；存储监听使“不写 localStorage/sessionStorage”从静态检查升级为运行时行为验证 |
| 保留项（未删未弱） | 7 阶段 + HUMAN_GATE、三种人工动作与空内容/空理由禁用、真实导出三文件及内容/独立哈希/seq/trace 对齐/`hashes.inputs` 对照仓库文件、回放一致（闸门与完成态）、桌面键盘 Tab/焦点可见与 finding 激活、导出弹窗焦点陷阱与焦点返回、320px、对比度 ≥4.5:1、0 外部请求、0 console/page/log 错误、自定义问题驱动 runtime 且不写死数学任务 | `tests/redteam/g1-runtime.redteam.test.js`、`g1-findings-repro.mjs` 及其他 `tests/redteam/*.test.js` 未修改；契约/安全断言（SessionLog 只追加与 seq、ContextRefs、Workspace 版本、ToolRegistry、预算、blocker 未清不得 finalize、override 必须理由、不可信输入隔离、demo_corpus 不得冒充真实）仍由原测试与本次全量测试独立执行 |

### 10.3 实际验证命令与输出（基线 `238954c` + 本分支更新）

```text
$ node tests/redteam/g1-ui-chrome.redteam.mjs
PASS A.idle-initial
PASS A.idle-empty-welcome-boundary-mechs
PASS contrast:idle-1440
PASS A.empty-input-run-step-enter-does-not-start-with-hint
PASS A.load-demo-fills-and-starts
PASS A.run-7-phases-human-gate-blocked
PASS A.evidence-categories-visible
PASS A.six-agents-and-seven-stages
PASS A.f02-fixed-bar-and-summary-direct-jump
PASS A.workbench-evidence-categories-source
PASS A.trace-seq-contiguous
PASS A.replay-at-gate-consistent
PASS A.f03-desktop-resizer-range-keyboard-pointer-no-storage
PASS A.override-empty-disabled-and-overridden-recorded
PASS A.accept-edit-empty-guard-and-ready-state
PASS contrast:ready-1440
PASS A.export-modal-integrity
PASS contrast:export-modal-1440
PASS A.export-files-content-and-independent-hash
PASS A.esc-export-modal-focus-return
PASS A.replay-done-consistent
PASS B.tab-order-and-focus-visible
PASS B.reset-demo-resets-workbench-width-348
PASS B.keyboard-start-shows-f02-components
PASS B.keyboard-gate-tab-enter-accept
PASS B.keyboard-gate-form-override
PASS B.esc-cancels-gate-form
PASS B.modal-download-reachable-by-tab
PASS B.export-modal-focus-trap
PASS C.1023-breakpoint-mobile-drawer-no-resizer
PASS C.320-idle-no-overflow-controls
PASS contrast:idle-320
PASS C.320-blocked-no-overflow-readable
PASS contrast:blocked-320
PASS C.320-drawer-no-overflow
PASS contrast:drawer-320
PASS C.320-drawer-esc-close
PASS C.320-export-modal-no-overflow
PASS contrast:export-modal-320
PASS contrast:new-modal-1440
PASS D.new-research-fields-retained-after-success
PASS D.new-research-csv-profile-and-no-persistence
PASS D.new-research-csv-change-changes-stats
PASS D.new-research-injection-isolated
PASS D.demo-gate-unaffected-after-injection
PASS E.custom-question-drives-runtime-outputs
PASS E.custom-question-no-hardcoded-math-title
PASS F.zero-console-errors
PASS F.zero-external-requests
PASS F.no-browser-storage-or-cookie-writes
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 50, "passed": 50, "failed": 0, "failedIds": [] } }
退出码 0
```

- 独立对比度扫描（同一脚本，可见文本 + 有效背景合成，阈值 4.5:1）：1440 空态 75 节点/最低 5.26，可定稿 127/5.20，导出弹窗 144/5.20；320 空态 32/5.26，阻断 61/4.93，抽屉 95/4.93，导出弹窗 67/5.20；新建弹窗 1440 84/5.26；全部 0 违规。**自动扫描不等于读屏器/真人无障碍合规。**
- 全程 0 外部请求（仅本地 `file://` 加载）、0 console/page/log 错误；`localStorage`/`sessionStorage` 键 0、未捕获到 `setItem`/cookie 写入。
- 导出实测：`research-dossier.md`、`run-bundle.json`、`trace.jsonl` 三文件真实下载，独立复算 12 个产物 FNV-1a 哈希全部一致、SessionLog/`trace.jsonl` seq 连续且逐行对齐、`hashes.inputs` 与仓库文件 SHA-256 一致；3 条 blocker 全部非 open（`override` + `accept_fix` + `edit`），2 条 major 保持 open 披露；3 条 decision 均 `human:*` 且理由非空。

```text
$ node tests/redteam/g1-findings-repro.mjs
{ "script": "tests/redteam/g1-findings-repro.mjs",
  "total": 15, "passed": 15, "failed": 0, "failedIds": [] }
退出码 0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..160
# tests 160
# pass 160
# fail 0
```

```text
$ node scripts/check.mjs
{ "ok": true, "filesScanned": 99, "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": [] }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 99, "findings": [] }
```

```text
$ node scripts/build.mjs
{ "ok": true, "out": ".../release/study-agent.html", "bytes": 507459,
  "sha256": "d2721053aeca3142ad68ee742bbf45117afba2991052f4d22dd388acb2eb19b9", ... }
$ sha256sum release/study-agent.html
d2721053aeca3142ad68ee742bbf45117afba2991052f4d22dd388acb2eb19b9  release/study-agent.html
构建前后哈希一致，git diff release/study-agent.html 为空（构建产物与源码重建一致）。
```

```text
$ node scripts/release_smoke.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 27, "passed": 27, "failed": 0 },
  "expectedRuntime": { "blockers": 3, "majors": 2, "claims": 12, "evidence": 5, "findings": 5, "eventsAtGate": 41 } }
退出码 0
```

### 10.4 Findings 与结论（T-10E）

- **本次新增 findings：0 blocker / 0 major / 0 minor**（针对 T-10B F-01–F-04 新规格与 `design/c2-spec.md` v1.1 的独立复核；旧规格脚本失败已按预期解释并保留）。
- **旧断言处理口径**：所有被替换的旧 UI 断言均因规格文案/入口/组件变更而更新（见 §10.2），均以“新断言覆盖旧行为 + 新增 F-01–F-04 覆盖”处理；未删除/弱化契约、安全、导出、回放、320px、键盘、对比度与 0 请求/0 错误断言。
- **红队侧结论**：T-10E 复验通过，无新增阻塞项，可进入 G1 签核流程。
- **边界不变（不得写成已通过）**：**G1 Gate 尚未签核**；用户反馈仍为 1 位用户自由反馈（非结构化），**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；未做读屏器人工走查/完整焦点陷阱/真人无障碍验收；自动对比度扫描通过不等于无障碍合规，测试全绿不等于用户可用或可拿第一。

## 11. T-12D 复验记录（T-12C G1 打磨 · 按 T-12B 规格 v1.2 独立复验）

> 日期：2026-12-17  
> 角色：红队与质量（独立于工程；只读规格/代码/产物；本轮只改 `tests/redteam/g1-ui-chrome.redteam.mjs` 与 `docs/qa/g1-runtime-report.md`，未改产品代码、`tests/unit/`、`design/`）  
> 复验基线：`feat/t-12c-g1-polish` @ `cd0a60ff84264aeb4ec70feeb91f86ff833728f8`（共享 bundle `t-12c-g1-polish.bundle`）  
> 分支：`redteam/t-12d-g1-polish`（从 `cd0a60f` 切出）  
> 规格事实源：`design/t-12b-g1-polish-spec` @ `076fafc2f3ca77d15b81339efd73017191e589e9`（`design/c2-spec.md` v1.2、`design/tokens.json` 1.2.0、`design/t-12b-polish-notes.md`）  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP，`file://` 打开 `release/study-agent.html`）  
> 口径：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；结构化 5 秒/60 秒/T0-T1 仍为 **0/0**；自动对比度/Chrome 检查通过不等于无障碍合规或用户可用。

### 11.1 先运行旧规格脚本并记录预期失败（未跳过）

更新断言前，先在基线 `cd0a60f` 上原样运行旧版 `tests/redteam/g1-ui-chrome.redteam.mjs`：

```text
$ node tests/redteam/g1-ui-chrome.redteam.mjs
# summary: total 50, passed 45, failed 5
failedIds:
- A.idle-empty-welcome-boundary-mechs
- A.run-7-phases-human-gate-blocked
- A.f02-fixed-bar-and-summary-direct-jump
- C.320-blocked-no-overflow-readable
- D.new-research-csv-profile-and-no-persistence
```

5 项失败均为**旧规格断言**（预期，不跳过；原始报告保存在本地 `private/g1-redteam/chrome-report.json`，按 `.gitignore` 不入库），实际值已符合 T-12B v1.2 新文案/布局：

| 旧失败 check | 旧断言期望（T-10B/旧 UI） | 基线 `cd0a60f` 实际（T-12C 按 v1.2 实现） |
|---|---|---|
| `A.idle-empty-welcome-boundary-mechs` | 标题 `开始一项科研任务`；旧 3 条机制文案；边界句 `11.5px` | 标题 `从一个科研问题开始`；新 3 条机制（`7 阶段接力…`/`证据链可追溯…`/`审稿拦截 → 人工拍板…`）；边界句 `11px #5d6675` 可见 |
| `A.run-7-phases-human-gate-blocked` | `gateRail` 可见文本含 `HUMAN_GATE` + `等待人工处理 N 个阻断项`；摘要含 `.bs-note=处理前不能定稿`、条目 `cat=阻断 · …` 含 claim id、解释卡在摘要内且可见 | `gateRail` 可见白话 `人工闸门（审稿 → 定稿之间）：3 个阻断项待你拍板`（技术枚举在 `title`/`aria-description`）；摘要头去重复句；条目白话类别 + 单行 claim + `去处理 →`（ID 仅在 aria-label/技术详情）；解释卡为闸门卡内 `<details>` 默认折叠 |
| `A.f02-fixed-bar-and-summary-direct-jump` | 跳转后 `gateCard.top >= summary.bottom`（旧布局） | 跳转目标是闸门卡内对应 finding 头（偏移 = 实际 sticky 摘要高 + 8px；移动端 static 0 + 8px），首条 diff 因偏移目标改变 |
| `C.320-blocked-no-overflow-readable` | 320 摘要 `position:sticky; top:0; overflow-y:auto; max-height≠none`、claim 截断 2 行、摘要内 `introCount=1` | 320 摘要 `position:static`、默认折叠 36px、展开 `max-height:min(30vh,176px)` 内部滚动、claim 单行 `line-clamp:1`；解释卡在闸门卡内 `<details>` 默认折叠 |
| `D.new-research-csv-profile-and-no-persistence` | 主可见文本必须含 `user_provided` | 主可见文本为白话语 `用户材料`；`user_provided` 移入默认折叠「技术详情」，仍可追溯（本轮更新为同时断言主文案 `用户材料` + 技术详情含 `user_provided` + 主文案不含 `user_provided`） |

### 11.2 旧 UI 断言更新口径（按 v1.2 更新，不是弱化）

- 修改文件仅 `tests/redteam/g1-ui-chrome.redteam.mjs`（更新旧规格 UI 断言、新增 W-G1-01..07 及对抗路径断言）；`tests/redteam/` 其他契约/安全测试与 `tests/unit/` 未改，`tests/redteam/g1-findings-repro.mjs` 未改。
- 所有旧 UI 断言的更新均对应 v1.2 规格的**文案/布局/折叠变化**，并用**更强的新断言**覆盖旧行为；未删除或弱化任何契约/安全断言（7 阶段 + HUMAN_GATE、三种人工动作、override 必填理由、open blocker 禁导出、导出三文件内容/独立哈希/seq/trace、回放、拖宽 300–560/键盘/无存储、320 无横向溢出、对比度 ≥4.5:1、0 外部请求、0 console/page/log 错误、不可信输入隔离、demo_corpus 不得冒充真实等全部保留）。
- 新增覆盖对照（W-G1-01..07）：
  - W-G1-01：320 摘要 `static` / 默认折叠 36px / 真实 `<button aria-expanded/aria-controls>` / 展开限高 176px 内部滚动 / 每条单行；点固定条「去处理」与摘要条目均先折叠、偏移 8px、目标 finding 标题完整、3 个动作按钮均在 `#stream` 可视区且动作前置。
  - W-G1-02：固定条仅 `2` 个子元素（单句+按钮）；主可见文案「处理前不能定稿」仅固定条出现 1 次；摘要头无重复句/无 `.bs-note`；gate-rail 白话语 + 技术枚举移 title/aria-description；闸门卡阻断期无导语；解释卡在闸门卡内 `details` 默认 `open=false` 且每轮 1 份；1440 摘要限高 ≤148px、1366 紧凑 ≤112px 且 `overflow-y:auto`；1366 首条 finding 标题与 3 动作首屏可见/跳转偏移 = 实际摘要高 + 8px。
  - W-G1-03：主可见文案禁用词扫描（排除灰 chip/技术详情/关闭 details/aria/sr-only/工作台/文件名/Toast）；`P0-5` 全页面（含技术详情）0 出现；`fnd-*`/`clm-*` 仍在 aria-label/灰 chip/技术详情/工作台/导出可追溯；三种动作结果白话语 + 枚举技术详情；Toast 文案白话语；并新增「全部接受修改」与 `art-/ev-/mission-` 主文案映射对抗用例。
  - W-G1-04：1440/1366/320 三视口首屏顺序 `标题→价值句→主入口→3 条机制→边界次注`、标题/价值句/主入口/边界句样式与逐字文案、边界句可见未折叠、主入口 `elevated-secondary` 样式与首屏可见、无「读文献/写论文平台」。
  - W-G1-05：1440/1366/320 Toast 顶部居中（56/48/84px）、`role=status aria-live=polite pointer-events:none`、与 `.composer-inner` 交集 0；320 导出弹窗打开时与弹窗底部按钮交集 0；2.6s 自动消失实测。
  - W-G1-06：导出弹窗默认摘要+3 项文件清单+4 按钮；预览默认折叠（`aria-expanded=false`、`aria-controls=exportPreviewBox`）；展开限高 200px / 移动 `min(180px,28vh)=179.2px` 内部滚动且可聚焦；技术枚举在默认折叠技术详情；320 描述换行不裁切、4 按钮纵向整行无需滚动可见、无横向溢出。
  - W-G1-07：侧栏入口两行 `新建研究 / 本地数据画像（最小能力）` + aria-label + min-height 40；弹窗标题/2 句副标题；`P0-5` 全弹窗不出现；主文案 `用户材料`、`user_provided` 进技术详情；CSV 画像/改 CSV/无存储/注入隔离/字段保留/焦点返回/320 无溢出保持。
- 新增独立脚本运行结果：78 项检查，75 通过、3 失败（见 §11.4/§11.5）；失败检查即本轮真实 finding，未为求全绿降级或删断言。

### 11.3 实际验收命令与输出

```text
$ node tests/redteam/g1-findings-repro.mjs
{ "script": "tests/redteam/g1-findings-repro.mjs", "total": 15, "passed": 15, "failed": 0, "failedIds": [] }
退出码 0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 161
# pass 161
# fail 0
退出码 0

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 103, "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": [] }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 103, "findings": [] }

$ node scripts/build.mjs
{ "ok": true, "out": ".../release/study-agent.html", "bytes": 515221,
  "sha256": "fb3b3897630c719595f3908c7707a152e07f2e2ad67794a000836b049c85b0d7" }
git show HEAD:release/study-agent.html | sha256sum
fb3b3897630c719595f3908c7707a152e07f2e2ad67794a000836b049c85b0d7  -
sha256sum release/study-agent.html
fb3b3897630c719595f3908c7707a152e07f2e2ad67794a000836b049c85b0d7  release/study-agent.html
# 构建前后哈希一致，git status --short release/ src/ tests/unit/ design/ 为空

$ node scripts/release_smoke.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38", "viewports": ["1440x900","1366x768","320x640"],
  "summary": { "total": 28, "passed": 28, "failed": 0 },
  "expectedRuntime": { "blockers": 3, "majors": 2, "claims": 12, "evidence": 5, "findings": 5, "eventsAtGate": 41 } }
退出码 0

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": false, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 78, "passed": 75, "failed": 3,
    "failedIds": [
      "C.wg104-320-welcome-first-screen-order-and-entry-visible",
      "G.wg103-artifact-ids-downgraded-in-main-copy",
      "G.wg103-accept-all-main-copy-no-claim-ids"
    ] } }
退出码 1
```

- 独立对比度扫描（本脚本，可见文本 + 有效背景合成，阈值 4.5:1）：1440 空态 77 节点/最低 5.26；可定稿 134/5.20；导出弹窗 153/5.20；320 空态 33/5.26，阻断 46/4.93，抽屉 96/4.93，导出弹窗 71/5.20；新建弹窗 1440 86/5.26；全部 0 违规。**自动扫描不等于读屏器/真人无障碍合规。**
- 全程 0 外部请求（仅本地 `file://` 加载）、0 console/page/log 错误；`localStorage`/`sessionStorage` 键 0、未捕获 `setItem`/cookie 写入。
- 导出实测：三文件真实下载，独立复算 12 个产物 FNV-1a 哈希一致、SessionLog/`trace.jsonl` seq 连续对齐、`hashes.inputs` 与仓库文件 SHA-256 一致；3 条 blocker 非 open（override + accept_fix + edit），2 条 major 保持 open；Markdown/bundle 保留 `fnd-003`/`clm-011`/`overreach` 可追溯。

### 11.4 新规格 Chrome 验收分项（78 项）

| 组 | 检查数 | 结果 | 说明 |
|---|---|---|---|
| A 1440 主流程 + W-G1-02/03/04/05/06 | 含空态/空输入/运行到闸门/跳转/工作台/拖宽/三种动作/就绪/导出/回放 | 通过 | 7 阶段 + HUMAN_GATE、三种动作、override 理由、导出三文件/回放/拖宽/对比度/0 错误 0 请求、术语扫描（默认路径）全部通过 |
| B 键盘/焦点/弹窗陷阱/重置 | 8 | 通过 | Tab 顺序、focus-visible、键盘启动与接受、override 表单、Esc 取消/焦点返回、导出弹窗 focus trap |
| B2 1366×768 紧凑 | 5 | 通过 | 紧凑欢迎块 17px/主入口首屏可见；摘要 112px 内部滚动；首条 finding 标题与 3 动作无需滚动可见；跳转偏移 = sticky 高+8；Toast 48px 不遮 Composer |
| C 1023/320px + W-G1-01/05/06/07 | 17 | **1 失败** | 320 摘要 static 折叠 36px/展开 176px/跳转自动折叠偏移 8/标题完整+3 动作可视、抽屉、Toast 84px 避让、导出弹窗 4 按钮纵向可见、预览限高可聚焦、新建研究 320 均通过；**`C.wg104-320-welcome-first-screen-order-and-entry-visible` 失败（RT-T12D-01）** |
| D 新建研究（1440） | 8 | 通过 | 两行入口、标题/2 句副标题、无 P0-5、主文案 `用户材料` + 技术详情 `user_provided`、CSV 画像变化、无存储、注入隔离、字段保留、焦点返回 |
| E 反写死 | 2 | 通过 | 自定义问题驱动 runtime 输出；无写死数学标题（与原断言一致） |
| G W-G1-03 对抗路径 | 2 | **2 失败** | **`G.wg103-accept-all-main-copy-no-claim-ids`（RT-T12D-02）**；**`G.wg103-artifact-ids-downgraded-in-main-copy`（RT-T12D-03）** |
| F 0 错误 / 0 外部请求 / 0 存储写入 | 3 | 通过 | console/page/log 错误 0、非本地请求 0、存储写入 0 |

### 11.5 Findings（按 `docs/qa/g1-redteam-plan.md` §1 格式；本轮不修改产品代码）

#### RT-T12D-01 · **major** · 320×640 空态首屏被自动滚到底：标题/价值句不可见，未满足 W-G1-04 首屏价值先行与主入口首屏可见

- **对应规格**：`design/c2-spec.md` v1.2 §3.3（欢迎块顺序）、§7.5 三视口验收口径 320 行；`tokens.json` `layout.welcome.mobile` / `t12b.redTeamAcceptance` 第 1 条。
- **位置**：`src/ui/app.js:980`（`renderStream()` 在非 `scrollToGate`、非 `keepScroll` 分支无条件 `el.scrollTop = el.scrollHeight`；首次 `init()` 与 `resetDemo()` 都走此分支）；`src/ui/app.js:956-983`。
- **复现输入**：`node tests/redteam/g1-ui-chrome.redteam.mjs` 中 `C.wg104-320-welcome-first-screen-order-and-entry-visible`；或真实 Chrome 1440 启动后设视口 `320×640` 打开 `release/study-agent.html`（空态，不点击/不滚动）。
- **期望**：320×640 首屏 `#stream` 顶部（`scrollTop=0`）应依次可见标题“从一个科研问题开始”→ 价值句 → 主入口「载入内置示例任务」（整行 `min-height:40px`）→ 3 条机制 → 边界次注；主入口首屏可见可点（§7.5、redTeamAcceptance #1）。
- **实际**：初始空态 `#stream.scrollTop = 126`（无隐藏滚动条时；带滚动条时 `159`），欢迎块被滚到底部上方：`title` 矩形 `top=71.89 / bottom=93.48`，`lead` `top=101.48 / bottom=159.61`，均位于 `#stream` 可视区 `top=159.89 / bottom=526.61` 之上（**标题与价值句首屏完全不可见**）；顺序虽在 DOM 正确但首屏第一眼看到的是机制/边界句，不符合“价值/结果先行”与 320 主入口首屏验收。重置演示后同样复现。
- **建议补的失败测试**：保留 `C.wg104-320-welcome-first-screen-order-and-entry-visible`（断言 `#stream.scrollTop===0` 且 title/lead/btn 均在 stream 可视区）；建议工程修复 `renderStream()` 在 `uiPhase==='idle' || 'failed'` 或仅欢迎块渲染时保持 `scrollTop=0`，并在 `tests/unit/c2-t10c-ui.test.js`/`release_smoke.mjs` 增补 320 首屏可视区断言（不能只比较 `innerHeight`，需比较 `#stream` 可视矩形）。
- **状态**：verified / closed（r1 `cd0a60f` 发现；工程 `c30e85e` 修复后 r2 独立复验转绿，见 §12）

#### RT-T12D-02 · **major** · 全部「接受修改」后主可见文案出现 `clm-012`（违反 W-G1-03 主可见文案禁用清单）

- **对应规格**：`design/c2-spec.md` v1.2 §6.2 术语降噪/主可见文案禁用清单；§12.5 验收点 5；`tokens.json` `terminology.forbiddenInMainCopy`。
- **位置**：`src/harness/agents.js:674`（运行时生成 `待验证假设（原主张 ${claim.id}）…`，T-12C 未改 `src/harness/`）；`src/ui/app.js:782`（草稿主张直接渲染 `c.text`）、`src/ui/app.js:380`（finding 结果渲染改写后 claim 文本）、`src/ui/app.js:842`（finding 展开体「涉及主张」渲染 claim 文本）；`src/ui/app.js:314-320` 的 `plainTechText` 只降级了 `REVIEW/RunBundle/SessionLog`，未处理 `clm-*`。
- **复现输入**：`node tests/redteam/g1-ui-chrome.redteam.mjs` 的 `G.wg103-accept-all-main-copy-no-claim-ids`：1440×900 → 点「载入内置示例任务」→ 等「等你拍板」→ 对 3 条 blocker 全部点「接受修改」（`accept_fix`）；或手工在真实 Chrome 中执行同一操作后查看草稿卡/闸门卡。
- **期望**：主可见文案（除文件名、灰 chip、技术详情、aria-label、工作台、导出外）不含 `clm-`（§6.2 禁用清单、§12.5 #5）；ID 仍可在技术详情/工作台/导出中追溯。
- **实际**：`accept_fix` 处理 `no_evidence` 类 finding（`fnd-005`/`clm-012`）后，可扫描主可见文案命中 `clm-`，实际文本包括草稿主张行、finding 展开体与结果条：`待验证假设（原主张 clm-012）：…`、`已采用审稿建议改写为：待验证假设（原主张 clm-012）：…`。工程 `release_smoke.mjs` 的默认路径为 override/accept/edit（`no_evidence` 被 edit 人工文本覆盖），未覆盖「对 no_evidence 也 accept_fix」这一合法主路径，因此 28/28 通过但漏检。
- **建议补的失败测试**：保留 `G.wg103-accept-all-main-copy-no-claim-ids`；建议工程在 UI 显示层对运行时文本做降噪（如 `plainTechText` 将 `原主张 clm-\d+` 转为白话语，同时保持导出数据/哈希不变；或调整运行时生成文案不含内部 claim id 并同步导出/契约测试），并补单测覆盖 `no_evidence` 的 `accept_fix` 路径。
- **状态**：verified / closed（r1 `cd0a60f` 发现；工程 `c30e85e` 修复后 r2 独立复验转绿，见 §12）

#### RT-T12D-03 · **minor** · 主可见文案仍直接出现 `art-*` / `ev-*` / `mission-*` 原始 ID（§6.2 映射未完全落地）

- **对应规格**：`design/c2-spec.md` v1.2 §6.2 映射表 `art-* / ev-* / schemaVersion / engineVersion → 草稿第 2 版 / 证据卡 / 本地运行时，技术值落点：技术详情/工作台`；§6 对话消息卡（计划卡产物 ID 降级为灰 chip/技术详情、`ev-*` 为灰 chip）。注：`tokens.json` 的 `forbiddenInMainCopy` 未列入 `art-/ev-`，故不计入 W-G1-03 硬禁用清单，按 minor 记录。
- **位置**：`src/ui/app.js:587`（侧栏 Agent 动作 `已完成 art-evidence-set-v1` 等）、`src/ui/app.js:435`（顶栏 `任务 mission-demo-math-factors`）、`src/ui/app.js:706-707`（计划卡 `ref-chip`/note 原始 `art-mission-brief-v1`）、`src/ui/app.js:764,766,767`（分析卡 lead/mini-note/ref-chip 原始 `art-analysis-v1`/`art-dataset-profile-v1`）、`src/ui/app.js:919`（终稿卡 `art-draft-v2` 等）、`src/ui/app.js:729`（证据迷你卡 `.ev-id` 原始 `ev-004` 等）。
- **复现输入**：`node tests/redteam/g1-ui-chrome.redteam.mjs` 的 `G.wg103-artifact-ids-downgraded-in-main-copy`（1440 阻断态扫描主可见文案 `art-/mission-/ev-`）。
- **期望**：按 §6.2，`art-*`/`ev-*` 在主文案以白话语/灰 chip 呈现，原始 ID 收进技术详情或工作台可追溯。
- **实际**：命中 `art-`、`mission-`、`ev-`：侧栏 Agent 行 `已完成 art-evidence-set-v1 / art-protocol-v1 / art-analysis-v1 / art-draft-v1`，顶栏 `任务 mission-demo-math-factors`，计划卡注脚 `任务问题与范围来自运行产物 art-mission-brief-v1`，分析卡 `确定性统计结果来自 runtime 产物 art-analysis-v1`，证据卡 `.ev-id` 直接显示 `ev-004/ev-005/...`。不影响导出/工作台可追溯；属降噪映射残留文档/文案问题。
- **建议补的失败测试**：保留 `G.wg103-artifact-ids-downgraded-in-main-copy`；建议工程把主文案的 `art-*`/`mission-*` 改白话语并将 `ev-*` 改灰 chip，同时保留技术详情/工作台/导出中的原始 ID。
- **状态**：verified / closed（minor；r1 `cd0a60f` 发现；工程 `c30e85e` 修复后 r2 独立复验转绿，见 §12）

### 11.6 结论与边界（T-12D）

- **新增 findings**：**0 blocker / 2 major（RT-T12D-01/02）/ 1 minor（RT-T12D-03）**。
- **红队结论**：T-12C 打磨分支在 W-G1-01/02/05/06/07 与大部分 W-G1-03/04 断言上通过（75/78 项）；但 **W-G1-04 的 320×640 空屏首屏**与 **W-G1-03 的 no_evidence 接受修改主路径**存在可复现规格偏差，且 `art-/ev-/mission-` 映射未完全落地。**按红队口径，`g1-ui-chrome.redteam.mjs` 未全绿，T-12C 尚不满足 T-12B v1.2 全部红队验收点，需工程修复 RT-T12D-01/02（及建议处理 03）后由红队复验；不得以“工程 smoke 28/28 / Node 全绿”宣称用户可用或无障碍合规。**
- **保留项确认**：`node tests/redteam/g1-findings-repro.mjs` 15/15；全量 Node 测试 161/161；`check.mjs` / `privacy_scan.mjs` 通过；`build.mjs` 与已提交 `release/study-agent.html` 字节/SHA-256 一致（`fb3b3897…`，515,221 bytes）；`release_smoke.mjs` 28/28；对比度全状态 0 违规（最低 4.93）；0 外部请求、0 console/page/log 错误、0 存储写入；导出三文件内容/哈希/seq 与回放一致。
- **口径不变（不得写成已通过）**：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；未做读屏器人工走查/完整移动抽屉焦点陷阱/真人无障碍验收；自动对比度与键盘脚本不等于无障碍合规，测试全绿（更非当前 75/78）不等于用户可用或能拿第一。

## 12. T-12D 复验 R2（工程修正 RT-T12D-01/02/03 · `c30e85e`）

> 日期：2026-12-17  
> 角色：红队与质量（独立于工程；只读规格/代码/产物；本轮只改 `docs/qa/g1-runtime-report.md`，未改产品代码、`tests/unit/`、`design/`、`tests/redteam/` 既有断言）  
> 复验基线：`feat/t-12c-g1-polish` @ `c30e85e8cce4651f78cef645048debc21054319c`（父 `cd0a60f`；共享 bundle `t-12c-g1-polish.bundle` 已更新）  
> 分支：`redteam/t-12d-g1-polish-r2`（从 `c30e85e` 切出，cherry-pick 保留 r1 红队提交 `tests/redteam/` 与 `docs/qa/` 更新；未改产品代码/`tests/unit/`/`design`）  
> 规格事实源：`design/t-12b-g1-polish-spec` @ `076fafc`（c2-spec v1.2、tokens 1.2.0、t-12b-polish-notes）  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP，`file://` 打开重建的 `release/study-agent.html`）  
> 口径：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动对比度/Chrome 脚本通过不等于无障碍合规或用户可用。

### 12.1 工程修正范围（只读核对）

`git diff cd0a60f c30e85e` 仅涉及 `src/ui/app.js`、`tests/unit/c2-t10c-ui.test.js`、`scripts/release_smoke.mjs`、`release/study-agent.html`（**未改 `src/harness/` 契约/gate 逻辑、未改 `tests/redteam/`、未改 `design/`**）：

- **RT-T12D-01**：`renderStream()` 增加 `uiPhase === 'idle' || 'failed'` 分支 `el.scrollTop = 0`（空态/失败态保持顶部对齐）。
- **RT-T12D-02**：`plainTechText()` 增加 `（原主张 clm-XXX）→（基于原主张修订）` 与 `clm-XXX → 原主张` 显示层降噪；`draftCardHTML()`、`findingResultHTML()`、`findingBlockHTML()` 的「涉及主张」等主可见文案调用 `plainTechText`；导出数据/哈希不变（技术详情、aria-label、工作台、导出仍保留 `clm-*`）。
- **RT-T12D-03**：侧栏 Agent 动作改为「已完成」；顶栏 mission id 移至 `title`、主文案只留任务类型；计划卡/分析卡/终稿卡/证据卡主文案改为白话语，`brief/analysis/dataset_profile/evidence_set` 与 `ev-*`/`clm-*` 收进默认折叠「技术详情」；`ev-*` 不再在主卡片直接显示。

### 12.2 RT-T12D-01/02/03 逐项关闭确认

| Finding | r1 检查 | r2 实测（Chrome 157 / 独立脚本原 78 项） | 结论 |
|---|---|---|---|
| **RT-T12D-01**（major）320 空态首屏滚动 | `C.wg104-320-welcome-first-screen-order-and-entry-visible` | **PASS**：`#stream.scrollTop=0`（`scrollHeight 493 / clientHeight 367`）；title `197.9–219.5`、lead `227.5–285.6`、btn `299.6–339.6` 均位于 `#stream` 可视区 `159.9–526.6` 内；顺序 `welcomeTitle → welcomeLead → welcome-entry → welcome-mechs → welcomeBoundary`；主入口整行 min-height 40px 首屏可见 | **closed / verified** |
| **RT-T12D-02**（major）全部接受修改后主文案 `clm-012` | `G.wg103-accept-all-main-copy-no-claim-ids`；另 `A.wg103-main-copy-forbidden-and-traceable`、`A.wg103-accept-copy-white-and-tech-traceable`、`A.export-files-content-and-independent-hash` | **PASS**：1440 对 3 条 blocker 全部 `accept_fix` 后主可见文案禁用词命中 `[]`、`clmSnippets []`；技术详情/aria-label/工作台/导出仍含 `fnd-003`/`clm-011`/`overreach`，导出三文件 12 产物独立哈希/seq/trace/md 内容断言通过（`exportIdsOk=true`） | **closed / verified** |
| **RT-T12D-03**（minor）主文案 `art-/ev-/mission-` 原始 ID | `G.wg103-artifact-ids-downgraded-in-main-copy` | **PASS**：主可见文案 `art-/mission-/ev-` 命中 `[]`；ID 保留在默认折叠技术详情与工作台/导出（`A.wg103-workbench-keeps-tech-ids-traceable` 等通过） | **closed / verified** |

### 12.3 实际验收命令与输出（r2 @ `c30e85e`）

```text
$ node tests/redteam/g1-findings-repro.mjs
{ "script": "tests/redteam/g1-findings-repro.mjs", "total": 15, "passed": 15, "failed": 0, "failedIds": [] }
退出码 0

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 78, "passed": 78, "failed": 0, "failedIds": [] } }
退出码 0
（原 78 项断言原样保留；A/B/B2/C/D/E/G/F 全部通过，含 W-G1-01..07 与 7 阶段+HUMAN_GATE、三种人工动作、override 理由、open blocker 禁导出、导出三文件/独立哈希/seq、回放、拖宽、320px、键盘、对比度、0 外部请求、0 console/page/log 错误、0 存储写入、注入隔离、demo_corpus 标注）

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 162
# pass 162
# fail 0
（162 = r1 基线 161 + 工程在 tests/unit/c2-t10c-ui.test.js 新增的 1 条回归；红队未修改 tests/unit/）

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 103, "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": [] }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 103, "findings": [] }

$ node scripts/build.mjs
{ "ok": true, "out": ".../release/study-agent.html", "bytes": 515023,
  "sha256": "9f8445a8ad940042ba0289a06386ca454dcfa5eb9f657b8bdacccc31dbf25c7d" }
git show HEAD:release/study-agent.html | sha256sum
9f8445a8ad940042ba0289a06386ca454dcfa5eb9f657b8bdacccc31dbf25c7d  -
sha256sum release/study-agent.html
9f8445a8ad940042ba0289a06386ca454dcfa5eb9f657b8bdacccc31dbf25c7d  release/study-agent.html
# 与任务给定哈希一致；构建前后字节/SHA-256 一致；release/ src/ tests/unit/ design/ 无额外改动

$ node scripts/release_smoke.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "viewports": ["1440x900","1366x768","320x640"],
  "summary": { "total": 29, "passed": 29, "failed": 0 },
  "expectedRuntime": { "blockers": 3, "majors": 2, "claims": 12, "evidence": 5, "findings": 5, "eventsAtGate": 41 } }
退出码 0（29 = 工程新增 1 条 T-12D 回归检查；红队未修改 scripts/）
```

- 独立对比度扫描（r2）：1440 空态 77 节点/最低 5.26，可定稿 131/5.20，导出弹窗 150/5.20；320 空态 33/5.26，阻断 46/4.93，抽屉 96/4.93，导出弹窗 70/5.20；新建弹窗 1440 86/5.26；全部 0 违规。**自动扫描不等于读屏器/真人无障碍合规。**
- 全程 0 外部请求、0 console/page/log 错误、0 `localStorage/sessionStorage`/cookie 写入；导出三文件真实下载并独立复算哈希/seq/trace/输入哈希通过；回放一致。

### 12.4 复验结论与边界（T-12D R2）

- **Findings 状态**：RT-T12D-01、RT-T12D-02、RT-T12D-03 **均已关闭（verified）**；本轮新增 findings **0 blocker / 0 major / 0 minor**。红队侧对 `feat/t-12c-g1-polish` @ `c30e85e` 的 T-12B v1.2 独立复验（W-G1-01..07）**全部通过**（78/78），未删弱任何契约/安全断言；`tests/redteam/g1-ui-chrome.redteam.mjs` 全绿、`g1-findings-repro.mjs` 15/15、全量 Node 162/162、`check.mjs`/`privacy_scan.mjs` 通过、`release_smoke.mjs` 29/29、release 重建哈希与提交一致（`9f8445a8ad940042ba0289a06386ca454dcfa5eb9f657b8bdacccc31dbf25c7d`，515,023 bytes）。
- **红队侧结论**：T-12C G1 打磨分支（`c30e85e`）满足 T-12B v1.2 红队验收点，无红队阻塞项，可进入后续签核流程；**红队不签核 G1 Gate**。
- **口径不变（不得写成已通过）**：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；未做读屏器人工走查/完整移动抽屉焦点陷阱/真人无障碍验收；自动对比度与键盘脚本通过不等于无障碍合规，测试全绿不等于用户可用或能拿第一。

## 13. T-13D 复验记录（T-13B UI 精修 + M-01 修正 · 按 T-13A v1.3 独立复验）

> 日期：2026-12-17  
> 角色：红队与质量（独立于工程；只读规格/代码/产物；本轮只改 `tests/redteam/g1-ui-chrome.redteam.mjs` 与 `docs/qa/g1-runtime-report.md`，未改产品代码、`tests/unit/`、`design/`）  
> 复验基线：`feat/t-13b-ui-polish` @ `7f238db4452089c775fee067ac84de61a8017bb2`（含 T-13B 精修 `f3dd441` + T-13C M-01 修正 `7f238db`）  
> 分支：`redteam/t-13d-ui-polish`（从 `7f238db` 切出；保留 T-12D 红队 `tests/redteam/` 与 `docs/qa/` 更新，未改产品代码/`tests/unit/`/`design`）  
> 规格事实源：`design/t-13-ui-polish-spec` @ `3943f8c`（`design/c2-spec.md` v1.3 §14、`design/tokens.json` 1.3.0、`design/t-13-polish-notes.md`）、`design/t-13c-review` @ `1404d2c`（M-01）  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP，`file://` 打开 `release/study-agent.html`）  
> 口径：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动对比度/Chrome 脚本通过不等于无障碍合规或用户可用。

### 13.1 基线先跑旧断言并记录预期失败（未跳过）

更新前先在 `7f238db` 上原样运行上一版（T-12D r2）`tests/redteam/g1-ui-chrome.redteam.mjs`（78 项）：**70 通过 / 8 失败**，全部为 T-13 规格**有意变更的旧视觉断言**（预期，未跳过，原始失败明细保存在本地 `private/g1-redteam/chrome-report.json`，不入库）：

| 旧失败 check | 旧断言（T-12 视觉） | `7f238db` 实际（T-13 v1.3） |
|---|---|---|
| `A.wg104-idle-welcome-order-value-boundary` | 欢迎块顺序 `title→lead→entry→mechs→boundary`；边界句 `11px` | 顺序新增锚点 `welcome-anchor→title→lead→entry→mechs→boundary`；边界句 `12px`（tokens v1.3） |
| `A.run-7-phases-human-gate-blocked` | 固定条/摘要按钮文案含 `→` 文本（`去处理（N）→`/`去处理 →`） | 动作箭头改为内联 SVG（`aria-hidden`），按钮文本为 `去处理（N）`/`去处理`；固定条白底左 3px 红条，其余语义断言全部保持 |
| `A.override-empty-disabled-and-overridden-recorded` | `fixedBarBtn === 去处理（2）→` | `fixedBarBtn === 去处理（2）`（箭头 SVG 替代字形；override 记录/理由/技术详情断言不变） |
| `B.wg104-1366-compact-welcome-first-screen` | 紧凑欢迎块 `padding 20px`、标题 `17px`、机制 `7px 9px` | T-13 紧凑 `padding 16px 24px`、标题 `18px`、机制 `4px 0`（tokens `layout.welcome.compactHeight`） |
| `C.wg104-320-welcome-first-screen-order-and-entry-visible` | 移动欢迎块 `16px 13px`、价值句 `12.5px`、边界 `10.5px`、无锚点 | T-13 移动 `16px 12px`、价值句 `13px`、边界 `12px`、顺序含锚点（`layout.welcome.mobile`） |
| `C.320-blocked-no-overflow-readable` | 固定条按钮含 `→` 文本 | 同上改为 SVG 箭头；320 摘要 `static/36px/展开 176px`、跳转折叠偏移、动作前置等断言全部保留 |
| `C.wg107-320-new-research-entry-two-lines` / `D.wg107-new-research-entry-two-lines` | 新建研究入口主/副字号 `12px / 9.5px` | T-13 字号收敛：主 `13px`、副 `12px`（tokens `layout.sidebar.newButton`） |

> 更新口径：仅更新上述因 v1.3 字阶/间距/去嵌套/图标替换而变化的 UI 期望值，并用更强的新断言覆盖（如按钮断言改为「文本 + 对应 SVG path + 红预算样式」）；**未删除或弱化任何契约/安全断言**（7 阶段+HUMAN_GATE、三种人工动作、override 必填理由、open blocker 禁导出、导出三文件内容/独立哈希/seq、回放、拖宽 300–560/键盘/无存储、320 无横向溢出、对比度 ≥4.5:1、0 外部请求、0 console/page/log 错误、注入隔离、demo_corpus 不得冒充真实等全部保留）。`g1-findings-repro.mjs`、`tests/redteam/*.test.js`、`tests/unit/` 未改。

### 13.2 T-13 独立断言覆盖与实测（全部 PASS）

| 要求（T-13A §14 / 任务卡） | 独立断言与实测 | 结果 |
|---|---|---|
| **字阶 11/12/13/14/16/18/27；信息文本 ≥12；技术 chip ≥11；品牌角标例外** | `T13.typography:*` 在 1440/1366/320 的 idle/blocked/ready/导出/新建/工作台等 15 个状态扫描全部可见文本节点：越界 `offenders=[]`；观测字号集合 `[7.5, 11, 12, 13, 14, 16, 18]`（7.5 仅 `.brand-badge`，11 仅 `.tech-chip`，27 为 display 品牌 token 未进正文）；无 9.5/10/10.5/11.5/12.5/13.5/14.5/15.5/17 残留；`.tech-chip` 全部 ≥11 | **PASS** |
| **间距 4/8/12/16/24/32；gate-rail 6/5 例外** | `T13.spacing:*` 解析 CSSOM 规则 + 内联 `style`（每状态扫描 972–975 条声明）在 14 个状态均 `offenders=[]`；关键容器计算值符合 tokens：欢迎块 `24px`/紧凑 `16px 24px`/移动 `16px 12px`、机制 `4px 0`、摘要列表 `4px 12px` gap 4、条目 `4px 8px`、解释 summary `4px 0`/正文 `8px 12px`、卡片 `12px 16px`、流 `16px 24px`/紧凑 `12px 24px 16px`/移动 `12px 12px 16px`、弹窗 `16px`/移动 `12px`；`#gateRail` margin-top = 6/5/6px 唯一例外 | **PASS** |
| **欢迎机制行/阻断摘要/解释 summary 无嵌套边框；卡片 ≤2 层** | 机制行 `border 0px ×4 / background transparent / radius 0px / padding 4px 0px`；摘要条目 `border 0px ×4 / background transparent`；摘要头 `bg rgb(255,255,255) / border-bottom 0px`；解释 `<details>` 与 summary 透明无边框无圆角、正文 `rgb(249,250,251)` 无边框；`T13.nesting:*` 全状态卡层最大 `2`、越界 0 | **PASS** |
| **阻断红预算：每张 open blocker 恰好 1 枚红底「阻断」标签、状态标签中性；固定条白底左 3px 红条；主舞台红像素合理** | 主闸门卡 3 条、review 行 3 条、工作台「审稿闸门」卡片 3 条（1440 与 320，M-01 回归）均恰好 1 枚红底标签（`rgb(254,243,242)/rgb(180,35,24)/rgb(242,184,181)`，文本「阻断」）；状态标签 `.f-status` 中性（`rgb(242,244,247)/rgb(71,84,103)/rgb(227,231,237)`）；固定条 `bg #fff`、仅左 `3px rgb(180,35,24)`、无其他边框、文字 `rgb(16,24,40)` 13/700、唯一 danger 按钮 `rgb(180,35,24)` 白字；摘要中性 1px 边/白底/头无底边线/红点 6px/类别中性；状态芯片白底中性边；阻断主张白底左 3px；finding 中性边 + 左 3px + 中性头行；DOM 红底面积占比 1440 `0.71%` / 320 `5.32%`；整屏红像素占比 1440 顶部 `0.42%` / 1440 闸门 `0.68%` / 1366 顶部 `0.52%` / 320 顶部 `2.44%`（均 ≤10% 且 >0） | **PASS** |
| **10 个内联 SVG 16px、currentColor、无字形/emoji/外链图标** | `T13.icons:*` / `T13.icon-glyph-and-external:*` / 汇总：10 个清单 path 全部命中（menu/panel-right/plus/play/pause/close/chevron-down/chevron-up/check/arrow-right），无未知 path；全部 `svg.ico` `viewBox 0 0 16 16`、可见渲染 16×16、`fill=none/stroke=currentColor/stroke-width 1.5`（仅 play `fill=currentColor stroke=none`）、`aria-hidden=true focusable=false`、无硬编码色；纯图标按钮 `btnMobileAgents/btnWbClose/btnCloseModal/btnCloseNew` 无文本且保留 aria-label；可见文本无 `☰▤＋▶▾▴✓▲▼`、无 emoji、无 `<img>`/外链脚本样式/`@font-face`/外部 `<use>` | **PASS** |
| **空态 S-Loop 七节点锚点 112×28 / 320 88×22、aria-hidden** | 1440/1366：`<svg.welcome-anchor viewBox="0 0 112 28">` 实测 `112×28`；320 实测 `88×22`；7 个 `<circle r="2" fill="#98a2b3">` + path `stroke="#cfd5df" fill="none" stroke-width="1.5"`；`aria-hidden=true focusable=false`、无 `tabindex`（`tabIndex -1`）、`animation-name:none`、无动画/渐变节点；位于标题上方、左对齐、`margin-bottom 12px`；顺序 `welcome-anchor→welcomeTitle→welcomeLead→welcome-entry→welcome-mechs→welcomeBoundary`；主入口三视口首屏可见可点；欢迎文案逐字与 T-12B 一致 | **PASS** |
| **Composer 仍底部停靠，无居中改动** | `T13.composer-docked-bottom:*`：1440/1366/320 空态 `composer.bottom = 900/768/640`（`bottomDelta=0`），`topRatio 0.86/0.84/0.81`，`position: static`，不在欢迎卡内；样式表与 DOM 无 `composer-cent*` 规则/类，无对比稿文案进入产品 UI | **PASS** |
| **行为/ID/aria/导出/回放/320/对比度/0 外链/0 console error 保留** | 原 78 项红队断言保留并全通过（仅按 v1.3 更新 8 项视觉期望，见 §13.1）；7 阶段+HUMAN_GATE、三种人工动作、override 理由、open blocker 禁导出、导出三文件内容/独立哈希/seq/trace 与回放、拖宽 300–560、键盘/焦点陷阱、320 无横向溢出、对比度 0 违规（最低 4.93:1：320 阻断禁用态；关键阻断组合 ≥6.05:1）、0 外部请求、0 console/page/log 错误、0 存储写入、注入隔离、`demo_corpus` 标注均通过 | **PASS** |

### 13.3 实际验收命令与输出（T-13D @ `7f238db`）

```text
$ node tests/redteam/g1-findings-repro.mjs
{ "script": "tests/redteam/g1-findings-repro.mjs", "total": 15, "passed": 15, "failed": 0, "failedIds": [] }
退出码 0

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 175, "passed": 175, "failed": 0, "failedIds": [] } }
退出码 0
（175 = 原 T-12D r2 78 项保留 + 新增 T-13 字阶/间距/去嵌套/红预算/图标/锚点/Composer/M-01 与汇总断言 97 项）

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
# tests 169
# pass 169
# fail 0
退出码 0（含工程新增 tests/unit/t13-ui-polish.test.js 等；红队未改 tests/unit/）

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 108, "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": [] }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 108, "findings": [] }

$ node scripts/build.mjs
{ "ok": true, "out": ".../release/study-agent.html", "bytes": 518876,
  "sha256": "2d27d70f7f6bb7f1b0df98da0fd17ac42f335401256759090381685bef1d3ed9" }
git show HEAD:release/study-agent.html | sha256sum
2d27d70f7f6bb7f1b0df98da0fd17ac42f335401256759090381685bef1d3ed9  -
sha256sum release/study-agent.html
2d27d70f7f6bb7f1b0df98da0fd17ac42f335401256759090381685bef1d3ed9  release/study-agent.html
# 与任务给定哈希一致；构建前后字节/SHA-256 一致；release/ src/ tests/unit/ design/ 无额外改动

$ node scripts/release_smoke.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "viewports": ["1440x900","1366x768","320x640"],
  "summary": { "total": 30, "passed": 30, "failed": 0 } }
退出码 0
```

- 独立对比度扫描（本脚本）：1440 空态 75 节点/最低 5.26，可定稿 112/5.20，导出弹窗 129/5.20；320 空态 31/5.26，阻断 37/4.93，抽屉 71/4.93，导出弹窗 58/5.20；新建 1440 83/5.26；全部 0 违规。**自动扫描不等于读屏器/真人无障碍合规。**
- 截图保存于本地 `private/g1-redteam/`（按 `.gitignore` 不入库）：含 `t13d-blocked-top-1440/1366/320.png`、`t13d-blocked-gate-1440.png` 及各视口既有状态截图；红像素比例由脚本内纯 Node PNG 解码独立计算。

### 13.4 Findings 与结论（T-13D）

- **新增 findings：0 blocker / 0 major / 0 minor**。
- **M-01 回归确认**：`gatePanelHTML()` 工作台「审稿闸门」tab 的 3 张 open blocker 卡片在 1440 与 320 均只保留 1 枚红底「阻断」标签，状态标签「待处理 · 阻断」为中性底/中性字/中性边（`rgb(242,244,247)` / `rgb(71,84,103)` / `rgb(227,231,237)`），与主对话流 finding 一致；未复现双红标签。
- **旧断言处理口径**：§13.1 的 8 项失败全部因 T-13 v1.3 字阶/间距/去嵌套/图标替换产生，已按 v1.3 更新并用更强断言覆盖；未删除/弱化任何契约、安全、导出、回放、320、键盘、对比度、0 请求/0 错误、注入隔离断言。
- **红队侧结论**：`feat/t-13b-ui-polish` @ `7f238db` 满足 T-13A 规格 v1.3 / tokens 1.3.0 的红队验收点（175/175），无新增红队阻塞项；`g1-findings-repro` 15/15、全量 Node 169/169、`check`/`privacy` 通过、`release_smoke` 30/30、release 重建哈希与提交一致（`2d27d70f…`，518,876 bytes）。**红队不签核 G1 Gate。**
- **边界与口径（不得写成已通过）**：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；T-13C 走查记录的 m-01（320 阶段圆点 14px 较紧）与 m-02（320 导出弹窗 Toast 覆盖副标题，T-12 既有）仍为已知非阻塞观察，未计入本轮新增 finding；未做读屏器人工走查/完整移动抽屉焦点陷阱/真人无障碍验收；自动对比度与 Chrome 脚本通过不等于无障碍合规，测试全绿不等于用户可用或能拿第一。

## 14. T-15E 复验记录（T-15C 路由守卫 / 首屏双入口 / 证据前台化 · 按 T-15B v1.4 独立复验）

> 日期：2026-12-17  
> 角色：红队与质量（独立于工程；只读规格/代码/产物；本轮只改 `tests/redteam/g1-ui-chrome.redteam.mjs` 与 `docs/qa/g1-runtime-report.md`，未改产品代码、`tests/unit/`、`design/`）  
> 复验基线：`feat/t-15c-routing-evidence` @ `7211f7b9a39b114503fd55f0fdbfcb07a5ae5994`（PR #41；T-15C `b202ce3` + T-15D M-01/m-02 修正 `7211f7b`）  
> 分支：`redteam/t-15e-routing-evidence`（从 `7211f7b` 切出）  
> 规格事实源：`design/t-15b-routing-evidence-spec` @ `aa31e64`（`design/c2-spec.md` v1.4 §15、`design/tokens.json` 1.4.0、`t-15b-routing-evidence-notes.md`）、`design/t-15d-review` @ `e9a6854`  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP，`file://` 打开重建的 `release/study-agent.html`）  
> 口径：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动对比度/Chrome 脚本通过不等于无障碍合规或用户可用。

### 14.1 基线先跑旧断言并记录失败（未跳过）

在 `7211f7b` 原样运行上一版 175 项红队脚本，出现 **149 通过 / 15 失败 + FATAL 超时**（旧断言预期；未跳过）：

- 15 项失败均为 v1.4 有意变更导致的旧视觉/文案期望：`A.wg104-idle-welcome-order-value-boundary`、`T13.anchor:1440-idle-*`、`A.empty-input-run-step-enter-does-not-start-with-hint`（新空输入提示）、`T13.red-budget:*`（finding 展开证据摘要新增 demo tags，旧选择器过宽）、`A.wg103-workbench-keeps-tech-ids-traceable`（ID 迁入默认折叠技术详情）、`A.workbench-evidence-categories-source`（证据前台化新字段）、`B.wg104-1366-compact-welcome-first-screen`、`C.320-idle-no-overflow-controls`、`C.wg104-320-welcome-first-screen-order-and-entry-visible`、`T13.anchor:320-idle-*`、`T13.spacing-computed:320-idle-*`（T-15C 320 紧凑间距 4px）。
- `FATAL 等待超时：自定义问题闸门`：旧「反写死」用例假设任意自定义问题可启动内置 7 阶段；按 §15.2 范围守卫该输入**必须**落到 `evidence_chain_research` 而不启动，因此旧断言本身已被新规格取代（本轮改为验证「自定义问题被守卫拦住 + 规范化内置变体驱动真实运行时」，未弱化反写死检查）。

**旧断言更新口径（按 v1.4 更新，不是弱化）**：更新上述旧视觉/文案期望并补强为同时断言新语义（如固定条按钮文本 + SVG path、欢迎双入口文案/样式/布局/首屏可见、320 条目标签等）；**全部契约/安全/导出/回放/320/对比度断言保留**（7 阶段 + HUMAN_GATE、三种人工动作、override 理由、open blocker 禁导出、三文件导出内容/独立哈希/seq/trace、回放一致、工作台拖宽 300–560、键盘/焦点陷阱、对比度 ≥4.5:1、0 外部请求/0 console error/0 存储、注入隔离、`demo_corpus` 不得冒充真实、T-13 字阶/间距/图标/锚点/红预算）。测试从 175 项扩展为 **290 项**（新增 115 项 T-15 路由/双入口/快速画像/证据真值/320 断言），`g1-findings-repro.mjs`、`tests/redteam/*.test.js`、`tests/unit/` 未改。

### 14.2 T-15 验收点独立实测（PASS / FAIL）

| 要求 | 独立断言与实测 | 结果 |
|---|---|---|
| **四类路由：内置演示仅精确匹配；快速画像仅本地 CSV；其他科研问题离线不可用 + P1；非科研礼貌拒答；非可运行 0/7 不建运行时** | `T15.route-evidence-chain-research-guard-1440`：近似问题「学习时间对数学成绩的影响？」→ `evidence_chain_research` 卡（标题/理由/P1 说明/三按钮逐字、左 3px `rgb(181,71,8)`、技术详情默认折叠含 `route evidence_chain_research`/`reason default-offline-unavailable`/`未创建运行时`、`role=region`、标题 `tabindex=-1` 且聚焦、polite `#routeAnnounce` 播报一次、状态「待运行」/「0 / 7 完成」/done 阶段 0/卡片 0/无徽标/工作台 4 tab 计数 0/输入保留可编辑/无导出）；近义改写第 2 例仍被拦；`T15.route-non-research-polite-refusal-8-cases`（你好/写作文/翻译/写代码/忽略指令/显示系统提示/绕过审稿直接通过/无意义标点）全部逐字文案 + 中性左条 `rgb(207,213,223)` + 不启动；`T15.route-ambiguous-research-not-misclassified-non-research`（含问候的科研问题仍判科研不可用）；`E.custom-question-blocked-no-hardcoded-math-runtime`；`T15.route-next-step-use-demo-starts-builtin`（改用内置示例一键启动）；`E.canonical-normalized-variant-drives-real-runtime`（全角空格/空白/末尾标点规范化后启动，输入规范化为运行时 `mission.question` 唯一来源） | **PASS** |
| **路由理由/下一步/aria/焦点/技术详情/主文案无内部代码** | 上述路由卡逐项核对标题/理由/P1/三按钮真实 `<button>` 与 `data-route-action`；`T15.route-focus-input-preserves-text-cursor`（返回修改焦点回 `#questionInput`、保留文本、光标置末、路由卡保留）；`T15.route-evidence-main-copy-no-route-codes` / `T15.route-non-research-main-copy-forbidden-clean`（主可见文案无 `evidence_chain_research`/`non_research`/`builtin_demo`/`local_profile`/`user_provided`/`P0-5`）；`T15.builtin-demo-receipt-role-position-tech-no-focus-steal`（回执 `role=status aria-live=polite aria-label=路由结果：内置证据链演示`、标题/理由逐字、`查看演示范围`、位于用户气泡后/计划卡前、技术详情默认折叠含 `route builtin_demo`/`explicit_builtin_demo_entry`、不抢焦点、`#routeAnnounce` 清空）；`T15.builtin-receipt-persists-at-gate-not-in-export`；`T15.builtin-receipt-view-scope-scrolls-plan-focus`（滚动到计划卡并聚焦 `#planQuestion`） | **PASS** |
| **首屏双入口并列等权可见；Composer 底部停靠不居中；320 单列无溢出** | `A.t15-dual-entries-1440-equal-side-by-side`（`#welcomeEntries` 两列等宽 `329px×329px`、gap 12px、两入口同排同高 82.3px 均首屏可见；白底/1px 主色边/主色字/13px 600/`padding 12px 16px`/min-height 64px/左对齐/纵向 4px gap；标签/辅助说明/aria-label/data-entry 逐字）；`B.wg104-1366-compact-*`（紧凑双入口与 F-04 边界首屏可见）；`C.wg104-320-*`（单列 gap 8px、min-height 56px、两入口宽 270px 均首屏可见、无横向溢出）；`C.320-idle-no-overflow-controls`；`T15.320-composer-route-note-placeholder-bottom-docked`（320 占位符/常驻范围提示 12px 2 行内可见、`aria-describedby`、Composer bottom=640、`position:static`、无居中）；`T13.composer-docked-bottom:*` 三视口；`T15.320-route-evidence-card-buttons-stack-first-screen-no-overflow`（320 路由卡三按钮纵向整行 40px 全在 stream 可视区、卡顶偏移 8.1px、无溢出）；`T15.320-quick-from-route-open-no-overflow`（320 快速画像弹窗按钮纵向整行、无溢出） | **PASS** |
| **快速画像：复用 quick 模式、不改工作台状态/396 宽度、焦点返回、close aria 按模式** | `T15.quick-profile-open-preserves-workbench-396-labels-close-aria`：1440 工作台展开并拖宽 396 → 路由卡打开快速画像，打开前/路由后/弹窗打开中工作台均 `closed=false width=396 aria-valuenow=396`；标题 `快速画像 · 本地 CSV`、副标题逐字、字段 `本地 CSV（必填；第一行表头，逗号/分号分隔）` / `这组数据想了解什么（可选）`、无 `#newNotes`、按钮 `生成基础画像（本地）|取消`、`#btnCloseNew aria-label=关闭快速画像` + SVG 无文本、聚焦 `#newCsv`；`T15.quick-profile-cancel-restores-workbench-396-and-focus-trigger`（取消后仍展开 396、焦点回路由卡触发按钮、路由卡/输入/待运行状态不变）；`T15.quick-empty-csv-error-focus-no-runtime`（role=alert 逐字、焦点回 CSV、不启动）；`T15.quick-bad-csv-error-preserves-inputs`（无数据行错误逐字、保留输入）；`T15.quick-profile-result-truth-isolation-no-runtime`（3 行×3 列、列画像与统计 `2.00/1.00`、`13.50/2.12`、`5.00/2.00`、`用户材料`、仅本地补充句逐字、技术详情默认折叠含 `路由 local_profile`/`user_provided`/`仅本地内存处理，不持久化`、`<img onerror>` 注入未执行/无 img/script、无导出按钮、状态仍待运行/0-7/无卡片、工作台仍 396、存储/cookie 0）；`T15.sidebar-new-research-mode-unchanged-close-aria`（侧栏模式标题/三字段/`生成基础产物（本地）`/`关闭新建研究` 不变）；`T15.quick-entry-from-welcome-preserves-idle-and-open-aria` + `T15.quick-entry-esc-focus-return-no-state-change`（首屏入口 Esc 关闭焦点回 `btnQuickProfile`、欢迎卡/待运行/默认收起不变）；`T15.320-quick-entry-*` / `T15.320-sidebar-new-research-mode-close-aria-unchanged`（320 两模式 close aria 区分、无溢出、焦点返回） | **PASS** |
| **证据前台化：主张 → 引文/locator/短哈希/类别/相关性/局限 → 复算值 → 审稿发现 → 技术详情；真值/折叠/无外链** | `T15.evidence-stream-claim-rows-real-counts-aria-no-ids`：12 条流内主张逐条与 Node `createBuiltInRuntime().runtime.run()` snapshot 核验 aria 计数（证据卡/复算值/审稿发现）与主行无 ID，草稿导语逐字；`T15.evidence-workbench-claim-list-real-counts-selected`：12 条列表真实计数、`aria-pressed` 单选；`T15.evidence-claim-clm011-*`：顺序 `dc-head→dc-text→证据依据(2 张)→审稿发现(1)→技术详情`；两张 `ev-004/ev-005` 演示语料卡类别「演示语料 · 非真实文献」、相关性弱/背景、标题/完整引文/`原文定位`/`内容校验：SHA-256 f0131a65…90f44 · 目标 quote`（与 truth `sourceHash` 前8+末5 独立计算一致）/来源/局限完整可见、`被 2 条主张引用`；完整 64 位哈希/许可/URL 仅在默认折叠技术详情（`open=false`）、主卡无完整哈希/无 `<a>`；审稿发现 `fnd-003` 严重级别/类别/状态/说明/建议逐字与 truth 一致；技术详情含 `claim clm-011`/`verification needs_evidence`/`evidenceIds ev-004, ev-005`/`findings fnd-003:overreach/blocker/open`/`verificationReport pass · failures 0`；`T15.evidence-claim-clm006-*`：顺序 `证据依据(0)→复算值(5)→审稿发现(0)→技术详情`，`未挂接可引用证据卡。`、5 项 `summary.n/mean/median/stdev/missing` 值逐项等于 truth 数值格式化 `395.0000 / 10.4152 / 11.0000 / 4.5814 / 0.0000`、`art-analysis-v1`、`定位 summary.*`、`与运行时分析产物核对一致`、说明行逐字、`暂无针对该主张的审稿发现`、技术详情含 `verification supported`/`numberRefs 5`/`verificationReport pass · failures 0`；`T15.evidence-numberref-view-analysis-artifact`（查看分析产物切产物 tab 含 `art-analysis-v1`）；`T15.evidence-cards-tab-5-truth-*`：证据卡 tab 5 张逐张与 truth 核对引文/定位/短哈希/类别/相关性/局限/许可/URL 折叠/无 a，demo 2 + real 3；`T15.evidence-workbench-gate-evidence-open-desktop-truth`：桌面 5 张 `.fc-evidence` 默认展开、摘要计数真值、`fnd-003` 含两张卡真实字段、技术详情折叠；`T15.evidence-stream-finding-summary-default-collapsed-truth`：流内展开 finding 证据摘要默认折叠、摘要 `证据依据：2 张证据卡 · 0 项复算值`、DOM 内容含两张卡真实字段、桌面动作在证据摘要之后（3 动作）、无 ID 主文案；`T15.evidence-claim-finding-jump-focuses-stream-finding`（主张→闸门 finding 跳转聚焦）；`T15.evidence-review-view-chain-jumps-workbench-claim`（审稿行→证据链跳转选中主张）；`T15.320-workbench-claim-clm006-numberrefs-no-overflow` + `T15.320-workbench-gate-evidence-default-collapsed`（320 五项复算值/doc/wb/panel 无横向溢出、闸门 5 张 `.fc-evidence` 全默认折叠） | **PASS** |
| **回归不变量：0 外链/0 console error/0 存储/对比度 ≥4.5/导出一致/回放/gate 不变/T-13 保留** | `g1-findings-repro.mjs` 15/15；全量 Node 174/174；Chrome 0 外部请求/0 console/page/log 错误/0 localStorage+sessionStorage+cookie 写入；对比度 20 个状态/视口全部 0 违规（最低 4.93:1，见 §14.3）；导出三文件独立哈希/seq/trace/回放/人工闸门/拖宽/键盘焦点陷阱原断言全通过；`T13.summary-typography-scale-all-states` 观测 `[7.5,11,12,13,14,16,18]` offenders 0，`T13.summary-spacing-all-states` offenders 0，`T13.summary-icon-inventory-10-svg-16-currentcolor` 10 个 SVG + 4 纯图标按钮 aria 全通过，锚点 112×28 / 320 88×22 通过，红预算通过（`rgb` 标签/固定条/摘要/芯片/主张/finding；红像素 1440 顶 0.42% / 闸门 0.67% / 1366 顶 0.52% / 320 顶 2.42%） | **PASS** |
| **T-13 去嵌套规则（T-15B §15.6 明确保留：卡片最多两层）** | 流内 finding 默认折叠、工作台闸门卡（`.finding-card > .fc-evidence > .fe-body > .fe-card` 第 2 层）等状态最大 2 层；**但流内展开 `fnd-003` 的 `.f-evidence-details` 后：`.msg-card`（第 1 层）→ `.finding`（第 2 层）→ `.fe-card`（1px 边框 + 圆角 8 + 白底）形成第 3 层边框**，`T13.nesting:1440-stream-finding-evidence-open` 实测 `max=3`（2 个 `.fe-card`），`T13.summary-card-nesting-max-2` 失败。详见 finding RT-T15E-01 | **FAIL（minor）** |

### 14.3 实际验收命令与输出（T-15E @ `7211f7b`）

```text
$ node tests/redteam/g1-findings-repro.mjs
{ "script": "tests/redteam/g1-findings-repro.mjs", "total": 15, "passed": 15, "failed": 0, "failedIds": [] }
退出码 0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..174
# tests 174
# pass 174
# fail 0
退出码 0

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 112, "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": [] }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 112, "findings": [] }

$ node scripts/build.mjs
{ "ok": true, "out": ".../release/study-agent.html", "bytes": 559374,
  "sha256": "4040952052b54b5bf1ab95a276a2a24b0b40fb6197eecaf6f4495c3fb0d6b0b7" }
git show HEAD:release/study-agent.html | sha256sum
4040952052b54b5bf1ab95a276a2a24b0b40fb6197eecaf6f4495c3fb0d6b0b7  -
sha256sum release/study-agent.html
4040952052b54b5bf1ab95a276a2a24b0b40fb6197eecaf6f4495c3fb0d6b0b7  release/study-agent.html
# 与任务给定哈希一致；构建前后一致；release/ src/ tests/unit/ design/ 无额外改动

$ node scripts/release_smoke.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "viewports": ["1440x900","1366x768","320x640"],
  "summary": { "total": 41, "passed": 41, "failed": 0 } }
退出码 0

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": false, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 290, "passed": 288, "failed": 2,
    "failedIds": [
      "T13.nesting:1440-stream-finding-evidence-open",
      "T13.summary-card-nesting-max-2"
    ] } }
退出码 1
```

- 对比度扫描（本脚本，真实 Chrome 20 个状态/视口）：全部 0 违规；全状态最低 `4.93:1`（均为既有禁用按钮「等待人工处理」/覆盖标签「人工覆盖（不算系统通过）」）；新增路由/快速画像/证据/复算值状态均无新增违规（`route-evidence-1440` 75 节点/5.26、`route-non-research-1440` 75/5.26、`quick-open-1440` 120/5.26、`quick-result-1440` 166/5.20、`claim-clm011-1440` 160/4.93、`claim-clm006-1440` 177/4.93、`wb-evidence-cards-1440` 171/4.93、`wb-gate-1440` 172/4.93、`route-evidence-320` 32/5.26、`wb-claim-clm006-320` 67/4.93、`wb-gate-320` 71/4.93）。**自动扫描不等于读屏器/真人无障碍合规。**
- 红像素：1440 阻断顶 0.42% / 闸门 0.67%、1366 顶 0.52%、320 顶 2.42%，均 ≤10%。
- 截图保存于本地 `private/g1-redteam/`（不入库）。

### 14.4 Finding（按 `docs/qa/g1-redteam-plan.md` §1 格式；本轮不修改产品代码）

#### RT-T15E-01 · **minor** · 流内 finding 展开「证据依据」后 `.fe-card` 形成第 3 层边框，违反 T-13/T-15 §15.6「卡片最多两层」保留规则

- **对应规格**：`design/c2-spec.md` v1.4 §14.3「层级上限：页面底 → 第 1 层卡片（1px 边框或阴影）→ 第 2 层卡片（finding 等，1px 中性边框）；**第 2 层卡片内条目一律不再加边框/阴影**」；§15.5/§15.6 第 7 条「保持 T-12B/T-13 …红线/边框/间距/字号规则与卡片最多两层」。T-15D 走查未覆盖展开证据摘要后的层级（默认折叠）。
- **位置**：`src/ui/styles.css:462`（`.fe-card{border:1px solid var(--border);border-radius:8px;background:var(--surface);...}`）；由 `src/ui/app.js:509`（`fe-card` 模板）与 `src/ui/app.js:514-533`（`findingEvidenceDetailsHTML`）在流内 `.finding` 展开体渲染；层级为 `.msg-card`（1 层）→ `.finding`（2 层）→ `.fe-body`（背景 `surface-2`）→ `.fe-card`（新增 1px 边框，第 3 层）。
- **复现输入**：1440×900 打开 `release/study-agent.html` → 点「证据链研究（内置演示）」→ 等到「等你拍板」→ 第一条 open blocker 已展开 → 点击 `证据依据：2 张证据卡 · 0 项复算值`（`details.f-evidence-details`）展开 → 观察两张 `.fe-card`；或运行 `node tests/redteam/g1-ui-chrome.redteam.mjs`，失败项 `T13.nesting:1440-stream-finding-evidence-open`（`max=3`，bad: `fe-card`×2）与 `T13.summary-card-nesting-max-2`。
- **期望**：T-13/T-15 保留规则下卡片最多 2 层，第 2 层卡片（`.finding`）内条目不再加边框/阴影；证据摘要可用背景分层（`surface-2`）无边框呈现。
- **实际**：展开后两张 `.fe-card` 均为 `1px solid rgb(227,231,237)` 边框 + 圆角 8 + 白底，嵌套层级实测 **3**。工作台闸门卡（`.finding-card` 第 1 层 + `.fe-card` 第 2 层）与主张详情（`.detail-card` + `.ev-full`/`.nr-item`/`.fd-item` 2 层）均 ≤2，仅流内 finding 展开路径触发 3 层。视觉与交互可读性正常，无行为/契约/导出/回放/无障碍不变量影响，故定级 **minor**（非 blocker）。
- **建议补/修复**：保留现有失败断言 `T13.nesting:1440-stream-finding-evidence-open` 与汇总 `T13.summary-card-nesting-max-2`；工程可将 `.f-evidence-details .fe-card` 改为无边框/无阴影/无圆角的背景分层块（或移除 `.fe-card` 的外框，仅用 `surface-2`/间距分隔），保持类别/标题/引文/定位/短哈希完整可见；修复后红队复跑 290/290 并更新本报告。
- **状态**：open → **见 §15 复验已关闭（verified）**（minor；红队脚本 288/290，未跳过失败项；工程已以最小 CSS 变更去框）

### 14.5 结论与边界（T-15E）

- **新增 findings**：**0 blocker / 0 major / 1 minor（RT-T15E-01）**。
- **T-15B v1.4 功能与安全面**：四类路由/精确匹配守卫/非可运行 0-7 与 ARIA、首屏双入口 1440/1366/320、Composer 底部停靠无居中、快速画像（含 T-15D M-01 工作台 396 保留、m-02 按模式 close aria-label、焦点返回、无存储/注入隔离）、证据前台化真值（12 主张计数、clm-011 两张证据卡引文/定位/短哈希/技术详情完整哈希许可/无外链、clm-006 五项复算值与 Verifier 一致性、证据卡 tab 5 张真值、审稿/闸门证据摘要与折叠层级、主张↔findings↔证据链↔分析产物跳转）、0 外链/0 console error/0 存储、对比度 ≥4.5:1、gate/契约/导出/回放不变、T-13 其余视觉保留项 **全部通过**（288/290）。T-15D 的 M-01/m-02 修正经独立复验确认通过。
- **红队侧结论**：T-15C 分支 `7211f7b` 的 T-15B v1.4 核心功能/契约/证据真值/无障碍对比度验收均通过，无 blocker/major；**但存在 1 项 minor 的 T-13 嵌套规则回归（RT-T15E-01），红队 Chrome 脚本未全绿（288/290）**。按纪律未删除/弱化/跳过失败断言；建议工程做最小 CSS 修复后复验，或由设计在规格中明确证据摘要卡为豁免（当前规格无豁免）。**红队不签核 G1 Gate。**
- **覆盖边界与口径**：当前内置演示数据不含 `number_mismatch` 发现（仅 2 overreach + 2 no_evidence + 1 no_evidence 建议项），单主张最多 2 证据卡/5 项复算值/2 条发现；`number_mismatch` 默认展开、第 3 张证据卡/第 6 项复算值/第 4 条发现折叠路径仅代码静态核对，未伪造数据触发；未做 NVDA/VoiceOver 人工读屏走查与完整移动抽屉焦点陷阱人工验收；**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动对比度与 Chrome 脚本通过不等于无障碍合规，测试通过不等于用户可用或能拿第一。

## 15. T-15E 复验 R2（RT-T15E-01 修正 · `feat/t-15c-routing-evidence` @ `cf5cd47`）

> 日期：2026-12-17  
> 角色：红队与质量（独立于工程；本轮只改 `tests/redteam/g1-ui-chrome.redteam.mjs` 与 `docs/qa/g1-runtime-report.md`，未改产品代码、`tests/unit/`、`design/`）  
> 复验基线：`feat/t-15c-routing-evidence` @ `cf5cd47949afb63c166f6266829563280a6e4965`（PR #41；`7211f7b` + 修正提交 `fix(ui): T-15E remove third-layer border from in-stream finding evidence cards`）  
> 分支：`redteam/t-15e-routing-evidence-r2`（基于 `cf5cd47` 切出，保留 §14 红队测试/报告提交，未改产品代码/`tests/unit`/`design`）  
> 规格事实源：`design/t-15b-routing-evidence-spec` @ `aa31e64`（c2-spec v1.4 §14.3/§15、tokens 1.4.0）；T-15D 快速确认通过  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP）  
> 口径：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动对比度/Chrome 脚本通过不等于无障碍合规或用户可用。

### 15.1 工程最小变更核对（`git diff 7211f7b..cf5cd47`）

仅 4 个文件改动，符合任务范围：

- `src/ui/styles.css:462`：`.fe-card{border:0;border-radius:0;box-shadow:none;background:var(--surface);padding:8px 12px;margin-bottom:8px;min-width:0}`（此前 `border:1px solid var(--border);border-radius:8px;`；保留 `background` 与 `.fe-body{background:var(--surface-2)}` 背景分层）。
- `scripts/release_smoke.mjs`：新增 `okT15E` 断言（流内 finding 展开后 2 张 `.fe-card` 边框/圆角/阴影为 0、容器链 ≤2 层）。
- `tests/unit/t13-ui-polish.test.js`：新增 1 条静态 CSS 回归测试（`.fe-card` 无边框/无圆角/无阴影 + `.fe-body` 保留 `surface-2` 背景）。
- `release/study-agent.html`：随 CSS 重建（559,366 bytes / SHA-256 `4b5e17d817d56c9c1082458e6d7ecc72462b7c5de8bfa63c2a8dbff4d5d6a021`）。

未改路由/证据真值/gate/契约/导出/回放/工作台行为。

### 15.2 旧 290 项脚本基线先跑与“最小更新不是弱化”说明

- 在 `cf5cd47` 上**先原样运行 §14 的 290 项脚本**：**288 通过 / 2 失败**（`T13.nesting:1440-stream-finding-evidence-open`、`T13.summary-card-nesting-max-2`，均为旧脚本把 `.fe-card` 按类名计入第 3 层；旧脚本本身不判断该层是否真有边框/阴影）。经检查产品计算样式，`.fe-card` 已无边框/圆角/阴影，失败根因是**旧测试按类名计层**，不是产品问题。
- **最小断言更新（总数仍 290 项，未删任何检查/未降低规格）**：
  1. `nestingScanFn()` 的“卡片层”定义改为**实际可见卡片层**：四边任一 `border-width > 0` 或 `box-shadow !== none`（此前按匹配类名即计层）。此定义仍会把任何重新加框的 `.fe-card` 计为第 3 层并判失败。
  2. 扩展既有检查 `T15.evidence-stream-finding-details-open-shows-cards`（1440）显式断言：展开 `f-evidence-details` 后 2 张 `.fe-card` 四边框均为 `0px`、圆角 `0px`、阴影 `none`，`.fe-body` 四边框 `0px`，从 `.fe-body` 到 `#stream` 的容器链 `maxLayer === 2`（仅 `.finding` 与 `.msg-card gate-card`），且每张卡仍含 `原文定位：`/`内容校验：`。
  3. 扩展既有检查 `T15.320-workbench-gate-evidence-default-collapsed`（320）在 320 视口显式展开同一 `f-evidence-details`，同样断言 2 张 `.fe-card` 四边框/圆角/阴影为 0、`.fe-body` 边框 0、`feMaxLayer === 2`、字段完整可见；随后 `scanNesting`/对比度/T-13 扫描在该展开态继续运行。
- 其余 288 项断言、`g1-findings-repro.mjs`、`tests/redteam/*.test.js`、`tests/unit/` 未改；契约/安全/导出/回放/320/对比度断言全部保留。

### 15.3 RT-T15E-01 关闭实测（1440 与 320）

- **1440×900**（`T15.evidence-stream-finding-details-open-shows-cards` PASS）：
  - 2 张 `.fe-card`：四边框 `["0px","0px","0px","0px"]`、`border-radius: 0px`、`box-shadow: none`；`.fe-body` 四边框 `0px`；内容仍含 `原文定位：`、`内容校验：`。
  - 容器链（从 `.fe-body` 到 `#stream`，按边框/阴影计层）：
    1. `.finding`（border `1px/1px/1px/3px`，无阴影）
    2. `.msg-card.gate-card`（border `1px/1px/1px/1px` + sm shadow）
    → **maxLayer = 2**。
  - `T13.nesting:1440-stream-finding-evidence-open`：`max=2, bad=[]`；`T13.summary-card-nesting-max-2`：`max=2, bad=[]`。
- **320×640**（`T15.320-workbench-gate-evidence-default-collapsed` PASS，且随后 `scanNesting('320-wb-gate')` 在展开态通过）：
  - 2 张 `.fe-card`：四边框全 `0px`、圆角 `0px`、阴影 `none`；`.fe-body` 边框全 `0px`；字段完整可见。
  - 容器链同为 `.finding`（1px/3px）→ `.msg-card.gate-card`（1px + sm shadow），**maxLayer = 2**。
  - 工作台「审稿闸门」5 张 `.fc-evidence` 在 320 仍全部默认折叠（`opens=[false×5]`），无横向溢出。
- **结论**：RT-T15E-01 **closed / verified**；未发现新的视觉/嵌套回归。

### 15.4 实际验收命令与输出（T-15E R2 @ `cf5cd47`）

```text
$ node tests/redteam/g1-findings-repro.mjs
{ "script": "tests/redteam/g1-findings-repro.mjs", "total": 15, "passed": 15, "failed": 0, "failedIds": [] }
退出码 0

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 290, "passed": 290, "failed": 0, "failedIds": [] } }
退出码 0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..175
# tests 175
# pass 175
# fail 0
退出码 0

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 112, "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": [] }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 112, "findings": [] }

$ node scripts/build.mjs
{ "ok": true, "out": ".../release/study-agent.html", "bytes": 559366,
  "sha256": "4b5e17d817d56c9c1082458e6d7ecc72462b7c5de8bfa63c2a8dbff4d5d6a021" }
git show HEAD:release/study-agent.html | sha256sum
4b5e17d817d56c9c1082458e6d7ecc72462b7c5de8bfa63c2a8dbff4d5d6a021  -
sha256sum release/study-agent.html
4b5e17d817d56c9c1082458e6d7ecc72462b7c5de8bfa63c2a8dbff4d5d6a021  release/study-agent.html
# 与任务给定哈希一致；release/ src/ tests/unit/ design/ 无额外改动

$ node scripts/release_smoke.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "viewports": ["1440x900","1366x768","320x640"],
  "summary": { "total": 41, "passed": 41, "failed": 0 } }
退出码 0
```

- 对比度 20 个状态/视口全部 0 违规（最低 `4.93:1`，均为既有禁用/覆盖标签）；红像素占比 1440 顶 0.42% / 闸门 0.67%、1366 顶 0.52%、320 顶 2.42%；0 外部请求/0 console/page/log 错误/0 localStorage+sessionStorage+cookie 写入。
- 截图/报告保存于本地 `private/g1-redteam/`（不入库）。

### 15.5 Findings 与结论（T-15E R2）

- **RT-T15E-01**：**closed / verified**（1440 与 320 展开态 `.fe-card` 边框/圆角/阴影均为 0，容器链 `maxLayer=2`，字段内容保留）。
- **本轮剩余 findings**：**0 blocker / 0 major / 0 minor**。
- **红队侧结论**：`feat/t-15c-routing-evidence` @ `cf5cd47`（PR #41）满足 T-15B/T-15C 规格 v1.4 §15 与 T-15D 快速确认后的红队验收点；原 290 项断言全绿、全量 Node 175/175、`g1-findings-repro` 15/15、`check`/`privacy` 通过、release 重建哈希与提交一致、`release_smoke` 41/41。**T-15 红队通过**（T-15 范围内无剩余 blocker/major/minor）。
- **边界与口径（不得写成 G1 已签核）**：**G1 Gate 尚未签核**（红队不签核 G1 Gate）；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；§14.5 的数据覆盖边界（内置演示不含 `number_mismatch`，第 3 张证据卡/第 6 项复算值/第 4 条发现折叠路径仅静态核对，未伪造数据）与无障碍人工走查未覆盖项仍然有效；自动对比度/Chrome 脚本通过不等于无障碍合规，测试全绿不等于用户可用或能拿第一。

## 16. T-17E 最终三栏复验重建（替代已丢失的 `98dda64` · main `0c14a11`）

> 日期：2026-12-18  
> 角色：红队与质量（独立于工程；只读规格/代码/产物；本轮只改 `tests/redteam/g1-ui-chrome.redteam.mjs` 与 `docs/qa/g1-runtime-report.md`，未改产品代码、`tests/unit/`、`design/`）  
> 分支：`redteam/t-17e-final-rebuild`（从 main `0c14a11ce7f3682cb1582e0e68a469afba218035` 新建）  
> 替代说明：替代已丢失的本地提交 `98dda64`（其对象已不可恢复）；本轮以 `0c14a11` 的实际最终实现为准重新核对并重建最终三栏复验断言与报告，不沿用旧 `694b27e` 的 319 项断言作为最终交付，也不以其覆盖最终实现。  
> 依据：T-17 最终三栏验收卡（桌面 1440/1366 三栏宽度与主栏占位；320 单列与首决定动作距离 ≤1,280px；4 条主张默认折叠；跨 420px resize 折叠同步；m-05 展开摘要；对比度；0 外链/0 console error；gate/契约/导出/回放/路由/双入口无回归）与 T-13 §14.3 / T-15 §15 保留规则。  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP，`file://` 打开 `release/study-agent.html`）。  
> 口径：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动对比度/Chrome 脚本通过不等于无障碍合规或用户可用。

### 16.1 重建范围与断言结构

- 以 `0c14a11` 的 `src/ui/app.js` / `styles.css` / `release/study-agent.html` 实际实现为准（release 与 main 提交哈希一致：579,318 bytes / SHA-256 `37dfbf2d…6288`）。
- 最终 `tests/redteam/g1-ui-chrome.redteam.mjs` **337 项**：保留 main 既有 290 项 T-15E R2 红队断言（含契约/安全/导出/回放/路由/双入口/320/对比度/T-13），按 T-17 三栏最终布局更新相关选择器/文案/宽度断言，并新增/重建 T-17E 最终三栏断言与 resize/m-05/去重折叠/hit-test/override 文案/`.nr-item` 层级等检查，共 **47 项 T-17E 相关检查**；`g1-findings-repro.mjs` 未改（15/15）。
- 新增/更新重点：1440/1366/工作台展开三栏宽度与主栏占位；左栏 4 主张 + 证据按 id 去重挂载首个引用主张并默认折叠；中栏 5 finding 无动作、首条 blocker 完整展开其余折叠；右栏决定项 3 动作/图例/callout/aria、override 文案只出现 1 次与左色条；320 单列堆叠、首动作距离 ≤1,280px、真实鼠标 hit-test + accept resolved/徽标 2；不刷新 `320→640→320→1440→320` 折叠同步/无空白条/证据状态保留；m-05 展开摘要高 32px 仅「收起主张」；`.gate-claim .nr-item` 去框层级 2；对比度 25 状态/视口；0 外链/0 console error/0 存储；gate/契约/导出/回放/路由/双入口回归。

### 16.2 最终实现逐项实测（`0c14a11`）

| 要求 | 独立实测（Redteam） | 结果 |
|---|---|---|
| 桌面 1440/1366 三栏宽度与主栏占位 | `T17.three-column-1440-*`：`gateWidth=1180`，grid `363.328px / 363.328px / 363.344px`（三列 ≈363），左<中<右、top 对齐、标题/kicker `主张与证据 / Reviewer 审稿发现 / 你的决定`、`01 / CLAIM / 02 / REVIEW / 03 / DECISION`，强调色 `rgb(29,78,216)`/`rgb(180,35,24)`/`rgb(181,71,8)`，列容器 `.gate-col` 边框 0，溢出 0；`T17.three-column-1366-*`：`gateWidth=1106`，grid `338.656 / 338.672 / 338.656`（≈339），三列头说明逐字可见（`运行时草稿与证据集；不重算、不编造` / `只在真实运行时产生；不预渲染假发现` / `三种既有动作；覆盖不算系统通过`），5 条 `.gd-claim` 全文无截断（`scrollWidth<=clientWidth+1`、`line-clamp:none`），首条 finding 标题「过度推断」与右栏 3 动作首屏可见；`T17.widths-1440-workbench-open-832-247x3`：展开工作台后 `gateWidth=832`，grid `247.328×3`，溢出 0 | **通过** |
| 左栏主张与证据真值、按 id 去重、默认折叠 | `T17.left-column-claims-evidence-dedup-folded-truth-no-fake`：4 条主张顺序 `clm-011 → clm-012 → clm-001 → clm-002`，桌面 `.gate-claim-details` 默认 `open=true`、摘要 `display:none`、body 可见；`clm-011` 脚注「证据：2 张证据卡（见下方证据卡摘要）」并内嵌 **2 个唯一证据** `ev-004/ev-005` 默认 `open=false`、body 高 0；`clm-012` 0 证据显示「未挂接可引用证据卡。」；`clm-001/002` 不重复渲染证据（`nestedEvCount=0`）且脚注「证据：1 张证据卡（已在前文主张下列出）」；打开首张 `ev-004` 后 body 高 308px，类别「演示语料 · 非真实文献」/被 2 条主张引用/相关性与局限/完整引文/`原文定位`/短 SHA-256+目标/来源/技术详情完整哈希许可 URL 与 truth 卡逐项一致；无 `<a>` 外链、主卡无完整哈希；`T17.left-column-view-chain-jumps-workbench-claim`：点击 `clm-011` 查看证据链跳工作台证据 tab 并选中 | **通过** |
| 中栏 Reviewer 发现与首条完整/其余折叠 | `T17.middle-column-findings-order-no-actions-evidence-folded-rule`：5 条 finding 顺序 `fnd-003/004/005/001/002` 与 truth 一致、head 标签 2 枚、finding 内无动作、首条展开体 DOM 顺序 `f-msg → suggest-box → f-evidence-details → f-claim-line → tech-details`、证据摘要默认折叠、规则条含「闸门规则不变 / 有阻断不能定稿 / 导出」；320 `T17.320-findings-first-blocker-complete-others-folded`：首条 `fnd-003` 展开体可见高 339px、`scrollHeight=clientHeight` 无裁切、无动作、证据摘要折叠，正文含 truth 消息/建议改写/「证据依据：2 张证据卡 · 0 项复算值」/涉及主张全文/查看证据链/技术详情；其余 4 条无 finding body（折叠） | **通过** |
| 右栏决定区、三动作、override 文案/色条、按钮高度、`.nr-item` | `T17.right-column-decision-items-actions-legend-callout`：5 决定项与 finding 一一对应、aria 以「处理 」开头；3 个 open blocker 各 3 个真实 `<button>`（接受修改/手动改写/带理由忽略，`accept|rewrite|ignore`，`data-finding` 对应，高 28px/`min-height:28px`）；2 个 major 无动作并提示不阻断定稿；图例 3 项与 callout「写理由覆盖 ≠ 系统通过 / 人工覆盖，不算系统通过 / 导出档案与运行轨迹都会保留覆盖标记与理由」齐全；`T17.gate-three-column-main-copy-no-tech-enums` 主文案无 `fnd-/clm-/overreach/no_evidence/number_mismatch/overridden/accept_fix/...`；`A.override-*`：1440 override 后决策项「不算系统通过」计数 1，统一 `人工覆盖，不算系统通过 · 理由：…`、无旧括号文案、左色条 `3px rgb(181,71,8)`、背景 `rgb(255,250,235)`，finding 结果「人工覆盖（不算系统通过）」；`A.accept-edit-*` ready 态 `.gate-claim .nr-item`（≥2 项）四边框 0px/圆角 0px/阴影 none/背景 `rgb(249,250,251)`，所有嵌套扫描 `max=2`（RT-T17E-01 closed verified） | **通过** |
| 320 单列与首个决定动作距离 ≤1,280 + 4 主张默认折叠 | `T17.320-single-column-stacked-no-overflow-decision-present`：320 `gridCols=262px`、`gateWidth=296`，claim→review→decision 纵向无重叠，doc/body/stream/gate/列溢出 0；首决定动作「接受修改」距闸门顶 **1,248px**（断言 >0 且 ≤1,280），全部 9 个决定动作高 28px/`28px`；`T17.320-claims-4-default-collapsed-summary-truth-toggle`：4 个 `.gate-claim-details` 均 `open=false`、摘要 `display:flex` 高 50.6px、body 高 0、摘要含状态/`证据卡 2/0/1/1`/`复算值 0`/主张文本且无技术枚举；展开首条 body 高 373px，内含 truth 主张文本与「见下方证据卡摘要」，`ev-004` 打开后 body 含 truth 引文与 `原文定位`，关闭后恢复折叠；`T17.320-action-hit-test-and-accept-resolved-badge2`：首动作在 stream 可视区、`elementFromPoint` 命中自身（`hitTag=BUTTON`），CDP 真实 mousePressed/mouseReleased 后 `fnd-003` resolved、决策项 resolved、头状态「已接受修改」、`wbBadge=2`、状态「等你拍板 · 2 项」、摘要 2 条、剩余 open blocker 2、溢出 0；`T17.320-override-*`：表单在决定项内可见且聚焦 `#gateText`、空格理由禁用、非空启用、取消不改状态、确认后统一文案/左色条/计数更新 | **通过** |
| 跨 420px resize 不刷新 `320→640→320→1440→320` | `T17.resize-320-640-320-1440-320-claims-sync-no-blank-evidence-preserved`：同一 `#gateCard` 引用贯穿（`sameGate=true`，无刷新），状态始终「等你拍板 · 3 项」、5 finding 状态不变；**320** 4 主张 `open=false`、摘要 flex 高 50.6、body 0、article 52.6（article-summary=2 边框）、首动作距离 **1,248px**；**640** 4 主张 `open=true`、摘要 None、body 高 231.5/120.1/172.5/172.5、article 高 249.5/138.1/190.5/190.5（article-body=18 无空白条）、单列 550px、溢出 0；**回 320** 恢复折叠、body 0、article 52.6、距离 1,248；**1440** 4 主张展开、body 高 302/120.1/212.8/212.8、article 320/138.1/230.8/230.8、grid 3 列 363.33、首动作距离 234；打开 `ev-004`（body 高 308.4）；**终 320** 恢复折叠、article 52.6、距离 1,248、溢出 0，`ev-004.open` 保持 true、`ev-005.open=false` | **通过** |
| m-05 展开摘要高度/内容 | `T17.m05-320-open-claim-summary-height-and-content`：320 展开首条主张后摘要高 **32px ≤36px**，可见文本仅「收起主张」（`summaryVisibleText==='收起主张'`），head/text `display:none`，collapse `display:flex`，不再重复状态/计数/主张文本；正文可见高 790.3px 且打开着的 `ev-004` body 可见（真值引文/`原文定位`/短哈希/来源/局限），article 高 824.3 = summary 32 + body 790.3 + 2；`T17.m05-close-claim-restores-320-summary-and-distance`：再次点击后 `open=false`、摘要恢复内容（`证据卡 2 / 复算值 0 / 主张文本`）、head/text 可见、collapse none、body 0、`ev-004.open` 仍 true、首动作距离恢复 **1,248px**、溢出 0；`scanTypo/scanSpacing/scanNesting('320-t17-m05-open')` 与 `contrast('t17-m05-open-320')` 通过 | **通过** |
| 640px 单列首动作观察（不改规格） | resize 到 640×900 时首决定动作距闸门顶 **2,000px**、单列 550px、主张展开正常、无溢出；按任务卡仅记录观察，不设 ≤1,280 约束、未改规格 | **仅记录** |
| 保留契约/安全/导出/回放/路由/双入口/对比度 | 7 阶段+HUMAN_GATE、三种人工动作、override 必填理由、open blocker 禁导出、导出三文件内容/独立哈希/seq/trace、回放一致、工作台拖宽 300–560、键盘/焦点陷阱、320 抽屉/跳转、四类路由（内置精确匹配/快速画像仅本地 CSV/其他科研问题离线不可用+P1/非科研礼貌拒答）、首屏双入口、T-13 字阶/间距/图标/锚点/红预算/去嵌套全部通过；对比度 **25** 个状态/视口 0 违规（最低 4.93:1，均既有禁用/覆盖标签）；红像素 1440 顶 0.42% / 闸门 0.66%、1366 顶 0.52%、320 顶 2.42%；0 外链/0 console/page/log error/0 浏览器存储写入 | **通过** |

### 16.3 实际验收命令与输出（`redteam/t-17e-final-rebuild` @ `0c14a11`）

```text
$ node tests/redteam/g1-findings-repro.mjs
{ "script": "tests/redteam/g1-findings-repro.mjs", "total": 15, "passed": 15, "failed": 0, "failedIds": [] }
退出码 0

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 337, "passed": 337, "failed": 0, "failedIds": [] } }
退出码 0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..178
# tests 178
# pass 178
# fail 0
退出码 0

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 117, "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": [] }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 117, "findings": [] }

$ node scripts/build.mjs
{ "ok": true, "out": ".../release/study-agent.html", "bytes": 579318,
  "sha256": "37dfbf2dd9d69e274d3a382234369829fd13d16e803b44f5a99cc90d0f4e6288" }
git show HEAD:release/study-agent.html | sha256sum
37dfbf2dd9d69e274d3a382234369829fd13d16e803b44f5a99cc90d0f4e6288  -
sha256sum release/study-agent.html
37dfbf2dd9d69e274d3a382234369829fd13d16e803b44f5a99cc90d0f4e6288  release/study-agent.html
# 与 main 0c14a11 一致；release/ src/ tests/unit/ design/ 无额外改动

$ node scripts/release_smoke.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "viewports": ["1440x900","1366x768","320x640"],
  "summary": { "total": 46, "passed": 46, "failed": 0 } }
退出码 0
```

- 对比度 25 个状态/视口 0 违规；新增 m-05 展开/320 折叠/resize/accept 状态无新增违规；0 外链/0 console error/0 存储。
- 截图/报告保存于本地 `private/g1-redteam/`（不入库）。

### 16.4 Findings 与结论（T-17E 最终重建）

- **本轮 findings**：**0 blocker / 0 major / 0 minor**；此前 RT-T15E-01 保持 closed/verified，T-17 过程中的 RT-T17E-01（`.gate-claim .nr-item` 第三层边框）已由最终实现修复并复验：ready 态四边框/圆角/阴影 0、层级 2；M-03 resize 与 m-05 摘要均已 verified。
- **红队侧结论**：main `0c14a11` 的最终三栏实现满足 T-17 最终验收卡与全部保留规则；重建后的 **337/337** 全绿、`g1-findings-repro` 15/15、Node 178/178、`check`/`privacy` 通过、release 579,318 B / SHA-256 `37dfbf2d…6288` 与 main 一致、`release_smoke` 46/46。**T-17 红队通过**（T-17 范围内无剩余 blocker/major/minor）。
- **替代口径**：本记录替代已丢失的 `98dda64`；交付分支为 `redteam/t-17e-final-rebuild`（基于 `0c14a11`），不沿用旧 `694b27e` 319 项作最终版本，不以旧内容覆盖最终实现。
- **口径不变**：**G1 Gate 尚未签核**（红队不签核 G1 Gate）；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；§14.5 的数据覆盖边界与无障碍人工走查未覆盖项仍然有效；自动对比度/Chrome 脚本通过不等于无障碍合规，测试全绿不等于用户可用或能拿第一。

## 17. T-18A 复验记录（闸门键盘/焦点收尾与移动抽屉 focus trap · `feat/t-18a-gate-polish` @ `9379c88` · PR #52）

> 日期：2026-12-18  
> 角色：红队与质量（独立于工程；只读规格/代码/产物；本轮只改 `tests/redteam/g1-ui-chrome.redteam.mjs` 与 `docs/qa/g1-runtime-report.md`，未改产品代码、`tests/unit/`、`design/`）  
> 分支：`redteam/t-18a-gate-polish`（从 `9379c8887879cb140481365a61d8f536e86ba325` 切出，并 cherry-pick T-17E 最终重建提交 `ed68f0591c2607d7141f7e16b00f5b0c8ac914e4` 纳入 337 项基线；本分支也承载 T-17E 重建内容）  
> 验收对象：PR #52 `feat/t-18a-gate-polish` @ `9379c88`；`release/study-agent.html` 588,191 bytes / SHA-256 `bc424cf2ed55088a0645c5564432d78c8aa188c48a8dd74cdad367bf7c027e64`（`git show 9379c88:release/study-agent.html | sha256sum` 一致，`build.mjs` 重建一致）。  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP，`file://` 打开 `release/study-agent.html`）。  
> 口径：**G1 Gate 尚未签核**（红队不签核 G1 Gate）；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动检查/Chrome 脚本通过不等于无障碍合规或用户可用。

### 17.1 工程反馈「旧红队 Chrome 脚本 285/290」异常核查

- **脚本确认**：工程所跑是 `main@0c14a11` 上的旧脚本 `tests/redteam/g1-ui-chrome.redteam.mjs`（**3163 行 / 290 项**，SHA-256 `c7ccad12a96dbe668c2ec729247fde302b47510d221cd4f7e0e69efadb31c442`），**不是**红队从 `0c14a11` 重建的 337 项版本（本分支纳入后扩至 **370 项**，同路径但内容/哈希不同）。
- **复现（真实 Chrome，只读旧脚本副本 + `--html` 指向两版 release）**：

```text
旧 290 脚本 @ main@0c14a11 vs main release(0c14a11) 37dfbf2d…6288：
  total 290 / passed 284 / failed 6
  failedIds:
    B.keyboard-gate-tab-enter-accept
    B.wg102-1366-compact-summary-112-first-finding-actions-visible
    B.wg102-1366-jump-offset-actual-sticky+8
    C.wg101-320-jump-fixed-bar-collapses-summary-offset8-title-actions-visible
    C.wg101-320-jump-summary-item-collapses-offset8-title-actions-visible
    T15.evidence-stream-finding-summary-default-collapsed-truth

旧 290 脚本 @ main@0c14a11 vs T-18A release(9379c88) bc424cf2…7e64：
  total 290 / passed 285 / failed 5
  failedIds:
    B.wg102-1366-compact-summary-112-first-finding-actions-visible
    B.wg102-1366-jump-offset-actual-sticky+8
    C.wg101-320-jump-fixed-bar-collapses-summary-offset8-title-actions-visible
    C.wg101-320-jump-summary-item-collapses-offset8-title-actions-visible
    T15.evidence-stream-finding-summary-default-collapsed-truth
```

- **结论**：工程反馈的 **285/290（main 基线 284/290）与 5 项失败完全复现**。5 项均位于旧脚本（`main@0c14a11` 版）**第 1829、1854、2100、2111、2965 行**，是 T-17A 三栏改造前的过期断言（仍假设决定动作/首个动作位于中栏 finding 流内、跳转后摘要折叠与偏移按旧两栏计算；T-17A 已把动作迁至右栏 `.gate-decision-item .f-actions`、并将 1440 左栏改为 4 主张默认折叠），**不是 T-18A 产品回归**。第 6 项 `B.keyboard-gate-tab-enter-accept` 在 main release 上失败，在 T-18A release 上通过，正是 T-18A 闸门键盘/焦点收尾修复带来的改善。
- **处置决定：本次同步更新，不另立任务**。T-17E 最终重建提交 `ed68f05`（将 main 290 项按 T-17 最终实现更新/重建为 337 项，且在 main 337/337）已 cherry-pick 进本分支；本次再在其上新增 33 项 T-18A 断言至 370 项，并全绿。**工程复验请运行本分支 `tests/redteam/g1-ui-chrome.redteam.mjs`（370 项），不要再用 main 上的旧 290 项脚本作为 T-18A 口径**；旧 290 脚本不应删除或弱化，保留在 main 作为历史基线。

### 17.2 T-18A 独立断言覆盖与实测（370 = 保留 337 + 新增 33）

- **断言结构**：保留 337 项旧断言不变（逐项核对 ID 全部存在且 PASS），新增 33 项 `T18.*`：桌面 1440（14 项）、移动 640/320（各 9 项）、断点 1023/1024（2 项）。新增断言不依赖产品源码字符串匹配，全部通过真实 Chrome/CDP 键盘/鼠标事件与 DOM/AX 实测。
- **实现位置（只读核对，未修改）**：动作 `aria-label` 与 `actionCtx` `src/ui/app.js:1272-1278`；`#gateText aria-describedby="gateHint"` 与 label/placeholder `src/ui/app.js:1284-1286`；动态提示 `updateGateConfirmState` `src/ui/app.js:3545-3560`；`trapTabKey`/`setDrawerTabOrder`/`syncDrawerAccessibility`/`focusInDrawer`/`restoreDrawerFocus` `src/ui/app.js:2065-2141`；`openMobileDrawer`/`closeMobileDrawers` `src/ui/app.js:2160-2191`；`closeGateForm`/`focusGateNext` `src/ui/app.js:2737-2774`；finding 头重渲染后焦点保持 `src/ui/app.js:3230-3243`；keydown Tab/Esc `src/ui/app.js:3462-3488`；抽屉/遮罩监听 `src/ui/app.js:3508-3516`；`#btnSideClose` `src/ui/template.html:23`、☰ `aria-expanded/aria-controls` `src/ui/template.html:41`、`.side-close` 桌面隐藏/≤1023 显示 `src/ui/styles.css:76,834`。

| 验收项 | 独立实测（Redteam，真实 Chrome/CDP） | 结果 |
|---|---|---|
| 1440 闸门 Tab 顺序与焦点可见 | `T18.desktop-1440-gate-tab-order-heads-then-actions-visible`：收起首条 `fnd-003` 展开体后从 finding 头起真实 Tab 10 次，落点依次为头 `fnd-004 → fnd-005 → fnd-001 → fnd-002`，再为 `accept/rewrite/ignore@fnd-003`、`accept/rewrite/ignore@fnd-004`；全部在 `#gateCard` 内、`rect>0`、位于视口内、`outline: solid ≥2px`；`finding-head` 键盘 Enter 展开/收起保持焦点且 `aria-expanded`/`aria-controls="fb-<id>"` 与 body 同步（`T18.desktop-1440-finding-head-enter-toggle-focus-retained`）；1440 空态初始 Tab 落 `btnNew`，移动端初始 Tab 落 `btnMobileAgents` | **通过** |
| 闸门 9 个动作 aria-label 精确唯一 + AX 名称 | `T18.desktop-1440-gate-actions-labels-order-unique` + `T18.desktop-1440-gate-action-ax-names-match-context`：顺序与 truth 一致（`fnd-003/004/005` 各 `accept/rewrite/ignore`），9 个标签精确为 `接受修改：过度推断（clm-011）`、`手动改写：过度推断（clm-011）`、`带理由忽略：过度推断（clm-011）`、`接受修改：过度推断（clm-012）`、…、`接受修改：无依据（clm-012）`、`手动改写：无依据（clm-012）`、`带理由忽略：无依据（clm-012）`，`new Set=9` 唯一；可见文本保持「接受修改/手动改写/带理由忽略」；CDP `Accessibility.getPartialAXTree` 9/9 为 `role=button`、计算名称与 `aria-label` 完全一致 | **通过** |
| `#gateText` 的 aria-describedby 与忽略/改写表单 | `T18.desktop-1440-ignore-form-focus-aria-describedby-guard` / `T18.desktop-1440-rewrite-form-aria-cancel-returns-trigger` / `T18.desktop-1440-ignore-form-tab-order-esc-returns-trigger`：打开后焦点入 `#gateText`；`aria-describedby="gateHint"`；AX 计算名=可见 label（忽略/改写各自文案），AX description=当前动态 hint——空值时忽略 `内容不能为空：请填写忽略理由后确认。`、改写 `内容不能为空：请输入改写后的主张文本。`，非空后分别切为 `理由不能为空；人工覆盖不等同于系统通过。` / `保存后将按人工文本修订草稿并写入运行轨迹。`；空格理由仍禁用、非空启用；Tab 依次「取消 → 确认」；Esc（含焦点在确认按钮上）与 Tab→取消→Enter 均关闭表单，焦点精确返回原触发按钮（`ignore`/`rewrite` + `fnd-003`），finding/decision 仍为 open 且无 record | **通过** |
| 连续 accept 焦点落到下一条开放 blocker 或定稿导出 | 1440 三项 `T18.desktop-1440-accept-first-focus-next-open-blocker` / `-second-` / `-last-focus-finalize-export`，以及 640/320 `T18.{w}-gate-accept-chain-focus-next-then-finalize-export`：逐次 Enter 接受后 `fnd-003→resolved` 焦点至 `accept@fnd-004`（下一条展开且可见）、`fnd-004→resolved` 焦点至 `accept@fnd-005`、`fnd-005→resolved` 焦点至 `#finalizeCard [data-export="finalize"]`（文本「查看导出清单」，在视口内）；状态 chip `可定稿 · 阻断已解除`，open blocker 0、开放动作按钮 0，toast `人工闸门已完成：阻断项已全部处理`，溢出 0。截图/导出回归：1440 对该按钮 Enter 打开导出弹窗，三文件 `research-dossier.md`/`run-bundle.json`/`trace.jsonl` 与 `data-download` 齐全，Esc 关闭后焦点回到 `#finalizeCard [data-export]`（`T18.desktop-1440-finalize-export-enter-open-esc-focus-back`） | **通过** |
| 移动工作台/侧栏抽屉 focus trap 与完整循环 | 640/320 `T18.{w}-workbench-drawer-open-focus-trap-attrs`、`T18.{w}-sidebar-drawer-open-focus-trap-attrs`：初始 ☰ `aria-expanded=false`/`aria-controls=sidebar`/label `打开 Agent 列表与导航`；Enter 打开工作台→焦点 `#btnWbClose`（在抽屉内，`aria-label=收起工作台`），`#btnWbToggle aria-expanded=true`；打开侧栏→焦点 `#btnSideClose`（在侧栏内），☰ `aria-expanded=true`/label `关闭 Agent 列表与导航`/controls 保持 `sidebar`；遮罩 `.show` 可见并铺满视口；抽屉宽度 640/320 分别 370/294.39（工作台）、286/268.8（侧栏）在视口内；trap 全量验证：工作台 26 个可聚焦元素（Shift+Tab 从首个回绕到 idx25，再正向 27 次依次 `(k+i)%26` 全在抽屉内），侧栏 2 个元素 `btnSideClose, btnNew` 循环回绕；抽屉内 Enter 切 tab 后焦点保持 `wbtab-evidence` / `wbtab-gate`（`T18.{w}-workbench-drawer-tab-switch-focus-inside`） | **通过** |
| Esc / 关闭按钮 / 遮罩关闭与焦点返回、关闭移出 Tab 顺序 | 640/320 `T18.{w}-workbench-esc-close-focus-return-no-tab-leak` / `-workbench-closebtn-scrim-close-focus-return` / `-sidebar-esc-close-focus-return-no-tab-leak` / `-sidebar-closebtn-scrim-close-focus-return`：Esc、关闭按钮 Enter、CDP 真实鼠标点击遮罩（`elementFromPoint` 命中 `#scrim`：工作台 640/320 均 `(2,320)`，侧栏 `(286,320)`/`(270,320)`）三种关闭均生效；关闭后焦点回 `#btnWbToggle` / `#btnMobileAgents`，`aria-expanded`/label/controls 同步复位，遮罩隐藏；关闭抽屉内全部候选可聚焦元素（含 `wbResizer`、tabs、panel 内 summary/button）`tabIndex=-1`；关闭后 12 次 Tab（移动工作台/侧栏）无任何落点在抽屉内，finding 头重渲染后仍全部 `-1`；整条 accept 链触发 `renderAll` 后抽屉仍全部 `-1`。桌面 1440 `T18.desktop-1440-workbench-focus-return-closed-tab-index`：初始 `btnNew tabIndex=0`、工作台关闭 `btnWbClose/resizer=-1` 且 `display:none`；打开后 `btnWbClose/resizer=0` 宽度 ≥300；关闭按钮 Enter 后焦点回 `#btnWbToggle`、`aria-expanded=false`、12 次 Tab 不进入工作台 | **通过** |
| 移动断点 1023 / 1024 | `T18.breakpoint-1023-mobile-drawer-contract`：1023 时 ☰ 与 `#btnSideClose` 可见、关闭态侧栏 `btnNew/btnSideClose tabIndex=-1`、首个 Tab 落 ☰；Enter 开侧栏焦点 `btnSideClose`，Tab 到 `btnNew`（trap 内），Esc 关闭焦点回 ☰ 且 `-1`。`T18.breakpoint-1024-desktop-sidebar-tabbable`：1024 时 ☰ 与 `btnSideClose display:none`、侧栏布局可见且首个 Tab 落 `btnNew`（`tabIndex=0`），工作台关闭 `btnWbClose=-1`、无遮罩、溢出 0 | **通过** |
| gate/契约/导出/回放/路由/双入口/T-13/320/对比度无回归 | 保留的 337 项全部 PASS：7 阶段 + HUMAN_GATE、三种人工动作与 override 必填理由、open blocker 禁定稿/导出、真实导出三文件内容/独立哈希/seq/trace、回放一致、工作台拖宽 300–560、四类运行前路由与首屏双入口、快速画像、T-13 字阶/间距/图标/锚点/红预算/去嵌套、T-17E 三栏/320 距离/4 主张折叠/resize/m-05、25 个状态对比度 0 违规；末尾 `F.zero-console-errors` / `F.zero-external-requests` / `F.no-browser-storage-or-cookie-writes` 全部通过 | **通过** |

### 17.3 实际验收命令与输出（`redteam/t-18a-gate-polish` @ 基线 `9379c88` + 本分支 T-18A 更新）

```text
$ node tests/redteam/g1-findings-repro.mjs
{ "script": "tests/redteam/g1-findings-repro.mjs", "total": 15, "passed": 15, "failed": 0, "failedIds": [] }
退出码 0

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 370, "passed": 370, "failed": 0, "failedIds": [] } }
退出码 0
# 370 = 保留重建基线 337 项全数 PASS + 新增 T18.* 33 项 PASS

$ node --test tests/unit/*.test.js tests/redteam/*.test.js
1..182
# tests 182
# pass 182
# fail 0
退出码 0
# 178 基线 + T-18A 新增 4 项单测

$ node scripts/release_smoke.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "viewports": ["1440x900", "1366x768", "320x640"],
  "summary": { "total": 48, "passed": 48, "failed": 0 } }
退出码 0

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 119, "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": [] }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 119, "findings": [] }

$ sha256sum release/study-agent.html && stat -c '%s' release/study-agent.html
bc424cf2ed55088a0645c5564432d78c8aa188c48a8dd74cdad367bf7c027e64  release/study-agent.html
588191

$ node scripts/build.mjs --out /tmp/t18a-build-check.html
{ "ok": true, "bytes": 588191,
  "sha256": "bc424cf2ed55088a0645c5564432d78c8aa188c48a8dd74cdad367bf7c027e64" }
$ git show 9379c88:release/study-agent.html | sha256sum
bc424cf2ed55088a0645c5564432d78c8aa188c48a8dd74cdad367bf7c027e64  -

# 旧 290 项脚本异常对照（见 §17.1）
main@0c14a11 旧 290 脚本 vs main release：284/290（6 fail）
main@0c14a11 旧 290 脚本 vs T-18A release：285/290（5 fail，均为 T-17A 过期断言）
```

- 本分支仅改 `tests/redteam/g1-ui-chrome.redteam.mjs` 与 `docs/qa/g1-runtime-report.md`（相对 `9379c88`）；`src/`、`scripts/`、`tests/unit/`、`design/`、`release/` 均未修改。T-17E 重建提交 `ed68f05` 已在本分支内（仅改同两文件）。
- 截图/JSON 报告保存于本地 `private/g1-redteam/`（不入库）。

### 17.4 Findings 与结论（T-18A）

- **本轮 findings**：**0 blocker / 0 major / 0 minor（无 P0/P1）**。T-18A 验收清单各项均通过真实 Chrome/CDP 独立复验；gate/契约/导出/回放/路由/双入口/T-13/320/对比度均无回归。
- **非阻断观察（不计入 findings，供后续参考）**：`src/ui/app.js:1272-1278` 的动作 `actionCtx` 为「类别（主张 ID）」，未包含 finding ID；当前内置语料 3 个开放 blocker 的 9 个标签唯一（`fnd-004`/`fnd-005` 同属 `clm-012` 但类别分别为「过度推断」「无依据」）。若未来数据出现同一主张、同一类别的多个开放 blocker，`aria-label` 可能重复；建议届时追加 finding ID 以保证可访问名称唯一。
- **红队侧结论**：T-18A 分支满足任务卡验收项与 T-17E/T-15E/T-13 保留规则，**T-18A 红队复验通过**；旧 290 项脚本异常属版本不一致，已在本次同步更新，无需另立任务。
- **口径不变**：**G1 Gate 尚未签核**（红队不签核 G1 Gate）；不要求真人测试、也未进行读屏器人工走查；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动对比度/Chrome 脚本通过不等于无障碍合规，测试全绿不等于用户可用或能拿第一。

## 18. T-18B 复验记录（研究档案输出升级：内联 SVG 图表 / 验证摘要 / 证据来源表 · `feat/t-18b-dossier-export` @ `761cf36` · PR #54）

> 日期：2026-12-18  
> 角色：红队与质量（独立于工程；只读规格/代码/产物；本轮只改 `tests/redteam/` 与 `docs/qa/`，未修改产品代码、`tests/unit/`、`design/`、`release/`）  
> 分支：`redteam/t-18b-dossier`（从 PR #54 head `761cf36a274e3f34aa6fb308eea2fdb7d115311f` 切出；基线 main `0ec0a16c4f5935143cdf628f7c3b8ee9d26a5a63`）  
> 验收对象：`release/study-agent.html` **617,437 bytes / SHA-256 `bccd04d599580a5e2505f0165956c87f8c8641a9d54d0c5b584cf185fde804dd`**（`build.mjs` 重建与 `761cf36` 提交一致）  
> 环境：Linux；Node `v22.23.4`；真实 Chrome `157.0.8103.38`（headless + CDP，`file://` 打开 `release/study-agent.html`）。  
> 口径：**G1 Gate 尚未签核**；T-12A 为内部模拟走查（非真人）；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动检查/脚本全绿不等于用户可用或无障碍合规。

### 18.1 断言结构与独立复验方法

- 保留旧 **370 项**断言全部不删弱（逐项核对旧 ID 370/370 存在且 PASS），新增 **9 项 `T18B.*`**：浏览器下载导出 4 项 + Node 固定时钟/反写死/人工决定 4 项 + 工作台档案产物详情 1 项；共 **379 项**。
- 所有图表计算均由红队脚本独立实现（自读 `src/data/uci-student-performance/student-mat.csv` 解析分号 CSV、独立算 Pearson r / 均值 / 中位数 / 样本量，不调用产品 `dossier-content.js` 的数值）；SVG 同时核对文本数值与条形宽度比例（`<rect height="14">` 宽度与数值成比例）。
- 确定性用 Node 固定时钟 `2026-12-18T00:00:00.000Z` 两次独立运行并自行计算 SHA-256/字节数；同时用脚本内既有独立 `artifactHash`（canonical JSON + FNV-1a 64）逐产物复算。

### 18.2 T-18B 要求逐项实测

| 要求 | 独立实测（Redteam） | 结果 |
|---|---|---|
| 图表独立复算（真实 UCI CSV 395 行 → SVG 一致） | `T18B.browser-export-charts-truth-csv-recompute` + Node 固定时钟/反写死：CSV 395 行，SHA-256 `e47f9ee225e1ee6e69b7564e6dac7123e80b8486677fe111f351964cef5dec80`。相关图 15 行（除 G3 外全部数值列）：独立算得 `G2 r=0.9048679892693007 (n=395)` → SVG `r = 0.905 · n=395`；`G1 r=0.8014679320174155` → `0.801`；`failures r=-0.3604149404616501` → `-0.360`；15 行顺序按 `|r|` 降序（并列按名称）、`bundle.charts` 行值与独立计算误差 `<1e-9`、SVG 文本与条形宽度比例一致（误差 ≤0.002）。分组均值图 14 行（7 变量 ×2 组，含 `higher:yes mean=10.608 n=375`、`higher:no mean=6.8 n=20`、`school:GP 10.49/n=349` 等）：逐行独立复算 `n/均值/中位数` 一致、SVG `x.yy · n=N` 与 `变量:组` 标签齐、`axisMax=20` 且条形宽度比例一致。两图元数据 `dataCategory/category=real_public`、`sampleSize/n=395`、`missingStrategy=pairwise_complete`、`source` 含 `Cortez, P. (2008). Student Performance … UCI Machine Learning Repository. DOI: 10.24432/C5TG7T…`（无 URL）、`license=CC-BY-4.0`、`datasetPath=src/data/uci-student-performance/student-mat.csv`、`datasetSha256` 与 CSV 一致；SVG `<svg viewBox="0 0 760 …">`、`<title>`、`<desc>`、`role="img"`、`样本量 n = 395 · G3 均值 = 10.42 · 缺失处理：pairwise_complete`、`许可：CC-BY-4.0（CC BY 4.0）`、数据文件与 SHA-256 前 12 位；SVG 无 `<script>/<foreignObject>/<image>/<use>/<iframe>/@font-face/@import/url(/http(s):///Math.random/Date.now/事件属性/javascript:/href`；SVG 与图表 `data.rows` 无 `ev-004/ev-005/demo_corpus/演示语料/合成演示文本/非真实文献`；Markdown §10 原样内联两幅 SVG、标题/元数据/来源/许可且无 demo 证据内容。**反写死**：G3 全部 +5 后 `higher:yes` 均值精确 `10.608→15.608` 且新 SVG 含 `15.61 · n=375`、不含旧 `10.61 · n=375`，相关 r 独立重算仍一致；截取前 100 行后两图 `sampleSize=100`、SVG 含 `n = 100`、无 `n = 395`、G3 均值 `11.49` 与独立计算一致 | **通过** |
| 确定性（固定时钟双次导出哈希一致；SVG 无外链/脚本/随机） | `T18B.node-fixed-clock-double-export-hashes-engineering-match`：固定时钟两次运行 `markdown` 逐字一致、`JSON.stringify(bundle,null,2)+'\n'` 逐字一致、charts/verificationSummary/evidenceSources 深相等、SVG 两次一致。**独立复算哈希与工程对照值完全一致**：dossier **47810 B / SHA-256 `1820cdd3e6310bcc24dfbbf657088798d0a4f1a51808a061e5642ca7f42a0d84`**；run-bundle **316947 B / SHA-256 `7e11273e0b953be8e8c47058ec783cba5b2a41baa2c0b298e3dd9829b883fd5d`**；`art-dossier-v1` 产物哈希 **`fnv1a64:234503a14f7c39b1`**；12 个产物独立 `artifactHash` 全部与 `artifact.hash` 及 `bundle.hashes.outputs[id]` 一致；`dossier.payload.charts/evidenceSources/verificationSummary` 与 bundle 顶层三字段一致；SVG 确定性且无外链/脚本/随机 | **通过** |
| 验证摘要与真实运行结果一致、不硬编码 | `T18B.browser-export-verification-summary-truth`（浏览器 A 流程：override 1 + accept_fix 1 + edit 1）：`bundle.verificationSummary === dossier.payload.verificationSummary`；独立从 `bundle.evidence/claims/findings/decisions/artifacts` 重算计数逐项一致——证据 5（real_public 3 / demo_corpus 2）、主张 12（supported 9 / weak 2 / needs_evidence 1 等）、审稿发现 5（blocker 3 / major 2 / minor 0、open 2 / resolved 2 / overridden 1）、人工决定 3（accept_fix 1 / edit 1 / override 1）；`verificationLevel=L0–L2`、`L0–L2 确定性校验 + 同环境回放`、`未做 L3/L4`、`l3l4=not_done`；`checks.session/claims/provenance/analysis` 均 `pass`；`replay.status=consistent`、`mode=same_environment`、`comparedThrough=pre_finalize`、`comparedArtifacts=11 (=artifacts-1)`、`comparedEvents=54`、`comparedClaims=12`、`comparedFindings=5`、`comparedDecisions=3`、`differences=[]`；Markdown §11 逐行一致且无「L3 已做/通过」。`T18B.node-verification-summary-override-flow`：全部 override 流程（3 条）→ `overridden 3 / resolved 0 / open 2`、`override 3 / accept_fix 0`，Markdown 含 `overridden 3`/`override 3` 且不含 `accept_fix 3`/`resolved 3`，图表与默认流程完全一致。固定时钟默认流程：`resolved 3 / overridden 0 / open 2 / accept_fix 3`；G3+5 与 N=100 变体摘要均按各自 bundle 独立重算一致且 replay `consistent` | **通过** |
| 证据来源表与证据模型一致 | `T18B.browser-export-evidence-source-table-truth`：`bundle.evidenceSources === dossier.payload.evidenceSources`，5 条顺序 `ev-004,ev-005,ev-001,ev-002,ev-003`；每条与 `bundle.evidence[i]` 及 Node 真值证据模型 `truthCards[id]` 逐字段（id/title/authors/year/category/source/quote/sourceLocator/sourceHash/sourceHashAlgorithm/sourceHashTarget/quoteType/license/relevance/limitations）一致；`categoryLabel` 正确（2 条 `演示语料`、3 条 `真实公开数据/文献`）；引文/定位/哈希（64 位十六进制、算法 `sha-256`）/局限齐全且非空；demo 来源含「演示语料」、局限含「合成/演示」；real 来源含 `UCI/Student Performance`、许可含 `CC BY 4.0`。Markdown §12 表头含 `ID/类别/引文（quote）/来源（citation）/原文定位/哈希/许可/局限`，`| ev-… |` 数据行 5 行，id/类别标签与代码/来源定位/哈希/局限/引文片段逐条出现 | **通过** |
| 契约与回归（contracts 未改、既有字段/第 1–9 节不变、gate/路由/双入口/回放无回归） | `T18B.browser-export-existing-fields-sections-contracts` + `T18B.node-fixed-clock-sections-1-9-contracts-unchanged`：`docs/contracts.md` 在 `0ec0a16..761cf36` 无 diff，SHA-256 `cb251ad7d88dcc2e748a5ef210b98900018b4554e730175f15ee0da005f54f6c` 与 main 一致；固定时钟 Markdown 的第 1–9 节（切到 §10 前、仅把第 9 节独占的 `art-dossier-v1` 哈希行归一化）SHA-256 `f67a041f13f56ff3f275c2d07af17f67943d1678b3e8eb8665170fc97ba5cc30` **与 main `0ec0a16` 基线完全一致**；对照 main 基线仅 §9 `- 产物 art-dossier-v1：fnv1a64:…` 行由 `565425c920062089` 更新为 `234503a14f7c39b1`（扩展 payload 必然变化，属预期）；bundle 旧 14 个顶层字段保留 + 新 3 字段 `charts/evidenceSources/verificationSummary`（共 17）、`mission/evidence/claims/findings/decisions/limitations/provenance` 与 main 基线逐字节一致、仅 `session/events/checkpoints` 中 seq55 dossier 哈希条目与 dossier 产物 payload/hash 变化；12 个产物 id 顺序不变；Markdown 12 节标题齐全且 §9 < §10 < §11 < §12；无「研枢/占位」；旧 370 项断言（含 gate/路由/双入口/回放/导出/320/对比度/T-13/T-17/T-18A）全部保持 PASS；`T18B.browser-workbench-dossier-detail-describes-charts-summary-sources`：工作台档案产物详情包含 `2 幅内联 SVG 图表`、`验证摘要（L0–L2）`、`证据来源表` | **通过** |

### 18.3 实际验收命令与输出（`redteam/t-18b-dossier` @ PR #54 `761cf36`）

```text
$ node tests/redteam/g1-findings-repro.mjs
{ "script": "tests/redteam/g1-findings-repro.mjs", "total": 15, "passed": 15, "failed": 0, "failedIds": [] }
退出码 0

$ node tests/redteam/g1-ui-chrome.redteam.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "summary": { "total": 379, "passed": 379, "failed": 0, "failedIds": [] } }
退出码 0
# 379 = 旧 370 项全数保留且 PASS + 新增 9 项 T18B.* PASS

$ node --test tests/unit/*.test.js tests/redteam/*.test.js
1..188
# tests 188
# pass 188
# fail 0
退出码 0
# 182 基线 + T-18B 新增 6 项单测

$ node scripts/release_smoke.mjs
{ "ok": true, "chrome": "Chrome/157.0.8103.38",
  "viewports": ["1440x900", "1366x768", "320x640"],
  "summary": { "total": 48, "passed": 48, "failed": 0 } }
退出码 0

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 123, "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": [] }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 123, "findings": [] }

$ sha256sum release/study-agent.html && stat -c '%s' release/study-agent.html
bccd04d599580a5e2505f0165956c87f8c8641a9d54d0c5b584cf185fde804dd  release/study-agent.html
617437

$ node scripts/build.mjs --out /tmp/t18b-build-check.html
{ "ok": true, "bytes": 617437,
  "sha256": "bccd04d599580a5e2505f0165956c87f8c8641a9d54d0c5b584cf185fde804dd" }
# 与 PR #54 提交 761cf36 一致；红队分支仅新增/修改 tests/redteam/ 与 docs/qa/

# 固定时钟哈希独立复算（Node，clock=2026-12-18T00:00:00.000Z）
dossier:     47810 bytes  sha256 1820cdd3e6310bcc24dfbbf657088798d0a4f1a51808a061e5642ca7f42a0d84
run-bundle:  316947 bytes sha256 7e11273e0b953be8e8c47058ec783cba5b2a41baa2c0b298e3dd9829b883fd5d
art-dossier-v1: fnv1a64:234503a14f7c39b1
# 与工程提供的对照值逐项一致，无 P0 哈希不符
```

- 说明：旧 370 项中本就有导出哈希/内容断言均采用独立复算（非硬编码产品哈希），因此 T-18B 变更下 **0 项旧断言失败**；未用旧断言顶替、未删弱，新增 9 项更强的 T-18B 断言。产物报告/截图在本地 `private/`（不入库）。
- 与 main `0ec0a16` 的导出基线对比（同一固定时钟与默认决定）：`renderDossierMarkdown` 仅追加 §10–§12；第 1–9 节除 `art-dossier-v1` 哈希行外逐字不变；`bundle` 旧字段中 `mission/evidence/claims/findings/decisions/limitations/provenance` 逐字节一致，`session/events/checkpoints` 仅 dossier 哈希条目变化。

### 18.4 Findings 与结论（T-18B）

- **本轮 findings：0 blocker / 0 major / 0 minor（无 P0/P1）**；工程提供的三个固定时钟哈希与红队独立复算完全一致；全部 T-18B 验收项通过，gate/路由/双入口/回放/导出/320/对比度无回归。
- **非阻断观察（不计入 findings）**：
  1. 导出弹窗「技术详情」仍列旧 RunBundle 字段清单 `mission/session/events/artifacts/evidence/claims/findings/decisions/hashes/limitations`（`src/ui/app.js:2657`），未列出新增顶层 `charts/evidenceSources/verificationSummary`；工作台档案产物详情已更新（`src/ui/app.js:1588`）。属技术说明文案滞后，不影响 bundle/文件数据与导出契约。
  2. 空数据/极小分组题目（N=100 时 `school` 只有 `GP` 一组）分组图只渲染实际存在的组，属数据驱动行为；未伪造缺失组，符合「不补造」要求。
- **红队侧结论**：T-18B 实现满足 PR #54 验收要求，**T-18B 红队复验通过**。
- **口径不变**：**G1 Gate 尚未签核**；未要求/未做真人测试与读屏器人工走查；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；脚本全绿不等于用户可用或无障碍合规。

## 19. T-18C 内部自测（非真人测试 · 同一 head `761cf36`）

> 日期：2026-12-18  
> 性质：**内部自测（非真人测试）**；完整报告见 [`docs/qa/t18c-internal-selftest.md`](t18c-internal-selftest.md)。  
> 脚本：`tests/redteam/t18c-internal-selftest.mjs`（真实 Chrome/CDP，支持 `CHROME_BIN` 指向 Edge）。

- **Chrome 157.0.8103.38**：12 个 case（1440×900、1366×768、640×640、320×640 × 100%/125%/150%，CDP 模拟页面缩放 CSS 视口 + DPR）全部执行。**核心项 12/12 通过**：0 外链（静态属性 0，每 case 仅 1 个 file:// 请求）、0 console/page/log 错误、无存储写入/键/cookie、对比度 48 次扫描 0 违规（最低 4.93:1）、四态横向溢出 0、键盘主流程（Tab→Enter 启动、Enter 接受 3 blocker、定稿导出、Enter 弹窗、弹窗内 Tab 到 Markdown 下载并真实下载 47,715 B 含 §10–§12、Esc 返回定稿导出）全部完成。
- **发现 1 项 P1（C1，非 T-18B 引入）**：150% 缩放下 CSS 高 427px（`640×640@150%` 与 `320×640@150%`）时，关闭的离屏 `#sidebar` 因 `overflow-y:auto` 且 `scrollHeight 490/506 > clientHeight 427` 成为可聚焦滚动区，首个 Tab 落到离屏 `aside#sidebar`（`tabIndex=-1`）而非 ☰，违反 T-18A「关闭抽屉移出 Tab 顺序」与焦点可见要求；位置 `src/ui/template.html:16`、`src/ui/styles.css:67-71,829-833`、`src/ui/app.js:2082-2097,2099-2111`；复现与建议见 `docs/qa/t18c-internal-selftest.md` §4.1。
- **1 项 minor 观察（C2，非 P0/P1）**：`320×640@125%/150%`（CSS 256×512 / 213×427）导出弹窗底部 4 个按钮初始在视口外，需弹窗内滚动（`overflow-y:auto`）；键盘 Tab 可将焦点滚入视口并完成下载，功能不丢。详见 `docs/qa/t18c-internal-selftest.md` §4.2。
- **Microsoft Edge：不可用，未运行、未编造**；已记录 `command -v/ls/find/dpkg/apt-cache` 探针实际输出与安装后同脚本复现步骤（`CHROME_BIN=/path/to/msedge node tests/redteam/t18c-internal-selftest.mjs --report private/t18c/edge-report.json`）。
- **口径不变**：**G1 Gate 尚未签核**；**内部自测（非真人测试）**不能写成用户可用/无障碍合规；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**。

## 20. T-18B 最终复验（PR #54 head `d1dde7a` · C1/C2 修正记录）

> 日期：2026-12-18  
> 角色：红队与质量（独立于工程；只读核对；本轮只改 `tests/redteam/` 与 `docs/qa/`，未修改产品代码、`tests/unit/`、`design/`、`release/`）  
> 分支：`redteam/t-18b-dossier-final`（从 PR #54 head `d1dde7ae0488d95df85d0e2bbc3f20db4d498393` 切出；相对 `d1dde7a` 仅改红队文件，含上一轮红队修订）  
> 验收对象：`release/study-agent.html` **618,219 bytes / SHA-256 `ef69d8059f7ca098722e7facf37e880641e33d4c45c1649b22bc3e4d59daf707`**（`git show d1dde7a:release/study-agent.html` 与 `build.mjs` 重建一致）；`docs/contracts.md` 仍为 `cb251ad7…f6c`，相对 `0ec0a16` 无改动。  
> 口径：**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；T-18C 为内部自测（非真人测试）。

### 20.1 工程修正核对（只读）

- `636c8f3 fix(t-18c): 关闭态离屏抽屉移出 Tab 焦点并补齐导出弹窗技术详情字段`：`src/ui/app.js:2082-2098` `setDrawerTabOrder` 对容器设置/移除 `inert` 并将容器自身纳入 `tabindex` 管理；`src/ui/app.js:2657-2664` 导出弹窗技术详情补 `charts/verificationSummary/evidenceSources` 与字段清单；新增 `tests/unit/t18c-closed-drawer-focus.test.js`（3 项）与 `scripts/release_smoke.mjs` C1 测试。
- `d1dde7a fix(t-18c): 320 缩放导出弹窗内容区滚动且底部按钮初始可见`：`src/ui/app.js:2627-2668` 导出弹窗拆 `.modal-body`（可滚动内容区）+ 固定 `.modal-foot`；`src/ui/styles.css:700-703` `#exportModal .modal{display:flex;flex-direction:column;overflow:hidden}` / `.modal-body{flex:1 1 auto;min-height:0;overflow-y:auto}` / `.modal-foot{flex:none;margin-top:8px}`；`scripts/release_smoke.mjs` 新增 C2 测试。
- 红队 379 项脚本的 release 体积/哈希断言已更新到 `618219` / `ef69d805…f707`（`T18B.browser-export-existing-fields-sections-contracts` 内 `releaseOk=true`）；T-18B 固定时钟 dossier `47810 / 1820cdd3…0d84`、run-bundle `316947 / 7e11273e…3d5d`、`art-dossier-v1` `fnv1a64:234503a14f7c39b1` 及 CSV 独立复算/验证摘要/证据来源表断言继续全部通过（9/9 `T18B.*` PASS）。

### 20.2 最终实测结果

| 项 | 实测（`d1dde7a`，真实 Chrome 157.0.8103.38 / Node 22.23.4） | 结果 |
|---|---|---|
| **C1 关闭验证** | `t18c-internal-selftest.mjs` 12/12、退出码 0：`640×640@150%`（CSS 427×427，sidebar `inert=true`、`tabIndex=-1`、`scrollHeight 490 > clientHeight 427`）首 Tab=`btnMobileAgents`（`closedDrawerNotInTabOrder=true`，5 次 Tab 到演示）；`320×640@150%`（CSS 213×427，`inert=true`、`tabIndex=-1`、`scrollHeight 506 > 427`）首 Tab=`btnMobileAgents`（`closedDrawerNotInTabOrder=true`，5 次 Tab）；12/12 case 均 true；T-18A 抽屉打开/关闭/焦点返回/断点既有断言仍 PASS | **C1 已关闭（verified）** |
| **C2 关闭验证** | `320×640@125%`（CSS 256×512）：modal 高 450.5、`overflowY=hidden`、`scrollOverflow=0`，`.modal-body` `scrollH 418 > clientH 256`（`overflow-y:auto`），底部 4 按钮 y `307.5..468.3` 全在视口 512 内；`320×640@150%`（CSS 213×427）：modal 高 375.75、`.modal-body` `scrollH 475 > clientH 181`，4 按钮 y `227.6..388.4` 全在视口 427 内；12/12 case `modalButtonsInView=true`，键盘 Tab 可达 Markdown 并下载 47,715 B | **C2 已关闭（verified）** |
| **T-18C 内部自测** | `node tests/redteam/t18c-internal-selftest.mjs`：**12/12 PASS、退出码 0**；0 外链（每 case 仅 1 个 `file://` 请求）、0 console/page/log 错误、无存储写入/键/cookie、对比度 48 次扫描 0 违规（最低 4.93:1，320@150 为 5.19:1）、四态横向溢出 0、键盘主流程 12/12；Edge 未运行限制保留（见 `docs/qa/t18c-internal-selftest.md` §1） | **通过（非真人测试）** |
| **379 项 Chrome 套件** | `node tests/redteam/g1-ui-chrome.redteam.mjs`：**378/379**，`T18B.*` 9/9 PASS、旧 369/370 PASS；唯一失败 **`C.wg107-320-new-research-close-focus-return`**（`{"newFocusReturn":""}`，期望 `btnNew`，实际 `body`）→ **新 P1 finding F1（§20.3）**；未删弱/未改该断言 | **未全绿（1 P1）** |
| **Node / smoke / check / build** | `node --test tests/unit/*.test.js tests/redteam/*.test.js` **191/191**；`g1-findings-repro.mjs` **15/15**；`release_smoke.mjs` **50/50**；`check.mjs`/`privacy_scan.mjs` 通过（filesScanned 124，0 命中）；`build.mjs` 重建 **618,219 B / `ef69d805…f707`** 与 `d1dde7a` 一致；`contracts.md` 未改 | **通过** |

### 20.3 新 finding F1（P1 / major，开放，阻塞合并）：移动侧栏打开「新建研究」弹窗后关闭，焦点丢失到 `body`

- **文件与行号（`d1dde7a`）**：`src/ui/app.js:2860-2873`（`openNewModal`，第 2863 行 `view.mobileAgentsOpen = false; syncLayout()` 关闭侧栏并置 `inert`）；`src/ui/app.js:2896-2921`（`closeNewModal`，2917 行仍选择 `trigger`=`#btnNew`，2920 行 `target.focus()` 对 `inert` 内元素失败且无回退）；`src/ui/app.js:2082-2098`（`setDrawerTabOrder` C1 `inert` 实现）。
- **期望**：关闭新建研究弹窗（取消/Esc/关闭按钮）后焦点返回**可见且可聚焦**入口：`#btnMobileAgents`（☰，推荐）或重新打开侧栏并聚焦 `#btnNew`；不得停在 `body` 或 `inert`/离屏控件。
- **实际/复现**：`320×640@100%` 打开 `release/study-agent.html`（`d1dde7a`）→ 点 ☰ 打开侧栏（焦点 `btnSideClose`，`inert=false`）→ 点 `#btnNew` 打开弹窗（`newQuestion` 获焦，侧栏自动关闭 `sideOpen=false, inert=true, btnNewTabIndex=-1`）→ 点 `#newCancel` 或按 Esc → `document.activeElement` 为 `BODY`（`id=""`）。自动复现：`node tests/redteam/g1-ui-chrome.redteam.mjs` → 378/379，失败 `C.wg107-320-new-research-close-focus-return`（该断言在 `761cf36` 通过）。`t18c-internal-selftest.mjs` 12 个缩放/主流程 case 未含新建研究弹窗，故 12/12 不能覆盖此回归。
- **建议**：`closeNewModal` 选择返回目标时检测目标是否在 `inert`/关闭抽屉内；若是则回退 `#btnMobileAgents`（或恢复侧栏开合并聚焦 `#btnNew`）；修复后协调更新 `C.wg107` 的期望（若返回 ☰ 需红队按可见契约更新并保留「不得为 body/不得落入 inert」加强断言），并补 1440/640/320 取消/Esc/关闭按钮回归。具体记录见 `docs/qa/t18c-internal-selftest.md` §4.3。

### 20.4 结论与边界（T-18B 最终复验）

- **T-18B 数据面**：图表独立复算、固定时钟哈希、验证摘要、证据来源表、契约/第 1–9 节回归全部通过（9/9 `T18B.*`），**0 blocker / 0 major / 0 minor**；工程 C1/C2 修正经 T-18C 12 case 与本次 379 套件验证 **C1、C2 关闭（verified）**。
- **最终 findings**：**1 项 P1 开放（F1，C1 修正引入的新建研究弹窗焦点返回回归）**；无 P0。因 F1，`g1-ui-chrome.redteam.mjs` 当前 **378/379** 未全绿，**PR #54 及本轮复验分支不应在 F1 修复前合并**；红队未修改产品代码、未弱化/替换任何断言（F1 由既有 T-18A 回归断言真实捕获）。
- **Edge 环境限制保留**：本环境无 Edge，`t18c-internal-selftest.mjs` 仅 Chrome 运行；探针输出与安装后复现步骤保留在 `docs/qa/t18c-internal-selftest.md` §1。
- **口径不变**：**G1 Gate 尚未签核**；T-18C 为内部自测（非真人测试）；未做读屏器/真人验收；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；脚本/自动对比度通过不等于用户可用或无障碍合规。

## 21. T-18B 最终复验 R2（PR #54 head `46c0294` · F1 关闭记录）

> 日期：2026-12-18  
> 角色：红队与质量（独立于工程；只读核对；本轮只改 `tests/redteam/` 与 `docs/qa/`，未修改产品代码、`tests/unit/`、`design/`、`release/`）  
> 分支：`redteam/t-18b-dossier-final`（rebase 到 PR #54 head `46c0294f7f49be005142b571f4bb37a0a12eedc7`；相对该 head 仅改红队文件）  
> 验收对象：`release/study-agent.html` **619,059 bytes / SHA-256 `37a1c2ec6f6f4ba4387061b36fbebfbe9f75db6df68042426c03fae158b02806`**（`git show 46c0294:release/study-agent.html` 与 `build.mjs` 重建一致）；`docs/contracts.md` 仍为 `cb251ad7…f6c`，相对 `0ec0a16` 无改动。  
> 口径：**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；T-18C 为内部自测（非真人测试）。

### 21.1 工程修正核对（只读，`46c0294`）

- `46c0294 fix(t-18c): 新建研究弹窗关闭后焦点回退到可见入口`：`src/ui/app.js:2896-2940`（`closeNewModal`）改为用 `isVisibleFocusable` 校验候选目标；识别触发是否来自 `#sidebar`（2917 行），移动端侧栏入口回退 `#btnMobileAgents`（2919 行），桌面/其他入口回退 `#btnNew`；`mode='quick'` 仍优先原触发/快照焦点；目标不可见时再回退可见 `#btnMobileAgents`/`#btnNew`；取消、Esc、关闭按钮共用同一路径（`openNewModal` 仍在 `src/ui/app.js:2863` 关闭移动侧栏并置 `inert`，`setDrawerTabOrder` 仍维持 C1 的 `inert`/`tabIndex=-1`）。新增单测与 smoke `t18c-new-modal-close-focus-return-320-640-1440`（9 组）。
- 红队更新（仅断言加强/按新可见契约同步，不删弱）：
  - `T18B_RELEASE_BYTES=619059`、`T18B_RELEASE_SHA=37a1c2ec…2806`（`T18B.browser-export-existing-fields-sections-contracts` 内 `releaseOk=true`）。
  - `C.wg107-320-new-research-close-focus-return`：期望由旧 `btnNew` 更新为新可见契约 `btnMobileAgents`（☰），并扩展为 320 下取消/Esc/关闭按钮三种方式，逐次断言 `activeElement.id==='btnMobileAgents'`、可见（rect 在视口内）、不在侧栏/不在 `inert`、侧栏关闭且 `inert=true`、弹窗隐藏。
  - `D.wg107-new-research-close-focus-return`：保留桌面期望 `btnNew`，同样扩展取消/Esc/关闭按钮三种方式，断言 `btnNew` 可见、不在 `inert`、弹窗隐藏。
  - 总检查数保持 **379**（375 旧 + 9 T18B），未删除/弱化任何既有断言。

### 21.2 最终实测结果（`46c0294`，Chrome 157.0.8103.38 / Node 22.23.4）

| 项 | 实测 | 结果 |
|---|---|---|
| **379 项 Chrome 套件** | `node tests/redteam/g1-ui-chrome.redteam.mjs` → **379/379，退出码 0**；`T18B.*` 9/9 PASS；`C.wg107`：320 取消/Esc/关闭按钮均 `id=btnMobileAgents, visible=true, inSidebar=false, inInert=false, sidebarOpen=false, sidebarInert=true, modalHidden=true`；`D.wg107`：1440 取消/Esc/关闭按钮均 `id=btnNew, visible=true, inInert=false, modalHidden=true`；release 断言 `619059 / 37a1c2ec…2806` PASS | **全绿** |
| **F1 独立 9 组验证** | 独立 CDP 脚本（1440×900、640×640、320×640 × 取消/Esc/关闭按钮）：1440 全部 `btnNew`（可见、未 inert、overflow 0）；640 与 320 全部 `btnMobileAgents`（可见、不在侧栏/inert、`sidebarOpen=false` 且 `sidebarInert=true`、overflow 0）；`ALL9_OK=true`，退出码 0 | **9/9 通过** |
| **T-18C 内部自测** | `node tests/redteam/t18c-internal-selftest.mjs` → **12/12 PASS、退出码 0**；C1 `closedDrawerNotInTabOrder=true` 12/12（含 640@150%、320@150%，首 Tab=`btnMobileAgents`，sidebar `inert=true`）；C2 `modalButtonsInView=true` 12/12（含 320@125%/150%，4 按钮全在视口内，`.modal-body` 内部滚动）；0 外链/0 报错/无存储/对比度 48 扫描 0 违规（最低 4.93:1，320@150 为 5.19:1）/四态溢出 0/键盘主流程 12/12 | **通过（非真人测试）** |
| **Node / repro / smoke** | Node `node --test tests/unit/*.test.js tests/redteam/*.test.js` **192/192**；`g1-findings-repro.mjs` **15/15**；`release_smoke.mjs` **51/51** | **通过** |
| **check / privacy / build** | `check.mjs`/`privacy_scan.mjs` 通过（filesScanned 124，0 命中）；`build.mjs` 重建 **619,059 B / `37a1c2ec…2806`** 与 `46c0294` 一致；`contracts.md` 未改；T-18B 固定时钟哈希/CSV 复算/摘要/证据表/第 1–9 节回归全部保持 PASS | **通过** |

### 21.3 Findings 与结论（最终）

- **F1 关闭（verified）**：移动侧栏打开的「新建研究」弹窗关闭后焦点不再丢失到 `body`，取消/Esc/关闭按钮三种方式在 320/640 均回退可见 `#btnMobileAgents`，1440 桌面回退 `#btnNew`；原失败断言 `C.wg107` 已按新可见契约更新并加强，379 项全绿，无新回归。
- **C1、C2 保持关闭（verified）**：150% 缩放关闭侧栏移出 Tab 顺序、320@125%/150% 导出弹窗底部 4 按钮初始可见且内容区滚动，均由 `t18c-internal-selftest.mjs` 12/12 实测确认。
- **本轮最终 findings：0 blocker / 0 major / 0 minor（无 P0/P1）**；T-18B 数据面 9/9 `T18B.*` 保持通过；C1/C2/F1 均已关闭。
- **Edge 环境限制保留**：本环境无 Edge，未运行、未编造；探针输出与安装后同脚本复现步骤保留在 `docs/qa/t18c-internal-selftest.md` §1。
- **口径不变**：**G1 Gate 尚未签核**；T-18C 为内部自测（非真人测试）；未做读屏器/真人验收；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动对比度/脚本通过不等于用户可用或无障碍合规。

## 22. T-19C 兼容性补测与独立复验（PR #57/#58 · `feat/t-19b-quick-profile` @ `8dbdee2`）

> 验收日期：2026-12-18  
> 对象：PR #58 head `8dbdee2143816bf54951e104758052983ac4e879`（含 PR #57 `186055e` T-19A + PR #58 `8dbdee2` T-19B）；main 基线 `bc32a07`；release `652,579 B / b0a7ae4448c36d308c4d3e312cf9f6b71bcf05ffb613b94edfff694bb0b3f2d5`（`build.mjs` 重建一致）。  
> 红队只写 `tests/redteam/`（更新 `g1-ui-chrome.redteam.mjs`、新增 `t19c-internal-selftest.mjs`）与 `docs/qa/`（新增 `t19c-internal-selftest.md`、本节）；产品代码 0 改动。  
> 口径：T-19C 为**内部自测（非真人测试）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；Edge 不可用未运行、未编造。

### 22.1 实测摘要

| 项 | 实测 | 结果 |
|---|---|---|
| **Chrome 套件（既有 379 保留 + 新增 7 项）** | `node tests/redteam/g1-ui-chrome.redteam.mjs` → **386 项：383 PASS / 3 FAIL**；release 断言更新为 `652579 / b0a7ae44…b3f2d5` PASS；既有 379 项未删改未弱化（376 PASS + 3 FAIL）；新增 7 项 `T19A.*`/`T19B.*` 全 PASS；失败：`A.export-modal-integrity`、`C.wg106-320-export-modal-default-summary-preview-collapsed-4-buttons-visible`、`T15.quick-profile-result-truth-isolation-no-runtime` | **未全绿（3 项文案 finding）** |
| **T-19C 内部自测** | `node tests/redteam/t19c-internal-selftest.mjs` → **12 案例：9 PASS / 3 FAIL**（320×640@100%/125%/150% 均因快速画像弹窗横向裁切）；`nodeOk=true`（导出哈希/回放/预览转义/真实 UCI CSV 独立复算/边界/反写死/两次报告一致全通过）；每案例 0 外链/0 报错/0 存储/0 模型网络调用/对比度 0 违规（最低 5.20:1）；`T19A` 键盘/真值/可访问名称 12/12 通过 | **未全绿（F-T19-03）** |
| **回归套件** | `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` **203/203**；`release_smoke.mjs` **55/55**；`t18c-internal-selftest.mjs` **12/12**；`g1-findings-repro.mjs` **15/15**；`check`/`privacy` 通过（filesScanned 130，0 命中） | **通过** |
| **T-19A 核心结论** | 预览图表 SVG/验证摘要/证据来源表与下载 bundle/md 逐项一致；工作台与导出弹窗一致；固定时钟导出哈希 `47810/1820cdd3…0d84`、`316947/7e11273e…3d5d`、`art-dossier-v1 fnv1a64:234503a14f7c39b1` 与回放 `consistent` 未变 | **数据面通过；文案 F-T19-01** |
| **T-19B 核心结论** | 真实 UCI CSV（395×33，16 数值/17 分类，缺失 0）独立复算摘要/统计/2 图/报告一致；两次生成 DOM+报告逐字节一致；改 CSV 同步变化；空/仅表头/重复列/列数不一致/无数值列/单行/全缺失状态正确；0 存储/0 外链/0 模型调用 | **数据面通过；文案/320 溢出 F-T19-02/03；透明度 F-T19-04** |

### 22.2 Findings（详情见 `docs/qa/t19c-internal-selftest.md` §6）

| ID | 级别 | 摘要 | 位置/证据 |
|---|---|---|---|
| F-T19-01 | **major** | T-19A 预览把内部枚举（`accept_fix`/`needs_evidence`/`real_public`/`demo_corpus`/`blocker` 等）直接输出到主可见文案，既有 W-G1-03 断言 2 项失败 | `src/ui/dossier-preview.js:84-118,130,52`；`src/ui/app.js:1650-1657,2661-2666`；`A.export-modal-integrity` `modalMainCopyHits:["accept_fix"]`、320 导出弹窗同类失败 |
| F-T19-02 | **major** | T-19B 快速画像在主可见 `.dp-meta` 与内联 SVG 文本输出 `user_provided`，既有 T-15 断言失败 | `src/ui/quick-profile.js:44-51,99-105,158-161,355-356`；`T15.quick-profile-result-truth-isolation-no-runtime` `hits:["user_provided"]` |
| F-T19-03 | **major** | 320 宽度快速画像弹窗横向溢出并裁切：既有 `.stat-table` 在 320@100/125/150% 超出 26/90/133px；T-19B 增强区在 125/150% 追加溢出 5/48px（`.dp-grid` 11px、`.qp-actions` 48px 等），`.modal` `overflow-x:hidden` 裁切 | `src/ui/app.js:2983-2987`；`src/ui/styles.css:412-416,685,710-712,730,745,82-87`；`t19c-internal-selftest.mjs` 320 三档失败与裁剪列表 |
| F-T19-04 | **minor** | 数值列 >8 时描述统计/均值图静默截取前 8 列且未披露（真实 UCI 16 数值列仅展示 8 个） | `src/ui/quick-profile.js:291,187-251,55-115`；`src/ui/app.js:2985-2987` |

- **红队结论**：**0 blocker / 3 major / 1 minor**；在 F-T19-01/02/03 修复并复验前，PR #57/#58 红队侧不通过，不建议合并/G1 签核；既有 379 项断言与新增 7 项断言均保留（未以删改测试求绿）。
- **Edge**：本环境不可用，未运行、未编造；负责人本地 Edge 结果未提供，若提供须按来源另行登记。
- **口径不变**：T-19C 为内部自测（非真人测试）；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动对比度/脚本通过不等于用户可用或无障碍合规。

## 23. T-19C 最终复验 R2（PR #58 head `25e83c7` · F-T19-01–04 关闭 verified）

> 日期：2026-12-18（最终复验 R2）  
> 对象：PR #58 `feat/t-19b-quick-profile` head **`25e83c7bbc9455e06401ad3c573a3537af65afc4`**（父 `26904e4`；含设计走查 + T-19C 修复）；main 基线 `bc32a07`；release **661,174 B / `037ae2525e03e694c0314e0185ed9e672512f970c4995e4c89c5828ab72a1697`**（`build.mjs` 重建一致）。  
> 红队只写 `tests/redteam/` 与 `docs/qa/`（产品代码 0 改动）；§22 首轮（`8dbdee2`）失败记录保留为历史；本轮关闭证据与命令输出详见 `docs/qa/t19c-internal-selftest.md` §9。  
> 口径：T-19C 为**内部自测（非真人测试）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；Edge 不可用未运行、未编造。

### 23.1 最终实测摘要

| 项 | 实测 | 结果 |
|---|---|---|
| **Chrome 套件（386 项）** | `node tests/redteam/g1-ui-chrome.redteam.mjs` → **386/386 PASS，退出码 0**；既有 379 项保留（更新 release 为 661174/`037ae252…1697`；设计走查后选择器/Toast 新契约同步，未删改未弱化）；新增 7 项 `T19A.*`/`T19B.*` 全 PASS；0 外链/0 报错/0 存储 | **全绿** |
| **T-19C 内部自测（12 案例）** | `node tests/redteam/t19c-internal-selftest.mjs` → **12/12 PASS，退出码 0，nodeOk=true**（1440/1366/640/320 × 100%/125%/150%）；0 外链/0 报错/0 存储/0 模型网络调用；对比度 0 违规（最低 5.20:1）；T19A 键盘/AX 名称/真值一致 12/12；T19B 真实 UCI 独立复算/16 列/两次报告逐字节一致/反写死/7 边界状态全通过 | **全绿** |
| **回归套件** | `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` **213/213**；`release_smoke.mjs` **58/58**；`t18c-internal-selftest.mjs` **12/12**；`check`/`privacy` 通过（filesScanned 132，0 命中）；`build.mjs` 重建 **661,174 B / `037ae252…1697`** 一致 | **通过** |
| **导出数据面未变** | 固定时钟 `research-dossier.md` 47,810 B / `1820cdd3…0d84`；`run-bundle.json` 316,947 B / `7e11273e…3d5d`；`art-dossier-v1` `fnv1a64:234503a14f7c39b1`；回放 `consistent`、差异 0；图表 CSV SHA 一致 | **通过** |

### 23.2 Findings 最终状态

| ID | 级别 | 最终状态 | 关闭证据 |
|---|---|---|---|
| F-T19-01 | major | **closed (verified)** | 预览可见文案全路径中文化，内部枚举仅存折叠 `.tech-details`；`T19A.browser-export-preview…` `noVisibleInternalEnums=true/visibleHits=[]/techPreservesRaw=true`；既有 `A.export-modal-integrity`、320 导出弹窗检查 PASS；`t19c` 12/12 `noVisibleEnums=true/techPreservesRaw=true` |
| F-T19-02 | major | **closed (verified)** | 快速画像可见/SVG/报告无 `user_provided`/`dataCategory`，改“用户提供”；既有 `T15.quick-profile-result-truth-isolation-no-runtime` PASS；`T19B.browser-quick-profile-truth…` `visibleForbidden=[]`；`t19c` 12/12 `t19bNoEnumLeak=true`（折叠技术详情保留 `原始类别 user_provided`） |
| F-T19-03 | major | **closed (verified)** | 结果表格包裹 `.stat-table-wrap`（`tabindex=0 role=region aria-label=…可横向滚动`，`overflow-x:auto`），按钮可换行；320@100%/125%/150% 全 PASS：`modalOverflowX=0`、`clipped=[]`、2 个滚动容器可键盘聚焦且 320 描述统计表 `scrollW > clientW`；异常状态无裁切；`.dp-grid` 150% 仅落入内边距区域（`gridRight=171=localContentRight < localRight=184 < modalRight=197`，无裁切/无滚动） |
| F-T19-04 | minor | **closed (verified)** | 取消数值列 `.slice(0,8)`；真实 UCI 16 个数值列全部保留在统计表/均值图/报告；`t19c` 12/12 `t19bAll16Numeric=true`（统计表 16 行、均值图 16 字段、报告 16 行逐项复算一致）；Node `stats.length=16`、`fields.length=16` |

- **最终 findings：0 blocker / 0 major / 0 minor 开放**；红队侧通过，可交负责人合并 PR #57/#58 与红队复验分支；红队不签核 G1 Gate。
- **限制不变**：Edge 本环境不可用，未运行、未编造；未收到负责人本地 Edge 结果；未做读屏器/真人验收；自动检查通过不等于用户可用或无障碍合规；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**。

## 24. T-20B QA 记录与应用内视觉自检（PR #60 head `ce3cb25`）

> 日期：2026-12-18  
> 对象：PR #60 `fix/t-20a-ui-minors` head **`ce3cb254d39f64d9f145f3f4b7087d384321bcdb`**（父 `af32f5c`）；release **661,170 B / `d63feaace86c6cef348b5528b2ded4005a7fbdaf84d73feba80f70a7ac1e5a56`**（`build.mjs` 重建一致）。  
> 红队只写 `tests/redteam/` 与 `docs/qa/`（新增 `tests/redteam/t20b-visual-selftest.mjs`、`docs/qa/t20b-qa-visual.md`；更新 `g1-ui-chrome.redteam.mjs` 与 `t19c-internal-selftest.mjs` 受影响断言）；产品代码 0 改动。详见 `docs/qa/t20b-qa-visual.md`。  
> **Edge 记录（按负责人来源）**：**负责人 Windows 本地补测，非 Agent Team 沙箱环境，团队环境未复现**——负责人本机 Windows Edge 158 补测 `release_smoke` 58/58、红队 386/386；团队环境（Linux 容器 Chrome 157）未运行 Edge、未编造，原始日志/截图未随任务传入。  
> 口径：T-20B 为**内部自测（非真人测试）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**。

### 24.1 回归与视觉自检结果（`ce3cb25`）

| 项 | 实测 | 结果 |
|---|---|---|
| **386 项 Chrome 套件** | release 断言更新为 661170/`d63feaac…e5a56`；来源表容器按 T-20A 新契约断言无 `tabindex`/`role`/`aria-label`、不可聚焦、无「可滚动查看」、不进 Tab 顺序；表格 aria/th scope 与图表滚动区语义保留；`node tests/redteam/g1-ui-chrome.redteam.mjs` **386/386，退出码 0** | **全绿** |
| **T-19C 12 案例** | `node tests/redteam/t19c-internal-selftest.mjs` **12/12 PASS，退出码 0，nodeOk=true** | **全绿** |
| **Node / smoke / 其他** | Node **217/217**；`release_smoke` **58/58**；`t18c-internal-selftest` **12/12**；`g1-findings-repro` **15/15**；`check`/`privacy` 通过（filesScanned 135，0 命中） | **通过** |
| **T-20A 三个 minor** | minor1 导出 Toast 避让（top 4px、gap 26px、0 重叠）、minor2 工作台标题字号（artifact h3 13 / preview h4 13 / 分区 h5 13，弹窗 h2 16 / 预览 h3 14）、minor3 来源表容器移除无效焦点/文案（无属性、不可聚焦、不可滚动、无「可滚动查看」，表格语义与图表滚动保留）均 **关闭（verified）** | **全部关闭** |
| **视觉自检（1440/1366/640/320）** | `node tests/redteam/t20b-visual-selftest.mjs`：4/4 视口溢出/裁切 0、字号扫描 0 越界、焦点 8/9 步可见 solid 2px、对比度最低 5.20:1（0 违规）、7 个边界状态通过、0 外链/报错/存储；**仅 1 项 P2 开放（F-T20-01）**，脚本退出码 1 | **1 P2 开放** |

### 24.2 Findings（T-20B）

| ID | 级别 | 状态 | 摘要/位置 |
|---|---|---|---|
| F-T20-01 | **P2** | **开放（不改产品代码）** | 快速画像导出 Toast 与快速画像弹窗内容重叠（1440/1366/640/320 均复现，gap -35.66/-35.24/-48.92/-95.7，重叠 ~6936.5/8320 px²）；`src/ui/styles.css:757-762,868,905,1015`（仅 `:707` 导出弹窗有避让规则）、`src/ui/template.html:115-116`、`src/ui/app.js:2731-2738`；指针 none、2.6s 自动消失、不遮挡按钮，按演示细节定 P2；建议为 `#newModal:not([hidden]) ~ .toast` 增加避让并补测试。 |
| — | P0/P1 | — | **0 P0 / 0 P1** |

- **口径不变**：T-20B 为内部自测（非真人测试）；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；Edge 记录仅按负责人本地来源，团队环境未复现。

## 25. T-20B 最终复验 R2（PR #60 head `33491f7` · F-T20-01 关闭 verified）

> 日期：2026-12-18  
> 对象：PR #60 `fix/t-20a-ui-minors` head **`33491f7a736464a0b4a519e7d96e174866c59e31`**（父 `ce3cb25`）；release **661,329 B / `2123ec22c119f3b230af345358e6b983d02ec71bb0dfcac5e077f9886c3b35eb`**（`build.mjs` 重建一致）。  
> 修复：`src/ui/styles.css:708-710` 为 `#newModal` 增加与 `#exportModal` 同构的 Toast 避让（`padding-top:32px`、`.modal margin-top:32px;max-height:calc(100vh - 72px)`、`#newModal:not([hidden]) ~ .toast{top:4px}`）；`release_smoke` 58→59，Node 217→218。  
> 红队只改 `g1-ui-chrome.redteam.mjs` 的 release 常量 2 行与 `docs/qa/`；386 项断言与视觉自检阈值未删改/未弱化；产品代码 0 改动。详见 `docs/qa/t20b-qa-visual.md` §8。

| 项 | 实测（`33491f7`） | 结果 |
|---|---|---|
| **386 项 Chrome 套件** | release 常量更新为 661329/`2123ec22…c3b35eb`；`node tests/redteam/g1-ui-chrome.redteam.mjs` **386/386，退出码 0** | **全绿** |
| **T-19C 12 案例** | `node tests/redteam/t19c-internal-selftest.mjs` **12/12 PASS，退出码 0，nodeOk=true** | **全绿** |
| **视觉自检 4 视口** | `node tests/redteam/t20b-visual-selftest.mjs` **4/4 PASS，退出码 0，findings []**；溢出/裁切 0、字号 0 越界、对比度最低 5.20:1、7 异常状态通过、0 外链/报错/存储/模型调用；`t20aMinors` 仍全 true | **全绿** |
| **Node / smoke / 其他** | Node **218/218**；`release_smoke` **59/59**；`t18c` **12/12**；`g1-findings-repro` **15/15**；`check`/`privacy` 通过（filesScanned 135，0 命中） | **通过** |
| **F-T20-01** | **关闭（verified）**：4 视口 Toast `top=4px`、gap **26.68 / 26.68 / 26.34 / 9.18px**（均 ≥8）、`overlapModal/Head/Buttons=0`、`role=status/live=polite/pointer-events=none`；无新回归 | **关闭** |
| **Findings** | P0 = 0 / P1 = 0 / P2 开放 = 0（F-T20-01 已关闭；T-20A minor1/2/3 仍关闭） | **0 开放** |

- **Edge 记录（保留，按负责人来源）**：**负责人 Windows 本地补测，非 Agent Team 沙箱环境，团队环境未复现**——负责人报告 Windows Edge 158 `release_smoke` 58/58、红队 386/386（其测试时 PR #60 口径）；本次 `33491f7` 未收到负责人新的 Edge 结果，团队环境无 Edge（`edge.available=false`），未在 Edge 运行、未编造。
- **口径不变**：T-20B R2 为**内部自测（非真人测试）**；**G1 Gate 尚未签核**；**结构化 5 秒/60 秒/T0-T1 仍为 0/0**；自动检查全绿不等于用户可用/无障碍合规。
