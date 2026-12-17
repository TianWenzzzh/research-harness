# T-15B · 运行前研究任务路由/范围守卫 + 首屏双入口 + 证据前台化说明

> 任务：T-15B（产品设计，P0；只改 `design/`）  
> 日期：2026-12-17  
> 分支：`design/t-15b-routing-evidence-spec`；实际基线 `main` `665c3d8`（任务卡写基线 `dcdde6c`，该提交在当前仓库不存在；已从最新 `main` 切分支，见 §7 风险）  
> 输入：负责人 T-15B 要求（反思任意问题直接跑 UCI 示例；增加离线、确定性、不接云的“研究任务路由/范围守卫”；首屏双入口；证据前台化）；现有 `design/c2-spec.md` v1.3、`design/tokens.json` 1.3.0、`src/ui/` 现状（只读参考，不改）、`src/data/evidence/cards.json` 既有字段（`quote` / `sourceLocator` / `sourceHash` 等）、`docs/contracts.md` v0.2.1（只读）。  
> 输出：[c2-spec.md](c2-spec.md) v1.4（新增 §15）、[tokens.json](tokens.json) 1.4.0（新增 `t15b` 节点并同步欢迎块双入口/文案 tokens）、本说明；并更新 [README.md](README.md) 索引。  
> 口径：**仅设计规格；不改业务代码、不改 `src/`/`tests/`/`docs/`、不新增功能/Agent/Flow、不改 gate/契约/行为/导出/回放**；**不实现 Composer 居中**（T13-D1/D2 仍待负责人）；不引入外链/外部图片/字体；**参考对象（华为云 AgentArts 调度/快速问答/证据链）截图未进入当前环境，本规格未查看、未引用截图内容**；**G1 Gate 未签核；结构化 5 秒/60 秒/T0-T1 仍为 0/0**；离线单文件、0 模型调用；不开启 Wave 3、不发帖/部署/提交。本轮**未跑构建/Chrome**。

## 1. 变更映射总表

| 维度 | v1.3 / 1.3.0（旧） | v1.4 / 1.4.0（新） | 规格 / tokens 落点 |
|---|---|---|---|
| **运行前路由/范围守卫** | `beginRun` 对任意问题直接创建演示 runtime（仅问题文本不同） | 提交先经离线确定性 UI 前置守卫，四类：`builtin_demo`（仅内置 UCI 数学成绩示例问题规范化精确匹配可跑 7 阶段）、`local_profile`（快速画像入口 + 有效本地 CSV，仅本地画像/描述统计）、`evidence_chain_research`（其他科研问题，当前离线不可用，说明 P1 可选云端适配器路线，不接云不假装可跑）、`non_research`（礼貌拒答并说明可做什么）；每类有理由、下一步、状态、aria、返回/重试；非可运行类不创建 runtime、不写事件/产物/导出 | c2-spec §15.1–§15.2、§15.5；tokens `t15b.routing`、`layout.composer.t15bRouteNote`、`states.idle.t15bRouteResultStates`、`accessibility.keyboard/aria` |
| **首屏双入口** | 单一「载入内置示例任务」按钮（elevated-secondary）+ 标题“从一个科研问题开始” | 双入口并列等权：「快速画像（本地 CSV）」+「证据链研究（内置演示）」（各带 12px 辅助说明与 aria-label）；保留 Composer 底部停靠；标题“先选一种研究方式”、价值句与机制组标题更新、占位符/常驻范围提示/空输入提示更新；F-04 边界句逐字保留；≥421px 两列，≤420px 单列堆叠，320 首屏两入口可见可点、无横向溢出 | c2-spec §15.3；tokens `layout.welcome`（order/title/valueLead/dualEntry/mechanismHeading/mobile/compact）、`components.welcomeEmptyState`、`components.composer`、`states.idle` |
| **证据前台化** | 证据卡有引文/来源/局限但缺 `sourceLocator`；`sourceHash` 截断一行；主张行无证据计数；审稿卡缺证据依据 | 工作台主张详情按「主张 → 证据依据（引文/原文定位/内容校验短哈希/类别/相关性/局限）→ 复算值（`numberRefs` 值/来源产物/定位/核验）→ 审稿发现（按 `claimId`）→ 技术详情」；主张行显示真实计数；审稿卡/闸门卡显示证据摘要、`number_mismatch` 默认展开复算值；完整哈希/许可/来源串/技术 ID 折叠进技术详情；保留现有 `evidenceIds`/`numberRefs`/Verifier 为真值，不新增假数据、不渲染外链 | c2-spec §15.4；tokens `t15b.evidenceForeground`、`contrast.t15bPairsComputed` |
| **不变项** | C2 中性浅色/克制蓝；T-12B/T-13；7 阶段；gate/契约；导出/回放 | 全部保留；不改 gate/契约/行为/导出/回放；不引入外链/外部图片/字体；不实现 Composer 居中；不新增功能/Agent/Flow；不写存储；0 模型调用 | c2-spec 头部冲突规则、§15.1、§15.5；tokens `t15b.nonGoals` |

