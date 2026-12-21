/* Study Agent · Harness 命令面板（离线增强层；不改变核心 Harness 语义与既有 DOM 行为） */
(function () {
  'use strict';
  if (window.__studyAgentHarnessPalette) return;
  window.__studyAgentHarnessPalette = true;

  var COMMANDS = [
    { id: 'run', group: '运行', label: '运行 / 继续', hint: '执行当前研究问题或继续内置演示', keys: '运行 继续 run 开始', selector: '#btnRun' },
    { id: 'pause', group: '运行', label: '暂停', hint: '暂停内置演示的单步推进', keys: '暂停 pause', selector: '#btnPause' },
    { id: 'demo', group: '运行', label: '载入内置演示', hint: 'UCI 数学成绩 · 7 阶段证据链', keys: '演示 demo 内置 uci', selector: '#btnLoadDemo' },
    { id: 'quick', group: '运行', label: '快速画像（本地 CSV）', hint: '本地数据画像 · 不上传 · 不调用模型', keys: '画像 csv 本地 profile', selector: '#btnQuickProfile' },
    { id: 'new', group: '运行', label: '新建研究', hint: '本地数据画像（最小能力）', keys: '新建 new 研究', selector: '#btnNew' },
    { id: 'workbench', group: '工作区', label: '切换工作台', hint: '产物 / 证据与主张 / 审稿闸门 / 运行轨迹', keys: '工作台 workbench 抽屉 面板', selector: '#btnWbToggle' },
    { id: 'gate', group: '工作区', label: '处理人工闸门', hint: '跳到阻断摘要与你的决定（等待拍板时可用）', keys: '闸门 阻断 审稿 gate 待处理 需要我', selector: '#alertSlot .gate-fixed-bar .gfb-btn, #blockerSummary .bs-item[data-goto-finding]' },
    { id: 'export', group: '工作区', label: '打开导出 / 定稿', hint: '查看复核清单并导出研究档案', keys: '导出 export 定稿 finalize', selector: '#finalizeCard [data-export], #alertSlot [data-export], [data-export="finalize"]' },
    { id: 'step', group: '演示辅助', label: '单步推进（演示辅助）', hint: '演示 / 调试辅助：推进一个阶段', keys: '单步 step 调试', selector: '#btnStep' },
    { id: 'reset', group: '演示辅助', label: '重置演示', hint: '重置内置演示任务', keys: '重置 reset 清空', selector: '#btnReset' },
    { id: 'focus', group: '导航', label: '聚焦研究问题输入框', hint: '回到输入区继续提问', keys: '输入 问题 focus 提问', focus: '#questionInput' },
    { id: 'stream', group: '导航', label: '跳到主内容', hint: '滚动到研究流程与证据区', keys: '主内容 stream 跳转', focus: '#stream' }
  ];

  function byId(id) { return document.getElementById(id); }
  function qsa(sel) { try { return Array.prototype.slice.call(document.querySelectorAll(sel)); } catch (e) { return []; } }
  function resolveTarget(cmd) {
    if (cmd.focus) return byId(cmd.focus.replace(/^#/, ''));
    if (!cmd.selector) return null;
    var parts = cmd.selector.split(',').map(function (s) { return s.trim(); });
    for (var i = 0; i < parts.length; i += 1) {
      var list = qsa(parts[i]);
      for (var j = 0; j < list.length; j += 1) {
        var n = list[j];
        if (!n || n.hidden) continue;
        var st = window.getComputedStyle(n);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        var r = n.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        return n;
      }
    }
    return null;
  }

  function init() {
    if (byId('harnessPalette')) return;
    var btn = byId('btnHarnessCmd');
    var app = byId('app');
    if (!btn || !app) return;

    var wrap = document.createElement('div');
    wrap.className = 'hp-backdrop';
    wrap.id = 'harnessPalette';
    wrap.hidden = true;
    wrap.innerHTML = [
      '<div class="hp-dialog" role="dialog" aria-modal="true" aria-labelledby="hpTitle" aria-describedby="hpDesc">',
      '  <div class="hp-head"><span class="hp-title" id="hpTitle">Harness 命令</span><span class="hp-desc" id="hpDesc">Esc 关闭 · ↑↓ 选择 · Enter 执行</span><button type="button" class="hp-close" id="hpClose" aria-label="关闭命令面板">×</button></div>',
      '  <input class="hp-input" id="hpInput" type="text" role="combobox" aria-expanded="true" aria-controls="hpList" aria-autocomplete="list" aria-label="搜索 Harness 命令" placeholder="搜索命令：运行、演示、工作台、导出…" autocomplete="off" spellcheck="false">',
      '  <div class="hp-list" id="hpList" role="listbox" aria-label="可用命令"></div>',
      '  <div class="hp-foot"><span>Study Agent · Harness</span><span><kbd>⌘K</kbd> / <kbd>Ctrl K</kbd> 打开 · <kbd>Esc</kbd> 关闭</span></div>',
      '</div>'
    ].join('');
    document.body.appendChild(wrap);

    var dialog = wrap.querySelector('.hp-dialog');
    var input = byId('hpInput');
    var list = byId('hpList');
    var closeBtn = byId('hpClose');
    var selected = 0;
    var visible = [];
    var lastFocus = null;

    function isAvailable(cmd) {
      var target = resolveTarget(cmd);
      if (!target) return false;
      if (target.disabled) return false;
      var r = target.getBoundingClientRect();
      var st = window.getComputedStyle(target);
      if (st.display === 'none' || st.visibility === 'hidden' || (r.width === 0 && r.height === 0)) return false;
      return true;
    }

    function rankOf(cmd, q) {
      if (String(cmd.label || '').toLowerCase().indexOf(q) >= 0) return 0;
      if (String(cmd.keys || '').toLowerCase().indexOf(q) >= 0) return 1;
      return 2;
    }

    function filtered(query) {
      var q = String(query || '').trim().toLowerCase();
      if (!q) return COMMANDS.slice();
      var scored = [];
      COMMANDS.forEach(function (cmd, i) {
        if ((cmd.label + ' ' + cmd.hint + ' ' + cmd.keys).toLowerCase().indexOf(q) < 0) return;
        scored.push({ cmd: cmd, rank: rankOf(cmd, q), i: i });
      });
      scored.sort(function (a, b) { return a.rank - b.rank || a.i - b.i; });
      return scored.map(function (x) { return x.cmd; });
    }

    function makeLabel(text, q, cls) {
      var lab = document.createElement('span');
      lab.className = cls || 'hp-item-label';
      if (!q) { lab.textContent = text; return lab; }
      var lower = text.toLowerCase();
      var ql = q.toLowerCase();
      var from = 0;
      var idx = lower.indexOf(ql, from);
      if (idx < 0) { lab.textContent = text; return lab; }
      while (idx >= 0) {
        if (idx > from) lab.appendChild(document.createTextNode(text.slice(from, idx)));
        var mk = document.createElement('mark');
        mk.className = 'hp-hit';
        mk.textContent = text.slice(idx, idx + q.length);
        lab.appendChild(mk);
        from = idx + q.length;
        idx = lower.indexOf(ql, from);
      }
      if (from < text.length) lab.appendChild(document.createTextNode(text.slice(from)));
      return lab;
    }

    function render() {
      var rawQ = String(input.value || '').trim();
      var all = filtered(input.value);
      visible = all.filter(isAvailable);
      if (selected >= visible.length) selected = Math.max(0, visible.length - 1);
      list.textContent = '';
      if (visible.length === 0) {
        var empty = document.createElement('div');
        empty.className = 'hp-empty';
        empty.textContent = all.length === 0 ? '没有匹配的命令' : '当前状态下没有可执行命令';
        list.appendChild(empty);
        input.removeAttribute('aria-activedescendant');
        return;
      }
      var lastGroup = null;
      visible.forEach(function (cmd, idx) {
        if (!rawQ && cmd.group && cmd.group !== lastGroup) {
          var gh = document.createElement('div');
          gh.className = 'hp-group';
          gh.textContent = cmd.group;
          list.appendChild(gh);
          lastGroup = cmd.group;
        }
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'hp-item';
        b.id = 'hp-opt-' + idx;
        b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', idx === selected ? 'true' : 'false');
        b.tabIndex = -1;
        b.dataset.index = String(idx);
        var left = document.createElement('span');
        left.className = 'hp-item-main';
        var lab = makeLabel(cmd.label, rawQ);
        var hint = makeLabel(cmd.hint, rawQ, 'hp-item-hint');
        left.appendChild(lab); left.appendChild(hint);
        var kbd = document.createElement('span');
        kbd.className = 'hp-kbd';
        kbd.textContent = '↵';
        b.appendChild(left); b.appendChild(kbd);
        b.addEventListener('mouseenter', function () { selected = idx; paintSelection(); });
        b.addEventListener('click', function () { execute(cmd); });
        list.appendChild(b);
      });
      input.setAttribute('aria-activedescendant', 'hp-opt-' + selected);
      paintSelection();
    }

    function paintSelection() {
      Array.prototype.forEach.call(list.querySelectorAll('.hp-item'), function (el) {
        var idx = Number(el.dataset.index);
        el.setAttribute('aria-selected', idx === selected ? 'true' : 'false');
        if (idx === selected && el.scrollIntoView) {
          try { el.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
        }
      });
      if (visible.length > 0) input.setAttribute('aria-activedescendant', 'hp-opt-' + selected);
    }

    function openPalette() {
      if (!wrap.hidden) return;
      lastFocus = document.activeElement;
      wrap.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      app.setAttribute('inert', '');
      app.setAttribute('aria-hidden', 'true');
      input.value = '';
      selected = 0;
      render();
      setTimeout(function () { try { input.focus(); } catch (e) { /* ignore */ } }, 0);
    }

    function closePalette(opts) {
      if (wrap.hidden) return;
      wrap.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      app.removeAttribute('inert');
      app.removeAttribute('aria-hidden');
      if (!opts || opts.restoreFocus !== false) {
        try { (lastFocus && document.contains(lastFocus) ? lastFocus : btn).focus(); } catch (e) { /* ignore */ }
      }
    }

    function execute(cmd) {
      if (!cmd) return;
      closePalette({ restoreFocus: false });
      var target = resolveTarget(cmd);
      if (!target) return;
      if (cmd.focus) {
        try { target.focus(); } catch (e) { /* ignore */ }
        if (target.scrollIntoView) { try { target.scrollIntoView({ block: 'center' }); } catch (e) { /* ignore */ } }
        return;
      }
      try { target.click(); } catch (e) { /* ignore */ }
    }

    btn.addEventListener('click', openPalette);
    closeBtn.addEventListener('click', function () { closePalette(); });
    wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) closePalette(); });
    input.addEventListener('input', function () { selected = 0; render(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePalette(); return; }
      if (e.key === 'ArrowDown') {
        e.preventDefault(); e.stopPropagation();
        if (visible.length) { selected = (selected + 1) % visible.length; paintSelection(); }
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation();
        if (visible.length) { selected = (selected - 1 + visible.length) % visible.length; paintSelection(); }
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault(); e.stopPropagation();
        if (visible[selected]) execute(visible[selected]);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        closeBtn.focus();
      }
    });
    closeBtn.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
      if (e.key === 'Tab') { e.preventDefault(); input.focus(); }
    });
    dialog.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
    });
    window.addEventListener('keydown', function (e) {
      var isK = (e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey) && !e.altKey;
      if (isK) {
        e.preventDefault();
        e.stopPropagation();
        if (wrap.hidden) openPalette(); else closePalette();
      }
    }, true);
    // 状态变化时若面板仍开着，刷新可用命令（不改变焦点）
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () {
        if (!wrap.hidden) render();
      });
      mo.observe(byId('stream') || app, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'class'] });
    }
  }

  /* ---------------- T-34 指挥台增强层（仅 Harness 单文件） ---------------- */

  var ICON_CSV = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11M6 2.5v11M10.5 2.5v11"/></svg>';
  var ICON_DEMO = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 8h3l1.6-3.2 2.6 6.4 1.6-3.2h3.6"/><circle cx="14" cy="8" r="0.9" fill="currentColor" stroke="none"/></svg>';

  function decorateEntry(btn, kind) {
    if (!btn || btn.getAttribute('data-we-decor')) return;
    btn.setAttribute('data-we-decor', kind);
    var ico = document.createElement('span');
    ico.className = 'we-ico';
    ico.setAttribute('aria-hidden', 'true');
    ico.innerHTML = kind === 'csv' ? ICON_CSV : ICON_DEMO;
    btn.insertBefore(ico, btn.firstChild);
    var arrow = document.createElement('span');
    arrow.className = 'we-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '→';
    btn.appendChild(arrow);
  }

  function decorateWelcome() {
    var card = byId('welcomeCard');
    if (!card) return;
    if (!card.querySelector('.welcome-eyebrow')) {
      var eb = document.createElement('div');
      eb.className = 'welcome-eyebrow';
      eb.innerHTML = '<span class="we-live"><i aria-hidden="true"></i>WORKSPACE READY</span>' +
        '<span class="we-sep" aria-hidden="true">/</span><span>离线可运行</span>' +
        '<span class="we-sep" aria-hidden="true">/</span><span>0 模型调用</span>';
      card.insertBefore(eb, card.firstChild);
    }
    decorateEntry(byId('btnQuickProfile'), 'csv');
    decorateEntry(byId('btnLoadDemo'), 'demo');
  }

  function polishExportModal() {
    var modal = byId('exportModal');
    if (!modal || modal.hidden) return;
    qsa('#exportModal .er-list li').forEach(function (li) {
      if (li.getAttribute('data-er-clean') === '1') return;
      var t = li.textContent || '';
      var cleaned = t.replace(/\s*·\s*$/, '');
      if (cleaned !== t) li.textContent = cleaned;
      li.setAttribute('data-er-clean', '1');
    });
  }

  function initStageFocus() {
    var list = byId('stages');
    var host = byId('stageNow');
    if (!list || !host) return;
    var lastKey = '';
    function refresh() {
      var items = qsa('#stages .stage');
      if (items.length === 0) return;
      var cur = list.querySelector('.stage[aria-current="step"]') || list.querySelector('.stage.active, .stage.waiting, .stage.ready');
      if (!cur) {
        var doneItems = items.filter(function (s) { return s.classList.contains('done'); });
        cur = doneItems.length ? doneItems[doneItems.length - 1] : items[0];
      }
      var num = cur.getAttribute('data-stage') || '1';
      if (num.length < 2) num = '0' + num;
      var nameEl = cur.querySelector('.stage-name');
      var name = nameEl ? nameEl.textContent : '';
      var state = 'idle';
      var label = '待开始';
      if (cur.classList.contains('waiting')) { state = 'waiting'; label = '等待人工闸门'; }
      else if (cur.classList.contains('active')) { state = 'active'; label = '运行中'; }
      else if (cur.classList.contains('ready')) { state = 'ready'; label = '待导出'; }
      else if (cur.classList.contains('done')) { state = 'done'; label = '已完成'; }
      else if (cur.getAttribute('aria-current') === 'step') {
        var chipEl = byId('statusChip');
        label = (chipEl && chipEl.textContent && chipEl.textContent.indexOf('已暂停') >= 0) ? '已暂停' : '当前阶段';
      }
      var key = num + '|' + name + '|' + state + '|' + label;
      if (key === lastKey) return;
      lastKey = key;
      host.textContent = '';
      var dot = document.createElement('i');
      dot.className = 'sn-dot ' + state;
      dot.setAttribute('aria-hidden', 'true');
      var txt = document.createElement('span');
      txt.className = 'sn-text';
      txt.textContent = num + ' / 07 · ' + name + ' · ' + label;
      host.appendChild(dot);
      host.appendChild(txt);
      host.setAttribute('data-state', state);
      var scroller = list.closest ? list.closest('.progress-scroll') : null;
      if (scroller && scroller.scrollWidth > scroller.clientWidth + 4) {
        var sr = scroller.getBoundingClientRect();
        var cr = cur.getBoundingClientRect();
        var target = scroller.scrollLeft + (cr.left - sr.left) - (scroller.clientWidth - cr.width) / 2;
        target = Math.max(0, Math.min(scroller.scrollWidth - scroller.clientWidth, target));
        if (Math.abs(target - scroller.scrollLeft) > 20) scroller.scrollLeft = target;
      }
    }
    if (window.MutationObserver) {
      var mo = new MutationObserver(refresh);
      mo.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-current'] });
    }
    refresh();
  }

  function initEnhancements() {
    if (window.__studyAgentHarnessEnhance) return;
    window.__studyAgentHarnessEnhance = true;

    var stream = byId('stream');
    var modal = byId('exportModal');
    var alertSlot = byId('alertSlot');
    var raf = 0;
    function runSync() {
      raf = 0;
      decorateWelcome();
      polishExportModal();
      syncGateBar();
    }
    function schedule() {
      if (raf) return;
      raf = (window.requestAnimationFrame || function (fn) { return setTimeout(fn, 50); })(runSync);
    }

    // 闸门固定条与流内阻断摘要去重：摘要进入可视区时淡出固定条，滚离后恢复。
    function syncGateBar() {
      var bar = alertSlot ? alertSlot.querySelector('.gate-fixed-bar') : null;
      if (!bar || !stream) return;
      var summary = byId('blockerSummary');
      var away = false;
      if (summary) {
        var sr = stream.getBoundingClientRect();
        var br = summary.getBoundingClientRect();
        var overlap = Math.min(sr.bottom, br.bottom) - Math.max(sr.top, br.top);
        away = overlap > Math.min(br.height, 84) * 0.6;
      }
      var active = document.activeElement;
      if (active && bar.contains(active)) away = false;
      if (away) bar.classList.add('gfb-away');
      else bar.classList.remove('gfb-away');
    }

    decorateWelcome();
    polishExportModal();
    syncGateBar();
    initStageFocus();

    // 让 toast 始终浮在 composer 上方（高度随视口/换行变化）。
    var composer = byId('composer');
    function syncComposerHeight() {
      if (!composer) return;
      var h = Math.round(composer.getBoundingClientRect().height);
      if (h > 0) document.documentElement.style.setProperty('--composer-h', h + 'px');
    }
    syncComposerHeight();
    if (window.ResizeObserver && composer) {
      try { new ResizeObserver(syncComposerHeight).observe(composer); } catch (e) { /* ignore */ }
    }

    if (stream) stream.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    if (window.MutationObserver) {
      var mo = new MutationObserver(schedule);
      if (stream) mo.observe(stream, { childList: true, subtree: false });
      if (alertSlot) mo.observe(alertSlot, { childList: true, subtree: true });
      if (modal) mo.observe(modal, { childList: true, subtree: false });
    }
  }

  /* ---------------- T-71 证据链跳转定位（仅 Harness 单文件） ----------------
     app.selectClaim 每次 renderWorkbench 都会把 #wbPanel.scrollTop 归零，且只 focus({preventScroll:true})：
     1) 点「查看证据链」跳到工作台主张时，选中的主张（如 clm-011 第 11/12 条）在 y≈1053 处不可见；
     2) 在列表里点选第 N 条主张后列表滚回顶部，丢失阅读位置。
     这里在捕获阶段记录列表内点击前的 scrollTop，在 app 处理器重渲染之后恢复；
     跳转类点击（[data-jump-claim] 或工作台外 [data-claim]）则把选中的主张滚到工作台面板中部。 */
  function initClaimJumpReveal() {
    if (window.__studyAgentClaimJumpReveal) return;
    window.__studyAgentClaimJumpReveal = true;
    var saved = null;
    function panelOf(el) {
      var p = el && el.closest ? el.closest('#wbPanel') : null;
      return p || byId('wbPanel');
    }
    function revealSelected() {
      var sel = document.querySelector('#wbPanel [data-claim][aria-pressed="true"]');
      var panel = panelOf(sel);
      if (!sel || !panel) return;
      var pr = panel.getBoundingClientRect();
      var sr = sel.getBoundingClientRect();
      if (pr.height <= 0) return;
      if (sr.top >= pr.top + 12 && sr.bottom <= pr.bottom - 12) return;
      var targetTop = pr.top + Math.max(12, (pr.height - sr.height) / 2);
      var max = Math.max(0, panel.scrollHeight - panel.clientHeight);
      var next = Math.max(0, Math.min(max, panel.scrollTop + (sr.top - targetTop)));
      if (Math.abs(next - panel.scrollTop) > 1) panel.scrollTop = next;
    }
    document.addEventListener('click', function (e) {
      var c = e.target && e.target.closest ? e.target.closest('#wbPanel [data-claim]') : null;
      saved = c ? panelOf(c).scrollTop : null;
    }, true);
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target : null;
      if (!el) return;
      var jump = el.closest('[data-jump-claim]');
      var inPanelClaim = el.closest('#wbPanel [data-claim]');
      var anyClaim = el.closest('[data-claim]');
      var restore = inPanelClaim ? saved : null;
      saved = null;
      if (!jump && !anyClaim) return;
      var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
      raf(function () {
        setTimeout(function () {
          if (restore != null) {
            var panel = byId('wbPanel');
            if (panel) panel.scrollTop = restore;
          } else {
            revealSelected();
          }
        }, 30);
      });
    });
  }

  /* ---------------- T-77/T-78 待处理审稿发现状态词去重（仅 Harness 单文件） ----------------
     .fd-item（工作台主张详情里的审稿发现）与 .review-row（对话流审稿卡）在待处理态同时渲染
     严重级别标签「建议/阻断」与状态标签「待处理 · 建议/待处理 · 阻断」，同一词出现两次。
     T-68 只覆盖 .finding / .finding-card / .review-row.blocker；T-78 补上 .review-row 的
     非阻断（建议）待处理行。app.js 不给这两类行标状态，这里用 MutationObserver 在每次
     重渲染后按 .f-status 文案标记 data-status="open"/"done"，配合 harness.css 在 open 时
     隐藏前一个严重级别标签（DOM 文本保留）。 */
  function initFindingDedupe() {
    if (window.__studyAgentFindingDedupe) return;
    window.__studyAgentFindingDedupe = true;
    function mark(root) {
      if (!root || !root.querySelectorAll) return;
      Array.prototype.forEach.call(root.querySelectorAll('.fd-item, .review-row'), function (item) {
        if (item.hasAttribute('data-status')) return;
        var st = item.querySelector('.fd-top > .f-status, .rr-top > .f-status');
        if (!st) return;
        item.setAttribute('data-status', String(st.textContent || '').indexOf('待处理') === 0 ? 'open' : 'done');
      });
    }
    mark(document);
    if (!window.MutationObserver) return;
    [byId('wbPanel'), byId('streamInner') || byId('stream')].forEach(function (host) {
      if (!host) return;
      new MutationObserver(function () { mark(host); }).observe(host, { childList: true, subtree: true });
    });
  }

  /* ---------------- T-79 可见文案去原始枚举/开发术语（仅 Harness 单文件） ----------------
     运行时会话消息与静态文案夹带内部枚举/开发术语（weak、needs_evidence、open blocker、
     major/minor、pairwise_complete），直接显示在审稿发现、审稿卡说明、证据卡局限、分析表
     与图表脚注里。legacy 的 app.js/运行时不可改，这里只在 Harness 可见节点上做精确短语
     替换（折叠技术详情、运行轨迹、原文引用、导出 Markdown 原文保持原样）。 */
  var VERIFY_ENUM_ZH = {
    supported: '有依据', weak: '证据较弱', needs_evidence: '需补证据',
    unsupported: '无依据', contradicted: '与证据矛盾', not_checked: '未核验'
  };
  function polishCopyText(s) {
    if (!s) return s;
    var out = s;
    out = out.replace(/主张核验状态为 (supported|weak|needs_evidence|unsupported|contradicted|not_checked)，证据强度有限：/g, function (m, k) {
      return '主张核验状态为「' + VERIFY_ENUM_ZH[k] + '」，证据强度有限：';
    });
    out = out.replace(/主张标为 (supported|weak|needs_evidence|unsupported|contradicted|not_checked) 且缺少证据\/产物支持：/g, function (m, k) {
      return '主张标为「' + VERIFY_ENUM_ZH[k] + '」且缺少证据/产物支持：';
    });
    out = out.replace(/只有 open blocker 阻断定稿，major\/minor 保持 open 披露。/g, '只有待处理的阻断项会阻断定稿，建议级发现保持待处理并如实披露。');
    out = out.replace(/仅用于演示类别门控与 weak\/needs_evidence。/g, '仅用于演示类别门控与「证据较弱 / 需补证据」状态。');
    out = out.replace(/pairwise_complete（缺失/g, '成对完整（缺失');
    out = out.replace(/缺失处理：pairwise_complete/g, '缺失处理：成对完整');
    return out;
  }
  function initCopyPolish() {
    if (window.__studyAgentCopyPolish) return;
    window.__studyAgentCopyPolish = true;
    var SELECTOR = '.rr-sub, .fd-msg, .fc-msg, .f-msg, .mini-note, .ef-limits, .stat-table td, svg text, svg tspan';
    function polish(root) {
      if (!root || !root.querySelectorAll) return;
      var list = Array.prototype.slice.call(root.querySelectorAll(SELECTOR));
      if (root.nodeType === 1 && root.matches && root.matches(SELECTOR)) list.push(root);
      list.forEach(function (el) {
        if (el.closest && el.closest('details, .sr-only, .tech-details, .trace-detail, .claim-text')) return;
        Array.prototype.forEach.call(el.childNodes, function (n) {
          if (n.nodeType !== 3) return;
          var v = n.nodeValue;
          var nv = polishCopyText(v);
          if (nv !== v) n.nodeValue = nv;
        });
      });
    }
    polish(document);
    if (!window.MutationObserver) return;
    [byId('streamInner') || byId('stream'), byId('wbPanel'), byId('exportModal')].forEach(function (host) {
      if (!host) return;
      new MutationObserver(function () { polish(host); }).observe(host, { childList: true, subtree: true });
    });
  }

  /* ---------------- T-92 导出弹窗 / 只读回放 / 产物定位（仅 Harness 单文件） ----------------
     只改 Harness 层：不触碰 app.js / legacy 模板；通过 DOM 捕获与 MutationObserver 增强。
     所有哈希、字节数、字符数基于与下载相同的精确字符串；不写 storage、不联网。 */
  function escOffT92(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function utf8BytesT92(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var s = unescape(encodeURIComponent(str));
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
    return out;
  }
  function sha256HexT92(str) {
    var bytes = utf8BytesT92(str);
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var l = bytes.length;
    var total = ((l + 9 + 63) >> 6) << 6;
    var p = new Uint8Array(total);
    p.set(bytes);
    p[l] = 0x80;
    var bitLen = l * 8;
    var hi = Math.floor(bitLen / 4294967296);
    var lo = bitLen >>> 0;
    p[total - 8] = (hi >>> 24) & 255; p[total - 7] = (hi >>> 16) & 255; p[total - 6] = (hi >>> 8) & 255; p[total - 5] = hi & 255;
    p[total - 4] = (lo >>> 24) & 255; p[total - 3] = (lo >>> 16) & 255; p[total - 2] = (lo >>> 8) & 255; p[total - 1] = lo & 255;
    function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
    var w = new Uint32Array(64);
    for (var off = 0; off < total; off += 64) {
      for (var i = 0; i < 16; i += 1) {
        w[i] = ((p[off + i * 4] << 24) | (p[off + i * 4 + 1] << 16) | (p[off + i * 4 + 2] << 8) | p[off + i * 4 + 3]) >>> 0;
      }
      for (var j = 16; j < 64; j += 1) {
        var s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        var s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var t = 0; t < 64; t += 1) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0; d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    var hex = '';
    for (var k = 0; k < 8; k += 1) hex += ('00000000' + H[k].toString(16)).slice(-8);
    return hex;
  }
  function fmtOffNum(n) { var v = Number(n); return isFinite(v) ? v.toLocaleString('en-US') : '—'; }
  function fmtOffTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '/' + p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function announceOffT92(text) {
    var el = byId('routeAnnounce') || byId('gateAnnouncement');
    if (el) el.textContent = String(text || '');
  }
  function clearNodeT92(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }

  var t92 = {
    open: false, componentOpen: false, error: null, errorAddedInert: false, previewOpen: false,
    exportData: null, cache: null, replayOpen: false, capturing: false, suppress: false, refreshing: false,
    sig: '', runProbe: { key: '', runId: '—', engine: '—', events: 0, artifacts: '—', runReplay: null },
    probeDoneForSig: '', evidenceIds: null, claimIds: null, artifactMap: null,
    replayResultText: '', lastExportTrigger: null, errorTrigger: null, copyTimers: {}, highlightTimer: null,
    modalObserver: null, panelObserver: null, tabsObserver: null, workbenchObserver: null
  };

  function t92StatusText() { var el = byId('statusChip'); return el ? String(el.textContent || '').trim() : ''; }
  function t92TabCount(tab) {
    var el = byId('wbtab-' + tab);
    var cnt = el ? el.querySelector('.cnt') : null;
    var n = cnt ? parseInt(String(cnt.textContent || '0').replace(/[^0-9]/g, ''), 10) : 0;
    return isFinite(n) ? n : 0;
  }
  function t92RunSig() {
    return [t92StatusText(), t92TabCount('trace'), t92TabCount('artifacts'), t92TabCount('evidence')].join('|');
  }
  function t92EngineFromStream() {
    var stream = byId('stream');
    var m = stream ? String(stream.textContent || '').match(/(study-agent-harness@[0-9A-Za-z._-]+)/) : null;
    return m ? m[1] : '—';
  }
  function t92TabSelected() {
    var btn = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]');
    return btn ? btn.getAttribute('data-wb-tab') : '';
  }
  function t92WorkbenchOpen() {
    var app = byId('app');
    var wb = byId('workbench');
    if (!app || !wb) return false;
    if (wb.classList.contains('open')) return true;
    if (window.innerWidth <= 1023) return false;
    return !app.classList.contains('wb-closed');
  }
  function t92SyncBodyClass() {
    document.body.classList.toggle('harness-wb-open', t92WorkbenchOpen());
  }

  // ---------- 运行记录 / 回放结果探测（只读 DOM，不改运行数据） ----------
  function t92SyncSig() {
    var sig = t92RunSig();
    if (sig !== t92.sig) {
      t92.sig = sig;
      t92.runProbe = { key: sig, runId: '—', engine: t92EngineFromStream(), events: t92TabCount('trace'), artifacts: '—', runReplay: null };
      t92.evidenceIds = null;
      t92.claimIds = null;
      t92.artifactMap = null;
      t92.probeDoneForSig = '';
      t92.replayResultText = '';
    }
    if (t92.runProbe.engine === '—') t92.runProbe.engine = t92EngineFromStream();
  }
  function t92ReadTracePanel() {
    var items = qsa('#wbPanel .trace-item');
    if (items.length > 0) {
      var firstDetail = items[0].querySelector('.trace-detail');
      var fd = firstDetail ? firstDetail.textContent : '';
      var rm = fd.match(/runId=([^\s·]+)/);
      if (rm && rm[1] && rm[1] !== '—') t92.runProbe.runId = rm[1];
      var em = fd.match(/engine=([^\s·]+)/);
      if (em && em[1] && em[1] !== '—') t92.runProbe.engine = em[1];
      for (var i = 0; i < items.length; i += 1) {
        if (String(items[i].textContent || '').indexOf('run_finished') >= 0) {
          var td = items[i].querySelector('.trace-detail');
          var am = td ? String(td.textContent || '').match(/artifacts=(\d+)/) : null;
          if (am) t92.runProbe.artifacts = am[1];
        }
      }
    }
    var summary = document.querySelector('#wbPanel .wb-summary');
    if (summary) {
      var sm = String(summary.textContent || '').match(/(study-agent-harness@[0-9A-Za-z._-]+)/);
      if (sm) t92.runProbe.engine = sm[1];
    }
    t92.runProbe.events = t92TabCount('trace') || items.length || t92.runProbe.events;
    var box = document.querySelector('#wbPanel .replay-box');
    if (box) {
      if (!box.querySelector('.replay-readonly-title')) {
        var h = document.createElement('h3');
        h.className = 'replay-readonly-title';
        h.textContent = '回放记录（只读）';
        box.insertBefore(h, box.firstChild);
      }
      var res = box.querySelector('.lp.ok, .lp.bad');
      if (res) {
        res.setAttribute('role', 'status');
        res.setAttribute('aria-live', 'polite');
        res.setAttribute('aria-atomic', 'true');
        t92.replayResultText = String(res.textContent || '').trim();
      }
    }
  }
  function t92ProbeTraceTransient() {
    var cur = t92TabSelected();
    if (cur === 'trace') { t92ReadTracePanel(); return; }
    if (!t92WorkbenchOpen()) return;
    var traceBtn = byId('wbtab-trace');
    if (!traceBtn) return;
    var backTab = cur || 'artifacts';
    var panel = byId('wbPanel');
    var panelScroll = panel ? panel.scrollTop : 0;
    var stream = byId('stream');
    var streamScroll = stream ? stream.scrollTop : 0;
    t92.suppress = true;
    try {
      traceBtn.click();
      t92ReadTracePanel();
      var backBtn = byId('wbtab-' + backTab);
      if (backBtn) backBtn.click();
    } catch (e) { /* ignore */ }
    t92.suppress = false;
    if (panel) panel.scrollTop = panelScroll;
    if (stream) stream.scrollTop = streamScroll;
  }
  function t92ParseDossierReplay() {
    var items = qsa('#wbPanel .dossier-preview .dp-item');
    for (var i = 0; i < items.length; i += 1) {
      var k = items[i].querySelector('.dp-k');
      if (!k || String(k.textContent || '').trim() !== '回放状态') continue;
      var v = items[i].querySelector('.dp-v');
      var sub = items[i].querySelector('.dp-sub');
      var label = v ? String(v.textContent || '').trim() : '';
      var subText = sub ? String(sub.textContent || '').trim() : '';
      var status = label.indexOf('一致') >= 0 && label.indexOf('不一致') < 0 ? 'consistent'
        : (label.indexOf('不一致') >= 0 ? 'inconsistent' : (label.indexOf('失败') >= 0 ? 'failed' : 'not_checked'));
      var am = subText.match(/产物\s+(\d+)/);
      var em = subText.match(/事件\s+(\d+)/);
      return {
        status: status, label: label || '回放未检查', sub: subText,
        comparedArtifacts: am ? am[1] : '—', comparedEvents: em ? em[1] : '—'
      };
    }
    return null;
  }
  function t92CollectArtifactMap() {
    var map = {};
    qsa('#wbPanel .artifact-row').forEach(function (row) {
      var key = row.getAttribute('data-artifact');
      if (!key) return;
      var meta = row.querySelector('.a-meta');
      var text = meta ? String(meta.textContent || '') : '';
      var re = /art-[a-z0-9]+(?:-[a-z0-9]+)*-v\d+/g;
      var m = text.match(re) || [];
      m.forEach(function (id) { map[id] = key; });
      // 当前产物 id 也可能只显示在详情版本行；按行文本兜底
      if (m.length === 0) {
        var t = String(row.textContent || '').match(re) || [];
        t.forEach(function (id) { map[id] = key; });
      }
    });
    t92.artifactMap = map;
  }
  function t92ProbeOfflineData() {
    t92SyncSig();
    if (t92.probeDoneForSig === t92.sig) return;
    if (!t92WorkbenchOpen()) return;
    if (t92TabSelected() !== 'artifacts') return;
    if (!(t92TabCount('trace') > 0)) return;
    var statusText = t92StatusText();
    if (/运行中|已暂停|等待/.test(statusText)) return;
    var active = document.activeElement;
    if (active && active.closest && active.closest('#wbReplayBox')) return;
    var activeKey = active && active.getAttribute ? active.getAttribute('data-artifact') : null;
    var activeId = active && active.id && active.id !== 'wbPanel' ? active.id : null;
    var panel = byId('wbPanel');
    var panelScroll = panel ? panel.scrollTop : 0;
    var stream = byId('stream');
    var streamScroll = stream ? stream.scrollTop : 0;
    t92.suppress = true;
    try {
      var traceBtn = byId('wbtab-trace');
      if (traceBtn) traceBtn.click();
      t92ReadTracePanel();
      var evBtn = byId('wbtab-evidence');
      if (evBtn) evBtn.click();
      var claimsSet = {};
      var evSet = {};
      var origSub = t92TabSelected() !== 'trace' && byId('evtab-claims') && byId('evtab-claims').getAttribute('aria-selected') === 'true' ? 'claims' : 'evidences';
      function collectEvidencePanel() {
        qsa('#wbPanel [data-claim]').forEach(function (el) { var id = el.getAttribute('data-claim'); if (id) claimsSet[id] = true; });
        qsa('#wbPanel [data-evidence-id]').forEach(function (el) { var id = el.getAttribute('data-evidence-id'); if (id) evSet[id] = true; });
      }
      collectEvidencePanel();
      var subEv = byId('evtab-evidences');
      if (subEv && subEv.getAttribute('aria-selected') !== 'true') { subEv.click(); collectEvidencePanel(); }
      var subClaims = byId('evtab-claims');
      if (origSub === 'claims' && subClaims && subClaims.getAttribute('aria-selected') !== 'true') { subClaims.click(); collectEvidencePanel(); }
      t92.claimIds = claimsSet;
      t92.evidenceIds = evSet;
      var artBtn = byId('wbtab-artifacts');
      if (artBtn) artBtn.click();
      t92CollectArtifactMap();
    } catch (e) { /* ignore */ }
    t92.suppress = false;
    if (panel) panel.scrollTop = panelScroll;
    if (stream) stream.scrollTop = streamScroll;
    t92.probeDoneForSig = t92.sig;
    var target = null;
    if (activeKey) target = document.querySelector('#wbPanel [data-artifact="' + activeKey + '"]');
    if (!target && activeId) { var cand = document.getElementById(activeId); if (cand && cand.isConnected) target = cand; }
    if (target && target.isConnected) {
      try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }

  // ---------- 产物页签：回放块 + 输入引用真实定位 ----------
  function t92InjectReplayBox() {
    var panel = byId('wbPanel');
    if (!panel) return;
    var box = byId('wbReplayBox');
    var idle = t92TabCount('trace') === 0 && /待运行|未运行|空闲|尚未/.test(t92StatusText());
    if (idle) { if (box) box.remove(); return; }
    if (!box) {
      box = document.createElement('section');
      box.id = 'wbReplayBox';
      box.className = 'replay-box wb-replay-box';
      box.setAttribute('aria-label', '回放记录（只读）');
      panel.insertBefore(box, panel.firstChild);
    }
    var rp = t92.runProbe;
    var rr = rp.runReplay;
    var status = rr ? rr.status : 'not_checked';
    var label = rr && rr.label ? rr.label : '回放未检查';
    var comparedArtifacts = rr && rr.comparedArtifacts && rr.comparedArtifacts !== '—' ? rr.comparedArtifacts : (rp.artifacts !== '—' ? rp.artifacts : '—');
    var comparedEvents = rr && rr.comparedEvents && rr.comparedEvents !== '—' ? rr.comparedEvents : (rp.events ? String(rp.events) : '—');
    var resultText = t92.replayResultText || '';
    var resKind = resultText.indexOf('回放一致') === 0 ? 'ok' : (resultText.indexOf('回放不一致') === 0 || resultText.indexOf('回放失败') === 0 ? 'bad' : '');
    var sig = [status, label, comparedArtifacts, comparedEvents, rp.runId, rp.engine, resultText].join('|');
    if (box.getAttribute('data-sig') === sig) return;
    var prevActive = document.activeElement;
    var wasReplayBtn = Boolean(prevActive && prevActive.getAttribute && (prevActive.getAttribute('data-replay') === 'artifacts' || prevActive.getAttribute('data-harness-locate')));
    clearNodeT92(box);
    var head = document.createElement('div');
    head.className = 'wbr-head';
    var title = document.createElement('h3');
    title.className = 'replay-readonly-title';
    title.textContent = '回放记录（只读）';
    head.appendChild(title);
    var chip = document.createElement('span');
    chip.className = 'tag ' + (status === 'consistent' ? 'ok' : (status === 'inconsistent' || status === 'failed' ? 'bad' : ''));
    chip.textContent = label;
    head.appendChild(chip);
    box.appendChild(head);
    var info = document.createElement('p');
    info.className = 'lp wbr-info';
    info.textContent = '运行 ID ' + rp.runId + ' · 引擎 ' + rp.engine + ' · 对比产物 ' + comparedArtifacts + ' · 事件 ' + comparedEvents;
    box.appendChild(info);
    var desc = document.createElement('p');
    desc.className = 'lp wbr-desc';
    desc.textContent = '运行记录来自本次运行真值；回放只读重算，不修改当前运行状态、证据、主张、决定或产物。';
    box.appendChild(desc);
    if (resultText) {
      var rtitle = document.createElement('p');
      rtitle.className = 'mini-note wbr-result-title';
      rtitle.textContent = '只读回放结果';
      box.appendChild(rtitle);
      var res = document.createElement('p');
      res.className = 'lp ' + resKind;
      res.id = 'wbReplayResultArtifacts';
      res.setAttribute('role', 'status');
      res.setAttribute('aria-live', 'polite');
      res.setAttribute('aria-atomic', 'true');
      res.textContent = resultText;
      box.appendChild(res);
    }
    var actions = document.createElement('div');
    actions.className = 'wbr-actions';
    var events = t92TabCount('trace');
    var running = /运行中|已暂停|等待/.test(t92StatusText());
    var replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'btn sm';
    replayBtn.setAttribute('data-replay', 'artifacts');
    replayBtn.textContent = '回放本次运行';
    replayBtn.disabled = events === 0 || running;
    actions.appendChild(replayBtn);
    [['trace', '查看运行轨迹'], ['evidence', '查看证据'], ['claims', '查看主张']].forEach(function (item) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn sm';
      b.setAttribute('data-harness-locate', item[0]);
      b.textContent = item[1];
      actions.appendChild(b);
    });
    box.appendChild(actions);
    box.setAttribute('data-sig', sig);
    if (wasReplayBtn) {
      var focusTarget = box.querySelector('[data-replay="artifacts"], [data-harness-locate="' + (prevActive.getAttribute('data-harness-locate') || '') + '"]') || box.querySelector('[data-replay="artifacts"]');
      if (focusTarget) { try { focusTarget.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
  }
  function t92EnhanceArtifactRefs() {
    if (!t92.evidenceIds || !t92.claimIds || !t92.artifactMap) return;
    var dls = qsa('#wbPanel .artifact-detail dl.kv');
    dls.forEach(function (dl) {
      var children = Array.prototype.slice.call(dl.children || []);
      for (var i = 0; i < children.length - 1; i += 1) {
        var dt = children[i];
        if (!dt || dt.tagName !== 'DT' || String(dt.textContent || '').trim() !== '输入引用') continue;
        var dd = children[i + 1];
        if (!dd || dd.tagName !== 'DD' || dd.getAttribute('data-harness-refs') === '1') continue;
        dd.setAttribute('data-harness-refs', '1');
        var raw = String(dd.textContent || '').trim();
        if (!raw || raw === '—') continue;
        var tokens = raw.split(/\s*,\s*/).filter(Boolean);
        clearNodeT92(dd);
        tokens.forEach(function (tok, idx) {
          if (idx > 0) dd.appendChild(document.createTextNode(', '));
          var id = String(tok || '').trim();
          if (!id) return;
          if (t92.evidenceIds && t92.evidenceIds[id]) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'link-btn harness-ref-link';
            b.setAttribute('data-goto-wb-evidence', id);
            b.setAttribute('aria-label', '查看证据卡：' + id);
            b.textContent = id;
            dd.appendChild(b);
          } else if (t92.claimIds && t92.claimIds[id]) {
            var c = document.createElement('button');
            c.type = 'button';
            c.className = 'link-btn harness-ref-link';
            c.setAttribute('data-jump-claim', id);
            c.setAttribute('aria-label', '查看主张：' + id);
            c.textContent = id;
            dd.appendChild(c);
          } else if (t92.artifactMap && t92.artifactMap[id]) {
            var a = document.createElement('button');
            a.type = 'button';
            a.className = 'link-btn harness-ref-link';
            a.setAttribute('data-artifact', t92.artifactMap[id]);
            a.setAttribute('aria-label', '查看产物：' + id);
            a.textContent = id;
            dd.appendChild(a);
          } else {
            dd.appendChild(document.createTextNode(id));
          }
        });
      }
    });
  }
  function t92OfflineLocateEvidence(id) {
    var evBtn = byId('wbtab-evidence');
    if (!evBtn) return;
    t92.suppress = true;
    try {
      if (evBtn.getAttribute('aria-selected') !== 'true') evBtn.click();
      var sub = byId('evtab-evidences');
      if (sub && sub.getAttribute('aria-selected') !== 'true') sub.click();
    } finally { t92.suppress = false; }
    var panel = byId('wbPanel');
    var target = null;
    qsa('#wbPanel [data-evidence-id]').some(function (el) { if (el.getAttribute('data-evidence-id') === id) { target = el; return true; } return false; });
    if (target) {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.classList.add('harness-ref-highlight');
      if (t92.highlightTimer) clearTimeout(t92.highlightTimer);
      (function (node) {
        t92.highlightTimer = setTimeout(function () { if (node && node.classList) node.classList.remove('harness-ref-highlight'); t92.highlightTimer = null; }, 1600);
      })(target);
      try { target.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
      try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      if (panel) {
        var pr = panel.getBoundingClientRect(); var tr = target.getBoundingClientRect();
        if (tr.top < pr.top + 8 || tr.bottom > pr.bottom - 8) panel.scrollTop += (tr.top - pr.top) - 12;
      }
      announceOffT92('已定位到证据卡 ' + id);
    }
  }
  function t92OfflineLocate(kind) {
    t92.suppress = true;
    try {
      if (kind === 'trace') {
        var tb = byId('wbtab-trace');
        if (tb && tb.getAttribute('aria-selected') !== 'true') tb.click();
      } else {
        var eb = byId('wbtab-evidence');
        if (eb && eb.getAttribute('aria-selected') !== 'true') eb.click();
        if (kind === 'evidence') {
          var subEv = byId('evtab-evidences');
          if (subEv && subEv.getAttribute('aria-selected') !== 'true') subEv.click();
        } else {
          var subCl = byId('evtab-claims');
          if (subCl && subCl.getAttribute('aria-selected') !== 'true') subCl.click();
        }
      }
    } finally { t92.suppress = false; }
    var panel = byId('wbPanel');
    if (kind === 'trace') {
      var tabT = byId('wbtab-trace');
      if (panel) panel.scrollTop = 0;
      if (tabT) { try { tabT.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
      t92ReadTracePanel();
      announceOffT92('已定位到运行轨迹');
      return;
    }
    if (kind === 'evidence') {
      var cards = qsa('#wbPanel [data-evidence-id]');
      var tabE = byId('wbtab-evidence');
      if (panel) panel.scrollTop = 0;
      if (tabE) { try { tabE.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
      announceOffT92('已定位到证据卡（' + cards.length + ' 张）');
      return;
    }
    if (kind === 'claims') {
      var list = qsa('#wbPanel .wb-claim');
      var selected = document.querySelector('#wbPanel .wb-claim[aria-pressed="true"]');
      if (list.length === 0) {
        if (panel) panel.scrollTop = 0;
        announceOffT92('已定位到主张（0 条）');
        return;
      }
      if (!selected || selected.getAttribute('aria-pressed') !== 'true') {
        var firstBtn = list[0];
        t92.suppress = true;
        try { firstBtn.click(); } catch (e) { /* ignore */ }
        t92.suppress = false;
        selected = document.querySelector('#wbPanel .wb-claim[aria-pressed="true"]') || list[0];
      }
      if (selected) {
        if (!selected.hasAttribute('tabindex')) selected.setAttribute('tabindex', '-1');
        if (panel) {
          var pr = panel.getBoundingClientRect(); var sr = selected.getBoundingClientRect();
          if (sr.top < pr.top + 8 || sr.bottom > pr.bottom - 8) panel.scrollTop += (sr.top - pr.top) - 12;
        }
        try { selected.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      }
      var mCount = qsa('#wbPanel .wb-claim').length;
      announceOffT92('已定位到主张（' + mCount + ' 条）');
    }
  }

  // ---------- 导出弹窗增强（哈希 / 预览 / 失败态 / 复制） ----------
  function t92ClearTransientToast() {
    var toast = byId('toast');
    if (toast) { toast.classList.remove('show'); toast.textContent = ''; }
  }
  function t92ShowHarnessToast(text) {
    var toast = byId('toast');
    if (!toast) return;
    toast.hidden = false;
    toast.removeAttribute('aria-hidden');
    toast.textContent = text;
    toast.classList.add('show');
    if (t92.toastTimer) clearTimeout(t92.toastTimer);
    t92.toastTimer = setTimeout(function () { if (toast) toast.classList.remove('show'); t92.toastTimer = null; }, 2600);
  }
  function t92ParseBundleMeta(bundleText, markdown) {
    var out = { runId: '—', engine: '—', limitationsCount: 0, runReplay: null };
    try {
      var bundle = JSON.parse(bundleText);
      if (bundle && typeof bundle === 'object') {
        if (bundle.engineVersion) out.engine = String(bundle.engineVersion);
        var events = Array.isArray(bundle.session) ? bundle.session : [];
        for (var i = 0; i < events.length; i += 1) {
          var ev = events[i];
          if (ev && ev.payload && ev.payload.runId) { out.runId = String(ev.payload.runId); break; }
        }
        if (out.runId === '—' && bundle.mission && bundle.mission.runId) out.runId = String(bundle.mission.runId);
        out.limitationsCount = Array.isArray(bundle.limitations) ? bundle.limitations.length : 0;
        var vs = bundle.verificationSummary && typeof bundle.verificationSummary === 'object' ? bundle.verificationSummary : null;
        var rp = vs && vs.replay && typeof vs.replay === 'object' ? vs.replay : null;
        if (rp) {
          var stt = rp.status || (vs && vs.replayStatus) || 'not_checked';
          var lbl = vs && vs.replayStatusLabel ? String(vs.replayStatusLabel) : (stt === 'consistent' ? '回放一致' : (stt === 'inconsistent' ? '回放不一致' : (stt === 'failed' ? '回放失败' : '回放未检查')));
          out.runReplay = {
            status: stt, label: lbl,
            comparedArtifacts: rp.comparedArtifacts != null ? String(rp.comparedArtifacts) : '—',
            comparedEvents: rp.comparedEvents != null ? String(rp.comparedEvents) : '—',
            comparedClaims: rp.comparedClaims != null ? rp.comparedClaims : null,
            note: rp.note || '', mode: rp.mode || ''
          };
        }
      }
    } catch (e) { /* ignore */ }
    if (out.runId === '—' && markdown) {
      var mm = String(markdown).match(/run-00\d+/);
      if (mm) out.runId = mm[0];
    }
    if (out.engine === '—' && markdown) {
      var em = String(markdown).match(/(study-agent-harness@[0-9A-Za-z._-]+)/);
      if (em) out.engine = em[1];
    }
    return out;
  }
  function t92RenderExportModal(modal, fresh) {
    var data = t92.exportData;
    modal.setAttribute('data-harness-enhanced', '1');
    var prevActive = document.activeElement;
    var prevId = prevActive && prevActive.id ? prevActive.id : '';
    var prevCopy = prevActive && prevActive.getAttribute ? prevActive.getAttribute('data-copy-hash') : '';
    var index = arguments[3] || null;
    if (!index) {
      index = { reviewHtml: '', dossierHtml: '', techHtml: '', closeIcon: '', descs: {} };
      var std = modal.querySelector('.modal');
      if (std) {
        var reviewEl = std.querySelector('#exportReview');
        if (reviewEl) index.reviewHtml = reviewEl.outerHTML;
        var dossierEl = std.querySelector('.dossier-preview');
        if (dossierEl) index.dossierHtml = dossierEl.outerHTML;
        var techEl = std.querySelector('.modal-body > .tech-details');
        if (techEl) index.techHtml = techEl.outerHTML;
        var closeEl = std.querySelector('#btnCloseModal');
        if (closeEl) index.closeIcon = closeEl.innerHTML;
        qsa('#exportModal .manifest li').forEach(function (li) {
          var n = li.querySelector('.m-name'); var d = li.querySelector('.m-desc');
          if (n && d) index.descs[String(n.textContent || '').trim()] = String(d.textContent || '').trim();
        });
      }
    }
    var files = data.files;
    var md = files['research-dossier.md'];
    var chars = md ? md.chars : 0;
    var trunc = chars > 200000;
    var previewLabel = t92.previewOpen ? '收起预览' : '预览';
    var previewAria = t92.previewOpen ? '收起 Markdown 原文预览：research-dossier.md' : '预览 Markdown 原文：research-dossier.md';
    var previewText = trunc ? md.content.slice(0, 200000) : (md ? md.content : '');
    var noteHtml = trunc ? '<p class="preview-trunc-note" id="exportPreviewTruncNote" role="note">文件较大（共 ' + escOffT92(fmtOffNum(chars)) + ' 字符），预览仅显示前 200,000 字符；完整内容请下载原文件。</p>' : '';
    var names = ['research-dossier.md', 'run-bundle.json', 'trace.jsonl'];
    var manifestHtml = names.map(function (name) {
      var f = files[name] || { bytes: 0, chars: 0, sha256: null, content: '' };
      var desc = index.descs[name] || (name === 'research-dossier.md' ? '研究档案 Markdown：问题、证据、分析、草稿、审稿与人工决定' : (name === 'run-bundle.json' ? '结构化数据包：产物、证据、主张、审稿发现、人工决定与哈希' : '运行轨迹：按顺序记录'));
      var hashHtml = f.sha256 ? 'SHA-256 ' + f.sha256 : '哈希暂不可用（不影响下载）';
      var noteId = 'hashNote-' + name.replace(/[^a-z0-9]/gi, '-');
      var copyBtn = f.sha256
        ? '<button type="button" class="btn sm" data-copy-hash="' + escOffT92(name) + '" aria-label="复制 SHA-256 哈希：' + escOffT92(name) + '">复制哈希</button>'
        : '<button type="button" class="btn sm" data-copy-hash="' + escOffT92(name) + '" aria-label="复制 SHA-256 哈希：' + escOffT92(name) + '" aria-describedby="' + noteId + '" disabled>复制哈希</button><span class="meta" id="' + noteId + '">哈希暂不可用（不影响下载）</span>';
      return '<li>' +
        '<span class="m-name">' + escOffT92(name) + '</span>' +
        '<span class="m-desc">' + escOffT92(desc) + '</span>' +
        '<span class="tag ok">真实导出</span>' +
        '<span class="m-facts">' + escOffT92(fmtOffNum(f.bytes) + ' B · ' + fmtOffNum(f.chars) + ' 字符 · 导出时间 ' + fmtOffTime(data.exportedAt)) + '</span>' +
        '<span class="m-hash">' + escOffT92(hashHtml) + '</span>' +
        '<span class="m-actions">' + copyBtn +
        '<button type="button" class="btn sm" data-download="' + escOffT92(name) + '">下载 ' + escOffT92(name) + '</button>' +
        '</span></li>';
    }).join('');
    var html = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="exportTitle">' +
      '<div class="modal-body">' +
      '<div class="modal-head"><h2 id="exportTitle">研究档案已生成</h2>' +
      '<button type="button" class="modal-close" id="btnCloseModal" aria-label="关闭导出清单">' + (index.closeIcon || '×') + '</button></div>' +
      '<p class="modal-sub">以下文件由本地运行时生成，点击按钮即可下载。</p>' +
      '<section class="export-scope" id="exportScopeSummary" aria-label="导出范围">' +
      '<p>本次导出 3 个文件：research-dossier.md、run-bundle.json、trace.jsonl；文件仅由本地运行时生成，不上传、不写浏览器存储。</p>' +
      '<p>运行 ID ' + escOffT92(data.runId) + ' · 引擎 ' + escOffT92(data.engine) + ' · 导出时间 ' + escOffT92(fmtOffTime(data.exportedAt)) + '（本地）</p>' +
      '<p>已知局限 ' + escOffT92(String(data.limitationsCount)) + ' 条（随档案披露） · 本次不含模型建议（离线 · 0 模型调用）。</p>' +
      '</section>' +
      '<div class="preview-toggle-row"><button type="button" class="btn sm preview-toggle" id="btnTogglePreview" data-toggle-preview="1" aria-expanded="' + (t92.previewOpen ? 'true' : 'false') + '" aria-controls="exportPreviewBox" aria-label="' + escOffT92(previewAria) + '">' + previewLabel + '</button></div>' +
      '<div class="preview-box" id="exportPreviewBox"' + (t92.previewOpen ? '' : ' hidden') + '>' +
      '<p class="preview-meta" id="exportPreviewMeta">Markdown 原文预览（只读） · 共 ' + escOffT92(fmtOffNum(chars)) + ' 字符 · 纯文本显示：不执行 HTML，不加载外部链接、图片或字体。</p>' +
      noteHtml +
      '<pre id="exportPreview" tabindex="0" aria-label="Markdown 原文预览：research-dossier.md（只读）"></pre>' +
      '</div>' +
      index.reviewHtml +
      '<ul class="manifest" aria-busy="false">' + manifestHtml + '</ul>' +
      index.dossierHtml +
      index.techHtml +
      '<div class="export-modal-error" id="exportDownloadError" role="alert" hidden></div>' +
      '</div>' +
      '<div class="modal-foot">' +
      '<button type="button" class="btn primary" data-download="research-dossier.md">下载 research-dossier.md</button>' +
      '<button type="button" class="btn" data-download="run-bundle.json">下载 run-bundle.json</button>' +
      '<button type="button" class="btn" data-download="trace.jsonl">下载 trace.jsonl</button>' +
      '<span class="spacer"></span>' +
      '<button type="button" class="btn ghost" id="btnCloseModal2">关闭</button>' +
      '</div></div>';
    modal.innerHTML = html;
    var pre = byId('exportPreview');
    if (pre) pre.textContent = previewText;
    modal.hidden = false;
    var focusEl = null;
    if (fresh) focusEl = byId('btnCloseModal');
    else if (prevCopy) focusEl = document.querySelector('#exportModal [data-copy-hash="' + prevCopy + '"]');
    else if (prevId) focusEl = byId(prevId);
    if (!focusEl) focusEl = byId('btnCloseModal');
    if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (e) { try { focusEl.focus(); } catch (e2) { /* ignore */ } } }
  }
  function t92EnhanceExportModal(modal) {
    if (t92.capturing) return;
    var fresh = !t92.open;
    var reviewHtml = '';
    var dossierHtml = '';
    var techHtml = '';
    var closeIcon = '';
    var descs = {};
    var preEl = modal.querySelector('#exportPreview');
    var markdown = preEl ? String(preEl.textContent || '') : '';
    var std = modal.querySelector('.modal');
    if (std) {
      var reviewEl = std.querySelector('#exportReview'); if (reviewEl) reviewHtml = reviewEl.outerHTML;
      var dossierEl = std.querySelector('.dossier-preview'); if (dossierEl) dossierHtml = dossierEl.outerHTML;
      var techEl = std.querySelector('.modal-body > .tech-details'); if (techEl) techHtml = techEl.outerHTML;
      var closeEl = std.querySelector('#btnCloseModal'); if (closeEl) closeIcon = closeEl.innerHTML;
      qsa('#exportModal .manifest li').forEach(function (li) {
        var n = li.querySelector('.m-name'); var d = li.querySelector('.m-desc');
        if (n && d) descs[String(n.textContent || '').trim()] = String(d.textContent || '').trim();
      });
    }
    var origButtons = {};
    qsa('#exportModal [data-download]').forEach(function (b) { origButtons[b.getAttribute('data-download')] = b; });
    var captured = {};
    var OrigBlob = window.Blob;
    var origCreate = URL.createObjectURL;
    var origClick = HTMLAnchorElement.prototype.click;
    var curName = '';
    window.Blob = function (parts, opts) {
      if (t92.capturing) {
        var val = parts && parts.length ? parts[0] : '';
        captured[curName] = typeof val === 'string' ? val : String(val == null ? '' : val);
      }
      return new OrigBlob(parts, opts);
    };
    URL.createObjectURL = function (blob) {
      if (t92.capturing) return 'blob:harness-capture';
      return origCreate.call(URL, blob);
    };
    HTMLAnchorElement.prototype.click = function () {
      if (t92.capturing) return;
      return origClick.apply(this, arguments);
    };
    try {
      ['research-dossier.md', 'run-bundle.json', 'trace.jsonl'].forEach(function (name) {
        var btn = origButtons[name];
        if (!btn) return;
        curName = name;
        t92.capturing = true;
        try { btn.click(); } catch (e) { /* ignore */ }
      });
    } finally {
      t92.capturing = false;
      window.Blob = OrigBlob;
      URL.createObjectURL = origCreate;
      HTMLAnchorElement.prototype.click = origClick;
      t92ClearTransientToast();
    }
    var contents = {
      'research-dossier.md': captured['research-dossier.md'] != null ? captured['research-dossier.md'] : markdown,
      'run-bundle.json': captured['run-bundle.json'] != null ? captured['run-bundle.json'] : '',
      'trace.jsonl': captured['trace.jsonl'] != null ? captured['trace.jsonl'] : ''
    };
    if (!contents['run-bundle.json'] || !contents['trace.jsonl']) {
      t92ShowOfflineExportError('导出准备未返回完整文件，未生成假文件或假哈希。', t92.lastExportTrigger, { reviewHtml: reviewHtml, dossierHtml: dossierHtml, techHtml: techHtml, closeIcon: closeIcon, descs: descs });
      return;
    }
    var cacheKey = '';
    try { cacheKey = sha256HexT92(contents['research-dossier.md'] + '\u0000' + contents['run-bundle.json'] + '\u0000' + contents['trace.jsonl']); } catch (e) { cacheKey = ''; }
    var exportedAt = (t92.cache && cacheKey && t92.cache.key === cacheKey) ? t92.cache.exportedAt : new Date().toISOString();
    if (cacheKey) t92.cache = { key: cacheKey, exportedAt: exportedAt };
    var files = {};
    ['research-dossier.md', 'run-bundle.json', 'trace.jsonl'].forEach(function (name) {
      var content = contents[name];
      var bytes = 0;
      var sha = null;
      try { bytes = utf8BytesT92(content).length; } catch (e) { bytes = content.length; }
      try { sha = sha256HexT92(content); } catch (e) { sha = null; }
      files[name] = { content: content, bytes: bytes, chars: content.length, sha256: sha };
    });
    var meta = t92ParseBundleMeta(contents['run-bundle.json'], contents['research-dossier.md']);
    t92.exportData = {
      exportedAt: exportedAt,
      files: files,
      runId: meta.runId,
      engine: meta.engine,
      limitationsCount: meta.limitationsCount,
      runReplay: meta.runReplay
    };
    if (meta.runId !== '—') t92.runProbe.runId = meta.runId;
    if (meta.engine !== '—') t92.runProbe.engine = meta.engine;
    if (meta.runReplay) t92.runProbe.runReplay = meta.runReplay;
    if (fresh) t92.previewOpen = false;
    t92.open = true;
    t92.error = null;
    t92RenderExportModal(modal, fresh, null, { reviewHtml: reviewHtml, dossierHtml: dossierHtml, techHtml: techHtml, closeIcon: closeIcon, descs: descs });
    // 触发一次工作台回放块刷新（数据更完整）
    t92RefreshWorkbench();
  }
  function t92ShowOfflineExportError(reason, trigger, index) {
    var modal = byId('exportModal');
    if (!modal) return;
    t92ClearTransientToast();
    t92.errorTrigger = trigger || t92.lastExportTrigger || byId('btnRun');
    var app = byId('app');
    t92.errorAddedInert = false;
    if (app && !app.hasAttribute('inert')) {
      app.setAttribute('inert', '');
      app.setAttribute('aria-hidden', 'true');
      t92.errorAddedInert = true;
    }
    modal.setAttribute('data-harness-enhanced', '1');
    modal.innerHTML = '<div class="modal harness-export-error" role="dialog" aria-modal="true" aria-labelledby="exportErrorTitle">' +
      '<div class="modal-body">' +
      '<div class="modal-head"><h2 id="exportErrorTitle">导出失败</h2>' +
      '<button type="button" class="modal-close" id="btnExportErrorCloseBtn" aria-label="关闭导出失败提示">×</button></div>' +
      '<div class="export-modal-error" id="exportErrorMessage" role="alert">导出失败：' + escOffT92(reason || '未知原因') + '</div>' +
      '<p class="modal-sub">未渲染文件清单、下载按钮或假哈希；请检查后重试。</p>' +
      '</div>' +
      '<div class="modal-foot">' +
      '<button type="button" class="btn primary" id="btnExportRetry">重试</button>' +
      '<span class="spacer"></span>' +
      '<button type="button" class="btn ghost" id="btnExportErrorClose">关闭</button>' +
      '</div></div>';
    modal.hidden = false;
    t92.error = reason || '未知原因';
    t92.open = true;
    t92.exportData = null;
    setTimeout(function () { var r = byId('btnExportRetry'); if (r) { try { r.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }, 0);
  }
  function t92CloseOfflineExportError() {
    var modal = byId('exportModal');
    var trigger = t92.errorTrigger || t92.lastExportTrigger;
    if (modal) { modal.hidden = true; modal.innerHTML = ''; modal.removeAttribute('data-harness-enhanced'); }
    if (t92.errorAddedInert) {
      var app = byId('app');
      if (app) { app.removeAttribute('inert'); app.removeAttribute('aria-hidden'); }
      t92.errorAddedInert = false;
    }
    t92.error = null;
    t92.open = false;
    t92.errorTrigger = null;
    if (trigger && trigger.isConnected) { try { trigger.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function t92RetryOfflineExport() {
    var trigger = t92.errorTrigger || t92.lastExportTrigger;
    t92CloseOfflineExportError();
    var target = trigger && trigger.isConnected ? trigger : document.querySelector('#finalizeCard [data-export], #alertSlot [data-export]');
    if (target) {
      t92.lastExportTrigger = target;
      try { target.click(); } catch (e) { /* ignore */ }
      setTimeout(function () { t92CheckExportFailure(target); }, 20);
    }
  }
  function t92CheckExportFailure(trigger) {
    var modal = byId('exportModal');
    var toast = byId('toast');
    var toastText = toast ? String(toast.textContent || '') : '';
    if (modal && modal.hidden && toastText.indexOf('导出准备失败') === 0) {
      var reason = toastText.replace(/^导出准备失败[:：]\s*/, '') || '导出准备失败';
      setTimeout(function () {
        if (modal.hidden) t92ShowOfflineExportError(reason, trigger || t92.lastExportTrigger, null);
      }, 0);
    }
  }
  function t92TogglePreview(force) {
    t92.previewOpen = force !== undefined ? Boolean(force) : !t92.previewOpen;
    var btn = byId('btnTogglePreview');
    var box = byId('exportPreviewBox');
    if (btn) {
      btn.textContent = t92.previewOpen ? '收起预览' : '预览';
      btn.setAttribute('aria-expanded', t92.previewOpen ? 'true' : 'false');
      btn.setAttribute('aria-label', t92.previewOpen ? '收起 Markdown 原文预览：research-dossier.md' : '预览 Markdown 原文：research-dossier.md');
    }
    if (box) box.hidden = !t92.previewOpen;
    if (btn) { try { btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function t92CopyText(text) {
    return new Promise(function (resolve, reject) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).then(resolve, reject);
        } else reject(new Error('clipboard_unavailable'));
      } catch (e) { reject(e); }
    });
  }
  function t92CopyHash(name, btn) {
    var data = t92.exportData;
    var f = data && data.files ? data.files[name] : null;
    if (!f || !f.sha256) {
      if (btn) btn.textContent = '复制失败';
      announceOffT92('复制失败，请手动选择上方哈希复制');
      return;
    }
    if (t92.copyTimers[name]) { clearTimeout(t92.copyTimers[name]); delete t92.copyTimers[name]; }
    var li = btn && btn.closest ? btn.closest('li') : null;
    t92CopyText(f.sha256).then(function () {
      btn.textContent = '已复制';
      var old = li ? li.querySelector('.harness-copy-error') : null;
      if (old) old.remove();
      announceOffT92('已复制 ' + name + ' 的 SHA-256 哈希');
      t92.copyTimers[name] = setTimeout(function () {
        if (btn && btn.isConnected) btn.textContent = '复制哈希';
        delete t92.copyTimers[name];
      }, 2000);
      try { btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }).catch(function () {
      btn.textContent = '复制失败';
      var old = li ? li.querySelector('.harness-copy-error') : null;
      if (old) old.remove();
      if (li) {
        var wrap = document.createElement('div');
        wrap.className = 'harness-copy-error';
        wrap.setAttribute('role', 'status');
        var msg = document.createElement('span');
        msg.textContent = '复制失败，请手动选择上方哈希复制';
        wrap.appendChild(msg);
        var ta = document.createElement('textarea');
        ta.readOnly = true;
        ta.rows = 2;
        ta.value = f.sha256;
        ta.setAttribute('aria-label', '手动复制 SHA-256 哈希：' + name);
        wrap.appendChild(ta);
        li.appendChild(wrap);
      }
      announceOffT92('复制失败，请手动选择上方哈希复制');
      try { btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    });
  }
  function t92ClearDownloadError() {
    var el = byId('exportDownloadError');
    if (el) { el.hidden = true; el.textContent = ''; }
  }
  function t92ShowDownloadError() {
    var el = byId('exportDownloadError');
    if (!el) return;
    el.textContent = '下载失败：无法创建下载文件，请重试。';
    el.hidden = false;
    announceOffT92('下载失败：无法创建下载文件，请重试。');
  }
  function t92OfflineDownload(name) {
    var data = t92.exportData;
    var f = data && data.files ? data.files[name] : null;
    if (!f) return;
    t92ClearDownloadError();
    try {
      var mime = name === 'research-dossier.md' ? 'text/markdown;charset=utf-8' : (name === 'run-bundle.json' ? 'application/json;charset=utf-8' : 'application/x-ndjson;charset=utf-8');
      var blob = new Blob([f.content], { type: mime });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { a.remove(); } catch (e) { /* ignore */ } try { URL.revokeObjectURL(url); } catch (e2) { /* ignore */ } }, 0);
      var toastText = name === 'research-dossier.md' ? '已导出 Markdown 档案' : (name === 'run-bundle.json' ? '已导出 JSON 数据包' : '已导出运行轨迹');
      t92ShowHarnessToast(toastText);
    } catch (e) {
      t92ShowDownloadError();
    }
  }

  function t92SyncExportModal() {
    var modal = byId('exportModal');
    if (!modal) return;
    if (modal.hidden || !modal.innerHTML.trim()) {
      if (t92.error) {
        if (t92.errorAddedInert) { var app = byId('app'); if (app) { app.removeAttribute('inert'); app.removeAttribute('aria-hidden'); } t92.errorAddedInert = false; }
        t92.error = null;
      }
      t92.open = false;
      t92.exportData = null;
      t92.lastExportTrigger = null;
      t92.previewOpen = false;
      return;
    }
    if (modal.querySelector('[data-harness-export-error]')) return;
    if (modal.getAttribute('data-harness-enhanced') === '1' && t92.open && t92.exportData) return;
    if (!modal.querySelector('#exportPreview')) return;
    if (t92.capturing) return;
    t92EnhanceExportModal(modal);
  }
  function t92RefreshWorkbench() {
    if (t92.suppress || t92.refreshing) return;
    t92.refreshing = true;
    try {
      t92SyncSig();
      t92SyncBodyClass();
      var tab = t92TabSelected();
      if (tab === 'trace') {
        t92ReadTracePanel();
      } else if (tab === 'artifacts') {
        t92ProbeOfflineData();
        if (t92TabSelected() === 'artifacts') {
          var dpr = t92ParseDossierReplay();
          if (dpr) t92.runProbe.runReplay = dpr;
          t92InjectReplayBox();
          t92EnhanceArtifactRefs();
        }
      }
    } finally {
      t92.refreshing = false;
    }
  }
  function t92ScheduleRefresh() {
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    raf(function () { t92RefreshWorkbench(); });
  }
  function initT92ExportReplay() {
    if (window.__studyAgentT92ExportReplay) return;
    window.__studyAgentT92ExportReplay = true;
    var modal = byId('exportModal');
    var panel = byId('wbPanel');
    if (window.MutationObserver) {
      if (modal) {
        t92.modalObserver = new MutationObserver(function () { t92SyncExportModal(); });
        t92.modalObserver.observe(modal, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
      }
      if (panel) {
        t92.panelObserver = new MutationObserver(function () { t92ScheduleRefresh(); });
        t92.panelObserver.observe(panel, { childList: true, subtree: true });
      }
      var wb = byId('workbench');
      var app = byId('app');
      if (wb) t92.workbenchObserver = new MutationObserver(function () { t92SyncBodyClass(); t92ScheduleRefresh(); });
      if (wb) t92.workbenchObserver.observe(wb, { attributes: true, attributeFilter: ['class'] });
      if (app) t92.workbenchObserver.observe(app, { attributes: true, attributeFilter: ['class'] });
      var wbTabs = byId('wbTabs');
      if (wbTabs) {
        t92.tabsObserver = new MutationObserver(function () { t92ScheduleRefresh(); });
        t92.tabsObserver.observe(wbTabs, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
      }
    }
    // 捕获阶段：增强按钮与自定义定位
    document.addEventListener('click', function (e) {
      if (t92.capturing) return;
      var target = e.target && e.target.closest ? e.target.closest('[data-copy-hash], #btnTogglePreview, #btnExportRetry, #btnExportErrorClose, #btnExportErrorCloseBtn, #ExportErrorClose, [data-goto-wb-evidence], [data-harness-locate], [data-download]') : null;
      if (!target) return;
      if (target.hasAttribute('data-copy-hash')) {
        if (!target.closest('#exportModal')) return;
        e.preventDefault(); e.stopPropagation();
        t92CopyHash(target.getAttribute('data-copy-hash'), target);
        return;
      }
      if (target.id === 'btnTogglePreview') {
        if (!target.closest('#exportModal')) return;
        e.preventDefault(); e.stopPropagation();
        t92TogglePreview();
        return;
      }
      if (target.id === 'btnExportRetry') { e.preventDefault(); e.stopPropagation(); t92RetryOfflineExport(); return; }
      if (target.id === 'btnExportErrorClose' || target.id === 'btnExportErrorCloseBtn') { e.preventDefault(); e.stopPropagation(); t92CloseOfflineExportError(); return; }
      if (target.hasAttribute('data-goto-wb-evidence')) {
        e.preventDefault(); e.stopPropagation();
        t92OfflineLocateEvidence(target.getAttribute('data-goto-wb-evidence'));
        return;
      }
      if (target.hasAttribute('data-harness-locate')) {
        e.preventDefault(); e.stopPropagation();
        t92OfflineLocate(target.getAttribute('data-harness-locate'));
        return;
      }
      if (target.hasAttribute('data-download')) {
        if (!target.closest('#exportModal')) return;
        if (modal && modal.getAttribute('data-harness-enhanced') !== '1') return;
        e.preventDefault(); e.stopPropagation();
        t92OfflineDownload(target.getAttribute('data-download'));
        return;
      }
    }, true);
    // 记录导出触发按钮；准备失败时进入弹窗错误态（不显示假成功）
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-export]') : null;
      if (b) {
        t92.lastExportTrigger = b;
        setTimeout(function () { t92CheckExportFailure(b); }, 0);
      }
    }, true);
    // 气泡阶段（app 处理器之后）：回放按钮之后聚焦恢复与结果同步
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-replay]') : null;
      if (!btn) return;
      if (btn.closest('#exportModal')) return;
      var fromArtifacts = btn.getAttribute('data-replay') === 'artifacts' || Boolean(btn.closest('#wbReplayBox'));
      setTimeout(function () {
        if (fromArtifacts) {
          t92ProbeTraceTransient();
          t92RefreshWorkbench();
          var target = document.querySelector('#wbReplayBox [data-replay="artifacts"]');
          if (target) { try { target.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
          announceOffT92('回放已完成，结果已显示在回放记录（只读）');
        } else {
          t92ReadTracePanel();
          t92ScheduleRefresh();
          var tb = document.querySelector('#wbPanel .replay-box [data-replay]');
          if (tb) { try { tb.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
        }
      }, 40);
    }, false);
    // 错误弹窗键盘（app 的 modalOpen=false，不接管错误弹窗）
    document.addEventListener('keydown', function (e) {
      if (t92.error && modal && !modal.hidden) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); t92CloseOfflineExportError(); return; }
        if (e.key === 'Tab') {
          var list = qsa('#exportModal button, #exportModal [tabindex]:not([tabindex="-1"])').filter(function (el) { return !el.disabled && el.getClientRects().length > 0; });
          if (list.length === 0) { e.preventDefault(); return; }
          var first = list[0]; var last = list[list.length - 1]; var active = document.activeElement; var idx = list.indexOf(active); var next;
          if (idx === -1) next = e.shiftKey ? last : first;
          else if (e.shiftKey) next = idx === 0 ? last : list[idx - 1];
          else next = idx === list.length - 1 ? first : list[idx + 1];
          e.preventDefault(); e.stopPropagation();
          try { next.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
        }
        return;
      }
      if (e.key === 'Escape' && modal && !modal.hidden && modal.getAttribute('data-harness-enhanced') === '1') {
        // 正常导出弹窗由 app closeExportModal 处理；此处只保证预览按钮状态在关闭后复位
      }
    }, true);
    // 重置/新建时清空运行态缓存（不写 storage）
    ['btnReset', 'btnNew'].forEach(function (id) {
      var b = byId(id);
      if (b) b.addEventListener('click', function () {
        t92.runProbe = { key: '', runId: '—', engine: '—', events: 0, artifacts: '—', runReplay: null };
        t92.probeDoneForSig = '';
        t92.evidenceIds = null;
        t92.claimIds = null;
        t92.artifactMap = null;
        t92.replayResultText = '';
        t92.sig = '';
      }, true);
    });
    ['btnWbToggle', 'btnWbClose', 'btnMobileAgents', 'btnSideClose'].forEach(function (id) {
      var b = byId(id);
      if (b) b.addEventListener('click', function () { setTimeout(t92ScheduleRefresh, 30); });
    });
    window.addEventListener('resize', function () { t92SyncBodyClass(); t92ScheduleRefresh(); });
    t92SyncExportModal();
    t92SyncBodyClass();
    t92ScheduleRefresh();
  }

  function boot() {
    init();
    initEnhancements();
    initClaimJumpReveal();
    initFindingDedupe();
    initCopyPolish();
    initT92ExportReplay();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
