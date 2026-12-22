// T-111 独立红队验收：协作面板画布式实时流程图（真实 Chrome/CDP + 静态契约 + 外部回归门禁）。
// 独立编写，不依赖工程解释、不读取工程实现分支；只读仓库源码与 release/study-agent-harness.html。
// 只写 --out（默认 private/t111-canvas，已被 .gitignore 忽略）与可选 --shots-dir；不修改产品代码/src/web/site/release。
//
// 覆盖（对应任务书 §3/§4/§5 与派活 7 项）：
//  1) #collabPanel 7 节点严格顺序；.t103b-canvas 1440/1024/768 两列蛇形 + 闸门跨两列；320（<768 narrow）单列（已裁定口径）。
//  2) #collabEdges、6 条 path.t103b-edge（5 交接 + reviewer→gate）、4 marker/状态色、data-state 规则、wait/active 动画与 reduced-motion。
//  3) 5 个 .t103b-arrow 真实产物 ID（text===title）、未完成 label 空且隐藏、不省略 sw<=cw+1、位于对应连线中点附近。
//  4) 实时性：运行中自动重绘、等待态→完成态、resize/隐藏后打开重绘、多次重绘幂等无重复 SVG/badge/marker id、idle badge 隐藏且 path 全 pending、等待 conductor 文案。
//  5) 视觉/可访问性：四视口无横向溢出、节点宽度、4 状态边框色、按钮 ≤40 / ≤1024 ≥40、焦点陷阱与返回、320 抽屉、对比度、设计红线扫描。
//  6) 数据红线：无假数据/假消息/时间戳/百分比/聊天气泡、idle 无 art-*/fnd-*/clm-*、0 storage 写入、0 外链/外部请求、真实计数一致。
//  7) 回归：渐进披露、Agent 详情、工作台四页签、导出/回放、T-90/T-92、legacy/共享锁定文件不变、CSS 卫生与 gzip 预算、全量外部门禁。
//
// 状态口径：pass / fail / not-implemented / not-run。not-implemented 绝不计为通过；默认 P0/P1 fail 或 not-implemented → exit 1。
// 用法：
//   CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t111-canvas.mjs [--out <dir>] [--shots-dir <dir>]
//     [--sections all|static,ui,gates] [--strict] [--with-t103c-gates]

import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');

let outDir = join(root, 'private/t111-canvas');
let shotsDir = '';
let sections = ['static', 'ui', 'gates'];
let strictAll = false;
let viewportFilter = null;

for (let i = 2; i < process.argv.length; i += 1) {
  const a = process.argv[i];
  if (a === '--out') outDir = resolve(process.argv[++i]);
  else if (a === '--shots-dir') shotsDir = resolve(process.argv[++i]);
  else if (a === '--viewports') viewportFilter = new Set(String(process.argv[++i]).split(',').map(Number).filter(Boolean));
  else if (a === '--sections') {
    const v = String(process.argv[++i] || 'all');
    sections = v === 'all' ? ['static', 'ui', 'gates'] : v.split(',').map((s) => s.trim()).filter(Boolean);
  } else if (a === '--strict') strictAll = true;
  else if (a === '--with-t103c-gates') withT103cGates = true;
}
if (!shotsDir) shotsDir = join(outDir, 'shots');
const has = (s) => sections.includes(s);
const reportsDir = join(outDir, 'reports');
mkdirSync(shotsDir, { recursive: true });
mkdirSync(reportsDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const fileSha = (rel) => sha256(readFileSync(join(root, rel)));
const fileBytes = (rel) => statSync(join(root, rel)).size;
const gzip9 = (buf) => gzipSync(buf, { level: 9 }).length;
const normSpace = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

const LEGACY_SHA = '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba';
const CLOUD_SHA = '2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09';
const BASELINE_MAIN_SHORT = 'db33c92';
const BASELINE_MAIN_FULL = 'db33c922d457c5770427b9d3a87e05688167f2d5';

// T-110 origin/main@db33c92 锁定哈希（仓库为浅克隆，用固定指纹而非 git diff 历史验证禁区未改）。
const LOCKED_FILES = {
  'src/ui/app.js': 'd684ac03bd9df42b3dd905ba99f5ef0105509925a55a7e6a22f9d79df8d1fbe6',
  'src/ui/styles.css': '8f0f47591253d6341a18abedcbde485e8c3e986c28c7fdb04bab1521634f13ff',
  'src/ui/template.html': '360d36a86987adbd9e7f59e70970b05a769bdebd708037e7fb0f17d22655ffe9'
};
const LOCKED_TREES = {
  web: { count: 3, sha256: '51a6b459c25483a30383c9eedec030e8344ae315b5ad10ab609b4d81b3c1194f' },
  'src/harness': { count: 21, sha256: '68614b8a11bc0182ad29f7cd3adebe64b4f993f3d0ee53ebc6bd1ba2c41c427e' },
  'src/data': { count: 4, sha256: '4c75bec91f0a0c68d7e947e7eec1f20358d4cd31be4ff9abd1cc7cd7ec6457cb' }
};

const EXPECTED_NODE_ORDER = ['conductor', 'scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer', 'gate'];
const EXPECTED_CHAIN_ORDER = ['scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer'];
const HANDOFFS = [
  { idx: 0, src: 'conductor', dst: 'scout', srcStage: 1, label: 'art-mission-brief-v1' },
  { idx: 1, src: 'scout', dst: 'methodologist', srcStage: 2, label: 'art-evidence-set-v1' },
  { idx: 2, src: 'methodologist', dst: 'analyst', srcStage: 3, label: 'art-protocol-v1' },
  { idx: 3, src: 'analyst', dst: 'synthesizer', srcStage: 4, label: 'art-analysis-v1' },
  { idx: 4, src: 'synthesizer', dst: 'reviewer', srcStage: 5, label: 'art-draft-v1' }
];
const EXPECTED_PAIRS = [
  ...HANDOFFS.map((h) => ({ src: h.src, dst: h.dst, srcStage: h.srcStage, badgeIdx: h.idx })),
  { src: 'reviewer', dst: 'gate', srcStage: 6, badgeIdx: null }
];
const STATE_COLORS = {
  done: { hex: '#0B5E58', rgb: 'rgb(11, 94, 88)' },
  pending: { hex: '#A1A1AA', rgb: 'rgb(161, 161, 170)' },
  wait: { hex: '#92400E', rgb: 'rgb(146, 64, 14)' },
  active: { hex: '#18181B', rgb: 'rgb(24, 24, 27)' }
};
const NODE_BORDER_COLORS = {
  '运行中': 'rgb(24, 24, 27)',
  '等待人工': 'rgb(146, 64, 14)',
  '已完成': 'rgb(15, 118, 110)',
  default: 'rgb(228, 228, 231)'
};
const BANNED_TEXT_RE = /正在思考|正在输入|正在加载|预计剩余|模拟进度|模拟数据|假数据|假消息|假进度|假动效|示例事件|占位证据|聊天消息|AI 已批准|自动通过|已自动解决/;
const TIME_RE = /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}|\b\d{1,2}:\d{2}:\d{2}\b|\b20\d{2}[-/]\d{2}[-/]\d{2}\b/;
const CHAT_RE = /@\s*(Scout|Methodologist|Analyst|Synthesizer|Reviewer|Conductor|协调编排|证据侦察)|气泡|bubble|chat-bubble/i;
const IDLE_ID_RE = /art-[a-z0-9-]+|fnd-\d+|clm-\d+/i;

function findChrome() {
  const cands = [
    process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/local/bin/google-chrome',
    '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
  ].filter(Boolean);
  return cands.find((p) => existsSync(p)) || '';
}
const chrome = findChrome();

// ---------- 检查记录 ----------
const checks = [];
let domCanvasSeen = false;
let domSvgSeen = false;
const LEVEL_OF = { P0: 'blocker', P1: 'major', P2: 'minor' };

function ck(id, area, sev, ok, detail, findingId = null) {
  let state;
  if (ok === 'not-implemented') state = 'not-implemented';
  else if (ok === null || ok === undefined) state = 'not-run';
  else state = ok ? 'pass' : 'fail';
  const item = {
    id, area, section: area.startsWith('gate-') || area.startsWith('external-') ? 'gates' : (area === 'static' || area.startsWith('static-') ? 'static' : 'ui'),
    severity: sev, level: LEVEL_OF[sev] || 'major', state,
    ok: state === 'pass' ? true : (state === 'fail' ? false : null),
    detail: detail === undefined ? null : detail, finding: findingId
  };
  checks.push(item);
  if (state === 'fail') console.error('FAIL', id, `[${sev}]`, JSON.stringify(detail).slice(0, 420));
  else if (state === 'not-implemented') console.warn('NI  ', id, `[${sev}]`, JSON.stringify(detail).slice(0, 200));
}

const FINDINGS = {
  'T111-01': {
    severity: 'major', priority: 'P1', title: '协作画布网格与蛇形/单列布局未实现或不符合',
    file: 'src/ui/harness.js (renderCollab) / src/ui/harness.css (.t103b-canvas, .t103b-chain, .t103b-leader-row)',
    expected: '.t103b-canvas 为 2 列网格（1440/1024/768 mid）蛇形排列：r1 conductor|scout、r2 methodologist|analyst、r3 synthesizer|reviewer，gate 跨两列在第 4 行；<768 narrow 单列垂直（320 单列）；.t103b-leader-row/.t103b-chain/.t103b-arrows display:contents；窄屏单列选择器不新增重复选择器',
    repro: 'node tests/redteam/t111-canvas.mjs --sections static,ui；打开协作面板测量 .t103b-canvas grid-template-columns 与 7 个节点 rect',
    test: '保留 t111-canvas layout-* 断言（1440/1024/768 两列蛇形与跨列闸门、320(<768) 单列、display:contents、窄屏唯一选择器）'
  },
  'T111-02': {
    severity: 'major', priority: 'P1', title: 'SVG 连线层 / 6 条交接边 / 4 状态 marker 与颜色不合规',
    file: 'src/ui/harness.js (drawCollabEdges) / src/ui/harness.css (.t103b-edge)',
    expected: '#collabEdges 为画布内唯一 SVG（aria-hidden、focusable=false、z-index 0、pointer-events none），含 6 条 path.t103b-edge（5 交接 + reviewer→gate），data-state ∈ done/pending/wait/active，stroke/marker 色分别 #0B5E58/#A1A1AA/#92400E/#18181B，端点落在对应源/目标节点边界',
    repro: 'node tests/redteam/t111-canvas.mjs --sections ui；查看 edges-* 检查 detail 中的 paths/markers 与实际端点距离',
    test: '保留 edges-* 与 markers-* 断言（含 720 排列几何配对源/目标与 data-state 公式核对）'
  },
  'T111-03': {
    severity: 'major', priority: 'P1', title: '连线虚线/动画或 prefers-reduced-motion 降级不合规',
    file: 'src/ui/harness.css (.t103b-edge[data-state], @keyframes t103bDash)',
    expected: 'pending 虚线 3 4 无动画、done 实线无动画、wait/active 虚线 4 4 + t103bDash infinite 动画（1.2s/0.9s linear 且实际运行）；prefers-reduced-motion:reduce 下 animation 禁用且无运行中动画',
    repro: 'node tests/redteam/t111-canvas.mjs --sections ui；查看 edge-motion-* 与 reduced-motion-* 检查',
    test: '保留计算样式 + getAnimations() 运行态断言（普通与 reduced-motion 两种媒体）'
  },
  'T111-04': {
    severity: 'major', priority: 'P1', title: '边中点产物 ID 标签未实现或存在省略/假标签/旧内联箭头',
    file: 'src/ui/harness.js (arrowBadgeHTML/arrowLayerHTML, ARROW_SVG) / src/ui/harness.css (.t103b-arrow, .t103b-arrow-label)',
    expected: '5 个 .t103b-arrow[data-edge=0..4] 位于画布内，删除旧内联 SVG；等待态标签依次为 art-mission-brief-v1/art-evidence-set-v1/art-protocol-v1/art-analysis-v1/art-draft-v1，textContent===title；未完成 label 为空、pending 且 display:none；长 ID 换行不省略 sw<=cw+1、max-width:128px；位置在对应连线中点/行间中点附近且不压节点',
    repro: 'node tests/redteam/t111-canvas.mjs --sections ui；查看 badge-* 检查',
    test: '保留 badge-* 断言（真实 ID、title、隐藏、溢出、中点距离与间隙位置）'
  },
  'T111-05': {
    severity: 'major', priority: 'P1', title: '画布实时重绘 / resize / 打开后补绘 / 幂等性缺陷',
    file: 'src/ui/harness.js (renderCollab, openCollab, syncViewport, scheduleDrawEdges, drawCollabEdges)',
    expected: 'MutationObserver 运行流自动更新边状态与 badge；等待→完成态自动更新；resize 双向切换布局与坐标立即重算；面板隐藏时 resize 后打开仍按真实非 0 尺寸重绘；任意多次重绘后 #collabEdges/path/badge/marker id 不重复',
    repro: 'node tests/redteam/t111-canvas.mjs --sections ui；查看 rt-* / resize-* / reopen-* / idempotent-* 检查',
    test: '保留实时运行采样 + resize + 隐藏后重开 + 重绘风暴断言'
  },
  'T111-06': {
    severity: 'major', priority: 'P1', title: '节点状态边框色或 v3 视觉/对比度/触控红线违反',
    file: 'src/ui/harness.css / src/ui/harness.js',
    expected: '.t103b-node 边框色：运行中 #18181B、等待人工 #92400E、已完成 #0F766E、默认(待命等) #E4E4E7；面板内无 gradient/backdrop/999px/内部 shadow/radius>10/小字<12/字重≥700/emoji，文本对比度 ≥4.5（大字 ≥3），节点按钮高 ≤40 且 ≤1024 时全面板可见按钮高 ≥40',
    repro: 'node tests/redteam/t111-canvas.mjs --sections ui；查看 border-status-* / style-* / contrast-* / touch-* 检查',
    test: '保留计算样式扫描、对比度与按钮尺寸断言'
  },
  'T111-07': {
    severity: 'major', priority: 'P1', title: '溢出/节点宽度/对话框几何/320 抽屉/焦点管理回归',
    file: 'src/ui/harness.js / src/ui/harness.css',
    expected: '1440/1024/768/320 均无横向溢出，节点 scrollWidth<=clientWidth+1；节点宽 1440≥100、1024/768(mid 两列)≥110、320(<768 narrow 单列)≥240；对话框 wide≤920 居中高≤780、mid≤720、narrow(320) 全屏；320 抽屉可打开并进入全屏协作面板；Esc/关闭按钮回焦 #btnCollabPanel、Tab 焦点陷阱、focus-visible 焦点环、节点详情往返回焦',
    repro: 'node tests/redteam/t111-canvas.mjs --sections ui；查看 geom-* / focus-* / drawer-320-* 检查',
    test: '保留四视口几何/焦点/320 抽屉断言'
  },
  'T111-08': {
    severity: 'blocker', priority: 'P0', title: '数据与口径红线违反（假数据/时间戳/百分比/ID 泄漏/storage/外链/假计数）',
    file: 'src/ui/harness.js / 运行时 #collabPanel',
    expected: '只读真实运行 DOM 映射；禁止词、时间戳、百分比、聊天气泡为 0；idle 面板文本与 title 不含 art-*/fnd-*/clm-*；0 storage 写入与 0 外部请求；摘要计数、节点计数、闸门按钮 N 与真实运行 DOM 完全一致',
    repro: 'node tests/redteam/t111-canvas.mjs --sections ui,static；查看 redline-* / counts-* 检查',
    test: '保留数据红线与真值计数交叉核对'
  },
  'T111-09': {
    severity: 'blocker', priority: 'P0', title: '既有契约、legacy/共享禁区、预算/CSS 卫生或外部回归门禁未通过',
    file: 'release/study-agent.html, src/ui/*, web/*, src/harness/*, src/data/*, scripts/perf_budget.mjs, tests/**',
    expected: 'T-103B/C 保留契约（必需文案、chain 顺序、详情按钮/闸门按钮、时间线）与渐进披露/Agent 详情/工作台四页签/导出回放保持；legacy 699675B + 固定 sha256 不变；共享 app/styles/template、web/、src/harness/、src/data/ 哈希不变；gzip9 ≤223397 且余量 ≥1536B；CSS 卫生 dup≤479、overridden<297、important≤19；外部全量门禁全绿且计数不回退',
    repro: 'node tests/redteam/t111-canvas.mjs（全段）或查看 gates 报告与外部命令日志',
    test: '保留静态完整性/预算/卫生门禁与外部回归门禁检查'
  },
  'T111-10': {
    severity: 'major', priority: 'P1', title: '运行中打开协作面板并持续打开到等待人工时，节点/闸门/连线状态停留在「待命·尚未轮到」（不随终态自动重绘）',
    file: 'src/ui/harness.js:4199-4208 (roleStatus 只认「等待人工」不认 app 原文「等你拍板」), 4383-4388 (gateStateOf 同因), 5128-5132 (MutationObserver 仅观察 #streamInner childList)；src/ui/app.js:684,711 (#statusChip 原文为「等你拍板 · N 项」)；src/ui/harness.js:3441-3442 (T-95 异步改写为「等待人工 · N 项待处理」)',
    expected: '面板从运行中持续打开到等待人工且未手动关闭/重开时，7 节点 data-status-label 同步为 conductor=等待人工、scout..synthesizer=已完成、reviewer/gate=等待人工；conductor 文本匹配 /等待人工闸门 · 等待你处理 \\d+ 项阻断/（N=真实阻断数）；reviewer→gate 边自动变为 data-state="wait"（画布打开即真实反映闸门等待）',
    actual: '基线 db33c92 实测：runAndSample 中面板在运行中打开并保持打开，等待态截图与快照里节点全部显示「待命 / 尚未轮到…」，而同一时刻面板外 #statusChip 已是「等待人工 · 3 项待处理」、#stages 第 6 阶段为 waiting、闸门 openBlockers=3；关闭后重新打开面板则立即恢复正确状态（证明是自动重绘未触发/读取了 T-95 改写前的原文，而非真实模型如此）',
    repro: 'node tests/redteam/t111-canvas.mjs --sections ui；看 <vp>-rt-auto-update-wait-nodes-and-conductor-no-reopen 与 t111-<w>-wait.png（重开前的实时快照）。手工复现：空闲打开页面 → 点「运行内置演示」→ 运行中立即点「协作」保持面板打开直到「等待人工」→ 观察画布节点状态与时间线是否停在中途/待命',
    test: '保留 rt-auto-update-wait-nodes-and-conductor-no-reopen（不重开面板）+ rt-auto-update-to-wait-edges-no-reopen；建议工程让 roleStatus/gateStateOf 同时识别「等你拍板」并监听 #statusChip childList 与 #stages/#agentList 类名变化，或在 RAF 终态补一次幂等重绘'
  },
  'T111-11': {
    severity: 'major', priority: 'P1', title: '768/320 下从协作面板点「去处理（N）」跳转人工闸门后键盘焦点丢失到 BODY（1440/1024 正常）',
    file: 'src/ui/harness.js:4952-4963 (runGate 仅在 260ms 单次兜底聚焦且仅在 ae===body 时), 5080-5085；src/ui/app.js:3113-3137 (locateGate renderAll 后聚焦 .finding-head), 1471-1472 (renderStream 重建 #streamInner innerHTML)',
    expected: '从协作面板点击 [data-t103b-goto-gate] 后，协作面板关闭，且键盘焦点最终稳定落在可见人工闸门内可聚焦控件（如首个「接受修改」按钮或闸门标题），不回落到 document.body',
    actual: '基线 db33c92 干净页面独立复现：768×1024 与 320×640 下点击后 collabHidden=true，但在 50/150/250/400/550/800/1200ms 七个采样点 document.activeElement 均为 BODY（inGate=false、activeAction=null）；1440×900 与 1024×768 通过。键盘/读屏用户在窄屏跳转后丢失上下文。',
    repro: '干净页面 768×1024（或 320×640）→ 侧栏抽屉「协作」打开并关闭 → 运行内置演示到「等待人工」→ 再打开「协作」→ 点闸门节点「去处理（3）」→ 观察 document.activeElement 到 1200ms 仍为 BODY。或运行 t111-canvas.mjs --sections ui 看 <vp>-gate-goto-button-jump-and-focus',
    test: '保留 <vp>-gate-goto-button-jump-and-focus；建议工程在跳转完成后（等 stream 重建结束）以可见、可聚焦的 #gateCard 内动作按钮或带 tabindex=-1 的 #gateTitle 为目标做幂等聚焦并在下一帧复核'
  }
};

// ---------- 静态 CSS / JS 解析工具 ----------
function stripCssComments(css) {
  return String(css).replace(/\/\*[\s\S]*?\*\//g, '');
}

function parseCssRules(cssText, media = '') {
  const css = stripCssComments(cssText);
  const rules = [];
  let i = 0;
  let start = 0;
  while (i < css.length) {
    const ch = css[i];
    if (ch === '{') {
      const header = css.slice(start, i).trim();
      let depth = 1;
      let j = i + 1;
      while (j < css.length && depth > 0) {
        if (css[j] === '{') depth += 1;
        else if (css[j] === '}') depth -= 1;
        j += 1;
      }
      const body = css.slice(i + 1, j - 1);
      if (header) {
        if (header.startsWith('@media') || header.startsWith('@supports') || header.startsWith('@container') || header.startsWith('@layer')) {
          rules.push(...parseCssRules(body, header));
        } else if (header.startsWith('@keyframes')) {
          rules.push({ selector: header, selectors: [header], body, media, keyframes: true, full: header + '{' + body + '}' });
        } else {
          rules.push({ selector: header, selectors: header.split(',').map((s) => s.trim()).filter(Boolean), body, media, keyframes: false, full: header + '{' + body + '}' });
        }
      }
      i = j;
      start = j;
    } else {
      i += 1;
    }
  }
  return rules;
}

const normSel = (s) => String(s || '').replace(/\s+/g, '').replace(/"/g, "'");

function declSet(body) {
  const set = new Set();
  for (const part of String(body).split(';')) {
    const idx = part.indexOf(':');
    if (idx < 0) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).replace(/\s+/g, '').toLowerCase();
    if (prop) set.add(prop + ':' + val);
  }
  return set;
}

function findRules(rules, selectorMatcher, mediaMatch = null) {
  return rules.filter((r) => {
    if (r.keyframes) return false;
    if (mediaMatch === null && r.media) return false;
    if (mediaMatch !== null && !mediaMatch(r.media)) return false;
    return r.selectors.some((s) => selectorMatcher(normSel(s), s));
  });
}

function declValues(body) {
  const out = {};
  for (const part of String(body).split(';')) {
    const idx = part.indexOf(':');
    if (idx < 0) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    out[prop] = part.slice(idx + 1).trim().toLowerCase();
  }
  return out;
}

function extractFunctionBody(src, name) {
  const re = new RegExp('function\\s+' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\(');
  const m = re.exec(src);
  if (!m) return null;
  const open = src.indexOf('{', m.index);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < src.length; i += 1) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') {
      const q = c;
      i += 1;
      while (i < src.length && src[i] !== q) {
        if (src[i] === '\\') i += 1;
        i += 1;
      }
      continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i += 1;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
      i += 1;
      continue;
    }
    if (c === '{') depth += 1;
    else if (c === '}') {
      depth -= 1;
      if (depth === 0) return { body: src.slice(open + 1, i), start: m.index, end: i + 1 };
    }
  }
  return null;
}

function treeHash(relDir) {
  const files = [];
  (function walk(d) {
    for (const n of readdirSync(d).sort()) {
      const p = join(d, n);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else files.push(p);
    }
  })(join(root, relDir));
  const h = createHash('sha256');
  for (const f of files) {
    const rel = relative(root, f).split('\\').join('/');
    h.update(rel + '\0');
    h.update(readFileSync(f));
    h.update('\0');
  }
  return { count: files.length, sha256: h.digest('hex') };
}

// 与 scripts/perf_budget.mjs 完全一致的 CSS 卫生算法（独立复算，不依赖其阈值判断）。
function cssHygiene(file, refFiles) {
  const raw = stripCssComments(readFileSync(join(root, file), 'utf8'));
  const selectors = new Map();
  const seenProps = new Map();
  let overriddenDeclarations = 0;
  let rules = 0;
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(raw))) {
    const header = m[1].trim();
    if (!header || header.startsWith('@')) continue;
    const body = m[2];
    rules += 1;
    const parts = header.split(',').map((x) => x.trim()).filter(Boolean);
    for (const sel of parts) {
      selectors.set(sel, (selectors.get(sel) || 0) + 1);
      for (const decl of body.split(';')) {
        const idx = decl.indexOf(':');
        if (idx < 0) continue;
        const prop = decl.slice(0, idx).trim().toLowerCase();
        if (!prop || prop.startsWith('--')) continue;
        const key = sel + '|' + prop;
        if (seenProps.has(key)) overriddenDeclarations += 1;
        else seenProps.set(key, true);
      }
    }
  }
  let duplicateSelectors = 0;
  for (const c of selectors.values()) if (c > 1) duplicateSelectors += c - 1;
  const important = (raw.match(/!important/g) || []).length;
  const rootBlocks = (raw.match(/(?:^|[}\s]):root\s*\{/g) || []).length;
  const outlineNone = (raw.match(/outline\s*:\s*none/g) || []).length;
  const refText = refFiles.map((f) => readFileSync(join(root, f), 'utf8')).join('\n');
  const classTokens = new Set([...raw.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((x) => x[1]));
  const deadTokens = [...classTokens].filter((c) => !new RegExp(`(?<![\\w-])${c.replace(/[-]/g, '\\-')}(?![\\w-])`).test(refText));
  return { file, rules, duplicateSelectors, overriddenDeclarations, important, rootBlocks, outlineNone, deadTokens: deadTokens.length, deadSample: deadTokens.slice(0, 10) };
}

