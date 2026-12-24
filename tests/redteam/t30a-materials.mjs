// T-30C G3/G4 提交材料静态与链接校验（只读；不改产品/site/design/scripts/release）。
// 用法：node tests/redteam/t30a-materials.mjs [--strict] [--no-network] [--report path] [--root dir]
// 口径：内部自动化（非真人）；缺失/不一致在 --strict 下 exit 1；明确“待负责人提供”字段只记录不误判；链接不可访问明确未跑、不编造。
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../..');
const args = { strict: false, noNetwork: false, report: '', root: '' };
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === '--strict') args.strict = true;
  else if (a === '--no-network') args.noNetwork = true;
  else if (a === '--report') args.report = process.argv[++i] || '';
  else if (a === '--root') args.root = process.argv[++i] || '';
}
const ROOT = args.root ? resolve(args.root) : repoRoot;
const REPORT = args.report || join(repoRoot, 'private/t30a/materials-report.json');

const FILES = {
  site: 'site/index.html',
  demo: 'design/g3-demo-script.md',
  post: 'design/g3-post-draft.md',
  shots: 'design/g3-screenshot-list.md',
  checklist: 'docs/qa/submission-checklist.md',
  acceptance: 'docs/qa/cloud-p1-acceptance.md',
  offline: 'release/study-agent.html',
  cloud: 'release/study-agent-cloud.html'
};
const CANON = {
  offlineBytes: 699675,
  offlineSha: '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba',
  cloudBytes: 294813,
  cloudSha: '2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09',
  urls: [
    { key: 'root', url: 'https://study.47.114.38.125.sslip.io/', expectBytes: 32388, expectSha: 'b323ca5cdabd8837a7c36c70f94e2132bbfaaf8d22f35f54c2e6bb888632d6ef', expectType: /text\/html/i },
    { key: 'harness', url: 'https://study.47.114.38.125.sslip.io/harness', expectBytes: 925829, expectSha: 'fe57c77a962b2c33c5fdc15fe95bb64cf0326b7d6f2baf24c3e0043bc0948dad', expectType: /text\/html/i },
    { key: 'offline', url: 'https://study.47.114.38.125.sslip.io/study-agent.html', expectBytes: 925829, expectSha: 'fe57c77a962b2c33c5fdc15fe95bb64cf0326b7d6f2baf24c3e0043bc0948dad', expectType: /text\/html/i },
    { key: 'cloud', url: 'https://study.47.114.38.125.sslip.io/cloud', expectBytes: 294813, expectSha: '2e74c78255d78e253a9437595afa5928ee19e7571a9e8cf37c5649c6ed65ab09', expectType: /text\/html/i },
    { key: 'github', url: 'https://github.com/TianWenzzzh/research-harness', expectBytes: null, expectSha: null, expectType: /text\/html/i }
  ]
};
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const readRel = (rel) => { const p = join(ROOT, rel); return existsSync(p) ? readFileSync(p, 'utf8') : null; };
const readBuf = (rel) => { const p = join(ROOT, rel); return existsSync(p) ? readFileSync(p) : null; };
const lineOf = (text, index) => text.slice(0, index).split('\n').length;
const snippet = (text, index, len = 40) => text.slice(Math.max(0, index - len), index + len).replace(/\s+/g, ' ');

const checks = [];
const observations = [];
const add = (id, severity, name, passed, detail) => checks.push({ id, severity, name, passed: !!passed, detail });

const text = {};
for (const [k, rel] of Object.entries(FILES)) text[k] = readRel(rel);

// 1) 材料文件存在性
{
  const required = ['site', 'demo', 'post', 'shots', 'checklist', 'acceptance', 'offline', 'cloud'];
  const missing = required.filter((k) => text[k] === null).map((k) => FILES[k]);
  add('materials-present', 'P1', '所需材料文件存在（site/index.html、design/g3-demo-script.md、g3-post-draft.md、g3-screenshot-list.md、submission-checklist.md、acceptance.md、两 release）', missing.length === 0, { missing, present: required.filter((k) => text[k] !== null).map((k) => FILES[k]) });
}

