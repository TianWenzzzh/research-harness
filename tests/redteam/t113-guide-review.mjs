#!/usr/bin/env node
// T-113 独立红队验收（只读仓库源码与 release/site 产物；只写 --out 指定目录）。
// 独立于作者 scripts/t113_guide_check.mjs 编写，覆盖：
//   static：零 diff 范围、legacy/t108 指纹、预算上限未上调、harness.js 禁项、A2 摇树跨模块引用边界；
//   nonembed：非 embed=1 零导览 + 与基线 2dcbe6fa 对比 document/window 监听器多重集零增量；
//   landing：落地页 iframe 在 1440/1024/768/320 外层视口的全自动路径、trace 真实只读回放、
//            终点停驻人工闸门 20s 后节点不变不重置，以及手动共走三页+trace 回放后回闸门；
//   drawer：自动轮播期间按 Esc 关抽屉/覆盖层后的定时器停止与不重开（含 overlay 对照）；
//   kbd：键盘激活 #btnStep/#btnRun 是否接管停自动（含基线对照）、Tab/:focus-visible/Enter；
//   esc：Esc 跳过与回焦、重播单次重置、重置按钮恢复、摘要开关接管 5s 不重开；
//   modal：人工三次 accept 到可定稿、导览开导出弹窗（不自动下载）、弹窗互斥与 Esc 分层、回放闭环、
//          #agentDetail（aria-modal=true 但不在 :has() 白名单）的 AX 隔离；
//   rm：prefers-reduced-motion 下零自动计时器与手动推进停驻（含落地页 iframe）。
// 用法：node tests/redteam/t113-guide-review.mjs [--out private/t113-review] [--baseline /path/to/baseline-harness.html] [--sections all|static,...]
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = { out: join(root, 'private/t113-review'), baseline: '', sections: 'all' };
for (let i = 2; i < process.argv.length; i += 1) {
  const a = process.argv[i];
  if (a === '--out') args.out = resolve(process.argv[++i]);
  else if (a === '--baseline') args.baseline = resolve(process.argv[++i]);
  else if (a === '--sections') args.sections = process.argv[++i];
}
const selected = new Set(args.sections === 'all' ? ['static', 'nonembed', 'landing', 'drawer', 'kbd', 'esc', 'modal', 'rm'] : args.sections.split(',').map((s) => s.trim()).filter(Boolean));
const want = (s) => selected.has(s);
const outDir = args.out;
const shotsDir = join(outDir, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const readRepo = (rel) => readFileSync(join(root, rel));
const checks = [];
const metrics = { viewports: {}, baselines: {} };
const ck = (id, ok, detail, extra = {}) => {
  const item = { id, ok: !!ok, ...extra, detail };
  checks.push(item);
  if (!item.ok) console.error('FAIL', id, JSON.stringify(detail).slice(0, 900));
  else console.error('PASS', id);
  return item.ok;
};

function findBrowser() {
  const cands = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/local/bin/google-chrome'].filter(Boolean);
  for (const p of cands) if (existsSync(p)) return p;
  throw new Error('未找到 Chrome/Chromium（可用 CHROME_BIN 指定）');
}

// ---------------- 静态检查 ----------------
async function runStatic() {
  const baseRef = '2dcbe6fa7764438507c825716f3ded2b6c228d1d';
  const git = (gArgs) => {
    try { return execFileSync('git', gArgs, { cwd: root, maxBuffer: 64 * 1024 * 1024 }); } catch { return null; }
  };
  const t108Buf = readRepo('tests/redteam/t108-embed.mjs');
  const t108Base = git(['show', `${baseRef}:tests/redteam/t108-embed.mjs`]);
  ck('RT-S-t108-embed-byte-identical', sha256(t108Buf) === '13274b4238c650f3bd76b8e065492b1827a694a063aca87a96946071976ea15e' && (!t108Base || sha256(t108Base) === sha256(t108Buf)), { sha256: sha256(t108Buf), matchesGitBaseline: t108Base ? sha256(t108Base) === sha256(t108Buf) : 'git-unavailable' });

  const lockedFixed = ['src/ui/app.js', 'src/ui/styles.css', 'src/ui/template.html', 'scripts/perf_budget.mjs', 'release/study-agent.html', 'release/study-agent-cloud.html'];
  const treeOut = git(['ls-tree', '-r', '--name-only', baseRef, '--', 'src/harness', 'src/data', 'web']);
  const recursive = treeOut ? String(treeOut).trim().split('\n').filter(Boolean) : [];
  const changed = [];
  for (const rel of [...lockedFixed, ...recursive]) {
    const cur = readRepo(rel);
    const old = git(['show', `${baseRef}:${rel}`]);
    if (!old || sha256(cur) !== sha256(old)) changed.push(rel);
  }
  ck('RT-S-locked-paths-zero-diff', changed.length === 0, { checkedCount: lockedFixed.length + recursive.length, changed });

  const { LIMITS } = await import(pathToFileURL(join(root, 'scripts/perf_budget.mjs')).href);
  ck('RT-S-budget-limits-not-raised', LIMITS.bytes.harness === 962086 && LIMITS.gzip9.harness === 224933 && LIMITS.bytes.site === 43600 && LIMITS.gzip9.site === 12200 && LIMITS.bytes.legacy === 699675 && LIMITS.legacySha === '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba', { bytes: LIMITS.bytes, gzip9: LIMITS.gzip9 });

  const harnessJs = readRepo('src/ui/harness.js').toString('utf8');
  ck('RT-S-harness-js-source-clean', !/https?:\/\//i.test(harnessJs) && !/(localStorage|sessionStorage|indexedDB)/.test(harnessJs) && !/\p{Extended_Pictographic}/u.test(harnessJs), {
    http: /https?:\/\//i.test(harnessJs), storageApi: /(localStorage|sessionStorage|indexedDB)/.test(harnessJs), emoji: /\p{Extended_Pictographic}/u.test(harnessJs)
  });

  // 落地页两处公开 Node 测试计数互相一致，且来源段落引用最新口径（不只改二进制字节数字）
  const siteHtml = readRepo('site/index.html').toString('utf8');
  const rawNode = Number((siteHtml.match(/Node (\d+)\/\1/) || [])[1] || 0);
  const cardNode = Number((siteHtml.match(/<p class="tc-name">Node<\/p><p class="tc-val">(\d+)\/\1<\/p>/) || [])[1] || 0);
  ck('RT-S-site-displayed-node-counts-agree', rawNode > 0 && rawNode === cardNode, { rawFactsNode: rawNode, testsCardNode: cardNode });

  // t98 对 initT108Embed / data-tour / tabs 字面量的源码契约
  const t98Checks = {
    init: /function initT108Embed\(\)/.test(harnessJs),
    embedClass: /classList\.add\('embed'\)/.test(harnessJs),
    tourAtGate: /function tourAtGate\(\)/.test(harnessJs),
    setGate: /setTour\('gate'\)/.test(harnessJs),
    tabsLiteral: /tabs = innerWidth < 600 \? \[\] : \['artifacts', 'evidence', 'gate', 'trace'\]/.test(harnessJs),
    pointerdownCapture: /addEventListener\('pointerdown', onUserTakeover, true\)/.test(harnessJs),
    wbTour: /setTour\('wb-' \+ t\)/.test(harnessJs),
    replayFn: /function replay\(\)/.test(harnessJs)
  };
  ck('RT-S-t98-tour-regex-contracts', Object.values(t98Checks).every(Boolean), t98Checks);

  // A2 摇树：核对打包模块图中没有任何静态 import 绑定仍引用被剔除的导出
  const tmpBuild = mkdtempSync(join(tmpdir(), 't113-a2-check-'));
  try {
    const buildInfo = JSON.parse(execFileSync(process.execPath, [join(root, 'scripts/build_harness.mjs'), '--out', join(tmpBuild, 'bundle.html')], { cwd: root, encoding: 'utf8' }));
    const buildSrc = readRepo('scripts/build_harness.mjs').toString('utf8');
    const blk = (buildSrc.match(/const BROWSER_STRIP_DECLS = \{([\s\S]*?)\n\};/) || [])[1] || '';
    const stripMap = {};
    for (const m of blk.matchAll(/'([^']+)'\s*:\s*\[([^\]]*)\]/g)) {
      stripMap[m[1]] = [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    }
    const badCrossImports = [];
    const unbundledImporters = [];
    const modules = buildInfo.modules || [];
    for (const modId of modules) {
      const f = join(root, modId);
      if (!existsSync(f)) continue;
      const text = readRepo(modId).toString('utf8');
      for (const im of text.matchAll(/import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g)) {
        const target = posix.normalize(posix.join(posix.dirname(modId), im[2]));
        const strippedNames = stripMap[target];
        if (!strippedNames) continue;
        const spec = im[1].replace(/[{}]/g, ' ');
        for (const part of spec.split(',')) {
          const orig = part.trim().split(/\s+as\s+/)[0];
          if (orig && strippedNames.includes(orig)) badCrossImports.push({ importer: modId, owner: target, binding: orig });
        }
      }
    }
    // 记录整个 src 树内引用这些被剔除导出的未打包 Node 模块（供构建脚本守卫缺口评估）
    const srcList = String(git(['ls-files', 'src']) || '').trim().split('\n').filter((x) => x.endsWith('.js'));
    for (const rel of srcList) {
      if (modules.includes(rel)) continue;
      const text = readRepo(rel).toString('utf8');
      for (const im of text.matchAll(/import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g)) {
        const target = posix.normalize(posix.join(posix.dirname(rel), im[2]));
        const strippedNames = stripMap[target];
        if (!strippedNames) continue;
        for (const part of im[1].replace(/[{}]/g, ' ').split(',')) {
          const orig = part.trim().split(/\s+as\s+/)[0];
          if (orig && strippedNames.includes(orig)) unbundledImporters.push({ importer: rel, owner: target, binding: orig });
        }
      }
    }
    const builtText = readFileSync(join(tmpBuild, 'bundle.html'), 'utf8');
    const uniqueGone = ['verifyReplayCheckpoint', 'normalizeEvidenceCollection', 'normalizeEvidenceCard', 'RELEVANCES', 'HASH_ALGORITHM', 'COMPOSER_ROUTE_NOTE'].filter((n) => builtText.includes(n));
    metrics.a2 = { stripMap, moduleCount: modules.length, demoBundled: modules.some((m) => /demo(-inputs)?\.js$/.test(m)), unbundledImporters };
    ck('RT-S-a2-no-bundled-import-of-stripped', badCrossImports.length === 0 && uniqueGone.length === 0, { badCrossImports, uniqueGone, stripMapKeys: Object.keys(stripMap) });
  } finally {
    rmSync(tmpBuild, { recursive: true, force: true });
  }
}

