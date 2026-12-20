# T-75 · Harness wave-31：云端工作区审稿发现类别中文化（可见文案不再暴露内部枚举）

> 前置：T-74 已合并 main `38de05c` 并部署。本轮复查云端增强工作区（`web/app.js`，自 T-41 起未再改动），发现可见徽标与缺口直接渲染内部枚举。

## 1. 评审发现

- 离线 Harness 早已把审稿发现类别本地化（过度推断 / 无依据 / 数字不一致 / 引用 / 局限 / 方法 / 其他），红队测试还禁止主界面出现 `overreach`、`no_evidence` 等英文枚举；而云端前端把 `f.category` 原样输出到三处可见位置：
  1. 审稿发现列表（`web/app.js` L1232）：徽标显示 **`阻断 · overreach`**（离线为「阻断 · 过度推断」）；
  2. 决策卡（L1390）：徽标单独显示 **`overreach`**；
  3. 未解决缺口（L1008 客户端 + 服务端 `snapshot.unresolvedGaps`）：消息前缀 **`[blocker/overreach]`**。
- 后果：中文界面里混入英文内部枚举，属于「工程原型感」最重的细节之一，也与离线 Harness 的语言规范不一致。

## 2. 改动（仅 `web/app.js`，重建 `release/study-agent-cloud.html`）

```js
var FINDING_CAT_LABEL = { overreach: '过度推断', no_evidence: '无依据', number_mismatch: '数字不一致', citation: '引用', limitation: '局限', methodology: '方法', other: '其他' };

// 可见文案不暴露内部枚举：把服务端/客户端缺口里的 [blocker/overreach] 映射为 [阻断 · 过度推断]
function localizeFindingEnums(text) {
  return String(text == null ? '' : text).replace(/\[(blocker|major|minor)\/([a-z_]+)\]/g, function (m, sev, cat) {
    return '[' + (SEVERITY_LABEL[sev] || sev) + ' · ' + (FINDING_CAT_LABEL[cat] || cat) + ']';
  });
}
```

- 审稿发现列表徽标：`(SEVERITY_LABEL[f.severity] || f.severity || '—') + ' · ' + (FINDING_CAT_LABEL[f.category] || f.category || '—')` → 「阻断 · 过度推断」；
- 决策卡徽标：`FINDING_CAT_LABEL[f.category] || f.category || '—'` → 「过度推断」；
- 缺口：`gapsListEl` 渲染时对 `g.message` 调用 `localizeFindingEnums()`（服务端 `unresolvedGaps` 里的 `[blocker/overreach]` 一并中文化），客户端自算缺口直接生成 `[阻断 · 过度推断]`；
- 不改服务端（`server/` 不动），导出文件（Markdown/JSON）保持原始枚举以利追溯；事件日志等「技术详情」保持原样。

### `tests/unit/t29b-web-build.test.js`

- 新增断言：构建产物含 `FINDING_CAT_LABEL = { overreach: '过度推断', … }` 映射；不存在 `mk('span', 'badge', f.category || '—')` 与 `+ ' · ' + (f.category || '—')` 两处原始枚举输出。

## 3. 验证

- 重建：`node scripts/build_cloud.mjs` → **170,330 B / `ab7d8141…602a`**（原 169,571 B / `8f3eb01c…d2f3`）；确定性构建、`release/study-agent-cloud.html` 与源码构建一致（`t29b-web-build`）。
- 线上真实 run 复核（部署后）：云端工作区审稿发现徽标显示「阻断 · 过度推断」、决策卡徽标显示「过度推断」、缺口前缀显示「[阻断 · 过度推断]」，可见文案不再出现 `overreach` / `no_evidence` 枚举；导出与 API 字段不变。
- `g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node **292/292**；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 20/21（仅已知非阻断 P2 `site-link-count-zero`）；`harness-ui-selftest` **131/131**（离线 Harness 未改）。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- 云端 **170,330 B / `ab7d8141291e7c2e4c3b8f3e56c728b3d0eff63bd8fe6f7d84ae918fef77602a`**（短 `ab7d8141…602a`）；落地页 **39,089 B / `e5bde8f57248efdc152bae8b20968248b21b6480c8a2405af51887c65ce58bed`**（短 `e5bde8f5…8bed`）；Harness 797,673 B / `4f46f01c…77d9`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/*`、`server/*`、`release/study-agent-harness.html`、`release/study-agent.html`；只改云端前端 `web/app.js` 与其构建产物。
- 不改任何 API/数据结构/导出文件内容；仅改变可见徽标与缺口文案的显示。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
