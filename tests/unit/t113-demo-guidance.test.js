// T-113 演示分步指引契约与行为测试（纯增量；含最小 DOM + 受控时钟执行真实 initT108Embed 源码）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const PANEL_TEXTS = [
  '1/3 · 6 角色分工与证据',
  '2/3 · 人工闸门拍板定稿',
  '3/3 · 产物版本留存',
  '3/3 · 主张证据对应',
  '3/3 · 审稿阻断同步',
  '3/3 · 回放复算只读'
];
const TAB_ORDER = ['artifacts', 'evidence', 'gate', 'trace'];
const TAB_LABELS = { artifacts: '产物', evidence: '证据与主张', gate: '审稿闸门', trace: '运行轨迹' };

function extractInitSource(src) {
  const start = src.indexOf('  function initT108Embed() {');
  assert.ok(start >= 0, '存在 function initT108Embed()');
  const end = src.indexOf('\n  function boot()', start);
  assert.ok(end > start, 'initT108Embed 后紧跟 boot()');
  return src.slice(start, end);
}

function matchSimple(el, simple) {
  if (!el || !el.tagName) return false;
  const tag = simple.match(/^[A-Za-z][\w-]*/);
  if (tag && el.tagName !== tag[0].toLowerCase()) return false;
  for (const m of simple.matchAll(/#([\w-]+)/g)) if (el.id !== m[1]) return false;
  for (const m of simple.matchAll(/\.([\w-]+)/g)) if (!el.classList.contains(m[1])) return false;
  for (const m of simple.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) {
    if (!el.hasAttribute(m[1])) return false;
    if (m[2] !== undefined && el.getAttribute(m[1]) !== m[2]) return false;
  }
  return true;
}

function matchesSelector(el, selector, stopAt) {
  return selector.split(',').some((group) => {
    const parts = group.trim().split(/\s+/).filter(Boolean);
    if (!parts.length || !matchSimple(el, parts[parts.length - 1])) return false;
    let cur = el.parentNode;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && cur !== stopAt && !matchSimple(cur, parts[i])) cur = cur.parentNode;
      if (!cur || cur === stopAt) return false;
      cur = cur.parentNode;
    }
    return true;
  });
}

class FakeClassList {
  constructor(el, init = '') { this.el = el; this.set = new Set(String(init).split(/\s+/).filter(Boolean)); }
  add(...cs) { cs.forEach((c) => this.set.add(c)); }
  remove(...cs) { cs.forEach((c) => this.set.delete(c)); }
  toggle(c, force) { const on = force === undefined ? !this.set.has(c) : !!force; if (on) this.set.add(c); else this.set.delete(c); return on; }
  contains(c) { return this.set.has(c); }
  toString() { return [...this.set].join(' '); }
}

class FakeElement {
  constructor(tag, id = '', cls = '') {
    this.tagName = String(tag).toLowerCase();
    this.id = id;
    this.attributes = new Map();
    this.dataset = {};
    this.style = {};
    this.classList = new FakeClassList(this, cls);
    this.children = [];
    this.parentNode = null;
    this.textContent = '';
    this.disabled = false;
    this.hidden = false;
    this._listeners = {};
    this._rect = null;
    if (cls) this.attributes.set('class', cls);
  }
  appendChild(ch) {
    if (ch.parentNode) ch.parentNode.removeChild(ch);
    this.children.push(ch);
    ch.parentNode = this;
    return ch;
  }
  removeChild(ch) {
    const i = this.children.indexOf(ch);
    if (i >= 0) this.children.splice(i, 1);
    ch.parentNode = null;
    return ch;
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
    if (k === 'class') this.classList = new FakeClassList(this, String(v));
    if (k.startsWith('data-')) {
      const key = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[key] = String(v);
    }
  }
  getAttribute(k) {
    if (k === 'class') return this.classList.toString();
    return this.attributes.has(k) ? this.attributes.get(k) : null;
  }
  hasAttribute(k) { return k === 'class' ? this.classList.toString().length > 0 : this.attributes.has(k); }
  removeAttribute(k) { this.attributes.delete(k); if (k === 'class') this.classList = new FakeClassList(this, ''); }
  addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); }
  contains(node) { for (let p = node; p; p = p.parentNode) if (p === this) return true; return false; }
  closest(sel) { for (let p = this; p && p.tagName; p = p.parentNode) if (matchesSelector(p, sel)) return p; return null; }
  matches(sel) { return matchesSelector(this, sel); }
  querySelectorAll(sel) { return queryAll(this, sel); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getBoundingClientRect() {
    if (this._rect) return typeof this._rect === 'function' ? this._rect() : this._rect;
    return { top: 0, left: 0, width: 100, height: 20, right: 100, bottom: 20 };
  }
  focus() { this.ownerDocument.activeElement = this; }
  click() { if (!this.disabled) dispatch(this.ownerDocument, this, 'click'); }
}

function walk(rootEl, fn) {
  fn(rootEl);
  for (const c of [...rootEl.children]) walk(c, fn);
}

function queryAll(rootEl, selector) {
  const out = [];
  const isDoc = rootEl === rootEl.ownerDocument;
  if (!isDoc && matchesSelector(rootEl, selector)) out.push(rootEl);
  const scope = isDoc ? rootEl.documentElement : rootEl;
  if (isDoc) walk(scope, (el) => { if (matchesSelector(el, selector)) out.push(el); });
  else for (const c of rootEl.children) walk(c, (el) => { if (matchesSelector(el, selector)) out.push(el); });
  return out;
}

function dispatch(doc, target, type, extra = {}) {
  const ev = { type, target, key: undefined, defaultPrevented: false, _stopped: false, ...extra, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this._stopped = true; } };
  for (const fn of [...(doc._listeners[type + ':capture'] || [])]) { fn.call(doc, ev); if (ev._stopped) return ev; }
  if (target && target._listeners && target._listeners[type]) {
    for (const fn of [...target._listeners[type]]) { fn.call(target, ev); if (ev._stopped) return ev; }
  }
  for (const fn of [...(doc._listeners[type + ':bubble'] || [])]) { fn.call(doc, ev); if (ev._stopped) return ev; }
  return ev;
}

