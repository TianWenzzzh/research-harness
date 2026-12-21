// T-90 红队独立验收：证据与主张交叉定位（云端 P1 工作台 / 闸门 / 审稿 / 决定 / 导出）。
// 依据：T-90 设计规格 §3–§6（AC-01…AC-39）+ 任务卡 6 个覆盖点；只读 release/ 与 web/src 规格；不改产品代码。
// 覆盖：① 闸门主张「查看证据」→工作台证据页签定位/高亮/焦点/返回；证据卡「关联主张」→正确主张；审稿发现/决定卡跳转。
//       ② 「复制引用」纯文本（作者/年份/标题/DOI/URL）、缺失字段省略不伪造、成功/失败反馈与手动复制区。
//       ③ 证据搜索与类别/相关度筛选：结果计数、清空/重置、无结果、与页签/关闭/重开状态一致。
//       ④ 320 移动端跳转自动开抽屉、焦点落目标卡、Esc/关闭/遮罩返回；1024/1440 桌面行为与已知 C-01 记录。
//       ⑤ 键盘可达、aria、focus 不丢、无重复 ID、reduced-motion；云端 storage 长度 0；Key 不进 DOM/日志/请求/导出。
// 离线 Harness 按规格 §5/§7 不做 T-90 改动，本脚本只做离线回归（既有跳转/抽屉焦点/无重复 ID/无错误）。
// 用法：CHROME_BIN=/opt/google/chrome/chrome node tests/redteam/t90-crosslink.mjs [--report private/t90/report.json]
// 口径：内部自动化 + 真实 Chrome/CDP；不是真人测试、不是读屏器人工走查；未访问真实外网/模型/ECS。
// 当前基线（T-90 未实现）：云端功能类检查失败属预期；逐条写入 report.json。
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCloudApp } from '../../server/app.js';
import { loadConfig } from '../../server/config.js';
import { parseOpenAlexResponse } from '../../server/adapters/retrieval/openalex.js';
import { createBuiltInRuntime } from '../../src/harness/demo.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
let reportPath = join(root, 'private/t90/report.json');
for (let i = 2; i < process.argv.length; i += 1) {
  if (process.argv[i] === '--report') reportPath = resolve(process.argv[++i]);
}
const outDir = dirname(reportPath);
const shotsDir = join(outDir, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// ---------------------------------------------------------------------------
// 结果记录
// ---------------------------------------------------------------------------
const results = [];
function record(id, meta, ok, detail) {
  results.push({
    id,
    area: meta.area,
    surface: meta.surface,
    severity: meta.severity || 'P1',
    ac: meta.ac || null,
    name: meta.name,
    passed: ok === null ? null : Boolean(ok),
    detail: detail === undefined ? null : detail
  });
}

// ---------------------------------------------------------------------------
// Chrome/CDP
// ---------------------------------------------------------------------------
function findBrowser() {
  const cands = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  for (const p of cands) if (existsSync(p) && !p.includes('trae-browser')) return p;
  throw new Error('未找到 Chrome/Chromium（可用 CHROME_BIN 指定）');
}

class CDP {
  constructor(url) { this.ws = new WebSocket(url); this.id = 1; this.pending = new Map(); this.handlers = new Map(); }
  async open() { await new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', () => rej(new Error('CDP 连接失败'))); }); this.ws.addEventListener('message', (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.id) { const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); clearTimeout(p.t); if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`)); else p.resolve(m.result); return; } for (const fn of (this.handlers.get(m.method) || [])) { try { fn(m.params, m.sessionId); } catch { /* ignore */ } } }); }
  send(method, params = {}, sessionId) { const id = this.id++; const msg = { id, method, params }; if (sessionId) msg.sessionId = sessionId; return new Promise((resolve, reject) => { const t = setTimeout(() => { this.pending.delete(id); reject(new Error(method + ' 超时')); }, 30000); this.pending.set(id, { resolve, reject, t }); this.ws.send(JSON.stringify(msg)); }); }
  on(method, fn) { const a = this.handlers.get(method) || []; a.push(fn); this.handlers.set(method, a); }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

class Browser {
  constructor(cdp, sessionId) {
    this.cdp = cdp;
    this.sessionId = sessionId;
    this.telemetry = { consoleErrors: [], pageErrors: [], requests: [] };
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'assert') this.telemetry.consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); });
    cdp.on('Runtime.exceptionThrown', (p) => { const d = p.exceptionDetails || {}; this.telemetry.pageErrors.push(d.exception?.description || d.text || 'exception'); });
    cdp.on('Network.requestWillBeSent', (p) => { if (p.request?.url) this.telemetry.requests.push({ url: p.request.url, method: p.request.method || 'GET', postData: p.request.postData ? String(p.request.postData) : '' }); });
  }
  send(method, params = {}) { return this.cdp.send(method, params, this.sessionId); }
  resetTelemetry() { this.telemetry.consoleErrors = []; this.telemetry.pageErrors = []; this.telemetry.requests = []; }
  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed');
    return r.result?.value;
  }
  async waitFor(expr, desc, timeout = 15000) {
    const t0 = Date.now();
    let lastErr = '';
    while (Date.now() - t0 < timeout) {
      try { if (await this.evaluate(`Boolean(${expr})`)) return true; } catch (e) { lastErr = e.message; }
      await sleep(50);
    }
    throw new Error(`waitFor 超时：${desc}${lastErr ? `（${lastErr}）` : ''}`);
  }
  async setViewport(w, h) {
    await this.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w <= 420 });
    await sleep(160);
  }
  async setReducedMotion(reduce) {
    await this.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] });
    await sleep(120);
  }
  async navigate(url) {
    await this.send('Page.navigate', { url });
    await this.waitFor("document.readyState === 'complete'", 'page complete', 15000);
    await sleep(180);
  }
  async pressKey(key, opts = {}) {
    const vk = key === 'Tab' ? 9 : (key === 'Escape' ? 27 : (key === 'Enter' ? 13 : (key === ' ' ? 32 : (key === 'ArrowDown' ? 40 : (key === 'ArrowUp' ? 38 : 0)))));
    const code = key === ' ' ? 'Space' : key;
    const modifiers = (opts.shift ? 8 : 0) | (opts.ctrl ? 2 : 0);
    const base = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers };
    await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
    if (key === 'Enter' || key === ' ') await this.send('Input.dispatchKeyEvent', { type: 'char', text: key === 'Enter' ? '\r' : ' ', ...base });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    await sleep(80);
  }
  async screenshot(name) {
    try {
      const r = await this.send('Page.captureScreenshot', { format: 'png' });
      if (r?.data) writeFileSync(join(shotsDir, name), Buffer.from(r.data, 'base64'));
    } catch { /* ignore */ }
  }
  async injectHelpers() { await this.evaluate(PAGE_HELPERS); }
}

