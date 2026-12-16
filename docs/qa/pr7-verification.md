# PR #7 独立复验报告（T-04 · 红队与质量）

> 复验日期：2026-12-16  
> 复验角色：红队与质量（独立于工程；未修改产品代码、未改 `tests/unit/`、未改 PR #7 分支）  
> 复验对象：PR #7 新 head `46185f5ec217eb987b95f73c32068a12d69e98e1`（分支 `trae/agent-477876dd60408095`，已合并 `origin/main` `e663ac563f9ea292d519d05c7cf88990ab47752d`）  
> 取件 bundle：`/trae/shared/agv2_328879f0199959dbf791abb40d39d5991be95326/t-03/t-03-pr7-fix.bundle`  
> bundle SHA-256 实测：`d72aa3e31bb97919f2a81d9dc559fb704b3d97787c55ff1e5a5d2596352e33af`（与交接值 `d72aa3e3…2e33af` 一致）  
> 红队分支：`test/t-04-pr7-reverify`（测试 commit `fbeeaaf`：独立通过反例；本报告随后提交于该分支）  
> 红队先红反例分支：`test/t-04-pr7-blockers`（commit `451cad7`：4 条预期失败反例，见 §4）  
> **第二轮复验（最新）**：head `f9052906a75783c66d05c4af578176bbb8255e6f`；取件 bundle `/trae/shared/agv2_328879f0199959dbf791abb40d39d5991be95326/t-03/t-03-pr7-fix2.bundle`（SHA-256 实测 `ea1af0c40d9af48ce20094d9d47eeff9df3b98aa2587a5b677182d0b77ae87db`）；红队分支 `test/t-04-pr7-reverify2`（基于 `f905290`，未改产品代码/未改 PR 分支）；详见 §7。

## 0. 第二轮复验结论（最新 · head `f905290`）

| 对象 | 结论 |
|---|---|
| **PR #7（head `f905290`）复验** | **可合并（红队复验通过）**：F-01～F-05、F-07 全部关闭；F-06 由产品分支处理、不计入 PR #7；新增边界反例 RT-D011-R2-01～07 全部通过；**新发现 0 项 blocker / 0 项 major / 0 项 minor**。 |
| **`docs/contracts.md` v0.2.1 会签** | **通过**：D010（7 阶段；HUMAN_GATE 仅为 REVIEW 与 FINALIZE 之间门控等待状态/节点，不另算第 8 阶段）与 D011（不可变记录 + 新版本新 id、引用固定具体版本、单写者、哈希覆盖元数据）在文本与实现上一致；F-06 残留文案由产品分支按 D010 同步，不构成契约文本缺陷。 |

> 本合并结论仅针对 PR #7 改动与 D011/D010（含 workspace/session/tools/guards 现有实现）。端到端 `replay()`/`runtime.js` 与 Chrome/CDP 验收尚未实现，属后续 G1 任务，不在此次合并范围内。第一轮（head `46185f5`，不通过）记录保留在下方与 §7，供审计追溯。

## 0-B. 第一轮复验结论摘要（历史 · head `46185f5`，已由第二轮 §7 关闭）

| 对象 | 结论 |
|---|---|
| **PR #7（head `46185f5`）复验** | **不通过（需修复后复验）**：1 项 blocker、3 项 major、3 项 minor。D011 的不可覆盖/版本递增/supersedes 链/workspace 层回放均通过；但“引用固定到具体版本、logicalKey 不得当引用”可被 `externalIds` 登记绕开，`draft` 单写者存在两处配置/谱系绕过。 |
| **`docs/contracts.md` v0.2.1 会签** | **有条件通过**：契约文本本身符合 D010（7 阶段 + HUMAN_GATE 仅为门控等待状态/节点）与 D011（不可变记录 + 新版本新 id、引用固定具体版本）；条件是 §4 的 F-01～F-04 在进入 G1 实现验收前修复并由红队复验，F-05/F-07 在契约措辞与后续回放模块补齐，F-06 由产品角色同步。 |

**严重级别口径**（沿用 `docs/qa/g1-redteam-plan.md` §1）：违反 `contracts.md` §3 不变量且可复现即视为契约阻断缺陷；其中默认/正常 API 路径即可绕过的列为 blocker，需显式误配置或跨类型组合才触发的列为 major，文档/防御纵深缺口列为 minor。未因进度降低任何问题级别。

## 1. 验证命令与实际输出

### 1.1 取件校验与基线（PR head `46185f5`，未加红队新测试前）

