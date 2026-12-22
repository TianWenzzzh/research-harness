// T-30C 落地页真实 Chrome 复核（只读 site/index.html；本地静态服务，不访问真实外网）。
// 检查：CSP、img/script/link/iframe 计数、0 外部请求、0 console/page 错误、320/768/1024/1440 无横向溢出、双 CTA 路径、视觉 v3 计算样式与 reduced-motion。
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
let shotsDir = '';
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--report') reportPath = resolve(process.argv[++i]);
  else if (process.argv[i] === '--screenshots') shotsDir = resolve(process.argv[++i]);
}
if (shotsDir) mkdirSync(shotsDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VIEWPORTS = [{ id: '320x640', w: 320, h: 640 }, { id: '768x1024', w: 768, h: 1024 }, { id: '1024x768', w: 1024, h: 768 }, { id: '1440x900', w: 1440, h: 900 }];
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
const harnessHtml = readFileSync(join(root, 'release/study-agent-harness.html'));
const offlineHtml = readFileSync(join(root, 'release/study-agent.html'));
const cloudHtml = readFileSync(join(root, 'release/study-agent-cloud.html'));
const server = createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  const send = (buf, type = 'text/html; charset=utf-8') => { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(buf); };
  if (u.pathname === '/' || u.pathname === '/index.html') return send(siteHtml);
  if (u.pathname === '/harness' || u.pathname === '/study-agent-harness.html') return send(harnessHtml);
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
    if (shotsDir) { const shot = await send('Page.captureScreenshot', { format: 'png' }); if (shot && shot.data) writeFileSync(join(shotsDir, `landing-${vp.id}.png`), Buffer.from(shot.data, 'base64')); }
    const m = await evaluate(`(() => {
      const doc = document.documentElement; const body = document.body;
      const hrefs = Array.from(document.querySelectorAll('a[href]')).map((a) => a.getAttribute('href'));
      const cspMeta = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') || '';
      const counts = { img: document.querySelectorAll('img').length, script: document.querySelectorAll('script').length, link: document.querySelectorAll('link').length, iframe: document.querySelectorAll('iframe').length };
      const ctas = Array.from(document.querySelectorAll('a[href="/study-agent.html"], a[href="/cloud"]')).map((a) => { const r = a.getBoundingClientRect(); return { href: a.getAttribute('href'), text: a.textContent.trim().replace(/\\s+/g, ' ').slice(0, 30), visible: r.width > 0 && r.height > 0 }; });
      const bs = getComputedStyle(body);
      const titleEl = document.getElementById('hero-title');
      const subEl = document.querySelector('.sub');
      const ts = titleEl ? getComputedStyle(titleEl) : null;
      const ss = subEl ? getComputedStyle(subEl) : null;
      const hg = document.querySelector('.hero-grid');
      const hgs = hg ? getComputedStyle(hg) : null;
      const hc = document.querySelector('.hero-copy');
      const hcs = hc ? getComputedStyle(hc) : null;
      let gradientCount = 0; let shadowCount = 0; let radiusOver = 0;
      for (const el of Array.from(document.querySelectorAll('body *'))) {
        const st = getComputedStyle(el);
        if (st.backgroundImage && st.backgroundImage !== 'none') gradientCount += 1;
        if (st.boxShadow && st.boxShadow !== 'none') shadowCount += 1;
        const radii = [st.borderTopLeftRadius, st.borderTopRightRadius, st.borderBottomRightRadius, st.borderBottomLeftRadius].map((v) => parseFloat(v) || 0);
        if (Math.max(...radii) > 10.01) radiusOver += 1;
      }
      const visible = (el) => { const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const btns = Array.from(document.querySelectorAll('.btn')).filter(visible).map((el) => ({ cls: String(el.className), text: el.textContent.trim().slice(0, 24), h: Math.round(el.getBoundingClientRect().height), bg: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color, sh: getComputedStyle(el).boxShadow, bgi: getComputedStyle(el).backgroundImage, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 }));
      const targets = Array.from(document.querySelectorAll('.skip, .btn, .brand, .nav-link, .ext, .links a, .foot a')).filter(visible).map((el) => ({ tag: el.tagName, cls: String(el.className || '').slice(0, 24), h: Math.round(el.getBoundingClientRect().height) }));
      const emojiRe = /\\p{Extended_Pictographic}/u;
      const txt = body.innerText || '';
      const emoji = emojiRe.test(txt) ? [(txt.match(emojiRe) || [''])[0]] : [];
      const hgCols = hg ? getComputedStyle(hg).gridTemplateColumns.split(' ').filter(Boolean).length : 0;
      const h2El = document.querySelector('.section h2');
      const iframeEl = document.querySelector('iframe');
      const iframe = iframeEl ? { src: iframeEl.getAttribute('src') || '', title: iframeEl.getAttribute('title') || '', w: Math.round(iframeEl.getBoundingClientRect().width), h: Math.round(iframeEl.getBoundingClientRect().height), referrerpolicy: iframeEl.getAttribute('referrerpolicy') || '' } : null;
      const visual = {
        body: { fs: parseFloat(bs.fontSize), lhRatio: +(parseFloat(bs.lineHeight) / parseFloat(bs.fontSize)).toFixed(2), ff: bs.fontFamily, fvn: bs.fontVariantNumeric },
        title: ts ? { fs: parseFloat(ts.fontSize), fw: ts.fontWeight, align: ts.textAlign } : null,
        sub: ss ? { fs: parseFloat(ss.fontSize) } : null,
        heroGrid: hgs ? { pad: parseFloat(hgs.paddingTop), radius: parseFloat(hgs.borderTopLeftRadius) || 0, shadow: hgs.boxShadow, bgi: hgs.backgroundImage, align: hgs.textAlign } : null,
        heroCopyAlign: hcs ? hcs.textAlign : null,
        ctaPrimary: Array.from(document.querySelectorAll('.cta .btn.primary')).filter(visible).length,
        ctaGhost: Array.from(document.querySelectorAll('.cta .btn.ghost')).filter(visible).length,
        dots: document.querySelectorAll('.mc-dots').length,
        btns, btnHeights: btns.map((b) => b.h), targets, gradientCount, shadowCount, radiusOver, emoji,
        heroCols: hgCols, h2: h2El ? parseFloat(getComputedStyle(h2El).fontSize) : null,
        iframe
      };
      return {
        title: document.title,
        overflow: { doc: doc.scrollWidth - innerWidth, body: body.scrollWidth - innerWidth },
        scroll: { w: innerWidth, h: innerHeight, scrollH: doc.scrollHeight },
        counts, cspMeta, hrefs, ctas, visual,
        hasOffline: hrefs.includes('/study-agent.html'), hasCloud: hrefs.includes('/cloud'),
        hasGithub: hrefs.some((h) => /^https:\\/\\/github\\.com\\/TianWenzzzh\\/research-harness(\\/|$)/.test(h))
      };
    })()`);
    const external = requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('about:'));
    const v = m.visual;
    const iframeOk = Boolean(v.iframe && v.iframe.src === '/harness?embed=1' && v.iframe.title.length >= 8 && v.iframe.h >= 400 && v.iframe.w >= 240 && v.iframe.referrerpolicy === 'no-referrer');
    const ok = m.overflow.doc <= 0 && m.overflow.body <= 0 && m.counts.img === 0 && m.counts.script === 0 && m.counts.iframe === 1 && iframeOk && m.hasOffline && m.hasCloud && m.hasGithub && external.length === 0 && consoleErrors.length === 0 && pageErrors.length === 0;
    const desktop = vp.w > 1024;
    const prim = v.btns.find((b) => /primary/.test(b.cls));
    const visualOk = Boolean(v.body.fs >= 13 && v.body.fs <= 14 && v.body.lhRatio >= 1.4 && v.body.lhRatio <= 1.5 && /system-ui/.test(v.body.ff) && /PingFang SC/.test(v.body.ff) && /tabular-nums/.test(v.body.fvn) &&
      v.title && v.title.fs === (vp.w <= 420 ? 30 : 48) && v.title.fw === '600' && v.sub && v.sub.fs === 17 &&
      v.heroCols === 1 && v.h2 === (vp.w <= 420 ? 26 : 36) && iframeOk &&
      v.heroGrid && v.heroGrid.pad <= 20 && v.heroGrid.radius <= 10 && v.heroGrid.shadow === 'none' && v.heroGrid.bgi === 'none' && v.heroCopyAlign === 'center' &&
      v.ctaPrimary === 1 && v.ctaGhost === 1 && v.dots === 0 && v.gradientCount === 0 && v.shadowCount === 0 && v.radiusOver === 0 && v.emoji.length === 0 &&
      v.btns.length === 2 && prim && prim.bg === 'rgb(24, 24, 27)' && prim.color === 'rgb(255, 255, 255)' && prim.sh === 'none' && prim.bgi === 'none' && prim.radius <= 10 &&
      v.btns.every((b) => b.radius <= 10 && b.sh === 'none' && b.bgi === 'none' && b.h >= 40) &&
      (!desktop || true) && (desktop || v.targets.every((t) => t.h >= 40)));
    results.push({ id: vp.id, ok, visualOk, overflow: m.overflow, counts: m.counts, ctas: m.ctas, title: m.title, hasOffline: m.hasOffline, hasCloud: m.hasCloud, hasGithub: m.hasGithub, requests: requests.length, externalRequests: external, consoleErrors, pageErrors, visual: m.visual, iframeOk, csp: /default-src 'none'/.test(m.cspMeta) && /connect-src 'none'/.test(m.cspMeta) && /frame-src 'self'/.test(m.cspMeta) });
    cdp.handlers.set('Network.requestWillBeSent', (cdp.handlers.get('Network.requestWillBeSent') || []).filter((f) => f !== onReq));
    cdp.handlers.set('Runtime.consoleAPICalled', (cdp.handlers.get('Runtime.consoleAPICalled') || []).filter((f) => f !== onConsole));
    cdp.handlers.set('Runtime.exceptionThrown', (cdp.handlers.get('Runtime.exceptionThrown') || []).filter((f) => f !== onExc));
  }
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await sleep(80);
  const rm = await evaluate(`(() => { const b = document.querySelector('.btn'); const st = getComputedStyle(b); return { td: st.transitionDuration, an: st.animationName }; })()`);
  await send('Emulation.setEmulatedMedia', { features: [] });
  const rmOk = String(rm.td).split(',').every((x) => parseFloat(x) === 0) && rm.an === 'none';
  add('site-chrome-4-viewports', 'P1', '真实 Chrome：320×640 / 768×1024 / 1024×768 / 1440×900 无横向溢出、img/script=0、1 个同源 /harness?embed=1 iframe（带 title/referrerpolicy 且宽高足够）、双 CTA 可见、GitHub 链接、0 外部请求、0 console/page 错误', results.every((r) => r.ok), { results: results.map((r) => ({ id: r.id, ok: r.ok, overflow: r.overflow, counts: r.counts, iframe: r.visual.iframe, iframeOk: r.iframeOk, ctas: r.ctas, title: r.title, hasOffline: r.hasOffline, hasCloud: r.hasCloud, hasGithub: r.hasGithub, requests: r.requests, externalRequests: r.externalRequests, consoleErrors: r.consoleErrors, pageErrors: r.pageErrors })) });
  add('site-chrome-csp', 'P1', '真实 Chrome 读取 CSP meta：default-src none + connect-src none + frame-src self', results.every((r) => r.csp), { csp: results.map((r) => ({ id: r.id, csp: r.csp })) });
  add('site-visual-v3', 'P1', '落地页视觉 v3 计算样式：body 13px/1.45/system-ui/PingFang SC/tabular-nums、hero 标题 48px（≤420 30px）/600、副标题 17px、h2 36px（≤420 26px）、居中单列 hero、同源实机 iframe 存在、主 CTA 仅 1 个 + ghost 1 个、无装饰圆点、无渐变/无阴影/圆角>10=0/无 emoji、主按钮黑底白字、按钮≥40 与触屏目标≥40、reduced-motion 过渡为 0', results.every((r) => r.visualOk) && rmOk, { reducedMotion: { ...rm, ok: rmOk }, viewports: results.map((r) => ({ id: r.id, ok: r.visualOk, body: r.visual.body, title: r.visual.title, sub: r.visual.sub, heroGrid: r.visual.heroGrid, iframe: r.visual.iframe, ctaPrimary: r.visual.ctaPrimary, ctaGhost: r.visual.ctaGhost, btns: r.visual.btns.map((b) => ({ cls: b.cls, h: b.h, bg: b.bg, color: b.color, radius: b.radius })), gradientCount: r.visual.gradientCount, shadowCount: r.visual.shadowCount, radiusOver: r.visual.radiusOver, emoji: r.visual.emoji, minTargetH: Math.min(...r.visual.targets.map((t) => t.h)), heroCols: r.visual.heroCols, h2: r.visual.h2 })) });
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
