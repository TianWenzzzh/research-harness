# T-105 · 落地页整体重设计（居中 Hero + 全宽 Harness 产品画布）

> 前置：T-104 仅修局部布局，用户反馈「你只是在细节上改了一点，整体没有提升」。本轮重排整页信息架构与视觉层级。

## 1. 设计判断

- 旧版是「左右两栏 hero + 500px 缩影 + 全页 12–14px 文档式排版」：标题只有 24px、卡片与段落密度接近 README，页面没有视觉焦点，也没有真实产品感。
- 新版采用成熟产品落地页的结构：**居中强标题 + 双 CTA + 全宽产品画布 + 交替浅灰 band 的章节节奏**；白色基底不变，仍无渐变/阴影/彩色光晕。

## 2. 改动（仅 `site/index.html`）

- **Hero**：eyebrow 带状态点；`#hero-title` 40px/600（≤420 28px，letter-spacing -0.03em）；`.sub` 16px/1.6；双 CTA 高 40px（主墨色实心、次白底细边）；3 项核心机制行（证据门控 / 人工闸门 / 可复算）。
- **产品画布**：`.microcosm` 移到 hero 下方全宽（wrap 内 1072px），做成真实 Harness 应用窗口——顶部 chrome（品牌/ HARNESS / LOCAL · 离线 / 等待人工）、220px 侧栏（6 Agent + 状态点）、主区 8 阶段轨（完成/人工闸门着色）、三栏闸门（主张与证据 / Reviewer 审稿发现 / 你的决定）、工作台两行。
- **版式节奏**：`.section` 72px 上下留白 + `#fafafa` 全宽 band 交替（亮点 / 边界 / 材料）；h2 28px/600；lead 15px；卡片 22px 内边距、16px 标题、14px 正文、12px meta；数据卡数字 18px mono；测试计数三格；定义/隐私列表 160px 标签 + 14px 正文；材料区视频占位 + 链接面板。
- **响应式**：容器查询 1000（阶段条 4×2）/760（侧栏横排、闸门两栏 + 决定整行）/460（两栏）/300（单栏、阶段条 2×2）；媒体查询 1024（触控 ≥40px）/1023（卡片单列）/767（移动导航与间距）/420（标题 28px、机制行纵向、卡片 18px）。
- **保留**：全部真实数据口径、免责声明、CSP（`default-src 'none'`、无脚本/图片/外链资源）、双 CTA 文案与链接、`raw-facts` 原文、GitHub 外链、无渐变/阴影/圆角 >10/字重 ≥700/字号 <12px/emoji。

## 3. 测试同步

- `tests/unit/t98-visual-language.test.js`：落地页契约更新为标题 40px/28px、副标题 16px、h2 28px、hero 居中单列 + 全宽画布。
- `tests/redteam/t30b-site-chrome.mjs`：计算样式契约更新（标题 40/28px、副标题 16px、h2 28px、heroCols=1、heroCopyAlign=center、按钮 40px）。
- 指纹同步：`scripts/g3_material_check.mjs`、`scripts/deploy_release.mjs`、`tests/redteam/t30a-materials.mjs`、`t102-final.mjs`、`t97-final-audit.mjs`、`t89-baseline-audit.mjs`、`t90-crosslink.mjs`、`t92-export-replay.mjs`、`docs/qa/*`。

## 4. 验证

- `t30b-site-chrome` 3/3；`t98-visual-language` 通过；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`perf_budget` 通过（site 37,752 B / gzip9 10,783 ≤ 43,600 / 12,200）；`t102-final --sections visual,release,perf` P0/P1=0；Node 333/333；`harness-ui-selftest` 228/228；`cloud_ui_smoke` 133/133；`check`/`privacy` 0。
- 截图：`d:/AIC智能体互联/输出/harness-preview/site-fix-{1440x900,1280x800,1024x768,768x1024,320x640}.png`。
- 布局实测：1440 hero 1072×727（copy 224、canvas 1072×404）、CTA 底部 308；1024 画布 976 宽、8 阶段条完整；768 侧栏横排 + 闸门两栏；320 CTA 底部 378（首屏可见）、无横向溢出、触控 ≥40。

## 5. 指纹与部署

- 落地页 **37,752 B / `77ac36441976aee7500a5a13d633297e4a54114e4d322a9eff20c0c4f7d73550`**（短 `77ac3644…3550`，gzip9 10,783）。
- Harness 928,312 B / `0aff23c5…bbc0`、云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 部署：`node scripts/deploy_release.mjs --execute` → `DEPLOY_OK`，四端 curl 与仓库一致（见 `docs/qa/g3-landing-deploy.md §39`）。

## 6. 边界

- 仅改 `site/index.html`、测试契约与指纹/文档；不改 Harness/云端运行时、legacy、CSP 与文案口径。
- 未做真人测试/读屏器/真机/跨浏览器验收；G1 Gate 未签核。
