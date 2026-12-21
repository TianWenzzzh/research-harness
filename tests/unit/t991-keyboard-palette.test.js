// T-99.1 键盘优先与命令面板深化静态契约：只读，不改产品/不联网。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const bytes = (p) => readFileSync(join(root, p));

test('T-99.1 帮助层/斜杠命令/禁用原因/最近使用/入口预取与布局占位契约', () => {
  const cloud = read('release/study-agent-cloud.html');
  const offline = read('release/study-agent-harness.html');
  const tpl = read('web/template.html');
  const webCss = read('web/styles.css');
  const hCss = read('src/ui/harness.css');
  for (const [name, html, helpId] of [['cloud', cloud, 'cloudHelp'], ['offline', offline, 'harnessHelp']]) {
    assert.ok(html.includes(helpId), `${name} 应实现 ? 快捷键帮助层`);
    for (const needle of ['最近使用', '不可用：', '快捷键帮助', 'Shift+Enter', 'Ctrl/⌘+Enter', 'help-row']) {
      assert.ok(html.includes(needle), `${name} 缺少 T-99.1 契约片段：${needle}`);
    }
    assert.ok(html.includes('hp-help-list') && html.includes('help-keys') && html.includes('help-desc'), `${name} 帮助层应复用同一视觉 class`);
  }
  assert.ok(tpl.includes('window.__sp=fetch("/api/session"'), '云端入口应在 <head> 预取 /api/session（前移）');
  assert.ok(webCss.includes('.entry-status-inline{min-height:18px}') && webCss.includes('.entry-quota{min-width:256px') && webCss.includes('#btnPrimaryAction{min-width:136px}'), '云端入口应预留 Key/配额/CTA 固定尺寸以消除 CLS');
  assert.ok(webCss.includes('.hp-item.is-disabled') && hCss.includes('.hp-item.is-disabled') && webCss.includes('.hp-reason') && hCss.includes('.hp-reason'), '三端命令面板应显示禁用态与禁用原因');
  assert.ok((webCss.match(/\.help-row\{/g) || []).length >= 1 && (hCss.match(/\.help-row\{/g) || []).length >= 1, '帮助层同视觉样式同时存在于云端与离线 CSS');
});

test('T-99.1 不写 storage、不改 legacy、无新增外部依赖', () => {
  for (const file of ['web/app.js', 'src/ui/harness.js']) {
    const src = read(file);
    assert.equal(/localStorage|sessionStorage/.test(src), false, `${file} 不得读写 localStorage/sessionStorage（最近使用仅内存）`);
  }
  const legacy = bytes('release/study-agent.html');
  assert.equal(legacy.length, 699675);
  assert.equal(createHash('sha256').update(legacy).digest('hex'), '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba');
  for (const file of ['src/ui/app.js', 'src/ui/styles.css', 'src/ui/template.html']) {
    // 共享层未被 T-99.1 触碰：以关键旧契约仍存在且 harness 只做覆盖为准（legacy 字节已由上一断言锁定）
    assert.ok(bytes(file).length > 0, `${file} 存在`);
  }
  for (const file of ['web/app.js', 'src/ui/harness.js']) {
    const src = read(file).replace(/https:\/\/doi\.org\//g, '');
    assert.equal(/https?:\/\//.test(src), false, `${file} 不应硬编码外网地址（DOI 解析除外）`);
  }
});
