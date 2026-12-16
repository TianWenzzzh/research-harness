'use strict';
// T-06 契约测试：CSV 解析与确定性统计（n / 缺失处理 / 相关不写因果）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseCsv, CsvError } = require('../../src/harness/csv.js');
const {
  coerceNumber,
  describeNumeric,
  pearsonCorrelation,
  groupMeans,
  analyzeTable
} = require('../../src/harness/stats.js');

const root = path.resolve(__dirname, '../..');
const matPath = path.join(root, 'src/data/uci-student-performance/student-mat.csv');

test('parseCsv：支持引号、转义引号、BOM、CRLF、分号与自动分隔符', () => {
  const text = '\ufeffid;name;score\r\n1;"张, 三";"12"\r\n2;"带""引号""";9\r\n';
  const table = parseCsv(text);
  assert.equal(table.delimiter, ';');
  assert.deepEqual(table.columns, ['id', 'name', 'score']);
  assert.equal(table.rowCount, 2);
  assert.equal(table.columnCount, 3);
  assert.deepEqual(table.rows[0], { id: '1', name: '张, 三', score: '12' });
  assert.deepEqual(table.rows[1], { id: '2', name: '带"引号"', score: '9' });

  const comma = parseCsv('a,b\n1,2\n');
  assert.equal(comma.delimiter, ',');
  assert.deepEqual(comma.rows, [{ a: '1', b: '2' }]);
});

test('parseCsv：空输入、重复列名、列数不一致给出可读错误', () => {
  assert.throws(() => parseCsv('   \n'), { code: 'EMPTY_CSV' });
  assert.throws(() => parseCsv('a;a\n1;2\n'), { code: 'DUPLICATE_COLUMN' });
  assert.throws(() => parseCsv('a;b\n1;2;3\n'), { code: 'COLUMN_COUNT_MISMATCH' });
  assert.throws(() => parseCsv('a;b\n1\n'), { code: 'COLUMN_COUNT_MISMATCH' });
  assert.throws(() => parseCsv(null), CsvError);
});

test('parseCsv：真实 UCI student-mat 共 395 行 × 33 列、无缺失空单元', () => {
  const text = fs.readFileSync(matPath, 'utf8');
  const table = parseCsv(text, { delimiter: ';' });
  assert.equal(table.rowCount, 395);
  assert.equal(table.columnCount, 33);
  assert.equal(table.columns[0], 'school');
  assert.equal(table.columns.at(-1), 'G3');
  assert.equal(table.rows.every((row) => Object.keys(row).length === 33), true);
  assert.equal(table.rows.some((row) => row.G3 === '' || row.G3 == null), false);
});

test('describeNumeric：均值/中位数/样本标准差/min/max/n/缺失计数，n=0 不伪造统计', () => {
  const d = describeNumeric(['1', '2', '3', '4'], { label: 'x' });
  assert.equal(d.n, 4);
  assert.equal(d.missing, 0);
  assert.equal(d.total, 4);
  assert.equal(d.mean, 2.5);
  assert.equal(d.median, 2.5);
  assert.ok(Math.abs(d.stdev - Math.sqrt(5 / 3)) < 1e-9);
  assert.equal(d.min, 1);
  assert.equal(d.max, 4);
  assert.equal(d.status, 'ok');
  assert.equal(typeof d.missingStrategy, 'string');

  const withMissing = describeNumeric(['', '3', 'x', '5', null, '  '], { label: 'y' });
  assert.equal(withMissing.n, 2);
  assert.equal(withMissing.missing, 4);
  assert.equal(withMissing.total, 6);
  assert.equal(withMissing.mean, 4);
  assert.equal(withMissing.stdev, Math.sqrt(2));
  assert.equal(withMissing.status, 'ok');
  assert.equal(withMissing.missingStrategy, 'available_case');

  const empty = describeNumeric([null, ''], { label: 'z' });
  assert.equal(empty.n, 0);
  assert.equal(empty.missing, 2);
  assert.equal(empty.mean, null);
  assert.equal(empty.median, null);
  assert.equal(empty.stdev, null);
  assert.equal(empty.status, 'insufficient_n');
  assert.equal(coerceNumber('12.5'), 12.5);
  assert.equal(coerceNumber('12,5'), null);
  assert.equal(coerceNumber('NaN'), null);
});

test('pearsonCorrelation：完全相关、负相关、缺失逐对剔除、n 不足与零方差', () => {
  const perfect = pearsonCorrelation([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]);
  assert.equal(perfect.status, 'ok');
  assert.equal(perfect.method, 'pearson');
  assert.equal(perfect.n, 5);
  assert.equal(perfect.missingPairs, 0);
  assert.equal(perfect.r, 1);
  assert.equal(perfect.pValue, 0);
  assert.equal(perfect.missingStrategy, 'pairwise_complete');
  assert.match(perfect.interpretation, /关联/);
  assert.match(perfect.interpretation, /不代表因果/);

  const negative = pearsonCorrelation([1, 2, 3, 4], [8, 6, 4, 2]);
  assert.equal(negative.r, -1);
  assert.equal(negative.pValue, 0);

  const withMissing = pearsonCorrelation([1, null, '', 4], [2, 3, 4, 8]);
  assert.equal(withMissing.n, 2);
  assert.equal(withMissing.missingPairs, 2);
  assert.equal(withMissing.r, 1);
  assert.equal(withMissing.total, 4);

  const insufficient = pearsonCorrelation([1, null], [2, 3]);
  assert.equal(insufficient.status, 'insufficient_n');
  assert.equal(insufficient.n, 1);
  assert.equal(insufficient.r, null);
  assert.equal(insufficient.pValue, null);

  const constant = pearsonCorrelation([1, 1, 1], [2, 3, 4]);
  assert.equal(constant.status, 'constant_variance');
  assert.equal(constant.n, 3);
  assert.equal(constant.r, null);

  assert.throws(() => pearsonCorrelation([1, 2], [1]), RangeError);
});

