// T-103C 独立红队复验：Agent 详情 + Leader–Partner 协作面板（真实 Chrome/CDP，只读 release/study-agent-harness.html）。
// 只读仓库规格/源码/产物；运行证据写入 --out（默认 private/t103c）；不改产品代码/src/web/site/release。
// 覆盖：
//  1) 静态/契约：legacy 字节、gzip 硬上限未上调、共享 UI 锁定哈希、T-95 文案映射冲突、#draftCard 选择器、构建脚本范围、字符图标等；
//  2) 真实 Chrome 四视口（1440×900 / 1024×768 / 768×1024 / 320×640）× 状态 idle/running/waiting/done/failed(注入)/degraded：
//     侧栏 6 真控件（role=list/roving/方向键/Home/End/Enter/Space/aria-expanded/controls/current/重绘焦点）、
//     Agent 详情真实数据与空态、协作面板 7 节点/时间线/降级/回焦/焦点陷阱/单弹层、无假消息/时间戳/进度、
//     无横向溢出、无英文枚举、v3 计算样式、对比度、触控 ≥40、reduced-motion、0 storage/0 外链/0 console error；
//  3) 渐进披露入口、工作台四页签、导出弹层、T-90/T-92 回归；
//  4) 门禁复跑：Node、selftest、cloud smoke、g3 25、t30a、t30b、perf、t102 visual 96、t103_audit 34、t103b_audit 83。
// 用法：node tests/redteam/t103c-agent-collab.mjs [--out private/t103c] [--sections all|static,ui,gates] [--strict-p2]
// 退出码：存在 P0/P1 检查失败 → 1；--strict-p2 时 P2 失败也 → 1；否则 0。not-run 不计失败。
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

