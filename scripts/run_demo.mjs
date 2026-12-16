// 运行内置演示任务并可选导出 RunBundle / 研究档案（离线、零依赖、确定性）。
// 用法：
//   node scripts/run_demo.mjs [--out <dir>] [--gate accept_fix|edit|override] [--reason <text>]
// 默认 Gate 动作 accept_fix；override 必须提供非空理由（空理由会被 GateManager 拒绝）。
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBuiltInDemo } from '../src/harness/demo.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

function parseArgs(argv) {
  const args = { gate: 'accept_fix', out: null, reason: '' };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--out') args.out = argv[++i];
    else if (token === '--gate') args.gate = argv[++i];
    else if (token === '--reason') args.reason = argv[++i] ?? '';
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
let result;
if (args.gate === 'accept_fix') {
  result = runBuiltInDemo({ root });
} else if (args.gate === 'override') {
  if (!args.reason || args.reason.trim() === '') {
    console.error('override 必须提供非空 --reason');
    process.exit(2);
  }
  result = runBuiltInDemo({
    root,
    gateDecisions: [{ gateId: 'gate-01', action: 'override', actor: 'human:owner', reason: args.reason }]
  });
} else if (args.gate === 'edit') {
  const pre = runBuiltInDemo({ root, autoDecide: false });
  const blockers = pre.atGate.findings.filter((f) => f.severity === 'blocker' && f.status === 'open');
  const decisions = blockers.map((b) => ({
    gateId: 'gate-01',
    findingId: b.id,
    action: 'edit',
    actor: 'human:owner',
    reason: args.reason || '人工改写为审慎表述',
    editedText: b.category === 'overreach'
      ? '学习时间与数学成绩的关联为观察性相关，不能推断因果关系。'
      : '待验证假设：家庭支持与数学成绩的关系需要补充可核对证据后再讨论。'
  }));
  const snapshot = pre.runtime.applyGateDecisions(decisions);
  const exported = pre.runtime.exportRun();
  result = { runtime: pre.runtime, snapshot, bundle: exported.bundle, markdown: exported.markdown, files: exported.files };
} else {
  console.error(`未知 --gate：${args.gate}（可选 accept_fix|edit|override）`);
  process.exit(2);
}

if (!result.files) {
  console.error(JSON.stringify({ ok: false, status: result.snapshot.status, findings: result.snapshot.findings }, null, 2));
  process.exit(1);
}
let written = [];
if (args.out) {
  const outDir = resolve(args.out);
  mkdirSync(outDir, { recursive: true });
  for (const [name, content] of Object.entries(result.files)) {
    writeFileSync(join(outDir, name), content, 'utf8');
  }
  written = Object.keys(result.files).map((name) => join(outDir, name));
}
const summary = {
  ok: true,
  brand: 'Study Agent',
  status: result.snapshot.status,
  artifacts: result.snapshot.artifacts.map((a) => ({
    id: a.id,
    type: a.type,
    version: a.version,
    supersedes: a.supersedes ?? null,
    hash: a.hash
  })),
  claims: result.snapshot.claims.length,
  findings: result.snapshot.findings.map((f) => ({
    id: f.id,
    severity: f.severity,
    category: f.category,
    status: f.status,
    claimId: f.claimId ?? null
  })),
  decisions: result.snapshot.decisions.map((d) => ({
    gateId: d.gateId,
    findingId: d.findingId ?? null,
    action: d.action,
    actor: d.actor,
    reason: d.reason
  })),
  checkpoints: result.snapshot.checkpoints.length,
  bundleHashes: result.bundle.hashes,
  written
};
console.log(JSON.stringify(summary, null, 2));
