// T-98 视觉语言 v3（去 AI 味）：静态契约 + 源 CSS/模板只读检查（计算样式由 selftest/cloud smoke 断言）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const styleOf = (html) => (html.match(/<style[^>]*>([\s\S]*?)<\/style>/i) || [])[1] || '';

test('T-98 三端 CSS：无渐变/无彩色阴影/无玻璃拟态/圆角 ≤10', () => {
  const styles = [
    ['web/styles.css', read('web/styles.css')],
    ['src/ui/harness.css', read('src/ui/harness.css')],
    ['site/index.html <style>', styleOf(read('site/index.html'))]
  ];
  for (const [name, css] of styles) {
    assert.equal(/linear-gradient\(/i.test(css), false, `${name} 不得含 linear-gradient`);
    assert.equal(/radial-gradient\(/i.test(css), false, `${name} 不得含 radial-gradient`);
    assert.equal(/backdrop-filter/i.test(css), false, `${name} 不得含玻璃拟态 backdrop-filter`);
    const allowedOverlayShadow = '0 8px 24px rgba(24,24,27,.10)';
    const shadowRules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    const badShadows = [];
    let overlayShadowCount = 0;
    for (const m of shadowRules) {
      const sel = m[1].trim();
      const body = m[2];
      for (const d of body.matchAll(/box-shadow\s*:\s*([^;}]+)/g)) {
        const val = d[1].trim().replace(/\s*!important\s*$/i, '');
        if (val === 'none') continue;
        if (val === allowedOverlayShadow && /^(\.modal|\.hp-dialog|\.toast)(,|$)/.test(sel) && sel.split(',').every((x) => /^(\.modal|\.hp-dialog|\.toast)$/.test(x.trim()))) overlayShadowCount += 1;
        else badShadows.push(`${sel} => ${val}`);
      }
    }
    assert.deepEqual(badShadows, [], `${name} 仅允许弹窗/命令面板/toast 中性单层阴影，发现：${badShadows.slice(0, 3).join(' | ')}`);
    if (name !== 'site/index.html <style>') assert.ok(overlayShadowCount > 0, `${name} 缺少弹窗/命令面板/toast 单层阴影例外`);
    const bigRadii = [...css.matchAll(/border-radius\s*:\s*([^;}]+)/g)]
      .flatMap((m) => [...m[1].matchAll(/(\d+(?:\.\d+)?)px/g)].map((x) => parseFloat(x[1])))
      .filter((n) => n > 10);
    assert.deepEqual(bigRadii, [], `${name} 圆角不得超过 10px：${bigRadii.slice(0, 5)}`);
  }
});

