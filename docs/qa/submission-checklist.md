# G3/G4 提交材料合规核对清单（T-30C 最终复验）

> 复核日期：**2026-12-21**（T-30C 最终复验；基线记录 2026-12-20）  
> 预期合并树：main **`3d71af1`** + 设计分支 `design/t-30-g3` @ **`c9107b0`**（PR #98，7 个 `design/` 文件）+ 工程分支 `feat/t-30-g3-site` @ **`82636f9`**（PR #97：`site/index.html`、`scripts/g3_material_check.mjs`、`docs/qa/g3-landing-deploy.md`）+ 红队 `test/t-30-g3-materials` 复验提交。  
> 口径来源：`docs/01-rubric-map.md`「提交硬性清单」、`docs/00-brief.md`、`docs/roadmap.md`、`docs/team-work-spec.md`、`docs/qa/cloud-p1-acceptance.md` §9、`docs/qa/g3-landing-deploy.md`。**发布前需负责人再次核对官方最新细则**（rubric map 记录为 2026-12-16 rev 792，可能已更新）。  
> 本清单**不构成发布授权**；提交/发帖/上传/账号操作只由**负责人本人**执行；Agent 不代操作、不编造。  
> 状态图例：`已验证（仓库/自动）` = 有本仓库文件或自动命令证据；`待负责人提供` = 需负责人给出原件/链接/账号/确认，仓库不编造；`未运行（待负责人）` = 需人工/部署后实测；`待负责人确认` = 材料已具备但最终选择/签字由负责人完成。  
> 负责人确认列：默认 `待负责人确认`；负责人本人在提交前逐项签字/回复后改为 `已确认`。

## A. 官方硬性清单（逐项）

| # | 官方要求 | 证据（仓库/命令/链接） | 状态 | 负责人确认 |
|---|---|---|---|---|
| A1 | 帖子类别/标签/标题正确 | 官方类别：TRAE AI 全国大学生创造力大赛 · 学习科研赛道（`docs/00-brief.md:5`）；`design/g3-post-draft.md` §1 提供 3 个标题候选（推荐 1，负责人定稿）；帖子标签/平台类别字段未在仓库写死 | 材料已验证（design `c9107b0`）；**最终标题/标签/类别选择待负责人提供** | 待负责人确认 |
| A2 | 个人参赛 | `docs/00-brief.md:5`、`docs/team-work-spec.md:10` 均记录「个人参赛」；报名账号/身份信息仅负责人持有 | 文档口径已验证；报名身份 **待负责人提供** | 待负责人确认 |
| A3 | 正文四要素：产品简介 / 体验地址 / 演示视频 / TRAE 实践过程 | `design/g3-post-draft.md`：§2.1 产品简介、§2.2 体验地址（离线/云端/GitHub）、§2.3 演示视频（占位：待负责人录制上传）、§2.8 TRAE 实践过程；`design/g3-landing-spec.md` 与 `site/index.html` 同源 | 四要素结构已验证（design `c9107b0`）；**视频链接占位与最终正文定稿待负责人** | 待负责人确认 |
| A4 | 公开体验链接（无痕 + 手机网络可访问） | 部署后 curl（2026-12-20，见 `docs/qa/g3-landing-deploy.md` §7/§8）：`https://study.47.114.38.125.sslip.io/` → **200** `text/html; charset=utf-8` 39,089 B `e900de9c…56dc`（暗色 G3 落地页）；`/harness`、`/study-agent-harness.html` 与 `/study-agent.html` → **200** 804,240 B `28bc02dc…4428`（同一暗色 Harness 离线工作台）；`/cloud` → **200** 172,302 B `a0fc302b…ba7a`（暗色云端增强）；`/api/healthz` → 200；`/server/app.js` → 404；GitHub → 200 | 匿名自动可达已验证（根路径为暗色落地页，主 CTA 指向 `/harness`；`/study-agent.html` 已统一为同一 Harness 文件，legacy 699,675 B 仅保留仓库兼容附件）；**无痕浏览器 + 手机网络人工验收未运行（待负责人提供记录）**；`sslip.io` 为临时域名 | 待负责人确认（需无痕+手机网络截图/记录） |
| A5 | 离线 HTML 附件（双击可用、0 外部请求） | 主附件 `release/study-agent-harness.html`：**804,240 B / `28bc02dc…4428`**（暗色 Harness 主题，复用同一运行时/app.js；145/145 新 Chrome 自检、build-harness 单测通过）；兼容附件 `release/study-agent.html`：**699,675 B / `39c4d3fc…13ba`**（legacy 回归 g1 386/386 等全绿；仅仓库回归/兼容附件，不对外提供主入口）；均 0 外链/0 console 错误 | 文件与自动验收已验证；**平台附件上传/大小限制与下载后双击实测待负责人提供** | 待负责人确认 |
| A6 | 视频 1–5 分钟 | `design/g3-demo-script.md`（design `c9107b0`）：3 分钟分镜/旁白/字幕规范/脱敏与禁用表述，明确 **3:00（1–5 分钟要求内）**；帖文与落地页视频为占位（待负责人录制/上传） | 脚本已验证；**实际视频文件/链接、实际录制时长（秒）与上传待负责人提供**（不估算） | 待负责人确认 |
| A7 | 关键开发过程截图 ≥3 张 | `design/g3-screenshot-list.md`（design `c9107b0`）：8 张已有真实截图（负责人提供，01/08 已知前缀、02–07 文件名以负责人实际为准）+ D-01–D-03 开发过程截图 ≥3 张（待负责人提供）；规则明确截图放 `private/` 或负责人提交材料，不引用 `d:/` 本机路径、不把 `d:/` 当网页资产；`site/index.html` 无 `<img>` | 清单规则已验证；**实际截图文件/文件名/脱敏确认待负责人提供**（仓库不存图片原件） | 待负责人确认 |
| A8 | 完整 Session ID ≥3 个 | `design/g3-post-draft.md` §2.9 仅 3 处 `[待负责人提供：完整 Session ID #1/#2/#3]` 占位；`site/index.html` 仅显示“完整 Session ID（≥3）：待负责人提供（落地页不公开 Session ID）”；公开仓库不含具体 Session ID | 占位合规已验证；**完整 ID 原件与数量 ≥3 待负责人提供**（不写入公开仓库） | 待负责人确认 |
| A9 | 对外数字/引语/样本全部可溯源 | 真实部署记录（`docs/qa/cloud-p1-acceptance.md` §9，2026-12-20 负责人授权部署）：真实外网检索 **6 张证据卡**、**3 条 blocker**；真实 DeepSeek Flash LLM：`suggestedClaims=6`、`reviewNotes=6`、`rejected=0`、`citations.unknown=0`、latency **13,055ms**、prompt **1,486** / completion **1,497** tokens、`research-dossier.md` **47,344 字符**（含「模型建议（非证据）」）；真实检索无 LLM 记录 **47,105 字符** 与真实 LLM **47,344 字符**在 `site/index.html` 与 `design/g3-post-draft.md` 分别标注；离线 legacy **699,675 B** / Harness 主题 **804,240 B** / 云端 **172,302 B**；本地 fixture 三问数据（`10.1234/smoke.*`）未冒充真实检索；用户反馈：1 位用户自由反馈（非结构化，`docs/01-rubric-map.md`） | 数字/来源已与 `docs/qa/cloud-p1-acceptance.md` 对齐并由 `t30a-materials.mjs --strict` 校验；**新增引语/样本/数字须负责人提供原件** | 待负责人确认 |
| A10 | 真人测试如实（未做写 0，不估算） | `docs/01-rubric-map.md`：1 位用户自由反馈（非结构化）；结构化 **5 秒 / 60 秒 / T0–T1 记录 = 0 / 0**；`design/g3-post-draft.md`、`design/g3-demo-script.md` 均写明「未做真人测试/读屏器人工走查」；第二轮真人测试以 `docs/research/` 实际记录为准 | 当前结构化 0/0 与边界已记录；**第二轮真人测试结果待负责人/研究记录提供**，不得估算或编造 | 待负责人确认 |
| A11 | 隐私扫描通过 | 合并树实测（2026-12-21）：`node scripts/privacy_scan.mjs` / `node scripts/check.mjs` → **0 命中**（文件数见 §E 与日志）；`t30a-materials.mjs` 无密钥/凭据/具体 Session ID 检查通过；公开仓库无 `private/`、密钥、真实姓名/手机号/学号；部署 Key 仅 `/etc/study-agent/cloud.env`（600）不入仓库 | 自动扫描已验证；**发布前截图/视频/帖文/Session 清单的人工隐私复核待负责人确认** | 待负责人确认 |
| A12 | 链接失效风险 / 离线备份 | 风险：当前为 `study.47.114.38.125.sslip.io` 临时域名 + 单台 ECS，域名/证书/IP/实例变更会导致公开链接失效（`docs/qa/g3-landing-deploy.md` 记录部署/回滚）；离线备份：`release/study-agent-harness.html`（804,240 B / `28bc02dc…4428`）+ `release/study-agent.html`（699,675 B / `39c4d3fc…13ba`）+ 云端单文件（172,302 B / `a0fc302b…ba7a`）+ 视频/截图/Session 原件由负责人本地/网盘备份；建议随帖附离线 HTML 与视频备份 | 备份文件哈希已验证；**负责人备份位置/可恢复性与平台附件上传待负责人提供** | 待负责人确认 |
| A13 | 提交/发帖账号由负责人本人操作 | 全员红线：不提交比赛、不发帖、不公开部署、不代负责人操作账号（`docs/team-work-spec.md` 红线 1）；`design/g3-post-draft.md` 标注草稿未发布、上传/填写 Session ID 只由负责人本人执行 | 流程口径已验证；**提交账号与最终点击由负责人本人执行** | 待负责人确认 |
| A14 | 发布前再次核对官方最新细则 | `docs/01-rubric-map.md:3` 注明「发布前需再次核对官方文档」；当前依据为 2026-12-16 rev 792 | **待负责人提供**（官方最新版本核对记录） | 待负责人确认 |