## 2. 关键设计决策

1. **先分类、后运行，绝不默认套用内置示例**：路由是 UI 前置守卫（纯同步离线规则，0 网络/0 模型/无假延时），不是新阶段/新 Agent。文本路径顺序为：空输入守卫（既有）→ `builtin_demo`（规范化后精确等于内置 UCI 示例问题）→ `non_research`（高置信度非科研规则）→ `evidence_chain_research`（默认兜底）。近似问题（“学习时间对数学成绩的影响？”）必须落到离线不可用，不自动跑 UCI 示例；`builtin_demo` 也可由显式入口/路由卡“改用内置示例问题”触发，两者都走同一精确匹配校验。
2. **四类都有“理由 + 下一步”且不制造假运行**：`evidence_chain_research` / `non_research` 不创建 runtime，主状态保持「待运行 · 0 / 7 完成」，不显示计划卡/证据卡/审稿卡，不写事件/产物/导出；路由卡提供三个真实按钮（改用内置示例问题 / 打开快速画像（本地 CSV）/ 返回修改问题）。`local_profile` 只在独立弹窗内用现有 `parseCsv`/`describeNumeric` 生成画像与描述统计，不进入 7 阶段、不生成证据/引用/审稿/导出。`builtin_demo` 保留一键启动，只增加一条非阻断 `#routeReceipt`（DOM-only，不进入 SessionEvent/导出/回放）。
3. **非科研只做高置信拒答，歧义默认走科研不可用**：避免误拒真实科研问题；命中问候/闲聊、明确非科研任务（写作/翻译/代码/天气等）、规则绕过/提示注入（忽略指令/显示系统提示/绕过审稿/假装模型/联网）、无意义输入时礼貌拒答并说明可做什么；规则集中在 UI 侧路由函数，不写进契约、不新增配置/外链。
4. **双入口等权 + Composer 仍是唯一主操作**：两个入口都用 `elevated-secondary`（白底 1px 主色边/主色字），并列同高；Composer「运行」仍是唯一主色实心。Composer 仍是自由文本入口，但提交必过路由器，不能绕过守卫；占位符改为“提交后先判断能否离线运行…”，并新增常驻 12px 范围提示（全部视口可见），避免“任意问题都能跑”的误导。Composer 仍底部停靠，**不实现居中**。
5. **F-04 边界句逐字保留**：`当前版本：科研协作 Harness + 内置数据分析演示。真实公开证据 3 条 UCI 来源 + 2 条演示语料（demo_corpus）；文献检索、论文全文写作、模型调用不在本版。` 仍在欢迎块底部次要说明，不折叠、不只放 tooltip/placeholder。
6. **证据前台化只做现有真值的呈现层级**：`evidenceIds` → 证据卡（引文/`sourceLocator`/`sourceHash`/类别/相关性/局限）；`numberRefs` → 复算值（值/`sourceArtifactId`/`sourcePath`/`claim.verification`，失败来自 `review.verificationReport`）；`findings`（按 `claimId`）→ 审稿发现。前端不重算、不改写、不生成假定位/假哈希/假引用；缺失字段隐藏或标“未提供”；`demo_corpus` 始终带“演示语料 · 非真实文献”标签与合成声明；证据卡 `url`/`licenseUrl` 只作纯文本/技术详情，不渲染外链。
7. **技术 ID 仍走技术详情/灰 chip**：`ev-*`/`clm-*`/`fnd-*`/`art-*`/`supported`/`weak`/`overreach`/`accept_fix` 等不出现在主可见文案；主张行只显示真实计数（证据卡 N / 复算值 M / 审稿发现 K），ID 保留在 `aria-label`、技术详情与工作台技术区；`P0-5` 全 UI 不出现。
8. **不改行为/契约/导出/回放**：内置 UCI 精确问题路径的 7 阶段、事件 `seq`、产物/哈希、审稿阻断、人工闸门规则（open blocker 禁定稿；override 需 `human:*` + 非空理由记 `overridden`）、导出三文件、只读回放一致全部保持；路由结果仅页面内存，不写 localStorage/sessionStorage/cookie/URL。