```text
$ sha256sum /trae/shared/agv2_328879f0199959dbf791abb40d39d5991be95326/t-03/t-03-pr7-fix.bundle
d72aa3e31bb97919f2a81d9dc559fb704b3d97787c55ff1e5a5d2596352e33af  /trae/shared/agv2_328879f0199959dbf791abb40d39d5991be95326/t-03/t-03-pr7-fix.bundle

$ git bundle list-heads /trae/shared/agv2_328879f0199959dbf791abb40d39d5991be95326/t-03/t-03-pr7-fix.bundle
46185f5ec217eb987b95f73c32068a12d69e98e1 refs/heads/trae/agent-477876dd60408095
e663ac563f9ea292d519d05c7cf88990ab47752d refs/heads/main

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..61
# tests 61
# suites 0
# pass 61
# fail 0
# cancelled 0
# skipped 0
# todo 0

$ node scripts/check.mjs
{
  "ok": true,
  "filesScanned": 50,
  "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": []
}

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 50, "findings": [] }
```

### 1.2 红队独立反例分支 `test/t-04-pr7-reverify`（`fbeeaaf`）

新增独立测试（不复制作者断言，黑盒按契约验证）：

- `tests/redteam/pr7-d011-workspace.redteam.test.js`：RT-D011-01～05（不可覆盖、版本递增/supersedes 链、引用固定具体版本、workspace 层回放一致、事件一致性）。
- `tests/redteam/pr7-contracts-d010.redteam.test.js`：RT-D010-01、RT-D011-06（contracts v0.2.1 与 D010/D011 一致性）。

```text
$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..68
# tests 68
# suites 0
# pass 68
# fail 0
# cancelled 0
# skipped 0
# todo 0

$ node scripts/check.mjs
{
  "ok": true,
  "filesScanned": 53,
  "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": []
}

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 53, "findings": [] }
```

### 1.3 红队先红反例分支 `test/t-04-pr7-blockers`（`451cad7`，基于 `fbeeaaf`）

新增 `tests/redteam/pr7-d011-blockers.redteam.test.js`（4 条反例，预期在当前 PR head 失败）：

```text
$ node --test "tests/redteam/pr7-d011-blockers.redteam.test.js"
not ok 1 - RT-D011-B1 logicalKey 不得经 registerExternalId/externalIds 变成合法引用
not ok 2 - RT-D011-B2 externalIds 不得把尚未创建的 artifact 版本 id 当作可解析引用
not ok 3 - RT-D011-B3 draftWriters 必须只允许单一授权角色（多角色配置应拒绝）
  error: 'Missing expected exception: draftWriters 配置了多个角色却被接受；契约 #17 要求单一授权角色'
not ok 4 - RT-D011-B4 非授权角色不得用不同 type 给 draft 谱系追加新版本（绕过单写者）
# tests 4
# pass 0
# fail 4
```

> 该分支故意保持 4 条红灯，不并入 `test/t-04-pr7-reverify`；工程修复 PR 后由红队复验转绿。**“基线 61 条全绿”不代表契约已被满足**——见 §4。

## 2. 逐项复验结论

### 2.1 D011 新不变量（PR #7 收口项）

| 检查项 | 结论 | 代码/契约证据 | 独立复验测试 |
|---|---|---|---|
| 不可覆盖已有记录 | **通过** | `src/harness/workspace.js:166-169`（显式 id 已存在即 `OVERWRITE_FORBIDDEN`）、`:181-183`（派生 id 已存在仍拒绝）、`:167` 对跨 logicalKey 复用 id 同样拒绝；失败不写事件、不推进版本（`:218-239` 在全部校验后） | RT-D011-01、RT-D011-02、RT-D011-05 |
| `logicalKey`/`version` 严格递增 | **通过** | `workspace.js:126-128`（禁止 logicalKey 带 `-vN`）、`:171-180`（`nextVersion = latest.version + 1`；显式 version/id 不一致抛 `VERSION_CONFLICT`/`ID_MISMATCH`） | RT-D011-02 |
| `supersedes` 链 | **通过** | `workspace.js:157-164`（必须存在且为具体 id，拒绝 logicalKey）、`:185-198`（首版禁 supersedes；新版必须/自动指向上一版本，否则 `SUPERSEDES_MISMATCH`） | RT-D011-02 |
| 引用固定到具体版本、`logicalKey` 不得当引用 | **不通过（blocker + major）** | 正常路径 `workspace.js:96-100` 对未登记 logicalKey 抛 `UNKNOWN_REFERENCE`；但 `externalIds` 可把 logicalKey / 未来版本 id 洗白（`:69-70`、`:81-87`、`:96`），见 F-01/F-02 | RT-D011-03（正常路径通过）；RT-D011-B1/B2（当前失败） |
| 回放一致性（workspace 层） | **通过（局部）** | 相同输入 + 注入时钟下，`workspace.js:42-51` + `hash.js:55-72` 规范 JSON 键排序、`createdAt` 注入；两次独立运行 artifacts/hashes/SessionEvent `deepEqual`；checkpoint 以具体版本 id 为键且 `verify` 通过；fork 保留原运行（`session.js:203-284`） | RT-D011-04 |
| 回放一致性（端到端不变量 #5/#13） | **未验证（超出本 PR 范围）** | `README.md:38` 明示 `runtime.js` / `replay.js` 尚未实现；`engineVersion`、完整 `replay(runId, checkpointId)` 在本 head 不存在，不能给出不变量 #5/#13 的端到端通过结论 | 待后续 `replay.js` 任务补 RT-REPLAY/RT-CKPT |
| `draft` 单写者（#17，D011 关联修改） | **部分通过（存在缺口）** | 默认配置正常路径 `workspace.js:149-154` 拒绝非 `synthesizer` 写 draft（同 id/新版本均拒）；但多角色 `draftWriters` 配置被接受（F-03）、非授权角色可用其他 type 追加 draft 谱系新版本（F-04） | RT-D011-03/05（默认路径）；RT-D011-B3/B4（当前失败） |

