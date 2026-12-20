# T-43 · Harness wave-11：命令面板「处理人工闸门」+ 可见性解析修复

> 前置：T-42 已合并 main `02c6397` 并部署。本轮聚焦“等待人工拍板”这一关键节点的键盘可达性：Qoder 式「需要我」应当能被 ⌘K 一键直达，而不是只靠滚动寻找闸门按钮。

## 1. 评审发现

1. 命令面板（⌘K）已有 11 条命令（运行/暂停/演示/快速画像/新建/工作台/导出/单步/重置/聚焦输入/跳主内容），但在 `HUMAN_GATE` 等待拍板时没有一条直接指向闸门决定区的命令；此时 `#btnRun`、`#btnStep` 等不可用，面板可用命令偏少，键盘用户需要自行找闸门。
2. `resolveTarget(cmd)` 此前只取 `querySelector` 命中的第一个元素再判断可见性：若第一个命中元素是隐藏节点（如 `.gate-fixed-bar .gfb-btn` 在摘要可视时被加 `.gfb-away` 隐藏），会直接判为不可用，而不会继续尝试后续候选（如 `#blockerSummary .bs-item[data-goto-finding]`）。

## 2. 改动

### `src/ui/harness.js`（离线增强层，不改 `app.js`）

- `COMMANDS` 在 `workbench` 后新增：
  ```js
  { id: 'gate', label: '处理人工闸门', hint: '跳到阻断摘要与你的决定（等待拍板时可用）', keys: '闸门 阻断 审稿 gate 待处理 需要我', selector: '#alertSlot .gate-fixed-bar .gfb-btn, #blockerSummary .bs-item[data-goto-finding]' },
  ```
- `resolveTarget(cmd)`：按逗号拆分 selector，逐个候选元素检查 `hidden`、computed `display`/`visibility`、`getBoundingClientRect` 宽高，跳过不可见/零尺寸节点，返回第一个真正可见的目标；全部不可见才返回 `null`。命令面板可用性判定与执行目标解析共用该函数，保证“看得到 = 点得到”。

### `tests/redteam/harness-ui-selftest.mjs`

- 在 fullFlow 的闸门阶段新增 `metrics.gateCmd`：打开命令面板 → 断言存在 label 含「处理人工闸门」的命令 → 输入「闸门」过滤 → 断言结果含该命令 → Esc 关闭。
- 新增检查 `1440-gate-palette-command`：`hasGate && count >= 4 && filtered.some(l => l.includes('处理人工闸门')) && closed`。

### 指纹同步（本波合并时；T-45 wave-12 后的最终指纹见 `design/t-45-harness-wave12.md`）

- `release/study-agent-harness.html` 重建为 **777,382 B / `145291b9…700c`**。
- `site/index.html` 离线体积/哈希更新为 777,382 B / `145291b9…700c`，重算落地页指纹为 **39,089 B / `d30c9221…9b5a`**。
- `scripts/g3_material_check.mjs`、`tests/redteam/t30a-materials.mjs`、`docs/qa/submission-checklist.md`、`docs/qa/g3-landing-deploy.md`、`docs/qa/cloud-p1-acceptance.md`、`design/t-31-harness-ui.md`、`design/t-34-harness-wave3.md`、`design/t-42-harness-wave10.md` 同步。
- 云端 `release/study-agent-cloud.html` 未改，仍为 169,571 B / `8f3eb01c…d2f3`；legacy `release/study-agent.html` 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 顺带修复 G3 材料数字漂移（自 T-31 暗色重建起遗留）：`design/g3-demo-script.md`、`design/g3-post-draft.md`、`design/g3-screenshot-list.md` 仍写旧云端 152,313 B / `df90a3ef…06e9` 与 legacy 离线 699,675 B → 更新为离线 Harness 777,382 B / `145291b9…700c`、云端 169,571 B / `8f3eb01c…d2f3`（legacy 标注为仓库兼容附件）；`tests/redteam/t30a-materials.mjs` 的 checklist canonical 值由 `152,313 B` 改为 `169,571 B` 并加 `777,382 B`。`t30a-materials --strict --no-network` → 20/21（仅剩已知非阻断 P2 `site-link-count-zero`，P0=0、P1=0）。

## 3. 验证

- `harness-ui-selftest` → **72/72**（6 视口 1440/1280/1366/1024/768/320、闸门/弹窗对比度、阶段读数、回执层级、闸门命令面板）。
- `g3_material_check --strict` → **25/25**；`check.mjs` / `privacy_scan.mjs` 通过；Node 292/292；`t30b-site-chrome` exit 0。
- 线上部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。
- 复查无缺陷的状态：空闲工作台空态（1440/320）、就绪态（1440/320）、快速画像空提交错误态（1440/320）。

## 4. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变。
- 不新增功能语义、不改闸门行为，仅增强命令面板可达性与目标解析健壮性。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
