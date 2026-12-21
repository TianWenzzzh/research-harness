(function () {
  'use strict';
  var STAGES = [
    { id: 'frame', phase: 'FRAME', name: '界定问题', role: 'conductor' },
    { id: 'scout', phase: 'SCOUT', name: '证据侦察', role: 'scout' },
    { id: 'design', phase: 'DESIGN', name: '研究设计', role: 'methodologist' },
    { id: 'analyze', phase: 'ANALYZE', name: '数据分析', role: 'analyst' },
    { id: 'draft', phase: 'DRAFT', name: '证据链草稿', role: 'synthesizer' },
    { id: 'review', phase: 'REVIEW', name: '审稿', role: 'reviewer' },
    { id: 'human_gate', phase: null, name: '人工闸门', role: 'human', kind: 'gate' },
    { id: 'finalize', phase: 'FINALIZE', name: '定稿与导出', role: 'conductor' }
  ];
  var ROLES = [
    { key: 'conductor', zh: '协调编排', en: 'Conductor', mono: '编', stages: ['frame', 'finalize'] },
    { key: 'scout', zh: '证据侦察', en: 'Scout', mono: '侦', stages: ['scout'] },
    { key: 'methodologist', zh: '研究设计', en: 'Methodologist', mono: '设', stages: ['design'] },
    { key: 'analyst', zh: '数据分析', en: 'Analyst', mono: '析', stages: ['analyze'] },
    { key: 'synthesizer', zh: '证据链草稿', en: 'Synthesizer', mono: '稿', stages: ['draft'] },
    { key: 'reviewer', zh: '审稿', en: 'Reviewer', mono: '审', stages: ['review'] }
  ];
  var STEP_STATUS_LABEL = {
    pending: '待运行', ready: '待运行', running: '运行中', waiting_human: '等待人工', done: '已完成', failed: '失败', timeout: '超时', skipped: '未运行'
  };
  var RUN_STATUS_LABEL = {
    queued: '连接中…', running: '运行中', waiting_human: '等待人工', done: '已完成', failed: '失败'
  };
  var PHASE_ZH = {
    frame: '界定问题', scout: '证据侦察', design: '研究设计', analyze: '数据分析', draft: '证据链草稿', review: '审稿', human_gate: '人工闸门', finalize: '定稿与导出',
    FRAME: '界定问题', SCOUT: '证据侦察', DESIGN: '研究设计', ANALYZE: '数据分析', DRAFT: '证据链草稿', REVIEW: '审稿', HUMAN_GATE: '人工闸门', FINALIZE: '定稿与导出'
  };
  var STATE_COPY = {
    loading: { label: '加载中', cls: '', title: '正在准备云端会话…', desc: '正在读取服务端 Key 状态与剩余额度，请稍候。', next: '加载完成后即可开始研究。' },
    idle: { label: '待运行', cls: '', title: '待运行', desc: '尚未开始本次研究。', next: '输入研究问题后点击「运行」' },
    connecting: { label: '连接中…', cls: '', title: '正在创建运行…', desc: '已收到研究问题，正在创建运行并连接事件流；完成后会按序号追加进度。', next: '正在创建运行并连接…' },
    running: { label: '运行中', cls: 'ok', title: '运行中', desc: '正在执行当前阶段；已完成阶段的结果已写入运行记录。', next: '运行中，事件按序号持续追加' },
    waiting_human: { label: '等待人工', cls: 'warn', title: '人工闸门', desc: 'Reviewer 拦下阻断项；逐项选择「接受修改 / 手动改写 / 写理由覆盖」后才能定稿。', next: '请处理人工闸门中的阻断项' },
    done: { label: '已完成', cls: 'ok', title: '已完成', desc: '研究档案已生成（含已验证内容、人工决定与未解决缺口）。', next: '已完成，可查看或导出研究档案' },
    failed: { label: '失败', cls: 'danger', title: '运行失败', desc: '本次运行未生成可定稿档案；原因与下一步见下方原因卡。', next: '运行失败；可调整后重试' },
    degraded: { label: '已降级', cls: 'warn', title: '已降级', desc: '已完成阶段与可用证据已保留；降级原因与缺口会随导出披露。', next: '已降级；不会显示为成功' }
  };
  var CATEGORY_LABEL = {
    real_public: '真实公开来源', demo_corpus: '演示语料', synthetic: '合成反例', user_provided: '用户提供', model_generated: '模型生成'
  };
  var RELEVANCE_LABEL = { high: '高相关', medium: '中相关', background: '背景', weak: '弱相关' };
  var WB_WIDTH_MIN = 300;
  var WB_WIDTH_MAX = 560;
  var WB_WIDTH_DEFAULT = 348;
  var WB_KEY_STEP = 16;
  var WB_KEY_SHIFT_STEP = 48;
  var VERIFY_LABEL = {
    supported: '已确认', weak: '证据较弱', needs_evidence: '需补证据', unsupported: '不支持', contradicted: '矛盾', not_checked: '未核验'
  };
  var SEVERITY_LABEL = { blocker: '阻断', major: '重要', minor: '提示' };
  var FINDING_CAT_LABEL = { overreach: '过度推断', no_evidence: '无依据', number_mismatch: '数字不一致', citation: '引用', limitation: '局限', methodology: '方法', other: '其他' };
  var ACTION_LABEL = { accept_fix: '接受修改', edit: '手动改写', override: '写理由覆盖', request_more: '请求补充' };
  var DEGRADE_LABEL = {
    NO_LLM_KEY: '未配置模型 Key，已跳过模型建议（确定性流程照常）',
    LLM_NOT_CONFIGURED: '模型未配置完整，已跳过模型建议',
    LLM_BUDGET_EXCEEDED: '模型每日预算已耗尽，已熔断模型调用',
    RETRIEVAL_BUDGET_EXCEEDED: '每日检索预算已耗尽，已跳过上游检索',
    LLM_TIMEOUT: '模型调用超时，已降级',
    LLM_ERROR: '模型调用失败，已降级',
    RETRIEVAL_PARTIAL: '部分检索来源失败或为空，已使用可用来源继续',
    RETRIEVAL_EMPTY: '所有检索来源均返回空结果',
    RETRIEVAL_FAILED: '所有检索来源均失败',
    OFFLINE_DEMO_FALLBACK: '检索不可用：已降级为离线内置演示（演示语料不代表真实文献）',
    TITLE_ONLY_EVIDENCE: '部分证据卡仅有题录（无摘要），不足以支撑具体结论'
  };
  var LLM_STATUS_LABEL = { ok: '成功', cache_hit: '缓存命中', degraded: '已降级', not_run: '未调用' };
  var LLM_PURPOSE_LABEL = { advisory: '模型建议生成' };
  var LLM_REASON_LABEL = {
    NO_LLM_KEY: '未配置模型 Key', LLM_NOT_CONFIGURED: '模型未配置完整', LLM_BUDGET_EXCEEDED: '模型每日预算已耗尽',
    LLM_TIMEOUT: '模型调用超时', LLM_ERROR: '模型调用失败'
  };
  var REPLAY_STATUS_LABEL = { consistent: '一致', inconsistent: '不一致', failed: '失败', not_checked: '未检查' };
  function actorLabel(actor) {
    var s = String(actor == null ? '' : actor);
    if (!s) return '—';
    if (s === 'human:anonymous') return '你（匿名会话）';
    if (s.indexOf('human:') === 0) return '人工（' + s.slice(6) + '）';
    return s;
  }
  function idOrdinal(id) {
    var m = String(id == null ? '' : id).match(/(\d+)\s*$/);
    return m ? String(parseInt(m[1], 10)) : String(id == null ? '' : id);
  }
  function humanizeVisibleText(value) {
    var s = value === undefined || value === null ? '' : String(value);
    if (!s) return s;
    return s
      .replace(/human:anonymous/g, '你（匿名会话）')
      .replace(/human:owner/g, '你（人工）')
      .replace(/\buntrusted\b/gi, '未信任')
      .replace(/\bneeds_evidence\b/g, '需补证据')
      .replace(/\bcache_hit\b/g, '缓存命中')
      .replace(/\boverreach\b/g, '过度推断')
      .replace(/\bstep_started\b/g, '阶段开始')
      .replace(/\bstep_finished\b/g, '阶段完成')
      .replace(/\bstep_failed\b/g, '阶段失败')
      .replace(/\bgate_waiting\b/g, '等待人工决定')
      .replace(/\bgate_decided\b/g, '人工决定已记录')
      .replace(/\bfinding_created\b/g, '审稿发现')
      .replace(/\brun_finished\b/g, '运行结束')
      .replace(/\brun_started\b/g, '运行开始')
      .replace(/\btool_called\b/g, '工具调用')
      .replace(/\bartifact_created\b/g, '产物生成')
      .replace(/\bHUMAN_GATE\b/g, '人工闸门')
      .replace(/\bFINALIZE\b/g, '定稿与导出')
      .replace(/\bFRAME\b/g, '界定问题')
      .replace(/\bSCOUT\b/g, '证据侦察')
      .replace(/\bDESIGN\b/g, '研究设计')
      .replace(/\bANALYZE\b/g, '数据分析')
      .replace(/\bDRAFT\b/g, '证据链草稿')
      .replace(/\bREVIEW\b/g, '审稿')
      .replace(/\bpairwise_complete\b/g, '成对完整')
      .replace(/\bopen\s+blocker\b/g, '待处理阻断项')
      .replace(/\bmajor\/minor\b/g, '重要/提示')
      .replace(/\bweak\b/g, '证据较弱');
  }
  function phaseZh(phase) {
    if (!phase) return '阶段';
    var key = String(phase);
    return PHASE_ZH[key] || PHASE_ZH[key.toLowerCase()] || humanizeVisibleText(key);
  }
  function sanitizeVisibleEnums(root) {
    if (!root) return;
    var skipTags = { TEXTAREA: 1, INPUT: 1, SCRIPT: 1, STYLE: 1, OPTION: 1 };
    if (root.nodeType === 1 || root.nodeType === 11) {
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      var nodes = [];
      var cur;
      while ((cur = walker.nextNode())) nodes.push(cur);
      nodes.forEach(function (n) {
        var p = n.parentElement;
        if (!p || skipTags[p.tagName]) return;
        if (p.closest && p.closest('#exportPreviewText')) return;
        var nv = humanizeVisibleText(n.nodeValue);
        if (nv !== n.nodeValue) n.nodeValue = nv;
      });
      var els = root.querySelectorAll ? root.querySelectorAll('[title],[aria-label],[aria-description],[aria-valuetext]') : [];
      Array.prototype.forEach.call(els, function (el) {
        if (el.closest && el.closest('#exportPreviewText')) return;
        ['title', 'aria-label', 'aria-description', 'aria-valuetext'].forEach(function (attr) {
          var v = el.getAttribute(attr);
          if (!v) return;
          var nv = humanizeVisibleText(v);
          if (nv !== v) el.setAttribute(attr, nv);
        });
      });
    }
  }
  var state = {
    session: null,
    quota: null,
    features: { llmConfigured: false, retrievalProviders: [], degradeToDemo: true },
    keyConfigured: false,
    view: 'entry',
    sessionLoading: false,
    creatingRun: false,
    runId: null,
    snapshot: null,
    lastQuestion: '',
    lastContext: '',
    steps: initialSteps(),
    lastSeq: 0,
    seenSeqs: {},
    eventLog: [],
    lastEventInfo: null,
    lastEventAt: 0,
    runStartedAt: 0,
    streamAbort: null,
    streamActive: false,
    reconnectAttempt: 0,
    reconnectTimer: null,
    streamFailed: false,
    timedOut: false,
    waitNotice: '',
    displayPaused: false,
    refreshTimer: null,
    refreshInFlight: false,
    requestId: '',
    createRequestId: '',
    decisionDraft: {},
    focusedAlertIds: {},
    degradeAnnounced: {},
    exportUrls: [],
    modalTrigger: null,
    keyBusy: false,
    entryKeyError: false,
    entryQuotaShown: false,
    busy: false,
    toastTimer: null,
    privacyTrigger: null,
    timer: null,
    tickCount: 0,
    wbOpen: false,
    wbDrawerOpen: false,
    sidebarOpen: false,
    wbTab: 'evidence',
    evidenceView: 'evidences',
    claimVerifyFilter: 'all',
        evidenceQuery: '',
    evidenceCategory: 'all',
    evidenceRelevance: 'all',
    crosslink: null,
    wbReturnFocus: null,
    copyTimers: {},
    wbWidth: WB_WIDTH_DEFAULT,
    exportConfirmOpen: false,
    exportBusy: false,
    lastExport: null,
    exportPreviewFile: null,
    exportPreviewTrigger: null,
    exportPreviewModalOpen: false,
    exportPreviewPreExport: false,
    exportPreviewBusy: false,
    exportPreviewData: null,
    exportCopyTimers: {},
    wbReplayOpen: false,
    modalInertActive: false
  };
  function byId(id) { return document.getElementById(id); }
  function mk(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = humanizeVisibleText(text);
    return el;
  }
  function clear(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }
  function append(parent) {
    for (var i = 1; i < arguments.length; i += 1) {
      var child = arguments[i];
      if (child === null || child === undefined || child === false) continue;
      if (Array.isArray(child)) { append.apply(null, [parent].concat(child)); continue; }
      parent.appendChild(typeof child === 'string' ? document.createTextNode(humanizeVisibleText(child)) : child);
    }
    return parent;
  }
  function setText(id, text) {
    var el = byId(id);
    if (!el) return;
    var v = humanizeVisibleText(text === undefined || text === null ? '' : text);
    el.textContent = v;
    if (id === 'runMeta' || id === 'stageNow' || id === 'latestEvent' || id === 'cloudTitle') {
      if (v) el.title = v; else el.removeAttribute('title');
    }
  }
  function announce(text) { var el = byId('announcer'); if (el) el.textContent = humanizeVisibleText(text); }
  function toast(text) {
    var el = byId('toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }
  function shortHash(value, keep) {
    var text = String(value || '');
    var n = keep || 16;
    if (text.length <= n + 4) return text;
    return text.slice(0, n) + '…' + text.slice(-4);
  }
  function safeHttpUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    try {
      var u = new URL(value.trim());
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
      return u.toString();
    } catch (e) { return null; }
  }
  function extLink(href, text, aria) {
    var url = safeHttpUrl(href);
    if (!url) return null;
    var a = mk('a', null, text || url);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (aria) a.setAttribute('aria-label', aria);
    return a;
  }
  function fmtTime(value) {
    if (!value) return '—';
    var d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    try { return d.toLocaleString('zh-CN', { hour12: false }); } catch (e) { return d.toISOString(); }
  }
  function fmtTokens(n) {
    var v = Number(n);
    if (!isFinite(v) || v < 0) v = 0;
    if (v >= 1000) {
      var k = v / 1000;
      var s = k >= 10 ? k.toFixed(0) : k.toFixed(1).replace(/\.0$/, '');
      return s + 'k';
    }
    return String(Math.round(v));
  }
  function initialSteps() {
    return STAGES.map(function (s) {
      return { id: s.id, phase: s.phase, role: s.role, kind: s.kind || 'phase', status: 'pending' };
    });
  }
  function nowMs() { return Date.now(); }
  function api(path, options) {
    var opts = options || {};
    var headers = Object.assign({ 'Accept': 'application/json' }, opts.headers || {});
    var init = { method: opts.method || 'GET', headers: headers, credentials: 'same-origin', cache: 'no-store' };
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    return fetch(path, init).then(function (res) {
      var rid = res.headers.get('x-request-id');
      if (rid) state.requestId = rid;
      return res.text().then(function (text) {
        var json = null;
        try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
        return { ok: res.ok, status: res.status, headers: res.headers, json: json, text: text };
      });
    });
  }
  function renderQuota() {
    var q = state.quota;
    var runsEl = byId('quotaRuns');
    var tokensEl = byId('quotaTokens');
    var compEl = byId('composerQuota');
    var prog = byId('tokenProgress');
    var fill = byId('tokenProgressFill');
    if (state.sessionLoading) {
      if (runsEl) runsEl.textContent = '额度读取中…';
      if (tokensEl) tokensEl.textContent = '预算读取中…';
      if (runsEl) runsEl.className = 'quota-strong';
      if (compEl) { compEl.textContent = '额度读取中…'; compEl.title = '正在读取服务端额度与模型预算'; }
      if (prog) prog.setAttribute('aria-valuetext', '模型预算加载中');
      return;
    }
    if (!q || !q.runs) {
      setText('quotaRuns', '剩余 --/3 次');
      setText('quotaTokens', '模型预算 -- / 20k tokens');
      if (runsEl) runsEl.className = 'quota-strong';
      if (compEl) compEl.textContent = '剩余 --/3 次 · 预算 -- / 20k tokens';
      return;
    }
    var runLimit = q.runs.limit;
    var runRemain = q.runs.remaining;
    var tokens = q.tokens || { limit: 20000, used: 0, remaining: 20000, resetAt: q.runs.resetAt };
    var tokLimit = tokens.limit;
    var tokUsed = tokens.used || 0;
    var tokRemain = Math.max(0, tokLimit - tokUsed);
    if (runsEl) {
      runsEl.textContent = '剩余 ' + runRemain + '/' + runLimit + ' 次';
      runsEl.className = 'quota-strong' + (runRemain <= 0 ? ' quota-danger' : (runRemain <= 1 ? ' quota-warn' : ''));
    }
    if (tokensEl) tokensEl.textContent = '模型预算 ' + fmtTokens(tokUsed) + ' / ' + fmtTokens(tokLimit) + ' tokens';
    if (compEl) {
      compEl.textContent = '剩余 ' + runRemain + '/' + runLimit + ' 次 · 预算 ' + fmtTokens(tokUsed) + ' / ' + fmtTokens(tokLimit) + ' tokens';
      compEl.title = '剩余 ' + runRemain + '/' + runLimit + ' 次 · 模型预算 ' + fmtTokens(tokUsed) + ' / ' + fmtTokens(tokLimit) + ' tokens';
    }
    var pct = tokLimit > 0 ? Math.max(0, Math.min(100, Math.round((tokRemain / tokLimit) * 100))) : 0;
    if (prog) {
      prog.setAttribute('aria-valuenow', String(pct));
      prog.setAttribute('aria-valuetext', '剩余 ' + fmtTokens(tokRemain) + ' / ' + fmtTokens(tokLimit) + ' tokens');
      prog.setAttribute('aria-valuemax', '100');
      prog.setAttribute('aria-valuemin', '0');
      prog.className = 'token-progress' + (runRemain <= 0 || tokRemain <= 0 ? ' exhausted' : ((runRemain <= 1 || (tokLimit > 0 && tokRemain / tokLimit <= 0.2)) ? ' low' : ''));
    }
    if (fill) fill.style.width = pct + '%';
    var exhausted = runRemain <= 0 || tokRemain <= 0;
    var low = !exhausted && (runRemain <= 1 || (tokLimit > 0 && tokRemain / tokLimit <= 0.2));
    var note = byId('quotaExhaustedNote');
    if (note) {
      if (exhausted) {
        note.hidden = false;
        note.className = 'quota-warning';
        note.textContent = '本次会话额度已用尽：额度将在 ' + fmtTime(q.runs.resetAt) + ' 重置；按钮已禁用，可导出已有证据。';
      } else if (low) {
        note.hidden = false;
        note.className = 'quota-warning warn';
        note.textContent = '剩余次数不足：再运行 1 次后将进入等待。额度将在 ' + fmtTime(q.runs.resetAt) + ' 重置。';
      } else {
        note.hidden = true;
        note.textContent = '';
      }
    }
    var btn = byId('btnCloudRun');
    if (btn) {
      var running = state.snapshot && ['queued', 'running', 'waiting_human'].indexOf(state.snapshot.run.status) >= 0;
      btn.disabled = Boolean(state.busy || state.creatingRun || exhausted || running || !state.keyConfigured);
      if (exhausted) btn.setAttribute('aria-describedby', 'quotaExhaustedNote');
      else btn.removeAttribute('aria-describedby');
    }
    if (state.view === 'entry') updateEntryButtons();
  }
  function updateEntryButtons() {
    var chip = byId('keyStatusChip');
    var primary = byId('btnPrimaryAction');
    var keyBtn = byId('btnOpenKeyFromStatus');
    var q = state.quota;
    var exhausted = Boolean(q && ((q.runs && q.runs.remaining <= 0) || (q.tokens && q.tokens.remaining <= 0)));
    if (state.sessionLoading) {
      if (chip) { chip.textContent = '读取中…'; chip.className = 'chip'; }
      if (keyBtn) keyBtn.className = 'link-btn';
      if (primary) { primary.textContent = '加载中…'; primary.disabled = true; primary.removeAttribute('aria-describedby'); }
      return;
    }
    if (chip) {
      chip.textContent = state.keyConfigured ? '已配置 · 服务端会话' : '未配置 Key';
      chip.className = 'chip ' + (state.keyConfigured ? 'ok' : 'warn');
    }
    if (keyBtn) keyBtn.className = state.keyConfigured ? 'link-btn' : 'btn secondary';
    if (primary) {
      primary.textContent = state.keyConfigured ? '开始云端研究' : '配置模型 Key';
      primary.disabled = Boolean(state.keyConfigured && exhausted);
      if (state.keyConfigured && exhausted) primary.setAttribute('aria-describedby', 'entryQuotaNote');
      else primary.removeAttribute('aria-describedby');
    }
    renderEntryDegrade();
  }
  function applySessionLoadingUi(active) {
    state.sessionLoading = Boolean(active);
    var ev = byId('entryView');
    if (ev) ev.setAttribute('aria-busy', active ? 'true' : 'false');
    if (active) {
      var status = byId('cloudStatus');
      if (status) { status.textContent = '加载中'; status.className = 'chip'; }
      var s = byId('streamStateChip');
      if (s) { s.textContent = '加载中'; s.className = 'chip'; }
      renderQuota();
      updateEntryButtons();
      var ed = byId('entryDegrade');
      if (ed) clear(ed);
    } else {
      updateEntryButtons();
      renderQuota();
      renderProgress();
    }
  }
  function renderPrivacy(open) {
    var panel = byId('privacyDetails');
    if (!panel) return;
    panel.hidden = !open;
    ['btnPrivacyTop', 'btnPrivacyEntry', 'btnPrivacyComposer'].forEach(function (id) {
      var b = byId(id);
      if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  function togglePrivacy(trigger) {
    var panel = byId('privacyDetails');
    var isHidden = panel.hidden;
    if (isHidden) {
      state.privacyTrigger = trigger || state.privacyTrigger;
      renderPrivacy(true);
      var closeBtn = byId('btnPrivacyClose');
      if (closeBtn) closeBtn.focus();
    } else {
      renderPrivacy(false);
      if (state.privacyTrigger && typeof state.privacyTrigger.focus === 'function') state.privacyTrigger.focus();
    }
  }
function apiSession(){var p=window.__sp;if(p){window.__sp=null;return p.then(function(r){if(!r)throw new Error('SESSION_FAILED');var id=r.headers&&r.headers.get?r.headers.get('x-request-id'):null;if(id)state.requestId=id;return r;});}return api('/api/session');}
  function loadSession() {
    return apiSession().then(function (res) {
      if (!res.ok || !res.json) throw new Error('SESSION_FAILED');
      state.session = res.json;
      state.quota = res.json.quota;
      state.features = res.json.features || state.features;
      var serverConfigured = Boolean(state.features.llmConfigured);
      state.keyConfigured = serverConfigured;
      var banner = byId('cloudUnavailableBanner');
      if (banner) { banner.hidden = true; clear(banner); }
      applySessionLoadingUi(false);
      updateWorkspaceKeyState();
    }).catch(function () {
      state.keyConfigured = false;
      var banner = byId('cloudUnavailableBanner');
      if (banner) {
        banner.hidden = false;
        clear(banner);
        append(banner, mk('strong', null, '云端服务暂时不可用'), mk('span', null, ' 当前不显示成功状态；请稍后重试。'));
      }
      applySessionLoadingUi(false);
    });
  }
  function updateWorkspaceKeyState() {
    if (state.view !== 'workspace') return;
    if (!state.keyConfigured) {
    }
    renderQuota();
  }
  function modalFocusables() {
    var modal = byId('keyModal');
    if (!modal) return [];
    return Array.prototype.slice.call(modal.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'))
      .filter(function (el) { return !el.disabled && !el.hidden && el.offsetParent !== null; });
  }
  function openKeyModal(trigger) {
    state.modalTrigger = trigger || document.activeElement;
    var modal = byId('keyModal');
    var input = byId('keyInput');
    var err = byId('keyError');
    if (err) { err.hidden = true; err.textContent = ''; }
    if (input) { input.value = ''; input.removeAttribute('aria-invalid'); }
    modal.hidden = false;
    setAppModalInert(true);
    state.entryKeyError = false;
    setTimeout(function () { if (input) input.focus(); }, 0);
  }
  function closeKeyModal() {
    var modal = byId('keyModal');
    var input = byId('keyInput');
    if (input) input.value = '';
    modal.hidden = true;
    setAppModalInert(Boolean(state.exportConfirmOpen || state.exportPreviewModalOpen));
    state.entryKeyError = false;
    var trigger = state.modalTrigger;
    state.modalTrigger = null;
    if (trigger && typeof trigger.focus === 'function') trigger.focus();
  }
  function checkKeyStatus() {
    if (state.keyBusy) return;
    var input = byId('keyInput');
    var err = byId('keyError');
    if (!err) return;
    if (input) input.value = '';
    state.keyBusy = true;
    var notConfiguredMsg = '服务端尚未配置可用的模型 Key；请由服务端设置后重试。';
    api('/api/session').then(function (res) {
      state.keyBusy = false;
      if (res.ok && res.json && res.json.features && res.json.features.llmConfigured) {
        state.session = res.json;
        state.quota = res.json.quota;
        state.features = res.json.features;
        state.keyConfigured = true;
        state.entryKeyError = false;
        err.hidden = true;
        err.textContent = '';
        if (input) input.removeAttribute('aria-invalid');
        renderQuota();
        closeKeyModal();
        updateEntryButtons();
        toast('已配置 · 服务端会话');
        announce('服务端已配置模型 Key');
      } else {
        state.keyConfigured = false;
        state.entryKeyError = true;
        err.hidden = false;
        err.textContent = notConfiguredMsg;
        if (input) input.setAttribute('aria-invalid', 'true');
        if (input) input.focus();
        updateEntryButtons();
        announce(notConfiguredMsg);
      }
    }).catch(function () {
      state.keyBusy = false;
      err.hidden = false;
      err.textContent = notConfiguredMsg;
      if (input) input.setAttribute('aria-invalid', 'true');
      if (input) input.focus();
    });
  }
  function trapModalKeydown(ev) {
    var modal = byId('keyModal');
    if (!modal || modal.hidden) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closeKeyModal();
      return;
    }
    if (ev.key !== 'Tab') return;
    var list = modalFocusables();
    if (list.length === 0) return;
    var first = list[0];
    var last = list[list.length - 1];
    var active = document.activeElement;
    if (ev.shiftKey) {
      if (active === first || !modal.contains(active)) { ev.preventDefault(); last.focus(); }
    } else if (active === last) {
      ev.preventDefault();
      first.focus();
    }
  }
  function buildDegradeCards(snapshot, opts) {
    opts = opts || {};
    var cards = [];
    var run = snapshot && snapshot.run ? snapshot.run : null;
    var reasons = run && Array.isArray(run.degradeReasons) ? run.degradeReasons : [];
    var gaps = run && Array.isArray(run.gaps) ? run.gaps : [];
    var llm = snapshot ? snapshot.llm : null;
    var llmCalls = snapshot && Array.isArray(snapshot.llmCalls) ? snapshot.llmCalls : [];
    var evidenceCards = snapshot && Array.isArray(snapshot.evidenceCards) ? snapshot.evidenceCards : [];
    var artifacts = snapshot && Array.isArray(snapshot.artifacts) ? snapshot.artifacts : [];
    var session = snapshot && Array.isArray(snapshot.session) ? snapshot.session : [];
    var hasContent = artifacts.length > 0 || evidenceCards.length > 0;
    var hasAny = hasContent || session.length > 0;
    var lastSeq = state.lastSeq || 0;
    var retryText = state.reconnectAttempt || 0;
    var exhausted = Boolean(state.quota && ((state.quota.runs && state.quota.runs.remaining <= 0) || (state.quota.tokens && state.quota.tokens.remaining <= 0)));
    var errorCode = (run && run.error && run.error.code) || (llm && llm.errorCode) || '';
    var lastCall = llmCalls.length > 0 ? llmCalls[llmCalls.length - 1] : null;
    var httpCode = '';
    if (lastCall && lastCall.errorCode) {
      var m = String(lastCall.errorCode).match(/HTTP[_-]?(\d{3})/);
      if (m) httpCode = m[1];
    }
    if (!httpCode) {
      for (var i = 0; i < gaps.length; i += 1) {
        var gm = String(gaps[i].message || '').match(/HTTP\s*(\d{3})/);
        if (gm) { httpCode = gm[1]; break; }
      }
    }
    var quotaExhausted = Boolean(opts.quotaExhausted || (exhausted && !(run && ['queued', 'running', 'waiting_human'].indexOf(run.status) >= 0)));
    var noKey = reasons.indexOf('NO_LLM_KEY') >= 0 || reasons.indexOf('LLM_NOT_CONFIGURED') >= 0 || (llm && llm.status === 'degraded' && (llm.reason === 'NO_LLM_KEY' || llm.reason === 'LLM_NOT_CONFIGURED')) || /HTTP[_-]?401|HTTP[_-]?403/.test(String(errorCode || (llmCalls[0] && llmCalls[0].errorCode) || ''));
    var retrievalEmpty = (run && run.status === 'failed' && errorCode === 'INSUFFICIENT_EVIDENCE') || reasons.indexOf('RETRIEVAL_EMPTY') >= 0 || reasons.indexOf('RETRIEVAL_BUDGET_EXCEEDED') >= 0;
    var budget = reasons.indexOf('LLM_BUDGET_EXCEEDED') >= 0 || reasons.indexOf('RETRIEVAL_BUDGET_EXCEEDED') >= 0 || quotaExhausted;
    var upstream = reasons.indexOf('LLM_ERROR') >= 0 || reasons.indexOf('LLM_TIMEOUT') >= 0 || reasons.indexOf('RETRIEVAL_FAILED') >= 0;
    var techBase = function (code) {
      return {
        errorCode: code || errorCode || '—',
        requestId: state.requestId || state.createRequestId || '—',
        seq: lastSeq,
        attempts: retryText || (lastCall && lastCall.attempts) || 0
      };
    };
    var exportExit = {
      label: '导出已有证据',
      action: 'export-existing',
      disabled: !hasContent,
      description: hasContent ? '' : '暂无可导出的证据'
    };
    var retryExit = {
      label: '重试',
      action: 'retry-run',
      disabled: exhausted || !state.keyConfigured,
      description: exhausted ? '额度已用尽，等待重置后再试' : (!state.keyConfigured ? '需要先配置模型 Key' : '')
    };
    var editExit = { label: '修改问题/检索词后重试', action: 'edit-question' };
    var viewExit = { label: '查看已有证据', action: 'scroll-evidence', disabled: !hasAny, description: hasAny ? '' : '暂无已有证据' };
    var configKeyExit = { label: '配置模型 Key', action: 'open-key' };
    if (state.entryKeyError || opts.entryKeyError) {
      cards.push({
        id: 'degrade-no-key-entry',
        severity: 'danger',
        role: 'alert',
        chip: '未配置 Key',
        title: '未配置模型 Key',
        reason: '云端增强需要可用的模型 Key；未配置时不能启动模型辅助。你可以配置 Key 后重试。',
        retained: '已保留输入/问题；未启动运行，不显示成功。',
        exits: exhausted ? [{ label: '等待重置（' + fmtTime(state.quota && state.quota.runs ? state.quota.runs.resetAt : '') + '）', kind: 'disabled' }, exportExit] : [configKeyExit, retryExit],
        tech: techBase('NO_LLM_KEY')
      });
    }
    if (quotaExhausted && !state.entryKeyError) {
      var resetAt = state.quota && state.quota.runs ? state.quota.runs.resetAt : '';
      cards.push({
        id: 'degrade-budget-quota',
        severity: 'danger',
        role: 'alert',
        chip: '已停止',
        title: '本次会话额度已用尽',
        reason: '匿名会话的运行次数或模型预算已用尽。已产生的证据与产物仍可查看和导出；你可以在 ' + fmtTime(resetAt) + ' 后重试。',
        retained: hasContent ? '已完成阶段的证据/草稿/审稿/轨迹已保留；未完成阶段不会标为完成。' : '已保留输入/问题；未启动新的运行，不显示成功。',
        exits: [
          { label: '等待重置（' + fmtTime(resetAt) + '）', kind: 'disabled', description: '重置时间以服务端为准' },
          exportExit,
          viewExit
        ],
        tech: techBase('BUDGET_EXHAUSTED')
      });
    } else if (budget) {
      cards.push({
        id: 'degrade-budget',
        severity: 'danger',
        role: 'alert',
        chip: '已停止',
        title: '本次会话额度已用尽',
        reason: (run && ['running', 'waiting_human'].indexOf(run.status) >= 0 ? '本次运行已停止：模型预算已用尽。已完成的阶段与产物已保留。' : '匿名会话的运行次数或模型预算已用尽。已产生的证据与产物仍可查看和导出；你可以在 ' + fmtTime(state.quota && state.quota.runs ? state.quota.runs.resetAt : '') + ' 后重试。'),
        retained: hasAny ? '已完成阶段的证据/草稿/审稿/轨迹已保留；未完成阶段标为未运行（预算耗尽）。' : '已保留输入/问题；不自动重试扣费，不显示成功。',
        exits: [
          { label: '等待重置（' + fmtTime(state.quota && state.quota.runs ? state.quota.runs.resetAt : '') + '）', kind: 'disabled' },
          exportExit,
          viewExit
        ],
        tech: techBase('LLM_BUDGET_EXCEEDED')
      });
    }
    if (noKey && !state.entryKeyError && !quotaExhausted) {
      var keyHttpInvalid = /HTTP[_-]?401|HTTP[_-]?403/.test(String(errorCode || (llmCalls[0] && llmCalls[0].errorCode) || ''));
      cards.push({
        id: 'degrade-no-key',
        severity: 'danger',
        role: 'alert',
        chip: '已降级',
        title: keyHttpInvalid ? '模型 Key 无效或已过期' : '未配置模型 Key',
        reason: '云端增强需要可用的模型 Key；未配置时不能启动模型辅助。你可以配置 Key 后重试。',
        retained: hasContent ? '已保留输入/问题与已产生的证据；模型未参与证据链，不显示成功。' : '已保留输入/问题；确定性证据门控照常运行，不显示成功。',
        exits: [configKeyExit, exportExit],
        tech: techBase('NO_LLM_KEY')
      });
    }
    if (retrievalEmpty && !quotaExhausted) {
      cards.push({
        id: 'degrade-retrieval-empty',
        severity: 'danger',
        role: 'alert',
        chip: '已降级',
        title: '未检索到可核验来源',
        reason: '本次检索没有返回可引用的真实来源。系统不会用模型记忆补造证据；你可以调整问题/检索词后重试，或导出已有内容并明确标注「未解决缺口」。',
        retained: hasContent ? '检索日志、已有证据卡/产物与未解决缺口已保留；模型建议（如有）标为模型建议，非证据；草稿不得标「已确认」。' : '已保留问题/检索词；未编造来源，不显示检索成功。',
        exits: [editExit, Object.assign({}, retryExit, { label: '重试运行' }), exportExit],
        tech: techBase(errorCode || 'RETRIEVAL_EMPTY')
      });
    }
    if (upstream && !retrievalEmpty && !quotaExhausted) {
      var isTimeout = reasons.indexOf('LLM_TIMEOUT') >= 0 || state.timedOut;
      var title = isTimeout
        ? '上游响应超时（已等待 90 秒）'
        : '上游服务暂时不可用' + (httpCode ? '（HTTP ' + httpCode + '）' : '');
      cards.push({
        id: 'degrade-upstream',
        severity: 'danger',
        role: 'alert',
        chip: isTimeout ? '未完成' : '已降级',
        title: title,
        reason: '已收到的证据与产物已保留。你可以重试，或导出已有证据。',
        retained: hasContent ? '已收到事件对应的阶段/证据/草稿已保留；未完成阶段保持真实状态（不标为完成）。' : '已保留输入/问题；不把未完成阶段标完成，不自动无限重试。',
        exits: [retryExit, exportExit],
        tech: techBase(isTimeout ? 'LLM_TIMEOUT' : (httpCode ? 'HTTP_' + httpCode : 'UPSTREAM_ERROR'))
      });
    }
    if (state.streamFailed && !upstream) {
      cards.push({
        id: 'degrade-stream-failed',
        severity: 'danger',
        role: 'alert',
        chip: '未完成',
        title: '连接失败：未能恢复流式进度。已收到的证据与产物已保留。',
        reason: '已收到的证据与产物已保留。你可以重试，或导出已有证据。',
        retained: hasContent ? '已收到第 ' + lastSeq + ' 条之前的证据与产物已保留；阶段保持最后真实状态。' : '已保留输入/问题；阶段保持最后真实状态，不显示成功。',
        exits: [retryExit, exportExit],
        tech: techBase('STREAM_RECONNECT_FAILED')
      });
    }
    if (state.timedOut && !upstream) {
      cards.push({
        id: 'degrade-timeout',
        severity: 'danger',
        role: 'alert',
        chip: '未完成',
        title: '上游响应超时（已等待 90 秒）',
        reason: '已收到的证据与产物已保留。你可以重试，或导出已有证据。',
        retained: hasContent ? '已收到第 ' + lastSeq + ' 条之前的证据与产物已保留；阶段保持最后真实状态。' : '已保留输入/问题；阶段保持最后真实状态，不显示成功。',
        exits: [retryExit, exportExit],
        tech: techBase('STAGE_TIMEOUT')
      });
    }
    if (cards.length === 0 && run && run.degraded) {
      cards.push({
        id: 'degrade-generic',
        severity: 'warn',
        role: 'status',
        chip: '已降级',
        title: '已降级：部分检索来源或证据信息受限',
        reason: (reasons.map(function (r) { return DEGRADE_LABEL[r] || r; }).join('；') || '本次运行存在降级/缺口；未伪装成功。'),
        retained: hasContent ? '已收到的证据与产物已保留；未解决缺口与降级原因已公开披露。' : '已保留输入/问题；不显示成功。',
        exits: [retryExit, exportExit],
        tech: techBase('')
      });
    }
    return cards;
  }
  function renderDegradeCardsInto(container, cards, opts) {
    opts = opts || {};
    if (!container) return;
    var active = document.activeElement;
    var activeCard = active && container.contains(active) && active.closest ? active.closest('[data-degrade-id]') : null;
    var restoreId = activeCard ? activeCard.getAttribute('data-degrade-id') : null;
    clear(container);
    var focusEl = null;
    var restoreEl = null;
    var announcedMap = state.degradeAnnounced || (state.degradeAnnounced = {});
    var announceText = '';
    cards.forEach(function (card) {
      var secondary = Boolean(state.snapshot && state.snapshot.run && state.snapshot.run.status === 'waiting_human' && card.id === 'degrade-upstream');
      var section = mk('section', 'degrade-card ' + (card.severity === 'danger' ? 'danger' : ''));
      section.setAttribute('role', card.role || 'alert');
      section.setAttribute('aria-labelledby', card.id + '-title');
      section.setAttribute('data-degrade-id', card.id);
      var head = mk('div', 'dc-head');
      append(head, mk('span', 'badge ' + (card.severity === 'danger' ? 'danger' : 'warn'), card.chip || '已降级'));
      var title = mk('h3', 'dc-title', card.title);
      title.id = card.id + '-title';
      title.tabIndex = -1;
      append(head, title);
      append(section, head);
      append(section, mk('p', 'dc-reason', card.reason));
      append(section, mk('p', 'dc-retained', '已保留内容：' + (card.retained || '—')));
      var exits = mk('div', 'dc-exits');
      (card.exits || []).forEach(function (ex) {
        if (ex.kind === 'link') {
          var a = mk('a', 'btn small', ex.label);
          a.href = ex.href;
          a.setAttribute('data-offline-link', '');
          append(exits, a);
        } else if (ex.kind === 'disabled') {
          var db = mk('button', 'btn small', ex.label);
          db.type = 'button';
          db.disabled = true;
          if (ex.description) db.title = ex.description;
          append(exits, db);
        } else {
          var b = mk('button', 'btn small', ex.label);
          b.type = 'button';
          b.setAttribute('data-degrade-action', ex.action || '');
          b.setAttribute('data-degrade-card', card.id);
          if (ex.disabled) {
            b.disabled = true;
            if (ex.description) {
              var descId = 'desc-' + card.id + '-' + (ex.action || 'x');
              b.setAttribute('aria-describedby', descId);
              var p = mk('span', 'sr-only', ex.description);
              p.id = descId;
              append(section, p);
            }
          }
          append(exits, b);
        }
      });
      append(section, exits);
      var details = mk('details');
      append(details, mk('summary', null, '技术详情'));
      var t = card.tech || {};
      append(details, mk('div', 'dc-tech', '错误码 ' + (t.errorCode || '—') + ' · requestId ' + (t.requestId || '—') + ' · 最后 seq ' + (t.seq === undefined ? '—' : t.seq) + ' · 重试次数 ' + (t.attempts || 0)));
      append(section, details);
      container.appendChild(section);
      if (restoreId && card.id === restoreId) restoreEl = title;
      if (!focusEl && card.role === 'alert' && opts.focus !== false && !secondary) focusEl = title;
      if (!announcedMap[card.id]) {
        announcedMap[card.id] = true;
        if (!announceText) {
          if (secondary) announceText = card.title + '：已收到的证据与产物已保留；证据与人工闸门不受影响。';
          else {
            var nextExit = (card.exits || []).filter(function (ex) { return ex && ex.label && ex.kind !== 'disabled'; })[0];
            announceText = card.title + '：' + (nextExit ? nextExit.label : card.reason);
          }
        }
      }
    });
    if (restoreEl) {
      try { restoreEl.focus(); } catch (e) { /* ignore */ }
    } else if (focusEl) {
      var key = opts.focusKey || (cards[0] && cards[0].id) || 'alert';
      if (!state.focusedAlertIds[key]) {
        state.focusedAlertIds[key] = true;
        try { focusEl.focus(); } catch (e) { /* ignore */ }
      }
    }
    if (announceText) announce(announceText);
  }
  function renderEntryDegrade() {
    var box = byId('entryDegrade');
    if (!box) return;
    clear(box);
    var quota = state.quota;
    var exhausted = Boolean(quota && ((quota.runs && quota.runs.remaining <= 0) || (quota.tokens && quota.tokens.remaining <= 0)));
    var cards = buildDegradeCards({ run: null, findings: [], artifacts: [], evidenceCards: [], session: [], llmCalls: [] }, { entryKeyError: state.entryKeyError, quotaExhausted: exhausted });
    renderDegradeCardsInto(box, cards, { focus: false });
    if (exhausted) {
      var p = mk('p', 'quota-warning');
      p.id = 'entryQuotaNote';
      p.textContent = '额度将在 ' + fmtTime(quota.runs ? quota.runs.resetAt : '') + ' 重置。';
      box.appendChild(p);
    }
  }
  function cloudAgentStates() {
    var steps = state.steps || [];
    function statusOf(id) { var f = steps.filter(function (s) { return s.id === id; })[0]; return f ? (f.status || 'pending') : 'pending'; }
    var runStatus = state.snapshot && state.snapshot.run ? state.snapshot.run.status : (state.streamActive ? 'running' : '');
    var findings = state.snapshot && Array.isArray(state.snapshot.findings) ? state.snapshot.findings : [];
    var openBlockers = findings.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; }).length;
    var inEntry = state.view === 'entry';
    return ROLES.map(function (r) {
      if (inEntry) {
        if (r.key === 'conductor') return { state: 'idle', action: '待命 · 等待开始' };
        if (r.key === 'scout') return { state: 'idle', action: '待命 · 等待证据检索' };
        if (r.key === 'reviewer') return { state: 'idle', action: '待命 · 尚未审稿' };
        return { state: 'idle', action: '待命' };
      }
      if (runStatus === 'failed' && r.key === 'conductor') return { state: 'idle', action: '运行失败 · 等待重新运行' };
      var sts = r.stages.map(statusOf);
      if (sts.indexOf('running') >= 0) {
        var runningIdx = Math.max(1, Math.min(7, steps.filter(function (st) { return st.kind !== 'gate' && st.status === 'done'; }).length + 1));
        var action = r.key === 'conductor' ? ('正在编排 · 阶段 ' + runningIdx + '/7')
          : (r.key === 'scout' ? '正在真实检索来源'
            : (r.key === 'reviewer' ? '正在检查主张与证据' : '正在处理当前阶段'));
        return { state: 'running', action: action };
      }
      if ((r.key === 'reviewer' || r.key === 'conductor') && statusOf('human_gate') === 'waiting_human') {
        return { state: 'waiting', action: openBlockers > 0 ? ('等待人工 · 等待你处理 ' + openBlockers + ' 项阻断') : '等待人工 · 等待确认闸门' };
      }
      if (sts.indexOf('failed') >= 0 || sts.indexOf('timeout') >= 0) return { state: 'idle', action: '运行失败 · 等待重新运行' };
      if (sts.every(function (s) { return s === 'done'; })) {
        var doneAction = (r.key === 'conductor' || r.key === 'reviewer') ? '已完成 · 档案已生成' : '已完成';
        return { state: 'done', action: doneAction };
      }
      if (sts.indexOf('done') >= 0) return { state: 'running', action: '进行中' };
      if (r.key === 'scout') return { state: 'idle', action: '待命 · 等待证据检索' };
      if (r.key === 'reviewer') return { state: 'idle', action: '待命 · 尚未审稿' };
      if (r.key === 'conductor') return { state: 'idle', action: runStatus ? '待命 · 等待下一阶段' : '待命 · 等待运行' };
      return { state: 'idle', action: '待命' };
    });
  }
  function renderCloudAgents() {
    var list = byId('cloudAgentList');
    if (!list) return;
    var states = cloudAgentStates();
    clear(list);
    ROLES.forEach(function (r, i) {
      var st = states[i];
      var li = mk('li', 'agent-row');
      li.setAttribute('data-role', r.key);
      li.setAttribute('data-status', st.state);
      var avatarExtra = st.state === 'waiting' ? ' alert' : ((st.state === 'done' && (r.key === 'conductor' || r.key === 'reviewer')) ? ' ok' : '');
      var av = mk('span', 'avatar' + avatarExtra, r.mono);
      av.setAttribute('aria-hidden', 'true');
      var info = mk('span', 'agent-info');
      var name = mk('span', 'agent-name');
      append(name, r.zh + ' ', mk('em', null, r.en));
      var act = mk('span', 'agent-action');
      append(act, mk('i', 'dot ' + st.state), mk('span', null, st.action));
      append(info, name, act);
      append(li, av, info);
      list.appendChild(li);
    });
  }
  function renderShell() {
    var inEntry = state.view === 'entry';
    var pw = byId('progressWrap');
    if (pw) pw.hidden = inEntry;
    var cc = byId('composerCard');
    if (cc) cc.hidden = inEntry;
    var title = byId('cloudTitle');
    if (title) {
      if (inEntry) title.textContent = 'Study Agent · 云端增强';
      else if (state.lastQuestion && (state.runId || (state.snapshot && state.snapshot.run))) title.textContent = humanizeVisibleText(state.lastQuestion);
      else title.textContent = '云端研究工作区';
      title.title = title.textContent;
    }
    renderCloudAgents();
    renderWorkbench();
  }
  function isMobileViewport() { return window.matchMedia && window.matchMedia('(max-width:1023px)').matches; }
  function isWbOverlayViewport() { return window.matchMedia && window.matchMedia('(max-width:1199px)').matches; }
  function setDrawerInert(el, inert) {
    if (!el) return;
    if (inert) {
      el.setAttribute('inert', '');
      el.setAttribute('aria-hidden', 'true');
    } else {
      el.removeAttribute('inert');
      el.removeAttribute('aria-hidden');
    }
  }
  function drawerFocusables(container) {
    if (!container) return [];
    var nodes = container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]');
    return Array.prototype.slice.call(nodes).filter(function (el) {
      if (el.disabled || el.getAttribute('tabindex') === '-1') return false;
      if (el.hidden || (el.closest && el.closest('[hidden], [inert]'))) return false;
      var st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return false;
      return el.getClientRects().length > 0;
    });
  }
  function focusInsideDrawer(container, preferred) {
    if (!container) return;
    var target = preferred && !(preferred.closest && preferred.closest('[inert]')) ? preferred : null;
    if (!target) target = drawerFocusables(container)[0] || null;
    if (target) {
      try { target.focus({ preventScroll: true }); } catch (e) { try { target.focus(); } catch (e2) { /* ignore */ } }
    }
  }
  function trapFocusIn(container, ev) {
    if (!container) return;
    var list = drawerFocusables(container);
    if (list.length === 0) { ev.preventDefault(); return; }
    var first = list[0];
    var last = list[list.length - 1];
    var active = document.activeElement;
    var idx = list.indexOf(active);
    var next;
    if (idx === -1) next = ev.shiftKey ? last : first;
    else if (ev.shiftKey) next = idx === 0 ? last : list[idx - 1];
    else next = idx === list.length - 1 ? first : list[idx + 1];
    ev.preventDefault();
    try { next.focus({ preventScroll: true }); } catch (e) { try { next.focus(); } catch (e2) { /* ignore */ } }
  }
  function isClaimOverlayInteractive() {
    return isWbOverlayViewport() && !isMobileViewport() && state.wbDrawerOpen && state.crosslink && state.crosslink.kind === 'claim';
  }
  var savedWorkbenchTabIndex = typeof WeakMap === 'function' ? new WeakMap() : null;
  function setWorkbenchTabOrder(active) {
    var wb = byId('workbench');
    if (!wb) return;
    var nodes = wb.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]');
    Array.prototype.forEach.call(nodes, function (el) {
      if (!savedWorkbenchTabIndex) return;
      if (active) {
        if (savedWorkbenchTabIndex.has(el)) {
          var orig = savedWorkbenchTabIndex.get(el);
          savedWorkbenchTabIndex.delete(el);
          if (orig === null) el.removeAttribute('tabindex'); else el.setAttribute('tabindex', orig);
        }
      } else if (!savedWorkbenchTabIndex.has(el)) {
        savedWorkbenchTabIndex.set(el, el.getAttribute('tabindex'));
        el.setAttribute('tabindex', '-1');
      }
    });
    var tabs = wb.querySelectorAll('[data-wb-tab]');
    Array.prototype.forEach.call(tabs, function (tab) {
      var on = tab.getAttribute('data-wb-tab') === state.wbTab;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.setAttribute('tabindex', (active && on) ? '0' : '-1');
    });
    var subs = wb.querySelectorAll('[data-evidence-sub]');
    Array.prototype.forEach.call(subs, function (sub) {
      var on = sub.getAttribute('aria-selected') === 'true';
      sub.setAttribute('tabindex', (active && on) ? '0' : '-1');
    });
    var resizer = byId('wbResizer');
    if (resizer) resizer.setAttribute('tabindex', (active && isWbResizable()) ? '0' : '-1');
  }
  function syncDrawerAccessibility() {
    var mobile = isMobileViewport();
    var wbOverlay = isWbOverlayViewport();
    var sb = byId('sidebar');
    var wb = byId('workbench');
    var center = byId('center');
    var sidebarOpen = mobile && state.sidebarOpen;
    var wbOpen = wbOverlay ? state.wbDrawerOpen : state.wbOpen;
    var claimOverlay = isClaimOverlayInteractive();
    setDrawerInert(sb, (mobile && !sidebarOpen) || (wbOverlay && state.wbDrawerOpen));
    setDrawerInert(wb, !wbOpen);
    setDrawerInert(center, (mobile && (state.sidebarOpen || state.wbDrawerOpen)) || (wbOverlay && state.wbDrawerOpen && !claimOverlay));
    setWorkbenchTabOrder(wbOpen);
  }
  function syncOverlays() {
    var mobile = isMobileViewport();
    var wbOverlay = isWbOverlayViewport();
    var sb = byId('sidebar');
    var wb = byId('workbench');
    var scrim = byId('scrim');
    var btnM = byId('btnMobileAgents');
    var toggle = byId('btnWbToggle');
    if (!mobile) { state.sidebarOpen = false; }
    if (!wbOverlay) { state.wbDrawerOpen = false; }
    var claimOverlay = isClaimOverlayInteractive();
    var crosslinkOverlay = wbOverlay && !mobile && state.wbDrawerOpen && state.crosslink && (state.crosslink.kind === 'evidence' || state.crosslink.kind === 'claim');
    if (sb) sb.classList.toggle('open', mobile && state.sidebarOpen);
    if (wb) wb.classList.toggle('open', wbOverlay && state.wbDrawerOpen);
    if (scrim) scrim.classList.toggle('show', (mobile && state.sidebarOpen) || (wbOverlay && state.wbDrawerOpen && !claimOverlay && !crosslinkOverlay));
    if (btnM) {
      var agentsOpen = mobile && state.sidebarOpen;
      btnM.setAttribute('aria-expanded', agentsOpen ? 'true' : 'false');
      btnM.setAttribute('aria-label', agentsOpen ? '关闭 Agent 列表与导航' : '打开 Agent 列表与导航');
    }
    if (toggle) {
      var wbActive = wbOverlay ? state.wbDrawerOpen : state.wbOpen;
      toggle.setAttribute('aria-expanded', wbActive ? 'true' : 'false');
      toggle.classList.toggle('active', wbActive);
    }
    syncDrawerAccessibility();
  }
  function setSidebarOpen(open, opts) {
    var mobile = isMobileViewport();
    var next = Boolean(open) && mobile;
    var wasOpen = state.sidebarOpen;
    state.sidebarOpen = next;
    if (next) state.wbDrawerOpen = false;
    syncOverlays();
    if (next && !wasOpen) {
      focusInsideDrawer(byId('sidebar'), byId('btnSideClose'));
      announce('已打开导航');
    } else if (!next && wasOpen) {
      if (!opts || opts.restoreFocus !== false) {
        var trigger = byId('btnMobileAgents');
        if (trigger) { try { trigger.focus({ preventScroll: true }); } catch (e) { try { trigger.focus(); } catch (e2) { /* ignore */ } } }
      }
      announce('已收起导航');
    }
  }
  function updateWbCounts() {
    var ev = state.snapshot && Array.isArray(state.snapshot.evidenceCards) ? state.snapshot.evidenceCards.length : 0;
    var tr = document.querySelectorAll('#streamLog .line').length;
    var ar = document.querySelectorAll('#exportFiles .export-file').length;
    setText('wbEvidenceCount', String(ev));
    setText('wbTraceCount', String(tr));
    setText('wbArtifactsCount', String(ar));
    var gateOpen = state.snapshot && Array.isArray(state.snapshot.findings) ? state.snapshot.findings.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; }).length : 0;
    setText('wbGateCount', String(gateOpen));
    syncEvidenceSubtabs(state.snapshot);
    var traceHint = byId('traceEmptyHint');
    if (traceHint) traceHint.hidden = tr > 0;
    var artHint = byId('artifactsEmptyHint');
    var box = byId('exportFiles');
    if (artHint) artHint.hidden = Boolean(box && box.children.length > 0);
  }
  function renderWorkbench() {
    var wbOverlay = isWbOverlayViewport();
    var app = byId('app');
    var wb = byId('workbench');
    if (!app || !wb) return;
    if (!wbOverlay) state.wbDrawerOpen = false;
    app.classList.toggle('wb-open', !wbOverlay && state.wbOpen);
    wb.classList.toggle('open', wbOverlay && state.wbDrawerOpen);
    var active = wbOverlay ? state.wbDrawerOpen : state.wbOpen;
    var toggle = byId('btnWbToggle');
    if (toggle) {
      toggle.setAttribute('aria-expanded', active ? 'true' : 'false');
      toggle.classList.toggle('active', active);
    }
    var findings = state.snapshot && Array.isArray(state.snapshot.findings) ? state.snapshot.findings : [];
    var runStatus = state.snapshot && state.snapshot.run ? state.snapshot.run.status : '';
    var pending = runStatus === 'waiting_human'
      ? findings.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; }).length
      : 0;
    var badge = byId('wbBadge');
    if (badge) {
      badge.hidden = pending <= 0;
      badge.textContent = pending > 0 ? String(pending) : '';
    }
    if (toggle) {
      if (pending > 0) toggle.setAttribute('aria-label', '工作台，' + pending + ' 项待处理');
      else toggle.removeAttribute('aria-label');
    }
    var sub = byId('wbSub');
    if (sub) sub.textContent = runStatus === 'waiting_human' ? '审稿阻断待处理' : (runStatus === 'done' ? '档案已生成' : '产物与依据');
    var tabs = document.querySelectorAll('[data-wb-tab]');
    Array.prototype.forEach.call(tabs, function (tab) {
      var on = tab.getAttribute('data-wb-tab') === state.wbTab;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.setAttribute('tabindex', (active && on) ? '0' : '-1');
    });
    var panes = document.querySelectorAll('[data-wb-pane]');
    Array.prototype.forEach.call(panes, function (pane) {
      pane.hidden = pane.getAttribute('data-wb-pane') !== state.wbTab;
    });
    var panel = byId('wbPanel');
    if (panel) panel.setAttribute('aria-labelledby', 'wbTab' + state.wbTab.charAt(0).toUpperCase() + state.wbTab.slice(1));
    syncWorkbenchPanels(state.snapshot);
    updateWbCounts();
    syncOverlays();
  }
  function openWorkbench(tab, opts) {
    opts = opts || {};
    if (tab) state.wbTab = tab;
    var wbOverlay = isWbOverlayViewport();
    var wasOpen = wbOverlay ? state.wbDrawerOpen : state.wbOpen;
    if (!opts.keepReturnFocus) {
      var opener = opts.opener || null;
      if (!opener) {
        var ae = document.activeElement;
        if (ae && ae !== document.body && ae !== document.documentElement && !(ae.closest && ae.closest('#workbench'))) opener = ae;
      }
      if (!opener) opener = byId('btnWbToggle');
      state.wbReturnFocus = opener;
    }
    if (wbOverlay) {
      state.wbDrawerOpen = true;
      state.sidebarOpen = false;
    } else {
      state.wbOpen = true;
    }
    renderWorkbench();
    if (wbOverlay && !wasOpen) {
      if (!opts.skipDrawerFocus) focusInsideDrawer(byId('workbench'), byId('btnWbClose'));
      announce('已打开工作台');
    }
  }
  function closeWorkbench(opts) {
    opts = opts || {};
    var wbOverlay = isWbOverlayViewport();
    var wasOpen = wbOverlay ? state.wbDrawerOpen : state.wbOpen;
    if (state.crosslink && state.crosslink.kind === 'evidence') {
      state.crosslink = null;
      setBackBar(null);
      clearCrosslinkHighlight();
    } else if (state.crosslink && (state.crosslink.kind === 'claim' || state.crosslink.kind === 'finding' || state.crosslink.kind === 'decision')) {
      setBackBar(null);
    }
    if (wbOverlay) state.wbDrawerOpen = false;
    else state.wbOpen = false;
    if (wbOverlay) state.sidebarOpen = false;
    renderWorkbench();
    if (wasOpen && opts.restoreFocus !== false) {
      var target = state.wbReturnFocus;
      var focused = false;
      if (target && document.contains(target) && !(target.closest && target.closest('[inert]'))) {
        var tst = window.getComputedStyle(target);
        var tVisible = !target.hidden && tst.display !== 'none' && tst.visibility !== 'hidden' && target.getClientRects().length > 0;
        if (tVisible) {
          try { target.focus({ preventScroll: true }); focused = document.activeElement === target; } catch (e) { /* ignore */ }
        }
      }
      if (!focused) {
        var toggle = byId('btnWbToggle');
        if (toggle) { try { toggle.focus({ preventScroll: true }); } catch (e) { try { toggle.focus(); } catch (e2) { /* ignore */ } } }
      }
    }
    state.wbReturnFocus = null;
    if (wbOverlay && wasOpen) announce('已收起工作台');
  }
  function isWbResizable() { return window.matchMedia && window.matchMedia('(min-width:1200px)').matches; }
  function effectiveWbMax() {
    if (!isWbResizable()) return WB_WIDTH_MAX;
    return Math.max(WB_WIDTH_MIN, Math.min(WB_WIDTH_MAX, Math.floor(window.innerWidth - 244 - 420)));
  }
  function clampWbWidth(w) {
    var n = Math.round(Number(w));
    if (!Number.isFinite(n)) return WB_WIDTH_DEFAULT;
    if (!isWbResizable()) {
      return Math.max(WB_WIDTH_MIN, Math.min(WB_WIDTH_MAX, n));
    }
    return Math.max(WB_WIDTH_MIN, Math.min(effectiveWbMax(), n));
  }
  function applyWbWidth() {
    var resizable = isWbResizable();
    var maxW = resizable ? effectiveWbMax() : WB_WIDTH_MAX;
    if (resizable && state.wbWidth > maxW) state.wbWidth = maxW;
    var app = byId('app');
    if (app) app.style.setProperty('--wb-width', state.wbWidth + 'px');
    var resizer = byId('wbResizer');
    if (resizer) {
      resizer.setAttribute('aria-valuemin', String(WB_WIDTH_MIN));
      resizer.setAttribute('aria-valuemax', String(maxW));
      resizer.setAttribute('aria-valuenow', String(state.wbWidth));
      resizer.setAttribute('aria-valuetext', state.wbWidth + ' 像素');
      var wbActive = isWbOverlayViewport() ? state.wbDrawerOpen : state.wbOpen;
      resizer.setAttribute('tabindex', (resizable && wbActive) ? '0' : '-1');
    }
  }
  function setWbWidth(w) {
    var next = clampWbWidth(w);
    if (next === state.wbWidth) { applyWbWidth(); return; }
    state.wbWidth = next;
    applyWbWidth();
  }
  function resetWbWidth() { setWbWidth(WB_WIDTH_DEFAULT); }
  function initWbResizer() {
    var resizer = byId('wbResizer');
    if (!resizer) return;
    var drag = null;
    resizer.addEventListener('pointerdown', function (e) {
      if (!isWbResizable()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      drag = { pointerId: e.pointerId, startX: e.clientX, startWidth: state.wbWidth };
      try { resizer.setPointerCapture(e.pointerId); } catch (e2) { /* ignore */ }
      resizer.classList.add('dragging');
      document.body.classList.add('wb-resizing');
      var app = byId('app');
      if (app) app.classList.add('resizing');
    });
    resizer.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      var next = clampWbWidth(drag.startWidth - (e.clientX - drag.startX));
      if (next !== state.wbWidth) { state.wbWidth = next; applyWbWidth(); }
    });
    function endDrag(e) {
      if (!drag) return;
      if (e && e.pointerId !== undefined && e.pointerId !== drag.pointerId) return;
      try { resizer.releasePointerCapture(drag.pointerId); } catch (e2) { /* ignore */ }
      drag = null;
      resizer.classList.remove('dragging');
      document.body.classList.remove('wb-resizing');
      var app = byId('app');
      if (app) app.classList.remove('resizing');
    }
    resizer.addEventListener('pointerup', endDrag);
    resizer.addEventListener('pointercancel', endDrag);
    resizer.addEventListener('lostpointercapture', endDrag);
    resizer.addEventListener('dblclick', function (e) {
      e.preventDefault();
      if (!isWbResizable()) return;
      resetWbWidth();
    });
    resizer.addEventListener('keydown', function (e) {
      if (!isWbResizable()) return;
      var step = e.shiftKey ? WB_KEY_SHIFT_STEP : WB_KEY_STEP;
      var next = null;
      if (e.key === 'ArrowLeft') next = state.wbWidth - step;
      else if (e.key === 'ArrowRight') next = state.wbWidth + step;
      else if (e.key === 'Home') next = WB_WIDTH_MIN;
      else if (e.key === 'End') next = effectiveWbMax();
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') next = WB_WIDTH_DEFAULT;
      else return;
      e.preventDefault();
      setWbWidth(next);
    });
    applyWbWidth();
  }
  function enterWorkspace() {
    if (!state.keyConfigured) { openKeyModal(byId('btnPrimaryAction')); return; }
    state.view = 'workspace';
    byId('entryView').hidden = true;
    byId('workspaceView').hidden = false;
    renderQuota();
    renderSteps();
    renderProgress();
    setSidebarOpen(false, { restoreFocus: false });
    var q = byId('cloudQuestion');
    if (q) { q.focus(); }
  }
  function returnToEntry() {
    abortStream(true);
    state.view = 'entry';
    state.creatingRun = false;
    state.runId = null;
    state.snapshot = null;
    state.lastQuestion = '';
    state.lastContext = '';
    state.lastSeq = 0;
    state.seenSeqs = {};
    state.eventLog = [];
    state.lastEventInfo = null;
    state.steps = initialSteps();
    state.streamFailed = false;
    state.timedOut = false;
    state.waitNotice = '';
    state.reconnectAttempt = 0;
    state.decisionDraft = {};
    byId('workspaceView').hidden = true;
    byId('entryView').hidden = false;
    var qEl = byId('cloudQuestion');
    if (qEl) qEl.value = '';
    var cEl = byId('cloudContext');
    if (cEl) cEl.value = '';
    resetWorkspaceRender();
    setSidebarOpen(false, { restoreFocus: false });
    updateEntryButtons();
    renderQuota();
    var btn = byId('btnPrimaryAction');
    if (btn) btn.focus();
  }
  function resetWorkspaceRender() {
    resetCrosslinkAndEvidenceState();
    clear(byId('stepList'));
    clear(byId('streamLog'));
    clear(byId('sourcesList'));
    renderEvidenceEmpty(null);
    clear(byId('claimsList'));
    clear(byId('reviewList'));
    clear(byId('decisionForm'));
    clear(byId('exportFiles'));
    clear(byId('llmAdvisory'));
    clear(byId('unresolvedGaps'));
    clear(byId('gateGaps'));
    clear(byId('exportGaps'));
    clear(byId('streamDegrade'));
    clear(byId('entryDegrade'));
    setText('latestEvent', '待运行 · 尚未开始本次研究。下一步：输入研究问题后点击「运行」。');
    setText('composerHint', STATE_COPY.idle.next);
    setText('runMeta', '尚未创建运行');
    setText('sourcesSummary', '0 张');
    setText('gateSummary', '待运行');
    setText('llmChip', '未调用');
    setText('replayChip', '未校验');
    setText('decisionMessage', '');
    setText('exportMessage', '');
    setText('streamStateChip', STATE_COPY.idle.label);
    setText('phaseChip', '阶段：—');
    setText('cloudStatus', STATE_COPY.idle.label);
    byId('cloudStatus').className = 'chip';
    syncGatePlacement(false);
    syncGateJumpUi();
    byId('streamStateChip').className = 'chip';
    var banner = byId('reconnectBanner');
    banner.hidden = true;
    var wait = byId('waitNotice');
    wait.hidden = true;
    wait.textContent = '';
    byId('btnCloudExport').disabled = true;
    renderSteps();
    renderPrivacy(false);
    renderShell();
  }
  function renderSteps() {
    var list = byId('stepList');
    if (!list) return;
    clear(list);
    var steps = state.steps && state.steps.length > 0 ? state.steps : initialSteps();
    var failedIdx = -1;
    steps.forEach(function (s, i) { if ((s.status === 'failed' || s.status === 'timeout') && failedIdx === -1) failedIdx = i; });
    var currentId = null;
    steps.forEach(function (s) {
      if (s.status === 'running') currentId = s.id;
      else if (s.status === 'waiting_human' && s.kind === 'gate') currentId = s.id;
    });
    var doneCount = steps.filter(function (s) { return s.status === 'done' && s.kind !== 'gate'; }).length;
    var stagePos = 0;
    steps.forEach(function (s, idx) {
      var meta = STAGES.filter(function (x) { return x.id === s.id; })[0] || { name: phaseZh(s.id) };
      var status = s.status || 'pending';
      if (failedIdx >= 0 && idx > failedIdx && (status === 'pending' || status === 'ready' || status === 'running' || status === 'waiting_human')) { status = 'skipped'; s._renderStatus = status; }
      var isGate = s.kind === 'gate';
      if (!isGate) stagePos += 1;
      var li = mk('li', 'step ' + status);
      li.setAttribute('data-step-id', s.id);
      var phaseLabel = isGate ? '人工闸门' : phaseZh(s.phase || s.id);
      var statusLabel = status === 'skipped' ? '未运行' : (status === 'waiting_human' ? '等待人工' : (STEP_STATUS_LABEL[status] || status));
      var aria = isGate
        ? ('人工闸门，' + statusLabel)
        : ('阶段 ' + stagePos + '/7：' + meta.name + '，' + statusLabel);
      li.setAttribute('aria-label', aria);
      if (currentId === s.id) li.setAttribute('aria-current', 'step');
      append(li, mk('span', 's-id', isGate ? '闸门' : (stagePos < 10 ? '0' + stagePos : String(stagePos))));
      append(li, mk('span', 's-label', isGate ? '人工闸门' : meta.name));
      append(li, mk('span', 's-status', statusLabel));
      list.appendChild(li);
    });
    state.doneStageCount = doneCount;
  }
  function applySessionEventToSteps(ev) {
    if (!ev || !ev.stepId) return;
    var found = false;
    state.steps.forEach(function (s) {
      if (s.id !== ev.stepId) return;
      found = true;
      if (ev.type === 'step_started') s.status = 'running';
      else if (ev.type === 'step_finished') s.status = 'done';
      else if (ev.type === 'step_failed') s.status = 'failed';
      else if (ev.type === 'gate_waiting') s.status = 'waiting_human';
    });
    if (!found && ev.type === 'gate_waiting') {
      state.steps.forEach(function (s) { if (s.id === 'human_gate') s.status = 'waiting_human'; });
    }
    if (ev.type === 'run_finished' && ev.payload && ev.payload.status === 'failed') {
      state.steps.forEach(function (s) { if (s.status === 'running') s.status = 'failed'; });
    }
  }
  function normalizeStepsForRun(run) {
    if (!run || !Array.isArray(state.steps) || state.steps.length === 0) return;
    if (run.status !== 'failed') return;
    var steps = state.steps;
    var failedIdx = -1;
    steps.forEach(function (s, i) { if (failedIdx < 0 && (s.status === 'failed' || s.status === 'timeout')) failedIdx = i; });
    if (failedIdx < 0) {
      for (var i = 0; i < steps.length; i += 1) {
        if (steps[i].status === 'running' || steps[i].status === 'waiting_human') { failedIdx = i; break; }
      }
    }
    if (failedIdx < 0 && run.phase) {
      for (var j = 0; j < steps.length; j += 1) {
        if (steps[j].status !== 'done' && (steps[j].phase === run.phase || steps[j].id === String(run.phase).toLowerCase())) { failedIdx = j; break; }
      }
    }
    if (failedIdx < 0) {
      for (var k = 0; k < steps.length; k += 1) {
        if (steps[k].status !== 'done' && steps[k].kind !== 'gate') { failedIdx = k; break; }
      }
    }
    if (failedIdx >= 0) {
      if (steps[failedIdx].status !== 'timeout') steps[failedIdx].status = 'failed';
      for (var m = failedIdx + 1; m < steps.length; m += 1) {
        if (['pending', 'ready', 'running', 'waiting_human'].indexOf(steps[m].status) >= 0) steps[m].status = 'skipped';
      }
    }
  }
  var DEGRADE_SHORT = {
    NO_LLM_KEY: '未配置模型 Key', LLM_NOT_CONFIGURED: '模型未配置完整', LLM_BUDGET_EXCEEDED: '模型每日预算已耗尽',
    RETRIEVAL_BUDGET_EXCEEDED: '每日检索预算已耗尽', LLM_TIMEOUT: '模型调用超时', LLM_ERROR: '模型调用失败',
    RETRIEVAL_PARTIAL: '部分检索来源失败或为空', RETRIEVAL_EMPTY: '所有检索来源均返回空结果', RETRIEVAL_FAILED: '所有检索来源均失败',
    OFFLINE_DEMO_FALLBACK: '检索不可用：已降级为离线内置演示', TITLE_ONLY_EVIDENCE: '部分证据仅题录'
  };
  function openBlockerCount() {
    var findings = state.snapshot && Array.isArray(state.snapshot.findings) ? state.snapshot.findings : [];
    return findings.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; }).length;
  }
  function syncGateJumpUi() {
    var btn = byId('btnGateJump');
    var topbar = document.querySelector ? document.querySelector('.topbar') : null;
    var appEl = byId('app');
    var waiting = state.view === 'workspace' && !!(state.snapshot && state.snapshot.run && state.snapshot.run.status === 'waiting_human');
    if (topbar) {
      if (waiting) topbar.classList.add('has-gate-jump');
      else topbar.classList.remove('has-gate-jump');
    }
    if (appEl) {
      if (waiting) appEl.classList.add('has-gate-jump');
      else appEl.classList.remove('has-gate-jump');
    }
    if (!btn) return;
    if (!waiting) { btn.hidden = true; return; }
    var n = openBlockerCount();
    btn.hidden = false;
    btn.textContent = '待处理 ' + n + ' 项 · 去处理';
    btn.setAttribute('aria-label', '处理人工闸门：待处理 ' + n + ' 项');
  }
  function syncGatePlacement(waiting) {
    var ws = byId('workspaceView');
    var gate = byId('gateSection');
    if (!ws || !gate) return;
    if (waiting) {
      if (ws.firstElementChild !== gate) ws.insertBefore(gate, ws.firstElementChild);
    } else if (ws.firstElementChild === gate) {
      var exp = byId('exportSection');
      if (exp && exp.parentNode === ws) ws.insertBefore(gate, exp);
      else ws.appendChild(gate);
    }
  }
  function jumpToGateFromTopbar() {
    var gate = byId('gateSection');
    if (!gate) return;
    var item = gate.querySelector('#decisionForm [data-decision-for]');
    var target = null;
    if (item) {
      target = item.querySelector('[data-gate-action="accept"]:not(:disabled)') ||
        item.querySelector('[data-gate-action]:not(:disabled)') ||
        item.querySelector('textarea:not(:disabled)') ||
        item.querySelector('[data-decision-confirm]:not(:disabled)');
    }
    if (!target) {
      target = gate.querySelector('#decisionForm [data-gate-action]:not(:disabled)') || byId('gateSummary') || byId('gateTitle') || gate;
      if (target && !target.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) target.setAttribute('tabindex', '-1');
    }
    try { gate.scrollIntoView({ block: 'start', behavior: 'auto' }); } catch (e) { try { gate.scrollIntoView(); } catch (e2) { /* ignore */ } }
    if (target) {
      try { target.focus({ preventScroll: true }); } catch (e) { try { target.focus(); } catch (e2) { /* ignore */ } }
      try {
        var r = target.getBoundingClientRect();
        if (r.top < 8 || r.bottom > window.innerHeight - 8) target.scrollIntoView({ block: 'center' });
      } catch (e3) { /* ignore */ }
    }
  }
  function currentFailReason() {
    var run = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    var code = (run && run.error && run.error.code) || '';
    var reasons = run && Array.isArray(run.degradeReasons) ? run.degradeReasons : [];
    if (state.streamFailed) return '连接失败，未能恢复进度';
    if (state.timedOut) return '上游响应超时';
    if (code === 'INSUFFICIENT_EVIDENCE' || reasons.indexOf('RETRIEVAL_EMPTY') >= 0 || reasons.indexOf('RETRIEVAL_BUDGET_EXCEEDED') >= 0) return '未检索到可核验来源';
    if (reasons.indexOf('RETRIEVAL_FAILED') >= 0) return '检索来源暂时不可用';
    if (reasons.indexOf('LLM_TIMEOUT') >= 0) return '模型调用超时';
    if (reasons.indexOf('LLM_ERROR') >= 0) return '上游服务暂时不可用';
    if (reasons.indexOf('LLM_BUDGET_EXCEEDED') >= 0) return '模型每日预算已耗尽';
    return '运行失败';
  }
  function currentDegradeReason() {
    var run = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    var reasons = run && Array.isArray(run.degradeReasons) ? run.degradeReasons : [];
    if (reasons.length > 0) return DEGRADE_SHORT[reasons[0]] || humanizeVisibleText(reasons[0]);
    if (state.streamFailed) return '事件流连接中断';
    if (state.timedOut) return '上游响应超时';
    return '部分步骤已降级处理';
  }
  function stateCopyFor(key) {
    var base = STATE_COPY[key] || STATE_COPY.idle;
    var copy = { label: base.label, cls: base.cls, title: base.title, desc: base.desc, next: base.next };
    if (key === 'waiting_human') {
      var n = openBlockerCount();
      copy.title = '人工闸门';
      copy.desc = n > 0 ? ('Reviewer 拦下 ' + n + ' 项阻断项；逐项选择「接受修改 / 手动改写 / 写理由覆盖」后才能定稿。') : '审稿已完成，等待你在人工闸门确认。';
      copy.next = n > 0 ? ('请处理人工闸门中的 ' + n + ' 项阻断') : '请确认人工闸门中的审稿发现';
    } else if (key === 'failed') {
      var fr = currentFailReason();
      copy.title = '运行失败';
      copy.desc = '本次运行未生成可定稿档案；原因：' + fr + '。下一步：按原因卡提示重试，或修改研究问题/检索词后重新运行。';
      copy.next = '运行失败：' + fr + '；可调整后重试';
    } else if (key === 'degraded') {
      var dr = currentDegradeReason();
      copy.next = '已降级：' + dr + '；不会显示为成功';
    }
    return copy;
  }
  function currentStageInfo() {
    var steps = state.steps || [];
    var running = steps.filter(function (s) { return s.status === 'running'; })[0];
    if (running) {
      var idx = 0;
      steps.forEach(function (s, i) {
        var target = steps.indexOf(running);
        if (i <= target && s.kind !== 'gate') idx += 1;
      });
      idx = Math.max(1, Math.min(7, idx));
      var meta = STAGES.filter(function (x) { return x.id === running.id; })[0] || { name: phaseZh(running.id) };
      return { text: '阶段 ' + idx + '/7 · ' + meta.name + ' · 运行中', phase: meta.name, stageIndex: idx };
    }
    var waiting = steps.filter(function (s) { return s.id === 'human_gate' && s.status === 'waiting_human'; })[0];
    if (waiting) return { text: '阶段 6/7 · 审稿 · 等待人工', phase: '审稿（6/7）· 人工闸门', stageIndex: 6 };
    var doneCount = steps.filter(function (s) { return s.status === 'done' && s.kind !== 'gate'; }).length;
    if (doneCount >= 7) return { text: '阶段 7/7 · 定稿与导出 · 已完成', phase: '定稿与导出（7/7）', stageIndex: 7 };
    if (doneCount > 0) {
      var nextStep = steps.filter(function (s) { return s.kind !== 'gate' && s.status !== 'done' && s.status !== 'failed' && s.status !== 'skipped'; })[0];
      var nextMeta = nextStep ? (STAGES.filter(function (x) { return x.id === nextStep.id; })[0] || { name: phaseZh(nextStep.id) }) : { name: '定稿与导出' };
      var nextIdx = Math.min(7, doneCount + 1);
      return { text: '阶段 ' + nextIdx + '/7 · ' + nextMeta.name + ' · 待运行', phase: nextMeta.name + '（' + nextIdx + '/7）', stageIndex: nextIdx };
    }
    return { text: '阶段 0/7 · 待运行', phase: '', stageIndex: 0 };
  }
  function statusKeyFromLegacy(status) {
    if (STATE_COPY[status]) return status;
    if (status === '已完成' || status === '已完成 · 档案已生成') return 'done';
    if (status === '失败' || status === '已超时' || status === '运行失败') return 'failed';
    if (status === '已降级') return 'degraded';
    if (status === '重连中' || status === '连接中…' || status === '连接中') return 'connecting';
    if (status === '等待人工' || status === '等待人工决定' || status === '等待人工闸门') return 'waiting_human';
    if (status === '已连接 · 流式' || status === '运行中') return 'running';
    if (status === '加载中') return 'loading';
    return 'idle';
  }
  function currentRunStateKey() {
    if (state.sessionLoading) return 'loading';
    if (state.creatingRun) return 'connecting';
    var run = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    var st = run ? run.status : '';
    if (st === 'failed' || state.timedOut) return 'failed';
    if (state.streamFailed && st !== 'done' && st !== 'waiting_human') return 'degraded';
    if (st === 'done') return 'done';
    if (st === 'waiting_human') return 'waiting_human';
    if (st === 'queued') return 'connecting';
    if (st === 'running') return 'running';
    if (state.reconnectAttempt > 0 && !state.terminal) return (st === 'waiting_human') ? 'waiting_human' : (state.runId ? 'running' : 'connecting');
    if (state.runId) return state.streamActive ? 'running' : 'connecting';
    return 'idle';
  }
  function updateRunButtonLabel(key) {
    var btn = byId('btnCloudRun');
    if (!btn) return;
    var span = btn.querySelector('span');
    var label = '运行';
    var disabled = false;
    var run = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    if (key === 'loading') { label = '加载中…'; disabled = true; }
    else if (key === 'connecting' && state.creatingRun) { label = '创建中…'; disabled = true; }
    else if (key === 'waiting_human') { label = '等待人工处理'; disabled = true; }
    else if (key === 'running') { label = '运行中…'; disabled = true; }
    else if (key === 'done') { label = '重新运行'; disabled = false; }
    else if (key === 'failed' || key === 'degraded') { label = '重试运行'; disabled = false; }
    else if (run && ['queued', 'running', 'waiting_human'].indexOf(run.status) >= 0) { disabled = true; }
    if (span) span.textContent = label;
    if (disabled) btn.disabled = true;
    else renderQuota();
  }
  function updateConnStatus(status) {
    var key = statusKeyFromLegacy(status);
    var copy = stateCopyFor(key);
    var cls = 'chip' + (copy.cls ? ' ' + copy.cls : '');
    var top = byId('cloudStatus');
    var topLabel = copy.label;
    if (key === 'waiting_human') {
      var nb = openBlockerCount();
      topLabel = nb > 0 ? ('等待人工 · ' + nb + ' 项待处理') : '等待人工';
    }
    if (top) { top.textContent = topLabel; top.className = cls; }
    var streamChip = byId('streamStateChip');
    if (streamChip) { streamChip.textContent = copy.label; streamChip.className = cls; }
    setText('composerHint', copy.next);
    var busy = (key === 'loading' || key === 'connecting' || key === 'running') ? 'true' : 'false';
    ['progressWrap', 'progressSection', 'streamLog'].forEach(function (id) {
      var el = byId(id);
      if (el) el.setAttribute('aria-busy', busy);
    });
    var ws = byId('workspaceView');
    if (ws) ws.setAttribute('aria-busy', (state.creatingRun || key === 'loading') ? 'true' : 'false');
    updateRunButtonLabel(key);
    syncGateJumpUi();
    return copy;
  }
  function renderProgress() {
    var key = currentRunStateKey();
    var copy = updateConnStatus(key);
    renderSteps();
    var info = currentStageInfo();
    var phaseText = '阶段：—';
    if (key === 'loading') info = { text: '正在加载…', phase: '' };
    else if (key === 'connecting') info = { text: '正在创建运行…', phase: '' };
    else if (key === 'failed') info = { text: '运行失败：' + currentFailReason(), phase: '运行失败' };
    else if (key === 'degraded') info = { text: '已降级：' + currentDegradeReason(), phase: '已降级' };
    else if (key === 'done') info = { text: '阶段 7/7 · 定稿与导出 · 已完成', phase: '定稿与导出（7/7）' };
    else if (key === 'waiting_human') info = { text: '阶段 6/7 · 审稿 · 等待人工', phase: '审稿（6/7）· 人工闸门' };
    else if (key === 'idle') info = { text: '阶段 0/7 · 待运行', phase: '' };
    if (key === 'loading') phaseText = '加载中';
    else if (key === 'connecting') phaseText = '连接中…';
    else if (key === 'failed') phaseText = '运行失败';
    else if (key === 'degraded') phaseText = '已降级';
    else if (key === 'idle') phaseText = '阶段：—';
    else if (key === 'running') phaseText = '阶段：' + (info.phase || phaseZh('frame')) + (info.stageIndex ? '（' + info.stageIndex + '/7）' : '');
    else phaseText = '阶段：' + (info.phase || '');
    setText('phaseChip', phaseText);
    if (key === 'failed' || key === 'degraded') {
      setText('latestEvent', key === 'failed' ? ('运行失败：' + currentFailReason()) : ('已降级：' + currentDegradeReason()));
    } else if (key === 'loading') {
      setText('latestEvent', '正在准备云端会话… 下一步：加载完成后即可开始研究。');
    } else if (key === 'connecting') {
      setText('latestEvent', '连接中…');
    } else if (key === 'idle') {
      setText('latestEvent', '待运行 · 尚未开始本次研究。下一步：输入研究问题后点击「运行」。');
    } else if (state.lastEventInfo) {
      setText('latestEvent', lastEventText(state.lastEventInfo));
    } else if (state.snapshot && state.snapshot.run) {
      setText('latestEvent', info.text || (copy.title + ' · ' + copy.desc));
    } else {
      setText('latestEvent', copy.title + ' · ' + copy.desc);
    }
    var wait = byId('waitNotice');
    if (state.timedOut) {
      wait.hidden = false;
      wait.className = 'wait-notice danger';
      wait.textContent = '上游响应超时（已等待 90 秒）。已收到的证据与产物已保留。';
    } else if (state.waitNotice) {
      wait.hidden = false;
      wait.className = 'wait-notice';
      wait.textContent = state.waitNotice;
    } else {
      wait.hidden = true;
      wait.textContent = '';
    }
    var pauseBtn = byId('btnPauseDisplay');
    if (pauseBtn) {
      pauseBtn.textContent = state.displayPaused ? '继续展示' : '暂停展示';
      pauseBtn.setAttribute('aria-pressed', state.displayPaused ? 'true' : 'false');
    }
    setText('pauseNote', state.displayPaused ? '已暂停展示，服务端仍在运行' : '仅暂停前端滚动与播报，不停止服务端');
    setText('stageNow', info.text || '');
    var wbSub = byId('wbSub');
    if (wbSub) {
      if (key === 'waiting_human') wbSub.textContent = '审稿阻断待处理';
      else if (key === 'done') wbSub.textContent = '档案已生成';
      else if (key === 'failed') wbSub.textContent = '运行失败';
      else if (key === 'degraded') wbSub.textContent = '已降级 · 产物与依据';
      else wbSub.textContent = '产物与依据';
    }
    if (state.view === 'workspace') renderQuota();
    renderShell();
  }
  function appendLog(text, kind) {
    if (state.displayPaused) return;
    renderLogLine({ text: text, kind: kind || '' }, false);
  }
  function renderLogLine(entry, scroll) {
    var log = byId('streamLog');
    if (!log) return;
    var line = mk('span', 'line' + (entry.kind ? ' ' + entry.kind : ''), entry.text);
    log.appendChild(line);
    while (log.children.length > 400) log.removeChild(log.firstChild);
    if (scroll !== false) log.scrollTop = log.scrollHeight;
  }
  function rebuildLog() {
    var log = byId('streamLog');
    if (!log) return;
    clear(log);
    state.eventLog.forEach(function (entry) { renderLogLine(entry, false); });
    log.scrollTop = log.scrollHeight;
  }
  function pushEventLog(seq, text, kind) {
    state.eventLog.push({ seq: seq, text: text, kind: kind || '' });
    if (state.eventLog.length > 400) state.eventLog.shift();
    if (!state.displayPaused) renderLogLine(state.eventLog[state.eventLog.length - 1], true);
    updateWbCounts();
  }
  function safeDomId(value) { return String(value == null ? '' : value).replace(/[^a-zA-Z0-9_-]/g, '-'); }
  function normCitationText(value) { return String(value == null ? '' : value).replace(/\s+/g, ' ').trim(); }
  function trimTerminalPunct(value) { return normCitationText(value).replace(/[.。]\s*$/, ''); }
  function formatEvidenceCitation(card) {
    card = card || {};
    var authors = trimTerminalPunct(card.authors);
    var year = normCitationText(card.year);
    var title = trimTerminalPunct(card.title) || '未提供标题';
    var venue = trimTerminalPunct(card.venue);
    var doi = normCitationText(card.doi);
    var url = safeHttpUrl(card.url) || '';
    var head = [authors, year ? '(' + year + ')' : ''].filter(Boolean).join(' ');
    var body = [title, venue, doi ? 'DOI: ' + doi : '', url ? 'URL: ' + url : ''].filter(Boolean).join('. ');
    return (head ? head + '. ' : '') + body + '.';
  }
  function matchEvidence(card, filters) {
    filters = filters || {};
    var category = filters.category || 'all';
    var relevance = filters.relevance || 'all';
    if (category !== 'all' && card.category !== category) return false;
    if (relevance !== 'all' && card.relevance !== relevance) return false;
    var q = String(filters.q || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!q) return true;
    // AC-19：DOI 字段以「DOI: <真实值>」参与搜索（仅为有 DOI 的卡生成，缺失时不匹配占位文案）
    var fields = [card.title, card.authors, card.year, card.venue, card.doi ? ['DOI:', card.doi].join(' ') : '', card.url, card.abstract || card.quote, card.limitations];
    for (var i = 0; i < fields.length; i += 1) {
      if (String(fields[i] == null ? '' : fields[i]).toLowerCase().indexOf(q) >= 0) return true;
    }
    return false;
  }
  function snapshotEvidenceCards() { return state.snapshot && Array.isArray(state.snapshot.evidenceCards) ? state.snapshot.evidenceCards : []; }
  function snapshotClaims() { return state.snapshot && Array.isArray(state.snapshot.claims) ? state.snapshot.claims : []; }
  function evidenceById(evId) {
    var cards = snapshotEvidenceCards();
    for (var i = 0; i < cards.length; i += 1) if (String(cards[i].id) === String(evId)) return cards[i];
    return null;
  }
  function claimById(claimId) {
    var claims = snapshotClaims();
    for (var i = 0; i < claims.length; i += 1) if (String(claims[i].id) === String(claimId)) return claims[i];
    return null;
  }
  function existingEvidenceIds(claim) {
    var ids = Array.isArray(claim && claim.evidenceIds) ? claim.evidenceIds : [];
    return ids.filter(function (id) { return Boolean(evidenceById(id)); });
  }
  function evidenceClaims(evId) {
    return snapshotClaims().filter(function (claim) {
      return Array.isArray(claim.evidenceIds) && claim.evidenceIds.indexOf(evId) >= 0;
    });
  }
  var VERIFY_ORDER = ['all', 'supported', 'weak', 'needs_evidence', 'unsupported', 'contradicted', 'not_checked'];
  var VERIFY_FILTER_LABEL = { all: '全部', supported: '已确认', weak: '证据较弱', needs_evidence: '需补证据', unsupported: '不支持', contradicted: '矛盾', not_checked: '未核验' };
  function mkBtn(text, cls, attrs) {
    var b = mk('button', 'btn sm' + (cls ? ' ' + cls : ''), text);
    b.type = 'button';
    if (attrs) Object.keys(attrs).forEach(function (k) { b.setAttribute(k, attrs[k]); });
    return b;
  }
  function claimVerifyKey(claim) {
    var v = claim && claim.verification;
    return Object.prototype.hasOwnProperty.call(VERIFY_LABEL, v) ? v : 'not_checked';
  }
  function syncEvidenceSubtabs(snapshot) {
    var claims = snapshot && Array.isArray(snapshot.claims) ? snapshot.claims : [];
    var cards = snapshot && Array.isArray(snapshot.evidenceCards) ? snapshot.evidenceCards : [];
    if (state.evidenceView === 'claims' && claims.length === 0) state.evidenceView = 'evidences';
    setText('evClaimCount', String(claims.length));
    setText('evCardCount', String(cards.length));
    var cb = byId('evtab-claims');
    if (cb) cb.disabled = claims.length === 0;
    var wbActive = isWbOverlayViewport() ? state.wbDrawerOpen : state.wbOpen;
    Array.prototype.forEach.call(document.querySelectorAll('[data-evidence-sub]'), function (b) {
      var on = b.getAttribute('data-evidence-sub') === state.evidenceView;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', (wbActive && on) ? '0' : '-1');
    });
    var claimsOn = state.evidenceView === 'claims';
    var p = byId('evPanel');
    if (p) p.setAttribute('aria-labelledby', 'evtab-' + state.evidenceView);
    var cv = byId('evClaimsView');
    if (cv) cv.hidden = !claimsOn;
    var et = byId('evTools');
    if (et) et.hidden = claimsOn || cards.length === 0;
    var note = byId('sourcesNote');
    if (note) note.hidden = claimsOn;
    var list = byId('sourcesList');
    if (list) list.hidden = claimsOn;
  }

  function renderClaimsView(snapshot) {
    var box = byId('wbClaimList');
    if (!box) return;
    var all = snapshot && Array.isArray(snapshot.claims) ? snapshot.claims : [];
    var counts = { all: all.length };
    all.forEach(function (c) { var k = claimVerifyKey(c); counts[k] = (counts[k] || 0) + 1; });
    var sel = byId('claimVerifyFilter');
    if (sel) {
      clear(sel);
      VERIFY_ORDER.forEach(function (k) {
        var o = document.createElement('option');
        o.value = k;
        o.textContent = VERIFY_FILTER_LABEL[k] + '（' + (counts[k] || 0) + '）';
        sel.appendChild(o);
      });
      sel.value = state.claimVerifyFilter;
    }
    var reset = byId('claimFilterReset');
    if (reset) reset.hidden = state.claimVerifyFilter === 'all';
    var filtered = all.filter(function (c) { return state.claimVerifyFilter === 'all' || claimVerifyKey(c) === state.claimVerifyFilter; });
    setText('claimFilterCount', '显示 ' + filtered.length + ' / ' + all.length + ' 条主张');
    clear(box);
    var empty = byId('claimEmptyState');
    if (empty) {
      var et = empty.querySelector('.ev-empty-title'), eh = empty.querySelector('.ev-empty-hint'), er = empty.querySelector('[data-claim-reset]');
      if (et) et.textContent = all.length === 0 ? '尚无主张台账' : '没有匹配的主张';
      if (eh) eh.textContent = all.length === 0 ? '起草阶段后生成。' : '试试其他核验状态，或重置筛选。';
      if (er) er.hidden = all.length === 0;
      empty.hidden = filtered.length > 0;
    }
    filtered.forEach(function (claim) {
      var key = claimVerifyKey(claim);
      var li = mk('div', 'claim-item');
      li.id = 'wb-claim-' + safeDomId(claim.id || '');
      li.setAttribute('tabindex', '-1');
      li.setAttribute('data-claim-id', claim.id || '');
      li.setAttribute('data-verification', key);
      append(li, mk('span', 'cl-id', claim.id || '—'), ' ', mk('span', 'badge ' + (key === 'supported' ? 'real' : (key === 'contradicted' ? 'danger' : 'warn')), VERIFY_LABEL[key]));
      append(li, mk('p', 'cl-text', claim.text || ''));
      var existing = existingEvidenceIds(claim), arts = Array.isArray(claim.artifactIds) ? claim.artifactIds : [], fs = findingsOfClaim(snapshot, claim.id);
      append(li, mk('p', 'cl-meta', '证据 ' + existing.length + ' 张 · 产物 ' + arts.length + ' 项 · 审稿发现 ' + fs.length + ' 条'));
      var actions = mk('div', 'ev-actions');
      if (existing.length > 0) append(actions, mkBtn('查看证据' + (existing.length > 1 ? '（' + existing.length + '）' : ''), 'cl-jump-ev', { 'data-jump-evidence': existing[0], 'data-jump-evidence-list': existing.join(','), 'data-claim-id': claim.id || '', 'aria-label': '查看证据：主张 ' + idOrdinal(claim.id) + '（' + existing.length + ' 张证据卡）' }));
      if (fs.length > 0) append(actions, mkBtn('查看审稿发现' + (fs.length > 1 ? '（' + fs.length + '）' : ''), '', { 'data-wb-jump-finding': fs[0].id || '', 'aria-label': '查看审稿发现 ' + idOrdinal(fs[0].id) }));
      append(li, actions);
      box.appendChild(li);
    });
  }

  function renderWbGate(snapshot) {
    var box = byId('wbGateList');
    if (!box) return;
    clear(box);
    var findings = snapshot && Array.isArray(snapshot.findings) ? sortedFindings(snapshot.findings) : [];
    var open = findings.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; }).length;
    var summary = byId('wbGateSummary');
    if (summary) summary.textContent = findings.length === 0 ? '尚无审稿发现' : ('待处理 ' + open + ' / ' + findings.length + ' 条');
    if (findings.length === 0) {
      var empty = mk('div', 'empty-hint wb-empty');
      empty.id = 'wbGateEmpty';
      empty.setAttribute('role', 'status');
      append(empty, mk('p', 'wb-empty-title', '尚无审稿发现'), mk('p', 'meta', '审稿阶段后生成。'));
      box.appendChild(empty);
      return;
    }
    findings.forEach(function (f) {
      var li = mk('div', 'finding-item ' + (f.severity || 'minor'));
      li.id = 'wb-finding-' + safeDomId(f.id || '');
      li.setAttribute('tabindex', '-1');
      li.setAttribute('data-wb-finding', f.id || '');
      append(li, mk('span', 'fi-id', f.id || '—'), ' ', mk('span', 'badge ' + (f.severity === 'blocker' ? 'danger' : (f.severity === 'major' ? 'warn' : '')), (SEVERITY_LABEL[f.severity] || f.severity || '—') + ' · ' + (FINDING_CAT_LABEL[f.category] || f.category || '—')), ' ', mk('span', 'di-status', findingStatusLabel(snapshot, f)));
      append(li, mk('p', 'cl-text', localizeFindingEnums(f.message || '')));
      var claim = f.claimId ? claimById(f.claimId) : null;
      if (claim) append(li, mk('p', 'cl-meta', '涉及主张 ' + idOrdinal(claim.id) + '：' + (claim.text || '')));
      var dec = lastDecisionFor(snapshot, f.id);
      if (dec) append(li, mk('p', 'cl-meta', '决定：' + (ACTION_LABEL[dec.action] || dec.action || '—')));
      var actions = mk('div', 'ev-actions');
      if (f.severity === 'blocker' && f.status === 'open') append(actions, mkBtn('去处理', 'primary', { 'data-wb-goto-decision': f.id || '', 'aria-label': '去处理审稿发现 ' + idOrdinal(f.id) }));
      if (claim) append(actions, mkBtn('查看主张', '', { 'data-jump-claim': claim.id, 'aria-label': '查看主张 ' + idOrdinal(claim.id) }));
      append(li, actions);
      box.appendChild(li);
    });
  }

  function syncWorkbenchPanels(snapshot) {
    syncEvidenceSubtabs(snapshot);
    renderClaimsView(snapshot);
    renderWbGate(snapshot);
  }
  function setEvidenceView(next) {
    if (next !== 'claims' && next !== 'evidences') return;
    if (next === 'claims' && snapshotClaims().length === 0) return;
    state.evidenceView = next;
    renderWorkbench();
    var btn = byId('evtab-' + next);
    if (btn) focusTarget(btn);
  }
  function jumpToWbDecision(findingId) {
    var target = null;
    Array.prototype.forEach.call(document.querySelectorAll('#decisionForm [data-decision-for]'), function (el) {
      if (!target && String(el.getAttribute('data-decision-for')) === String(findingId)) target = el;
    });
    if (!target) target = byId('decision-' + safeDomId(findingId || ''));
    if (!target) { announce('未找到对应人工闸门决定'); toast('未找到对应人工闸门决定'); return; }
    if (isWbOverlayViewport() || isMobileViewport()) closeWorkbench({ restoreFocus: false });
    openAncestorFold(target);
    scrollElementIntoMain(target);
    var act = target.querySelector('[data-gate-action="accept"]:not(:disabled)') || target.querySelector('[data-gate-action]:not(:disabled)') || target.querySelector('textarea:not(:disabled)') || target.querySelector('[data-decision-confirm]:not(:disabled)') || target;
    if (!act.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(act.tagName)) act.setAttribute('tabindex', '-1');
    focusTarget(act);
    announce('已定位人工闸门：审稿发现 ' + idOrdinal(findingId));
  }
  function jumpToWbFinding(findingId) {
    state.wbTab = 'gate';
    renderWorkbench();
    var row = byId('wb-finding-' + safeDomId(findingId || ''));
    if (!row) { announce('未找到对应审稿发现 ' + idOrdinal(findingId)); return; }
    row.classList.add('is-crosslink-target');
    if (!row.querySelector('.crosslink-flag')) {
      var flag = mk('span', 'crosslink-flag', '已定位');
      flag.setAttribute('aria-hidden', 'true');
      row.insertBefore(flag, row.firstChild);
    }
    var panel = byId('wbPanel');
    if (panel) {
      var pr = panel.getBoundingClientRect();
      var rr = row.getBoundingClientRect();
      if (rr.top < pr.top + 8 || rr.bottom > pr.bottom - 8) panel.scrollTop += (rr.top - pr.top) - 12;
    }
    focusTarget(row);
    announce('已定位审稿发现 ' + idOrdinal(findingId));
  }
  function clearCopyTimers() {
    Object.keys(state.copyTimers || {}).forEach(function (key) { clearTimeout(state.copyTimers[key]); });
    state.copyTimers = {};
  }
  function removeCrosslinkFlags() {
    Array.prototype.forEach.call(document.querySelectorAll('.crosslink-flag'), function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
  }
  function clearCrosslinkHighlight() {
    Array.prototype.forEach.call(document.querySelectorAll('.is-crosslink-target'), function (el) { el.classList.remove('is-crosslink-target'); });
    removeCrosslinkFlags();
  }
  function markCrosslinkTarget(el, style) {
    if (!el) return;
    el.classList.add('is-crosslink-target');
    var flag = mk('span', 'crosslink-flag', '已定位');
    flag.setAttribute('aria-hidden', 'true');
    if (style === 'card') {
      var actions = el.querySelector('.ev-actions');
      if (actions) actions.insertBefore(flag, actions.firstChild); else el.insertBefore(flag, el.firstChild);
    } else {
      el.insertBefore(flag, el.firstChild);
    }
  }
  function originInfo(origin) {
    origin = origin || {};
    var kind = origin.kind || '';
    var id = origin.id || '';
    if (kind === 'claim') return { text: '来自主张 ' + idOrdinal(id), button: '返回主张', aria: '返回主张 ' + idOrdinal(id), announceReturn: '已返回主张 ' + idOrdinal(id) };
    if (kind === 'finding') return { text: '来自审稿发现 ' + idOrdinal(id), button: '返回审稿发现', aria: '返回审稿发现 ' + idOrdinal(id), announceReturn: '已返回审稿发现 ' + idOrdinal(id) };
    if (kind === 'decision') return { text: '来自决定 ' + idOrdinal(id), button: '返回决定', aria: '返回决定 ' + idOrdinal(id), announceReturn: '已返回决定 ' + idOrdinal(id) };
    return null;
  }
  function setBackBar(origin) {
    var bar = byId('wbCrosslinkBack');
    if (!bar) return;
    var txt = byId('wbCrosslinkBackText');
    var btn = bar.querySelector('[data-crosslink-back]');
    var info = originInfo(origin);
    if (!info) {
      bar.hidden = true;
      if (txt) txt.textContent = '';
      if (btn) { btn.textContent = '返回'; btn.setAttribute('aria-label', '返回来源'); }
      return;
    }
    if (txt) txt.textContent = info.text;
    if (btn) { btn.textContent = info.button; btn.setAttribute('aria-label', info.aria); }
    bar.hidden = false;
  }
  function applyCrosslinkHighlight() {
    clearCrosslinkHighlight();
    var cl = state.crosslink;
    if (!cl) return;
    if (cl.kind === 'evidence') {
      (cl.ids || []).forEach(function (id) {
        var card = byId('evidence-' + safeDomId(id));
        if (card) markCrosslinkTarget(card, 'card');
      });
    } else if (cl.kind === 'claim') {
      var claimEl = byId('claim-' + safeDomId(cl.primaryId));
      if (claimEl) markCrosslinkTarget(claimEl, 'el');
    } else if (cl.kind === 'finding') {
      var findingEl = byId('finding-' + safeDomId(cl.primaryId));
      if (findingEl) markCrosslinkTarget(findingEl, 'el');
    } else if (cl.kind === 'decision') {
      var decisionEl = byId('decision-' + safeDomId(cl.primaryId));
      if (decisionEl) markCrosslinkTarget(decisionEl, 'el');
    }
  }
  function reapplyCrosslink() {
    var cl = state.crosslink;
    if (!cl) { setBackBar(null); return; }
    if (cl.kind === 'evidence') {
      var existing = (cl.ids || []).filter(function (id) { return Boolean(evidenceById(id)); });
      if (existing.length === 0) { state.crosslink = null; setBackBar(null); clearCrosslinkHighlight(); return; }
      cl.ids = existing;
      cl.primaryId = existing[0];
      applyCrosslinkHighlight();
      setBackBar(cl.origin);
      return;
    }
    if (cl.kind === 'claim') {
      if (!claimById(cl.primaryId) || !byId('claim-' + safeDomId(cl.primaryId))) { state.crosslink = null; setBackBar(null); clearCrosslinkHighlight(); return; }
      applyCrosslinkHighlight();
      setBackBar(null);
      return;
    }
    if (cl.kind === 'finding') {
      if (!byId('finding-' + safeDomId(cl.primaryId))) { state.crosslink = null; setBackBar(null); clearCrosslinkHighlight(); return; }
      applyCrosslinkHighlight();
      setBackBar(null);
      return;
    }
    if (cl.kind === 'decision') {
      if (!byId('decision-' + safeDomId(cl.primaryId))) { state.crosslink = null; setBackBar(null); clearCrosslinkHighlight(); return; }
      applyCrosslinkHighlight();
      setBackBar(null);
    }
  }
  function syncEvidenceToolControls() {
    var search = byId('evSearch');
    if (search && search.value !== state.evidenceQuery) search.value = state.evidenceQuery;
    var cat = byId('evFilterCategory');
    if (cat) cat.value = state.evidenceCategory;
    var rel = byId('evFilterRelevance');
    if (rel) rel.value = state.evidenceRelevance;
    var clearBtn = byId('evSearchClear');
    if (clearBtn) clearBtn.hidden = state.evidenceQuery.trim() === '';
    var resetBtn = byId('evFilterReset');
    if (resetBtn) resetBtn.hidden = !(state.evidenceQuery.trim() !== '' || state.evidenceCategory !== 'all' || state.evidenceRelevance !== 'all');
  }
  function clearCrosslinkForManualFilter() {
    state.crosslink = null;
    setBackBar(null);
    clearCrosslinkHighlight();
  }
  function applyEvidenceFilter() {
    if (state.snapshot) renderSources(state.snapshot);
    else syncEvidenceToolControls();
  }
  function resetCrosslinkAndEvidenceState() {
    clearCopyTimers();
    state.wbWidth = WB_WIDTH_DEFAULT;
    state.wbTab = 'evidence';
    state.evidenceView = 'evidences';
    state.claimVerifyFilter = 'all';
    state.wbOpen = false;
    state.wbDrawerOpen = false;
    applyWbWidth();
    state.evidenceQuery = '';
    state.evidenceCategory = 'all';
    state.evidenceRelevance = 'all';
    state.crosslink = null;
    state.wbReturnFocus = null;
    setBackBar(null);
    clearCrosslinkHighlight();
    syncEvidenceToolControls();
    setText('evFilterCount', '显示 0 / 0 张');
    var tools = byId('evTools');
    if (tools) tools.hidden = true;
    state.exportBusy = false;
    state.lastExport = null;
    state.exportConfirmOpen = false;
    state.exportPreviewFile = null;
    state.exportPreviewModalOpen = false;
    state.exportPreviewTrigger = null;
    state.exportPreviewPreExport = false;
    state.exportPreviewBusy = false;
    state.exportPreviewData = null;
    state.wbReplayOpen = false;
    Object.keys(state.exportCopyTimers || {}).forEach(function (k) { clearTimeout(state.exportCopyTimers[k]); });
    state.exportCopyTimers = {};
    var cm = byId('exportConfirmModal'); if (cm) cm.hidden = true;
    var pm = byId('exportPreviewModal'); if (pm) pm.hidden = true;
    var pErr = byId('exportPreviewError'); if (pErr) { pErr.hidden = true; clear(pErr); }
    var pH = byId('exportPreviewHashes'); if (pH) clear(pH);
    var pS = byId('exportPreviewState'); if (pS) pS.textContent = '';
    var eb = byId('exportError'); if (eb) { eb.hidden = true; clear(eb); }
    var sb = byId('exportSummaryBar'); if (sb) { sb.hidden = true; clear(sb); sb.removeAttribute('data-exported-at'); sb.removeAttribute('data-gap-count'); sb.removeAttribute('data-file-count'); }
    var rb = byId('wbReplayBox'); if (rb) { rb.hidden = true; clear(rb); }
    var es = byId('exportSection'); if (es) es.removeAttribute('aria-busy');
    var or = byId('btnOpenReplay'); if (or) or.disabled = true;
    setAppModalInert(false);
    updateArtifactsHint(null);
  }
  function resetEvidenceFilters() {
    state.evidenceQuery = '';
    state.evidenceCategory = 'all';
    state.evidenceRelevance = 'all';
    clearCrosslinkForManualFilter();
    syncEvidenceToolControls();
    applyEvidenceFilter();
    var search = byId('evSearch');
    if (search) { try { search.focus({ preventScroll: true }); } catch (e) { try { search.focus(); } catch (e2) { /* ignore */ } } }
    var total = snapshotEvidenceCards().length;
    announce('已重置筛选，显示 ' + total + ' / ' + total + ' 张');
  }
  function copyCitation(evId, btn) {
    var card = evidenceById(evId);
    if (!card) return;
    var citation = formatEvidenceCitation(card);
    var safeId = safeDomId(evId);
    var cardEl = byId('evidence-' + safeId);
    var hint = cardEl ? cardEl.querySelector('#ev-copy-hint-' + safeId) : byId('ev-copy-hint-' + safeId);
    var titleShort = normCitationText(card.title || '未提供标题').slice(0, 24);
    function finish(ok) {
      if (btn && btn.isConnected) {
        btn.textContent = ok ? '已复制' : '复制失败';
        btn.setAttribute('data-copy-state', ok ? 'ok' : 'error');
      }
      if (hint) hint.textContent = ok ? '已复制引用（纯文本）' : '复制失败：无法写入剪贴板，请在下方手动复制。';
      if (ok) {
        if (cardEl) {
          var oldFb = cardEl.querySelector('.ev-copy-fallback');
          if (oldFb && oldFb.parentNode) oldFb.parentNode.removeChild(oldFb);
        }
        announce('已复制引用：' + titleShort);
      } else {
        if (cardEl) {
          var fb = cardEl.querySelector('.ev-copy-fallback');
          if (!fb) {
            fb = mk('div', 'ev-copy-fallback');
            var label = mk('label', null, '纯文本引用（手动复制）');
            label.setAttribute('for', 'ev-copy-fallback-' + safeId);
            var ta = mk('textarea', 'ev-copy-fallback-text');
            ta.id = 'ev-copy-fallback-' + safeId;
            ta.readOnly = true;
            ta.rows = 2;
            ta.addEventListener('focus', function () { try { ta.select(); } catch (e) { /* ignore */ } });
            ta.addEventListener('click', function () { try { ta.select(); } catch (e) { /* ignore */ } });
            append(fb, label, ta);
            var actions = cardEl.querySelector('.ev-actions');
            if (actions) append(actions, fb); else append(cardEl, fb);
          }
          var ta2 = fb.querySelector('textarea');
          if (ta2) ta2.value = citation;
        }
        announce('复制失败：请手动复制引用文本');
      }
      if (btn) {
        if (state.copyTimers[safeId]) clearTimeout(state.copyTimers[safeId]);
        state.copyTimers[safeId] = setTimeout(function () {
          delete state.copyTimers[safeId];
          if (btn.isConnected) { btn.textContent = '复制引用'; btn.removeAttribute('data-copy-state'); }
        }, ok ? 1800 : 2400);
      }
    }
    var p;
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        finish(false);
        return;
      }
      p = navigator.clipboard.writeText(citation);
    } catch (e) {
      finish(false);
      return;
    }
    Promise.resolve(p).then(function () { finish(true); }, function () { finish(false); });
  }
  function scrollElementIntoMain(el) {
    var main = byId('main');
    if (!main || !el) return;
    var mr = main.getBoundingClientRect();
    var er = el.getBoundingClientRect();
    main.scrollTop = Math.max(0, main.scrollTop + (er.top - mr.top) - 12);
  }
  function focusTarget(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { /* ignore */ } }
  }
  function openAncestorFold(el) {
    var fold = el && el.closest ? el.closest('details') : null;
    if (fold) fold.open = true;
  }
  function jumpToEvidence(ids, origin) {
    var raw = Array.isArray(ids) ? ids : [ids];
    var existing = [];
    raw.forEach(function (id) {
      if (id && evidenceById(id) && existing.indexOf(id) < 0) existing.push(id);
    });
    if (existing.length === 0) {
      announce('未找到对应证据卡');
      toast('未找到对应证据卡');
      return false;
    }
    var hadFilter = state.evidenceQuery.trim() !== '' || state.evidenceCategory !== 'all' || state.evidenceRelevance !== 'all';
    state.evidenceQuery = '';
    state.evidenceCategory = 'all';
    state.evidenceRelevance = 'all';
    state.evidenceView = 'evidences';
    syncEvidenceToolControls();
    openWorkbench('evidence');
    applyEvidenceFilter();
    state.crosslink = { kind: 'evidence', ids: existing, primaryId: existing[0], origin: origin || null };
    state.wbReturnFocus = origin && origin.trigger ? origin.trigger : state.wbReturnFocus;
    clearCrosslinkHighlight();
    applyCrosslinkHighlight();
    setBackBar(origin);
    syncOverlays();
    var panel = byId('wbPanel');
    var card = byId('evidence-' + safeDomId(existing[0]));
    if (panel && card) {
      var pr = panel.getBoundingClientRect();
      var cr = card.getBoundingClientRect();
      panel.scrollTop = Math.max(0, panel.scrollTop + (cr.top - pr.top) - 12);
    }
    focusTarget(card);
    var firstCard = evidenceById(existing[0]);
    var titleShort = normCitationText((firstCard && firstCard.title) || '未提供标题').slice(0, 24);
    var info = originInfo(origin);
    var text = (hadFilter ? '已重置筛选；' : '') + '已定位证据卡：' + titleShort +
      (existing.length > 1 ? ' 等 ' + existing.length + ' 张' : '') +
      (info ? '；' + info.text : '');
    announce(text);
    return true;
  }
  function jumpToClaim(claimId, origin) {
    var claim = claimById(claimId);
    if (!claim) {
      announce('未找到对应主张 ' + idOrdinal(claimId));
      toast('未找到对应主张 ' + idOrdinal(claimId));
      return false;
    }
    if (isMobileViewport() && state.wbDrawerOpen) closeWorkbench({ restoreFocus: false });
    var el = byId('claim-' + safeDomId(claimId));
    if (!el) {
      announce('未找到对应主张 ' + idOrdinal(claimId));
      toast('未找到对应主张 ' + idOrdinal(claimId));
      return false;
    }
    openAncestorFold(el);
    state.crosslink = { kind: 'claim', ids: [claimId], primaryId: claimId, origin: origin || null };
    state.wbReturnFocus = origin && origin.trigger ? origin.trigger : state.wbReturnFocus;
    clearCrosslinkHighlight();
    applyCrosslinkHighlight();
    setBackBar(null);
    syncOverlays();
    scrollElementIntoMain(el);
    focusTarget(el);
    var claims = snapshotClaims();
    var idx = -1;
    for (var i = 0; i < claims.length; i += 1) {
      if (String(claims[i].id) === String(claimId)) { idx = i; break; }
    }
    announce('已定位主张 ' + idOrdinal(claimId) + (idx >= 0 ? '（第 ' + (idx + 1) + ' / ' + claims.length + ' 条）' : ''));
    return true;
  }
  function goBackCrosslink() {
    var cl = state.crosslink;
    if (!cl || !cl.origin) return;
    var origin = cl.origin;
    if (isMobileViewport() && state.wbDrawerOpen) closeWorkbench({ restoreFocus: false });
    if (origin.kind === 'claim') {
      var claimId = origin.id;
      var claimEl = byId('claim-' + safeDomId(claimId));
      if (!claimEl) { announce('未找到对应主张 ' + idOrdinal(claimId)); toast('未找到对应主张 ' + idOrdinal(claimId)); return; }
      openAncestorFold(claimEl);
      state.crosslink = { kind: 'claim', ids: [claimId], primaryId: claimId, origin: null };
      clearCrosslinkHighlight();
      applyCrosslinkHighlight();
      setBackBar(null);
      syncOverlays();
      scrollElementIntoMain(claimEl);
      focusTarget(claimEl);
      announce('已返回主张 ' + idOrdinal(claimId));
      return;
    }
    if (origin.kind === 'finding' || origin.kind === 'decision') {
      var id = origin.id;
      var prefix = origin.kind === 'finding' ? 'finding-' : 'decision-';
      var targetEl = byId(prefix + safeDomId(id));
      if (!targetEl) {
        var miss = origin.kind === 'finding' ? '未找到对应审稿发现 ' : '未找到对应决定 ';
        announce(miss + idOrdinal(id)); toast(miss + idOrdinal(id)); return;
      }
      openAncestorFold(targetEl);
      state.crosslink = { kind: origin.kind, ids: [id], primaryId: id, origin: null };
      clearCrosslinkHighlight();
      applyCrosslinkHighlight();
      setBackBar(null);
      syncOverlays();
      scrollElementIntoMain(targetEl);
      focusTarget(targetEl);
      announce(origin.kind === 'finding' ? '已返回审稿发现 ' + idOrdinal(id) : '已返回决定 ' + idOrdinal(id));
    }
  }
  function originFromTrigger(el, fallbackKind) {
    if (!el || !el.closest) return { kind: fallbackKind || 'claim', id: el && el.getAttribute ? (el.getAttribute('data-claim-id') || '') : '', trigger: el };
    var card = el.closest('.evidence-card');
    if (card) return { kind: 'evidence', id: card.getAttribute('data-evidence-id') || '', trigger: el };
    var review = el.closest('#reviewList');
    if (review) {
      var fi = el.closest('[data-finding-id]');
      return { kind: 'finding', id: fi ? (fi.getAttribute('data-finding-id') || '') : '', trigger: el };
    }
    var decision = el.closest('#decisionForm');
    if (decision) {
      var di = el.closest('[data-decision-record],[data-decision-for]');
      return { kind: 'decision', id: di ? (di.getAttribute('data-decision-record') || di.getAttribute('data-decision-for') || '') : '', trigger: el };
    }
    var claimItem = el.closest('.claim-item');
    if (claimItem) return { kind: 'claim', id: claimItem.getAttribute('data-claim-id') || el.getAttribute('data-claim-id') || '', trigger: el };
    return { kind: fallbackKind || 'claim', id: el.getAttribute('data-claim-id') || '', trigger: el };
  }
  function evidenceEmptyBlock(snapshot) {
    var box = mk('div', 'empty-hint wb-empty');
    box.id = 'sourcesEmptyHint';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    var insuff = Boolean(snapshot && snapshot.run && snapshot.run.status === 'failed' && snapshot.run.error && snapshot.run.error.code === 'INSUFFICIENT_EVIDENCE');
    append(box, mk('p', 'wb-empty-title', '尚无证据卡'));
    append(box, mk('p', 'meta', insuff
      ? '未检索到可核验来源：本次没有生成证据卡，也未生成伪造来源或档案。'
      : '运行并完成检索后，证据卡会逐字段显示在这里；缺失字段写「未提供」，不编造。'));
    return box;
  }
  function renderEvidenceEmpty(snapshot) {
    var list = byId('sourcesList');
    if (!list) return;
    clear(list);
    append(list, evidenceEmptyBlock(snapshot));
  }
  function renderSources(snapshot) {
    var list = byId('sourcesList');
    if (!list) return;
    clearCopyTimers();
    clear(list);
    var cards = Array.isArray(snapshot.evidenceCards) ? snapshot.evidenceCards : [];
    var tools = byId('evTools');
    setText('sourcesSummary', cards.length + ' 张');
    if (cards.length === 0) {
      if (tools) tools.hidden = true;
      setText('evFilterCount', '显示 0 / 0 张');
      setBackBar(null);
      clearCrosslinkHighlight();
      append(list, evidenceEmptyBlock(snapshot));
      updateWbCounts();
      return;
    }
    if (tools) tools.hidden = false;
    syncEvidenceToolControls();
    var filtered = cards.filter(function (card) {
      return matchEvidence(card, { q: state.evidenceQuery, category: state.evidenceCategory, relevance: state.evidenceRelevance });
    });
    setText('evFilterCount', '显示 ' + filtered.length + ' / ' + cards.length + ' 张');
    if (filtered.length === 0) {
      var empty = mk('div', 'ev-empty');
      empty.id = 'evEmptyState';
      append(empty, mk('p', 'ev-empty-title', '没有匹配的证据卡'));
      append(empty, mk('p', 'ev-empty-hint meta', '试试更短的关键词，或重置类别/相关度筛选。'));
      var resetBtn = mk('button', 'btn sm', '重置筛选');
      resetBtn.type = 'button';
      resetBtn.setAttribute('data-ev-reset', '');
      append(empty, resetBtn);
      append(list, empty);
      updateWbCounts();
      return;
    }
    filtered.forEach(function (card) {
      var idSafe = safeDomId(card.id || 'ev');
      var article = mk('article', 'evidence-card');
      article.id = 'evidence-' + idSafe;
      article.setAttribute('tabindex', '-1');
      var titleId = 'ev-' + idSafe + '-title';
      article.setAttribute('aria-labelledby', titleId);
      article.setAttribute('data-evidence-id', card.id || '');
      var badges = mk('div', 'badge-row');
      var cat = card.category || '';
      append(badges, mk('span', 'badge ' + (cat === 'real_public' ? 'real' : 'warn'), CATEGORY_LABEL[cat] || cat || '未提供类别'));
      append(badges, mk('span', 'badge', RELEVANCE_LABEL[card.relevance] || card.relevance || '相关度未提供'));
      if (card.provider) append(badges, mk('span', 'badge', card.provider));
      if (card.origin === 'offline_demo_fallback') append(badges, mk('span', 'badge warn', '离线降级演示'));
      if (card.quoteType === 'title_only') append(badges, mk('span', 'badge warn', '仅题录'));
      append(article, badges);
      var h3 = mk('h3', null, card.title || '未提供标题');
      h3.id = titleId;
      append(article, h3);
      var actions = mk('div', 'ev-actions');
      var relatedClaims = evidenceClaims(card.id);
      if (relatedClaims.length === 0) {
        append(actions, mk('span', 'ev-no-claim meta', '未被主张引用'));
      } else {
        relatedClaims.forEach(function (claim) {
          var cbtn = mk('button', 'btn sm ev-claim-link', '关联主张 ' + idOrdinal(claim.id));
          cbtn.type = 'button';
          cbtn.setAttribute('data-jump-claim', claim.id || '');
          cbtn.setAttribute('data-evidence-id', card.id || '');
          cbtn.setAttribute('aria-label', '关联主张 ' + idOrdinal(claim.id) + '：' + normCitationText(claim.text || '').slice(0, 20));
          append(actions, cbtn);
        });
      }
      var copyBtn = mk('button', 'btn sm ev-copy-btn', '复制引用');
      copyBtn.type = 'button';
      copyBtn.setAttribute('data-copy-citation', card.id || '');
      copyBtn.setAttribute('aria-label', '复制引用：' + (card.title || '未提供标题'));
      var hintId = 'ev-copy-hint-' + idSafe;
      copyBtn.setAttribute('aria-describedby', hintId);
      append(actions, copyBtn);
      var copyHint = mk('span', 'ev-copy-hint meta', '');
      copyHint.id = hintId;
      append(actions, copyHint);
      append(article, actions);
      var dl = mk('dl', 'ev-dl');
      append(dl, mk('dt', null, '作者'), mk('dd', null, card.authors || '未提供作者'));
      append(dl, mk('dt', null, '年份'), mk('dd', null, card.year || '未提供年份'));
      append(dl, mk('dt', null, '发表来源'), mk('dd', null, card.venue || '未提供发表来源'));
      var doiDd = mk('dd');
      if (card.doi) {
        append(doiDd, String(card.doi) + ' ');
        var doiLink = extLink('https://doi.org/' + encodeURI(card.doi), '打开 DOI', '在新窗口打开 DOI（外部链接）');
        if (doiLink) append(doiDd, doiLink); else append(doiDd, '（DOI 非有效链接）');
      } else append(doiDd, '未提供 DOI');
      append(dl, mk('dt', null, 'DOI'), doiDd);
      var urlDd = mk('dd');
      if (card.url) {
        var urlLink = extLink(card.url, card.url, '在新窗口打开 URL（外部链接）');
        if (urlLink) { urlLink.className = 'source-link'; append(urlDd, urlLink); }
        else append(urlDd, '未提供 URL（仅支持 http/https）');
      } else append(urlDd, '未提供 URL');
      append(dl, mk('dt', null, 'URL'), urlDd);
      append(dl, mk('dt', null, '类别'), mk('dd', null, CATEGORY_LABEL[cat] || cat || '未提供类别'));
      append(dl, mk('dt', null, '相关度'), mk('dd', null, RELEVANCE_LABEL[card.relevance] || card.relevance || '未提供相关度'));
      append(dl, mk('dt', null, '局限'), mk('dd', null, card.limitations || '未说明局限'));
      append(article, dl);
      var abs = card.abstract || card.quote || '';
      var absWrap = mk('div', 'ev-abstract');
      append(absWrap, mk('span', 'meta', '摘要：'));
      if (abs) {
        var absId = 'ev-' + idSafe + '-abstract';
        var absText = mk('div', 'abstract-text', abs);
        absText.id = absId;
        append(absWrap, absText);
        if (abs.length > 180) {
          var moreBtn = mk('button', 'link-btn ev-more-btn', '展开摘要');
          moreBtn.type = 'button';
          moreBtn.setAttribute('aria-expanded', 'false');
          moreBtn.setAttribute('aria-controls', absId);
          append(absWrap, ' ', moreBtn);
        }
      } else append(absWrap, mk('span', null, '未提供摘要'));
      append(article, absWrap);
      var tech = mk('details', 'ev-tech');
      append(tech, mk('summary', null, '技术详情（sourceHash 短哈希 / 检索时间）'));
      append(tech, mk('p', 'hash', '检索时间：' + (card.retrievedAt ? fmtTime(card.retrievedAt) : '未提供检索时间')));
      append(tech, mk('p', 'hash', '来源哈希：' + (card.sourceHash || '未提供来源哈希')));
      append(tech, mk('p', 'hash', '来源串：' + (card.source || '未提供来源')));
      if (card.quoteType) append(tech, mk('p', 'hash', '引文类型：' + card.quoteType));
      append(article, tech);
      list.appendChild(article);
    });
    updateWbCounts();
  }
  function localizeFindingEnums(text) {
    return String(text == null ? '' : text).replace(/\[(blocker|major|minor)\/([a-z_]+)\]/g, function (m, sev, cat) {
      return '[' + (SEVERITY_LABEL[sev] || sev) + ' · ' + (FINDING_CAT_LABEL[cat] || cat) + ']';
    }).replace(/主张标为 (supported|weak|needs_evidence|unsupported|contradicted|not_checked) 且缺少证据\/产物支持：/g, function (m, k) {
      return '主张标为「' + (VERIFY_LABEL[k] || k) + '」且缺少证据/产物支持：';
    }).replace(/主张核验状态为 (supported|weak|needs_evidence|unsupported|contradicted|not_checked)，证据强度有限：/g, function (m, k) {
      return '主张核验状态为「' + (VERIFY_LABEL[k] || k) + '」，证据强度有限：';
    });
  }
  function clientUnresolvedGaps(snapshot) {
    if (!snapshot) return [];
    if (Array.isArray(snapshot.unresolvedGaps)) return snapshot.unresolvedGaps;
    var out = [];
    var run = snapshot.run || {};
    (run.gaps || []).forEach(function (g) {
      out.push({ id: 'c-gap-' + (out.length + 1), type: '检索缺口', claimId: null, message: (g.provider ? '[' + g.provider + '] ' : '') + (g.message || g.code || ''), handling: '保持公开披露' });
    });
    (snapshot.findings || []).forEach(function (f) {
      if (f.severity === 'minor' || f.status === 'resolved') return;
      out.push({ id: 'c-gap-' + (out.length + 1), type: f.category === 'no_evidence' ? '缺证据' : (f.severity === 'major' ? '证据较弱' : '未核验'), claimId: f.claimId || null, message: '[' + (SEVERITY_LABEL[f.severity] || f.severity) + ' · ' + (FINDING_CAT_LABEL[f.category] || f.category) + '] ' + (f.message || f.id), handling: f.status === 'overridden' ? '已人工覆盖（不算系统通过）' : '待人工决定' });
    });
    (snapshot.claims || []).forEach(function (c) {
      if (['weak', 'needs_evidence', 'unsupported', 'contradicted'].indexOf(c.verification) < 0) return;
      out.push({ id: 'c-gap-' + (out.length + 1), type: c.verification === 'needs_evidence' ? '缺证据' : '证据较弱', claimId: c.id, message: (c.id + ': ' + (c.text || '')).slice(0, 240), handling: '保持公开披露' });
    });
    return out;
  }
  function gapsListEl(gaps) {
    var ul = mk('ul', 'gaps-list');
    gaps.forEach(function (g) {
      var li = mk('li');
      li.setAttribute('data-gap-id', g.id || '');
      li.setAttribute('data-gap-type', g.type || '');
      append(li, mk('span', 'gap-type', '[' + (g.type || '缺口') + '] '));
      if (g.claimId) append(li, ' 关联主张 ' + g.claimId + '：');
      else append(li, ' ');
      append(li, localizeFindingEnums(g.message || ''));
      append(li, '；当前处理：' + (g.handling || '保持公开披露'));
      ul.appendChild(li);
    });
    return ul;
  }
  function renderGapsInto(container, gaps, opts) {
    opts = opts || {};
    if (!container) return;
    clear(container);
    container.setAttribute('data-gap-count', String(gaps.length));
    var headingText = gaps.length > 0
      ? '未解决缺口（' + gaps.length + '）：以下内容尚未被证据充分支持，已在档案中公开披露。'
      : '未发现未解决缺口';
    if (opts.compact) {
      var details = mk('details');
      var summary = mk('summary', null, '未解决缺口（' + gaps.length + '）· ' + (gaps.length > 0 ? '点击展开查看' : '未发现未解决缺口'));
      append(details, summary);
      if (gaps.length > 0) {
        var listWrap = mk('div');
        append(listWrap, mk('p', 'gap-title', headingText));
        append(listWrap, gapsListEl(gaps));
        append(details, listWrap);
      }
      container.appendChild(details);
    } else {
      var wrap = mk('div');
      append(wrap, mk('p', 'gap-title', headingText));
      if (gaps.length > 0) append(wrap, gapsListEl(gaps));
      container.appendChild(wrap);
    }
  }
  function renderGapsAll(snapshot) {
    var gaps = clientUnresolvedGaps(snapshot);
    state.unresolvedGaps = gaps;
    renderGapsInto(byId('unresolvedGaps'), gaps, { compact: false });
    renderGapsInto(byId('gateGaps'), gaps, { compact: true });
    renderGapsInto(byId('exportGaps'), gaps, { compact: true });
  }
  function renderLlm(snapshot) {
    var box = byId('llmAdvisory');
    if (!box) return;
    clear(box);
    var llm = snapshot.llm;
    var chip = byId('llmChip');
    if (!llm) {
      chip.textContent = '未调用';
      chip.className = 'chip';
      var p = mk('p', 'meta', '尚无模型建议。模型未配置或失败时会明确标注降级原因。');
      box.appendChild(p);
      return;
    }
    var statusText = llm.status === 'ok' ? '模型建议已生成（仅建议）' : (llm.status === 'cache_hit' ? '模型建议（缓存命中）' : (llm.status === 'not_run' ? '未调用' : '已降级'));
    chip.textContent = statusText;
    chip.className = 'chip ' + (llm.status === 'ok' || llm.status === 'cache_hit' ? 'warn' : (llm.status === 'degraded' ? 'warn' : ''));
    var metaBlock = mk('div', 'model-block');
    metaBlock.setAttribute('role', 'note');
    metaBlock.setAttribute('aria-label', '模型建议，非证据');
    var mh = mk('h3');
    append(mh, mk('span', 'badge model', '模型建议，非证据'), ' 模型调用状态（仅作建议，不可作为证据）');
    append(metaBlock, mh);
    append(metaBlock, mk('p', 'model-note', '以下内容由模型生成，仅作建议，不是证据，需人工核对或证据支持。'));
    append(metaBlock, mk('p', 'meta', '状态：' + (LLM_STATUS_LABEL[llm.status] || llm.status || '—') + '；原因：' + (llm.reason ? (LLM_REASON_LABEL[llm.reason] || llm.reason) : '—') + '；模型：' + (llm.model || '—') + '；缓存：' + (llm.cached ? '是' : '否') + '；尝试：' + (llm.attempts || 0) + ' 次；tokens：' + ((llm.tokens && llm.tokens.prompt) || 0) + '+' + ((llm.tokens && llm.tokens.completion) || 0) + '；估算成本：' + (llm.costUsd || 0) + ' USD（仅留痕）'));
    append(metaBlock, mk('p', 'meta', '模型输出不进入证据卡、主张台账、工作区或人工闸门；引用未命中本轮检索证据的建议已被拒绝，仅作草稿/审稿提示。'));
    box.appendChild(metaBlock);
    if (llm.advisory) {
      var adv = llm.advisory;
      var sumBlock = mk('div', 'model-block');
      sumBlock.setAttribute('role', 'note');
      sumBlock.setAttribute('aria-label', '模型建议，非证据');
      var sh = mk('h3'); append(sh, mk('span', 'badge model', '模型建议，非证据'), ' 建议摘要');
      append(sumBlock, sh);
      append(sumBlock, mk('p', null, adv.summary || '（无摘要）'));
      box.appendChild(sumBlock);
      if (Array.isArray(adv.suggestedClaims) && adv.suggestedClaims.length > 0) {
        var cb = mk('div', 'model-block');
        cb.setAttribute('role', 'note');
        cb.setAttribute('aria-label', '模型建议，非证据');
        var ch = mk('h3'); append(ch, mk('span', 'badge model', '模型建议，非证据'), ' 有检索引用的草稿建议（未写入证据链）');
        append(cb, ch);
        var ul = mk('ul');
        adv.suggestedClaims.forEach(function (c) { append(ul, mk('li', null, c.text + '（引用：' + (c.evidenceIds || []).join(', ') + '）')); });
        append(cb, ul);
        box.appendChild(cb);
      }
      if (Array.isArray(adv.reviewNotes) && adv.reviewNotes.length > 0) {
        var nb = mk('div', 'model-block');
        nb.setAttribute('role', 'note');
        nb.setAttribute('aria-label', '模型建议，非证据');
        var nh = mk('h3'); append(nh, mk('span', 'badge model', '模型建议，非证据'), ' 审稿提示（待人工判断）');
        append(nb, nh);
        var nul = mk('ul');
        adv.reviewNotes.forEach(function (n) { append(nul, mk('li', null, n)); });
        append(nb, nul);
        box.appendChild(nb);
      }
      if (adv.citations && Array.isArray(adv.citations.unknown) && adv.citations.unknown.length > 0) {
        var rb = mk('div', 'model-block');
        rb.setAttribute('role', 'note');
        rb.setAttribute('aria-label', '模型建议，非证据');
        var rh = mk('h3'); append(rh, mk('span', 'badge model', '模型建议，非证据'), ' 未命中引用（已拒绝）');
        append(rb, rh);
        append(rb, mk('p', 'model-note', adv.citations.unknown.join(', ')));
        if (Array.isArray(adv.rejectedSuggestions)) append(rb, mk('p', 'meta', '拒绝建议数：' + adv.rejectedSuggestions.length));
        box.appendChild(rb);
      }
    }
    if (Array.isArray(snapshot.llmCalls) && snapshot.llmCalls.length > 0) {
      var callsBlock = mk('div', 'advisory-block');
      append(callsBlock, mk('h3', null, '模型调用留痕'));
      var cul = mk('ul');
      snapshot.llmCalls.forEach(function (c) {
        append(cul, mk('li', null, (LLM_PURPOSE_LABEL[c.purpose] || c.purpose) + ' · ' + (LLM_STATUS_LABEL[c.status] || c.status) + (c.errorCode ? ' · ' + (LLM_REASON_LABEL[c.errorCode] || c.errorCode) : '') + ' · tokens ' + (c.promptTokens || 0) + '+' + (c.completionTokens || 0) + ' · ' + (c.latencyMs || 0) + 'ms'));
      });
      append(callsBlock, cul);
      box.appendChild(callsBlock);
    }
  }
  function sortedFindings(findings) {
    var order = { blocker: 0, major: 1, minor: 2 };
    return findings.slice().sort(function (a, b) {
      var sa = order[a.severity] === undefined ? 9 : order[a.severity];
      var sb = order[b.severity] === undefined ? 9 : order[b.severity];
      if (sa !== sb) return sa - sb;
      return String(a.id).localeCompare(String(b.id));
    });
  }
  function findingsOfClaim(snapshot, claimId) {
    return (snapshot.findings || []).filter(function (f) { return f.claimId === claimId; });
  }
  function findingStatusLabel(snapshot, f) {
    if (f.status === 'overridden') return '已写理由覆盖';
    if (f.status === 'resolved') {
      var decs = (snapshot.decisions || []).filter(function (d) { return d.findingId === f.id; });
      var last = decs.length > 0 ? decs[decs.length - 1] : null;
      return last && last.action === 'edit' ? '已手动改写' : '已接受修改';
    }
    if (f.status === 'dismissed_with_reason') return '已写理由覆盖';
    return '待处理';
  }
  function lastDecisionFor(snapshot, findingId) {
    var decs = (snapshot.decisions || []).filter(function (d) { return d.findingId === findingId; });
    return decs.length > 0 ? decs[decs.length - 1] : null;
  }
  function renderClaims(snapshot) {
    var box = byId('claimsList');
    if (!box) return;
    clear(box);
    var claims = Array.isArray(snapshot.claims) ? snapshot.claims : [];
    if (claims.length === 0) {
      append(box, mk('p', 'meta', '尚无主张台账（起草阶段后生成）。'));
      return;
    }
    var details = mk('details', 'gate-fold');
    details.setAttribute('data-gate-fold', 'claim');
    details.open = window.innerWidth >= 1024;
    append(details, mk('summary', null, '展开完整主张（' + claims.length + ' 条）'));
    var body = mk('div', 'gate-fold-body');
    var ul = mk('ul', 'claim-list');
    claims.forEach(function (claim) {
      var claimSafe = safeDomId(claim.id || '');
      var li = mk('li', 'claim-item');
      li.id = 'claim-' + claimSafe;
      li.setAttribute('tabindex', '-1');
      li.setAttribute('data-claim-id', claim.id || '');
      append(li, mk('span', 'cl-id', claim.id || '—'), ' ');
      append(li, mk('span', 'badge ' + (claim.verification === 'supported' ? 'real' : 'warn'), VERIFY_LABEL[claim.verification] || claim.verification || '未核验'));
      append(li, mk('p', 'cl-text', claim.text || ''));
      var evidenceIds = Array.isArray(claim.evidenceIds) ? claim.evidenceIds : [];
      var artifactIds = Array.isArray(claim.artifactIds) ? claim.artifactIds : [];
      var existingIds = existingEvidenceIds(claim);
      var refs = [].concat(evidenceIds, artifactIds);
      var fCount = findingsOfClaim(snapshot, claim.id).length;
      var meta = mk('p', 'cl-meta', '引用：' + (refs.join(', ') || '无'));
      if (existingIds.length === 0) {
        meta.appendChild(document.createTextNode(artifactIds.length > 0 ? ' · 仅分析产物，无证据卡' : ' · 无证据卡'));
      }
      if (claim.section) meta.appendChild(document.createTextNode(' · 章节：' + claim.section));
      meta.appendChild(document.createTextNode(' · 审稿发现 ' + fCount + ' 条'));
      if (existingIds.length > 0) {
        meta.appendChild(document.createTextNode(' '));
        var evBtn = mk('button', 'link-btn cl-jump-ev', '查看证据' + (existingIds.length > 1 ? '（' + existingIds.length + '）' : ''));
        evBtn.type = 'button';
        evBtn.setAttribute('data-jump-evidence', existingIds[0]);
        evBtn.setAttribute('data-jump-evidence-list', existingIds.join(','));
        evBtn.setAttribute('data-claim-id', claim.id || '');
        evBtn.setAttribute('aria-label', '查看证据：主张 ' + idOrdinal(claim.id) + '（' + existingIds.length + ' 张证据卡）');
        meta.appendChild(evBtn);
      }
      append(li, meta);
      if (Array.isArray(claim.numberRefs) && claim.numberRefs.length > 0) {
        append(li, mk('p', 'cl-meta', '复算值：' + claim.numberRefs.map(function (n) { return n.name + '=' + n.value; }).join('；')));
      }
      ul.appendChild(li);
    });
    append(body, ul);
    append(details, body);
    box.appendChild(details);
  }
  function renderReview(snapshot) {
    var box = byId('reviewList');
    if (!box) return;
    clear(box);
    var findings = Array.isArray(snapshot.findings) ? snapshot.findings : [];
    var llm = snapshot.llm;
    var hasModel = Boolean(llm && llm.advisory && ((llm.advisory.reviewNotes && llm.advisory.reviewNotes.length > 0) || (llm.advisory.suggestedClaims && llm.advisory.suggestedClaims.length > 0)));
    if (findings.length === 0 && !hasModel) {
      append(box, mk('p', 'meta', '尚无审稿发现（审稿阶段后生成）。'));
      return;
    }
    var details = mk('details', 'gate-fold');
    details.setAttribute('data-gate-fold', 'review');
    details.open = window.innerWidth >= 1024;
    append(details, mk('summary', null, '展开审稿发现（' + findings.length + ' 条）'));
    var body = mk('div', 'gate-fold-body');
    if (findings.length > 0) {
      var ul = mk('ul', 'finding-list');
      sortedFindings(findings).forEach(function (f) {
        var fSafe = safeDomId(f.id || '');
        var li = mk('li', 'finding-item ' + (f.severity || 'minor'));
        li.id = 'finding-' + fSafe;
        li.setAttribute('tabindex', '-1');
        li.setAttribute('data-finding-id', f.id || '');
        append(li, mk('span', 'fi-id', f.id || '—'), ' ');
        append(li, mk('span', 'badge ' + (f.severity === 'blocker' ? 'danger' : (f.severity === 'major' ? 'warn' : '')), (SEVERITY_LABEL[f.severity] || f.severity || '—') + ' · ' + (FINDING_CAT_LABEL[f.category] || f.category || '—')));
        append(li, ' ');
        var st = mk('span', 'fi-status ' + (f.status || 'open'), findingStatusLabel(snapshot, f));
        append(li, st);
        append(li, mk('p', 'fi-message', localizeFindingEnums(f.message || '')));
        if (f.claimId) {
          var fClaim = claimById(f.claimId);
          var fMeta = mk('p', 'fi-meta', '相关主张：');
          if (fClaim) {
            var jc = mk('button', 'link-btn fi-claim-link', '查看主张 ' + idOrdinal(f.claimId));
            jc.type = 'button';
            jc.setAttribute('data-jump-claim', fClaim.id || f.claimId);
            jc.setAttribute('aria-label', '查看主张 ' + idOrdinal(f.claimId) + '（审稿发现 ' + idOrdinal(f.id) + '）');
            append(fMeta, jc);
            var fEvIds = existingEvidenceIds(fClaim);
            if (fEvIds.length > 0) {
              append(fMeta, ' · ');
              var je = mk('button', 'link-btn fi-ev-link', '查看证据');
              je.type = 'button';
              je.setAttribute('data-jump-evidence', fEvIds[0]);
              je.setAttribute('data-jump-evidence-list', fEvIds.join(','));
              je.setAttribute('data-claim-id', fClaim.id || f.claimId);
              je.setAttribute('aria-label', '查看证据：审稿发现 ' + idOrdinal(f.id) + ' → 主张 ' + idOrdinal(fClaim.id));
              append(fMeta, je);
            }
          } else {
            fMeta.appendChild(document.createTextNode(f.claimId + '（未找到）'));
          }
          append(li, fMeta);
        } else {
          append(li, mk('p', 'fi-meta', '未关联主张'));
        }
        if (f.suggestedAction) append(li, mk('p', 'fi-meta', '建议：' + f.suggestedAction));
        if (f.status === 'overridden') append(li, mk('p', 'gd-override', '人工覆盖，不算系统通过'));
        ul.appendChild(li);
      });
      append(body, ul);
    }
    if (hasModel) {
      var note = mk('div', 'model-block');
      note.setAttribute('role', 'note');
      note.setAttribute('aria-label', '模型建议，非证据');
      var nh = mk('h3');
      append(nh, mk('span', 'badge model', '模型建议，非证据'), ' 模型建议 · 待人工判断');
      append(note, nh);
      append(note, mk('p', 'model-note', '以下内容由模型生成，仅作建议，不是证据，需人工核对或证据支持；模型建议不进入阻断计数，不自动解决阻断项。'));
      var nul = mk('ul');
      (llm.advisory.reviewNotes || []).forEach(function (n) { append(nul, mk('li', null, n)); });
      append(note, nul);
      append(body, note);
    }
    append(details, body);
    box.appendChild(details);
  }
  function actionFormEl(snapshot, f, draft) {
    var action = draft && draft.action ? draft.action : 'accept';
    var form = mk('div', 'f-form');
    form.setAttribute('data-form-for', f.id);
    var errorId = 'form-error-' + f.id;
    form.setAttribute('data-form-error-id', errorId);
    if (action === 'override') {
      var l1 = mk('label', null, '覆盖理由（必填；记录为人工覆盖，不算系统通过）');
      l1.setAttribute('for', 'override-reason-' + f.id);
      var ta = mk('textarea');
      ta.id = 'override-reason-' + f.id;
      ta.rows = 2;
      ta.maxLength = 2000;
      ta.setAttribute('aria-describedby', 'override-empty-' + f.id + ' ' + errorId);
      ta.placeholder = '填写覆盖理由；理由不能为空';
      ta.value = draft && draft.reason ? draft.reason : '';
      append(form, l1, ta);
      var hint = mk('p', 'f-form-hint meta', '理由不能为空；人工覆盖，不算系统通过。');
      hint.id = 'override-empty-' + f.id;
      append(form, hint);
      var err = mk('p', 'f-form-error', '');
      err.id = errorId;
      append(form, err);
      var foot = mk('div', 'f-form-foot');
      var confirm = mk('button', 'btn sm primary', '确认覆盖');
      confirm.type = 'button';
      confirm.setAttribute('data-decision-confirm', f.id);
      confirm.setAttribute('data-decision-action', 'override');
      confirm.disabled = !(draft && draft.reason && draft.reason.trim());
      var cancel = mk('button', 'btn sm', '取消');
      cancel.type = 'button';
      cancel.setAttribute('data-decision-cancel', f.id);
      append(foot, confirm, cancel);
      append(form, foot);
    } else if (action === 'edit') {
      var l2 = mk('label', null, '手动改写主张文本（空内容不能保存；保存后生成新草稿版本）');
      l2.setAttribute('for', 'edit-text-' + f.id);
      var ta2 = mk('textarea');
      ta2.id = 'edit-text-' + f.id;
      ta2.rows = 3;
      ta2.maxLength = 4000;
      ta2.setAttribute('aria-describedby', errorId);
      ta2.placeholder = '填写改写后的主张文本';
      ta2.value = draft && draft.text ? draft.text : '';
      append(form, l2, ta2);
      var err2 = mk('p', 'f-form-error', '');
      err2.id = errorId;
      append(form, err2);
      var foot2 = mk('div', 'f-form-foot');
      var confirm2 = mk('button', 'btn sm primary', '保存改写');
      confirm2.type = 'button';
      confirm2.setAttribute('data-decision-confirm', f.id);
      confirm2.setAttribute('data-decision-action', 'edit');
      confirm2.disabled = !(draft && draft.text && draft.text.trim());
      var cancel2 = mk('button', 'btn sm', '取消');
      cancel2.type = 'button';
      cancel2.setAttribute('data-decision-cancel', f.id);
      append(foot2, confirm2, cancel2);
      append(form, foot2);
    } else {
      var l3 = mk('label', null, '接受修改理由（选填）');
      l3.setAttribute('for', 'accept-reason-' + f.id);
      var ta3 = mk('textarea');
      ta3.id = 'accept-reason-' + f.id;
      ta3.rows = 2;
      ta3.maxLength = 2000;
      ta3.placeholder = '可选：记录接受修改的理由';
      ta3.value = draft && draft.reason ? draft.reason : '';
      append(form, l3, ta3);
      var err3 = mk('p', 'f-form-error', '');
      err3.id = errorId;
      append(form, err3);
      var foot3 = mk('div', 'f-form-foot');
      var confirm3 = mk('button', 'btn sm primary', '确认接受修改');
      confirm3.type = 'button';
      confirm3.setAttribute('data-decision-confirm', f.id);
      confirm3.setAttribute('data-decision-action', 'accept_fix');
      var cancel3 = mk('button', 'btn sm', '取消');
      cancel3.type = 'button';
      cancel3.setAttribute('data-decision-cancel', f.id);
      append(foot3, confirm3, cancel3);
      append(form, foot3);
    }
    return form;
  }
  function renderDecisionForm(snapshot) {
    var box = byId('decisionForm');
    if (!box) return;
    clear(box);
    var run = snapshot.run;
    syncGatePlacement(run.status === 'waiting_human');
    syncGateJumpUi();
    var findings = Array.isArray(snapshot.findings) ? snapshot.findings : [];
    var decisions = Array.isArray(snapshot.decisions) ? snapshot.decisions : [];
    var openBlockers = findings.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; });
    var summary = byId('gateSummary');
    if (run.status === 'waiting_human') {
      summary.textContent = openBlockers.length > 0 ? (openBlockers.length + ' 项阻断待处理') : '等待人工处理';
      summary.className = 'chip warn';
    } else if (run.status === 'done') {
      summary.textContent = '人工闸门已完成';
      summary.className = 'chip ok';
    } else if (run.status === 'failed') {
      summary.textContent = '运行失败';
      summary.className = 'chip danger';
    } else {
      summary.textContent = '待运行';
      summary.className = 'chip';
    }
    if (run.status === 'waiting_human') {
      if (openBlockers.length === 0) {
        append(box, mk('p', 'meta', '当前没有待处理的阻断项；若状态仍为等待人工，请重新查看运行状态。'));
        return;
      }
      openBlockers.forEach(function (f, index) {
        var fSafe = safeDomId(f.id || '');
        var draft = state.decisionDraft[f.id] || { action: 'accept' };
        var item = mk('div', 'decision-item' + (draft.action === 'override' ? ' is-override' : ''));
        item.id = 'decision-' + fSafe;
        item.setAttribute('data-decision-for', f.id);
        item.setAttribute('data-finding-id', f.id);
        item.setAttribute('role', 'group');
        item.setAttribute('tabindex', '-1');
        var headId = 'decision-head-' + f.id;
        item.setAttribute('aria-labelledby', headId);
        var claim = claimById(f.claimId);
        var claimText = claim ? claim.text : '';
        var claimDescId = 'decision-claim-' + f.id;
        item.setAttribute('aria-describedby', claimDescId);
        var head = mk('div', 'di-head');
        head.id = headId;
        append(head, mk('span', 'badge danger', SEVERITY_LABEL[f.severity] || f.severity), ' ');
        append(head, mk('span', 'fi-id', f.id), ' ');
        append(head, mk('span', 'badge', FINDING_CAT_LABEL[f.category] || f.category || '—'), ' ');
        append(head, mk('span', 'di-status', '待处理'));
        append(item, head);
        var claimLine = mk('p', 'gd-claim');
        var claimSpan = mk('span', null, (f.claimId ? '涉及主张 ' + idOrdinal(f.claimId) + '：' : '未关联主张：') + (claimText || '未提供主张文本'));
        claimSpan.id = claimDescId;
        append(claimLine, claimSpan);
        if (f.claimId && claim) {
          var djc = mk('button', 'link-btn di-claim-link', '查看主张 ' + idOrdinal(f.claimId));
          djc.type = 'button';
          djc.setAttribute('data-jump-claim', claim.id || f.claimId);
          djc.setAttribute('aria-label', '查看主张 ' + idOrdinal(f.claimId) + '（决定 ' + idOrdinal(f.id) + '）');
          append(claimLine, ' ', djc);
          var dEvIds = existingEvidenceIds(claim);
          if (dEvIds.length > 0) {
            var dje = mk('button', 'link-btn di-ev-link', '查看证据');
            dje.type = 'button';
            dje.setAttribute('data-jump-evidence', dEvIds[0]);
            dje.setAttribute('data-jump-evidence-list', dEvIds.join(','));
            dje.setAttribute('data-claim-id', claim.id || f.claimId);
            dje.setAttribute('aria-label', '查看证据：决定 ' + idOrdinal(f.id) + ' → 主张 ' + idOrdinal(claim.id));
            append(claimLine, ' ', dje);
          }
        }
        append(item, claimLine);
        append(item, mk('p', 'di-message', localizeFindingEnums(f.message || '')));
        var actions = mk('div', 'f-actions');
        actions.setAttribute('role', 'group');
        actions.setAttribute('aria-label', '人工决定动作：审稿发现 ' + idOrdinal(f.id));
        [['accept', '接受修改', '接受修改：' + idOrdinal(f.claimId || f.id)],
         ['edit', '手动改写', '手动改写：' + idOrdinal(f.claimId || f.id)],
         ['override', '写理由覆盖', '写理由覆盖：' + idOrdinal(f.claimId || f.id) + ' · 人工覆盖，不算系统通过']].forEach(function (a) {
          var btn = mk('button', 'btn sm' + (draft.action === a[0] ? ' primary' : ''), a[1]);
          btn.type = 'button';
          btn.setAttribute('data-gate-action', a[0]);
          btn.setAttribute('data-finding', f.id);
          btn.setAttribute('aria-label', a[2]);
          btn.setAttribute('aria-pressed', draft.action === a[0] ? 'true' : 'false');
          actions.appendChild(btn);
        });
        append(item, actions);
        if (draft.action === 'accept' || draft.action === 'edit' || draft.action === 'override') {
          append(item, actionFormEl(snapshot, f, draft));
        }
        if (draft.action === 'override') {
          append(item, mk('p', 'gd-override', '人工覆盖，不算系统通过'));
        }
        box.appendChild(item);
      });
      return;
    }
    var relevant = findings.filter(function (f) { return f.severity === 'blocker' || decisions.some(function (d) { return d.findingId === f.id; }); });
    if (relevant.length === 0) {
      append(box, mk('p', 'meta', run.status === 'done' ? '人工闸门已处理。' : '尚未到达人工闸门。'));
      return;
    }
    var ul = mk('ul', 'decision-list');
    relevant.forEach(function (f) {
      var fSafe = safeDomId(f.id || '');
      var d = lastDecisionFor(snapshot, f.id);
      var li = mk('li', 'decision-item' + (f.status === 'overridden' ? ' is-override' : ''));
      li.id = 'decision-' + fSafe;
      li.setAttribute('data-decision-record', f.id);
      li.setAttribute('data-finding-id', f.id);
      li.setAttribute('tabindex', '-1');
      var head = mk('div', 'di-head');
      append(head, mk('span', 'badge ' + (f.severity === 'blocker' ? 'danger' : 'warn'), SEVERITY_LABEL[f.severity] || f.severity), ' ');
      append(head, mk('span', 'fi-id', f.id), ' ');
      append(head, mk('span', 'di-status', findingStatusLabel(snapshot, f)));
      append(li, head);
      var recordClaim = claimById(f.claimId);
      var recLine = mk('p', 'gd-claim');
      var recSpan = mk('span', null, '涉及主张 ' + (f.claimId ? idOrdinal(f.claimId) : '—') + '：' + (recordClaim && recordClaim.text ? recordClaim.text : '未提供主张文本'));
      append(recLine, recSpan);
      if (f.claimId && recordClaim) {
        var rjc = mk('button', 'link-btn di-claim-link', '查看主张 ' + idOrdinal(f.claimId));
        rjc.type = 'button';
        rjc.setAttribute('data-jump-claim', recordClaim.id || f.claimId);
        rjc.setAttribute('aria-label', '查看主张 ' + idOrdinal(f.claimId) + '（决定 ' + idOrdinal(f.id) + '）');
        append(recLine, ' ', rjc);
        var rEvIds = existingEvidenceIds(recordClaim);
        if (rEvIds.length > 0) {
          var rje = mk('button', 'link-btn di-ev-link', '查看证据');
          rje.type = 'button';
          rje.setAttribute('data-jump-evidence', rEvIds[0]);
          rje.setAttribute('data-jump-evidence-list', rEvIds.join(','));
          rje.setAttribute('data-claim-id', recordClaim.id || f.claimId);
          rje.setAttribute('aria-label', '查看证据：决定 ' + idOrdinal(f.id) + ' → 主张 ' + idOrdinal(recordClaim.id));
          append(recLine, ' ', rje);
        }
      }
      append(li, recLine);
      if (d) {
        append(li, mk('p', 'di-message', '动作：' + (ACTION_LABEL[d.action] || d.action) + ' · 操作者：' + actorLabel(d.actor) + ' · ' + fmtTime(d.at)));
        append(li, mk('p', 'di-message', '理由：' + (d.reason || '（未填写）')));
        if (d.editedText) append(li, mk('p', 'di-message', '手动改写文本：' + d.editedText));
      } else {
        append(li, mk('p', 'di-message', '尚未提交决定。'));
      }
      if (f.status === 'overridden') append(li, mk('p', 'gd-override', '人工覆盖，不算系统通过'));
      ul.appendChild(li);
    });
    append(box, ul);
  }
  function updateDecisionDraftFromDom(findingId, extra) {
    var draft = state.decisionDraft[findingId] || { action: 'accept', reason: '', text: '' };
    var item = document.querySelector('[data-decision-for="' + findingId + '"]');
    if (!item) return draft;
    var ta = item.querySelector('textarea');
    if (ta) {
      if (draft.action === 'edit') draft.text = ta.value;
      else draft.reason = ta.value;
    }
    if (extra) Object.assign(draft, extra);
    state.decisionDraft[findingId] = draft;
    return draft;
  }
  function submitDecision(findingId, action, reason, editedText) {
    if (!state.runId) return;
    var msg = byId('decisionMessage');
    var payload = { findingId: findingId, action: action, actor: 'human:anonymous', reason: reason || '' };
    if (action === 'edit') {
      if (!editedText || !String(editedText).trim()) {
        var item = document.querySelector('[data-decision-for="' + findingId + '"]');
        var err = item ? item.querySelector('.f-form-error') : null;
        if (err) err.textContent = '内容不能为空：请填写手动改写文本后保存。';
        return;
      }
      payload.editedText = String(editedText);
    }
    if (msg) msg.textContent = '正在提交人工决定…';
    var buttons = document.querySelectorAll('[data-decision-confirm="' + findingId + '"]');
    buttons.forEach(function (b) { b.disabled = true; });
    api('/api/runs/' + encodeURIComponent(state.runId) + '/decisions', { method: 'POST', body: { decisions: [payload] } }).then(function (res) {
      if (!res.ok) {
        var err = res.json && res.json.error ? res.json.error : { code: 'HTTP_' + res.status, message: res.text || '提交失败' };
        if (msg) msg.textContent = '提交失败：' + err.code + ' — ' + err.message;
        var item = document.querySelector('[data-decision-for="' + findingId + '"]');
        var ferr = item ? item.querySelector('.f-form-error') : null;
        if (ferr) ferr.textContent = err.message || err.code;
        buttons.forEach(function (b) { b.disabled = false; });
        refreshRun();
        return;
      }
      delete state.decisionDraft[findingId];
      var done = res.json && res.json.status === 'done';
      var label = action === 'override' ? '已记录为人工覆盖，不算系统通过' : (action === 'edit' ? '已手动改写' : '已接受修改');
      toast(label);
      if (msg) msg.textContent = label + (done ? '；人工闸门已完成' : '；仍有待处理阻断项');
      pushEventLog(-1, '人工决定：' + findingId + ' · ' + (ACTION_LABEL[action] || action) + (action === 'override' ? ' · 人工覆盖，不算系统通过' : ''), 'evt');
      if (res.json && Array.isArray(res.json.findings)) {
        state.snapshot.findings = res.json.findings;
      }
      if (res.json && Array.isArray(res.json.decisions)) {
        state.snapshot.decisions = res.json.decisions;
      }
      if (res.json && res.json.replay) state.snapshot.replay = res.json.replay;
      refreshRun();
    }).catch(function () {
      if (msg) msg.textContent = '提交失败（网络错误）。';
      buttons.forEach(function (b) { b.disabled = false; });
    });
  }
  function handleDecisionClick(ev) {
    var target = ev.target.closest ? ev.target.closest('[data-gate-action], [data-decision-confirm], [data-decision-cancel]') : null;
    if (!target || !state.snapshot || !state.snapshot.run) return;
    var findingId = target.getAttribute('data-finding') || target.getAttribute('data-decision-confirm') || target.getAttribute('data-decision-cancel');
    if (!findingId) return;
    if (target.hasAttribute('data-gate-action')) {
      var action = target.getAttribute('data-gate-action');
      var draft = state.decisionDraft[findingId] || { action: 'accept', reason: '', text: '' };
      updateDecisionDraftFromDom(findingId);
      draft.action = action;
      state.decisionDraft[findingId] = draft;
      var prevItem = document.querySelector('[data-decision-for="' + findingId + '"]');
      var prevTa = prevItem ? prevItem.querySelector('textarea') : null;
      if (prevTa) { if (draft.action === 'edit') draft.text = prevTa.value; else draft.reason = prevTa.value; }
      renderDecisionForm(state.snapshot);
      var newItem = document.querySelector('[data-decision-for="' + findingId + '"]');
      var focusable = newItem ? newItem.querySelector('textarea, [data-decision-confirm]') : null;
      if (focusable) focusable.focus();
      return;
    }
    if (target.hasAttribute('data-decision-cancel')) {
      if (state.decisionDraft[findingId]) state.decisionDraft[findingId].action = 'accept';
      renderDecisionForm(state.snapshot);
      var cancelBtn = document.querySelector('[data-gate-action="accept"][data-finding="' + findingId + '"]');
      if (cancelBtn) cancelBtn.focus();
      return;
    }
    if (target.hasAttribute('data-decision-confirm')) {
      var act = target.getAttribute('data-decision-action');
      var item = target.closest('.decision-item');
      var ta = item ? item.querySelector('textarea') : null;
      var value = ta ? ta.value : '';
      if (act === 'override' && !value.trim()) {
        var err = item ? item.querySelector('.f-form-error') : null;
        if (err) err.textContent = '内容不能为空：请填写覆盖理由后确认。';
        if (ta) ta.focus();
        return;
      }
      if (act === 'edit' && !value.trim()) {
        var err2 = item ? item.querySelector('.f-form-error') : null;
        if (err2) err2.textContent = '内容不能为空：请填写手动改写文本后保存。';
        if (ta) ta.focus();
        return;
      }
      submitDecision(findingId, act, act === 'edit' ? '' : value, act === 'edit' ? value : undefined);
    }
  }
  function handleDecisionInput(ev) {
    if (!ev.target || ev.target.tagName !== 'TEXTAREA') return;
    var item = ev.target.closest ? ev.target.closest('.decision-item') : null;
    if (!item) return;
    var findingId = item.getAttribute('data-finding-id');
    var confirm = item.querySelector('[data-decision-confirm]');
    var action = confirm ? confirm.getAttribute('data-decision-action') : '';
    if (confirm) confirm.disabled = Boolean((action === 'override' || action === 'edit') && !ev.target.value.trim());
    var draft = state.decisionDraft[findingId] || { action: 'accept', reason: '', text: '' };
    if (action === 'edit') draft.text = ev.target.value; else draft.reason = ev.target.value;
    state.decisionDraft[findingId] = draft;
    if (ev.target.value.trim()) {
      var err = item.querySelector('.f-form-error');
      if (err) err.textContent = '';
    }
  }
  function syncGateFolds() {
    var open = window.innerWidth >= 1024;
    var folds = document.querySelectorAll('[data-gate-fold]');
    folds.forEach(function (d) {
      var keep = false;
      if (state.crosslink && (state.crosslink.kind === 'claim' || state.crosslink.kind === 'finding')) {
        var prefix = state.crosslink.kind === 'claim' ? 'claim-' : 'finding-';
        var target = byId(prefix + safeDomId(state.crosslink.primaryId));
        if (target && d.contains(target)) keep = true;
      }
      d.open = open || keep;
    });
  }
  var EXPORT_FILES_ORDER = ['research-dossier.md', 'run-bundle.json', 'cloud-supplement.json'];
  var EXPORT_REPLAY_LABEL = { consistent: '回放一致', inconsistent: '回放不一致', failed: '回放失败', not_checked: '回放未检查' };
  function fmtVal(value) { return value === null || value === undefined || value === '' ? '—' : String(value); }
  function fmtNumEn(n) { var v = Number(n); return isFinite(v) ? v.toLocaleString('en-US') : '—'; }
  function fmtExportTime(value) {
    if (!value) return '—';
    var d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '/' + p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function fmtBytes(n) { return Number(n) >= 0 ? fmtNumEn(n) + ' B' : '—'; }
  function fmtChars(n) { return Number(n) >= 0 ? fmtNumEn(n) + ' 字符' : '—'; }
  function exportEligible(snapshot) {
    if (!snapshot || !snapshot.run || snapshot.run.status !== 'done') return false;
    return !(snapshot.findings || []).some(function (f) { return f.severity === 'blocker' && f.status === 'open'; });
  }
  function setAppModalInert(on) {
    var app = byId('app');
    if (!app) return;
    if (on) {
      app.setAttribute('inert', '');
      app.setAttribute('aria-hidden', 'true');
      state.modalInertActive = true;
    } else {
      app.removeAttribute('inert');
      app.removeAttribute('aria-hidden');
      state.modalInertActive = false;
    }
  }
  function focusablesIn(container) {
    if (!container) return [];
    return Array.prototype.slice.call(container.querySelectorAll('button, input, select, textarea, a[href], pre[tabindex], [tabindex]:not([tabindex="-1"])'))
      .filter(function (el) { return !el.disabled && !el.hidden && el.getClientRects().length > 0; });
  }
  function trapExportModalTab(container, ev) {
    var list = focusablesIn(container);
    if (list.length === 0) { ev.preventDefault(); return; }
    var first = list[0]; var last = list[list.length - 1]; var active = document.activeElement;
    var idx = list.indexOf(active); var next;
    if (idx === -1) next = ev.shiftKey ? last : first;
    else if (ev.shiftKey) next = idx === 0 ? last : list[idx - 1];
    else next = idx === list.length - 1 ? first : list[idx + 1];
    ev.preventDefault();
    try { next.focus({ preventScroll: true }); } catch (e) { try { next.focus(); } catch (e2) { /* ignore */ } }
  }
  function openExportConfirm() {
    if (state.exportBusy) return;
    var snap = state.snapshot;
    if (!snap || !exportEligible(snap)) return;
    state.exportPreviewBusy = false;
    state.exportPreviewData = null;
    setText('exportPreviewState', '');
    var pErr = byId('exportPreviewError');
    if (pErr) { pErr.hidden = true; clear(pErr); }
    var gaps = clientUnresolvedGaps(snap);
    setText('exportConfirmGapsTitle', gaps.length > 0 ? '未解决缺口（' + gaps.length + ' 项）' : '未发现未解决缺口');
    var gbox = byId('exportConfirmGaps');
    if (gbox) {
      clear(gbox);
      gbox.setAttribute('data-gap-count', String(gaps.length));
      if (gaps.length > 0) append(gbox, gapsListEl(gaps));
    }
    setText('exportConfirmGapsNote', gaps.length > 0 ? '以下缺口会在导出中公开披露，不会被隐藏或改写。' : '未发现未解决缺口。');
    var hasModel = Boolean(snap.llm && snap.llm.advisory) || gaps.some(function (g) { return String(g.type || '').indexOf('模型建议') >= 0; });
    setText('exportConfirmModel', hasModel
      ? '模型建议（非证据）：仅作草稿/审稿提示，不进入证据链；明细仅在 cloud-supplement.json 留痕。'
      : '本次未包含模型建议。');
    var run = snap.run || {};
    if (run.degraded === true) {
      var reasons = (Array.isArray(run.degradeReasons) ? run.degradeReasons : []).map(function (r) { return DEGRADE_LABEL[r] || r; });
      setText('exportConfirmDegrade', '本次为降级运行（' + reasons.length + ' 项原因）；降级说明会随导出披露。' + (reasons.length > 0 ? ' ' + reasons.join('；') : ''));
    } else {
      setText('exportConfirmDegrade', '本次未标记降级。');
    }
    var modal = byId('exportConfirmModal');
    if (modal) modal.hidden = false;
    state.exportConfirmOpen = true;
    setAppModalInert(true);
    var cancel = byId('btnExportConfirmCancel');
    if (cancel) setTimeout(function () { try { cancel.focus({ preventScroll: true }); } catch (e) { try { cancel.focus(); } catch (e2) { /* ignore */ } } }, 0);
  }
  function closeExportConfirm(skipFocus) {
    var modal = byId('exportConfirmModal');
    if (modal) modal.hidden = true;
    state.exportConfirmOpen = false;
    setAppModalInert(state.exportPreviewModalOpen);
    if (!skipFocus) {
      var b = byId('btnCloudExport');
      if (b) { try { b.focus({ preventScroll: true }); } catch (e) { try { b.focus(); } catch (e2) { /* ignore */ } } }
    }
  }
  function showExportError(text) {
    var box = byId('exportError');
    if (!box) return;
    clear(box);
    append(box, mk('span', 'export-error-text', text));
    var retry = mk('button', 'btn sm', '重试导出');
    retry.type = 'button';
    retry.id = 'btnExportRetry';
    retry.setAttribute('data-retry-export', '');
    retry.addEventListener('click', function () { openExportConfirm(); });
    append(box, retry);
    box.hidden = false;
    announce(text);
    try { retry.focus({ preventScroll: true }); } catch (e) { try { retry.focus(); } catch (e2) { /* ignore */ } }
  }
  function confirmExport() {
    if (state.exportBusy) return;
    if (!exportEligible(state.snapshot)) return;
    closeExportConfirm(true);
    state.exportBusy = true;
    var btn = byId('btnCloudExport');
    if (btn) btn.disabled = true;
    var sec = byId('exportSection');
    if (sec) sec.setAttribute('aria-busy', 'true');
    setText('exportMessage', '正在导出并复核…');
    var errBox = byId('exportError');
    if (errBox) { errBox.hidden = true; clear(errBox); }
    var gapCount = clientUnresolvedGaps(state.snapshot).length;
    api('/api/runs/' + encodeURIComponent(state.runId) + '/export', { method: 'POST', body: {} }).then(function (res) {
      state.exportBusy = false;
      if (sec) sec.setAttribute('aria-busy', 'false');
      if (btn) btn.disabled = false;
      if (!res.ok) {
        var err = res.json && res.json.error ? res.json.error : { code: 'HTTP_' + res.status, message: res.text || '导出失败' };
        setText('exportMessage', '');
        showExportError('导出失败：' + err.code + ' — ' + err.message);
        pushEventLog(-1, '导出失败：' + err.code, 'err');
        return;
      }
      state.exportUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } });
      state.exportUrls = [];
      state.lastExport = {
        runId: state.runId,
        exportedAt: res.json.exportedAt,
        files: res.json.files || {},
        hashes: res.json.hashes || {},
        degraded: Boolean(res.json.degraded)
      };
      setText('exportMessage', '导出完成：' + fmtExportTime(res.json.exportedAt) + '（未解决缺口 ' + gapCount + ' 项，来源/降级见补充文件' + (res.json.degraded ? '，本次为降级运行' : '') + '）');
      if (errBox) { errBox.hidden = true; clear(errBox); }
      pushEventLog(-1, '导出完成：3 个文件', 'evt');
      renderExportSummary(state.snapshot);
      renderExportFiles();
      renderWbReplayBox(state.snapshot);
      updateWbCounts();
      openWorkbench('artifacts');
      announce('导出完成，已在产物页签显示 3 个文件');
      refreshRun();
      var activeAfterExport = document.activeElement;
      var focusInWorkbench = Boolean(activeAfterExport && activeAfterExport.closest && activeAfterExport.closest('#workbench'));
      if (!focusInWorkbench && btn && btn.isConnected && !btn.disabled) {
        try { btn.focus({ preventScroll: true }); } catch (e) { try { btn.focus(); } catch (e2) { /* ignore */ } }
      }
    }).catch(function () {
      state.exportBusy = false;
      if (sec) sec.setAttribute('aria-busy', 'false');
      if (btn) btn.disabled = false;
      setText('exportMessage', '');
      showExportError('导出失败：网络错误，未生成文件。请检查连接后重试。');
    });
  }
  function renderExportSummary(snapshot) {
    var bar = byId('exportSummaryBar');
    if (!bar) return;
    var exp = (state.lastExport && state.lastExport.exportedAt ? state.lastExport : null) || (snapshot && snapshot.export && snapshot.export.exportedAt ? snapshot.export : null);
    if (!exp) { bar.hidden = true; clear(bar); bar.removeAttribute('data-exported-at'); bar.removeAttribute('data-gap-count'); bar.removeAttribute('data-file-count'); return; }
    var fileCount = exp.files ? Object.keys(exp.files).length : 0;
    var gapCount = snapshot && Array.isArray(snapshot.unresolvedGaps) ? snapshot.unresolvedGaps.length : (snapshot ? clientUnresolvedGaps(snapshot).length : null);
    var degraded = Boolean(exp.degraded);
    var text = '上次导出：' + fmtExportTime(exp.exportedAt) + ' · ' + fileCount + ' 个文件 · ' + (gapCount === null ? '未解决缺口数不可用' : '未解决缺口 ' + gapCount + ' 项') + (degraded ? ' · 含降级说明' : '');
    bar.textContent = text;
    bar.hidden = false;
    bar.setAttribute('data-exported-at', String(exp.exportedAt || ''));
    if (gapCount === null) bar.removeAttribute('data-gap-count'); else bar.setAttribute('data-gap-count', String(gapCount));
    bar.setAttribute('data-file-count', String(fileCount));
  }
  function copyTextToClipboard(text) {
    return new Promise(function (resolve, reject) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).then(resolve, reject);
        } else reject(new Error('clipboard_unavailable'));
      } catch (e) { reject(e); }
    });
  }
  function handleCopyHash(name, btn, card, sha) {
    if (!sha) {
      btn.textContent = '复制失败';
      announce('复制失败，请手动选择上方哈希复制');
      return;
    }
    if (state.exportCopyTimers[name]) { clearTimeout(state.exportCopyTimers[name]); delete state.exportCopyTimers[name]; }
    copyTextToClipboard(sha).then(function () {
      btn.textContent = '已复制';
      var old = card.querySelector('.ef-copy-error');
      if (old) old.remove();
      announce('已复制 ' + name + ' 的 SHA-256 哈希');
      state.exportCopyTimers[name] = setTimeout(function () {
        if (btn.isConnected) btn.textContent = '复制哈希';
        delete state.exportCopyTimers[name];
      }, 2000);
      try { btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }).catch(function () {
      btn.textContent = '复制失败';
      var old = card.querySelector('.ef-copy-error');
      if (old) old.remove();
      var err = mk('div', 'ef-copy-error', '复制失败，请手动选择上方哈希复制');
      err.setAttribute('role', 'status');
      var ta = document.createElement('textarea');
      ta.className = 'ef-copy-fallback';
      ta.readOnly = true;
      ta.rows = 2;
      ta.value = sha;
      ta.setAttribute('aria-label', '手动复制 SHA-256 哈希：' + name);
      err.appendChild(ta);
      card.appendChild(err);
      announce('复制失败，请手动选择上方哈希复制');
      try { btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    });
  }
  function renderExportFiles() {
    var box = byId('exportFiles');
    if (!box) return;
    clear(box);
    var exp = state.lastExport;
    if (!exp) {
      var snapExp = state.snapshot && state.snapshot.export;
      if (snapExp && snapExp.exportedAt && snapExp.files) {
        EXPORT_FILES_ORDER.filter(function (n) { return snapExp.files[n]; }).forEach(function (name) {
          var info = snapExp.files[name] || {};
          var card = mk('div', 'export-file');
          append(card, mk('div', 'ef-name', name));
          append(card, mk('div', 'ef-facts', '导出时间 ' + fmtExportTime(snapExp.exportedAt) + ' · 大小 ' + fmtBytes(info.bytes) + ' · 字符数 —'));
          append(card, mk('div', 'ef-hash', 'SHA-256 ' + fmtVal(info.sha256)));
          append(card, mk('p', 'meta', '需重新导出后预览或下载'));
          box.appendChild(card);
        });
      }
      updateWbCounts();
      return;
    }
    var files = exp.files || {};
    var hashes = exp.hashes || {};
    var names = EXPORT_FILES_ORDER.filter(function (n) { return Object.prototype.hasOwnProperty.call(files, n); });
    Object.keys(files).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    names.forEach(function (name) {
      var content = files[name];
      var hasContent = typeof content === 'string';
      var info = hashes[name] || {};
      var bytes = info.bytes !== undefined && info.bytes !== null ? Number(info.bytes) : (hasContent ? new TextEncoder().encode(content).length : undefined);
      var chars = hasContent ? content.length : undefined;
      var sha = info.sha256 ? String(info.sha256) : '';
      var card = mk('div', 'export-file');
      card.setAttribute('data-export-file', name);
      append(card, mk('div', 'ef-name', name));
      append(card, mk('div', 'ef-facts', '导出时间 ' + fmtExportTime(exp.exportedAt) + ' · 大小 ' + fmtBytes(bytes) + ' · 字符数 ' + fmtChars(chars)));
      append(card, mk('div', 'ef-hash', 'SHA-256 ' + (sha || '哈希不可用')));
      var actions = mk('div', 'ef-actions');
      if (name === 'research-dossier.md') {
        var pv = mk('button', 'btn sm', '预览研究档案（只读）');
        pv.type = 'button';
        pv.setAttribute('data-preview-file', name);
        pv.setAttribute('aria-label', '预览研究档案（只读）：' + name);
        pv.disabled = !hasContent;
        if (!hasContent) pv.title = '需重新导出后预览或下载';
        pv.addEventListener('click', function () { if (hasContent) openExportPreview(pv, name); });
        append(actions, pv);
      }
      var cp = mk('button', 'btn sm', '复制哈希');
      cp.type = 'button';
      cp.setAttribute('data-copy-hash', name);
      cp.setAttribute('aria-label', '复制 SHA-256 哈希：' + name);
      cp.disabled = !sha;
      cp.addEventListener('click', function () { handleCopyHash(name, cp, card, sha); });
      append(actions, cp);
      var dl = mk('button', 'btn sm', '下载 ' + name);
      dl.type = 'button';
      dl.setAttribute('data-download-file', name);
      dl.setAttribute('aria-label', '下载 ' + name);
      dl.disabled = !hasContent;
      if (!hasContent) dl.title = '需重新导出后预览或下载';
      else dl.addEventListener('click', function () { downloadTextFile(name, content); });
      append(actions, dl);
      card.appendChild(actions);
      if (name !== 'research-dossier.md' && hasContent) append(card, mk('p', 'meta', 'JSON 仅提供下载与哈希'));
      box.appendChild(card);
    });
    updateWbCounts();
  }
  function renderPreviewHashes(hashes, files, currentName) {
    var box = byId('exportPreviewHashes');
    if (!box) return;
    clear(box);
    var map = hashes || {};
    var names = EXPORT_FILES_ORDER.filter(function (n) { return Object.prototype.hasOwnProperty.call(map, n); });
    Object.keys(map).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    if (names.length === 0) { append(box, mk('p', 'meta', '哈希不可用')); return; }
    names.forEach(function (n) {
      var info = map[n] || {}, meta = (files && files[n]) || {};
      var row = mk('div', 'preview-hash-row');
      append(row, mk('span', 'preview-hash-name', n));
      var bytes = info.bytes !== undefined && info.bytes !== null ? info.bytes : meta.bytes;
      append(row, mk('span', 'preview-hash-val', 'SHA-256 ' + (info.sha256 || '哈希不可用') + ' · ' + fmtBytes(bytes) + (meta.chars !== undefined && meta.chars !== null ? ' · ' + fmtChars(meta.chars) : '')));
      var cp = mkBtn('复制哈希', '', { 'data-copy-preview-hash': n, 'aria-label': '复制 SHA-256 哈希：' + n });
      cp.disabled = !info.sha256;
      cp.addEventListener('click', function () { handleCopyHash(n, cp, row, info.sha256 || ''); });
      append(row, cp);
      box.appendChild(row);
    });
  }

  function openExportPreviewData(opts) {
    opts = opts || {};
    var name = opts.name || 'research-dossier.md';
    var content = typeof opts.content === 'string' ? opts.content : '';
    var chars = content.length;
    state.exportPreviewFile = name;
    state.exportPreviewTrigger = opts.trigger || document.activeElement;
    state.exportPreviewPreExport = Boolean(opts.preExport);
    setText('exportPreviewMeta', name + ' · 共 ' + fmtNumEn(chars) + ' 字符 · 纯文本显示：不执行 HTML，不加载外部链接、图片或字体。');
    var note = byId('exportPreviewTruncNote');
    if (note) {
      if (chars > 200000) {
        note.hidden = false;
        note.textContent = '文件较大（共 ' + fmtNumEn(chars) + ' 字符），预览仅显示前 200,000 字符；完整内容请下载原文件。';
      } else { note.hidden = true; note.textContent = ''; }
    }
    renderPreviewHashes(opts.hashes || {}, opts.files || null, name);
    var pre = byId('exportPreviewText');
    if (pre) pre.textContent = chars > 200000 ? content.slice(0, 200000) : content;
    var modal = byId('exportPreviewModal');
    if (modal) modal.hidden = false;
    state.exportPreviewModalOpen = true;
    setAppModalInert(true);
    setTimeout(function () { if (pre) { try { pre.focus({ preventScroll: true }); } catch (e) { try { pre.focus(); } catch (e2) { /* ignore */ } } } }, 0);
  }
  function openExportPreview(trigger, name) {
    var exp = state.lastExport;
    if (!exp || !exp.files || typeof exp.files[name] !== 'string') return;
    openExportPreviewData({ name: name, content: exp.files[name], hashes: exp.hashes || {}, files: null, trigger: trigger, preExport: false });
  }
  function closeExportPreview() {
    var modal = byId('exportPreviewModal');
    if (modal) modal.hidden = true;
    state.exportPreviewModalOpen = false;
    state.exportPreviewFile = null;
    state.exportPreviewPreExport = false;
    setAppModalInert(state.exportConfirmOpen);
    var trigger = state.exportPreviewTrigger;
    state.exportPreviewTrigger = null;
    if (trigger && trigger.isConnected) { try { trigger.focus({ preventScroll: true }); } catch (e) { try { trigger.focus(); } catch (e2) { /* ignore */ } } }
    else if (state.exportConfirmOpen) {
      var cb = byId('btnExportPreview');
      if (cb) { try { cb.focus({ preventScroll: true }); } catch (e3) { try { cb.focus(); } catch (e4) { /* ignore */ } } }
    }
  }
  function showExportPreviewError(text) {
    var box = byId('exportPreviewError');
    if (!box) return;
    clear(box);
    append(box, mk('span', 'export-error-text', text));
    var retry = mk('button', 'btn sm', '重试预览');
    retry.type = 'button';
    retry.id = 'btnExportPreviewRetry';
    retry.addEventListener('click', loadExportPreview);
    append(box, retry);
    box.hidden = false;
    announce(text);
    try { retry.focus({ preventScroll: true }); } catch (e) { try { retry.focus(); } catch (e2) { /* ignore */ } }
  }
  function loadExportPreview() {
    if (state.exportPreviewBusy || !exportEligible(state.snapshot)) return;
    state.exportPreviewBusy = true;
    var btn = byId('btnExportPreview');
    if (btn) btn.disabled = true;
    setText('exportPreviewState', '正在生成只读预览…');
    var errBox = byId('exportPreviewError');
    if (errBox) { errBox.hidden = true; clear(errBox); }
    function fail(text) {
      state.exportPreviewBusy = false;
      if (btn) btn.disabled = false;
      setText('exportPreviewState', '');
      showExportPreviewError(text);
    }
    api('/api/runs/' + encodeURIComponent(state.runId) + '/export', { method: 'POST', body: { preview: true } }).then(function (res) {
      if (!res.ok) {
        var err = res.json && res.json.error ? res.json.error : { code: 'HTTP_' + res.status, message: res.text || '预览失败' };
        fail('预览失败：' + err.code + ' — ' + err.message);
        return;
      }
      var data = res.json || {};
      var md = data.markdown && typeof data.markdown['research-dossier.md'] === 'string' ? data.markdown['research-dossier.md'] : '';
      if (!md || !data.hashes) { fail('预览失败：缺少预览或哈希'); return; }
      state.exportPreviewBusy = false;
      if (btn) btn.disabled = false;
      setText('exportPreviewState', '');
      state.exportPreviewData = data;
      openExportPreviewData({ name: 'research-dossier.md', content: md, hashes: data.hashes, files: data.files || null, trigger: btn, preExport: true });
    }).catch(function () { fail('预览失败：网络错误'); });
  }

  function renderWbReplayBox(snapshot) {
    var box = byId('wbReplayBox');
    if (!box) return;
    clear(box);
    var replay = snapshot && snapshot.replay;
    if (!replay) { box.hidden = true; return; }
    box.hidden = false;
    var status = replay.status || 'not_checked';
    var label = EXPORT_REPLAY_LABEL[status] || '回放未检查';
    var head = mk('div', 'wbr-head');
    append(head, mk('h3', 'wbr-title', '回放记录（只读）'));
    append(head, mk('span', 'chip ' + (status === 'consistent' ? 'ok' : (status === 'inconsistent' || status === 'failed' ? 'warn' : '')), label));
    box.appendChild(head);
    append(box, mk('p', 'meta wbr-summary',
      '对比产物 ' + fmtVal(replay.comparedArtifacts) + ' · 事件 ' + fmtVal(replay.comparedEvents) +
      ' · 主张 ' + fmtVal(replay.comparedClaims) + ' · 发现 ' + fmtVal(replay.comparedFindings) +
      ' · 决定 ' + fmtVal(replay.comparedDecisions) + ' · 检查点 ' + fmtVal(replay.checkpointsChecked)));
    append(box, mk('p', 'meta wbr-desc', '由服务端在完成时同环境复算并持久化；只读，不会修改当前运行的证据、主张、决定或导出。' + (replay.note ? ' ' + replay.note : '')));
    var toggle = mk('button', 'btn sm wbr-toggle', state.wbReplayOpen ? '收起回放详情' : '查看回放详情');
    toggle.type = 'button';
    toggle.setAttribute('data-wb-replay-toggle', '');
    toggle.setAttribute('aria-expanded', state.wbReplayOpen ? 'true' : 'false');
    toggle.setAttribute('aria-controls', 'wbReplayDetail');
    toggle.addEventListener('click', function () {
      state.wbReplayOpen = !state.wbReplayOpen;
      renderWbReplayBox(state.snapshot);
      var nt = byId('wbReplayBox') ? byId('wbReplayBox').querySelector('[data-wb-replay-toggle]') : null;
      if (nt) { try { nt.focus({ preventScroll: true }); } catch (e) { try { nt.focus(); } catch (e2) { /* ignore */ } } }
    });
    box.appendChild(toggle);
    if (state.wbReplayOpen) {
      var det = mk('div', 'wbr-detail');
      det.id = 'wbReplayDetail';
      var run = snapshot.run || {};
      append(det, mk('p', 'meta', '运行 ID：' + fmtVal(run.id) + ' · 完成时间：' + fmtExportTime(run.completedAt || run.finishedAt || run.updatedAt || '') + ' · 引擎版本：' + fmtVal(run.engineVersion)));
      append(det, mk('p', 'meta', '回放模式：' + (replay.mode === 'same_environment' ? '同环境确定性回放' : fmtVal(replay.mode)) + ' · 回放说明：' + fmtVal(replay.note)));
      if (status === 'not_checked') {
        append(det, mk('p', 'meta', '回放未检查（运行尚未完成或未生成回放校验）'));
      } else {
        var diffs = Array.isArray(replay.differences) ? replay.differences : [];
        if (diffs.length === 0) append(det, mk('p', 'meta', '未发现差异'));
        else {
          var ul = mk('ul', 'wbr-diff-list');
          diffs.slice(0, 8).forEach(function (d) {
            var path = typeof d === 'string' ? d : (d && d.path ? d.path : JSON.stringify(d));
            ul.appendChild(mk('li', null, path));
          });
          append(det, ul);
          if (diffs.length > 8) append(det, mk('p', 'meta', '另有 ' + (diffs.length - 8) + ' 处差异，详见 run-bundle.json / cloud-supplement.json'));
        }
      }
      box.appendChild(det);
    }
    var loc = mk('div', 'wbr-locators');
    var nEv = snapshot.evidenceCards ? snapshot.evidenceCards.length : 0;
    var nCl = snapshot.claims ? snapshot.claims.length : 0;
    [{ kind: 'trace', label: '查看运行轨迹' }, { kind: 'evidence', label: '查看证据（' + nEv + '）' }, { kind: 'claims', label: '查看主张（' + nCl + '）' }].forEach(function (item) {
      var b = mk('button', 'btn sm', item.label);
      b.type = 'button';
      b.setAttribute('data-replay-locate', item.kind);
      b.setAttribute('aria-label', item.label);
      b.addEventListener('click', function () { locateFromReplay(item.kind); });
      append(loc, b);
    });
    box.appendChild(loc);
  }
  function locateFromReplay(kind) {
    if (kind === 'trace' || kind === 'evidence') {
      state.wbTab = kind;
      renderWorkbench();
      var panel = byId('wbPanel');
      if (panel) panel.scrollTop = 0;
      var tab = byId(kind === 'trace' ? 'wbTabTrace' : 'wbTabEvidence');
      if (tab) { try { tab.focus({ preventScroll: true }); } catch (e) { try { tab.focus(); } catch (e2) { /* ignore */ } } }
      if (kind === 'trace') announce('已定位到运行轨迹');
      else {
        var n = state.snapshot && state.snapshot.evidenceCards ? state.snapshot.evidenceCards.length : 0;
        announce('已定位到证据卡（' + n + ' 张）');
      }
      return;
    }
    if (kind === 'claims') {
      if (isWbOverlayViewport()) closeWorkbench({ restoreFocus: false });
      var gateClaims = byId('gateClaims');
      var fold = document.querySelector('[data-gate-fold="claim"]');
      if (fold) fold.open = true;
      var main = byId('main');
      if (gateClaims && main) {
        var delta = gateClaims.getBoundingClientRect().top - main.getBoundingClientRect().top;
        main.scrollTop += delta - 8;
      }
      var first = document.querySelector('#claimsList .claim-item');
      if (first) {
        if (!first.hasAttribute('tabindex')) first.setAttribute('tabindex', '-1');
        try { first.focus({ preventScroll: true }); } catch (e) { try { first.focus(); } catch (e2) { /* ignore */ } }
      }
      var m = state.snapshot && state.snapshot.claims ? state.snapshot.claims.length : 0;
      announce('已定位到主张列表（' + m + ' 条）');
    }
  }
  function updateArtifactsHint(snapshot) {
    var el = byId('artifactsEmptyText');
    if (!el) return;
    var run = snapshot && snapshot.run;
    if (run && run.status === 'done') {
      el.textContent = '尚未导出。在「导出与回放」中确认导出后，research-dossier.md / run-bundle.json / cloud-supplement.json 会显示在这里，可预览 Markdown 原文并复制完整 SHA-256 哈希。';
    } else if (run && run.status === 'failed' && run.error && run.error.code === 'INSUFFICIENT_EVIDENCE') {
      el.textContent = '未检索到可核验来源：本次没有生成可导出档案，也未生成伪造导出。';
    } else {
      el.textContent = '尚未导出。完成人工闸门后，在「导出与回放」中确认导出 research-dossier.md / run-bundle.json / cloud-supplement.json。';
    }
  }
  function renderReplayExport(snapshot) {
    var chip = byId('replayChip');
    var summary = byId('replaySummary');
    var btn = byId('btnCloudExport');
    var run = snapshot.run;
    var replay = snapshot.replay;
    if (replay) {
      chip.textContent = EXPORT_REPLAY_LABEL[replay.status] || ('回放' + (REPLAY_STATUS_LABEL[replay.status] || replay.status));
      chip.className = 'chip ' + (replay.status === 'consistent' ? 'ok' : 'warn');
      summary.textContent = '回放状态：' + (REPLAY_STATUS_LABEL[replay.status] || replay.status) + '；对比产物 ' + (replay.comparedArtifacts || 0) + '、事件 ' + (replay.comparedEvents || 0) + '、主张 ' + (replay.comparedClaims || 0) + '、发现 ' + (replay.comparedFindings || 0) + '、决定 ' + (replay.comparedDecisions || 0) + '、检查点 ' + (replay.checkpointsChecked || 0) + '。' + (replay.note || '');
    } else {
      chip.textContent = '未校验';
      chip.className = 'chip';
      summary.textContent = '完成后可导出 research-dossier.md / run-bundle.json / cloud-supplement.json；导出包含真实来源、未解决缺口与降级说明。';
    }
    btn.disabled = !exportEligible(snapshot) || state.exportBusy;
    btn.setAttribute('aria-describedby', 'exportGaps');
    var openReplay = byId('btnOpenReplay');
    if (openReplay) openReplay.disabled = !replay;
    updateArtifactsHint(snapshot);
    renderExportSummary(snapshot);
    renderWbReplayBox(snapshot);
    if (!state.exportPreviewModalOpen && !state.exportConfirmOpen) renderExportFiles();
  }
  function exportExistingEvidence() {
    if (!state.snapshot) return;
    var snap = state.snapshot;
    var payload = {
      notice: '已有证据快照（未定稿；仅导出当前已有证据与未解决缺口，不替代最终研究档案；人工覆盖不算系统通过）',
      runId: snap.run.id,
      status: snap.run.status,
      degraded: snap.run.degraded,
      degradeReasons: snap.run.degradeReasons || [],
      gaps: snap.run.gaps || [],
      unresolvedGaps: clientUnresolvedGaps(snap),
      evidenceCards: snap.evidenceCards || [],
      artifacts: snap.artifacts || [],
      claims: snap.claims || [],
      findings: snap.findings || [],
      decisions: snap.decisions || [],
      llmAdvisory: snap.llm && snap.llm.advisory ? { label: '模型建议，非证据', trust: 'model_output', advisoryOnly: true, advisory: snap.llm.advisory } : null,
      exportNotice: '模型建议为模型建议，非证据；未解决缺口已公开披露。'
    };
    var name = 'existing-evidence-' + snap.run.id + '.json';
    downloadTextFile(name, JSON.stringify(payload, null, 2) + '\n');
    setText('exportMessage', '已导出已有证据快照（未定稿，含未解决缺口 ' + payload.unresolvedGaps.length + ' 项）；最终研究档案需完成人工闸门后在完成态导出。');
    toast('已导出已有证据（未定稿快照）');
  }
  function downloadTextFile(name, content) {
    var blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    state.exportUrls.push(url);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 0);
  }
  function onExport() {
    if (!state.runId) return;
    if (!state.snapshot || state.snapshot.run.status !== 'done') {
      exportExistingEvidence();
      return;
    }
    if (state.exportBusy) return;
    openExportConfirm();
  }
  function applySnapshot(snapshot, opts) {
    opts = opts || {};
    if (!snapshot || !snapshot.run) return;
    state.snapshot = snapshot;
    state.runId = snapshot.run.id;
    if (snapshot.quota) state.quota = snapshot.quota;
    state.steps = Array.isArray(snapshot.run.steps) && snapshot.run.steps.length > 0 ? snapshot.run.steps : initialSteps();
    if (opts.seedSeqs && Array.isArray(snapshot.session)) {
      var maxSeq = state.lastSeq;
      snapshot.session.forEach(function (ev) {
        if (!ev || !Number.isInteger(ev.seq)) return;
        if (!state.seenSeqs[ev.seq]) {
          state.seenSeqs[ev.seq] = true;
          var evText = formatSessionEventText(ev);
          pushEventLog(ev.seq, evText, '');
          if (!state.lastEventInfo || ev.seq > state.lastEventInfo.seq) {
            state.lastEventInfo = { seq: ev.seq, type: ev.type, at: ev.at, stepId: ev.stepId || null, text: evText };
          }
        }
        if (ev.seq > maxSeq) maxSeq = ev.seq;
      });
      if (maxSeq > state.lastSeq) state.lastSeq = maxSeq;
    }
    if (snapshot.run.id) {
      if (state.view !== 'workspace') {
        state.view = 'workspace';
        byId('entryView').hidden = true;
        byId('workspaceView').hidden = false;
      }
    }
    var run = snapshot.run;
    state.creatingRun = false;
    var ws = byId('workspaceView');
    if (ws) ws.setAttribute('aria-busy', 'false');
    normalizeStepsForRun(run);
    var runKey = currentRunStateKey();
    var runCopy = stateCopyFor(runKey);
    var sourceZh = run.evidenceSource === 'cloud_retrieval' ? '云端真实检索' : (run.evidenceSource === 'offline_demo' ? '离线内置演示' : (run.evidenceSource || '未提供'));
    var runStateText = runKey === 'waiting_human' ? ('等待人工' + (openBlockerCount() > 0 ? ' · ' + openBlockerCount() + ' 项待处理' : '')) : runCopy.label;
    setText('runMeta', '运行于 ' + fmtTime(run.createdAt) + ' · ' + runStateText);
    var rmEl = byId('runMeta');
    if (rmEl) rmEl.title = '运行 ' + run.id + ' · 创建于 ' + fmtTime(run.createdAt) + ' · 证据来源：' + sourceZh + ' · 状态：' + runStateText;
    renderQuota();
    updateKeyUiForRun();
    renderProgress();
    var cards = buildDegradeCards(snapshot, {});
    renderDegradeCardsInto(byId('streamDegrade'), cards, { focus: opts.focusAlerts !== false, focusKey: cards.length > 0 ? cards[0].id : '' });
    renderGapsAll(snapshot);
    renderSources(snapshot);
    renderClaims(snapshot);
    renderReview(snapshot);
    renderDecisionForm(snapshot);
    renderLlm(snapshot);
    renderReplayExport(snapshot);
    syncWorkbenchPanels(snapshot);
    updateWbCounts();
    if (run.status === 'done' || run.status === 'failed') closeStream(true);
    updateConnStatus(currentRunStateKey());
    if (run.status === 'done' || run.status === 'failed') state.terminal = true;
    renderConnectionBanner();
    syncGateFolds();
    reapplyCrosslink();
    syncDrawerAccessibility();
  }
  function updateKeyUiForRun() {
    updateEntryButtons();
  }
  function renderConnectionBanner() {
    var banner = byId('reconnectBanner');
    if (!banner) return;
    if (state.reconnectAttempt > 0 && !state.terminal && !state.streamFailed && !state.timedOut) {
      banner.hidden = false;
      setText('reconnectText', '连接中断，正在重连（已收到至第 ' + state.lastSeq + ' 条）…');
      setText('reconnectCount', '第 ' + state.reconnectAttempt + '/3 次重连');
    } else {
      banner.hidden = true;
      setText('reconnectCount', '');
    }
  }
  function refreshRun() {
    if (!state.runId) return Promise.resolve();
    if (state.refreshInFlight) return Promise.resolve();
    state.refreshInFlight = true;
    return api('/api/runs/' + encodeURIComponent(state.runId)).then(function (res) {
      state.refreshInFlight = false;
      if (res.ok && res.json) applySnapshot(res.json, { seedSeqs: false });
      else if (res.status === 404) {
        updateConnStatus('failed');
        setText('composerHint', '运行不存在');
      }
    }).catch(function () {
      state.refreshInFlight = false;
    });
  }
  function scheduleRefresh() {
    if (state.refreshTimer || state.refreshInFlight) return;
    state.refreshTimer = setTimeout(function () {
      state.refreshTimer = null;
      refreshRun();
    }, 80);
  }
  function abortStream(intentional) {
    if (state.reconnectTimer) { clearTimeout(state.reconnectTimer); state.reconnectTimer = null; }
    if (state.streamAbort) {
      try { state.streamAbort.__intentional = Boolean(intentional); state.streamAbort.abort(); } catch (e) { /* ignore */ }
      state.streamAbort = null;
    }
    state.streamActive = false;
  }
  function closeStream(intentional) {
    abortStream(true);
    var banner = byId('reconnectBanner');
    if (banner) banner.hidden = true;
  }
  function showReconnectScheduled() {
    state.reconnectAttempt += 1;
    if (state.reconnectAttempt > 3) {
      failStreamConnection();
      return;
    }
    renderConnectionBanner();
    if (state.snapshot && state.snapshot.run) renderProgress();
    else updateConnStatus('connecting');
    var delay = state.reconnectAttempt === 1 ? 1000 : (state.reconnectAttempt === 2 ? 2000 : 4000);
    state.reconnectTimer = setTimeout(function () {
      state.reconnectTimer = null;
      connectStream({ isReconnect: true });
    }, delay);
    appendLogOnly('连接中断，正在重连（已收到至第 ' + state.lastSeq + ' 条）… 第 ' + state.reconnectAttempt + '/3 次重连', 'err');
  }
  function appendLogOnly(text, kind) {
    if (state.displayPaused) return;
    renderLogLine({ text: text, kind: kind || '' }, true);
  }
  function failStreamConnection() {
    state.streamFailed = true;
    state.reconnectAttempt = 0;
    closeStream(true);
    updateConnStatus('degraded');
    var banner = byId('reconnectBanner');
    if (banner) banner.hidden = true;
    if (state.snapshot) applySnapshot(state.snapshot, { seedSeqs: false, focusAlerts: true });
    else {
      renderDegradeCardsInto(byId('streamDegrade'), buildDegradeCards({ run: { status: 'failed', degradeReasons: [], gaps: [] } }, {}), { focus: true });
    }
    appendLogOnly('连接失败：未能恢复流式进度（3 次重连失败）', 'err');
  }
  function reconnectNow() {
    if (state.reconnectTimer) { clearTimeout(state.reconnectTimer); state.reconnectTimer = null; }
    if (state.reconnectAttempt === 0) state.reconnectAttempt = 1;
    if (state.reconnectAttempt > 3) {
      failStreamConnection();
      return;
    }
    abortStream(true);
    renderConnectionBanner();
    if (state.snapshot && state.snapshot.run) renderProgress();
    else updateConnStatus('connecting');
    connectStream({ isReconnect: true });
  }
  function handleSseFrame(frame) {
    var ev = frame.event;
    var data = frame.data;
    if (ev === 'snapshot') {
      if (state.reconnectAttempt > 0) {
        state.reconnectAttempt = 0;
        renderConnectionBanner();
        appendLogOnly('已重新连接，已收到至第 ' + (data && data.session ? data.session.length : state.lastSeq) + ' 条；继续按序号去重续接', 'evt');
      }
      state.lastEventAt = nowMs();
      state.streamFailed = false;
      applySnapshot(data, { seedSeqs: true, focusAlerts: true });
      return;
    }
    if (ev === 'session') {
      handleSessionEvent(data);
      return;
    }
    if (ev === 'status') {
      if (data && data.status === 'waiting_human' && state.snapshot && state.snapshot.run) {
        state.snapshot.run.status = 'waiting_human';
        scheduleRefresh();
      } else if (data && (data.status === 'done' || data.status === 'failed')) {
        scheduleRefresh();
      } else if (data && data.status === 'running') {
        if (!(state.snapshot && state.snapshot.run && state.snapshot.run.status === 'waiting_human')) renderProgress();
      }
      return;
    }
    if (ev === 'retrieval' || ev === 'llm') {
      scheduleRefresh();
      return;
    }
    if (ev === 'degradation') {
      state.lastEventAt = nowMs();
      scheduleRefresh();
      return;
    }
    if (ev === 'done') {
      state.terminal = true;
      closeStream(true);
      scheduleRefresh();
      return;
    }
    if (ev === 'error') {
      state.lastEventAt = nowMs();
      scheduleRefresh();
      return;
    }
  }
  function formatSessionEventText(ev) {
    var summary = '运行更新';
    var p = ev.payload || {};
    if (ev.type === 'artifact_created') summary = '产物生成';
    else if (ev.type === 'gate_waiting') summary = '等待人工决定';
    else if (ev.type === 'gate_decided') summary = '人工决定已记录' + (p.action ? '：' + (ACTION_LABEL[p.action] || humanizeVisibleText(p.action)) : '');
    else if (ev.type === 'finding_created') summary = '审稿发现' + (p.severity ? '：' + (SEVERITY_LABEL[p.severity] || humanizeVisibleText(p.severity)) : '');
    else if (ev.type === 'step_started') summary = '阶段开始';
    else if (ev.type === 'step_finished') summary = '阶段完成';
    else if (ev.type === 'step_failed') summary = '阶段失败';
    else if (ev.type === 'run_finished') summary = '运行结束：' + (RUN_STATUS_LABEL[p.status] || humanizeVisibleText(p.status || ''));
    else if (ev.type === 'tool_called') summary = '工具调用';
    else if (ev.type === 'run_started') summary = '运行开始';
    var phasePart = ev.stepId ? phaseZh(ev.stepId || p.stepId) : '';
    if (ev.type === 'gate_waiting' || ev.type === 'gate_decided') phasePart = '人工闸门';
    return '第 ' + ev.seq + ' 条 · ' + summary + (phasePart ? ' · ' + phasePart : '') + ' · ' + fmtTime(ev.at);
  }
  function lastEventText(info) {
    if (!info) return '';
    if (info.text) return info.text;
    return '第 ' + info.seq + ' 条 · 运行更新' + (info.stepId ? '（阶段：' + phaseZh(info.stepId) + '）' : '') + ' · ' + fmtTime(info.at);
  }
  function handleSessionEvent(ev) {
    if (!ev || !Number.isInteger(ev.seq)) return;
    if (state.creatingRun) {
      state.creatingRun = false;
      var ws = byId('workspaceView');
      if (ws) ws.setAttribute('aria-busy', 'false');
    }
    if (state.seenSeqs[ev.seq]) return;
    state.seenSeqs[ev.seq] = true;
    if (ev.seq > state.lastSeq) state.lastSeq = ev.seq;
    state.lastEventAt = nowMs();
    var text = formatSessionEventText(ev);
    state.lastEventInfo = { seq: ev.seq, type: ev.type, at: ev.at, stepId: ev.stepId || null, text: text };
    applySessionEventToSteps(ev);
    pushEventLog(ev.seq, text, '');
    if (!state.displayPaused) {
      var now = nowMs();
      if (!state.lastLiveAt || now - state.lastLiveAt >= 500) {
        state.lastLiveAt = now;
        renderProgress();
      } else {
        renderSteps();
      }
    }
    if (ev.type === 'step_finished' || ev.type === 'step_started' || ev.type === 'gate_waiting' || ev.type === 'run_finished' || ev.type === 'artifact_created') {
      scheduleRefresh();
    }
  }
  function connectStream(opts) {
    opts = opts || {};
    if (!state.runId) return;
    abortStream(true);
    var controller = new AbortController();
    controller.__intentional = false;
    state.streamAbort = controller;
    state.streamActive = true;
    if (!opts.isReconnect) {
      state.lastEventAt = nowMs();
      if (!state.runStartedAt) state.runStartedAt = nowMs();
    }
    var headers = { 'Accept': 'text/event-stream' };
    if (state.lastSeq > 0) headers['Last-Event-ID'] = String(state.lastSeq);
    fetch('/api/runs/' + encodeURIComponent(state.runId) + '/events', {
      method: 'GET', headers: headers, credentials: 'same-origin', cache: 'no-store', signal: controller.signal
    }).then(function (res) {
      if (!res.ok || !res.body) {
        var err = new Error('SSE_HTTP_' + res.status);
        err.status = res.status;
        throw err;
      }
      if (!state.terminal && !(state.snapshot && state.snapshot.run && state.snapshot.run.status === 'waiting_human')) renderProgress();
      else updateConnStatus(currentRunStateKey());
      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      var buffer = '';
      function pump() {
        return reader.read().then(function (chunk) {
          if (chunk.done) {
            handleStreamEnd(controller);
            return;
          }
          buffer += decoder.decode(chunk.value, { stream: true });
          var idx;
          while ((idx = buffer.indexOf('\n\n')) >= 0) {
            var block = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            var event = 'message';
            var dataText = '';
            var id = null;
            block.split('\n').forEach(function (line) {
              if (line.startsWith('event:')) event = line.slice(6).trim();
              else if (line.startsWith('data:')) dataText += line.slice(5).trim();
              else if (line.startsWith('id:')) id = line.slice(3).trim();
            });
            if (dataText) {
              var parsed = dataText;
              try { parsed = JSON.parse(dataText); } catch (e) { /* keep text */ }
              handleSseFrame({ event: event, data: parsed, id: id });
            }
          }
          if (controller.signal.aborted) return;
          return pump();
        });
      }
      return pump();
    }).catch(function (err) {
      if (controller.__intentional || controller.signal.aborted) return;
      if (state.terminal || state.timedOut || state.streamFailed) return;
      if (err && err.status === 404) {
        state.streamFailed = true;
        state.streamActive = false;
        updateConnStatus('failed');
        applySnapshot(state.snapshot || { run: { id: state.runId, status: 'failed', degradeReasons: [], gaps: [], steps: initialSteps(), evidenceSource: null } }, { seedSeqs: false, focusAlerts: true });
        return;
      }
      state.streamActive = false;
      showReconnectScheduled();
    });
  }
  function handleStreamEnd(controller) {
    if (controller.__intentional || controller.signal.aborted) return;
    state.streamActive = false;
    if (state.terminal || state.timedOut || state.streamFailed) return;
    api('/api/runs/' + encodeURIComponent(state.runId)).then(function (res) {
      if (res.ok && res.json && (res.json.run.status === 'done' || res.json.run.status === 'failed')) {
        state.terminal = true;
        applySnapshot(res.json, { seedSeqs: false });
        return;
      }
      showReconnectScheduled();
    }).catch(function () {
      showReconnectScheduled();
    });
  }
  function tickTimers() {
    state.tickCount += 1;
    if (state.view !== 'workspace' || !state.runId) return;
    var run = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    if (!run) return;
    if (['done', 'failed', 'waiting_human'].indexOf(run.status) >= 0) {
      if (state.waitNotice) {
        state.waitNotice = '';
        var w = byId('waitNotice');
        if (w) { w.hidden = true; w.textContent = ''; }
      }
      return;
    }
    if (state.timedOut || state.streamFailed) return;
    var now = nowMs();
    var sinceEvent = state.lastEventAt > 0 ? now - state.lastEventAt : now - state.runStartedAt;
    var total = state.runStartedAt > 0 ? now - state.runStartedAt : 0;
    if (total >= 90000 || sinceEvent >= 90000) {
      state.timedOut = true;
      closeStream(true);
      updateConnStatus('failed');
      state.waitNotice = '';
      var waitEl = byId('waitNotice');
      if (waitEl) { waitEl.hidden = true; waitEl.textContent = ''; }
      renderProgress();
      var cards = buildDegradeCards(state.snapshot, {});
      renderDegradeCardsInto(byId('streamDegrade'), cards, { focus: true, focusKey: 'timeout' });
      pushEventLog(-1, '客户端流式超时（90 秒无事件/总超时）：已收到的证据与产物已保留', 'err');
      return;
    }
    if (sinceEvent >= 30000) {
      state.waitNotice = '该阶段响应较慢，仍在等待（已等待 ' + Math.floor(sinceEvent / 1000) + 's）';
      renderProgress();
    } else if (sinceEvent >= 15000) {
      state.waitNotice = '仍在等待服务端事件（已等待 ' + Math.floor(sinceEvent / 1000) + 's）';
      renderProgress();
    } else if (state.waitNotice) {
      state.waitNotice = '';
      renderProgress();
    }
    if (!state.displayPaused && run.status === 'running' && state.lastEventInfo && byId('latestEvent')) {
      var info = currentStageInfo();
      var base = byId('latestEvent').textContent;
      var stale = byId('latestEvent').getAttribute('data-stale') === '1';
      if (sinceEvent >= 15000) setText('phaseChip', info.phase ? ('阶段：' + info.phase + '（等待事件）') : '等待事件');
    }
  }
  function startRun() {
    if (!state.keyConfigured) { openKeyModal(byId('btnCloudRun')); return; }
    if (state.busy) return;
    var q = byId('cloudQuestion').value || '';
    var question = q.trim();
    var context = (byId('cloudContext').value || '').trim();
    if (!question) {
      setText('composerHint', '请先输入研究问题。');
      byId('cloudQuestion').focus();
      return;
    }
    var quota = state.quota;
    if (quota && ((quota.runs && quota.runs.remaining <= 0) || (quota.tokens && quota.tokens.remaining <= 0))) {
      renderDegradeCardsInto(byId('streamDegrade'), buildDegradeCards(state.snapshot, { quotaExhausted: true }), { focus: true, focusKey: 'quota' });
      return;
    }
    state.busy = true;
    state.lastQuestion = question;
    state.lastContext = context;
    byId('btnCloudRun').disabled = true;
    closeStream(true);
    resetRunStateForNewRun();
    state.creatingRun = true;
    renderProgress();
    var body = { question: question };
    if (context) body.context = context;
    api('/api/runs', { method: 'POST', body: body }).then(function (res) {
      if (!res.ok) {
        state.busy = false;
        state.creatingRun = false;
        var err = res.json && res.json.error ? res.json.error : { code: 'HTTP_' + res.status, message: res.text || '请求失败' };
        setText('composerHint', '创建失败：' + err.code + ' — ' + err.message);
        pushEventLog(-1, '创建失败：' + err.code + ' ' + err.message, 'err');
        if (res.status === 429) loadSession().then(function () { refreshRun(); });
        renderDegradationForStartError(err);
        renderProgress();
        renderQuota();
        return;
      }
      state.busy = false;
      state.runId = res.json.runId;
      state.createRequestId = res.headers.get('x-request-id') || '';
      state.requestId = state.createRequestId;
      state.terminal = false;
      state.streamFailed = false;
      state.timedOut = false;
      state.reconnectAttempt = 0;
      state.lastSeq = 0;
      state.seenSeqs = {};
      state.lastEventInfo = null;
      state.runStartedAt = nowMs();
      state.lastEventAt = nowMs();
      state.eventLog = [];
      state.steps = initialSteps();
      state.decisionDraft = {};
      state.focusedAlertIds = {};
      state.degradeAnnounced = {};
      state.displayPaused = false;
      if (res.json.quota) state.quota = res.json.quota;
      renderQuota();
      resetWorkspaceRenderExceptQuota();
      setText('runMeta', '运行于 ' + fmtTime(new Date().toISOString()) + ' · 连接中…');
      var rm = byId('runMeta');
      if (rm) rm.title = '运行 ' + state.runId + ' · 创建于 ' + fmtTime(new Date().toISOString()) + ' · 证据来源：未提供 · 状态：连接中…';
      renderSteps();
      renderProgress();
      connectStream();
      refreshRun();
    }).catch(function () {
      state.busy = false;
      state.creatingRun = false;
      setText('composerHint', '创建运行失败（网络错误）。');
      renderProgress();
      renderQuota();
    });
  }
  function resetRunStateForNewRun() {
    state.snapshot = null;
    state.runId = null;
    state.creatingRun = false;
    state.terminal = false;
    state.streamFailed = false;
    state.timedOut = false;
    state.reconnectAttempt = 0;
    state.lastSeq = 0;
    state.seenSeqs = {};
    state.eventLog = [];
    state.lastEventInfo = null;
    state.lastEventAt = 0;
    state.runStartedAt = 0;
    state.waitNotice = '';
    state.decisionDraft = {};
    state.focusedAlertIds = {};
    state.degradeAnnounced = {};
    state.displayPaused = false;
    state.steps = initialSteps();
    resetWorkspaceRender();
  }
  function resetWorkspaceRenderExceptQuota() {
    resetCrosslinkAndEvidenceState();
    clear(byId('streamLog'));
    clear(byId('sourcesList'));
    renderEvidenceEmpty(null);
    clear(byId('claimsList'));
    clear(byId('reviewList'));
    clear(byId('decisionForm'));
    clear(byId('exportFiles'));
    clear(byId('llmAdvisory'));
    clear(byId('unresolvedGaps'));
    clear(byId('gateGaps'));
    clear(byId('exportGaps'));
    clear(byId('streamDegrade'));
    setText('latestEvent', '连接中…');
    setText('decisionMessage', '');
    setText('exportMessage', '');
    setText('replayChip', '未校验');
    setText('replaySummary', '完成后可导出 research-dossier.md / run-bundle.json / cloud-supplement.json；导出包含真实来源、未解决缺口与降级说明。');
    setText('gateSummary', '待运行');
    setText('sourcesSummary', '0 张');
    setText('llmChip', '未调用');
    byId('btnCloudExport').disabled = true;
  }
  function renderDegradationForStartError(err) {
    var fake = {
      run: { status: 'failed', degradeReasons: [], gaps: [], error: { code: err.code, message: err.message } },
      findings: [], evidenceCards: [], artifacts: [], session: [], llmCalls: []
    };
    var cards = buildDegradeCards(fake, {});
    if (err.code === 'BUDGET_EXCEEDED' || err.code === 'RATE_LIMITED') {
      cards = buildDegradeCards(fake, { quotaExhausted: true });
    } else if (!cards.length) {
      cards.push({
        id: 'degrade-start-error', severity: 'danger', role: 'alert', chip: '未完成',
        title: '运行未创建：' + err.code,
        reason: err.message || '请求失败；未启动运行，不显示成功。',
        retained: '已保留输入/问题；未消耗新的模型调用。',
        exits: [{ label: '重试', action: 'retry-run' }, { label: '修改问题/检索词后重试', action: 'edit-question' }],
        tech: { errorCode: err.code, requestId: state.requestId || '—', seq: state.lastSeq, attempts: 0 }
      });
    }
    renderDegradeCardsInto(byId('streamDegrade'), cards, { focus: true, focusKey: 'start-error' });
  }
  function retryRun() {
    if (!state.lastQuestion) {
      var q = byId('cloudQuestion');
      if (q && q.value.trim()) state.lastQuestion = q.value.trim();
    }
    if (!state.lastQuestion) {
      setText('decisionMessage', '没有可重试的问题；请先输入研究问题。');
      byId('cloudQuestion').focus();
      return;
    }
    var q = state.quota;
    if (q && ((q.runs && q.runs.remaining <= 0) || (q.tokens && q.tokens.remaining <= 0))) {
      renderDegradeCardsInto(byId('streamDegrade'), buildDegradeCards(state.snapshot, { quotaExhausted: true }), { focus: true, focusKey: 'quota' });
      return;
    }
    if (!state.keyConfigured) { openKeyModal(byId('btnCloudRun')); return; }
    var run = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    if (run && ['queued', 'running', 'waiting_human'].indexOf(run.status) >= 0 && (state.streamFailed || state.timedOut || !state.streamActive)) {
      state.streamFailed = false;
      state.timedOut = false;
      state.reconnectAttempt = 0;
      state.terminal = false;
      state.waitNotice = '';
      pushEventLog(-1, '重试：从第 ' + state.lastSeq + ' 条重新连接流式事件', 'evt');
      toast('正在从第 ' + state.lastSeq + ' 条重新连接（保留已有证据）');
      renderDegradeCardsInto(byId('streamDegrade'), buildDegradeCards(state.snapshot, {}), { focus: false });
      connectStream({ isReconnect: true });
      return;
    }
    toast('将重新开始运行；已产生证据保留在上一运行记录');
    var qEl = byId('cloudQuestion');
    if (qEl) qEl.value = state.lastQuestion;
    var cEl = byId('cloudContext');
    if (cEl) cEl.value = state.lastContext || '';
    startRun();
  }
  function handleDegradeAction(action, trigger) {
    if (action === 'open-key') { openKeyModal(trigger || byId('btnOpenKeyFromStatus')); return; }
    if (action === 'retry-run') { retryRun(); return; }
    if (action === 'edit-question') {
      closeStream(true);
      state.snapshot = null;
      state.runId = null;
      byId('workspaceView').hidden = false;
      byId('entryView').hidden = true;
      byId('cloudQuestion').focus();
      setText('composerHint', '请修改问题/检索词后重新运行；输入已保留。');
      return;
    }
    if (action === 'export-existing') { exportExistingEvidence(); return; }
    if (action === 'scroll-evidence') {
      openWorkbench('evidence');
      return;
    }
  }
  var cloudHelpOpenHandler=null;function openCloudHelp(e){cloudHelpOpenHandler&&cloudHelpOpenHandler(e)}function initCloudHelp(){if(!byId("cloudHelp")){var e=byId("app"),t=byId("btnCloudCmd");if(e){var n=mk("div","hp-backdrop");n.id="cloudHelp",n.hidden=!0;var r=mk("div","hp-dialog hp-help-dialog");r.setAttribute("role","dialog"),r.setAttribute("aria-modal","true"),r.setAttribute("aria-labelledby","cloudHelpTitle"),r.setAttribute("aria-describedby","cloudHelpDesc");var a=mk("div","hp-head"),i=mk("span","hp-title","键盘快捷键");i.id="cloudHelpTitle";var o=mk("span","hp-desc","Esc 关闭并回到原控件");o.id="cloudHelpDesc";var u=mk("button","hp-close","×");u.type="button",u.id="cloudHelpClose",u.setAttribute("aria-label","关闭快捷键帮助"),append(a,i,o,u);var d=mk("div","hp-list hp-help-list");d.id="cloudHelpList",d.setAttribute("role","document"),d.setAttribute("aria-label","快捷键列表");var l=null;[{group:"全局",keys:["⌘K","Ctrl K"],desc:"命令面板"},{group:"全局",keys:["/"],desc:"空输入框唤起命令面板"},{group:"全局",keys:["Enter","Shift+Enter"],desc:"运行 / 换行"},{group:"全局",keys:["?"],desc:"快捷键帮助"},{group:"运行",keys:["Ctrl/⌘+Enter"],desc:"闸门确认主决定"},{group:"运行",keys:["Esc"],desc:"关闭浮层；运行中暂停展示"},{group:"运行",keys:["Tab","Shift+Tab"],desc:"焦点移动 / 浮层循环"},{group:"工作台",keys:["↑","↓","←","→","Home","End"],desc:"面板选择；页签/调宽"}].forEach(function(e){if(e.group!==l){var g=mk("div","hp-group",e.group);g.setAttribute("role","presentation"),d.appendChild(g),l=e.group}var row=mk("div","help-row"),ks=mk("span","help-keys");e.keys.forEach(function(k){ks.appendChild(mk("kbd",null,k))});append(row,ks,mk("span","help-desc",e.desc)),d.appendChild(row)});var c=mk("div","hp-foot"),s=mk("span");append(s,mk("kbd",null,"?")," 打开 · ",mk("kbd",null,"Esc")," 关闭"),append(c,mk("span",null,"Study Agent · 云端增强"),s),append(r,a,d,c),append(n,r),document.body.appendChild(n);var p=null,f=function(e){if(!e||!e.tagName)return!1;var t=e.tagName;return"INPUT"===t||"TEXTAREA"===t||"SELECT"===t||Boolean(e.isContentEditable)};cloudHelpOpenHandler=function(e){h(e||t)},u.addEventListener("click",function(){b()}),n.addEventListener("mousedown",function(e){e.target===n&&b()}),n.addEventListener("keydown",function(e){if("Escape"===e.key)return e.preventDefault(),e.stopPropagation(),void b();"Tab"===e.key&&(e.preventDefault(),e.stopPropagation(),u.focus())}),window.addEventListener("keydown",function(e){if("Escape"===e.key&&!n.hidden)return e.preventDefault(),e.stopPropagation(),void b();if("Tab"===e.key&&!n.hidden)return e.preventDefault(),e.stopPropagation(),void u.focus();if("?"===e.key&&!e.ctrlKey&&!e.metaKey&&!e.altKey){if(!n.hidden)return;if(function(){for(var e=["cloudPalette","keyModal","exportConfirmModal","exportPreviewModal"],t=0;t<e.length;t+=1){var n=byId(e[t]);if(n&&!n.hidden)return!0}return!1}())return;if(f(e.target)||f(document.activeElement))return;e.preventDefault(),e.stopPropagation(),h(document.activeElement)}},!0)}}function h(r){if(n.hidden){var a=r||document.activeElement;p=a&&a!==document.body&&a!==document.documentElement&&document.contains(a)?a:t,n.hidden=!1,e.setAttribute("inert",""),e.setAttribute("aria-hidden","true"),setTimeout(function(){try{u.focus({preventScroll:!0})}catch(e){try{u.focus()}catch(e){}}},0)}}function b(r){if(!n.hidden&&(n.hidden=!0,e.removeAttribute("inert"),e.removeAttribute("aria-hidden"),!r||!1!==r.restoreFocus)){var a=p&&p!==document.body&&document.documentElement!==p&&document.contains(p)?p:t;try{a.focus({preventScroll:!0})}catch(e){try{a.focus()}catch(e){}}}}}function initCloudKeyboardShortcuts(){if(!window.__t991CloudKeys){window.__t991CloudKeys=!0;var e=byId("cloudQuestion");e&&e.addEventListener("keydown",function(e){if(!("Enter"!==e.key||e.shiftKey||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)){e.preventDefault();var t=byId("btnCloudRun");t&&!t.disabled?t.click():state.sessionLoading?setText("composerHint","正在加载云端会话…"):state.keyConfigured||setText("composerHint","需要先配置模型 Key 后才能运行。")}}),window.addEventListener("keydown",function(e){if("Enter"===e.key&&(e.ctrlKey||e.metaKey)&&!e.altKey){var t=e.target;if(t&&t.closest&&t.closest("#gateSection")){var n=byId("decisionForm");if(n){var r=t.closest(".decision-item")||n.querySelector(".decision-item");if(r){var a=r.querySelector("[data-decision-confirm]")||r.querySelector('[data-gate-action="accept"]');if(a)if(a.disabled){e.preventDefault();var i=r.querySelector("textarea");if(i)try{i.focus()}catch(e){}}else e.preventDefault(),e.stopPropagation(),a.click()}}}}},!0),window.addEventListener("keydown",function(e){if("Escape"===e.key&&!e.defaultPrevented){var t=byId("cloudHelp"),n=byId("cloudPalette");if((!t||t.hidden)&&(!n||n.hidden)){for(var r=["keyModal","exportConfirmModal","exportPreviewModal"],a=0;a<r.length;a+=1){var i=byId(r[a]);if(i&&!i.hidden)return}var o=byId("privacyDetails");if(!o||o.hidden){var u=byId("sidebar");if(!(u&&u.classList.contains("open")&&window.matchMedia&&window.matchMedia("(max-width:1023px)").matches)&&!state.wbOpen&&!state.wbDrawerOpen&&"workspace"===state.view&&state.snapshot&&state.snapshot.run&&["queued","running","waiting_human"].indexOf(state.snapshot.run.status)>=0&&!state.displayPaused){var d=byId("btnPauseDisplay");!d||d.disabled||d.hidden||(e.preventDefault(),d.click())}}}}},!0)}}function initCloudPalette(){if(!byId("cloudPalette")){var e=byId("btnCloudCmd"),t=byId("app");if(e&&t){var n=mk("div","hp-backdrop");n.id="cloudPalette",n.hidden=!0;var r=mk("div","hp-dialog");r.setAttribute("role","dialog"),r.setAttribute("aria-modal","true"),r.setAttribute("aria-labelledby","cloudHpTitle"),r.setAttribute("aria-describedby","cloudHpDesc");var a=mk("div","hp-head"),i=mk("span","hp-title","云端命令");i.id="cloudHpTitle";var o=mk("span","hp-desc","Esc 关闭 · ↑↓ 选择 · Enter 执行");o.id="cloudHpDesc";var u=mk("button","hp-close","×");u.type="button",u.id="cloudHpClose",u.setAttribute("aria-label","关闭命令面板"),append(a,i,o,u);var d=mk("input","hp-input");d.id="cloudHpInput",d.type="text",d.setAttribute('role', 'combobox'),d.setAttribute("aria-expanded","true"),d.setAttribute("aria-controls","cloudHpList"),d.setAttribute("aria-autocomplete","list"),d.setAttribute("aria-label","搜索云端命令（支持 / 前缀）"),d.setAttribute("placeholder","搜索命令或输入 /"),d.setAttribute("autocomplete","off"),d.setAttribute("spellcheck","false");var l=mk("div","hp-list");l.id="cloudHpList",l.setAttribute('role', 'listbox'),l.setAttribute("aria-label","命令列表（含不可用原因）");var c=mk("div","hp-foot"),s=mk("span");append(s,mk("kbd",null,"⌘K")," / ",mk("kbd",null,"Ctrl K")," 打开 · ",mk("kbd",null,"/")," 唤起 · ",mk("kbd",null,"?")," 帮助 · ",mk("kbd",null,"Esc")," 关闭"),append(c,mk("span",null,"Study Agent · 云端增强"),s);var p=mk("div","sr-only");p.id="cloudHpStatus",p.setAttribute("role","status"),p.setAttribute("aria-live","polite"),append(r,a,d,l,c,p),append(n,r),document.body.appendChild(n);var f=byId("cloudHpInput"),h=byId("cloudHpList"),b=byId("cloudHpClose"),v=0,y=[],m=[],k=null,g=[{id:"start",group:"运行",label:"开始云端研究",hint:"开始研究",available:function(){return A("entry")&&x("#btnPrimaryAction")},reason:function(){return A("entry")?"入口未就绪":"仅入口页可用"},run:function(){I("#btnPrimaryAction")}},{id:"run",group:"运行",label:"运行",hint:"发起研究",shortcut:"Enter",available:function(){return A("workspace")&&x("#btnCloudRun")},reason:function(){if(!A("workspace"))return"需先进入工作区";if(state.sessionLoading)return"加载中";if(!state.keyConfigured)return"无 Key";var e=state.snapshot&&state.snapshot.run;return e&&"waiting_human"===e.status?"等待闸门":e&&["queued","running"].indexOf(e.status)>=0?"运行中":"额度/输入受限"},run:function(){I("#btnCloudRun")}},{id:"new",group:"运行",label:"新建研究",hint:"重新开始",available:function(){return x("#btnNewRun")},reason:function(){return"不可新建"},run:function(){I("#btnNewRun")}},{id:"pause",group:"运行",label:"暂停 / 继续展示",hint:"暂停展示",shortcut:"Esc",available:function(){return A("workspace")&&x("#btnPauseDisplay")},reason:function(){return A("workspace")?"不可暂停":"需工作区"},run:function(){I("#btnPauseDisplay")}},{id:"key",group:"配置与隐私",label:"配置模型 Key",hint:"Key 配置",available:function(){return A("entry")||!state.keyConfigured},reason:function(){return"仅入口/未配置"},run:function(){openKeyModal(e)}},{id:"privacy",group:"配置与隐私",label:"隐私与数据流向",hint:"查看隐私流向",available:function(){return Boolean(byId("privacyDetails"))},reason:function(){return"不可用"},run:function(){var t=byId("privacyDetails");if(t)if(t.hidden){togglePrivacy(e);var n=byId("btnPrivacyClose");if(n)try{n.scrollIntoView({block:"nearest"})}catch(e){}}else{var r=byId("btnPrivacyClose");if(r){try{r.focus()}catch(e){}try{r.scrollIntoView({block:"nearest"})}catch(e){}}}}},{id:"wb-evidence",group:"工作台",label:"打开工作台 · 证据与主张",hint:"证据与主张",available:function(){return Boolean(byId("workbench"))},reason:function(){return"不可用"},run:function(){H("evidence")}},{id:"wb-trace",group:"工作台",label:"打开工作台 · 运行轨迹",hint:"运行轨迹",available:function(){return Boolean(byId("workbench"))},reason:function(){return"不可用"},run:function(){H("trace")}},{id:"wb-artifacts",group:"工作台",label:"打开工作台 · 产物",hint:"产物",available:function(){return Boolean(byId("workbench"))},reason:function(){return"不可用"},run:function(){H("artifacts")}},{id:"gate",group:"工作台",label:"处理人工闸门",hint:"人工闸门",available:function(){if(!A("workspace"))return!1;var e=byId("gateSummary");return document.querySelectorAll("#decisionForm [data-decision-for]").length>0||Boolean(e&&!/^(待运行|等待运行)$/.test(e.textContent.trim()))},reason:function(){if(!A("workspace"))return"需先进入工作区";var e=state.snapshot&&state.snapshot.run;return e&&"done"===e.status?"已完成":e&&"waiting_human"!==e.status?"未到闸门":"无待处理"},run:function(){var e=byId("gateSection");if(e){var t=e.querySelector("#decisionForm [data-decision-for] button:not(:disabled)")||e.querySelector("#decisionForm [data-gate-action]:not(:disabled)")||e.querySelector("#gateTitle");if(t){t.hasAttribute("tabindex")||/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(t.tagName)||t.setAttribute("tabindex","-1");try{t.scrollIntoView({block:"center"})}catch(e){}try{t.focus({preventScroll:!0})}catch(e){try{t.focus()}catch(e){}}}}}},{id:"export",group:"工作台",label:"导出研究档案",hint:"导出档案",available:function(){return A("workspace")&&x("#btnCloudExport")},reason:function(){return A("workspace")?"需先运行":"需先进入工作区"},run:function(){I("#btnCloudExport")}},{id:"replay",group:"工作台",label:"查看回放记录",hint:"产物页回放",available:function(){return A("workspace")&&x("#btnOpenReplay")},reason:function(){return A("workspace")?"需先运行":"需先进入工作区"},run:function(){I("#btnOpenReplay")}},{id:"focus",group:"导航",label:"聚焦研究问题输入框",hint:"聚焦输入框",available:function(){return A("workspace")&&x("#cloudQuestion")},reason:function(){return A("workspace")?"不可用":"需工作区"},run:function(){var e=byId("cloudQuestion");if(e){try{e.focus()}catch(e){}try{e.scrollIntoView({block:"center"})}catch(e){}}}},{id:"help",group:"导航",label:"快捷键帮助",hint:"快捷键帮助",shortcut:"?",available:function(){return!0},reason:function(){return""},run:function(){openCloudHelp(byId("btnCloudCmd"))}}];e.addEventListener("click",function(){q()}),b.addEventListener("click",function(){M()}),n.addEventListener("mousedown",function(e){e.target===n&&M()}),f.addEventListener("input",function(){v=0,T(!0)}),n.addEventListener("keydown",function(e){if("Escape"===e.key)return e.preventDefault(),e.stopPropagation(),void M();if("ArrowDown"===e.key)return e.preventDefault(),e.stopPropagation(),void O(1);if("ArrowUp"===e.key)return e.preventDefault(),e.stopPropagation(),void O(-1);if("Enter"===e.key){if(document.activeElement===b)return;return e.preventDefault(),e.stopPropagation(),void(y[v]&&R(y[v].cmd))}"Tab"===e.key&&(e.preventDefault(),e.stopPropagation(),document.activeElement===f?b.focus():f.focus())}),window.addEventListener("keydown",function(e){if(("k"===e.key||"K"===e.key)&&(e.metaKey||e.ctrlKey)&&!e.altKey){var t=byId("keyModal");if(t&&!t.hidden)return;var r=byId("cloudHelp");if(r&&!r.hidden)return;return e.preventDefault(),e.stopPropagation(),void(n.hidden?q():M())}"Escape"!==e.key||n.hidden||(e.preventDefault(),e.stopPropagation(),M())},!0);var w=byId("cloudQuestion");if(w&&w.addEventListener("keydown",function(e){if("/"===e.key&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.isComposing&&229!==e.keyCode&&""===w.value&&n.hidden){var t=byId("cloudHelp");if(t&&!t.hidden)return;e.preventDefault(),e.stopPropagation(),q({slash:!0})}}),window.MutationObserver){var C=new MutationObserver(function(){n.hidden||T(!1)}),E=byId("main");E&&C.observe(E,{childList:!0,subtree:!0,attributes:!0,attributeFilter:["disabled","hidden","class"]})}}}function A(e){return state.view===e}function x(e){for(var t=document.querySelectorAll(e),n=0;n<t.length;n+=1){var r=t[n];if(r&&!r.hidden&&!r.disabled&&(!r.closest||!r.closest("[hidden]"))){var a=window.getComputedStyle(r);if("none"!==a.display&&"hidden"!==a.visibility){var i=r.getBoundingClientRect();if(0!==i.width||0!==i.height)return!0}}}return!1}function I(e){var t=document.querySelector(e);if(t&&!t.disabled)try{t.click()}catch(e){}}function H(e){openWorkbench(e,{opener:byId("btnCloudCmd")||byId("btnWbToggle")});var t=byId("wbPanel");t&&(t.scrollTop=0);var n=document.querySelector('[data-wb-tab="'+e+'"]');if(n)try{n.focus({preventScroll:!0})}catch(e){try{n.focus()}catch(e){}}}function S(e){try{return Boolean(e.available&&e.available())}catch(e){return!1}}function K(e){return String(e||"").trim().replace(/^\/+/,"").toLowerCase()}function L(e,t){return String(e.label||"").toLowerCase().indexOf(t)>=0?0:String(e.id||"").toLowerCase().indexOf(t)>=0?1:2}function P(e,t,n){var r=document.createElement("span");if(r.className=n||"hp-item-label",!t)return r.textContent=e,r;var a=e.toLowerCase(),i=t.toLowerCase(),o=0,u=a.indexOf(i,o);if(u<0)return r.textContent=e,r;for(;u>=0;){u>o&&r.appendChild(document.createTextNode(e.slice(o,u)));var d=document.createElement("mark");d.className="hp-hit",d.textContent=e.slice(u,u+t.length),r.appendChild(d),o=u+t.length,u=a.indexOf(i,o)}return o<e.length&&r.appendChild(document.createTextNode(e.slice(o))),r}function D(e){var t=byId("cloudHpStatus");t&&(t.textContent=e)}function O(e){if(y.length)for(var t=y.length,n=v,r=0;r<t;r+=1)if(S(y[n=(n+e+t)%t].cmd))return v=n,void N()}function T(e){var t=K(String(f.value||"").trim()),n=function(e){var t=K(e);if(!t)return g.slice();var n=[];return g.forEach(function(e,r){(e.label+" "+e.hint+" "+e.id).toLowerCase().indexOf(t)<0||n.push({cmd:e,rank:L(e,t),i:r})}),n.sort(function(e,t){return e.rank-t.rank||e.cmd.label.length-t.cmd.label.length||e.i-t.i}),n.map(function(e){return e.cmd})}(f.value),r=[],a=[];n.forEach(function(e){S(e)?r.push(e):a.push(e)});var i=[];!t&&m.length&&m.forEach(function(e){for(var t=null,r=0;r<g.length;r+=1)if(g[r].id===e){t=g[r];break}t&&n.indexOf(t)>=0&&i.push(t)});var o=r.filter(function(e){return i.indexOf(e)<0}),u=a.filter(function(e){return i.indexOf(e)<0}),d=[];if(i.length&&d.push({group:"最近使用",items:i}),o.length)if(t)d.push({group:null,items:o});else{var l=[],c={};o.forEach(function(e){c[e.group]||(c[e.group]=[],l.push(e.group)),c[e.group].push(e)}),l.forEach(function(e){d.push({group:e,items:c[e]})})}u.length&&d.push({group:t?null:"当前不可用",items:u});var s=!e&&v>=0&&y[v]?y[v].cmd.id:null;if(y=[],d.forEach(function(e){e.items.forEach(function(e){y.push({cmd:e,recent:i.indexOf(e)>=0})})}),s)for(var p=0;p<y.length;p+=1)if(y[p].cmd.id===s){v=p;break}if((e||v<0||v>=y.length||!S(y[v].cmd))&&(v=function(){for(var e=0;e<y.length;e+=1)if(S(y[e].cmd))return e;return-1}()),h.textContent="",0===y.length){var b=document.createElement("div");return b.className="hp-empty",b.textContent=0===n.length?"没有匹配的命令":"当前状态下没有可执行命令",h.appendChild(b),f.removeAttribute("aria-activedescendant"),void D(b.textContent)}D("可用命令 "+r.length+" 条");var k=0;d.forEach(function(e){if(e.group){var n=document.createElement("div");n.className="hp-group",n.setAttribute("role","presentation"),n.textContent=e.group,h.appendChild(n)}e.items.forEach(function(e){var n=k;k+=1;var r=S(e),a=document.createElement("button");a.type="button",a.className="hp-item"+(r?"":" is-disabled")+(i.indexOf(e)>=0?" is-recent":""),a.id="cloud-hp-opt-"+n,a.setAttribute("role","option"),a.setAttribute("aria-selected",n===v?"true":"false"),r||a.setAttribute("aria-disabled","true"),a.disabled=!r,a.tabIndex=-1,a.dataset.index=String(n),a.dataset.cmdId=e.id;var o=document.createElement("span");o.className="hp-item-main";var u=P(e.label,t),d=P(e.hint,t,"hp-item-hint");if(o.appendChild(u),o.appendChild(d),!r){var c=document.createElement("span");c.className="hp-reason",c.textContent="不可用："+function(e){try{return(e.reason?e.reason():"")||"当前状态不可用"}catch(e){return"当前状态不可用"}}(e),o.appendChild(c)}var s=document.createElement("span");s.className="hp-kbd",s.setAttribute("aria-hidden","true"),s.textContent=e.shortcut||"↵",a.appendChild(o),a.appendChild(s),r&&(a.addEventListener("mouseenter",function(){v=n,N()}),a.addEventListener("click",function(){R(e)})),h.appendChild(a)})}),v>=0?f.setAttribute("aria-activedescendant","cloud-hp-opt-"+v):f.removeAttribute("aria-activedescendant"),N()}function N(){Array.prototype.forEach.call(h.querySelectorAll(".hp-item"),function(e){var t=Number(e.dataset.index);if(e.setAttribute("aria-selected",t===v?"true":"false"),t===v&&e.scrollIntoView)try{e.scrollIntoView({block:"nearest"})}catch(e){}}),v>=0&&y[v]?f.setAttribute("aria-activedescendant","cloud-hp-opt-"+v):f.removeAttribute("aria-activedescendant")}function q(r){if(n.hidden){var a=byId("keyModal");if(!a||a.hidden){var i=byId("cloudHelp");i&&!i.hidden||(k=document.activeElement,n.hidden=!1,e.setAttribute("aria-expanded","true"),t.setAttribute("inert",""),t.setAttribute("aria-hidden","true"),f.value=r&&r.slash?"/":"",v=0,T(!0),setTimeout(function(){try{f.focus()}catch(e){}},0))}}}function M(r){if(!n.hidden&&(n.hidden=!0,e.setAttribute("aria-expanded","false"),t.removeAttribute("inert"),t.removeAttribute("aria-hidden"),!r||!1!==r.restoreFocus)){var a=k&&k!==document.body&&document.contains(k)?k:e;try{a.focus({preventScroll:!0})}catch(e){try{a.focus()}catch(e){}}}}function R(e){if(e&&S(e)){m.indexOf(e.id)>=0&&m.splice(m.indexOf(e.id),1),m.unshift(e.id),m.length>5&&(m.length=5),M({restoreFocus:!1});try{e.run()}catch(e){}}}}
  function onDecisionContainerClick(ev) {
    handleDecisionClick(ev);
  }
  function initVisibleCopyObserver() {
    if (window.__t95CloudVisibleCopy || !window.MutationObserver) return;
    window.__t95CloudVisibleCopy = true;
    var scheduled = false;
    function run() {
      if (scheduled) return;
      scheduled = true;
      setTimeout(function () {
        scheduled = false;
        sanitizeVisibleEnums(document.body);
      }, 0);
    }
    sanitizeVisibleEnums(document.body);
    new MutationObserver(run).observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['title', 'aria-label', 'aria-description', 'aria-valuetext']
    });
  }
  function init() {
    var primary = byId('btnPrimaryAction');
    if (primary) primary.addEventListener('click', function () {
      if (!state.keyConfigured) openKeyModal(primary);
      else {
        var q = state.quota;
        if (q && ((q.runs && q.runs.remaining <= 0) || (q.tokens && q.tokens.remaining <= 0))) {
          renderEntryDegrade();
          toast('额度已用尽：等待重置或导出已有证据');
          return;
        }
        enterWorkspace();
      }
    });
    var openKey = byId('btnOpenKeyFromStatus');
    if (openKey) openKey.addEventListener('click', function () { openKeyModal(openKey); });
    var mobileAgents = byId('btnMobileAgents');
    if (mobileAgents) mobileAgents.addEventListener('click', function () {
      setSidebarOpen(!state.sidebarOpen);
    });
    var sideClose = byId('btnSideClose');
    if (sideClose) sideClose.addEventListener('click', function () { setSidebarOpen(false); });
    var scrim = byId('scrim');
    if (scrim) scrim.addEventListener('click', function () {
      if (state.sidebarOpen) setSidebarOpen(false);
      else if (state.wbDrawerOpen) closeWorkbench();
      else { syncOverlays(); renderWorkbench(); }
    });
    var wbToggle = byId('btnWbToggle');
    if (wbToggle) wbToggle.addEventListener('click', function () {
      var open = isWbOverlayViewport() ? state.wbDrawerOpen : state.wbOpen;
      if (open) closeWorkbench(); else openWorkbench(null, { opener: wbToggle });
    });
    var wbClose = byId('btnWbClose');
    if (wbClose) wbClose.addEventListener('click', function () { closeWorkbench(); });
    var wbTabs = document.querySelectorAll('[data-wb-tab]');
    Array.prototype.forEach.call(wbTabs, function (tab) {
      tab.addEventListener('click', function () {
        state.wbTab = tab.getAttribute('data-wb-tab') || 'evidence';
        renderWorkbench();
        var panel = byId('wbPanel');
        if (panel) panel.scrollTop = 0;
        try { tab.focus({ preventScroll: true }); } catch (e) { try { tab.focus(); } catch (e2) { /* ignore */ } }
      });
      tab.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight' && ev.key !== 'Home' && ev.key !== 'End') return;
        ev.preventDefault();
        var order = ['artifacts', 'evidence', 'gate', 'trace'];
        var idx = order.indexOf(state.wbTab);
        var next;
        if (ev.key === 'Home') next = order[0];
        else if (ev.key === 'End') next = order[order.length - 1];
        else if (ev.key === 'ArrowRight') next = order[(idx + 1) % order.length];
        else next = order[(idx - 1 + order.length) % order.length];
        state.wbTab = next;
        renderWorkbench();
        var panel = byId('wbPanel');
        if (panel) panel.scrollTop = 0;
        var focusTab = document.querySelector('[data-wb-tab="' + next + '"]');
        if (focusTab) focusTab.focus();
      });
    });
    var evSubBtns = document.querySelectorAll('[data-evidence-sub]');
    Array.prototype.forEach.call(evSubBtns, function (btn) {
      btn.addEventListener('click', function () { setEvidenceView(btn.getAttribute('data-evidence-sub')); });
      btn.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight' && ev.key !== 'Home' && ev.key !== 'End') return;
        ev.preventDefault();
        var order = ['claims', 'evidences'];
        var idx = order.indexOf(state.evidenceView);
        var next = ev.key === 'Home' ? order[0] : (ev.key === 'End' ? order[order.length - 1] : (ev.key === 'ArrowRight' ? order[(idx + 1) % order.length] : order[(idx - 1 + order.length) % order.length]));
        setEvidenceView(next);
      });
    });
    var claimFilter = byId('claimVerifyFilter');
    if (claimFilter) claimFilter.addEventListener('change', function () {
      state.claimVerifyFilter = claimFilter.value || 'all';
      renderClaimsView(state.snapshot);
    });
    var claimReset = byId('claimFilterReset');
    if (claimReset) claimReset.addEventListener('click', function () {
      state.claimVerifyFilter = 'all';
      renderClaimsView(state.snapshot);
      var f = byId('claimVerifyFilter');
      if (f) focusTarget(f);
    });
    var evSearch = byId('evSearch');
    if (evSearch) {
      evSearch.addEventListener('input', function () {
        state.evidenceQuery = evSearch.value || '';
        clearCrosslinkForManualFilter();
        applyEvidenceFilter();
      });
      evSearch.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape' && String(evSearch.value || '').trim() !== '') {
          ev.preventDefault();
          ev.stopPropagation();
          state.evidenceQuery = '';
          evSearch.value = '';
          clearCrosslinkForManualFilter();
          applyEvidenceFilter();
        }
      });
    }
    var evCat = byId('evFilterCategory');
    if (evCat) evCat.addEventListener('change', function () {
      state.evidenceCategory = evCat.value || 'all';
      clearCrosslinkForManualFilter();
      applyEvidenceFilter();
    });
    var evRel = byId('evFilterRelevance');
    if (evRel) evRel.addEventListener('change', function () {
      state.evidenceRelevance = evRel.value || 'all';
      clearCrosslinkForManualFilter();
      applyEvidenceFilter();
    });
    var evClear = byId('evSearchClear');
    if (evClear) evClear.addEventListener('click', function () {
      state.evidenceQuery = '';
      var s = byId('evSearch');
      if (s) s.value = '';
      clearCrosslinkForManualFilter();
      applyEvidenceFilter();
      if (s) { try { s.focus({ preventScroll: true }); } catch (e) { try { s.focus(); } catch (e2) { /* ignore */ } } }
    });
    var evReset = byId('evFilterReset');
    if (evReset) evReset.addEventListener('click', resetEvidenceFilters);
    document.addEventListener('click', function (ev) {
      var wt = ev.target && ev.target.closest ? ev.target.closest('[data-claim-reset],[data-wb-goto-decision],[data-wb-jump-finding]') : null;
      if (!wt || wt.disabled) return;
      if (wt.hasAttribute('data-claim-reset')) {
        state.claimVerifyFilter = 'all';
        renderClaimsView(state.snapshot);
        var cf = byId('claimVerifyFilter');
        if (cf) focusTarget(cf);
        return;
      }
      if (wt.hasAttribute('data-wb-goto-decision')) { jumpToWbDecision(wt.getAttribute('data-wb-goto-decision')); return; }
      if (wt.hasAttribute('data-wb-jump-finding')) { jumpToWbFinding(wt.getAttribute('data-wb-jump-finding')); return; }
    });
    document.addEventListener('click', function (ev) {
      var target = ev.target && ev.target.closest ? ev.target.closest('[data-ev-reset],[data-crosslink-back],[data-jump-evidence],[data-jump-claim],[data-copy-citation]') : null;
      if (!target || target.disabled) return;
      if (target.hasAttribute('data-ev-reset')) { resetEvidenceFilters(); return; }
      if (target.hasAttribute('data-crosslink-back')) { goBackCrosslink(); return; }
      if (target.hasAttribute('data-copy-citation')) { copyCitation(target.getAttribute('data-copy-citation'), target); return; }
      if (target.hasAttribute('data-jump-claim')) {
        jumpToClaim(target.getAttribute('data-jump-claim'), originFromTrigger(target, 'claim'));
        return;
      }
      if (target.hasAttribute('data-jump-evidence')) {
        var listAttr = target.getAttribute('data-jump-evidence-list') || '';
        var ids = listAttr ? listAttr.split(',') : [];
        if (ids.length === 0) ids = [target.getAttribute('data-jump-evidence')];
        jumpToEvidence(ids, originFromTrigger(target, 'claim'));
      }
    });
    document.addEventListener('click', function (ev) {
      var opener = ev.target && ev.target.closest ? ev.target.closest('[data-open-wb]') : null;
      if (!opener) return;
      openWorkbench(opener.getAttribute('data-open-wb'), { opener: opener });
    });
    document.addEventListener('keydown', function (ev) {
      var palette = byId('cloudPalette');
      if (ev.key === 'Tab' && (!palette || palette.hidden)) {
        if (isWbOverlayViewport() && state.wbDrawerOpen) { trapFocusIn(byId('workbench'), ev); return; }
        if (isMobileViewport() && state.sidebarOpen) { trapFocusIn(byId('sidebar'), ev); return; }
      }
      if (ev.key !== 'Escape') return;
      if (state.sidebarOpen) {
        setSidebarOpen(false);
      } else if (state.wbDrawerOpen) {
        closeWorkbench();
      }
    });
    var modal = byId('keyModal');
    if (modal) {
      modal.addEventListener('mousedown', function (ev) { if (ev.target === modal) closeKeyModal(); });
    }
    ['btnKeyClose', 'btnKeyCancel'].forEach(function (id) {
      var b = byId(id);
      if (b) b.addEventListener('click', closeKeyModal);
    });
    var keySave = byId('btnKeySave');
    if (keySave) keySave.addEventListener('click', checkKeyStatus);
    var keyInput = byId('keyInput');
    if (keyInput) keyInput.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); checkKeyStatus(); } });
    document.addEventListener('keydown', trapModalKeydown, true);
    var skipMain = document.querySelector('.skip-link');
    if (skipMain) {
      skipMain.addEventListener('click', function (ev) {
        ev.preventDefault();
        var mainEl = byId('main');
        if (!mainEl) return;
        try { mainEl.focus({ preventScroll: true }); } catch (e) { try { mainEl.focus(); } catch (e2) { /* ignore */ } }
        if (mainEl.scrollIntoView) { try { mainEl.scrollIntoView({ block: 'start' }); } catch (e3) { /* ignore */ } }
      });
    }
    ['btnPrivacyTop', 'btnPrivacyEntry', 'btnPrivacyComposer'].forEach(function (id) {
      var b = byId(id);
      if (b) b.addEventListener('click', function () { togglePrivacy(b); });
    });
    var closeP = byId('btnPrivacyClose');
    if (closeP) closeP.addEventListener('click', function () { togglePrivacy(closeP); });
    var runBtn = byId('btnCloudRun');
    if (runBtn) runBtn.addEventListener('click', startRun);
    var gateJumpBtn = byId('btnGateJump');
    if (gateJumpBtn) gateJumpBtn.addEventListener('click', jumpToGateFromTopbar);
    var newBtn = byId('btnNewRun');
    if (newBtn) newBtn.addEventListener('click', returnToEntry);
    var pauseBtn = byId('btnPauseDisplay');
    if (pauseBtn) pauseBtn.addEventListener('click', function () {
      state.displayPaused = !state.displayPaused;
      if (state.displayPaused) {
        setText('pauseNote', '已暂停展示，服务端仍在运行');
      } else {
        rebuildLog();
        if (state.lastEventInfo) {
          setText('latestEvent', lastEventText(state.lastEventInfo));
        }
      }
      renderProgress();
      announce(state.displayPaused ? '已暂停展示，服务端仍在运行' : '已继续展示');
    });
    var reconnectBtn = byId('btnReconnectNow');
    if (reconnectBtn) reconnectBtn.addEventListener('click', reconnectNow);
    var sourcesList = byId('sourcesList');
    if (sourcesList) sourcesList.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.ev-more-btn') : null;
      if (!btn) return;
      var id = btn.getAttribute('aria-controls');
      var abs = id ? document.getElementById(id) : null;
      if (!abs) return;
      var expanded = abs.classList.toggle('expanded');
      btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      btn.textContent = expanded ? '收起摘要' : '展开摘要';
    });
    var decisionForm = byId('decisionForm');
    if (decisionForm) {
      decisionForm.addEventListener('click', onDecisionContainerClick);
      decisionForm.addEventListener('input', handleDecisionInput);
    }
    var main = byId('main');
    if (main) main.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('[data-degrade-action]') : null;
      if (!btn || btn.disabled) return;
      handleDegradeAction(btn.getAttribute('data-degrade-action'), btn);
    });
    var exportBtn = byId('btnCloudExport');
    if (exportBtn) exportBtn.addEventListener('click', onExport);
    var confirmOk = byId('btnExportConfirmOk');
    if (confirmOk) confirmOk.addEventListener('click', confirmExport);
    var previewBtn = byId('btnExportPreview');
    if (previewBtn) previewBtn.addEventListener('click', loadExportPreview);
    var confirmCancel = byId('btnExportConfirmCancel');
    if (confirmCancel) confirmCancel.addEventListener('click', function () { closeExportConfirm(); });
    var confirmClose = byId('btnExportConfirmClose');
    if (confirmClose) confirmClose.addEventListener('click', function () { closeExportConfirm(); });
    var confirmModal = byId('exportConfirmModal');
    if (confirmModal) confirmModal.addEventListener('mousedown', function (ev) { if (ev.target === confirmModal) closeExportConfirm(); });
    var previewClose = byId('btnExportPreviewClose');
    if (previewClose) previewClose.addEventListener('click', closeExportPreview);
    var previewClose2 = byId('btnExportPreviewClose2');
    if (previewClose2) previewClose2.addEventListener('click', closeExportPreview);
    var previewModal = byId('exportPreviewModal');
    if (previewModal) previewModal.addEventListener('mousedown', function (ev) { if (ev.target === previewModal) closeExportPreview(); });
    var openReplay = byId('btnOpenReplay');
    if (openReplay) openReplay.addEventListener('click', function () {
      if (!state.snapshot || !state.snapshot.replay) return;
      state.wbTab = 'artifacts';
      openWorkbench('artifacts', { opener: openReplay });
      var toggle = byId('wbReplayBox') ? byId('wbReplayBox').querySelector('[data-wb-replay-toggle]') : null;
      if (toggle) {
        try { toggle.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
        try { toggle.focus({ preventScroll: true }); } catch (e) { try { toggle.focus(); } catch (e2) { /* ignore */ } }
      }
    });
    document.addEventListener('keydown', function (ev) {
      var pm = byId('exportPreviewModal');
      if (pm && !pm.hidden) {
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeExportPreview(); return; }
        if (ev.key === 'Tab') { ev.stopPropagation(); trapExportModalTab(pm, ev); return; }
      }
      var cm = byId('exportConfirmModal');
      if (cm && !cm.hidden) {
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeExportConfirm(); return; }
        if (ev.key === 'Tab') { ev.stopPropagation(); trapExportModalTab(cm, ev); return; }
      }
    }, true);
    window.addEventListener('resize', function () {
      applyWbWidth();
      syncGateFolds();
      renderQuota();
      renderWorkbench();
    });
    window.addEventListener('online', function () {
      if (state.reconnectAttempt > 0 && !state.terminal) reconnectNow();
    });
    applySessionLoadingUi(true);
    loadSession().then(function () {
      renderShell();
      if (state.view === 'entry' && document.activeElement === document.body) {
        var mainEl = byId('main');
        if (mainEl && typeof mainEl.focus === 'function') {
          try { mainEl.focus({ preventScroll: true }); } catch (e) { try { mainEl.focus(); } catch (e2) { /* ignore */ } }
        }
      }
    });
    initVisibleCopyObserver();
    initWbResizer();
    resetWorkspaceRender();
    renderPrivacy(false);
    setTimeout(function () { initCloudHelp(); initCloudKeyboardShortcuts(); initCloudPalette(); }, 0);
    state.timer = setInterval(tickTimers, 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
