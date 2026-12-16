# 最终演示证据卡落成说明（T-08 · 2026-12-16）

> 版本：v1.0 · 2026-12-16 · 负责：产品与用户研究（T-08）  
> 交付物：`public-samples/evidence-cards.source.json`（来源/审计清单）与 `src/data/evidence/cards.json`（运行时读取，供 T-06 接入）。  
> 口径依据：`docs/02-evidence-protocol.md`、`docs/contracts.md`（EvidenceCard 契约、不变量 6/10）、`docs/qa/data-provenance-checklist.md`、`docs/research/evidence-card-sources-20261216.md`。  
> **本轮不联网**，只使用仓库已有来源与已校验材料；不伪造文献、作者、期刊、DOI 或原文片段。**证据卡本身已落成，但 G1 产品链路未实现、真人测试仍为 0/0，UI/导出口径验证状态仍为“未验证”。**

## 1. 结论先行

- 最终证据卡 **5 条**：`real_public` 3 条（`ev-001`–`ev-003`，均来自已校验的 UCI Student Performance 数据集/数据字典，**1 个真实公开来源**）+ `demo_corpus` 2 条（`ev-004`–`ev-005`，合成演示语料，明标非真实文献）。
- 每条卡片均含任务要求字段：`id` / `title` / `authors` / `year` / `source` / `quote` / `category`（`real_public | demo_corpus`）/ `relevance` / `limitations` / `license` / `retrievedAt` / `sourceHash`；另附 `url`、`sourceHashAlgorithm`、`sourceHashTarget`、`sourceLocator`、`quoteType`、`checkedBy`、`checkedAt`，以及真实卡的 `licenseUrl` / `licenseSpdx` / `redistributable`。
- **未能核验真实候选的处理**：CAND-02（Cortez & Silva 2008 论文）、CAND-03（OECD PISA 2022 Volume I）、CAND-04（EEF Parental engagement）在本轮离线条件下拿不到可定位的原文片段，也没有完成许可/条款与页面快照核对。按候选文档 §3.4 与任务要求**不编造引文、不升级为 `real_public`**，暂不收录；待后续联网核验来源、许可、引文与快照哈希后另行 PR。它们**不是**“已内置真实证据卡”。

## 2. 卡片清单（运行时与本文件一致）

| id | category | relevance | 标题 | 引文定位 / 哈希依据 | 许可 |
|---|---|---|---|---|---|
| `ev-001` | `real_public` | high | UCI Student Performance 数据集：数学与葡萄牙语课程学生记录 | `src/data/uci-student-performance/student.txt` 第 1 行；文件 SHA-256 `f8d3e734…62c1` | CC BY 4.0（署名：Cortez, P. (2008). Student Performance [Dataset]. UCI MLR. https://doi.org/10.24432/C5TG7T） |
| `ev-002` | `real_public` | medium | UCI 数据字典：每周学习时间（studytime）编码 | `student.txt` 第 15 行；同上文件哈希 | 同上 |
| `ev-003` | `real_public` | high | UCI 数据字典：G3 最终成绩（0–20 分制，输出目标） | `student.txt` 第 36 行；同上文件哈希 | 同上 |
| `ev-004` | `demo_corpus` | weak | 【演示语料·非真实文献】学习时间与数学成绩示例摘录（合成） | `quote` 字段 UTF-8 文本 SHA-256 `f0131a65…0f44` | 项目内合成演示语料（非公开文献；不得作为真实文献引用） |
| `ev-005` | `demo_corpus` | background | 【演示语料·非真实文献】家庭支持与数学学习示例摘录（合成） | `quote` 字段 UTF-8 文本 SHA-256 `d2b15888…9346` | 同上 |

- 真实卡来源元数据（作者/年份/数据集标题/DOI/许可/数据副本哈希）沿用已校验的 `public-samples/uci-student-performance.source.json`（T-05，CC BY 4.0，`student.txt` 为随数据集归档的原始说明文件，已提交并由离线命令复算哈希）。
- 真实卡引文均为 `student.txt` 原文逐字片段，`sourceLocator` 给出准确行号；`quoteType: "verbatim"`。
- 演示卡不编造期刊、DOI、真实作者；`authors` 为“演示语料（非真实作者）”，`year` 为 `—`，`quoteType: "synthetic"`，标题与 `quote` 正文均明示“演示语料/合成文本、非真实论文”。`sourceHash` 为 `quote` 字段 UTF-8 文本的 SHA-256，便于冻结与核对。
- 演示卡的 `category` 为 `demo_corpus`，按契约不变量 6 不得支撑“文献事实”的 `supported` 结论（最多 `weak` / `needs_evidence`，除非 `human:` actor 带非空理由显式 override 并留痕）。

## 3. 候选处置（对照 `evidence-card-sources-20261216.md`）

| 候选 | 处置 | 卡片 | 原因 |
|---|---|---|---|
| CAND-01 | 升级 | `ev-001`–`ev-003` | 数据集已下载校验并提交副本（CC BY 4.0；来源/哈希/行列数已由 `scripts/fetch_data.mjs verify` 复算）；数据字典可逐字引用并定位 |
| CAND-02 | 暂不收录 | — | 本轮不联网，仅有 UCI 页面记录的书目元数据；未取得论文全文/可定位原文片段与引用条款，按 §3.4 不补造引文 |
| CAND-03 | 暂不收录 | — | 未取得可引用原文片段、页码/章节与 OECD 使用条款核对记录；不补造引文 |
| CAND-04 | 暂不收录 | — | 未保存页面快照与 SHA-256，未完成 EEF 使用条款与页面数值上下文核对；不补造引文 |
| CAND-05 | 升级为演示卡 | `ev-004` | 合成语料，明确 `demo_corpus`，用于类别门控与 weak/needs_evidence |
| CAND-06 | 升级为演示卡 | `ev-005` | 合成语料，明确 `demo_corpus`，用于仅背景/弱相关与“待补充” |

