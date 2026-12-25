# G3 落地页部署与验收说明（T-30B）

> 状态：G3 落地页静态实现与部署说明；**本任务不执行任何服务器部署、不改 Caddy 配置、不写密钥、不发帖**。以下命令由负责人在其云主机上按需执行；当前页面是**无图片、无外链资源**版本，演示视频与公开 Session ID 明确标注「待负责人」。
> 口径：G1 Gate 未签核；1 位用户自由反馈（非结构化、未计时）；结构化 5 秒 / 60 秒 / T0–T1 = 0/0；验证级别 L0–L2（同环境回放），未做 L3/L4；真实三问端到端、2C4G 并发/性能压测未跑，不写成通过。

## 1. 部署包文件清单

| 路径 | 作用 | 部署要求 |
|---|---|---|
| `site/index.html` | G3 落地页（纯 HTML/CSS，零脚本、零外链字体/图片/统计、CSP 禁连接；首屏 `/study-agent.html`、`/cloud`、GitHub；3 亮点、真实数据、边界/验证、隐私、视频/材料、页脚） | 部署到服务器 `/config/study-agent/index.html`，只读静态文件，权限 `644` |
| `scripts/g3_material_check.mjs` | 静态材料校验：链接/路径、无外链资源、无密钥、无旧名、无夸大词、占位符限制、真实数据与 QA 记录/ release 指纹一致 | 在仓库目录执行：`node scripts/g3_material_check.mjs`；失败退出 1 |
| `docs/qa/g3-landing-deploy.md` | 本部署/验收/备份/回滚说明 | 仅文档，不参与静态站点路由 |
| `release/study-agent.html`（只读） | `/study-agent.html` 目标；699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` | **不得被本任务改写**；部署验收时核对字节与 SHA-256 不变 |
| `release/study-agent-cloud.html`（只读） | `/cloud` 目标；152,313 B / `df90a3efbc3a350ed7295c3cc017de1c9b20dc4a1ed8435e930caa12db8706e9` | **不得被本任务改写**；由现有云端服务/Caddy 路由提供，不在本任务改 |
| `docs/qa/cloud-p1-acceptance.md`、`docs/qa/t28-highlights.md`（只读） | 真实数据来源：真实单问云端记录与环境指标、离线响应式实测 | 仅作为页面数字口径依据；页面已写明来源路径 |

不包含、也不应随本页部署：`server/`、`design/`、云端/离线构建源码、任何 Key、`/etc/study-agent/cloud.env`、Caddy 配置、截图或视频文件。
页面明确不使用 `d:/` 截图路径、不嵌入 `<img>`/`<video>`/`<iframe>` 或 CSS `url()`/`@import`；视频区域为文字占位并标注「待负责人」。

## 2. 目标路径与 Caddy 路由建议（由负责人执行）

目标文件：`/config/study-agent/index.html`。按 `design/g3-landing-spec.md` §8/§9，落地页部署在 `/`；既有 `/study-agent.html`（离线单文件）、`/cloud`（云端前端）、`/api/*`（API/SSE）保持原行为。负责人需先备份现网 Caddyfile，确认 `/` 从离线主站切换为 G3 落地页后 `/study-agent.html` 仍可直达离线单文件：

```caddyfile
# 示例片段：domain / TLS / header 沿用现有站点；按 T-30A 规格把 / 指向 G3 落地页
example.invalid {
    # 1) G3 落地页：/ → /config/study-agent/index.html
    handle / {
        root * /config/study-agent
        rewrite * /index.html
        file_server
    }

    # 2) 既有路由保持：
    #    /study-agent.html → 离线单文件（release/study-agent.html，699,675 B）
    #    /cloud            → 云端前端（release/study-agent-cloud.html，152,313 B）
    #    /api/*            → 云端 API/SSE；未知路径仍 404
    #    不要在本任务中改写这些既有 handle。

    header {
        X-Content-Type-Options nosniff
        Referrer-Policy no-referrer
        X-Frame-Options DENY
        -Server
    }

    # 其余既有 handle 块保持
}
```

说明：

- 规格取舍：T-30A 规格把落地页定在 `/`，因此部署后 `/` 由离线主站切换为 G3 落地页，离线工作台入口改为 `/study-agent.html`（与落地页主 CTA 一致）。上线前必须确认 `/study-agent.html` 仍返回原离线单文件且指纹不变。
- 若负责人希望零改动现有 `/` 离线主站，可临时改用 `/g3/` 独立入口（`handle /g3/ { root * /config/study-agent; rewrite * /index.html; file_server }`）；这会偏离设计规格的根路径约定，需在发布记录中注明并由负责人确认。
- 页面内的 `/study-agent.html`、`/cloud` 是绝对同源路径，放在 `/` 或 `/g3/` 下均指向同源入口；页面顶部/页脚锚点仅页内 `#id`（`#top`/`#highlights`/`#real-data`/`#boundary`/`#privacy`/`#submission`）。
- 页面 CSP 已写在 `<meta http-equiv="Content-Security-Policy">`：`default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src data:; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`。如 Caddy 额外加 CSP header，需保持同等或更严格，不能放宽 `connect-src` / `script-src`。
- 本任务不修改 Caddy 配置、不执行 reload；任何路由切换由负责人执行并留档。
- 若后续加入真实视频/截图，必须来自真实运行、完成脱敏并由负责人确认公开范围；不得用示意图/合成图冒充产品画面。

## 3. 部署步骤（负责人执行；本任务未执行）

前置：确认当前分支已合并并经红队材料检查；在仓库根执行 `node scripts/g3_material_check.mjs` 通过；确认服务器 `/config/study-agent/` 存在且可写。

```bash
# 1) 本地/仓库校验（在部署主机仓库目录）
node scripts/g3_material_check.mjs
sha256sum site/index.html \
  release/study-agent.html release/study-agent-cloud.html
# 期望离线 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba
# 期望云端 152,313 B / df90a3efbc3a350ed7295c3cc017de1c9b20dc4a1ed8435e930caa12db8706e9

# 2) 备份现有目标（若已存在）
sudo mkdir -p /config/study-agent /config/study-agent/.backup
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
if [ -f /config/study-agent/index.html ]; then
  sudo cp -a /config/study-agent/index.html "/config/study-agent/.backup/index.${STAMP}.html"
  sha256sum "/config/study-agent/.backup/index.${STAMP}.html" | sudo tee "/config/study-agent/.backup/index.${STAMP}.sha256"
fi

# 3) 原子替换目标文件（静态文件；不改 server/release/Caddy 配置）
sudo install -m 644 -o root -g root site/index.html /config/study-agent/index.html.new
sudo mv /config/study-agent/index.html.new /config/study-agent/index.html
sha256sum site/index.html /config/study-agent/index.html
# 两者应一致

# 4) 如负责人已按第 2 节更新 Caddy 路由（/ → G3 落地页），先备份 Caddyfile、校验再 reload
# sudo cp -a /etc/caddy/Caddyfile "/etc/caddy/Caddyfile.bak.${STAMP}"
# sudo caddy validate --config /etc/caddy/Caddyfile
# sudo systemctl reload caddy
```

> 注意：不要修改 `release/study-agent.html`、`release/study-agent-cloud.html`、`server/` 或 `/etc/study-agent/cloud.env`；本落地页只新增静态文件与（由负责人决定的）根路由切换。密钥/环境变量仍只在服务器上，不进入本页或仓库。

## 4. 验收步骤

### 4.1 静态与仓库校验（离线可重复）

```bash
node scripts/g3_material_check.mjs
# 期望 ok true；检查项覆盖链接/路径一致、零外链资源、无密钥、无旧名、无夸大词、占位符限制、真实数据与 QA/release 一致

node scripts/check.mjs
node scripts/privacy_scan.mjs
node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
node scripts/release_smoke.mjs
sha256sum release/study-agent.html release/study-agent-cloud.html
```

- `g3_material_check.mjs` 要求 `site/index.html` 中存在真实数据原始口径：`6 证据卡 · 6+6 建议/备注 · 0 未知引用 · 3 条阻断项 · 13,055ms · 1,486+1,497 tokens · 47,344 字符导出 · 320 1,170px · 1024 两栏 · 离线 925,908 B · 云端 294,813 B`，并与 `docs/qa/cloud-p1-acceptance.md`、`docs/qa/t28-highlights.md` 以及 `release/` 实际字节/SHA-256 一致。
- 当前候选指纹（T-112 全局字体层级统一；云端沿用 T-103E）：Harness 925,908 B / `58fdc3b7…cf0f`；云端 294,813 B / `2e74c782…ab09`；legacy 699,675 B / `39c4d3fc…13ba`（逐字节不变）；落地页 32,620 B / `e91eab59…df0f`。历史 T-30B/T-96/T-98/T-99.1/T-99.2/T-99.3/T-99.4/T-100/T-101/T-102/T-103/T-103B/T-103D/T-104/T-105/T-106/T-107/T-108/T-109/T-110/T-111 指纹见对应章节，不回改。
- 占位符仅允许明确标注「待负责人」的视频字段与 Session ID 字段；其他 `TODO/TBD/占位/待补` 等均为失败。

### 4.2 线上 HTTP 验收（负责人执行）

```bash
# 以负责人域名/入口替换 <HOST> 与 <G3_PATH>
curl -fsSI https://<HOST>/ | sed -n '1,12p'
curl -fsS https://<HOST>/ | wc -c
curl -fsS https://<HOST>/ | sha256sum
# 当前候选（T-111，2026-12-22）：32,620 B（32620）与 167d8c993a4fff35ec358fb1134d8bc02e0103668b5da5b9f4c5147b8f60234b；CSP meta/安全头存在；无外链资源

curl -fsSI https://<HOST>/study-agent.html | sed -n '1,12p'
curl -fsS https://<HOST>/study-agent.html | wc -c
curl -fsS https://<HOST>/study-agent.html | sha256sum
# 当前候选（T-112，2026-12-23）：925,908 B（925908）与 58fdc3b73615154ca54b6f06e04c016a0a6b253572cd66880cd65f1a686ccf0f（/harness、/study-agent-harness.html、/study-agent.html 部署后同文件同指纹）

curl -fsSI https://<HOST>/cloud | sed -n '1,12p'
curl -fsS https://<HOST>/cloud | wc -c
curl -fsS https://<HOST>/cloud | sha256sum
# 当前候选（T-103，2026-12-22，未部署）：294,813 B（294813）与 2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09

# 仓库 legacy 基线（不随本次部署覆盖，仅核对）：699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba
```

- 浏览器打开落地页（Chrome/Edge 手动走查）：320×640、320×720、768×1024、1024×768、1440×900 均无横向滚动；320×640 首屏可见 H1/副标/双 CTA/GitHub 链接；键盘 Tab 可见焦点环；跳转链接 `/study-agent.html`、`/cloud`、GitHub 正常；页面网络面板无外部字体/图片/脚本/统计请求；控制台无报错。
- 页面内检查：首屏 H1 `Study Agent · 科研协作 Harness`、副标 `可核验、可复算、人工拍板的科研协作工作台`、双 CTA（`/study-agent.html`、`/cloud`）+ GitHub；3 个亮点；真实数据区（检索、DeepSeek、前端体验、构建体积四项 + 来源日期）；边界/验证分级（L0–L2、未做 L3/L4、1 位自由反馈、结构化 0/0、G1 Gate 未签核）；隐私与数据去向六条；视频占位（待负责人）与提交材料入口；页脚。
- 视频/Session ID 验收：当前允许显示「待负责人」占位；负责人录制真实操作视频并完成脱敏/公开范围确认后，再替换视频区域与公开 Session ID，并重新跑 `g3_material_check.mjs`（更新允许字段时需保留标注与隐私检查）。
- 未跑项保持未跑口径：真实三问端到端、2C4G 并发/性能压测未跑，不写成通过；G1 Gate 未签核。

### 4.3 本地截图/尺寸自测记录（不入库）

- 本任务在本地用真实 Chrome（headless/CDP）对 `320×720`、`768×1024`、`1440×900` 做尺寸与截图自测：
  - 记录 `document.documentElement.scrollWidth - window.innerWidth`（三视口应为 0）；
  - 截图保存本地临时目录（如 `/tmp/g3-landing-shots/`，**不提交仓库**、不放入 `site/`、不引用 `d:/` 路径）；
  - 自测仅证明静态页布局/无外链资源/无控制台错误，不等于真人可用性、无障碍合规或 G1 Gate 签核。
- 复跑自测时可临时在仓库根启动静态服务或直接由 Caddy 测试环境访问；不把服务器地址、IP、Session ID 写入本页或仓库。

## 5. 备份与回滚

### 5.1 备份

- 部署前已按第 3 节把旧 `/config/study-agent/index.html` 复制到 `/config/study-agent/.backup/index.<UTC>.html` 并保存 `.sha256`。
- 若旧站点不存在（首次部署），记录 `无旧 index.html` 与本次 `site/index.html` 的 SHA-256 即可。
- 备份目录权限按服务器最小权限管理；不要把备份文件提交到仓库或公开目录。

### 5.2 回滚

```bash
# 1) 恢复上一版落地页（把 <STAMP> 替换为实际备份时间）
sudo cp -a /config/study-agent/.backup/index.<STAMP>.html /config/study-agent/index.html
sha256sum /config/study-agent/index.html

# 2) 如果本次新增了 Caddy 路由，回滚时移除对应 @g3/handle 片段（恢复原 Caddyfile 备份）；未改 Caddy 则跳过
# sudo caddy validate --config /etc/caddy/Caddyfile
# sudo systemctl reload caddy

# 3) 回滚验收
curl -fsSI https://<HOST>/<G3_PATH> | sed -n '1,8p'
curl -fsSI https://<HOST>/study-agent.html | sed -n '1,8p'
curl -fsSI https://<HOST>/cloud | sed -n '1,8p'
```

- 若旧 `index.html` 不存在，则删除 `/config/study-agent/index.html` 并恢复原 Caddyfile 备份（把 `/` 还原为离线主站，或移除新增 `/g3/` 路由），确保 `/`、`/study-agent.html`、`/cloud`、`/api/*` 保持既有行为。
- 回滚不得修改离线/云端 release、`server/` 或密钥环境文件；回滚后核对两个 release 指纹不变并重跑 `node scripts/g3_material_check.mjs`（仓库版本不受影响）。

## 6. 负责人执行清单

- [ ] `node scripts/g3_material_check.mjs`、`check.mjs`、`privacy_scan.mjs` 通过；离线/云端 release 指纹与上表一致。
- [ ] 部署目标 `/config/study-agent/index.html` SHA-256 与仓库 `site/index.html` 一致。
- [ ] 按 T-30A 规格切换 `/` 为 G3 落地页（或经负责人确认的 `/g3/` 临时代理），并确认 `/study-agent.html`、`/cloud`、`/api/*` 行为不变；原 Caddyfile 已备份。
- [ ] 线上 320/768/1440 无横向溢出、无外部资源请求、控制台无报错；外部 GitHub 链接 `rel="noopener noreferrer"`、`target="_blank"`、带外部链接 aria-label。
- [ ] 视频与公开 Session ID 仍为「待负责人」或被真实、已脱敏、经负责人确认的材料替换；不嵌入假图/示意图或 `d:/` 路径。
- [ ] 备份已生成、回滚路径已确认；未改密钥/环境文件；未把部署记录写成 G1 Gate 签核或三问/2C4G 已通过。

## 7. 部署记录（2026-12-20，负责人执行）

- 已部署：`site/index.html` → 服务器 `/opt/caddy/config/study-agent/index.html`（容器 `/config/study-agent/index.html`，644，SHA-256 `df2506cb757cd623536161677a2c3c726a6eae90da50a0831f8a68162c1d3bb2`，21,075 B）；部署前 Caddyfile 已备份（`/opt/caddy/Caddyfile.bak-before-g3-*`）。
- Caddy：`study.47.114.38.125.sslip.io` 的根路径 `/` 改为 `/index.html`（G3 落地页），并加 `X-Frame-Options DENY`；`/study-agent.html`、`/cloud`、`/api/*` 与未知路径 404 保持；`validate` + `reload` 成功。
- 上线验收（2026-12-20）：`/` → **200 21,075 B / `df2506cb…3bb2`**；`/study-agent.html` → **200 699,675 B / `39c4d3fc…13ba`**；`/cloud` → **200 152,313 B / `df90a3ef…06e9`**；`/api/healthz` → 200；`/server/app.js` → 404；`X-Frame-Options: DENY` 生效；真实 Chrome（CDP）320×720 `scrollWidth=320=innerWidth`、无横向溢出，1440×900 正常。
- 截图（负责人本地）：`d:/AIC智能体互联/输出/study-agent-preview/09-g3-landing-1440.png`、`10-g3-landing-320.png`（320 截图为 CDP 精确视口；Chrome CLI `--window-size=320` 受最小窗口宽度影响会裁切，不代表页面溢出）。
- 尚未完成：视频与公开 Session ID 仍为「待负责人」；无痕 + 手机网络人工验收、平台附件上传/下载双击、官方最新细则复核仍待负责人；G1 Gate 未签核、结构化 0/0 口径不变。

## 8. T-31 暗色 Harness UI 部署（2026-12-20，负责人执行）

- G3 落地页暗色重设计：`site/index.html` → `/opt/caddy/config/study-agent/index.html`（**36,360 B / `1a5f337d…3db7`**）；根路径 `/` 返回暗色落地页，主 CTA 指向 `/harness`（经典离线入口 `/study-agent.html` 仍保留）。
- 新 Harness 离线工作台：`release/study-agent-harness.html` → `/opt/caddy/config/study-agent/study-agent-harness.html`（**752,107 B / `c0258be8…21b5`**）；Caddy 新增 `/harness` 与 `/study-agent-harness.html` 路由；复用同一 Harness 运行时与 `src/ui/app.js`，暗色主题在 `src/ui/harness.css`，构建脚本 `scripts/build_harness.mjs`；29/29 新 Chrome 自检 + build-harness 单测通过。
- 云端暗色主题：`release/study-agent-cloud.html`（**162,885 B / `0c81a91e…c894`**）→ `/opt/study-agent/release/study-agent-cloud.html`，重启 `study-agent-cloud`；云端 UI smoke 42/42、Node 测试通过。
- 线上验收（2026-12-20）：`/` 36,360 B / `1a5f337d…3db7`；`/harness` 与 `/study-agent-harness.html` 752,107 B / `c0258be8…21b5`；`/study-agent.html` 699,675 B / `39c4d3fc…13ba`；`/cloud` 162,885 B / `0c81a91e…c894`；`/api/healthz` 200（`llmConfigured=true`）；`/server/app.js` 404；Caddy 已备份（`/opt/caddy/Caddyfile.bak-before-t31-*`）。
- 说明：legacy `release/study-agent.html` 保持逐字节不变以维持既有 386 项红队/291 项 Node 回归；比赛离线附件建议使用新 `release/study-agent-harness.html`（0 外部请求、双击可用）。

## 9. T-33/T-34 Harness wave-2/wave-3 部署（2026-12-21，负责人授权）

- wave-2（T-33，已合并 PR #103）：离线 Harness 容器查询（工作台展开时闸门两栏+决定整行）、320 composer 重排、1440 字阶、⌘K 命令面板；G3 落地页标题断行与孤立 CTA 清理。
- wave-3（T-34）：离线 Harness 指挥台欢迎区（状态眉题/入口图标/示例标签/三列机制卡）、阶段轨 `#stageNow` 实时读数与自动居中、闸门固定条与阻断摘要去重、导出弹窗 720px 三列文件卡+复核芯片、工作台表头吸顶/斑马纹/空态虚线、触控 44px；云端入口眉题+能力标签+站点导航、工作区编号章节；G3 落地页运行回执 7 阶段轨。
- 新指纹（T-105 落地页重设计后，2026-12-22）：落地页 `site/index.html` **37,752 B / `77ac36441976aee7500a5a13d633297e4a54114e4d322a9eff20c0c4f7d73550`**（短 `77ac3644…3550`，gzip9 10,783）；Harness `release/study-agent-harness.html` **928,312 B / `0aff23c50210c4b559e9b9cdf03ae5007b19c7c2d4d0a4b1a66e4b3475ffbbc0`**（短 `0aff23c5…bbc0`）；云端 `release/study-agent-cloud.html` **294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`**（短 `2e74c782…ab09`）；legacy `release/study-agent.html` 699,675 B / `39c4d3fc…13ba` 未变（仅仓库兼容附件）。
- 线上验收（2026-12-22，T-105 部署后）：`/` 37,752 B；`/harness`、`/study-agent-harness.html` 与 `/study-agent.html` 均为 928,312 B（同一 Harness 文件）；`/cloud` 294,813 B；`/api/healthz` 200（`llmConfigured=true`）；`/server/app.js` 404。
- T-37 wave-5 追加：toast 改为浮在 composer 上方（`--composer-h` 动态高度，不再遮挡阶段读数）；≤520 统计表改为堆叠卡片（修复 320 列挤压）；暂停态 `#stageNow` 显示 `已暂停`。详见 `design/t-37-harness-wave5.md`。
- T-38 wave-6 追加：快速画像弹窗 ≥768 放宽到 640px；SVG 图表文字/坐标轴/柱色在暗色下重映射（修复 `#0f172a` 深字在暗底不可读）；画像状态改蓝边信息条；≤420 画像摘要两列、命令面板页脚隐藏品牌换行。详见 `design/t-38-harness-wave6.md`。
- T-39 wave-7 追加：≤420 阶段读数独占一行不再省略；路线卡/画像标题程序化聚焦不再显示输入框式描边；云端工作区卡片加 `scroll-margin-top`。详见 `design/t-39-harness-wave7.md`。
- T-40 wave-8 追加：落地页暗色滚动条 + `theme-color`；云端 S-Loop favicon 与按钮按压反馈；Harness 按压反馈；selftest 扩至 6 视口（含 1280/1366）+ 闸门/弹窗对比度扫描（70/70）。详见 `design/t-40-harness-wave8.md`。
- T-41 wave-9 追加：云端「04 模型建议（非证据）」后续卡片去重重复徽标；复查云端 1024 闸门/降级卡/运行轨迹。详见 `design/t-41-harness-wave9.md`。
- T-42 wave-10 追加：完成态回执层级——成功提示条改青色细条+次按钮，定稿卡加青色顶线与主按钮，全页只保留一个主 CTA；selftest 新增 `1440-receipt-hierarchy`（71/71）。详见 `design/t-42-harness-wave10.md`。
- T-43 wave-11 追加：⌘K 命令面板新增「处理人工闸门」（等待拍板时可直接跳到阻断摘要/闸门决定），`resolveTarget` 改为逐项跳过 hidden/不可见/零尺寸元素；selftest 新增 `1440-gate-palette-command`（72/72）。详见 `design/t-43-harness-wave11.md`。
- T-45 wave-12 追加：修复工作台产物列表图标两字竖排换行（改为单行徽标），selftest 新增 `1440-artifact-icons-single-line`（73/73）；DOM 审计确认 1440/1024/768/320 各状态无窄框换行与横向溢出。详见 `design/t-45-harness-wave12.md`。
- T-47 wave-13 追加：修复 `<figure class="dossier-chart">` 默认左右 40px 外边距导致图表卡窄 80px，并在 ≥1024px 将快速画像/导出弹窗放宽到 880px，使 760px 内联 SVG 完整显示不裁切；selftest 新增 `1440-dossier-charts-fit`（74/74）。详见 `design/t-47-harness-wave13.md`。
- T-51 wave-14 追加：≥1024px 视口让粘性阻断摘要（`#blockerSummary`）与全宽三栏闸门板同宽，滚动时不再悬浮在闸门板中间露出两侧被裁切的主张列；selftest 新增 `1440-gate-summary-covers-board`（75/75）。详见 `design/t-51-harness-wave14.md`。
- T-53 wave-15 追加：⌘K 命令面板分组（运行 / 工作区 / 演示辅助 / 导航）与关键词高亮，1440 空闲态 9 条命令 + 4 分组完整可见无需滚动（`listFits` 断言）。详见 `design/t-53-harness-wave15.md`。
- T-56 wave-16 追加：≤420px 阶段轨改为七段编号/勾选步进条（隐藏被截断为「已定… 证据…」的阶段名，完整名称由 `#stageNow` 实时读数承担），7 段等宽 36px 一屏放下无需横向滚动；selftest 新增 `stage-rail-responsive`（76/76）。详见 `design/t-56-harness-wave16.md`。
- T-59 wave-17 追加：1024–1180px 且工作台展开时中间列仅 432px 的三处挤压修复——顶栏隐藏 `LOCAL · HARNESS` 与「命令」文字（标题恢复 136px、无溢出）、进度头隐藏「研究流程 · 7 阶段」（`#stageNow` 完整显示）、阻断摘要上限 148→220px（3 行完整不裁切）、阶段轨复用编号步进条；selftest 新增 `1024-gate-workbench-compact`（77/77）。详见 `design/t-59-harness-wave17.md`。
- T-60 wave-18 追加：把 T-59 的视口媒体查询改为 `.center` 容器查询（`container-type:inline-size`，`@container center (360px–540px)`），并钳制桌面网格工作台列 `min(--wb-width, 100vw - 664px)`——修复 1024 下把工作台拖到 560px 时中间列仅 220px、顶栏溢出 66px 的破损（实测钳制后 center 420 / wb 360、topbar 420/420、标题 124px），1280 拖宽到 560 时中间 476px 也会自动启用紧凑规则；selftest 新增 `1024-workbench-width-clamp`（78/78）。详见 `design/t-60-harness-wave18.md`。
- T-61 wave-19 追加：容器查询阈值 540→580px——1366 下把工作台拖到 560px 时中间 562px，原阈值不触发导致标题仅 92px、阶段名截断、摘要第 3 条被裁；提高后自动启用紧凑规则（标题 266px、步进条、摘要 137/137 完整）；1440 拖到 560（中间 636）不受影响。selftest 1366 流程新增 `wbAtGate` 与 `1366-workbench-max-compact`（79/79）。详见 `design/t-61-harness-wave19.md`。
- T-62 wave-20 追加：中间列容器查询（≤580px）内把欢迎卡两个入口按钮改为单列堆叠（`.welcome-entries{grid-template-columns:1fr}`、按钮高度 299px→92/75px），修复 1024 空闲态 + 工作台展开时「快速画像（本地 CSV）」等标签竖排挤压；selftest 新增 `wbAtIdle` 与 `1024-idle-welcome-stack`（80/80）。详见 `design/t-62-harness-wave20.md`。
- T-63 wave-21 追加：① 窄中间列（`@container center (max-width:735px)`，两列时每列 <300px）闸门板改单列并按 主张 → 审稿 → 决定 堆叠——修复 1024 + 工作台展开时两列各 148px（主张列高 2353px、审稿发现卡 122×747）的严重挤压；1024 工作台关闭（center 780，两列 322px）与 1200+ 宽屏三栏不变。② `@media (min-width:1024px) and (max-height:800px)` 下阻断摘要上限 112→220px——修复 1366×768、1280×800 等矮屏第三条阻断被裁切（实测 110/137）；selftest 新增 `1024-gate-workbench-single-col`、`gate-summary-not-clipped`（82/82）。详见 `design/t-63-harness-wave21.md`。
- T-64 wave-22 追加：① 768–1023 平板弹窗与图表适配——768×1024 下快速画像弹窗 640px / 导出弹窗 720px，图表卡仅 588/694px 而 SVG 固定 760px（`max-width:none`），右侧刻度与 `r = 0.905 · n=395` 等标注被裁切只能横向滚动；改为两弹窗 `min(820px,100%)`（768 实测 736px）+ SVG 等比缩放（658/684px，`overScrollers` 2→0）。② 快速画像结果弹窗桌面端标题栏固定——生成结果后 app.js 滚到结果标题（scrollTop≈271），`.modal-head` 非 sticky 导致标题与 ✕ 滚出视口（head.top=-190、closeVisible=false），仅剩 textarea resize 手柄残角露在右上角；`@media (min-width:421px)` 让 `#newModal .modal-head` sticky 固定（背景 `#131B28` 对齐弹窗渐变顶部）。selftest 768 流程启用 `fullFlow` 并新增 `768-quick-charts-fit`、`768-export-charts-fit`、`1440-quick-header-pinned`（85/85）。详见 `design/t-64-harness-wave22.md`。
- T-65 wave-23 追加：581–720 中间列边界（1180/1200/1280 + 工作台展开）——① 阶段名被截断（center 588 时每个仅 41px，4 字需 46 / 5 字需 58，实测 6/7 个 `scrollWidth > clientWidth`；688 时 5 字名仍差 2px），`@container center (max-width:720px)` 改用编号/勾选步进条（与 ≤580 同口径）；② 欢迎卡两入口被压窄（588/608 时各 231/241px、按钮高 157/145px，608–668 仍 126px），`@container center (min-width:581px) and (max-width:680px)` 改单列（实测 474/494px、高 86/88px）。selftest 新增 1180×800 视口（`wbAtGate`+`wbAtIdle`）、1280 增加 `wbAtGate`，新增 `1180-welcome-single-col`、`1180-gate-rail-compact`、`1280-workbench-rail-compact`、`1366-gate-rail-names`（98/98）。详见 `design/t-65-harness-wave23.md`。
- T-66 wave-24 追加：命令面板排序与提示高亮——输入「闸门」时「切换工作台」（仅 hint 含「审稿闸门」）排在「处理人工闸门」（label 命中）之前且默认选中；`src/ui/harness.js` 的 `filtered()` 改为按 标签命中(0) → 关键词命中(1) → 提示命中(2) 稳定排序，`makeLabel()` 支持自定义类名，hint 也做 `<mark class="hp-hit">` 高亮；实测「处理人工闸门」置顶并默认选中、命中高亮 2 处（label + hint）。selftest `1440-gate-palette-command` 增加置顶断言与 `hitsGate`/`hintHit` 断言（仍 98/98）。详见 `design/t-66-harness-wave24.md`。
- T-67 wave-25 追加：581–740 中间列边界顶栏让位标题——1180×800 + 工作台展开（center 588）时顶栏右侧四项占 430px（⌘K 命令 75 + LOCAL·HARNESS 125 + 状态 chip 108 + 工作台 98 + 间距 24），39 字研究问题标题只剩 118px（约 7 字「在葡萄牙两所…」）、副标题 177px 被截；1280 展开（center 688）标题 218px。`@container center (min-width:581px) and (max-width:740px)` 沿用 ≤580 紧凑口径（隐藏 `.harness-env` 与 `.hcmd-label`、内边距 10px、gap 6px），实测右侧 430→270、标题 118→292（1180）/ 218→392（1280），1366 展开（774）仍完整顶栏 304px + 环境徽标。selftest `1180-gate-rail-compact`、`1280-workbench-rail-compact`、`1366-gate-rail-names` 增加 `envVisible`/`titleW` 断言（98/98）。详见 `design/t-67-harness-wave25.md`。
- T-68 wave-26 追加：发现头状态词去重（待处理态）——闸门审稿列（`.finding-head`）、工作台「审稿闸门」页签（`.finding-card .fc-top`）与对话流审稿卡（`.review-row.blocker .rr-top`）同时渲染严重级别标签「阻断/建议」与状态标签「待处理 · 阻断 / 待处理 · 建议」，同一词出现两次（如「阻断 fnd-003 clm-011 过度推断 待处理 · 阻断」）；harness.css 在 `data-status="open"` 时隐藏前一个严重级别标签（DOM 文本与 aria-label 保留；已处理/已覆盖态仍保留原严重级别），1024 工作台展开审稿列高度 908→808。selftest 新增 `gate-finding-severity-dedup`（gate 5/5 隐藏、wb 5/5 隐藏、文本保留；99/99）。详见 `design/t-68-harness-wave26.md`。
- T-71 wave-27 追加：证据链跳转滚动定位与列表点选保留滚动——① 点闸门审稿卡/主张卡「查看证据链」后，`app.selectClaim()` 设 `view.selectedClaim`、切证据页签并 `focus({preventScroll:true})`，随后 `renderWorkbench()` 末尾无条件 `panel.scrollTop = 0`，导致选中的 `clm-011`（第 11/12 条）位于 y≈1053 不可见（1440×900 工作台面板 90–900）；② 在工作台主张列表内点选任意条目后列表滚回顶部、丢失阅读位置。`src/ui/harness.js` 新增 `initClaimJumpReveal()`（`boot()` 调用）：捕获阶段记录列表内点击前 `#wbPanel.scrollTop`，在 app 处理器重渲染后恢复；跳转类点击（`[data-jump-claim]` 或工作台外 `[data-claim]`）把选中主张滚到面板中部（已完整可见时不动）。实测 1440：`clm-011` 选中卡 y 455–535 在面板 90–900 内、`scrollTop 598`（原 0、y=1053 不可见）；1024：y 389–469 在面板 90–768 内、`scrollTop 664`；列表内滚动 520 点选第 9 条后保留在可视区（`same true`、`visible true`）。selftest 新增 `1440-jump-claim-reveal`（`sameId`、`inView`、`scrollTop 598`、`kept`；100/100）。详见 `design/t-71-harness-wave27.md`。
- T-72 wave-28 追加：超宽屏闸门板与阻断摘要限宽——styles.css 在 ≥1024px 让 `#gateCard` / `#blockerSummary` 全宽，1440 下为 1140px（三栏各 349px）刚好；1920 时板宽 1554（栏 509）、摘要 1620，2560 时板宽 2194（栏 722）、摘要 2260——摘要行内「去处理 →」距正文 1500–2100px，三栏被拉成大片空白，与 820px 居中内容列失衡。harness.css 在 `@media (min-width:1024px)` 限制两者 `max-width:1140px;margin-left:auto;margin-right:auto`：1440 及以下不变，1920/2560 实测板宽 1074（栏 349，与 1440 一致）、摘要 1140、居中（1920 x=512 / 2560 x=832）；粘性吸顶时摘要仍与闸门板同宽覆盖（`covered true`）。selftest 新增 1920×1080 视口与 `1920-gate-measure-capped`（110/110）。详见 `design/t-72-harness-wave28.md`。
- T-73 wave-29 追加：横屏手机 / 矮视口（高度 ≤600px）紧凑布局——844×390 下顶栏 51 + 阶段区 95 + 闸门条 55 + composer 158 = 359，内容区只剩 31px（空闲态欢迎卡 86px）；667×375 闸门态只剩 13px；320×568 闸门态 125px、composer 204px。`harness.css` 在 `@media (max-height:600px)`：顶栏/阶段区/闸门条收紧、隐藏重复 gate-rail（闸门态由红色固定条提示）、阶段轨改编号药丸、阻断摘要 `position:static`；composer 隐藏路线说明与右侧辅助行，宽度 ≥480 时输入框与运行/暂停同一行（高度 158→63），<480 时按钮仍在下一行（320 不挤输入框），输入框 34px 单行（无半行残影）。实测：844×390 空闲内容区 86→220、闸门态 31→178；667×375 空闲 68→204、闸门 13→162；320×568 空闲 229→324、闸门 125→256、composer 204→103；640 及以上（含 320×720 等既有视口）完全不变。selftest 新增 844×390、320×568 视口与 `844x390-landscape-compact`、`320x568-portrait-compact`（130/130）。详见 `design/t-73-harness-wave29.md`。
- T-74 wave-30 追加：矮视口新建/快速画像弹窗底部操作条吸底——844×390 弹窗 max-height = calc(100vh − 72px) = 318px，而「快速画像」表单内容 364px，底部「生成基础画像（本地）/ 取消」整行落在折叠线以下（foot.top 382 > modal.bottom 382），首屏看不到主操作；667×375 同样（382 > 367）。`#newModal` 为整块 `.modal` 滚动，harness.css 在 `@media (max-height:600px) and (min-width:421px)` 让 `.modal-foot` sticky 吸底（bottom:-16px + 26px 底内边距，负外边距对齐弹窗 16px 内边距，背景取弹窗渐变底部）。实测 844×390：表单与结果态 footer 均 `sticky` 且主按钮完整在弹窗内（`formFoot.inView true`、`footInView true`，modalCh 316 / modalSh 391 可滚动）；667×375 同样；1440/768 footer 仍为 static 不变。selftest 的 quick 指标新增 footer 字段，844×390 启用 quick 流程并新增 `844x390-quick-footer-sticky`（131/131）。详见 `design/t-74-harness-wave30.md`。
- T-75 wave-31 追加：云端工作区审稿发现类别中文化——云端前端此前把内部枚举直接渲染到可见徽标与缺口：审稿发现 `阻断 · overreach`、决策卡 `overreach`、缺口 `[blocker/overreach]`（离线 Harness 早已本地化并禁英文枚举）。`web/app.js` 新增 `FINDING_CAT_LABEL`（overreach→过度推断 / no_evidence→无依据 / number_mismatch→数字不一致 / citation→引用 / limitation→局限 / methodology→方法 / other→其他）与 `localizeFindingEnums()`（把服务端/客户端缺口里的 `[severity/category]` 映射为 `[阻断 · 过度推断]`），并替换三处原始 `f.category` 输出；`t29b-web-build.test.js` 新增映射与反原始枚举断言。实测重建后云端 170,330 B / `ab7d8141…602a`（原 169,571 B / `8f3eb01c…d2f3`），落地页同步为 39,089 B / `e5bde8f5…8bed`；线上真实 run 复核徽标显示「阻断 · 过度推断」、无 overreach 枚举。详见 `design/t-75-harness-wave31.md`。
- T-76 wave-32 追加：云端工作区可见文案去英文混杂——闸门提示「存在 open blocker 不得定稿」、闸门摘要「等待人工 · N 条 open blocker」、空态「当前没有 open blocker…」、模型说明「不自动解决 blocker」、模型调用状态「（untrusted advisory）」均为中英混排；`web/template.html` 与 `web/app.js` 改为「存在待处理的阻断项时不得定稿」「等待人工 · N 条阻断项待处理」「当前没有待处理的阻断项…」「不自动解决阻断项」「模型调用状态（仅作建议，不可作为证据）」。`scripts/cloud_ui_smoke.mjs` 三处断言同步；`t29b-web-build.test.js` 新增「无 open blocker / untrusted advisory」断言。实测 `cloud_ui_smoke` **42/42**；云端 170,369 B / `4c4dc239…050c`，落地页 39,089 B / `ace798de…cec7`。详见 `design/t-76-harness-wave32.md`。
- T-77 wave-33 追加：工作台主张详情审稿发现待处理态状态词去重——`.fd-item`（主张详情里的审稿发现）在待处理态同时渲染严重级别标签「建议/阻断」与状态标签「待处理 · 建议/待处理 · 阻断」（如「建议 无依据 待处理 · 建议」），同一词出现两次；T-68 只覆盖了 `.finding-head`、`.finding-card .fc-top`、`.review-row .rr-top`，漏了主张详情。`harness.js` 新增 `initFindingDedupe()`（MutationObserver 在每次重渲染后按 `.f-status` 文案标记 `data-status="open"/"done"`），`harness.css` 在 open 时隐藏前一个严重级别标签（DOM 文本保留；已接受/已改写/已覆盖态仍保留原严重级别）。实测 1440：`.fd-item` 标记 `data-status="open"`，严重级别标签 `display:none`、状态标签「待处理 · 建议」可见。selftest 新增 `1440-wb-detail-finding-dedupe`（132/132）。详见 `design/t-77-harness-wave33.md`。
- T-78 wave-34 追加：对话流审稿卡非阻断待处理行状态词去重——T-68 的规则只匹配 `.review-row.blocker .rr-top`，建议级（major/minor）待处理行没有 `.blocker` 类，1440 实测 `#reviewCard` 仍有 2 行同时显示严重级别标签「建议」与状态标签「待处理 · 建议」；`harness.js` 的 `initFindingDedupe()` 扩展为同时给 `.fd-item` 与 `.review-row` 按 `.f-status` 文案标记 `data-status="open"/"done"`（观察 `#wbPanel` 与 `#streamInner`），`harness.css` 新增 `.review-row[data-status="open"] .rr-top > .tag:not(.f-status){display:none}`（已接受/已改写/已覆盖态仍保留原严重级别）。实测 1440：`#reviewCard` 5 行（3 阻断 + 2 建议）全部 open，严重级别标签均 `display:none`、状态标签「待处理 · 阻断 / 待处理 · 建议」可见。selftest 新增 `1440-stream-review-advisory-dedupe`（133/133）。详见 `design/t-78-harness-wave34.md`。
- T-79 wave-35 追加：离线 Harness 可见文案去原始枚举与开发术语——1440 全状态文案扫描发现运行时消息与静态文案直接渲染内部枚举/术语：审稿发现「主张核验状态为 weak，证据强度有限」「主张标为 needs_evidence 且缺少证据/产物支持」；审稿卡说明「只有 open blocker 阻断定稿，major/minor 保持 open 披露」；证据卡局限「仅用于演示类别门控与 weak/needs_evidence」；分析表与导出图表脚注「pairwise_complete（缺失 0 条；不填补）」「缺失处理：pairwise_complete」。`harness.js` 新增 `initCopyPolish()`（`boot()` 调用）：对 `#streamInner`、`#wbPanel`、`#exportModal` 的可见文本节点做精确短语替换（`.rr-sub/.fd-msg/.fc-msg/.f-msg/.mini-note/.ef-limits/.stat-table td/svg text/tspan`），映射为「证据较弱 / 需补证据 / 无依据」「待处理的阻断项会阻断定稿，建议级发现保持待处理并如实披露」「仅用于演示类别门控与「证据较弱 / 需补证据」状态」「成对完整（缺失…）」「缺失处理：成对完整」；折叠技术详情、运行轨迹、证据卡原文引用与导出 Markdown 原文保持原样。实测：扫描 0 原始枚举命中（仅保留角色英文名与 `demo_corpus` 口径标注）；selftest 新增 `1440-copy-polish`、`1440-export-chart-copy`（135/135）。详见 `design/t-79-harness-wave35.md`。
- T-80 wave-36 追加：云端工作区「02 流式进度」空闲态双徽标重复——`web/template.html` 的 `#streamStateChip`（流式连接态）与 `#phaseChip`（阶段/运行态）在 `reset()` 与 `renderProgress()` 空闲分支都写「未开始」，1440/320 实测并列显示两枚「未开始」（顶部状态徽标另显示「空闲」）。`web/app.js` 将空闲态阶段徽标改为「阶段：—」（`reset()` 与 `renderProgress()` 无 snapshot 分支），运行中仍为「阶段：ANALYZE / HUMAN_GATE」等；`t29b-web-build.test.js` 新增「空闲态阶段徽标为阶段：—、不得再写未开始」断言；`cloud_ui_smoke` 42/42。云端重建为 170,375 B / `78f42086…2aa5`，落地页同步为 39,089 B / `6d7ef9f3…d36d`。详见 `design/t-80-harness-wave36.md`。
- T-81 wave-37 追加：云端工作区可见文案去原始枚举（续）——真实云端 run 到闸门态后全页扫描发现：审稿缺口与决定卡消息「[阻断 · 无依据] 主张标为 needs_evidence 且缺少证据/产物支持：…」；模型调用状态行「状态：cache_hit；原因：…」与调用留痕「advisory · cache_hit · tokens 1715+714 · 0ms」；人工决定记录「… · actor human:anonymous · …」。`web/app.js` 新增 `LLM_STATUS_LABEL`（ok→成功 / cache_hit→缓存命中 / degraded→已降级 / not_run→未调用）、`LLM_PURPOSE_LABEL`（advisory→模型建议生成）、`LLM_REASON_LABEL`（NO_LLM_KEY 等）与 `actorLabel()`（human:anonymous→你（匿名会话））；`localizeFindingEnums()` 扩展为同时把审稿消息里的 `主张标为 needs_evidence/weak…`、`主张核验状态为 weak…` 映射为「需补证据 / 证据较弱 / 不支持…」，并应用到审稿发现 `.fi-message` 与决定卡 `.di-message`。`t29b-web-build.test.js` 新增 T-81 断言；`cloud_ui_smoke` 42/42。云端重建为 172,040 B / `4372fedc…36ef`，落地页同步为 39,089 B / `acb24468…4f79`。详见 `design/t-81-harness-wave37.md`。
- T-82 wave-38 追加：云端回放摘要与导出消息中文化——真实云端 run 完成态（写理由覆盖 1 条 + 接受修改 2 条 → 已完成 / 回放一致）全页扫描发现：回放摘要「回放状态：consistent；…、checkpoint 12。」（原始回放枚举 + 英文 checkpoint）；导出消息「导出完成：2026-12-21T00:27:56.451Z（…）」直接输出原始 ISO 时间；导出文件卡「63462 B」「439939 B」无千分位。`web/app.js` 新增 `REPLAY_STATUS_LABEL`（consistent→一致 / inconsistent→不一致 / failed→失败 / not_checked→未检查），回放摘要改用中文状态与「检查点」，导出消息改用 `fmtTime(res.json.exportedAt)`，文件字节数 `toLocaleString('en-US')`（63,462 B）。`t29b-web-build.test.js` 新增 T-82 断言；`cloud_ui_smoke` 42/42。云端重建为 172,285 B / `f76d9a14…cb9d`，落地页同步为 39,089 B / `3e6a3b97…a3ec`。详见 `design/t-82-harness-wave38.md`。
- T-83 wave-39 追加：云端可见文案去英文残留——静态扫描云端字符串字面量发现 6 处可见中英混排：额度耗尽说明「重置时间以服务端 resetAt 为准」；检索降级卡「草稿不得标 supported」；模型说明「模型输出不进入证据卡、主张台账、Workspace 或 Gate」；模型调用留痕标题「模型调用留痕（llm_calls）」；未定稿快照提示「不替代 final dossier」「final dossier 需完成人工闸门后在完成态导出」。`web/app.js` 改为「重置时间以服务端为准」、草稿不得标「已确认」、「工作区或人工闸门」、「模型调用留痕」、「不替代最终研究档案」、「最终研究档案需完成人工闸门后在完成态导出」。`t29b-web-build.test.js` 新增 T-83 断言；`cloud_ui_smoke` 42/42。云端重建为 172,280 B / `1aaafa05…3b08`，落地页同步为 39,089 B / `a5452b39…afb1`。详见 `design/t-83-harness-wave39.md`。
- T-84 wave-40 追加：云端证据卡字段中文化——320 宽真实 run 完成态视觉复查发现：证据卡字段名「来源 venue」（缺失时「未提供来源 venue」）；DOI 行字段名与值重复（`DOI  DOI: 10.5281/…`）；来源说明「证据卡逐字段展示 title/authors/year/venue/DOI/URL/abstract/局限/类别/相关度…」。`web/app.js` 改为「发表来源 / 未提供发表来源」、DOI 值去掉重复前缀（`10.5281/… 打开 DOI ↗`）；`web/template.html` 来源说明改为「证据卡逐字段展示标题、作者、年份、发表来源、DOI、URL、摘要、局限、类别、相关度；…」。`scripts/cloud_ui_smoke.mjs` 断言同步为「发表来源」；`t29b-web-build.test.js` 新增 T-84 断言。实测 320 云端全流程（run → 写理由覆盖 1 + 接受修改 2 → 导出 3 文件）无 `dup` / `subset` / `overflow`，`raw:false`。云端重建为 172,302 B / `a0fc302b…ba7a`，落地页同步为 39,089 B / `bdb39f65…dfde`。详见 `design/t-84-harness-wave40.md`。
- T-85 wave-41 追加：离线命令面板 ≤420px 关闭按钮未靠右——`.hp-head` 中 `.hp-desc{flex:1}` 负责把 `.hp-close` 推到右侧，但 `@media (max-width:420px)` 隐藏 `.hp-desc` 后，320×568 / 320×720 实测关闭按钮紧贴标题左侧（截图 `t80-palette-320x568.png`），与桌面右上角关闭位置不一致。`harness.css` 给 `.hp-close` 增加 `margin-left:auto`（桌面行为不变，仍距右 15px）。selftest 为全部 10 个视口新增 `palette-close-align:<id>` 断言（打开面板 → 关闭按钮须在右半区且 `rightGap ≤ 24`；320×568 / 320×720 实测 `descShown:false, rightGap:15, closeInRightHalf:true`），共 **145 项**。详见 `design/t-85-harness-wave41.md`。
- T-86 wave-42 追加：全站白色极简主题（替换暗色 Obsidian）——用户要求「不要使用浅蓝色，像 TRAE / DeepSeek-Harness 初始的白色基调，简约高级，每一个按钮都不要有 AI 味」。离线 Harness（`src/ui/harness.css` + `harness-template.html`）、云端（`web/styles.css` + `web/template.html`）、G3 落地页（`site/index.html`）统一为白底 `#FFFFFF` / 浅灰 `#FAFAFA` / 细边 `#E6E6EA` / 墨色主文字 `#18181B` / 次文字 `#3F3F46` / 弱文字 `#5F5F6A`；主按钮 `#18181B` 白字实心、次按钮白底 1px 细边、hover `#F4F4F5`；移除全部 radial 渐变背景、网格纹理、彩色光晕、渐变按钮与彩色阴影；语义色收敛为 `#0F766E` / `#92400E` / `#DC2626`（对比度 ≥4.5:1）；离线图表柱色改为墨色（负值 `#92400E`）。测试同步：`harness-ui-selftest` 145/145（`1440-quick-profile-dark-charts` / `768-quick-charts-fit` 改为白底深字断言、`1440-receipt-hierarchy` 改为按钮无渐变断言）、`cloud_ui_smoke` 42/42、`g3_material_check --strict` 25/25、Node 292/292、`check` ok、`privacy_scan` 0 命中、`t30b` exit 0、`t30a --strict --no-network` openP0/P1=0。新指纹：Harness **816,295 B / `48b9153d…5baf`**；云端 **184,285 B / `12a997da…b5fb`**；落地页 **35,924 B / `acbc809a…b7c2`**；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。详见 `design/t-86-harness-wave42.md`。
- T-87 wave-43 追加：云端增强并入 Harness 外壳 + 移除重复离线入口——用户指出首页已有离线入口，进入云端增强又出现「打开离线演示（无需联网/Key）」重复；且云端应像离线 Harness 一样是同一套工作台。`web/template.html` 重构为 `.app`（左侧 244px 科研 Agent 栏：品牌/新建研究/6 个角色/页脚；中间 `.center`：顶栏 `#cloudTitle`/`CLOUD · HARNESS`/状态/配额/隐私 + 8 段流程轨 `#progressWrap` + `#streamInner` 流式卡片 + 底部 Composer `#composerCard`）；移除 `#offlineLink`、`.cloud-nav`（落地页/离线 Harness 链接）与入口说明中的离线文案；`web/app.js` 新增 `ROLES`、`cloudAgentStates()`、`renderCloudAgents()`、`renderShell()` 与移动端侧栏抽屉（`#btnMobileAgents`/`#btnSideClose`/`#scrim`），降级卡不再提供离线出口（保留重试/配置 Key/修改问题/导出已有证据）；`web/styles.css` 追加 `T-87 wave-43 · Cloud Harness shell`（白底细边、墨色主按钮、阶段轨、移动抽屉）。`cloud_ui_smoke` 新增 `cloud-harness-shell-entry` / `cloud-harness-shell-workspace` 并更新入口/降级断言 → **44/44**；`t29b-web-build.test.js` 增加外壳 id 与「无离线入口」断言；Node 292/292；`g3_material_check --strict` 25/25；`t30b` exit 0；`t30a --strict --no-network` openP0/P1=0。新指纹：云端 **211,842 B / `9d895eb2…88e8`**；落地页 **35,924 B / `ae76688f…d349`**；Harness 816,295 B / `48b9153d…5baf` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。详见 `design/t-87-cloud-harness-shell.md`。
- T-88 wave-44 追加：云端右侧工作台 + 界面收敛——用户指出云端缺少离线 Harness 的右侧工作台，要求「工具有用不花哨，界面简洁又美观」。`web/template.html` 新增 `#workbench`（`#btnWbToggle` + `#wbBadge`、三页签 证据/轨迹/产物 + 计数 + 空态提示），`#sourcesList`、`#streamLog`/`#unresolvedGaps`、`#exportFiles` 收进工作台；中心流式区保留进度摘要、证据入口卡、模型建议、人工闸门、导出操作；顶栏合并为 `CLOUD · HARNESS · 云端增强（P1）` 单一徽标，匿名 chip 移至侧栏页脚。`web/app.js` 新增工作台渲染/开关/计数/遮罩同步、页签方向键、导出后自动打开产物、等待闸门时工作台徽标显示待处理阻断数；`web/styles.css` 追加 `T-88 wave-44 · Cloud workbench` 与窄中心容器查询。`cloud_ui_smoke` 增至 **46/46**（`cloud-workbench-tabs-toggle`、`cloud-workbench-live-counts`，导出断言含自动打开产物页签）；`t29b-web-build` 1/1；Node 292/292；`g3_material_check --strict` 25/25；`t30b` exit 0；`t30a --strict --no-network` openP0/P1=0。新指纹：云端 **226,246 B / `831d7931…76a2`**；落地页 **35,924 B / `d9261120…cf89`**；Harness 816,295 B / `48b9153d…5baf` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。详见 `design/t-88-cloud-workbench.md`。

## 10. T-36 统一离线入口（2026-12-21，修复 /study-agent.html 仍为浅色旧版）

- 问题：云端「打开离线演示（无需联网/Key）」与落地页离线入口均指向 `/study-agent.html`，而服务器该路径仍为 legacy 浅色单文件（699,675 B），用户从这些入口进入会看到旧界面。
- 修复：服务器将 `/opt/caddy/config/study-agent/study-agent.html` 备份为 `study-agent.html.legacy-bak-20261221T000434Z` 后，替换为 Harness 构建（770,131 B / `5c4d281e…5d80`）；`/harness`、`/study-agent-harness.html`、`/study-agent.html` 与 `/study-agent/*` 现在全部提供同一暗色 Harness 工作台。
- 仓库内 legacy `release/study-agent.html` 仍保持 699,675 B / `39c4d3fc…13ba` 逐字节不变（供既有回归与兼容附件使用），不对外提供。
- 落地页同步更新：主离线体积/哈希改为 Harness 770,131 B / `5c4d281e…5d80`，并在构建体积卡注明 legacy 兼容附件 699,675 B / `39c4d3fc…13ba` 仅用于回归测试；`g3_material_check`、`t30a-materials`、提交清单与验收记录同步更新。

## 11. T-52 静态 HTML `Cache-Control: no-cache`（2026-12-21）

- 问题：Study Agent 站点块此前未设置 `Cache-Control`，浏览器可对 `/study-agent.html` 等单文件 HTML 采用启发式缓存；用户浏览器若仍持有 T-36 之前的 legacy 浅色页缓存，刷新时可能继续显示旧界面（服务端实际已是暗色 Harness，curl 实测 `b8215808…c385`）。
- 改动（`/opt/caddy/Caddyfile`，先备份 `Caddyfile.bak-20261221T*`，`caddy validate` 通过后 `caddy reload`）：
  - 在 `study.47.114.38.125.sslip.io` 站点块新增 `@static not path /api/*` 与 `header @static Cache-Control "no-cache, must-revalidate"`；
  - 在 IP 备用路径 `handle_path /study-agent/*` 内新增 `header Cache-Control "no-cache, must-revalidate"`；
  - `/api/*` 保持服务端自身 `Cache-Control: no-store`（不重复叠加）。
- 验证（2026-12-21）：`GET /`、`/harness`、`/study-agent.html`、`/cloud` 均返回 `Cache-Control: no-cache, must-revalidate`；带 `If-None-Match` 重校验返回 **304 Not Modified**；`/api/healthz` 仅返回 `no-store`；`http://47.114.38.125/study-agent/` 返回 779,082 B 同一 Harness 文件；四个入口内容哈希与 T-51 部署一致（`/` `abc17fea…428c`、`/harness` 与 `/study-agent.html` `b8215808…c385`、`/cloud` `8f3eb01c…d2f3`）。
- 说明：此后每次部署新 HTML，浏览器重新校验即可拿到最新构建，不再出现“服务端已更新但浏览器显示旧版”的情况。

## 12. T-89 wave-45 待部署记录（2026-12-21，阻塞）

- T-89 同分支红队补修：云端工作台/侧栏移动抽屉焦点与 inert（P1-1/P1-2）、Key 弹窗「检查配置状态」只读 `features.llmConfigured` 不发送不保存输入（P2）；`cloud_ui_smoke` 66/66。
- 本地构建指纹：云端 253,013 B / `282e160588a5703c4232489a9faa112b34509fe1c32f6a51411f50f557b5224b`；Harness 817,164 B / `6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12`；落地页 35,924 B / `f00b948fcfc83de7565654d4b4ec2e05cdf6497d15930c126308be8eae236be0`；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba` 逐字节不变。
- 沙箱无 GitHub 认证与 SSH 凭据（`ssh root@47.114.38.125` 22 端口连接超时），未执行 push / PR / 合并 / 部署；线上仍为 T-88，未做 curl 验证。
- 待有凭据后执行（由负责人或授权环境）：备份 `*.bak-<STAMP>` → scp 落地页到 `/opt/caddy/config/study-agent/index.html`、Harness 到 `/opt/caddy/config/study-agent/study-agent-harness.html` 并 cp 为 `study-agent.html`、云端到 `/opt/study-agent/release/study-agent-cloud.html` → `systemctl restart study-agent-cloud` → curl `/`、`/harness`、`/study-agent.html`、`/cloud`、`/api/healthz` 比对字节与 SHA；失败则从 `.bak-<STAMP>` 回滚。

## 13. T-90 P1 前置修复（C-01/C-02）待部署记录（2026-12-21，阻塞）

- 分支 `fix/t-89-p1-layout`（基线 `297d918`）：只修布局与相关焦点/键盘回归，不改 T-90 证据交叉功能。
- C-01：1024–1199 工作台改为 `position:fixed` 覆盖式抽屉（不改主区栅格；打开时 `#center`/`#sidebar` `inert` + `aria-hidden`，焦点移入 `#btnWbClose`、Tab 陷阱、Esc/关闭/遮罩返回 `#btnWbToggle`）；≤1199 隐藏顶栏环境徽标给标题让位；≥1200 保持三栏。实测 1024×768：主区 780px 不变、工作台 360px 覆盖、标题 274.22px（修复前 0）、顶栏溢出 0（修复前 292）、闸门 340/340/692（修复前 166/166/344）；1199×768：标题 449.22、闸门 427.5/427.5；1440×900：侧栏/主区/工作台 244/848/348、标题 105.78、闸门 374/374/760。
- C-02：≤480 移动端紧凑布局（单行顶栏 53px、流程轨折叠为 8 段进度条 44.6px、Composer 175.1px 并保留隐私入口按钮）；320×640 等待闸门 `#main` 可见高度 367px（修复前 0）、闸门卡与决定按钮可见、触控目标 ≥40px、横向溢出 0。
- 截图（本地 Chrome/CDP + fixture，非真人测试）：`private/t90-p1/before/`（`gate-320x640.png`、`gate-wb-open-1024x768.png`、`gate-wb-open-1440x900.png` 等 T-90 基线）；`private/t90-p1/after/`（修复后同名截图）。
- 本地构建指纹（待部署；部署后以 curl 实测为准）：落地页 `site/index.html` **35,924 B / `78e6de8c0094cfa28d41c52103338616cef9e742377e7a78a570de7ab2dd2d8f`**（短 `78e6de8c…2d8f`）；Harness `release/study-agent-harness.html` **817,164 B / `6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12`**（未变）；云端 `release/study-agent-cloud.html` **256,633 B / `fe24cacc8d7aaad727e434b0549674752457f4575daa28c318ef71e79721ac22`**（短 `fe24cacc…ac22`）；legacy `release/study-agent.html` 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 门禁：`cloud_ui_smoke` **72/72**、`harness-ui-selftest` **145/145**、`g3_material_check --strict` **25/25**、`t30a --strict --no-network` openP0/P1=0、Node **292/292**、`check`/`privacy` 0 命中、`t30b` exit 0。
- 部署状态：SSH 22 端口连接超时仍阻塞，未执行备份/上传/重启/线上 curl；线上仍为 T-88（落地页 35,924 B / `d9261120…cf89`、Harness 816,295 B / `48b9153d…5baf`、云端 226,246 B / `831d7931…76a2`）。

## 14. T-90 证据↔主张交叉定位实现待部署记录（2026-12-21，阻塞）

- 分支 `feat/t-90-evidence-crosslink`（基线含 #151 C-01/C-02 修复与 #153 红队预验）：实现证据卡「关联主张/复制引用」、主张「查看证据」→工作台证据页签定位/高亮/焦点/返回条、审稿/决定「查看主张/查看证据」、证据搜索 + 类别/相关度筛选 + 计数/无结果/重置、320 抽屉自动打开与 Esc/遮罩/关闭焦点返回；1024–1199 覆盖式工作台不回退 C-01、1440 保持三栏。
- AC-19 口径：DOI 搜索字段以 `DOI: <doi 值>` 参与匹配（仅真实值；缺失不匹配占位），`doi` 查询命中 2 张有 DOI 卡；`design/t-90-evidence-crosslink.md` §4.4.2 同步。
- 测试：红队 `tests/redteam/t90-crosslink.mjs` **100 项：98 通过 / 0 失败 / 2 信息项**（`cloud-mobile-320-c02-known`、`cloud-desktop-1024-c01-known`，P0/P1/P2 failed=0）；`cloud_ui_smoke` **79/79**；`tests/unit/t90-crosslink.test.js` 2/2；`t29b-web-build` 1/1；Node **294/294**；`harness-ui-selftest` 145/145；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`t30b` exit 0。
- 本地构建指纹（待部署）：落地页 `site/index.html` **35,924 B / `5c32a2836b13a5c5389b8e5f47a6192a10d73a2c257f0c3f01262042774dd5ad`**（短 `5c32a283…d5ad`，仅同步云端体积/哈希文案）；Harness **817,164 B / `6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12`**（未变）；云端 **292,476 B / `90ec097c560d9377f159332ee58007e629430158da76826e66b6c608b3f5af6e`**（短 `90ec097c…af6e`）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 截图：`private/t90-impl/screenshots/`（真实 Chrome/CDP + fixture：`cloud-1440-claim-jump.png`、`cloud-1440-copy-success.png`、`cloud-1440-copy-fail.png`、`cloud-320-claim-jump.png`、`cloud-320-evidence-back-claim.png`、`cloud-1024-claim-jump.png`；未提交仓库）。
- 部署状态：SSH 22 端口仍超时阻塞，未执行备份/上传/重启/线上 curl；线上仍为 T-88。

## 15. T-91 工作台工具化（调宽/页签键盘）待部署记录（2026-12-21，阻塞）

- 分支 `feat/t-91-workbench-tools`（基线 `3f0a744`）：桌面工作台调宽手柄 `#wbResizer`（300–560，默认 348，步进 16 / Shift 48，Home/End/Enter/Space/双击复位，指针拖拽；`role=separator` + `aria-valuenow/min/max/valuetext`；仅内存，刷新复位，关闭重开保留；仅 ≥1200 且工作台打开时显示）；页签键盘 ArrowLeft/Right 环绕 + Home/End + roving tabindex + `aria-selected`/面板同步；1024–1199 覆盖式工作台与 ≤1023 抽屉不提供调宽；工作台列 `min(var(--wb-width,348px), calc(100vw - 664px))`（中心 ≥420）；中心容器 ≤735px 闸门单列（主张 → 审稿 → 决定），容器 ≤700px 隐藏顶栏环境徽标/预算条防标题归零；不改 T-90 交叉定位、不写 storage。
- 测试：`cloud_ui_smoke` **84/84**（新增 5 项 `cloud-t91-*`）；`harness-ui-selftest` **145/145**；`tests/unit/t29b-web-build.test.js` 1/1；`tests/redteam/t90-crosslink.mjs` 100 项：98 通过 / 0 失败 / 2 信息项；Node **294/294**；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`t30b` exit 0。
- 本地构建指纹（待部署）：落地页 `site/index.html` **35,924 B / `c80105d982430370290110594dc23ef5a1ac1405faff7fb502c9fa5703eb6189`**（短 `c80105d9…6189`，仅同步云端体积/哈希文案）；Harness **817,164 B / `6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12`**（未变）；云端 **298,846 B / `1506a473ba340606f9659703cfff796527bbc765be43e52c604007548dd61cff`**（短 `1506a473…1cff`）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 截图：`private/t91/shots/t91-resizer-max-1440x900.png`、`t91-narrow-gate-single-col-1440x900.png`、`t91-tabs-trace-1440x900.png`、`t91-resizer-hidden-1024x768.png`、`t91-resizer-hidden-320x640.png`（真实 Chrome/CDP + fixture；未提交仓库）。
- 部署状态：SSH 22 端口仍超时阻塞，未执行备份/上传/重启/线上 curl；线上仍为 T-88。

## 16. T-91 规格对齐（W-01…W-16 / AC-01…AC-28）待部署记录（2026-12-21，阻塞）

- 设计规格 `design/t-91-workbench-tools.md` 随设计 PR #156 合并（main `46dd31f`）；分支 `fix/t-91-spec-align` 修正云端差异：调宽线/焦点视觉、1200 有效最大 536 与 ARIA 同步、关闭态全部控件 `tabindex=-1`、页签切换滚动归零/点击聚焦、新运行复位页签与宽度并关闭工作台、三工作台空态标题/说明、徽标仅等待人工且有 blocker 时显示、副标题映射、toggle 可访问名/移除 title、opener 记录与可见性回焦、桌面 Esc 不关闭、闸门 DOM 顺序 主张→审稿→决定、reduced-motion `transition:none`。离线 Harness 未改，差距并入 T-93。
- 测试：`cloud_ui_smoke` **91/91**；`tests/unit/t29b-web-build.test.js` 1/1；`harness-ui-selftest` 145/145；`t90-crosslink.mjs` 98 通过/0 失败/2 信息项；Node 294/294；g3 25/25；t30a openP0/P1=0；t30b exit 0。
- 新指纹（待部署）：云端 **303,509 B / `a7ff40806cef2c2b6fc1cc6c17a5e9f4d2d5e274379cf69e44fa5382be0a13dc`**（短 `a7ff4080…13dc`）；落地页 **35,924 B / `628abee69a02def795264b458951b76733030f049b68e046a5598f826504941b`**（短 `628abee6…941b`，仅同步云端体积/哈希文案）；Harness 817,164 B / `6379f16e…ff12` 与 legacy 699,675 B / `39c4d3fc…13ba` 不变。
- 截图沿用 `private/t91/shots/`（T-91 调宽/窄中心/页签/响应式隐藏）；未新增截图二进制到仓库。
- 部署状态：SSH 22 端口仍超时阻塞，未部署；线上仍为 T-88。

## 17. T-92 导出与回放（待部署记录，2026-12-21）

- 设计规格 `design/t-92-export-replay.md` 随 #158 合并；实现分支 `feat/t-92-export-replay`：云端导出前确认/产物卡完整哈希/复制/预览（`textContent` + 200k 截断）/上次导出/失败重试/只读回放与定位；离线 Harness 仅在 `src/ui/harness.js` / `harness.css` 增强弹窗/回放/定位，不改 `src/ui/app.js` / `src/ui/template.html`。
- 测试：`cloud_ui_smoke` **101/101**；`tests/unit/t92-export-replay.test.js` 3/3；`harness-ui-selftest` 145/145；`t90-crosslink.mjs` 98 通过/0 失败/2 信息项；Node **297/297**；g3 25/25；t30a openP0/P1=0；t30b exit 0；check/privacy 0 命中。
- 新指纹（待部署）：落地页 **35,924 B / `ef6920dd4a744f2a700dd2370f62f458510a1527b5725f636672d4a68a9335ce`**（短 `ef6920dd…35ce`，仅同步云端/Harness 体积与哈希文案）；Harness **876,857 B / `7c8c660e68b6423d2d1104c04a4f5dfbccc8791103df458abfcb8fbc86d692be`**（短 `7c8c660e…92be`）；云端 **336,655 B / `27361e6d2369513da214fa4bda888c5580e9003f262e190f8a54fb57675a6a9f`**（短 `27361e6d…6a9f`）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 截图：`private/t92/shots/`（云端 6 张 + 离线 5 张；真实 Chrome/CDP + fixture；未入公开仓库）。部署状态：SSH 22 端口仍超时阻塞，未部署；线上仍为 T-88（旧指纹）。

## 18. T-93 离线 Harness 深度打磨（待部署记录，2026-12-21）

- 设计规格 `design/t-93-offline-harness.md` 随 #160 合并（main `148b5b0`）；实现分支 `feat/t-93-offline-harness`：仅改 `src/ui/harness.js` / `harness.css`（不改共享 `app.js`/`styles.css`/`template.html` 与 `src/harness/*`、`src/data/*`），覆盖 H-01～H-11 / D-01～D-07——离线调宽有效最大/ARIA 同步、1024–1199 覆盖式 360、默认页签 `evidence`、抽屉/覆盖式 inert+aria-hidden+Tab 陷阱+Esc/遮罩+360 宽、闸门容器 940/736/735 与 DOM 固定 claim→review→decision、证据搜索筛选/操作行/复制引用/查看证据/返回条/D-04、产物详情引用、回放双口径与 runSig 失效、空态/计数/320 触控/reduced-motion。
- 测试：`harness-ui-selftest` **178/178**（新增 33 项 `t93-*`）；`tests/unit/t93-offline-harness.test.js` 3/3；`cloud_ui_smoke` **101/101**；Node **300/300**；g3 25/25；t30a 20/21（openP0/P1=0，仅已知 P2）；t30b 2/2；check/privacy 0 命中；`t90-crosslink` 100 项 98 通过/0 失败/2 信息项。
- 新指纹（待部署）：落地页 **35,925 B / `423ef8a28780e2297969cd017ff7d57567d4fe4dee543f3747be5334daec9617`**（短 `423ef8a2…9617`，仅同步离线体积/哈希文案）；Harness **955,162 B / `928ad4ebfd362c5d24db1201ccd19b079e4daa75feade43b40064197798c105e`**（短 `928ad4eb…c105e`）；云端 **336,655 B / `27361e6d2369513da214fa4bda888c5580e9003f262e190f8a54fb57675a6a9f`**（短 `27361e6d…6a9f`，未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 截图：`private/t93/shots/`（10 张：空闲默认 evidence、1440 证据卡工具栏/空结果/跳转返回条/调宽 560 单列、1024 关闭两列+覆盖式、768 抽屉、320 关闭+抽屉证据触控；真实 Chrome/CDP + 内置演示；未入公开仓库）。部署状态：SSH 22 端口仍阻塞，未部署；线上仍为 T-88（旧指纹）。

## 19. T-92 P1/P2 收口（待部署记录，2026-12-21）

- 红队审计 `docs/qa/t-92-export-replay-audit.md` + `tests/redteam/t92-export-replay.mjs` 随 #162 合并（main `acb64b1`）；实现分支 `fix/t-92-p1-focus`：云端 `web/app.js` 导出成功后焦点回 `#btnCloudExport`（1024 覆盖式仍落 `#btnWbClose`）、失败后焦点回 `#btnExportRetry`（`role=alert` 重试）；`web/styles.css` 320 下 `#exportConfirmModal`/`#exportPreviewModal` `.modal-close` 40×40（离线导出弹窗沿用 T-93 40×40）；离线常驻产物页签跨导出回放徽标过期（R-T92-03）经 T-93 runSig/双口径复验通过。审计脚本同步 T-93 契约并补强焦点断言（未弱化）。
- 复跑：`tests/redteam/t92-export-replay.mjs` **115/115**（P0=0/P1=0/P2=0）；`cloud_ui_smoke` **101/101**（既有导出检查补 `focusId === 'btnCloudExport'`）；`harness-ui-selftest` **178/178**；Node **300/300**；g3 25/25；t30a 20/21（openP0/P1=0，仅已知 P2）；t30b 2/2；`t90` 100 项 98 通过/0 失败/2 信息；check/privacy 0 命中。
- 新指纹（待部署）：云端 **337,320 B / `86658198156343dd3be1701591ef532002aaf4e01b0dda5e162356ff556d94b5`**（短 `86658198…94b5`）；落地页 **35,925 B / `7e59f29a060eaf33409a198d88fed62422395b155a7c1ac3d3268c1d2c9002e7`**（短 `7e59f29a…02e7`，仅同步云端体积/哈希文案）；Harness **955,162 B / `928ad4ebfd362c5d24db1201ccd19b079e4daa75feade43b40064197798c105e`**（未变）；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。部署状态：SSH 仍阻塞，未部署；线上仍为 T-88（旧指纹）。

## 20. T-94 落地页产品缩影（待部署记录，2026-12-21）

- 设计规格 `design/t-94-landing-page.md` 随 #164 合并（main `7e16c6e`）；实现分支 `feat/t-94-landing-page` 仅改 `site/index.html`（不改 `release/`、`web/`、`src/`、`tests/` 以外产品代码）。
- 实现：首屏右侧替换为纯 HTML/CSS `aside.microcosm`（`aria-labelledby="microcosm-title"`；`Harness 产品缩影` + `静态示意 · 非本次运行状态`；窗口条 `study agent / HARNESS / LOCAL · 离线 / 等待人工闸门`；侧栏 6 Agent：编 Conductor、侦 Scout、设 Methodologist、析 Analyst、稿 Synthesizer、审 Reviewer；7 阶段轨 01 FRAME–07 FINALIZE + `HUMAN_GATE 人工闸门` 标记；闸门三栏 `01 / CLAIM 主张与证据` / `02 / REVIEW Reviewer 审稿发现` / `03 / DECISION 你的决定` 含「人工覆盖，不算系统通过」；工作台四页签 `产物 / 证据与主张 / 审稿闸门 / 运行轨迹` + `证据卡 6 张 · OpenAlex / Crossref` + 三产物与 `回放一致 · hash 校验`；`可核验`/`可复算`/`人工拍板` 标注；缩影内 0 交互/0 可聚焦/0 动画，非 `role=img` 非整体 `aria-hidden`）。
- 首屏与数据：主 CTA 改 `/study-agent.html`（次 CTA `/cloud`）；H1 `clamp(30px,4.5vw,58px)`；≥1024 两栏（copy+fine 左 / 缩影右），≤1023 单列（copy→缩影→fine）；新增 `.hero-fine`；真实数据区新增更新说明 `2026-12-21`、raw-facts 追加 `legacy 699,675 B · 自检 178/178 · 云端 UI 101/101 · Node 300/300`；构建体积卡更新为 Harness **955,162 B / `928ad4eb…c105e`**、云端 **337,320 B / `86658198…94b5`**、legacy **699,675 B / `39c4d3fc…13ba`**（来源 `docs/qa/g3-landing-deploy.md`，2026-12-21）；新增全宽「自动化测试计数」卡（`harness-ui-selftest 178/178`、`cloud_ui_smoke 101/101`、`Node 300/300`，含 `内部自动化；非真人测试、非读屏器人工走查、非合规认证；不代表用户可用。`）；保留全部 2026-12-20 真实运行记录与边界/隐私/G1 未签核/结构化 0/0 文案。
- 触控/静态/可访问性：`.brand`/`.top-links a` 最小高度 44px + 最小宽度 40px，`.links a` 40px，`.foot-links a` 40×40px，`.skip:focus` ≥40px；CSP 与原 1 个 `data:,` favicon 不变；无 `<script>/<img>/url()/@import/data:image/`、0 外部请求、0 console/page 错误；4 视口无横向溢出，对比度最低 4.77:1 / 0 违规，首 Tab `.skip` 可见 + `2px solid` 焦点环，reduced-motion 全 `0s/none`；缩影字号最小 10px、标注 11px/650、无内部横向滚动。
- 测试（T-94 分支/待最终 main 复跑）：`harness-ui-selftest` **178/178**；`cloud_ui_smoke` **101/101**；Node **300/300**；`g3_material_check --strict` **25/25**（新增锁定当前 `site/` 指纹）；`t30a --strict --no-network` **20/21**（`openP0=0/openP1=0/openP2=1`，仅已知 P2 `site-link-count-zero`，因按规格保留唯一 `data:,` favicon）；`t30b-site-chrome` **2/2**；`t90-crosslink` 100 项 98 通过/0 失败/2 信息；`check`/`privacy` 0 命中；`build_harness`/`build_cloud` 重建与两 release 逐字节一致（本轮未改 release）。
- 指纹（待部署）：落地页 **43,836 B / `f583e7e9ac8d1da706efe5fc8d7e235d6aa64f5e79d76168b2abf784c4ae4212`**（短 `f583e7e9…4212`）；Harness **955,162 B / `928ad4ebfd362c5d24db1201ccd19b079e4daa75feade43b40064197798c105e`**（未变）；云端 **337,320 B / `86658198156343dd3be1701591ef532002aaf4e01b0dda5e162356ff556d94b5`**（未变）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变）。
- 截图：`private/t94/shots/`（8 张真实 PNG：4 视口首屏 + 整页；真实 Chrome/CDP + 本地静态服务；未入公开仓库）。320×640 说明：320 缩影实测高约 519px（设计预算 255px 无法容纳全部逐字文案 + 字号 ≥10px/行高 ≥1.35），四部分完整可见于整页但 320×640 首屏仅显示缩影上半；1440/1024/768 缩影整块在首屏内（444.7/521.7/413.2px；bottom 551.7/628.7/776）。
- 部署状态：SSH 仍阻塞，未部署；线上仍为 T-88（旧指纹）。部署后必须 curl 复核 `/` = 新落地页、`/study-agent.html` = Harness 955,162 B / `928ad4eb…c105e`、`/cloud` = 337,320 B / `86658198…94b5`。
- 截图指纹（本地 `private/t94/shots/`，未入公开仓库）：`landing-1440x900-first.png` 170,915 B / `7bff7971…cce`；`landing-1440x900-full.png` 823,542 B / `e68d9586…e5c`；`landing-1024x768-first.png` 136,645 B / `1cdcb884…80a`；`landing-1024x768-full.png` 794,190 B / `956778e6…867`；`landing-768x1024-first.png` 130,718 B / `0ec7cb5c…413`；`landing-768x1024-full.png` 774,182 B / `0894c5a0…a48`；`landing-320x640-first.png` 77,768 B / `5237c965…373`；`landing-320x640-full.png` 750,146 B / `04fcb5c2…ba5`。

> 注（T-95 规格对齐后）：本节 T-94 基线中的云端 337,320 B / `86658198…94b5`、Harness 955,162 B / `928ad4eb…c105e`、落地页 43,836 B / `f583e7e9…4212` 为历史记录，不回改；当前指纹以 §21 为准。

## 21. T-95 全状态视觉与文案收口与规格对齐（待部署记录，2026-12-21）

- 设计规格补入：#167 合并 `design/t-95-state-copy.md`（patch sha256 `4f8b6e03ed09ae97b1cd7df27b45f116240e52e1a878fa22748f63ac384ec1a0`，仅新增 625 行；main `6cf552d`）；实现分支 `feat/t-95-spec-align` 基于 `6cf552d`。
- D-18 落地页中文化（已执行）：缩影阶段 `01 界定问题 … 人工闸门 … 07 定稿与导出`、列头 `01 主张与证据 / 02 审稿发现 / 03 你的决定`、窗口条「等待人工」，320 单张闸门卡含「人工闸门 · 3 项阻断待你决定 / 接受修改 · 手动改写 · 写理由覆盖 / 人工覆盖，不算系统通过 / 人工拍板」；亮点标签与正文去除 `EVIDENCE GATE / HUMAN GATE / DUAL TRACK`、`suggestedClaims / reviewNotes / unknown / blocker / accept_fix / done / FINALIZE / P1`；raw-facts 改中文 token（`0 未知引用`、`3 条阻断项`）；320 缩影 bottom **632.7px ≤640**（高 303.4px）；落地页焦点实色 `#18181B`、`p.src` 断行；同步 `g3_material_check`（25/25）、`t30a`（20/21，openP0/P1=0，仅已知 P2 `site-link-count-zero`）、`t90`/`t92` 指纹与文案。
- S-01 互斥 / S-02 枚举 / S-03 状态词：云端统一主状态词 `加载中 / 待运行 / 连接中… / 运行中 / 等待人工 / 已完成 / 失败 / 已降级`；等待人工顶栏 `等待人工 · N 项待处理`、阶段 chip `阶段：审稿（6/7）· 人工闸门`、阶段读数 `阶段 6/7 · 审稿 · 等待人工`、`gateSummary = N 项阻断待处理`；失败主 chip `失败`、阶段/最新事件 `运行失败：未检索到可核验来源`、步骤 `失败 / 未运行`；展示暂停保持主状态 `运行中`（`pauseNote=已暂停展示，服务端仍在运行`）；阶段名统一 `界定问题 / 证据侦察 / 研究设计 / 数据分析 / 证据链草稿 / 审稿 / 人工闸门 / 定稿与导出`；事件改 `第 N 条 · 中文事件名 · 中文阶段 · 时间`；重连横幅「已收到至第 N 条」；侧栏协调/审稿 Agent 等待人工文案统一；页签/命令面板同名（`证据与主张` / `运行轨迹`）；移除 `云端增强（P1）` 与入口 `CLOUD HARNESS · P1`。离线通过 `harness.js` 覆盖层同步（不改 legacy）：状态 chip `等待人工 · N 项待处理 / 可定稿 / 已完成 / 失败`；阶段读数 `阶段 n/7 · <阶段名> · 状态`（idle `阶段 0/7 · 待运行`）；`#progressText = n / 7 完成 · 等待人工`；列头、轨迹空态「按序号追加」、欢迎 `离线可运行`、范围守卫去 `P1`。
- S-04 加载 / S-05 标题 / S-06 320 / S-07 对比度焦点：云端入口会话加载 `#entryView aria-busy=true`、顶栏 `加载中`、key chip `读取中…`、额度/预算 `…读取中…`、主按钮 `加载中…` 禁用，完成后清除并恢复真实值；创建运行 `#workspaceView aria-busy=true`、顶栏 `连接中…`、`#latestEvent=连接中…`、按钮 `创建中…` 禁用、`composerHint=正在创建运行并连接…`，首个事件/快照后清除；`#runMeta` 可见 `运行于 <时间> · <主状态>`、`title` 含完整 run id / 创建时间 / 中文来源 / 状态；`#cloudTitle / #stageNow / #latestEvent / #composerQuota / #gateRail / .a-meta / .gate-claim-summary-text` 补 `title` 全文；离线 `#progressText` 不再被压成 1px（320 实测 cw=sw=109），320 Composer 紧凑（gate 高度 109px，stream 282px ≥280），欢迎两入口首屏可见；云端/离线 `#cloudQuestion` 与全局 `:focus-visible` 实色 `#18181B` 2px；禁用文字 `#52525B`；reduced-motion 保持。
- 未完成 / 后续归属（如实列明）：AC-12 主界面 `ev-*/clm-*/fnd-*` 序数化待 T-96（数据属性/导出/契约不变）；AC-30 云端/离线 320 全量触控 ≥40 目标（本轮保持既有代表项）待 T-96；AC-26 降级/失败卡首次 `#announcer` 播报去重与入口降级卡焦点细节待 T-96；AC-23 全量截断扫描（含云端长证据标题/详情列表）与 320 云端闸门卡首屏上移待 T-96；规格 §6.3 云端 320 三卡折叠未改（保持现状）。
- 测试（对齐分支/待最终 main 复跑）：`harness-ui-selftest` **180/180**；`cloud_ui_smoke` **103/103**（T-95 两项按规格更新，既有文案断言同步，未删弱）；Node **300/300**；`g3_material_check --strict` **25/25**；`t30a --strict --no-network` **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；`t30b-site-chrome` **2/2**；`t90-crosslink` 100 项 98 通过 / 0 失败 / 2 信息；`t92-export-replay` 115/115；`check` / `privacy` 0 命中。
- 指纹（待部署，最终）：Harness **965,183 B / `545478efd6809c1f8583e08ea05c4226c342253915ebd8c425fcf863b58861a9`**（短 `545478ef…61a9`）；云端 **358,060 B / `adb2738aeaf9559190955aad890cba945daec70fab1bbc113750969b70b3b434`**（短 `adb2738a…b434`）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变）；落地页 **43,824 B / `2cdb9fd39c15dada73a630553180a431f61b57e4b69256d20fa865046a764d31`**（短 `2cdb9fd3…4d31`）。T-94 记录中云端 337,320 B / `86658198…94b5`、Harness 955,162 B / `928ad4eb…c105e`、落地页 43,836 B / `f583e7e9…4212` 为当时基线，不回改；当前以上述为准。
- 截图：`private/t95/shots/`（19 张，真实 Chrome/CDP：云端等待人工/失败态 + 6 张 T-92 导出回放回归；离线 1440 欢迎/闸门与 320 闸门；落地页 4 视口 first+full；T-95 规格对齐后已重拍；未入公开仓库）。
- 部署状态：SSH 仍阻塞，未部署；线上仍为 T-88。部署后需 curl 复核：`/` = 43,824 B / `2cdb9fd3…4d31`；`/study-agent.html` 与 `/harness` = 965,183 B / `545478ef…61a9`；`/cloud` = 358,060 B / `adb2738a…b434`。
- 遗留风险：未做真人测试、读屏器人工走查、真机触屏；G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 0/0；`t30a` 已知 P2 `site-link-count-zero`；AC-12/AC-23/AC-26/AC-30 与云端 320 闸门卡位置待后续任务。