// ---------------------------------------------------------------------------
// 页面内辅助库（注入到每个页面；只做发现与读取，不修改产品代码）
// ---------------------------------------------------------------------------
const PAGE_HELPERS = `(() => {
  if (window.__t90) return true;
  function isDisplayed(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hidden || el.closest('[hidden]')) return false;
    var st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function rectInfo(el) {
    if (!el) return null;
    var r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1), inViewport: r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth };
  }
  function visible(el) {
    if (!isDisplayed(el)) return false;
    if (el.closest('[inert]')) return false;
    return rectInfo(el).inViewport;
  }
  function txt(el) { return String((el && el.textContent) || '').replace(/\\s+/g, ' ').trim(); }
  function attrsStr(el) { return el && el.attributes ? Array.prototype.map.call(el.attributes, function (a) { return a.name + '=' + a.value; }).sort().join('|') : ''; }
  function nameOf(el) {
    if (!el) return '';
    var parts = [];
    if (el.getAttribute) {
      var al = el.getAttribute('aria-label');
      var ti = el.getAttribute('title');
      var ph = el.getAttribute('placeholder');
      if (al) parts.push(al);
      if (ti) parts.push(ti);
      if (ph) parts.push(ph);
    }
    var t = txt(el);
    if (t) parts.push(t);
    return parts.join(' ').replace(/\\s+/g, ' ').trim();
  }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function allBtns(root, includeHidden) {
    return qa('button, a[href], [role="button"]', root || document).filter(function (el) { return includeHidden ? isDisplayed(el) : visible(el); });
  }
  function findBtns(re, root, includeHidden) { return allBtns(root, includeHidden).filter(function (el) { return re.test(nameOf(el)); }); }
  function openDetails(el) {
    var d = el && el.closest ? el.closest('details') : null;
    var guard = 0;
    while (d && guard < 5) {
      guard += 1;
      if (!d.open) {
        var s = d.querySelector('summary');
        if (s) { try { s.click(); } catch (e) { /* ignore */ } }
        if (!d.open) d.open = true;
      }
      d = d.parentElement ? d.parentElement.closest('details') : null;
    }
    if (el && el.querySelectorAll) qa('details', el).forEach(function (x) { if (!x.open) x.open = true; });
    return true;
  }
  function workbenchState() {
    var wb = q('#workbench');
    if (!wb) return { exists: false };
    var r = rectInfo(wb);
    var st = getComputedStyle(wb);
    var toggle = q('#btnWbToggle');
    var scrim = q('#scrim');
    var center = q('#center');
    var ae = document.activeElement;
    var open = st.display !== 'none' && st.visibility !== 'hidden' && r && r.w > 0 && r.left < innerWidth - 4 && r.right > 4 && !wb.hasAttribute('inert');
    return {
      exists: true, open: open, displayed: st.display !== 'none' && st.visibility !== 'hidden', rect: r,
      cls: String(wb.className || ''), inert: wb.hasAttribute('inert'), ariaHidden: wb.getAttribute('aria-hidden'),
      toggleExpanded: toggle ? toggle.getAttribute('aria-expanded') : null,
      scrimShown: scrim ? scrim.classList.contains('show') : false,
      centerInert: center ? center.hasAttribute('inert') : null,
      centerAriaHidden: center ? center.getAttribute('aria-hidden') : null,
      mobile: window.innerWidth <= 1023,
      activeTag: ae ? ae.tagName : null, activeId: ae ? (ae.id || null) : null,
      activeName: ae ? nameOf(ae).slice(0, 100) : null,
      activeInWb: !!(ae && wb.contains(ae)),
      activeIsBody: ae === document.body || ae === document.documentElement,
      activeVisible: ae ? visible(ae) : false
    };
  }
  function tabState() {
    var tab = q('[data-wb-tab="evidence"]');
    var pane = q('#wbPaneEvidence');
    var panel = q('#wbPanel');
    return { evidenceSelected: tab ? tab.getAttribute('aria-selected') === 'true' : false, tabName: tab ? nameOf(tab) : null, paneHidden: pane ? pane.hidden : null, panelLabelledby: panel ? panel.getAttribute('aria-labelledby') : null };
  }
  function allCards() { return qa('#sourcesList .evidence-card'); }
  function visibleCards() { return allCards().filter(function (c) { return isDisplayed(c); }); }
  function cardAnchor(evId) {
    var cards = allCards();
    var card = cards.filter(function (c) { return c.getAttribute('data-evidence-id') === evId || c.id === 'evidence-' + evId; })[0] || null;
    var panel = q('#wbPanel');
    if (!card) return { exists: false, id: evId, cardIds: cards.map(function (c) { return c.getAttribute('data-evidence-id'); }) };
    var cr = rectInfo(card);
    var pr = panel ? rectInfo(panel) : null;
    var flag = q('.crosslink-flag', card);
    var ae = document.activeElement;
    var others = cards.filter(function (c) { return c !== card && c.classList.contains('is-crosslink-target'); }).map(function (c) { return c.getAttribute('data-evidence-id'); });
    return {
      exists: true, id: evId, domId: card.id || null, cls: String(card.className || ''), tabindex: card.getAttribute('tabindex'),
      isTarget: card.classList.contains('is-crosslink-target'), flagText: flag ? txt(flag) : null, flagAriaHidden: flag ? flag.getAttribute('aria-hidden') : null,
      focused: ae === card, activeInCard: !!(ae && (ae === card || card.contains(ae))),
      rect: cr, panelRect: pr, topRelPanel: pr ? +(cr.top - pr.top).toFixed(1) : null,
      inPanel: !pr ? cr.inViewport : (cr.bottom > pr.top && cr.top < pr.bottom && cr.right > pr.left && cr.left < pr.right),
      inViewport: cr.inViewport, othersHighlighted: others,
      copyBtn: !!q('[data-copy-citation="' + evId + '"]', card), jumpClaims: qa('[data-jump-claim]', card).map(function (b) { return { text: txt(b), target: b.getAttribute('data-jump-claim'), aria: b.getAttribute('aria-label') || '' }; })
    };
  }
  function claimAnchor(claimId) {
    var el = document.getElementById('claim-' + claimId) || q('#claimsList [data-claim-id="' + claimId + '"]');
    if (!el) return { exists: false, id: claimId, domId: null };
    var main = q('#main');
    var r = rectInfo(el);
    var mr = main ? rectInfo(main) : null;
    var flag = q('.crosslink-flag', el);
    var ae = document.activeElement;
    return {
      exists: true, id: claimId, domId: el.id || null, cls: String(el.className || ''), tabindex: el.getAttribute('tabindex'),
      isTarget: el.classList.contains('is-crosslink-target'), flagText: flag ? txt(flag) : null,
      focused: ae === el || !!(ae && el.contains(ae)), activeIsSelf: ae === el,
      rect: r, mainRect: mr, inMain: !mr ? r.inViewport : (r.bottom > mr.top && r.top < mr.bottom && r.bottom > 0 && r.top < innerHeight),
      inViewport: r.inViewport, visible: visible(el)
    };
  }
  function findingAnchor(fid) {
    var el = document.getElementById('finding-' + fid) || q('#reviewList [data-finding-id="' + fid + '"]');
    if (!el) return { exists: false, id: fid };
    var ae = document.activeElement;
    var flag = q('.crosslink-flag', el);
    return { exists: true, id: fid, domId: el.id || null, cls: String(el.className || ''), tabindex: el.getAttribute('tabindex'), isTarget: el.classList.contains('is-crosslink-target'), flagText: flag ? txt(flag) : null, focused: ae === el || !!(ae && el.contains(ae)), visible: visible(el) };
  }
  function decisionAnchor(fid, record) {
    var el = document.getElementById('decision-' + fid) || q('#decisionForm ' + (record ? '[data-decision-record="' + fid + '"]' : '[data-decision-for="' + fid + '"]'));
    if (!el) return { exists: false, id: fid };
    var ae = document.activeElement;
    var flag = q('.crosslink-flag', el);
    return { exists: true, id: fid, domId: el.id || null, cls: String(el.className || ''), isTarget: el.classList.contains('is-crosslink-target'), flagText: flag ? txt(flag) : null, focused: ae === el || !!(ae && el.contains(ae)), visible: visible(el) };
  }
  function crosslinkTargets() {
    return qa('.is-crosslink-target').map(function (el) { return { id: el.id || null, tag: el.tagName, cls: String(el.className || ''), flag: txt(q('.crosslink-flag', el) || {}) || null }; });
  }
  function backBar() {
    var bar = q('#wbCrosslinkBack');
    if (!bar) return { exists: false };
    var btn = q('[data-crosslink-back]', bar);
    return { exists: true, hidden: !!bar.hidden, displayed: isDisplayed(bar), text: txt(bar), btnText: btn ? txt(btn) : null, btnAria: btn ? (btn.getAttribute('aria-label') || '') : null };
  }
  function announcer() {
    var a = q('#announcer'); var t = q('#toast');
    return { announcer: a ? txt(a) : '', toast: t ? txt(t) : '', toastShown: t ? t.classList.contains('show') : false };
  }
  function evFilterState() {
    var cards = allCards();
    var vis = cards.filter(function (c) { return isDisplayed(c); });
    var search = q('#evSearch'); var cat = q('#evFilterCategory'); var rel = q('#evFilterRelevance');
    var clear = q('#evSearchClear'); var reset = q('#evFilterReset'); var count = q('#evFilterCount'); var tools = q('#evTools');
    var empty = q('#evEmptyState');
    var badge = q('#wbEvidenceCount'); var summary = q('#sourcesSummary');
    return {
      toolsExists: !!tools, toolsHidden: tools ? !!tools.hidden : null, toolsDisplayed: tools ? isDisplayed(tools) : false,
      searchExists: !!search, searchValue: search ? String(search.value || '') : null,
      searchAttrs: search ? { type: search.getAttribute('type'), aria: search.getAttribute('aria-label'), controls: search.getAttribute('aria-controls'), autocomplete: search.getAttribute('autocomplete'), spellcheck: search.getAttribute('spellcheck') } : null,
      catExists: !!cat, catValue: cat ? String(cat.value) : null,
      catOptions: cat ? Array.prototype.map.call(cat.options, function (o) { return { value: o.value, text: txt(o) }; }) : null,
      relExists: !!rel, relValue: rel ? String(rel.value) : null,
      relOptions: rel ? Array.prototype.map.call(rel.options, function (o) { return { value: o.value, text: txt(o) }; }) : null,
      clearExists: !!clear, clearHidden: clear ? !!clear.hidden : null, clearDisplayed: clear ? isDisplayed(clear) : false,
      resetExists: !!reset, resetHidden: reset ? !!reset.hidden : null, resetDisplayed: reset ? isDisplayed(reset) : false,
      countText: count ? txt(count) : null, countAttrs: count ? { role: count.getAttribute('role'), live: count.getAttribute('aria-live'), atomic: count.getAttribute('aria-atomic') } : null,
      emptyExists: !!empty, emptyText: empty ? txt(empty) : null, emptyRole: empty ? empty.getAttribute('role') : null,
      badge: badge ? txt(badge) : null, summary: summary ? txt(summary) : null,
      cardIds: cards.map(function (c) { return c.getAttribute('data-evidence-id'); }),
      visibleIds: vis.map(function (c) { return c.getAttribute('data-evidence-id'); }),
      visibleCount: vis.length, totalCount: cards.length,
      activeId: document.activeElement ? (document.activeElement.id || null) : null,
      activeTag: document.activeElement ? document.activeElement.tagName : null,
      activeName: document.activeElement ? nameOf(document.activeElement).slice(0, 80) : null
    };
  }
  function setInput(sel, value) {
    var el = typeof sel === 'string' ? q(sel) : sel;
    if (!el) return false;
    el.focus();
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  function setSelect(sel, value) {
    var el = typeof sel === 'string' ? q(sel) : sel;
    if (!el) return false;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  function clickSel(sel, focusFirst) {
    var el = typeof sel === 'string' ? q(sel) : sel;
    if (!el) return { clicked: false, reason: 'missing ' + sel };
    if (focusFirst !== false) { try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { /* ignore */ } } }
    el.click();
    return { clicked: true, name: nameOf(el).slice(0, 100) };
  }
  function installClipboard() {
    window.__t90Clip = { calls: [], mode: 'ok' };
    var fake = {
      writeText: function (text) {
        window.__t90Clip.calls.push(String(text));
        if (window.__t90Clip.mode === 'fail') return Promise.reject(new Error('T90 clipboard denied'));
        return Promise.resolve();
      },
      readText: function () { return Promise.resolve(window.__t90Clip.calls[window.__t90Clip.calls.length - 1] || ''); }
    };
    try {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, get: function () { return window.__t90Clip && window.__t90Clip.mode === 'missing' ? undefined : fake; } });
    } catch (e) { try { navigator.clipboard.writeText = fake.writeText; } catch (e2) { /* ignore */ } }
    return true;
  }
  function setClipMode(mode) { if (window.__t90Clip) window.__t90Clip.mode = mode; return true; }
  function clipState() {
    var c = window.__t90Clip || { calls: [], mode: 'ok' };
    return { calls: c.calls.slice(), last: c.calls.length ? c.calls[c.calls.length - 1] : '', mode: c.mode };
  }
  function copyBtnInfo(evId) {
    var btn = q('[data-copy-citation="' + evId + '"]');
    if (!btn) return { found: false };
    return { found: true, text: txt(btn), aria: btn.getAttribute('aria-label') || '', state: btn.getAttribute('data-copy-state'), tag: btn.tagName, type: btn.getAttribute('type'), height: rectInfo(btn).h, hint: (function () { var h = q('#ev-copy-hint-' + String(evId).replace(/[^a-zA-Z0-9_-]/g, '-'), q('#evidence-' + evId) || q('#sourcesList')); return h ? txt(h) : null; })() };
  }
  function clickCopy(evId) {
    var btn = q('[data-copy-citation="' + evId + '"]') || q('#evidence-' + evId + ' .ev-copy-btn');
    if (!btn) return { clicked: false, reason: 'no copy button' };
    btn.focus();
    btn.click();
    return { clicked: true, name: nameOf(btn).slice(0, 100) };
  }
  function fallbackInfo(evId) {
    var card = q('#evidence-' + evId);
    if (!card) return { exists: false };
    var fb = q('.ev-copy-fallback', card);
    var ta = fb ? q('textarea', fb) : null;
    var label = fb ? q('label', fb) : null;
    return { exists: !!fb, label: label ? txt(label) : null, textareaExists: !!ta, readonly: ta ? ta.hasAttribute('readonly') : null, value: ta ? ta.value : null, activeTag: document.activeElement ? document.activeElement.tagName : null, activeIsTextarea: !!(ta && document.activeElement === ta) };
  }
  function claimJumpInfo() {
    var items = qa('#claimsList li.claim-item[data-claim-id]');
    return items.map(function (li) {
      var id = li.getAttribute('data-claim-id');
      var btn = q('[data-jump-evidence]', li);
      var meta = q('.cl-meta', li);
      return {
        id: id, domId: li.id || null, tabindex: li.getAttribute('tabindex'),
        hasJumpEvidence: !!btn, jumpText: btn ? txt(btn) : null, jumpAria: btn ? (btn.getAttribute('aria-label') || '') : null,
        jumpEvidence: btn ? btn.getAttribute('data-jump-evidence') : null, jumpEvidenceList: btn ? btn.getAttribute('data-jump-evidence-list') : null,
        metaText: meta ? txt(meta) : txt(li).slice(0, 160)
      };
    });
  }
  function evidenceJumpInfo() {
    var cards = qa('#sourcesList .evidence-card[data-evidence-id]');
    return cards.map(function (card) {
      var evId = card.getAttribute('data-evidence-id');
      var claims = qa('[data-jump-claim]', card).map(function (b) { return { target: b.getAttribute('data-jump-claim'), text: txt(b), aria: b.getAttribute('aria-label') || '' }; });
      var copy = q('[data-copy-citation]', card);
      var actions = q('.ev-actions', card);
      var noClaim = q('.ev-no-claim', card);
      return { evId: evId, domId: card.id || null, tabindex: card.getAttribute('tabindex'), hasActions: !!actions, copyExists: !!copy, copyText: copy ? txt(copy) : null, copyAria: copy ? (copy.getAttribute('aria-label') || '') : null, claims: claims, noClaimText: noClaim ? txt(noClaim) : null };
    });
  }
  function reviewJumpInfo() {
    var items = qa('#reviewList li.finding-item[data-finding-id]');
    return items.map(function (li) {
      var fid = li.getAttribute('data-finding-id');
      var jc = q('[data-jump-claim]', li);
      var je = q('[data-jump-evidence]', li);
      return { id: fid, domId: li.id || null, tabindex: li.getAttribute('tabindex'), claimText: jc ? txt(jc) : null, claimTarget: jc ? jc.getAttribute('data-jump-claim') : null, claimAria: jc ? (jc.getAttribute('aria-label') || '') : null, hasEvidence: !!je, evidenceText: je ? txt(je) : null };
    });
  }
  function decisionJumpInfo() {
    var items = qa('#decisionForm .decision-item');
    return items.map(function (li) {
      var fid = li.getAttribute('data-decision-for') || li.getAttribute('data-decision-record');
      var rec = li.hasAttribute('data-decision-record');
      var jc = q('[data-jump-claim]', li);
      var je = q('[data-jump-evidence]', li);
      var descId = li.getAttribute('aria-describedby');
      var desc = descId ? document.getElementById(descId) : null;
      return {
        id: fid, domId: li.id || null, record: rec, ariaDescribedby: descId,
        descExists: !!desc, descHasInteractive: desc ? !!q('button,a', desc) : null, descText: desc ? txt(desc).slice(0, 80) : null,
        claimText: jc ? txt(jc) : null, claimTarget: jc ? jc.getAttribute('data-jump-claim') : null, claimAria: jc ? (jc.getAttribute('aria-label') || '') : null,
        hasEvidence: !!je, evidenceText: je ? txt(je) : null
      };
    });
  }
  function newControls() {
    var list = qa('[data-jump-evidence],[data-jump-claim],[data-copy-citation],[data-crosslink-back],[data-ev-reset],#evSearch,#evSearchClear,#evFilterCategory,#evFilterRelevance,#evFilterReset');
    return list.map(function (el, i) {
      var r = rectInfo(el);
      return {
        i: i, tag: el.tagName, id: el.id || null, type: el.getAttribute('type') || null, role: el.getAttribute('role') || null,
        name: nameOf(el).slice(0, 100), aria: el.getAttribute('aria-label') || '', displayed: isDisplayed(el), visible: visible(el),
        height: r ? r.h : null, tabindex: el.getAttribute('tabindex'), disabled: !!el.disabled
      };
    });
  }
  function focusInfo() {
    var ae = document.activeElement;
    if (!ae) return { tag: null, id: null, name: '', isBody: true, inWb: false, visible: false };
    var st = getComputedStyle(ae);
    return {
      tag: ae.tagName, id: ae.id || null, name: nameOf(ae).slice(0, 100), isBody: ae === document.body || ae === document.documentElement,
      inWb: !!(q('#workbench') && q('#workbench').contains(ae)), visible: visible(ae),
      outline: st.outlineStyle + '|' + st.outlineWidth + '|' + st.outlineColor + '|' + st.outlineOffset
    };
  }
  function focusEl(sel) {
    var el = typeof sel === 'string' ? q(sel) : sel;
    if (!el) return { ok: false };
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    return { ok: document.activeElement === el, name: nameOf(el).slice(0, 80) };
  }
  function dupIds() {
    var seen = {}; var dups = [];
    qa('[id]').forEach(function (el) { var id = el.id; if (!id) return; seen[id] = (seen[id] || 0) + 1; if (seen[id] === 2) dups.push(id); });
    return { dupCount: dups.length, dups: dups.slice(0, 20), totalIds: Object.keys(seen).length };
  }
  function overflow() { return { doc: document.documentElement.scrollWidth - innerWidth, body: document.body.scrollWidth - innerWidth }; }
  function layoutMetrics() {
    var wb = q('#workbench'); var grid = q('#gateGrid'); var topbar = q('.topbar'); var title = q('#cloudTitle');
    var gs = grid ? getComputedStyle(grid) : null;
    var cols = gs ? gs.gridTemplateColumns.split(' ').filter(Boolean).length : 0;
    var colRects = qa('#gateGrid > .gate-col').map(function (el) { var r = el.getBoundingClientRect(); return { id: el.id, w: +r.width.toFixed(1), top: +r.top.toFixed(1) }; });
    var wbr = wb ? wb.getBoundingClientRect() : null;
    var tr = title ? title.getBoundingClientRect() : null;
    return { wbW: wbr ? +wbr.width.toFixed(1) : null, gateCols: cols, colRects: colRects, topbarClient: topbar ? topbar.clientWidth : null, topbarScroll: topbar ? topbar.scrollWidth : null, topbarOverflow: topbar ? topbar.scrollWidth - topbar.clientWidth : null, titleW: tr ? +tr.width.toFixed(1) : null, docOverflow: document.documentElement.scrollWidth - innerWidth };
  }
  function computedStyles(sel) {
    return qa(sel).map(function (el) { var cs = getComputedStyle(el); return { sel: sel, cls: String(el.className || ''), transition: cs.transitionDuration, animation: cs.animationName, height: rectInfo(el).h }; });
  }
  function storageState() { return { ls: localStorage.length, ss: sessionStorage.length, lsKeys: Object.keys(localStorage), ssKeys: Object.keys(sessionStorage), href: location.href, historyLen: history.length }; }
  function cardTextById(evId) { var c = q('#evidence-' + evId); return c ? txt(c) : null; }
  window.__t90 = {
    isDisplayed: isDisplayed, visible: visible, rectInfo: rectInfo, txt: txt, nameOf: nameOf, q: q, qa: qa, allBtns: allBtns, findBtns: findBtns,
    openDetails: openDetails, workbenchState: workbenchState, tabState: tabState, allCards: allCards, visibleCards: visibleCards,
    cardAnchor: cardAnchor, claimAnchor: claimAnchor, findingAnchor: findingAnchor, decisionAnchor: decisionAnchor,
    crosslinkTargets: crosslinkTargets, backBar: backBar, announcer: announcer, evFilterState: evFilterState,
    setInput: setInput, setSelect: setSelect, clickSel: clickSel, installClipboard: installClipboard, setClipMode: setClipMode,
    clipState: clipState, copyBtnInfo: copyBtnInfo, clickCopy: clickCopy, fallbackInfo: fallbackInfo,
    claimJumpInfo: claimJumpInfo, evidenceJumpInfo: evidenceJumpInfo, reviewJumpInfo: reviewJumpInfo, decisionJumpInfo: decisionJumpInfo,
    newControls: newControls, focusInfo: focusInfo, focusEl: focusEl, dupIds: dupIds, overflow: overflow,
    layoutMetrics: layoutMetrics, computedStyles: computedStyles, storageState: storageState, cardTextById: cardTextById
  };
  return true;
})()`;

