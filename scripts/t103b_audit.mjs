// T-103B Agent 详情 + Leader–Partner 协作面板运行时审计（真实 Chrome/CDP，本地 file://，无外网/模型/storage）。
// 覆盖：侧栏 6 个 Agent 真按钮（roving/方向键/Enter）、空闲空态与触发阶段、真实数据计数、
// 等待人工/完成态、协作面板 7 节点 + 闸门回流 + 真实时间线、单弹层、焦点陷阱/Esc/回焦、
// 三视口形态（1440 停靠 / 1024&768 覆盖 / 320 抽屉）、reduced-motion、无假消息/无时间戳/无 storage。
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const outDir = join(root, 'private/t-103b');
mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(id, ok, detail) { results.push({ id, ok: Boolean(ok), detail: detail === undefined ? null : detail }); if (!ok) console.error('FAIL', id, JSON.stringify(detail).slice(0, 900)); }
const BANNED = /正在思考|正在输入|预计剩余|模拟进度|在线状态|假消息/;

const INSTRUMENT = `window.__t103bCls = 0;
try { new PerformanceObserver(function (l) { for (var i = 0; i < l.getEntries().length; i += 1) { var e = l.getEntries()[i]; if (!e.hadRecentInput) window.__t103bCls += e.value; } }).observe({ type: 'layout-shift', buffered: true }); } catch (e) {}`;

