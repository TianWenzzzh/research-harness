'use strict';
// 红队反例（T-04 · 独立断言）：仓库级守卫。
// 这些断言不替代运行时行为反例（见 docs/qa/g1-redteam-plan.md §2/§6），而是保证：
// 证据口径/契约不变量/红队计划/来源清单/CI 门禁不被静默削弱，且未验证的数据不被写成已内置。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(repoRoot, rel));

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

test('RT-REPO-01 证据口径文档保留四类标注与红线要求', () => {
  const p = read('docs/02-evidence-protocol.md');
  for (const needle of ['真实公开数据', '演示语料', '合成反例', '模型生成', '真人测试', 'SHA-256']) {
    assert.ok(p.includes(needle), `02-evidence-protocol.md 缺少：${needle}`);
  }
  assert.match(p, /不编造/);
  assert.match(p, /未执行就写.*0/);
  assert.match(p, /不把“测试全绿”当作|自动化测试全绿不等于/);
  assert.match(p, /不写“首创|首创、唯一、世界第一/);
});

test('RT-REPO-02 红队计划覆盖 contracts.md §3 全部 17 条不变量并给出测试 ID', () => {
  const contracts = read('docs/contracts.md');
  const plan = read('docs/qa/g1-redteam-plan.md');
  for (let i = 1; i <= 17; i++) {
    assert.match(contracts, new RegExp(`^${i}\\. `, 'm'), `contracts.md §3 缺少不变量 ${i}`);
    const row = plan.split(/\r?\n/).find((line) => new RegExp(`^\\|\\s*${i}\\s*\\|`).test(line));
    assert.ok(row, `红队计划缺少不变量 ${i} 的覆盖行`);
    assert.match(row, /RT-[A-Z]+-\d+/, `不变量 ${i} 行缺少测试 ID`);
  }
  for (const word of ['SessionLog', 'ContextRefs', 'ToolRegistry', 'override', 'blocker', 'replay', '演示语料', '注入', '预算', 'Checkpoint', 'fork', '单写']) {
    assert.ok(plan.includes(word), `红队计划缺少关键攻击面：${word}`);
  }
});

test('RT-REPO-03 不变量覆盖矩阵每行标注落地状态', () => {
  const plan = read('docs/qa/g1-redteam-plan.md');
  for (let i = 1; i <= 17; i++) {
    const row = plan.split(/\r?\n/).find((line) => new RegExp(`^\\|\\s*${i}\\s*\\|`).test(line));
    assert.ok(row, `缺少不变量 ${i} 行`);
    assert.match(row, /待 stub|部分已交|已交付/, `不变量 ${i} 行未标注状态`);
  }
});

test('RT-REPO-04 数据来源审计清单含类别/来源/许可证/哈希/必填字段与 blocker 规则', () => {
  const doc = read('docs/qa/data-provenance-checklist.md');
  for (const needle of [
    'real_public', 'demo_corpus', 'synthetic', 'model_generated', 'user_provided',
    '许可证', 'SHA-256', 'sha256', '字节', '获取日期', '来源', 'blocker',
    '不得标', '签核', '当前仓库快照'
  ]) {
    assert.ok(doc.includes(needle), `data-provenance-checklist.md 缺少：${needle}`);
  }
  assert.match(doc, /不得导出为 final dossier|不得导出.*final dossier/);
  assert.match(doc, /不得在 UI\/文档\/导出中写成“已内置”|不得.*写成“已内置”/);
});

test('RT-REPO-05 CI 与 npm test 都必须运行 tests/redteam', () => {
  const ci = read('.github/workflows/ci.yml');
  assert.match(ci, /tests\/redteam\/\*\.test\.js/, 'CI 未运行红队测试');
  assert.match(ci, /tests\/unit\/\*\.test\.js/, 'CI 未运行单测');
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.scripts.test, /tests\/redteam\/\*\.test\.js/, 'npm test 未包含红队测试');
  const redteamTests = fs.readdirSync(path.join(repoRoot, 'tests/redteam')).filter((f) => f.endsWith('.test.js'));
  assert.ok(redteamTests.length > 0, 'tests/redteam 下应至少有一个反例测试文件');
});

test('RT-REPO-06 对外文档不得在非否定语境使用夸大词', () => {
  const files = [
    'README.md', 'docs/00-brief.md', 'docs/01-rubric-map.md', 'docs/architecture.md',
    'docs/qa/g1-redteam-plan.md', 'docs/qa/data-provenance-checklist.md'
  ];
  const banned = ['首创', '世界第一', '世界顶尖', '全面领先', '保证第一'];
  const negation = /不|禁|勿|避免|无|非|禁止|不得|不得使用/;
  for (const rel of files) {
    if (!exists(rel)) continue;
    const lines = read(rel).split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const word of banned) {
        if (line.includes(word) && !negation.test(line)) {
          assert.fail(`${rel}:${idx + 1} 出现非否定语境的夸大词“${word}”：${line.trim()}`);
        }
      }
    });
  }
});

test('RT-REPO-07 尚无内置数据/语料文件时，文档不得宣称已内置 UCI/学生成绩数据', () => {
  const dataFiles = [
    ...walkFiles(path.join(repoRoot, 'src/data')),
    ...walkFiles(path.join(repoRoot, 'public-samples'))
  ];
  if (dataFiles.length > 0) {
    // 数据落地后由来源审计清单与 RunBundle 反例接管；此处不误判。
    return;
  }
  const docs = ['README.md', ...walkFiles(path.join(repoRoot, 'docs')).map((f) => path.relative(repoRoot, f).split(path.sep).join('/'))]
    .filter((rel) => rel.endsWith('.md'));
  const claim = /已内置\s*(UCI|Student\s*Performance|学生成绩|student-mat)/i;
  const negation = /不|未|禁|勿|避免|禁止/;
  for (const rel of docs) {
    const lines = read(rel).split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (claim.test(line) && !negation.test(line)) {
        assert.fail(`${rel}:${idx + 1} 在数据未落库时宣称已内置 UCI/学生成绩数据：${line.trim()}`);
      }
    });
  }
  assert.match(read('docs/00-brief.md'), /拉取校验前不得写成已内置/, 'brief 缺少未验证数据不得写成已内置的约束');
});

test('RT-REPO-08 红队计划包含真实 Chrome 验收项与“测试全绿≠用户可用”声明', () => {
  const plan = read('docs/qa/g1-redteam-plan.md');
  for (const needle of [
    '320px', '键盘', '0 外部请求', '0 报错', '导出', '主流程', 'CDP',
    '测试全绿', '用户可用', '未执行', '待 stub'
  ]) {
    assert.ok(plan.includes(needle), `红队计划缺少：${needle}`);
  }
  assert.match(plan, /测试全绿 ≠ 用户可用|测试全绿.*用户可用/);
  assert.match(plan, /自动化测试全绿不等于用户可用|不等于无障碍合规/);
});