// ---------------- CDP 基础设施 ----------------
class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('CDP 连接失败'))); });
    this.ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id) {
        const p = this.pending.get(m.id); if (!p) return;
        this.pending.delete(m.id); clearTimeout(p.t);
        if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`)); else p.resolve(m.result);
        return;
      }
      for (const fn of (this.handlers.get(m.method) || [])) { try { fn(m.params, m.sessionId); } catch { /* ignore */ } }
    });
  }
  send(method, params = {}, sessionId) {
    const id = this.id++; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId;
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.pending.delete(id); rej(new Error(`${method} 超时`)); }, 30000);
      this.pending.set(id, { resolve: res, reject: rej, t, method }); this.ws.send(JSON.stringify(msg));
    });
  }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

// 在顶层页面或同源 iframe 内读取完整导览/DOM 几何状态（纯函数，序列化注入）
function probeDoc(inIframe) {
  const d = inIframe ? (document.querySelector('iframe') && document.querySelector('iframe').contentDocument) : document;
  if (!d || !d.defaultView) return { err: 'no-doc' };
  const w = d.defaultView;
  const q = (s) => d.querySelector(s), qa = (s) => [...d.querySelectorAll(s)];
  const bar = q('#tgBar'), bcs = bar ? w.getComputedStyle(bar) : null, br = bar ? bar.getBoundingClientRect() : null;
  const ov = (a, b) => (!a || !b ? 0 : Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)));
  const dec = q('.gate-col-decision'), firstAcc = q('#gateCard [data-gate-action="accept"]');
  const barVisible = !!(bar && bcs.display !== 'none' && bcs.visibility !== 'hidden');
  const coveredButtons = [], hitBlockedControls = [];
  let overlapAllGateActions = 0;
  for (const b of qa('[data-gate-action]')) {
    const r = b.getBoundingClientRect();
    overlapAllGateActions = Math.max(overlapAllGateActions, Math.round(ov(br, r)));
  }
  if (barVisible && br) {
    for (const el of qa('button, a[href], input, textarea, select, summary, [role="button"]')) {
      if (bar.contains(el) || el.closest('[hidden]') || el.closest('[inert]')) continue;
      const cs = w.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > w.innerHeight) continue;
      const area = ov(br, r);
      const cx = Math.max(0, Math.min(w.innerWidth - 1, r.left + r.width / 2));
      const cy = Math.max(0, Math.min(w.innerHeight - 1, r.top + r.height / 2));
      const hit = d.elementFromPoint(cx, cy);
      const label = (el.id ? '#' + el.id : '') + (el.getAttribute('data-a') ? '[data-a=' + el.getAttribute('data-a') + ']' : '') + ' ' + String(el.textContent || el.value || '').trim().slice(0, 24);
      if (area > 1) coveredButtons.push({ label, area: Math.round(area) });
      if (hit && bar.contains(hit) && !bar.contains(el)) hitBlockedControls.push(label);
    }
  }
  const visTexts = barVisible ? [...bar.querySelectorAll('div,button')].filter((e) => e.tagName === 'BUTTON' || (e.parentNode === bar && w.getComputedStyle(e).display !== 'none')).map((e) => w.getComputedStyle(e)) : [];
  const wb = q('#workbench'), ctr = q('#center'), fin = q('#finalizeCard'), panel = q('#wbPanel');
  const selTab = q('#wbTabs .wb-tab[aria-selected="true"]');
  const panelIdx = bar ? [...bar.children].slice(0, 6).findIndex((c) => w.getComputedStyle(c).display !== 'none') : -1;
  const active = d.activeElement;
  const topFr = inIframe && document.querySelector('iframe') ? document.querySelector('iframe').getBoundingClientRect() : null;
  return {
    iw: w.innerWidth, ih: w.innerHeight, ready: w.__harnessLazyReady === true,
    mode: !wb ? null : (w.innerWidth <= 1023 ? (wb.classList.contains('open') ? 'drawer' : 'closed') : (w.innerWidth <= 1199 ? (q('.app') && q('.app').classList.contains('wb-closed') ? 'closed' : 'overlay') : (q('.app') && q('.app').classList.contains('wb-closed') ? 'closed' : 'inline'))),
    tour: d.documentElement.getAttribute('data-tour'), hi: d.documentElement.getAttribute('data-hi') || null,
    embedClass: d.documentElement.classList.contains('embed'),
    status: q('#statusChip') ? q('#statusChip').textContent.trim() : null,
    progress: q('#progressText') ? q('#progressText').textContent.trim() : null,
    gate: !!q('#gateCard'), acceptN: qa('#gateCard [data-gate-action="accept"]').length, fin: !!fin,
    panelIdx, panelText: bar && panelIdx >= 0 ? bar.children[panelIdx].textContent.trim() : null,
    barDisp: bcs ? bcs.display : null, barInlineDisp: bar ? bar.style.display : null, barVis: barVisible, barOff: bar ? bar.classList.contains('tgOff') : null,
    barParentTag: bar && bar.parentNode ? (bar.parentNode.id || bar.parentNode.tagName) : null,
    barInBody: !!(bar && bar.parentNode === d.body), barInWb: !!(bar && wb && wb.contains(bar)), barInInert: !!(bar && bar.closest('[inert]')),
    barRect: br ? { top: Math.round(br.top), bottom: Math.round(br.bottom), left: Math.round(br.left), right: Math.round(br.right), w: Math.round(br.width), h: Math.round(br.height) } : null,
    barInIframeViewport: !!(br && br.top >= -1 && br.left >= -1 && br.right <= w.innerWidth + 1 && br.bottom <= w.innerHeight + 1),
    barOuterViewportY: br && topFr ? { top: Math.round(topFr.top + br.top), bottom: Math.round(topFr.top + br.bottom), outerIH: window.innerHeight, outerScrollY: Math.round(window.scrollY) } : null,
    radius: bcs ? bcs.borderRadius : null, minFs: visTexts.length ? Math.min(...visTexts.map((c) => parseFloat(c.fontSize))) : 0, maxFw: visTexts.length ? Math.max(...visTexts.map((c) => parseInt(c.fontWeight, 10))) : 0,
    overlapDec: Math.round(ov(br, dec && dec.getBoundingClientRect())), overlapAcc: Math.round(ov(br, firstAcc && firstAcc.getBoundingClientRect())), overlapAllGateActions,
    coveredButtons: coveredButtons.slice(0, 12), hitBlockedControls: hitBlockedControls.slice(0, 12),
    docOver: Math.max(d.documentElement.scrollWidth, d.body ? d.body.scrollWidth : 0) - w.innerWidth,
    wbOpenCls: wb ? wb.classList.contains('open') : null, wbAria: q('#btnWbToggle') ? q('#btnWbToggle').getAttribute('aria-expanded') : null,
    appWbClosed: q('.app') ? q('.app').classList.contains('wb-closed') : null, centerInert: ctr ? ctr.hasAttribute('inert') : null,
    scrimShow: q('#scrim') ? q('#scrim').classList.contains('show') : null,
    selTab: selTab ? selTab.getAttribute('data-wb-tab') : null, wbPanelH: panel ? Math.round(panel.getBoundingClientRect().height) : 0,
    replayText: (q('#wbPanel .replay-box .lp.ok, #wbPanel .replay-box .lp.bad') || {}).textContent || '',
    stOutline: q('#stages') ? w.getComputedStyle(q('#stages')).outlineWidth + ' ' + w.getComputedStyle(q('#stages')).outlineStyle : null,
    decOutline: dec ? w.getComputedStyle(dec).outlineWidth + ' ' + w.getComputedStyle(dec).outlineStyle : null,
    finOutline: fin ? w.getComputedStyle(fin).outlineWidth + ' ' + w.getComputedStyle(fin).outlineStyle : null,
    wbTabsOutline: q('#wbTabs') ? w.getComputedStyle(q('#wbTabs')).outlineWidth + ' ' + w.getComputedStyle(q('#wbTabs')).outlineStyle : null,
    exportOpen: q('#exportModal') ? !q('#exportModal').hidden : false,
    exportReviewLen: q('#exportReview') ? q('#exportReview').textContent.trim().length : 0,
    dlCounts: ['research-dossier.md', 'run-bundle.json', 'trace.jsonl'].map((n) => qa('#exportModal [data-download="' + n + '"]').length),
    appInert: q('#app') ? q('#app').hasAttribute('inert') : null,
    collabOpen: q('#collabPanel') ? !q('#collabPanel').hidden : false,
    detailOpen: q('#agentDetail') ? !q('#agentDetail').hidden : false,
    detailAriaModal: q('#agentDetail') ? q('#agentDetail').getAttribute('aria-modal') : null,
    btnPauseDisabled: q('#btnPause') ? q('#btnPause').disabled : null,
    btnRunText: q('#btnRun') ? q('#btnRun').textContent.trim() : null,
    activeId: active ? (active.id || active.getAttribute('data-a') || active.tagName) : null,
    activeInBar: !!(active && bar && bar.contains(active)),
    focusVisible: !!(active && active.matches && active.matches(':focus-visible')),
    activeOutline: active ? w.getComputedStyle(active).outlineWidth + ' ' + w.getComputedStyle(active).outlineStyle : null,
    gateNodeSame: w.__rtGateRef ? d.getElementById('gateCard') === w.__rtGateRef : null,
    wbEverOpen: w.__wbEverOpen === true, lpVersion: w.__rtLpVersion || 0,
    storage: (() => { try { return w.localStorage.length + w.sessionStorage.length; } catch { return -1; } })()
  };
}

// 安装状态迁移/工作台打开/回放文本版本观察器（只读监听，不改应用逻辑）
function installObservers(inIframe) {
  const d = inIframe ? (document.querySelector('iframe') && document.querySelector('iframe').contentDocument) : document;
  if (!d || !d.documentElement) return false;
  const w = d.defaultView;
  if (w.__rtObsInstalled) return true;
  w.__rtObsInstalled = true;
  w.__rtTourLog = [];
  w.__wbEverOpen = false;
  w.__rtLpVersion = 0;
  const log = () => w.__rtTourLog.push({ t: Math.round(w.performance.now()), tour: d.documentElement.getAttribute('data-tour'), hi: d.documentElement.getAttribute('data-hi') });
  new w.MutationObserver(log).observe(d.documentElement, { attributes: true, attributeFilter: ['data-tour'] });
  log();
  const wb = d.getElementById('workbench');
  if (wb) {
    const wbNow = () => { const b = d.getElementById('btnWbToggle'); if (wb.classList.contains('open') || (b && b.getAttribute('aria-expanded') === 'true')) w.__wbEverOpen = true; };
    new w.MutationObserver(wbNow).observe(wb, { attributes: true, attributeFilter: ['class'] });
    wbNow();
  }
  const wp = d.getElementById('wbPanel');
  if (wp) new w.MutationObserver(() => { if (wp.querySelector('.replay-box .lp.ok, .replay-box .lp.bad')) w.__rtLpVersion += 1; }).observe(wp, { childList: true, subtree: true, characterData: true });
  return true;
}

let cdp, chrome, sessionId, send, evaluate, base;
const profileDir = mkdtempSync(join(tmpdir(), 't113-rt-chrome-'));
const requests = [], consoleErrors = [], pageErrors = [], logErrors = [], downloads = [];

async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const f = join(shotsDir, `${name}.png`);
  writeFileSync(f, Buffer.from(r.data, 'base64'));
  return f;
}
async function probe(inIframe = false) {
  return evaluate(`(${probeDoc.toString()})(${inIframe ? 'true' : 'false'})`);
}
async function waitFor(expr, timeoutMs = 10000, intervalMs = 90) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { if (await evaluate(`(() => { try { return !!(${expr}); } catch { return false; } })()`)) return true; } catch { /* navigation */ }
    await sleep(intervalMs);
  }
  return false;
}
async function setViewport(w, h) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
}
async function gotoUrl(url, inIframe = false) {
  // T-114 修复观察器安装竞态：同 URL 重入时旧文档也「已就绪」，先打旧文档标记，等新文档真正加载完成再装观察器
  await evaluate(`(() => { try { window.__rtOldDoc = 1; const f = document.querySelector('iframe'); if (f && f.contentWindow) { try { f.contentWindow.__rtOldDoc = 1; } catch (e) {} } } catch (e) {} return 1; })()`).catch(() => {});
  await send('Page.navigate', { url });
  const u = new URL(url);
  const target = u.pathname + u.search;
  const ready = inIframe
    ? `(() => { if (window.__rtOldDoc === 1) return false; const f = document.querySelector('iframe'); if (!f || !f.contentDocument) return false; const d = f.contentDocument; const w = d.defaultView; if (!w || w.__rtOldDoc === 1 || d.readyState !== 'complete' || d.location.href === 'about:blank') return false; return !!d.getElementById('app') && !!d.getElementById('tgBar'); })()`
    : `(() => window.__rtOldDoc !== 1 && document.readyState === 'complete' && (location.pathname + location.search) === ${JSON.stringify(target)})()`;
  await waitFor(ready, 8000, 25);
  for (let i = 0; i < 60; i += 1) {
    const ok = await evaluate(`(${installObservers.toString()})(${inIframe ? 'true' : 'false'})`).catch(() => false);
    if (ok) break;
    await sleep(25);
  }
}
async function scrollToSelector(sel, inIframe = false) {
  await evaluate(`(() => {
    const d = ${inIframe ? `document.querySelector('iframe').contentDocument` : 'document'};
    const w = d.defaultView;
    const el = d.querySelector(${JSON.stringify(sel)});
    if (!el) return false;
    ${inIframe ? `const f = document.querySelector('iframe'); const r = f.getBoundingClientRect(); if (r.top < 40 || r.bottom > innerHeight) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 56), behavior: 'instant' });` : ''}
    return true;
  })()`);
  await sleep(60);
}
async function trustedClick(sel, inIframe = false) {
  await scrollToSelector(sel, inIframe);
  // 所有外层滚动均用 behavior:'instant'（落地页 html{scroll-behavior:smooth} 否则会在按下/松开之间移动 iframe），
  // 且要求连续两次采样坐标与命中稳定后才发可信鼠标事件，避免与 T-93 异步增强渲染竞态。
  const sample = () => evaluate(`(() => {
    const d = ${inIframe ? `document.querySelector('iframe').contentDocument` : 'document'};
    const w = d.defaultView;
    const el = d.querySelector(${JSON.stringify(sel)});
    if (!el) return { err: 'missing' };
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const outX = ${inIframe ? 'document.querySelector(\'iframe\').getBoundingClientRect().left' : '0'} + cx;
    const outY = ${inIframe ? 'document.querySelector(\'iframe\').getBoundingClientRect().top' : '0'} + cy;
    const inFrameView = cy >= 2 && cy <= w.innerHeight - 2 && cx >= 0 && cx <= w.innerWidth && r.width > 1 && r.height > 1;
    const inOuterView = outX >= 1 && outX <= window.innerWidth - 1 && outY >= 1 && outY <= window.innerHeight - 1;
    const hit = d.elementFromPoint(cx, cy);
    const topHit = inFrameView ? document.elementFromPoint(outX, outY) : null;
    const topOk = ${inIframe ? '!!(topHit && topHit.tagName === "IFRAME")' : 'true'};
    const ok = inFrameView && inOuterView && topOk && !!(hit && (el === hit || el.contains(hit)));
    return { ok, x: outX, y: outY, cx, cy, iw: w.innerWidth, ih: w.innerHeight, hitDesc: hit ? (hit.tagName + '#' + hit.id + '.' + String(hit.className || '').slice(0, 30)) : null };
  })()`);
  const settleScroll = () => evaluate(`(() => {
    const d = ${inIframe ? `document.querySelector('iframe').contentDocument` : 'document'};
    const el = d.querySelector(${JSON.stringify(sel)});
    if (!el) return false;
    if (rOutNeeded(el)) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    ${inIframe ? `const fr = document.querySelector('iframe').getBoundingClientRect(); window.scrollTo({ top: Math.max(0, window.scrollY + fr.top - 64), behavior: 'instant' });` : ''}
    function rOutNeeded(node) { const b = node.getBoundingClientRect(), win = node.ownerDocument.defaultView; return b.top < 10 || b.bottom > win.innerHeight - 10; }
    return true;
  })()`);
  let p = null;
  for (let i = 0; i < 6; i += 1) {
    await sleep(160);
    const p1 = await sample();
    await sleep(80);
    const p2 = await sample();
    if (p1.ok && p2.ok && Math.abs(p1.x - p2.x) < 1.5 && Math.abs(p1.y - p2.y) < 1.5) { p = p2; break; }
    p = p2.ok ? p2 : p1;
    await settleScroll();
    await sleep(140);
  }
  if (!p || !p.ok) return { ...(p || {}), clicked: false };
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await sleep(20);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await sleep(80);
  return { ...p, clicked: true };
}
async function key(keyName, code, vk, text) {
  const p = { type: 'keyDown', key: keyName, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
  if (text) p.text = text;
  await send('Input.dispatchKeyEvent', p);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}
const pressEnter = () => key('Enter', 'Enter', 13, '\r');
const pressEsc = () => key('Escape', 'Escape', 27);
const pressTab = () => key('Tab', 'Tab', 9);

async function docListeners(targetExpr) {
  const { result } = await send('Runtime.evaluate', { expression: targetExpr, returnByValue: false });
  const r = await send('DOMDebugger.getEventListeners', { objectId: result.objectId });
  const counts = {};
  for (const l of r.listeners || []) {
    if (!['pointerdown', 'keydown', 'click'].includes(l.type)) continue;
    const k = `${l.type}:${l.useCapture ? 'cap' : 'bub'}`;
    counts[k] = (counts[k] || 0) + 1;
  }
  return counts;
}

// ---------------- 浏览器各段验收 ----------------
async function runNonEmbed() {
  await setViewport(1440, 900);
  for (const path of ['/harness', '/harness?foo=1', '/harness?embed=0']) {
    await send('Page.navigate', { url: base + path });
    await waitFor(`window.__harnessLazyReady === true`, 8000);
    await sleep(2000);
    const p = await probe(false);
    ck(`RT-NE-zero-guide-${path.replace(/[^a-z0-9]/gi, '_')}`, p.embedClass === false && p.tour === null && p.hi === null && p.barDisp === 'none' && p.barInlineDisp === 'none' && p.barInBody && /待运行/.test(p.status || '') && p.storage === 0, { path, status: p.status, tour: p.tour, hi: p.hi, barDisp: p.barDisp, barInlineDisp: p.barInlineDisp, barInBody: p.barInBody, embedClass: p.embedClass, storage: p.storage });
  }
  if (args.baseline && existsSync(args.baseline)) {
    await send('Page.navigate', { url: `${base}/harness` });
    await waitFor(`window.__harnessLazyReady === true`, 8000);
    await sleep(1500);
    const candDoc = await docListeners('document');
    const candWin = await docListeners('window');
    await send('Page.navigate', { url: `${base}/baseline-harness` });
    await waitFor(`window.__harnessLazyReady === true`, 8000);
    await sleep(1500);
    const baseDoc = await docListeners('document');
    const baseWin = await docListeners('window');
    metrics.nonEmbedListeners = { candidate: { doc: candDoc, win: candWin }, baseline: { doc: baseDoc, win: baseWin } };
    const eq = (a, b) => JSON.stringify(Object.keys(a).sort().map((k) => [k, a[k]])) === JSON.stringify(Object.keys(b).sort().map((k) => [k, b[k]]));
    ck('RT-NE-zero-added-listeners-vs-baseline', eq(candDoc, baseDoc) && eq(candWin, baseWin), { candDoc, baseDoc, candWin, baseWin });
  }
}

async function runLanding() {
  const VPS = [[1440, 1000], [1024, 768], [768, 1024], [320, 640]];
  for (const [w, h] of VPS) {
    const tag = `${w}x${h}`;
    metrics.viewports[tag] = { screenshots: [] };
    const M = metrics.viewports[tag];
    const vpShot = async (name) => {
      await evaluate(`(() => { const f = document.querySelector('iframe'); if (!f) return false; const r = f.getBoundingClientRect(); window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 64), behavior: 'instant' }); return true; })()`);
      await sleep(100);
      M.screenshots.push(await shot(`landing-${tag}-${name}`));
    };
    await setViewport(w, h);
    await send('Emulation.setEmulatedMedia', { features: [] });
    await gotoUrl(`${base}/`, true);

    const iw = await evaluate(`document.querySelector('iframe').contentWindow.innerWidth`);
    const ih = await evaluate(`document.querySelector('iframe').contentWindow.innerHeight`);
    M.innerWidth = iw; M.innerHeight = ih;

    // 1/3 运行
    const gotRun = await waitFor(`(() => { const d = document.querySelector('iframe').contentDocument; const b = d.getElementById('tgBar'); return d.documentElement.getAttribute('data-tour') === 'run' && b && getComputedStyle(b).display !== 'none'; })()`, 7000);
    ck(`RT-L-${tag}-auto-run-1of3`, gotRun === true, { gotRun, iw });
    if (gotRun) {
      const p = await probe(true);
      M.run = { status: p.status, barRect: p.barRect, panelText: p.panelText };
      ck(`RT-L-${tag}-run-card-and-geometry`, p.panelIdx === 0 && p.panelText === '1/3 · 6 角色分工与证据' && p.hi === 'r' && p.stOutline.startsWith('2px solid') && p.barDisp === 'flex' && p.docOver <= 0 && p.minFs >= 12 && p.maxFw <= 600 && p.radius === '4px', { panelText: p.panelText, hi: p.hi, stOutline: p.stOutline, minFs: p.minFs, maxFw: p.maxFw, radius: p.radius, docOver: p.docOver });
      await vpShot('01-run-1of3');
    }

    // 2/3 闸门
    const gotGate = await waitFor(`(() => { const d = document.querySelector('iframe').contentDocument; return d.documentElement.getAttribute('data-tour') === 'gate' && !!d.getElementById('gateCard'); })()`, 12000);
    ck(`RT-L-${tag}-auto-gate-2of3`, gotGate === true, { gotGate });
    if (gotGate) {
      await sleep(120);
      const p = await probe(true);
      M.gate = { barRect: p.barRect, overlapDec: p.overlapDec, overlapAllGateActions: p.overlapAllGateActions, coveredButtons: p.coveredButtons };
      ck(`RT-L-${tag}-gate-geometry-no-occlusion`, p.panelIdx === 1 && p.panelText === '2/3 · 人工闸门拍板定稿' && p.hi === 'g' && p.decOutline.startsWith('2px solid') && /等待人工/.test(p.status || '') && p.acceptN === 3 && p.overlapDec === 0 && p.overlapAcc === 0 && p.overlapAllGateActions === 0 && p.hitBlockedControls.length === 0 && p.docOver <= 0 && p.barInIframeViewport, {
        barRect: p.barRect, overlapDec: p.overlapDec, overlapAcc: p.overlapAcc, overlapAllGateActions: p.overlapAllGateActions, hitBlockedControls: p.hitBlockedControls, coveredButtons: p.coveredButtons, docOver: p.docOver
      });
      await vpShot('02-gate-2of3');
      if (w === 1440) {
        // 真实用户在可视主按钮 [data-goto-gate] 屏幕中心点击一次（只滚外层 window，不改 iframe 内 scrollTop）
        const meta = await evaluate(`(() => {
          const f = document.querySelector('iframe'), d = f.contentDocument, w = f.contentWindow;
          const btn = [...d.querySelectorAll('[data-goto-gate]')].find((b) => { const r = b.getBoundingClientRect(); return r.width > 10 && r.height > 10; });
          if (!btn) return null;
          w.addEventListener('click', (e) => { if (!e.isTrusted) return; w.__rtGotoLast = { tag: e.target.tagName, id: e.target.id, dataA: e.target.getAttribute('data-a'), text: (e.target.textContent || '').trim().slice(0, 24) }; if (e.target.closest('[data-goto-gate]')) w.__rtGotoGot = true; }, true);
          w.__rtGotoGot = false; w.__rtGotoLast = null;
          const r = btn.getBoundingClientRect(), fr = f.getBoundingClientRect();
          const wantOuterY = Math.min(window.innerHeight - 60, Math.max(80, fr.top + r.top + r.height / 2));
          window.scrollTo({ top: Math.max(0, window.scrollY + (fr.top + r.top + r.height / 2) - wantOuterY), behavior: 'instant' });
          return true;
        })()`);
        await sleep(150);
        const pt = await evaluate(`(() => { const f = document.querySelector('iframe'), d = f.contentDocument; const btn = [...d.querySelectorAll('[data-goto-gate]')].find((b) => { const r = b.getBoundingClientRect(); return r.width > 10 && r.height > 10; }); const r = btn.getBoundingClientRect(), fr = f.getBoundingClientRect(); const ox = fr.left + r.left + r.width / 2, oy = fr.top + r.top + r.height / 2; const hit = d.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { ox, oy, coveredByBar: !!d.getElementById('tgBar').contains(hit), hitTag: hit ? hit.tagName + '#' + hit.id : null, outerInView: oy > 0 && oy < window.innerHeight }; })()`);
        if (meta && pt && pt.outerInView) {
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.ox, y: pt.oy });
          await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.ox, y: pt.oy, button: 'left', clickCount: 1 });
          await sleep(25);
          await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.ox, y: pt.oy, button: 'left', clickCount: 1 });
          await sleep(250);
        }
        const gotClick = await evaluate(`({ gotoGot: !!document.querySelector('iframe').contentWindow.__rtGotoGot, last: document.querySelector('iframe').contentWindow.__rtGotoLast || null, tour: document.querySelector('iframe').contentDocument.documentElement.getAttribute('data-tour') })`);
        ck('RT-L-1440x1000-goto-gate-cta-click-reaches-cta', !!(meta && pt && pt.outerInView && gotClick.gotoGot), { meta: !!meta, pt, gotClick });
      }
    }

    // 自动工作台轮播（内宽 >=600）或窄屏直接停驻（<600）
    if (iw >= 600) {
      const steps = [['wb-artifacts', 'artifacts', 2, '03-wb-artifacts'], ['wb-evidence', 'evidence', 3, '04-wb-evidence'], ['wb-gate', 'gate', 4, '05-wb-gate'], ['wb-trace', 'trace', 5, '06-wb-trace']];
      for (const [tour, tab, idx, shotName] of steps) {
        const got = await waitFor(`(() => { const d = document.querySelector('iframe').contentDocument; return d.documentElement.getAttribute('data-tour') === '${tour}'; })()`, tour === 'wb-artifacts' ? 8000 : 5000);
        if (tour === 'wb-trace') await waitFor(`(() => { const d = document.querySelector('iframe').contentDocument; const lp = d.querySelector('#wbPanel .replay-box .lp.ok, #wbPanel .replay-box .lp.bad'); return lp && lp.textContent.trim().length > 10; })()`, 3500);
        const p = await probe(true);
        if (tour === 'wb-trace') M.autoReplayText = p.replayText;
        ck(`RT-L-${tag}-auto-${tour}`, got === true && p.tour === tour && p.selTab === tab && p.panelIdx === idx && p.barInWb && !p.barInInert && p.wbAria === 'true' && p.docOver <= 0, { got, tour: p.tour, selTab: p.selTab, panelIdx: p.panelIdx, barInWb: p.barInWb, barInInert: p.barInInert, wbAria: p.wbAria });
        await vpShot(shotName);
      }
      await waitFor(`(() => { const d = document.querySelector('iframe').contentDocument; return d.documentElement.getAttribute('data-tour') === 'idle'; })()`, 7000);
      ck(`RT-L-${tag}-auto-trace-replay-executed`, typeof M.autoReplayText === 'string' && /^回放(一致|不一致|失败)/.test(M.autoReplayText.trim()), { replayText: (M.autoReplayText || '').slice(0, 220), acceptN: (await probe(true)).acceptN });
    } else {
      const inGateBeforeIdle = await probe(true);
      ck(`RT-L-${tag}-narrow-no-auto-workbench`, inGateBeforeIdle.wbEverOpen === false && inGateBeforeIdle.wbAria === 'false', { wbEverOpen: inGateBeforeIdle.wbEverOpen, wbAria: inGateBeforeIdle.wbAria });
      await waitFor(`(() => { const d = document.querySelector('iframe').contentDocument; return d.documentElement.getAttribute('data-tour') === 'idle'; })()`, 9000);
    }

    // 自动终点停驻闸门 + 20s 不重置（DOM 节点身份校验）
    await waitFor(`(() => { const d = document.querySelector('iframe').contentDocument; return !d.getElementById('center').hasAttribute('inert'); })()`, 2000);
    const end1 = await probe(true);
    await evaluate(`(() => { const d = document.querySelector('iframe').contentDocument; d.defaultView.__rtGateRef = d.getElementById('gateCard'); return true; })()`);
    ck(`RT-L-${tag}-auto-end-dwell-gate`, end1.tour === 'idle' && end1.wbOpenCls === false && end1.wbAria === 'false' && end1.centerInert === false && end1.scrimShow === false && end1.barInBody && end1.barDisp === 'flex' && end1.panelIdx === 1 && end1.gate && /等待人工/.test(end1.status || '') && end1.acceptN === 3 && !end1.fin && end1.hitBlockedControls.length === 0, {
      tour: end1.tour, wbOpenCls: end1.wbOpenCls, wbAria: end1.wbAria, centerInert: end1.centerInert, barInBody: end1.barInBody, panelText: end1.panelText, status: end1.status, acceptN: end1.acceptN
    });
    await vpShot('07-end-gate-dwell');

    await sleep(20000);
    const end2 = await probe(true);
    M.endAfter20s = { tour: end2.tour, status: end2.status, gateNodeSame: end2.gateNodeSame, acceptN: end2.acceptN, wbAria: end2.wbAria };
    ck(`RT-L-${tag}-dwell-no-reset-after-20s`, end2.tour === 'idle' && end2.gateNodeSame === true && end2.gate && /等待人工/.test(end2.status || '') && end2.acceptN === 3 && !end2.fin && end2.wbAria === 'false' && end2.centerInert === false && end2.barDisp === 'flex' && end2.panelIdx === 1 && end2.docOver <= 0, {
      tour: end2.tour, gateNodeSame: end2.gateNodeSame, status: end2.status, acceptN: end2.acceptN, wbAria: end2.wbAria, panelText: end2.panelText
    });
    await vpShot('08-end-after-20s');

    // data-tour 迁移顺序核对
    const tourLog = await evaluate(`(() => { const w = document.querySelector('iframe').contentWindow; return (w.__rtTourLog || []).map((x) => x.tour); })()`);
    const expectedSeq = iw >= 600 ? ['run', 'gate', 'wb-artifacts', 'wb-evidence', 'wb-gate', 'wb-trace', 'idle'] : ['run', 'gate', 'idle'];
    let pos = 0;
    for (const t of tourLog) if (t === expectedSeq[pos]) pos += 1;
    ck(`RT-L-${tag}-tour-order-sequence`, pos === expectedSeq.length, { expectedSeq, actualTours: tourLog.filter((v, i, a) => i === 0 || v !== a[i - 1]) });

    // 手动共走全路径：工作台三页 → trace 页 → K=5 触发真实只读回放 → 关工作台回 K=1 闸门
    const manualSteps = [
      ['artifacts', 2, '3/3 · 产物版本留存'],
      ['evidence', 3, '3/3 · 主张证据对应'],
      ['gate', 4, '3/3 · 审稿阻断同步'],
      ['trace', 5, '3/3 · 回放复算只读']
    ];
    let manualOk = true; const manualTrace = [];
    for (const [tab, idx, txt] of manualSteps) {
      const c = await trustedClick('#tgBar [data-a="n"]', true);
      const got = await waitFor(`(() => { const d = document.querySelector('iframe').contentDocument; const b = d.getElementById('tgBar'), s = d.querySelector('#wbTabs .wb-tab[aria-selected="true"]'); return b && s && s.getAttribute('data-wb-tab') === '${tab}' && [...b.children].slice(0,6).some((x,i) => i===${idx} && getComputedStyle(x).display !== 'none'); })()`, 5000);
      const p = await probe(true);
      manualTrace.push({ tab, got, selTab: p.selTab, panelIdx: p.panelIdx, hitOk: c.ok, wbAria: p.wbAria, docOver: p.docOver, barInInert: p.barInInert });
      if (!(c.ok && got && p.selTab === tab && p.panelIdx === idx && p.panelText === txt && p.barInWb && !p.barInInert && p.docOver <= 0 && p.tour === 'idle')) manualOk = false;
      if (tab === 'trace') await vpShot('09-manual-trace');
    }
    ck(`RT-L-${tag}-manual-three-pages-plus-trace`, manualOk, { manualTrace });
    const lpV0 = (await probe(true)).lpVersion;
    const clickNextTrace = await trustedClick('#tgBar [data-a="n"]', true);
    await sleep(1800);
    const pRep = await probe(true);
    ck(`RT-L-${tag}-manual-trace-next-runs-real-replay`, clickNextTrace.ok && pRep.lpVersion > lpV0 && /^回放(一致|不一致|失败)/.test(pRep.replayText.trim()) && pRep.tour === 'idle' && pRep.acceptN === 3 && !pRep.fin, {
      lpBefore: lpV0, lpAfter: pRep.lpVersion, replayText: pRep.replayText.slice(0, 220), status: pRep.status, acceptN: pRep.acceptN
    });
    await vpShot('10-manual-trace-replay');

    const closeClick = await trustedClick('#btnWbClose', true);
    await sleep(400);
    const pBack = await probe(true);
    ck(`RT-L-${tag}-manual-close-returns-gate-k1`, closeClick.ok && pBack.barInBody && pBack.barDisp === 'flex' && pBack.panelIdx === 1 && pBack.wbAria === 'false' && pBack.centerInert === false && pBack.tour === 'idle' && /等待人工/.test(pBack.status || ''), {
      closeClickOk: closeClick.ok, barInBody: pBack.barInBody, panelText: pBack.panelText, wbAria: pBack.wbAria, centerInert: pBack.centerInert, tour: pBack.tour
    });
    await vpShot('11-manual-back-to-gate');
    if (w === 320) {
      // 停在 K=1 闸门（ON=1）时，用户在可视位置点击「什么是审稿阻断？」summary 中心，应展开 details 而非触发导览「下一步」
      await evaluate(`(() => {
        const f = document.querySelector('iframe'), d = f.contentDocument, w = f.contentWindow;
        const sum = [...d.querySelectorAll('summary')].find((s) => (s.textContent || '').includes('什么是审稿阻断'));
        if (!sum) return false;
        const r = sum.getBoundingClientRect(), fr = f.getBoundingClientRect();
        window.scrollTo({ top: Math.max(0, window.scrollY + fr.top + r.top + r.height / 2 - 260), behavior: 'instant' });
        w.addEventListener('click', (e) => { if (e.isTrusted) w.__rtSumClick = { tag: e.target.tagName, dataA: e.target.getAttribute('data-a'), text: (e.target.textContent || '').trim().slice(0, 24) }; }, true);
        w.__rtSumClick = null;
        return true;
      })()`);
      await sleep(200);
      const sBefore = await evaluate(`(() => {
        const f = document.querySelector('iframe'), d = f.contentDocument, w = f.contentWindow;
        const sum = [...d.querySelectorAll('summary')].find((s) => (s.textContent || '').includes('什么是审稿阻断'));
        if (!sum) return null;
        const det = sum.closest('details') || sum.parentElement;
        const r = sum.getBoundingClientRect(), fr = f.getBoundingClientRect();
        const ox = fr.left + r.left + r.width / 2, oy = fr.top + r.top + r.height / 2;
        const hit = d.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { ox, oy, outerInView: oy > 0 && oy < window.innerHeight, hitDesc: hit ? hit.tagName + '[a=' + (hit.getAttribute('data-a') || '') + ']' : null, openBefore: 'open' in det ? det.open : null, panelBefore: [...d.getElementById('tgBar').children].slice(0, 6).findIndex((c) => getComputedStyle(c).display !== 'none'), wbAriaBefore: d.getElementById('btnWbToggle').getAttribute('aria-expanded'), tourBefore: d.documentElement.getAttribute('data-tour') };
      })()`);
      if (sBefore && sBefore.outerInView) {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sBefore.ox, y: sBefore.oy });
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sBefore.ox, y: sBefore.oy, button: 'left', clickCount: 1 });
        await sleep(30);
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sBefore.ox, y: sBefore.oy, button: 'left', clickCount: 1 });
        await sleep(500);
      }
      const sAfter = await evaluate(`(() => { const f = document.querySelector('iframe'), d = f.contentDocument, w = f.contentWindow; const sum = [...d.querySelectorAll('summary')].find((s) => (s.textContent || '').includes('什么是审稿阻断')); if (!sum) return null; const det = sum.closest('details') || sum.parentElement; return { lastClick: w.__rtSumClick, openAfter: 'open' in det ? det.open : null, panelAfter: [...d.getElementById('tgBar').children].slice(0, 6).findIndex((c) => getComputedStyle(c).display !== 'none'), wbAriaAfter: d.getElementById('btnWbToggle').getAttribute('aria-expanded'), tourAfter: d.documentElement.getAttribute('data-tour') }; })()`);
      ck('RT-L-320x640-summary-click-not-hijacked-by-guide-next', !!(sBefore && sAfter && sBefore.outerInView && sAfter.openAfter !== sBefore.openBefore && sAfter.panelAfter === sBefore.panelBefore && sAfter.wbAriaAfter === 'false'), { before: sBefore, after: sAfter });
      await shot('landing-320x640-after-summary-center-click');
    }
  }
}

async function drawerEscCase(label, url, w, h, inIframe) {
  await setViewport(w, h);
  await gotoUrl(url, inIframe);
  const got = await waitFor(`(() => { const d = ${inIframe ? `document.querySelector('iframe').contentDocument` : 'document'}; return d.documentElement.getAttribute('data-tour') === 'wb-artifacts' && d.getElementById('btnWbToggle').getAttribute('aria-expanded') === 'true'; })()`, 20000);
  if (!got) { ck(`RT-D-${label}-reaches-wb-artifacts-open`, false, { got }); return; }
  await pressEsc();
  await sleep(150);
  const s1 = await probe(inIframe);
  await sleep(3200);
  const s2 = await probe(inIframe);
  await sleep(3000);
  const s3 = await probe(inIframe);
  const slim = (s) => ({ tour: s.tour, mode: s.mode, wbAria: s.wbAria, centerInert: s.centerInert, selTab: s.selTab, barDisp: s.barDisp, barInWb: s.barInWb, barInInert: s.barInInert });
  ck(`RT-D-${label}-esc-immediate-idle-and-closed`, s1.tour === 'idle' && s1.wbAria === 'false' && s1.centerInert === false, { t150ms: slim(s1) });
  ck(`RT-D-${label}-esc-no-reopen-6s`, s2.wbAria === 'false' && s3.wbAria === 'false' && s2.tour === 'idle' && s3.tour === 'idle' && s3.selTab === s1.selTab, { t150ms: slim(s1), t3350ms: slim(s2), t6350ms: slim(s3) });
  await shot(`drawer-esc-${label}-after-6s`);
}

async function runDrawerEsc() {
  await drawerEscCase('inner768-drawer', `${base}/harness?embed=1`, 768, 1024, false);
  await drawerEscCase('inner1024-overlay-control', `${base}/harness?embed=1`, 1024, 768, false);
  await drawerEscCase('landing768-iframe-drawer', `${base}/`, 768, 1024, true);

  // 手动在 K=1 闸门打开工作台：paint() 把 K=1 导览条留在 body（z-index:70）而抽屉 z-index:60、#center inert
  metrics.stacking = {};
  for (const [w, h] of [[768, 1024], [1024, 768]]) {
    await setViewport(w, h);
    await gotoUrl(`${base}/harness?embed=1`, false);
    await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate'`, 12000);
    const tc = await trustedClick('#btnWbToggle', false);
    await sleep(350);
    const s = await evaluate(`(() => {
      const d = document, w = d.defaultView;
      const bar = d.getElementById('tgBar'), wb = d.getElementById('workbench'), tabs = d.getElementById('wbTabs'), scrim = d.getElementById('scrim');
      const br = bar.getBoundingClientRect(), wr = wb.getBoundingClientRect(), tr = tabs ? tabs.getBoundingClientRect() : null;
      const area = (a, b) => (!a || !b) ? 0 : Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const blocked = [];
      for (const el of wb.querySelectorAll('button, a[href], input, [tabindex="0"]')) {
        if (bar.contains(el)) continue;
        const cs = w.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const hit = d.elementFromPoint(cx, cy);
        if (hit && bar.contains(hit)) blocked.push((el.id || el.getAttribute('data-wb-tab') || el.textContent.trim().slice(0, 16)));
      }
      const ox = Math.max(br.left, wr.left) + Math.max(0, Math.min(br.right, wr.right) - Math.max(br.left, wr.left)) / 2;
      const oy = Math.max(br.top, wr.top) + Math.max(0, Math.min(br.bottom, wr.bottom) - Math.max(br.top, wr.top)) / 2;
      const ovArea = area(br, wr);
      const topInOverlap = ovArea > 0 ? (d.elementFromPoint(ox, oy) || {}).id || (d.elementFromPoint(ox, oy) || {}).tagName : null;
      const topInsideBar = ovArea > 0 && !!bar.contains(d.elementFromPoint(ox, oy));
      return {
        iw: w.innerWidth, wbOpenCls: wb.classList.contains('open'), wbAria: d.getElementById('btnWbToggle').getAttribute('aria-expanded'),
        centerInert: d.getElementById('center').hasAttribute('inert'), barInBody: bar.parentNode === d.body, barInInert: !!bar.closest('[inert]'),
        barZ: w.getComputedStyle(bar).zIndex, wbZ: w.getComputedStyle(wb).zIndex, scrimZ: scrim ? w.getComputedStyle(scrim).zIndex : null,
        tour: d.documentElement.getAttribute('data-tour'), panelIdx: [...bar.children].slice(0,6).findIndex((c) => w.getComputedStyle(c).display !== 'none'),
        overlapWbArea: Math.round(ovArea), overlapWbTabsArea: Math.round(area(br, tr)), topInOverlap, topInsideBar, blockedWbControls: blocked,
        barRect: { left: Math.round(br.left), right: Math.round(br.right), top: Math.round(br.top), bottom: Math.round(br.bottom) },
        wbRect: { left: Math.round(wr.left), right: Math.round(wr.right), top: Math.round(wr.top), bottom: Math.round(wr.bottom) }
      };
    })()`);
    metrics.stacking[`inner${w}`] = s;
    await shot(`stacking-manual-wb-open-${w}`);
    ck(`RT-ST-${w}-manual-wb-open-does-not-block-wb-controls`, s.wbAria === 'true' && tc.ok && s.blockedWbControls.length === 0, s);
    ck(`RT-ST-${w}-manual-wb-open-bar-not-over-workbench`, s.wbAria === 'true' && s.overlapWbArea === 0, s);
  }
}

