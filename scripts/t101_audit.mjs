// T-101 懒加载首交互回归与最终三端审计（真实 Chrome/CDP，本地 fixture，不访问真实外网/模型）。
// 覆盖 320×720 / 1024×768 / 1440×900：提前首次交互（load 前）触发惰性初始化且仅一次、无重复全局监听；
// 命令面板/帮助/工作台四页签/导出预览/回放时间线/交叉链路返回栈/[ ] 定位逐项实测；输出截图到 private/t-101/screenshots。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCloudApp } from '../server/app.js';
import { loadConfig } from '../server/config.js';
import { parseOpenAlexResponse } from '../server/adapters/retrieval/openalex.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const OUT_DIR = join(root, 'private/t-101');
const SHOTS = join(OUT_DIR, 'screenshots');
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- cloud fixture（与 cloud_ui_smoke 同源，仅用于本地 UI 审计） ----------
const OA = { results: [{ id: 'https://openalex.org/W9101', doi: 'https://doi.org/10.1234/ui.1001', display_name: 'Study time and mathematics achievement: an observational analysis', publication_year: 2024, authorships: [{ author: { display_name: 'Ada Lovelace' } }], primary_location: { source: { display_name: 'Journal of Learning Analytics' }, landing_page_url: 'https://example.org/ui/1001' }, abstract_inverted_index: { This: [0], study: [1, 3], examines: [2], time: [4], and: [5], mathematics: [6], achievement: [7], in: [8], observational: [9], 'data.': [10] } }] };
const CR = { message: { items: [{ DOI: '10.1234/ui.1001', title: ['Study time and mathematics achievement: an observational analysis'], author: [{ given: 'Ada', family: 'Lovelace' }], issued: { 'date-parts': [[2024]] }, 'container-title': ['Journal of Learning Analytics'], URL: 'https://example.org/ui/cr1001', abstract: '<jats:p>Longer Crossref abstract about study time and mathematics achievement.</jats:p>' }, { DOI: '10.1234/ui.2002', title: ['Second record on student outcomes'], author: [{ given: 'Marie', family: 'Curie' }], issued: { 'date-parts': [[2020]] }, 'container-title': ['Research Methods Quarterly'], URL: 'https://example.org/ui/cr2002', abstract: '<jats:p>Second record abstract.</jats:p>' }] } };
const ARXIV = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom"><entry><id>http://arxiv.org/abs/2409.13740v1</id><published>2024-09-17T00:00:00Z</published><title>Language agents achieve superhuman synthesis of scientific knowledge</title><summary>PaperQA2 uses tools and evidence gathering for scientific literature question answering.</summary><author><name>FutureHouse Authors</name></author></entry></feed>`;
const validId = parseOpenAlexResponse(OA, { retrievedAt: '2026-12-20T00:00:00.000Z' })[0].id;
const llmOkText = JSON.stringify({ summary: 'UI 模型建议（untrusted）', suggestedClaims: [{ text: `基于真实检索记录的草稿建议 [${validId}]`, evidenceIds: [validId] }, { text: '编造引用 10.9999/ui.fake', evidenceIds: [validId] }], reviewNotes: ['建议核对全文与样本局限'] });
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
function sse(text) {
  const enc = new TextEncoder();
  const stream = new ReadableStream({ start(c) {
    const mid = Math.max(1, Math.floor(text.length / 2));
    for (const p of [text.slice(0, mid), text.slice(mid)]) c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`));
    c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 50, completion_tokens: 20 } })}\n\n`));
    c.enqueue(enc.encode('data: [DONE]\n\n')); c.close();
  } });
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
function makeFetch() {
  return async (url, init = {}) => {
    const u = new URL(String(url));
    if (u.hostname === 'api.openalex.org') return json(OA);
    if (u.hostname === 'api.crossref.org') return json(CR);
    if (u.hostname === 'export.arxiv.org') return new Response(ARXIV, { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    if (u.hostname === 'llm.example.test') return sse(llmOkText);
    throw new Error(`unexpected host ${u.hostname}`);
  };
}
async function startCloud() {
  const tmp = mkdtempSync(join(tmpdir(), 't101-cloud-data-'));
  const env = { DATA_DIR: tmp, NODE_ENV: 'test', CLOUD_METRICS_TOKEN: 't101-metrics', LLM_KEY: 't101-key-not-real', LLM_BASE_URL: 'https://llm.example.test/v1', LLM_MODEL: 'ui-model', CLOUD_LLM_INPUT_USD_PER_1K: '1', CLOUD_LLM_OUTPUT_USD_PER_1K: '2', CLOUD_LLM_TIMEOUT_MS: '1000', CLOUD_LLM_MAX_RETRIES: '0', CLOUD_RETRIEVAL_TIMEOUT_MS: '1000', CLOUD_RETRIEVAL_RETRIES: '0', CLOUD_RETRIEVAL_MIN_INTERVAL_OPENALEX_MS: '0', CLOUD_RETRIEVAL_MIN_INTERVAL_CROSSREF_MS: '0', CLOUD_RETRIEVAL_MIN_INTERVAL_ARXIV_MS: '0', CLOUD_STEP_DELAY_MS: '0' };
  const config = loadConfig(env, { root, dataDir: tmp });
  const app = createCloudApp({ root, config, fetchImpl: makeFetch(), logStream: { write() {} }, sleep: async () => {} });
  await app.listen(0, '127.0.0.1');
  return { app, tmp, base: `http://127.0.0.1:${app.port}`, close: async () => { try { await app.close({ drainMs: 100 }); } catch { /* ignore */ } try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ } } };
}

class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() {
    await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('CDP ws error'))); });
    this.ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id) { const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); clearTimeout(p.t); if (m.error) p.rej(new Error(`${p.method}: ${m.error.message}`)); else p.res(m.result); return; }
      for (const fn of this.handlers.get(m.method) || []) { try { fn(m.params); } catch { /* ignore */ } }
    });
  }
  send(method, params = {}, sessionId) { const id = this.id++; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId; return new Promise((res, rej) => { const t = setTimeout(() => { this.pending.delete(id); rej(new Error(method + ' timeout')); }, 30000); this.pending.set(id, { res, rej, t, method }); this.ws.send(JSON.stringify(msg)); }); }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

