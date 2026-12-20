# T-76 · Harness wave-32：云端工作区可见文案去英文混杂（open blocker / untrusted advisory / blocker）

> 前置：T-75 已合并 main `92934a7` 并部署。本轮接续 T-75 的云端文案本地化，复查 `web/template.html` 与 `web/app.js` 的可见文案，发现 5 处中英混排。

## 1. 评审发现

| 位置 | 原文 | 问题 |
| --- | --- | --- |
| `web/template.html` L156 `#gateHint` | 人工闸门：存在 **open blocker** 不得定稿；… | 中文句子中混入英文术语 |
| `web/app.js` L1365 `#gateSummary` | 等待人工 · N 条 **open blocker** | 同上，且是闸门摘要主状态 |
| `web/app.js` L1379 空态 | 当前没有 **open blocker**；若状态仍为等待人工… | 同上 |
| `web/app.js` L1259 模型说明 | …模型建议不进入阻断计数，不自动解决 **blocker**。 | 同上 |
| `web/app.js` L1096 模型调用状态 | 模型调用状态（**untrusted advisory**） | 中文标题后挂英文括号 |

- 离线 Harness 的可见文案全部使用「阻断项 / 待处理 / 人工覆盖」等中文术语；云端这 5 处与整体语言不一致，属于「工程原型感」残留。
- 对照：`t29b-web-build` 与 `cloud_ui_smoke` 只断言了其中 3 处 `open blocker` 字样（`gateSummary`），其余 2 处无测试覆盖。

## 2. 改动

- `web/template.html`：
  - `人工闸门：存在 open blocker 不得定稿；三动作 接受修改 / 手动改写 / 写理由覆盖；人工覆盖，不算系统通过。`
  - → `人工闸门：存在待处理的阻断项时不得定稿；三动作 接受修改 / 手动改写 / 写理由覆盖；人工覆盖，不算系统通过。`
- `web/app.js`：
  - 闸门摘要：`'等待人工 · ' + openBlockers.length + ' 条阻断项待处理'`；
  - 空态：`'当前没有待处理的阻断项；若状态仍为等待人工，请重新查看运行状态。'`；
  - 模型说明：`'…模型建议不进入阻断计数，不自动解决阻断项。'`；
  - 模型调用状态：`' 模型调用状态（仅作建议，不可作为证据）'`。
- `scripts/cloud_ui_smoke.mjs`：三处 `includes('open blocker')` 断言改为 `includes('阻断项待处理')`。
- `tests/unit/t29b-web-build.test.js`：新增断言——构建产物含「存在待处理的阻断项时不得定稿」「条阻断项待处理」，且不含 `open blocker`、`untrusted advisory`。
- 不改 `server/`、不改 API/数据结构/导出文件；技术日志与导出保留原始字段名。

## 3. 验证

- `node scripts/build_cloud.mjs` → **170,369 B / `4c4dc239…050c`**（T-75 为 170,330 B / `ab7d8141…602a`）；构建产物 `grep` 结果：`open blocker` 0、`untrusted advisory` 0、其余 `blocker` 混排 0。
- `node scripts/cloud_ui_smoke.mjs`（真实 Chrome/CDP + fixture）→ **42/42**（`passed 42 / failed 0`）。
- `g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node **292/292**（含 t29b-web-build 新断言）；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）；`harness-ui-selftest` **131/131**（离线 Harness 未改）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致，并确认线上 `/cloud` 可见文案无 `open blocker` / `untrusted advisory`。

## 4. 产物指纹

- 云端 **170,369 B / `4c4dc239301fba93e2f65fb872183d8a069d788403c558ccce296762351b050c`**（短 `4c4dc239…050c`）；落地页 **39,089 B / `ace798de082ee61fe7012f50f8a38ac96a9f8edf0c5ca3631baee5a6fe2ecec7`**（短 `ace798de…cec7`）；Harness 797,673 B / `4f46f01c…77d9`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/*`、`server/*`、`release/study-agent-harness.html`、`release/study-agent.html`。
- 不改任何 API/数据结构/导出文件内容；仅改可见文案。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
