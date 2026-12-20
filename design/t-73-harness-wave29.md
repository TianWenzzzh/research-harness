# T-73 · Harness wave-29：横屏手机 / 矮视口（高度 ≤600px）紧凑布局

> 前置：T-72 已合并 main `bbd29b4` 并部署。本轮补测此前未覆盖的横屏手机与小屏竖屏（844×390、667×375、320×568），发现内容区被 chrome 挤到 13–31px。

## 1. 评审发现（真实 Chrome 实测）

| 视口 | 状态 | 顶栏 | 阶段区 | 闸门条 | composer | **内容区** |
| --- | --- | --- | --- | --- | --- | --- |
| 844×390（iPhone 横屏） | 空闲 | 51 | 95 | 0 | 158 | **86**（欢迎卡 546 高） |
| 844×390 | 闸门 | 51 | 95 | 55 | 158 | **31** |
| 667×375（SE 横屏） | 空闲 | 51 | 98 | 0 | 158 | **68** |
| 667×375 | 闸门 | 51 | 98 | 55 | 158 | **13** |
| 320×568（SE 竖屏） | 闸门 | 75 | 82 | 82 | 204 | **125** |

- 844×390 闸门态：内容区 31px 只露出「阻断摘要」标题；667×375 仅 13px，等于不可用；空闲态欢迎卡也只能看到一条顶边。
- 根因：顶栏、阶段区（读数 + 阶段轨 + gate-rail）、红色固定条与 composer（输入框 44 + 路线说明 + 两行控制 + 辅助行）都是固定高度，在 390px 高的视口里合计 359px。
- 另外 320×568 的 composer 高达 204px（输入框 44 + 路线说明两行 + 两行按钮 + 辅助行），内容区仅 125px。

## 2. 改动（`src/ui/harness.css` 末尾追加，仅 `max-height:600px` 生效）

```css
@media (max-height:600px){
  .topbar{padding-top:6px;padding-bottom:6px}
  .progress-wrap{padding-top:5px;padding-bottom:5px}
  .progress-head{margin-bottom:4px}
  .gate-rail{display:none}
  .stages{min-width:0;gap:4px}
  .stage{padding:2px 4px 3px}
  .stage .stage-top{justify-content:center;gap:0}
  .stage .stage-name{display:none}
  .stage .stage-dot{width:100%;height:20px;border-radius:6px;font-size:10px;letter-spacing:0}
  .gate-fixed-bar{padding:4px 10px;gap:8px;margin-top:4px}
  .gate-fixed-bar .gfb-btn{min-height:28px;padding:4px 10px}
  .blocker-summary{position:static}
  .composer{padding-top:6px;padding-bottom:6px}
  .composer-inner{padding-top:6px;padding-bottom:6px}
  .input-row textarea{height:34px;min-height:34px;max-height:34px;padding:6px 10px;line-height:20px;white-space:nowrap;overflow-x:hidden;overflow-y:hidden}
  .composer-route-note{display:none}
  .control-row{margin-top:6px}
  .control-left .btn{min-height:36px;padding:6px 12px}
  .control-right{display:none}
}
@media (max-height:600px) and (min-width:480px){
  .composer-inner{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px}
  .input-row{grid-column:1;min-width:0}
  .control-row{display:contents}
  .control-left{grid-column:2;grid-row:1;display:flex;flex-wrap:nowrap;gap:6px;width:auto}
  .control-left .btn{width:auto;min-height:32px}
}
```

- 顶栏/阶段区/闸门条收紧：隐藏 `gate-rail`（闸门态由红色固定条提示；`gateTechDesc` 仍保留给读屏），阶段轨改为编号药丸（与 ≤720 容器一致）。
- composer：隐藏路线说明（`aria-describedby` 仍可读）与右侧辅助行（单步/重置仍可从 ⌘K 命令面板执行）；宽度 ≥480 时输入框与运行/暂停同一行（158→63），<480 时按钮保持下一行，避免 320 宽把输入框挤到 ~100px。
- 输入框 34px 单行：`line-height:20px` + `nowrap` + `overflow:hidden`，避免自动增高被 `max-height` 截断时出现半行残影。
- 阻断摘要 `position:static`：矮视口里不再吸顶占掉大半个内容区；`scrollFindingIntoView` / `ensureGateFormVisible` 读取 `position==='sticky'` 计算偏移，自动退化为 0，行为一致。
- 仅高度 ≤600px 生效；640 及以上（含 320×720、768×1024、1024×768…1920×1080 等全部既有自检视口）完全不变。

### `tests/redteam/harness-ui-selftest.mjs`

- 新增 `metrics.chrome`（空闲：topbar/progress/stream/composer/gateRail/textarea 高、输入框与按钮是否同一行）与 `metrics.gateChrome`（闸门：stream/composer/alert、摘要 position、同行判断）。
- 新增 844×390 与 320×568 两个视口（`flow: true`）与断言：
  - `844x390-landscape-compact`：空闲 stream ≥200、composer ≤70、gateRail 0、同行；闸门 stream ≥160、composer ≤70、摘要 static、同行；无横向溢出。
  - `320x568-portrait-compact`：空闲 stream ≥300、composer ≤115、gateRail 0；闸门 stream ≥240、composer ≤115、摘要 static；无横向溢出。
- 共 **130 项**。

## 3. 验证

- 实测（修复后）：
  - 844×390：空闲 stream **220**（原 86）、闸门 **178**（原 31）；topbar 45、progress 63、composer 63（原 158）、闸门条 42；`inlineControls true`、`sumPos static`、`overflowDoc 0`。
  - 667×375：空闲 **204**（原 68）、闸门 **162**（原 13）；composer 63。
  - 320×568：空闲 **324**（原 229）、闸门 **256**（原 125）；composer 103（原 204）、闸门条 67；输入框 34px 单行无残影。
  - 1440×900 / 1920×1080：`chrome` 与 T-72 完全一致（topbar 58、progress 86、composer 158、gateRail 16、摘要 sticky、textarea 44）。
- `harness-ui-selftest` → **130/130**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **796,373 B / `f1cf1bb2fb1e2c21a17d084c3c6d26c6456f00c2f8b3bd9f7efd1e1eb79aab14`**（短 `f1cf1bb2…ab14`）；落地页 **39,089 B / `b863ff7715d1154f81569e1cb86cf9436bf16e2b7e3939b2b85170bc75046b2f`**（短 `b863ff77…6b2f`）；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 仅新增高度 ≤600px 的媒体查询，不改任何 DOM、JS、文案与交互语义；隐藏的辅助项仍可从 ⌘K 命令面板访问。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
