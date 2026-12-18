'use strict';
// T-17A 审稿闸门三栏契约测试（只改呈现层：左「主张与证据」/ 中「Reviewer 审稿发现」/ 右「你的决定」）。
// 仅做源码/单文件产物静态契约与真值口径检查；桌面三栏与 320 单列的真实浏览器计算样式见 release_smoke.mjs。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

function buildToTemp(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t17a-build-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const out = path.join(tmp, 'study-agent.html');
  execFileSync(process.execPath, [path.join(root, 'scripts/build.mjs'), '--out', out], { cwd: root, encoding: 'utf8' });
  return { html: fs.readFileSync(out, 'utf8') };
}

test('T-17A 审稿闸门三栏结构：桌面三栏、320 单列、列顺序 主张与证据 → Reviewer 审稿发现 → 你的决定', (t) => {
  const app = read('src/ui/app.js');
  const start = app.indexOf('function gateCardHTML()');
  const end = app.indexOf('function finalizeCardHTML()');
  assert.ok(start >= 0 && end > start, '缺少 gateCardHTML 函数区间');
  const gate = app.slice(start, end);
  assert.ok(gate.includes('class="gate-board"'), '闸门卡需包含三栏容器 .gate-board');
  for (const col of [
    ['claim', '主张与证据'],
    ['review', 'Reviewer 审稿发现'],
    ['decision', '你的决定']
  ]) {
    assert.ok(gate.includes(`data-gate-col="${col[0]}"`), `缺少 ${col[0]} 栏`);
    assert.ok(gate.includes(`>${col[1]}<`), `缺少栏标题：${col[1]}`);
  }
  const order = ['data-gate-col="claim"', 'data-gate-col="review"', 'data-gate-col="decision"'].map((s) => gate.indexOf(s));
  assert.ok(order.every((i) => i >= 0), '三栏标记缺失');
  assert.deepEqual([...order].sort((a, b) => a - b), order, '三栏顺序应为 主张与证据 → Reviewer 审稿发现 → 你的决定');

  const css = stripComments(read('src/ui/styles.css'));
  assert.ok(css.includes('.gate-board{'), '缺少 .gate-board 样式');
  assert.match(css, /\.gate-board\{[^}]*display:\s*grid/, '.gate-board 应为 grid');
  assert.match(css, /\.gate-board\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/, '桌面应为三栏等分');
  assert.match(css, /@media \(max-width:1023px\)\{[\s\S]*?\.gate-board\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/, '窄屏/320px 应折叠为单列');
  assert.ok(css.includes('.gate-col{'), '缺少 .gate-col 样式');
  assert.doesNotMatch(css.match(/\.gate-col\{[^}]*\}/)[0], /border\s*:/, '三栏容器不得增加第三层边框');

  const { html } = buildToTemp(t);
  for (const needle of ['class="gate-board"', 'data-gate-col="claim"', 'data-gate-col="review"', 'data-gate-col="decision"', '主张与证据', 'Reviewer 审稿发现', '你的决定']) {
    assert.ok(html.includes(needle), `单文件产物缺少三栏元素：${needle}`);
  }
  assert.equal(/<a\s[^>]*href=["']https?:/i.test(html), false, '不得新增外链');
});

test('T-17A 左栏只复用现有 claims/evidence/numberRefs 真值，不写死假数据', () => {
  const app = read('src/ui/app.js');
  const start = app.indexOf('function gateClaimEvidenceHTML(');
  const end = app.indexOf('function gateDecisionColumnHTML()');
  assert.ok(start >= 0 && end > start, '缺少左栏主张与证据函数区间');
  const fn = app.slice(start, end);
  assert.ok(fn.includes('function gateClaimColumnHTML()'), '缺少 gateClaimColumnHTML 函数');
  assert.ok(fn.includes('snap()?.claims'), '左栏主张需读取运行时 snapshot.claims');
  assert.ok(fn.includes('evidenceMap()'), '左栏证据需读取运行时证据卡');
  assert.ok(fn.includes('numberRefs') || fn.includes('numberRefsRowsHTML'), '左栏复算值需读取 claim.numberRefs');
  assert.ok(fn.includes('evidenceIds'), '左栏需按 claim.evidenceIds 引用证据');
  assert.ok(fn.includes('cardSummaryHTML') || fn.includes('card.quote'), '左栏需展示证据卡引文');
  assert.ok(fn.includes('plainTechText(c.text)'), '左栏主张文本需走显示层降噪');
  // 不写死任何内置演示 ID / 数值 / 假证据
  for (const fake of ['clm-011', 'clm-012', 'fnd-003', 'ev-004', 'ev-005', 'n=395']) {
    assert.equal(fn.includes(fake), false, `左栏不得写死演示数据：${fake}`);
  }
});

test('T-17A 中栏保留 finding 折叠/展开与证据摘要，右栏保留三种动作与理由校验', (t) => {
  const app = read('src/ui/app.js');
  const decStart = app.indexOf('function gateDecisionColumnHTML()');
  const decEnd = app.indexOf('function gateCardHTML()');
  assert.ok(decStart >= 0 && decEnd > decStart, '缺少 gateDecisionColumnHTML 函数区间');
  const dec = app.slice(decStart, decEnd);
  assert.ok(dec.includes('sortedFindings()'), '右栏需遍历真实 findings');
  assert.ok(dec.includes('lastDecisionForFinding('), '右栏需读取真实 decisions 记录');
  assert.ok(dec.includes('data-gate-action="accept"'), '缺少 accept_fix 动作按钮');
  assert.ok(dec.includes('data-gate-action="rewrite"'), '缺少 edit 动作按钮');
  assert.ok(dec.includes('data-gate-action="ignore"'), '缺少 override 动作按钮');
  assert.ok(dec.includes('id="gateForm"') && dec.includes('id="gateText"') && dec.includes('id="gateConfirm"'), '右栏需保留人工闸门表单 ID');
  assert.ok(dec.includes("mode === 'rewrite'") || dec.includes('gateForm.mode'), '右栏需保留改写/覆盖两种表单模式');
  assert.ok(dec.includes('人工覆盖') && dec.includes('不算系统通过'), '右栏需明确人工覆盖不算系统通过');
  assert.ok(dec.includes('action: \'override\'') || app.includes("action: 'override'"), 'override 契约动作保留');

  // findingBlockHTML 保留中栏 finding 展开体（消息/建议/证据依据/涉及主张/技术详情）与 data-* 契约
  const fbStart = app.indexOf('function findingBlockHTML(');
  const fbEnd = app.indexOf('function gateClaimColumnHTML()');
  assert.ok(fbStart >= 0 && fbEnd > fbStart, '缺少 findingBlockHTML 函数区间');
  const fb = app.slice(fbStart, fbEnd);
  for (const needle of [
    'data-finding="${esc(f.id)}"', 'data-severity="${esc(f.severity)}"', 'data-status="${esc(f.status)}"',
    'data-toggle-finding="${esc(f.id)}"', 'aria-expanded=', 'aria-controls="fb-${esc(f.id)}"',
    'class="f-msg"', 'findingEvidenceDetailsHTML(f)', 'data-jump-claim="${esc(f.claimId)}"'
  ]) {
    assert.ok(fb.includes(needle), `findingBlockHTML 缺少既有契约标记：${needle}`);
  }
  assert.equal(fb.includes('data-gate-action'), false, '动作应位于右栏「你的决定」，不应留在中栏 finding');

  // 理由校验与三种动作映射逻辑不变
  const bindStart = app.indexOf("if (target.hasAttribute('data-gate-action'))");
  const bindEnd = app.indexOf("if (target.hasAttribute('data-export'))");
  const bind = app.slice(bindStart, bindEnd);
  assert.ok(bind.includes("action: 'accept_fix'") || bind.includes('acceptDecisionPayload(finding)'), 'accept_fix 映射保留');
  assert.ok(bind.includes("action: 'edit'"), 'edit 映射保留');
  assert.ok(bind.includes("action: 'override'"), 'override 映射保留');
  assert.ok(bind.includes("if (!text) { showToast('内容不能为空'); return; }"), '空内容/空理由校验保留');

  const { html } = buildToTemp(t);
  for (const needle of ['人工覆盖（不算系统通过）', '写理由覆盖', '接受修改', '手动改写', '带理由忽略', '查看证据链']) {
    assert.ok(html.includes(needle), `单文件产物缺少必要互动/语义文案：${needle}`);
  }
  assert.equal(/localStorage|sessionStorage/.test(html), false);
});