function createClock() {
  let now = 0, seq = 1;
  const timers = new Map();
  return {
    now: () => now,
    pending: () => timers.size,
    setTimeout(fn, ms = 0) { const id = seq++; timers.set(id, { due: now + Number(ms), fn, iv: 0 }); return id; },
    setInterval(fn, ms = 0) { const id = seq++; timers.set(id, { due: now + Number(ms), fn, iv: Math.max(1, Number(ms)) }); return id; },
    clear(id) { timers.delete(id); },
    tick(ms) {
      const target = now + ms;
      let guard = 0;
      while (true) {
        let nextId = null, next = null;
        for (const [id, t] of timers) {
          if (t.due <= target && (!next || t.due < next.due || (t.due === next.due && id < nextId))) { next = t; nextId = id; }
        }
        if (!next) break;
        if (++guard > 20000) throw new Error('定时器泄漏：单次推进内触发超过 20,000 次回调');
        now = next.due;
        if (next.iv) next.due += next.iv;
        else timers.delete(nextId);
        next.fn();
      }
      now = target;
    }
  };
}

function createEnv({ width = 768, search = '?embed=1', rm = false, pathname = '' } = {}) {
  const clock = createClock();
  const doc = new FakeElement('document');
  doc.ownerDocument = doc;
  doc._listeners = {};
  doc.addEventListener = (type, fn, opts) => { (doc._listeners[type + (opts === true || (opts && opts.capture) ? ':capture' : ':bubble')] ||= []).push(fn); };
  doc.createElement = (tag) => new FakeElement(tag);

  const html = new FakeElement('html');
  html.dataset = {};
  doc.documentElement = html;
  const body = new FakeElement('body');
  doc.body = body;
  html.appendChild(body);
  const make = (tag, id, parent, cls = '') => { const e = new FakeElement(tag, id, cls); e.ownerDocument = doc; parent.appendChild(e); return e; };
  const rawMake = (tag, id, parent, cls = '') => make(tag, id, parent, cls);

  const app = make('div', 'app', body, 'app wb-closed');
  const center = make('div', 'center', app);
  const stages = make('ol', 'stages', center, 'stages');
  const statusChip = make('span', 'statusChip', center);
  statusChip.textContent = '待运行';
  const stream = make('div', 'stream', center);
  stream._rect = { top: 106, left: 0, width: Math.min(width, 600), height: 500, right: 600, bottom: 606 };
  const streamInner = make('div', 'streamInner', stream);
  const btnLoadDemo = make('button', 'btnLoadDemo', streamInner);
  const btnPause = make('button', 'btnPause', streamInner);
  const btnStep = make('button', 'btnStep', streamInner);
  const btnReset = make('button', 'btnReset', center);
  const btnWbToggle = make('button', 'btnWbToggle', center);
  btnWbToggle.setAttribute('aria-expanded', 'false');

  const workbench = make('aside', 'workbench', app, 'workbench');
  workbench._rect = () => {
    const open = width <= 1023 ? state.mobileWbOpen : state.wbOpen;
    if (width <= 1023) return open ? { left: 0, right: 360, width: 360, top: 0, bottom: 600 } : { left: width, right: width + 360, width: 360, top: 0, bottom: 600 };
    return { left: Math.max(0, width - 360), right: width, width: 360, top: 0, bottom: 600 };
  };
  const btnWbClose = make('button', 'btnWbClose', workbench);
  const wbTabs = make('div', 'wbTabs', workbench);
  const tabBtns = {};
  for (const t of TAB_ORDER) {
    const b = make('button', 'wbtab-' + t, wbTabs, 'wb-tab');
    b.setAttribute('data-wb-tab', t);
    b.setAttribute('aria-selected', t === 'gate' ? 'true' : 'false');
    tabBtns[t] = b;
  }
  const wbPanel = make('div', 'wbPanel', workbench);

  // 与静态模板一致：#tgBar 初始位于 body 尾部、内联 display:none
  const bar = rawMake('div', 'tgBar', body, 'replay-box');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', '演示导览');
  bar.style.display = 'none';
  for (const text of PANEL_TEXTS) { const d = rawMake('div', '', bar); d.textContent = text; }
  const btnRow = rawMake('div', '', bar);
  for (const [a, label, cls] of [['s', '跳过', 'btn sm'], ['r', '重播', 'btn sm'], ['c', '协作画布', 'btn sm'], ['n', '下一步', 'btn primary sm']]) {
    const b = rawMake('button', '', btnRow, cls);
    b.setAttribute('type', 'button');
    b.setAttribute('data-a', a);
    b.textContent = label;
  }

  const sidebar = make('aside', 'sidebar', body);
  const btnCollabPanel = make('button', 'btnCollabPanel', sidebar);

  const state = {
    width, phase: 'idle', stepCount: 0, mobileWbOpen: false, wbOpen: false, selectedTab: 'gate',
    blockers: 0, acceptClicks: 0, resetClicks: 0, loadDemoClicks: 0, stepClicks: 0, replayClicks: 0, collabClicks: 0,
    modalOpen: false, summaryExpanded: false
  };

  function setTabOrder() {
    const mobile = width <= 1023;
    const wbOn = mobile ? state.mobileWbOpen : state.wbOpen;
    workbench.classList.toggle('open', mobile && state.mobileWbOpen);
    app.classList.toggle('wb-closed', !state.wbOpen);
    btnWbToggle.setAttribute('aria-expanded', String(wbOn));
    if (mobile) {
      if (wbOn) { workbench.removeAttribute('inert'); } else { workbench.setAttribute('inert', ''); }
    }
    // T-93 overlay/drawer 同步：抽屉/覆盖打开时 #center inert，关闭后在微任务/同步布局恢复
    if (wbOn && width <= 1199) center.setAttribute('inert', '');
    else center.removeAttribute('inert');
  }
  setTabOrder();

  function renderWbPanel() {
    for (const c of [...wbPanel.children]) wbPanel.removeChild(c);
    for (const t of TAB_ORDER) tabBtns[t].setAttribute('aria-selected', String(state.selectedTab === t));
    if (state.selectedTab === 'trace' && state.phase !== 'idle') {
      const box = rawMake('div', '', wbPanel, 'replay-box');
      const btn = rawMake('button', '', box);
      btn.setAttribute('data-replay', '1');
      btn.textContent = '回放本次运行';
      btn.disabled = state.phase === 'running';
      btn.addEventListener('click', () => {
        state.replayClicks += 1;
        state.replayText = `回放一致：${state.phase === 'done' ? 12 : 8} 个产物的规范化 payload 与 hash 一致（第 ${state.replayClicks} 次）`;
        renderWbPanel();
      });
      if (state.replayText) { const lp = rawMake('div', '', box, 'lp ok'); lp.textContent = state.replayText; }
    }
  }
  renderWbPanel();

  function scheduleT95() {
    clock.setTimeout(() => {
      statusChip.textContent = statusChip.textContent
        .replace(/等你拍板 · (\d+) 项/g, '等待人工 · $1 项待处理')
        .replace(/可定稿 · 阻断已解除/g, '可定稿');
    }, 0);
  }
  function setStatus(raw) { statusChip.textContent = raw; scheduleT95(); }

  function removeById(id) { const e = doc.getElementById(id); if (e) e.remove(); }

  function makeAcceptButton(dec) {
    const b = rawMake('button', '', dec);
    b.setAttribute('data-gate-action', 'accept');
    b.textContent = '接受修改';
    b.addEventListener('click', () => {
      b.remove();
      state.acceptClicks += 1;
      state.blockers = Math.max(0, state.blockers - 1);
      if (state.blockers > 0) {
        removeById('gateForm');
        setStatus(`等你拍板 · ${state.blockers} 项`);
      } else {
        state.phase = 'ready';
        removeById('blockerSummary');
        setStatus('可定稿 · 阻断已解除');
        const fin = rawMake('div', 'finalizeCard', streamInner);
        const ex = rawMake('button', '', fin);
        ex.setAttribute('data-export', '1');
        ex.textContent = '导出研究档案';
      }
    });
    return b;
  }

  function enterGate() {
    state.phase = 'waiting_human';
    state.blockers = 3;
    if (!doc.getElementById('blockerSummary')) {
      const bs = rawMake('div', 'blockerSummary', streamInner, 'blocker-summary collapsed');
      const tg = rawMake('button', 'btnSummaryToggle', bs);
      tg.setAttribute('data-toggle-summary', '1');
    }
    if (!doc.getElementById('gateCard')) {
      const gc = rawMake('div', 'gateCard', streamInner, 'msg');
      const dec = rawMake('div', '', gc, 'gate-col-decision');
      for (let i = 0; i < 3; i++) makeAcceptButton(dec);
    }
    state.selectedTab = 'gate';
    setStatus('等你拍板 · 3 项');
    renderWbPanel();
  }

  function closeWb() {
    if (width <= 1023) state.mobileWbOpen = false;
    else state.wbOpen = false;
    setTabOrder();
  }

  btnLoadDemo.addEventListener('click', () => {
    state.loadDemoClicks += 1;
    removeById('gateCard'); removeById('blockerSummary'); removeById('finalizeCard');
    state.blockers = 0; state.stepCount = 0; state.replayText = '';
    state.phase = 'running';
    btnStep.disabled = false;
    setStatus('运行中 · 阶段 1/7');
  });
  btnPause.addEventListener('click', () => {
    if (state.phase === 'running') { state.phase = 'paused'; setStatus(`已暂停 · 阶段 ${state.stepCount + 1}/7`); }
  });
  btnStep.addEventListener('click', () => {
    if (state.phase !== 'paused') return;
    state.stepClicks += 1;
    state.stepCount += 1;
    if (state.stepCount >= 6) enterGate();
    else setStatus(`已暂停 · 阶段 ${state.stepCount + 1}/7`);
  });
  btnReset.addEventListener('click', () => {
    state.resetClicks += 1;
    removeById('gateCard'); removeById('blockerSummary'); removeById('finalizeCard');
    state.blockers = 0; state.stepCount = 0; state.replayText = ''; state.phase = 'idle';
    state.mobileWbOpen = false; state.wbOpen = false; state.selectedTab = 'evidence';
    setTabOrder(); renderWbPanel();
    statusChip.textContent = '待运行';
  });
  btnWbToggle.addEventListener('click', () => {
    if (width <= 1023) state.mobileWbOpen = !state.mobileWbOpen;
    else state.wbOpen = !state.wbOpen;
    setTabOrder();
  });
  btnWbClose.addEventListener('click', closeWb);
  btnCollabPanel.addEventListener('click', () => {
    state.collabClicks += 1;
    if (!doc.getElementById('collabPanel')) {
      const cp = rawMake('div', 'collabPanel', body); cp.setAttribute('role', 'dialog');
      state.modalOpen = true;
    } else {
      doc.getElementById('collabPanel').remove();
      state.modalOpen = false;
    }
  });

  // app.js 冒泡委托（最小等价子集）
  doc.addEventListener('click', (ev) => {
    const t = ev.target;
    if (!t || !t.closest) return;
    const tab = t.closest('[data-wb-tab]');
    if (tab) {
      state.selectedTab = tab.getAttribute('data-wb-tab');
      state.wbOpen = width <= 1023 ? state.wbOpen : true;
      if (width <= 1023) state.mobileWbOpen = true;
      setTabOrder(); renderWbPanel();
      return;
    }
    const tg = t.closest('[data-toggle-summary]');
    if (tg) { state.summaryExpanded = !state.summaryExpanded; return; }
    if (t.closest('[data-export]')) {
      state.modalOpen = true;
      if (!doc.getElementById('exportModal')) {
        const m = rawMake('div', 'exportModal', body, 'modal-backdrop');
        const close = rawMake('button', 'btnCloseModal', m);
        close.addEventListener('click', () => { m.remove(); state.modalOpen = false; state.phase = 'done'; statusChip.textContent = '已完成'; });
      }
      state.phase = 'done'; statusChip.textContent = '已完成';
    }
  }, false);

  doc.getElementById = (id) => { let found = null; walk(doc.documentElement, (el) => { if (!found && el.id === id) found = el; }); return found; };
  doc.querySelector = (sel) => queryAll(doc, sel)[0] || null;
  doc.querySelectorAll = (sel) => queryAll(doc, sel);
  doc.activeElement = body;

  const mm = (q) => ({ matches: rm && String(q).includes('reduce') });
  const win = { matchMedia: mm, innerWidth: width, getComputedStyle: (el) => ({ display: el.style.display || 'block' }) };
  const location = { search, pathname };

  const src = extractInitSource(read('src/ui/harness.js'));
  const factory = new Function(
    'window', 'document', 'location', 'innerWidth', 'matchMedia',
    'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
    'byId', 'qsa', 't93IsVisible', 't93FocusEl',
    `${src}\nreturn initT108Embed;`
  );
  const initFn = factory(
    win, doc, location, width, mm,
    (fn, ms) => clock.setTimeout(fn, ms), (id) => clock.clear(id),
    (fn, ms) => clock.setInterval(fn, ms), (id) => clock.clear(id),
    (id) => doc.getElementById(id), (sel) => doc.querySelectorAll(sel),
    (el) => !!el && !el.hidden && el.style.display !== 'none' && !el.classList.contains('tgOff') && !state.modalOpen,
    (el) => { if (el) el.focus(); }
  );

  return {
    clock, doc, state, body, bar, workbench, center, statusChip, btnWbToggle,
    init: () => initFn(),
    tick: (ms) => clock.tick(ms),
    keydown: (key, target = doc.activeElement || body) => dispatch(doc, target, 'keydown', { key }),
    pointerdown: (target = body) => dispatch(doc, target, 'pointerdown'),
    barBtn: (a) => bar.querySelector(`[data-a="${a}"]`),
    visiblePanel: () => {
      for (let i = 0; i < 6; i++) if (bar.children[i].style.display !== 'none') return i;
      return -1;
    },
    selectedTab: () => {
      for (const t of TAB_ORDER) if (tabBtns[t].getAttribute('aria-selected') === 'true') return t;
      return null;
    },
    acceptFirst: () => { const b = doc.querySelector('[data-gate-action="accept"]'); assert.ok(b, '存在真实 accept 按钮'); b.click(); },
    closeExport: () => doc.getElementById('btnCloseModal').click()
  };
}

