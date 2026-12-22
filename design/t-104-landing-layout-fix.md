# T-104 · 落地页布局修复（hero 与产品缩影）

> 前置：main `cae1f96`（T-103E 部署验收记录）。用户反馈落地页「页面布局怎么这么差」。

## 1. 问题

- 桌面宽屏（≥1101px）hero 右列 500px 内仍是「150px 侧栏 + 1fr 主区」，缩影里的 8 段阶段条、闸门三栏、工作台在约 310px 内严重挤压：阶段胶囊被拆成「01 界 / 定问题」、闸门三列每列约 95px 文字频繁折行、整体字号 12px 显得像缩小的后台。
- `.hero-grid` 带 1px 外框与 20px 内边距、`align-items:center` 使左列文案在 670px 高的缩影旁垂直居中，标题上方出现约 200px 空白，整体像把两张不相关的东西塞进一个框。
- 1024/768 堆叠时缩影固定 720px 宽，右侧留白；320 窄屏缩影过高。

## 2. 修复（仅 `site/index.html`）

- **Hero 去框、顶部对齐**：`.hero-grid` `border:0;background:transparent;padding:0`，保留 `grid-template-columns:minmax(0,1fr) minmax(0,500px)`、`align-items:center` 与 `@media (max-width:1100px){.hero-grid{grid-template-columns:minmax(0,1fr)}}` 契约；`.hero-copy{align-self:start;padding-top:4px}`；主标题 24px/600、副标题 14px/1.6、主 CTA 36px、次 CTA ghost；间距节奏 10/18/16。
- **左列补充核心机制**：新增 3 行 `.hero-points`（证据门控 / 人工闸门 / 可复算），与右列视觉平衡，不加装饰。
- **产品缩影单列化**：
  - `.mc-body` 改单列；Agent 区 `.mc-agents` 2 列 × 3 行、每项单行（`协调编排 Conductor`），容器 <380 隐藏英文副名；
  - 阶段条 `.mc-stages` 4 列 × 2 行，`white-space:nowrap` 防拆字；
  - 闸门 `.mc-gate` 3 栏（容器 ≤460 两栏 + 决定整行，≤300 单栏）；缩短决定列文案为「3 项阻断待你决定 / 接受修改 · 手动改写 · 写理由覆盖 / 人工覆盖，不算系统通过」；
  - 工作台两行；容器查询 460/380/300 自适应；缩影 `padding:12px`。
- **响应式**：≤1100 堆叠、缩影满宽；≤1024 所有链接/按钮 ≥40px 触控；≤420 标题 20px。
- 约束保持：无渐变/阴影/圆角 >10/字重 ≥700/字号 <12px/emoji；CSP 不变；文案口径与指纹数字不变；所有 t98/t30b 断言保持通过。

## 3. 验证

- `t30b-site-chrome` 3/3（320/768/1024/1440 无横向溢出、CSP、计算样式契约）。
- `t98-visual-language` 通过；`t102-final --sections visual,release,perf` 通过；`harness-ui-selftest` 228/228；`cloud_ui_smoke` 133/133；Node 333/333；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`check`/`privacy` 0；`perf_budget` 通过。
- 截图：`d:/AIC智能体互联/输出/harness-preview/site-fix-{1440x900,1280x800,1024x768,768x1024,320x640}.png`。
- 布局实测：1440 hero 1080×628、缩影 500×555、左列 540×264、CTA 底部 221；1280 同构；1024/768 堆叠满宽；320 CTA 底部 295（首屏可见）、无横向溢出、触控目标 ≥40。

## 4. 指纹与部署

- 落地页 **35,395 B / `d15dd2a00333276e42bf472a7f3183cf273ea374a0ce7fd2b4779f4156e4aedd`**（短 `d15dd2a0…aedd`，gzip9 10,436）。
- Harness 928,312 B / `0aff23c5…bbc0`、云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 同步指纹：`scripts/g3_material_check.mjs`、`scripts/deploy_release.mjs`、`tests/redteam/t30a-materials.mjs`、`t102-final.mjs`、`t97-final-audit.mjs`、`t89-baseline-audit.mjs`、`t90-crosslink.mjs`、`t92-export-replay.mjs`、`docs/qa/*`。
- 部署：`node scripts/deploy_release.mjs --execute` → `DEPLOY_OK`，四端 curl 与仓库一致。

## 5. 边界

- 仅改 `site/index.html` 与指纹/文档；不改 Harness/云端运行时、legacy、CSP、文案口径。
- 未做真人测试/读屏器/真机/跨浏览器验收；G1 Gate 未签核。
