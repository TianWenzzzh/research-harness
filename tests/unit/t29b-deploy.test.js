'use strict';
// T-29B 部署物与运维契约：systemd/nginx/.env.example/健康检查/备份/回滚说明；无真实密钥；备份脚本实测。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('T-29B 部署物存在且覆盖 systemd/nginx/env 模板/健康检查/备份/回滚；无真实密钥', () => {
  const required = [
    'deploy/systemd/study-agent-cloud.service',
    'deploy/nginx/study-agent-cloud.conf',
    'deploy/.env.example',
    'deploy/scripts/healthcheck.sh',
    'deploy/scripts/backup.sh',
    'deploy/README.md',
    'scripts/cloud_backup.mjs',
    'scripts/build_cloud.mjs',
    'scripts/cloud_smoke.mjs',
    'release/study-agent-cloud.html'
  ];
  for (const rel of required) assert.ok(fs.existsSync(path.join(root, rel)), `缺少部署物：${rel}`);

  const service = read('deploy/systemd/study-agent-cloud.service');
  for (const needle of ['User=studyagent', 'WorkingDirectory=/opt/study-agent', 'EnvironmentFile=/etc/study-agent/cloud.env', 'ExecStart=/usr/bin/node server/index.js', 'Restart=on-failure', 'NoNewPrivileges=true', 'ProtectSystem=strict', 'ReadWritePaths=/var/lib/study-agent', 'KillSignal=SIGTERM']) {
    assert.ok(service.includes(needle), `systemd 缺少：${needle}`);
  }

  const nginx = read('deploy/nginx/study-agent-cloud.conf');
  for (const needle of ['server_name study.example.invalid', '/opt/study-agent/release/study-agent.html', 'proxy_pass http://127.0.0.1:8787', 'location /api/', 'proxy_buffering off', 'location = /cloud', 'client_max_body_size 64k', 'X-Forwarded-For']) {
    assert.ok(nginx.includes(needle), `nginx 缺少：${needle}`);
  }
  assert.equal(/listen\s+0\.0\.0\.0/.test(nginx), false);

  const envExample = read('deploy/.env.example');
  for (const key of ['HOST=127.0.0.1', 'PORT=8787', 'DATA_DIR=/var/lib/study-agent', 'CLOUD_METRICS_TOKEN=', 'LLM_BASE_URL=', 'LLM_MODEL=', 'LLM_KEY=', 'CLOUD_DEGRADE_TO_DEMO=1', 'CLOUD_ANON_RUNS_PER_WINDOW=3', 'CLOUD_RATE_WINDOW_SECONDS=86400', 'CLOUD_DAILY_LLM_TOKEN_BUDGET=20000', 'CLOUD_DAILY_RUN_BUDGET=200']) {
    assert.ok(envExample.includes(key), `.env.example 缺少：${key}`);
  }
  assert.equal(/LLM_KEY=sk-[A-Za-z0-9_-]{8,}/.test(envExample), false);
  assert.equal(/\bBearer\s+[A-Za-z0-9._-]{20,}/.test(envExample), false);
  assert.equal(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(envExample), false);
  assert.ok(envExample.includes('replace-with'), '密钥类变量必须为占位符');
  assert.equal(envExample.includes('test-llm-key'), false);

  const health = read('deploy/scripts/healthcheck.sh');
  assert.ok(health.includes('/api/healthz'));
  assert.ok(health.includes('curl') || health.includes('fetch'));
  const backupSh = read('deploy/scripts/backup.sh');
  assert.ok(backupSh.includes('cloud_backup.mjs'));
  assert.ok(backupSh.includes('--verify'));

  const readme = read('deploy/README.md');
  for (const needle of ['不代部署', '健康检查', '备份', '恢复', '回滚', '负责人', 'systemd', 'Nginx', 'VACUUM INTO', '699,675', '39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba', '未执行任何阿里云 ECS 部署']) {
    assert.ok(readme.includes(needle), `deploy/README.md 缺少：${needle}`);
  }
  assert.equal(/\bBearer\s+[A-Za-z0-9._-]{20,}/.test(readme), false);

  // 技术栈约束：不引入 Python/FastAPI/Temporal/PostgreSQL/K8s/MCP
  const serverFiles = [];
  (function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      const st = fs.statSync(full);
      if (st.isDirectory()) walk(full);
      else if (/\.(m?js|cjs|py)$/.test(name)) serverFiles.push(full);
    }
  })(path.join(root, 'server'));
  assert.ok(serverFiles.length >= 10);
  for (const file of serverFiles) {
    assert.equal(file.endsWith('.py'), false, `不得引入 Python 实现：${file}`);
    const src = fs.readFileSync(file, 'utf8');
    for (const forbidden of ['fastapi', 'temporalio', 'psycopg', 'kubernetes', '@modelcontextprotocol']) {
      assert.equal(src.toLowerCase().includes(forbidden), false, `${path.relative(root, file)} 不得引入 ${forbidden}`);
    }
  }
});

test('T-29B 备份脚本：SQLite VACUUM INTO + files 复制 + manifest + --verify 实测', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-t29-backup-'));
  try {
    const dataDir = path.join(tmp, 'data');
    const { openDatabase } = await import('../../server/db.js');
    const { Store } = await import('../../server/store.js');
    const { FileStore } = await import('../../server/files.js');
    const db = openDatabase({ dataDir });
    const store = new Store({ db });
    store.createRun({ id: 'run-backuptest', anonId: 'c'.repeat(32), question: '备份测试', context: null });
    store.recordUsage({ runId: 'run-backuptest', kind: 'retrieval', units: 2 });
    const fileStore = new FileStore({ dataDir, root });
    fileStore.writeArtifact('run-backuptest', { id: 'art-x-v1', logicalKey: 'art-x', type: 'draft', version: 1, producedBy: 'tester', toolIds: [], sourceIds: [], payload: { ok: true }, hash: 'fnv1a64:0000000000000000', createdAt: '2026-12-20T00:00:00.000Z' });
    store.close();

    const outDir = path.join(tmp, 'backup');
    const stdout = execFileSync(process.execPath, [path.join(root, 'scripts/cloud_backup.mjs'), '--data-dir', dataDir, '--out', outDir, '--verify'], {
      cwd: root,
      encoding: 'utf8'
    });
    const result = JSON.parse(stdout);
    assert.equal(result.ok, true, stdout);
    assert.equal(result.verified.ok, true);
    assert.equal(result.verified.integrity, true);
    assert.equal(result.verified.dbHash, true);
    assert.equal(result.verified.files, true);
    assert.equal(result.files.count, 1);
    assert.ok(fs.existsSync(path.join(outDir, 'cloud.sqlite')));
    assert.ok(fs.existsSync(path.join(outDir, 'manifest.json')));
    assert.ok(fs.existsSync(path.join(outDir, 'files', 'runs', 'run-backuptest', 'artifacts', 'art-x-v1.json')));
    const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.database.sha256.length, 64);
    assert.equal(manifest.files.entries[0].rel, 'runs/run-backuptest/artifacts/art-x-v1.json');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
