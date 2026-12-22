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
  function actorLabel(a) {
    var s = String(a == null ? '' : a);
    if (!s) return '—';
    if (s === 'human:anonymous') return '你（匿名会话）';
    if (s.indexOf('human:') === 0) return '人工（' + s.slice(6) + '）';
    return s;
  }
  function idOrdinal(id) {
    var m = String(id == null ? '' : id).match(/(\d+)\s*$/);
    return m ? String(parseInt(m[1], 10)) : String(id == null ? '' : id);
  }
  function humanizeVisibleText(a) {
    var s = a === undefined || a === null ? '' : String(a);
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
  function phaseZh(a) {
    if (!a) return '阶段';
    var b = String(a);
    return PHASE_ZH[b] || PHASE_ZH[b.toLowerCase()] || humanizeVisibleText(b);
  }
  function sanitizeVisibleEnums(a) {
    if (!a) return;
    var b = { TEXTAREA: 1, INPUT: 1, SCRIPT: 1, STYLE: 1, OPTION: 1 };
    if (a.nodeType === 1 || a.nodeType === 11) {
      var c = document.createTreeWalker(a, NodeFilter.SHOW_TEXT, null);
      var d = [];
      var e;
      while ((e = c.nextNode())) d.push(e);
      d.forEach(function (n) {
        var p = n.parentElement;
        if (!p || b[p.tagName]) return;
        if (p.closest && p.closest('#exportPreviewText')) return;
        var nv = humanizeVisibleText(n.nodeValue);
        if (nv !== n.nodeValue) n.nodeValue = nv;
      });
      var f = a.querySelectorAll ? a.querySelectorAll('[title],[aria-label],[aria-description],[aria-valuetext]') : [];
      Array.prototype.forEach.call(f, function (el) {
        if (el.closest && el.closest('#exportPreviewText')) return;
        ['title', 'aria-label', 'aria-description', 'aria-valuetext'].forEach(function (g) {
          var v = el.getAttribute(g);
          if (!v) return;
          var nv = humanizeVisibleText(v);
          if (nv !== v) el.setAttribute(g, nv);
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
    wbBackStack: [],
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
    replayTargetIdx: -1,
    modalInertActive: false
  };
  function byId(id) { return document.getElementById(id); }
  function mk(a, b, c) {
    var el = document.createElement(a);
    if (b) el.className = b;
    if (c !== undefined && c !== null) el.textContent = humanizeVisibleText(c);
    return el;
  }
  function clear(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }
  function append(a) {
    for (var i = 1; i < arguments.length; i += 1) {
      var b = arguments[i];
      if (b === null || b === undefined || b === false) continue;
      if (Array.isArray(b)) { append.apply(null, [a].concat(b)); continue; }
      a.appendChild(typeof b === 'string' ? document.createTextNode(humanizeVisibleText(b)) : b);
    }
    return a;
  }
  function setText(id, a) {
    var el = byId(id);
    if (!el) return;
    var v = humanizeVisibleText(a === undefined || a === null ? '' : a);
    el.textContent = v;
    if (id === 'runMeta' || id === 'stageNow' || id === 'latestEvent' || id === 'cloudTitle') {
      if (v) el.title = v; else el.removeAttribute('title');
    }
  }
  function announce(a) { var el = byId('announcer'); if (el) el.textContent = humanizeVisibleText(a); }
  function toast(a) {
    var el = byId('toast');
    if (!el) return;
    el.textContent = a;
    el.classList.add('show');
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }
  function safeHttpUrl(a) {
    if (typeof a !== 'string' || !a.trim()) return null;
    try {
      var u = new URL(a.trim());
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
      return u.toString();
    } catch (e) { return null; }
  }
  function extLink(b, c, d) {
    var e = safeHttpUrl(b);
    if (!e) return null;
    var a = mk('a', null, c || e);
    a.href = e;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (d) a.setAttribute('aria-label', d);
    return a;
  }
  function fmtTime(a) {
    if (!a) return '—';
    var d = new Date(a);
    if (isNaN(d.getTime())) return String(a);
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
  function api(a, b) {
    var c = b || {};
    var d = Object.assign({ 'Accept': 'application/json' }, c.headers || {});
    var f = { method: c.method || 'GET', headers: d, credentials: 'same-origin', cache: 'no-store' };
    if (c.body !== undefined) {
      d['Content-Type'] = 'application/json';
      f.body = JSON.stringify(c.body);
    }
    return fetch(a, f).then(function (res) {
      var g = res.headers.get('x-request-id');
      if (g) state.requestId = g;
      return res.text().then(function (h) {
        var i = null;
        try { i = h ? JSON.parse(h) : null; } catch (e) { i = null; }
        return { ok: res.ok, status: res.status, headers: res.headers, json: i, text: h };
      });
    });
  }
  function renderQuota() {
    var q = state.quota;
    var a = byId('quotaRuns');
    var b = byId('quotaTokens');
    var c = byId('composerQuota');
    var d = byId('tokenProgress');
    var e = byId('tokenProgressFill');
    if (state.sessionLoading) {
      if (a) a.textContent = '额度读取中…';
      if (b) b.textContent = '预算读取中…';
      if (a) a.className = 'quota-strong';
      if (c) { c.textContent = '额度读取中…'; c.title = '正在读取服务端额度与模型预算'; }
      if (d) d.setAttribute('aria-valuetext', '模型预算加载中');
      return;
    }
    if (!q || !q.runs) {
      setText('quotaRuns', '剩余 --/3 次');
      setText('quotaTokens', '模型预算 -- / 20k tokens');
      if (a) a.className = 'quota-strong';
      if (c) c.textContent = '剩余 --/3 次 · 预算 -- / 20k tokens';
      return;
    }
    var f = q.runs.limit;
    var g = q.runs.remaining;
    var h = q.tokens || { limit: 20000, used: 0, remaining: 20000, resetAt: q.runs.resetAt };
    var i = h.limit;
    var j = h.used || 0;
    var k = Math.max(0, i - j);
    if (a) {
      a.textContent = '剩余 ' + g + '/' + f + ' 次';
      a.className = 'quota-strong' + (g <= 0 ? ' quota-danger' : (g <= 1 ? ' quota-warn' : ''));
    }
    if (b) b.textContent = '模型预算 ' + fmtTokens(j) + ' / ' + fmtTokens(i) + ' tokens';
    if (c) {
      c.textContent = '剩余 ' + g + '/' + f + ' 次 · 预算 ' + fmtTokens(j) + ' / ' + fmtTokens(i) + ' tokens';
      c.title = '剩余 ' + g + '/' + f + ' 次 · 模型预算 ' + fmtTokens(j) + ' / ' + fmtTokens(i) + ' tokens';
    }
    var l = i > 0 ? Math.max(0, Math.min(100, Math.round((k / i) * 100))) : 0;
    if (d) {
      d.setAttribute('aria-valuenow', String(l));
      d.setAttribute('aria-valuetext', '剩余 ' + fmtTokens(k) + ' / ' + fmtTokens(i) + ' tokens');
      d.setAttribute('aria-valuemax', '100');
      d.setAttribute('aria-valuemin', '0');
      d.className = 'token-progress' + (g <= 0 || k <= 0 ? ' exhausted' : ((g <= 1 || (i > 0 && k / i <= 0.2)) ? ' low' : ''));
    }
    if (e) e.style.width = l + '%';
    var m = g <= 0 || k <= 0;
    var n = !m && (g <= 1 || (i > 0 && k / i <= 0.2));
    var o = byId('quotaExhaustedNote');
    if (o) {
      if (m) {
        o.hidden = false;
        o.className = 'quota-warning';
        o.textContent = '本次会话额度已用尽：额度将在 ' + fmtTime(q.runs.resetAt) + ' 重置；按钮已禁用，可导出已有证据。';
      } else if (n) {
        o.hidden = false;
        o.className = 'quota-warning warn';
        o.textContent = '剩余次数不足：再运行 1 次后将进入等待。额度将在 ' + fmtTime(q.runs.resetAt) + ' 重置。';
      } else {
        o.hidden = true;
        o.textContent = '';
      }
    }
    var p = byId('btnCloudRun');
    if (p) {
      var r = state.snapshot && ['queued', 'running', 'waiting_human'].indexOf(state.snapshot.run.status) >= 0;
      p.disabled = Boolean(state.busy || state.creatingRun || m || r || !state.keyConfigured);
      if (m) p.setAttribute('aria-describedby', 'quotaExhaustedNote');
      else p.removeAttribute('aria-describedby');
    }
    if (state.view === 'entry') updateEntryButtons();
  }
  function updateEntryButtons() {
    var a = byId('keyStatusChip');
    var b = byId('btnPrimaryAction');
    var c = byId('btnOpenKeyFromStatus');
    var q = state.quota;
    var d = Boolean(q && ((q.runs && q.runs.remaining <= 0) || (q.tokens && q.tokens.remaining <= 0)));
    if (state.sessionLoading) {
      if (a) { a.textContent = '读取中…'; a.className = 'chip'; }
      if (c) c.className = 'link-btn';
      if (b) { b.textContent = '加载中…'; b.disabled = true; b.removeAttribute('aria-describedby'); }
      return;
    }
    if (a) {
      a.textContent = state.keyConfigured ? '已配置 · 服务端会话' : '未配置 Key';
      a.className = 'chip ' + (state.keyConfigured ? 'ok' : 'warn');
    }
    if (c) c.className = state.keyConfigured ? 'link-btn' : 'btn secondary';
    if (b) {
      b.textContent = state.keyConfigured ? '开始云端研究' : '配置模型 Key';
      b.disabled = Boolean(state.keyConfigured && d);
      if (state.keyConfigured && d) b.setAttribute('aria-describedby', 'entryQuotaNote');
      else b.removeAttribute('aria-describedby');
    }
    renderEntryDegrade();
  }
  function applySessionLoadingUi(a) {
    state.sessionLoading = Boolean(a);
    var ev = byId('entryView');
    if (ev) ev.setAttribute('aria-busy', a ? 'true' : 'false');
    if (a) {
      var b = byId('cloudStatus');
      if (b) { b.textContent = '加载中'; b.className = 'chip'; }
      var s = byId('streamStateChip');
      if (s) { s.textContent = '加载中'; s.className = 'chip'; }
      renderQuota();
      updateEntryButtons();
      var ed = byId('entryDegrade');
      if (ed) clear(ed);
    } else {
      updateEntryButtons();
      renderQuota();
      if (typeof renderProgress === 'function') renderProgress();
    }
  }
  function renderPrivacy(a) {
    var panel = byId('privacyDetails');
    if (!panel) return;
    panel.hidden = !a;
    ['btnPrivacyTop', 'btnPrivacyEntry', 'btnPrivacyComposer'].forEach(function (id) {
      var b = byId(id);
      if (b) b.setAttribute('aria-expanded', a ? 'true' : 'false');
    });
  }
  function togglePrivacy(a) {
    var panel = byId('privacyDetails');
    var b = panel.hidden;
    if (b) {
      state.privacyTrigger = a || state.privacyTrigger;
      renderPrivacy(true);
      var c = byId('btnPrivacyClose');
      if (c) c.focus();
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
      var a = Boolean(state.features.llmConfigured);
      state.keyConfigured = a;
      var b = byId('cloudUnavailableBanner');
      if (b) { b.hidden = true; clear(b); }
      applySessionLoadingUi(false);
      updateWorkspaceKeyState();
    }).catch(function () {
      state.keyConfigured = false;
      var a = byId('cloudUnavailableBanner');
      if (a) {
        a.hidden = false;
        clear(a);
        append(a, mk('strong', null, '云端服务暂时不可用'), mk('span', null, ' 当前不显示成功状态；请稍后重试。'));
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
    var a = byId('keyModal');
    if (!a) return [];
    return Array.prototype.slice.call(a.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'))
      .filter(function (el) { return !el.disabled && !el.hidden && el.offsetParent !== null; });
  }
  function openKeyModal(a) {
    state.modalTrigger = a || document.activeElement;
    var b = byId('keyModal');
    var c = byId('keyInput');
    var d = byId('keyError');
    if (d) { d.hidden = true; d.textContent = ''; }
    if (c) { c.value = ''; c.removeAttribute('aria-invalid'); }
    b.hidden = false;
    setAppModalInert(true);
    state.entryKeyError = false;
    setTimeout(function () { if (c) c.focus(); }, 0);
  }
  function closeKeyModal() {
    var a = byId('keyModal');
    var b = byId('keyInput');
    if (b) b.value = '';
    a.hidden = true;
    setAppModalInert(Boolean(state.exportConfirmOpen || state.exportPreviewModalOpen));
    state.entryKeyError = false;
    var c = state.modalTrigger;
    state.modalTrigger = null;
    if (c && typeof c.focus === 'function') c.focus();
  }
  function checkKeyStatus() {
    if (state.keyBusy) return;
    var a = byId('keyInput');
    var b = byId('keyError');
    if (!b) return;
    if (a) a.value = '';
    state.keyBusy = true;
    var c = '服务端尚未配置可用的模型 Key；请由服务端设置后重试。';
    api('/api/session').then(function (res) {
      state.keyBusy = false;
      if (res.ok && res.json && res.json.features && res.json.features.llmConfigured) {
        state.session = res.json;
        state.quota = res.json.quota;
        state.features = res.json.features;
        state.keyConfigured = true;
        state.entryKeyError = false;
        b.hidden = true;
        b.textContent = '';
        if (a) a.removeAttribute('aria-invalid');
        renderQuota();
        closeKeyModal();
        updateEntryButtons();
        toast('已配置 · 服务端会话');
        announce('服务端已配置模型 Key');
      } else {
        state.keyConfigured = false;
        state.entryKeyError = true;
        b.hidden = false;
        b.textContent = c;
        if (a) a.setAttribute('aria-invalid', 'true');
        if (a) a.focus();
        updateEntryButtons();
        announce(c);
      }
    }).catch(function () {
      state.keyBusy = false;
      b.hidden = false;
      b.textContent = c;
      if (a) a.setAttribute('aria-invalid', 'true');
      if (a) a.focus();
    });
  }
  function trapModalKeydown(ev) {
    var a = byId('keyModal');
    if (!a || a.hidden) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closeKeyModal();
      return;
    }
    if (ev.key !== 'Tab') return;
    var b = modalFocusables();
    if (b.length === 0) return;
    var c = b[0];
    var d = b[b.length - 1];
    var e = document.activeElement;
    if (ev.shiftKey) {
      if (e === c || !a.contains(e)) { ev.preventDefault(); d.focus(); }
    } else if (e === d) {
      ev.preventDefault();
      c.focus();
    }
  }
  function buildDegradeCards(a, b) {
    b = b || {};
    var c = [];
    var d = a && a.run ? a.run : null;
    var e = d && Array.isArray(d.degradeReasons) ? d.degradeReasons : [];
    var f = d && Array.isArray(d.gaps) ? d.gaps : [];
    var g = a ? a.llm : null;
    var h = a && Array.isArray(a.llmCalls) ? a.llmCalls : [];
    var j = a && Array.isArray(a.evidenceCards) ? a.evidenceCards : [];
    var k = a && Array.isArray(a.artifacts) ? a.artifacts : [];
    var l = a && Array.isArray(a.session) ? a.session : [];
    var n = k.length > 0 || j.length > 0;
    var o = n || l.length > 0;
    var p = state.lastSeq || 0;
    var q = state.reconnectAttempt || 0;
    var s = Boolean(state.quota && ((state.quota.runs && state.quota.runs.remaining <= 0) || (state.quota.tokens && state.quota.tokens.remaining <= 0)));
    var t = (d && d.error && d.error.code) || (g && g.errorCode) || '';
    var u = h.length > 0 ? h[h.length - 1] : null;
    var v = '';
    if (u && u.errorCode) {
      var m = String(u.errorCode).match(/HTTP[_-]?(\d{3})/);
      if (m) v = m[1];
    }
    if (!v) {
      for (var i = 0; i < f.length; i += 1) {
        var gm = String(f[i].message || '').match(/HTTP\s*(\d{3})/);
        if (gm) { v = gm[1]; break; }
      }
    }
    var w = Boolean(b.quotaExhausted || (s && !(d && ['queued', 'running', 'waiting_human'].indexOf(d.status) >= 0)));
    var x = e.indexOf('NO_LLM_KEY') >= 0 || e.indexOf('LLM_NOT_CONFIGURED') >= 0 || (g && g.status === 'degraded' && (g.reason === 'NO_LLM_KEY' || g.reason === 'LLM_NOT_CONFIGURED')) || /HTTP[_-]?401|HTTP[_-]?403/.test(String(t || (h[0] && h[0].errorCode) || ''));
    var y = (d && d.status === 'failed' && t === 'INSUFFICIENT_EVIDENCE') || e.indexOf('RETRIEVAL_EMPTY') >= 0 || e.indexOf('RETRIEVAL_BUDGET_EXCEEDED') >= 0;
    var z = e.indexOf('LLM_BUDGET_EXCEEDED') >= 0 || e.indexOf('RETRIEVAL_BUDGET_EXCEEDED') >= 0 || w;
    var A = e.indexOf('LLM_ERROR') >= 0 || e.indexOf('LLM_TIMEOUT') >= 0 || e.indexOf('RETRIEVAL_FAILED') >= 0;
    var B = function (i) {
      return {
        errorCode: i || t || '—',
        requestId: state.requestId || state.createRequestId || '—',
        seq: p,
        attempts: q || (u && u.attempts) || 0
      };
    };
    var C = {
      label: '导出已有证据',
      action: 'export-existing',
      disabled: !n,
      description: n ? '' : '暂无可导出的证据'
    };
    var D = {
      label: '重试',
      action: 'retry-run',
      disabled: s || !state.keyConfigured,
      description: s ? '额度已用尽，等待重置后再试' : (!state.keyConfigured ? '需要先配置模型 Key' : '')
    };
    var E = { label: '修改问题/检索词后重试', action: 'edit-question' };
    var F = { label: '查看已有证据', action: 'scroll-evidence', disabled: !o, description: o ? '' : '暂无已有证据' };
    var G = { label: '配置模型 Key', action: 'open-key' };
    if (state.entryKeyError || b.entryKeyError) {
      c.push({
        id: 'degrade-no-key-entry',
        severity: 'danger',
        role: 'alert',
        chip: '未配置 Key',
        title: '未配置模型 Key',
        reason: '云端增强需要可用的模型 Key；未配置时不能启动模型辅助。你可以配置 Key 后重试。',
        retained: '已保留输入/问题；未启动运行，不显示成功。',
        exits: s ? [{ label: '等待重置（' + fmtTime(state.quota && state.quota.runs ? state.quota.runs.resetAt : '') + '）', kind: 'disabled' }, C] : [G, D],
        tech: B('NO_LLM_KEY')
      });
    }
    if (w && !state.entryKeyError) {
      var H = state.quota && state.quota.runs ? state.quota.runs.resetAt : '';
      c.push({
        id: 'degrade-budget-quota',
        severity: 'danger',
        role: 'alert',
        chip: '已停止',
        title: '本次会话额度已用尽',
        reason: '匿名会话的运行次数或模型预算已用尽。已产生的证据与产物仍可查看和导出；你可以在 ' + fmtTime(H) + ' 后重试。',
        retained: n ? '已完成阶段的证据/草稿/审稿/轨迹已保留；未完成阶段不会标为完成。' : '已保留输入/问题；未启动新的运行，不显示成功。',
        exits: [
          { label: '等待重置（' + fmtTime(H) + '）', kind: 'disabled', description: '重置时间以服务端为准' },
          C,
          F
        ],
        tech: B('BUDGET_EXHAUSTED')
      });
    } else if (z) {
      c.push({
        id: 'degrade-budget',
        severity: 'danger',
        role: 'alert',
        chip: '已停止',
        title: '本次会话额度已用尽',
        reason: (d && ['running', 'waiting_human'].indexOf(d.status) >= 0 ? '本次运行已停止：模型预算已用尽。已完成的阶段与产物已保留。' : '匿名会话的运行次数或模型预算已用尽。已产生的证据与产物仍可查看和导出；你可以在 ' + fmtTime(state.quota && state.quota.runs ? state.quota.runs.resetAt : '') + ' 后重试。'),
        retained: o ? '已完成阶段的证据/草稿/审稿/轨迹已保留；未完成阶段标为未运行（预算耗尽）。' : '已保留输入/问题；不自动重试扣费，不显示成功。',
        exits: [
          { label: '等待重置（' + fmtTime(state.quota && state.quota.runs ? state.quota.runs.resetAt : '') + '）', kind: 'disabled' },
          C,
          F
        ],
        tech: B('LLM_BUDGET_EXCEEDED')
      });
    }
    if (x && !state.entryKeyError && !w) {
      var I = /HTTP[_-]?401|HTTP[_-]?403/.test(String(t || (h[0] && h[0].errorCode) || ''));
      c.push({
        id: 'degrade-no-key',
        severity: 'danger',
        role: 'alert',
        chip: '已降级',
        title: I ? '模型 Key 无效或已过期' : '未配置模型 Key',
        reason: '云端增强需要可用的模型 Key；未配置时不能启动模型辅助。你可以配置 Key 后重试。',
        retained: n ? '已保留输入/问题与已产生的证据；模型未参与证据链，不显示成功。' : '已保留输入/问题；确定性证据门控照常运行，不显示成功。',
        exits: [G, C],
        tech: B('NO_LLM_KEY')
      });
    }
    if (y && !w) {
      c.push({
        id: 'degrade-retrieval-empty',
        severity: 'danger',
        role: 'alert',
        chip: '已降级',
        title: '未检索到可核验来源',
        reason: '本次检索没有返回可引用的真实来源。系统不会用模型记忆补造证据；你可以调整问题/检索词后重试，或导出已有内容并明确标注「未解决缺口」。',
        retained: n ? '检索日志、已有证据卡/产物与未解决缺口已保留；模型建议（如有）标为模型建议，非证据；草稿不得标「已确认」。' : '已保留问题/检索词；未编造来源，不显示检索成功。',
        exits: [E, Object.assign({}, D, { label: '重试运行' }), C],
        tech: B(t || 'RETRIEVAL_EMPTY')
      });
    }
    if (A && !y && !w) {
      var J = e.indexOf('LLM_TIMEOUT') >= 0 || state.timedOut;
      var K = J
        ? '上游响应超时（已等待 90 秒）'
        : '上游服务暂时不可用' + (v ? '（HTTP ' + v + '）' : '');
      c.push({
        id: 'degrade-upstream',
        severity: 'danger',
        role: 'alert',
        chip: J ? '未完成' : '已降级',
        title: K,
        reason: '已收到的证据与产物已保留。你可以重试，或导出已有证据。',
        retained: n ? '已收到事件对应的阶段/证据/草稿已保留；未完成阶段保持真实状态（不标为完成）。' : '已保留输入/问题；不把未完成阶段标完成，不自动无限重试。',
        exits: [D, C],
        tech: B(J ? 'LLM_TIMEOUT' : (v ? 'HTTP_' + v : 'UPSTREAM_ERROR'))
      });
    }
    if (state.streamFailed && !A) {
      c.push({
        id: 'degrade-stream-failed',
        severity: 'danger',
        role: 'alert',
        chip: '未完成',
        title: '连接失败：未能恢复流式进度。已收到的证据与产物已保留。',
        reason: '已收到的证据与产物已保留。你可以重试，或导出已有证据。',
        retained: n ? '已收到第 ' + p + ' 条之前的证据与产物已保留；阶段保持最后真实状态。' : '已保留输入/问题；阶段保持最后真实状态，不显示成功。',
        exits: [D, C],
        tech: B('STREAM_RECONNECT_FAILED')
      });
    }
    if (state.timedOut && !A) {
      c.push({
        id: 'degrade-timeout',
        severity: 'danger',
        role: 'alert',
        chip: '未完成',
        title: '上游响应超时（已等待 90 秒）',
        reason: '已收到的证据与产物已保留。你可以重试，或导出已有证据。',
        retained: n ? '已收到第 ' + p + ' 条之前的证据与产物已保留；阶段保持最后真实状态。' : '已保留输入/问题；阶段保持最后真实状态，不显示成功。',
        exits: [D, C],
        tech: B('STAGE_TIMEOUT')
      });
    }
    if (c.length === 0 && d && d.degraded) {
      c.push({
        id: 'degrade-generic',
        severity: 'warn',
        role: 'status',
        chip: '已降级',
        title: '已降级：部分检索来源或证据信息受限',
        reason: (e.map(function (r) { return DEGRADE_LABEL[r] || r; }).join('；') || '本次运行存在降级/缺口；未伪装成功。'),
        retained: n ? '已收到的证据与产物已保留；未解决缺口与降级原因已公开披露。' : '已保留输入/问题；不显示成功。',
        exits: [D, C],
        tech: B('')
      });
    }
    return c;
  }
  function renderDegradeCardsInto(c, d, f) {
    f = f || {};
    if (!c) return;
    var g = document.activeElement;
    var h = g && c.contains(g) && g.closest ? g.closest('[data-degrade-id]') : null;
    var i = h ? h.getAttribute('data-degrade-id') : null;
    clear(c);
    var j = null;
    var k = null;
    var l = state.degradeAnnounced || (state.degradeAnnounced = {});
    var m = '';
    d.forEach(function (e) {
      var o = Boolean(state.snapshot && state.snapshot.run && state.snapshot.run.status === 'waiting_human' && e.id === 'degrade-upstream');
      var q = mk('section', 'degrade-card ' + (e.severity === 'danger' ? 'danger' : ''));
      q.setAttribute('role', e.role || 'alert');
      q.setAttribute('aria-labelledby', e.id + '-title');
      q.setAttribute('data-degrade-id', e.id);
      var r = mk('div', 'dc-head');
      append(r, mk('span', 'badge ' + (e.severity === 'danger' ? 'danger' : 'warn'), e.chip || '已降级'));
      var s = mk('h3', 'dc-title', e.title);
      s.id = e.id + '-title';
      s.tabIndex = -1;
      append(r, s);
      append(q, r);
      append(q, mk('p', 'dc-reason', e.reason));
      append(q, mk('p', 'dc-retained', '已保留内容：' + (e.retained || '—')));
      var u = mk('div', 'dc-exits');
      (e.exits || []).forEach(function (ex) {
        if (ex.kind === 'link') {
          var a = mk('a', 'btn small', ex.label);
          a.href = ex.href;
          a.setAttribute('data-offline-link', '');
          append(u, a);
        } else if (ex.kind === 'disabled') {
          var db = mk('button', 'btn small', ex.label);
          db.type = 'button';
          db.disabled = true;
          if (ex.description) db.title = ex.description;
          append(u, db);
        } else {
          var b = mk('button', 'btn small', ex.label);
          b.type = 'button';
          b.setAttribute('data-degrade-action', ex.action || '');
          b.setAttribute('data-degrade-card', e.id);
          if (ex.disabled) {
            b.disabled = true;
            if (ex.description) {
              var t = 'desc-' + e.id + '-' + (ex.action || 'x');
              b.setAttribute('aria-describedby', t);
              var p = mk('span', 'sr-only', ex.description);
              p.id = t;
              append(q, p);
            }
          }
          append(u, b);
        }
      });
      append(q, u);
      var v = mk('details');
      append(v, mk('summary', null, '技术详情'));
      var t = e.tech || {};
      append(v, mk('div', 'dc-tech', '错误码 ' + (t.errorCode || '—') + ' · requestId ' + (t.requestId || '—') + ' · 最后 seq ' + (t.seq === undefined ? '—' : t.seq) + ' · 重试次数 ' + (t.attempts || 0)));
      append(q, v);
      c.appendChild(q);
      if (i && e.id === i) k = s;
      if (!j && e.role === 'alert' && f.focus !== false && !o) j = s;
      if (!l[e.id]) {
        l[e.id] = true;
        if (!m) {
          if (o) m = e.title + '：已收到的证据与产物已保留；证据与人工闸门不受影响。';
          else {
            var w = (e.exits || []).filter(function (ex) { return ex && ex.label && ex.kind !== 'disabled'; })[0];
            m = e.title + '：' + (w ? w.label : e.reason);
          }
        }
      }
    });
    if (k) {
      try { k.focus(); } catch (e) {}
    } else if (j) {
      var n = f.focusKey || (d[0] && d[0].id) || 'alert';
      if (!state.focusedAlertIds[n]) {
        state.focusedAlertIds[n] = true;
        try { j.focus(); } catch (e) {}
      }
    }
    if (m) announce(m);
  }
  function renderEntryDegrade() {
    var a = byId('entryDegrade');
    if (!a) return;
    clear(a);
    var b = state.quota;
    var c = Boolean(b && ((b.runs && b.runs.remaining <= 0) || (b.tokens && b.tokens.remaining <= 0)));
    var d = buildDegradeCards({ run: null, findings: [], artifacts: [], evidenceCards: [], session: [], llmCalls: [] }, { entryKeyError: state.entryKeyError, quotaExhausted: c });
    renderDegradeCardsInto(a, d, { focus: false });
    if (c) {
      var p = mk('p', 'quota-warning');
      p.id = 'entryQuotaNote';
      p.textContent = '额度将在 ' + fmtTime(b.runs ? b.runs.resetAt : '') + ' 重置。';
      a.appendChild(p);
    }
  }
  function cloudAgentStates() {
    var a = state.steps || [];
    function statusOf(id) { var f = a.filter(function (s) { return s.id === id; })[0]; return f ? (f.status || 'pending') : 'pending'; }
    var runStatus = state.snapshot && state.snapshot.run ? state.snapshot.run.status : (state.streamActive ? 'running' : '');
    var b = state.snapshot && Array.isArray(state.snapshot.findings) ? state.snapshot.findings : [];
    var c = b.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; }).length;
    var d = state.view === 'entry';
    return ROLES.map(function (r) {
      if (d) {
        if (r.key === 'conductor') return { state: 'idle', action: '待命 · 等待开始' };
        if (r.key === 'scout') return { state: 'idle', action: '待命 · 等待证据检索' };
        if (r.key === 'reviewer') return { state: 'idle', action: '待命 · 尚未审稿' };
        return { state: 'idle', action: '待命' };
      }
      if (runStatus === 'failed' && r.key === 'conductor') return { state: 'idle', action: '运行失败 · 等待重新运行' };
      var e = r.stages.map(statusOf);
      if (e.indexOf('running') >= 0) {
        var f = Math.max(1, Math.min(7, a.filter(function (st) { return st.kind !== 'gate' && st.status === 'done'; }).length + 1));
        var g = r.key === 'conductor' ? ('正在编排 · 阶段 ' + f + '/7')
          : (r.key === 'scout' ? '正在真实检索来源'
            : (r.key === 'reviewer' ? '正在检查主张与证据' : '正在处理当前阶段'));
        return { state: 'running', action: g };
      }
      if ((r.key === 'reviewer' || r.key === 'conductor') && statusOf('human_gate') === 'waiting_human') {
        return { state: 'waiting', action: c > 0 ? ('等待人工 · 等待你处理 ' + c + ' 项阻断') : '等待人工 · 等待确认闸门' };
      }
      if (e.indexOf('failed') >= 0 || e.indexOf('timeout') >= 0) return { state: 'idle', action: '运行失败 · 等待重新运行' };
      if (e.every(function (s) { return s === 'done'; })) {
        var h = (r.key === 'conductor' || r.key === 'reviewer') ? '已完成 · 档案已生成' : '已完成';
        return { state: 'done', action: h };
      }
      if (e.indexOf('done') >= 0) return { state: 'running', action: '进行中' };
      if (r.key === 'scout') return { state: 'idle', action: '待命 · 等待证据检索' };
      if (r.key === 'reviewer') return { state: 'idle', action: '待命 · 尚未审稿' };
      if (r.key === 'conductor') return { state: 'idle', action: runStatus ? '待命 · 等待下一阶段' : '待命 · 等待运行' };
      return { state: 'idle', action: '待命' };
    });
  }
  function renderCloudAgents() {
    var a = byId('cloudAgentList');
    if (!a) return;
    var b = cloudAgentStates();
    clear(a);
    ROLES.forEach(function (r, i) {
      var st = b[i];
      var li = mk('li', 'agent-row');
      li.setAttribute('data-role', r.key);
      li.setAttribute('data-status', st.state);
      var c = st.state === 'waiting' ? ' alert' : ((st.state === 'done' && (r.key === 'conductor' || r.key === 'reviewer')) ? ' ok' : '');
      var av = mk('span', 'avatar' + c, r.mono);
      av.setAttribute('aria-hidden', 'true');
      var d = mk('span', 'agent-info');
      var e = mk('span', 'agent-name');
      append(e, r.zh + ' ', mk('em', null, r.en));
      var f = mk('span', 'agent-action');
      append(f, mk('i', 'dot ' + st.state), mk('span', null, st.action));
      append(d, e, f);
      append(li, av, d);
      a.appendChild(li);
    });
  }
  function renderShell() {
    var a = state.view === 'entry';
    var pw = byId('progressWrap');
    if (pw) pw.hidden = a;
    var cc = byId('composerCard');
    if (cc) cc.hidden = a;
    var b = byId('cloudTitle');
    if (b) {
      if (a) b.textContent = 'Study Agent · 云端增强';
      else if (state.lastQuestion && (state.runId || (state.snapshot && state.snapshot.run))) b.textContent = humanizeVisibleText(state.lastQuestion);
      else b.textContent = '云端研究工作区';
      b.title = b.textContent;
    }
    renderCloudAgents();
    if (typeof renderWorkbench === 'function') renderWorkbench();
  }
  function setAppModalInert(on) {
    var a = byId('app');
    if (!a) return;
    if (on) {
      a.setAttribute('inert', '');
      a.setAttribute('aria-hidden', 'true');
      state.modalInertActive = true;
    } else {
      a.removeAttribute('inert');
      a.removeAttribute('aria-hidden');
      state.modalInertActive = false;
    }
  }
  function ensureCloudLazy(cb) {
    if (!window.__cloudLazyReady && !window.__cloudLazyLoads) {
      window.__cloudLazyLoads = 1;
      var b = document.querySelector('script[data-lazy-block="cloud"]');
      if (b) { var s = document.createElement('script'); s.textContent = b.textContent; document.body.appendChild(s); }
    }
    if (cb) cb();
  }
  function cloudFirstInteraction(ev) {
    if (window.__cloudLazyReady) return;
    if (ev && ev.type === 'focusin' && window.__cloudFocusGuard) return;
    ensureCloudLazy();
    if (ev && ev.type === 'keydown' && !ev.__t100Replay && !ev.defaultPrevented) {
      var k = ev.key;
      if (((k === 'k' || k === 'K') && (ev.ctrlKey || ev.metaKey) && !ev.altKey) || k === '?' || k === '/' || k === '[' || k === ']') {
        try {
          var a = new KeyboardEvent('keydown', { key: ev.key, code: ev.code, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, shiftKey: ev.shiftKey, altKey: ev.altKey, bubbles: true, cancelable: true });
          a.__t100Replay = true;
          (ev.target || window).dispatchEvent(a);
        } catch (e) {}
      }
    }
  }
  function bindCloudLazyTriggers() {
    window.addEventListener('pointerdown', cloudFirstInteraction, true);
    window.addEventListener('keydown', cloudFirstInteraction, true);
    window.addEventListener('focusin', cloudFirstInteraction, true);
    window.addEventListener('click', cloudFirstInteraction, true);
    window.addEventListener('input', cloudFirstInteraction, true);
  }
  function scheduleCloudLazy() {
    function load() { ensureCloudLazy(); }
    function schedule() {
      if (window.requestIdleCallback) window.requestIdleCallback(load, { timeout: 300 });
      else setTimeout(load, 60);
    }
    function afterPaint() {
      if (window.requestAnimationFrame) window.requestAnimationFrame(function () { setTimeout(schedule, 150); });
      else setTimeout(schedule, 150);
    }
    if (document.readyState === 'complete') afterPaint();
    else window.addEventListener('load', afterPaint);
  }
/*__CLOUD_LAZY_START__*/
  function isMobileViewport() { return window.matchMedia && window.matchMedia('(max-width:1023px)').matches; }
  function isWbOverlayViewport() { return window.matchMedia && window.matchMedia('(max-width:1199px)').matches; }
  function setDrawerInert(el, a) {
    if (!el) return;
    if (a) {
      el.setAttribute('inert', '');
      el.setAttribute('aria-hidden', 'true');
    } else {
      el.removeAttribute('inert');
      el.removeAttribute('aria-hidden');
    }
  }
  function drawerFocusables(a) {
    if (!a) return [];
    var b = a.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]');
    return Array.prototype.slice.call(b).filter(function (el) {
      if (el.disabled || el.getAttribute('tabindex') === '-1') return false;
      if (el.hidden || (el.closest && el.closest('[hidden], [inert]'))) return false;
      var st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return false;
      return el.getClientRects().length > 0;
    });
  }
  function focusInsideDrawer(a, b) {
    if (!a) return;
    var target = b && !(b.closest && b.closest('[inert]')) ? b : null;
    if (!target) target = drawerFocusables(a)[0] || null;
    if (target) {
      try { target.focus({ preventScroll: true }); } catch (e) { try { target.focus(); } catch (e2) {} }
    }
  }
  function trapFocusIn(a, ev) {
    if (!a) return;
    var b = drawerFocusables(a);
    if (b.length === 0) { ev.preventDefault(); return; }
    var c = b[0];
    var d = b[b.length - 1];
    var f = document.activeElement;
    var g = b.indexOf(f);
    var h;
    if (g === -1) h = ev.shiftKey ? d : c;
    else if (ev.shiftKey) h = g === 0 ? d : b[g - 1];
    else h = g === b.length - 1 ? c : b[g + 1];
    ev.preventDefault();
    try { h.focus({ preventScroll: true }); } catch (e) { try { h.focus(); } catch (e2) {} }
  }
  function isClaimOverlayInteractive() {
    return isWbOverlayViewport() && !isMobileViewport() && state.wbDrawerOpen && state.crosslink && state.crosslink.kind === 'claim';
  }
  var savedWorkbenchTabIndex = typeof WeakMap === 'function' ? new WeakMap() : null;
  function setWorkbenchTabOrder(a) {
    var wb = byId('workbench');
    if (!wb) return;
    var b = wb.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]');
    Array.prototype.forEach.call(b, function (el) {
      if (!savedWorkbenchTabIndex) return;
      if (a) {
        if (savedWorkbenchTabIndex.has(el)) {
          var e = savedWorkbenchTabIndex.get(el);
          savedWorkbenchTabIndex.delete(el);
          if (e === null) el.removeAttribute('tabindex'); else el.setAttribute('tabindex', e);
        }
      } else if (!savedWorkbenchTabIndex.has(el)) {
        savedWorkbenchTabIndex.set(el, el.getAttribute('tabindex'));
        el.setAttribute('tabindex', '-1');
      }
    });
    var c = wb.querySelectorAll('[data-wb-tab]');
    Array.prototype.forEach.call(c, function (e) {
      var on = e.getAttribute('data-wb-tab') === state.wbTab;
      e.setAttribute('aria-selected', on ? 'true' : 'false');
      e.setAttribute('tabindex', (a && on) ? '0' : '-1');
    });
    var d = wb.querySelectorAll('[data-evidence-sub]');
    Array.prototype.forEach.call(d, function (e) {
      var on = e.getAttribute('aria-selected') === 'true';
      e.setAttribute('tabindex', (a && on) ? '0' : '-1');
    });
    var resizer = byId('wbResizer');
    if (resizer) resizer.setAttribute('tabindex', (a && isWbResizable()) ? '0' : '-1');
  }
  function syncDrawerAccessibility() {
    var a = isMobileViewport();
    var b = isWbOverlayViewport();
    var sb = byId('sidebar');
    var wb = byId('workbench');
    var c = byId('center');
    var d = a && state.sidebarOpen;
    var e = b ? state.wbDrawerOpen : state.wbOpen;
    var f = isClaimOverlayInteractive();
    setDrawerInert(sb, (a && !d) || (b && state.wbDrawerOpen));
    setDrawerInert(wb, !e);
    setDrawerInert(c, (a && (state.sidebarOpen || state.wbDrawerOpen)) || (b && state.wbDrawerOpen && !f));
    setWorkbenchTabOrder(e);
  }
  function syncOverlays() {
    var a = isMobileViewport();
    var b = isWbOverlayViewport();
    var sb = byId('sidebar');
    var wb = byId('workbench');
    var c = byId('scrim');
    var d = byId('btnMobileAgents');
    var toggle = byId('btnWbToggle');
    if (!a) { state.sidebarOpen = false; }
    if (!b) { state.wbDrawerOpen = false; }
    var e = isClaimOverlayInteractive();
    var f = b && !a && state.wbDrawerOpen && state.crosslink && (state.crosslink.kind === 'evidence' || state.crosslink.kind === 'claim');
    if (sb) sb.classList.toggle('open', a && state.sidebarOpen);
    if (wb) wb.classList.toggle('open', b && state.wbDrawerOpen);
    if (c) c.classList.toggle('show', (a && state.sidebarOpen) || (b && state.wbDrawerOpen && !e && !f));
    if (d) {
      var g = a && state.sidebarOpen;
      d.setAttribute('aria-expanded', g ? 'true' : 'false');
      d.setAttribute('aria-label', g ? '关闭 Agent 列表与导航' : '打开 Agent 列表与导航');
    }
    if (toggle) {
      var h = b ? state.wbDrawerOpen : state.wbOpen;
      toggle.setAttribute('aria-expanded', h ? 'true' : 'false');
      toggle.classList.toggle('active', h);
    }
    syncDrawerAccessibility();
  }
  function setSidebarOpen(a, b) {
    var c = isMobileViewport();
    var d = Boolean(a) && c;
    var f = state.sidebarOpen;
    state.sidebarOpen = d;
    if (d) state.wbDrawerOpen = false;
    syncOverlays();
    if (d && !f) {
      focusInsideDrawer(byId('sidebar'), byId('btnSideClose'));
      announce('已打开导航');
    } else if (!d && f) {
      if (!b || b.restoreFocus !== false) {
        var g = byId('btnMobileAgents');
        if (g) { try { g.focus({ preventScroll: true }); } catch (e) { try { g.focus(); } catch (e2) {} } }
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
    var a = state.snapshot && Array.isArray(state.snapshot.findings) ? state.snapshot.findings.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; }).length : 0;
    setText('wbGateCount', String(a));
    syncEvidenceSubtabs(state.snapshot);
    var b = byId('traceEmptyHint');
    if (b) b.hidden = tr > 0;
    var c = byId('artifactsEmptyHint');
    var d = byId('exportFiles');
    if (c) c.hidden = Boolean(d && d.children.length > 0);
  }
  function renderWorkbench() {
    var a = isWbOverlayViewport();
    var b = byId('app');
    var wb = byId('workbench');
    if (!b || !wb) return;
    if (!a) state.wbDrawerOpen = false;
    b.classList.toggle('wb-open', !a && state.wbOpen);
    wb.classList.toggle('open', a && state.wbDrawerOpen);
    var c = a ? state.wbDrawerOpen : state.wbOpen;
    var toggle = byId('btnWbToggle');
    if (toggle) {
      toggle.setAttribute('aria-expanded', c ? 'true' : 'false');
      toggle.classList.toggle('active', c);
    }
    var d = state.snapshot && Array.isArray(state.snapshot.findings) ? state.snapshot.findings : [];
    var runStatus = state.snapshot && state.snapshot.run ? state.snapshot.run.status : '';
    var e = runStatus === 'waiting_human'
      ? d.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; }).length
      : 0;
    var g = byId('wbBadge');
    if (g) {
      g.hidden = e <= 0;
      g.textContent = e > 0 ? String(e) : '';
    }
    if (toggle) {
      if (e > 0) toggle.setAttribute('aria-label', '工作台，' + e + ' 项待处理');
      else toggle.removeAttribute('aria-label');
    }
    var h = byId('wbSub');
    if (h) h.textContent = runStatus === 'waiting_human' ? '审稿阻断待处理' : (runStatus === 'done' ? '档案已生成' : '产物与依据');
    var i = document.querySelectorAll('[data-wb-tab]');
    Array.prototype.forEach.call(i, function (f) {
      var on = f.getAttribute('data-wb-tab') === state.wbTab;
      f.setAttribute('aria-selected', on ? 'true' : 'false');
      f.setAttribute('tabindex', (c && on) ? '0' : '-1');
    });
    var j = document.querySelectorAll('[data-wb-pane]');
    Array.prototype.forEach.call(j, function (f) {
      f.hidden = f.getAttribute('data-wb-pane') !== state.wbTab;
    });
    var panel = byId('wbPanel');
    if (panel) panel.setAttribute('aria-labelledby', 'wbTab' + state.wbTab.charAt(0).toUpperCase() + state.wbTab.slice(1));
    syncWorkbenchPanels(state.snapshot);
    updateWbCounts();
    syncOverlays();
  }
  function openWorkbench(a, b) {
    b = b || {};
    if (a) state.wbTab = a;
    var c = isWbOverlayViewport();
    var d = c ? state.wbDrawerOpen : state.wbOpen;
    if (!b.keepReturnFocus) {
      var e = b.opener || null;
      if (!e) {
        var ae = document.activeElement;
        if (ae && ae !== document.body && ae !== document.documentElement && !(ae.closest && ae.closest('#workbench'))) e = ae;
      }
      if (!e) e = byId('btnWbToggle');
      state.wbReturnFocus = e;
    }
    if (c) {
      state.wbDrawerOpen = true;
      state.sidebarOpen = false;
    } else {
      state.wbOpen = true;
    }
    renderWorkbench();
    if (c && !d) {
      if (!b.skipDrawerFocus) focusInsideDrawer(byId('workbench'), byId('btnWbClose'));
      announce('已打开工作台');
    }
  }
  function closeWorkbench(a) {
    a = a || {};
    var b = isWbOverlayViewport();
    var c = b ? state.wbDrawerOpen : state.wbOpen;
    if (state.crosslink && state.crosslink.kind === 'evidence') {
      state.crosslink = null;
      setBackBar(null);
      clearCrosslinkHighlight();
    } else if (state.crosslink && (state.crosslink.kind === 'claim' || state.crosslink.kind === 'finding' || state.crosslink.kind === 'decision')) {
      setBackBar(null);
    }
    if (b) state.wbDrawerOpen = false;
    else state.wbOpen = false;
    if (b) state.sidebarOpen = false;
    state.wbBackStack = [];
    state.replayTargetIdx = -1;
    renderWorkbench();
    if (c && a.restoreFocus !== false) {
      var target = state.wbReturnFocus;
      var d = false;
      if (target && document.contains(target) && !(target.closest && target.closest('[inert]'))) {
        var f = window.getComputedStyle(target);
        var g = !target.hidden && f.display !== 'none' && f.visibility !== 'hidden' && target.getClientRects().length > 0;
        if (g) {
          try { target.focus({ preventScroll: true }); d = document.activeElement === target; } catch (e) {}
        }
      }
      if (!d) {
        var toggle = byId('btnWbToggle');
        if (toggle) { try { toggle.focus({ preventScroll: true }); } catch (e) { try { toggle.focus(); } catch (e2) {} } }
      }
    }
    state.wbReturnFocus = null;
    if (b && c) announce('已收起工作台');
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
    var a = isWbResizable();
    var b = a ? effectiveWbMax() : WB_WIDTH_MAX;
    if (a && state.wbWidth > b) state.wbWidth = b;
    var c = byId('app');
    if (c) c.style.setProperty('--wb-width', state.wbWidth + 'px');
    var resizer = byId('wbResizer');
    if (resizer) {
      resizer.setAttribute('aria-valuemin', String(WB_WIDTH_MIN));
      resizer.setAttribute('aria-valuemax', String(b));
      resizer.setAttribute('aria-valuenow', String(state.wbWidth));
      resizer.setAttribute('aria-valuetext', state.wbWidth + ' 像素');
      var d = isWbOverlayViewport() ? state.wbDrawerOpen : state.wbOpen;
      resizer.setAttribute('tabindex', (a && d) ? '0' : '-1');
    }
  }
  function setWbWidth(w) {
    var a = clampWbWidth(w);
    if (a === state.wbWidth) { applyWbWidth(); return; }
    state.wbWidth = a;
    applyWbWidth();
  }
  function resetWbWidth() { setWbWidth(WB_WIDTH_DEFAULT); }
  function initWbResizer() {
    var resizer = byId('wbResizer');
    if (!resizer) return;
    var a = null;
    resizer.addEventListener('pointerdown', function (e) {
      if (!isWbResizable()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      a = { pointerId: e.pointerId, startX: e.clientX, startWidth: state.wbWidth };
      try { resizer.setPointerCapture(e.pointerId); } catch (e2) {}
      resizer.classList.add('dragging');
      document.body.classList.add('wb-resizing');
      var b = byId('app');
      if (b) b.classList.add('resizing');
    });
    resizer.addEventListener('pointermove', function (e) {
      if (!a || e.pointerId !== a.pointerId) return;
      var b = clampWbWidth(a.startWidth - (e.clientX - a.startX));
      if (b !== state.wbWidth) { state.wbWidth = b; applyWbWidth(); }
    });
    function endDrag(e) {
      if (!a) return;
      if (e && e.pointerId !== undefined && e.pointerId !== a.pointerId) return;
      try { resizer.releasePointerCapture(a.pointerId); } catch (e2) {}
      a = null;
      resizer.classList.remove('dragging');
      document.body.classList.remove('wb-resizing');
      var b = byId('app');
      if (b) b.classList.remove('resizing');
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
      var b = e.shiftKey ? WB_KEY_SHIFT_STEP : WB_KEY_STEP;
      var c = null;
      if (e.key === 'ArrowLeft') c = state.wbWidth - b;
      else if (e.key === 'ArrowRight') c = state.wbWidth + b;
      else if (e.key === 'Home') c = WB_WIDTH_MIN;
      else if (e.key === 'End') c = effectiveWbMax();
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') c = WB_WIDTH_DEFAULT;
      else return;
      e.preventDefault();
      setWbWidth(c);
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
    var a = byId('cloudQuestion');
    if (a) a.value = '';
    var b = byId('cloudContext');
    if (b) b.value = '';
    resetWorkspaceRender();
    setSidebarOpen(false, { restoreFocus: false });
    updateEntryButtons();
    renderQuota();
    var c = byId('btnPrimaryAction');
    if (c) c.focus();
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
    var a = byId('reconnectBanner');
    a.hidden = true;
    var b = byId('waitNotice');
    b.hidden = true;
    b.textContent = '';
    byId('btnCloudExport').disabled = true;
    renderSteps();
    renderPrivacy(false);
    renderShell();
  }
  function renderSteps() {
    var a = byId('stepList');
    if (!a) return;
    clear(a);
    var b = state.steps && state.steps.length > 0 ? state.steps : initialSteps();
    var c = -1;
    b.forEach(function (s, i) { if ((s.status === 'failed' || s.status === 'timeout') && c === -1) c = i; });
    var d = null;
    b.forEach(function (s) {
      if (s.status === 'running') d = s.id;
      else if (s.status === 'waiting_human' && s.kind === 'gate') d = s.id;
    });
    var e = b.filter(function (s) { return s.status === 'done' && s.kind !== 'gate'; }).length;
    var f = 0;
    b.forEach(function (s, g) {
      var h = STAGES.filter(function (x) { return x.id === s.id; })[0] || { name: phaseZh(s.id) };
      var i = s.status || 'pending';
      if (c >= 0 && g > c && (i === 'pending' || i === 'ready' || i === 'running' || i === 'waiting_human')) { i = 'skipped'; s._renderStatus = i; }
      var j = s.kind === 'gate';
      if (!j) f += 1;
      var li = mk('li', 'step ' + i);
      li.setAttribute('data-step-id', s.id);
      var k = j ? '人工闸门' : phaseZh(s.phase || s.id);
      var l = i === 'skipped' ? '未运行' : (i === 'waiting_human' ? '等待人工' : (STEP_STATUS_LABEL[i] || i));
      var m = j
        ? ('人工闸门，' + l)
        : ('阶段 ' + f + '/7：' + h.name + '，' + l);
      li.setAttribute('aria-label', m);
      if (d === s.id) li.setAttribute('aria-current', 'step');
      append(li, mk('span', 's-id', j ? '闸门' : (f < 10 ? '0' + f : String(f))));
      append(li, mk('span', 's-label', j ? '人工闸门' : h.name));
      append(li, mk('span', 's-status', l));
      a.appendChild(li);
    });
    state.doneStageCount = e;
  }
  function applySessionEventToSteps(ev) {
    if (!ev || !ev.stepId) return;
    var a = false;
    state.steps.forEach(function (s) {
      if (s.id !== ev.stepId) return;
      a = true;
      if (ev.type === 'step_started') s.status = 'running';
      else if (ev.type === 'step_finished') s.status = 'done';
      else if (ev.type === 'step_failed') s.status = 'failed';
      else if (ev.type === 'gate_waiting') s.status = 'waiting_human';
    });
    if (!a && ev.type === 'gate_waiting') {
      state.steps.forEach(function (s) { if (s.id === 'human_gate') s.status = 'waiting_human'; });
    }
    if (ev.type === 'run_finished' && ev.payload && ev.payload.status === 'failed') {
      state.steps.forEach(function (s) { if (s.status === 'running') s.status = 'failed'; });
    }
  }
  function normalizeStepsForRun(a) {
    if (!a || !Array.isArray(state.steps) || state.steps.length === 0) return;
    if (a.status !== 'failed') return;
    var b = state.steps;
    var c = -1;
    b.forEach(function (s, i) { if (c < 0 && (s.status === 'failed' || s.status === 'timeout')) c = i; });
    if (c < 0) {
      for (var i = 0; i < b.length; i += 1) {
        if (b[i].status === 'running' || b[i].status === 'waiting_human') { c = i; break; }
      }
    }
    if (c < 0 && a.phase) {
      for (var j = 0; j < b.length; j += 1) {
        if (b[j].status !== 'done' && (b[j].phase === a.phase || b[j].id === String(a.phase).toLowerCase())) { c = j; break; }
      }
    }
    if (c < 0) {
      for (var k = 0; k < b.length; k += 1) {
        if (b[k].status !== 'done' && b[k].kind !== 'gate') { c = k; break; }
      }
    }
    if (c >= 0) {
      if (b[c].status !== 'timeout') b[c].status = 'failed';
      for (var m = c + 1; m < b.length; m += 1) {
        if (['pending', 'ready', 'running', 'waiting_human'].indexOf(b[m].status) >= 0) b[m].status = 'skipped';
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
    var a = state.snapshot && Array.isArray(state.snapshot.findings) ? state.snapshot.findings : [];
    return a.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; }).length;
  }
  function syncGateJumpUi() {
    var a = byId('btnGateJump');
    var b = document.querySelector ? document.querySelector('.topbar') : null;
    var c = byId('app');
    var d = state.view === 'workspace' && !!(state.snapshot && state.snapshot.run && state.snapshot.run.status === 'waiting_human');
    if (b) {
      if (d) b.classList.add('has-gate-jump');
      else b.classList.remove('has-gate-jump');
    }
    if (c) {
      if (d) c.classList.add('has-gate-jump');
      else c.classList.remove('has-gate-jump');
    }
    if (!a) return;
    if (!d) { a.hidden = true; return; }
    var n = openBlockerCount();
    a.hidden = false;
    a.textContent = '待处理 ' + n + ' 项 · 去处理';
    a.setAttribute('aria-label', '处理人工闸门：待处理 ' + n + ' 项');
  }
  function syncGatePlacement(a) {
    var ws = byId('workspaceView');
    var b = byId('gateSection');
    if (!ws || !b) return;
    if (a) {
      if (ws.firstElementChild !== b) ws.insertBefore(b, ws.firstElementChild);
    } else if (ws.firstElementChild === b) {
      var c = byId('exportSection');
      if (c && c.parentNode === ws) ws.insertBefore(b, c);
      else ws.appendChild(b);
    }
  }
  function jumpToGateFromTopbar() {
    var a = byId('gateSection');
    if (!a) return;
    var b = a.querySelector('#decisionForm [data-decision-for]');
    var target = null;
    if (b) {
      target = b.querySelector('[data-gate-action="accept"]:not(:disabled)') ||
        b.querySelector('[data-gate-action]:not(:disabled)') ||
        b.querySelector('textarea:not(:disabled)') ||
        b.querySelector('[data-decision-confirm]:not(:disabled)');
    }
    if (!target) {
      target = a.querySelector('#decisionForm [data-gate-action]:not(:disabled)') || byId('gateSummary') || byId('gateTitle') || a;
      if (target && !target.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) target.setAttribute('tabindex', '-1');
    }
    try { a.scrollIntoView({ block: 'start', behavior: 'auto' }); } catch (e) { try { a.scrollIntoView(); } catch (e2) {} }
    if (target) {
      try { target.focus({ preventScroll: true }); } catch (e) { try { target.focus(); } catch (e2) {} }
      try {
        var r = target.getBoundingClientRect();
        if (r.top < 8 || r.bottom > window.innerHeight - 8) target.scrollIntoView({ block: 'center' });
      } catch (e3) {}
    }
  }
  function currentFailReason() {
    var a = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    var b = (a && a.error && a.error.code) || '';
    var c = a && Array.isArray(a.degradeReasons) ? a.degradeReasons : [];
    if (state.streamFailed) return '连接失败，未能恢复进度';
    if (state.timedOut) return '上游响应超时';
    if (b === 'INSUFFICIENT_EVIDENCE' || c.indexOf('RETRIEVAL_EMPTY') >= 0 || c.indexOf('RETRIEVAL_BUDGET_EXCEEDED') >= 0) return '未检索到可核验来源';
    if (c.indexOf('RETRIEVAL_FAILED') >= 0) return '检索来源暂时不可用';
    if (c.indexOf('LLM_TIMEOUT') >= 0) return '模型调用超时';
    if (c.indexOf('LLM_ERROR') >= 0) return '上游服务暂时不可用';
    if (c.indexOf('LLM_BUDGET_EXCEEDED') >= 0) return '模型每日预算已耗尽';
    return '运行失败';
  }
  function currentDegradeReason() {
    var a = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    var b = a && Array.isArray(a.degradeReasons) ? a.degradeReasons : [];
    if (b.length > 0) return DEGRADE_SHORT[b[0]] || humanizeVisibleText(b[0]);
    if (state.streamFailed) return '事件流连接中断';
    if (state.timedOut) return '上游响应超时';
    return '部分步骤已降级处理';
  }
  function stateCopyFor(a) {
    var b = STATE_COPY[a] || STATE_COPY.idle;
    var c = { label: b.label, cls: b.cls, title: b.title, desc: b.desc, next: b.next };
    if (a === 'waiting_human') {
      var n = openBlockerCount();
      c.title = '人工闸门';
      c.desc = n > 0 ? ('Reviewer 拦下 ' + n + ' 项阻断项；逐项选择「接受修改 / 手动改写 / 写理由覆盖」后才能定稿。') : '审稿已完成，等待你在人工闸门确认。';
      c.next = n > 0 ? ('请处理人工闸门中的 ' + n + ' 项阻断') : '请确认人工闸门中的审稿发现';
    } else if (a === 'failed') {
      var fr = currentFailReason();
      c.title = '运行失败';
      c.desc = '本次运行未生成可定稿档案；原因：' + fr + '。下一步：按原因卡提示重试，或修改研究问题/检索词后重新运行。';
      c.next = '运行失败：' + fr + '；可调整后重试';
    } else if (a === 'degraded') {
      var dr = currentDegradeReason();
      c.next = '已降级：' + dr + '；不会显示为成功';
    }
    return c;
  }
  function currentStageInfo() {
    var a = state.steps || [];
    var b = a.filter(function (s) { return s.status === 'running'; })[0];
    if (b) {
      var c = 0;
      a.forEach(function (s, i) {
        var target = a.indexOf(b);
        if (i <= target && s.kind !== 'gate') c += 1;
      });
      c = Math.max(1, Math.min(7, c));
      var d = STAGES.filter(function (x) { return x.id === b.id; })[0] || { name: phaseZh(b.id) };
      return { text: '阶段 ' + c + '/7 · ' + d.name + ' · 运行中', phase: d.name, stageIndex: c };
    }
    var e = a.filter(function (s) { return s.id === 'human_gate' && s.status === 'waiting_human'; })[0];
    if (e) return { text: '阶段 6/7 · 审稿 · 等待人工', phase: '审稿（6/7）· 人工闸门', stageIndex: 6 };
    var f = a.filter(function (s) { return s.status === 'done' && s.kind !== 'gate'; }).length;
    if (f >= 7) return { text: '阶段 7/7 · 定稿与导出 · 已完成', phase: '定稿与导出（7/7）', stageIndex: 7 };
    if (f > 0) {
      var g = a.filter(function (s) { return s.kind !== 'gate' && s.status !== 'done' && s.status !== 'failed' && s.status !== 'skipped'; })[0];
      var h = g ? (STAGES.filter(function (x) { return x.id === g.id; })[0] || { name: phaseZh(g.id) }) : { name: '定稿与导出' };
      var j = Math.min(7, f + 1);
      return { text: '阶段 ' + j + '/7 · ' + h.name + ' · 待运行', phase: h.name + '（' + j + '/7）', stageIndex: j };
    }
    return { text: '阶段 0/7 · 待运行', phase: '', stageIndex: 0 };
  }
  function statusKeyFromLegacy(a) {
    if (STATE_COPY[a]) return a;
    if (a === '已完成' || a === '已完成 · 档案已生成') return 'done';
    if (a === '失败' || a === '已超时' || a === '运行失败') return 'failed';
    if (a === '已降级') return 'degraded';
    if (a === '重连中' || a === '连接中…' || a === '连接中') return 'connecting';
    if (a === '等待人工' || a === '等待人工决定' || a === '等待人工闸门') return 'waiting_human';
    if (a === '已连接 · 流式' || a === '运行中') return 'running';
    if (a === '加载中') return 'loading';
    return 'idle';
  }
  function currentRunStateKey() {
    if (state.sessionLoading) return 'loading';
    if (state.creatingRun) return 'connecting';
    var a = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    var st = a ? a.status : '';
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
  function updateRunButtonLabel(a) {
    var b = byId('btnCloudRun');
    if (!b) return;
    var c = b.querySelector('span');
    var d = '运行';
    var e = false;
    var f = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    if (a === 'loading') { d = '加载中…'; e = true; }
    else if (a === 'connecting' && state.creatingRun) { d = '创建中…'; e = true; }
    else if (a === 'waiting_human') { d = '等待人工处理'; e = true; }
    else if (a === 'running') { d = '运行中…'; e = true; }
    else if (a === 'done') { d = '重新运行'; e = false; }
    else if (a === 'failed' || a === 'degraded') { d = '重试运行'; e = false; }
    else if (f && ['queued', 'running', 'waiting_human'].indexOf(f.status) >= 0) { e = true; }
    if (c) c.textContent = d;
    if (e) b.disabled = true;
    else renderQuota();
  }
  function updateConnStatus(a) {
    var b = statusKeyFromLegacy(a);
    var c = stateCopyFor(b);
    var d = 'chip' + (c.cls ? ' ' + c.cls : '');
    var e = byId('cloudStatus');
    var f = c.label;
    if (b === 'waiting_human') {
      var nb = openBlockerCount();
      f = nb > 0 ? ('等待人工 · ' + nb + ' 项待处理') : '等待人工';
    }
    if (e) { e.textContent = f; e.className = d; }
    var g = byId('streamStateChip');
    if (g) { g.textContent = c.label; g.className = d; }
    setText('composerHint', c.next);
    var h = (b === 'loading' || b === 'connecting' || b === 'running') ? 'true' : 'false';
    ['progressWrap', 'progressSection', 'streamLog'].forEach(function (id) {
      var el = byId(id);
      if (el) el.setAttribute('aria-busy', h);
    });
    var ws = byId('workspaceView');
    if (ws) ws.setAttribute('aria-busy', (state.creatingRun || b === 'loading') ? 'true' : 'false');
    updateRunButtonLabel(b);
    syncGateJumpUi();
    return c;
  }
  function renderProgress() {
    var a = currentRunStateKey();
    var b = updateConnStatus(a);
    renderSteps();
    var c = currentStageInfo();
    var d = '阶段：—';
    if (a === 'loading') c = { text: '正在加载…', phase: '' };
    else if (a === 'connecting') c = { text: '正在创建运行…', phase: '' };
    else if (a === 'failed') c = { text: '运行失败：' + currentFailReason(), phase: '运行失败' };
    else if (a === 'degraded') c = { text: '已降级：' + currentDegradeReason(), phase: '已降级' };
    else if (a === 'done') c = { text: '阶段 7/7 · 定稿与导出 · 已完成', phase: '定稿与导出（7/7）' };
    else if (a === 'waiting_human') c = { text: '阶段 6/7 · 审稿 · 等待人工', phase: '审稿（6/7）· 人工闸门' };
    else if (a === 'idle') c = { text: '阶段 0/7 · 待运行', phase: '' };
    if (a === 'loading') d = '加载中';
    else if (a === 'connecting') d = '连接中…';
    else if (a === 'failed') d = '运行失败';
    else if (a === 'degraded') d = '已降级';
    else if (a === 'idle') d = '阶段：—';
    else if (a === 'running') d = '阶段：' + (c.phase || phaseZh('frame')) + (c.stageIndex ? '（' + c.stageIndex + '/7）' : '');
    else d = '阶段：' + (c.phase || '');
    setText('phaseChip', d);
    if (a === 'failed' || a === 'degraded') {
      setText('latestEvent', a === 'failed' ? ('运行失败：' + currentFailReason()) : ('已降级：' + currentDegradeReason()));
    } else if (a === 'loading') {
      setText('latestEvent', '正在准备云端会话… 下一步：加载完成后即可开始研究。');
    } else if (a === 'connecting') {
      setText('latestEvent', '连接中…');
    } else if (a === 'idle') {
      setText('latestEvent', '待运行 · 尚未开始本次研究。下一步：输入研究问题后点击「运行」。');
    } else if (state.lastEventInfo) {
      setText('latestEvent', lastEventText(state.lastEventInfo));
    } else if (state.snapshot && state.snapshot.run) {
      setText('latestEvent', c.text || (b.title + ' · ' + b.desc));
    } else {
      setText('latestEvent', b.title + ' · ' + b.desc);
    }
    var e = byId('waitNotice');
    if (state.timedOut) {
      e.hidden = false;
      e.className = 'wait-notice danger';
      e.textContent = '上游响应超时（已等待 90 秒）。已收到的证据与产物已保留。';
    } else if (state.waitNotice) {
      e.hidden = false;
      e.className = 'wait-notice';
      e.textContent = state.waitNotice;
    } else {
      e.hidden = true;
      e.textContent = '';
    }
    var f = byId('btnPauseDisplay');
    if (f) {
      f.textContent = state.displayPaused ? '继续展示' : '暂停展示';
      f.setAttribute('aria-pressed', state.displayPaused ? 'true' : 'false');
    }
    setText('pauseNote', state.displayPaused ? '已暂停展示，服务端仍在运行' : '仅暂停前端滚动与播报，不停止服务端');
    setText('stageNow', c.text || '');
    var g = byId('wbSub');
    if (g) {
      if (a === 'waiting_human') g.textContent = '审稿阻断待处理';
      else if (a === 'done') g.textContent = '档案已生成';
      else if (a === 'failed') g.textContent = '运行失败';
      else if (a === 'degraded') g.textContent = '已降级 · 产物与依据';
      else g.textContent = '产物与依据';
    }
    if (state.view === 'workspace') renderQuota();
    renderShell();
  }
  function renderLogLine(a, b) {
    var c = byId('streamLog');
    if (!c) return;
    var d = mk('span', 'line' + (a.kind ? ' ' + a.kind : ''), a.text);
    if (a.seq !== undefined && a.seq !== null && Number(a.seq) >= 0) d.setAttribute('data-seq', String(a.seq));
    c.appendChild(d);
    while (c.children.length > 400) c.removeChild(c.firstChild);
    if (b !== false) c.scrollTop = c.scrollHeight;
  }
  function rebuildLog() {
    var a = byId('streamLog');
    if (!a) return;
    clear(a);
    state.eventLog.forEach(function (b) { renderLogLine(b, false); });
    a.scrollTop = a.scrollHeight;
  }
  function pushEventLog(a, b, c) {
    state.eventLog.push({ seq: a, text: b, kind: c || '' });
    if (state.eventLog.length > 400) state.eventLog.shift();
    if (!state.displayPaused) renderLogLine(state.eventLog[state.eventLog.length - 1], true);
    updateWbCounts();
  }
  function safeDomId(a) { return String(a == null ? '' : a).replace(/[^a-zA-Z0-9_-]/g, '-'); }
  function normCitationText(a) { return String(a == null ? '' : a).replace(/\s+/g, ' ').trim(); }
  function trimTerminalPunct(a) { return normCitationText(a).replace(/[.。]\s*$/, ''); }
  function formatEvidenceCitation(a) {
    a = a || {};
    var b = trimTerminalPunct(a.authors);
    var c = normCitationText(a.year);
    var d = trimTerminalPunct(a.title) || '未提供标题';
    var e = trimTerminalPunct(a.venue);
    var f = normCitationText(a.doi);
    var g = safeHttpUrl(a.url) || '';
    var h = [b, c ? '(' + c + ')' : ''].filter(Boolean).join(' ');
    var i = [d, e, f ? 'DOI: ' + f : '', g ? 'URL: ' + g : ''].filter(Boolean).join('. ');
    return (h ? h + '. ' : '') + i + '.';
  }
  function matchEvidence(a, b) {
    b = b || {};
    var c = b.category || 'all';
    var d = b.relevance || 'all';
    if (c !== 'all' && a.category !== c) return false;
    if (d !== 'all' && a.relevance !== d) return false;
    var q = String(b.q || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!q) return true;
    // AC-19：DOI 值参与搜索。
    var e = [a.title, a.authors, a.year, a.venue, a.doi ? ['DOI:', a.doi].join(' ') : '', a.url, a.abstract || a.quote, a.limitations];
    for (var i = 0; i < e.length; i += 1) {
      if (String(e[i] == null ? '' : e[i]).toLowerCase().indexOf(q) >= 0) return true;
    }
    return false;
  }
  function snapshotEvidenceCards() { return state.snapshot && Array.isArray(state.snapshot.evidenceCards) ? state.snapshot.evidenceCards : []; }
  function snapshotClaims() { return state.snapshot && Array.isArray(state.snapshot.claims) ? state.snapshot.claims : []; }
  function evidenceById(a) {
    var b = snapshotEvidenceCards();
    for (var i = 0; i < b.length; i += 1) if (String(b[i].id) === String(a)) return b[i];
    return null;
  }
  function claimById(a) {
    var b = snapshotClaims();
    for (var i = 0; i < b.length; i += 1) if (String(b[i].id) === String(a)) return b[i];
    return null;
  }
  function existingEvidenceIds(a) {
    var b = Array.isArray(a && a.evidenceIds) ? a.evidenceIds : [];
    return b.filter(function (id) { return Boolean(evidenceById(id)); });
  }
  function evidenceClaims(a) {
    return snapshotClaims().filter(function (b) {
      return Array.isArray(b.evidenceIds) && b.evidenceIds.indexOf(a) >= 0;
    });
  }
  var VERIFY_ORDER = ['all', 'supported', 'weak', 'needs_evidence', 'unsupported', 'contradicted', 'not_checked'];
  var VERIFY_FILTER_LABEL = { all: '全部', supported: '已确认', weak: '证据较弱', needs_evidence: '需补证据', unsupported: '不支持', contradicted: '矛盾', not_checked: '未核验' };
  function mkBtn(a, c, d) {
    var b = mk('button', 'btn sm' + (c ? ' ' + c : ''), a);
    b.type = 'button';
    if (d) Object.keys(d).forEach(function (k) { b.setAttribute(k, d[k]); });
    return b;
  }
  function claimVerifyKey(a) {
    var v = a && a.verification;
    return Object.prototype.hasOwnProperty.call(VERIFY_LABEL, v) ? v : 'not_checked';
  }
  function syncEvidenceSubtabs(a) {
    var c = a && Array.isArray(a.claims) ? a.claims : [];
    var d = a && Array.isArray(a.evidenceCards) ? a.evidenceCards : [];
    if (state.evidenceView === 'claims' && c.length === 0) state.evidenceView = 'evidences';
    setText('evClaimCount', String(c.length));
    setText('evCardCount', String(d.length));
    var cb = byId('evtab-claims');
    if (cb) cb.disabled = c.length === 0;
    var e = isWbOverlayViewport() ? state.wbDrawerOpen : state.wbOpen;
    Array.prototype.forEach.call(document.querySelectorAll('[data-evidence-sub]'), function (b) {
      var on = b.getAttribute('data-evidence-sub') === state.evidenceView;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', (e && on) ? '0' : '-1');
    });
    var f = state.evidenceView === 'claims';
    var p = byId('evPanel');
    if (p) p.setAttribute('aria-labelledby', 'evtab-' + state.evidenceView);
    var cv = byId('evClaimsView');
    if (cv) cv.hidden = !f;
    var et = byId('evTools');
    if (et) et.hidden = f || d.length === 0;
    var g = byId('sourcesNote');
    if (g) g.hidden = f;
    var h = byId('sourcesList');
    if (h) h.hidden = f;
  }

  function renderClaimsView(a) {
    var b = byId('wbClaimList');
    if (!b) return;
    var d = a && Array.isArray(a.claims) ? a.claims : [];
    var e = { all: d.length };
    d.forEach(function (c) { var k = claimVerifyKey(c); e[k] = (e[k] || 0) + 1; });
    var f = byId('claimVerifyFilter');
    if (f) {
      clear(f);
      VERIFY_ORDER.forEach(function (k) {
        var o = document.createElement('option');
        o.value = k;
        o.textContent = VERIFY_FILTER_LABEL[k] + '（' + (e[k] || 0) + '）';
        f.appendChild(o);
      });
      f.value = state.claimVerifyFilter;
    }
    var g = byId('claimFilterReset');
    if (g) g.hidden = state.claimVerifyFilter === 'all';
    var h = d.filter(function (c) { return state.claimVerifyFilter === 'all' || claimVerifyKey(c) === state.claimVerifyFilter; });
    setText('claimFilterCount', '显示 ' + h.length + ' / ' + d.length + ' 条主张');
    clear(b);
    var i = byId('claimEmptyState');
    if (i) {
      var et = i.querySelector('.ev-empty-title'), eh = i.querySelector('.ev-empty-hint'), er = i.querySelector('[data-claim-reset]');
      if (et) et.textContent = d.length === 0 ? '尚无主张台账' : '没有匹配的主张';
      if (eh) eh.textContent = d.length === 0 ? '起草阶段后生成。' : '试试其他核验状态，或重置筛选。';
      if (er) er.hidden = d.length === 0;
      i.hidden = h.length > 0;
    }
    h.forEach(function (c) {
      var j = claimVerifyKey(c);
      var li = mk('div', 'claim-item');
      li.id = 'wb-claim-' + safeDomId(c.id || '');
      li.setAttribute('tabindex', '-1');
      li.setAttribute('data-claim-id', c.id || '');
      li.setAttribute('data-verification', j);
      append(li, mk('span', 'cl-id', c.id || '—'), ' ', mk('span', 'badge ' + (j === 'supported' ? 'real' : (j === 'contradicted' ? 'danger' : 'warn')), VERIFY_LABEL[j]));
      append(li, mk('p', 'cl-text', c.text || ''));
      var k = existingEvidenceIds(c), l = Array.isArray(c.artifactIds) ? c.artifactIds : [], fs = findingsOfClaim(a, c.id);
      append(li, mk('p', 'cl-meta', '证据 ' + k.length + ' 张 · 产物 ' + l.length + ' 项 · 审稿发现 ' + fs.length + ' 条'));
      var m = mk('div', 'ev-actions');
      if (k.length > 0) append(m, mkBtn('查看证据' + (k.length > 1 ? '（' + k.length + '）' : ''), 'cl-jump-ev', { 'data-jump-evidence': k[0], 'data-jump-evidence-list': k.join(','), 'data-claim-id': c.id || '', 'aria-label': '查看证据：主张 ' + idOrdinal(c.id) + '（' + k.length + ' 张证据卡）' }));
      if (fs.length > 0) {
        append(m, mkBtn('查看审稿发现' + (fs.length > 1 ? '（' + fs.length + '）' : ''), '', { 'data-wb-jump-finding': fs[0].id || '', 'aria-label': '查看审稿发现 ' + idOrdinal(fs[0].id) }));
      }
      append(li, m);
      b.appendChild(li);
    });
  }

  function renderWbGate(a) {
    var b = byId('wbGateList');
    if (!b) return;
    clear(b);
    var c = a && Array.isArray(a.findings) ? sortedFindings(a.findings) : [];
    var d = c.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; }).length;
    var e = byId('wbGateSummary');
    if (e) e.textContent = c.length === 0 ? '尚无审稿发现' : ('待处理 ' + d + ' / ' + c.length + ' 条');
    if (c.length === 0) {
      var g = mk('div', 'empty-hint wb-empty');
      g.id = 'wbGateEmpty';
      g.setAttribute('role', 'status');
      append(g, mk('p', 'wb-empty-title', '尚无审稿发现'), mk('p', 'meta', '审稿阶段后生成。'));
      b.appendChild(g);
      return;
    }
    c.forEach(function (f) {
      var li = mk('div', 'finding-item ' + (f.severity || 'minor'));
      li.id = 'wb-finding-' + safeDomId(f.id || '');
      li.setAttribute('tabindex', '-1');
      li.setAttribute('data-wb-finding', f.id || '');
      append(li, mk('span', 'fi-id', f.id || '—'), ' ', mk('span', 'badge ' + (f.severity === 'blocker' ? 'danger' : (f.severity === 'major' ? 'warn' : '')), (SEVERITY_LABEL[f.severity] || f.severity || '—') + ' · ' + (FINDING_CAT_LABEL[f.category] || f.category || '—')), ' ', mk('span', 'di-status', findingStatusLabel(a, f)));
      append(li, mk('p', 'cl-text', localizeFindingEnums(f.message || '')));
      var h = f.claimId ? claimById(f.claimId) : null;
      if (h) append(li, mk('p', 'cl-meta', '涉及主张 ' + idOrdinal(h.id) + '：' + (h.text || '')));
      var i = lastDecisionFor(a, f.id);
      if (i) append(li, mk('p', 'cl-meta', '决定：' + (ACTION_LABEL[i.action] || i.action || '—')));
      var j = mk('div', 'ev-actions');
      if (f.severity === 'blocker' && f.status === 'open') append(j, mkBtn('去处理', 'primary', { 'data-wb-goto-decision': f.id || '', 'aria-label': '去处理审稿发现 ' + idOrdinal(f.id) }));
      if (h) {
        append(j, mkBtn('查看主张', '', { 'data-jump-claim': h.id, 'aria-label': '查看主张 ' + idOrdinal(h.id) }));
        var k = existingEvidenceIds(h);
        if (k.length > 0) append(j, mkBtn('查看证据', '', { 'data-jump-evidence': k[0], 'data-jump-evidence-list': k.join(','), 'data-claim-id': h.id, 'aria-label': '查看证据：审稿发现 ' + idOrdinal(f.id) + ' → 主张 ' + idOrdinal(h.id) }));
      }
      if (i) append(j, mkBtn('查看决定', '', { 'data-wb-goto-decision': f.id || '', 'aria-label': '查看决定 ' + idOrdinal(f.id) }));
      appendChainActions(j);
      append(li, j);
      b.appendChild(li);
    });
  }

  function syncWorkbenchPanels(a) {
    syncEvidenceSubtabs(a);
    renderClaimsView(a);
    renderWbGate(a);
  }
  function setEvidenceView(a) {
    if (a !== 'claims' && a !== 'evidences') return;
    if (a === 'claims' && snapshotClaims().length === 0) return;
    state.evidenceView = a;
    renderWorkbench();
    var b = byId('evtab-' + a);
    if (b) focusTarget(b);
  }
  function jumpToWbDecision(a, b) {
    var target = null;
    Array.prototype.forEach.call(document.querySelectorAll('#decisionForm [data-decision-for]'), function (el) {
      if (!target && String(el.getAttribute('data-decision-for')) === String(a)) target = el;
    });
    if (!target) target = byId('decision-' + safeDomId(a || ''));
    if (!target) { announce('未找到对应人工闸门决定'); toast('未找到对应人工闸门决定'); return false; }
    if (!b) wbPush('decision', a);
    if (isWbOverlayViewport() || isMobileViewport()) closeWorkbench({ restoreFocus: false });
    openAncestorFold(target);
    scrollElementIntoMain(target);
    setBackBar(null);
    var c = target.querySelector('[data-gate-action="accept"]:not(:disabled)') || target.querySelector('[data-gate-action]:not(:disabled)') || target.querySelector('textarea:not(:disabled)') || target.querySelector('[data-decision-confirm]:not(:disabled)') || target;
    if (!c.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(c.tagName)) c.setAttribute('tabindex', '-1');
    focusTarget(c);
    announce('已定位人工闸门：审稿发现 ' + idOrdinal(a));
    return true;
  }
  function jumpToWbFinding(a, b) {
    if (!b) wbPush('finding', a);
    state.wbTab = 'gate';
    renderWorkbench();
    var c = byId('wb-finding-' + safeDomId(a || ''));
    if (!c) { announce('未找到对应审稿发现 ' + idOrdinal(a)); return false; }
    c.classList.add('is-crosslink-target');
    if (!c.querySelector('.crosslink-flag')) {
      var d = mk('span', 'crosslink-flag', '已定位');
      d.setAttribute('aria-hidden', 'true');
      c.insertBefore(d, c.firstChild);
    }
    var panel = byId('wbPanel');
    if (panel) {
      var pr = panel.getBoundingClientRect();
      var rr = c.getBoundingClientRect();
      if (rr.top < pr.top + 8 || rr.bottom > pr.bottom - 8) panel.scrollTop += (rr.top - pr.top) - 12;
    }
    focusTarget(c);
    setBackBar(null);
    announce('已定位审稿发现 ' + idOrdinal(a));
    return true;
  }
  function clearCopyTimers() {
    Object.keys(state.copyTimers || {}).forEach(function (a) { clearTimeout(state.copyTimers[a]); });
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
  function markCrosslinkTarget(el, a) {
    if (!el) return;
    el.classList.add('is-crosslink-target');
    var b = mk('span', 'crosslink-flag', '已定位');
    b.setAttribute('aria-hidden', 'true');
    if (a === 'card') {
      var c = el.querySelector('.ev-actions');
      if (c) c.insertBefore(b, c.firstChild); else el.insertBefore(b, el.firstChild);
    } else {
      el.insertBefore(b, el.firstChild);
    }
  }
  function goEl(el) {
    if (!el) return;
    el.setAttribute('tabindex', '-1');
    try { el.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    focusTarget(el);
  }
  function originInfo(o) {
    var m = { claim: '主张', evidence: '证据卡', finding: '审稿发现', decision: '决定', export: '导出', replay: '回放' }[o && o.kind];
    if (!m) return null;
    var t = /^(claim|evidence|finding|decision)$/.test(o.kind) ? ' ' + idOrdinal(o.id) : '';
    return { text: '来自' + m + t, button: '返回' + m, aria: '返回' + m + t };
  }
  function wbPush(k, id) {
    var s = state.wbBackStack || (state.wbBackStack = []);
    id = String(id == null ? '' : id);
    var l = s[s.length - 1];
    if (l && l.kind === k && String(l.id) === id) return;
    s.push({ kind: k, id: id });
    if (s.length > 8) s.shift();
  }
  function setBackBar(o) {
    var b = byId('wbCrosslinkBack');
    if (!b) return;
    var tx = byId('wbCrosslinkBackText'), bt = b.querySelector('[data-crosslink-back]'), s = state.wbBackStack || [];
    if (!o && s.length > 2) o = s[s.length - 2];
    var i = originInfo(o);
    if (!i) { b.hidden = true; if (tx) tx.textContent = ''; if (bt) { bt.textContent = '返回'; bt.setAttribute('aria-label', '返回来源'); } return; }
    var n = s.length - 1, g = n > 1;
    if (tx) tx.textContent = g ? i.text + ' · 返回上一步（' + n + '）' : i.text;
    if (bt) { bt.textContent = g ? '返回上一步（' + n + '）' : i.button; bt.setAttribute('aria-label', g ? '返回上一步（' + n + '）：' + i.aria : i.aria); }
    b.hidden = false;
  }
  function applyCrosslinkHighlight() {
    clearCrosslinkHighlight();
    var cl = state.crosslink;
    if (!cl) return;
    if (cl.kind === 'evidence') {
      (cl.ids || []).forEach(function (id) {
        var d = byId('evidence-' + safeDomId(id));
        if (d) markCrosslinkTarget(d, 'card');
      });
    } else if (cl.kind === 'claim') {
      var a = byId('claim-' + safeDomId(cl.primaryId));
      if (a) markCrosslinkTarget(a, 'el');
    } else if (cl.kind === 'finding') {
      var b = byId('finding-' + safeDomId(cl.primaryId));
      if (b) markCrosslinkTarget(b, 'el');
    } else if (cl.kind === 'decision') {
      var c = byId('decision-' + safeDomId(cl.primaryId));
      if (c) markCrosslinkTarget(c, 'el');
    }
  }
  function reapplyCrosslink() {
    var cl = state.crosslink;
    if (!cl) { setBackBar(null); return; }
    if (cl.kind === 'evidence') {
      var a = (cl.ids || []).filter(function (id) { return Boolean(evidenceById(id)); });
      if (a.length === 0) { state.crosslink = null; setBackBar(null); clearCrosslinkHighlight(); return; }
      cl.ids = a;
      cl.primaryId = a[0];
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
      return;
    }
  }
  function syncEvidenceToolControls() {
    var a = byId('evSearch');
    if (a && a.value !== state.evidenceQuery) a.value = state.evidenceQuery;
    var b = byId('evFilterCategory');
    if (b) b.value = state.evidenceCategory;
    var c = byId('evFilterRelevance');
    if (c) c.value = state.evidenceRelevance;
    var d = byId('evSearchClear');
    if (d) d.hidden = state.evidenceQuery.trim() === '';
    var e = byId('evFilterReset');
    if (e) e.hidden = !(state.evidenceQuery.trim() !== '' || state.evidenceCategory !== 'all' || state.evidenceRelevance !== 'all');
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
    state.wbBackStack = [];
    state.wbReturnFocus = null;
    setBackBar(null);
    clearCrosslinkHighlight();
    syncEvidenceToolControls();
    setText('evFilterCount', '显示 0 / 0 张');
    var a = byId('evTools');
    if (a) a.hidden = true;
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
    var b = byId('exportPreviewError'); if (b) { b.hidden = true; clear(b); }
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
    var a = byId('evSearch');
    if (a) { try { a.focus({ preventScroll: true }); } catch (e) { try { a.focus(); } catch (e2) {} } }
    var b = snapshotEvidenceCards().length;
    announce('已重置筛选，显示 ' + b + ' / ' + b + ' 张');
  }
  function copyCitation(a, b) {
    var c = evidenceById(a);
    if (!c) return;
    var d = formatEvidenceCitation(c);
    var f = safeDomId(a);
    var g = byId('evidence-' + f);
    var h = g ? g.querySelector('#ev-copy-hint-' + f) : byId('ev-copy-hint-' + f);
    var i = normCitationText(c.title || '未提供标题').slice(0, 24);
    function finish(ok) {
      if (b && b.isConnected) {
        b.textContent = ok ? '已复制' : '复制失败';
        b.setAttribute('data-copy-state', ok ? 'ok' : 'error');
      }
      if (h) h.textContent = ok ? '已复制引用（纯文本）' : '复制失败：无法写入剪贴板，请在下方手动复制。';
      if (ok) {
        if (g) {
          var j = g.querySelector('.ev-copy-fallback');
          if (j && j.parentNode) j.parentNode.removeChild(j);
        }
        announce('已复制引用：' + i);
      } else {
        if (g) {
          var fb = g.querySelector('.ev-copy-fallback');
          if (!fb) {
            fb = mk('div', 'ev-copy-fallback');
            var k = mk('label', null, '纯文本引用（手动复制）');
            k.setAttribute('for', 'ev-copy-fallback-' + f);
            var ta = mk('textarea', 'ev-copy-fallback-text');
            ta.id = 'ev-copy-fallback-' + f;
            ta.readOnly = true;
            ta.rows = 2;
            ta.addEventListener('focus', function () { try { ta.select(); } catch (e) {} });
            ta.addEventListener('click', function () { try { ta.select(); } catch (e) {} });
            append(fb, k, ta);
            var l = g.querySelector('.ev-actions');
            if (l) append(l, fb); else append(g, fb);
          }
          var m = fb.querySelector('textarea');
          if (m) m.value = d;
        }
        announce('复制失败：请手动复制引用文本');
      }
      if (b) {
        if (state.copyTimers[f]) clearTimeout(state.copyTimers[f]);
        state.copyTimers[f] = setTimeout(function () {
          delete state.copyTimers[f];
          if (b.isConnected) { b.textContent = '复制引用'; b.removeAttribute('data-copy-state'); }
        }, ok ? 1800 : 2400);
      }
    }
    var p;
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        finish(false);
        return;
      }
      p = navigator.clipboard.writeText(d);
    } catch (e) {
      finish(false);
      return;
    }
    Promise.resolve(p).then(function () { finish(true); }, function () { finish(false); });
  }
  function scrollElementIntoMain(el) {
    var a = byId('main');
    if (!a || !el) return;
    var mr = a.getBoundingClientRect();
    var er = el.getBoundingClientRect();
    a.scrollTop = Math.max(0, a.scrollTop + (er.top - mr.top) - 12);
  }
  function focusTarget(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
  }
  function openAncestorFold(el) {
    var a = el && el.closest ? el.closest('details') : null;
    if (a) a.open = true;
  }
  function jumpToEvidence(a, b, c) {
    var d = Array.isArray(a) ? a : [a];
    var e = [];
    d.forEach(function (id) {
      if (id && evidenceById(id) && e.indexOf(id) < 0) e.push(id);
    });
    if (e.length === 0) {
      announce('未找到对应证据卡');
      toast('未找到对应证据卡');
      return false;
    }
    var f = state.evidenceQuery.trim() !== '' || state.evidenceCategory !== 'all' || state.evidenceRelevance !== 'all';
    state.evidenceQuery = '';
    state.evidenceCategory = 'all';
    state.evidenceRelevance = 'all';
    state.evidenceView = 'evidences';
    syncEvidenceToolControls();
    openWorkbench('evidence');
    applyEvidenceFilter();
    if (!c) { if (!(state.wbBackStack || []).length && b && b.kind) wbPush(b.kind, b.id || b.kind); wbPush('evidence', e[0]); }
    state.crosslink = { kind: 'evidence', ids: e, primaryId: e[0], origin: b || null };
    state.wbReturnFocus = b && b.trigger ? b.trigger : state.wbReturnFocus;
    clearCrosslinkHighlight();
    applyCrosslinkHighlight();
    setBackBar(b);
    syncOverlays();
    var panel = byId('wbPanel');
    var g = byId('evidence-' + safeDomId(e[0]));
    if (panel && g) {
      var pr = panel.getBoundingClientRect();
      var cr = g.getBoundingClientRect();
      panel.scrollTop = Math.max(0, panel.scrollTop + (cr.top - pr.top) - 12);
    }
    focusTarget(g);
    var h = evidenceById(e[0]);
    var i = normCitationText((h && h.title) || '未提供标题').slice(0, 24);
    var j = originInfo(b);
    var k = (f ? '已重置筛选；' : '') + '已定位证据卡：' + i +
      (e.length > 1 ? ' 等 ' + e.length + ' 张' : '') +
      (j ? '；' + j.text : '');
    announce(k);
    return true;
  }
  function jumpToClaim(a, b, c) {
    var d = claimById(a);
    if (!d) {
      announce('未找到对应主张 ' + idOrdinal(a));
      toast('未找到对应主张 ' + idOrdinal(a));
      return false;
    }
    var el = byId('claim-' + safeDomId(a));
    if (!el) {
      announce('未找到对应主张 ' + idOrdinal(a));
      toast('未找到对应主张 ' + idOrdinal(a));
      return false;
    }
    if (!c) { if (b && b.kind === 'evidence') state.wbBackStack = []; else { if (!(state.wbBackStack || []).length && b && b.kind) wbPush(b.kind, b.id || b.kind); wbPush('claim', a); } }
    if (isMobileViewport() && state.wbDrawerOpen) closeWorkbench({ restoreFocus: false });
    openAncestorFold(el);
    state.crosslink = { kind: 'claim', ids: [a], primaryId: a, origin: b || null };
    state.wbReturnFocus = b && b.trigger ? b.trigger : state.wbReturnFocus;
    clearCrosslinkHighlight();
    applyCrosslinkHighlight();
    setBackBar(b && b.kind === 'export' ? b : null);
    syncOverlays();
    scrollElementIntoMain(el);
    focusTarget(el);
    var e = snapshotClaims();
    var f = -1;
    for (var i = 0; i < e.length; i += 1) {
      if (String(e[i].id) === String(a)) { f = i; break; }
    }
    announce('已定位主张 ' + idOrdinal(a) + (f >= 0 ? '（第 ' + (f + 1) + ' / ' + e.length + ' 条）' : ''));
    return true;
  }
  function goBackCrosslink() {
    var s = state.wbBackStack || [];
    if (s.length < 2) return;
    s.pop();
    var p = s[s.length - 1], o = s.length > 1 ? s[s.length - 2] : null, id = p.id;
    if (p.kind === 'claim') { jumpToClaim(id, o, 1); announce('已返回主张 ' + idOrdinal(id)); }
    else if (p.kind === 'evidence') { jumpToEvidence([id], o, 1); announce('已返回证据卡 ' + idOrdinal(id)); }
    else if (p.kind === 'finding') { jumpToWbFinding(id, 1); announce('已返回审稿发现 ' + idOrdinal(id)); }
    else if (p.kind === 'decision') { jumpToWbDecision(id, 1); announce('已返回决定 ' + idOrdinal(id)); }
    else if (p.kind === 'export') { chainJumpExport(1); announce('已返回导出 / 产物'); }
    else if (p.kind === 'replay') { chainJumpReplay(1); announce('已返回回放记录'); }
    else if (p.kind === 'trace') { locateFromReplay('trace'); announce('已返回运行轨迹'); }
  }
  function chainExportState() {
    var r = state.snapshot && state.snapshot.run;
    if (!r) return { ok: 0, t: '尚未运行' };
    if (r.status !== 'done') return { ok: 0, t: r.status === 'waiting_human' ? '等待人工处理阻断项' : '运行尚未完成' };
    return exportEligible(state.snapshot) ? { ok: 1, t: '' } : { ok: 0, t: '仍有待处理阻断项' };
  }
  function chainJumpExport(np) {
    var st = chainExportState();
    if (!st.ok) { announce(st.t); toast(st.t); return false; }
    var e = state.lastExport || (state.snapshot.run && state.snapshot.run.export);
    if (!np) wbPush('export', 'files');
    state.wbTab = 'artifacts';
    openWorkbench('artifacts');
    if (!e) { var b = byId('btnCloudExport'); if (b && !b.disabled) { b.click(); announce('尚未导出，已打开导出确认'); return true; } }
    clearCrosslinkHighlight(); state.crosslink = null;
    var sb = byId('exportSummaryBar');
    var t = sb && !sb.hidden ? sb : (document.querySelector('#exportFiles .export-file') || byId('artifactsEmptyHint'));
    if (t) { markCrosslinkTarget(t, 'el'); goEl(t); }
    setBackBar(null);
    announce(e ? '已定位导出文件' : '尚未导出，已打开产物页签');
    return true;
  }
  function chainJumpReplay(np) {
    var sn = state.snapshot;
    if (!sn || !sn.replay) { announce('尚无回放记录'); toast('尚无回放记录'); return false; }
    if (!np) wbPush('replay', 'replay');
    state.wbReplayOpen = true; state.wbTab = 'artifacts';
    openWorkbench('artifacts');
    renderWbReplayBox(sn);
    clearCrosslinkHighlight(); state.crosslink = null;
    var b = byId('wbReplayBox');
    if (b) { markCrosslinkTarget(b, 'el'); goEl(b.querySelector('[data-wb-replay-toggle]') || b); }
    setBackBar(null);
    announce('已定位回放记录（只读）');
    return true;
  }
  function appendChainActions(a) {
    var st = chainExportState(), r = state.snapshot && state.snapshot.replay;
    function btn(l, at, ok, b) {
      var e = mkBtn(l, '', {}); e.setAttribute(at, '1');
      if (!ok) e.disabled = true;
      a.appendChild(e);
      if (!ok) a.appendChild(mk('span', 'meta chain-reason', b));
    }
    btn('查看导出', 'data-chain-export', st.ok, st.t);
    btn('查看回放', 'data-chain-replay', Boolean(r), '尚无回放记录');
  }
  function locChain(li, g) {
    var c = g.claimId ? claimById(g.claimId) : null;
    var v = c ? existingEvidenceIds(c) : (Array.isArray(g.evidenceIds) ? g.evidenceIds.filter(function (i) { return Boolean(evidenceById(i)); }) : []);
    if (c) { append(li, ' '); li.appendChild(mkBtn('查看主张', 'link-btn', { 'data-chain-gap-claim': c.id || g.claimId })); }
    if (v.length) { append(li, ' '); li.appendChild(mkBtn('查看证据', 'link-btn', { 'data-chain-gap-evidence': v[0], 'data-chain-gap-evidence-list': v.join(','), 'data-chain-gap-claim': (c && c.id) || '' })); }
    append(li, ' '); appendChainActions(li);
  }
  function originFromTrigger(el, a) {
    if (!el || !el.closest) return { kind: a || 'claim', id: el && el.getAttribute ? (el.getAttribute('data-claim-id') || '') : '', trigger: el };
    var b = el.closest('.evidence-card');
    if (b) return { kind: 'evidence', id: b.getAttribute('data-evidence-id') || '', trigger: el };
    var c = el.closest('#reviewList');
    if (c) {
      var fi = el.closest('[data-finding-id]');
      return { kind: 'finding', id: fi ? (fi.getAttribute('data-finding-id') || '') : '', trigger: el };
    }
    var d = el.closest('#decisionForm');
    if (d) {
      var di = el.closest('[data-decision-record],[data-decision-for]');
      return { kind: 'decision', id: di ? (di.getAttribute('data-decision-record') || di.getAttribute('data-decision-for') || '') : '', trigger: el };
    }
    var e = el.closest('.claim-item');
    if (e) return { kind: 'claim', id: e.getAttribute('data-claim-id') || el.getAttribute('data-claim-id') || '', trigger: el };
    return { kind: a || 'claim', id: el.getAttribute('data-claim-id') || '', trigger: el };
  }
  function evidenceEmptyBlock(a) {
    var b = mk('div', 'empty-hint wb-empty');
    b.id = 'sourcesEmptyHint';
    b.setAttribute('role', 'status');
    b.setAttribute('aria-live', 'polite');
    var c = Boolean(a && a.run && a.run.status === 'failed' && a.run.error && a.run.error.code === 'INSUFFICIENT_EVIDENCE');
    append(b, mk('p', 'wb-empty-title', '尚无证据卡'));
    append(b, mk('p', 'meta', c
      ? '未检索到可核验来源：本次没有生成证据卡，也未生成伪造来源或档案。'
      : '运行并完成检索后，证据卡会逐字段显示在这里；缺失字段写「未提供」，不编造。'));
    return b;
  }
  function renderEvidenceEmpty(a) {
    var b = byId('sourcesList');
    if (!b) return;
    clear(b);
    append(b, evidenceEmptyBlock(a));
  }
  function renderSources(a) {
    var b = byId('sourcesList');
    if (!b) return;
    clearCopyTimers();
    clear(b);
    var c = Array.isArray(a.evidenceCards) ? a.evidenceCards : [];
    var d = byId('evTools');
    setText('sourcesSummary', c.length + ' 张');
    if (c.length === 0) {
      if (d) d.hidden = true;
      setText('evFilterCount', '显示 0 / 0 张');
      setBackBar(null);
      clearCrosslinkHighlight();
      append(b, evidenceEmptyBlock(a));
      updateWbCounts();
      return;
    }
    if (d) d.hidden = false;
    syncEvidenceToolControls();
    var e = c.filter(function (h) {
      return matchEvidence(h, { q: state.evidenceQuery, category: state.evidenceCategory, relevance: state.evidenceRelevance });
    });
    setText('evFilterCount', '显示 ' + e.length + ' / ' + c.length + ' 张');
    if (e.length === 0) {
      var f = mk('div', 'ev-empty');
      f.id = 'evEmptyState';
      append(f, mk('p', 'ev-empty-title', '没有匹配的证据卡'));
      append(f, mk('p', 'ev-empty-hint meta', '试试更短的关键词，或重置类别/相关度筛选。'));
      var g = mk('button', 'btn sm', '重置筛选');
      g.type = 'button';
      g.setAttribute('data-ev-reset', '');
      append(f, g);
      append(b, f);
      updateWbCounts();
      return;
    }
    e.forEach(function (h) {
      var i = safeDomId(h.id || 'ev');
      var j = mk('article', 'evidence-card');
      j.id = 'evidence-' + i;
      j.setAttribute('tabindex', '-1');
      var k = 'ev-' + i + '-title';
      j.setAttribute('aria-labelledby', k);
      j.setAttribute('data-evidence-id', h.id || '');
      var l = mk('div', 'badge-row');
      var m = h.category || '';
      append(l, mk('span', 'badge ' + (m === 'real_public' ? 'real' : 'warn'), CATEGORY_LABEL[m] || m || '未提供类别'));
      append(l, mk('span', 'badge', RELEVANCE_LABEL[h.relevance] || h.relevance || '相关度未提供'));
      if (h.provider) append(l, mk('span', 'badge', h.provider));
      if (h.origin === 'offline_demo_fallback') append(l, mk('span', 'badge warn', '离线降级演示'));
      if (h.quoteType === 'title_only') append(l, mk('span', 'badge warn', '仅题录'));
      append(j, l);
      var h3 = mk('h3', null, h.title || '未提供标题');
      h3.id = k;
      append(j, h3);
      var n = mk('div', 'ev-actions');
      var o = evidenceClaims(h.id);
      if (o.length === 0) {
        append(n, mk('span', 'ev-no-claim meta', '未被主张引用'));
      } else {
        o.forEach(function (C) {
          var D = mk('button', 'btn sm ev-claim-link', '关联主张 ' + idOrdinal(C.id));
          D.type = 'button';
          D.setAttribute('data-jump-claim', C.id || '');
          D.setAttribute('data-evidence-id', h.id || '');
          D.setAttribute('aria-label', '关联主张 ' + idOrdinal(C.id) + '：' + normCitationText(C.text || '').slice(0, 20));
          append(n, D);
        });
      }
      var p = mk('button', 'btn sm ev-copy-btn', '复制引用');
      p.type = 'button';
      p.setAttribute('data-copy-citation', h.id || '');
      p.setAttribute('aria-label', '复制引用：' + (h.title || '未提供标题'));
      var q = 'ev-copy-hint-' + i;
      p.setAttribute('aria-describedby', q);
      append(n, p);
      var r = mk('span', 'ev-copy-hint meta', '');
      r.id = q;
      append(n, r);
      append(j, n);
      var dl = mk('dl', 'ev-dl');
      append(dl, mk('dt', null, '作者'), mk('dd', null, h.authors || '未提供作者'));
      append(dl, mk('dt', null, '年份'), mk('dd', null, h.year || '未提供年份'));
      append(dl, mk('dt', null, '发表来源'), mk('dd', null, h.venue || '未提供发表来源'));
      var s = mk('dd');
      if (h.doi) {
        append(s, String(h.doi) + ' ');
        var t = extLink('https://doi.org/' + encodeURI(h.doi), '打开 DOI', '在新窗口打开 DOI（外部链接）');
        if (t) append(s, t); else append(s, '（DOI 非有效链接）');
      } else append(s, '未提供 DOI');
      append(dl, mk('dt', null, 'DOI'), s);
      var u = mk('dd');
      if (h.url) {
        var v = extLink(h.url, h.url, '在新窗口打开 URL（外部链接）');
        if (v) { v.className = 'source-link'; append(u, v); }
        else append(u, '未提供 URL（仅支持 http/https）');
      } else append(u, '未提供 URL');
      append(dl, mk('dt', null, 'URL'), u);
      append(dl, mk('dt', null, '类别'), mk('dd', null, CATEGORY_LABEL[m] || m || '未提供类别'));
      append(dl, mk('dt', null, '相关度'), mk('dd', null, RELEVANCE_LABEL[h.relevance] || h.relevance || '未提供相关度'));
      append(dl, mk('dt', null, '局限'), mk('dd', null, h.limitations || '未说明局限'));
      append(j, dl);
      var w = h.abstract || h.quote || '';
      var x = mk('div', 'ev-abstract');
      append(x, mk('span', 'meta', '摘要：'));
      if (w) {
        var y = 'ev-' + i + '-abstract';
        var z = mk('div', 'abstract-text', w);
        z.id = y;
        append(x, z);
        if (w.length > 180) {
          var A = mk('button', 'link-btn ev-more-btn', '展开摘要');
          A.type = 'button';
          A.setAttribute('aria-expanded', 'false');
          A.setAttribute('aria-controls', y);
          append(x, ' ', A);
        }
      } else append(x, mk('span', null, '未提供摘要'));
      append(j, x);
      var B = mk('details', 'ev-tech');
      append(B, mk('summary', null, '技术详情（sourceHash 短哈希 / 检索时间）'));
      append(B, mk('p', 'hash', '检索时间：' + (h.retrievedAt ? fmtTime(h.retrievedAt) : '未提供检索时间')));
      append(B, mk('p', 'hash', '来源哈希：' + (h.sourceHash || '未提供来源哈希')));
      append(B, mk('p', 'hash', '来源串：' + (h.source || '未提供来源')));
      if (h.quoteType) append(B, mk('p', 'hash', '引文类型：' + h.quoteType));
      append(j, B);
      b.appendChild(j);
    });
    updateWbCounts();
  }
  function localizeFindingEnums(a) {
    return String(a == null ? '' : a).replace(/\[(blocker|major|minor)\/([a-z_]+)\]/g, function (m, b, c) {
      return '[' + (SEVERITY_LABEL[b] || b) + ' · ' + (FINDING_CAT_LABEL[c] || c) + ']';
    }).replace(/主张标为 (supported|weak|needs_evidence|unsupported|contradicted|not_checked) 且缺少证据\/产物支持：/g, function (m, k) {
      return '主张标为「' + (VERIFY_LABEL[k] || k) + '」且缺少证据/产物支持：';
    }).replace(/主张核验状态为 (supported|weak|needs_evidence|unsupported|contradicted|not_checked)，证据强度有限：/g, function (m, k) {
      return '主张核验状态为「' + (VERIFY_LABEL[k] || k) + '」，证据强度有限：';
    });
  }
  function clientUnresolvedGaps(a) {
    if (!a) return [];
    if (Array.isArray(a.unresolvedGaps)) return a.unresolvedGaps;
    var b = [];
    var d = a.run || {};
    (d.gaps || []).forEach(function (g) {
      b.push({ id: 'c-gap-' + (b.length + 1), type: '检索缺口', claimId: null, message: (g.provider ? '[' + g.provider + '] ' : '') + (g.message || g.code || ''), handling: '保持公开披露' });
    });
    (a.findings || []).forEach(function (f) {
      if (f.severity === 'minor' || f.status === 'resolved') return;
      b.push({ id: 'c-gap-' + (b.length + 1), type: f.category === 'no_evidence' ? '缺证据' : (f.severity === 'major' ? '证据较弱' : '未核验'), claimId: f.claimId || null, message: '[' + (SEVERITY_LABEL[f.severity] || f.severity) + ' · ' + (FINDING_CAT_LABEL[f.category] || f.category) + '] ' + (f.message || f.id), handling: f.status === 'overridden' ? '已人工覆盖（不算系统通过）' : '待人工决定' });
    });
    (a.claims || []).forEach(function (c) {
      if (['weak', 'needs_evidence', 'unsupported', 'contradicted'].indexOf(c.verification) < 0) return;
      b.push({ id: 'c-gap-' + (b.length + 1), type: c.verification === 'needs_evidence' ? '缺证据' : '证据较弱', claimId: c.id, message: (c.id + ': ' + (c.text || '')).slice(0, 240), handling: '保持公开披露' });
    });
    return b;
  }
  function gapsListEl(a) {
    var ul = mk('ul', 'gaps-list');
    a.forEach(function (g) {
      var li = mk('li');
      li.setAttribute('data-gap-id', g.id || '');
      li.setAttribute('data-gap-type', g.type || '');
      append(li, mk('span', 'gap-type', '[' + (g.type || '缺口') + '] '));
      if (g.claimId) append(li, ' 关联主张 ' + g.claimId + '：');
      else append(li, ' ');
      append(li, localizeFindingEnums(g.message || ''));
      append(li, '；当前处理：' + (g.handling || '保持公开披露'));
      locChain(li, g);
      ul.appendChild(li);
    });
    return ul;
  }
  function renderGapsInto(a, b, c) {
    c = c || {};
    if (!a) return;
    clear(a);
    a.setAttribute('data-gap-count', String(b.length));
    var d = b.length > 0
      ? '未解决缺口（' + b.length + '）：以下内容尚未被证据充分支持，已在档案中公开披露。'
      : '未发现未解决缺口';
    if (c.compact) {
      var e = mk('details');
      var f = mk('summary', null, '未解决缺口（' + b.length + '）· ' + (b.length > 0 ? '点击展开查看' : '未发现未解决缺口'));
      append(e, f);
      if (b.length > 0) {
        var g = mk('div');
        append(g, mk('p', 'gap-title', d));
        append(g, gapsListEl(b));
        append(e, g);
      }
      a.appendChild(e);
    } else {
      var h = mk('div');
      append(h, mk('p', 'gap-title', d));
      if (b.length > 0) append(h, gapsListEl(b));
      a.appendChild(h);
    }
  }
  function renderGapsAll(a) {
    var b = clientUnresolvedGaps(a);
    state.unresolvedGaps = b;
    renderGapsInto(byId('unresolvedGaps'), b, { compact: false });
    renderGapsInto(byId('gateGaps'), b, { compact: true });
    renderGapsInto(byId('exportGaps'), b, { compact: true });
  }
  function renderLlm(a) {
    var b = byId('llmAdvisory');
    if (!b) return;
    clear(b);
    var d = a.llm;
    var e = byId('llmChip');
    if (!d) {
      e.textContent = '未调用';
      e.className = 'chip';
      var p = mk('p', 'meta', '尚无模型建议。模型未配置或失败时会明确标注降级原因。');
      b.appendChild(p);
      return;
    }
    var f = d.status === 'ok' ? '模型建议已生成（仅建议）' : (d.status === 'cache_hit' ? '模型建议（缓存命中）' : (d.status === 'not_run' ? '未调用' : '已降级'));
    e.textContent = f;
    e.className = 'chip ' + (d.status === 'ok' || d.status === 'cache_hit' ? 'warn' : (d.status === 'degraded' ? 'warn' : ''));
    var g = mk('div', 'model-block');
    g.setAttribute('role', 'note');
    g.setAttribute('aria-label', '模型建议，非证据');
    var mh = mk('h3');
    append(mh, mk('span', 'badge model', '模型建议，非证据'), ' 模型调用状态（仅作建议，不可作为证据）');
    append(g, mh);
    append(g, mk('p', 'model-note', '以下内容由模型生成，仅作建议，不是证据，需人工核对或证据支持。'));
    append(g, mk('p', 'meta', '状态：' + (LLM_STATUS_LABEL[d.status] || d.status || '—') + '；原因：' + (d.reason ? (LLM_REASON_LABEL[d.reason] || d.reason) : '—') + '；模型：' + (d.model || '—') + '；缓存：' + (d.cached ? '是' : '否') + '；尝试：' + (d.attempts || 0) + ' 次；tokens：' + ((d.tokens && d.tokens.prompt) || 0) + '+' + ((d.tokens && d.tokens.completion) || 0) + '；估算成本：' + (d.costUsd || 0) + ' USD（仅留痕）'));
    append(g, mk('p', 'meta', '模型输出不进入证据卡、主张台账、工作区或人工闸门；引用未命中本轮检索证据的建议已被拒绝，仅作草稿/审稿提示。'));
    b.appendChild(g);
    if (d.advisory) {
      var h = d.advisory;
      var i = mk('div', 'model-block');
      i.setAttribute('role', 'note');
      i.setAttribute('aria-label', '模型建议，非证据');
      var sh = mk('h3'); append(sh, mk('span', 'badge model', '模型建议，非证据'), ' 建议摘要');
      append(i, sh);
      append(i, mk('p', null, h.summary || '（无摘要）'));
      b.appendChild(i);
      if (Array.isArray(h.suggestedClaims) && h.suggestedClaims.length > 0) {
        var cb = mk('div', 'model-block');
        cb.setAttribute('role', 'note');
        cb.setAttribute('aria-label', '模型建议，非证据');
        var ch = mk('h3'); append(ch, mk('span', 'badge model', '模型建议，非证据'), ' 有检索引用的草稿建议（未写入证据链）');
        append(cb, ch);
        var ul = mk('ul');
        h.suggestedClaims.forEach(function (c) { append(ul, mk('li', null, c.text + '（引用：' + (c.evidenceIds || []).join(', ') + '）')); });
        append(cb, ul);
        b.appendChild(cb);
      }
      if (Array.isArray(h.reviewNotes) && h.reviewNotes.length > 0) {
        var nb = mk('div', 'model-block');
        nb.setAttribute('role', 'note');
        nb.setAttribute('aria-label', '模型建议，非证据');
        var nh = mk('h3'); append(nh, mk('span', 'badge model', '模型建议，非证据'), ' 审稿提示（待人工判断）');
        append(nb, nh);
        var j = mk('ul');
        h.reviewNotes.forEach(function (n) { append(j, mk('li', null, n)); });
        append(nb, j);
        b.appendChild(nb);
      }
      if (h.citations && Array.isArray(h.citations.unknown) && h.citations.unknown.length > 0) {
        var rb = mk('div', 'model-block');
        rb.setAttribute('role', 'note');
        rb.setAttribute('aria-label', '模型建议，非证据');
        var rh = mk('h3'); append(rh, mk('span', 'badge model', '模型建议，非证据'), ' 未命中引用（已拒绝）');
        append(rb, rh);
        append(rb, mk('p', 'model-note', h.citations.unknown.join(', ')));
        if (Array.isArray(h.rejectedSuggestions)) append(rb, mk('p', 'meta', '拒绝建议数：' + h.rejectedSuggestions.length));
        b.appendChild(rb);
      }
    }
    if (Array.isArray(a.llmCalls) && a.llmCalls.length > 0) {
      var k = mk('div', 'advisory-block');
      append(k, mk('h3', null, '模型调用留痕'));
      var l = mk('ul');
      a.llmCalls.forEach(function (c) {
        append(l, mk('li', null, (LLM_PURPOSE_LABEL[c.purpose] || c.purpose) + ' · ' + (LLM_STATUS_LABEL[c.status] || c.status) + (c.errorCode ? ' · ' + (LLM_REASON_LABEL[c.errorCode] || c.errorCode) : '') + ' · tokens ' + (c.promptTokens || 0) + '+' + (c.completionTokens || 0) + ' · ' + (c.latencyMs || 0) + 'ms'));
      });
      append(k, l);
      b.appendChild(k);
    }
  }
  function sortedFindings(c) {
    var d = { blocker: 0, major: 1, minor: 2 };
    return c.slice().sort(function (a, b) {
      var sa = d[a.severity] === undefined ? 9 : d[a.severity];
      var sb = d[b.severity] === undefined ? 9 : d[b.severity];
      if (sa !== sb) return sa - sb;
      return String(a.id).localeCompare(String(b.id));
    });
  }
  function findingsOfClaim(a, b) {
    return (a.findings || []).filter(function (f) { return f.claimId === b; });
  }
  function findingStatusLabel(a, f) {
    if (f.status === 'overridden') return '已写理由覆盖';
    if (f.status === 'resolved') {
      var b = (a.decisions || []).filter(function (d) { return d.findingId === f.id; });
      var c = b.length > 0 ? b[b.length - 1] : null;
      return c && c.action === 'edit' ? '已手动改写' : '已接受修改';
    }
    if (f.status === 'dismissed_with_reason') return '已写理由覆盖';
    return '待处理';
  }
  function lastDecisionFor(a, b) {
    var c = (a.decisions || []).filter(function (d) { return d.findingId === b; });
    return c.length > 0 ? c[c.length - 1] : null;
  }
  function renderClaims(a) {
    var b = byId('claimsList');
    if (!b) return;
    clear(b);
    var c = Array.isArray(a.claims) ? a.claims : [];
    if (c.length === 0) {
      append(b, mk('p', 'meta', '尚无主张台账（起草阶段后生成）。'));
      return;
    }
    var d = mk('details', 'gate-fold');
    d.setAttribute('data-gate-fold', 'claim');
    d.open = window.innerWidth >= 1024;
    append(d, mk('summary', null, '展开完整主张（' + c.length + ' 条）'));
    var e = mk('div', 'gate-fold-body');
    var ul = mk('ul', 'claim-list');
    c.forEach(function (f) {
      var g = safeDomId(f.id || '');
      var li = mk('li', 'claim-item');
      li.id = 'claim-' + g;
      li.setAttribute('tabindex', '-1');
      li.setAttribute('data-claim-id', f.id || '');
      append(li, mk('span', 'cl-id', f.id || '—'), ' ');
      append(li, mk('span', 'badge ' + (f.verification === 'supported' ? 'real' : 'warn'), VERIFY_LABEL[f.verification] || f.verification || '未核验'));
      append(li, mk('p', 'cl-text', f.text || ''));
      var h = Array.isArray(f.evidenceIds) ? f.evidenceIds : [];
      var i = Array.isArray(f.artifactIds) ? f.artifactIds : [];
      var j = existingEvidenceIds(f);
      var k = [].concat(h, i);
      var l = findingsOfClaim(a, f.id).length;
      var m = mk('p', 'cl-meta', '引用：' + (k.join(', ') || '无'));
      if (j.length === 0) {
        m.appendChild(document.createTextNode(i.length > 0 ? ' · 仅分析产物，无证据卡' : ' · 无证据卡'));
      }
      if (f.section) m.appendChild(document.createTextNode(' · 章节：' + f.section));
      m.appendChild(document.createTextNode(' · 审稿发现 ' + l + ' 条'));
      if (j.length > 0) {
        m.appendChild(document.createTextNode(' '));
        var o = mk('button', 'link-btn cl-jump-ev', '查看证据' + (j.length > 1 ? '（' + j.length + '）' : ''));
        o.type = 'button';
        o.setAttribute('data-jump-evidence', j[0]);
        o.setAttribute('data-jump-evidence-list', j.join(','));
        o.setAttribute('data-claim-id', f.id || '');
        o.setAttribute('aria-label', '查看证据：主张 ' + idOrdinal(f.id) + '（' + j.length + ' 张证据卡）');
        m.appendChild(o);
      }
      append(li, m);
      if (Array.isArray(f.numberRefs) && f.numberRefs.length > 0) {
        append(li, mk('p', 'cl-meta', '复算值：' + f.numberRefs.map(function (n) { return n.name + '=' + n.value; }).join('；')));
      }
      ul.appendChild(li);
    });
    append(e, ul);
    append(d, e);
    b.appendChild(d);
  }
  function renderReview(a) {
    var b = byId('reviewList');
    if (!b) return;
    clear(b);
    var c = Array.isArray(a.findings) ? a.findings : [];
    var d = a.llm;
    var e = Boolean(d && d.advisory && ((d.advisory.reviewNotes && d.advisory.reviewNotes.length > 0) || (d.advisory.suggestedClaims && d.advisory.suggestedClaims.length > 0)));
    if (c.length === 0 && !e) {
      append(b, mk('p', 'meta', '尚无审稿发现（审稿阶段后生成）。'));
      return;
    }
    var g = mk('details', 'gate-fold');
    g.setAttribute('data-gate-fold', 'review');
    g.open = window.innerWidth >= 1024;
    append(g, mk('summary', null, '展开审稿发现（' + c.length + ' 条）'));
    var h = mk('div', 'gate-fold-body');
    if (c.length > 0) {
      var ul = mk('ul', 'finding-list');
      sortedFindings(c).forEach(function (f) {
        var k = safeDomId(f.id || '');
        var li = mk('li', 'finding-item ' + (f.severity || 'minor'));
        li.id = 'finding-' + k;
        li.setAttribute('tabindex', '-1');
        li.setAttribute('data-finding-id', f.id || '');
        append(li, mk('span', 'fi-id', f.id || '—'), ' ');
        append(li, mk('span', 'badge ' + (f.severity === 'blocker' ? 'danger' : (f.severity === 'major' ? 'warn' : '')), (SEVERITY_LABEL[f.severity] || f.severity || '—') + ' · ' + (FINDING_CAT_LABEL[f.category] || f.category || '—')));
        append(li, ' ');
        var st = mk('span', 'fi-status ' + (f.status || 'open'), findingStatusLabel(a, f));
        append(li, st);
        append(li, mk('p', 'fi-message', localizeFindingEnums(f.message || '')));
        if (f.claimId) {
          var l = claimById(f.claimId);
          var m = mk('p', 'fi-meta', '相关主张：');
          if (l) {
            var jc = mk('button', 'link-btn fi-claim-link', '查看主张 ' + idOrdinal(f.claimId));
            jc.type = 'button';
            jc.setAttribute('data-jump-claim', l.id || f.claimId);
            jc.setAttribute('aria-label', '查看主张 ' + idOrdinal(f.claimId) + '（审稿发现 ' + idOrdinal(f.id) + '）');
            append(m, jc);
            var n = existingEvidenceIds(l);
            if (n.length > 0) {
              append(m, ' · ');
              var je = mk('button', 'link-btn fi-ev-link', '查看证据');
              je.type = 'button';
              je.setAttribute('data-jump-evidence', n[0]);
              je.setAttribute('data-jump-evidence-list', n.join(','));
              je.setAttribute('data-claim-id', l.id || f.claimId);
              je.setAttribute('aria-label', '查看证据：审稿发现 ' + idOrdinal(f.id) + ' → 主张 ' + idOrdinal(l.id));
              append(m, je);
            }
          } else {
            m.appendChild(document.createTextNode(f.claimId + '（未找到）'));
          }
          append(li, m);
        } else {
          append(li, mk('p', 'fi-meta', '未关联主张'));
        }
        if (f.suggestedAction) append(li, mk('p', 'fi-meta', '建议：' + f.suggestedAction));
        if (f.status === 'overridden') append(li, mk('p', 'gd-override', '人工覆盖，不算系统通过'));
        ul.appendChild(li);
      });
      append(h, ul);
    }
    if (e) {
      var i = mk('div', 'model-block');
      i.setAttribute('role', 'note');
      i.setAttribute('aria-label', '模型建议，非证据');
      var nh = mk('h3');
      append(nh, mk('span', 'badge model', '模型建议，非证据'), ' 模型建议 · 待人工判断');
      append(i, nh);
      append(i, mk('p', 'model-note', '以下内容由模型生成，仅作建议，不是证据，需人工核对或证据支持；模型建议不进入阻断计数，不自动解决阻断项。'));
      var j = mk('ul');
      (d.advisory.reviewNotes || []).forEach(function (n) { append(j, mk('li', null, n)); });
      append(i, j);
      append(h, i);
    }
    append(g, h);
    b.appendChild(g);
  }
  function actionFormEl(a, f, b) {
    var c = b && b.action ? b.action : 'accept';
    var d = mk('div', 'f-form');
    d.setAttribute('data-form-for', f.id);
    var e = 'form-error-' + f.id;
    d.setAttribute('data-form-error-id', e);
    if (c === 'override') {
      var l1 = mk('label', null, '覆盖理由（必填；记录为人工覆盖，不算系统通过）');
      l1.setAttribute('for', 'override-reason-' + f.id);
      var ta = mk('textarea');
      ta.id = 'override-reason-' + f.id;
      ta.rows = 2;
      ta.maxLength = 2000;
      ta.setAttribute('aria-describedby', 'override-empty-' + f.id + ' ' + e);
      ta.placeholder = '填写覆盖理由；理由不能为空';
      ta.value = b && b.reason ? b.reason : '';
      append(d, l1, ta);
      var g = mk('p', 'f-form-hint meta', '理由不能为空；人工覆盖，不算系统通过。');
      g.id = 'override-empty-' + f.id;
      append(d, g);
      var h = mk('p', 'f-form-error', '');
      h.id = e;
      append(d, h);
      var i = mk('div', 'f-form-foot');
      var j = mk('button', 'btn sm primary', '确认覆盖');
      j.type = 'button';
      j.setAttribute('data-decision-confirm', f.id);
      j.setAttribute('data-decision-action', 'override');
      j.disabled = !(b && b.reason && b.reason.trim());
      var k = mk('button', 'btn sm', '取消');
      k.type = 'button';
      k.setAttribute('data-decision-cancel', f.id);
      append(i, j, k);
      append(d, i);
    } else if (c === 'edit') {
      var l2 = mk('label', null, '手动改写主张文本（空内容不能保存；保存后生成新草稿版本）');
      l2.setAttribute('for', 'edit-text-' + f.id);
      var l = mk('textarea');
      l.id = 'edit-text-' + f.id;
      l.rows = 3;
      l.maxLength = 4000;
      l.setAttribute('aria-describedby', e);
      l.placeholder = '填写改写后的主张文本';
      l.value = b && b.text ? b.text : '';
      append(d, l2, l);
      var m = mk('p', 'f-form-error', '');
      m.id = e;
      append(d, m);
      var n = mk('div', 'f-form-foot');
      var o = mk('button', 'btn sm primary', '保存改写');
      o.type = 'button';
      o.setAttribute('data-decision-confirm', f.id);
      o.setAttribute('data-decision-action', 'edit');
      o.disabled = !(b && b.text && b.text.trim());
      var p = mk('button', 'btn sm', '取消');
      p.type = 'button';
      p.setAttribute('data-decision-cancel', f.id);
      append(n, o, p);
      append(d, n);
    } else {
      var l3 = mk('label', null, '接受修改理由（选填）');
      l3.setAttribute('for', 'accept-reason-' + f.id);
      var q = mk('textarea');
      q.id = 'accept-reason-' + f.id;
      q.rows = 2;
      q.maxLength = 2000;
      q.placeholder = '可选：记录接受修改的理由';
      q.value = b && b.reason ? b.reason : '';
      append(d, l3, q);
      var r = mk('p', 'f-form-error', '');
      r.id = e;
      append(d, r);
      var s = mk('div', 'f-form-foot');
      var t = mk('button', 'btn sm primary', '确认接受修改');
      t.type = 'button';
      t.setAttribute('data-decision-confirm', f.id);
      t.setAttribute('data-decision-action', 'accept_fix');
      var u = mk('button', 'btn sm', '取消');
      u.type = 'button';
      u.setAttribute('data-decision-cancel', f.id);
      append(s, t, u);
      append(d, s);
    }
    return d;
  }
  function renderDecisionForm(b) {
    var c = byId('decisionForm');
    if (!c) return;
    clear(c);
    var e = b.run;
    syncGatePlacement(e.status === 'waiting_human');
    syncGateJumpUi();
    var g = Array.isArray(b.findings) ? b.findings : [];
    var h = Array.isArray(b.decisions) ? b.decisions : [];
    var i = g.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; });
    var j = byId('gateSummary');
    if (e.status === 'waiting_human') {
      j.textContent = i.length > 0 ? (i.length + ' 项阻断待处理') : '等待人工处理';
      j.className = 'chip warn';
    } else if (e.status === 'done') {
      j.textContent = '人工闸门已完成';
      j.className = 'chip ok';
    } else if (e.status === 'failed') {
      j.textContent = '运行失败';
      j.className = 'chip danger';
    } else {
      j.textContent = '待运行';
      j.className = 'chip';
    }
    if (e.status === 'waiting_human') {
      if (i.length === 0) {
        append(c, mk('p', 'meta', '当前没有待处理的阻断项；若状态仍为等待人工，请重新查看运行状态。'));
        return;
      }
      i.forEach(function (f, d) {
        var l = safeDomId(f.id || '');
        var m = state.decisionDraft[f.id] || { action: 'accept' };
        var n = mk('div', 'decision-item' + (m.action === 'override' ? ' is-override' : ''));
        n.id = 'decision-' + l;
        n.setAttribute('data-decision-for', f.id);
        n.setAttribute('data-finding-id', f.id);
        n.setAttribute('role', 'group');
        n.setAttribute('tabindex', '-1');
        var o = 'decision-head-' + f.id;
        n.setAttribute('aria-labelledby', o);
        var p = claimById(f.claimId);
        var q = p ? p.text : '';
        var r = 'decision-claim-' + f.id;
        n.setAttribute('aria-describedby', r);
        var s = mk('div', 'di-head');
        s.id = o;
        append(s, mk('span', 'badge danger', SEVERITY_LABEL[f.severity] || f.severity), ' ');
        append(s, mk('span', 'fi-id', f.id), ' ');
        append(s, mk('span', 'badge', FINDING_CAT_LABEL[f.category] || f.category || '—'), ' ');
        append(s, mk('span', 'di-status', '待处理'));
        append(n, s);
        var t = mk('p', 'gd-claim');
        var u = mk('span', null, (f.claimId ? '涉及主张 ' + idOrdinal(f.claimId) + '：' : '未关联主张：') + (q || '未提供主张文本'));
        u.id = r;
        append(t, u);
        if (f.claimId && p) {
          var v = mk('button', 'link-btn di-claim-link', '查看主张 ' + idOrdinal(f.claimId));
          v.type = 'button';
          v.setAttribute('data-jump-claim', p.id || f.claimId);
          v.setAttribute('aria-label', '查看主张 ' + idOrdinal(f.claimId) + '（决定 ' + idOrdinal(f.id) + '）');
          append(t, ' ', v);
          var w = existingEvidenceIds(p);
          if (w.length > 0) {
            var x = mk('button', 'link-btn di-ev-link', '查看证据');
            x.type = 'button';
            x.setAttribute('data-jump-evidence', w[0]);
            x.setAttribute('data-jump-evidence-list', w.join(','));
            x.setAttribute('data-claim-id', p.id || f.claimId);
            x.setAttribute('aria-label', '查看证据：决定 ' + idOrdinal(f.id) + ' → 主张 ' + idOrdinal(p.id));
            append(t, ' ', x);
          }
        }
        append(n, t);
        append(n, mk('p', 'di-message', localizeFindingEnums(f.message || '')));
        var y = mk('div', 'f-actions');
        y.setAttribute('role', 'group');
        y.setAttribute('aria-label', '人工决定动作：审稿发现 ' + idOrdinal(f.id));
        [['accept', '接受修改', '接受修改：' + idOrdinal(f.claimId || f.id)],
         ['edit', '手动改写', '手动改写：' + idOrdinal(f.claimId || f.id)],
         ['override', '写理由覆盖', '写理由覆盖：' + idOrdinal(f.claimId || f.id) + ' · 人工覆盖，不算系统通过']].forEach(function (a) {
          var z = mk('button', 'btn sm' + (m.action === a[0] ? ' primary' : ''), a[1]);
          z.type = 'button';
          z.setAttribute('data-gate-action', a[0]);
          z.setAttribute('data-finding', f.id);
          z.setAttribute('aria-label', a[2]);
          z.setAttribute('aria-pressed', m.action === a[0] ? 'true' : 'false');
          y.appendChild(z);
        });
        append(n, y);
        if (m.action === 'accept' || m.action === 'edit' || m.action === 'override') {
          append(n, actionFormEl(b, f, m));
        }
        if (m.action === 'override') {
          append(n, mk('p', 'gd-override', '人工覆盖，不算系统通过'));
        }
        c.appendChild(n);
      });
      return;
    }
    var k = g.filter(function (f) { return f.severity === 'blocker' || h.some(function (d) { return d.findingId === f.id; }); });
    if (k.length === 0) {
      append(c, mk('p', 'meta', e.status === 'done' ? '人工闸门已处理。' : '尚未到达人工闸门。'));
      return;
    }
    var ul = mk('ul', 'decision-list');
    k.forEach(function (f) {
      var a = safeDomId(f.id || '');
      var d = lastDecisionFor(b, f.id);
      var li = mk('li', 'decision-item' + (f.status === 'overridden' ? ' is-override' : ''));
      li.id = 'decision-' + a;
      li.setAttribute('data-decision-record', f.id);
      li.setAttribute('data-finding-id', f.id);
      li.setAttribute('tabindex', '-1');
      var l = mk('div', 'di-head');
      append(l, mk('span', 'badge ' + (f.severity === 'blocker' ? 'danger' : 'warn'), SEVERITY_LABEL[f.severity] || f.severity), ' ');
      append(l, mk('span', 'fi-id', f.id), ' ');
      append(l, mk('span', 'di-status', findingStatusLabel(b, f)));
      append(li, l);
      var m = claimById(f.claimId);
      var n = mk('p', 'gd-claim');
      var o = mk('span', null, '涉及主张 ' + (f.claimId ? idOrdinal(f.claimId) : '—') + '：' + (m && m.text ? m.text : '未提供主张文本'));
      append(n, o);
      if (f.claimId && m) {
        var p = mk('button', 'link-btn di-claim-link', '查看主张 ' + idOrdinal(f.claimId));
        p.type = 'button';
        p.setAttribute('data-jump-claim', m.id || f.claimId);
        p.setAttribute('aria-label', '查看主张 ' + idOrdinal(f.claimId) + '（决定 ' + idOrdinal(f.id) + '）');
        append(n, ' ', p);
        var q = existingEvidenceIds(m);
        if (q.length > 0) {
          var r = mk('button', 'link-btn di-ev-link', '查看证据');
          r.type = 'button';
          r.setAttribute('data-jump-evidence', q[0]);
          r.setAttribute('data-jump-evidence-list', q.join(','));
          r.setAttribute('data-claim-id', m.id || f.claimId);
          r.setAttribute('aria-label', '查看证据：决定 ' + idOrdinal(f.id) + ' → 主张 ' + idOrdinal(m.id));
          append(n, ' ', r);
        }
      }
      append(li, n);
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
    append(c, ul);
  }
  function updateDecisionDraftFromDom(a, b) {
    var c = state.decisionDraft[a] || { action: 'accept', reason: '', text: '' };
    var d = document.querySelector('[data-decision-for="' + a + '"]');
    if (!d) return c;
    var ta = d.querySelector('textarea');
    if (ta) {
      if (c.action === 'edit') c.text = ta.value;
      else c.reason = ta.value;
    }
    if (b) Object.assign(c, b);
    state.decisionDraft[a] = c;
    return c;
  }
  function submitDecision(a, c, d, e) {
    if (!state.runId) return;
    var f = byId('decisionMessage');
    var g = { findingId: a, action: c, actor: 'human:anonymous', reason: d || '' };
    if (c === 'edit') {
      if (!e || !String(e).trim()) {
        var h = document.querySelector('[data-decision-for="' + a + '"]');
        var i = h ? h.querySelector('.f-form-error') : null;
        if (i) i.textContent = '内容不能为空：请填写手动改写文本后保存。';
        return;
      }
      g.editedText = String(e);
    }
    if (f) f.textContent = '正在提交人工决定…';
    var j = document.querySelectorAll('[data-decision-confirm="' + a + '"]');
    j.forEach(function (b) { b.disabled = true; });
    api('/api/runs/' + encodeURIComponent(state.runId) + '/decisions', { method: 'POST', body: { decisions: [g] } }).then(function (res) {
      if (!res.ok) {
        var k = res.json && res.json.error ? res.json.error : { code: 'HTTP_' + res.status, message: res.text || '提交失败' };
        if (f) f.textContent = '提交失败：' + k.code + ' — ' + k.message;
        var l = document.querySelector('[data-decision-for="' + a + '"]');
        var m = l ? l.querySelector('.f-form-error') : null;
        if (m) m.textContent = k.message || k.code;
        j.forEach(function (b) { b.disabled = false; });
        refreshRun();
        return;
      }
      delete state.decisionDraft[a];
      var n = res.json && res.json.status === 'done';
      var o = c === 'override' ? '已记录为人工覆盖，不算系统通过' : (c === 'edit' ? '已手动改写' : '已接受修改');
      toast(o);
      if (f) f.textContent = o + (n ? '；人工闸门已完成' : '；仍有待处理阻断项');
      pushEventLog(-1, '人工决定：' + a + ' · ' + (ACTION_LABEL[c] || c) + (c === 'override' ? ' · 人工覆盖，不算系统通过' : ''), 'evt');
      if (res.json && Array.isArray(res.json.findings)) {
        state.snapshot.findings = res.json.findings;
      }
      if (res.json && Array.isArray(res.json.decisions)) {
        state.snapshot.decisions = res.json.decisions;
      }
      if (res.json && res.json.replay) state.snapshot.replay = res.json.replay;
      refreshRun();
    }).catch(function () {
      if (f) f.textContent = '提交失败（网络错误）。';
      j.forEach(function (b) { b.disabled = false; });
    });
  }
  function handleDecisionClick(ev) {
    var target = ev.target.closest ? ev.target.closest('[data-gate-action], [data-decision-confirm], [data-decision-cancel]') : null;
    if (!target || !state.snapshot || !state.snapshot.run) return;
    var a = target.getAttribute('data-finding') || target.getAttribute('data-decision-confirm') || target.getAttribute('data-decision-cancel');
    if (!a) return;
    if (target.hasAttribute('data-gate-action')) {
      var b = target.getAttribute('data-gate-action');
      var c = state.decisionDraft[a] || { action: 'accept', reason: '', text: '' };
      updateDecisionDraftFromDom(a);
      c.action = b;
      state.decisionDraft[a] = c;
      var d = document.querySelector('[data-decision-for="' + a + '"]');
      var e = d ? d.querySelector('textarea') : null;
      if (e) { if (c.action === 'edit') c.text = e.value; else c.reason = e.value; }
      renderDecisionForm(state.snapshot);
      var f = document.querySelector('[data-decision-for="' + a + '"]');
      var g = f ? f.querySelector('textarea, [data-decision-confirm]') : null;
      if (g) g.focus();
      return;
    }
    if (target.hasAttribute('data-decision-cancel')) {
      if (state.decisionDraft[a]) state.decisionDraft[a].action = 'accept';
      renderDecisionForm(state.snapshot);
      var h = document.querySelector('[data-gate-action="accept"][data-finding="' + a + '"]');
      if (h) h.focus();
      return;
    }
    if (target.hasAttribute('data-decision-confirm')) {
      var i = target.getAttribute('data-decision-action');
      var j = target.closest('.decision-item');
      var ta = j ? j.querySelector('textarea') : null;
      var k = ta ? ta.value : '';
      if (i === 'override' && !k.trim()) {
        var l = j ? j.querySelector('.f-form-error') : null;
        if (l) l.textContent = '内容不能为空：请填写覆盖理由后确认。';
        if (ta) ta.focus();
        return;
      }
      if (i === 'edit' && !k.trim()) {
        var m = j ? j.querySelector('.f-form-error') : null;
        if (m) m.textContent = '内容不能为空：请填写手动改写文本后保存。';
        if (ta) ta.focus();
        return;
      }
      submitDecision(a, i, i === 'edit' ? '' : k, i === 'edit' ? k : undefined);
    }
  }
  function handleDecisionInput(ev) {
    if (!ev.target || ev.target.tagName !== 'TEXTAREA') return;
    var a = ev.target.closest ? ev.target.closest('.decision-item') : null;
    if (!a) return;
    var b = a.getAttribute('data-finding-id');
    var c = a.querySelector('[data-decision-confirm]');
    var d = c ? c.getAttribute('data-decision-action') : '';
    if (c) c.disabled = Boolean((d === 'override' || d === 'edit') && !ev.target.value.trim());
    var e = state.decisionDraft[b] || { action: 'accept', reason: '', text: '' };
    if (d === 'edit') e.text = ev.target.value; else e.reason = ev.target.value;
    state.decisionDraft[b] = e;
    if (ev.target.value.trim()) {
      var f = a.querySelector('.f-form-error');
      if (f) f.textContent = '';
    }
  }
  function syncGateFolds() {
    var a = window.innerWidth >= 1024;
    var b = document.querySelectorAll('[data-gate-fold]');
    b.forEach(function (d) {
      var c = false;
      if (state.crosslink && (state.crosslink.kind === 'claim' || state.crosslink.kind === 'finding')) {
        var e = state.crosslink.kind === 'claim' ? 'claim-' : 'finding-';
        var target = byId(e + safeDomId(state.crosslink.primaryId));
        if (target && d.contains(target)) c = true;
      }
      d.open = a || c;
    });
  }
  var EXPORT_FILES_ORDER = ['research-dossier.md', 'run-bundle.json', 'cloud-supplement.json'];
  var EXPORT_REPLAY_LABEL = { consistent: '回放一致', inconsistent: '回放不一致', failed: '回放失败', not_checked: '回放未检查' };
  function fmtVal(a) { return a === null || a === undefined || a === '' ? '—' : String(a); }
  function fmtNumEn(n) { var v = Number(n); return isFinite(v) ? v.toLocaleString('en-US') : '—'; }
  function fmtExportTime(a) {
    if (!a) return '—';
    var d = new Date(a);
    if (isNaN(d.getTime())) return String(a);
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '/' + p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function fmtBytes(n) { return Number(n) >= 0 ? fmtNumEn(n) + ' B' : '—'; }
  function fmtChars(n) { return Number(n) >= 0 ? fmtNumEn(n) + ' 字符' : '—'; }
  function exportEligible(a) {
    if (!a || !a.run || a.run.status !== 'done') return false;
    return !(a.findings || []).some(function (f) { return f.severity === 'blocker' && f.status === 'open'; });
  }
  function focusablesIn(a) {
    if (!a) return [];
    return Array.prototype.slice.call(a.querySelectorAll('button, input, select, textarea, a[href], pre[tabindex], [tabindex]:not([tabindex="-1"])'))
      .filter(function (el) { return !el.disabled && !el.hidden && el.getClientRects().length > 0; });
  }
  function trapExportModalTab(a, ev) {
    var b = focusablesIn(a);
    if (b.length === 0) { ev.preventDefault(); return; }
    var c = b[0]; var d = b[b.length - 1]; var f = document.activeElement;
    var g = b.indexOf(f); var h;
    if (g === -1) h = ev.shiftKey ? d : c;
    else if (ev.shiftKey) h = g === 0 ? d : b[g - 1];
    else h = g === b.length - 1 ? c : b[g + 1];
    ev.preventDefault();
    try { h.focus({ preventScroll: true }); } catch (e) { try { h.focus(); } catch (e2) {} }
  }
  function openExportConfirm() {
    if (state.exportBusy) return;
    var a = state.snapshot;
    if (!a || !exportEligible(a)) return;
    state.exportPreviewBusy = false;
    state.exportPreviewData = null;
    setText('exportPreviewState', '');
    var b = byId('exportPreviewError');
    if (b) { b.hidden = true; clear(b); }
    var c = clientUnresolvedGaps(a);
    setText('exportConfirmGapsTitle', c.length > 0 ? '未解决缺口（' + c.length + ' 项）' : '未发现未解决缺口');
    var d = byId('exportConfirmGaps');
    if (d) {
      clear(d);
      d.setAttribute('data-gap-count', String(c.length));
      if (c.length > 0) append(d, gapsListEl(c));
    }
    setText('exportConfirmGapsNote', c.length > 0 ? '以下缺口会在导出中公开披露，不会被隐藏或改写。' : '未发现未解决缺口。');
    var f = Boolean(a.llm && a.llm.advisory) || c.some(function (g) { return String(g.type || '').indexOf('模型建议') >= 0; });
    setText('exportConfirmModel', f
      ? '模型建议（非证据）：仅作草稿/审稿提示，不进入证据链；明细仅在 cloud-supplement.json 留痕。'
      : '本次未包含模型建议。');
    var h = a.run || {};
    if (h.degraded === true) {
      var i = (Array.isArray(h.degradeReasons) ? h.degradeReasons : []).map(function (r) { return DEGRADE_LABEL[r] || r; });
      setText('exportConfirmDegrade', '本次为降级运行（' + i.length + ' 项原因）；降级说明会随导出披露。' + (i.length > 0 ? ' ' + i.join('；') : ''));
    } else {
      setText('exportConfirmDegrade', '本次未标记降级。');
    }
    var j = byId('exportConfirmModal');
    if (j) j.hidden = false;
    state.exportConfirmOpen = true;
    setAppModalInert(true);
    var k = byId('btnExportConfirmCancel');
    if (k) setTimeout(function () { try { k.focus({ preventScroll: true }); } catch (e) { try { k.focus(); } catch (e2) {} } }, 0);
  }
  function closeExportConfirm(a) {
    var c = byId('exportConfirmModal');
    if (c) c.hidden = true;
    state.exportConfirmOpen = false;
    setAppModalInert(state.exportPreviewModalOpen);
    if (!a) {
      var b = byId('btnCloudExport');
      if (b) { try { b.focus({ preventScroll: true }); } catch (e) { try { b.focus(); } catch (e2) {} } }
    }
  }
  function showExportError(a) {
    var b = byId('exportError');
    if (!b) return;
    clear(b);
    append(b, mk('span', 'export-error-text', a));
    var c = mk('button', 'btn sm', '重试导出');
    c.type = 'button';
    c.id = 'btnExportRetry';
    c.setAttribute('data-retry-export', '');
    c.addEventListener('click', function () { openExportConfirm(); });
    append(b, c);
    b.hidden = false;
    announce(a);
    try { c.focus({ preventScroll: true }); } catch (e) { try { c.focus(); } catch (e2) {} }
  }
  function confirmExport() {
    if (state.exportBusy) return;
    if (!exportEligible(state.snapshot)) return;
    closeExportConfirm(true);
    state.exportBusy = true;
    var a = byId('btnCloudExport');
    if (a) a.disabled = true;
    var b = byId('exportSection');
    if (b) b.setAttribute('aria-busy', 'true');
    setText('exportMessage', '正在导出并复核…');
    var c = byId('exportError');
    if (c) { c.hidden = true; clear(c); }
    var d = clientUnresolvedGaps(state.snapshot).length;
    setTimeout(function () {
    api('/api/runs/' + encodeURIComponent(state.runId) + '/export', { method: 'POST', body: {} }).then(function (res) {
      state.exportBusy = false;
      if (b) b.setAttribute('aria-busy', 'false');
      if (a) a.disabled = false;
      if (!res.ok) {
        var f = res.json && res.json.error ? res.json.error : { code: 'HTTP_' + res.status, message: res.text || '导出失败' };
        setText('exportMessage', '');
        showExportError('导出失败：' + f.code + ' — ' + f.message);
        pushEventLog(-1, '导出失败：' + f.code, 'err');
        return;
      }
      state.exportUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
      state.exportUrls = [];
      state.lastExport = {
        runId: state.runId,
        exportedAt: res.json.exportedAt,
        files: res.json.files || {},
        hashes: res.json.hashes || {},
        degraded: Boolean(res.json.degraded)
      };
      setText('exportMessage', '导出完成：' + fmtExportTime(res.json.exportedAt) + '（未解决缺口 ' + d + ' 项，来源/降级见补充文件' + (res.json.degraded ? '，本次为降级运行' : '') + '）');
      if (c) { c.hidden = true; clear(c); }
      pushEventLog(-1, '导出完成：3 个文件', 'evt');
      renderExportSummary(state.snapshot);
      renderExportFiles();
      renderWbReplayBox(state.snapshot);
      updateWbCounts();
      openWorkbench('artifacts');
      announce('导出完成，已在产物页签显示 3 个文件');
      refreshRun();
      var g = document.activeElement;
      var h = Boolean(g && g.closest && g.closest('#workbench'));
      if (!h && a && a.isConnected && !a.disabled) {
        try { a.focus({ preventScroll: true }); } catch (e) { try { a.focus(); } catch (e2) {} }
      }
    }).catch(function () {
      state.exportBusy = false;
      if (b) b.setAttribute('aria-busy', 'false');
      if (a) a.disabled = false;
      setText('exportMessage', '');
      showExportError('导出失败：网络错误，未生成文件。请检查连接后重试。');
    });
    }, 120);
  }
  function renderExportSummary(a) {
    var b = byId('exportSummaryBar');
    if (!b) return;
    var c = (state.lastExport && state.lastExport.exportedAt ? state.lastExport : null) || (a && a.export && a.export.exportedAt ? a.export : null);
    if (!c) { b.hidden = true; clear(b); b.removeAttribute('data-exported-at'); b.removeAttribute('data-gap-count'); b.removeAttribute('data-file-count'); return; }
    var d = c.files ? Object.keys(c.files).length : 0;
    var e = a && Array.isArray(a.unresolvedGaps) ? a.unresolvedGaps.length : (a ? clientUnresolvedGaps(a).length : null);
    var f = Boolean(c.degraded);
    var g = '上次导出：' + fmtExportTime(c.exportedAt) + ' · ' + d + ' 个文件 · ' + (e === null ? '未解决缺口数不可用' : '未解决缺口 ' + e + ' 项') + (f ? ' · 含降级说明' : '');
    b.textContent = g;
    b.hidden = false;
    b.setAttribute('data-exported-at', String(c.exportedAt || ''));
    if (e === null) b.removeAttribute('data-gap-count'); else b.setAttribute('data-gap-count', String(e));
    b.setAttribute('data-file-count', String(d));
  }
  function copyTextToClipboard(a) {
    return new Promise(function (b, c) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(a).then(b, c);
        } else c(new Error('clipboard_unavailable'));
      } catch (e) { c(e); }
    });
  }
  function handleCopyHash(a, b, c, d) {
    if (!d) {
      b.textContent = '复制失败';
      announce('复制失败，请手动选择上方哈希复制');
      return;
    }
    if (state.exportCopyTimers[a]) { clearTimeout(state.exportCopyTimers[a]); delete state.exportCopyTimers[a]; }
    copyTextToClipboard(d).then(function () {
      b.textContent = '已复制';
      var f = c.querySelector('.ef-copy-error');
      if (f) f.remove();
      announce('已复制 ' + a + ' 的 SHA-256 哈希');
      state.exportCopyTimers[a] = setTimeout(function () {
        if (b.isConnected) b.textContent = '复制哈希';
        delete state.exportCopyTimers[a];
      }, 2000);
      try { b.focus({ preventScroll: true }); } catch (e) {}
    }).catch(function () {
      b.textContent = '复制失败';
      var f = c.querySelector('.ef-copy-error');
      if (f) f.remove();
      var g = mk('div', 'ef-copy-error', '复制失败，请手动选择上方哈希复制');
      g.setAttribute('role', 'status');
      var ta = document.createElement('textarea');
      ta.className = 'ef-copy-fallback';
      ta.readOnly = true;
      ta.rows = 2;
      ta.value = d;
      ta.setAttribute('aria-label', '手动复制 SHA-256 哈希：' + a);
      g.appendChild(ta);
      c.appendChild(g);
      announce('复制失败，请手动选择上方哈希复制');
      try { b.focus({ preventScroll: true }); } catch (e) {}
    });
  }
  function renderExportFiles() {
    var a = byId('exportFiles');
    if (!a) return;
    clear(a);
    var b = state.lastExport;
    if (!b) {
      var c = state.snapshot && state.snapshot.export;
      if (c && c.exportedAt && c.files) {
        EXPORT_FILES_ORDER.filter(function (n) { return c.files[n]; }).forEach(function (g) {
          var h = c.files[g] || {};
          var i = mk('div', 'export-file');
          append(i, mk('div', 'ef-name', g));
          append(i, mk('div', 'ef-facts', '导出时间 ' + fmtExportTime(c.exportedAt) + ' · 大小 ' + fmtBytes(h.bytes) + ' · 字符数 —'));
          append(i, mk('div', 'ef-hash', 'SHA-256 ' + fmtVal(h.sha256)));
          append(i, mk('p', 'meta', '需重新导出后预览或下载'));
          a.appendChild(i);
        });
      }
      updateWbCounts();
      return;
    }
    var d = b.files || {};
    var e = b.hashes || {};
    var f = EXPORT_FILES_ORDER.filter(function (n) { return Object.prototype.hasOwnProperty.call(d, n); });
    Object.keys(d).forEach(function (n) { if (f.indexOf(n) < 0) f.push(n); });
    f.forEach(function (g) {
      var content = d[g];
      var h = typeof content === 'string';
      var i = e[g] || {};
      var bytes = i.bytes !== undefined && i.bytes !== null ? Number(i.bytes) : (h ? new TextEncoder().encode(content).length : undefined);
      var chars = h ? content.length : undefined;
      var j = i.sha256 ? String(i.sha256) : '';
      var k = mk('div', 'export-file');
      k.setAttribute('data-export-file', g);
      append(k, mk('div', 'ef-name', g));
      append(k, mk('div', 'ef-facts', '导出时间 ' + fmtExportTime(b.exportedAt) + ' · 大小 ' + fmtBytes(bytes) + ' · 字符数 ' + fmtChars(chars)));
      append(k, mk('div', 'ef-hash', 'SHA-256 ' + (j || '哈希不可用')));
      var l = mk('div', 'ef-actions');
      if (g === 'research-dossier.md') {
        var pv = mk('button', 'btn sm', '预览研究档案（只读）');
        pv.type = 'button';
        pv.setAttribute('data-preview-file', g);
        pv.setAttribute('aria-label', '预览研究档案（只读）：' + g);
        pv.disabled = !h;
        if (!h) pv.title = '需重新导出后预览或下载';
        pv.addEventListener('click', function () { if (h) openExportPreview(pv, g); });
        append(l, pv);
      }
      var cp = mk('button', 'btn sm', '复制哈希');
      cp.type = 'button';
      cp.setAttribute('data-copy-hash', g);
      cp.setAttribute('aria-label', '复制 SHA-256 哈希：' + g);
      cp.disabled = !j;
      cp.addEventListener('click', function () { handleCopyHash(g, cp, k, j); });
      append(l, cp);
      var dl = mk('button', 'btn sm', '下载 ' + g);
      dl.type = 'button';
      dl.setAttribute('data-download-file', g);
      dl.setAttribute('aria-label', '下载 ' + g);
      dl.disabled = !h;
      if (!h) dl.title = '需重新导出后预览或下载';
      else dl.addEventListener('click', function () { downloadTextFile(g, content); });
      append(l, dl);
      k.appendChild(l);
      if (g !== 'research-dossier.md' && h) append(k, mk('p', 'meta', 'JSON 仅提供下载与哈希'));
      a.appendChild(k);
    });
    updateWbCounts();
  }
  function renderPreviewHashes(a, b, c) {
    var d = byId('exportPreviewHashes');
    if (!d) return;
    clear(d);
    var e = a || {};
    var f = EXPORT_FILES_ORDER.filter(function (n) { return Object.prototype.hasOwnProperty.call(e, n); });
    Object.keys(e).forEach(function (n) { if (f.indexOf(n) < 0) f.push(n); });
    if (f.length === 0) { append(d, mk('p', 'meta', '哈希不可用')); return; }
    f.forEach(function (n) {
      var g = e[n] || {}, h = (b && b[n]) || {};
      var i = mk('div', 'preview-hash-row');
      append(i, mk('span', 'preview-hash-name', n));
      var bytes = g.bytes !== undefined && g.bytes !== null ? g.bytes : h.bytes;
      append(i, mk('span', 'preview-hash-val', 'SHA-256 ' + (g.sha256 || '哈希不可用') + ' · ' + fmtBytes(bytes) + (h.chars !== undefined && h.chars !== null ? ' · ' + fmtChars(h.chars) : '')));
      var cp = mkBtn('复制哈希', '', { 'data-copy-preview-hash': n, 'aria-label': '复制 SHA-256 哈希：' + n });
      cp.disabled = !g.sha256;
      cp.addEventListener('click', function () { handleCopyHash(n, cp, i, g.sha256 || ''); });
      append(i, cp);
      d.appendChild(i);
    });
  }

  function openExportPreviewData(a) {
    a = a || {};
    var b = a.name || 'research-dossier.md';
    var content = typeof a.content === 'string' ? a.content : '';
    var chars = content.length;
    state.exportPreviewFile = b;
    state.exportPreviewTrigger = a.trigger || document.activeElement;
    state.exportPreviewPreExport = Boolean(a.preExport);
    setText('exportPreviewMeta', b + ' · 共 ' + fmtNumEn(chars) + ' 字符 · 纯文本显示：不执行 HTML，不加载外部链接、图片或字体。');
    var c = byId('exportPreviewTruncNote');
    if (c) {
      if (chars > 200000) {
        c.hidden = false;
        c.textContent = '文件较大（共 ' + fmtNumEn(chars) + ' 字符），预览仅显示前 200,000 字符；完整内容请下载原文件。';
      } else { c.hidden = true; c.textContent = ''; }
    }
    renderPreviewHashes(a.hashes || {}, a.files || null, b);
    var pre = byId('exportPreviewText');
    if (pre) pre.textContent = chars > 200000 ? content.slice(0, 200000) : content;
    var d = byId('exportPreviewModal');
    if (d) d.hidden = false;
    state.exportPreviewModalOpen = true;
    setAppModalInert(true);
    setTimeout(function () { if (pre) { try { pre.focus({ preventScroll: true }); } catch (e) { try { pre.focus(); } catch (e2) {} } } }, 0);
  }
  function openExportPreview(a, b) {
    var c = state.lastExport;
    if (!c || !c.files || typeof c.files[b] !== 'string') return;
    openExportPreviewData({ name: b, content: c.files[b], hashes: c.hashes || {}, files: null, trigger: a, preExport: false });
  }
  function closeExportPreview() {
    var a = byId('exportPreviewModal');
    if (a) a.hidden = true;
    state.exportPreviewModalOpen = false;
    state.exportPreviewFile = null;
    state.exportPreviewPreExport = false;
    setAppModalInert(state.exportConfirmOpen);
    var b = state.exportPreviewTrigger;
    state.exportPreviewTrigger = null;
    if (b && b.isConnected) { try { b.focus({ preventScroll: true }); } catch (e) { try { b.focus(); } catch (e2) {} } }
    else if (state.exportConfirmOpen) {
      var cb = byId('btnExportPreview');
      if (cb) { try { cb.focus({ preventScroll: true }); } catch (e3) { try { cb.focus(); } catch (e4) {} } }
    }
  }
  function showExportPreviewError(a) {
    var b = byId('exportPreviewError');
    if (!b) return;
    clear(b);
    append(b, mk('span', 'export-error-text', a));
    var c = mk('button', 'btn sm', '重试预览');
    c.type = 'button';
    c.id = 'btnExportPreviewRetry';
    c.addEventListener('click', loadExportPreview);
    append(b, c);
    b.hidden = false;
    announce(a);
    try { c.focus({ preventScroll: true }); } catch (e) { try { c.focus(); } catch (e2) {} }
  }
  function loadExportPreview() {
    if (state.exportPreviewBusy || !exportEligible(state.snapshot)) return;
    state.exportPreviewBusy = true;
    var a = byId('btnExportPreview');
    if (a) a.disabled = true;
    setText('exportPreviewState', '正在生成只读预览…');
    var b = byId('exportPreviewError');
    if (b) { b.hidden = true; clear(b); }
    function fail(c) {
      state.exportPreviewBusy = false;
      if (a) a.disabled = false;
      setText('exportPreviewState', '');
      showExportPreviewError(c);
    }
    api('/api/runs/' + encodeURIComponent(state.runId) + '/export', { method: 'POST', body: { preview: true } }).then(function (res) {
      if (!res.ok) {
        var c = res.json && res.json.error ? res.json.error : { code: 'HTTP_' + res.status, message: res.text || '预览失败' };
        fail('预览失败：' + c.code + ' — ' + c.message);
        return;
      }
      var d = res.json || {};
      var md = d.markdown && typeof d.markdown['research-dossier.md'] === 'string' ? d.markdown['research-dossier.md'] : '';
      if (!md || !d.hashes) { fail('预览失败：缺少预览或哈希'); return; }
      state.exportPreviewBusy = false;
      if (a) a.disabled = false;
      setText('exportPreviewState', '');
      state.exportPreviewData = d;
      openExportPreviewData({ name: 'research-dossier.md', content: md, hashes: d.hashes, files: d.files || null, trigger: a, preExport: true });
    }).catch(function () { fail('预览失败：网络错误'); });
  }

  function replayTimelineEvents(s) {
    var o = [], c = {};
    ((s && Array.isArray(s.session)) ? s.session : []).forEach(function (e) {
      if (e && Number.isInteger(e.seq) && !c[e.seq]) { c[e.seq] = 1; o.push({ seq: e.seq, text: formatSessionEventText(e) }); }
    });
    if (!o.length) (state.eventLog || []).forEach(function (e) {
      if (Number(e.seq) >= 0 && !c[e.seq]) { c[e.seq] = 1; o.push({ seq: Number(e.seq), text: e.text }); }
    });
    return o.sort(function (a, b) { return a.seq - b.seq; });
  }
  function replayCycle(a) {
    var sn = state.snapshot, ev = replayTimelineEvents(sn), ks = [];
    if (!sn) return;
    if (ev.length) ks.push('trace');
    if ((sn.evidenceCards || []).length) ks.push('evidence');
    if ((sn.claims || []).length) ks.push('claims');
    if (!ks.length) return announce('尚无可定位的回放目标');
    var i = state.replayTargetIdx;
    if (!(i >= -1 && i < ks.length)) i = a > 0 ? -1 : 0;
    i = (i + a + ks.length) % ks.length;
    state.replayTargetIdx = i;
    var k = ks[i];
    locateFromReplay(k);
    setBackBar({ kind: 'replay', id: 'replay' });
    var el = k === 'trace' ? (document.querySelector('#streamLog .line') || byId('streamLog')) : (k === 'evidence' ? document.querySelector('#sourcesList .evidence-card') : document.querySelector('#claimsList .claim-item'));
    if (el) { clearCrosslinkHighlight(); if (k === 'claims') el.classList.add('is-crosslink-target'); else markCrosslinkTarget(el, k === 'evidence' ? 'card' : 'el'); goEl(el); }
    announce('第 ' + (i + 1) + ' / ' + ks.length + ' 个回放目标 · ' + ({ trace: '运行轨迹', evidence: '证据卡', claims: '主张' }[k]) + (k === 'trace' ? '（第 ' + ev[0].seq + ' 条事件）' : ''));
  }
  function renderWbReplayBox(a) {
    var c = byId('wbReplayBox');
    if (!c) return;
    clear(c);
    var f = a && a.replay;
    if (!f) { c.hidden = true; return; }
    c.hidden = false;
    var g = f.status || 'not_checked';
    var h = EXPORT_REPLAY_LABEL[g] || '回放未检查';
    var i = mk('div', 'wbr-head');
    append(i, mk('h3', 'wbr-title', '回放记录（只读）'));
    append(i, mk('span', 'chip ' + (g === 'consistent' ? 'ok' : (g === 'inconsistent' || g === 'failed' ? 'warn' : '')), h));
    c.appendChild(i);
    append(c, mk('p', 'meta wbr-summary',
      '对比产物 ' + fmtVal(f.comparedArtifacts) + ' · 事件 ' + fmtVal(f.comparedEvents) +
      ' · 主张 ' + fmtVal(f.comparedClaims) + ' · 发现 ' + fmtVal(f.comparedFindings) +
      ' · 决定 ' + fmtVal(f.comparedDecisions) + ' · 检查点 ' + fmtVal(f.checkpointsChecked)));
    append(c, mk('p', 'meta wbr-desc', '由服务端在完成时同环境复算并持久化；只读，不会修改当前运行的证据、主张、决定或导出。' + (f.note ? ' ' + f.note : '')));
    var toggle = mk('button', 'btn sm wbr-toggle', state.wbReplayOpen ? '收起回放详情' : '查看回放详情');
    toggle.type = 'button';
    toggle.setAttribute('data-wb-replay-toggle', '');
    toggle.setAttribute('aria-expanded', state.wbReplayOpen ? 'true' : 'false');
    toggle.setAttribute('aria-controls', 'wbReplayDetail');
    toggle.addEventListener('click', function () {
      state.wbReplayOpen = !state.wbReplayOpen;
      renderWbReplayBox(state.snapshot);
      var nt = byId('wbReplayBox') ? byId('wbReplayBox').querySelector('[data-wb-replay-toggle]') : null;
      if (nt) { try { nt.focus({ preventScroll: true }); } catch (e) { try { nt.focus(); } catch (e2) {} } }
    });
    c.appendChild(toggle);
    if (state.wbReplayOpen) {
      var j = mk('div', 'wbr-detail');
      j.id = 'wbReplayDetail';
      var k = a.run || {};
      append(j, mk('p', 'meta', '运行 ID：' + fmtVal(k.id) + ' · 完成时间：' + fmtExportTime(k.completedAt || k.finishedAt || k.updatedAt || '') + ' · 引擎版本：' + fmtVal(k.engineVersion)));
      append(j, mk('p', 'meta', '回放模式：' + (f.mode === 'same_environment' ? '同环境确定性回放' : fmtVal(f.mode)) + ' · 回放说明：' + fmtVal(f.note)));
      if (g === 'not_checked') {
        append(j, mk('p', 'meta', '回放未检查（运行尚未完成或未生成回放校验）'));
      } else {
        var l = Array.isArray(f.differences) ? f.differences : [];
        if (l.length === 0) append(j, mk('p', 'meta', '未发现差异'));
        else {
          var ul = mk('ul', 'wbr-diff-list');
          l.slice(0, 8).forEach(function (d) {
            var b = typeof d === 'string' ? d : (d && d.path ? d.path : JSON.stringify(d));
            ul.appendChild(mk('li', null, b));
          });
          append(j, ul);
          if (l.length > 8) append(j, mk('p', 'meta', '另有 ' + (l.length - 8) + ' 处差异，详见 run-bundle.json / cloud-supplement.json'));
        }
      }
      var m = replayTimelineEvents(a);
      append(j, mk('h4', 'wbr-tl-title', '真实事件时间线（' + m.length + ' 条）'));
      if (!m.length) append(j, mk('p', 'meta wbr-tl-empty', '尚无运行事件（不生成占位事件）'));
      else {
        var ol = mk('ol', 'wbr-timeline'); ol.id = 'wbReplayTimeline';
        m.forEach(function (x) {
          var li = mk('li', 'wbr-tl-item'); li.setAttribute('data-replay-seq', '' + x.seq);
          append(li, mk('span', 'wbr-tl-seq', '#' + x.seq), ' ', mk('span', 'wbr-tl-text', x.text));
          li.appendChild(mkBtn('定位', 'link-btn', { 'data-replay-seq-locate': '' + x.seq }));
          ol.appendChild(li);
        });
        append(j, ol);
      }
      c.appendChild(j);
    }
    var n = mk('div', 'wbr-locators');
    var o = a.evidenceCards ? a.evidenceCards.length : 0;
    var p = a.claims ? a.claims.length : 0;
    [{ kind: 'trace', label: '查看运行轨迹' }, { kind: 'evidence', label: '查看证据（' + o + '）' }, { kind: 'claims', label: '查看主张（' + p + '）' }].forEach(function (d) {
      var b = mk('button', 'btn sm', d.label);
      b.type = 'button';
      b.setAttribute('data-replay-locate', d.kind);
      b.setAttribute('aria-label', d.label);
      b.addEventListener('click', function () { locateFromReplay(d.kind); });
      append(n, b);
    });
    c.appendChild(n);
  }
  function locateFromReplay(a) {
    if (!(state.wbBackStack || []).length) wbPush('replay', 'replay');
    if (a === 'trace' || a === 'evidence') {
      wbPush(a, a);
      var b = isWbOverlayViewport();
      var c = b ? state.wbDrawerOpen : state.wbOpen;
      if (!c) {
        openWorkbench(a, { opener: byId('btnWbToggle'), keepReturnFocus: true, skipDrawerFocus: true });
      } else {
        state.wbTab = a;
        renderWorkbench();
      }
      var panel = byId('wbPanel');
      if (panel) panel.scrollTop = 0;
      var hl = a === 'trace' ? document.querySelector('#streamLog .line') : document.querySelector('#sourcesList .evidence-card');
      if (hl) { clearCrosslinkHighlight(); state.crosslink = null; markCrosslinkTarget(hl, a === 'evidence' ? 'card' : 'el'); }
      setBackBar(null);
      var d = byId(a === 'trace' ? 'wbTabTrace' : 'wbTabEvidence');
      if (d) { try { d.focus({ preventScroll: true }); } catch (e) { try { d.focus(); } catch (e2) {} } }
      if (a === 'trace') announce('已定位到运行轨迹');
      else announce('已定位到证据卡（' + (((state.snapshot && state.snapshot.evidenceCards) || []).length) + ' 张）');
      return;
    }
    if (a === 'claims') {
      wbPush('claim', 'claims');
      if (isWbOverlayViewport()) closeWorkbench({ restoreFocus: false });
      var f = byId('gateClaims');
      var g = document.querySelector('[data-gate-fold="claim"]');
      if (g) g.open = true;
      var h = byId('main');
      if (f && h) {
        var i = f.getBoundingClientRect().top - h.getBoundingClientRect().top;
        h.scrollTop += i - 8;
      }
      var j = document.querySelector('#claimsList .claim-item');
      if (j) {
        j.classList.add('is-crosslink-target');
        if (!j.hasAttribute('tabindex')) j.setAttribute('tabindex', '-1');
        try { j.focus({ preventScroll: true }); } catch (e) { try { j.focus(); } catch (e2) {} }
      }
      var m = state.snapshot && state.snapshot.claims ? state.snapshot.claims.length : 0;
      announce('已定位到主张列表（' + m + ' 条）');
    }
  }
  function updateArtifactsHint(a) {
    var el = byId('artifactsEmptyText');
    if (!el) return;
    var b = a && a.run;
    if (b && b.status === 'done') {
      el.textContent = '尚未导出。在「导出与回放」中确认导出后，research-dossier.md / run-bundle.json / cloud-supplement.json 会显示在这里，可预览 Markdown 原文并复制完整 SHA-256 哈希。';
    } else if (b && b.status === 'failed' && b.error && b.error.code === 'INSUFFICIENT_EVIDENCE') {
      el.textContent = '未检索到可核验来源：本次没有生成可导出档案，也未生成伪造导出。';
    } else {
      el.textContent = '尚未导出。完成人工闸门后，在「导出与回放」中确认导出 research-dossier.md / run-bundle.json / cloud-supplement.json。';
    }
  }
  function renderReplayExport(a) {
    var b = byId('replayChip');
    var c = byId('replaySummary');
    var d = byId('btnCloudExport');
    var e = a.run;
    var f = a.replay;
    if (f) {
      b.textContent = EXPORT_REPLAY_LABEL[f.status] || ('回放' + (REPLAY_STATUS_LABEL[f.status] || f.status));
      b.className = 'chip ' + (f.status === 'consistent' ? 'ok' : 'warn');
      c.textContent = '回放状态：' + (REPLAY_STATUS_LABEL[f.status] || f.status) + '；对比产物 ' + (f.comparedArtifacts || 0) + '、事件 ' + (f.comparedEvents || 0) + '、主张 ' + (f.comparedClaims || 0) + '、发现 ' + (f.comparedFindings || 0) + '、决定 ' + (f.comparedDecisions || 0) + '、检查点 ' + (f.checkpointsChecked || 0) + '。' + (f.note || '');
    } else {
      b.textContent = '未校验';
      b.className = 'chip';
      c.textContent = '完成后可导出 research-dossier.md / run-bundle.json / cloud-supplement.json；导出包含真实来源、未解决缺口与降级说明。';
    }
    d.disabled = !exportEligible(a) || state.exportBusy;
    d.setAttribute('aria-describedby', 'exportGaps');
    var g = byId('btnOpenReplay');
    if (g) g.disabled = !f;
    updateArtifactsHint(a);
    renderExportSummary(a);
    renderWbReplayBox(a);
    if (!state.exportPreviewModalOpen && !state.exportConfirmOpen) renderExportFiles();
  }
  function exportExistingEvidence() {
    if (!state.snapshot) return;
    var a = state.snapshot;
    var b = {
      notice: '已有证据快照（未定稿；仅导出当前已有证据与未解决缺口，不替代最终研究档案；人工覆盖不算系统通过）',
      runId: a.run.id,
      status: a.run.status,
      degraded: a.run.degraded,
      degradeReasons: a.run.degradeReasons || [],
      gaps: a.run.gaps || [],
      unresolvedGaps: clientUnresolvedGaps(a),
      evidenceCards: a.evidenceCards || [],
      artifacts: a.artifacts || [],
      claims: a.claims || [],
      findings: a.findings || [],
      decisions: a.decisions || [],
      llmAdvisory: a.llm && a.llm.advisory ? { label: '模型建议，非证据', trust: 'model_output', advisoryOnly: true, advisory: a.llm.advisory } : null,
      exportNotice: '模型建议为模型建议，非证据；未解决缺口已公开披露。'
    };
    var c = 'existing-evidence-' + a.run.id + '.json';
    downloadTextFile(c, JSON.stringify(b, null, 2) + '\n');
    setText('exportMessage', '已导出已有证据快照（未定稿，含未解决缺口 ' + b.unresolvedGaps.length + ' 项）；最终研究档案需完成人工闸门后在完成态导出。');
    toast('已导出已有证据（未定稿快照）');
  }
  function downloadTextFile(b, content) {
    var c = new Blob([content], { type: 'text/plain;charset=utf-8' });
    var d = URL.createObjectURL(c);
    state.exportUrls.push(d);
    var a = document.createElement('a');
    a.href = d;
    a.download = b;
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
  function applySnapshot(a, b) {
    b = b || {};
    if (!a || !a.run) return;
    state.snapshot = a;
    state.runId = a.run.id;
    if (a.quota) state.quota = a.quota;
    state.steps = Array.isArray(a.run.steps) && a.run.steps.length > 0 ? a.run.steps : initialSteps();
    if (b.seedSeqs && Array.isArray(a.session)) {
      var c = state.lastSeq;
      a.session.forEach(function (ev) {
        if (!ev || !Number.isInteger(ev.seq)) return;
        if (!state.seenSeqs[ev.seq]) {
          state.seenSeqs[ev.seq] = true;
          var k = formatSessionEventText(ev);
          pushEventLog(ev.seq, k, '');
          if (!state.lastEventInfo || ev.seq > state.lastEventInfo.seq) {
            state.lastEventInfo = { seq: ev.seq, type: ev.type, at: ev.at, stepId: ev.stepId || null, text: k };
          }
        }
        if (ev.seq > c) c = ev.seq;
      });
      if (c > state.lastSeq) state.lastSeq = c;
    }
    if (a.run.id) {
      if (state.view !== 'workspace') {
        state.view = 'workspace';
        byId('entryView').hidden = true;
        byId('workspaceView').hidden = false;
      }
    }
    var d = a.run;
    state.creatingRun = false;
    var ws = byId('workspaceView');
    if (ws) ws.setAttribute('aria-busy', 'false');
    normalizeStepsForRun(d);
    var e = currentRunStateKey();
    var f = stateCopyFor(e);
    var g = d.evidenceSource === 'cloud_retrieval' ? '云端真实检索' : (d.evidenceSource === 'offline_demo' ? '离线内置演示' : (d.evidenceSource || '未提供'));
    var h = e === 'waiting_human' ? ('等待人工' + (openBlockerCount() > 0 ? ' · ' + openBlockerCount() + ' 项待处理' : '')) : f.label;
    setText('runMeta', '运行于 ' + fmtTime(d.createdAt) + ' · ' + h);
    var i = byId('runMeta');
    if (i) i.title = '运行 ' + d.id + ' · 创建于 ' + fmtTime(d.createdAt) + ' · 证据来源：' + g + ' · 状态：' + h;
    renderQuota();
    updateKeyUiForRun();
    renderProgress();
    var j = buildDegradeCards(a, {});
    renderDegradeCardsInto(byId('streamDegrade'), j, { focus: b.focusAlerts !== false, focusKey: j.length > 0 ? j[0].id : '' });
    renderGapsAll(a);
    renderSources(a);
    renderClaims(a);
    renderReview(a);
    renderDecisionForm(a);
    renderLlm(a);
    renderReplayExport(a);
    syncWorkbenchPanels(a);
    updateWbCounts();
    if (d.status === 'done' || d.status === 'failed') closeStream(true);
    updateConnStatus(currentRunStateKey());
    if (d.status === 'done' || d.status === 'failed') state.terminal = true;
    renderConnectionBanner();
    syncGateFolds();
    reapplyCrosslink();
    syncDrawerAccessibility();
  }
  function updateKeyUiForRun() {
    updateEntryButtons();
  }
  function renderConnectionBanner() {
    var a = byId('reconnectBanner');
    if (!a) return;
    if (state.reconnectAttempt > 0 && !state.terminal && !state.streamFailed && !state.timedOut) {
      a.hidden = false;
      setText('reconnectText', '连接中断，正在重连（已收到至第 ' + state.lastSeq + ' 条）…');
      setText('reconnectCount', '第 ' + state.reconnectAttempt + '/3 次重连');
    } else {
      a.hidden = true;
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
  function abortStream(a) {
    if (state.reconnectTimer) { clearTimeout(state.reconnectTimer); state.reconnectTimer = null; }
    if (state.streamAbort) {
      try { state.streamAbort.__intentional = Boolean(a); state.streamAbort.abort(); } catch (e) {}
      state.streamAbort = null;
    }
    state.streamActive = false;
  }
  function closeStream(a) {
    abortStream(true);
    var b = byId('reconnectBanner');
    if (b) b.hidden = true;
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
    var a = state.reconnectAttempt === 1 ? 1000 : (state.reconnectAttempt === 2 ? 2000 : 4000);
    state.reconnectTimer = setTimeout(function () {
      state.reconnectTimer = null;
      connectStream({ isReconnect: true });
    }, a);
    appendLogOnly('连接中断，正在重连（已收到至第 ' + state.lastSeq + ' 条）… 第 ' + state.reconnectAttempt + '/3 次重连', 'err');
  }
  function appendLogOnly(a, b) {
    if (state.displayPaused) return;
    renderLogLine({ text: a, kind: b || '' }, true);
  }
  function failStreamConnection() {
    state.streamFailed = true;
    state.reconnectAttempt = 0;
    closeStream(true);
    updateConnStatus('degraded');
    var a = byId('reconnectBanner');
    if (a) a.hidden = true;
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
  function handleSseFrame(a) {
    var ev = a.event;
    var b = a.data;
    if (ev === 'snapshot') {
      if (state.reconnectAttempt > 0) {
        state.reconnectAttempt = 0;
        renderConnectionBanner();
        appendLogOnly('已重新连接，已收到至第 ' + (b && b.session ? b.session.length : state.lastSeq) + ' 条；继续按序号去重续接', 'evt');
      }
      state.lastEventAt = nowMs();
      state.streamFailed = false;
      applySnapshot(b, { seedSeqs: true, focusAlerts: true });
      return;
    }
    if (ev === 'session') {
      handleSessionEvent(b);
      return;
    }
    if (ev === 'status') {
      if (b && b.status === 'waiting_human' && state.snapshot && state.snapshot.run) {
        state.snapshot.run.status = 'waiting_human';
        scheduleRefresh();
      } else if (b && (b.status === 'done' || b.status === 'failed')) {
        scheduleRefresh();
      } else if (b && b.status === 'running') {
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
    var a = '运行更新';
    var p = ev.payload || {};
    if (ev.type === 'artifact_created') a = '产物生成';
    else if (ev.type === 'gate_waiting') a = '等待人工决定';
    else if (ev.type === 'gate_decided') a = '人工决定已记录' + (p.action ? '：' + (ACTION_LABEL[p.action] || humanizeVisibleText(p.action)) : '');
    else if (ev.type === 'finding_created') a = '审稿发现' + (p.severity ? '：' + (SEVERITY_LABEL[p.severity] || humanizeVisibleText(p.severity)) : '');
    else if (ev.type === 'step_started') a = '阶段开始';
    else if (ev.type === 'step_finished') a = '阶段完成';
    else if (ev.type === 'step_failed') a = '阶段失败';
    else if (ev.type === 'run_finished') a = '运行结束：' + (RUN_STATUS_LABEL[p.status] || humanizeVisibleText(p.status || ''));
    else if (ev.type === 'tool_called') a = '工具调用';
    else if (ev.type === 'run_started') a = '运行开始';
    var b = ev.stepId ? phaseZh(ev.stepId || p.stepId) : '';
    if (ev.type === 'gate_waiting' || ev.type === 'gate_decided') b = '人工闸门';
    return '第 ' + ev.seq + ' 条 · ' + a + (b ? ' · ' + b : '') + ' · ' + fmtTime(ev.at);
  }
  function lastEventText(a) {
    if (!a) return '';
    if (a.text) return a.text;
    return '第 ' + a.seq + ' 条 · 运行更新' + (a.stepId ? '（阶段：' + phaseZh(a.stepId) + '）' : '') + ' · ' + fmtTime(a.at);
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
    var a = formatSessionEventText(ev);
    state.lastEventInfo = { seq: ev.seq, type: ev.type, at: ev.at, stepId: ev.stepId || null, text: a };
    applySessionEventToSteps(ev);
    pushEventLog(ev.seq, a, '');
    if (!state.displayPaused) {
      var b = nowMs();
      if (!state.lastLiveAt || b - state.lastLiveAt >= 500) {
        state.lastLiveAt = b;
        renderProgress();
      } else {
        renderSteps();
      }
    }
    if (ev.type === 'step_finished' || ev.type === 'step_started' || ev.type === 'gate_waiting' || ev.type === 'run_finished' || ev.type === 'artifact_created') {
      scheduleRefresh();
    }
  }
  function connectStream(a) {
    a = a || {};
    if (!state.runId) return;
    abortStream(true);
    var b = new AbortController();
    b.__intentional = false;
    state.streamAbort = b;
    state.streamActive = true;
    if (!a.isReconnect) {
      state.lastEventAt = nowMs();
      if (!state.runStartedAt) state.runStartedAt = nowMs();
    }
    var c = { 'Accept': 'text/event-stream' };
    if (state.lastSeq > 0) c['Last-Event-ID'] = String(state.lastSeq);
    fetch('/api/runs/' + encodeURIComponent(state.runId) + '/events', {
      method: 'GET', headers: c, credentials: 'same-origin', cache: 'no-store', signal: b.signal
    }).then(function (res) {
      if (!res.ok || !res.body) {
        var d = new Error('SSE_HTTP_' + res.status);
        d.status = res.status;
        throw d;
      }
      if (!state.terminal && !(state.snapshot && state.snapshot.run && state.snapshot.run.status === 'waiting_human')) renderProgress();
      else updateConnStatus(currentRunStateKey());
      var f = res.body.getReader();
      var g = new TextDecoder();
      var h = '';
      function pump() {
        return f.read().then(function (i) {
          if (i.done) {
            handleStreamEnd(b);
            return;
          }
          h += g.decode(i.value, { stream: true });
          var j;
          while ((j = h.indexOf('\n\n')) >= 0) {
            var k = h.slice(0, j);
            h = h.slice(j + 2);
            var l = 'message';
            var m = '';
            var id = null;
            k.split('\n').forEach(function (e) {
              if (e.startsWith('event:')) l = e.slice(6).trim();
              else if (e.startsWith('data:')) m += e.slice(5).trim();
              else if (e.startsWith('id:')) id = e.slice(3).trim();
            });
            if (m) {
              var n = m;
              try { n = JSON.parse(m); } catch (e) { /* keep text */ }
              handleSseFrame({ event: l, data: n, id: id });
            }
          }
          if (b.signal.aborted) return;
          return pump();
        });
      }
      return pump();
    }).catch(function (d) {
      if (b.__intentional || b.signal.aborted) return;
      if (state.terminal || state.timedOut || state.streamFailed) return;
      if (d && d.status === 404) {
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
  function handleStreamEnd(a) {
    if (a.__intentional || a.signal.aborted) return;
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
    var a = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    if (!a) return;
    if (['done', 'failed', 'waiting_human'].indexOf(a.status) >= 0) {
      if (state.waitNotice) {
        state.waitNotice = '';
        var w = byId('waitNotice');
        if (w) { w.hidden = true; w.textContent = ''; }
      }
      return;
    }
    if (state.timedOut || state.streamFailed) return;
    var b = nowMs();
    var c = state.lastEventAt > 0 ? b - state.lastEventAt : b - state.runStartedAt;
    var d = state.runStartedAt > 0 ? b - state.runStartedAt : 0;
    if (d >= 90000 || c >= 90000) {
      state.timedOut = true;
      closeStream(true);
      updateConnStatus('failed');
      state.waitNotice = '';
      var e = byId('waitNotice');
      if (e) { e.hidden = true; e.textContent = ''; }
      renderProgress();
      var f = buildDegradeCards(state.snapshot, {});
      renderDegradeCardsInto(byId('streamDegrade'), f, { focus: true, focusKey: 'timeout' });
      pushEventLog(-1, '客户端流式超时（90 秒无事件/总超时）：已收到的证据与产物已保留', 'err');
      return;
    }
    if (c >= 30000) {
      state.waitNotice = '该阶段响应较慢，仍在等待（已等待 ' + Math.floor(c / 1000) + 's）';
      renderProgress();
    } else if (c >= 15000) {
      state.waitNotice = '仍在等待服务端事件（已等待 ' + Math.floor(c / 1000) + 's）';
      renderProgress();
    } else if (state.waitNotice) {
      state.waitNotice = '';
      renderProgress();
    }
    if (!state.displayPaused && a.status === 'running' && state.lastEventInfo && byId('latestEvent')) {
      var g = currentStageInfo();
      var h = byId('latestEvent').textContent;
      var i = byId('latestEvent').getAttribute('data-stale') === '1';
      if (c >= 15000) setText('phaseChip', g.phase ? ('阶段：' + g.phase + '（等待事件）') : '等待事件');
    }
  }
  function startRun() {
    if (!state.keyConfigured) { openKeyModal(byId('btnCloudRun')); return; }
    if (state.busy) return;
    var q = byId('cloudQuestion').value || '';
    var a = q.trim();
    var b = (byId('cloudContext').value || '').trim();
    if (!a) {
      setText('composerHint', '请先输入研究问题。');
      byId('cloudQuestion').focus();
      return;
    }
    var c = state.quota;
    if (c && ((c.runs && c.runs.remaining <= 0) || (c.tokens && c.tokens.remaining <= 0))) {
      renderDegradeCardsInto(byId('streamDegrade'), buildDegradeCards(state.snapshot, { quotaExhausted: true }), { focus: true, focusKey: 'quota' });
      return;
    }
    state.busy = true;
    state.lastQuestion = a;
    state.lastContext = b;
    byId('btnCloudRun').disabled = true;
    closeStream(true);
    resetRunStateForNewRun();
    state.creatingRun = true;
    renderProgress();
    var d = { question: a };
    if (b) d.context = b;
    api('/api/runs', { method: 'POST', body: d }).then(function (res) {
      if (!res.ok) {
        state.busy = false;
        state.creatingRun = false;
        var e = res.json && res.json.error ? res.json.error : { code: 'HTTP_' + res.status, message: res.text || '请求失败' };
        setText('composerHint', '创建失败：' + e.code + ' — ' + e.message);
        pushEventLog(-1, '创建失败：' + e.code + ' ' + e.message, 'err');
        if (res.status === 429) loadSession().then(function () { refreshRun(); });
        renderDegradationForStartError(e);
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
  function renderDegradationForStartError(a) {
    var b = {
      run: { status: 'failed', degradeReasons: [], gaps: [], error: { code: a.code, message: a.message } },
      findings: [], evidenceCards: [], artifacts: [], session: [], llmCalls: []
    };
    var c = buildDegradeCards(b, {});
    if (a.code === 'BUDGET_EXCEEDED' || a.code === 'RATE_LIMITED') {
      c = buildDegradeCards(b, { quotaExhausted: true });
    } else if (!c.length) {
      c.push({
        id: 'degrade-start-error', severity: 'danger', role: 'alert', chip: '未完成',
        title: '运行未创建：' + a.code,
        reason: a.message || '请求失败；未启动运行，不显示成功。',
        retained: '已保留输入/问题；未消耗新的模型调用。',
        exits: [{ label: '重试', action: 'retry-run' }, { label: '修改问题/检索词后重试', action: 'edit-question' }],
        tech: { errorCode: a.code, requestId: state.requestId || '—', seq: state.lastSeq, attempts: 0 }
      });
    }
    renderDegradeCardsInto(byId('streamDegrade'), c, { focus: true, focusKey: 'start-error' });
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
    var a = state.snapshot && state.snapshot.run ? state.snapshot.run : null;
    if (a && ['queued', 'running', 'waiting_human'].indexOf(a.status) >= 0 && (state.streamFailed || state.timedOut || !state.streamActive)) {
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
    var b = byId('cloudQuestion');
    if (b) b.value = state.lastQuestion;
    var c = byId('cloudContext');
    if (c) c.value = state.lastContext || '';
    startRun();
  }
  function handleDegradeAction(a, b) {
    if (a === 'open-key') { openKeyModal(b || byId('btnOpenKeyFromStatus')); return; }
    if (a === 'retry-run') { retryRun(); return; }
    if (a === 'edit-question') {
      closeStream(true);
      state.snapshot = null;
      state.runId = null;
      byId('workspaceView').hidden = false;
      byId('entryView').hidden = true;
      byId('cloudQuestion').focus();
      setText('composerHint', '请修改问题/检索词后重新运行；输入已保留。');
      return;
    }
    if (a === 'export-existing') { exportExistingEvidence(); return; }
    if (a === 'scroll-evidence') {
      openWorkbench('evidence');
      return;
    }
  }
  window.addEventListener('keydown', function (ev) {
    var k = ev.key;
    if ((k !== '[' && k !== ']') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var t = ev.target, tg = t && t.tagName;
    if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || (t && t.isContentEditable)) return;
    if (state.view !== 'workspace' || !state.snapshot) return;
    var b = byId('wbReplayBox'), a = document.activeElement;
    if (!b || b.hidden || (!state.wbReplayOpen && !(a && a.closest && a.closest('#wbReplayBox')))) return;
    ev.preventDefault(); ev.stopPropagation();
    replayCycle(k === ']' ? 1 : -1);
  }, true);
  var cloudHelpOpenHandler=null;function openCloudHelp(e){cloudHelpOpenHandler&&cloudHelpOpenHandler(e)}function initCloudHelp(){if(!byId("cloudHelp")){var e=byId("app"),t=byId("btnCloudCmd");if(e){var n=mk("div","hp-backdrop");n.id="cloudHelp",n.hidden=!0;var r=mk("div","hp-dialog hp-help-dialog");r.setAttribute("role","dialog"),r.setAttribute("aria-modal","true"),r.setAttribute("aria-labelledby","cloudHelpTitle"),r.setAttribute("aria-describedby","cloudHelpDesc");var a=mk("div","hp-head"),i=mk("span","hp-title","键盘快捷键");i.id="cloudHelpTitle";var o=mk("span","hp-desc","Esc 关闭并回到原控件");o.id="cloudHelpDesc";var u=mk("button","hp-close","×");u.type="button",u.id="cloudHelpClose",u.setAttribute("aria-label","关闭快捷键帮助"),append(a,i,o,u);var d=mk("div","hp-list hp-help-list");d.id="cloudHelpList",d.setAttribute("role","document"),d.setAttribute("aria-label","快捷键列表");var l=null;[{group:"全局",keys:["⌘K","Ctrl K"],desc:"命令面板"},{group:"全局",keys:["/"],desc:"空输入框唤起命令面板"},{group:"全局",keys:["Enter","Shift+Enter"],desc:"运行 / 换行"},{group:"全局",keys:["?"],desc:"快捷键帮助"},{group:"运行",keys:["Ctrl/⌘+Enter"],desc:"闸门确认主决定"},{group:"运行",keys:["Esc"],desc:"关闭浮层；运行中暂停展示"},{group:"运行",keys:["Tab","Shift+Tab"],desc:"焦点移动 / 浮层循环"},{group:"工作台",keys:["↑","↓","←","→","Home","End"],desc:"面板选择；页签/调宽"}].forEach(function(e){if(e.group!==l){var g=mk("div","hp-group",e.group);g.setAttribute("role","presentation"),d.appendChild(g),l=e.group}var a=mk("div","help-row"),ks=mk("span","help-keys");e.keys.forEach(function(k){ks.appendChild(mk("kbd",null,k))});append(a,ks,mk("span","help-desc",e.desc)),d.appendChild(a)});var c=mk("div","hp-foot"),s=mk("span");append(s,mk("kbd",null,"?")," 打开 · ",mk("kbd",null,"Esc")," 关闭"),append(c,mk("span",null,"Study Agent · 云端增强"),s),append(r,a,d,c),append(n,r),document.body.appendChild(n);var p=null,f=function(e){if(!e||!e.tagName)return!1;var t=e.tagName;return"INPUT"===t||"TEXTAREA"===t||"SELECT"===t||Boolean(e.isContentEditable)};cloudHelpOpenHandler=function(e){h(e||t)},u.addEventListener("click",function(){b()}),n.addEventListener("mousedown",function(e){e.target===n&&b()}),n.addEventListener("keydown",function(e){if("Escape"===e.key)return e.preventDefault(),e.stopPropagation(),void b();"Tab"===e.key&&(e.preventDefault(),e.stopPropagation(),u.focus())}),window.addEventListener("keydown",function(e){if("Escape"===e.key&&!n.hidden)return e.preventDefault(),e.stopPropagation(),void b();if("Tab"===e.key&&!n.hidden)return e.preventDefault(),e.stopPropagation(),void u.focus();if("?"===e.key&&!e.ctrlKey&&!e.metaKey&&!e.altKey){if(!n.hidden)return;if(function(){for(var e=["cloudPalette","keyModal","exportConfirmModal","exportPreviewModal"],t=0;t<e.length;t+=1){var n=byId(e[t]);if(n&&!n.hidden)return!0}return!1}())return;if(f(e.target)||f(document.activeElement))return;e.preventDefault(),e.stopPropagation(),h(document.activeElement)}},!0)}}function h(r){if(n.hidden){var a=r||document.activeElement;p=a&&a!==document.body&&a!==document.documentElement&&document.contains(a)?a:t,n.hidden=!1,e.setAttribute("inert",""),e.setAttribute("aria-hidden","true"),setTimeout(function(){try{u.focus({preventScroll:!0})}catch(e){try{u.focus()}catch(e){}}},0)}}function b(r){if(!n.hidden&&(n.hidden=!0,e.removeAttribute("inert"),e.removeAttribute("aria-hidden"),!r||!1!==r.restoreFocus)){var a=p&&p!==document.body&&document.documentElement!==p&&document.contains(p)?p:t;try{a.focus({preventScroll:!0})}catch(e){try{a.focus()}catch(e){}}}}}function initCloudKeyboardShortcuts(){if(!window.__t991CloudKeys){window.__t991CloudKeys=!0;var e=byId("cloudQuestion");e&&e.addEventListener("keydown",function(e){if(!("Enter"!==e.key||e.shiftKey||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)){e.preventDefault();var t=byId("btnCloudRun");t&&!t.disabled?t.click():state.sessionLoading?setText("composerHint","正在加载云端会话…"):state.keyConfigured||setText("composerHint","需要先配置模型 Key 后才能运行。")}}),window.addEventListener("keydown",function(e){if("Enter"===e.key&&(e.ctrlKey||e.metaKey)&&!e.altKey){var t=e.target;if(t&&t.closest&&t.closest("#gateSection")){var n=byId("decisionForm");if(n){var r=t.closest(".decision-item")||n.querySelector(".decision-item");if(r){var a=r.querySelector("[data-decision-confirm]")||r.querySelector('[data-gate-action="accept"]');if(a)if(a.disabled){e.preventDefault();var i=r.querySelector("textarea");if(i)try{i.focus()}catch(e){}}else e.preventDefault(),e.stopPropagation(),a.click()}}}}},!0),window.addEventListener("keydown",function(e){if("Escape"===e.key&&!e.defaultPrevented){var t=byId("cloudHelp"),n=byId("cloudPalette");if((!t||t.hidden)&&(!n||n.hidden)){for(var r=["keyModal","exportConfirmModal","exportPreviewModal"],a=0;a<r.length;a+=1){var i=byId(r[a]);if(i&&!i.hidden)return}var o=byId("privacyDetails");if(!o||o.hidden){var u=byId("sidebar");if(!(u&&u.classList.contains("open")&&window.matchMedia&&window.matchMedia("(max-width:1023px)").matches)&&!state.wbOpen&&!state.wbDrawerOpen&&"workspace"===state.view&&state.snapshot&&state.snapshot.run&&["queued","running","waiting_human"].indexOf(state.snapshot.run.status)>=0&&!state.displayPaused){var d=byId("btnPauseDisplay");!d||d.disabled||d.hidden||(e.preventDefault(),d.click())}}}}},!0)}}function initCloudPalette(){if(!byId("cloudPalette")){var e=byId("btnCloudCmd"),t=byId("app");if(e&&t){var n=mk("div","hp-backdrop");n.id="cloudPalette",n.hidden=!0;var r=mk("div","hp-dialog");r.setAttribute("role","dialog"),r.setAttribute("aria-modal","true"),r.setAttribute("aria-labelledby","cloudHpTitle"),r.setAttribute("aria-describedby","cloudHpDesc");var a=mk("div","hp-head"),i=mk("span","hp-title","云端命令");i.id="cloudHpTitle";var o=mk("span","hp-desc","Esc 关闭 · ↑↓ 选择 · Enter 执行");o.id="cloudHpDesc";var u=mk("button","hp-close","×");u.type="button",u.id="cloudHpClose",u.setAttribute("aria-label","关闭命令面板"),append(a,i,o,u);var d=mk("input","hp-input");d.id="cloudHpInput",d.type="text",d.setAttribute('role', 'combobox'),d.setAttribute("aria-expanded","true"),d.setAttribute("aria-controls","cloudHpList"),d.setAttribute("aria-autocomplete","list"),d.setAttribute("aria-label","搜索云端命令（支持 / 前缀）"),d.setAttribute("placeholder","搜索命令或输入 /"),d.setAttribute("autocomplete","off"),d.setAttribute("spellcheck","false");var l=mk("div","hp-list");l.id="cloudHpList",l.setAttribute('role', 'listbox'),l.setAttribute("aria-label","命令列表（含不可用原因）");var c=mk("div","hp-foot"),s=mk("span");append(s,mk("kbd",null,"⌘K")," / ",mk("kbd",null,"Ctrl K")," 打开 · ",mk("kbd",null,"/")," 唤起 · ",mk("kbd",null,"?")," 帮助 · ",mk("kbd",null,"Esc")," 关闭"),append(c,mk("span",null,"Study Agent · 云端增强"),s);var p=mk("div","sr-only");p.id="cloudHpStatus",p.setAttribute("role","status"),p.setAttribute("aria-live","polite"),append(r,a,d,l,c,p),append(n,r),document.body.appendChild(n);var f=byId("cloudHpInput"),h=byId("cloudHpList"),b=byId("cloudHpClose"),v=0,y=[],m=[],k=null,g=[{id:"start",group:"运行",label:"开始云端研究",hint:"开始研究",available:function(){return A("entry")&&x("#btnPrimaryAction")},reason:function(){return A("entry")?"入口未就绪":"仅入口页可用"},run:function(){I("#btnPrimaryAction")}},{id:"run",group:"运行",label:"运行",hint:"发起研究",shortcut:"Enter",available:function(){return A("workspace")&&x("#btnCloudRun")},reason:function(){if(!A("workspace"))return"需先进入工作区";if(state.sessionLoading)return"加载中";if(!state.keyConfigured)return"无 Key";var e=state.snapshot&&state.snapshot.run;return e&&"waiting_human"===e.status?"等待闸门":e&&["queued","running"].indexOf(e.status)>=0?"运行中":"额度/输入受限"},run:function(){I("#btnCloudRun")}},{id:"new",group:"运行",label:"新建研究",hint:"重新开始",available:function(){return x("#btnNewRun")},reason:function(){return"不可新建"},run:function(){I("#btnNewRun")}},{id:"pause",group:"运行",label:"暂停 / 继续展示",hint:"暂停展示",shortcut:"Esc",available:function(){return A("workspace")&&x("#btnPauseDisplay")},reason:function(){return A("workspace")?"不可暂停":"需工作区"},run:function(){I("#btnPauseDisplay")}},{id:"key",group:"配置与隐私",label:"配置模型 Key",hint:"Key 配置",available:function(){return A("entry")||!state.keyConfigured},reason:function(){return"仅入口/未配置"},run:function(){openKeyModal(e)}},{id:"privacy",group:"配置与隐私",label:"隐私与数据流向",hint:"查看隐私流向",available:function(){return Boolean(byId("privacyDetails"))},reason:function(){return"不可用"},run:function(){var t=byId("privacyDetails");if(t)if(t.hidden){togglePrivacy(e);var n=byId("btnPrivacyClose");if(n)try{n.scrollIntoView({block:"nearest"})}catch(e){}}else{var r=byId("btnPrivacyClose");if(r){try{r.focus()}catch(e){}try{r.scrollIntoView({block:"nearest"})}catch(e){}}}}},{id:"wb-evidence",group:"工作台",label:"打开工作台 · 证据与主张",hint:"证据与主张",available:function(){return Boolean(byId("workbench"))},reason:function(){return"不可用"},run:function(){H("evidence")}},{id:"wb-trace",group:"工作台",label:"打开工作台 · 运行轨迹",hint:"运行轨迹",available:function(){return Boolean(byId("workbench"))},reason:function(){return"不可用"},run:function(){H("trace")}},{id:"wb-artifacts",group:"工作台",label:"打开工作台 · 产物",hint:"产物",available:function(){return Boolean(byId("workbench"))},reason:function(){return"不可用"},run:function(){H("artifacts")}},{id:"gate",group:"工作台",label:"处理人工闸门",hint:"人工闸门",available:function(){if(!A("workspace"))return!1;var e=byId("gateSummary");return document.querySelectorAll("#decisionForm [data-decision-for]").length>0||Boolean(e&&!/^(待运行|等待运行)$/.test(e.textContent.trim()))},reason:function(){if(!A("workspace"))return"需先进入工作区";var e=state.snapshot&&state.snapshot.run;return e&&"done"===e.status?"已完成":e&&"waiting_human"!==e.status?"未到闸门":"无待处理"},run:function(){var e=byId("gateSection");if(e){var t=e.querySelector("#decisionForm [data-decision-for] button:not(:disabled)")||e.querySelector("#decisionForm [data-gate-action]:not(:disabled)")||e.querySelector("#gateTitle");if(t){t.hasAttribute("tabindex")||/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(t.tagName)||t.setAttribute("tabindex","-1");try{t.scrollIntoView({block:"center"})}catch(e){}try{t.focus({preventScroll:!0})}catch(e){try{t.focus()}catch(e){}}}}}},{id:"export",group:"工作台",label:"导出研究档案",hint:"导出档案",available:function(){return A("workspace")&&x("#btnCloudExport")},reason:function(){return A("workspace")?"需先运行":"需先进入工作区"},run:function(){I("#btnCloudExport")}},{id:"replay",group:"工作台",label:"查看回放记录",hint:"产物页回放",available:function(){return A("workspace")&&x("#btnOpenReplay")},reason:function(){return A("workspace")?"需先运行":"需先进入工作区"},run:function(){I("#btnOpenReplay")}},{id:"focus",group:"导航",label:"聚焦研究问题输入框",hint:"聚焦输入框",available:function(){return A("workspace")&&x("#cloudQuestion")},reason:function(){return A("workspace")?"不可用":"需工作区"},run:function(){var e=byId("cloudQuestion");if(e){try{e.focus()}catch(e){}try{e.scrollIntoView({block:"center"})}catch(e){}}}},{id:"help",group:"导航",label:"快捷键帮助",hint:"快捷键帮助",shortcut:"?",available:function(){return!0},reason:function(){return""},run:function(){openCloudHelp(byId("btnCloudCmd"))}}];e.addEventListener("click",function(){q()}),b.addEventListener("click",function(){M()}),n.addEventListener("mousedown",function(e){e.target===n&&M()}),f.addEventListener("input",function(){v=0,T(!0)}),n.addEventListener("keydown",function(e){if("Escape"===e.key)return e.preventDefault(),e.stopPropagation(),void M();if("ArrowDown"===e.key)return e.preventDefault(),e.stopPropagation(),void O(1);if("ArrowUp"===e.key)return e.preventDefault(),e.stopPropagation(),void O(-1);if("Enter"===e.key){if(document.activeElement===b)return;return e.preventDefault(),e.stopPropagation(),void(y[v]&&R(y[v].cmd))}"Tab"===e.key&&(e.preventDefault(),e.stopPropagation(),document.activeElement===f?b.focus():f.focus())}),window.addEventListener("keydown",function(e){if(("k"===e.key||"K"===e.key)&&(e.metaKey||e.ctrlKey)&&!e.altKey){var t=byId("keyModal");if(t&&!t.hidden)return;var r=byId("cloudHelp");if(r&&!r.hidden)return;return e.preventDefault(),e.stopPropagation(),void(n.hidden?q():M())}"Escape"!==e.key||n.hidden||(e.preventDefault(),e.stopPropagation(),M())},!0);var w=byId("cloudQuestion");if(w&&w.addEventListener("keydown",function(e){if("/"===e.key&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.isComposing&&229!==e.keyCode&&""===w.value&&n.hidden){var t=byId("cloudHelp");if(t&&!t.hidden)return;e.preventDefault(),e.stopPropagation(),q({slash:!0})}}),window.MutationObserver){var C=new MutationObserver(function(){n.hidden||T(!1)}),E=byId("main");E&&C.observe(E,{childList:!0,subtree:!0,attributes:!0,attributeFilter:["disabled","hidden","class"]})}}}function A(e){return state.view===e}function x(e){for(var t=document.querySelectorAll(e),n=0;n<t.length;n+=1){var r=t[n];if(r&&!r.hidden&&!r.disabled&&(!r.closest||!r.closest("[hidden]"))){var a=window.getComputedStyle(r);if("none"!==a.display&&"hidden"!==a.visibility){var i=r.getBoundingClientRect();if(0!==i.width||0!==i.height)return!0}}}return!1}function I(e){var t=document.querySelector(e);if(t&&!t.disabled)try{t.click()}catch(e){}}function H(e){openWorkbench(e,{opener:byId("btnCloudCmd")||byId("btnWbToggle")});var t=byId("wbPanel");t&&(t.scrollTop=0);var n=document.querySelector('[data-wb-tab="'+e+'"]');if(n)try{n.focus({preventScroll:!0})}catch(e){try{n.focus()}catch(e){}}}function S(e){try{return Boolean(e.available&&e.available())}catch(e){return!1}}function K(e){return String(e||"").trim().replace(/^\/+/,"").toLowerCase()}function L(e,t){return String(e.label||"").toLowerCase().indexOf(t)>=0?0:String(e.id||"").toLowerCase().indexOf(t)>=0?1:2}function P(e,t,n){var r=document.createElement("span");if(r.className=n||"hp-item-label",!t)return r.textContent=e,r;var a=e.toLowerCase(),i=t.toLowerCase(),o=0,u=a.indexOf(i,o);if(u<0)return r.textContent=e,r;for(;u>=0;){u>o&&r.appendChild(document.createTextNode(e.slice(o,u)));var d=document.createElement("mark");d.className="hp-hit",d.textContent=e.slice(u,u+t.length),r.appendChild(d),o=u+t.length,u=a.indexOf(i,o)}return o<e.length&&r.appendChild(document.createTextNode(e.slice(o))),r}function D(e){var t=byId("cloudHpStatus");t&&(t.textContent=e)}function O(e){if(y.length)for(var t=y.length,n=v,r=0;r<t;r+=1)if(S(y[n=(n+e+t)%t].cmd))return v=n,void N()}function T(e){var t=K(String(f.value||"").trim()),n=function(e){var t=K(e);if(!t)return g.slice();var n=[];return g.forEach(function(e,r){(e.label+" "+e.hint+" "+e.id).toLowerCase().indexOf(t)<0||n.push({cmd:e,rank:L(e,t),i:r})}),n.sort(function(e,t){return e.rank-t.rank||e.cmd.label.length-t.cmd.label.length||e.i-t.i}),n.map(function(e){return e.cmd})}(f.value),r=[],a=[];n.forEach(function(e){S(e)?r.push(e):a.push(e)});var i=[];!t&&m.length&&m.forEach(function(e){for(var t=null,r=0;r<g.length;r+=1)if(g[r].id===e){t=g[r];break}t&&n.indexOf(t)>=0&&i.push(t)});var o=r.filter(function(e){return i.indexOf(e)<0}),u=a.filter(function(e){return i.indexOf(e)<0}),d=[];if(i.length&&d.push({group:"最近使用",items:i}),o.length)if(t)d.push({group:null,items:o});else{var l=[],c={};o.forEach(function(e){c[e.group]||(c[e.group]=[],l.push(e.group)),c[e.group].push(e)}),l.forEach(function(e){d.push({group:e,items:c[e]})})}u.length&&d.push({group:t?null:"当前不可用",items:u});var s=!e&&v>=0&&y[v]?y[v].cmd.id:null;if(y=[],d.forEach(function(e){e.items.forEach(function(e){y.push({cmd:e,recent:i.indexOf(e)>=0})})}),s)for(var p=0;p<y.length;p+=1)if(y[p].cmd.id===s){v=p;break}if((e||v<0||v>=y.length||!S(y[v].cmd))&&(v=function(){for(var e=0;e<y.length;e+=1)if(S(y[e].cmd))return e;return-1}()),h.textContent="",0===y.length){var b=document.createElement("div");return b.className="hp-empty",b.textContent=0===n.length?"没有匹配的命令":"当前状态下没有可执行命令",h.appendChild(b),f.removeAttribute("aria-activedescendant"),void D(b.textContent)}D("可用命令 "+r.length+" 条");var k=0;d.forEach(function(e){if(e.group){var n=document.createElement("div");n.className="hp-group",n.setAttribute("role","presentation"),n.textContent=e.group,h.appendChild(n)}e.items.forEach(function(e){var n=k;k+=1;var r=S(e),a=document.createElement("button");a.type="button",a.className="hp-item"+(r?"":" is-disabled")+(i.indexOf(e)>=0?" is-recent":""),a.id="cloud-hp-opt-"+n,a.setAttribute("role","option"),a.setAttribute("aria-selected",n===v?"true":"false"),r||a.setAttribute("aria-disabled","true"),a.disabled=!r,a.tabIndex=-1,a.dataset.index=String(n),a.dataset.cmdId=e.id;var o=document.createElement("span");o.className="hp-item-main";var u=P(e.label,t),d=P(e.hint,t,"hp-item-hint");if(o.appendChild(u),o.appendChild(d),!r){var c=document.createElement("span");c.className="hp-reason",c.textContent="不可用："+function(e){try{return(e.reason?e.reason():"")||"当前状态不可用"}catch(e){return"当前状态不可用"}}(e),o.appendChild(c)}var s=document.createElement("span");s.className="hp-kbd",s.setAttribute("aria-hidden","true"),s.textContent=e.shortcut||"↵",a.appendChild(o),a.appendChild(s),r&&(a.addEventListener("mouseenter",function(){v=n,N()}),a.addEventListener("click",function(){R(e)})),h.appendChild(a)})}),v>=0?f.setAttribute("aria-activedescendant","cloud-hp-opt-"+v):f.removeAttribute("aria-activedescendant"),N()}function N(){Array.prototype.forEach.call(h.querySelectorAll(".hp-item"),function(e){var t=Number(e.dataset.index);if(e.setAttribute("aria-selected",t===v?"true":"false"),t===v&&e.scrollIntoView)try{e.scrollIntoView({block:"nearest"})}catch(e){}}),v>=0&&y[v]?f.setAttribute("aria-activedescendant","cloud-hp-opt-"+v):f.removeAttribute("aria-activedescendant")}function q(r){if(n.hidden){var a=byId("keyModal");if(!a||a.hidden){var i=byId("cloudHelp");i&&!i.hidden||(k=document.activeElement,n.hidden=!1,e.setAttribute("aria-expanded","true"),t.setAttribute("inert",""),t.setAttribute("aria-hidden","true"),f.value=r&&r.slash?"/":"",v=0,T(!0),setTimeout(function(){try{f.focus()}catch(e){}},0))}}}function M(r){if(!n.hidden&&(n.hidden=!0,e.setAttribute("aria-expanded","false"),t.removeAttribute("inert"),t.removeAttribute("aria-hidden"),!r||!1!==r.restoreFocus)){var a=k&&k!==document.body&&document.contains(k)?k:e;try{a.focus({preventScroll:!0})}catch(e){try{a.focus()}catch(e){}}}}function R(e){if(e&&S(e)){m.indexOf(e.id)>=0&&m.splice(m.indexOf(e.id),1),m.unshift(e.id),m.length>5&&(m.length=5),M({restoreFocus:!1});try{e.run()}catch(e){}}}}
  function onDecisionContainerClick(ev) {
    handleDecisionClick(ev);
  }
  // T-100 惰性初始化：命令面板/帮助/快捷键/工作台页签/导出/回放/链路返回栈/调宽/运行流绑定。
  function initCloudLazy() {
    if (window.__cloudLazyReady) return;
    window.__cloudLazyReady = true;
    window.removeEventListener('pointerdown', cloudFirstInteraction, true);
    window.removeEventListener('keydown', cloudFirstInteraction, true);
    window.removeEventListener('focusin', cloudFirstInteraction, true);
    window.removeEventListener('click', cloudFirstInteraction, true);
    window.removeEventListener('input', cloudFirstInteraction, true);
    initWbResizer();
    resetWorkspaceRender();
    initVisibleCopyObserver();
    var a = byId('btnMobileAgents');
    if (a) a.addEventListener('click', function () {
      setSidebarOpen(!state.sidebarOpen);
    });
    var b = byId('btnSideClose');
    if (b) b.addEventListener('click', function () { setSidebarOpen(false); });
    var c = byId('scrim');
    if (c) c.addEventListener('click', function () {
      if (state.sidebarOpen) setSidebarOpen(false);
      else if (state.wbDrawerOpen) closeWorkbench();
      else { syncOverlays(); renderWorkbench(); }
    });
    var d = byId('btnWbToggle');
    if (d) d.addEventListener('click', function () {
      var e = isWbOverlayViewport() ? state.wbDrawerOpen : state.wbOpen;
      if (e) closeWorkbench(); else openWorkbench(null, { opener: d });
    });
    var g = byId('btnWbClose');
    if (g) g.addEventListener('click', function () { closeWorkbench(); });
    var h = document.querySelectorAll('[data-wb-tab]');
    Array.prototype.forEach.call(h, function (f) {
      f.addEventListener('click', function () {
        state.wbTab = f.getAttribute('data-wb-tab') || 'evidence';
        renderWorkbench();
        var panel = byId('wbPanel');
        if (panel) panel.scrollTop = 0;
        try { f.focus({ preventScroll: true }); } catch (e) { try { f.focus(); } catch (e2) {} }
      });
      f.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight' && ev.key !== 'Home' && ev.key !== 'End') return;
        ev.preventDefault();
        var e = ['artifacts', 'evidence', 'gate', 'trace'];
        var s = e.indexOf(state.wbTab);
        var J;
        if (ev.key === 'Home') J = e[0];
        else if (ev.key === 'End') J = e[e.length - 1];
        else if (ev.key === 'ArrowRight') J = e[(s + 1) % e.length];
        else J = e[(s - 1 + e.length) % e.length];
        state.wbTab = J;
        renderWorkbench();
        var panel = byId('wbPanel');
        if (panel) panel.scrollTop = 0;
        var K = document.querySelector('[data-wb-tab="' + J + '"]');
        if (K) K.focus();
      });
    });
    var i = document.querySelectorAll('[data-evidence-sub]');
    Array.prototype.forEach.call(i, function (e) {
      e.addEventListener('click', function () { setEvidenceView(e.getAttribute('data-evidence-sub')); });
      e.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight' && ev.key !== 'Home' && ev.key !== 'End') return;
        ev.preventDefault();
        var f = ['claims', 'evidences'];
        var s = f.indexOf(state.evidenceView);
        var J = ev.key === 'Home' ? f[0] : (ev.key === 'End' ? f[f.length - 1] : (ev.key === 'ArrowRight' ? f[(s + 1) % f.length] : f[(s - 1 + f.length) % f.length]));
        setEvidenceView(J);
      });
    });
    var j = byId('claimVerifyFilter');
    if (j) j.addEventListener('change', function () {
      state.claimVerifyFilter = j.value || 'all';
      renderClaimsView(state.snapshot);
    });
    var k = byId('claimFilterReset');
    if (k) k.addEventListener('click', function () {
      state.claimVerifyFilter = 'all';
      renderClaimsView(state.snapshot);
      var f = byId('claimVerifyFilter');
      if (f) focusTarget(f);
    });
    var l = byId('evSearch');
    if (l) {
      l.addEventListener('input', function () {
        state.evidenceQuery = l.value || '';
        clearCrosslinkForManualFilter();
        applyEvidenceFilter();
      });
      l.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape' && String(l.value || '').trim() !== '') {
          ev.preventDefault();
          ev.stopPropagation();
          state.evidenceQuery = '';
          l.value = '';
          clearCrosslinkForManualFilter();
          applyEvidenceFilter();
        }
      });
    }
    var m = byId('evFilterCategory');
    if (m) m.addEventListener('change', function () {
      state.evidenceCategory = m.value || 'all';
      clearCrosslinkForManualFilter();
      applyEvidenceFilter();
    });
    var n = byId('evFilterRelevance');
    if (n) n.addEventListener('change', function () {
      state.evidenceRelevance = n.value || 'all';
      clearCrosslinkForManualFilter();
      applyEvidenceFilter();
    });
    var o = byId('evSearchClear');
    if (o) o.addEventListener('click', function () {
      state.evidenceQuery = '';
      var s = byId('evSearch');
      if (s) s.value = '';
      clearCrosslinkForManualFilter();
      applyEvidenceFilter();
      if (s) { try { s.focus({ preventScroll: true }); } catch (e) { try { s.focus(); } catch (e2) {} } }
    });
    var p = byId('evFilterReset');
    if (p) p.addEventListener('click', resetEvidenceFilters);
    document.addEventListener('click', function (ev) {
      var wt = ev.target && ev.target.closest ? ev.target.closest('[data-claim-reset],[data-wb-goto-decision],[data-wb-jump-finding],[data-chain-export],[data-chain-replay],[data-chain-gap-claim],[data-chain-gap-evidence],[data-replay-seq-locate]') : null;
      if (wt && !wt.disabled) {
        if (wt.hasAttribute('data-claim-reset')) {
          state.claimVerifyFilter = 'all';
          renderClaimsView(state.snapshot);
          var cf = byId('claimVerifyFilter');
          if (cf) focusTarget(cf);
          return;
        }
        if (wt.hasAttribute('data-wb-goto-decision')) { jumpToWbDecision(wt.getAttribute('data-wb-goto-decision')); return; }
        if (wt.hasAttribute('data-wb-jump-finding')) { jumpToWbFinding(wt.getAttribute('data-wb-jump-finding')); return; }
        if (wt.hasAttribute('data-replay-seq-locate')) {
          var sq = wt.getAttribute('data-replay-seq-locate'), e = replayTimelineEvents(state.snapshot), ix = -1;
          for (var ii = 0; ii < e.length; ii += 1) if (String(e[ii].seq) === String(sq)) { ix = ii; break; }
          if (ix < 0) return announce('未找到第 ' + sq + ' 条事件');
          state.wbTab = 'trace'; openWorkbench('trace'); renderWorkbench();
          var ln = document.querySelector('#streamLog .line[data-seq="' + e[ix].seq + '"]') || document.querySelector('#streamLog .line');
          if (!(state.wbBackStack || []).length) wbPush('replay', 'replay'); wbPush('trace', String(e[ix].seq));
          clearCrosslinkHighlight(); if (ln) { markCrosslinkTarget(ln, 'el'); goEl(ln); setBackBar(null); }
          return announce('已定位第 ' + e[ix].seq + ' 条事件（第 ' + (ix + 1) + ' / ' + e.length + ' 条）');
        }
        if (wt.hasAttribute('data-chain-export')) { chainJumpExport(); return; }
        if (wt.hasAttribute('data-chain-replay')) { chainJumpReplay(); return; }
        if (wt.hasAttribute('data-chain-gap-claim') || wt.hasAttribute('data-chain-gap-evidence')) {
          var cm = byId('exportConfirmModal'), fe = cm && !cm.hidden;
          if (fe) closeExportConfirm(true);
          var go = fe ? { kind: 'export', id: 'files', trigger: wt } : null;
          if (wt.hasAttribute('data-chain-gap-evidence')) {
            var gl = wt.getAttribute('data-chain-gap-evidence-list') || '';
            jumpToEvidence(gl ? gl.split(',') : [wt.getAttribute('data-chain-gap-evidence')], go);
          } else jumpToClaim(wt.getAttribute('data-chain-gap-claim'), go);
          return;
        }
      }
      if (!wt || wt.disabled) return;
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
        var e = target.getAttribute('data-jump-evidence-list') || '';
        var f = e ? e.split(',') : [];
        if (f.length === 0) f = [target.getAttribute('data-jump-evidence')];
        jumpToEvidence(f, originFromTrigger(target, 'claim'));
      }
    });
    document.addEventListener('click', function (ev) {
      var e = ev.target && ev.target.closest ? ev.target.closest('[data-open-wb]') : null;
      if (!e) return;
      openWorkbench(e.getAttribute('data-open-wb'), { opener: e });
    });
    document.addEventListener('keydown', function (ev) {
      var e = byId('cloudPalette');
      if (ev.key === 'Tab' && (!e || e.hidden)) {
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
    var q = byId('btnCloudRun');
    if (q) q.addEventListener('click', startRun);
    var r = byId('btnGateJump');
    if (r) r.addEventListener('click', jumpToGateFromTopbar);
    var t = byId('btnNewRun');
    if (t) t.addEventListener('click', returnToEntry);
    var u = byId('btnPauseDisplay');
    if (u) u.addEventListener('click', function () {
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
    var v = byId('btnReconnectNow');
    if (v) v.addEventListener('click', reconnectNow);
    var w = byId('sourcesList');
    if (w) w.addEventListener('click', function (ev) {
      var e = ev.target.closest ? ev.target.closest('.ev-more-btn') : null;
      if (!e) return;
      var id = e.getAttribute('aria-controls');
      var f = id ? document.getElementById(id) : null;
      if (!f) return;
      var s = f.classList.toggle('expanded');
      e.setAttribute('aria-expanded', s ? 'true' : 'false');
      e.textContent = s ? '收起摘要' : '展开摘要';
    });
    var x = byId('decisionForm');
    if (x) {
      x.addEventListener('click', onDecisionContainerClick);
      x.addEventListener('input', handleDecisionInput);
    }
    var y = byId('main');
    if (y) y.addEventListener('click', function (ev) {
      var e = ev.target.closest ? ev.target.closest('[data-degrade-action]') : null;
      if (!e || e.disabled) return;
      handleDegradeAction(e.getAttribute('data-degrade-action'), e);
    });
    var z = byId('btnCloudExport');
    if (z) z.addEventListener('click', onExport);
    var A = byId('btnExportConfirmOk');
    if (A) A.addEventListener('click', confirmExport);
    var B = byId('btnExportPreview');
    if (B) B.addEventListener('click', loadExportPreview);
    var C = byId('btnExportConfirmCancel');
    if (C) C.addEventListener('click', function () { closeExportConfirm(); });
    var D = byId('btnExportConfirmClose');
    if (D) D.addEventListener('click', function () { closeExportConfirm(); });
    var E = byId('exportConfirmModal');
    if (E) E.addEventListener('mousedown', function (ev) { if (ev.target === E) closeExportConfirm(); });
    var F = byId('btnExportPreviewClose');
    if (F) F.addEventListener('click', closeExportPreview);
    var G = byId('btnExportPreviewClose2');
    if (G) G.addEventListener('click', closeExportPreview);
    var H = byId('exportPreviewModal');
    if (H) H.addEventListener('mousedown', function (ev) { if (ev.target === H) closeExportPreview(); });
    var I = byId('btnOpenReplay');
    if (I) I.addEventListener('click', function () {
      if (!state.snapshot || !state.snapshot.replay) return;
      state.wbTab = 'artifacts';
      openWorkbench('artifacts', { opener: I });
      var toggle = byId('wbReplayBox') ? byId('wbReplayBox').querySelector('[data-wb-replay-toggle]') : null;
      if (toggle) {
        try { toggle.scrollIntoView({ block: 'nearest' }); } catch (e) {}
        try { toggle.focus({ preventScroll: true }); } catch (e) { try { toggle.focus(); } catch (e2) {} }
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
    window.addEventListener('online', function () {
      if (state.reconnectAttempt > 0 && !state.terminal) reconnectNow();
    });
    initCloudHelp();
    initCloudKeyboardShortcuts();
    initCloudPalette();
    applyWbWidth();
    syncGateFolds();
    renderShell();
    renderQuota();
  }
  initCloudLazy();
/*__CLOUD_LAZY_END__*/
  function initVisibleCopyObserver() {
    if (window.__t95CloudVisibleCopy || !window.MutationObserver) return;
    window.__t95CloudVisibleCopy = true;
    var a = false;
    function run() {
      if (a) return;
      a = true;
      setTimeout(function () {
        a = false;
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
    var a = byId('btnPrimaryAction');
    if (a) a.addEventListener('click', function () {
      if (!state.keyConfigured) openKeyModal(a);
      else {
        var q = state.quota;
        if (q && ((q.runs && q.runs.remaining <= 0) || (q.tokens && q.tokens.remaining <= 0))) {
          renderEntryDegrade();
          toast('额度已用尽：等待重置或导出已有证据');
          return;
        }
        ensureCloudLazy(function () { enterWorkspace(); });
      }
    });
    var c = byId('btnOpenKeyFromStatus');
    if (c) c.addEventListener('click', function () { openKeyModal(c); });
    var d = byId('keyModal');
    if (d) {
      d.addEventListener('mousedown', function (ev) { if (ev.target === d) closeKeyModal(); });
    }
    ['btnKeyClose', 'btnKeyCancel'].forEach(function (id) {
      var b = byId(id);
      if (b) b.addEventListener('click', closeKeyModal);
    });
    var f = byId('btnKeySave');
    if (f) f.addEventListener('click', checkKeyStatus);
    var g = byId('keyInput');
    if (g) g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); checkKeyStatus(); } });
    document.addEventListener('keydown', trapModalKeydown, true);
    var skipMain = document.querySelector('.skip-link');
    if (skipMain) {
      skipMain.addEventListener('click', function (ev) {
        ev.preventDefault();
        var mainEl = byId('main');
        if (!mainEl) return;
        try { mainEl.focus({ preventScroll: true }); } catch (e) { try { mainEl.focus(); } catch (e2) {} }
        if (mainEl.scrollIntoView) { try { mainEl.scrollIntoView({ block: 'start' }); } catch (e3) {} }
      });
    }
    ['btnPrivacyTop', 'btnPrivacyEntry', 'btnPrivacyComposer'].forEach(function (id) {
      var b = byId(id);
      if (b) b.addEventListener('click', function () { togglePrivacy(b); });
    });
    var h = byId('btnPrivacyClose');
    if (h) h.addEventListener('click', function () { togglePrivacy(h); });
    window.addEventListener('resize', function () {
      if (window.__cloudLazyReady) {
        applyWbWidth();
        syncGateFolds();
        renderQuota();
        renderWorkbench();
      } else {
        renderQuota();
      }
    });
    applySessionLoadingUi(true);
    loadSession().then(function () {
      renderShell();
      if (state.view === 'entry' && document.activeElement === document.body) {
        var mainEl = byId('main');
        if (mainEl && typeof mainEl.focus === 'function') {
          window.__cloudFocusGuard = true;
          try { mainEl.focus({ preventScroll: true }); } catch (e) { try { mainEl.focus(); } catch (e2) {} }
          window.__cloudFocusGuard = false;
        }
      }
    });
    renderPrivacy(false);
    scheduleCloudLazy();
    bindCloudLazyTriggers();
    state.timer = setInterval(function () {
      if (window.__cloudLazyReady && typeof tickTimers === 'function') tickTimers();
    }, 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
