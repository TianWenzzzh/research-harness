# T-59 · Harness wave-17：1024–1180 + 工作台展开的中间列挤压修复

> 前置：T-56 已合并 main `66676e5` 并部署。本轮复查「1024 视口 + 打开工作台」这一此前未被 6 视口流程覆盖的状态，发现三处真实挤压缺陷。

## 1. 评审发现（1024×768、三栏 244 + 432 + 348）

1. **顶栏溢出**：`.topbar` clientWidth 432 / scrollWidth 454（溢出 22px），`.title-wrap` 宽度被压到 **0px**（任务标题完全不可见），右侧「工作台」按钮被工作台面板裁切。
2. **阻断摘要内部裁切**：摘要宽 376px，3 条阻断换行后 `scrollHeight = 137 > clientHeight = 110`（受 `styles.css` `max-height:148px; overflow-y:auto` 限制），第 3 条「无依据」只露出半行。
3. **阶段轨/读数截断**：阶段名被截成「界定… 证据… 研究…」，`#stageNow` 被压到 141px 且 `.sn-text` 省略。
4. 768 视口下工作台是抽屉覆盖层，不挤压中间列（topbar 768/768、名称完整），无需处理；1024–1180 工作台关闭时中间列 ≥ 780px，也正常。

## 2. 改动（全部 `src/ui/harness.css`）

```css
@media (min-width:1024px) and (max-width:1180px){
  .app:not(.wb-closed) .topbar{padding-left:10px;padding-right:10px;gap:6px}
  .app:not(.wb-closed) .topbar .harness-env{display:none}
  .app:not(.wb-closed) .topbar .hcmd-label{display:none}
  .app:not(.wb-closed) .progress-head .pt{display:none}
  .app:not(.wb-closed) #blockerSummary{max-height:220px}
  .app:not(.wb-closed) .stages{min-width:0;gap:4px}
  .app:not(.wb-closed) .stage .stage-top{justify-content:center;gap:0}
  .app:not(.wb-closed) .stage .stage-name{display:none}
  .app:not(.wb-closed) .stage .stage-dot{width:100%;height:20px;border-radius:6px;font-size:10px;letter-spacing:0}
}
```

仅在工作台展开（`.app:not(.wb-closed)`）且视口 1024–1180 时生效：
- 顶栏只保留 ⌘K 图标、「等待你拍板」状态与「工作台」按钮 → 标题恢复 136px、topbar 432/432 无溢出；
- 进度头隐藏「研究流程 · 7 阶段」，`#stageNow` 宽度 141 → 253px 完整显示「06 / 07 · 审稿 · 等待人工闸门」；
- 阻断摘要上限 148 → 220px，3 行完整（137/137）；
- 阶段轨复用编号/勾选步进条（与 ≤420 一致），完整名称由 `#stageNow` 承担。

### `tests/redteam/harness-ui-selftest.mjs`

- 1024 视口流程新增 `wbAtGate: true`：到达闸门后打开工作台并切到「证据与主张」，测量 `gateWb`（topbar 宽/滚动宽、标题宽、摘要 scrollHeight/clientHeight、`.sn-text` 是否省略、可见阶段名数、工作台可见、页面溢出），随后关闭工作台继续原流程。
- 新增检查 `1024-gate-workbench-compact`：工作台可见、topbar 无溢出、标题 ≥40px、摘要无内部裁切、`snTextClip === false`、阶段名隐藏、页面无横向溢出。共 **77 项**。

## 3. 验证

- 实测（1024×768 + 工作台展开）：`topbar 432/432`、`titleW 136`、`sumSH 137 = sumCH 137`、`snW 253`（`.sn-text` 不省略）、`namesVisible 0`、`overflowDoc 0`。
- `harness-ui-selftest` → **77/77**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 截图：`af-01-gate-1024.png`、`af-02-gate-wb-1024.png`（修复后）、`af-01-gate-768.png`、`af-02-gate-wb-768.png`（抽屉不受影响）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹（本波合并时；T-60 wave-18 已把本波的视口媒体查询升级为容器查询 + 宽度钳制，最终指纹见 `design/t-60-harness-wave18.md`）

- Harness **782,905 B / `e198b220…7d6d`**；落地页 **39,089 B / `02bfb547…a3c0`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 仅 1024–1180px 且工作台展开时收紧；1440/1280/1366 与工作台关闭态保持原样（`LOCAL · HARNESS`、阶段名、`.pt` 均保留）。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
