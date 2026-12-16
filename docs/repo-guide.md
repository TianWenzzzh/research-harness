# 仓库指南 · 研枢 / research-harness

> 仓库：<https://github.com/TianWenzzzh/research-harness>（public，开发中；**不是**公开体验链接，也不代表已提交比赛）  
> 旧方向仓库 `TianWenzzzh/duizheng` 已于 2026-12-16 转私有并归档，不再使用；本地 `d:\AIC智能体互联\duizheng` 仅作参考，不向新仓库复制旧内容。

## 1. 项目一句话

科研 Agent 底座 + 全流程科研协作 Harness：输入研究问题与材料，多个科研智能体在同一工作区协作（界定问题→证据→设计→分析→证据链草稿→审稿→人工闸门→导出研究档案），每一步有产物、有依据、可回放。详见 `docs/00-brief.md`。

## 2. 本地命令（规划，随代码落地补齐）

```powershell
node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
node scripts/build.mjs        # 后续实现：构建单文件工作台
node scripts/check.mjs
node scripts/privacy_scan.mjs
node scripts/release_smoke.mjs # 后续实现：真实 Chrome CDP 验收
```

当前 G0 只有文档与结构测试。不要伪造命令已存在；随代码落地同步更新 README/本文件。

## 3. 协作规则

- `main` 受规则集 `protect-main` 保护：必须走 PR、通过 CI 状态检查 `check`、解决 review threads；禁止 force push/删除；无 bypass（负责人也走 PR）。单人项目审批数 0，允许负责人自审合并，但流程上仍需红队/团队助理 Review。
- 分支命名：`feat/*`、`fix/*`、`docs/*`、`design/*`、`test/*`；每个 PR 关联任务卡（Issue）并填 PR 模板。
- 规则/统计/契约变更：先写失败测试（最好 `tests/redteam/`），再最小修复；不删弱测试求绿；不编造数据/用户/准确率；不写“首创/第一/保证/世界顶尖”。
- 提交前必须跑 `privacy_scan.mjs`；`private/` 永不进仓库；公开仓库任何提交都会公开。
- 不直接复用旧研伴代码作为产品底座；如引用其经验，在文档中写清“来自旧项目经验”，不搬其测试数字/版本号/成功案例当本项目证据。
- 对外部署、发帖、提交比赛、账号授权由负责人本人执行；Agent 不代发、不代填。

## 4. 标签与模板

任务卡使用 Issue 模板 `任务卡`；反例/缺陷使用 `反例 / 缺陷` 模板；PR 使用默认模板。若标签尚未创建，由负责人按模板所需补齐（`type:task`、`type:bug`、`role:*`、`gate:*`、`priority:*`）。

## 5. Agent Team 接入（负责人本人在客户端操作）

1. **先在 AgentTeam 里重新关联仓库**（此前截图里关联的是旧 `duizheng`，已归档）：
   - 团队设置 / 已关联仓库 → 更换为 `TianWenzzzh/research-harness`（public）；如果之前已发过“对证”首条指令，先发一句“暂停对证方向，改用 research-harness 仓库与 docs/00-brief.md 新方向，等我下一条指令”。
   - 如果已经创建了面向对证的角色，先不要派活，等新 Brief 对齐后再决定保留/重建（首期只需 4 个业务角色：产品与用户研究、产品设计、工程、红队与质量）。
2. 确认团队助理读到了新仓库的：`docs/00-brief.md`、`docs/01-rubric-map.md`、`docs/02-evidence-protocol.md`、`docs/03-decisions.md`、`docs/architecture.md`、`docs/contracts.md`、`docs/roadmap.md`、`docs/ownership.md`。
3. 把下面“首条指令（新方向）”发给团队助理。首次回复只让它出草案（仓库理解、4 角色、72 小时任务板、风险假设、决策卡），**不要**让它直接改文件/开 PR/创建 Flow。
4. 负责人确认草案后，再让它按 `docs/ownership.md` 创建角色、建 Flow、派发任务卡。

### 首条指令（新方向 · 科研协作 Harness）

```text
你是「研枢（Research Harness）」项目的团队助理（Super Agent），直接对我（项目负责人）负责。这是我参加 TRAE AI 全国大学生创造力大赛（学习科研赛道，个人参赛）的作品，提交截止 2026-12-25。全程不提交、不发帖、不公开部署、不代我操作账号；所有对外动作由我本人执行。

仓库：https://github.com/TianWenzzzh/research-harness （public；main 有 protect-main 规则集：必须走 PR + CI check，不直推 main）
方向纠正说明：之前关联的 duizheng（“对证”）方向已废弃并私有归档，不要参考它的产品定位、文案与代码。本项目是科研协作 Harness：先做好科研 Agent 底座，再做好全流程科研协作 Harness；借鉴旧项目“研伴”的经验，但做超过它的新项目，不直接搬旧研伴代码作为底座。

请先只读仓库（不要改任何文件）：
- docs/00-brief.md（用户、问题、两层产品、与研伴关系、P0、红线、待拍板）
- docs/01-rubric-map.md、docs/02-evidence-protocol.md、docs/03-decisions.md
- docs/architecture.md、docs/contracts.md、docs/roadmap.md、docs/ownership.md

当前是 G0（方向重启）。在我确认前：不要创建 Agent，不要创建 Flow，不要改文件，不要开 PR。请只输出：
1. 仓库/方向理解确认：≤200 字，用你自己的话说清“底座是什么、完整闭环是什么、为什么不是普通聊天框或普通工作流”；
2. 首期 4 个角色草案（产品与用户研究、产品设计、工程、红队与质量）：职责短语、输入、输出、禁止事项、所需最小 Skill/工具；并说明“叙事与表达”何时加入；
3. 挑战这份 Brief：最可能失败的 4 个假设（含“没有 LLM 是否算 Agent”“9 天能否做完”“演示数据/语料来源”“学生是否真的需要”），每个给 1 天内可执行的验证办法；
4. 未来 72 小时任务板（12/17–12/19）：任务号、负责角色、交付路径、验收标准、串/并行与依赖；明确哪些必须由我拍板或由我做真人测试，不得写成已完成；
5. 决策卡：需要我拍板的事项（≤4 项，每项 2–3 选项 + 你的推荐）。

要求：结论先行，短表格/条列；不要输出过程日志；不要复述本消息。等我确认后，再创建角色、Flow 并派发任务。
```

## 6. 待负责人决定

- 工作名是否用「研枢」；首期演示任务是否用“高中生数学成绩影响因素（UCI 公开数据）”；公开形态（静态离线体验 + 可选模型增强）。
- 许可证（LICENSE）：暂未选择；公开可见不等于开源许可，由负责人决定。
- Agent Team 新仓库关联与首轮真人测试者（负责人执行）。
