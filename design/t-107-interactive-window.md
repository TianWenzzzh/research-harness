# T-107 · 交互式产品窗口（Qoder 风格多视图，零脚本）

- 背景：用户上传 Qoder 官网录屏的「新任务」应用窗口帧，指出「你没做到视频中这部分的功能」——T-106 的产品缩影为静态示意，缺少可切换视图的应用窗口（新任务主页 + 本机工作区树 + 会话热力图 + composer；以及任务运行 / 证据审稿 / 产物 / 能力等视图）。
- 改动范围：仅 `site/index.html`（CSP 保持 `script-src 'none'`、0 `<script>`、0 外部请求）；测试契约 `tests/unit/t98-visual-language.test.js`；指纹同步 `scripts/g3_material_check.mjs`、`scripts/deploy_release.mjs`、`tests/redteam/t30a-materials.mjs`、`t102-final.mjs`、`t97-final-audit.mjs`、`t89/t90/t92`；文档 `docs/qa/g3-landing-deploy.md §41`、`docs/qa/submission-checklist.md`、`docs/qa/cloud-p1-acceptance.md`。
- 结构：
  - 隐藏 radio `.vi`（`appearance:none;border-radius:0`，`id=mv1..mv5`，`name=mv`）作为状态源；`label[for]` 分布在 rail 图标、侧栏导航（+ 新任务 / 自动化 / 搜索）、项目树（睡眠与学业表现 / 证据卡 6 · 审稿 3 / 产物 3 个 / 离线 Harness）。
  - 视图：`mv1` 新任务（S-Loop 徽标 + 「从研究问题到可核验交付」+ 会话 18×2 热力图 + 月份轴 + composer）；`mv2` 任务运行（研究问题 + 3 子任务状态 + 运行中 composer）；`mv3` 证据与审稿（三栏 `.mc-gate`）；`mv4` 产物（3 文件 + 体积）；`mv5` 能力（6 个科研 Agent + 检索源/模型说明）。
  - 交互：`#mvN:checked~.mc-body .mvN{opacity:1}` 固定显示并隐藏其余；`label[for=mvN]` 高亮；`@keyframes vcy` 20s 轮播（每视图 4s），任意点击后 `.vi:checked~.mc-body .mv{animation:none;opacity:0}` 停止轮播；`@keyframes ncy` 同步侧栏/rail 高亮；`:focus-visible` 窗口焦点环；`prefers-reduced-motion:reduce` 全局禁用动画并显示默认 `mv1`。
  - 响应式：容器 1000（隐藏 rail）/760（侧栏折叠顶部，3 列导航 + 2 列树，单列）/460（闸门 2 列、决定整行、Agent 单列、月份隔月）/300（闸门单列）。
- 预算：删除 hero-points、`.mc-en`、`.mc-plus`、窗口徽标/状态 chip、update-note、footer 页面列与冗余文案；全局 `--bd` 变量、清理 11 个未用 token；site 42,518 B / gzip9 12,029（硬上限 43,600 / 12,200 未上调）。
- 验证：`t98-visual-language` 通过；`t30b-site-chrome` 3/3；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`perf_budget` 通过；`t102-final --sections visual,release,perf` P0/P1=0；Node 333/333、`harness-ui-selftest` 228/228、`cloud_ui_smoke` 133/133、`check`/`privacy` 0；`private/t107-window-check.mjs` 验证点击切换、自动轮播 4.4s 切到 mv2、四视口无溢出/截断/小字/重字重/超圆角/触控 <40。
- 截图：`d:/AIC智能体互联/输出/harness-preview/t107-1440-{v1,mv2,mv3,mv4,mv5}.png`、`t107-{1024x768,768x1024,320x640}-{v1,v2,v3,v4,v5}.png`。
- 指纹：落地页 **42,518 B / `95318d2487c6bb65d25e199280f17257bfb9a5833aacd70be7401f0b29f0e8f9`**（短 `95318d24…e8f9`，gzip9 12,029）；Harness 928,312 B / `0aff23c5…bbc0`、云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
