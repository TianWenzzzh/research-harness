# T-84 · Harness wave-40：云端证据卡字段中文化

> 前置：T-83 已合并 main `979191d` 并部署。本轮在 320×568 下跑通线上云端完整流程（run → 写理由覆盖 1 条 + 接受修改 2 条 → 已完成 / 回放一致 → 导出 3 文件），对闸门完成态、03 真实来源与证据卡、04 模型建议、06 导出与回放逐段截图与审计。

## 1. 评审发现

320 云端完成态截图（`t84-cloud-320-sources.png`）发现 03 证据卡字段存在中英混排与重复标签：

| 位置 | 修复前 | 说明 |
| --- | --- | --- |
| 证据卡字段名（`.ev-dl dt`） | `来源 venue` / 缺失时 `未提供来源 venue` | 英文 `venue` 混排 |
| 证据卡 DOI 行 | `DOI  DOI: 10.5281/zenodo.21723715 打开 DOI ↗` | 字段名与值重复 `DOI` |
| 来源说明 `#sourcesNote` | `证据卡逐字段展示 title/authors/year/venue/DOI/URL/abstract/局限/类别/相关度；…` | 英文字段名列表混排 |

- 320 全流程审计：`dup` / `subset` / `overflow` 均 0 命中；`clipped` 仅为 `.abstract-text` 的 4 行 line-clamp（设计如此）；`raw:false`。
- 截图中的浮动「已接受修改」为提交决定后的瞬态 toast，非布局重叠。

## 2. 改动

### `web/app.js`

- `'来源 venue'` → `'发表来源'`；`'未提供来源 venue'` → `'未提供发表来源'`。
- DOI 值：`'DOI: ' + card.doi + ' '` → `String(card.doi) + ' '`（字段名已为 DOI，不再重复前缀）。

### `web/template.html`

- `#sourcesNote`：`证据卡逐字段展示 title/authors/year/venue/DOI/URL/abstract/局限/类别/相关度；缺失字段写「未提供…」，不编造。外链仅 http(s) 并带 rel/aria。` → `证据卡逐字段展示标题、作者、年份、发表来源、DOI、URL、摘要、局限、类别、相关度；缺失字段写「未提供…」，不编造。外链仅 http(s) 并带 rel/aria。`

### `scripts/cloud_ui_smoke.mjs`

- 证据卡字段断言 `firstDl.includes('来源 venue')` → `firstDl.includes('发表来源')`。

### `tests/unit/t29b-web-build.test.js`

- 新增 T-84 断言：不得出现 `来源 venue`、`'DOI: ' + card.doi`；须含 `发表来源` 与中文字段说明。

## 3. 验证

- `node scripts/build_cloud.mjs` → 云端 **172,302 B / `a0fc302b671120a02a514adf6c945de3666ddb549b17edf23578c64f0a90ba7a`**（短 `a0fc302b…ba7a`；原 172,280 B / `1aaafa05…3b08`）。
- `scripts/cloud_ui_smoke.mjs` → **42/42**；`g3_material_check --strict` → **25/25**；Node 292/292；`check.mjs` ok；`privacy_scan.mjs` 0 命中；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` 仅已知非阻断 P2 `site-link-count-zero`。
- 部署后真实 run（320 与 1440）复核：字段为「发表来源」、DOI 行为 `10.5281/… 打开 DOI ↗`、来源说明为中文字段名；无 `来源 venue` 命中。

## 4. 产物指纹

- 云端 **172,302 B / `a0fc302b671120a02a514adf6c945de3666ddb549b17edf23578c64f0a90ba7a`**（短 `a0fc302b…ba7a`）；落地页 **39,089 B / `bdb39f6574fab1793f5f46c6caee28d3f249b67b12d058710542ae5c46a8dfde`**（短 `bdb39f65…dfde`）；Harness 804,220 B / `6f14522b…4d60`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改离线 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变；不改云端接口与核心语义。
- 不改变云端 DOM 结构、aria 与键盘顺序；外链仍带 `target=_blank` / `rel=noopener noreferrer` / aria。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
