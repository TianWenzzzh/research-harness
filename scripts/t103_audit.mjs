// T-103 离线演示渐进披露运行时审计（真实 Chrome/CDP，本地 file://，无外网/模型/storage）。
// 校验：入口单主 CTA+次级入口默认折叠；入口不渲染闸门/工作台/阶段卡；运行时逐步展开（当前阶段展开、
// 已完成阶段折叠为摘要且可展开）；不自动打开工作台；首次交互懒加载仅一次；分组入场 ≤160ms 与 reduced-motion。
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const outDir = join(root, 'private/t-103');
mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(id, ok, detail) { results.push({ id, ok: Boolean(ok), detail: detail === undefined ? null : detail }); if (!ok) console.error('FAIL', id, JSON.stringify(detail).slice(0, 800)); }

const INSTRUMENT = `window.__t103add = {};
(function () {
  var A = EventTarget.prototype.addEventListener;
  function k(ctx, type) { var s = ctx === window ? 'window' : ctx === document ? 'document' : (ctx && ctx.id ? '#' + ctx.id : (ctx && ctx.tagName ? ctx.tagName.toLowerCase() : 'node')); return s + '|' + type; }
  EventTarget.prototype.addEventListener = function (type, fn, opt) { try { var key = k(this, type); window.__t103add[key] = (window.__t103add[key] || 0) + 1; } catch (e) {} return A.apply(this, arguments); };
})();
window.__t103Cls = 0;
try { new PerformanceObserver(function (l) { for (var i = 0; i < l.getEntries().length; i += 1) { var e = l.getEntries()[i]; if (!e.hadRecentInput) window.__t103Cls += e.value; } }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
window.__t103Early = { fired: false };
window.addEventListener('load', function () {
  var o = window.__t103Early;
  if (o.fired) return;
  o.fired = true;
  o.before = { ready: Boolean(window.__harnessLazyReady), loads: window.__harnessLazyLoads || 0 };
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
  var pal = document.getElementById('harnessPalette');
  o.after = { ready: Boolean(window.__harnessLazyReady), loads: window.__harnessLazyLoads || 0, paletteOpen: Boolean(pal && !pal.hidden) };
}, true);`;