补充核对：

- `artifact_created` 事件与产物一致：`workspace.js:218-233` 事件 `refs` 使用具体版本 id，payload 含 `artifactId/logicalKey/version/hash/supersedes`；RT-D011-03/05 通过。
- 哈希算法标明：`workspace.js:18` `HASH_ALGORITHM = 'fnv1a64'`，哈希为 `fnv1a64:<16 hex>`（`hash.js:9,69-72`）；但元数据不在哈希范围内，见 F-05（minor）。
- 故意失败复现（非通过测试，仅记录实际绕过行为）：`node --input-type=module` 脚本实测 `ws.registerExternalId('art-protocol')` 后 `sourceIds:['art-protocol']` 写入成功、`validateRefs(['art-protocol'])` 返回 `true`；`new Workspace({draftWriters:['synthesizer','reviewer']})` 下 `reviewer` 写入 `art-draft-v1` 成功；`reviewer` 以 `type:'review'` 写入 `art-draft-v2` 且 `latest('art-draft')` 变为 `review`，原 draft v1 仍在。

### 2.2 D010 与 `docs/contracts.md` v0.2.1 核对

| 检查点 | 结论 | 证据 |
|---|---|---|
| 7 阶段固定顺序 | **通过** | `docs/contracts.md:9` 明确 `FRAME → SCOUT → DESIGN → ANALYZE → DRAFT → REVIEW → FINALIZE`；`:24-25` `type Phase` 恰为 7 值（RT-D010-01 解析验证） |
| `HUMAN_GATE` 不另算第 8 阶段 | **通过** | `docs/contracts.md:5,9,26-27` 明确为 `REVIEW` 与 `FINALIZE` 之间的门控等待状态/门控节点，可表达为 step/phase 状态或独立节点；`type GateWaitState = 'HUMAN_GATE'` 不在 `Phase` 中 |
| Artifact/引用/Checkpoint/RunBundle 同步 | **通过** | `docs/contracts.md:55-69`（`id`/`logicalKey`/`version`/`supersedes` 注释）、`:77,80`（Claim 引用具体版本 id）、`:115,126,133`、`:153` `schemaVersion: '0.2.1'`；§3 #1/#2/#5/#7/#11/#12/#13/#17 已改写一致（`:171-187`） |
| 决策留痕 | **通过** | `docs/03-decisions.md:14-15` D010/D011 行存在；`git diff e663ac5..46185f5 -- docs/03-decisions.md` 仅追加 2 行，未改历史 |
| 残留口径（非契约文本缺陷） | **minor** | `docs/product/prd-v1.md:38`、`docs/research/user-test-kit.md:73` 仍写“契约枚举将人工闸门单列为 `HUMAN_GATE`”；`docs/research/yanban-foundation-analysis.md:72` 仍写 `... REVIEW → HUMAN_GATE → FINALIZE`，应按 D010 同步（见 F-06） |
| 契约措辞细微歧义 | **minor** | `docs/contracts.md:11` 把 `evidenceIds` 与 artifact 引用并列说“必须固定到具体版本 id”，而 evidence card 无版本 id；建议改为“Artifact 类引用必须固定到具体版本 id；`evidenceIds` 为 EvidenceCard id”（见 F-07） |

**contracts v0.2.1 会签结论：有条件通过。** 文本符合 D010/D011 裁定，可据此推进 G1；条件为修复并复验 F-01～F-04，随后补齐 F-05/F-07 的文字/校验，并由产品角色完成 F-06。

## 3. 契约不变量影响面

- D011 相关：`contracts.md` §3 #1、#2、#5、#7、#11、#12、#13、#17。
- D010 相关：`contracts.md` §1 通用约定、§2 `Phase`/`GateWaitState`、RunBundle `schemaVersion`。

## 4. 发现清单（blocker / major / minor）

> 以下为**第一轮（head `46185f5`）**发现原文；各条在第二轮 head `f905290` 的关闭状态见 §7.3。