## 3. 文案口径摘要（逐字文本见 `c2-spec.md` §15.2.5 / §15.3 / tokens `t15b`）

- **首屏标题/价值句**：`先选一种研究方式` / `离线版只有两种本地能力：内置证据链演示跑通 7 阶段；本地 CSV 只做画像与描述统计。其他问题暂不能离线运行。`
- **双入口**：`快速画像（本地 CSV）`（提示：`载入本地 CSV，只在浏览器内生成列类型、缺失计数与描述统计 · 不上传、不保存、不调用模型`）；`证据链研究（内置演示）`（提示：`载入内置示例任务：仅运行 UCI 数学成绩影响因素示例 · 7 阶段 · 离线 · 0 模型调用`）。
- **机制组标题**：`内置证据链演示能做什么`（3 条机制内容不变，列表 aria-label=`内置证据链演示的协作机制`）。
- **Composer**：占位符 `输入研究问题，提交后先判断能否离线运行…`；常驻提示 `提交前先判断：仅内置 UCI 示例可跑 7 阶段；本地 CSV 请用「快速画像」；其他科研问题当前离线不可运行。`；空输入提示 `请先输入研究问题，或选择「快速画像」/「证据链研究（内置演示）」`。
- **证据链研究路由卡**：标题 `该研究问题当前离线不可运行`；理由 `你的问题不属于内置 UCI 数学成绩影响因素示例。当前离线版本不会用内置示例代替回答其他问题，也不会编造证据或引用。`；补充 `证据链研究（任意科研问题）：P1 将提供可选云端适配器路线；当前版本不接云、不调用模型，暂不能运行。`；按钮 `改用内置示例问题（UCI 数学成绩）` / `打开快速画像（本地 CSV）` / `返回修改问题`。
- **非科研路由卡**：标题 `这看起来不是科研研究问题`；理由 `当前离线版本只提供两类本地能力：内置证据链演示（UCI 数学成绩影响因素）与本地 CSV 快速画像；闲聊、写作、翻译、代码或要求忽略规则等请求不在范围内。`；按钮 `查看内置示例问题` / `打开快速画像（本地 CSV）` / `返回修改问题`。
- **内置演示回执**：标题 `路由结果 · 内置证据链演示`；理由 `你的问题与内置 UCI 示例问题一致，将运行完整 7 阶段演示（数据来自 UCI 数学课程学生数据；离线 · 0 模型调用）。`；按钮 `查看演示范围`。
- **快速画像弹窗（quick 模式）**：标题 `快速画像 · 本地 CSV`；副标题 `只在本机浏览器内解析 CSV，生成列类型、缺失计数与描述统计；不上传、不保存、不调用模型，也不进入 7 阶段，不生成证据卡或引用。`；字段 `本地 CSV（必填；第一行表头，逗号/分号分隔）` / `这组数据想了解什么（可选）`；按钮 `生成基础画像（本地）`；结果补充 `以上仅为本地数据画像与描述统计，不构成证据链研究，也不包含证据卡、引用、审稿或 7 阶段；证据链研究当前离线不可用，P1 可选云端适配器路线待提供。`

## 4. 工程实现清单（供后续工程任务卡；只改 `src/ui/` 与受影响的 `tests/`，不改 gate/契约）

> 完整细则见 [c2-spec.md](c2-spec.md) §15.6 与 [tokens.json](tokens.json) `t15b.engineeringChecklist`（10 项）。本轮设计**不修改** `src/`/`tests/`。