async function runKbd() {
  // 1) 键盘 Enter 激活 #btnStep：预期接管停自动（与基线对照）
  const kbdStepCase = async (url, isBase) => {
    await setViewport(1440, 900);
    await gotoUrl(url, false);
    const got = await waitFor(`document.documentElement.getAttribute('data-tour') === 'run'`, 8000);
    await evaluate(`(() => { const b = document.getElementById('btnStep'); b.focus(); return { disabled: b.disabled, tabIndex: b.tabIndex }; })()`);
    await pressEnter();
    await sleep(120);
    const p1 = await probe(false);
    await sleep(2600);
    const p2 = await probe(false);
    return { got, focus: await evaluate(`document.activeElement.id`), after120ms: { tour: p1.tour, status: p1.status, progress: p1.progress }, after2720ms: { tour: p2.tour, status: p2.status, progress: p2.progress } };
  };
  const candStep = await kbdStepCase(`${base}/harness?embed=1`, false);
  metrics.baselines.candKbdStep = candStep;
  ck('RT-K-kbd-enter-btn-step-stops-tour', candStep.after120ms.tour === 'idle' && candStep.after2720ms.tour === 'idle', candStep);
  if (args.baseline && existsSync(args.baseline)) {
    const baseStep = await kbdStepCase(`${base}/baseline-harness?embed=1`, true);
    metrics.baselines.baseKbdStep = baseStep;
    ck('RT-K-baseline-kbd-step-control-stops', baseStep.after120ms.tour === 'idle', baseStep);
  }

  // 2) 键盘 Enter 激活 #btnRun（暂停态显示继续）：预期接管停自动、不出现导览 iv 与 app runTimer 双驱动
  await gotoUrl(`${base}/harness?embed=1`, false);
  await waitFor(`document.documentElement.getAttribute('data-tour') === 'run'`, 8000);
  await evaluate(`document.getElementById('btnRun').focus()`);
  const beforeRun = await probe(false);
  await pressEnter();
  await sleep(180);
  const r1 = await probe(false);
  await sleep(2400);
  const r2 = await probe(false);
  const runRes = { btnRunBefore: beforeRun.btnRunText, statusBefore: beforeRun.status, after180ms: { tour: r1.tour, status: r1.status, progress: r1.progress }, after2580ms: { tour: r2.tour, status: r2.status, progress: r2.progress } };
  metrics.kbdRunEnter = runRes;
  ck('RT-K-kbd-enter-btn-run-takes-over-no-dual-timer', r1.tour === 'idle' && r2.tour === 'idle', runRes);

  // 3) 导览自身键盘可达：Tab 不杀导览、:focus-visible、Enter 推进
  await gotoUrl(`${base}/harness?embed=1`, false);
  await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate'`, 12000);
  let reached = null;
  for (let i = 0; i < 80; i += 1) {
    await pressTab();
    reached = await evaluate(`(() => { const a = document.activeElement, b = document.getElementById('tgBar'); return { inBar: b.contains(a), a: a.getAttribute('data-a'), tour: document.documentElement.getAttribute('data-tour') }; })()`);
    if (reached.inBar) break;
  }
  const tabCountInBar = reached && reached.inBar;
  for (let i = 0; i < 6; i += 1) {
    const onNext = await evaluate(`document.activeElement && document.activeElement.getAttribute('data-a') === 'n'`);
    if (onNext) break;
    await pressTab();
  }
  const pFocus = await probe(false);
  await pressEnter();
  await waitFor(`(() => { const s = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]'); return s && s.getAttribute('data-wb-tab') === 'artifacts' && document.getElementById('tgBar').parentNode === document.getElementById('workbench'); })()`, 5000);
  const pAfter = await probe(false);
  ck('RT-K-guide-tab-focus-visible-enter', tabCountInBar && pFocus.tour === 'gate' && pFocus.activeInBar && pFocus.activeId === 'n' && pFocus.focusVisible === true && pAfter.selTab === 'artifacts' && pAfter.tour === 'idle' && pAfter.panelIdx === 2, {
    tabReached: reached, focusProbe: { activeId: pFocus.activeId, focusVisible: pFocus.focusVisible, activeOutline: pFocus.activeOutline, tour: pFocus.tour }, afterEnter: { selTab: pAfter.selTab, tour: pAfter.tour, panelText: pAfter.panelText }
  });
}