> 因真实公开来源仅 1 个已校验来源（UCI），本批 `real_public` 卡数为 3 条、`verifiedRealPublicSources` 记为 1，不把同一来源拆成“多个来源”宣传。若后续联网补齐 CAND-02/03/04 的可核对引文与许可，可在不破坏现有 id 的前提下新增卡片并另开 PR。

## 4. 字段与 T-06 接入约定

- `src/data/evidence/cards.json` 顶层为对象：`{ schemaVersion: "0.1", generatedAt, sourceManifest, task, cards: EvidenceCard[] }`；运行时读取 `cards` 数组即可。
- 卡片字段与 `docs/contracts.md` v0.2.1 的 `EvidenceCard` 对齐并做了向后兼容扩展：
  - 契约字段：`id`（`ev-NNN` 外部 id，非 Artifact 版本 id）、`title`、`authors`、`year`、`source`、`quote`、`category`、`relevance`、`limitations`、`retrievedAt`、`sourceHash`；`authors`/`year` 为字符串，`year` 演示卡用 `—`。
  - 扩展字段：`url`（演示卡为 `null`）、`license`（字符串，含名称/链接/署名或演示语料声明）、真实卡另有 `licenseUrl` / `licenseSpdx` / `redistributable`、`sourceHashAlgorithm: "sha-256"`、`sourceHashTarget`、`sourceLocator`、`quoteType`（`verbatim | synthetic`）、`checkedBy`、`checkedAt`。
- 接入要求（供 T-06 / 红队）：
  1. `id` 必须原样作为 `Claim.evidenceIds` 的外部 id 使用（`ev-001` 等；不得加 `-v1` 版本后缀）。
  2. `demo_corpus` 卡在 `evidence_set`、UI 证据卡、审稿发现与导出中必须显示“演示语料/非真实文献”类别标签；不得用于生成 `supported` 文献事实结论。
  3. 导出 `RunBundle` 时每张内置证据卡须保留 `source`、`category`、`sourceHash` 与 `limitations`；缺失不得导出为 final dossier（不变量 10）。
  4. `public-samples/evidence-cards.source.json` 与 `src/data/evidence/cards.json` 的 `cards` 必须保持一致（同一 id 字段值一致）；更新任一卡片需同步两处并重跑下方校验。

## 5. 实际校验（可复算）

在仓库根目录执行（Node 内置模块，无外网）：

```bash
node -e '
const fs=require("fs"),crypto=require("crypto"),assert=require("assert");
const src=JSON.parse(fs.readFileSync("public-samples/evidence-cards.source.json","utf8"));
const run=JSON.parse(fs.readFileSync("src/data/evidence/cards.json","utf8"));
assert.deepEqual(run.cards,src.cards);
const required=["id","title","authors","year","source","quote","category","relevance","limitations","license","retrievedAt","sourceHash"];
const seen=new Set();
for(const c of src.cards){
  for(const k of required) assert.ok(c[k]!==undefined&&c[k]!=="",`${c.id} missing ${k}`);
  assert.ok(["real_public","demo_corpus"].includes(c.category));
  assert.ok(["high","medium","background","weak"].includes(c.relevance));
  assert.ok(!seen.has(c.id)); seen.add(c.id);
  const h=crypto.createHash("sha256");
  if(c.sourceHashTarget==="quote") h.update(c.quote,"utf8");
  else h.update(fs.readFileSync(c.sourceHashTarget));
  assert.equal(h.digest("hex"),c.sourceHash,`${c.id} sourceHash`);
  if(c.category==="real_public"){
    const text=fs.readFileSync(c.sourceHashTarget,"utf8");
    assert.ok(text.includes(c.quote),`${c.id} quote not found in source file`);
  }
}
console.log(JSON.stringify({ok:true,cards:src.cards.length,real_public:src.cards.filter(c=>c.category==="real_public").length,demo_corpus:src.cards.filter(c=>c.category==="demo_corpus").length}));
'
```

- 实际输出：`{"ok":true,"cards":5,"real_public":3,"demo_corpus":2}`。
- 仓库门禁（2026-12-16 实际运行）：`node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"` → `tests 82 / pass 82 / fail 0`；`node scripts/check.mjs` → `{"ok":true,"filesScanned":62,"privacyFindings":0,"dataSource":{"ok":true,"filesVerified":3,"problems":[]},"problems":[]}`；`node scripts/privacy_scan.mjs` → `{"ok":true,"filesScanned":62,"findings":[]}`。
- 说明：测试全绿只证明仓库既有断言通过，不等于 T-06 接入完成、P0 验收通过或用户可用。

## 6. 未解决风险与后续

1. **真实公开来源数量有限**：本轮离线只有 UCI 数据集 1 个已校验来源；CAND-02/03/04 未收录。若希望演示里有多来源真实背景卡，需负责人授权联网复核并另行提交来源快照、许可、引文定位与哈希。
2. **引文内容以数据字典为主**：`ev-001`–`ev-003` 支撑数据来源/变量定义/成绩口径与局限；不支撑“学习时间与成绩因果关系”等文献事实——此类主张只能标弱/待补充，不能拿演示卡 `ev-004`/`ev-005` 冒充真实文献。
3. **T-06 尚未接入**：运行时读取、证据检索、`Claim.evidenceIds` 引用与 UI/导出口径均未实现与验收；本文件与两张 JSON 只代表语料/来源落成，不代表 P0-2/P0-7 已通过。
4. **真人测试仍为 0/0**：5 秒/60 秒记录为 0/0，未执行；不得用团队自检或推测代替。
