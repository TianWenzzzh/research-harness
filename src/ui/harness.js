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

  function boot() {
    init();
    initEnhancements();
    initClaimJumpReveal();
    initFindingDedupe();
    initCopyPolish();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