test('T-113 U1 静态导览 DOM：模板初始隐藏、非模态、6 条文案与 4 个常驻按钮精确匹配', () => {
  const tpl = read('src/ui/harness-template.html');
  const marker = '<!--__APP_SCRIPT__-->';
  const mi = tpl.indexOf(marker);
  assert.ok(mi > 0, '模板保留 __APP_SCRIPT__ 占位符');
  const before = tpl.slice(0, mi);
  const m = before.match(/<div class="replay-box" id="tgBar"[^>]*>([\s\S]*?)<\/div><\/div>\s*$/);
  assert.ok(m && before.trimEnd().endsWith('</div>'), '#tgBar 静态写在 __APP_SCRIPT__ 紧前面');
  const tag = before.slice(before.lastIndexOf('<div class="replay-box" id="tgBar"'), before.indexOf('>', before.lastIndexOf('<div class="replay-box" id="tgBar"')) + 1);
  assert.ok(tag.includes('style="display:none"'), '#tgBar 初始内联隐藏');
  assert.ok(tag.includes('role="group"') && tag.includes('aria-label="演示导览"'), '#tgBar 非模态 role=group');
  assert.equal(/aria-modal|role="dialog"/.test(tag), false, '#tgBar 不带 dialog/aria-modal');
  assert.ok(before.slice(0, before.lastIndexOf('<div class="replay-box" id="tgBar"')).includes('<aside'), '#tgBar 放在主容器之后');

  const texts = [...m[1].matchAll(/<div>([^<]+)<\/div>/g)].map((x) => x[1]);
  assert.deepEqual(texts, PANEL_TEXTS, '前 6 个面板文案精确等于规格六条');
  const buttons = [...m[1].matchAll(/<button([^>]*)>([^<]+)<\/button>/g)];
  assert.equal(buttons.length, 4, '固定 4 个按钮');
  assert.deepEqual(buttons.map((b) => b[2]), ['跳过', '重播', '协作画布', '下一步']);
  assert.deepEqual(buttons.map((b) => (b[1].match(/data-a="([a-z])"/) || [])[1]), ['s', 'r', 'c', 'n']);
  for (const b of buttons) assert.ok(/type="button"/.test(b[1]) && /class="btn/.test(b[1]), '按钮原生 type=button 且复用 .btn 类');
});

test('T-113 U2 导览源码契约：保留 t98/t108 钩子，无定时清场、无 accept 代点、无回放误选', () => {
  const js = read('src/ui/harness.js');
  const fn = extractInitSource(js);
  for (const re of [
    /function initT108Embed\(\)/, /embed=1/, /classList\.add\('embed'\)/, /btnLoadDemo/, /gateCard/,
    /function tourAtGate\(\)/, /setTour\('gate'\)/, /data-wb-tab/,
    /tabs = innerWidth < 600 \? \[\] : \['artifacts', 'evidence', 'gate', 'trace'\]/,
    /addEventListener\('pointerdown', onUserTakeover, true\)/, /setTour\('wb-' \+ t\)/, /function replay\(\)/
  ]) assert.ok(re.test(js) || re.test(fn), `保留 t98 锁定源码特征 ${re}`);

  assert.equal(fn.includes('at(1600'), false, '删除 1.6s 后自动 replay 清场');
  assert.equal(fn.includes('touchstart') || fn.includes('wheel'), false, '移除 touchstart/wheel 粗暴停止');
  assert.equal(fn.includes('#wbReplayBox'), false, '不触发闸门态禁用的 #wbReplayBox 回放按钮');
  assert.ok(fn.includes('#wbPanel [data-replay]'), '回放一律用 trace 页 #wbPanel [data-replay]');
  assert.ok(fn.includes('prefers-reduced-motion: reduce'), '支持 prefers-reduced-motion');
  assert.ok(fn.includes("classList.contains('open')") || fn.includes("'aria-expanded'"), '工作台开关用真实打开态（.open / aria-expanded），不只看 wb-closed');
  const gateFn = fn.slice(fn.indexOf('function tourAtGate()'), fn.indexOf('function start()'));
  assert.ok(gateFn.includes('btnWbClose') && /K = 1/.test(gateFn), '自动轮播结束关闭工作台抽屉并回到 K=1 闸门停驻');
  assert.equal(/\[data-gate-action="accept"\]/.test(fn), false, '导览源码不含 accept 自动点击选择器');
  assert.ok(/if \([^\n]*\bA\b[^\n]*\) return;/.test(fn), '合成点击带 A 标记防自激');
  assert.equal(/https?:\/\//.test(fn) || /localStorage|sessionStorage|indexedDB/.test(fn), false, '导览无外链/storage 字样');
});

test('T-113/T-114 U5 CSS 追加规则：4px 圆角、单行紧凑停靠、:has 弹窗互斥（含 #agentDetail）、4 个 data-hi 2px 描边，零违禁视觉属性', () => {
  const css = read('src/ui/harness.css');
  for (const rule of [
    '#tgBar{position:fixed;left:8px;top:0;right:auto;z-index:70;display:flex;flex-direction:row;flex-wrap:nowrap;align-items:center;gap:6px;max-width:680px;margin:0;padding:3px 8px;border-radius:4px}',
    '#workbench #tgBar{position:static;flex-direction:column;align-items:stretch;border-width:1px 0 0;padding:8px 12px}',
    '#tgBar>div{display:flex;flex-wrap:nowrap;align-items:center;gap:6px}',
    '#workbench #tgBar>div{flex-wrap:wrap}',
    '#tgBar>.tgp{display:block;flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#tgBar>div:last-child{flex:0 0 auto}',
    '#tgBar.tgOff,html:has(.modal-backdrop:not([hidden]),.hp-backdrop:not([hidden]),#collabPanel:not([hidden]),#agentDetail:not([hidden])) #tgBar{display:none}',
    '@media (max-width:380px){html.embed #tgBar{flex-wrap:wrap;gap:3px;padding:2px 6px}html.embed #tgBar>div{gap:4px}html.embed #tgBar>.tgp{flex:1 1 100%;line-height:16px}}',
    'html[data-hi="r"] #stages,html[data-hi="g"] .gate-col-decision,html[data-hi="x"] #finalizeCard,html[data-hi="w"] #wbTabs{outline:2px solid #0B5E58;outline-offset:2px}'
  ]) assert.ok(css.includes(rule), `CSS 包含规则：${rule.slice(0, 40)}`);
  const tail = css.slice(css.lastIndexOf('#tgBar{'));
  assert.equal(/box-shadow|!important|linear-gradient|radial-gradient|backdrop-filter|font-weight:\s*(700|800|900|bold)|font-size:\s*(?:[0-9]|1[01])(?:\.[0-9]+)?px/.test(tail), false, '新增 CSS 切片无违禁属性');
});

test('T-113 A1/A2 预算回收：3 个死函数删除 + 构建白名单摇掉 10 个浏览器不可达声明且保留 t92 断点', () => {
  const js = read('src/ui/harness.js');
  for (const dead of ['function resolveTarget(', 'function t93EnhanceClaimDataOnly(', 'function t93ApplyOpenFromEntry(']) {
    assert.equal(js.includes(dead), false, `A1 死函数已删除：${dead}`);
  }
  const bh = read('scripts/build_harness.mjs');
  assert.ok(bh.includes('stripUnreferencedModuleDecls'), 'A2 使用独立命名 stripUnreferencedModuleDecls');
  assert.ok(bh.includes('minifyJsWhitespace(bundleForMin)') && bh.includes('function openExportModal(kind, triggerEl)'), '保留 minifyJsWhitespace(bundleForMin) 与 openExportModal 签名保护');
  assert.equal(bh.includes('minifyJsWhitespace(bundleProtected)') || /minifyCssWhitespace\(/.test(bh), false, '不引入 t111/t103 禁用的压缩标记');

  const tmp = mkdtempSync(join(tmpdir(), 't113-build-'));
  try {
    const a = join(tmp, 'a.html'), b = join(tmp, 'b.html');
    execFileSync(process.execPath, [join(root, 'scripts/build_harness.mjs'), '--out', a], { cwd: root, stdio: 'pipe' });
    execFileSync(process.execPath, [join(root, 'scripts/build_harness.mjs'), '--out', b], { cwd: root, stdio: 'pipe' });
    assert.ok(existsSync(a) && existsSync(b));
    const htmlA = readFileSync(a, 'utf8');
    assert.equal(readFileSync(b, 'utf8'), htmlA, '两次构建逐字节一致（确定性）');
    const appBlock = (htmlA.match(/<script type="text\/plain" data-lazy-block="offline-app" id="harnessLazyApp">([\s\S]*?)<\/script>/) || [])[1] || '';
    assert.ok(appBlock.length > 100000, '提取到 offline-app 惰性块');
    for (const gone of ['function verifyReplayCheckpoint(', 'function normalizeEvidenceCard(', 'function normalizeEvidenceCollection(', 'COMPOSER_ROUTE_NOTE', 'HASH_ALGORITHM']) {
      assert.equal(appBlock.includes(gone), false, `浏览器 offline-app 包已摇掉：${gone}`);
    }
    const evStart = appBlock.indexOf('__modules["src/harness/evidence.js"]');
    const evNext = appBlock.indexOf('__modules[', evStart + 10);
    const evMod = appBlock.slice(evStart, evNext > evStart ? evNext : undefined);
    assert.ok(evMod.length > 1000 && evMod.includes('function searchEvidenceCards'), '提取到 evidence.js 模块工厂');
    for (const gone in {
      normalizeEvidenceCard: 1, normalizeEvidenceCollection: 1, RELEVANCES: 1,
      ID_PATTERN: 1, VERSION_SUFFIX: 1, isPlainObject: 1, assertNonEmptyString: 1
    }) assert.equal(new RegExp(`\\b${gone}\\b`).test(evMod), false, `evidence.js 模块内已摇掉 ${gone}`);
    for (const kept of ['function searchEvidenceCards', 'function compareRuns', 'function openExportModal(kind, triggerEl)']) {
      assert.ok(appBlock.includes(kept), `浏览器仍保留运行所需声明：${kept}`);
    }
    assert.ok(appBlock.split('\n').some((line) => line.startsWith('function openExportModal(kind, triggerEl)')), 'openExportModal 仍独占行首 column 0（t92 closureEval 断点）');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('T-113 行为：非 embed 零变化（不显示导览、不设 data-tour、不绑监听、无定时器）', () => {
  const env = createEnv({ width: 1440, search: '' });
  const barParent = env.bar.parentNode;
  env.init();
  env.tick(30000);
  assert.equal(env.doc.documentElement.classList.contains('embed'), false);
  assert.equal(env.doc.documentElement.dataset.tour, undefined);
  assert.equal(env.doc.documentElement.dataset.hi, undefined);
  assert.equal(env.bar.style.display, 'none');
  assert.equal(env.bar.parentNode, barParent);
  assert.equal(env.state.loadDemoClicks, 0);
  assert.equal(env.clock.pending(), 0);
});

test('T-113 行为：768 自动到闸门→四页轮播→结束关抽屉解 inert→永久停驻闸门不重置不拍板', () => {
  const env = createEnv({ width: 768 });
  env.init();
  env.tick(350); // at(320, start)
  assert.equal(env.doc.documentElement.dataset.tour, 'run');
  assert.equal(env.state.loadDemoClicks, 1);
  assert.equal(env.state.resetClicks, 0);
  assert.equal(env.visiblePanel(), 0);
  assert.equal(env.doc.documentElement.dataset.hi, 'r');

  // Tab 键不得终止自动导览
  env.keydown('Tab');
  assert.equal(env.doc.documentElement.dataset.tour, 'run');

  env.tick(6500); // 到闸门并进入 4.2s 首停
  assert.equal(env.doc.documentElement.dataset.tour, 'gate', '已进入 data-tour=gate');
  assert.equal(env.state.phase, 'waiting_human');
  assert.equal(env.state.acceptClicks, 0, '未代点 accept');
  assert.equal(env.visiblePanel(), 1, 'K=1 面板可见');
  assert.equal(env.doc.documentElement.dataset.hi, 'g');
  assert.ok(env.bar.parentNode === env.body);

  // 依次轮询捕捉 4 个 wb-* 状态与选中页签
  const seen = [];
  for (let step = 0; step < 120; step++) {
    env.tick(200);
    const tour = env.doc.documentElement.dataset.tour;
    if (tour && tour.startsWith('wb-') && seen[seen.length - 1]?.tour !== tour) {
      seen.push({ tour, tab: env.selectedTab(), panelIdx: env.visiblePanel(), inWb: env.bar.parentNode === env.workbench, centerInert: env.center.hasAttribute('inert') });
    }
    if (tour === 'idle' && seen.length >= 4) break;
  }
  assert.deepEqual(seen.map((s) => s.tour), ['wb-artifacts', 'wb-evidence', 'wb-gate', 'wb-trace']);
  assert.deepEqual(seen.map((s) => s.tab), TAB_ORDER);
  assert.deepEqual(seen.map((s) => s.panelIdx), [2, 3, 4, 5]);
  for (const s of seen) {
    assert.equal(s.inWb, true, `${s.tour} 导览条挂在 #workbench 内（避开 inert 且在焦点陷阱内）`);
    assert.equal(s.centerInert, true, '抽屉打开期间 #center 处于 inert 隔离');
  }
  assert.ok(env.state.replayClicks >= 1, '自动进入 trace 触发了一次真实只读回放');

  // 若尚未自然结束，继续推进至自然停驻
  env.tick(6000);
  assert.equal(env.doc.documentElement.dataset.tour, 'idle', '自动结束后 data-tour=idle');
  assert.equal(env.workbench.classList.contains('open'), false, '768 抽屉在轮播结束已关闭（#workbench.open 移除）');
  assert.equal(env.btnWbToggle.getAttribute('aria-expanded'), 'false');
  assert.equal(env.center.hasAttribute('inert'), false, '轮播结束 #center inert 已解除');
  assert.equal(env.bar.parentNode, env.body, '导览条回到 body 固定在舞台上方');
  assert.equal(env.visiblePanel(), 1, '停驻在 K=1 人工闸门卡');
  assert.ok(env.doc.getElementById('gateCard'), '#gateCard 现场保留');
  assert.equal(env.state.blockers, 3, '阻断仍 3 项待人工处理');
  assert.equal(env.state.acceptClicks, 0, '全程零自动 accept');
  assert.equal(env.state.collabClicks, 0, '全程零自动协作弹窗');
  assert.equal(env.state.resetClicks, 0, '全程零自动 btnReset 清场');

  for (const ms of [10000, 30000, 60000]) {
    env.tick(ms);
    assert.equal(env.doc.documentElement.dataset.tour, 'idle');
    assert.ok(env.doc.getElementById('gateCard'), '永久停驻后闸门仍在');
    assert.equal(env.state.resetClicks, 0, '永不自动清场重演');
    assert.equal(env.workbench.classList.contains('open'), false, '抽屉不自动重开');
    assert.equal(env.visiblePanel(), 1);
  }
});

test('T-113 行为：1440 与 320 内宽的自动终点也永久停驻闸门且不重置', () => {
  for (const width of [1440, 320]) {
    const env = createEnv({ width });
    env.init();
    env.tick(26000);
    assert.equal(env.doc.documentElement.dataset.tour, 'idle', `inner ${width} 自动终点为 idle`);
    assert.ok(env.doc.getElementById('gateCard'));
    assert.equal(env.state.phase, 'waiting_human');
    assert.equal(env.state.blockers, 3);
    assert.equal(env.state.acceptClicks, 0);
    assert.equal(env.state.resetClicks, 0, `inner ${width} 零自动重置`);
    assert.equal(env.workbench.classList.contains('open'), false);
    assert.equal(env.visiblePanel(), 1);
    if (width === 320) assert.equal(env.state.replayClicks, 0, '320（<600）不开抽屉不轮播');
  }
});

test('T-113 行为：wb-trace pointerdown 接管保持工作台打开与当前页签（t108 契约）', () => {
  const env = createEnv({ width: 1072 });
  env.init();
  env.tick(5500); // run -> gate 附近
  let guard = 0;
  while (env.doc.documentElement.dataset.tour !== 'wb-trace' && guard++ < 200) env.tick(200);
  assert.equal(env.doc.documentElement.dataset.tour, 'wb-trace');
  env.pointerdown(env.body);
  assert.equal(env.doc.documentElement.dataset.tour, 'idle');
  const tabAtTakeover = env.selectedTab();
  env.tick(3000);
  env.tick(3000);
  assert.equal(env.doc.documentElement.dataset.tour, 'idle');
  assert.equal(env.selectedTab(), tabAtTakeover);
  assert.equal(env.btnWbToggle.getAttribute('aria-expanded'), 'true', '用户接管时工作台保持打开');
  assert.equal(env.state.resetClicks, 0);
});

test('T-113 行为：闸门点击接管不被 4.2s 打断；3 次真实决定→导出→关闭→回放；Esc 跳过与重播', () => {
  const env = createEnv({ width: 1024 });
  env.init();
  env.tick(6500);
  assert.equal(env.doc.documentElement.dataset.tour, 'gate');

  // 仅 .click() 展开摘要（不派发 pointerdown）也必须停掉自动轮播
  env.doc.getElementById('btnSummaryToggle').click();
  env.tick(6000);
  assert.equal(env.doc.documentElement.dataset.tour, 'idle');
  assert.equal(env.workbench.classList.contains('open'), false, '摘要操作后工作台未自动弹出');
  assert.equal(env.visiblePanel(), 1);

  // 3 次真实 accept 到可定稿
  for (let i = 0; i < 3; i++) { env.acceptFirst(); env.tick(120); }
  assert.equal(env.state.blockers, 0);
  assert.ok(env.doc.getElementById('finalizeCard'));
  assert.match(env.statusChip.textContent, /可定稿/);
  assert.equal(env.doc.documentElement.dataset.hi, 'x', '可定稿时高亮切到 #finalizeCard');
  assert.equal(env.visiblePanel(), 1);

  // 在可定稿态按 Esc 跳过：隐藏导览、焦点回非 inert 按钮、不再复活
  env.barBtn('n').focus();
  env.keydown('Escape');
  assert.equal(env.bar.classList.contains('tgOff'), true);
  assert.equal(env.doc.documentElement.dataset.hi, '');
  assert.equal(env.doc.documentElement.dataset.tour, 'idle');
  assert.equal(env.doc.activeElement, env.btnWbToggle);
  env.tick(5000);
  assert.equal(env.bar.classList.contains('tgOff'), true, '跳过后不自行复活');

  // 点击真实 #btnReset 重播：只触发一次原生重置，420ms 后自动 run，导览恢复可见
  env.doc.getElementById('btnReset').click();
  assert.equal(env.state.resetClicks, 1, '一次用户重置点击只执行一次原生 resetDemo');
  assert.equal(env.doc.documentElement.dataset.tour, 'replay');
  assert.equal(env.bar.classList.contains('tgOff'), false);
  env.tick(500);
  assert.equal(env.doc.documentElement.dataset.tour, 'run');
  assert.equal(env.visiblePanel(), 0);

  // 快进走 K=0「下一步」真实计算到闸门
  env.barBtn('n').click();
  assert.equal(env.visiblePanel(), 1, 'K=0 下一步直接真实计算到闸门并显示 K=1');
  assert.equal(env.doc.documentElement.dataset.tour, 'idle');
  env.tick(5000);
  assert.equal(env.workbench.classList.contains('open'), false, '手动快进后不再按 4.2s 自动轮播');

  // 再做 3 次决定 → 导览下一步打开导出 → 关闭 → 下一步进 trace → 再下一步真实回放
  for (let i = 0; i < 3; i++) { env.acceptFirst(); env.tick(120); }
  assert.match(env.statusChip.textContent, /可定稿/);
  env.barBtn('n').click();
  assert.ok(env.doc.getElementById('exportModal'), '#exportModal 由导览下一步真实点击导出按钮打开');
  assert.equal(env.state.modalOpen, true);
  env.closeExport();
  assert.equal(env.state.modalOpen, false);
  assert.equal(env.statusChip.textContent, '已完成');

  env.barBtn('n').click();
  assert.equal(env.visiblePanel(), 5, '已完成态下一步落到 K=5 回放步');
  assert.equal(env.selectedTab(), 'trace', '切到运行轨迹页签');
  assert.ok(env.bar.parentNode === env.workbench);
  const beforeReplay = env.state.replayClicks;
  env.barBtn('n').click();
  assert.ok(env.state.replayClicks > beforeReplay, 'K=5 下一步再次触发真实只读回放');
  assert.match(env.doc.getElementById('wbPanel').textContent || env.state.replayText, /回放一致/);
  assert.equal(env.statusChip.textContent, '已完成');
});

test('T-113 行为：prefers-reduced-motion 零自动计时器，手动下一步真实算到闸门并永久停驻', () => {
  const env = createEnv({ width: 1024, rm: true });
  env.init();
  env.tick(3000);
  assert.equal(env.doc.documentElement.dataset.tour, 'idle');
  assert.equal(env.statusChip.textContent, '待运行');
  assert.equal(env.state.loadDemoClicks, 0);
  assert.equal(env.doc.getElementById('gateCard'), null);
  assert.equal(env.visiblePanel(), 0, 'RM 立即显示 K=0 卡');
  assert.equal(env.doc.documentElement.dataset.hi, 'r');

  env.barBtn('n').click();
  assert.ok(env.doc.getElementById('gateCard'), 'RM 点下一步真实执行 btnLoadDemo/btnStep 算到闸门');
  assert.equal(env.state.phase, 'waiting_human');
  assert.equal(env.visiblePanel(), 1);
  assert.equal(env.doc.documentElement.dataset.tour, 'idle');
  env.tick(10000);
  assert.equal(env.workbench.classList.contains('open'), false, 'RM 手动到闸门后不自动开工作台');
  assert.equal(env.visiblePanel(), 1);
  assert.equal(env.state.resetClicks, 0);
});

test('T-115 U1 聚光舞台与步骤说明卡：静态 DOM/唯一样式/无禁令属性/标题槽整槽停靠契约', () => {
  const tpl = read('src/ui/harness-template.html');
  const css = read('src/ui/harness.css');
  const js = read('src/ui/harness.js');
  const mi = tpl.indexOf('<!--__APP_SCRIPT__-->');
  const before = tpl.slice(0, mi);
  const spotAt = before.indexOf('<div id="tgSpot" hidden></div>');
  const tipAt = before.indexOf('<div id="tgTip" hidden>');
  const barAt = before.lastIndexOf('<div class="replay-box" id="tgBar"');
  assert.ok(spotAt > 0 && tipAt > spotAt && barAt > tipAt, '聚光舞台与步骤卡写在 #tgBar 之前且初始 hidden');
  const tipHtml = before.slice(tipAt, barAt);
  assert.equal((tipHtml.match(/<i><\/i>/g) || []).length, 3, '步骤进度 3 个圆点');
  assert.ok(tipHtml.includes('id="tgTipT"') && tipHtml.includes('id="tgTipD"') && tipHtml.includes('id="tgTipH"'), '标题行/标题/说明节点齐全');
  assert.ok(css.includes('#tgSpot{position:fixed;z-index:68;border:2px solid #0B5E58;border-radius:8px;outline:3000px solid rgba(24,24,27,.36);pointer-events:none}'), '#tgSpot 聚光镂空（outline 遮罩 + 不拦截指针）');
  assert.ok(css.includes('#tgTip[hidden]{display:none}'), '#tgTip 初始隐藏');
  assert.ok(css.includes('body>#tgBar>.tgp{flex:1 1 auto}'), '面板自适应铺满导览条（不重复旧选择器）');
  assert.ok(css.includes('body>#tgBar>.tgp::before{'), '导览条前置状态圆点');
  assert.ok(css.includes('html.tgDock .title-wrap{visibility:hidden}'), '停靠时隐藏底层标题残字');
  const tail = css.slice(css.indexOf('#tgSpot{'));
  assert.equal(/box-shadow|!important|linear-gradient|radial-gradient|backdrop-filter|font-weight:\s*(700|800|900|bold)|font-size:\s*(?:[0-9]|1[01])(?:\.[0-9]+)?px/.test(tail), false, '新增样式无禁令属性/小字/粗体');
  for (const sel of ['#tgSpot', '#tgTip', '#tgTipH', '#tgPips', '#tgPips i', '#tgTipT', '#tgTipD', 'body>#tgBar>.tgp', 'body>#tgBar>.tgp::before', 'html.tgDock .title-wrap']) {
    assert.equal(css.split(sel + '{').length - 1, 1, `新增选择器唯一（CSS 卫生零增量）：${sel}`);
  }
  const src = extractInitSource(js);
  assert.ok(src.includes("if (!E && !/\\/study-agent\\.html$/.test(location.pathname || '')) return;"), '独立离线演示按路径开启导览，裸 /harness 保持零导览');
  assert.ok(src.includes("var SP = byId('tgSpot'), TP = byId('tgTip'), TT = byId('tgTipT'), TD = byId('tgTipD'), PIPS = qsa('#tgPips i');"), '查找静态叠加层节点');
  assert.ok(src.includes('function sync()'), '统一同步聚光舞台与步骤说明卡');
  assert.ok(/function stop\(\) \{ GD = 0; clr\(\); setTour\('idle'\); sync\(\); \}/.test(src), '接管/停止即隐藏聚光舞台');
  assert.ok(src.includes('stop(); K = 1; GD = 1; paint(); return;'), '自动段走完停驻人工闸门时保持导览展示');
  assert.ok(src.includes("TT.textContent = PS[K].textContent.split(' · ')[1]"), '步骤卡标题复用导览条六条文案');
  assert.equal(src.split('|').length >= 6, true, '6 段步骤说明文案');
  assert.ok(src.includes('var wantTop = base + 5;'), 'CTA 整颗落在吸顶摘要/导览条下沿之下');
  assert.ok(src.includes('html.tgDock') === false && css.includes('html.tgDock'), '停靠类由 JS 切换、由 CSS 隐藏标题残字');
});

test('T-115 U2 独立离线演示入口（/study-agent.html）自动导览并停驻闸门，接管后手动到闸门同步 2/3，裸 /harness 零导览', () => {
  const plain = createEnv({ width: 1440, search: '', pathname: '/harness' });
  plain.init();
  plain.tick(3000);
  assert.equal(plain.doc.documentElement.classList.contains('embed'), false);
  assert.equal(plain.doc.documentElement.dataset.tour, undefined, '裸 /harness 不启动导览');
  assert.equal(plain.state.loadDemoClicks, 0);
  assert.equal(plain.bar.style.display, 'none');
  assert.equal(plain.clock.pending(), 0, '裸 /harness 零新增计时器');
  assert.equal((plain.doc._listeners['pointerdown:capture'] || []).length, 0, '裸 /harness 零新增 pointerdown 监听');
  assert.equal((plain.doc._listeners['keydown:capture'] || []).length, 0, '裸 /harness 零新增 keydown 监听');
  assert.equal((plain.doc._listeners['click:capture'] || []).length, 0, '裸 /harness 零新增 click 捕获监听');

  const env = createEnv({ width: 1440, search: '', pathname: '/study-agent.html' });
  env.init();
  assert.equal(env.doc.documentElement.classList.contains('embed'), false, '独立入口不加 embed 紧凑类');
  assert.ok(env.clock.pending() > 0, '独立入口排期自动导览');
  env.tick(1200);
  assert.equal(env.doc.documentElement.dataset.tour, 'run');
  assert.equal(env.visiblePanel(), 0);
  env.tick(6500);
  assert.equal(env.doc.documentElement.dataset.tour, 'gate');
  assert.equal(env.visiblePanel(), 1);
  assert.equal(env.doc.documentElement.dataset.hi, 'g');
  env.tick(4200 + 2600 * 4 + 3000);
  assert.equal(env.doc.documentElement.dataset.tour, 'idle', '独立入口同样走完四页后停驻人工闸门');
  assert.equal(env.visiblePanel(), 1);
  assert.ok(env.bar.parentNode === env.body);

  const env2 = createEnv({ width: 1440, search: '', pathname: '/study-agent.html' });
  env2.init();
  env2.tick(400);
  assert.equal(env2.doc.documentElement.dataset.tour, 'run');
  env2.pointerdown();
  assert.equal(env2.doc.documentElement.dataset.tour, 'idle', '真实交互即交还控制');
  assert.equal(env2.visiblePanel(), 0);
  const step = env2.doc.getElementById('btnStep');
  for (let i = 0; i < 6; i++) step.click();
  env2.tick(120);
  assert.equal(env2.doc.documentElement.dataset.tour, 'idle', '接管后手动推进不恢复自动轮播');
  assert.equal(env2.visiblePanel(), 1, '接管后手动跑到闸门，导览条从 1/3 同步到 2/3');
  assert.equal(env2.doc.documentElement.dataset.hi, 'g');
  assert.equal(env2.workbench.classList.contains('open'), false);
});
