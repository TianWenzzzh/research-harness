'use strict';
// T-25B 文案字典与 320 交互规格契约（唯一口径，清除旧变体；仅呈现层/文案/样式）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const fixedClock = () => '2026-12-18T00:00:00.000Z';

const FORBIDDEN = [
  '人工改写', '采纳修改', '人工覆盖（不算系统通过）', '人工覆盖不等同于系统通过',
  '覆盖不算系统通过', '≠', '不伪装成系统通过', '带理由忽略', '带理由覆盖',
  '已人工改写', '已人工覆盖'
];

function walkSrc(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walkSrc(full, out);
    else if (/\.(js|mjs|html|css|json)$/.test(name)) out.push(full);
  }
  return out;
}

test('T-25B 文案字典：全 src 清除旧变体，三动作/状态/override 主文案统一', () => {
  for (const file of walkSrc(path.join(root, 'src'))) {
    const text = fs.readFileSync(file, 'utf8');
    for (const bad of FORBIDDEN) {
      assert.equal(text.includes(bad), false, `${path.relative(root, file)} 不得残留旧变体：${bad}`);
    }
  }
  const app = read('src/ui/app.js');
  for (const good of ['接受修改', '手动改写', '写理由覆盖', '已接受修改', '已手动改写', '已写理由覆盖', '人工覆盖，不算系统通过']) {
    assert.ok(app.includes(good), `app.js 缺少口径用语：${good}`);
  }
  assert.ok(app.includes('接受修改、手动改写还是写理由覆盖，由你拍板。'), '阻断说明需统一三动作口径');
  assert.ok(app.includes('审稿发现记为已接受修改') && app.includes('审稿发现记为已手动改写'), '图例说明需使用统一状态');
  assert.ok(app.includes('接受修改 ${accepted} 条') && app.includes('手动改写 ${edited} 条') && app.includes('写理由覆盖 ${overridden} 条（人工覆盖，不算系统通过）'), '定稿摘要三动作需统一口径');
  assert.ok(app.includes("showToast('已接受修改')"), '接受修改反馈需为已接受修改');
  assert.ok(app.includes("'已手动改写'") && app.includes("showToast(mode === 'rewrite' ? '已手动改写' : '已记录为人工覆盖，不算系统通过')"), '手动改写反馈需为已手动改写');
  assert.ok(app.includes('人工闸门已完成：手动改写生效'), '手动改写完成 Toast 需统一');
  const statusFn = app.slice(app.indexOf('function findingStatusInfo('), app.indexOf('function findingSeverityLabel('));
  assert.ok(/label: '已写理由覆盖'/.test(statusFn), 'findingStatusInfo override 状态需为已写理由覆盖');
  assert.ok(/label: '已手动改写'/.test(statusFn), 'findingStatusInfo edit 状态需为已手动改写');
  const headFn = app.slice(app.indexOf('function findingHeadStatusLabel('), app.indexOf('function findingSeverityTagClass('));
  assert.ok(headFn.includes("return '已写理由覆盖'"), 'findingHeadStatusLabel override 需为已写理由覆盖');
  assert.ok(headFn.includes("'已手动改写'"), 'findingHeadStatusLabel edit 需为已手动改写');
  const claimFn = app.slice(app.indexOf('function claimStatusInfo('), app.indexOf('function categoryLabel('));
  assert.ok(claimFn.includes("label: '已写理由覆盖'") && claimFn.includes("label: '已手动改写'"), 'claimStatusInfo 状态需统一');
  const decLabel = app.slice(app.indexOf('function decisionLabel('), app.indexOf('// ---------------- 文件下载'));
  assert.ok(decLabel.includes("return '已手动改写'") && decLabel.includes("return '已写理由覆盖'"), 'decisionLabel 状态需统一');

  const dec = app.slice(app.indexOf('function gateDecisionColumnHTML()'), app.indexOf('function gateCardHTML()'));
  assert.ok(dec.includes('>写理由覆盖</button>'), '第三动作按钮需为写理由覆盖');
  assert.ok(dec.includes('写理由覆盖：${actionCtx} · 人工覆盖，不算系统通过'), '覆盖按钮 aria-label 需统一口径');
  assert.ok(dec.includes('<h3>写理由覆盖</h3>'), '图例 h3 需为写理由覆盖');
  assert.ok(dec.includes('写理由覆盖：人工覆盖，不算系统通过'), 'callout 标题需统一');
  assert.ok(dec.includes('<strong>人工覆盖，不算系统通过</strong>'), 'override 记录需保留唯一主文案');

  const preview = read('src/ui/dossier-preview.js');
  assert.ok(preview.includes("accept_fix: '接受修改'") && preview.includes("edit: '手动改写'") && preview.includes("override: '写理由覆盖'"), '档案预览动作映射需统一');
  assert.ok(preview.includes("['accept_fix', '接受修改']") && preview.includes("['overridden', '已写理由覆盖']"), '档案预览枚举本地化需统一');
  assert.ok(preview.includes('已写理由覆盖 ${textOrDash(findings.overridden)}'), '档案预览审稿发现覆盖数标签需为已写理由覆盖');

  const agents = read('src/harness/agents.js');
  assert.ok(agents.includes('claim.note = `手动改写（${finding.id}）：'), 'agents.js 编辑记录需为手动改写');
  const exp = read('src/harness/export.js');
  assert.ok(exp.includes('人工覆盖，不算系统通过（标记为 overridden，不记为已处理）'), '导出说明需使用定稿口径');
  assert.ok(exp.includes('| 理由 | 手动改写文本 |'), '导出表头需为手动改写文本');
});