## T-96 无障碍与性能收尾（2026-12-21）

- 设计规格：`design/t-96-a11y-perf.md`（PR #169，563 行规格；A-01～A-19 / AC-01～AC-48）。
- 实现（分支 `feat/t-96-a11y-perf`）：云端 `web/app.js` / `web/template.html` / `web/styles.css`、离线 Harness `src/ui/harness.js` / `src/ui/harness.css`、落地页 `site/index.html`（CSS 压缩与当前指纹/计数同步）、新增只读 `scripts/perf_budget.mjs` 与 `tests/unit/t96-a11y-perf.test.js`；`src/ui/app.js` / `src/ui/styles.css` / `src/ui/template.html` 未改动，legacy 逐字节不变。
- A-01～A-19 结果：A-01 落地页 `:focus-visible` 实色 `#18181b`（T-95 对齐已落地；实测 Tab 停靠点 0 违规、焦点环对比度 17.72:1）；A-02 离线扫描不再自开工作台（`t93EnsureClaimMapScanned` 扫描后关闭覆盖层并清空 `body`/`#center` 状态；1024/768/320 决定后与导出关闭回焦测试通过）；A-03 命令面板 Esc 回焦排除 `body`，回 `#btnHarnessCmd`；A-04 云端 Key 弹窗 `#app inert+aria-hidden` 已补并测试；A-05 离线侧栏抽屉 `#center inert+aria-hidden`（在 app 收起前同步解除，避免回焦落 `body`）；A-06 离线完成态绿色文字加深 `#0B5E58`（done 对比度 0 违规）；A-07 离线浅底 alpha 全部 ≤0.08（离线审计 0 个 >8%，排除遮罩层）；A-08 320/768 触控目标 ≥40px（云端/离线审计 `lt40=0`，新增 selftest/cloud smoke 断言）；A-09 离线命令面板新增 `#hpStatus role=status aria-live=polite`；A-10 云端 320 `#cloudStatus` 改 sr-only 保留可访问状态；A-11 云端失败/降级 `#announcer` 单次播报，上游次级降级不抢焦点；A-12 抽屉/弹窗开关播报（云端/离线，单次、不替代焦点）；A-13 云端 skip-link 移焦 `#main`（`tabindex="-1"`）；A-14 离线页签方向键以焦点页签为基准；A-15 可访问名与播报中 `clm-*/fnd-*/ev-*` 序数化（数据属性与 DOM id 保留）；A-16 落地页 40–43px 触控未提升至 44（P2 可选，如实保留）；A-17 CSS 卫生：`web/styles.css` 与 `harness.css` 注释清零、`:root` 由 2 合并为 1（均）、裸 `outline:none` 清零（0/0）、云端清理 57 个死选择器候选；重复/覆盖与 `!important` 有下降但未达到设计稿 aspirational 数值目标（本脚本口径：web dup 466 / overridden 759 / important 23；harness dup 492 / overridden 675 / important 26；2026-12-21 实测；设计 analyzer 口径数值更高，见下）；A-18 体积硬预算通过且构建确定性通过（`perf_budget.mjs`），设计稿清理目标 cloud ≤340,000 B / harness ≤950,000 B 未完全达到；A-19 云端入口初始焦点落 `#main`，首次 Tab 进入主内容首控件。
- 门禁（本机提交前复跑）：`harness-ui-selftest` **205/205**；`cloud_ui_smoke` **110/110**；Node **302/302**；`g3_material_check` **25/25**；`t30a --no-network` **20/21**（`openP0=0/openP1=0/openP2=1`，仅已知 `site-link-count-zero`）；`t30b-site-chrome` **2/2**；`t90-crosslink` 100 项 98 通过 / 0 失败 / 2 信息；`t92-export-replay` **115/115**；`check`/`privacy` 0 命中。
- 指纹（最终，未部署）：Harness **954,598 B / `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2`**（短 `2958492b…40c2`，gzip9 219,160）；云端 **344,573 B / `a7202c777c797c0d820ebb195d79621eebdf1b1b52b74bfe798b04e0f8f93f06`**（短 `a7202c77…3f06`，gzip9 79,217）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变）；落地页 **42,619 B / `74bedeaa48f24d025a5948a8a4675f1ba3131ef1c0a3862af461818b4a07a67c`**（短 `74bedeaa…a67c`，gzip9 11,884；2026-12-21 实测）。
- 证据：设计走查脚本复跑于 `private/t-96-impl/scripts/manifests/`（154 张重拍截图未入库；云端/离线 320/768 `lt40=0`、对比度 0 违规、浅底 0 个 >8%；`src/ui/styles.css` 未改）；`docs/qa/g3-landing-deploy.md` 历史 T-94/T-95 指纹不回改。
- 遗留风险：AC-39 重复/覆盖与 `!important` 严格目标未全部达到；A-16 44px 推荐触控值未统一；未做读屏器人工走查、真机触屏、跨浏览器；`cloud_ui_smoke` 计数增加至 110；未部署（SSH 仍阻塞）。