1. **路由纯函数**：`src/ui/app.js` 新增离线确定性 `routeQuestion(rawText)`；内置问题取 `DEFAULT_QUESTION` / `BUILT_IN_INPUTS.mission.question` 唯一来源；NFKC + trim + 空白折叠/移除 + 去末尾问号/句号/叹号后精确比较；非科研高置信规则集；默认 `evidence_chain_research`；返回 `{route, reasonCode}`；无网络/模型/存储/假延时。
2. **提交守卫**：改造 `startOrResumeRun` / `beginRun`（及其他可能启动入口；暂停/继续/定稿并导出/重新运行分支不变）：先分类；仅 `builtin_demo` 走现有 `createRuntime`；其余不创建/替换 runtime、不改 `uiPhase`/进度、不写事件，只设置页面内存 `view.routeResult` 并重渲染（隐藏欢迎卡、显示路由卡）；编辑再提交重路由；`resetDemo`/重跑清空。
3. **路由结果卡/回执**：新增 `routeResultHTML()`（`#routeResult`）与 `routeReceiptHTML()`（`#routeReceipt`）；四类文案与 `data-route-action` 按钮；`role=region`、标题 `tabindex=-1`、`#routeAnnounce` polite 播报一次；非可运行聚焦标题并滚动偏移 8px；内置回执 `role=status` 不抢焦点；技术详情折叠路由代码；320 按钮纵向整行、无溢出。
4. **首屏双入口与文案**：`welcomeHTML()` 按 §15.3 重排与更新文案；区段 `#welcomeEntries`（2 列 grid：`#btnQuickProfile` + `#btnLoadDemo`，等权 elevated-secondary、12px 辅助说明、aria-label、`data-entry`）；机制组标题与 `aria-label`；F-04 边界句逐字保留；≤420px 单列堆叠、320 首屏两入口可见；紧凑高度按 tokens。
5. **Composer**：占位符更新、新增 `#composerRouteNote` 常驻可见并 `aria-describedby` 关联、空输入提示更新；保留 Enter/Shift+Enter/IME、主操作层级与底部停靠（不实现居中）。
6. **快速画像弹窗（quick 模式）**：复用 `#newModal` 本地解析/统计；`mode=quick` 标题/副标题/CSV 必填主位并聚焦/可选问题/隐藏笔记/按钮 `生成基础画像（本地）`；错误提示与焦点；结果沿用用户材料/列画像/描述统计并加“仅本地画像”补充句；不进入 7 阶段、无证据/引用/审稿/导出/运行事件；关闭焦点返回触发按钮；侧栏 `新建研究`（mode=new）行为/文案不变；无存储。
7. **证据前台化（工作台）**：`evidenceFullHTML` 增加引文/`原文定位`/`内容校验`短哈希（+算法/target）/类别/相关性/局限/被主张引用数；完整哈希/许可/来源串/ID 进技术详情；不渲染外链。`evidencePanelHTML` 主张详情重排为 主张 → 证据依据（前 2 张展开，第 3 张起 `<details>`）→ 复算值（`numberRefs` 前 5 项，超出折叠；显示值/来源产物/`sourcePath`/核验；`查看分析产物` 切产物 tab 选中 analysis）→ 审稿发现（按 `claimId`，>3 折叠，去处理/查看决定跳转）→ 技术详情；主张列表行显示真实计数并移出主行 ID。
8. **流内主张行与审稿卡**：`draftCardHTML` 主张行 `claim-foot` 增加真实计数（证据卡 N/复算值 M/审稿发现 K）与 aria-label、导语补“查看证据卡、原文定位、复算值与审稿发现”；`reviewCardHTML` 增加证据计数与 `查看证据链 →`；`findingBlockHTML` 增加证据摘要 `<details>`（桌面默认折叠、`number_mismatch` 默认展开、≤420px 动作前置）；`gatePanelHTML` finding 增加证据依据 `<details>`（桌面 open/移动 closed、`number_mismatch` 展开）+ `查看证据链 →`；保持卡片最多两层与 T-13 字号/间距/阻断红预算。
9. **无障碍/响应式**：焦点移动与返回（返回修改问题焦点回 `#questionInput` 保留文本）；`#routeAnnounce` 仅路由更新；原生 `<details>/<summary>`；`overflow-wrap:anywhere` 处理长路径/哈希/来源；≤420px 折叠/堆叠；0 新增动画；不写 storage；0 外部请求/0 console error。
10. **测试同步**：后续工程 PR 同步更新受影响的旧断言（`tests/unit/c2-t10c-ui.test.js`、`tests/unit/t13-ui-polish.test.js`、`tests/unit/build-ui.test.js`、`tests/redteam/g1-ui-chrome.redteam.mjs` 中的旧入口/占位符/空输入提示/欢迎顺序/主张行/证据展示）；**不得弱化 gate/契约/导出哈希/回放/安全/隐私断言**；新增路由四类与证据前台化单测/Chrome 断言（工程与红队各自维护）；设计不修改 `tests/`。

## 5. 红队验收点（独立复验；完整细则见 `c2-spec.md` §15.7 与 tokens `t15b.redTeamAcceptance` 10 项）

