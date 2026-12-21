# T-83 · Harness wave-39：云端可见文案去英文残留

> 前置：T-82 已合并 main `395f39d` 并部署。本轮对云端前端字符串字面量做静态扫描（`private/scan-mixed.mjs`：中文字符串里混入英文标识符），并对离线 `src/ui/app.js` 做同样扫描（可见项均已在 T-79 处理或位于折叠技术详情内）。

## 1. 评审发现

`web/app.js` 可见中英混排 6 处：

| 位置 | 修复前 | 说明 |
| --- | --- | --- |
| 额度耗尽卡 `exits` 描述 | `重置时间以服务端 resetAt 为准` | 原始字段名 `resetAt` |
| 检索降级卡 `retained` | `…草稿不得标 supported。` | 原始核验枚举 `supported` |
| 模型说明 `.model-block .meta` | `模型输出不进入证据卡、主张台账、Workspace 或 Gate；…` | 英文域名词 `Workspace` / `Gate` |
| 模型调用留痕标题 | `模型调用留痕（llm_calls）` | 原始表名 `llm_calls` |
| 未定稿快照 notice（导出 JSON 与提示） | `…不替代 final dossier；人工覆盖不算系统通过` | 英文 `final dossier` |
| 未定稿快照导出消息 | `…；final dossier 需完成人工闸门后在完成态导出。` | 英文 `final dossier` |

- 保留项：`DRAFT / REVIEW / HUMAN_GATE` 等阶段代码（与离线阶段轨、`阶段：HUMAN_GATE` 一致）、`seq`（事件序号技术术语）、`venue / DOI / URL`（文献字段）、`OpenAI 兼容接口`（专有名词）、导出文件名（`research-dossier.md / run-bundle.json / cloud-supplement.json`）。

## 2. 改动（`web/app.js` 云端前端源）

- `'重置时间以服务端 resetAt 为准'` → `'重置时间以服务端为准'`。
- `'…草稿不得标 supported。'` → `'…草稿不得标「已确认」。'`（对应 `VERIFY_LABEL.supported`）。
- `'…Workspace 或 Gate；…'` → `'…工作区或人工闸门；…'`。
- `'模型调用留痕（llm_calls）'` → `'模型调用留痕'`。
- `'…不替代 final dossier；…'` → `'…不替代最终研究档案；…'`。
- `'…；final dossier 需完成人工闸门后在完成态导出。'` → `'…；最终研究档案需完成人工闸门后在完成态导出。'`。

### `tests/unit/t29b-web-build.test.js`

- 新增 T-83 断言：构建产物不得出现 `resetAt 为准`、`草稿不得标 supported`、`Workspace 或 Gate`、`（llm_calls）`、`final dossier`；须含 `草稿不得标「已确认」` 与 `工作区或人工闸门`。

## 3. 验证

- `node scripts/build_cloud.mjs` → 云端 **172,280 B / `1aaafa058bdbdf0c56a5747c897c66173acb5981c52abda27072846c07ea3b08`**（短 `1aaafa05…3b08`；原 172,285 B / `f76d9a14…cb9d`）。
- `scripts/cloud_ui_smoke.mjs` → **42/42**；`g3_material_check --strict` → **25/25**；Node 292/292；`check.mjs` ok；`privacy_scan.mjs` 0 命中；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` 仅已知非阻断 P2 `site-link-count-zero`。
- 部署后真实 run 复核：模型说明为「…工作区或人工闸门…」，调用留痕标题为「模型调用留痕」，无 `Workspace / Gate / llm_calls / supported / resetAt / final dossier` 命中。

## 4. 产物指纹

- 云端 **172,280 B / `1aaafa058bdbdf0c56a5747c897c66173acb5981c52abda27072846c07ea3b08`**（短 `1aaafa05…3b08`）；落地页 **39,089 B / `a5452b39b15b0cae4dbb79e05649741a92b0c435b9589bc2a03f4f5548a6afb1`**（短 `a5452b39…afb1`）；Harness 804,220 B / `6f14522b…4d60`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改离线 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变；不改云端接口与核心语义。
- 不改变云端 DOM 结构、aria 与键盘顺序；导出文件名与阶段代码保持原样以便溯源。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
