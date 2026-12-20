# T-62 · Harness wave-20：窄中间列欢迎卡入口单列

> 前置：T-61 已合并 main `6b8fa9e` 并部署。本轮复查「空闲态 + 工作台展开」这一未被 6 视口流程覆盖的组合：1024×768 下打开工作台（中间列 432px、欢迎卡 376px）时，欢迎卡两个入口按钮被压成 153px 两列，标签竖排换行、按钮高 299px。

## 1. 评审发现

1. 1024×768 空闲态 + 工作台展开：`centerW 432`、`welcomeW 376`、`.welcome-entries` 两列 `153px 153px`，两个 `.welcome-entry-btn` 高度均为 **299px**；截图 `ah-01-idle-wb-1024.png`（修复前）可见「快速画 / 像（本 / 地 / CSV）」「证据链 / 研究 / （内置 / 演示）」被挤成竖排，远看像布局损坏。
2. 根因：`styles.css` 只在移动端媒体查询里把 `.welcome-entries` 改单列；桌面中间列被工作台压窄时（容器查询范围 ≤580px）没有对应规则。
3. 1440 默认（欢迎卡 820px）、1366/1280 默认（中间 774/688 → 欢迎卡 ~716/630）、1024 工作台关闭（欢迎卡 724px）均正常，无需处理。

## 2. 改动（全部 `src/ui/harness.css` 容器查询内）

在 `@container center (min-width:360px) and (max-width:580px)` 中追加：

```css
  .welcome-entries{grid-template-columns:1fr;gap:8px}
  .welcome-entry-btn{min-height:64px;padding:10px 12px;border-radius:11px}
  .welcome-entry-btn .we-label{font-size:13px}
  .welcome-entry-btn .we-hint{font-size:11.5px;line-height:1.45}
```

- 与 T-59~T-61 的紧凑规则共用同一容器查询条件，任何导致中间列 ≤580px 的组合都会生效；
- `.welcome-mechs` 仅在 ≥1200px 为三列，1024 下原本就是纵向堆叠，无需额外规则。

### `tests/redteam/harness-ui-selftest.mjs`

- `runViewport` 新增 `wbAtIdle`：空闲态先打开工作台测量欢迎卡入口（列数、按钮高度、页面溢出）再关闭；
- 1024 流程启用 `wbAtIdle`，新增检查 `1024-idle-welcome-stack`：`cols === 1`、两个按钮、最大高度 ≤140px、无横向溢出。共 **80 项**。

## 3. 验证

- 实测（1024×768 空闲 + 工作台展开）：`.welcome-entries` 单列 `318px`，按钮高 **92 / 75px**（修复前 299 / 299），`overflowDoc 0`；截图 `ah-01-idle-wb-1024.png`（修复后）。
- `harness-ui-selftest` → **80/80**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **783,428 B / `c03091af…8687`**；落地页 **39,089 B / `2fa446b0…68e2`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 仅作用于中间列容器 360–580px；移动端 ≤420 的既有单列规则与桌面宽屏保持原样。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
