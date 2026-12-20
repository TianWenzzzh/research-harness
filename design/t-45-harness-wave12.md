# T-45 · Harness wave-12：工作台产物图标修复 + 全状态 DOM 审计

> 前置：T-43 已合并 main `0d043de` 并部署。本轮从“逐状态截图复查”出发，修复一个从 T-31 暗色化起就存在、此前被隐藏滚动条截图掩盖的可见缺陷：工作台「产物」列表的两字图标在 22×22 固定盒内竖排换行。

## 1. 评审发现

1. 工作台「产物」面板每行左侧 `.art-ico` 为 `22×22`、`font-size:12px` 的方盒，而 `app.js` 传入的 `short` 均为 2 个汉字（简报/证据/设计/分析/草稿/审稿/档案）→ 每个图标实际渲染为「简/报」「证/据」「设/计」两行竖排，7 行全部如此；空闲态、闸门态、就绪态均可见，是右侧工作台最显眼的粗糙点。
2. 为确认是否还有同类问题，编写一次性 DOM 审计（`private/t45-audit.mjs`，不入库）：在 1440 空闲/闸门/就绪、1024/768/320 就绪 6 个状态下扫描「宽 <44px 且高 >26px 的多字文本容器」与「nowrap 文本横向溢出」。结果除 `.art-ico`（修复前）外仅命中 `.link-btn.aux-link`（“单步”24×27 为正常 padding + 单行，非换行），无其他窄框换行或横向溢出。
3. 同步检查线上最新落地页 `/` 与 `/cloud` 的 1440/320 截图（`v-01`…`v-04`）：首屏、回执卡、双 CTA、云端入口卡与隐私说明均正常，无溢出。

## 2. 改动（全部 `src/ui/harness.css`，不改 `app.js`）

- `.art-ico`：`width:auto; min-width:36px; height:22px; padding:0 6px; border-radius:7px; display:inline-flex; align-items:center; justify-content:center; white-space:nowrap; font-family:var(--font); font-size:11px; font-weight:700; letter-spacing:.04em; line-height:1;` 改为蓝色系小徽标（`rgba(124,179,255,.08)` 底 / `rgba(124,179,255,.20)` 边 / `#A9C8FF` 字）。
- `.artifact-row:disabled .art-ico`：禁用（待生成）行降为中性灰（`#7F8FA5`，对比度约 5.5:1）。
- `.artifact-row[aria-pressed="true"] .art-ico` 保留选中蓝色高亮。
- `harness-ui-selftest` 新增 `1440-artifact-icons-single-line`：打开工作台 → 切到产物 tab → 对每个 `.art-ico` 用 Range 统计文本行数并校验 `lines === 1 && height <= 26 && !overflow`，共 **73 项**。
- 顺带：T-43 已修复 G3 材料数字漂移（云端 152,313 B → 169,571 B、离线主附件改 Harness），本轮继续同步离线 Harness 新指纹到 `site/index.html`、`g3_material_check`、`t30a-materials` 与 G3 材料。
- 测试稳定性：`tests/unit/t29b-server.test.js` 的 `CLOUD_RATE_WINDOW_SECONDS` 由 `'60'` 改为 `'86400'`（限流窗口按 epoch 对齐的固定窗口计算，60 秒窗口在分钟边界处会把同一测试内的计数清零，导致 `[202,202,202,429]` 断言偶发失败）；断言本身未改，单文件连续 3 次 7/7 通过。

## 3. 验证

- `harness-ui-selftest` → **73/73**（6 视口、闸门/弹窗对比度、阶段读数、回执层级、闸门命令面板、产物图标单行）。
- `g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`，P0=0、P1=0）。
- 截图：`u-01-idle-artifacts-1440.png`、`u-02-gate-artifacts-1440.png`、`u-03-ready-artifacts-1440.png`、`u-04-artifact-detail-1440.png`、`u-05-artifacts-320.png`（图标均为单行徽标，320 抽屉行布局正常）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹（本波合并时；T-47 wave-13 后的最终指纹见 `design/t-47-harness-wave13.md`）

- Harness **777,728 B / `cd6b5d0c…94ba`**；落地页 **39,089 B / `8037dd17…eb55`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 徽标文字颜色对比度 ≥4.5:1（`#A9C8FF` / `#7F8FA5` 于深底）；对比度扫描通过。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
