# T-67 · Harness wave-25：581–740 中间列边界顶栏让位研究问题标题

> 前置：T-66 已合并 main `57b85ab` 并部署。本轮复查 1180/1280/1366 + 工作台展开的顶栏空间分配。

## 1. 评审发现

- 1180×800 + 工作台展开（center 588）时顶栏右侧四项固定占 **430px**（⌘K 命令 75 + LOCAL·HARNESS 125 + 状态 chip 108 + 工作台 98 + 间距 24），研究问题标题（39 字，自然宽 600px）只剩 **118px**——仅显示约 7 字「在葡萄牙两所…」，副标题「演示内置 · 离线 · 0 模型调用」自然宽 177px 也被截断。
- 1280×800 + 展开（center 688）：标题 218px（约 13 字），同样被环境徽标挤占。
- 1366×800 + 展开（center 774）：标题 304px、环境徽标可见，正常。
- 根因：T-60 的紧凑顶栏（隐藏 `.harness-env` 与 `.hcmd-label`、内边距 10px、gap 6px）只在 `≤580` 生效，581–740 之间无规则。

## 2. 改动（`src/ui/harness.css` 末尾追加）

```css
@container center (min-width:581px) and (max-width:740px){
  .topbar{padding-left:10px;padding-right:10px;gap:6px}
  .topbar .harness-env{display:none}
  .topbar .hcmd-label{display:none}
}
```

- 与 ≤580 同口径：右侧 430 → **270px**（⌘K 图标 47 + chip 108 + 工作台 98 + 间距 18），标题可用宽度 = center − 20 − 270 − 12。
- 离线环境信息仍可见于侧栏页脚「离线运行 · 0 模型调用」与落地页；⌘K 按钮保留快捷键提示。

### `tests/redteam/harness-ui-selftest.mjs`

- `metrics.gateWb` 增加 `envVisible`；
- `1180-gate-rail-compact` 增加 `envVisible === false && titleW >= 280`；`1280-workbench-rail-compact` 增加 `envVisible === false && titleW >= 380`；`1366-gate-rail-names` 增加 `envVisible === true && titleW >= 300`。共 98 项（数量不变）。

## 3. 验证

- 实测（修复后）：1180 展开 → 顶栏右侧 270、title-wrap **292px**（原 118）、副标题 292 完整（原 177 被截）；1280 展开 → title-wrap **392px**（原 218）；1366 展开 → 顶栏不变（右侧 430、标题 304、环境徽标可见、命令文字可见）。截图 `am-1180-gate-wb.png`。
- `harness-ui-selftest` → **98/98**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **789,178 B / `3cf7f569…8685`**；落地页 **39,089 B / `671af68e…85b0`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 仅作用于 `.center` 容器 581–740px；≤580 与 ≥741 规则不变。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