const INSTRUMENT = `window.__t101 = { add: {}, remove: {} };
(function () {
  var A = EventTarget.prototype.addEventListener, R = EventTarget.prototype.removeEventListener;
  function k(ctx, type) { var s = ctx === window ? 'window' : ctx === document ? 'document' : (ctx && ctx.id ? '#' + ctx.id : (ctx && ctx.tagName ? ctx.tagName.toLowerCase() : 'node')); return s + '|' + type; }
  EventTarget.prototype.addEventListener = function (type, fn, opt) { try { var key = k(this, type); window.__t101.add[key] = (window.__t101.add[key] || 0) + 1; } catch (e) {} return A.apply(this, arguments); };
  EventTarget.prototype.removeEventListener = function (type, fn, opt) { try { var key = k(this, type); window.__t101.remove[key] = (window.__t101.remove[key] || 0) + 1; } catch (e) {} return R.apply(this, arguments); };
})();`;
const EARLY_HOOK = `(function () {
  function go() {
    var o = window.__t101Early || (window.__t101Early = {});
    if (o.fired) return;
    o.fired = true;
    var ready = Boolean(window.__harnessLazyReady || window.__cloudLazyReady);
    var loads = window.__harnessLazyLoads || window.__cloudLazyLoads || 0;
    o.before = { ready: ready, loads: loads };
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
    var pal = document.getElementById('harnessPalette') || document.getElementById('cloudPalette');
    o.after = {
      ready: Boolean(window.__harnessLazyReady || window.__cloudLazyReady),
      loads: window.__harnessLazyLoads || window.__cloudLazyLoads || 0,
      paletteOpen: Boolean(pal && !pal.hidden),
      paletteCount: document.querySelectorAll('#harnessPalette,#cloudPalette').length,
      helpCount: document.querySelectorAll('#harnessHelp,#cloudHelp').length
    };
  }
  window.addEventListener('load', go, true);
})();`;

const results = [];
function check(id, ok, detail) { results.push({ id, ok: Boolean(ok), detail: detail === undefined ? null : detail }); if (!ok) console.error('FAIL', id, JSON.stringify(detail).slice(0, 700)); }

