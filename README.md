# Study Agent · 科研协作工作台

> 对话优先的一站式科研协作工作台：从选题到定稿，7 个阶段、6 个科研 Agent 在同一个工作台里协作；每一步留下可查的产物与依据，关键处由人拍板，整次运行可回放、可导出。
>
> **在线体验**：<http://47.114.38.125/study/>（阿里云 ECS 裸 IP HTTP 入口；原 `sslip.io` 临时域名因未备案受 ICP 拦截，已停用） · **离线单文件**：`release/study-agent-harness.html`（925,829 B，双击打开、0 外部请求、0 模型调用、无需 Key）

## 它解决什么

课程研究、开题、论文初稿的流程常常散落在多个工具里：查文献、洗数据、写初稿、改引用各做一遍；通用 AI 给得快，却很难回答“这个数字怎么算的、这句话从哪来、哪些地方它其实没有依据”。

Study Agent 把一次研究收进同一个工作台：

- **7 个阶段**：界定问题 → 证据侦察 → 研究设计 → 数据分析 → 证据链草稿 → 审稿 → 定稿与导出；
- **6 个科研 Agent**：Conductor 协调编排、Scout 证据侦察、Methodologist 研究设计、Analyst 数据分析、Synthesizer 证据链草稿、Reviewer 审稿；
- **四视图工作台**：产物 / 证据与主张 / 审稿闸门 / 运行轨迹，切换不跳页；
- **每条主张可回溯**：主张 → 证据卡 → 复算值 → 局限；内置 UCI 示例给出 `G2–G3 r=0.905`、`studytime–G3 r=0.098`（n=395），并注明观察性数据、相关不等于因果；
- **定稿前的人工闸门**：审稿 Agent 先拦下把相关写成因果、缺证据支撑、结论过度推断等问题；人只能选择「接受修改 / 手动改写 / 写理由覆盖」，覆盖加盖 **「人工覆盖，不算系统通过」** 并记录操作者与理由；
- **导出与回放**：离线导出 `research-dossier.md`、`run-bundle.json`、`trace.jsonl`；回放抽屉校验 8 个产物规范化 payload 与 hash 一致、41 条 SessionEvent 序列一致；
- **协作画布**：把 6 个角色、交接边与产物编号画在一张图上（Leader–Partner 协作视图）；
- **效率与可访问性**：`⌘K / Ctrl K` 工作台命令面板一步直达；390px / 320px 窄屏可用，审稿决定列优先；主要流程可全键盘完成，适配 `prefers-reduced-motion`。

## 两种模式

### 离线版（保底，打开就能用）

- 单个 HTML：`release/study-agent-harness.html`（925,829 B），零外部请求、零外部字体/图片、零模型调用、无需 API Key；
- 内置一个 7 阶段数据分析演示（UCI Student Performance），5 张证据卡 = **真实公开 3 条 + `demo_corpus` 演示语料 2 条**（逐张标注类别，演示语料不冒充真实文献）；
- 新建研究（当前仅为 P0-5 最小本地能力）：粘贴研究问题、CSV 与笔记，在浏览器本地生成列类型、缺失、均值、中位数、样本标准差（`user_provided` 标签，仅本地内存、不上传、不持久化）；**不执行完整自定义研究的检索、证据链、审稿与导出**；
- 自定义研究仅最小本地能力，完整 7 阶段只绑定内置演示任务。

### 云端增强（联网后可选）

- 在线入口：<http://47.114.38.125/cloud>（或从落地页点「打开云端增强」）；
- 公网入口说明：ECS 位于中国大陆（杭州），未备案域名会被云厂商 ICP 拦截，因此在线体验改用阿里云 ECS 裸 IP 的 HTTP 路径（`/study/`、`/study-agent.html`、`/cloud`、`/harness`）；未绑定自有域名与 HTTPS，仅用于大赛演示，请勿在云端输入隐私或未发表数据；
- 检索来源：**OpenAlex / Crossref / arXiv** 三源真实检索，证据卡展示作者、年份、来源、DOI、摘要与链接；
- 模型：**DeepSeek Flash**，输出一律标注 **「模型建议（非证据）」**，不进入证据链、主张台账、工作区或人工闸门，可由用户拒绝；
- 缺口披露：引用未命中本轮证据卡、或证据卡只有题录没有摘要的，一律列为未解决缺口，不编造、不补全；导出弹窗逐条披露缺口与降级原因；
- 与离线版共用**同一套审稿闸门**；导出 `research-dossier.md`、`run-bundle.json`、`cloud-supplement.json`，模型建议只在补充记录中留痕并继续标注「模型建议，非证据」；
- 服务端带限流、预算、并发/队列上限与降级：没有模型 Key、检索失败或预算耗尽时自动降级为离线演示并说明原因；模型密钥仅存在于服务端环境变量，不进入前端、仓库、日志或导出文件；
- **命名说明**：主工作台与落地页公开名称为「Study Agent · 科研协作工作台」；`/cloud` 页面标题/副标题保留了内部工程名 Harness（本轮为冻结路径零 diff，见 `docs/qa/g3-landing-deploy.md` §50），入口主名仍为「Study Agent · 云端增强」。

## 当前状态与验证口径

