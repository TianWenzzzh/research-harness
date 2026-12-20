(function () {
  'use strict';

  var STEP_LABELS = {
    frame: 'FRAME · 界定问题',
    scout: 'SCOUT · 证据侦察',
    design: 'DESIGN · 研究设计',
    analyze: 'ANALYZE · 数据分析',
    draft: 'DRAFT · 草稿与主张',
    review: 'REVIEW · 审稿',
    human_gate: 'HUMAN_GATE · 人工闸门',
    finalize: 'FINALIZE · 定稿导出'
  };
  var STATUS_LABELS = {
    queued: '排队中', running: '运行中', waiting_human: '等待人工决定', done: '已完成', failed: '失败',
    pending: '待处理', ready: '就绪', running_step: '运行中', waiting_human_step: '等待人工', failed_step: '失败'
  };
  var CATEGORY_LABELS = {
    real_public: '真实公开来源', demo_corpus: '演示语料（非真实文献）', synthetic: '合成反例',
    model_generated: '模型生成', user_provided: '用户提供'
  };
  var ACTION_LABELS = {
    accept_fix: '接受修改建议（accept_fix）', edit: '手动改写（edit）',
    override: '带理由覆盖（override，记为 overridden）', request_more: '请求补充（request_more，保持等待）'
  };
  var DEGRADE_LABELS = {
    NO_LLM_KEY: '未配置模型 Key，已跳过模型建议（确定性流程照常）',
    LLM_NOT_CONFIGURED: '模型未配置完整，已跳过模型建议',
    LLM_BUDGET_EXCEEDED: '模型每日预算已耗尽，已熔断模型调用',
    LLM_TIMEOUT: '模型调用超时，已降级',
    LLM_ERROR: '模型调用失败，已降级',
    RETRIEVAL_PARTIAL: '部分检索来源失败或为空，已使用可用来源继续',
    RETRIEVAL_EMPTY: '所有检索来源均返回空结果',
    RETRIEVAL_FAILED: '所有检索来源均失败',
    RETRIEVAL_BUDGET_EXCEEDED: '每日检索预算已耗尽，已跳过上游检索',
    OFFLINE_DEMO_FALLBACK: '检索不可用：已降级为离线内置演示（演示语料不代表真实文献）',
    TITLE_ONLY_EVIDENCE: '部分证据卡仅有题录（无摘要），不足以支撑具体结论'
  };

  var state = {
    runId: null,
    snapshot: null,
    stream: null,
    decisionControls: [],
    exportUrls: [],
    busy: false,
    session: null
  };

  function byId(id) { return document.getElementById(id); }
  function mk(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }
  function clear(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }
  function append(parent) {
    for (var i = 1; i < arguments.length; i += 1) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) { append.apply(null, [parent].concat(child)); continue; }
      parent.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return parent;
  }
  function announce(text) { var el = byId('announcer'); if (el) el.textContent = text; }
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
  function extLink(value, label) {
    var url = safeHttpUrl(value);
    if (!url) return mk('span', 'hash', label || value || '—');
    var a = mk('a', null, label || url);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function fmtTime(value) {
    if (!value) return '—';
    var d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    return d.toLocaleString();
  }

  function api(path, options) {
    var opts = options || {};
    var headers = Object.assign({ 'Accept': 'application/json' }, opts.headers || {});
    var init = { method: opts.method || 'GET', headers: headers, credentials: 'same-origin' };
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    return fetch(path, init).then(function (res) {
      return res.text().then(function (text) {
        var json = null;
        try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
        return { ok: res.ok, status: res.status, json: json, text: text };
      });
    });
  }

  function setStatus(text, chipClass) {
    var el = byId('cloudStatus');
    if (!el) return;
    el.textContent = text;
    el.className = 'chip' + (chipClass ? ' ' + chipClass : '');
  }
  function setProgressMessage(text) { var el = byId('progressMessage'); if (el) el.textContent = text || ''; }

  function renderQuota(quota) {
    var el = byId('quotaText');
    if (!el) return;
    if (!quota || !quota.runs) { el.textContent = '匿名额度：—'; return; }
    var pieces = [
      '匿名额度：本窗口剩余 ' + quota.runs.remaining + '/' + quota.runs.limit + ' 次（' + Math.round((quota.runs.windowSeconds || 600) / 60) + ' 分钟窗口）',
      '今日剩余 ' + quota.daily.remaining + '/' + quota.daily.limit + ' 次'
    ];
    el.textContent = pieces.join(' · ');
  }
  function renderQuotaFromSession(session) {
    if (!session) return;
    renderQuota(session.quota);
    var pieces = [];
    if (session.features) {
      pieces.push(session.features.llmConfigured ? '模型：已配置（仅作建议）' : '模型：未配置（自动降级）');
      if (Array.isArray(session.features.retrievalProviders)) pieces.push('检索：' + session.features.retrievalProviders.join(' / '));
    }
    var el = byId('quotaText');
    if (el && pieces.length) el.textContent += ' · ' + pieces.join(' · ');
  }

  function loadSession() {
    return api('/api/session').then(function (res) {
      if (res.ok && res.json) {
        state.session = res.json;
        renderQuotaFromSession(res.json);
      }
    }).catch(function () {
      var el = byId('quotaText');
      if (el) el.textContent = '匿名额度加载失败（服务可能未启动）';
    });
  }

  function appendLog(text, kind) {
    var log = byId('streamLog');
    if (!log) return;
    var line = mk('span', 'line' + (kind ? ' ' + kind : ''), text);
    log.appendChild(line);
    while (log.children.length > 300) log.removeChild(log.firstChild);
    log.scrollTop = log.scrollHeight;
  }

  function resetRunView() {
    state.snapshot = null;
    state.decisionControls = [];
    clear(byId('stepList'));
    clear(byId('sourcesList'));
    clear(byId('claimsList'));
    clear(byId('reviewList'));
    clear(byId('decisionForm'));
    clear(byId('exportFiles'));
    clear(byId('streamLog'));
    clear(byId('llmAdvisory'));
    var banner = byId('degradeBanner');
    banner.hidden = true;
    banner.textContent = '';
    banner.className = 'banner';
    byId('phaseChip').textContent = '未开始';
    byId('gateSummary').textContent = '等待运行';
    byId('sourcesSummary').textContent = '0 张';
    byId('llmChip').textContent = '未调用';
    byId('replayChip').textContent = '未校验';
    byId('replaySummary').textContent = '完成后可导出 research-dossier.md / run-bundle.json / cloud-supplement.json；导出包含真实来源、缺口与降级说明。';
    byId('btnCloudExport').disabled = true;
    byId('btnSubmitDecisions').disabled = true;
    byId('decisionMessage').textContent = '';
    byId('exportMessage').textContent = '';
    setProgressMessage('尚未开始运行。');
  }

  function closeStream() {
    if (state.stream) {
      try { state.stream.close(); } catch (e) { /* ignore */ }
      state.stream = null;
    }
  }

  function renderBanner(run) {
    var banner = byId('degradeBanner');
    if (!banner) return;
    var reasons = Array.isArray(run.degradeReasons) ? run.degradeReasons : [];
    var gaps = Array.isArray(run.gaps) ? run.gaps : [];
    var hasBanner = Boolean(run.degraded) || reasons.length > 0 || gaps.length > 0 || run.status === 'failed';
    if (!hasBanner) {
      banner.hidden = true;
      clear(banner);
      return;
    }
    banner.hidden = false;
    banner.className = 'banner' + (run.status === 'failed' ? ' danger' : '');
    clear(banner);
    append(banner, mk('strong', null, run.degraded ? '降级 / 证据不足提示（未伪装成功）' : '运行提示'));
    if (reasons.length > 0) {
      var ul = mk('ul');
      reasons.forEach(function (r) {
        append(ul, mk('li', null, (DEGRADE_LABELS[r] || r) + ' [' + r + ']'));
      });
      append(banner, ul);
    } else if (run.degraded) {
      append(banner, mk('p', null, '本次运行已标记降级（详见运行详情与导出补充文件）。'));
    }
    if (run.error) {
      append(banner, mk('p', null, '错误：' + (run.error.code || 'ERROR') + ' — ' + (run.error.message || '')));
    }
    if (gaps.length > 0) {
      var gl = mk('ul');
      gaps.slice(0, 12).forEach(function (g) {
        append(gl, mk('li', null, '[' + (g.code || 'GAP') + '] ' + (g.provider ? '(' + g.provider + ') ' : '') + (g.message || '')));
      });
      append(banner, gl);
    }
  }

  function renderSteps(run) {
    var list = byId('stepList');
    if (!list) return;
    clear(list);
    var steps = Array.isArray(run.steps) && run.steps.length > 0 ? run.steps : [
      { id: 'frame', phase: 'FRAME', kind: 'phase', status: 'pending' },
      { id: 'scout', phase: 'SCOUT', kind: 'phase', status: 'pending' },
      { id: 'design', phase: 'DESIGN', kind: 'phase', status: 'pending' },
      { id: 'analyze', phase: 'ANALYZE', kind: 'phase', status: 'pending' },
      { id: 'draft', phase: 'DRAFT', kind: 'phase', status: 'pending' },
      { id: 'review', phase: 'REVIEW', kind: 'phase', status: 'pending' },
      { id: 'human_gate', phase: null, kind: 'gate', status: 'pending' },
      { id: 'finalize', phase: 'FINALIZE', kind: 'phase', status: 'pending' }
    ];
    steps.forEach(function (step) {
      var li = mk('li', 'step ' + (step.status || 'pending'));
      append(li, mk('span', 's-id', step.phase || (step.kind === 'gate' ? 'HUMAN_GATE' : step.id)));
      append(li, mk('span', 's-label', STEP_LABELS[step.id] || step.id));
      var statusLabel = step.status === 'waiting_human' ? '等待人工' : (STATUS_LABELS[step.status] || step.status || '未知');
      append(li, mk('span', 's-status', statusLabel));
      list.appendChild(li);
    });
  }

  function renderSources(snapshot) {
    var list = byId('sourcesList');
    var summary = byId('sourcesSummary');
    if (!list) return;
    clear(list);
    var cards = Array.isArray(snapshot.evidenceCards) ? snapshot.evidenceCards : [];
    summary.textContent = cards.length + ' 张';
    if (cards.length === 0) {
      var empty = mk('p', 'meta', snapshot.run.status === 'failed'
        ? '证据不足：本次没有生成证据卡，也未生成伪造来源或档案。'
        : '尚无证据卡（检索或运行尚未完成）。');
      list.appendChild(empty);
      return;
    }
    cards.forEach(function (card) {
      var article = mk('article', 'source-card');
      var badges = mk('div', 'badge-row');
      var isReal = card.category === 'real_public';
      append(badges, mk('span', 'badge ' + (isReal ? 'real' : 'demo'), CATEGORY_LABELS[card.category] || card.category || '未知类别'));
      if (card.provider) append(badges, mk('span', 'badge', card.provider));
      if (card.origin === 'offline_demo_fallback') append(badges, mk('span', 'badge demo', '离线降级演示'));
      if (card.quoteType === 'title_only') append(badges, mk('span', 'badge demo', '仅题录'));
      append(article, badges);
      append(article, mk('h3', null, card.title || '（无标题）'));
      var byline = [card.authors || '作者未知', card.year || '年份未知', card.venue || '来源未标注'].join(' · ');
      append(article, mk('p', 'byline', byline));
      if (card.abstract) append(article, mk('p', 'abstract', '摘要：' + card.abstract));
      else append(article, mk('p', 'abstract', '无摘要：仅题录信息，不能作为具体结论的依据。'));
      var ids = [];
      if (card.doi) {
        var doiSpan = mk('span', null, 'DOI: ' + card.doi);
        ids.push(doiSpan);
      }
      append(article, mk('p', 'source-line', card.source || '未标注来源'));
      if (card.url) {
        var linkLine = mk('p', 'source-line');
        append(linkLine, '链接：', extLink(card.url, card.url));
        append(article, linkLine);
      }
      if (card.sourceHash) {
        var h = mk('p', 'hash', '来源哈希：' + card.sourceHash);
        h.title = card.sourceHash;
        append(article, h);
      }
      var metaBits = [];
      if (card.retrievedAt) metaBits.push('检索时间：' + fmtTime(card.retrievedAt));
      metaBits.push('相关性：' + (card.relevance || '—'));
      append(article, mk('p', 'source-line', metaBits.join(' · ')));
      if (card.limitations) append(article, mk('p', 'source-line', '限制：' + card.limitations));
      list.appendChild(article);
    });
  }

  function renderLlm(snapshot) {
    var box = byId('llmAdvisory');
    var chip = byId('llmChip');
    if (!box) return;
    clear(box);
    var llm = snapshot.llm;
    if (!llm) {
      chip.textContent = '未调用';
      append(box, mk('p', 'meta', '尚无模型建议。'));
      return;
    }
    var statusText = llm.status === 'ok' ? '模型建议已生成（仅建议）' : (llm.status === 'cache_hit' ? '模型建议（缓存命中）' : (llm.status === 'not_run' ? '未调用' : '已降级'));
    chip.textContent = statusText;
    chip.className = 'chip ' + (llm.status === 'ok' || llm.status === 'cache_hit' ? 'warn' : (llm.status === 'degraded' ? 'warn' : ''));
    var meta = mk('div', 'advisory-block');
    append(meta, mk('h3', null, '模型状态（untrusted advisory）'));
    append(meta, mk('p', 'meta', '状态：' + llm.status + '；原因：' + (llm.reason || '—') + '；模型：' + (llm.model || '—') + '；缓存：' + (llm.cached ? '是' : '否') + '；尝试：' + (llm.attempts || 0) + ' 次；tokens：' + ((llm.tokens && llm.tokens.prompt) || 0) + '+' + ((llm.tokens && llm.tokens.completion) || 0) + '；估算成本：' + (llm.costUsd || 0) + ' USD（仅留痕）'));
    append(meta, mk('p', 'warn-text', '模型输出不进入证据卡、主张台账、Workspace 或 Gate；引用未命中本轮检索证据的建议已被拒绝，仅作草稿/审稿提示。'));
    box.appendChild(meta);
    if (llm.advisory) {
      var adv = llm.advisory;
      var summaryBlock = mk('div', 'advisory-block');
      append(summaryBlock, mk('h3', null, '建议摘要'));
      append(summaryBlock, mk('p', null, adv.summary || '（无摘要）'));
      box.appendChild(summaryBlock);
      if (Array.isArray(adv.suggestedClaims) && adv.suggestedClaims.length > 0) {
        var claimsBlock = mk('div', 'advisory-block');
        append(claimsBlock, mk('h3', null, '有检索引用的草稿建议'));
        var ul = mk('ul');
        adv.suggestedClaims.forEach(function (c) {
          append(ul, mk('li', null, c.text + '（引用：' + (c.evidenceIds || []).join(', ') + '）'));
        });
        append(claimsBlock, ul);
        box.appendChild(claimsBlock);
      }
      if (Array.isArray(adv.reviewNotes) && adv.reviewNotes.length > 0) {
        var notesBlock = mk('div', 'advisory-block');
        append(notesBlock, mk('h3', null, '审稿提示（待验证）'));
        var nul = mk('ul');
        adv.reviewNotes.forEach(function (n) { append(nul, mk('li', null, n)); });
        append(notesBlock, nul);
        box.appendChild(notesBlock);
      }
      if (adv.citations && Array.isArray(adv.citations.unknown) && adv.citations.unknown.length > 0) {
        var rej = mk('div', 'advisory-block');
        append(rej, mk('h3', null, '未命中引用（已拒绝）'));
        append(rej, mk('p', 'warn-text', adv.citations.unknown.join(', ')));
        box.appendChild(rej);
      }
      if (Array.isArray(adv.rejectedSuggestions) && adv.rejectedSuggestions.length > 0) {
        append(rej || box, mk('p', 'meta', '拒绝建议数：' + adv.rejectedSuggestions.length));
      }
    }
    if (Array.isArray(snapshot.llmCalls) && snapshot.llmCalls.length > 0) {
      var callsBlock = mk('div', 'advisory-block');
      append(callsBlock, mk('h3', null, '模型调用留痕（llm_calls）'));
      var cul = mk('ul');
      snapshot.llmCalls.forEach(function (c) {
        append(cul, mk('li', null, c.purpose + ' · ' + c.status + (c.errorCode ? ' · ' + c.errorCode : '') + ' · tokens ' + (c.promptTokens || 0) + '+' + (c.completionTokens || 0) + ' · ' + (c.latencyMs || 0) + 'ms'));
      });
      append(callsBlock, cul);
      box.appendChild(callsBlock);
    }
  }

  function renderClaims(snapshot) {
    var box = byId('claimsList');
    if (!box) return;
    clear(box);
    var claims = Array.isArray(snapshot.claims) ? snapshot.claims : [];
    if (claims.length === 0) {
      append(box, mk('p', 'meta', '尚无主张台账（DRAFT 阶段后生成）。'));
      return;
    }
    var ul = mk('ul', 'claim-list');
    claims.forEach(function (claim) {
      var li = mk('li', 'claim-item');
      append(li, mk('span', 'cl-id', claim.id || '—'));
      append(li, ' ');
      append(li, mk('span', 'badge ' + (claim.verification === 'supported' ? 'real' : 'demo'), claim.verification || 'not_checked'));
      append(li, mk('p', 'cl-text', claim.text || ''));
      var refs = [].concat(claim.evidenceIds || [], claim.artifactIds || []);
      append(li, mk('p', 'cl-meta', '引用：' + (refs.join(', ') || '无') + (claim.section ? ' · 章节：' + claim.section : '')));
      if (Array.isArray(claim.numberRefs) && claim.numberRefs.length > 0) {
        append(li, mk('p', 'cl-meta', '复算值：' + claim.numberRefs.map(function (n) { return n.name + '=' + n.value; }).join('；')));
      }
      ul.appendChild(li);
    });
    box.appendChild(ul);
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

  function renderReview(snapshot) {
    var box = byId('reviewList');
    if (!box) return;
    clear(box);
    var findings = Array.isArray(snapshot.findings) ? snapshot.findings : [];
    if (findings.length === 0) {
      append(box, mk('p', 'meta', '尚无审稿发现（REVIEW 阶段后生成）。'));
      return;
    }
    var ul = mk('ul', 'finding-list');
    sortedFindings(findings).forEach(function (f) {
      var li = mk('li', 'finding-item ' + (f.severity || 'minor'));
      append(li, mk('span', 'fi-id', f.id || '—'));
      append(li, ' ');
      append(li, mk('span', 'badge ' + (f.severity === 'blocker' ? 'demo' : ''), (f.severity || '—') + ' · ' + (f.category || '—')));
      append(li, ' ');
      var st = mk('span', 'fi-status ' + (f.status || 'open'), f.status || 'open');
      append(li, st);
      append(li, mk('p', null, f.message || ''));
      if (f.claimId) append(li, mk('p', 'fi-meta', '相关主张：' + f.claimId));
      if (f.suggestedAction) append(li, mk('p', 'fi-meta', '建议：' + f.suggestedAction));
      ul.appendChild(li);
    });
    box.appendChild(ul);
  }

  function renderDecisionForm(snapshot) {
    var box = byId('decisionForm');
    var btn = byId('btnSubmitDecisions');
    if (!box) return;
    clear(box);
    state.decisionControls = [];
    var run = snapshot.run;
    var findings = Array.isArray(snapshot.findings) ? snapshot.findings : [];
    var openBlockers = findings.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; });
    var summary = byId('gateSummary');
    if (run.status === 'waiting_human') {
      summary.textContent = openBlockers.length > 0 ? ('等待人工 · ' + openBlockers.length + ' 条 open blocker') : '等待人工决定';
      summary.className = 'chip warn';
      setProgressMessage('已到达 HUMAN_GATE：请逐条处理 open blocker；全部处理后会修订、复审并定稿。');
    } else if (run.status === 'done') {
      summary.textContent = '人工闸门已完成';
      summary.className = 'chip ok';
      setProgressMessage('运行已完成：已生成最终草案、审稿复核与研究档案。');
    } else if (run.status === 'failed') {
      summary.textContent = '运行失败';
      summary.className = 'chip danger';
      setProgressMessage('运行失败：查看降级/错误提示；未生成伪成功档案。');
    } else {
      summary.textContent = '等待运行';
      summary.className = 'chip';
    }

    if (run.status !== 'waiting_human') {
      btn.disabled = true;
      var decisions = Array.isArray(snapshot.decisions) ? snapshot.decisions : [];
      if (decisions.length === 0) {
        append(box, mk('p', 'meta', run.status === 'done' ? '人工闸门已处理。' : '等待运行到达人工闸门。'));
      } else {
        var ul = mk('ul', 'decision-list');
        decisions.forEach(function (d) {
          var li = mk('li', 'claim-item');
          append(li, mk('span', 'cl-id', (d.findingId || '—') + ' · ' + d.action + ' · ' + d.actor));
          append(li, mk('p', 'cl-text', d.reason || '（无理由）'));
          if (d.editedText) append(li, mk('p', 'cl-meta', '手动改写：' + d.editedText));
          ul.appendChild(li);
        });
        append(box, ul);
      }
      return;
    }

    if (openBlockers.length === 0) {
      btn.disabled = true;
      append(box, mk('p', 'meta', '当前没有 open blocker；若状态仍为等待人工，请刷新或重新提交。'));
      return;
    }
    btn.disabled = false;
    openBlockers.forEach(function (f, index) {
      var wrap = mk('div', 'decision-item');
      append(wrap, mk('div', 'di-head', (index + 1) + '. ' + f.id + ' · ' + f.category + ' · ' + f.claimId));
      append(wrap, mk('p', 'di-message', f.message || ''));
      if (f.suggestedAction) append(wrap, mk('p', 'di-message', '建议：' + f.suggestedAction));

      var selectId = 'decision-action-' + f.id;
      var reasonId = 'decision-reason-' + f.id;
      var editId = 'decision-edit-' + f.id;
      var row = mk('div', 'di-row');
      var labelA = mk('label', null, '处理动作');
      labelA.setAttribute('for', selectId);
      var select = mk('select');
      select.id = selectId;
      ['accept_fix', 'edit', 'override', 'request_more'].forEach(function (action) {
        var opt = mk('option', null, ACTION_LABELS[action]);
        opt.value = action;
        select.appendChild(opt);
      });
      append(row, labelA, select);
      var labelR = mk('label', null, '理由（override 必填；其他动作建议填写）');
      labelR.setAttribute('for', reasonId);
      var reason = mk('textarea');
      reason.id = reasonId;
      reason.rows = 2;
      reason.maxLength = 2000;
      reason.placeholder = '例如：人工确认只保留观察性关联表述，并披露局限';
      append(row, labelR, reason);
      var labelE = mk('label', null, '手动改写文本（仅 edit 使用）');
      labelE.setAttribute('for', editId);
      var edit = mk('textarea');
      edit.id = editId;
      edit.rows = 2;
      edit.maxLength = 4000;
      edit.placeholder = '选择 edit 时填写改写后的主张文本';
      append(row, labelE, edit);
      append(wrap, row);
      box.appendChild(wrap);
      state.decisionControls.push({ findingId: f.id, select: select, reason: reason, edit: edit });
    });
    append(box, mk('p', 'meta', '提交后决定写入 SessionLog 与 decisions；override 记为 overridden，不算系统通过。'));
  }

  function renderReplayAndExport(snapshot) {
    var chip = byId('replayChip');
    var summary = byId('replaySummary');
    var btn = byId('btnCloudExport');
    var run = snapshot.run;
    var replay = snapshot.replay;
    if (replay) {
      chip.textContent = replay.status === 'consistent' ? '回放一致' : (replay.status === 'inconsistent' ? '回放不一致' : replay.status);
      chip.className = 'chip ' + (replay.status === 'consistent' ? 'ok' : 'warn');
      summary.textContent = '回放状态：' + replay.status + '；对比产物 ' + (replay.comparedArtifacts || 0) + '、事件 ' + (replay.comparedEvents || 0) + '、主张 ' + (replay.comparedClaims || 0) + '、发现 ' + (replay.comparedFindings || 0) + '、决定 ' + (replay.comparedDecisions || 0) + '、checkpoint ' + (replay.checkpointsChecked || 0) + '。' + (replay.note || '');
    } else {
      chip.textContent = '未校验';
      chip.className = 'chip';
      summary.textContent = '完成后可导出 research-dossier.md / run-bundle.json / cloud-supplement.json；导出包含真实来源、缺口与降级说明。';
    }
    btn.disabled = !(run.status === 'done');
    if (snapshot.export && Array.isArray(snapshot.export.files)) {
      // export.files is object keyed by filename
      var files = snapshot.export.files;
      var box = byId('exportFiles');
      if (box && box.children.length === 0) {
        append(box, mk('p', 'meta', '上次导出：' + fmtTime(snapshot.export.exportedAt)));
      }
      Object.keys(files || {}).forEach(function (name) {
        var info = files[name];
        if (!info) return;
      });
    }
  }

  function renderSnapshot(snapshot) {
    if (!snapshot || !snapshot.run) return;
    state.snapshot = snapshot;
    var run = snapshot.run;
    state.runId = run.id;
    byId('btnNewRun').hidden = false;
    byId('runMeta').textContent = '运行 ' + run.id + ' · 创建于 ' + fmtTime(run.createdAt) + ' · 证据来源：' + (run.evidenceSource || '—');
    if (snapshot.quota) renderQuota(snapshot.quota);
    var statusLabel = STATUS_LABELS[run.status] || run.status;
    setStatus(statusLabel, run.status === 'done' ? 'ok' : (run.status === 'failed' ? 'danger' : (run.status === 'waiting_human' ? 'warn' : '')));
    byId('phaseChip').textContent = run.phase ? ('阶段：' + run.phase) : ('状态：' + statusLabel);
    renderBanner(run);
    renderSteps(run);
    renderSources(snapshot);
    renderClaims(snapshot);
    renderReview(snapshot);
    renderDecisionForm(snapshot);
    renderLlm(snapshot);
    renderReplayAndExport(snapshot);
    if (run.status === 'done' || run.status === 'failed') {
      closeStream();
      if (run.status === 'done') setProgressMessage('运行完成（FINALIZE）：可导出档案；查看审稿发现与人工决定。');
    } else if (run.status === 'waiting_human') {
      setProgressMessage('已到达 HUMAN_GATE：请处理右侧/下方审稿阻断项。');
    } else {
      setProgressMessage('运行中：' + statusLabel + '（SSE 实时更新）');
    }
    announce('运行状态：' + statusLabel);
  }

  function refreshRun() {
    if (!state.runId) return Promise.resolve();
    return api('/api/runs/' + encodeURIComponent(state.runId)).then(function (res) {
      if (res.ok && res.json) renderSnapshot(res.json);
      else if (res.status === 404) {
        setStatus('运行不存在', 'danger');
      }
    }).catch(function () {
      appendLog('刷新运行状态失败（网络/服务）', 'err');
    });
  }

  function handleEventData(raw) {
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  function openStream(runId) {
    closeStream();
    if (typeof EventSource === 'undefined') {
      appendLog('浏览器不支持 EventSource，改用轮询。', 'err');
      var timer = setInterval(function () {
        if (!state.runId) { clearInterval(timer); return; }
        refreshRun().then(function () {
          if (state.snapshot && (state.snapshot.run.status === 'done' || state.snapshot.run.status === 'failed')) clearInterval(timer);
        });
      }, 1200);
      return;
    }
    var es = new EventSource('/api/runs/' + encodeURIComponent(runId) + '/events');
    state.stream = es;
    es.addEventListener('snapshot', function (ev) {
      var data = handleEventData(ev.data);
      if (data && data.run) {
        appendLog('快照：状态 ' + data.run.status + ' · 已同步 ' + ((data.session && data.session.length) || 0) + ' 条 SessionLog 事件', 'evt');
        renderSnapshot(data);
      }
    });
    es.addEventListener('status', function (ev) {
      var data = handleEventData(ev.data);
      if (!data) return;
      appendLog('状态：' + data.status + (data.phase ? ' · 阶段 ' + data.phase : '') + (data.message ? ' · ' + data.message : ''), 'evt');
      if (data.status === 'waiting_human' || data.status === 'done' || data.status === 'failed') {
        refreshRun();
      } else if (state.snapshot && state.snapshot.run) {
        state.snapshot.run.status = data.status;
        if (data.phase) state.snapshot.run.phase = data.phase;
        if (Array.isArray(data.steps)) state.snapshot.run.steps = data.steps;
        setStatus(STATUS_LABELS[data.status] || data.status, data.status === 'failed' ? 'danger' : (data.status === 'waiting_human' ? 'warn' : ''));
        renderSteps(state.snapshot.run);
      }
    });
    es.addEventListener('session', function (ev) {
      var data = handleEventData(ev.data);
      if (data) appendLog('#' + data.seq + ' ' + data.type + (data.stepId ? ' [' + data.stepId + ']' : ''));
    });
    es.addEventListener('retrieval', function (ev) {
      var data = handleEventData(ev.data);
      if (!data) return;
      appendLog('检索：返回 ' + (data.returned || 0) + ' 张（候选 ' + (data.totalFound || 0) + '，去重 ' + (data.deduped || 0) + '）' + (data.degraded ? ' · 有缺口/降级' : ''), 'evt');
    });
    es.addEventListener('llm', function (ev) {
      var data = handleEventData(ev.data);
      if (!data) return;
      appendLog('模型建议：' + data.status + (data.reason ? '（' + data.reason + '）' : '') + ' · 仅 advisory', data.status === 'degraded' ? 'err' : 'evt');
    });
    es.addEventListener('degradation', function (ev) {
      var data = handleEventData(ev.data);
      if (!data) return;
      appendLog('降级/缺口：' + (data.reasons || []).join(', '), 'err');
    });
    es.addEventListener('done', function (ev) {
      var data = handleEventData(ev.data);
      appendLog('运行结束：' + (data && data.status ? data.status : 'done'), 'evt');
      closeStream();
      refreshRun();
    });
    es.addEventListener('error', function () {
      if (state.snapshot && state.snapshot.run && (state.snapshot.run.status === 'done' || state.snapshot.run.status === 'failed')) {
        closeStream();
        return;
      }
      appendLog('SSE 连接中断，浏览器会自动重连；也可点击刷新/重新查看。', 'err');
    });
  }

  function onSubmitRun(ev) {
    ev.preventDefault();
    if (state.busy) return;
    var question = (byId('cloudQuestion').value || '').trim();
    var context = (byId('cloudContext').value || '').trim();
    if (!question) {
      setProgressMessage('请先输入研究问题。');
      byId('cloudQuestion').focus();
      return;
    }
    state.busy = true;
    var btn = byId('btnCloudRun');
    btn.disabled = true;
    closeStream();
    resetRunView();
    byId('runMeta').textContent = '正在创建运行…';
    appendLog('提交研究问题，创建匿名运行…');
    var body = { question: question };
    if (context) body.context = context;
    api('/api/runs', { method: 'POST', body: body }).then(function (res) {
      if (!res.ok) {
        var err = res.json && res.json.error ? res.json.error : { code: 'HTTP_' + res.status, message: res.text || '请求失败' };
        setProgressMessage('创建失败：' + err.code + ' — ' + err.message + (err.details && err.details.retryAfterSeconds ? '（约 ' + err.details.retryAfterSeconds + ' 秒后重试）' : ''));
        setStatus('创建失败', 'danger');
        appendLog('创建失败：' + err.code + ' ' + err.message, 'err');
        if (res.status === 429) loadSession();
        return;
      }
      state.runId = res.json.runId;
      if (res.json.quota) renderQuota(res.json.quota);
      byId('runMeta').textContent = '运行 ' + state.runId + ' · 已排队';
      setStatus('排队中', 'warn');
      appendLog('已创建 ' + state.runId + '，打开 SSE 事件流…', 'evt');
      openStream(state.runId);
      refreshRun();
    }).catch(function () {
      setProgressMessage('创建运行失败（网络错误）。');
      setStatus('网络错误', 'danger');
    }).then(function () {
      state.busy = false;
      btn.disabled = false;
    });
  }

  function onSubmitDecisions() {
    if (!state.runId || state.decisionControls.length === 0) {
      byId('decisionMessage').textContent = '当前没有可提交的 open blocker 决定。';
      return;
    }
    var decisions = [];
    var message = byId('decisionMessage');
    message.textContent = '';
    for (var i = 0; i < state.decisionControls.length; i += 1) {
      var c = state.decisionControls[i];
      var action = c.select.value;
      var reason = (c.reason.value || '').trim();
      if (action === 'override' && !reason) {
        message.textContent = 'override 必须填写理由（' + c.findingId + '）。';
        c.reason.focus();
        return;
      }
      var item = { findingId: c.findingId, action: action, actor: 'human:anonymous', reason: reason };
      if (action === 'edit' && c.edit.value && c.edit.value.trim()) item.editedText = c.edit.value.trim();
      decisions.push(item);
    }
    var btn = byId('btnSubmitDecisions');
    btn.disabled = true;
    message.textContent = '正在提交人工决定…';
    api('/api/runs/' + encodeURIComponent(state.runId) + '/decisions', { method: 'POST', body: { decisions: decisions } }).then(function (res) {
      if (!res.ok) {
        var err = res.json && res.json.error ? res.json.error : { code: 'HTTP_' + res.status, message: res.text || '提交失败' };
        message.textContent = '提交失败：' + err.code + ' — ' + err.message;
        appendLog('人工决定提交失败：' + err.code, 'err');
        btn.disabled = false;
        return;
      }
      message.textContent = res.json.status === 'done' ? '人工决定已记录，运行已完成。' : '人工决定已记录，仍有阻断项待处理。';
      appendLog('人工决定已提交：' + (res.json.decisions || []).length + ' 条，状态 ' + res.json.status, 'evt');
      refreshRun();
    }).catch(function () {
      message.textContent = '提交失败（网络错误）。';
      btn.disabled = false;
    });
  }

  function downloadTextFile(name, content) {
    var blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    state.exportUrls.push(url);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.className = 'btn small';
    a.textContent = '下载 ' + name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 0);
  }

  function onExport() {
    if (!state.runId) return;
    var btn = byId('btnCloudExport');
    var msg = byId('exportMessage');
    btn.disabled = true;
    msg.textContent = '正在导出并复核…';
    api('/api/runs/' + encodeURIComponent(state.runId) + '/export', { method: 'POST', body: {} }).then(function (res) {
      if (!res.ok) {
        var err = res.json && res.json.error ? res.json.error : { code: 'HTTP_' + res.status, message: res.text || '导出失败' };
        msg.textContent = '导出失败：' + err.code + ' — ' + err.message;
        appendLog('导出失败：' + err.code, 'err');
        btn.disabled = false;
        return;
      }
      state.exportUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } });
      state.exportUrls = [];
      var box = byId('exportFiles');
      clear(box);
      msg.textContent = '导出完成：' + res.json.exportedAt + (res.json.degraded ? '（含降级说明）' : '');
      append(box, mk('p', 'meta', '已通过导出前独立复核；文件已落盘并登记哈希。' + (res.json.degraded ? ' 本次为降级运行，导出已注明原因与缺口。' : '')));
      var names = Object.keys(res.json.files || {});
      names.forEach(function (name) {
        var info = res.json.hashes[name] || {};
        var card = mk('div', 'export-file');
        var row = mk('div', 'ef-row');
        append(row, mk('span', 'ef-name', name), mk('span', 'ef-meta', (info.bytes || 0) + ' B · sha256 ' + shortHash(info.sha256, 16)));
        append(card, row);
        var dl = mk('button', 'btn small', '下载 ' + name);
        dl.type = 'button';
        dl.addEventListener('click', function () { downloadTextFile(name, res.json.files[name]); });
        append(card, dl);
        append(box, card);
      });
      refreshRun();
      btn.disabled = false;
    }).catch(function () {
      msg.textContent = '导出失败（网络错误）。';
      btn.disabled = false;
    });
  }

  function onNewRun() {
    closeStream();
    state.runId = null;
    state.snapshot = null;
    resetRunView();
    byId('btnNewRun').hidden = true;
    byId('runMeta').textContent = '';
    setStatus('空闲', '');
    byId('cloudQuestion').focus();
    loadSession();
  }

  function init() {
    var form = byId('runForm');
    if (form) form.addEventListener('submit', onSubmitRun);
    var submit = byId('btnSubmitDecisions');
    if (submit) submit.addEventListener('click', onSubmitDecisions);
    var exportBtn = byId('btnCloudExport');
    if (exportBtn) exportBtn.addEventListener('click', onExport);
    var newBtn = byId('btnNewRun');
    if (newBtn) newBtn.addEventListener('click', onNewRun);
    resetRunView();
    loadSession();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