## B. 待负责人提供清单（不编造，逐项待回填）

| 编号 | 待提供内容 | 关联项 | 状态 |
|---|---|---|---|
| P-01 | 帖子类别/标签/最终标题（三选一定稿） | A1 | 待负责人提供 |
| P-02 | 报名/个人参赛账号确认 | A2 | 待负责人提供 |
| P-03 | 帖文正文最终定稿与视频链接替换 | A3 | 待负责人提供 |
| P-04 | 无痕浏览器 + 手机网络访问公开链接的记录（截图/时间/网络） | A4 | 待负责人提供 |
| P-05 | 离线 HTML 附件在平台的实际上传与下载后双击验证 | A5 | 待负责人提供 |
| P-06 | 视频文件/链接、实际时长（秒，1–5 分钟）与旁白/字幕版本 | A6 | 待负责人提供 |
| P-07 | 8 张已有截图的实际文件名/画面说明与 ≥3 张开发过程截图原件 | A7 | 待负责人提供 |
| P-08 | ≥3 个完整 Session ID 台账原件（不提交公开仓库） | A8 | 待负责人提供 |
| P-09 | 对外引语/样本/用户反馈原件与引用许可（如有新增） | A9/A10 | 待负责人提供 |
| P-10 | 第二轮真人测试实际记录/是否完成（未做写 0） | A10 | 待负责人提供 |
| P-11 | 发布前人工隐私复核（截图/视频/帖文/Session 清单） | A11 | 待负责人提供 |
| P-12 | 备份位置与可恢复性确认（离线 HTML/云端单文件/视频/截图/Session） | A12 | 待负责人提供 |
| P-13 | 提交账号与最终发布由负责人本人执行确认 | A13 | 待负责人提供 |
| P-14 | 官方最新细则复核记录（rev/日期/差异） | A14 | 待负责人提供 |

## C. 当前仓库无法核验 / 未运行项（如实记录）

- **无痕 + 手机网络人工验收**：未运行（自动匿名 curl 200 不能替代无痕浏览器/手机网络人工验收）。
- **视频实际录制/时长/上传**、**截图原件与 02–07 实际文件名**、**完整 Session ID**：仓库不保存原件/不提交 Session ID，待负责人提供。
- **平台附件上传/文件大小限制**、**帖子表单类别/标签**：需在官方平台内由负责人确认。
- **第二轮真人测试**：以研究记录为准；结构化 5 秒/60 秒/T0–T1 当前仍为 **0/0**。
- **2C4G 多并发压测、自有域名 HTTPS**：`docs/qa/cloud-p1-acceptance.md` §9 明确尚未运行；`sslip.io` 为临时域名。
- 设计/工程 G3/G4 材料已在预期合并树到位（`site/index.html`、`design/g3-demo-script.md`、`design/g3-post-draft.md`、`design/g3-screenshot-list.md`、`design/g3-landing-spec.md`、`docs/qa/g3-landing-deploy.md`、`scripts/g3_material_check.mjs`）。

## D. 校验脚本与自动证据

- `tests/redteam/t30a-materials.mjs`：静态检查 5 个目标文件 + 参考 acceptance/两 release；链接/路径、无外链资源/密钥/旧名/夸大词、占位符仅视频与 Session ID、截图清单规则、指标与 acceptance 一致（含 47,105 与 47,344 分别标注）、site CSP/静态标签/URL 白名单；curl root/offline/cloud/GitHub；`--strict` 缺失/不一致 exit 1；「待负责人提供」只记录不误判。
- `tests/redteam/t30b-site-chrome.mjs`：本地静态服务 + 真实 Chrome/CDP，320×640 / 768×1024 / 1440×900 检查无横向溢出、img/script/iframe=0、双 CTA 可见、GitHub 链接、0 外部请求、0 console/page 错误、CSP。
- 工程自带 `scripts/g3_material_check.mjs`（25/25 通过，作为交叉参考，不替代红队独立脚本）。

## E. T-30C 最终复验记录（2026-12-21）

```text
预期合并树：main 3d71af1 + design/t-30-g3 c9107b0 + feat/t-30-g3-site 82636f9 + 红队复验提交
$ node tests/redteam/t30a-materials.mjs --strict
EXIT:0  checksPassed 21/22  failedChecks ["site-link-count-zero"]  openP0=0 openP1=0 openP2=1  pendingOwner=25
  5 个目标文件齐全；双 CTA href=/study-agent.html 与 /cloud、GitHub 链接一致；无外链资源/密钥/旧名「研枢/对证」/夸大词；
  占位符仅「待负责人」的视频与 Session ID；截图清单不把 d:/ 当网页资产；47,105（无 LLM 真实检索）与 47,344（真实 LLM）分别标注；
  指标 6 证据卡、6+6、0 unknown、3 blocker、13,055ms、1,486+1,497 tokens、47,344 字符、699,675 B、172,302 B 与 acceptance 一致。
  links（curl 2026-12-21）：
    https://study.47.114.38.125.sslip.io/                 200 text/html 39,089 B sha256 e900de9c…56dc（暗色 G3 落地页）
    https://study.47.114.38.125.sslip.io/harness          200 text/html 804,240 B sha256 28bc02dc…4428（暗色 Harness 离线工作台）
    https://study.47.114.38.125.sslip.io/study-agent.html 200 text/html 804,240 B sha256 28bc02dc…4428（与 /harness 同一 Harness 文件；legacy 699,675 B 39c4d3fc…13ba 仅仓库兼容附件）
    https://study.47.114.38.125.sslip.io/cloud            200 text/html 172,302 B sha256 a0fc302b…ba7a（暗色云端增强）
    https://github.com/TianWenzzzh/research-harness        200 text/html（final 同 URL）
  P2：site/index.html <link> 数量 1（仅 <link rel="icon" href="data:,">；无网络请求，非阻断；若严格零 link 可移除该标签）

$ node tests/redteam/t30b-site-chrome.mjs
EXIT:0  2/2  320×640 / 768×1024 / 1440×900：doc/body 横向溢出 0；img=0 script=0 iframe=0 link=1(data favicon)；
  双 CTA /study-agent.html、/cloud 可见；GitHub 链接存在；每视口总请求 1（文档本身）、外部请求 0；console/page 错误 0；CSP default-src 'none' + connect-src 'none'

$ node scripts/g3_material_check.mjs   25/25 ok:true（工程脚本，交叉参考）
$ npm test                             # tests 291  # pass 291  # fail 0
$ node scripts/check.mjs / privacy_scan  0 命中（合并树 + 红队 3 文件 = 229 文件；工程合并树单独 226 文件）
$ node scripts/build.mjs / build_cloud.mjs
  离线 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（不变）
  云端 172,302 B / a0fc302b671120a02a514adf6c945de3666ddb549b17edf23578c64f0a90ba7a（暗色主题重建）
  Harness 804,240 B / 28bc02dcd66693ad2963a41a8d46e1d152a0333196544b4bf149b7f63dca4428（暗色 Harness 离线单文件；线上 /harness 与 /study-agent.html 同一文件）
  legacy 兼容 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（仓库回归/兼容附件，不对外）
  落地页 39,089 B / e900de9cd5e07ad7550ce4431261cfc1ceed8337cc1240b11f64b1ecc10556dc
```

