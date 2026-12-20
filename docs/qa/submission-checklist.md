# G3/G4 提交材料合规核对清单（T-30C）

> 日期：2026-12-20  
> 基线：main **`3d71af1`**（`docs(qa): 记录 DeepSeek 真实 LLM 端到端与部署后修正 (#96)`）；红队分支 `test/t-30-g3-materials`。  
> 口径来源：`docs/01-rubric-map.md`「提交硬性清单」、`docs/00-brief.md`、`docs/roadmap.md`、`docs/team-work-spec.md`、`docs/qa/cloud-p1-acceptance.md` §9。**发布前需负责人再次核对官方最新细则**（rubric map 记录为 2026-12-16 rev 792，可能已更新）。  
> 本清单**不构成发布授权**；提交/发帖/上传/账号操作只由**负责人本人**执行；Agent 不代操作、不编造。  
> 状态图例：`已验证（仓库/自动）` = 有本仓库文件或自动命令证据；`待负责人提供` = 需负责人给出原件/链接/账号/确认，仓库不编造；`未运行（待负责人）` = 需人工/部署后实测；`待材料（设计/工程 head）` = 文件尚未在基线 main 出现，待对应 head 合入后由 `t30a-materials.mjs --strict` 复核。  
> 负责人确认列：默认 `待负责人确认`；负责人本人在提交前逐项签字/回复后改为 `已确认`。

## A. 官方硬性清单（逐项）

