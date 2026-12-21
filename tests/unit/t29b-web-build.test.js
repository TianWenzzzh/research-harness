'use strict';
// T-29B 云端前端构建契约：独立单文件、确定性、同源 CSP、零外链、设计对齐关键要素、离线主站指纹逐字节不变。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const OFFLINE_BYTES = 699675;
const OFFLINE_SHA = '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba';

function runCloudBuild(outPath) {
  const stdout = execFileSync(process.execPath, [path.join(root, 'scripts/build_cloud.mjs'), '--out', outPath], {
    cwd: root,
    encoding: 'utf8'
  });
  return JSON.parse(stdout);
}

test('T-29B 云端构建：确定性、CSP connect-src self、零外链、设计对齐要素、无密钥/离线数据', (t) => {
  const offlinePath = path.join(root, 'release/study-agent.html');
  const offlineBuf = fs.readFileSync(offlinePath);
  const offlineBefore = { bytes: offlineBuf.length, sha: createHash('sha256').update(offlineBuf).digest('hex') };
  assert.equal(offlineBefore.bytes, OFFLINE_BYTES);
  assert.equal(offlineBefore.sha, OFFLINE_SHA);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t29-cloudbuild-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const outA = path.join(tmp, 'a.html');
  const outB = path.join(tmp, 'b.html');
  const a = runCloudBuild(outA);
  const b = runCloudBuild(outB);
  assert.equal(a.ok, true);
  assert.equal(a.sha256, b.sha256, '两次云端构建应逐字节一致');
  assert.equal(a.bytes, b.bytes);
  const html = fs.readFileSync(outA, 'utf8');
  assert.equal(createHash('sha256').update(html, 'utf8').digest('hex'), a.sha256);
  assert.equal(a.csp.connectSrc, "'self'");
  assert.equal(a.csp.defaultSrc, "'none'");

  // CSP 与资源边界（仅允许 https://doi.org/ 由检索 DOI 数据构造解析链接）
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes("connect-src 'self'"));
  assert.ok(html.includes("script-src 'unsafe-inline'"));
  assert.equal(/<script[^>]+\bsrc\s*=/i.test(html), false, '不得外链脚本');
  assert.equal(/<link[^>]+\bhref\s*=\s*["']https?:/i.test(html), false, '不得外链样式/字体');
  assert.equal(/<img[^>]+\bsrc\s*=\s*["']https?:/i.test(html), false, '不得外链图片');
  assert.equal(/@import\s+/i.test(html), false, 'CSS 不得 @import');
  assert.equal(/url\(\s*["']?https?:/i.test(html), false, 'CSS 不得引用外部 URL（DOI 链接由 DOM 生成，不在 CSS）');
  const withoutDoi = html.replace(/https:\/\/doi\.org\//g, '');
  assert.equal(/https?:\/\//i.test(withoutDoi), false, '除 https://doi.org/ 外不得硬编码外部 URL/检索地址');
  assert.equal(/\bnode:/.test(html), false, '浏览器脚本不得含 node: 模块');
  assert.equal(/require\(\s*['"]/.test(html), false, '浏览器脚本不得 require()');

  // 设计对齐关键要素：Harness 外壳（侧栏 Agent/顶栏/阶段轨/Composer）/入口/徽标/联网提示/Key 弹窗/匿名配额/隐私/流式/来源/模型/四类降级/三栏闸门/缺口/导出
  for (const id of [
    'cloudBadge', 'entryView', 'entryTitle', 'entrySub', 'connectNotice', 'connectNoticeText',
    'btnPrimaryAction', 'keyStatusChip', 'btnOpenKeyFromStatus', 'privacyDetails',
    'quotaRuns', 'quotaTokens', 'tokenProgress', 'btnPrivacyTop', 'btnPrivacyEntry', 'btnPrivacyComposer',
    'workspaceView', 'cloudQuestion', 'btnCloudRun', 'quotaExhaustedNote', 'composerQuota',
    'privacySummaryEntry', 'privacySummaryComposer', 'reconnectBanner', 'reconnectText', 'reconnectCount',
    'btnReconnectNow', 'streamStateChip', 'latestEvent', 'btnPauseDisplay', 'pauseNote', 'waitNotice',
    'streamDegrade', 'unresolvedGaps', 'sourcesList', 'llmAdvisory', 'gateSection', 'gateGaps',
    'gateDecision', 'gateClaims', 'gateReview', 'exportSection', 'exportGaps', 'btnCloudExport',
    'exportFiles', 'keyModal', 'keyInput', 'keyError', 'btnKeySave', 'btnKeyCancel',
    'sidebar', 'cloudAgentList', 'btnNewRun', 'btnMobileAgents', 'btnSideClose', 'cloudTitle',
    'progressWrap', 'stepList', 'composerCard', 'scrim', 'streamInner',
    'workbench', 'btnWbToggle', 'wbBadge', 'btnWbClose', 'wbTabs', 'wbTabEvidence', 'wbTabTrace',
    'wbTabArtifacts', 'wbPanel', 'wbPaneEvidence', 'wbPaneTrace', 'wbPaneArtifacts', 'wbSub',
    'btnCloudCmd'
  ]) assert.ok(html.includes(`id="${id}"`), `缺少云端界面要素 #${id}`);
  // T-89：云端 ⌘K 命令面板（同离线组件语汇 + 全量命令 + 零 storage）
  for (const needle of [
    'cloudPalette', 'cloudHpInput', 'cloudHpList', 'cloudHpClose', 'cloudHpStatus', '搜索云端命令',
    'aria-keyshortcuts="Meta+K Control+K"', "setAttribute('role', 'combobox')", "setAttribute('role', 'listbox')",
    '开始云端研究', '新建研究', '配置模型 Key', '隐私与数据流向',
    '打开工作台 · 证据与主张', '打开工作台 · 运行轨迹', '打开工作台 · 产物', '处理人工闸门', '聚焦研究问题输入框',
    '没有匹配的命令', '当前状态下没有可执行命令'
  ]) assert.ok(html.includes(needle), `云端命令面板缺少：${needle}`);
  assert.equal(/localStorage|sessionStorage/.test(fs.readFileSync(path.join(root, 'web/app.js'), 'utf8')), false, '云端前端不得读写 localStorage/sessionStorage');
  const paletteCss = fs.readFileSync(path.join(root, 'web/styles.css'), 'utf8');
  assert.ok(paletteCss.includes('.hp-backdrop') && paletteCss.includes('.harness-cmd-btn') && paletteCss.includes('prefers-reduced-motion'), '云端命令面板应有同语汇样式与 reduced-motion');
  // T-89 补修：Key 弹窗只检查服务端配置状态（不发送、不保存输入）；移动抽屉 inert/焦点陷阱
  for (const needle of ['检查配置状态', '只检查服务端是否已配置模型 Key', '不会被发送到服务端', '不会保存到浏览器或服务端', '不发送也不保存输入', '服务端尚未配置可用的模型 Key；请由服务端设置后重试。']) {
    assert.ok(html.includes(needle), `Key 弹窗应对齐契约文案：${needle}`);
  }
  for (const forbidden of ['保存并验证', 'Key 仅提交到云端服务端会话', '保存到本次匿名会话']) {
    assert.equal(html.includes(forbidden), false, `Key 弹窗不得保留误导表述：${forbidden}`);
  }
  const appSrcDrawer = fs.readFileSync(path.join(root, 'web/app.js'), 'utf8');
  for (const needle of ['setDrawerInert', 'trapFocusIn', 'focusInsideDrawer', 'syncDrawerAccessibility', "setAttribute('inert'", "setAttribute('aria-hidden', 'true')"]) {
    assert.ok(appSrcDrawer.includes(needle), `云端移动抽屉缺少焦点/背景隔离实现：${needle}`);
  }
  // T-90 P1 前置修复：C-01 1024–1199 覆盖式工作台（不挤压主区）；C-02 ≤480 移动紧凑布局（单行顶栏/8 段流程轨/压缩 Composer）
  for (const needle of ['isWbOverlayViewport', '(max-width:1199px)', 'wbDrawerOpen']) {
    assert.ok(appSrcDrawer.includes(needle), `云端工作台覆盖式抽屉缺少实现：${needle}`);
  }
  assert.equal(appSrcDrawer.includes('mobileWbOpen'), false, '覆盖式工作台状态应统一为 wbDrawerOpen');
  assert.ok(/@media \(max-width: 1199px\)\s*\{[\s\S]*?\.harness-env\s*\{\s*display:\s*none;[\s\S]*?\.workbench\s*\{[\s\S]*?position:\s*fixed/.test(paletteCss), '1024–1199 工作台应为 fixed 覆盖式抽屉，并隐藏环境徽标给标题让位');
  assert.ok(/@media \(max-width: 480px\)\s*\{[\s\S]*?#stepList\.steps\s*\{[\s\S]*?repeat\(8,[\s\S]*?#stepList \.step \.s-id, #stepList \.step \.s-label, #stepList \.step \.s-status\s*\{\s*display:\s*none/.test(paletteCss), '≤480 应折叠流程轨为 8 段紧凑进度条');
  assert.ok(/@media \(max-width: 480px\)\s*\{[\s\S]*?\.composer-route-note \.composer-route-text\s*\{\s*display:\s*none/.test(paletteCss), '≤480 应隐藏 Composer 长隐私说明文本（保留隐私入口按钮）');
  assert.ok(html.includes('class="composer-route-text"') && html.includes('id="btnPrivacyComposer"'), 'Composer 隐私说明需保留可折叠文本与隐私入口按钮');
  // T-90：证据↔主张交叉定位 / 复制引用 / 搜索筛选
  for (const id of ['wbCrosslinkBack', 'wbCrosslinkBackText', 'evTools', 'evSearch', 'evSearchClear', 'evFilterCategory', 'evFilterRelevance', 'evFilterReset', 'evFilterCount']) {
    assert.ok(html.includes(`id="${id}"`), `T-90 缺少云端交叉定位要素 #${id}`);
  }
  for (const needle of [
    '没有匹配的证据卡', '重置筛选', '全部类别', '真实公开来源', '演示语料', '全部相关度', '高相关', '中相关',
    '搜索标题、作者、年份、发表来源、DOI、URL、摘要、局限', '显示 0 / 0 张', '纯文本引用（手动复制）'
  ]) assert.ok(html.includes(needle), `T-90 云端证据工具栏/空态缺少：${needle}`);
  for (const needle of [
    'formatEvidenceCitation', 'matchEvidence', 'jumpToEvidence', 'jumpToClaim', 'goBackCrosslink', 'copyCitation', 'reapplyCrosslink',
    'is-crosslink-target', 'crosslink-flag', '已定位', '已复制', '复制失败', '未被主张引用', '关联主张 ',
    '查看证据', '查看主张 ', '仅分析产物，无证据卡', '无证据卡', '已返回主张 ', '已返回审稿发现 ', '已返回决定 ', '返回主张', '返回审稿发现', '返回决定'
  ]) assert.ok(html.includes(needle), `T-90 云端交叉定位实现缺少：${needle}`);
  for (const needle of ['DOI: ', 'AC-19', 'wbReturnFocus', 'evidenceQuery', 'evidenceCategory', 'evidenceRelevance']) {
    assert.ok(html.includes(needle), `T-90 云端复制引用/筛选实现缺少：${needle}`);
  }
  assert.ok(/@media \(max-width: 720px\)\s*\{[\s\S]*?\.ev-actions \.btn\s*\{\s*min-height:\s*40px/.test(paletteCss), 'T-90 移动端新控件触控高度应 ≥40px');
  assert.ok(/\.is-crosslink-target\s*\{[\s\S]*?outline:\s*2px solid #18181B/.test(paletteCss) && /\.crosslink-flag\s*\{/.test(paletteCss), 'T-90 高亮应有 2px 实色描边与已定位标记样式');
  // T-91：桌面工作台调宽手柄 + 页签键盘（与离线同名 aria/role；仅 ≥1200 可见；只内存）
  for (const needle of [
    'id="wbResizer"', 'role="separator"', 'aria-orientation="vertical"', 'aria-label="调整工作台宽度"', 'aria-controls="workbench"',
    'aria-valuemin="300"', 'aria-valuemax="560"', 'aria-valuenow="348"', 'aria-valuetext="348 像素"', 'wb-resizer-line', 'wb-resizer-grip'
  ]) assert.ok(html.includes(needle), `T-91 云端工作台调宽手柄缺少：${needle}`);
  for (const needle of [
    'WB_WIDTH_MIN = 300', 'WB_WIDTH_MAX = 560', 'WB_WIDTH_DEFAULT = 348', 'WB_KEY_STEP = 16', 'WB_KEY_SHIFT_STEP = 48',
    'isWbResizable', 'initWbResizer', 'applyWbWidth', 'setWbWidth', 'resetWbWidth', 'pointerdown', 'pointermove',
    'dblclick', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Spacebar', '(min-width:1200px)'
  ]) assert.ok(html.includes(needle), `T-91 云端工作台调宽/页签键盘缺少：${needle}`);
  for (const needle of [
    'min(var(--wb-width, 348px), calc(100vw - 664px))', '.wb-resizer', '.wb-resizer-line', '.wb-resizer-grip',
    'body.wb-resizing', '@media (min-width: 1200px)', '.app:not(.wb-open) .wb-resizer { display: none; }',
    '@container (max-width: 735px)'
  ]) assert.ok(paletteCss.includes(needle), `T-91 工作台调宽/窄中心规则缺少：${needle}`);
  assert.ok(appSrcDrawer.includes("ev.key !== 'Home' && ev.key !== 'End'") && appSrcDrawer.includes("ev.key === 'Home'"), 'T-91 页签需支持 Home/End 键盘导航');
  assert.ok(appSrcDrawer.includes("resizer.setAttribute('aria-valuenow', String(state.wbWidth))"), 'T-91 调宽后需同步 aria-valuenow');
  const offlineTpl = fs.readFileSync(path.join(root, 'src/ui/harness-template.html'), 'utf8');
  for (const shared of ['role="separator"', 'aria-orientation="vertical"', 'aria-label="调整工作台宽度"', 'aria-controls="workbench"', 'aria-valuemin="300"', 'aria-valuemax="560"', 'aria-valuenow="348"']) {
    assert.ok(offlineTpl.includes(shared) && html.includes(shared), `离线/云端工作台调宽 aria 应同名：${shared}`);
  }
  // T-91 规格对齐（W-01…W-16 / AC-01…AC-28）
  assert.ok(html.indexOf('id="gateClaims"') < html.indexOf('id="gateReview"') && html.indexOf('id="gateReview"') < html.indexOf('id="gateDecision"'), '闸门 DOM/焦点顺序应为 主张 → 审稿 → 决定（W-06）');
  for (const text of ['尚无证据卡', '运行并完成检索后，证据卡会逐字段显示在这里；缺失字段写「未提供」，不编造。', '尚无运行事件', '运行开始后，事件会按序号追加显示在这里。', '尚未导出文件', '尚未导出。完成人工闸门后，在「导出与回放」中确认导出 research-dossier.md / run-bundle.json / cloud-supplement.json。']) {
    assert.ok(html.includes(text), `工作台空态文案缺少（AC-21）：${text}`);
  }
  assert.equal(html.includes('title="工作台：证据 / 轨迹 / 产物"'), false, '工作台按钮 title 应与离线一致移除（AC-26）');
  for (const needle of ['effectiveWbMax', 'setWorkbenchTabOrder', "toggle.removeAttribute('aria-label')", "runStatus === 'waiting_human' ? '审稿阻断待处理'", "panel.scrollTop = 0", "state.wbTab = 'evidence'", "ev.key === 'End'", 'prefers-reduced-motion']) {
    assert.ok(html.includes(needle), `T-91 规格对齐实现缺少：${needle}`);
  }
  assert.ok(paletteCss.includes('background: #D4D4D8') && /wb-resizer:focus-visible \.wb-resizer-line.*width: 2px; background: #18181B/.test(paletteCss), 'T-91 调宽线默认 #D4D4D8 1px，focus-visible 2px #18181B（AC-01）');
  assert.ok(paletteCss.includes('.wb-empty-title'), 'T-91 空态标题样式缺少（AC-21）');
  for (const needle of [
    '云端增强', '需要联网与模型 Key', '模型输出仅作建议，不是证据', '不进入证据链',
    '云端模式需要联网与模型 Key',
    '隐私与数据流向', '提交内容会发送到云端服务端、检索源与模型提供方；不会写入公开仓库。',
    'Key 仅保存在服务端', '匿名会话 · 临时', '剩余 ', '模型预算 ', 'role="progressbar"',
    '连接中断，正在重连', '已暂停展示，服务端仍在运行', '暂停展示',
    '模型建议，非证据', '未解决缺口', 'HUMAN_GATE', '接受修改', '手动改写', '写理由覆盖',
    '人工覆盖，不算系统通过', 'type="password"', 'autocomplete="off"',
    'CLOUD · HARNESS', '科研 Agent', '6 个角色', '云端真实检索', '云端流程 · 7 阶段 + 人工闸门'
  ]) assert.ok(html.includes(needle), `云端前端缺少：${needle}`);
  // T-87：云端与离线 Harness 同一外壳；入口不再重复离线入口
  assert.equal(html.includes('id="offlineLink"'), false, '云端入口不得重复离线入口按钮');
  assert.equal(html.includes('href="/study-agent.html"'), false, '云端前端不得再出现离线入口链接');
  assert.equal(html.includes('离线演示无需联网与 Key'), false, '云端入口说明不得再提离线演示');
  // T-75：审稿发现类别中文化——可见徽标/缺口不暴露 overreach / no_evidence 等内部枚举
  assert.ok(html.includes("FINDING_CAT_LABEL = { overreach: '过度推断', no_evidence: '无依据', number_mismatch: '数字不一致', citation: '引用', limitation: '局限', methodology: '方法', other: '其他' }"), '云端前端应含审稿类别中文化映射');
  assert.equal(/mk\('span', 'badge', f\.category \|\| '—'\)/.test(html), false, '决策卡类别徽标不得直接输出英文枚举');
  assert.equal(/\+\s*' · '\s*\+\s*\(f\.category \|\| '—'\)/.test(html), false, '审稿发现徽标不得直接输出英文枚举');
  // T-76：云端可见文案不混用英文术语（open blocker / untrusted advisory / 单独 blocker）
  assert.ok(html.includes('存在待处理的阻断项时不得定稿'), '闸门提示应使用中文「待处理的阻断项」');
  assert.ok(html.includes('项阻断待处理'), '闸门摘要应使用中文「N 项阻断待处理」');
  assert.equal(/open blocker/.test(html), false, '云端前端不得出现 open blocker');
  assert.equal(/untrusted advisory/.test(html), false, '云端前端不得出现 untrusted advisory');
  // T-80：流式进度空闲态不再并列两枚「未开始」——阶段徽标改为「阶段：—」
  assert.ok(html.includes("setText('phaseChip', '阶段：—')"), '空闲态阶段徽标应为「阶段：—」');
  assert.equal(/setText\('phaseChip', '未开始'\)/.test(html), false, '阶段徽标不得在空闲态重复「未开始」');
  // T-81：云端模型调用状态/用途/原因/审稿消息枚举中文化
  assert.ok(html.includes("LLM_STATUS_LABEL = { ok: '成功', cache_hit: '缓存命中', degraded: '已降级', not_run: '未调用' }"), '云端应含模型调用状态中文化映射');
  assert.ok(html.includes("LLM_PURPOSE_LABEL = { advisory: '模型建议生成' }"), '云端应含模型调用用途中文化映射');
  assert.ok(html.includes("主张标为「' + (VERIFY_LABEL[k] || k) + '」且缺少证据/产物支持："), '审稿发现消息应本地化 needs_evidence 等枚举');
  assert.equal(/状态：' \+ llm\.status/.test(html), false, '模型状态行不得直接输出 cache_hit 等原始枚举');
  assert.equal(/c\.purpose \+ ' · ' \+ c\.status/.test(html), false, '模型调用留痕不得直接输出 advisory / cache_hit');
  assert.equal(/' · actor ' \+ d\.actor/.test(html), false, '人工决定记录不得输出 actor human:anonymous');
  // T-82：云端回放摘要与导出消息中文化（回放状态枚举 / 检查点 / 导出时间格式 / 字节千分位）
  assert.ok(html.includes("REPLAY_STATUS_LABEL = { consistent: '一致', inconsistent: '不一致', failed: '失败', not_checked: '未检查' }"), '云端应含回放状态中文化映射');
  assert.equal(/'、checkpoint ' \+/.test(html), false, '回放摘要不得直接输出 checkpoint');
  assert.equal(/'导出完成：' \+ res\.json\.exportedAt/.test(html), false, '导出消息不得直接输出原始 ISO 时间');
  assert.ok(html.includes('fmtExportTime(res.json.exportedAt)'), '导出消息应使用 fmtExportTime 格式化时间');
  assert.ok(html.includes("function fmtNumEn(n) { var v = Number(n); return isFinite(v) ? v.toLocaleString('en-US') : '—'; }") && html.includes("function fmtBytes(n) { return Number(n) >= 0 ? fmtNumEn(n) + ' B' : '—'; }") && html.includes('fmtBytes(bytes)'), '导出文件字节数应带千分位');
  // T-83：云端可见文案去英文残留（resetAt / supported / Workspace / Gate / llm_calls / final dossier）
  for (const forbidden of ['resetAt 为准', '草稿不得标 supported', 'Workspace 或 Gate', '（llm_calls）', 'final dossier']) {
    assert.equal(html.includes(forbidden), false, `云端前端不得出现：${forbidden}`);
  }
  assert.ok(html.includes('草稿不得标「已确认」'), '降级文案应使用中文核验状态「已确认」');
  assert.ok(html.includes('工作区或人工闸门'), '模型说明应使用中文「工作区或人工闸门」');
  // T-84：云端证据卡字段中文化（发表来源 / 去除 DOI 重复前缀 / 字段说明去英文）
  assert.equal(html.includes('来源 venue'), false, '证据卡字段不得出现「来源 venue」');
  assert.ok(html.includes('发表来源'), '证据卡应使用「发表来源」');
  assert.equal(html.includes("'DOI: ' + card.doi"), false, 'DOI 值不得与字段名重复');
  assert.ok(html.includes('证据卡逐字段展示标题、作者、年份、发表来源、DOI、URL、摘要、局限、类别、相关度'), '来源说明应使用中文字段名');
  // 禁止成功/绝对化口径
  for (const forbidden of ['全部通过', '成功保证', '首创', '世界顶尖', '全面领先']) {
    assert.equal(html.includes(forbidden), false, `云端前端不得包含：${forbidden}`);
  }
  // 不内联离线演示数据/密钥/检索地址
  assert.equal(html.includes('mission-demo-math-factors'), false, '云端前端不得内联离线演示数据');
  assert.equal(html.includes('"ev-001"'), false, '云端前端不得内联离线证据卡');
  assert.equal(html.includes('test-llm-key-not-real'), false);
  assert.equal(/replace-with-your-model-key/.test(html), false);
  assert.equal(html.includes('api.openalex.org'), false, '云端前端不得硬编码检索地址（由服务端适配器管理）');
  const appSource = fs.readFileSync(path.join(root, 'web/app.js'), 'utf8');
  assert.equal(/\.innerHTML\s*=/.test(appSource), false, '不可信内容不得用 innerHTML 拼接');

  // T-86：沿用 Harness 白色极简主题色板（与 src/ui/harness.css 一致）
  const css = fs.readFileSync(path.join(root, 'web/styles.css'), 'utf8');
  for (const token of ['#FFFFFF', '#FAFAFA', '#F4F4F5', '#E4E4E7', '#D4D4D8', '#18181B', '#3F3F46', '#5F5F6A', '#0F766E', '#92400E', '#DC2626', '#71717A']) {
    assert.equal(css.includes('#6B6B76'), false, 'T-98 对齐：不得保留旧辅助色 #6B6B76');
    assert.ok(css.includes(token), `styles.css 应使用 Harness 白色极简主题色 ${token}`);
  }
  assert.equal(css.includes('#090D13'), false, '不得保留暗色主题背景');
  assert.equal(css.includes('#7CB3FF'), false, '不得保留暗色主题浅蓝主色');
  assert.equal(css.includes('#3B82F6'), false, '不得保留暗色主题蓝色强调');
  assert.equal(css.includes('linear-gradient(135deg, #1D4ED8'), false, '主按钮不得使用蓝色渐变');

  // T-95：状态词统一与枚举本地化、空态/加载 aria、焦点与 reduced-motion
  for (const needle of ['STATE_COPY', 'humanizeVisibleText', 'sanitizeVisibleEnums', '等待人工决定', '运行失败', '已降级', '下一步：']) {
    assert.ok(html.includes(needle), `T-95 云端状态文案收口缺少：${needle}`);
  }
  assert.ok(html.includes('id="progressWrap" aria-busy="false"'), 'T-95 进度容器应有初始 aria-busy');
  for (const id of ['sourcesEmptyHint', 'traceEmptyHint', 'artifactsEmptyHint']) {
    assert.ok(new RegExp(`id="${id}"[^>]*role="status"[^>]*aria-live="polite"`).test(html), `T-95 空态 ${id} 应有 role=status 与 aria-live=polite`);
  }
  assert.ok(css.includes(':focus-visible') && css.includes('prefers-reduced-motion: reduce') && css.includes('#52525B'), 'T-95 焦点轮廓/禁用对比度/reduced-motion 缺少');

  // 仓库内 release/study-agent-cloud.html 必须与当前源构建结果一致
  const releaseCloudPath = path.join(root, 'release/study-agent-cloud.html');
  assert.ok(fs.existsSync(releaseCloudPath), '缺少 release/study-agent-cloud.html');
  const releaseHtml = fs.readFileSync(releaseCloudPath, 'utf8');
  assert.equal(releaseHtml, html, 'release/study-agent-cloud.html 不是当前 web/ 源的最新构建结果');

  // 构建后离线 release 指纹逐字节不变
  const offlineAfter = fs.readFileSync(offlinePath);
  assert.equal(offlineAfter.length, OFFLINE_BYTES);
  assert.equal(createHash('sha256').update(offlineAfter).digest('hex'), OFFLINE_SHA);
});