**最终结论：不存在阻断合并的发现**（P0=0、P1=0；仅 1 项非阻断 P2：`site/index.html` 含 1 个 `data:` favicon `<link>`，不产生外部请求；若要求字面 `link=0` 可移除该标签）。发布前仍需负责人完成 §B 的 P-01–P-14（尤其无痕+手机网络验收、视频/截图/Session 原件、人工隐私复核、官方细则复核）。

## F. T-86 白色极简主题复验记录（2026-12-21）

```text
$ node scripts/build_harness.mjs / build_cloud.mjs
  Harness 816,295 B / 48b9153d45907af205bf25e8a5e2a1f62d7e8a007b7f6acd794a1a8de5265baf（白色极简 Harness；线上 /harness 与 /study-agent.html 同一文件）
  云端 184,285 B / 12a997da579441251d6c0c9a0fa06b20d6de556bb1030b0b63cee1517abdb5fb（白色极简云端增强）
  落地页 35,924 B / acbc809a00e134ae8b1d5c4b8fe2cb9599160dbbab3bc13a57c285a59540b7c2（白色极简 G3 落地页）
  legacy 兼容 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）

$ CHROME_BIN=... node tests/redteam/harness-ui-selftest.mjs → 145/145
$ node scripts/cloud_ui_smoke.mjs → 42/42
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → openP0=0 openP1=0
$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js" → 292/292
$ node scripts/check.mjs → ok；node scripts/privacy_scan.mjs → 0 命中
```

- 口径不变：内部自动化，非真人；G1 Gate 未签核；结构化 0/0；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。

## G. T-87 云端并入 Harness 外壳 + 去重离线入口复验记录（2026-12-21）

```text
$ node scripts/build_cloud.mjs
  云端 211,842 B / 9d895eb2031fc4c7b987b9a882d930a0bd244b7c497d62c89a3d2ff1ccfd88e8（云端 Harness 外壳；无离线入口）
  落地页 35,924 B / ae76688fb54f6a0057488ea3ef8c9155202aa747d6d55da30ac250d406c8d349（云端体积/哈希文案同步）
  Harness 816,295 B / 48b9153d45907af205bf25e8a5e2a1f62d7e8a007b7f6acd794a1a8de5265baf（未变）
  legacy 兼容 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）

$ node scripts/cloud_ui_smoke.mjs → 44/44（新增 cloud-harness-shell-entry / cloud-harness-shell-workspace）
$ node --test tests/unit/t29b-web-build.test.js → 1/1
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → openP0=0 openP1=0
```

- 口径不变：内部自动化，非真人；G1 Gate 未签核；结构化 0/0；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。

## H. T-88 云端右侧工作台（证据 / 轨迹 / 产物）复验记录（2026-12-21）

```text
$ node scripts/build_cloud.mjs
  云端 226,246 B / 831d7931c59c020661516d54e2b3275d2b4f55bab1802e9fb7e46dd7044a76a2（云端 Harness + 右侧工作台）
  落地页 35,924 B / d92611200e31aa577f0cfc71ca40933a9ad2d533dbaff640fba049af6782cf89（云端体积/哈希文案同步）
  Harness 816,295 B / 48b9153d45907af205bf25e8a5e2a1f62d7e8a007b7f6acd794a1a8de5265baf（未变）
  legacy 兼容 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）

$ node scripts/cloud_ui_smoke.mjs → 46/46（新增 cloud-workbench-tabs-toggle / cloud-workbench-live-counts）
$ node --test tests/unit/t29b-web-build.test.js → 1/1
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → openP0=0 openP1=0
links（curl 2026-12-21）：
  https://study.47.114.38.125.sslip.io/                 200 text/html 35,924 B sha256 d9261120…cf89（白色极简 G3 落地页）
  https://study.47.114.38.125.sslip.io/harness          200 text/html 816,295 B sha256 48b9153d…5baf（白色极简 Harness）
  https://study.47.114.38.125.sslip.io/study-agent.html 200 text/html 816,295 B sha256 48b9153d…5baf（与 /harness 同一文件）
  https://study.47.114.38.125.sslip.io/cloud            200 text/html 226,246 B sha256 831d7931…76a2（云端 Harness + 工作台）
```

- 口径不变：内部自动化，非真人；G1 Gate 未签核；结构化 0/0；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。

- 口径：内部自动化，非真人；G1 Gate 尚未签核；结构化 5 秒/60 秒/T0–T1 保持 0/0；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收/全自动科研」。

## I. T-89 云端 ⌘K 命令面板复验记录（2026-12-21，本地构建，待部署）

```text
$ node scripts/build_harness.mjs / build_cloud.mjs
  Harness 817,164 B / 6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12（白色极简 Harness + ready 态阶段点对比度与 1366 顶栏标题让位）
  云端 253,013 B / 282e160588a5703c4232489a9faa112b34509fe1c32f6a51411f50f557b5224b（云端 Harness + 右侧工作台 + ⌘K 命令面板）
  落地页 35,924 B / f00b948fcfc83de7565654d4b4ec2e05cdf6497d15930c126308be8eae236be0（离线/云端体积与哈希文案同步）
  legacy 兼容 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）

$ node scripts/cloud_ui_smoke.mjs → 66/66（新增 13 项云端命令面板断言 + 7 项红队补修：移动抽屉焦点陷阱与关闭态 inert、Key 弹窗检查配置状态文案/零发送）
$ node tests/redteam/harness-ui-selftest.mjs → 145/145
$ node --test tests/unit/t29b-web-build.test.js → 1/1
$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js" → 292/292
$ node scripts/check.mjs → ok；node scripts/privacy_scan.mjs → 0 命中
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → openP0=0 openP1=0
$ node tests/redteam/t30b-site-chrome.mjs → exit 0
```

- 同分支补修（红队基线）：P1-1 云端工作台抽屉 ≤1023 关闭态 `inert`/`aria-hidden`、打开焦点移入 `#btnWbClose` + Tab 陷阱 + 背景 `#center` `inert`、关闭/遮罩/Esc 返回 `#btnWbToggle`；P1-2 移动侧栏关闭态 `#sidebar` `inert`（屏幕外控件不可 Tab）、打开焦点移入 `#btnSideClose` + 陷阱、关闭/Esc/遮罩返回 `#btnMobileAgents`；P2 Key 弹窗改为「检查配置状态」，只读取 `features.llmConfigured`，不发送不保存输入，移除「保存并验证」误导表述。
- 部署阻塞：当前沙箱无 GitHub 认证（gh 未登录 / 无 token）且 SSH 22 端口连接超时，无法 push / 建 PR / 合并或部署；线上仍为 T-88（落地页 35,924 B / `d9261120…cf89`、Harness 816,295 B / `48b9153d…5baf`、云端 226,246 B / `831d7931…76a2`），本次未执行线上 curl，不假装部署。
- 口径不变：内部自动化，非真人；G1 Gate 未签核；结构化 0/0；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收」。

## J. T-90 P1 前置修复（C-01/C-02）本地构建记录（2026-12-21，待部署）

