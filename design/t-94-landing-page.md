# T-94 · 落地页产品缩影与首屏说服力规格

> 任务：**T-94**（产品设计 · 落地页首屏产品缩影 + 4 视口真实走查；只写 `design/t-94-landing-page.md`，不改 `site/`、产品代码、测试、历史设计文档）  
> 日期：2026-12-21  
> 基线：`main` `7a6f80c8093e59fa44392bb2762023d5eadb0837`（`git fetch origin` 后本机 `HEAD`、`origin/main` 一致；T-93 已合并）  
> 被测页面：`site/index.html` **35,925 B / `423ef8a28780e2297969cd017ff7d57567d4fe4dee543f3747be5334daec9617`**（短 `423ef8a2…9617`）  
> 性质：内部设计规格 + 真实 Chrome/CDP 走查（本地静态服务只读 `site/index.html`；**不是真人测试，不构成合规认证、辅助技术实测或对外验收结论**）  
> 口径：G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 记录保持 **0/0**；真实反馈 1 位（自由反馈，非结构化）；未做真人测试、未做读屏器人工走查；不写准确率/用户数/排名/百分比保证；不把自动化测试通过等同于用户可用。  
> 标记：**H-xx** 为本次走查问题，**D-xx** 为本规格决策，**AC-xx** 为实现后验收判据（本任务均未运行）。  
> 关联：[site/index.html](../site/index.html)、[g3-landing-spec.md](g3-landing-spec.md)、[t-93-offline-harness.md](t-93-offline-harness.md)、[g3-landing-deploy.md](../docs/qa/g3-landing-deploy.md)、[cloud-p1-acceptance.md](../docs/qa/cloud-p1-acceptance.md)、[t28-highlights.md](../docs/qa/t28-highlights.md)

---

## 1. 走查方法与证据