let outDir = join(root, 'private/t103c');
let sections = ['static', 'ui', 'gates'];
let strictP2 = false;
for (let i = 2; i < process.argv.length; i += 1) {
  const a = process.argv[i];
  if (a === '--out') outDir = resolve(process.argv[++i]);
  else if (a === '--sections') {
    const v = String(process.argv[++i] || 'all');
    sections = v === 'all' ? ['static', 'ui', 'gates'] : v.split(',').map((x) => x.trim()).filter(Boolean);
  } else if (a === '--strict-p2') strictP2 = true;
}
const has = (s) => sections.includes(s);
const shotsDir = join(outDir, 'shots');
const reportsDir = join(outDir, 'reports');
mkdirSync(shotsDir, { recursive: true });
mkdirSync(reportsDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const short = (h) => (h ? h.slice(0, 8) + '…' + h.slice(-4) : '');
const readText = (rel) => readFileSync(join(root, rel), 'utf8');
const fileSha = (rel) => sha256(readFileSync(join(root, rel)));
const fileSize = (rel) => statSync(join(root, rel)).size;

function findChrome() {
  const cands = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return cands.find((p) => existsSync(p)) || '';
}
const chrome = findChrome();

// ---------- 检查/发现记录 ----------
const checks = [];
const FINDINGS = {
  'T103C-01': {
    severity: 'P1', title: '协作面板接力图在 1024/768 严重挤压并横向溢出，1440 交接产物 ID 全部省略',
    file: 'src/ui/harness.css:103,105,107-109,120-123；src/ui/harness.js:4295-4317',
    expected: '协作图节点可读（设计 §3.3：920 宽每节点约 140px；AC-10 无关键文字裁切/溢出）；1024/768 下节点/按钮/产物 ID 不横向溢出、不逐字折行，「查看详情」单行；交接产物 ID 可读（不截断或至少不全部省略）',
    actual: '1024/768 面板宽 720：5 个 Partner 节点被 4 个固定 72px 箭头挤到 73px 宽、高 462px；Methodologist 节点 scrollWidth 89 > clientWidth 71 横向溢出；「查看详情」按钮折成 2 行（高 41px）；art-* 产物按钮折成 4–6 行（高 40–84px）；1440 节点宽 113px，5 个交接箭头标签 scrollWidth 86–144 > clientWidth 72，全部省略为 art-miss…/art-evid… 等',
    repro: '真实 Chrome 打开 release/study-agent-harness.html（1024×768 或 768×1024）→ 侧栏点「协作」→ 运行内置演示到「等待人工」→ 观察 Partner 接力链；或运行 t103c-agent-collab.mjs --sections ui，看 <vp>-waiting-collab.png',
    test: '新增 Chrome 断言：面板宽 720 时每个 .t103b-node 宽 ≥110 且 scrollWidth<=clientWidth+1，.t103b-node-acts .t103b-act 高 ≤40 且单行；箭头 .t103b-arrow-label 在 ≥768 不截断（或改用换行/纵向布局）'
  },
  'T103C-02': {
    severity: 'P1', title: 'T-95 文案归一化改写 T-103B 新面板，出现「等待人工 · 等待人工： 3 项阻断」重复措辞',
    file: 'src/ui/harness.js:3443,3445,3490-3534,3559,3566；src/ui/harness.js:4203；src/ui/harness.js:4651',
    expected: '设计 §1.5/§2.4/I-04：Conductor 等待人工任务显示「等待人工闸门 · 等待你处理 3 项阻断」，不出现重复「等待人工 · 等待人工：」；侧栏 aria-label 同口径',
    actual: 'roleTask() 生成「等待人工闸门 · 等待你处理 3 项阻断」，但 T-95 MutationObserver 对 document.body 全量执行 t95Apply（未排除 #agentDetail/#collabPanel），把「等待人工闸门」→「等待人工」、「等待你处理」→「等待人工：」，实际可见为「等待人工 · 等待人工： 3 项阻断」（Conductor 详情当前任务、协作面板 Leader 节点任务；侧栏 aria-label 为「…详情：等待人工 · 等待人工：阻断项」）',
    repro: '打开离线 release → 运行内置演示到「等待人工」→ 打开协调编排 Conductor 详情或协作面板 → 读当前任务/Leader 节点文案；运行脚本看 -waiting-detail-conductor-*.png 与 -waiting-collab-*.png',
    test: '在 t95Apply 中排除 #agentDetail/#collabPanel（或 t103b 文案不经 T95 映射），断言 Conductor 详情/Leader 节点任务 ===「等待人工闸门 · 等待你处理 3 项阻断」且不含 /等待人工\\s*·\\s*等待人工/'
  },
  'T103C-03': {
    severity: 'P1', title: 'Synthesizer 详情读不到真实主张列表与草稿版本（选择器 #draftCard 不存在）',
    file: 'src/ui/harness.js:4159-4162,4225-4226,4434-4436；src/ui/app.js:1101-1119',
    expected: '设计 §2.1(5)/§2.3/AC-05：Synthesizer 详情显示「主张 12 · 第 1/2 版」+ 前 3 条真实主张摘要（clm-001…，含核验状态词）+「查看全部主张」；DOM 中 #stream 已有 12 条 [data-claim] 真实主张',
    actual: 'app.js 的草稿卡是 <article class="msg" data-card="draft">（无 id="draftCard"），而 harness.js readClaims()/readModel() 查询 #draftCard .claims/.card-lead → 返回 0/null；等待/完成态详情只显示「主张 12」+ 空 <ul>，无主张摘要、无「查看全部主张」、draftVer 为空（不显示第 1/2 版）；只有访问过工作台「证据与主张 → 主张」缓存后才出现列表',
    repro: '打开离线 release → 运行内置演示到「等待人工」或完成闸门 → 不打开工作台，直接点「证据链草稿 Synthesizer」→ 真实产出区仅有「主张 12」；对比访问工作台主张页签后再打开',
    test: '把选择器改为 [data-card="draft"]（或给草稿卡加 id="draftCard"）并新增失败测试：等待态/完成态 Synthesizer 详情必须含 clm-001..003、第 1/2 版、查看全部主张，且不依赖工作台缓存'
  },
  'T103C-04': {
    severity: 'P1', title: '单弹层契约在 1440 详情打开时失效：点「新建研究」叠开 newModal，Esc 先关背后的详情',
    file: 'src/ui/harness.js:3991-3996,4029-4040,4661-4674,4956-4971；src/ui/app.js:2279-2296',
    expected: 'AC-19 / 任务卡：与命令面板/帮助/导出/新建/详情不叠加（一次只开一个弹层）；Esc 关闭当前最上层弹层',
    actual: '1440 详情为停靠式非模态（#app 不 inert），真实鼠标点击侧栏 #btnNew 后 #newModal（role=dialog aria-modal=true，z-index 100）与 #agentDetail（role=dialog aria-modal=false，z-index 70）同时可见；页面同时存在两个可访问 dialog；第一次 Esc 被 T-103B 捕获钩子拦截并关闭背后的 #agentDetail，#newModal 仍在，需第二次 Esc 才关闭',
    repro: '1440×900 打开离线 release → 点任一 Agent 行打开详情 → 用鼠标点侧栏「新建研究」→ 页面同时存在 newTitle dialog 与 agentDetail dialog；按一次 Esc 观察 newModal 未关闭',
    test: '新增 Chrome 断言：详情打开时真实点击 #btnNew，可见 [role=dialog] 数量必须 ===1（或先关闭详情再开新建）；按一次 Esc 后最上层可见 dialog 必须关闭'
  },
  'T103C-05': {
    severity: 'P2', title: '等待人工时所有角色详情主按钮都变成「去处理（3）」，与设计 §2.3 主动作矩阵不一致',
    file: 'src/ui/harness.js:4503-4508',
    expected: '设计 §2.3：Scout 主动作「查看证据」、Methodologist「查看产物」、Analyst「查看产物」、Synthesizer「查看主张」，仅 Reviewer/Conductor 等待人工时主按钮为「去处理（N）」',
    actual: 'actionsHTML() 在 /等待人工/ 且 openBlockers>0 时对所有角色首先生成 primary「去处理（3）」，Scout/Methodologist/Analyst/Synthesizer 的主按钮均变为去处理，角色相关动作退居次要',
    repro: '运行内置演示到「等待人工」→ 依次打开 Scout/Methodologist/Analyst/Synthesizer 详情 → 动作区首个黑底主按钮均为「去处理（3）」',
    test: '按 §2.3 断言各角色等待态主动作（data-t103b-action）：scout=evidence、methodologist/analyst=artifacts、synthesizer=claims、reviewer/conductor=handle'
  },
  'T103C-06': {
    severity: 'P2', title: '失败态映射不完整：T-95 把「运行失败」归一为「失败」后，T-103B 只识别「运行失败」→ Leader 显示待命/尚未轮到，错误摘要不显示',
    file: 'src/ui/harness.js:3528-3531（T-95 归一）；src/ui/harness.js:4170-4188（roleStatus 失败分支）；src/ui/harness.js:4189-4208（roleTask）；src/ui/harness.js:4319-4334',
    expected: 'AC-18/设计 §3.4：运行失败时 Leader 状态「运行失败」、失败阶段「运行失败」/之后「未运行」、摘要区显示真实错误摘要（#alertSlot 可见文本），不显示假成功/假导出入口',
    actual: '真实失败 DOM 形态（#statusChip 经 T95 显示「失败」）下：roleStatus(/运行失败/) 不命中 → Conductor 详情与 Leader 节点显示「待命」+「尚未轮到：将在 阶段 01 界定问题 开始」；错误摘要未进入摘要/详情；（#statusChip 为「运行失败 · 阶段 N/7」时 Leader 同样显示待命/尚未轮到）。注：离线内置演示无真实失败路径，本项用 DOM 注入探针复现（报告已标注）',
    repro: '运行脚本 --sections ui 的 failed 段：等待态后注入 app.js 失败相真实 DOM（statusChip=运行失败→T95=失败、rows idle、alertSlot 错误文本）→ 打开 Conductor 详情与协作面板',
    test: 'roleStatus 同时识别「失败」与「运行失败」，并在失败态把 Leader/失败阶段映射为运行失败且把 #alertSlot 错误文本带入详情与协作摘要；新增失败态 DOM 夹具测试'
  },
  'T103C-07': {
    severity: 'P2', title: '运行中重绘详情/协作面板会丢失面板内焦点（innerHTML 整段替换）',
    file: 'src/ui/harness.js:5037-5040,4522-4548,4403-4418',
    expected: 'AC-09 焦点稳定；打开面板期间流更新不应把用户焦点丢回 BODY',
    actual: '演示运行期间打开 Agent 详情并把焦点放在关闭按钮，随 #streamInner childList 变化 renderDetail()/renderCollab() 直接替换 panel.innerHTML；采样显示焦点连续多次变为 BODY（直到应用把焦点移到 #gateTitle 才结束）',
    repro: '1440 运行内置演示 → 状态「运行中」时打开任一 Agent 详情 → 聚焦 #agentDetailClose → 每 40ms 采样 activeElement，出现 BODY',
    test: '重绘前记录 activeElement 的稳定标识（id/data-t103b-action），renderDetail/renderCollab 后恢复焦点；断言运行期间焦点不落到 document.body'
  },
  'T103C-08': {
    severity: 'P2', title: '非模态详情用方向键切换角色后，Esc 关闭回焦到最初触发行而非当前角色行',
    file: 'src/ui/harness.js:4670-4671,4691-4705,4947-4952',
    expected: 'AC-02/§2.2：详情打开时方向键同步切换角色；关闭后焦点回到当前角色的触发行/当前 roving 行',
    actual: '1440 从 Conductor 详情按 ArrowDown 切到 Scout 详情（标题/aria-expanded/roving 均为 scout），按 Esc 后焦点回到 conductor 按钮（state.opener 未随切换更新）',
    repro: '1440 打开 Conductor 详情 → 焦点移回 Conductor 行 → 真实 ArrowDown（详情切到 Scout）→ Esc → 检查 document.activeElement 的 data-agent-open = conductor',
    test: '方向键切换时同步 state.opener 为当前角色按钮（或 closeDetail 回焦优先当前 openRole 行），断言回焦到 scout'
  },
  'T103C-09': {
    severity: 'P2', title: '空闲态协作面板 Leader 摘要显示 0 计数而非「—」',
    file: 'src/ui/harness.js:4273-4287',
    expected: '设计 §3.4 空态：Leader 摘要「阶段 0/7 · 待运行」、计数「—」，不展示 0 假计数',
    actual: '空闲打开协作面板摘要显示「产物 0/7 · 证据卡 0 · 待处理阻断 0 · 人工决定 0 · 事件 0 条」',
    repro: '离线 release 空闲态 → 点侧栏「协作」→ 读 Leader 摘要计数行',
    test: '空闲态断言 [data-count="evidence/blockers/decisions/trace"] 文本为「—」（或按设计仅保留阶段 0/7），不出现 0 计数'
  },
  'T103C-10': {
    severity: 'P2', title: '可见正文残留英文内部枚举/技术字段（overridden、major/no_evidence/role=/status=）',
    file: 'src/ui/harness.js:4010（Reviewer 边界 overridden）；src/ui/harness.js:4391-4393（事件明细直出 trace detail）',
    expected: 'AC-22/§4.1：角色副标题按 P1（AC-05/AC-08）允许显示 role=<role>；事件明细/正文（不含 .t103b-sub 副标题）不得暴露原始枚举 overridden / major / no_evidence / role= / status=ok；可见正文用中文口径（已写理由覆盖 / 重要 / 需补证据），原始 trace detail 仅可保留在技术详情折叠区或 title',
    actual: '（T-103C 首轮）Reviewer 边界含 overridden，缓存事件行含 major/no_evidence/role=reviewer/status=ok；（T-103D @ e80f8c5 后已修复：副标题保留 role=reviewer，事件行显示「角色 审稿 · 状态 正常 · 需补证据」，边界为「只记已写理由覆盖」；本项断言按 DEC-103C-01 修订为副标题允许 role=、正文/事件禁止原始枚举，349 项总数不变）',
    repro: '打开 Reviewer 详情（空闲）读边界；运行到等待人工 → 打开工作台运行轨迹 → 再打开 Reviewer 详情读运行事件行，并核对副标题 role=reviewer 与事件明细分离断言',
    test: '断言 .t103b-sub 含 role=reviewer；断言 .t103b-sec 与 .t103b-foot 组成的正文/事件明细不含 /\\b(no_evidence|overridden|major|blocker|minor|accept_fix|needs_evidence|untracked)\\b|status=ok|role=/；保留 overridden/major/no_evidence 检查（见 DEC-103C-01）'
  },
  'T103C-11': {
    severity: 'P2', title: '完成态 Reviewer 节点显示「发现 5（阻断 0）」，易被读成从未有阻断',
    file: 'src/ui/harness.js:4291',
    expected: '设计 §1.5/§3.3：完成态 Reviewer 展示「3 已接受修改/解决 · 2 重要项保持公开披露」（或 发现 5 · 3 已解决 · 2 公开披露）',
    actual: 'nodeOutput() 完成态使用 openBlockers=0 →「发现 5（阻断 0）」，未说明 3 条阻断已接受修改、2 条重要保持披露',
    repro: '运行内置演示处理完 3 条阻断到「可定稿」→ 打开协作面板 → 看审稿 Reviewer 节点输出',
    test: '完成态断言 Reviewer 节点输出包含「已接受修改/已解决 3」与「重要 2 公开披露」，不出现「阻断 0」'
  },
  'T103C-12': {
    severity: 'P2', title: '详情/协作面板关闭按钮使用字面字符「×」而非内联 SVG 16px 图标',
    file: 'src/ui/harness.js:4538,4570；src/ui/harness.css:66',
    expected: '设计 §2.1/§3.3/AC-23：关闭按钮用内联 SVG 16px 线性图标，禁止字符图标',
    actual: '两个关闭按钮 innerHTML 为 >×</button>（font-size 16px 文本字符），非 SVG',
    repro: '打开任一 Agent 详情或协作面板 → 检查按钮 #agentDetailClose/#collabClose 的 innerHTML 仅含「×」',
    test: '静态+DOM 断言关闭按钮包含 <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"> 且无裸「×」文本节点'
  },
  'T103C-13': {
    severity: 'P2', title: '构建脚本超出 AC-29 文件白名单（scripts/build_harness.mjs 新增 app bundle/CSS 压缩）',
    file: 'scripts/build_harness.mjs:100-217,420-431',
    expected: '设计 §7.1/AC-29：本实现只改 src/ui/harness.js、harness.css、harness-template.html（以及重建的 release 与指纹材料）；不改构建脚本',
    actual: 'scripts/build_harness.mjs 新增/启用了 minifyCssWhitespace 与 minifyJsWhitespace(bundleProtected) 对离线 app bundle 与 CSS 做空白/注释压缩以换取 gzip 余量（工程 QA 文档已注明「构建对冲」，硬上限未上调；perf_budget 验证 deterministic:true / matchesRelease:true，全部门禁通过）',
    repro: 'grep -n "minifyCssWhitespace\\|minifyJsWhitespace" scripts/build_harness.mjs',
    test: '接受则更新 AC-29/§7.1 白名单并补构建确定性断言（已有 perf_budget）；否则回退构建脚本并精简 T-103B 体量'
  },
  'T103C-14': {
    severity: 'P2', title: '侧栏 Tab 顺序中间插入「协作」按钮（#btnNew → #btnCollabPanel → Agent 行）',
    file: 'src/ui/harness-template.html:36；src/ui/harness.js:4625-4659',
    expected: '设计 §2.2：「侧栏 Tab 顺序为：#btnNew → 当前 Agent 行 →（工作台/主内容）」',
    actual: '因 #btnCollabPanel 位于 .side-head（DOM 在 #agentList 之前），实际 Tab 序列为 #btnNew → #btnCollabPanel → 当前 Agent 行 → 顶栏命令/工作台…（设计 §3.2 与 §2.2 自身存在冲突）',
    repro: '1440 空闲态聚焦 #btnNew → 连按 Tab 记录 focusin：btnCollabPanel → conductor 行',
    test: '按负责人确认的顺序更新设计文档并加键盘顺序断言（或把协作入口移到 Agent 列表之后）'
  }
};

// 复验决策记录（随报告输出，供后续审计追溯）
const DECISIONS = [
  {
    id: 'DEC-103C-01', date: '2026-12-22', topic: 'detail-events-visible-enum-1440 断言口径矛盾修正',
    context: 'T-103C 首轮 P2 T103C-10 的检查 detail-events-visible-enum-1440 对整块详情文本禁用 role=reviewer，与 P1（设计 §2.1/AC-05/AC-08）要求头部副标题显示 role=<role> 冲突。',
    decision: '保留 P1 对副标题 role=reviewer 的正向断言；将 P2 检查拆为两层：角色副标题允许 role=reviewer，事件明细与正文（#agentDetail 的 .t103b-sec 与 .t103b-foot，不含 .t103b-sub）不得暴露原始枚举（overridden/major/no_evidence/blocker/minor/accept_fix/needs_evidence/untracked/status=ok/role=）。',
    scope: '仅修正自相矛盾的断言定义，不删检查、不降严重级别、不放宽原始枚举覆盖（仍保留 overridden/major/no_evidence 检查）。'
  }
];

function ck(id, area, sev, ok, detail, finding) {
  const state = ok === null || ok === undefined ? 'not-run' : (ok ? 'pass' : 'fail');
  checks.push({ id, area, severity: sev, state, ok: state === 'not-run' ? null : Boolean(ok), detail: detail === undefined ? null : detail, finding: finding || null });
  if (state === 'fail') console.error('FAIL', id, '[' + sev + ']', JSON.stringify(detail).slice(0, 500));
}
const failOf = (sev) => checks.filter((c) => c.severity === sev && c.state === 'fail');

// ---------- 浏览器侧辅助（通过 addScriptToEvaluateOnNewDocument 注入，每个新文档可用） ----------
function pageHelpers() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const txt = (el) => (el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '');
  const qa = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const q = (sel, root) => (root || document).querySelector(sel);
  const vis = (el) => {
    if (!el || el.hidden) return false;
    if (el.closest && el.closest('[hidden]')) return false;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const rect = (el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
  const parseColor = (s) => { const m = String(s || '').match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map((x) => parseFloat(x)); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const l1 = lum(a); const l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  function contrast(root) {
    const out = [];
    if (!root) return out;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue || !n.nodeValue.trim()) continue;
      const el = n.parentElement;
      if (!el || el.closest('[hidden]') || (el.closest && el.closest('.sr-only'))) continue;
      if (!vis(el)) continue;
      const cs = getComputedStyle(el);
      const fg0 = parseColor(cs.color);
      if (!fg0 || fg0.a === 0) continue;
      const stack = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const c = parseColor(getComputedStyle(cur).backgroundColor);
        if (c && c.a > 0) { stack.push(c); if (c.a >= 0.999) break; }
        cur = cur.parentElement;
      }
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      for (let i = stack.length - 1; i >= 0; i -= 1) bg = blend(stack[i], bg);
      const fg = blend(fg0, bg);
      const cr = ratio(fg, bg);
      const fs = parseFloat(cs.fontSize) || 12;
      const fw = parseInt(cs.fontWeight, 10) || 400;
      const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
      const need = large ? 3 : 4.5;
      if (cr + 0.01 < need && out.length < 10) out.push({ text: n.nodeValue.trim().slice(0, 36), cls: String(el.className || '').slice(0, 36), fs, fw, color: cs.color, bg: 'rgb(' + Math.round(bg.r) + ',' + Math.round(bg.g) + ',' + Math.round(bg.b) + ')', ratio: Math.round(cr * 100) / 100, need });
    }
    return out;
  }
  function styleScan(root) {
    const res = { gradient: 0, backdrop: 0, shadows: [], radiusOver: [], smallFont: 0, heavyFont: 0, emoji: 0, pill999: 0, sample: [] };
    if (!root) return res;
    const all = [root].concat(qa('*', root));
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    all.forEach((el) => {
      if (!vis(el)) return;
      const cs = getComputedStyle(el);
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && /gradient/.test(cs.backgroundImage)) res.gradient += 1;
      if (cs.backdropFilter && cs.backdropFilter !== 'none') res.backdrop += 1;
      if (cs.boxShadow && cs.boxShadow !== 'none' && res.shadows.length < 8) res.shadows.push({ id: el.id || '', cls: String(el.className || '').slice(0, 30), shadow: cs.boxShadow });
      const br = parseFloat(cs.borderTopLeftRadius) || 0;
      if (br > 10 && !/%/.test(cs.borderTopLeftRadius) && res.radiusOver.length < 8) res.radiusOver.push({ cls: String(el.className || '').slice(0, 30), r: cs.borderTopLeftRadius });
      if (cs.borderRadius === '999px' || br >= 999) res.pill999 += 1;
      const direct = Array.prototype.some.call(el.childNodes, (c) => c.nodeType === 3 && c.nodeValue.trim());
      if (direct) {
        const fs = parseFloat(cs.fontSize) || 0;
        if (fs < 12 && fs > 0) { res.smallFont += 1; if (res.sample.length < 6) res.sample.push({ kind: 'small', t: txt(el).slice(0, 24), fs }); }
        const fw = parseInt(cs.fontWeight, 10) || 400;
        if (fw >= 700) { res.heavyFont += 1; if (res.sample.length < 6) res.sample.push({ kind: 'heavy', t: txt(el).slice(0, 24), fw }); }
        if (emojiRe.test(el.textContent || '')) res.emoji += 1;
      }
    });
    return res;
  }
  async function ensureDrawer() {
    const side = document.getElementById('sidebar');
    if (innerWidth <= 1023 && side && !side.classList.contains('open')) {
      const b = document.getElementById('btnMobileAgents');
      if (b) b.click();
      await sleep(160);
    }
    return innerWidth > 1023 || Boolean(side && side.classList.contains('open'));
  }
  function baseInfo() {
    const rows = qa('#agentList .agent-row').map((li) => {
      const b = li.querySelector(':scope > button.agent-open');
      const r = rect(li);
      return { role: li.getAttribute('data-role'), ds: li.getAttribute('data-status'), text: txt(li), wrapped: Boolean(b), tab: b ? b.tabIndex : null, al: b ? b.getAttribute('aria-label') : null, ctrl: b ? b.getAttribute('aria-controls') : null, exp: b ? b.getAttribute('aria-expanded') : null, cur: b ? b.getAttribute('aria-current') : null, h: r.h, w: r.w };
    });
    const list = document.getElementById('agentList');
    const bc = document.getElementById('btnCollabPanel');
    const wr = document.getElementById('welcomeCard');
    const wd = document.getElementById('welcomeDetails');
    const demo = document.getElementById('btnLoadDemo');
    const sh = document.querySelector('.side-head');
    return {
      innerW: innerWidth, innerH: innerHeight, docOverflow: document.documentElement.scrollWidth - innerWidth, bodyOverflow: document.body.scrollWidth - innerWidth,
      listRole: list ? list.getAttribute('role') : null, listTag: list ? list.tagName : null, rows, tabbable: rows.filter((r) => r.tab === 0).map((r) => r.role),
      btnCollab: bc ? Object.assign(rect(bc), { haspopup: bc.getAttribute('aria-haspopup'), controls: bc.getAttribute('aria-controls'), expanded: bc.getAttribute('aria-expanded'), inView: (() => { const r = bc.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })() }) : null,
      sideHead: sh ? Object.assign(rect(sh), { sw: sh.scrollWidth, cw: sh.clientWidth }) : null,
      detailExists: Boolean(document.getElementById('agentDetail')), collabExists: Boolean(document.getElementById('collabPanel')),
      wbClosed: document.getElementById('app').classList.contains('wb-closed'),
      sidebarOpen: document.getElementById('sidebar').classList.contains('open'),
      welcome: { vis: vis(wr), h: wr ? rect(wr).h : 0, detailsHidden: wd ? Boolean(wd.hidden) : null, demoVis: vis(demo), demoDisabled: demo ? Boolean(demo.disabled) : null },
      streamMsgs: qa('#stream .msg').length, storage: [localStorage.length, sessionStorage.length], cookie: document.cookie, history: history.length, href: location.href, cls: window.__t103cCls || 0
    };
  }
  async function openDetail(role, waitMs) {
    await ensureDrawer();
    const b = document.querySelector('.agent-open[data-agent-open="' + role + '"]');
    if (!b) return false;
    b.click();
    await sleep(waitMs === undefined ? 170 : waitMs);
    return Boolean(document.getElementById('agentDetail') && !document.getElementById('agentDetail').hidden);
  }
  function detailInfo() {
    const p = document.getElementById('agentDetail');
    if (!p || p.hidden) return { open: false };
    const cs = getComputedStyle(p);
    const active = document.activeElement;
    const titleEl = document.getElementById('agentDetailTitle');
    const closeBtn = document.getElementById('agentDetailClose');
    const head = p.querySelector('.t103b-head');
    const secs = qa('#agentDetail .t103b-sec').map((s) => ({ key: s.getAttribute('data-t103b-section') || '', h: txt(s.querySelector('h3')), text: txt(s) }));
    const actions = qa('#agentDetail [data-t103b-action]').map((b) => { const r = rect(b); return { a: b.getAttribute('data-t103b-action'), t: txt(b), key: b.getAttribute('data-t103b-key') || '', primary: b.classList.contains('t103b-act-primary'), h: r.h, w: r.w, sw: b.scrollWidth, cw: b.clientWidth }; });
    const subEl = p.querySelector('.t103b-sub');
    const bodyEls = qa('#agentDetail .t103b-sec, #agentDetail .t103b-foot');
    return {
      open: true, mode: p.getAttribute('data-t103b-mode'), size: p.getAttribute('data-t103b-size'), role: p.getAttribute('role'), ariaModal: p.getAttribute('aria-modal'), labelledby: p.getAttribute('aria-labelledby'),
      rect: rect(p), shadow: cs.boxShadow, borderRight: cs.borderRightWidth, scrim: vis(document.getElementById('agentDetailScrim')), appInert: document.getElementById('app').hasAttribute('inert'), appAria: document.getElementById('app').getAttribute('aria-hidden'),
      focusId: active ? active.id : null, focusInDetail: Boolean(active && p.contains(active)), titleText: txt(titleEl), titleTab: titleEl ? titleEl.getAttribute('tabindex') : null,
      subText: txt(subEl), bodyText: bodyEls.map((el) => txt(el)).join(' '),
      announce: txt(document.getElementById('routeAnnounce')), text: txt(p), sections: secs, actions,
      closeRect: closeBtn ? rect(closeBtn) : null, headerPos: head ? getComputedStyle(head).position : null,
      overflow: document.documentElement.scrollWidth - innerWidth, sw: p.scrollWidth, cw: p.clientWidth, sh: p.scrollHeight, ch: p.clientHeight,
      storage: [localStorage.length, sessionStorage.length], wbClosed: document.getElementById('app').classList.contains('wb-closed'), sidebarOpen: document.getElementById('sidebar').classList.contains('open'),
      contrast: contrast(p), style: styleScan(p)
    };
  }
  async function openCollab(waitMs) {
    await ensureDrawer();
    const b = document.getElementById('btnCollabPanel');
    if (!b) return false;
    b.click();
    await sleep(waitMs === undefined ? 240 : waitMs);
    return Boolean(document.getElementById('collabPanel') && !document.getElementById('collabPanel').hidden);
  }
  function collabInfo() {
    const w = document.getElementById('collabPanel');
    if (!w || w.hidden) return { open: false };
    const d = document.getElementById('collabDialog');
    const cs = getComputedStyle(d);
    const active = document.activeElement;
    const nodes = qa('#collabPanel [data-collab-node]').map((n) => {
      const r = rect(n);
      const btns = qa('button', n).map((b) => { const br = rect(b); return { t: txt(b), a: b.getAttribute('data-t103b-action') || '', key: b.getAttribute('data-t103b-key') || '', nodeDetail: b.getAttribute('data-t103b-node-detail') || '', h: br.h, w: br.w, sw: b.scrollWidth, cw: b.clientWidth }; });
      return { id: n.getAttribute('data-collab-node'), st: n.getAttribute('data-status-label'), l: r.l, r: r.r, w: r.w, h: r.h, sw: n.scrollWidth, cw: n.clientWidth, text: txt(n), btns };
    });
    const arrows = qa('#collabPanel .t103b-arrow').map((a) => { const lab = a.querySelector('.t103b-arrow-label'); const lr = lab ? rect(lab) : null; return { state: a.getAttribute('data-state'), label: lab ? txt(lab) : '', title: lab ? lab.getAttribute('title') : null, sw: lab ? lab.scrollWidth : 0, cw: lab ? lab.clientWidth : 0, h: lr ? lr.h : 0 }; });
    const tl = qa('#collabPanel [data-t103b-tl]').map((x) => ({ id: x.getAttribute('data-t103b-tl'), state: x.getAttribute('data-state'), text: txt(x) }));
    const counts = {};
    qa('#collabPanel [data-count]').forEach((el) => { counts[el.getAttribute('data-count')] = txt(el); });
    const evs = qa('#collabPanel .t103b-ev').map((x) => txt(x));
    return {
      open: true, dialogRole: d.getAttribute('role'), ariaModal: d.getAttribute('aria-modal'), labelledby: d.getAttribute('aria-labelledby'), describedby: d.getAttribute('aria-describedby'), desc: txt(document.getElementById('collabDesc')),
      rect: rect(d), size: d.getAttribute('data-t103b-size'), centeredDelta: Math.round(rect(d).l + rect(d).w / 2 - innerWidth / 2), shadow: cs.boxShadow,
      nodes, nodeMap: Object.fromEntries(nodes.map((n) => [n.id, n])), chain: qa('#collabPanel .t103b-chain [data-collab-node]').map((n) => n.getAttribute('data-collab-node')),
      arrows, tl, tlMap: Object.fromEntries(tl.map((x) => [x.id, x])), counts,
      gateBtns: qa('#collabPanel [data-t103b-goto-gate]').map((b) => txt(b)), gotoCount: qa('#collabPanel [data-t103b-goto-gate]').length,
      hint: Boolean(w.querySelector('[data-t103b-trace-hint]')), hintText: txt(w.querySelector('[data-t103b-trace-hint]')), traceBtn: Boolean(w.querySelector('[data-t103b-action="trace"]')),
      evs, evCount: evs.length, text: txt(w), scrimVis: vis(w.querySelector('.t103b-scrim')), appInert: document.getElementById('app').hasAttribute('inert'),
      focusId: active ? active.id : null, focusInDialog: Boolean(active && d.contains(active)), overflow: document.documentElement.scrollWidth - innerWidth, dialogSw: d.scrollWidth, dialogCw: d.clientWidth, dialogSh: d.scrollHeight, dialogCh: d.clientHeight,
      storage: [localStorage.length, sessionStorage.length], wbClosed: document.getElementById('app').classList.contains('wb-closed'), sidebarOpen: document.getElementById('sidebar').classList.contains('open'),
      contrast: contrast(d), style: styleScan(d), btnExpanded: document.getElementById('btnCollabPanel').getAttribute('aria-expanded')
    };
  }
  function realCounts() {
    const fset = new Set(qa('#stream .finding[data-finding]').map((e) => e.getAttribute('data-finding')));
    const cnt = (k) => { const el = document.querySelector('#wbTabs [data-wb-tab="' + k + '"] .cnt'); return el ? txt(el) : ''; };
    const alertEl = document.querySelector('#alertSlot .alert-text') || document.querySelector('#alertSlot .gfb-text');
    return {
      findings: fset.size, gateCnt: Number(cnt('gate') || 0), traceCnt: Number(cnt('trace') || 0), artifacts: cnt('artifacts'), evidence: cnt('evidence'), decisions: qa('#gateCard .gd-record').length,
      dossier: ((document.getElementById('stream') || {}).textContent.match(/art-dossier-v\d+/) || [''])[0], status: txt(document.getElementById('statusChip')), stageNow: txt(document.getElementById('stageNow')), progress: txt(document.getElementById('progressText')),
      alertText: alertEl ? txt(alertEl) : '', claims: qa('#stream [data-claim]').length, streamClaimsInCard: qa('#stream [data-card="draft"] .claim[data-claim]').length, draftCardId: Boolean(document.getElementById('draftCard'))
    };
  }
  async function closeWorkbench() {
    const app = document.getElementById('app');
    if (!app.classList.contains('wb-closed')) {
      const c = document.getElementById('btnWbClose');
      const t = document.getElementById('btnWbToggle');
      if (c && vis(c)) c.click(); else if (t) t.click();
      await sleep(240);
    }
    return app.classList.contains('wb-closed');
  }
  async function acceptOpenBlocker() {
    const items = qa('[data-decision-for][data-decision-status="open"][data-decision-severity="blocker"]');
    if (!items.length) return { done: true, id: '', clicked: false };
    const fid = items[0].getAttribute('data-decision-for');
    const b = document.querySelector('[data-gate-action="accept"][data-finding="' + fid + '"]');
    if (!b) return { done: false, id: fid, clicked: false };
    b.click();
    await sleep(230);
    return { done: false, id: fid, clicked: true };
  }
  async function injectFailure() {
    const sc = document.getElementById('statusChip');
    if (sc) sc.innerHTML = '<i class="dot"></i><span>运行失败</span>';
    qa('#stages .stage').forEach((s, i) => { s.classList.remove('active', 'waiting', 'ready', 'done'); if (i < 3) s.classList.add('done'); s.removeAttribute('aria-current'); });
    qa('#agentList .agent-row').forEach((li) => {
      const r = li.getAttribute('data-role');
      li.setAttribute('data-status', 'idle');
      const a = li.querySelector('.agent-action span:last-child');
      if (a) a.textContent = r === 'conductor' ? '运行失败 · 等待重新运行' : (r === 'scout' ? '待命 · 等待证据检索' : (r === 'reviewer' ? '待命 · 尚未审稿' : '待命'));
    });
    const al = document.getElementById('alertSlot');
    if (al) al.innerHTML = '<div class="alert" role="alert"><div class="alert-text">运行失败：demo_error: 运行失败探针（DOM 注入，非真实失败）</div></div>';
    const pt = document.getElementById('progressText');
    if (pt) pt.textContent = '0 / 7 完成 · 失败';
    await sleep(140);
    return { statusChip: txt(sc) };
  }
  window.__t103c = { sleep, txt, qa, q, vis, rect, contrast, styleScan, ensureDrawer, baseInfo, openDetail, detailInfo, openCollab, collabInfo, realCounts, closeWorkbench, acceptOpenBlocker, injectFailure };
  window.__t103cCls = 0;
  try {
    new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { if (!e.hadRecentInput) window.__t103cCls += e.value; }); }).observe({ type: 'layout-shift', buffered: true });
  } catch (e) { /* ignore */ }
}