## 22. T-97 发布审计（收尾波，2026-12-21）

- 基线 main `9457c56`；新增 `docs/qa/t-97-release-audit.md` 与只读/可复跑 `scripts/deploy_release.mjs`（默认 dry-run；`--execute` 才触碰服务器；不改 Caddy/密钥）；未改产品代码/release/site/legacy。
- 门禁：`harness-ui-selftest` **205/205**；`cloud_ui_smoke` **110/110**；Node **302/302**；`g3_material_check --strict` **25/25**；`t30a --strict --no-network` **20/21**（`openP0=0/openP1=0/openP2=1` 已知 `site-link-count-zero`）；`check`/`privacy` 0 命中；`t30b-site-chrome` **2/2**；`perf_budget` ok true；`t90-crosslink` **98/0/2**；`t92-export-replay` **115/115**。
- 构建确定性：cloud/harness/legacy 各两次临时构建 sha 一致且与 `release/` 逐字节一致；legacy 699,675 B / `39c4d3fc…13ba` 不变。
- 四份当前指纹（未部署，与 T-96 最终一致）：Harness **954,598 B / `2958492b…40c2`**；云端 **344,573 B / `a7202c77…3f06`**；legacy **699,675 B / `39c4d3fc…13ba`**；落地页 **42,619 B / `74bedeaa…a67c`**。
- 截图归档：本地 `private/t-97/archive/` 50 张真实 PNG（T-90～T-96；含 `index.json`/`INDEX.md` 来源索引；T-89 本环境/共享盘无 PNG，如实记 0 张未伪造；未入库）。
- 部署尝试：`ssh -o BatchMode=yes -o ConnectTimeout=8 root@47.114.38.125` → **`ssh: connect to host 47.114.38.125 port 22: Connection timed out`（exit 255）**；`node scripts/deploy_release.mjs --execute` → SSH 前置失败 exit 2；未执行备份/上传/重启/线上校验，未改 Caddy/密钥。只读线上探测仍为 T-88（`/` 35,924 `d9261120…cf89`；`/harness` 与 `/study-agent.html` 816,295 `48b9153d…5baf`；`/cloud` 226,246 `831d7931…76a2`）。
- 连续无新增 P0/P1：T-92（115/115）、T-93（178/178 + 101/101）、T-95（180/180 + 103/103）、T-96（205/205 + 110/110）、T-97（本轮）均 P0/P1=0；T-89 基线 2 项 P1 已在 T-89/T-90 关闭。遗留 P2 记录于 `docs/qa/t-97-release-audit.md` §7；部署已在具备 SSH 凭据环境完成（见 §23）。

## 23. T-97 发布终审部署验收（2026-12-21）

- 部署命令：`node scripts/deploy_release.mjs --execute`（本地四份指纹校验通过；远端备份 `*.bak-20261221T143932Z`；`BACKUP_OK:20261221T143932Z`、`APPLY_OK`；`study-agent-cloud` active running，`llmConfigured:true`）。
- 部署后 curl 实测（2026-12-21 22:40 CST）：

| 路径 | 状态 | 字节 | sha256 | 结果 |
|---|---|---:|---|---|
| `/` | 200 | 42,619 | `74bedeaa48f24d025a5948a8a4675f1ba3131ef1c0a3862af461818b4a07a67c` | 与仓库一致 |
| `/harness` | 200 | 954,598 | `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2` | 与仓库一致 |
| `/study-agent-harness.html` | 200 | 954,598 | `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2` | 与仓库一致 |
| `/study-agent.html` | 200 | 954,598 | `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2` | 与仓库一致（新 Harness，非 legacy） |
| `/cloud` | 200 | 344,573 | `a7202c777c797c0d820ebb195d79621eebdf1b1b52b74bfe798b04e0f8f93f06` | 与仓库一致 |
| `/api/healthz` | 200 | — | — | 正常 |
| `/server/app.js` | 404 | — | — | 不暴露源码 |

- 瞬态与修复：重启后脚本立即并发校验，`/cloud` 首次 502（服务尚未监听完成），约 1–2 秒后恢复 200；`scripts/deploy_release.mjs` 校验已改为逐 URL 重试约 15s，避免误报。未回滚、未改 Caddy/密钥。
- 本地复核：`harness-ui-selftest` 205/205、`cloud_ui_smoke` 110/110、Node 302/302、`g3_material_check --strict` 25/25、`t30a --strict --no-network` openP0/P1=0、`check` 0 problems、`privacy_scan` 0 findings、`t30b` exit 0、`perf_budget` ok。
- 遗留（非阻断）：`t30a` P2 `site-link-count-zero`（favicon `data:,`）；未做真人/读屏器/真机/跨浏览器验收；G1 Gate 未签核。

## 24. T-98 视觉语言 v3（去 AI 味，待部署记录，2026-12-21）

- 基线 main `1a4a6b9`（T-97 部署记录）；分支 `feat/t-98-visual-v3`；设计规格 `design/t-98-visual-language.md`（并行产出）。
- 改动范围：云端 `web/template.html` / `web/styles.css` / `web/app.js`、离线 `src/ui/harness.css`（仅覆盖层）、落地页 `site/index.html`；`src/ui/app.js` / `src/ui/styles.css` / `src/ui/template.html` 与 legacy `release/study-agent.html` 逐字节未改（699,675 B / `39c4d3fc…13ba`）。
- 视觉 v3：入口页改为左对齐工作台起始面板（标题 22px/600、正文 13px、辅助 12px、行高 1.45、单主 CTA、去成排 pill/装饰圆点/大留白）；全站 system-ui / Inter / PingFang SC、数字/哈希/seq `tabular-nums`；按钮主黑底白字/次白底 1px 边/ghost 无底、桌面 32/36 与触屏 ≥40、hover `#F4F4F5`、focus 2px `#18181B`、disabled `#F4F4F5`+`#6B6B76`；卡片 1px `#E4E4E7`、圆角 6/8/10、清除全部渐变/彩色阴影/玻璃拟态；图标统一 16px 线性 1.5 stroke `currentColor`；320/768/1024/1440 无横向溢出与 `prefers-reduced-motion` 保留。
- 测试新增：`tests/unit/t98-visual-language.test.js`（静态契约 2 项：无渐变/无阴影/无玻璃拟态/圆角≤10、字体/字号/按钮/入口/无 emoji/16px 图标/共享层未改）；离线 `harness-ui-selftest` 每个视口新增 `visual-v3` 计算样式断言（205→215）；云端 `cloud_ui_smoke` 新增 3 项 T-98 入口/工作台计算样式断言（110→113）；`t30b-site-chrome` 增至 4 视口（补 1024×768）并新增 `site-visual-v3` 计算样式与 reduced-motion 断言（2→3）。
- 门禁（本机 2026-12-21 复跑）：`harness-ui-selftest` **215/215**；`cloud_ui_smoke` **113/113**；Node **304/304**；`g3_material_check --strict` **25/25**；`t30a --strict --no-network` **20/21**（`openP0=0/openP1=0/openP2=1`，仅已知 `site-link-count-zero`）；`check`/`privacy` 0 命中；`t30b-site-chrome` **3/3**；`perf_budget` ok true；`t90-crosslink` **100 项 98 通过 / 0 失败 / 2 信息**；`t92-export-replay` **115/115**；`t89-baseline-audit` **60/60**；`t97-final-audit` ok true（P0/P1 失败 0）。
- 四份当前指纹（未部署，2026-12-21 实测）：Harness **956,173 B / `dc82ff88eef8f68d389593da459a3b9c9adbbc2c4aade679a64f90c0e588c69c`**（短 `dc82ff88…c69c`，gzip9 218,928）；云端 **342,288 B / `0cea45c56421a4325f3b23daec969f10503319e06c61455bdb0579416c1930eb`**（短 `0cea45c5…30eb`，gzip9 79,439）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变，gzip9 162,244）；落地页 **33,048 B / `b2ac05c92b5638075f4456fe7b0c8295110bd285ac7671892d4c16f1f36c81af`**（短 `b2ac05c9…81af`，gzip9 9,828）。
- CSS 卫生记录（本脚本口径：web dup 595 / overridden 1006 / important 23；harness dup 607 / overridden 880 / important 26；2026-12-21 实测；v3 覆盖层较 T-96 增加，硬上限见 `perf_budget.mjs` LIMITS；字节/gzip 硬预算未放宽，cloud gzip9 79,439 ≤ 79,449）。
- 截图（本地，不入库）：`private/t-98/shots/`（真实 Chrome/CDP；三端关键视图 1440/1024/768/320）。
- 部署状态：本任务不部署；线上保持 T-97 部署的 T-96 候选；T-98 候选由负责人在部署窗口执行 `node scripts/deploy_release.mjs --execute` 后按 §4.2 新值 curl 复核。
- 遗留风险：v3 覆盖层使 CSS 卫生计数高于 T-96 基线（硬字节/gzip 预算仍通过，gzip 余量 10 B 很紧）；未做真人测试/读屏器人工走查/真机触屏/跨浏览器；G1 Gate 未签核；`t30a` 已知 P2 `site-link-count-zero`；未部署。

## 25. T-98.1 视觉复核修复（P0/P1/P2 小范围打磨，待部署记录，2026-12-22）

