// T-96 无障碍与性能收尾契约：只读检查（不联网、不写 release/）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');

test('T-96 性能预算/CSS 卫生/构建确定性（只读 perf_budget.mjs）', () => {
  const out = execFileSync(process.execPath, [join(root, 'scripts/perf_budget.mjs')], { cwd: root, encoding: 'utf8', timeout: 120000 });
  const report = JSON.parse(out);
  assert.equal(report.ok, true, `perf_budget 应通过：${JSON.stringify(report.problems)}`);
  assert.ok(report.sizes.cloud.deterministic && report.sizes.cloud.matchesRelease && report.sizes.cloud.bytes <= 348170 && report.sizes.cloud.gzip9 <= 79449);
  assert.ok(report.sizes.harness.deterministic && report.sizes.harness.matchesRelease && report.sizes.harness.bytes <= 962086 && report.sizes.harness.gzip9 <= 224933);
  assert.ok(report.sizes.site.bytes <= 43600 && report.sizes.site.gzip9 <= 12200);
  assert.ok(report.sizes.legacy.bytes === 699675 && report.sizes.legacy.sha256 === '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba');
  assert.ok(report.landingFocusSolid, '落地页 focus-visible 必须为实色 #18181b');
  for (const file of ['web/styles.css', 'src/ui/harness.css']) {
    assert.equal(report.hygiene[file].rootBlocks, 1, `${file} 应仅 1 个 :root`);
    assert.equal(report.hygiene[file].outlineNone, 0, `${file} 不应有裸 outline:none`);
  }
});

test('T-96 A-01/A-02/A-03/A-04/A-05/A-09/A-10/A-11/A-13/A-14/A-15/A-19：实现契约点', () => {
  const webCss = read('web/styles.css');
  const webTpl = read('web/template.html');
  const webApp = read('web/app.js');
  const hCss = read('src/ui/harness.css');
  const hJs = read('src/ui/harness.js');
  const site = read('site/index.html');
  // A-01: 落地页实色焦点环
  assert.ok(/:focus-visible\{outline:2px solid #18181b/i.test(site), '落地页应使用实色 #18181b 焦点环');
  // A-04/A-10/A-13/A-19
  assert.ok(webTpl.includes('<main id="main" class="stream" tabindex="-1">'), '云端 #main 应有 tabindex=-1');
  assert.ok(webApp.includes('function idOrdinal(') && webApp.includes('setAppModalInert(true)') && webApp.includes("announce('已打开导航')") && webApp.includes("announce('已打开工作台')"), '云端应实现 ordinal/Key 弹窗 inert/抽屉播报');
  assert.ok(webApp.includes("mainEl.focus({ preventScroll: true })") && webApp.includes('skipMain.addEventListener'), '云端应实现入口首焦与 skip-link 移焦 #main');
  assert.ok(!/#cloudStatus \{[^}]*display: none/.test(webCss), 'A-10：320 不得用 display:none 隐藏 #cloudStatus');
  assert.ok(!/outline:\s*none/.test(webCss) && !/outline:none/.test(webCss), '云端 CSS 不得有裸 outline:none');
  // A-02/A-03/A-05/A-09/A-14/A-15
  assert.ok(hJs.includes('t96ReleaseSidebarIsolation') && hJs.includes('wasClosedBeforeScan') && hJs.includes("'hpStatus'") && hJs.includes('t96OrdinalizeA11y') && hJs.includes("e.stopImmediatePropagation()"), '离线应实现扫描不泄漏/侧栏释放/命令面板 live/序号化/roving');
  assert.ok(!/outline:\s*none/.test(hCss) && !/outline:none/.test(hCss), '离线 CSS 不得有裸 outline:none');
  // A-06/A-07：完成态绿色文字加深 + 浅底 ≤8% token
  assert.ok(hCss.includes('--ok:#0B5E58'), '离线成功/完成态文字应加深至 #0B5E58');
  for (const alpha of ['0.09', '0.114', '0.153', '0.094']) {
    assert.equal(new RegExp(`background[^;}]*rgba\\([^)]*${alpha.replace('.', '\\.')}\\)`).test(hCss), false, `离线浅底不得残留 alpha ${alpha}`);
  }
});
