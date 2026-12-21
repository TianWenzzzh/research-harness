# T-80 · Harness wave-36：云端工作区「02 流式进度」空闲态双徽标重复

> 前置：T-79 已合并 main `860b1e7` 并部署。本轮把 1440 全状态审计扩展到新研究弹窗、快速画像表单/结果、⌘K 命令面板、导出 Markdown 预览展开，以及线上云端入口页与工作区空闲态（1440 / 320）。

## 1. 评审发现

- 离线 Harness 上述状态：无重复标签（`dup`/`subset` 0 命中）、无新增裁剪；快速画像结果里的 `profile_means_bar` / `user_provided` 等原始枚举均在折叠「图表技术详情」内，符合设计口径。
- 线上云端 `/cloud` 入口页与工作区空闲态（1440 / 320）：无重复词、无裁剪溢出；但工作区「02 流式进度」右侧两枚徽标并列显示 **`未开始` `未开始`**：
  - `#streamStateChip`（流式连接态，`reset()` 写「未开始」）；
  - `#phaseChip`（阶段/运行态，`reset()` 与 `renderProgress()` 空闲分支都写「未开始」）。
  - 顶部全局状态徽标 `#cloudStatus` 另显示「空闲」，因此这里的两枚相同文案属于冗余状态词（与 T-68/T-77/T-78 离线去重同类）。
  - 实测 DOM：1440 `streamStateChip {t:"未开始", x:1203, y:430}` / `phaseChip {t:"未开始", x:1264, y:430}`；320 同样并列两枚「未开始」。

## 2. 改动

### `web/app.js`（云端前端源）

- `reset()`：`setText('phaseChip', '未开始')` → `setText('phaseChip', '阶段：—')`。
- `renderProgress()`：空闲分支（无 `state.snapshot`）`'未开始'` → `'阶段：—'`；其余分支不变（有 phase 时仍为 `阶段：ANALYZE` / `阶段：HUMAN_GATE`，有 snapshot 时为运行状态标签）。

- 修复后空闲态：`未开始` + `阶段：—`（流式连接态 / 阶段态语义清晰）；运行中：`已连接 · 流式` + `阶段：ANALYZE`。

### `tests/unit/t29b-web-build.test.js`

- 新增 T-80 断言：构建产物须含 `setText('phaseChip', '阶段：—')`，且不得再出现 `setText('phaseChip', '未开始')`。

## 3. 验证

- `node scripts/build_cloud.mjs` → 云端 **170,375 B / `78f420860e2b981a459c970fde43b0952255ffec070a83ffa54fcc6328262aa5`**（短 `78f42086…2aa5`；原 170,369 B / `4c4dc239…050c`）。
- `scripts/cloud_ui_smoke.mjs` → **42/42**；`g3_material_check --strict` → **25/25**；Node 292/292；`check.mjs` ok；`privacy_scan.mjs` 0 命中；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` 仅已知非阻断 P2 `site-link-count-zero`。
- 线上部署后复核：`/cloud` 空闲态徽标为 `未开始` + `阶段：—`（1440 / 320），`/` 39,089 B / `6d7ef9f3…d36d`，`/harness` 与 `/study-agent.html` 804,220 B / `6f14522b…4d60`，`/api/healthz` 200。

## 4. 产物指纹

- 云端 **170,375 B / `78f420860e2b981a459c970fde43b0952255ffec070a83ffa54fcc6328262aa5`**（短 `78f42086…2aa5`）；落地页 **39,089 B / `6d7ef9f3916175356224ea03a3f3bd742e711046d133ab519bdeaaa16cc8d36d`**（短 `6d7ef9f3…d36d`）；Harness 804,220 B / `6f14522b…4d60`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改离线 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变；不改云端核心语义与接口。
- 不改变云端 DOM 结构、aria 与键盘顺序。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
