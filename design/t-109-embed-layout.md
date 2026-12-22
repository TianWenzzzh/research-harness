# T-109 · 内嵌 Harness 纵向空间优化（含窄屏决定列优先）

- 背景：用户截图指出嵌入窗口顶部「阻断摘要」展开占 136px、底部 composer 159px，加上隐形但仍占位的固定条 46px，中间人工闸门内容（决定列/手动改写表单）几乎看不到；并要求同类问题一并优化。
- 改动（`src/ui/harness.css` 追加 `html.embed` 作用域规则；`site/index.html` 窗口头部/高度；不改 `app.js`/`styles.css`/`template.html`/legacy）：
  - **所有 embed 宽度**：`.gate-fixed-bar{display:none}`（滚动辅助条在嵌入窗口冗余且隐形占位，移动端曾占 79px）；`#toast{display:none}`（避免自动单步提示遮挡闸门按钮）；`.blocker-summary.collapsed .bs-list{display:none}`（基础样式仅在 ≤420 折叠，桌面端默认展开 136px）。
  - **embed ≥600px**：隐藏 `.task-meta`、`.progress-head`、`.composer-route-note`、`.composer-hint`、`.composer-meta`；顶栏/进度/阶段项/gate-rail 收紧；`.stream-inner` padding 10px 16px 12px；展开摘要列表限高 132px 可滚动；`.msg-card`/`.gate-board`/`.gate-col-head`/`.gate-col-body`/`.gate-decision-item`/`.finding-head`/`.finding-body` 内边距收紧；composer padding 6px 14px 8px、内层 8px 10px；显示 `#btnReset`（基础样式 ≤760 隐藏）。
  - **embed ≤1023px**：`.gate-board{display:flex;flex-direction:column}` + `.gate-col-decision{order:-1}`，修复窄屏决定列排在主张/审稿之后的问题。
  - **落地页**：删除 `.lw-cap` 说明条（信息并入头部 `.lw-note`「自动运行 → 人工闸门 → 导出 · 0 外部请求」）；标题「Study Agent · Harness 实机演示」；iframe 680/620/580/560；≤767 隐藏 `.lw-note`/`.lw-tag`（头部 4 行→2 行）。
- 实测（`private/t109-states.mjs`）：1072×680 顶栏 43 / 进度 58 / alert 0 / 流 460 / 摘要折叠 32 / 闸门可见 420（原 132）/ composer 119；手动改写表单 119px 完整可见；1024（976×680）流 448、闸门可见 408；768（720×620）流 385、闸门可见 345、决定列首位；320（288×560）alert 0、流 357、闸门可见 349、决定列首位、无横向溢出。
- 验证：`t108-embed` 11/11（新增 compact-gate-layout / summary-toggle / rewrite-form-visible / 320-gate-priority）；`t98` 通过（新增 T-109 断言）；`t30b` 3/3；`g3` 25/25；`t30a` openP0/P1=0；`perf_budget` 通过（site 31,749 B / gzip9 9,667；harness 931,082 B / gzip9 223,336，硬上限未上调）；`t102-final` P0/P1=0；Node 333/333、`selftest` 228/228、`cloud_ui_smoke` 133/133、`check`/`privacy` 0。
- 指纹：落地页 **31,749 B / `3fa6d7e4ba056fa4ab2c3be480520827238a7caf69d978cda9d2ba752791a845`**（gzip9 9,667）；Harness **931,082 B / `5256befeacac740504147eb224f1b1b4c1131c4ac8a6af22bb2c6a741a1dcbf6`**（gzip9 223,336）；云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