test('T-25B 导出与预览：override 保留 overridden 语义，编辑/接受/覆盖标签与状态一致', async () => {
  const { createBuiltInRuntime } = await import(pathToFileURL(path.join(root, 'src/harness/demo.js')).href);
  const previewMod = await import(pathToFileURL(path.join(root, 'src/ui/dossier-preview.js')).href);
  const built = createBuiltInRuntime({ root, clock: fixedClock });
  const atGate = built.runtime.run();
  const blockers = atGate.findings.filter((f) => f.severity === 'blocker' && f.status === 'open');
  assert.ok(blockers.length >= 3, '内置演示应至少有 3 个 open blocker');
  const decisions = [
    { gateId: 'gate-01', findingId: blockers[0].id, action: 'override', reason: '测试覆盖理由：保留原文并披露', actor: 'human:owner' },
    { gateId: 'gate-01', findingId: blockers[1].id, action: 'accept_fix', reason: '测试接受修改', actor: 'human:owner' },
    { gateId: 'gate-01', findingId: blockers[2].id, action: 'edit', reason: '测试手动改写', editedText: '这是手动改写后的表述。', actor: 'human:owner' }
  ];
  const snap = built.runtime.applyGateDecisions(decisions);
  assert.equal(snap.status, 'done');
  assert.equal(snap.findings.find((f) => f.id === blockers[0].id).status, 'overridden', 'override 语义仍为 overridden');
  const exported = built.runtime.exportRun();
  const md = exported.markdown;
  assert.ok(md.includes('人工覆盖，不算系统通过（标记为 overridden，不记为已处理）'), '导出 Markdown 需含定稿 override 说明');
  assert.ok(md.includes('| 闸门 | finding | 动作 | actor | 时间 | 理由 | 手动改写文本 |'), '导出 Markdown 表头需为手动改写文本');
  assert.ok(/\|\s*fnd-\d+\s*\|[^\n]*\|\s*overridden\s*\|/.test(md), '导出仍保留 overridden 状态语义');
  assert.ok(exported.bundle.decisions.some((d) => d.action === 'override') && exported.bundle.findings.some((f) => f.status === 'overridden'), 'RunBundle 保留契约枚举');
  for (const bad of FORBIDDEN) assert.equal(md.includes(bad), false, `导出 Markdown 不得残留旧变体：${bad}`);
  assert.ok(exported.bundle.claims.some((c) => typeof c.note === 'string' && c.note.startsWith('手动改写（')), 'edited claim note 需记录为手动改写');
  assert.equal(exported.bundle.claims.some((c) => typeof c.note === 'string' && c.note.includes('人工改写')), false, 'claim note 不得残留人工改写');

  const previewHtml = previewMod.renderDossierPreviewHTML({
    charts: exported.bundle.charts,
    verificationSummary: exported.bundle.verificationSummary,
    evidenceSources: exported.bundle.evidenceSources
  });
  const visible = previewHtml.replace(/<details class="tech-details">[\s\S]*?<\/details>/g, '');
  for (const good of ['接受修改', '手动改写', '写理由覆盖', '已写理由覆盖']) {
    assert.ok(visible.includes(good), `档案预览可见文案缺少：${good}`);
  }
  for (const bad of FORBIDDEN) assert.equal(visible.includes(bad), false, `档案预览可见文案不得残留旧变体：${bad}`);
});