```text
$ node scripts/build_harness.mjs / build_cloud.mjs
  Harness 817,164 B / 6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12（未变）
  云端 256,633 B / fe24cacc8d7aaad727e434b0549674752457f4575daa28c318ef71e79721ac22（1024–1199 覆盖式工作台 + ≤480 移动紧凑布局）
  落地页 35,924 B / 78e6de8c0094cfa28d41c52103338616cef9e742377e7a78a570de7ab2dd2d8f（离线/云端体积与哈希文案同步）
  legacy 兼容 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）

$ node scripts/cloud_ui_smoke.mjs → 72/72（新增 C-01/C-02 布局与焦点回归断言）
$ node tests/redteam/harness-ui-selftest.mjs → 145/145
$ node --test tests/unit/t29b-web-build.test.js → 1/1
$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js" → 292/292
$ node scripts/check.mjs → ok；node scripts/privacy_scan.mjs → 0 命中
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → openP0=0 openP1=0
$ node tests/redteam/t30b-site-chrome.mjs → exit 0
```

- C-02：320×640 等待闸门 `#main` 可见高度 367px（修复前 0）；顶栏 53px、流程轨 44.6px、Composer 175.1px；闸门卡/决定按钮可见、触控 ≥40px、横向溢出 0。
- C-01：1024×768 工作台为覆盖式抽屉（360px），主区 780px 不变、标题 274.22px（修复前 0）、顶栏溢出 0（修复前 292）、闸门两列 340px（修复前 166px）；1440 保持三栏 244/848/348。
- 截图：`private/t90-p1/before/` 与 `private/t90-p1/after/`（本地 Chrome/CDP + fixture，非真人测试）。
- 部署阻塞：SSH 22 端口仍超时，未部署；线上仍为 T-88（落地页 35,924 B / `d9261120…cf89`、Harness 816,295 B / `48b9153d…5baf`、云端 226,246 B / `831d7931…76a2`）。

## K. T-90 证据↔主张交叉定位实现本地构建记录（2026-12-21，待部署）

```text
$ node scripts/build_harness.mjs / build_cloud.mjs
  Harness 817,164 B / 6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12（未变）
  云端 292,476 B / 90ec097c560d9377f159332ee58007e629430158da76826e66b6c608b3f5af6e（交叉定位/复制引用/搜索筛选）
  落地页 35,924 B / 5c32a2836b13a5c5389b8e5f47a6192a10d73a2c257f0c3f01262042774dd5ad（仅同步云端体积/哈希文案）
  legacy 兼容 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）

$ node scripts/cloud_ui_smoke.mjs → 79/79（新增 7 项 cloud-crosslink-* 交叉定位/复制/筛选/320/1024 断言）
$ node tests/redteam/t90-crosslink.mjs → 100 项：98 通过 / 0 失败 / 2 信息项（P0/P1/P2 failed=0）
$ node --test tests/unit/t90-crosslink.test.js → 2/2
$ node tests/redteam/harness-ui-selftest.mjs → 145/145
$ node --test tests/unit/t29b-web-build.test.js → 1/1
$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js" → 294/294
$ node scripts/check.mjs → ok；node scripts/privacy_scan.mjs → 0 命中
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → openP0=0 openP1=0
$ node tests/redteam/t30b-site-chrome.mjs → exit 0
```

- AC-19 口径：DOI 搜索字段以 `DOI: <doi 值>` 参与匹配（仅真实值存在时；缺失不匹配占位文案），`doi` 查询命中 2 张有 DOI 卡；`design/t-90-evidence-crosslink.md` §4.4.2 已同步。
- 截图：`private/t90-impl/screenshots/`（真实 Chrome/CDP + fixture；未提交公开仓库）。
- 部署阻塞：SSH 22 端口仍超时，未部署；线上仍为 T-88（落地页 35,924 B / `d9261120…cf89`、Harness 816,295 B / `48b9153d…5baf`、云端 226,246 B / `831d7931…76a2`）。

## L. T-91 工作台工具化本地构建记录（2026-12-21，待部署）

```text
$ node scripts/build_harness.mjs / build_cloud.mjs
  Harness 817,164 B / 6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12（未变）
  云端 298,846 B / 1506a473ba340606f9659703cfff796527bbc765be43e52c604007548dd61cff（调宽/页签键盘/窄中心闸门单列）
  落地页 35,924 B / c80105d982430370290110594dc23ef5a1ac1405faff7fb502c9fa5703eb6189（仅同步云端体积/哈希文案）
  legacy 兼容 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）

$ node scripts/cloud_ui_smoke.mjs → 84/84（新增 5 项 cloud-t91-* 调宽/窄中心/页签 roving/响应式隐藏断言）
$ tests/unit/t29b-web-build.test.js → 1/1（新增 T-91 契约断言）
$ node tests/redteam/harness-ui-selftest.mjs → 145/145
$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js" → 294/294
$ node tests/redteam/t90-crosslink.mjs → 100 项：98 通过 / 0 失败 / 2 信息项
$ node scripts/check.mjs → ok；node scripts/privacy_scan.mjs → 0 命中
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → openP0=0 openP1=0
$ node tests/redteam/t30b-site-chrome.mjs → exit 0
```

- 桌面工作台调宽 300–560（默认 348）、键盘 ←/→/Home/End/Enter/Space、双击复位、指针拖拽；`role=separator` + aria 同步；只内存，不写 storage，刷新复位，关闭重开保持；1024–1199 覆盖式与 ≤1023 抽屉隐藏调宽。
- 截图：`private/t91/shots/t91-*.png`（真实 Chrome/CDP + fixture；未提交公开仓库）。
- 部署阻塞：SSH 22 端口仍超时，未部署；线上仍为 T-88（落地页 35,924 B / `d9261120…cf89`、Harness 816,295 B / `48b9153d…5baf`、云端 226,246 B / `831d7931…76a2`）。

## M. T-91 规格对齐（W-01～W-16 / AC-01～AC-28）本地构建记录（2026-12-21，待部署）

```text
$ node scripts/build_harness.mjs / build_cloud.mjs
  Harness 817,164 B / 6379f16ec0c278e412a621855da4f67091c35e9839a9cf05553ec6d1f4c0ff12（未变）
  云端 303,509 B / a7ff40806cef2c2b6fc1cc6c17a5e9f4d2d5e274379cf69e44fa5382be0a13dc（规格对齐）
  落地页 35,924 B / 628abee69a02def795264b458951b76733030f049b68e046a5598f826504941b（仅同步云端体积/哈希文案）
  legacy 兼容 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）

$ node scripts/cloud_ui_smoke.mjs → 91/91（新增 7 项 T-91 规格断言）
$ tests/unit/t29b-web-build.test.js → 1/1；Node 294/294；harness 145/145
$ tests/redteam/t90-crosslink.mjs → 100 项：98 通过 / 0 失败 / 2 信息项
$ g3_material_check --strict → 25/25；t30a openP0/P1=0；t30b exit 0；check/privacy 0 命中
```

- 云端对齐；离线 W-02/W-03/W-05/W-06 等差距并入 T-93（本轮不强改离线）。
- 部署阻塞：SSH 22 端口仍超时，未部署；线上仍为 T-88。

## N. T-92 导出与回放体验本地构建记录（2026-12-21，待部署）

```text
$ node scripts/build_harness.mjs / build_cloud.mjs
  Harness 876,857 B / 7c8c660e68b6423d2d1104c04a4f5dfbccc8791103df458abfcb8fbc86d692be（T-92 Harness 层增强）
  云端 336,655 B / 27361e6d2369513da214fa4bda888c5580e9003f262e190f8a54fb57675a6a9f（确认/产物卡/预览/回放）
  落地页 35,924 B / ef6920dd4a744f2a700dd2370f62f458510a1527b5725f636672d4a68a9335ce（仅同步体积/哈希文案）
  legacy 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）

$ node scripts/cloud_ui_smoke.mjs → 101/101（新增 17 项 T-92 确认/加载/卡片/摘要/复制/预览/回放/定位/320 断言）
$ tests/unit/t92-export-replay.test.js → 3/3；Node 297/297；harness-ui-selftest 145/145
$ tests/redteam/t90-crosslink.mjs → 100 项：98 通过 / 0 失败 / 2 信息项
$ g3_material_check --strict → 25/25；t30a openP0/P1=0；t30b exit 0；check/privacy 0 命中
```

