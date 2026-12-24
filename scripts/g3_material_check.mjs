// G3 落地页静态材料校验（T-30B）：
// - 校验 site/index.html 的链接/路径一致性、无外链资源/外链字体/图片/统计、无密钥、无旧名、无夸大词、无未替换占位符；
// - 校验真实数据与 docs/qa/cloud-p1-acceptance.md §9、docs/qa/t28-highlights.md、release/ 指纹一致；
// - 失败退出 1；可重复执行；不联网、不改文件。
// 用法：node scripts/g3_material_check.mjs [--file site/index.html] [--root .]
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const defaultRoot = resolve(here, '..');

function parseArgs(argv) {
  const args = { root: defaultRoot, file: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root') args.root = resolve(argv[++i]);
    else if (argv[i] === '--file') args.file = argv[++i];
  }
  args.file = args.file ? resolve(args.file) : join(args.root, 'site/index.html');
  return args;
}

const EXPECTED = {
  offline: {
    bytes: 699675,
    sha256: '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba',
    short: '39c4d3fc…13ba'
  },
  cloud: {
    bytes: 294813,
    sha256: '2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09',
    short: '2e74c782…ab09'
  },
  site: {
    bytes: 32634,
    sha256: '1aac37d821059f0517754ace6b2dc78c5942d79a89c2c9ae98c53cfda751dc68'
  }
};
const GITHUB_REPO = 'https://github.com/TianWenzzzh/research-harness';
const ALLOWED_EXTERNAL_URLS = new Set([
  GITHUB_REPO,
  'https://github.com/TianWenzzzh/research-harness/blob/main/design/g3-demo-script.md',
  'https://github.com/TianWenzzzh/research-harness/blob/main/design/g3-post-draft.md',
  'https://github.com/TianWenzzzh/research-harness/blob/main/design/g3-screenshot-list.md'
]);
const RAW_FACTS = [
  '6 证据卡',
  '6+6 建议/备注',
  '0 未知引用',
  '3 条阻断项',
  '13,055ms',
  '1,486+1,497 tokens',
  '47,344 字符导出',
  '320 1,170px',
  '1024 两栏',
  '离线 925,779 B',
  '云端 294,813 B'
];