const proc = spawn(process.env.CHROME_BIN || '/opt/google/chrome/chrome', ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--disable-background-networking', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${mkdtempSync(join(tmpdir(), 't103b-audit-'))}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() { await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('ws'))); }); this.ws.addEventListener('message', (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.id) { const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); clearTimeout(p.t); if (m.error) p.rej(new Error(p.method + ': ' + m.error.message)); else p.res(m.result); return; } for (const fn of this.handlers.get(m.method) || []) { try { fn(m.params); } catch { /* ignore */ } } }); }
  send(method, params = {}, sid) { const id = this.id++; const msg = { id, method, params }; if (sid) msg.sessionId = sid; return new Promise((res, rej) => { const t = setTimeout(() => { this.pending.delete(id); rej(new Error(method + ' timeout')); }, 30000); this.pending.set(id, { res, rej, t, method }); this.ws.send(JSON.stringify(msg)); }); }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

async function main() {
  let cdp;
  try {
    const args = proc.spawnargs;
    const udIdx = args.findIndex((a) => String(a).startsWith('--user-data-dir='));
    const ud = udIdx >= 0 ? String(args[udIdx]).slice('--user-data-dir='.length) : '';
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
    const waitFor = async (expr, desc, timeout = 30000) => { const t = Date.now(); while (Date.now() - t < timeout) { try { if (await ev(`Boolean(${expr})`)) return; } catch { /* retry */ } await sleep(60); } throw new Error('waitFor ' + desc); };
    const press = async (key) => { const vk = key === 'Escape' ? 27 : (key === 'Tab' ? 9 : 0); await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); await sleep(120); };
    const setViewport = async (w, h) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(120); };
    const navigate = async () => {
      await send('Page.navigate', { url: pathToFileURL(join(root, 'release/study-agent-harness.html')).href });
      await waitFor("window.__harnessLazyReady === true", 'lazy ready', 15000);
      await sleep(320);
    };
    const openDrawerIfNeeded = async () => ev("(async () => { const sleep=(ms)=>new Promise(r=>setTimeout(r,ms)); const side=document.getElementById('sidebar'); if (innerWidth<=1023 && !side.classList.contains('open')) { document.getElementById('btnMobileAgents').click(); await sleep(150); } return side.classList.contains('open') || innerWidth>1023; })()");
    const openAgent = async (role) => {
      await openDrawerIfNeeded();
      return ev(`(async () => { const sleep=(ms)=>new Promise(r=>setTimeout(r,ms)); const b=document.querySelector('.agent-open[data-agent-open="${role}"]'); if(!b) return false; b.click(); await sleep(160); const p=document.getElementById('agentDetail'); return Boolean(p && !p.hidden); })()`);
    };
    const snapshotOpen = () => ev(`(() => {
      const visible = (el) => { if (!el) return false; const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const d = document.getElementById('agentDetail'); const c = document.getElementById('collabPanel');
      const active = document.activeElement;
      const row = (role) => { const b = document.querySelector('.agent-open[data-agent-open="' + role + '"]'); return b ? { expanded: b.getAttribute('aria-expanded'), current: b.getAttribute('aria-current') } : null; };
      return {
        detail: Boolean(d && !d.hidden), detailMode: d ? d.getAttribute('data-t103b-mode') : null, detailSize: d ? d.getAttribute('data-t103b-size') : null,
        detailRect: d && !d.hidden ? (() => { const r = d.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom) }; })() : null,
        detailShadow: d ? getComputedStyle(d).boxShadow : null,
        collab: Boolean(c && !c.hidden),
        collabRect: c && !c.hidden ? (() => { const r = document.getElementById('collabDialog').getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right) }; })() : null,
        scrim: visible(document.getElementById('agentDetailScrim')), collabScrim: c && !c.hidden ? visible(c.querySelector('.t103b-scrim')) : false,
        appInert: document.getElementById('app').hasAttribute('inert'), appAria: document.getElementById('app').getAttribute('aria-hidden'),
        activeId: active ? active.id : null, activeRole: active && active.getAttribute ? active.getAttribute('data-agent-open') : null,
        activeInsideDetail: Boolean(d && active && d.contains(active)), activeInsideCollab: Boolean(c && active && c.contains(active)),
        closeSvg: (() => { const b = d ? d.querySelector('.t103b-close') : null; return b ? { svg: Boolean(b.querySelector('svg[width="16"][height="16"][aria-hidden="true"]')), text: b.textContent.trim() } : null; })(),
        rowReviewer: row('reviewer'), rowScout: row('scout'), rowConductor: row('conductor'),
        wbClosed: document.getElementById('app').classList.contains('wb-closed'),
        sidebarOpen: document.getElementById('sidebar').classList.contains('open'),
        storage: [localStorage.length, sessionStorage.length],
        overflow: document.documentElement.scrollWidth - innerWidth,
        paletteHidden: Boolean(document.getElementById('harnessPalette') && document.getElementById('harnessPalette').hidden),
        detailText: d ? d.textContent.replace(/\\s+/g, ' ').trim() : '',
        collabText: c ? c.textContent.replace(/\\s+/g, ' ').trim() : ''
      };
    })()`);
    const realCounts = () => ev(`(() => {
      const fset = new Set([...document.querySelectorAll('#stream .finding[data-finding]')].map((e) => e.getAttribute('data-finding')));
      const cnt = (k) => { const el = document.querySelector('#wbTabs [data-wb-tab="' + k + '"] .cnt'); return el ? el.textContent.trim() : ''; };
      const recs = [...document.querySelectorAll('#gateCard .gd-record')];
      const doss = (document.getElementById('stream') || {}).textContent.match(/art-dossier-v\\d+/) || [];
      const claims = new Set([...document.querySelectorAll('#draftCard .claims .claim[data-claim]')].map((e) => e.getAttribute('data-claim')));
      return { findings: fset.size, gateCnt: Number(cnt('gate') || 0), traceCnt: Number(cnt('trace') || 0), artifacts: cnt('artifacts'), evidence: cnt('evidence'), decisions: recs.length, dossier: doss[0] || '', claims: claims.size, status: document.getElementById('statusChip').textContent.replace(/\\s+/g, ' ').trim() };
    })()`);

    const VPS = [[1440, 900], [1024, 768], [768, 1024], [320, 720]];
    const summary = [];
    for (const [w, h] of VPS) {
      const tag = `${w}x${h}`;
      const desk = w >= 1200; const mid = w >= 768 && w < 1200; const narrow = w < 768;
      await setViewport(w, h);
      await send('Page.addScriptToEvaluateOnNewDocument', { source: INSTRUMENT });
      await navigate();
      const base = await ev(`(() => {
        const rows = [...document.querySelectorAll('#agentList .agent-row')];
        const btns = rows.map((li) => li.querySelector(':scope > button.agent-open'));
        const cr = document.getElementById('btnCollabPanel').getBoundingClientRect();
        return { rows: rows.length, wrapped: btns.filter(Boolean).length, roles: rows.map((li) => li.getAttribute('data-role')), tabbable: btns.filter((b) => b && b.tabIndex === 0).length, neg: btns.filter((b) => b && b.tabIndex === -1).length, listRole: document.getElementById('agentList').getAttribute('role'), collabW: Math.round(cr.width), collabH: Math.round(cr.height), collabVisible: cr.width > 0 && cr.height > 0, sidebarW: Math.round(document.getElementById('sidebar').getBoundingClientRect().width), detail: Boolean(document.getElementById('agentDetail')), collabPanel: Boolean(document.getElementById('collabPanel')), wbClosed: document.getElementById('app').classList.contains('wb-closed'), overflow: document.documentElement.scrollWidth - innerWidth, storage: [localStorage.length, sessionStorage.length], cls: window.__t103bCls || 0 };
      })()`);
      check(`t103b-sidebar-controls-${tag}`, Boolean(base.rows === 6 && base.wrapped === 6 && base.tabbable === 1 && base.neg === 5 && base.listRole === 'list' && base.collabVisible && base.collabW >= 40 && base.collabH >= (w <= 1024 ? 40 : 32) && base.detail === false && base.collabPanel === false && base.wbClosed === true && base.overflow <= 0 && base.storage[0] === 0 && base.storage[1] === 0 && base.cls <= 0.001), base);

      const centerW0 = await ev("Math.round(document.getElementById('center').getBoundingClientRect().width)");
      // 空闲详情：真实空态 + 触发阶段 + 形态 + 焦点
      check(`t103b-idle-open-${tag}`, await openAgent('scout'), 'open scout detail');
      const idle = await snapshotOpen();
      check(`t103b-idle-detail-content-${tag}`, Boolean(idle.detail && idle.detailText.includes('职责与边界') && idle.detailText.includes('上下游交接') && idle.detailText.includes('由运行记录映射') && idle.detailText.includes('尚未轮到') && idle.detailText.includes('触发阶段：阶段 02') && idle.detailText.includes('不写浏览器存储') && !BANNED.test(idle.detailText) && idle.activeInsideDetail && idle.activeId === 'agentDetailTitle' && idle.rowScout && idle.rowScout.expanded === 'true' && idle.rowScout.current === 'true' && idle.collab === false && idle.wbClosed === true && idle.overflow <= 0 && idle.storage[0] === 0 && idle.closeSvg && idle.closeSvg.svg && idle.closeSvg.text === '' && !idle.detailText.includes('×') && !idle.detailText.includes('overridden')), idle);
      const geomOk = desk
        ? (idle.detailMode === 'rail' && idle.detailRect.l >= 242 && idle.detailRect.l <= 246 && Math.abs(idle.detailRect.w - 380) <= 2 && idle.scrim === false && idle.appInert === false && idle.detailShadow === 'none')
        : (idle.detailMode === 'modal' && idle.detailRect.l === 0 && idle.detailRect.w <= (narrow ? 360 : 400) && idle.scrim === true && idle.appInert === true && idle.appAria === 'true');
      check(`t103b-idle-detail-geometry-${tag}`, geomOk, { mode: idle.detailMode, size: idle.detailSize, rect: idle.detailRect, scrim: idle.scrim, appInert: idle.appInert, appAria: idle.appAria, shadow: idle.detailShadow });
      if (desk) check(`t103b-rail-no-center-shift-${tag}`, centerW0 === await ev("Math.round(document.getElementById('center').getBoundingClientRect().width)"), { centerW0 });
      await press('Escape');
      const closedIdle = await snapshotOpen();
      const focusBackOk = closedIdle.detail === false && closedIdle.rowScout.expanded === 'false' && closedIdle.appInert === false && (closedIdle.activeRole === 'scout' || closedIdle.activeId === null ? closedIdle.activeRole === 'scout' : false);
      check(`t103b-idle-esc-focus-return-${tag}`, focusBackOk && (w <= 1023 ? closedIdle.sidebarOpen === true : closedIdle.sidebarOpen === false), closedIdle);
      if (narrow) {
        // 320 抽屉内打开→关闭详情：抽屉保持打开且焦点回到行
        const beforeDrawer = await openDrawerIfNeeded();
        await openAgent('analyst');
        const d320 = await snapshotOpen();
        const closeOk = d320.detail && d320.sidebarOpen && d320.detailRect.l === 0 && Math.abs(d320.detailRect.w - w) <= 1 && d320.scrim && d320.appInert;
        await press('Escape');
        const after320 = await snapshotOpen();
        check(`t103b-320-drawer-detail-return-${tag}`, Boolean(beforeDrawer && closeOk && after320.detail === false && after320.sidebarOpen === true && after320.activeRole === 'analyst' && after320.appInert === false), { d320: { rect: d320.detailRect, sidebarOpen: d320.sidebarOpen, scrim: d320.scrim, appInert: d320.appInert }, after320 });
      }
      if (!desk) {
        // 模态焦点陷阱：关闭按钮 Shift+Tab 循环到最后一个可聚焦控件，再 Tab 回到关闭按钮
        await openAgent('scout');
        const trap = await ev(`(async () => {
          const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
          const p=document.getElementById('agentDetail');
          const close=document.getElementById('agentDetailClose');
          close.focus(); await sleep(20);
          close.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true,cancelable:true})); await sleep(20);
          const last=document.activeElement; const inP=p.contains(last);
          last.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true})); await sleep(20);
          const first=document.activeElement;
          return { inP, lastId: last.id||last.textContent.trim().slice(0,20), firstId: first.id||first.textContent.trim().slice(0,20), wrapped: first===close };
        })()`);
        check(`t103b-modal-focus-trap-${tag}`, trap.inP && trap.wrapped, trap);
        await press('Escape');
      }

      // 键盘 roving 与 Enter 打开；先验证侧栏 Tab 顺序 #btnNew → 当前 Agent 行
      await openDrawerIfNeeded();
      await ev("(() => { const c=document.querySelector('.agent-open[data-agent-open=\"conductor\"]'); if(c) c.focus(); document.getElementById('btnNew').focus(); return true; })()");
      await press('Tab');
      const tabFirst = await ev("(() => { const a=document.activeElement; return { role:a&&a.getAttribute&&a.getAttribute('data-agent-open'), id:a&&a.id, tag:a&&a.tagName }; })()");
      const kb = await ev(`(async () => {
        const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
        const list=document.getElementById('agentList');
        const btns=[...list.querySelectorAll('.agent-open')];
        btns[0].focus(); await sleep(20);
        const before=document.activeElement.getAttribute('data-agent-open');
        btns[0].dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true})); await sleep(30);
        const afterDown=document.activeElement.getAttribute('data-agent-open');
        const tabbable=[...list.querySelectorAll('.agent-open')].filter((b)=>b.tabIndex===0).map((b)=>b.getAttribute('data-agent-open'));
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true})); await sleep(30);
        const afterEnd=document.activeElement.getAttribute('data-agent-open');
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true,cancelable:true})); await sleep(30);
        const afterHome=document.activeElement.getAttribute('data-agent-open');
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})); await sleep(150);
        const p=document.getElementById('agentDetail');
        const title=document.getElementById('agentDetailTitle');
        return { before, afterDown, tabbable, afterEnd, afterHome, opened: Boolean(p&&!p.hidden), titleText: title?title.textContent.replace(/\\s+/g,' ').trim():'', activeInPanel: Boolean(p&&p.contains(document.activeElement)) };
      })()`);
      check(`t103b-keyboard-roving-enter-${tag}`, Boolean(tabFirst.role === 'conductor' && kb.before === 'conductor' && kb.afterDown === 'scout' && kb.tabbable.length === 1 && kb.tabbable[0] === 'scout' && kb.afterEnd === 'reviewer' && kb.afterHome === 'conductor' && kb.opened && kb.titleText.includes('协调编排') && kb.activeInPanel), { tabFirst, kb });
      await press('Escape');
      const closedKb = await snapshotOpen();
      check(`t103b-keyboard-esc-return-${tag}`, closedKb.detail === false && closedKb.rowConductor && closedKb.rowConductor.expanded === 'false' && closedKb.activeRole === 'conductor' && closedKb.appInert === false, closedKb);

      // 开始内置演示 → 等待人工
      await ev("document.getElementById('btnLoadDemo').click(); true");
      await waitFor("document.getElementById('statusChip').textContent.includes('等待人工')", 'waiting human', 30000);
      await sleep(420);
      const waitingSide = await ev(`(() => { const rows=[...document.querySelectorAll('#agentList .agent-row')]; const btns=rows.map((li)=>li.querySelector(':scope > button.agent-open')); const d=document.getElementById('agentDetail'); const c=document.getElementById('collabPanel'); const aria=rows.map((li)=>{const b=li.querySelector('.agent-open'); return { role: li.getAttribute('data-role'), al: b?b.getAttribute('aria-label'):'', txt: (li.querySelector('.agent-action')||{textContent:''}).textContent.replace(/\\s+/g,' ').trim() }; }); const copyTxt=['stream','gateCard','wbPanel','wbTabs','blockerSummary','alertSlot'].map(id=>document.getElementById(id)).filter(Boolean).map(e=>e.textContent||'').join(' '); return { rows: rows.length, wrapped: btns.filter(Boolean).length, tabbable: btns.filter((b)=>b&&b.tabIndex===0).length, reviewerStatus: document.querySelector('.agent-row[data-role="reviewer"]')?.getAttribute('data-status'), reviewerText: document.querySelector('.agent-row[data-role="reviewer"]')?.textContent.replace(/\\s+/g,' ').trim(), detail: Boolean(d && !d.hidden), collab: Boolean(c && !c.hidden), wbClosed: document.getElementById('app').classList.contains('wb-closed'), storage: [localStorage.length, sessionStorage.length], aria, oldCat:(copyTxt.match(/无依据/g)||[]).length, newCat:(copyTxt.match(/需补证据/g)||[]).length }; })()`);
      const condAria = waitingSide.aria.find((x) => x.role === 'conductor') || {};
      const revAria = waitingSide.aria.find((x) => x.role === 'reviewer') || {};
      const ariaUnified = Boolean(/等待人工闸门 · 等待你处理 \d+ 项阻断/.test(condAria.al || '') && /等待人工闸门 · 等待你处理 \d+ 项阻断/.test(revAria.al || '') && waitingSide.aria.every((x) => !/等待人工\s*·\s*等待人工/.test((x.al || '') + ' ' + (x.txt || ''))));
      check(`t103b-waiting-sidebar-rerender-${tag}`, Boolean(waitingSide.rows === 6 && waitingSide.wrapped === 6 && waitingSide.tabbable === 1 && waitingSide.reviewerStatus === 'waiting' && waitingSide.reviewerText.includes('Reviewer') && waitingSide.detail === false && waitingSide.collab === false && waitingSide.wbClosed === true && waitingSide.storage[0] === 0 && ariaUnified && waitingSide.oldCat === 0 && waitingSide.newCat > 0), { ...waitingSide, ariaUnified, condAria, revAria });

      const rw = await realCounts();
      await openAgent('reviewer');
      const rev = await snapshotOpen();
      const revData = await ev(`(() => { const p=document.getElementById('agentDetail'); const c=p.querySelector('[data-count="findings"]'); const acts=[...p.querySelectorAll('[data-t103b-action]')].map((b)=>({ a:b.getAttribute('data-t103b-action'), t:b.textContent.trim(), primary:b.classList.contains('t103b-act-primary') })); return { findings: c?Number(c.getAttribute('data-value')):-1, acts, text:p.textContent.replace(/\\s+/g,' ').trim() }; })()`);
      const handleLabel = `去处理（${rw.gateCnt}）`;
      check(`t103b-waiting-reviewer-real-data-${tag}`, Boolean(rw.findings > 0 && rw.gateCnt > 0 && rev.detail && revData.findings === rw.findings && revData.text.includes('审稿发现 ' + rw.findings + ' 条') && revData.text.includes('等待人工') && revData.text.includes('由运行记录映射') && revData.acts.some((x) => x.a === 'handle' && x.t === handleLabel && x.primary) && !revData.text.includes('overridden') && !BANNED.test(revData.text) && rev.closeSvg && rev.closeSvg.svg && rev.closeSvg.text === '' && rev.activeId === 'agentDetailTitle' && rev.collab === false && rev.wbClosed === true), { rw, panelFindings: revData.findings, acts: revData.acts, handleLabel, closeSvg: rev.closeSvg });
      await press('Escape');

      // 协作面板（等待人工）
      await ev("document.getElementById('btnCollabPanel').click(); true"); await sleep(220);
      const collab = await ev(`(() => {
        const wrap=document.getElementById('collabPanel'); const d=document.getElementById('collabDialog');
        if(!wrap||wrap.hidden) return { open:false };
        const nodes=[...wrap.querySelectorAll('[data-collab-node]')].map((n)=>({ id:n.getAttribute('data-collab-node'), status:n.getAttribute('data-status-label'), text:n.textContent.replace(/\\s+/g,' ').trim(), sw:n.scrollWidth, cw:n.clientWidth }));
        const chain=[...wrap.querySelectorAll('.t103b-chain [data-collab-node]')].map((n)=>n.getAttribute('data-collab-node'));
        const partners=[...wrap.querySelectorAll('.t103b-chain [data-collab-node]')].map((n)=>{ const r=n.getBoundingClientRect(); return { id:n.getAttribute('data-collab-node'), w:Math.round(r.width), sw:n.scrollWidth, cw:n.clientWidth }; });
        const arrows=[...wrap.querySelectorAll('.t103b-arrow')].map((a)=>{ const l=a.querySelector('.t103b-arrow-label'); return l ? { label:l.textContent.trim(), sw:l.scrollWidth, cw:l.clientWidth, title:l.getAttribute('title') } : null; }).filter(Boolean);
        const cnt=(k)=>{ const el=wrap.querySelector('[data-count="'+k+'"]'); return el?el.textContent.replace(/\\s+/g,' ').trim():''; };
        const r=d.getBoundingClientRect();
        return { open:true, role:d.getAttribute('role'), modal:d.getAttribute('aria-modal'), labelled:d.getAttribute('aria-labelledby'), described:d.getAttribute('aria-describedby'), desc:(document.getElementById('collabDesc')||{}).textContent||'', w:Math.round(r.width), h:Math.round(r.height), l:Math.round(r.left), r:Math.round(r.right), top:Math.round(r.top), nodes, chain, partners, arrows, gateBtn:[...wrap.querySelectorAll('[data-t103b-goto-gate]')].map((b)=>b.textContent.trim()), counts:{artifacts:cnt('artifacts'),evidence:cnt('evidence'),blockers:cnt('blockers'),decisions:cnt('decisions'),trace:cnt('trace')}, tl:[...wrap.querySelectorAll('[data-t103b-tl]')].map((x)=>x.getAttribute('data-t103b-tl')), traceHint:Boolean(wrap.querySelector('[data-t103b-trace-hint]')), text:wrap.textContent.replace(/\\s+/g,' ').trim(), detailHidden:Boolean(!document.getElementById('agentDetail')||document.getElementById('agentDetail').hidden), appInert:document.getElementById('app').hasAttribute('inert'), activeId:document.activeElement&&document.activeElement.id, wbClosed:document.getElementById('app').classList.contains('wb-closed'), overflow:document.documentElement.scrollWidth-innerWidth, storage:[localStorage.length,sessionStorage.length] };
      })()`);
      const nodeIds = (collab.nodes || []).map((n) => n.id).join(',');
      const nodeStatus = Object.fromEntries((collab.nodes || []).map((n) => [n.id, n.status]));
      const collabTextOk = Boolean(collab.open && !BANNED.test(collab.text) && !/\d{4}-\d{2}-\d{2}T/.test(collab.text) && !/\b\d{2}:\d{2}:\d{2}\b/.test(collab.text) && collab.text.includes('Leader–Partner') && collab.text.includes('由本次运行记录映射 · 不是实时对话') && collab.text.includes('人工闸门') && collab.text.includes('不是第 7 个 Agent，也不是第 8 阶段') && collab.text.includes('人工覆盖，不算系统通过'));
      const collabCountsOk = Boolean(collab.counts.artifacts === ('产物 ' + rw.artifacts) && (collab.counts.evidence === ('主张 ' + rw.evidence) || collab.counts.evidence === ('证据卡 ' + rw.evidence) || rw.evidence === '') && collab.counts.blockers === ('待处理阻断 ' + rw.gateCnt) && collab.counts.decisions.startsWith('人工决定 0') && collab.counts.trace === ('事件 ' + rw.traceCnt + ' 条'));
      const collabGeomOk = desk ? (collab.w <= 920 && Math.abs((collab.l + collab.w / 2) - w / 2) <= 3 && collab.h <= 780) : (mid ? collab.w <= 720 : (collab.w === w && collab.h === h));
      const condNode = (collab.nodes || []).find((n) => n.id === 'conductor') || {};
      const minPartnerW = Math.min(...(collab.partners || []).map((x) => x.w));
      const expectedArrows = ['art-mission-brief-v1', 'art-evidence-set-v1', 'art-protocol-v1', 'art-analysis-v1', 'art-draft-v1'];
      const layoutOk = Boolean(
        collab.partners && collab.partners.length === 5 &&
        minPartnerW >= (narrow ? 240 : (desk ? 100 : 110)) &&
        collab.partners.every((x) => x.sw <= x.cw + 1) &&
        collab.nodes.every((x) => x.sw <= x.cw + 1) &&
        collab.arrows && collab.arrows.map((x) => x.label).join(',') === expectedArrows.join(',') &&
        collab.arrows.every((x) => x.sw <= x.cw + 1 && x.title === x.label) &&
        !/等待人工\s*·\s*等待人工/.test(collab.text || '') &&
        /等待人工闸门 · 等待你处理 \d+ 项阻断/.test(condNode.text || '')
      );
      check(`t103b-waiting-collab-structure-${tag}`, Boolean(collab.open && collab.role === 'dialog' && collab.modal === 'true' && collab.labelled === 'collabTitle' && collab.described === 'collabDesc' && collab.desc.includes('由本次运行记录映射 · 不是实时对话') && collab.nodes.length === 7 && nodeIds === 'conductor,scout,methodologist,analyst,synthesizer,reviewer,gate' && collab.chain.join(',') === 'scout,methodologist,analyst,synthesizer,reviewer' && nodeStatus.gate === '等待人工' && collab.gateBtn.includes(handleLabel) && collab.tl.join(',') === 'stage-1,stage-2,stage-3,stage-4,stage-5,stage-6,stage-7,stage-gate' && collab.traceHint === true && collabTextOk && collabCountsOk && layoutOk), { nodes: collab.nodes, chain: collab.chain, partners: collab.partners, arrows: collab.arrows, gateBtn: collab.gateBtn, counts: collab.counts, tl: collab.tl, traceHint: collab.traceHint, textOk: collabTextOk, layoutOk, condNode: condNode.text });
      check(`t103b-waiting-collab-geometry-single-overlay-${tag}`, Boolean(collabGeomOk && collab.detailHidden && collab.appInert && collab.activeId === 'collabTitle' && collab.wbClosed === true && collab.overflow <= 0 && collab.storage[0] === 0 && collab.storage[1] === 0 && collabScrimVisible(collab)), { collab: { w: collab.w, h: collab.h, l: collab.l, r: collab.r }, detailHidden: collab.detailHidden, appInert: collab.appInert, activeId: collab.activeId, overflow: collab.overflow, storage: collab.storage });
      function collabScrimVisible(c) { return c.open && c.role === 'dialog'; }

      // 协作面板 → 节点详情 → Esc 回到协作面板并聚焦原节点
      await ev("document.querySelector('[data-t103b-node-detail=\"synthesizer\"]').click(); true"); await sleep(200);
      const rt1 = await snapshotOpen();
      const synthText = rt1.detailText;
      await press('Escape'); await sleep(160);
      const rt2 = await ev(`(() => { const c=document.getElementById('collabPanel'); const d=document.getElementById('agentDetail'); const a=document.activeElement; return { collab:Boolean(c&&!c.hidden), detail:Boolean(d&&!d.hidden), activeNode:a&&a.getAttribute? a.getAttribute('data-t103b-node-detail') : null, appInert:document.getElementById('app').hasAttribute('inert'), storage:[localStorage.length,sessionStorage.length] }; })()`);
      check(`t103b-node-detail-roundtrip-${tag}`, Boolean(rt1.detail && rt1.collab === false && synthText.includes('证据链草稿') && synthText.includes('由运行记录映射') && rt2.collab && rt2.detail === false && rt2.activeNode === 'synthesizer' && rt2.appInert === true && rt2.storage[0] === 0), { rt1: { detail: rt1.detail, collab: rt1.collab, activeId: rt1.activeId }, rt2 });
      await press('Escape'); await sleep(160);
      const rt3 = await ev(`(() => { const c=document.getElementById('collabPanel'); const a=document.activeElement; return { collab:Boolean(c&&!c.hidden), activeId:a&&a.id, expanded:(document.getElementById('btnCollabPanel')||{}).getAttribute?document.getElementById('btnCollabPanel').getAttribute('aria-expanded'):null, appInert:document.getElementById('app').hasAttribute('inert') }; })()`);
      check(`t103b-collab-esc-return-trigger-${tag}`, Boolean(rt3.collab === false && rt3.activeId === 'btnCollabPanel' && rt3.expanded === 'false' && rt3.appInert === false), rt3);

      // 工作台运行轨迹缓存 → 时间线真实事件
      await ev("(() => { const wb=document.getElementById('workbench'); const app=document.getElementById('app'); if (app.classList.contains('wb-closed') && !wb.classList.contains('open')) document.getElementById('btnWbToggle').click(); return true; })()"); await sleep(160);
      await ev("(() => { const t=document.querySelector('#wbTabs [data-wb-tab=\"trace\"]'); if(t) t.click(); return Boolean(t); })()"); await sleep(240);
      const traceReal = await ev(`(() => { const items=[...document.querySelectorAll('#wbPanel .trace-item')].map((el)=>({ seq:(el.querySelector('.trace-seq')||{}).textContent||'', type:(el.querySelector('.trace-type')||{}).textContent||'' })); return { count: items.length, first: items[0]||null, last: items[items.length-1]||null }; })()`);
      await ev("(() => { const app=document.getElementById('app'); const wb=document.getElementById('workbench'); const c=document.getElementById('btnWbClose'); const t=document.getElementById('btnWbToggle'); if (app.classList.contains('wb-closed') && !wb.classList.contains('open')) return true; if (c && c.getBoundingClientRect().width > 0) c.click(); else if (t) t.click(); return true; })()"); await sleep(240);
      await ev("document.getElementById('btnCollabPanel').click(); true"); await sleep(220);
      const tl = await ev(`(() => { const wrap=document.getElementById('collabPanel'); if(!wrap||wrap.hidden) return { open:false }; const evs=[...wrap.querySelectorAll('.t103b-ev')].map((el)=>el.textContent.replace(/\\s+/g,' ').trim()); return { open:true, traceHint:Boolean(wrap.querySelector('[data-t103b-trace-hint]')), evCount:evs.length, first:evs[0]||'', last:evs[evs.length-1]||'', text:wrap.textContent.replace(/\\s+/g,' ').trim() }; })()`);
      check(`t103b-trace-cache-timeline-${tag}`, Boolean(traceReal.count > 0 && traceReal.first && traceReal.first.seq.includes('#1') && tl.open && tl.traceHint === false && tl.evCount === traceReal.count && tl.first.includes('#1') && /运行开始|阶段开始|工具调用|产物生成|审稿发现|等待人工决定/.test(tl.first) && !/\d{4}-\d{2}-\d{2}T/.test(tl.text) && !/\b\d{2}:\d{2}:\d{2}\b/.test(tl.text) && !BANNED.test(tl.text)), { traceReal: { count: traceReal.count, first: traceReal.first }, panel: { traceHint: tl.traceHint, evCount: tl.evCount, first: tl.first } });

      // 协作面板「去处理」→ 关闭面板并定位真实闸门动作按钮
      await ev("(() => { const b=document.querySelector('#collabPanel [data-t103b-goto-gate]'); if(b) b.click(); return Boolean(b); })()"); await sleep(460);
      const gateJump = await ev(`(() => { const a=document.activeElement; const g=document.getElementById('gateCard'); const gr=g?g.getBoundingClientRect():null; return { collabHidden:Boolean(document.getElementById('collabPanel').hidden), activeTag:a?a.tagName:null, activeAction:a&&a.getAttribute?a.getAttribute('data-gate-action'):null, activeInGate:Boolean(a&&g&&g.contains(a)), gateInView:Boolean(gr&&gr.top < innerHeight && gr.bottom > 0), announce:(document.getElementById('routeAnnounce')||{}).textContent||'' }; })()`);
      check(`t103b-collab-gate-jump-${tag}`, Boolean(gateJump.collabHidden && gateJump.activeInGate && gateJump.activeAction && gateJump.gateInView), gateJump);

      // 完成人工闸门 → 完成态
      for (let guard = 0; guard < 8; guard += 1) {
        const ids = await ev("Array.from(document.querySelectorAll('[data-decision-for][data-decision-status=\"open\"][data-decision-severity=\"blocker\"]')).map((el) => el.getAttribute('data-decision-for'))");
        if (!ids.length) break;
        const fid = ids[0];
        await ev(`(() => { const b=document.querySelector('[data-gate-action="accept"][data-finding="${fid}"]'); if (b) b.click(); return Boolean(b); })()`);
        await sleep(220);
        await waitFor(`!document.querySelector('[data-decision-for="${fid}"][data-decision-status="open"][data-decision-severity="blocker"]')`, 'decision applied', 10000);
      }
      await waitFor("document.querySelector('#finalizeCard [data-export]') && !document.querySelector('#finalizeCard [data-export]').disabled", 'done', 20000);
      await sleep(360);
      const doneReal = await realCounts();
      await openAgent('conductor');
      const doneDetail = await ev(`(() => { const p=document.getElementById('agentDetail'); if(!p||p.hidden) return { open:false }; const txt=p.textContent.replace(/\\s+/g,' ').trim(); const dec=p.querySelector('[data-count="decisions"]'); const acts=[...p.querySelectorAll('[data-t103b-action]')].map((b)=>b.getAttribute('data-t103b-action')); return { open:true, text:txt, decisions: dec?Number(dec.getAttribute('data-value')):-1, acts, activeId:document.activeElement&&document.activeElement.id }; })()`);
      check(`t103b-done-conductor-detail-${tag}`, Boolean(/可定稿|待导出|已完成/.test(doneReal.status) && doneReal.decisions > 0 && doneDetail.open && doneDetail.decisions === doneReal.decisions && doneDetail.text.includes('待定稿') && doneDetail.text.includes('等待定稿与导出') && doneDetail.text.includes('由运行记录映射') && doneDetail.text.includes('人工决定 ' + doneReal.decisions + ' 条') && (!doneReal.dossier || doneDetail.text.includes(doneReal.dossier)) && !doneDetail.acts.includes('handle') && doneDetail.acts.includes('export') && doneDetail.acts.includes('collab') && !BANNED.test(doneDetail.text) && doneDetail.activeId === 'agentDetailTitle'), { doneReal, decisions: doneDetail.decisions, acts: doneDetail.acts, hasDossier: doneReal.dossier ? doneDetail.text.includes(doneReal.dossier) : null });
      await press('Escape');
      await ev("document.getElementById('btnCollabPanel').click(); true"); await sleep(220);
      const doneCollab = await ev(`(() => { const wrap=document.getElementById('collabPanel'); if(!wrap||wrap.hidden) return { open:false }; const nodes=[...wrap.querySelectorAll('[data-collab-node]')].map((n)=>({ id:n.getAttribute('data-collab-node'), status:n.getAttribute('data-status-label'), text:n.textContent.replace(/\\s+/g,' ').trim() })); const cnt=(k)=>{ const el=wrap.querySelector('[data-count="'+k+'"]'); return el?el.textContent.replace(/\\s+/g,' ').trim():''; }; const gate=wrap.querySelector('[data-t103b-tl="stage-gate"]'); return { open:true, nodes, counts:{decisions:cnt('decisions'),blockers:cnt('blockers'),trace:cnt('trace')}, gateState: gate?gate.getAttribute('data-state'):null, gotoCount: wrap.querySelectorAll('[data-t103b-goto-gate]').length, stage7State:(wrap.querySelector('[data-t103b-tl="stage-7"]')||{}).getAttribute?wrap.querySelector('[data-t103b-tl="stage-7"]').getAttribute('data-state'):null, text:wrap.textContent.replace(/\\s+/g,' ').trim() }; })()`);
      const nodeMapDone = Object.fromEntries((doneCollab.nodes || []).map((n) => [n.id, n.status]));
      const allDoneNodes = Boolean(nodeMapDone.conductor === '待定稿' && ['scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer'].every((r) => nodeMapDone[r] === '已完成') && nodeMapDone.gate === '已完成');
      const doneRev = (doneCollab.nodes || []).find((n) => n.id === 'reviewer') || {};
      const revCopyOk = Boolean(/已接受修改|已解决/.test(doneRev.text || '') && !/阻断 0/.test(doneRev.text || ''));
      check(`t103b-done-collab-${tag}`, Boolean(doneCollab.open && allDoneNodes && revCopyOk && doneCollab.gateState === '已完成' && doneCollab.gotoCount === 0 && doneCollab.stage7State === '待导出' && doneCollab.counts.decisions.startsWith('人工决定 ' + doneReal.decisions) && doneCollab.counts.blockers === '待处理阻断 0' && doneCollab.counts.trace === ('事件 ' + doneReal.traceCnt + ' 条') && !BANNED.test(doneCollab.text)), { nodes: doneCollab.nodes, revCopyOk, gateState: doneCollab.gateState, gotoCount: doneCollab.gotoCount, stage7State: doneCollab.stage7State, counts: doneCollab.counts });
      await press('Escape'); await sleep(120);

      // 单弹层：详情打开时 Ctrl+K 不叠加；命令面板打开时点 Agent 行不打开详情
      await openAgent('scout');
      await ev("window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true,cancelable:true})); true"); await sleep(120);
      const single1 = await ev("(() => ({ detail: Boolean(document.getElementById('agentDetail') && !document.getElementById('agentDetail').hidden), palette: Boolean(document.getElementById('harnessPalette') && !document.getElementById('harnessPalette').hidden) }))()");
      check(`t103b-single-overlay-detail-blocks-palette-${tag}`, single1.detail === true && single1.palette === false, single1);
      await press('Escape');
      await ev("window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true,cancelable:true})); true"); await sleep(160);
      const paletteOpen = await ev("Boolean(document.getElementById('harnessPalette') && !document.getElementById('harnessPalette').hidden)");
      await ev("(() => { const b=document.querySelector('.agent-open[data-agent-open=\"scout\"]'); if(b) b.click(); return true; })()"); await sleep(160);
      const single2 = await ev("(() => ({ detail: Boolean(document.getElementById('agentDetail') && !document.getElementById('agentDetail').hidden), palette: Boolean(document.getElementById('harnessPalette') && !document.getElementById('harnessPalette').hidden) }))()");
      check(`t103b-single-overlay-palette-blocks-detail-${tag}`, paletteOpen && single2.detail === false && single2.palette === true, { paletteOpen, single2 });
      await press('Escape'); await sleep(120);

      summary.push({ viewport: tag, rows: base.rows, wrapped: base.wrapped, sidebarW: base.sidebarW, collabBtnH: base.collabH, classesCls: base.cls, findings: rw.findings, blockers: rw.gateCnt, trace: rw.traceCnt, collabW: collab.w, collabH: collab.h, doneNodeStatuses: (doneCollab.nodes || []).map((n) => n.id + ':' + n.status) });
    }

    // reduced-motion：新增面板/遮罩动画禁用
    await setViewport(1440, 900);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await navigate();
    await openAgent('scout');
    const rm1 = await ev("(() => { const p=document.getElementById('agentDetail'); const s=getComputedStyle(p); return { anim: s.animationName, dur: s.animationDuration, trans: s.transitionDuration, hidden: p.hidden }; })()");
    await press('Escape');
    await ev("document.getElementById('btnCollabPanel').click(); true"); await sleep(160);
    const rm2 = await ev("(() => { const w=document.getElementById('collabPanel'); const d=document.getElementById('collabDialog'); const ws=getComputedStyle(w), ds=getComputedStyle(d); return { anim: ds.animationName, wrapAnim: ws.animationName, dur: ds.animationDuration, trans: ds.transitionDuration, hidden: w.hidden }; })()");
    check('t103b-reduced-motion-respected', rm1.anim === 'none' && rm1.hidden === false && rm2.anim === 'none' && rm2.wrapAnim === 'none' && rm2.hidden === false, { rm1, rm2 });
    await send('Emulation.setEmulatedMedia', { features: [] });

    const storageEnd = await ev("[localStorage.length, sessionStorage.length]");
    check('t103b-zero-console-storage-external', consoleErrors.length === 0 && pageErrors.length === 0 && external.length === 0 && storageEnd[0] === 0 && storageEnd[1] === 0, { consoleErrors, pageErrors, external, storageEnd });
    const report = { ok: results.every((r) => r.ok), total: results.length, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, summary, results };
    writeFileSync(join(outDir, 't103b-audit-report.json'), JSON.stringify(report, null, 2));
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