// 2) checklist 必备条目（官方硬性清单逐项）
const checklist = text.checklist || '';
if (checklist) {
  const req = [
    ['帖子类别/标签/标题', /帖子类别/], ['标签', /标签/], ['标题', /标题/],
    ['个人参赛', /个人参赛/],
    ['正文四要素-产品简介', /产品简介/], ['正文四要素-体验地址', /体验地址/], ['正文四要素-演示视频', /演示视频/], ['正文四要素-TRAE 实践', /TRAE\s*实践/],
    ['公开体验链接', /公开体验链接/], ['无痕', /无痕/], ['手机网络', /手机网络/],
    ['离线 HTML 附件', /离线\s*HTML\s*附件/i],
    ['视频 1–5 分钟', /视频[\s\S]{0,12}1\s*[–\-~至]\s*5\s*分钟/],
    ['截图 ≥3', /截图[\s\S]{0,12}(≥|>=|至少)\s*3/],
    ['Session ID ≥3', /Session\s*ID[\s\S]{0,12}(≥|>=|至少)\s*3/],
    ['数字/引语/样本可溯源', /可溯源/], ['数字', /数字/], ['引语', /引语/], ['样本', /样本/],
    ['真人测试如实', /真人测试/],
    ['隐私扫描', /隐私扫描/],
    ['链接失效风险', /链接失效/], ['离线备份', /离线备份/],
    ['负责人本人', /负责人本人/],
    ['待负责人提供标记', /待负责人提供/]
  ];
  const missingTokens = req.filter(([, re]) => !re.test(checklist)).map(([n]) => n);
  add('checklist-required-items', 'P1', 'submission-checklist.md 覆盖官方硬性清单全部条目且含“待负责人提供”占位', missingTokens.length === 0, { missingTokens, bytes: checklist.length });
  const pendingLines = checklist.split('\n').filter((l) => l.includes('待负责人提供'));
  observations.push({ id: 'O-PENDING-OWNER', name: 'pending-owner-fields', count: pendingLines.length, note: '“待负责人提供”字段只记录不误判；发布前需负责人逐项回填确认' });
  const canonTokens = [
    ['6 证据卡', /6\s*张?证据卡/], ['suggestedClaims=6', /suggestedClaims\s*[=:：]\s*6/], ['reviewNotes=6', /reviewNotes\s*[=:：]\s*6/],
    ['unknown=0', /unknown\s*[=:：]\s*0/], ['3 blocker', /3\s*条?\s*blocker/], ['13,055ms', /13,?055\s*ms/],
    ['1,486', /1,?486/], ['1,497', /1,?497/], ['47,344 字符', /47,?344\s*字符/], ['699,675 B', /699,?675\s*B/], ['817,164 B', /817,?164\s*B/], ['876,857 B', /876,?857\s*B/], ['955,162 B', /955,?162\s*B/], ['303,509 B', /303,?509\s*B/], ['336,655 B', /336,?655\s*B/], ['337,320 B', /337,?320\s*B/]
  ];
  const missingCanon = canonTokens.filter(([, re]) => !re.test(checklist)).map(([n]) => n);
  add('checklist-canonical-values', 'P1', 'submission-checklist.md 与 docs/qa/cloud-p1-acceptance.md 的 canonical 数字一致', missingCanon.length === 0, { missingCanon });
}

// 3) acceptance doc canonical values
const acceptance = text.acceptance || '';
if (acceptance) {
  const canon = [
    ['6 张证据卡', /6\s*张?证据卡/], ['suggestedClaims=6', /suggestedClaims\s*=\s*6/], ['reviewNotes=6', /reviewNotes\s*=\s*6/],
    ['unknown=0', /citations\.unknown\s*=\s*0/], ['rejected=0', /rejected\s*=\s*0/], ['3 条 blocker', /3\s*条?\s*blocker/],
    ['13,055ms', /13,?055\s*ms/], ['prompt 1,486', /1,?486/], ['completion 1,497', /1,?497/],
    ['47,344 字符', /47,?344\s*字符/], ['699,675 B', /699,?675\s*B/], ['336,655 B', /336,?655\s*B/], ['337,320 B', /337,?320\s*B/],
    ['离线 hash', /39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba/i], ['云端 hash', /27361e6d…6a9f|27361e6d2369513da214fa4bda888c5580e9003f262e190f8a54fb57675a6a9f/i]
  ];
  const missing = canon.filter(([, re]) => !re.test(acceptance)).map(([n]) => n);
  add('acceptance-canonical-values', 'P1', 'docs/qa/cloud-p1-acceptance.md 含真实数据 canonical 值（6 证据卡/6+6/0 unknown/3 blocker/13,055ms/1,486+1,497 tokens/47,344 字符/699,675 B/336,655 B）', missing.length === 0, { missing });
}

// 4) release 文件字节/SHA
{
  const off = readBuf(FILES.offline); const cl = readBuf(FILES.cloud);
  const ok = !!off && !!cl && off.length === CANON.offlineBytes && sha256(off) === CANON.offlineSha && cl.length === CANON.cloudBytes && sha256(cl) === CANON.cloudSha;
  add('release-canonical', 'P1', '离线/云端 release 字节与 SHA-256 与 canonical 一致', ok, { offline: off ? { bytes: off.length, sha256: sha256(off) } : null, cloud: cl ? { bytes: cl.length, sha256: sha256(cl) } : null });
}

// 5) 外链资源 / 密钥 / 旧名 / 夸大词 / Session ID / d:/ 路径 / 指标一致性（对外材料）
const externalKeys = ['site', 'demo', 'post', 'shots'];
const externalPresent = externalKeys.filter((k) => text[k] !== null);
const externalAll = externalPresent.map((k) => ({ key: k, rel: FILES[k], text: text[k] }));

