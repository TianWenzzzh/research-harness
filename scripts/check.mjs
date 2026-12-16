// 仓库基础检查（G0 骨架版）：必需文档、红线关键词、隐私扫描
// 用法：node scripts/check.mjs
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanRepository } from './privacy_scan.mjs';
import { verifyCommittedData } from './fetch_data.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const problems = [];

const required = [
  'README.md', '.gitignore', '.gitattributes', 'package.json',
  'docs/00-brief.md', 'docs/01-rubric-map.md', 'docs/02-evidence-protocol.md',
  'docs/03-decisions.md', 'docs/architecture.md', 'docs/contracts.md',
  'docs/roadmap.md', 'docs/ownership.md', 'docs/repo-guide.md', 'docs/team-work-spec.md',
  'docs/research/user-test-kit.md', 'docs/ideas.md',
  'docs/research/yanban-foundation-analysis.md', 'docs/research/harness-landscape-20261216.md',
  'scripts/check.mjs', 'scripts/privacy_scan.mjs', 'scripts/fetch_data.mjs',
  'public-samples/uci-student-performance.source.json',
  'tests/unit/scaffold.test.js', '.github/workflows/ci.yml'
];
for (const rel of required) if (!existsSync(join(root, rel))) problems.push(`缺少必需文件：${rel}`);

const brief = existsSync(join(root, 'docs/00-brief.md')) ? readFileSync(join(root, 'docs/00-brief.md'), 'utf8') : '';
for (const needle of ['科研 Agent 底座', '科研协作 Harness', '研伴', '不提交', '真人测试']) {
  if (!brief.includes(needle)) problems.push(`00-brief.md 缺少关键内容：${needle}`);
}

// 产品文档（除决策/说明历史外）不应残留旧产品名作为当前定位
const docsToCheck = ['README.md', 'docs/00-brief.md', 'docs/01-rubric-map.md', 'docs/roadmap.md'];
for (const rel of docsToCheck) {
  const p = join(root, rel);
  if (!existsSync(p)) continue;
  const text = readFileSync(p, 'utf8');
  if (/可核验判定台/.test(text)) problems.push(`${rel} 仍把旧方向“可核验判定台”当作当前产品`);
}

const privacy = scanRepository(root);
if (!privacy.ok) for (const f of privacy.findings) problems.push(`隐私扫描命中：${f.file}:${f.line} ${f.kind}（${f.note}）`);

// T-05：数据来源清单与内置副本必须离线可复算；未通过校验不得视为已内置。
const dataSource = verifyCommittedData({ root });
if (!dataSource.ok) for (const p of dataSource.problems) problems.push(`数据来源校验失败：${p}`);

const report = {
  ok: problems.length === 0,
  filesScanned: privacy.filesScanned,
  privacyFindings: privacy.findings.length,
  dataSource,
  problems
};
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
