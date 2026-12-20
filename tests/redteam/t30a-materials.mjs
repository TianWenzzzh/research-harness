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
  cloudBytes: 152313,
  cloudSha: 'df90a3efbc3a350ed7295c3cc017de1c9b20dc4a1ed8435e930caa12db8706e9',
  urls: [
    { key: 'root', url: 'https://study.47.114.38.125.sslip.io/', expectBytes: 699675, expectSha: '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba', expectType: /text\/html/i },
    { key: 'offline', url: 'https://study.47.114.38.125.sslip.io/study-agent.html', expectBytes: 699675, expectSha: '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba', expectType: /text\/html/i },
    { key: 'cloud', url: 'https://study.47.114.38.125.sslip.io/cloud', expectBytes: 152313, expectSha: 'df90a3efbc3a350ed7295c3cc017de1c9b20dc4a1ed8435e930caa12db8706e9', expectType: /text\/html/i }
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
    ['1,486', /1,?486/], ['1,497', /1,?497/], ['47,344 字符', /47,?344\s*字符/], ['699,675 B', /699,?675\s*B/], ['152,313 B', /152,?313\s*B/]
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
    ['47,344 字符', /47,?344\s*字符/], ['699,675 B', /699,?675\s*B/], ['152,313 B', /152,?313\s*B/],
    ['离线 hash', /39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba/i], ['云端 hash', /df90a3ef…06e9|df90a3efbc3a350ed7295c3cc017de1c9b20dc4a1ed8435e930caa12db8706e9/i]
  ];
  const missing = canon.filter(([, re]) => !re.test(acceptance)).map(([n]) => n);
  add('acceptance-canonical-values', 'P1', 'docs/qa/cloud-p1-acceptance.md 含真实数据 canonical 值（6 证据卡/6+6/0 unknown/3 blocker/13,055ms/1,486+1,497 tokens/47,344 字符/699,675 B/152,313 B）', missing.length === 0, { missing });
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
  for (const { key, text: t } of externalAll) {
    if (key !== 'shots' && key !== 'site') {
      for (const bad of [/d:\//i, /file:\/\//i, /localhost/i, /127\.0\.0\.1/]) { const m = bad.exec(t); if (m) problems.push({ file: FILES[key], type: 'local_path_or_host', snippet: snippet(t, m.index, 40) }); }
    }
    if (key === 'site' || key === 'post' || key === 'demo') {
      if (/\/study-agent-cloud\.html/.test(t)) problems.push({ file: FILES[key], type: 'wrong_cloud_path', note: '应使用 /cloud' });
      if (/href\s*=\s*["'][^"']*release\/study-agent\.html/i.test(t)) problems.push({ file: FILES[key], type: 'wrong_release_path' });
    }
    const gh = /github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/gi; let m;
    while ((m = gh.exec(t))) {
      const got = `github.com/${m[1]}/${m[2]}`.toLowerCase();
      if (got !== allowedGithub.toLowerCase()) problems.push({ file: FILES[key], type: 'wrong_github_repo', got });
    }
  }
  if (text.site !== null) {
    for (const need of ['/study-agent.html', '/cloud', allowedGithub]) if (!text.site.toLowerCase().includes(need.toLowerCase())) problems.push({ file: FILES.site, type: 'missing_link', need });
  }
  if (text.post !== null) {
    for (const need of ['https://study.47.114.38.125.sslip.io/', '/cloud', allowedGithub]) if (!text.post.toLowerCase().includes(need.toLowerCase())) problems.push({ file: FILES.post, type: 'missing_link', need });
  }
  if (externalAll.length > 0) {
    const combined = externalAll.map((x) => x.text).join('\n').toLowerCase();
    for (const need of ['/study-agent.html', '/cloud', allowedGithub]) if (!combined.includes(need.toLowerCase())) problems.push({ type: 'combined_missing_link', need });
  }
  add('materials-links-paths', 'P1', '对外材料链接与路径一致：/study-agent.html、/cloud、GitHub（TianWenzzzh/research-harness）；无错误路径/本地地址', problems.length === 0, { problems: problems.slice(0, 12) });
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

// 5e) 夸大词（对外材料；否定语境不算）
{
  const terms = ['通用准确率', 'L3-L4', 'L3–L4', '无障碍合规', '读屏器验收', '全自动科研', '首创', '世界顶尖', '全面领先', '行业第一', '排名第一', '保证'];
  const hits = [];
  const negs = ['不', '非', '未', '禁', '勿', '不得', '不写', '不宣称', '避免', '无', '没有'];
  for (const { rel, text: t } of externalAll) {
    for (const term of terms) {
      let idx = 0;
      while ((idx = t.indexOf(term, idx)) >= 0) {
        const before = t.slice(Math.max(0, idx - 24), idx);
        const negated = negs.some((n) => before.includes(n));
        if (!negated) hits.push({ file: rel, line: lineOf(t, idx), term, snippet: snippet(t, idx, 36) });
        idx += term.length;
      }
    }
  }
  add('materials-no-exaggeration', 'P1', '对外材料无夸大词（通用准确率/L3-L4/无障碍合规/读屏器验收/全自动科研/首创/世界顶尖/全面领先/行业第一/排名第一/保证；否定语境除外）', hits.length === 0, { hits: hits.slice(0, 12) });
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

// 5g) d:/ 不得当网页资产
{
  const hits = [];
  for (const { key, rel, text: t } of externalAll) {
    if (key === 'shots') {
      const re = /(?:src|href)\s*=\s*["'][^"']*(?:d:|\/\/|file:)[^"']*["']|url\(\s*["']?(?:d:|file:)[^)]*\)|!\[[^\]]*\]\(\s*(?:d:|file:)[^)]*\)/gi;
      let m; while ((m = re.exec(t))) hits.push({ file: rel, type: 'local_path_as_asset', line: lineOf(t, m.index), snippet: snippet(t, m.index, 40) });
    } else {
      const re = /d:\/|d:\\|file:\/\//gi; let m;
      while ((m = re.exec(t))) hits.push({ file: rel, type: 'local_path_in_public_material', line: lineOf(t, m.index), snippet: snippet(t, m.index, 40) });
    }
  }
  add('materials-no-d-drive-asset', 'P1', '未把 d:/（或 file://）当网页/远程资产；截图清单仅作为负责人本地原件路径', hits.length === 0, { hits: hits.slice(0, 10) });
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
  const ctx = (t, i) => t.slice(Math.max(0, i - 48), i + 48);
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
    const reBl = /(\d+)\s*条?\s*blocker/gi; while ((m = reBl.exec(t))) if (Number(m[1]) !== 3) problems.push({ file: rel, type: 'blocker_count_mismatch', actual: Number(m[1]), expected: 3, snippet: snippet(t, m.index, 36) });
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
    // 字符数
    const reCh = /([\d,]+)\s*字符/g; while ((m = reCh.exec(t))) {
      const val = Number(m[1].replace(/,/g, '')); const c = ctx(t, m.index);
      const ok = val === 47344 || (val === 47105 && /无\s*LLM|无LLM|首次|TITLE_ONLY/i.test(c));
      if (!ok) problems.push({ file: rel, type: 'dossier_chars_mismatch', actual: val, expected: 47344, snippet: snippet(t, m.index, 36) });
    }
    // release bytes（仅上下文为 release/离线/云端/单文件/附件/字节）
    const reB = /([\d,]+)\s*B\b/g; while ((m = reB.exec(t))) {
      const val = Number(m[1].replace(/,/g, '')); const c = ctx(t, m.index);
      if (!/release|离线|云端|单文件|附件|字节|HTML/i.test(c)) continue;
      if (![699675, 152313].includes(val)) problems.push({ file: rel, type: 'release_bytes_mismatch', actual: val, expected: [699675, 152313], snippet: snippet(t, m.index, 36) });
    }
  }
  add('materials-metrics-consistency', 'P1', '对外材料真实数据与 docs/qa/cloud-p1-acceptance.md 一致（6 证据卡、6+6、0 unknown、3 blocker、13,055ms、1,486+1,497 tokens、47,344 字符、699,675 B、152,313 B；无旧值 152,271/47,105 未标注）', problems.length === 0, { problems: problems.slice(0, 12), filesChecked: externalPresent.map((k) => FILES[k]) });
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
    const ok = status === 200 && u.expectType.test(contentType) && finalUrl === u.url && buf.length === u.expectBytes && sha === u.expectSha;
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
    add('links-public', 'P1', '公开链接 curl 实测：/、/study-agent.html、/cloud 均 200 text/html、最终 URL 不变、字节与 SHA-256 与 release 一致', bad.length === 0, { results: results.map((x) => ({ key: x.key, url: x.url, ok: x.ok, status: x.status, contentType: x.contentType, finalUrl: x.finalUrl, bytes: x.bytes, sha256: x.sha256 ? x.sha256.slice(0, 16) + '…' : null, error: x.error || null })) });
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
