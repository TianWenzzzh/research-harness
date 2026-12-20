# T-60 · Harness wave-18：工作台宽度钳制 + 中间列容器查询

> 前置：T-59 已合并 main `054dccb` 并部署。本轮继续沿「未覆盖状态」排查：1024 下把工作台从 348px 拖到上限 560px 时，中间列只剩 220px，顶栏溢出 66px、标题消失、阶段胶囊/阻断摘要/闸门板全部被压坏。T-59 的视口媒体查询无法覆盖「工作台被拖宽」这一变量，因此升级为中间列容器查询 + 网格宽度钳制。

## 1. 评审发现

1. 1024×768、工作台键盘 `End` 拖到 560px：`centerW 220`、`topbarCw 220 / topbarSw 286`（溢出 66px）、`titleW 0`；截图 `ag-01-1024-wb560.png`（修复前）可见顶栏「工作台」按钮被裁、阶段 06/07 被截、阻断摘要只剩分类标签、用户消息被压成一条。
2. 1280 下拖到 560px 时中间列 476px，同样低于 T-59 的视口条件（>1180 不触发），顶栏右侧 430px 会把标题压到约 6px。
3. 根因：工作台宽度（300–560px）与视口宽度共同决定中间列宽度，用视口媒体查询无法稳定命中「中间列变窄」这一真实条件。

## 2. 改动（全部 `src/ui/harness.css`）

### 2.1 桌面网格钳制工作台宽度

```css
@media (min-width:1024px){
  .app{grid-template-columns:244px minmax(0,1fr) min(var(--wb-width,348px), calc(100vw - 664px))}
  .app.wb-closed{grid-template-columns:244px minmax(0,1fr)}
}
```

- 第三列上限 = `100vw − 244(侧栏) − 420(中间列下限)`；1024 下用户拖到 560 时实际渲染 360px，中间列保持 420px；1280 下 560px 仍可用（中间 476px）。

### 2.2 中间列容器查询（取代 T-59 的 `@media (min-width:1024px) and (max-width:1180px)`）

```css
.center{container-type:inline-size;container-name:center}
@container center (min-width:360px) and (max-width:540px){
  .topbar{padding-left:10px;padding-right:10px;gap:6px}
  .topbar .harness-env{display:none}
  .topbar .hcmd-label{display:none}
  .progress-head .pt{display:none}
  #blockerSummary{max-height:220px}
  .stages{min-width:0;gap:4px}
  .stage .stage-top{justify-content:center;gap:0}
  .stage .stage-name{display:none}
  .stage .stage-dot{width:100%;height:20px;border-radius:6px;font-size:10px;letter-spacing:0}
}
```

- 以 `.center` 实际宽度（而非视口宽度）为条件：1024 默认（432）、1024 拖宽（420）、1280 拖宽到 560（476）都会自动启用紧凑头部/步进条/摘要上限；≥541px（1440 默认 848、1440 拖宽 636、1366 默认 774、1280 默认 688、768/320 移动端）保持原样。
- 下限 360px 避开 ≤420 移动端规则（320 视口不触发，保留 22px 胶囊与 `#stageNow` 独占行）。
- `.stream-inner` 原有无名 `@container (max-width:1000px)` 仅作用于闸门板且 `.stream-inner` 是更近容器，不受影响。

### 2.3 测试

- `harness-ui-selftest` 的 1024 `wbAtGate` 流程在测量默认宽度后，聚焦 `#wbResizer` 触发 `End`（请求 560px），新增 `gateWbMax` 测量与检查 `1024-workbench-width-clamp`：`centerW >= 420`、`wbW <= 360`、topbar 无溢出、标题 ≥40px、`LOCAL · HARNESS` 隐藏、阶段名隐藏、页面无横向溢出。共 **78 项**。

## 3. 验证

- 实测（1024×768 + 工作台请求 560px）：`centerW 420`、`wbW 360`、`topbarCw 420 / topbarSw 420`、`titleW 124`、`envVisible false`、`namesVisible 0`、`overflowDoc 0`；截图 `ag-01-1024-wb560.png`（修复后）标题、⌘K、状态、工作台按钮、7 段步进条、3 条阻断完整可见。
- 1024 默认 348px：`topbar 432/432`、`titleW 136`、`sumSH 137 = sumCH 137`、`snW 253`（同 T-59 断言，继续通过）。
- `harness-ui-selftest` → **78/78**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹（本波合并时；T-61 wave-19 已把容器查询阈值提高到 580px，最终指纹见 `design/t-61-harness-wave19.md`）

- Harness **783,187 B / `c815fdaf…0602`**；落地页 **39,089 B / `3500e9a3…141d`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 已知小取舍：1024 下把工作台拖过 360px 后，`--wb-width` 变量与 `aria-valuenow` 仍记录用户请求值（最大 560），实际渲染钳制在 360；不影响布局与操作，后续如需可同步钳制逻辑。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
