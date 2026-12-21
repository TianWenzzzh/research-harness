# T-85 · Harness wave-41：命令面板 ≤420px 关闭按钮靠右

> 前置：T-84 已合并 main `94d8f50` 并部署。本轮复查 320 宽截图（`t80-palette-320x568.png`）发现离线 Harness 命令面板在窄屏下关闭按钮位置异常。

## 1. 评审发现

- `.hp-head` 为 `display:flex;align-items:center;gap:10px`，桌面端由 `.hp-desc{flex:1}` 撑开，把 `.hp-close` 推到最右侧（距右 15px）。
- `@media (max-width:420px)` 中 `.hp-desc{display:none}` 隐藏提示后，`.hp-head` 只剩 `.hp-title` 与 `.hp-close`，关闭按钮紧贴标题左侧（`Harness 命令  ×`），与桌面端右上角关闭位置不一致；320×568 与 320×720 均复现。
- 其余 320 视觉复查（落地页、云端入口/工作区/闸门/导出、离线欢迎/新建/快速画像/导出预览）无异常。

## 2. 改动

### `src/ui/harness.css`

```css
.hp-close{
  width:26px;height:26px;border-radius:8px;border:1px solid rgba(255,255,255,.10);background:rgba(255,255,255,.04);
  color:#B3BFD1;font-size:16px;line-height:1;display:inline-flex;align-items:center;justify-content:center;flex:none;
  margin-left:auto;
}
```

- 桌面端 `.hp-desc{flex:1}` 仍生效，`.hp-close` 距右保持 15px 不变；≤420px 时由 `margin-left:auto` 推至右上角。

### `tests/redteam/harness-ui-selftest.mjs`

- `runViewport` 新增 `metrics.paletteAlign`：点击 `#btnHarnessCmd` → 测量 `.hp-dialog` 与 `#hpClose` 的 `rightGap`、`closeInRightHalf`、`descShown` → Escape 关闭。
- 全部 10 个视口新增 `palette-close-align:<id>` 断言（`has && rightGap <= 24 && closeInRightHalf`）。共 **145 项**。

## 3. 验证

- 实测 `paletteAlign`：1440/1920/844/1280/1180/1366/1024/768 `descShown:true, rightGap:15, closeInRightHalf:true`；320×568 / 320×720 `descShown:false, rightGap:15, closeInRightHalf:true`。
- `harness-ui-selftest` → **145/145**；`g3_material_check --strict` → **25/25**；Node 292/292；`check.mjs` ok；`privacy_scan.mjs` 0 命中；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` 仅已知非阻断 P2 `site-link-count-zero`。
- 部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **804,240 B / `28bc02dcd66693ad2963a41a8d46e1d152a0333196544b4bf149b7f63dca4428`**（短 `28bc02dc…4428`；原 804,220 B / `6f14522b…4d60`）；落地页 **39,089 B / `e900de9cd5e07ad7550ce4431261cfc1ceed8337cc1240b11f64b1ecc10556dc`**（短 `e900de9c…56dc`）；云端 172,302 B / `a0fc302b…ba7a`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 不改变核心语义、DOM 结构、aria 与键盘顺序。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