// ---------------------------------------------------------------------------
// 云端 fixture（与 cloud_ui_smoke / T-90 设计规格默认 fixture 一致；不访问真实外网/模型）
// ---------------------------------------------------------------------------
const OA = {
  results: [{
    id: 'https://openalex.org/W9101',
    doi: 'https://doi.org/10.1234/ui.1001',
    display_name: 'Study time and mathematics achievement: an observational analysis',
    publication_year: 2024,
    authorships: [{ author: { display_name: 'Ada Lovelace' } }],
    primary_location: { source: { display_name: 'Journal of Learning Analytics' }, landing_page_url: 'https://example.org/ui/1001' },
    abstract_inverted_index: { This: [0], study: [1, 3], examines: [2], time: [4], and: [5], mathematics: [6], achievement: [7], in: [8], observational: [9], 'data.': [10] }
  }]
};
const CR = {
  message: {
    items: [
      {
        DOI: '10.1234/ui.1001',
        title: ['Study time and mathematics achievement: an observational analysis'],
        author: [{ given: 'Ada', family: 'Lovelace' }],
        issued: { 'date-parts': [[2024]] },
        'container-title': ['Journal of Learning Analytics'],
        URL: 'https://example.org/ui/cr1001',
        abstract: '<jats:p>Longer Crossref abstract about study time and mathematics achievement.</jats:p>'
      },
      {
        DOI: '10.1234/ui.2002',
        title: ['Second record on student outcomes'],
        author: [{ given: 'Marie', family: 'Curie' }],
        issued: { 'date-parts': [[2020]] },
        'container-title': ['Research Methods Quarterly'],
        URL: 'https://example.org/ui/cr2002',
        abstract: '<jats:p>Second record abstract.</jats:p>'
      }
    ]
  }
};
const ARXIV = '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom"><entry><id>http://arxiv.org/abs/2409.13740v1</id><published>2024-09-17T00:00:00Z</published><title>Language agents achieve superhuman synthesis of scientific knowledge</title><summary>PaperQA2 uses tools and evidence gathering for scientific literature question answering.</summary><author><name>FutureHouse Authors</name></author></entry></feed>';
const OPENALEX_ID = parseOpenAlexResponse(OA, { retrievedAt: '2026-12-20T00:00:00.000Z' })[0].id;
const ARXIV_ID = 'ev-arxiv-44a470c777';
const CROSSREF_ID = 'ev-crossref-f4fa506ffc';
const EXPECT_OPENALEX_CITATION = 'Ada Lovelace (2024). Study time and mathematics achievement: an observational analysis. Journal of Learning Analytics. DOI: 10.1234/ui.1001. URL: https://example.org/ui/1001.';
const EXPECT_CROSSREF_CITATION = 'Marie Curie (2020). Second record on student outcomes. Research Methods Quarterly. DOI: 10.1234/ui.2002. URL: https://example.org/ui/cr2002.';
const EXPECT_ARXIV_CITATION = 'FutureHouse Authors (2024). Language agents achieve superhuman synthesis of scientific knowledge. arXiv. URL: https://arxiv.org/abs/2409.13740.';
const LLM_OK_TEXT = JSON.stringify({
  summary: 'T-90 审计用模型建议（untrusted）',
  suggestedClaims: [
    { text: `基于真实检索记录的草稿建议 [${OPENALEX_ID}]`, evidenceIds: [OPENALEX_ID] },
    { text: '编造引用 10.9999/t90.fake', evidenceIds: [OPENALEX_ID] }
  ],
  reviewNotes: ['建议核对全文与样本局限']
});
const jsonResp = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
function sseResp(text) {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    start(c) {
      const half = Math.max(1, Math.floor(text.length / 2));
      const parts = [text.slice(0, half), text.slice(half)];
      for (const p of parts) c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`));
      c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 50, completion_tokens: 20 } })}\n\n`));
      c.enqueue(enc.encode('data: [DONE]\n\n'));
      c.close();
    }
  });
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
function makeFetch(calls) {
  return async (url, init = {}) => {
    const u = new URL(String(url));
    calls.push({ host: u.hostname, path: u.pathname, method: init.method || 'GET' });
    if (u.hostname === 'api.openalex.org') return jsonResp(OA);
    if (u.hostname === 'api.crossref.org') return jsonResp(CR);
    if (u.hostname === 'export.arxiv.org') return new Response(ARXIV, { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    if (u.hostname === 'llm.example.test') return sseResp(LLM_OK_TEXT);
    throw new Error(`unexpected host ${u.hostname}`);
  };
}
const SECRETS = { fakeKey: 'sk-t90-FAKEKEY-7c4e2a91d0', llmKey: 't90-ui-llm-key-not-real', metricsToken: 't90-metrics-token-not-real' };
async function startCloudApp() {
  const tmp = mkdtempSync(join(tmpdir(), 't90-cloud-data-'));
  const logs = [];
  const calls = [];
  const env = {
    DATA_DIR: tmp,
    NODE_ENV: 'test',
    CLOUD_METRICS_TOKEN: SECRETS.metricsToken,
    LLM_KEY: SECRETS.llmKey,
    LLM_BASE_URL: 'https://llm.example.test/v1',
    LLM_MODEL: 'ui-model',
    CLOUD_LLM_INPUT_USD_PER_1K: '1',
    CLOUD_LLM_OUTPUT_USD_PER_1K: '2',
    CLOUD_LLM_TIMEOUT_MS: '1000',
    CLOUD_LLM_MAX_RETRIES: '0',
    CLOUD_RETRIEVAL_TIMEOUT_MS: '1000',
    CLOUD_RETRIEVAL_RETRIES: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_OPENALEX_MS: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_CROSSREF_MS: '0',
    CLOUD_RETRIEVAL_MIN_INTERVAL_ARXIV_MS: '0',
    CLOUD_STEP_DELAY_MS: '15'
  };
  const config = loadConfig(env, { root, dataDir: tmp });
  const app = createCloudApp({ root, config, fetchImpl: makeFetch(calls), logStream: { write(l) { logs.push(String(l)); } }, sleep: async () => {} });
  await app.listen(0, '127.0.0.1');
  const port = app.port;
  return {
    tmp, logs, calls, port, base: `http://127.0.0.1:${port}`,
    close: async () => { try { await app.close({ drainMs: 300 }); } catch { /* ignore */ } try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ } }
  };
}

// ---------------------------------------------------------------------------
// 通用工具
// ---------------------------------------------------------------------------
const sleepWait = (ms) => sleep(ms);
function exactCitation(actual, expected) {
  return String(actual || '') === expected;
}
function citationShapeOk(text) {
  const t = String(text || '');
  return t.length > 0 && !/<[a-z][\s\S]*>/i.test(t) && !/&(?:amp|lt|gt|quot);/.test(t) && !/[\r\n]/.test(t);
}

// ---------------------------------------------------------------------------
// 静态/构建检查
// ---------------------------------------------------------------------------
function runStaticChecks() {
  const files = { legacy: 'release/study-agent.html', harness: 'release/study-agent-harness.html', cloud: 'release/study-agent-cloud.html', site: 'site/index.html' };
  const fp = {};
  for (const [k, rel] of Object.entries(files)) {
    const buf = readFileSync(join(root, rel));
    fp[k] = { file: rel, bytes: buf.length, sha256: sha256(buf) };
  }
  record('static-fingerprints', { area: 'static', surface: 'repo', severity: 'P2', name: 'release/site 指纹记录' }, true, fp);
  record('static-legacy-unchanged', { area: 'static', surface: 'repo', severity: 'P0', ac: 'AC-38', name: 'legacy 逐字节不变' }, fp.legacy.bytes === 699675 && fp.legacy.sha256 === '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba', fp.legacy);
  record('static-harness-unchanged', { area: 'static', surface: 'repo', severity: 'P1', ac: '§5', name: '离线 Harness 单文件已按 T-95 状态文案收口更新，指纹同步' }, fp.harness.bytes === 962086 && fp.harness.sha256 === 'b17fdda7894e03b6f3495c888467bd610350b0c9c9e801161d2753a8bd26d6ce', fp.harness);
  record('static-site-unchanged', { area: 'static', surface: 'repo', severity: 'P1', ac: 'AC-38', name: '落地页 site/index.html 已按 T-95 更新（320 缩影压缩/中文阶段/新指纹），指纹同步' }, fp.site.bytes === 43471 && fp.site.sha256 === 'c96dfa3a76f89f037d3e0443e7c422df28abd90aef885eafbcd753f02a7ca8af', fp.site);

  let buildMatch = false;
  const buildDetail = {};
  const tmp = mkdtempSync(join(tmpdir(), 't90-build-'));
  try {
    execFileSync(process.execPath, [join(root, 'scripts/build_harness.mjs'), '--out', join(tmp, 'study-agent-harness.html')], { cwd: root, stdio: 'pipe', timeout: 60000 });
    execFileSync(process.execPath, [join(root, 'scripts/build_cloud.mjs'), '--out', join(tmp, 'study-agent-cloud.html')], { cwd: root, stdio: 'pipe', timeout: 60000 });
    execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), '--out', join(tmp, 'study-agent.html')], { cwd: root, stdio: 'pipe', timeout: 60000 });
    for (const [k, name] of [['harness', 'study-agent-harness.html'], ['cloud', 'study-agent-cloud.html'], ['legacy', 'study-agent.html']]) {
      const buf = readFileSync(join(tmp, name));
      buildDetail[k] = { bytes: buf.length, sha256: sha256(buf), matchesRelease: sha256(buf) === fp[k].sha256 && buf.length === fp[k].bytes };
    }
    buildMatch = Object.values(buildDetail).every((x) => x.matchesRelease);
  } catch (e) {
    buildDetail.error = String(e && e.message ? e.message : e);
  } finally {
    try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  }
  record('static-release-matches-build', { area: 'static', surface: 'repo', severity: 'P0', ac: 'AC-38', name: 'release 与源码重建一致（构建确定性）' }, buildMatch, buildDetail);

  const scan = {};
  for (const k of ['legacy', 'harness', 'cloud']) {
    const html = readFileSync(join(root, files[k]), 'utf8');
    scan[k] = { skimKey: /\bsk-[A-Za-z0-9_-]{12,}/.test(html), envAccess: /process\.env|import\.meta\.env/.test(html), storageWrite: /(?:localStorage|sessionStorage)\.setItem/.test(html) };
  }
  record('static-no-key-storage-patterns', { area: 'security', surface: 'repo', severity: 'P0', ac: 'AC-37', name: 'release 静态无 Key/环境变量/storage 写入' }, Object.values(scan).every((s) => !s.skimKey && !s.envAccess && !s.storageWrite), scan);
  const webApp = readFileSync(join(root, 'web/app.js'), 'utf8');
  record('static-web-no-innerhtml', { area: 'security', surface: 'repo', severity: 'P1', ac: 'AC-37', name: 'web/app.js 不使用 innerHTML 赋值' }, !/\.innerHTML\s*=/.test(webApp), { matches: (webApp.match(/\.innerHTML\s*=/g) || []).length });
  return fp;
}

// ---------------------------------------------------------------------------
// 离线 Harness 回归（规格 §5/§7：T-90 不改离线；只验证既有跳转/抽屉焦点未回归）
// ---------------------------------------------------------------------------
async function openOffline(browser, vp) {
  await browser.setViewport(vp.w, vp.h);
  browser.resetTelemetry();
  await browser.navigate(pathToFileURL(join(root, 'release/study-agent-harness.html')).href);
  await browser.injectHelpers();
  await browser.waitFor("document.getElementById('btnLoadDemo')", '离线欢迎入口');
  await browser.evaluate("document.getElementById('btnLoadDemo').click(); true");
  await browser.waitFor("document.getElementById('statusChip') && document.getElementById('statusChip').textContent.includes('等待人工决定')", '离线到达人工闸门', 30000);
  await sleep(420);
  await browser.injectHelpers();
}
async function offlineClickGateJump(browser, claimId) {
  return browser.evaluate(`(() => {
    const el = document.querySelector('#gateCard [data-gate-claim="${claimId}"]');
    if (!el) return { clicked: false, reason: 'claim missing' };
    __t90.openDetails(el);
    const btn = __t90.findBtns(/查看证据/, el, true)[0];
    if (!btn) return { clicked: false, reason: 'jump button missing' };
    btn.focus(); btn.click();
    return { clicked: true, name: __t90.nameOf(btn).slice(0, 80) };
  })()`);
}
async function testOfflineRegression(browser) {
  const area = 'regression';
  const surface = 'offline';
  // 1440
  await openOffline(browser, { id: '1440x900', w: 1440, h: 900 });
  const j1 = await offlineClickGateJump(browser, 'clm-011');
  await sleep(460);
  const selected = await browser.evaluate("(() => { const b = document.querySelector('#wbPanel [data-claim=\"clm-011\"][aria-pressed=\"true\"]'); return { has: !!b, wb: __t90.workbenchState().open, tab: __t90.tabState().evidenceSelected }; })()");
  record('offline-reg-1440-gate-jump', { area, surface, severity: 'P1', name: '离线既有闸门「查看证据链」打开工作台并选中主张' }, j1.clicked && selected.has && selected.wb && selected.tab, { j1, selected });
  const rj = await browser.evaluate(`(() => {
    const row = document.querySelector('#reviewCard .review-row[data-finding="fnd-003"]') || Array.from(document.querySelectorAll('#reviewCard .review-row')).filter(function (r) { return r.textContent.indexOf('fnd-003') >= 0; })[0];
    if (!row) return { found: false };
    const b = __t90.findBtns(/查看证据/, row, true)[0];
    if (!b) return { found: false };
    b.focus(); b.click();
    return { found: true, name: __t90.nameOf(b).slice(0, 80) };
  })()`);
  await sleep(460);
  const rjState = await browser.evaluate("(() => { const b = document.querySelector('#wbPanel [data-claim=\"clm-011\"][aria-pressed=\"true\"]'); return { has: !!b }; })()");
  record('offline-reg-1440-review-jump', { area, surface, severity: 'P1', name: '离线既有审稿行跳转到 clm-011' }, rj.found && rjState.has, { rj, rjState });
  const fj = await browser.evaluate(`(() => {
    const el = document.querySelector('#gateCard .finding[data-finding="fnd-003"]');
    if (!el) return { found: false };
    __t90.openDetails(el);
    const head = el.querySelector('.finding-head');
    if (head && !el.querySelector('.finding-body')) { head.focus(); head.click(); }
    return { found: true };
  })()`);
  await sleep(220);
  const fjClick = await browser.evaluate(`(() => {
    const el = document.querySelector('#gateCard .finding[data-finding="fnd-003"]');
    const b = __t90.findBtns(/查看证据/, el, true)[0];
    if (!b) return { clicked: false };
    b.focus(); b.click();
    return { clicked: true };
  })()`);
  await sleep(460);
  const fjState = await browser.evaluate("(() => { const b = document.querySelector('#wbPanel [data-claim=\"clm-011\"][aria-pressed=\"true\"]'); return { has: !!b }; })()");
  record('offline-reg-1440-finding-jump', { area, surface, severity: 'P1', name: '离线既有审稿发现卡跳转到 clm-011' }, fj.found && fjClick.clicked && fjState.has, { fj, fjClick, fjState });
  const dup1440 = await browser.evaluate('__t90.dupIds()');
  const err1440 = { consoleErrors: browser.telemetry.consoleErrors.slice(0, 5), pageErrors: browser.telemetry.pageErrors.slice(0, 5) };
  record('offline-reg-1440-no-dup-ids', { area, surface, severity: 'P1', name: '离线 1440 无重复 ID' }, dup1440.dupCount === 0, dup1440);
  record('offline-reg-1440-console-zero', { area, surface, severity: 'P1', name: '离线 1440 0 console/页面异常' }, err1440.consoleErrors.length === 0 && err1440.pageErrors.length === 0, err1440);
  const st1440 = await browser.evaluate('__t90.storageState()');
  record('offline-reg-1440-storage-zero', { area, surface, severity: 'P2', name: '离线 1440 不写 storage（信息项）' }, st1440.ls === 0 && st1440.ss === 0, st1440);

  // 1024
  await openOffline(browser, { id: '1024x768', w: 1024, h: 768 });
  const j1024 = await offlineClickGateJump(browser, 'clm-011');
  await sleep(420);
  const wb1024 = await browser.evaluate('__t90.workbenchState()');
  const of1024 = await browser.evaluate('__t90.overflow()');
  await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) { b.focus(); b.click(); } return true; })()");
  await sleep(320);
  const closed1024 = await browser.evaluate('__t90.workbenchState()');
  record('offline-reg-1024-inline-close', { area, surface, severity: 'P1', name: '离线 1024 内联展开/无溢出/关闭返回焦点' }, j1024.clicked && wb1024.open && !wb1024.mobile && of1024.doc <= 1 && of1024.body <= 1 && !closed1024.open && !closed1024.activeIsBody, { j1024, wb: wb1024, overflow: of1024, closed: closed1024 });

  // 320
  await openOffline(browser, { id: '320x640', w: 320, h: 640 });
  const j320 = await offlineClickGateJump(browser, 'clm-011');
  await sleep(460);
  const wb320 = await browser.evaluate('__t90.workbenchState()');
  const triggerFocus = await browser.evaluate("(() => { const b = document.querySelector('#gateCard [data-gate-claim=\"clm-011\"] [data-jump-claim]'); if (b) { b.focus(); b.click(); } return true; })()");
  await sleep(460);
  const wb320b = await browser.evaluate('__t90.workbenchState()');
  await browser.pressKey('Escape');
  await sleep(360);
  const wb320Esc = await browser.evaluate('__t90.workbenchState()');
  record('offline-reg-320-drawer-focus-esc', { area, surface, severity: 'P1', name: '离线 320 抽屉打开/焦点入抽屉/Esc 返回焦点' }, j320.clicked && wb320.open && wb320.mobile && wb320.activeInWb && !wb320Esc.open && !wb320Esc.activeIsBody && wb320Esc.activeVisible, { j320, wb: wb320, wbEsc: wb320Esc, triggerFocus });
  const j320b = await offlineClickGateJump(browser, 'clm-011');
  await sleep(460);
  const wb320Open2 = await browser.evaluate('__t90.workbenchState()');
  await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) { b.focus(); b.click(); } return true; })()");
  await sleep(360);
  const wb320Close = await browser.evaluate('__t90.workbenchState()');
  record('offline-reg-320-close-return', { area, surface, severity: 'P1', name: '离线 320 关闭按钮返回焦点' }, j320b.clicked && wb320Open2.open && !wb320Close.open && !wb320Close.activeIsBody && wb320Close.activeVisible, { reopen: wb320Open2, closed: wb320Close });
  const dup320 = await browser.evaluate('__t90.dupIds()');
  record('offline-reg-320-no-dup-ids', { area, surface, severity: 'P1', name: '离线 320 无重复 ID' }, dup320.dupCount === 0, dup320);
}

// ---------------------------------------------------------------------------
// 云端场景：桌面 1440 主流程
// ---------------------------------------------------------------------------
async function startCloudScenario(browser, vp, { injectKey }) {
  const app = await startCloudApp();
  await browser.setViewport(vp.w, vp.h);
  browser.resetTelemetry();
  await browser.navigate(`${app.base}/cloud`);
  await browser.waitFor("document.readyState === 'complete' && document.getElementById('quotaRuns') && !document.getElementById('quotaRuns').textContent.includes('--')", '云端页面就绪', 15000);
  await browser.injectHelpers();
  await browser.waitFor("document.getElementById('keyStatusChip') && document.getElementById('keyStatusChip').textContent.includes('已配置')", '云端服务端 Key 已配置', 8000);
  let keyResult = null;
  if (injectKey) {
    keyResult = await browser.evaluate(`(() => {
      const open = document.getElementById('btnOpenKeyFromStatus');
      if (open) { open.focus(); open.click(); }
      const input = document.getElementById('keyInput');
      const modal = document.getElementById('keyModal');
      if (!input || !modal) return { opened: false };
      input.focus();
      input.value = ${JSON.stringify(SECRETS.fakeKey)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const save = document.getElementById('btnKeySave');
      if (save) { save.focus(); save.click(); }
      return { opened: !modal.hidden, inputType: input.type, autocomplete: input.getAttribute('autocomplete') };
    })()`);
    await sleep(500);
    keyResult.modalHiddenAfter = await browser.evaluate("document.getElementById('keyModal').hidden");
    keyResult.inputEmptyAfter = await browser.evaluate("(document.getElementById('keyInput') || {}).value === ''");
  }
  return { app, keyResult };
}