async function runEsc() {
  await setViewport(1440, 900);
  // 1) 焦点在导览外按 Esc：跳过导览、不动用户焦点、3s 不复活
  await gotoUrl(`${base}/harness?embed=1`, false);
  await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate'`, 12000);
  await evaluate(`(() => { window.__rtResetClicks = 0; document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('#btnReset')) window.__rtResetClicks += 1; }, true); const s = document.getElementById('btnSummaryToggle') || document.getElementById('btnRun'); s.focus(); return true; })()`);
  const before = await probe(false);
  await pressEsc();
  await sleep(150);
  const after = await probe(false);
  await sleep(3000);
  const later = await probe(false);
  ck('RT-E-esc-outside-focus-skips-without-focus-steal', after.barOff === true && after.barDisp === 'none' && after.tour === 'idle' && after.hi === null && after.activeInBar === false && later.barDisp === 'none', {
    activeBefore: before.activeId, activeAfter: after.activeId, statusBefore: before.status, statusAfter: after.status, btnPauseDisabled: after.btnPauseDisabled, barDispLater: later.barDisp
  });
  // 跳过之后点真实 #btnReset 能恢复导览且只触发一次 reset 点击事件
  const resetClick = await trustedClick('#btnReset', false);
  await sleep(900);
  const revived = await probe(false);
  const resetClicks = await evaluate(`window.__rtResetClicks`);
  ck('RT-E-real-btn-reset-after-skip-single-reset-revives', resetClick.ok && resetClicks === 1 && ['run', 'replay'].includes(revived.tour) && revived.barDisp === 'flex' && revived.barOff === false && revived.panelIdx === 0, { resetClicks, tour: revived.tour, barDisp: revived.barDisp, panelText: revived.panelText });

  // 2) 焦点在导览内按 Esc：跳过并回焦非 inert 的 #btnWbToggle
  await gotoUrl(`${base}/harness?embed=1`, false);
  await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate'`, 12000);
  await evaluate(`document.querySelector('#tgBar [data-a="n"]').focus()`);
  await pressEsc();
  await sleep(150);
  const insideEsc = await probe(false);
  ck('RT-E-esc-inside-focus-returns-wb-toggle', insideEsc.barOff === true && insideEsc.barDisp === 'none' && insideEsc.tour === 'idle' && insideEsc.activeId === 'btnWbToggle' && insideEsc.centerInert === false, { activeId: insideEsc.activeId, barDisp: insideEsc.barDisp, centerInert: insideEsc.centerInert });

  // 3) 导览「重播」按钮：真实重置一次并回到 run → gate
  await gotoUrl(`${base}/harness?embed=1`, false);
  await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate'`, 12000);
  await evaluate(`(() => { window.__rtResetClicks = 0; document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('#btnReset')) window.__rtResetClicks += 1; }, true); return true; })()`);
  const rc = await trustedClick('#tgBar [data-a="r"]', false);
  await sleep(120);
  const rp0 = await probe(false);
  await sleep(900);
  const rp1 = await probe(false);
  const gateAgain = await waitFor(`/等待人工/.test((document.getElementById('statusChip')||{}).textContent || '') && !!document.getElementById('gateCard')`, 12000);
  const rpEnd = await probe(false);
  const resetClicks2 = await evaluate(`window.__rtResetClicks`);
  ck('RT-E-guide-replay-button-resets-once-and-reruns', rc.ok && resetClicks2 === 1 && ['replay', 'run'].includes(rp0.tour) && rp1.tour === 'run' && rp1.panelIdx === 0 && gateAgain && rpEnd.acceptN === 3, {
    resetClicks: resetClicks2, t120msTour: rp0.tour, t1020ms: { tour: rp1.tour, panelIdx: rp1.panelIdx }, gateAgain, finalStatus: rpEnd.status
  });

  // 4) 闸门内真实可见 [data-gate-action]（rewrite）点击接管：5s 不自动弹工作台（#btnSummaryToggle 在 >=600 内宽 CSS display:none，不作探针）
  await gotoUrl(`${base}/harness?embed=1`, false);
  await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate'`, 12000);
  const sc = await trustedClick('#gateCard [data-gate-action="rewrite"]', false);
  await sleep(150);
  const t0 = await probe(false);
  await sleep(5000);
  const t1 = await probe(false);
  ck('RT-E-gate-rewrite-takeover-no-autowb-5s', sc.ok && t0.tour === 'idle' && t1.tour === 'idle' && t1.wbAria === 'false' && t1.panelIdx === 1, { clickOk: sc.ok, hitDesc: sc.hitDesc, t150ms: t0.tour, t5s: { tour: t1.tour, wbAria: t1.wbAria, panelText: t1.panelText, status: t1.status } });
}

