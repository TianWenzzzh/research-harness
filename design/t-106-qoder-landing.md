# T-106 · Qoder 风格落地页展示升级

- 背景：用户上传 Qoder CN 官网 61s 录屏并要求学习其展示方式与界面布局优点。抽帧结论：居中大标题 + 大应用窗口、滚动多视图、bento 特性卡（含深色强调卡）、大数字统计条、大留白、多列 footer。
- 改动范围：仅 `site/index.html`（文案口径、CSP、真实数据、免责声明不变）；测试契约同步 `tests/unit/t98-visual-language.test.js`、`tests/redteam/t30b-site-chrome.mjs`；指纹同步 `scripts/g3_material_check.mjs`、`scripts/deploy_release.mjs`、`tests/redteam/t30a-materials.mjs`、`t102-final.mjs`、`t97-final-audit.mjs`、`t89/t90/t92`。
- 实现要点：
  - Hero：`#hero-title` 48px/600（≤420 30px）、`.sub` 17px、hero 上下 72/64、`.hero-grid` 间距 44。
  - 产品画布：`.mc-body` 44px rail + 220px 侧栏 + 主区；rail 4 个内联 SVG（`fill:none;stroke:currentColor`，首个 `.on` 黑底白描边，≤1000px 容器隐藏）；`.mc-composer`（`.mc-input` + `.mc-run`，不占用 `.btn`）。
  - 亮点：`.bento`（`1.15fr .85fr`，`"a b" "a c"`）；`b-a` 含 `.mini-box` 芯片流 + `.mini-card`；`b-b` 为 `.card.b-b` 黑底白字（显式优先级覆盖 `.card`/`.feature`）；`b-c` 白卡。
  - 真实数据：`.stats` 4 格（6 证据卡 / 3 条阻断项 / 13,055ms / 1,486+1,497 tokens）。
  - 边界/隐私：`.split`（300px + 1fr，≤1023 单列）。
  - Footer：`.foot-grid`（品牌 + 产品/页面/资料）+ `.foot-base`。
  - 预算：`</style>` 后 HTML 去行首缩进（保留换行），site 42,756 B / gzip9 12,042（硬上限 43,600 / 12,200 未上调）。
- 验证：`t30b-site-chrome` 3/3、`t98-visual-language` 通过、`g3_material_check --strict` 25/25、`t30a --strict --no-network` openP0/P1=0、`perf_budget` 通过、`t102-final --sections visual,release,perf` P0/P1=0、Node 333/333、`harness-ui-selftest` 228/228、`cloud_ui_smoke` 133/133、`check`/`privacy` 0。
- 截图：`d:/AIC智能体互联/输出/harness-preview/t106-1440-{hero,highlights,realdata,boundary,privacy,submission,footer}.png`、`site-fix-{1440x900,1280x800,1024x768,768x1024,320x640}.png`。
- 指纹：落地页 **42,756 B / `27fe5d1d95d35f87f59e48e1054214ddd860fadf3debf87fc8326e6b03360206`**（短 `27fe5d1d…0206`，gzip9 12,042）；Harness 928,312 B / `0aff23c5…bbc0`、云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