test('pearsonCorrelation：p 值计算与已知 t 分布临界值一致（r=0.5, n=10 → p≈0.1411）', () => {
  // 构造恰好 r=0.5 的 10 对数据：x=1..10，y 使样本相关系数为 0.5
  // 由线性代数构造：先取与 x 中心化正交的分量，再按比例混合。
  const xs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const xMean = 5.5;
  const dx = xs.map((x) => x - xMean);
  const sxx = dx.reduce((acc, v) => acc + v * v, 0);
  // 与 dx 正交且均值为 0 的向量：d = dx^2 - mean(dx^2)（对称性保证 sum(dx*d)=0）
  const meanDx2 = dx.reduce((acc, v) => acc + v * v, 0) / dx.length;
  const d = dx.map((v) => v * v - meanDx2);
  const sdd = d.reduce((acc, v) => acc + v * v, 0);
  // y = dx + c*d，相关系数 = sxx / sqrt(sxx*(sxx+c^2*sdd)) = 0.5 → c^2 = 3*sxx/sdd
  const c = Math.sqrt((3 * sxx) / sdd);
  const ys = dx.map((v, i) => v + c * d[i]);
  const res = pearsonCorrelation(xs, ys);
  assert.equal(res.status, 'ok');
  assert.ok(Math.abs(res.r - 0.5) < 1e-9, `r=${res.r}`);
  assert.ok(Math.abs(res.pValue - 0.141113) < 1e-4, `p=${res.pValue}`);
});

test('groupMeans：分组样本量/均值/中位数/缺失，空组不伪造', () => {
  const rows = [
    { g: 'b', v: '10' },
    { g: 'a', v: '1' },
    { g: 'a', v: '3' },
    { g: 'a', v: '' },
    { g: '', v: '5' },
    { g: 'b', v: '20' }
  ];
  const res = groupMeans(rows, 'g', 'v');
  assert.equal(res.variable, 'g');
  assert.equal(res.value, 'v');
  assert.equal(res.missingStrategy, 'exclude_missing_pairwise');
  assert.deepEqual(Object.keys(res.groups), ['a', 'b']);
  assert.equal(res.groups.a.n, 2);
  assert.equal(res.groups.a.missing, 1);
  assert.equal(res.groups.a.mean, 2);
  assert.equal(res.groups.b.n, 2);
  assert.equal(res.groups.b.mean, 15);
  assert.equal(res.excludedRows, 1);
  assert.equal(res.totalRows, 6);
});

test('analyzeTable：真实 UCI 数据真实统计全部带 n 与缺失说明，相关声明非因果', () => {
  const table = parseCsv(fs.readFileSync(matPath, 'utf8'), { delimiter: ';' });
  const res = analyzeTable(table.rows, {
    target: 'G3',
    numericFeatures: ['G1', 'G2', 'studytime', 'failures', 'absences', 'Medu', 'Fedu'],
    groupVariables: ['sex', 'higher', 'famsup']
  });
  assert.equal(res.n, 395);
  assert.equal(res.target, 'G3');
  assert.equal(res.causalInference, false);
  assert.equal(res.missingStrategy, 'pairwise_complete');
  assert.equal(typeof res.missingNote, 'string');
  assert.match(res.missingNote, /不填补|逐对|缺失/);
  assert.equal(res.summary.variable, 'G3');
  assert.equal(res.summary.n, 395);
  assert.equal(res.summary.missing, 0);
  assert.ok(res.summary.mean > 9 && res.summary.mean < 12);
  assert.ok(res.summary.median >= 10 && res.summary.median <= 11);
  assert.ok(res.summary.stdev > 3 && res.summary.stdev < 6);
  assert.equal(res.summary.min, 0);
  assert.equal(res.summary.max, 20);

  for (const feature of ['G1', 'G2', 'studytime', 'failures', 'absences', 'Medu', 'Fedu']) {
    const c = res.correlations[feature];
    assert.ok(c, `缺少相关结果 ${feature}`);
    assert.equal(c.n, 395);
    assert.equal(c.missingPairs, 0);
    assert.equal(c.status, 'ok');
    assert.equal(c.method, 'pearson');
    assert.equal(typeof c.missingStrategy, 'string');
    assert.equal(typeof c.r, 'number');
    assert.ok(c.pValue >= 0 && c.pValue <= 1);
    assert.match(c.interpretation, /不代表因果/);
    assert.equal(Number.isFinite(c.r), true);
  }
  // G2（前测）与 G3（最终成绩）应呈强正相关；学习时间为弱相关（仅验证方向与量级合理）
  assert.ok(res.correlations.G2.r > 0.8 && res.correlations.G2.r <= 1);
  assert.ok(Math.abs(res.correlations.studytime.r) < 0.5);

  for (const variable of ['sex', 'higher', 'famsup']) {
    const g = res.groupComparisons[variable];
    assert.ok(g, `缺少分组 ${variable}`);
    assert.equal(g.totalRows, 395);
    assert.equal(typeof g.missingStrategy, 'string');
    for (const [key, group] of Object.entries(g.groups)) {
      assert.equal(Number.isInteger(group.n), true, `${variable}.${key}.n`);
      assert.equal(typeof group.mean, 'number');
      assert.ok(group.n > 0);
    }
  }
  const totalHigher = Object.values(res.groupComparisons.higher.groups).reduce((acc, g) => acc + g.n, 0);
  assert.equal(totalHigher, 395);
});