- 截图 `private/t92/shots/`：云端 `cloud-1440-export-confirm.png`、`cloud-1440-artifacts-cards.png`、`cloud-1440-markdown-preview.png`、`cloud-1440-artifacts-replay.png`、`cloud-1440-replay-detail.png`、`cloud-320-artifacts.png`；离线 `offline-1440-export-modal.png`、`offline-1440-preview.png`、`offline-1440-replay.png`、`offline-1440-dossier-refs.png`、`offline-320-export-modal.png`（真实 Chrome/CDP + fixture，未提交）。
- 部署阻塞：SSH 22 端口仍超时，未部署；线上仍为 T-88。

## O. T-93 离线 Harness 深度打磨本地构建记录（2026-12-21，待部署）

```text
$ node scripts/build_harness.mjs
  Harness 955,162 B / 928ad4ebfd362c5d24db1201ccd19b079e4daa75feade43b40064197798c105e（T-93 离线 Harness 层）
  云端 336,655 B / 27361e6d2369513da214fa4bda888c5580e9003f262e190f8a54fb57675a6a9f（未变）
  落地页 35,925 B / 423ef8a28780e2297969cd017ff7d57567d4fe4dee543f3747be5334daec9617（仅同步离线体积/哈希文案）
  legacy 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）

$ node tests/redteam/harness-ui-selftest.mjs → 178/178（新增 33 项 t93-* 断言）
$ tests/unit/t93-offline-harness.test.js → 3/3；Node 300/300
$ node scripts/cloud_ui_smoke.mjs → 101/101
$ tests/redteam/t90-crosslink.mjs → 100 项：98 通过 / 0 失败 / 2 信息项
$ g3_material_check --strict → 25/25；t30a openP0/P1=0；t30b exit 0；check/privacy 0 命中
```

- 截图 `private/t93/shots/`（10 张）：`offline-t93-01-idle-1440-wb-default-evidence.png`、`offline-t93-02-gate-1440-evidence-cards-tools.png`、`offline-t93-03-gate-1440-evidence-empty-result.png`、`offline-t93-04-gate-1440-claim-to-evidence-backbar.png`、`offline-t93-05-gate-1440-wb-max-560-gate-single-col.png`、`offline-t93-06-gate-1024-closed-two-col-decision-top.png`、`offline-t93-07-gate-1024-overlay-360-not-squeezed.png`、`offline-t93-08-gate-768-drawer-360-inert.png`、`offline-t93-09-gate-320-closed-single-col.png`、`offline-t93-10-gate-320-drawer-evidence-touch.png`（真实 Chrome/CDP + 内置演示，未提交）。
- 口径：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 保持 0/0；未做真人测试/读屏器实测；未部署（SSH 仍阻塞）；线上仍为 T-88。

## P. T-92 P1/P2 收口本地构建记录（2026-12-21，待部署）

```text
$ node scripts/build_cloud.mjs
  云端 337,320 B / 86658198156343dd3be1701591ef532002aaf4e01b0dda5e162356ff556d94b5（焦点修复 + 320 关闭 40×40）
  落地页 35,925 B / 7e59f29a060eaf33409a198d88fed62422395b155a7c1ac3d3268c1d2c9002e7（仅同步云端 337,320 B / 86658198…94b5 文案）
  Harness 955,162 B / 928ad4ebfd362c5d24db1201ccd19b079e4daa75feade43b40064197798c105e（未变）
  legacy 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）

$ CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t92-export-replay.mjs --report private/t92/report.json
  ok:true；115/115（P0=20/满、P1=75/满、P2=20/满；failedBySeverity 全 0）

$ node scripts/cloud_ui_smoke.mjs → 101/101（导出成功检查补 focusId === btnCloudExport）
$ tests/redteam/harness-ui-selftest.mjs → 178/178
$ node --test → 300/300；g3 25/25；t30a 20/21 openP0/P1=0；t30b 2/2；t90 100/98/0/2；check/privacy 0 命中
```

- 修复：云端确认成功后焦点回 `#btnCloudExport`（1024 覆盖式仍 `#btnWbClose`）、失败后焦点回 `#btnExportRetry`；320 关闭按钮 `#exportConfirmModal`/`#exportPreviewModal` 40×40；离线常驻产物页签跨导出回放徽标过期经 T-93 runSig/双口径复验通过（R-T92-03 不再复现）；离线导出弹窗关闭 40×40 沿用 T-93。
- 审计脚本对齐 T-93：默认页签 `evidence`、手动回放结果标题 `只读回放结果（当前运行全量）`、证据卡选择器 `.ev-full[data-evidence-id]`（排除新增主张按钮上的 `data-evidence-id`）；焦点断言补强。
- 口径：G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 0/0；未做真人/读屏器/真机触屏测试；未部署（SSH 仍阻塞）；线上仍为 T-88。

## Q. T-94 落地页产品缩影本地记录（2026-12-21，待部署）

```text
$ wc -c site/index.html && sha256sum site/index.html
  43,836 B / f583e7e9ac8d1da706efe5fc8d7e235d6aa64f5e79d76168b2abf784c4ae4212（短 f583e7e9…4212）

$ 两 release 未变：Harness 955,162 B / 928ad4eb…c105e；云端 337,320 B / 86658198…94b5；legacy 699,675 B / 39c4d3fc…13ba
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 2/2
$ tests/redteam/t90-crosslink.mjs → 100 项 98 通过 / 0 失败 / 2 信息项
$ harness-ui-selftest → 178/178；cloud_ui_smoke → 101/101；node --test → 300/300；check/privacy → 0 命中
```

- 实现：纯 HTML/CSS 首屏产品缩影（侧栏 6 Agent、7 阶段轨含 HUMAN_GATE、闸门三栏含「人工覆盖，不算系统通过」、工作台四页签与证据/产物、可核验/可复算/人工拍板标注）；主 CTA `/study-agent.html`、次 CTA `/cloud`；真实数据更新为当前三份指纹与 178/101/300 计数（来源/日期 2026-12-21）；触控 ≥40px、CSP 不变、无脚本/图片/外链、0 溢出/0 错误。截图 `private/t94/shots/`（8 张：4 视口首屏+整页，真实 Chrome/CDP）。
- 边界：320 缩影实测高 519px（设计预算 255px 放不下全部逐字文案与 ≥10px 字号），整页完整可见但 320×640 首屏只显示缩影上半；未做真人 3 秒测试（结构化 0/0）；未部署（SSH 仍阻塞），线上仍为 T-88。

## T-95 全状态视觉与文案收口与规格对齐复核（2026-12-21，`feat/t-95-spec-align`）

```text
$ wc -c release/study-agent-harness.html release/study-agent-cloud.html release/study-agent.html site/index.html && sha256sum ...
  Harness 965,183 B / 545478efd6809c1f8583e08ea05c4226c342253915ebd8c425fcf863b58861a9（短 545478ef…61a9）
  云端 358,060 B / adb2738aeaf9559190955aad890cba945daec70fab1bbc113750969b70b3b434（短 adb2738a…b434）
  legacy 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba（逐字节不变）
  落地页 43,824 B / 2cdb9fd39c15dada73a630553180a431f61b57e4b69256d20fa865046a764d31（短 2cdb9fd3…4d31）
$ node tests/redteam/harness-ui-selftest.mjs → 180/180
$ node scripts/cloud_ui_smoke.mjs → 103/103
$ node --test → 300/300
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 2/2
$ node tests/redteam/t90-crosslink.mjs → 100 项 98 通过 / 0 失败 / 2 信息项
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node scripts/check.mjs && node scripts/privacy_scan.mjs → 0 命中
```