### F-01 · blocker · `logicalKey` 可经 `externalIds` 洗成合法引用（违反 contracts #1 / §1）

- **严重级别**：blocker（D011 核心承诺“所有引用固定到具体版本 id，不得以 logicalKey 代替”在公开 API 正常调用下可复现违反）
- **对应不变量**：`docs/contracts.md:11,171`（#1）
- **位置**：`src/harness/workspace.js:69-70`（构造 `externalIds`）、`:81-87`（`registerExternalId` 只校验非空字符串）、`:96`（`validateRefs` 先看 `#artifacts` 再看 `#externalIds`，未排除 logicalKey）
- **复现输入**：

```js
const ws = new Workspace({ clock: () => '2026-12-16T12:00:00.000Z' });
ws.writeArtifact({ logicalKey: 'art-protocol', type: 'protocol', producedBy: 'methodologist', payload: { a: 1 } });
ws.registerExternalId('art-protocol');
ws.validateRefs(['art-protocol']); // 实际返回 true；期望抛 UNKNOWN_REFERENCE
ws.writeArtifact({ logicalKey: 'art-analysis', type: 'analysis', producedBy: 'analyst', sourceIds: ['art-protocol'], payload: { n: 1 } });
// 实际写入成功，sourceIds === ['art-protocol']；期望拒绝

// 构造参数同样可绕过
const ws2 = new Workspace({ externalIds: ['art-protocol'] });
ws2.writeArtifact({ logicalKey: 'art-protocol', type: 'protocol', producedBy: 'methodologist', payload: {} });
ws2.validateRefs(['art-protocol']); // 实际返回 true；期望拒绝
```

- **期望 vs 实际**：期望任何包含 logicalKey 的引用（无论是否登记为外部 id）被 `UNKNOWN_REFERENCE` 拒绝；实际 `registerExternalId`/`externalIds` 可将其变为可解析引用，与 `README.md:44` 自身说明矛盾。
- **建议补的失败测试**：`tests/redteam/pr7-d011-blockers.redteam.test.js` 的 RT-D011-B1（已在 `test/t-04-pr7-blockers` 提交，当前失败）。
- **修复方向（仅建议，红队不改代码）**：`registerExternalId` 与构造函数拒绝已存在/未来 logicalKey 及 artifact 版本 id 形状的外部 id；`validateRefs` 即使命中 `#externalIds` 也拒绝属于任何谱系 logicalKey 的 id；`writeArtifact` 拒绝与已登记 externalId 冲突的 logicalKey；或为 externalId 设独立命名空间。
- **状态**：open

### F-02 · major · `externalIds` 可预登记未来 artifact 版本 id，使“引用必须存在”失效

- **严重级别**：major（需显式预登记 artifact 版本 id 才触发；与 F-01 同根因，应一并修复）
- **对应不变量**：`docs/contracts.md:11,171-172`（引用必须存在且固定具体版本 id）
- **位置**：`src/harness/workspace.js:69-70,81-87,96`
- **复现输入**：

```js
const ws = new Workspace({ externalIds: ['art-protocol-v1'] });
ws.validateRefs(['art-protocol-v1']); // 当前返回 true；此时产物尚未创建
```

- **期望 vs 实际**：期望 artifact 版本 id 形状的外部 id 被拒绝，或未创建前不得解析；实际放行，随后写入 `art-protocol` 恰好复用同 id（外部引用与真实产物版本同名）。
- **建议补的失败测试**：`RT-D011-B2`（已提交，当前失败）。
- **状态**：open

### F-03 · major · `draftWriters` 允许多角色配置，违反“单一授权角色”

- **严重级别**：major（需调用方显式配置多角色，默认配置安全；仍违反 #17 文字与 `README.md:45` “单一授权角色”）
- **对应不变量**：`docs/contracts.md:187`（#17）
- **位置**：`src/harness/workspace.js:66-68`（仅校验非空数组，未限制长度=1）、`:76`、`:149-154`
- **复现输入**：

```js
const ws = new Workspace({ clock: () => '2026-12-16T12:00:00.000Z', draftWriters: ['synthesizer', 'reviewer'] });
ws.writeArtifact({ logicalKey: 'art-draft', type: 'draft', producedBy: 'reviewer', payload: { markdown: '# x' } });
// 实际成功：id='art-draft-v1', producedBy='reviewer'；期望构造即抛 INVALID_CONFIG 或写入抛 SINGLE_WRITER_VIOLATION
```

- **期望 vs 实际**：期望 `draftWriters` 仅接受恰好 1 个角色；实际任意非空角色数组通过，`reviewer` 可写 draft。
- **建议补的失败测试**：`RT-D011-B3`（已提交，当前失败）。
- **状态**：open

### F-04 · major · 非授权角色可用不同 `type` 给 draft 谱系追加新版本，绕过单写者

