'use strict';
// T-13B UI 精修契约测试（design/c2-spec.md v1.3 §14 / design/tokens.json 1.3.0）。
// 仅做静态契约校验：字阶/间距/去嵌套边框/阻断红预算/图标/空态锚点/Composer 不居中；
// 真实浏览器计算样式与对比度验收见 scripts/release_smoke.mjs。契约/安全断言不弱化。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp(`${escaped}\\s*\\{([^{}]*)\\}`));
  return m ? m[1] : null;
}

test('T-13 字阶收敛：仅 11/12/13/14/16/18/27 + 品牌角标例外，清理临时字号', () => {
  const css = stripComments(read('src/ui/styles.css'));
  const allowed = new Set([6, 7.5, 9.5, 11, 12, 13, 14, 16, 18, 27]);
  const seen = new Set();
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim();
    const body = m[2];
    for (const fm of body.matchAll(/font-size\s*:\s*([0-9.]+)px/g)) {
      const px = Number(fm[1]);
      seen.add(px);
      assert.ok(allowed.has(px), `存在未收敛字号：${px}px（${selector}）`);
      if (px === 11) assert.ok(/\.tech-chip/.test(selector), `11px 仅允许技术 chip（.tech-chip）：${selector}`);
      if (px < 11) assert.ok(/\.brand-badge/.test(selector), `<11px 仅允许品牌角标 HARNESS（.brand-badge）：${selector}`);
    }
  }
  for (const temp of [10, 10.5, 11.5, 12.5, 13.5, 14.5, 15.5, 17]) {
    assert.equal(seen.has(temp), false, `临时字号 ${temp}px 应已清理`);
  }
  assert.ok(seen.has(11) && seen.has(12) && seen.has(13) && seen.has(14) && seen.has(16) && seen.has(18), '字阶应覆盖 11/12/13/14/16/18');
});

