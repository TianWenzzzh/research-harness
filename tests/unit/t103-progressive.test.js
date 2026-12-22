'use strict';
// T-103 离线演示渐进披露契约（先写失败测试）：
// 入口只保留一个主 CTA + 一个次级入口（示例/机制/边界与快速画像折叠在 details，
// 首屏不渲染工作台/闸门/证据卡）；运行时已完成阶段折叠为摘要、当前阶段展开；
// 分组入场 ≤160ms 且尊重 prefers-reduced-motion；首屏懒加载单次初始化守卫保持。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('T-103 入口精简：主 CTA「开始内置演示」+ 次级入口「查看示例与验证边界」，示例/机制/边界/快速画像默认折叠', () => {
  const tpl = read('src/ui/harness-template.html');
  const welcome = tpl.slice(tpl.indexOf('id="welcomeCard"'), tpl.indexOf('</section>', tpl.indexOf('id="welcomeCard"')) + 10);
  const entries = welcome.slice(welcome.indexOf('id="welcomeEntries"'), welcome.indexOf('id="welcomeDetails"'));
  assert.ok(entries.includes('id="btnLoadDemo"') && entries.includes('id="btnWelcomeDetails"'), '首屏入口区应只有开始内置演示与查看示例与验证边界两个入口');
  assert.ok(entries.includes('class="welcome-entry-btn welcome-entry-primary"') || /id="btnLoadDemo"[^>]*welcome-entry-primary/.test(entries), '主 CTA 应为 welcome-entry-primary');
  assert.ok(entries.includes('查看示例与验证边界'), '次级入口文案应为「查看示例与验证边界」');
  assert.ok(entries.includes('开始内置演示'), '主 CTA 文案应为「开始内置演示」');
  assert.equal(entries.includes('id="btnQuickProfile"'), false, '快速画像不应再出现在首屏入口区');
  assert.ok(/id="welcomeDetails"[^>]*hidden/.test(welcome), '示例/机制/边界/快速画像应在默认 hidden 的 welcomeDetails 中');
  const details = welcome.slice(welcome.indexOf('id="welcomeDetails"'));
  assert.ok(details.includes('id="welcomeExample"') && details.includes('id="welcomeBoundary"') && details.includes('id="btnQuickProfile"'), 'details 需收纳 welcomeExample / welcomeBoundary / btnQuickProfile');
  assert.ok(/id="btnWelcomeDetails"[^>]*aria-expanded="false"[^>]*aria-controls="welcomeDetails"/.test(entries), '次级入口需 aria-expanded=false 与 aria-controls=welcomeDetails');
  assert.equal(welcome.includes('id="gateCard"') || welcome.includes('id="workbench"'), false, '入口首屏不应渲染闸门/工作台内容');
});

test('T-103 运行时渐进展开契约：折叠摘要 / 当前阶段展开 / 入场 ≤160ms / reduced-motion', () => {
  const js = read('src/ui/harness.js');
  const css = read('src/ui/harness.css');
  for (const needle of ['initT103Progressive', 't103-collapsed', 't103-summary', 'data-t103-summary', 't103-enter', '查看示例与验证边界', '开始内置演示', 'welcomeDetails', 'prefers-reduced-motion']) {
    assert.ok(js.includes(needle), `harness.js 缺少渐进披露实现要素：${needle}`);
  }
  for (const needle of ['.t103-collapsed', '.t103-summary', 't103-enter', 'prefers-reduced-motion', '140ms']) {
    assert.ok(css.includes(needle), `harness.css 缺少渐进披露样式要素：${needle}`);
  }
  // 对账：已完成的 plan/evidence/analysis/draft/review/gate/finalize 都是可折叠阶段卡
  for (const key of ["'plan'", "'evidence'", "'analysis'", "'draft'", "'review'", "'gate'", "'finalize'"]) {
    assert.ok(js.includes(key), `harness.js 缺少阶段卡标识：${key}`);
  }
  // 单次初始化守卫/懒加载守卫保持
  assert.ok(js.includes('__studyAgentT103'), '需要单次初始化守卫 window.__studyAgentT103');
  assert.ok(js.includes('__studyAgentHarnessPalette'), '既有命令面板单次守卫保持');
  const tpl = read('src/ui/harness-template.html');
  assert.ok(tpl.includes('<!--__APP_SCRIPT__-->'), '离线模板保留引导脚本占位（惰性块由构建生成）');
  assert.ok(read('release/study-agent-harness.html').includes('id="harnessLazyCode"'), '离线惰性块保持');
  // 不写 storage、不引外链
  assert.equal(/localStorage|sessionStorage/.test(js), false);
  assert.equal(/https?:\/\//.test(js), false);
});
