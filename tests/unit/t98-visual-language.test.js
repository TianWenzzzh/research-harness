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
    const shadows = [...css.matchAll(/box-shadow\s*:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => v !== 'none');
    assert.deepEqual(shadows, [], `${name} 不得含非 none 阴影：${shadows.slice(0, 3).join(' | ')}`);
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
  // 入口标题 20–24px、正文 13–14px、只一个主 CTA
  assert.ok(/#hero-title\{[^}]*font-size:22px/.test(siteCss) && /#entryTitle\{[^}]*font-size:22px/.test(web) && /\.welcome-title\{[^}]*font-size:22px/.test(harness));
  assert.ok(/\.sub\{[^}]*font-size:13px/.test(siteCss) && /\.entry-sub\{[^}]*font-size:13px/.test(web) && /\.welcome-lead\{[^}]*font-size:13px/.test(harness));
  const heroCta = (site.match(/<div class="cta">([\s\S]*?)<\/div>/) || [])[1] || '';
  assert.equal((heroCta.match(/class="btn primary"/g) || []).length, 1, '落地页入口只保留一个主 CTA');
  assert.equal((heroCta.match(/class="btn ghost"/g) || []).length, 1, '云端入口降级为 ghost 次链接');
  assert.equal((tpl.match(/id="entryView"[\s\S]*?<button[^>]*class="btn primary"/) || []).length, 1, '云端入口卡片只保留一个主 CTA');
  // 主/次按钮色与高度
  assert.ok(/\.btn\{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 12px;border-radius:6px[^}]*background:#FFFFFF;color:#18181B/.test(web));
  assert.ok(/\.btn\.primary\{background:#18181B;border-color:#18181B;color:#FFFFFF;box-shadow:none\}/.test(web));
  assert.ok(/\.btn:hover:not\(:disabled\)\{background:#F4F4F5/.test(web));
  assert.ok(/\.btn:disabled,\.btn\[aria-disabled="true"\]\{background:#F4F4F5;color:#6B6B76;border-color:#E4E4E7/.test(web));
  assert.ok(/\.btn\.sm,\.btn\.small\{min-height:32px/.test(web));
  assert.ok(/@media \(max-width: 1023px\)\{\.skip-link\{min-height: 40px;\}[\s\S]*\.btn/.test(web));
  assert.ok(/\.welcome-entry-btn\{[^}]*border-radius:6px;background:#FFFFFF/.test(harness) && /#btnLoadDemo\{background:#18181B/.test(harness));
  // 图标：无 emoji 标签 / 16px 线性
  const emojiRe = /\p{Extended_Pictographic}/u;
  for (const f of ['web/template.html', 'web/app.js', 'src/ui/harness-template.html', 'src/ui/harness.js', 'src/ui/app.js', 'site/index.html']) {
    const txt = read(f);
    assert.equal(emojiRe.test(txt), false, `${f} 不得含 emoji/装饰符号`);
  }
  assert.equal(/width="14"/.test(tpl), false, '云端图标统一 16px');
  assert.ok(hTpl.includes('width="16" height="16"') && tpl.includes('stroke-width="1.5"'));
  // 共享 legacy 层保持未改（以指纹测试为主，这里检查 harness 层仅覆盖）
  assert.ok(read('src/ui/styles.css').includes('--primary:#1d4ed8'), '共享 styles.css 不应被 T-98 修改');
});
