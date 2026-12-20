# T-74 · Harness wave-30：矮视口新建 / 快速画像弹窗底部操作条吸底

> 前置：T-73 已合并 main `04f8dd7` 并部署。本轮在 T-73 的横屏手机（844×390、667×375）基础上补测弹窗与抽屉，发现「快速画像 / 新建研究」弹窗主操作落在折叠线以下。

## 1. 评审发现（真实 Chrome 实测）

- `#newModal .modal` 在桌面与横屏手机上 `max-height: calc(100vh - 72px)`：844×390 时弹窗高 318px（clientHeight 316），而「快速画像」表单内容 364px（clientHeight 316 / scrollHeight 364）：
  - 底部 `.modal-foot`（「生成基础画像（本地） / 取消」）位于 top 382 / bottom 417，**整行在弹窗折叠线（bottom 382）以下**，首屏看不到主操作，也没有滚动提示；
  - 667×375 弹窗 303px（clientHeight 301），footer top 382 / bottom 417，同样在折叠线以下（bottom 367）。
- 对照：导出弹窗 `#exportModal` 采用「`.modal-body` 滚动 + `.modal-foot` 固定」结构，底部操作条始终可见；`#newModal` 是整块 `.modal` 滚动，footer 随内容滚走。
- 同时验证未发现问题的部分：844×390 / 667×375 的命令面板（dialog 328/315 高，列表内部滚动，页脚与关闭可见）、工作台抽屉（370×390 / 370×375 全高，面板滚动，关闭可见）、侧栏抽屉（286 宽，overflow-y auto，关闭可见）、导出弹窗（body 滚动 + footer 固定，关闭可见）、toast（紧凑 composer 上方 12/10px，`--composer-h` 随 ResizeObserver 更新）；960×600 / 720×450（150% / 200% 缩放的等效视口）内容区 430/388 与 280/238，无横向溢出。

## 2. 改动（`src/ui/harness.css` 末尾追加）

```css
@media (max-height:600px) and (min-width:421px){
  #newModal .modal-foot{
    position:sticky;bottom:-16px;z-index:3;
    background:linear-gradient(180deg,rgba(16,23,34,.98),#0D131C);
    padding:10px 16px 26px;margin:10px -16px -16px;
    border-top:1px solid rgba(255,255,255,.08);
    border-radius:0 0 16px 16px;
  }
}
```

- `bottom:-16px` + 26px 底内边距：被滚动容器裁掉的 16px 正好是留白，按钮下方仍保留 10px 视觉留白；负外边距（-16px）对齐弹窗 16px 内边距，背景取弹窗渐变底部 `#0D131C`，圆角与弹窗一致。
- 仅 `max-height:600px and min-width:421px` 生效：≤420 时 footer 是两行全宽按钮（`.modal-foot{flex-direction:column}`），不吸底以免占掉矮屏弹窗近三分之一；640 及以上（含 1440/768 等既有视口）完全不变（footer 仍为 static）。
- 仅 CSS，不改 DOM / JS / 文案 / 语义。

### `tests/redteam/harness-ui-selftest.mjs`

- `quick` 流程新增表单态 `formFoot`（footer position、主按钮是否完整在弹窗内、modalCh/modalSh）与结果态 `footSticky` / `footInView` / `modalCh` / `modalSh`。
- 844×390 视口启用 `quick: true`（跑完整快速画像流程）。
- 新增 `844x390-quick-footer-sticky`：结果态 2 幅图表无横向溢出、标题 sticky、关闭可见、footer sticky 且主按钮在弹窗内、弹窗可滚动；表单态 footer sticky 且主按钮在弹窗内、表单可滚动。共 **131 项**。

## 3. 验证

- 实测（修复后）：
  - 844×390 表单态：`formFoot {"sticky":"sticky","inView":true,"modalCh":316,"modalSh":391}`（footer top 312 / bottom 385，主按钮 322–354 完整可见）。
  - 844×390 结果态：`footSticky sticky`、`footInView true`、图表 2 幅 `chartOverflow 0`、`headSticky sticky`、`closeVisible true`、`modalWidth 812`、`modalCh 316 / modalSh 1820`。
  - 667×375：表单与结果态 footer 均 `footIn true`（t 297 / b 370，弹窗 bottom 367）。
  - 1440：`footSticky static`、`formFoot.sticky static`、`modalWidth 880` 不变。
- `harness-ui-selftest` → **131/131**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **797,673 B / `4f46f01c6f89570c58f72329fcc56919805b3ee2b91536f7637f1e95bb2277d9`**（短 `4f46f01c…77d9`）；落地页 **39,089 B / `c2f9245e95ac2ae1e030f52a0bf6e62d2b3998953659a8081192a1cbf242c56b`**（短 `c2f9245e…c56b`）；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 仅新增 `max-height:600px and min-width:421px` 的 CSS 规则，不改任何交互语义与 640+ 视口布局。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
