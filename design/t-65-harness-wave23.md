# T-65 · Harness wave-23：581–720 中间列边界（阶段轨编号化 + 欢迎卡入口单列）

> 前置：T-64 已合并 main `4911560` 并部署。本轮系统性复查 1200–1440 工作台展开（默认 348 / 拖宽 560）与 1160/1180/1200 边界，定位到 T-60/T-62 紧凑规则（`≤580`）之上的边界缺口。

## 1. 评审发现

1. **阶段名在 center 581–705 被截断**：
   - 实测 1180×800 + 工作台展开（center 588）：7 个阶段名中 6 个 `scrollWidth > clientWidth`——「界定问题 46/41」「证据侦察 46/41」「研究设计 46/41」「数据分析 46/41」「证据链草稿 58/41」「定稿与导出 58/41」；
   - 1200×800 + 展开（center 608）：同样 6/7 截断（48/44、60/44）；1280×800 + 展开（center 688）：5 字名 58/55.6 仍差 2px；
   - 根因：名称宽度 = `(center − 68) / 7 − 33`，5 字名需 ≥58px → center ≥ 705；而 T-60 的编号步进条只在 `≤580` 生效。
2. **欢迎卡两入口在 center 581–676 被压窄**：
   - 1180 + 展开：两列各 231px、按钮高 **157px**；1200 + 展开：241px、**145px**；1220–1260（center 628–668）：251–271px、**126px**；桌面两列基准为 107px（1280 展开 281px）。
3. 已确认正常、不改：1160 + 展开（center 568 ≤580 → 已有单列 454px / 75px、编号步进条）；1280 展开（688）欢迎卡两列 281px / 107px；1366 展开（774）7 个名称完整（67.9px）；1024 工作台关闭（center 780）；1440 展开/关闭。

## 2. 改动（`src/ui/harness.css` 末尾追加）

```css
@container center (max-width:720px){
  .stages{min-width:0;gap:4px}
  .stage .stage-top{justify-content:center;gap:0}
  .stage .stage-name{display:none}
  .stage .stage-dot{width:100%;height:20px;border-radius:6px;font-size:10px;letter-spacing:0}
}
@container center (min-width:581px) and (max-width:680px){
  .welcome-entries{grid-template-columns:1fr;gap:8px}
}
```

- 阶段轨：≤720 与 ≤580 同口径改用编号/勾选步进条（完整阶段名由 `#stageNow` 承担）；720–774 之间名称宽度 60–68px 均可完整显示，不再截断。
- 欢迎卡：581–680 单列（全宽 474–564px，按钮高 86–88px）；≤580 沿用 T-62 的紧凑单列（75px）；≥681 两列 276px+（107px）。

### `tests/redteam/harness-ui-selftest.mjs`

- 新增 1180×800 视口（`{ flow: true, wbAtGate: true, wbAtIdle: true }`）；1280×800 增加 `wbAtGate`；
- 新增 `1180-welcome-single-col`（`cols 1`、按钮高 ≤100、无溢出）、`1180-gate-rail-compact`（编号轨、顶栏 588/588、摘要 137/137、`#stageNow` 不截断）、`1280-workbench-rail-compact`（center 688 编号轨、顶栏 688/688、摘要 137/137）、`1366-gate-rail-names`（center 774 仍 7 个完整名称）。共 **98 项**。

## 3. 验证

- 实测（修复后）：1180 展开 idle 单列 474px / 86px（原 231px×2 / 157px）、gate 编号轨 `clipped []`（原 6/7）；1200 展开 idle 494px / 88px（原 241×2 / 145px）、gate `clipped []`；1280 展开 idle 两列 281px / 107px（不变）、gate 编号轨；1366 展开 7 个名称、1366 拖宽到 560 编号轨；1440 展开 7 个名称。
- `harness-ui-selftest` → **98/98**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **787,708 B / `95fa3c73…4794`**；落地页 **39,089 B / `ba7f1b32…0e65`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 仅作用于 `.center` 容器宽度；移动端 ≤420 与 ≥721 宽屏保持原样。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