async function humanAcceptAllToReady() {
  const statuses = [];
  for (let i = 0; i < 3; i += 1) {
    const c = await trustedClick('#gateCard [data-gate-action="accept"]', false);
    if (!c.ok) return { ok: false, reason: 'accept-click-missed', i, c };
    await sleep(420);
    const p = await probe(false);
    statuses.push({ status: p.status, acceptN: p.acceptN });
  }
  await waitFor(`!!document.getElementById('finalizeCard') && /可定稿/.test((document.getElementById('statusChip')||{}).textContent || '')`, 5000);
  const p = await probe(false);
  return { ok: p.fin && /可定稿/.test(p.status || '') && p.hi === 'x', statuses, final: { status: p.status, fin: p.fin, hi: p.hi, finOutline: p.finOutline } };
}

async function guideAXButtonCount() {
  const { root: docRoot } = await send('DOM.getDocument', { depth: 0 });
  let count = 0;
  for (const a of ['s', 'r', 'c', 'n']) {
    const { nodeId } = await send('DOM.querySelector', { nodeId: docRoot.nodeId, selector: `#tgBar [data-a="${a}"]` });
    if (!nodeId) continue;
    const r = await send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
    for (const n of r.nodes || []) {
      if (!n.ignored && n.role && n.role.value === 'button') count += 1;
    }
  }
  return count;
}

