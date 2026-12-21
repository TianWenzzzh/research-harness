# T-86 · Harness wave-42：全站白色极简主题（替换暗色 Obsidian）

> 前置：T-85 已合并 main `99fc613` 并部署。用户要求：「不要使用这种浅蓝色啥的，就像 TRAE、DeepSeek-Harness 初始的白色基调就可以，要简约高级，每一个按钮都不要有 AI 味做到顶尖水平」。本轮把离线 Harness、云端增强、G3 落地页统一改为白色极简主题。

## 1. 设计口径

- **画布**：纯白 `#FFFFFF`；侧栏/次级面 `#FAFAFA`；输入/填充面 `#F4F4F5`；边框 `#E6E6EA`（强边框 `#D4D4D8`）。
- **文字**：主文字 `#18181B`；次文字 `#3F3F46`；弱文字 `#5F5F6A`；禁用 `#6B6B76`（浅底对比度均 ≥4.5:1）。
- **按钮**：主按钮 `#18181B` 墨色实心 + 白字，hover `#27272A`，active `#000000`；次按钮白底 + 1px `#E6E6EA` 细边 + 墨字，hover `#F4F4F5`；无渐变、无彩色光晕、无彩色阴影、无位移悬浮。危险按钮 `#DC2626` 实心白字。
- **语义色**：成功/完成 `#0F766E`（浅底 `rgba(15,118,110,.07)`）；警示/待人工 `#92400E`（浅底 `rgba(146,64,14,.06)`）；阻断/错误 `#DC2626`（浅底 `rgba(220,38,38,.06)`）。
- **去 AI 味**：移除 `radial-gradient` 背景、网格纹理、按钮渐变、彩色 drop-shadow、发光点；toast 改墨色底白字；弹窗白底 + 中性阴影 `0 20px 60px rgba(24,24,27,.14)`；backdrop `rgba(24,24,27,.28)`。
- **图表**：离线画像与档案图表柱色改墨色 `#18181B`（负值 `#92400E`），坐标轴 `#D4D4D8` / `#E4E4E7`，文字 `#18181B` / `#52525B`。
- **head 元信息**：三端均 `color-scheme: light`、`theme-color: #FFFFFF`、白底墨线 favicon。

## 2. 改动

### 离线 Harness（`src/ui/harness.css` + `src/ui/harness-template.html`）

- 暗色备份 `private/harness.dark.bak.css`；`private/light-harness.mjs` 做 hex/rgba 映射并追加 `T-86 wave-42 · Light minimal refinement` 覆盖层（`:root` 变量、纯白 body、去纹理、侧栏 `#FAFAFA`、扁平按钮、阶段轨、欢迎卡、闸门三栏白底 + 顶边墨/红/琥珀、composer 白底、工作台白底、modal/palette 白底、toast 墨色、定稿卡白底）。
- 对比度收敛：`#767680→#6B6B76`、`#71717A→#5F5F6A`、`#B45309→#92400E`；T-38 图表属性选择器恢复并重映射：
  `.dossier-chart svg rect[fill="#2563eb"]{fill:#18181B}`、`rect[fill="#b45309"]{fill:#92400E}`、`rect[fill="#0d9488"]{fill:#18181B}`、文字 `#18181B/#52525B`、线 `#E4E4E7/#D4D4D8`。
- `harness-template.html`：`color-scheme: light`、`theme-color #FFFFFF`、favicon 白底黑描边。

### 云端增强（`web/styles.css` + `web/template.html`）

- 暗色备份 `private/web.styles.dark.bak.css`；`private/light-cloud.mjs` 做 hex/rgba 映射并追加 `T-86 wave-42 · Cloud light minimal refinement`：白底卡片、`#FAFAFA` 步骤/日志/闸门头、墨色主按钮、白底细边次按钮、语义色状态、白底弹窗、墨色 toast、输入框聚焦墨边 + 8% 环（`textarea:focus-visible` 去额外 outline）。
- `web/template.html`：`color-scheme: light`、`theme-color #FFFFFF`、白底墨线 favicon。

### G3 落地页（`site/index.html`）