- **严重级别**：major（需跨 type 写入；原 draft v1 记录与 payload 未被原地改写，但 draft 谱系 `latest` 被非授权角色接管，违反 #17 “任何新版本仍须受单写者约束”）
- **对应不变量**：`docs/contracts.md:187`（#17）；关联 #1 谱系一致性
- **位置**：`src/harness/workspace.js:149`（仅当新写入 `type === 'draft'` 时才检查单写者）、`:171-198`（同一 `logicalKey` 跨版本未校验 `type` 一致）
- **复现输入**：

```js
const ws = new Workspace({ clock: () => '2026-12-16T12:00:00.000Z' });
ws.writeArtifact({ logicalKey: 'art-draft', type: 'draft', producedBy: 'synthesizer', payload: { markdown: '# 初稿' } });
ws.writeArtifact({ logicalKey: 'art-draft', type: 'review', producedBy: 'reviewer', payload: { markdown: '# reviewer 接管' } });
// 实际成功：art-draft-v2, type='review', supersedes='art-draft-v1'；latest('art-draft') 变为 review 版本
// 期望拒绝（SINGLE_WRITER_VIOLATION / TYPE_MISMATCH / INVALID_ARTIFACT）
```

- **期望 vs 实际**：期望 draft 谱系只能由授权的单一草稿写者产生新版本，或禁止同一 logicalKey 变更 type；实际 `reviewer` 可借 `type:'review'` 追加 `art-draft-v2` 并接管 `latest('art-draft')`。
- **建议补的失败测试**：`RT-D011-B4`（已提交，当前失败）。
- **附带观察（非缺陷结论）**：普通谱系同样允许跨 type 版本（如 `protocol` → `analysis`），契约未明文禁止；建议工程在修复时明确“同一 logicalKey 的 type 是否不可变”，若允许需写明理由并补测试。
- **状态**：open

### F-05 · minor · `hash`/`verifyHash` 不覆盖 `logicalKey`/`supersedes`/`id`，无法独立检测元数据篡改

- **严重级别**：minor（`README.md:43` 已明示哈希字段范围，属文档化设计；当前 workspace 内部 `deepFreeze` 不可改，风险主要在后续导出/导入/回放反序列化）
- **位置**：`src/harness/workspace.js:42-51`、`:283-291`；`README.md:43`
- **复现输入**：将 `art-x-v2` 深拷贝后改 `supersedes=null`、`logicalKey='evil'`、`id='evil-v1'`，`workspace.verifyHash(copy)` 仍返回 `true`（哈希不变）。
- **期望 vs 实际**：契约 #5/#7/#13 要求回放/事件一致性比较 `logicalKey/version/id/supersedes/payload/hash`；若后续导入/回放只调用 `verifyHash` 将漏检元数据篡改。当前无导入模块，故不判 blocker。
- **建议**：后续 `replay.js`/RunBundle 校验器除 `verifyHash` 外逐字段比对事件与产物；或在 `computeArtifactHash` 纳入 `logicalKey/type/version/supersedes`（需同步契约/单测与决策记录）；补独立失败测试。
- **状态**：open（minor，不阻断本 PR 文本会签）

### F-06 · minor · D010 残留口径不在 contracts.md，但产品/研究文档仍写旧口径

- **严重级别**：minor（不影响 `docs/contracts.md` v0.2.1 本身；属产品/研究角色目录，非 PR #7 修改文件）
- **位置**：`docs/product/prd-v1.md:38`、`docs/research/user-test-kit.md:73`、`docs/research/yanban-foundation-analysis.md:72`
- **复现输入**：`grep -n "HUMAN_GATE" docs/product/prd-v1.md docs/research/user-test-kit.md docs/research/yanban-foundation-analysis.md`
- **期望 vs 实际**：期望统一为“7 阶段；HUMAN_GATE 是 REVIEW 与 FINALIZE 之间的门控等待状态/节点，不另算第 8 阶段”；实际前两处仍称“契约枚举单列 HUMAN_GATE”，研究笔记保留旧 8 段箭头。
- **建议**：产品与用户研究按 D010 同步；研究笔记可加“已被 D010 取代”标注（不改历史结论）。
- **状态**：open（非 PR #7 阻断项）

### F-07 · minor · contracts §1 将 `evidenceIds` 与 artifact 引用并称“具体版本 id”措辞不清

- **严重级别**：minor（文本歧义，易让实现把 EvidenceCard 也强加版本 id）
- **位置**：`docs/contracts.md:11`
- **复现输入**：阅读 §1 第三条：“所有引用（`sourceIds`、`evidenceIds`、`artifactIds`、事件 `refs`、`ContextRefs`、`numberRefs.sourceArtifactId`、`supersedes` 等）必须固定到具体版本 `id`”。
- **期望 vs 实际**：期望区分“Artifact 引用必须固定到具体版本 id；`evidenceIds` 指向 EvidenceCard id（无版本）”；实际并列表述可能误导。
- **建议**：会签后二次修订时澄清一句（不改 D011 语义）；不阻断会签。
- **状态**：open（minor）