- 实现：D-18 落地页全中文（缩影/列头/亮点/raw-facts）；S-01 互斥、S-02 枚举、S-03 状态词、S-04 加载、S-05 `title` 全文、S-06 320（落地页缩影 632.7px ≤640；离线 progressText 可见、gate stream 282px、Composer 109px）、S-07 对比度/焦点；云端/离线状态词统一为 `加载中 / 待运行 / 连接中… / 运行中 / 等待人工 / 已完成 / 失败 / 已降级` 与「人工决定」事件名。截图 `private/t95/shots/`（19 张，真实 Chrome/CDP；已重拍；未入公开仓库）。
- T-94 文档指纹说明：T-94 行中云端 337,320 B / Harness 955,162 B / 落地页 43,836 B 为当时基线，历史指纹不回改；当前以本 T-95 对齐指纹为准。
- 边界：AC-12（`ev-*/clm-*/fnd-*` 序数化）、AC-23 全量截断扫描、AC-26 降级播报去重、AC-30 320 全量触控、云端 320 闸门卡位置列为后续任务（T-96）；未做真人测试/读屏器人工走查/真机触屏；未部署（SSH 仍阻塞），线上仍为 T-88；G1 Gate 未签核；结构化 5 秒/60 秒/T0–T1 保持 0/0。


## T-96 复跑（2026-12-21，当前指纹与命令结果）

```text
$ node tests/redteam/harness-ui-selftest.mjs → 205/205
$ node scripts/cloud_ui_smoke.mjs → 110/110
$ node --test → 302/302
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 2/2
$ node tests/redteam/t90-crosslink.mjs → 100 项 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node scripts/perf_budget.mjs → ok true（构建确定性/字节/gzip/legacy 指纹/CSS 卫生）
$ node scripts/check.mjs && node scripts/privacy_scan.mjs → 0 命中
```

- 当前指纹（T-96，最终）：Harness 954,598 B / 2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2（短 2958492b…40c2）；云端 344,573 B / a7202c777c797c0d820ebb195d79621eebdf1b1b52b74bfe798b04e0f8f93f06（短 a7202c77…3f06）；legacy 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba；落地页 42,619 B / 74bedeaa48f24d025a5948a8a4675f1ba3131ef1c0a3862af461818b4a07a67c（短 74bedeaa…a67c）。
- 说明：以上为当前 main 复跑结果；历史章节的 T-94/T-95 指纹保留不回改。未部署（SSH 仍阻塞）；未做真人测试/读屏器人工走查/真机触屏。


## T-97 发布审计复跑（2026-12-21，当前指纹）

```text
$ node tests/redteam/harness-ui-selftest.mjs → 205/205
$ node scripts/cloud_ui_smoke.mjs → 110/110
$ npm test → 302/302
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node scripts/check.mjs → ok true, filesScanned 302, privacyFindings 0
$ node scripts/privacy_scan.mjs → ok true, findings 0
$ node tests/redteam/t30b-site-chrome.mjs → 2/2
$ node scripts/perf_budget.mjs → ok true
$ node tests/redteam/t90-crosslink.mjs → 100 项 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
```

