# 演示证据卡来源候选清单（T-01 · 2026-12-16）

> **T-08 落成更新（2026-12-16）**：候选已按本轮离线可用与已校验材料落成最终证据卡，见 `docs/research/evidence-cards-20261216.md`、`public-samples/evidence-cards.source.json`、`src/data/evidence/cards.json`；CAND-01 升级为 3 条 `real_public`（引文取自已校验数据字典），CAND-05/06 落成 2 条 `demo_corpus`，CAND-02/03/04 未取得可核对全文/原文片段/许可，未升级、未编造引文。本文件候选表保留为 T-01 历史记录。  
> 版本：v1.0 · 2026-12-16 · 负责：产品与用户研究（T-01）  
> 用途：为首期演示任务“影响高中生数学成绩的关键因素”（D007，待负责人 G0 确认）列出 **3–6 条证据卡来源候选**，供工程拉取/校验/冻结，供红队做来源与口径审计。  
> **状态声明：以下均为候选，不是已内置证据卡。截至 2026-12-16，仓库内证据卡 = 0，冻结语料 = 0。** 在完成来源、许可证、原文片段、获取日期与 SHA-256 校验前，不得在任何页面、文档或导出中写成“已内置/已有证据卡”。  
> 口径依据：`docs/02-evidence-protocol.md`、`docs/contracts.md`（EvidenceCard 契约、不变量 6/10）、`docs/architecture.md` §6。  
> 核对方式：2026-12-16 通过公开网页读取核对了下列真实来源的展示页（书目/许可/URL 信息）；**未下载数据文件、未截图存证、未计算哈希、未提取最终引文**。所有“待核验”字段由工程/红队完成后再入库。

## 1. 候选总表（6 条：4 条真实公开候选 + 2 条演示语料）

| 候选编号 | 类别（category） | 标题（拟） | 拟相关性 | 来源/URL（已读取展示页） | 当前状态 |
|---|---|---|---|---|---|
| CAND-01 | `real_public`（候选） | UCI Student Performance 数据集（学生成绩） | high（数据与来源说明） | <https://archive.ics.uci.edu/dataset/320/student+performance> | 展示页已核对；数据文件未下载、未哈希、未冻结 |
| CAND-02 | `real_public`（候选） | Using data mining to predict secondary school student performance（Cortez & Silva, 2008） | high / background（方法与局限） | 书目信息见 UCI 页面；Semantic Scholar 记录 <https://www.semanticscholar.org/paper/61d468d5254730bbecf822c6b60d7d6595d9889c> | 书目信息已见 UCI 页；全文与原文片段未获取 |
| CAND-03 | `real_public`（候选） | OECD PISA 2022 Results (Volume I): The State of Learning and Equity in Education | background / medium（跨国背景） | <https://www.oecd.org/en/publications/pisa-2022-results-volume-i_53f23881-en.html> | 出版页已核对（页面标注 2023-12-05）；原文片段/页码/使用条款待核验 |
| CAND-04 | `real_public`（候选） | EEF Teaching and Learning Toolkit — Parental engagement | background / medium（家庭参与背景） | <https://educationendowmentfoundation.org.uk/education-evidence/teaching-learning-toolkit/parental-engagement> | 页面已读取；快照/原文片段/使用许可待核验 |
| CAND-05 | `demo_corpus` | 【演示语料·非真实文献】学习时间与数学成绩示例摘录（合成） | weak / background（演示弱证据） | 研枢演示语料（合成；非公开文献、非真实研究） | 合成文本已拟，明确标演示语料；待工程放入冻结语料清单 |
| CAND-06 | `demo_corpus` | 【演示语料·非真实文献】家庭支持与数学学习示例摘录（合成） | background（演示弱相关/待补充） | 研枢演示语料（合成；非公开文献、非真实研究） | 合成文本已拟，明确标演示语料；待工程放入冻结语料清单 |

> 说明：最终保留 3–6 条由工程校验结果决定；若某条真实候选无法核验原文/许可，则**降级为 `demo_corpus` 或删除**，不得保留“半真半假”的来源。

## 2. 逐条候选详情与校验清单

### CAND-01 · UCI Student Performance 数据集（`real_public` 候选）

| 字段 | 内容 |
|---|---|
| 标题（拟） | Student Performance（学生成绩数据集） |
| 作者/机构 | Paulo Cortez（UCI 页面 Creators 列出）；UCI Machine Learning Repository |
| 年份/发布日期 | 页面标 “Donated on 11/26/2014”；引用格式建议 2008 |
| 来源/URL | <https://archive.ics.uci.edu/dataset/320/student+performance>；DOI 页面标注 `10.24432/C5TG7T` |
| 许可（页面标注） | Creative Commons Attribution 4.0 International（CC BY 4.0） |
| 页面可核对事实 | 数据为葡萄牙两所中学的 secondary education 学生成绩，含数学（`student-mat.csv`）与葡萄牙语（`student-por.csv`）；属性含 demographic、social、school related 特征与 G1/G2/G3 成绩；页面提示 G3 与 G1/G2 强相关；页面 “Has Missing Values?” 标 No |
| 拟用方式 | 作为演示任务的数据来源与“数据/方法局限”类证据卡（非“因果结论”证据） |
| 必需局限标注 | 观察性数据、两所葡萄牙学校、便利/历史样本、不可外推因果；G1/G2 是前两期成绩，用其预测/关联 G3 需说明其特殊性 |
| 待核验项 | 下载 `student.zip` 并解压 `student-mat.csv` / `student-por.csv`；记录文件字节数、行数、SHA-256、下载日期、下载脚本；确认再分发/署名要求；截图/快照存 `private/` 并记哈希；最终引文只取短摘录 |
| 现状 | **候选；未内置**（不得写成“已内置 UCI 数据”） |

