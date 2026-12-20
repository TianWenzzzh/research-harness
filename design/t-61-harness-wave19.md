# T-61 · Harness wave-19：容器查询阈值 540 → 580px（1366 拖宽工作台）

> 前置：T-60 已合并 main `ab8aab4` 并部署。本轮沿「拖宽工作台」组合继续验证 1366 视口，发现中间列 562px 落在 T-60 容器查询阈值（≤540）之外，仍出现标题过窄、阶段名截断、摘要第 3 条被裁。

## 1. 评审发现

1. 1366×768、工作台键盘 `End` 拖到 560px：`centerW 562`、`topbarCw/Sw 562`（无溢出）、`titleW 92`（标题只剩约 4 个字）、`rightW 430`。
2. 截图 `ag-02-1366-wb560.png`（修复前）：阶段名被截成「界定… 证据… 研究…」；阻断摘要 3 行在 530px 宽度下换行后超出 `max-height:148px`，第 3 条被裁切。
3. 阈值分析：中间列 ≤580px 时（inner = center − 32）标题可用宽度不足 120px、阶段 7 列每列约 72px 无法容纳 4 字阶段名、摘要 3 行必然换行超过 148px；≥581px 时标题 ≥111px（「Study Agent」完整）、阶段名可完整显示。因此把紧凑规则上限从 540 提到 580。

## 2. 改动（全部 `src/ui/harness.css` 一行 + 测试）

- `@container center (min-width:360px) and (max-width:540px)` → `@container center (min-width:360px) and (max-width:580px)`。
- 影响面：仅中间列 541–580px 区间（1366 拖宽到约 512–560px、1280 拖宽到约 520–560px 等）；1440 默认 848 / 1440 拖宽 636 / 1366 默认 774 / 1280 默认 688 / 1024 默认 432 / 移动端 320·768 均不受影响。
- `harness-ui-selftest`：
  - `gateWbMax` 增加 `sumSH` / `sumCH`（阻断摘要是否被内部裁切）；
  - 1366 流程新增 `wbAtGate: true`（到达闸门后打开工作台并拖到 560px 再关闭）；
  - 新增检查 `1366-workbench-max-compact`：`wbW >= 560`、`centerW >= 540`、topbar 无溢出、标题 ≥40px、`LOCAL · HARNESS` 隐藏、摘要无内部裁切、阶段名隐藏、页面无横向溢出。共 **79 项**。

## 3. 验证

- 实测（1366×768 + 工作台 560px）：`centerW 562`、`wbW 560`、`topbar 562/562`、`titleW 266`（修复前 92）、`rightW 270`、`envVisible false`、`namesVisible 0`、摘要 3 条完整；截图 `ag-02-1366-wb560.png`（修复后）。
- 实测（1440×900 + 工作台 560px）：`centerW 636`、`titleW 166`、`rightW 430`，不触发紧凑规则，无溢出。
- 实测（1024×768 + 工作台 560px）：`centerW 420`、`wbW 360`（钳制生效）、`titleW 124`（T-60 断言继续通过）。
- `harness-ui-selftest` → **79/79**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹（本波合并时；T-62 wave-20 已追加窄中间列欢迎卡单列规则，最终指纹见 `design/t-62-harness-wave20.md`）

- Harness **783,187 B / `63b62bd7…2e9f`**；落地页 **39,089 B / `4c73a595…142c`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 仅调整容器查询上限；T-60 的宽度钳制与其余规则不变。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
