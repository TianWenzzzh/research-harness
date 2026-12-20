# T-36 · 统一离线入口：让 /study-agent.html 也提供 Harness 暗色工作台

> 触发：用户截图显示访问 `https://study.47.114.38.125.sslip.io/study-agent.html` 仍是 legacy 浅色界面（白底浅蓝），与 Harness 暗色目标矛盾。

## 1. 根因

- 云端「打开离线演示（无需联网/Key）」与落地页「离线工作台」链接都指向 `/study-agent.html`。
- Caddy 的 `/study-agent.html` 仍映射到 `/opt/caddy/config/study-agent/study-agent.html`，该文件是 T-31 之前的 legacy 浅色单文件（699,675 B）。
- 新 Harness 构建只部署在 `/harness` 与 `/study-agent-harness.html`，导致从离线入口进入仍看到旧界面。

## 2. 修复

1. **服务器**：备份 `/opt/caddy/config/study-agent/study-agent.html` → `study-agent.html.legacy-bak-20261221T000434Z`，用 Harness 构建覆盖。此后 `/harness`、`/study-agent-harness.html`、`/study-agent.html` 与 `/study-agent/*` 全部返回同一暗色 Harness 工作台（770,131 B / `5c4d281e…5d80`）。
2. **仓库 legacy 不动**：`release/study-agent.html` 保持 699,675 B / `39c4d3fc…13ba`，既有 292 项 Node 与 g1 红队回归继续针对它运行；仅作为兼容附件，不再对外提供主入口。
3. **落地页同步**：主离线体积/哈希改为 Harness（770,131 B / `5c4d281e…5d80`）；构建体积卡注明 legacy 兼容附件 699,675 B / `39c4d3fc…13ba` 仅用于回归测试；「离线备份」标签改为「离线工作台」。
4. **校验同步**：`scripts/g3_material_check.mjs` 的 RAW_FACTS / 逐字首屏 / 三亮点断言改为 Harness 体积；`tests/redteam/t30a-materials.mjs` 的 `/study-agent.html` 期望改为 Harness；`docs/qa/g3-landing-deploy.md`、`submission-checklist.md`、`cloud-p1-acceptance.md` 记录统一入口与备份名。

## 3. 验证

- 线上 curl：`/study-agent.html` → 200 770,131 B `5c4d281e…5d80`（与 `/harness` 完全一致）；`/` 38,607 B `be2ff56f…d767`；`/cloud` 168,604 B `5656e840…3452`；`/api/healthz` 200。
- `g3_material_check --strict` 25/25；`t30b-site-chrome` exit 0；Node 292/292；`check.mjs` / `privacy_scan.mjs` 通过；`harness-ui-selftest` 38/38（Harness 文件未改动）。
- 云端「打开离线演示（无需联网/Key）」与落地页离线入口现在都进入暗色 Harness 工作台。

## 4. 口径

- 不编造数据；legacy 数字仅作为仓库兼容附件保留，并明确标注“不对外/仅回归兼容”。
- 不改 `src/ui/app.js` / `styles.css` / `template.html`，不重建 legacy release。
- T-37 wave-5 后 Harness 更新为 772,548 B / `d6156fd3…9ce1`，`/study-agent.html` 同步为该版本；落地页 38,607 B / `08fb547e…3777`。