## 5. 红队结论与下一步

1. **PR #7 复验结论：不通过（head `46185f5`）**。必须先修复 F-01（blocker）及 F-02/F-03/F-04（major）；`test/t-04-pr7-blockers` 的 RT-D011-B1～B4 应作为验收失败测试由工程最小修复后转绿，再交红队复验。
2. **contracts v0.2.1 会签结论：有条件通过**（见 §0/§2.2）；条件满足且复验通过后，红队更新本报告与 `docs/qa/g1-redteam-plan.md` 中 #1/#17 状态。
3. **未验证范围**：端到端 `replay()`/`runtime.js`/`EngineVersion` 尚不存在（README:38），不变量 #5/#13 的端到端确定性待后续任务验证；Chrome/CDP 验收仍为“未执行”。
4. **交付分支**：
   - `test/t-04-pr7-reverify`（`fbeeaaf`）：本报告 + 7 条独立通过反例。
   - `test/t-04-pr7-blockers`（`451cad7`）：4 条先红反例（当前 0 pass / 4 fail）。
   - 两分支均在 PR #7 `46185f5` 之上，未修改产品代码、未修改 `tests/unit/`、未修改 PR #7 分支。

## 6. 签核

| 角色 | 对象 | 结论 | 日期 | 证据 |
|---|---|---|---|---|
| 红队与质量 | PR #7 head `46185f5` | **不通过**（1 blocker、3 major、3 minor；历史） | 2026-12-16 | 本报告 §1、§4；分支 `test/t-04-pr7-reverify`、`test/t-04-pr7-blockers` |
| 红队与质量 | `docs/contracts.md` v0.2.1 | **有条件通过**（历史） | 2026-12-16 | 本报告 §2.2；RT-D010-01、RT-D011-06 |
| 红队与质量 | **PR #7 head `f905290`** | **可合并**（F-01～F-05、F-07 已关闭；新发现 0） | 2026-12-16 | 本报告 §7；分支 `test/t-04-pr7-reverify2` |
| 红队与质量 | **`docs/contracts.md` v0.2.1** | **通过**（D010/D011 文本与实现一致） | 2026-12-16 | 本报告 §7；RT-D010-01、RT-D011-06、RT-D011-R2-06 |

## 7. 第二轮复验详情（head `f905290`）

### 7.1 取件、变更范围与基线

```text
$ sha256sum /trae/shared/agv2_328879f0199959dbf791abb40d39d5991be95326/t-03/t-03-pr7-fix2.bundle
ea1af0c40d9af48ce20094d9d47eeff9df3b98aa2587a5b677182d0b77ae87db  .../t-03-pr7-fix2.bundle   # 与交接值一致

$ git bundle list-heads .../t-03-pr7-fix2.bundle
f9052906a75783c66d05c4af578176bbb8255e6f refs/heads/trae/agent-477876dd60408095
e663ac563f9ea292d519d05c7cf88990ab47752d refs/heads/main

$ git log --oneline 46185f5..f905290
f905290 fix(harness): close PR #7 redteam findings F-01..F-05/F-07 (T-03)

$ git diff --stat 46185f5..f905290
 README.md                                    |  8 +--
 docs/contracts.md                            |  6 +--
 src/harness/workspace.js                     | 77 ++++++++++++++++++++++-------
 tests/unit/harness-session-workspace.test.js | 73 +++++++++++++++++++++++++-
 4 files changed, 138 insertions(+), 26 deletions(-)
```

> 范围核对：修复轮 2 仅改 `workspace.js`、`contracts.md`、`README.md`、`tests/unit/harness-session-workspace.test.js`；未提交 `tests/redteam/` 或红队 `docs/qa/` 到 PR 分支；`tests/unit` 改动为新增/收紧断言（含 hash 覆盖元数据的语义变化），未删除或弱化既有不变量测试。

独立基线（全新 `git archive f905290` 空目录，未加红队测试）：

```text
$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..64
# tests 64
# pass 64
# fail 0

$ node scripts/check.mjs
{ "ok": true, "filesScanned": 50, "privacyFindings": 0, "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] }, "problems": [] }

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 50, "findings": [] }
```

### 7.2 上一轮反例重跑与本轮新增边界测试

红队分支 `test/t-04-pr7-reverify2` 基于 `f905290`，应用上一轮红队 patch（`t-04-pr7-reverify.patch` + `t-04-pr7-blockers.patch`，共 11 条：RT-D011-B1～B4、RT-D011-01～05、RT-D010-01、RT-D011-06），并新增本轮边界反例 `tests/redteam/pr7-r2-boundaries.redteam.test.js`（RT-D011-R2-01～07）。**未修改产品代码、未修改 `tests/unit/`、未向 PR 分支提交 `tests/redteam/`。**