// ---------- CDP ----------
class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() { await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('ws error'))); }); this.ws.addEventListener('message', (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.id) { const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); clearTimeout(p.t); if (m.error) p.rej(new Error(p.method + ': ' + m.error.message)); else p.res(m.result); return; } (this.handlers.get(m.method) || []).forEach((fn) => { try { fn(m.params); } catch { /* ignore */ } }); }); }
  send(method, params = {}, sid) { const id = this.id++; const msg = { id, method, params }; if (sid) msg.sessionId = sid; return new Promise((res, rej) => { const t = setTimeout(() => { this.pending.delete(id); rej(new Error(method + ' timeout')); }, 30000); this.pending.set(id, { res, rej, t, method }); this.ws.send(JSON.stringify(msg)); }); }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

// ---------- 文本内容扫描 ----------
const BANNED = /正在思考|正在输入|正在加载|预计剩余|模拟进度|在线状态|假消息|示例事件|占位证据|聊天消息|AI 已批准|自动通过|已自动解决/;
const TIME_RE = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}|\b\d{2}:\d{2}:\d{2}\b|\b20\d{2}-\d{2}-\d{2}\b/;
const CHAT_RE = /@\s*(Scout|Methodologist|Analyst|Synthesizer|Reviewer|Conductor|协调编排|证据侦察)/;
const ENUM_RE = /\b(FRAME|SCOUT|DESIGN|ANALYZE|DRAFT|REVIEW|FINALIZE|step_started|step_finished|step_failed|accept_fix|needs_evidence|gate_waiting|gate_decided)\b/;
const commonScan = (text) => ({
  banned: BANNED.test(text), time: TIME_RE.test(text), chat: CHAT_RE.test(text), enumHit: (text.match(ENUM_RE) || [])[0] || '',
  pct: /%|role="progressbar"|<progress/.test(text), chatBubble: /气泡|bubble/.test(text)
});