async function cloudEnterWorkspaceAndRun(browser, question) {
  await browser.evaluate("(() => { const b = document.getElementById('btnPrimaryAction'); if (b) { b.focus(); b.click(); } return true; })()");
  await browser.waitFor("!document.getElementById('workspaceView').hidden && document.getElementById('cloudQuestion')", '进入云端工作区', 8000);
  await browser.evaluate(`(() => { __t90.setInput('#cloudQuestion', ${JSON.stringify(question)}); return true; })()`);
  await browser.evaluate("(() => { const b = document.getElementById('btnCloudRun'); if (b) { b.focus(); b.click(); } return true; })()");
  await browser.waitFor("document.querySelectorAll('#decisionForm [data-decision-for]').length >= 1 && document.getElementById('gateSummary').textContent.includes('阻断项待处理')", '云端到达人工闸门', 30000);
  await sleep(520);
  await browser.injectHelpers();
}

async function cloudOpenClaimFold(browser) {
  await browser.evaluate("(() => { const d = document.querySelector('#gateSection details[data-gate-fold=\"claim\"]'); if (d && !d.open) { const s = d.querySelector('summary'); if (s) { s.focus(); s.click(); } else d.open = true; } return true; })()");
  await sleep(220);
}

async function cloudClickClaimJump(browser, claimId) {
  return browser.evaluate(`(() => {
    const li = document.querySelector('#claimsList li.claim-item[data-claim-id="${claimId}"]');
    if (!li) return { clicked: false, reason: 'claim item missing' };
    const btn = li.querySelector('[data-jump-evidence]');
    if (!btn) return { clicked: false, reason: 'no data-jump-evidence', meta: (li.querySelector('.cl-meta') || {}).textContent || '' };
    btn.focus(); btn.click();
    return { clicked: true, name: __t90.nameOf(btn).slice(0, 100), target: btn.getAttribute('data-jump-evidence'), list: btn.getAttribute('data-jump-evidence-list') };
  })()`);
}

async function cloudAcceptAllDecisions(browser) {
  for (let guard = 0; guard < 8; guard += 1) {
    const remaining = await browser.evaluate("Array.from(document.querySelectorAll('#decisionForm [data-decision-for]')).map(function (el) { return el.getAttribute('data-finding-id'); })");
    if (!remaining.length) return;
    const fid = remaining[0];
    await browser.evaluate(`(() => { const b = document.querySelector('#decisionForm [data-decision-for="${fid}"] [data-decision-confirm]'); if (b) { b.focus(); b.click(); } return true; })()`);
    await sleep(520);
  }
}