```text
$ node --test tests/redteam/pr7-d011-blockers.redteam.test.js tests/redteam/pr7-d011-workspace.redteam.test.js tests/redteam/pr7-contracts-d010.redteam.test.js
1..11
# tests 11
# pass 11      # 上轮 4 条 blocker 反例 RT-D011-B1～B4 已全部转绿；7 条独立测试保持通过
# fail 0

$ node --test tests/redteam/pr7-r2-boundaries.redteam.test.js
1..7
# tests 7      # RT-D011-R2-01～07 全部通过
# pass 7
# fail 0

$ node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"
1..82
# tests 82
# suites 0
# pass 82
# fail 0
# cancelled 0
# skipped 0
# todo 0

$ node scripts/check.mjs
{
  "ok": true,
  "filesScanned": 55,
  "privacyFindings": 0,
  "dataSource": { "ok": true, "manifest": "public-samples/uci-student-performance.source.json", "filesVerified": 3, "problems": [] },
  "problems": []
}

$ node scripts/privacy_scan.mjs
{ "ok": true, "filesScanned": 55, "findings": [] }
```

### 7.3 逐项关闭状态（第一轮发现 → 第二轮证据）

| 发现 | 上轮级别 | 本轮结论 | 证据（文件/行号 + 新头行为） | 复验测试 |
|---|---|---|---|---|
| F-01 logicalKey 经 externalId 洗成引用 | blocker | **已关闭** | `src/harness/workspace.js:21,43-49` 定义 `art-` 前缀与 `-v<N>` 形状保留；`:94` 构造过滤；`:99-111` `registerExternalId` 抛 `INVALID_EXTERNAL_ID`；`:114-131` `validateRefs` 对 logicalKey/产物形状一律拒绝；`:157-159` logicalKey 与已登记 externalId 冲突拒绝。`registerExternalId('art-protocol')` → `INVALID_EXTERNAL_ID`；`validateRefs(['art-protocol'])` → `UNKNOWN_REFERENCE` | RT-D011-B1 转绿；RT-D011-R2-02/03 通过 |
| F-02 externalIds 预登记未来版本 id | major | **已关闭** | `workspace.js:43-49`（`foo-v1`/`ev-001-v1` 等版本形状判为 Artifact 形状）、`:94` 构造忽略、`:114-131` 引用拒绝；`validateRefs(['art-protocol-v1'])` 在未创建时抛 `UNKNOWN_REFERENCE`，创建后仅具体版本 id 通过 | RT-D011-B2 转绿；RT-D011-R2-04 通过 |
| F-03 `draftWriters` 允许多角色 | major | **已关闭** | `workspace.js:82-83` 要求 `length === 1` 且非空字符串，否则 `INVALID_CONFIG`；多角色/重复/空数组/空串/非字符串均拒绝 | RT-D011-B3 转绿；RT-D011-R2-05 通过 |
| F-04 非授权角色跨 type 接管 draft 谱系 | major | **已关闭** | `workspace.js:184-190`（`lineageIsDraft` 覆盖既有 draft 谱系与本次 draft，非授权写者一律 `SINGLE_WRITER_VIOLATION`）、`:191-197`（同一 logicalKey 的 `type` 不可变更，否则 `TYPE_MISMATCH`） | RT-D011-B4 转绿；RT-D011-R2-05 通过 |
| F-05 哈希/verifyHash 不覆盖元数据 | minor | **已关闭** | `workspace.js:55-70` `computeArtifactHash` 覆盖 `id/logicalKey/type/version/supersedes/producedBy/toolIds/sourceIds/payload`（不含 `createdAt`）；`:324+` `verifyHash`；`docs/contracts.md:66`、`README.md:43` 同步说明 | RT-D011-R2-06 通过（篡改 id/logicalKey/supersedes/type/version/producedBy/sourceIds/payload 均返回 false） |
| F-07 contracts §1 `evidenceIds` 措辞歧义 | minor | **已关闭** | `docs/contracts.md:11` 区分 Artifact 类引用与 `evidenceIds`（指向 `EvidenceCard.id`，无版本、不得强加版本 id）；`:76` 同步注释 | RT-D011-06 通过；RT-D010-01 保持通过 |
| F-06 D010 残留文案（产品/研究文档） | minor | **不计入 PR #7（由产品分支处理）** | 本轮未改 `docs/product/prd-v1.md:38`、`docs/research/user-test-kit.md:73`、`docs/research/yanban-foundation-analysis.md:72`；核实 `docs/contracts.md` v0.2.1 自身符合 D010（`:5,9,25-27`） | RT-D010-01 通过（仅核对 contracts） |

### 7.4 新绕过检查与 `externalIds` 边界（F-01/F-02 修复后）

