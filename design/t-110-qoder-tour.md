# T-110 · 自主导览循环 + Qoder 式「如何工作」bento

- 背景：用户换用可理解视频的模型要求「重新来一遍：学习借鉴 Qoder 官网的展示方式和界面布局优点等，比如它这种贴在网页上但是又可以做到自主以及交互的形式来展现 Harness 的真实运行功能」。逐帧复核 61s Qoder 录屏：hero 应用窗口自动循环轮播多个真实应用视图（新任务/任务运行/工作区/团队/待关注/扩展），下方「Qoder CN 如何工作」bento（模型选择、深绿 Harness、环境、浏览器操控、宽幅主动提醒）。
- 改动（`src/ui/harness.js` + `site/index.html`；不改 `app.js`/`styles.css`/`template.html`/legacy）：
  - **自主导览状态机（`initT108Embed`，仅 `?embed=1`）**：`html[data-tour]` = `boot → run → gate → wb-artifacts → wb-evidence → wb-gate → wb-trace → gate → replay → run`。
    - 自动运行 7 阶段（每 720ms 真实单步）到人工闸门；停留 4.2s 等用户。
    - 无人接管 → 自动打开工作台并每 2.6s 切换真实标签：产物（6/7）→ 证据与主张（12）→ 审稿闸门（3）→ 运行轨迹（41）；关闭工作台、停 1.6s → 自动点「重置演示」→ 重演循环。
    - 窄屏（<600px）跳过工作台轮播，闸门停 4.2s 后直接重置重演。
    - 真实用户 `pointerdown / keydown / touchstart / wheel` 立即停止导览（`data-tour=idle`）并保留当前界面；点击「重置演示」恢复自动导览；程序化自动点击不触发接管。
  - **落地页 hero**：`.lw-tag` 加 teal live 圆点（`::before` 6px）；头部说明「自动演示 · 可随时接管 · 0 外部请求」。
  - **「如何工作」bento**：`01 · 如何工作` / `Study Agent 如何工作` / lead 说明；新增第 4 张宽卡 `.b-d`「不止给答案，更给可复算的交付」+ `.mini-files` 三枚交付芯片（research-dossier.md · 47,344 字符 / run-bundle.json · 人工决定留痕 / cloud-supplement.json · 云端补充）；区域 `"a b" "a c" "d d"`，≤1023 单列 `"a" "b" "c" "d"`。
- 验证：`t108-embed` 15/15（新增 tour-gate / tour-workbench-artifacts / tour-workbench-cycles / tour-user-takeover；自动运行断言改为轮询）；`t98-visual-language` 通过；`t30b` 3/3；`g3` 25/25；`t30a` openP0/P1=0；`perf_budget` 通过（site 32,620 B / gzip9 9,863；harness 926,056 B / gzip9 222,007，硬上限未上调）；`t102-final` P0/P1=0；Node 333/333、`selftest` 228/228、`cloud_ui_smoke` 133/133、`check`/`privacy` 0。
- 截图：`d:/AIC智能体互联/输出/harness-preview/t110-{wb-artifacts,wb-evidence,wb-gate,wb-trace,replay-run}.png`、`t106-1440-highlights.png`。
- 指纹：落地页 **32,620 B / `e1d08d5b4069940f4f1b9100521cbf79f5fadcf8409dea01531f8b6dbbc1e3ab`**（gzip9 9,863）；Harness **926,056 B / `f864abc69faf18c56b5eac29c7e54a2bf31e7b64e21fe6a861198c57edc4427c`**（gzip9 222,007）；云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