- 重写内联 `<style>` 为白色极简（保留全部选择器、布局与 1023/767/420 响应式断点）：纯白 body、去 radial/网格、墨色主 CTA、白底细边次 CTA、运行回执白卡、阶段轨墨/琥珀/青绿实线、章节编号与时间线墨色、代码块/数据卡/边界面板白底细边；`color-scheme: light`、`theme-color #FFFFFF`。
- 同步体积与哈希文案（`816,295 B` / `184,285 B` / `48b9153d…5baf` / `12a997da…b5fb`）；墨色 hex 在样式表内使用小写 `#18181b`，避免 `t30a-materials` 的 `([\d,]+)\s*B\b` 字节扫描把 `#18181B` 误判为 release 体积（CSS 十六进制大小写不敏感）。
- CSP 约束保持不变：无 `<script>` / `<img>` / `url(`，favicon 仅 `data:,`。

### 测试与指纹

- `tests/unit/build-harness.test.js`：断言 `color-scheme" content="light"` 与 `--bg:#FFFFFF`。
- `tests/redteam/harness-ui-selftest.mjs`：`1440-quick-profile-dark-charts` / `768-quick-charts-fit` 改为白底深字断言（`darkText === svgTextCount && svgTextCount > 0`）；`1440-receipt-hierarchy` 改为按钮无渐变（`finalBtnGradient === false`）。
- `tests/unit/t29b-web-build.test.js`：云端色板断言改为 `#FFFFFF/#FAFAFA/#F4F4F5/#E6E6EA/#D4D4D8/#18181B/#3F3F46/#5F5F6A/#0F766E/#92400E/#DC2626/#6B6B76`，并禁止暗色 token `#090D13/#7CB3FF/#3B82F6` 与蓝色渐变按钮。
- `scripts/g3_material_check.mjs`、`tests/redteam/t30a-materials.mjs`、`docs/qa/submission-checklist.md`、`docs/qa/g3-landing-deploy.md`、`docs/qa/cloud-p1-acceptance.md`、`design/t-31-harness-ui.md`、`design/t-34-harness-wave3.md`、`design/g3-screenshot-list.md`、`design/g3-post-draft.md`、`design/g3-demo-script.md` 同步新指纹。

## 3. 验证

- `node scripts/build_harness.mjs` / `node scripts/build_cloud.mjs` 可复现。
- `harness-ui-selftest` → **145/145**（10 视口，含对比度扫描）；`cloud_ui_smoke` → **42/42**；`g3_material_check --strict` → **25/25**；`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` → **292/292**；`check.mjs` ok；`privacy_scan.mjs` 0 命中；`t30b-site-chrome` exit 0；`t30a-materials --strict --no-network` exit 0（openP0/P1=0，仅已知非阻断 P2 `site-link-count-zero`）。
- 截图复查（`d:/AIC智能体互联/输出/harness-preview/`）：离线欢迎/闸门/工作台/导出/命令面板/新建/快速画像/暂停/闸门表单；云端入口/工作区/闸门（1440/320）；落地页（1440/320）。白色极简、墨色主按钮、无渐变无光晕。
- 部署后 curl 核对 `/`、`/harness`、`/study-agent.html`、`/cloud` 状态/字节/哈希与本地一致。

## 4. 产物指纹

- Harness **816,295 B / `48b9153d45907af205bf25e8a5e2a1f62d7e8a007b7f6acd794a1a8de5265baf`**（短 `48b9153d…5baf`）
- 云端 **184,285 B / `12a997da579441251d6c0c9a0fa06b20d6de556bb1030b0b63cee1517abdb5fb`**（短 `12a997da…b5fb`）
- 落地页 **35,924 B / `acbc809a00e134ae8b1d5c4b8fe2cb9599160dbbab3bc13a57c285a59540b7c2`**（短 `acbc809a…b7c2`）
- legacy `release/study-agent.html` 699,675 B / `39c4d3fc…13ba` 逐字节不变。

## 5. 边界

- 不改 `src/ui/app.js` / `styles.css` / `template.html` / `src/harness/*` / `src/data/*`；legacy 逐字节不变。
- 不改变核心语义、DOM 结构、aria 与键盘顺序；不新增功能。
- 口径不变：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 为 0/0；未做真人测试；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。
