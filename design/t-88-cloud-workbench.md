# T-88 · Cloud workbench：云端右侧工作台（证据 / 轨迹 / 产物）+ 界面收敛

> 前置：T-87 已合并 main `3da7955` 并部署。用户指出云端页缺少离线 Harness 的右侧工作台，并要求「工具有用不花哨，界面简洁又美观，不计成本追求质量」。

## 1. 设计口径

- **有用不花哨**：右侧工作台只放三类可核验依据，不做装饰性面板——
  - **证据**：真实来源证据卡（作者 / 年份 / 发表来源 / DOI / URL / 摘要 / 局限 / 类别 / 相关度）；
  - **轨迹**：按服务端 seq 追加的运行事件 + 未解决缺口；
  - **产物**：导出文件（research-dossier.md / run-bundle.json / cloud-supplement.json）与下载按钮。
- **中心流式区减负**：中心只保留「进度与轨迹摘要（latestEvent / 重连 / 降级卡）」「证据入口卡（计数 + 打开证据）」「模型建议（非证据）」「人工闸门」「导出与回放（按钮 + 回放状态 + 导出消息）」。
- **界面收敛**：顶栏合并为单一环境徽标 `CLOUD · HARNESS · 云端增强（P1）`；匿名会话 chip 移入侧栏页脚；工作台按钮带待处理阻断徽标；工作台默认收起，点击展开；桌面三栏（侧栏 244 + 中心自适应 + 工作台 348），≤1023 右侧抽屉；工作台展开时窄中心自动把闸门板切成两栏 + 决定整行（容器查询），不挤压三栏。
- **反馈细节**：导出完成后自动打开工作台「产物」页签；等待人工闸门时工作台徽标显示待处理阻断数、副标题「审稿阻断待处理」；空态有明确提示；页签支持方向键；Esc / 遮罩关闭移动抽屉。

## 2. 改动

### `web/template.html`

- 顶栏：`CLOUD · HARNESS · 云端增强（P1）` 合并进 `.harness-env`；移除顶栏 `#anonChip`（移至侧栏页脚）；新增 `#btnWbToggle`（含 `#wbBadge`）。
- 新增 `<aside class="workbench" id="workbench">`：`#wbSub`、`#btnWbClose`、三页签 `#wbTabEvidence` / `#wbTabTrace` / `#wbTabArtifacts`（`role=tab` + 计数 `#wbEvidenceCount` / `#wbTraceCount` / `#wbArtifactsCount`）、`#wbPanel` 三个 pane：
  - 证据：`#sourcesNote` + `#sourcesList`；
  - 轨迹：`#traceEmptyHint` + `#streamLog` + `#unresolvedGaps`；
  - 产物：`#artifactsEmptyHint` + `#exportFiles`。
- 中心区：`#progressSection` 移除 `#streamDetails`/`#unresolvedGaps`，新增「查看轨迹」按钮；`#sourcesSection` 改为证据入口卡（`#sourcesSummary` + 「打开证据」）；`#exportSection` 移除 `#exportFiles`，新增「查看产物」按钮；`#pauseNote` 移到 latestEvent 行。

### `web/styles.css`

- 追加 `T-88 wave-44 · Cloud workbench`：`.wb-toggle` / `.wb-badge`、`.app.wb-open` 三栏、`.workbench` 抽屉与页签/面板/空态、`.center { container-type: inline-size }`、`@media (min-width:1024px){ @container (max-width:940px){ 闸门两栏 + 决定整行 } }`、≤1023 右侧抽屉、≤720 工作台按钮只留图标、≤480 隐藏顶栏 token-progress 以容纳工作台按钮。
- 侧栏页脚 chip 化匿名标识；环境徽标内 `#cloudBadge` 墨色加粗。

### `web/app.js`

- `state` 新增 `wbOpen` / `mobileWbOpen` / `sidebarOpen` / `wbTab`。
- 新增 `isMobileViewport()`、`syncOverlays()`、`updateWbCounts()`、`renderWorkbench()`、`openWorkbench(tab)`、`closeWorkbench()`：
  - 工作台开合与页签切换、`aria-selected` / `aria-expanded` / `aria-labelledby`、计数与空态提示；
  - 徽标显示待处理阻断数（`blocker + open`），`#wbSub` 显示「审稿阻断待处理 / 档案已生成 / 产物与依据」；
  - `data-open-wb` 按钮（查看轨迹 / 打开证据 / 查看产物）打开对应页签；
  - 导出完成后自动 `openWorkbench('artifacts')`；`scroll-evidence` 降级动作改为打开工作台证据页签；
  - 侧栏/工作台/遮罩/Esc 统一关闭逻辑；窗口 resize 同步桌面/移动状态。

### 测试

- `scripts/cloud_ui_smoke.mjs`：新增 `cloud-workbench-tabs-toggle`（默认收起 → 展开 → 三页签切换 → 关闭）与 `cloud-workbench-live-counts`（等待闸门时徽标 ≥2、证据 ≥3、轨迹 ≥8、产物 0、副标题「审稿阻断待处理」）；导出断言新增「导出后自动打开产物页签、产物计数 3」。**46/46**。
- `tests/unit/t29b-web-build.test.js`：新增工作台相关 id（`workbench` / `btnWbToggle` / `wbBadge` / `btnWbClose` / `wbTabs` / 三页签 / `wbPanel` / 三 pane / `wbSub`）。

## 3. 验证

- `cloud_ui_smoke` **46/46**；`t29b-web-build` 1/1；Node 292/292；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`t30b` exit 0；`check` ok；`privacy_scan` 0 命中。
- 截图复查：`cloud-wb-closed-1440.png`、`cloud-wb-evidence-1440.png`、`cloud-wb-trace-1440.png`、`cloud-wb-artifacts-1440.png`、`cloud-wb-320.png`。
- 部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- 云端 **226,246 B / `831d7931c59c020661516d54e2b3275d2b4f55bab1802e9fb7e46dd7044a76a2`**（短 `831d7931…76a2`）
- 落地页 **35,924 B / `d92611200e31aa577f0cfc71ca40933a9ad2d533dbaff640fba049af6782cf89`**（短 `d9261120…cf89`）
- Harness 816,295 B / `48b9153d…5baf`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改离线 Harness 运行时与 legacy；不改变云端接口、限流、闸门语义与导出格式。
- 不新增外部资源；CSP 不变。
- 口径不变：G1 Gate 未签核；结构化 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