async function runModal() {
  await setViewport(1440, 900);
  // A. 完整人工拍板 → 导出 → 按钮关闭恢复导览 → trace 只读回放（不下载任何文件）
  await gotoUrl(`${base}/harness?embed=1`, false);
  await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate'`, 12000);
  const acc = await humanAcceptAllToReady();
  ck('RT-M-human-3-accept-to-ready-hi-x', acc.ok && acc.final.finOutline.startsWith('2px solid'), acc);
  const openExp = await trustedClick('#tgBar [data-a="n"]', false);
  const expGot = await waitFor(`document.getElementById('exportModal') && !document.getElementById('exportModal').hidden`, 6000);
  await sleep(200);
  const e1 = await probe(false);
  const axInExport = await guideAXButtonCount();
  ck('RT-M-export-modal-mutex-no-auto-download', openExp.ok && expGot && e1.exportOpen && e1.barDisp === 'none' && axInExport === 0 && e1.exportReviewLen > 20 && e1.dlCounts.every((n) => n >= 1) && e1.appInert === true && /已完成/.test(e1.status || ''), {
    clickOk: openExp.ok, exportOpen: e1.exportOpen, barDisp: e1.barDisp, guideAXButtons: axInExport, dlCounts: e1.dlCounts, appInert: e1.appInert, status: e1.status, downloads: downloads.length
  });
  await shot('modal-export-open-guide-hidden');
  const closeBtn = await trustedClick('#btnCloseModal', false);
  await sleep(250);
  const e2 = await probe(false);
  ck('RT-M-export-close-button-restores-guide', closeBtn.ok && !e2.exportOpen && e2.barDisp !== 'none' && e2.barOff === false && e2.appInert === false, { barDisp: e2.barDisp, barOff: e2.barOff, status: e2.status, appInert: e2.appInert });
  await trustedClick('#tgBar [data-a="n"]', false);
  await sleep(300);
  const e3 = await probe(false);
  const lpV0 = e3.lpVersion;
  await trustedClick('#tgBar [data-a="n"]', false);
  await sleep(1800);
  const e4 = await probe(false);
  ck('RT-M-post-export-trace-readonly-replay-loop', e3.selTab === 'trace' && e3.panelIdx === 5 && e4.lpVersion > lpV0 && /回放/.test(e4.replayText) && e4.replayText.length > 20 && /已完成/.test(e4.status || '') && downloads.length === 0, {
    step1: { selTab: e3.selTab, panelText: e3.panelText }, replay: e4.replayText.slice(0, 220), lpDelta: e4.lpVersion - lpV0, status: e4.status, downloads: downloads.length
  });
  await shot('modal-post-export-replay-result');

  // B. 同一导出弹窗按 Esc 关闭：应只关弹窗并恢复导览，不应连带永久跳过导览
  await gotoUrl(`${base}/harness?embed=1`, false);
  await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate'`, 12000);
  const accB = await humanAcceptAllToReady();
  if (!accB.ok) {
    ck('RT-M-export-esc-closes-modal-keeps-guide', false, { reason: 'precondition-accept-failed', accB });
  } else {
    await trustedClick('#tgBar [data-a="n"]', false);
    await waitFor(`document.getElementById('exportModal') && !document.getElementById('exportModal').hidden`, 6000);
    await pressEsc();
    await sleep(200);
    const m1 = await probe(false);
    await sleep(2000);
    const m2 = await probe(false);
    ck('RT-M-export-esc-closes-modal-keeps-guide', m1.exportOpen === false && m1.barDisp !== 'none' && m1.barOff === false && m2.barDisp !== 'none', {
      after200ms: { exportOpen: m1.exportOpen, barDisp: m1.barDisp, barOff: m1.barOff, tour: m1.tour, status: m1.status, activeId: m1.activeId },
      after2200ms: { barDisp: m2.barDisp, barOff: m2.barOff, tour: m2.tour }
    });
  }

  // C. :has() 覆盖边界：#agentDetail（aria-modal=true，不在 :has() 选择器内）的可见性/inert/AX 隔离
  await gotoUrl(`${base}/harness?embed=1`, false);
  await waitFor(`document.documentElement.getAttribute('data-tour') === 'gate'`, 12000);
  await setViewport(1024, 768);
  await sleep(200);
  const detClick = await trustedClick('#agentList [data-agent-open="scout"]', false);
  await waitFor(`(() => { const p = document.getElementById('agentDetail'); return p && !p.hidden && p.getAttribute('aria-modal') === 'true'; })()`, 5000);
  await sleep(150);
  const d1 = await probe(false);
  const axInDetail = await guideAXButtonCount();
  ck('RT-M-agent-detail-modal-guide-hidden-or-inert', d1.detailOpen && d1.detailAriaModal === 'true' && (d1.barDisp === 'none' || d1.barInInert === true), {
    clickOk: detClick.ok, detailOpen: d1.detailOpen, detailAriaModal: d1.detailAriaModal, barDisp: d1.barDisp, barParentTag: d1.barParentTag, barInInert: d1.barInInert, appInert: d1.appInert
  });
  ck('RT-M-agent-detail-modal-guide-absent-from-ax', axInDetail === 0, { guideAXButtons: axInDetail, barDisp: d1.barDisp, barInInert: d1.barInInert });
  await shot('modal-agent-detail-guide-ax-exposure');
  // 对照：detail 弹窗 Esc 只关弹窗，不误杀导览
  await pressEsc();
  await sleep(250);
  const d2 = await probe(false);
  ck('RT-M-agent-detail-esc-closes-only-detail', d2.detailOpen === false && d2.appInert === false && d2.barDisp !== 'none' && d2.barOff === false, { detailOpen: d2.detailOpen, appInert: d2.appInert, barDisp: d2.barDisp, barOff: d2.barOff });
}

