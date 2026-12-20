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
  assert.match(css, /\.stream-inner\{[^}]*max-width:\s*none/, '聊天气泡 max-width 不得再限制主舞台容器');
  assert.match(css, /\.stream-inner\s*>\s*#gateCard\{[^}]*max-width:\s*none/, '闸门三栏需使用主栏可用宽度');
  assert.match(css, /\.stream-inner\s*>\s*\*\{[^}]*max-width:\s*764px/, '非闸门消息保持原有聊天宽度');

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
  assert.ok(fn.includes('class="gate-ev-details"'), '左栏证据卡需默认折叠为 details');
  assert.ok(fn.includes('条主张引用'), '左栏证据卡需标注被几条主张引用');
  assert.ok(fn.includes('referencedClaimsForEvidence('), '引用数需来自现有主张真值');
  assert.ok(fn.includes('seenEvidence') && fn.includes('new Set()'), '左栏同一 evidence id 只渲染一次');
  assert.ok(fn.includes('gate-ev-summary') && fn.includes('gate-ev-body'), '证据卡需保留摘要与展开体');
  assert.ok(fn.includes('gate-claim-details') && fn.includes('gate-claim-summary'), '窄屏左栏主张需默认摘要折叠');
  assert.ok(fn.includes('window.innerWidth <= 1023') && fn.includes('narrowGate'), '单列/窄屏折叠作用于 ≤1023px（T-26A §15.11.3）');
  assert.ok(fn.includes('证据卡 ${evIds.length}') && fn.includes('复算值 ${nrs.length}'), '摘要需显示证据数与复算值数');
  assert.ok(fn.includes('gate-claim-collapse') && fn.includes('收起主张'), '展开态提供收起主张的可见摘要标签');
  const syncStart = app.indexOf('function syncGateClaimFolding()');
  assert.ok(syncStart >= 0, '缺少跨 1023px 断点的 gateClaimDetails open 同步函数');
  const syncEnd = app.indexOf('function syncLayout()', syncStart);
  const syncSrc = app.slice(syncStart, syncEnd);
  assert.ok(syncSrc.includes("window.innerWidth <= 1023") && syncSrc.includes('el.open = shouldOpen'), 'resize 同步应按断点设置 claim details open');
  const resizeStart = app.indexOf("window.addEventListener('resize'");
  assert.ok(resizeStart >= 0 && app.slice(resizeStart, resizeStart + 900).includes('syncGateClaimFolding()'), 'resize 监听需调用折叠同步');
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
  assert.ok(dec.includes('人工覆盖，不算系统通过'), 'override 结论标点统一为「人工覆盖，不算系统通过」');
  assert.equal(dec.includes('人工覆盖（不算系统通过）'), false, '决定区不得混用括号标点的 override 结论');
  assert.equal(dec.includes('truncate('), false, '决定区涉及主张不得截断关键信息');
  assert.ok(dec.includes('plainTechText(claim?.text'), '决定区需保留完整主张文本');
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

  const css = stripComments(read('src/ui/styles.css'));
  const overrideRule = css.match(/\.gate-decision-item\.is-override\{([^}]*)\}/);
  assert.ok(overrideRule, '缺少 .gate-decision-item.is-override 规则');
  assert.match(overrideRule[1], /border-left-color:\s*var\(--warn\)/, 'override 左色条需为警告琥珀');
  assert.ok(overrideRule[1].lastIndexOf('border-left-color') > overrideRule[1].indexOf('border-color'), 'border-left-color 需写在 border-color 简写之后');
  assert.match(css, /\.btn\.sm\{[^}]*min-height:\s*28px/, '基础小号按钮 min-height 保持 28px');
  assert.match(css, /@media \(min-width:421px\)\{[^}]*\.btn\.sm\{[^}]*min-height:\s*32px/, 'T-28A ≥421px 小号按钮 min-height 需为 32px');
  const nrRule = css.match(/\.gate-claim \.nr-item\{([^}]*)\}/);
  assert.ok(nrRule, '缺少 .gate-claim .nr-item 去边框规则');
  assert.match(nrRule[1], /border:\s*0/, '闸门左栏 nr-item 不得有边框');
  assert.match(nrRule[1], /border-radius:\s*0/, '闸门左栏 nr-item 不得有圆角');
  assert.match(nrRule[1], /box-shadow:\s*none/, '闸门左栏 nr-item 不得有阴影');
  assert.match(nrRule[1], /background:\s*var\(--surface-2\)/, '闸门左栏 nr-item 保留 surface-2 背景');
  assert.equal(/\.gate-col-head p\{display:\s*none\}/.test(css), false, '1366 紧凑模式不得隐藏列头说明');
  assert.equal(/\.gd-claim\{[^}]*line-clamp/.test(css), false, '决定区涉及主张不得单行截断');
  assert.ok(css.includes('.gate-claim-summary{display:none}'), '桌面默认隐藏移动摘要头');
  assert.match(css, /@media \(max-width:420px\)\{[\s\S]*?\.gate-claim-summary\{[^}]*display:\s*flex/, '≤420px 显示主张摘要折叠头');
  assert.ok(css.includes('.gate-claim-details:not([open]) > .gate-claim-body{display:none}'), '折叠时隐藏完整主张与证据细节');
  assert.match(css, /@media \(max-width:420px\)\{[\s\S]*?\.gate-claim-details\[open\][^{]*\.gate-claim-summary-head[\s\S]*?display:\s*none/, '展开主张后隐藏重复状态/计数');
  assert.match(css, /\.gate-claim-details\[open\][^{]*\.gate-claim-summary-text\{display:\s*none\}/, '展开主张后隐藏重复主张文本');
  assert.match(css, /@media \(max-width:420px\)\{[\s\S]*?\.gate-claim-details\[open\][^{]*\.gate-claim-collapse\{display:\s*inline-flex\}/, '展开主张后保留可访问的收起标签');

  const { html } = buildToTemp(t);
  for (const needle of ['人工覆盖，不算系统通过', '写理由覆盖', '接受修改', '手动改写', '查看证据链', 'gate-ev-details', '条主张引用']) {
    assert.ok(html.includes(needle), `单文件产物缺少必要互动/语义文案：${needle}`);
  }
  assert.equal(/localStorage|sessionStorage/.test(html), false);
});
