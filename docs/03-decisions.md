# 03 · 决策记录（只追加，不改历史）

| 日期 | 编号 | 决策 | 选项与理由 | 拍板人 | 影响文件 |
|---|---|---|---|---|---|
| 2026-12-16 | D001 | **方向纠正**：停止“对证/可核验判定台”方向；旧仓库 `TianWenzzzh/duizheng` 转私有并归档，仅作参考；新项目为「科研协作 Harness」 | 负责人明确“不想要做对证，我要做的还是科研协作的 Harness”。旧仓库保留可查但不作为新项目事实源；不做公开对证宣传 | 负责人 | 新仓库全部 |
| 2026-12-16 | D002 | 产品分层：**先做科研 Agent 底座，再做全流程科研协作 Harness** | 负责人原话：“先做好科研Agent底座，再做好全流程的科研协作Harness”；避免只做漂亮外壳或只做开发者框架 | 负责人 | docs/00-brief.md、docs/architecture.md |
| 2026-12-16 | D003 | 与研伴的关系：**借鉴经验，做超过研伴的新项目**；不复用研伴代码作为新底座 | 负责人：“借鉴研伴作为经验，我要做超过研伴的新项目”；吸收其教训（单工作台/证据链/可回放/少运维），不搬 AIP 网关与多服务复杂度 | 负责人 | docs/00-brief.md 第 4 节 |
| 2026-12-16 | D004 | 仓库处理：新建干净公开仓库 `TianWenzzzh/research-harness`；旧 `duizheng` 私有归档；main 启用 `protect-main` 规则集（PR + CI `check` + 禁 force push/删除） | 负责人授权“你帮我决定”；新方向不应带旧名称/旧历史；公开仓库符合 Agent Team 关联与比赛开源展示需要 | AI 助手（负责人授权） | 仓库设置、docs/repo-guide.md |
| 2026-12-16 | D005 | 工作名暂定「研枢」（Research Harness），G0 待负责人确认 | 与旧“研伴”区分；尚未做商标/重名核查，不对外正式发布 | 待负责人确认 | README、docs/00-brief.md |
| 2026-12-16 | D006 | 首期技术路线：零依赖纯 JS Harness 核心 + 静态单工作台 + Node 内置测试 + 真实 Chrome 验收；内置演示任务离线确定性可跑，模型增强经适配器列为 P1 | 本机 npm 环境不可靠；静态体验链接可稳定演示；确定性底座便于回放/测试，避免公共 Demo 依赖外网 Key | AI 助手（待 G0/G1 确认） | docs/architecture.md、docs/roadmap.md |
| 2026-12-16 | D007 | 首期演示任务拟用公开 UCI Student Performance 数据集（学生成绩影响因素）；数据/文献未实际拉取校验前不得写成已内置 | 贴近学生科研场景，且可用真实统计展示证据链；须按证据口径先校验来源/许可证/哈希 | 待负责人确认（G0） | docs/00-brief.md 第 5 节 |
| 2026-12-16 | D008 | 依据用户上传的《研伴_RepoWiki知识库_20261201.zip》与外部 Harness 调研，更新基座基线至契约 v0.2：新增 SessionLog/Checkpoint/Replay/Fork、ContextAssembler、ToolSpec+hooks+预算守卫、不可信输入隔离、并行读/单写草稿、证据门控与人工 override 留痕 | 知识库分析见 `docs/research/yanban-foundation-analysis.md`（284 文件/4.54MB；12 个可借鉴要素 + 舍弃清单 + 教训）；外部参考见 `docs/research/harness-landscape-20261216.md`；借鉴研伴但不搬其 AIP/网关/多服务复杂度；所有外部模式仅作设计参考 | AI 助手（待负责人/Agent Team 评审） | docs/architecture.md、docs/contracts.md、docs/00-brief.md、docs/roadmap.md |
| 2026-12-16 | D009 | 将两份研究文档与契约 v0.2、架构增补、路线图增补一并入库；知识库原文解压副本仅留本地 `private/`，不入公开仓库 | 遵守隐私与仓库体积；研究结论可复算（zip 名称、文件数、导出时间、引用路径）；旧研伴代码与仓库不复制 | AI 助手 | docs/research/、tests/unit/scaffold.test.js |
| 2026-12-16 | D010 | 工作流统一为 **7 阶段**固定顺序：`FRAME → SCOUT → DESIGN → ANALYZE → DRAFT → REVIEW → FINALIZE`；`HUMAN_GATE` 是 `REVIEW` 与 `FINALIZE` 之间的门控等待状态/门控节点，可在 runtime 表达为 step/phase 状态，不另算第 8 阶段 | PR #7 收口裁定：消除契约/PRD/测试工具包对“7 阶段”与人工闸门是否单列的口径差异；人工闸门仍保留强制人工决定与留痕 | 负责人（PR #7 收口裁定） | docs/contracts.md |
| 2026-12-16 | D011 | Artifact 版本语义改为**不可变记录 + 新版本新 id**：稳定 `logicalKey` + 递增 `version` + 唯一 `id`（`<logicalKey>-v<version>`）；`supersedes` 指向上一版本 `id`；禁止覆盖已有记录；所有引用固定到具体版本 `id` | PR #7 收口裁定：消除“同 id 再写入”与“新版本新 id”的歧义；记录不可变、引用可追溯到确切版本、回放可复算 | 负责人（PR #7 收口裁定） | docs/contracts.md、src/harness/workspace.js、tests/unit/、README.md |