function detectStaticFeaturePresent() {
  const js = readText('src/ui/harness.js');
  const css = readText('src/ui/harness.css');
  const hasDraw = /function\s+drawCollabEdges\s*\(/.test(js) || /\bdrawCollabEdges\s*=\s*function/.test(js);
  const hasSchedule = /function\s+scheduleDrawEdges\s*\(/.test(js) || /\bscheduleDrawEdges\s*=\s*function/.test(js);
  return Boolean(hasDraw && hasSchedule && js.includes('collabEdges') && js.includes('t103b-canvas') && /\.t103b-canvas\s*[,{]/.test(css));
}

function collectFingerprints() {
  const out = {};
  for (const f of ['release/study-agent-harness.html', 'release/study-agent.html', 'release/study-agent-cloud.html', 'site/index.html']) {
    const b = readFileSync(join(root, f));
    out[f] = { bytes: b.length, gzip9: gzip9(b), sha256: sha256(b), short: sha256(b).slice(0, 8) + '…' + sha256(b).slice(-4) };
  }
  return out;
}

// ---------- 静态段 ----------
function runStatic() {
  const fp = collectFingerprints();
  const legacy = fp['release/study-agent.html'];
  ck('static-legacy-byte-identical', 'static', 'P0', legacy.bytes === 699675 && legacy.sha256 === LEGACY_SHA, { bytes: legacy.bytes, sha256: legacy.sha256 }, 'T111-09');

  const lockedBad = Object.keys(LOCKED_FILES).filter((f) => fileSha(f) !== LOCKED_FILES[f]).map((f) => ({ file: f, actual: fileSha(f), expected: LOCKED_FILES[f] }));
  const treeActual = {};
  const treeBad = [];
  for (const d of Object.keys(LOCKED_TREES)) {
    treeActual[d] = treeHash(d);
    if (treeActual[d].sha256 !== LOCKED_TREES[d].sha256 || treeActual[d].count !== LOCKED_TREES[d].count) treeBad.push({ dir: d, actual: treeActual[d], expected: LOCKED_TREES[d] });
  }
  ck('static-forbidden-dirs-and-shared-ui-unchanged', 'static', 'P0', lockedBad.length === 0 && treeBad.length === 0, { lockedBad, treeBad, treeActual }, 'T111-09');

  const cloud = fp['release/study-agent-cloud.html'];
  ck('static-cloud-release-unchanged', 'static', 'P1', cloud.bytes === 294813 && cloud.sha256 === CLOUD_SHA, { bytes: cloud.bytes, sha256: cloud.sha256 }, 'T111-09');

  const js = readText('src/ui/harness.js');
  const css = readText('src/ui/harness.css');
  const tpl = readText('src/ui/harness-template.html');
  const noStorageSrc = !/localStorage|sessionStorage|indexedDB/.test(js);
  const noHttpSrc = !/https?:\/\//.test(js);
  ck('static-harness-no-storage-no-http-literal', 'static', 'P0', noStorageSrc && noHttpSrc, { noStorageSrc, noHttpSrc, httpHits: (js.match(/https?:\/\/[^\s'"]{0,60}/g) || []).slice(0, 5), note: '注意：createElementNS("http://www.w3.org/2000/svg") 字面量也会命中禁止 http(s):// 规则，应以内联 SVG 字符串/innerHTML 构建' }, 'T111-08');

  // 任务书/节点契约静态符号
  const hasDraw = /function\s+drawCollabEdges\s*\(/.test(js) || /\bdrawCollabEdges\s*=\s*function/.test(js);
  const hasSchedule = /function\s+scheduleDrawEdges\s*\(/.test(js) || /\bscheduleDrawEdges\s*=\s*function/.test(js);
  const staticSymbols = {
    hasDraw, hasSchedule,
    hasCollabEdgesId: js.includes('collabEdges'),
    hasCanvasClass: js.includes('t103b-canvas'),
    hasArrowBadgeHTML: /arrowBadgeHTML/.test(js),
    hasArrowLayerHTML: /arrowLayerHTML/.test(js),
    hasOldArrowSvgSymbol: /\bARROW_SVG\b/.test(js),
    cssHasCanvas: /\.t103b-canvas\s*[,{]/.test(css)
  };
  const staticFeaturePresent = hasDraw && hasSchedule && staticSymbols.hasCollabEdgesId && staticSymbols.hasCanvasClass && staticSymbols.cssHasCanvas;
  ck('static-canvas-js-and-css-symbols', 'static', 'P1', staticFeaturePresent, staticSymbols, 'T111-01');
  ck('static-old-arrow-svg-removed-source', 'static', 'P1', !staticSymbols.hasOldArrowSvgSymbol, { hasArrowSvgSymbol: staticSymbols.hasOldArrowSvgSymbol }, 'T111-04');

  const renderBody = extractFunctionBody(js, 'renderCollab');
  const openBody = extractFunctionBody(js, 'openCollab');
  const syncBody = extractFunctionBody(js, 'syncViewport');
  const schedBody = extractFunctionBody(js, 'scheduleDrawEdges');
  const drawBody = extractFunctionBody(js, 'drawCollabEdges');
  const unhideIdx = openBody ? openBody.body.search(/\.hidden\s*=\s*false/) : -1;
  const lastSchedInOpen = openBody ? openBody.body.lastIndexOf('scheduleDrawEdges') : -1;
  const hooks = {
    renderCallsSchedule: Boolean(renderBody && /scheduleDrawEdges\s*\(/.test(renderBody.body)),
    openCallsAfterUnhide: Boolean(openBody && unhideIdx >= 0 && lastSchedInOpen > unhideIdx),
    syncViewportCallsSchedule: Boolean(syncBody && /scheduleDrawEdges\s*\(/.test(syncBody.body)),
    scheduleUsesRafDedup: Boolean(schedBody && /requestAnimationFrame/.test(schedBody.body) && /scheduleDrawEdges\s*\(/.test(schedBody.body) === false),
    drawBodyLength: drawBody ? drawBody.body.length : 0,
    openHiddenBranchInSync: Boolean(syncBody && /state\.panel\s*===\s*'collab'/.test(syncBody.body))
  };
  hooks.scheduleUsesRafDedup = Boolean(schedBody && /requestAnimationFrame/.test(schedBody.body));
  ck('static-schedule-draw-hooks-in-render-open-sync', 'static', 'P1', hooks.renderCallsSchedule && hooks.openCallsAfterUnhide && hooks.syncViewportCallsSchedule && hooks.scheduleUsesRafDedup, hooks, 'T111-05');

  // CSS 契约逐条解析（非字符串子串宽松匹配）
  const rules = parseCssRules(css);
  const compactCss = css.replace(/\s+/g, '').toLowerCase();
  const findOne = (selNorm, mediaMatch = null) => findRules(rules, (ns) => ns === selNorm || ns.endsWith(selNorm), mediaMatch)[0] || null;

  const canvasRule = findRules(rules, (ns) => ns === '.t103b-canvas')[0] || null;
  const canvasDecls = canvasRule ? declSet(canvasRule.body) : new Set();
  const canvasCssChecks = {
    found: Boolean(canvasRule),
    position: canvasDecls.has('position:relative'),
    grid: canvasDecls.has('display:grid'),
    twoCol: canvasDecls.has('grid-template-columns:repeat(2,minmax(0,1fr))'),
    overflow: canvasDecls.has('overflow:hidden'),
    radius: canvasDecls.has('border-radius:10px'),
    bg: canvasDecls.has('background:#fafafa') || canvasDecls.has('background-color:#fafafa'),
    align: Boolean(canvasRule && canvasDecls.has('align-items:stretch'))
  };
  ck('static-css-canvas-base-grid-rule', 'static', 'P1', canvasCssChecks.found && canvasCssChecks.position && canvasCssChecks.grid && canvasCssChecks.twoCol && canvasCssChecks.overflow && canvasCssChecks.radius && canvasCssChecks.bg, canvasCssChecks, 'T111-01');

  const dispContents = (sel) => {
    const r = findRules(rules, (ns) => ns === sel)[0];
    return Boolean(r && declSet(r.body).has('display:contents'));
  };
  const displayContentsInfo = { leaderRow: dispContents('.t103b-leader-row'), chain: dispContents('.t103b-chain'), arrows: dispContents('.t103b-arrows') };
  ck('static-css-wrappers-display-contents', 'static', 'P1', displayContentsInfo.leaderRow && displayContentsInfo.chain && displayContentsInfo.arrows, displayContentsInfo, 'T111-01');

  const narrowCanvasRules = findRules(rules, (ns) => ns.includes('[data-t103b-size=') && ns.includes('.t103b-canvas'), (m) => m.includes('max-width') || m === '');
  const narrowCanvasTop = narrowCanvasRules.filter((r) => normSel(r.selector).includes('narrow'));
  const narrowCanvasOk = narrowCanvasTop.some((r) => declSet(r.body).has('grid-template-columns:minmax(0,1fr)'));
  const narrowGateOk = findRules(rules, (ns) => ns.includes('narrow') && ns.includes('.t103b-canvas') && ns.includes('.t103b-gatebox')).some((r) => declSet(r.body).has('grid-column:auto'));
  const baseGateRule = findRules(rules, (ns) => ns === '.t103b-gatebox')[0];
  const baseGateSpans = Boolean(baseGateRule && (/grid-column\s*:\s*1\s*\/\s*-1/.test(baseGateRule.body) || (/grid-column-start\s*:\s*1\b/.test(baseGateRule.body) && /grid-column-end\s*:\s*-1\b/.test(baseGateRule.body))));
  const mediaDupCanvas = findRules(rules, (ns) => ns === '.t103b-canvas', (m) => Boolean(m)).length;
  ck('static-css-narrow-single-col-and-gate-span', 'static', 'P1', narrowCanvasOk && narrowGateOk && baseGateSpans && mediaDupCanvas === 0, { narrowCanvasOk, narrowGateOk, baseGateSpans, mediaDupCanvas, narrowSelectors: narrowCanvasTop.map((r) => r.selector) }, 'T111-01');

  // 边 CSS 与 4 状态 + keyframes
  const edgeBase = findRules(rules, (ns) => ns === '.t103b-edge')[0];
  const edgeBaseD = edgeBase ? declSet(edgeBase.body) : new Set();
  const edgeCss = { base: edgeBaseD.has('fill:none') && edgeBaseD.has('stroke-width:1.5') && edgeBaseD.has('stroke-linecap:round') && edgeBaseD.has('stroke-linejoin:round') };
  for (const st of ['pending', 'done', 'wait', 'active']) {
    const r = findRules(rules, (ns) => ns.endsWith("[data-state='" + st + "']") && (ns.includes('t103b-edge') || ns.startsWith("[data-state='")))[0];
    edgeCss[st] = r ? declValues(r.body) : null;
  }
  const kv = rules.find((r) => r.keyframes && r.selector.replace(/\s+/g, '').toLowerCase() === '@keyframes t103bDash'.replace(/\s+/g, '').toLowerCase());
  const kvOk = Boolean(kv && /stroke-dashoffset\s*:\s*-16/.test(kv.body));
  const dashNums = (s) => (String(s || '').match(/-?\d+(\.\d+)?/g) || []).map(Number);
  const pD = edgeCss.pending || {};
  const dD = edgeCss.done || {};
  const wD = edgeCss.wait || {};
  const aD = edgeCss.active || {};
  const pDash = dashNums(pD['stroke-dasharray']);
  const wDash = dashNums(wD['stroke-dasharray']);
  const aDash = dashNums(aD['stroke-dasharray']);
  const animIs = (d, durRe) => (/t103bdash/i.test(d.animation || '') || /t103bdash/i.test(d['animation-name'] || '')) && (durRe.test(d.animation || '') || durRe.test(d['animation-duration'] || ''));
  const edgeCssOk = edgeCss.base &&
    String(pD.stroke || '').toLowerCase() === '#a1a1aa' && pDash[0] === 3 && pDash[1] === 4 &&
    String(dD.stroke || '').toLowerCase() === '#0b5e58' &&
    String(wD.stroke || '').toLowerCase() === '#92400e' && wDash[0] === 4 && wDash[1] === 4 && animIs(wD, /1\.2s/) &&
    String(aD.stroke || '').toLowerCase() === '#18181b' && aDash[0] === 4 && aDash[1] === 4 && animIs(aD, /(\.9|0\.9)s/) &&
    kvOk;
  ck('static-css-edge-4-states-and-keyframes', 'static', 'P1', edgeCssOk, { ...edgeCss, keyframesOk: kvOk }, 'T111-02');

  // 节点 4 状态边框色规则（3 显式 + 默认）
  const borderRules = {};
  for (const st of ['运行中', '等待人工', '已完成']) {
    const r = findRules(rules, (ns) => ns.includes('.t103b-node[data-status-label=' + "'" + st + "'" + ']') && ns.includes('.t103b-canvas'))[0] ||
      findRules(rules, (ns) => ns.includes('.t103b-node[data-status-label=' + "'" + st + "'" + ']'))[0];
    borderRules[st] = r ? declValues(r.body)['border-color'] || null : null;
  }
  const borderCssOk = borderRules['运行中'] === '#18181b' && borderRules['等待人工'] === '#92400e' && borderRules['已完成'] === '#0f766e';
  ck('static-css-node-status-border-colors', 'static', 'P1', borderCssOk, { borderRules, expected: { '运行中': '#18181b', '等待人工': '#92400e', '已完成': '#0f766e', default: '#e4e4e7（继承 .t103b-node 基础边框）' } }, 'T111-06');

  // 箭头 badge CSS 与 label 换行不省略；旧 svg 旋转与窄屏旧箭头规则清除
  const arrowRule = findRules(rules, (ns) => ns === '.t103b-arrow')[0];
  const arrowD = arrowRule ? declSet(arrowRule.body) : new Set();
  const arrowVals = arrowRule ? declValues(arrowRule.body) : {};
  const arrowPendingRule = findRules(rules, (ns) => ns === ".t103b-arrow[data-state='pending']")[0];
  const arrowLabelRule = findRules(rules, (ns) => ns === '.t103b-arrow-label')[0];
  const labelD = arrowLabelRule ? declSet(arrowLabelRule.body) : new Set();
  const labelVals = arrowLabelRule ? declValues(arrowLabelRule.body) : {};
  const arrowSvgRules = findRules(rules, (ns) => ns.includes('.t103b-arrow') && ns.endsWith('svg'));
  const narrowArrowRules = findRules(rules, (ns) => ns.includes('narrow') && ns.includes('.t103b-arrow'));
  const badgeCssInfo = {
    arrowFound: Boolean(arrowRule),
    pos: arrowD.has('position:absolute'),
    z2: arrowD.has('z-index:2'),
    maxW128: arrowVals['max-width'] === '128px',
    transform: arrowD.has('transform:translate(-50%,-50%)'),
    pendingDisplayNone: Boolean(arrowPendingRule && declSet(arrowPendingRule.body).has('display:none')),
    labelWrap: labelD.has('white-space:normal') && labelD.has('overflow-wrap:anywhere') && labelD.has('font-size:12px'),
    labelNoEllipsis: labelVals['text-overflow'] !== 'ellipsis',
    arrowSvgRuleCount: arrowSvgRules.length,
    narrowArrowRuleCount: narrowArrowRules.length,
    nodePosZ: (() => { const n = findRules(rules, (ns) => ns === '.t103b-node')[0]; if (!n) return false; const nd = declSet(n.body); return nd.has('position:relative') && nd.has('z-index:1') && nd.has('width:100%'); })(),
    svgLayerRule: (() => { const s = findRules(rules, (ns) => ns === '.t103b-edges' || ns === '#collabEdges')[0]; if (!s) return false; const sd = declSet(s.body); return sd.has('position:absolute') && sd.has('pointer-events:none'); })()
  };
  ck('static-css-badge-and-node-canvas-rules', 'static', 'P1', badgeCssInfo.arrowFound && badgeCssInfo.pos && badgeCssInfo.z2 && badgeCssInfo.maxW128 && badgeCssInfo.transform && badgeCssInfo.pendingDisplayNone && badgeCssInfo.labelWrap && badgeCssInfo.labelNoEllipsis && badgeCssInfo.arrowSvgRuleCount === 0 && badgeCssInfo.nodePosZ && badgeCssInfo.svgLayerRule, badgeCssInfo, 'T111-04');

  // 标题行 ghead / live CSS
  const gheadRule = findRules(rules, (ns) => ns === '.t103b-ghead')[0];
  const liveRule = findRules(rules, (ns) => ns === '.t103b-live')[0];
  const liveD = liveRule ? declSet(liveRule.body) : new Set();
  ck('static-css-ghead-live-rule', 'static', 'P2', Boolean(gheadRule && liveRule && liveD.has('font-size:12px') && liveD.has('color:#3f3f46') && liveD.has('display:inline-flex')), { ghead: Boolean(gheadRule), liveDecls: liveRule ? declValues(liveRule.body) : null }, 'T111-01');

  // T-103B/C 区块样式卫生禁项与全局 reduced-motion
  const t103Start = css.indexOf('T-103B Agent 详情');
  const t103Block = t103Start >= 0 ? css.slice(t103Start) : '';
  const hasGlobalReduced = /@media\s*\(prefers-reduced-motion\s*:\s*reduce\)[\s\S]{0,260}animation\s*:\s*none/.test(css);
  ck('static-css-v3-banned-patterns-and-reduced-motion', 'static', 'P1', !/linear-gradient|radial-gradient|backdrop-filter/.test(t103Block) && hasGlobalReduced, { blockHasBad: /linear-gradient|radial-gradient|backdrop-filter/.test(t103Block), hasGlobalReduced }, 'T111-06');

  // CSS 卫生（T-111 任务书 + t100 严格口径，不是 perf_budget 宽松上限）
  const harHy = cssHygiene('src/ui/harness.css', ['src/ui/harness.js', 'src/ui/app.js', 'src/ui/harness-template.html', 'src/ui/template.html', 'src/ui/styles.css']);
  const webHy = cssHygiene('web/styles.css', ['web/template.html', 'web/app.js']);
  const hygieneOk = harHy.duplicateSelectors <= 479 && harHy.overriddenDeclarations < 297 && harHy.important <= 19 && harHy.deadTokens === 0 && harHy.rootBlocks === 1 && harHy.outlineNone === 0;
  ck('static-css-hygiene-strict-t100-limits', 'static', 'P1', hygieneOk, { harness: harHy, limits: { duplicateSelectors: '<=479', overriddenDeclarations: '<297 (<=296)', important: '<=19', deadTokens: 0, rootBlocks: 1, outlineNone: 0 }, web: webHy, note: 'perf_budget.mjs 自身上限 515/350/40 较宽松；本项按 t100-first-screen-perf.test.js 与 T-111 §1 的 479/<297/19 严格判定' }, 'T111-09');

  // 预算与反放宽断言守卫
  const perfSrc = readText('scripts/perf_budget.mjs');
  const t100Src = readText('tests/unit/t100-first-screen-perf.test.js');
  const t101Src = readText('tests/unit/t101-cls-final-audit.test.js');
  const limitsNotRaised = ['harness: 962086', 'harness: 224933', 'cloud: 348170', 'cloud: 79449', 'site: 43600', 'site: 12200', 'legacy: 699675'].every((n) => perfSrc.includes(n));
  const hygieneAssertsKept = t100Src.includes('har.duplicateSelectors <= 479') && t100Src.includes('har.overriddenDeclarations < 297') && t100Src.includes('har.important <= 19');
  const gzipMarginAssertKept = t101Src.includes('224933 - harnessGzip >= 1536') && t101Src.includes('79449 - cloudGzip >= 1536');
  ck('static-budget-limits-and-tests-not-weakened', 'static', 'P0', limitsNotRaised && hygieneAssertsKept && gzipMarginAssertKept, { limitsNotRaised, hygieneAssertsKept, gzipMarginAssertKept }, 'T111-09');

  // 当前 release gzip9 / 字节预算（含 ≥1.5KB 余量硬线 ≤223,397）
  const har = fp['release/study-agent-harness.html'];
  const site = fp['site/index.html'];
  const siteHtml = readText('site/index.html');
  const scriptTags = (siteHtml.match(/<script\b/gi) || []).length;
  const siteCspNone = siteHtml.includes("default-src 'none'") && siteHtml.includes("script-src 'none'");
  const siteNoUrl = !/url\s*\(/i.test(siteHtml);
  const harGzipOk = har.gzip9 <= 223397 && (224933 - har.gzip9) >= 1536;
  ck('static-gzip-and-byte-budgets-current-release', 'static', 'P1', har.bytes <= 962086 && harGzipOk && site.bytes <= 43600 && site.gzip9 <= 12200 && scriptTags === 0 && siteCspNone && siteNoUrl, {
    harness: { bytes: har.bytes, gzip9: har.gzip9, gzipHeadroomVs224933: 224933 - har.gzip9, effectiveLimit: 223397, sha256: har.sha256 },
    site: { bytes: site.bytes, gzip9: site.gzip9, scriptTags, siteCspNone, siteNoUrl }
  }, 'T111-09');

  // 指纹同步（deploy_release EXPECTED.harness + site 显示字节与短指纹 + g3 RAW_FACTS）
  const deploySrc = readText('scripts/deploy_release.mjs');
  const dm = deploySrc.match(/harness:\s*\{\s*file:\s*'release\/study-agent-harness\.html',\s*bytes:\s*(\d+),\s*sha256:\s*'([0-9a-f]{64})'/);
  const g3Src = readText('scripts/g3_material_check.mjs');
  const expectedSiteBytesText = '离线 ' + har.bytes.toLocaleString('en-US') + ' B';
  const syncInfo = {
    deployMatches: Boolean(dm && Number(dm[1]) === har.bytes && dm[2] === har.sha256),
    siteHasByteLabel: siteHtml.includes(expectedSiteBytesText),
    siteHasShortSha: siteHtml.includes(har.short),
    g3RawFactsHasByteLabel: g3Src.includes("'" + expectedSiteBytesText + "'"),
    expectedSiteBytesText, actualShort: har.short
  };
  ck('static-harness-fingerprint-synced', 'static', 'P1', syncInfo.deployMatches && syncInfo.siteHasByteLabel && syncInfo.siteHasShortSha && syncInfo.g3RawFactsHasByteLabel, syncInfo, 'T111-09');

  // 仓库锁定不依赖外链、模板按钮存在
  ck('static-collab-trigger-semantics', 'static', 'P1', tpl.includes('id="btnCollabPanel"') && /aria-haspopup="dialog"/.test(tpl) && !/id="collabPanel"/.test(tpl), { btn: tpl.includes('id="btnCollabPanel"'), lazyInTemplate: !/id="collabPanel"/.test(tpl) }, 'T111-09');

  // 记录 origin/main 与 HEAD 供审计（不在合并后强制 HEAD==db33c92）
  let headSha = '';
  let originMainSha = '';
  try {
    headSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    try { originMainSha = execFileSync('git', ['rev-parse', 'origin/main'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* 无 origin/main 引用时留空 */ }
  } catch { /* 导出源码无 .git 时留空 */ }
  return { fingerprints: fp, staticFeaturePresent, git: { headSha, originMainSha, baselineExpectedShort: BASELINE_MAIN_SHORT, baselineExpectedFull: BASELINE_MAIN_FULL } };
}

function readText(rel) { return readFileSync(join(root, rel), 'utf8'); }

// ---------- 浏览器侧注入辅助（必须完全自包含，不引用外层变量） ----------
function pageHelpers() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const txt = (el) => (el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '');
  const qa = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const q = (sel, root) => (root || document).querySelector(sel);
  const r2 = (v) => Math.round(Number(v) * 100) / 100;
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { l: r2(r.left), t: r2(r.top), r: r2(r.right), b: r2(r.bottom), w: r2(r.width), h: r2(r.height), cx: r2(r.left + r.width / 2), cy: r2(r.top + r.height / 2) };
  };
  const vis = (el) => {
    if (!el || el.hidden) return false;
    if (el.closest && el.closest('[hidden]')) return false;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const parseColor = (s) => {
    const m = String(s || '').match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map((x) => parseFloat(x));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => { const l1 = lum(a); const l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });

  function contrast(rootEl) {
    const out = [];
    if (!rootEl) return out;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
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
      if (cr + 0.01 < need) out.push({ text: n.nodeValue.trim().slice(0, 36), tag: el.tagName, cls: String(el.getAttribute('class') || '').slice(0, 40), fs, fw, color: cs.color, bg: 'rgb(' + Math.round(bg.r) + ',' + Math.round(bg.g) + ',' + Math.round(bg.b) + ')', ratio: Math.round(cr * 100) / 100, need });
    }
    return out.slice(0, 20);
  }

  function styleScan(rootEl) {
    const res = { gradient: 0, backdrop: 0, shadows: [], radiusOver: [], smallFont: 0, heavyFont: 0, emoji: 0, pill999: 0, pctPillOver24: [], samples: [] };
    if (!rootEl) return res;
    const all = [rootEl].concat(qa('*', rootEl));
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{FE0F}]/u;
    all.forEach((el) => {
      if (!vis(el)) return;
      if (el.id === 'collabDialog') return; // 对话框外框单独检查；内部元素一律无 shadow
      const cs = getComputedStyle(el);
      const cls = String(el.getAttribute('class') || '').slice(0, 36);
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && /gradient/.test(cs.backgroundImage)) { res.gradient += 1; if (res.samples.length < 8) res.samples.push({ kind: 'gradient', cls }); }
      const bf = cs.backdropFilter || cs.getPropertyValue('backdrop-filter') || 'none';
      if (bf && bf !== 'none') { res.backdrop += 1; if (res.samples.length < 8) res.samples.push({ kind: 'backdrop', cls }); }
      if (cs.boxShadow && cs.boxShadow !== 'none' && res.shadows.length < 10) res.shadows.push({ id: el.id || '', cls, shadow: cs.boxShadow });
      const brRaw = cs.borderTopLeftRadius || '0px';
      const br = parseFloat(brRaw) || 0;
      const isCircleDot = brRaw.includes('%') && el.getBoundingClientRect().width <= 12 && el.getBoundingClientRect().height <= 12;
      if (!isCircleDot) {
        if (!brRaw.includes('%') && br > 10.5 && res.radiusOver.length < 10) res.radiusOver.push({ cls, tag: el.tagName, r: brRaw, w: Math.round(el.getBoundingClientRect().width) });
        if (brRaw.includes('%') && el.getBoundingClientRect().width > 24 && res.pctPillOver24.length < 10) res.pctPillOver24.push({ cls, r: brRaw });
      }
      if (/999px/.test(cs.borderRadius || '') || br >= 999) res.pill999 += 1;
      const direct = Array.prototype.some.call(el.childNodes, (c) => c.nodeType === 3 && c.nodeValue.trim());
      if (direct) {
        const fs = parseFloat(cs.fontSize) || 0;
        if (fs < 12 && fs > 0) { res.smallFont += 1; if (res.samples.length < 10) res.samples.push({ kind: 'small', t: txt(el).slice(0, 24), fs }); }
        const fw = parseInt(cs.fontWeight, 10) || 400;
        if (fw >= 700) { res.heavyFont += 1; if (res.samples.length < 10) res.samples.push({ kind: 'heavy', t: txt(el).slice(0, 24), fw }); }
        if (emojiRe.test(el.textContent || '')) { res.emoji += 1; if (res.samples.length < 10) res.samples.push({ kind: 'emoji', t: txt(el).slice(0, 24) }); }
      }
    });
    return res;
  }

  async function ensureSidebar() {
    const side = document.getElementById('sidebar');
    if (innerWidth <= 1023 && side && !side.classList.contains('open')) {
      const b = document.getElementById('btnMobileAgents');
      if (b) b.click();
      await sleep(170);
    }
    return innerWidth > 1023 || Boolean(side && side.classList.contains('open'));
  }

  async function openCollab(waitMs) {
    await ensureSidebar();
    const b = document.getElementById('btnCollabPanel');
    if (!b) return false;
    b.click();
    await sleep(waitMs === undefined ? 240 : waitMs);
    const w = document.getElementById('collabPanel');
    return Boolean(w && !w.hidden);
  }

  function realModel() {
    const cnt = (k) => { const el = document.querySelector('#wbTabs [data-wb-tab="' + k + '"] .cnt'); return el ? txt(el) : ''; };
    const stages = qa('#stages .stage').map((el, i) => ({
      n: Number(el.getAttribute('data-stage')) || (i + 1),
      cls: String(el.className || ''),
      done: el.classList.contains('done'),
      active: el.classList.contains('active'),
      waiting: el.classList.contains('waiting'),
      ready: el.classList.contains('ready'),
      text: txt(el)
    }));
    const findings = qa('#stream .finding[data-finding]');
    const fids = new Set(findings.map((f) => f.getAttribute('data-finding')));
    const openBlkIds = new Set(findings.filter((f) => f.getAttribute('data-severity') === 'blocker' && f.getAttribute('data-status') === 'open').map((f) => f.getAttribute('data-finding')));
    const streamText = (document.getElementById('stream') || {}).textContent || '';
    const artSet = new Set();
    const artRe = /art-[a-z]+(?:-[a-z]+)*-v\d+/g;
    let m;
    while ((m = artRe.exec(streamText))) artSet.add(m[0]);
    qa('[data-t103b-artifact], [data-t103b-id]').forEach((el) => {
      const v = el.getAttribute('data-t103b-artifact') || el.getAttribute('data-t103b-id') || '';
      if (/^art-/.test(v)) artSet.add(v);
    });
    const evCardLead = txt(document.querySelector('#stream [data-card="evidence"] .card-lead'));
    const em = evCardLead.match(/检索到\s*(\d+)\s*张证据卡/);
    const evMiniCount = qa('#stream [data-card="evidence"] .ev-mini').length;
    const draftLead = txt(document.querySelector('#stream [data-card="draft"] .card-lead'));
    const dm = draftLead.match(/当前\s*(\d+)\s*条主张/);
    const claimDomCount = qa('#stream [data-card="draft"] .claim[data-claim]').length || qa('#stream [data-claim]').length;
    const gateItems = qa('#gateCard .gate-decision-item').length;
    const gdRecords = qa('#gateCard .gd-record').length;
    const agentDataStatus = {};
    qa('#agentList .agent-row[data-role]').forEach((li) => { agentDataStatus[li.getAttribute('data-role')] = li.getAttribute('data-status') || ''; });
    return {
      status: txt(document.getElementById('statusChip')),
      stageNow: txt(document.getElementById('stageNow')),
      stages,
      agentDataStatus,
      hasFinalize: Boolean(document.querySelector('#finalizeCard')),
      openBlockers: openBlkIds.size,
      openBlockerIds: Array.from(openBlkIds),
      gateTabCnt: parseInt(cnt('gate'), 10) || 0,
      findingsCount: fids.size,
      claimCount: claimDomCount || (dm ? Number(dm[1]) : 0),
      evidenceCardCount: em ? Number(em[1]) : evMiniCount,
      evidenceMiniCount: evMiniCount,
      decisionsCount: gdRecords,
      gateItemSections: gateItems,
      traceCnt: parseInt(cnt('trace'), 10) || 0,
      artifactsTab: cnt('artifacts'),
      evidenceTab: cnt('evidence'),
      streamArtIds: Array.from(artSet),
      streamMsgCount: qa('#stream .msg').length
    };
  }

  function pathLocalPoint(path, len) {
    try { const p = path.getPointAtLength(len); return { x: p.x, y: p.y }; } catch (e) { return null; }
  }

  function compactEdgesAndNodes(canvasEl, svg) {
    const svgRect = svg ? svg.getBoundingClientRect() : null;
    let vb = null;
    if (svg) {
      try { const b = svg.viewBox.baseVal; vb = { x: b.x, y: b.y, w: b.width, h: b.height }; } catch (e) { vb = null; }
      if (!vb || (!vb.w && svg.getAttribute('viewBox'))) {
        const parts = String(svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
        if (parts.length === 4 && parts.every((x) => Number.isFinite(x))) vb = { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
      }
    }
    const toClient = (lp) => {
      if (!lp || !svgRect || !vb || !vb.w || !vb.h) return null;
      return { x: r2(svgRect.left + (lp.x - vb.x) * (svgRect.width / vb.w)), y: r2(svgRect.top + (lp.y - vb.y) * (svgRect.height / vb.h)) };
    };
    const nodes = qa('#collabPanel [data-collab-node]').map((n) => {
      const cs = getComputedStyle(n);
      const btns = qa('button', n).map((b) => {
        const br = rect(b);
        const bcs = getComputedStyle(b);
        return {
          t: txt(b), h: br.h, w: br.w, sw: b.scrollWidth, cw: b.clientWidth, visible: vis(b),
          nodeDetail: b.getAttribute('data-t103b-node-detail') || '',
          gotoGate: b.getAttribute('data-t103b-goto-gate') !== null,
          action: b.getAttribute('data-t103b-action') || '',
          key: b.getAttribute('data-t103b-key') || '',
          fontSize: bcs.fontSize, whiteSpace: bcs.whiteSpace
        };
      });
      return {
        id: n.getAttribute('data-collab-node'), tag: n.tagName, cls: String(n.getAttribute('class') || ''),
        status: n.getAttribute('data-status-label') || '', r: rect(n), sw: n.scrollWidth, cw: n.clientWidth, text: txt(n),
        position: cs.position, zIndex: cs.zIndex, widthCss: cs.width,
        borderTop: cs.borderTopColor, borderRight: cs.borderRightColor, borderBottom: cs.borderBottomColor, borderLeft: cs.borderLeftColor,
        borderTopW: cs.borderTopWidth,
        btns
      };
    });
    const paths = svg ? qa('path.t103b-edge', svg).map((p) => {
      const cs = getComputedStyle(p);
      let len = 0; let lp0 = null; let lpm = null; let lp1 = null; let geomErr = '';
      try { len = p.getTotalLength(); lp0 = pathLocalPoint(p, 0); lpm = pathLocalPoint(p, len / 2); lp1 = pathLocalPoint(p, len); } catch (e) { geomErr = String(e && e.message || e).slice(0, 80); }
      const me = p.getAttribute('marker-end') || '';
      const midMatch = me.match(/#([^)'"\s]+)/);
      const mk = midMatch ? document.getElementById(midMatch[1]) : null;
      let mkInfo = null;
      if (mk) {
        const mp = mk.querySelector('path');
        const mpcs = mp ? getComputedStyle(mp) : null;
        mkInfo = {
          id: mk.id, tag: mk.tagName,
          markerWidth: mk.getAttribute('markerWidth'), markerHeight: mk.getAttribute('markerHeight'),
          refX: mk.getAttribute('refX'), refY: mk.getAttribute('refY'), orient: mk.getAttribute('orient'),
          pathFill: mpcs ? mpcs.fill : null, pathStroke: mpcs ? mpcs.stroke : null,
          fillAttr: mp ? mp.getAttribute('fill') : null, strokeAttr: mp ? mp.getAttribute('stroke') : null,
          d: mp ? mp.getAttribute('d') : null,
          insideThisSvg: svg.contains(mk)
        };
      }
      let runningAnims = 0;
      try { runningAnims = p.getAnimations ? p.getAnimations().filter((a) => a.playState === 'running').length : 0; } catch (e) { runningAnims = -1; }
      return {
        state: p.getAttribute('data-state') || '', d: p.getAttribute('d') || '', markerEnd: me,
        cls: String(p.getAttribute('class') || ''),
        stroke: cs.stroke, fill: cs.fill, strokeWidth: cs.strokeWidth, strokeDasharray: cs.strokeDasharray,
        strokeLinecap: cs.strokeLinecap, strokeLinejoin: cs.strokeLinejoin, strokeDashoffset: cs.strokeDashoffset,
        animationName: cs.animationName, animationDuration: cs.animationDuration, animationTimingFunction: cs.animationTimingFunction,
        animationIterationCount: cs.animationIterationCount, runningAnims,
        len: r2(len), p0: toClient(lp0), pm: toClient(lpm), p1: toClient(lp1), geomErr,
        mk: mkInfo
      };
    }) : [];
    return { nodes, paths, vb, svgRect: svgRect ? rect(svg) : null };
  }

  function snap() {
    const wrap = document.getElementById('collabPanel');
    const dlg = document.getElementById('collabDialog');
    const canvases = qa('#collabPanel .t103b-canvas');
    const canvasEl = canvases[0] || null;
    const svgAll = qa('#collabPanel svg#collabEdges');
    const svgByIdAll = Array.prototype.slice.call(document.querySelectorAll('#collabEdges'));
    const svg = svgAll[0] || (svgByIdAll[0] && canvasEl && canvasEl.contains(svgByIdAll[0]) ? svgByIdAll[0] : null);
    const cn = compactEdgesAndNodes(canvasEl, svg);
    const active = document.activeElement;
    const store = (() => {
      let ls = -1; let ss = -1;
      try { ls = localStorage.length; } catch (e) { /* ignore */ }
      try { ss = sessionStorage.length; } catch (e) { /* ignore */ }
      return { ls, ss, cookie: document.cookie || '', writes: window.__t111StorageWrites || 0 };
    })();
    let svgComputed = null;
    if (svg) {
      const scs = getComputedStyle(svg);
      svgComputed = { position: scs.position, left: scs.left, top: scs.top, width: scs.width, height: scs.height, zIndex: scs.zIndex, pointerEvents: scs.pointerEvents, overflow: scs.overflow, overflowX: scs.overflowX, overflowY: scs.overflowY };
    }
    const canvasComputed = canvasEl ? (() => {
      const cs = getComputedStyle(canvasEl);
      const tracks = cs.display === 'grid' && cs.gridTemplateColumns && cs.gridTemplateColumns !== 'none' ? cs.gridTemplateColumns.split(/\s+/).filter(Boolean) : [];
      return {
        position: cs.position, display: cs.display, gridTemplateColumns: cs.gridTemplateColumns, tracks, trackCount: tracks.length,
        columnGap: cs.columnGap, rowGap: cs.rowGap, alignItems: cs.alignItems,
        paddingTop: cs.paddingTop, paddingLeft: cs.paddingLeft, borderTopWidth: cs.borderTopWidth, borderTopColor: cs.borderTopColor,
        borderRadius: cs.borderTopLeftRadius, backgroundColor: cs.backgroundColor, overflow: cs.overflow
      };
    })() : null;

    const markerIds = svg ? qa('marker', svg).map((m) => m.id) : [];
    const allDocMarkerEls = qa('marker[id^="t103bMk-"], marker');
    const markerIdCounts = {};
    allDocMarkerEls.forEach((m) => { if (m.id) markerIdCounts[m.id] = (markerIdCounts[m.id] || 0) + 1; });
    const dupMarkerIds = Object.keys(markerIdCounts).filter((k) => markerIdCounts[k] > 1);

    const arrows = qa('#collabPanel .t103b-arrow').map((a) => {
      const lab = a.querySelector('.t103b-arrow-label');
      const cs = getComputedStyle(a);
      const lcs = lab ? getComputedStyle(lab) : null;
      const parent = a.parentElement;
      return {
        edge: a.getAttribute('data-edge'), state: a.getAttribute('data-state') || '', cls: String(a.getAttribute('class') || ''),
        r: rect(a), sw: a.scrollWidth, cw: a.clientWidth,
        styleLeft: a.style.left, styleTop: a.style.top,
        position: cs.position, zIndex: cs.zIndex, display: cs.display, transform: cs.transform, maxWidth: cs.maxWidth,
        backgroundColor: cs.backgroundColor, pointerEvents: cs.pointerEvents,
        insideCanvas: Boolean(canvasEl && canvasEl.contains(a)),
        parentCls: parent ? String(parent.getAttribute('class') || '') : '', parentDisplay: parent ? getComputedStyle(parent).display : '',
        svgCount: qa('svg', a).length, childElCount: a.children.length, textAll: txt(a),
        inPanelGraph: Boolean(document.getElementById('collabGraph') && document.getElementById('collabGraph').contains(a)),
        label: lab ? {
          raw: lab.textContent || '', text: lab.textContent || '', norm: txt(lab), title: lab.getAttribute('title'),
          sw: lab.scrollWidth, cw: lab.clientWidth, r: rect(lab), visible: vis(lab),
          fontSize: lcs.fontSize, lineHeight: lcs.lineHeight, whiteSpace: lcs.whiteSpace, overflowWrap: lcs.overflowWrap,
          wordBreak: lcs.wordBreak, overflow: lcs.overflow, textOverflow: lcs.textOverflow, color: lcs.color, textAlign: lcs.textAlign,
          fontFamily: lcs.fontFamily, display: lcs.display, childElCount: lab.children.length
        } : null
      };
    });

    const ghead = document.querySelector('#collabGraph .t103b-ghead') || document.querySelector('#collabPanel .t103b-ghead');
    const liveEl = document.querySelector('#collabPanel .t103b-live');
    const liveCs = liveEl ? getComputedStyle(liveEl) : null;
    const gatebox = document.querySelector('#collabPanel .t103b-gatebox');
    const chainEl = document.querySelector('#collabPanel .t103b-chain');
    const leaderEl = document.querySelector('#collabPanel .t103b-leader-row');
    const arrowsWrap = document.querySelector('#collabPanel .t103b-arrows');
    const gbCs = gatebox ? getComputedStyle(gatebox) : null;
    const dcs = dlg ? getComputedStyle(dlg) : null;
    const counts = {};
    qa('#collabPanel [data-count]').forEach((el) => { counts[el.getAttribute('data-count')] = txt(el); });
    let titleAttrsText = '';
    if (wrap) qa('[title]', wrap).forEach((el) => { titleAttrsText += ' ' + (el.getAttribute('title') || ''); });

    return {
      ts: Date.now(),
      exists: {
        panel: Boolean(wrap), panelOpen: Boolean(wrap && !wrap.hidden), dialog: Boolean(dlg),
        canvas: Boolean(canvasEl), canvasCount: canvases.length, edgesSvg: Boolean(svg),
        svgInCanvasCount: canvasEl ? qa('svg', canvasEl).length : 0,
        svgByIdTotal: svgByIdAll.length, panelSvgCount: qa('#collabPanel svg').length
      },
      viewport: {
        innerW: innerWidth, innerH: innerHeight,
        docOverflow: document.documentElement.scrollWidth - innerWidth,
        bodyOverflow: document.body.scrollWidth - innerWidth,
        sizeAttr: dlg ? dlg.getAttribute('data-t103b-size') : '',
        touchAttr: document.documentElement.getAttribute('data-t103b-touch'),
        tour: document.documentElement.getAttribute('data-tour') || ''
      },
      dialog: dlg ? {
        r: rect(dlg), sw: dlg.scrollWidth, cw: dlg.clientWidth, sh: dlg.scrollHeight, ch: dlg.clientHeight,
        hidden: dlg.hidden, role: dlg.getAttribute('role'), ariaModal: dlg.getAttribute('aria-modal'),
        labelledby: dlg.getAttribute('aria-labelledby'), describedby: dlg.getAttribute('aria-describedby'),
        shadow: dcs.boxShadow, borderRadius: dcs.borderRadius, scrollTop: r2(dlg.scrollTop)
      } : null,
      chromeUi: {
        focusId: active ? active.id || '' : '', focusNodeDetail: active && active.getAttribute ? active.getAttribute('data-t103b-node-detail') : '',
        focusInDialog: Boolean(active && dlg && dlg.contains(active)),
        appInert: Boolean(document.getElementById('app') && document.getElementById('app').hasAttribute('inert')),
        btnExpanded: (document.getElementById('btnCollabPanel') || { getAttribute: () => null }).getAttribute('aria-expanded'),
        scrimVis: vis(wrap ? wrap.querySelector('.t103b-scrim') : null),
        wbClosed: document.getElementById('app') ? document.getElementById('app').classList.contains('wb-closed') : null
      },
      canvas: canvasEl ? { r: rect(canvasEl), sw: canvasEl.scrollWidth, cw: canvasEl.clientWidth, computed: canvasComputed, tag: canvasEl.tagName } : null,
      wrappers: {
        leaderDisplay: leaderEl ? getComputedStyle(leaderEl).display : null,
        chainDisplay: chainEl ? getComputedStyle(chainEl).display : null,
        chainIds: chainEl ? qa('[data-collab-node]', chainEl).map((n) => n.getAttribute('data-collab-node')) : [],
        arrowsWrapExists: Boolean(arrowsWrap), arrowsWrapDisplay: arrowsWrap ? getComputedStyle(arrowsWrap).display : null
      },
      gatebox: gatebox ? {
        r: rect(gatebox), gridColumnStart: gbCs.gridColumnStart, gridColumnEnd: gbCs.gridColumnEnd, gridColumn: gbCs.gridColumn, marginTop: gbCs.marginTop, display: gbCs.display
      } : null,
      ghead: {
        exists: Boolean(ghead), text: ghead ? txt(ghead) : '', h4: ghead && ghead.querySelector('h4') ? txt(ghead.querySelector('h4')) : '',
        liveText: liveEl ? txt(liveEl) : '', liveStyle: liveCs ? { display: liveCs.display, fontSize: liveCs.fontSize, color: liveCs.color, alignItems: liveCs.alignItems } : null,
        graphText: (() => { const g = document.getElementById('collabGraph'); return g ? txt(g) : ''; })()
      },
      nodes: cn.nodes,
      nodeMap: Object.fromEntries(cn.nodes.map((n) => [n.id, n])),
      svg: svg ? {
        id: svg.id, cls: String(svg.getAttribute('class') || ''), tag: svg.tagName, ns: svg.namespaceURI,
        ariaHidden: svg.getAttribute('aria-hidden'), focusable: svg.getAttribute('focusable'),
        viewBoxAttr: svg.getAttribute('viewBox'), vb: cn.vb, r: cn.svgRect, computed: svgComputed,
        defsCount: qa('defs', svg).length, markers: qa('marker', svg).map((mk) => {
          const mp = mk.querySelector('path');
          const mpcs = mp ? getComputedStyle(mp) : null;
          return { id: mk.id, markerWidth: mk.getAttribute('markerWidth'), markerHeight: mk.getAttribute('markerHeight'), refX: mk.getAttribute('refX'), refY: mk.getAttribute('refY'), orient: mk.getAttribute('orient'), pathFill: mpcs ? mpcs.fill : null, pathStroke: mpcs ? mpcs.stroke : null };
        }),
        pathCount: cn.paths.length, dupMarkerIds
      } : { dupMarkerIds, pathCount: 0 },
      paths: cn.paths,
      pathsOutsideSvg: document.querySelectorAll('path.t103b-edge').length - (svg ? cn.paths.length : 0),
      arrows,
      summary: { counts, text: (() => { const s = document.getElementById('collabSummary'); return s ? txt(s) : ''; })() },
      tl: qa('#collabPanel [data-t103b-tl]').map((x) => ({ id: x.getAttribute('data-t103b-tl'), state: x.getAttribute('data-state'), text: txt(x) })),
      text: wrap ? txt(wrap) : '', rawText: wrap ? String(wrap.textContent || '') : '', titleAttrsText: titleAttrsText.trim(),
      real: realModel(),
      style: styleScan(dlg),
      contrast: contrast(dlg),
      storage: store
    };
  }

  // 紧凑运行态采样（供高频轮询，不含对比度/全样式树遍历）
  function sampleLite() {
    const wrap = document.getElementById('collabPanel');
    const canvasEl = document.querySelector('#collabPanel .t103b-canvas');
    const svg = document.getElementById('collabEdges');
    const cn = compactEdgesAndNodes(canvasEl, svg);
    const arrows = qa('#collabPanel .t103b-arrow').map((a) => {
      const lab = a.querySelector('.t103b-arrow-label');
      return { state: a.getAttribute('data-state') || '', label: lab ? txt(lab) : '', title: lab ? lab.getAttribute('title') : '', display: getComputedStyle(a).display, edge: a.getAttribute('data-edge') };
    });
    const nodeSt = {};
    qa('#collabPanel [data-collab-node]').forEach((n) => { nodeSt[n.getAttribute('data-collab-node')] = n.getAttribute('data-status-label') || ''; });
    const stDone = {};
    const stActive = {};
    const stWaiting = {};
    const agentDs = {};
    qa('#stages .stage').forEach((el, i) => { const n = Number(el.getAttribute('data-stage')) || (i + 1); stDone[n] = el.classList.contains('done'); stActive[n] = el.classList.contains('active'); stWaiting[n] = el.classList.contains('waiting'); });
    qa('#agentList .agent-row[data-role]').forEach((li) => { agentDs[li.getAttribute('data-role')] = li.getAttribute('data-status') || ''; });
    const nodeRects = {};
    const runningBorders = [];
    qa('#collabPanel [data-collab-node]').forEach((n) => {
      const id = n.getAttribute('data-collab-node');
      nodeRects[id] = { r: rect(n), status: n.getAttribute('data-status-label') || '' };
      if ((n.getAttribute('data-status-label') || '') === '运行中') runningBorders.push({ id, border: getComputedStyle(n).borderTopColor });
    });
    return {
      ts: Date.now(), status: txt(document.getElementById('statusChip')),
      panelOpen: Boolean(wrap && !wrap.hidden), canvas: Boolean(canvasEl), svgCount: svg ? 1 : 0, svgInDocCount: qa('#collabEdges').length,
      pathCount: cn.paths.length, arrowCount: arrows.length,
      nodeSt, stDone, stActive, stWaiting, agentDs, hasFinalize: Boolean(document.querySelector('#finalizeCard')), nodeRects, runningBorders, vb: cn.vb,
      paths: cn.paths.map((p) => ({ state: p.state, stroke: p.stroke, p0: p.p0, p1: p.p1, pm: p.pm })),
      arrows
    };
  }

  async function runAndSample(maxMs) {
    const out = [];
    const t0 = Date.now();
    const btnLoad = document.getElementById('btnLoadDemo');
    if (btnLoad) btnLoad.click();
    // 运行中立即打开协作面板，验证流更新自动重绘
    await openCollab(40);
    let waitSeenAt = 0;
    while (Date.now() - t0 < (maxMs || 30000)) {
      const s = sampleLite();
      out.push(s);
      if (/等待人工/.test(s.status)) {
        if (!waitSeenAt) waitSeenAt = Date.now();
        if (Date.now() - waitSeenAt >= 320) break;
      }
      await sleep(45);
    }
    return out.slice(-260);
  }

  function scrollPanel(target) {
    const dlg = document.getElementById('collabDialog');
    if (!dlg) return -1;
    if (target === 'top') dlg.scrollTop = 0;
    else if (target === 'graph') {
      const graph = document.getElementById('collabGraph');
      const head = dlg.querySelector('.t103b-head');
      const headH = head ? head.getBoundingClientRect().height : 56;
      if (graph) dlg.scrollTop = Math.max(0, graph.getBoundingClientRect().top - dlg.getBoundingClientRect().top + dlg.scrollTop - headH - 2);
    } else if (target === 'gate') {
      const g = dlg.querySelector('[data-collab-node="gate"]');
      if (g) dlg.scrollTop = Math.max(0, g.getBoundingClientRect().top - dlg.getBoundingClientRect().top + dlg.scrollTop - 120);
    }
    return r2(dlg.scrollTop);
  }

  window.__t111 = { sleep, txt, qa, q, rect, vis, contrast, styleScan, ensureSidebar, openCollab, realModel, snap, sampleLite, runAndSample, scrollPanel };
  window.__t111StorageWrites = 0;
  try {
    const origSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { window.__t111StorageWrites = (window.__t111StorageWrites || 0) + 1; return origSet.apply(this, arguments); };
    const origRemove = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (k) { window.__t111StorageWrites = (window.__t111StorageWrites || 0) + 1; return origRemove.apply(this, arguments); };
    const origClear = Storage.prototype.clear;
    Storage.prototype.clear = function () { window.__t111StorageWrites = (window.__t111StorageWrites || 0) + 1; return origClear.apply(this, arguments); };
  } catch (e) { /* ignore */ }
}

// ---------- Node 侧纯几何/状态核对 ----------
function rectDist(pt, r) {
  if (!pt || !r) return 99999;
  const dx = Math.max(r.l - pt.x, 0, pt.x - r.r);
  const dy = Math.max(r.t - pt.y, 0, pt.y - r.b);
  return Math.sqrt(dx * dx + dy * dy);
}

function matchEdgesToPairs(snapObj) {
  const nodeMap = snapObj.nodeMap || {};
  const paths = snapObj.paths || [];
  if (paths.length !== 6) return { ok: false, reason: 'pathCount=' + paths.length + ' (expect 6)' };
  for (const p of paths) if (!p.p0 || !p.p1) return { ok: false, reason: 'missing path endpoint geometry', geomErr: p.geomErr };
  for (const pair of EXPECTED_PAIRS) if (!nodeMap[pair.src] || !nodeMap[pair.dst]) return { ok: false, reason: 'missing node for ' + pair.src + '->' + pair.dst };

  const perms = [];
  function gen(cur, used) {
    if (cur.length === 6) { perms.push(cur.slice()); return; }
    for (let i = 0; i < 6; i += 1) if (!used[i]) { used[i] = true; cur.push(i); gen(cur, used); cur.pop(); used[i] = false; }
  }
  gen([], []);
  let best = null;
  for (const perm of perms) {
    let total = 0;
    const perPair = [];
    for (let e = 0; e < 6; e += 1) {
      const pair = EXPECTED_PAIRS[e];
      const p = paths[perm[e]];
      const d0 = rectDist(p.p0, nodeMap[pair.src].r);
      const d1 = rectDist(p.p1, nodeMap[pair.dst].r);
      total += d0 + d1;
      perPair.push({ edgeIndex: perm[e], pair: pair.src + '->' + pair.dst, src: pair.src, dst: pair.dst, srcStage: pair.srcStage, badgeIdx: pair.badgeIdx, dStart: Math.round(d0 * 10) / 10, dEnd: Math.round(d1 * 10) / 10, path: p });
    }
    if (!best || total < best.totalCost) best = { totalCost: Math.round(total * 10) / 10, perPair };
  }
  best.ok = true;
  best.allEndpointsClose = best.perPair.every((x) => x.dStart <= 18 && x.dEnd <= 30);
  return best;
}

// 全部读取面板外的真值 DOM（#stages 类名、#agentList data-status、#statusChip、#finalizeCard），
// 不用面板自己渲染的 data-status-label 去推导期望边状态（避免循环自证）。
function gtStage(snapObj, n) {
  if (snapObj.real && Array.isArray(snapObj.real.stages)) return snapObj.real.stages.find((s) => s.n === n) || { done: false, active: false, waiting: false };
  return { done: Boolean(snapObj.stDone && snapObj.stDone[n]), active: Boolean(snapObj.stActive && snapObj.stActive[n]), waiting: Boolean(snapObj.stWaiting && snapObj.stWaiting[n]) };
}
function gtAgentDs(snapObj, role) {
  if (snapObj.real && snapObj.real.agentDataStatus) return snapObj.real.agentDataStatus[role] || '';
  return (snapObj.agentDs && snapObj.agentDs[role]) || '';
}
function stageDone(snapObj, n) { return Boolean(gtStage(snapObj, n).done); }

const WAIT_NODE_STATUSES = { conductor: '等待人工', scout: '已完成', methodologist: '已完成', analyst: '已完成', synthesizer: '已完成', reviewer: '等待人工', gate: '等待人工' };

function expectedGateFlags(snapObj) {
  const s6 = gtStage(snapObj, 6);
  const raw = (snapObj.real ? snapObj.real.status : snapObj.status) || '';
  const hasFin = snapObj.real ? Boolean(snapObj.real.hasFinalize) : Boolean(snapObj.hasFinalize);
  const gateDone = Boolean(s6.done || hasFin || (/可定稿|待导出|已完成/.test(raw) && !/运行中/.test(raw)));
  const gateWait = !gateDone && Boolean(s6.waiting || (/等待人工|等你拍板/.test(raw) && !s6.active && !/运行中/.test(raw)));
  const reviewRunning = !gateDone && !gateWait && Boolean(s6.active || gtAgentDs(snapObj, 'reviewer') === 'running');
  return { gateDone, gateWait, reviewRunning };
}

function expectedEdgeState(e, snapObj) {
  const isGate = e.dst === 'gate' || e.badgeIdx === null || pairIsGate(e);
  if (isGate) {
    const f = expectedGateFlags(snapObj);
    if (f.gateWait) return 'wait';
    if (f.gateDone) return 'done';
    if (f.reviewRunning) return 'active';
    return 'pending';
  }
  const srcDone = stageDone(snapObj, e.srcStage);
  const dstSt = gtStage(snapObj, e.srcStage + 1);
  const dstRunning = Boolean(dstSt.active || gtAgentDs(snapObj, e.dst) === 'running');
  if (!srcDone) return 'pending';
  return dstRunning ? 'active' : 'done';
}
function pairIsGate(e) { return e.src === 'reviewer' && e.dst === 'gate'; }


function normColor(c) {
  const s = String(c || '').trim().toLowerCase();
  if (!s || s === 'none') return s;
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const parts = m[1].split(',').map((x) => parseFloat(x));
    if (parts.length >= 3) {
      if (parts.length < 4 || Math.abs(parts[3] - 1) < 0.001) return `rgb(${Math.round(parts[0])}, ${Math.round(parts[1])}, ${Math.round(parts[2])})`;
      return `rgba(${Math.round(parts[0])}, ${Math.round(parts[1])}, ${Math.round(parts[2])}, ${Math.round(parts[3] * 100) / 100})`;
    }
  }
  const h = s.match(/^#([0-9a-f]{6})$/);
  if (h) {
    const v = parseInt(h[1], 16);
    return `rgb(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255})`;
  }
  return s;
}

function dashNumbers(s) {
  if (!s || s === 'none') return [];
  return (String(s).match(/-?\d+(\.\d+)?/g) || []).map(Number);
}
function dashEquals(s, arr) {
  const d = dashNumbers(s);
  return d.length === arr.length && d.every((v, i) => Math.abs(v - arr[i]) <= 0.15);
}

function markerColorMatches(mk, state) {
  if (!mk) return false;
  const exp = STATE_COLORS[state] && STATE_COLORS[state].rgb;
  if (!exp) return false;
  const pf = normColor(mk.pathFill);
  const fa = normColor(mk.fillAttr);
  const ps = normColor(mk.pathStroke);
  return pf === exp || fa === exp || (pf === 'none' && ps === exp);
}

// 对一份完整快照执行画布核心断言（prefix 区分视口与状态）
function checkCanvasSnapshotCore(prefix, snapObj, mode, ctx) {
  const sev = 'P1';
  const implementedDom = snapObj.exists && snapObj.exists.canvas && snapObj.exists.edgesSvg;
  const NI_OR = (cond, detail) => (implementedDom ? cond : 'not-implemented');

  // ---- 1. 7 节点顺序与 chain 契约（不依赖新画布，基线也应满足）----
  const nodeIds = (snapObj.nodes || []).map((n) => n.id);
  ck(`${prefix}-node-order-7`, 'layout', sev, nodeIds.length === 7 && nodeIds.join(',') === EXPECTED_NODE_ORDER.join(',') && (snapObj.nodes || []).every((n) => Boolean(n.status)), { nodeIds, statuses: Object.fromEntries((snapObj.nodes || []).map((n) => [n.id, n.status])) }, 'T111-01');
  ck(`${prefix}-chain-order-preserved`, 'contract', sev, (snapObj.wrappers && snapObj.wrappers.chainIds || []).join(',') === EXPECTED_CHAIN_ORDER.join(','), { chainIds: snapObj.wrappers && snapObj.wrappers.chainIds }, 'T111-09');

  const roleNodesOk = EXPECTED_NODE_ORDER.slice(0, 6).every((r) => {
    const n = snapObj.nodeMap && snapObj.nodeMap[r];
    return n && n.btns.some((b) => b.nodeDetail === r && b.t === '查看详情');
  });
  ck(`${prefix}-node-detail-buttons-present`, 'contract', sev, roleNodesOk, { detailBtns: (snapObj.nodes || []).filter((n) => n.id !== 'gate').map((n) => ({ id: n.id, has: n.btns.some((b) => b.nodeDetail === n.id && b.t === '查看详情') })) }, 'T111-09');

  // 标题行与画布网格样式
  const gh = snapObj.ghead || {};
  ck(`${prefix}-ghead-title-and-live`, 'layout', sev,
    gh.exists && gh.h4 === 'Leader–Partner 协作画布' && gh.liveText === '● 随运行状态更新' &&
    gh.liveStyle && gh.liveStyle.fontSize === '12px' && normColor(gh.liveStyle.color) === 'rgb(63, 63, 70)' && gh.liveStyle.display === 'inline-flex' &&
    (gh.graphText || '').includes('Leader = 协调编排；Partner = 其余 5 个角色；人工闸门位于审稿与定稿之间，由你拍板。'),
    { exists: gh.exists, h4: gh.h4, liveText: gh.liveText, liveStyle: gh.liveStyle }, 'T111-01');

  ck(`${prefix}-canvas-root-present`, 'layout', sev, Boolean(snapObj.exists && snapObj.exists.canvas && snapObj.exists.canvasCount === 1), { canvas: snapObj.exists && snapObj.exists.canvas, count: snapObj.exists && snapObj.exists.canvasCount }, 'T111-01');

  if (snapObj.canvas) {
    const c = snapObj.canvas.computed || {};
    const tracksOk = c.display === 'grid' && (c.position === 'relative') && c.overflow === 'hidden' && c.borderRadius === '10px' && c.backgroundColor === 'rgb(250, 250, 250)' && c.borderTopWidth === '1px';
    ck(`${prefix}-canvas-computed-container-style`, 'layout', sev, tracksOk, { position: c.position, display: c.display, overflow: c.overflow, borderRadius: c.borderRadius, bg: c.backgroundColor, borderW: c.borderTopWidth }, 'T111-01');

    const vw = snapObj.viewport.innerW;
    const twoColExpected = vw >= 768; // 已裁定口径：narrow 为 <768（320 单列），768 属 mid 两列（1440/1024/768 两列）
    const nm = snapObj.nodeMap;
    let geomOk = false;
    let geomDetail = {};
    if (nm.conductor && nm.scout && nm.methodologist && nm.analyst && nm.synthesizer && nm.reviewer && nm.gate && snapObj.gatebox) {
      if (twoColExpected) {
        const row1T = Math.max(Math.abs(nm.conductor.r.t - nm.scout.r.t), 0);
        const row2T = Math.abs(nm.methodologist.r.t - nm.analyst.r.t);
        const row3T = Math.abs(nm.synthesizer.r.t - nm.reviewer.r.t);
        const leftColAligned = Math.max(Math.abs(nm.methodologist.r.l - nm.conductor.r.l), Math.abs(nm.synthesizer.r.l - nm.conductor.r.l));
        const rightColAligned = Math.max(Math.abs(nm.analyst.r.l - nm.scout.r.l), Math.abs(nm.reviewer.r.l - nm.scout.r.l));
        const serpOrder =
          nm.scout.r.l > nm.conductor.r.r - 1 &&
          Math.abs(nm.conductor.r.t - nm.scout.r.t) <= 4 &&
          nm.methodologist.r.t > Math.max(nm.conductor.r.b, nm.scout.r.b) - 2 &&
          Math.abs(nm.methodologist.r.t - nm.analyst.r.t) <= 4 &&
          nm.synthesizer.r.t > Math.max(nm.methodologist.r.b, nm.analyst.r.b) - 2 &&
          Math.abs(nm.synthesizer.r.t - nm.reviewer.r.t) <= 4;
        const gb = snapObj.gatebox.r;
        const row3Bottom = Math.max(nm.synthesizer.r.b, nm.reviewer.r.b);
        const gateSpanOk =
          gb.t >= row3Bottom - 2 &&
          Math.abs(gb.l - nm.conductor.r.l) <= 5 && Math.abs(gb.r - nm.scout.r.r) <= 6 &&
          gb.w >= nm.conductor.r.w + nm.scout.r.w * 0.8 &&
          Math.abs(snapObj.gatebox.r.w - snapObj.nodeMap.gate.r.w) <= 6;
        const colGapVal = parseFloat(c.columnGap) || 0;
        const rowGapVal = parseFloat(c.rowGap) || 0;
        geomOk = serpOrder && leftColAligned <= 4 && rightColAligned <= 4 && gateSpanOk && c.trackCount === 2 && row1T <= 4 && row2T <= 4 && row3T <= 4;
        geomDetail = { leftColAligned, rightColAligned, row1T, row2T, row3T, trackCount: c.trackCount, columnGap: c.columnGap, rowGap: c.rowGap, gapColActual: Math.round((nm.scout.r.l - nm.conductor.r.r) * 10) / 10, gb, conductorR: nm.conductor.r, scoutR: nm.scout.r, gateR: nm.gate.r, rowGapVal, colGapVal, gateSpanOk };
      } else {
        const all = [nm.conductor, nm.scout, nm.methodologist, nm.analyst, nm.synthesizer, nm.reviewer, nm.gate];
        const topsAsc = all.every((n, i) => i === 0 || n.r.t >= all[i - 1].r.b - 2);
        const leftsAligned = all.every((n) => Math.abs(n.r.l - all[0].r.l) <= 5);
        const widthsSimilar = all.every((n) => Math.abs(n.r.w - all[0].r.w) <= 8);
        const gb = snapObj.gatebox.r;
        const gateSingleOk = Math.abs(gb.l - all[0].r.l) <= 6 && Math.abs(gb.r - all[0].r.r) <= 6 && gb.t >= nm.reviewer.r.b - 2;
        geomOk = topsAsc && leftsAligned && widthsSimilar && gateSingleOk && (c.display !== 'grid' || c.trackCount === 1);
        geomDetail = { topsAsc, leftsAligned, widthsSimilar, gateSingleOk, trackCount: c.trackCount, tops: all.map((n) => ({ id: n.id, l: n.r.l, t: n.r.t, w: n.r.w, b: n.r.b })) };
      }
    }
    ck(`${prefix}-canvas-layout-mode`, 'layout', sev, NI_OR(geomOk, geomDetail), { mode: twoColExpected ? '2col-serpentine-gate-span' : '1col-vertical', ...geomDetail }, 'T111-01');

    // display:contents 包装器（在画布存在时判定；未实现时记 not-implemented）
    const w = snapObj.wrappers || {};
    const wrappersOk = w.leaderDisplay === 'contents' && w.chainDisplay === 'contents' && (!w.arrowsWrapExists || w.arrowsWrapDisplay === 'contents');
    ck(`${prefix}-wrappers-display-contents-computed`, 'layout', sev, NI_OR(wrappersOk, w), { wrappers: w }, 'T111-01');

    // 尺寸与溢出
    const minNodeW = vw >= 1200 ? 100 : (vw >= 768 ? 110 : 240); // desktop(≥1200) ≥100，mid(768–1199 两列) ≥110，narrow(<768，320 单列) ≥240
    const widthsBad = (snapObj.nodes || []).filter((n) => n.r.w < minNodeW);
    const nodeOverflowBad = (snapObj.nodes || []).filter((n) => n.sw > n.cw + 1);
    ck(`${prefix}-no-horizontal-overflow-all-levels`, 'a11y', sev,
      snapObj.viewport.docOverflow <= 0 && snapObj.viewport.bodyOverflow <= 0 &&
      (!snapObj.dialog || snapObj.dialog.sw <= snapObj.dialog.cw + 1) &&
      snapObj.canvas.sw <= snapObj.canvas.cw + 1 && nodeOverflowBad.length === 0,
      { docOverflow: snapObj.viewport.docOverflow, bodyOverflow: snapObj.viewport.bodyOverflow, dialogSw: snapObj.dialog && snapObj.dialog.sw, dialogCw: snapObj.dialog && snapObj.dialog.cw, canvasSw: snapObj.canvas.sw, canvasCw: snapObj.canvas.cw, nodeOverflowBad: nodeOverflowBad.map((n) => ({ id: n.id, sw: n.sw, cw: n.cw })) }, 'T111-07');
    ck(`${prefix}-node-min-width`, 'layout', sev, widthsBad.length === 0 && (snapObj.nodes || []).length === 7, { minNodeW, widths: (snapObj.nodes || []).map((n) => ({ id: n.id, w: n.r.w })), widthsBad: widthsBad.map((n) => n.id) }, 'T111-07');

    // 节点 position:relative z-index:1
    ck(`${prefix}-node-position-z-index`, 'layout', 'P2', (snapObj.nodes || []).filter((n) => n.id !== 'gate').every((n) => n.position === 'relative' && Number(n.zIndex) === 1), { sample: (snapObj.nodes || []).slice(0, 3).map((n) => ({ id: n.id, position: n.position, zIndex: n.zIndex })) }, 'T111-01');

    // 4 状态边框色（按真实 data-status-label 映射）
    const agentNodes = (snapObj.nodes || []).filter((n) => n.id !== 'gate' && String(n.cls || '').split(/\s+/).includes('t103b-node'));
    const borderBad = [];
    for (const n of agentNodes) {
      const exp = NODE_BORDER_COLORS[n.status] || NODE_BORDER_COLORS.default;
      const sides = [normColor(n.borderTop), normColor(n.borderRight), normColor(n.borderBottom), normColor(n.borderLeft)];
      if (!sides.every((s) => s === exp)) borderBad.push({ id: n.id, status: n.status, sides, expected: exp });
    }
    ck(`${prefix}-node-border-colors-by-status`, 'visual', sev, borderBad.length === 0 && agentNodes.length === 6, { checked: agentNodes.length, statusesSeen: Array.from(new Set(agentNodes.map((n) => n.status))), borderBad }, 'T111-06');
  } else {
    for (const suffix of ['canvas-computed-container-style', 'canvas-layout-mode', 'wrappers-display-contents-computed', 'no-horizontal-overflow-all-levels', 'node-min-width', 'node-position-z-index', 'node-border-colors-by-status']) {
      const area = suffix.startsWith('node-border') ? 'visual' : (suffix.startsWith('no-horizontal') ? 'a11y' : 'layout');
      ck(`${prefix}-${suffix}`, area, suffix === 'node-position-z-index' ? 'P2' : 'P1', 'not-implemented', { reason: '.t103b-canvas 不存在' }, suffix === 'node-border-colors-by-status' ? 'T111-06' : (suffix.startsWith('no-horizontal') || suffix === 'node-min-width' ? 'T111-07' : 'T111-01'));
    }
  }

  // 对话框尺寸档位（wide/mid/narrow）与基础弹窗契约
  const vw = snapObj.viewport.innerW;
  const vh = snapObj.viewport.innerH;
  if (snapObj.dialog && snapObj.dialog.r) {
    const r = snapObj.dialog.r;
    const centerDelta = Math.round((r.l + r.w / 2 - vw / 2) * 10) / 10;
    const geomOk = vw >= 1200 ? (r.w <= 921 && Math.abs(centerDelta) <= 4 && r.h <= 781)
      : (vw >= 768 ? (r.w <= 721 && r.w <= vw && r.h <= vh + 1)
        : (Math.abs(r.w - vw) <= 1 && Math.abs(r.h - vh) <= 2 && Math.abs(r.l) <= 1 && Math.abs(r.t) <= 1));
    ck(`${prefix}-dialog-size-contract`, 'a11y', sev, geomOk && snapObj.dialog.role === 'dialog' && snapObj.dialog.ariaModal === 'true' && snapObj.chromeUi.appInert, { sizeTier: vw >= 1200 ? 'wide' : (vw >= 768 ? 'mid' : 'narrow'), rect: r, centerDelta, role: snapObj.dialog.role, ariaModal: snapObj.dialog.ariaModal, appInert: snapObj.chromeUi.appInert, sizeAttr: snapObj.viewport.sizeAttr }, 'T111-07');
  }

  // ---- 2. SVG 连线、marker、状态色、data-state ----
  ck(`${prefix}-edges-svg-present-unique`, 'edges', sev, Boolean(snapObj.exists && snapObj.exists.edgesSvg && snapObj.exists.svgByIdTotal === 1 && snapObj.svg && snapObj.svg.ns === 'http://www.w3.org/2000/svg'), { exists: snapObj.exists, svgIdCount: snapObj.exists && snapObj.svgByIdTotal, ns: snapObj.svg && snapObj.svg.ns }, 'T111-02');

  if (snapObj.svg && snapObj.svg.tag === 'svg' && implementedDom) {
    const s = snapObj.svg;
    const sr = s.r || { l: 0, t: 0, w: 0, h: 0 };
    const cr = snapObj.canvas.r;
    const svgStyleOk = s.computed && s.computed.position === 'absolute' && parseFloat(s.computed.left) === 0 && parseFloat(s.computed.top) === 0 &&
      Math.abs(sr.w - cr.w) <= 3 && Math.abs(sr.h - cr.h) <= 3 && Math.abs(sr.l - cr.l) <= 3 && Math.abs(sr.t - cr.t) <= 3 &&
      s.computed.pointerEvents === 'none' && Number(s.computed.zIndex) <= 0 && s.ariaHidden === 'true' && s.focusable === 'false' &&
      (s.computed.overflow === 'visible' || (s.computed.overflowX === 'visible' && s.computed.overflowY === 'visible'));
    const vb = s.vb || { x: 0, y: 0, w: 0, h: 0 };
    const viewBoxOk = Math.abs(vb.x) < 1 && Math.abs(vb.y) < 1 && Math.abs(vb.w - cr.w) <= 3 && Math.abs(vb.h - cr.h) <= 3 && vb.w > 100 && vb.h > 100;
    ck(`${prefix}-edges-svg-style-and-viewbox`, 'edges', sev, svgStyleOk && viewBoxOk, { computed: s.computed, svgRect: sr, canvasRect: cr, viewBox: vb, ariaHidden: s.ariaHidden, focusable: s.focusable }, 'T111-02');

    ck(`${prefix}-edges-6-paths-count`, 'edges', sev, s.pathCount === 6 && (snapObj.pathsOutsideSvg || 0) === 0, { pathCount: s.pathCount, pathsOutsideSvg: snapObj.pathsOutsideSvg, defsCount: s.defsCount }, 'T111-02');

    // marker defs 4 色 + 属性契约 + 无重复 marker id
    const defsColors = new Set((s.markers || []).map((mk) => {
      for (const st of Object.keys(STATE_COLORS)) {
        if (normColor(mk.pathFill) === STATE_COLORS[st].rgb) return st;
      }
      return 'other:' + mk.pathFill;
    }));
    const all4MarkerColors = ['done', 'pending', 'wait', 'active'].every((st) => defsColors.has(st));
    const mkAttrOk = (s.markers || []).every((mk) => parseFloat(mk.markerWidth) === 10 && parseFloat(mk.markerHeight) === 10 && parseFloat(mk.refX) === 9 && parseFloat(mk.refY) === 5 && mk.orient === 'auto');
    ck(`${prefix}-markers-4-colors-and-attrs`, 'edges', sev, s.defsCount === 1 && all4MarkerColors && mkAttrOk && (s.dupMarkerIds || []).length === 0, { defsCount: s.defsCount, markers: s.markers, defsColors: Array.from(defsColors), dupMarkerIds: s.dupMarkerIds }, 'T111-02');

    const matched = matchEdgesToPairs(snapObj);
    if (!matched.ok || !matched.perPair) {
      ck(`${prefix}-edges-geometry-pairing`, 'edges', sev, false, { matched }, 'T111-02');
      ck(`${prefix}-edges-data-state-rule`, 'edges', sev, false, { reason: '无法配对源/目标，path states=' + (snapObj.paths || []).map((p) => p.state).join(',') }, 'T111-02');
    } else {
      ck(`${prefix}-edges-geometry-pairing`, 'edges', sev, matched.allEndpointsClose, { allEndpointsClose: matched.allEndpointsClose, pairs: matched.perPair.map((p) => ({ pair: p.pair, edgeIdx: p.edgeIndex, dStart: p.dStart, dEnd: p.dEnd })) }, 'T111-02');

      const stateMismatches = [];
      const styleMismatches = [];
      const markerRefMismatches = [];
      for (const e of matched.perPair) {
        const expState = expectedEdgeState(e, snapObj);
        const p = e.path;
        if (p.state !== expState) stateMismatches.push({ pair: e.pair, actual: p.state, expected: expState });
        const expColor = STATE_COLORS[p.state] ? STATE_COLORS[p.state].rgb : null;
        let stateStyleOk = Boolean(expColor);
        if (expColor) {
          if (normColor(p.stroke) !== expColor || normColor(p.fill) !== 'none' || parseFloat(p.strokeWidth) !== 1.5 || p.strokeLinecap !== 'round' || p.strokeLinejoin !== 'round') stateStyleOk = false;
          if (p.state === 'done' && p.strokeDasharray !== 'none') stateStyleOk = false;
          if (p.state === 'pending' && !dashEquals(p.strokeDasharray, [3, 4])) stateStyleOk = false;
          if ((p.state === 'wait' || p.state === 'active') && !dashEquals(p.strokeDasharray, [4, 4])) stateStyleOk = false;
          if (p.state !== 'pending' && !markerColorMatches(p.mk, p.state)) stateStyleOk = false;
        }
        if (!stateStyleOk) styleMismatches.push({ pair: e.pair, state: p.state, stroke: p.stroke, fill: p.fill, sw: p.strokeWidth, dash: p.strokeDasharray, cap: p.strokeLinecap, mkFill: p.mk && p.mk.pathFill });
        const meOk = /url\(\s*['"]?#t103bMk-[^)'"]+['"]?\s*\)/.test(p.markerEnd) && p.mk && p.mk.insideThisSvg;
        if (!meOk) markerRefMismatches.push({ pair: e.pair, markerEnd: p.markerEnd, hasMk: Boolean(p.mk), inside: p.mk && p.mk.insideThisSvg });
      }
      ck(`${prefix}-edges-data-state-rule`, 'edges', sev, stateMismatches.length === 0, { mismatches: stateMismatches, actualByPair: matched.perPair.map((e) => e.pair + ':' + e.path.state) }, 'T111-02');
      ck(`${prefix}-edges-stroke-dash-style-and-colors`, 'edges', sev, styleMismatches.length === 0, { mismatches: styleMismatches }, 'T111-02');
      ck(`${prefix}-edges-marker-end-url-t103bMk`, 'edges', sev, markerRefMismatches.length === 0, { mismatches: markerRefMismatches }, 'T111-02');

      // 普通动画：wait/active 动画运行，done/pending 无位移动画
      const animBad = [];
      for (const e of matched.perPair) {
        const p = e.path;
        const dur = parseFloat(p.animationDuration) || 0;
        if (p.state === 'wait' || p.state === 'active') {
          const expDur = p.state === 'wait' ? 1.2 : 0.9;
          if (!(p.animationName && p.animationName !== 'none') || Math.abs(dur - expDur) > 0.03 || p.animationIterationCount !== 'infinite' || p.animationTimingFunction !== 'linear' || p.runningAnims === 0) {
            animBad.push({ pair: e.pair, state: p.state, anim: p.animationName, dur: p.animationDuration, iter: p.animationIterationCount, tf: p.animationTimingFunction, runningAnims: p.runningAnims });
          }
        } else if ((p.animationName && p.animationName !== 'none' && dur > 0) || p.runningAnims > 0) {
          animBad.push({ pair: e.pair, state: p.state, note: 'done/pending 不应有运行动画', anim: p.animationName, dur: p.animationDuration });
        }
      }
      ck(`${prefix}-edge-motion-animation-rules`, 'edges', sev, animBad.length === 0, { animBad, observedStates: Array.from(new Set(snapObj.paths.map((p) => p.state))) }, 'T111-03');
    }
  } else {
    const edgeSubs = [
      ['edges-svg-style-and-viewbox', 'T111-02'], ['edges-6-paths-count', 'T111-02'], ['markers-4-colors-and-attrs', 'T111-02'],
      ['edges-geometry-pairing', 'T111-02'], ['edges-data-state-rule', 'T111-02'], ['edges-stroke-dash-style-and-colors', 'T111-02'],
      ['edges-marker-end-url-t103bMk', 'T111-02'], ['edge-motion-animation-rules', 'T111-03']
    ];
    for (const [suffix, fid] of edgeSubs) ck(`${prefix}-${suffix}`, 'edges', 'P1', implementedDom ? false : 'not-implemented', { reason: implementedDom ? '#collabEdges 不在 .t103b-canvas 内' : '#collabEdges 或 .t103b-canvas 不存在', edgesSvg: Boolean(snapObj.svg) }, fid);
  }

  // ---- 3. 5 个产物 ID badge ----
  const arrows = snapObj.arrows || [];
  ck(`${prefix}-badge-count-5`, 'badges', sev, arrows.length === 5, { count: arrows.length }, 'T111-04');

  // 文本/title 与真实产物 ID（idle 空 label；wait 精确 5 个 v1；其他完成阶段允许真实最新 art-*）
  const realArts = new Set((snapObj.real && snapObj.real.streamArtIds) || []);
  const labelBad = [];
  arrows.forEach((a, i) => {
    const lab = a.label;
    const idxExpected = a.edge === String(i) || a.edge === String(a.index !== undefined ? a.index : i);
    void idxExpected;
    if (!lab) { labelBad.push({ i, reason: 'no .t103b-arrow-label' }); return; }
    if (lab.raw !== (lab.title || '') || lab.norm !== (lab.title || '')) { labelBad.push({ i, reason: 'text != title', text: lab.norm, raw: lab.raw, title: lab.title }); return; }
    if (mode === 'idle') {
      if (lab.norm !== '' || (lab.title || '') !== '' || a.state !== 'pending') labelBad.push({ i, reason: 'idle label 应空且 pending', text: lab.norm, title: lab.title, state: a.state });
    } else if (mode === 'wait') {
      const exp = HANDOFFS[i] ? HANDOFFS[i].label : null;
      if (i < 5 && lab.norm !== exp) labelBad.push({ i, reason: 'wait label 应为真实 v1 产物 ID', actual: lab.norm, expected: exp });
    } else if (mode === 'partial' || mode === 'done') {
      const h = HANDOFFS[i];
      const srcDone = h ? stageDone(snapObj, h.srcStage) : false;
      if (srcDone) {
        if (!/^art-[a-z-]+-v\d+$/.test(lab.norm) || !realArts.has(lab.norm)) labelBad.push({ i, reason: '已完成源节点标签必须是真实存在 art-* 版本 ID', actual: lab.norm, realArtsSample: Array.from(realArts).slice(0, 12) });
      } else if (lab.norm !== '') labelBad.push({ i, reason: '源未完成 label 必须为空', actual: lab.norm });
    }
    if (mode !== 'idle' && lab.norm && !realArts.has(lab.norm)) labelBad.push({ i, reason: 'label 不在真实运行产物 ID 集合中', actual: lab.norm });
  });
  ck(`${prefix}-badge-labels-text-title-real`, 'badges', sev, arrows.length === 5 && labelBad.length === 0, { labelBad }, 'T111-04');

  // 可见性规则：.t103b-arrow[data-state=pending] 必须 display:none；有真实标签时可见
  const visBad = [];
  arrows.forEach((a, i) => {
    const hasLabel = Boolean(a.label && a.label.norm);
    const shouldHide = mode === 'idle' || a.state === 'pending' || !hasLabel;
    if (shouldHide && a.display !== 'none') visBad.push({ i, reason: 'pending/空标签 badge 应隐藏', display: a.display, state: a.state, label: a.label && a.label.norm });
    if (!shouldHide && hasLabel && a.display === 'none') visBad.push({ i, reason: 'done badge 不应 display:none', state: a.state, label: a.label.norm });
  });
  ck(`${prefix}-badge-visibility-by-state`, 'badges', sev, arrows.length === 5 && visBad.length === 0, { visBad }, 'T111-04');

  // 无旧内联箭头 SVG / data-edge=0..4 / 绝对定位 / 不省略 sw<=cw+1 / 不换行 nowrap
  const structBad = [];
  arrows.forEach((a, i) => {
    if (a.svgCount !== 0 || a.childElCount !== 1 || a.textAll !== (a.label ? a.label.norm : '')) structBad.push({ i, reason: 'arrow 内残留内联 SVG 或额外子节点', svgCount: a.svgCount, childElCount: a.childElCount, textAll: a.textAll });
    if (a.edge !== String(i)) structBad.push({ i, reason: 'data-edge 应为序号字符串', actual: a.edge });
    if (a.position !== 'absolute' || Number(a.zIndex) < 2 || a.maxWidth !== '128px') structBad.push({ i, reason: 'badge 绝对定位/z-index/max-width 不符', position: a.position, zIndex: a.zIndex, maxWidth: a.maxWidth });
  });
  ck(`${prefix}-badge-structure-no-inline-svg`, 'badges', sev, arrows.length === 5 && structBad.length === 0, { structBad }, 'T111-04');

  const ellipsisBad = [];
  for (const a of arrows) {
    if (!a.label || !a.label.visible) continue;
    const l = a.label;
    if (l.sw > l.cw + 1 || a.sw > a.cw + 1 || l.textOverflow === 'ellipsis' || l.whiteSpace === 'nowrap' || /…/.test(l.norm) || l.sw <= 0) {
      ellipsisBad.push({ label: l.norm, sw: l.sw, cw: l.cw, arrowSw: a.sw, arrowCw: a.cw, textOverflow: l.textOverflow, whiteSpace: l.whiteSpace, overflow: l.overflow, wrap: l.overflowWrap });
    }
  }
  ck(`${prefix}-badge-label-no-ellipsis-overflow`, 'badges', sev, ellipsisBad.length === 0 && (mode !== 'wait' || arrows.filter((a) => a.label && a.label.visible).length === 5), { ellipsisBad }, 'T111-04');

  // badge 位置在对应连线中点附近（需已配对路径）
  if (implementedDom && snapObj.paths && snapObj.paths.length === 6) {
    const matched = matchEdgesToPairs(snapObj);
    const posBad = [];
    if (matched.ok) {
      for (const e of matched.perPair) {
        if (e.badgeIdx === null) continue;
        const a = arrows[e.badgeIdx];
        if (!a || a.display === 'none') continue;
        const p = e.path;
        if (!p.pm) { posBad.push({ i: e.badgeIdx, reason: 'no path midpoint' }); continue; }
        const dx = a.r.cx - p.pm.x;
        const dy = a.r.cy - p.pm.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const srcR = snapObj.nodeMap[e.src] && snapObj.nodeMap[e.src].r;
        const dstR = snapObj.nodeMap[e.dst] && snapObj.nodeMap[e.dst].r;
        const overlapsSrc = srcR && !(a.r.r <= srcR.l + 2 || a.r.l >= srcR.r - 2 || a.r.b <= srcR.t + 2 || a.r.t >= srcR.b - 2);
        const overlapsDst = dstR && !(a.r.r <= dstR.l + 2 || a.r.l >= dstR.r - 2 || a.r.b <= dstR.t + 2 || a.r.t >= dstR.b - 2);
        const inCanvas = a.r.l >= snapObj.canvas.r.l - 2 && a.r.r <= snapObj.canvas.r.r + 2 && a.r.t >= snapObj.canvas.r.t - 2 && a.r.b <= snapObj.canvas.r.b + 2;
        let bandOk = true;
        if (srcR && dstR) {
          if (vw >= 768 && e.badgeIdx % 2 === 0) {
            // 同行水平边（两列，含 768 mid）：中点在列间隙
            bandOk = a.r.cx >= srcR.r - 12 && a.r.cx <= dstR.l + 12;
          } else if (e.badgeIdx === 1 || e.badgeIdx === 3) {
            // 换行 S 曲线：中点在行间
            bandOk = a.r.cy >= srcR.b - 18 && a.r.cy <= dstR.t + 18;
          } else if (vw < 768) {
            // 单列垂直：中点在行间中心
            bandOk = a.r.cy >= srcR.b - 12 && a.r.cy <= dstR.t + 12;
          }
        }
        if (dist > 48 || overlapsSrc || overlapsDst || !inCanvas || !bandOk || !a.styleLeft || !a.styleTop) {
          posBad.push({ i: e.badgeIdx, pair: e.pair, distToPathMid: Math.round(dist * 10) / 10, badgeCenter: { x: a.r.cx, y: a.r.cy }, pathMid: p.pm, overlapsSrc, overlapsDst, inCanvas, bandOk, styleLeft: a.styleLeft, styleTop: a.styleTop });
        }
      }
    }
    ck(`${prefix}-badge-position-at-edge-midpoint`, 'badges', sev, matched.ok && posBad.length === 0, { matchedOk: matched.ok, posBad }, 'T111-04');
  } else {
    ck(`${prefix}-badge-position-at-edge-midpoint`, 'badges', sev, 'not-implemented', { reason: implementedDom ? '路径数量非 6，无法核对中点' : '画布或 #collabEdges 未实现' }, 'T111-04');
  }

  // ---- 4/5. 视觉、对比度、按钮尺寸、样式红线、焦点基础 ----
  ck(`${prefix}-contrast-all-visible-text`, 'visual', sev, (snapObj.contrast || []).length === 0, { violations: snapObj.contrast }, 'T111-06');
  const st = snapObj.style || {};
  const styleOk = st.gradient === 0 && st.backdrop === 0 && (st.shadows || []).length === 0 && (st.radiusOver || []).length === 0 &&
    (st.pctPillOver24 || []).length === 0 && st.pill999 === 0 && st.smallFont === 0 && st.heavyFont === 0 && st.emoji === 0;
  ck(`${prefix}-v3-design-redlines-style-scan`, 'visual', sev, styleOk, { style: st, dialogShadow: snapObj.dialog && snapObj.dialog.shadow }, 'T111-06');

  // 节点内按钮 ≤40（节点按钮高度 ≤40）与 ≤1024 全对话框按钮 ≥40
  const nodeBtnBadH = [];
  (snapObj.nodes || []).forEach((n) => n.btns.forEach((b) => { if (b.visible && b.h > 40.5) nodeBtnBadH.push({ node: n.id, t: b.t, h: b.h }); }));
  ck(`${prefix}-node-buttons-max-h40`, 'a11y', sev, nodeBtnBadH.length === 0, { nodeBtnBadH }, 'T111-06');

  // ---- 数据红线与真实计数 ----
  const txtAll = snapObj.text || '';
  const bannedHit = (txtAll.match(BANNED_TEXT_RE) || [])[0] || '';
  const timeHit = (txtAll.match(TIME_RE) || [])[0] || '';
  const chatHit = (txtAll.match(CHAT_RE) || [])[0] || '';
  const pctHit = txtAll.includes('%') || txtAll.includes('％');
  ck(`${prefix}-data-redline-copy-timestamps-pct-chat`, 'data', 'P0', !bannedHit && !timeHit && !chatHit && !pctHit, { bannedHit, timeHit, chatHit, pctHit }, 'T111-08');

  const idleIds = mode === 'idle' ? (((txtAll + ' ' + (snapObj.titleAttrsText || '')).match(IDLE_ID_RE) || [])) : [];
  ck(`${prefix}-data-no-art-fnd-clm-in-idle`, 'data', 'P0', mode !== 'idle' || idleIds.length === 0, { mode, hits: idleIds.slice(0, 10) }, 'T111-08');

  const reqTexts = ['Leader–Partner', '由本次运行记录映射 · 不是实时对话', '人工闸门', '不是第 7 个 Agent，也不是第 8 阶段', '人工覆盖，不算系统通过'];
  const missingTexts = reqTexts.filter((t) => !txtAll.includes(t));
  ck(`${prefix}-required-mapping-copy-present`, 'data', sev, missingTexts.length === 0, { missingTexts, collabDescCheckedSeparately: true }, 'T111-09');
  const forbiddenStorageWords = /localStorage|sessionStorage|indexedDB/.test(txtAll);
  ck(`${prefix}-data-no-storage-keywords-or-external-dom`, 'data', 'P0', !forbiddenStorageWords && snapObj.storage.writes === 0 && snapObj.storage.ls === 0 && snapObj.storage.ss === 0 && snapObj.storage.cookie === '', { storage: snapObj.storage, forbiddenStorageWords }, 'T111-08');

  // 真实计数一致
  const rw = snapObj.real || {};
  const counts = (snapObj.summary && snapObj.summary.counts) || {};
  const cntBad = [];
  if (mode === 'idle') {
    if (counts.artifacts !== '产物 —') cntBad.push({ k: 'artifacts', actual: counts.artifacts, expected: '产物 —' });
    for (const k of ['evidence', 'blockers', 'decisions', 'trace']) {
      const expectedMap = { evidence: '证据卡 —', blockers: '待处理阻断 —', decisions: '人工决定 —', trace: '事件 —' };
      if (counts[k] !== expectedMap[k]) cntBad.push({ k, actual: counts[k], expected: expectedMap[k] });
    }
  } else {
    const expArt = '产物 ' + (rw.artifactsTab || '');
    if (counts.artifacts !== expArt) cntBad.push({ k: 'artifacts', actual: counts.artifacts, expected: expArt });
    if (counts.blockers !== '待处理阻断 ' + rw.openBlockers && counts.blockers !== '待处理阻断 ' + rw.gateTabCnt) cntBad.push({ k: 'blockers', actual: counts.blockers, openBlockers: rw.openBlockers, gateTabCnt: rw.gateTabCnt });
    if (!new RegExp('^人工决定 ' + rw.decisionsCount + '(/\\d+)?$').test(counts.decisions || '')) cntBad.push({ k: 'decisions', actual: counts.decisions, decisionsCount: rw.decisionsCount });
    if (counts.trace !== '事件 ' + rw.traceCnt + ' 条') cntBad.push({ k: 'trace', actual: counts.trace, expected: '事件 ' + rw.traceCnt + ' 条' });
    const mEv = (counts.evidence || '').match(/^(主张|证据卡)\s+(\d+)$/);
    if (!mEv) cntBad.push({ k: 'evidence', actual: counts.evidence, expected: '主张 N 或 证据卡 N' });
    else if (mEv[1] === '主张' && Number(mEv[2]) !== rw.claimCount) cntBad.push({ k: 'evidenceClaims', actual: counts.evidence, realClaims: rw.claimCount });
    else if (mEv[1] === '证据卡' && Number(mEv[2]) !== rw.evidenceCardCount) cntBad.push({ k: 'evidenceCards', actual: counts.evidence, realEvidenceCards: rw.evidenceCardCount });
  }
  // 闸门按钮 N 与节点真实计数交叉核对
  const gateBtns = (snapObj.nodeMap && snapObj.nodeMap.gate ? snapObj.nodeMap.gate.btns : []).filter((b) => b.gotoGate);
  if (rw.openBlockers > 0) {
    if (!gateBtns.some((b) => b.t === '去处理（' + rw.openBlockers + '）')) cntBad.push({ gateBtnText: gateBtns.map((b) => b.t), expected: '去处理（' + rw.openBlockers + '）' });
  } else if (gateBtns.length > 0) {
    cntBad.push({ gateBtnShouldBeAbsent: gateBtns.map((b) => b.t) });
  }
  const scoutOut = (snapObj.nodeMap && snapObj.nodeMap.scout && snapObj.nodeMap.scout.text) || '';
  if (mode !== 'idle' && rw.evidenceCardCount > 0 && !scoutOut.includes('证据卡 ' + rw.evidenceCardCount)) cntBad.push({ node: 'scout', text: scoutOut, expectedEvidence: rw.evidenceCardCount });
  const synOut = (snapObj.nodeMap && snapObj.nodeMap.synthesizer && snapObj.nodeMap.synthesizer.text) || '';
  if (rw.claimCount > 0 && !synOut.includes('主张 ' + rw.claimCount)) cntBad.push({ node: 'synthesizer', text: synOut, expectedClaims: rw.claimCount });
  ck(`${prefix}-real-counts-match-dom`, 'data', sev, cntBad.length === 0, { cntBad, counts, real: { openBlockers: rw.openBlockers, gateTabCnt: rw.gateTabCnt, decisionsCount: rw.decisionsCount, traceCnt: rw.traceCnt, claimCount: rw.claimCount, evidenceCardCount: rw.evidenceCardCount, artifactsTab: rw.artifactsTab } }, 'T111-08');

  // 等待态 conductor 文案正则与真实阻断数
  if (mode === 'wait') {
    const condText = (snapObj.nodeMap && snapObj.nodeMap.conductor && snapObj.nodeMap.conductor.text) || '';
    const mCond = condText.match(/等待人工闸门 · 等待你处理 (\d+) 项阻断/);
    ck(`${prefix}-wait-conductor-copy-regex`, 'contract', sev, Boolean(mCond) && Number(mCond[1]) === rw.openBlockers && rw.openBlockers > 0 && !/等待人工\s*·\s*等待人工/.test(txtAll), { conductorText: condText, parsedN: mCond ? Number(mCond[1]) : null, realOpenBlockers: rw.openBlockers }, 'T111-09');
    const expectedStatuses = { conductor: '等待人工', scout: '已完成', methodologist: '已完成', analyst: '已完成', synthesizer: '已完成', reviewer: '等待人工', gate: '等待人工' };
    const stMismatch = Object.keys(expectedStatuses).filter((k) => !snapObj.nodeMap[k] || snapObj.nodeMap[k].status !== expectedStatuses[k]).map((k) => ({ role: k, actual: snapObj.nodeMap[k] && snapObj.nodeMap[k].status, expected: expectedStatuses[k] }));
    ck(`${prefix}-wait-node-statuses`, 'contract', sev, stMismatch.length === 0, { stMismatch }, 'T111-09');
  }

  // 时间线契约保持
  ck(`${prefix}-timeline-8-items-preserved`, 'contract', sev, (snapObj.tl || []).map((t) => t.id).join(',') === 'stage-1,stage-2,stage-3,stage-4,stage-5,stage-6,stage-7,stage-gate', { tlIds: (snapObj.tl || []).map((t) => t.id) }, 'T111-09');

  void ctx;
}



function layoutModeMatches(rs, tw) {
  if (!rs || !rs.canvas || !rs.nodeMap) return false;
  const nm = rs.nodeMap;
  const ids = ['conductor', 'scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer', 'gate'];
  if (!ids.every((id) => nm[id] && nm[id].r)) return false;
  if (tw >= 768) {
    return nm.scout.r.l > nm.conductor.r.r - 1 && Math.abs(nm.conductor.r.t - nm.scout.r.t) <= 4 &&
      nm.methodologist.r.t > Math.max(nm.conductor.r.b, nm.scout.r.b) - 2 &&
      nm.analyst.r.l > nm.methodologist.r.r - 1 &&
      nm.synthesizer.r.t > Math.max(nm.methodologist.r.b, nm.analyst.r.b) - 2 &&
      nm.gate.r.t >= Math.max(nm.synthesizer.r.b, nm.reviewer.r.b) - 2 &&
      (!rs.canvas.computed || rs.canvas.computed.trackCount !== 2 ? false : true);
  }
  const all = ids.map((id) => nm[id]);
  return all.every((n, i) => (i === 0 || n.r.t >= all[i - 1].r.b - 2) && Math.abs(n.r.l - all[0].r.l) <= 5) &&
    (!rs.canvas.computed || rs.canvas.computed.trackCount !== 1 ? false : true);
}

function badgePositionsOkForSnap(rs) {
  if (!rs || !rs.canvas || !rs.paths || rs.paths.length !== 6) return { ok: false, reason: 'canvas/paths missing' };
  const m = matchEdgesToPairs(rs);
  if (!m.ok) return { ok: false, reason: m.reason };
  const arrows = rs.arrows || [];
  const bad = [];
  for (const e of m.perPair) {
    if (e.badgeIdx === null) continue;
    const a = arrows[e.badgeIdx];
    if (!a || a.display === 'none') { bad.push({ i: e.badgeIdx, reason: 'badge hidden when expected visible' }); continue; }
    const dx = a.r.cx - e.path.pm.x;
    const dy = a.r.cy - e.path.pm.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 48) bad.push({ i: e.badgeIdx, dist: Math.round(dist * 10) / 10 });
  }
  return { ok: bad.length === 0, bad };
}

// ---------- CDP 客户端 ----------
class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 1;
    this.pending = new Map();
    this.handlers = new Map();
  }
  async open() {
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res);
      this.ws.addEventListener('error', () => rej(new Error('CDP websocket error')));
    });
    this.ws.addEventListener('message', (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id) {
        const p = this.pending.get(m.id);
        if (!p) return;
        this.pending.delete(m.id);
        clearTimeout(p.t);
        if (m.error) p.rej(new Error(p.method + ': ' + m.error.message));
        else p.res(m.result);
        return;
      }
      (this.handlers.get(m.method) || []).forEach((fn) => {
        try { fn(m.params, m.sessionId); } catch { /* ignore */ }
      });
    });
  }
  send(method, params = {}, sid, timeoutMs = 30000) {
    const id = this.id++;
    const msg = { id, method, params };
    if (sid) msg.sessionId = sid;
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.pending.delete(id); rej(new Error(method + ' timeout after ' + timeoutMs + 'ms')); }, timeoutMs);
      this.pending.set(id, { res, rej, t, method });
      this.ws.send(JSON.stringify(msg));
    });
  }
  on(method, fn) {
    const a = this.handlers.get(method) || [];
    a.push(fn);
    this.handlers.set(method, a);
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

const VPS = [[1440, 900], [1024, 768], [768, 1024], [320, 640]];
const VPS_HEIGHT = { 1440: 900, 1024: 768, 768: 1024, 320: 640 };

function touchProbeExpr() {
  return `(() => {
    const d = document.getElementById('collabDialog');
    if (!d) return { found: false, buttons: [] };
    const buttons = [...d.querySelectorAll('button')].filter((b) => {
      const cs = getComputedStyle(b); const r = b.getBoundingClientRect();
      return !b.closest('[hidden]') && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    }).map((b) => { const r = b.getBoundingClientRect(); return { t: (b.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24), h: Math.round(r.height * 100) / 100, w: Math.round(r.width * 100) / 100, id: b.id || '' }; });
    const cb = document.getElementById('collabClose');
    const cr = cb ? cb.getBoundingClientRect() : null;
    return { found: true, innerW: innerWidth, buttons, badUnder40: innerWidth <= 1024 ? buttons.filter((b) => b.h < 39.99) : [], closeRect: cr ? { w: cr.width, h: cr.height } : null };
  })()`;
}

// ---------- UI 段 ----------
async function runUI(staticFeaturePresent) {
  const screenshots = [];
  if (!chrome) {
    ck('ui-chrome-available', 'ui', 'P0', false, { error: '未找到 Chrome（设置 CHROME_BIN）' }, 'T111-09');
    return { screenshots, chromeVersion: '', error: 'chrome not found' };
  }
  const userDataDir = mkdtempSync(join(tmpdir(), 't111-redteam-'));
  const proc = spawn(chrome, [
    '--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--no-first-run', '--disable-background-networking', '--window-size=1440,900', '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`, 'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderrTail = '';
  proc.stderr.on('data', (d) => { stderrTail = (stderrTail + String(d)).slice(-4000); });

  let cdp = null;
  let chromeVersion = '';
  const stateSummary = [];
  try {
    const pf = join(userDataDir, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(pf)) {
      if (Date.now() - t0 > 20000) throw new Error('Chrome DevToolsActivePort 启动超时：' + stderrTail.slice(-500));
      await sleep(50);
    }
    const [port, wsPath] = readFileSync(pf, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${port}${wsPath}`);
    await cdp.open();
    try { const v = await cdp.send('Browser.getVersion'); chromeVersion = v.product || ''; } catch { /* ignore */ }
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const sid = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    const send = (m, p = {}, timeoutMs = 30000) => cdp.send(m, p, sid, timeoutMs);
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');

    let consoleErrors = [];
    let pageErrors = [];
    let external = [];
    const forOurSession = (s) => !s || s === sid;
    cdp.on('Runtime.consoleAPICalled', (p, s) => {
      if (!forOurSession(s)) return;
      if (p.type === 'error') consoleErrors.push(String((p.args || []).map((a) => a.value !== undefined ? a.value : (a.description || '')).join(' ')).slice(0, 240));
    });
    cdp.on('Runtime.exceptionThrown', (p, s) => {
      if (!forOurSession(s)) return;
      pageErrors.push(String((p.exceptionDetails && ((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || p.exceptionDetails.text)) || '').slice(0, 240));
    });
    cdp.on('Network.requestWillBeSent', (p, s) => {
      if (!forOurSession(s)) return;
      const u = String((p.request && p.request.url) || '');
      if (u && !u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
    });
    const resetCapture = () => { consoleErrors = []; pageErrors = []; external = []; };

    const ev = async (expression, timeoutMs = 30000) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }, timeoutMs);
      if (r.exceptionDetails) throw new Error('page eval exception: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'unknown').slice(0, 300));
      return r.result ? r.result.value : undefined;
    };
    const H = (fn, ...args) => ev(`window.__t111.${fn}(${args.map((a) => JSON.stringify(a)).join(',')})`);
    const waitFor = async (expr, desc, timeoutMs = 30000) => {
      const ts = Date.now();
      while (Date.now() - ts < timeoutMs) {
        try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* retry */ }
        await sleep(50);
      }
      throw new Error('waitFor 超时: ' + desc + ' (' + expr + ')');
    };
    const rafSettle = (ms = 120) => ev(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, ${ms}))))`, 15000);
    const setViewport = async (w, h) => {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await sleep(120);
    };
    const navigateFresh = async () => {
      await send('Page.navigate', { url: pathToFileURL(join(root, 'release/study-agent-harness.html')).href });
      await waitFor('window.__harnessLazyReady === true && !!window.__t111', 'harness lazy ready + __t111', 25000);
      await sleep(420);
    };
    const KEYS = {
      ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 }, ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
      ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 }, End: { key: 'End', code: 'End', vk: 35 }, Home: { key: 'Home', code: 'Home', vk: 36 },
      Enter: { key: 'Enter', code: 'Enter', vk: 13 }, Space: { key: ' ', code: 'Space', vk: 32 }, Escape: { key: 'Escape', code: 'Escape', vk: 27 }, Tab: { key: 'Tab', code: 'Tab', vk: 9 }
    };
    const press = async (name, mods = 0) => {
      const k = KEYS[name] || { key: name, code: name, vk: 0 };
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: mods });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: mods });
      await sleep(90);
    };
    const realClickSelector = async (sel) => {
      const info = await ev(`(() => {
        const el = document.querySelector(${JSON.stringify(sel)});
        if (!el) return { found: false };
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const r = el.getBoundingClientRect();
        return { found: true, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: r.width, h: r.height, disabled: Boolean(el.disabled) };
      })()`);
      if (!info || !info.found || info.w <= 0 || info.h <= 0) return { ...info, clicked: false };
      if (info.x < 0 || info.x >= (await ev('innerWidth')) || info.y < 0 || info.y >= (await ev('innerHeight'))) {
        await ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (el) el.click(); return true; })()`);
        await sleep(150);
        return { ...info, clicked: true, fallbackDomClick: true };
      }
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: info.x, y: info.y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: info.x, y: info.y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: info.x, y: info.y, button: 'left', clickCount: 1 });
      await sleep(150);
      return { ...info, clicked: true, realMouse: true };
    };
    const shot = async (fileName, vw, vh) => {
      try {
        const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, 30000);
        const buf = Buffer.from(r.data, 'base64');
        const fp = join(shotsDir, fileName);
        writeFileSync(fp, buf);
        const pngSig = buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
        const pw = pngSig ? buf.readUInt32BE(16) : 0;
        const ph = pngSig ? buf.readUInt32BE(20) : 0;
        const rec = { file: fileName, path: fp, bytes: buf.length, sha256: sha256(buf), width: pw, height: ph, dimOk: pw === vw && ph === vh && buf.length > 2000 };
        screenshots.push(rec);
        return rec;
      } catch (e) {
        const rec = { file: fileName, error: String(e && e.message || e), dimOk: false };
        screenshots.push(rec);
        return rec;
      }
    };
    const closeWorkbench = async () => {
      await ev(`(() => { const app = document.getElementById('app'); if (!app || app.classList.contains('wb-closed')) return true; const c = document.getElementById('btnWbClose'); const t = document.getElementById('btnWbToggle'); if (c && getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().width > 0) c.click(); else if (t) t.click(); return true; })()`);
      await sleep(260);
      return ev(`document.getElementById('app').classList.contains('wb-closed')`);
    };
    const openPanelFresh = async () => {
      await H('ensureSidebar');
      await realClickSelector('#btnCollabPanel');
      try { await waitFor("document.getElementById('collabPanel') && !document.getElementById('collabPanel').hidden", 'collab panel open', 5000); } catch { return false; }
      await rafSettle(140);
      return true;
    };
    const closePanelEsc = async () => {
      await press('Escape');
      await sleep(170);
      return ev("!document.getElementById('collabPanel') || document.getElementById('collabPanel').hidden");
    };

    await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + pageHelpers.toString() + ')();' });

    const vpsToRun = viewportFilter ? VPS.filter(([w]) => viewportFilter.has(w)) : VPS;
    for (const [w, h] of vpsToRun) {
      const tag = `${w}x${h}`;
      resetCapture();
      await setViewport(w, h);
      await send('Emulation.setEmulatedMedia', { features: [] });
      await navigateFresh();

      // A. 渐进披露与惰性创建（打开前）
      const base = await ev(`(() => {
        const wr = document.getElementById('welcomeCard');
        const wd = document.getElementById('welcomeDetails');
        const demo = document.getElementById('btnLoadDemo');
        const side = document.getElementById('sidebar');
        const mb = document.getElementById('btnMobileAgents');
        return {
          welcomeVis: !!(wr && wr.getBoundingClientRect().width > 0),
          detailsHidden: wd ? !!wd.hidden : null,
          demoVis: !!(demo && demo.getBoundingClientRect().width > 0 && demo.getBoundingClientRect().height > 0),
          demoDisabled: demo ? !!demo.disabled : null,
          wbClosed: document.getElementById('app').classList.contains('wb-closed'),
          collabLazyAbsent: !document.getElementById('collabPanel'),
          detailLazyAbsent: !document.getElementById('agentDetail'),
          streamMsgs: document.querySelectorAll('#stream .msg').length,
          docOverflow: document.documentElement.scrollWidth - innerWidth,
          sidebarOpen: !!(side && side.classList.contains('open')),
          mobileAgentsBtnVis: !!(mb && mb.getBoundingClientRect().width > 0 && mb.getBoundingClientRect().height > 0)
        };
      })()`);
      ck(`${tag}-reg-progressive-lazy-entry`, 'regression', 'P1', base.welcomeVis && base.detailsHidden === true && base.demoVis && base.demoDisabled === false && base.wbClosed && base.collabLazyAbsent && base.detailLazyAbsent && base.streamMsgs === 0 && base.docOverflow <= 0, base, 'T111-09');

      // B. 320 抽屉入口
      let drawerOpenOk = true;
      let drawerInfo = null;
      if (w === 320) {
        drawerInfo = { initialClosed: base.sidebarOpen === false && base.mobileAgentsBtnVis === true };
        await realClickSelector('#btnMobileAgents');
        drawerInfo.afterOpen = await ev(`(() => { const s = document.getElementById('sidebar'); const b = document.getElementById('btnCollabPanel'); const r = b ? b.getBoundingClientRect() : null; return { open: !!(s && s.classList.contains('open')), btnRect: r ? { l: r.left, t: r.top, w: r.width, h: r.height } : null }; })()`);
        drawerOpenOk = drawerInfo.initialClosed && drawerInfo.afterOpen.open && drawerInfo.afterOpen.btnRect && drawerInfo.afterOpen.btnRect.w > 0 && drawerInfo.afterOpen.btnRect.h >= 40;
        ck('drawer-320-mobile-agents-opens-sidebar', 'a11y', 'P1', drawerOpenOk, drawerInfo, 'T111-07');
      }

      // C. 空闲态面板
      const openedIdle = await openPanelFresh();
      const idleSnap = await H('snap');
      domCanvasSeen = domCanvasSeen || idleSnap.exists.canvas;
      domSvgSeen = domSvgSeen || idleSnap.exists.edgesSvg;
      ck(`${tag}-idle-panel-opened`, 'contract', 'P1', openedIdle && idleSnap.exists.panelOpen, { openedIdle, open: idleSnap.exists.panelOpen }, 'T111-07');
      checkCanvasSnapshotCore(`${tag}-idle`, idleSnap, 'idle', {});

      ck(`${tag}-idle-focus-and-chrome`, 'a11y', 'P1', idleSnap.chromeUi.focusId === 'collabTitle' && idleSnap.chromeUi.focusInDialog && idleSnap.chromeUi.btnExpanded === 'true' && idleSnap.chromeUi.wbClosed === true && idleSnap.viewport.touchAttr === (w <= 1024 ? '1' : '0'), { chromeUi: idleSnap.chromeUi, touchAttr: idleSnap.viewport.touchAttr }, 'T111-07');

      // 触控 ≥40（≤1024 全对话框可见按钮）
      const touchIdle = await ev(touchProbeExpr());
      ck(`${tag}-touch40-all-buttons-idle`, 'a11y', 'P1', touchIdle.found && (w <= 1024 ? touchIdle.badUnder40.length === 0 && touchIdle.closeRect && touchIdle.closeRect.w >= 40 && touchIdle.closeRect.h >= 40 : true), { innerW: touchIdle.innerW, totalButtons: (touchIdle.buttons || []).length, badUnder40: touchIdle.badUnder40, closeRect: touchIdle.closeRect }, 'T111-06');

      // 截图：idle（画布在视区内 + 顶部摘要视图）
      await H('scrollPanel', 'graph');
      await sleep(120);
      await shot(`t111-${w}-idle.png`, w, h);
      await H('scrollPanel', 'top');
      await sleep(100);
      await shot(`t111-${w}-idle-top.png`, w, h);

      // 焦点陷阱（Shift+Tab 与 Tab）与 :focus-visible 焦点环
      await ev("(() => { const b = document.getElementById('collabClose'); if (b) b.focus(); return true; })()");
      await press('Tab', 8);
      const trapShift = await ev(`(() => { const a = document.activeElement; const d = document.getElementById('collabDialog'); const cs = a ? getComputedStyle(a) : null; return { inDialog: !!(a && d && d.contains(a)), id: a && a.id, tag: a && a.tagName, focusVisible: !!(a && a.matches && a.matches(':focus-visible')), outlineStyle: cs && cs.outlineStyle, outlineWidth: cs && cs.outlineWidth, outlineColor: cs && cs.outlineColor }; })()`);
      await press('Tab');
      const trapBack = await ev(`(() => { const a = document.activeElement; const d = document.getElementById('collabDialog'); return { inDialog: !!(a && d && d.contains(a)), id: a && a.id }; })()`);
      const ringOk = trapShift.focusVisible && trapShift.outlineStyle !== 'none' && parseFloat(trapShift.outlineWidth) >= 1 && trapShift.outlineColor !== 'rgba(0, 0, 0, 0)';
      ck(`${tag}-focus-trap-and-visible-ring`, 'a11y', 'P1', trapShift.inDialog && trapShift.id !== 'collabClose' && trapBack.inDialog && trapBack.id === 'collabClose' && ringOk, { trapShift, trapBack }, 'T111-07');

      // Esc 回焦到触发器
      const closedByEsc = await closePanelEsc();
      const afterEscFocus = await ev(`(() => { const a = document.activeElement; return { id: a && a.id, expanded: (document.getElementById('btnCollabPanel') || { getAttribute: () => null }).getAttribute('aria-expanded'), inert: document.getElementById('app').hasAttribute('inert') }; })()`);
      ck(`${tag}-esc-closes-and-returns-focus`, 'a11y', 'P1', closedByEsc && afterEscFocus.id === 'btnCollabPanel' && afterEscFocus.expanded === 'false' && afterEscFocus.inert === false, { closedByEsc, afterEscFocus }, 'T111-07');

      // 关闭按钮点击回焦
      const openedForCloseBtn = await openPanelFresh();
      await H('scrollPanel', 'top');
      const cbClick = await realClickSelector('#collabClose');
      await sleep(150);
      const afterCloseBtn = await ev(`(() => { const c = document.getElementById('collabPanel'); const a = document.activeElement; return { open: !!(c && !c.hidden), activeId: a && a.id }; })()`);
      ck(`${tag}-close-button-returns-focus`, 'a11y', 'P1', openedForCloseBtn && cbClick.clicked && !afterCloseBtn.open && afterCloseBtn.activeId === 'btnCollabPanel', { cbClick, afterCloseBtn }, 'T111-07');

      // 节点「查看详情」→ Agent 详情 → Esc 返回协作并回焦原节点
      const openedForDetail = await openPanelFresh();
      await realClickSelector('#collabPanel [data-t103b-node-detail="methodologist"]');
      await sleep(220);
      const detailProbe = await ev(`(() => {
        const p = document.getElementById('agentDetail');
        const c = document.getElementById('collabPanel');
        const open = !!(p && !p.hidden);
        const t = p ? p.textContent.replace(/\\s+/g, ' ').trim() : '';
        return { open, collabOpen: !!(c && !c.hidden), title: document.getElementById('agentDetailTitle') ? document.getElementById('agentDetailTitle').textContent.trim() : '', text: t, focusId: document.activeElement && document.activeElement.id, hasRole: t.includes('role=methodologist'), hasSections: t.includes('职责与边界') && t.includes('当前任务 / 状态') && t.includes('真实产出') && t.includes('上下游交接') };
      })()`);
      await press('Escape');
      await sleep(240);
      const afterDetailEsc = await ev(`(() => { const c = document.getElementById('collabPanel'); const d = document.getElementById('agentDetail'); const a = document.activeElement; return { collabOpen: !!(c && !c.hidden), detailHidden: !d || !!d.hidden, focusNode: a && a.getAttribute && a.getAttribute('data-t103b-node-detail') }; })()`);
      ck(`${tag}-reg-agent-detail-from-node-roundtrip`, 'regression', 'P1', openedForDetail && detailProbe.open && !detailProbe.collabOpen && detailProbe.title.includes('研究设计') && detailProbe.hasRole && detailProbe.hasSections && detailProbe.focusId === 'agentDetailTitle' && afterDetailEsc.collabOpen && afterDetailEsc.detailHidden && afterDetailEsc.focusNode === 'methodologist', { detailProbe: { ...detailProbe, text: detailProbe.text.slice(0, 240) }, afterDetailEsc }, 'T111-09');
      await closePanelEsc();

      // D. 实时运行：面板打开下从空闲跑到等待人工，高频采样自动重绘
      await H('ensureSidebar');
      const samples = await ev('window.__t111.runAndSample(38000)', 50000);
      const runningSamples = samples.filter((s) => /运行中/.test(s.status));
      ck(`${tag}-rt-running-samples-captured`, 'realtime', 'P1', samples.length >= 3 && runningSamples.length >= 1, { totalSamples: samples.length, runningSamples: runningSamples.length, statuses: Array.from(new Set(samples.map((s) => s.status))) }, 'T111-05');

      const sampleWithCanvas = samples.filter((s) => s.canvas);
      const dupStormBad = samples.filter((s) => (s.canvas && (s.svgInDocCount !== 1 || s.pathCount !== 6 || s.arrowCount !== 5)) || s.svgInDocCount > 1);
      const noDupOk = sampleWithCanvas.length > 0 && dupStormBad.length === 0 && samples.every((s) => s.arrowCount === 5 || !s.canvas);
      ck(`${tag}-rt-stream-redraw-idempotent-svg-badges`, 'realtime', 'P1', sampleWithCanvas.length ? noDupOk : 'not-implemented', { canvasSamples: sampleWithCanvas.length, badSampleCount: dupStormBad.length, badSampleSample: dupStormBad.slice(0, 3).map((s) => ({ canvas: s.canvas, svgInDoc: s.svgInDocCount, pathCount: s.pathCount, arrowCount: s.arrowCount })) }, 'T111-05');

      // 运行中逐帧核对 6 条边 data-state 公式、active 色与 运行中 边框色
      let edgeStateCheckedSamples = 0;
      const liteStateMismatches = [];
      let activeEdgeSeen = 0;
      let activeEdgeColorBad = 0;
      let activeBorderBad = 0;
      for (const s of samples) {
        for (const rb of s.runningBorders || []) {
          if (normColor(rb.border) !== 'rgb(24, 24, 27)') activeBorderBad += 1;
        }
        if (!s.canvas || s.paths.length !== 6 || !s.vb || s.vb.w < 100) continue;
        const pseudo = {
          nodeMap: Object.fromEntries(Object.keys(s.nodeRects).map((k) => [k, { r: s.nodeRects[k].r, status: s.nodeRects[k].status }])),
          paths: s.paths,
          stDone: s.stDone, stActive: s.stActive, nodeSt: s.nodeSt
        };
        const m = matchEdgesToPairs({ nodeMap: pseudo.nodeMap, paths: s.paths });
        if (!m.ok) continue;
        edgeStateCheckedSamples += 1;
        for (const e of m.perPair) {
          const exp = expectedEdgeState(e, s);
          if (e.path.state !== exp) liteStateMismatches.push({ status: s.status, pair: e.pair, actual: e.path.state, expected: exp });
          if (e.path.state === 'active') {
            activeEdgeSeen += 1;
            if (normColor(e.path.stroke) !== STATE_COLORS.active.rgb) activeEdgeColorBad += 1;
          }
        }
      }
      ck(`${tag}-rt-running-edge-state-live-rule`, 'realtime', 'P1', edgeStateCheckedSamples > 0 ? liteStateMismatches.length === 0 : 'not-implemented', { edgeStateCheckedSamples, mismatchCount: liteStateMismatches.length, sampleMismatches: liteStateMismatches.slice(0, 8) }, 'T111-05');

      ck(`${tag}-active-state-observed-color-and-node-border`, 'edges', 'P1',
        activeEdgeSeen > 0 ? (activeEdgeColorBad === 0 && activeBorderBad === 0) : 'not-implemented',
        { activeEdgeSeen, activeEdgeColorBad, activeBorderBad, note: '真实运行中捕获 data-state=active 的边与 运行中 节点边框色' }, 'T111-02');

      // badge 标签完成进度单调不回退
      let monotonicBad = 0;
      const prevLabels = ['', '', '', '', ''];
      for (const s of samples) {
        if (!s.canvas || s.arrows.length !== 5) continue;
        for (let i = 0; i < 5; i += 1) {
          const cur = (s.arrows[i] && s.arrows[i].label) || '';
          if (prevLabels[i] && !cur) monotonicBad += 1;
          if (cur) prevLabels[i] = cur;
        }
      }
      ck(`${tag}-rt-badge-progress-monotonic`, 'realtime', 'P2', sampleWithCanvas.length ? monotonicBad === 0 : 'not-implemented', { monotonicBad }, 'T111-05');

      // 面板未重开情况下自动更新到等待人工态（无手动重开）
      await rafSettle(160);
      const waitLiveSnap = await H('snap');
      domCanvasSeen = domCanvasSeen || waitLiveSnap.exists.canvas;
      domSvgSeen = domSvgSeen || waitLiveSnap.exists.edgesSvg;
      const liveHandoffOk = waitLiveSnap.paths.length === 6 && (() => {
        const m = matchEdgesToPairs(waitLiveSnap);
        if (!m.ok) return false;
        return m.perPair.every((e) => e.path.state === expectedEdgeState(e, waitLiveSnap));
      })();
      const liveBadgeOk = waitLiveSnap.arrows.length === 5 && HANDOFFS.every((hh, i) => {
        const a = waitLiveSnap.arrows[i];
        return a && a.display !== 'none' && a.label && a.label.norm === hh.label && a.label.norm === a.label.title;
      });
      const edgesReadyForLiveCheck = waitLiveSnap.exists.canvas && waitLiveSnap.exists.edgesSvg;
      ck(`${tag}-rt-auto-update-to-wait-edges-no-reopen`, 'realtime', 'P1', edgesReadyForLiveCheck ? liveHandoffOk : 'not-implemented', { pathCount: waitLiveSnap.paths.length, states: waitLiveSnap.paths.map((p) => p.state), expectedGateFlags: expectedGateFlags(waitLiveSnap) }, 'T111-10');
      ck(`${tag}-rt-auto-update-to-wait-badges-no-reopen`, 'realtime', 'P1', edgesReadyForLiveCheck || waitLiveSnap.arrows.length === 5 ? liveBadgeOk : 'not-implemented', { arrows: waitLiveSnap.arrows.map((a) => ({ label: a.label && a.label.norm, title: a.label && a.label.title, display: a.display })) }, 'T111-05');

      // 不重开面板时，7 节点 data-status-label、conductor 任务文案、摘要阻断计数也必须与面板外真值同步（抓基线陈旧面板）
      const liveGateFlags = expectedGateFlags(waitLiveSnap);
      const liveNodeStMismatch = Object.keys(WAIT_NODE_STATUSES).filter((k) => !waitLiveSnap.nodeMap[k] || waitLiveSnap.nodeMap[k].status !== WAIT_NODE_STATUSES[k]).map((k) => ({ role: k, actual: waitLiveSnap.nodeMap[k] && waitLiveSnap.nodeMap[k].status, expected: WAIT_NODE_STATUSES[k] }));
      const liveCondText = (waitLiveSnap.nodeMap.conductor && waitLiveSnap.nodeMap.conductor.text) || '';
      const liveCondM = liveCondText.match(/等待人工闸门 · 等待你处理 (\d+) 项阻断/);
      const liveBlkCountText = (waitLiveSnap.summary.counts && waitLiveSnap.summary.counts.blockers) || '';
      const liveExpectedNodeOk = liveGateFlags.gateWait
        ? (liveNodeStMismatch.length === 0 && Boolean(liveCondM) && Number(liveCondM[1]) === waitLiveSnap.real.openBlockers && liveBlkCountText === '待处理阻断 ' + waitLiveSnap.real.openBlockers)
        : false;
      ck(`${tag}-rt-auto-update-wait-nodes-and-conductor-no-reopen`, 'realtime', 'P1', liveGateFlags.gateWait && liveExpectedNodeOk, {
        groundTruth: { statusChipAtSnap: waitLiveSnap.real.status, stage6: waitLiveSnap.real.stages.find((s) => s.n === 6), openBlockers: waitLiveSnap.real.openBlockers, gateFlags: liveGateFlags },
        renderedNodeStatuses: Object.fromEntries(EXPECTED_NODE_ORDER.map((k) => [k, waitLiveSnap.nodeMap[k] && waitLiveSnap.nodeMap[k].status])),
        liveNodeStMismatch, conductorText: liveCondText, summaryBlockers: liveBlkCountText
      }, 'T111-10');

      // 等待态真实计数与状态记录
      stateSummary.push({ viewport: tag, statusAtWait: waitLiveSnap.real.status, realAtWait: { openBlockers: waitLiveSnap.real.openBlockers, claims: waitLiveSnap.real.claimCount, trace: waitLiveSnap.real.traceCnt, findings: waitLiveSnap.real.findingsCount, artifactsTab: waitLiveSnap.real.artifactsTab } });

      // 截图：wait-live（运行中打开后从未重开的实时画面；用于对比陈旧态）
      await H('scrollPanel', 'graph');
      await sleep(120);
      await shot(`t111-${w}-wait-live.png`, w, h);
      await H('scrollPanel', 'top');
      await sleep(100);
      await shot(`t111-${w}-wait-live-top.png`, w, h);

      // E. 关闭重开后的等待态全量检查 + resize + 隐藏后重开 + 幂等风暴
      await closePanelEsc();
      const reopenedWait = await openPanelFresh();
      const waitSnap = await H('snap');
      ck(`${tag}-wait-reopen-panel`, 'contract', 'P1', reopenedWait && waitSnap.exists.panelOpen, { reopenedWait }, 'T111-07');
      checkCanvasSnapshotCore(`${tag}-wait`, waitSnap, 'wait', {});
      // canonical wait 截图（关闭重开后的稳定等待态；T-111 修复实时重绘后应与 -wait-live 一致）
      await H('scrollPanel', 'graph');
      await sleep(120);
      await shot(`t111-${w}-wait.png`, w, h);
      await H('scrollPanel', 'top');
      await sleep(100);
      await shot(`t111-${w}-wait-top.png`, w, h);
      const touchWait = await ev(touchProbeExpr());
      ck(`${tag}-touch40-all-buttons-wait`, 'a11y', 'P1', touchWait.found && (w <= 1024 ? touchWait.badUnder40.length === 0 : true), { totalButtons: (touchWait.buttons || []).length, badUnder40: touchWait.badUnder40 }, 'T111-06');

      // resize 链（保持当前面板打开，验证实时重算几何与幂等）
      const resizeTargets = w === 1440 ? [1024, 768, 320, 1440] : (w === 1024 ? [1440, 768, 1024] : (w === 768 ? [1024, 1440, 320, 768] : [768, 1440, 320]));
      const resizeSteps = [];
      let resizeAllOk = true;
      let idemResizeOk = true;
      for (const tw of resizeTargets) {
        const th = VPS_HEIGHT[tw];
        await setViewport(tw, th);
        await rafSettle(170);
        const rs = await H('snap');
        const m = rs.paths.length === 6 ? matchEdgesToPairs(rs) : { allEndpointsClose: false };
        const bp = badgePositionsOkForSnap(rs);
        const labelsOk = rs.arrows.length === 5 && HANDOFFS.every((hh, i) => rs.arrows[i].label && rs.arrows[i].label.norm === hh.label);
        const layoutOk = layoutModeMatches(rs, tw);
        const vbOk = Boolean(rs.svg && rs.svg.vb && rs.canvas && Math.abs(rs.svg.vb.w - rs.canvas.r.w) <= 3 && Math.abs(rs.svg.vb.h - rs.canvas.r.h) <= 3);
        const stepOk = rs.exists.canvas && rs.exists.edgesSvg && layoutOk && vbOk && m.allEndpointsClose && bp.ok && labelsOk && rs.viewport.docOverflow <= 0;
        const stepIdem = rs.exists.canvasCount === 1 && rs.exists.svgByIdTotal === 1 && rs.svg && rs.svg.pathCount === 6 && rs.arrows.length === 5 && (rs.svg.dupMarkerIds || []).length === 0;
        if (!stepOk) resizeAllOk = false;
        if (!stepIdem) idemResizeOk = false;
        resizeSteps.push({ tw, th, stepOk, layoutOk, vbOk, endpointsOk: m.allEndpointsClose, badgePosOk: bp.ok, labelsOk, idem: stepIdem, sizeAttr: rs.viewport.sizeAttr });
      }
      const resizeImplemented = resizeSteps.some((s) => s.stepOk || s.layoutOk) || domCanvasSeen;
      ck(`${tag}-resize-redraw-layout-endpoints-badges`, 'realtime', 'P1', domCanvasSeen ? (resizeAllOk && resizeSteps.every((s) => s.sizeAttr === (s.tw >= 1200 ? 'wide' : (s.tw >= 768 ? 'mid' : 'narrow')))) : 'not-implemented', { domCanvasSeen, resizeAllOk, steps: resizeSteps, resizeImplemented }, 'T111-05');
      ck(`${tag}-idempotent-after-resize-chain`, 'realtime', 'P1', domCanvasSeen ? idemResizeOk : 'not-implemented', { idemResizeOk }, 'T111-05');
      await setViewport(w, h);
      await rafSettle(150);

      // 隐藏面板时改变视口 → 再打开面板后必须按真实非 0 尺寸补绘
      await closePanelEsc();
      const hiddenTargetW = w === 1440 ? 1024 : (w === 1024 ? 1440 : (w === 768 ? 1024 : 768));
      await setViewport(hiddenTargetW, VPS_HEIGHT[hiddenTargetW]);
      await sleep(150);
      const openedHiddenAfterResize = await openPanelFresh();
      const hiddenOpenSnap = await H('snap');
      domCanvasSeen = domCanvasSeen || hiddenOpenSnap.exists.canvas;
      domSvgSeen = domSvgSeen || hiddenOpenSnap.exists.edgesSvg;
      const hm = hiddenOpenSnap.paths.length === 6 ? matchEdgesToPairs(hiddenOpenSnap) : { allEndpointsClose: false };
      const hbp = badgePositionsOkForSnap(hiddenOpenSnap);
      const expectedSizeAttr = hiddenTargetW >= 1200 ? 'wide' : (hiddenTargetW >= 768 ? 'mid' : 'narrow');
      const hiddenOpenOk = hiddenOpenSnap.exists.canvas && hiddenOpenSnap.exists.edgesSvg &&
        hiddenOpenSnap.svg.vb && hiddenOpenSnap.canvas.r.w > 100 && Math.abs(hiddenOpenSnap.svg.vb.w - hiddenOpenSnap.canvas.r.w) <= 3 &&
        hm.allEndpointsClose && hbp.ok && hiddenOpenSnap.viewport.sizeAttr === expectedSizeAttr && layoutModeMatches(hiddenOpenSnap, hiddenTargetW);
      ck(`${tag}-reopen-after-hidden-resize-nonzero-redraw`, 'realtime', 'P1', domCanvasSeen ? (openedHiddenAfterResize && hiddenOpenOk) : 'not-implemented', { openedHiddenAfterResize, hiddenTargetW, expectedSizeAttr, sizeAttr: hiddenOpenSnap.viewport.sizeAttr, viewBox: hiddenOpenSnap.svg && hiddenOpenSnap.svg.vb, endpointsOk: hm.allEndpointsClose, badgePos: hbp }, 'T111-05');

      // 恢复视口 + 合成 resize 风暴与滚动，验证幂等不重复
      await setViewport(w, h);
      await ev(`(async () => { for (let i = 0; i < 10; i += 1) { window.dispatchEvent(new Event('resize')); window.scrollBy(0, 1); await new Promise((r) => requestAnimationFrame(r)); } return true; })()`);
      await rafSettle(150);
      const stormSnap = await H('snap');
      const stormOk = stormSnap.exists.canvasCount === 1 && stormSnap.exists.svgByIdTotal === 1 &&
        (!stormSnap.svg || (stormSnap.svg.pathCount === 6 && stormSnap.svg.defsCount === 1 && (stormSnap.svg.dupMarkerIds || []).length === 0)) &&
        stormSnap.arrows.length === 5 && stormSnap.arrows.every((a) => a.label);
      ck(`${tag}-redraw-storm-no-duplicate-svg-badge-marker`, 'realtime', 'P1', domCanvasSeen ? stormOk : 'not-implemented', { exists: stormSnap.exists, pathCount: stormSnap.svg && stormSnap.svg.pathCount, defsCount: stormSnap.svg && stormSnap.svg.defsCount, dupMarkerIds: stormSnap.svg && stormSnap.svg.dupMarkerIds, arrows: stormSnap.arrows.length }, 'T111-05');
      await closePanelEsc();

      // 320 抽屉完整往返核验（初始关 → 抽屉开 → 全屏画布 → Esc 回抽屉/触发器）
      if (w === 320) {
        ck(`${tag}-drawer-320-roundtrip-summary`, 'a11y', 'P1', drawerOpenOk && idleSnap.dialog.r.w === w && Math.abs(idleSnap.dialog.r.h - h) <= 2, { drawerInfo, dialogRect: idleSnap.dialog.r, touchAttr: idleSnap.viewport.touchAttr, afterEscFocus }, 'T111-07');
      }

      // F. 闸门跳转 → 人工处理阻断 → 可定稿完成态 → 工作台四页签/回放 → 导出 → 渐进披露
      const openedForGateBtn = await openPanelFresh();
      const gateJump = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const b = document.querySelector('#collabPanel [data-t103b-goto-gate]');
        if (!b) return { found: false };
        const t0 = performance.now();
        b.click();
        const times = [50, 150, 250, 400, 550, 800, 1200];
        const samples = [];
        for (const target of times) {
          const remain = target - (performance.now() - t0);
          if (remain > 0) await sleep(remain);
          const a = document.activeElement;
          const g = document.getElementById('gateCard');
          const cs = a ? getComputedStyle(a) : null;
          const r = a ? a.getBoundingClientRect() : null;
          const inGate = !!(a && g && g.contains(a));
          const activeAction = a && a.getAttribute && a.getAttribute('data-gate-action');
          const visible = !!(r && r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0');
          samples.push({ targetMs: target, tMs: Math.round(performance.now() - t0), tag: a && a.tagName, action: activeAction || null, inGate, visible, ok: inGate && Boolean(activeAction) && visible && (a.tagName !== 'BODY') });
        }
        const c = document.getElementById('collabPanel');
        const allInGate = samples.every((s) => s.ok);
        const last = samples[samples.length - 1];
        return { found: true, collabHidden: !c || !!c.hidden, allInGate, activeInGate: last.inGate, activeAction: last.action, focusTag: last.tag, samples };
      })()`);
      ck(`${tag}-gate-goto-button-jump-and-focus`, 'contract', 'P1', openedForGateBtn && gateJump.found && gateJump.collabHidden && gateJump.allInGate, gateJump, 'T111-11');

      // blocker 未清不得定稿/导出 P0 不变量（在 #app 中无可见且可用的 data-export 按钮）
      const exportWhileBlocked = await ev(`(() => {
        const f = document.querySelectorAll('#app [data-export]');
        const enabledVis = [...f].filter((b) => !b.disabled && !b.closest('[hidden]') && b.getBoundingClientRect().width > 0 && b.getBoundingClientRect().height > 0);
        const gateExportBtns = [...document.querySelectorAll('[data-t103b-action="export"]')].filter((b) => !b.disabled && b.getBoundingClientRect().width > 0);
        return { enabledVisInApp: enabledVis.length, gateExportBtns: gateExportBtns.length, totalExportBtns: f.length, gateOpenBlockers: document.querySelectorAll('[data-decision-for][data-decision-status="open"][data-decision-severity="blocker"]').length };
      })()`);
      ck(`${tag}-p0-no-enabled-export-while-blockers-open`, 'data', 'P0', exportWhileBlocked.enabledVisInApp === 0 && exportWhileBlocked.gateExportBtns === 0, exportWhileBlocked, 'T111-08');

      // 通过真实「接受修改」按钮处理 3 条阻断
      for (let guard = 0; guard < 8; guard += 1) {
        const r = await ev(`(() => {
          const items = [...document.querySelectorAll('[data-decision-for][data-decision-status="open"][data-decision-severity="blocker"]')];
          if (!items.length) return { done: true };
          const fid = items[0].getAttribute('data-decision-for');
          const b = document.querySelector('[data-gate-action="accept"][data-finding="' + fid + '"]');
          if (!b) return { done: false, clicked: false, fid };
          b.scrollIntoView({ block: 'center' });
          b.click();
          return { done: false, clicked: true, fid };
        })()`);
        if (r.done || !r.clicked) break;
        await sleep(260);
      }
      try {
        await waitFor("document.querySelector('#finalizeCard [data-export]') && !document.querySelector('#finalizeCard [data-export]').disabled", 'finalize export enabled after blockers resolved', 20000);
      } catch (e) { /* 在下方检查中报告真实失败 */ }
      await sleep(360);
      const realDone = await H('realModel');
      ck(`${tag}-blockers-resolved-gate-state`, 'data', 'P0', realDone.openBlockers === 0 && realDone.gateTabCnt === 0 && realDone.decisionsCount === 3, { openBlockers: realDone.openBlockers, gateTabCnt: realDone.gateTabCnt, decisionsCount: realDone.decisionsCount, traceCnt: realDone.traceCnt, status: realDone.status }, 'T111-09');

      // 完成态（可定稿/待导出）画布：全 done、闸门已完成、badge 真实 ID、真实计数
      const openedDone = await openPanelFresh();
      const doneSnap = await H('snap');
      ck(`${tag}-done-panel-opened`, 'contract', 'P1', openedDone && doneSnap.exists.panelOpen, { openedDone }, 'T111-09');
      checkCanvasSnapshotCore(`${tag}-done-ready`, doneSnap, 'done', {});
      await closePanelEsc();

      // 工作台四页签 + 键盘切换 + T-92 只读回放一致性
      await ev("(() => { const app = document.getElementById('app'); if (app.classList.contains('wb-closed')) document.getElementById('btnWbToggle').click(); return true; })()");
      await sleep(320);
      const wbTabsRes = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const out = {};
        for (const k of ['artifacts', 'evidence', 'gate', 'trace']) {
          const t = document.querySelector('#wbTabs [data-wb-tab="' + k + '"]');
          if (!t) { out[k] = { ok: false }; continue; }
          t.click();
          await sleep(260);
          const cur = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]');
          const p = document.getElementById('wbPanel');
          out[k] = { selected: Boolean(cur && cur.getAttribute('data-wb-tab') === k), len: p ? p.textContent.trim().length : 0 };
        }
        return out;
      })()`);
      await ev(`(() => { const b = document.querySelector('#wbTabs [data-wb-tab="artifacts"]'); if (b) b.focus(); return true; })()`);
      await press('ArrowRight');
      await sleep(160);
      const arrowTab = await ev(`(() => { const c = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]'); return c ? c.getAttribute('data-wb-tab') : ''; })()`);
      ck(`${tag}-reg-workbench-four-tabs-keyboard`, 'regression', 'P1', ['artifacts', 'evidence', 'gate', 'trace'].every((k) => wbTabsRes[k] && wbTabsRes[k].selected && wbTabsRes[k].len > 20) && arrowTab === 'evidence', { wbTabsRes, arrowTab }, 'T111-09');

      // 回放（产物页签 #wbReplayBox）
      const replayRes = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const tab = document.querySelector('#wbTabs [data-wb-tab="artifacts"]');
        if (tab) tab.click();
        let btn = null;
        for (let i = 0; i < 40; i += 1) {
          btn = document.querySelector('#wbReplayBox [data-replay="artifacts"]');
          if (btn && !btn.disabled) break;
          await sleep(120);
        }
        if (!btn) return { boxFound: Boolean(document.getElementById('wbReplayBox')), btnFound: false };
        const traceBefore = (document.querySelector('#wbTabs [data-wb-tab="trace"] .cnt') || {}).textContent || '';
        btn.click();
        let resultText = '';
        for (let i = 0; i < 100; i += 1) {
          await sleep(120);
          const el = document.getElementById('wbReplayResultArtifacts') || document.querySelector('#wbReplayBox [role="status"]');
          const t = el ? el.textContent.trim() : '';
          if (/回放一致|回放不一致|回放失败/.test(t)) { resultText = t; break; }
        }
        const traceAfter = (document.querySelector('#wbTabs [data-wb-tab="trace"] .cnt') || {}).textContent || '';
        const statusAfter = (document.getElementById('statusChip') || {}).textContent || '';
        return { boxFound: true, btnFound: true, resultText, traceUnchanged: traceBefore === traceAfter, statusAfter: statusAfter.trim() };
      })()`, 30000);
      ck(`${tag}-reg-replay-readonly-consistent`, 'regression', 'P1', replayRes.btnFound && replayRes.resultText.startsWith('回放一致') && replayRes.traceUnchanged, replayRes, 'T111-09');
      const wbClosedAfter = await closeWorkbench();
      ck(`${tag}-reg-workbench-closed-cleanly`, 'regression', 'P1', wbClosedAfter === true, { wbClosedAfter }, 'T111-09');

      // 导出弹层（阻断已清 → 真实导出三件套 + 预览 + 哈希 + 回焦关闭）
      await ev("document.querySelector('#finalizeCard [data-export]').click(); true");
      try { await waitFor("document.getElementById('exportModal') && !document.getElementById('exportModal').hidden", 'export modal visible', 8000); } catch { /* 记录失败 */ }
      await sleep(350);
      const expProbe = await ev(`(() => {
        const m = document.getElementById('exportModal');
        if (!m || m.hidden) return { open: false };
        const pre = document.getElementById('exportPreview');
        const preLen = pre ? (pre.textContent || '').length : 0;
        const dls = [...m.querySelectorAll('[data-download]')].map((b) => b.getAttribute('data-download'));
        const t = m.textContent || '';
        return { open: true, roleDialog: Boolean(m.querySelector('[role="dialog"][aria-modal="true"]')), title: (document.getElementById('exportTitle') || {}).textContent || '', preLen, dls, hasSha: /[0-9a-f]{64}/.test(t) || Boolean(m.querySelector('[data-copy-hash]')), focusInModal: m.contains(document.activeElement) };
      })()`);
      const expDlsOk = ['research-dossier.md', 'run-bundle.json', 'trace.jsonl'].every((x) => expProbe.dls && expProbe.dls.includes(x));
      ck(`${tag}-reg-export-modal-real-bundle-preview`, 'regression', 'P1', expProbe.open && expProbe.roleDialog && expProbe.preLen > 5000 && expDlsOk && expProbe.hasSha && expProbe.focusInModal, { ...expProbe, titleText: expProbe.title }, 'T111-09');
      await press('Escape');
      await sleep(200);
      const expStillOpen = await ev("Boolean(document.getElementById('exportModal') && !document.getElementById('exportModal').hidden)");
      if (expStillOpen) await ev("(() => { const b = document.getElementById('btnCloseModal'); if (b) b.click(); return true; })()");
      await sleep(160);
      ck(`${tag}-reg-export-modal-esc-close`, 'regression', 'P1', !expStillOpen, { closedByEscape: !expStillOpen }, 'T111-09');

      // 定稿后（已完成）画布状态再验一次（reviewer→gate done）
      await H('ensureSidebar');
      const openedFinal = await openPanelFresh();
      const finSnap = await H('snap');
      const finEdgesOk = finSnap.paths.length === 6 && finSnap.paths.every((p) => p.state === 'done');
      ck(`${tag}-finalized-canvas-all-done-and-gate-done`, 'contract', 'P1',
        finSnap.exists.edgesSvg && finSnap.exists.canvas ? (openedFinal && finEdgesOk && finSnap.nodeMap.gate && finSnap.nodeMap.gate.status === '已完成') : 'not-implemented',
        { openedFinal, edgeStates: finSnap.paths.map((p) => p.state), gateStatus: finSnap.nodeMap.gate && finSnap.nodeMap.gate.status, statusChip: finSnap.real.status }, 'T111-05');
      await closePanelEsc();

      // 渐进披露摘要折叠/展开双向真实可用
      const prog = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const cards = [...document.querySelectorAll('#streamInner > .msg')];
        const collapsed = cards.filter((c) => c.classList.contains('t103-collapsed'));
        const summaries = document.querySelectorAll('#streamInner [data-t103-summary]').length;
        const target = collapsed[0] || cards[0];
        if (!target) return { count: cards.length, summaries, toggled: false };
        const btn = target.querySelector('[data-t103-summary]');
        if (!btn) return { count: cards.length, summaries, toggled: false, reason: 'no summary btn' };
        const wasCollapsed = target.classList.contains('t103-collapsed');
        btn.click(); await sleep(120);
        const after1Collapsed = target.classList.contains('t103-collapsed');
        const aria1 = btn.getAttribute('aria-expanded');
        btn.click(); await sleep(120);
        const after2Collapsed = target.classList.contains('t103-collapsed');
        const aria2 = btn.getAttribute('aria-expanded');
        return { count: cards.length, summaries, collapsedCount: collapsed.length, wasCollapsed, after1Collapsed, aria1, after2Collapsed, aria2, toggled: after1Collapsed !== wasCollapsed && after2Collapsed === wasCollapsed && aria1 !== aria2 };
      })()`);
      ck(`${tag}-reg-progressive-summary-toggle-works`, 'regression', 'P1', prog.count > 0 && prog.summaries > 0 && prog.collapsedCount > 0 && prog.toggled, prog, 'T111-09');

      // 全视口会话 0 报错 / 0 异常 / 0 外部请求 / 0 storage 写入
      const storageEnd = await ev(`(() => { let ls = -1, ss = -1; try { ls = localStorage.length; } catch (e) {} try { ss = sessionStorage.length; } catch (e) {} return { ls, ss, writes: window.__t111StorageWrites || 0 }; })()`);
      ck(`${tag}-zero-console-pageerror-external-storage`, 'data', 'P0', consoleErrors.length === 0 && pageErrors.length === 0 && external.length === 0 && storageEnd.writes === 0 && storageEnd.ls === 0 && storageEnd.ss === 0, { consoleErrors: consoleErrors.slice(0, 5), pageErrors: pageErrors.slice(0, 5), external: external.slice(0, 5), storageEnd }, 'T111-08');
    }

    // G. reduced-motion 专项（1440 模拟 reduce：真实运行捕获 active 边与等待态 wait 边均无动画）
    await setViewport(1440, 900);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    resetCapture();
    await navigateFresh();
    const rmProbe = await ev(`(async () => {
      const H = window.__t111;
      const sleep = H.sleep;
      await H.ensureSidebar();
      const load = document.getElementById('btnLoadDemo');
      if (load) load.click();
      await H.openCollab(40);
      let activeEdgeInfo = null;
      const t0 = Date.now();
      while (Date.now() - t0 < 25000) {
        const act = document.querySelector('#collabEdges path.t103b-edge[data-state="active"]');
        if (act && !activeEdgeInfo) {
          const cs = getComputedStyle(act);
          let running = 0;
          try { running = act.getAnimations().filter((a) => a.playState === 'running').length; } catch (e) {}
          activeEdgeInfo = { animationName: cs.animationName, animationDuration: cs.animationDuration, transitionDuration: cs.transitionDuration, runningAnims: running };
        }
        const st = (document.getElementById('statusChip') || {}).textContent || '';
        if (/等待人工/.test(st)) { await sleep(280); break; }
        await sleep(18);
      }
      const edgeEls = [...document.querySelectorAll('#collabEdges path.t103b-edge')];
      const edgeStyles = edgeEls.map((el) => {
        const cs = getComputedStyle(el);
        let running = 0;
        try { running = el.getAnimations().filter((a) => a.playState === 'running').length; } catch (e) {}
        return { state: el.getAttribute('data-state'), animationName: cs.animationName, animationDuration: cs.animationDuration, transitionDuration: cs.transitionDuration, runningAnims: running, strokeDashoffset: cs.strokeDashoffset };
      });
      let canvasRunningAnims = -1;
      const canvas = document.querySelector('.t103b-canvas');
      if (canvas) {
        canvasRunningAnims = 0;
        for (const el of [canvas, ...canvas.querySelectorAll('*')]) {
          try { canvasRunningAnims += el.getAnimations().filter((a) => a.playState === 'running' && a.transitionProperty === undefined).length; } catch (e) {}
        }
      }
      return { activeEdgeInfo, edgeCount: edgeEls.length, edgeStyles, canvasRunningAnims, mediaMatches: matchMedia('(prefers-reduced-motion: reduce)').matches, hasSvg: Boolean(document.getElementById('collabEdges')) };
    })()`, 40000);
    const rmEdgeOk = rmProbe.edgeCount === 6 && rmProbe.edgeStyles.every((e) => (e.animationName === 'none' || parseFloat(e.animationDuration) === 0) && parseFloat(e.transitionDuration) === 0 && e.runningAnims === 0) && rmProbe.canvasRunningAnims === 0;
    ck('reduced-motion-edges-wait-no-animation', 'a11y', 'P1', rmProbe.mediaMatches && (rmProbe.hasSvg && rmProbe.edgeCount ? rmEdgeOk : 'not-implemented'), rmProbe, 'T111-03');
    ck('reduced-motion-active-edge-no-animation', 'a11y', 'P1', rmProbe.activeEdgeInfo ? (rmProbe.activeEdgeInfo.animationName === 'none' && parseFloat(rmProbe.activeEdgeInfo.animationDuration) === 0 && rmProbe.activeEdgeInfo.runningAnims === 0) : 'not-implemented', { activeEdgeInfo: rmProbe.activeEdgeInfo, captured: Boolean(rmProbe.activeEdgeInfo) }, 'T111-03');
    await closePanelEsc();

    // 恢复普通媒体：验证 wait 边虚线 stroke-dashoffset 实际随时间推进（非静态假动画）
    await send('Emulation.setEmulatedMedia', { features: [] });
    resetCapture();
    await navigateFresh();
    const dashAdvance = await ev(`(async () => {
      const H = window.__t111;
      document.getElementById('btnLoadDemo').click();
      await H.openCollab(60);
      const t0 = Date.now();
      while (Date.now() - t0 < 25000 && !/等待人工/.test((document.getElementById('statusChip') || {}).textContent || '')) await H.sleep(60);
      await H.sleep(350);
      const p = document.querySelector('#collabEdges path.t103b-edge[data-state="wait"]');
      if (!p) return { found: false, states: [...document.querySelectorAll('#collabEdges path.t103b-edge')].map((x) => x.getAttribute('data-state')) };
      const o1 = getComputedStyle(p).strokeDashoffset;
      await H.sleep(200);
      const o2 = getComputedStyle(p).strokeDashoffset;
      return { found: true, o1, o2, n1: parseFloat(o1), n2: parseFloat(o2), changed: Math.abs(parseFloat(o2) - parseFloat(o1)) > 0.05 };
    })()`, 40000);
    ck('normal-motion-wait-edge-dashoffset-advances', 'edges', 'P1', dashAdvance.found ? dashAdvance.changed : 'not-implemented', dashAdvance, 'T111-03');
    ck('special-probes-zero-console-and-external', 'data', 'P0', consoleErrors.length === 0 && pageErrors.length === 0 && external.length === 0, { consoleErrors, pageErrors, external }, 'T111-08');

    return { screenshots, chromeVersion, stateSummary, staticFeaturePresent };
  } catch (e) {
    ck('ui-section-fatal-error', 'ui', 'P1', false, { error: String(e && e.stack ? e.stack : e), stderrTail: stderrTail.slice(-600) }, 'T111-09');
    return { screenshots, chromeVersion, stateSummary, fatalError: String(e && e.stack ? e.stack : e) };
  } finally {
    try { if (cdp) cdp.close(); } catch { /* ignore */ }
    try { proc.kill('SIGKILL'); } catch { /* ignore */ }
    await sleep(150);
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

// ---------- 外部门禁段 ----------
function parseJsonTail(s) {
  const str = String(s || '');
  const starts = [];
  if (str.trimStart().startsWith('{')) starts.push(str.indexOf('{'));
  const re = /\n\{/g;
  let m;
  while ((m = re.exec(str))) starts.push(m.index + 1);
  const end = str.lastIndexOf('}');
  let best = null;
  for (const i of starts) {
    if (i < 0 || end <= i) continue;
    try {
      const o = JSON.parse(str.slice(i, end + 1));
      if (o && typeof o === 'object' && (!best || JSON.stringify(o).length > JSON.stringify(best).length)) best = o;
    } catch { /* continue */ }
  }
  return best;
}

function runExternal(label, scriptArgs, opts = {}) {
  const logPath = join(reportsDir, 'gate-' + label + '.log');
  const timeoutMs = opts.timeoutMs || 480000;
  return new Promise((resolve) => {
    const t0 = Date.now();
    writeFileSync(logPath, `$ ${process.execPath} ${scriptArgs.join(' ')}\n`);
    const outStream = createWriteStream(logPath, { flags: 'a' });
    const p = spawn(opts.cmd || process.execPath, scriptArgs, {
      cwd: root,
      env: { ...process.env, CHROME_BIN: chrome },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let captured = '';
    let killedForTimeout = false;
    const timer = setTimeout(() => { killedForTimeout = true; try { p.kill('SIGKILL'); } catch { /* ignore */ } }, timeoutMs);
    p.stdout.on('data', (d) => { const s = String(d); outStream.write(s); captured = (captured + s).slice(-4 * 1024 * 1024); });
    p.stderr.on('data', (d) => { const s = String(d); outStream.write('[stderr] ' + s); captured = (captured + s).slice(-4 * 1024 * 1024); });
    p.on('error', (e) => { outStream.write('\n[spawn error] ' + e.message + '\n'); });
    p.on('close', (code, signal) => {
      clearTimeout(timer);
      outStream.end(`\n[exit ${code} signal ${signal} ${Date.now() - t0}ms]\n`);
      let json = parseJsonTail(captured);
      if (opts.jsonFile && existsSync(opts.jsonFile)) {
        try { json = JSON.parse(readFileSync(opts.jsonFile, 'utf8')); } catch { /* keep tail */ }
      }
      console.log(`[gate] ${label} exit=${code} ${Date.now() - t0}ms`);
      resolve({ label, exitCode: code, signal, timedOut: killedForTimeout, ms: Date.now() - t0, logPath, json });
    });
  });
}

async function runGates() {
  const gatesDir = join(outDir, 'gates');
  mkdirSync(gatesDir, { recursive: true });
  const gates = {};

  // 1. Node 单测 + 红队（不依赖 shell glob，跨平台展开 *.test.js）
  const testFiles = [];
  for (const d of ['tests/unit', 'tests/redteam']) {
    for (const f of readdirSync(join(root, d)).sort()) if (f.endsWith('.test.js')) testFiles.push(`${d}/${f}`);
  }
  const nodeT = await runExternal('node-tests', ['--test', ...testFiles], { timeoutMs: 360000 });
  const ntText = readFileSync(nodeT.logPath, 'utf8');
  const numOf = (name) => {
    const m = ntText.match(new RegExp('^(?:#|ℹ)\\s*' + name + '\\s+(\\d+)', 'm'));
    return m ? Number(m[1]) : -1;
  };
  const nodeCounts = { tests: numOf('tests'), pass: numOf('pass'), fail: numOf('fail') };
  gates.node = nodeCounts;
  ck('gate-node-unit-redteam-all-green', 'gates', 'P1', nodeT.exitCode === 0 && nodeCounts.fail === 0 && nodeCounts.pass === nodeCounts.tests && nodeCounts.tests >= 343, { ...nodeCounts, exitCode: nodeT.exitCode, mergedMinExpected: 343, log: nodeT.logPath }, 'T111-09');

  // 2. selftest 228+
  const stFile = join(gatesDir, 'selftest.json');
  const stRun = await runExternal('selftest', ['tests/redteam/harness-ui-selftest.mjs', '--report', stFile], { timeoutMs: 420000, jsonFile: stFile });
  const st = stRun.json;
  gates.selftest = st ? { total: st.total, passed: st.passed, failed: st.failed, ok: st.ok } : null;
  ck('gate-selftest', 'gates', 'P1', stRun.exitCode === 0 && st && st.ok === true && st.failed === 0 && st.passed === st.total && st.total >= 228, gates.selftest || { exitCode: stRun.exitCode }, 'T111-09');

  // 3. cloud_ui_smoke 133+
  const cloudRun = await runExternal('cloud-ui-smoke', ['scripts/cloud_ui_smoke.mjs', '--screenshots', join(gatesDir, 'cloud-shots')], { timeoutMs: 420000 });
  const cu = cloudRun.json;
  gates.cloud = cu ? { total: cu.total, passed: cu.passed, failed: cu.failed, ok: cu.ok } : null;
  ck('gate-cloud-ui-smoke', 'gates', 'P1', cloudRun.exitCode === 0 && cu && cu.ok === true && cu.failed === 0 && cu.total >= 133, gates.cloud || { exitCode: cloudRun.exitCode }, 'T111-09');

  // 4. g3 strict 25/25
  const g3Run = await runExternal('g3-strict', ['scripts/g3_material_check.mjs', '--strict'], { timeoutMs: 120000 });
  const g3 = g3Run.json;
  gates.g3 = g3 ? { total: g3.total, passed: g3.passed, failed: g3.failed, ok: g3.ok } : null;
  ck('gate-g3-material-strict-25', 'gates', 'P1', g3Run.exitCode === 0 && g3 && g3.ok === true && g3.total === 25 && g3.passed === 25, gates.g3 || { exitCode: g3Run.exitCode }, 'T111-09');

  // 5. t30a --strict --no-network openP0/P1=0
  const t30aFile = join(gatesDir, 't30a.json');
  const t30aRun = await runExternal('t30a', ['tests/redteam/t30a-materials.mjs', '--strict', '--no-network', '--report', t30aFile], { timeoutMs: 180000, jsonFile: t30aFile });
  const t30a = t30aRun.json;
  gates.t30a = t30a ? { ok: t30a.ok, gating: t30a.gating, failedChecks: t30a.failedChecks || (t30a.checks || []).filter((c) => c.ok === false).map((c) => c.id) } : null;
  const t30aOpenP0P1 = t30a && (t30a.gating ? (t30a.gating.openP0 === 0 && t30a.gating.openP1 === 0) : (t30a.ok === true));
  ck('gate-t30a-open-p0-p1-zero', 'gates', 'P1', t30aRun.exitCode === 0 && t30aOpenP0P1, gates.t30a || { exitCode: t30aRun.exitCode }, 'T111-09');

  // 6. t30b 3/3 四视口
  const t30bFile = join(gatesDir, 't30b.json');
  const t30bRun = await runExternal('t30b', ['tests/redteam/t30b-site-chrome.mjs', '--report', t30bFile, '--screenshots', join(gatesDir, 't30b-shots')], { timeoutMs: 180000, jsonFile: t30bFile });
  const t30b = t30bRun.json;
  let t30bPassInfo = null;
  if (t30b) {
    if (Array.isArray(t30b.checks)) {
      const passed = t30b.checks.filter((c) => (c.passed !== undefined ? c.passed : c.ok)).length;
      t30bPassInfo = { passed, total: t30b.checks.length, text: `${passed}/${t30b.checks.length}`, viewportsOk: Array.isArray(t30b.viewports) && t30b.viewports.every((v) => v.ok), ok: t30b.ok };
    } else {
      t30bPassInfo = { ok: t30b.ok, checksPassed: t30b.checksPassed };
    }
  }
  gates.t30b = t30bPassInfo;
  ck('gate-t30b-site-chrome', 'gates', 'P1', t30bRun.exitCode === 0 && t30bPassInfo && t30bPassInfo.ok === true && (!t30bPassInfo.total || t30bPassInfo.passed === t30bPassInfo.total) && t30bPassInfo.viewportsOk !== false, t30bPassInfo || { exitCode: t30bRun.exitCode }, 'T111-09');

  // 7. t108 embed 15/15
  const t108File = join(gatesDir, 't108.json');
  const t108Run = await runExternal('t108', ['tests/redteam/t108-embed.mjs', '--report', t108File], { timeoutMs: 180000, jsonFile: t108File });
  const t108 = t108Run.json;
  const t108PassInfo = t108 && Array.isArray(t108.checks) ? { ok: t108.ok, passed: t108.checks.filter((c) => c.passed).length, total: t108.checks.length, failedIds: t108.checks.filter((c) => !c.passed).map((c) => c.id) } : (t108 ? { ok: t108.ok, checksPassed: t108.checksPassed } : null);
  gates.t108 = t108PassInfo;
  ck('gate-t108-embed', 'gates', 'P1', t108Run.exitCode === 0 && t108PassInfo && t108PassInfo.ok === true, t108PassInfo || { exitCode: t108Run.exitCode }, 'T111-09');

  // 8. t102 visual,release,perf（按 t102 自身阻断策略 exit/failedBlockingCount 判定，同时如实记录非阻断 ok:false 计数）
  const t102Out = join(gatesDir, 't102');
  const t102Run = await runExternal('t102', ['tests/redteam/t102-final.mjs', '--sections', 'visual,release,perf', '--out', t102Out], { timeoutMs: 600000 });
  let t102Full = null;
  try { t102Full = JSON.parse(readFileSync(join(t102Out, 't102-final-report.json'), 'utf8')); } catch { /* ignore */ }
  const t102s = t102Full ? t102Full.summary : (t102Run.json || {});
  const t102NonPassing = t102Full ? t102Full.checks.filter((c) => c.ok === false).map((c) => ({ id: c.id, severity: c.severity })) : [];
  const t102Info = { exitCode: t102Run.exitCode, ok: t102s.ok, checksTotal: t102s.checksTotal, failedBlockingCount: t102s.failedBlockingCount, p2FailedCount: t102s.p2FailedCount, visual: t102s.visual ? { total: t102s.visual.total, passed: t102s.visual.passed, failed: t102s.visual.failed } : null, nonBlockingFalseChecks: t102NonPassing };
  gates.t102 = t102Info;
  ck('gate-t102-visual-release-perf', 'gates', 'P1', t102Run.exitCode === 0 && t102s.failedBlockingCount === 0 && t102Info.visual && t102Info.visual.total === 96 && t102Info.visual.passed === 96 && t102Info.visual.failed === 0 && t102Info.checksTotal >= 113, t102Info, 'T111-09');

  // 9. t103b_audit 与 t103_audit（写 gitignored private/t-103*）
  const t103bRun = await runExternal('t103b-audit', ['scripts/t103b_audit.mjs'], { timeoutMs: 300000 });
  const t103b = t103bRun.json;
  gates.t103b = t103b ? { ok: t103b.ok, total: t103b.total, passed: t103b.passed, failed: t103b.failed, failedChecks: (t103b.failedChecks || []).map((c) => c.id || c) } : null;
  ck('gate-t103b-audit-83', 'gates', 'P1', t103bRun.exitCode === 0 && t103b && t103b.ok === true && t103b.failed === 0 && t103b.total >= 83, gates.t103b || { exitCode: t103bRun.exitCode }, 'T111-09');

  const t103Run = await runExternal('t103-audit', ['scripts/t103_audit.mjs'], { timeoutMs: 300000 });
  const t103 = t103Run.json;
  gates.t103 = t103 ? { ok: t103.ok, total: t103.total, passed: t103.passed, failed: t103.failed, failedChecks: (t103.failedChecks || []).map((c) => c.id || c) } : null;
  ck('gate-t103-audit-34', 'gates', 'P1', t103Run.exitCode === 0 && t103 && t103.ok === true && t103.failed === 0 && t103.total >= 34, gates.t103 || { exitCode: t103Run.exitCode }, 'T111-09');

  // 10. t103c static,ui 回归（P0/P1 失败为 0；如实记录 checksTotal/passed/P2）
  const t103cOut = join(gatesDir, 't103c');
  const t103cRun = await runExternal('t103c-static-ui', ['tests/redteam/t103c-agent-collab.mjs', '--sections', 'static,ui', '--out', t103cOut], { timeoutMs: 480000 });
  let t103cRep = null;
  try { t103cRep = JSON.parse(readFileSync(join(t103cOut, 't103c-report.json'), 'utf8')); } catch { /* ignore */ }
  const t103cInfo = t103cRep ? { exitCode: t103cRun.exitCode, ok: t103cRep.ok, summary: t103cRep.summary } : { exitCode: t103cRun.exitCode, ok: false };
  gates.t103cStaticUi = t103cInfo;
  ck('gate-t103c-static-ui-regression', 'gates', 'P1', t103cRun.exitCode === 0 && t103cRep && t103cRep.ok === true && t103cRep.summary.failedBySeverity.P0 === 0 && t103cRep.summary.failedBySeverity.P1 === 0 && t103cRep.summary.checksTotal >= 337, t103cInfo, 'T111-09');

  // 11. T-90 跨链交叉回归
  const t90File = join(gatesDir, 't90.json');
  const t90Run = await runExternal('t90', ['tests/redteam/t90-crosslink.mjs', '--report', t90File], { timeoutMs: 480000, jsonFile: t90File });
  const t90j = t90Run.json;
  const t90Totals = t90j && (t90j.totals || (t90j.summary && t90j.summary.totals));
  gates.t90 = t90Totals || (t90j ? { ok: t90j.ok } : null);
  const t90Ok = t90Run.exitCode === 0 && t90j && t90j.ok === true && (t90Totals ? (t90Totals.failed === 0 && (!t90Totals.p0Failed || t90Totals.p0Failed === 0) && (!t90Totals.p1Failed || t90Totals.p1Failed === 0)) : true);
  ck('gate-t90-crosslink', 'gates', 'P1', t90Ok, { exitCode: t90Run.exitCode, totals: t90Totals }, 'T111-09');

  // 12. T-92 导出/回放回归
  const t92File = join(gatesDir, 't92.json');
  const t92Run = await runExternal('t92', ['tests/redteam/t92-export-replay.mjs', '--report', t92File], { timeoutMs: 540000, jsonFile: t92File });
  const t92j = t92Run.json;
  const t92Info = t92j ? { ok: t92j.ok, total: t92j.total || (t92j.summary && t92j.summary.total), passed: t92j.passed || (t92j.summary && t92j.summary.passed), failed: t92j.failed !== undefined ? t92j.failed : (t92j.summary && t92j.summary.failed), failedBySeverity: t92j.failedBySeverity || null } : null;
  gates.t92 = t92Info;
  ck('gate-t92-export-replay', 'gates', 'P1', t92Run.exitCode === 0 && t92Info && t92Info.ok === true && t92Info.failed === 0, t92Info || { exitCode: t92Run.exitCode }, 'T111-09');

  // 13. perf_budget 构建确定性 + 预算 + 严格 CSS 卫生
  const perfFile = join(gatesDir, 'perf-budget.json');
  const perfRun = await runExternal('perf-budget', ['scripts/perf_budget.mjs', '--json', perfFile], { timeoutMs: 240000, jsonFile: perfFile });
  const pj = perfRun.json;
  const perfInfo = pj ? {
    ok: pj.ok, problems: pj.problems,
    harness: pj.sizes && pj.sizes.harness ? { bytes: pj.sizes.harness.bytes, gzip9: pj.sizes.harness.gzip9, headroom: 224933 - pj.sizes.harness.gzip9, deterministic: pj.sizes.harness.deterministic, matchesRelease: pj.sizes.harness.matchesRelease, sha256: pj.sizes.harness.sha256 } : null,
    hygiene: pj.hygiene ? pj.hygiene['src/ui/harness.css'] : null,
    legacySha: pj.sizes && pj.sizes.legacy && pj.sizes.legacy.sha256
  } : null;
  gates.perf = perfInfo;
  const perfStrictOk = perfRun.exitCode === 0 && perfInfo && perfInfo.ok === true && perfInfo.harness && perfInfo.harness.deterministic && perfInfo.harness.matchesRelease &&
    perfInfo.harness.gzip9 <= 223397 && perfInfo.harness.headroom >= 1536 && perfInfo.legacySha === LEGACY_SHA &&
    perfInfo.hygiene && perfInfo.hygiene.duplicateSelectors <= 479 && perfInfo.hygiene.overriddenDeclarations < 297 && perfInfo.hygiene.important <= 19 && perfInfo.hygiene.deadTokens === 0;
  ck('gate-perf-budget-deterministic-strict-hygiene', 'gates', 'P1', perfStrictOk, perfInfo || { exitCode: perfRun.exitCode }, 'T111-09');

  // 14. check.mjs 与 privacy_scan.mjs
  const checkRun = await runExternal('check', ['scripts/check.mjs'], { timeoutMs: 120000 });
  const cj = checkRun.json;
  gates.check = cj ? { ok: cj.ok, privacyFindings: cj.privacyFindings, problems: cj.problems } : { exitCode: checkRun.exitCode };
  ck('gate-check-mjs', 'gates', 'P0', checkRun.exitCode === 0 && cj && cj.ok === true && cj.privacyFindings === 0, gates.check, 'T111-09');

  const privRun = await runExternal('privacy-scan', ['scripts/privacy_scan.mjs'], { timeoutMs: 120000 });
  const pv = privRun.json;
  gates.privacy = pv ? { ok: pv.ok, filesScanned: pv.filesScanned, findings: pv.findings } : { exitCode: privRun.exitCode };
  ck('gate-privacy-scan-zero-findings', 'gates', 'P0', privRun.exitCode === 0 && pv && pv.ok === true && (pv.findings || []).length === 0, gates.privacy, 'T111-09');

  // 15. t103c gates 段（12 项嵌套门禁；默认开启以保证 §1 全覆盖，可用 --no-t103c-gates 跳过）
  if (!process.argv.includes('--no-t103c-gates')) {
    const t103cGOut = join(gatesDir, 't103c-gates');
    const t103cGRun = await runExternal('t103c-gates', ['tests/redteam/t103c-agent-collab.mjs', '--sections', 'gates', '--out', t103cGOut], { timeoutMs: 900000 });
    let t103cGRep = null;
    try { t103cGRep = JSON.parse(readFileSync(join(t103cGOut, 't103c-report.json'), 'utf8')); } catch { /* ignore */ }
    const t103cGInfo = t103cGRep ? { exitCode: t103cGRun.exitCode, ok: t103cGRep.ok, summary: t103cGRep.summary, gateChecks: t103cGRep.checks.filter((c) => c.section === 'gates' || c.area === 'gates').map((c) => ({ id: c.id, state: c.state })) } : { exitCode: t103cGRun.exitCode };
    gates.t103cGates = t103cGInfo;
    ck('gate-t103c-gates-12-section', 'gates', 'P1', t103cGRun.exitCode === 0 && t103cGRep && t103cGRep.ok === true && t103cGRep.summary.failed === 0, t103cGInfo, 'T111-09');
  }

  return gates;
}

// ---------- main ----------
async function main() {
  const progress = [];
  let staticInfo = { fingerprints: collectFingerprints(), staticFeaturePresent: detectStaticFeaturePresent(), git: {} };
  if (has('static')) {
    progress.push('static');
    staticInfo = runStatic();
  }
  let uiRes = { screenshots: [], chromeVersion: '' };
  if (has('ui')) {
    progress.push('ui');
    uiRes = await runUI(staticInfo.staticFeaturePresent);
    uiScreenshotsRef = uiRes.screenshots || [];
    uiStateSummaryRef = uiRes.stateSummary || [];
    chromeVersionGlobal = uiRes.chromeVersion || '';
    const requiredShots = [];
    for (const [w] of (viewportFilter ? VPS.filter(([vw]) => viewportFilter.has(vw)) : VPS)) {
      requiredShots.push(`t111-${w}-idle.png`, `t111-${w}-wait.png`);
    }
    const shotByName = Object.fromEntries(uiScreenshotsRef.map((s) => [s.file, s]));
    const missingOrBadShots = requiredShots.filter((name) => !shotByName[name] || !shotByName[name].dimOk);
    ck('ui-required-screenshots-4-viewports-idle-wait', 'ui', 'P1', missingOrBadShots.length === 0, { required: requiredShots, missingOrBadShots, shotsDir, capturedOk: uiScreenshotsRef.filter((s) => s.dimOk).map((s) => s.file) }, 'T111-09');
  }
  let gates = {};
  if (has('gates')) {
    progress.push('gates');
    gates = await runGates();
  }

  const failByP = (p) => checks.filter((c) => c.severity === p && c.state === 'fail');
  const niAll = checks.filter((c) => c.state === 'not-implemented');
  const notRunAll = checks.filter((c) => c.state === 'not-run');
  const p0Fail = failByP('P0');
  const p1Fail = failByP('P1');
  const p2Fail = failByP('P2');
  const hasBlockingFail = p0Fail.length + p1Fail.length > 0;
  const hasNi = niAll.length > 0;
  const hasP2Fail = p2Fail.length > 0;
  const exitCode = (hasBlockingFail || hasNi || (strictAll && hasP2Fail)) ? 1 : 0;

  const implementationStatus = (staticInfo.staticFeaturePresent && domCanvasSeen && domSvgSeen)
    ? 'implemented'
    : (!staticInfo.staticFeaturePresent && !domCanvasSeen && !domSvgSeen ? 'not-implemented' : 'partial');

  const findings = Object.keys(FINDINGS).map((id) => {
    const meta = FINDINGS[id];
    const related = checks.filter((c) => c.finding === id);
    const failed = related.filter((c) => c.state === 'fail');
    const ni = related.filter((c) => c.state === 'not-implemented');
    const nr = related.filter((c) => c.state === 'not-run');
    const status = failed.length ? 'open' : (ni.length ? 'not-implemented' : (related.length && nr.length === related.length ? 'not-run' : (related.length ? 'closed' : 'not-triggered')));
    return {
      id, severity: meta.severity, priority: meta.priority, title: meta.title, file: meta.file,
      expected: meta.expected, repro: meta.repro, suggestedTest: meta.test,
      status, relatedChecks: related.length, failedCount: failed.length, notImplementedCount: ni.length, notRunCount: nr.length,
      failedChecks: failed.map((c) => c.id), notImplementedChecks: ni.map((c) => c.id),
      sampleActual: failed.slice(0, 3).map((c) => ({ id: c.id, detail: c.detail })), sampleNotImplemented: ni.slice(0, 2).map((c) => ({ id: c.id, detail: c.detail }))
    };
  }).filter((f) => f.status !== 'not-triggered');

  const bySeverity = {};
  for (const s of ['P0', 'P1', 'P2']) {
    const all = checks.filter((c) => c.severity === s);
    bySeverity[s] = {
      level: LEVEL_OF[s], total: all.length,
      pass: all.filter((c) => c.state === 'pass').length,
      fail: all.filter((c) => c.state === 'fail').length,
      notImplemented: all.filter((c) => c.state === 'not-implemented').length,
      notRun: all.filter((c) => c.state === 'not-run').length
    };
  }
  const byLevel = {};
  for (const [lvl, p] of [['blocker', 'P0'], ['major', 'P1'], ['minor', 'P2']]) byLevel[lvl] = bySeverity[p];

  const report = {
    task: 'T-111',
    title: '协作面板画布式实时流程图 · 独立红队验收',
    generatedAt: new Date().toISOString(),
    ok: exitCode === 0,
    exitCode,
    policy: 'not-implemented 不计为通过；默认 P0/P1 fail 或 not-implemented → exit 1；--strict 时 P2/minor fail 也 → exit 1。',
    sections: sections.filter((s) => ['static', 'ui', 'gates'].includes(s)),
    progress,
    implementationStatus,
    baseline: {
      expectedFromPrompt: BASELINE_MAIN_SHORT,
      expectedFullFromPrompt: BASELINE_MAIN_FULL,
      originMainFetchedAtRun: staticInfo.git ? staticInfo.git.originMainSha : '',
      headAtRun: staticInfo.git ? staticInfo.git.headSha : '',
      note: '任务前已执行 git fetch origin --prune；db33c922d457c5770427b9d3a87e05688167f2d5 与任务书 db33c92 一致'
    },
    environment: { node: process.version, platform: process.platform, arch: process.arch, chrome: chrome || 'not-found', chromeVersion: chromeVersionGlobal || (uiRes && uiRes.chromeVersion) || '', tool: 'real Chrome via CDP (--headless=new), file:// offline release/study-agent-harness.html' },
    summary: {
      total: checks.length,
      pass: checks.filter((c) => c.state === 'pass').length,
      fail: checks.filter((c) => c.state === 'fail').length,
      notImplemented: niAll.length,
      notRun: notRunAll.length,
      failedBySeverity: { P0: p0Fail.length, P1: p1Fail.length, P2: p2Fail.length },
      bySeverity, byLevel,
      findingsOpen: { blocker: findings.filter((f) => f.status === 'open' && f.severity === 'blocker').length, major: findings.filter((f) => f.status === 'open' && f.severity === 'major').length, minor: findings.filter((f) => f.status === 'open' && f.severity === 'minor').length },
      findingsNotImplemented: findings.filter((f) => f.status === 'not-implemented').map((f) => f.id)
    },
    notes: [
      '768 布局口径（已裁定）：narrow 为 <768px，768 属 mid 两列（1440/1024/768 两列蛇形、闸门跨两列、mid 节点宽 ≥110），320 为 narrow 单列（节点宽 ≥240、窄屏对话框全屏）。此前验收草稿把 768 按单列断言，本次仅按已裁定契约修正该阈值比较，其余断言与 615 检查项数量保持不变。',
      'CSS 卫生严格上限：t100 与任务书 §1 为 duplicateSelectors≤479、overriddenDeclarations<297、important≤19；scripts/perf_budget.mjs 内 LIMITS.hygiene 为 515/350/40（更宽松）。本脚本两者都查，严格判定按 479/<297/19。',
      't102「113 checks 0 failed」官方口径实为 exit 0 / failedBlockingCount=0 / visual 96/96；仓库 t102 还存在非阻断 severity=info 的 baseline-head-equals-origin-main（基线非 T-102 提交即 ok:false）与 P2 perf-offline-visible-opacity-caveat。本报告如实记录 nonBlockingFalseChecks，不把 info/P2 非阻断写成 0。',
      'harness.js 禁止任何 http(s):// 字面量（含 http://www.w3.org/2000/svg）：实现 SVG 建议用内联 <svg> 字符串 + innerHTML 或模板，避免 createElementNS 字符串触发静态红线。'
    ],
    staticFeaturePresent: Boolean(staticInfo.staticFeaturePresent),
    domCanvasSeen, domSvgSeen,
    fingerprints: staticInfo.fingerprints,
    gates,
    findings,
    checks,
    screenshots: (uiScreenshotsRef || []).map((s) => ({ ...s, dimOk: s.dimOk })),
    liveStateSummary: uiStateSummaryRef
  };

  const reportPath = join(outDir, 't111-canvas-report.json');
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  const summaryOut = {
    ok: report.ok, exitCode, implementationStatus, sections: report.sections,
    summary: report.summary,
    openFindings: findings.filter((f) => f.status === 'open' || f.status === 'not-implemented').map((f) => ({ id: f.id, status: f.status, severity: f.severity, failed: f.failedCount, notImplemented: f.notImplementedCount })),
    gatesSummary: Object.fromEntries(Object.entries(gates).map(([k, v]) => [k, v && typeof v === 'object' ? { ok: v.ok !== undefined ? v.ok : null, total: v.total || v.tests || v.checks || null, passed: v.passed !== undefined ? v.passed : (v.pass !== undefined ? v.pass : null), failed: v.failed !== undefined ? v.failed : (v.fail !== undefined ? v.fail : null) } : v])),
    screenshots: { dir: shotsDir, count: screenshotsCountFromChecks(report.screenshots), dimFailures: report.screenshots.filter((s) => !s.dimOk).map((s) => s.file) },
    report: reportPath
  };
  console.log(JSON.stringify(summaryOut, null, 2));
  process.exitCode = exitCode;
}

let uiScreenshotsRef = [];
let uiStateSummaryRef = [];
function screenshotsCountFromChecks(arr) { return (arr || []).filter((s) => s.dimOk).length; }

let chromeVersionGlobal = '';

main().catch((e) => {
  console.error(String(e && e.stack ? e.stack : e));
  process.exit(2);
});