- 基线 main `3e3c532`（设计规格 #176 已合并；复核记录 #177）；分支 `feat/t-98-1-polish`；复核依据 `design/t-98-implementation-review.md`。
- P0 修复：① 落地页 `.hero-grid` 单列断点 900→1100，≥1101 右列 500px、`align-items:center`；`.mc-agents li` 改为 2 行网格（中文名不换行、英文名第二行省略），`.microcosm` 容器查询使 `.mc-gate` 在 <460px 2 列、<300px 单列；② 离线 320 欢迎补 `@media (max-width:560px){.welcome-entries{grid-template-columns:1fr}}`、`.we-label{flex:0 0 auto}` 不再截断；≤420 顶栏 `flex-wrap:nowrap`、隐藏工作台文字与环境名，实测单行 45px（≤56）。
- P1 修复：① 三端覆盖层全部 `font-weight:700/800/bold` 统一为 600；全部 `<12px` 字号统一为 12px（仅保留状态点/角标尺寸例外）；② 云端入口标题行内联真实 `#quotaRuns/#quotaTokens`（顶栏移除 `.quota-line`），≤1024 可见，320 进度条 `display:block`（28×4）可见；③ 三端触控媒体查询由 `max-width:1023px` 调整为 `max-width:1024px`（布局 1023 规则保持），落地页补 `.skip/.btn/.nav-link/.ext/.brand/.links a/.foot a` ≥40px。
- P2 已做：muted `#71717A`、禁用边框 `#E4E4E7`、弹窗圆角统一 10、去掉按下 `translateY(1px)`/`inset` 阴影、图标 `.ico` 统一 16px、落地页 `h2` 20px；按钮圆角保留 6px 并回写 `design/t-98-visual-language.md`（不再改 8px）。P2 未做：顶栏移除 `CLOUD · HARNESS` 环境名（既有测试 T-87/顶层几何锁定其可见，留待后续统一清理，不阻断）。
- 体积/余量：未上调任何预算；通过顶层与媒体查询内被覆盖声明清理、重复触控块合并、逗号空白压缩、死选择器清理，cloud 原始 342,288→326,875 B，gzip9 79,439→77,420 B；上限保持 348,170 / 79,449，gzip 余量 **2,029 B（≥2KB）**。后续波次预算方案：硬上限不变；每波新增 CSS 必须同步清理等量以上旧声明并保持 cloud gzip9 ≤77,449（余量 ≥2,000 B；当前 77,420），超过则先写决策卡，不得直接调高 LIMITS。
- 测试新增/强化：`harness-ui-selftest` 215→217（1024 触控 2 项，另有每视口 heavy/入口列/主入口标题不截断/320 顶栏 ≤56 断言）；`cloud_ui_smoke` 113→114（新增 `cloud-t98-touch-1024`，并补 heavy=0、入口配额可见、320 进度条可见断言）；`t30b-site-chrome` 仍在 3 项内新增 hero 列数/Agent 名不换行/h2/1024 触控断言；`tests/unit/t98-visual-language.test.js` 增加字重/最小字号/1100 断点/窄容器栅格/≤560 单列/≤420 顶栏/1024 触控/配额内联等静态锁。
- 门禁（本机 2026-12-22 复测，待最终 main 复跑）：`harness-ui-selftest` **217/217**；`cloud_ui_smoke` **114/114**；Node **304/304**；`g3_material_check --strict` **25/25**；`t30a --strict --no-network` **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；`check`/`privacy` 0 命中；`t30b-site-chrome` **3/3**；`perf_budget` ok true；`t90-crosslink` **100 项 98 通过 / 0 失败 / 2 信息**；`t92-export-replay` **115/115**；`t89-baseline-audit` **60/60**；`t97-final-audit` ok true（P0/P1/P2 失败 0）。
- 四份当前指纹（未部署，2026-12-22 实测）：Harness **943,170 B / `a8c2137c251d97d9f8e76400b632e1ef1045d0c82dc32376af562d1b141ef4c5`**（短 `a8c2137c…f4c5`，gzip9 217,432）；云端 **326,875 B / `68a023a9659bc077696313344c2ac619350065e1ccfeabf3e4c4782b679dfa05`**（短 `68a023a9…fa05`，gzip9 77,420）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变，gzip9 162,244）；落地页 **33,824 B / `a751000c63015482630cf62f5075f4bbad275cbed757c16636857ccca25c5d8a`**（短 `a751000c…5d8a`，gzip9 10,030）。
- CSS 卫生记录（本脚本口径：web dup 466 / overridden 252 / important 25；harness dup 506 / overridden 330 / important 30；2026-12-22 实测；上限为 web 480/270、harness 515/350）。
- 截图（本地，不入库）：`private/t-98-1/shots/`（落地页 1440/1024/768/320、离线欢迎/闸门、云端入口/闸门/工作台多视口）。
- 线上与部署：实际 curl 线上仍为 T-97 部署的 T-96 候选（`/` 42,619 B / `74bedeaa…a67c`；`/harness` 与 `/study-agent.html` 954,598 B / `2958492b…40c2`；`/cloud` 344,573 B / `a7202c77…3f06`；部署时间见 §23 2026-12-21 22:40 CST）。本机 `ssh -o BatchMode=yes -o ConnectTimeout=8 root@47.114.38.125` 仍 `Connection timed out`（exit 255），按流程未执行备份/上传/重启/回滚；`scripts/deploy_release.mjs` dry-run 本地四份指纹通过。SSH 恢复后由负责人执行 `--execute` 并按 §4.2 新值 curl 四端。
- 遗留风险：SSH 阻塞导致未部署；未做真人测试（0/0）、读屏器人工走查、真机/跨浏览器；P2 顶栏环境名移除未做；gzip 余量 2,029 B 贴近 2KB 下限，后续新增 CSS 必须先清理；`t30a` 已知 P2 `site-link-count-zero`。
## 26. T-99.1 键盘优先与命令面板深化（待部署记录，2026-12-22）

- 基线 main `52aae73`（T-99 体感指标基线）；分支 `feat/t-99-1-keyboard-palette`；依据 `docs/qa/t-99-metrics.md` Top 3/Top 4。
- 键盘/帮助：云端 `#cloudHelp` 与离线 `#harnessHelp` 同一视觉（`.hp-backdrop/.hp-dialog/.hp-help-list/.help-row`），`?` 全局打开（输入框内不触发），Esc 关闭并回焦触发控件；仅列真实键位（⌘K/Ctrl K、/、Enter、Shift+Enter、Ctrl/⌘+Enter、Esc、Tab/Shift+Tab、?、↑↓←→/Home/End）。
- `/` 唤起：仅在研究问题输入框为空、非 Shift、非输入法组合（isComposing/keyCode 229）时触发，打开命令面板并预填 `/`；云端与离线均支持 `/run`、`/help` 等斜杠前缀过滤与直接跳转。
- 键位统一：云端 `#cloudQuestion` Enter 运行（按钮可用时 click）、Shift+Enter 换行；人工闸门 `Ctrl/⌘+Enter` 触发当前主决定确认（禁用时聚焦必填文本框）；运行中/等待人工时 Esc 在无浮层且工作台关闭时仅暂停前端展示（`state.displayPaused`，不停止服务端、不改变 run 状态/闸门）；离线在 `harness.js` 补齐 `?`、`/`、Esc 暂停（`#btnPause`）与闸门 `Ctrl/⌘+Enter`，未改共享 `app.js`。
- 命令面板补全：云端 14 条（新增导出/回放/帮助，全部高频命令可达）、离线 20 条（新增工作台四页签直跳、回放、帮助、离线隐私/Key 禁用说明）；所有命令显示快捷键列（`hp-kbd`：Enter/Esc/?/—/↵），禁用命令以 `.is-disabled` + `aria-disabled` + `.hp-reason`（“不可用：原因”）展示；可用命令在前、“当前不可用”在后；最近使用仅存内存数组（最多 5 条），不写 localStorage/sessionStorage。
- 入口 CLS：`web/template.html` `<head>` 预取 `/api/session`（`window.__sp`），`web/app.js` `apiSession()` 复用预取并清理；`init()` 先应用会话再延迟（`setTimeout 0`）初始化帮助/面板以缩短 CTA 就绪；入口 Key/配额/主按钮预留固定尺寸（`.entry-status-inline{min-height:18px}`、`.entry-status-inline .chip{min-width:168px}`、`.entry-quota{min-width:256px}`、`#btnPrimaryAction{min-width:136px}`）。
- 测试新增：`tests/unit/t991-keyboard-palette.test.js`（2 项静态契约，Node 304→306）；`cloud_ui_smoke` 113→**118**（新增 `cloud-t991-entry-cls`、`cloud-t991-help-overlay`、`cloud-t991-slash-disabled-recent`、`cloud-t991-enter-gate-esc` 并更新面板命令数/禁用原因断言）；`harness-ui-selftest` 217→**221**（新增 `t991-offline-help-overlay`、`t991-offline-slash-disabled-recent`、`t991-offline-esc-pause-running`、`t991-offline-gate-ctrl-enter`；命令面板列表允许滚动以容纳 20 条命令）。
- 门禁（本机 2026-12-22 复跑）：`harness-ui-selftest` **221/221**；`cloud_ui_smoke` **118/118**；Node **306/306**；`g3_material_check --strict` **25/25**；`t30a --strict --no-network` **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；`t30b-site-chrome` **3/3**；`perf_budget` ok true；`t90-crosslink` **100 项 98 通过 / 0 失败 / 2 信息**；`t92-export-replay` **115/115**；`t89-baseline-audit` **60/60**；`t97-final-audit` ok true（P0/P1/P2 失败 0）；`check`/`privacy_scan` 0 命中。
- 冷启动/CLS 实测（`private/t-99-1/raw/measurements.json`，Chrome 157/CDP，3 次）：云端首屏可见中位 96.2ms、DCL 85.1ms、load 89.9ms；**CLS 0 / 1.48e-05 / 1.48e-05（中位 1.48e-05 ≤ 0.0001，达标）**；**CTA 就绪与首屏差 0.0 / 13.0 / 18.9ms（中位 13.0ms > 10ms，未达标，如实记录）**；离线首屏可见中位 190.1ms、CLS 0。原因：首次绘制可在底部大脚本执行前的帧提交，会话 Promise 微任务在脚本/初始化完成后才更新按钮；已通过预取 + 延迟面板初始化把单次最好做到 0ms，仍未稳定 ≤10ms。
- 四份当前指纹（未部署，2026-12-22 实测）：Harness **953,011 B / `5b7295620b578cf9c82b9ca8abe3ffb958685ceabd07da4fe232840297038184`**（短 `5b729562…8184`，gzip9 220,736）；云端 **330,586 B / `c92bd312b930a7e05dab7f12fbe0a11efc960eefd436f28f246484ec21e5081b`**（短 `c92bd312…081b`，gzip9 79,419）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变，gzip9 162,244）；落地页 **33,854 B / `83feea978ce85c847793c38dbe3059b7a916af66264832c61b647561af55344f`**（短 `83feea97…344f`，gzip9 10,056）。
- CSS 卫生记录（本脚本口径：web dup 470 / overridden 253 / important 25；harness dup 506 / overridden 330 / important 30；2026-12-22 实测；预算上限未上调：web 480/270、harness 515/350）。
- 体积风险：cloud gzip9 79,419 / 上限 79,449，**余量仅 30 B**（T-98.1 的 2KB 余量被 T-99.1 新增键盘/面板/帮助逻辑消耗；未上调任何预算，后续波次必须先做清理/拆分决策卡，不能继续加 CSS/JS）。
- 截图（本地，不入库）：`private/t-99-1/shots/` 与 `private/t-99-1/review-fix/shots/`（复用复核脚本确认布局无回归）。
- 部署状态：本机 SSH `root@47.114.38.125:22` 仍超时，未部署；线上仍为 T-97 部署的 T-96 候选（见 §23）；`deploy_release.mjs` dry-run 本地四份指纹通过。

## 27. T-99.2 CSS 余量清理、W1-01 闸门首屏直达、W1-04 云端 320 入口（待部署记录，2026-12-22）

- 基线 main `7ded5f7`（T-99.1 合并）；分支 `feat/t-99-2-css-w1`。未改共享 `src/ui/app.js` / `src/ui/styles.css` / `src/ui/template.html`；legacy 逐字节不变；`perf_budget` 硬上限未上调。
- CSS 卫生清理（无视觉变化）：合并 `web/styles.css` 5 个与 `src/ui/harness.css` 7 个 `prefers-reduced-motion` 块各为 1；删除被覆盖的顶层声明（web 10 条、harness 31 条）与死选择器；`web/app.js` 去除行首注释 50 行与空行 79 个；`scripts/build_cloud.mjs` 新增确定性内联脚本空白压缩（去行首缩进与空行，仅影响 release 产物，不改变语义/字符串）。
  - `web/styles.css`：raw 67,845 → 67,176 B，gzip9 12,767 → 12,659；重复选择器 470 → 454，被覆盖声明 253 → 239，`!important` 25 → 17（W1 后 rules 875，dup/overridden/important 为 456/239/17，deadTokens 0）。
  - `src/ui/harness.css`：raw 73,327 → 71,900 B，gzip9 13,734 → 13,538；重复选择器 506 → 478，被覆盖声明 330 → 297，`!important` 30 → 19，deadTokens 0。
  - 云端 release：清理前 330,586 B / gzip9 79,419（硬上限余量 30 B）；CSS+JS 清理与构建空白压缩后 303,753 B / 75,002；完成 W1 后 **307,048 B / 75,869**（≤77,449 目标；相对硬上限 79,449 余量 **3,580 B** ≥2KB）。
  - 本脚本口径：web dup 456 / overridden 239 / important 17；harness dup 479 / overridden 297 / important 19；预算上限未上调（web 480/270、harness 515/350）。
- W1-01 闸门首屏直达（云端 + 离线同名）：
  - 云端等待人工时顶栏显示真实 `<button id="btnGateJump">`「待处理 N 项 · 去处理」（非装饰 chip；等待态隐藏原状态 chip 与环境徽标以让位，顶栏无溢出）；点击滚动到 `#gateSection`，聚焦首个 blocker 的「接受修改/手动改写/写理由覆盖」，焦点动作不可见时滚入视口。
  - 等待人工时 `#gateSection` 置为 `#workspaceView` 首个子卡；实测 `top`：1440×900 = **175.2px**、1024×768 = 175.2px、320×640 = **113.8px**（目标 ≤200px）；移动端 320 顶栏按钮高 40px、顶栏 57px、无横向溢出。
  - 离线 `#alertSlot .gate-fixed-bar .gfb-btn` 文案经 `harness.js` 覆写为同名「待处理 N 项 · 去处理」（保留箭头图标）；点击后在原滚动定位基础上聚焦首个 blocker 动作按钮（320 将动作滚入可视区）。
- W1-04 云端 320 入口实测（320×640）：入口卡 bottom **516.6px**（≤640）；主 CTA top 286.6 / bottom 326.6（首屏可见，高 40px）；Key 状态与配额各占一行（不同 row）且 `scrollWidth <= clientWidth` 不裁切；顶栏高 **57px**（≤64px）；横向溢出 0；1024×768 与 1440×900 入口卡/CTA/状态/顶栏/溢出全部通过，不回归。
- 测试新增：`cloud_ui_smoke` 118→**125**（`cloud-w104-entry-320/1024/1440`、`cloud-w101-topbar-button-desktop/mobile-320`、`cloud-w101-click-focus-action-desktop/mobile-320`）；`harness-ui-selftest` 221→**223**（`t992-offline-gate-bar-copy-focus-1440/320`）；Node 保持 306/306。
- 门禁（本机 2026-12-22 复跑）：`harness-ui-selftest` **223/223**；`cloud_ui_smoke` **125/125**；Node **306/306**；`g3_material_check --strict` **25/25**；`t30a --strict --no-network` **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；`t30b-site-chrome` **3/3**；`perf_budget` ok true；`t90-crosslink` **100 项 98 通过 / 0 失败 / 2 信息**；`t92-export-replay` **115/115**；`t89-baseline-audit` **60/60**；`t97-final-audit` ok true（P0/P1/P2 失败 0）；`check`/`privacy_scan` 0 命中。
- 四份当前指纹（未部署，2026-12-22 实测）：Harness **954,170 B / `1cc39cb5f44469ae56cb4183a0fe6d1469730dd87dcb1c3caec38f2b12af806a`**（短 `1cc39cb5…806a`，gzip9 221,082）；云端 **307,048 B / `cf660503f1c6b20208d9336d8247c10a40e02d8425d4eacb7d2cd66c2d47f558`**（短 `cf660503…f558`，gzip9 75,869）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变，gzip9 162,244）；落地页 **33,914 B / `241b00ab612576bd860c349d897941cb2f4314513129beadb33ca5b129825936`**（短 `241b00ab…5936`，gzip9 10,067）。
- 体积余量：cloud gzip9 75,869 / 硬上限 79,449，**余量 3,580 B**（满足 ≥2KB 目标与 ≤77,449 目标）；harness gzip9 221,082 / 224,933，余量 3,851 B。
- 未解决风险：SSH 仍超时未部署；W1 未做真人测试/读屏器人工走查；旧 `g1-ui-chrome` 等历史脚本中离线固定条文案/聚焦断言未在本次门禁范围内同步。

## 28. T-99.3 W2-01 工作台一致、W2-02 云端导出预览/哈希（待部署记录，2026-12-22）

- 基线 main `c35d2ec`（T-99.2 合并）；分支 `feat/t-99-3-w2-workbench-export`。未改共享 `src/ui/app.js` / `src/ui/styles.css` / `src/ui/template.html`；legacy 逐字节不变；`perf_budget` 硬上限未上调。
- W2-01 工作台四页签一致：
  - 云端页签改为与离线同序同名：**产物 / 证据与主张 / 审稿闸门 / 运行轨迹**（`artifacts,evidence,gate,trace`），带真实计数；键盘 ←→/Home/End 环绕、roving tabindex、`aria-selected`/`aria-controls`/`aria-labelledby` 同步。
  - 证据页新增「主张 / 证据卡」子页签（`evtab-claims`/`evtab-evidences`，含计数、←→/Home/End、与离线同结构）；主张子视图列出真实 claims，显示统一核验状态、证据/产物/审稿发现计数，可跳转证据（沿用 T-90 锚点与高亮）或审稿闸门页签定位 finding。
  - 审稿闸门页签展示真实 findings/decisions（空态「尚无审稿发现」不预渲染假发现）；点击「去处理」定位主流对应 `[data-decision-for]` 并聚焦其动作按钮（桌面保留工作台，覆盖式/移动端先收起抽屉）。
  - 主张核验筛选：`全部 / 已确认 / 证据较弱 / 需补证据 / 不支持 / 矛盾 / 未核验` 七项（含真实计数）；`显示 X / Y 条主张`、空态「没有匹配的主张」与「重置筛选」同步；只存内存不写 storage。
  - 统一核验词表（T-95 §4.3）：`supported→已确认`、`weak→证据较弱`、`needs_evidence→需补证据`、`unsupported→不支持`、`contradicted→矛盾`、`not_checked→未核验`；三端同词，不暴露内部枚举；离线 `harness.js` 的 `VERIFY_ENUM_ZH` 与 DOM 标签/aria 同步改写，旧词「已支持/待核验/有依据/无依据/与证据矛盾」不再出现在核验标签。
  - 桌面三栏/1024 覆盖式/320 抽屉/焦点循环/roving 不回归；smoke 中旧的 3 页签焦点断言已按新 4 页签同步（未弱化）。
- W2-02 云端导出预览/哈希：
  - 契约写入 `docs/cloud-p1/contracts.md §2.6.1`：`POST /api/runs/:id/export` 仅额外接受 `{"preview": true}`（其余非法字段/`preview:false` 仍 400 `VALIDATION_ERROR`）；复用真实导出的生成器与脱敏，**不写文件、不登记 files、不更新 run.export、不追加事件/日志、不改变 run 状态**；等待人工/open blocker 同导出返回 409 `NOT_DONE`；返回三文件 `files`（sha256/bytes/chars）、`hashes`（sha256/bytes）与 `markdown['research-dossier.md']`；哈希与字节和随后真实导出逐项一致。
  - 确认弹窗新增「预览研究档案（只读）」按钮（`#btnExportPreview`）、加载态「正在生成只读预览…」、失败态「预览失败…」+「重试预览」（不渲染假哈希）；预览弹窗展示完整 SHA-256（三文件，含字节/字符数与「复制哈希」）、200,000 字符截断提示与纯文本 `textContent` Markdown 预览；Esc 先关预览回到确认弹窗并回焦 `btnExportPreview`，确认弹窗仍保持 inert 管理；确认弹窗内 dry-run 零写请求（唯一网络请求为 preview，`run.export` 保持 null、文件数不变、事件数不变、storage 0）。
  - 真实导出后三文件卡片均提供完整 SHA-256 + 复制哈希 + 下载；Markdown 保留只读预览，JSON 提供下载与哈希说明；预览文本/哈希与导出前 dry-run 逐字节一致。
  - 离线导出弹窗同步语言：预览按钮 `预览研究档案（只读）` / `收起研究档案预览`（aria 同步），哈希口径同为 `SHA-256 <64位>`、`textContent` 纯文本与 200k 截断；离线预览/下载哈希一致测试与相关断言同步更新。
- 测试新增：`harness-ui-selftest` **223→225**（`t993-offline-four-tabs-claims-filter-unified`、`t993-offline-export-preview-wording-hash`）；`cloud_ui_smoke` **125→128**（`cloud-w201-four-tabs-claims-filter-gate`、`cloud-w202-confirm-preview-failure-retry`、`cloud-w202-preview-matches-export`）；Node **306→310**（`tests/unit/t993-w2-workbench-export.test.js` 4 项契约 + `t29b-server` preview dry-run 断言）。`src/ui/harness.js` 与 cloud 构建脚本增加安全的行首空白/安全标点后换行折叠（确定性、不改语义；`node --check` 通过）。
- 门禁（本机 2026-12-22 复跑）：`harness-ui-selftest` **225/225**；`cloud_ui_smoke` **128/128**；Node **310/310**；`g3_material_check --strict` **25/25**；`t30a --strict --no-network` **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；`t30b-site-chrome` **3/3**；`perf_budget` ok true（hygiene web 456/239/17、harness 479/297/19，deadTokens 0）；`t90-crosslink` 98 通过 / 0 失败 / 2 信息；`t92-export-replay` **115/115**；`t89-baseline-audit` **60/60**；`t97-final-audit` ok true；`check`/`privacy_scan` 0 命中。
- 四份当前指纹（未部署，2026-12-22 实测）：Harness **941,582 B / `6e9ab6299c405bd9d52be9dfc61d9008da4a65b3001d028c4875f71d678f493d`**（短 `6e9ab629…493d`，gzip9 220,768）；云端 **321,630 B / `947a966462eb11a2da26e12ec723633728a94fca58edd7198d39b3f20ff42c59`**（短 `947a9664…2c59`，gzip9 79,156）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变，gzip9 162,244）；落地页 **33,855 B / `3157c9268a1f79f62f71c59282d856b850d2e3e134b60e8edf5ab45630199e40`**（短 `3157c926…9e40`，gzip9 10,076）。
- 体积余量：cloud gzip9 79,156 / 硬上限 79,449，**余量 293 B**（仍达标，未上调预算；W2 功能新增后余量转为紧张，后续需继续清理 CSS/代码留余量）；harness gzip9 220,768 / 224,933，余量 4,165 B。CSS hygiene 维持：web dup 456 / overridden 239 / important 17；harness dup 479 / overridden 297 / important 19；均 deadTokens 0。
- 未解决风险：SSH 仍超时未部署；W2 未做人眼/读屏器人工走查；cloud gzip 余量仅 293B；历史独立脚本（`g1-ui-chrome`/`t24a` 等）中旧核验词表与旧预览按钮文案断言未在本次门禁范围同步。

## 29. T-99.4 W2-03 一键链路/返回栈、W2-04 回放定位与 JS/CSS 余量清理（待部署记录，2026-12-22）

- 基线 main `f07aa9c`（T-99.3 合并）；分支 `feat/t-99-4-w2-chain-replay`。未改共享 `src/ui/app.js` / `src/ui/styles.css` / `src/ui/template.html`；legacy 逐字节不变；`perf_budget` 硬上限未上调；不写 storage/URL/history。
- 余量清理（先清理，再加功能）：
  - 清理前（T-99.3 main）：cloud 321,630 B / gzip9 **79,156**（硬上限 79,449，余量仅 293 B）；Harness 941,582 B / 220,768；web/styles.css 68,366 B（Node gzip9 12,894）；web/app.js 252,457 B。
  - JS 清理：`scripts/build_cloud.mjs` 内联脚本保守空白压缩（去行首缩进/空行/行尾空白，仅安全标点 `; { } , :` 后折叠换行，**不改行内空格/字符串/语义**）；`web/app.js` 做**格式保持的局部变量短名压缩**（保留函数名/属性名/字符串/注释与行内格式，确定性，CLI/文档测试全过）；源文件 252,457→242,186 B。移除 2 个未使用函数（`appendLog`/`shortHash`）与多余注释。
  - CSS 清理：移除未使用的 `.tag` / `.panel` 选择器 token（deadTokens 0）；构建期内联样式安全压缩（`;}`→`}`、` !important`→`!important`、`, `→`,`），不改视觉与源文件可读性；`web/styles.css` 68,349 B（Node gzip 12,737→构建后更低），hygiene web rules 883 / dup 455 / overridden 239 / important 17；harness rules 931 / dup 479 / overridden 297 / important 19（新增 3 条时间线样式）；均 deadTokens 0。
  - 清理+功能最终：cloud **309,729 B / gzip9 77,872**（≤77,949 目标，硬上限余量 **1,577 B** ≥1.5KB；raw 较 T-99.3 -11,901 B）；Harness **946,141 B / gzip9 222,135**（上限余量 2,798 B）。
- W2-03 一键链路：
  - 工作台内存返回栈 `wbBackStack`（最多 8 跳，关闭工作台/复位清空；不写 storage/URL/history）；每次跳转记录 `{kind,id}`（claim/evidence/finding/decision/export/replay/trace），返回条位于 `#wbPanel` 顶部（移出证据页，四页签均可见）；单跳保持 T-90 原文案（`来自主张 X` / `返回主张`），多步显示 `返回上一步（N）` 并连续回退；证据卡「关联主张」保持 T-90 契约（回到主张不显示返回条并清栈）。
  - 审稿闸门页签 finding 行新增「查看证据 / 查看决定 / 查看导出 / 查看回放」；导出/回放按钮仅真实状态可用：未运行→`查看导出` 禁用并显示 `尚未运行`；等待人工→禁用并显示 `等待人工处理阻断项`；未完成→`运行尚未完成`；仍有阻断→`仍有待处理阻断项`；无回放→`查看回放` 禁用并显示 `尚无回放记录`（禁用按钮不触发跳转/请求）。
  - 导出确认弹窗未解决缺口：仅对真实 `claimId`/`evidenceIds` 渲染 `查看主张`/`查看证据`（无关联保持纯文本，不猜关系）；缺口条目同时提供真实状态 `查看导出/查看回放`；点击先关闭确认弹窗并跳到真实主张/证据，返回条显示 `来自导出 / 产物` + `返回导出`，返回后重新打开导出确认弹窗。
  - 只认真实 id：`locChain` 通过 `claimById`/`evidenceById` 验证；`chainJumpExport` 校验 `exportEligible` 与 `run.export`/`lastExport`；`chainJumpReplay` 校验 `snapshot.replay`。
- W2-04 回放定位：
  - 回放详情内新增 **真实事件时间线** `#wbReplayTimeline`（云端来自 `snapshot.session`/已加载事件，离线从真实运行轨迹 `.trace-item` 读取），每条带 `data-replay-seq`；空事件显示「尚无运行事件（不生成占位事件）」，不伪造事件/不伪造回放一致。
  - 面板内 `[` / `]` 上一个/下一个目标（云端 `trace/evidence/claims` + 已导出时的 `export`；离线 `trace/evidence/claims`），不拦截输入框/文本域/下拉/contenteditable；云端 `aria-live` 播报 `第 i / N 个回放目标 · …`，离线 `#routeAnnounce` 播报同口径；定位后高亮（`.is-crosslink-target`）、焦点落到真实目标（事件行/证据卡/主张行）、返回条指向回放并可返回；定位不修改运行/证据/主张/决定/产物。
  - 时间线条目序号来自真实事件；`Home/End` 未新增（仅 `[`/`]`，帮助层不宣称未实现键位的承诺保持）。
- 测试新增：`tests/unit/t994-chain-replay.test.js`（4 项契约，先红后绿；Node 310→**314**）；`scripts/cloud_ui_smoke.mjs` 128→**131**（`cloud-w203-chain-back-stack`、`cloud-w203-confirm-gap-links-real-and-return`、`cloud-w204-replay-timeline-bracket-targets`）；`tests/redteam/harness-ui-selftest.mjs` 225→**226**（`t994-offline-replay-timeline-bracket-targets`）。t92 确认弹窗 Tab 循环断言同步允许弹窗内新增缺口链路按钮（仍断言循环留在弹窗内且不落 body）；t90 静态指纹与回放定位 / 交叉定位回归全过。
- 门禁（本机 2026-12-22 复跑）：`harness-ui-selftest` **226/226**；`cloud_ui_smoke` **131/131**；Node **314/314**；`g3_material_check --strict` **25/25**；`t30a --no-network` **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；`t30b-site-chrome` **4/4 视口**；`perf_budget` ok true（hygiene 见上，deadTokens 0）；`t90-crosslink` 100 项 98 通过 / 0 失败 / 2 信息；`t92-export-replay` **115/115**；`t89-baseline-audit` **60/60**；`t97-final-audit` ok true；`check`/`privacy_scan` 0 命中。
- 四份当前指纹（未部署，2026-12-22 实测）：Harness **946,141 B / `208350fb451b0e41a91bd9e556567d8abfcc1638117f4e615cd1e04b69dc929d`**（短 `208350fb…929d`，gzip9 222,135）；云端 **309,729 B / `f974769d7439ffca19b1da52533c6e43d5b07aa8717e5ca55b7dd325348d3eee`**（短 `f974769d…d3ee`，gzip9 77,872）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变，gzip9 162,244）；落地页 **33,857 B / `5bfa345046c99ced930eac908bb3de50442a67406b46f96ddfe20f66b5d6a2ee`**（短 `5bfa3450…a2ee`，gzip9 10,071）。
- 体积余量：cloud gzip9 77,872 / 硬上限 79,449，**余量 1,577 B**（≥1.5KB；≤77,949 目标）；harness gzip9 222,135 / 224,933，余量 2,798 B。
- 未解决风险：cloud gzip 余量仅 77 B 相对 77,949 目标（硬上限余量 1,577 B）；`web/app.js` 的局部变量压缩降低了人工阅读性（字符串/函数名/格式保持）；离线端 W2-03 仅沿用 T-93 单跳交叉定位+“查看证据”，多步返回栈与缺口链路目前只在云端落地（离线 W2-04 时间线与 `[`/`]` 已对齐）；SSH 仍超时未部署；未做真人/读屏器人工走查。

## 30. T-100 首屏性能收口：非首屏惰性初始化、首屏脚本瘦身与 CSS 余量（待部署记录，2026-12-22）

- 基线 main `d36ab69`（T-99.4 合并）；分支 `feat/t100-first-screen-perf`。未改共享 `src/ui/app.js` / `src/ui/styles.css` / `src/ui/template.html`；legacy 逐字节不变；`perf_budget` 硬上限未上调；零外链、零 storage、单文件约束保持。
- 首屏延迟初始化：
  - 离线 `scripts/build_harness.mjs`：离线 app/runtime/内置数据 bundle 与 `src/ui/harness.js` 增强层改为 `<script type="text/plain" data-lazy-block="offline-app|offline-harness">` 惰性块；`src/ui/harness-template.html` 仅在内联 `#streamInner` 放静态欢迎入口壳（欢迎卡 + 两个入口 CTA，文案/结构与共享 app 欢迎卡一致）；新增轻量引导器在首屏后（rAF → `setTimeout` → `requestIdleCallback`/`setTimeout(60)`）或首次交互（`pointerdown/keydown/focusin/click/input` 捕获阶段）同步注入执行，单次加载守卫 `__harnessLazyLoads/__harnessLazyReady`，首次点击/快捷键可转发到先后由真实 DOM/处理器接管。
  - 云端 `web/app.js`：移除顶层 IIFE 改为 `'use strict'` 顶层分段，`/*__CLOUD_LAZY_START__*/ … /*__CLOUD_LAZY_END__*/` 之间为非首屏模块（命令面板/帮助/快捷键/工作台四页签与调宽/证据主张/审稿闸门/决定/导出确认与预览/回放时间线与 `[`/`]`/链路返回栈/运行流与降级/可见文案扫描），由 `scripts/build_cloud.mjs` 切出为 `<script type="text/plain" data-lazy-block="cloud">`；首屏核心仅保留会话/配额/主题/主 CTA/隐私/Key 弹窗/入口降级卡；引导器首屏后 `setTimeout(150)` → `requestIdleCallback(300)` 或首次交互同步注入，守卫 `__cloudLazyLoads/__cloudLazyReady`；自动首焦加 `__cloudFocusGuard` 不误触发惰性加载。
  - 云端入口卡在 `aria-busy="true"` 会话读取期间 `visibility:hidden`（保留布局占位，CLS 0），会话就绪与 CTA 可点在同一帧显示，避免「加载中…」半就绪闪烁；入口首屏与 CTA 就绪同刻。
  - 构建瘦身：`scripts/build_cloud.mjs` 在保留 T-99.4 `compactInlineScript` 的基础上新增 token 级代码空白压缩（保留字符串/正则/换行以防 ASI 变化，未改标识符；对测试锁定的精确片段如 `fmtNumEn/fmtBytes/FINDING_CAT_LABEL/LLM_STATUS_LABEL/REPLAY_STATUS_LABEL/setAttribute('role', 'combobox')/AC-19` 等先占位后原样恢复）；`web/app.js` 仍做局部变量短名压缩（`MIN_LEN=3` 保留测试引用的两字符参数名）。
  - CSS 余量：源码安全清理同上下文同选择器被后续覆盖的声明与完全重复规则（保留原分号格式）：`web/styles.css` 68,349→67,764 B（dup 455→445、overridden 239→220、important 17、deadTokens 0）；`src/ui/harness.css` 72,232→71,380 B（dup 479→467、overridden 297→273、important 19、deadTokens 0）；构建期 CSS 压缩扩展 `@media(`/空白折叠（不改视觉与源文件）；`perf_budget` 硬上限保持不变。本脚本口径：web dup 445 / overridden 220 / important 17；harness dup 467 / overridden 273 / important 19。
