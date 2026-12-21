# T-79 · Harness wave-35：离线可见文案去原始枚举与开发术语

> 前置：T-78 已合并 main `9680d8f` 并部署。本轮在 1440/1024/320 全状态审计确认无重复词、无裁剪回归后，用可见文案扫描（`private/t79-scan.mjs`）检查内部枚举与开发术语，发现离线 Harness 仍有多处直接渲染原始英文枚举/术语（与 T-75/T-76 已修的云端同类问题一致）。

## 1. 评审发现

1440 全状态扫描命中（均为可见节点，非折叠技术详情/非运行轨迹）：

| 位置 | 修复前 | 来源 |
| --- | --- | --- |
| 审稿发现消息（`.rr-sub` / `.fd-msg` / `.f-msg` / `.fc-msg`） | `主张核验状态为 weak，证据强度有限：…`；`主张标为 needs_evidence 且缺少证据/产物支持：…` | `src/harness/agents.js` 运行时消息 |
| 审稿卡说明（`.mini-note`） | `只有 open blocker 阻断定稿，major/minor 保持 open 披露。` | `app.js` reviewCardHTML |
| 证据卡局限（`.ef-limits`） | `仅用于演示类别门控与 weak/needs_evidence。` | `src/data/evidence/cards.json`（演示语料卡） |
| 分析结果表（`.stat-table td`） | `pairwise_complete（缺失 0 条；不填补）` | `app.js` analysisCardHTML |
| 导出预览图表脚注（`svg text`） | `样本量 n = 395 · G3 均值 = 10.42 · 缺失处理：pairwise_complete` | `src/harness/dossier-content.js` svgFooterLines |

- 角色英文名（Conductor/Scout/…/Reviewer/Synthesizer）为侧栏双语角色标识，`demo_corpus` 为口径边界标注，均保留。
- 约束：不能改 `src/ui/app.js`、`src/harness/*`、`src/data/*`（legacy 逐字节不变），因此在 Harness 专属层 `harness.js` 做可见文本节点精确替换。

## 2. 改动

### `src/ui/harness.js` 新增 `initCopyPolish()`（`boot()` 调用）

```js
var VERIFY_ENUM_ZH = {
  supported: '有依据', weak: '证据较弱', needs_evidence: '需补证据',
  unsupported: '无依据', contradicted: '与证据矛盾', not_checked: '未核验'
};
function polishCopyText(s) {
  if (!s) return s;
  var out = s;
  out = out.replace(/主张核验状态为 (supported|weak|needs_evidence|unsupported|contradicted|not_checked)，证据强度有限：/g, function (m, k) {
    return '主张核验状态为「' + VERIFY_ENUM_ZH[k] + '」，证据强度有限：';
  });
  out = out.replace(/主张标为 (supported|weak|needs_evidence|unsupported|contradicted|not_checked) 且缺少证据\/产物支持：/g, function (m, k) {
    return '主张标为「' + VERIFY_ENUM_ZH[k] + '」且缺少证据/产物支持：';
  });
  out = out.replace(/只有 open blocker 阻断定稿，major\/minor 保持 open 披露。/g, '只有待处理的阻断项会阻断定稿，建议级发现保持待处理并如实披露。');
  out = out.replace(/仅用于演示类别门控与 weak\/needs_evidence。/g, '仅用于演示类别门控与「证据较弱 / 需补证据」状态。');
  out = out.replace(/pairwise_complete（缺失/g, '成对完整（缺失');
  out = out.replace(/缺失处理：pairwise_complete/g, '缺失处理：成对完整');
  return out;
}
```

- 仅处理可见节点：`.rr-sub, .fd-msg, .fc-msg, .f-msg, .mini-note, .ef-limits, .stat-table td, svg text, svg tspan`；跳过 `details / .sr-only / .tech-details / .trace-detail / .claim-text`（折叠技术详情、运行轨迹、证据卡原文引用保持原始英文枚举；导出 Markdown/JSON 文件内容不变）。
- 观察 `#streamInner`、`#wbPanel`、`#exportModal` 的 `childList + subtree`，每次重渲染后自动复跑（幂等：替换后的中文不再匹配原模式）。

### `tests/redteam/harness-ui-selftest.mjs`

- 1440 `fullFlow` 在 `streamReviewDedupe` 之后新增 `metrics.copyPolish`：收集 `#streamInner`/`#wbPanel` 可见文案，断言无 `weak|needs_evidence|unsupported|contradicted|not_checked|open blocker|major/minor|pairwise_complete` 残留，且 5 处中文化短语均出现。
- 导出弹窗打开后新增 `metrics.exportCopy`：`#exportModal` 可见预览与 `svg text` 无原始枚举，图表脚注含「缺失处理：成对完整」。
- 新增 `1440-copy-polish`、`1440-export-chart-copy` 断言。共 **135 项**。

## 3. 验证

- 实测（1440）：`copyPolish {"rawLeak":false,"zhWeak":true,"zhNeeds":true,"zhNote":true,"zhLimits":true,"zhPairwise":true}`；`exportCopy {"has":true,"rawLeak":false,"chartZh":true,"noPairwise":true}`；扫描输出 0 条原始枚举命中（仅剩角色英文名与 `demo_corpus`）；截图 `t79-wb-copy-1440.png`、`t79-export-chart-1440.png` 确认。
- `harness-ui-selftest` → **135/135**；`g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 0 命中；Node 292/292；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` → 仅已知非阻断 P2 `site-link-count-zero`。
- 1024×768 与 320×568 全状态审计：无重复标签（`dup`/`subset` 0 命中）、无新增裁剪回归。

## 4. 产物指纹

- Harness **804,220 B / `6f14522b7195b6b007109da02ec8ce4eccdc6ac7cd889a23b348437e60de4d60`**（短 `6f14522b…4d60`）；落地页 **39,089 B / `4e700c5e9b0d04d1f412f5087aa5dc0241c668fe65d9e52697eb6c28a4376991`**（短 `4e700c5e…6991`）；云端 170,369 B / `4c4dc239…050c`（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html` / `src/harness/*` / `src/data/*`；legacy 逐字节不变。
- 不改变核心语义、DOM 结构、aria 与键盘顺序；折叠技术详情与导出文件仍保留原始枚举便于追溯。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
