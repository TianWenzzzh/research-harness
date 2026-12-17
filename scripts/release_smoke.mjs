// Study Agent 单文件工作台真实 Chrome / CDP 验收（T-07B）。
// 覆盖：品牌/默认收起/首屏四要素、真实 runtime 7 阶段推进、审稿阻断、工作台四 tab 与回放、
// 人工闸门三种动作（override 必须理由）、真实导出文件、320px 无横向溢出、对比度、0 console error、0 外部请求。
// 用法：node scripts/release_smoke.mjs [--html <path>] [--keep-open]
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createBuiltInRuntime } from '../src/harness/demo.js';
import { computeArtifactHash } from '../src/harness/workspace.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

function parseArgs(argv) {
  const args = { html: join(root, 'release/study-agent.html'), keepOpen: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--html') args.html = resolve(argv[++i]);
    else if (argv[i] === '--keep-open') args.keepOpen = true;
  }
  return args;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function findChrome() {
  const absolute = [
    process.env.CHROME_BIN,
    '/opt/google/chrome/chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ].filter(Boolean);
  for (const bin of absolute) {
    if (existsSync(bin)) return bin;
  }
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const dirs = (process.env.PATH || '').split(':');
    for (const d of dirs) {
      const p = join(d, name);
      if (existsSync(p) && !p.includes('trae-browser')) return p;
    }
  }
  throw new Error('未找到 Chrome/Chromium 可执行文件（可用 CHROME_BIN 指定）');
}

function waitForFile(path, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (existsSync(path)) return true;
    return sleep(20).then(() => waitForFile(path, timeoutMs - 20));
  }
  throw new Error(`等待文件超时：${path}`);
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
  }
  async open() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', (e) => reject(new Error(`WebSocket 连接失败：${e.message || e.type}`)));
    });
    this.ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (p.timer) clearTimeout(p.timer);
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
        else p.resolve(msg.result);
        return;
      }
      const list = this.handlers.get(msg.method) || [];
      for (const fn of list) {
        try { fn(msg.params, msg.sessionId); } catch { /* ignore listener errors */ }
      }
    });
  }
  on(method, fn) {
    const list = this.handlers.get(method) || [];
    list.push(fn);
    this.handlers.set(method, list);
  }
  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} 超时`));
      }, 20000);
      this.pending.set(id, { resolve, reject, method, timer });
      try {
        this.ws.send(JSON.stringify(payload));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }
  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

function pageContrastScan() {
  function parseColor(s) {
    const m = String(s || '').match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const parts = m[1].split(/[,\s/]+/).filter((x) => x.length > 0).map(Number);
    if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return null;
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  }
  function over(fg, bg) {
    const a = fg.a + bg.a * (1 - fg.a);
    if (a <= 0) return { r: 255, g: 255, b: 255, a: 0 };
    return {
      r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
      g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
      b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
      a
    };
  }
  function lum(c) {
    const f = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function ratio(a, b) {
    const la = lum(a);
    const lb = lum(b);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }
  function visible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest('[hidden]')) return false;
    if (el.closest('.sr-only')) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
    if (st.opacity === '0') return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    if (rect.bottom < 0 || rect.right < 0 || rect.top > window.innerHeight || rect.left > window.innerWidth) return false;
    return true;
  }
  function effectiveBg(el) {
    const layers = [];
    let node = el;
    while (node && node.nodeType === 1) {
      const st = getComputedStyle(node);
      const c = parseColor(st.backgroundColor);
      if (c && c.a > 0) layers.push(c);
      if (c && c.a >= 1) break;
      node = node.parentElement;
    }
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    return bg;
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let nodes = 0;
  const violations = [];
  let minRatio = Infinity;
  let minText = '';
  let current;
  while ((current = walker.nextNode())) {
    const text = String(current.nodeValue || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const el = current.parentElement;
    if (!el) continue;
    if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
    if (!visible(el)) continue;
    const st = getComputedStyle(el);
    const fg = parseColor(st.color);
    if (!fg) continue;
    const bg = effectiveBg(el);
    const fgEff = over(fg, bg);
    const r = ratio(fgEff, bg);
    nodes += 1;
    if (r < minRatio) { minRatio = r; minText = text.slice(0, 40); }
    const size = parseFloat(st.fontSize) || 13;
    const weight = parseInt(st.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const threshold = large ? 3.0 : 4.5;
    if (r + 1e-6 < threshold) {
      violations.push({
        text: text.slice(0, 50),
        ratio: Number(r.toFixed(2)),
        threshold,
        color: st.color,
        bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
        fontSize: size,
        fontWeight: weight
      });
    }
  }
  return { nodes, minRatio: Number((Number.isFinite(minRatio) ? minRatio : 0).toFixed(2)), minText, violations: violations.slice(0, 12), violationCount: violations.length };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(args.html)) throw new Error(`构建产物不存在：${args.html}（先运行 node scripts/build.mjs）`);
  const chromeBin = findChrome();
  const htmlUrl = pathToFileURL(args.html).href;
  const tmp = mkdtempSync(join(tmpdir(), 'sa-smoke-'));
  const profileDir = join(tmp, 'profile');
  const downloadDir = join(tmp, 'downloads');
  mkdirSync(profileDir, { recursive: true });
  mkdirSync(downloadDir, { recursive: true });

  const chrome = spawn(chromeBin, [
    '--headless=new',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-features=Translate,MediaRouter,OptimizationHints',
    '--metrics-recording-only',
    '--mute-audio',
    '--hide-scrollbars',
    '--window-size=1440,900',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let chromeErr = '';
  chrome.stderr.on('data', (d) => { chromeErr = (chromeErr + d.toString()).slice(-4000); });

  const checks = [];
  const consoleErrors = [];
  const pageExceptions = [];
  const requestUrls = [];
  const logEntries = [];
  function check(id, ok, detail) {
    checks.push({ id, ok: !!ok, detail: detail === undefined ? '' : (typeof detail === 'string' ? detail : JSON.stringify(detail)) });
    if (!ok) console.error(`FAIL ${id}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
  }
  async function test(id, fn) {
    try {
      const res = await fn();
      if (res && typeof res === 'object' && 'ok' in res) {
        check(id, res.ok, res.detail);
      } else {
        check(id, true, res === undefined ? 'ok' : res);
      }
    } catch (err) {
      check(id, false, err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : String(err));
    }
  }

  let cdp = null;
  let pageSession = null;
  let browserVersion = '';
  try {
    const portFile = join(profileDir, 'DevToolsActivePort');
    const start = Date.now();
    while (!existsSync(portFile)) {
      if (Date.now() - start > 20000) throw new Error(`Chrome 未在 20s 内启动：${chromeErr.slice(-500)}`);
      await sleep(50);
    }
    const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    const port = Number(lines[0]);
    const wsPath = lines[1];
    const ws = new CDP(`ws://127.0.0.1:${port}${wsPath}`);
    await ws.open();
    cdp = ws;
    const version = await cdp.send('Browser.getVersion');
    browserVersion = version.product;
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const attached = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    pageSession = attached.sessionId;

    const sendPage = (method, params = {}) => cdp.send(method, params, pageSession);
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error' || params.type === 'assert') {
        const text = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text || `console.${params.type}`);
      }
    });
    cdp.on('Runtime.exceptionThrown', (params) => {
      const d = params.exceptionDetails || {};
      pageExceptions.push(d.exception?.description || d.text || 'exception');
    });
    cdp.on('Network.requestWillBeSent', (params) => {
      if (params.request?.url) requestUrls.push(params.request.url);
    });
    cdp.on('Log.entryAdded', (params) => {
      const e = params.entry || {};
      if (e.level === 'error') logEntries.push(`${e.source || ''}: ${e.text || ''}`);
    });

    await sendPage('Page.enable');
    await sendPage('Runtime.enable');
    await sendPage('Network.enable');
    await sendPage('Log.enable');
    try {
      await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir, eventsEnabled: true });
    } catch {
      try { await sendPage('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir }); } catch { /* ignore */ }
    }

    async function setViewport(width, height) {
      await sendPage('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await sleep(50);
    }
    async function evaluate(expression) {
      const res = await sendPage('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
      if (res.exceptionDetails) {
        const d = res.exceptionDetails;
        throw new Error(`evaluate 失败：${d.exception?.description || d.text}`);
      }
      return res.result?.value;
    }
    async function waitFor(expr, desc, timeout = 12000) {
      const startAt = Date.now();
      let lastErr = '';
      while (Date.now() - startAt < timeout) {
        try {
          if (await evaluate(`Boolean(${expr})`)) return true;
        } catch (err) { lastErr = err.message; }
        await sleep(35);
      }
      throw new Error(`等待超时：${desc}${lastErr ? `（${lastErr}）` : ''}`);
    }
    async function loadPage(width, height) {
      await setViewport(width, height);
      await sendPage('Page.navigate', { url: htmlUrl });
      await waitFor("document.readyState === 'complete' && document.querySelectorAll('#agentList .agent-row').length === 6", '页面初始化', 15000);
    }
    async function click(selector) {
      const res = await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return 'missing';
        if (el.disabled) return 'disabled';
        el.scrollIntoView({ block: 'center', inline: 'center' });
        el.click();
        return 'ok';
      })()`);
      if (res !== 'ok') throw new Error(`点击 ${selector} 失败：${res}`);
    }
    async function text(selector) {
      return evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el ? el.textContent.trim() : null; })()`);
    }
    async function visible(selector) {
      return evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false;
        if (el.closest('[hidden]')) return false;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
      })()`);
    }
    async function inViewport(selector) {
      return evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
      })()`);
    }
    async function overflow() {
      return evaluate(`({ doc: document.documentElement.scrollWidth - window.innerWidth, body: document.body.scrollWidth - window.innerWidth, innerWidth: window.innerWidth })`);
    }
    async function expandFinding(id) {
      const hasBody = await evaluate(`Boolean(document.querySelector('.finding[data-finding="${id}"] .finding-body'))`);
      if (!hasBody) {
        await click(`[data-toggle-finding="${id}"]`);
        await waitFor(`Boolean(document.querySelector('.finding[data-finding="${id}"] .finding-body'))`, `展开 finding ${id}`);
      }
    }
    async function gateFormMetrics() {
      return evaluate(`(() => {
        const stream = document.getElementById('stream');
        const form = document.getElementById('gateForm');
        const conf = document.getElementById('gateConfirm');
        const ta = document.getElementById('gateText');
        if (!stream || !form || !conf || !ta) return null;
        const s = stream.getBoundingClientRect();
        const f = form.getBoundingClientRect();
        const c = conf.getBoundingClientRect();
        const t = ta.getBoundingClientRect();
        const hx = c.left + c.width / 2;
        const hy = c.top + c.height / 2;
        const hit = document.elementFromPoint(hx, hy);
        return {
          stream: { top: s.top, bottom: s.bottom },
          form: { top: f.top, bottom: f.bottom, height: f.height },
          confirm: { top: c.top, bottom: c.bottom },
          textarea: { top: t.top, bottom: t.bottom },
          viewport: { w: innerWidth, h: innerHeight },
          scrollTop: stream.scrollTop,
          hitId: hit ? (hit.id || null) : null,
          hitInsideConfirm: !!hit && (hit.id === 'gateConfirm' || !!hit.closest('#gateConfirm')),
          bottomGap: Number((s.bottom - Math.max(f.bottom, c.bottom)).toFixed(1))
        };
      })()`);
    }
    async function setTextArea(selector, value) {
      await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) throw new Error('textarea missing');
        el.focus();
        el.value = ${JSON.stringify(value)};
        el.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
    }
    async function keyTap(key, code, vk, modifiers = 0) {
      await sendPage('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
      await sendPage('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
    }
    async function mouseDrag(x1, y1, x2, y2) {
      await sendPage('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', buttons: 1, clickCount: 1 });
      await sendPage('Input.dispatchMouseEvent', { type: 'mouseMoved', x: (x1 + x2) / 2, y: y1, button: 'left', buttons: 1 });
      await sendPage('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x2, y: y1, button: 'left', buttons: 1 });
      await sendPage('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y1, button: 'left', buttons: 0, clickCount: 1 });
    }
    async function mouseDblClick(x, y) {
      await sendPage('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
      await sendPage('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
      await sendPage('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 2 });
      await sendPage('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 2 });
    }
    async function contrast(label) {
      const result = await evaluate(`(${pageContrastScan.toString()})()`);
      check(`contrast-${label}`, result.violationCount === 0 && result.nodes > 0, {
        nodes: result.nodes,
        minRatio: result.minRatio,
        minText: result.minText,
        violations: result.violations
      });
      return result;
    }

    // 期望值来自 Node 侧同一 T-06 runtime（用于校验页面展示是真值而非写死）
    const expectedRun = createBuiltInRuntime({ root });
    const expectedAtGate = expectedRun.runtime.run();
    const expectedBlockers = expectedAtGate.findings.filter((f) => f.severity === 'blocker' && f.status === 'open');
    const expectedMajors = expectedAtGate.findings.filter((f) => f.severity === 'major' && f.status === 'open');
    const expectedClaimsCount = expectedAtGate.claims.length;
    const expectedEvidenceCount = expectedAtGate.evidenceCards.length;
    const expectedEventsAtGate = expectedAtGate.session.length;
    const expectedFindingsCount = expectedAtGate.findings.length;

    // 与 UI 走查完全相同的三条人工决定（用于校验真实导出文件与 runtime 一致）
    const expectedDecisions = [
      {
        gateId: 'gate-01',
        findingId: expectedBlockers[0].id,
        action: 'override',
        actor: 'human:owner',
        reason: '仅作课程示例保留原文，并在局限中说明（人工覆盖）'
      },
      {
        gateId: 'gate-01',
        findingId: expectedBlockers[1].id,
        action: 'accept_fix',
        actor: 'human:owner',
        reason: '采纳 Reviewer 建议改写（工作台人工闸门）'
      },
      {
        gateId: 'gate-01',
        findingId: expectedBlockers[2].id,
        action: 'edit',
        actor: 'human:owner',
        reason: '人工改写为审慎表述（工作台人工闸门）',
        editedText: '学习时间与最终数学成绩仅为观察性关联，不能推断因果关系。'
      }
    ];
    const expectedDoneRun = (() => {
      const { runtime } = createBuiltInRuntime({ root });
      runtime.run();
      for (const d of expectedDecisions) runtime.applyGateDecisions([{ ...d }]);
      const exported = runtime.exportRun();
      return { bundle: exported.bundle, markdown: exported.markdown };
    })();

    // 跨引擎（Node vs Chrome V8）个别 Math 函数可能有 1 ulp 浮点差异；这里核对结构与可复算哈希，
    // 规范化哈希一致性由页面内“回放本次运行”在浏览器同引擎下验证。
    function exportMatchesRuntime(expected, actual) {
      const stripAt = (d) => ({ gateId: d.gateId, findingId: d.findingId ?? null, action: d.action, actor: d.actor, reason: d.reason, editedText: d.editedText ?? null });
      const artifactsRecomputable = actual.artifacts.every((a) => {
        try { return computeArtifactHash(a) === a.hash; } catch { return false; }
      });
      const artifactsMetaOk = JSON.stringify(actual.artifacts.map((a) => ({
        id: a.id, logicalKey: a.logicalKey, type: a.type, version: a.version,
        supersedes: a.supersedes ?? null, producedBy: a.producedBy, sourceIds: a.sourceIds, toolIds: a.toolIds
      }))) === JSON.stringify(expected.artifacts.map((a) => ({
        id: a.id, logicalKey: a.logicalKey, type: a.type, version: a.version,
        supersedes: a.supersedes ?? null, producedBy: a.producedBy, sourceIds: a.sourceIds, toolIds: a.toolIds
      })));
      const decisionsOk = JSON.stringify(actual.decisions.map(stripAt)) === JSON.stringify(expected.decisions.map(stripAt));
      const findingsOk = JSON.stringify(actual.findings.map((f) => ({
        id: f.id, claimId: f.claimId ?? null, severity: f.severity, category: f.category, status: f.status
      }))) === JSON.stringify(expected.findings.map((f) => ({
        id: f.id, claimId: f.claimId ?? null, severity: f.severity, category: f.category, status: f.status
      })));
      const claimsOk = JSON.stringify(actual.claims.map((c) => ({
        id: c.id, text: c.text, verification: c.verification, evidenceIds: c.evidenceIds, artifactIds: c.artifactIds, section: c.section
      }))) === JSON.stringify(expected.claims.map((c) => ({
        id: c.id, text: c.text, verification: c.verification, evidenceIds: c.evidenceIds, artifactIds: c.artifactIds, section: c.section
      })));
      const sessionShapeOk = actual.session.length === expected.session.length &&
        actual.session.every((e, i) => {
          const x = expected.session[i];
          return e.seq === x.seq && e.type === x.type && e.actor === x.actor &&
            (e.stepId ?? '') === (x.stepId ?? '') && e.trust === x.trust &&
            e.refs.join(',') === x.refs.join(',');
        });
      const hashKeysOk = JSON.stringify(Object.keys(actual.hashes.outputs)) === JSON.stringify(Object.keys(expected.hashes.outputs));
      const ok = actual.schemaVersion === expected.schemaVersion &&
        actual.engineVersion === expected.engineVersion &&
        actual.mission.question === expected.mission.question &&
        artifactsRecomputable && artifactsMetaOk && decisionsOk && findingsOk && claimsOk && sessionShapeOk && hashKeysOk;
      return { ok, detail: { artifactsRecomputable, artifactsMetaOk, decisionsOk, findingsOk, claimsOk, sessionShapeOk, hashKeysOk } };
    }

    // ---------- 1. 1440×900 初始状态 ----------
    await loadPage(1440, 900);

    await test('brand-markup-and-no-legacy-name', async () => {
      const info = await evaluate(`({
        title: document.title,
        brandName: document.querySelector('.brand-name')?.textContent.trim(),
        badge: document.querySelector('.brand-badge')?.textContent.trim(),
        sub: document.querySelector('.brand-sub')?.textContent.trim(),
        markPath: document.querySelector('.brand-mark svg path')?.getAttribute('d') || '',
        markCircles: document.querySelectorAll('.brand-mark svg circle').length,
        markAriaHidden: document.querySelector('.brand-mark')?.getAttribute('aria-hidden'),
        bodyText: document.body.innerText,
        html: document.documentElement.outerHTML
      })`);
      const ok = info.title.includes('Study Agent') &&
        info.brandName === 'study agent' &&
        info.badge === 'HARNESS' &&
        info.sub.includes('科研协作') &&
        info.markPath.includes('M29.5 9.5H16.75') &&
        info.markCircles === 2 &&
        info.markAriaHidden === 'true' &&
        !info.html.includes('研枢') &&
        !info.bodyText.includes('研枢') &&
        !info.bodyText.includes('研究档案（演示占位）');
      return { ok, detail: { title: info.title, brandName: info.brandName, badge: info.badge, markCircles: info.markCircles, legacyInHtml: info.html.includes('研枢') } };
    });

    await test('idle-defaults-collapsed-workbench-and-controls', async () => {
      const info = await evaluate(`({
        wbClosed: document.getElementById('app').classList.contains('wb-closed'),
        wbDisplay: getComputedStyle(document.getElementById('workbench')).display,
        ariaExpanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'),
        ariaControls: document.getElementById('btnWbToggle').getAttribute('aria-controls'),
        badgeHidden: document.getElementById('wbBadge').hidden,
        badgeText: document.getElementById('wbBadge').textContent,
        runText: document.getElementById('btnRun').textContent.trim(),
        pauseDisabled: document.getElementById('btnPause').disabled,
        stepDisabled: document.getElementById('btnStep').disabled,
        inputValue: document.getElementById('questionInput').value,
        agents: document.querySelectorAll('#agentList .agent-row').length,
        stages: document.querySelectorAll('#stages .stage').length,
        gateRail: document.getElementById('gateRail').textContent,
        progressText: document.getElementById('progressText').textContent,
        hasFollowButton: !!document.getElementById('btnFollow'),
        hasQuickFollowup: document.body.innerText.includes('快捷追问'),
        hasSampleQuestion: document.body.innerText.includes('示例问题'),
        hasQuickRow: !!document.querySelector('.quick-row, #quickChips'),
        auxGroupText: document.querySelector('.demo-aux-group')?.textContent.replace(/\s+/g, ' ').trim() || '',
        resetInTopbar: !!document.querySelector('.topbar #btnReset'),
        resetInAux: !!document.querySelector('.demo-aux-group #btnReset'),
        stepInAux: !!document.querySelector('.demo-aux-group #btnStep'),
        recentItems: document.querySelectorAll('.recent-item').length,
        statusChip: document.getElementById('statusChip').textContent.trim()
      })`);
      const ok = info.wbClosed && info.wbDisplay === 'none' && info.ariaExpanded === 'false' && info.ariaControls === 'workbench' &&
        info.badgeHidden === true && info.runText.includes('运行') && info.pauseDisabled === true && info.stepDisabled === false &&
        info.inputValue === '' && info.agents === 6 && info.stages === 7 && info.gateRail.includes('HUMAN_GATE') &&
        info.gateRail.includes('REVIEW') && info.gateRail.includes('FINALIZE') &&
        info.progressText === '0 / 7 完成' && info.hasFollowButton === false && info.hasQuickFollowup === false &&
        info.hasSampleQuestion === false && info.hasQuickRow === false &&
        info.auxGroupText.includes('演示辅助') && info.auxGroupText.includes('单步') && info.auxGroupText.includes('重置演示') &&
        info.resetInTopbar === false && info.resetInAux === true && info.stepInAux === true &&
        info.recentItems === 0 && info.statusChip.includes('待运行');
      return { ok, detail: info };
    });

    await test('first-screen-four-elements-1440x900', async () => {
      const sels = ['#taskTitle', '#stages', '#agentList .agent-row', '#questionInput', '#btnRun', '#btnWbToggle', '.brand'];
      const state = {};
      for (const s of sels) state[s] = await inViewport(s);
      const ov = await overflow();
      const ok = Object.values(state).every(Boolean) && ov.doc <= 0 && ov.body <= 0;
      return { ok, detail: { ...state, overflow: ov } };
    });

    await contrast('idle-1440');

    await test('idle-artifacts-no-duplicate-pending', async () => {
      await click('#btnWbToggle');
      await waitFor(`getComputedStyle(document.getElementById('workbench')).display !== 'none'`, '空态工作台展开');
      await click('#wbtab-artifacts');
      const info = await evaluate(`({
        rows: document.querySelectorAll('#wbPanel .artifact-row').length,
        metas: Array.from(document.querySelectorAll('#wbPanel .artifact-row .a-meta')).map((e) => e.textContent.trim()),
        states: Array.from(document.querySelectorAll('#wbPanel .artifact-row .art-state')).map((e) => e.textContent.trim()),
        rowTexts: Array.from(document.querySelectorAll('#wbPanel .artifact-row')).map((r) => r.textContent)
      })`);
      await click('#btnWbClose');
      await waitFor(`document.getElementById('app').classList.contains('wb-closed')`, '空态工作台收起');
      const ok = info.rows === 7 &&
        info.metas.every((m) => m === '—') &&
        info.states.every((s) => s === '待生成') &&
        info.rowTexts.every((t) => (t.match(/待生成/g) || []).length === 1);
      return { ok, detail: info };
    });

    // ---------- 1b. F-01 / F-04 空态欢迎块、空输入保护与次级入口 ----------
    await test('f01-f04-idle-welcome-empty-input-guard-and-load-demo', async () => {
      const expectedBoundary = '当前版本：科研协作 Harness + 内置数据分析演示。真实公开证据 3 条 UCI 来源 + 2 条演示语料（demo_corpus）；文献检索、论文全文写作、模型调用不在本版。';
      const expectedMechs = [
        '多个科研 Agent 分工，接力完成 7 个阶段',
        '证据与数字可追溯，点开就能看到依据',
        '审稿拦截 → 人工拍板：被拦下的内容，处理前不能定稿'
      ];
      const idle = await evaluate(`({
        inputValue: document.getElementById('questionInput').value,
        placeholder: document.getElementById('questionInput').getAttribute('placeholder'),
        welcomeVisible: (() => { const el = document.getElementById('welcomeCard'); if (!el) return false; const r = el.getBoundingClientRect(); const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0; })(),
        welcomeTitle: document.getElementById('welcomeTitle')?.textContent.trim(),
        boundary: document.getElementById('welcomeBoundary')?.textContent.trim(),
        mechs: Array.from(document.querySelectorAll('#welcomeCard .welcome-mech .mech-text')).map((e) => e.textContent.trim()),
        loadBtn: document.getElementById('btnLoadDemo')?.textContent.trim(),
        loadBtnClass: document.getElementById('btnLoadDemo')?.className || '',
        hint: document.querySelector('#welcomeCard .welcome-hint')?.textContent.trim(),
        planCards: document.querySelectorAll('#streamInner [data-card="plan"]').length,
        streamCards: Array.from(document.querySelectorAll('#streamInner [data-card]')).map((e) => e.getAttribute('data-card')),
        statusChip: document.getElementById('statusChip').textContent.trim(),
        bodyText: document.body.innerText,
        boundaryStyle: (() => { const el = document.getElementById('welcomeBoundary'); const st = getComputedStyle(el); return { fontSize: st.fontSize, color: st.color, lineHeight: st.lineHeight }; })()
      })`);
      const okIdle = idle.inputValue === '' && idle.placeholder === '输入你的研究问题…' &&
        idle.welcomeVisible && idle.welcomeTitle === '开始一项科研任务' &&
        idle.boundary === expectedBoundary &&
        idle.mechs.length === 3 && expectedMechs.every((line, i) => idle.mechs[i] === line) &&
        idle.loadBtn === '载入内置示例任务' && idle.loadBtnClass.includes('welcome-btn') &&
        idle.hint === '一键填充内置演示问题并开始运行 · 离线 · 0 模型调用' &&
        idle.planCards === 0 && idle.streamCards.length === 0 && idle.statusChip.includes('待运行') &&
        !idle.bodyText.includes('读文献') && !idle.bodyText.includes('写论文平台') &&
        idle.boundaryStyle.fontSize === '11.5px';

      await click('#btnRun');
      await sleep(80);
      const afterEmpty = await evaluate(`({
        inputValue: document.getElementById('questionInput').value,
        statusChip: document.getElementById('statusChip').textContent.trim(),
        progress: document.getElementById('progressText').textContent,
        welcomeVisible: Boolean(document.getElementById('welcomeCard')),
        planCards: document.querySelectorAll('#streamInner [data-card="plan"]').length,
        toastShown: document.getElementById('toast').classList.contains('show'),
        toastText: document.getElementById('toast').textContent.trim(),
        activeId: document.activeElement?.id
      })`);
      const okEmpty = afterEmpty.inputValue === '' && afterEmpty.statusChip.includes('待运行') && afterEmpty.progress === '0 / 7 完成' &&
        afterEmpty.welcomeVisible && afterEmpty.planCards === 0 && afterEmpty.toastShown &&
        afterEmpty.toastText === '请先输入研究问题，或点「载入内置示例任务」一键开始' &&
        afterEmpty.activeId === 'questionInput';

      await click('#btnLoadDemo');
      await waitFor(`document.getElementById('questionInput').value === ${JSON.stringify(expectedRun.inputs.mission.question)}`, '载入内置示例任务填充问题');
      const loading = await evaluate(`({
        inputValue: document.getElementById('questionInput').value,
        inputDisabled: document.getElementById('questionInput').disabled,
        welcomeVisible: Boolean(document.getElementById('welcomeCard')),
        loadBtnVisible: Boolean(document.getElementById('btnLoadDemo')),
        planCards: document.querySelectorAll('#streamInner [data-card="plan"]').length
      })`);
      await waitFor(`document.getElementById('statusChip').textContent.includes('等你拍板')`, '载入示例运行到闸门', 15000);

      await click('#btnReset');
      await waitFor(`Boolean(document.getElementById('welcomeCard'))`, '重置后回到空态欢迎块');
      const afterReset = await evaluate(`({
        inputValue: document.getElementById('questionInput').value,
        welcomeTitle: document.getElementById('welcomeTitle')?.textContent.trim(),
        statusChip: document.getElementById('statusChip').textContent.trim(),
        planCards: document.querySelectorAll('#streamInner [data-card="plan"]').length,
        gateAnnouncement: document.getElementById('gateAnnouncement').textContent,
        blockerSummary: Boolean(document.getElementById('blockerSummary'))
      })`);
      const okLoad = loading.inputValue === expectedRun.inputs.mission.question && loading.inputDisabled === true &&
        loading.welcomeVisible === false && loading.loadBtnVisible === false && loading.planCards === 1;
      const okReset = afterReset.inputValue === '' && afterReset.welcomeTitle === '开始一项科研任务' &&
        afterReset.statusChip.includes('待运行') && afterReset.planCards === 0 &&
        afterReset.gateAnnouncement === '' && afterReset.blockerSummary === false;
      return { ok: okIdle && okEmpty && okLoad && okReset, detail: { okIdle, okEmpty, okLoad, okReset, idle: { ...idle, bodyText: undefined }, afterEmpty, loading, afterReset } };
    });

    // ---------- 2. 运行 → 审稿阻断 ----------
    await test('run-to-review-blocked-from-runtime', async () => {
      await click('#btnLoadDemo');
      await waitFor(`document.getElementById('statusChip').textContent.includes('等你拍板')`, '进入审稿阻断', 15000);
      const info = await evaluate(`({
        statusChip: document.getElementById('statusChip').textContent.trim(),
        progressText: document.getElementById('progressText').textContent,
        stage6Class: document.querySelector('#stages .stage[data-phase="REVIEW"]')?.className,
        stage7Class: document.querySelector('#stages .stage[data-phase="FINALIZE"]')?.className,
        gateRail: document.getElementById('gateRail').textContent,
        alertText: document.getElementById('alertSlot').textContent,
        fixedBar: (() => {
          const el = document.querySelector('#alertSlot .gate-fixed-bar');
          if (!el) return null;
          const st = getComputedStyle(el);
          const btn = el.querySelector('.gfb-btn');
          return {
            role: el.getAttribute('role'),
            ariaLabel: el.getAttribute('aria-label'),
            text: el.querySelector('.gfb-text')?.textContent.trim(),
            btn: btn?.textContent.trim(),
            btnClass: btn?.className || '',
            borderLeftWidth: st.borderLeftWidth,
            borderLeftColor: st.borderLeftColor,
            marginTop: st.marginTop,
            background: st.backgroundColor
          };
        })(),
        summary: (() => {
          const el = document.getElementById('blockerSummary');
          if (!el) return null;
          const st = getComputedStyle(el);
          const intro = document.getElementById('blockerIntro');
          return {
            role: el.getAttribute('role'),
            ariaLabel: el.getAttribute('aria-label'),
            position: st.position,
            top: st.top,
            zIndex: st.zIndex,
            background: st.backgroundColor,
            title: el.querySelector('.bs-title')?.textContent.trim(),
            note: el.querySelector('.bs-note')?.textContent.trim(),
            items: Array.from(el.querySelectorAll('.bs-item')).map((b) => ({
              label: b.getAttribute('aria-label'),
              claim: b.querySelector('.bs-claim')?.textContent.trim(),
              cat: b.querySelector('.bs-cat')?.textContent.trim(),
              id: b.querySelector('.bs-id')?.textContent.trim(),
              go: b.querySelector('.bs-go')?.textContent.trim(),
              finding: b.getAttribute('data-goto-finding')
            })),
            intro: intro ? {
              title: intro.querySelector('.bi-title')?.textContent.trim(),
              text: intro.querySelector('.bi-text')?.textContent.trim(),
              background: getComputedStyle(intro).backgroundColor
            } : null
          };
        })(),
        announcement: (() => {
          const el = document.getElementById('gateAnnouncement');
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return {
            text: el.textContent,
            role: el.getAttribute('role'),
            live: el.getAttribute('aria-live'),
            atomic: el.getAttribute('aria-atomic'),
            srOnly: !!el.closest('.sr-only'),
            width: r.width,
            height: r.height
          };
        })(),
        statusChipLive: document.getElementById('statusChip').getAttribute('aria-live'),
        runText: document.getElementById('btnRun').textContent.trim(),
        runDisabled: document.getElementById('btnRun').disabled,
        pauseDisabled: document.getElementById('btnPause').disabled,
        stepDisabled: document.getElementById('btnStep').disabled,
        wbClosed: document.getElementById('app').classList.contains('wb-closed'),
        wbDisplay: getComputedStyle(document.getElementById('workbench')).display,
        badgeHidden: document.getElementById('wbBadge').hidden,
        badgeText: document.getElementById('wbBadge').textContent,
        toggleLabel: document.getElementById('btnWbToggle').getAttribute('aria-label'),
        cards: Array.from(document.querySelectorAll('#streamInner [data-card]')).map((el) => el.getAttribute('data-card')),
        evidenceCardCount: document.querySelectorAll('#streamInner [data-card="evidence"] .ev-mini').length,
        claimCount: document.querySelectorAll('#streamInner .claim').length,
        findingRows: document.querySelectorAll('#streamInner .review-row').length,
        gateFindings: document.querySelectorAll('#gateCard .finding').length,
        reviewerStatus: document.querySelector('.agent-row[data-role="reviewer"]')?.getAttribute('data-status'),
        synthesizerStatus: document.querySelector('.agent-row[data-role="synthesizer"]')?.getAttribute('data-status'),
        analystStatus: document.querySelector('.agent-row[data-role="analyst"]')?.getAttribute('data-status'),
        hasRealLabel: document.body.innerText.includes('真实公开数据/文献'),
        hasDemoLabel: document.body.innerText.includes('演示语料 · 非真实文献') || document.body.innerText.includes('演示语料'),
        hasN395: document.body.innerText.includes('395'),
        hasMajorHint: document.body.innerText.includes('提示 major'),
        hasBlockerLabel: document.body.innerText.includes('阻断 blocker'),
        activeWbTab: document.querySelector('.wb-tab[aria-selected="true"]')?.getAttribute('data-wb-tab'),
        hasExportButtonWhileBlocked: !!document.querySelector('[data-download]'),
        reviewRowOrder: Array.from(document.querySelectorAll('#streamInner [data-card="review"] .review-row')).map((r) => ({
          blocker: r.textContent.includes('阻断 blocker'),
          major: r.textContent.includes('提示 major')
        })),
        gateOrder: Array.from(document.querySelectorAll('#gateCard .finding')).map((f) => f.getAttribute('data-severity'))
      })`);
      const reviewFirst3Blocker = info.reviewRowOrder.slice(0, 3).every((r) => r.blocker) && info.reviewRowOrder.slice(3).every((r) => r.major);
      const gateFirst3Blocker = info.gateOrder.slice(0, 3).every((s) => s === 'blocker') && info.gateOrder.slice(3).every((s) => s === 'major');
      const expectedN = expectedBlockers.length;
      const fixedOk = info.fixedBar && info.fixedBar.role === 'region' && info.fixedBar.ariaLabel === '审稿待处理' &&
        info.fixedBar.text === `审稿拦下 ${expectedN} 处内容，处理前不能定稿` &&
        info.fixedBar.btn === `去处理（${expectedN}）→` && info.fixedBar.btnClass.includes('danger') &&
        info.fixedBar.borderLeftWidth === '3px' && info.fixedBar.marginTop === '8px';
      const summaryOk = info.summary && info.summary.role === 'region' &&
        info.summary.ariaLabel === `审稿阻断摘要，${expectedN} 条待处理` &&
        info.summary.position === 'sticky' && info.summary.top === '0px' && info.summary.zIndex === '10' &&
        info.summary.title === `阻断摘要 · ${expectedN} 条待处理` && info.summary.note === '处理前不能定稿' &&
        info.summary.items.length === expectedN &&
        info.summary.items.every((it, i) => it.finding === expectedBlockers[i].id &&
          it.id === expectedBlockers[i].claimId &&
          it.cat && it.cat.startsWith('阻断 · ') &&
          it.label === `处理 ${expectedBlockers[i].claimId}：${it.cat}` &&
          typeof it.claim === 'string' && it.claim.length > 0 &&
          it.go === '去处理 →') &&
        info.summary.intro && info.summary.intro.title === '什么是审稿阻断？' &&
        info.summary.intro.text === '审稿助手（Reviewer）把缺少依据、过度推断或数字对不上的主张先拦下，处理前不能定稿；采纳修改、自己改写还是写理由保留，由你拍板。';
      const annOk = info.announcement && info.announcement.text === `审稿拦下 ${expectedN} 处内容，处理前不能定稿，需要你拍板。请到人工闸门逐条处理。` &&
        info.announcement.role === 'alert' && info.announcement.live === 'assertive' && info.announcement.atomic === 'true' &&
        info.announcement.srOnly === true && info.announcement.width <= 1 && info.announcement.height <= 1;
      const ok = info.statusChip === `等你拍板 · ${expectedN} 项` && info.statusChipLive === 'polite' &&
        info.progressText.startsWith('6 / 7 完成') && info.progressText.includes('等待人工闸门') &&
        info.stage6Class.includes('waiting') && info.stage7Class.includes('ready') === false &&
        info.gateRail.includes('等待人工') && info.alertText.includes(`审稿拦下 ${expectedN} 处内容，处理前不能定稿`) &&
        info.alertText.includes(`去处理（${expectedN}）→`) && info.alertText.includes('审稿阻断') === false &&
        fixedOk && summaryOk && annOk &&
        info.runText.includes('等待人工处理') && info.runDisabled === true && info.pauseDisabled === true && info.stepDisabled === true &&
        info.wbClosed === true && info.wbDisplay === 'none' && info.badgeHidden === false &&
        info.badgeText === String(expectedN) &&
        info.toggleLabel === `工作台，${expectedN} 项待处理` &&
        info.cards.includes('plan') && info.cards.includes('evidence') && info.cards.includes('analysis') &&
        info.cards.includes('draft') && info.cards.includes('review') && info.cards.includes('gate') &&
        info.evidenceCardCount === expectedEvidenceCount && info.claimCount === expectedClaimsCount &&
        info.findingRows === expectedFindingsCount && info.gateFindings === expectedFindingsCount &&
        info.reviewerStatus === 'waiting' && info.synthesizerStatus === 'done' && info.analystStatus === 'done' &&
        info.hasRealLabel && info.hasDemoLabel && info.hasN395 && info.hasMajorHint && info.hasBlockerLabel &&
        info.activeWbTab === 'gate' && info.hasExportButtonWhileBlocked === false &&
        reviewFirst3Blocker && gateFirst3Blocker;
      return { ok, detail: { ...info, flags: { fixedOk, summaryOk, annOk, reviewFirst3Blocker, gateFirst3Blocker }, expected: { blockers: expectedN, evidence: expectedEvidenceCount, claims: expectedClaimsCount, findings: expectedFindingsCount } } };
    });

    // ---------- 2b. F-02 直达跳转：固定条 → 首个 blocker；摘要条目 → 对应 finding（不展开工作台） ----------
    await test('f02-fixed-bar-and-summary-direct-jump-focus', async () => {
      const b0 = expectedBlockers[0];
      const b1 = expectedBlockers[1];
      await click('#alertSlot [data-goto-gate]');
      await sleep(80);
      const afterBar = await evaluate(`({
        activeId: document.activeElement?.id,
        activeToggle: document.activeElement?.getAttribute('data-toggle-finding'),
        activeExpanded: document.activeElement?.getAttribute('aria-expanded'),
        wbClosed: document.getElementById('app').classList.contains('wb-closed'),
        gateTop: document.getElementById('gateCard')?.getBoundingClientRect().top,
        summaryBottom: document.getElementById('blockerSummary')?.getBoundingClientRect().bottom,
        streamTop: document.getElementById('stream')?.getBoundingClientRect().top
      })`);
      await click(`#blockerSummary .bs-item[data-goto-finding="${b1.id}"]`);
      await sleep(80);
      const afterItem = await evaluate(`({
        activeToggle: document.activeElement?.getAttribute('data-toggle-finding'),
        expandedId: document.querySelector('#gateCard .finding .finding-body')?.closest('.finding')?.getAttribute('data-finding'),
        wbClosed: document.getElementById('app').classList.contains('wb-closed'),
        findingTop: document.querySelector('#gateCard .finding[data-finding="${b1.id}"]')?.getBoundingClientRect().top,
        summaryBottom: document.getElementById('blockerSummary')?.getBoundingClientRect().bottom
      })`);
      const okBar = afterBar.activeToggle === b0.id && afterBar.wbClosed === true &&
        afterBar.gateTop >= afterBar.summaryBottom - 1;
      const okItem = afterItem.activeToggle === b1.id && afterItem.expandedId === b1.id &&
        afterItem.wbClosed === true && afterItem.findingTop >= afterItem.summaryBottom - 1;
      // 恢复默认展开首个 blocker，避免影响后续主张联动断言
      await click(`#blockerSummary .bs-item[data-goto-finding="${b0.id}"]`);
      await sleep(60);
      return { ok: okBar && okItem, detail: { afterBar, afterItem } };
    });

    await contrast('blocked-collapsed-1440');

    // ---------- 3. 工作台抽屉 / 证据与主张 / 轨迹 / 回放 ----------
    await test('workbench-open-tabs-content-and-replay', async () => {
      await click('#btnWbToggle');
      await waitFor(`getComputedStyle(document.getElementById('workbench')).display !== 'none'`, '工作台展开');
      const opened = await evaluate(`({
        wbClosed: document.getElementById('app').classList.contains('wb-closed'),
        expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'),
        activeTab: document.querySelector('.wb-tab[aria-selected="true"]')?.getAttribute('data-wb-tab'),
        tabCount: document.querySelectorAll('.wb-tab').length,
        allTabsFocusable: Array.from(document.querySelectorAll('.wb-tab')).every((b) => b.tabIndex === 0),
        gateSummary: document.querySelector('#wbPanel .wb-summary')?.textContent,
        findingCards: document.querySelectorAll('#wbPanel .finding-card').length,
        gatePanelSeverities: Array.from(document.querySelectorAll('#wbPanel .finding-card')).map((c) => c.getAttribute('data-severity')),
        width: document.getElementById('workbench').getBoundingClientRect().width
      })`);
      const gatePanelOrderOk = opened.gatePanelSeverities.slice(0, 3).every((s) => s === 'blocker') &&
        opened.gatePanelSeverities.slice(3).every((s) => s === 'major');
      const ok1 = opened.wbClosed === false && opened.expanded === 'true' && opened.activeTab === 'gate' &&
        opened.tabCount === 4 && opened.allTabsFocusable && opened.findingCards === expectedFindingsCount &&
        opened.gateSummary.includes(`阻断项已处理 0 / ${expectedBlockers.length}`) && Math.round(opened.width) === 348 &&
        gatePanelOrderOk;

      await click('#wbtab-evidence');
      await waitFor(`document.querySelector('.wb-tab[aria-selected="true"]')?.getAttribute('data-wb-tab') === 'evidence'`, '切到证据与主张');
      const ev = await evaluate(`({
        subTabs: Array.from(document.querySelectorAll('.sub-tab')).map((b) => b.textContent.trim()),
        claimRows: document.querySelectorAll('#wbPanel .wb-claim').length,
        hasRealLabel: document.getElementById('wbPanel').innerText.includes('真实公开数据/文献'),
        detailText: document.querySelector('#wbPanel .detail-card')?.innerText || ''
      })`);
      await click('[data-evidence-sub="evidences"]');
      await waitFor(`document.querySelectorAll('#wbPanel .ev-full').length === ${expectedEvidenceCount}`, '证据卡子视图');
      const evCards = await evaluate(`({
        cards: document.querySelectorAll('#wbPanel .ev-full').length,
        hasRealLabel: document.getElementById('wbPanel').innerText.includes('真实公开数据/文献'),
        hasDemoLabel: document.getElementById('wbPanel').innerText.includes('演示语料 · 非真实文献'),
        text: document.getElementById('wbPanel').innerText
      })`);
      const ok2 = ev.claimRows === expectedClaimsCount &&
        ev.subTabs.some((t) => t.includes(`主张 ${expectedClaimsCount}`)) &&
        ev.subTabs.some((t) => t.includes(`证据卡 ${expectedEvidenceCount}`)) &&
        ev.hasRealLabel && ev.detailText.includes(expectedBlockers[0].claimId || 'clm-') &&
        evCards.cards === expectedEvidenceCount && evCards.hasRealLabel && evCards.hasDemoLabel &&
        evCards.text.includes('UCI');

      await click('#wbtab-artifacts');
      await waitFor(`document.querySelector('.wb-tab[aria-selected="true"]')?.getAttribute('data-wb-tab') === 'artifacts'`, '切到产物');
      const art = await evaluate(`({
        rows: document.querySelectorAll('#wbPanel .artifact-row').length,
        enabledRows: document.querySelectorAll('#wbPanel .artifact-row:not(:disabled)').length,
        cnt: document.querySelector('#wbtab-artifacts .cnt')?.textContent,
        meta: Array.from(document.querySelectorAll('#wbPanel .artifact-row')).map((r) => ({ name: r.querySelector('.a-name')?.textContent, state: r.querySelector('.art-state')?.textContent, disabled: r.disabled }))
      })`);
      await click('#wbPanel [data-artifact="brief"]');
      const briefDetail = await evaluate(`document.querySelector('#wbPanel .artifact-detail')?.innerText || ''`);
      const ok3 = art.rows === 7 && art.enabledRows === 6 && art.cnt === '6/7' &&
        art.meta[6].disabled === true && art.meta[6].state === '待生成' &&
        briefDetail.includes('art-mission-brief-v1') && briefDetail.includes('v1 · 不可变记录');

      await click('#wbtab-trace');
      await waitFor(`document.querySelectorAll('#wbPanel .trace-item').length > 0`, '运行轨迹渲染');
      const trace = await evaluate(`({
        items: document.querySelectorAll('#wbPanel .trace-item').length,
        seqs: Array.from(document.querySelectorAll('#wbPanel .trace-seq')).map((e) => e.textContent.trim()),
        cnt: document.querySelector('#wbtab-trace .cnt')?.textContent,
        replayDisabled: document.querySelector('[data-replay]')?.disabled
      })`);
      const seqNums = trace.seqs.map((s) => Number(s.replace('#', '')));
      const seqOk = seqNums.length === expectedEventsAtGate && seqNums.every((n, i) => n === i + 1);
      const ok4 = trace.items === expectedEventsAtGate && trace.cnt === String(expectedEventsAtGate) && seqOk && trace.replayDisabled === false;

      await click('[data-replay]');
      await waitFor(`Boolean(document.querySelector('.replay-box .lp.ok, .replay-box .lp.bad'))`, '回放结果', 15000);
      const replay = await evaluate(`(() => { const list = document.querySelectorAll('.replay-box .lp'); return list.length ? list[list.length - 1].textContent : ''; })()`);
      const ok5 = replay.includes('回放一致') && replay.includes(String(expectedEventsAtGate));
      return { ok: ok1 && ok2 && ok3 && ok4 && ok5, detail: { flags: { ok1, ok2, ok3, ok4, ok5 }, opened, ev: { claimRows: ev.claimRows, subTabs: ev.subTabs, hasReal: ev.hasRealLabel, detail: ev.detailText.slice(0, 80) }, evCards: { cards: evCards.cards, real: evCards.hasRealLabel, demo: evCards.hasDemoLabel, uci: evCards.text.includes('UCI') }, art: { rows: art.rows, enabled: art.enabledRows, cnt: art.cnt, meta: art.meta, briefDetail: briefDetail.slice(0, 200) }, trace: { items: trace.items, cnt: trace.cnt, seqOk }, replay } };
    });

    await contrast('blocked-drawer-open-1440');

    await test('context-claim-click-opens-evidence-panel', async () => {
      await click('#btnWbClose');
      await waitFor(`document.getElementById('app').classList.contains('wb-closed')`, '工作台收起');
      const targetClaim = expectedBlockers[0].claimId || 'clm-011';
      await click(`#draftClaims [data-claim="${targetClaim}"]`);
      await waitFor(`document.getElementById('app') && !document.getElementById('app').classList.contains('wb-closed')`, '点击主张自动展开工作台');
      const info = await evaluate(`({
        activeTab: document.querySelector('.wb-tab[aria-selected="true"]')?.getAttribute('data-wb-tab'),
        detail: document.querySelector('#wbPanel .detail-card')?.innerText || '',
        pressed: document.querySelector('#draftClaims [data-claim="${targetClaim}"]')?.getAttribute('aria-pressed'),
        expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded')
      })`);
      const ok = info.activeTab === 'evidence' && info.detail.includes(targetClaim) && info.pressed === 'true' && info.expanded === 'true';
      return { ok, detail: { activeTab: info.activeTab, pressed: info.pressed, hasDetail: info.detail.includes(targetClaim) } };
    });

    // ---------- 4. 人工闸门：override（必填理由）→ accept → edit ----------
    await test('gate-actions-override-requires-reason-then-accept-edit', async () => {
      await click('#btnWbToggle'); // 收起抽屉，回到主舞台
      await waitFor(`document.getElementById('app').classList.contains('wb-closed')`, '收起工作台');
      const [b0, b1, b2] = expectedBlockers;
      if (!b0 || !b1 || !b2) throw new Error('演示任务至少应有 3 个 blocker（来自 runtime）');

      // override b0：空理由必须禁用
      await expandFinding(b0.id);
      await click(`[data-gate-action="ignore"][data-finding="${b0.id}"]`);
      await waitFor(`Boolean(document.getElementById('gateText'))`, '打开 override 表单');
      const before = await evaluate(`({
        disabled: document.getElementById('gateConfirm').disabled,
        hint: document.getElementById('gateHint')?.textContent,
        badge: document.getElementById('wbBadge').textContent
      })`);
      const ignoreFormMetrics = await gateFormMetrics();
      await evaluate(`(() => { const b = document.querySelector('[data-gate-confirm][data-finding="${b0.id}"]'); if (b) b.click(); return true; })()`); // 按钮 disabled，不应产生决定
      await sleep(80);
      const stillBlocked = await text('#statusChip');
      await setTextArea('#gateText', '仅作课程示例保留原文，并在局限中说明（人工覆盖）');
      const afterType = await evaluate(`({ disabled: document.getElementById('gateConfirm').disabled })`);
      await click('#gateConfirm');
      await waitFor(`document.getElementById('wbBadge').textContent === '${expectedBlockers.length - 1}'`, 'override 后徽标减一');
      await expandFinding(b0.id);
      const afterOverride = await evaluate(`({
        statusChip: document.getElementById('statusChip').textContent.trim(),
        findingStatus: document.querySelector('.finding[data-finding="${b0.id}"]')?.getAttribute('data-status'),
        headText: document.querySelector('.finding[data-finding="${b0.id}"] .finding-head')?.textContent || '',
        gateResult: document.querySelector('.finding[data-finding="${b0.id}"] .f-result')?.textContent || '',
        badge: document.getElementById('wbBadge').textContent,
        alert: document.getElementById('alertSlot').textContent,
        fixedBarText: document.querySelector('#alertSlot .gfb-text')?.textContent.trim(),
        summaryTitle: document.querySelector('#blockerSummary .bs-title')?.textContent.trim(),
        summaryItems: document.querySelectorAll('#blockerSummary .bs-item').length,
        introStillVisible: Boolean(document.getElementById('blockerIntro'))
      })`);

      // accept b1
      await expandFinding(b1.id);
      await click(`[data-gate-action="accept"][data-finding="${b1.id}"]`);
      await waitFor(`document.getElementById('wbBadge').textContent === '${expectedBlockers.length - 2}'`, 'accept 后徽标减一');
      await expandFinding(b1.id);
      const afterAccept = await evaluate(`({
        findingStatus: document.querySelector('.finding[data-finding="${b1.id}"]')?.getAttribute('data-status'),
        headText: document.querySelector('.finding[data-finding="${b1.id}"] .finding-head')?.textContent || '',
        gateResult: document.querySelector('.finding[data-finding="${b1.id}"] .f-result')?.textContent || '',
        badge: document.getElementById('wbBadge').textContent
      })`);

      // edit b2：空内容禁用
      await expandFinding(b2.id);
      await click(`[data-gate-action="rewrite"][data-finding="${b2.id}"]`);
      await waitFor(`Boolean(document.getElementById('gateText'))`, '打开 edit 表单');
      const editFormMetrics = await gateFormMetrics();
      const editBefore = await evaluate(`({ disabled: document.getElementById('gateConfirm').disabled })`);
      await setTextArea('#gateText', '学习时间与最终数学成绩仅为观察性关联，不能推断因果关系。');
      const editTyped = await evaluate(`({ disabled: document.getElementById('gateConfirm').disabled })`);
      await click('#gateConfirm');
      await waitFor(`document.getElementById('statusChip').textContent.includes('可定稿')`, '人工闸门完成 → 可定稿', 15000);
      const ready = await evaluate(`({
        statusChip: document.getElementById('statusChip').textContent.trim(),
        progressText: document.getElementById('progressText').textContent,
        stage7Class: document.querySelector('#stages .stage[data-phase="FINALIZE"]')?.className,
        alert: document.getElementById('alertSlot').textContent,
        runText: document.getElementById('btnRun').textContent.trim(),
        runDisabled: document.getElementById('btnRun').disabled,
        pauseDisabled: document.getElementById('btnPause').disabled,
        stepDisabled: document.getElementById('btnStep').disabled,
        badgeHidden: document.getElementById('wbBadge').hidden,
        gateRail: document.getElementById('gateRail').textContent,
        gateSummary: document.querySelector('#gateCard')?.innerText || '',
        finalizeCard: document.querySelector('#finalizeCard')?.innerText || '',
        bodyText: document.body.innerText,
        findingStatuses: ${JSON.stringify(expectedBlockers.map((b) => b.id))}.map((id) => ({ id, status: document.querySelector('.finding[data-finding="' + id + '"]')?.getAttribute('data-status') })),
        majorOpen: Array.from(document.querySelectorAll('#gateCard .finding')).filter((el) => el.getAttribute('data-severity') === 'major' && el.getAttribute('data-status') === 'open').length
      })`);
      const formVisibleOk = (m) => !!m && m.form.top >= m.stream.top - 1 && m.form.bottom <= m.stream.bottom - 7 &&
        m.confirm.bottom <= m.stream.bottom - 7 && m.confirm.top >= m.stream.top &&
        m.textarea.top >= m.stream.top && m.textarea.bottom <= m.stream.bottom - 7 &&
        m.hitInsideConfirm === true;
      const ok = before.disabled === true && before.hint && before.hint.includes('不能为空') &&
        formVisibleOk(ignoreFormMetrics) && formVisibleOk(editFormMetrics) &&
        stillBlocked.includes('等你拍板') && before.badge === String(expectedBlockers.length) &&
        afterType.disabled === false &&
        afterOverride.findingStatus === 'overridden' && afterOverride.gateResult.includes('不算系统通过') &&
        afterOverride.headText.includes('人工覆盖 overridden') &&
        afterOverride.badge === String(expectedBlockers.length - 1) &&
        afterOverride.statusChip === `等你拍板 · ${expectedBlockers.length - 1} 项` &&
        afterOverride.fixedBarText === `审稿拦下 ${expectedBlockers.length - 1} 处内容，处理前不能定稿` &&
        afterOverride.summaryTitle === `阻断摘要 · ${expectedBlockers.length - 1} 条待处理` &&
        afterOverride.summaryItems === expectedBlockers.length - 1 && afterOverride.introStillVisible === true &&
        afterAccept.findingStatus === 'resolved' && afterAccept.gateResult.includes('accept_fix') &&
        afterAccept.headText.includes('已接受修改') &&
        editBefore.disabled === true && editTyped.disabled === false &&
        ready.statusChip.includes('可定稿') && ready.progressText.startsWith('6 / 7 完成') &&
        ready.stage7Class.includes('ready') && ready.alert.includes('人工闸门已完成') &&
        ready.runText.includes('定稿并导出') && ready.runDisabled === false && ready.pauseDisabled === true && ready.stepDisabled === true &&
        ready.badgeHidden === true && ready.gateRail.includes('已完成') &&
        ready.gateSummary.includes('阻断项已全部处理') &&
        ready.finalizeCard.includes('人工覆盖 overridden') && ready.finalizeCard.includes('不算系统通过') &&
        ready.finalizeCard.includes('提示项保持 open 披露') &&
        ready.findingStatuses.every((f) => f.status !== 'open') &&
        ready.majorOpen === expectedMajors.length;
      return { ok, detail: { before, ignoreFormMetrics, editFormMetrics, afterOverride, afterAccept, editBefore, editTyped, ready: { statusChip: ready.statusChip, progressText: ready.progressText, stage7Class: ready.stage7Class, findingStatuses: ready.findingStatuses, majorOpen: ready.majorOpen }, expectedMajors: expectedMajors.length } };
    });

    // ---------- 5. 校验器 / 证据台账状态（解决后） ----------
    await test('resolved-state-workbench-claims-and-artifacts', async () => {
      await click('#btnWbToggle');
      await waitFor(`getComputedStyle(document.getElementById('workbench')).display !== 'none'`, '打开工作台');
      await click('#wbtab-gate');
      const gateInfo = await evaluate(`({
        summary: document.querySelector('#wbPanel .wb-summary')?.textContent,
        overriddenText: document.getElementById('wbPanel').innerText,
        cards: document.querySelectorAll('#wbPanel .finding-card').length
      })`);
      await click('#wbtab-artifacts');
      const artInfo = await evaluate(`({
        cnt: document.querySelector('#wbtab-artifacts .cnt')?.textContent,
        rows: Array.from(document.querySelectorAll('#wbPanel .artifact-row')).map((r) => ({ name: r.querySelector('.a-name')?.textContent, disabled: r.disabled, meta: r.querySelector('.a-meta')?.textContent }))
      })`);
      await click('#wbtab-evidence');
      const evInfo = await evaluate(`({
        text: document.getElementById('wbPanel').innerText,
        claims: document.querySelectorAll('#wbPanel .wb-claim').length
      })`);
      const draftRow = artInfo.rows.find((r) => r.name === '证据链草稿');
      const ok = gateInfo.summary.includes(`阻断项已处理 ${expectedBlockers.length} / ${expectedBlockers.length}`) &&
        gateInfo.summary.includes('闸门已完成') && gateInfo.overriddenText.includes('人工覆盖 overridden') &&
        gateInfo.cards === expectedFindingsCount &&
        artInfo.cnt === '6/7' && draftRow && draftRow.meta.includes('art-draft-v2') &&
        evInfo.claims === expectedClaimsCount &&
        evInfo.text.includes('已人工改写') && evInfo.text.includes('人工覆盖 overridden');
      await click('#btnWbClose');
      return { ok, detail: { gateSummary: gateInfo.summary, artCnt: artInfo.cnt, draftMeta: draftRow?.meta, claims: evInfo.claims } };
    });

    // ---------- 6. 定稿并导出：真实文件 ----------
    await test('finalize-export-real-files-and-focus', async () => {
      await waitFor(`getComputedStyle(document.getElementById('workbench')).display === 'none'`, '工作台收起');
      await click('#btnRun'); // 可定稿态：定稿并导出
      await waitFor(`!document.getElementById('exportModal').hidden`, '导出弹窗打开');
      const modal = await evaluate(`({
        title: document.getElementById('exportTitle')?.textContent,
        role: document.querySelector('#exportModal .modal')?.getAttribute('role'),
        ariaModal: document.querySelector('#exportModal .modal')?.getAttribute('aria-modal'),
        activeId: document.activeElement?.id,
        manifest: Array.from(document.querySelectorAll('#exportModal .manifest .m-name')).map((e) => e.textContent),
        preview: document.getElementById('exportPreview')?.textContent || '',
        previewTabindex: document.getElementById('exportPreview')?.getAttribute('tabindex'),
        statusChip: document.getElementById('statusChip').textContent.trim(),
        progressText: document.getElementById('progressText').textContent,
        stage7Class: document.querySelector('#stages .stage[data-phase="FINALIZE"]')?.className,
        badgeHidden: document.getElementById('wbBadge').hidden,
        runText: document.getElementById('btnRun').textContent.trim(),
        subtitle: document.querySelector('#exportModal .modal-sub')?.textContent || '',
        modalText: document.getElementById('exportModal').innerText,
        hasPlaceholder: document.body.innerText.includes('研究档案（演示占位）') || document.body.innerText.includes('导出 Markdown（占位）')
      })`);
      const fnNames = modal.manifest;
      const okModal = modal.title.includes('研究档案已生成') && modal.role === 'dialog' && modal.ariaModal === 'true' &&
        modal.activeId === 'btnCloseModal' && fnNames.join(',') === 'research-dossier.md,run-bundle.json,trace.jsonl' &&
        modal.preview.includes('# Study Agent 研究档案') && modal.preview.includes('人工覆盖') &&
        modal.previewTabindex === '0' && modal.statusChip.includes('已完成') && modal.progressText === '7 / 7 完成' &&
        modal.stage7Class.includes('done') && modal.badgeHidden === true && modal.runText.includes('重新运行') &&
        modal.hasPlaceholder === false && modal.modalText.includes('占位') === false && modal.subtitle.includes('本地生成');

      for (const name of ['research-dossier.md', 'run-bundle.json', 'trace.jsonl']) {
        await click(`[data-download="${name}"]`);
        await waitForFile(join(downloadDir, name), 8000);
      }
      // 等待下载写入完成
      await sleep(250);
      const md = readFileSync(join(downloadDir, 'research-dossier.md'), 'utf8');
      const bundle = JSON.parse(readFileSync(join(downloadDir, 'run-bundle.json'), 'utf8'));
      const traceLines = readFileSync(join(downloadDir, 'trace.jsonl'), 'utf8').trim().split(/\r?\n/).map((l) => JSON.parse(l));
      const actions = bundle.decisions.map((d) => d.action);
      const majorOpen = bundle.findings.filter((f) => f.severity === 'major' && f.status === 'open').length;
      const blockersHandled = bundle.findings.filter((f) => f.severity === 'blocker').every((f) => f.status !== 'open');
      const seqOk = bundle.session.every((e, i) => e.seq === i + 1);
      const traceSeqOk = traceLines.length === bundle.session.length && traceLines.every((e, i) => e.seq === i + 1);
      const exportCompare = exportMatchesRuntime(expectedDoneRun.bundle, bundle);
      const okFiles = md.includes('# Study Agent 研究档案') && md.includes('人工覆盖') && md.includes('不伪装成系统通过') && md.includes('overridden') &&
        md.includes(expectedDecisions[0].reason) && md.includes(expectedDecisions[2].editedText) &&
        !md.includes('研枢') && !md.includes('演示占位') &&
        bundle.schemaVersion === '0.2.1' && typeof bundle.engineVersion === 'string' &&
        bundle.artifacts.some((a) => a.id === 'art-draft-v2') &&
        bundle.decisions.length === expectedBlockers.length &&
        actions.includes('override') && actions.includes('accept_fix') && actions.includes('edit') &&
        bundle.decisions.every((d) => typeof d.reason === 'string' && d.reason.trim().length > 0) &&
        bundle.decisions.every((d) => typeof d.actor === 'string' && d.actor.startsWith('human:')) &&
        bundle.findings.filter((f) => f.severity === 'blocker').some((f) => f.status === 'overridden') &&
        blockersHandled && majorOpen === expectedMajors.length &&
        Array.isArray(bundle.evidence) && bundle.evidence.length === expectedEvidenceCount &&
        Array.isArray(bundle.claims) && bundle.claims.length === expectedClaimsCount &&
        bundle.hashes && typeof bundle.hashes.outputs['art-draft-v2'] === 'string' &&
        Array.isArray(bundle.limitations) && bundle.limitations.length > 0 &&
        seqOk && traceSeqOk &&
        exportCompare.ok === true &&
        !JSON.stringify(bundle).includes('研枢');

      // Esc 关闭并返回焦点到触发按钮
      await sendPage('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      await sendPage('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      await waitFor(`document.getElementById('exportModal').hidden`, 'Esc 关闭导出弹窗');
      const focusAfter = await evaluate(`({ id: document.activeElement?.id, isExportBtn: !!document.activeElement?.hasAttribute('data-export'), tag: document.activeElement?.tagName })`);
      const okFocus = focusAfter.id === 'btnRun' || focusAfter.isExportBtn === true;

      return { ok: okModal && okFiles && okFocus, detail: { modal: { title: modal.title, manifest: fnNames, activeId: modal.activeId, statusChip: modal.statusChip, progressText: modal.progressText, subtitle: modal.subtitle }, actions, majorOpen, sequenceOk: seqOk && traceSeqOk, exportMatchesRuntime: exportCompare, focusAfter, mdBytes: md.length, bundleArtifacts: bundle.artifacts.length } };
    });

    await test('done-state-replay-consistent', async () => {
      await click('#btnWbToggle');
      await waitFor(`getComputedStyle(document.getElementById('workbench')).display !== 'none'`, '打开工作台');
      await click('#wbtab-trace');
      await waitFor(`Boolean(document.querySelector('[data-replay]'))`, '轨迹面板');
      const eventsDone = await evaluate(`document.querySelectorAll('#wbPanel .trace-item').length`);
      await click('[data-replay]');
      await waitFor(`(() => { const el = document.querySelector('.replay-box .lp.ok, .replay-box .lp.bad'); return Boolean(el) && el.textContent.includes('${eventsDone}'); })()`, '完成后回放结果', 15000);
      const replay = await evaluate(`(() => { const list = document.querySelectorAll('.replay-box .lp'); return list.length ? list[list.length - 1].textContent : ''; })()`);
      const ok = replay.includes('回放一致') && replay.includes(`${eventsDone}`);
      await click('#btnWbClose');
      return { ok, detail: { eventsDone, replay } };
    });

    // ---------- 7. 1366×768 首屏四要素 ----------
    await test('first-screen-four-elements-1366x768', async () => {
      await loadPage(1366, 768);
      const sels = ['#taskTitle', '#stages', '#agentList .agent-row', '#questionInput', '#btnRun', '#btnWbToggle', '.brand'];
      const state = {};
      for (const s of sels) state[s] = await inViewport(s);
      const ov = await overflow();
      const ok = Object.values(state).every(Boolean) && ov.doc <= 0 && ov.body <= 0;
      return { ok, detail: { ...state, overflow: ov } };
    });

    await test('b1-gate-form-visible-1366x768', async () => {
      await click('#btnLoadDemo');
      await waitFor(`document.getElementById('statusChip').textContent.includes('等你拍板')`, '1366 阻塞态', 15000);
      const b0 = expectedBlockers[0];
      await expandFinding(b0.id);
      await click(`[data-gate-action="rewrite"][data-finding="${b0.id}"]`);
      await waitFor(`Boolean(document.getElementById('gateText'))`, '1366 改写表单');
      const metrics = await gateFormMetrics();
      const ok = !!metrics && metrics.form.top >= metrics.stream.top - 1 &&
        metrics.form.bottom <= metrics.stream.bottom - 7 &&
        metrics.confirm.bottom <= metrics.stream.bottom - 7 && metrics.confirm.top >= metrics.stream.top &&
        metrics.textarea.top >= metrics.stream.top && metrics.textarea.bottom <= metrics.stream.bottom - 7 &&
        metrics.hitInsideConfirm === true && metrics.bottomGap >= 7;
      if (ok) await click('[data-gate-cancel]');
      return { ok, detail: { viewport: '1366x768', metrics } };
    });

    await test('pause-continue-and-single-step-drive-runtime', async () => {
      await loadPage(1440, 900);
      await setTextArea('#questionInput', expectedRun.inputs.mission.question);
      await click('#btnStep');
      await waitFor(`document.getElementById('statusChip').textContent.includes('已暂停')`, '单步后暂停', 8000);
      const afterStep = await evaluate(`({
        chip: document.getElementById('statusChip').textContent.trim(),
        progress: document.getElementById('progressText').textContent,
        frameClass: document.querySelector('#stages .stage[data-phase="FRAME"]')?.className,
        runText: document.getElementById('btnRun').textContent.trim(),
        pauseDisabled: document.getElementById('btnPause').disabled,
        cards: Array.from(document.querySelectorAll('#streamInner [data-card]')).map((el) => el.getAttribute('data-card')),
        planRef: document.querySelector('#planCard .ref-chip')?.textContent
      })`);
      // 继续后立刻暂停（同一事件循环内阻止下一阶段定时器触发）
      await click('#btnRun');
      await evaluate(`(() => { const b = document.getElementById('btnPause'); if (b && !b.disabled) b.click(); return true; })()`);
      await waitFor(`document.getElementById('btnPause').textContent.includes('已暂停')`, '暂停态', 3000);
      const afterPause = await evaluate(`({
        chip: document.getElementById('statusChip').textContent.trim(),
        progress: document.getElementById('progressText').textContent
      })`);
      await click('#btnStep');
      await waitFor(`document.getElementById('progressText').textContent.startsWith('2 / 7')`, '第二次单步', 8000);
      const afterStep2 = await text('#statusChip');
      await click('#btnRun');
      await waitFor(`document.getElementById('statusChip').textContent.includes('等你拍板')`, '继续运行到闸门', 15000);
      const ok = afterStep.chip.includes('已暂停') && afterStep.progress === '1 / 7 完成' &&
        afterStep.frameClass.includes('done') && afterStep.runText.includes('继续') &&
        afterStep.pauseDisabled === true && afterStep.planRef === 'art-mission-brief-v1' &&
        afterPause.chip.includes('已暂停') && afterPause.progress === '1 / 7 完成' &&
        afterStep2.includes('已暂停') && afterStep2.includes('阶段 3/7');
      return { ok, detail: { afterStep, afterPause, afterStep2 } };
    });

    await test('running-disabled-transition-contrast', async () => {
      await loadPage(1440, 900);
      await click('#btnLoadDemo');
      const immediate = await evaluate(`(${pageContrastScan.toString()})()`);
      await sleep(45);
      const mid = await evaluate(`(${pageContrastScan.toString()})()`);
      await sleep(140);
      const steady = await evaluate(`(${pageContrastScan.toString()})()`);
      const btn = await evaluate(`(() => { const b = document.getElementById('btnRun'); const st = getComputedStyle(b); return { disabled: b.disabled, text: b.textContent.trim(), color: st.color, bg: st.backgroundColor }; })()`);
      await click('#btnPause');
      const ok = immediate.violationCount === 0 && mid.violationCount === 0 && steady.violationCount === 0 &&
        btn.disabled === true && btn.text.includes('运行中');
      return {
        ok,
        detail: {
          immediate: { nodes: immediate.nodes, minRatio: immediate.minRatio, violations: immediate.violations },
          mid: { nodes: mid.nodes, minRatio: mid.minRatio, violations: mid.violations },
          steady: { nodes: steady.nodes, minRatio: steady.minRatio, violations: steady.violations },
          btn
        }
      };
    });

    // ---------- 8. 新建研究（P0-5 最小） ----------
    await test('new-research-minimal-local', async () => {
      await click('#btnNew');
      await waitFor(`!document.getElementById('newModal').hidden`, '新建研究弹窗');
      const modalText = await text('#newModal');
      // 空问题
      await click('#newSubmit');
      await waitFor(`Boolean(document.querySelector('#newModal .form-error'))`, '空问题错误');
      const err = await text('#newModal .form-error');
      await setTextArea('#newQuestion', '本地 CSV 示例：学习时间与成绩');
      await setTextArea('#newCsv', 'id,score,hours\n1,12,3\n2,15,5\n3,,7');
      await click('#newSubmit');
      await waitFor(`Boolean(document.getElementById('localResult'))`, '本地基础产物');
      const res = await text('#localResult');
      const ok = err.includes('请输入研究问题') && res.includes('user_provided') && res.includes('3 行') &&
        res.includes('score') && res.includes('需要补充') && res.includes('不上传') &&
        res.includes('最小能力') && modalText.includes('最小能力') && modalText.includes('不调用模型') && modalText.includes('不上传');
      await click('#newCancel');
      await waitFor(`document.getElementById('newModal').hidden`, '关闭新建研究弹窗');
      return { ok, detail: { err, modalSub: modalText.slice(0, 240), result: res.slice(0, 200) } };
    });

    // ---------- 8b. F-03 桌面工作台拖宽（1440×900 / 1366×768） ----------
    await test('f03-desktop-workbench-resize-contract', async () => {
      await loadPage(1440, 900);
      const collapsed = await evaluate(`({
        wbClosed: document.getElementById('app').classList.contains('wb-closed'),
        resizerDisplay: getComputedStyle(document.getElementById('wbResizer')).display,
        resizerW: Math.round(document.getElementById('wbResizer').getBoundingClientRect().width),
        storage: Object.keys(localStorage).length + Object.keys(sessionStorage).length
      })`);
      await click('#btnWbToggle');
      await waitFor(`getComputedStyle(document.getElementById('workbench')).display !== 'none'`, '展开工作台（F-03）');
      await sleep(80);
      const opened = await evaluate(`(() => {
        const r = document.getElementById('wbResizer');
        const rr = r.getBoundingClientRect();
        const st = getComputedStyle(r);
        return {
          display: st.display, cursor: st.cursor, touchAction: st.touchAction,
          rect: { x: rr.left, y: rr.top, width: rr.width, height: rr.height },
          role: r.getAttribute('role'), orientation: r.getAttribute('aria-orientation'),
          label: r.getAttribute('aria-label'), controls: r.getAttribute('aria-controls'),
          min: r.getAttribute('aria-valuemin'), max: r.getAttribute('aria-valuemax'), now: r.getAttribute('aria-valuenow'),
          tabindex: r.getAttribute('tabindex'),
          wbWidth: Math.round(document.getElementById('workbench').getBoundingClientRect().width),
          grid: getComputedStyle(document.getElementById('app')).gridTemplateColumns,
          overflowDoc: document.documentElement.scrollWidth - window.innerWidth,
          overflowBody: document.body.scrollWidth - window.innerWidth
        };
      })()`);
      const openedOk = collapsed.wbClosed === true && collapsed.resizerDisplay === 'none' && collapsed.storage === 0 &&
        opened.display === 'block' && opened.cursor === 'col-resize' && opened.touchAction === 'none' &&
        Math.round(opened.rect.width) === 8 && opened.role === 'separator' &&
        opened.orientation === 'vertical' && opened.label === '调整工作台宽度' &&
        opened.controls === 'workbench' && opened.min === '300' && opened.max === '560' &&
        opened.now === '348' && opened.tabindex === '0' && opened.wbWidth === 348 &&
        opened.grid.split(' ').length === 3 && opened.grid.includes('348px') &&
        opened.overflowDoc <= 0 && opened.overflowBody <= 0;

      const wbState = () => evaluate(`({
        width: Math.round(document.getElementById('workbench').getBoundingClientRect().width),
        now: document.getElementById('wbResizer').getAttribute('aria-valuenow'),
        overflowDoc: document.documentElement.scrollWidth - window.innerWidth,
        overflowBody: document.body.scrollWidth - window.innerWidth,
        active: document.activeElement === document.getElementById('wbResizer'),
        resizingClass: document.body.classList.contains('wb-resizing')
      })`);
      await evaluate(`document.getElementById('wbResizer').focus()`);
      const focusOk = (await wbState()).active;
      await keyTap('ArrowLeft', 'ArrowLeft', 37); await sleep(180);
      const kLeft = await wbState();
      await keyTap('ArrowRight', 'ArrowRight', 39); await sleep(180);
      const kRight = await wbState();
      await keyTap('ArrowRight', 'ArrowRight', 39, 8); await sleep(180);
      const kShiftRight = await wbState();
      await keyTap('ArrowLeft', 'ArrowLeft', 37, 8); await sleep(180);
      const kShiftLeft = await wbState();
      await keyTap('End', 'End', 35); await sleep(200);
      const kEnd = await wbState();
      await keyTap('Home', 'Home', 36); await sleep(200);
      const kHome = await wbState();
      await keyTap('ArrowRight', 'ArrowRight', 39); await sleep(180);
      const kOne = await wbState();
      await keyTap('Enter', 'Enter', 13); await sleep(180);
      const kEnter = await wbState();
      await keyTap('End', 'End', 35); await sleep(180);
      await keyTap(' ', 'Space', 32); await sleep(180);
      const kSpace = await wbState();

      await keyTap('ArrowRight', 'ArrowRight', 39); await sleep(180);
      const preDbl = await wbState();
      const rc = await evaluate(`(() => { const r = document.getElementById('wbResizer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await mouseDblClick(rc.x, rc.y);
      await sleep(180);
      const afterDbl = await wbState();

      const rc2 = await evaluate(`(() => { const r = document.getElementById('wbResizer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await mouseDrag(rc2.x, rc2.y, rc2.x - 400, rc2.y);
      await sleep(80);
      const dragMax = await wbState();
      const rc3 = await evaluate(`(() => { const r = document.getElementById('wbResizer').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      await mouseDrag(rc3.x, rc3.y, rc3.x + 500, rc3.y);
      await sleep(80);
      const dragMin = await wbState();
      await keyTap('Enter', 'Enter', 13); await sleep(180);

      await keyTap('ArrowRight', 'ArrowRight', 39, 8); await sleep(180);
      const beforeCollapse = await wbState();
      await click('#btnWbClose');
      await waitFor(`document.getElementById('app').classList.contains('wb-closed')`, '收起工作台（F-03）');
      const collapsedAfter = await evaluate(`getComputedStyle(document.getElementById('wbResizer')).display`);
      await click('#btnWbToggle');
      await waitFor(`getComputedStyle(document.getElementById('workbench')).display !== 'none'`, '再次展开工作台（F-03）');
      await sleep(180);
      const reopened = await wbState();

      await evaluate(`document.getElementById('wbResizer').focus()`);
      await keyTap('End', 'End', 35); await sleep(180);
      const beforeReset = await wbState();
      await click('#btnReset');
      await waitFor(`document.getElementById('app').classList.contains('wb-closed') && Boolean(document.getElementById('welcomeCard'))`, '重置演示（F-03）');
      await click('#btnWbToggle');
      await waitFor(`getComputedStyle(document.getElementById('workbench')).display !== 'none'`, '重置后展开工作台（F-03）');
      await sleep(180);
      const afterReset = await wbState();
      const storageEnd = await evaluate(`Object.keys(localStorage).length + Object.keys(sessionStorage).length`);

      const keyboardOk = focusOk &&
        kLeft.width === 332 && kLeft.now === '332' &&
        kRight.width === 348 && kRight.now === '348' &&
        kShiftRight.width === 396 && kShiftRight.now === '396' &&
        kShiftLeft.width === 348 && kShiftLeft.now === '348' &&
        kEnd.width === 560 && kEnd.now === '560' && kEnd.overflowDoc <= 0 && kEnd.overflowBody <= 0 &&
        kHome.width === 300 && kHome.now === '300' && kHome.overflowDoc <= 0 && kHome.overflowBody <= 0 &&
        kOne.width === 316 && kOne.now === '316' &&
        kEnter.width === 348 && kEnter.now === '348' &&
        kSpace.width === 348 && kSpace.now === '348';
      const pointerOk = preDbl.width === 364 && afterDbl.width === 348 && afterDbl.now === '348' &&
        dragMax.width === 560 && dragMax.now === '560' && dragMax.overflowDoc <= 0 && dragMax.overflowBody <= 0 &&
        dragMax.resizingClass === false &&
        dragMin.width === 300 && dragMin.now === '300' && dragMin.overflowDoc <= 0 && dragMin.overflowBody <= 0 &&
        dragMin.resizingClass === false;
      const memoryOk = beforeCollapse.width === 396 && collapsedAfter === 'none' &&
        reopened.width === 396 && reopened.now === '396' &&
        beforeReset.width === 560 && afterReset.width === 348 && afterReset.now === '348' &&
        storageEnd === 0;

      // 1366×768：300 / 560 均无页面横向溢出
      await loadPage(1366, 768);
      await click('#btnWbToggle');
      await waitFor(`getComputedStyle(document.getElementById('workbench')).display !== 'none'`, '1366 展开工作台（F-03）');
      await evaluate(`document.getElementById('wbResizer').focus()`);
      await keyTap('End', 'End', 35); await sleep(200);
      const wide1366 = await wbState();
      await keyTap('Home', 'Home', 36); await sleep(200);
      const narrow1366 = await wbState();
      const ok1366 = wide1366.width === 560 && wide1366.now === '560' &&
        wide1366.overflowDoc <= 0 && wide1366.overflowBody <= 0 &&
        narrow1366.width === 300 && narrow1366.now === '300' &&
        narrow1366.overflowDoc <= 0 && narrow1366.overflowBody <= 0;

      return {
        ok: openedOk && keyboardOk && pointerOk && memoryOk && ok1366,
        detail: {
          flags: { openedOk, keyboardOk, pointerOk, memoryOk, ok1366 },
          collapsed,
          opened,
          keyboard: { focusOk, kLeft, kRight, kShiftRight, kShiftLeft, kEnd, kHome, kOne, kEnter, kSpace },
          pointer: { preDbl, afterDbl, dragMax, dragMin },
          memory: { beforeCollapse, collapsedAfter, reopened, beforeReset, afterReset, storageEnd },
          vp1366: { wide1366, narrow1366 }
        }
      };
    });

    // ---------- 9. 320×640 无横向溢出与关键操作 ----------
    await test('mobile-320-no-overflow-and-controls', async () => {
      await loadPage(320, 640);
      const idle = await evaluate(`({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        bodyOverflow: document.body.scrollWidth - window.innerWidth,
        runVisible: (() => { const r = document.getElementById('btnRun').getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth + 1 && r.height > 0; })(),
        toggleVisible: (() => { const r = document.getElementById('btnWbToggle').getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth + 1; })(),
        toggleText: document.getElementById('btnWbToggle').textContent.replace(/\\s+/g, ' ').trim(),
        inputVisible: (() => { const r = document.getElementById('questionInput').getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth + 1; })(),
        menuVisible: (() => { const r = document.getElementById('btnMobileAgents').getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth + 1; })(),
        welcomeVisible: (() => { const el = document.getElementById('welcomeCard'); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })(),
        welcomePadding: getComputedStyle(document.getElementById('welcomeCard') || document.body).padding,
        loadDemoPresent: !!document.getElementById('btnLoadDemo'),
        resizerDisplay: getComputedStyle(document.getElementById('wbResizer')).display
      })`);
      await click('#btnLoadDemo');
      await waitFor(`document.getElementById('statusChip').textContent.includes('等你拍板')`, '320 阻塞态', 15000);
      const blocked = await evaluate(`({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        bodyOverflow: document.body.scrollWidth - window.innerWidth,
        badge: document.getElementById('wbBadge').textContent,
        badgeHidden: document.getElementById('wbBadge').hidden,
        toggleVisible: (() => { const r = document.getElementById('btnWbToggle').getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth + 1; })(),
        toggleText: document.getElementById('btnWbToggle').textContent.replace(/\\s+/g, ' ').trim(),
        progressScrollable: (() => { const el = document.querySelector('.progress-scroll'); return el.scrollWidth >= el.clientWidth; })(),
        stagesMinWidth: getComputedStyle(document.getElementById('stages')).minWidth,
        titleWidth: Math.round(document.getElementById('taskTitle').getBoundingClientRect().width),
        titleText: document.getElementById('taskTitle').textContent,
        statusChip: document.getElementById('statusChip').textContent.trim(),
        fixedBarText: document.querySelector('#alertSlot .gfb-text')?.textContent.trim(),
        fixedBarBtn: document.querySelector('#alertSlot .gfb-btn')?.textContent.trim(),
        summary: (() => {
          const el = document.getElementById('blockerSummary');
          if (!el) return null;
          const st = getComputedStyle(el);
          const claim = el.querySelector('.bs-claim');
          return {
            position: st.position,
            maxHeight: st.maxHeight,
            overflowY: st.overflowY,
            width: Math.round(el.getBoundingClientRect().width),
            items: el.querySelectorAll('.bs-item').length,
            intro: !!document.getElementById('blockerIntro'),
            claimLineClamp: claim ? (getComputedStyle(claim).webkitLineClamp || getComputedStyle(claim).getPropertyValue('-webkit-line-clamp')) : ''
          };
        })(),
        resizerDisplay: getComputedStyle(document.getElementById('wbResizer')).display,
        findingTitles: Array.from(document.querySelectorAll('#gateCard .finding-head .f-title')).map((e) => ({
          w: Math.round(e.getBoundingClientRect().width),
          h: Math.round(e.getBoundingClientRect().height),
          text: e.textContent,
          whiteSpace: getComputedStyle(e).whiteSpace
        }))
      })`);
      const mobileReadable = blocked.titleWidth >= 150 && blocked.titleText.includes('数学成绩') &&
        blocked.findingTitles.length === expectedFindingsCount &&
        blocked.findingTitles.every((f) => f.w >= 120 && f.h > 0 && f.text.includes('clm-')) &&
        blocked.findingTitles.some((f) => f.text.includes('overreach')) &&
        blocked.findingTitles.every((f) => f.whiteSpace === 'normal');
      // 打开移动工作台覆盖抽屉
      await click('#btnWbToggle');
      await waitFor(`document.getElementById('workbench').getBoundingClientRect().right <= innerWidth + 1 && document.getElementById('workbench').classList.contains('open')`, '移动抽屉滑出');
      const drawer = await evaluate(`({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        width: document.getElementById('workbench').getBoundingClientRect().width,
        scrim: document.getElementById('scrim').classList.contains('show'),
        expanded: document.getElementById('btnWbToggle').getAttribute('aria-expanded'),
        resizerDisplay: getComputedStyle(document.getElementById('wbResizer')).display
      })`);
      // Esc 关闭移动抽屉
      await sendPage('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      await sendPage('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      await waitFor(`!document.getElementById('workbench').classList.contains('open')`, 'Esc 关闭移动抽屉');
      await waitFor(`document.getElementById('workbench').getBoundingClientRect().left >= innerWidth - 1`, '移动抽屉完全收起');
      const mobileSummaryOk = blocked.summary && blocked.summary.position === 'sticky' &&
        blocked.summary.overflowY === 'auto' && blocked.summary.maxHeight !== 'none' &&
        blocked.summary.width <= 320 && blocked.summary.items === expectedBlockers.length &&
        blocked.summary.intro === true && blocked.summary.claimLineClamp === '2';
      const ok = idle.overflow <= 0 && idle.bodyOverflow <= 0 && idle.runVisible && idle.toggleVisible && idle.toggleText.includes('工作台') &&
        idle.inputVisible && idle.menuVisible && idle.welcomeVisible && idle.loadDemoPresent &&
        idle.welcomePadding === '16px 13px' && idle.resizerDisplay === 'none' &&
        blocked.overflow <= 0 && blocked.bodyOverflow <= 0 && blocked.badge === String(expectedBlockers.length) && blocked.badgeHidden === false &&
        blocked.toggleVisible && blocked.toggleText.includes('工作台') && blocked.progressScrollable &&
        blocked.statusChip === `等你拍板 · ${expectedBlockers.length} 项` &&
        blocked.fixedBarText === `审稿拦下 ${expectedBlockers.length} 处内容，处理前不能定稿` &&
        blocked.fixedBarBtn === `去处理（${expectedBlockers.length}）→` &&
        blocked.resizerDisplay === 'none' && mobileSummaryOk &&
        mobileReadable &&
        drawer.overflow <= 0 && drawer.width <= 370 && drawer.scrim && drawer.expanded === 'true' && drawer.resizerDisplay === 'none';
      return { ok, detail: { idle, blocked: { ...blocked, mobileReadable }, drawer } };
    });

    await contrast('blocked-mobile-320');

    await test('mobile-320-done-export-manifest-and-contrast', async () => {
      await waitFor(`document.getElementById('statusChip').textContent.includes('等你拍板')`, '320 保持阻断态');
      const firstBlocker = expectedBlockers[0];
      await expandFinding(firstBlocker.id);
      await click(`[data-gate-action="rewrite"][data-finding="${firstBlocker.id}"]`);
      await waitFor(`Boolean(document.getElementById('gateText'))`, '320 改写表单');
      const m320 = await gateFormMetrics();
      const formOk320 = !!m320 && m320.form.top >= m320.stream.top - 1 &&
        m320.form.bottom <= m320.stream.bottom - 7 &&
        m320.confirm.bottom <= m320.stream.bottom - 7 && m320.confirm.top >= m320.stream.top &&
        m320.textarea.top >= m320.stream.top && m320.textarea.bottom <= m320.stream.bottom - 7 &&
        m320.hitInsideConfirm === true && m320.bottomGap >= 7;
      await click('[data-gate-cancel]');
      for (const b of expectedBlockers) {
        await expandFinding(b.id);
        await click(`[data-gate-action="accept"][data-finding="${b.id}"]`);
        await waitFor(`document.querySelector('.finding[data-finding="${b.id}"]')?.getAttribute('data-status') === 'resolved'`, `320 accept ${b.id}`, 8000);
      }
      await waitFor(`document.getElementById('statusChip').textContent.includes('可定稿')`, '320 可定稿', 15000);
      await click('#btnRun');
      await waitFor(`!document.getElementById('exportModal').hidden`, '320 导出弹窗打开');
      const info = await evaluate(`({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        bodyOverflow: document.body.scrollWidth - window.innerWidth,
        modalWidth: Math.round(document.querySelector('#exportModal .modal').getBoundingClientRect().width),
        descWidths: Array.from(document.querySelectorAll('#exportModal .manifest .m-desc')).map((e) => Math.round(e.getBoundingClientRect().width)),
        liHeights: Array.from(document.querySelectorAll('#exportModal .manifest li')).map((e) => Math.round(e.getBoundingClientRect().height)),
        descWrap: getComputedStyle(document.querySelector('#exportModal .manifest .m-desc')).whiteSpace,
        subtitle: document.querySelector('#exportModal .modal-sub')?.textContent || '',
        modalText: document.getElementById('exportModal').innerText,
        activeId: document.activeElement?.id
      })`);
      const scan = await evaluate(`(${pageContrastScan.toString()})()`);
      check('contrast-done-modal-mobile-320', scan.violationCount === 0 && scan.nodes > 0, {
        nodes: scan.nodes,
        minRatio: scan.minRatio,
        violations: scan.violations
      });
      const ok = formOk320 && info.overflow <= 0 && info.bodyOverflow <= 0 && info.modalWidth <= 320 &&
        info.descWidths.length === 3 && info.descWidths.every((w) => w >= 180) &&
        info.liHeights.every((h) => h > 0 && h < 140) &&
        info.descWrap === 'normal' && info.modalText.includes('占位') === false &&
        info.subtitle.includes('本地生成') && info.activeId === 'btnCloseModal' &&
        scan.violationCount === 0;
      await sendPage('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      await sendPage('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      await waitFor(`document.getElementById('exportModal').hidden`, 'Esc 关闭 320 导出弹窗');
      return {
        ok,
        detail: {
          ...info,
          modalText: undefined,
          mobileForm: { formOk320, metrics: m320 },
          contrast: { nodes: scan.nodes, minRatio: scan.minRatio, violations: scan.violations }
        }
      };
    });

    // ---------- 10. 无 console error / 无外部请求 ----------
    await test('zero-console-errors-and-zero-external-requests', async () => {
      const external = requestUrls.filter((u) => /^(https?|wss?):/i.test(u));
      const nonLocal = requestUrls.filter((u) => !/^(file:|data:|blob:|about:)/i.test(u));
      const ok = consoleErrors.length === 0 && pageExceptions.length === 0 && logEntries.length === 0 && external.length === 0 && nonLocal.length === 0;
      return { ok, detail: { consoleErrors, pageExceptions, logEntries, externalRequests: external, nonLocalRequests: nonLocal, requestCount: requestUrls.length } };
    });

    // 汇总输出
    const failed = checks.filter((c) => !c.ok);
    const report = {
      ok: failed.length === 0,
      chrome: browserVersion,
      html: args.html,
      viewports: ['1440x900', '1366x768', '320x640'],
      checks,
      summary: { total: checks.length, passed: checks.length - failed.length, failed: failed.length },
      expectedRuntime: {
        blockers: expectedBlockers.length,
        majors: expectedMajors.length,
        claims: expectedClaimsCount,
        evidence: expectedEvidenceCount,
        findings: expectedFindingsCount,
        eventsAtGate: expectedEventsAtGate
      }
    };
    console.log(JSON.stringify(report, null, 2));
    await sleep(100);
    cdp.close();
    chrome.kill('SIGKILL');
    await sleep(250);
    try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 }); } catch { /* Chrome 可能仍在释放 profile */ }
    process.exitCode = report.ok ? 0 : 1;
  } catch (err) {
    const failed = checks.filter((c) => !c.ok);
    console.error(JSON.stringify({
      ok: false,
      fatal: err && err.stack ? err.stack : String(err),
      checks,
      summary: { total: checks.length, passed: checks.length - failed.length, failed: failed.length },
      consoleErrors,
      pageExceptions,
      logEntries,
      requestUrls: requestUrls.slice(0, 10),
      chromeTail: chromeErr.slice(-1200)
    }, null, 2));
    try { if (cdp) cdp.close(); } catch { /* ignore */ }
    try { chrome.kill('SIGKILL'); } catch { /* ignore */ }
    if (!args.keepOpen) {
      await sleep(200);
      try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 }); } catch { /* ignore */ }
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