| # | 官方要求 | 证据（仓库/命令/链接） | 状态 | 负责人确认 |
|---|---|---|---|---|
| A1 | 帖子类别/标签/标题正确 | 官方类别：TRAE AI 全国大学生创造力大赛 · 学习科研赛道（`docs/00-brief.md:5`）；帖文标题/标签/正文见 `design/g3-post-draft.md`（**基线 `3d71af1` 尚未包含该文件**，待设计/叙事 head） | 类别口径已记录；标题/标签 **待材料（设计/工程 head）** 后核对 | 待负责人确认 |
| A2 | 个人参赛 | `docs/00-brief.md:5`、`docs/team-work-spec.md:10` 均记录「个人参赛」；报名账号/团队信息仅负责人持有 | 文档口径已验证；报名身份 **待负责人提供** | 待负责人确认 |
| A3 | 正文四要素：产品简介 / 体验地址 / 演示视频 / TRAE 实践过程 | `design/g3-post-draft.md`（基线未包含，待设计/叙事 head）；对外定位唯一说法「Study Agent · 科研协作 Harness + 内置数据分析演示」（`design/g3-landing-narrative-draft.md`） | **待材料（设计/工程 head）**；不编造正文 | 待负责人确认 |
| A4 | 公开体验链接（无痕 + 手机网络可访问） | 自动匿名 curl（无 cookie，HTTP/1.1 + 重试）实测 2026-12-20：`https://study.47.114.38.125.sslip.io/` → **200** `text/html; charset=utf-8`，699,675 B，`39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`；`/study-agent.html` → **200** 699,675 B 同哈希；`/cloud` → **200** 152,313 B，`df90a3efbc3a350ed7295c3cc017de1c9b20dc4a1ed8435e930caa12db8706e9`；最终 URL 均无跳转（详见 `t30a-materials.mjs` 报告 `links`） | 匿名自动可达已验证；**无痕浏览器 + 手机网络人工验收未运行（待负责人提供）**；`sslip.io` 为临时域名（`docs/qa/cloud-p1-acceptance.md` §9 明确手机网络人工验收尚未运行） | 待负责人确认（需无痕+手机网络截图/记录） |
| A5 | 离线 HTML 附件（双击可用、0 外部请求） | `release/study-agent.html`：**699,675 B / `39c4d3fc…13ba`**（`build.mjs` 重建逐字节一致）；离线回归 g1 386/386、t26a 26/26、t24a 37/37、t22a 48/48、t21a 52/52、t19c 12/12、t20b 4/4、t28a 21/21；0 外链/0 console 错误 | 文件与自动验收已验证；**平台附件上传/大小限制与下载后双击实测待负责人提供** | 待负责人确认 |
| A6 | 视频 1–5 分钟 | `design/g3-demo-script.md`（基线未包含，待设计/叙事 head）；实际视频链接/文件、实际时长（秒）由负责人录制与提供 | **待材料（设计/工程 head）**；实际时长 **待负责人提供**（不估算） | 待负责人确认 |
| A7 | 关键开发过程截图 ≥3 张 | `design/g3-screenshot-list.md`（基线未包含，待设计/工程 head）；截图原件保存在 `private/` 或负责人本地（如 `d:/…`），**不得把 `d:/` 路径当网页资产** | **待材料（设计/工程 head）**；实际张数与真实路径 **待负责人提供** | 待负责人确认 |
| A8 | 完整 Session ID ≥3 个 | 公开仓库不提交 Session ID（`docs/team-work-spec.md` 红线 7）；完整 ID 台账原件由负责人保存；仓库仅允许占位/清单模板 | 数量与完整 ID **待负责人提供**（≥3，且发布前确认不在公开仓库泄露） | 待负责人确认 |
| A9 | 对外数字/引语/样本全部可溯源 | 真实部署记录（`docs/qa/cloud-p1-acceptance.md` §9，2026-12-20 负责人授权部署）：真实外网检索 6 张证据卡、3 条 blocker；真实 DeepSeek Flash LLM：`suggestedClaims=6`、`reviewNotes=6`、`rejected=0`、`citations.unknown=0`、latency **13,055ms**、prompt **1,486** / completion **1,497** tokens、`research-dossier.md` **47,344 字符**；release 离线 **699,675 B** / 云端 **152,313 B**；本地 fixture 三问数据（`10.1234/smoke.*`）**不得**写成真实检索结果；用户反馈：1 位用户自由反馈（非结构化，`docs/01-rubric-map.md`） | 以上数字已与 `docs/qa/cloud-p1-acceptance.md` 对齐并由 `t30a-materials.mjs` 校验；**任何新增引语/样本/数字须负责人提供原件** | 待负责人确认 |
| A10 | 真人测试如实（未做写 0，不估算） | `docs/01-rubric-map.md`：1 位用户自由反馈（非结构化）；结构化 **5 秒 / 60 秒 / T0–T1 记录 = 0 / 0**；第二轮真人测试是否完成以 `docs/research/` 实际记录为准 | 当前结构化 0/0 已记录；**第二轮真人测试结果待负责人/研究记录提供**，不得估算或编造 | 待负责人确认 |
| A11 | 隐私扫描通过 | 本轮实测（分支含 2 个新文件）：`node scripts/privacy_scan.mjs` → **221 文件 0 命中**（工程 head `3d71af1` 单独 219 文件 0 命中）；`node scripts/check.mjs` ok:true；公开仓库无 `private/`、密钥、Session ID、真实姓名/手机号/学号；部署 Key 仅 `/etc/study-agent/cloud.env`（600）不入仓库（`docs/qa/cloud-p1-acceptance.md` §9） | 自动扫描已验证；**发布前截图/视频/帖文/Session 清单的人工隐私复核待负责人确认** | 待负责人确认 |
| A12 | 链接失效风险 / 离线备份 | 风险：当前为 `study.47.114.38.125.sslip.io` 临时域名 + 单台 ECS，域名/证书/IP/实例变更会导致公开链接失效；离线备份：`release/study-agent.html`（699,675 B / `39c4d3fc…13ba`）+ 云端单文件（152,313 B / `df90a3ef…06e9`）+ 视频/截图/Session 原件由负责人本地/网盘备份；建议随帖附离线 HTML 与视频备份 | 备份文件哈希已验证；**负责人备份位置/可恢复性与平台附件上传待负责人提供** | 待负责人确认 |
| A13 | 提交/发帖账号由负责人本人操作 | 全员红线：不提交比赛、不发帖、不公开部署、不代负责人操作账号（`docs/team-work-spec.md` 红线 1）；Agent 仅做清单核对 | 流程口径已验证；**提交账号与最终点击由负责人本人执行** | 待负责人确认 |
| A14 | 发布前再次核对官方最新细则 | `docs/01-rubric-map.md:3` 注明「发布前需再次核对官方文档」；当前依据为 2026-12-16 rev 792 | **待负责人提供**（官方最新版本核对记录） | 待负责人确认 |

## B. 待负责人提供清单（不编造，逐项待回填）