async function runRm() {
  // 1) 独立 ?embed=1 页面
  await setViewport(1024, 768);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await gotoUrl(`${base}/harness?embed=1`, false);
  await waitFor(`window.__harnessLazyReady === true && document.documentElement.getAttribute('data-tour') === 'idle' && getComputedStyle(document.getElementById('tgBar')).display !== 'none'`, 6000);
  await sleep(3000);
  const r0 = await probe(false);
  ck('RT-RM-standalone-no-auto-run-3s', /待运行/.test(r0.status || '') && !r0.gate && r0.tour === 'idle' && r0.panelIdx === 0 && r0.hi === 'r' && r0.barDisp === 'flex', { status: r0.status, tour: r0.tour, panelText: r0.panelText, hi: r0.hi });
  await shot('rm-1024-static-k0');
  await trustedClick('#tgBar [data-a="n"]', false);
  await waitFor(`!!document.getElementById('gateCard') && /等待人工/.test((document.getElementById('statusChip')||{}).textContent || '')`, 5000);
  await sleep(3000);
  const r1 = await probe(false);
  ck('RT-RM-standalone-next-real-gate-still-3s', r1.gate && /等待人工/.test(r1.status || '') && r1.tour === 'idle' && r1.panelIdx === 1 && r1.wbAria === 'false' && r1.acceptN === 3, { status: r1.status, tour: r1.tour, panelText: r1.panelText, wbAria: r1.wbAria });
  await shot('rm-1024-after-next-k1-gate');

  // 2) 落地页 iframe（继承外层 reduce 仿真）
  await setViewport(1024, 768);
  await gotoUrl(`${base}/`, true);
  await sleep(3200);
  const rl = await probe(true);
  ck('RT-RM-landing-iframe-no-auto-run-3s', /待运行/.test(rl.status || '') && !rl.gate && rl.tour === 'idle' && rl.panelIdx === 0 && rl.barDisp === 'flex', { status: rl.status, tour: rl.tour, panelText: rl.panelText, barDisp: rl.barDisp });
  await send('Emulation.setEmulatedMedia', { features: [] });
}