1. **范围守卫反例**：任意/近似科研问题点运行不进入 7 阶段（无计划/证据/审稿卡、进度 `0 / 7 完成`、状态仍「待运行」、无徽标/事件/导出），显示 `evidence_chain_research` 路由卡与三个下一步；“学习时间对数学成绩的影响？”不跑演示。
2. **内置演示白名单**：规范化精确内置问题 / 「证据链研究（内置演示）」入口可启动 7 阶段；`#routeReceipt` 非阻断且不改变事件/产物/导出/回放；空白/末尾标点变体有效；近似问题不启动。
3. **本地画像**：快速画像弹窗字段/文案/校验；有效 CSV 只生成本地画像/描述统计（无 7 阶段/证据/引用/审稿/导出/运行事件）；空/坏/0 行 CSV 报错、保留输入、焦点正确、不创建 runtime；无 localStorage/sessionStorage；注入隔离。
4. **四类文案与下一步**：逐类标题/理由/补充/按钮正确；`non_research`（问候/闲聊/写作/翻译/代码/忽略指令/显示系统提示/绕过审稿）礼貌拒答；`evidence_chain_research` 三个下一步均生效；改输入再提交重新路由；无假运行/假数据。
5. **状态与 ARIA**：非可运行后 `uiPhase`/进度/状态芯片不变；`#routeResult` `role=region` + `aria-labelledby`/`aria-describedby`、标题 `tabindex=-1` 获焦；`#routeAnnounce` polite 播报一次；技术详情默认折叠含路由代码且主文案无代码；刷新/重置清除。
6. **双入口与 Composer**：1440×900/1366×768 两入口同排并列等权、文案与辅助说明正确；320×640 单列堆叠、两入口首屏可见可点、无横向溢出；F-04 边界句逐字可见；标题/价值句/机制组标题更新；Composer 仍在底部（无居中代码/样式）；占位符/范围提示/空输入提示正确；无「任意问题都能跑」暗示。
7. **证据真值核对**：工作台主张详情显示每个 `evidenceIds` 的引文、`sourceLocator`、短 `sourceHash`（+算法/target/完整值在技术详情）、类别/相关性/局限；`demo_corpus` 标「演示语料 · 非真实文献」与合成声明；每条 `numberRefs` 以复算值显示真实值与来源产物/`sourcePath`，与 runtime/导出一致（无硬编码/前端改算）；审稿发现按 `claimId` 正确；`overridden` 显示「人工覆盖（不算系统通过）」；无假哈希/定位/引用/外链。
8. **层级/折叠/追溯**：工作台顺序 主张→证据依据→复算值→审稿发现→技术详情；第 3 张卡/第 6 项复算值/第 4 条发现默认折叠；技术详情 `open=false`；主文案无技术 ID/枚举；主张行计数真实且点击打开工作台选中；`查看分析产物`/`查看证据链 →`/`去人工闸门处理 →` 跳转正确，移动端先折叠摘要；320 长文本换行不溢出。
9. **回归不变量**：7 阶段、gate（open blocker 禁定稿；override 需 `human:*` + 非空理由→`overridden`）、导出三文件内容/哈希/`seq`、回放一致、工作台拖宽 300–560 与默认收起、T-12B/T-13 验收项、无存储、0 外部请求/0 console error、全部文本对比度 ≥4.5:1 保持。
10. **三视口与口径**：1440×900、1366×768、320×640 覆盖空态双入口、四类路由、内置演示运行/阻断/完成、证据工作台；截图与测量记录放本地 `private/`；结构化 5 秒/60 秒/T0-T1 仍 **0/0**；G1 未签核；不得写成已验证/已通过。

## 6. 需负责人确认项（详见 `c2-spec.md` §15.8 与 tokens `t15b.ownerDecisions`）

