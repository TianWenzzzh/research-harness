'use strict';
// T-07B 构建契约测试：单文件工作台必须内联数据与纯 JS Harness 运行时，零 Node 模块/零外链/零旧品牌，且构建可复现。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');

function runBuild(outPath) {
  const stdout = execFileSync(process.execPath, [path.join(root, 'scripts/build.mjs'), '--out', outPath], {
    cwd: root,
    encoding: 'utf8'
  });
  return JSON.parse(stdout);
}

test('build.mjs：单文件内联数据/运行时，可复现、零外部依赖/外链、无旧品牌与占位文案', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t07b-build-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const outA = path.join(tmp, 'a.html');
  const outB = path.join(tmp, 'b.html');
  const a = runBuild(outA);
  const b = runBuild(outB);
  assert.equal(a.ok, true);
  assert.equal(a.sha256, b.sha256, '两次构建输出应逐字节一致（确定性）');
  assert.equal(a.bytes, b.bytes);

  const html = fs.readFileSync(outA, 'utf8');
  const sha = createHash('sha256').update(html, 'utf8').digest('hex');
  assert.equal(sha, a.sha256);

  // 品牌：Study Agent + 方案 A「S-Loop 双节点」，无旧工作名
  assert.match(html, /<title>Study Agent · 科研协作 Harness<\/title>/);
  assert.ok(html.includes('study agent'));
  assert.ok(html.includes('>HARNESS<'));
  assert.ok(html.includes('M29.5 9.5H16.75'));
  assert.equal(html.includes('研枢'), false, '单文件产物不得残留旧工作名');

  // 数据与运行时内联：不含 Node 内置模块，不依赖外部数据文件
  assert.ok(html.includes('"evidenceSource":"cards.json"'));
  assert.ok(html.includes('ds-uci-student-mat'));
  assert.ok(html.includes('"ev-001"'));
  assert.ok(html.includes('mission-demo-math-factors'));
  assert.equal(html.includes('node:fs'), false);
  assert.equal(html.includes('node:path'), false);
  assert.equal(html.includes('node:crypto'), false);
  assert.equal(/require\(['"]fs['"]\)/.test(html), false);
  assert.equal(/createHash\(/.test(html), false);

  // 零外部资源/请求
  assert.equal(/<script[^>]+\bsrc\s*=/i.test(html), false, '不得有外链脚本');
  assert.equal(/<link[^>]+\bhref\s*=\s*["']https?:/i.test(html), false, '不得有外链样式/字体');
  assert.equal(/<img[^>]+\bsrc\s*=\s*["']https?:/i.test(html), false, '不得有外链图片');
  assert.equal(/url\(\s*["']?https?:/i.test(html), false, 'CSS 不得引用外部 URL');
  assert.equal(/@import\s+/i.test(html), false);

  // C2 生产要素与删除清单
  for (const id of ['btnRun', 'btnPause', 'btnStep', 'btnWbToggle', 'wbBadge', 'workbench', 'gateRail', 'questionInput', 'exportModal', 'newModal']) {
    assert.ok(html.includes(`id="${id}"`), `缺少工作台要素 #${id}`);
  }
  for (const needle of ['research-dossier.md', 'run-bundle.json', 'trace.jsonl', '回放本次运行', 'HUMAN_GATE', 'demo-aux-group', '演示辅助', '最小能力', '已知限制']) {
    assert.ok(html.includes(needle), `单文件产物缺少：${needle}`);
  }
  for (const removed of ['research-archive', '快捷追问', 'btnFollow', '最近任务', '演示占位', '设计稿占位', '方向稿占位', '示例问题库', '快捷问题', '占位']) {
    assert.equal(html.includes(removed), false, `C2 占位/非 P0 元素未按 c2-spec 清理：${removed}`);
  }
  assert.equal(/id="quickChips"|class="quick-row"/.test(html), false, '不得新增示例问题 chips/快捷追问区');

  // release/study-agent.html 必须与当前源码构建结果一致（防止提交陈旧产物）
  const releasePath = path.join(root, 'release/study-agent.html');
  assert.ok(fs.existsSync(releasePath), '缺少 release/study-agent.html');
  assert.equal(fs.readFileSync(releasePath, 'utf8'), html, 'release/study-agent.html 不是当前源码的最新构建结果');
});

test('release_smoke.mjs 存在且使用真实 Chrome/CDP 与 file:// 打开单文件', () => {
  const source = fs.readFileSync(path.join(root, 'scripts/release_smoke.mjs'), 'utf8');
  assert.ok(source.includes('--remote-debugging-port=0'));
  assert.ok(source.includes('pathToFileURL'));
  assert.ok(source.includes('Runtime.exceptionThrown'));
  assert.ok(source.includes('Network.requestWillBeSent'));
  assert.ok(source.includes('pageContrastScan'));
});

test('设计规格已回写 gate-rail（m6）与演示辅助降级（m4）', () => {
  const tokens = JSON.parse(fs.readFileSync(path.join(root, 'design/tokens.json'), 'utf8'));
  assert.ok(tokens.layout.progress.gateRail);
  assert.equal(tokens.layout.progress.gateRail.heightPx, 14);
  assert.equal(tokens.layout.progress.gateRail.marginTopPx, 6);
  assert.equal(tokens.layout.progress.gateRail.marginTopCompactPx, 5);
  assert.equal(tokens.layout.progress.gateRail.dotSizePx, 6);
  assert.ok(tokens.layout.composer.demoAux);
  const spec = fs.readFileSync(path.join(root, 'design/c2-spec.md'), 'utf8');
  assert.ok(spec.includes('HUMAN_GATE 门控行（gate-rail）'));
  assert.ok(spec.includes('演示辅助'));
});
