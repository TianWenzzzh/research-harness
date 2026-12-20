# T-53 · Harness wave-15：命令面板分组 + 关键词高亮

> 前置：T-51 已合并 main `9648b56` 并部署；T-52 为 Caddy 静态 HTML 增加 `Cache-Control: no-cache, must-revalidate`（合并 `8814b24`）。本轮把 ⌘K 命令面板从“平铺列表”升级为分组 + 命中高亮，并保证 1440 空闲态全部命令一屏可见。

## 1. 评审发现

1. 命令面板 12 条命令此前为平铺列表：运行类（5 条）、工作区类（3 条）、演示辅助（2 条）、导航（2 条）混排，缺少 Qoder/Codex 命令面板常见的分组层级。
2. 输入查询词后只做过滤，不在标签上标出命中片段；当命中来自 hint/keys 而非标签时也无提示。
3. 空闲态实际可用 9 条命令，原面板高度（`max-height:min(70vh,620px)`、条目 padding 8px）在加入分组标题后会超出列表高度，导致「导航」分组被折叠在滚动区外。

## 2. 改动

### `src/ui/harness.js`（离线增强层）

- `COMMANDS` 每条新增 `group`：运行（run/pause/demo/quick/new）、工作区（workbench/gate/export）、演示辅助（step/reset）、导航（focus/stream）。
- `render()`：
  - 无查询词时按 `group` 插入 `.hp-group` 分组标题（仅当分组变化时插入，避免重复）；
  - 有查询词时隐藏分组标题，改用 `makeLabel(text, q)` 把标签中命中的片段包成 `<mark class="hp-hit">`（大小写不敏感，未命中则原样输出；`.hp-item-label` 的 `textContent` 保持不变，兼容既有断言）。
- 无障碍语义不变：`.hp-item` 仍是 `role="option"`，分组标题为普通 `div`（不进入 option 计数与 `aria-activedescendant`）。

### `src/ui/harness.css`

- `.hp-group{padding:5px 8px 2px;font-size:10px;font-weight:700;letter-spacing:.10em;color:#7F8FA5;line-height:1.3;text-transform:uppercase}`、`.hp-group:first-child{padding-top:4px}`。
- `.hp-hit{background:rgba(124,179,255,.24);color:#EAF3FF;border-radius:3px;padding:0 1px}`。
- 面板密度调优：`.hp-backdrop` 顶部 `12vh → 9vh`；`.hp-dialog` `max-height:min(70vh,620px) → min(84vh,740px)`；`.hp-item` `padding:8px 10px → 6px 10px`；`.hp-item-main` `gap:1px → 0`；`.hp-item-hint` 增加 `line-height:1.45`。

### `tests/redteam/harness-ui-selftest.mjs`

- `palette` 新增 `groupsBefore`、`listFits`（打开面板时 `#hpList.scrollHeight <= clientHeight + 2`）、`groupsFiltered`、`hitsFiltered`；`1440-command-palette` 断言 `groupsBefore >= 3 && groupsFiltered === 0 && hitsFiltered >= 1 && listFits`。

## 3. 验证

- 实测（1440×900 空闲态）：面板 9 条命令 + 4 个分组，`scrollH = clientH = 564`，`dialogH = 707`，无需滚动即可看到「导航」分组。
- 过滤「聚焦」：分组标题隐藏，结果 1 条，标签命中 `<mark>` 1 处（selftest 断言）。
- `harness-ui-selftest` → **75/75**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）。
- 截图：`ab-01-palette-groups-1440.png`（四分组一屏完整）、`ab-02-palette-filter-1440.png`（过滤「闸门」命中工作台 hint）、`ab-03-palette-groups-320.png`（320 面板可滚动）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹（本波合并时；T-56 wave-16 后的最终指纹见 `design/t-56-harness-wave16.md`）

- Harness **780,685 B / `5149f467…cff7`**；落地页 **39,089 B / `fb0e15a2…c6e5`**；云端 169,571 B / `8f3eb01c…d2f3`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 命令集合、可用性判定、执行目标解析（含 T-43 的 `resolveTarget`）均未改语义。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
