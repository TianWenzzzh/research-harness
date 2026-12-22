# T-108 · 实机内嵌 Harness（同源 iframe：自主运行 + 真实交互）

- 背景：用户指出「不是要你只复刻这一张图片的画面，而是它这种贴在网页上但是又可以做到自主以及交互的形式来展现 Harness 的真实运行功能」。T-107 的零脚本 radio 窗口只是外观复刻，不是真实运行；本轮改为在 hero 窗口内直接内嵌真实离线 Harness（`/harness?embed=1` 同源 iframe）。
- Harness 改动（仅 `src/ui/harness.js`，共享 `app.js`/`styles.css`/`template.html` 不改；非 embed 模式零行为变化）：
  - `initT108Embed()`：检测 `?embed=1` → `html.embed`；自动点击 `#btnLoadDemo` 后立刻点击 `#btnPause`，再每 720ms 调用真实 `#btnStep` 单步推进（约 4.3s 走完 6 个阶段），到达人工闸门（`#gateCard` / `#blockerSummary` 出现）自动停止并等待人工。
  - 交互保留：iframe 内可暂停/继续/单步/重置演示、接受修改/手动改写/写理由覆盖、定稿并导出；手动点击运行/单步/暂停会清除自动计时交还控制；点击重置演示后 420ms 自动重新演示。
- 落地页改动（`site/index.html`）：
  - 删除 T-107 假窗口（`.microcosm`/`.mc-*`，约 10.9 KB）；新增 `.livewin` 窗口框（圆点 + S-Loop + 「Study Agent · 离线 Harness 实机演示」+「真实运行」标签 + 同源说明 + 新窗口打开完整 Harness 链接）+ `<iframe class="lw-frame" src="/harness?embed=1" title=… referrerpolicy="no-referrer">` + 说明条。
  - iframe 高度：1440/1024 640px、≤1023 600px、≤767 560px、≤420 540px；`.lw-open` ≤1024 触控 ≥40px。
  - CSP：`default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src data:; font-src 'none'; connect-src 'none'; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`（落地页自身仍 0 `<script>`、0 外部请求）。
  - 隐私说明注明窗口内嵌同源离线 Harness（静态单文件，0 外部请求）；全部 929,403 B 数字与短指纹 `0e91efc4…4d98` 同步。
- 服务器（Caddy）：备份 `/opt/caddy/Caddyfile` 后为 `/harness` 路由追加 `X-Frame-Options SAMEORIGIN`（`/` 与 `/cloud` 保持 `DENY`），`caddy validate` + `caddy reload`。
- 验证：`tests/redteam/t108-embed.mjs`（本地 HTTP + 真实 Chrome：iframe 加载、自动运行至闸门、3 次接受修改到可定稿、重置自动重演、0 外链/0 console error、320 无溢出）；`t98-visual-language` 通过；`t30b-site-chrome` 3/3；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`perf_budget` 通过（site 32,112 B / gzip9 9,794；harness 929,403 B / gzip9 223,034，硬上限 43,600/12,200 与 962,086/224,933 未上调）；`t102-final --sections visual,release,perf` P0/P1=0；Node 333/333、`harness-ui-selftest` 228/228、`cloud_ui_smoke` 133/133、`check`/`privacy` 0。
- 指纹：落地页 **32,112 B / `9adffd3df1612ec2dede696f239b7e49e7c3d50bb72556fb552a2448c09558c8`**（gzip9 9,794）；Harness **929,403 B / `0e91efc49e91c98e7f8fe579aeeb5ee0bb6f52fad63bc733a515824c4d104d98`**（gzip9 223,034）；云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
