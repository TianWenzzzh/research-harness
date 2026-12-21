# T-81 · Harness wave-37：云端工作区可见文案去原始枚举（续）

> 前置：T-80 已合并 main `d22b964` 并部署。本轮对线上云端 `/cloud` 发起一次真实 run（问题「学习时间与数学成绩之间有什么关系？」），在到达人工闸门态后对整页可见文案做重复标签 / 溢出 / 原始枚举扫描（1440）。

## 1. 评审发现

真实 run 到闸门态（3 条阻断：阻断 · 过度推断 ×2、阻断 · 无依据 ×1；流式 `已连接 · 流式`；`阶段：HUMAN_GATE`；`等待人工 · 3 条阻断项待处理`）后，可见节点仍残留内部枚举/开发术语：

| 位置 | 修复前 | 说明 |
| --- | --- | --- |
| 审稿缺口列表 `#gateGaps / #unresolvedGaps` 的 `li` | `关联主张 clm-013： [阻断 · 无依据] 主张标为 needs_evidence 且缺少证据/产物支持：… ；当前处理：待人工决定` | `localizeFindingEnums()` 只映射 `[severity/category]` 括号，未处理消息正文里的核验枚举 |
| 决定卡 `.di-message` | `主张标为 needs_evidence 且缺少证据/产物支持：…` | `f.message` 原样输出 |
| 审稿发现 `.fi-message` | 同上游消息（可能含 `needs_evidence` / `weak` 等） | `f.message` 原样输出 |
| 模型调用状态行 `.model-block .meta` | `状态：cache_hit；原因：…；模型：deepseek-flash；缓存：是；…` | 直接拼接 `llm.status` |
| 模型调用留痕 `llm_calls` 列表 `li` | `advisory · cache_hit · tokens 1715+714 · 0ms` | 直接拼接 `c.purpose` / `c.status` |
| 人工决定记录（提交决定后）`.di-message` | `动作：接受修改 · actor human:anonymous · 12:34:56` | 直接拼接 `d.actor` |

- 另：证据摘要 `.abstract-text` 的 `dy>0` 为 `-webkit-line-clamp` 截断（设计如此），不处理。

## 2. 改动（`web/app.js` 云端前端源）

- 新增映射与辅助函数：
  - `LLM_STATUS_LABEL = { ok: '成功', cache_hit: '缓存命中', degraded: '已降级', not_run: '未调用' }`
  - `LLM_PURPOSE_LABEL = { advisory: '模型建议生成' }`
  - `LLM_REASON_LABEL = { NO_LLM_KEY: '未配置模型 Key', LLM_NOT_CONFIGURED: '模型未配置完整', LLM_BUDGET_EXCEEDED: '模型每日预算已耗尽', LLM_TIMEOUT: '模型调用超时', LLM_ERROR: '模型调用失败' }`
  - `actorLabel(actor)`：`human:anonymous` → `你（匿名会话）`；`human:*` → `人工（*）`；其余原样。
- `localizeFindingEnums(text)` 扩展：在原有 `[severity/category]` 映射之后，追加：
  - `主张标为 (supported|weak|needs_evidence|unsupported|contradicted|not_checked) 且缺少证据/产物支持：` → `主张标为「需补证据 / 证据较弱 / 不支持…」且缺少证据/产物支持：`（按 `VERIFY_LABEL`）；
  - `主张核验状态为 (…)`，证据强度有限：` → `主张核验状态为「…」，证据强度有限：`。
- `.fi-message`（审稿发现）与 `.di-message`（决定卡）渲染改为 `localizeFindingEnums(f.message || '')`；缺口列表原本已调用该函数。
- 模型状态行：`状态：` 用 `LLM_STATUS_LABEL`，`原因：` 用 `LLM_REASON_LABEL`（未命中映射则原样保留技术错误码）。
- 模型调用留痕：`purpose` / `status` / `errorCode` 分别过 `LLM_PURPOSE_LABEL` / `LLM_STATUS_LABEL` / `LLM_REASON_LABEL`。
- 决定记录：`' · actor ' + d.actor` → `' · 操作者：' + actorLabel(d.actor)`。

### `tests/unit/t29b-web-build.test.js`

- 新增 T-81 断言：构建产物须含 `LLM_STATUS_LABEL`、`LLM_PURPOSE_LABEL` 与审稿消息本地化映射；不得再出现 `状态：' + llm.status`、`c.purpose + ' · ' + c.status`、`' · actor ' + d.actor`。

## 3. 验证

- `node scripts/build_cloud.mjs` → 云端 **172,040 B / `4372fedce80a88aa6d16d518c3929d22c1cd84c8969ed6a2cb5b64891ff736ef`**（短 `4372fedc…36ef`；原 170,375 B / `78f42086…2aa5`）。
- `scripts/cloud_ui_smoke.mjs` → **42/42**；`g3_material_check --strict` → **25/25**；Node 292/292；`check.mjs` ok；`privacy_scan.mjs` 0 命中；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` 仅已知非阻断 P2 `site-link-count-zero`。
- 部署后再次真实 run（同问题，命中缓存 0 额外模型成本）复核：缺口/决定卡/审稿发现消息为「主张标为「需补证据」且缺少证据/产物支持：…」，模型状态「状态：缓存命中」，调用留痕「模型建议生成 · 缓存命中 · tokens 1715+714 · 0ms」，无 `needs_evidence` / `cache_hit` / `advisory` / `actor human:anonymous` 命中。

## 4. 产物指纹

- 云端 **172,040 B / `4372fedce80a88aa6d16d518c3929d22c1cd84c8969ed6a2cb5b64891ff736ef`**（短 `4372fedc…36ef`）；落地页 **39,089 B / `acb244685d129d28be6beda2735464775c73084a7a47eef6ed0062b99bb14f79`**（短 `acb24468…4f79`）；Harness 804,220 B / `6f14522b…4d60`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改离线 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变；不改云端接口与核心语义。
- 不改变云端 DOM 结构、aria 与键盘顺序；技术错误码（如 HTTP_429）未命中映射时保留原文便于排障。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