test('T-25B 路由回执去重：已进入内置演示 + 内置证据链演示，aria-label/内容同步', () => {
  const app = read('src/ui/app.js');
  const copy = app.slice(app.indexOf('const ROUTE_RECEIPT_COPY ='), app.indexOf('const ROUTE_RECEIPT_COPY =') + 220);
  assert.ok(copy.includes("title: '内置证据链演示'"), '回执标题需为「内置证据链演示」');
  assert.ok(copy.includes("tag: '已进入内置演示'") || app.includes('<span class="route-tag">已进入内置演示</span>'), '回执标签需为「已进入内置演示」');
  const receipt = app.slice(app.indexOf('function routeReceiptHTML()'), app.indexOf('function blockerSummaryHTML()'));
  assert.ok(receipt.includes('aria-label="已进入内置演示：内置证据链演示"'), '回执 aria-label 需同步去重');
  assert.ok(receipt.includes('已进入内置演示'), '回执需包含「已进入内置演示」');
  assert.ok(app.includes('ROUTE_RECEIPT_COPY.title'), '回执标题需读取常量');
  for (const bad of ['已路由', '路由结果 · 内置证据链演示', '路由结果：内置证据链演示']) {
    assert.equal(app.includes(bad), false, `app.js 不得残留旧回执重复文案：${bad}`);
  }
});

test('T-25B 320 双入口与动作按钮规格：≥421 保持 12px 16px 等高；≤420 双入口 gap 8 / 按钮 40px 两列整行', () => {
  const css = stripComments(read('src/ui/styles.css'));
  const baseEntries = css.match(/\.welcome-entries\{([^}]*)\}/);
  assert.ok(baseEntries, '缺少 .welcome-entries 基础规则');
  assert.match(baseEntries[1], /grid-template-columns:\s*repeat\(2,minmax\(0,1fr\)\)/, '≥421 双入口保持两列');
  assert.match(baseEntries[1], /gap:\s*12px/, '≥421 双入口 gap 保持 12px');
  const baseBtn = css.match(/\.welcome-entry-btn\{([^}]*)\}/);
  assert.ok(baseBtn, '缺少 .welcome-entry-btn 基础规则');
  assert.match(baseBtn[1], /padding:\s*12px 16px/, '≥421 双入口 padding 保持 12px 16px');
  assert.match(baseBtn[1], /min-height:\s*64px/, '≥421 双入口保持 min-height 64px');
  const mediaStart = css.indexOf('@media (max-width:420px)');
  assert.ok(mediaStart >= 0, '缺少 ≤420 媒体查询');
  const media = css.slice(mediaStart);
  const entries = media.match(/\.welcome-entries\{([^}]*)\}/);
  assert.ok(entries, '≤420 缺少 .welcome-entries 规则');
  assert.match(entries[1], /grid-template-columns:\s*1fr/, '≤420 双入口单列同宽');
  assert.match(entries[1], /gap:\s*8px/, '≤420 双入口 gap 需为 8px');
  const btn = media.match(/\.welcome-entry-btn\{([^}]*)\}/);
  assert.ok(btn, '≤420 缺少 .welcome-entry-btn 规则');
  assert.match(btn[1], /padding:\s*4px 12px/, '≤420 双入口 padding 需为 4px 12px');
  assert.match(btn[1], /min-height:\s*56px/, '≤420 双入口 min-height 需为 56px');
  assert.match(btn[1], /width:\s*100%/, '≤420 双入口需同宽');

  const actions = media.match(/\.f-actions\{([^}]*)\}/);
  assert.ok(actions, '≤420 缺少 .f-actions 规则');
  assert.match(actions[1], /display:\s*grid/, '≤420 动作区需为 grid 两列布局');
  assert.match(actions[1], /grid-template-columns:\s*repeat\(2,minmax\(0,1fr\)\)/, '≤420 动作区两列等宽');
  const actionBtn = media.match(/\.f-actions \.btn\{([^}]*)\}/);
  assert.ok(actionBtn, '≤420 缺少 .f-actions .btn 规则');
  assert.match(actionBtn[1], /min-height:\s*40px/, '≤420 动作按钮 min-height 需为 40px');
  assert.match(media, /\.f-actions \[data-gate-action="ignore"\]\{[^}]*grid-column:\s*1 \/ -1/, '≤420 第三动作需整行');
  assert.match(media, /#gateConfirm,\s*\[data-gate-cancel\]\{[^}]*min-height:\s*40px/, '≤420 确认/取消按钮 min-height 需为 40px');
  const beforeMedia = css.slice(0, mediaStart);
  assert.match(beforeMedia, /\.btn\.sm\{[^}]*min-height:\s*28px/, '基础小号按钮兜底保持 28px');
  assert.match(beforeMedia, /@media \(min-width:421px\)\{[^}]*\.btn\.sm\{[^}]*min-height:\s*32px/, 'T-28A 桌面/平板（≥421px）小号按钮为 32px');
  assert.equal(/\.f-actions \.btn\{[^}]*min-height:\s*40px/.test(beforeMedia), false, '桌面动作按钮不得提升到 40px');
});
