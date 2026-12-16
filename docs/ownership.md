# ownership.md · 目录所有权

| 目录/文件 | 唯一写入者 | 可读/评论 | 备注 |
|---|---|---|---|
| `docs/00-brief.md`、`docs/01-rubric-map.md`、`docs/03-decisions.md` | 产品与用户研究（改 Brief 需负责人确认） | 全体 | 决策记录只追加 |
| `docs/02-evidence-protocol.md` | 产品与用户研究 + 红队会签 | 全体 | 修改需负责人确认 |
| `docs/product/`、`docs/research/` | 产品与用户研究 | 全体 | PRD、验收、测试记录、竞品（只写核对事实） |
| `design/` | 产品设计 | 工程、叙事 | 视觉方向、tokens、组件规格、走查 |
| `src/harness/`、`src/data/`、`scripts/`、`release/`、`public-samples/` | 工程 | 红队、产品 | 核心运行时/数据/构建；规则与统计必须走 PR + 红队复验 |
| `src/ui/` | 工程（按设计规格实现） | 设计、产品 | 设计不改实现；工程不改设计源文件 |
| `tests/unit/` | 工程 | 红队 | 单测 |
| `tests/redteam/`、`docs/qa/` | 红队与质量 | 工程、产品 | 独立反例；工程不得删改红队用例求绿 |
| `docs/architecture.md`、`docs/contracts.md` | 工程 + 架构 Owner（产品/红队会签） | 全体 | 契约变更先记录决策并同步测试 |
| `private/`、`Screenshots-Prod/` | 负责人 | 不进 Git | 本地截图、台账、临时脚本、原件 |

**冲突规则：** 跨目录改动先在 Issue/PR 说明并由 Super Agent 协调；同一文件同一时间只允许一个写者；`main` 只通过 PR + `check` 合并，不直接 push。