const proc = spawn(process.env.CHROME_BIN || '/opt/google/chrome/chrome', ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--disable-background-networking', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${mkdtempSync(join(tmpdir(), 't103-audit-'))}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() { await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('ws'))); }); this.ws.addEventListener('message', (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.id) { const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); clearTimeout(p.t); if (m.error) p.rej(new Error(p.method + ': ' + m.error.message)); else p.res(m.result); return; } for (const fn of this.handlers.get(m.method) || []) { try { fn(m.params); } catch { /* ignore */ } } }); }
  send(method, params = {}, sid) { const id = this.id++; const msg = { id, method, params }; if (sid) msg.sessionId = sid; return new Promise((res, rej) => { const t = setTimeout(() => { this.pending.delete(id); rej(new Error(method + ' timeout')); }, 30000); this.pending.set(id, { res, rej, t, method }); this.ws.send(JSON.stringify(msg)); }); }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

async function main() {
  const profile = join(tmpdir(), 'unused-' + Date.now());
  let cdp;
  try {
    const args = proc.spawnargs;
    const udIdx = args.findIndex((a) => String(a).startsWith('--user-data-dir='));
    const ud = udIdx >= 0 ? String(args[udIdx]).slice('--user-data-dir='.length) : profile;
    const pf = join(ud, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(pf)) { if (Date.now() - t0 > 20000) throw new Error('chrome start timeout'); await sleep(50); }
    const [port, wsPath] = readFileSync(pf, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${port}${wsPath}`);
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const sid = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    const send = (m, p = {}) => cdp.send(m, p, sid);
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    const consoleErrors = []; const pageErrors = []; const external = [];
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') consoleErrors.push(String(p.args?.map((a) => a.value ?? a.description ?? '').join(' ') || '').slice(0, 200)); });
    cdp.on('Runtime.exceptionThrown', (p) => pageErrors.push(String(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || '').slice(0, 200)));
    cdp.on('Network.requestWillBeSent', (p) => { const u = String(p.request?.url || ''); if (u && !u.startsWith('file:') && !u.startsWith('data:')) external.push(u); });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'eval'); return r.result?.value; };
    const waitFor = async (expr, desc, timeout = 20000) => { const t = Date.now(); while (Date.now() - t < timeout) { try { if (await ev(`Boolean(${expr})`)) return; } catch { /* retry */ } await sleep(60); } throw new Error('waitFor ' + desc); };
    const press = async (key, mods = 0) => { await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: key === 'Escape' ? 27 : 0, nativeVirtualKeyCode: key === 'Escape' ? 27 : 0, modifiers: mods }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: key === 'Escape' ? 27 : 0, nativeVirtualKeyCode: key === 'Escape' ? 27 : 0, modifiers: mods }); await sleep(80); };
    const setViewport = async (w, h) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(120); };
    const navigate = async () => {
      await send('Page.navigate', { url: pathToFileURL(join(root, 'release/study-agent-harness.html')).href });
      await waitFor("window.__t103Early && window.__t103Early.fired && window.__t103Early.after", 'early first interaction', 15000);
      await waitFor("window.__harnessLazyReady === true", 'lazy ready', 15000);
      await sleep(300);
    };
    const snapshot = () => ev(`(() => {
      const visible = (el) => { if (!el) return false; const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) <= 0.05) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const inner = document.getElementById('streamInner');
      const cards = inner ? Array.from(inner.children).filter((el) => el.classList && el.classList.contains('msg')).map((el) => ({ id: el.id || null, card: el.getAttribute('data-card'), collapsed: el.classList.contains('t103-collapsed'), userOpen: el.classList.contains('t103-user-open'), h: Math.round(el.getBoundingClientRect().height), hasSummary: Boolean(el.querySelector(':scope > .msg-main > .t103-summary')) })) : [];
      const warnings = Array.from(document.querySelectorAll('#welcomeCard .welcome-entry-btn')).map((el) => ({ id: el.id, text: el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40), visible: visible(el), h: Math.round(el.getBoundingClientRect().height) }));
      const det = document.getElementById('welcomeDetails');
      const quick = document.getElementById('btnQuickProfile');
      return {
        status: document.getElementById('statusChip').textContent.trim(),
        cards,
        entries: warnings,
        detailsHidden: Boolean(det && det.hidden),
        quickInDetails: Boolean(quick && det && det.contains(quick)),
        quickVisible: visible(quick),
        quickClass: quick ? quick.className : null,
        detailsAria: (document.getElementById('btnWelcomeDetails') || {}).getAttribute ? document.getElementById('btnWelcomeDetails').getAttribute('aria-expanded') : null,
        gate: Boolean(document.getElementById('gateCard')), review: Boolean(document.getElementById('reviewCard')), finalize: Boolean(document.getElementById('finalizeCard')),
        workbenchClosed: document.getElementById('app').classList.contains('wb-closed'),
        wbOpenClass: document.getElementById('workbench').classList.contains('open'),
        summaryVisible: Array.from(document.querySelectorAll('.t103-summary')).filter(visible).length,
        summaries: Array.from(document.querySelectorAll('.t103-summary')).map((b) => ({ key: b.getAttribute('data-t103-summary'), expanded: b.getAttribute('aria-expanded'), visible: visible(b), text: b.textContent.replace(/\\s+/g, ' ').trim().slice(0, 80) })),
        lazy: { ready: window.__harnessLazyReady === true, loads: window.__harnessLazyLoads, palette: document.querySelectorAll('#harnessPalette').length, help: document.querySelectorAll('#harnessHelp').length },
        storage: [localStorage.length, sessionStorage.length],
        cls: window.__t103Cls,
        streamH: document.getElementById('stream').scrollHeight
      };
    })()`);

    const VPS = [[320, 720], [768, 1024], [1024, 768], [1440, 900]];
    const summary = [];
    for (const [w, h] of VPS) {
      const tag = `${w}x${h}`;
      await setViewport(w, h);
      await send('Page.addScriptToEvaluateOnNewDocument', { source: INSTRUMENT });
      await navigate();
      const early = await ev("({ early: window.__t103Early, loads: window.__harnessLazyLoads, ready: window.__harnessLazyReady === true })");
      check(`t103-first-interaction-single-init-${tag}`, early.early.before.loads === 0 && early.early.before.ready === false && early.early.after.loads === 1 && early.early.after.ready === true && early.early.after.paletteOpen === true && early.loads === 1 && early.ready, early);
      await press('Escape'); await sleep(160);
      const entry = await snapshot();
      check(`t103-entry-collapsed-progressive-${tag}`, Boolean(
        entry.entries.length === 2 && entry.entries.every((e) => e.visible) &&
        entry.entries[0].id === 'btnLoadDemo' && entry.entries[0].text.includes('开始内置演示') &&
        entry.entries[1].id === 'btnWelcomeDetails' && entry.entries[1].text.includes('查看示例与验证边界') &&
        entry.detailsHidden === true && entry.detailsAria === 'false' && entry.quickInDetails && entry.quickVisible === false &&
        entry.gate === false && entry.review === false && entry.finalize === false && entry.cards.length === 0 &&
        entry.workbenchClosed === true && entry.wbOpenClass === false && entry.summaryVisible === 0 &&
        entry.cls <= 0.001 && entry.lazy.loads === 1 && entry.lazy.palette === 1 && entry.lazy.help === 1 && entry.storage[0] === 0 && entry.storage[1] === 0
      ), { entry, early });

      // 次级入口展开/收起 + 入场动画 ≤160ms
      const details = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const btn = document.getElementById('btnWelcomeDetails'); btn.click(); await sleep(40);
        const det = document.getElementById('welcomeDetails'); const st = getComputedStyle(det); const quick = document.getElementById('btnQuickProfile');
        const opened = { hidden: det.hidden, expanded: btn.getAttribute('aria-expanded'), quickVisible: quick.getBoundingClientRect().height > 0, anim: st.animationName, dur: st.animationDuration };
        btn.click(); await sleep(40);
        const closed = { hidden: det.hidden, expanded: btn.getAttribute('aria-expanded') };
        return { opened, closed };
      })()`);
      const durMs = details.opened.dur.endsWith('ms') ? parseFloat(details.opened.dur) : parseFloat(details.opened.dur) * 1000;
      check(`t103-details-toggle-motion-${tag}`, details.opened.hidden === false && details.opened.expanded === 'true' && details.opened.quickVisible === true && details.opened.anim === 't103GroupIn' && durMs <= 160 && details.closed.hidden === true && details.closed.expanded === 'false', { details, durMs });

      // 点击开始演示：首帧与运行中只展开当前阶段
      await ev("document.getElementById('btnLoadDemo').click(); true");
      await ev("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))");
      await sleep(40);
      const startFrame = await snapshot();
      const expandedStart = startFrame.cards.filter((c) => !c.collapsed && c.card !== 'running' && c.card !== 'user-prompt').length;
      const planCardSf = startFrame.cards.find((c) => c.card === 'plan');
      const hasRunSf = startFrame.cards.some((c) => c.card === 'running');
      check(`t103-start-first-frame-${tag}`, Boolean(
        startFrame.gate === false && startFrame.workbenchClosed === true && startFrame.wbOpenClass === false &&
        planCardSf && planCardSf.hasSummary &&
        ((!planCardSf.collapsed && expandedStart === 1) || (hasRunSf && planCardSf.collapsed && expandedStart === 0))
      ), startFrame);

      await sleep(420);
      const running = await snapshot();
      const expandedRun = running.cards.filter((c) => !c.collapsed && c.card !== 'running' && c.card !== 'user-prompt').length;
      check(`t103-running-collapsed-${tag}`, Boolean(
        running.gate === false && running.workbenchClosed === true && expandedRun === 0 &&
        running.cards.some((c) => c.card === 'running') && running.cards.some((c) => c.collapsed && c.hasSummary) &&
        running.summaryVisible >= 1
      ), running);

      await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", 'waiting human', 30000);
      await sleep(420);
      const waiting = await snapshot();
      const waitingCollapsed = waiting.cards.filter((c) => c.collapsed && ['plan', 'evidence', 'analysis', 'draft'].includes(c.card));
      const gateCard = waiting.cards.find((c) => c.card === 'gate');
      const reviewCardW = waiting.cards.find((c) => c.card === 'review');
      check(`t103-waiting-gate-current-others-collapsed-${tag}`, Boolean(
        waiting.gate === true && gateCard && gateCard.collapsed === false &&
        reviewCardW && reviewCardW.collapsed === false &&
        waitingCollapsed.length === 4 && waitingCollapsed.every((c) => c.hasSummary && c.h <= 60) &&
        waiting.cards.filter((c) => !c.collapsed && ['plan', 'evidence', 'analysis', 'draft', 'review', 'gate', 'finalize'].includes(c.card)).length === 2 &&
        waiting.summaryVisible >= 4 && waiting.workbenchClosed === true && waiting.wbOpenClass === false
      ), waiting);

      const expand = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const b = document.querySelector('[data-t103-summary="plan"]');
        const card = b ? b.closest('.msg') : null;
        if (!b || !card) return { found: false };
        b.click(); await sleep(140);
        const opened = { collapsed: card.classList.contains('t103-collapsed'), userOpen: card.classList.contains('t103-user-open'), expanded: b.getAttribute('aria-expanded'), gateStillCollapsed: document.querySelector('#gateCard').classList.contains('t103-collapsed'), summaryVisible: Array.from(document.querySelectorAll('.t103-summary')).filter((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).length };
        b.click(); await sleep(140);
        const closed = { collapsed: card.classList.contains('t103-collapsed'), expanded: b.getAttribute('aria-expanded') };
        return { found: true, opened, closed };
      })()`);
      check(`t103-summary-user-expand-collapse-${tag}`, expand.found && expand.opened.collapsed === false && expand.opened.userOpen === true && expand.opened.expanded === 'true' && expand.opened.gateStillCollapsed === false && expand.closed.collapsed === true && expand.closed.expanded === 'false', expand);

      for (let guard = 0; guard < 8; guard += 1) {
        const ids = await ev("Array.from(document.querySelectorAll('[data-decision-for][data-decision-status=\"open\"][data-decision-severity=\"blocker\"]')).map((el) => el.getAttribute('data-decision-for'))");
        if (!ids.length) break;
        const fid = ids[0];
        await ev(`(() => { const b = document.querySelector('[data-gate-action="accept"][data-finding="${fid}"]'); if (b) b.click(); return Boolean(b); })()`);
        await sleep(220);
        await waitFor(`!document.querySelector('[data-decision-for="${fid}"][data-decision-status="open"][data-decision-severity="blocker"]')`, 'decision applied', 10000);
      }
      await waitFor("document.querySelector('#finalizeCard [data-export]') && !document.querySelector('#finalizeCard [data-export]').disabled", 'done', 20000);
      await sleep(380);
      const done = await snapshot();
      const finalized = done.cards.find((c) => c.card === 'finalize');
      const doneCollapsed = done.cards.filter((c) => c.collapsed);
      check(`t103-done-finalize-current-others-collapsed-${tag}`, Boolean(
        done.finalize === true && finalized && finalized.collapsed === false &&
        doneCollapsed.length === 6 && doneCollapsed.every((c) => c.hasSummary && c.h <= 60) &&
        done.summaryVisible >= 6 && done.workbenchClosed === true && done.wbOpenClass === false &&
        done.lazy.loads === 1 && done.lazy.palette === 1 && done.lazy.help === 1 && done.storage[0] === 0 && done.storage[1] === 0
      ), done);
      summary.push({ viewport: tag, early: early.early, entryVisibleEntries: entry.entries.map((e) => e.id), entryDetailsHidden: entry.detailsHidden, entryCls: entry.cls, startExpanded: expandedStart, runningCollapsed: running.cards.filter((c) => c.collapsed).length, waitingCollapsed: waitingCollapsed.length, waitingSummaryVisible: waiting.summaryVisible, waitingStreamH: waiting.streamH, doneCollapsed: doneCollapsed.length, doneStreamH: done.streamH, loads: done.lazy.loads });
    }

    // reduced-motion：入场动画禁用
    await setViewport(1440, 900);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await navigate();
    await press('Escape'); await sleep(160);
    const rm = await ev(`(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const b = document.getElementById('btnWelcomeDetails'); b.click(); await sleep(40); const d = document.getElementById('welcomeDetails'); const s = getComputedStyle(d); const quick = document.getElementById('btnQuickProfile'); const ok = { hidden: d.hidden, anim: s.animationName, dur: s.animationDuration, quickVisible: quick.getBoundingClientRect().height > 0 }; b.click(); return ok; })()`);
    check('t103-reduced-motion-respected', rm.hidden === false && rm.anim === 'none' && rm.quickVisible === true, rm);
    await send('Emulation.setEmulatedMedia', { features: [] });

    check('t103-zero-console-storage-external', consoleErrors.length === 0 && pageErrors.length === 0 && external.length === 0, { consoleErrors, pageErrors, external });
    const report = { ok: results.every((r) => r.ok), total: results.length, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, summary, results };
    writeFileSync(join(outDir, 't103-audit-report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ ok: report.ok, total: report.total, passed: report.passed, failed: report.failed, failedChecks: results.filter((r) => !r.ok).map((r) => ({ id: r.id, detail: r.detail })) }, null, 2));
    process.exitCode = report.ok ? 0 : 1;
  } finally {
    try { if (cdp) cdp.close(); } catch { /* ignore */ }
    try { proc.kill('SIGKILL'); } catch { /* ignore */ }
    await sleep(120);
    const args = proc.spawnargs; const udIdx = args.findIndex((a) => String(a).startsWith('--user-data-dir='));
    if (udIdx >= 0) { try { rmSync(String(args[udIdx]).slice('--user-data-dir='.length), { recursive: true, force: true }); } catch { /* ignore */ } }
  }
}
main().catch((e) => { console.error(String(e && e.stack ? e.stack : e)); process.exit(1); });