test('T-13 间距收敛：padding/margin/gap 只用 0/4/8/12/16/24/32，gate-rail 6/5 与 T-28A ≤420 闸门 2/3 为锁定例外', () => {
  const css = stripComments(read('src/ui/styles.css'));
  const allowed = new Set([0, 4, 8, 12, 16, 24, 32]);
  const t28aScoped = (line, px) => {
    const sel = line.trim();
    if (px === 2 && /^(?:\.gate-claim-summary|\.gate-board|\.gate-col-head)\{/.test(sel)) return true;
    if (px === 3 && /^\.gate-decision-item\{/.test(sel)) return true;
    return false;
  };
  const offenders = [];
  for (const line of css.split(/\r?\n/)) {
    const isGateRail = /\.gate-rail\s*\{/.test(line);
    for (const m of line.matchAll(/(?:padding|margin|gap|row-gap|column-gap)(?:-[a-z]+)?\s*:\s*([^;{}]+)/g)) {
      const value = m[1];
      for (const pxMatch of value.matchAll(/([0-9.]+)px/g)) {
        const px = Number(pxMatch[1]);
        if (allowed.has(px)) continue;
        if (isGateRail && (m[0].startsWith('margin-top') && (px === 6 || px === 5))) continue;
        if (t28aScoped(line, px)) continue;
        offenders.push(`${px}px ← ${m[0].trim()} @ ${line.trim()}`);
      }
    }
  }
  assert.deepEqual(offenders, [], `存在未收敛间距：\n${offenders.join('\n')}`);
  const app = read('src/ui/app.js');
  const inlineOffenders = [];
  for (const m of app.matchAll(/style="([^"]*)"/g)) {
    for (const decl of m[1].matchAll(/(?:padding|margin|gap)(?:-[a-z]+)?\s*:\s*([^;]+)/g)) {
      for (const px of decl[1].matchAll(/([0-9.]+)px/g)) {
        if (!allowed.has(Number(px[1]))) inlineOffenders.push(`${decl[0]} ← style="${m[1]}"`);
      }
    }
  }
  assert.deepEqual(inlineOffenders, [], `内联样式存在未收敛间距：\n${inlineOffenders.join('\n')}`);
  assert.ok(/\.gate-rail\{[^}]*margin-top:6px/.test(css), 'gate-rail 桌面 margin-top 6px 锁定例外应保留');
  assert.ok(/\.gate-rail\{[^}]*margin-top:5px/.test(css.replace(/\r?\n/g, ' ')) || /\.gate-rail\{margin-top:5px\}/.test(css), 'gate-rail 紧凑 margin-top 5px 锁定例外应保留');
});

test('T-13 去嵌套边框：机制行/摘要条目/摘要头/解释 summary 去框去底；卡片最多两层', () => {
  const css = stripComments(read('src/ui/styles.css'));
  const mech = ruleBody(css, '.welcome-mech');
  assert.ok(mech, '缺少 .welcome-mech');
  assert.match(mech, /border\s*:\s*(0|none)/, '欢迎机制行不得有边框');
  assert.match(mech, /background\s*:\s*transparent/, '欢迎机制行不得有底色');
  assert.match(mech, /border-radius\s*:\s*0/, '欢迎机制行不得有圆角卡片');

  const item = ruleBody(css, '.blocker-summary .bs-item');
  assert.ok(item, '缺少 .bs-item');
  assert.match(item, /border\s*:\s*(0|none)/, '摘要条目不得有边框');
  assert.match(item, /background\s*:\s*transparent/, '摘要条目静止态应为透明底');
  const head = ruleBody(css, '.blocker-summary .bs-head');
  assert.ok(head, '缺少 .bs-head');
  assert.match(head, /background\s*:\s*var\(--surface\)/, '摘要头部应为白底');
  assert.match(head, /border-bottom\s*:\s*(0|none)/, '摘要头部不得有底边线');

  const intro = ruleBody(css, '.blocker-intro-details');
  assert.ok(intro, '缺少 .blocker-intro-details');
  assert.match(intro, /border\s*:\s*(0|none)/, '解释卡外框应去掉');
  assert.match(intro, /background\s*:\s*transparent/, '解释卡外框不得有浅蓝底');
  const introSummary = ruleBody(css, '.blocker-intro-details > summary');
  assert.ok(introSummary, '缺少解释 summary');
  assert.match(introSummary, /background\s*:\s*transparent/, '解释 summary 不得有底色');
  assert.match(introSummary, /border\s*:\s*(0|none)/, '解释 summary 不得有边框');
  const introBody = ruleBody(css, '.blocker-intro-details .bi-text');
  assert.ok(introBody, '缺少解释正文');
  assert.match(introBody, /background\s*:\s*var\(--surface-2\)/, '解释正文应以 surface2 背景分层');
  assert.match(introBody, /border\s*:\s*(0|none)/, '解释正文不得有边框');
});

test('T-15E RT-T15E-01 流内 finding 证据依据卡片去第三层外框：无边框/无阴影/无圆角', () => {
  const css = stripComments(read('src/ui/styles.css'));
  const card = ruleBody(css, '.fe-card');
  assert.ok(card, '缺少 .fe-card');
  assert.match(card, /border\s*:\s*(0|none)/, 'fe-card 不得有第三层边框');
  assert.match(card, /border-radius\s*:\s*0/, 'fe-card 不得有圆角外框');
  assert.match(card, /box-shadow\s*:\s*none/, 'fe-card 不得有阴影');
  const body = ruleBody(css, '.f-evidence-details .fe-body');
  assert.ok(body, '缺少 .f-evidence-details .fe-body');
  assert.match(body, /background\s*:\s*var\(--surface-2\)/, 'fe-body 保留背景分层');
});

test('T-13 阻断红预算：大面积红底红框移除，仅保留状态点/3px 细条/单标签/固定条 danger 按钮', () => {
  const css = stripComments(read('src/ui/styles.css'));
  const fixed = ruleBody(css, '.gate-fixed-bar');
  assert.ok(fixed, '缺少 .gate-fixed-bar');
  assert.match(fixed, /background\s*:\s*var\(--surface\)/, '固定条应为白底');
  assert.match(fixed, /border\s*:\s*(0|none)/, '固定条不得整圈边框');
  assert.match(fixed, /border-left\s*:\s*3px solid var\(--danger\)/, '固定条保留左侧 3px 细条');
  assert.doesNotMatch(fixed, /danger-bg|danger-line/, '固定条不得使用红底/红框');

  const summary = ruleBody(css, '.blocker-summary');
  assert.ok(summary, '缺少 .blocker-summary');
  assert.match(summary, /border\s*:\s*1px solid var\(--border\)/, '摘要容器应为中性 1px 边框');
  assert.doesNotMatch(summary, /danger-line/, '摘要容器不得有红框');

  const cat = ruleBody(css, '.blocker-summary .bs-cat');
  assert.ok(cat, '缺少 .bs-cat');
  assert.match(cat, /background\s*:\s*var\(--surface-3\)/, '摘要类别标签应为中性底');
  assert.match(cat, /color\s*:\s*var\(--text-2\)/, '摘要类别标签应为中性字');
  assert.match(cat, /border\s*:\s*(0|none)/, '摘要类别标签不得有边框');

  const chipDanger = ruleBody(css, '.chip.danger');
  assert.ok(chipDanger, '缺少 .chip.danger');
  assert.match(chipDanger, /background\s*:\s*var\(--surface\)/, 'danger 状态芯片应为白底');
  assert.match(chipDanger, /color\s*:\s*var\(--text\)/, 'danger 状态芯片文字应为中性墨色');
  assert.match(chipDanger, /border-color\s*:\s*var\(--border\)/, 'danger 状态芯片应中性边框');

  const blockedClaim = ruleBody(css, '.claim.is-blocked');
  assert.ok(blockedClaim, '缺少 .claim.is-blocked');
  assert.match(blockedClaim, /background\s*:\s*var\(--surface\)/, '阻断主张行应去浅红底改白底');
  assert.match(blockedClaim, /border-left-color\s*:\s*var\(--danger\)/, '阻断主张行保留左侧危险细条');
  assert.doesNotMatch(blockedClaim, /#fffafa|var\(--blocked-row-bg\)/, '阻断主张行不得再从 blockedRowBg 取底');

  const findingBlocker = ruleBody(css, '.finding[data-severity="blocker"][data-status="open"]');
  assert.ok(findingBlocker, '缺少阻断 finding 规则');
  assert.match(findingBlocker, /border-color\s*:\s*var\(--border\)/, '阻断 finding 应为中性边框');
  assert.match(findingBlocker, /border-left(?:-color)?\s*:?\s*[^;]*var\(--danger\)/, '阻断 finding 保留左侧 3px 危险细条');
  assert.doesNotMatch(findingBlocker, /danger-line/, '阻断 finding 不得整圈红框');
});

test('T-13C M-01 工作台审稿闸门状态标签带 f-status（中性底），每张 finding 仅严重级别「阻断」为红底', () => {
  const app = read('src/ui/app.js');
  const start = app.indexOf('function gatePanelHTML()');
  const end = app.indexOf('function traceDetail(event)');
  assert.ok(start >= 0 && end > start, '缺少 gatePanelHTML 函数区间');
  const panel = app.slice(start, end);
  assert.ok(panel.includes("tagHtml(info.label, info.cls, 'f-status')"), 'gatePanelHTML 状态标签需带 f-status 类');
  assert.equal(/tagHtml\(info\.label,\s*info\.cls\)/.test(app), false, '不得残留未带 f-status 的状态标签');
  const css = stripComments(read('src/ui/styles.css'));
  const status = ruleBody(css, '.tag.f-status.danger');
  assert.ok(status, '缺少 .tag.f-status.danger 中性状态标签规则');
  assert.match(status, /background\s*:\s*var\(--surface-3\)/, '状态标签应为中性底');
  assert.match(status, /color\s*:\s*var\(--text-2\)/, '状态标签应为中性字');
});

test('T-13 图标统一内联 SVG 16px，无 Unicode 字形图标', () => {
  const app = read('src/ui/app.js');
  const tpl = read('src/ui/template.html');
  const required = {
    menu: 'M2.5 4h11M2.5 8h11M2.5 12h11',
    'panel-right': 'M2.5 3.5h11a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM10 3.5v9',
    plus: 'M8 3v10M3 8h10',
    play: 'M5 3.5l7 4.5-7 4.5z',
    pause: 'M5.5 3.5v9M10.5 3.5v9',
    close: 'M4 4l8 8M12 4l-8 8',
    'chevron-down': 'M4 6l4 4 4-4',
    'chevron-up': 'M4 10l4-4 4 4',
    check: 'M3 8.5l3.2 3.2L13 5',
    'arrow-right': 'M3 8h10M9 4l4 4-4 4'
  };
  for (const [name, d] of Object.entries(required)) {
    assert.ok(app.includes(d), `app.js 缺少图标 ${name} 路径`);
  }
  assert.ok(app.includes('viewBox="0 0 16 16"'), '图标 viewBox 应为 0 0 16 16');
  assert.ok(app.includes('width="16" height="16"'), '图标尺寸应为 16×16');
  assert.ok(app.includes('stroke="currentColor"') && app.includes('stroke-width="1.5"'), '图标应继承 currentColor 且 1.5px 描边');
  assert.ok(/play[\s\S]{0,200}fill="currentColor"/.test(app) || app.includes(`if (name === 'play')`), '仅 play 使用填充');
  assert.ok(app.includes('aria-hidden="true"') && app.includes('focusable="false"'), '图标需 aria-hidden + focusable=false');
  for (const glyph of ['☰', '▤', '＋', '▶', '▾', '▴', '✓', '▲', '▼']) {
    assert.equal(tpl.includes(glyph), false, `template.html 不得残留字形图标：${glyph}`);
    assert.equal(app.includes(glyph), false, `app.js 不得残留字形图标：${glyph}`);
  }
  assert.equal(tpl.includes('>×<'), false, 'template.html 关闭按钮不得用 × 字形');
  assert.equal(app.includes('>×<'), false, 'app.js 关闭按钮不得用 × 字形');
  assert.ok(tpl.includes('aria-label="打开 Agent 列表与导航"'), '纯图标按钮 aria-label 保留');
  assert.ok(tpl.includes('aria-label="收起工作台"'), '关闭工作台 aria-label 保留');
  assert.ok(app.includes('aria-label="关闭导出清单"') && app.includes('aria-label="关闭新建研究"'), '弹窗关闭按钮 aria-label 保留');
});

test('T-13 空态 S-Loop 七节点锚点与 Composer 保持底部停靠', () => {
  const app = read('src/ui/app.js');
  const css = stripComments(read('src/ui/styles.css'));
  const m = app.match(/const WELCOME_ANCHOR_SVG\s*=\s*([\s\S]*?);\r?\n/);
  assert.ok(m, '缺少 WELCOME_ANCHOR_SVG 常量');
  const svg = m[1];
  assert.ok(svg.includes('viewBox="0 0 112 28"'), '锚点 viewBox 应为 0 0 112 28');
  assert.ok(svg.includes('aria-hidden="true"'), '锚点应为 aria-hidden');
  assert.ok(svg.includes('#cfd5df') && svg.includes('#98a2b3'), '锚点颜色应为中性 #cfd5df / #98a2b3');
  assert.equal((svg.match(/<circle/g) || []).length, 7, '锚点应包含 7 个节点');
  assert.doesNotMatch(svg, /animate|<style|gradient/i, '锚点应静态无动效/渐变');
  assert.ok(app.indexOf('WELCOME_ANCHOR_SVG') >= 0 && app.indexOf('id="welcomeTitle"') > app.indexOf('${WELCOME_ANCHOR_SVG}'), '锚点应在欢迎标题上方');
  assert.ok(/\.welcome-anchor\{[^}]*margin-bottom:\s*12px/.test(css), '锚点 margin-bottom 应为 12px');
  assert.ok(/@media \(max-width:420px\)\{[\s\S]*?\.welcome-anchor\{[^}]*width:\s*88px[^}]*height:\s*22px/.test(css), '移动端锚点应为 88×22');
  // Composer 居中未采纳：保持底部停靠，不引入居中布局
  assert.ok(/\.composer\{flex:none/.test(css), 'Composer 应保持底部停靠（flex:none）');
  assert.equal(/composer-centered|composerCentered/.test(css + app), false, '未采纳前不得实现 Composer 居中');
});