| 编号 | 待提供内容 | 关联项 | 状态 |
|---|---|---|---|
| P-01 | 帖子类别/标签/标题最终值（与官方表单一致） | A1 | 待负责人提供 |
| P-02 | 报名/个人参赛账号确认 | A2 | 待负责人提供 |
| P-03 | 帖文正文四要素定稿（产品简介/体验地址/演示视频/TRAE 实践过程） | A3 | 待负责人提供（设计/叙事 head 后） |
| P-04 | 无痕浏览器 + 手机网络访问公开链接的记录（截图/时间/网络） | A4 | 待负责人提供 |
| P-05 | 离线 HTML 附件在平台的实际上传与下载后双击验证 | A5 | 待负责人提供 |
| P-06 | 视频文件/链接、实际时长（秒，1–5 分钟）与旁白/字幕版本 | A6 | 待负责人提供 |
| P-07 | ≥3 张真实截图原件路径与截图清单确认（不得把 `d:/` 当网页资产） | A7 | 待负责人提供 |
| P-08 | ≥3 个完整 Session ID 台账原件（不提交公开仓库） | A8 | 待负责人提供 |
| P-09 | 对外引语/样本/用户反馈原件与引用许可（如有新增） | A9/A10 | 待负责人提供 |
| P-10 | 第二轮真人测试实际记录/是否完成（未做写 0） | A10 | 待负责人提供 |
| P-11 | 发布前人工隐私复核（截图/视频/帖文/Session 清单） | A11 | 待负责人提供 |
| P-12 | 备份位置与可恢复性确认（离线 HTML/云端单文件/视频/截图/Session） | A12 | 待负责人提供 |
| P-13 | 提交账号与最终发布由负责人本人执行确认 | A13 | 待负责人提供 |
| P-14 | 官方最新细则复核记录（rev/日期/差异） | A14 | 待负责人提供 |

## C. 当前仓库无法核验 / 未运行项（如实记录）

- **无痕 + 手机网络人工验收**：未运行（自动匿名 curl 200 不能替代无痕浏览器/手机网络人工验收）。
- **视频实际时长/内容**、**截图原件**、**完整 Session ID**：仓库不保存原件/不提交 Session ID，待负责人提供。
- **平台附件上传/文件大小限制**、**帖子表单类别/标签**：需在官方平台内由负责人确认。
- **第二轮真人测试**：以研究记录为准；结构化 5 秒/60 秒/T0–T1 当前仍为 **0/0**。
- **2C4G 多并发压测、自有域名 HTTPS**：`docs/qa/cloud-p1-acceptance.md` §9 明确尚未运行；`sslip.io` 为临时域名。
- 设计/工程 G3/G4 材料文件（`site/index.html`、`design/g3-demo-script.md`、`design/g3-post-draft.md`、`design/g3-screenshot-list.md`）在基线 `3d71af1` **尚未出现**；`tests/redteam/t30a-materials.mjs` 已按缺失记录并在 `--strict` 下 exit 1；待对应 head 合入后复跑并回填本清单。

## D. 自动校验与基线证据（`3d71af1`，2026-12-20）

```text
$ npm test
# tests 291  # pass 291  # fail 0
$ node scripts/check.mjs
{ ok: true, filesScanned: 219, privacyFindings: 0 }          # 工程 head 3d71af1 单独
$ node scripts/privacy_scan.mjs
{ ok: true, filesScanned: 219, findings: [] }                # 工程 head 3d71af1 单独；本分支含 2 新文件后 221 文件 0 命中
$ sha256sum release/study-agent.html release/study-agent-cloud.html
39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba  release/study-agent.html   (699,675 B)
df90a3efbc3a350ed7295c3cc017de1c9b20dc4a1ed8435e930caa12db8706e9  release/study-agent-cloud.html (152,313 B)
$ curl -sS -L --http1.1 --retry 2 -m 20 -w '%{http_code}|%{content_type}|%{url_effective}|%{size_download}' <url>
https://study.47.114.38.125.sslip.io/                   200|text/html; charset=utf-8|同 URL|699675  sha256 39c4d3fc…13ba
https://study.47.114.38.125.sslip.io/study-agent.html   200|text/html; charset=utf-8|同 URL|699675  sha256 39c4d3fc…13ba
https://study.47.114.38.125.sslip.io/cloud              200|text/html; charset=utf-8|同 URL|152313  sha256 df90a3ef…06e9
$ node tests/redteam/t30a-materials.mjs --strict
EXIT:1  checksPassed 15/16  failedChecks ["materials-present"]  openP0=0 openP1=1 openP2=0  pendingOwner=25
links: root ok=true 200 699675 B；offline ok=true 200 699675 B；cloud ok=true 200 152313 B（均与 release 哈希一致）
缺失：site/index.html、design/g3-demo-script.md、design/g3-post-draft.md、design/g3-screenshot-list.md
（基线 non-strict：EXIT:0，15/16，仅 materials-present 记录；strict 因缺失 exit 1；待设计/工程 head 后复验）
```

- 口径：内部自动化，非真人；G1 Gate 尚未签核；结构化 5 秒/60 秒/T0–T1 保持 0/0；不写「通用准确率/已通过 L3-L4/无障碍合规/读屏器验收/全自动科研」。