// ---------- 静态/契约段 ----------
function runStatic() {
  const legacySha = fileSha('release/study-agent.html');
  const legacyBytes = fileSize('release/study-agent.html');
  ck('static-legacy-unchanged', 'static', 'P0', legacyBytes === 699675 && legacySha === '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba', { bytes: legacyBytes, sha256: legacySha, short: short(legacySha) });

  const perfSrc = readText('scripts/perf_budget.mjs');
  const limitNeedles = ['harness: 962086', 'harness: 224933', 'cloud: 348170', 'cloud: 79449', 'site: 43600', 'site: 12200', 'legacy: 699675', '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba'];
  const missingLimits = limitNeedles.filter((n) => !perfSrc.includes(n));
  ck('static-gzip-limits-not-raised', 'static', 'P1', missingLimits.length === 0, { missingLimits, expected: 'harness 962086/224933, cloud 348170/79449, site 43600/12200, legacy 699675/162244' });

  const locked = {
    'src/ui/app.js': 'd684ac03bd9df42b3dd905ba99f5ef0105509925a55a7e6a22f9d79df8d1fbe6',
    'src/ui/styles.css': '8f0f47591253d6341a18abedcbde485e8c3e986c28c7fdb04bab1521634f13ff',
    'src/ui/template.html': '360d36a86987adbd9e7f59e70970b05a769bdebd708037e7fb0f17d22655ffe9'
  };
  const shaActual = {}; Object.keys(locked).forEach((f) => { shaActual[f] = fileSha(f); });
  ck('static-shared-ui-locked-hashes', 'static', 'P1', Object.keys(locked).every((f) => shaActual[f] === locked[f]), { locked, actual: shaActual, note: '仓库为单提交快照，无法 git diff 基线；以 T-103B 单测锁定哈希 + 确定性构建作为共享层未改证据' });

  const cloudSha = fileSha('release/study-agent-cloud.html');
  const cloudBytes = fileSize('release/study-agent-cloud.html');
  ck('static-cloud-release-unchanged', 'static', 'P1', cloudSha === '2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09' && cloudBytes === 294813, { bytes: cloudBytes, sha256: cloudSha, expected: 'T-103A 基线 294813 / 2e74c782…6ab09' });

  const rel = readText('release/study-agent-harness.html');
  const firstScreen = rel.split('<script')[0];
  const relOk = ['id="btnCollabPanel"', 'data-agent-open', 'initT103AgentCollab', 'agentDetail', 'collabPanel'].every((n) => rel.includes(n));
  const noStaticPanel = !/id="agentDetail"/.test(firstScreen) && !/id="collabPanel"/.test(firstScreen);
  ck('static-harness-release-lazy', 'static', 'P1', relOk && noStaticPanel, { relOk, noStaticPanel, firstScreenBytes: firstScreen.length });

  const js = readText('src/ui/harness.js');
  const css = readText('src/ui/harness.css');
  const tpl = readText('src/ui/harness-template.html');
  const noStore = !/localStorage|sessionStorage|indexedDB/.test(js) && !/https?:\/\//.test(js);
  ck('static-no-storage-no-external', 'static', 'P1', noStore && tpl.includes('id="btnCollabPanel"') && /aria-haspopup="dialog"/.test(tpl), { noStore, tplHasBtn: tpl.includes('id="btnCollabPanel"') });

  const t103Start = css.indexOf('T-103B Agent 详情');
  const cssBlock = t103Start >= 0 ? css.slice(t103Start) : css;
  const cssBad = /linear-gradient|radial-gradient|backdrop-filter|999px/.test(cssBlock);
  const hasReduced = /prefers-reduced-motion:reduce/.test(css);
  ck('static-css-v3-and-reduced-motion', 'static', 'P1', !cssBad && hasReduced && cssBlock.includes('.t103b-node') && cssBlock.includes('.agent-open:focus-visible'), { cssBad, hasReduced, blockHasNode: cssBlock.includes('.t103b-node') });

  const t95Conflict = js.includes("[/等待人工闸门/g, '等待人工']") && js.includes("[/等待你处理/g, '等待人工：']") && js.includes('t95Apply(document.body)') && js.includes('等待人工闸门 · 等待你处理');
  ck('static-t95-rewrites-t103b-copy', 'static', 'P1', !t95Conflict, { t95Conflict, lineRefs: 'src/ui/harness.js:3443,3445,3490,3559,3566,4203' }, 'T103C-02');

  const appSrc = readText('src/ui/app.js');
  const claimsSelectorWrong = js.includes("qsa('#draftCard .claims .claim[data-claim]')") && appSrc.includes('return `<article class="msg" data-card="draft">') && !/id="draftCard"/.test(appSrc);
  ck('static-draftcard-selector-mismatch', 'static', 'P1', !claimsSelectorWrong, { claimsSelectorWrong, harnessRefs: 'src/ui/harness.js:4159-4162,4225-4226', appRef: 'src/ui/app.js:1116 (data-card="draft" 无 id=draftCard)', streamClaims: '运行期 #stream [data-claim] 12 条但 #draftCard 不存在' }, 'T103C-03');

  const bh = readText('scripts/build_harness.mjs');
  const buildChanged = /minifyCssWhitespace\(/.test(bh) && /minifyJsWhitespace\(bundleProtected\)/.test(bh);
  ck('static-build-script-outside-whitelist', 'static', 'P2', !buildChanged, { buildChanged, refs: 'scripts/build_harness.mjs:100-217,420-431', expected: 'AC-29/§7.1 白名单仅 src/ui 三文件 + release 重建' }, 'T103C-13');

  const closeChar = (js.match(/>×<\/button>/g) || []).length;
  ck('static-close-button-char-icon', 'static', 'P2', closeChar === 0, { closeChar, refs: 'src/ui/harness.js:4538,4570' }, 'T103C-12');

  const overriddenVisible = /只记 overridden/.test(js);
  const noEvidenceUnified = js.includes("[/无依据/g, '需补证据']");
  ck('static-visible-enum-overridden', 'static', 'P2', !overriddenVisible && noEvidenceUnified, { overriddenVisible, noEvidenceUnified, refs: 'src/ui/harness.js:4010,3458' }, 'T103C-10');

  // 指纹汇总（写入报告）
  const fp = {};
  ['release/study-agent.html', 'release/study-agent-harness.html', 'release/study-agent-cloud.html', 'site/index.html'].forEach((f) => { const b = readFileSync(join(root, f)); const h = sha256(b); fp[f] = { bytes: b.length, sha256: h, short: short(h) }; });
  return fp;
}

// ---------- 门禁段 ----------
function parseJsonTail(s) {
  const str = String(s || '');
  const starts = [];
  if (str.trimStart().startsWith('{')) starts.push(str.indexOf('{'));
  const re = /\n\{/g; let m;
  while ((m = re.exec(str))) starts.push(m.index + 1);
  const end = str.lastIndexOf('}');
  let best = null;
  for (const i of starts) {
    if (i < 0 || end <= i) continue;
    try {
      const o = JSON.parse(str.slice(i, end + 1));
      if (o && typeof o === 'object' && (!best || JSON.stringify(o).length > JSON.stringify(best).length)) best = o;
    } catch { /* keep scanning */ }
  }
  if (best) return best;
  const fi = str.indexOf('{');
  if (fi >= 0 && end > fi) { try { return JSON.parse(str.slice(fi, end + 1)); } catch { return null; } }
  return null;
}
function runCmd(label, args, opts = {}) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: opts.timeout || 420000, maxBuffer: 128 * 1024 * 1024, env: Object.assign({}, process.env, chrome ? { CHROME_BIN: chrome } : {}) });
  const out = String(r.stdout || ''); const err = String(r.stderr || '');
  writeFileSync(join(reportsDir, label + '.out'), out + (err ? '\n[stderr]\n' + err : ''));
  return { status: r.status, signal: r.signal || null, error: r.error ? String(r.error.message || r.error) : null, ms: Date.now() - t0, out, err, json: parseJsonTail(out) };
}
function runGates() {
  const gates = {};
  // 1 Node 单测+红队
  const nodeAll = spawnSync('bash', ['-lc', 'node --test "tests/unit/*.test.js" "tests/redteam/*.test.js"'], { cwd: root, encoding: 'utf8', timeout: 420000, maxBuffer: 128 * 1024 * 1024 });
  writeFileSync(join(reportsDir, 'node-all.out'), String(nodeAll.stdout || '') + '\n' + String(nodeAll.stderr || ''));
  const no = String(nodeAll.stdout || '');
  const m = { tests: Number((no.match(/# tests (\d+)/) || [])[1] || 0), pass: Number((no.match(/# pass (\d+)/) || [])[1] || 0), fail: Number((no.match(/# fail (\d+)/) || [])[1] || 0) };
  ck('gate-node', 'gates', 'P1', nodeAll.status === 0 && m.fail === 0 && m.pass === m.tests && m.tests >= 327, m);
  gates.node = m;

  const selftest = runCmd('selftest', ['tests/redteam/harness-ui-selftest.mjs', '--report', join(reportsDir, 'selftest.json')]);
  const st = selftest.json || (existsSync(join(reportsDir, 'selftest.json')) ? JSON.parse(readFileSync(join(reportsDir, 'selftest.json'), 'utf8')) : null);
  ck('gate-selftest', 'gates', 'P1', selftest.status === 0 && st && st.ok === true && st.total >= 228 && st.passed === st.total && st.failed === 0, st ? { total: st.total, passed: st.passed, failed: st.failed } : { status: selftest.status });
  gates.selftest = st ? { total: st.total, passed: st.passed, failed: st.failed } : null;

  const cloud = runCmd('cloud-ui-smoke', ['scripts/cloud_ui_smoke.mjs']);
  const cu = cloud.json;
  const cuOk = cloud.status === 0 && cu && cu.ok === true && cu.total >= 133 && cu.passed === cu.total && cu.failed === 0;
  ck('gate-cloud-ui-smoke', 'gates', 'P1', cuOk, cu ? { ok: cu.ok, total: cu.total, passed: cu.passed, failed: cu.failed } : { status: cloud.status });
  gates.cloud = cu ? { total: cu.total, passed: cu.passed, failed: cu.failed } : null;

  const g3 = runCmd('g3-material', ['scripts/g3_material_check.mjs', '--strict']);
  const g3j = g3.json;
  ck('gate-g3-material-25', 'gates', 'P1', g3.status === 0 && g3j && g3j.ok === true && g3j.total === 25 && g3j.passed === 25 && g3j.failed === 0, g3j ? { ok: g3j.ok, total: g3j.total, passed: g3j.passed, failed: g3j.failed } : { status: g3.status });
  gates.g3 = g3j ? { total: g3j.total, passed: g3j.passed, failed: g3j.failed } : null;

  const t30a = runCmd('t30a', ['tests/redteam/t30a-materials.mjs', '--strict', '--no-network', '--report', join(reportsDir, 't30a.json')]);
  const t30aj = t30a.json;
  const t30aOk = t30a.status === 0 && t30aj && t30aj.gating && t30aj.gating.openP0 === 0 && t30aj.gating.openP1 === 0;
  ck('gate-t30a-open-p0-p1-zero', 'gates', 'P1', t30aOk, t30aj ? { checksPassed: t30aj.checksPassed, failedChecks: t30aj.failedChecks, gating: t30aj.gating } : { status: t30a.status });
  gates.t30a = t30aj ? { checksPassed: t30aj.checksPassed, gating: t30aj.gating, failedChecks: t30aj.failedChecks } : null;

  const t30b = runCmd('t30b', ['tests/redteam/t30b-site-chrome.mjs', '--report', join(reportsDir, 't30b.json')]);
  const t30bj = t30b.json;
  const t30bOk = t30b.status === 0 && t30bj && t30bj.ok === true && t30bj.checksPassed === '3/3' && Array.isArray(t30bj.viewports) && t30bj.viewports.length === 4 && t30bj.viewports.every((v) => v.ok);
  ck('gate-t30b-4-viewports', 'gates', 'P1', t30bOk, t30bj ? { ok: t30bj.ok, checksPassed: t30bj.checksPassed, viewports: (t30bj.viewports || []).map((v) => v.id + ':' + v.ok) } : { status: t30b.status });
  gates.t30b = t30bj ? { checksPassed: t30bj.checksPassed, viewports: (t30bj.viewports || []).length } : null;

  const perf = runCmd('perf-budget', ['scripts/perf_budget.mjs', '--json', join(reportsDir, 'perf_budget.json')]);
  const perfj = perf.json || (existsSync(join(reportsDir, 'perf_budget.json')) ? JSON.parse(readFileSync(join(reportsDir, 'perf_budget.json'), 'utf8')) : null);
  ck('gate-perf-budget', 'gates', 'P1', perf.status === 0 && perfj && perfj.ok === true && Array.isArray(perfj.problems) && perfj.problems.length === 0 && perfj.sizes && perfj.sizes.harness && perfj.sizes.harness.deterministic === true && perfj.sizes.harness.matchesRelease === true && perfj.sizes.legacy.sha256 === '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba', perfj ? { ok: perfj.ok, problems: perfj.problems, sizes: perfj.sizes, limits: perfj.limits } : { status: perf.status });
  gates.perf = perfj ? { ok: perfj.ok, problems: perfj.problems, sizes: perfj.sizes, limits: perfj.limits } : null;

  const t102 = runCmd('t102-visual', ['tests/redteam/t102-final.mjs', '--out', join(outDir, 't102'), '--sections', 'visual'], { timeout: 480000 });
  const t102j = t102.json;
  const t102Ok = t102.status === 0 && t102j && t102j.visual && t102j.visual.total === 96 && t102j.visual.passed === 96 && t102j.visual.failed === 0 && t102j.failedBlockingCount === 0;
  ck('gate-t102-visual-96', 'gates', 'P1', t102Ok, t102j ? { exitCode: t102j.exitCode, failedBlockingCount: t102j.failedBlockingCount, visual: t102j.visual } : { status: t102.status });
  gates.t102 = t102j ? { visual: t102j.visual, failedBlockingCount: t102j.failedBlockingCount } : null;

  const t103 = runCmd('t103-audit', ['scripts/t103_audit.mjs']);
  const t103j = t103.json;
  ck('gate-t103-audit-34', 'gates', 'P1', t103.status === 0 && t103j && t103j.ok === true && t103j.total === 34 && t103j.passed === 34 && t103j.failed === 0, t103j ? { ok: t103j.ok, total: t103j.total, passed: t103j.passed, failed: t103j.failed } : { status: t103.status });
  gates.t103 = t103j ? { total: t103j.total, passed: t103j.passed, failed: t103j.failed } : null;

  const t103b = runCmd('t103b-audit', ['scripts/t103b_audit.mjs']);
  const t103bj = t103b.json;
  ck('gate-t103b-audit-83', 'gates', 'P1', t103b.status === 0 && t103bj && t103bj.ok === true && t103bj.total === 83 && t103bj.passed === 83 && t103bj.failed === 0, t103bj ? { ok: t103bj.ok, total: t103bj.total, passed: t103bj.passed, failed: t103bj.failed } : { status: t103b.status });
  gates.t103b = t103bj ? { total: t103bj.total, passed: t103bj.passed, failed: t103bj.failed } : null;

  const t90 = runCmd('t90-crosslink', ['tests/redteam/t90-crosslink.mjs', '--report', join(reportsDir, 't90.json')]);
  const t90j = t90.json;
  ck('gate-t90-crosslink', 'gates', 'P1', t90.status === 0 && t90j && t90j.ok === true && (!t90j.totals || !t90j.totals.failed), t90j ? { totals: t90j.totals, fingerprints: t90j.fingerprints } : { status: t90.status });
  gates.t90 = t90j ? t90j.totals || { ok: t90j.ok } : null;

  const t92 = runCmd('t92-export-replay', ['tests/redteam/t92-export-replay.mjs', '--report', join(reportsDir, 't92.json')]);
  const t92j = t92.json;
  ck('gate-t92-export-replay', 'gates', 'P1', t92.status === 0 && t92j && t92j.ok === true && t92j.failed === 0, t92j ? { total: t92j.total, passed: t92j.passed, failed: t92j.failed } : { status: t92.status });
  gates.t92 = t92j ? { total: t92j.total, passed: t92j.passed, failed: t92j.failed } : null;

  return gates;
}

// ---------- UI 段 ----------
async function runUI(progress) {
  const shotFiles = [];
  const VPS = [[1440, 900], [1024, 768], [768, 1024], [320, 640]];
  const ROLES = ['conductor', 'scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer'];
  const ZH = { conductor: '协调编排', scout: '证据侦察', methodologist: '研究设计', analyst: '数据分析', synthesizer: '证据链草稿', reviewer: '审稿' };
  const EN = { conductor: 'Conductor', scout: 'Scout', methodologist: 'Methodologist', analyst: 'Analyst', synthesizer: 'Synthesizer', reviewer: 'Reviewer' };

  const proc = spawn(chrome || '/opt/google/chrome/chrome', ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--disable-background-networking', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${mkdtempSync(join(tmpdir(), 't103c-'))}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let cdp;
  try {
    const udIdx = proc.spawnargs.findIndex((a) => String(a).startsWith('--user-data-dir='));
    const ud = String(proc.spawnargs[udIdx]).slice('--user-data-dir='.length);
    const pf = join(ud, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(pf)) { if (Date.now() - t0 > 20000) throw new Error('chrome start timeout'); await sleep(50); }
    const [port, wsPath] = readFileSync(pf, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${port}${wsPath}`);
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const sid = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    const send = (m, p = {}) => cdp.send(m, p, sid);
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    let consoleErrors = []; let pageErrors = []; let external = [];
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') consoleErrors.push(String((p.args || []).map((a) => a.value || a.description || '').join(' ')).slice(0, 200)); });
    cdp.on('Runtime.exceptionThrown', (p) => pageErrors.push(String(p.exceptionDetails && (p.exceptionDetails.exception && p.exceptionDetails.exception.description || p.exceptionDetails.text) || '').slice(0, 200)));
    cdp.on('Network.requestWillBeSent', (p) => { const u = String((p.request && p.request.url) || ''); if (u && !u.startsWith('file:') && !u.startsWith('data:')) external.push(u); });
    const resetCapture = () => { consoleErrors = []; pageErrors = []; external = []; };
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'eval'); return r.result ? r.result.value : undefined; };
    const waitFor = async (expr, desc, timeout = 30000) => { const t = Date.now(); while (Date.now() - t < timeout) { try { if (await ev(`Boolean(${expr})`)) return; } catch { /* retry */ } await sleep(30); } throw new Error('waitFor timeout: ' + desc); };
    const setViewport = async (w, h) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(130); };
    const KEYS = {
      ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 }, ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 }, Home: { key: 'Home', code: 'Home', vk: 36 }, End: { key: 'End', code: 'End', vk: 35 },
      Enter: { key: 'Enter', code: 'Enter', vk: 13 }, Space: { key: ' ', code: 'Space', vk: 32 }, Escape: { key: 'Escape', code: 'Escape', vk: 27 }, Tab: { key: 'Tab', code: 'Tab', vk: 9 }
    };
    const press = async (name, mods = 0) => { const k = KEYS[name] || { key: name, code: name, vk: 0 }; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: mods }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: mods }); await sleep(90); };
    const clickAt = async (x, y) => { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); await sleep(180); };
    const shot = async (name) => { try { const r = await send('Page.captureScreenshot', { format: 'png' }); if (r && r.data) { writeFileSync(join(shotsDir, name), Buffer.from(r.data, 'base64')); shotFiles.push(name); } } catch (e) { /* ignore */ } };
    await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + pageHelpers.toString() + ')();' });
    const navigate = async () => { await send('Page.navigate', { url: pathToFileURL(join(root, 'release/study-agent-harness.html')).href }); await waitFor("window.__harnessLazyReady === true && !!window.__t103c", 'lazy ready', 15000); await sleep(320); };
    const H = (fn, ...args) => ev(`window.__t103c.${fn}(${args.map((a) => JSON.stringify(a)).join(',')})`);
    const startDemo = async () => { await ev("document.getElementById('btnLoadDemo').click(); true"); };

    for (const [w, h] of VPS) {
      const tag = `${w}x${h}`;
      const desk = w >= 1200; const mid = w >= 768 && w < 1200; const narrow = w < 768;
      progress.push('viewport ' + tag);
      resetCapture();
      await setViewport(w, h);
      await navigate();
      const centerW0 = await ev("Math.round(document.getElementById('center').getBoundingClientRect().width)");

      // ---- 入口 / 侧栏 / 渐进披露 ----
      const base = await H('baseInfo');
      const baseNoDrawer = base;
      await H('ensureDrawer');
      const baseDrawer = await H('baseInfo');
      ck(`reg-entry-progressive-${tag}`, 'regression', 'P1', base.welcome.vis === true && base.welcome.detailsHidden === true && base.welcome.demoVis === true && base.welcome.demoDisabled === false && base.wbClosed === true && base.docOverflow <= 0, { welcome: base.welcome, wbClosed: base.wbClosed, overflow: base.docOverflow, shot: `${tag}-idle.png` });
      ck(`reg-no-auto-overlay-${tag}`, 'regression', 'P1', base.detailExists === false && base.collabExists === false && base.wbClosed === true && base.streamMsgs === 0, { detailExists: base.detailExists, collabExists: base.collabExists, wbClosed: base.wbClosed, streamMsgs: base.streamMsgs });
      ck(`reg-entry-cls-${tag}`, 'regression', 'P1', base.cls <= 0.001, { cls: base.cls });
      ck(`sidebar-6-real-controls-${tag}`, 'ui', 'P1', base.rows.length === 6 && base.rows.every((r) => r.wrapped && r.h >= 40 && r.al && r.ctrl === 'agentDetail' && r.exp === 'false' && r.cur === null) && base.listRole === 'list' && base.tabbable.length === 1 && base.rows.map((r) => r.role).join(',') === ROLES.join(',') && base.docOverflow <= 0 && base.storage[0] === 0 && base.storage[1] === 0, { listRole: base.listRole, rows: base.rows.map((r) => ({ role: r.role, tab: r.tab, h: r.h, al: r.al, ctrl: r.ctrl, exp: r.exp })), tabbable: base.tabbable });
      ck(`sidebar-collab-btn-${tag}`, 'ui', 'P1', Boolean(baseDrawer.btnCollab && baseDrawer.btnCollab.inView && baseDrawer.btnCollab.w > 0 && baseDrawer.btnCollab.h >= (w <= 1024 ? 40 : 32) && baseDrawer.btnCollab.haspopup === 'dialog' && baseDrawer.btnCollab.controls === 'collabPanel' && baseDrawer.btnCollab.expanded === 'false' && baseDrawer.docOverflow <= 0), { btn: baseDrawer.btnCollab, sideHead: baseDrawer.sideHead, docOverflow: baseDrawer.docOverflow });
      await shot(`${tag}-idle.png`);

      // ---- 键盘 roving（真实 CDP 按键）----
      await H('ensureDrawer');
      const kb = await ev(`(async()=>{
        const d=document.querySelector('.agent-open[data-agent-open="conductor"]'); d.focus(); await new Promise(r=>setTimeout(r,30));
        return document.activeElement && document.activeElement.getAttribute('data-agent-open');
      })()`);
      const kbSeq = { start: kb };
      await press('ArrowDown'); kbSeq.down1 = await ev("document.activeElement && document.activeElement.getAttribute('data-agent-open')");
      kbSeq.tabbable1 = await ev("[...document.querySelectorAll('#agentList .agent-open')].filter(b=>b.tabIndex===0).map(b=>b.getAttribute('data-agent-open'))");
      await press('End'); kbSeq.end = await ev("document.activeElement && document.activeElement.getAttribute('data-agent-open')");
      await press('End'); kbSeq.end2 = await ev("document.activeElement && document.activeElement.getAttribute('data-agent-open')");
      await press('Home'); kbSeq.home = await ev("document.activeElement && document.activeElement.getAttribute('data-agent-open')");
      await press('ArrowUp'); kbSeq.upTop = await ev("document.activeElement && document.activeElement.getAttribute('data-agent-open')");
      await press('End'); kbSeq.end3 = await ev("document.activeElement && document.activeElement.getAttribute('data-agent-open')");
      await press('Space'); await sleep(120);
      const spaceOpen = await ev("(()=>{const p=document.getElementById('agentDetail'); const r=document.querySelector('.agent-open[data-agent-open=\"reviewer\"]'); return {open:Boolean(p&&!p.hidden), title:document.getElementById('agentDetailTitle')&&document.getElementById('agentDetailTitle').textContent.trim(), activeId:document.activeElement&&document.activeElement.id, exp:r.getAttribute('aria-expanded'), cur:r.getAttribute('aria-current'), announce:document.getElementById('routeAnnounce').textContent.trim(), detailCreated:Boolean(p)};})()");
      await press('Escape'); await sleep(120);
      const spaceClose = await ev("(()=>{const p=document.getElementById('agentDetail'); const r=document.querySelector('.agent-open[data-agent-open=\"reviewer\"]'); return {open:Boolean(p&&!p.hidden), activeRole:document.activeElement&&document.activeElement.getAttribute('data-agent-open'), exp:r.getAttribute('aria-expanded'), cur:r.getAttribute('aria-current'), sidebarOpen:document.getElementById('sidebar').classList.contains('open'), inert:document.getElementById('app').hasAttribute('inert'), announce:document.getElementById('routeAnnounce').textContent.trim()};})()");
      await press('Home'); await press('Enter'); await sleep(120);
      const enterOpen = await ev("(()=>{const p=document.getElementById('agentDetail'); return {open:Boolean(p&&!p.hidden), title:document.getElementById('agentDetailTitle')&&document.getElementById('agentDetailTitle').textContent.trim(), activeId:document.activeElement&&document.activeElement.id};})()");
      await press('Escape'); await sleep(100);
      ck(`keyboard-roving-space-enter-${tag}`, 'ui', 'P1', kbSeq.start === 'conductor' && kbSeq.down1 === 'scout' && kbSeq.tabbable1.length === 1 && kbSeq.tabbable1[0] === 'scout' && kbSeq.end === 'reviewer' && kbSeq.end2 === 'reviewer' && kbSeq.home === 'conductor' && kbSeq.upTop === 'conductor' && kbSeq.end3 === 'reviewer' && spaceOpen.open && spaceOpen.detailCreated && spaceOpen.title.includes('审稿') && spaceOpen.activeId === 'agentDetailTitle' && spaceOpen.exp === 'true' && spaceOpen.cur === 'true' && /已打开 审稿 Reviewer 详情/.test(spaceOpen.announce) && !spaceClose.open && spaceClose.activeRole === 'reviewer' && spaceClose.exp === 'false' && spaceClose.cur === null && spaceClose.inert === false && (w <= 1023 ? spaceClose.sidebarOpen === true : true) && enterOpen.open && enterOpen.title.includes('协调编排') && enterOpen.activeId === 'agentDetailTitle', { kbSeq, spaceOpen, spaceClose, enterOpen });

      // ---- 空闲详情（scout）----
      await H('ensureDrawer');
      const openIdle = await H('openDetail', 'scout');
      const idle = await H('detailInfo');
      const idleScan = commonScan(idle.text || '');
      const idleHeadings = (idle.sections || []).map((s) => s.h);
      const idleRoles = (idle.sections || []).map((s) => s.key);
      const idleDup = /等待人工\s*·\s*等待人工/.test(idle.text || '');
      ck(`idle-detail-content-${tag}`, 'ui', 'P1', Boolean(openIdle && idle.open && (idle.text || '').includes('证据侦察') && (idle.text || '').includes('Scout') && (idle.text || '').includes('role=scout') && (idle.text || '').includes('职责与边界') && (idle.text || '').includes('边界：') && (idle.text || '').includes('当前任务 / 状态') && (idle.text || '').includes('尚未开始运行') && (idle.text || '').includes('触发阶段：阶段 02') && (idle.text || '').includes('尚未轮到') && (idle.text || '').includes('上下游交接') && (idle.text || '').includes('上游：阶段 01') && (idle.text || '').includes('下游：阶段 03') && ((idle.text || '').match(/由(本次)?运行记录映射/g) || []).length >= 3 && (idle.text || '').includes('离线 · 0 模型调用 · 不写浏览器存储') && !idleScan.banned && !idleScan.time && !idleScan.chat && idleHeadings.join('|') === '职责与边界|当前任务 / 状态|真实产出 由运行记录映射|上下游交接 由运行记录映射|动作' && idleRoles.join(',') === 'duties,current,outputs,handoff,actions' && idle.actions.map((a) => a.a).join(',') === 'demo,stage,collab' && !idleDup && idle.focusId === 'agentDetailTitle' && idle.focusInDetail && /已打开 证据侦察 Scout 详情/.test(idle.announce || '')), { headings: idleHeadings, roles: idleRoles, actions: idle.actions, scan: idleScan, dup: idleDup, focus: idle.focusId, text: (idle.text || '').slice(0, 500) });
      const idleRow = await ev("(()=>{const r=document.querySelector('.agent-open[data-agent-open=\"scout\"]'); return {exp:r.getAttribute('aria-expanded'), cur:r.getAttribute('aria-current'), tab:r.tabIndex};})()");
      const geomIdleOk = desk
        ? idle.mode === 'rail' && idle.rect.l >= 243 && idle.rect.l <= 245 && Math.abs(idle.rect.w - 380) <= 2 && idle.rect.t === 0 && idle.rect.b === h && idle.shadow === 'none' && idle.scrim === false && idle.appInert === false && idle.role === 'dialog' && idle.ariaModal === 'false' && idle.labelledby === 'agentDetailTitle'
        : idle.mode === 'modal' && idle.rect.l === 0 && idle.rect.w <= (narrow ? 360 : 400) && Math.abs(idle.rect.w - (narrow ? Math.min(w, 360) : Math.min(400, w - 24))) <= 1 && idle.scrim === true && idle.appInert === true && idle.appAria === 'true' && idle.role === 'dialog' && idle.ariaModal === 'true' && idle.labelledby === 'agentDetailTitle' && (narrow ? (idle.closeRect && idle.closeRect.w >= 40 && idle.closeRect.h >= 40 && idle.headerPos === 'sticky') : true);
      ck(`idle-detail-geometry-${tag}`, 'ui', 'P1', Boolean(geomIdleOk && idle.overflow <= 0 && idle.sw <= idle.cw + 1 && idle.storage[0] === 0 && idle.storage[1] === 0 && idleRow.exp === 'true' && idleRow.cur === 'true' && idleRow.tab === 0), { mode: idle.mode, rect: idle.rect, shadow: idle.shadow, scrim: idle.scrim, appInert: idle.appInert, ariaModal: idle.ariaModal, closeRect: idle.closeRect, headerPos: idle.headerPos, overflow: idle.overflow, row: idleRow });
      if (desk) ck(`idle-rail-no-center-shift-${tag}`, 'ui', 'P1', centerW0 === await ev("Math.round(document.getElementById('center').getBoundingClientRect().width)") && idle.wbClosed === true, { centerW0, wbClosed: idle.wbClosed });
      ck(`idle-detail-contrast-${tag}`, 'a11y', 'P1', (idle.contrast || []).length === 0, { violations: idle.contrast });
      const idleStyleOk = idle.style && idle.style.gradient === 0 && idle.style.backdrop === 0 && idle.style.shadows.length === 0 && idle.style.radiusOver.length === 0 && idle.style.smallFont === 0 && idle.style.heavyFont === 0 && idle.style.emoji === 0 && idle.style.pill999 === 0;
      ck(`idle-detail-v3-style-${tag}`, 'a11y', 'P1', Boolean(idleStyleOk), { style: idle.style });
      if (w <= 1024) {
        const touch = await ev("(()=>{const p=document.getElementById('agentDetail'); return [...p.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect(); return r.width>0&&r.height>0;}).map(b=>({t:b.textContent.trim().slice(0,14),h:Math.round(b.getBoundingClientRect().height),w:Math.round(b.getBoundingClientRect().width)}));})()");
        const badTouch = touch.filter((b) => b.h < 40);
        ck(`idle-detail-touch40-${tag}`, 'a11y', 'P1', badTouch.length === 0, { badTouch, total: touch.length });
      }
      await shot(`${tag}-idle-detail.png`);

      // Esc 关闭回焦
      await press('Escape'); await sleep(140);
      const idleClosed = await ev("(()=>{const p=document.getElementById('agentDetail'); const r=document.querySelector('.agent-open[data-agent-open=\"scout\"]'); return {open:Boolean(p&&!p.hidden), activeRole:document.activeElement&&document.activeElement.getAttribute('data-agent-open'), exp:r.getAttribute('aria-expanded'), cur:r.getAttribute('aria-current'), inert:document.getElementById('app').hasAttribute('inert'), sidebarOpen:document.getElementById('sidebar').classList.contains('open'), announce:document.getElementById('routeAnnounce').textContent.trim(), exp2:document.getElementById('btnCollabPanel').getAttribute('aria-expanded')};})()");
      ck(`idle-detail-esc-focus-return-${tag}`, 'ui', 'P1', !idleClosed.open && idleClosed.activeRole === 'scout' && idleClosed.exp === 'false' && idleClosed.cur === null && idleClosed.inert === false && (narrow ? idleClosed.sidebarOpen === true : true) && /已关闭 Agent 详情/.test(idleClosed.announce || ''), idleClosed);
      // 关闭按钮点击回焦
      await H('openDetail', 'conductor');
      const closeClick = await ev("(async()=>{const b=document.getElementById('agentDetailClose'); if(!b) return {found:false}; b.click(); await new Promise(r=>setTimeout(r,150)); const p=document.getElementById('agentDetail'); return {found:true, open:Boolean(p&&!p.hidden), activeRole:document.activeElement&&document.activeElement.getAttribute('data-agent-open')};})()");
      ck(`idle-detail-close-btn-return-${tag}`, 'ui', 'P1', closeClick.found && !closeClick.open && closeClick.activeRole === 'conductor', closeClick);

      // ---- 空闲协作面板 ----
      await H('ensureDrawer');
      const openCollabIdle = await H('openCollab');
      const ci = await H('collabInfo');
      const ciScan = commonScan(ci.text || '');
      const ciIds = (ci.nodes || []).map((n) => n.id).join(',');
      const ciStatuses = Object.fromEntries((ci.nodes || []).map((n) => [n.id, n.st]));
      const idleCollabOk = Boolean(openCollabIdle && ci.open && ci.dialogRole === 'dialog' && ci.ariaModal === 'true' && ci.labelledby === 'collabTitle' && ci.describedby === 'collabDesc' && (ci.desc || '').includes('由本次运行记录映射 · 不是实时对话') && ciIds === 'conductor,scout,methodologist,analyst,synthesizer,reviewer,gate' && ci.chain.join(',') === 'scout,methodologist,analyst,synthesizer,reviewer' && ciStatuses.conductor === '待命' && ciStatuses.scout === '待命' && ciStatuses.gate === '未到达' && ci.tl.map((t) => t.id).join(',') === 'stage-1,stage-2,stage-3,stage-4,stage-5,stage-6,stage-7,stage-gate' && (ci.text || '').includes('人工闸门（审稿 → 定稿之间）') && (ci.text || '').includes('不是第 7 个 Agent，也不是第 8 阶段') && (ci.text || '').includes('人工覆盖，不算系统通过') && (ci.text || '').includes('尚未开始运行') && !/art-[a-z-]+-v\d+|fnd-\d+|clm-\d+/.test(ci.text || '') && ci.gotoCount === 0 && ci.traceBtn === false && ci.evs.length === 0 && !ciScan.banned && !ciScan.time && !ciScan.chat && ci.nodes.filter((n) => n.id !== 'gate').every((n) => n.btns.some((b) => b.nodeDetail === n.id && b.t === '查看详情')) && ci.nodes.filter((n) => n.id === 'gate').every((n) => n.btns.length === 0), { nodes: ci.nodes.map((n) => n.id + ':' + n.st), chain: ci.chain, tl: (ci.tl || []).map((t) => t.id + ':' + t.state), gotoCount: ci.gotoCount, traceBtn: ci.traceBtn, scan: ciScan, text: (ci.text || '').slice(0, 500) });
      ck(`idle-collab-structure-${tag}`, 'ui', 'P1', idleCollabOk, { ids: ciIds, statuses: ciStatuses, tl: (ci.tl || []).map((t) => t.id + ':' + t.state), scan: ciScan });
      const collabGeomOk = desk ? (ci.rect.w <= 920 && Math.abs(ci.centeredDelta) <= 3 && ci.rect.h <= 780) : (mid ? (ci.rect.w <= 720 && ci.rect.h <= h) : (ci.rect.w === w && ci.rect.h === h));
      ck(`idle-collab-geometry-${tag}`, 'ui', 'P1', Boolean(collabGeomOk && ci.scrimVis && ci.appInert && ci.focusId === 'collabTitle' && ci.focusInDialog && ci.overflow <= 0 && ci.dialogSw <= ci.dialogCw + 1 && ci.storage[0] === 0 && ci.storage[1] === 0 && ci.btnExpanded === 'true' && ci.wbClosed === true), { rect: ci.rect, centeredDelta: ci.centeredDelta, scrim: ci.scrimVis, appInert: ci.appInert, focusId: ci.focusId, overflow: ci.overflow, dialogSw: ci.dialogSw, dialogCw: ci.dialogCw, btnExpanded: ci.btnExpanded });
      ck(`idle-collab-summary-dash-${tag}`, 'ui', 'P2', Boolean(ci.counts && ci.counts.artifacts === '产物 —' && ci.counts.evidence === '证据卡 —' && ci.counts.blockers === '待处理阻断 —' && ci.counts.decisions === '人工决定 —' && ci.counts.trace === '事件 —' && !/(证据卡 0|待处理阻断 0|事件 0 条|人工决定 0(?![\/\d]))/.test(ci.counts ? Object.values(ci.counts).join(' ') : '') && /—/.test(ci.counts ? Object.values(ci.counts).join(' ') : '')), { counts: ci.counts, expected: '设计 §3.4 空闲计数保留标签且为 —：产物 — / 证据卡 — / 待处理阻断 — / 人工决定 — / 事件 —' }, 'T103C-09');
      ck(`idle-collab-contrast-${tag}`, 'a11y', 'P1', (ci.contrast || []).length === 0, { violations: ci.contrast });
      const ciStyleOk = ci.style && ci.style.gradient === 0 && ci.style.backdrop === 0 && ci.style.shadows.filter((s) => !/t103-collab/.test(s.cls)).length === 0 && ci.style.radiusOver.length === 0 && ci.style.smallFont === 0 && ci.style.heavyFont === 0 && ci.style.emoji === 0 && ci.style.pill999 === 0;
      ck(`idle-collab-v3-style-${tag}`, 'a11y', 'P1', Boolean(ciStyleOk), { style: ci.style });
      if (w <= 1024) {
        const touch = await ev("(()=>{const p=document.getElementById('collabDialog'); return [...p.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect(); return r.width>0&&r.height>0;}).map(b=>({t:b.textContent.trim().slice(0,14),h:Math.round(b.getBoundingClientRect().height)}));})()");
        const badTouch = touch.filter((b) => b.h < 40);
        ck(`idle-collab-touch40-${tag}`, 'a11y', 'P1', badTouch.length === 0, { badTouch, total: touch.length });
      }
      await shot(`${tag}-idle-collab.png`);

      // 焦点陷阱（真实 Tab/Shift+Tab）
      await ev("document.getElementById('collabClose').focus(); true");
      await press('Tab', 8);
      const trapBack = await ev("(()=>{const a=document.activeElement; return {inDialog:document.getElementById('collabDialog').contains(a), id:a&&a.id, text:(a&&a.textContent||'').trim().slice(0,20)};})()");
      await press('Tab');
      const trapWrap = await ev("(()=>{const a=document.activeElement; return {inDialog:document.getElementById('collabDialog').contains(a), id:a&&a.id};})()");
      ck(`collab-focus-trap-${tag}`, 'a11y', 'P1', trapBack.inDialog && trapBack.id !== 'collabClose' && trapWrap.inDialog && trapWrap.id === 'collabClose', { trapBack, trapWrap });
      // 空白点击不关闭；遮罩/关闭按钮关闭并回焦
      const dr = ci.rect;
      await clickAt(Math.round(dr.l + 16), Math.round(dr.t + 16));
      const blankKept = await ev("!document.getElementById('collabPanel').hidden");
      const closePt = await ev("(()=>{const r=document.getElementById('collabClose').getBoundingClientRect(); return {x:Math.round(r.left+r.width/2), y:Math.round(r.top+r.height/2)};})()");
      const scrimPt = w >= 1200 ? { x: Math.round(dr.l / 2), y: Math.round(h / 2) } : { x: Math.round(w - 4), y: Math.round(h / 2) };
      if (narrow) await clickAt(closePt.x, closePt.y); else await clickAt(scrimPt.x, scrimPt.y);
      const afterScrim = await ev("(()=>{const c=document.getElementById('collabPanel'); const a=document.activeElement; return {open:!c.hidden, activeId:a&&a.id, inert:document.getElementById('app').hasAttribute('inert'), expanded:document.getElementById('btnCollabPanel').getAttribute('aria-expanded'), sidebarOpen:document.getElementById('sidebar').classList.contains('open')};})()");
      ck(`collab-blank-scrim-${tag}`, 'ui', 'P1', blankKept && !afterScrim.open && afterScrim.activeId === 'btnCollabPanel' && afterScrim.inert === false && afterScrim.expanded === 'false' && (narrow ? afterScrim.sidebarOpen === true : true), { blankKept, afterScrim, scrimPt, closePt, narrow });
      // 单弹层：collab 打开时 Ctrl+K / ? 不叠开
      await H('ensureDrawer'); await H('openCollab');
      await ev("window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true,cancelable:true})); window.dispatchEvent(new KeyboardEvent('keydown',{key:'?',bubbles:true,cancelable:true})); true"); await sleep(140);
      const singleC = await ev("(()=>({collab:!document.getElementById('collabPanel').hidden, palette:Boolean(document.getElementById('harnessPalette')&&!document.getElementById('harnessPalette').hidden), help:Boolean(document.getElementById('harnessHelp')&&!document.getElementById('harnessHelp').hidden)}))()");
      ck(`single-overlay-collab-blocks-palette-${tag}`, 'ui', 'P1', singleC.collab && !singleC.palette && !singleC.help, singleC);
      await press('Escape'); await sleep(140);

      // ---- 运行：running 采样 + 等待人工 ----
      await H('ensureDrawer');
      await startDemo();
      let runningSeen = false;
      let runDetail = null;
      for (let i = 0; i < 400; i += 1) {
        const st = await ev("document.getElementById('statusChip').textContent.trim()");
        if (/运行中/.test(st)) {
          runningSeen = true;
          if (i < 4) await shot(`${tag}-running.png`);
          const r = await ev(`(async()=>{ await window.__t103c.ensureDrawer(); const b=document.querySelector('.agent-open[data-agent-open="reviewer"]'); if(b) b.click(); await window.__t103c.sleep(25); const p=document.getElementById('agentDetail'); const st2=document.getElementById('statusChip').textContent.trim(); const out={status:st2, open:Boolean(p&&!p.hidden), text:p?window.__t103c.txt(p):''}; if(p&&!p.hidden){ const c=document.getElementById('agentDetailClose'); if(c) c.focus(); } return out; })()`);
          runDetail = r;
          if (r.open) await shot(`${tag}-running-detail.png`);
          break;
        }
        await sleep(12);
      }
      if (runningSeen && runDetail && runDetail.open && /运行中/.test(runDetail.status)) {
        ck(`running-detail-not-yet-${tag}`, 'ui', 'P1', /尚未轮到/.test(runDetail.text) && /阶段 06/.test(runDetail.text) && /触发：/.test(runDetail.text) && !/等待人工：\s*3/.test(runDetail.text), { status: runDetail.status, text: runDetail.text.slice(0, 320) });
        await press('Escape'); await sleep(100);
      } else {
        ck(`running-detail-not-yet-${tag}`, 'ui', 'P1', null, { note: '未在运行中窗口捕获 reviewer 详情（演示步进过快），等待态/空闲态已覆盖未轮到空态' });
        if (runDetail && runDetail.open) { await press('Escape'); await sleep(100); }
      }
      if (runDetail && runDetail.open) { await ev("(()=>{const p=document.getElementById('agentDetail'); if(p&&!p.hidden){ const c=document.getElementById('agentDetailClose'); if(c) c.click(); } return true;})()"); await sleep(120); }
      ck(`running-sidebar-state-${tag}`, 'ui', 'P1', runningSeen, { runningSeen, note: '演示运行窗口内状态包含 运行中' });
      await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", 'waiting human', 30000);
      await sleep(360);
      const waitRows = await H('baseInfo');
      ck(`waiting-sidebar-rerender-${tag}`, 'ui', 'P1', waitRows.rows.length === 6 && waitRows.rows.every((r) => r.wrapped) && waitRows.tabbable.length === 1 && waitRows.wbClosed === true && waitRows.storage[0] === 0 && waitRows.docOverflow <= 0, { rows: waitRows.rows.map((r) => r.role + ':' + r.ds + ':tab' + r.tab), tabbable: waitRows.tabbable, wbClosed: waitRows.wbClosed, overflow: waitRows.docOverflow });
      const rw = await H('realCounts');
      ck(`waiting-real-model-${tag}`, 'ui', 'P1', rw.findings === 5 && rw.gateCnt === 3 && rw.claims === 12 && rw.streamClaimsInCard === 12 && rw.draftCardId === false && rw.traceCnt === 41 && rw.artifacts === '6/7' && rw.decisions === 0 && /等待人工/.test(rw.status), rw);

      // ---- 等待态：六角色详情 ----
      const roleDetails = {};
      for (const role of ROLES) {
        await H('ensureDrawer');
        const opened = await H('openDetail', role);
        const di = await H('detailInfo');
        roleDetails[role] = di;
        const sc = commonScan(di.text || '');
        const actions = (di.actions || []).map((a) => a.a + ':' + a.t);
        const baseOk = Boolean(opened && di.open && (di.text || '').includes(ZH[role]) && (di.text || '').includes(EN[role]) && (di.text || '').includes('role=' + role) && (di.text || '').includes('职责与边界') && (di.text || '').includes('边界：') && (di.text || '').includes('当前任务 / 状态') && (di.text || '').includes('触发阶段：') && (di.text || '').includes('真实产出') && (di.text || '').includes('上下游交接') && ((di.text || '').match(/由(本次)?运行记录映射/g) || []).length >= 3 && (di.text || '').includes('离线 · 0 模型调用 · 不写浏览器存储') && !sc.banned && !sc.time && !sc.chat && di.focusId === 'agentDetailTitle' && di.focusInDetail && di.overflow <= 0 && di.sw <= di.cw + 1 && di.storage[0] === 0 && di.storage[1] === 0);
        ck(`waiting-detail-common-${role}-${tag}`, 'ui', 'P1', baseOk, { actions, scan: sc, focus: di.focusId, overflow: di.overflow, text: (di.text || '').slice(0, 260) });
        let roleOk = false;
        if (role === 'conductor') roleOk = (di.text || '').includes('art-mission-brief-v1') && (di.text || '').includes('等待人工 · 3 项待处理') && (di.text || '').includes('运行事件 41 条') && (di.text || '').includes('上游：人工闸门') && (di.text || '').includes('下游：导出研究档案') && !(di.text || '').includes('art-dossier-v1') && actions.includes('handle:去处理（3）') && actions.includes('artifacts:查看产物') && actions.includes('trace:查看事件') && actions.includes('collab:查看协作面板') && !actions.some((x) => x.startsWith('export') || x.startsWith('archive'));
        else if (role === 'scout') roleOk = (di.text || '').includes('art-evidence-set-v1') && (di.text || '').includes('证据卡 5') && (di.text || '').includes('非真实文献') && (di.text || '').includes('真实公开') && (di.text || '').includes('UCI Student Performance') && !/fnd-\d+/.test(di.text || '') && !/clm-\d+/.test(di.text || '') && actions.includes('evidence:查看证据') && actions.includes('artifacts:查看产物');
        else if (role === 'methodologist') roleOk = (di.text || '').includes('art-protocol-v1') && !(di.text || '').includes('证据卡 ') && !/fnd-\d+|clm-\d+/.test(di.text || '') && actions.includes('artifacts:查看产物');
        else if (role === 'analyst') roleOk = (di.text || '').includes('art-dataset-profile-v1') && (di.text || '').includes('art-analysis-v1') && !/fnd-\d+|clm-\d+/.test(di.text || '') && actions.includes('artifacts:查看产物');
        else if (role === 'synthesizer') roleOk = (di.text || '').includes('art-claim-ledger-v1') && (di.text || '').includes('art-draft-v1') && (di.text || '').includes('主张 12') && actions.includes('claims:查看主张') && actions.includes('artifacts:查看产物') && !/fnd-\d+/.test(di.text || '');
        else if (role === 'reviewer') roleOk = (di.text || '').includes('审稿发现 5 条') && (di.text || '').includes('待处理阻断 3 · 重要 2') && (di.text || '').includes('fnd-003') && (di.text || '').includes('fnd-004') && (di.text || '').includes('fnd-005') && (di.text || '').includes('fnd-001') && (di.text || '').includes('fnd-002') && actions.includes('gate:查看审稿发现') && actions.includes('handle:去处理（3）') && !/clm-\d+/.test(di.text || '');
        ck(`waiting-detail-role-${role}-${tag}`, 'ui', 'P1', roleOk, { role, actions, text: (di.text || '').slice(0, 600) });
        if (role === 'reviewer') ck(`waiting-detail-visible-enum-${tag}`, 'ui', 'P2', Boolean(!/overridden/.test(di.text || '') && !/无依据/.test(di.text || '') && /需补证据/.test(di.text || '')), { hasOverridden: /overridden/.test(di.text || ''), hasOldCat: /无依据/.test(di.text || ''), hasUnifiedCat: /需补证据/.test(di.text || ''), boundary: ((di.text || '').match(/边界：[^当]{0,120}/) || [''])[0] }, 'T103C-10');
        if (role === 'conductor' || role === 'reviewer' || role === 'synthesizer') await shot(`${tag}-waiting-detail-${role}.png`);
        if (role === 'conductor') {
          const dupOk = !/等待人工\s*·\s*等待人工/.test(di.text || '') && /等待人工闸门 · 等待你处理 3 项阻断/.test(di.text || '');
          ck(`waiting-detail-dup-wording-${tag}`, 'ui', 'P1', dupOk, { taskLine: ((di.text || '').match(/当前任务 \/ 状态[^本]{0,60}/) || [''])[0], chat: commonScan(di.text || '').chat }, 'T103C-02');
        }
        if (role !== 'conductor' && role !== 'reviewer') {
          const primary = (di.actions || []).find((a) => a.primary) || null;
          const expectPrimary = { scout: 'evidence', methodologist: 'artifacts', analyst: 'artifacts', synthesizer: 'claims' }[role];
          ck(`waiting-detail-primary-${role}-${tag}`, 'ui', 'P2', Boolean(primary && primary.a === expectPrimary), { primary: primary ? primary.a + ':' + primary.t : null, expect: expectPrimary }, 'T103C-05');
        }
        if (role === 'synthesizer') {
          const claimOk = (di.text || '').includes('clm-001') && /第 1 版/.test(di.text || '');
          ck(`waiting-detail-claims-list-${tag}`, 'ui', 'P1', claimOk, { hasClm001: (di.text || '').includes('clm-001'), hasVersion: /第 [12] 版/.test(di.text || ''), realStreamClaims: rw.claims, actions }, 'T103C-03');
        }
        if (role === 'conductor') {
          ck(`waiting-detail-contrast-${tag}`, 'a11y', 'P1', (di.contrast || []).length === 0, { violations: di.contrast });
          const stOk = di.style && di.style.gradient === 0 && di.style.backdrop === 0 && di.style.shadows.length === 0 && di.style.radiusOver.length === 0 && di.style.smallFont === 0 && di.style.heavyFont === 0 && di.style.emoji === 0 && di.style.pill999 === 0;
          ck(`waiting-detail-v3-style-${tag}`, 'a11y', 'P1', Boolean(stOk), { style: di.style });
        }
        await press('Escape'); await sleep(110);
      }
      // 关闭回焦（reviewer）
      const closeWait = await ev("(()=>{const p=document.getElementById('agentDetail'); return {open:Boolean(p&&!p.hidden), activeRole:document.activeElement&&document.activeElement.getAttribute('data-agent-open'), sidebarOpen:document.getElementById('sidebar').classList.contains('open'), inert:document.getElementById('app').hasAttribute('inert')};})()");
      ck(`waiting-detail-esc-focus-return-${tag}`, 'ui', 'P1', !closeWait.open && closeWait.activeRole === 'reviewer' && closeWait.inert === false && (narrow ? closeWait.sidebarOpen === true : true), closeWait);

      // ---- 等待态：协作面板（轨迹缓存未读取 → 真实降级）----
      await H('ensureDrawer');
      const openCw = await H('openCollab');
      const cw = await H('collabInfo');
      const cwScan = commonScan(cw.text || '');
      const nm = Object.fromEntries((cw.nodes || []).map((n) => [n.id, n]));
      const expectedNodeSt = { conductor: '等待人工', scout: '已完成', methodologist: '已完成', analyst: '已完成', synthesizer: '已完成', reviewer: '等待人工', gate: '等待人工' };
      const cwStructOk = Boolean(openCw && cw.open && cw.dialogRole === 'dialog' && cw.ariaModal === 'true' && cw.labelledby === 'collabTitle' && cw.describedby === 'collabDesc' && (cw.desc || '').includes('由本次运行记录映射 · 不是实时对话') && (cw.nodes || []).length === 7 && Object.keys(expectedNodeSt).every((k) => nm[k] && nm[k].st === expectedNodeSt[k]) && cw.chain.join(',') === 'scout,methodologist,analyst,synthesizer,reviewer' && cw.tl.map((t) => t.id).join(',') === 'stage-1,stage-2,stage-3,stage-4,stage-5,stage-6,stage-7,stage-gate' && cw.tlMap['stage-6'].state === '等待人工' && cw.tlMap['stage-gate'].state === '等待人工' && (cw.tlMap['stage-gate'].text || '').includes('等待人工 · 3 项待处理') && (cw.tlMap['stage-6'].text || '').includes('5 条发现') && cw.counts.artifacts === '产物 ' + rw.artifacts && cw.counts.evidence === '主张 12' && cw.counts.blockers === '待处理阻断 3' && /人工决定 0(\/3)?/.test(cw.counts.decisions || '') && cw.counts.trace === '事件 41 条' && (cw.text || '').includes('审稿拦下 3 处内容，处理前不能定稿') && (cw.text || '').includes('不是第 7 个 Agent，也不是第 8 阶段') && (cw.text || '').includes('人工覆盖，不算系统通过') && cw.gateBtns.includes('去处理（3）') && !cwScan.banned && !cwScan.time && !cwScan.chat && !cwScan.chatBubble && !cwScan.pct && cw.evs.length === 0 && cw.hint === true && (cw.hintText || '').includes('共 41 条') && cw.traceBtn === true);
      ck(`waiting-collab-structure-${tag}`, 'ui', 'P1', cwStructOk, { nodes: (cw.nodes || []).map((n) => n.id + ':' + n.st), counts: cw.counts, tl: (cw.tl || []).map((t) => t.id + ':' + t.state), hint: cw.hint, hintText: cw.hintText, gateBtns: cw.gateBtns, scan: cwScan, text: (cw.text || '').slice(0, 500) });
      const cwGeomOk = desk ? (cw.rect.w <= 920 && Math.abs(cw.centeredDelta) <= 3 && cw.rect.h <= 780) : (mid ? (cw.rect.w <= 720 && cw.rect.h <= h) : (cw.rect.w === w && cw.rect.h === h));
      ck(`waiting-collab-geometry-${tag}`, 'ui', 'P1', Boolean(cwGeomOk && cw.scrimVis && cw.appInert && cw.focusId === 'collabTitle' && cw.focusInDialog && cw.overflow <= 0 && cw.dialogSw <= cw.dialogCw + 1 && cw.storage[0] === 0 && cw.storage[1] === 0 && cw.btnExpanded === 'true'), { rect: cw.rect, centeredDelta: cw.centeredDelta, scrim: cw.scrimVis, appInert: cw.appInert, focusId: cw.focusId, overflow: cw.overflow, dialogSw: cw.dialogSw, dialogCw: cw.dialogCw });
      ck(`waiting-collab-dup-wording-${tag}`, 'ui', 'P1', !/等待人工\s*·\s*等待人工/.test(cw.text || '') && !/等待人工：\s*3 项阻断/.test(cw.text || ''), { conductorNode: (nm.conductor || {}).text || '' }, 'T103C-02');
      // 布局可读性（P1 挤压/溢出；P2 箭头省略）
      const partnerNodes = ['scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer'].map((r) => nm[r]).filter(Boolean);
      const minPartnerW = partnerNodes.length ? Math.min(...partnerNodes.map((n) => n.w)) : 0;
      const nodeOverflow = partnerNodes.filter((n) => n.sw > n.cw + 1).map((n) => ({ id: n.id, sw: n.sw, cw: n.cw }));
      const detailBtns = (specRole) => ((nm[specRole] || {}).btns || []).filter((b) => b.nodeDetail === specRole);
      const wrappedBtns = partnerNodes.map((n) => { const b = (n.btns || []).find((x) => x.nodeDetail === n.id); return { id: n.id, h: b ? b.h : 0, w: b ? b.w : 0 }; }).filter((x) => x.h > 40);
      const heightBtns = partnerNodes.flatMap((n) => (n.btns || []).filter((b) => b.t && b.t !== '查看详情' && b.t !== '去处理' && b.h > 40).map((b) => ({ id: n.id, t: b.t, h: b.h, w: b.w })));
      if (!narrow) {
        const minW = desk ? 100 : 110;
        ck(`waiting-collab-node-width-${tag}`, 'ui', 'P1', minPartnerW >= minW, { partnerWidths: partnerNodes.map((n) => n.id + ':' + n.w), minPartnerW, threshold: minW, arrows: cw.arrows.map((a) => a.label + ' ' + a.sw + '/' + a.cw) }, 'T103C-01');
        ck(`waiting-collab-node-overflow-${tag}`, 'ui', 'P1', nodeOverflow.length === 0, { nodeOverflow }, 'T103C-01');
        ck(`waiting-collab-action-wrap-${tag}`, 'ui', 'P1', wrappedBtns.length === 0 && heightBtns.length === 0, { wrappedDetailBtns: wrappedBtns, wrappedArtifactBtns: heightBtns }, 'T103C-01');
      } else {
        const narrowOk = partnerNodes.every((n) => n.w >= 240) && nodeOverflow.length === 0 && wrappedBtns.length === 0 && heightBtns.length === 0 && cw.arrows.every((a) => a.sw <= a.cw + 1);
        ck(`waiting-collab-narrow-layout-${tag}`, 'ui', 'P1', Boolean(narrowOk), { partnerWidths: partnerNodes.map((n) => n.id + ':' + n.w), nodeOverflow, wrappedBtns, heightBtns, arrows: cw.arrows }, 'T103C-01');
      }
      const ellipsized = (cw.arrows || []).filter((a) => a.label && a.sw > a.cw + 1);
      ck(`waiting-collab-arrow-labels-${tag}`, 'ui', 'P2', ellipsized.length === 0, { ellipsized: ellipsized.map((a) => ({ label: a.label, sw: a.sw, cw: a.cw, title: a.title })) }, 'T103C-01');
      ck(`waiting-collab-contrast-${tag}`, 'a11y', 'P1', (cw.contrast || []).length === 0, { violations: cw.contrast });
      const cwStyleOk = cw.style && cw.style.gradient === 0 && cw.style.backdrop === 0 && cw.style.shadows.filter((s) => !/t103-collab/.test(s.cls)).length === 0 && cw.style.radiusOver.length === 0 && cw.style.smallFont === 0 && cw.style.heavyFont === 0 && cw.style.emoji === 0 && cw.style.pill999 === 0;
      ck(`waiting-collab-v3-style-${tag}`, 'a11y', 'P1', Boolean(cwStyleOk), { style: cw.style });
      if (w <= 1024) {
        const touch = await ev("(()=>{const p=document.getElementById('collabDialog'); return [...p.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect(); return r.width>0&&r.height>0;}).map(b=>({t:b.textContent.trim().slice(0,14),h:Math.round(b.getBoundingClientRect().height)}));})()");
        const badTouch = touch.filter((b) => b.h < 40);
        ck(`waiting-collab-touch40-${tag}`, 'a11y', 'P1', badTouch.length === 0, { badTouch, total: touch.length });
      }
      await shot(`${tag}-waiting-collab.png`);
      await ev("(()=>{const d=document.getElementById('collabDialog'); d.scrollTop=d.scrollHeight; return d.scrollTop;})()"); await sleep(150);
      await shot(`${tag}-waiting-collab-bottom.png`);
      await ev("(()=>{const d=document.getElementById('collabDialog'); d.scrollTop=0; return true;})()"); await sleep(100);

      // 降级：时间线提示按钮 → 打开运行轨迹并聚焦首行
      const hintJump = await ev("(async()=>{const b=document.querySelector('#collabPanel [data-t103b-action=\"trace\"]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(700); const a=document.activeElement; const tab=document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]'); return {found:true, collabOpen:!document.getElementById('collabPanel').hidden, wbClosed:document.getElementById('app').classList.contains('wb-closed'), tab:tab?tab.getAttribute('data-wb-tab'):null, traceCount:document.querySelectorAll('#wbPanel .trace-item').length, focusInPanel:document.getElementById('wbPanel').contains(a), focusCls:a&&a.className, announce:document.getElementById('routeAnnounce').textContent.trim()};})()");
      ck(`waiting-collab-trace-hint-jump-${tag}`, 'ui', 'P1', Boolean(hintJump.found && !hintJump.collabOpen && hintJump.tab === 'trace' && hintJump.traceCount > 0 && hintJump.focusInPanel && /trace-item/.test(hintJump.focusCls || '')), hintJump);
      await ev("window.__t103c.closeWorkbench()");

      // 缓存后协作面板：真实事件明细 41 条，无时间戳
      await H('ensureDrawer');
      await H('openCollab');
      const cw2 = await H('collabInfo');
      const evSeqs = (cw2.evs || []).map((x) => Number((x.match(/^#(\d+)/) || [])[1] || 0));
      const evAsc = evSeqs.every((v, i) => i === 0 || v >= evSeqs[i - 1]) && evSeqs[0] === 1 && evSeqs[evSeqs.length - 1] === rw.traceCnt;
      const cw2Scan = commonScan(cw2.text || '');
      ck(`waiting-collab-events-after-cache-${tag}`, 'ui', 'P1', cw2.evs.length === rw.traceCnt && evAsc && /运行开始|阶段开始/.test(cw2.evs[0] || '') && !cw2Scan.time && !cw2Scan.banned && cw2.hint === false && cw2.evCount === rw.traceCnt, { evCount: cw2.evCount, traceCnt: rw.traceCnt, first: (cw2.evs[0] || '').slice(0, 80), last: (cw2.evs[cw2.evs.length - 1] || '').slice(0, 80), evAsc, scan: cw2Scan });
      // 节点 → 详情 → Esc 回协作并聚焦原节点
      const roundtrip = await ev("(async()=>{const nb=document.querySelector('#collabPanel [data-t103b-node-detail=\"methodologist\"]'); if(!nb) return {found:false}; nb.click(); await window.__t103c.sleep(180); const t=document.getElementById('agentDetailTitle')?document.getElementById('agentDetailTitle').textContent.trim():''; const detailOpen=!document.getElementById('agentDetail').hidden; const collabOpen=!document.getElementById('collabPanel').hidden; const esc=new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}); document.dispatchEvent(esc); await window.__t103c.sleep(220); const a=document.activeElement; return {found:true, detailOpen, collabOpen, title:t, backCollab:!document.getElementById('collabPanel').hidden, backDetail:!document.getElementById('agentDetail').hidden, focusNode:a&&a.getAttribute&&a.getAttribute('data-t103b-node-detail'), focusId:a&&a.id, inert:document.getElementById('app').hasAttribute('inert'), storage:[localStorage.length,sessionStorage.length]};})()");
      ck(`waiting-collab-node-detail-roundtrip-${tag}`, 'ui', 'P1', Boolean(roundtrip.found && roundtrip.detailOpen && !roundtrip.collabOpen && /研究设计 Methodologist/.test(roundtrip.title) && roundtrip.backCollab && !roundtrip.backDetail && roundtrip.focusNode === 'methodologist' && roundtrip.inert === true && roundtrip.storage[0] === 0), roundtrip);
      // 时间线「查看发现」→ 工作台闸门
      const tlGate = await ev("(async()=>{const b=document.querySelector('#collabPanel [data-t103b-tl=\"stage-6\"] [data-t103b-action=\"gate\"]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(700); const a=document.activeElement; const tab=document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]'); return {found:true, collabOpen:!document.getElementById('collabPanel').hidden, tab:tab?tab.getAttribute('data-wb-tab'):null, focusInPanel:document.getElementById('wbPanel').contains(a), announce:document.getElementById('routeAnnounce').textContent.trim()};})()");
      ck(`waiting-collab-timeline-gate-jump-${tag}`, 'ui', 'P1', Boolean(tlGate.found && !tlGate.collabOpen && tlGate.tab === 'gate' && tlGate.focusInPanel), tlGate);
      await ev("window.__t103c.closeWorkbench()");

      // ---- 动作跳转（1440 全覆盖；其余视口抽测）----
      if (desk) {
        const actArt = await ev("(async()=>{await window.__t103c.ensureDrawer(); await window.__t103c.openDetail('methodologist'); const b=document.querySelector('#agentDetail [data-t103b-action=\"artifacts\"]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(520); const row=document.querySelector('#wbPanel .artifact-row[data-artifact=\"protocol\"]'); const a=document.activeElement; return {found:true, detailOpen:!document.getElementById('agentDetail').hidden, wbClosed:document.getElementById('app').classList.contains('wb-closed'), tab:document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]').getAttribute('data-wb-tab'), rowPressed:row?row.getAttribute('aria-pressed'):null, focusInPanel:document.getElementById('wbPanel').contains(a), focusCls:a&&a.className, announce:document.getElementById('routeAnnounce').textContent.trim()};})()");
        ck('action-artifacts-jump-1440', 'ui', 'P1', Boolean(actArt.found && !actArt.detailOpen && !actArt.wbClosed && actArt.tab === 'artifacts' && actArt.rowPressed === 'true' && actArt.focusInPanel), actArt);
        await ev("window.__t103c.closeWorkbench()");
        const actEv = await ev("(async()=>{await window.__t103c.ensureDrawer(); await window.__t103c.openDetail('scout'); const b=document.querySelector('#agentDetail [data-t103b-action=\"evidence\"]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(620); const sub=document.querySelector('#wbPanel .sub-tab[aria-selected=\"true\"]'); const a=document.activeElement; return {found:true, tab:document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]').getAttribute('data-wb-tab'), sub:sub?sub.getAttribute('data-evidence-sub'):null, focusInPanel:document.getElementById('wbPanel').contains(a), focusCls:a&&a.className};})()");
        ck('action-evidence-jump-1440', 'ui', 'P1', Boolean(actEv.found && actEv.tab === 'evidence' && actEv.sub === 'evidences' && actEv.focusInPanel), actEv);
        await ev("window.__t103c.closeWorkbench()");
        const actCl = await ev("(async()=>{await window.__t103c.ensureDrawer(); await window.__t103c.openDetail('synthesizer'); const b=document.querySelector('#agentDetail [data-t103b-action=\"claims\"]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(720); const sub=document.querySelector('#wbPanel .sub-tab[aria-selected=\"true\"]'); const a=document.activeElement; return {found:true, tab:document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]').getAttribute('data-wb-tab'), sub:sub?sub.getAttribute('data-evidence-sub'):null, focusInPanel:document.getElementById('wbPanel').contains(a), focusCls:a&&a.className, text:(a&&a.textContent||'').replace(/\\s+/g,' ').trim().slice(0,40)};})()");
        ck('action-claims-jump-1440', 'ui', 'P1', Boolean(actCl.found && actCl.tab === 'evidence' && actCl.sub === 'claims' && actCl.focusInPanel), actCl);
        await ev("window.__t103c.closeWorkbench()");
        const actTr = await ev("(async()=>{await window.__t103c.ensureDrawer(); await window.__t103c.openDetail('reviewer'); const b=document.querySelector('#agentDetail [data-t103b-action=\"trace\"]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(720); const a=document.activeElement; return {found:true, tab:document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]').getAttribute('data-wb-tab'), focusInPanel:document.getElementById('wbPanel').contains(a), focusCls:a&&a.className, traceCount:document.querySelectorAll('#wbPanel .trace-item').length, announce:document.getElementById('routeAnnounce').textContent.trim()};})()");
        ck('action-trace-jump-1440', 'ui', 'P1', Boolean(actTr.found && actTr.tab === 'trace' && actTr.focusInPanel && actTr.traceCount > 0), actTr);
        await ev("window.__t103c.closeWorkbench()");
        await H('openDetail', 'reviewer');
        const cachedEv = await H('detailInfo');
        ck('detail-events-cached-real-1440', 'ui', 'P1', Boolean(cachedEv.open && /运行事件 41 条/.test(cachedEv.text || '') && /#31/.test(cachedEv.text || '') && /verify_claims/.test(cachedEv.text || '') && !TIME_RE.test(cachedEv.text || '')), { events: ((cachedEv.text || '').match(/运行事件 41 条.{0,220}/) || [''])[0] });
        // 决策 DEC-103C-01（T-103C follow-up）：P1（AC-05/AC-08）要求详情头部副标题显示 role=<role>，
        // 因此本项不再对整块详情文本禁用 role=reviewer；改为：
        //   1) 头部副标题必须显示 role=reviewer（P1 要求）；
        //   2) 事件明细/正文（不含 .t103b-sub 副标题）不得暴露原始枚举（overridden/major/no_evidence/role=/status=ok 等）；
        // 这是修正自相矛盾的断言定义，不是放宽覆盖：P1 要求 role= 仍在副标题被断言，原始枚举仍被断言禁止。
        const eventSecText = ((cachedEv.sections || []).find((s) => s.key === 'outputs') || {}).text || '';
        const rawEnumRe = /\b(no_evidence|overridden|major|blocker|minor|accept_fix|needs_evidence|untracked)\b|status=ok|role=/;
        const subOk = /role=reviewer/.test(cachedEv.subText || '');
        const bodyTokens = ((cachedEv.bodyText || '').match(new RegExp(rawEnumRe.source, 'g')) || []);
        const eventTokens = (eventSecText.match(new RegExp(rawEnumRe.source, 'g')) || []);
        ck('detail-events-visible-enum-1440', 'ui', 'P2', Boolean(subOk && !rawEnumRe.test(cachedEv.bodyText || '') && !rawEnumRe.test(eventSecText)), { subtitleOk: subOk, subtitle: cachedEv.subText, bodyTokens: bodyTokens.slice(0, 8), eventTokens: eventTokens.slice(0, 8), eventSample: eventSecText.slice(0, 280) }, 'T103C-10');
        await press('Escape'); await sleep(120);
        const actGate = await ev("(async()=>{await window.__t103c.ensureDrawer(); await window.__t103c.openDetail('reviewer'); const b=document.querySelector('#agentDetail [data-t103b-action=\"gate\"]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(720); const a=document.activeElement; return {found:true, tab:document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]').getAttribute('data-wb-tab'), focusInPanel:document.getElementById('wbPanel').contains(a), focusCls:a&&a.className};})()");
        ck('action-gate-jump-1440', 'ui', 'P1', Boolean(actGate.found && actGate.tab === 'gate' && actGate.focusInPanel), actGate);
        await ev("window.__t103c.closeWorkbench()");
        const actStage = await ev("(async()=>{await window.__t103c.ensureDrawer(); await window.__t103c.openDetail('scout'); const b=document.querySelector('#agentDetail [data-t103b-action=\"stage\"]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(300); const a=document.activeElement; return {found:true, detailOpen:!document.getElementById('agentDetail').hidden, focusCls:a&&a.className, focusStage:a&&a.getAttribute&&a.getAttribute('data-stage'), announce:document.getElementById('routeAnnounce').textContent.trim()};})()");
        ck('action-stage-jump-1440', 'ui', 'P1', Boolean(actStage.found && !actStage.detailOpen && /stage/.test(actStage.focusCls || '') && /已定位到 阶段/.test(actStage.announce || '')), actStage);
        const actCollab = await ev("(async()=>{await window.__t103c.ensureDrawer(); await window.__t103c.openDetail('conductor'); const b=document.querySelector('#agentDetail [data-t103b-action=\"collab\"]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(260); return {found:true, detailOpen:!document.getElementById('agentDetail').hidden, collabOpen:!document.getElementById('collabPanel').hidden, focusId:document.activeElement&&document.activeElement.id, inert:document.getElementById('app').hasAttribute('inert')};})()");
        ck('action-collab-from-detail-1440', 'ui', 'P1', Boolean(actCollab.found && !actCollab.detailOpen && actCollab.collabOpen && actCollab.focusId === 'collabTitle' && actCollab.inert), actCollab);
        await press('Escape'); await sleep(130);
      } else {
        // 其他视口：抽测查看产物动作可达
        const actArt = await ev("(async()=>{await window.__t103c.ensureDrawer(); await window.__t103c.openDetail('methodologist'); const b=document.querySelector('#agentDetail [data-t103b-action=\"artifacts\"]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(600); const row=document.querySelector('#wbPanel .artifact-row[data-artifact=\"protocol\"]'); return {found:true, tab:document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]').getAttribute('data-wb-tab'), rowPressed:row?row.getAttribute('aria-pressed'):null, focusInPanel:document.getElementById('wbPanel').contains(document.activeElement)};})()");
        ck(`action-artifacts-jump-${tag}`, 'ui', 'P1', Boolean(actArt.found && actArt.tab === 'artifacts' && actArt.rowPressed === 'true' && actArt.focusInPanel), actArt);
        await ev("window.__t103c.closeWorkbench()");
      }

      // ---- 协作面板「去处理」→ 真实闸门首个未处理动作按钮 ----
      await H('ensureDrawer');
      await H('openCollab');
      const gateJump = await ev("(async()=>{const b=document.querySelector('#collabPanel .t103b-gate [data-t103b-goto-gate]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(620); const a=document.activeElement; const g=document.getElementById('gateCard'); const gr=g?g.getBoundingClientRect():null; const openF=[...document.querySelectorAll('[data-decision-for][data-decision-status=\"open\"][data-decision-severity=\"blocker\"]')].map(x=>x.getAttribute('data-decision-for'))[0]; return {found:true, collabHidden:document.getElementById('collabPanel').hidden, activeTag:a&&a.tagName, activeAction:a&&a.getAttribute&&a.getAttribute('data-gate-action'), activeFinding:a&&a.getAttribute&&a.getAttribute('data-finding'), expectedFinding:openF, activeInGate:Boolean(a&&g&&g.contains(a)), gateInView:Boolean(gr&&gr.top<innerHeight&&gr.bottom>0), announce:document.getElementById('routeAnnounce').textContent.trim()};})()");
      ck(`waiting-collab-gate-jump-${tag}`, 'ui', 'P1', Boolean(gateJump.found && gateJump.collabHidden && gateJump.activeInGate && gateJump.activeAction && gateJump.expectedFinding && (gateJump.activeFinding === gateJump.expectedFinding || gateJump.activeAction) && gateJump.gateInView), gateJump);

      // ---- 处理人工闸门 → 完成/待定稿态 ----
      for (let guard = 0; guard < 8; guard += 1) {
        const r = await H('acceptOpenBlocker');
        if (r.done) break;
        if (!r.clicked) break;
        await sleep(120);
      }
      await waitFor("document.querySelector('#finalizeCard [data-export]') && !document.querySelector('#finalizeCard [data-export]').disabled", 'finalize ready', 20000);
      await sleep(380);
      const doneReal = await H('realCounts');
      ck(`done-real-model-${tag}`, 'ui', 'P1', /可定稿|待导出|已完成/.test(doneReal.status) && doneReal.gateCnt === 0 && doneReal.decisions === 3 && doneReal.traceCnt === 58 && doneReal.findings === 5 && doneReal.claims === 12, doneReal);
      // conductor done detail
      await H('ensureDrawer');
      await H('openDetail', 'conductor');
      const dc = await H('detailInfo');
      const dcScan = commonScan(dc.text || '');
      const dcActions = (dc.actions || []).map((a) => a.a + ':' + a.t);
      const dcOk = Boolean(dc.open && (dc.text || '').includes('art-dossier-v1') && (dc.text || '').includes('人工决定 3 条') && (dc.text || '').includes('已接受修改') && (dc.text || '').includes('运行事件 58 条') && !dcActions.some((x) => x.startsWith('handle')) && (dcActions.some((x) => x.startsWith('export')) || dcActions.some((x) => x.startsWith('archive'))) && (dc.text || '').includes('上下游交接') && (dc.text || '').includes('已交接') && !dcScan.banned && !dcScan.time && dc.focusId === 'agentDetailTitle' && dc.overflow <= 0);
      ck(`done-conductor-detail-${tag}`, 'ui', 'P1', dcOk, { status: doneReal.status, actions: dcActions, text: (dc.text || '').slice(0, 700) });
      await shot(`${tag}-done-detail.png`);
      await press('Escape'); await sleep(120);
      // synthesizer done detail
      await H('openDetail', 'synthesizer');
      const ds = await H('detailInfo');
      const dsActions = (ds.actions || []).map((a) => a.a + ':' + a.t);
      const dsOk = Boolean(ds.open && (ds.text || '').includes('art-draft-v2') && (ds.text || '').includes('art-claim-ledger-v2') && (ds.text || '').includes('主张 12') && (ds.text || '').includes('人工决定 3 条') && dsActions.includes('claims:查看主张') && dsActions.includes('artifacts:查看产物'));
      ck(`done-synthesizer-detail-${tag}`, 'ui', 'P1', dsOk, { actions: dsActions, text: (ds.text || '').slice(0, 700) });
      if (desk) ck('done-synthesizer-claims-version-1440', 'ui', 'P1', (ds.text || '').includes('clm-001') && /第 2 版/.test(ds.text || ''), { hasClm001: (ds.text || '').includes('clm-001'), hasV2Label: /第 2 版/.test(ds.text || '') }, 'T103C-03');
      await press('Escape'); await sleep(110);
      // reviewer done detail
      await H('openDetail', 'reviewer');
      const drv = await H('detailInfo');
      const drvOk = Boolean(drv.open && (drv.text || '').includes('审稿发现 5 条') && (drv.text || '').includes('人工决定 3 条') && (drv.text || '').includes('重要 2 保持公开披露') && (drv.text || '').includes('fnd-003') && (drv.text || '').includes('已接受修改') && !/fnd-003[^]{0,30}待处理/.test(drv.text || ''));
      ck(`done-reviewer-detail-${tag}`, 'ui', 'P1', drvOk, { text: (drv.text || '').slice(0, 700) });
      if (desk) {
        await press('Escape'); await sleep(120);
        await H('openDetail', 'conductor');
        const exBtn = await ev("(async()=>{const b=document.querySelector('#agentDetail [data-t103b-action=\"export\"]'); if(!b) return {found:false}; b.click(); await window.__t103c.sleep(420); const modals=[...document.querySelectorAll('.modal-backdrop')].filter(m=>!m.hidden && m.getBoundingClientRect().width>0); const m=modals[0]; const t=m?window.__t103c.txt(m):''; return {found:true, detailOpen:!document.getElementById('agentDetail').hidden, modalCount:modals.length, modalTextLen:t.length, hasSha:/[0-9a-f]{64}/.test(t), previewLen:(document.getElementById('exportPreview')||{}).textContent?document.getElementById('exportPreview').textContent.trim().length:0};})()");
        ck('done-export-action-1440', 'ui', 'P1', Boolean(exBtn.found && !exBtn.detailOpen && exBtn.modalCount === 1 && exBtn.modalTextLen > 0), exBtn);
        await press('Escape'); await sleep(200);
        await ev("(()=>{const ms=[...document.querySelectorAll('.modal-backdrop')].filter(m=>!m.hidden); if(ms.length){ const c=ms[0].querySelector('[data-close], .modal-close, button'); if(c) c.click(); } return ms.length;})()");
        await sleep(150);
      } else {
        await press('Escape'); await sleep(110);
      }
      // done collab
      await H('ensureDrawer');
      await H('openCollab');
      const cwd = await H('collabInfo');
      const nd = Object.fromEntries((cwd.nodes || []).map((n) => [n.id, n]));
      const cwdScan = commonScan(cwd.text || '');
      const cwdOk = Boolean(cwd.open && nd.conductor && (nd.conductor.st === '待定稿' || nd.conductor.st === '已完成') && ['scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer'].every((r) => nd[r] && nd[r].st === '已完成') && nd.gate && nd.gate.st === '已完成' && cwd.gotoCount === 0 && cwd.counts.blockers === '待处理阻断 0' && cwd.counts.decisions === '人工决定 3/3' && cwd.counts.trace === '事件 58 条' && cwd.tlMap['stage-gate'].state === '已完成' && /待导出|已完成/.test(cwd.tlMap['stage-7'].state) && (cwd.text || '').includes('art-dossier-v1') && (cwd.text || '').includes('人工决定 3 条 → 回到阶段 05 修订') && /复核 \/ 定稿 → 协调编排（art-(review|dossier)-v\d+）/.test(cwd.text || '') && !cwdScan.banned && !cwdScan.time && !cwdScan.chat);
      ck(`done-collab-${tag}`, 'ui', 'P1', cwdOk, { nodes: (cwd.nodes || []).map((n) => n.id + ':' + n.st), counts: cwd.counts, tl: (cwd.tl || []).map((t) => t.id + ':' + t.state), scan: cwdScan, text: (cwd.text || '').slice(0, 600) });
      const revNode = nd.reviewer || { text: '' };
      ck(`done-collab-reviewer-node-copy-${tag}`, 'ui', 'P2', /已接受修改|已解决/.test(revNode.text || '') && !/阻断 0/.test(revNode.text || ''), { reviewerNodeText: revNode.text }, 'T103C-11');
      await shot(`${tag}-done-collab.png`);
      await press('Escape'); await sleep(140);

      // ---- 单弹层 1440：详情打开时真实点击 #btnNew ----
      if (desk) {
        await ev("(()=>{const b=document.querySelector('.agent-open[data-agent-open=\"scout\"]'); b.click(); return true;})()"); await sleep(160);
        const nbPt = await ev("(()=>{const r=document.getElementById('btnNew').getBoundingClientRect(); return {x:Math.round(r.left+r.width/2), y:Math.round(r.top+r.height/2)};})()");
        await clickAt(nbPt.x, nbPt.y); await sleep(280);
        const overlap = await ev("(()=>{const d=document.getElementById('agentDetail'); const n=document.getElementById('newModal'); const visibleDialogs=[...document.querySelectorAll('[role=dialog]')].filter(x=>{const r=x.getBoundingClientRect(); return r.width>0&&r.height>0&&!x.closest('[hidden]');}).map(x=>({id:x.id, modal:x.getAttribute('aria-modal'), label:x.getAttribute('aria-labelledby')||x.getAttribute('aria-label')})); const a=document.activeElement; return {detailOpen:Boolean(d&&!d.hidden), newModalOpen:Boolean(n&&!n.hidden), visibleDialogs, focusInNewModal:Boolean(a&&n&&n.contains(a)), focusId:a&&a.id, appInert:document.getElementById('app').hasAttribute('inert'), storage:[localStorage.length,sessionStorage.length]};})()");
        ck('single-overlay-newmodal-1440', 'ui', 'P1', overlap.visibleDialogs.length === 1 && !(overlap.detailOpen && overlap.newModalOpen), overlap, 'T103C-04');
        await shot('1440-overlap-newmodal.png');
        await press('Escape'); await sleep(160);
        const afterEsc = await ev("({detailOpen:!document.getElementById('agentDetail').hidden, newModalOpen:!document.getElementById('newModal').hidden, appInert:document.getElementById('app').hasAttribute('inert'), focusId:document.activeElement&&document.activeElement.id})");
        ck('single-overlay-newmodal-esc-1440', 'ui', 'P1', !afterEsc.detailOpen && !afterEsc.newModalOpen && afterEsc.focusId === 'btnNew', { afterEsc }, 'T103C-04');
        await press('Escape'); await sleep(140);
        // 详情打开时命令面板/帮助不叠加
        await ev("(()=>{const b=document.querySelector('.agent-open[data-agent-open=\"scout\"]'); b.click(); return true;})()"); await sleep(150);
        await ev("window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true,cancelable:true})); window.dispatchEvent(new KeyboardEvent('keydown',{key:'?',bubbles:true,cancelable:true})); true"); await sleep(140);
        const sDetail = await ev("({detail:!document.getElementById('agentDetail').hidden, palette:Boolean(document.getElementById('harnessPalette')&&!document.getElementById('harnessPalette').hidden), help:Boolean(document.getElementById('harnessHelp')&&!document.getElementById('harnessHelp').hidden)})");
        ck('single-overlay-detail-blocks-palette-1440', 'ui', 'P1', sDetail.detail && !sDetail.palette && !sDetail.help, sDetail);
        await press('Escape'); await sleep(120);
        // 命令面板打开时点 Agent 行不打开详情
        await ev("window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true,cancelable:true})); true"); await sleep(180);
        const palOpen = await ev("Boolean(document.getElementById('harnessPalette')&&!document.getElementById('harnessPalette').hidden)");
        await ev("(()=>{const b=document.querySelector('.agent-open[data-agent-open=\"scout\"]'); if(b) b.click(); return true;})()"); await sleep(160);
        const sPal = await ev("({detail:Boolean(document.getElementById('agentDetail')&&!document.getElementById('agentDetail').hidden), palette:Boolean(document.getElementById('harnessPalette')&&!document.getElementById('harnessPalette').hidden)})");
        ck('single-overlay-palette-blocks-detail-1440', 'ui', 'P1', palOpen && !sPal.detail && sPal.palette, { palOpen, sPal });
        await press('Escape'); await sleep(120);

        // 工作台四页签回归
        await ev("(()=>{const app=document.getElementById('app'); if(app.classList.contains('wb-closed')) document.getElementById('btnWbToggle').click(); return true;})()"); await sleep(300);
        const wb = await ev("(async()=>{const out={}; for(const k of ['artifacts','evidence','gate','trace']){ const t=document.querySelector('#wbTabs [data-wb-tab=\"'+k+'\"]'); if(!t){out[k]={ok:false}; continue;} t.click(); await window.__t103c.sleep(260); const cur=document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]'); const p=document.getElementById('wbPanel'); out[k]={selected:Boolean(cur&&cur.getAttribute('data-wb-tab')===k), len:p?p.textContent.trim().length:0, tabText:t.textContent.replace(/[0-9]+/g,'').trim()}; } const fresh=document.querySelector('#wbTabs [data-wb-tab=\"artifacts\"]'); fresh.focus(); fresh.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true})); await window.__t103c.sleep(200); const sel1=document.querySelector('#wbTabs .wb-tab[aria-selected=\"true\"]'); return {tabs:[...document.querySelectorAll('#wbTabs [data-wb-tab]')].map(x=>x.getAttribute('data-wb-tab')+':'+x.textContent.replace(/[0-9/]+/g,'').trim()), panes:out, arrowSel:sel1?sel1.getAttribute('data-wb-tab'):null};})()");
        const catCopy = await ev("(() => { const roots=['stream','gateCard','wbPanel','wbTabs','blockerSummary','alertSlot'].map(id=>document.getElementById(id)).filter(Boolean); const t=roots.map(e=>e.textContent||'').join(' ').replace(/\\s+/g,' '); return { oldCat:(t.match(/无依据/g)||[]).length, newCat:(t.match(/需补证据/g)||[]).length }; })()");
        const wbTabsOk = wb.tabs.map((x) => x.split(':')[0]).join(',') === 'artifacts,evidence,gate,trace' && Object.values(wb.panes).every((p) => p.selected && p.len > 0) && wb.arrowSel === 'evidence' && catCopy.oldCat === 0 && catCopy.newCat > 0;
        ck('reg-workbench-4-tabs-1440', 'regression', 'P1', wbTabsOk, { ...wb, catCopy });
        await ev("window.__t103c.closeWorkbench()");
        await sleep(160);
        // 重新打开工作台看流式摘要折叠（渐进披露仍生效）
        const prog = await ev("(()=>{const cards=[...document.querySelectorAll('#streamInner > .msg')]; return {count:cards.length, collapsed:cards.filter(c=>c.classList.contains('t103-collapsed')).length, summaries:document.querySelectorAll('#streamInner .t103-summary').length, wbClosed:document.getElementById('app').classList.contains('wb-closed')};})()");
        ck('reg-progressive-summaries-1440', 'regression', 'P1', prog.count > 0 && prog.collapsed > 0 && prog.summaries > 0 && prog.wbClosed === true, prog);
      }

      // 视口级零错误/零外链/零存储
      ck(`zero-console-storage-external-${tag}`, 'ui', 'P0', consoleErrors.length === 0 && pageErrors.length === 0 && external.length === 0, { consoleErrors, pageErrors, external });

      // ---- 失败态（DOM 注入真实失败相形态；非真实失败运行）----
      resetCapture();
      await navigate();
      await H('ensureDrawer');
      await startDemo();
      await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", 'waiting for failure probe', 30000);
      await sleep(320);
      const inj = await H('injectFailure');
      const failStatusTxt = await ev("document.getElementById('statusChip').textContent.trim()");
      await H('ensureDrawer');
      await H('openDetail', 'conductor');
      const fd = await H('detailInfo');
      const fdActions = (fd.actions || []).map((a) => a.a + ':' + a.t);
      const fdChip = await ev("(()=>{const c=document.querySelector('#agentDetail .t103b-chip'); return c?c.textContent.trim():null;})()");
      ck(`failed-no-fake-actions-${tag}`, 'ui', 'P1', Boolean(fd.open && !fdActions.some((x) => x.startsWith('handle') || x.startsWith('export') || x.startsWith('archive') || x.startsWith('demo')) && fd.overflow <= 0), { actions: fdActions, statusRaw: failStatusTxt, text: (fd.text || '').slice(0, 400) });
      const failLeaderOk = fdChip === '运行失败' && /运行失败/.test(fd.text || '') && !/尚未轮到/.test(fd.text || '') && /demo_error|运行失败探针/.test(fd.text || '');
      ck(`failed-leader-status-${tag}`, 'ui', 'P2', failLeaderOk, { chip: fdChip, statusChip: failStatusTxt, injected: inj, text: (fd.text || '').slice(0, 500) }, 'T103C-06');
      await shot(`${tag}-failed-detail.png`);
      await press('Escape'); await sleep(120);
      await H('ensureDrawer');
      await H('openCollab');
      const fc = await H('collabInfo');
      const fcStatus = fc.nodeMap && fc.nodeMap.conductor ? fc.nodeMap.conductor.st : null;
      const fcGate = fc.nodeMap && fc.nodeMap.gate ? fc.nodeMap.gate.st : null;
      ck(`failed-collab-no-fake-${tag}`, 'ui', 'P1', Boolean(fc.open && fc.gotoCount === 0 && fc.overflow <= 0 && fc.dialogSw <= fc.dialogCw + 1 && (fcStatus === '运行失败' || /失败/.test(fc.text || ''))), { conductor: fcStatus, gate: fcGate, gotoCount: fc.gotoCount, summary: (fc.text || '').slice(0, 260) });
      ck(`failed-collab-leader-status-${tag}`, 'ui', 'P2', fcStatus === '运行失败' && (fc.text || '').includes('demo_error'), { conductor: fcStatus, gate: fcGate, alertShown: (fc.text || '').includes('demo_error') }, 'T103C-06');
      await shot(`${tag}-failed-collab.png`);
      await press('Escape'); await sleep(100);
      ck(`failed-zero-console-${tag}`, 'ui', 'P1', consoleErrors.length === 0 && pageErrors.length === 0 && external.length === 0, { consoleErrors, pageErrors, external });
    }

    // ---- 1440 专项：焦点环、方向键切换回焦、详情重绘焦点丢失、T-95 侧栏 aria-label ----
    resetCapture();
    await setViewport(1440, 900);
    await navigate();
    // 真实 Tab 焦点环 + 侧栏 Tab 顺序
    await ev("document.getElementById('btnNew').focus(); true");
    await press('Tab');
    const tab1 = await ev("(()=>{const a=document.activeElement; return {id:a&&a.id, role:a&&a.getAttribute&&a.getAttribute('data-agent-open'), tag:a&&a.tagName};})()");
    ck('sidebar-tab-order-1440', 'a11y', 'P2', tab1.role === 'conductor', { firstAfterBtnNew: tab1, expected: '设计 §2.2：#btnNew → 当前 Agent 行（实际先到 #btnCollabPanel）' }, 'T103C-14');
    if (tab1.role !== 'conductor') await press('Tab');
    const ring = await ev("(()=>{const a=document.activeElement; const cs=getComputedStyle(a); return {role:a&&a.getAttribute&&a.getAttribute('data-agent-open'), id:a&&a.id, match:a&&a.matches? a.matches(':focus-visible'):null, outlineStyle:cs.outlineStyle, outlineWidth:cs.outlineWidth, outlineColor:cs.outlineColor, outlineOffset:cs.outlineOffset};})()");
    ck('sidebar-focus-ring-1440', 'a11y', 'P1', Boolean(ring.role === 'conductor' && ring.outlineStyle === 'solid' && ring.outlineWidth === '2px' && ring.outlineColor === 'rgb(24, 24, 27)' && ring.outlineOffset === '2px'), ring);
    await press('Tab');
    const tabLeave = await ev("(()=>{const a=document.activeElement; return {isAgent:Boolean(a&&a.closest&&a.closest('.agent-open')), id:a&&a.id, tag:a&&a.tagName};})()");
    ck('sidebar-tab-leaves-list-1440', 'a11y', 'P1', !tabLeave.isAgent && Boolean(tabLeave.id || tabLeave.tag), tabLeave);

    // 方向键切换后 Esc 回焦
    await ev("(()=>{const b=document.querySelector('.agent-open[data-agent-open=\"conductor\"]'); b.focus(); b.click(); return true;})()"); await sleep(160);
    await ev("document.querySelector('.agent-open[data-agent-open=\"conductor\"]').focus(); true");
    await press('ArrowDown'); await sleep(180);
    const arrowSw = await ev("(()=>({title:document.getElementById('agentDetailTitle').textContent.trim(), detailOpen:!document.getElementById('agentDetail').hidden, activeRole:document.activeElement&&document.activeElement.getAttribute('data-agent-open'), announce:document.getElementById('routeAnnounce').textContent.trim(), conductorExp:document.querySelector('.agent-open[data-agent-open=\"conductor\"]').getAttribute('aria-expanded'), scoutExp:document.querySelector('.agent-open[data-agent-open=\"scout\"]').getAttribute('aria-expanded'), scoutCur:document.querySelector('.agent-open[data-agent-open=\"scout\"]').getAttribute('aria-current')}))()");
    ck('detail-arrow-switch-1440', 'ui', 'P1', Boolean(arrowSw.detailOpen && /证据侦察 Scout/.test(arrowSw.title) && arrowSw.activeRole === 'scout' && arrowSw.conductorExp === 'false' && arrowSw.scoutExp === 'true' && arrowSw.scoutCur === 'true' && /已切换到 证据侦察 Scout/.test(arrowSw.announce)), arrowSw);
    await press('Escape'); await sleep(160);
    const arrowClose = await ev("({activeRole:document.activeElement&&document.activeElement.getAttribute('data-agent-open'), activeId:document.activeElement&&document.activeElement.id})");
    ck('detail-arrow-switch-esc-focus-1440', 'ui', 'P2', arrowClose.activeRole === 'scout', arrowClose, 'T103C-08');

    // 侧栏 aria-label 重复措辞
    await navigate();
    await H('ensureDrawer');
    await startDemo();
    await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", 'waiting for aria probe', 30000); await sleep(320);
    const ariaDup = await ev("(()=>{const rows=[...document.querySelectorAll('#agentList .agent-row')].map(li=>({role:li.getAttribute('data-role'),al:(li.querySelector('.agent-open')||{getAttribute:()=>null}).getAttribute('aria-label'),txt:(li.querySelector('.agent-action')||{textContent:''}).textContent.replace(/\\s+/g,' ').trim()})); return rows;})()");
    const conductorAria = ariaDup.find((r) => r.role === 'conductor') || {};
    ck('sidebar-aria-label-dup-1440', 'ui', 'P1', !/等待人工\s*·\s*等待人工/.test(conductorAria.al || '') && !/等待人工\s*·\s*等待人工/.test(conductorAria.txt || ''), ariaDup, 'T103C-02');

    // 运行中焦点丢失（重绘）
    resetCapture();
    await navigate();
    await startDemo();
    await waitFor("document.getElementById('statusChip').textContent.includes('运行中')", 'running for focus probe', 10000);
    const focusLoss = await ev(`(async()=>{
      const b=document.querySelector('.agent-open[data-agent-open="scout"]'); b.click(); await window.__t103c.sleep(60);
      const close=document.getElementById('agentDetailClose'); if(close) close.focus();
      const samples=[]; for(let i=0;i<22;i++){ await window.__t103c.sleep(40); const a=document.activeElement; samples.push(a===close?'same':(a===document.body||!a?'BODY':(a.id||a.tagName))); if(document.getElementById('statusChip').textContent.includes('等待人工')) break; }
      return {samples, bodySamples:samples.filter(x=>x==='BODY').length, final:document.activeElement&&(document.activeElement.id||document.activeElement.tagName), status:document.getElementById('statusChip').textContent.trim()};
    })()`);
    ck('detail-focus-retained-during-rerender-1440', 'a11y', 'P2', focusLoss.bodySamples === 0, focusLoss, 'T103C-07');
    await press('Escape'); await sleep(100);

    // 方向键 Enter 在 idle 已验证；运行中 page exception 收集
    ck('special-zero-console-1440', 'ui', 'P1', consoleErrors.length === 0 && pageErrors.length === 0 && external.length === 0, { consoleErrors, pageErrors, external });

    // ---- reduced-motion ----
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await navigate();
    await H('ensureDrawer');
    await H('openDetail', 'scout');
    const rm1 = await ev("(()=>{const els=[document.getElementById('agentDetail'), document.getElementById('agentDetailScrim')].filter(Boolean); return els.map(el=>{const s=getComputedStyle(el); return {id:el.id, anim:s.animationName, animDur:s.animationDuration, trans:s.transitionDuration};});})()");
    await press('Escape'); await sleep(120);
    await H('openCollab');
    const rm2 = await ev("(()=>{const w=document.getElementById('collabPanel'); const els=[w, document.getElementById('collabDialog'), ...document.querySelectorAll('#collabDialog .t103b-node, #collabDialog .t103b-arrow, #collabDialog .t103b-timeline, #collabDialog *')].slice(0,120); return els.filter(Boolean).map(el=>{const s=getComputedStyle(el); return {id:el.id||'', cls:String(el.className||'').slice(0,24), anim:s.animationName, animDur:s.animationDuration, trans:s.transitionDuration};});})()");
    const rmBad1 = rm1.filter((x) => !(x.anim === 'none' && (x.animDur === '0s' || x.animDur === '0.001ms' || parseFloat(x.animDur) === 0) && (x.trans === '0s' || x.trans === '0.001ms' || parseFloat(x.trans) === 0)));
    const rmBad2 = rm2.filter((x) => !(x.anim === 'none' && (parseFloat(x.animDur) === 0 || x.animDur === '0s') && (parseFloat(x.trans) === 0 || x.trans === '0s')));
    ck('reduced-motion-1440', 'a11y', 'P1', rmBad1.length === 0 && rmBad2.length === 0 && rm1.length === 2, { detailBad: rmBad1, collabBad: rmBad2.slice(0, 6), detailSamples: rm1 });
    await press('Escape');
    await send('Emulation.setEmulatedMedia', { features: [] });
  } finally {
    try { if (cdp) cdp.close(); } catch { /* ignore */ }
    try { proc.kill('SIGKILL'); } catch { /* ignore */ }
    await sleep(120);
    try {
      const args = proc.spawnargs || [];
      const idx = args.findIndex((a) => String(a).startsWith('--user-data-dir='));
      if (idx >= 0) rmSync(String(args[idx]).slice('--user-data-dir='.length), { recursive: true, force: true });
    } catch { /* ignore */ }
  }
  return shotFiles;
}

// ---------- main ----------
async function main() {
  const progress = [];
  let fingerprints = {};
  if (has('static')) { progress.push('static'); fingerprints = runStatic(); }
  else {
    ['release/study-agent.html', 'release/study-agent-harness.html', 'release/study-agent-cloud.html', 'site/index.html'].forEach((f) => { const b = readFileSync(join(root, f)); const h = sha256(b); fingerprints[f] = { bytes: b.length, sha256: h, short: short(h) }; });
  }
  let shots = [];
  if (has('ui')) shots = await runUI(progress);
  let gates = {};
  if (has('gates')) { progress.push('gates'); gates = runGates(); }

  // 汇总 findings（只列有失败检查的）
  const findings = Object.keys(FINDINGS).map((id) => {
    const f = FINDINGS[id];
    const related = checks.filter((c) => c.finding === id);
    const failed = related.filter((c) => c.state === 'fail');
    return { id, severity: f.severity, title: f.title, file: f.file, expected: f.expected, actual: f.actual, repro: f.repro, suggestedTest: f.test, status: failed.length ? 'open' : (related.length ? 'closed' : 'not-triggered'), failedChecks: failed.map((c) => c.id), relatedChecks: related.map((c) => c.id) };
  }).filter((f) => f.status !== 'not-triggered');
  const failedIds = new Set(findings.flatMap((f) => f.failedChecks));
  const activeChecks = checks.filter((c) => !c.finding || failedIds.has(c.id)).map((c) => ({ ...c, failed: c.state === 'fail' }));
  const p0 = failOf('P0'); const p1 = failOf('P1'); const p2 = failOf('P2');
  const exitCode = (p0.length + p1.length > 0 || (strictP2 && p2.length > 0)) ? 1 : 0;
  const report = {
    ok: exitCode === 0, exitCode, generatedAt: new Date().toISOString(), baseline: 'origin/main 4af086c2c25f4c46162eee12be86a4ca320d6745', environment: { node: process.version, chrome: chrome || 'not-found', platform: process.platform },
    sections, progress, summary: { checksTotal: checks.length, passed: checks.filter((c) => c.state === 'pass').length, failed: checks.filter((c) => c.state === 'fail').length, notRun: checks.filter((c) => c.state === 'not-run').length, failedBySeverity: { P0: p0.length, P1: p1.length, P2: p2.length }, findings: { P0: findings.filter((f) => f.severity === 'P0' && f.status === 'open').length, P1: findings.filter((f) => f.severity === 'P1' && f.status === 'open').length, P2: findings.filter((f) => f.severity === 'P2' && f.status === 'open').length } },
    fingerprints, gates, findings, checks, shots, decisions: DECISIONS
  };
  writeFileSync(join(outDir, 't103c-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, exitCode, summary: report.summary, findings: findings.map((f) => ({ id: f.id, severity: f.severity, status: f.status, failedChecks: f.failedChecks })), gates: Object.fromEntries(Object.entries(gates).map(([k, v]) => [k, typeof v === 'object' && v && 'ok' in v ? { ok: v.ok } : v])), fingerprints, report: join(outDir, 't103c-report.json'), shots: shots.length }, null, 2));
  process.exitCode = exitCode;
}
main().catch((e) => { console.error(String(e && e.stack ? e.stack : e)); process.exit(1); });
