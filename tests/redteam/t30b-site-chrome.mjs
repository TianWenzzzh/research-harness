// T-30C 落地页真实 Chrome 复核（只读 site/index.html；本地静态服务，不访问真实外网）。
// 检查：CSP、img/script/link/iframe 计数、0 外部请求、0 console/page 错误、320/768/1440 无横向溢出、双 CTA 路径。
// 用法：node tests/redteam/t30b-site-chrome.mjs [--report path]（支持 CHROME_BIN）
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
let reportPath = join(root, 'private/t30b/site-report.json');
for (let i = 2; i < process.argv.length; i++) if (process.argv[i] === '--report') reportPath = resolve(process.argv[++i]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VIEWPORTS = [{ id: '320x640', w: 320, h: 640 }, { id: '768x1024', w: 768, h: 1024 }, { id: '1440x900', w: 1440, h: 900 }];
function findBrowser() {
  const cands = [process.env.CHROME_BIN, '/opt/google/chrome/chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  for (const p of cands) if (existsSync(p) && !p.includes('trae-browser')) return p;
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
const offlineHtml = readFileSync(join(root, 'release/study-agent.html'));
const cloudHtml = readFileSync(join(root, 'release/study-agent-cloud.html'));
const server = createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  const send = (buf, type = 'text/html; charset=utf-8') => { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(buf); };
  if (u.pathname === '/' || u.pathname === '/index.html') return send(siteHtml);
  if (u.pathname === '/study-agent.html') return send(offlineHtml);
  if (u.pathname === '/cloud') return send(cloudHtml);
  res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found');
});
await new Promise((res) => server.listen(0, '127.0.0.1', res));
const base = `http://127.0.0.1:${server.address().port}`;
const checks = [];
const add = (id, severity, name, passed, detail) => checks.push({ id, severity, name, passed: !!passed, detail });
let cdp; let chrome; const profileDir = mkdtempSync(join(tmpdir(), 't30b-chrome-'));
try {
  chrome = spawn(findBrowser(), ['--headless=new', '--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-features=Translate,MediaRouter,OptimizationHints', '--mute-audio', '--hide-scrollbars', '--window-size=1440,900', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const portFile = join(profileDir, 'DevToolsActivePort'); const t0 = Date.now();
  while (!existsSync(portFile)) { if (Date.now() - t0 > 20000) throw new Error('浏览器启动超时'); await sleep(50); }
  const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
  cdp = new CDP(`ws://127.0.0.1:${Number(port)}${wsPath}`); await cdp.open();
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  const send = (m, p = {}) => cdp.send(m, p, sessionId);
  const evaluate = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed'); return r.result?.value; };
  const waitFor = async (expr, timeout = 10000) => { const t = Date.now(); while (Date.now() - t < timeout) { try { if (await evaluate(`Boolean(${expr})`)) return true; } catch { /* ignore */ } await sleep(40); } throw new Error('等待超时'); };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  const results = [];
  for (const vp of VIEWPORTS) {
    const requests = []; const consoleErrors = []; const pageErrors = [];
    const onReq = (p) => { if (p.request?.url) requests.push(p.request.url); };
    const onConsole = (p) => { if (p.type === 'error' || p.type === 'assert') consoleErrors.push((p.args || []).map((a) => a.value ?? a.description ?? '').join(' ')); };
    const onExc = (p) => { const d = p.exceptionDetails || {}; pageErrors.push(d.exception?.description || d.text || 'exception'); };
    cdp.on('Network.requestWillBeSent', onReq); cdp.on('Runtime.consoleAPICalled', onConsole); cdp.on('Runtime.exceptionThrown', onExc);
    await send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `${base}/` });
    await waitFor("document.readyState === 'complete'");
    await sleep(350);
    const m = await evaluate(`(() => {
      const doc = document.documentElement; const body = document.body;
      const hrefs = Array.from(document.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'));
      const cspMeta = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') || '';
      const counts = { img: document.querySelectorAll('img').length, script: document.querySelectorAll('script').length, link: document.querySelectorAll('link').length, iframe: document.querySelectorAll('iframe').length };
      const ctas = Array.from(document.querySelectorAll('a[href="/study-agent.html"], a[href="/cloud"]')).map((a) => { const r = a.getBoundingClientRect(); return { href: a.getAttribute('href'), text: a.textContent.trim().replace(/\\s+/g, ' ').slice(0, 30), visible: r.width > 0 && r.height > 0 }; });
      return {
        title: document.title,
        overflow: { doc: doc.scrollWidth - innerWidth, body: body.scrollWidth - innerWidth },
        scroll: { w: innerWidth, h: innerHeight, scrollH: doc.scrollHeight },
        counts, cspMeta, hrefs, ctas,
        hasOffline: hrefs.includes('/study-agent.html'), hasCloud: hrefs.includes('/cloud'),
        hasGithub: hrefs.some((h) => /^https:\\/\\/github\\.com\\/TianWenzzzh\\/research-harness(\\/|$)/.test(h))
      };
    })()`);
    const external = requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('about:'));
    const ok = m.overflow.doc <= 0 && m.overflow.body <= 0 && m.counts.img === 0 && m.counts.script === 0 && m.counts.iframe === 0 && m.hasOffline && m.hasCloud && m.hasGithub && external.length === 0 && consoleErrors.length === 0 && pageErrors.length === 0;
    results.push({ id: vp.id, ok, overflow: m.overflow, counts: m.counts, ctas: m.ctas, title: m.title, hasOffline: m.hasOffline, hasCloud: m.hasCloud, hasGithub: m.hasGithub, requests: requests.length, externalRequests: external, consoleErrors, pageErrors, csp: /default-src 'none'/.test(m.cspMeta) && /connect-src 'none'/.test(m.cspMeta) });
    cdp.handlers.set('Network.requestWillBeSent', (cdp.handlers.get('Network.requestWillBeSent') || []).filter((f) => f !== onReq));
    cdp.handlers.set('Runtime.consoleAPICalled', (cdp.handlers.get('Runtime.consoleAPICalled') || []).filter((f) => f !== onConsole));
    cdp.handlers.set('Runtime.exceptionThrown', (cdp.handlers.get('Runtime.exceptionThrown') || []).filter((f) => f !== onExc));
  }
  add('site-chrome-3-viewports', 'P1', '真实 Chrome：320×640 / 768×1024 / 1440×900 无横向溢出、img/script/iframe=0、双 CTA 可见、GitHub 链接、0 外部请求、0 console/page 错误', results.every((r) => r.ok), { results });
  add('site-chrome-csp', 'P1', '真实 Chrome 读取 CSP meta：default-src none + connect-src none', results.every((r) => r.csp), { csp: results.map((r) => ({ id: r.id, csp: r.csp })) });
  const report = { ok: checks.every((c) => c.passed), startedAt: new Date().toISOString(), base, viewports: results, checks, note: '本地静态服务 + 真实 Chrome；未访问真实外网；非真人/非合规' };
  mkdirSync(dirname(reportPath), { recursive: true }); writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: report.ok, checksPassed: `${checks.filter((c) => c.passed).length}/${checks.length}`, failedChecks: checks.filter((c) => !c.passed).map((c) => c.id), viewports: results.map((r) => ({ id: r.id, ok: r.ok, overflow: r.overflow, counts: r.counts, requests: r.requests, externalRequests: r.externalRequests.length, ctaTexts: r.ctas.map((c) => `${c.href}:${c.visible ? 'visible' : 'hidden'}`) })), report: reportPath }, null, 2));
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
