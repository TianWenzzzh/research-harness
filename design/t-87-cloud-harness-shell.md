# T-87 · Cloud Harness shell：云端增强并入 Harness 外壳 + 移除重复离线入口

> 前置：T-86 已合并 main `f777da4` 并部署。用户反馈：① 首页已有离线入口，进入云端增强又出现「打开离线演示（无需联网/Key）」，重复多余；② 为什么云端增强不也做成 Harness。

## 1. 问题与口径

- 旧云端入口是独立卡片页：顶栏带「落地页 / 离线 Harness」导航 + 品牌，入口卡右下角再次出现离线按钮；工作区是单列表单式卡片，没有侧栏 Agent、没有流程轨、没有底部 Composer，与离线 Harness 明显不是同一套工作台。
- 本轮目标：云端增强 = Harness 的云端模式，同一外壳、同一视觉语言、同一交互节奏；离线入口只保留在首页（落地页），云端页不再重复。

## 2. 改动

### `web/template.html`

- 重构为 Harness 外壳 `.app`：
  - 左侧 `.sidebar`（244px）：品牌 S-Loop + HARNESS / 「云端增强 · 科研协作 Harness」、新建研究按钮 `#btnNewRun`、科研 Agent 6 角色列表 `#cloudAgentList`、页脚「云端增强 · 需联网与模型 Key / 模型建议不是证据 · 匿名会话限额」；移动端抽屉（`#btnMobileAgents` / `#btnSideClose` / `#scrim`）。
  - 中间 `.center`：顶栏 `#cloudTitle` + `#runMeta` + `CLOUD · HARNESS` + `#cloudBadge`「云端增强（P1）」+ `#cloudStatus` + `#anonChip` + 配额 `#quotaRuns`/`#quotaTokens` + `#tokenProgress` + 隐私按钮；8 段流程轨 `#progressWrap`（`#streamStateChip` / `#phaseChip` / `#stageNow` / `#stepList`，仅工作区显示）；`#streamInner` 流式卡片（入口欢迎卡 / 工作区 01 进度与轨迹、02 真实来源与证据卡、03 模型建议（非证据）、04 人工闸门、05 导出与回放）；底部 Composer `#composerCard`（`#cloudQuestion` / `#cloudContext` / `#privacySummaryComposer` / `#btnCloudRun` / `#composerQuota`，仅工作区显示）。
- 删除：`#offlineLink`（「打开离线演示（无需联网/Key）」按钮）、`.cloud-nav`（落地页 / 离线 Harness 导航）；入口说明改为「模型输出仅作建议，不是证据，不进入证据链」，边界去掉「离线主站仍是独立单文件」。
- 保留全部既有功能 id 与 aria 语义（`entryView` / `workspaceView` / `keyModal` / `gateSection` / `exportSection` 等）。

### `web/styles.css`

- 追加 `T-87 wave-43 · Cloud Harness shell`：白底 + `#FAFAFA` 侧栏 + 细边 + 墨色主按钮；侧栏 Agent 列表（running/done/waiting 状态点）；顶栏与响应式隐藏（≤1320 隐藏匿名 chip、≤1160 隐藏云端徽标与配额文本、≤720 换行、≤480 入口卡紧凑）；8 段阶段轨（墨色完成条、琥珀人工闸门、红色失败）；`#streamInner` 最大宽 1180px（闸门三栏在 1440 下每栏 ≥260px）；底部 Composer 白底细边 + 聚焦墨边；移动端侧栏抽屉与遮罩。

### `web/app.js`

- 新增 `ROLES`、`cloudAgentStates()`、`renderCloudAgents()`、`renderShell()`、`setSidebarOpen()`：
  - 侧栏 6 Agent 状态随 `state.steps` / `state.snapshot` 更新（Conductor 编排、Scout 真实检索、Methodologist 研究设计、Analyst 数据分析、Synthesizer 证据链草稿、Reviewer 审稿；等待人工闸门时 Reviewer 显示「等待你处理 N 个阻断」）。
  - `renderShell()` 在入口隐藏 `#progressWrap` 与 `#composerCard`，工作区显示；顶栏标题入口为「Study Agent · 云端增强」、工作区无运行时为「云端研究工作区」、运行后为研究问题。
  - 移动端侧栏抽屉开关与 Esc 关闭；`returnToEntry()` 清空问题/上下文并恢复入口标题。
- 移除离线出口：`buildDegradeCards()` 删除 `offlineExit` 及全部「打开离线演示」出口（保留配置 Key / 重试 / 修改问题 / 导出已有证据 / 等待重置 / 查看已有证据）；额度提示、服务不可用提示、toast 不再提离线演示。

### 测试

- `scripts/cloud_ui_smoke.mjs`：入口断言改为无 `#offlineLink`、无 `a[href="/study-agent.html"]`、新提示文案；新增 `cloud-harness-shell-entry`（6 Agent、侧栏可见、入口隐藏流程轨与 Composer、无站点导航）与 `cloud-harness-shell-workspace`（工作区显示流程轨与 Composer、6 Agent、标题）；降级卡断言去掉离线出口、改为重试/修改问题/查看已有证据。**44/44**。
- `tests/unit/t29b-web-build.test.js`：要素 id 增加 `sidebar` / `cloudAgentList` / `btnNewRun` / `btnMobileAgents` / `btnSideClose` / `cloudTitle` / `progressWrap` / `stepList` / `composerCard` / `scrim` / `streamInner`；断言云端前端不得再出现 `offlineLink`、`href="/study-agent.html"` 与「离线演示无需联网与 Key」。
- 指纹同步：`scripts/g3_material_check.mjs`、`tests/redteam/t30a-materials.mjs`、`docs/qa/*`、`design/t-31`、`design/t-34`、`design/g3-*`。

## 3. 验证

- `cloud_ui_smoke` → **44/44**；`t29b-web-build` → 1/1；`g3_material_check --strict` → **25/25**；`t30a --strict --no-network` → openP0/P1=0；Node 全量 292/292；`check` ok；`privacy_scan` 0 命中；`t30b` exit 0。
- 视觉复查（`d:/AIC智能体互联/输出/harness-preview/`）：`cloud-light-entry-1440.png`、`cloud-light-workspace-1440.png`、`cloud-light-gate-1440.png`、`cloud-light-entry-320.png`——云端入口/工作区/闸门态与离线 Harness 同一外壳，无离线入口。
- 部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- 云端 **211,842 B / `9d895eb2031fc4c7b987b9a882d930a0bd244b7c497d62c89a3d2ff1ccfd88e8`**（短 `9d895eb2…88e8`）
- 落地页 **35,924 B / `ae76688fb54f6a0057488ea3ef8c9155202aa747d6d55da30ac250d406c8d349`**（短 `ae76688f…d349`）
- Harness 816,295 B / `48b9153d…5baf`（未变）；legacy `release/study-agent.html` 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改离线 Harness 运行时（`src/ui/app.js` / `styles.css` / `template.html` / `src/harness/*` / `src/data/*`）；legacy 逐字节不变。
- 不改变云端接口、限流、闸门语义与导出格式；不新增离线入口。
- 口径不变：G1 Gate 未签核；结构化 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