async function main() {
  if (want('static')) await runStatic();

  const siteHtml = readRepo('site/index.html');
  const harnessHtml = readRepo('release/study-agent-harness.html');
  const baselineBuf = args.baseline && existsSync(args.baseline) ? readFileSync(args.baseline) : null;
  const server = createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const sendHtml = (buf) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(buf); };
    if (u.pathname === '/' || u.pathname === '/index.html') return sendHtml(siteHtml);
    if (u.pathname === '/harness' || u.pathname === '/study-agent-harness.html') return sendHtml(harnessHtml);
    if (u.pathname === '/baseline-harness' && baselineBuf) return sendHtml(baselineBuf);
    if (u.pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('not found');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;

  const dlDir = join(profileDir, 'downloads');
  mkdirSync(dlDir, { recursive: true });
  try {
    // 不加 --hide-scrollbars：真实桌面 Chrome 滚动条占 15px，落地页 320 外层 iframe innerWidth=271（隐藏滚动条时误为 286）
    chrome = spawn(findBrowser(), ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-features=Translate,MediaRouter,OptimizationHints', '--mute-audio', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    const portFile = join(profileDir, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(portFile)) { if (Date.now() - t0 > 20000) throw new Error('Chrome 启动超时'); await sleep(50); }
    const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${Number(port)}${wsPath}`);
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    send = (m, p = {}) => cdp.send(m, p, sessionId);
    evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed');
      return r.result?.value;
    };
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Log.enable');
    await send('DOM.enable'); await send('Debugger.enable'); await send('Accessibility.enable');
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: dlDir, eventsEnabled: true });
    cdp.on('Browser.downloadWillBegin', (p) => downloads.push(p.suggestedFilename || 'unnamed'));
    cdp.on('Page.downloadWillBegin', (p) => downloads.push(p.suggestedFilename || 'unnamed'));
    cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) requests.push(p.request.url); });
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300)); });
    cdp.on('Runtime.exceptionThrown', (p) => { const d = p.exceptionDetails || {}; pageErrors.push(String(d.exception?.description || d.text || 'exception').slice(0, 300)); });
    cdp.on('Log.entryAdded', (p) => { if (p.entry && p.entry.level === 'error') logErrors.push(String(p.entry.text || '').slice(0, 300)); });

    if (want('nonembed')) await runNonEmbed();
    if (want('landing')) await runLanding();
    if (want('drawer')) await runDrawerEsc();
    if (want('kbd')) await runKbd();
    if (want('esc')) await runEsc();
    if (want('modal')) await runModal();
    if (want('rm')) await runRm();

    const external = requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('about:') && !u.startsWith('blob:'));
    ck('RT-G-zero-external-requests', external.length === 0, { external: external.slice(0, 10), totalRequests: requests.length });
    ck('RT-G-zero-console-page-errors', consoleErrors.length === 0 && pageErrors.length === 0, { consoleErrors: consoleErrors.slice(0, 10), pageErrors: pageErrors.slice(0, 10), logErrors: logErrors.slice(0, 10) });
    ck('RT-G-zero-download-events', downloads.length === 0, { downloads });
  } catch (err) {
    ck('RT-fatal-script-exception', false, { error: String(err && err.stack ? err.stack : err) });
  } finally {
    try { if (cdp) cdp.close(); } catch { /* ignore */ }
    try { if (chrome) chrome.kill('SIGKILL'); } catch { /* ignore */ }
    await sleep(150);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
    try { server.close(); } catch { /* ignore */ }
  }

  const failed = checks.filter((c) => !c.ok);
  const report = {
    task: 'T-113 独立红队验收',
    ok: failed.length === 0,
    startedSections: [...selected],
    total: checks.length,
    passed: checks.length - failed.length,
    failedCount: failed.length,
    failedIds: failed.map((c) => c.id),
    metrics,
    checks
  };
  writeFileSync(join(outDir, 't113-guide-review-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, passed: report.passed, total: report.total, failedIds: report.failedIds, report: join(outDir, 't113-guide-review-report.json'), screenshots: join(shotsDir) }, null, 2));
  process.exitCode = report.ok ? 0 : 1;
}

await main();
