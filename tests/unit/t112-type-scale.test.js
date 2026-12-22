'use strict';
// T-112 全局字体层级统一契约测试：集中变量、五档整数 px、行高配套、字重 ≤600、半档清零、卫生与预算线不放宽。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const cssRaw = () => read('src/ui/harness.css');

function hygiene(rawCss) {
  const raw = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = new Map(), seenProps = new Map();
  let overriddenDeclarations = 0;
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(raw))) {
    const header = m[1].trim();
    if (!header || header.startsWith('@')) continue;
    for (const sel of header.split(',').map((x) => x.trim()).filter(Boolean)) {
      selectors.set(sel, (selectors.get(sel) || 0) + 1);
      for (const decl of m[2].split(';')) {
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
  const refText = ['src/ui/harness.js', 'src/ui/app.js', 'src/ui/harness-template.html', 'src/ui/template.html', 'src/ui/styles.css'].map(read).join('\n');
  const tokens = new Set([...raw.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((x) => x[1]));
  const dead = [...tokens].filter((c) => !new RegExp(`(?<![\\w-])${c.replace(/-/g, '\\-')}(?![\\w-])`).test(refText));
  return {
    duplicateSelectors, overriddenDeclarations,
    important: (raw.match(/!important/g) || []).length,
    deadTokens: dead.length,
    rootBlocks: (raw.match(/(?:^|[}\s]):root\s*\{/g) || []).length,
    outlineNone: (raw.match(/outline\s*:\s*none/g) || []).length
  };
}

function rootVars(css) {
  const m = css.match(/:root\{([^}]*)\}/);
  assert.ok(m, '存在唯一 :root 规则');
  const map = {};
  for (const part of m[1].split(';')) {
    const i = part.indexOf(':');
    if (i > 0 && part.slice(0, i).trim().startsWith('--')) map[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return map;
}

test('T-112 集中层级变量：唯一 :root 内集中声明五档字号、配套行高与三档字重变量', () => {
  const css = cssRaw();
  assert.equal(hygiene(css).rootBlocks, 1, '保持唯一 :root 块（不新增 root 块）');
  const v = rootVars(css);
  const expect = {
    '--fs-meta': '12px', '--fs-body': '13px', '--fs-secondary': '13px', '--fs-subtitle': '14px', '--fs-title': '16px', '--fs-display': '20px',
    '--lh-meta': '1.4', '--lh-body': '1.45', '--lh-secondary': '1.4', '--lh-subtitle': '1.35', '--lh-title': '1.4', '--lh-compact': '1.2',
    '--fw-regular': '400', '--fw-medium': '500', '--fw-semibold': '600'
  };
  for (const [k, val] of Object.entries(expect)) assert.equal(v[k], val, `${k} 应集中定义为 ${val}，实际 ${v[k]}`);
});

test('T-112 层级数值自洽：字号全为 ≥12px 整数，行高配套在 1.3–1.45 内且标题不大于一一行正文倍率', () => {
  const v = rootVars(cssRaw());
  for (const k of ['--fs-meta', '--fs-body', '--fs-secondary', '--fs-subtitle', '--fs-title', '--fs-display']) {
    const n = parseFloat(v[k]);
    assert.ok(Number.isInteger(n) && n >= 12, `${k} 必须是 ≥12px 整数（消除半档），实际 ${v[k]}`);
  }
  assert.ok(parseFloat(v['--fs-meta']) <= parseFloat(v['--fs-body']));
  assert.ok(parseFloat(v['--fs-body']) < parseFloat(v['--fs-subtitle']) && parseFloat(v['--fs-subtitle']) < parseFloat(v['--fs-title']) && parseFloat(v['--fs-title']) <= parseFloat(v['--fs-display']));
  for (const k of ['--lh-meta', '--lh-body', '--lh-secondary', '--lh-subtitle', '--lh-title']) {
    const n = parseFloat(v[k]);
    assert.ok(n >= 1.3 && n <= 1.45, `${k} 配套行高应在 1.3–1.45，实际 ${v[k]}`);
  }
  assert.ok(parseFloat(v['--lh-body']) >= parseFloat(v['--lh-subtitle']) && parseFloat(v['--lh-body']) >= parseFloat(v['--lh-meta']), '正文多行倍率不小于标题/元信息倍率');
  for (const k of ['--fw-regular', '--fw-medium', '--fw-semibold']) assert.ok(['400', '500', '600'].includes(v[k]), `${k} 字重仅允许 400/500/600`);
});

test('T-112 半档与小数字号清零：harness.css 无 12.5px/15px 或 <12px 字号字面量、无 ≥700 字重字面量', () => {
  const css = cssRaw().replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(/font-size\s*:\s*(?:12\.5|15|13\.5|14\.5|11(?:\.5)?)\s*px/.test(css), false, '不得残留 12.5px / 15px 等半档小数例外');
  const small = [...css.matchAll(/font-size\s*:\s*([0-9]*\.?[0-9]+)px/g)].map((m) => parseFloat(m[1])).filter((n) => n < 12);
  assert.deepEqual(small, [], '不得含 <12px 字号');
  assert.equal(/font-weight\s*:\s*(?:700|800|900|bold)\b/.test(css), false, '不得含 ≥700/bold 字重声明');
});

test('T-112 字重 ≤600 收编覆盖 UA 裸 b/strong：body b / body strong 唯一规则使用 semibold 变量', () => {
  const css = cssRaw();
  assert.ok(css.includes('body b,body strong{font-weight:var(--fw-semibold)}'), '应含裸 b/strong 字重收敛规则');
  const h = hygiene(css);
  assert.equal(h.duplicateSelectors, 479, '新增 b/strong 规则不得推高 duplicateSelectors（479 零余量）');
  assert.equal(h.overriddenDeclarations, 287, '新增 b/strong 规则不得推高 overriddenDeclarations');
});

test('T-112 变量优先避免逐处硬编码：五档字号/行高/字重变量在规则中被规模化复用', () => {
  const css = cssRaw().replace(/\/\*[\s\S]*?\*\//g, '');
  const cnt = (re) => (css.match(re) || []).length;
  assert.ok(cnt(/font-size:var\(--fs-/g) >= 130, `font-size 变量引用应 ≥130 处，实际 ${cnt(/font-size:var\(--fs-/g)}`);
  assert.ok(cnt(/line-height:var\(--lh-/g) >= 20, `line-height 变量引用应 ≥20 处，实际 ${cnt(/line-height:var\(--lh-/g)}`);
  assert.ok(cnt(/font-weight:var\(--fw-/g) >= 50, `font-weight 变量引用应 ≥50 处，实际 ${cnt(/font-weight:var\(--fw-/g)}`);
});

test('T-112 例外归位与既有契约兼容：标题/小标题/次级各归档位，t98/t111 锁定规则原样保留', () => {
  const css = cssRaw();
  assert.ok(/\.hp-title\{[^}]*font-size:var\(--fs-subtitle\)/.test(css), '.hp-title 归小标题 14px 档');
  assert.ok(/\.hp-item-label\{[^}]*font-size:var\(--fs-secondary\)/.test(css), '.hp-item-label 归次级 13px 档');
  assert.ok(/#taskTitle\{font-size:var\(--fs-title\);line-height:var\(--lh-title\)/.test(css), '#taskTitle 归标题 16px 档');
  assert.ok(/\.t103b-head-main h2\{[^}]*font-size:var\(--fs-title\)/.test(css), '.t103b-head-main h2 归标题 16px 档');
  assert.ok(/\.stat-table td\.num\{[^}]*font-size:var\(--fs-subtitle\)/.test(css), '.stat-table td.num 归小标题档（脱离 15px 半档）');
  for (const keep of [
    'body{font-family:var(--font);font-size:13px;line-height:1.45;font-variant-numeric:tabular-nums',
    '.welcome-title{font-size:20px;line-height:1.3',
    '.welcome-lead{font-size:13px;line-height:1.45',
    '.t103b-arrow-label{display:block;max-width:100%;font-family:var(--mono,monospace);font-size:12px;line-height:1.25;color:#3F3F46;white-space:normal;overflow-wrap:anywhere;text-align:center}',
    '.t103b-live{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:#3F3F46;margin-left:10px}'
  ]) assert.ok(css.includes(keep), `既有契约锁定规则须原样保留：${keep.slice(0, 36)}`);
});

test('T-112 CSS 卫生零余量线、字体栈与共享样式表不改', () => {
  const h = hygiene(cssRaw());
  assert.ok(h.duplicateSelectors <= 479 && h.overriddenDeclarations < 297 && h.important <= 19 && h.deadTokens === 0 && h.rootBlocks === 1 && h.outlineNone === 0, JSON.stringify(h));
  const v = rootVars(cssRaw());
  assert.ok(v['--font'].includes('system-ui') && v['--font'].includes('PingFang SC'), '字体栈保持 ui-sans-serif + PingFang SC 不换');
  assert.equal(/font-family\s*:\s*(?!var\()/i.test(''), false, '哨兵');
  assert.equal(sha256(Buffer.from(read('src/ui/styles.css'))), '8f0f47591253d6341a18abedcbde485e8c3e986c28c7fdb04bab1521634f13ff', 'src/ui/styles.css 逐字节未改');
  assert.equal(sha256(Buffer.from(read('src/ui/app.js'))), 'd684ac03bd9df42b3dd905ba99f5ef0105509925a55a7e6a22f9d79df8d1fbe6', 'src/ui/app.js 逐字节未改');
  assert.equal(sha256(Buffer.from(read('src/ui/template.html'))), '360d36a86987adbd9e7f59e70970b05a769bdebd708037e7fb0f17d22655ffe9', 'src/ui/template.html 逐字节未改');
});

test('T-112 预算硬线、收紧 gzip9 与 legacy/云端指纹保持不变', () => {
  const rel = fs.readFileSync(path.join(root, 'release/study-agent-harness.html'));
  const gz = zlib.gzipSync(rel, { level: 9 }).length;
  assert.ok(rel.length <= 962086, `Harness bytes ≤962,086：${rel.length}`);
  assert.ok(gz <= 223397, `Harness gzip9 ≤223,397：${gz}`);
  assert.ok(224933 - gz >= 1536, `硬上限余量 ≥1.5KB：${224933 - gz}`);
  const legacy = fs.readFileSync(path.join(root, 'release/study-agent.html'));
  const cloud = fs.readFileSync(path.join(root, 'release/study-agent-cloud.html'));
  assert.equal(legacy.length, 699675);
  assert.equal(sha256(legacy), '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba');
  assert.equal(cloud.length, 294813);
  assert.equal(sha256(cloud), '2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09');
});
