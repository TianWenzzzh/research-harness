# T-71 · Harness wave-27：证据链跳转滚动定位 + 工作台主张点选保留滚动

> 前置：T-68 已合并 main `aaa0e83` 并部署。本轮在 T-69 / T-70 审计无新缺陷后，专项复查「查看证据链」跳转与工作台主张列表点选的滚动行为。

## 1. 评审发现

- 点闸门审稿卡 / 主张卡 / 发现详情里的「查看证据链」（`[data-jump-claim]`）后，`src/ui/app.js` 的 `selectClaim(claimId)`（约 L3141–3156）设 `view.selectedClaim`、`wbTab='evidence'`、`evidenceView='claims'`，调用 `renderWorkbench()`（约 L1673–1708，**末尾无条件 `panel.scrollTop = 0`**）并 `selected.focus({ preventScroll: true })`，从不滚动 `#wbPanel`（`.wb-panel` 是滚动容器）。
  - 结果：选中的 `clm-011`（第 11/12 条）位于 y≈1053，在 1440×900（面板 90–900）与 1024×768 下均不可见，只能手动向下翻找；蓝色选中态（`.wb-claim[aria-pressed="true"]`，`harness.css:446`）在屏外。
- 在工作台主张列表内滚动后点选第 N 条主张：`selectClaim` 重渲染把 `scrollTop` 归零，列表跳回顶部，丢失阅读位置（即使选中的正是当前视野里的条目）。
- 约束：`src/ui/app.js` / `styles.css` / `template.html` 禁改（legacy 必须逐字节不变），因此修复放在 Harness 专属层 `src/ui/harness.js`。

## 2. 改动（`src/ui/harness.js` 新增 `initClaimJumpReveal()`，`boot()` 调用）

```js
function initClaimJumpReveal() {
  if (window.__studyAgentClaimJumpReveal) return;
  window.__studyAgentClaimJumpReveal = true;
  var saved = null;
  function panelOf(el) {
    var p = el && el.closest ? el.closest('#wbPanel') : null;
    return p || byId('wbPanel');
  }
  function revealSelected() {
    var sel = document.querySelector('#wbPanel [data-claim][aria-pressed="true"]');
    var panel = panelOf(sel);
    if (!sel || !panel) return;
    var pr = panel.getBoundingClientRect();
    var sr = sel.getBoundingClientRect();
    if (pr.height <= 0) return;
    if (sr.top >= pr.top + 12 && sr.bottom <= pr.bottom - 12) return;
    var targetTop = pr.top + Math.max(12, (pr.height - sr.height) / 2);
    var max = Math.max(0, panel.scrollHeight - panel.clientHeight);
    var next = Math.max(0, Math.min(max, panel.scrollTop + (sr.top - targetTop)));
    if (Math.abs(next - panel.scrollTop) > 1) panel.scrollTop = next;
  }
  document.addEventListener('click', function (e) {
    var c = e.target && e.target.closest ? e.target.closest('#wbPanel [data-claim]') : null;
    saved = c ? panelOf(c).scrollTop : null;
  }, true);
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target : null;
    if (!el) return;
    var jump = el.closest('[data-jump-claim]');
    var inPanelClaim = el.closest('#wbPanel [data-claim]');
    var anyClaim = el.closest('[data-claim]');
    var restore = inPanelClaim ? saved : null;
    saved = null;
    if (!jump && !anyClaim) return;
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    raf(function () {
      setTimeout(function () {
        if (restore != null) {
          var panel = byId('wbPanel');
          if (panel) panel.scrollTop = restore;
        } else {
          revealSelected();
        }
      }, 30);
    });
  });
}
```

- 捕获阶段记录「在 `#wbPanel` 内点选主张」之前的 `scrollTop`；app 的 click 处理器同步重渲染后，在下一帧 + 30ms 恢复（若新内容使最大滚动变小则自然钳制，仍停在可视区）。
- 跳转类点击（`[data-jump-claim]` 或工作台外的 `[data-claim]`，如对话流证据引用）走 `revealSelected()`：选中主张若已完整在面板内（±12px）不动，否则滚动到面板中部。
- 仅对含 `[data-claim]` / `[data-jump-claim]` 的点击生效，其他点击不拦截、不改变滚动。

### `tests/redteam/harness-ui-selftest.mjs`

- 1440 `fullFlow` 在 `metrics.workbench = wb;` 之后新增 `metrics.jumpClaim`：`#wbPanel.scrollTop = 0` → 点 `#gateCard [data-jump-claim]`（`clm-011`）→ 等 420ms → 读取选中卡 `sameId`、是否在 `#wbPanel` 视口内（`inView`）、`scrollTop`；再点该卡等 360ms 验证 `kept`（仍选中同一主张、`scrollTop > 0`、仍在面板视口内）。
- 新增 `1440-jump-claim-reveal` 断言（`has && sameId && inView && scrollTop > 0 && kept`）。共 **100 项**。

## 3. 验证

- 实测（修复后）：
  - 1440：`clm-011` 选中卡 y 455–535（面板 90–900），`scrollTop 598`（修复前 `scrollTop 0`、卡 y≈1053 不可见）；`inViewport true`、`inWb true`、`activeEl clm-011`。
  - 1024：`clm-011` 选中卡 y 389–469（面板 90–768），`scrollTop 664`；`inViewport true`、`inWb true`。
  - 列表内点选：面板滚到 520 点选第 9 条 `clm-009`，`after 428`（点击后详情渲染使最大滚动变小，位置自然钳制），`same true`、`visible true`，不再归零。
  - 自测报告 `jumpClaim {"has":true,"id":"clm-011","sameId":true,"inView":true,"scrollTop":598,"kept":true}`。
- `harness-ui-selftest` → **100/100**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **792,860 B / `85fa7cdcd427e6b5796bb85f0eee923622d9036d8362c03d88b74c3b910f9c4e`**（短 `85fa7cdc…9c4e`）；落地页 **39,089 B / `2324a461ef4e0f83b6165f6d0f5d3c8922ba7be4c7fa3aad2f5b007b665a4242`**（短 `2324a461…4242`）；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变（g1-ui-chrome 等 legacy 断言不受影响）。
- 不改变核心 Harness 语义、DOM 结构、aria 与键盘顺序；仅调整 `#wbPanel.scrollTop`。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