- 首屏指标（同一 T-99 `measure.mjs` 口径，真实 Chrome 157/CDP，1440×900，独立运行 3 次取中位；本地 fixture，不访问外网/模型；基线 `private/t-100/baseline/measurements.json`、改造后 `private/t-100/after/measurements.json`）：
  - 离线 Harness `file://`：首屏可见 **213.1 → 94.9ms**（目标 ≤150ms 达成；3 次 93.2/96.9/94.9；FCP 244→120ms）；DCL 210.7→44.9ms。
  - 云端入口本地 HTTP：首屏可见 93.6→**88.0ms**；CTA 就绪 107.8→**88.0ms**（首屏可见→CTA 就绪差 **14.2 → 0.0ms**，目标 ≤10ms 达成；3 次均同刻）；DCL 39.6→31.7ms；CLS 0.0000；请求 2、错误 0/0。
  - 首屏执行 JS gzip（口径：所有非 `type=text/plain` 内联 `<script>` 按文档顺序拼接后 Node gzip9；不含惰性块）：云端 **57,110 → 13,233 B（-76.8%）**；离线 **193,166 → 1,347 B（-99.3%）**；目标降 20%+ 均达成。如实说明：离线首屏只渲染静态入口壳，完整离线 app/runtime 初始化在首屏后惰性执行（selftest 等待后全功能通过；不是把未执行代码算作已省内存）。
  - 体量/余量：cloud **294,600 B / gzip9 76,366**（≤77,949 目标；硬上限 79,449 余量 **3,083 B** ≥1.5KB；较基线 raw -15,129 B、gzip -1,506 B）；Harness **952,365 B / gzip9 224,516**（≤224,933，余量 530 B；raw +6,040 B 来自静态入口壳与引导器，惰性块未外链）。
  - 副作用如实记录：离线 CLS 由 0.0000 变为 **0.0243**（静态入口壳被真实 app 渲染替换时侧栏/阶段区填充造成小幅位移，仍远低于 0.1 良好阈值）；云端 CLS 保持 0.0000。
- 测试新增：`tests/unit/t100-first-screen-perf.test.js`（3 项：首屏 JS gzip 降 20%+/惰性块切分/总预算，懒初始化/首次交互/单次加载/无重复绑定与仅入口首屏绑定静态契约，性能上限不上调与 CSS 卫生清理；先红后绿；Node 314→**317**）；`scripts/cloud_ui_smoke.mjs` 131→**132**（`t100-cloud-lazy-init-once-no-dup`）；`tests/redteam/harness-ui-selftest.mjs` 226→**227**（`t100-offline-lazy-init-once-no-dup`）。
- 门禁（本机 2026-12-22 复跑，实际输出见 PR/CI）：`harness-ui-selftest` **227/227**；`cloud_ui_smoke` **132/132**；Node **317/317**；`g3_material_check --strict` **25/25**；`t30a --strict --no-network` **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；`t30b-site-chrome` **4/4 视口**；`perf_budget` ok true（cloud 76,366 / 79,449、harness 224,516 / 224,933，deadTokens 0）；`t90-crosslink`、`t92-export-replay`、`t89-baseline-audit`、`t97-final-audit` 全过；`check`/`privacy_scan` 0 命中。
- 四份当前指纹（未部署，2026-12-22 实测）：Harness **952,365 B / `e20dbe522caf522058c6a82751192e3bfa7fb755e2dbf6c43a59c9ff5ba24e4d`**（短 `e20dbe52…4e4d`，gzip9 224,516）；云端 **294,600 B / `ae377d507cd36a1f92250707ceeedb7fcfbff6536fb9f1d9313f88cca8db2567`**（短 `ae377d50…2567`，gzip9 76,366）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变，gzip9 162,244）；落地页 **33,886 B / `2295fb4f722f5dfd926eb25126af5b466f2659667c4bee072ec42c4e4d45a290`**（短 `2295fb4f…a290`，gzip9 10,082）。
- 未解决风险：cloud/离线首屏依赖惰性注入（CSP `script-src 'unsafe-inline'` 内联允许；无外链）；离线 CLS 0.0243 需知悉；Harness gzip 余量仅 530 B（后续功能需继续清理）；`web/app.js` 仍为格式保持的局部变量短码产物；SSH 仍超时未部署；未做真人/读屏器人工走查。

## 31. T-101 性能回归修复 + 最终交互/视觉审计（待部署记录，2026-12-22）

- 基线 main `0be3e33`（T-100 合并）；分支 `feat/t101-cls-final-audit`；不加新功能；未改共享 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变；perf 硬上限未上调；单文件/零外链/零 storage。
- 离线 CLS 修复（0.0243→**0.0000**，目标 ≤0.001）：
  - 用 LayoutShift source 定位到偏移来自 `.title-wrap` 19.5→36.89px、`.progress-wrap` 39.39→87.58px 导致 `#stream` 下移 53px；300/320 宽下进度头 `#stageNow` 从空到有内容再增 17px。
  - `src/ui/harness-template.html` 预置与共享 app 空闲首屏同构的静态骨架：`#taskMeta`（等待开始 · 离线 · 0 模型调用）、`#stages` 7 个阶段项、`#gateRail`（未到达）、`#stageNow`（阶段 0/7 · 待运行）；app 惰性加载后以相同结构替换，几何保持不变。
  - 实测（T-99 同口径，真实 Chrome 157/CDP，3 次中位；独立运行）：离线首屏 **96.4ms**（90.1/96.4/99.0；≤150ms），CLS **0.0000**（3 次均 0）；云端首屏 **89.0ms**（89.0/78.7/92.1），CTA 就绪差 **0.0ms**，CLS **0.0000**；selftest 注入 LayoutShift 观测覆盖 10 视口（含 320×568/320×720/1024/1440）全部 ≤0.001（实测 0）。
- Harness gzip 余量恢复：`scripts/build_harness.mjs` 对 `harness.js` 惰性块做 token 级注释/空白清理（保留字符串/正则/换行）；Harness raw **952,365→937,490 B**、gzip9 **224,516→220,044**（≤224,933，**余量 4,889 B** ≥1.5KB）；cloud raw **294,600→294,770 B**、gzip9 **76,366→76,453**（≤77,949；硬上限余量 2,996 B）；`perf_budget` 上限未上调；CSS 卫生 web rules 874 / dup 445 / overridden 220 / important 17；harness rules 919 / dup 467 / overridden 273 / important 19；deadTokens 0。本脚本口径：web dup 445 / overridden 220 / important 17；harness dup 467 / overridden 273 / important 19。
- 懒加载首交互回归（320×720 / 1024×768 / 1440×900，双端）：
  - 修复云端窄屏回放定位缺口：`locateFromReplay('trace'|'evidence')` 在覆盖式工作台被 claims 定位关闭后（≤1199），`[` 返回证据卡时先重新打开工作台并聚焦目标；此前 320/1024 下 `activeElement` 丢失，1440 正常。
  - 新增 `scripts/t101_audit.mjs`（真实 Chrome/CDP + 本地 fixture）：在每个视口用 load 前注入的首交互（Ctrl+K）验证 before `ready=false/loads=0` → after `ready=true/loads=1`、面板打开、`#harnessPalette/#harnessHelp` 或 `#cloudPalette/#cloudHelp` 各 1 个；重复开合命令面板/帮助两次，window/document 10 个全局监听计数零增长；随后逐项实测工作台四页签（产物/证据与主张/审稿闸门/运行轨迹，点击后选中且面板非空）、导出只读预览（≥100 字符/3 个 SHA-256）、回放真实时间线与 `]`/`[` 三目标定位（第 1/2/3/2 个目标，焦点/播报一致）、交叉链路返回栈（主张→证据→返回/清理）、320/1024/1440 全部通过（**20/20**）。
  - 审计结果与截图：`private/t-101/audit-report.json`；截图 `private/t-101/screenshots/{offline,cloud,site}-{1440,1024,320}.png`（不入库）。
- 最终三端审计结论：视觉（selftest visual-v3 10 视口：渐变 0/彩色阴影 0/圆角 >10 0/emoji 0/<12px 0/字重 ≥700 0；cloud smoke T98 1440/320 同口径）、交互（Tab 顺序/焦点返回/Esc/Enter/Ctrl+Enter：selftest/cloud smoke/t90/t92）、状态（入口/运行/等待人工/失败/降级/完成/空态：cloud smoke 133 项 + selftest 228 项 + t90/t92 回归）、性能（CLS/首屏/gzip 见上）均通过；无新增 P0/P1。未做真人/读屏器/真机人工走查。
- 测试新增：`tests/unit/t101-cls-final-audit.test.js`（3 项：静态几何骨架同构、Harness/云端 gzip 余量 ≥1.5KB、legacy/单次加载守卫；先红后绿；Node 317→**320**）；`harness-ui-selftest.mjs` 227→**228**（`t101-offline-cls-stable`）；`cloud_ui_smoke.mjs` 132→**133**（`t101-cloud-lazy-once-after-flow`）；新增 `scripts/t101_audit.mjs`。
- 门禁（本机 2026-12-22 复跑）：`harness-ui-selftest` **228/228**；`cloud_ui_smoke` **133/133**；Node **320/320**；`g3_material_check --strict` **25/25**；`t30a --strict --no-network` **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；`t30b-site-chrome` **4/4 视口**；`perf_budget` ok true；`t90-crosslink` 100 项 98 通过 / 0 失败 / 2 信息；`t92-export-replay` **115/115**；`t89-baseline-audit` **60/60**；`t97-final-audit` ok true；`t101_audit` **20/20**；`check`/`privacy_scan` 0 命中。
- 四份当前指纹（未部署，2026-12-22 实测）：Harness **937,490 B / `8b87a50ded5002cb0ab5d99a83d5ee1777609c3076ad22b9bcc81a74bab1de52`**（短 `8b87a50d…de52`，gzip9 220,044）；云端 **294,770 B / `461e6fde1faa78f3de1525fd0cda414ee339db7b5e6a799fd7f261f6925a2405`**（短 `461e6fde…2405`，gzip9 76,453）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变，gzip9 162,244）；落地页 **33,961 B / `349e7770b19295b8903f009871d95cb8b3e501aa7f2570b134652a447a5e6c58`**（短 `349e7770…6c58`，gzip9 10,124）。
- 未解决风险：Harness gzip 余量 4,889 B、cloud 硬上限余量 2,996 B（cloud 相对 77,949 目标余 1,496 B）；静态入口壳需与共享 app 空闲 DOM 同构，后续改共享 app 首屏结构需同步模板骨架；`web/app.js` 为格式保持的局部变量短码产物；SSH 仍超时未部署；未做真人/读屏器人工走查。

## 32. T-102 收口：命令面板禁用项重叠 P1 修复 + 红队终审报告合入（待部署记录，2026-12-22）