function stripTags(html) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const root = args.root;
  const filePath = args.file;
  const checks = [];
  const add = (id, ok, detail) => {
    checks.push({ id, ok: Boolean(ok), detail: detail === undefined ? null : detail });
  };

  if (!existsSync(filePath)) {
    console.log(JSON.stringify({ ok: false, file: filePath, error: 'site/index.html 不存在', checks: [] }, null, 2));
    process.exit(1);
  }
  const html = readFileSync(filePath, 'utf8');
  const bytes = Buffer.byteLength(html, 'utf8');
  const text = stripTags(html);
  const styleBlocks = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const bodyWithoutStyle = html.replace(/<style[\s\S]*?<\/style>/gi, '');
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const duplicateIds = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]).filter((id, i, arr) => arr.indexOf(id) !== i);

  // 1) 文档基础与 CSP
  const csp = (html.match(/<meta[^>]+http-equiv="Content-Security-Policy"[^>]+content="([^"]+)"/i) || [])[1] || '';
  const cspNeed = ["default-src 'none'", "style-src 'unsafe-inline'", "script-src 'none'", "img-src data:", "font-src 'none'", "connect-src 'none'", "frame-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"];
  const cspMissing = cspNeed.filter((rule) => !csp.includes(rule));
  add('doctype-lang-title', /^<!DOCTYPE html>/i.test(html.trimStart()) && /<html[^>]+lang="zh-CN"/i.test(html) && /<title>[^<]*Study Agent[^<]*<\/title>/i.test(html));
  add('viewport-meta', /<meta[^>]+name="viewport"[^>]+width=device-width/.test(html));
  add('csp-strong', cspMissing.length === 0 && !/unsafe-eval|\*/.test(csp), { csp, missing: cspMissing });
  add('single-h1', (html.match(/<h1\b/gi) || []).length === 1, (html.match(/<h1\b/gi) || []).length);
  add('lang-and-skip-link', /<a[^>]+class="skip"[^>]+href="#main"/.test(html) && ids.has('main') && ids.has('top'));

  // 2) 无脚本 / 无外链资源 / 无图片 / 无假图
  const forbiddenTags = [
    ['script', /<script\b/i], ['img', /<img\b/i], ['picture', /<picture\b/i],
    ['object', /<object\b/i], ['embed', /<embed\b/i], ['video', /<video\b/i], ['audio', /<audio\b/i],
    ['source', /<source\b/i], ['external-stylesheet', /<link[^>]+rel=["']stylesheet["']/i],
    ['base64-image', /data:image\//i], ['css-url', /url\s*\(/i], ['css-import', /@import\b/i],
    ['local-file-path', /\bd:\//i], ['file-url', /file:\/\//i], ['inline-handler', /\son[a-z]+\s*=/i]
  ];
  const foundTags = forbiddenTags.filter(([, re]) => re.test(bodyWithoutStyle) || (re.source.includes('url') && re.test(styleBlocks)) || (re.source.includes('import') && re.test(styleBlocks))).map(([name]) => name);
  const iframeTags = [...html.matchAll(/<iframe\b[^>]*>/gi)].map((m) => m[0]);
  const iframeOk = iframeTags.length === 1 && /\bsrc="\/harness\?embed=1"/.test(iframeTags[0]) && /\btitle="[^"]{8,}"/.test(iframeTags[0]) && /\breferrerpolicy="no-referrer"/.test(iframeTags[0]);
  add('no-script-image-video-external-resources', foundTags.length === 0 && iframeOk, { foundTags, iframeCount: iframeTags.length, iframeOk });

  // 3) 链接/路径一致
  const anchorTags = [...html.matchAll(/<a\b[^>]*>/gi)].map((m) => m[0]);
  const hrefs = anchorTags.map((tag) => (tag.match(/\bhref="([^"]*)"/) || [])[1]).filter((v) => v !== undefined);
  const linkHrefs = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).map((tag) => (tag.match(/\bhref="([^"]*)"/) || [])[1]).filter(Boolean);
  const badHrefs = [];
  const externalAnchors = [];
  for (const tag of anchorTags) {
    const href = (tag.match(/\bhref="([^"]*)"/) || [])[1];
    if (!href) continue;
    if (href.startsWith('#')) {
      const target = href.slice(1);
      if (!target || !ids.has(target)) badHrefs.push({ href, reason: 'missing-anchor-target' });
    } else if (href === '/study-agent.html') {
      if (!existsSync(join(root, 'release/study-agent.html'))) badHrefs.push({ href, reason: 'missing-offline-release' });
    } else if (href === '/cloud') {
      if (!existsSync(join(root, 'release/study-agent-cloud.html'))) badHrefs.push({ href, reason: 'missing-cloud-release' });
    } else if (href === '/harness' || href === '/study-agent-harness.html') {
      if (!existsSync(join(root, 'release/study-agent-harness.html'))) badHrefs.push({ href, reason: 'missing-harness-release' });
    } else if (ALLOWED_EXTERNAL_URLS.has(href)) {
      const rel = (tag.match(/\brel="([^"]*)"/) || [])[1] || '';
      const target = (tag.match(/\btarget="([^"]*)"/) || [])[1] || '';
      const aria = (tag.match(/\baria-label="([^"]*)"/) || [])[1] || '';
      if (!target.includes('_blank') || !rel.includes('noopener') || !rel.includes('noreferrer') || !aria.includes('外部链接')) {
        badHrefs.push({ href, reason: 'external-anchor-rel-target-aria' });
      }
      externalAnchors.push(tag);
    } else {
      badHrefs.push({ href, reason: 'not-allowed-href' });
    }
  }
  const otherLinkHrefs = linkHrefs.filter((h) => h !== 'data:,');
  if (otherLinkHrefs.length > 0) badHrefs.push(...otherLinkHrefs.map((href) => ({ href, reason: 'non-icon-link' })));
  add('links-and-paths-consistent', badHrefs.length === 0 && duplicateIds.length === 0, { badHrefs, duplicateIds });
  add('required-ctas-present', hrefs.includes('/study-agent.html') && hrefs.includes('/cloud') && hrefs.includes(GITHUB_REPO), { counts: { offline: hrefs.filter((h) => h === '/study-agent.html').length, cloud: hrefs.filter((h) => h === '/cloud').length, github: hrefs.filter((h) => h === GITHUB_REPO).length } });
  const allHttp = [...html.matchAll(/https?:\/\/[^\s"'<>`)]*/g)].map((m) => m[0]);
  const badHttp = allHttp.filter((u) => !ALLOWED_EXTERNAL_URLS.has(u));
  add('only-allowed-external-urls', badHttp.length === 0 && allHttp.length > 0, { externalUrls: [...new Set(allHttp)], bad: badHttp });
  add('nav-and-sections', ['highlights', 'real-data', 'boundary', 'privacy', 'submission'].every((id) => ids.has(id)), ['highlights', 'real-data', 'boundary', 'privacy', 'submission'].filter((id) => !ids.has(id)));

  // 4) 旧名 / 夸大 / 未验证口径
  const oldNameHits = (html.match(/研枢|对证/g) || []);
  add('no-old-product-name', oldNameHits.length === 0, oldNameHits);
  const exaggerations = ['首创', '第一', '唯一', '世界顶尖', '顶尖', '全面领先', '领先', '保证', '包过', '查重', '100%', '全自动', '万能', '完美', '绝对', '最强', '极致', '颠覆', '革命性', '秒懂', '秒通', '一键生成', '任意问题都能跑', '通用准确率', '准确率提升', '效率提升', '无障碍合规', '全部通过', '已通过 G1', 'G1 已签核', 'G1 已通过', '通过 L3', '通过 L4', 'L3 已做', 'L4 已做', '已通过用户测试'];
  const exaggerationHits = exaggerations.filter((word) => text.includes(word));
  add('no-exaggeration-or-unverified-claims', exaggerationHits.length === 0, exaggerationHits);

  // 5) 占位符：仅允许明确标注“待负责人”的视频 / Session ID 字段
  const lineList = html.split(/\r?\n/);
  const placeholderHits = [];
  const placeholderRe = /TODO|TBD|FIXME|lorem ipsum|\{\{[^}]+\}\}|待补充|待补|待定|占位|placeholder|xxx/gi;
  for (let i = 0; i < lineList.length; i += 1) {
    const line = lineList[i];
    for (const m of line.matchAll(placeholderRe)) {
      const allowed = line.includes('待负责人') && (line.includes('视频') || line.includes('Session ID'));
      if (!allowed) placeholderHits.push({ line: i + 1, token: m[0], text: line.trim().slice(0, 120) });
    }
  }
  const ownerHits = [];
  for (let i = 0; i < lineList.length; i += 1) {
    const line = lineList[i];
    if (line.includes('待负责人')) {
      const allowed = line.includes('视频') || line.includes('Session ID');
      if (!allowed) ownerHits.push({ line: i + 1, text: line.trim().slice(0, 120) });
    }
  }
  add('placeholders-only-owner-video-session', placeholderHits.length === 0 && ownerHits.length === 0, { placeholderHits, ownerHits });

  // 6) 密钥 / 隐私材料
  const secretChecks = [
    ['model-key-pattern', /sk-[A-Za-z0-9_-]{8,}/],
    ['bearer-token', /Bearer\s+[A-Za-z0-9._-]{20,}/],
    ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
    ['env-key-assignment', /(?:secret[_-]?key|access[_-]?token|api[_-]?key|password)\s*[:=]\s*\S+/i],
    ['phone-number', /(?<![\d.,])1[3-9]\d{9}(?![\d.,])/],
    ['session-marker', /\.T\(20\d{2}\/\d{1,2}\/\d{1,2} /],
    ['no-trace', /no_trace_[a-z0-9]{8,}/i]
  ];
  const secretHits = secretChecks.filter(([, re]) => re.test(html)).map(([name]) => name);
  add('no-secrets-or-private-materials', secretHits.length === 0, secretHits);

  // 7) 页面内容必备：真实数据原始口径 + 三分层（亮点/边界/隐私/视频材料）
  const rawMatch = (html.match(/<p class="raw-facts">([\s\S]*?)<\/p>/) || [])[1] || '';
  const missingRaw = RAW_FACTS.filter((token) => !rawMatch.includes(token));
  const missingText = RAW_FACTS.filter((token) => !text.includes(token));
  add('raw-data-facts-present', missingRaw.length === 0 && missingText.length === 0, { missingRaw, missingText });
  const requiredText = [
    'Study Agent · 科研协作 Harness', '可核验、可复算、人工拍板的科研协作工作台',
    '打开离线演示（无需联网/Key）', '打开云端增强（真实检索+模型建议）',
    '证据门控', '审稿对抗 + 人工闸门', '离线可复现 + 云端增强双轨',
    '真实运行与实测数据（2026-12-20）', 'DeepSeek deepseek-flash', '6 张证据卡', '13,055ms', '1,486 + 1,497 tokens',
    '47,344 字符', '47,105 字符', '320 首动作 1,170px', '1024 两栏 + 决定整行',
    '边界与验证分级', 'L0–L2', '未做 L3/L4', '1 位用户自由反馈', '0/0', 'G1 Gate 未签核', '结构化 5 秒 / 60 秒 / T0–T1',
    '隐私与数据去向', '不写入公开仓库', '模型 Key 仅保存在服务端', 'HttpOnly Cookie', 'sa_anon', '不会写入公开仓库',
    '模型建议，非证据', '人工覆盖，不算系统通过',
    '3 分钟演示视频（占位：待负责人录制/上传）', 'GitHub', '视频与提交材料',
    'L3 独立实现重跑', 'L4 外部专家复核'
  ];
  const missingRequired = requiredText.filter((s) => !text.includes(s));
  add('required-copy-and-boundaries', missingRequired.length === 0, missingRequired);
  add('hero-spec-copy-verbatim', text.includes('科研协作 Harness · 离线 + 云端双轨') && text.includes('Study Agent · 科研协作 Harness') && text.includes('可核验、可复算、人工拍板的科研协作工作台') && text.includes('打开离线演示（无需联网/Key）') && text.includes('打开云端增强（真实检索+模型建议）') && text.includes('离线版 925,779 B · 0 外部请求；云端真实检索与 DeepSeek 实测见下方「真实数据」（2026-12-20）。G1 Gate 未签核，非真人测试。'));
  add('three-highlights', text.includes('证据门控') && text.includes('审稿对抗 + 人工闸门') && text.includes('离线可复现 + 云端增强双轨') && text.includes('引用必须命中真实检索到的证据卡') && text.includes('阻断项未处理不得定稿') && text.includes('离线单文件 925,779 B'));
  add('boundaries-and-validation', text.includes('未做 L3/L4') && text.includes('G1 Gate 未签核') && text.includes('0/0') && text.includes('1 位用户自由反馈') && text.includes('L0–L2：确定性校验 + 同环境回放（已做）'));

  // 8) 真实数据与 QA 记录 / release 指纹一致（防写死/防漂移）
  const acceptancePath = join(root, 'docs/qa/cloud-p1-acceptance.md');
  const t28Path = join(root, 'docs/qa/t28-highlights.md');
  const acceptance = existsSync(acceptancePath) ? readFileSync(acceptancePath, 'utf8') : '';
  const t28 = existsSync(t28Path) ? readFileSync(t28Path, 'utf8') : '';
  const docTokensAcceptance = [
    '6 张证据卡', 'suggestedClaims=6', 'reviewNotes=6', 'rejected=0', 'citations.unknown=0', '3 条 blocker',
    '13,055ms', 'prompt 1,486 / completion 1,497', '47,344 字符', '699,675 B', '336,655 B', '27361e6d', '39c4d3fc',
    'How does sleep duration relate to academic performance in university students?'
  ];
  const missingAcceptance = docTokensAcceptance.filter((t) => !acceptance.includes(t));
  add('qa-acceptance-source-consistent', acceptance.length > 0 && missingAcceptance.length === 0, { file: 'docs/qa/cloud-p1-acceptance.md', missing: missingAcceptance });
  const t28Tokens = ['1,169.98', '1024', '两栏', '229.56'];
  const missingT28 = t28Tokens.filter((t) => !t28.includes(t));
  add('qa-t28-responsive-source-consistent', t28.length > 0 && missingT28.length === 0, { file: 'docs/qa/t28-highlights.md', missing: missingT28 });
  add('page-cites-sources', html.includes('docs/qa/cloud-p1-acceptance.md') && html.includes('docs/qa/t28-highlights.md') && html.includes('1,170px') && html.includes('229.56'));

  const releaseChecks = {};
  for (const [name, expected, rel] of [['offline', EXPECTED.offline, 'release/study-agent.html'], ['cloud', EXPECTED.cloud, 'release/study-agent-cloud.html']]) {
    const abs = join(root, rel);
    if (!existsSync(abs)) { releaseChecks[name] = { exists: false }; continue; }
    const buf = readFileSync(abs);
    const info = { exists: true, bytes: buf.length, sha256: sha256(buf) };
    info.expectedOk = info.bytes === expected.bytes && info.sha256 === expected.sha256;
    info.inPage = html.includes(expected.short) && html.includes(String(expected.bytes).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
    releaseChecks[name] = info;
  }
  const siteAbs = join(root, 'site/index.html');
  const siteBuf = existsSync(siteAbs) ? readFileSync(siteAbs) : null;
  const siteCheck = siteBuf
    ? { exists: true, bytes: siteBuf.length, sha256: sha256(siteBuf), expectedOk: siteBuf.length === EXPECTED.site.bytes && sha256(siteBuf) === EXPECTED.site.sha256 }
    : { exists: false, expectedOk: false };
  add('release-fingerprints-unchanged-and-in-page', Object.values(releaseChecks).every((r) => r.exists && r.expectedOk && r.inPage) && siteCheck.expectedOk, { ...releaseChecks, site: siteCheck });

  // 9) 响应式静态结构与可访问性
  const cssOk = /@media\s*\(max-width:\s*1023px\)/.test(styleBlocks) && /@media\s*\(max-width:\s*767px\)/.test(styleBlocks) && /@media\s*\(max-width:\s*420px\)/.test(styleBlocks) && /overflow-wrap:\s*anywhere/.test(styleBlocks) && /min-width:\s*0/.test(styleBlocks) && /focus-visible/.test(styleBlocks);
  add('responsive-a11y-static', cssOk, { media1023: /@media\s*\(max-width:\s*1023px\)/.test(styleBlocks), media767: /@media\s*\(max-width:\s*767px\)/.test(styleBlocks), media420: /@media\s*\(max-width:\s*420px\)/.test(styleBlocks) });
  add('no-d-screenshot-paths', !/\bd:\//i.test(html) && !/file:\/\//i.test(html) && !/screenshots-local/i.test(html));

  const failed = checks.filter((c) => !c.ok);
  const report = {
    ok: failed.length === 0,
    file: relative(root, filePath).split('\\').join('/'),
    bytes,
    sha256: sha256(Buffer.from(html, 'utf8')),
    total: checks.length,
    passed: checks.length - failed.length,
    failed: failed.length,
    checks
  };
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}

main();
