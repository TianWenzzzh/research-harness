# T-78 · Harness wave-34：对话流审稿卡非阻断待处理行状态词去重

> 前置：T-77 已合并 main `cbfd535` 并部署。本轮用 1440×900 全状态自动化审计（欢迎态 → 闸门态 → 工作台四页签 → 接受全部阻断 → 导出弹窗）扫描全页标签包含关系、重复词、裁剪与中英混排，发现对话流审稿卡仍有一处与 T-68/T-77 同类的状态词重复。

## 1. 评审发现

- 对话流 06 审稿卡（`reviewCardHTML()`，`app.js` L1136–1152）的每行 `.review-row > .rr-top` 依次渲染：
  1. 严重级别标签：`阻断`（blocker）或 `建议`（major/minor）；
  2. 技术 ref chip（`fnd-xxx`、`clm-xxx`）；
  3. 状态标签 `.tag.f-status`：`待处理 · 阻断` / `待处理 · 建议`。
- T-68 的规则只匹配 `.review-row.blocker .rr-top`——只有 open blocker 会带 `.blocker` 类；建议级（major/minor）待处理行没有 `.blocker`，因此仍同时显示 **`建议`** 与 **`待处理 · 建议`**。
- 1440 实测（闸门态）`#reviewCard` 共 5 行：3 行阻断 + 2 行建议；2 行建议级待处理行存在重复（`subset` 审计命中 `div.rr-top` ×2）。
- 约束：不能改 `src/ui/app.js`（legacy 逐字节不变），因此继续在 Harness 专属层 `harness.js` + `harness.css` 解决。

## 2. 改动

### `src/ui/harness.js`：`initFindingDedupe()` 扩展到 `.review-row`

```js
function mark(root) {
  if (!root || !root.querySelectorAll) return;
  Array.prototype.forEach.call(root.querySelectorAll('.fd-item, .review-row'), function (item) {
    if (item.hasAttribute('data-status')) return;
    var st = item.querySelector('.fd-top > .f-status, .rr-top > .f-status');
    if (!st) return;
    item.setAttribute('data-status', String(st.textContent || '').indexOf('待处理') === 0 ? 'open' : 'done');
  });
}
mark(document);
if (!window.MutationObserver) return;
[byId('wbPanel'), byId('streamInner') || byId('stream')].forEach(function (host) {
  if (!host) return;
  new MutationObserver(function () { mark(host); }).observe(host, { childList: true, subtree: true });
});
```

- 观察对象从仅 `#wbPanel` 扩展为 `#wbPanel` + `#streamInner`（对话流审稿卡所在容器），每个容器各自 `mark(host)`，避免全页扫描。
- 按 `.f-status` 文案前缀「待处理」标记 `data-status="open"/"done"`，不依赖颜色类（open 与 overridden 的 major 同为 `warn`）。

### `src/ui/harness.css` 末尾追加

```css
.review-row[data-status="open"] .rr-top > .tag:not(.f-status){display:none}
```

- 只在待处理态隐藏前一个严重级别标签（DOM 文本与 aria-label 保留）；已接受/已改写/已覆盖态仍保留原严重级别。

### `tests/redteam/harness-ui-selftest.mjs`

- 1440 `fullFlow` 在 `wbFindingDedupe` 之后新增 `metrics.streamReviewDedupe`：检查 `#reviewCard .review-row` 总数、open 数、非阻断（建议级）open 数，以及这些行的严重级别标签 `display:none` 且文本非空、状态标签可见且以「待处理」开头。
- 新增 `1440-stream-review-advisory-dedupe` 断言。共 **133 项**。

## 3. 验证

- 实测（修复后，1440 闸门态）：`{"has":true,"total":5,"open":5,"advisory":2,"sevHidden":true,"statusShown":true}`；`.rr-top` 逐行核对：3 行阻断显示 `待处理 · 阻断`（`阻断` 隐藏）、2 行建议显示 `待处理 · 建议`（`建议` 隐藏）；截图 `t78-review-1440.png` 确认。
- `harness-ui-selftest` → **133/133**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **801,104 B / `54fb43df01ddb3ce9fe7f8866e11226bdef6d61533e9243086bb02866af8a854`**（短 `54fb43df…a854`）；落地页 **39,089 B / `2865bec3d03f77fd5ac490c09cf02bbf9b886d061af9a529653d2c00dc2c582e`**（短 `2865bec3…582e`）；云端 170,369 B / `4c4dc239…050c`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 不改变核心语义、DOM 结构（仅加 `data-status` 属性）、aria 与键盘顺序；隐藏的严重级别标签仍在 DOM 中。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
