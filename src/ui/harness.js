/* Study Agent · Harness 命令面板（离线增强层；不改变核心 Harness 语义与既有 DOM 行为） */
(function () {
  'use strict';
  if (window.__studyAgentHarnessPalette) return;
  window.__studyAgentHarnessPalette = true;


  function byId(id) { return document.getElementById(id); }
  function qsa(sel) { try { return Array.prototype.slice.call(document.querySelectorAll(sel)); } catch (e) { return []; } }
  function t96Ordinal(id) {
    var m = String(id == null ? '' : id).match(/(\d+)\s*$/);
    return m ? String(parseInt(m[1], 10)) : String(id == null ? '' : id);
  }
  function t96HumanizeRefs(value) {
    return String(value == null ? '' : value)
      .replace(/主张 clm-(\d+)/g, function (_, n) { return '主张 ' + parseInt(n, 10); })
      .replace(/审稿发现 fnd-(\d+)/g, function (_, n) { return '审稿发现 ' + parseInt(n, 10); })
      .replace(/决定 fnd-(\d+)/g, function (_, n) { return '决定 ' + parseInt(n, 10); })
      .replace(/\bclm-(\d+)\b/g, function (_, n) { return '主张 ' + parseInt(n, 10); })
      .replace(/\bfnd-(\d+)\b/g, function (_, n) { return '审稿发现 ' + parseInt(n, 10); })
      .replace(/\bev-(\d+)\b/g, function (_, n) { return '证据卡 ' + parseInt(n, 10); });
  }
  function t96OrdinalizeA11y(root) {
    if (!root || !root.querySelectorAll) return;
    var ctrls = [];
    try { ctrls = Array.prototype.slice.call(root.querySelectorAll('button, a[href], [role="button"], [role="tab"], summary')); } catch (e) { return; }
    ctrls.forEach(function (el) {
      var aria = el.getAttribute && el.getAttribute('aria-label');
      if (aria && /(?:clm|fnd|ev)-\d+/.test(aria)) {
        var nv = t96HumanizeRefs(aria);
        if (nv !== aria) el.setAttribute('aria-label', nv);
      }
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
      var nodes = [];
      var cur;
      while ((cur = walker.nextNode())) nodes.push(cur);
      nodes.forEach(function (n) {
        var parent = n.parentElement;
        if (!parent || parent.closest('button, a[href], [role="button"], [role="tab"], summary') !== el) return;
        var src = n.nodeValue;
        if (!src || !/(?:clm|fnd|ev)-\d+/.test(src)) return;
        var next = t96HumanizeRefs(src);
        if (next !== src) n.nodeValue = next;
      });
    });
  }

  var offlineHelpOpenHandler=null;function openOfflineHelp(e){offlineHelpOpenHandler&&offlineHelpOpenHandler(e)}function initOfflineHelp(){if(!byId("harnessHelp")){var e=byId("app"),t=byId("btnHarnessCmd");if(e){var n=document.createElement("div");n.className="hp-backdrop",n.id="harnessHelp",n.hidden=!0;var r=document.createElement("div");r.className="hp-dialog hp-help-dialog",r.setAttribute("role","dialog"),r.setAttribute("aria-modal","true"),r.setAttribute("aria-labelledby","harnessHelpTitle"),r.setAttribute("aria-describedby","harnessHelpDesc");var a=document.createElement("div");a.className="hp-head";var i=document.createElement("span");i.className="hp-title",i.id="harnessHelpTitle",i.textContent="键盘快捷键";var o=document.createElement("span");o.className="hp-desc",o.id="harnessHelpDesc",o.textContent="仅列当前真实可用键位 · Esc 关闭并回到原控件";var s=document.createElement("button");s.type="button",s.className="hp-close",s.id="harnessHelpClose",s.setAttribute("aria-label","关闭快捷键帮助"),s.textContent="×",a.appendChild(i),a.appendChild(o),a.appendChild(s);var d=document.createElement("div");d.className="hp-list hp-help-list",d.id="harnessHelpList",d.setAttribute("role","document"),d.setAttribute("aria-label","快捷键列表");var l=null;[{group:"全局与输入",keys:["⌘K","Ctrl K"],desc:"打开 / 关闭命令面板"},{group:"全局与输入",keys:["/"],desc:"在空的研究问题输入框唤起命令面板（非 Shift、非中文输入法组合）"},{group:"全局与输入",keys:["Enter"],desc:"研究问题输入框中运行 / 继续；命令面板中执行选中命令"},{group:"全局与输入",keys:["Shift+Enter"],desc:"研究问题输入框中换行"},{group:"全局与输入",keys:["?"],desc:"打开快捷键帮助（不在输入框内）"},{group:"运行与浮层",keys:["Ctrl/⌘+Enter"],desc:"人工闸门中确认当前主决定"},{group:"运行与浮层",keys:["Esc"],desc:"关闭浮层 / 面板；运行中仅暂停展示，不中断运行、不丢状态"},{group:"运行与浮层",keys:["Tab","Shift+Tab"],desc:"移动焦点；弹窗 / 命令面板 / 帮助内循环"},{group:"运行与浮层",keys:["↑","↓"],desc:"在命令面板中切换可用命令"},{group:"工作台与闸门",keys:["←","→","Home","End"],desc:"切换工作台页签；调整工作台宽度（调宽手柄另可按 Enter / Space 复位）"}].forEach(function(e){if(e.group!==l){var t=document.createElement("div");t.className="hp-group",t.setAttribute("role","presentation"),t.textContent=e.group,d.appendChild(t),l=e.group}var n=document.createElement("div");n.className="help-row";var r=document.createElement("span");r.className="help-keys",e.keys.forEach(function(e){var t=document.createElement("kbd");t.textContent=e,r.appendChild(t)});var a=document.createElement("span");a.className="help-desc",a.textContent=e.desc,n.appendChild(r),n.appendChild(a),d.appendChild(n)});var c=document.createElement("div");c.className="hp-foot";var u=document.createElement("span");u.textContent="Study Agent · Harness";var p=document.createElement("span"),f=document.createElement("kbd");f.textContent="?";var h=document.createElement("kbd");h.textContent="Esc",p.appendChild(f),p.appendChild(document.createTextNode(" 打开 · ")),p.appendChild(h),p.appendChild(document.createTextNode(" 关闭")),c.appendChild(u),c.appendChild(p),r.appendChild(a),r.appendChild(d),r.appendChild(c),n.appendChild(r),document.body.appendChild(n);var b=null;offlineHelpOpenHandler=function(e){m(e||t)},s.addEventListener("click",function(){y()}),n.addEventListener("mousedown",function(e){e.target===n&&y()}),n.addEventListener("keydown",function(e){if("Escape"===e.key)return e.preventDefault(),e.stopPropagation(),void y();"Tab"===e.key&&(e.preventDefault(),e.stopPropagation(),s.focus())}),window.addEventListener("keydown",function(e){if("Escape"===e.key&&!n.hidden)return e.preventDefault(),e.stopPropagation(),void y();if("Tab"===e.key&&!n.hidden)return e.preventDefault(),e.stopPropagation(),void s.focus();if("?"===e.key&&!e.ctrlKey&&!e.metaKey&&!e.altKey){if(!n.hidden)return;var t=byId("harnessPalette");if(t&&!t.hidden)return;if(function(){for(var e=document.querySelectorAll(".modal-backdrop, #exportModal, #newModal"),t=0;t<e.length;t+=1){var n=e[t];if(n&&!n.hidden){var r=window.getComputedStyle(n);if("none"!==r.display&&"hidden"!==r.visibility)return!0}}return!1}())return;if(v(e.target)||v(document.activeElement))return;e.preventDefault(),e.stopPropagation(),m(document.activeElement)}},!0)}}function v(e){if(!e||!e.tagName)return!1;var t=e.tagName;return"INPUT"===t||"TEXTAREA"===t||"SELECT"===t||Boolean(e.isContentEditable)}function m(r){if(n.hidden){var a=r||document.activeElement;b=a&&a!==document.body&&a!==document.documentElement&&document.contains(a)?a:t,n.hidden=!1,e.setAttribute("inert",""),e.setAttribute("aria-hidden","true"),setTimeout(function(){try{s.focus({preventScroll:!0})}catch(e){try{s.focus()}catch(e){}}},0)}}function y(r){if(!n.hidden&&(n.hidden=!0,e.removeAttribute("inert"),e.removeAttribute("aria-hidden"),!r||!1!==r.restoreFocus)){var a=b&&b!==document.body&&document.documentElement!==b&&document.contains(b)?b:t;try{a.focus({preventScroll:!0})}catch(e){try{a.focus()}catch(e){}}}}}function initOfflineKeyboard(){window.__t991OfflineKeys||(window.__t991OfflineKeys=!0,window.addEventListener("keydown",function(e){if("Enter"===e.key&&(e.ctrlKey||e.metaKey)&&!e.altKey){var t=e.target;if(t&&t.closest&&t.closest("#gateDecision, .gate-decision-item, #gateCard")){var n=byId("gateConfirm");if(n)if(n.disabled){e.preventDefault();var r=byId("gateText");if(r)try{r.focus()}catch(e){}}else{e.preventDefault(),e.stopPropagation();try{n.click()}catch(e){}}}}},!0),window.addEventListener("keydown",function(e){if("Escape"===e.key&&!e.defaultPrevented){var t=byId("harnessPalette"),n=byId("harnessHelp");if((!t||t.hidden)&&(!n||n.hidden)){for(var r=document.querySelectorAll(".modal-backdrop, #exportModal, #newModal"),a=0;a<r.length;a+=1){var i=r[a];if(i&&!i.hidden){var o=window.getComputedStyle(i);if("none"!==o.display&&"hidden"!==o.visibility)return}}var s=byId("workbench");if(!(s&&s.classList.contains("open"))&&!(byId("app")&&byId("app").classList.contains("wb-open"))){var d=byId("btnPause");if(d&&!d.disabled){var l=window.getComputedStyle(d),c=d.getBoundingClientRect();if("none"!==l.display&&"hidden"!==l.visibility&&c.width>0&&c.height>0){e.preventDefault();try{d.click()}catch(e){}}}}}}},!0))}function init(){if(!byId("harnessPalette")){var e=byId("btnHarnessCmd"),t=byId("app");if(e&&t){initOfflineHelp(),initOfflineKeyboard();var n=document.createElement("div");n.className="hp-backdrop",n.id="harnessPalette",n.hidden=!0,n.innerHTML=['<div class="hp-dialog" role="dialog" aria-modal="true" aria-labelledby="hpTitle" aria-describedby="hpDesc">','  <div class="hp-head"><span class="hp-title" id="hpTitle">Harness 命令</span><span class="hp-desc" id="hpDesc">Esc 关闭 · ↑↓ 选择 · Enter 执行 · / 命令</span><button type="button" class="hp-close" id="hpClose" aria-label="关闭命令面板"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></div>','  <input class="hp-input" id="hpInput" type="text" role="combobox" aria-expanded="true" aria-controls="hpList" aria-autocomplete="list" aria-label="搜索 Harness 命令（支持 / 前缀）" placeholder="输入 / 或搜索：运行、演示、工作台、导出、回放、闸门、帮助…" autocomplete="off" spellcheck="false">','  <div class="hp-list" id="hpList" role="listbox" aria-label="命令列表（含不可用原因）"></div>','  <div class="hp-status sr-only" id="hpStatus" role="status" aria-live="polite" aria-atomic="true"></div>','  <div class="hp-foot"><span>Study Agent · Harness</span><span><kbd>⌘K</kbd> / <kbd>Ctrl K</kbd> 打开 · <kbd>/</kbd> 唤起 · <kbd>?</kbd> 帮助 · <kbd>Esc</kbd> 关闭</span></div>',"</div>"].join(""),document.body.appendChild(n);var r=n.querySelector(".hp-dialog"),a=byId("hpInput"),i=byId("hpList"),o=byId("hpClose"),s=0,d=[],l=[],c=null,u=[{id:"run",group:"运行",label:"运行 / 继续",hint:"执行当前研究问题或继续内置演示",shortcut:"Enter",selector:"#btnRun",reason:function(){return"当前不可运行（请检查输入或运行状态）"}},{id:"pause",group:"运行",label:"暂停",hint:"暂停内置演示的单步推进（不丢失状态）",shortcut:"Esc",selector:"#btnPause",reason:function(){return"当前没有正在运行的演示可暂停"}},{id:"demo",group:"运行",label:"载入内置演示",hint:"UCI 数学成绩 · 7 阶段证据链",shortcut:"—",selector:"#btnLoadDemo",reason:function(){return"当前不在欢迎入口或演示已载入"}},{id:"quick",group:"运行",label:"快速画像（本地 CSV）",hint:"本地数据画像 · 不上传 · 不调用模型",shortcut:"—",selector:"#btnQuickProfile",reason:function(){return"当前不在欢迎入口"}},{id:"new",group:"运行",label:"新建研究",hint:"本地数据画像（最小能力）",shortcut:"—",selector:"#btnNew",reason:function(){return"当前不可新建研究"}},{id:"workbench",group:"工作区",label:"切换工作台",hint:"产物 / 证据与主张 / 审稿闸门 / 运行轨迹",shortcut:"—",selector:"#btnWbToggle",reason:function(){return"工作台切换按钮不可用"}},{id:"wb-artifacts",group:"工作区",label:"打开工作台 · 产物",hint:"导出文件、回放记录与下载",shortcut:"—",tab:"artifacts",available:function(){return m("artifacts")},reason:function(){return y("artifacts")}},{id:"wb-evidence",group:"工作区",label:"打开工作台 · 证据与主张",hint:"真实来源、证据卡与主张对照",shortcut:"—",tab:"evidence",available:function(){return m("evidence")},reason:function(){return y("evidence")}},{id:"wb-gate",group:"工作区",label:"打开工作台 · 审稿闸门",hint:"审稿发现、人工决定与阻断项",shortcut:"—",tab:"gate",available:function(){return m("gate")},reason:function(){return y("gate")}},{id:"wb-trace",group:"工作区",label:"打开工作台 · 运行轨迹",hint:"按序号追加的运行事件与未解决缺口",shortcut:"—",tab:"trace",available:function(){return m("trace")},reason:function(){return y("trace")}},{id:"gate",group:"工作区",label:"处理人工闸门",hint:"跳到阻断摘要与你的决定（等待拍板时可用）",shortcut:"Ctrl/⌘+Enter",selector:"#alertSlot .gate-fixed-bar .gfb-btn, #blockerSummary .bs-item[data-goto-finding]",reason:function(){return"尚未到达人工闸门或当前没有待处理阻断"}},{id:"export",group:"工作区",label:"打开导出 / 定稿",hint:"查看复核清单并导出研究档案",shortcut:"—",selector:'#finalizeCard [data-export], #alertSlot [data-export], [data-export="finalize"]',reason:function(){return"尚未生成可导出的研究档案"}},{id:"replay",group:"工作区",label:"回放本次运行",hint:"打开产物页并回放本次运行记录（只读）",shortcut:"—",available:function(){return Boolean(k())},reason:function(){return"需完成运行后可用"}},{id:"help",group:"导航",label:"快捷键帮助",hint:"查看当前真实可用的键盘快捷键",shortcut:"?",available:function(){return!0},reason:function(){return""}},{id:"privacy",group:"导航",label:"隐私与数据流向",hint:"离线模式仅本地运行、不联网、不上传数据",shortcut:"—",available:function(){return!1},reason:function(){return"离线模式仅本地运行、不联网、不上传数据，无云端隐私流程"}},{id:"key",group:"导航",label:"配置模型 Key",hint:"离线模式不调用模型",shortcut:"—",available:function(){return!1},reason:function(){return"离线模式不调用模型，无需配置 Key"}},{id:"step",group:"演示辅助",label:"单步推进（演示辅助）",hint:"演示 / 调试辅助：推进一个阶段",shortcut:"—",selector:"#btnStep",reason:function(){return"当前状态不可单步推进"}},{id:"reset",group:"演示辅助",label:"重置演示",hint:"重置内置演示任务",shortcut:"—",selector:"#btnReset",reason:function(){return"当前不可重置演示"}},{id:"focus",group:"导航",label:"聚焦研究问题输入框",hint:"回到输入区继续提问",shortcut:"—",focus:"#questionInput",reason:function(){return"输入框不可用"}},{id:"stream",group:"导航",label:"跳到主内容",hint:"滚动到研究流程与证据区",shortcut:"—",focus:"#stream",reason:function(){return"主内容不可用"}}];e.addEventListener("click",function(){H()}),o.addEventListener("click",function(){N()}),n.addEventListener("mousedown",function(e){e.target===n&&N()}),a.addEventListener("input",function(){s=0,S(!0)}),a.addEventListener("keydown",function(e){return"Escape"===e.key?(e.preventDefault(),e.stopPropagation(),void N()):"ArrowDown"===e.key?(e.preventDefault(),e.stopPropagation(),void A(1)):"ArrowUp"===e.key?(e.preventDefault(),e.stopPropagation(),void A(-1)):"Enter"===e.key?(e.preventDefault(),e.stopPropagation(),void(d[s]&&I(d[s].cmd))):void("Tab"===e.key&&(e.preventDefault(),o.focus()))}),o.addEventListener("keydown",function(e){"Escape"===e.key&&(e.preventDefault(),N()),"Tab"===e.key&&(e.preventDefault(),a.focus())}),r&&r.addEventListener("keydown",function(e){"Escape"===e.key&&(e.preventDefault(),N())}),window.addEventListener("keydown",function(e){if(("k"===e.key||"K"===e.key)&&(e.metaKey||e.ctrlKey)&&!e.altKey){var t=f("harnessHelp");if(t&&!t.hidden)return;e.preventDefault(),e.stopPropagation(),n.hidden?H():N()}},!0);var p=f("questionInput");p&&p.addEventListener("keydown",function(e){if("/"===e.key&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.isComposing&&229!==e.keyCode&&""===p.value&&n.hidden){var t=f("harnessHelp");if(t&&!t.hidden)return;e.preventDefault(),e.stopPropagation(),H({slash:!0})}}),window.MutationObserver&&new MutationObserver(function(){n.hidden||S(!1)}).observe(byId("stream")||t,{childList:!0,subtree:!0,attributes:!0,attributeFilter:["disabled","hidden","class"]})}}function f(e){return document.getElementById(e)}function h(e){try{return Array.prototype.slice.call(document.querySelectorAll(e))}catch(e){return[]}}function b(e){if(!e)return null;for(var t=String(e).split(",").map(function(e){return e.trim()}),n=0;n<t.length;n+=1)for(var r=h(t[n]),a=0;a<r.length;a+=1){var i=r[a];if(i&&!i.hidden){var o=window.getComputedStyle(i);if("none"!==o.display&&"hidden"!==o.visibility){var s=i.getBoundingClientRect();if(0!==s.width||0!==s.height)return i}}}return null}function v(e){return Boolean(document.querySelector('#wbTabs [data-wb-tab="'+e+'"]'))}function m(e){return v(e)}function y(e){return v(e)?"":"工作台尚未就绪"}function g(e,t){var n=function(){var e=f("workbench");if(!e)return!1;if(e.classList.contains("open"))return!0;var t=f("app");return Boolean(t&&t.classList.contains("wb-open"))}();if(!n){var r=f("btnWbToggle");if(r)try{r.click()}catch(e){}}setTimeout(function(){var n=document.querySelector('#wbTabs [data-wb-tab="'+e+'"]');if(n)try{n.click()}catch(e){}var r=document.querySelector('#wbTabs .wb-tab[aria-selected="true"]');if(r&&r.focus)try{r.focus({preventScroll:!0})}catch(e){try{r.focus()}catch(e){}}t&&t()},n?0:45)}function k(){var e=document.querySelector('#wbPanel [data-replay], [data-replay="artifacts"]');return e&&!e.disabled?e:null}function E(e){try{if(e.tab)return m(e.tab);if(e.available)return Boolean(e.available());var t=b(e.selector||(e.focus?e.focus:""));return Boolean(t&&!t.disabled)}catch(e){return!1}}function C(e){return String(e||"").trim().replace(/^\/+/,"").toLowerCase()}function w(e,t){return String(e.label||"").toLowerCase().indexOf(t)>=0?0:String(e.id||"").toLowerCase().indexOf(t)>=0?1:2}function x(e,t,n){var r=document.createElement("span");if(r.className=n||"hp-item-label",!t)return r.textContent=e,r;var a=e.toLowerCase(),i=t.toLowerCase(),o=0,s=a.indexOf(i,o);if(s<0)return r.textContent=e,r;for(;s>=0;){s>o&&r.appendChild(document.createTextNode(e.slice(o,s)));var d=document.createElement("mark");d.className="hp-hit",d.textContent=e.slice(s,s+t.length),r.appendChild(d),o=s+t.length,s=a.indexOf(i,o)}return o<e.length&&r.appendChild(document.createTextNode(e.slice(o))),r}function A(e){if(d.length)for(var t=d.length,n=s,r=0;r<t;r+=1)if(E(d[n=(n+e+t)%t].cmd))return s=n,void L()}function S(e){var t=C(String(a.value||"").trim()),n=function(e){var t=C(e);if(!t)return u.slice();var n=[];return u.forEach(function(e,r){(e.label+" "+e.hint+" "+e.id).toLowerCase().indexOf(t)<0||n.push({cmd:e,rank:w(e,t),i:r})}),n.sort(function(e,t){return e.rank-t.rank||e.cmd.label.length-t.cmd.label.length||e.i-t.i}),n.map(function(e){return e.cmd})}(a.value),r=[],o=[];n.forEach(function(e){E(e)?r.push(e):o.push(e)});var c=[];!t&&l.length&&l.forEach(function(e){for(var t=null,r=0;r<u.length;r+=1)if(u[r].id===e){t=u[r];break}t&&n.indexOf(t)>=0&&c.push(t)});var p=r.filter(function(e){return c.indexOf(e)<0}),h=o.filter(function(e){return c.indexOf(e)<0}),b=[];if(c.length&&b.push({group:"最近使用",items:c}),p.length)if(t)b.push({group:null,items:p});else{var v=[],m={};p.forEach(function(e){m[e.group]||(m[e.group]=[],v.push(e.group)),m[e.group].push(e)}),v.forEach(function(e){b.push({group:e,items:m[e]})})}h.length&&b.push({group:t?null:"当前不可用",items:h});var y=!e&&s>=0&&d[s]?d[s].cmd.id:null;if(d=[],b.forEach(function(e){e.items.forEach(function(e){d.push({cmd:e,recent:c.indexOf(e)>=0})})}),y)for(var g=0;g<d.length;g+=1)if(d[g].cmd.id===y){s=g;break}(e||s<0||s>=d.length||!E(d[s].cmd))&&(s=function(){for(var e=0;e<d.length;e+=1)if(E(d[e].cmd))return e;return-1}()),i.textContent="";var k=f('hpStatus');if(0===d.length){var A=document.createElement("div");return A.className="hp-empty",A.textContent=0===n.length?"没有匹配的命令":"当前状态下没有可执行命令",i.appendChild(A),k&&(k.textContent=A.textContent),void a.removeAttribute("aria-activedescendant")}k&&(k.textContent="可用命令 "+r.length+" 条");var S=0;b.forEach(function(e){if(e.group){var n=document.createElement("div");n.className="hp-group",n.setAttribute("role","presentation"),n.textContent=e.group,i.appendChild(n)}e.items.forEach(function(e){var n=S;S+=1;var r=E(e),a=document.createElement("button");a.type="button",a.className="hp-item"+(r?"":" is-disabled")+(c.indexOf(e)>=0?" is-recent":""),a.id="hp-opt-"+n,a.setAttribute("role","option"),a.setAttribute("aria-selected",n===s?"true":"false"),r||a.setAttribute("aria-disabled","true"),a.disabled=!r,a.tabIndex=-1,a.dataset.index=String(n),a.dataset.cmdId=e.id;var o=document.createElement("span");o.className="hp-item-main";var d=x(e.label,t),l=x(e.hint,t,"hp-item-hint");if(o.appendChild(d),c.indexOf(e)>=0){var u=document.createElement("span");u.className="hp-recent",u.textContent="最近",o.appendChild(u)}if(o.appendChild(l),!r){var p=document.createElement("span");p.className="hp-reason",p.textContent="不可用："+function(e){try{return(e.reason?e.reason():"")||"当前状态不可用"}catch(e){return"当前状态不可用"}}(e),o.appendChild(p)}var f=document.createElement("span");f.className="hp-kbd",f.setAttribute("aria-hidden","true"),f.textContent=e.shortcut||"↵",a.appendChild(o),a.appendChild(f),r&&(a.addEventListener("mouseenter",function(){s=n,L()}),a.addEventListener("click",function(){I(e)})),i.appendChild(a)})}),s>=0?a.setAttribute("aria-activedescendant","hp-opt-"+s):a.removeAttribute("aria-activedescendant"),L()}function L(){Array.prototype.forEach.call(i.querySelectorAll(".hp-item"),function(e){var t=Number(e.dataset.index);if(e.setAttribute("aria-selected",t===s?"true":"false"),t===s&&e.scrollIntoView)try{e.scrollIntoView({block:"nearest"})}catch(e){}}),s>=0&&d[s]?a.setAttribute("aria-activedescendant","hp-opt-"+s):a.removeAttribute("aria-activedescendant")}function H(r){if(n.hidden){var i=f("harnessHelp");i&&!i.hidden||(c=document.activeElement,n.hidden=!1,e.setAttribute("aria-expanded","true"),t.setAttribute("inert",""),t.setAttribute("aria-hidden","true"),a.value=r&&r.slash?"/":"",s=0,S(!0),setTimeout(function(){try{a.focus()}catch(e){}},0))}}function N(r){if(!n.hidden&&(n.hidden=!0,e.setAttribute("aria-expanded","false"),t.removeAttribute("inert"),t.removeAttribute("aria-hidden"),!r||!1!==r.restoreFocus)){var a=c&&c!==document.body&&c!==document.documentElement&&document.contains(c)?c:e;try{a.focus({preventScroll:!0})}catch(e){try{a.focus()}catch(e){}}}}function I(t){if(t&&E(t))if(l.indexOf(t.id)>=0&&l.splice(l.indexOf(t.id),1),l.unshift(t.id),l.length>5&&(l.length=5),N({restoreFocus:!1}),"help"!==t.id)if(t.tab)g(t.tab);else if("replay"!==t.id){var n=t.focus?f(t.focus.replace(/^#/,"")):b(t.selector);if(n)if(t.focus){try{n.focus()}catch(e){}if(n.scrollIntoView)try{n.scrollIntoView({block:"center"})}catch(e){}}else try{n.click()}catch(e){}}else g("artifacts",function(){setTimeout(function(){var e=k();if(e)try{e.click()}catch(e){}},40)});else openOfflineHelp(e)}}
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
      eb.innerHTML = '<span class="we-live"><i aria-hidden="true"></i>离线可运行</span>' +
        '<span class="we-sep" aria-hidden="true">/</span><span>内置演示</span>' +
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
      var nameEl = cur.querySelector('.stage-name');
      var name = nameEl ? nameEl.textContent : '';
      var state = 'idle';
      var label = '待运行';
      var anyCurrent = list.querySelector('[aria-current="step"], .active, .waiting, .ready, .done');
      if (!anyCurrent) {
        var idleKey = 'idle|' + num;
        if (idleKey !== lastKey) {
          lastKey = idleKey;
          host.textContent = '';
          var idleDot = document.createElement('i');
          idleDot.className = 'sn-dot idle';
          idleDot.setAttribute('aria-hidden', 'true');
          var idleTxt = document.createElement('span');
          idleTxt.className = 'sn-text';
          idleTxt.textContent = '阶段 0/7 · 待运行';
          host.appendChild(idleDot);
          host.appendChild(idleTxt);
        }
        return;
      }
      if (cur.classList.contains('waiting')) { state = 'waiting'; label = '等待人工'; }
      else if (cur.classList.contains('active')) { state = 'active'; label = '运行中'; }
      else if (cur.classList.contains('ready')) { state = 'ready'; label = '待导出'; }
      else if (cur.classList.contains('done')) { state = 'done'; label = '已完成'; }
      else if (cur.getAttribute('aria-current') === 'step') {
        var chipEl = byId('statusChip');
        label = (chipEl && chipEl.textContent && chipEl.textContent.indexOf('已暂停') >= 0) ? '已暂停' : '当前阶段';
      }
      var stageNo = Number(num) || 1;
      var key = stageNo + '|' + name + '|' + state + '|' + label;
      if (key === lastKey) return;
      lastKey = key;
      host.textContent = '';
      var dot = document.createElement('i');
      dot.className = 'sn-dot ' + state;
      dot.setAttribute('aria-hidden', 'true');
      var txt = document.createElement('span');
      txt.className = 'sn-text';
      txt.textContent = '阶段 ' + stageNo + '/7 · ' + name + ' · ' + label;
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
      syncGateBarCopy();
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

    // T-99.2 W1-01：离线固定条按钮与云端同名（待处理 N 项 · 去处理），保留箭头图标。
    function syncGateBarCopy() {
      var bar = alertSlot ? alertSlot.querySelector('.gate-fixed-bar') : null;
      var btn = bar ? bar.querySelector('.gfb-btn') : null;
      if (!bar || !btn) return;
      var n = 0;
      var textEl = bar.querySelector('.gfb-text');
      var m = textEl ? String(textEl.textContent || '').match(/(\d+)\s*处/) : null;
      if (m) n = parseInt(m[1], 10);
      if (!n) n = document.querySelectorAll('#gateCard .gate-decision-item[data-decision-status="open"][data-decision-severity="blocker"]').length;
      var label = '待处理 ' + n + ' 项 · 去处理';
      if (btn.getAttribute('data-w1-label') === label) return;
      btn.setAttribute('data-w1-label', label);
      var nodes = btn.childNodes;
      for (var i = 0; i < nodes.length; i += 1) {
        if (nodes[i].nodeType === 3 && /去处理|待处理/.test(nodes[i].nodeValue || '')) {
          nodes[i].nodeValue = label + ' ';
          return;
        }
      }
      btn.insertBefore(document.createTextNode(label + ' '), btn.firstChild);
    }

    // T-99.2 W1-01：固定条点击后聚焦首个 blocker 的闸门动作按钮（保留原滚动定位）。
    document.addEventListener('click', function (e) {
      var trigger = e.target && e.target.closest ? e.target.closest('#alertSlot .gate-fixed-bar [data-goto-gate]') : null;
      if (!trigger) return;
      setTimeout(function () {
        var item = document.querySelector('#gateCard .gate-decision-item[data-decision-status="open"][data-decision-severity="blocker"]');
        var target = item ? (item.querySelector('[data-gate-action="accept"]:not(:disabled)') || item.querySelector('[data-gate-action]:not(:disabled)')) : null;
        if (!target) target = document.querySelector('#gateCard [data-decision-for] [data-gate-action]:not(:disabled)') || document.querySelector('#gateCard .gate-decision-item .f-actions .btn');
        if (!target) return;
        try { target.focus({ preventScroll: true }); } catch (err) { try { target.focus(); } catch (err2) { /* ignore */ } }
        var sc = byId('stream');
        if (sc) {
          var tr = target.getBoundingClientRect();
          var sr = sc.getBoundingClientRect();
          if (tr.top < sr.top + 8 || tr.bottom > sr.bottom - 8) {
            try { target.scrollIntoView({ block: 'center' }); } catch (err3) { /* ignore */ }
          }
        }
      }, 0);
    }, true);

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
    supported: '已确认', weak: '证据较弱', needs_evidence: '需补证据',
    unsupported: '不支持', contradicted: '矛盾', not_checked: '未核验'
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
    replayResultText: '', replaySig: '', pendingReplayCapture: false, runRecordReplay: null,
    lastExportTrigger: null, errorTrigger: null, copyTimers: {}, highlightTimer: null,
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
    return [t92StatusText(), t92TabCount('trace'), t92TabCount('artifacts'), t92TabCount('evidence'), t92TabCount('gate')].join('|');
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
      t92.replaySig = '';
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
        if (t92.pendingReplayCapture) {
          t92.replayResultText = String(res.textContent || '').trim();
          t92.replaySig = t92RunSig();
          t92.pendingReplayCapture = false;
        }
      } else if (t92.pendingReplayCapture) {
        t92.pendingReplayCapture = false;
      }
    }
  }
  function t92ClearRunRecord() {
    t92.runRecordReplay = null;
    t92.replayResultText = '';
    t92.replaySig = '';
    t92.pendingReplayCapture = false;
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
    var rr = t92.runRecordReplay || rp.runReplay;
    var status = rr ? rr.status : 'not_checked';
    var label = rr && rr.label ? rr.label : '回放未检查';
    var comparedArtifacts = rr && rr.comparedArtifacts && rr.comparedArtifacts !== '—' ? rr.comparedArtifacts : '—';
    var comparedEvents = rr && rr.comparedEvents && rr.comparedEvents !== '—' ? rr.comparedEvents : '—';
    var resultText = (t92.replayResultText && t92.replaySig === t92RunSig()) ? t92.replayResultText : '';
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
    info.textContent = '运行 ID ' + rp.runId + ' · 引擎 ' + rp.engine + ' · 运行记录（定稿前）对比产物 ' + comparedArtifacts + ' · 事件 ' + comparedEvents;
    box.appendChild(info);
    var desc = document.createElement('p');
    desc.className = 'lp wbr-desc';
    desc.textContent = '运行记录来自本次运行真值；回放只读重算，不修改当前运行状态、证据、主张、决定或产物。';
    box.appendChild(desc);
    if (resultText) {
      var rtitle = document.createElement('p');
      rtitle.className = 'mini-note wbr-result-title';
      rtitle.textContent = '只读回放结果（当前运行全量）';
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
      b.setAttribute('data-replay-locate', item[0]);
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
            b.setAttribute('aria-label', '查看证据卡：证据卡 ' + t96Ordinal(id));
            b.textContent = '证据卡 ' + t96Ordinal(id);
            dd.appendChild(b);
          } else if (t92.claimIds && t92.claimIds[id]) {
            var c = document.createElement('button');
            c.type = 'button';
            c.className = 'link-btn harness-ref-link';
            c.setAttribute('data-jump-claim', id);
            c.setAttribute('aria-label', '查看主张：主张 ' + t96Ordinal(id));
            c.textContent = '主张 ' + t96Ordinal(id);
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
    if (typeof t93PrepareEvidenceJump === 'function') t93PrepareEvidenceJump();
    t92.suppress = true;
    try {
      if (evBtn.getAttribute('aria-selected') !== 'true') evBtn.click();
      var sub = byId('evtab-evidences');
      if (sub && sub.getAttribute('aria-selected') !== 'true') sub.click();
    } finally { t92.suppress = false; }
    if (typeof t93EnhancePanelNow === 'function') t93EnhancePanelNow();
    var panel = byId('wbPanel');
    var target = null;
    qsa('#wbPanel [data-evidence-id]').some(function (el) { if (el.getAttribute('data-evidence-id') === id) { target = el; return true; } return false; });
    if (target) {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.classList.add('harness-ref-highlight');
      target.classList.add('is-crosslink-target');
      if (!target.querySelector('.crosslink-flag')) {
        var flag = document.createElement('span');
        flag.className = 'crosslink-flag';
        flag.setAttribute('aria-hidden', 'true');
        flag.setAttribute('data-t93-flag', '1');
        flag.textContent = '已定位';
        var actionsEl = target.querySelector('.ev-actions');
        if (actionsEl) actionsEl.insertBefore(flag, actionsEl.firstChild); else target.insertBefore(flag, target.firstChild);
      }
      if (typeof t93 !== 'undefined') {
        t93.crosslink = { kind: 'evidence', ids: [id], primaryId: id, origin: null };
      }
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
      announceOffT92('已定位到证据卡 ' + t96Ordinal(id));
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
    var previewLabel = t92.previewOpen ? '收起研究档案预览' : '预览研究档案（只读）';
    var previewAria = t92.previewOpen ? '收起研究档案预览：research-dossier.md' : '预览研究档案（只读）：research-dossier.md';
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
    if (meta.runReplay) {
      t92.runProbe.runReplay = meta.runReplay;
      t92.runRecordReplay = meta.runReplay;
    }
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
      '<button type="button" class="modal-close" id="btnExportErrorCloseBtn" aria-label="关闭导出失败提示"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></div>' +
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
      btn.textContent = t92.previewOpen ? '收起研究档案预览' : '预览研究档案（只读）';
      btn.setAttribute('aria-expanded', t92.previewOpen ? 'true' : 'false');
      btn.setAttribute('aria-label', t92.previewOpen ? '收起研究档案预览：research-dossier.md' : '预览研究档案（只读）：research-dossier.md');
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
          if (dpr) { t92.runProbe.runReplay = dpr; t92.runRecordReplay = dpr; }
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
      t92.pendingReplayCapture = true;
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
        t92.pendingReplayCapture = false;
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
        t92ClearRunRecord();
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

  /* ---------------- T-93 离线 Harness 深度打磨（仅 Harness 层） ----------------
     不改 app.js/styles.css/legacy：通过 DOM 观察、事件捕获与样式覆盖实现。
     1) ≥1200 内嵌工作台调宽（300–560，默认 348，步进 16/48，Home/End，双击复位，仅内存）；
        1024–1199 改固定 360 覆盖式（不挤压中心、无调宽手柄）；≤1023 抽屉宽 min(360px,92vw)。
     2) 默认页签 evidence；关闭重开保留；回焦 opener → #btnWbToggle。
     3) 1024–1199 覆盖式与 ≤1023 抽屉：background inert + aria-hidden、Tab 陷阱、Esc/遮罩关闭。
     4) 闸门 DOM 顺序固定 主张→审稿→决定；容器阈值 940/736/735 由 CSS 处理。
     5) 证据搜索/类别/相关度筛选、关联主张/复制引用/查看证据跳转、空态与回放定位文案对齐云端。 */
  var T93_WB_MIN = 300;
  var T93_WB_MAX = 560;
  var T93_WB_DEFAULT = 348;
  var T93_WB_STEP = 16;
  var T93_WB_SHIFT_STEP = 48;
  var T93_CAT_OPTIONS = [
    ['all', '全部类别'], ['real_public', '真实公开数据/文献'], ['demo_corpus', '演示语料'],
    ['synthetic', '合成反例'], ['model_generated', '模型生成内容'], ['user_provided', '用户材料']
  ];
  var T93_REL_OPTIONS = [['all', '全部相关度'], ['high', '高相关'], ['medium', '中相关'], ['background', '背景'], ['weak', '弱相关']];
  var T93_CAT_ALIASES = {
    '真实公开来源': 'real_public', '真实公开数据/文献': 'real_public', '演示语料': 'demo_corpus',
    '合成反例': 'synthetic', '用户提供': 'user_provided', '用户材料': 'user_provided',
    '模型生成': 'model_generated', '模型生成内容': 'model_generated'
  };
  var T93_CAT_LABELS = { real_public: '真实公开数据/文献', demo_corpus: '演示语料', synthetic: '合成反例', model_generated: '模型生成内容', user_provided: '用户材料' };
  var T93_REL_LABELS = { high: '高', medium: '中', background: '背景', weak: '弱' };

  var t93 = {
    width: T93_WB_DEFAULT,
    mode: 'closed',
    lastMode: 'closed',
    lastOpen: false,
    openIntent: '',
    opener: null,
    openerDesc: null,
    pendingDefaultTab: true,
    suppressOpenSync: false,
    internalClick: false,
    autoSwitching: false,
    pendingCloseFocus: null,
    evQuery: '',
    evCategory: 'all',
    evRelevance: 'all',
    cardData: {},
    claimData: {},
    claimVerify: {},
    claimFilter: 'all',
    evToClaims: {},
    crosslink: null,
    copyTimers: {},
    highlightTimer: null,
    panelRaf: 0,
    gateRaf: 0,
    initialized: false
  };

  function qsaIn(root, sel) {
    if (!root) return [];
    try { return Array.prototype.slice.call(root.querySelectorAll(sel)); } catch (e) { return []; }
  }
  var t96SidebarState = { open: false, ready: false };
  var t93SuppressOpenSyncOnce = false;
  function t96SyncSidebarIsolation() {
    var sidebar = byId('sidebar');
    var center = byId('center');
    if (!sidebar || !center) return;
    var open = window.innerWidth <= 1023 && sidebar.classList.contains('open');
    if (open) {
      if (!center.hasAttribute('inert')) { center.setAttribute('inert', ''); center.setAttribute('data-t96-inert-center', '1'); }
      if (!center.hasAttribute('aria-hidden')) { center.setAttribute('aria-hidden', 'true'); center.setAttribute('data-t96-aria-center', '1'); }
    } else {
      if (center.getAttribute('data-t96-inert-center') === '1') { center.removeAttribute('inert'); center.removeAttribute('data-t96-inert-center'); }
      if (center.getAttribute('data-t96-aria-center') === '1') { center.removeAttribute('aria-hidden'); center.removeAttribute('data-t96-aria-center'); }
    }
    if (t96SidebarState.ready && t96SidebarState.open !== open && !t93.scanning && !t93.internalClick) {
      t93Announce(open ? '已打开导航' : '已收起导航');
    }
    t96SidebarState.open = open;
    t96SidebarState.ready = true;
  }
  function t96ReleaseSidebarIsolation() {
    var center = byId('center');
    if (!center) return;
    if (center.getAttribute('data-t96-inert-center') === '1') { center.removeAttribute('inert'); center.removeAttribute('data-t96-inert-center'); }
    if (center.getAttribute('data-t96-aria-center') === '1') { center.removeAttribute('aria-hidden'); center.removeAttribute('data-t96-aria-center'); }
  }
  function t93Norm(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function t93StripPeriod(s) { return String(s || '').replace(/[.。]\s*$/, ''); }
  function t93SetText(el, text) {
    if (!el) return;
    var next = String(text == null ? '' : text);
    if (el.textContent !== next) el.textContent = next;
  }
  function t93SetHidden(el, hidden) {
    if (!el) return;
    if (el.hidden !== Boolean(hidden)) el.hidden = Boolean(hidden);
  }
  function t93Announce(text) {
    var el = byId('routeAnnounce') || byId('gateAnnouncement');
    if (el) t93SetText(el, text);
  }
  function t93Toast(text) {
    if (typeof showToast === 'function') { /* app 内部函数不可直接访问 */ }
    var toast = byId('toast');
    if (!toast) return;
    toast.hidden = false;
    toast.removeAttribute('aria-hidden');
    toast.textContent = String(text || '');
    toast.classList.add('show');
    if (t93.toastTimer) clearTimeout(t93.toastTimer);
    t93.toastTimer = setTimeout(function () { if (toast) toast.classList.remove('show'); t93.toastTimer = null; }, 2400);
  }
  function t93FocusEl(el) {
    if (!el || !el.isConnected || typeof el.focus !== 'function') return false;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { return false; } }
    return document.activeElement === el;
  }
  function t93IsVisible(el) {
    if (!el || !el.isConnected || el.hidden) return false;
    if (el.closest && (el.closest('[hidden]') || el.closest('[inert]'))) return false;
    var st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function t93SafeHttpUrl(u) {
    var s = t93Norm(u);
    if (!s) return '';
    try {
      var x = new URL(s);
      return (x.protocol === 'http:' || x.protocol === 'https:') ? s : '';
    } catch (e) { return ''; }
  }
  function t93EffectiveMaxWidth() {
    if (window.innerWidth < 1200) return T93_WB_MAX;
    var raw = window.innerWidth - 244 - 420;
    return Math.max(T93_WB_MIN, Math.min(T93_WB_MAX, Math.floor(raw)));
  }
  function t93ClampWidth(w) {
    var n = Math.round(Number(w));
    if (!isFinite(n)) return T93_WB_DEFAULT;
    var max = window.innerWidth >= 1200 ? t93EffectiveMaxWidth() : T93_WB_MAX;
    return Math.max(T93_WB_MIN, Math.min(max, n));
  }
  function t93Mode() {
    var app = byId('app');
    var wb = byId('workbench');
    if (!app || !wb) return 'closed';
    if (window.innerWidth <= 1023) return wb.classList.contains('open') ? 'drawer' : 'closed';
    if (window.innerWidth <= 1199) return app.classList.contains('wb-closed') ? 'closed' : 'overlay';
    return app.classList.contains('wb-closed') ? 'closed' : 'inline';
  }
  function t93SetAttr(el, name, value) {
    if (el && el.getAttribute(name) !== String(value)) el.setAttribute(name, String(value));
  }
  function t93RenderedWidthForAria(mode) {
    if (mode === 'overlay' || mode === 'drawer') return Math.round(Math.min(360, window.innerWidth * 0.92));
    return t93.width;
  }
  function t93ApplyWidth() {
    var app = byId('app');
    var resizer = byId('wbResizer');
    var mode = t93Mode();
    var inline = window.innerWidth >= 1200;
    if (inline) t93.width = t93ClampWidth(t93.width);
    if (app && inline) {
      var desired = t93.width + 'px';
      if (app.style.getPropertyValue('--wb-width') !== desired) app.style.setProperty('--wb-width', desired);
    }
    if (resizer) {
      var max = inline ? t93EffectiveMaxWidth() : T93_WB_MAX;
      var now = inline ? t93.width : t93RenderedWidthForAria(mode === 'closed' ? (window.innerWidth <= 1023 ? 'drawer' : 'overlay') : mode);
      t93SetAttr(resizer, 'aria-valuemin', T93_WB_MIN);
      t93SetAttr(resizer, 'aria-valuemax', max);
      t93SetAttr(resizer, 'aria-valuenow', now);
      t93SetAttr(resizer, 'aria-valuetext', now + ' 像素');
      if (inline && mode === 'inline') {
        t93SetAttr(resizer, 'tabindex', '0');
        if (resizer.hasAttribute('aria-hidden')) resizer.removeAttribute('aria-hidden');
      } else {
        t93SetAttr(resizer, 'tabindex', '-1');
        t93SetAttr(resizer, 'aria-hidden', 'true');
      }
    }
  }
  function t93SetWidth(w) {
    var next = t93ClampWidth(w);
    if (next === t93.width) { t93ApplyWidth(); return; }
    t93.width = next;
    t93ApplyWidth();
  }
  function t93InitResizer() {
    var old = byId('wbResizer');
    if (!old || !old.parentNode) return;
    var resizer = old.cloneNode(true);
    old.parentNode.replaceChild(resizer, old);
    var drag = null;
    resizer.addEventListener('pointerdown', function (e) {
      if (window.innerWidth < 1200 || t93Mode() !== 'inline') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      drag = { pointerId: e.pointerId, startX: e.clientX, startWidth: t93.width };
      try { resizer.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      resizer.classList.add('dragging');
      document.body.classList.add('wb-resizing');
      var app = byId('app');
      if (app) app.classList.add('resizing');
      e.preventDefault();
    });
    resizer.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      var next = t93ClampWidth(drag.startWidth - (e.clientX - drag.startX));
      if (next !== t93.width) { t93.width = next; t93ApplyWidth(); }
      e.preventDefault();
    });
    function endDrag(e) {
      if (!drag) return;
      if (e && e.pointerId !== undefined && e.pointerId !== drag.pointerId) return;
      try { resizer.releasePointerCapture(drag.pointerId); } catch (err) { /* ignore */ }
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
      if (window.innerWidth < 1200 || t93Mode() !== 'inline') return;
      t93SetWidth(T93_WB_DEFAULT);
    });
    resizer.addEventListener('keydown', function (e) {
      if (window.innerWidth < 1200 || t93Mode() !== 'inline') return;
      var step = e.shiftKey ? T93_WB_SHIFT_STEP : T93_WB_STEP;
      var next = null;
      if (e.key === 'ArrowLeft') next = t93.width - step;
      else if (e.key === 'ArrowRight') next = t93.width + step;
      else if (e.key === 'Home') next = T93_WB_MIN;
      else if (e.key === 'End') next = t93EffectiveMaxWidth();
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') next = T93_WB_DEFAULT;
      else return;
      e.preventDefault();
      e.stopPropagation();
      t93SetWidth(next);
    });
  }
  function t93SetInert(el, on, key) {
    if (!el) return;
    var inertAttr = 'data-t93-inert-' + key;
    var ariaAttr = 'data-t93-aria-' + key;
    if (on) {
      if (!el.hasAttribute('inert')) { el.setAttribute('inert', ''); el.setAttribute(inertAttr, '1'); }
      if (!el.hasAttribute('aria-hidden')) { el.setAttribute('aria-hidden', 'true'); el.setAttribute(ariaAttr, '1'); }
    } else {
      if (el.getAttribute(inertAttr) === '1') { el.removeAttribute('inert'); el.removeAttribute(inertAttr); }
      if (el.getAttribute(ariaAttr) === '1') { el.removeAttribute('aria-hidden'); el.removeAttribute(ariaAttr); }
    }
  }
  function t93SyncWorkbenchIsolation(mode, open) {
    var center = byId('center');
    var sidebar = byId('sidebar');
    var wb = byId('workbench');
    var scrim = byId('scrim');
    var overlay = open && (mode === 'overlay' || mode === 'drawer');
    document.body.classList.toggle('harness-t93-overlay-open', overlay);
    t93SetInert(center, overlay, 'center');
    if (overlay) {
      if (mode === 'overlay') t93SetInert(sidebar, true, 'sidebar');
      else {
        t93SetInert(sidebar, false, 'sidebar');
        if (sidebar) {
          if (!sidebar.hasAttribute('aria-hidden')) { sidebar.setAttribute('aria-hidden', 'true'); sidebar.setAttribute('data-t93-aria-sidebar-d', '1'); }
        }
      }
    } else {
      t93SetInert(sidebar, false, 'sidebar');
      if (sidebar && sidebar.getAttribute('data-t93-aria-sidebar-d') === '1') {
        sidebar.removeAttribute('aria-hidden');
        sidebar.removeAttribute('data-t93-aria-sidebar-d');
      }
    }
    if (scrim) {
      if (overlay) {
        if (!scrim.classList.contains('show')) scrim.classList.add('show');
      } else if (!(sidebar && sidebar.classList.contains('open'))) {
        if (scrim.classList.contains('show')) scrim.classList.remove('show');
      }
    }
    if (wb) {
      if (open) {
        if (wb.getAttribute('data-t93-aria-wb') === '1') {
          wb.removeAttribute('aria-hidden');
          wb.removeAttribute('data-t93-aria-wb');
        }
        if (wb.getAttribute('data-t93-inert-wb') === '1') {
          wb.removeAttribute('inert');
          wb.removeAttribute('data-t93-inert-wb');
        }
      } else {
        if (!wb.hasAttribute('aria-hidden')) {
          wb.setAttribute('aria-hidden', 'true');
          wb.setAttribute('data-t93-aria-wb', '1');
        }
      }
    }
  }
  function t93GetFocusables(container) {
    if (!container) return [];
    var sel = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]';
    return qsaIn(container, sel).filter(function (el) {
      if (el.getAttribute('tabindex') === '-1') return false;
      if (el.disabled) return false;
      if (el.hidden || el.closest('[hidden]')) return false;
      if (el.closest('[inert]')) return false;
      var st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return false;
      return el.getClientRects().length > 0;
    });
  }
  function t93TrapTab(e) {
    var wb = byId('workbench');
    if (!wb) return false;
    var list = t93GetFocusables(wb);
    if (list.length === 0) { e.preventDefault(); return true; }
    var first = list[0];
    var last = list[list.length - 1];
    var active = document.activeElement;
    var idx = list.indexOf(active);
    var next;
    if (idx === -1) next = e.shiftKey ? last : first;
    else if (e.shiftKey) next = idx === 0 ? last : list[idx - 1];
    else next = idx === list.length - 1 ? first : list[idx + 1];
    e.preventDefault();
    t93FocusEl(next);
    return true;
  }
  function t93OpenerDescriptor(el) {
    if (!el || !el.getAttribute) return null;
    if (el.id) return '#' + el.id;
    var claim = el.closest ? el.closest('[data-gate-claim]') : null;
    if (claim && el.hasAttribute('data-jump-claim')) return '#gateCard [data-gate-claim="' + claim.getAttribute('data-gate-claim') + '"] [data-jump-claim]';
    if (claim && el.hasAttribute('data-harness-jump-evidence')) return '#gateCard [data-gate-claim="' + claim.getAttribute('data-gate-claim') + '"] [data-harness-jump-evidence]';
    if (el.hasAttribute('data-open-evidence')) return '#streamInner [data-open-evidence]';
    var streamClaim = el.closest ? el.closest('.claim[data-claim]') : null;
    if (streamClaim) return '#streamInner .claim[data-claim="' + streamClaim.getAttribute('data-claim') + '"]';
    return null;
  }
  function t93SetOpener(el) {
    t93.opener = el || null;
    t93.openerDesc = el ? t93OpenerDescriptor(el) : null;
  }
  function t93RestoreFocusOnClose() {
    var opener = t93.opener;
    var desc = t93.openerDesc;
    t93.opener = null;
    t93.openerDesc = null;
    var wb = byId('workbench');
    var toggle = byId('btnWbToggle');
    var target = opener;
    if (!target || !t93IsVisible(target) || (wb && wb.contains(target))) {
      var alt = desc ? document.querySelector(desc) : null;
      target = (alt && t93IsVisible(alt)) ? alt : toggle;
    }
    var active = document.activeElement;
    var activeOk = active && active !== document.body && active !== document.documentElement && t93IsVisible(active) && !(wb && wb.contains(active));
    if (t93.pendingCloseFocus) {
      var pf = t93.pendingCloseFocus;
      t93.pendingCloseFocus = null;
      if (pf && t93IsVisible(pf)) { t93FocusEl(pf); return; }
    }
    if (!activeOk) { t93FocusEl(target); return; }
    if (active === toggle && target && target !== toggle && t93IsVisible(target)) { t93FocusEl(target); return; }
    if (active.id === 'btnWbClose') t93FocusEl(target);
  }
  function t93ClearCrosslink(clearState) {
    qsa('#wbPanel .ev-full.is-crosslink-target, #wbPanel .wb-claim.is-crosslink-target').forEach(function (el) { el.classList.remove('is-crosslink-target'); });
    qsa('#wbPanel .crosslink-flag').forEach(function (f) { if (f.getAttribute('data-t93-flag') === '1') f.remove(); });
    qsa('#wbPanel [data-t93-tabindex]').forEach(function (el) { el.removeAttribute('tabindex'); el.removeAttribute('data-t93-tabindex'); });
    var bar = byId('wbCrosslinkBack');
    if (bar) bar.remove();
    if (clearState) t93.crosslink = null;
  }
  function t93MaybeDefaultTab(mode, isNewOpen) {
    if (!t93.pendingDefaultTab || t93.autoSwitching || t93.scanning) return false;
    var artSel = document.querySelector('#wbTabs .wb-tab[aria-selected="true"][data-wb-tab="artifacts"]');
    if (!artSel) {
      // 进入人工闸门时 app 会主动切到 gate（上下文入口）；初始/重置/新运行后的旧默认 artifacts 才升级为 evidence。
      if (isNewOpen) t93.pendingDefaultTab = false;
      return false;
    }
    if (t93.openIntent === 'entry') { t93.pendingDefaultTab = false; return false; }
    var evTab = byId('wbtab-evidence');
    if (!evTab || evTab.getAttribute('aria-selected') === 'true') { t93.pendingDefaultTab = false; return false; }
    var prevActive = document.activeElement;
    t93.suppressOpenSync = true;
    t93.autoSwitching = true;
    try { evTab.click(); } catch (e) { /* ignore */ }
    t93.autoSwitching = false;
    t93.suppressOpenSync = false;
    t93.pendingDefaultTab = false;
    t93.openIntent = '';
    if (mode === 'inline') {
      if (prevActive && prevActive !== document.body && prevActive !== document.documentElement && prevActive.isConnected && t93IsVisible(prevActive)) t93FocusEl(prevActive);
      else if (isNewOpen) {
        var op = t93.opener;
        if (op && op.id === 'btnWbToggle') t93FocusEl(op);
      }
    } else if (isNewOpen) {
      t93FocusEl(byId('btnWbClose'));
    } else if (prevActive && prevActive !== document.body && prevActive.isConnected && byId('workbench') && byId('workbench').contains(prevActive)) {
      t93FocusEl(prevActive);
    } else if (!document.activeElement || document.activeElement === document.body) {
      t93FocusEl(byId('btnWbClose'));
    }
    return true;
  }
  function t93SyncOpenState() {
    if (t93.suppressOpenSync) return;
    var mode = t93Mode();
    var open = mode !== 'closed';
    var prevOpen = t93.lastOpen;
    var prevMode = t93.lastMode;
    t93.mode = mode;
    t93SyncWorkbenchIsolation(mode, open);
    t93ApplyWidth();
    if (open && (!prevOpen || prevMode !== mode)) {
      t93MaybeDefaultTab(mode, true);
      t93.openIntent = '';
      if (mode === 'drawer' || mode === 'overlay') {
        var wb = byId('workbench');
        var active = document.activeElement;
        if (!active || active === document.body || active === document.documentElement || !(wb && wb.contains(active))) {
          t93FocusEl(byId('btnWbClose'));
        }
        if (!t93.scanning && !t93.internalClick && !t93SuppressOpenSyncOnce) t93Announce('已打开工作台');
      }
    } else if (open && t93.pendingDefaultTab) {
      t93MaybeDefaultTab(mode, false);
    } else if (!open && prevOpen) {
      t93ClearCrosslink(true);
      t93.openIntent = '';
      t93RestoreFocusOnClose();
      if ((prevMode === 'drawer' || prevMode === 'overlay') && !t93.scanning && !t93.internalClick && !t93SuppressOpenSyncOnce) t93Announce('已收起工作台');
    }
    t93.lastMode = mode;
    t93.lastOpen = open;
  }

  // ---------- 闸门 DOM 顺序与工作台空态 ----------
  function t93ReorderGateColumns() {
    var board = byId('gateBoard');
    if (!board) return;
    var claim = null, review = null, decision = null;
    Array.prototype.forEach.call(board.children, function (ch) {
      if (ch.classList.contains('gate-col-claim')) claim = ch;
      else if (ch.classList.contains('gate-col-review')) review = ch;
      else if (ch.classList.contains('gate-col-decision')) decision = ch;
    });
    if (!claim || !review || !decision) return;
    var cur = Array.prototype.slice.call(board.children).filter(function (ch) { return ch.classList.contains('gate-col'); });
    if (cur.length === 3 && cur[0] === claim && cur[1] === review && cur[2] === decision) return;
    var ae = document.activeElement;
    var activeInside = !!(ae && board.contains(ae));
    board.appendChild(claim);
    board.appendChild(review);
    board.appendChild(decision);
    if (activeInside && ae && ae.isConnected) t93FocusEl(ae);
  }
  function t93EnhanceEmptyStates() {
    var panel = byId('wbPanel');
    if (!panel) return;
    var evTab = byId('wbtab-evidence');
    var traceTab = byId('wbtab-trace');
    if (evTab && evTab.getAttribute('aria-selected') === 'true' && !byId('evPanel')) {
      var empty = panel.querySelector('.wb-empty');
      if (empty) {
        var txt = t93Norm(empty.textContent);
        if (txt.indexOf('证据卡与主张尚未生成') >= 0 || txt.indexOf('尚无证据卡') === 0) {
          if (empty.getAttribute('data-t93-empty') !== 'evidence') {
            empty.setAttribute('data-t93-empty', 'evidence');
            empty.textContent = '';
            var t = document.createElement('p');
            t.className = 'wb-empty-title';
            t.textContent = '尚无证据卡';
            var p = document.createElement('p');
            p.className = 'meta';
            p.textContent = '运行并完成检索后，证据卡会逐字段显示在这里；缺失字段写「未提供」，不编造。';
            empty.appendChild(t);
            empty.appendChild(p);
          }
        }
      }
    }
    if (traceTab && traceTab.getAttribute('aria-selected') === 'true') {
      qsa('#wbPanel .wb-empty').forEach(function (em) {
        var t2 = t93Norm(em.textContent);
        if (t2.indexOf('尚未运行') >= 0 && t2.indexOf('运行记录事件') >= 0 && em.getAttribute('data-t93-empty') !== 'trace') {
          em.setAttribute('data-t93-empty', 'trace');
          em.textContent = '';
          var tt = document.createElement('p');
          tt.className = 'wb-empty-title';
          tt.textContent = '尚无运行事件';
          var pp = document.createElement('p');
          pp.className = 'meta';
          pp.textContent = '运行开始后，事件会按序号追加显示在这里。';
          em.appendChild(tt);
          em.appendChild(pp);
        }
      });
    }
  }

  // ---------- 证据卡解析 / 复制引用 / 筛选 / 交叉定位 ----------
  function t93ParseEvidenceCard(cardEl) {
    if (!cardEl) return null;
    var id = cardEl.getAttribute('data-evidence-id') || '';
    var h4 = cardEl.querySelector('h4');
    var title = t93Norm(h4 ? h4.textContent : '') || '未提供标题';
    var quoteEl = cardEl.querySelector('.ef-quote');
    var quote = t93Norm(quoteEl ? quoteEl.textContent : '').replace(/^[“"]+|[”"]+$/g, '').trim();
    var limitsEl = cardEl.querySelector('.ef-limits');
    var limitations = t93Norm(limitsEl ? limitsEl.textContent : '').replace(/^局限[:：]\s*/, '');
    var sourceEl = cardEl.querySelector('.ef-source');
    var sourceText = t93Norm(sourceEl ? sourceEl.textContent : '').replace(/^来源[:：]\s*/, '');
    var parts = sourceText.split(/\s+·\s+/);
    var year = '', authors = '', source = sourceText;
    if (parts.length >= 3) {
      year = parts[parts.length - 1];
      authors = parts[parts.length - 2];
      source = parts.slice(0, parts.length - 2).join(' · ');
    } else if (parts.length === 2) {
      if (/^(\d{4}|—)$/.test(parts[1])) { year = parts[1]; source = parts[0]; }
      else { authors = parts[1]; source = parts[0]; }
    }
    if (year === '—') year = '';
    var doiMatch = source.match(/DOI[:：]\s*([^\s；;，,）)]+)/i);
    var doi = doiMatch ? doiMatch[1].replace(/[.。]+$/, '') : '';
    var url = '';
    var tech = cardEl.querySelector('.tech-details');
    if (tech) {
      var um = t93Norm(tech.textContent).match(/\burl\s+(https?:\/\/[^\s]+)/i);
      if (um) url = t93SafeHttpUrl(um[1]);
    }
    if (!url) {
      var um2 = source.match(/https?:\/\/[^\s；;，,）)]+/i);
      if (um2) url = t93SafeHttpUrl(um2[0]);
    }
    var venue = t93StripPeriod(t93Norm(source.replace(/\s*[（(][^（）()]*(?:DOI[:：]|https?:\/\/)[^（）()]*[)）]\s*/ig, ' ')));
    var tags = qsaIn(cardEl, '.ef-tags .tag').map(function (t) { return t93Norm(t.textContent); });
    var catRaw = tags[0] || '';
    var relRaw = '';
    tags.forEach(function (t) { if (t.indexOf('相关性') >= 0) relRaw = t.replace(/^.*相关性[:：]\s*/, '').trim(); });
    var category = T93_CAT_ALIASES[catRaw] || '';
    if (!category) {
      Object.keys(T93_CAT_LABELS).some(function (k) {
        if (T93_CAT_LABELS[k] === catRaw || catRaw.indexOf(T93_CAT_LABELS[k]) >= 0) { category = k; return true; }
        return false;
      });
    }
    var relevance = '';
    Object.keys(T93_REL_LABELS).some(function (k) {
      if (relRaw === T93_REL_LABELS[k] || relRaw.indexOf(T93_REL_LABELS[k]) >= 0) { relevance = k; return true; }
      return false;
    });
    if (!relevance) {
      if (relRaw.indexOf('高') >= 0) relevance = 'high';
      else if (relRaw.indexOf('中') >= 0) relevance = 'medium';
      else if (relRaw.indexOf('背景') >= 0) relevance = 'background';
      else if (relRaw.indexOf('弱') >= 0) relevance = 'weak';
    }
    return {
      id: id, title: title, authors: t93Norm(authors), year: year, venue: venue,
      doi: doi, url: url, quote: quote, limitations: limitations,
      category: category, relevance: relevance, source: source
    };
  }
  function t93MissingField(v) {
    var s = t93Norm(v);
    return !s || s === '—' || s.indexOf('未提供') === 0;
  }
  function t93SearchValue(v) {
    var s = t93Norm(v);
    if (!s || s === '—' || s === '未说明局限' || s.indexOf('未提供') === 0) return '';
    return s;
  }
  function t93CardCitation(card) {
    if (!card) return '';
    var authors = t93MissingField(card.authors) ? '' : t93StripPeriod(t93Norm(card.authors));
    var year = t93MissingField(card.year) ? '' : t93Norm(card.year);
    var title = t93MissingField(card.title) ? '未提供标题' : (t93StripPeriod(t93Norm(card.title)) || '未提供标题');
    var source = t93MissingField(card.source) ? '' : t93StripPeriod(t93Norm(card.source));
    var doi = '';
    if (!t93MissingField(card.doi)) doi = t93Norm(card.doi);
    else if (card.source) {
      var dm = String(card.source).match(/(?:DOI:|doi:)\s*([^\s；;，,）)]+)/);
      if (dm) doi = dm[1].replace(/[.。]+$/, '');
    }
    var url = t93SafeHttpUrl(card.url);
    var head = [authors, year ? '(' + year + ')' : ''].filter(Boolean).join(' ');
    var body = [title, source,
      (doi && !(source && source.indexOf(doi) >= 0)) ? 'DOI: ' + doi : '',
      (url && !(source && source.indexOf(url) >= 0)) ? 'URL: ' + url : ''
    ].filter(Boolean).join('. ');
    return (head ? head + '. ' : '') + body + '.';
  }
  function t93EnsureCardData(cardEl) {
    if (!cardEl) return null;
    var data = t93ParseEvidenceCard(cardEl);
    cardEl._t93Data = data;
    if (data && data.id) t93.cardData[data.id] = data;
    return data;
  }
  function t93CardMatches(card, q, category, relevance) {
    if (!card) return false;
    if (category && category !== 'all' && card.category !== category) return false;
    if (relevance && relevance !== 'all' && card.relevance !== relevance) return false;
    var needle = String(q || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!needle) return true;
    var fields = [card.title, card.authors, card.year, card.source, card.url, card.quote, card.limitations];
    if (card.doi) fields.push('DOI: ' + card.doi);
    var hay = fields.map(function (x) { return t93SearchValue(x).toLowerCase(); }).filter(Boolean).join(' \u0000 ');
    return hay.indexOf(needle) >= 0;
  }
  function t93CollectClaimData() {
    if (!t93.claimData) t93.claimData = {};
    if (!t93.evToClaims) t93.evToClaims = {};
    var claims = t93.claimData;
    var evToClaims = t93.evToClaims;
    function addClaim(id, text, evIds) {
      if (!id) return;
      var cleanText = t93Norm(text || '');
      if (!claims[id]) claims[id] = { id: id, text: cleanText };
      else if (cleanText && cleanText.length > (claims[id].text || '').length) claims[id].text = cleanText;
      (evIds || []).forEach(function (ev) {
        if (!ev) return;
        if (!evToClaims[ev]) evToClaims[ev] = [];
        if (evToClaims[ev].indexOf(id) < 0) evToClaims[ev].push(id);
      });
    }
    function parseEvIds(container) {
      var ids = qsaIn(container, '[data-gate-evidence]').map(function (e) { return e.getAttribute('data-gate-evidence'); });
      if (!ids.length) {
        var tech = container.querySelector('.tech-details');
        if (tech) {
          var m = t93Norm(tech.textContent).match(/evidenceIds\s+([^\s]+(?:\s*,\s*[^\s]+)*)/);
          if (m && m[1] && m[1] !== '—') ids = m[1].split(/\s*,\s*/).filter(Boolean);
        }
      }
      return ids.filter(function (x, i, arr) { return x && arr.indexOf(x) === i; });
    }
    qsa('#gateCard [data-gate-claim]').forEach(function (article) {
      var id = article.getAttribute('data-gate-claim');
      var tEl = article.querySelector('.gate-claim-text') || article.querySelector('.gate-claim-summary-text');
      addClaim(id, tEl ? tEl.textContent : '', parseEvIds(article));
    });
    qsa('#wbPanel [data-claim-detail]').forEach(function (detail) {
      var id = detail.getAttribute('data-claim-detail');
      var tEl = detail.querySelector('.dc-text');
      var evIds = qsaIn(detail, '[data-evidence-id]').map(function (e) { return e.getAttribute('data-evidence-id'); });
      addClaim(id, tEl ? tEl.textContent : '', evIds.filter(function (x, i, arr) { return x && arr.indexOf(x) === i; }));
    });
    qsa('#wbPanel .wb-claim[data-claim]').forEach(function (btn) {
      var id = btn.getAttribute('data-claim');
      var tEl = btn.querySelector('.wc-text');
      if (id && (!claims[id] || !claims[id].text)) addClaim(id, tEl ? tEl.textContent : '', []);
    });
    qsa('#draftClaims .claim[data-claim], #streamInner .claim[data-claim]').forEach(function (btn) {
      var id = btn.getAttribute('data-claim');
      var tEl = btn.querySelector('.claim-text') || btn.querySelector('.wc-text');
      if (id && (!claims[id] || !claims[id].text)) addClaim(id, tEl ? tEl.textContent : '', []);
    });
  }
  function t93EnhanceEvidenceCardActions(cardEl, data) {
    if (!cardEl || !data) return;
    if (cardEl.getAttribute('data-t93-actions') === '1') return;
    cardEl.setAttribute('data-t93-actions', '1');
    var actions = document.createElement('div');
    actions.className = 'ev-actions';
    var refs = ((t93.evToClaims && t93.evToClaims[data.id]) || []).slice().sort(function (a, b) { return a < b ? -1 : (a > b ? 1 : 0); });
    if (!refs.length) {
      var none = document.createElement('span');
      none.className = 'ev-no-claim meta';
      none.textContent = '未被主张引用';
      actions.appendChild(none);
    } else {
      refs.forEach(function (cid) {
        var claim = t93.claimData && t93.claimData[cid];
        var text = claim ? claim.text : '';
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn sm ev-claim-link';
        b.textContent = '关联主张 ' + t96Ordinal(cid);
        b.setAttribute('data-jump-claim', cid);
        b.setAttribute('data-evidence-id', data.id);
        b.setAttribute('aria-label', '关联主张 ' + t96Ordinal(cid) + '：' + text.slice(0, 20));
        actions.appendChild(b);
      });
    }
    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn sm ev-copy-btn';
    copyBtn.textContent = '复制引用';
    copyBtn.setAttribute('data-copy-citation', data.id);
    copyBtn.setAttribute('aria-label', '复制引用：' + (data.title || '未提供标题'));
    var safeId = String(data.id || 'ev').replace(/[^a-zA-Z0-9_-]/g, '-');
    var hintId = 'ev-copy-hint-' + safeId;
    copyBtn.setAttribute('aria-describedby', hintId);
    var hint = document.createElement('span');
    hint.className = 'ev-copy-hint meta';
    hint.id = hintId;
    actions.appendChild(copyBtn);
    actions.appendChild(hint);
    var h4 = cardEl.querySelector('h4');
    if (h4 && h4.parentNode === cardEl) cardEl.insertBefore(actions, h4.nextSibling);
    else if (cardEl.firstChild) cardEl.insertBefore(actions, cardEl.firstChild);
    else cardEl.appendChild(actions);
  }
  function t93EnsureEvidenceTools(panel) {
    if (!panel) return null;
    var tools = byId('evTools');
    if (tools && tools.parentNode === panel) return tools;
    if (tools && tools.parentNode) tools.parentNode.removeChild(tools);
    var wrap = document.createElement('div');
    wrap.className = 'ev-tools';
    wrap.id = 'evTools';
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', '证据搜索与筛选');
    var row1 = document.createElement('div');
    row1.className = 'ev-search-row';
    var input = document.createElement('input');
    input.type = 'search';
    input.id = 'evSearch';
    input.setAttribute('aria-label', '搜索证据卡');
    input.setAttribute('aria-controls', 'evCardList');
    input.placeholder = '搜索标题、作者、年份、发表来源、DOI、URL、摘要、局限';
    input.autocomplete = 'off';
    input.spellcheck = false;
    var clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn sm';
    clearBtn.id = 'evSearchClear';
    clearBtn.setAttribute('aria-label', '清空证据搜索');
    clearBtn.textContent = '清空';
    row1.appendChild(input);
    row1.appendChild(clearBtn);
    var row2 = document.createElement('div');
    row2.className = 'ev-filter-row';
    var lab1 = document.createElement('label');
    lab1.className = 'ev-filter';
    lab1.setAttribute('for', 'evFilterCategory');
    lab1.textContent = '类别';
    var catSel = document.createElement('select');
    catSel.id = 'evFilterCategory';
    T93_CAT_OPTIONS.forEach(function (opt) {
      var o = document.createElement('option');
      o.value = opt[0];
      o.textContent = opt[1];
      catSel.appendChild(o);
    });
    var lab2 = document.createElement('label');
    lab2.className = 'ev-filter';
    lab2.setAttribute('for', 'evFilterRelevance');
    lab2.textContent = '相关度';
    var relSel = document.createElement('select');
    relSel.id = 'evFilterRelevance';
    T93_REL_OPTIONS.forEach(function (opt) {
      var o = document.createElement('option');
      o.value = opt[0];
      o.textContent = opt[1];
      relSel.appendChild(o);
    });
    var resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn sm';
    resetBtn.id = 'evFilterReset';
    resetBtn.textContent = '重置筛选';
    var count = document.createElement('span');
    count.id = 'evFilterCount';
    count.className = 'meta';
    count.setAttribute('role', 'status');
    count.setAttribute('aria-live', 'polite');
    count.setAttribute('aria-atomic', 'true');
    count.textContent = '显示 0 / 0 张';
    row2.appendChild(lab1);
    row2.appendChild(catSel);
    row2.appendChild(lab2);
    row2.appendChild(relSel);
    row2.appendChild(resetBtn);
    row2.appendChild(count);
    wrap.appendChild(row1);
    wrap.appendChild(row2);
    panel.insertBefore(wrap, panel.firstChild);
    input.value = t93.evQuery;
    catSel.value = t93.evCategory;
    relSel.value = t93.evRelevance;
    input.addEventListener('input', function () {
      t93.evQuery = input.value;
      t93ClearCrosslink(true);
      t93ApplyEvidenceFilter();
    });
    clearBtn.addEventListener('click', function () {
      input.value = '';
      t93.evQuery = '';
      t93ClearCrosslink(true);
      t93ApplyEvidenceFilter();
      t93FocusEl(input);
    });
    catSel.addEventListener('change', function () {
      t93.evCategory = catSel.value;
      t93ClearCrosslink(true);
      t93ApplyEvidenceFilter();
    });
    relSel.addEventListener('change', function () {
      t93.evRelevance = relSel.value;
      t93ClearCrosslink(true);
      t93ApplyEvidenceFilter();
    });
    resetBtn.addEventListener('click', function () { t93ResetEvidenceFilter(); });
    return wrap;
  }
  function t93ApplyEvidenceFilter() {
    var panel = byId('evPanel');
    if (!panel) return;
    var cards = qsa('#evCardList .ev-full[data-evidence-id]');
    if (!cards.length) cards = qsa('#evPanel .ev-full[data-evidence-id]');
    var tools = byId('evTools');
    if (!cards.length) {
      t93SetHidden(tools, true);
      var cnt0 = byId('evFilterCount');
      if (cnt0) t93SetText(cnt0, '显示 0 / 0 张');
      return;
    }
    var shown = 0;
    cards.forEach(function (card) {
      var data = card._t93Data || t93EnsureCardData(card);
      if (!data) return;
      var ok = t93CardMatches(data, t93.evQuery, t93.evCategory, t93.evRelevance);
      t93SetHidden(card, !ok);
      if (ok) shown += 1;
    });
    var total = cards.length;
    t93SetHidden(tools, false);
    var count = byId('evFilterCount');
    if (count) t93SetText(count, '显示 ' + shown + ' / ' + total + ' 张');
    var input = byId('evSearch');
    if (input && input.value !== t93.evQuery) input.value = t93.evQuery;
    var clearBtn = byId('evSearchClear');
    if (clearBtn) t93SetHidden(clearBtn, t93.evQuery.trim() === '');
    var catSel = byId('evFilterCategory');
    if (catSel && catSel.value !== t93.evCategory) catSel.value = t93.evCategory;
    var relSel = byId('evFilterRelevance');
    if (relSel && relSel.value !== t93.evRelevance) relSel.value = t93.evRelevance;
    var dirty = t93.evQuery.trim() !== '' || t93.evCategory !== 'all' || t93.evRelevance !== 'all';
    var resetBtn = byId('evFilterReset');
    if (resetBtn) t93SetHidden(resetBtn, !dirty);
    var empty = byId('evEmptyState');
    if (shown === 0) {
      if (!empty) {
        empty = document.createElement('div');
        empty.className = 'ev-empty';
        empty.id = 'evEmptyState';
        var t = document.createElement('p');
        t.className = 'ev-empty-title';
        t.textContent = '没有匹配的证据卡';
        var h = document.createElement('p');
        h.className = 'ev-empty-hint meta';
        h.textContent = '试试更短的关键词，或重置类别/相关度筛选。';
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn sm';
        b.setAttribute('data-ev-reset', '');
        b.textContent = '重置筛选';
        empty.appendChild(t);
        empty.appendChild(h);
        empty.appendChild(b);
        var listHost = byId('evCardList') || panel;
        listHost.insertBefore(empty, cards[0]);
      }
      t93SetHidden(empty, false);
      var hostEl = byId('evCardList') || panel;
      if (!empty.parentNode || empty.parentNode !== hostEl) hostEl.insertBefore(empty, cards[0]);
    } else {
      t93SetHidden(empty, true);
    }
  }
  function t93ResetEvidenceFilter() {
    t93.evQuery = '';
    t93.evCategory = 'all';
    t93.evRelevance = 'all';
    t93ClearCrosslink(true);
    t93ApplyEvidenceFilter();
    var input = byId('evSearch');
    if (input) t93FocusEl(input);
    var total = qsa('#evCardList .ev-full[data-evidence-id]').length || qsa('#evPanel .ev-full[data-evidence-id]').length;
    t93Announce('已重置筛选，显示 ' + total + ' / ' + total + ' 张');
  }
  function t93RenderCrosslinkBack() {
    var panel = byId('wbPanel');
    if (!panel) return;
    var bar = byId('wbCrosslinkBack');
    var cl = t93.crosslink;
    if (!cl || cl.kind !== 'evidence' || !cl.origin) {
      if (bar) bar.remove();
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'wb-crosslink-back';
      bar.id = 'wbCrosslinkBack';
      var txt = document.createElement('span');
      txt.id = 'wbCrosslinkBackText';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn sm';
      btn.setAttribute('data-crosslink-back', '');
      btn.textContent = '返回主张';
      bar.appendChild(txt);
      bar.appendChild(btn);
    }
    var origin = cl.origin;
    var label = origin.kind === 'claim' ? ('来自主张 ' + t96Ordinal(origin.id)) : ('来自' + (origin.kind === 'finding' ? '审稿发现' : (origin.kind === 'decision' ? '决定' : '主张')) + ' ' + t96Ordinal(origin.id));
    var textEl = bar.querySelector('#wbCrosslinkBackText');
    if (textEl) t93SetText(textEl, label);
    var backBtn = bar.querySelector('[data-crosslink-back]');
    if (backBtn) {
      var bt = origin.kind === 'claim' ? '返回主张' : (origin.kind === 'finding' ? '返回审稿发现' : '返回决定');
      t93SetText(backBtn, bt);
      t93SetAttr(backBtn, 'aria-label', bt + ' ' + t96Ordinal(origin.id));
    }
    var subTabs = byId('evSubTabs');
    var host = (subTabs && subTabs.parentNode === panel) ? panel : (byId('evPanel') || panel);
    if (host === panel) {
      if (bar.parentNode !== panel || bar.nextSibling !== subTabs) panel.insertBefore(bar, subTabs || panel.firstChild);
    } else if (bar.parentNode !== host) {
      host.insertBefore(bar, host.firstChild);
    }
    bar.hidden = false;
  }
  function t93CopyCitation(id, btn) {
    var card = document.querySelector('#wbPanel .ev-full[data-evidence-id="' + id + '"]');
    var data = card ? (card._t93Data || t93EnsureCardData(card)) : (t93.cardData ? t93.cardData[id] : null);
    if (!data) return;
    var citation = t93CardCitation(data);
    var safeId = String(id || 'ev').replace(/[^a-zA-Z0-9_-]/g, '-');
    var hint = card ? card.querySelector('#ev-copy-hint-' + safeId) : null;
    var titleShort = t93Norm(data.title || '未提供标题').slice(0, 24);
    function finish(ok) {
      if (btn && btn.isConnected) {
        t93SetText(btn, ok ? '已复制' : '复制失败');
        btn.setAttribute('data-copy-state', ok ? 'ok' : 'error');
      }
      if (hint) t93SetText(hint, ok ? '已复制引用（纯文本）' : '复制失败：无法写入剪贴板，请在下方手动复制。');
      if (ok) {
        if (card) {
          var old = card.querySelector('.ev-copy-fallback');
          if (old) old.remove();
        }
        t93Announce('已复制引用：' + titleShort);
      } else {
        if (card) {
          var fb = card.querySelector('.ev-copy-fallback');
          if (!fb) {
            fb = document.createElement('div');
            fb.className = 'ev-copy-fallback';
            var label = document.createElement('label');
            label.textContent = '纯文本引用（手动复制）';
            label.setAttribute('for', 'ev-copy-fallback-' + safeId);
            var ta = document.createElement('textarea');
            ta.className = 'ev-copy-fallback-text';
            ta.id = 'ev-copy-fallback-' + safeId;
            ta.readOnly = true;
            ta.rows = 2;
            ta.addEventListener('focus', function () { try { ta.select(); } catch (e) { /* ignore */ } });
            ta.addEventListener('click', function () { try { ta.select(); } catch (e) { /* ignore */ } });
            fb.appendChild(label);
            fb.appendChild(ta);
            var actions = card.querySelector('.ev-actions');
            if (actions) actions.appendChild(fb); else card.appendChild(fb);
          }
          var ta2 = fb.querySelector('textarea');
          if (ta2) ta2.value = citation;
        }
        t93Announce('复制失败：请手动复制引用文本');
      }
      if (btn) {
        if (t93.copyTimers[safeId]) clearTimeout(t93.copyTimers[safeId]);
        t93.copyTimers[safeId] = setTimeout(function () {
          delete t93.copyTimers[safeId];
          if (btn.isConnected) {
            t93SetText(btn, '复制引用');
            btn.removeAttribute('data-copy-state');
          }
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
  function t93EnhanceClaimDetailEl(detailEl) {
    if (!detailEl || detailEl.getAttribute('data-t93-jump') === '1') return;
    var claimId = detailEl.getAttribute('data-claim-detail') || '';
    var cvm = t993VerificationOf(detailEl);
    if (claimId && cvm) { if (!t93.claimVerify) t93.claimVerify = {}; t93.claimVerify[claimId] = cvm; }
    var evIds = qsaIn(detailEl, '[data-evidence-id]').map(function (e) { return e.getAttribute('data-evidence-id'); });
    if (!evIds.length) {
      var tech = detailEl.querySelector('.tech-details');
      if (tech) {
        var m = t93Norm(tech.textContent).match(/evidenceIds\s+([^\s]+(?:\s*,\s*[^\s]+)*)/);
        if (m && m[1] && m[1] !== '—') evIds = m[1].split(/\s*,\s*/).filter(Boolean);
      }
    }
    evIds = evIds.filter(function (x, i, arr) { return x && arr.indexOf(x) === i; });
    detailEl.setAttribute('data-t93-jump', '1');
    if (!evIds.length) return;
    var head = detailEl.querySelector('.dc-head');
    if (!head) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn sm cl-jump-ev';
    btn.setAttribute('data-harness-jump-evidence', evIds.join(','));
    btn.setAttribute('data-jump-evidence', evIds[0]);
    btn.setAttribute('data-jump-evidence-list', evIds.join(','));
    btn.setAttribute('data-claim-id', claimId);
    btn.textContent = '查看证据' + (evIds.length > 1 ? '（' + evIds.length + '）' : '');
    btn.setAttribute('aria-label', '查看证据：主张 ' + t96Ordinal(claimId) + '（' + evIds.length + ' 张证据卡）');
    head.appendChild(btn);
  }
  function t93EnhanceGateClaims() {
    qsa('#gateCard [data-gate-claim]').forEach(function (article) {
      if (article.getAttribute('data-t93-jump') === '1') return;
      var claimId = article.getAttribute('data-gate-claim') || '';
      var evIds = qsaIn(article, '[data-gate-evidence]').map(function (e) { return e.getAttribute('data-gate-evidence'); });
      if (!evIds.length) {
        var tech = article.querySelector('.tech-details');
        if (tech) {
          var m = t93Norm(tech.textContent).match(/evidenceIds\s+([^\s]+(?:\s*,\s*[^\s]+)*)/);
          if (m && m[1] && m[1] !== '—') evIds = m[1].split(/\s*,\s*/).filter(Boolean);
        }
      }
      evIds = evIds.filter(function (x, i, arr) { return x && arr.indexOf(x) === i; });
      article.setAttribute('data-t93-jump', '1');
      if (!evIds.length) return;
      var foot = article.querySelector('.gate-claim-foot');
      if (!foot) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'link-btn cl-jump-ev';
      btn.setAttribute('data-harness-jump-evidence', evIds.join(','));
      btn.setAttribute('data-jump-evidence', evIds[0]);
      btn.setAttribute('data-jump-evidence-list', evIds.join(','));
      btn.setAttribute('data-claim-id', claimId);
      btn.textContent = '查看证据' + (evIds.length > 1 ? '（' + evIds.length + '）' : '');
      btn.setAttribute('aria-label', '查看证据：主张 ' + t96Ordinal(claimId) + '（' + evIds.length + ' 张证据卡）');
      foot.appendChild(btn);
    });
  }
  function t93OpenEvidenceAt(ids, origin, trigger) {
    var raw = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
    t93.evQuery = '';
    t93.evCategory = 'all';
    t93.evRelevance = 'all';
    var wasOpen = t93Mode() !== 'closed';
    if (!wasOpen) {
      if (trigger) t93SetOpener(trigger);
      t93.openIntent = 'entry';
      t93.pendingDefaultTab = false;
      var toggle = byId('btnWbToggle');
      if (toggle) {
        t93.internalClick = true;
        try { toggle.click(); } catch (e) { /* ignore */ }
        t93.internalClick = false;
      }
    } else {
      t93.pendingDefaultTab = false;
    }
    var evTab = byId('wbtab-evidence');
    if (evTab && evTab.getAttribute('aria-selected') !== 'true') evTab.click();
    var subEv = byId('evtab-evidences');
    if (subEv && subEv.getAttribute('aria-selected') !== 'true') subEv.click();
    t93EnhancePanelNow();
    var cards = qsa('#evCardList .ev-full[data-evidence-id]');
    if (!cards.length) cards = qsa('#evPanel .ev-full[data-evidence-id]');
    var existing = [];
    raw.forEach(function (id) {
      if (!id || existing.indexOf(id) >= 0) return;
      var found = cards.some(function (c) { return c.getAttribute('data-evidence-id') === id; });
      if (found) existing.push(id);
    });
    if (!existing.length) {
      t93Announce('未找到对应证据卡');
      t93Toast('未找到对应证据卡');
      return false;
    }
    t93.crosslink = { kind: 'evidence', ids: existing, primaryId: existing[0], origin: origin || null };
    t93ClearCrosslink(false);
    existing.forEach(function (id) {
      var card = document.querySelector('#evPanel .ev-full[data-evidence-id="' + id + '"]');
      if (!card) return;
      card.classList.add('is-crosslink-target');
      if (!card.hasAttribute('tabindex')) {
        card.setAttribute('tabindex', '-1');
        card.setAttribute('data-t93-tabindex', '1');
      }
      var actions = card.querySelector('.ev-actions');
      if (actions && !actions.querySelector('.crosslink-flag')) {
        var flag = document.createElement('span');
        flag.className = 'crosslink-flag';
        flag.setAttribute('aria-hidden', 'true');
        flag.setAttribute('data-t93-flag', '1');
        flag.textContent = '已定位';
        actions.insertBefore(flag, actions.firstChild);
      }
    });
    t93RenderCrosslinkBack();
    var firstCard = document.querySelector('#evPanel .ev-full[data-evidence-id="' + existing[0] + '"]');
    var panel = byId('wbPanel');
    if (panel && firstCard) {
      var pr = panel.getBoundingClientRect();
      var cr = firstCard.getBoundingClientRect();
      if (cr.top < pr.top + 12 || cr.bottom > pr.bottom - 8) panel.scrollTop += (cr.top - pr.top) - 12;
    }
    t93FocusEl(firstCard);
    var data = firstCard ? (firstCard._t93Data || t93EnsureCardData(firstCard)) : null;
    var titleShort = data ? t93Norm(data.title || '未提供标题').slice(0, 24) : '未提供标题';
    var suffix = '';
    if (origin && origin.id) {
      suffix = origin.kind === 'claim' ? '；来自主张 ' + t96Ordinal(origin.id)
        : (origin.kind === 'finding' ? '；来自审稿发现 ' + t96Ordinal(origin.id)
          : (origin.kind === 'decision' ? '；来自决定 ' + t96Ordinal(origin.id) : ''));
    }
    var missingCount = raw.length - existing.length;
    if (missingCount > 0) suffix += '；另有 ' + missingCount + ' 张证据卡未找到';
    t93Announce('已定位证据卡：' + titleShort + (existing.length > 1 ? ' 等 ' + existing.length + ' 张' : '') + suffix);
    t93SyncOpenState();
    t93.lastMode = t93Mode();
    t93.lastOpen = t93.lastMode !== 'closed';
    return true;
  }
  function t93PrepareEvidenceJump() {
    t93.evQuery = '';
    t93.evCategory = 'all';
    t93.evRelevance = 'all';
    t93ClearCrosslink(true);
  }
  function t93AfterJumpToClaim(claimId, trigger) {
    if (!claimId) return;
    if (t93Mode() === 'closed') return;
    t93ClearCrosslink(false);
    t93.crosslink = { kind: 'claim', ids: [claimId], primaryId: claimId, origin: trigger && trigger.isConnected ? { kind: 'claim', trigger: trigger } : null };
    var row = document.querySelector('#wbPanel .wb-claim[data-claim="' + claimId + '"]');
    if (!row) {
      var subClaims = byId('evtab-claims');
      if (subClaims && subClaims.getAttribute('aria-selected') !== 'true' && !subClaims.disabled) {
        subClaims.click();
        t93EnhancePanelNow();
        row = document.querySelector('#wbPanel .wb-claim[data-claim="' + claimId + '"]');
      }
    }
    if (!row) {
      t93Announce('未找到对应主张 ' + t96Ordinal(claimId));
      t93Toast('未找到对应主张 ' + t96Ordinal(claimId));
      return;
    }
    if (row.getAttribute('aria-pressed') !== 'true') {
      row.click();
      row = document.querySelector('#wbPanel .wb-claim[data-claim="' + claimId + '"]');
    }
    if (!row) return;
    row.classList.add('is-crosslink-target');
    if (!row.querySelector('.crosslink-flag')) {
      var flag = document.createElement('span');
      flag.className = 'crosslink-flag';
      flag.setAttribute('aria-hidden', 'true');
      flag.setAttribute('data-t93-flag', '1');
      flag.textContent = '已定位';
      row.insertBefore(flag, row.firstChild);
    }
    var panel = byId('wbPanel');
    if (panel) {
      var pr = panel.getBoundingClientRect();
      var rr = row.getBoundingClientRect();
      if (rr.top < pr.top + 8 || rr.bottom > pr.bottom - 8) panel.scrollTop += (rr.top - pr.top) - 12;
    }
    t93FocusEl(row);
    var all = qsa('#wbPanel .wb-claim[data-claim]');
    var idx = -1;
    for (var i = 0; i < all.length; i += 1) {
      if (all[i].getAttribute('data-claim') === claimId) { idx = i; break; }
    }
    t93Announce('已定位主张 ' + t96Ordinal(claimId) + (idx >= 0 ? '（第 ' + (idx + 1) + ' / ' + all.length + ' 条）' : ''));
  }
  function t93BackToClaim(origin) {
    if (!origin || !origin.id) return;
    var claimId = origin.id;
    var subClaims = byId('evtab-claims');
    if (subClaims && subClaims.getAttribute('aria-selected') !== 'true') subClaims.click();
    t93EnhancePanelNow();
    var row = document.querySelector('#wbPanel .wb-claim[data-claim="' + claimId + '"]');
    if (row && row.getAttribute('aria-pressed') !== 'true') {
      row.click();
    }
    t93.crosslink = null;
    t93ClearCrosslink(true);
    t93EnhancePanelNow();
    row = document.querySelector('#wbPanel .wb-claim[data-claim="' + claimId + '"]');
    if (!row) {
      t93Announce('未找到对应主张 ' + t96Ordinal(claimId));
      t93Toast('未找到对应主张 ' + t96Ordinal(claimId));
      return;
    }
    row.classList.add('is-crosslink-target');
    if (!row.querySelector('.crosslink-flag')) {
      var flag = document.createElement('span');
      flag.className = 'crosslink-flag';
      flag.setAttribute('aria-hidden', 'true');
      flag.setAttribute('data-t93-flag', '1');
      flag.textContent = '已定位';
      row.insertBefore(flag, row.firstChild);
    }
    var panel = byId('wbPanel');
    if (panel) {
      var pr = panel.getBoundingClientRect();
      var rr = row.getBoundingClientRect();
      if (rr.top < pr.top + 8 || rr.bottom > pr.bottom - 8) panel.scrollTop += (rr.top - pr.top) - 12;
    }
    t93FocusEl(row);
    t93Announce('已返回主张 ' + t96Ordinal(claimId));
  }
  function t93RunSig() {
    var status = byId('statusChip');
    var c1 = document.querySelector('#wbtab-evidence .cnt');
    var c2 = document.querySelector('#wbtab-trace .cnt');
    var c3 = document.querySelector('#wbtab-artifacts .cnt');
    return [status ? t93Norm(status.textContent) : '', c1 ? t93Norm(c1.textContent) : '', c2 ? t93Norm(c2.textContent) : '', c3 ? t93Norm(c3.textContent) : ''].join('|');
  }
  // 离线 DOM 仅在选中主张时渲染其证据卡；首次进入证据页签时同步遍历 12 条主张，补齐“证据卡 → 关联主张”真实反向映射（只读，不写存储）。
  function t93EnsureClaimMapScanned() {
    var sig = t93RunSig();
    if (t93.claimScanSig === sig) return false;
    var evTab = byId('wbtab-evidence');
    if (!evTab || evTab.getAttribute('aria-selected') !== 'true') return false;
    var cntEl = document.querySelector('#wbtab-evidence .cnt');
    var total = cntEl ? parseInt(t93Norm(cntEl.textContent).replace(/[^0-9]/g, ''), 10) : 0;
    if (!isFinite(total) || total <= 0) return false;
    var panel = byId('wbPanel');
    if (!panel) return false;
    var subClaims = byId('evtab-claims');
    if (!subClaims || subClaims.disabled) return false;
    var origSub = (subClaims.getAttribute('aria-selected') === 'true') ? 'claims' : 'evidences';
    var origClaimBtn = document.querySelector('#wbPanel .wb-claim[aria-pressed="true"]');
    var origClaimId = origClaimBtn ? origClaimBtn.getAttribute('data-claim') : null;
    var origScroll = panel.scrollTop;
    var active = document.activeElement;
    var activeId = active && active.id ? active.id : '';
    var activeClaim = active && active.getAttribute ? active.getAttribute('data-claim') : '';
    var wasClosedBeforeScan = t93Mode() === 'closed';
    t93.scanning = true;
    t93.internalClick = true;
    try {
      if (origSub !== 'claims') subClaims.click();
      var claimIds = qsa('#wbPanel .wb-claim[data-claim]').map(function (b) { return b.getAttribute('data-claim'); }).filter(Boolean);
      claimIds.forEach(function (id) {
        var b = document.querySelector('#wbPanel .wb-claim[data-claim="' + id + '"]');
        if (!b) return;
        b.click();
        var detail = document.querySelector('#wbPanel [data-claim-detail]');
        if (!detail) return;
        var tEl = detail.querySelector('.dc-text');
        var evIds = qsaIn(detail, '[data-evidence-id]').map(function (e) { return e.getAttribute('data-evidence-id'); });
        if (!evIds.length) {
          var tech = detail.querySelector('.tech-details');
          if (tech) {
            var m = t93Norm(tech.textContent).match(/evidenceIds\s+([^\s]+(?:\s*,\s*[^\s]+)*)/);
            if (m && m[1] && m[1] !== '—') evIds = m[1].split(/\s*,\s*/).filter(Boolean);
          }
        }
        evIds = evIds.filter(function (x, i, arr) { return x && arr.indexOf(x) === i; });
        var vm = t993VerificationOf(detail);
        if (vm) { if (!t93.claimVerify) t93.claimVerify = {}; t93.claimVerify[id] = vm; }
        var cleanText = t93Norm(tEl ? tEl.textContent : '');
        if (!t93.claimData) t93.claimData = {};
        if (!t93.evToClaims) t93.evToClaims = {};
        if (!t93.claimData[id]) t93.claimData[id] = { id: id, text: cleanText };
        else if (cleanText && cleanText.length > (t93.claimData[id].text || '').length) t93.claimData[id].text = cleanText;
        evIds.forEach(function (ev) {
          if (!t93.evToClaims[ev]) t93.evToClaims[ev] = [];
          if (t93.evToClaims[ev].indexOf(id) < 0) t93.evToClaims[ev].push(id);
        });
      });
      if (origSub === 'evidences') {
        var s = byId('evtab-evidences');
        if (s) s.click();
      } else if (origClaimId) {
        var rb = document.querySelector('#wbPanel .wb-claim[data-claim="' + origClaimId + '"]');
        if (rb) rb.click();
      } else {
        var sc = byId('evtab-claims');
        if (sc && sc.getAttribute('aria-selected') !== 'true') sc.click();
      }
    } catch (e) { /* ignore */ }
    t93.scanning = false;
    t93.internalClick = false;
    t93.claimScanSig = sig;
    // T-96 A-02：扫描期间 app 的合成 click 会把关闭的工作台覆盖层/抽屉打开；扫描结束后必须还原为关闭且无残留
    if (wasClosedBeforeScan && t93Mode() !== 'closed') {
      var closeAfterScan = byId('btnWbClose');
      t93.internalClick = true;
      t93.scanning = true;
      try { if (closeAfterScan) closeAfterScan.click(); } catch (e2) { /* ignore */ }
      t93SuppressOpenSyncOnce = true;
      t93SyncOpenState();
      t93SuppressOpenSyncOnce = false;
      t93.scanning = false;
      t93.internalClick = false;
      var wbAfter = byId('workbench');
      if (active && active !== document.body && active !== document.documentElement && active.isConnected && !(wbAfter && wbAfter.contains(active))) {
        t93FocusEl(active);
      } else {
        var aeNow = document.activeElement;
        if (aeNow && aeNow !== document.body && aeNow !== document.documentElement && !(wbAfter && wbAfter.contains(aeNow))) {
          try { aeNow.blur(); } catch (e3) { /* ignore */ }
        }
      }
    }
    var panel2 = byId('wbPanel');
    if (panel2) panel2.scrollTop = origScroll;
    var restore = null;
    if (activeId) restore = byId(activeId);
    if (!restore && activeClaim) restore = document.querySelector('#wbPanel [data-claim="' + activeClaim + '"]');
    if (!restore && active && active.getAttribute && active.hasAttribute && active.hasAttribute('data-copy-citation')) {
      restore = document.querySelector('#wbPanel [data-copy-citation="' + active.getAttribute('data-copy-citation') + '"]');
    }
    if (restore && restore.isConnected) t93FocusEl(restore);
    return true;
  }
  var T993_VERIFY_LABEL = { supported: '已确认', weak: '证据较弱', needs_evidence: '需补证据', unsupported: '不支持', contradicted: '矛盾', not_checked: '未核验' };
  var T993_VERIFY_ORDER = ['all', 'supported', 'weak', 'needs_evidence', 'unsupported', 'contradicted', 'not_checked'];
  var T993_OLD_VERIFY = { '已支持': 'supported', '已确认': 'supported', '证据较弱': 'weak', '需补证据': 'needs_evidence', '待核验': 'needs_evidence', '不支持': 'unsupported', '矛盾': 'contradicted', '未核验': 'not_checked' };
  function t993VerificationOf(container) {
    if (!container) return '';
    var tech = container.querySelector('.tech-details');
    if (!tech) return '';
    var m = t93Norm(tech.textContent).match(/verification\s+(supported|weak|needs_evidence|unsupported|contradicted|not_checked)/);
    return m ? m[1] : '';
  }
  function t993ClaimVerify(id, rowEl) {
    if (id && t93.claimVerify && t93.claimVerify[id]) return t93.claimVerify[id];
    if (rowEl) {
      var badge = rowEl.querySelector('.claim-flag');
      var lbl = badge ? t93Norm(badge.textContent).replace(/^阻断\s*·\s*/, '') : '';
      if (T993_OLD_VERIFY[lbl]) return T993_OLD_VERIFY[lbl];
    }
    return 'not_checked';
  }
  function t993UnifyVerifyDom(root) {
    if (!root || !root.querySelectorAll) return;
    function setVerify(el, v, fallbackLabel) {
      if (!el) return;
      var label = T993_VERIFY_LABEL[v] || fallbackLabel || '';
      if (!label) return;
      if (t93Norm(el.textContent) !== label) el.textContent = label;
    }
    qsaIn(root, '.wb-claim[data-claim], #draftClaims [data-claim], #streamInner [data-claim]').forEach(function (row) {
      var id = row.getAttribute('data-claim');
      var v = t993ClaimVerify(id, row);
      setVerify(row.querySelector('.claim-flag'), v);
      var aria = row.getAttribute('aria-label');
      if (aria && /已支持|待核验/.test(aria)) {
        row.setAttribute('aria-label', aria.replace(/已支持/g, '已确认').replace(/待核验/g, '需补证据'));
      }
    });
    qsaIn(root, '[data-claim-detail]').forEach(function (detail) {
      var id = detail.getAttribute('data-claim-detail') || '';
      var v = t93.claimVerify[id] || t993VerificationOf(detail) || t993ClaimVerify(id, null);
      var label = T993_VERIFY_LABEL[v] || '未核验';
      setVerify(detail.querySelector('.dc-head .claim-flag'), v, label);
      var counts = detail.querySelector('.dc-counts');
      if (counts) {
        var ct = counts.textContent || '';
        var nc = ct.replace(/核验：[^·]+/, '核验：' + label);
        if (nc !== ct) counts.textContent = nc;
      }
      var ne = detail.querySelector('.no-evidence');
      if (ne) {
        var nt = ne.textContent || '';
        var nn = nt.replace(/（核验：[^）]+）/, '（核验：' + label + '）');
        if (nn !== nt) ne.textContent = nn;
      }
      var nv = detail.querySelector('.nr-verify');
      if (nv && /^核验状态：/.test(t93Norm(nv.textContent))) nv.textContent = '核验状态：' + label;
      var aria = detail.getAttribute('aria-label');
      if (aria && /已支持|待核验/.test(aria)) {
        detail.setAttribute('aria-label', aria.replace(/已支持/g, '已确认').replace(/待核验/g, '需补证据'));
      }
    });
    qsaIn(root, '.ev-matrix tbody tr').forEach(function (tr) {
      var idEl = tr.querySelector('.em-id');
      var id = idEl ? t93Norm(idEl.textContent) : '';
      var badge = tr.querySelector('.claim-flag');
      if (badge) setVerify(badge, t993ClaimVerify(id, null));
    });
    qsaIn(root, '.claim-flag').forEach(function (badge) {
      if (badge.closest && badge.closest('.wb-claim')) return;
      var cur = t93Norm(badge.textContent).replace(/^阻断\s*·\s*/, '');
      if (T993_OLD_VERIFY[cur] && T993_VERIFY_LABEL[T993_OLD_VERIFY[cur]]) badge.textContent = T993_VERIFY_LABEL[T993_OLD_VERIFY[cur]];
    });
  }
  function t993EnsureClaimTools(panel, rows) {
    if (!panel) return null;
    var counts = { all: rows.length };
    rows.forEach(function (row) { var v = t993ClaimVerify(row.getAttribute('data-claim'), row); row.setAttribute('data-verify', v); counts[v] = (counts[v] || 0) + 1; });
    var tools = byId('claimTools');
    if (tools && tools.parentNode !== panel) { tools.parentNode.removeChild(tools); tools = null; }
    if (!tools) {
      tools = document.createElement('div');
      tools.className = 'ev-tools';
      tools.id = 'claimTools';
      tools.setAttribute('role', 'group');
      tools.setAttribute('aria-label', '主张核验筛选');
      var rowEl = document.createElement('div');
      rowEl.className = 'ev-filter-row';
      var lab = document.createElement('label');
      lab.className = 'ev-filter';
      lab.setAttribute('for', 'claimVerifyFilter');
      lab.textContent = '核验状态';
      var sel = document.createElement('select');
      sel.id = 'claimVerifyFilter';
      sel.setAttribute('aria-label', '按核验状态筛选主张');
      var reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'btn sm';
      reset.id = 'claimFilterReset';
      reset.textContent = '重置筛选';
      reset.addEventListener('click', function () { t93.claimFilter = 'all'; t993ApplyClaimFilter(); var f = byId('claimVerifyFilter'); if (f) t93FocusEl(f); });
      var cnt = document.createElement('span');
      cnt.id = 'claimFilterCount';
      cnt.className = 'meta';
      cnt.setAttribute('role', 'status');
      cnt.setAttribute('aria-live', 'polite');
      cnt.setAttribute('aria-atomic', 'true');
      rowEl.appendChild(lab); rowEl.appendChild(sel); rowEl.appendChild(reset); rowEl.appendChild(cnt);
      tools.appendChild(rowEl);
      sel.addEventListener('change', function () { t93.claimFilter = sel.value || 'all'; t993ApplyClaimFilter(); });
      var subTabs = byId('evSubTabs');
      var sumEl = panel.querySelector('.wb-summary');
      if (subTabs && subTabs.parentNode === panel) panel.insertBefore(tools, subTabs.nextSibling);
      else if (sumEl && sumEl.parentNode === panel) panel.insertBefore(tools, sumEl.nextSibling);
      else panel.insertBefore(tools, panel.firstChild);
    }
    var sel2 = byId('claimVerifyFilter');
    if (sel2) {
      while (sel2.firstChild) sel2.removeChild(sel2.firstChild);
      var labels = { all: '全部', supported: '已确认', weak: '证据较弱', needs_evidence: '需补证据', unsupported: '不支持', contradicted: '矛盾', not_checked: '未核验' };
      T993_VERIFY_ORDER.forEach(function (k) {
        var o = document.createElement('option');
        o.value = k;
        o.textContent = labels[k] + '（' + (counts[k] || 0) + '）';
        sel2.appendChild(o);
      });
      sel2.value = t93.claimFilter;
    }
    var reset2 = byId('claimFilterReset');
    if (reset2) t93SetHidden(reset2, t93.claimFilter === 'all');
    return tools;
  }
  function t993ApplyClaimFilter() {
    var panel = byId('evPanel');
    if (!panel) return;
    var subClaims = byId('evtab-claims');
    if (!subClaims || subClaims.getAttribute('aria-selected') !== 'true') {
      var oldT = byId('claimTools'); if (oldT) oldT.remove();
      var oldE = byId('claimEmptyState'); if (oldE) oldE.remove();
      return;
    }
    var rows = qsa('#evPanel .wb-claim[data-claim]');
    if (!rows.length) {
      var oldT2 = byId('claimTools'); if (oldT2) oldT2.remove();
      return;
    }
    t993UnifyVerifyDom(panel);
    t993EnsureClaimTools(panel, rows);
    var shown = 0;
    rows.forEach(function (row) {
      var ok = t93.claimFilter === 'all' || row.getAttribute('data-verify') === t93.claimFilter;
      t93SetHidden(row, !ok);
      if (ok) shown += 1;
    });
    var cnt = byId('claimFilterCount');
    if (cnt) t93SetText(cnt, '显示 ' + shown + ' / ' + rows.length + ' 条主张');
    var empty = byId('claimEmptyState');
    if (shown === 0) {
      if (!empty) {
        empty = document.createElement('div');
        empty.className = 'ev-empty';
        empty.id = 'claimEmptyState';
        var et = document.createElement('p'); et.className = 'ev-empty-title'; et.textContent = '没有匹配的主张';
        var eh = document.createElement('p'); eh.className = 'ev-empty-hint meta'; eh.textContent = '试试其他核验状态，或重置筛选。';
        var er = document.createElement('button'); er.type = 'button'; er.className = 'btn sm'; er.textContent = '重置筛选'; er.setAttribute('data-claim-reset', '');
        empty.appendChild(et); empty.appendChild(eh); empty.appendChild(er);
        var list = panel.querySelector('.wb-list');
        if (list && list.parentNode === panel) panel.insertBefore(empty, list.nextSibling); else panel.appendChild(empty);
      }
      t93SetHidden(empty, false);
    } else if (empty) t93SetHidden(empty, true);
  }
  function t93EnhanceEvidence() {
    if (t93.scanning) return;
    t93EnsureClaimMapScanned();
    var panel = byId('wbPanel');
    if (!panel) return;
    t93CollectClaimData();
    var evTab = byId('wbtab-evidence');
    if (!evTab || evTab.getAttribute('aria-selected') !== 'true') {
      var staleTools = byId('evTools');
      if (staleTools) staleTools.remove();
      var staleBar = byId('wbCrosslinkBack');
      if (staleBar) staleBar.remove();
      return;
    }
    var cards = qsa('#evPanel .ev-full[data-evidence-id], #wbPanel .detail-card .ev-full[data-evidence-id]');
    cards.forEach(function (card) {
      var data = t93EnsureCardData(card);
      t93EnhanceEvidenceCardActions(card, data);
    });
    qsa('#wbPanel [data-claim-detail]').forEach(t93EnhanceClaimDetailEl);
    var subEv = byId('evtab-evidences');
    var inEvidences = !!(subEv && subEv.getAttribute('aria-selected') === 'true');
    if (inEvidences) {
      var evPanel = byId('evPanel');
      var directCards = qsa('#evPanel > .ev-full[data-evidence-id]');
      var listEl = byId('evCardList');
      if (evPanel && directCards.length > 0) {
        if (!listEl) {
          listEl = document.createElement('div');
          listEl.className = 'ev-card-list';
          listEl.id = 'evCardList';
          listEl.setAttribute('aria-label', '证据卡列表');
          var summaryEl = evPanel.querySelector('.wb-summary');
          if (summaryEl && summaryEl.parentNode === evPanel) evPanel.insertBefore(listEl, summaryEl.nextSibling);
          else { t93EnsureEvidenceTools(evPanel); evPanel.appendChild(listEl); }
        }
        directCards.forEach(function (c) { listEl.appendChild(c); });
      }
      var allCards = listEl ? qsaIn(listEl, '.ev-full[data-evidence-id]') : qsa('#evPanel .ev-full[data-evidence-id]');
      if (allCards.length > 0) {
        t93EnsureEvidenceTools(evPanel);
        t93ApplyEvidenceFilter();
        t93RenderCrosslinkBack();
      } else {
        var tools = byId('evTools');
        if (tools) tools.remove();
        t93RenderCrosslinkBack();
      }
    } else {
      var t = byId('evTools');
      if (t) t.remove();
      var bar = byId('wbCrosslinkBack');
      if (bar) bar.remove();
      var emp = byId('evEmptyState');
      if (emp) emp.remove();
    }
  }
  function t93EnhancePanelNow() {
    if (t93.scanning) return;
    if (t93.pendingDefaultTab && t93Mode() !== 'closed') {
      if (t93MaybeDefaultTab(t93Mode(), false)) {
        t93.lastMode = t93Mode();
        t93.lastOpen = t93.lastMode !== 'closed';
        return;
      }
    }
    t93ReorderGateColumns();
    t93EnhanceGateClaims();
    t93EnhanceEmptyStates();
    t93EnhanceEvidence();
    var panelNow = byId('wbPanel');
    if (panelNow) t993UnifyVerifyDom(panelNow);
    t993ApplyClaimFilter();
  }
  function t93ScheduleEnhance() {
    if (t93.panelRaf) return;
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    t93.panelRaf = raf(function () {
      t93.panelRaf = 0;
      t93EnhancePanelNow();
    });
  }
  function t93ResetEvidenceState() {
    t93.evQuery = '';
    t93.evCategory = 'all';
    t93.evRelevance = 'all';
    t93.cardData = {};
    t93.claimData = {};
    t93.claimVerify = {};
    t93.claimFilter = 'all';
    t93.evToClaims = {};
    t93.claimScanSig = '';
    var ct = byId('claimTools'); if (ct) ct.remove();
    var ce = byId('claimEmptyState'); if (ce) ce.remove();
    Object.keys(t93.copyTimers || {}).forEach(function (k) { clearTimeout(t93.copyTimers[k]); });
    t93.copyTimers = {};
    t93ClearCrosslink(true);
  }
  function initT93OfflineHarness() {
    if (t93.initialized || window.__studyAgentT93OfflineHarness) return;
    t93.initialized = true;
    window.__studyAgentT93OfflineHarness = true;
    var app = byId('app');
    var wb = byId('workbench');
    if (!app || !wb) return;
    t93InitResizer();
    t93.pendingDefaultTab = true;
    t93.lastMode = t93Mode();
    t93.lastOpen = t93.lastMode !== 'closed';
    t93ApplyWidth();
    t93SyncOpenState();
    t96SidebarState.ready = false;
    t96SyncSidebarIsolation();
    var sidebarForT96 = byId('sidebar');
    if (sidebarForT96 && window.MutationObserver) {
      new MutationObserver(function () { t96SyncSidebarIsolation(); }).observe(sidebarForT96, { attributes: true, attributeFilter: ['class'] });
    }

    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-claim-reset]') : null;
      if (!t) return;
      e.preventDefault();
      e.stopPropagation();
      t93.claimFilter = 'all';
      t993ApplyClaimFilter();
      var f = byId('claimVerifyFilter');
      if (f) t93FocusEl(f);
    }, true);
    // T-96 A-05：在 app 收起侧栏/回焦之前同步解除 #center inert，避免关闭后焦点落到 body
    document.addEventListener('click', function (e) {
      var side = byId('sidebar');
      if (!side || !side.classList.contains('open')) return;
      var t = e.target && e.target.closest ? e.target.closest('#btnSideClose, #scrim, #btnMobileAgents') : null;
      if (t) t96ReleaseSidebarIsolation();
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var side = byId('sidebar');
      if (!side || !side.classList.contains('open')) return;
      var palette = byId('harnessPalette');
      var em = byId('exportModal');
      var nm = byId('newModal');
      if ((palette && !palette.hidden) || (em && !em.hidden) || (nm && !nm.hidden)) return;
      t96ReleaseSidebarIsolation();
    }, true);

    // T-96 A-14：页签方向键以当前焦点页签为基准（阻止共享 app.js 以选中页签之外的顺序错位）
    document.addEventListener('keydown', function (e) {
      var t = e.target;
      if (!t || !t.classList || !t.classList.contains('wb-tab')) return;
      var tabs = qsa('#wbTabs .wb-tab');
      var idx = tabs.indexOf(t);
      if (idx < 0 || tabs.length === 0) return;
      var next = -1;
      if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next < 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      var wanted = tabs[next];
      var wantedId = wanted ? wanted.getAttribute('data-wb-tab') : '';
      if (!wantedId) return;
      try { wanted.click(); } catch (err) { /* ignore */ }
      var focusedTab = byId('wbtab-' + wantedId);
      if (focusedTab) t93FocusEl(focusedTab);
    }, true);

    // 捕获阶段：记录 opener / 默认页签重置 / 打开入口意图 / 关闭快捷键 / 遮罩
    document.addEventListener('click', function (e) {
      if (t93.internalClick) return;
      var target = e.target && e.target.closest ? e.target : null;
      if (!target) return;
      var tabClick = target.closest('[data-wb-tab]');
      if (tabClick && !t93.autoSwitching && !t93.scanning) t93.pendingDefaultTab = false;
      var toggle = target.closest('#btnWbToggle');
      if (toggle) {
        var openNow = t93Mode() !== 'closed';
        if (!openNow) {
          t93SetOpener(toggle);
          t93.openIntent = 'toggle';
        } else {
          t93.openIntent = 'close';
        }
        return;
      }
      var entry = target.closest('[data-open-evidence],[data-goto-artifact],[data-jump-claim],[data-goto-finding],[data-goto-gate],[data-artifact],[data-replay],[data-harness-jump-evidence]');
      if (entry) {
        t93.pendingDefaultTab = false;
        if (t93Mode() === 'closed') {
          t93SetOpener(entry);
          t93.openIntent = 'entry';
        }
        return;
      }
      if (target.closest('#btnReset, #btnNew, [data-load-demo]')) {
        t93.pendingDefaultTab = true;
        t93.width = T93_WB_DEFAULT;
        t93ResetEvidenceState();
        if (typeof t92ClearRunRecord === 'function') t92ClearRunRecord();
        setTimeout(function () { t93ApplyWidth(); t93SyncOpenState(); t93ScheduleEnhance(); }, 0);
        return;
      }
      if (target.closest('#btnRun')) {
        var statusEl = byId('statusChip');
        var st = statusEl ? String(statusEl.textContent || '') : '';
        if (!/运行中|已暂停|可定稿|等你拍板|等待人工决定|等待人工/.test(st)) {
          t93.pendingDefaultTab = true;
          t93.width = T93_WB_DEFAULT;
          t93ResetEvidenceState();
          if (typeof t92ClearRunRecord === 'function') t92ClearRunRecord();
          setTimeout(function () { t93ApplyWidth(); t93ScheduleEnhance(); }, 0);
        }
      }
    }, true);
    document.addEventListener('click', function (e) {
      if (t93.internalClick) return;
      var jumpClaimEl = e.target && e.target.closest ? e.target.closest('[data-jump-claim]') : null;
      if (jumpClaimEl) {
        t93AfterJumpToClaim(jumpClaimEl.getAttribute('data-jump-claim'), jumpClaimEl);
        return;
      }
      var target = e.target && e.target.closest ? e.target.closest('[data-copy-citation],[data-harness-jump-evidence],[data-crosslink-back],[data-ev-reset]') : null;
      if (!target) return;
      if (target.hasAttribute('data-copy-citation')) {
        e.preventDefault();
        e.stopPropagation();
        t93CopyCitation(target.getAttribute('data-copy-citation'), target);
        return;
      }
      if (target.hasAttribute('data-ev-reset')) {
        e.preventDefault();
        e.stopPropagation();
        t93ResetEvidenceFilter();
        return;
      }
      if (target.hasAttribute('data-crosslink-back')) {
        e.preventDefault();
        e.stopPropagation();
        var origin = t93.crosslink && t93.crosslink.origin;
        t93BackToClaim(origin);
        return;
      }
      if (target.hasAttribute('data-harness-jump-evidence')) {
        e.preventDefault();
        e.stopPropagation();
        var ids = String(target.getAttribute('data-harness-jump-evidence') || '').split(',').filter(Boolean);
        var claimId = target.getAttribute('data-claim-id') || '';
        t93OpenEvidenceAt(ids, claimId ? { kind: 'claim', id: claimId, trigger: target } : null, target);
      }
    }, false);
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || t.id !== 'scrim') return;
      if (t93Mode() !== 'overlay') return;
      e.preventDefault();
      e.stopPropagation();
      var closeBtn = byId('btnWbClose');
      if (closeBtn) closeBtn.click();
    }, true);
    document.addEventListener('keydown', function (e) {
      var mode = t93Mode();
      if (e.key === 'Escape') {
        var palette = byId('harnessPalette');
        if (palette && !palette.hidden) return;
        var em = byId('exportModal');
        if (em && !em.hidden) return;
        var nm = byId('newModal');
        if (nm && !nm.hidden) return;
        var search = byId('evSearch');
        if (search && e.target === search && String(search.value || '').trim() !== '') {
          e.preventDefault();
          e.stopPropagation();
          search.value = '';
          t93.evQuery = '';
          t93ClearCrosslink(true);
          t93ApplyEvidenceFilter();
          t93FocusEl(search);
          return;
        }
        if (mode === 'overlay') {
          e.preventDefault();
          e.stopPropagation();
          var closeBtn = byId('btnWbClose');
          if (closeBtn) closeBtn.click();
          return;
        }
        return;
      }
      if (e.key === 'Tab' && (mode === 'overlay' || mode === 'drawer')) {
        var em2 = byId('exportModal');
        if ((em2 && !em2.hidden) || (byId('newModal') && !byId('newModal').hidden) || (byId('harnessPalette') && !byId('harnessPalette').hidden)) return;
        t93TrapTab(e);
        e.stopPropagation();
      }
    }, true);

    window.addEventListener('resize', function () {
      t93.lastMode = t93Mode();
      t93ApplyWidth();
      t93SyncOpenState();
      t93ScheduleEnhance();
    });

    if (window.MutationObserver) {
      new MutationObserver(function () { t93SyncOpenState(); }).observe(app, { attributes: true, attributeFilter: ['class', 'style'] });
      new MutationObserver(function () { t93SyncOpenState(); }).observe(wb, { attributes: true, attributeFilter: ['class'] });
      var resizer = byId('wbResizer');
      if (resizer) new MutationObserver(function () { t93ApplyWidth(); }).observe(resizer, { attributes: true, attributeFilter: ['aria-valuenow', 'aria-valuetext', 'aria-valuemax', 'tabindex', 'aria-hidden'] });
      var scrim = byId('scrim');
      if (scrim) {
        new MutationObserver(function () {
          var mode = t93Mode();
          var overlay = mode === 'overlay' || mode === 'drawer';
          if (overlay) {
            if (!scrim.classList.contains('show')) scrim.classList.add('show');
          } else if (!(byId('sidebar') && byId('sidebar').classList.contains('open')) && scrim.classList.contains('show')) {
            scrim.classList.remove('show');
          }
        }).observe(scrim, { attributes: true, attributeFilter: ['class'] });
      }
      var wbPanel = byId('wbPanel');
      if (wbPanel) new MutationObserver(function () { t93ScheduleEnhance(); }).observe(wbPanel, { childList: true, subtree: true });
      var wbTabs = byId('wbTabs');
      if (wbTabs) new MutationObserver(function () { t93ScheduleEnhance(); }).observe(wbTabs, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
      var streamInner = byId('streamInner');
      if (streamInner) new MutationObserver(function () { t93ScheduleEnhance(); }).observe(streamInner, { childList: true, subtree: true });
      var s = byId('stream');
      if (s) new MutationObserver(function () { t93ScheduleEnhance(); }).observe(s, { childList: true, subtree: false });
    }
    t93ScheduleEnhance();
  }

  /* ---------------- T-95 全状态文案收口（离线可见层） ----------------
     C-04：可见阶段/事件/状态枚举与英文技术词转中文；C-05/C-06：状态词统一，
     失败态不再残留「待运行 / 0 / 7 完成」；C-08：截断标题补 title 全文；
     加载态补 aria-busy；不修改 legacy app.js 与导出原文（#exportPreview 保持原样）。 */
  var T95_TEXT_MAP = [
    [/WORKSPACE READY/g, '离线可运行'],
    [/P1 将提供可选云端适配器路线；当前版本不接云、不调用模型，暂不能运行。/g, '云端增强版将提供真实检索与模型建议；当前离线版不接云、不调用模型。'],
    [/01 \/ CLAIM/g, '01 主张与证据'],
    [/02 \/ REVIEW/g, '02 审稿发现'],
    [/03 \/ DECISION/g, '03 你的决定'],
    [/已暂停 · 等待人工闸门/g, '等待人工 · 待处理阻断项'],
    [/等你拍板 · (\d+) 项/g, '等待人工 · $1 项待处理'],
    [/等你拍板/g, '等待人工'],
    [/等待人工闸门/g, '等待人工'],
    [/等待人工处理/g, '等待人工'],
    [/等待你处理/g, '等待人工：'],
    [/等待你决定/g, '等待人工'],
    [/个阻断项待你拍板/g, '项阻断待你拍板'],
    [/可定稿 · 阻断已解除/g, '可定稿'],
    [/已完成 · 档案已生成/g, '已完成'],
    [/按服务端 seq 追加/g, '按序号追加'],
    [/按 seq 从 1 连续追加/g, '按序号从 1 连续追加'],
    [/按 seq 追加/g, '按序号追加'],
    [/seq (\d+) · /g, '第 $1 条 · '],
    [/human:anonymous/g, '你（匿名会话）'],
    [/human:owner/g, '你（人工）'],
    [/\buntrusted\b/gi, '未信任'],
    [/\bneeds_evidence\b/g, '需补证据'],
    [/无依据/g, '需补证据'],
    [/\bcache_hit\b/g, '缓存命中'],
    [/\boverreach\b/g, '过度推断'],
    [/\bstep_started\b/g, '阶段开始'],
    [/\bstep_finished\b/g, '阶段完成'],
    [/\bstep_failed\b/g, '阶段失败'],
    [/\bgate_waiting\b/g, '等待人工决定'],
    [/\bgate_decided\b/g, '人工决定已记录'],
    [/\bfinding_created\b/g, '审稿发现'],
    [/\brun_finished\b/g, '运行结束'],
    [/\brun_started\b/g, '运行开始'],
    [/\btool_called\b/g, '工具调用'],
    [/\bartifact_created\b/g, '产物生成'],
    [/\bHUMAN_GATE\b/g, '人工闸门'],
    [/\bFINALIZE\b/g, '定稿与导出'],
    [/\bFRAME\b/g, '界定问题'],
    [/\bSCOUT\b/g, '证据侦察'],
    [/\bDESIGN\b/g, '研究设计'],
    [/\bANALYZE\b/g, '数据分析'],
    [/\bDRAFT\b/g, '证据链草稿'],
    [/\bREVIEW\b/g, '审稿'],
    [/\bpairwise_complete\b/g, '成对完整'],
    [/\bopen blocker\b/g, '待处理阻断项'],
    [/\bmajor\/minor\b/g, '重要/提示'],
    [/\bweak\b/g, '证据较弱']
  ];
  function t95Humanize(value) {
    var s = value === undefined || value === null ? '' : String(value);
    if (!s) return s;
    T95_TEXT_MAP.forEach(function (pair) { s = s.replace(pair[0], pair[1]); });
    return s;
  }
  var t95Scheduled = false;
  function t95Apply(root, scoped) {
    if (!root || !root.ownerDocument) return;
    var t95SkipSel = '#agentDetail,#collabPanel';
    var skipTags = { TEXTAREA: 1, INPUT: 1, SELECT: 1, OPTION: 1, SCRIPT: 1, STYLE: 1 };
    var statusEl = byId('statusChip');
    var statusText = statusEl ? String(statusEl.textContent || '') : '';
    var failed = /运行失败/.test(statusText);
    var running = /运行中|已暂停/.test(statusText);
    if (root.nodeType === 1 || root.nodeType === 11) {
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      var nodes = [];
      var cur;
      while ((cur = walker.nextNode())) nodes.push(cur);
      nodes.forEach(function (n) {
        var p = n.parentElement;
        if (!p || skipTags[p.tagName]) return;
        if (p.closest && p.closest(t95SkipSel)) return;
        if (p.closest && p.closest('#exportPreview')) return;
        var src = n.nodeValue;
        if (!src || !src.trim()) return;
        var nv = t95Humanize(src);
        if (failed && p.closest && p.closest('.stage') && nv.indexOf('待运行') >= 0) nv = nv.replace(/待运行/g, '未运行');
        if (nv !== src) n.nodeValue = nv;
      });
      var attrs = root.querySelectorAll ? root.querySelectorAll('[title],[aria-label],[aria-description],[aria-valuetext]') : [];
      Array.prototype.forEach.call(attrs, function (el) {
        if (el.closest && el.closest(t95SkipSel)) return;
        if (el.closest && el.closest('.agent-open')) return;
        if (el.closest && el.closest('#exportPreview')) return;
        ['title', 'aria-label', 'aria-description', 'aria-valuetext'].forEach(function (attr) {
          var v = el.getAttribute(attr);
          if (!v) return;
          var nv = t95Humanize(v);
          if (failed && el.classList && el.classList.contains('stage')) nv = nv.replace(/待运行/g, '未运行');
          if (nv !== v) el.setAttribute(attr, nv);
        });
      });
      t96OrdinalizeA11y(root);
    }
    var statusChipEl = byId('statusChip');
    if (statusChipEl) {
      var scTxt = String(statusChipEl.textContent || '').replace(/\s+/g, ' ').trim();
      if (scTxt === '运行失败') {
        var scSpan = statusChipEl.querySelector('span');
        if (scSpan) scSpan.textContent = '失败'; else statusChipEl.textContent = '失败';
      }
    }
    ['taskTitle', 'stageNow', 'progressText', 'statusChip', 'taskMeta'].forEach(function (id) {
      var el = byId(id);
      if (!el) return;
      var txt = String(el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt && el.getAttribute('title') !== txt) el.title = txt;
    });
    var gr = byId('gateRail');
    if (gr) {
      var grTxt = String(gr.textContent || '').replace(/\s+/g, ' ').trim();
      if (grTxt && gr.getAttribute('title') !== grTxt) gr.title = grTxt;
    }
    Array.prototype.forEach.call(document.querySelectorAll('.a-meta, .gate-claim-summary-text'), function (el) {
      var txt = String(el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt && el.getAttribute('title') !== txt) el.title = txt;
    });
    var pt = byId('progressText');
    if (pt) {
      pt.setAttribute('aria-busy', running ? 'true' : 'false');
      if (failed && String(pt.textContent || '').indexOf('0 / 7 完成') >= 0) pt.textContent = '0 / 7 完成 · 失败';
    }
    var stream = byId('stream');
    if (stream) stream.setAttribute('aria-busy', running ? 'true' : 'false');
  }
  function initT95StateCopy() {
    if (window.__studyAgentT95StateCopy) return;
    window.__studyAgentT95StateCopy = true;
    t95Apply(document.body, 1);
    if (!window.MutationObserver) return;
    function schedule() {
      if (t95Scheduled) return;
      t95Scheduled = true;
      setTimeout(function () {
        t95Scheduled = false;
        t95Apply(document.body, 1);
      }, 0);
    }
    new MutationObserver(schedule).observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['title', 'aria-label', 'aria-description', 'aria-valuetext']
    });
  }

  // ---------- T-99.4 W2-04 离线回放时间线与多目标键位（只读、仅内存） ----------
  var t994 = { open: false, events: [], idx: -1, busy: false };
  function t994RenderDetail(det) {
    clearNodeT92(det);
    var h = document.createElement('h4');
    h.className = 'wbr-tl-title';
    h.textContent = '真实事件时间线（' + t994.events.length + ' 条）';
    det.appendChild(h);
    if (!t994.events.length) {
      var p = document.createElement('p');
      p.className = 'lp wbr-tl-empty';
      p.textContent = '尚无运行事件（不生成占位事件）';
      det.appendChild(p);
      return;
    }
    var ol = document.createElement('ol');
    ol.id = 'wbReplayTimeline';
    ol.className = 'wbr-timeline';
    t994.events.forEach(function (x) {
      var li = document.createElement('li');
      li.className = 'wbr-tl-item';
      li.setAttribute('data-replay-seq', String(x.seq));
      li.textContent = x.text;
      ol.appendChild(li);
    });
    det.appendChild(ol);
  }
  function t994Inject() {
    var box = byId('wbReplayBox');
    if (!box || t994.busy) return;
    var btn = box.querySelector('[data-t994-replay-toggle]');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn sm';
      btn.setAttribute('data-t994-replay-toggle', '');
      btn.setAttribute('aria-expanded', t994.open ? 'true' : 'false');
      btn.textContent = t994.open ? '收起回放详情' : '查看回放详情';
      btn.addEventListener('click', t994Toggle);
      var actions = box.querySelector('.wbr-actions');
      (actions || box).appendChild(btn);
    }
    btn.setAttribute('aria-expanded', t994.open ? 'true' : 'false');
    btn.textContent = t994.open ? '收起回放详情' : '查看回放详情';
    var det = byId('wbReplayDetailOffline');
    if (!det) {
      det = document.createElement('div');
      det.id = 'wbReplayDetailOffline';
      det.className = 'wbr-detail';
      box.appendChild(det);
    }
    det.hidden = !t994.open;
    if (t994.open) t994RenderDetail(det);
  }
  function t994ReadEvents() {
    var tr = byId('wbtab-trace');
    if (!tr) return [];
    tr.click();
    var items = qsa('#wbPanel .trace-item');
    var evs = items.map(function (li, i) {
      var sq = li.querySelector('.trace-seq');
      var seq = (sq && sq.textContent ? sq.textContent : '').replace(/^#/, '') || String(i + 1);
      var ty = li.querySelector('.trace-type');
      var dt = li.querySelector('.trace-detail');
      return { seq: seq, text: '第 ' + seq + ' 条 · ' + (ty ? ty.textContent : '事件') + ' · ' + (dt ? dt.textContent : '').trim().slice(0, 120) };
    });
    var ar = byId('wbtab-artifacts');
    if (ar) ar.click();
    return evs;
  }
  function t994Toggle() {
    if (!t994.open) {
      t994.busy = true;
      try { t994.events = t994ReadEvents(); } finally { t994.busy = false; }
      t994.open = true;
      setTimeout(t994Inject, 0);
    } else {
      t994.open = false;
      t994Inject();
    }
  }
  function t994Boot() {
    if (window.__studyAgentT994) return;
    window.__studyAgentT994 = true;
    var panel = byId('wbPanel');
    if (panel && window.MutationObserver) {
      new MutationObserver(function () { if (t994.busy) return; var b = byId('wbReplayBox'); if (b && !b.querySelector('[data-t994-replay-toggle]')) t994Inject(); }).observe(panel, { childList: true, subtree: true });
    }
    window.addEventListener('keydown', function (ev) {
      var k = ev.key;
      if ((k !== '[' && k !== ']') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var t = ev.target, tg = t && t.tagName;
      if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || (t && t.isContentEditable)) return;
      if (!t994.open || t92TabCount('trace') <= 0) return;
      var ks = ['trace', 'evidence', 'claims'];
      var i = t994.idx;
      if (!(i >= -1 && i < ks.length)) i = k === ']' ? -1 : 0;
      i = (i + (k === ']' ? 1 : -1) + ks.length) % ks.length;
      t994.idx = i;
      var kind = ks[i];
      ev.preventDefault();
      ev.stopPropagation();
      t92OfflineLocate(kind);
      setTimeout(function () {
        var target = kind === 'trace' ? qsa('#wbPanel .trace-item')[0] : (kind === 'evidence' ? qsa('#wbPanel [data-evidence-id]')[0] : (qsa('#wbPanel .wb-claim[aria-pressed="true"]')[0] || qsa('#wbPanel .wb-claim')[0]));
        if (target) {
          target.classList.add('is-crosslink-target');
          if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
          try { target.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
          try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
        }
      }, 90);
      t93Announce('第 ' + (i + 1) + ' / ' + ks.length + ' 个回放目标 · ' + ({ trace: '运行轨迹', evidence: '证据卡', claims: '主张' }[kind]));
    }, true);
  }

  /* ---------------- T-103 离线演示渐进披露（仅 Harness 层 DOM 后处理） ----------------
     入口：主 CTA「开始内置演示」+ 次级入口「查看示例与验证边界」，其余示例/机制/边界/快速画像折叠；
     运行：按阶段逐步展开，当前阶段/闸门/定稿卡展开，已完成阶段折叠为单行摘要（可用户展开）；
     分组入场动画 140ms（≤160ms），prefers-reduced-motion 关闭；不改共享 app.js / 数据 / 功能。 */
  function initT103Progressive() {
    if (window.__studyAgentT103) return;
    window.__studyAgentT103 = true;
    var userOpen = {};
    var lastGroupKey = '';
    var STAGE_META = {
      plan: { n: '01', title: '界定问题', desc: '研究简报已生成' },
      evidence: { n: '02', title: '证据侦察', desc: '证据卡已就绪' },
      analysis: { n: '04', title: '数据分析', desc: '描述统计与分析产物已生成' },
      draft: { n: '05', title: '证据链草稿', desc: '主张已挂接证据' },
      review: { n: '06', title: '审稿', desc: '审稿发现已生成' },
      gate: { n: '06', title: '人工闸门', desc: '等待你拍板' },
      finalize: { n: '07', title: '定稿与导出', desc: '研究档案与导出清单' }
    };

    function directChildByClass(el, cls) {
      if (!el) return null;
      for (var i = 0; i < el.children.length; i += 1) {
        if (el.children[i].classList && el.children[i].classList.contains(cls)) return el.children[i];
      }
      return null;
    }

    function ensureWelcome() {
      var card = byId('welcomeCard');
      if (!card) return;
      var entries = byId('welcomeEntries') || card.querySelector('.welcome-entries');
      var demo = byId('btnLoadDemo');
      if (!entries || !demo) return;
      if (demo.getAttribute('data-t103-primary') !== '1') {
        demo.setAttribute('data-t103-primary', '1');
        demo.classList.add('welcome-entry-primary');
        var dl = demo.querySelector('.we-label');
        if (dl) dl.textContent = '开始内置演示';
        var dh = demo.querySelector('.we-hint');
        if (dh) dh.textContent = '运行 UCI 数学成绩 7 阶段证据链 · 离线 · 0 模型调用';
        demo.setAttribute('aria-label', '开始内置演示：运行内置 UCI 数学成绩影响因素 7 阶段演示');
      }
      var quick = byId('btnQuickProfile');
      var details = byId('welcomeDetails');
      if (!details) {
        details = document.createElement('div');
        details.id = 'welcomeDetails';
        details.className = 'welcome-details';
        details.hidden = true;
        var ex = byId('welcomeExample');
        if (ex) details.appendChild(ex);
        var mh = byId('welcomeMechHeading');
        if (mh) details.appendChild(mh);
        var mechs = card.querySelector('.welcome-mechs');
        if (mechs) details.appendChild(mechs);
        var bd = byId('welcomeBoundary');
        if (bd) details.appendChild(bd);
        card.appendChild(details);
      }
      if (quick) {
        var other = details.querySelector('.welcome-other');
        if (!other) {
          other = document.createElement('div');
          other.className = 'welcome-other';
          var lab = document.createElement('p');
          lab.className = 'welcome-other-label';
          lab.textContent = '其他本地能力';
          other.appendChild(lab);
          details.appendChild(other);
        }
        if (quick.parentNode !== other) {
          quick.classList.remove('welcome-entry-btn');
          quick.classList.add('entry-quick-link');
          other.appendChild(quick);
        }
      }
      var sec = byId('btnWelcomeDetails');
      if (!sec) {
        sec = document.createElement('button');
        sec.type = 'button';
        sec.id = 'btnWelcomeDetails';
        sec.className = 'welcome-entry-btn welcome-entry-secondary';
        sec.setAttribute('aria-controls', 'welcomeDetails');
        sec.innerHTML = '<span class="we-label">查看示例与验证边界</span><span class="we-hint">示例 · 机制 · 边界 · 快速画像</span>';
        entries.appendChild(sec);
      }
      if (demo.parentNode === entries && entries.firstChild !== demo) entries.insertBefore(demo, entries.firstChild);
      if (sec.parentNode !== entries) entries.appendChild(sec);
      else if (demo.parentNode === entries && demo.nextSibling !== sec) entries.insertBefore(sec, demo.nextSibling);
      if (sec.getAttribute('data-t103-bound') !== '1') {
        sec.setAttribute('data-t103-bound', '1');
        sec.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          var d = byId('welcomeDetails');
          if (!d) return;
          var opening = d.hidden;
          d.hidden = !opening;
          sec.setAttribute('aria-expanded', opening ? 'true' : 'false');
          if (opening) {
            d.classList.remove('t103-enter');
            void d.offsetWidth;
            d.classList.add('t103-enter');
          } else {
            d.classList.remove('t103-enter');
          }
        });
      }
      sec.setAttribute('aria-expanded', details.hidden ? 'false' : 'true');
    }

    function directCards() {
      var inner = byId('streamInner');
      if (!inner) return [];
      var out = [];
      for (var i = 0; i < inner.children.length; i += 1) {
        var el = inner.children[i];
        if (el.nodeType === 1 && el.classList && el.classList.contains('msg')) out.push(el);
      }
      return out;
    }

    function keyOf(el) {
      if (!el) return '';
      if (el.id === 'planCard') return 'plan';
      if (el.id === 'reviewCard') return 'review';
      if (el.id === 'gateCard') return 'gate';
      if (el.id === 'finalizeCard') return 'finalize';
      var c = el.getAttribute('data-card') || '';
      if (c === 'evidence' || c === 'analysis' || c === 'draft' || c === 'plan' || c === 'review' || c === 'gate' || c === 'finalize') return c;
      return '';
    }

    function metaFor(el, key) {
      var m = STAGE_META[key] || { n: '', title: '阶段', desc: '' };
      var desc = m.desc;
      if (key === 'evidence') {
        var n = el.querySelectorAll('.ev-mini').length;
        if (n) desc = n + ' 张证据卡已就绪';
      } else if (key === 'draft') {
        var c = el.querySelectorAll('.claims .claim').length;
        if (c) desc = c + ' 条主张已挂接证据';
      } else if (key === 'review') {
        var r = el.querySelectorAll('.review-row').length;
        if (r) desc = r + ' 条审稿发现';
      } else if (key === 'gate') {
        var open = el.querySelectorAll('[data-decision-status="open"][data-decision-severity="blocker"]').length;
        desc = open > 0 ? ('待处理 ' + open + ' 项阻断') : '人工决定已记录';
      } else if (key === 'finalize') {
        var st = statusText();
        desc = /已完成/.test(st) ? '已完成 · 研究档案可导出' : '待导出 · 研究档案已生成';
      }
      return { n: m.n, title: m.title, desc: desc };
    }

    function statusText() {
      var el = byId('statusChip');
      return el ? String(el.textContent || '').trim() : '';
    }

    function ensureSummary(el, key) {
      var main = directChildByClass(el, 'msg-main');
      if (!main) return null;
      var summary = directChildByClass(main, 't103-summary');
      if (!summary) {
        summary = document.createElement('button');
        summary.type = 'button';
        summary.className = 't103-summary';
        summary.setAttribute('data-t103-summary', key);
        summary.setAttribute('aria-expanded', 'false');
        main.insertBefore(summary, main.firstChild);
      }
      summary.setAttribute('data-t103-summary', key);
      var meta = metaFor(el, key);
      var sig = key + '|' + meta.n + '|' + meta.title + '|' + meta.desc;
      if (summary.getAttribute('data-t103-sig') !== sig) {
        summary.setAttribute('data-t103-sig', sig);
        summary.textContent = '';
        var idx = document.createElement('span');
        idx.className = 't103-summary-idx';
        idx.textContent = meta.n;
        var title = document.createElement('span');
        title.className = 't103-summary-title';
        title.textContent = meta.title;
        var desc = document.createElement('span');
        desc.className = 't103-summary-desc';
        desc.textContent = meta.desc;
        var toggle = document.createElement('span');
        toggle.className = 't103-summary-toggle';
        toggle.textContent = '展开';
        summary.appendChild(idx);
        summary.appendChild(title);
        summary.appendChild(desc);
        summary.appendChild(toggle);
      }
      return summary;
    }

    function applyStream() {
      ensureWelcome();
      var inner = byId('streamInner');
      if (!inner) return;
      var cards = directCards();
      if (byId('welcomeCard')) {
        userOpen = {};
        lastGroupKey = '';
        return;
      }
      var managed = [];
      var gateEl = null;
      var finalEl = null;
      var runEl = null;
      for (var i = 0; i < cards.length; i += 1) {
        if (cards[i].getAttribute('data-card') === 'running') runEl = cards[i];
        var k = keyOf(cards[i]);
        if (k && k !== 'running') {
          managed.push({ el: cards[i], key: k });
          if (k === 'gate') gateEl = cards[i];
          if (k === 'finalize') finalEl = cards[i];
        }
      }
      if (!managed.length) return;
      var activeKeys = [];
      if (finalEl) activeKeys = ['finalize'];
      else if (gateEl) activeKeys = ['review', 'gate'];
      else if (runEl) activeKeys = ['running'];
      else activeKeys = [managed[managed.length - 1].key];
      var active = activeKeys[0];
      var stageNum = '';
      var sn = document.querySelector('#stageNow .sn-text');
      if (sn && sn.textContent) {
        var mm = String(sn.textContent).match(/阶段\s*(\d+)\s*\/\s*7/);
        if (mm) stageNum = mm[1];
      }
      var groupKey = activeKeys.join('+') + '|' + stageNum + (runEl && active === 'running' ? '|' + (runEl.getAttribute('data-stage') || '') : '');
      if (groupKey !== lastGroupKey) {
        lastGroupKey = groupKey;
        var targets = [];
        if (active === 'running' && runEl) targets.push(runEl);
        else if (active === 'gate') {
          var reviewEl = null;
          for (var ri = 0; ri < managed.length; ri += 1) if (managed[ri].key === 'review') reviewEl = managed[ri].el;
          if (reviewEl) targets.push(reviewEl);
          if (gateEl) targets.push(gateEl);
        } else if (active === 'finalize' && finalEl) targets.push(finalEl);
        targets.forEach(function (el) {
          el.classList.remove('t103-enter');
          void el.offsetWidth;
          el.classList.add('t103-enter');
          setTimeout(function () { el.classList.remove('t103-enter'); }, 200);
        });
      }
      for (var x = 0; x < managed.length; x += 1) {
        var item = managed[x];
        var el = item.el;
        var key = item.key;
        var summary = ensureSummary(el, key);
        if (!summary) continue;
        var isActive = activeKeys.indexOf(key) >= 0;
        var isOpen = Boolean(userOpen[key]);
        var showDetail = isActive || isOpen;
        if (isActive) el.classList.remove('t103-user-open');
        el.classList.toggle('t103-collapsed', !showDetail);
        el.classList.toggle('t103-user-open', !isActive && isOpen);
        summary.setAttribute('aria-expanded', String(showDetail));
        var meta = metaFor(el, key);
        var toggle = summary.querySelector('.t103-summary-toggle');
        if (toggle) toggle.textContent = showDetail ? '收起' : '展开';
        summary.setAttribute('aria-label', showDetail ? ('收起 ' + meta.n + ' ' + meta.title + ' 详情') : ('展开查看：' + meta.n + ' ' + meta.title + ' · ' + meta.desc));
      }
    }

    document.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-t103-summary]') : null;
      if (!b) return;
      var card = b.closest ? b.closest('.msg') : null;
      var key = keyOf(card);
      if (!key) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (userOpen[key]) delete userOpen[key];
      else userOpen[key] = true;
      applyStream();
    }, true);

    var innerEl = byId('streamInner');
    if (innerEl && window.MutationObserver) {
      new MutationObserver(function () { applyStream(); }).observe(innerEl, { childList: true });
    }
    applyStream();
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    raf(function () { applyStream(); });
  }

  /* ---------------- T-103B Agent 详情 + Leader–Partner 协作面板（只读运行 DOM） ----------------
     侧栏 6 个 Agent 行包裹为真实按钮（roving tabindex / Enter / Space），点击打开详情；
     协作面板按方案 B 独立弹窗：Leader 摘要 + 5 Partner 接力 + 人工闸门回流 + 真实时间线；
     全部数据来自当前运行 DOM/工作台缓存，标注「由运行记录映射」，不编造消息/任务/进度/时间戳；
     一次只开一个弹层、Esc/焦点陷阱/返回触发控件、320 抽屉/1024 覆盖/1440 停靠；不写 storage、无外链。 */
  var t103bEscHook = null;
  window.addEventListener('keydown', function (e) {
    if (!t103bEscHook) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); t103bEscHook(); return; }
    if (e.key === '?' || ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey))) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  function initT103AgentCollab() {
    if (window.__studyAgentT103B) return;
    window.__studyAgentT103B = true;
    var ROLES = ['conductor', 'scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer'];
    var STAGE_NAME = ['界定问题', '证据侦察', '研究设计', '数据分析', '证据链草稿', '审稿', '定稿与导出'];
    var SEV_ZH = { blocker: '阻断', major: '重要', minor: '提示' };
    var ART_LABEL = { brief: '研究简报', evidence: '证据集', protocol: '研究设计', analysis: '数据画像/分析结果', draft: '主张台账/草稿', review: '审稿意见', dossier: '研究档案' };
    var META = {
      conductor: { zh: '协调编排', en: 'Conductor', mono: '编', stages: [1, 7], products: ['brief', 'dossier'], duties: '阶段 01 拆解研究问题、范围与不回答；编排 7 阶段顺序与交接；阶段 07 汇总研究档案并触发导出', boundary: '不替代人工闸门拍板；不写证据卡/主张/草稿；不改写审稿发现' },
      scout: { zh: '证据侦察', en: 'Scout', mono: '侦', stages: [2], products: ['evidence'], duties: '阶段 02 装配证据卡，逐张标注来源、类别、相关性与局限', boundary: '不写主张；不判定已确认；非真实公开来源不得支撑已确认（证据门控）' },
      methodologist: { zh: '研究设计', en: 'Methodologist', mono: '设', stages: [3], products: ['protocol'], duties: '阶段 03 产出研究设计：设计类型、目标变量、候选变量、分析计划、缺失策略、局限', boundary: '不运行统计；不改写证据卡/主张；不编造变量' },
      analyst: { zh: '数据分析', en: 'Analyst', mono: '析', stages: [4], products: ['analysis'], duties: '阶段 04 解析数据集并运行确定性统计：数据画像、n 与缺失、Pearson 相关、分组均值；相关只作关联描述', boundary: '不做因果推断；不写主张/草稿；不改写设计' },
      synthesizer: { zh: '证据链草稿', en: 'Synthesizer', mono: '稿', stages: [5], products: ['draft'], duties: '阶段 05 产出主张台账与草稿（draft 唯一写者）；人工闸门后按决定修订并生成新版本（旧版保留）', boundary: '不给无依据主张标已确认；不自行通过审稿；不跳过人工闸门' },
      reviewer: { zh: '审稿', en: 'Reviewer', mono: '审', stages: [6], products: ['review'], duties: '阶段 06 校验主张与证据/数字引用，输出审稿发现；有阻断时阻塞人工闸门；决定后复核并更新状态', boundary: '不修改原始产物/主张/草稿；待处理阻断未清不得定稿；人工覆盖只记已写理由覆盖（人工覆盖，不算系统通过）' }
    };
    var CHAIN = ['scout', 'methodologist', 'analyst', 'synthesizer', 'reviewer'];
    var PREV = { scout: 'conductor', methodologist: 'scout', analyst: 'methodologist', synthesizer: 'analyst', reviewer: 'synthesizer' };
    var NEXT = { scout: 'methodologist', methodologist: 'analyst', analyst: 'synthesizer', synthesizer: 'reviewer' };
    var EDGE_PFX = ['art-mission-brief-v', 'art-evidence-set-v', 'art-protocol-v', 'art-analysis-v', 'art-draft-v'];
    var EDGE_SRC = ['conductor', 'scout', 'methodologist', 'analyst', 'synthesizer'];
    var MK_COLORS = { done: '#0B5E58', pending: '#A1A1AA', wait: '#92400E', active: '#18181B' };
    var MK_DEFS = '<defs>' + Object.keys(MK_COLORS).map(function (k) { return '<marker id="t103bMk-' + k + '" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L10,5 L0,10 z" fill="' + MK_COLORS[k] + '"/></marker>'; }).join('') + '</defs>';
    var CLOSE_SVG = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
    var e = escOffT92;
    var state = { activeRole: ROLES[0], openRole: null, panel: null, returnToCollab: false, opener: null, collabOpener: null, listRole: null, keyOpenAt: 0, wrapping: false };
    var cache = { artifacts: null, evCards: null, claims: null, trace: null };

    function txt(el) { return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
    function statText() { var el = byId('statusChip'); return el ? txt(el).replace(/等你拍板/g, '等待人工') : ''; }
    function announce(s) { if (typeof t93Announce === 'function') t93Announce(s); }
    function verNum(id) { var m = /-v(\d+)$/.exec(String(id || '')); return m ? Number(m[1]) : 0; }
    function verSort(a, b) { return verNum(a) - verNum(b); }
    function latestId(key, m) { var ids = (m.arts[key] || []).slice().sort(verSort); return ids.length ? ids[ids.length - 1] : ''; }
    function stageText(n, m) { var s = m.stages[n - 1]; return '阶段 0' + n + ' ' + (s && s.name ? s.name : STAGE_NAME[n - 1] || ''); }
    function stageByNum(n, m) { return m.stages[n - 1] || { n: n, name: STAGE_NAME[n - 1] || '', state: '待运行', done: false, current: false }; }

    function othersOpen() {
      var sels = ['#harnessPalette', '#harnessHelp', '#exportModal', '#newModal', '.modal-backdrop'];
      for (var i = 0; i < sels.length; i += 1) {
        var els = qsa(sels[i]);
        for (var j = 0; j < els.length; j += 1) {
          var el = els[j];
          if (!el || el.hidden) continue;
          var st = window.getComputedStyle(el);
          if (st.display === 'none' || st.visibility === 'hidden') continue;
          var r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) return true;
        }
      }
      return false;
    }

    function readStages(status) {
      var out = [];
      qsa('#stages .stage').forEach(function (el, i) {
        var n = Number(el.getAttribute('data-stage')) || (i + 1);
        var nameEl = el.querySelector('.stage-name');
        var name = nameEl ? txt(nameEl) : (STAGE_NAME[i] || '');
        var cls = String(el.className || '');
        var st;
        if (/\bdone\b/.test(cls)) st = '已完成';
        else if (/\bactive\b/.test(cls)) st = '运行中';
        else if (/\bwaiting\b/.test(cls)) st = '等待人工';
        else if (/\bready\b/.test(cls)) st = '待导出';
        else st = /失败/.test(status) ? '未运行' : (/已完成/.test(status) ? '已完成' : '待运行');
        out.push({ n: n, name: name || STAGE_NAME[i] || '', state: st, done: st === '已完成' || st === '待导出', current: el.getAttribute('aria-current') === 'step' || /\b(active|waiting|ready)\b/.test(cls) });
      });
      return out;
    }

    function readAgents() {
      var out = {};
      qsa('#agentList .agent-row').forEach(function (li) {
        var role = li.getAttribute('data-role');
        if (!role || !META[role]) return;
        var meta = META[role];
        var zh = meta.zh;
        var en = meta.en;
        var nameEl = li.querySelector('.agent-name');
        if (nameEl) {
          var em = nameEl.querySelector('em');
          if (em && txt(em)) en = txt(em);
          zh = txt(nameEl).replace(en, '').trim() || zh;
        }
        var actEl = li.querySelector('.agent-action span:last-child') || li.querySelector('.agent-action');
        out[role] = { role: role, dataStatus: li.getAttribute('data-status') || '', action: actEl ? txt(actEl) : '', zh: zh, en: en };
      });
      return out;
    }

    function readTabs() {
      var out = { artifacts: '', evidence: '', gate: '', trace: '' };
      ['artifacts', 'evidence', 'gate', 'trace'].forEach(function (k) {
        var cnt = document.querySelector('#wbTabs [data-wb-tab="' + k + '"] .cnt');
        out[k] = cnt ? txt(cnt) : '';
      });
      return out;
    }

    function readFindings() {
      var out = [];
      var seen = {};
      qsa('#stream .finding[data-finding]').forEach(function (el) {
        var id = el.getAttribute('data-finding');
        if (!id || seen[id]) return;
        seen[id] = 1;
        var sev = el.getAttribute('data-severity') || '';
        var st = el.getAttribute('data-status') || '';
        var titleEl = el.querySelector('.f-title');
        var stEl = el.querySelector('.f-status');
        out.push({ id: id, severity: sev, status: st, cat: (titleEl ? txt(titleEl) : '').replace(/无依据/g, '需补证据'), statusLabel: stEl ? txt(stEl) : (st === 'open' ? '待处理' : (st === 'resolved' ? '已解除' : (st === 'overridden' ? '已写理由覆盖' : st))) });
      });
      return out;
    }

    function readDecisions() {
      var out = [];
      qsa('#gateCard .gate-decision-item').forEach(function (el) {
        var rec = el.querySelector('.gd-record');
        if (!rec) return;
        out.push({ id: el.getAttribute('data-decision-for') || '', severity: el.getAttribute('data-decision-severity') || '', status: el.getAttribute('data-decision-status') || '', text: txt(rec) });
      });
      return out;
    }

    function collectArts() {
      var arts = { brief: [], evidence: [], protocol: [], analysis: [], draft: [], review: [], dossier: [] };
      (cache.artifacts || []).forEach(function (r) {
        var key = r.key;
        if (!arts[key]) return;
        (r.ids || []).forEach(function (id) { if (arts[key].indexOf(id) < 0) arts[key].push(id); });
      });
      var stream = byId('stream');
      var text = stream ? stream.textContent || '' : '';
      var pats = {
        brief: /art-mission-brief-v\d+/g,
        evidence: /art-evidence-set-v\d+/g,
        protocol: /art-protocol-v\d+/g,
        analysis: /art-dataset-profile-v\d+|art-analysis-v\d+/g,
        draft: /art-claim-ledger-v\d+|art-draft-v\d+/g,
        review: /art-review-v\d+/g,
        dossier: /art-dossier-v\d+/g
      };
      Object.keys(pats).forEach(function (key) {
        var re = pats[key];
        var mm;
        re.lastIndex = 0;
        while ((mm = re.exec(text))) {
          if (arts[key].indexOf(mm[0]) < 0) arts[key].push(mm[0]);
        }
      });
      Object.keys(arts).forEach(function (k) { arts[k].sort(verSort); });
      return arts;
    }

    function readEvCards() {
      if ((cache.evCards || []).length) return cache.evCards.slice();
      var out = [];
      qsa('#stream [data-card="evidence"] .ev-mini').forEach(function (el) {
        var tag = el.querySelector('.tag');
        var h = el.querySelector('h3');
        out.push({ id: '', title: h ? txt(h) : '', cat: tag ? txt(tag) : '' });
      });
      return out;
    }

    function readClaims() {
      var out = [];
      var seen = {};
      var els = qsa('#stream [data-card="draft"] .claim[data-claim]');
      if (!els.length) els = qsa('#stream [data-claim]');
      els.forEach(function (el) {
        var id = el.getAttribute('data-claim') || '';
        if (seen[id]) return;
        seen[id] = 1;
        var t = el.querySelector('.claim-text');
        var f = el.querySelector('.claim-flag');
        out.push({ id: id, text: t ? txt(t) : '', status: f ? txt(f) : '' });
      });
      if (!out.length && (cache.claims || []).length) return cache.claims.slice();
      return out;
    }

    function roleStatus(role, m) {
      var ag = m.agents[role] || {};
      var rs = META[role].stages;
      var stages = rs.map(function (n) { return stageByNum(n, m); });
      var allDone = stages.length > 0 && stages.every(function (s) { return s.done; });
      var anyActive = stages.some(function (s) { return s.state === '运行中'; });
      var raw = m.status;
      if (/失败/.test(raw)) {
        if (role === 'conductor' || anyActive || ag.dataStatus === 'running') return '运行失败';
        if (allDone) return '已完成';
        var failedRole = '';
        for (var fi = 0; fi < CHAIN.length; fi += 1) {
          var fr = CHAIN[fi];
          if (!META[fr].stages.every(function (n) { return stageByNum(n, m).done; })) { failedRole = fr; break; }
        }
        return role === failedRole ? '运行失败' : '待命';
      }
      if (/等待人工/.test(raw)) {
        if (role === 'reviewer' || role === 'conductor') return '等待人工';
        return allDone ? '已完成' : '待命';
      }
      if (anyActive || ag.dataStatus === 'running') return '运行中';
      if (/已暂停/.test(raw)) return (ag.action && ag.action.indexOf('已暂停') >= 0) ? '已暂停' : '待命';
      if (/待导出|可定稿/.test(raw)) return role === 'conductor' ? '待定稿' : (allDone ? '已完成' : '待命');
      if (/已完成/.test(raw)) return (allDone || ag.dataStatus === 'done') ? '已完成' : '待命';
      return '待命';
    }

    function roleTask(role, m) {
      var st = roleStatus(role, m);
      var ag = m.agents[role] || {};
      var meta = META[role];
      var inner = stageText(meta.stages[0], m);
      if (st === '待命') {
        if (/待运行/.test(m.status)) return '尚未开始运行。轮到本角色时自动开始。';
        var prevN = meta.stages[0] - 1;
        return '尚未轮到：将在 ' + inner + ' 开始；触发：' + (prevN > 0 ? ('阶段 0' + prevN + ' ' + (stageByNum(prevN, m).name || '')) : '运行开始') + '完成后接收真实产物。';
      }
      if (st === '运行中') return ag.action || ('运行中 · ' + inner);
      if (st === '已暂停') return ag.action && ag.action !== '待命' ? ag.action : '已暂停 · 等待继续';
      if (st === '等待人工') {
        if (role === 'reviewer') return m.openBlockers > 0 ? ('等待人工 · ' + m.openBlockers + ' 项待处理') : '等待人工 · 等待闸门确认';
        return m.openBlockers > 0 ? ('等待人工闸门 · 等待你处理 ' + m.openBlockers + ' 项阻断') : '等待人工闸门 · 等待确认';
      }
      if (st === '待定稿') return '人工闸门已完成 · 等待定稿与导出';
      if (st === '已完成') return role === 'conductor' ? '已完成 · 阶段 07 定稿与导出' : ('已完成 · ' + inner);
      if (st === '运行失败') return '运行失败 · 等待重新运行';
      return ag.action || '待命';
    }

    function readModel() {
      var status = statText();
      var stageNowEl = byId('stageNow');
      var stageNow = stageNowEl ? txt(stageNowEl) : '';
      var progressEl = byId('progressText');
      var progress = progressEl ? txt(progressEl) : '';
      var stages = readStages(status);
      var agents = readAgents();
      var tabs = readTabs();
      var findings = readFindings();
      var decisions = readDecisions();
      var arts = collectArts();
      var evCards = readEvCards();
      var claims = readClaims();
      var draftLead = document.querySelector('#stream [data-card="draft"] .card-lead');
      var draftLeadTxt = draftLead ? txt(draftLead) : '';
      var dm = draftLeadTxt.match(/当前\s*(\d+)\s*条主张/);
      var claimCount = claims.length || (dm ? Number(dm[1]) : 0) || (parseInt(tabs.evidence, 10) || 0 && arts.draft.length ? (parseInt(tabs.evidence, 10) || 0) : 0);
      var dv = draftLeadTxt.match(/第\s*(\d+)\s*版/);
      var draftVer = dv ? dv[1] : '';
      var evLead = document.querySelector('#stream [data-card="evidence"] .card-lead');
      var em = evLead ? txt(evLead).match(/检索到\s*(\d+)\s*张证据卡/) : null;
      var evidenceCount = evCards.length || (em ? Number(em[1]) : 0);
      var traceCount = parseInt(tabs.trace, 10) || 0;
      var gateCount = parseInt(tabs.gate, 10) || 0;
      var openFind = findings.filter(function (f) { return f.severity === 'blocker' && f.status === 'open'; }).length;
      var openBlockers = findings.length ? openFind : gateCount;
      var alertEl = document.querySelector('#alertSlot .alert-text') || document.querySelector('#alertSlot .gfb-text');
      var alertText = alertEl ? txt(alertEl) : '';
      var finLead = document.querySelector('#finalizeCard .card-lead');
      var artsText = /^\d+\/\d+$/.test(tabs.artifacts) ? tabs.artifacts : (/待运行/.test(status) ? '0/7' : (tabs.artifacts || '—'));
      return { status: status, stageNow: stageNow, progress: progress, stages: stages, agents: agents, tabs: tabs, findings: findings, decisions: decisions, arts: arts, evCards: evCards, evidenceCount: evidenceCount, claims: claims, claimCount: claimCount, draftVer: draftVer, traceCount: traceCount, openBlockers: openBlockers, alertText: alertText, finalizeLead: finLead ? txt(finLead) : '', artText: artsText };
    }

    function roleArts(role, m) {
      var out = [];
      META[role].products.forEach(function (key) {
        (m.arts[key] || []).forEach(function (id) { out.push({ id: id, key: key, label: ART_LABEL[key] || key }); });
      });
      out.sort(function (a, b) { return verNum(a.id) - verNum(b.id); });
      return out;
    }

    function eventRole(ev) {
      var a = String(ev.actor || '');
      for (var i = 0; i < ROLES.length; i += 1) if (a.indexOf(ROLES[i]) >= 0) return ROLES[i];
      var map = { frame: 'conductor', scout: 'scout', design: 'methodologist', analyze: 'analyst', draft: 'synthesizer', review: 'reviewer', finalize: 'conductor', human_gate: 'gate' };
      if (ev.step && map[ev.step]) return map[ev.step];
      if (/人工决定|等待人工/.test(ev.type || '')) return 'gate';
      if (/运行开始|运行结束|阶段/.test(ev.type || '')) return 'conductor';
      return '';
    }

    function zhTrace(s) {
      return String(s == null ? '' : s)
        .replace(/\brun_started\b/g, '运行开始')
        .replace(/\brun_finished\b/g, '运行结束')
        .replace(/\bstep_started\b/g, '阶段开始')
        .replace(/\bstep_finished\b/g, '阶段完成')
        .replace(/\bstep_failed\b/g, '阶段失败')
        .replace(/\bgate_waiting\b/g, '等待人工决定')
        .replace(/\bgate_decided\b/g, '人工决定已记录')
        .replace(/\bfinding_created\b/g, '审稿发现')
        .replace(/\btool_called\b/g, '工具调用')
        .replace(/\bartifact_created\b/g, '产物生成')
        .replace(/\bHUMAN_GATE\b/g, '人工闸门')
        .replace(/\bsystem\b/g, '系统')
        .replace(/role=([a-z]+)/g, function (_, r) { return '角色 ' + (META[r] ? META[r].zh : r); })
        .replace(/status=ok\b/g, '状态 正常')
        .replace(/\bno_evidence\b/g, '需补证据')
        .replace(/\bmajor\b/g, '重要')
        .replace(/\bblocker\b/g, '阻断')
        .replace(/\bminor\b/g, '提示')
        .replace(/\boverridden\b/g, '已写理由覆盖')
        .replace(/\b(conductor|scout|methodologist|analyst|synthesizer|reviewer)\b/g, function (r) { return META[r] ? META[r].zh : r; });
    }

    function summaryLine(m) {
      if (/待运行/.test(m.status)) return '尚未运行';
      if (/失败/.test(m.status)) return m.alertText || '运行失败';
      if (/等待人工/.test(m.status)) return m.alertText || ('审稿拦下 ' + m.openBlockers + ' 处内容，处理前不能定稿');
      if (/待导出|可定稿/.test(m.status)) return m.finalizeLead || m.alertText || '人工闸门已完成 · 等待定稿与导出';
      if (/已完成/.test(m.status)) return m.finalizeLead || '已完成 · 7 / 7 完成';
      return m.status + (m.stageNow ? ' · ' + m.stageNow : '');
    }

    function summaryHTML(m) {
      var st = roleStatus('conductor', m);
      var idle = /待运行/.test(m.status);
      var evLabel = idle ? '证据卡 —' : (m.claimCount > 0 ? ('主张 ' + m.claimCount) : ('证据卡 ' + (m.evidenceCount || 0)));
      var blockers = m.findings.filter(function (f) { return f.severity === 'blocker'; }).length;
      var decLabel = idle ? '人工决定 —' : ('人工决定 ' + m.decisions.length + (blockers ? '/' + blockers : ''));
      var cArt = idle ? '—' : m.artText;
      var cEv = evLabel;
      var cBlk = idle ? '—' : String(m.openBlockers);
      var cDec = decLabel;
      var cTr = idle ? '—' : (String(m.traceCount) + ' 条');
      return '<p class="t103b-sum-head"><strong>Leader 协调编排</strong><span class="t103b-chip" data-t103b-status="' + e(st) + '">' + e(st) + '</span><span class="t103b-meta">' + e(m.stageNow || '阶段 0/7 · 待运行') + '</span></p>' +
        '<p class="t103b-sum-counts"><span class="t103b-sum-item" data-count="artifacts">产物 ' + e(cArt) + '</span><span class="t103b-sum-item" data-count="evidence">' + e(cEv) + '</span><span class="t103b-sum-item" data-count="blockers">待处理阻断 ' + e(cBlk) + '</span><span class="t103b-sum-item" data-count="decisions">' + e(cDec) + '</span><span class="t103b-sum-item" data-count="trace">事件 ' + e(cTr) + '</span></p>' +
        '<p class="t103b-sum-line">' + e(summaryLine(m)) + '</p>' +
        (idle ? '<button type="button" class="t103b-act t103b-act-primary" data-t103b-action="demo">开始内置演示</button>' : '');
    }

    function nodeOutput(role, m) {
      if (role === 'conductor') { var d = latestId('dossier', m); return '产物 ' + m.artText + (d ? ' · ' + d : ' · 档案待生成'); }
      if (role === 'scout') return m.evidenceCount ? ('证据卡 ' + m.evidenceCount + (latestId('evidence', m) ? ' · ' + latestId('evidence', m) : '')) : '尚无真实产出';
      if (role === 'methodologist') { var p = latestId('protocol', m); return p ? ('产物 ' + p) : '尚无真实产出'; }
      if (role === 'analyst') { var pr = latestId('analysis', m); var prs = (m.arts.analysis || []).slice().sort(verSort); var a = prs.join(' + '); return a || '尚无真实产出'; }
      if (role === 'synthesizer') { var dr = latestId('draft', m); return m.claimCount ? ('主张 ' + m.claimCount + (dr ? ' · ' + dr : '')) : (dr ? ('产物 ' + dr) : '尚无真实产出'); }
      if (role === 'reviewer') {
        var rv = latestId('review', m);
        var fs = m.findings.length;
        if (!fs) return rv ? ('产物 ' + rv) : '尚无真实产出';
        var blks = m.findings.filter(function (f) { return f.severity === 'blocker'; });
        var openBlk = blks.filter(function (f) { return f.status === 'open'; }).length;
        var fixedBlk = blks.length - openBlk;
        var majOpen = m.findings.filter(function (f) { return f.severity !== 'blocker' && f.status === 'open'; }).length;
        var bits = ['发现 ' + fs];
        if (openBlk > 0) bits.push('阻断 ' + openBlk + ' 待处理');
        else if (fixedBlk > 0) bits.push(fixedBlk + ' 条阻断已接受修改/解决');
        if (majOpen > 0) bits.push(majOpen + ' 条重要保持公开披露');
        if (rv) bits.push(rv);
        return bits.join(' · ');
      }
      return '';
    }

    function nodeHTML(role, m) {
      var st = roleStatus(role, m);
      var meta = META[role];
      var arts = roleArts(role, m).slice(-2);
      var artBtns = arts.map(function (x) { return '<button type="button" class="t103b-link" data-t103b-artifact="' + e(x.id) + '" data-t103b-key="' + e(x.key) + '">' + e(x.id) + '</button>'; }).join('');
      return '<div class="t103b-node" data-collab-node="' + role + '" data-status-label="' + e(st) + '">' +
        '<div class="t103b-node-top"><span class="t103b-av" aria-hidden="true">' + e(meta.mono) + '</span><strong class="t103b-node-name">' + e(meta.zh) + '</strong><span class="t103b-node-en">' + e(meta.en) + '</span>' + (role === 'conductor' ? '<span class="t103b-leader-tag">Leader</span>' : '') + '</div>' +
        '<div class="t103b-node-status"><i class="t103b-dot" data-st="' + e(st) + '" aria-hidden="true"></i>' + e(st) + '</div>' +
        '<p class="t103b-node-task">' + e(roleTask(role, m)) + '</p>' +
        '<p class="t103b-node-out">' + e(nodeOutput(role, m)) + '</p>' +
        '<div class="t103b-node-acts"><button type="button" class="t103b-act" data-t103b-node-detail="' + role + '">查看详情</button>' + artBtns + '</div>' +
        '</div>';
    }

    function edgeArtId(idx, m) {
      var key = ['brief', 'evidence', 'protocol', 'analysis', 'draft'][idx];
      var ids = (m.arts[key] || []).filter(function (id) { return id.indexOf(EDGE_PFX[idx]) === 0; }).sort(verSort);
      return ids.length ? ids[ids.length - 1] : '';
    }

    function arrowBadgeHTML(idx, srcRole, m) {
      var done = Boolean(stageByNum(META[srcRole].stages[0], m).done);
      var id = done ? edgeArtId(idx, m) : '';
      var st = id ? 'done' : 'pending';
      return '<div class="t103b-arrow" data-edge="' + idx + '" data-state="' + st + '"><span class="t103b-arrow-label" title="' + e(id) + '">' + e(id) + '</span></div>';
    }

    function arrowLayerHTML(m) {
      return EDGE_SRC.map(function (r, i) { return arrowBadgeHTML(i, r, m); }).join('');
    }

    function gateStateOf(m) {
      if (/等待人工/.test(m.status)) return '等待人工';
      if (/待导出|可定稿|已完成/.test(m.status)) return '已完成';
      if (/失败/.test(m.status)) return '运行失败';
      return '未到达';
    }

    function gateNodeHTML(m) {
      var st = gateStateOf(m);
      var blockers = m.findings.filter(function (f) { return f.severity === 'blocker'; }).length;
      var major = m.findings.filter(function (f) { return f.severity !== 'blocker' && f.status === 'open'; }).length;
      var detail;
      if (st === '等待人工') detail = '审稿发现 ' + m.findings.length + ' · 阻断 ' + m.openBlockers + ' 待处理 · 重要 ' + major;
      else if (st === '已完成') detail = '审稿发现 ' + m.findings.length + ' · 人工决定 ' + m.decisions.length + ' 条';
      else if (st === '运行失败') detail = m.alertText || '运行失败';
      else detail = '尚未到达：位于审稿与定稿之间';
      var btn = '';
      var realGate = document.querySelector('#alertSlot [data-goto-gate]') || document.querySelector('#blockerSummary .bs-item[data-goto-finding]');
      if (st === '等待人工' && realGate) {
        btn = m.openBlockers > 0
          ? '<button type="button" class="t103b-act t103b-act-primary" data-t103b-goto-gate="1">去处理（' + m.openBlockers + '）</button>'
          : '<button type="button" class="t103b-act t103b-act-primary" data-t103b-goto-gate="1">去人工闸门</button>';
      }
      var ret = '';
      if (m.decisions.length > 0) ret += '<p class="t103b-return">人工决定 ' + m.decisions.length + ' 条 → 回到阶段 05 修订（v2）· Reviewer 复核</p>';
      if (/待导出|可定稿|已完成/.test(m.status)) ret += '<p class="t103b-return">复核 / 定稿 → 协调编排（' + e(latestId('review', m) || latestId('dossier', m) || '研究档案') + '）</p>';
      return '<div class="t103b-gate" data-collab-node="gate" data-status-label="' + e(st) + '">' +
        '<div class="t103b-node-top"><strong class="t103b-node-name">人工闸门</strong><span class="t103b-node-en">（审稿 → 定稿之间）</span></div>' +
        '<div class="t103b-node-status"><i class="t103b-dot" data-st="' + e(st) + '" aria-hidden="true"></i>' + e(st) + '</div>' +
        '<p class="t103b-node-task">' + e(detail) + '</p>' + btn + ret +
        '<p class="t103b-meta">不是第 7 个 Agent，也不是第 8 阶段；写理由覆盖记为人工覆盖，不算系统通过。</p></div>';
    }

    function stageOutput(n, m) {
      var s = stageByNum(n, m);
      if (!s.done && s.state !== '运行中' && s.state !== '等待人工' && s.state !== '待导出' && s.state !== '已完成') return '';
      if (n === 1) return latestId('brief', m) || (s.done ? '研究简报已生成' : '');
      if (n === 2) return [latestId('evidence', m), m.evidenceCount ? (m.evidenceCount + ' 张证据卡') : ''].filter(Boolean).join(' · ');
      if (n === 3) return latestId('protocol', m);
      if (n === 4) return (m.arts.analysis || []).slice().sort(verSort).join(' / ') || (s.done ? '数据画像 + 分析结果已生成' : '');
      if (n === 5) { var dr = latestId('draft', m); return [dr, m.claimCount ? (m.claimCount + ' 条主张' + (m.draftVer ? '（第 ' + m.draftVer + ' 版）' : '')) : ''].filter(Boolean).join(' · '); }
      if (n === 6) { var rv = latestId('review', m); var note = m.findings.length ? (m.findings.length + ' 条发现（' + (m.openBlockers > 0 ? ('待处理阻断 ' + m.openBlockers) : (m.decisions.length ? '人工决定 ' + m.decisions.length + ' 条' : '无待处理阻断')) + '）') : ''; return [rv, note].filter(Boolean).join(' · '); }
      if (n === 7) return latestId('dossier', m) || (s.state === '待导出' ? '待导出' : (s.done ? '研究档案已生成' : ''));
      return '';
    }

    function stageActs(n, m) {
      var out = '';
      if (n === 5 && m.claimCount > 0) out += '<button type="button" class="t103b-link" data-t103b-action="claims">查看主张</button>';
      if (n === 6 && m.findings.length > 0) out += '<button type="button" class="t103b-link" data-t103b-action="gate">查看发现</button>';
      return out;
    }

    function timelineHTML(m) {
      var items = '';
      for (var i = 0; i < 7; i += 1) {
        var s = stageByNum(i + 1, m);
        var out = stageOutput(i + 1, m);
        items += '<div class="t103b-tl-item" data-t103b-tl="stage-' + s.n + '" data-state="' + e(s.state) + '">' +
          '<div class="t103b-tl-head"><span class="t103b-mono">0' + s.n + '</span> <strong>' + e(s.name) + '</strong><span class="t103b-tl-state">' + e(s.state) + '</span></div>' +
          (out ? '<p class="t103b-tl-out">' + e(out) + '</p>' : '') + stageActs(i + 1, m) + '</div>';
      }
      var gs = gateStateOf(m);
      var gOut = gs === '等待人工' ? ('等待人工 · ' + m.openBlockers + ' 项待处理') : (gs === '已完成' ? ('已完成 · ' + m.decisions.length + ' 条决定') : gs);
      var gAct = '';
      var realGate = document.querySelector('#alertSlot [data-goto-gate]') || document.querySelector('#blockerSummary .bs-item[data-goto-finding]');
      if (gs === '等待人工' && realGate) gAct = '<button type="button" class="t103b-link" data-t103b-goto-gate="1">' + (m.openBlockers > 0 ? ('去处理（' + m.openBlockers + '）') : '去人工闸门') + '</button>';
      else if (m.decisions.length > 0) gAct = '<button type="button" class="t103b-link" data-t103b-action="gate">查看决定</button>';
      items += '<div class="t103b-tl-item" data-t103b-tl="stage-gate" data-state="' + e(gs) + '"><div class="t103b-tl-head"><span class="t103b-mono">闸门</span> <strong>人工闸门（审稿 → 定稿之间）</strong><span class="t103b-tl-state">' + e(gs) + '</span></div><p class="t103b-tl-out">' + e(gOut) + '</p>' + gAct + '</div>';
      var evHtml;
      if (m.traceCount > 0) {
        if (cache.trace && cache.trace.length) {
          evHtml = '<h4 class="t103b-tl-h">事件明细（' + cache.trace.length + ' 条 · 无时间戳）</h4><div class="t103b-evs">' + cache.trace.map(function (ev) {
            return '<div class="t103b-ev"><span class="t103b-mono">#' + e(ev.seq) + '</span><span class="t103b-ev-type">' + e(zhTrace(ev.type)) + '</span><span class="t103b-ev-actor">' + e(zhTrace(ev.actor)) + (ev.step ? ' · ' + e(zhTrace(ev.step)) : '') + '</span><span class="t103b-ev-detail">' + e(zhTrace(ev.detail)) + '</span></div>';
          }).join('') + '</div>';
        } else {
          evHtml = '<p class="t103b-hint" data-t103b-trace-hint="1">尚未读取到逐条事件明细（当前运行记录共 ' + m.traceCount + ' 条）。打开一次工作台「运行轨迹」后，这里会显示真实事件序号与明细。</p><button type="button" class="t103b-act" data-t103b-action="trace">打开运行轨迹</button>';
        }
      } else {
        evHtml = '<p class="t103b-hint">尚未运行：没有真实事件记录。</p>';
      }
      return '<h4 class="t103b-tl-h">运行记录时间线</h4><p class="t103b-meta">按阶段与真实产物整理 · 由运行记录映射 · 无时间戳（运行轨迹不渲染时间）</p>' + items + evHtml;
    }

    function renderCollab() {
      var m = readModel();
      ensureCollab();
      var sum = byId('collabSummary');
      var graph = byId('collabGraph');
      var tl = byId('collabTimeline');
      var dlg = byId('collabDialog');
      var cAct = document.activeElement;
      var cFocusId = dlg && cAct && cAct.id && dlg.contains(cAct) ? cAct.id : '';
      var cFocusSel = '';
      if (!cFocusId && dlg && cAct && cAct.getAttribute && dlg.contains(cAct)) {
        ['data-t103b-node-detail', 'data-t103b-artifact', 'data-t103b-action'].some(function (a) {
          var v = cAct.getAttribute(a);
          if (v) { cFocusSel = '[' + a + '="' + v + '"]'; return true; }
          return false;
        });
      }
      var cScroll = dlg ? dlg.scrollTop : 0;
      if (sum) sum.innerHTML = summaryHTML(m);
      if (graph) {
        graph.innerHTML = '<div class="t103b-ghead"><h4>Leader–Partner 协作画布</h4><span class="t103b-live">● 随运行状态更新</span></div>' +
          '<p class="t103b-meta">Leader = 协调编排；Partner = 其余 5 个角色；人工闸门位于审稿与定稿之间，由你拍板。</p>' +
          '<div class="t103b-canvas"><svg class="t103b-edges" id="collabEdges" aria-hidden="true" focusable="false"></svg>' +
          '<div class="t103b-leader-row">' + nodeHTML('conductor', m) + '</div>' +
          '<div class="t103b-chain">' + CHAIN.map(function (r) { return nodeHTML(r, m); }).join('') + '</div>' +
          '<div class="t103b-gatebox">' + gateNodeHTML(m) + '</div>' +
          '<div class="t103b-arrows">' + arrowLayerHTML(m) + '</div></div>';
      }
      if (tl) tl.innerHTML = timelineHTML(m);
      if (dlg) {
        dlg.scrollTop = cScroll;
        if (cFocusId) { var cf = byId(cFocusId); if (cf && dlg.contains(cf)) t93FocusEl(cf); }
        else if (cFocusSel) { var cf2 = graph.querySelector(cFocusSel) || tl.querySelector(cFocusSel); if (cf2) t93FocusEl(cf2); }
      }
      drawCollabEdges(m);
      scheduleDrawEdges();
    }

    var edgeRaf = 0;
    function scheduleDrawEdges() {
      if (edgeRaf) return;
      var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
      edgeRaf = raf(function () {
        edgeRaf = 0;
        if (state.panel === 'collab') drawCollabEdges();
      });
    }

    function drawCollabEdges(m) {
      var wrap = byId('collabPanel');
      if (!wrap || wrap.hidden) return;
      var canvas = wrap.querySelector('.t103b-canvas');
      var svg = byId('collabEdges');
      if (!canvas || !svg) return;
      var w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      m = m || readModel();
      var cr = canvas.getBoundingClientRect();
      var ox = cr.left + canvas.clientLeft, oy = cr.top + canvas.clientTop;
      var R = {};
      ROLES.concat(['gate']).forEach(function (role) {
        var el = wrap.querySelector('[data-collab-node="' + role + '"]');
        if (!el) return;
        var r = el.getBoundingClientRect();
        if (!r.width) return;
        var l = r.left - ox, rr = r.right - ox, t = r.top - oy, bb = r.bottom - oy;
        R[role] = { l: l, r: rr, t: t, b: bb, cx: (l + rr) / 2, cy: (t + bb) / 2 };
      });
      var dstRoles = CHAIN.concat(['gate']);
      var pairs = EDGE_SRC.concat(['reviewer']);
      var narrow = window.innerWidth < 768;
      var paths = [], pos = [];
      var f = function (v) { return v.toFixed(1); };
      for (var i = 0; i < 6; i += 1) {
        var a = R[pairs[i]], b = R[dstRoles[i]];
        if (!a || !b) continue;
        var st;
        if (i < 5) {
          var srcDone = Boolean(stageByNum(META[pairs[i]].stages[0], m).done);
          st = !srcDone ? 'pending' : (roleStatus(dstRoles[i], m) === '运行中' ? 'active' : 'done');
        } else {
          var gs = gateStateOf(m);
          st = gs === '等待人工' ? 'wait' : (gs === '已完成' ? 'done' : (stageByNum(6, m).state === '运行中' ? 'active' : 'pending'));
        }
        var x1, y1, x2, y2, mx, my, d;
        if (narrow) {
          x1 = a.cx; y1 = a.b; x2 = b.cx; y2 = b.t - 2; mx = (x1 + x2) / 2; my = (a.b + b.t) / 2;
          d = 'M' + f(x1) + ',' + f(y1) + 'L' + f(x2) + ',' + f(y2);
        } else if (Math.abs(a.cy - b.cy) < 12) {
          x1 = a.r; y1 = a.cy; x2 = b.l - 2; y2 = b.cy; mx = (a.r + b.l) / 2; my = (a.cy + b.cy) / 2;
          var dx = Math.max(16, (x2 - x1) * 0.5);
          d = 'M' + f(x1) + ',' + f(y1) + 'C' + f(x1 + dx) + ',' + f(y1) + ' ' + f(x2 - dx) + ',' + f(y2) + ' ' + f(x2) + ',' + f(y2);
        } else {
          x1 = a.cx; y1 = a.b; x2 = b.cx; y2 = b.t - 2; mx = (x1 + x2) / 2; my = (a.b + b.t) / 2;
          var dy = Math.max(12, Math.min(22, (y2 - y1) * 0.45));
          d = 'M' + f(x1) + ',' + f(y1) + 'C' + f(x1) + ',' + f(y1 + dy) + ' ' + f(x2) + ',' + f(y2 - dy) + ' ' + f(x2) + ',' + f(y2);
        }
        paths.push('<path class="t103b-edge" data-edge="' + i + '" data-state="' + st + '" d="' + d + '" marker-end="url(#t103bMk-' + st + ')"/>');
        if (i < 5) pos[i] = [mx, my];
      }
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      svg.innerHTML = MK_DEFS + paths.join('');
      var badges = canvas.querySelectorAll('.t103b-arrow');
      for (var k = 0; k < badges.length; k += 1) {
        var p = pos[Number(badges[k].getAttribute('data-edge'))];
        if (p) { badges[k].style.left = f(p[0]) + 'px'; badges[k].style.top = f(p[1]) + 'px'; }
      }
    }

    function outputHTML(role, m) {
      var blocks = [];
      var st = roleStatus(role, m);
      var prod = roleArts(role, m);
      var rows = prod.map(function (x) {
        return '<li><button type="button" class="t103b-link" data-t103b-action="artifact" data-t103b-key="' + e(x.key) + '" data-t103b-id="' + e(x.id) + '">' + e(x.id) + '</button><span class="t103b-meta">' + e(x.label) + ' · 已生成</span></li>';
      }).join('');
      if (rows) blocks.push('<h4>产物</h4><ul class="t103b-list">' + rows + '</ul>');
      if (role === 'scout' && m.evidenceCount > 0) {
        var cats = {};
        m.evCards.forEach(function (c) { if (c.cat) cats[c.cat] = (cats[c.cat] || 0) + 1; });
        var catTxt = Object.keys(cats).map(function (k) { return k + ' ' + cats[k]; }).join(' · ');
        blocks.push('<h4>证据卡 ' + m.evidenceCount + '</h4><p class="t103b-meta">' + e(catTxt || '类别见证据卡原文') + '</p><ul class="t103b-list">' + m.evCards.slice(0, 5).map(function (c) { return '<li><span class="t103b-mono">' + e(c.id || '证据卡') + '</span> ' + e(c.title) + '</li>'; }).join('') + '</ul>');
      }
      if (role === 'synthesizer' && m.claimCount > 0) {
        blocks.push('<h4>主张 ' + m.claimCount + (m.draftVer ? ' · 第 ' + e(m.draftVer) + ' 版' : '') + '</h4><ul class="t103b-list">' + m.claims.slice(0, 3).map(function (c) { return '<li><span class="t103b-mono">' + e(c.id) + '</span> <span class="t103b-status">' + e(c.status) + '</span> ' + e(c.text.slice(0, 44)) + '</li>'; }).join('') + '</ul><button type="button" class="t103b-link" data-t103b-action="claims">查看全部主张</button>');
      }
      if (role === 'reviewer' && m.findings.length > 0) {
        var major = m.findings.filter(function (f) { return f.severity !== 'blocker' && f.status === 'open'; }).length;
        var fnote = m.openBlockers > 0 ? ('待处理阻断 ' + m.openBlockers + ' · 重要 ' + major) : ('人工决定 ' + m.decisions.length + ' 条 · 重要 ' + major + ' 保持公开披露');
        blocks.push('<h4>审稿发现 ' + m.findings.length + ' 条</h4><p class="t103b-meta" data-count="findings" data-value="' + m.findings.length + '">' + e(fnote) + '</p><ul class="t103b-list">' + m.findings.map(function (f) { return '<li><span class="t103b-mono">' + e(f.id) + '</span> ' + e((SEV_ZH[f.severity] || f.severity) + ' · ' + (f.cat || '') + ' · ' + f.statusLabel) + '</li>'; }).join('') + '</ul>');
      }
      if (role !== 'scout' && role !== 'methodologist' && role !== 'analyst' && (m.decisions.length > 0 || /等待人工/.test(m.status))) {
        var dh = m.decisions.length > 0
          ? ('<h4>人工决定 ' + m.decisions.length + ' 条</h4><ul class="t103b-list">' + m.decisions.slice(0, 4).map(function (d) { return '<li>' + e(d.text) + '</li>'; }).join('') + '</ul>')
          : ('<h4>人工决定</h4><p class="t103b-meta">等待人工 · ' + m.openBlockers + ' 项待处理</p>');
        blocks.push('<div data-count="decisions" data-value="' + m.decisions.length + '">' + dh + '</div>');
      }
      if (m.traceCount > 0) {
        var roleEv = (cache.trace || []).filter(function (ev) { return eventRole(ev) === role; }).slice(0, 5);
        var evh = roleEv.length
          ? ('<ul class="t103b-list">' + roleEv.map(function (ev) { return '<li><span class="t103b-mono">#' + e(ev.seq) + '</span> ' + e(zhTrace(ev.type) + (ev.detail ? ' · ' + zhTrace(ev.detail) : '')) + '</li>'; }).join('') + '</ul>')
          : '<p class="t103b-meta">尚未读取到逐条事件明细；打开运行轨迹查看（当前共 ' + m.traceCount + ' 条）。</p>';
        blocks.push('<h4>运行事件 ' + m.traceCount + ' 条</h4>' + evh);
      }
      if (!blocks.length) {
        var trig = stageText(META[role].stages[0], m);
        if (/待运行/.test(m.status) || st === '待命') blocks.push('<p class="t103b-empty">尚未轮到：' + (/待运行/.test(m.status) ? '尚未开始运行；' : '') + '轮到 ' + e(trig) + ' 并完成后，这里会出现真实产物与交接。</p>');
        else if (st === '运行失败') blocks.push('<p class="t103b-empty">运行失败：本阶段没有真实产出。</p>');
        else blocks.push('<p class="t103b-empty">本阶段尚未产出可读取的真实结果。</p>');
      }
      return blocks.join('');
    }

    function handoffHTML(role, m) {
      var rows = [];
      if (role === 'conductor') {
        var gateDone = m.decisions.length > 0;
        var st7 = stageByNum(7, m);
        var upState = /等待人工/.test(m.status) ? '待交接' : (gateDone || st7.done ? '已交接' : '未到达');
        rows.push({ state: upState, text: '上游：人工闸门（审稿 → 定稿之间）' + (gateDone ? ' · 人工决定 ' + m.decisions.length + ' 条' : '') });
        var doss = latestId('dossier', m);
        rows.push({ state: doss ? '已交接' : (/待导出|可定稿|已完成/.test(m.status) ? '待交接' : '未到达'), text: '下游：导出研究档案' + (doss ? '（' + doss + '）' : ' · 尚未生成研究档案') });
      } else {
        var prev = PREV[role];
        var prevKey = { scout: 'brief', methodologist: 'evidence', analyst: 'protocol', synthesizer: 'analysis', reviewer: 'draft' }[role];
        var prevN = META[prev].stages[0];
        var prevStage = stageByNum(prevN, m);
        var prevArt = latestId(prevKey, m);
        var myStage = stageByNum(META[role].stages[0], m);
        rows.push({ state: prevStage.done ? '已交接' : (prevStage.state === '运行中' ? '待交接' : '未到达'), text: '上游：' + stageText(prevN, m) + ' · ' + META[prev].zh + (prevArt ? '（' + prevArt + '）' : '') });
        if (role === 'reviewer') {
          var gState = m.decisions.length ? '已交接' : (/等待人工/.test(m.status) || myStage.done ? '待交接' : '未到达');
          rows.push({ state: gState, text: '下游：人工闸门（审稿 → 定稿之间）' + (m.openBlockers > 0 ? ' · 待处理阻断 ' + m.openBlockers + ' 项' : (m.decisions.length ? ' · 人工决定 ' + m.decisions.length + ' 条' : '')) });
        } else {
          var next = NEXT[role];
          var nextN = META[role].stages[0] + 1;
          var nextStage = stageByNum(nextN, m);
          var nextArt = role === 'synthesizer' ? latestId('draft', m) : '';
          rows.push({ state: nextStage.done ? '已交接' : (myStage.done ? '待交接' : '未到达'), text: '下游：' + stageText(nextN, m) + ' · ' + META[next].zh + (nextArt ? '（→ ' + nextArt + '）' : '') });
        }
      }
      return '<ul class="t103b-list">' + rows.map(function (r) {
        return '<li><span class="t103b-hand-state" data-state="' + e(r.state) + '">' + e(r.state) + '</span> ' + e(r.text) + '</li>';
      }).join('') + '</ul>';
    }

    function actionsHTML(role, m) {
      var hasTab = function (k) { return Boolean(document.querySelector('#wbTabs [data-wb-tab="' + k + '"]')); };
      var prod = roleArts(role, m);
      var realGate = document.querySelector('#alertSlot [data-goto-gate]') || document.querySelector('#blockerSummary .bs-item[data-goto-finding]');
      var waiting = /等待人工/.test(m.status);
      var primary = null;
      if (waiting && m.openBlockers > 0 && realGate && (role === 'conductor' || role === 'reviewer')) primary = { a: 'handle', t: '去处理（' + m.openBlockers + '）' };
      else if (role === 'conductor' && /待导出|可定稿/.test(m.status) && document.querySelector('#finalizeCard [data-export]')) primary = { a: 'export', t: '导出研究档案' };
      else if (role === 'conductor' && /已完成/.test(m.status) && latestId('dossier', m) && hasTab('artifacts')) primary = { a: 'archive', t: '查看研究档案' };
      else if (role === 'conductor' && /已完成/.test(m.status) && document.querySelector('#finalizeCard [data-export]')) primary = { a: 'export', t: '查看研究档案/导出' };
      else if (/待运行/.test(m.status) && byId('btnLoadDemo')) primary = { a: 'demo', t: '载入内置演示' };
      if (!primary && waiting) {
        if (role === 'scout' && m.evidenceCount > 0 && hasTab('evidence')) primary = { a: 'evidence', t: '查看证据' };
        else if ((role === 'methodologist' || role === 'analyst') && prod.length && hasTab('artifacts')) primary = { a: 'artifacts', k: prod[prod.length - 1].key, t: '查看产物' };
        else if (role === 'synthesizer' && m.claimCount > 0 && hasTab('evidence')) primary = { a: 'claims', t: '查看主张' };
      }
      var list = [];
      var add = function (x) { if (primary && primary.a === x.a && (primary.k || '') === (x.k || '')) return; list.push(x); };
      if (prod.length && hasTab('artifacts')) add({ a: 'artifacts', k: prod[prod.length - 1].key, t: '查看产物' });
      if (role === 'scout' && m.evidenceCount > 0 && hasTab('evidence')) add({ a: 'evidence', t: '查看证据' });
      if (role === 'synthesizer' && m.claimCount > 0 && hasTab('evidence')) add({ a: 'claims', t: '查看主张' });
      if (role === 'reviewer' && m.findings.length > 0) add({ a: 'gate', t: '查看审稿发现' });
      if (m.decisions.length > 0 && hasTab('gate')) add({ a: 'gate', t: '查看人工决定' });
      if (m.traceCount > 0 && hasTab('trace')) add({ a: 'trace', t: '查看事件' });
      if (document.querySelector('#stages .stage')) add({ a: 'stage', t: '回到当前阶段' });
      list.push({ a: 'collab', t: '查看协作面板' });
      var mk = function (x, isPrimary) {
        return '<button type="button" class="t103b-act' + (isPrimary ? ' t103b-act-primary' : '') + '" data-t103b-action="' + e(x.a) + '"' + (x.k ? ' data-t103b-key="' + e(x.k) + '"' : '') + '>' + e(x.t) + '</button>';
      };
      return (primary ? mk(primary, true) : '') + list.map(function (x) { return mk(x, false); }).join('');
    }

    function renderDetail(focusTitle) {
      var role = state.openRole;
      if (!role) return;
      var m = readModel();
      var meta = META[role];
      var st = roleStatus(role, m);
      var task = roleTask(role, m);
      var panel = ensureDetail();
      var stagesLine = meta.stages.map(function (n) { return stageText(n, m) + '（' + stageByNum(n, m).state + '）'; }).join(' · ');
      var trig = stageText(meta.stages[0], m);
      var failTxt = st === '运行失败' && m.alertText ? '<p class="t103b-meta">' + e(m.alertText) + '</p>' : '';
      var actEl = document.activeElement;
      var prevFocusId = actEl && actEl.id && panel.contains(actEl) ? actEl.id : '';
      var prevScroll = panel.scrollTop;
      panel.innerHTML =
        '<div class="t103b-head"><span class="t103b-av" aria-hidden="true">' + e(meta.mono) + '</span>' +
        '<div class="t103b-head-main"><h2 id="agentDetailTitle" tabindex="-1">' + e(meta.zh) + ' <em>' + e(meta.en) + '</em></h2>' +
        '<p class="t103b-sub">role=' + e(role) + ' · 由本次运行记录映射 · 不是 Agent 对话</p></div>' +
        '<span class="t103b-chip" data-t103b-status="' + e(st) + '">' + e(st) + '</span>' +
        '<button type="button" class="t103b-close" id="agentDetailClose" data-t103b-close="detail" aria-label="关闭 Agent 详情">' + CLOSE_SVG + '</button></div>' +
        '<div class="t103b-body">' +
        '<section class="t103b-sec" data-t103b-section="duties"><h3>职责与边界</h3><p class="t103b-duty">' + e(meta.duties) + '</p><p class="t103b-boundary"><strong>边界：</strong>' + e(meta.boundary) + '</p></section>' +
        '<section class="t103b-sec" data-t103b-section="current"><h3>当前任务 / 状态</h3><p class="t103b-task">' + e(task) + '</p>' + failTxt +
        '<p class="t103b-meta">本角色阶段：' + e(stagesLine) + '</p><p class="t103b-meta" data-t103b-trigger="1">触发阶段：' + e(trig) + '</p></section>' +
        '<section class="t103b-sec" data-t103b-section="outputs"><h3>真实产出 <span class="t103b-note">由运行记录映射</span></h3>' + outputHTML(role, m) + '</section>' +
        '<section class="t103b-sec" data-t103b-section="handoff"><h3>上下游交接 <span class="t103b-note">由运行记录映射</span></h3>' + handoffHTML(role, m) + '</section>' +
        '<section class="t103b-sec" data-t103b-section="actions"><h3>动作</h3><div class="t103b-actions">' + actionsHTML(role, m) + '</div></section>' +
        '</div><p class="t103b-foot">离线 · 0 模型调用 · 不写浏览器存储</p>';
      panel.scrollTop = prevScroll;
      if (prevFocusId) { var pf = byId(prevFocusId); if (pf && panel.contains(pf)) t93FocusEl(pf); }
      else if (focusTitle) { var title = byId('agentDetailTitle'); if (title) t93FocusEl(title); }
    }

    function ensureDetail() {
      var p = byId('agentDetail');
      if (p) return p;
      var scrim = document.createElement('div');
      scrim.id = 'agentDetailScrim'; scrim.className = 't103b-scrim'; scrim.hidden = true; scrim.setAttribute('data-t103b-close', 'detail');
      document.body.appendChild(scrim);
      p = document.createElement('aside');
      p.id = 'agentDetail'; p.className = 't103-panel t103-agent'; p.hidden = true;
      p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'false'); p.setAttribute('aria-labelledby', 'agentDetailTitle');
      document.body.appendChild(p);
      return p;
    }

    function ensureCollab() {
      if (byId('collabPanel')) return;
      var wrap = document.createElement('div');
      wrap.id = 'collabPanel'; wrap.className = 't103b-overlay'; wrap.hidden = true;
      wrap.innerHTML = '<div class="t103b-scrim" data-t103b-close="collab"></div>' +
        '<div id="collabDialog" class="t103-panel t103-collab" role="dialog" aria-modal="true" aria-labelledby="collabTitle" aria-describedby="collabDesc" tabindex="-1" data-t103b-size="wide">' +
        '<div class="t103b-head"><div class="t103b-head-main"><h2 id="collabTitle" tabindex="-1">协作面板 · Leader–Partner</h2><p class="t103b-sub" id="collabDesc">由本次运行记录映射 · 不是实时对话</p></div>' +
        '<button type="button" class="t103b-close" id="collabClose" data-t103b-close="collab" aria-label="关闭协作面板">' + CLOSE_SVG + '</button></div>' +
        '<div class="t103b-body"><section id="collabSummary" class="t103b-sec"></section><section id="collabGraph" class="t103b-sec"></section><section id="collabTimeline" class="t103b-sec"></section></div>' +
        '<p class="t103b-foot">7 阶段 · 6 个科研 Agent + 人工闸门 · 离线 · 0 模型调用 · 不写浏览器存储</p></div>';
      document.body.appendChild(wrap);
    }

    function updateDetailChrome() {
      var p = byId('agentDetail');
      if (!p || p.hidden) return;
      var w = window.innerWidth;
      var modal = w < 1200;
      p.setAttribute('data-t103b-mode', modal ? 'modal' : 'rail');
      p.setAttribute('data-t103b-size', w >= 1200 ? 'wide' : (w >= 768 ? 'mid' : 'narrow'));
      p.setAttribute('aria-modal', modal ? 'true' : 'false');
      var scrim = byId('agentDetailScrim');
      if (scrim) scrim.hidden = !modal;
      t93SetInert(byId('app'), modal, 't103b');
    }

    function updateCollabSize() {
      var d = byId('collabDialog');
      if (!d) return;
      var w = window.innerWidth;
      var size = w >= 1200 ? 'wide' : (w >= 768 ? 'mid' : 'narrow');
      d.setAttribute('data-t103b-size', size);
      var wrap = byId('collabPanel');
      if (wrap) wrap.setAttribute('data-t103b-size', size);
    }

    function syncViewport() {
      var touch = window.innerWidth <= 1024;
      var html = document.documentElement;
      var want = touch ? '1' : '0';
      if (html.getAttribute('data-t103b-touch') !== want) html.setAttribute('data-t103b-touch', want);
      if (state.panel === 'detail') updateDetailChrome();
      else if (state.panel === 'collab') { updateCollabSize(); scheduleDrawEdges(); }
    }

    function updateAgentButtons() {
      qsa('#agentList .agent-open').forEach(function (b) {
        var role = b.getAttribute('data-agent-open');
        var active = state.panel === 'detail' && state.openRole === role;
        b.setAttribute('aria-expanded', active ? 'true' : 'false');
        if (active) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
        b.tabIndex = role === state.activeRole ? 0 : -1;
      });
    }

    function updateRoving() {
      qsa('#agentList .agent-open').forEach(function (b) {
        b.tabIndex = b.getAttribute('data-agent-open') === state.activeRole ? 0 : -1;
      });
    }

    function wrapAgents() {
      var list = byId('agentList');
      if (!list) return;
      if (list.getAttribute('role') !== 'list') list.setAttribute('role', 'list');
      var rows = list.querySelectorAll('li.agent-row');
      if (!rows.length) return;
      var hadFocusRole = null;
      if (state.listRole && document.activeElement === document.body && state.panel !== 'detail') hadFocusRole = state.listRole;
      state.wrapping = true;
      try {
        for (var i = 0; i < rows.length; i += 1) {
          var li = rows[i];
          var role = li.getAttribute('data-role');
          if (!role || !META[role]) continue;
          var btn = li.querySelector(':scope > button.agent-open');
          if (!btn) {
            btn = document.createElement('button');
            btn.type = 'button'; btn.className = 'agent-open'; btn.setAttribute('data-agent-open', role);
            btn.setAttribute('aria-controls', 'agentDetail'); btn.setAttribute('aria-expanded', 'false');
            var move = [];
            for (var j = 0; j < li.children.length; j += 1) move.push(li.children[j]);
            for (var k = 0; k < move.length; k += 1) btn.appendChild(move[k]);
            li.appendChild(btn);
          }
          var actEl = btn.querySelector('.agent-action span:last-child') || btn.querySelector('.agent-action');
          var action = actEl ? txt(actEl) : '';
          if (/等待人工闸门|等待你处理|待处理阻断项|等待人工：/.test(action)) {
            var ob = 0;
            try { ob = readModel().openBlockers; } catch (err) { ob = 0; }
            if (!ob) { var gc = document.querySelector('#wbTabs [data-wb-tab="gate"] .cnt'); ob = gc ? (parseInt(txt(gc), 10) || 0) : 0; }
            action = '等待人工闸门 · ' + (ob > 0 ? ('等待你处理 ' + ob + ' 项阻断') : '等待确认');
          }
          btn.setAttribute('aria-label', '查看 ' + META[role].zh + ' ' + META[role].en + ' 详情：' + (action || '待命'));
        }
        updateAgentButtons();
      } finally { state.wrapping = false; }
      if (hadFocusRole) {
        var fb = list.querySelector('.agent-open[data-agent-open="' + hadFocusRole + '"]');
        if (fb) t93FocusEl(fb);
      }
    }

    function openDetail(role, trigger, fromCollab) {
      if (!META[role]) return;
      if (state.panel === 'detail' && state.openRole === role) return;
      if (state.panel !== 'detail' && othersOpen()) return;
      if (state.panel === 'collab') closeCollab(true);
      ensureDetail();
      state.panel = 'detail';
      state.openRole = role;
      state.activeRole = role;
      state.returnToCollab = Boolean(fromCollab);
      state.opener = trigger || document.querySelector('.agent-open[data-agent-open="' + role + '"]') || byId('btnCollabPanel');
      renderDetail(false);
      var p = byId('agentDetail');
      p.hidden = false;
      p.setAttribute('data-t103b-in', '1');
      updateDetailChrome();
      updateAgentButtons();
      t103bEscHook = function () { if (state.panel === 'detail') closeDetail(); else if (state.panel === 'collab') closeCollab(); };
      announce('已打开 ' + META[role].zh + ' ' + META[role].en + ' 详情');
      var title = byId('agentDetailTitle');
      if (title) t93FocusEl(title);
    }

    function closeDetail(skipRestore, skipReopen) {
      var p = byId('agentDetail');
      if (!p || p.hidden) return;
      p.hidden = true;
      p.removeAttribute('data-t103b-in');
      var scrim = byId('agentDetailScrim');
      if (scrim) scrim.hidden = true;
      var prevRole = state.openRole;
      var shouldReturn = state.returnToCollab && !skipRestore && !skipReopen;
      state.panel = null;
      state.openRole = null;
      state.returnToCollab = false;
      t93SetInert(byId('app'), false, 't103b');
      t103bEscHook = null;
      updateAgentButtons();
      if (skipRestore) return;
      announce('已关闭 Agent 详情');
      if (shouldReturn) { openCollab({ focusNode: prevRole }); return; }
      var target = state.opener;
      state.opener = null;
      if (!target || !t93IsVisible(target)) target = document.querySelector('.agent-open[data-agent-open="' + prevRole + '"]');
      if (target && t93IsVisible(target)) t93FocusEl(target);
    }

    function openCollab(opts) {
      opts = opts || {};
      if (state.panel === 'collab') return;
      if (state.panel === 'detail') closeDetail(true, true);
      if (othersOpen()) return;
      ensureCollab();
      renderCollab();
      var wrap = byId('collabPanel');
      wrap.hidden = false;
      wrap.setAttribute('data-t103b-in', '1');
      updateCollabSize();
      scheduleDrawEdges();
      state.panel = 'collab';
      state.collabOpener = opts.opener || byId('btnCollabPanel');
      t93SetInert(byId('app'), true, 't103b');
      var b = byId('btnCollabPanel');
      if (b) b.setAttribute('aria-expanded', 'true');
      t103bEscHook = function () { if (state.panel === 'collab') closeCollab(); };
      announce('已打开协作面板');
      var title = byId('collabTitle');
      if (title) t93FocusEl(title);
      if (opts.focusNode) {
        setTimeout(function () {
          if (state.panel !== 'collab') return;
          var nb = document.querySelector('[data-t103b-node-detail="' + opts.focusNode + '"]');
          if (nb && t93IsVisible(nb)) t93FocusEl(nb);
        }, 0);
      }
    }

    function closeCollab(skipFocus) {
      var wrap = byId('collabPanel');
      if (!wrap || wrap.hidden) return;
      wrap.hidden = true;
      wrap.removeAttribute('data-t103b-in');
      t93SetInert(byId('app'), false, 't103b');
      state.panel = null;
      t103bEscHook = null;
      var b = byId('btnCollabPanel');
      if (b) b.setAttribute('aria-expanded', 'false');
      announce('已关闭协作面板');
      if (skipFocus) return;
      var target = state.collabOpener || b;
      state.collabOpener = null;
      if (target && t93IsVisible(target)) t93FocusEl(target);
      else if (b && t93IsVisible(b)) t93FocusEl(b);
    }

    function closeAny() {
      if (state.panel === 'detail') closeDetail(true, true);
      else if (state.panel === 'collab') closeCollab(true);
    }

    function parseWb() {
      var tabEl = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]');
      var tab = tabEl ? tabEl.getAttribute('data-wb-tab') : '';
      if (!tab) return;
      if (tab === 'artifacts') {
        cache.artifacts = qsa('#wbPanel .artifact-row').map(function (r) {
          var meta = txt(r.querySelector('.a-meta'));
          var ids = meta.split('·')[0].split(',').map(function (s) { return s.trim(); }).filter(function (s) { return /^art-/.test(s); });
          var nameEl = r.querySelector('.a-name');
          return { key: r.getAttribute('data-artifact') || '', ids: ids, ready: !r.disabled, name: nameEl ? txt(nameEl) : '', producer: meta.split('·').slice(1).join('·').trim() };
        });
      } else if (tab === 'evidence') {
        var sub = document.querySelector('#wbPanel .sub-tab[aria-selected="true"]');
        var subId = sub ? sub.getAttribute('data-evidence-sub') : '';
        if (subId === 'claims') {
          cache.claims = qsa('#wbPanel .wb-claim').map(function (el) {
            var t = el.querySelector('.wc-text'); var f = el.querySelector('.claim-flag');
            return { id: el.getAttribute('data-claim') || '', text: t ? txt(t) : '', status: f ? txt(f) : '' };
          });
        } else {
          cache.evCards = qsa('#wbPanel .ev-full').map(function (el) {
            var h = el.querySelector('h4'); var tag = el.querySelector('.ef-tags .tag');
            return { id: el.getAttribute('data-evidence-id') || '', title: h ? txt(h) : '', cat: tag ? txt(tag) : '' };
          });
        }
      } else if (tab === 'trace') {
        cache.trace = qsa('#wbPanel .trace-item').map(function (el) {
          var seqEl = el.querySelector('.trace-seq');
          var typeEl = el.querySelector('.trace-type');
          var actors = qsaIn(el, '.trace-actor');
          var detailEl = el.querySelector('.trace-detail');
          var detail = detailEl ? txt(detailEl) : '';
          var step = actors.length > 1 ? txt(actors[1]).replace(/^·\s*/, '') : '';
          if (!step) { var sm = detail.match(/step=([a-z_]+)/); if (sm) step = sm[1]; }
          return { seq: txt(seqEl).replace(/^#/, ''), type: typeEl ? txt(typeEl) : '', actor: actors.length ? txt(actors[0]) : '', step: step, detail: detail };
        });
      }
    }
    var parseRaf = 0;
    function scheduleParse() {
      if (parseRaf) return;
      var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
      parseRaf = raf(function () { parseRaf = 0; parseWb(); });
    }

    function openWorkbench(tab, opts) {
      opts = opts || {};
      var wb = byId('workbench');
      var open = wb && (wb.classList.contains('open') || (byId('app') && byId('app').classList.contains('wb-open')));
      function finish() {
        var tabBtn = document.querySelector('#wbTabs [data-wb-tab="' + tab + '"]');
        if (tabBtn) { try { tabBtn.click(); } catch (err) { /* ignore */ } }
        if (tab === 'evidence' && opts.sub) {
          var sub = document.querySelector('#wbPanel [data-evidence-sub="' + opts.sub + '"]');
          if (sub && !sub.disabled) { try { sub.click(); } catch (err) { /* ignore */ } }
        }
        setTimeout(function () {
          var fEl = null;
          if (tab === 'artifacts') {
            var row = opts.key ? document.querySelector('#wbPanel .artifact-row[data-artifact="' + opts.key + '"]:not([disabled])') : null;
            if (!row) row = document.querySelector('#wbPanel .artifact-row[aria-pressed="true"]:not([disabled])') || document.querySelector('#wbPanel .artifact-row:not([disabled])');
            if (row) {
              var key = row.getAttribute('data-artifact');
              try { row.click(); } catch (err) { /* ignore */ }
              fEl = document.querySelector('#wbPanel .artifact-row[data-artifact="' + key + '"]') || row;
            }
          } else if (tab === 'evidence') {
            fEl = document.querySelector('#wbPanel .wb-claim[aria-pressed="true"]') || document.querySelector('#wbPanel .wb-claim') || document.querySelector('#wbPanel .ev-full');
          } else if (tab === 'trace') {
            fEl = document.querySelector('#wbPanel .trace-item') || document.querySelector('#wbPanel .trace-list');
          } else if (tab === 'gate') {
            fEl = opts.findId ? document.querySelector('#wbPanel [data-panel-finding="' + opts.findId + '"]') : null;
            if (!fEl) fEl = document.querySelector('#wbPanel .finding-card') || document.querySelector('#wbPanel .wb-list');
          }
          if (fEl) {
            if (!fEl.matches('button,a,input,select,textarea,[tabindex]')) { fEl.setAttribute('tabindex', '-1'); fEl.setAttribute('data-t103b-tab', '1'); }
            if (fEl.scrollIntoView) { try { fEl.scrollIntoView({ block: 'center' }); } catch (err) { /* ignore */ } }
            t93FocusEl(fEl);
          } else {
            var cur = document.querySelector('#wbTabs .wb-tab[aria-selected="true"]');
            if (cur) t93FocusEl(cur);
          }
        }, 70);
        announce('已打开工作台 · ' + ({ artifacts: '产物', evidence: '证据与主张', gate: '审稿闸门', trace: '运行轨迹' }[tab] || tab));
      }
      if (!open) {
        var toggle = byId('btnWbToggle');
        if (toggle) { try { toggle.click(); } catch (err) { /* ignore */ } }
        setTimeout(finish, 70);
      } else finish();
    }

    function focusCurrentStage() {
      var st = document.querySelector('#stages .stage[aria-current="step"]') || document.querySelector('#stages .stage.waiting, #stages .stage.active, #stages .stage.ready') || document.querySelector('#stages .stage');
      if (!st) return;
      if (!st.hasAttribute('tabindex')) { st.setAttribute('tabindex', '-1'); st.setAttribute('data-t103b-tab', '1'); }
      if (st.scrollIntoView) { try { st.scrollIntoView({ block: 'center' }); } catch (err) { /* ignore */ } }
      t93FocusEl(st);
      var nm = st.querySelector('.stage-name');
      announce('已定位到 阶段 ' + (st.getAttribute('data-stage') || '') + '/7 · ' + (nm ? txt(nm) : ''));
    }

    function closeMobileDrawerIfOpen() {
      var side = byId('sidebar');
      if (side && side.classList.contains('open') && window.innerWidth <= 1023) {
        var scb = byId('btnSideClose');
        if (scb) { try { scb.click(); } catch (err) { /* ignore */ } }
      }
    }

    function focusGateAction() {
      var gc = byId('gateCard');
      if (!gc || state.panel) return;
      closeMobileDrawerIfOpen();
      var ae = document.activeElement;
      if (ae && gc.contains(ae) && ae.getAttribute('data-gate-action')) return;
      var list = qsa('#gateCard [data-gate-action]'), pick = null;
      for (var i = 0; i < list.length; i += 1) {
        if (t93IsVisible(list[i])) { pick = list[i]; if (list[i].getAttribute('data-gate-action') === 'accept') break; }
      }
      if (pick) t93FocusEl(pick);
    }

    function runGate() {
      closeMobileDrawerIfOpen();
      var g = document.querySelector('#alertSlot [data-goto-gate]') || document.querySelector('#blockerSummary .bs-item[data-goto-finding]') || document.querySelector('#reviewCard [data-goto-gate]');
      if (!g) return;
      try { g.click(); } catch (err) { /* ignore */ }
      [0, 16, 40, 100, 200, 320, 460, 700, 1000].forEach(function (ms) { setTimeout(focusGateAction, ms); });
    }

    function runAction(action, el) {
      if (action === 'collab') { state.returnToCollab = false; closeDetail(true, true); openCollab({ opener: byId('btnCollabPanel') }); return; }
      if (action === 'demo') { closeAny(); var d = byId('btnLoadDemo'); if (d) { try { d.click(); } catch (err) { /* ignore */ } } return; }
      if (action === 'handle') { closeAny(); runGate(); return; }
      if (action === 'export') { closeAny(); var ex = document.querySelector('#finalizeCard [data-export], #alertSlot [data-export]'); if (ex) { try { ex.click(); } catch (err) { /* ignore */ } } return; }
      if (action === 'stage') { closeAny(); focusCurrentStage(); return; }
      if (action === 'artifacts' || action === 'artifact' || action === 'archive') {
        var key = action === 'archive' ? 'dossier' : (el.getAttribute('data-t103b-key') || '');
        closeAny();
        openWorkbench('artifacts', { key: key });
        return;
      }
      if (action === 'evidence') { closeAny(); openWorkbench('evidence', { sub: 'evidences' }); return; }
      if (action === 'claims') { closeAny(); openWorkbench('evidence', { sub: 'claims' }); return; }
      if (action === 'trace') { closeAny(); openWorkbench('trace'); return; }
      if (action === 'gate') { closeAny(); openWorkbench('gate', { findId: el.getAttribute('data-t103b-finding') || '' }); return; }
    }

    function trapTab(ev, container) {
      var list = t93GetFocusables(container);
      if (!list.length) { ev.preventDefault(); return; }
      var first = list[0];
      var last = list[list.length - 1];
      var active = document.activeElement;
      var idx = list.indexOf(active);
      var next;
      if (idx === -1) next = ev.shiftKey ? last : first;
      else if (ev.shiftKey) next = idx === 0 ? last : list[idx - 1];
      else next = idx === list.length - 1 ? first : list[idx + 1];
      ev.preventDefault();
      t93FocusEl(next);
    }

    var list = byId('agentList');
    if (list) {
      list.addEventListener('focusin', function (ev) {
        var b = ev.target && ev.target.closest ? ev.target.closest('.agent-open') : null;
        if (!b) return;
        state.listRole = b.getAttribute('data-agent-open');
        state.activeRole = state.listRole;
        updateRoving();
      });
      list.addEventListener('focusout', function () {
        setTimeout(function () {
          var a = document.activeElement;
          if (!(a && a.closest && a.closest('.agent-open'))) state.listRole = null;
        }, 0);
      });
      list.addEventListener('keydown', function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest('.agent-open') : null;
        if (!btn) return;
        var btns = qsaIn(list, '.agent-open');
        var idx = btns.indexOf(btn);
        if (idx < 0) return;
        var next = -1;
        if (ev.key === 'ArrowDown') next = idx < btns.length - 1 ? idx + 1 : idx;
        else if (ev.key === 'ArrowUp') next = idx > 0 ? idx - 1 : idx;
        else if (ev.key === 'Home') next = 0;
        else if (ev.key === 'End') next = btns.length - 1;
        else if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
          ev.preventDefault(); ev.stopPropagation();
          state.keyOpenAt = Date.now();
          var role = btn.getAttribute('data-agent-open');
          if (state.panel === 'detail' && state.openRole === role) closeDetail(); else openDetail(role, btn);
          return;
        } else return;
        ev.preventDefault(); ev.stopPropagation();
        var target = btns[next];
        if (!target) return;
        state.activeRole = target.getAttribute('data-agent-open');
        updateRoving();
        t93FocusEl(target);
        if (state.panel === 'detail' && state.openRole !== state.activeRole) {
          state.openRole = state.activeRole;
          state.opener = target;
          renderDetail(false);
          updateAgentButtons();
          announce('已切换到 ' + META[state.openRole].zh + ' ' + META[state.openRole].en + ' · ' + roleStatus(state.openRole, readModel()));
        }
      });
    }

    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      if ((state.panel === 'detail' || state.panel === 'collab') && t.closest('#btnNew')) { closeAny(); return; }
      var agentBtn = t.closest('.agent-open');
      if (agentBtn) {
        ev.preventDefault(); ev.stopPropagation();
        if (Date.now() - state.keyOpenAt < 80) { state.keyOpenAt = 0; return; }
        var role = agentBtn.getAttribute('data-agent-open');
        if (state.panel === 'detail' && state.openRole === role) closeDetail(); else openDetail(role, agentBtn);
        return;
      }
      if (t.closest('#btnCollabPanel')) {
        ev.preventDefault(); ev.stopPropagation();
        if (state.panel === 'collab') closeCollab(); else openCollab({ opener: t.closest('#btnCollabPanel') });
        return;
      }
      if (state.panel !== 'detail' && state.panel !== 'collab') return;
      var closer = t.closest('[data-t103b-close]');
      if (closer) {
        ev.preventDefault(); ev.stopPropagation();
        var which = closer.getAttribute('data-t103b-close');
        if (which === 'detail') closeDetail(); else closeCollab();
        return;
      }
      var nodeBtn = t.closest('[data-t103b-node-detail]');
      if (nodeBtn) {
        ev.preventDefault(); ev.stopPropagation();
        var nr = nodeBtn.getAttribute('data-t103b-node-detail');
        closeCollab(true);
        openDetail(nr, byId('btnCollabPanel'), true);
        return;
      }
      var gateBtn = t.closest('[data-t103b-goto-gate]');
      if (gateBtn) {
        ev.preventDefault(); ev.stopPropagation();
        closeAny();
        runGate();
        return;
      }
      var artBtn = t.closest('[data-t103b-artifact]');
      if (artBtn) {
        ev.preventDefault(); ev.stopPropagation();
        var ak = artBtn.getAttribute('data-t103b-key') || '';
        closeAny();
        openWorkbench('artifacts', { key: ak });
        return;
      }
      var actBtn = t.closest('[data-t103b-action]');
      if (actBtn) {
        ev.preventDefault(); ev.stopPropagation();
        runAction(actBtn.getAttribute('data-t103b-action'), actBtn);
      }
    }, true);

    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Tab' || !state.panel) return;
      if (state.panel === 'detail') {
        var p = byId('agentDetail');
        if (!p || p.getAttribute('data-t103b-mode') !== 'modal') return;
        trapTab(ev, p);
      } else {
        var d = byId('collabDialog');
        if (d) trapTab(ev, d);
      }
      ev.stopPropagation();
    }, true);

    window.addEventListener('resize', function () {
      syncViewport();
      if (state.panel === 'detail' && state.openRole) renderDetail(false);
      else if (state.panel === 'collab') renderCollab();
    });

    if (window.MutationObserver) {
      var listEl = byId('agentList');
      if (listEl) new MutationObserver(function () { if (!state.wrapping) wrapAgents(); }).observe(listEl, { childList: true });
      var wbPanel = byId('wbPanel');
      if (wbPanel) new MutationObserver(function () { scheduleParse(); }).observe(wbPanel, { childList: true, subtree: true });
      var wbTabs = byId('wbTabs');
      if (wbTabs) new MutationObserver(function () { scheduleParse(); }).observe(wbTabs, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
      var liveBusy = false;
      var liveMo = new MutationObserver(function () {
        if (liveBusy) return;
        liveBusy = true;
        if (state.panel === 'detail' && state.openRole) renderDetail(false);
        else if (state.panel === 'collab') renderCollab();
        liveBusy = false;
      });
      ['#stream', '#statusChip', '#stageNow', '#stages', '#agentList', '#alertSlot'].forEach(function (sel) {
        var el = document.querySelector(sel);
        if (el) liveMo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'data-status', 'data-state', 'aria-current', 'disabled', 'hidden'] });
      });
    }

    syncViewport();
    wrapAgents();
    var initRaf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    initRaf(function () { wrapAgents(); syncViewport(); });
  }

  // T-115 分步引导视觉升级：聚光舞台（#tgSpot 挖孔遮罩）+ 步骤说明卡（#tgTip）+ 离线演示入口导览
  // ?embed=1（落地页内嵌）与 /study-agent.html（离线演示）启用；裸 /harness 保持零导览、零新增监听。
  function initT108Embed() {
    var E = /[?&]embed=1(?:&|$)/.test(location.search);
    if (!E && !/\/study-agent\.html$/.test(location.pathname || '')) return;
    if (E) document.documentElement.classList.add('embed');
    var D = document, R = D.documentElement, tm = 0, iv = 0, A = 0, K = 0, ON = 1, GD = 0, BAR = byId('tgBar'), PS = BAR.children;
    var SP = byId('tgSpot'), TP = byId('tgTip'), TT = byId('tgTipT'), TD = byId('tgTipD'), PIPS = qsa('#tgPips i');
    var RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var TX = '6 个角色接力 7 个阶段，逐阶段留痕。|逐条处理阻断：接受修改、改写或覆盖。|产物按版本留存，可导出研究档案。|主张可追到证据卡与复算值。|阻断与人工决定一一对应，留痕可回看。|只读回放重算产物 hash，校验一致。'.split('|');
    for (var pi = 0; pi < 6; pi++) PS[pi].classList.add('tgp');
    function q(s) { return D.querySelector(s); }
    function setTour(s) { R.dataset.tour = s; }
    function clr() { clearTimeout(tm); clearInterval(iv); tm = iv = 0; }
    function at(ms, f) { clearTimeout(tm); tm = setTimeout(f, ms); }
    function click(el) { if (!el || el.disabled) return 0; A = 1; try { el.click(); } catch (e) {} A = 0; return 1; }
    function wb() { var w = byId('workbench'), b = byId('btnWbToggle'); return !!(w && (w.classList.contains('open') || (b && b.getAttribute('aria-expanded') === 'true'))); }
    function waiting() { var s = byId('statusChip'); return !!byId('blockerSummary') && /等待人工|等你拍板/.test(s ? s.textContent : ''); }
    // T-114 到达闸门时把审稿卡「去人工闸门处理」CTA 让到吸顶阻断摘要下方可点（否则被吸顶摘要盖住）
    function revealGateCta() {
      if (innerWidth < 600) return;
      var s = byId('stream'), cta = q('#reviewCard [data-goto-gate]'), bs = byId('blockerSummary');
      if (!s || !cta || !bs) return;
      var cr = cta.getBoundingClientRect(), sr = s.getBoundingClientRect(), br = bs.getBoundingClientRect();
      if (cr.width < 10 || cr.height < 10) return;
      // T-115 CTA 整颗让到「吸顶摘要下沿 / 导览条下沿」之下 5px（摘要条同步收高 6px，保住闸门可见区 ≥380）
      var base = Math.max(sr.top, br.bottom);
      if (BAR && t93IsVisible(BAR)) { var wr = BAR.getBoundingClientRect(); if (wr.width > 0 && wr.height > 0) base = Math.max(base, wr.bottom + 2); }
      var wantTop = base + 5;
      if (cr.top < wantTop) s.scrollTop -= wantTop - cr.top;
    }
    // T-115 聚光舞台与步骤说明卡：仅在导览展示态（ON && GD）出现，接管/跳过/弹窗即隐藏
    function sync() {
      if (!SP) return;
      var on = !!(ON && GD), w = wb(), tg, r, sr, l, t, rt, bt, th, wr, br, n, i, tw, ok = 0;
      if (on && K < 2 && !w) {
        tg = K === 0 ? byId('stages') : (byId('finalizeCard') || q('.gate-col-decision'));
        r = tg ? tg.getBoundingClientRect() : 0;
        if (r) {
          l = r.left; t = r.top; rt = r.right; bt = r.bottom;
          if (K === 1 && byId('stream')) { sr = byId('stream').getBoundingClientRect(); l = Math.max(l, sr.left); t = Math.max(t, sr.top); rt = Math.min(rt, sr.right); bt = Math.min(bt, sr.bottom); }
          l = Math.max(0, l - 4); t = Math.max(0, t - 4); rt = Math.min(innerWidth, rt + 4); bt = Math.min(window.innerHeight || 0, bt + 4);
          if (rt - l > 12 && bt - t > 12) { SP.style.left = l + 'px'; SP.style.top = t + 'px'; SP.style.width = (rt - l) + 'px'; SP.style.height = (bt - t) + 'px'; ok = 1; }
        }
      }
      SP.hidden = !ok;
      if (!on || innerWidth < 600 || (K < 2 ? (!ok || w) : !w)) { TP.hidden = true; return; }
      TT.textContent = PS[K].textContent.split(' · ')[1]; TD.textContent = TX[K];
      n = K === 0 ? 1 : K === 1 ? 2 : 3;
      for (i = 0; i < PIPS.length; i++) PIPS[i].style.background = i < n ? '#0B5E58' : '';
      TP.hidden = false;
      if (K < 2) {
        tw = Math.min(340, innerWidth - 16);
        TP.style.left = Math.max(8, Math.min(innerWidth - tw - 8, l)) + 'px';
        TP.style.width = tw + 'px';
        th = TP.offsetHeight || 0;
        TP.style.top = (K === 0 ? bt + 6 : Math.max(48, t - th - 8)) + 'px';
      } else {
        wr = byId('workbench').getBoundingClientRect();
        br = BAR.getBoundingClientRect();
        tw = Math.max(180, Math.min(360, wr.width - 16));
        TP.style.left = (wr.left + 8) + 'px';
        TP.style.width = tw + 'px';
        th = TP.offsetHeight || 0;
        TP.style.top = Math.max(48, br.top - th - 6) + 'px';
      }
    }
    function stop() { GD = 0; clr(); setTour('idle'); sync(); }
    // T-114/115 停靠：优先顶栏标题槽并铺满整槽（不再露出标题残字）；不够宽时退到舞台顶缘安全带
    function place() {
      R.classList.remove('tgDock');
      if (K >= 2) { BAR.style.left = ''; BAR.style.top = ''; BAR.style.maxWidth = ''; BAR.style.width = ''; return; }
      if (wb()) { BAR.style.display = 'none'; return; }
      BAR.style.display = '';
      var tw = q('.title-wrap'), tb = q('.topbar');
      var t = tw ? tw.getBoundingClientRect() : 0, b = tb ? tb.getBoundingClientRect() : 0;
      if (t && b && t.width >= 300) {
        BAR.style.left = t.left + 'px';
        BAR.style.maxWidth = t.width + 'px';
        BAR.style.width = '';
        var bh = BAR.getBoundingClientRect().height;
        if (bh <= b.height - 2) { R.classList.add('tgDock'); BAR.style.top = b.top + (b.height - bh) / 2 + 'px'; return; }
      }
      var sr = byId('stream').getBoundingClientRect();
      BAR.style.left = '8px';
      BAR.style.width = '';
      BAR.style.maxWidth = Math.max(120, innerWidth - 16) + 'px';
      BAR.style.top = sr.top + 8 + 'px';
    }
    function paint() {
      if (!ON) return;
      var inWb = K >= 2, i, host = inWb ? byId('workbench') : D.body;
      if (BAR.parentNode !== host) host.appendChild(BAR);
      BAR.style.display = '';
      place();
      for (i = 0; i < 6; i++) PS[i].style.display = i === K ? '' : 'none';
      R.dataset.hi = K === 0 ? 'r' : K === 1 ? (byId('finalizeCard') ? 'x' : 'g') : 'w';
      sync();
    }
    function tourAtGate() {
      if (!waiting()) { stop(); return; }
      var tabs = innerWidth < 600 ? [] : ['artifacts', 'evidence', 'gate', 'trace'], i = 0;
      GD = 1; K = 1; paint();
      function step() {
        if (!waiting()) { stop(); return; }
        if (i >= tabs.length) {
          if (wb()) click(byId('btnWbClose'));
          stop(); K = 1; GD = 1; paint(); return;
        }
        if (!wb()) click(byId('btnWbToggle'));
        var t = tabs[i++];
        click(q('#wbTabs [data-wb-tab="' + t + '"]'));
        setTour('wb-' + t); K = i + 1; paint();
        if (t === 'trace') click(q('#wbPanel [data-replay]'));
        at(2600, step);
      }
      at(4200, step);
    }
    function start() {
      clr(); K = 0; GD = 1; setTour('run'); paint();
      if (!click(byId('btnLoadDemo'))) { setTour('idle'); return; }
      click(byId('btnPause'));
      if (RM) return;
      var n = 0;
      iv = setInterval(function () {
        if (byId('gateCard') || byId('blockerSummary')) {
          clearInterval(iv); iv = 0;
          if (waiting()) { setTour('gate'); revealGateCta(); tourAtGate(); } else stop();
        } else if (n++ > 7) { stop(); } else click(byId('btnStep'));
      }, 720);
    }
    function restart() {
      clr(); ON = 1; BAR.classList.remove('tgOff');
      if (wb()) click(byId('btnWbClose'));
      setTour('replay'); at(420, start);
    }
    function replay() { restart(); click(byId('btnReset')); }
    function onUserTakeover(e) {
      var t = e.target && e.target.closest ? e.target : 0;
      if (A || (t && t.closest('#tgBar'))) return;
      // T-114 闸门态点「去人工闸门处理」CTA 只是随导览定位闸门（不改运行状态），不视作接管
      if (e.type === 'pointerdown' && waiting() && t && t.closest('[data-goto-gate]')) return;
      stop();
    }
    document.addEventListener('pointerdown', onUserTakeover, true);
    function dialogOpen() {
      var ds = qsa('.modal-backdrop,.hp-backdrop,#collabPanel,#agentDetail'), i;
      for (i = 0; i < ds.length; i++) if (t93IsVisible(ds[i])) return 1;
      return 0;
    }
    function rp() { if (ON) { if (!wb() && K >= 2) K = 1; paint(); } }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!ON || dialogOpen()) return;
        if (wb()) {
          if (R.dataset.tour !== 'idle') { stop(); at(200, rp); return; }
          if (t93IsVisible(BAR)) { e.preventDefault(); BAR.querySelector('[data-a="s"]').click(); return; }
          at(200, rp); return;
        }
        if (t93IsVisible(BAR)) { e.preventDefault(); BAR.querySelector('[data-a="s"]').click(); }
        return;
      }
      if (!ON || A) return;
      var t = e.target;
      if (t && t.closest && t.closest('#tgBar')) return;
      if (e.key === 'Tab' || e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return;
      stop();
    }, true);
    D.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target : 0;
      if (!t || A) return;
      var b = BAR.contains(t) ? t.closest('[data-a]') : 0;
      if (b) {
        var a = b.getAttribute('data-a');
        if (a === 's') {
          var f = BAR.contains(D.activeElement);
          stop(); ON = 0; R.dataset.hi = ''; R.classList.remove('tgDock'); BAR.classList.add('tgOff');
          if (f) t93FocusEl(byId(byId('center').hasAttribute('inert') ? 'btnWbClose' : 'btnWbToggle'));
          return;
        }
        if (a === 'r') { replay(); return; }
        if (a === 'c') { stop(); click(byId('btnCollabPanel')); return; }
        stop();
        if (K === 0) {
          click(byId('btnLoadDemo')); click(byId('btnPause')); for (var k = 0; k < 8 && !byId('gateCard'); k++) click(byId('btnStep'));
          K = 1; paint(); return;
        }
        if (K === 1 && byId('finalizeCard')) { var sc = byId('statusChip'); if (sc && /可定稿/.test(sc.textContent)) { click(q('#finalizeCard [data-export]')); return; } K = 4; }
        if (K >= 5) { click(q('#wbPanel [data-replay]')); return; }
        K++;
        if (!wb()) click(byId('btnWbToggle'));
        click(qsa('#wbTabs .wb-tab')[K - 2]);
        paint();
        return;
      }
      if (t.closest('#btnReset')) { restart(); return; }
      if (t.closest('[data-gate-action],#btnSummaryToggle,#btnWbClose,#btnWbToggle,#scrim,#btnRun,#btnStep,#btnLoadDemo')) { stop(); at(80, function () { if (waiting() || byId('finalizeCard')) { K = 1; paint(); } }); }
    }, true);
    if (window.addEventListener) window.addEventListener('resize', function () { if (ON) paint(); });
    // T-115 接管后手动跑到闸门时同步导览条到 2/3（避免停在旧步骤）
    if (!RM) setInterval(function () { if (ON && R.dataset.tour === 'idle' && K === 0 && waiting()) { K = 1; paint(); } }, 500);
    BAR.classList.remove('tgOff');
    if (RM) { GD = 1; setTour('idle'); paint(); } else at(320, start);
  }
  function boot() {
    init();
    initEnhancements();
    initClaimJumpReveal();
    initFindingDedupe();
    initCopyPolish();
    initT92ExportReplay();
    initT93OfflineHarness();
    initT95StateCopy();
    t994Boot();
    initT103Progressive();
    initT103AgentCollab();
    initT108Embed();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
