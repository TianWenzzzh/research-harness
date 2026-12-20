# T-56 · Harness wave-16：≤420px 七段阶段步进条

> 前置：T-53 已合并 main `3cf3f24` 并部署。本轮复查 320 窄屏闸门/就绪截图时，发现阶段轨 7 个阶段名全部被截断为「已定… 证据… 研究… 数据… 证据… 审稿… 定稿…」，是窄屏最显眼的粗糙点。

## 1. 评审发现

1. `styles.css` 中 `.stages{grid-template-columns:repeat(7,minmax(0,1fr));min-width:520px}`：320 视口下阶段轨实际宽 520px（可横向滚动、带右侧渐隐遮罩），每列约 70px；`.stage-name` 被压到 2 个汉字 + 省略号。
2. 320 下 `#stageNow` 已独占一行显示完整读数（如「06 / 07 · 审稿 · 等待人工闸门」），阶段名在步进条上重复且被截断，信息增益低、观感差。
3. 1440/768/1024 下阶段名完整显示，无问题，只需处理 ≤420 的紧凑断点。

## 2. 改动（全部 `src/ui/harness.css`，不改 `app.js` / `styles.css`）

```css
@media (max-width:420px){
  .stages{min-width:0;gap:3px}
  .stage{padding:3px 2px 4px}
  .stage .stage-top{justify-content:center;gap:0}
  .stage .stage-name{display:none}
  .stage .stage-dot{width:100%;height:22px;border-radius:7px;font-size:10.5px;letter-spacing:0}
}
```

- 7 段等宽一屏放下（实测 `.progress-scroll` scrollWidth = clientWidth = 296，无横向滚动）；
- 每段为 36×22 圆角胶囊：已完成显示勾选图标、当前/等待/就绪显示编号并保留原有蓝/青/琥珀/绿配色与进度条发光；
- 完整阶段名由 `#stageNow` 实时读数承担，`title` 与 `aria-label` 仍保留全名（无障碍语义不变）。

### `tests/redteam/harness-ui-selftest.mjs`

- 基础 metrics 新增 `stageRail`（阶段数、`.progress-scroll` 滚动宽/可视宽、可见 `.stage-name` 数、`.stage-dot` 最小宽度）。
- 新增检查 `stage-rail-responsive`：1440 可见名称 = 7；320 名称 = 0、阶段数 = 7、无横向滚动、胶囊最小宽 ≥24px。共 **76 项**。

## 3. 验证

- `harness-ui-selftest` → **76/76**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 截图：`ae-01-320-idle.png`（空闲 01–07 胶囊 + 「01 / 07 · 界定问题 · 待开始」）、`ae-02-320-gate.png`（01–05 勾选、06 琥珀激活、07 灰置 + 「06 / 07 · 审稿 · 等待人工闸门」）；1440 名称保持完整（selftest 断言）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹（本波合并时；T-59 wave-17 后的最终指纹见 `design/t-59-harness-wave17.md`）

- Harness **781,392 B / `6d811497…6208`**；落地页 **39,089 B / `e82659e9…f167`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 仅作用于 `max-width:420px`；≥421px 阶段轨保持原样（含名称）。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