async function main() {
  const profile = mkdtempSync(join(tmpdir(), 't101-chrome-'));
  const proc = spawn('/opt/google/chrome/chrome', ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--disable-background-networking', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let cdp;
  const cloud = await startCloud();
  try {
    const pf = join(profile, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(pf)) { if (Date.now() - t0 > 20000) throw new Error('chrome start timeout'); await sleep(50); }
    const [port, wsPath] = readFileSync(pf, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${port}${wsPath}`);
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const sid = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    const send = (m, p = {}) => cdp.send(m, p, sid);
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'eval'); return r.result?.value; };
    const waitFor = async (expr, desc, timeout = 15000) => { const st = Date.now(); let last = ''; while (Date.now() - st < timeout) { try { if (await ev(`Boolean(${expr})`)) return true; } catch (e) { last = e.message; } await sleep(60); } throw new Error(`waitFor timeout: ${desc}${last ? ' (' + last + ')' : ''}`); };
    const shot = async (name) => { try { const r = await send('Page.captureScreenshot', { format: 'png' }); if (r?.data) writeFileSync(join(SHOTS, name), Buffer.from(r.data, 'base64')); } catch { /* ignore */ } };
    const setViewport = async (w, h) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(140); };
    const press = async (key, mods = 0) => { const code = key === 'Escape' ? 'Escape' : key; const vk = key === 'Escape' ? 27 : 0; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: mods }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: mods }); await sleep(60); };
    const globalListeners = () => ev(`(() => { const a = window.__t101 ? window.__t101.add : {}; return Object.fromEntries(${JSON.stringify(['window|keydown', 'window|pointerdown', 'window|click', 'window|focusin', 'window|input', 'document|keydown', 'document|click', 'document|pointerdown', 'document|focusin', 'document|input'])}.map((k) => [k, a[k] || 0])); })()`);
    const loadPage = async (url, w, h) => {
      await send('Network.clearBrowserCookies');
      await setViewport(w, h);
      const i1 = (await send('Page.addScriptToEvaluateOnNewDocument', { source: INSTRUMENT })).identifier;
      const i2 = (await send('Page.addScriptToEvaluateOnNewDocument', { source: EARLY_HOOK })).identifier;
      await send('Page.navigate', { url });
      await waitFor("window.__t101Early && window.__t101Early.fired && window.__t101Early.after", 'early first interaction fired', 15000);
      await sleep(220);
      try { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: i1 }); await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: i2 }); } catch { /* ignore */ }
      return ev("({ early: window.__t101Early, ready: Boolean(window.__harnessLazyReady || window.__cloudLazyReady), loads: window.__harnessLazyLoads || window.__cloudLazyLoads || 0 })");
    };

    const VIEWPORTS = [[320, 720], [1024, 768], [1440, 900]];
    const earlySummary = [];

    // ================= 1) 离线 Harness：320 / 1024 / 1440 =================
    for (const [w, h] of VIEWPORTS) {
      const tag = `${w}x${h}`;
      await loadPage(pathToFileURL(join(root, 'release/study-agent-harness.html')).href, w, h);
      const early = await ev("({ early: window.__t101Early, loads: window.__harnessLazyLoads, ready: window.__harnessLazyReady, palette: Boolean(document.getElementById('harnessPalette')), help: Boolean(document.getElementById('harnessHelp')) })");
      await shot(`offline-${w}.png`);
      // 关闭首交互打开的面板，随后重复开关命令面板/帮助两次，检查全局监听不增长
      await press('Escape'); await sleep(140);
      const listenBefore = await globalListeners();
      for (let i = 0; i < 2; i += 1) {
        await ev("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); true"); await sleep(120);
        await waitFor("!document.getElementById('harnessPalette').hidden", 'offline palette open'); 
        await press('Escape'); await sleep(100);
        await ev("window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true, cancelable: true })); true"); await sleep(140);
        await waitFor("!document.getElementById('harnessHelp').hidden", 'offline help open');
        await press('Escape'); await sleep(100);
      }
      const listenAfter = await globalListeners();
      const listenStable = JSON.stringify(listenBefore) === JSON.stringify(listenAfter);
      const noDup = await ev("(() => ({ loads: window.__harnessLazyLoads, ready: window.__harnessLazyReady === true, paletteCount: document.querySelectorAll('#harnessPalette').length, helpCount: document.querySelectorAll('#harnessHelp').length, storage: [localStorage.length, sessionStorage.length] }))()");
      check(`t101-offline-early-first-interaction-${tag}`, early.early.before.ready === false && early.early.before.loads === 0 && early.early.after.ready === true && early.early.after.loads === 1 && early.early.after.paletteOpen === true && early.early.after.paletteCount === 1 && early.early.after.helpCount === 1 && early.loads === 1 && early.ready === true && early.palette && early.help, early);
      check(`t101-offline-listeners-once-${tag}`, listenStable && noDup.loads === 1 && noDup.ready && noDup.paletteCount === 1 && noDup.helpCount === 1 && noDup.storage[0] === 0 && noDup.storage[1] === 0, { listenBefore, listenAfter, noDup });

      // 运行内置演示到可定稿
      await ev("(() => { const b = document.getElementById('btnLoadDemo'); if (!b) throw new Error('no btnLoadDemo'); b.focus(); b.click(); return true; })()");
      await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", 'offline waiting human', 30000);
      await sleep(380);
      // 交叉链路返回栈（离线等待人工态，与 selftest T-93 同口径：主张 clm-011 → 查看证据 → 返回主张）
      const offCross = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const app = document.getElementById('app');
        if (app.classList.contains('wb-closed')) { document.getElementById('btnWbToggle').click(); await sleep(220); }
        document.getElementById('wbtab-evidence').click(); await sleep(240);
        const ct = document.getElementById('evtab-claims'); if (ct) { ct.click(); await sleep(280); }
        const row = document.querySelector('#wbPanel .wb-claim[data-claim="clm-011"]');
        if (!row) return { jump: false, rowFound: false };
        row.click(); await sleep(360);
        const detail = document.querySelector('#wbPanel [data-claim-detail]');
        const jbtn = detail ? detail.querySelector('[data-harness-jump-evidence]') : null;
        if (!jbtn) return { jump: false, rowFound: true, detailFound: Boolean(detail), jbtnFound: false };
        jbtn.focus(); jbtn.click(); await sleep(700);
        const card = document.querySelector('#evPanel .ev-full[data-evidence-id="ev-004"], #wbPanel .ev-full[data-evidence-id="ev-004"]');
        const back = document.getElementById('wbCrosslinkBack');
        const jumped = { backShown: Boolean(back && !back.hidden && back.textContent.includes('来自')), target: Boolean(card && card.classList.contains('is-crosslink-target')), backText: back ? back.textContent : '' };
        const bb = back ? back.querySelector('[data-crosslink-back]') : null;
        let returned = {};
        if (bb) {
          bb.focus(); bb.click(); await sleep(520);
          const row2 = document.querySelector('#wbPanel .wb-claim[data-claim="clm-011"]');
          returned = { backGone: !document.getElementById('wbCrosslinkBack'), selected: Boolean(row2 && row2.getAttribute('aria-pressed') === 'true'), focused: Boolean(row2 && document.activeElement === row2) };
        }
        const close = document.getElementById('btnWbClose'); if (close) close.click(); await sleep(180);
        return { jump: true, rowFound: true, jbtnFound: true, jumped, returned };
      })()`);
      for (let guard = 0; guard < 8; guard += 1) {
        const ids = await ev("Array.from(document.querySelectorAll('[data-decision-for][data-decision-status=\"open\"][data-decision-severity=\"blocker\"]')).map((el) => el.getAttribute('data-decision-for'))");
        if (!ids.length) break;
        const fid = ids[0];
        await ev(`(() => { const b = document.querySelector('[data-gate-action="accept"][data-finding="${fid}"]'); if (b) b.click(); return Boolean(b); })()`);
        await sleep(240);
        await waitFor(`!document.querySelector('[data-decision-for="${fid}"][data-decision-status="open"][data-decision-severity="blocker"]')`, 'offline decision applied', 10000);
      }
      await waitFor("document.querySelector('#finalizeCard [data-export]') && !document.querySelector('#finalizeCard [data-export]').disabled", 'offline done export enabled', 20000);
      await sleep(360);

      // 工作台四页签 + 导出预览 + 回放时间线 + [ ] + 交叉链路返回栈
      const offFlowRaw = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const app = document.getElementById('app');
        if (app.classList.contains('wb-closed')) { document.getElementById('btnWbToggle').click(); await sleep(180); }
        const tabs = Array.from(document.querySelectorAll('#wbTabs [data-wb-tab]')).map((t) => ({ k: t.getAttribute('data-wb-tab'), label: Array.from(t.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim() }));
        const panes = {};
        for (const k of ['artifacts', 'evidence', 'gate', 'trace']) {
          const el = document.querySelector('#wbTabs [data-wb-tab="' + k + '"]');
          if (!el) { panes[k] = false; continue; }
          el.click(); await sleep(260);
          const fresh = document.querySelector('#wbTabs [data-wb-tab="' + k + '"]');
          const panel = document.getElementById('wbPanel');
          panes[k] = Boolean(fresh && fresh.getAttribute('aria-selected') === 'true' && panel && panel.textContent.trim());
        }
        document.getElementById('wbtab-artifacts').click(); await sleep(180);
        let toggle = document.querySelector('#wbReplayBox [data-t994-replay-toggle]');
        if (!toggle) { await sleep(320); toggle = document.querySelector('#wbReplayBox [data-t994-replay-toggle]'); }
        const hasToggle = Boolean(toggle);
        if (toggle) { toggle.click(); await sleep(340); }
        const tl = document.getElementById('wbReplayTimeline');
        const rows = tl ? Array.from(tl.querySelectorAll('.wbr-tl-item[data-replay-seq]')) : [];
        const press = (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
        press(']'); await sleep(260);
        const b1 = { activeTrace: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('trace-item')), ann: document.getElementById('routeAnnounce').textContent };
        press(']'); await sleep(260);
        const b2 = { activeEv: Boolean(document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-evidence-id')), ann: document.getElementById('routeAnnounce').textContent };
        press(']'); await sleep(260);
        const b3 = { activeClaim: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('wb-claim')), ann: document.getElementById('routeAnnounce').textContent };
        press('['); await sleep(260);
        const b4 = { activeEv: Boolean(document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-evidence-id')), ann: document.getElementById('routeAnnounce').textContent };
        // 导出预览
        document.getElementById('btnWbClose').click(); await sleep(160);
        const ex = document.querySelector('#finalizeCard [data-export], #alertSlot [data-export]');
        if (ex) { ex.focus(); ex.click(); }
        let exp = { has: Boolean(ex) };
        if (ex) {
          for (let i = 0; i < 40; i += 1) { if (!document.getElementById('exportModal').hidden) break; await sleep(60); }
          const tb = document.getElementById('btnTogglePreview');
          if (tb) { tb.click(); await sleep(260); }
          const pre = document.querySelector('#exportPreviewBox pre');
          const rowsExp = Array.from(document.querySelectorAll('#exportModal .manifest li')).map((li) => li.textContent.replace(/\\s+/g, ' ').trim());
          exp = { ...exp, modalOpen: !document.getElementById('exportModal').hidden, hasToggle: Boolean(tb), preLen: pre ? pre.textContent.length : -1, hashes: rowsExp.filter((r) => /SHA-256 [0-9a-f]{64}/.test(r)).length };
          const close = document.getElementById('btnCloseModal'); if (close) close.click(); await sleep(160);
          exp.closed = document.getElementById('exportModal').hidden;
        }
        return { tabs, panes, replay: { hasToggle, rows: rows.length, seqsOk: rows.length > 0 && rows.every((x) => Number.isInteger(Number(x.getAttribute('data-replay-seq'))) && x.textContent.trim().length > 0), b1, b2, b3, b4 }, exp, noDup: { loads: window.__harnessLazyLoads, paletteCount: document.querySelectorAll('#harnessPalette').length, helpCount: document.querySelectorAll('#harnessHelp').length }, storage: [localStorage.length, sessionStorage.length] };
      })()`);
      const offFlow = { ...offFlowRaw, cross: offCross };
      check(`t101-offline-features-${tag}`, Boolean(
        offFlow.tabs.map((t) => t.k).join(',') === 'artifacts,evidence,gate,trace' &&
        offFlow.tabs.map((t) => t.label).join(',') === '产物,证据与主张,审稿闸门,运行轨迹' &&
        Object.values(offFlow.panes).every(Boolean) &&
        offFlow.replay.hasToggle && offFlow.replay.rows > 0 && offFlow.replay.seqsOk &&
        offFlow.replay.b1.activeTrace && /第 1 \/ 3 个回放目标/.test(offFlow.replay.b1.ann) &&
        offFlow.replay.b2.activeEv && /第 2 \/ 3 个回放目标/.test(offFlow.replay.b2.ann) &&
        offFlow.replay.b3.activeClaim && /第 3 \/ 3 个回放目标/.test(offFlow.replay.b3.ann) &&
        offFlow.replay.b4.activeEv && /第 2 \/ 3 个回放目标/.test(offFlow.replay.b4.ann) &&
        offFlow.cross.jump && offFlow.cross.jbtnFound && offFlow.cross.jumped.backShown && offFlow.cross.jumped.target && offFlow.cross.returned.backGone && offFlow.cross.returned.selected && offFlow.cross.returned.focused &&
        offFlow.exp.has && offFlow.exp.modalOpen && offFlow.exp.hasToggle && offFlow.exp.preLen > 100 && offFlow.exp.hashes >= 3 && offFlow.exp.closed &&
        offFlow.noDup.loads === 1 && offFlow.noDup.paletteCount === 1 && offFlow.noDup.helpCount === 1 && offFlow.storage[0] === 0 && offFlow.storage[1] === 0
      ), offFlow);
      earlySummary.push({ end: 'offline', viewport: tag, early: early.early });
      await ev("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); true");
      await sleep(100);
    }

    // ================= 2) 云端：320 / 1024 / 1440 =================
    for (const [w, h] of VIEWPORTS) {
      const tag = `${w}x${h}`;
      const cloudUrl = `${cloud.base}/cloud`;
      await loadPage(cloudUrl, w, h);
      const early = await ev("({ early: window.__t101Early, loads: window.__cloudLazyLoads, ready: window.__cloudLazyReady, palette: Boolean(document.getElementById('cloudPalette')), help: Boolean(document.getElementById('cloudHelp')) })");
      await waitFor("document.getElementById('keyStatusChip') && document.getElementById('keyStatusChip').textContent.includes('已配置')", 'cloud session ready', 6000);
      await sleep(120);
      await shot(`cloud-${w}.png`);
      await press('Escape'); await sleep(140);
      const listenBefore = await globalListeners();
      for (let i = 0; i < 2; i += 1) {
        await ev("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); true"); await sleep(120);
        await waitFor("!document.getElementById('cloudPalette').hidden", 'cloud palette open');
        await press('Escape'); await sleep(100);
        await ev("window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true, cancelable: true })); true"); await sleep(140);
        await waitFor("!document.getElementById('cloudHelp').hidden", 'cloud help open');
        await press('Escape'); await sleep(100);
      }
      const listenAfter = await globalListeners();
      const listenStable = JSON.stringify(listenBefore) === JSON.stringify(listenAfter);
      const noDup = await ev("(() => ({ loads: window.__cloudLazyLoads, ready: window.__cloudLazyReady === true, paletteCount: document.querySelectorAll('#cloudPalette').length, helpCount: document.querySelectorAll('#cloudHelp').length, storage: [localStorage.length, sessionStorage.length] }))()");
      check(`t101-cloud-early-first-interaction-${tag}`, early.early.before.ready === false && early.early.before.loads === 0 && early.early.after.ready === true && early.early.after.loads === 1 && early.early.after.paletteOpen === true && early.early.after.paletteCount === 1 && early.early.after.helpCount === 1 && early.loads === 1 && early.ready === true && early.palette && early.help, early);
      check(`t101-cloud-listeners-once-${tag}`, listenStable && noDup.loads === 1 && noDup.ready && noDup.paletteCount === 1 && noDup.helpCount === 1 && noDup.storage[0] === 0 && noDup.storage[1] === 0, { listenBefore, listenAfter, noDup });

      // 进入工作区并运行 fixture 到完成
      await ev("document.getElementById('btnPrimaryAction').click(); true");
      await waitFor("!document.getElementById('workspaceView').hidden && document.getElementById('cloudQuestion')", 'cloud workspace', 5000);
      await ev("(() => { const q = document.getElementById('cloudQuestion'); q.value = 'T-101 审计问题：学习时间与数学成绩关联'; q.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btnCloudRun').click(); return true; })()");
      await waitFor("document.querySelectorAll('#decisionForm [data-decision-for]').length >= 1 && /项阻断待处理/.test(document.getElementById('gateSummary').textContent)", 'cloud gate waiting', 20000);
      for (let guard = 0; guard < 8; guard += 1) {
        const ids = await ev("Array.from(document.querySelectorAll('#decisionForm [data-decision-for]')).map((el) => el.getAttribute('data-finding-id'))");
        if (!ids.length) break;
        const fid = ids[0];
        await ev(`(() => { const b = document.querySelector('[data-decision-for="${fid}"] [data-decision-confirm]'); if (b) b.click(); return Boolean(b); })()`);
        await sleep(180);
        await waitFor(`!document.querySelector('[data-decision-for="${fid}"]')`, 'cloud decision applied', 8000);
      }
      await waitFor("!document.getElementById('btnCloudExport').disabled && document.getElementById('cloudStatus').textContent.includes('已完成')", 'cloud run done', 20000);
      await sleep(260);

      const cloudFlow = await ev(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const app = document.getElementById('app');
        if (!app.classList.contains('wb-open')) { document.getElementById('btnWbToggle').click(); await sleep(200); }
        const tabs = Array.from(document.querySelectorAll('#wbTabs [data-wb-tab]')).map((t) => ({ k: t.getAttribute('data-wb-tab'), label: (t.childNodes[0] && t.childNodes[0].textContent || '').trim() }));
        const panes = {};
        for (const k of ['artifacts', 'evidence', 'gate', 'trace']) { const el = document.querySelector('#wbTabs [data-wb-tab="' + k + '"]'); if (el) { el.click(); await sleep(100); const id = k === 'artifacts' ? 'wbPaneArtifacts' : (k === 'evidence' ? 'wbPaneEvidence' : (k === 'gate' ? 'wbPaneGate' : 'wbPaneTrace')); const pane = document.getElementById(id); panes[k] = el.getAttribute('aria-selected') === 'true' && Boolean(pane && !pane.hidden && pane.textContent.trim()); } }
        // 回放时间线 + [ ]
        document.getElementById('wbTabArtifacts').click(); await sleep(160);
        const rt = document.querySelector('#wbReplayBox [data-wb-replay-toggle]');
        if (rt) { rt.click(); await sleep(240); }
        const tl = document.getElementById('wbReplayTimeline');
        const rows = tl ? Array.from(tl.querySelectorAll('[data-replay-seq]')) : [];
        const press = (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
        press(']'); await sleep(360);
        const r1 = { active: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('line')), ann: document.getElementById('announcer').textContent };
        press(']'); await sleep(360);
        const r2 = { active: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('evidence-card')), ann: document.getElementById('announcer').textContent };
        press(']'); await sleep(360);
        const r3 = { active: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('claim-item')), ann: document.getElementById('announcer').textContent };
        press('['); await sleep(420);
        const r4 = { active: Boolean(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('evidence-card')), ann: document.getElementById('announcer').textContent };
        // 交叉链路返回栈（云端：先关闭工作台清空返回栈，再从闸门主张卡「查看证据」→ 返回主张）
        if (app.classList.contains('wb-open') || document.getElementById('workbench').classList.contains('open')) { document.getElementById('btnWbClose').click(); await sleep(220); }
        const claimGate = document.getElementById('claim-clm-001');
        const jump = claimGate ? claimGate.querySelector('[data-jump-evidence]') : null;
        let cross = { jump: false, claimGate: Boolean(claimGate), jumpBtn: Boolean(jump) };
        if (jump) {
          jump.focus(); jump.click(); await sleep(380);
          const back = document.getElementById('wbCrosslinkBack');
          cross = { ...cross, jump: true, backShown: Boolean(back && !back.hidden && back.textContent.includes('来自')), target: document.querySelectorAll('#wbPanel .is-crosslink-target, #sourcesList .is-crosslink-target, #claimsList .is-crosslink-target').length > 0, backText: back ? back.textContent : '' };
          const bb = back ? back.querySelector('[data-crosslink-back]') : null;
          if (bb) {
            bb.focus(); bb.click(); await sleep(380);
            const claimAfter = document.getElementById('claim-clm-001');
            cross.backHiddenAfter = Boolean(document.getElementById('wbCrosslinkBack').hidden);
            cross.returned = Boolean(claimAfter && document.activeElement === claimAfter);
            cross.activeId = document.activeElement && document.activeElement.id;
            cross.backTextAfter = document.getElementById('wbCrosslinkBack').textContent;
          }
        }
        // 导出预览
        if (app.classList.contains('wb-open')) { document.getElementById('btnWbClose').click(); await sleep(160); }
        document.getElementById('btnCloudExport').click(); await sleep(180);
        const cm = document.getElementById('exportConfirmModal');
        let exp = { confirmOpen: Boolean(cm && !cm.hidden) };
        if (exp.confirmOpen) {
          const pv = document.getElementById('btnExportPreview'); if (pv) pv.click();
          for (let i = 0; i < 60; i += 1) { if (!document.getElementById('exportPreviewModal').hidden) break; await sleep(80); }
          const pre = document.getElementById('exportPreviewText');
          const rowsExp = Array.from(document.querySelectorAll('#exportPreviewHashes .preview-hash-row')).map((r) => r.textContent);
          exp = { ...exp, previewOpen: !document.getElementById('exportPreviewModal').hidden, preLen: pre ? pre.textContent.length : -1, hashes: rowsExp.filter((r) => /SHA-256 [0-9a-f]{64}/.test(r)).length };
          const pc = document.getElementById('btnExportPreviewClose'); if (pc) pc.click();
          await sleep(160);
          const cancel = document.getElementById('btnExportConfirmCancel'); if (cancel && !cm.hidden) cancel.click();
          await sleep(160);
          exp.closed = cm.hidden && document.getElementById('exportPreviewModal').hidden;
        }
        return { tabs, panes, replay: { hasToggle: Boolean(rt), rows: rows.length, seqsOk: rows.length > 0 && rows.every((x) => Number.isInteger(Number(x.getAttribute('data-replay-seq'))) && x.textContent.trim().length > 0), r1, r2, r3, r4 }, cross, exp, noDup: { loads: window.__cloudLazyLoads, paletteCount: document.querySelectorAll('#cloudPalette').length, helpCount: document.querySelectorAll('#cloudHelp').length }, storage: [localStorage.length, sessionStorage.length] };
      })()`);
      check(`t101-cloud-features-${tag}`, Boolean(
        cloudFlow.tabs.map((t) => t.k).join(',') === 'artifacts,evidence,gate,trace' &&
        cloudFlow.tabs.map((t) => t.label).join(',') === '产物,证据与主张,审稿闸门,运行轨迹' &&
        Object.values(cloudFlow.panes).every(Boolean) &&
        cloudFlow.replay.hasToggle && cloudFlow.replay.rows > 0 && cloudFlow.replay.seqsOk &&
        cloudFlow.replay.r1.active && /第 1 \/ 3 个回放目标/.test(cloudFlow.replay.r1.ann) &&
        cloudFlow.replay.r2.active && /第 2 \/ 3 个回放目标/.test(cloudFlow.replay.r2.ann) &&
        cloudFlow.replay.r3.active && /第 3 \/ 3 个回放目标/.test(cloudFlow.replay.r3.ann) &&
        cloudFlow.replay.r4.active && /第 2 \/ 3 个回放目标/.test(cloudFlow.replay.r4.ann) &&
        cloudFlow.cross.jump && cloudFlow.cross.backShown && cloudFlow.cross.target && cloudFlow.cross.backHiddenAfter && cloudFlow.cross.returned &&
        cloudFlow.exp.confirmOpen && cloudFlow.exp.previewOpen && cloudFlow.exp.preLen > 100 && cloudFlow.exp.hashes >= 3 && cloudFlow.exp.closed &&
        cloudFlow.noDup.loads === 1 && cloudFlow.noDup.paletteCount === 1 && cloudFlow.noDup.helpCount === 1 && cloudFlow.storage[0] === 0 && cloudFlow.storage[1] === 0
      ), cloudFlow);
      earlySummary.push({ end: 'cloud', viewport: tag, early: early.early });
    }

    // ================= 3) 落地页 1440 / 320 截图 =================
    for (const [w, h] of [[1440, 900], [320, 720]]) {
      await send('Network.clearBrowserCookies');
      await setViewport(w, h);
      await send('Page.navigate', { url: pathToFileURL(join(root, 'site/index.html')).href });
      await sleep(700);
      await shot(`site-${w}.png`);
      const over = await ev("({ doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth })");
      check(`t101-site-no-overflow-${w}x${h}`, over.doc <= 0 && over.body <= 0, over);
    }
    writeFileSync(join(OUT_DIR, 'audit-report.json'), JSON.stringify({ ok: results.every((r) => r.ok), total: results.length, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, early: earlySummary, results }, null, 2));
    console.log(JSON.stringify({ ok: results.every((r) => r.ok), total: results.length, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, failedChecks: results.filter((r) => !r.ok).map((r) => ({ id: r.id, detail: r.detail })) }, null, 2));
    process.exitCode = results.every((r) => r.ok) ? 0 : 1;
  } finally {
    try { if (cdp) cdp.close(); } catch { /* ignore */ }
    try { proc.kill('SIGKILL'); } catch { /* ignore */ }
    try { await cloud.close(); } catch { /* ignore */ }
    await sleep(120);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}
main().catch((e) => { console.error(String(e && e.stack ? e.stack : e)); process.exit(1); });