### CAND-02 · Cortez & Silva (2008) 论文（`real_public` 候选）

| 字段 | 内容 |
|---|---|
| 标题 | Using data mining to predict secondary school student performance（据 UCI 页面展示） |
| 作者 | P. Cortez, A. M. G. Silva |
| 年份/会议 | 2008；Proceedings of 5th Annual Future Business Technology Conference（据 UCI 页面展示） |
| 来源/URL | 书目与关联链接见 UCI 页面；Semantic Scholar 记录 <https://www.semanticscholar.org/paper/61d468d5254730bbecf822c6b60d7d6595d9889c> |
| 拟用方式 | 支撑“演示数据集出处/任务定义/局限（如 G1/G2 与 G3 强相关）”的背景或方法类证据卡 |
| 待核验项 | 获取正式论文/官方 PDF 或可引用页面；核对作者、会议全称、页码、年份；提取 ≤1 句短原文片段与位置；核对版权/引用条款；快照/PDF 存 `private/`，记录来源 URL、获取日期与 SHA-256 |
| 口径注意 | 在未取得原文前，**不得**引用其具体数字、结论或方法细节；不得把该论文写成“已内置证据” |
| 现状 | **候选；未获取全文；未内置** |

### CAND-03 · OECD PISA 2022 Results, Volume I（`real_public` 候选）

| 字段 | 内容 |
|---|---|
| 标题 | PISA 2022 Results (Volume I): The State of Learning and Equity in Education（据 OECD 出版页） |
| 作者/机构 | OECD |
| 年份/发布日期 | 页面标注 5 December 2023（据 OECD 出版页） |
| 来源/URL | <https://www.oecd.org/en/publications/pisa-2022-results-volume-i_53f23881-en.html> |
| 拟用方式 | 作为“数学成绩与国际比较/教育公平”背景类证据卡；用于展示“背景来源”与“本数据集结论”的边界 |
| 必需局限标注 | PISA 面向 15 岁学生、跨国家/经济体抽样，与葡萄牙两校数据不可直接互证，也不支持个体因果推断；引用需带年份与页码/章节 |
| 待核验项 | 取得可引用原文片段（短摘录）与页码/章节；核对 OECD 使用条款/版权；保存页面快照与哈希；不要复制大段受版权保护文本 |
| 现状 | **候选；未提取引文；未内置** |

### CAND-04 · EEF Teaching and Learning Toolkit — Parental engagement（`real_public` 候选）

| 字段 | 内容 |
|---|---|
| 标题 | Parental engagement（EEF Teaching and Learning Toolkit） |
| 作者/机构 | Education Endowment Foundation (EEF) |
| 来源/URL | <https://educationendowmentfoundation.org.uk/education-evidence/teaching-learning-toolkit/parental-engagement> |
| 页面读取日期 | 2026-12-16 |
| 页面显示（待按证据卡流程核对与截图） | 页面摘要标注 “Moderate impact for very low cost based on extensive evidence”，并显示影响 “+4 months”（页面口径；仅在最终核对原文/条款后引用） |
| 拟用方式 | 背景类证据卡：家长/学校参与与学习支持；用于说明“干预证据 ≠ 观察性数据的个体因果结论” |
| 必需局限标注 | 证据对象为学校/家长参与干预，不等于“家庭背景导致成绩差异”的个体因果；地区与教育体系不同，不可直接外推到演示数据 |
| 待核验项 | 保存页面快照（含日期）与 SHA-256；核对 EEF 使用条款/引用许可；提取短原文片段与所在位置；核对“+4 months”等数值上下文与发布日期/更新日期 |
| 现状 | **候选；未存快照/未核验许可；未内置** |

### CAND-05 · 演示语料（合成）· 学习时间与数学成绩（`demo_corpus`）