- 浏览器：真实 Chrome **157.0.8103.38**（`/opt/google/chrome/chrome`）headless + CDP；Node **v22.23.4**。
- 页面：本地临时静态服务只读提供 `/` → `site/index.html`（**未点击外链、未访问线上域名、未验证线上路由**）；每个视口独立 `Page.navigate` 重新加载。
- 走查脚本：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-94/capture.mjs`（只读页面，不修改仓库文件；共享目录副本，未入仓库）。
- 视口：**1440×900、1024×768、768×1024、320×640**。
- 截图：**8 张真实 PNG**（每视口首屏 + 整页各 1 张，`Page.captureScreenshot` 原图，未合成、未裁剪、未修图），位于 `/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-94/shots/`（见 §9）；探针原始数据 `.../t-94/manifest.json`。
- 每视口采集：
  1. 首屏矩形（header / eyebrow / h1 / sub / 双 CTA / fine / 右侧面板）与是否完整落在首屏；
  2. `documentElement.scrollWidth - innerWidth`、`body.scrollWidth - innerWidth`、可见元素越界清单；
  3. 全部可见 `a/button/summary/[role=button]` 的宽高（触控目标）；
  4. 整页可见文本节点对比度（WCAG 相对亮度，正常文本 4.5:1 / 大文本 3:1）；
  5. 键盘 Tab 走查 9 站（焦点元素、`outline-style/width/color/offset`、`box-shadow`）；
  6. `prefers-reduced-motion: reduce` 下 `scroll-behavior`、`transition-duration/property`、`animation-name`；
  7. CSP meta、`<link>`、标签计数、`url(`、`@import`、内联 `on*` 属性、`http(s)` URL、控制台错误、页面异常、网络请求；
  8. 必需文案 token、禁用词命中、首屏面板结构。

### 1.1 走查实测摘要（当前 `site/index.html`）

| 视口 | 页面高 | 横向溢出 | 首屏完整可见 | 触控 <40px | 对比度节点 / 最低 / 违规 | Tab 焦点环 | reduced-motion | 控制台错误 | 页面外部请求 |
|---|---|---|---|---|---|---|---|---|---|
| 1440×900 | 4,601 | 0（-10，含滚动条） | eyebrow / h1 / sub / 双 CTA / fine / run-panel | 12 | 163 / **4.77** / 0 | 9/9 `2px solid` | 0s / none | 0 | 0 |
| 1024×768 | 4,856 | 0（-10） | 同上 | 11 | 163 / **4.77** / 0 | 9/9 `2px solid` | 0s / none | 0 | 0 |
| 768×1024 | 5,461 | 0（-10） | 同上 | 11 | 163 / **4.77** / 0 | 9/9 `2px solid` | 0s / none | 0 | 0 |
| 320×640 | 7,835 | 0 | eyebrow / h1 / sub / 双 CTA / fine；**run-panel 不在首屏**（top 501.3 → bottom 1,072.5） | 7 | 158 / **4.77** / 0 | 9/9 `2px solid` | 0s / none | 0 | 0 |

- 越界元素仅 1 个：`.skip`（`left:-9999px`，跳到主要内容，设计如此）；无真实横向溢出。
- 页面标签：`script=0`、`img=0`、`iframe=0`、`canvas=0`、`video=0`、`audio=0`、`source=0`、`object=0`、`embed=0`、`picture=0`、`svg=1`（品牌 mark）；`<link>` 仅 1 个 `rel="icon" href="data:,"`；CSS `url(` false、`@import` false、内联 `on*` 属性 0。
- CSP：`default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src data:; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`。
- 页面内 `http(s)` URL 仅 4 个：GitHub 仓库 + `design/g3-demo-script.md`、`design/g3-post-draft.md`、`design/g3-screenshot-list.md`（均为 `<a>` 文本链接，非资源加载）。
- 首屏右侧面板（`.run-panel`）当前是 **`run-receipt · study-agent` 运行收据**：8 段轨（FRAME / SCOUT / DESIGN / ANALYZE / DRAFT / REVIEW / GATE / FINALIZE）+ 7 行数据（证据卡 6 张、模型建议/审稿备注 6+6、审稿阻断 3 blocker、首次 LLM 13,055ms、Token 1,486+1,497、导出 47,344 字符、构建体积离线 955,162 B / 云端 336,655 B）+ 3 个状态 pill。**不含侧栏 6 Agent、闸门三栏、工作台页签与证据/产物区**（`hasAgents=false`、`hasGateCols=false`、`hasWbTabs=false`）。
- 文案 token：`955,162`、`928ad4eb`、`336,655`、`27361e6d`、`699,675`、`39c4d3fc`、`G1 Gate 未签核`、`0/0`、`结构化 5 秒 / 60 秒`、`边界与验证分级`、`隐私与数据去向` 均存在；**`harness-ui-selftest`、`cloud_ui_smoke`、`Node 300`、`178`、`101` 均不存在**；当前可见文本未命中任务禁用词。
- 说明：1440 首次加载时 CDP 记录到少量 `chrome://...` 浏览器内部资源请求（Chrome 自身界面），不属于页面请求；页面请求仅文档本身；`t30b` 在 320/768/1440 实测 `externalRequests=0`。

### 1.2 基线核对与现有检查脚本

- `git fetch origin` 后：`HEAD = origin/main = 7a6f80c8093e59fa44392bb2762023d5eadb0837`（`feat(ui): T-93 离线 Harness 深度打磨… (#161)`）。
- 发布物指纹（走查前后未变）：
  - Harness：`release/study-agent-harness.html` **955,162 B / `928ad4ebfd362c5d24db1201ccd19b079e4daa75feade43b40064197798c105e`**（短 `928ad4eb…c105e`）
  - 云端：`release/study-agent-cloud.html` **336,655 B / `27361e6d2369513da214fa4bda888c5580e9003f262e190f8a54fb57675a6a9f`**（短 `27361e6d…6a9f`）
  - legacy：`release/study-agent.html` **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（短 `39c4d3fc…13ba`）
- 现有检查：`node scripts/g3_material_check.mjs` **25/25 ok**；`node tests/redteam/t30a-materials.mjs --no-network` **20/21 ok（openP0/P1=0，仅 P2 `site-link-count-zero`）**；`node tests/redteam/t30b-site-chrome.mjs` **2/2 ok**。
- 部署口径：`docs/qa/g3-landing-deploy.md` §18 记录线上最近成功部署仍为 T-88（旧指纹），T-93 待部署；`/study-agent.html` 在服务器上按 T-36/T-51 指向 Harness 同文件，仓库内 `release/study-agent.html` 为 legacy 兼容附件（699,675 B），两者不可混淆（见 §11）。

---

## 2. 问题（现状走查结论，按优先级）

> 级别：P0 = 阻断核心任务或造成错误结论/数据风险；P1 = 明显损害首屏说服力、关键视口可用性或与任务规格直接冲突，应在本规格定稿；P2 = 一致性与打磨。**P0：0 项。**

| ID | 级别 | 问题 | 关键证据（文件:行 / 实测 / 截图） | 目标 |
|---|---|---|---|---|
| H-01 | **P1** | **首屏没有 Harness 产品缩影**：当前右侧 `.run-panel` 是运行收据（8 段轨 + 7 行数字），看不到产品的核心结构——侧栏 6 个科研 Agent、7 阶段轨（含 HUMAN_GATE）、闸门三栏（主张与证据 / Reviewer 审稿发现 / 你的决定）、工作台页签（产物 / 证据与主张 / 审稿闸门 / 运行轨迹）与证据/产物区；「可核验、可复算、人工拍板」只靠副标一句文案承载，3 秒内看不出产品长什么样、谁在拍板 | `site/index.html:295-325`（`.run-panel`）；`manifest.json` `heroPanel`：`hasAgents=false`、`hasGateCols=false`、`hasWbTabs=false`；截图 `landing-1440x900-first.png`、`landing-1024x768-first.png`、`landing-768x1024-first.png`、`landing-320x640-first.png` | §3（D-01～D-06、AC-01～AC-12） |
| H-02 | **P1** | **首屏主 CTA 路径与任务要求不一致**：当前首屏主按钮为「打开 Harness 工作台（离线）」→ `/harness`，次按钮「打开云端增强（真实检索+模型建议）」→ `/cloud`；任务要求双 CTA 为离线 `/study-agent.html`、云端 `/cloud`。`/study-agent.html` 当前只出现在 §05 提交材料列表（`site/index.html:441`，文案「打开离线演示（无需联网/Key）」） | `site/index.html:289-292,441`；`manifest.json` `ctas`（`/harness`、`/cloud`）与 `allLinks`；`t30b` 仅因提交区链接才判定 `hasOffline=true` | §4.1（D-07、AC-13～AC-15） |
| H-03 | **P1** | **真实数据区缺少当前自动化测试计数**：页面已有三个发布物指纹（955,162 B / `928ad4eb…c105e`、336,655 B / `27361e6d…6a9f`、699,675 B / `39c4d3fc…13ba`），但没有 `harness-ui-selftest` 178、`cloud_ui_smoke` 101、`Node` 300 及其来源/日期；任务要求真实数据区更新到当前指纹与计数 | `site/index.html:376-387`（构建体积卡）；`manifest.json` `tokens`：`harness-ui-selftest=false`、`cloud_ui_smoke=false`、`Node 300=false`、`178=false`、`101=false` | §4.3（D-08、AC-19～AC-22） |
| H-04 | **P1** | **非主按钮交互目标高度 < 40px**：主 CTA 48px（320 为 46px）达标，但品牌链接 24px、顶部导航 21.4px、提交区链接 22.9px、页脚链接 20.6px；320 实测 7 个：品牌 22.3、顶部 GitHub 19.8、提交区 3 链接 22.9、页脚 GitHub 19.8、隐私 19.8 | `manifest.json` 各视口 `smallTargets`；`site/index.html:51-58,177-190,438-442,451-455`；截图 `landing-320x640-first.png`、`landing-320x640-full.png` | §6.4（D-12、AC-33） |
| H-05 | **P1** | **320×640 首屏看不到产品缩影**：`.run-panel` top 501.3 → bottom 1,072.5，首屏只露出收据标题与 1 行；若按 T-94 加入缩影，必须在 320 做紧凑版并收紧首屏间距，保证 H1/副标/双 CTA/缩影四部分均在 640 内完整可见 | `manifest.json` 320 `first.inFirst.runPanel=false`；`first.runPanel={top:501.3,bottom:1072.5}`；截图 `landing-320x640-first.png` | §3.3（D-03、AC-07） |
| H-06 | **P2** | 1024×768 下 H1 为 58px，标题折成 3 行（高 184.4px），双 CTA 被迫换成 2 行；仍在首屏内（fine bottom 632 < 768），但挤压首屏空间、影响产品缩影高度预算 | `manifest.json` 1024 `first.h1.height=184.4`、`ctaPrimary.top=460.5`、`ctaSecondary.top=520.5`；截图 `landing-1024x768-first.png` | §3.3（D-04：1024–1199 标题降为约 46px，≤2 行） |
| H-07 | **P2** | `t30a` 已知 P2 `site-link-count-zero`：`<link>` 总数为 1（`rel="icon" href="data:,"`）；无网络请求、非阻断；任务要求 favicon 仅 `data:,`，保留该 P2 并记录，不新增任何 `<link>` | `t30a` 输出 `failedChecks:["site-link-count-zero"]`、`openP2=1`；`manifest.json` `links` | §7.2（AC-40） |
| H-08 | **P2** | 线上部署滞后：`docs/qa/g3-landing-deploy.md` §18 记录线上最近成功部署为 T-88，T-93 待部署；若部署后 `/study-agent.html` 仍指向 legacy 699,675 B，则首屏离线 CTA 会把用户带到旧界面（与 T-36/T-51 修复目标冲突） | `docs/qa/g3-landing-deploy.md:203,315`；`deploy/nginx/study-agent-cloud.conf:34-37`（示例仍 alias legacy）；`server/app.js:162,213`（Node 路由读 legacy） | §11 遗留风险 3（部署前必须 curl 校验 `/study-agent.html` = 955,162 B） |

**现状已符合 / 本波不可回归**：

- 1440/1024/768/320 四视口 0 横向溢出；越界仅 `.skip`。
- 整页文本对比度 0 违规，最低 **4.77:1**（`2026-12-20` 标签）。
- 键盘 Tab 9 站均有 `outline: 2px solid`；`.skip` 首次 Tab 可见（左上角）。
- `prefers-reduced-motion: reduce` 下 `scroll-behavior:auto`，所有采样元素 `transition-duration:0s`、`transition-property:none`、`animation-name:none`。
- CSP 强策略、favicon `data:,`、无脚本/图片/iframe/canvas/video/audio/source/object/embed/picture、无 `url(`/@import/内联事件、无外链资源、0 控制台错误。
- 既有必需文案与边界：H1 / 副标 / 三亮点 / 真实数据四项 / 边界 7 条 / 隐私 6 条 / 视频与材料 / 页脚；G1 Gate 未签核；结构化 5 秒 / 60 秒 / T0–T1 = 0/0；真实反馈 1 位（自由反馈）；L0–L2 已做、未做 L3/L4。
- 三个 release 指纹逐字节未变（Harness 955,162 / 云端 336,655 / legacy 699,675）。

---

## 3. 规格：首屏 Harness 产品缩影（核心）

### 3.1 目标与 3 秒信息层级（D-01）

首屏在 3 秒内让访客读出三件事，并由产品缩影给出对应“物证”：

| 3 秒要读出 | 首屏文字锚点 | 产品缩影对应块 | 逐字标注 |
|---|---|---|---|
| **可核验** | 副标「可核验、可复算、人工拍板」 | 闸门 01 / CLAIM「主张与证据」+ 工作台「证据卡 6 张 · OpenAlex / Crossref」+「模型建议，非证据」 | `可核验` |
| **可复算** | 同上 | 工作台「产物」：`research-dossier.md` / `run-bundle.json` / `trace.jsonl` +「回放一致 · hash 校验」 | `可复算` |
| **人工拍板** | 同上 | 闸门 03 / DECISION「你的决定」：`接受修改 / 手动改写 / 写理由覆盖` +「人工覆盖，不算系统通过」 | `人工拍板` |

- 缩影是**纯 HTML/CSS 的静态结构示意**（不是截图、不是真实运行画面、不是可点击演示），必须带可见标注「静态示意 · 非本次运行状态」。
- 缩影不新增任何“3 秒测试已通过”的宣称：本规格以首屏信息层级与结构断言验收；真人 3 秒 / 5 秒计时测试仍为 0/0（见 §11）。

### 3.2 DOM 结构、语义与内容字典（D-02）

推荐结构（类名可调整，但语义、顺序与逐字文案必须一致；缩影内**不得**出现 `a`/`button`/`tabindex`/`svg`/`img`）：

```html
<aside class="microcosm" aria-labelledby="microcosm-title">
  <div class="mc-head">
    <p id="microcosm-title" class="mc-title">Harness 产品缩影</p>
    <span class="mc-static">静态示意 · 非本次运行状态</span>
  </div>
  <div class="mc-chrome" aria-hidden="true">…窗口点 / study agent / HARNESS / LOCAL · 离线 / 等待人工闸门…</div>
  <div class="mc-body">
    <div class="mc-side" role="group" aria-label="侧栏：6 个科研 Agent">
      <p class="mc-k">科研 Agent <span>6 个角色</span></p>
      <ul class="mc-agents">…6 项：编 协调编排 Conductor / 侦 证据侦察 Scout / 设 研究设计 Methodologist / 析 数据分析 Analyst / 稿 证据链草稿 Synthesizer / 审 审稿 Reviewer…</ul>
    </div>
    <div class="mc-main">
      <ol class="mc-stages" aria-label="7 阶段进度">…01 FRAME 界定问题 … 06 REVIEW 审稿 → HUMAN_GATE 人工闸门 → 07 FINALIZE 定稿与导出…</ol>
      <div class="mc-gate" role="group" aria-label="人工闸门三栏：主张与证据、Reviewer 审稿发现、你的决定">
        <section class="mc-col mc-claim"><p class="mc-k">01 / CLAIM</p><h3>主张与证据</h3><p>引用必须命中证据卡</p><span class="mc-tag ok">可核验</span></section>
        <section class="mc-col mc-review"><p class="mc-k">02 / REVIEW</p><h3>Reviewer 审稿发现</h3><p>3 条阻断 · 待人工决定</p></section>
        <section class="mc-col mc-decision"><p class="mc-k">03 / DECISION</p><h3>你的决定</h3><p>接受修改 / 手动改写 / 写理由覆盖</p><p class="mc-note">人工覆盖，不算系统通过</p><span class="mc-tag warn">人工拍板</span></section>
      </div>
      <div class="mc-wb" role="group" aria-label="工作台：产物、证据与主张、审稿闸门、运行轨迹">
        <p class="mc-k">工作台 <span class="mc-tabs">产物 / 证据与主张 / 审稿闸门 / 运行轨迹</span></p>
        <p class="mc-line"><span class="mc-tag ok">可核验</span> 证据卡 6 张 · OpenAlex / Crossref <span class="mc-muted">模型建议，非证据</span></p>
        <p class="mc-line"><span class="mc-tag ok">可复算</span> 产物 research-dossier.md · run-bundle.json · trace.jsonl <span class="mc-muted">回放一致 · hash 校验</span></p>
      </div>
    </div>
  </div>
  <p class="mc-foot">产品缩影为静态示意（结构取自离线 Harness）；数值与来源见下方「真实数据」。</p>
</aside>
```

> 说明：上面的 `<h3>` 仅用于列标题；若担心与页面标题层级冲突，可用 `<p class="mc-col-title">` 配合 `aria-labelledby`，但可见文字不变。

**逐字文案字典**（实现后由测试断言）：

| 块 | 逐字文案 | 说明 |
|---|---|---|
| 缩影标题 | `Harness 产品缩影`；`静态示意 · 非本次运行状态` | 防误导：不是本次真实运行画面 |
| 窗口条 | `study agent`；`HARNESS`；`LOCAL · 离线`；`等待人工闸门` | 取自离线 Harness 品牌与状态 |
| 侧栏标题 | `科研 Agent`；`6 个角色` | 与工作台侧栏一致 |
| 6 Agent | `编` 协调编排 `Conductor`；`侦` 证据侦察 `Scout`；`设` 研究设计 `Methodologist`；`析` 数据分析 `Analyst`；`稿` 证据链草稿 `Synthesizer`；`审` 审稿 `Reviewer` | 6 个，顺序固定；对应 `src/ui/app.js:55-62` `ROLES` |
| 阶段轨标题 | `研究流程 · 7 阶段` | 与工作台进度头一致 |
| 7 阶段 | `01 FRAME 界定问题`；`02 SCOUT 证据侦察`；`03 DESIGN 研究设计`；`04 ANALYZE 数据分析`；`05 DRAFT 证据链草稿`；`06 REVIEW 审稿`；`07 FINALIZE 定稿与导出` | 7 个，顺序固定；对应 `src/ui/app.js:46-52` `STAGE_DEFS` |
| 闸门标记 | `HUMAN_GATE 人工闸门` | 位于 06 REVIEW 与 07 FINALIZE 之间，取自产品闸门轨 |
| 闸门 01 | `01 / CLAIM`；`主张与证据`；`引用必须命中证据卡`；`可核验` | 取自 `src/ui/app.js:1376-1378` 与证据门控口径 |
| 闸门 02 | `02 / REVIEW`；`Reviewer 审稿发现`；`3 条阻断 · 待人工决定` | 取自 `src/ui/app.js:1380-1382` 与真实运行 3 条 blocker（2026-12-20） |
| 闸门 03 | `03 / DECISION`；`你的决定`；`接受修改 / 手动改写 / 写理由覆盖`；`人工覆盖，不算系统通过`；`人工拍板` | 取自 `src/ui/app.js:1384-1386,1420` 与 T-30A 规格 |
| 工作台 | `工作台`；`产物`；`证据与主张`；`审稿闸门`；`运行轨迹` | 4 个页签，取自 `src/ui/app.js:1690-1693` |
| 证据行 | `可核验`；`证据卡 6 张 · OpenAlex / Crossref`；`模型建议，非证据` | 真实运行 6 张证据卡（2026-12-20）；模型建议标注 |
| 产物行 | `可复算`；`research-dossier.md`；`run-bundle.json`；`trace.jsonl`；`回放一致 · hash 校验` | 3 个导出文件与只读回放能力（T-92/T-93） |
| 脚注 | `产品缩影为静态示意（结构取自离线 Harness）；数值与来源见下方「真实数据」。` | 明确示意性质与数据出处 |

- **数据诚实**：缩影中的 `6 张证据卡`、`3 条阻断`、3 个产物文件名均来自真实运行/产品定义，不新增 DOI、作者、论文标题、用户数、准确率、百分比或排名；不写具体 Session ID。
- **非交互**：不用 `<button>`/`<a>` 做“假按钮”；状态用 `<span>` 静态 chip；无 hover/active/动画/自动轮播/数字滚动。
- **不被读屏忽略**：不要给整个缩影 `role="img"` 或 `aria-hidden="true"`；关键文案必须是真实 DOM 文本，装饰点/线用 `aria-hidden="true"`。

### 3.3 响应式与首屏预算（D-03、D-04）

Hero 结构：`.hero-grid` 三个 DOM 子项按顺序为 `.hero-copy`（eyebrow / h1 / sub / CTA）→ `.microcosm` → `.hero-fine`（边界小字）。≥1024 用 grid areas 两栏（左 copy + fine，右 microcosm 跨两行）；≤1023 单列（copy → microcosm → fine）。这样 320 首屏先看到缩影，fine 可落在首屏下沿或折线下（但必须在 DOM 与页面文本中）。

| 视口 | Hero 布局 | 缩影布局 | 首屏必须完整可见 | 尺寸预算 / 验收 |
|---|---|---|---|---|
| 1440×900 | 两栏：左 copy + fine，右缩影；gap 40–48；wrap 最大 1160、左右 32 | 侧栏 104–120px + 主区；闸门三栏并排；工作台两行 | header、eyebrow、H1（≤2 行）、副标、双 CTA、缩影全部（含脚注）、fine | 缩影高度 ≤ 640px，bottom ≤ 880；H1 58px、≤2 行 |
| 1024×768 | 两栏（内容 960，左右 32）；gap 36–40；H1 降为约 **46px**（`clamp(30px, 4.5vw, 58px)` 或等价断点），≤2 行 | 侧栏 84–96px + 主区；闸门三栏并排（每栏 ≥ 88px）；工作台两行 | 同上（缩影全部） | 缩影高度 ≤ 540px，bottom ≤ 740；双 CTA 可并排或换 2 行，不溢出 |
| 768×1024 | 单列：copy → 缩影 → fine；左右 24；缩影 max-width 640 | 侧栏 110–120px + 主区；闸门三栏并排；工作台两行 | 同上（缩影全部） | 缩影高度 ≤ 500px，bottom ≤ 1,010；H1 ≤2 行；无裁切 |
| 320×640 | 单列：copy → 缩影 → fine；左右 14；hero 上留白收紧至 ≤28px（建议 20），eyebrow 下距 ≤10，h1 下距 ≤10，副标下距 ≤14，CTA 间距 8、下距 ≤10 | 紧凑：窗口条 1 行；6 Agent 用 2×3 或 6 列紧凑格；7 阶段用 **4+3 两行网格**（保留 01–07 与 HUMAN_GATE 标记）；闸门三栏并排（`minmax(0,1fr)`，内边距 6px，标题可换行）；工作台 2 行（页签可换行） | header、eyebrow、H1（≤2 行，30px）、副标（16px）、双 CTA（各 46px 高、整行堆叠）、**缩影四部分全部**（侧栏 6 Agent / 7 阶段轨 / 闸门三栏 / 工作台证据与产物） | 缩影高度 ≤ 255px，bottom ≤ 640；fine 可在折线下；无横向溢出；缩影字号 ≥10px，关键标注（可核验/可复算/人工拍板）≥11px/600 |

- 320 首屏预算参考：header ≤ 60 + hero 上留白 20 + eyebrow 27+10 + H1 67+10 + 副标 50+14 + CTA 46+8+46+10 ≈ 368 → 缩影 top ≈ 378；缩影 ≤ 255 → bottom ≤ 633 < 640。
- 768/1024/1440 的缩影必须**整块**落在首屏内（`bottom ≤ innerHeight`），不允许只露一半；320 必须四部分全部落在首屏内。
- 长哈希/文件名用 `overflow-wrap:anywhere`；grid/flex 子项一律 `min-width:0`；不得用横向滚动容器。

### 3.4 视觉与样式约束（D-05）

- 只用 `site/index.html` 既有 tokens，不新增颜色/字号体系：
  - 背景 `#FFFFFF` / `#FAFAFA` / `#F4F4F5`；边框 `#E6E6EA` / `#D4D4D8`；
  - 文字 `#18181B` / `#3F3F46` / `#5F5F6A`；主按钮 `#18181B` 白字；
  - 语义色 `#0F766E`（ok / ok-bg `rgba(15,118,110,.07)` / ok-line `rgba(15,118,110,.22)`）、`#92400E`（warn / warn-bg `rgba(146,64,14,.06)` / warn-line `rgba(146,64,14,.22)`）、`#DC2626`（danger，仅细边/点或白底文字）；
  - 字体栈沿用 `--sans` / `--mono`，**不引入外链字体、`@font-face`、图标库**；圆角 16/12/9；阴影 `--shadow-sm`。
- 缩影风格：白底卡片 + 1px 细边 + 轻阴影 + 发丝分隔线 + 等宽小标（mono kicker）+ 状态 pill，沿用全站白色极简语汇（T-86）；**不是仿截图**，不使用渐变、玻璃拟态、彩色光晕、背景图。
- 缩影字号：标题/列标题 ≥11px/650；正文与标签 ≥10px；关键标注（可核验/可复算/人工拍板）≥11px/600；行高 ≥1.35。禁止用 `#A1A1AA` 等浅灰做正文文字。
- 状态不靠颜色单独表达：阻断/覆盖/待决定同时带文字（`3 条阻断 · 待人工决定`、`人工覆盖，不算系统通过`）。
- 无动效：缩影不设置 transition/animation；hover 无变化（非交互）。

### 3.5 可访问性与语义（D-06）

- `<aside class="microcosm" aria-labelledby="microcosm-title">`；标题用 `<p id="microcosm-title">`（或 `<h2>`，不得用 `<h1>`）。
- 分组用 `role="group"` + `aria-label`（侧栏 6 Agent、7 阶段进度、人工闸门三栏、工作台）；装饰性窗口点/竖线/圆点 `aria-hidden="true"`。
- 缩影内 0 个可聚焦元素：Tab 顺序不受缩影干扰（见 §6.5）。
- 真实 DOM 文本（不是 `background`/`content` 生成的关键文字）；320 缩放/换行不截断、不重叠。
- 本规格不宣称读屏器人工验收；自动语义检查不等同辅助技术实测（未做，见 §11）。

---

## 4. 内容层级与真实数据

### 4.1 Hero 文案与双 CTA（D-07）

| 元素 | 逐字文案 / 值 | 约束 |
|---|---|---|
| 顶栏品牌 | `Study Agent` + `HARNESS`（内联 SVG 品牌 mark 保留） | 品牌链接 `#top`；最小高度 ≥40px（见 §6.4） |
| 顶栏导航 | `亮点` `#highlights`、`真实数据` `#real-data`、`边界` `#boundary`、`隐私` `#privacy`、`GitHub 仓库 ↗` | 320 隐藏 4 个页内导航，保留 GitHub；均 ≥40px 高 |
| 眉标 | `科研协作 Harness · 离线 + 云端双轨` | 保持逐字（`hero-spec-copy-verbatim`） |
| H1 | `Study Agent · 科研协作 Harness` | 全页唯一 `<h1>`；文本内容必须含该串；1440/1024/768/320 均 ≤2 行 |
| 副标 | `可核验、可复算、人工拍板的科研协作工作台` | 保持逐字；3 秒信息锚点 |
| 主 CTA | `打开离线演示（无需联网/Key）` → **`/study-agent.html`** | `<a>`；DOM 在次 CTA 之前；48px 高（320 为 46px）；当前 `/harness` 改为 `/study-agent.html` |
| 次 CTA | `打开云端增强（真实检索+模型建议）` → **`/cloud`** | `<a>`；白底细边；48px / 46px |
| 首屏小字 | `离线版 955,162 B · 0 外部请求；云端真实检索与 DeepSeek 实测见下方「真实数据」（2026-12-20）。G1 Gate 未签核，非真人测试。` | **保持逐字**（`g3_material_check` 的 `hero-spec-copy-verbatim` 整句断言）；可在其后另起一行补充「指纹与测试计数更新于 2026-12-21」，不得改动原句 |
| 产品缩影 | 见 §3 | 放在 copy 与 fine 之间（≤1023）或右栏（≥1024） |
| 外链属性 | GitHub 仓库与 3 个设计文档链接 | `target="_blank" rel="noopener noreferrer"` 且 `aria-label` 含「外部链接」；不得新增其他外链 |

- 主 CTA 改到 `/study-agent.html` 的说明：按 `docs/qa/g3-landing-deploy.md` T-36/T-51 记录，线上 `/study-agent.html` 与 `/harness` 提供同一 Harness 文件（当前 955,162 B / `928ad4eb…c105e`）；仓库内 `release/study-agent.html` 仍是 legacy 699,675 B，仅作回归/兼容附件。部署前必须 curl 复核（见 §11）。
- 兼容性：`g3_material_check` 与 `t30a` 只要求页面存在 `href="/study-agent.html"` 与 `href="/cloud"`；主 CTA 改为 `/study-agent.html` 后仍满足，`t30b` 的 `a[href="/study-agent.html"]` 可见性检查也更直接。`/harness` 不再作为首屏 CTA（可完全移除该链接）。

### 4.2 三个亮点（`#highlights`，保持）

- 三卡标题/正文/实测小字逐字保留：
  1. `证据门控`：引用必须命中真实检索到的证据卡；模型输出只作建议，标注「模型建议，非证据」；meta 保留 `6 张证据卡（OpenAlex / Crossref）`、`suggestedClaims=6`、`reviewNotes=6`、`rejected=0`、`unknown=0`（2026-12-20）。
  2. `审稿对抗 + 人工闸门`：blocker 未处理不得定稿；三种动作；`人工覆盖，不算系统通过` 并留痕；meta 保留 3 条 blocker 经 `accept_fix` 后 `done/FINALIZE`（2026-12-20）。
  3. `离线可复现 + 云端增强双轨`：离线单文件 **955,162 B**、零外部请求、无需 Key；云端增强真实检索 + 模型建议；导出 `research-dossier.md`、`run-bundle.json`、`cloud-supplement.json`；meta 保留 `离线 955,162 B（0 外部请求）；云端前端 336,655 B；导出 47,344 字符含「模型建议（非证据）」（2026-12-20）`。
- 不改写成“全自动/替代人/准确率保证”；不新增用户数/排名。

### 4.3 真实数据区更新（`#real-data`，D-08）

- 标题保持 **`真实运行与实测数据（2026-12-20）`**（`g3_material_check` 的 `required-copy-and-boundaries` 逐字要求；若工程要改日期，必须同步改脚本与红队测试，先写失败测试，见 §7.4）。
- 在导语后新增一行更新说明：`构建指纹与自动化测试计数更新于 2026-12-21（来源：docs/qa/g3-landing-deploy.md §18；本地 wc -c + sha256sum）。`
- 原始口径 `<p class="raw-facts">` **必须保留**，并保留全部 11 个 token（`g3_material_check` 的 `raw-data-facts-present`）：
  `6 证据卡 · 6+6 建议/备注 · 0 unknown · 3 blocker · 13,055ms · 1,486+1,497 tokens · 47,344 字符导出 · 320 1,170px · 1024 两栏 · 离线 955,162 B · 云端 336,655 B`
  可追加：` · legacy 699,675 B · 自检 178/178 · 云端 UI 101/101 · Node 300/300`。
- 卡片内容（保留 4 张 + 新增第 5 张全宽卡）：

| 卡片 | 展示数值（逐字） | 来源 / 日期 |
|---|---|---|
| 真实检索（保持） | 6 张证据卡（OpenAlex / Crossref）；无 LLM Key 真实外网检索；3 条 blocker 经 accept_fix 后 done/FINALIZE；导出 research-dossier.md **47,105 字符**（含云端章节） | `docs/qa/cloud-p1-acceptance.md` §9 部署后真实环境记录，2026-12-20；阿里云 ECS 临时域名 `study.47.114.38.125.sslip.io` |
| 真实 LLM（保持） | DeepSeek `deepseek-flash`；首次调用 **13,055ms**；prompt **1,486** tokens + completion **1,497** tokens；6 suggestedClaims、6 reviewNotes、0 rejected、0 unknown citation；3 条 blocker 经 accept_fix 后 done/FINALIZE；导出 **47,344 字符** 含「模型建议（非证据）」；同问题二次运行命中 LLM 缓存（0ms） | `docs/qa/cloud-p1-acceptance.md` §9，2026-12-20（无 fixture；Key 仅服务端） |
| 前端体验实测（保持） | `320` 首动作 `1,170px`（≤1,200px）；`1024` 两栏 + 决定整行（决定 698 / 主张 343 / 审稿 343px，首动作 229.56px） | `docs/qa/t28-highlights.md`，2026-12-20（真实 Chrome 157 / CDP；内部自动化，非真人测试） |
| 构建体积（更新为当前指纹） | `Harness 955,162 B`（`928ad4eb…c105e`，`release/study-agent-harness.html`，0 外部请求；线上 `/study-agent.html` 与 `/harness` 同文件）；`云端 336,655 B`（`27361e6d…6a9f`，`release/study-agent-cloud.html`）；`legacy 699,675 B`（`39c4d3fc…13ba`，`release/study-agent.html`，仅回归/兼容附件，不作为对外主入口） | 本地 `wc -c` + `sha256sum`，2026-12-21；与 `docs/qa/g3-landing-deploy.md` §18 一致 |
| **自动化测试计数（新增，全宽）** | **`harness-ui-selftest` 178/178** · **`cloud_ui_smoke` 101/101** · **`Node` 300/300** | `docs/qa/g3-landing-deploy.md` §18，2026-12-21；T-94 复跑同结果（内部自动化；`cloud_ui_smoke` 为真实 Chrome/CDP + fixture 注入，未访问真实外网/模型；非真人测试、非读屏器人工走查、非合规认证） |

- **云端哈希更正**：短哈希为 **`27361e6d…6a9f`**，完整为 `27361e6d2369513da214fa4bda888c5580e9003f262e190f8a54fb57675a6a9f`（中段为 `1e6d`，不是 `1d6d`）。实现与测试必须 grep 确认错误短哈希不存在（AC-19）。
- 版式：前 4 卡沿用 `.grid2`；第 5 卡 `.data-card.wide`（`grid-column:1/-1`），内部 3 个计数项横向三列（≤767 单列/逐行），等宽数字 `font-variant-numeric:tabular-nums`，长哈希 `overflow-wrap:anywhere`，不横向滚动。
- 保留脚注逐字：`实测记录仅说明本次真实运行与自动化验收结果；真实反馈仅 1 位用户自由反馈（非结构化），结构化 5 秒 / 60 秒 / T0–T1 仍为 0/0；G1 Gate 未签核。`
- 禁止：把 13,055ms 写成平均延迟/保证速度；把 6 张证据卡写成全部文献；把 6 条模型建议写成已确认结论；把 47,344 字符写成准确率；省略来源/日期；混用 47,105 与 47,344 不标注；新增任何准确率、用户数、排名、百分比类宣传数字（现有「真实反馈 1 位」是如实边界披露，必须保留）。

### 4.4 页面顺序与锚点（保持）

`header` → `main#main` → `#top`（Hero + 缩影）→ `#highlights` → `#real-data` → `#boundary` → `#privacy` → `#submission` → `footer`。`id` 不得重复；跳转链接 `跳到主要内容` 指向 `#main`；页内导航 4 个锚点保持。

---

## 5. 边界与验证分级、隐私与口径（保持 + 增量说明）

- `#boundary` 保持：标签行 `L0–L2 已做`、`未做 L3/L4`、`真实反馈 1 位`、`结构化 0/0`、`G1 Gate 未签核`；7 条定义逐字保留（验证级别、真实环境、未做级别、用户验证、Gate 与人工验收、产品边界、部署边界），包含 `L0–L2：确定性校验 + 同环境回放（已做）`、`L3 独立实现重跑`、`L4 外部专家复核`。
- `#privacy` 保持 6 条逐字：匿名会话（`sa_anon`、`HttpOnly Cookie`、`SameSite=Lax`、`Path=/`）、数据去向（OpenAlex / Crossref / DeepSeek，`不会写入公开仓库`）、模型 Key（仅服务端 `/etc/study-agent/cloud.env` 权限 600，`模型 Key 仅保存在服务端`）、离线版（0 外部请求、无 Key）、导出与留痕、敏感内容提醒；保持 `不写入公开仓库` 与 `不会写入公开仓库` 两处原句。静态落地页不设 Cookie、不加载外部字体/图片/统计；匿名 Cookie 仅进入 `/cloud` 后由服务端设置；不写「完全匿名/绝对安全」。
- `#submission` 保持视频占位句 `3 分钟演示视频（占位：待负责人录制/上传）`（仅该行允许「占位/待负责人」）、3 个 GitHub 材料链接、离线演示入口、Session ID 待负责人提供；`#privacy` 锚点、`footer` 日期与边界小字保留：`G1 Gate 未签核 · 非真人测试 · 结构化 5 秒/60 秒/T0–T1 = 0/0 · 真实反馈 1 位（自由反馈）`。
- 增量说明：
  - 缩影脚注：`产品缩影为静态示意（结构取自离线 Harness）；数值与来源见下方「真实数据」。`
  - 测试计数卡边界：`内部自动化检查；非真人测试、非读屏器人工走查、非合规认证；不代表用户可用。`
- 口径红线（页面文案）：G1 Gate 未签核；结构化 0/0；真实反馈 1 位（自由反馈，非结构化）；非真人测试；未做读屏器人工走查；不宣称已通过 L3/L4、无障碍合规或读屏器验收；不把测试全绿写成用户可用。

---

## 6. 静态约束、CSP 与可访问性

### 6.1 CSP 与 favicon（必须逐字保持）

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src data:; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'">
<link rel="icon" href="data:,">
```

- CSP 必须包含 `default-src 'none'`、`style-src 'unsafe-inline'`、`script-src 'none'`、`img-src data:`、`font-src 'none'`、`connect-src 'none'`、`base-uri 'none'`、`form-action 'none'`、`frame-ancestors 'none'`，且不得含 `unsafe-eval` 或 `*`（`g3_material_check` / `t30a` 双重要求；`img-src data:` 虽当前无图片也必须保留以兼容检查）。
- `<link>` 仅此 1 个 favicon `data:,`；不得新增 stylesheet / preload / preconnect / dns-prefetch / icon 图片等任何 `<link>`。

### 6.2 禁止标签与写法（全页，含缩影）

- 禁止标签：`<script>`、`<img>`、`<picture>`、`<iframe>`、`<object>`、`<embed>`、`<video>`、`<audio>`、`<source>`、`<canvas>`；`<svg>` 仅保留现有品牌 mark 1 个，缩影内不得新增 SVG。
- 禁止 CSS/属性：`url(`、`@import`、`data:image/`、`@font-face`、内联事件属性 `on*=`、`d:/` 路径、`file://` 路径。
- 禁止外部资源与新增 URL：页面中 `http(s)://` 只允许现有 4 个 GitHub 地址（仓库 + 3 个设计文档）；不得新增任何 `http(s)` 文本 URL（包括来源链接；来源用仓库相对路径文本 `docs/qa/...`）。
- 禁止 JS 与存储：无 `<script>`，不读写 `localStorage/sessionStorage/Cookie/IndexedDB`；不发起网络请求；无控制台错误/页面异常。

### 6.3 响应式静态要求

- CSS 必须保留/包含 `@media (max-width: 1023px)`、`@media (max-width: 767px)`、`@media (max-width: 420px)`（`g3_material_check` 的 `responsive-a11y-static`）。
- 必须包含 `overflow-wrap:anywhere`、`min-width:0`、`:focus-visible`。
- 必须保留 `@media (prefers-reduced-motion:reduce){ html{scroll-behavior:auto} *{transition:none!important;animation:none!important} }`。
- 320/768/1024/1440：`documentElement.scrollWidth ≤ innerWidth` 且 `body.scrollWidth ≤ innerWidth`；无可见元素右边界超出视口（`.skip` 离屏除外）；缩影内部无横向滚动（每个子块 `scrollWidth ≤ clientWidth`）。

### 6.4 触控目标 ≥40px（D-12，修复 H-04）

- 所有可见交互元素（`a`、`button`、`summary`、`[role="button"]`）在 320/768/1024/1440 的包围盒 **宽 ≥40px 且高 ≥40px**；主/次 CTA 保持 48px（320 46px）。
- 必须修复：
  - `.brand`：`min-height:40px`（建议 44px），`display:inline-flex; align-items:center`；
  - `.top-links a`：`min-height:40px`（建议 44px），`display:inline-flex; align-items:center; padding-inline:4px`（320 仅剩 GitHub 链接，仍需 ≥40×40）；
  - `.links a`（提交材料 4 条）：`min-height:40px; display:inline-flex; align-items:center`（列布局下宽度 100%）；
  - `.foot-links a`（GitHub / 隐私）：`min-height:40px; display:inline-flex; align-items:center; padding-inline:4px`；
  - `.skip` 聚焦时高度 ≥40px。
- 调整后复核 320 首屏预算（header 增高不超过 60px，见 §3.3）；320 导航隐藏规则保持（`.nav-link{display:none}`）。

### 6.5 焦点与键盘

- 所有可聚焦元素 `:focus-visible` 可见：`outline:2px solid`（建议 `#18181B` 或现有 `rgba(24,24,27,.45)`，offset 3px）；不得 `outline:none` 无替代。
- Tab 顺序与视觉顺序一致：跳过链接 → 品牌 → 顶栏导航（320 仅 GitHub）→ 主 CTA → 次 CTA → 正文/提交链接 → 页脚；缩影内 0 个焦点站。
- 首次 Tab 聚焦 `.skip` 时必须出现在视口左上角且可见（当前已符合，保持）。

### 6.6 对比度

- 整页可见文本（含缩影、新增测试计数卡、页脚）在 4 视口全部满足：正常文本 ≥4.5:1，大文本（≥24px 或 ≥18.66px 且 ≥700）≥3:1；自动扫描 0 违规，记录节点数与最低比值。
- 当前基线最低 4.77:1（`2026-12-20` 标签）；新增文案不得降低最低值到 4.5 以下。微型文字（10–11px）使用 `#18181B` / `#3F3F46` / `#5F5F6A` 于白/浅灰底；ok/warn 仅用既有深色 token；不用 `#A1A1AA` 作正文。

### 6.7 动效与 reduced-motion

- 缩影无动画/过渡；页面仅 hover/focus 颜色过渡（≤160ms）。
- `prefers-reduced-motion: reduce` 下：`html` 的 `scroll-behavior:auto`；`.btn`、`.card`、`.run-panel`、`.top-links a`、`.links a` 等 `transition-duration:0s`、`transition-property:none`、`animation-name:none`。

---

## 7. 与工程检查脚本的兼容性（实现前必读）

### 7.1 `scripts/g3_material_check.mjs`（当前 25/25 ok；实现后仍须 25/25）

| 检查 id | 约束 / 实现注意 |
|---|---|
| `doctype-lang-title`、`viewport-meta`、`single-h1`、`lang-and-skip-link` | 保留 `<!DOCTYPE html>`、`lang="zh-CN"`、`<title>` 含 `Study Agent`、viewport、唯一 `<h1>`、`a.skip[href="#main"]`、`id="main"` 与 `id="top"` |
| `csp-strong` | CSP 9 条规则齐全，无 `unsafe-eval`/`*`（见 §6.1） |
| `no-script-image-video-external-resources` | 无 script/img/picture/iframe/object/embed/video/audio/source、无外链样式、无 `data:image/`、无 `url(`、无 `@import`、无 `d:/`、无 `file://`、无内联 `on*=`；缩影纯 HTML/CSS；现有品牌 SVG 不受该检查禁止 |
| `links-and-paths-consistent` | `href` 只允许：已存在锚点 `#id`、`/study-agent.html`、`/cloud`、`/harness`、4 个允许的 GitHub URL；`<link>` 仅 `data:,`；无重复 `id` |
| `required-ctas-present` | 页面存在 `href="/study-agent.html"`、`href="/cloud"`、GitHub 仓库；主 CTA 改为 `/study-agent.html` 后仍满足 |
| `only-allowed-external-urls` | HTML 中所有 `https?://...` 必须在 4 个允许 URL 内；**不要新增任何带 scheme 的来源链接** |
| `nav-and-sections` | 保留 `id="highlights" / "real-data" / "boundary" / "privacy" / "submission"` |
| `no-old-product-name` | 页面文本不得出现旧产品名（`研枢` / 非「核对证据」语境的 `对证`） |
| `no-exaggeration-or-unverified-claims` | **纯子串匹配、无否定豁免**：禁用 `首创/第一/唯一/世界顶尖/顶尖/全面领先/领先/保证/包过/查重/100%/全自动/万能/完美/绝对/最强/极致/颠覆/革命性/秒懂/秒通/一键生成/任意问题都能跑/通用准确率/准确率提升/效率提升/无障碍合规/全部通过/已通过 G1/G1 已签核/G1 已通过/通过 L3/通过 L4/L3 已做/L4 已做/已通过用户测试`；新文案（含缩影）不得包含这些子串，哪怕是否定句（如不要写「第一步」「唯一」） |
| `placeholders-only-owner-video-session` | `TODO/TBD/FIXME/lorem ipsum/{{...}}/待补充/待补/待定/占位/placeholder/xxx` 只允许出现在同时含「待负责人」且含「视频」或「Session ID」的行；缩影用「静态示意」，不得写「占位」 |
| `no-secrets-or-private-materials` | 无密钥/手机号/Session 标记/`no_trace_` |
| `raw-data-facts-present` | 保留 `<p class="raw-facts">` 与 11 个 token（见 §4.3）；追加测试计数不破坏 |
| `required-copy-and-boundaries` | 逐字保留清单：`Study Agent · 科研协作 Harness`、`可核验、可复算、人工拍板的科研协作工作台`、`打开离线演示（无需联网/Key）`、`打开云端增强（真实检索+模型建议）`、`证据门控`、`审稿对抗 + 人工闸门`、`离线可复现 + 云端增强双轨`、`真实运行与实测数据（2026-12-20）`、`DeepSeek deepseek-flash`、`6 张证据卡`、`13,055ms`、`1,486 + 1,497 tokens`、`47,344 字符`、`47,105 字符`、`320 首动作 1,170px`、`1024 两栏 + 决定整行`、`边界与验证分级`、`L0–L2`、`未做 L3/L4`、`1 位用户自由反馈`、`0/0`、`G1 Gate 未签核`、`结构化 5 秒 / 60 秒 / T0–T1`、`隐私与数据去向`、`不写入公开仓库`、`模型 Key 仅保存在服务端`、`HttpOnly Cookie`、`sa_anon`、`不会写入公开仓库`、`模型建议，非证据`、`人工覆盖，不算系统通过`、`3 分钟演示视频（占位：待负责人录制/上传）`、`GitHub`、`视频与提交材料`、`L3 独立实现重跑`、`L4 外部专家复核` |
| `hero-spec-copy-verbatim` | 眉标、H1、副标、双 CTA 标签、首屏小字整句必须逐字存在（见 §4.1） |
| `three-highlights` | `证据门控` / `审稿对抗 + 人工闸门` / `离线可复现 + 云端增强双轨` + `引用必须命中真实检索到的证据卡` + `blocker 未处理不得定稿` + `离线单文件 955,162 B` |
| `boundaries-and-validation` | `未做 L3/L4`、`G1 Gate 未签核`、`0/0`、`1 位用户自由反馈`、`L0–L2：确定性校验 + 同环境回放（已做）` |
| `qa-acceptance-source-consistent` / `qa-t28-responsive-source-consistent` / `page-cites-sources` | 页面保留 `docs/qa/cloud-p1-acceptance.md`、`docs/qa/t28-highlights.md`、`1,170px`、`229.56`；不改这两份 QA 源记录 |
| `release-fingerprints-unchanged-and-in-page` | 脚本里 `EXPECTED.offline` 实际校验的是 **legacy** `release/study-agent.html`（699,675 / `39c4d3fc…13ba`），`EXPECTED.cloud` 校验云端（336,655 / `27361e6d…6a9f`）；页面必须保留这两个短哈希与千分位字节串；Harness 955,162 / `928ad4eb…c105e` 虽未被该脚本单独校验，但按任务要求必须保留在构建体积卡 |
| `responsive-a11y-static` | 三个断点媒体查询 + `overflow-wrap:anywhere` + `min-width:0` + `focus-visible` |
| `no-d-screenshot-paths` | 页面无 `d:/`、`file://`、`screenshots-local` |

### 7.2 `tests/redteam/t30a-materials.mjs`（当前 20/21，P2 已知；实现后须 openP0/P1=0）

| 检查 id | 约束 / 实现注意 |
|---|---|
| `site-no-external-resources` | 无外链 script/link/img/iframe/audio/video/source、无 `url(http`、无 `@import http`、无 preconnect/dns-prefetch/preload/modulepreload 外链 |
| `site-csp-strong` | 同 §6.1 |
| `site-static-tags` | img/script/iframe/audio/video/source/object/embed 均为 0；`<link>` 仅 `rel="icon" href="data:,"` |
| `site-link-count-zero`（**P2**） | `<link>` 总数当前为 1（data: favicon）；保持现状即仍为已知 P2，非阻断；不得新增 `<link>` |
| `site-http-urls-allowed` | `http(s)` URL 仅 GitHub 仓库/文档与 `study.47.114.38.125.sslip.io`；按更严格的 `g3` 口径，页面不新增任何 scheme URL |
| `materials-links-paths` | 页面存在 `href="/study-agent.html"`、`href="/cloud"`、GitHub；不得用 `/study-agent-cloud.html` 或 `release/study-agent.html` 作 href；不得出现非本仓库 GitHub 地址 |
| `materials-no-secrets`、`materials-no-old-name`、`materials-no-exaggeration`、`materials-no-concrete-session-id`、`materials-no-d-drive-asset`、`placeholders-owner-video-session-only` | 页面文本/结构合规；注意 `materials-no-exaggeration` 含否定语境豁免，但 `g3` 无豁免，按 `g3` 更严口径执行 |
| `materials-metrics-consistency`、`metrics-47105-47344-labels` | 保持 canonical 数字与标注：6 张证据卡（`5 张证据卡` 仅允许离线/内置/演示语境）、suggestedClaims=6、reviewNotes=6、unknown=0、rejected=0、3 条 blocker、13,055ms、1,486/1,497 tokens、47,344 字符（LLM）与 47,105 字符（无 LLM 真实检索）分别标注；`([\d,]+)\s*B` 仅允许既有白名单字节数（955,162 / 336,655 / 699,675 等） |
| `release-canonical` | legacy 699,675 / `39c4d3fc…13ba` 与云端 336,655 / `27361e6d…6a9f` 逐字节不变；T-94 不改 release |
| `links-public`（**实现时必须同步**） | 脚本 `CANON.urls.root` 固定 `expectBytes: 35925`、`expectSha: 423ef8a2…9617`。**`site/index.html` 一改，此值必漂移**：实现 PR 必须同步更新 `tests/redteam/t30a-materials.mjs` 的 `CANON.urls.root`（以及 `docs/qa/g3-landing-deploy.md` 记录的落地页指纹），否则 `links-public` P1 失败；按团队规范先改测试/记录再合并 |

### 7.3 其他受影响的固定指纹/检查（实现 PR 必读）

- `tests/redteam/t90-crosslink.mjs:625`：`static-site-unchanged`（P1）断言 `site/index.html` 为 35,925 B / `423ef8a2…9617`；实现 T-94 后必须同步更新该断言（或按新基线重签），否则 `t90-crosslink` 会报 P1 失败。
- `tests/redteam/t89-baseline-audit.mjs:183`：历史基线快照（harness 816,295 / cloud 226,246 / site 35,924）已与当前 main 不一致，属历史审计记录；T-94 不改它，但不要把它当作当前指纹来源。
- `tests/redteam/t30b-site-chrome.mjs`：检查 320/768/1440 无溢出、img/script/iframe=0、`a[href="/study-agent.html"]` 与 `a[href="/cloud"]` 可见、GitHub 链接、0 外部请求/0 错误、CSP；T-94 实现后应仍 2/2。
- `scripts/cloud_ui_smoke.mjs` 的 `offline-link-exact-file` 断言 `/study-agent.html` 返回 699,675 B legacy 文件（该脚本用本地 server 读 `release/study-agent.html`）；T-94 不改 release，保持 101/101。
- `docs/qa/g3-landing-deploy.md` 记录落地页/离线/云端指纹；实现合并后由工程/团队助理追加新指纹记录（只追加，不改历史段）。

### 7.4 若必须改动既有必需文案（不推荐）

- 默认方案：**不改** `g3_material_check` 已断言的逐字文案（包括标题日期 `2026-12-20`、首屏小字整句、`打开离线演示（无需联网/Key）`），只在旁边追加 2026-12-21 更新说明与新卡片。
- 若确需改（例如标题日期改为 2026-12-21），必须：先写失败测试/更新 `scripts/g3_material_check.mjs` 与 `tests/redteam/t30a-materials.mjs` 的对应 token → 经团队助理 + 红队确认 → 再改 `site/index.html`，同一 PR 内完成；不得只改页面导致检查红。

---

## 8. 验收判据（AC；实现后逐条执行，本任务均未运行）

### A. 首屏产品缩影

- **AC-01** 页面存在 `aside.microcosm`（`aria-labelledby` 指向可见标题），内部 `a/button/tabindex/svg/img/iframe/canvas/video/audio/source/object/embed/picture` 均为 0；无 `url(`、`@import`、`data:image/`、内联 `on*=`；缩影为纯 HTML/CSS。
- **AC-02** 缩影含且仅含 6 个 Agent：`协调编排 Conductor`、`证据侦察 Scout`、`研究设计 Methodologist`、`数据分析 Analyst`、`证据链草稿 Synthesizer`、`审稿 Reviewer`（含 mono 编/侦/设/析/稿/审），顺序一致。
- **AC-03** 缩影含 7 阶段：`FRAME 界定问题` → `SCOUT 证据侦察` → `DESIGN 研究设计` → `ANALYZE 数据分析` → `DRAFT 证据链草稿` → `REVIEW 审稿` → `FINALIZE 定稿与导出`，并在 REVIEW 与 FINALIZE 之间含 `HUMAN_GATE 人工闸门` 标记。
- **AC-04** 缩影闸门三栏 DOM 顺序为 claim → review → decision，逐字含 `01 / CLAIM` `主张与证据` `引用必须命中证据卡`、`02 / REVIEW` `Reviewer 审稿发现` `3 条阻断 · 待人工决定`、`03 / DECISION` `你的决定` `接受修改 / 手动改写 / 写理由覆盖` `人工覆盖，不算系统通过`；768/1024/1440 计算样式为三栏并排（`grid-template-columns` 3 项），320 三栏或三行堆叠但三栏均可见、无横向滚动。
- **AC-05** 缩影工作台含 `产物` `证据与主张` `审稿闸门` `运行轨迹` 4 页签文案；含 `证据卡 6 张 · OpenAlex / Crossref`、`模型建议，非证据`、`research-dossier.md`、`run-bundle.json`、`trace.jsonl`、`回放一致 · hash 校验`。
- **AC-06** 缩影内可见 `可核验`、`可复算`、`人工拍板` 三个标注；页面可见副标含 `可核验、可复算、人工拍板`；无「3 秒测试已通过」等未做测试的宣称。
- **AC-07** 首屏预算（CDP 实测）：1440 缩影 `bottom ≤ 900` 且高 ≤ 640；1024 `bottom ≤ 768` 且高 ≤ 540；768 `bottom ≤ 1024` 且高 ≤ 500；320 `bottom ≤ 640` 且高 ≤ 255，且 H1/副标/双 CTA/缩影四部分全部完整可见；320 fine 可在折线下但须存在于页面。
- **AC-08** 缩影可见 `静态示意 · 非本次运行状态`；无伪造 DOI/作者/论文/用户/准确率/百分比/排名/Session；无交互元素；无动画（`animation-name:none`、`transition-duration:0s`）。
- **AC-09** 缩影所有关键文案为真实 DOM 文本（非 `content`/背景图）；`aria-hidden` 仅用于装饰点/线；整块未被 `aria-hidden` 或 `role="img"` 隐藏。
- **AC-10** 缩影字号：关键标注 ≥11px/600，其余文字 ≥10px；行高 ≥1.35；不使用 `#A1A1AA` 等浅灰作正文；无新增 token 色值。
- **AC-11** 缩影内部无裁切/重叠/省略号：每个子块 `scrollWidth ≤ clientWidth + 1`；关键标签无 `text-overflow:ellipsis`。
- **AC-12** 320 紧凑布局：6 Agent 与 7 阶段均完整显示（阶段允许 4+3 两行），不得隐藏任何 Agent 名称、阶段名称或三栏标题。

### B. Hero 文案与双 CTA

- **AC-13** 唯一 `<h1>` 文本为 `Study Agent · 科研协作 Harness`；副标为 `可核验、可复算、人工拍板的科研协作工作台`；眉标为 `科研协作 Harness · 离线 + 云端双轨`。
- **AC-14** 首屏双 CTA：主 CTA `<a href="/study-agent.html">` 文案 `打开离线演示（无需联网/Key）`；次 CTA `<a href="/cloud">` 文案 `打开云端增强（真实检索+模型建议）`；DOM 顺序主在前；4 视口首屏可见；高度 ≥44px（目标 48px，320 46px）；首屏不再使用 `/harness` 作主 CTA。
- **AC-15** 首屏小字逐字包含：`离线版 955,162 B · 0 外部请求；云端真实检索与 DeepSeek 实测见下方「真实数据」（2026-12-20）。G1 Gate 未签核，非真人测试。`；可追加 2026-12-21 更新行。
- **AC-16** GitHub 仓库链接为 `https://github.com/TianWenzzzh/research-harness`，`target="_blank"`、`rel` 含 `noopener` 与 `noreferrer`、`aria-label` 含「外部链接」；页面 `http(s)` URL 仅允许的 4 个。
- **AC-17** 锚点 `main/top/highlights/real-data/boundary/privacy/submission` 全部存在且无重复 id；跳转链接 `#main` 可用；页内导航 4 项指向对应 id。
- **AC-18** 320 顶栏高度 ≤60px；品牌与 GitHub 链接高度 ≥40px；导航隐藏规则保持；无溢出。

### C. 真实数据与文案

- **AC-19** 构建体积卡可见：`955,162` 与 `928ad4eb…c105e`（Harness）、`336,655` 与 `27361e6d…6a9f`（云端）、`699,675` 与 `39c4d3fc…13ba`（legacy）；来源含 `docs/qa/g3-landing-deploy.md` 与 2026-12-21；全页不出现错误短哈希（`27361` + `1d6d`）。
- **AC-20** 新增测试计数卡可见：`harness-ui-selftest` 178/178、`cloud_ui_smoke` 101/101、`Node` 300/300；含来源 `docs/qa/g3-landing-deploy.md` §18 与日期 2026-12-21；含「内部自动化；非真人测试、非读屏器人工走查、非合规认证」边界。
- **AC-21** `<p class="raw-facts">` 存在且含 11 个 token（`6 证据卡`、`6+6 建议/备注`、`0 unknown`、`3 blocker`、`13,055ms`、`1,486+1,497 tokens`、`47,344 字符导出`、`320 1,170px`、`1024 两栏`、`离线 955,162 B`、`云端 336,655 B`）；可追加 legacy 与测试计数。
- **AC-22** 标题逐字 `真实运行与实测数据（2026-12-20）`；页面含 `docs/qa/cloud-p1-acceptance.md`、`docs/qa/t28-highlights.md`、`1,170px`、`229.56`；47,105 与 47,344 分别标注不混用。
- **AC-23** 三亮点标题/正文/meta 保持；构建数字与真实数据区一致（955,162 / 336,655 / 47,344）。
- **AC-24** 页面无新增准确率、用户数、排名、百分比类宣传数字；仅保留既有「真实反馈 1 位（自由反馈，非结构化）」与「结构化 0/0」。
- **AC-25** 任务禁用词（`通用准确率`、`已通过 L3-L4`、`无障碍合规`、`读屏器验收`、`首创`、`世界顶尖`、`100%`）与 `g3_material_check` 全部夸大词在页面可见文本中 0 命中（含否定语境也不出现）。
- **AC-26** 页面不含旧产品名、密钥/手机号/Session 标记/`no_trace_`、`d:/`、`file://`；占位符仅允许「待负责人」+「视频」或「Session ID」行。
- **AC-27** 边界/隐私/提交/页脚必需文案与 `g3_material_check` 的 `required-copy-and-boundaries` 全部一致；`G1 Gate 未签核`、`0/0`、`L0–L2`、`未做 L3/L4`、`L3 独立实现重跑`、`L4 外部专家复核`、`sa_anon`、`HttpOnly Cookie`、`不会写入公开仓库`、`模型 Key 仅保存在服务端` 均在。

### D. 静态、响应式与可访问性

- **AC-28** CSP 逐字满足 §6.1；`<link>` 仅 `data:,` favicon；script/img/iframe/canvas/video/audio/source/object/embed/picture 计数为 0（svg=1 仅品牌）；CSS `url(`、`@import`、`data:image/`、内联 `on*=` 均为 0。
- **AC-29** 4 视口（1440/1024/768/320）真实 Chrome：`overflowDoc ≤ 0`、`overflowBody ≤ 0`、无可见元素越界（`.skip` 除外）；缩影内部无横向滚动。
- **AC-30** 4 视口所有可见 `a/button/summary/[role=button]` 宽高均 ≥40px（CTA 目标 48/46）；`.skip` 聚焦时 ≥40px。
- **AC-31** 4 视口整页对比度扫描：正常文本 0 违规、最低 ≥4.5:1（记录节点数与最低值）；大文本 ≥3:1；缩影文本纳入扫描。
- **AC-32** 键盘走查：首次 Tab 聚焦 `.skip` 且可见；连续 Tab 顺序为 skip → brand → 顶栏链接 → 主 CTA → 次 CTA → 提交链接 → 页脚；每个焦点站 `outline-style:solid` 且 `outline-width ≥2px`；缩影内 0 焦点站。
- **AC-33** `prefers-reduced-motion: reduce`：`html` `scroll-behavior:auto`；`.btn/.card/.run-panel/.top-links a/.links a` 等 `transition-duration:0s`、`transition-property:none`、`animation-name:none`。
- **AC-34** CSS 含 `@media (max-width: 1023px)`、`(max-width: 767px)`、`(max-width: 420px)`、`overflow-wrap:anywhere`、`min-width:0`、`focus-visible`、reduced-motion 规则。
- **AC-35** 4 视口 0 控制台错误、0 页面异常、0 页面外部请求（仅文档请求；`chrome://` 浏览器内部资源不计）；无脚本执行。

### E. 脚本兼容与回归

- **AC-36** `node scripts/g3_material_check.mjs` → `ok: true`，`passed: 25`、`total: 25`、`failed: 0`（若改必需文案，则同步更新脚本与失败测试后仍全过）。
- **AC-37** `node tests/redteam/t30a-materials.mjs --no-network --strict` → `ok: true`、`openP0: 0`、`openP1: 0`、`openP2 ≤ 1`（`site-link-count-zero` 已知）；`CANON.urls.root` 已同步新落地页字节/哈希；`release-canonical` 仍过。
- **AC-38** `node tests/redteam/t30b-site-chrome.mjs` → `ok: true`，2/2；`tests/redteam/t90-crosslink.mjs` 的 `static-site-unchanged` 已同步新落地页指纹（或按新基线重签）后无 P1 失败。
- **AC-39** `npm test` 仍 **300/300**；`node tests/redteam/harness-ui-selftest.mjs` 仍 **178/178**；`node scripts/cloud_ui_smoke.mjs` 仍 **101/101**；`node scripts/check.mjs` ok（privacyFindings 0）；`node scripts/privacy_scan.mjs` 0 命中。
- **AC-40** 三个 release 指纹逐字节不变：Harness 955,162 / `928ad4eb…c105e`、云端 336,655 / `27361e6d…6a9f`、legacy 699,675 / `39c4d3fc…13ba`；`site/index.html` 新指纹记录到 `docs/qa/g3-landing-deploy.md`（只追加）。
- **AC-41** 新页面首屏 1440/1024/768/320 截图各 1 张首屏 + 1 张整页，真实 PNG，记录路径与 sha256；人工视觉复核无重叠/裁切；部署前 curl 复核 `/`、`/study-agent.html`（= Harness 955,162 B）、`/cloud`（= 336,655 B）。
- **AC-42** 口径：G1 Gate 未签核；结构化 0/0；真实反馈 1 位（自由反馈）；非真人测试；未做读屏器人工走查；不宣称 L3/L4、无障碍合规或读屏器验收通过；不把测试全绿写成用户可用。

---

## 9. 截图记录（当前页面基线，8 张真实 PNG）

> 目录：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-94/shots/`（共享目录；未入仓库，`private/` 等价的本地证据）。  
> 说明：以下为 **T-94 走查时的当前 `site/index.html`**（未含 T-94 实现），仅记录现状与问题；实现后须按 AC-41 重新截图。

| 文件 | 视口 / 类型 | 字节 | sha256 |
|---|---|---|---|
| `landing-1440x900-first.png` | 1440×900 首屏 | 121,542 | `82ad2d938096f75aaed2dca245951047e031e8413975a0fe8271eaddbba1f424` |
| `landing-1440x900-full.png` | 1440×900 整页 | 729,207 | `e825ccecbdfc3f738a90c03339caacfe62158b50ae10bf2d85e78f93180860e1` |
| `landing-1024x768-first.png` | 1024×768 首屏 | 102,962 | `2498beaf93231f94c7c38b63ca58fed6081ef76678e9e66b0af371ee0ee2f5f6` |
| `landing-1024x768-full.png` | 1024×768 整页 | 704,454 | `735bb282931ea62674650028b98435e88d607051403515f521c4994df70e4a3d` |
| `landing-768x1024-first.png` | 768×1024 首屏 | 97,766 | `b4ec5e81de081d344ad21e15ba745fe318f7b38c96a7426e1507d489f19d6268` |
| `landing-768x1024-full.png` | 768×1024 整页 | 686,565 | `424387b0e25aa5fa8a796bf0f76c341dc5dedaf97c43505fdddf10413a2f875a` |
| `landing-320x640-first.png` | 320×640 首屏 | 49,014 | `e471822642727d0469edb23a2cd4be794116693a1e16a8901e847723816b5b8f` |
| `landing-320x640-full.png` | 320×640 整页 | 659,720 | `269499a13f3349b3ebe006dc66715ce2a4ad2408f55f04ecf55dd96e524883c3` |

- 探针数据：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-94/manifest.json`（67,859 B）。
- 走查脚本：`/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-94/capture.mjs`（19,489 B）。

---

## 10. 测试计数与验证（本任务只读设计；2026-12-21 本机实际执行）

| 命令 | 结果 | 输出文件（共享目录 `t-94/`） |
|---|---|---|
| `npm test` | **300 / 300 pass，0 fail**（42.2s） | `npm-test.out`（84,874 B） |
| `node tests/redteam/harness-ui-selftest.mjs --report /tmp/t94-harness-ui.json` | **178 / 178 pass，0 fail** | `harness-ui-selftest.out`（94 B） |
| `node scripts/cloud_ui_smoke.mjs` | **101 / 101 pass，0 fail**（Chrome fixture 模式；未访问真实外网/模型） | `cloud_ui_smoke.out`（87,511 B） |
| `node scripts/g3_material_check.mjs` | **ok: true，25 / 25** | `/tmp/t94-g3check.json` |
| `node tests/redteam/t30a-materials.mjs --no-network --report /tmp/t94-t30a.json` | **ok: true，20 / 21**；failed：`site-link-count-zero`（P2）；openP0=0、openP1=0、openP2=1；`links` 未跑（`--no-network`） | `/tmp/t94-t30a.json` |
| `node tests/redteam/t30b-site-chrome.mjs --report /tmp/t94-t30b.json` | **ok: true，2 / 2**；320/768/1440 均 0 溢出、0 外链请求、0 错误 | `t30b.out`（6,403 B） |
| `node scripts/check.mjs` | **ok: true**；filesScanned 295，privacyFindings 0，dataSource ok，problems `[]` | `check.out`（234 B） |
| `node scripts/privacy_scan.mjs` | **ok: true**；filesScanned 295，findings `[]` | `privacy.out`（58 B） |
| `node capture.mjs`（走查） | **8 张 PNG**；4 视口 `consoleErrors=0`；页面外部请求 0 | `capture.out`（2,650 B）、`manifest.json` |

- 指纹核对（`wc -c` + `sha256sum`）：`site/index.html` 35,925 B / `423ef8a2…9617`；Harness 955,162 B / `928ad4eb…c105e`；云端 336,655 B / `27361e6d…6a9f`；legacy 699,675 B / `39c4d3fc…13ba`（走查前后未变）。
- **未跑 / 未验证（如实注明）**：
  - T-94 实现后的 AC-01～AC-42（本任务只写设计规格，未改 `site/`，未写实现代码）；
  - `t30a` 的 `links-public` 公网链接实测（`--no-network`，且实现后需先更新 `CANON.urls.root`）；
  - `cloud_ui_smoke` 真实外网/模型路径（本次为 fixture 模式；真实云端实测记录仍以 `docs/qa/cloud-p1-acceptance.md` §9 为准）；
  - 真人 5 秒 / 60 秒 / T0–T1 测试（**0/0**）；真实用户 3 秒测试（未做）；
  - 读屏器人工走查、真实手机/触屏/跨浏览器/缩放测试（未做）；
  - 线上部署与 curl 复核（T-93 待部署；无 SSH 凭据）。

---

## 11. 禁止项（本任务与后续实现均适用）

1. **范围**：本任务只写 `design/t-94-landing-page.md`；不得改 `site/`、`src/`、`web/`、`tests/`、`release/`、`scripts/`、`server/`、历史设计文档或 `docs/qa/`。
2. **缩影写法**：不得用图片、外链字体、脚本、iframe、canvas、video/audio、`url()`、`@import`、`data:image/`、内联 SVG（缩影内）；不得做假按钮/可聚焦元素/自动轮播/动画/数字滚动；不得把静态示意伪装成真实运行截图或真实数据面板。
3. **数据诚实**：不得编造用户、原话、测试数据、准确率、效率提升、Session、截图、DOI、作者、论文标题、排名或百分比；不得把自动化测试通过写成用户可用/合规认证/读屏器验收通过；不得写「3 秒测试已通过」（未做）。
4. **禁用词**（页面可见文本，含否定语境也不出现，按 `g3_material_check` 严格口径）：`通用准确率`、`已通过 L3-L4`、`L3-L4`、`无障碍合规`、`读屏器验收`、`首创`、`世界顶尖`、`100%`，以及 `第一`、`唯一`、`领先`、`保证`、`全自动`、`完美`、`绝对`、`最强`、`极致`、`颠覆`、`革命性`、`秒懂`、`秒通`、`一键生成`、`任意问题都能跑`、`准确率提升`、`效率提升`、`全部通过`、`已通过 G1`、`G1 已签核`、`G1 已通过`、`通过 L3`、`通过 L4`、`L3 已做`、`L4 已做`、`已通过用户测试` 等。
5. **边界与口径**：不得删除或弱化 `G1 Gate 未签核`、结构化 `0/0`、`未做 L3/L4`、`未做真人测试`、`真实反馈 1 位（自由反馈）`、`非真人测试`、隐私 6 条与数据来源/日期；不得把云端短哈希 `27361e6d…6a9f` 的中段写错（正确为 `1e6d`）。
6. **资源与链接**：不得新增任何 `<link>`（favicon 仅 `data:,`）、任何外链资源或任何新增 `http(s)` URL；不得把 `/study-agent.html` 改回 `/harness` 作首屏主 CTA；不得使用 `d:/`、`file://`、`screenshots-local`、密钥、手机号、Session ID。
7. **占位符**：页面除「待负责人」的视频与 Session ID 行外，不得出现 `TODO/TBD/占位/placeholder/待补充/待定/xxx`；缩影用「静态示意」。
8. **流程**：不直接 push main；改动走分支 + PR + CI `check`；规则/契约/统计改动先写失败测试；不跳过红队与人工 Gate；无凭据时导出 patch/bundle 到共享目录并给出路径与 sha256，由有凭据一侧应用并开 PR。

---

## 12. 遗留风险与边界

1. **规格未实现**：当前 `site/index.html` 仍缺首屏产品缩影（H-01）、首屏主 CTA 仍为 `/harness`（H-02）、缺测试计数（H-03）、非主按钮触控目标 <40px（H-04）、320 首屏无缩影（H-05）；本任务不修改页面，待工程按本规格实现并补失败测试。
2. **固定指纹会随实现漂移**：改 `site/index.html` 后，`tests/redteam/t30a-materials.mjs` 的 `CANON.urls.root`（35,925 / `423ef8a2…9617`）与 `tests/redteam/t90-crosslink.mjs:625` 的 `static-site-unchanged` 断言会失败；必须在实现 PR 同步更新（先改测试/记录，再改页面），并追加 `docs/qa/g3-landing-deploy.md` 新指纹。`scripts/g3_material_check.mjs` 不锁站点字节，但锁大量逐字文案与 legacy/cloud 指纹，不要误改。
3. **线上部署滞后与 `/study-agent.html` 路由**：`docs/qa/g3-landing-deploy.md` §18 记录线上最近成功部署为 T-88，T-93 待部署；仓库内 `deploy/nginx/study-agent-cloud.conf` 与 `server/app.js` 示例仍指向 legacy `release/study-agent.html`（699,675 B），而 T-36/T-51 记录线上 Caddy 已将 `/study-agent.html` 指向 Harness 同文件。实现后部署前必须由负责人/授权环境 curl 复核：`/` = 新落地页、`/study-agent.html` = Harness 955,162 B / `928ad4eb…c105e`、`/cloud` = 336,655 B / `27361e6d…6a9f`；若 `/study-agent.html` 仍是 legacy，首屏离线 CTA 会把用户带到旧界面（与 T-36 修复目标冲突）。
4. **逐字文案耦合**：`g3_material_check` 断言标题日期 `2026-12-20`、首屏小字整句、`打开离线演示（无需联网/Key）` 等；本规格选择「保留原句 + 追加 2026-12-21 更新行」以免破坏检查；若后续要改日期/文案，必须脚本、红队测试、页面同一 PR 更新（先失败测试）。
5. **320 缩影密度**：320×640 下四部分（6 Agent / 7 阶段 / 闸门三栏 / 工作台）需压在 ≤255px 高，字号 10–11px 偏小；本规格仅以 Linux Chrome 157 自动测量与截图判断，未在真实手机/不同字体回退环境人工复核，可能需微调文案换行或间距（不得删减四部分与关键标注）。
6. **3 秒说服力未做人测**：结构化 5 秒 / 60 秒 / T0–T1 仍为 0/0，真实反馈仅 1 位自由反馈（非结构化）；「3 秒内说清」是设计目标与结构断言，不是已验证结论；实现后建议由产品/负责人安排真实用户计时测试并如实记录（0 就写 0）。
7. **自动化通过 ≠ 可用/合规**：对比度、焦点、reduced-motion 均为 Linux Chrome headless 自动测量；未做读屏器人工走查、触屏真机、跨浏览器、缩放/高对比模式测试；不得据此宣称无障碍合规或读屏器验收通过。
8. **测试计数会随 main 变化**：178 / 101 / 300 是 2026-12-21 main `7a6f80c` 的实测计数（T-94 本机复跑一致）；后续合并会改变计数，页面数字需随 `docs/qa/g3-landing-deploy.md` 更新并保留来源/日期，否则会变成过期数字。
9. **无 GitHub 凭据**：设计侧 `gh auth status` 未登录、无 `GH_TOKEN`/SSH 凭据；未 push、未建 PR、未跑 CI。分支与提交仅在本地，patch/bundle 已导出到共享目录（路径与 sha256 见 `.../t-94/HANDOFF.md`），需有凭据一侧应用并开 PR（任务号 T-94）。
10. **截图证据边界**：8 张 PNG 记录的是当前基线页面，不是 T-94 实现后的效果；存于共享目录（未入仓库），实现后须按 AC-41 重拍并记录路径/sha256。