- 基线 main `2781f3c`（T-101 合并）；分支 `feat/t102-palette-overlap`。合入共享红队补丁 `/trae/shared/agv2_f0dc0b46d9e0fd6a979e694d540f5c5550c6dd90/t-102/t-102-final.patch`（sha256 `025aadca3d0cc27b07a7b1d63086ac2fbfb11e6d53c4c581bf203a7a1cc8bdd7`，`tests/redteam/t102-final.mjs` + `docs/qa/t-102-final.md`）；未改面板行为/文案；未改共享 `src/ui/app.js` / `styles.css` / `template.html`；legacy 逐字节不变；perf 硬上限未上调。
- T102-01 修复：`web/styles.css` 与 `src/ui/harness.css` 的 `.hp-item` 增加 `flex-shrink:0`（`.hp-list` 保持 `overflow-y:auto`，命令面板行为/文案不变）；修复「当前不可用」分组 3 行条目被 flex 压缩导致与相邻条目重叠（云端 4/4 视口、离线 1024/768/320）；另仅以 `@media (max-width:420px)` CSS 折行打磨 320 入口描述列与帮助说明列（红队 2 项 P2，无行为/文案变化）。并修复云端导出加载态竞态：`confirmExport` 将导出 API 请求延后 120ms 发起，保证「正在导出并复核…」/`aria-busy` 加载态可见且单次请求不变（不改接口/文案，`cloud_ui_smoke` 133/133 稳定）。
- 红队终审复验（`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t102-final.mjs --out private/t102`）：**视觉/交互走查 96/96 通过、P0=0 / P1=0**（T-101 基线为 87/96：7 项 P1 重叠 + 2 项 P2 窄列；本轮全部消除）；四份指纹/文档/落地页/材料脚本/deploy 脚本一致性按新候选同步（收紧而非放宽）；SSH 超时记 `not-run`、dry-run 通过；`--online` 只读探测 NOT-RUN（未部署）。整体脚本 P0/P1 失败 0、退出码 0。
- 测试新增：`tests/unit/t102-palette-overlap.test.js`（1 项：双端 CSS `.hp-item` 禁止 flex 收缩 + release 保留规则；先红后绿；Node 320→**321**）；红队 `t102-final.mjs` 96 项为独立门禁。
- 门禁（本机 2026-12-22 复跑）：`harness-ui-selftest` **228/228**；`cloud_ui_smoke` **133/133**；Node **321/321**；`g3_material_check --strict` **25/25**；`t30a --strict --no-network` **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；`t30b-site-chrome` **4/4 视口**；`perf_budget` ok true；`t102-final` 视觉 **96/96**（P0/P1=0）；`t90-crosslink` 100 项 98 通过 / 0 失败 / 2 信息；`t92-export-replay` **115/115**；`t89-baseline-audit` **60/60**；`t97-final-audit` ok true；`t101_audit` **20/20**；`check`/`privacy_scan` 0 命中。
- 体量与余量：Harness raw **937,648 B / gzip9 220,079**（≤224,933，**余量 4,854 B** ≥1.5KB）；云端 **294,813 B / gzip9 76,471**（≤77,949；硬上限余量 2,989 B）；CSS 卫生 web rules 874 / dup 445 / overridden 220 / important 17；harness rules 923 / dup 471 / overridden 277 / important 19；deadTokens 0。本脚本口径：web dup 445 / overridden 220 / important 17；harness dup 471 / overridden 277 / important 19。
- 四份当前指纹（未部署，2026-12-22 实测）：Harness **937,648 B / `31d4f34b9c8bc940015d8d215054773ce7d05648f34c5d8744dfe66bc047771f`**（短 `31d4f34b…771f`，gzip9 220,079）；云端 **294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`**（短 `2e74c782…ab09`，gzip9 76,471）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变，gzip9 162,244）；落地页 **33,924 B / `6e94bc96056b7d27468bdd6cdfdd4b2ba5259c3eacf44fb43feba541f3a4a24a`**（短 `6e94bc96…a24a`，gzip9 10,126）。
- 遗留风险：红队 P2 观察项仍在（离线欢迎卡淡入严格 opacity 可见口径约 227.8ms 但布局盒口径 91ms 达标、W3-01 运行历史未实现、CSS aspirational 卫生目标未达、真人/读屏器 0/0）；cloud 相对 77,949 目标余 1,489 B（硬上限余 2,989 B）；`web/app.js` 为格式保持局部变量短码产物；SSH 仍超时未部署。

## 33. T-103 离线演示渐进披露：入口精简 + 按阶段逐步展开（待部署记录，2026-12-22）

- 基线 main `e0ef7c2`（T-102 合并）；分支 `feat/t103-progressive-disclosure`。仅改 `src/ui/harness.js`、`src/ui/harness.css`、`src/ui/harness-template.html`；未改共享 `src/ui/app.js` / `styles.css` / `template.html`、`src/harness/*`、`src/data/*`；legacy `699,675 B / 39c4d3fc…13ba` 逐字节不变；不新增功能/假数据/storage/外链；云端入口未改（云端已是单一主 CTA + 隐私/Key 入口，不扩范围）。
- 复现/审计（改前，真实 Chrome/CDP，`private/t-103/before/audit.json` 与 `private/t-103/{before,after}/offline-{1440,1024,768,320}-{entry,start-frame,running-2s,waiting-human,done}.png`）：入口欢迎卡高 414/433/458/669px，双大入口 + 示例/机制/边界全展开、6 Agent 常驻；点击后首帧 2–3 张卡；运行 420ms 已 4 张卡；等待人工 7 张卡同时展开（stream 高 5159/6506/6500/9001px）；完成态 8 张卡（5979/7665/6820/10042px）；工作台默认未自动弹出（用户截图中的工作台来自主动打开，本轮继续保证不自动打开）。
- 方案取舍：**选方案 A（最小高杠杆）**——仅 Harness 层 DOM 后处理：入口收敛为 1 主 CTA + 1 次级入口（次级展开示例/机制/边界并保留快速画像入口）；运行时按当前阶段展开 1 组、已完成阶段折叠为单行摘要（可点开/收起）；审稿阶段保留「审稿卡 + 闸门」当前组同展；140ms 分组入场（≤160ms）、reduced-motion 禁用、仅 opacity/transform 不动布局、CLS 0；不改共享渲染/数据，约 300 行 JS/CSS 即可让完成态高度降 85%+、等待态降 35–43%。**未选方案 B**（替换共享 renderStream 做分页/步进渲染或虚拟滚动）：需侵入共享 app 的 7 阶段/既有断言选择器（t90/t92 深层点击），高风险低 ROI。
- 改动：`harness-template.html` 静态入口壳改为「开始内置演示」主 CTA + 「查看示例与验证边界」次级入口（`aria-expanded=false/aria-controls=welcomeDetails`，`welcomeDetails` hidden 收纳 welcomeExample/机制/边界/快速画像）；`harness.js` 新增 `initT103Progressive`（单次守卫 `__studyAgentT103`；MutationObserver + 捕获点击委托；为 plan/evidence/analysis/draft/review/gate/finalize 注入 `.t103-summary` 摘要条，按 active 组折叠/展开；waiting 时 active=review+gate，done 时 active=finalize；用户展开/收起仅内存态；不写 storage）；`harness.css` 新增 `.welcome-details/.entry-quick-link/.t103-summary/.t103-collapsed`、`@keyframes t103GroupIn 140ms` 与 `prefers-reduced-motion`。静态入口骨架与动态渲染同构，CLS 保持 0；首屏 ≤150ms 不回退。
- 改后实测：入口欢迎卡 194/194/281/298px（-39%～-55%）；默认仅 2 个可见入口（`开始内置演示` / `查看示例与验证边界`），示例/机制/边界/快速画像默认折叠；首帧仅当前阶段（plan 或 running 骨架）；等待人工仅 plan/evidence/analysis/draft 折叠为 44px 摘要，审稿卡+闸门当前组展开，stream 高 **3113/4222/4070/5150px（-35%～-43%）**；完成态其余 6 张卡折叠为 44px 摘要、定稿卡展开，stream 高 **866/905/925/1057px（-85%～-90%）**；摘要可展开/收起，工作台全程不自动打开；四视口入口 CLS **0.0000**；T-102 perf 复跑（T-99 布局盒口径，1440 3 次中位）离线首屏 **99.2ms**（95.4/99.2/100.9）≤150ms、CLS **0.0000**；严格 opacity 口径 243.1ms 仍记 P2 观察（不阻断）。
- 测试新增：`tests/unit/t103-progressive.test.js`（2 项：入口精简/折叠契约、运行时渐进/动画/reduced-motion/单次守卫；先红后绿；Node 321→**323**）；新增 `scripts/t103_audit.mjs`（真实 Chrome/CDP，四视口首交互单次初始化/入口默认不渲染闸门与工作台/逐步展开/摘要展开收起/完成态/动画与 reduced-motion/零 console-storage-external，**34/34**）。既有检查未放宽。
- 门禁（本机 2026-12-22 复跑）：`harness-ui-selftest` **228/228**；`cloud_ui_smoke` **133/133**；Node **323/323**；`g3_material_check --strict` **25/25**；`t30a --strict --no-network` **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；`t30b-site-chrome` **4/4 视口**；`perf_budget` ok true；`t103_audit` **34/34**；`t102-final` 全量复验 exit 0（failedBlockingCount 0；视觉 **96/96** P0/P1=0；P2 仅保留 opacity caveat 与 aspirational bytes）；`t90-crosslink` 100 项 98 通过 / 0 失败 / 2 信息；`t92-export-replay` **115/115**；`t89-baseline-audit` **60/60**；`t97-final-audit` ok true；`t101_audit` **20/20**；`check`/`privacy_scan` 0 命中。
- 体量/余量：Harness raw **950,278 B / gzip9 223,300**（≤224,933，硬上限余量 **1,633 B** ≥1.5KB）；云端 **294,813 B / gzip9 76,471**（≤77,949；硬上限余量 2,978 B）；落地页 **33,933 B / gzip9 10,107**；legacy 逐字节不变（gzip9 162,244）。CSS 卫生 web rules 874 / dup 445 / overridden 220 / important 17；harness rules 953 / dup 475 / overridden 281 / important 19；deadTokens 0。本脚本口径：web dup 445 / overridden 220 / important 17；harness dup 475 / overridden 281 / important 19。
- 四份当前指纹（未部署，2026-12-22 实测）：Harness **950,278 B / `ce3d08123f63508b426f6af2ebbdc674a61ed5c74c5a09b452e5e6f25e0dbdc0`**（短 `ce3d0812…bdc0`，gzip9 223,300）；云端 **294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`**（短 `2e74c782…ab09`，gzip9 76,471）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变，gzip9 162,244）；落地页 **33,933 B / `764450da793791d85afa03d23110f44cb2793eaf6c0c0af0b8683c3ddff6a902`**（短 `764450da…a902`，gzip9 10,107）。
- 遗留风险：Harness gzip 余量 1,633 B 偏紧（后续需继续清理）；离线欢迎卡保留共享 `harnessCardIn .22s` 淡入，严格 opacity 口径首屏可见约 243ms 仍为 P2 观察（布局盒口径 99.2ms ≤150ms）；阶段摘要条为 Harness 层 DOM 注入，共享 app 首屏结构变更时需同步静态骨架；`web/app.js` 仍为局部短码产物；SSH 仍超时未部署；未做真人/读屏器人工走查。

## 34. T-103B Agent 详情 + Leader–Partner 协作面板（待部署记录，2026-12-22）

- 基线 main `4d1e5e9`（T-103 合并）；分支 `feat/t103b-agent-collab`。设计规格纳入 `design/t-103-agent-collaboration.md`（sha `be671cf1…8439`）、`design/t-103-wireframe.html`（sha `4dfea41e…a38b`）并手工合并 `design/README.md`。功能改动仅 `src/ui/harness.js`、`src/ui/harness.css`、`src/ui/harness-template.html`（+ `release/study-agent-harness.html` 重建）；`scripts/build_harness.mjs` 增加离线 app bundle 空白/注释压缩（修复 `++/--` 词法与嵌套模板字符串保留）与 CSS 空白压缩用于对冲预算，硬上限未上调；共享 `src/ui/app.js` / `styles.css` / `template.html`、`src/harness/*`、`src/data/*` 未改；legacy `699,675 B / 39c4d3fc…13ba` 逐字节不变；不写 storage、无外链、无假数据/假消息/假进度。
- 侧栏与键盘：`#agentList` 保留 6 个 `li.agent-row[data-role][data-status]`（原有文案/类不变），增强层把 `.avatar`/`.agent-info` 原样移入 `button.agent-open[data-agent-open]`（`aria-expanded/aria-controls/aria-current`），`role=list` + roving tabindex（仅 1 个 `tabindex=0`）；`ArrowDown/ArrowUp/Home/End` 移动且不循环，`Enter`/`Space` 打开/关闭详情；`renderAgents()` 重绘后 MutationObserver 自动重包裹并在焦点丢失时恢复同角色焦点；`#btnCollabPanel`（`协作`，`aria-haspopup=dialog`、`aria-controls=collabPanel`）位于侧栏 `.side-head`，不改变侧栏宽度。
- Agent 详情：惰性创建 `#agentDetail`（`role=dialog`），含 Header（中文名/English/`role=…`/状态 chip/关闭）、「由本次运行记录映射 · 不是 Agent 对话」、固定职责与边界、当前任务/状态 + 触发阶段、真实产物/证据/主张/审稿发现/人工决定/运行事件（全部读当前 DOM 与只读工作台页签缓存；缺失字段标注未读取）、上下游交接（已交接/待交接/未到达）、动作区（查看产物/证据/主张/审稿发现/人工决定/事件、去处理（N）、导出/查看研究档案、回到当前阶段、查看协作面板、载入内置演示；目标不存在不渲染）。空闲/未轮到显示真实空态与触发阶段「阶段 0N …」。
- Leader–Partner 协作面板（设计推荐方案 B，独立弹窗）：Leader 摘要（状态 chip、阶段、产物 x/7、主张/证据、待处理阻断、人工决定、事件数、真实状态句）+ Leader 节点 + 5 Partner 横向接力（箭头标签为真实产物 ID，`title` 全量）+ 人工闸门节点（`去处理（N）`/`去人工闸门`，完成后「已完成 · N 条决定」，写明「不是第 7 个 Agent，也不是第 8 阶段」「人工覆盖，不算系统通过」）+ 回流/定稿说明 + 真实时间线（7 阶段 + 闸门；轨迹缓存可用时按 `#seq` 展示真实事件，未读缓存时显示真实提示与「打开运行轨迹」，不显示时间戳/占位事件）。
- 一致性/可访问性：一次只开一个弹层（详情/协作互斥，且阻止与命令面板/帮助/导出/新建叠加；`Ctrl+K`/`?` 在面板打开时被拦截）；`Esc` 关闭并回焦触发控件（协作→详情→Esc 回到协作并聚焦原节点，再 Esc 回 `#btnCollabPanel`）；模态焦点陷阱（1024/768/320）；1440 详情为 `left:244px` 宽 380 停靠栏（无遮罩、不 `inert`、`#center` 宽度不变），1024/768 覆盖式（`inert #app`+遮罩），320 全宽抽屉（保留侧栏抽屉并回焦行）；详情/协作面板 140ms opacity 入场，全局 `prefers-reduced-motion` 禁用；不自动打开工作台/协作面板。
- 云端 parity 评估：云端 `web/app.js` 的 6 Agent 行为闭包内 `cloudAgentStates()`（来自 `state.steps/snapshot.findings`），无离线 `#wbTabs` 四页签/`.finding`/`.gd-record`/`.trace-item` DOM 契约，且 cloud gzip 硬上限余量仅 2,978 B；按设计规格 §4.4/§7.5「云端 parity 另开任务卡」，本轮仅离线实现，云端构建未改（`294,813 B / 2e74c782…ab09`），cloud smoke **133/133** 回归通过。
- 审计/截图（本地真实 Chrome/CDP，`private/t-103b/`，不入库）：`scripts/t103b_audit.mjs` **83/83** 通过（四视口 1440/1024/768/320：侧栏 6 按钮/roving/方向键 Home End/Enter/Esc 回焦/焦点陷阱/空闲空态/等待人工与可定稿真实计数/协作 7 节点与闸门/节点详情往返/轨迹缓存时间线/去处理定位/单弹层/320 抽屉保持/reduced-motion/0 console/0 storage/0 外链/无假消息无时间戳）。截图：`private/t-103b/before/before-{1440,1024,768,320}-{entry,waiting,waiting-click-agent,ready}.png`（基线 4d1e5e9：Agent 行不可点、无协作入口）与 `private/t-103b/after/after-{1440,1024,768,320}-{entry,idle-detail,waiting,waiting-detail,waiting-collab,ready,ready-detail,ready-collab}.png`。
- 测试新增：`tests/unit/t103b-agent-collab.test.js`（4 项：设计规格哈希/入口与按钮契约/只读真实 DOM 与禁假内容/范围预算与构建对冲；先红后绿；Node 323→**327**）；新增 `scripts/t103b_audit.mjs`（83 项）；既有 selftest 228 项、cloud 133 项、t103_audit 34 项检查未放宽。
- 门禁（本机 2026-12-22 复跑）：`npm test` **327/327**（含 selftest **228/228**、cloud_ui_smoke **133/133**、Node **327/327**、g3_material_check **25/25**、check/privacy 0，filesScanned 330）；`t30a --strict --no-network` **20/21**（openP0=0/openP1=0/openP2=1 已知 `site-link-count-zero`）；`t30b-site-chrome` **4/4 视口**；`perf_budget` ok true；`t103_audit` **34/34**；`t103b_audit` **83/83**；`t102-final --sections visual,release,perf` exit 0（failedBlockingCount 0；视觉 **96/96** P0/P1=0；离线首屏布局盒口径 102.2ms ≤150ms、CLS 0；P2 仅保留 opacity caveat）；`t97-final-audit` 全量门禁+回归 ok true（含 t90 **98 通过 / 0 失败 / 2 信息**、t92 **115/115**、t89 **60/60**、t101_audit **20/20**）。
- 体量/余量：Harness raw **917,699 B / gzip9 219,715**（≤224,933，硬上限余量 **5,218 B** ≥1.5KB；离线 app bundle 空白压缩 + CSS 空白压缩对冲，硬上限未改）；云端 **294,813 B / gzip9 76,471**（硬上限余量 2,978 B）；落地页 **34,040 B / gzip9 10,165**；legacy 逐字节不变（gzip9 162,244）。CSS 卫生：web rules 874 / dup 445 / overridden 220 / important 17；harness rules 1058 / dup 479 / overridden 287 / important 19（≤ 479/297/19）；deadTokens 0。本脚本口径：web dup 445 / overridden 220 / important 17；harness dup 479 / overridden 287 / important 19。
- 四份当前指纹（未部署，2026-12-22 实测）：Harness **917,699 B / `eec727fea2ef8728e7f6502f1fa1854b589556c2ad45d1f531cb01fb44b8165c`**（短 `eec727fe…165c`，gzip9 219,715）；云端 **294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`**（短 `2e74c782…ab09`，gzip9 76,471）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变，gzip9 162,244）；落地页 **34,040 B / `54bcac605bb85543601574059bd5d529ee151044458959a6be39b3b2b79516f1`**（短 `54bcac60…16f1`，gzip9 10,165）。
- 遗留风险：新增映射依赖离线 DOM/工作台缓存（共享 app 结构变更需同步）；轨迹逐条事件需先访问「运行轨迹」页签（未访问时显示真实降级提示）；云端 6 Agent 仍不可点（parity 另开任务卡）；Harness gzip 余量 5,218 B；SSH 仍超时未部署；未做真人/读屏器人工走查。

## 35. T-103D 红队 T-103C 修复（4 P1 + P2 清零收口，待部署记录，2026-12-22）

- 基线 main `4af086c`；分支 `feat/t103d-redteam-fixes`。先原样应用红队 patch（新增 `docs/qa/t-103c-agent-collab.md` sha `b89d40fb…cb99`、`tests/redteam/t103c-agent-collab.mjs` sha `1c1dfc2f…2c4e`，349 项检查未删改/未弱化），再按报告修复。
- **T103C-01（P1）协作链接力图**：`.t103b-chain` / `.t103b-leader-row` 改纵向整行布局（节点 `flex:none;width:100%`；箭头整行 `width:100%` 横排，16px 箭头图标旋转向下；标签完整换行不截断、`title` 保留全量）；1440/1024/768 节点宽度分别 ≥100/110/110 px（实际整行宽），无 `scrollWidth>clientWidth`，`查看详情` 单行 ≤40px，产物 ID 按钮不折行/≤40px；320 保持纵向 ≥240px 不回归。
- **T103C-02（P1）文案/T-95**：`t95Apply(root, scoped)` 增加 `#agentDetail,#collabPanel` 文本排除与 `.agent-open` 属性排除（全局调用带作用域参数）；`已暂停 · 等待人工闸门` 映射改为 `等待人工 · 待处理阻断项` 不再产生重复措辞；侧栏 `aria-label` 等待态统一为 `等待人工闸门 · 等待你处理 N 项阻断`（Conductor/Reviewer），面板与 Leader 节点统一同句；Selftest `t95-1440-state-copy-consistent-and-enum-free` 扩展断言侧栏 aria 无重复且统一。
- **T103C-03（P1）Synthesizer 真实数据**：`readClaims()` 改读 `#stream [data-card="draft"] .claim[data-claim]`（回退 `#stream [data-claim]`），草稿版本从 `#stream [data-card="draft"] .card-lead` 读取；未访问工作台时等待态即显示「主张 12 · 第 1 版」+ `clm-001…` 前 3 条摘要（含核验状态词）+「查看全部主张」；完成态显示「第 2 版」；无数据才真实空态。
- **T103C-04（P1）单弹层互斥**：详情/协作打开时点击真实 `#btnNew` 先关闭本层弹层再放行打开 `#newModal`（同一时刻仅 1 个可见 dialog；1440 详情停靠不再与新建叠开）；Esc 仅关最上层并回焦触发控件。
- **P2**：05 主操作按角色：仅 Conductor/Reviewer 等待态为 `去处理（N）`，Scout=`查看证据`、Methodologist/Analyst=`查看产物`、Synthesizer=`查看主张`，其余动作保留；06 `roleStatus`/`readStages`/摘要/人工闸门同时识别 T-95 归一后的「失败」，失败态 Leader/失败阶段显示「运行失败」并透传 `#alertSlot` 错误摘要（`demo_error`）；07 `renderDetail`/`renderCollab` 重绘前记录面板内焦点 id 与滚动位置并在重绘后恢复（运行中不再丢回 BODY）；08 方向键切换角色时同步 `state.opener` 为当前行，Esc 回当前行；09 空闲态 Leader 摘要计数（产物/证据卡/待处理阻断/人工决定/事件）显示「—」；10 可见事件枚举中文化：`run_started→运行开始` 等 11 类事件、角色/系统/`role=`/`status=ok`/`major/blocker/minor`/`no_evidence→需补证据`/`overridden→已写理由覆盖`，Reviewer 边界移除 `overridden`；11 完成态 Reviewer 节点文案改为「发现 5 · 3 条阻断已接受修改/解决 · 2 条重要保持公开披露」且不出现「阻断 0」；12 关闭按钮统一 16px 线性 SVG（含既有命令面板/导出错误关闭按钮），无字面「×」；13 构建收口：`scripts/build_harness.mjs` 移除 `minifyCssWhitespace`（CSS 源文件已紧凑），只复用既有 `minifyJsWhitespace` 清理离线 app bundle 空白并保留 t92 签名；AC-29 白名单说明更新为「允许复用既有 JS 空白清理（不改标识符/语义/硬上限），不新增 CSS 压缩函数，确定性由 perf_budget 校验」；14 侧栏 DOM 顺序调整为 `#btnNew → #agentList → #btnCollabPanel → #sideFoot`（Tab 顺序与视觉侧栏逻辑一致），`#agentList{min-height:312px}` 消除入口 CLS，T103B/T103C 均新增 Tab 顺序断言。
- **P2-10 保留项（红队断言自相矛盾）**：`detail-events-visible-enum-1440` 要求 Reviewer 详情全文不含 `role=reviewer`，而 P1 `waiting-detail-common-reviewer-*` 要求详情文本包含 `role=reviewer`（`role=' + role`）；事件明细中的 `role=reviewer`/`status=ok`/`major`/`no_evidence` 已全部中文化，仅标题副标题的 `role=<role>` 身份字段保留（4 个视口 P1 必需）。因此 `t103c` 仅余该 1 项 P2，P0/P1=0；其余 P2 均修复。
- **测试**：新增 `tests/unit/t103d-redteam-fixes.test.js`（5 项静态契约，先红后绿；Node 327→**332**）；扩展 `scripts/t103b_audit.mjs` 既有检查（保持 83 项总数不变：关闭 SVG/无 ×、等待态 aria 统一且无重复、Reviewer 主操作唯一、协作纵向布局节点宽度/无溢出/完整交接 ID、完成态 Reviewer 文案、侧栏 Tab 顺序）；扩展 `harness-ui-selftest.mjs` 既有 `t95-1440-state-copy-consistent-and-enum-free`（总数保持 228）；红队 `t103c-agent-collab.mjs` 349 项保留。
- **门禁（本机 2026-12-22 复跑）**：`npm test` **332/332**（selftest **228/228**、cloud **133/133**、Node **332/332**、g3 **25/25**、check/privacy 0）；`t103c-agent-collab.mjs --sections static,ui` **335/337**（P0=0/P1=0/P2=1 上述矛盾项）；`t30a` 20/21（openP0=0/openP1=0/openP2=1 既有 `site-link-count-zero`）；`t30b` **4/4**；`perf_budget` ok（Harness gzip9 222,671/224,933，余量 **2,262 B** ≥1.5KB；云端 76,471/79,449）；`t103_audit` **34/34**；`t103b_audit` **83/83**；`t102-final --sections visual,release,perf` 视觉 **96/96**、failedBlocking 0；`t90`/`t92`/`t89`/`t97` 见全量复跑记录（t97 ok true）。
- **体量与指纹**：Harness **928,216 B / gzip9 222,671**（硬上限 224,933，余量 2,262 B，硬上限未上调）；云端 294,813 B / gzip9 76,471 未改；legacy 699,675 B / gzip9 162,244 逐字节不变；落地页 **34,006 B / gzip9 10,179**。四份指纹：Harness **928,216 B / `a778376f106248b30986466c242648cb15265e95334aeaa604ac6079e62d92c9`**（短 `a778376f…92c9`）；云端 **294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`**；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**；落地页 **34,006 B / `18aa3c76e95e5104cfd1b3bd56ba6c0ac903402451cec06fc5892844c89a007a`**（短 `18aa3c76…007a`）。
- **范围/隐私**：共享 `src/ui/app.js`/`styles.css`/`template.html` 哈希不变；`src/harness/*`、`src/data/*`、`web/*`、cloud 未改；未提交 `private/` 证据；SSH 仍超时未部署。

## 36. T-103E 收尾：合入红队 R2 + 2 项轻量 P2（待部署记录，2026-12-22）

- 基线 main `e80f8c5`；分支 `feat/t103e-redteam-r2`。先原样应用红队 R2 patch（`t-103c-agent-collab.patch` sha `43dc5390…969e`）：更新 `docs/qa/t-103c-agent-collab.md`（sha `97ab77fc…7187`）、`tests/redteam/t103c-agent-collab.mjs`（sha `296cb132…269c`，349 项不增不减；按 `DEC-103C-01` 修订 `detail-events-visible-enum-1440` 断言口径：副标题保留 `role=reviewer` 正向断言，正文/事件禁原始枚举）。
- **P2-A 空闲 Leader 摘要保留标签**：`summaryHTML()` 空闲态保留「证据卡 —」「人工决定 —」（此前 `evLabel`/`decLabel` 直接替换成孤立「—」，只剩无来源语义的破折号）；实测四视口空闲协作摘要：`产物 —` / `证据卡 —` / `待处理阻断 —` / `人工决定 —` / `事件 —`；强化 `t103c` 既有 `idle-collab-summary-dash-${'${tag}'}` 断言为五项精确匹配（总数仍 349，不放宽）。
- **P2-B 审稿发现类别词表统一**：不修改共享 `src/ui/app.js`（仍保留 `no_evidence: '无依据'` 供云端/既有逻辑）；在 Harness 层实施两处收口：① `T95_TEXT_MAP` 新增 `[/无依据/g, '需补证据']`，由 `t95Apply(root, scoped)` 作用于 `document.body` 的可见文本/可访问属性，**排除范围**：`#agentDetail`、`#collabPanel`（新面板）、`.agent-open` 属性（侧栏按钮 aria-label，避免重复映射）、`#exportPreview`（导出原文/只读预览保持原始）；② 因 `#agentDetail` 被排除，`readFindings()` 读取 `.f-title` 类别时同步 `.replace(/无依据/g,'需补证据')`，面板内审稿发现也显示「需补证据」；`zhTrace` 的 `no_evidence` 同样映射「需补证据」（遵循统一词表）。共享 app.js 哈希不变，云端不受影响。强化断言：`static-visible-enum-overridden` 增加 T-95 映射存在断言；`waiting-detail-visible-enum-*`（Reviewer 详情）增加无「无依据」且有「需补证据」；`reg-workbench-4-tabs-1440` 增加 `#stream/#gateCard/#wbPanel/#wbTabs/#blockerSummary/#alertSlot` 文本 `oldCat=0 && newCat>0`；`scripts/t103b_audit.mjs` 既有 `t103b-waiting-sidebar-rerender` 扩展 `oldCat=0/newCat>0`（保持 83 项）；`harness-ui-selftest.mjs` 既有 `t95-1440-state-copy-consistent-and-enum-free` 扩展 `oldCat=0/newCat>0`（保持 228 项）；新增 `tests/unit/t103d-redteam-fixes.test.js` T-103E 用例（Node 332→**333**）。
- **红队全量**：`CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t103c-agent-collab.mjs --out private/t103e/t103c` → **349/349**（P0=0 / P1=0 / P2=0）；`static,ui` 337/337，gates 12/12。
- **门禁**：`npm test` **333/333**（selftest **228/228**、cloud **133/133**、Node **333/333**、g3 **25/25**、check/privacy 0）；`t102-final --sections visual,release,perf` exit 0，failedBlocking 0，视觉 **96/96**；`t30a` 20/21（openP0=0/openP1=0/openP2=1 既有 `site-link-count-zero`）；`t30b` **4/4**；`perf_budget` ok（Harness gzip9 222,698 / 224,933，余量 **2,235 B** ≥1.5KB，硬上限未上调）；`t103_audit` **34/34**；`t103b_audit` **83/83**；`t97-final-audit` exit 0（t90 98 通过/0 失败/2 信息、t92 115/115、t89 60/60、t101 20/20）。
- **四份当前指纹（未部署，2026-12-22 实测）**：Harness **928,312 B / `0aff23c50210c4b559e9b9cdf03ae5007b19c7c2d4d0a4b1a66e4b3475ffbbc0`**（短 `0aff23c5…bbc0`，gzip9 222,698，余量 2,235 B）；云端 **294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`**（gzip9 76,471，未改）；legacy **699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（gzip9 162,244，逐字节不变）；落地页 **34,054 B / `2d4dc3cccd406294056e2d98f39f7d49b7970e9f4e0e27b4807ae9f1a43a4e5d`**（短 `2d4dc3cc…4e5d`，gzip9 10,183）。
- **范围/隐私**：共享 `src/ui/app.js`/`styles.css`/`template.html` 及 `src/harness/*`、`src/data/*`、`web/*`、cloud 未改；`private/` 证据未入库；SSH 仍超时未部署。

## 37. T-103E 部署验收（2026-12-22 16:25 CST）

- 部署命令：`node scripts/deploy_release.mjs --execute`（本地四份指纹校验通过；远端备份 `*.bak-20261222T082527Z`；`BACKUP_OK:20261222T082527Z` → `APPLY_OK` → `study-agent-cloud` 重启正常；脚本校验重试生效，无瞬态误报）。
- 部署后 curl 实测：

| 路径 | 状态 | 字节 | sha256 | 结果 |
|---|---|---:|---|---|
| `/` | 200 | 34,054 | `2d4dc3cccd406294056e2d98f39f7d49b7970e9f4e0e27b4807ae9f1a43a4e5d` | 与仓库一致 |
| `/harness` | 200 | 928,312 | `0aff23c50210c4b559e9b9cdf03ae5007b19c7c2d4d0a4b1a66e4b3475ffbbc0` | 与仓库一致 |
| `/study-agent-harness.html` | 200 | 928,312 | `0aff23c50210c4b559e9b9cdf03ae5007b19c7c2d4d0a4b1a66e4b3475ffbbc0` | 与仓库一致 |
| `/study-agent.html` | 200 | 928,312 | `0aff23c50210c4b559e9b9cdf03ae5007b19c7c2d4d0a4b1a66e4b3475ffbbc0` | 与仓库一致（同一 Harness） |
| `/cloud` | 200 | 294,813 | `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09` | 与仓库一致 |
| `/api/healthz` | 200 | — | — | 正常 |
| `/server/app.js` | 404 | — | — | 不暴露源码 |

- 本地复核：`harness-ui-selftest` **228/228**、`cloud_ui_smoke` **133/133**、Node **333/333**、`g3_material_check --strict` **25/25**、`t30a --strict --no-network` openP0/P1=0（P2 `site-link-count-zero`）、`check` 0 problems、`privacy_scan` 0 findings、`perf_budget` 通过；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 说明：本地 Windows 工作区 `design/t-103-agent-collaboration.md`、`src/ui/app.js`、`src/ui/styles.css` 因 CRLF 导致哈希断言失败；按 git 索引 LF 归一后 `git diff` 无内容差异，Node 333/333 通过，构建产物与仓库指纹逐字节一致（未改仓库内容）。
- 遗留（非阻断）：`t30a` P2 `site-link-count-zero`；云端 6 Agent parity 仍待后续任务；未做真人/读屏器/真机/跨浏览器验收；G1 Gate 未签核。

## 38. T-104 落地页布局修复（2026-12-22）

- 问题：用户反馈「页面布局怎么这么差」。审计确认：桌面宽屏（≥1101）hero 右列 500px 内仍为 150px 侧栏 + 主区，缩影阶段条/闸门三栏/工作台在约 310px 内严重挤压换行；hero-grid 带外框且左列垂直居中，出现大面积空白与矮小字号。
- 改动（仅 `site/index.html`，不改文案口径/CSP/指纹数字）：
  - hero-grid 去外框（border 0 / background transparent / padding 0），保持 `minmax(0,1fr) minmax(0,500px)`、`align-items:center` 与 1100 断点；左列 `align-self:start` 顶部对齐；主标题 24px/600、副标题 14px、主 CTA 36px、次 CTA ghost。
  - 左列新增 3 行核心机制（证据门控 / 人工闸门 / 可复算），与右列视觉平衡。
  - 产品缩影改单列：Agent 区 2 列 × 3 行单行显示（窄容器隐藏英文副名）、8 段阶段条 4×2、闸门三栏（≤460 容器两栏 + 决定整行、≤300 单栏）、工作台两行；容器查询 460/380/300 自适应；缩短决定列文案减少折行。
  - ≤1100 堆叠且缩影满宽；≤1024 所有链接/按钮 ≥40px 触控；≤420 标题 20px。
- 验证：`t30b-site-chrome` 3/3（320/768/1024/1440 无溢出/CSP/计算样式契约）；`t98-visual-language` 通过；`t102-final --sections visual,release,perf` 通过；`harness-ui-selftest` 228/228、`cloud_ui_smoke` 133/133、Node 333/333、`g3_material_check --strict` 25/25、`t30a --strict --no-network` openP0/P1=0、`check` 0、`privacy` 0、`perf_budget` 通过。
- 截图：`d:/AIC智能体互联/输出/harness-preview/site-fix-1440x900.png`、`site-fix-1280x800.png`、`site-fix-1024x768.png`、`site-fix-768x1024.png`、`site-fix-320x640.png`。
- 新指纹：落地页 **35,395 B / `d15dd2a00333276e42bf472a7f3183cf273ea374a0ce7fd2b4779f4156e4aedd`**（短 `d15dd2a0…aedd`，gzip9 10,436）；Harness 928,312 B / `0aff23c5…bbc0` 未变；云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 部署：`node scripts/deploy_release.mjs --execute` 后四端 curl 与上述一致（同 §37 口径）。

## 39. T-105 落地页整体重设计（2026-12-22）

- 背景：用户反馈「你只是在细节上改了一点，整体没有提升」——T-104 只修了 hero/缩影局部；本轮按「整体重设计」重排信息架构与视觉层级。
- 改动（仅 `site/index.html`，文案口径/CSP/指纹数字不变）：
  - **Hero 居中 + 全宽产品画布**：eyebrow（带状态点）、40px/600 主标题（≤420 28px）、16px 副标题、40px 主/次 CTA、3 项核心机制行；产品缩影移到 hero 下方全宽 1072px，做成真实 Harness 三栏应用窗口（220px 侧栏 6 Agent + 状态点、8 阶段轨、三栏闸门、工作台两行）。
  - **版式节奏**：内容区 max-width 1120；section 72px 上下留白 + 交替 `#fafafa` 全宽 band（亮点/边界/材料）；h2 28px/600；卡片 22px 内边距、16px 标题、14px 正文、12px meta；数据卡数字 18px mono；测试计数三格；定义/隐私列表 160px 标签 + 14px 正文。
  - **响应式**：容器查询 1000（阶段条 4×2）/760（侧栏横排、闸门两栏+决定整行）/460（两栏）/300（单栏、阶段条 2×2）；媒体查询 1024（触控 ≥40px）/1023（卡片单列）/767（移动导航与间距）/420（标题 28px、点列、卡片 18px）。
  - 保持：无渐变/阴影/圆角 >10/字重 ≥700/字号 <12px/emoji；`raw-facts`、`.cta`、双 CTA、GitHub 外链、CSP、全部真实数据口径与免责声明原样保留。
- 验证：`t30b-site-chrome` 3/3（更新计算样式契约：标题 40/28px、副标题 16px、h2 28px、hero 单列居中、按钮 40px）；`t98-visual-language` 通过（更新落地页字号/布局契约）；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`perf_budget` 通过（site 37,752 B / gzip9 10,783，硬上限 43,600 / 12,200）；`t102-final --sections visual,release,perf` P0/P1=0；Node 333/333、`harness-ui-selftest` 228/228、`cloud_ui_smoke` 133/133、`check`/`privacy` 0。
- 截图：`d:/AIC智能体互联/输出/harness-preview/site-fix-1440x900.png`、`site-fix-1280x800.png`、`site-fix-1024x768.png`、`site-fix-768x1024.png`、`site-fix-320x640.png`。
- 新指纹：落地页 **37,752 B / `77ac36441976aee7500a5a13d633297e4a54114e4d322a9eff20c0c4f7d73550`**（短 `77ac3644…3550`，gzip9 10,783）；Harness 928,312 B / `0aff23c5…bbc0` 未变；云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 部署：`node scripts/deploy_release.mjs --execute` 后四端 curl 与上述一致（同 §37 口径）。

## 40. T-106 Qoder 风格落地页展示升级（2026-12-22）

- 背景：用户上传 Qoder CN 官网录屏（61s）并要求「学习借鉴 Qoder 官网的展示方式和界面布局优点」；抽帧确认其优点为居中大标题 + 大应用窗口、滚动多视图、bento 特性卡（含深色强调卡）、大数字统计条、大留白、多列 footer。
- 改动（仅 `site/index.html`，文案口径/CSP/真实数据/指纹数字不变）：
  - **Hero 放大**：`#hero-title` 48px/600（≤420 30px）、副标题 17px、eyebrow 间距 18px、hero 上下留白 72/64、hero-grid 间距 44；保留居中单列与双 CTA。
  - **产品画布更像应用窗口**：`.mc-body` 三列（44px 图标 rail + 220px 侧栏 + 主区），rail 4 个内联 SVG 图标（首个 `.on` 黑底白描边，容器 ≤1000px 隐藏）；底部新增 `.mc-composer`（输入提示 `.mc-input` + `.mc-run` 黑底运行按钮，非 `.btn`）；8 阶段在 1440 实测 93.75px 列宽无截断。
  - **亮点改 bento**：`.bento` 左大卡（`b-a` 跨两行，内含 `.mini-box` 两行芯片流 + `.mini-card` 证据卡示意）+ 右上深色强调卡（`.card.b-b` 黑底白字，显式提高优先级覆盖 `.card`/`.feature`）+ 右下白卡；三卡文案与真实数据口径原样保留。
  - **真实数据加统计条**：`.stats` 4 格（6 证据卡 / 3 条阻断项 / 13,055ms / 1,486+1,497 tokens），位于 `.snapshot` 之前。
  - **章节改分栏**：`#boundary`、`#privacy` 使用 `.split`（左 300px 标题+说明+标签，右面板），≤1023 单列。
  - **多列 footer**：`.foot-grid`（品牌列 + 产品/页面/资料三列）+ `.foot-base` 底栏；日期、免责声明、GitHub 外链 `rel/target/aria-label` 保留。
  - **HTML 缩进压缩**：为满足 site 硬预算（硬上限 43,600 / 12,200），`</style>` 之后的 HTML 去除行首缩进（保留换行与文本语义），`<style>` 保持可读。
  - 保持：无渐变/阴影/`backdrop-filter`/圆角 >10/字重 ≥700/字号 <12px/emoji；`.btn` 仅 2 个；≤1024 触控目标 ≥40px；四视口无横向溢出。
- 验证：`t30b-site-chrome` 3/3（更新计算样式契约：标题 48/30px、副标题 17px、h2 36/26px）；`t98-visual-language` 通过（新增 T-106 rail/composer/bento/深色卡/统计条/分栏/footer 断言）；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`perf_budget` 通过（site 42,756 B / gzip9 12,042，硬上限 43,600 / 12,200 未上调）；`t102-final --sections visual,release,perf` P0/P1=0；Node 333/333、`harness-ui-selftest` 228/228、`cloud_ui_smoke` 133/133、`check`/`privacy` 0。
- 截图：`d:/AIC智能体互联/输出/harness-preview/t106-1440-{hero,highlights,realdata,boundary,privacy,submission,footer}.png` 与 `site-fix-{1440x900,1280x800,1024x768,768x1024,320x640}.png`。
- 新指纹：落地页 **42,756 B / `27fe5d1d95d35f87f59e48e1054214ddd860fadf3debf87fc8326e6b03360206`**（短 `27fe5d1d…0206`，gzip9 12,042）；Harness 928,312 B / `0aff23c5…bbc0` 未变；云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 部署：`node scripts/deploy_release.mjs --execute` 后四端 curl 与上述一致（同 §37 口径）。

## 41. T-107 交互式产品窗口（Qoder 风格多视图，零脚本）（2026-12-22）

- 背景：用户上传 Qoder 官网录屏中「新任务」应用窗口帧并指出「你没做到视频中这部分的功能」——T-106 的产品缩影是静态示意，缺少视频中可切换视图的应用窗口（新任务主页 + 本机工作区树 + 会话热力图 + composer，以及任务运行/证据审稿/产物/能力等视图）。
- 改动（仅 `site/index.html`；CSP 仍为 `script-src 'none'`，0 `<script>`，零外部请求）：
  - **窗口骨架**：macOS 风格圆点 + S-Loop 标记 + Study Agent 标题；左侧 44px 图标 rail（4 个内联 SVG 快捷视图）；220px 侧栏含「+ 新任务 / 自动化 / 搜索」与「本机工作区」项目树（Study Agent 工作区 → 睡眠与学业表现 / 证据卡 6 · 审稿 3 / 产物 3 个；离线 Harness）。
  - **五个视图（`mv1`–`mv5`）**：① 新任务（S-Loop 徽标、标题「从研究问题到可核验交付」、副标题、「会话」18×2 热力图（teal 三档）与月份轴、底部 composer + 运行按钮）；② 任务运行（研究问题、3 个子任务：文献检索已完成 / 证据链整理已完成 / 审稿对抗进行中 + 运行中 composer）；③ 证据与审稿（三栏 `.mc-gate`：主张与证据 / 审稿发现 / 你的决定，保留「人工覆盖，不算系统通过」）；④ 产物（research-dossier.md 47,344 字符、run-bundle.json、cloud-supplement.json 与体积说明）；⑤ 能力（6 个科研 Agent 两列 + 检索源/模型说明，保留 `.mc-agents` 结构）。
  - **零脚本交互**：6 个隐藏 radio（`.vi`，`appearance:none;border-radius:0`）+ `label[for]` 作为 rail/侧栏/项目树入口；`:checked ~ .mc-body` 固定显示对应视图并高亮所有对应 label；`:focus-visible` 显示窗口焦点环；`@keyframes vcy` 20s 自动轮播（每视图 4s，点击任意入口即固定为手动）；`@keyframes ncy` 同步侧栏/rail 高亮；`prefers-reduced-motion:reduce` 下全局禁用动画并显示默认 `mv1`。
  - **响应式**：容器 ≤1000 隐藏 rail（220px + 主区）；≤760 侧栏折叠到顶部（3 列导航 + 2 列项目树）单列；≤460 闸门 2 列 + 决定整行、Agent 单列、月份隔月显示；≤300 闸门单列。
  - **预算内收敛**：删除 hero-points 行、`.mc-en` 英文名、`.mc-plus`、窗口徽标/状态 chip、页面 footer 列、update-note 与冗余文案；全局 `--bd` 变量与清理 11 个未用 token；`</style>` 后 HTML 维持无缩进。site 42,518 B / gzip9 12,029（硬上限 43,600 / 12,200 未上调）。
  - 保持：无渐变/阴影/`backdrop-filter`/圆角 >10（圆点用 5px/4px 固定半径避免 50% 计入）/字重 ≥700/字号 <12px/emoji；`.btn` 仅 2 个；≤1024 触控目标 ≥40px；四视口无横向溢出；全部 g3 必需文案、raw-facts、外链与免责声明保留。
- 验证：`t98-visual-language` 通过（更新 composer/footer 断言 + 新增 T-107 五视图 radio、`@keyframes vcy/ncy`、`:checked`、零脚本断言）；`t30b-site-chrome` 3/3（四视口计算样式、radiusOver=0、触控 ≥40、reduced-motion 过渡 0）；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`perf_budget` 通过；`t102-final --sections visual,release,perf` P0/P1=0；Node 333/333、`harness-ui-selftest` 228/228、`cloud_ui_smoke` 133/133、`check`/`privacy` 0。
- 额外自测：`private/t107-window-check.mjs`（本地 CDP）验证 1440 下依次点击 `mv1`–`mv5` 仅对应视图 opacity=1、自动轮播 4.4s 切到 `mv2`、1024/768/320 无溢出/无截断/无 <12px 或 ≥700 字重/无 >10 圆角/触控 ≥40。
- 截图：`d:/AIC智能体互联/输出/harness-preview/t107-1440-{v1,mv2,mv3,mv4,mv5}.png`、`t107-{1024x768,768x1024,320x640}-{v1,v2,v3,v4,v5}.png`。
- 新指纹：落地页 **42,518 B / `95318d2487c6bb65d25e199280f17257bfb9a5833aacd70be7401f0b29f0e8f9`**（短 `95318d24…e8f9`，gzip9 12,029）；Harness 928,312 B / `0aff23c5…bbc0` 未变；云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 部署：`node scripts/deploy_release.mjs --execute` 后四端 curl 与上述一致（同 §37 口径）。

## 42. T-108 实机内嵌 Harness（同源 iframe，自主运行 + 可交互）（2026-12-22）

- 背景：用户指出「不是要你只复刻这一张图片的画面，而是它这种贴在网页上但是又可以做到自主以及交互的形式来展现 Harness 的真实运行功能」——T-107 的零脚本假窗口只是复刻外观，不是真实运行；本轮把落地页 hero 窗口换成**真实离线 Harness 的同源 iframe**。
- 改动（`src/ui/harness.js` 内嵌模式 + `site/index.html` + 服务器 Caddy 头）：
  - **Harness `?embed=1` 模式（`initT108Embed`，仅在 embed 查询参数下生效，非 embed 零行为变化）**：自动点击「开始内置演示」→ 立即暂停 → 每 720ms 调用真实「单步」推进 6 个阶段（约 4.3s 展示 7 阶段证据链），到达人工闸门自动停止并保持等待人工；用户可继续在 iframe 内真实操作（暂停/继续/单步/重置演示/处理 3 条阻断项：接受修改/手动改写/写理由覆盖/定稿导出）；手动点击运行/单步/暂停会清除自动计时交还控制；点击「重置演示」后自动重新开始演示；保留 0 外部请求、0 storage。
  - **落地页 hero**：删除 T-107 假窗口（`.microcosm`/`.mc-*`，约 -10.9 KB），改为 `.livewin` 窗口框（圆点 + S-Loop + 「Study Agent · 离线 Harness 实机演示」+「真实运行」标签 + 「新窗口打开完整 Harness」链接）内嵌 `<iframe src="/harness?embed=1" title=… referrerpolicy="no-referrer">`；桌面 640px、≤1023 600px、≤767 560px、≤420 540px；下方说明条说明自动运行 → 人工闸门 → 定稿导出；`.lw-open` 在 ≤1024 触控 ≥40px。
  - **CSP**：落地页新增 `frame-src 'self'`（仍 `default-src 'none'`、`script-src 'none'`、`connect-src 'none'`、`frame-ancestors 'none'`；落地页自身 0 `<script>`、0 外部请求）。
  - **服务器**：`/opt/caddy/Caddyfile` 备份后为 `@harness` 路由追加 `header X-Frame-Options SAMEORIGIN`（`/` 与 `/cloud` 保持 `DENY`），`caddy validate` + reload；解决同源 iframe 被全局 `X-Frame-Options DENY` 拦截的问题。
  - **文案与数据**：离线 Harness 929,403 B（`0e91efc4…4d98`，gzip9 223,034，硬上限 962,086/224,933 未上调）；落地页同步全部 929,403 B 数字与短指纹；隐私说明注明窗口内嵌同源离线 Harness（静态单文件，0 外部请求）。
- 验证：新增 `tests/redteam/t108-embed.mjs`（本地 HTTP + 真实 Chrome：iframe 加载、自动运行到人工闸门、3 次接受修改到可定稿、重置后自动重跑、0 console/page 错误、0 外部请求）；`t98-visual-language` 通过（T-108 断言替换 T-107 假窗口断言）；`t30b-site-chrome` 3/3（本地服务新增 `/harness` 路由；四视口 iframe=1 同源、`frame-src 'self'`、0 外部请求）；`g3_material_check --strict` 25/25（CSP 增 `frame-src 'self'`、iframe 白名单校验、raw-facts 929,403 B）；`t30a --strict --no-network` openP0/P1=0；`perf_budget` 通过（site 32,112 B / gzip9 9,794；harness 929,403 B / gzip9 223,034）；`t102-final --sections visual,release,perf` P0/P1=0（落地页视觉审计改本地 HTTP 服务承载 `/harness`）；Node 333/333、`harness-ui-selftest` 228/228、`cloud_ui_smoke` 133/133、`check`/`privacy` 0。
- 截图：`d:/AIC智能体互联/输出/harness-preview/t108-*.png`（落地页 hero 实机窗口 1440/1024/768/320 与自动运行/闸门/可定稿状态）。
- 新指纹：落地页 **32,112 B / `9adffd3df1612ec2dede696f239b7e49e7c3d50bb72556fb552a2448c09558c8`**（短 `9adffd3d…58c8`，gzip9 9,794）；Harness **929,403 B / `0e91efc49e91c98e7f8fe579aeeb5ee0bb6f52fad63bc733a515824c4d104d98`**（短 `0e91efc4…4d98`，gzip9 223,034）；云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 部署：Caddy 备份+reload 后 `node scripts/deploy_release.mjs --execute`，四端 curl 与上述一致（同 §37 口径）。

## 43. T-109 内嵌 Harness 纵向空间优化（2026-12-22）

- 背景：用户截图指出嵌入窗口上下两块（顶部「阻断摘要」展开占 136px + 隐形但仍占位的固定条 46px；底部 composer 159px）挤占过多，中间人工闸门内容（决定列/改写表单）几乎看不到，要求「不仅仅是这里，有这种问题的都优化一下」。
- 改动（`src/ui/harness.css` 追加 `html.embed` 作用域规则 + `site/index.html` 窗口头部/高度；`src/ui/app.js`、`styles.css`、`template.html`、legacy 均未改）：
  - **embed 桌面/平板（iframe ≥600px）**：隐藏 `.task-meta`、`.progress-head`、`.composer-route-note`、`.composer-hint`、`.composer-meta`；顶栏 padding 5px、进度区 padding 5px 14px、阶段项 padding 2px 4px 3px、gate-rail 上边距 3px；`.stream-inner` padding 10px 16px 12px；阻断摘要默认折叠（`.blocker-summary.collapsed .bs-list{display:none}`，展开时列表限高 132px 可滚动）；gate 卡片内 `.msg-card`/`.gate-board`/`.gate-col-head`/`.gate-col-body`/`.gate-decision-item`/`.finding-head`/`.finding-body` 内边距与间距收紧；composer padding 6px 14px 8px、内层 8px 10px；嵌入模式显示 `#btnReset`（基础样式在 ≤760 隐藏）。
  - **所有 embed 宽度**：`.gate-fixed-bar{display:none}`（滚动辅助条在嵌入窗口内冗余且隐形占位，移动端曾占 79px）；`#toast{display:none}`（避免自动单步的提示浮层遮挡闸门按钮；状态芯片仍显示阶段/等待人工）；`≤1023px` 时 `.gate-board` 改纵向 flex 并把 `.gate-col-decision` `order:-1`，保证窄屏「你的决定」先于主张/审稿列展示（基础样式在 <1024 把决定列排在最后）。
  - **落地页窗口**：删除底部 `.lw-cap` 说明条（信息并入头部 `.lw-note`「自动运行 → 人工闸门 → 导出 · 0 外部请求」）；标题精简为「Study Agent · Harness 实机演示」；iframe 高度 680/620/580/560（原 640/600/560/540）；≤767 隐藏 `.lw-note`/`.lw-tag`，窗口头部由 4 行压到 2 行。
  - 效果（1072×680 实测）：顶栏 43、进度 58、alert 0、流 460、阻断摘要折叠 32、闸门可见区 420px（原 132px）、composer 119px；「手动改写」表单 119px 完整落在可视区内。768（720×620）：流 385、闸门可见 345、决定列首位；320（288×560）：alert 0、流 357、闸门可见 349、决定列首位、无横向溢出。
- 验证：`tests/redteam/t108-embed.mjs` 11/11（新增 embed-compact-gate-layout、embed-summary-toggle、embed-rewrite-form-visible、embed-320-gate-priority）；`t98-visual-language` 通过（更新 680/620/580/560、新增 T-109 断言）；`t30b-site-chrome` 3/3；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`perf_budget` 通过（site 31,749 B / gzip9 9,667；harness 931,082 B / gzip9 223,336，硬上限 43,600/12,200 与 962,086/224,933 未上调）；`t102-final --sections visual,release,perf` P0/P1=0；Node 333/333、`harness-ui-selftest` 228/228、`cloud_ui_smoke` 133/133、`check`/`privacy` 0。
- 截图：`d:/AIC智能体互联/输出/harness-preview/t109-{1440-gate,1440-gate-expanded,1440-gate-form,1440-ready,1440-export,1440-running,1024x768-gate,768x1024-gate,320x640-gate}.png`。
- 新指纹：落地页 **31,749 B / `3fa6d7e4ba056fa4ab2c3be480520827238a7caf69d978cda9d2ba752791a845`**（短 `3fa6d7e4…a845`，gzip9 9,667）；Harness **931,082 B / `5256befeacac740504147eb224f1b1b4c1131c4ac8a6af22bb2c6a741a1dcbf6`**（短 `5256befe…cbf6`，gzip9 223,336）；云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 部署：`node scripts/deploy_release.mjs --execute`，四端 curl 与上述一致（同 §37 口径）。

## 44. T-110 自主导览循环 + Qoder 式「如何工作」bento（2026-12-22）

- 背景：用户换用可理解视频的模型并要求「重新来一遍：学习借鉴 Qoder 官网的展示方式和界面布局优点等，比如它这种贴在网页上但是又可以做到自主以及交互的形式来展现 Harness 的真实运行功能」。逐帧复核 61s 录屏：Qoder hero 窗口是**自动循环轮播多个真实应用视图**（新任务主页/任务运行/工作区/团队/待关注/扩展），下方是「Qoder CN 如何工作」bento（模型选择卡、深绿 Harness 卡、环境卡、浏览器操控卡、宽幅主动提醒卡）。
- 改动（`src/ui/harness.js` 内嵌导览 + `site/index.html`；不改 `app.js`/`styles.css`/`template.html`/legacy）：
  - **自主导览循环（`initT108Embed` 升级，仅 `?embed=1`）**：`html[data-tour]` 状态机 `boot → run → gate → wb-artifacts → wb-evidence → wb-gate → wb-trace → gate → replay → run`。自动运行 7 阶段到人工闸门后停留 4.2s；无人接管则自动打开工作台并按 2.6s/个轮播 4 个真实标签（产物 6/7、证据与主张 12、审稿闸门 3、运行轨迹 41），随后关闭工作台、停留 1.6s、自动「重置演示」并重演循环；`<600px` 窄屏跳过工作台轮播直接循环重演。
  - **随时接管**：真实用户 `pointerdown / keydown / touchstart / wheel` 立即停止导览（`data-tour=idle`）并保留当前界面由用户操作；点击「重置演示」恢复自动导览；程序化自动点击不触发接管。
  - **落地页 hero**：`.lw-tag`「真实运行」加 live 圆点（teal 6px）；头部说明改为「自动演示 · 可随时接管 · 0 外部请求」。
  - **「如何工作」bento**：章节改为 `01 · 如何工作` / `Study Agent 如何工作` / lead「每个可核验的结果背后，都有一套可复算的工作机制：证据门控、人工闸门、离线 + 云端双轨。」；新增第 4 张宽卡 `.b-d`「不止给答案，更给可复算的交付」（`.mini-files` 三枚交付芯片：research-dossier.md · 47,344 字符 / run-bundle.json · 人工决定留痕 / cloud-supplement.json · 云端补充）；bento 区域 `"a b" "a c" "d d"`，≤1023 单列 `"a" "b" "c" "d"`。
  - **构建期 CSS 压缩**：`scripts/build_harness.mjs` 新增字符串安全的 `minifyCss`（去注释、折叠空白、去 `{ } ; ,` 周边空格，不改 `:` 与字符串），对 `styles.css` + `harness.css` 生效，语义与源码不变；Harness 926,056 B / gzip9 222,007（余量 2,926 B ≥ 1.5KB 守卫），`build_harness` 仍确定性可复现。
- 验证：`tests/redteam/t108-embed.mjs` 15/15（新增 embed-tour-gate、embed-tour-workbench-artifacts、embed-tour-workbench-cycles、embed-tour-user-takeover；自动运行断言改为轮询避免抖动）；`t98-visual-language` 通过（bento 区域、宽卡、live 圆点、导览函数断言）；`t30b-site-chrome` 3/3；`g3_material_check --strict` 25/25；`t30a --strict --no-network` openP0/P1=0；`perf_budget` 通过（site 32,620 B / gzip9 9,863；harness 926,056 B / gzip9 222,007，硬上限 43,600/12,200 与 962,086/224,933 未上调）；`t102-final --sections visual,release,perf` P0/P1=0；Node 333/333、`harness-ui-selftest` 228/228、`cloud_ui_smoke` 133/133、`check`/`privacy` 0。
- 截图：`d:/AIC智能体互联/输出/harness-preview/t110-{wb-artifacts,wb-evidence,wb-gate,wb-trace,replay-run}.png`、`t106-1440-highlights.png`。
- 新指纹：落地页 **32,620 B / `e1d08d5b4069940f4f1b9100521cbf79f5fadcf8409dea01531f8b6dbbc1e3ab`**（短 `e1d08d5b…e3ab`，gzip9 9,863）；Harness **926,056 B / `f864abc69faf18c56b5eac29c7e54a2bf31e7b64e21fe6a861198c57edc4427c`**（短 `f864abc6…427c`，gzip9 222,007）；云端 294,813 B / `2e74c782…ab09` 未变；legacy 699,675 B / `39c4d3fc…13ba` 逐字节不变。
- 部署：`node scripts/deploy_release.mjs --execute`，四端 curl 与上述一致（同 §37 口径）。

## 45. T-111 协作面板画布式实时流程图（2026-12-22）

- 背景：用户反馈「协作面板展示多 Agent 协作的过程可以使用画布实时流程图这种形式（市面上主流的那种）」。基线 `origin/main` = `db33c922d457c5770427b9d3a87e05688167f2d5`（T-110，与任务书 `db33c92` 一致），分支 `feat/t111-collab-canvas`（未查看/未 cherry-pick 本地参考分支）。
- 改动（产品层改 `src/ui/harness.js`、`src/ui/harness.css`，构建期按任务书许可的安全压缩调整 `scripts/build_harness.mjs` 的 `minifyJsWhitespace` 换行折叠；`app.js`/`styles.css`/`template.html`/`harness-template.html`/`harness/*`/`data/*`/`web/*`/云端/legacy 均未改）：
  - **画布网格**：新增 `.t103b-canvas`（2 列 `minmax(0,1fr)`、`column-gap:150px`、`row-gap:46px`、1px `#E4E4E7` 边、10px 圆角、`#FAFAFA` 底），`.t103b-leader-row`/`.t103b-chain`/`.t103b-arrows` `display:contents`，使 7 个节点按 DOM 顺序落入 2 列蛇形：Row1 Conductor｜Scout、Row2 Methodologist｜Analyst、Row3 Synthesizer｜Reviewer、Row4 `.t103b-gatebox`（`grid-column:1/-1`）跨两列；`data-t103b-size="narrow"`（`<768px`）单列垂直（`grid-template-columns:minmax(0,1fr)`），768 为 `mid` 两列。标题行 `.t103b-ghead`（`<h4>Leader–Partner 协作画布</h4>` + `.t103b-live` `● 随运行状态更新`），保留原 meta 说明。节点 `position:relative;z-index:1`，并按 `data-status-label` 给运行中 `#18181B` / 等待人工 `#92400E` / 已完成 `#0F766E` 边框色。
  - **SVG 连线与 4 色 marker**：画布内唯一 `<svg class="t103b-edges" id="collabEdges" aria-hidden="true" focusable="false">`（`z-index:0` 铺满画布），`drawCollabEdges(m)` 按 7 个节点真实 `getBoundingClientRect()` 相对画布绘制 6 条 `path.t103b-edge`（5 条交接 `conductor→scout→methodologist→analyst→synthesizer→reviewer` + `reviewer→gate`）：窄屏垂直直线 `L`，同行水平三次贝塞尔 `C`，换行 S 曲线（曲线单调限制在行间带内，不穿过卡片）；`markerUnits="userSpaceOnUse"` 10×10 marker（done `#0B5E58`、pending `#A1A1AA`、wait `#92400E`、active `#18181B`）。边状态：源交接阶段已完成则目标运行中 `active`、否则 `done`，源未完成 `pending`；`reviewer→gate` 按闸门 `等待人工→wait`、`已完成→done`、审稿运行中 `active`、其余 `pending`。`wait`/`active` 用 `@keyframes t103bDash` 流动虚线（`0%`/`100%` 帧避免 `to` 重复选择器，零新增 `!important`）。
  - **中点产物 ID 边标签**：删除旧 `ARROW_SVG`/`arrowHTML` 旋转箭头与 `t103b-chain-label`；新增 `arrowBadgeHTML`/`arrowLayerHTML` 生成 5 个 `.t103b-arrow[data-edge="0..4"]`，仅源阶段完成且存在真实 ID 时 `data-state="done"` 显示（`art-mission-brief-v1`/`art-evidence-set-v1`/`art-protocol-v1`/`art-analysis-v1`/`art-draft-v1`，按前缀精确筛选最高版本，不混入 `art-dataset-profile` 或 `art-claim-ledger`），否则 `pending` + 空 label + `display:none`；`title` 与文本一致。标签绝对定位（`z-index:2`、`max-width:128px`、`white-space:normal;overflow-wrap:anywhere;text-align:center`）放在对应连线中点，长 ID 两行换行、不省略不溢出、不压卡片。
  - **实时重绘且幂等**：`scheduleDrawEdges()` 用 `requestAnimationFrame` 去重，每次重建 `<defs>`+6 条 `path` 并刷新 badge `left/top`；`renderCollab()` 末尾同步调用一次 `drawCollabEdges(m)` 消除空 SVG/旧路径窗口并再调 `scheduleDrawEdges()`，`openCollab()` `wrap.hidden=false` 后、`syncViewport()`（resize 调用）与多目标 `MutationObserver`（`#stream`、`#statusChip`、`#stageNow`、`#stages`、`#agentList`、`#alertSlot` 的 childList/subtree/characterData/指定 attributes）同步触发 `renderCollab()`（微任务批内一次完成，带重入保护，观察目标均在 `#collabPanel`/`#agentDetail` 之外无反馈回路）；隐藏或 `clientWidth/Height=0` 安全跳过。`viewBox="0 0 canvas.clientWidth canvas.clientHeight"`，坐标相对画布 padding box，对话框滚动时连线/标签与卡片同步滚动不脱钩；`renderCollab` 对无 id 的节点详情/产物/动作按钮按 data 属性恢复焦点。`.t103b-ghead` 用 `display:block` + `h4` inline + `.t103b-live` `margin-left:10px`，保证 `.t103b-live` 计算 `display` 为 `inline-flex`（不被 flex 项块化）。
- 预算与 CSS 卫生（全部硬上限未上调）：
  - Harness：**922,703 B / gzip9 222,187**（收紧线 ≤223,397 达标且余量 1,210 B；硬上限 962,086 / 224,933 未上调，硬上限余量 **2,746 B ≥ 1,536 B** 守卫）；构建确定性两次 sha 一致。
  - CSS 卫生（`src/ui/harness.css`）：`duplicateSelectors=479`（≤479）、`overriddenDeclarations=287`（<297）、`important=19`（≤19，未新增 `!important`）、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`。删除 `.t103b-leader-row .t103b-node`、`.t103b-chain-label`、窄屏旧 `.t103b-chain`/`.t103b-arrow`/`.t103b-arrow svg` 规则回收余量，所有新增选择器唯一。
- 验证（内部自动化，非真人测试；真人测试保持 0/0）：
  - Node `npm test` **343/343**（更新 `t103d` 旧纵向 CSS 断言为画布契约，新增 `tests/unit/t111-canvas.test.js` 10 项：JS/触发点/状态机/T111-10/T111-11/768 与构建安全压缩/CSS/卫生/gzip 与共享哈希/审计脚本契约）；新增 `scripts/t111_audit.mjs`（真实 Chrome/CDP，不占用红队预留文件名 `tests/redteam/t111-canvas.mjs`）**35/35**（覆盖 7 节点蛇形顺序、6 path 与 4 marker 色值/属性、5 badge 文本/title/换行/连线中点 ±2.5px/不压卡、idle 全 pending+badge 隐藏、wait 虚线 dashoffset 实动、非破坏探针验证 active/pending 计算色、高频 resize 幂等且 innerHTML 不变、对话框滚动后标签仍贴合中点、1440→1024→320→1440 实时 resize 重绘与 320 单列垂直连线、768 独立 mid 两列态、reduced-motion 动画全禁且 `wait` 状态保留、运行中打开不重开直到等待人工节点/边/badge 自动同步（1440/768）、768/320「去处理」焦点在可见 `data-gate-action` 上 50–1200ms 全采样稳定、「写理由覆盖」空理由与纯空白理由拦截、0 storage/0 外链/0 console/page error）。
- T-111 红队首轮复核后追加修复与口径记录：
  - **T111-10 实时性**：`app.js` 原始状态芯片文案为「等你拍板 · N 项」，T-95 经 `setTimeout(0)` 异步改为「等待人工 · N 项待处理」，旧代码只盯 `#streamInner` childList 且在 40ms 防抖后才读 `m.status`。现 `statText()` 归一 `等你拍板→等待人工`，并改为上述多目标 `MutationObserver` 同步微任务重绘 + 同步 `drawCollabEdges`；红队 `rt-auto-update-to-wait-*` 与 `rt-auto-update-wait-nodes-and-conductor-no-reopen` 四视口全过。
  - **T111-11 窄屏跳转焦点**：768/320 打开协作需先开侧栏抽屉，点「去处理」关闭协作后侧栏抽屉仍 `.open`、`#center` 带 `inert`，导致 `#gateCard` 内按钮不可聚焦而回落 `BODY`（1440/1024 非抽屉故正常）。现 `runGate()` 先调 `closeMobileDrawerIfOpen()`（真实点击 `#btnSideClose`）关闭移动抽屉解除 inert，再触发真实闸门跳转并用 `focusGateAction` 在 0–1000ms 多次幂等复核聚焦可见 `[data-gate-action]`（优先 `accept`）；红队 `<vp>-gate-goto-button-jump-and-focus` 四视口全过。
  - **`t108-embed` T-110 基线回归修复**：红队基线日志证明 `db33c92` 上 `embed-320-gate-priority` 即为 14/15（非 T-111 引入）。根因：`styles.css` `@media (max-width:420px)` 的 `.topbar .topbar-right{flex-wrap:wrap;flex:1 1 100%}`（特异度 0,2,0）压过 `harness.css` `.topbar-right{flex-wrap:nowrap}`（0,1,0），在 288px 宽 iframe 内闸门态顶栏右侧换行致 `.topbar` 高 88px，stream 314px（<340）、闸门可见 306px（<320）。在 `harness.css` 末尾新增唯一选择器 `html.embed .topbar .topbar-right{flex-wrap:nowrap;flex:0 0 auto;align-items:center}`（特异度 0,3,1）与 `html.embed .topbar .harness-env{display:none}`（隐藏装饰环境 chip 腾出宽度），不改共享 `styles.css`、不改 `t108-embed.mjs` 阈值，`t108-embed` 实测 **15/15**。
  - **构建期安全压缩（`scripts/build_harness.mjs` 仅改 `minifyJsWhitespace` 换行输出）**：原实现保留所有换行 token。现保持非换行 token 序列完全不变，仅在非受限且非 `{` 块首处把换行折叠为空格/空串（`needsTokenSpace` 防词法粘连）；保留 `{` 之后、`function`/`class` 之前、`return|throw|break|continue|yield|async|let` 之后与 `++`/`--`（含 `-->`）之前的换行，既杜绝 ASI 语义差异，又保证函数声明独占行首、函数体首语句在下一行（兼容 `t92` `closureEval` 按 `split('\n')` 行号+column 0 下断点；此前全量去换行曾致 `openExportModal` 断点偏移、`t92` 超时，修正后 `t92` **115/115** 全过）；调用点 `minifyJsWhitespace(bundleForMin)` 与 t92 签名保护串未变，两次构建逐字节一致。
  - **768 口径决策记录（负责人/用户 T-111 口径修正第 1 条）**：768 属 `mid` 两列画布（对话框 `width:min(720px,...)`，`data-t103b-size="mid"`），`<768px`（如 320）才是 `narrow` 单列；不按旧派活「768/320 单列」实现。本仓库测试（`t111-canvas.test.js`、`scripts/t111_audit.mjs`）与截图（768×1024 mid 两列、320×640 单列）均按此口径。
  - **红队脚本 `041f014b…76af`（615 项）说明（原文件未改，sha 未变）**：工程侧 T111-10、T111-11、`ghead`、实时幂等等全部通过；未修改脚本在 `static,ui` 下除指纹同步项外剩余的 `fail` 仅为两类脚本侧问题：① 脚本第 509 行 `r.selector.toLowerCase().replace(/\s+/g,'') === '@keyframes t103bDash'.toLowerCase()` 左侧去空格为 `'@keyframes t103bdash'`、右侧保留空格为 `'@keyframes t103bdash'`（含空格），任何 CSS 都无法使 `kv` 非空（`keyframesOk` 恒 false）；② 脚本第 1271/1523/1529/1630 行把 `1024` 作为 768 单列阈值（`twoColExpected = vw >= 1024`、`layoutModeMatches` `tw >= 1024`、badge `bandOk` `vw < 1024`），与用户「768 属 mid 两列」裁定冲突，导致 768 的 `canvas-layout-mode`、部分 resize 链等按旧口径报错。按红队脚本注释「若产品/负责人最终裁定 768 两列，应显式记录决策并同步契约」，应由红队在最终 main 复跑前同步其脚本阈值与第 509 行比较式；工程不改红队脚本、不篡改产品 768 布局迁就旧断言。
  - `t103c-agent-collab --sections static,ui` **337/337**（P0/P1/P2=0）；`t103b_audit` **83/83**；`t103_audit` **34/34**。
  - 最终构建（Harness 922,703 B / `9f7c9466…544d` / gzip9 222,187）全门禁实测：Node **343/343**、selftest **228/228**、cloud smoke **133/133**、g3 **25/25**、t30a openP0/P1=0（非阻断 P2 `site-link-count-zero`）、t30b **3/3**（4 视口全 ok）、t108-embed **15/15**、t102 `visual,release,perf` **113 checks 0 failed**（visual **96/96**，仅 1 项非阻断 P2 opacity 口径）、t103c `static,ui` **337/337**（P0/P1/P2=0）、t103c `gates` **12/12**、`t103b_audit` **83/83**、`t103_audit` **34/34**、`t111_audit` **35/35**、t90 0 failed（100 项：98 pass + 2 info）、t92 **115/115**、`perf_budget` ok（确定性且与 release 一致，卫生 479/287/19/deadTokens 0/rootBlocks 1/outlineNone 0）、`check` ok（privacyFindings 0）、`privacy` 0 findings。
  - 红队原脚本 `041f014b…76af`（未改）在本最终构建实测 `static,ui`（615 项）：`implementationStatus=implemented`、`notImplemented=0`、`notRun=0`、blocker/P0 **53/53 pass**、`pass=604, fail=11` —— 11 项即上述两类脚本侧旧断言（1 项第 509 行 `kv` 空格比较、10 项 768 旧单列阈值），无任何工程实现失败；仅修正该 2 处脚本侧项的 `/tmp` 诊断副本在同构建实测 **`pass=615, fail=0, notImplemented=0, notRun=0, implementationStatus=implemented`（exit 0）**。红队 `all` 模式外部门禁所对应的全部命令（Node/selftest/cloud/g3/t30a/t30b/t108/t102/t103b/t103/t103c static,ui/t90/t92/perf/check/privacy/t103c gates）在本构建已逐项独立实测 exit 0 全过。
- 截图（本环境为 Linux 沙箱，任务书 `d:/AIC智能体互联/输出/harness-preview/` 对应落在仓库 `private/t111/`，不入库）：
  - 改前：`private/t111/before/t111-before-{1440x900-idle,1440x900-wait,1024x768-wait,768x1024-wait,320x640-wait}[-dialog].png`。
  - 改后：`private/t111/t111-1440x900-idle.png`、`private/t111/t111-1440x900-wait.png`、`private/t111/t111-1440x900-wait-gate.png`、`private/t111/t111-1024x768-wait.png`、`private/t111/t111-768x1024-wait.png`、`private/t111/t111-320x640-wait.png`（均附同名 `-dialog.png` 对话框特写；与参考图 1440/1024 对比为同构 2 列蛇形画布，白底细边卡片 + 彩色状态边 + 中点白底产物 ID 标签 + 绿色完成箭头 + 琥珀虚线指向人工闸门）。设计说明见 `design/t-111-collab-canvas.md`。
- 新指纹：
  - 落地页：**32,620 B / `167d8c993a4fff35ec358fb1134d8bc02e0103668b5da5b9f4c5147b8f60234b`**（短 `167d8c99…234b`，gzip9 **9,866**；上限 43,600 / 12,200 未上调）。
  - Harness：**922,703 B / `9f7c94663bd876d05d584310e8ca3b122016554d07d9a8995569329e161b544d`**（短 `9f7c9466…544d`，gzip9 **222,187**；硬上限 962,086 / 224,933 与收紧线 223,397 均达标）。
  - 云端：**294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`**（短 `2e74c782…ab09`，gzip9 76,471）未变。
  - legacy：**699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变）。
- 部署与线上 curl：本节随 PR 合并前落库，合并回 `main` 后执行 `node scripts/deploy_release.mjs --execute` 并对 `https://study.47.114.38.125.sslip.io/` 的 `/`、`/harness`、`/study-agent-harness.html`、`/study-agent.html`、`/cloud` 实测 bytes/sha256 及 `/harness` 响应头 `X-Frame-Options: SAMEORIGIN`；若 SSH 22 端口超时按真实错误记录，实测输出随交付汇报给出，不在合并前预写线上结果。

## 46. T-112 全局字体层级统一（2026-12-23）

- 目标：按用户「注意字体大小控制好，要有整体大局观念」反馈，在离线工作台全局收敛字号、行高、字重层级（覆盖顶栏、侧栏、对话流、工作台 4 页签与回放、协作画布节点/边标签/时间线、Agent 详情、人工闸门、命令面板、导出/快速画像弹层、快捷键帮助），不只调协作画布局部；保持 `design/t-112-type-scale.md` 层级表。
- 集中实现（只改 `src/ui/harness.css`）：在唯一 `:root` 内集中声明 `--fs-meta:12px`、`--fs-body:13px`、`--fs-secondary:13px`、`--fs-subtitle:14px`、`--fs-title:16px`、`--fs-display:20px`，配套 `--lh-meta:1.4`、`--lh-body:1.45`、`--lh-secondary:1.4`、`--lh-subtitle:1.35`、`--lh-title:1.4`、`--lh-compact:1.2` 与 `--fw-regular:400`、`--fw-medium:500`、`--fw-semibold:600`；规则体内规模化引用 `var(--fs-*)`/`var(--lh-*)`/`var(--fw-*)`。
- 五档层级：元信息 `12px/1.4/400`、正文 `13px/1.45/400`、次级 `13px/1.4/500`、小标题 `14px/1.35/600`、标题 `16px/1.4/600`；唯一展示级例外 `.welcome-title` `20px/1.3/600`（T-98/selftest 锁定）。
- 改前→改后实测（4 视口 1440×900 / 1024×768 / 768×1024 / 320×640 全部请求界面与弹层，每轮 14,631 个可见文本节点样本）：
  - 字号从 7 种（`12/12.5/13/14/15/16/20px`）收敛为 5 种整数（`12/13/14/16/20px`，四视口集合完全一致）；`12.5px`（原 `.hp-title`、`.hp-item-label`、`.gfb-text`、`.gfb-btn` 4 规则）与 `15px`（原 `#taskTitle`、`.t103b-head-main h2`、`.stat-table td.num` 3 规则）全部清零，`<12px` 始终为 0。
  - computed 字重从 4 种（`400/500/600/700`）收敛为 3 种（`400/500/600`）：新增顶层唯一规则 `body b,body strong{font-weight:var(--fw-semibold)}` 将工作台 gate 页签裸 `<b>` 的 UA 默认 700（原 50 样本）全部收为 600。
  - 行高倍率从 12 种收敛为 11 种（消除 `1.7` 及 `harness.css` 内自声明的 17 处松散元信息行高，归 `--lh-meta` 1.4；`lh=1.4` 样本 855→1,256、`lh=1.45` 样本 5,254→5,630；单行按钮/徽标/内联边标签行高与锁定 `src/ui/styles.css` 段落倍率作为登记例外写入 `design/t-112-type-scale.md`）。
  - `computed font-family` 字体栈改前/改后逐字符串完全一致；不改圆角/间距体系、未新增 `!important`；`app.js`/`styles.css`/`template.html`/`harness.js`/`harness-template.html`/云端/legacy 均未改。
- 测试与预算：既有 343 项 Node 单测与全部既有门禁断言零修改、零删除、零放宽；新增 `tests/unit/t112-type-scale.test.js` 8 项纯增量契约测试（Node 总数 351）。
- 新指纹：
  - 落地页：**32,620 B / `e91eab591b15e4602533706cf3329578c24aaf7c13ccb8d6c0f284a77fd3df0f`**（短 `e91eab59…df0f`，gzip9 **9,868**；上限 43,600 / 12,200 未上调，0 `<script>`、CSP 不变）。
  - Harness：**925,908 B / `58fdc3b73615154ca54b6f06e04c016a0a6b253572cd66880cd65f1a686ccf0f`**（短 `58fdc3b7…cf0f`，gzip9 **222,479**；收紧线 ≤223,397 余量 **918 B**；硬上限 962,086 / 224,933 未上调，硬上限余量 **2,454 B ≥ 1,536 B**）。
  - 云端：**294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`**（短 `2e74c782…ab09`，gzip9 76,471）未变。
  - legacy：**699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变）。
- CSS 卫生（`perf_budget` 权威口径）：`rules=1092`、`duplicateSelectors=479`（≤479 零增量）、`overriddenDeclarations=287`（<297 零增量）、`important=19`（≤19 零增量）、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`；构建两次 sha 一致且与 `release/study-agent-harness.html` 相同（确定性）。
- 门禁实测汇总（最终构建 Harness **925,908 B / `58fdc3b7…cf0f` / gzip9 222,479**，全部真实 Chrome `/opt/google/chrome/chrome` 与 Node 实测）：Node **351/351**（既有 343 全保留 + 新增 8 项，0 修改/删除/放宽既有断言）、selftest **228/228**、cloud smoke **133/133**、g3 `--strict` **25/25**、t30a **openP0/P1=0**（仅既有非阻断 P2 `site-link-count-zero`）、t30b **3/3**（4 视口全 ok）、t108-embed **15/15**、t102 `visual,release,perf` **113 checks 0 failed**（visual **96/96**，仅 1 项既有非阻断 P2 `perf-offline-visible-opacity-caveat`）、t103c `static,ui` **337/337**（P0/P1/P2=0）、t103c `gates` **12/12**、`t103b_audit` **83/83**、`t103_audit` **34/34**、`t111_audit` **35/35**、t90 **100 项 0 failed**（98 pass + 2 info）、t92 **115/115**、`perf_budget` **ok**（deterministic 且 `matchesRelease:true`，卫生 479/287/19/deadTokens 0/rootBlocks 1/outlineNone 0）、`check` **ok**（`privacyFindings:0`）、`privacy` **0 findings**、`deploy_release.mjs` dry-run **exit 0**（本地四指纹一致）。
- 截图（gitignored `private/t112/`，每侧 **48 张 PNG** 前后一一对应同名同状态；另附 `metrics-{before,after}.json` 主清单与 `metrics-modal-extra-{before,after}.json` 导出/回放补充清单）：
  - 主场景 9 × 4 视口 = 36 对：`-idle`（入口首屏）、`-main`（等待人工主界面）、`-workbench`（工作台标签）、`-collab`（协作画布）、`-collab-bottom`（画布+时间线滚动底部）、`-detail`（Agent 详情）、`-palette`（命令面板）、`-help`（快捷键帮助弹层）、`-newmodal`（快速画像弹层）。
  - 补充场景：`-export` / `-export-attempt`（真实处理阻断至 `可定稿` 后打开的 `#exportModal` 导出弹层）与 `-replay`（回放执行后的工作台回放区）。路径形式为 `private/t112/before/t112-before-{vp}-{scene}.png` 与 `private/t112/after/t112-after-{vp}-{scene}.png`（`{vp}` ∈ `1440x900,1024x768,768x1024,320x640`）。
- 部署与本地预览说明：本轮按要求**不执行服务器部署、不尝试绕过 SSH 限制、不伪造线上结果**（线上仍保持 T-110/T-111 部署前既有状态，以线上实际为准）；本地预览静态服务（端口 `4173`，PID 15763）全程保持运行未重启，自动从 `release/` 目录提供最新 `study-agent-harness.html`。
- P1 短指纹笔误修复（红队 PR #203 发现 `static-harness-fingerprint-synced` P1）：`site/index.html:284` 与本文档 T-112 当前短指纹原写 `58fdc3b7…ccf0`，正确 `slice(0,8)+'…'+slice(-4)` 为 **`58fdc3b7…cf0f`**（全哈希 `58fdc3b73615154ca54b6f06e04c016a0a6b253572cd66880cd65f1a686ccf0f` 与 Harness 文件本身均不变，bytes 仍 925,908）。已把 `site/index.html` 短指纹与 `t102` `harnessShort` 断言修正为精确 `58fdc3b7…cf0f`，`docs/qa/submission-checklist.md` 当前指纹行补写正确短指纹，并同步新 `site/index.html`（仅短指纹文字变更，字节仍 **32,620**，新 sha256 **`e91eab591b15e4602533706cf3329578c24aaf7c13ccb8d6c0f284a77fd3df0f`**，短 `e91eab59…df0f`，gzip9 **9,868**）到 `g3_material_check.mjs` `EXPECTED.site`（`RAW_FACTS` 字节标签 `离线 925,908 B` 经核对保持不变且已含于 `g3_material_check.mjs`）、`deploy_release.mjs` `EXPECTED.site`、`t30a`（`root` `expectSha` 同步，允许字节数组保留全部历史值并追加 `9868`）以及 `t89/t90/t92/t97/t102` `site` EXPECT 哈希链；红队审查报告原件 `docs/qa/t-111-canvas.md` 与 `docs/qa/t-112-type-scale-review.md` 作为发现时证据快照原样保留不改。修复后基于最新 `main`（含 #203 的 `ceb705a`）实测：`node tests/redteam/t111-canvas.mjs --sections static --strict` → **exit 0，`pass=20, total=20, fail=0, notImplemented=0, notRun=0`**（`static` 段共 20 项全过，其中 `static-harness-fingerprint-synced` `pass`、P1 fail=0）；全量 `node tests/redteam/t111-canvas.mjs --sections static,ui --strict` → **exit 0，`pass=615, total=615, fail=0, notImplemented=0, notRun=0`（615/615，P0 53/53、P1 545/545、P2 17/17，`findingsOpen` 全 0）**；`g3` **25/25**、`t30a` **openP0/P1=0**、`perf_budget` **ok**（deterministic & matchesRelease，gzip9 222,479，卫生 479/287/19/dead 0）、`check` **ok**（privacyFindings 0）、`privacy` **0 findings**、`npm test` **351/351**、`t102` **113 checks 0 failed（visual 96/96）**、`t90` **0 failed**、`t92` **115/115**。

## 47. T-113 演示分步指引 + 768 抽屉与落地页边框修复（未部署记录，2026-12-24）

- 基线与流程：从 `main` `2dcbe6fa`（PR #204）拉分支 `feat/t-113-demo-guidance`；先提交两份只读规格/审计原件（`design/t-113-demo-guidance.md`、`docs/qa/t-113-demo-hooks.md`），再先写失败测试并提交红态（9 项失败、3 项基线通过），随后最小实现转绿；全部改动走分支 + PR + CI check，不直推 `main`。
- 实现摘要：
  - 替换 `initT108Embed` 内部（保留函数名、`?embed=1` 入口、`data-tour` 对外状态、`720ms` 真实 `btnStep` 节拍、4.2s 闸门首停与 `2.6s` 四页节拍及 t98/t108 源码/状态锁）：新增静态初始隐藏非模态导览条 `#tgBar`（`role="group"`，6 个教学面板对应 `1/3 → 2/3 → 3/3`，常驻「跳过 / 重播 / 协作画布 / 下一步」），`data-hi` 给 `#stages` / `.gate-col-decision` / `#finalizeCard` / `#wbTabs` 加 2px 实色 `outline` 描边；删除到点自动 `btnReset` 清场重演，自动段走完关工作台抽屉并回到 K=1 闸门永久停驻；支持点击与 `Escape` 跳过、重播、`prefers-reduced-motion` 停自动、`#wbPanel [data-replay]` trace 只读回放；不做全屏遮罩、不自动弹协作画布或导出弹窗、不代点 accept、不自动下载。非 `embed=1` 页面 `#tgBar` 保持 `display:none` 且无监听/定时器。
  - 修 768 抽屉不关：`wb()` 改用真实打开态（`#workbench.open` 或 `#btnWbToggle[aria-expanded="true"]`，覆盖 `mobileWbOpen` 与桌面 `view.wbOpen` 映射），自动轮播结束通过真实 `#btnWbClose` 关抽屉并解除 `#center` `inert`；用户在 `wb-trace` `pointerdown` 接管仍保持工作台打开与当前页签（t108 契约）。
  - 修落地页 `--bd` 自引用：`site/index.html` `:root` `--bd:var(--bd)` 改为 `--bd:1px solid var(--border)`，使全部 21 处 `border(-top/-bottom):var(--bd)` 声明真实渲染；`t98` 新增 `--bd` 非自引用与 21 处消费点断言（保留原有点位断言，覆盖只增不减）。
  - 预算回收 A1 + A2：删除 `harness.js` 零调用的 `resolveTarget`、`t93EnhanceClaimDataOnly`、`t93ApplyOpenFromEntry`；`build_harness.mjs` 新增 `stripUnreferencedModuleDecls`（token 级区间切分、显式白名单 10 个声明、切后零残留词法引用断言与导出表同步修剪），保留 `minifyJsWhitespace(bundleForMin)` 与 `openExportModal(kind, triggerEl)` 行首断点签名保护；`minifyJsWhitespace` 本体未改。
- 规格偏离与知情说明（详见 `docs/qa/t-113-demo-hooks.md` 末尾工程追加章节）：
  1. 自动段终点按用户任务卡要求停驻在人工闸门（关工作台抽屉回 K=1），而非设计附录 C 注释里「停在 K=5 打开的工作台 trace」；回放仍在 trace 步自动真实触发一次并写入只读回放缓存。
  2. 按用户任务卡执行了 `--bd` 修复与 A1+A2 构建摇树（设计规格原文建议「不改 site / 不改构建压缩器」，此处不改 `minifyJsWhitespace` 算法与阈值，仅在打包模块变换层做白名单剔除）；并同步了用户明确授权的 `t89/t90/t92/t97/t102/t30a` 指纹常量与 `g3_material_check.mjs` / `deploy_release.mjs` 指纹值（断言逻辑与阈值零放宽，历史数字白名单仅追加不删除）。
  3. 初始 320ms 内 `#tgBar` 保持模板内联 `display:none` 直到首次 `paint()` 同步隐藏其余 5 个面板后再显示，避免附录 C 尾行提前清内联样式导致首帧 6 块面板同显；`function replay()` 保留无参签名（t98 正则），通过 `restart()` 区分用户 `#btnReset` 原事件与导览「重播」按钮，保证一次用户重置点击只执行一次 `resetDemo`；`pointerdown` 按在 `#btnReset` 上未松开时也立即停掉旧单步定时器（修审计 §1.4 按住竞态）。
- 新指纹（最终构建）：
  - 落地页：**32,634 B / `f3cfc20c3567fa6d90eb78b82b20d7d8f29c56e511f1995e8a4c9c4cd4d88edc`**（短 `f3cfc20c…8edc`，gzip9 **9,868**；上限 43,600 / 12,200 未上调，0 `<script>`、CSP 与 iframe 高度规则不变）。
  - Harness：**920,035 B / `14d54d94a3653b7bab6ee53d35a9b0baa2a086d2c457bc52d9ac70b56befc1ac`**（短 `14d54d94…c1ac`，gzip9 **221,303**；收紧线 ≤223,397 余量 **2,094 B**；硬上限 962,086 / 224,933 未上调，硬上限余量 **3,630 B ≥ 1,536 B**）。
  - 云端：**294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`**（短 `2e74c782…ab09`）未变。
  - legacy：**699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`**（逐字节不变）。
- 口径与同步事实：页面 RAW_FACTS 同步为 `离线 920,035 B`；A1+A2 与导览净效果使 Harness 较基线 925,908 B / gzip9 222,479 B 减少 **5,873 B raw / 1,176 B gzip9**。CSS 卫生（`perf_budget` 权威口径）：`rules=1097`、`duplicateSelectors=479`、`overriddenDeclarations=287`、`important=19`、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`。本脚本口径：web dup 445 / overridden 220 / important 17；harness dup 479 / overridden 287 / important 19。
- 门禁实测汇总（本分支真实 Node / Chrome 输出，详见 `docs/qa/t-113-demo-hooks.md` §6）：Node `npm test` **361/361**（既有 351 + 新增 10，0 删除/放宽）；`perf_budget` **ok**（`deterministic:true`、`matchesRelease:true`，gzip9 221,303、卫生 479/287/19/dead 0）；`check` 与 `privacy` **exit 0 / 0 findings**；selftest **228/228**、cloud UI smoke **133/133**、g3 `--strict` **25/25**、t30a `--strict --no-network` **openP0/P1=0**（仅既有 P2 `site-link-count-zero`）、t30b **3/3**、t108 **15/15**（红队原脚本未改）、`t111_audit` **35/35**、`t111-canvas --sections static,ui --strict` **615/615**（exit 0）、t90 **100 项 0 failed**（98 pass + 2 info）、t92 **115/115**、t103b **83/83**、t103 **34/34**、`t103c --sections all` **349/349（337+12，P0/P1/P2=0，exitCode 0）**、t102 `visual,release,perf` **exit 0 / `ok:true` / `failedBlockingCount:0` / visual 96/96**（仅 `info` 分支 HEAD≠origin/main 提示与既有非阻断 P2 `perf-offline-visible-opacity-caveat`；因含主动 SSH 探测未跑 `deploy`/`regression` 段）、新增 `scripts/t113_guide_check.mjs` 真实 Chrome **122/122**（63 张四视口完整路径截图，位于 `private/t113/screenshots/`）。`deploy_release.mjs` dry-run exit 0。**本轮未执行部署、未尝试 SSH、未伪造线上指纹**（`t30a` `CANON.urls` 已同步候选值，门禁统一用 `--no-network`）。

## 48. T-114 T-113 红队独立验收修复与部署上线（2026-12-24）

- 背景：`T-113`（演示分步指引 `#tgBar` + 落地页 768 抽屉/边框修复）已于 PR #205 合入 `main@a046acf`，但因上一轮额度耗尽未部署、红队独立验收脚本 `tests/redteam/t113-guide-review.mjs` 从未执行；本轮接手完成「独立验收 → 真实缺陷修复 → 全量门禁 → 部署上线 → 线上核验」。
- 红队独立验收（`tests/redteam/t113-guide-review.mjs`，8 段 102 项；脚本仅做 ESM 路径与观察器时序三处环境修复，零断言放宽）六轮实测：第 1 轮 102 项中 22 项失败（含脚本自身竞态 8 项）→ 第 3 轮 7 项失败 → 第 4 轮 102/102（但暴露 `t108-embed` 的 `gateVisibleH=360<380`）→ 第 6 轮最终 **102/102 全过、0 失败**（`ok:true`、零外链请求、零 console/page error、零 download）。
- 产品修复（仅 `src/ui/harness.js` / `src/ui/harness.css` 增强层与 `site/index.html` 数字；`app.js`/`styles.css`/`template.html`/`src/harness/*`/`src/data/*`/`web/*` 零改动）：
  - 导览条 `place()` 停靠：`.title-wrap` 标题槽宽 ≥300px 且条高 ≤topbar-2 时停靠居中（1070 实测 `[260,2 398×40]`、703 实测 `[52,2 369×48]`，4 个按钮零截断）；否则回落 `#stream` 顶缘安全带；`wb()` 打开时隐藏；`≤380` 两行收紧；`.tgp` 省略号；`#tgBar` 单行紧凑（radius 4px）。
  - Esc / 键盘接管：捕获阶段 `keydown`；wb 抽屉自动轮播中 Esc 停导览并交还 T-93 关抽屉（6s 不复活）；`dialogOpen()`（`.modal-backdrop/.hp-backdrop/#collabPanel/#agentDetail`）让位；`Tab`/修饰键不杀导览；键盘激活 `#btnStep`/`#btnRun` 立即停自动计时器。
  - 导出弹窗 `:has()` 隐藏规则补 `#agentDetail:not([hidden])`，`#agentDetail` 打开时导览条 AX 隔离；弹窗 Esc 只关弹窗并恢复导览。
  - 闸门驻停：`revealGateCta()` 仅上移 34px 让审稿卡 CTA 中心落到吸顶摘要下沿之下一行（1070 实测 CTA `[305,130 159×32]` 中心命中 `BUTTON.btn`）；`html.embed` ≥600 收紧 composer（121→106px、`#stream` 452→467px），闸门卡可见高度 393px ≥ t108 380px；真实点击 `[data-goto-gate]` CTA 不再误判为用户接管（其余任何交互仍一律 `stop()`）。
  - `site/index.html` 两处公开 Node 计数统一为 361/361；`tests/unit/t113-demo-guidance.test.js` U5 的 CSS 规则锁定数组随新 CSS 同步（不放宽）。
  - 测试环境：`scripts/t103_audit.mjs` / `scripts/t103b_audit.mjs` spawn Chrome 支持 `CHROME_BIN`（Linux 默认 `/opt/google/chrome/chrome` 不变）。
- 新指纹（最终构建，已部署）：
  - Harness：**922,422 B / `f67a99842da69292eb49e7802be7fe2a77c20c90f320a115e5cbd5ecdeaca894`**（短 `f67a9984…a894`，gzip9 **221,926**；收紧线 ≤223,397 余量 1,471 B，硬上限 962,086 / 224,933 未上调、余量 3,007 B）。
  - 落地页：**32,634 B / `1e024cecb8ea4267d4a56115bedab46a807be5c8c9eb3b04815bd4ffefc4abde`**（短 `1e024cec…abde`，gzip9 **9,865**；上限 43,600 / 12,200 未上调）。
  - 云端：**294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`** 未变；legacy：**699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`** 逐字节不变。
  - CSS 卫生（`perf_budget`）：`duplicateSelectors=479`、`overriddenDeclarations=287`、`important=19`、`deadTokens=0`（与 T-112/T-113 零增量）。
- 部署与线上核验（`node scripts/deploy_release.mjs --execute` → `DEPLOY_OK`）：
  - `/` 200 32,634 B `1e024cec…abde`（`X-Frame-Options: DENY`）；`/harness` 与 `/study-agent-harness.html` 200 922,422 B `f67a9984…a894`（`SAMEORIGIN`）；`/study-agent.html` 200 922,422 B（`DENY`）；`/cloud` 200 294,813 B `2e74c782…ab09`（`DENY` + CSP）；health 200。
  - 线上真实 Chrome（1440×1000 落地页 iframe 实机）：自动演示 6.4s 抵达人工闸门（3 个接受按钮可见）、导览条停靠 topbar 标题槽且 4 个按钮完整无截断、审稿卡 CTA「去人工闸门处理（3）」可见可点；320 视口文档宽 0 溢出；全页仅 2 个同源请求、0 外链、0 console/page error。
- 门禁实测汇总：红队独立验收 **102/102**（第 6 轮）；`t108-embed` **15/15**（该测试文件字节冻结未改）；`t113_guide_check` **122/122**；Node 单测 **361/361**；`perf_budget` ok；`g3_material_check --strict` **25/25**；`deploy_release` dry-run problems=[]；`t30a-materials --strict --no-network` openP0/P1=0（仅既有 P2）；`t30b-site-chrome` 3/3；`harness-ui-selftest` **228/228**；`cloud_ui_smoke` **133/133**；`t111-canvas static,ui --strict` 通过；`t111_audit` **35/35**；`t103_audit` **34/34**；`t103b_audit` **83/83**；`t102-final --sections visual,release,perf` **113 项**（P0=0 / P1=0，仅 6 项既有 P2 与 1 项 info 基线哈希提示）；`t103c-agent-collab --sections all` **348/349**（唯一 FAIL 为 Windows 环境 `gate-node` 走 `bash -lc` 不可用，本机 `node --test` 361/361 覆盖同内容）；部署后在线 `t30a-materials --strict` **ok:true**（四端在线指纹与预期一致）。
- 设计与修复明细：`design/t-114-guide-acceptance-fixes.md`。

## 49. T-115 分步引导视觉升级（聚光舞台 + 步骤说明卡 + 独立离线演示导览，2026-12-24）

- 背景：用户复核线上演示指出「这些演示不还是没变吗，分布引导效果在哪呢」——落地页内嵌 iframe 只有顶栏细条 + 2px outline 描边，标题残字在条右侧透出，审稿卡 CTA 半截压在吸顶摘要条上，且用户接管后手动跑到闸门导览条仍停在旧步骤 1/3；由落地页「打开离线演示（无需联网/Key）」打开的独立 `/study-agent.html` 完全没有导览。
- 实现摘要（仅增强层 `src/ui/harness.js` / `harness.css` / `harness-template.html` 与 `site/index.html` 数字；`app.js` / `styles.css` / `template.html` / `src/harness/*` / `src/data/*` / `web/*` 仍零 diff）：
  - 新增静态初始隐藏的非模态叠加层：聚光舞台 `#tgSpot`（fixed + `outline:3000px solid rgba(24,24,27,.36)` 挖孔遮罩、2px teal 描边、8px 圆角、`pointer-events:none`）与步骤说明卡 `#tgTip`（3 个进度圆点 + 600 字重 13px 标题 + 12px 说明 + teal 左边框，白色卡片，无阴影/无渐变）。`sync()` 按导览步骤定位：K=0 聚光 7 阶段条并把说明卡贴其下；K=1 聚光决定列与 `#stream` 可见区交集并把说明卡贴其上（不再压摘要条）；K≥2 隐藏聚光舞台、说明卡贴工作台底栏上方；内宽 <600 隐藏说明卡；接管/跳过/停止（`stop()` 置 `GD=0` 并 `sync()`）/弹窗即隐藏。标题复用导览条 6 条面板文案，说明 6 段写入 `TX`。
  - 导览条停靠修复：`place()` 停靠标题槽时加 `html.tgDock` 隐藏 `.title-wrap`（不再露出标题残字），宽度回归内容自适应（不再越界到顶栏右侧）；`body>#tgBar>.tgp{flex:1 1 auto}` 令面板铺满导览条、`body>#tgBar>.tgp::before` 加 teal 状态圆点；均使用全新唯一选择器，CSS 卫生零增量。
  - CTA 叠压修复：embed 摘要条 `.bs-head` min-height 30→24 / `.bs-toggle` 28→24（摘要高 32→26px），`revealGateCta()` 目标由中心改 `wantTop = base + 5`（CTA 整颗落在吸顶摘要/导览条下沿之下），实测摘要高 26px、CTA 完整可见、t108 闸门可见区 384px ≥380px。
  - 独立演示入口导览：`initT108Embed` 启用条件 = `?embed=1` 或 `location.pathname` 以 `/study-agent.html` 结尾（独立入口不加 `embed` 类）；裸 `/harness` 仍提前返回，零导览 / 零新增监听 / 零计时器。
  - 接管陈旧步骤修复：点击 `#btnRun/#btnStep/#btnLoadDemo` 80ms 后同步闸门状态；非 RM 下 500ms 轮询 `tour=idle && K=0 && waiting()` 时同步 K=1（面板 1/3→2/3、`data-hi=g`），不再停在旧步骤。
  - 测试与同步：`tests/unit/t113-demo-guidance.test.js` 新增 T-115 U1/U2（叠层模板/唯一样式/无禁令属性/标题槽整槽停靠、独立入口完整导览、接管后手动到闸门同步 2/3、裸 /harness 零增量），Node 361→363；`site/index.html` 更新离线字节 `925,779 B`、短指纹 `e455669a…594c`、gzip9 `223,079 B`、Node `363/363`；同步 `deploy_release.mjs`、`g3_material_check.mjs`、`t89/t90/t92/t97/t102/t30a` 指纹常量（t30a 字节白名单仅追加 925779/223079，不删历史值）；`tests/redteam/t108-embed.mjs` 字节冻结未改。
- 新指纹（最终构建，已部署）：
  - Harness：**925,779 B / `e455669ae42e8ad5c51a371a388e0b2f5bc81930cd50b63ab6945207c09a594c`**（短 `e455669a…594c`，gzip9 **223,079**；收紧线 ≤223,397 余量 **318 B**，硬上限 962,086 / 224,933 未上调、余量 **1,854 B ≥ 1,536 B**）。
  - 落地页：**32,634 B / `1aac37d821059f0517754ace6b2dc78c5942d79a89c2c9ae98c53cfda751dc68`**（短 `1aac37d8…dc68`，gzip9 **9,867**；上限 43,600 / 12,200 未上调）。
  - 云端：**294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`**（短 `2e74c782…ab09`）未变；legacy：**699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`** 逐字节不变。
  - CSS 卫生（`perf_budget`）：`duplicateSelectors=479`、`overriddenDeclarations=287`、`important=19`、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`（零增量）。
- 门禁实测汇总（2026-12-24，本地 Windows + 真实 Chrome/CDP；`t108-embed.mjs` 字节冻结未改）：
  - Node：`363/363`（新增 T-115 U1/U2 两项）；`scripts/check.mjs`、`scripts/privacy_scan.mjs` 通过；`scripts/perf_budget.mjs` 通过（Harness 925,779 B / gzip9 223,079；site 32,634 B / gzip9 9,867；CSS 卫生 479/287/19、deadTokens 0、rootBlocks 1、outlineNone 0 零增量）；`deploy_release.mjs` 干跑 `problems=[]`。
  - 红队与专项：`t108-embed` 15/15；`t113-guide-review` 100/100（含 landing 4 视口、drawer/kbd/esc/modal/rm 与 nonembed 零增量）；`scripts/t113_guide_check.mjs` 122/122；`harness-ui-selftest` 228/228；`cloud_ui_smoke` 133/133；`t111-canvas --sections static,ui --strict` 615 项 0 失败；`t111_audit` 35/35；`t103_audit` 34/34；`t103b_audit` 83/83；`t103c-agent-collab --sections all` 348/349（唯一失败为已知 Windows `gate-node` 环境项）；`g3_material_check --strict` 25/25；`t30a-materials --strict --no-network` ok（仅既有 P2 1 项）；`t30b-site-chrome` ok 3/3。
  - `t102-final --sections visual,release,perf`：visual 96/96 全过、release 项全过（新指纹一致、legacy 逐字节不变、云端未变）；既有 P2 1 项（离线首屏淡入 opacity 口径）；`perf-offline-first-screen` 与 `perf-cloud-first-screen` 2 项 P1 在本次宿主机复测为 372–605 ms（阈值 150 ms、T-101 基线 96/89 ms），**未改动的云端版同样慢 4–5 倍**，判断为宿主机性能波动、非本次改动引入；另 `baseline-head-equals-origin-main` 为提交前 info 项（提交后即一致）。
- 部署与线上核验（2026-12-24，`deploy_release.mjs --execute`）：`BACKUP_OK:20261224T094926Z` / `APPLY_OK` / `DEPLOY_OK`，四端逐件哈希一致（`/` 32,634 B、`/harness` 与 `/study-agent.html` 925,779 B、`/study-agent-harness.html` 925,779 B、`/cloud` 294,813 B 未变）；响应头 `/`·`/study-agent.html` DENY、`/cloud` DENY，`/harness`·`/study-agent-harness.html` SAMEORIGIN。线上真机（`private/accept/t115_online_check.mjs`，真实 Chrome/CDP，证据图 `d:/AIC智能体互联/输出/harness-preview/t115-online/`）**12/12 全过**：落地页 1440×1000 内嵌 iframe 自动到闸门显示 `2/3 · 人工闸门拍板定稿` + 决定列聚光（`[299,259,748,319]`，3000px 遮罩）+ 说明卡（`人工闸门拍板定稿 / 逐条处理阻断：接受修改、改写或覆盖。`，pips `110`），工作台轮播显示 `3/3 · 主张证据对应` + 说明卡贴底栏上方，停驻后保持闸门聚光，标题残字隐藏且文档横向溢出 0；独立 `/study-agent.html` 1440×900 自动导览 run→gate 全过（`embed=false`，`2/3` + 说明卡 + 聚光 `[1042,483,357,262]`）；320×640 落地页聚光仍在、说明卡自动隐藏、iframe/doc 均无横向溢出；全程 0 外链、0 console/page 错误。

## 50. T-116 命名口径收口（公共界面统一为「Study Agent · 科研协作工作台」，2026-12-24）

- 背景：用户反馈落地页主标题「Study Agent · 科研协作 Harness」同时出现 Agent 与 Harness 两个英文术语，像术语堆叠、不够严谨；且下方副文案本来就用「科研协作工作台」，标题与副文案口径不一致。
- 决策：公共界面统一为「产品名 Agent + 中文品类 科研协作工作台」；Harness 仅作为工程/架构内部术语保留在文档、路由 `/harness`、脚本与测试命名中，不再出现在产品标题与营销文案。
- 落地页 `site/index.html`：
  - `<title>` / meta description → `Study Agent · 科研协作工作台`（meta 精简为「可核验、可复算、人工拍板」）；移除导航 `brand-badge` HARNESS 与对应 CSS；eyebrow → `离线 + 云端双轨`；H1 → `Study Agent · 科研协作工作台`；livewin 标题 → `Study Agent · 实机演示`；新窗口链接 → `新窗口打开完整工作台`；iframe title → `Study Agent 离线实机演示：自动运行内置 7 阶段演示，可在人工闸门拍板并导出`；亮点芯片 → `同一套离线内核`；raw facts `Harness …` → `离线版 …`；测试卡注 → `离线工作台自检`；隐私说明 → `同源离线工作台`；页脚 → `Study Agent · 科研协作工作台`（落地页可见文案不再出现 Harness）。
- Harness 构建模板 `src/ui/harness-template.html`：`<title>` → `Study Agent · 科研协作工作台`；侧栏品牌角标 `HARNESS` → `离线版`；品牌副标题与静态欢迎边界 `科研协作 Harness` → `科研协作工作台`；环境标记 `LOCAL · HARNESS` → `LOCAL · 离线版`。运行时欢迎边界由锁定 `src/ui/app.js` 注入，故在 `scripts/build_harness.mjs` 打包期（仅内存）将 `科研协作 Harness` 统一替换为 `科研协作工作台`，不改磁盘 `app.js` 字节，legacy 与红队锁定路径零 diff 保持。
- 离线增强层 `src/ui/harness.js`：命令面板标题 `Harness 命令` → `工作台命令`、搜索 aria-label 同步、命令面板/快捷键帮助页脚 `Study Agent · Harness` → `Study Agent · 科研协作工作台`（仅改可见文案，内部 id/hook/注释与脚本命名保持不动）。
- 边界说明：云端增强内部页 `/cloud`、legacy 附件与锁定路径 `web/*`、`src/ui/app.js` 由红队 `RT-S-locked-paths-zero-diff` 与指纹契约冻结，本轮保持零 diff；公共主站、内嵌实机演示、独立离线工作台与离线增强层可见文案已无 Harness 品牌残留。
- 契约同步：`tests/unit/t98-visual-language.test.js` 同步 livewin-title 新标题与站点 `--bd` 边框消费点 21→20（删除导航角标规则）；`scripts/t113_guide_check.mjs` 同步站点 `--bd` 渲染检查 20 处；`scripts/g3_material_check.mjs` 同步 required/hero/facts 文案与 site 指纹；`deploy_release.mjs`、`t89/t90/t92/t97/t102/t30a` 指纹常量同步（t30a 字节白名单仅追加 925829/223109/9833，保留历史值）；`t108-embed.mjs` 字节冻结未改。
- 新指纹（最终构建，已部署）：
  - Harness：**925,829 B / `fe57c77a962b2c33c5fdc15fe95bb64cf0326b7d6f2baf24c3e0043bc0948dad`**（短 `fe57c77a…8dad`，gzip9 **223,109**；收紧线 ≤223,397 余量 **288 B**，硬上限 962,086 / 224,933 未上调、余量 **1,824 B ≥ 1,536 B**）。
  - 落地页：**32,388 B / `b323ca5cdabd8837a7c36c70f94e2132bbfaaf8d22f35f54c2e6bb888632d6ef`**（短 `b323ca5c…d6ef`，gzip9 **9,833**；上限 43,600 / 12,200 未上调）。
  - 云端：**294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`** 未变；legacy：**699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`** 逐字节不变。
  - CSS 卫生（`perf_budget`）：`duplicateSelectors=479`、`overriddenDeclarations=287`、`important=19`、`deadTokens=0`、`rootBlocks=1`、`outlineNone=0`（零增量）。
- 门禁实测汇总（2026-12-24，最终构建，本地 Windows + 真实 Chrome/CDP；`t108-embed.mjs` 字节冻结未改）：
  - 静态与契约：Node `363/363` 全过；`scripts/check.mjs` 通过；`scripts/privacy_scan.mjs` `findings=[]`；`scripts/perf_budget.mjs` `ok=true`（Harness 925,829 B / gzip9 223,109；site 32,388 B / gzip9 9,833；CSS 卫生 479/287/19、deadTokens 0、rootBlocks 1、outlineNone 0 零增量）；`scripts/g3_material_check.mjs --strict` 25/25；`deploy_release.mjs` 干跑 `problems=[]`。
  - 红队与专项：`t108-embed` 15/15；`t113-guide-review` 100/100（含 landing 4 视口、drawer/kbd/esc/modal/rm 与 nonembed 零增量）；`scripts/t113_guide_check.mjs` 122/122；`harness-ui-selftest` 228/228；`cloud_ui_smoke` 133/133；`t111-canvas --sections static,ui --strict` 615/615；`t111_audit` 35/35；`t103_audit` 34/34；`t103b_audit` 83/83；`t30b-site-chrome` 4 视口 ok；`t30a-materials --strict` ok（仅既有 P2 `site-link-count-zero`；外链 curl 探测在本机网络受限，不计入门禁）。
  - `t102-final`：`--sections release` 通过（P0/P1=0；新指纹一致、legacy 逐字节不变、云端未变；P2 5 项既有文档/基线项）；`--sections visual,perf` visual 全过，`perf-offline-first-screen` 与 `perf-cloud-first-screen` 2 项 P1 在宿主机复测 418.8 / 641.1 ms（阈值 150 ms、T-101 基线 96.4 / 89 ms，未改动的云端版同样慢 6–7 倍），判断为宿主机性能波动、非本次改动引入；既有 P2 1 项（离线首屏淡入 opacity 口径）与提交前 info 项 `baseline-head-equals-origin-main` 保留记录。
- 部署与线上核验（2026-12-24，`deploy_release.mjs --execute`）：`BACKUP_OK:20261224T120323Z` / `APPLY_OK` / `DEPLOY_OK`，四端逐件哈希一致：`/` 32,388 B / `b323ca5c…d6ef`（`X-Frame-Options: DENY`）、`/harness` 与 `/study-agent-harness.html` 925,829 B / `fe57c77a…8dad`（`SAMEORIGIN`）、`/study-agent.html` 925,829 B / `fe57c77a…8dad`（`DENY`）、`/cloud` 294,813 B / `2e74c782…ab09` 未变（`DENY`）。线上真机（`private/accept/t116_online_check.mjs`，真实 Chrome/CDP，证据图 `d:/AIC智能体互联/输出/harness-preview/t116-online/`）**13/13 全过**：落地页 1440×1000 标题/eyebrow/无 HARNESS 角标/可见文案无 Harness，内嵌 iframe 标题与品牌副标题为「科研协作工作台」、角标「离线版」、环境「LOCAL · 离线版」、无旧边界串、无可见 Harness、0 外链 0 错误；裸 `/harness` 欢迎边界为「当前版本：科研协作工作台 + 内置数据分析演示…」，命令面板标题「工作台命令」、页脚「Study Agent · 科研协作工作台」、aria 标签同步且无可见 Harness；独立 `/study-agent.html` 自动导览运行中命名一致、无旧边界串、无可见 Harness；320 落地页无横向溢出；线上响应字节与哈希逐端一致。


## §51 T-118 落地页材料区更新与 `/privacy` 入口（2026-12-25）

- 背景：用户指出落地页 `#submission`（视频与提交材料）仍是占位/草稿口径（3 分钟占位视频、设计草稿链接、待负责人 Session ID 等），且页内「部署边界」仍写旧临时域名 `sslip.io`。本轮更新 `site/index.html`（不改 `release/` 三份产物）：
  - `#submission` 改为最终交付口径：3 分 36 秒实机演示视频（已制作完成，1920×1080 / 30fps / 中文字幕 + 完整旁白，随参赛帖文由负责人本人上传，本页不自动播放、不嵌入外链）；最终帖文、9 张真实产品截图 + 8 张开发过程截图、3 个完整 Session ID 已备齐（按官方要求随帖文提交，落地页不公开 Session ID）；保留离线工作台 `/study-agent.html`、云端增强 `/cloud` 入口（离线/云端 CTA 各 3 处）。
  - 边界与隐私口径同步：部署边界改为阿里云 ECS 裸 IP HTTP（未备案域名受 ICP 拦截，未绑定自有域名与 HTTPS；云端仅用于公开文献检索与演示，请勿输入隐私或未发表数据；未做 2C4G 多并发压测与手机蜂窝网络人工验收）；检索源补 arXiv；匿名限额改为 3 次/24h（每日预算 200 次 / 200k tokens，超限自动降级为离线演示）；页脚日期 2026-12-25。
  - CSS 仅将 `.video-slot` 虚线改实线、删除 `.ph-icon{display:none}`、新增 `.video-slot .tag-row{margin:14px 0 0}`；`--bd` 消费点保持 20；无新增脚本/图片/视频/外链，唯一外链仍为 GitHub 仓库。
  - 裸 IP Caddy 增加 `path_regexp ^/privacy/?$` → 302 `http://47.114.38.125/study/#privacy`，解决用户截图路径在裸 IP 下 404 的问题。
- 新指纹（当前候选）：
  - 落地页：**32,924 B / `f2ef20cdc01250d87eeb262c57fe6911ec23f6c619b07e37b5feb4bdcea17327`**（短 `f2ef20cd…17327`，gzip9 10,209；上限 43,600 / 12,200 未上调）。
  - 离线单文件：**925,829 B / `fe57c77a962b2c33c5fdc15fe95bb64cf0326b7d6f2baf24c3e0043bc0948dad`** 未变（gzip9 223,109）；云端：**294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`** 未变（gzip9 76,471）；legacy：**699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`** 逐字节不变。
  - CSS 卫生（`perf_budget`）：`web dup 445 / overridden 220 / important 17；harness dup 479 / overridden 287 / important 19`（零增量，deadTokens 0 / rootBlocks 1 / outlineNone 0）。
- 契约同步：`scripts/g3_material_check.mjs`（site 指纹 + required 文案）；`scripts/deploy_release.mjs`（site 指纹、默认 `publicBase=http://47.114.38.125`、`--landing-path /study/`）；`tests/redteam/t89/t90/t92/t97/t102/t30a` 指纹与字节白名单同步（t30a 仅追加 32924 / 9917 并切换裸 IP 链接期望，保留历史值）；`README.md` 落地页指纹同步。
- 本地门禁实测（2026-12-25）：Node `363/363`；`g3_material_check.mjs --strict` `25/25`；`check.mjs` `ok:true`（`filesScanned:355`、`privacyFindings:0`）；`perf_budget.mjs` `ok:true`（site 32,924 B / gzip9 **10,209**；CSS 卫生 web 445/220/17、harness 479/287/19）；`deploy_release.mjs` 干跑 `problems=[]`；`t30b-site-chrome` 4 视口 ok（0 溢出、0 外链、2 请求）；`scripts/t113_guide_check.mjs` `122/122`；`t102-final --sections release` P0/P1=0（P2 5 项既有）。
- 部署与线上实测（2026-12-25 17:59 CST，`node scripts/deploy_release.mjs --execute`）：`BACKUP_OK:20261225T095905Z` / `APPLY_OK` / `DEPLOY_OK`，四端逐件哈希一致：`/study/` 32,924 B / `f2ef20cd…17327`（`X-Frame-Options: DENY`）、`/harness` 与 `/study-agent.html` 925,829 B / `fe57c77a…8dad`、`/cloud` 294,813 B / `2e74c782…ab09`；`/api/healthz` 200。公网外部 Playwright 实测（1440×1000 与 390×844）：`/study/#submission` 新文案可见（3 分 36 秒实机演示视频、最终帖文 / 9 张产品截图 + 8 张开发截图 / 3 个完整 Session ID 已备齐；离线演示 / 云端增强 / GitHub 仓库入口正常）；`/privacy` 与 `/privacy/` 均 302 → `/study/#privacy` 并滚动到隐私段（顶距 64px）；`#privacy` 已含 OpenAlex / Crossref / arXiv 与裸 IP HTTP 边界；两视口无横向溢出、请求主机仅 `47.114.38.125`（0 外链），控制台仅有 2 条 browser meta CSP `frame-ancestors` 无害提示。