- 当前指纹（未部署）：Harness 954,598 B / `2958492b0072b9ffa12e04abe6454fec25d17c8a149bb62d736621bcd0d340c2`（短 `2958492b…40c2`）；云端 344,573 B / `a7202c777c797c0d820ebb195d79621eebdf1b1b52b74bfe798b04e0f8f93f06`（短 `a7202c77…3f06`）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`；落地页 42,619 B / `74bedeaa48f24d025a5948a8a4675f1ba3131ef1c0a3862af461818b4a07a67c`（短 `74bedeaa…a67c`）。
- 部署：SSH `47.114.38.125:22` 连接超时，未部署；可复跑脚本 `scripts/deploy_release.mjs --execute`（默认 dry-run）。详见 `docs/qa/t-97-release-audit.md`。


## T-98 视觉语言 v3 复跑（2026-12-21，当前指纹）

```text
$ node tests/redteam/harness-ui-selftest.mjs → 215/215
$ node scripts/cloud_ui_smoke.mjs → 113/113
$ npm test → 304/304
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 3/3（4 视口 + CSP + 视觉 v3 计算样式）
$ node scripts/perf_budget.mjs → ok true（构建确定性/字节/gzip/legacy 指纹/CSS 卫生）
$ node tests/redteam/t90-crosslink.mjs → 100 项 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node tests/redteam/t89-baseline-audit.mjs → 60/60
$ node scripts/check.mjs → ok true, privacyFindings 0
$ node scripts/privacy_scan.mjs → ok true, findings 0
$ node tests/redteam/t97-final-audit.mjs → ok true（P0/P1 失败 0）
```

- 当前指纹（T-98，未部署）：Harness 956,173 B / `dc82ff88eef8f68d389593da459a3b9c9adbbc2c4aade679a64f90c0e588c69c`（短 `dc82ff88…c69c`）；云端 342,288 B / `0cea45c56421a4325f3b23daec969f10503319e06c61455bdb0579416c1930eb`（短 `0cea45c5…30eb`）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 33,048 B / `b2ac05c92b5638075f4456fe7b0c8295110bd285ac7671892d4c16f1f36c81af`（短 `b2ac05c9…81af`）。
- 截图（本地，不入库）：`private/t-98/shots/{landing,offline,cloud}/`。
- 说明：本任务不部署；线上保持 T-97 部署的 T-96 候选；历史章节 T-94/T-95/T-96/T-97 指纹保留不回改；未做真人测试/读屏器人工走查/真机触屏。


## T-98.1 视觉复核修复复跑（2026-12-22，当前指纹）

```text
$ node tests/redteam/harness-ui-selftest.mjs → 217/217
$ node scripts/cloud_ui_smoke.mjs → 114/114
$ npm test → 304/304
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 3/3
$ node scripts/perf_budget.mjs → ok true（cloud gzip9 77,420 / 上限 79,449，余量 2,029 B）
$ node tests/redteam/t90-crosslink.mjs → 100 项 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node tests/redteam/t89-baseline-audit.mjs → 60/60
$ node tests/redteam/t97-final-audit.mjs → ok true（P0/P1/P2 失败 0）
$ node scripts/check.mjs && node scripts/privacy_scan.mjs → 0 命中
```

- 当前指纹（T-98.1，未部署）：Harness 943,170 B / `a8c2137c251d97d9f8e76400b632e1ef1045d0c82dc32376af562d1b141ef4c5`（短 `a8c2137c…f4c5`）；云端 326,875 B / `68a023a9659bc077696313344c2ac619350065e1ccfeabf3e4c4782b679dfa05`（短 `68a023a9…fa05`）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 33,824 B / `a751000c63015482630cf62f5075f4bbad275cbed757c16636857ccca25c5d8a`（短 `a751000c…5d8a`）。
- 线上/部署：SSH 仍超时，未部署；线上为 T-97 部署的 T-96 候选；截图 `private/t-98-1/shots/`。


## T-99.1 键盘优先与命令面板深化复跑（2026-12-22，当前指纹）

```text
$ node tests/redteam/harness-ui-selftest.mjs → 221/221
$ node scripts/cloud_ui_smoke.mjs → 118/118
$ npm test → 306/306
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 3/3
$ node scripts/perf_budget.mjs → ok true（cloud gzip9 79,419 / 上限 79,449，余量 30 B，未上调预算）
$ node tests/redteam/t90-crosslink.mjs → 100 项 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node tests/redteam/t89-baseline-audit.mjs → 60/60
$ node tests/redteam/t97-final-audit.mjs → ok true（P0/P1/P2 失败 0）
$ node scripts/check.mjs && node scripts/privacy_scan.mjs → 0 命中
```

- 当前指纹（T-99.1，未部署）：Harness 953,011 B / `5b7295620b578cf9c82b9ca8abe3ffb958685ceabd07da4fe232840297038184`（短 `5b729562…8184`）；云端 330,586 B / `c92bd312b930a7e05dab7f12fbe0a11efc960eefd436f28f246484ec21e5081b`（短 `c92bd312…081b`）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 33,854 B / `83feea978ce85c847793c38dbe3059b7a916af66264832c61b647561af55344f`（短 `83feea97…344f`）。
- 线上/部署：SSH 仍超时，未部署；线上为 T-97 部署的 T-96 候选；证据 `private/t-99-1/raw/`。


## T-99.2 CSS 余量清理、W1-01 闸门首屏直达、W1-04 云端 320 入口复跑（2026-12-22，当前指纹）

```text
$ node tests/redteam/harness-ui-selftest.mjs → 223/223
$ node scripts/cloud_ui_smoke.mjs → 125/125
$ npm test → 306/306
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 3/3
$ node scripts/perf_budget.mjs → ok true（cloud gzip9 75,869 / 上限 79,449，余量 3,580 B，未上调预算）
$ node tests/redteam/t90-crosslink.mjs → 100 项 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node tests/redteam/t89-baseline-audit.mjs → 60/60
$ node tests/redteam/t97-final-audit.mjs → ok true（P0/P1/P2 失败 0）
$ node scripts/check.mjs && node scripts/privacy_scan.mjs → 0 命中
```

- 当前指纹（T-99.2，未部署）：Harness 954,170 B / `1cc39cb5f44469ae56cb4183a0fe6d1469730dd87dcb1c3caec38f2b12af806a`（短 `1cc39cb5…806a`）；云端 307,048 B / `cf660503f1c6b20208d9336d8247c10a40e02d8425d4eacb7d2cd66c2d47f558`（短 `cf660503…f558`）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 33,914 B / `241b00ab612576bd860c349d897941cb2f4314513129beadb33ca5b129825936`（短 `241b00ab…5936`）。
- 线上/部署：SSH 仍超时，未部署；证据 `private/t-99-2/` 与 `docs/qa/g3-landing-deploy.md §27`。


## T-99.3 W2-01 工作台一致、W2-02 云端导出预览/哈希复跑（2026-12-22，当前指纹）

```text
$ node tests/redteam/harness-ui-selftest.mjs → 225/225
$ node scripts/cloud_ui_smoke.mjs → 128/128
$ npm test → 310/310
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 3/3
$ node scripts/perf_budget.mjs → ok true（cloud gzip9 79,156 / 上限 79,449，余量 293 B，未上调预算）
$ node tests/redteam/t90-crosslink.mjs → 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node tests/redteam/t89-baseline-audit.mjs → 60/60
$ node tests/redteam/t97-final-audit.mjs → ok true（P0/P1/P2 失败 0）
$ node scripts/check.mjs && node scripts/privacy_scan.mjs → 0 命中
```

- 当前指纹（T-99.3，未部署）：Harness 941,582 B / `6e9ab6299c405bd9d52be9dfc61d9008da4a65b3001d028c4875f71d678f493d`；云端 321,630 B / `947a966462eb11a2da26e12ec723633728a94fca58edd7198d39b3f20ff42c59`；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 33,855 B / `3157c9268a1f79f62f71c59282d856b850d2e3e134b60e8edf5ab45630199e40`。
- 线上/部署：SSH 仍超时，未部署；证据见 `docs/qa/g3-landing-deploy.md §28`。


## T-99.4 W2-03 一键链路/返回栈、W2-04 回放定位复跑（2026-12-22，当前指纹）

```text
$ node tests/redteam/harness-ui-selftest.mjs → 226/226
$ node scripts/cloud_ui_smoke.mjs → 131/131
$ npm test → 314/314
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 4/4 视口
$ node scripts/perf_budget.mjs → ok true（cloud gzip9 77,872 / 上限 79,449，余量 1,577 B；≤77,949）
$ node tests/redteam/t90-crosslink.mjs → 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node tests/redteam/t89-baseline-audit.mjs → 60/60
$ node tests/redteam/t97-final-audit.mjs → ok true（P0/P1/P2 失败 0）
$ node scripts/check.mjs && node scripts/privacy_scan.mjs → 0 命中
```

- 当前指纹（T-99.4，未部署）：Harness 946,141 B / `208350fb451b0e41a91bd9e556567d8abfcc1638117f4e615cd1e04b69dc929d`；云端 309,729 B / `f974769d7439ffca19b1da52533c6e43d5b07aa8717e5ca55b7dd325348d3eee`（gzip9 77,872）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 33,857 B / `5bfa345046c99ced930eac908bb3de50442a67406b46f96ddfe20f66b5d6a2ee`。
- 线上/部署：SSH 仍超时，未部署；证据见 `docs/qa/g3-landing-deploy.md §29`。


## T-100 首屏性能收口复跑（2026-12-22，当前指纹）

```text
$ node tests/redteam/harness-ui-selftest.mjs → 227/227
$ node scripts/cloud_ui_smoke.mjs → 132/132
$ npm test → 317/317
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 4/4 视口
$ node scripts/perf_budget.mjs → ok true（cloud gzip9 76,366 / 上限 79,449，余量 3,083 B；≤77,949；harness gzip9 224,516 / 上限 224,933，余量 530 B）
$ node tests/redteam/t90-crosslink.mjs → 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node tests/redteam/t89-baseline-audit.mjs → 60/60
$ node tests/redteam/t97-final-audit.mjs → ok true（P0/P1/P2 失败 0）
$ node scripts/check.mjs && node scripts/privacy_scan.mjs → 0 命中
```

- 首屏实测（T-99 同口径，3 次中位）：离线首屏 213.1→**94.9ms**（≤150）；云端 CTA 就绪差 14.2→**0.0ms**（≤10；首屏 93.6→88.0ms）；首屏执行 JS gzip 云端 57,110→13,233（-76.8%）、离线 193,166→1,347（-99.3%）。
- 当前指纹（T-100，未部署）：Harness 952,365 B / `e20dbe522caf522058c6a82751192e3bfa7fb755e2dbf6c43a59c9ff5ba24e4d`（gzip9 224,516）；云端 294,600 B / `ae377d507cd36a1f92250707ceeedb7fcfbff6536fb9f1d9313f88cca8db2567`（gzip9 76,366）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 33,886 B / `2295fb4f722f5dfd926eb25126af5b466f2659667c4bee072ec42c4e4d45a290`（gzip9 10,082）。
- 线上/部署：SSH 仍超时，未部署；证据见 `docs/qa/g3-landing-deploy.md §30`。


## T-101 性能回归修复 + 最终交互/视觉审计复跑（2026-12-22，当前指纹）

```text
$ node tests/redteam/harness-ui-selftest.mjs → 228/228（新增 t101-offline-cls-stable；10 视口 CLS 0）
$ node scripts/cloud_ui_smoke.mjs → 133/133（新增 t101-cloud-lazy-once-after-flow）
$ npm test → 320/320（新增 tests/unit/t101-cls-final-audit.test.js 3 项）
$ node scripts/t101_audit.mjs → 20/20（320/1024/1440 双端首交互/监听单次/模块功能）
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 4/4 视口
$ node scripts/perf_budget.mjs → ok true（Harness gzip9 220,044 / 224,933，余量 4,889 B ≥1.5KB；cloud gzip9 76,453 / 79,449，余量 2,996 B）
$ node tests/redteam/t90-crosslink.mjs → 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node tests/redteam/t89-baseline-audit.mjs → 60/60
$ node tests/redteam/t97-final-audit.mjs → ok true（P0/P1/P2 失败 0）
$ node scripts/check.mjs && node scripts/privacy_scan.mjs → 0 命中
```

- 首屏/CLS（T-99 同口径，3 次中位）：离线首屏 **96.4ms**（90.1/96.4/99.0；≤150）、CLS **0.0000**（T-100 0.0243）；云端首屏 89.0ms、CTA 就绪差 0.0ms（≤10）、CLS 0.0000。
- 截图：`private/t-101/screenshots/{offline,cloud,site}-{1440,1024,320}.png`（不入库）。
- 当前指纹（T-101，未部署）：Harness 937,490 B / `8b87a50ded5002cb0ab5d99a83d5ee1777609c3076ad22b9bcc81a74bab1de52`（gzip9 220,044）；云端 294,770 B / `461e6fde1faa78f3de1525fd0cda414ee339db7b5e6a799fd7f261f6925a2405`（gzip9 76,453）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 33,961 B / `349e7770b19295b8903f009871d95cb8b3e501aa7f2570b134652a447a5e6c58`（gzip9 10,124）。
- 线上/部署：SSH 仍超时，未部署；证据见 `docs/qa/g3-landing-deploy.md §31`。


## T-102 收口：命令面板重叠 P1 + 红队终审复跑（2026-12-22，当前指纹）

```text
$ node tests/redteam/t102-final.mjs → exit 0；视觉/交互走查 96/96（P0/P1=0；基线 87/96）
$ node tests/redteam/harness-ui-selftest.mjs → 228/228
$ node scripts/cloud_ui_smoke.mjs → 133/133
$ npm test → 321/321（新增 tests/unit/t102-palette-overlap.test.js 1 项）
$ node scripts/t101_audit.mjs → 20/20
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 4/4 视口
$ node scripts/perf_budget.mjs → ok true（Harness gzip9 220,079 / 224,933，余量 4,854 B；cloud gzip9 76,471 / 79,449，余量 2,989 B）
$ node tests/redteam/t90-crosslink.mjs → 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node tests/redteam/t89-baseline-audit.mjs → 60/60
$ node tests/redteam/t97-final-audit.mjs → ok true
$ node scripts/check.mjs && node scripts/privacy_scan.mjs → 0 命中
```

- 红队报告已合入：`docs/qa/t-102-final.md`（基线 T-101 独立复核）；修复后复验 `tests/redteam/t102-final.mjs` 视觉段 96/96、P0/P1=0；`private/t102/shots/` 为复验截图目录（不入库）。
- 当前指纹（T-102，未部署）：Harness 937,648 B / `31d4f34b9c8bc940015d8d215054773ce7d05648f34c5d8744dfe66bc047771f`（gzip9 220,079）；云端 294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`（gzip9 76,471）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 33,924 B / `6e94bc96056b7d27468bdd6cdfdd4b2ba5259c3eacf44fb43feba541f3a4a24a`（gzip9 10,126）。
- 线上/部署：SSH 仍超时，未部署；证据见 `docs/qa/g3-landing-deploy.md §32`。


