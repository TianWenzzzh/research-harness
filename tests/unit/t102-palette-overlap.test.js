'use strict';
// T-102-01 命令面板「当前不可用」分组条目不因 flex 压缩而重叠：
// 双端 CSS 的 .hp-item 必须声明 flex-shrink:0（或等效 flex:0 0 auto），且构建产物保留该规则。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function hpItemRules(css) {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim();
    if (/(^|[\s,>])\.hp-item(\s*$|[\s,.:[>])/.test(sel) || /\.hp-item$/.test(sel)) out.push({ sel, body: m[2] });
  }
  return out;
}

test('T-102-01 双端 .hp-item 禁止 flex 收缩（防「当前不可用」三行条目重叠）', () => {
  for (const rel of ['web/styles.css', 'src/ui/harness.css']) {
    const css = read(rel);
    const rules = hpItemRules(css);
    assert.ok(rules.length >= 1, `${rel} 应存在 .hp-item 规则`);
    assert.ok(rules.some((r) => /flex-shrink\s*:\s*0\b/.test(r.body) || /flex\s*:\s*0\s+0\s+auto\b/.test(r.body)), `${rel} 的 .hp-item 缺少 flex-shrink:0（列表溢出时禁用项被压缩导致文本重叠）`);
    assert.ok(/\.hp-list\{[^}]*overflow-y\s*:\s*auto/.test(css), `${rel} 的 .hp-list 应保持 overflow-y:auto 以滚动展示`);
  }
  // 构建产物保留该规则：云端（web/styles.css 内联）与离线（src/ui/harness.css 内联）
  const cloud = read('release/study-agent-cloud.html');
  const off = read('release/study-agent-harness.html');
  assert.ok(/\.hp-item\{[^}]*flex-shrink:0/.test(cloud), 'release cloud 应保留 .hp-item{flex-shrink:0}');
  assert.ok(/\.hp-item\{[^}]*flex-shrink\s*:\s*0/.test(off), 'release harness 应保留 .hp-item{flex-shrink:0}');
});