| 字段 | 内容 |
|---|---|
| 标题 | 【演示语料·非真实文献】学习时间与数学成绩示例摘录（合成） |
| 作者/年份/来源 | `演示语料（非真实作者）`／`—`／`研枢演示语料（合成；非公开文献、非真实研究）`；**不编造期刊、DOI 或真实作者** |
| category | `demo_corpus` |
| 拟原文片段（合成，仅用于演示机制） | “【合成演示文本，不是真实论文】在一组虚构的示例学生数据中，每周学习时间较长的学生数学成绩平均较高；该差异不能说明因果关系，也可能受其他未观察因素影响。” |
| 拟相关性 | `weak` 或 `background` |
| 拟用方式 | 1) 演示证据卡的类别标签与“演示语料”提示；2) 验证契约不变量 6：`demo_corpus` 不能支撑“文献事实”的 `supported` 结论（最多 `weak`/`needs_evidence`，除非人工显式 override 并留痕）；3) 演示 Reviewer 对“过度推断/因果化”或“证据不足”的拦截 |
| 局限标注 | 合成文本，不来自任何真实研究；不可作为文献引用；不可写成“研究表明” |
| 待核验项 | 工程将其放入冻结语料清单（JSON），记录 `category: "demo_corpus"` 与说明；红队确认 UI/导出显示类别 |
| 现状 | **演示语料候选；未入库** |

### CAND-06 · 演示语料（合成）· 家庭支持与数学学习（`demo_corpus`）

| 字段 | 内容 |
|---|---|
| 标题 | 【演示语料·非真实文献】家庭支持与数学学习示例摘录（合成） |
| 作者/年份/来源 | `演示语料（非真实作者）`／`—`／`研枢演示语料（合成；非公开文献、非真实研究）`；**不编造期刊、DOI 或真实作者** |
| category | `demo_corpus` |
| 拟原文片段（合成，仅用于演示机制） | “【合成演示文本，不是真实论文】在一份虚构的示例问卷中，部分学生报告家庭提供了学习空间与鼓励，其数学成绩与未报告者存在差异；该示例未控制其他变量，不能用于判断原因。” |
| 拟相关性 | `background`（弱相关/仅背景） |
| 拟用方式 | 1) 演示“仅背景/弱相关”卡片与相关性标注；2) 演示“无依据就写待补充/weak”；3) 与 CAND-05 一起测试多条卡片检索、排序与引用门控 |
| 局限标注 | 合成文本，不来自任何真实研究；不可作为文献引用；不可写成“研究表明” |
| 待核验项 | 工程冻结入库并标注 `demo_corpus`；红队确认未被标成 `real_public`、无伪造作者/DOI |
| 现状 | **演示语料候选；未入库** |

## 3. 入库前统一校验流程（工程 + 红队）

1. **真实公开候选（CAND-01–04）**：核对最终 URL 可访问 → 保存展示页/原文快照或 PDF 到 `private/` → 记录获取日期、页面/文件字节数与 SHA-256 → 核对作者/机构/年份/许可或使用条款 → 提取 ≤1 句短原文片段及位置 → 写 `public-samples/` 来源 JSON → 红队逐项审计。
2. **演示语料（CAND-05–06）**：冻结文本与 `category: "demo_corpus"` → UI/导出明示“演示语料/合成、非真实文献” → 红队检查无伪造期刊/作者/DOI。
3. **数据文件（CAND-01）**：另行下载并校验 `student-mat.csv`（首期演示用数学数据）与 `student-por.csv`（如需要）字节数、行数、SHA-256、字段与缺失值；在 CSV 哈希写入来源清单前，页面与文档只能写“拟用（未内置）”。
4. **降级规则**：任何真实候选若拿不到可核对原文、许可不明或页面已失效 → 降级为 `demo_corpus` 或移除，不补造引文；最终证据卡总数保持 3–6 条。
5. **交付物边界**：本文件只列候选与校验要求；`public-samples/` 来源 JSON 与 `src/data/` 由工程写入，红队审计，产品只做口径复核。

## 4. 与演示阶段的拟定映射（非事实结论）

| 候选 | 预计出现阶段 | 预计用途 | 注意 |
|---|---|---|---|
| CAND-01 | 界定问题/研究设计/数据分析/局限 | 数据集出处、字段与样本说明、观察性局限 | 必须标注“真实公开数据（校验后）+ 非因果” |
| CAND-02 | 证据侦察/研究设计/局限 | 方法与 G1/G2/G3 关系说明 | 未取得全文前不得引用具体结论 |
| CAND-03 | 证据侦察/背景 | 数学成绩与教育公平的跨国背景 | 不用于支撑本数据集个体因果结论 |
| CAND-04 | 证据侦察/背景 | 家庭/学校参与的支持性证据 | 干预证据 ≠ 观察性个体因果 |
| CAND-05 | 证据侦察/草稿/审稿 | 演示 `demo_corpus` 类别门控与 weak/needs_evidence | 不得写成真实文献结论 |
| CAND-06 | 证据侦察/审稿 | 演示弱相关/仅背景与“待补充” | 同上 |

## 5. 待负责人/团队确认

- 首期演示任务与数据集是否维持 D007（UCI Student Performance）；若更换题目，本清单按新题目重做（P0 机制不变）。
- 演示语料 2 条是否保留（用于验证类别门控），或仅保留真实候选 + 由工程生成最小合成反例（属于红队/工程测试夹具时放测试目录，不充当演示证据卡）。