## T-103 离线演示渐进披露复跑（2026-12-22，当前指纹）

```text
$ node scripts/t103_audit.mjs → 34/34（四视口首交互单次初始化/入口默认不渲染闸门工作台/逐步展开/摘要展开收起/动画与 reduced-motion）
$ node tests/redteam/harness-ui-selftest.mjs → 228/228
$ node scripts/cloud_ui_smoke.mjs → 133/133
$ npm test → 323/323（新增 tests/unit/t103-progressive.test.js 2 项）
$ node scripts/g3_material_check.mjs --strict → 25/25
$ node tests/redteam/t30a-materials.mjs --strict --no-network → 20/21（openP0=0/openP1=0/openP2=1 已知 site-link-count-zero）
$ node tests/redteam/t30b-site-chrome.mjs → 4/4 视口
$ node scripts/perf_budget.mjs → ok true（Harness gzip9 223,300 / 224,933，余量 1,633 B；cloud gzip9 76,471 / 79,449）
$ node tests/redteam/t102-final.mjs --sections visual → 96/96（P0/P1=0）
$ node tests/redteam/t90-crosslink.mjs → 98 通过 / 0 失败 / 2 信息
$ node tests/redteam/t92-export-replay.mjs → 115/115
$ node tests/redteam/t89-baseline-audit.mjs → 60/60
$ node tests/redteam/t97-final-audit.mjs → ok true
$ node scripts/t101_audit.mjs → 20/20
$ node scripts/check.mjs && node scripts/privacy_scan.mjs → 0 命中
```

- 改前/改后截图：`private/t-103/before/` 与 `private/t-103/after/` 下 `offline-{1440,1024,768,320}-{entry,start-frame,running-2s,waiting-human,done}.png`（不入库）。
- 当前指纹（T-103，未部署）：Harness 950,278 B / `ce3d08123f63508b426f6af2ebbdc674a61ed5c74c5a09b452e5e6f25e0dbdc0`（gzip9 223,300）；云端 294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`（gzip9 76,471）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 33,933 B / `764450da793791d85afa03d23110f44cb2793eaf6c0c0af0b8683c3ddff6a902`（gzip9 10,107）。
- 线上/部署：SSH 仍超时，未部署；证据见 `docs/qa/g3-landing-deploy.md §33`。

### T-103B Agent 详情 + Leader–Partner 协作面板（2026-12-22，未部署）

```bash
$ npm test → 327/327（新增 tests/unit/t103b-agent-collab.test.js 4 项；含 selftest 228/228、cloud 133/133、Node 327/327、g3 25/25）
$ CHROME_BIN=/opt/google/chrome/chrome node scripts/t103b_audit.mjs → 83/83
$ CHROME_BIN=/opt/google/chrome/chrome node scripts/t103_audit.mjs → 34/34
$ node scripts/perf_budget.mjs → ok true（Harness gzip9 219,715 / 224,933，余量 5,218 B；cloud gzip9 76,471 / 79,449）
```

- 改前/改后截图：`private/t-103b/before/before-{1440,1024,768,320}-{entry,waiting,waiting-click-agent,ready}.png` 与 `private/t-103b/after/after-{1440,1024,768,320}-{entry,idle-detail,waiting,waiting-detail,waiting-collab,ready,ready-detail,ready-collab}.png`（不入库）。
- 当前指纹（T-103B，未部署）：Harness 917,699 B / `eec727fea2ef8728e7f6502f1fa1854b589556c2ad45d1f531cb01fb44b8165c`（gzip9 219,715）；云端 294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`（gzip9 76,471）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 34,040 B / `54bcac605bb85543601574059bd5d529ee151044458959a6be39b3b2b79516f1`（gzip9 10,165）。
- 线上/部署：SSH 仍超时，未部署；证据见 `docs/qa/g3-landing-deploy.md §34`。

### T-103D 红队 T-103C 修复（2026-12-22，未部署）

```bash
$ npm test → 332/332（新增 tests/unit/t103d-redteam-fixes.test.js 5 项；selftest 228/228、cloud 133/133、Node 332/332、g3 25/25）
$ CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t103c-agent-collab.mjs --sections static,ui → 335/337（P0=0/P1=0；P2=1 红队自相矛盾项）
$ CHROME_BIN=/opt/google/chrome/chrome node scripts/t103b_audit.mjs → 83/83（扩展断言，总数不变）
$ node scripts/perf_budget.mjs → ok（Harness gzip9 222,671 / 224,933，余量 2,262 B）
```

- 当前指纹（T-103D，未部署）：Harness 928,216 B / `a778376f106248b30986466c242648cb15265e95334aeaa604ac6079e62d92c9`（gzip9 222,671）；云端 294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`（gzip9 76,471）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 34,006 B / `18aa3c76e95e5104cfd1b3bd56ba6c0ac903402451cec06fc5892844c89a007a`（gzip9 10,179）。
- 线上/部署：SSH 仍超时未部署；证据见 `docs/qa/g3-landing-deploy.md §35`。

### T-103E 收尾：红队 R2 + 2 项 P2（2026-12-22，未部署）

```bash
$ CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t103c-agent-collab.mjs → 349/349（P0=0 / P1=0 / P2=0）
$ npm test → 333/333（selftest 228/228、cloud 133/133、Node 333/333、g3 25/25）
$ node scripts/perf_budget.mjs → ok（Harness gzip9 222,698 / 224,933，余量 2,235 B）
```

- 当前指纹（T-112 全局字体层级统一；云端沿用 T-103E）：Harness 925,908 B / `58fdc3b73615154ca54b6f06e04c016a0a6b253572cd66880cd65f1a686ccf0f`（短 `58fdc3b7…cf0f`，gzip9 222,479）；云端 294,813 B / `2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`（gzip9 76,471）；legacy 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`（逐字节不变）；落地页 32,620 B / `e91eab591b15e4602533706cf3329578c24aaf7c13ccb8d6c0f284a77fd3df0f`（短 `e91eab59…df0f`，gzip9 9,868）。
- 线上/部署：T-105 至 T-110 历史升级已部署并 curl 复核（记录见 `docs/qa/g3-landing-deploy.md §37/§39–§44`，不回改历史指纹）；T-111 候选本地指纹如上，合并回 `main` 后执行 `node scripts/deploy_release.mjs --execute` 并 curl 复核 `/`、`/harness`、`/study-agent-harness.html`、`/study-agent.html`、`/cloud` 与 `/harness` `X-Frame-Options: SAMEORIGIN`，实测结果随交付汇报与 `docs/qa/g3-landing-deploy.md §45` 口径记录（若 SSH 超时如实记录，不预写线上通过）。