| 检查点 | 结论 | 实际行为/证据 | 测试 |
|---|---|---|---|
| 合规非 Artifact 外部 id 仍可用 | 通过（边界保留） | `ev-001`、`clm-003`、`fnd-002`、`gate-01`、`run-001`、`ds-uci-student-math`、`ev_001`、`article-1`、`dataset-1` 可 `registerExternalId` 或构造登记，并可用于 `sourceIds`；`article-1`（非 `art-` 前缀）放行 | RT-D011-R2-01 |
| Artifact 命名空间/版本形状被拒 | 通过 | `art-protocol`、`art-protocol-v2`、`art-1`、`foo-v1`、`ev-001-v1`、`Art-1`、`bad id`、空串：`registerExternalId` 抛 `INVALID_EXTERNAL_ID`；构造参数不合规项被忽略，`validateRefs` 仍拒；已存在的具体版本 id 可引用 | RT-D011-R2-02 |
| logicalKey ↔ externalId 双向冲突 | 通过 | 先登记 `ev-001` 再写 `logicalKey='ev-001'` → `INVALID_ARTIFACT`；先写 `logicalKey='protocol'` 再 `registerExternalId('protocol')` → `INVALID_EXTERNAL_ID`，且 `validateRefs(['protocol'])` → `UNKNOWN_REFERENCE` | RT-D011-R2-03 |
| 未来版本/自引用/跨 Workspace/错误 supersedes | 通过 | 未创建 `art-protocol-v1` → `UNKNOWN_REFERENCE`；自引用 `art-self-v1` → `UNKNOWN_REFERENCE`；跨 Workspace 产物 id → `UNKNOWN_REFERENCE`；`supersedes` 用 logicalKey 或不存在 id → 拒绝；显式 id 不匹配 → `ID_MISMATCH`；同 id 覆盖 → `OVERWRITE_FORBIDDEN` | RT-D011-R2-04、RT-D011-01/02 |
| draft 单写者与 type 不可变全路径 | 通过 | 多角色/空/非字符串 `draftWriters` → `INVALID_CONFIG`；Reviewer 同 type/跨 type 向 draft 谱系追加均 `SINGLE_WRITER_VIOLATION`；Synthesizer 跨 type → `TYPE_MISMATCH`；普通谱系 `protocol→analysis`、`protocol→draft` 均 `TYPE_MISMATCH`；新 draft 由非授权角色写拒绝 | RT-D011-R2-05、RT-D011-03/05 |
| 哈希覆盖元数据且不破坏回放 | 通过 | 篡改 `id/logicalKey/supersedes/type/version/producedBy/sourceIds/payload` 的 `verifyHash` 全为 `false`；两次运行 artifacts/hashes/events/checkpoint 仍 `deepEqual`，checkpoint `verify` 通过，id/supersedes 链正确 | RT-D011-R2-06/07、RT-D011-04 |
| 其它边界观察（非缺陷） | 记录 | ① 构造参数 `externalIds` 对不合规项静默忽略而非抛 `INVALID_CONFIG`（`README.md:44` 已明示，引用校验仍 fail-closed，不构成绕过；后续可考虑显式报错便于排错）。② `createdAt` 仍不参与哈希（`README.md:43` 明示）；后续实现 RunBundle 导入/`replay()` 校验器时应按契约 #5/#7/#13 比较事件与产物字段，不能只依赖 `verifyHash`。③ 外部 id 若以 `-v<数字>` 结尾（如 `ev-001-v1`）会被当作 Artifact 版本形状拒绝，属已文档化边界，接受。 | — |

**第二轮新发现**：blocker 0 项、major 0 项、minor 0 项。（以上 3 条为不影响合并的观察记录，不作为缺陷计数。）

### 7.5 第二轮结论

- **PR #7（head `f9052906a75783c66d05c4af578176bbb8255e6f`）：可合并。** F-01（blocker）、F-02～F-04（major）、F-05/F-07（minor）均已按要求修复并由独立反例复验关闭；未发现新的引用/谱系/单写者/哈希绕过；合规非 Artifact `externalIds` 边界保留。F-06 由产品分支按 D010 处理，不计入 PR #7。
- **`docs/contracts.md` v0.2.1 会签：通过。** D010 的 7 阶段与 HUMAN_GATE 门控等待状态定位、D011 的不可变版本/引用固定/单写者/哈希语义在文本与当前实现一致。
- **交付**：更新后的本报告与红队测试（上一轮 11 条 + 本轮 7 条边界反例）提交在红队分支 `test/t-04-pr7-reverify2`（基于 `f905290`），未修改产品代码、未修改 `tests/unit/`、未向 PR 分支提交 `tests/redteam/`；patch 与 bundle 导出至 `/trae/shared/agv2_7f86498a10df9fa98454d0b127bea6a57118786c/t-04/`。
