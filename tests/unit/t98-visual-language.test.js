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
  // T-106：Qoder 风格展示层（rail + composer、bento 深色强调卡、数字统计条、分栏章节、多列 footer）
  assert.ok(/\.mc-rail\{[^}]*flex-direction:column/.test(siteCss) && /\.mc-body\{[^}]*grid-template-columns:44px 220px minmax\(0,1fr\)/.test(siteCss) && /@container \(max-width:1000px\)\{[^@]*\.mc-rail\{display:none\}/.test(siteCss), 'T-106 画布 rail + 三列 body + 窄容器隐藏 rail');
  assert.ok(/\.mc-composer\{[^}]*border:var\(--bd\)/.test(siteCss) && /\.mc-run\{[^}]*background:#18181b/.test(siteCss), 'T-106/T-107 画布 composer');
  assert.ok(/\.bento\{display:grid;grid-template-columns:1\.15fr \.85fr;grid-template-areas:"a b" "a c"/.test(siteCss) && /\.card\.b-b\{grid-area:b;background:#18181b;border-color:#18181b;color:#fff\}/.test(siteCss) && /\.card\.b-b h3\{color:#fff\}/.test(siteCss) && /\.card\.b-b p\{color:rgba\(255,255,255,\.8\)\}/.test(siteCss), 'T-106 bento + 深色强调卡（优先级覆盖 .card/.feature）');
  assert.ok(/\.stats\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/.test(siteCss) && /\.stat-v\{[^}]*font-size:24px/.test(siteCss), 'T-106 数字统计条 4 列');
  assert.ok(/\.split\{display:grid;grid-template-columns:300px minmax\(0,1fr\);gap:44px/.test(siteCss), 'T-106 分栏章节');
  assert.ok(/\.foot-grid\{display:grid;grid-template-columns:1\.4fr repeat\(2,minmax\(0,1fr\)\)/.test(siteCss) && /\.foot-base\{border-top:var\(--bd\)/.test(siteCss), 'T-106 多列 footer + 底栏');
  assert.ok(/<div class="mc-rail">[\s\S]*?<label class="mc-ic" for=mv1 aria-label="新任务">/.test(site) && /<div class="mc-composer" aria-hidden="true"><span class="mc-input">/.test(site) && !/class="btn[^"]*"[^>]*>运行/.test(site), 'T-106/T-107 画布 rail/composer 标记存在且运行按钮非 .btn');
  // T-107：零脚本多视图交互（radio + label + :checked 固定 + 自动轮播 keyframes）
  assert.ok((site.match(/<input class="vi" type=radio name=mv id=mv\d>/g) || []).length === 5 && ['mv1', 'mv2', 'mv3', 'mv4', 'mv5'].every((id) => site.includes(`for=${id}`)) && /<section class="mv mv5" aria-label="能力">/.test(site), 'T-107 五个视图 radio + label 标记');
  assert.ok(/\.vi\{position:absolute;left:-9999px/.test(siteCss) && /@keyframes vcy\{/.test(siteCss) && /#mv1:checked~\.mc-body \.mv1,#mv2:checked~\.mc-body \.mv2/.test(siteCss) && /\.vi:checked~\.mc-body \.mv\{animation:none;opacity:0\}/.test(siteCss) && /@keyframes ncy\{/.test(siteCss), 'T-107 零脚本切换 + 自动轮播 + 点击固定');
  assert.ok(/\.mc-tree-i\{[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis/.test(siteCss) && /\.mheat\{[^}]*border:var\(--bd\)/.test(siteCss) && /\.mcells\{display:grid;grid-template-columns:repeat\(18,minmax\(0,1fr\)\)/.test(siteCss), 'T-107 工作区树/会话热力图样式');
  assert.equal(/<script\b/i.test(site), false, 'T-107 交互零脚本（CSP script-src none）');
  assert.ok(/\.mc-agents li>span:not\(\.mc-en\)\{[^}]*white-space:nowrap/.test(siteCss) && /@container \(max-width:460px\)\{\.mc-gate\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/.test(siteCss), '落地页缩影 Agent 名不换行与窄容器闸门列');
  assert.ok(/@media \(max-width:560px\)\{\.welcome-entries\{grid-template-columns:1fr\}\}/.test(harness), '离线 ≤560 单列入口');
  assert.ok(/@media \(max-width:420px\)\{\.topbar\{flex-wrap:nowrap/.test(harness), '离线 ≤420 顶栏单行压缩');
  assert.ok(/\.modal\{border-radius:10px\}/.test(web), '云端弹窗圆角统一 10');
  assert.ok(/@media \(max-width: 1024px\)\{\.skip-link\{min-height: 40px;\}/.test(web) && /@media \(max-width: 1024px\)\{\.skip-link\{min-height: 40px;display:\s*inline-flex/.test(harness) && /@media \(max-width:1024px\)\{\.skip\{display:inline-flex/.test(siteCss), '三端触控断点含 1024');
  assert.ok(/<div class="entry-status-inline"[\s\S]*?id="quotaRuns"[\s\S]*?id="quotaTokens"[\s\S]*?<\/div>/.test(tpl) && !/class="quota-line"/.test(tpl), '云端入口标题行内联 #quotaRuns/#quotaTokens（顶栏不再保留 quota-line）');
  assert.ok(/@media \(max-width:480px\)\{\.topbar \.token-progress\{display:block/.test(web), '云端 320 进度条可见');
  // 共享 legacy 层保持未改（以指纹测试为主，这里检查 harness 层仅覆盖）
  assert.ok(read('src/ui/styles.css').includes('--primary:#1d4ed8'), '共享 styles.css 不应被 T-98 修改');
});