test('T-98 字体/字号/密度/按钮/入口契约', () => {
  const web = read('web/styles.css');
  const harness = read('src/ui/harness.css');
  const site = read('site/index.html');
  const siteCss = styleOf(site);
  const tpl = read('web/template.html');
  const hTpl = read('src/ui/harness-template.html');
  // 字体栈 + tabular-nums
  for (const [name, css] of [['web', web], ['harness', harness], ['site', siteCss]]) {
    assert.ok(/system-ui/.test(css) && /PingFang SC/.test(css), `${name} 字体需 system-ui + PingFang SC`);
    assert.ok(/font-variant-numeric\s*:\s*tabular-nums/.test(css), `${name} 需 tabular-nums`);
  }
  assert.ok(/body\{[^}]*font-size:13px[^}]*line-height:1\.45[^}]*font-variant-numeric:tabular-nums/.test(web));
  assert.ok(/body\{font-family:var\(--font\);font-size:13px;line-height:1\.45;font-variant-numeric:tabular-nums/.test(harness));
  assert.ok(/body\{margin:0;background:#fff;color:var\(--text\);font-family:var\(--sans\);font-size:13px;line-height:1\.45;font-variant-numeric:tabular-nums/.test(siteCss));
  // 入口标题 48px（≤420 30px）、正文 17px、只一个主 CTA（T-105 落地页重设计；T-106 Qoder 风格升级）
  assert.ok(/#hero-title\{[^}]*font-size:48px/.test(siteCss) && /#hero-title\{[^}]*font-size:30px/.test(siteCss) && /#entryTitle\{[^}]*font-size:20px/.test(web) && /\.welcome-title\{[^}]*font-size:20px/.test(harness));
  assert.ok(/\.sub\{[^}]*font-size:17px/.test(siteCss) && /\.entry-sub\{[^}]*font-size:13px/.test(web) && /\.welcome-lead\{[^}]*font-size:13px/.test(harness));
  for (const [name, css] of [['web', web], ['harness', harness], ['site', siteCss]]) {
    assert.ok(/#71717A/i.test(css), `${name} 辅助色需为 #71717A`);
    assert.equal(/#6B6B76/i.test(css), false, `${name} 不得残留 #6B6B76`);
  }
  const heroCta = (site.match(/<div class="cta">([\s\S]*?)<\/div>/) || [])[1] || '';
  assert.equal((heroCta.match(/class="btn primary"/g) || []).length, 1, '落地页入口只保留一个主 CTA');
  assert.equal((heroCta.match(/class="btn ghost"/g) || []).length, 1, '云端入口降级为 ghost 次链接');
  assert.equal((tpl.match(/id="entryView"[\s\S]*?<button[^>]*class="btn primary"/) || []).length, 1, '云端入口卡片只保留一个主 CTA');
  // 主/次按钮色与高度
  assert.ok(/\.btn\{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 12px;border-radius:6px[^}]*background:#FFFFFF;color:#18181B/.test(web));
  assert.ok(/\.btn\.primary\{background:#18181B;border-color:#18181B;color:#FFFFFF;box-shadow:none\}/.test(web));
  assert.ok(/\.btn:hover:not\(:disabled\)\{background:#F4F4F5/.test(web));
  assert.ok(/\.btn:disabled,\.btn\[aria-disabled="true"\]\{background:#F4F4F5;color:#52525B;border-color:#E4E4E7/.test(web));
  assert.ok(/\.btn\.sm,\.btn\.small\{min-height:32px/.test(web));
  assert.ok(/@media \(max-width: 1024px\)\{\.skip-link\{min-height: 40px;\}[\s\S]*\.btn/.test(web));
  assert.ok(/\.welcome-entry-btn\{[^}]*border-radius:6px;background:#FFFFFF/.test(harness) && /#btnLoadDemo\{order:1;background:#18181B/.test(harness));
  assert.ok(/\.welcome-entries\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(harness) && /\.welcome-entries\{grid-template-columns:1fr\}/.test(harness) && /\.welcome-entry-btn\{[^}]*min-height:60px/.test(harness) && /\.welcome-mech\{[^}]*border:0;background:transparent;border-radius:0/.test(harness), '离线欢迎机制行去卡片/入口 60px/≤768 单列');
  assert.equal(/class="entry-caps"/.test(tpl), false, '云端入口应删除能力胶囊行 entry-caps');
  assert.ok(/id="entryView"[\s\S]*?class="entry-head"[\s\S]*?class="entry-status-inline"[\s\S]*?id="quotaRuns"[\s\S]*?id="quotaTokens"/.test(tpl), '云端入口状态/配额需内联在标题行');
  assert.ok(/\.modal,\.hp-dialog,\.toast\{box-shadow:0 8px 24px rgba\(24,24,27,\.10\)\}/.test(web) && /\.modal,\.hp-dialog,\.toast\{box-shadow:0 8px 24px rgba\(24,24,27,\.10\)\}/.test(harness), '弹窗/命令面板/toast 单层中性阴影例外');
  // 图标：无 emoji 标签 / 16px 线性
  const emojiRe = /\p{Extended_Pictographic}/u;
  for (const f of ['web/template.html', 'web/app.js', 'src/ui/harness-template.html', 'src/ui/harness.js', 'src/ui/app.js', 'site/index.html']) {
    const txt = read(f);
    assert.equal(emojiRe.test(txt), false, `${f} 不得含 emoji/装饰符号`);
  }
  assert.equal(/width="14"/.test(tpl), false, '云端图标统一 16px');
  assert.ok(hTpl.includes('width="16" height="16"') && tpl.includes('stroke-width="1.5"'));
  // T-98.1：字重/最小字号/触控/h2/布局回归锁
  for (const [name, css] of [['web', web], ['harness', harness], ['site', siteCss]]) {
    assert.equal(/font-weight\s*:\s*(?:700|800|bold)\b/.test(css), false, `${name} 不得含 700/800/bold 字重`);
    const small = [...css.matchAll(/font-size\s*:\s*([0-9]*\.?[0-9]+)px/g)].map((m) => parseFloat(m[1])).filter((n) => n < 12);
    assert.deepEqual(small, [], `${name} 不得含 <12px 字号`);
  }
  assert.ok(/\.section h2\{[^}]*font-size:36px/.test(siteCss) && /\.section h2\{[^}]*font-size:26px/.test(siteCss), '落地页 h2 36px / ≤420 26px（T-106）');
  assert.ok(/\.hero-grid\{[^}]*grid-template-columns:minmax\(0,1fr\)[^}]*align-items:center[^}]*justify-items:center/.test(siteCss) && /\.hero-copy\{[^}]*text-align:center/.test(siteCss), '落地页 hero 居中单列 + 产品画布全宽（T-105）');
  // T-106：Qoder 风格展示层（bento 深色强调卡、数字统计条、分栏章节、多列 footer）
  assert.ok(/\.bento\{display:grid;grid-template-columns:1\.15fr \.85fr;grid-template-areas:"a b" "a c" "d d"/.test(siteCss) && /\.card\.b-b\{grid-area:b;background:#18181b;border-color:#18181b;color:#fff\}/.test(siteCss) && /\.card\.b-b h3\{color:#fff\}/.test(siteCss) && /\.card\.b-b p\{color:rgba\(255,255,255,\.8\)\}/.test(siteCss), 'T-106 bento + 深色强调卡（优先级覆盖 .card/.feature）');
  assert.ok(/\.stats\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/.test(siteCss) && /\.stat-v\{[^}]*font-size:24px/.test(siteCss), 'T-106 数字统计条 4 列');
  // T-113：修复落地页 :root --bd:var(--bd) 自引用，覆盖全部 var(--bd) 边框声明消费点（T-116 删除导航 HARNESS 角标后 21→20）
  assert.ok(/--bd:1px solid var\(--border\)/.test(siteCss) && !/--bd\s*:\s*var\(--bd\)/.test(siteCss), '站点 --bd 必须是非自引用边框简写 1px solid var(--border)');
  const bdConsumers = [...siteCss.matchAll(/border(?:-(?:top|right|bottom|left))?\s*:\s*var\(--bd\)/g)];
  assert.equal(bdConsumers.length, 20, '站点应有 20 处 border 声明消费 var(--bd)');
  assert.ok(/\.card\{[^}]*border:var\(--bd\)/.test(siteCss) && /\.panel\{[^}]*border:var\(--bd\)/.test(siteCss) && /\.stat\{[^}]*border:var\(--bd\)/.test(siteCss) && /\.top\{[^}]*border-bottom:var\(--bd\)/.test(siteCss) && /\.section\{[^}]*border-top:var\(--bd\)/.test(siteCss), '卡片/面板/统计/顶栏/章节边框均消费 --bd');
  assert.ok(/\.split\{display:grid;grid-template-columns:300px minmax\(0,1fr\);gap:44px/.test(siteCss), 'T-106 分栏章节');
  assert.ok(/\.foot-grid\{display:grid;grid-template-columns:1\.4fr repeat\(2,minmax\(0,1fr\)\)/.test(siteCss) && /\.foot-base\{border-top:var\(--bd\)/.test(siteCss), 'T-106 多列 footer + 底栏');
  // T-108：hero 内嵌真实运行的离线 Harness（同源 iframe，落地页自身仍零脚本；移除 T-107 静态示意画布）
  assert.equal(/microcosm|mc-rail|mc-composer|class="vi"/.test(site + siteCss), false, 'T-108 已移除静态示意画布');
  assert.ok(/frame-src 'self'/.test(site), 'T-108 CSP 允许同源 iframe（frame-src self）');
  assert.equal(/<script\b/i.test(site), false, 'T-108 落地页自身零脚本（CSP script-src none）');
  const iframes = [...site.matchAll(/<iframe\b[^>]*>/gi)].map((m) => m[0]);
  assert.equal(iframes.length, 1, 'T-108 仅 1 个同源实机 iframe');
  assert.ok(/\bsrc="\/harness\?embed=1"/.test(iframes[0]) && /\btitle="[^"]{8,}"/.test(iframes[0]) && /\breferrerpolicy="no-referrer"/.test(iframes[0]), 'T-108 iframe 指向 /harness?embed=1 且带 title/referrerpolicy');
  assert.ok(/<a class="lw-open" href="\/harness" target="_blank" rel="noopener">/.test(site), 'T-108 提供新窗口打开完整 Harness 链接');
  assert.ok(/\.livewin\{[^}]*border:var\(--bd\)/.test(siteCss) && /\.lw-frame\{display:block;width:100%;height:680px;border:0/.test(siteCss) && /@media \(max-width:1023px\)\{\.lw-frame\{height:620px\}/.test(siteCss) && /@media \(max-width:767px\)\{[^@]*\.lw-frame\{height:580px\}/.test(siteCss) && /@media \(max-width:420px\)\{[^@]*\.lw-frame\{height:560px\}/.test(siteCss), 'T-108/T-109 实机窗口与四档 iframe 高度（680/620/580/560）');
  assert.ok(/\.btn,\.nav-link,\.ext,\.brand,\.links a,\.foot a,\.lw-open\{min-height:40px;display:inline-flex;align-items:center\}/.test(siteCss), 'T-108 ≤1024 新窗口链接触控 ≥40');
  assert.equal(/lw-cap/.test(site + siteCss), false, 'T-109 移除窗口底部说明条（把纵向空间还给实机内容）');
  assert.ok(/<p id="livewin-title" class="lw-title">Study Agent · 实机演示<\/p>/.test(site) && /自动演示 · 可随时接管 · 0 外部请求/.test(site) && /@media \(max-width:767px\)\{[^@]*\.lw-note,\.lw-tag\{display:none\}/.test(siteCss), 'T-109/T-110 窗口头部精简：标题/说明并入头部，移动端隐藏说明与标签');
  const harnessJs = read('src/ui/harness.js');
  assert.ok(/function initT108Embed\(\)/.test(harnessJs) && /embed=1/.test(harnessJs) && /classList\.add\('embed'\)/.test(harnessJs) && /btnLoadDemo/.test(harnessJs) && /gateCard/.test(harnessJs), 'T-108 harness 内嵌模式：自动运行至人工闸门并保留交互');
  // T-109：内嵌模式纵向空间优化（折叠阻断摘要、隐藏 toast/固定条/路由说明、紧凑进度与 composer、窄屏决定列优先）
  assert.ok(/html\.embed \.gate-fixed-bar,html\.embed #toast\{display:none\}/.test(harness) && /html\.embed \.blocker-summary\.collapsed \.bs-list\{display:none\}/.test(harness), 'T-109 内嵌隐藏固定条与 toast、默认折叠阻断摘要');
  assert.ok(/@media \(min-width:600px\)\{html\.embed \.task-meta,html\.embed \.progress-head,html\.embed \.composer-route-note,html\.embed \.composer-hint,html\.embed \.composer-meta\{display:none\}/.test(harness) && /html\.embed \.topbar\{padding-top:5px;padding-bottom:5px\}/.test(harness) && /html\.embed #btnReset\{display:inline-flex\}/.test(harness) && /html\.embed \.gate-board>\.gate-col-decision\{order:-1/.test(harness), 'T-109 桌面内嵌紧凑规则与决定列优先');
  // T-110：Qoder 式「如何工作」bento 扩展 + 内嵌自主导览循环与用户接管
  assert.ok(/<p class="kicker">01 · 如何工作<\/p>[\s\S]*?<h2 id="highlights-title">Study Agent 如何工作<\/h2>/.test(site) && /<article class="card feature b-d">[\s\S]*?<h3>不止给答案，更给可复算的交付<\/h3>/.test(site) && /\.b-d\{grid-area:d\}/.test(siteCss) && /\.mini-files\{display:flex;flex-wrap:wrap;gap:6px/.test(siteCss) && /\.bento\{grid-template-columns:minmax\(0,1fr\);grid-template-areas:"a" "b" "c" "d"\}/.test(siteCss), 'T-110 如何工作章节 + 第 4 张宽卡（交付与复算）与响应式区域');
  assert.ok(/\.lw-tag\{display:inline-flex;align-items:center;gap:5px/.test(siteCss) && /\.lw-tag::before\{content:"";width:6px;height:6px;border-radius:3px;background:#0b5e58/.test(siteCss), 'T-110 窗口「真实运行」标签加 live 圆点');
  assert.ok(/function tourAtGate\(\)/.test(harnessJs) && /setTour\('gate'\)/.test(harnessJs) && /data-wb-tab/.test(harnessJs) && /tabs = innerWidth < 600 \? \[\] : \['artifacts', 'evidence', 'gate', 'trace'\]/.test(harnessJs) && /addEventListener\('pointerdown', onUserTakeover, true\)/.test(harnessJs) && /setTour\('wb-' \+ t\)/.test(harnessJs) && /function replay\(\)/.test(harnessJs), 'T-110 自主导览：闸门→工作台四标签轮播→无人接管重演，pointerdown 立即接管');
  assert.ok(/@media \(max-width:560px\)\{\.welcome-entries\{grid-template-columns:1fr\}\}/.test(harness), '离线 ≤560 单列入口');
  assert.ok(/@media \(max-width:420px\)\{\.topbar\{flex-wrap:nowrap/.test(harness), '离线 ≤420 顶栏单行压缩');
  assert.ok(/\.modal\{border-radius:10px\}/.test(web), '云端弹窗圆角统一 10');
  assert.ok(/@media \(max-width: 1024px\)\{\.skip-link\{min-height: 40px;\}/.test(web) && /@media \(max-width: 1024px\)\{\.skip-link\{min-height: 40px;display:\s*inline-flex/.test(harness) && /@media \(max-width:1024px\)\{\.skip\{display:inline-flex/.test(siteCss), '三端触控断点含 1024');
  assert.ok(/<div class="entry-status-inline"[\s\S]*?id="quotaRuns"[\s\S]*?id="quotaTokens"[\s\S]*?<\/div>/.test(tpl) && !/class="quota-line"/.test(tpl), '云端入口标题行内联 #quotaRuns/#quotaTokens（顶栏不再保留 quota-line）');
  assert.ok(/@media \(max-width:480px\)\{\.topbar \.token-progress\{display:block/.test(web), '云端 320 进度条可见');
  // 共享 legacy 层保持未改（以指纹测试为主，这里检查 harness 层仅覆盖）
  assert.ok(read('src/ui/styles.css').includes('--primary:#1d4ed8'), '共享 styles.css 不应被 T-98 修改');
});
