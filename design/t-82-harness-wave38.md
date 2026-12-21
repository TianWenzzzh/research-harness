# T-82 · Harness wave-38：云端回放摘要与导出消息中文化

> 前置：T-81 已合并 main `90ea2da` 并部署。本轮把线上云端审计从闸门态推进到完整流程：真实 run → 写理由覆盖 1 条 + 接受修改 2 条 → 已完成 / 回放一致 → 导出 3 个文件（1440）。

## 1. 评审发现

完成态与导出态（`#exportSection`）可见文案扫描命中：

| 位置 | 修复前 | 说明 |
| --- | --- | --- |
| 回放摘要 `#replaySummary` | `回放状态：consistent；对比产物 12、事件 56、主张 13、发现 3、决定 3、checkpoint 12。同环境确定性回放（…）` | 直接拼接 `replay.status` 原始枚举与英文 `checkpoint` |
| 回放状态徽标 `#replayChip` 兜底分支 | 非 consistent / inconsistent 时直接输出 `replay.status` | 未命中枚举原样暴露 |
| 导出消息 `#exportMessage` | `导出完成：2026-12-21T00:27:56.451Z（未解决缺口 7 项，…）` | 直接拼接 `res.json.exportedAt` 原始 ISO 时间 |
| 导出文件卡 `.ef-meta` | `63462 B · sha256 …`、`439939 B · sha256 …` | 字节数无千分位（与站内 804,220 B 等写法不一致） |

- 决定记录实测（T-81 修复后）：`动作：写理由覆盖 · 操作者：你（匿名会话） · 2026/12/21 08:27:52`、`理由：人工确认保留并披露局限`；`actorRaw=false`、`raw=false`。
- 完成态与导出态全页 `dup` / `subset` / `overflow` 均 0 命中。

## 2. 改动（`web/app.js` 云端前端源）

- 新增 `REPLAY_STATUS_LABEL = { consistent: '一致', inconsistent: '不一致', failed: '失败', not_checked: '未检查' }`。
- `renderReplayExport(snapshot)`：
  - 徽标兜底 `replay.status` → `(REPLAY_STATUS_LABEL[replay.status] || replay.status)`；
  - 摘要 `'回放状态：' + (REPLAY_STATUS_LABEL[replay.status] || replay.status)`，`'、checkpoint '` → `'、检查点 '`。
- 导出消息：`res.json.exportedAt` → `fmtTime(res.json.exportedAt)`（与决定记录同一时间格式）。
- 导出文件卡：`(info.bytes || 0)` → `(Number(info.bytes) || 0).toLocaleString('en-US')`（`63,462 B` / `439,939 B` / `42,715 B`）。

### `tests/unit/t29b-web-build.test.js`

- 新增 T-82 断言：构建产物须含 `REPLAY_STATUS_LABEL`、`fmtTime(res.json.exportedAt)`、`toLocaleString('en-US')` 字节格式；不得出现 `'、checkpoint ' +`、`'导出完成：' + res.json.exportedAt`。

## 3. 验证

- `node scripts/build_cloud.mjs` → 云端 **172,285 B / `f76d9a146a46cda980f60f8c042664bf44a07c3f3959ea95f733a2555397cb9d`**（短 `f76d9a14…cb9d`；原 172,040 B / `4372fedc…36ef`）。
- `scripts/cloud_ui_smoke.mjs` → **42/42**；`g3_material_check --strict` → **25/25**；Node 292/292；`check.mjs` ok；`privacy_scan.mjs` 0 命中；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` 仅已知非阻断 P2 `site-link-count-zero`。
- 部署后真实 run 完整流程复核（同问题命中缓存）：回放摘要为「回放状态：一致；…、检查点 12。」，导出消息为「导出完成：2026/12/21 08:xx:xx（未解决缺口 7 项，…）」，文件卡为 `63,462 B` / `439,939 B` / `42,715 B`；完成态与导出态原始枚举 0 命中。

## 4. 产物指纹

- 云端 **172,285 B / `f76d9a146a46cda980f60f8c042664bf44a07c3f3959ea95f733a2555397cb9d`**（短 `f76d9a14…cb9d`）；落地页 **39,089 B / `3e6a3b970a6a49419697b07630432838fafe866327b4407e6a5112642bfaa3ec`**（短 `3e6a3b97…a3ec`）；Harness 804,220 B / `6f14522b…4d60`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改离线 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变；不改云端接口与核心语义。
- 不改变云端 DOM 结构、aria 与键盘顺序；回放 note 文本与降级说明按服务端原文披露。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
