// T-108 落地页实机内嵌 Harness 验收（只读本地文件；本地 HTTP 服务 + 真实 Chrome/CDP；不访问真实外网）。
// 覆盖：同源 iframe 加载 /harness?embed=1、落地页自身零脚本零外链、Harness 自动单步运行至人工闸门、
//       人工在 iframe 内接受 3 条阻断项到可定稿、重置演示后自动重演、0 console/page 错误、320 无溢出。
// 用法：node tests/redteam/t108-embed.mjs [--report path]（支持 CHROME_BIN）
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
let reportPath = join(root, 'private/t108/embed-report.json');
for (let i = 2; i < process.argv.length; i += 1) if (process.argv[i] === '--report') reportPath = resolve(process.argv[++i]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function findBrowser() {
  const cands = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].filter(Boolean);
  for (const p of cands) if (existsSync(p)) return p;
  throw new Error('未找到 Chrome/Chromium（可用 CHROME_BIN 指定）');
}
class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() { await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('CDP 连接失败'))); }); this.ws.addEventListener('message', (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.id) { const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); clearTimeout(p.t); if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`)); else p.resolve(m.result); return; } for (const fn of (this.handlers.get(m.method) || [])) { try { fn(m.params); } catch { /* ignore */ } } }); }
  send(method, params = {}, sessionId) { const id = this.id++; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId; return new Promise((resolve, reject) => { const t = setTimeout(() => { this.pending.delete(id); reject(new Error(method + ' 超时')); }, 30000); this.pending.set(id, { resolve, reject, t }); this.ws.send(JSON.stringify(msg)); }); }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

const siteHtml = readFileSync(join(root, 'site/index.html'));
const harnessHtml = readFileSync(join(root, 'release/study-agent-harness.html'));
const server = createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  const send = (buf) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(buf); };
  if (u.pathname === '/harness' || u.pathname === '/study-agent-harness.html') return send(harnessHtml);
  if (u.pathname === '/' || u.pathname === '/index.html') return send(siteHtml);
  res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const checks = [];
const add = (id, severity, name, passed, detail) => checks.push({ id, severity, name, passed: !!passed, detail });
let cdp; let chrome; const profileDir = mkdtempSync(join(tmpdir(), 't108-chrome-'));
try {
  chrome = spawn(findBrowser(), ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-features=Translate,MediaRouter,OptimizationHints', '--mute-audio', '--hide-scrollbars', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const portFile = join(profileDir, 'DevToolsActivePort'); const t0 = Date.now();
  while (!existsSync(portFile)) { if (Date.now() - t0 > 20000) throw new Error('浏览器启动超时'); await sleep(50); }
  const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
  cdp = new CDP(`ws://127.0.0.1:${Number(port)}${wsPath}`); await cdp.open();
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  const send = (m, p = {}) => cdp.send(m, p, sessionId);
  const evaluate = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed'); return r.result?.value; };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  const requests = []; const consoleErrors = []; const pageErrors = [];
  cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) requests.push(p.request.url); });
  cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 200)); });
  cdp.on('Runtime.exceptionThrown', (p) => { const d = p.exceptionDetails || {}; pageErrors.push(String(d.exception?.description || d.text || 'exception').slice(0, 200)); });
  const state = () => evaluate(`(() => { const f = document.querySelector('iframe'); if (!f || !f.contentDocument) return { err: 'no iframe doc' }; const d = f.contentDocument; const w = f.contentWindow; const txt = (s) => { const e = d.querySelector(s); return e ? e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 80) : null; }; const box = (s) => { const e = d.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { y: Math.round(r.y), h: Math.round(r.height), bottom: Math.round(r.bottom) }; }; const stream = box('#stream'); const gateBox = box('#gateCard'); const gateVisibleH = stream && gateBox ? Math.max(0, Math.round(Math.min(gateBox.bottom, stream.bottom) - Math.max(gateBox.y, stream.y))) : 0; const bs = d.getElementById('blockerSummary'); const bsList = d.querySelector('.blocker-summary .bs-list'); const board = d.querySelector('.gate-board'); const firstCol = board && board.firstElementChild ? String(board.firstElementChild.className || '') : ''; const decEl = d.querySelector('.gate-board > .gate-col-decision'); const claimEl = d.querySelector('.gate-board > .gate-col-claim'); const decisionFirst = Boolean(decEl && claimEl && decEl.getBoundingClientRect().y < claimEl.getBoundingClientRect().y - 2); return { embedClass: d.documentElement.classList.contains('embed'), ready: w.__harnessLazyReady === true, status: txt('#statusChip'), stageNow: txt('#stageNow'), progress: txt('#progressText'), gate: !!d.getElementById('gateCard'), blockerSummary: !!bs, acceptBtns: d.querySelectorAll('[data-gate-action="accept"]').length, openFindings: d.querySelectorAll('.review-row.blocker').length, finalize: !!d.getElementById('finalizeCard'), exportBtn: !!d.querySelector('[data-export]'), iframeDocW: d.documentElement.scrollWidth - w.innerWidth, iframeDocH: d.documentElement.scrollHeight - w.innerHeight, layout: { vh: w.innerHeight, topbarH: (box('.topbar') || {}).h || 0, alertH: (box('.alert-slot') || {}).h || 0, streamH: stream ? stream.h : 0, summaryH: bs ? Math.round(bs.getBoundingClientRect().height) : 0, summaryCls: bs ? bs.className : '', bsListDisp: bsList ? w.getComputedStyle(bsList).display : '', gateVisibleH, composerH: (box('#composer') || {}).h || 0, toastDisp: d.getElementById('toast') ? w.getComputedStyle(d.getElementById('toast')).display : 'none', firstCol, decisionFirst, gfbDisp: d.querySelector('.gate-fixed-bar') ? w.getComputedStyle(d.querySelector('.gate-fixed-bar')).display : 'none' } }; })()`);
  const landing = () => evaluate(`(() => { const f = document.querySelector('iframe'); const r = f ? f.getBoundingClientRect() : null; return { scripts: document.querySelectorAll('script').length, imgs: document.querySelectorAll('img').length, iframes: document.querySelectorAll('iframe').length, iframeSrc: f ? f.getAttribute('src') : null, iframeTitle: f ? (f.getAttribute('title') || '') : '', iframeH: r ? Math.round(r.height) : 0, iframeW: r ? Math.round(r.width) : 0, overflowDoc: document.documentElement.scrollWidth - innerWidth, overflowBody: document.body.scrollWidth - innerWidth, storage: [localStorage.length, sessionStorage.length] }; })()`);

  // 1440 桌面
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: base + '/' });
  await sleep(800);
  const l1 = await landing();
  let s1 = await state();
  const tRun = Date.now();
  while (Date.now() - tRun < 3500 && !(s1.embedClass === true && s1.ready === true && /已暂停 · 阶段 [1-6]\/7/.test(s1.status || ''))) { await sleep(150); s1 = await state(); }
  add('embed-iframe-loads', 'P1', '落地页 1 个同源 /harness?embed=1 iframe（带 title）且 Harness 惰性块就绪、html.embed 生效', l1.iframes === 1 && l1.iframeSrc === '/harness?embed=1' && l1.iframeTitle.length >= 8 && l1.scripts === 0 && l1.imgs === 0 && s1.embedClass === true && s1.ready === true, { landing: l1, state: s1 });
  add('embed-auto-running', 'P1', 'iframe 内自动运行内置演示（约 0.8s 时已暂停在阶段 1-6/7 之间，未到达闸门）', /已暂停 · 阶段 [1-6]\/7/.test(s1.status || '') && s1.gate === false && /已暂停/.test(s1.stageNow || ''), { status: s1.status, stageNow: s1.stageNow });
  await sleep(5600);
  const s2 = await state();
  add('embed-reaches-human-gate', 'P1', '自动单步运行约 6.4s 到达人工闸门并停下等待人工（3 条阻断项、3 个接受按钮、状态等待人工、未自动拍板）', s2.gate === true && s2.blockerSummary === true && s2.acceptBtns === 3 && s2.openFindings === 3 && /等待人工/.test(s2.status || '') && /6 \/ 7 完成/.test(s2.progress || ''), { state: s2 });
  const L = s2.layout;
  add('embed-compact-gate-layout', 'P1', 'T-109 闸门纵向空间：顶部固定条与 toast 隐藏、阻断摘要默认折叠（≤40px）、composer ≤130px、对话流 ≥420px、闸门可见区 ≥380px（决定/阻断内容充分露出）', L.alertH === 0 && L.gfbDisp === 'none' && L.toastDisp === 'none' && L.summaryCls.includes('collapsed') && L.bsListDisp === 'none' && L.summaryH <= 40 && L.composerH <= 130 && L.streamH >= 420 && L.gateVisibleH >= 380, { layout: L });
  // 阻断摘要展开/收起仍可用
  await evaluate(`document.querySelector('iframe').contentDocument.getElementById('btnSummaryToggle').click()`);
  await sleep(320);
  const sExp = await state();
  await evaluate(`document.querySelector('iframe').contentDocument.getElementById('btnSummaryToggle').click()`);
  await sleep(320);
  const sCol = await state();
  add('embed-summary-toggle', 'P1', '阻断摘要「展开 3 条 / 收起」在嵌入模式仍可用（展开后显示 3 条列表且高度增加，收起恢复 ≤40px）', sExp.layout.summaryCls.includes('expanded') && sExp.layout.bsListDisp === 'flex' && sExp.layout.summaryH > 80 && sCol.layout.summaryCls.includes('collapsed') && sCol.layout.bsListDisp === 'none' && sCol.layout.summaryH <= 40, { expanded: sExp.layout, collapsed: sCol.layout });
  // 手动改写表单在可视区内
  await evaluate(`(() => { const d = document.querySelector('iframe').contentDocument; const b = d.querySelector('[data-gate-action="rewrite"]'); if (b) b.click(); })()`);
  await sleep(400);
  const formInfo = await evaluate(`(() => { const d = document.querySelector('iframe').contentDocument; const form = d.getElementById('gateForm') || d.querySelector('.gate-form') || d.getElementById('gateText'); const stream = d.getElementById('stream'); if (!form || !stream) return { form: false }; const fr = form.getBoundingClientRect(); const sr = stream.getBoundingClientRect(); return { form: true, fullyVisible: fr.top >= sr.top - 2 && fr.bottom <= sr.bottom + 2 }; })()`);
  await evaluate(`(() => { const d = document.querySelector('iframe').contentDocument; const b = d.querySelector('[data-gate-cancel]'); if (b) b.click(); })()`);
  await sleep(280);
  add('embed-rewrite-form-visible', 'P1', '点击「手动改写」后表单完整落在对话流可视区内（无需滚动即可操作保存/取消）', formInfo.form === true && formInfo.fullyVisible === true, formInfo);
  // 人工接受 3 条阻断项
  const accepts = [];
  for (let i = 0; i < 3; i += 1) {
    const clicked = await evaluate(`(() => { const d = document.querySelector('iframe').contentDocument; const b = d.querySelector('[data-gate-action="accept"]'); if (!b) return false; b.click(); return true; })()`);
    await sleep(360);
    accepts.push({ clicked, state: await state() });
  }
  const s3 = accepts[accepts.length - 1].state;
  add('embed-human-decisions-to-ready', 'P1', '在 iframe 内由人工接受 3 条阻断项后进入可定稿（finalizeCard 出现、导出按钮可用、状态可定稿）', accepts.every((a) => a.clicked) && s3.gate === true && s3.acceptBtns === 0 && s3.finalize === true && s3.exportBtn === true && /可定稿/.test(s3.status || ''), { accepts: accepts.map((a) => ({ clicked: a.clicked, status: a.state.status, acceptBtns: a.state.acceptBtns })), final: s3 });
  // 重置后自动重演
  await evaluate(`(() => { const d = document.querySelector('iframe').contentDocument; const b = d.getElementById('btnReset'); if (b) b.click(); })()`);
  await sleep(1500);
  const s4 = await state();
  add('embed-reset-replays', 'P1', '点击重置演示后自动重新开始运行（1.5s 内回到已暂停阶段 1-3/7，闸门未到）', /已暂停 · 阶段 [1-3]\/7/.test(s4.status || '') && s4.gate === false && s4.finalize === false, { state: s4 });
  // 外部请求 / 控制台
  const external = requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('about:'));
  add('embed-zero-external-zero-errors', 'P1', '全程 0 外部请求、0 console error、0 page exception、落地页 storage 0', external.length === 0 && consoleErrors.length === 0 && pageErrors.length === 0 && l1.storage[0] === 0 && l1.storage[1] === 0, { requests: requests.length, external, consoleErrors, pageErrors, storage: l1.storage });
  // T-110 自主导览：重新载入 1440，等待自动运行到闸门后 4.2s 自动打开工作台并轮播 4 个真实标签；用户点击立即接管
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: base + '/' });
  const tourProbe = () => evaluate(`(() => { const f = document.querySelector('iframe'); const d = f && f.contentDocument; if (!d) return { tour: null }; const app = d.querySelector('.app'); const tab = d.querySelector('.wb-tab[aria-selected="true"]'); const panel = d.getElementById('wbPanel'); return { tour: d.documentElement.getAttribute('data-tour'), wbOpen: !!(app && !app.classList.contains('wb-closed')), tab: tab ? tab.textContent.trim() : null, panelH: panel ? Math.round(panel.getBoundingClientRect().height) : 0, docW: d.documentElement.scrollWidth - d.defaultView.innerWidth }; })()`);
  const waitTour = async (name, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const p = await tourProbe(); if (p.tour === name) return p; await sleep(150); } return tourProbe(); };
  const tGate = await waitTour('gate', 9000);
  add('embed-tour-gate', 'P1', 'T-110 自主导览：无人操作时自动运行至闸门并进入 gate 阶段（data-tour=gate，状态等待人工）', tGate.tour === 'gate' && /等待人工/.test((await state()).status || ''), tGate);
  const tArt = await waitTour('wb-artifacts', 7000);
  add('embed-tour-workbench-artifacts', 'P1', '闸门停留约 4.2s 无人接管后自动打开工作台并切到「产物」标签（wbOpen=true、panelH>200、无横向溢出）', tArt.tour === 'wb-artifacts' && tArt.wbOpen === true && /产物/.test(tArt.tab || '') && tArt.panelH > 200 && tArt.docW <= 1, tArt);
  const tEv = await waitTour('wb-evidence', 4000);
  const tGate2 = await waitTour('wb-gate', 4000);
  const tTrace = await waitTour('wb-trace', 4000);
  add('embed-tour-workbench-cycles', 'P1', '工作台自动轮播真实标签：产物 → 证据与主张 → 审稿闸门 → 运行轨迹（依次切换、面板非空）', tEv.tour === 'wb-evidence' && /证据与主张/.test(tEv.tab || '') && tEv.panelH > 200 && tGate2.tour === 'wb-gate' && /审稿闸门/.test(tGate2.tab || '') && tGate2.panelH > 200 && tTrace.tour === 'wb-trace' && /运行轨迹/.test(tTrace.tab || '') && tTrace.panelH > 200, { evidence: tEv, gate: tGate2, trace: tTrace });
  await evaluate(`(() => { const d = document.querySelector('iframe').contentDocument; d.body.dispatchEvent(new d.defaultView.PointerEvent('pointerdown', { bubbles: true })); })()`);
  await sleep(500);
  const take = await tourProbe();
  await sleep(2800);
  const take2 = await tourProbe();
  add('embed-tour-user-takeover', 'P1', '用户任意点击（pointerdown）立即停止自主导览（data-tour=idle），保持当前工作台界面且 2.8s 内不再自动切换标签；全程 0 console/page 错误', take.tour === 'idle' && take2.tour === 'idle' && take2.tab === take.tab && take2.wbOpen === true && consoleErrors.length === 0 && pageErrors.length === 0, { after: take, later: take2, consoleErrors, pageErrors });
  // 320 视口
  await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: base + '/' });
  await sleep(900);
  const l320 = await landing();
  const s320 = await state();
  add('embed-320-no-overflow', 'P1', '320×640：落地页无横向溢出、iframe 宽 288/高 560 同源加载、iframe 内文档无横向溢出', l320.overflowDoc <= 0 && l320.overflowBody <= 0 && l320.iframeW >= 280 && l320.iframeH === 560 && s320.embedClass === true && s320.ready === true && s320.iframeDocW <= 1, { landing: l320, state: s320 });
  // 320 嵌入闸门布局：固定条隐藏、决定列优先、可见区足够
  const t320 = Date.now();
  while (Date.now() - t320 < 8000) {
    const probe = await evaluate(`(() => { const d = document.querySelector('iframe').contentDocument; return Boolean(d && d.getElementById('gateCard') && d.getElementById('blockerSummary')); })()`);
    if (probe) break;
    await sleep(250);
  }
  await sleep(450);
  const g320 = await state();
  const L3 = g320.layout;
  add('embed-320-gate-priority', 'P1', '320 嵌入闸门：固定条/摘要默认折叠不占位（alert=0、summary≤40px）、决定列视觉排首位（你的决定先于主张/审稿）、对话流 ≥340px、闸门可见区 ≥320px', g320.gate === true && L3.alertH === 0 && L3.summaryH <= 40 && L3.decisionFirst === true && L3.streamH >= 340 && L3.gateVisibleH >= 320 && g320.iframeDocW <= 1, { layout: L3 });

  const report = { ok: checks.every((c) => c.passed), startedAt: new Date().toISOString(), base, checks, note: '本地 HTTP + 真实 Chrome/CDP；不访问真实外网；非真人/非合规' };
  mkdirSync(dirname(reportPath), { recursive: true }); writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, checksPassed: `${checks.filter((c) => c.passed).length}/${checks.length}`, failedChecks: checks.filter((c) => !c.passed).map((c) => c.id), report: reportPath }, null, 2));
  process.exitCode = report.ok ? 0 : 1;
} catch (err) {
  const report = { ok: false, error: String(err && err.stack ? err.stack : err), startedAt: new Date().toISOString(), checks };
  try { mkdirSync(dirname(reportPath), { recursive: true }); writeFileSync(reportPath, JSON.stringify(report, null, 2)); } catch { /* ignore */ }
  console.error('FATAL', report.error); process.exitCode = 1;
} finally {
  try { if (cdp) cdp.close(); } catch { /* ignore */ }
  try { if (chrome) chrome.kill('SIGKILL'); } catch { /* ignore */ }
  await sleep(120);
  try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  try { server.close(); } catch { /* ignore */ }
}
