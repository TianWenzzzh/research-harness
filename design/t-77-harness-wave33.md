# T-77 · Harness wave-33：工作台主张详情审稿发现待处理态状态词去重

> 前置：T-76 已合并 main `66b391a` 并部署。本轮复查工作台主张详情卡（`#wbPanel .detail-card`，此前仅做过空态与列表截图评审），发现待处理审稿发现的头部状态词重复。

## 1. 评审发现

- 主张详情里的审稿发现由 `findingReviewItemHTML(f)`（`app.js` L1782）渲染为 `.fd-item > .fd-top`，依次是：
  1. 严重级别标签：`建议`（major/minor）或 `阻断`（blocker）；
  2. 类别：`无依据` / `过度推断` …（`.fd-cat`）；
  3. 状态标签：`待处理 · 建议` / `待处理 · 阻断`（`.tag.f-status`）。
- 待处理态下同一词出现两次：1440 实测 clm-001 的详情头部显示 **`建议  无依据  待处理 · 建议`**。
- T-68 已对三处表面做过同样去重（`.finding-head`、`.finding-card .fc-top`、`.review-row .rr-top`），但漏了主张详情 `.fd-item`（其 `.fd-top` 结构相同、且 `app.js` 不给 `.fd-item` 标 `data-status`）。
- 约束：不能改 `src/ui/app.js`（legacy 逐字节不变），因此去重放在 Harness 专属层 `harness.js` + `harness.css`。

## 2. 改动

### `src/ui/harness.js` 新增 `initFindingDedupe()`（`boot()` 调用）

```js
function initFindingDedupe() {
  if (window.__studyAgentFindingDedupe) return;
  window.__studyAgentFindingDedupe = true;
  function mark(root) {
    if (!root || !root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll('.fd-item'), function (item) {
      if (item.hasAttribute('data-status')) return;
      var st = item.querySelector('.fd-top > .f-status');
      if (!st) return;
      item.setAttribute('data-status', String(st.textContent || '').indexOf('待处理') === 0 ? 'open' : 'done');
    });
  }
  mark(document);
  var panel = byId('wbPanel');
  if (panel && window.MutationObserver) {
    new MutationObserver(function () { mark(panel); }).observe(panel, { childList: true, subtree: true });
  }
}
```

- 每次主张详情重渲染后按 `.f-status` 文案给 `.fd-item` 标记 `data-status="open"/"done"`（不依赖颜色类，因为 open 与 overridden 的 major 同为 `warn`）。
- 仅观察 `#wbPanel`，不影响其他区域。

### `src/ui/harness.css` 末尾追加

```css
.fd-item[data-status="open"] .fd-top > .tag:not(.f-status){display:none}
```

- 只在待处理态隐藏前一个严重级别标签（DOM 文本保留）；已接受/已改写/已覆盖态仍显示原严重级别。

### `tests/redteam/harness-ui-selftest.mjs`

- 1440 `fullFlow` 在 `jumpClaim` 之后新增 `metrics.wbFindingDedupe`：点选 clm-011（含待处理 fnd-003）→ 滚到面板底部 → 检查 `.fd-item[data-status="open"]` 数量 ≥1、严重级别标签 `display:none` 且文本非空、状态标签可见且以「待处理」开头。
- 新增 `1440-wb-detail-finding-dedupe` 断言。共 **132 项**。

## 3. 验证

- 实测（修复后，1440 闸门态）：`dedupe {"total":1,"items":[{"status":"open","ref":"fnd-001","tags":[{"t":"建议","cls":"tag warn","disp":"none"},{"t":"待处理 · 建议","cls":"tag warn f-status","disp":"flex"}]}]}`；截图确认详情头部为「无依据 + 待处理 · 建议」。
- `harness-ui-selftest` → **132/132**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **800,150 B / `d76cb1774b8b3f4ab2a0bfaef34ecdbd61f9d4425d0e80bf26c3af0f64c2f484`**（短 `d76cb177…f484`）；落地页 **39,089 B / `68185fbfc7865a782d96fd5ba34689667c1dd3a2b7c21f5d635d8136d2575cc2`**（短 `68185fbf…5cc2`）；云端 170,369 B / `4c4dc239…050c`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 不改变核心语义、DOM 结构（仅加 `data-status` 属性）、aria 与键盘顺序；隐藏的严重级别标签仍在 DOM 中。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
