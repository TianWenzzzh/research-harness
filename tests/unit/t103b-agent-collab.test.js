'use strict';
// T-103B Agent 详情 + Leader–Partner 协作面板契约（先写失败测试）：
// 侧栏 6 个 Agent 行改为可聚焦/可点击控件（roving tabindex / Enter / Space）；
// Agent 详情只读当前运行 DOM，标注「由运行记录映射」，未轮到显示真实空态与触发阶段；
// Leader–Partner 协作面板按方案 B 独立弹窗（Leader 摘要 + 5 Partner + 人工闸门 + 真实时间线）；
// 禁止假聊天/假进度/假数据；一次只开一个弹层；不写 storage；仅改 harness 三文件 + 构建对冲；
// legacy 与共享源不变；设计规格文件纳入 design/。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const sha = (rel) => createHash('sha256').update(fs.readFileSync(path.join(root, rel))).digest('hex');

test('T-103B 设计规格文件纳入 design/ 且哈希一致', () => {
  assert.equal(sha('design/t-103-agent-collaboration.md'), 'be671cf1208a010276c6954923087d57cdc3252a0bedec032c5160afe6328439');
  assert.equal(sha('design/t-103-wireframe.html'), '4dfea41e1942a32059388c83c2acd32002acf409d10dd020f9ec50ca7595a38b');
  const readme = read('design/README.md');
  assert.ok(readme.includes('t-103-agent-collaboration.md') && readme.includes('t-103-wireframe.html'), 'design/README.md 应包含 T-103A 索引');
});

test('T-103B 侧栏入口与真实控件契约：模板含协作入口，JS 包裹 agent-row 为按钮且可键盘操作', () => {
  const tpl = read('src/ui/harness-template.html');
  assert.ok(/id="btnCollabPanel"[^>]*aria-haspopup="dialog"[^>]*aria-controls="collabPanel"/.test(tpl), '侧栏应有协作面板入口 #btnCollabPanel（aria-haspopup/aria-controls）');
  assert.ok(tpl.indexOf('id="btnCollabPanel"') > tpl.indexOf('class="side-head"'), '#btnCollabPanel 应位于侧栏 .side-head 内');
  assert.equal(tpl.includes('id="agentDetail"'), false, '详情面板应由 JS 首次打开时惰性创建（不进入首屏模板）');
  assert.equal(tpl.includes('id="collabPanel"'), false, '协作面板应由 JS 首次打开时惰性创建（不进入首屏模板）');
  const js = read('src/ui/harness.js');
  for (const needle of ['initT103AgentCollab', 'data-agent-open', 'agent-open', 'agentDetail', 'collabPanel', 'btnCollabPanel', 'roving', "setAttribute('role', 'list')"]) {
    assert.ok(js.includes(needle), `harness.js 缺少 Agent 可用化要素：${needle}`);
  }
  assert.ok(js.includes('ArrowDown') && js.includes('ArrowUp') && js.includes('Home') && js.includes('End'), 'Agent 列表需支持方向键/Home/End roving');
  assert.ok(js.includes('__studyAgentT103B'), '需要单次初始化守卫 window.__studyAgentT103B');
});

test('T-103B 详情与协作面板只读真实 DOM，禁止假内容/假动效/storage/外链', () => {
  const js = read('src/ui/harness.js');
  const css = read('src/ui/harness.css');
  for (const needle of ['由运行记录映射', '职责与边界', '上下游交接', '回到当前阶段', '去处理', '人工闸门', '尚未轮到', '查看协作面板', 'Leader–Partner']) {
    assert.ok(js.includes(needle), `harness.js 缺少详情/协作面板要素：${needle}`);
  }
  assert.ok(js.includes('artifact-row') && js.includes('wbPanel'), 'JS 应读取真实工作台产物/面板 DOM');
  assert.ok(js.includes('trace-item') || js.includes('运行记录时间线'), 'JS 应读取真实运行轨迹/时间线');
  for (const banned of ['正在思考', '正在输入', '预计剩余', '模拟进度', '假消息', 'localStorage', 'sessionStorage', 'indexedDB']) {
    assert.equal(js.includes(banned), false, `harness.js 不应包含禁止内容/存储：${banned}`);
  }
  assert.equal(/https?:\/\//.test(js), false, 'harness.js 不应包含外链');
  // CSS：新样式使用 t103- 前缀、无渐变/999px/backdrop-filter，并尊重 reduced-motion（沿用全局规则）
  for (const needle of ['.agent-open', '.t103-agent', '.t103-collab', '.t103-panel', 'prefers-reduced-motion']) {
    assert.ok(css.includes(needle), `harness.css 缺少 T-103B 样式要素：${needle}`);
  }
  assert.equal(/linear-gradient|radial-gradient|backdrop-filter|999px/.test(css), false, 'harness.css 不应包含渐变/backdrop-filter/999px 胶囊');
});

test('T-103B 范围与预算：legacy/共享源不变，硬上限不上调，构建对冲已启用', () => {
  assert.equal(sha('release/study-agent.html'), '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba');
  assert.equal(fs.statSync(path.join(root, 'release/study-agent.html')).size, 699675);
  // 共享 app/styles/template 保持基线哈希（本任务不改）
  assert.equal(sha('src/ui/app.js'), 'd684ac03bd9df42b3dd905ba99f5ef0105509925a55a7e6a22f9d79df8d1fbe6');
  assert.equal(sha('src/ui/styles.css'), '8f0f47591253d6341a18abedcbde485e8c3e986c28c7fdb04bab1521634f13ff');
  assert.equal(sha('src/ui/template.html'), '360d36a86987adbd9e7f59e70970b05a769bdebd708037e7fb0f17d22655ffe9');
  const perf = read('scripts/perf_budget.mjs');
  assert.ok(perf.includes('harness: 224933') && perf.includes('harness: 962086'), 'perf_budget 硬上限不得上调');
  const bh = read('scripts/build_harness.mjs');
  assert.ok(/minifyJsWhitespace\(bundle/.test(bh) && !bh.includes('minifyCssWhitespace'), 'build_harness 仅复用既有 minifyJsWhitespace 压缩离线 app bundle；CSS 空白清理在源文件完成（T-103D 收口白名单）');
  const rel = read('release/study-agent-harness.html');
  for (const needle of ['id="btnCollabPanel"', 'data-agent-open', 'initT103AgentCollab', 'agentDetail', 'collabPanel']) {
    assert.ok(rel.includes(needle), `release harness 缺少 T-103B 构建产物要素：${needle}`);
  }
  assert.equal(rel.includes('id="agentDetail"') && /<div[^>]*id="agentDetail"[^>]*>[\s\S]*职责与边界/.test(rel.split('<script')[0]), false, '首屏静态 HTML 不应包含 Agent 详情面板');
});