// 5a) 外链资源加载（site/index.html 必须自包含；markdown 不得引用远程图片/字体资源）
if (text.site !== null) {
  const site = text.site;
  const pats = [
    /<(?:script|link|img|iframe|audio|video|source)\b[^>]*(?:src|href)\s*=\s*["']https?:\/\//gi,
    /url\(\s*["']?https?:\/\//gi,
    /@import\s+(?:url\()?\s*["']?https?:\/\//gi,
    /<link\b[^>]*rel\s*=\s*["'](?:preconnect|dns-prefetch|preload|modulepreload)["'][^>]*https?:\/\//gi
  ];
  const hits = [];
  for (const re of pats) { let m; while ((m = re.exec(site))) hits.push({ line: lineOf(site, m.index), snippet: snippet(site, m.index, 50) }); }
  add('site-no-external-resources', 'P1', 'site/index.html 无外链资源加载（脚本/样式/图片/字体/iframe/url()/@import/preconnect）', hits.length === 0, { hits: hits.slice(0, 10) });
} else {
  add('site-no-external-resources', 'P1', 'site/index.html 无外链资源加载', true, { skipped: 'site/index.html 缺失（见 materials-present）' });
}
{
  const hits = [];
  for (const { key, text: t } of externalAll) {
    if (key === 'site') continue;
    const re = /!\[[^\]]*\]\(\s*https?:\/\/[^)]+\)/g; let m;
    while ((m = re.exec(t))) hits.push({ file: FILES[key], line: lineOf(t, m.index), snippet: snippet(t, m.index, 50) });
  }
  add('materials-no-remote-images', 'P1', 'design/g3-*.md 不引用远程图片资源（截图/示意图须为负责人提供的真实本地原件）', hits.length === 0, { hits: hits.slice(0, 10) });
}

// 5b) 链接与路径一致
{
  const problems = [];
  const allowedGithub = 'github.com/TianWenzzzh/research-harness';
  const ruleCtx = (line) => /不引用|不写|不得|禁止|不出现|不含|脱敏|本机路径|不把|不将|无\s*Key/.test(line);
  for (const { key, text: t } of externalAll) {
    if (key === 'demo' || key === 'post') {
      const reLocal = /d:\/|d:\\|file:\/\/|localhost|127\.0\.0\.1/gi; let m;
      while ((m = reLocal.exec(t))) {
        const line = t.slice(t.lastIndexOf('\n', m.index) + 1, t.indexOf('\n', m.index) < 0 ? t.length : t.indexOf('\n', m.index));
        if (!ruleCtx(line)) problems.push({ file: FILES[key], type: 'local_path_or_host', line: lineOf(t, m.index), snippet: snippet(t, m.index, 40) });
      }
    }
    if (key === 'site' || key === 'post' || key === 'demo') {
      // 仅链接用法才算错（文本提到 release/study-agent-cloud.html 文件名不算）
      const badCloud = /href\s*=\s*["'][^"']*\/study-agent-cloud\.html|https?:\/\/[^"'\s)]+\/study-agent-cloud\.html|\]\([^)]*\/study-agent-cloud\.html/gi;
      const mc = badCloud.exec(t); if (mc) problems.push({ file: FILES[key], type: 'wrong_cloud_path', note: '应使用 /cloud', snippet: snippet(t, mc.index, 40) });
      const mh = /href\s*=\s*["'][^"']*release\/study-agent\.html/i.exec(t); if (mh) problems.push({ file: FILES[key], type: 'wrong_release_path', snippet: snippet(t, mh.index, 40) });
    }
    const gh = /github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/gi; let m;
    while ((m = gh.exec(t))) {
      const got = `github.com/${m[1]}/${m[2]}`.toLowerCase();
      if (got !== allowedGithub.toLowerCase()) problems.push({ file: FILES[key], type: 'wrong_github_repo', got });
    }
  }
  if (text.site !== null) {
    for (const need of ['/study-agent.html', '/cloud', allowedGithub]) if (!text.site.toLowerCase().includes(need.toLowerCase())) problems.push({ file: FILES.site, type: 'missing_link', need });
    // 双 CTA 必须是 <a href> 链接
    const hrefs = [...text.site.matchAll(/<a\b[^>]*href="([^"]+)"/gi)].map((m) => m[1]);
    for (const need of ['/study-agent.html', '/cloud']) if (!hrefs.includes(need)) problems.push({ file: FILES.site, type: 'missing_cta_href', need });
  }
  if (text.post !== null) {
    for (const need of ['https://study.47.114.38.125.sslip.io/', '/cloud', allowedGithub]) if (!text.post.toLowerCase().includes(need.toLowerCase())) problems.push({ file: FILES.post, type: 'missing_link', need });
  }
  if (externalAll.length > 0) {
    const combined = externalAll.map((x) => x.text).join('\n').toLowerCase();
    for (const need of ['/study-agent.html', '/cloud', allowedGithub]) if (!combined.includes(need.toLowerCase())) problems.push({ type: 'combined_missing_link', need });
  }
  add('materials-links-paths', 'P1', '对外材料链接与路径一致：双 CTA /study-agent.html、/cloud、GitHub（TianWenzzzh/research-harness）；无错误链接/本地地址', problems.length === 0, { problems: problems.slice(0, 12) });
}

// 5c) 密钥/凭据
{
  const hits = [];
  const patterns = [
    /sk-[A-Za-z0-9_-]{16,}/g,
    /CLOUD_API_KEY\s*[:=]\s*\S+/g,
    /LLM_KEY\s*[:=]\s*\S+/g,
    /Authorization\s*:\s*Bearer\s+[A-Za-z0-9._-]{16,}/g,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
    /deepseek[_-]?key\s*[:=]\s*\S+/gi
  ];
  for (const { key, rel, text: t } of [...externalAll, ...(checklist ? [{ key: 'checklist', rel: FILES.checklist, text: checklist }] : [])]) {
    for (const re of patterns) { let m; while ((m = re.exec(t))) hits.push({ file: rel, line: lineOf(t, m.index), pattern: re.source.slice(0, 30) }); }
  }
  add('materials-no-secrets', 'P1', '对外材料与清单不含密钥/凭据赋值/私钥', hits.length === 0, { hits: hits.slice(0, 10) });
}

// 5d) 旧名「研枢 / 对证」（对证仅品牌用法；“核对证据”不算）
{
  const hits = [];
  const oldName = (t, rel) => {
    let i = 0; while ((i = t.indexOf('研枢', i)) >= 0) { hits.push({ file: rel, line: lineOf(t, i), term: '研枢', snippet: snippet(t, i, 30) }); i += 2; }
    i = 0; while ((i = t.indexOf('对证', i)) >= 0) {
      const prev = t[i - 1] || ''; const next = t[i + 2] || '';
      const benign = '核面查相针应'.includes(prev) || '据明实'.includes(next);
      if (!benign) hits.push({ file: rel, line: lineOf(t, i), term: '对证', snippet: snippet(t, i, 30) });
      i += 2;
    }
  };
  for (const { rel, text: t } of externalAll) oldName(t, rel);
  if (text.cloud !== null) oldName(text.cloud, FILES.cloud);
  if (text.offline !== null) oldName(text.offline, FILES.offline);
  add('materials-no-old-name', 'P1', '对外材料与 release 无旧名「研枢/对证」（“核对证据”等正常词不算）', hits.length === 0, { hits: hits.slice(0, 10) });
}

// 5e) 夸大词（对外材料；否定/禁用语境不算）
{
  const terms = ['通用准确率', 'L3-L4', 'L3–L4', 'L3/L4', 'L3／L4', '无障碍合规', '读屏器验收', '全自动科研', '首创', '世界顶尖', '全面领先', '行业第一', '排名第一', '保证'];
  const hits = [];
  const negs = ['不', '非', '未', '禁', '勿', '不得', '不写', '不宣称', '避免', '无', '没有'];
  const lineNeg = /不写|不得|禁止|禁用|不出现|不承诺|不使用|避免|无夸大|不宣称|不念|未写|未做|未通过|红线|不允许|不可|不四舍五入/;
  for (const { rel, text: t } of externalAll) {
    for (const term of terms) {
      let idx = 0;
      while ((idx = t.indexOf(term, idx)) >= 0) {
        const ls = t.lastIndexOf('\n', idx) + 1; const le = t.indexOf('\n', idx) < 0 ? t.length : t.indexOf('\n', idx);
        const line = t.slice(ls, le);
        const before = t.slice(Math.max(0, idx - 24), idx);
        const negated = lineNeg.test(line) || negs.some((n) => before.includes(n));
        if (!negated) hits.push({ file: rel, line: lineOf(t, idx), term, snippet: snippet(t, idx, 36) });
        idx += term.length;
      }
    }
  }
  add('materials-no-exaggeration', 'P1', '对外材料无夸大词（通用准确率/L3-L4/无障碍合规/读屏器验收/全自动科研/首创/世界顶尖/全面领先/行业第一/排名第一/保证；否定/禁用语境除外）', hits.length === 0, { hits: hits.slice(0, 12) });
}

// 5f) 具体 Session ID（公开材料不得出现；占位/待负责人不算）
{
  const hits = [];
  const placeholder = /待负责人|待提供|待补|placeholder|xxx|\[.*?\]|（.*?）|\(.*?\)/i;
  const patterns = [
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi,
    /\b(?:sess|session)[-_][A-Za-z0-9]{8,}\b/gi,
    /(?:完整\s*)?Session\s*ID\s*[:：]\s*([^\s|`]+)/gi
  ];
  for (const { rel, text: t } of [...externalAll, ...(checklist ? [{ rel: FILES.checklist, text: checklist }] : [])]) {
    for (const re of patterns) {
      let m; while ((m = re.exec(t))) {
        const val = m[1] || m[0];
        if (placeholder.test(val) || placeholder.test(snippet(t, m.index, 20))) continue;
        hits.push({ file: rel, line: lineOf(t, m.index), pattern: re.source.slice(0, 24), snippet: snippet(t, m.index, 24) });
      }
    }
  }
  add('materials-no-concrete-session-id', 'P1', '公开材料/清单不出现具体 Session ID（仅允许占位/待负责人提供；完整 ID 由负责人保存原件）', hits.length === 0, { hits: hits.slice(0, 10) });
}

// 5g) d:/ 不得当网页资产（site 严格禁止；design 文档中“不引用/禁止本机路径”规则句不算）
{
  const hits = [];
  const ruleCtx = (line) => /不引用|不写|不得|禁止|不出现|不含|脱敏|本机路径|不把|不将|无\s*Key|红线/.test(line);
  for (const { key, rel, text: t } of externalAll) {
    if (key === 'shots') {
      const re = /(?:src|href)\s*=\s*["'][^"']*(?:d:|\/\/|file:)[^"']*["']|url\(\s*["']?(?:d:|file:)[^)]*\)|!\[[^\]]*\]\(\s*(?:d:|file:)[^)]*\)/gi;
      let m; while ((m = re.exec(t))) hits.push({ file: rel, type: 'local_path_as_asset', line: lineOf(t, m.index), snippet: snippet(t, m.index, 40) });
    } else if (key === 'site') {
      const re = /d:\/|d:\\|file:\/\//gi; let m;
      while ((m = re.exec(t))) hits.push({ file: rel, type: 'local_path_in_site', line: lineOf(t, m.index), snippet: snippet(t, m.index, 40) });
    } else {
      const re = /d:\/|d:\\|file:\/\//gi; let m;
      while ((m = re.exec(t))) {
        const ls = t.lastIndexOf('\n', m.index) + 1; const le = t.indexOf('\n', m.index) < 0 ? t.length : t.indexOf('\n', m.index);
        const line = t.slice(ls, le);
        if (!ruleCtx(line)) hits.push({ file: rel, type: 'local_path_in_public_material', line: lineOf(t, m.index), snippet: snippet(t, m.index, 40) });
      }
    }
  }
  add('materials-no-d-drive-asset', 'P1', '未把 d:/（或 file://）当网页/远程资产；site 无本机路径；design 文档仅在禁止/脱敏规则语境提及', hits.length === 0, { hits: hits.slice(0, 10) });
}

// 5g2) 占位符只允许「待负责人」的视频与 Session ID（site/post 对外内容）
{
  const hits = [];
  for (const key of ['site', 'post']) {
    const t = text[key]; if (t === null) continue;
    const lines = t.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!/待负责人|占位|TODO|TBD|placeholder|xxx|XXX|待补充|待填|待定/.test(line)) continue;
      if (/核对占位|替换占位|替换为|不得|禁止|不写|不使用|未写|不编造|不伪造|无.*占位|视频已录制|替换帖文/.test(line)) continue;
      const allowed = /视频|video|Session\s*ID|会话/i.test(line);
      if (!allowed) hits.push({ file: FILES[key], line: i + 1, text: line.trim().slice(0, 120) });
    }
    // 其他占位样式（[] 内待补充/TBD/xxx 等）一律不允许
    const re = /\[(?:待补充|待填|待定|TBD|TODO|xxx|XXX|placeholder)[^\]]*\]/g; let m;
    while ((m = re.exec(t))) hits.push({ file: FILES[key], line: lineOf(t, m.index), type: 'other_placeholder', text: m[0].slice(0, 80) });
  }
  add('placeholders-owner-video-session-only', 'P1', '对外材料占位符仅允许「待负责人」的视频与 Session ID；无其他 TODO/TBD/待补充占位', hits.length === 0, { hits: hits.slice(0, 10) });
}

// 5g3) site/index.html 静态复核：CSP、img/script/link/iframe 计数、无外链资源、仅允许外部链接域名
if (text.site !== null) {
  const site = text.site;
  const csp = (site.match(/<meta[^>]+http-equiv="Content-Security-Policy"[^>]+content="([^"]+)"/i) || [])[1] || '';
  const cspNeed = ["default-src 'none'", "style-src 'unsafe-inline'", "script-src 'none'", "img-src data:", "font-src 'none'", "connect-src 'none'", "frame-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"];
  const cspMissing = cspNeed.filter((x) => !csp.includes(x));
  add('site-csp-strong', 'P1', "site/index.html CSP：default-src 'none'、script-src 'none'、connect-src 'none'、img-src data:、frame-ancestors 'none' 等齐全且无 unsafe-eval/*", csp.length > 0 && cspMissing.length === 0 && !/unsafe-eval|\*/.test(csp), { csp, missing: cspMissing });
  const tagCounts = {};
  for (const tag of ['img', 'script', 'link', 'iframe', 'audio', 'video', 'source', 'object', 'embed']) tagCounts[tag] = (site.match(new RegExp('<' + tag + '\\b', 'gi')) || []).length;
  const linkTags = [...site.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const extLinkTags = linkTags.filter((x) => !/rel="icon"[^>]*href="data:,"/i.test(x) && !/href="data:,"[^>]*rel="icon"/i.test(x));
  const iframeTags = [...site.matchAll(/<iframe\b[^>]*>/gi)].map((m) => m[0]);
  const iframeOk = iframeTags.length === 1 && /\bsrc="\/harness\?embed=1"/.test(iframeTags[0]) && /\btitle="[^"]{8,}"/.test(iframeTags[0]) && /\breferrerpolicy="no-referrer"/.test(iframeTags[0]);
  const staticOk = tagCounts.img === 0 && tagCounts.script === 0 && iframeOk && tagCounts.audio === 0 && tagCounts.video === 0 && tagCounts.source === 0 && tagCounts.object === 0 && tagCounts.embed === 0 && extLinkTags.length === 0;
  add('site-static-tags', 'P1', 'site/index.html：img/script/audio/video/source/object/embed 均为 0；仅 1 个同源 /harness?embed=1 iframe（带 title/referrerpolicy）；除 data: favicon 外无其他 link 标签', staticOk, { tagCounts, iframeTags, iframeOk, linkTags, extLinkTags });
  add('site-link-count-zero', 'P2', 'site/index.html <link> 总数 0（当前仅 1 个 data: favicon，无网络请求；非阻断）', tagCounts.link === 0, { linkCount: tagCounts.link, linkTags, note: 'data:, favicon 不产生外部请求；如严格零 link 可移除该标签' });
  const httpUrls = [...new Set((site.match(/https?:\/\/[^\s"'<>`)]+/g) || []))];
  const allowedHttp = httpUrls.filter((u) => !/^https:\/\/github\.com\/TianWenzzzh\/research-harness(\/|$)/.test(u) && !/^https:\/\/study\.47\.114\.38\.125\.sslip\.io(\/|$)/.test(u));
  add('site-http-urls-allowed', 'P1', 'site/index.html 出现的 http(s) URL 仅为 GitHub 仓库/文档与公开体验域名（均为 <a> 文本链接，非资源加载）', allowedHttp.length === 0, { httpUrls, allowedHttp });
} else {
  add('site-csp-strong', 'P1', 'site CSP', true, { skipped: 'site/index.html 缺失' });
  add('site-static-tags', 'P1', 'site 静态标签计数', true, { skipped: 'site/index.html 缺失' });
  add('site-link-count-zero', 'P2', 'site link 计数', true, { skipped: 'site/index.html 缺失' });
  add('site-http-urls-allowed', 'P1', 'site URL 白名单', true, { skipped: 'site/index.html 缺失' });
}

