## 任务卡

- 任务号 / 关联 Issue：
- 负责角色：产品与用户研究 / 产品设计 / 工程 / 红队与质量 / 叙事与表达
- 对应 Gate：G0 / G1 / G2 / G3 / G4 / G5

## 改了什么

（目标 + 主要文件路径；不要贴大段代码）

## 验证（贴实际输出）

- [ ] `node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"`
- [ ] `node scripts/check.mjs`
- [ ] `node scripts/privacy_scan.mjs`
- [ ] 如改构建/界面：`node scripts/build.mjs`、`node scripts/release_smoke.mjs`（实际命令落地后）
- [ ] 证据/截图路径（不要提交 `private/` 私密材料）：

## 口径与隐私

- [ ] 未新增未经验证的用户数据、原话、准确率、效率提升表述
- [ ] 未出现“首创 / 第一 / 保证 / 世界顶尖 / 全面领先”
- [ ] 未提交 `private/`、Session ID、密钥或访谈原件
- [ ] 数据/语料标注类别（真实公开/演示/合成/模型/用户材料）；未把演示写成真实
- [ ] 规则/统计/契约改动先有失败测试，并由红队独立复验

## 风险与未解决

（没有写“无”；有则写阻塞、影响、建议由谁决策）