| 编号 | 问题 | 建议 | 未确认前口径 |
|---|---|---|---|
| **T15B-D1** | 内置演示路由是否仅接受规范化后完全等于内置 UCI 示例问题（不做关键词/模糊/语义匹配）？ | 严格精确匹配 + 路由卡提供「改用内置示例问题」显式一步；避免任意问题套用 UCI 示例 | 按精确匹配设计规格 |
| **T15B-D2** | 快速画像入口是否复用 `#newModal` 新增 `quick` 模式（CSV 必填、问题可选、隐藏笔记），还是仅跳转侧栏「新建研究」（问题必填）？ | `quick` 模式（载入 CSV 即画像）；侧栏原模式保持不变 | 按 `quick` 模式设计 |
| **T15B-D3** | 非可运行路由结果是否替换欢迎卡（推荐），还是显示在欢迎卡上方？ | 替换欢迎卡；路由卡内提供三个下一步入口，避免双入口与拒答信息重复 | 按替换欢迎卡设计 |
| **T15B-D4** | 证据卡 `url`/`licenseUrl` 是否仅纯文本不外链；许可全文/完整哈希/完整来源是否默认折叠进技术详情？ | 不渲染外链（离线 0 外部请求）；全文/完整哈希/来源进技术详情 | 按纯文本 + 技术详情折叠设计 |
| **T15B-D5** | P1 云端适配器路线是否需要禁用占位入口？ | 只保留文字说明，不做假按钮/假入口（不接云、不假装可跑） | 无 P1 按钮 |
| **T15B-D6** | 首屏标题/价值句改为「先选一种研究方式」+ 两种能力边界说明，5 秒/60 秒脚本文案是否后续同步？ | F-04 边界句逐字保留；5 秒/60 秒脚本由产品与用户研究在后续任务卡同步（本轮不改 `docs/`） | 按 §15.3 文案设计 |
| **T15B-D7** | Composer 居中（T13-D1/D2）仍未选择，是否维持底部停靠？ | 建议本轮维持底部停靠，不在 T-15B 混入居中改动 | 按底部停靠设计，不实现居中 |

## 7. 本轮实际验证（设计侧）

环境：Linux；Node `v22.23.4`；仅 `design/` 变更；**未跑构建/Chrome**（本轮只做规格）；参考截图未进入环境、未查看。

```text
$ node -e "JSON.parse(require('fs').readFileSync('design/tokens.json','utf8'))"
（JSON.parse 通过；version=1.4.0；t15b 节点存在；routing.classes=builtin_demo/local_profile/evidence_chain_research/non_research；layout.welcome.order=anchor→title→valueLead→dualEntry→mechanismHeading→mechanismList→boundaryNote）

$ node scripts/check.mjs
{
  "ok": true,
  "filesScanned": 110,
  "privacyFindings": 0,
  "dataSource": {
    "ok": true,
    "manifest": "public-samples/uci-student-performance.source.json",
    "filesVerified": 3,
    "problems": []
  },
  "problems": []
}

$ node scripts/privacy_scan.mjs
{
  "ok": true,
  "filesScanned": 110,
  "findings": []
}

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..169
# tests 169
# suites 0
# pass 169
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3529.619044
```

## 8. 未解决与边界

1. **仅设计规格**：T-15B 路由、双入口、快速画像弹窗与证据前台化均未在 `src/ui/` 实现；Chrome/红队验收待后续工程任务卡；`design/direction-d-chat-first.html` 仍为 T-07A 基线，未同步 T-10B/T-12B/T-13/T-15B；不把本说明写成已实现/已通过。
2. **基线差异**：任务卡写基线 `main` `dcdde6c`，当前仓库不存在该提交（`git log` 最新为 `665c3d8`）；本分支从最新 `main` `665c3d8` 切出，需负责人/团队助理确认是否影响任务依赖；如另有 `dcdde6c` 远端需提醒 rebase。
3. **路由严格度**：精确匹配会拒绝同义改写的内置问题（如“学习时间与数学成绩的关系？”），这是有意的范围守卫取舍；通过路由卡「改用内置示例问题」提供显式一步；待负责人确认 T15B-D1。
4. **现有测试需后续同步**：当前单测/红队仍断言旧首屏入口/占位符/空输入提示/顺序（如 `载入内置示例任务`、`请先输入研究问题…`）；T-15B 工程实现 PR 必须同步更新断言并由红队独立复验，不得弱化 gate/契约/导出/回放/安全断言；本轮未改 `tests/`。
5. **无障碍/对比度**：新组合对比度仅为 WCAG 公式计算（复用既有 token；新组合最低沿用 5.26:1 技术 chip / 5.31:1 muted on bg，均 ≥4.5:1），未做 Chrome 实测与读屏器人工走查；320px 长路径/哈希换行需工程实现后实测；自动检查不等于无障碍合规。
6. **口径不变**：结构化 5 秒/60 秒/T0-T1 仍为 **0/0**；**G1 Gate 尚未签核**；离线单文件、0 模型调用；不接云、不假装可跑证据链研究；不开启 Wave 3、不发帖/部署/提交比赛。