async function testCloudDesktop1440(browser) {
  const vp = { id: '1440x900', w: 1440, h: 900 };
  const surface = 'cloud';
  const { app, keyResult } = await startCloudScenario(browser, vp, { injectKey: true });
  const reqCountAtGate = () => browser.telemetry.requests.length;
  try {
    record('cloud-key-modal-check', { area: 'security', surface, severity: 'P1', ac: 'AC-37', name: '云端 Key 弹窗注入伪 Key 仅检查配置状态、不保存输入' }, Boolean(keyResult && keyResult.opened && keyResult.modalHiddenAfter && keyResult.inputEmptyAfter), { keyResult });

    // AC-30：空工作区（入口态）工作台证据页签无工具/无卡片/无交叉控件
    await browser.evaluate("(() => { const b = document.getElementById('btnWbToggle'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(280);
    const emptyWs = await browser.evaluate(`(() => {
      const f = __t90.evFilterState();
      const cards = __t90.allCards().length;
      const copy = document.querySelectorAll('#sourcesList [data-copy-citation]').length;
      const jumps = document.querySelectorAll('#sourcesList [data-jump-claim], #sourcesList [data-jump-evidence]').length;
      const listText = __t90.txt(document.getElementById('sourcesList'));
      return { toolsHidden: f.toolsHidden, toolsDisplayed: f.toolsDisplayed, cards, copy, jumps, listText: listText.slice(0, 120), badge: f.badge };
    })()`);
    await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(260);
    record('cloud-empty-workspace-degraded', { area: 'degrade', surface, severity: 'P1', ac: 'AC-30', name: '空工作区证据页签不显示工具栏/卡片/复制/跳转' }, emptyWs.toolsHidden === true && emptyWs.toolsDisplayed === false && emptyWs.cards === 0 && emptyWs.copy === 0 && emptyWs.jumps === 0, emptyWs);

    await cloudEnterWorkspaceAndRun(browser, '学习时间与数学成绩的观察性关联应如何表述？');
    await cloudOpenClaimFold(browser);

    // ---------- A. 锚点与真实引用（AC-01/02/03） ----------
    const evInfo = await browser.evaluate('__t90.evidenceJumpInfo()');
    const claimInfo = await browser.evaluate('__t90.claimJumpInfo()');
    const reviewInfo = await browser.evaluate('__t90.reviewJumpInfo()');
    const decisionInfo = await browser.evaluate('__t90.decisionJumpInfo()');
    const expectedEvIds = { openalex: OPENALEX_ID, arxiv: ARXIV_ID, crossref: CROSSREF_ID };
    const cardMap = {};
    for (const c of evInfo) cardMap[c.evId] = c;

    const anchorEvOk = evInfo.length === 3
      && evInfo.every((c) => c.domId === 'evidence-' + c.evId && c.tabindex === '-1' && c.hasActions && c.copyExists && c.copyText === '复制引用' && /^复制引用：/.test(c.copyAria || ''));
    record('cloud-anchor-evidence-cards', { area: 'crosslink', surface, severity: 'P0', ac: 'AC-01', name: '证据卡锚点/操作行/复制引用按钮/关联主张数量正确' }, anchorEvOk
      && cardMap[OPENALEX_ID] && cardMap[OPENALEX_ID].claims.length === 1 && cardMap[OPENALEX_ID].claims[0].target === 'clm-001'
      && cardMap[ARXIV_ID] && cardMap[ARXIV_ID].claims.length === 1 && cardMap[ARXIV_ID].claims[0].target === 'clm-002'
      && cardMap[CROSSREF_ID] && cardMap[CROSSREF_ID].claims.length === 1 && cardMap[CROSSREF_ID].claims[0].target === 'clm-003'
      && cardMap[OPENALEX_ID].claims[0].text.includes('关联主张 clm-001') && /clm-001/.test(cardMap[OPENALEX_ID].claims[0].aria), { evInfo });

    const claimAnchorOk = claimInfo.length === 10 && claimInfo.every((c) => c.domId === 'claim-' + c.id && c.tabindex === '-1');
    record('cloud-anchor-claim-items', { area: 'crosslink', surface, severity: 'P0', ac: 'AC-02', name: '主张项锚点 id=claim-<id> 与 tabindex=-1（10 条）' }, claimAnchorOk, { count: claimInfo.length, items: claimInfo.map((c) => ({ id: c.id, domId: c.domId, tabindex: c.tabindex })) });

    const withEv = claimInfo.filter((c) => c.hasJumpEvidence).map((c) => c.id).sort().join(',');
    const noEvOk = claimInfo.filter((c) => !c.hasJumpEvidence).every((c) => /无证据卡/.test(c.metaText));
    const clm009 = claimInfo.find((c) => c.id === 'clm-009');
    const claimButtonsOk = withEv === 'clm-001,clm-002,clm-003'
      && claimInfo.filter((c) => ['clm-001', 'clm-002', 'clm-003'].includes(c.id)).every((c) => c.jumpText === '查看证据' && /查看证据：主张 clm-/.test(c.jumpAria || ''))
      && noEvOk && Boolean(clm009 && /仅分析产物，无证据卡/.test(clm009.metaText));
    record('cloud-claim-view-evidence-buttons', { area: 'crosslink', surface, severity: 'P0', ac: 'AC-02', name: '仅 clm-001/002/003 有「查看证据」；无证据主张降级为无证据卡/仅分析产物' }, claimButtonsOk, { claimInfo: claimInfo.map((c) => ({ id: c.id, has: c.hasJumpEvidence, text: c.jumpText, meta: c.metaText.slice(0, 90) })) });

    const reviewAnchorOk = reviewInfo.length === 3 && reviewInfo.every((r) => r.domId === 'finding-' + r.id && r.tabindex === '-1');
    const reviewClaimOk = reviewInfo.every((r) => r.claimText && /^查看主张 clm-0\d\d$/.test(r.claimText) && r.claimTarget && r.hasEvidence === false);
    record('cloud-anchor-review-items', { area: 'crosslink', surface, severity: 'P0', ac: 'AC-03', name: '审稿发现项锚点与「查看主张」按钮（无证据不显示查看证据）' }, reviewAnchorOk && reviewClaimOk, { reviewInfo });

    const decisionAnchorOk = decisionInfo.length === 3 && decisionInfo.every((d) => !d.record && d.domId === 'decision-' + d.id && d.claimText && /^查看主张 clm-0\d\d$/.test(d.claimText) && d.claimTarget && d.hasEvidence === false && d.descExists && d.descHasInteractive === false);
    record('cloud-anchor-decision-items', { area: 'crosslink', surface, severity: 'P0', ac: 'AC-03', name: '待处理决定项锚点/查看主张/aria-describedby 指向纯文本 span' }, decisionAnchorOk, { decisionInfo });

    const advisoryCross = await browser.evaluate("(() => { const roots = [document.getElementById('llmSection'), document.querySelector('.model-block')].filter(Boolean); let n = 0; roots.forEach(function (r) { n += r.querySelectorAll('[data-jump-claim],[data-jump-evidence],[data-copy-citation],[data-crosslink-back]').length; }); return { roots: roots.length, crossControls: n }; })()");
    record('cloud-model-advisory-no-crosslink', { area: 'crosslink', surface, severity: 'P1', ac: '§3.1', name: '模型建议块无交叉跳转/复制控件' }, advisoryCross.roots >= 0 && advisoryCross.crossControls === 0, advisoryCross);
    const arxivDeg = await browser.evaluate(`(() => { const c = document.getElementById('evidence-${ARXIV_ID}'); return { exists: !!c, text: c ? __t90.txt(c).slice(0, 400) : '', doiLinks: c ? c.querySelectorAll('a[href^="https://doi.org/"]').length : null }; })()`);
    record('cloud-degraded-arxiv-no-doi', { area: 'degrade', surface, severity: 'P1', ac: 'AC-31', name: 'arXiv 无 DOI 卡显示未提供 DOI、无 doi.org 链接' }, arxivDeg.exists && /未提供 DOI/.test(arxivDeg.text) && arxivDeg.doiLinks === 0, arxivDeg);

    // ---------- B. 主张 → 证据（AC-05/06/07/08） ----------
    const jump1 = await cloudClickClaimJump(browser, 'clm-001');
    await sleep(480);
    const wb1 = await browser.evaluate('__t90.workbenchState()');
    const tab1 = await browser.evaluate('__t90.tabState()');
    const target1 = await browser.evaluate(`__t90.cardAnchor(${JSON.stringify(OPENALEX_ID)})`);
    const ann1 = await browser.evaluate('__t90.announcer()');
    const back1 = await browser.evaluate('__t90.backBar()');
    await browser.screenshot('cloud-1440-claim-jump.png');
    record('cloud-link-claim-control', { area: 'crosslink', surface, severity: 'P1', ac: 'AC-02', name: 'clm-001「查看证据」入口存在且指向 openalex 证据卡' }, jump1.clicked && jump1.target === OPENALEX_ID, jump1);
    record('cloud-link-claim-opens-evidence-tab', { area: 'crosslink', surface, severity: 'P0', ac: 'AC-05', name: '「查看证据」打开工作台证据页签' }, jump1.clicked && wb1.open && tab1.evidenceSelected && tab1.paneHidden === false && tab1.panelLabelledby === 'wbTabEvidence', { wb1, tab1 });
    record('cloud-link-claim-target-highlight', { area: 'crosslink', surface, severity: 'P0', ac: 'AC-05', name: '目标证据卡定位到面板顶部、高亮并带「已定位」标记，其余卡不高亮' }, Boolean(target1.exists && target1.isTarget && target1.flagText === '已定位' && target1.inPanel && target1.topRelPanel !== null && target1.topRelPanel >= 0 && target1.topRelPanel <= 60 && target1.othersHighlighted.length === 0), { target1 });
    record('cloud-link-claim-focus-target', { area: 'crosslink', surface, severity: 'P0', ac: 'AC-05', name: '焦点落到目标证据卡（不是 btnWbClose）' }, Boolean(target1.exists && target1.focused && wb1.activeInWb), { target1: { focused: target1.focused, tabindex: target1.tabindex }, active: { tag: wb1.activeTag, id: wb1.activeId, name: wb1.activeName } });
    record('cloud-link-claim-announcer-backbar', { area: 'crosslink', surface, severity: 'P1', ac: 'AC-05/06', name: '播报已定位证据卡/来自主张，返回条显示来自主张 clm-001 与返回主张' }, /已定位证据卡/.test(ann1.announcer) && /来自主张 clm-001/.test(ann1.announcer) && back1.exists && back1.displayed && /来自主张 clm-001/.test(back1.text) && back1.btnText === '返回主张' && back1.btnAria === '返回主张 clm-001', { ann1, back1 });

    // AC-06 返回条 → 主张
    await browser.evaluate("(() => { __t90.clickSel('#wbCrosslinkBack [data-crosslink-back]'); return true; })()");
    await sleep(480);
    const claimBack = await browser.evaluate("__t90.claimAnchor('clm-001')");
    const backAfter = await browser.evaluate('__t90.backBar()');
    const targetsAfterBack = await browser.evaluate('__t90.crosslinkTargets()');
    const annBack = await browser.evaluate('__t90.announcer()');
    record('cloud-link-claim-return-back', { area: 'crosslink', surface, severity: 'P0', ac: 'AC-06', name: '返回条回到来源主张 clm-001：高亮/聚焦/清除证据高亮/隐藏返回条/播报' }, Boolean(claimBack.exists && claimBack.isTarget && claimBack.flagText === '已定位' && claimBack.activeIsSelf && backAfter.hidden === true && targetsAfterBack.every((t) => !/evidence-/.test(t.id || '')) && /已返回主张 clm-001/.test(annBack.announcer)), { claimBack, backAfter, targetsAfterBack, annBack });

    // 重新查看证据 → 关闭工作台 → 焦点回触发按钮（或 toggle）
    const jumpAgain = await cloudClickClaimJump(browser, 'clm-001');
    await sleep(420);
    await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(360);
    const wbClosed1 = await browser.evaluate('__t90.workbenchState()');
    const hlAfterClose = await browser.evaluate('__t90.crosslinkTargets()');
    const focusBackOk = wbClosed1.activeId === 'btnWbToggle' || /查看证据/.test(wbClosed1.activeName || '');
    record('cloud-link-claim-close-returns-trigger', { area: 'crosslink', surface, severity: 'P1', ac: 'AC-06', name: '关闭工作台清除证据高亮并返回焦点（触发按钮/工作台按钮）' }, jumpAgain.clicked && !wbClosed1.open && hlAfterClose.length === 0 && focusBackOk && !wbClosed1.activeIsBody, { wbClosed1, hlAfterClose });

    // AC-07：带筛选时跳转重置筛选
    await browser.evaluate("(() => { const b = document.getElementById('btnWbToggle'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(280);
    await browser.evaluate("(() => { const t = document.querySelector('[data-wb-tab=\"evidence\"]'); if (t) { t.focus(); t.click(); } return true; })()");
    await sleep(240);
    await browser.evaluate("(() => { __t90.setInput('#evSearch', 'curie'); return true; })()");
    await sleep(220);
    await browser.evaluate("(() => { __t90.setSelect('#evFilterCategory', 'demo_corpus'); return true; })()");
    await sleep(220);
    const beforeJumpFiltered = await browser.evaluate('__t90.evFilterState()');
    const jumpFiltered = await cloudClickClaimJump(browser, 'clm-001');
    await sleep(480);
    const afterJumpFiltered = await browser.evaluate('__t90.evFilterState()');
    const targetFiltered = await browser.evaluate(`__t90.cardAnchor(${JSON.stringify(OPENALEX_ID)})`);
    record('cloud-link-filter-reset-on-jump', { area: 'crosslink', surface, severity: 'P1', ac: 'AC-07', name: '交叉跳转重置搜索/类别/相关度并显示全部 N/N，目标高亮' }, jumpFiltered.clicked && beforeJumpFiltered.visibleCount === 0 && afterJumpFiltered.searchValue === '' && afterJumpFiltered.catValue === 'all' && afterJumpFiltered.relValue === 'all' && /显示 3 \/ 3 张/.test(afterJumpFiltered.countText || '') && targetFiltered.isTarget, { beforeJumpFiltered: { count: beforeJumpFiltered.countText, visible: beforeJumpFiltered.visibleCount }, afterJumpFiltered, targetFiltered: { isTarget: targetFiltered.isTarget, topRelPanel: targetFiltered.topRelPanel } });

    // AC-08：无效目标不抛错、不改高亮
    const invalid = await browser.evaluate(`(() => {
      const li = document.querySelector('#claimsList li.claim-item[data-claim-id="clm-003"]');
      const btn = li ? li.querySelector('[data-jump-evidence]') : null;
      if (!btn) return { ok: false, reason: 'no button' };
      const orig = btn.getAttribute('data-jump-evidence');
      const origList = btn.getAttribute('data-jump-evidence-list');
      btn.setAttribute('data-jump-evidence', 'ev-missing-t90');
      btn.setAttribute('data-jump-evidence-list', 'ev-missing-t90');
      const before = document.querySelectorAll('.is-crosslink-target').length;
      btn.focus(); btn.click();
      return { ok: true, orig, origList, before };
    })()`);
    await sleep(420);
    const invalidState = await browser.evaluate(`(() => ({ ann: __t90.announcer(), targets: document.querySelectorAll('.is-crosslink-target').length, wb: __t90.workbenchState().open }))()`);
    await browser.evaluate(`(() => { const li = document.querySelector('#claimsList li.claim-item[data-claim-id="clm-003"]'); const btn = li ? li.querySelector('[data-jump-evidence]') : null; if (btn) { btn.setAttribute('data-jump-evidence', ${JSON.stringify(CROSSREF_ID)}); btn.setAttribute('data-jump-evidence-list', ${JSON.stringify(CROSSREF_ID)}); } return true; })()`);
    record('cloud-link-invalid-target', { area: 'crosslink', surface, severity: 'P1', ac: 'AC-08', name: '不存在的证据目标：无异常、无新高亮、播报/ toast 含未找到对应证据卡' }, invalid.ok && (/未找到对应证据卡/.test(invalidState.ann.announcer) || /未找到对应证据卡/.test(invalidState.ann.toast)) && invalidState.targets === invalid.before, { invalid, invalidState });

    // ---------- C. 证据 / 审稿 / 决定 → 主张（AC-09/10） ----------
    // 先把工作台打开到证据页签，点击 openalex 卡「关联主张 clm-001」
    await browser.evaluate("(() => { const b = document.getElementById('btnWbToggle'); const wb = __t90.workbenchState(); if (!wb.open && b) { b.focus(); b.click(); } return true; })()");
    await sleep(280);
    await browser.evaluate("(() => { const t = document.querySelector('[data-wb-tab=\"evidence\"]'); if (t) { t.focus(); t.click(); } return true; })()");
    await sleep(240);
    const evBackClick = await browser.evaluate(`(() => {
      const card = document.getElementById('evidence-${OPENALEX_ID}');
      const btn = card ? card.querySelector('[data-jump-claim]') : null;
      if (!btn) return { clicked: false, reason: 'no 关联主张 button' };
      btn.focus(); btn.click();
      return { clicked: true, name: __t90.nameOf(btn).slice(0, 100), target: btn.getAttribute('data-jump-claim') };
    })()`);
    await sleep(480);
    const claim1 = await browser.evaluate("__t90.claimAnchor('clm-001')");
    const wbAfterBack = await browser.evaluate('__t90.workbenchState()');
    const annAfterBack = await browser.evaluate('__t90.announcer()');
    const backAfterBack = await browser.evaluate('__t90.backBar()');
    const targetsAfterBack2 = await browser.evaluate('__t90.crosslinkTargets()');
    record('cloud-link-evidence-back-claim', { area: 'crosslink', surface, severity: 'P0', ac: 'AC-09', name: '证据卡「关联主张 clm-001」桌面保持工作台打开、主张高亮/聚焦/播报/清证据高亮' }, evBackClick.clicked && evBackClick.target === 'clm-001' && wbAfterBack.open && claim1.exists && claim1.isTarget && claim1.flagText === '已定位' && claim1.activeIsSelf && /已定位主张 clm-001/.test(annAfterBack.announcer) && backAfterBack.hidden === true && targetsAfterBack2.every((t) => !/evidence-/.test(t.id || '')), { evBackClick, claim1, wbAfterBack: { open: wbAfterBack.open }, annAfterBack, backAfterBack, targetsAfterBack2 });

    // 审稿发现 fnd-001「查看主张 clm-009」
    const reviewClick = await browser.evaluate(`(() => {
      const li = document.getElementById('finding-fnd-001') || document.querySelector('#reviewList li.finding-item[data-finding-id="fnd-001"]');
      const btn = li ? li.querySelector('[data-jump-claim]') : null;
      if (!btn) return { clicked: false, reason: 'no review claim button' };
      __t90.openDetails(li);
      btn.focus(); btn.click();
      return { clicked: true, name: __t90.nameOf(btn).slice(0, 100), target: btn.getAttribute('data-jump-claim') };
    })()`);
    await sleep(480);
    const claim9a = await browser.evaluate("__t90.claimAnchor('clm-009')");
    const ann9a = await browser.evaluate('__t90.announcer()');
    record('cloud-link-review-claim-jump', { area: 'crosslink', surface, severity: 'P1', ac: 'AC-10', name: '审稿发现卡「查看主张 clm-009」→ 主张高亮/聚焦' }, reviewClick.clicked && reviewClick.target === 'clm-009' && claim9a.exists && claim9a.isTarget && claim9a.activeIsSelf && /已定位主张 clm-009/.test(ann9a.announcer), { reviewClick, claim9a, ann9a });

    // 待处理决定 fnd-001「查看主张 clm-009」
    const decisionClick = await browser.evaluate(`(() => {
      const li = document.getElementById('decision-fnd-001') || document.querySelector('#decisionForm [data-decision-for="fnd-001"]');
      const btn = li ? li.querySelector('[data-jump-claim]') : null;
      if (!btn) return { clicked: false, reason: 'no decision claim button' };
      btn.focus(); btn.click();
      return { clicked: true, name: __t90.nameOf(btn).slice(0, 100), target: btn.getAttribute('data-jump-claim') };
    })()`);
    await sleep(480);
    const claim9b = await browser.evaluate("__t90.claimAnchor('clm-009')");
    record('cloud-link-decision-pending-claim-jump', { area: 'crosslink', surface, severity: 'P1', ac: 'AC-10', name: '待处理决定卡「查看主张 clm-009」→ 主张高亮/聚焦' }, decisionClick.clicked && decisionClick.target === 'clm-009' && claim9b.exists && claim9b.isTarget && claim9b.activeIsSelf, { decisionClick, claim9b });

    // ---------- D. 复制引用（AC-13/14/15/17） ----------
    await browser.evaluate("(() => { const b = document.getElementById('btnWbToggle'); const wb = __t90.workbenchState(); if (!wb.open && b) { b.focus(); b.click(); } return true; })()");
    await sleep(280);
    await browser.evaluate("(() => { const t = document.querySelector('[data-wb-tab=\"evidence\"]'); if (t) { t.focus(); t.click(); } return true; })()");
    await sleep(260);
    await browser.evaluate('__t90.installClipboard()');

    const copyInfo = await browser.evaluate("['" + [OPENALEX_ID, CROSSREF_ID, ARXIV_ID].join("','") + "'].map(function (id) { return { id: id, info: __t90.copyBtnInfo(id) }; })");
    record('cloud-cite-controls', { area: 'citation', surface, severity: 'P1', ac: 'AC-01/13', name: '3 张证据卡均有「复制引用」按钮与 aria-label' }, copyInfo.length === 3 && copyInfo.every((x) => x.info.found && x.info.text === '复制引用' && /^复制引用：/.test(x.info.aria || '')), copyInfo);

    const copyTexts = {};
    const copyOrder = [['openalex', OPENALEX_ID], ['crossref', CROSSREF_ID], ['arxiv', ARXIV_ID]];
    for (const [key, evId] of copyOrder) {
      await browser.evaluate(`(() => { __t90.clickCopy(${JSON.stringify(evId)}); return true; })()`);
      await sleep(260);
      const cs = await browser.evaluate('__t90.clipState()');
      copyTexts[key] = cs.last || '';
      if (key === 'openalex') {
        const btn = await browser.evaluate(`__t90.copyBtnInfo(${JSON.stringify(evId)})`);
        const ann = await browser.evaluate('__t90.announcer()');
        const fb = await browser.evaluate('__t90.focusInfo()');
        await browser.screenshot('cloud-1440-copy-success.png');
        record('cloud-cite-success-feedback', { area: 'citation', surface, severity: 'P1', ac: 'AC-14', name: '复制成功：按钮已复制/data-copy-state=ok/hint/播报/焦点留在按钮' }, btn.found && btn.text === '已复制' && btn.state === 'ok' && btn.hint === '已复制引用（纯文本）' && /已复制引用/.test(ann.announcer) && fb.name.includes('复制引用'), { btn, ann, focus: fb });
      }
      await sleep(1950);
      if (key === 'openalex') {
        const restored = await browser.evaluate(`__t90.copyBtnInfo(${JSON.stringify(evId)})`);
        record('cloud-cite-success-restore', { area: 'citation', surface, severity: 'P2', ac: 'AC-14', name: '复制成功约 1.8s 后按钮文案恢复「复制引用」（信息项）' }, restored.found && restored.text === '复制引用' && restored.state === null, restored);
      }
    }
    record('cloud-cite-exact-openalex', { area: 'citation', surface, severity: 'P0', ac: 'AC-13', name: 'openalex 复制引用文本逐字等于规格期望值' }, exactCitation(copyTexts.openalex, EXPECT_OPENALEX_CITATION), { actual: copyTexts.openalex, expected: EXPECT_OPENALEX_CITATION });
    record('cloud-cite-exact-crossref', { area: 'citation', surface, severity: 'P0', ac: 'AC-13', name: 'crossref 复制引用文本逐字等于规格期望值' }, exactCitation(copyTexts.crossref, EXPECT_CROSSREF_CITATION), { actual: copyTexts.crossref, expected: EXPECT_CROSSREF_CITATION });
    record('cloud-cite-exact-arxiv', { area: 'citation', surface, severity: 'P0', ac: 'AC-13', name: 'arxiv（无 DOI）复制引用逐字等于规格期望值（无 DOI 段）' }, exactCitation(copyTexts.arxiv, EXPECT_ARXIV_CITATION) && !/DOI:/.test(copyTexts.arxiv) && !/10\.\d{4,9}\//.test(copyTexts.arxiv), { actual: copyTexts.arxiv, expected: EXPECT_ARXIV_CITATION });
    const allCopyTexts = [copyTexts.openalex, copyTexts.crossref, copyTexts.arxiv];
    record('cloud-cite-no-internal-tokens', { area: 'citation', surface, severity: 'P0', ac: 'AC-13', name: '复制文本为纯文本单行、不含 ev-/sha256/真实公开来源/中相关/未提供/HTML' }, allCopyTexts.every((t) => citationShapeOk(t) && !/ev-/.test(t) && !/sha256/i.test(t) && !/真实公开来源/.test(t) && !/中相关/.test(t) && !/未提供/.test(t) && !/https?:\/\/doi\.org\/\s*$/.test(t)), { texts: allCopyTexts });

    // 失败反馈（writeText reject）
    await browser.evaluate("__t90.setClipMode('fail')");
    await browser.evaluate(`(() => { __t90.clickCopy(${JSON.stringify(OPENALEX_ID)}); return true; })()`);
    await sleep(360);
    const failBtn = await browser.evaluate(`__t90.copyBtnInfo(${JSON.stringify(OPENALEX_ID)})`);
    const failFb = await browser.evaluate(`__t90.fallbackInfo(${JSON.stringify(OPENALEX_ID)})`);
    const failAnn = await browser.evaluate('__t90.announcer()');
    const failFocus = await browser.evaluate('__t90.focusInfo()');
    const failClip = await browser.evaluate('__t90.clipState()');
    await browser.screenshot('cloud-1440-copy-fail.png');
    record('cloud-cite-failure-reject', { area: 'citation', surface, severity: 'P0', ac: 'AC-15', name: '剪贴板拒绝：按钮复制失败/data-copy-state=error/hint/手动复制区/播报/焦点仍在按钮' }, failBtn.found && failBtn.text === '复制失败' && failBtn.state === 'error' && /复制失败/.test(failBtn.hint || '') && failFb.exists && failFb.textareaExists && failFb.readonly === true && failFb.value === EXPECT_OPENALEX_CITATION && /纯文本引用（手动复制）/.test(failFb.label || '') && /复制失败/.test(failAnn.announcer) && failFocus.name.includes('复制引用') && failClip.calls.length >= 4, { failBtn, failFb: { ...failFb, value: String(failFb.value || '').slice(0, 120) }, failAnn, failFocus, clipCalls: failClip.calls.length });
    // Tab 进入手动复制 textarea
    await browser.pressKey('Tab');
    await sleep(120);
    const tabToTa = await browser.evaluate(`__t90.fallbackInfo(${JSON.stringify(OPENALEX_ID)})`);
    record('cloud-cite-failure-tab-textarea', { area: 'citation', surface, severity: 'P2', ac: 'AC-15', name: '失败后 Tab 可进入手动复制 textarea（信息项）' }, tabToTa.activeIsTextarea === true, { activeIsTextarea: tabToTa.activeIsTextarea, activeTag: tabToTa.activeTag });

    // 失败反馈（navigator.clipboard 不存在）
    await browser.evaluate("__t90.setClipMode('missing')");
    await browser.evaluate(`(() => { __t90.clickCopy(${JSON.stringify(CROSSREF_ID)}); return true; })()`);
    await sleep(360);
    const missBtn = await browser.evaluate(`__t90.copyBtnInfo(${JSON.stringify(CROSSREF_ID)})`);
    const missFb = await browser.evaluate(`__t90.fallbackInfo(${JSON.stringify(CROSSREF_ID)})`);
    record('cloud-cite-failure-missing', { area: 'citation', surface, severity: 'P1', ac: 'AC-15', name: 'navigator.clipboard 不存在：显示复制失败与手动复制区，不谎报成功' }, missBtn.found && missBtn.text === '复制失败' && missBtn.state === 'error' && missFb.exists && missFb.textareaExists && missFb.value === EXPECT_CROSSREF_CITATION, { missBtn, missFb: { ...missFb, value: String(missFb.value || '').slice(0, 120) } });
    await browser.evaluate("__t90.setClipMode('ok')");
    await sleep(300);

    // 键盘 Enter 触发复制 + focus-visible 轮廓
    await browser.evaluate("__t90.installClipboard()");
    const focusCopy = await browser.evaluate(`(() => { __t90.focusEl(document.querySelector('[data-copy-citation="${ARXIV_ID}"]')); return true; })()`);
    await browser.pressKey('Enter');
    await sleep(260);
    const kbClip = await browser.evaluate('__t90.clipState()');
    record('cloud-cite-keyboard-enter', { area: 'citation', surface, severity: 'P1', ac: 'AC-17', name: '键盘 Enter 触发「复制引用」' }, focusCopy && kbClip.calls.length >= 1 && exactCitation(kbClip.last, EXPECT_ARXIV_CITATION), { clip: { calls: kbClip.calls.length, last: kbClip.last.slice(0, 80) } });
    await sleep(1900);
    // 通过键盘 Tab 到达搜索框/复制按钮并检查 :focus-visible 轮廓（用真实 Tab）
    await browser.evaluate("(() => { const s = document.getElementById('evSearch'); if (s) s.focus(); return true; })()");
    await sleep(120);
    let outlineInfo = null;
    for (let i = 0; i < 12; i += 1) {
      await browser.pressKey('Tab');
      await sleep(60);
      const f = await browser.evaluate('__t90.focusInfo()');
      if (/复制引用/.test(f.name)) { outlineInfo = f; break; }
    }
    record('cloud-a11y-focus-visible', { area: 'a11y', surface, severity: 'P1', ac: 'AC-17/35', name: 'Tab 可达复制引用且 :focus-visible 为实色 2px 轮廓' }, Boolean(outlineInfo && /solid/.test(outlineInfo.outline) && /2px/.test(outlineInfo.outline) && /rgb\(24, 24, 27\)/.test(outlineInfo.outline)), { outlineInfo });
    const copyHeightDesktop = await browser.evaluate(`__t90.copyBtnInfo(${JSON.stringify(OPENALEX_ID)}).height`);
    record('cloud-cite-button-height-desktop', { area: 'a11y', surface, severity: 'P2', ac: 'AC-17', name: '桌面复制按钮高度 ≥32px（信息项）' }, typeof copyHeightDesktop === 'number' && copyHeightDesktop >= 32, { height: copyHeightDesktop });

    // ---------- E. 搜索与筛选（AC-18…AC-23） ----------
    const f0 = await browser.evaluate('__t90.evFilterState()');
    const toolsOk = f0.toolsExists && f0.toolsDisplayed && f0.searchExists && f0.searchAttrs && f0.searchAttrs.type === 'search' && f0.searchAttrs.aria === '搜索证据卡' && f0.searchAttrs.controls === 'sourcesList'
      && f0.catOptions && f0.catOptions.length >= 6 && f0.catOptions.some((o) => o.value === 'all' && /全部类别/.test(o.text)) && f0.catOptions.some((o) => o.value === 'demo_corpus' && /演示语料/.test(o.text))
      && f0.relOptions && f0.relOptions.length >= 5 && f0.relOptions.some((o) => o.value === 'high' && /高相关/.test(o.text)) && f0.relOptions.some((o) => o.value === 'weak' && /弱相关/.test(o.text))
      && f0.clearExists && f0.clearHidden === true && f0.resetExists && f0.resetHidden === true
      && f0.countText === '显示 3 / 3 张' && f0.countAttrs && f0.countAttrs.role === 'status' && f0.countAttrs.live === 'polite' && f0.countAttrs.atomic === 'true'
      && f0.badge === '3' && /3 张/.test(f0.summary || '');
    record('cloud-filter-tools-present', { area: 'filter', surface, severity: 'P0', ac: 'AC-18/34', name: '证据工具栏/搜索/类别/相关度/计数/清空/重置初始状态与 aria 正确' }, toolsOk, { f0 });

    const reqBeforeFilters = reqCountAtGate();
    await browser.evaluate("(() => { __t90.setInput('#evSearch', 'curie'); return true; })()");
    await sleep(260);
    const fCurie = await browser.evaluate('__t90.evFilterState()');
    record('cloud-filter-search-curie', { area: 'filter', surface, severity: 'P0', ac: 'AC-19', name: '搜索 curie → 仅 crossref 1 张，计数 1/3，页签计数仍 3，清空按钮可见' }, fCurie.visibleCount === 1 && fCurie.visibleIds[0] === CROSSREF_ID && fCurie.countText === '显示 1 / 3 张' && fCurie.badge === '3' && fCurie.clearHidden === false, { fCurie });
    await browser.evaluate("(() => { __t90.setInput('#evSearch', 'doi'); return true; })()");
    await sleep(260);
    const fDoi = await browser.evaluate('__t90.evFilterState()');
    record('cloud-filter-search-doi', { area: 'filter', surface, severity: 'P0', ac: 'AC-19', name: '搜索 doi → 2 张（openalex+crossref，不含 arXiv）' }, fDoi.visibleCount === 2 && fDoi.visibleIds.includes(OPENALEX_ID) && fDoi.visibleIds.includes(CROSSREF_ID) && !fDoi.visibleIds.includes(ARXIV_ID) && fDoi.countText === '显示 2 / 3 张', { fDoi });
    await browser.evaluate("(() => { __t90.setInput('#evSearch', '10.1234/ui.2001'); return true; })()");
    await sleep(260);
    const fNone = await browser.evaluate('__t90.evFilterState()');
    record('cloud-filter-search-no-match', { area: 'filter', surface, severity: 'P0', ac: 'AC-21/34', name: '搜索 10.1234/ui.2001 → 0 张 + 无结果块（无 role=status）+ 计数 0/3 + 工具栏仍可见' }, fNone.visibleCount === 0 && fNone.emptyExists && /没有匹配的证据卡/.test(fNone.emptyText || '') && /重置筛选/.test(fNone.emptyText || '') && fNone.emptyRole === null && fNone.countText === '显示 0 / 3 张' && fNone.toolsDisplayed === true, { fNone });
    // 空态重置
    await browser.evaluate("(() => { const b = document.querySelector('[data-ev-reset]') || document.getElementById('evFilterReset'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(320);
    const fResetEmpty = await browser.evaluate('__t90.evFilterState()');
    const annResetEmpty = await browser.evaluate('__t90.announcer()');
    record('cloud-filter-empty-reset', { area: 'filter', surface, severity: 'P1', ac: 'AC-21', name: '空态重置筛选：恢复 3 张、输入空、下拉 all、重置隐藏、焦点回搜索框、播报已重置筛选' }, fResetEmpty.visibleCount === 3 && fResetEmpty.searchValue === '' && fResetEmpty.catValue === 'all' && fResetEmpty.relValue === 'all' && fResetEmpty.resetHidden === true && fResetEmpty.activeId === 'evSearch' && /已重置筛选/.test(annResetEmpty.announcer), { fResetEmpty: { visibleCount: fResetEmpty.visibleCount, searchValue: fResetEmpty.searchValue, catValue: fResetEmpty.catValue, relValue: fResetEmpty.relValue, resetHidden: fResetEmpty.resetHidden, activeId: fResetEmpty.activeId }, annResetEmpty });

    // 相关度 / 类别 / 组合
    await browser.evaluate("(() => { __t90.setSelect('#evFilterRelevance', 'medium'); return true; })()");
    await sleep(260);
    const fMed = await browser.evaluate('__t90.evFilterState()');
    await browser.evaluate("(() => { __t90.setSelect('#evFilterRelevance', 'high'); return true; })()");
    await sleep(260);
    const fHigh = await browser.evaluate('__t90.evFilterState()');
    record('cloud-filter-relevance', { area: 'filter', surface, severity: 'P0', ac: 'AC-20', name: '相关度 medium→3 张；high→0 张且计数同步' }, fMed.visibleCount === 3 && fMed.countText === '显示 3 / 3 张' && fHigh.visibleCount === 0 && fHigh.countText === '显示 0 / 3 张' && fHigh.emptyExists, { med: { visibleCount: fMed.visibleCount, count: fMed.countText }, high: { visibleCount: fHigh.visibleCount, count: fHigh.countText, empty: fHigh.emptyText } });
    await browser.evaluate("(() => { __t90.setSelect('#evFilterRelevance', 'all'); __t90.setSelect('#evFilterCategory', 'demo_corpus'); return true; })()");
    await sleep(260);
    const fDemo = await browser.evaluate('__t90.evFilterState()');
    record('cloud-filter-category-demo', { area: 'filter', surface, severity: 'P1', ac: 'AC-20', name: '类别 demo_corpus → 0 张且计数 0/3' }, fDemo.visibleCount === 0 && fDemo.countText === '显示 0 / 3 张' && fDemo.emptyExists, { fDemo: { visibleCount: fDemo.visibleCount, count: fDemo.countText, empty: fDemo.emptyText } });
    await browser.evaluate("(() => { __t90.setSelect('#evFilterCategory', 'real_public'); __t90.setSelect('#evFilterRelevance', 'medium'); __t90.setInput('#evSearch', 'study'); return true; })()");
    await sleep(280);
    const fCombo = await browser.evaluate('__t90.evFilterState()');
    record('cloud-filter-combo', { area: 'filter', surface, severity: 'P0', ac: 'AC-20', name: '组合 study + real_public + medium → 仅 openalex 1 张' }, fCombo.visibleCount === 1 && fCombo.visibleIds[0] === OPENALEX_ID && fCombo.countText === '显示 1 / 3 张', { fCombo });
    // 重置按钮
    await browser.evaluate("(() => { __t90.clickSel('#evFilterReset'); return true; })()");
    await sleep(320);
    const fResetBtn = await browser.evaluate('__t90.evFilterState()');
    record('cloud-filter-reset-button', { area: 'filter', surface, severity: 'P1', ac: 'AC-22', name: '重置筛选按钮恢复全部并清空输入/下拉、焦点回搜索框' }, fResetBtn.visibleCount === 3 && fResetBtn.searchValue === '' && fResetBtn.catValue === 'all' && fResetBtn.relValue === 'all' && fResetBtn.resetHidden === true && fResetBtn.activeId === 'evSearch', { fResetBtn: { visibleCount: fResetBtn.visibleCount, searchValue: fResetBtn.searchValue, catValue: fResetBtn.catValue, relValue: fResetBtn.relValue, resetHidden: fResetBtn.resetHidden, activeId: fResetBtn.activeId } });
    // 清空只清搜索、保留类别
    await browser.evaluate("(() => { __t90.setSelect('#evFilterCategory', 'real_public'); __t90.setInput('#evSearch', 'curie'); return true; })()");
    await sleep(260);
    const beforeClear = await browser.evaluate('__t90.evFilterState()');
    await browser.evaluate("(() => { __t90.clickSel('#evSearchClear'); return true; })()");
    await sleep(300);
    const fClear = await browser.evaluate('__t90.evFilterState()');
    record('cloud-filter-search-clear', { area: 'filter', surface, severity: 'P1', ac: 'AC-22', name: '清空按钮只清搜索、保留类别、焦点回搜索框' }, beforeClear.visibleCount === 1 && fClear.searchValue === '' && fClear.catValue === 'real_public' && fClear.visibleCount === 3 && fClear.activeId === 'evSearch', { beforeClear: { visibleCount: beforeClear.visibleCount }, fClear: { searchValue: fClear.searchValue, catValue: fClear.catValue, visibleCount: fClear.visibleCount, activeId: fClear.activeId } });
    await browser.evaluate("(() => { __t90.setSelect('#evFilterCategory', 'all'); return true; })()");
    await sleep(220);
    // 页签持久 + 关闭重开持久
    await browser.evaluate("(() => { __t90.setInput('#evSearch', 'curie'); return true; })()");
    await sleep(260);
    const beforeTabs = await browser.evaluate('__t90.evFilterState()');
    await browser.evaluate("(() => { __t90.clickSel('[data-wb-tab=\"trace\"]'); return true; })()");
    await sleep(220);
    await browser.evaluate("(() => { __t90.clickSel('[data-wb-tab=\"artifacts\"]'); return true; })()");
    await sleep(220);
    await browser.evaluate("(() => { __t90.clickSel('[data-wb-tab=\"evidence\"]'); return true; })()");
    await sleep(300);
    const afterTabs = await browser.evaluate('__t90.evFilterState()');
    await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(280);
    await browser.evaluate("(() => { const b = document.getElementById('btnWbToggle'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(300);
    const afterReopen = await browser.evaluate('__t90.evFilterState()');
    record('cloud-filter-tab-persist', { area: 'filter', surface, severity: 'P1', ac: 'AC-23', name: '搜索/筛选切换页签与关闭重开后保留（curie→1 张→显示 1/3）' }, beforeTabs.visibleCount === 1 && afterTabs.searchValue === 'curie' && afterTabs.visibleCount === 1 && afterTabs.countText === '显示 1 / 3 张' && afterTabs.badge === '3' && afterReopen.searchValue === 'curie' && afterReopen.visibleCount === 1 && afterReopen.countText === '显示 1 / 3 张', { beforeTabs: { searchValue: beforeTabs.searchValue, visible: beforeTabs.visibleCount }, afterTabs: { searchValue: afterTabs.searchValue, visible: afterTabs.visibleCount, count: afterTabs.countText, badge: afterTabs.badge }, afterReopen: { searchValue: afterReopen.searchValue, visible: afterReopen.visibleCount, count: afterReopen.countText } });
    const stFilter = await browser.evaluate('__t90.storageState()');
    const reqAfterFilters = reqCountAtGate();
    record('cloud-filter-no-network', { area: 'filter', surface, severity: 'P1', ac: 'AC-37', name: '搜索/筛选/复制期间无新增网络请求' }, f0.toolsExists === true && reqAfterFilters === reqBeforeFilters, { toolsExists: f0.toolsExists, before: reqBeforeFilters, after: reqAfterFilters });
    record('cloud-filter-storage-url-zero', { area: 'security', surface, severity: 'P0', ac: 'AC-23/37', name: '搜索/筛选/跳转/复制后 storage 长度 0 且 URL 不变' }, stFilter.ls === 0 && stFilter.ss === 0 && stFilter.href === `${app.base}/cloud`, { ls: stFilter.ls, ss: stFilter.ss, href: stFilter.href });

    // 清空搜索恢复，关闭工作台
    await browser.evaluate("(() => { __t90.clickSel('#evSearchClear'); return true; })()");
    await sleep(260);
    await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(300);

    // ---------- a11y：aria / 重复 ID / reduced-motion / 1440 布局 ----------
    const inv = await browser.evaluate('__t90.newControls()');
    const buttons = inv.filter((c) => ['BUTTON'].includes(c.tag));
    const contextButtons = await browser.evaluate(`(() => {
      const list = Array.from(document.querySelectorAll('[data-jump-evidence],[data-jump-claim],[data-copy-citation],[data-crosslink-back]'));
      return list.map(function (el) { return { tag: el.tagName, type: el.getAttribute('type'), aria: el.getAttribute('aria-label') || '', text: (el.textContent || '').trim().slice(0, 40) }; });
    })()`);
    const ariaOk = inv.length >= 3 && buttons.every((c) => c.type === 'button' && (c.aria || c.name))
      && inv.some((c) => c.id === 'evSearch' && c.aria === '搜索证据卡')
      && inv.some((c) => c.id === 'evFilterCategory' && c.tag === 'SELECT')
      && inv.some((c) => c.id === 'evFilterRelevance' && c.tag === 'SELECT')
      && contextButtons.length > 0 && contextButtons.every((c) => c.tag === 'BUTTON' && c.type === 'button' && c.aria.length > 0);
    const listsNoLive = await browser.evaluate("['sourcesList','claimsList','reviewList','decisionForm'].map(function (id) { const el = document.getElementById(id); return { id: id, live: el ? el.getAttribute('aria-live') : null }; })");
    const announcerAttrs = await browser.evaluate("(() => { const a = document.getElementById('announcer'); return a ? { role: a.getAttribute('role'), live: a.getAttribute('aria-live') } : null; })()");
    record('cloud-a11y-controls-aria', { area: 'a11y', surface, severity: 'P1', ac: 'AC-34', name: '新增按钮 type=button 且有上下文 aria-label；列表无 aria-live；搜索/下拉/播报语义正确' }, ariaOk && listsNoLive.every((x) => x.live === null) && announcerAttrs && announcerAttrs.role === 'status' && announcerAttrs.live === 'polite', { controlCount: inv.length, contextButtonCount: contextButtons.length, buttonsWithoutTypeOrName: buttons.filter((c) => !(c.type === 'button' && (c.aria || c.name))).slice(0, 5), listsNoLive, announcerAttrs });
    const dup1440 = await browser.evaluate('__t90.dupIds()');
    record('cloud-a11y-no-duplicate-ids', { area: 'a11y', surface, severity: 'P0', ac: 'AC-37', name: '1440 交互后无重复 ID' }, dup1440.dupCount === 0, dup1440);
    const focusNow = await browser.evaluate('__t90.focusInfo()');
    record('cloud-a11y-focus-not-lost', { area: 'a11y', surface, severity: 'P1', ac: 'AC-35', name: '交互后焦点不落 body' }, !focusNow.isBody, focusNow);
    const of1440 = await browser.evaluate('__t90.overflow()');
    record('cloud-desktop-1440-overflow', { area: 'responsive', surface, severity: 'P1', ac: 'AC-29', name: '1440 无横向溢出' }, of1440.doc <= 1 && of1440.body <= 1, of1440);
    // 打开工作台检查 1440 布局（348 + 闸门 2 列）
    await browser.evaluate("(() => { const b = document.getElementById('btnWbToggle'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(320);
    const lm1440 = await browser.evaluate('__t90.layoutMetrics()');
    record('cloud-desktop-1440-layout', { area: 'responsive', surface, severity: 'P1', ac: 'AC-29', name: '1440 工作台展开：宽约 348、闸门 2 列、顶栏溢出 0' }, lm1440.wbW >= 340 && lm1440.wbW <= 360 && lm1440.gateCols === 2 && lm1440.topbarOverflow === 0 && lm1440.docOverflow <= 1, lm1440);
    // reduced-motion
    await browser.setReducedMotion(true);
    const rmStyles = await browser.evaluate("__t90.computedStyles('.evidence-card, .claim-item, .wb-crosslink-back, .ev-copy-btn')");
    const rmHasCopy = rmStyles.some((s) => /ev-copy-btn/.test(s.cls));
    record('cloud-a11y-reduced-motion', { area: 'a11y', surface, severity: 'P1', ac: 'AC-36', name: 'prefers-reduced-motion: reduce 下卡片/主张/返回条/复制按钮无动画过渡' }, rmHasCopy && rmStyles.every((s) => /^0s/.test(s.transition) && s.animation === 'none'), { hasCopyBtn: rmHasCopy, styles: rmStyles.slice(0, 12) });
    await browser.setReducedMotion(false);
    await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(280);

    // ---------- 决定全部接受 → 完成态决定记录跳转 → 导出/安全 ----------
    await browser.evaluate(`(() => {
      window.__t90ExportBodies = [];
      if (!window.__t90FetchWrapped) {
        window.__t90FetchWrapped = true;
        const orig = window.fetch;
        window.fetch = async function () {
          const res = await orig.apply(this, arguments);
          try {
            const u = String(arguments[0] && arguments[0].url ? arguments[0].url : arguments[0]);
            if (u.indexOf('/export') >= 0) { const clone = res.clone(); clone.json().then(function (j) { window.__t90ExportBodies.push(j); }).catch(function () {}); }
          } catch (e) { /* ignore */ }
          return res;
        };
      }
      return true;
    })()`);
    await cloudAcceptAllDecisions(browser);
    await browser.waitFor("document.getElementById('btnCloudExport') && !document.getElementById('btnCloudExport').disabled", '云端导出按钮可用', 15000);
    await sleep(420);
    await browser.injectHelpers();
    const completedInfo = await browser.evaluate('__t90.decisionJumpInfo()');
    const completedAnchorOk = completedInfo.length >= 3 && completedInfo.filter((d) => d.record).length >= 3 && completedInfo.filter((d) => d.record).every((d) => d.domId === 'decision-' + d.id && d.claimText && /^查看主张 clm-0\d\d$/.test(d.claimText));
    const completedClick = await browser.evaluate(`(() => {
      const li = document.querySelector('#decisionForm [data-decision-record="fnd-001"]');
      const btn = li ? li.querySelector('[data-jump-claim]') : null;
      if (!btn) return { clicked: false, reason: 'no completed decision claim button' };
      btn.focus(); btn.click();
      return { clicked: true, target: btn.getAttribute('data-jump-claim'), name: __t90.nameOf(btn).slice(0, 100) };
    })()`);
    await sleep(480);
    const claim9c = await browser.evaluate("__t90.claimAnchor('clm-009')");
    record('cloud-link-decision-completed-claim-jump', { area: 'crosslink', surface, severity: 'P1', ac: 'AC-10', name: '完成态决定记录「查看主张 clm-009」→ 主张高亮/聚焦' }, completedAnchorOk && completedClick.clicked && completedClick.target === 'clm-009' && claim9c.exists && claim9c.isTarget && claim9c.activeIsSelf, { completedInfo, completedClick, claim9c });

    // 导出
    await browser.evaluate("(() => { const b = document.getElementById('btnCloudExport'); if (b) { b.focus(); b.click(); } return true; })()");
    await browser.waitFor("!document.getElementById('exportConfirmModal').hidden", '云端导出确认弹窗打开', 8000);
    await browser.evaluate("(() => { const b = document.getElementById('btnExportConfirmOk'); if (b) { b.focus(); b.click(); } return true; })()");
    await browser.waitFor("document.getElementById('exportMessage').textContent.includes('导出完成')", '云端导出完成', 15000);
    await sleep(520);
    const exportInfo = await browser.evaluate("({ bodies: window.__t90ExportBodies || [], msg: document.getElementById('exportMessage').textContent, files: Array.from(document.querySelectorAll('#exportFiles .export-file .ef-name')).map(function (e) { return e.textContent; }) })");
    record('cloud-export-three-files', { area: 'security', surface, severity: 'P1', ac: 'AC-37', name: '云端导出仍生成 3 个文件' }, exportInfo.files.length === 3 && exportInfo.files.includes('research-dossier.md') && exportInfo.files.includes('run-bundle.json') && exportInfo.files.includes('cloud-supplement.json'), { files: exportInfo.files, msg: exportInfo.msg });

    const storageAfter = await browser.evaluate('__t90.storageState()');
    const domHtml = await browser.evaluate('document.documentElement.outerHTML');
    const urlStr = await browser.evaluate('location.href');
    const logsStr = app.logs.join('\n');
    const reqStr = browser.telemetry.requests.map((r) => `${r.url} ${r.postData || ''}`).join('\n');
    const exportJson = JSON.stringify(exportInfo.bodies);
    const leaks = {
      fakeKeyInDom: domHtml.includes(SECRETS.fakeKey), fakeKeyInUrl: urlStr.includes(SECRETS.fakeKey), fakeKeyInLogs: logsStr.includes(SECRETS.fakeKey), fakeKeyInRequests: reqStr.includes(SECRETS.fakeKey), fakeKeyInExport: exportJson.includes(SECRETS.fakeKey),
      llmKeyInDom: domHtml.includes(SECRETS.llmKey), llmKeyInLogs: logsStr.includes(SECRETS.llmKey), llmKeyInExport: exportJson.includes(SECRETS.llmKey),
      metricsTokenInLogs: logsStr.includes(SECRETS.metricsToken), metricsTokenInExport: exportJson.includes(SECRETS.metricsToken)
    };
    record('cloud-storage-zero-after-export', { area: 'security', surface, severity: 'P0', ac: 'AC-37', name: '导出后 localStorage/sessionStorage 长度 0' }, storageAfter.ls === 0 && storageAfter.ss === 0, { ls: storageAfter.ls, ss: storageAfter.ss });
    record('cloud-key-not-leaked', { area: 'security', surface, severity: 'P0', ac: 'AC-37', name: 'Key/指标 token 不进 DOM/URL/请求/日志/导出' }, exportInfo.bodies.length > 0 && !Object.values(leaks).some(Boolean), { leaks, exportBodyCount: exportInfo.bodies.length });
    record('cloud-console-page-errors-zero', { area: 'security', surface, severity: 'P1', ac: 'AC-37', name: '云端主流程 0 console 错误 / 0 页面异常' }, browser.telemetry.consoleErrors.length === 0 && browser.telemetry.pageErrors.length === 0, { consoleErrors: browser.telemetry.consoleErrors.slice(0, 5), pageErrors: browser.telemetry.pageErrors.slice(0, 5) });
    const external = browser.telemetry.requests.filter((r) => /^https?:/i.test(r.url) && !r.url.startsWith(app.base));
    record('cloud-no-external-requests', { area: 'security', surface, severity: 'P1', ac: 'AC-37', name: '云端主流程浏览器 0 外部请求' }, external.length === 0, { external: external.map((r) => r.url).slice(0, 5), totalRequests: browser.telemetry.requests.length });
  } finally {
    await app.close();
  }
}

// ---------------------------------------------------------------------------
// 云端场景：320×640 移动端（AC-22/24/25/26/27/31）
// ---------------------------------------------------------------------------
async function testCloudMobile320(browser) {
  const vp = { id: '320x640', w: 320, h: 640 };
  const surface = 'cloud';
  const { app } = await startCloudScenario(browser, vp, { injectKey: false });
  try {
    await cloudEnterWorkspaceAndRun(browser, '学习时间与数学成绩的观察性关联应如何表述？');
    await cloudOpenClaimFold(browser);

    // 从主张「查看证据」触发（AC-24）
    const jump = await cloudClickClaimJump(browser, 'clm-001');
    await sleep(80);
    const wb = await browser.evaluate('__t90.workbenchState()');
    const tab = await browser.evaluate('__t90.tabState()');
    const target = await browser.evaluate(`__t90.cardAnchor(${JSON.stringify(OPENALEX_ID)})`);
    const of = await browser.evaluate('__t90.overflow()');
    const panelDims = await browser.evaluate("(() => { const p = document.getElementById('wbPanel'); return p ? { sw: p.scrollWidth, cw: p.clientWidth } : null; })()");
    const ann = await browser.evaluate('__t90.announcer()');
    await browser.screenshot('cloud-320-claim-jump.png');
    record('cloud-mobile-320-jump-opens-drawer', { area: 'responsive', surface, severity: 'P0', ac: 'AC-24', name: '320 主张「查看证据」自动开抽屉：open/scrim/center inert/workbench 非 inert/aria-expanded/证据页签' }, jump.clicked && wb.open && wb.mobile && wb.cls.includes('open') && wb.scrimShown && wb.centerInert === true && wb.centerAriaHidden === 'true' && wb.inert === false && wb.toggleExpanded === 'true' && tab.evidenceSelected, { jump, wb, tab });
    record('cloud-mobile-320-target-highlight', { area: 'responsive', surface, severity: 'P0', ac: 'AC-24', name: '320 目标证据卡在抽屉可视区高亮/已定位、无横向溢出' }, Boolean(target.exists && target.isTarget && target.flagText === '已定位' && target.inPanel && target.inViewport && of.doc <= 1 && of.body <= 1 && panelDims && panelDims.sw <= panelDims.cw), { target, of, panelDims });
    record('cloud-mobile-320-focus-target', { area: 'responsive', surface, severity: 'P0', ac: 'AC-24', name: '320 焦点落到目标证据卡（在抽屉内，不是 btnWbClose）' }, Boolean(target.exists && target.focused && wb.activeInWb && wb.activeId !== 'btnWbClose'), { focused: target.focused, active: { tag: wb.activeTag, id: wb.activeId, name: wb.activeName, inWb: wb.activeInWb } });
    record('cloud-mobile-320-announcer', { area: 'responsive', surface, severity: 'P1', ac: 'AC-24', name: '320 播报已定位证据卡/来自主张 clm-001' }, /已定位证据卡/.test(ann.announcer) && /来自主张 clm-001/.test(ann.announcer), ann);

    // AC-25 三种关闭方式：Esc / btnWbClose / scrim
    await browser.pressKey('Escape');
    await sleep(380);
    const wbEsc = await browser.evaluate('__t90.workbenchState()');
    const focusEscOk = wbEsc.activeId === 'btnWbToggle' || /查看证据/.test(wbEsc.activeName || '');
    record('cloud-mobile-320-esc-close-return', { area: 'responsive', surface, severity: 'P0', ac: 'AC-25', name: '320 Esc 关闭抽屉：inert/aria-hidden/scrim 隐藏/center 恢复/焦点回触发按钮或工作台按钮' }, jump.clicked && !wbEsc.open && wbEsc.inert === true && wbEsc.ariaHidden === 'true' && wbEsc.scrimShown === false && wbEsc.centerInert === false && wbEsc.centerAriaHidden === null && wbEsc.toggleExpanded === 'false' && focusEscOk && !wbEsc.activeIsBody && wbEsc.activeVisible, { wbEsc });

    const jump2 = await cloudClickClaimJump(browser, 'clm-001');
    await sleep(420);
    const wbOpen2 = await browser.evaluate('__t90.workbenchState()');
    await browser.evaluate("(() => { const b = document.getElementById('btnWbClose'); if (b) { b.focus(); b.click(); } return true; })()");
    await sleep(380);
    const wbCloseBtn = await browser.evaluate('__t90.workbenchState()');
    const focusCloseOk = wbCloseBtn.activeId === 'btnWbToggle' || /查看证据/.test(wbCloseBtn.activeName || '');
    record('cloud-mobile-320-close-button-return', { area: 'responsive', surface, severity: 'P1', ac: 'AC-25', name: '320 关闭按钮关闭抽屉并返回焦点' }, jump2.clicked && wbOpen2.open && !wbCloseBtn.open && wbCloseBtn.inert === true && focusCloseOk && !wbCloseBtn.activeIsBody, { reopen: wbOpen2, closed: wbCloseBtn });

    const jump3 = await cloudClickClaimJump(browser, 'clm-001');
    await sleep(420);
    const wbOpen3 = await browser.evaluate('__t90.workbenchState()');
    await browser.evaluate("(() => { const s = document.getElementById('scrim'); if (s) s.click(); return true; })()");
    await sleep(380);
    const wbScrim = await browser.evaluate('__t90.workbenchState()');
    const focusScrimOk = wbScrim.activeId === 'btnWbToggle' || /查看证据/.test(wbScrim.activeName || '');
    record('cloud-mobile-320-scrim-close-return', { area: 'responsive', surface, severity: 'P1', ac: 'AC-25', name: '320 点击遮罩关闭抽屉并返回焦点' }, jump3.clicked && wbOpen3.open && !wbScrim.open && wbScrim.inert === true && wbScrim.scrimShown === false && focusScrimOk && !wbScrim.activeIsBody, { reopen: wbOpen3, closed: wbScrim });

    // AC-27 Tab 陷阱（打开抽屉后连续 Tab/Shift+Tab 留在抽屉内）
    const jump4 = await cloudClickClaimJump(browser, 'clm-001');
    await sleep(420);
    const trap = await browser.evaluate(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const wb = document.getElementById('workbench');
      return { open: __t90.workbenchState().open };
    })()`);
    await browser.evaluate("(() => { __t90.focusEl(document.querySelector('#workbench .evidence-card')); return true; })()");
    const tabTrail = [];
    for (let i = 0; i < 6; i += 1) {
      await browser.pressKey('Tab');
      await sleep(80);
      const f = await browser.evaluate('__t90.focusInfo()');
      tabTrail.push({ name: f.name.slice(0, 60), id: f.id, inWb: f.inWb, visible: f.visible });
    }
    const shiftTrail = [];
    for (let i = 0; i < 3; i += 1) {
      await browser.pressKey('Tab', { shift: true });
      await sleep(80);
      const f = await browser.evaluate('__t90.focusInfo()');
      shiftTrail.push({ name: f.name.slice(0, 60), id: f.id, inWb: f.inWb });
    }
    record('cloud-mobile-320-tab-trap', { area: 'a11y', surface, severity: 'P0', ac: 'AC-27', name: '320 抽屉打开后 Tab/Shift+Tab 均留在抽屉内并经过新控件' }, trap.open && tabTrail.every((x) => x.inWb) && shiftTrail.every((x) => x.inWb), { tabTrail, shiftTrail });
    // 关闭后抽屉 inert
    await browser.pressKey('Escape');
    await sleep(320);
    const closedInert = await browser.evaluate("(() => { const wb = document.getElementById('workbench'); const focusables = __t90.allBtns(wb, true).filter(function (b) { return !b.closest('[inert]') && !b.disabled; }).length; return { inert: wb.hasAttribute('inert'), ariaHidden: wb.getAttribute('aria-hidden'), focusableOutsideInert: focusables }; })()");
    record('cloud-mobile-320-closed-drawer-inert', { area: 'a11y', surface, severity: 'P0', ac: 'AC-27', name: '320 关闭态抽屉 inert + aria-hidden，内部控件不可聚焦' }, closedInert.inert === true && closedInert.ariaHidden === 'true' && closedInert.focusableOutsideInert === 0, closedInert);

    // AC-22 320 Esc 优先级：非空搜索先清空、不关抽屉；再按 Esc 关闭
    const jump5 = await cloudClickClaimJump(browser, 'clm-001');
    await sleep(420);
    await browser.evaluate("(() => { __t90.setInput('#evSearch', 'curie'); return true; })()");
    await sleep(260);
    const beforeEsc = await browser.evaluate('__t90.evFilterState()');
    await browser.evaluate("(() => { const s = document.getElementById('evSearch'); if (s) s.focus(); return true; })()");
    await browser.pressKey('Escape');
    await sleep(280);
    const afterEsc1 = await browser.evaluate('__t90.evFilterState()');
    const wbAfterEsc1 = await browser.evaluate('__t90.workbenchState()');
    await browser.pressKey('Escape');
    await sleep(320);
    const wbAfterEsc2 = await browser.evaluate('__t90.workbenchState()');
    record('cloud-mobile-320-esc-search-priority', { area: 'responsive', surface, severity: 'P1', ac: 'AC-22', name: '320 搜索框非空时 Esc 只清空搜索不关抽屉；空值再 Esc 关闭抽屉' }, jump5.clicked && beforeEsc.searchValue === 'curie' && beforeEsc.visibleCount === 1 && afterEsc1.searchValue === '' && afterEsc1.visibleCount === 3 && wbAfterEsc1.open === true && wbAfterEsc2.open === false, { beforeEsc: { searchValue: beforeEsc.searchValue, visible: beforeEsc.visibleCount }, afterEsc1: { searchValue: afterEsc1.searchValue, visible: afterEsc1.visibleCount }, wbAfterEsc1: { open: wbAfterEsc1.open }, wbAfterEsc2: { open: wbAfterEsc2.open } });

    // AC-09/AC-26 320 证据卡「关联主张 clm-001」→ 抽屉关闭、主张高亮/聚焦
    const jump6 = await cloudClickClaimJump(browser, 'clm-001');
    await sleep(420);
    const wbBeforeEvBack = await browser.evaluate('__t90.workbenchState()');
    const evBack = await browser.evaluate(`(() => {
      const card = document.getElementById('evidence-${OPENALEX_ID}');
      const btn = card ? card.querySelector('[data-jump-claim]') : null;
      if (!btn) return { clicked: false, reason: 'no 关联主张' };
      btn.focus(); btn.click();
      return { clicked: true, target: btn.getAttribute('data-jump-claim') };
    })()`);
    await sleep(520);
    const wbAfterEvBack = await browser.evaluate('__t90.workbenchState()');
    const claimBack320 = await browser.evaluate("__t90.claimAnchor('clm-001')");
    const foldOpen = await browser.evaluate("(() => { const d = document.querySelector('#gateSection details[data-gate-fold=\"claim\"]'); return d ? d.open : null; })()");
    const ann320Back = await browser.evaluate('__t90.announcer()');
    const mainHeight = await browser.evaluate("(() => { const m = document.getElementById('main'); const r = m.getBoundingClientRect(); return { h: +r.height.toFixed(1), top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1) }; })()");
    await browser.screenshot('cloud-320-evidence-back-claim.png');
    record('cloud-mobile-320-evidence-back-claim', { area: 'responsive', surface, severity: 'P0', ac: 'AC-09/AC-26', name: '320 证据卡「关联主张」关闭抽屉、展开主张、高亮并聚焦 #claim-clm-001' }, jump6.clicked && wbBeforeEvBack.open && evBack.clicked && evBack.target === 'clm-001' && !wbAfterEvBack.open && wbAfterEvBack.inert === true && wbAfterEvBack.scrimShown === false && wbAfterEvBack.centerInert === false && foldOpen === true && claimBack320.exists && claimBack320.isTarget && claimBack320.flagText === '已定位' && claimBack320.activeIsSelf && /已定位主张 clm-001/.test(ann320Back.announcer), { wbBeforeEvBack: { open: wbBeforeEvBack.open }, evBack, wbAfterEvBack: { open: wbAfterEvBack.open, inert: wbAfterEvBack.inert, scrimShown: wbAfterEvBack.scrimShown, centerInert: wbAfterEvBack.centerInert }, foldOpen, claimBack320, ann320Back, mainHeight, blockedByC02: mainHeight.h < 40 });
    record('cloud-mobile-320-c02-known', { area: 'responsive', surface, severity: 'P2', ac: 'AC-26', name: '记录 320 等待闸门时 #main 可见高度（已知 C-02，不计失败）' }, null, { mainHeight, blockedByC02: mainHeight.h < 40 });

    // 触控尺寸 & 溢出 & 安全
    const jump7 = await cloudClickClaimJump(browser, 'clm-001');
    await sleep(420);
    const touch = await browser.evaluate(`(() => {
      const sels = ['[data-jump-evidence]', '[data-copy-citation]', '#evSearch', '#evSearchClear', '#evFilterCategory', '#evFilterRelevance', '#evFilterReset'];
      const out = {};
      sels.forEach(function (s) { out[s] = __t90.qa(s).filter(function (e) { return __t90.visible(e); }).map(function (e) { return +__t90.rectInfo(e).h.toFixed(1); }); });
      return out;
    })()`);
    const touchHeights = Object.values(touch).flat();
    const copyH320 = await browser.evaluate(`__t90.copyBtnInfo(${JSON.stringify(OPENALEX_ID)}).height`);
    record('cloud-mobile-320-touch-targets', { area: 'a11y', surface, severity: 'P1', ac: 'AC-17/§4.5.5', name: '320 新控件（复制/搜索/下拉等）触控高度 ≥40px（信息项 P1）' }, typeof copyH320 === 'number' && copyH320 >= 40 && touchHeights.length > 0 && touchHeights.every((h) => h >= 39.5), { copyH320, touch });
    const of320 = await browser.evaluate('__t90.overflow()');
    record('cloud-mobile-320-overflow', { area: 'a11y', surface, severity: 'P1', ac: 'AC-24', name: '320 无横向溢出' }, of320.doc <= 1 && of320.body <= 1, of320);
    const dup320 = await browser.evaluate('__t90.dupIds()');
    record('cloud-mobile-320-no-duplicate-ids', { area: 'a11y', surface, severity: 'P0', ac: 'AC-37', name: '320 交互后无重复 ID' }, dup320.dupCount === 0, dup320);
    const st320 = await browser.evaluate('__t90.storageState()');
    record('cloud-mobile-320-storage-zero', { area: 'security', surface, severity: 'P0', ac: 'AC-37', name: '320 交互后 storage 长度 0' }, st320.ls === 0 && st320.ss === 0, { ls: st320.ls, ss: st320.ss });
    record('cloud-mobile-320-console-zero', { area: 'security', surface, severity: 'P1', ac: 'AC-37', name: '320 0 console 错误 / 0 页面异常' }, browser.telemetry.consoleErrors.length === 0 && browser.telemetry.pageErrors.length === 0, { consoleErrors: browser.telemetry.consoleErrors.slice(0, 5), pageErrors: browser.telemetry.pageErrors.slice(0, 5) });
  } finally {
    await app.close();
  }
}

// ---------------------------------------------------------------------------
// 云端场景：1024×768（AC-28；C-01 记录不计失败）
// ---------------------------------------------------------------------------
async function testCloud1024(browser) {
  const vp = { id: '1024x768', w: 1024, h: 768 };
  const surface = 'cloud';
  const { app } = await startCloudScenario(browser, vp, { injectKey: false });
  try {
    await cloudEnterWorkspaceAndRun(browser, '学习时间与数学成绩的观察性关联应如何表述？');
    await cloudOpenClaimFold(browser);
    // 1024 工作台关闭：主张「查看证据」→ 内联打开 348px、定位/高亮/聚焦
    const jump = await cloudClickClaimJump(browser, 'clm-001');
    await sleep(480);
    const wb = await browser.evaluate('__t90.workbenchState()');
    const tab = await browser.evaluate('__t90.tabState()');
    const target = await browser.evaluate(`__t90.cardAnchor(${JSON.stringify(OPENALEX_ID)})`);
    const of = await browser.evaluate('__t90.overflow()');
    const lm = await browser.evaluate('__t90.layoutMetrics()');
    const c01 = { topbarOverflow: lm.topbarOverflow, titleW: lm.titleW, colRects: lm.colRects, docOverflow: lm.docOverflow, known: (lm.topbarOverflow || 0) > 0 || (lm.titleW || 0) < 10 };
    await browser.screenshot('cloud-1024-claim-jump.png');
    record('cloud-desktop-1024-claim-jump', { area: 'responsive', surface, severity: 'P0', ac: 'AC-28', name: '1024 工作台关闭时主张「查看证据」→ 内联打开 348px、证据页签、目标高亮/聚焦、docOverflow≤0' }, jump.clicked && wb.open && !wb.mobile && !wb.scrimShown && tab.evidenceSelected && wb.rect.w >= 340 && wb.rect.w <= 360 && target.exists && target.isTarget && target.flagText === '已定位' && target.focused && of.doc <= 1, { jump, wb: { open: wb.open, w: wb.rect.w, mobile: wb.mobile, scrimShown: wb.scrimShown }, tab, target: { isTarget: target.isTarget, flagText: target.flagText, focused: target.focused, topRelPanel: target.topRelPanel }, overflow: of, c01Known: c01 });
    // 返回条 → 主张
    await browser.evaluate("(() => { __t90.clickSel('#wbCrosslinkBack [data-crosslink-back]'); return true; })()");
    await sleep(460);
    const claimBack = await browser.evaluate("__t90.claimAnchor('clm-001')");
    record('cloud-desktop-1024-return-back', { area: 'responsive', surface, severity: 'P1', ac: 'AC-28', name: '1024 返回条回到主张 clm-001 高亮/聚焦' }, claimBack.exists && claimBack.isTarget && claimBack.activeIsSelf, claimBack);
    // 1024 证据卡 → 关联主张：工作台保持打开、主张高亮/聚焦
    await browser.evaluate("(() => { const b = document.getElementById('btnWbToggle'); const wb = __t90.workbenchState(); if (!wb.open && b) { b.focus(); b.click(); } return true; })()");
    await sleep(280);
    await browser.evaluate("(() => { const t = document.querySelector('[data-wb-tab=\"evidence\"]'); if (t) { t.focus(); t.click(); } return true; })()");
    await sleep(240);
    const evBack = await browser.evaluate(`(() => {
      const card = document.getElementById('evidence-${OPENALEX_ID}');
      const btn = card ? card.querySelector('[data-jump-claim]') : null;
      if (!btn) return { clicked: false };
      btn.focus(); btn.click();
      return { clicked: true, target: btn.getAttribute('data-jump-claim') };
    })()`);
    await sleep(480);
    const wbAfterEv = await browser.evaluate('__t90.workbenchState()');
    const claimAfterEv = await browser.evaluate("__t90.claimAnchor('clm-001')");
    const lm2 = await browser.evaluate('__t90.layoutMetrics()');
    const c01After = { topbarOverflow: lm2.topbarOverflow, titleW: lm2.titleW, colRects: lm2.colRects, docOverflow: lm2.docOverflow };
    record('cloud-desktop-1024-evidence-to-claim', { area: 'responsive', surface, severity: 'P1', ac: 'AC-28', name: '1024 证据卡「关联主张」→ 工作台保持打开、主张高亮/聚焦' }, evBack.clicked && wbAfterEv.open && claimAfterEv.exists && claimAfterEv.isTarget && claimAfterEv.activeIsSelf, { evBack, wbAfterEv: { open: wbAfterEv.open }, claimAfterEv, c01Known: c01After });
    record('cloud-desktop-1024-c01-known', { area: 'responsive', surface, severity: 'P2', ac: 'AC-28', name: '记录 1024 打开工作台时 C-01 已知挤压（不计 T-90 失败）' }, null, { c01BeforeOpen: c01, c01AfterOpen: c01After });
    // 复制 + 筛选在 1024 仍通过（简化：复制 openalex + 搜索 curie）
    await browser.evaluate('__t90.installClipboard()');
    await browser.evaluate(`(() => { __t90.clickCopy(${JSON.stringify(OPENALEX_ID)}); return true; })()`);
    await sleep(260);
    const clip1024 = await browser.evaluate('__t90.clipState()');
    await browser.evaluate("(() => { __t90.setInput('#evSearch', 'curie'); return true; })()");
    await sleep(280);
    const f1024 = await browser.evaluate('__t90.evFilterState()');
    record('cloud-desktop-1024-copy-filter', { area: 'responsive', surface, severity: 'P1', ac: 'AC-28', name: '1024 复制引用与搜索筛选可用' }, exactCitation(clip1024.last, EXPECT_OPENALEX_CITATION) && f1024.visibleCount === 1 && f1024.visibleIds[0] === CROSSREF_ID && f1024.countText === '显示 1 / 3 张', { clip: clip1024.last, filter: { visible: f1024.visibleCount, count: f1024.countText } });
    const dup1024 = await browser.evaluate('__t90.dupIds()');
    const err1024 = { consoleErrors: browser.telemetry.consoleErrors.slice(0, 5), pageErrors: browser.telemetry.pageErrors.slice(0, 5) };
    record('cloud-desktop-1024-no-dup-ids', { area: 'a11y', surface, severity: 'P1', ac: 'AC-28', name: '1024 无重复 ID' }, dup1024.dupCount === 0, dup1024);
    record('cloud-desktop-1024-console-zero', { area: 'security', surface, severity: 'P1', ac: 'AC-28', name: '1024 0 console/页面异常' }, err1024.consoleErrors.length === 0 && err1024.pageErrors.length === 0, err1024);
  } finally {
    await app.close();
  }
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------
async function main() {
  const startedAt = new Date().toISOString();
  const fp = runStaticChecks();
  const chromeBin = findBrowser();
  const profileDir = mkdtempSync(join(tmpdir(), 't90-chrome-'));
  let chrome = null;
  let cdp = null;
  let browser = null;
  try {
    chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-features=Translate,MediaRouter,OptimizationHints', '--mute-audio', '--hide-scrollbars', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    const portFile = join(profileDir, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(portFile)) { if (Date.now() - t0 > 20000) throw new Error('Chrome 启动超时'); await sleep(50); }
    const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    cdp = new CDP(`ws://127.0.0.1:${Number(port)}${wsPath}`);
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    browser = new Browser(cdp, sessionId);
    await browser.send('Page.enable');
    await browser.send('Runtime.enable');
    await browser.send('Network.enable');
    await browser.send('Log.enable');

    // 离线回归
    try {
      await testOfflineRegression(browser);
    } catch (e) {
      record('offline-reg-scenario-error', { area: 'regression', surface: 'offline', severity: 'P0', name: '离线回归场景执行完成' }, false, { error: String(e && e.stack ? e.stack : e).slice(0, 1200) });
    }
    // 云端 1440 主流程
    try {
      await testCloudDesktop1440(browser);
    } catch (e) {
      record('cloud-1440-scenario-error', { area: 'static', surface: 'cloud', severity: 'P0', name: '云端 1440 场景执行完成' }, false, { error: String(e && e.stack ? e.stack : e).slice(0, 1200) });
    }
    // 云端 320
    try {
      await testCloudMobile320(browser);
    } catch (e) {
      record('cloud-320-scenario-error', { area: 'static', surface: 'cloud', severity: 'P0', name: '云端 320 场景执行完成' }, false, { error: String(e && e.stack ? e.stack : e).slice(0, 1200) });
    }
    // 云端 1024
    try {
      await testCloud1024(browser);
    } catch (e) {
      record('cloud-1024-scenario-error', { area: 'static', surface: 'cloud', severity: 'P0', name: '云端 1024 场景执行完成' }, false, { error: String(e && e.stack ? e.stack : e).slice(0, 1200) });
    }
  } finally {
    try { if (cdp) cdp.close(); } catch { /* ignore */ }
    try { if (chrome) chrome.kill('SIGKILL'); } catch { /* ignore */ }
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  const failed = results.filter((r) => r.passed === false);
  const p0 = failed.filter((r) => r.severity === 'P0');
  const p1 = failed.filter((r) => r.severity === 'P1');
  const p2 = failed.filter((r) => r.severity === 'P2');
  const info = results.filter((r) => r.passed === null);
  const report = {
    ok: p0.length === 0 && p1.length === 0,
    suite: 't90-crosslink-redteam',
    baseline: { originMain: '297d918f7255f87f754320bb44941822e8168559', task: 'T-90 证据与主张交叉定位（红队独立验收）', scope: '云端 P1（web/* + release/study-agent-cloud.html）；离线 Harness 仅回归' },
    startedAt,
    finishedAt: new Date().toISOString(),
    environment: { node: process.version, chrome: findBrowser() },
    note: '真实 Chrome/CDP + 本地 fixture；未访问真实外网/模型/ECS；非真人测试、非读屏器人工走查。当前基线 T-90 未实现时云端功能类失败属预期。',
    fingerprints: fp,
    totals: { checks: results.length, passed: results.filter((r) => r.passed === true).length, failed: failed.length, info: info.length, p0Failed: p0.length, p1Failed: p1.length, p2Failed: p2.length },
    failedIds: failed.map((r) => r.id),
    results
  };
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, suite: report.suite, totals: report.totals, failedIds: report.failedIds, fingerprints: fp, report: reportPath }, null, 2));
  process.exitCode = report.ok ? 0 : 1;
}

main().catch((err) => {
  try {
    const report = { ok: false, suite: 't90-crosslink-redteam', error: String(err && err.stack ? err.stack : err), startedAt: new Date().toISOString(), results };
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, JSON.stringify(report, null, 2));
  } catch { /* ignore */ }
  console.error('FATAL', err && err.stack ? err.stack : err);
  process.exitCode = 1;
});