- **真人测试仍为 0/0**（结构化 5 秒 / 60 秒 / T0-T1 均为 0）；我们不把开发者自测包装成真人测试，也不编造用户反馈；
- **G1 Gate 尚未签核**；当前验证级别为 L0–L2 确定性校验 + 同环境回放，未做 L3/L4；
- **未提交比赛**：代码仓库与自动化流程不执行任何对外提交/发帖/上传，所有对外动作由负责人本人执行；
- 公开测试与门禁（本机最新 `main`，2026-12-25 实测）：
  - `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` → **363 / 363 通过**（fail 0）
  - `node tests/redteam/harness-ui-selftest.mjs`（真实 Chrome/CDP）→ **228 / 228 通过**
  - `node scripts/check.mjs` → `ok:true`，`filesScanned:355`，`privacyFindings:0`，`filesVerified:3`
  - `node scripts/privacy_scan.mjs` → `ok:true`，`filesScanned:355`，`findings:[]`
  - `node scripts/perf_budget.mjs` → `ok:true`，`problems:[]`
- 发布产物指纹（SHA-256）：
  - 离线单文件 `release/study-agent-harness.html`：925,829 B，`fe57c77a962b2c33c5fdc15fe95bb64cf0326b7d6f2baf24c3e0043bc0948dad`
  - 落地页 `site/index.html`：32,388 B，`b323ca5cdabd8837a7c36c70f94e2132bbfaaf8d22f35f54c2e6bb888632d6ef`
  - 云端增强 `release/study-agent-cloud.html`：294,813 B，`2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09`
- 已知边界：云端只读公开题录与摘要，**不替代全文阅读**；仅有题录无摘要列为缺口；工具辅助研究，不替代研究者，结论由人拍板。

## 架构

零第三方运行依赖（纯 ES Modules + Node 内置测试 + 原生浏览器 API），不需要 `npm install`（Node >= 22.12，CI 使用 Node 24）。

```
src/harness/          纯 JS 科研 Agent 底座（无 DOM / 网络 / LLM）
  session.js          SessionLog（只追加事件）与 CheckpointStore
  workspace.js        类型化不可变产物仓库（logicalKey / version / supersedes / hash）
  tools.js toolset.js ToolRegistry（角色白名单、Schema、hooks、事件）
  guards.js           StepStateMachine 与 RuntimeGuard（重试/工具/轮次预算）
  csv.js stats.js     CSV 解析与确定性统计（描述统计、Pearson、分组均值）
  evidence.js        证据卡校验、类别标注与确定性检索
  context.js verifier.js gates.js agents.js runtime.js
  replay.js export.js 回放一致性比较与 run-bundle / research-dossier 导出
src/ui/               离线对话优先工作台（app.js / template.html / harness.js / harness.css）
web/                  云端增强前端（template.html / app.js / styles.css）
server/               云端增强服务：检索适配器（OpenAlex/Crossref/arXiv）、LLM 建议隔离、SSE、限流、存储
scripts/              构建、门禁、发布与部署脚本
tests/unit/           单元与契约测试（Node 内置 test runner）
tests/redteam/        红队反例、独立验收与真实 Chrome/CDP 自检
site/                 落地页（内嵌离线版实机）
release/              构建产物（单文件离线版、云端增强、旧版归档）
docs/ design/         规格、契约、QA 与设计文档
public-samples/       公开数据样本与来源清单
```

## 快速开始

```bash
# 1. 直接打开离线版
#    浏览器打开 release/study-agent-harness.html（无需联网）

# 2. 运行测试与门禁
node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"   # 363 项
node tests/redteam/harness-ui-selftest.mjs                      # 228 项（需 Chrome/Edge）
node scripts/check.mjs                                          # 发布检查 / 数据来源校验
node scripts/privacy_scan.mjs                                   # 隐私扫描
node scripts/perf_budget.mjs                                    # 体积与 CSS 卫生预算

# 3. 重新构建产物
node scripts/build_harness.mjs      # release/study-agent-harness.html
node scripts/build.mjs              # release/study-agent.html（旧版归档）
node scripts/build_cloud.mjs        # release/study-agent-cloud.html
```

## 工程方法

- 规则修复先写会失败的测试，再改到通过；
- 所有改动走分支 → PR → CI 检查 → squash merge 到 `main`，不直接推主干（产品迭代到 PR #208，其后 PR #209 仅同步本 README；采集时 Actions 累计 462 次运行）；
- 红队独立验收：演示分步引导先后经过 T-113（分步导览）、T-114（8 段 102 项验收，六轮 22→7→0）、T-115（聚光舞台 + 步骤说明卡，100/100）、T-116（公开界面命名收口）；
- 构建产物统一 LF，Windows 与 Linux 逐字节一致；发布前后核对本地与线上逐件 SHA-256。

## 文档入口

- 产品与提交边界：`docs/00-brief.md`、`docs/01-rubric-map.md`
- 架构与契约：`docs/architecture.md`、`docs/contracts.md`、`docs/03-decisions.md`
- QA 与验收：`docs/qa/g3-landing-deploy.md`（含 T-104 至 T-116 迭代记录与 §50 命名边界）、`docs/qa/cloud-p1-acceptance.md`
- 设计：`design/README.md`（视觉规范、C2 规格、T-103 协作画布、T-106 落地页、T-114 分步引导修复等）

## 开源仓库与体验

- 仓库：<https://github.com/TianWenzzzh/research-harness>
- 在线体验（落地页，内嵌实机演示）：<http://47.114.38.125/study/>
- 离线演示入口（带分步引导）：<http://47.114.38.125/study-agent.html>
- 云端增强（真实检索 + 模型建议隔离）：<http://47.114.38.125/cloud>
- 离线工作台（裸开，无导览层）：<http://47.114.38.125/harness>

> 让每一个结论，都有据可查。
