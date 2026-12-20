/* Study Agent · Harness 命令面板（离线增强层；不改变核心 Harness 语义与既有 DOM 行为） */
(function () {
  'use strict';
  if (window.__studyAgentHarnessPalette) return;
  window.__studyAgentHarnessPalette = true;

  var COMMANDS = [
    { id: 'run', label: '运行 / 继续', hint: '执行当前研究问题或继续内置演示', keys: '运行 继续 run 开始', selector: '#btnRun' },
    { id: 'pause', label: '暂停', hint: '暂停内置演示的单步推进', keys: '暂停 pause', selector: '#btnPause' },
    { id: 'demo', label: '载入内置演示', hint: 'UCI 数学成绩 · 7 阶段证据链', keys: '演示 demo 内置 uci', selector: '#btnLoadDemo' },
    { id: 'quick', label: '快速画像（本地 CSV）', hint: '本地数据画像 · 不上传 · 不调用模型', keys: '画像 csv 本地 profile', selector: '#btnQuickProfile' },
    { id: 'new', label: '新建研究', hint: '本地数据画像（最小能力）', keys: '新建 new 研究', selector: '#btnNew' },
    { id: 'workbench', label: '切换工作台', hint: '产物 / 证据与主张 / 审稿闸门 / 运行轨迹', keys: '工作台 workbench 抽屉 面板', selector: '#btnWbToggle' },
    { id: 'export', label: '打开导出 / 定稿', hint: '查看复核清单并导出研究档案', keys: '导出 export 定稿 finalize', selector: '#finalizeCard [data-export], #alertSlot [data-export], [data-export="finalize"]' },
    { id: 'step', label: '单步推进（演示辅助）', hint: '演示 / 调试辅助：推进一个阶段', keys: '单步 step 调试', selector: '#btnStep' },
    { id: 'reset', label: '重置演示', hint: '重置内置演示任务', keys: '重置 reset 清空', selector: '#btnReset' },
    { id: 'focus', label: '聚焦研究问题输入框', hint: '回到输入区继续提问', keys: '输入 问题 focus 提问', focus: '#questionInput' },
    { id: 'stream', label: '跳到主内容', hint: '滚动到研究流程与证据区', keys: '主内容 stream 跳转', focus: '#stream' }
  ];

  function byId(id) { return document.getElementById(id); }
  function qsa(sel) { try { return Array.prototype.slice.call(document.querySelectorAll(sel)); } catch (e) { return []; } }
  function resolveTarget(cmd) {
    if (cmd.focus) return byId(cmd.focus.replace(/^#/, ''));
    if (!cmd.selector) return null;
    var parts = cmd.selector.split(',').map(function (s) { return s.trim(); });
    for (var i = 0; i < parts.length; i += 1) {
      var el = qsa(parts[i]).filter(function (n) { return n && !n.hidden; })[0];
      if (el) return el;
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

    function filtered(query) {
      var q = String(query || '').trim().toLowerCase();
      return COMMANDS.filter(function (cmd) {
        if (!q) return true;
        return (cmd.label + ' ' + cmd.hint + ' ' + cmd.keys).toLowerCase().indexOf(q) >= 0;
      });
    }

    function render() {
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
      visible.forEach(function (cmd, idx) {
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
        var lab = document.createElement('span');
        lab.className = 'hp-item-label';
        lab.textContent = cmd.label;
        var hint = document.createElement('span');
        hint.className = 'hp-item-hint';
        hint.textContent = cmd.hint;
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

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