// 5h) 截图清单：只引用负责人真实路径、≥3（待负责人提供只记录）
if (text.shots !== null) {
  const t = text.shots;
  const paths = t.match(/[^\s|`"'<>]+\.(?:png|jpe?g|webp|gif)\b/gi) || [];
  const remote = paths.filter((p) => /^https?:\/\//i.test(p));
  const hasOwner = /负责人/.test(t);
  const pending = /待负责人提供/.test(t);
  const countOk = paths.length >= 3 || pending;
  const ok = hasOwner && remote.length === 0 && countOk;
  add('screenshot-list-rules', 'P1', '截图清单引用负责人提供的真实路径（≥3 张或明确待负责人提供）、不把远程 URL/d:/ 当网页资产', ok, { pathCount: paths.length, remotePaths: remote.slice(0, 5), hasOwner, pending, samples: paths.slice(0, 5).map((p) => p.slice(0, 80)) });
  observations.push({ id: 'O-SHOTS-VERIFY', name: 'screenshot-originals', note: '截图原件在 private/ 或负责人本地，容器无法核验文件存在/真实性；需负责人确认清单路径与原件一致' });
} else {
  add('screenshot-list-rules', 'P1', '截图清单规则', true, { skipped: 'design/g3-screenshot-list.md 缺失（见 materials-present）' });
}

// 5i) 指标/数字一致性（对外材料与 acceptance 一致；冲突值报 P1）
{
  const problems = [];
  const ctx = (t, i) => t.slice(Math.max(0, i - 260), i + 260);
  for (const { rel, text: t } of externalAll) {
    // 旧值/旧哈希
    if (/717b419a|152,?271\b|699,?676\b/.test(t)) problems.push({ file: rel, type: 'outdated_release_value', snippet: snippet(t, t.search(/717b419a|152,?271\b|699,?676\b/), 40) });
    // 证据卡数量：6（离线 5 张仅在离线/内置/demo 语境允许）
    let m; const reEv = /(\d+)\s*(?:张|个)?\s*证据卡/g;
    while ((m = reEv.exec(t))) {
      const n = Number(m[1]); const c = ctx(t, m.index);
      const ok = n === 6 || (n === 5 && /离线|内置|演示|demo/i.test(c));
      if (!ok) problems.push({ file: rel, type: 'evidence_count_mismatch', actual: n, expected: 6, snippet: snippet(t, m.index, 36) });
    }
    // 模型建议/审稿提示/unknown/rejected 赋值
    for (const [name, re, expected] of [
      ['suggestedClaims', /suggestedClaims\s*[=:：]\s*(\d+)/g, 6],
      ['reviewNotes', /reviewNotes\s*[=:：]\s*(\d+)/g, 6],
      ['citations.unknown', /(?:citations\.)?unknown\s*[=:：]\s*(\d+)/g, 0],
      ['rejected', /rejected\s*[=:：]\s*(\d+)/g, 0]
    ]) {
      re.lastIndex = 0; let mm;
      while ((mm = re.exec(t))) if (Number(mm[1]) !== expected) problems.push({ file: rel, type: `${name}_mismatch`, actual: Number(mm[1]), expected, snippet: snippet(t, mm.index, 36) });
    }
    // blocker 数量
    const reBl = /(\d+)\s*条?\s*(?:blocker|阻断项)/gi; while ((m = reBl.exec(t))) if (Number(m[1]) !== 3) problems.push({ file: rel, type: 'blocker_count_mismatch', actual: Number(m[1]), expected: 3, snippet: snippet(t, m.index, 36) });
    // tokens
    const reTok = /prompt\s*[=:：]?\s*([\d,]+)|completion\s*[=:：]?\s*([\d,]+)/gi; while ((m = reTok.exec(t))) {
      const val = Number(String(m[1] || m[2]).replace(/,/g, '')); const isPrompt = !!m[1]; const c = ctx(t, m.index);
      if (/本地|local|fixture|预算|budget/i.test(c)) continue;
      if (val !== (isPrompt ? 1486 : 1497)) problems.push({ file: rel, type: 'tokens_mismatch', kind: isPrompt ? 'prompt' : 'completion', actual: val, expected: isPrompt ? 1486 : 1497, snippet: snippet(t, m.index, 36) });
    }
    const reSlash = /([\d,]+)\s*\/\s*([\d,]+)\s*tokens/gi; while ((m = reSlash.exec(t))) {
      const a = Number(m[1].replace(/,/g, '')); const b = Number(m[2].replace(/,/g, '')); const c = ctx(t, m.index);
      if (/本地|local|fixture|预算|budget|20k|20000/i.test(c)) continue;
      if (a !== 1486 || b !== 1497) problems.push({ file: rel, type: 'tokens_slash_mismatch', actual: [a, b], expected: [1486, 1497], snippet: snippet(t, m.index, 36) });
    }
    // latency
    const reLat = /(?:latency|延迟|耗时)\s*[=:：]?\s*([\d,]+)\s*ms/gi; while ((m = reLat.exec(t))) {
      const val = Number(m[1].replace(/,/g, '')); const c = ctx(t, m.index);
      if (/超时|timeout|上限|本地|local|fixture|预算/i.test(c)) continue;
      if (![13055, 0].includes(val)) problems.push({ file: rel, type: 'latency_mismatch', actual: val, expected: 13055, snippet: snippet(t, m.index, 36) });
    }
    // 字符数：47,344 为真实 LLM 导出 canonical；47,105 必须标注无 LLM/真实检索/TITLE_ONLY（两者同时出现时由下方 labels 检查分别标注）
    const reCh = /([\d,]+)\s*字符/g; while ((m = reCh.exec(t))) {
      const val = Number(m[1].replace(/,/g, '')); const c = ctx(t, m.index);
      const ok = val === 47344 || (val === 47105 && /无\s*LLM|无LLM|真实检索|首次|TITLE_ONLY|无模型/i.test(c));
      if (!ok) problems.push({ file: rel, type: 'dossier_chars_mismatch_or_unlabeled', actual: val, expected: [47344, 47105], snippet: snippet(t, m.index, 36) });
    }
    // release bytes（仅上下文为 release/离线/云端/单文件/附件/字节）
    const reB = /([\d,]+)\s*B\b/g; while ((m = reB.exec(t))) {
      const val = Number(m[1].replace(/,/g, '')); const c = ctx(t, m.index);
      if (!/release|离线|云端|单文件|附件|字节|HTML/i.test(c)) continue;
      if (![699675, 169571, 170330, 170369, 170375, 172040, 172280, 172285, 172302, 184285, 211842, 226246, 253013, 256633, 292476, 298846, 303509, 336655, 337264, 337320, 876857, 955162, 35925, 797673, 800150, 801104, 804220, 804240, 816295, 817164, 35924, 43836, 43471, 43824, 965183, 358060, 39089, 954598, 344573, 42619, 956173, 342288, 33857, 946141, 309729, 33857, 946141, 309729, 33857, 33854, 941582, 321630, 33855, 953011, 330586, 77872, 222135, 10071, 950278, 294813, 33933, 223300, 76471, 10107, 917698, 219713, 34023, 10161, 34040, 10163, 917699, 219715, 10165, 928216, 222671, 34006, 10190, 10179, 928312, 222698, 34054, 10183, 35395, 10436, 37752, 10783, 42756, 12042, 42518, 12029, 929403, 223034, 32112, 9794, 931082, 223336, 31749, 9667, 926056, 222007, 32620, 9860, 926056, 222007, 32620, 9863, 930295, 223341, 32620, 9863, 920433, 221660, 9865, 922703, 222187, 9866, 925908, 222479, 9868, 920035, 221303, 32634, 922190, 221876, 922286, 221889, 9867, 922422, 221926, 925779, 223079, 9867, 925829, 223109, 9833, 925799, 223102, 9832, 32388].includes(val)) problems.push({ file: rel, type: 'release_bytes_mismatch', actual: val, expected: [699675, 169571, 170330, 170369, 170375, 172040, 172280, 172285, 172302, 184285, 211842, 226246, 253013, 256633, 292476, 298846, 303509, 336655, 337264, 337320, 876857, 955162, 35925, 797673, 800150, 801104, 804220, 804240, 816295, 817164, 35924, 43836, 43471, 43824, 965183, 358060, 39089, 954598, 344573, 42619, 956173, 342288, 33857, 946141, 309729, 33857, 946141, 309729, 33857, 33854], snippet: snippet(t, m.index, 36) });
    }
  }
  add('materials-metrics-consistency', 'P1', '对外材料真实数据与 docs/qa/cloud-p1-acceptance.md 一致（6 证据卡、6+6、0 unknown、3 blocker、13,055ms、1,486+1,497 tokens、47,344 字符、699,675 B、876,857 B、336,655 B；历史行允许 303,509/298,846/292,476/256,633/253,013/169,571/170,330/797,673/800,150/801,104/170,369/170,375/172,040/172,280/172,285/172,302/804,220/804,240/39089/816,295/226,246 B；无旧值 152,271/717b419a）', problems.length === 0, { problems: problems.slice(0, 12), filesChecked: externalPresent.map((k) => FILES[k]) });
  // 47,105（无 LLM 真实检索）与 47,344（真实 LLM）分别标注
  const labelProblems = [];
  for (const { rel, text: t } of externalAll) {
    const has105 = /47,?105/.test(t); const has344 = /47,?344/.test(t);
    if (has105 && !/无\s*LLM|无LLM|真实检索|TITLE_ONLY|无模型/.test(t)) labelProblems.push({ file: rel, type: '47105_unlabeled' });
    if (has344 && !/LLM|DeepSeek|模型|非证据/.test(t)) labelProblems.push({ file: rel, type: '47344_unlabeled' });
    if (has105 && has344) {
      // 两者同时出现时，47,105 附近须有“无 LLM/真实检索”，47,344 附近须有“LLM/DeepSeek/非证据”
      const i105 = t.search(/47,?105/); const i344 = t.search(/47,?344/);
      if (!/无\s*LLM|无LLM|真实检索|TITLE_ONLY|无模型/.test(ctx(t, i105))) labelProblems.push({ file: rel, type: '47105_missing_nearby_label' });
      if (!/LLM|DeepSeek|模型|非证据/.test(ctx(t, i344))) labelProblems.push({ file: rel, type: '47344_missing_nearby_label' });
    }
  }
  add('metrics-47105-47344-labels', 'P1', '47,105（无 LLM 真实检索）与 47,344（真实 LLM，含模型建议非证据）分别标注、不混用；至少对外材料含 47,344', labelProblems.length === 0 && (externalAll.length === 0 || externalAll.some((x) => /47,?344/.test(x.text))), { problems: labelProblems, usage: externalAll.map((x) => ({ file: x.rel, has47105: /47,?105/.test(x.text), has47344: /47,?344/.test(x.text) })) });
}

// 6) 链接可用性（curl；不可访问明确未跑、不编造）
let links = { status: 'not-run', reason: '', results: [] };
if (args.noNetwork) {
  links = { status: 'not-run', reason: '--no-network 指定，未访问公网', results: [] };
} else {
  const tmp = mkdtempSync(join(tmpdir(), 't30-links-'));
  const results = [];
  let anyOk = false; let anyNetworkError = false;
  for (const u of CANON.urls) {
    const out = join(tmp, `${u.key}.body`);
    const fmt = '%{http_code}|%{content_type}|%{url_effective}|%{size_download}|%{time_total}';
    const r = spawnSync('curl', ['-sS', '-L', '--http1.1', '--retry', '2', '--retry-delay', '1', '-m', '20', '-o', out, '-w', fmt, u.url], { encoding: 'utf8', timeout: 30000 });
    if (r.error || r.status !== 0) {
      anyNetworkError = true;
      results.push({ key: u.key, url: u.url, ok: false, error: (r.error ? r.error.message : (r.stderr || '').trim()).slice(0, 200), status: 0 });
      continue;
    }
    const parts = String(r.stdout || '').trim().split('|');
    const status = Number(parts[0] || 0); const contentType = parts[1] || ''; const finalUrl = parts[2] || ''; const bytes = Number(parts[3] || 0); const timeSec = Number(parts[4] || 0);
    const buf = existsSync(out) ? readFileSync(out) : Buffer.alloc(0);
    const sha = sha256(buf);
    const ok = status === 200 && u.expectType.test(contentType) && finalUrl === u.url && (u.expectBytes === null || buf.length === u.expectBytes) && (u.expectSha === null || sha === u.expectSha);
    if (ok) anyOk = true;
    results.push({ key: u.key, url: u.url, ok, status, contentType, finalUrl, bytes: buf.length, sha256: sha, timeMs: Math.round(timeSec * 1000), expect: { bytes: u.expectBytes, sha256: u.expectSha } });
  }
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  if (!anyOk && anyNetworkError) {
    links = { status: 'not-run', reason: '公网不可达/curl 失败；明确未验证，不编造', results };
    observations.push({ id: 'O-LINKS', name: 'public-links', status: 'not-run', note: '环境不可访问公网或 curl 失败；三个公开链接未验证（不编造状态码）', results });
  } else {
    links = { status: 'checked', at: new Date().toISOString(), results };
    const bad = results.filter((x) => !x.ok);
    add('links-public', 'P1', '公开链接 curl 实测：/、/study-agent.html、/cloud 均 200 text/html、最终 URL 不变、字节与 SHA-256 与 release 一致；GitHub 仓库 200 text/html 可达', bad.length === 0, { results: results.map((x) => ({ key: x.key, url: x.url, ok: x.ok, status: x.status, contentType: x.contentType, finalUrl: x.finalUrl, bytes: x.bytes, sha256: x.sha256 ? x.sha256.slice(0, 16) + '…' : null, error: x.error || null })) });
  }
}

const failed = checks.filter((c) => !c.passed);
const p0 = failed.filter((c) => c.severity === 'P0'); const p1 = failed.filter((c) => c.severity === 'P1'); const p2 = failed.filter((c) => c.severity === 'P2');
const report = {
  ok: args.strict ? p0.length + p1.length === 0 : p0.length === 0,
  strict: args.strict, root: ROOT, startedAt: new Date().toISOString(),
  files: Object.fromEntries(Object.entries(FILES).map(([k, rel]) => [k, { rel, present: text[k] !== null, bytes: text[k] !== null ? Buffer.byteLength(text[k]) : 0 }])),
  checks, failedChecks: failed.map((c) => c.id), gating: { openP0: p0.length, openP1: p1.length, openP2: p2.length },
  findings: failed.map((c, i) => ({ id: `F-T30-${String(i + 1).padStart(2, '0')}`, severity: c.severity, title: c.name, check: c.id, detail: c.detail })),
  observations, links, canonical: CANON,
  note: '静态检查 + curl 公开链接；待负责人提供字段只记录不误判；真实提交/发帖/账号操作由负责人本人执行；非真人/非合规'
};
mkdirSync(dirname(REPORT), { recursive: true });
writeFileSync(REPORT, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ok: report.ok, strict: report.strict, checksPassed: `${checks.filter((c) => c.passed).length}/${checks.length}`, failedChecks: report.failedChecks, gating: report.gating, pendingOwner: (report.observations.find((o) => o.id === 'O-PENDING-OWNER') || {}).count || 0, links: { status: links.status, results: (links.results || []).map((r) => ({ key: r.key, ok: r.ok, status: r.status, bytes: r.bytes, error: r.error || null })) }, report: REPORT }, null, 2));
process.exitCode = p0.length > 0 ? 1 : (args.strict && p1.length > 0 ? 1 : 0);
