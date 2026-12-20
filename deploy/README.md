# Study Agent Cloud P1 部署与运维说明（不含密钥，不代部署）

> 状态：部署物模板与运维手册；**本仓库未执行任何阿里云 ECS 部署、未写入真实证书/密钥、未启用公网**。
> 所有服务器操作（创建 ECS、域名解析、证书签发、systemd/nginx 启用、环境变量写入、备份同步）由负责人本人在其云主机/SSH 下执行。
> 边界：离线主站 `release/study-agent.html` 仍由 Nginx 静态提供（零外部请求、CSP 禁连接）；云端前端与 `/api/` 才经过 Node/SQLite。不引入 Python/FastAPI/Temporal/PostgreSQL/K8s/MCP。

## 1. 文件清单

| 路径 | 用途 |
|---|---|
| `deploy/systemd/study-agent-cloud.service` | systemd 单元：以 `studyagent` 用户运行 `node server/index.js`，读取 `/etc/study-agent/cloud.env`，数据目录 `/var/lib/study-agent`，带加固项。 |
| `deploy/nginx/study-agent-cloud.conf` | Nginx 示例：`/` 返回离线单文件；`/cloud` 与 `/api/` 反代到 `127.0.0.1:8787`；SSE 关闭缓冲。占位域名 `study.example.invalid`，证书路径由负责人替换。 |
| `deploy/.env.example` | 环境变量模板（无真实密钥）。复制为 `/etc/study-agent/cloud.env`，`chmod 600`，由负责人填真实值。 |
| `deploy/scripts/healthcheck.sh` | 调用 `/api/healthz`（默认本机 `http://127.0.0.1:8787`）。 |
| `deploy/scripts/backup.sh` | 调用 `node scripts/cloud_backup.mjs --verify`：SQLite `VACUUM INTO` + `files/` 复制 + manifest + 校验。 |
| `scripts/cloud_backup.mjs` | 独立备份脚本，可手工运行/由 cron 调用。 |
| `web/` + `scripts/build_cloud.mjs` | 云端前端源与独立构建（产出 `release/study-agent-cloud.html`）。 |

## 2. 环境要求

- Linux（建议 Ubuntu 22.04/24.04 或阿里云 Linux），Node.js 22.23+ 或 24（需要 `node:sqlite`，启动时会看到 ExperimentalWarning 属正常）；确认 `node -e "require('node:sqlite')"` 可用。
- 不需要 `npm install`（零第三方依赖，无 `node_modules`）。
- 仅本机监听 Node（`HOST=127.0.0.1`）；公网流量经 Nginx HTTPS。
- 数据目录 `/var/lib/study-agent` 可写（SQLite WAL、`files/`、`backups/`）。
- 出网能力（若需要真实 OpenAlex/Crossref/arXiv 与模型）：由负责人确认安全组/出口策略；不开放 Node 端口到公网。

## 3. 首次安装（负责人执行，示例）

```bash
# 1) 拉取/检出已验收的提交（不要直接部署未评审分支）
sudo useradd --system --home /var/lib/study-agent --shell /usr/sbin/nologin studyagent || true
sudo mkdir -p /opt/study-agent /etc/study-agent /var/lib/study-agent /var/backups/study-agent
sudo chown -R studyagent:studyagent /opt/study-agent /var/lib/study-agent /var/backups/study-agent

# 2) 将仓库代码放到 /opt/study-agent（示例：git clone 后 checkout 指定 commit/tag）
#    确认离线 release 指纹仍为 699,675 B / 39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba
cd /opt/study-agent
wc -c release/study-agent.html
sha256sum release/study-agent.html release/study-agent-cloud.html

# 3) 配置环境变量（只写服务器，不入库/不贴群/不发 PR）
sudo install -m 600 -o root -g studyagent deploy/.env.example /etc/study-agent/cloud.env
sudo editor /etc/study-agent/cloud.env
# 需要由负责人填写：LLM_KEY（可选）、LLM_BASE_URL/LLM_MODEL（可选）、CLOUD_METRICS_TOKEN（建议必填）

# 4) 安装 systemd 与 Nginx
sudo cp deploy/systemd/study-agent-cloud.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now study-agent-cloud
sudo cp deploy/nginx/study-agent-cloud.conf /etc/nginx/sites-available/study-agent-cloud.conf
# 编辑 server_name、证书路径后启用（由负责人完成 DNS/证书）
sudo ln -sf /etc/nginx/sites-available/study-agent-cloud.conf /etc/nginx/sites-enabled/study-agent-cloud.conf
sudo nginx -t && sudo systemctl reload nginx

# 5) 健康检查
bash deploy/scripts/healthcheck.sh
curl -fsS https://<负责人域名>/api/healthz
```

> 说明：`release/study-agent-cloud.html` 由 `node scripts/build_cloud.mjs` 生成并随仓库提交；修改 `web/` 后需重新构建、跑测试并走 PR。离线 `release/study-agent.html` 不受影响，无需在服务器上重新构建。

## 4. 健康检查与可观测性

- 存活/就绪：`GET /api/healthz`（公开，无敏感信息）；期望 `200` 且 `checks.db=ok`、`checks.storage=ok`。DB 或存储异常返回 `503`。
- 内部指标：`GET /api/metrics`，需 `Authorization: Bearer <CLOUD_METRICS_TOKEN>` 或 `X-Metrics-Token`；未配置 token 时该端点 404，不暴露指标。指标只含聚合计数，不含问题/证据/模型内容/密钥。
- 结构化日志：JSON 行输出到 stdout，由 systemd 收集：
  ```bash
  journalctl -u study-agent-cloud -f
  systemctl status study-agent-cloud
  ```
  日志字段含时间、级别、requestId、method、route 模板、status、durationMs、事件；不记录请求体/Cookie/Authorization。
- 优雅关闭：`systemctl stop study-agent-cloud` 发送 SIGTERM；服务结束 SSE、停止接收新任务、在 `CLOUD_SHUTDOWN_TIMEOUT_MS`（默认 5000ms）内等待活跃任务并关闭 SQLite。
- 队列/并发：`CLOUD_MAX_CONCURRENCY`（默认 2）、`CLOUD_MAX_QUEUE`（默认 32）；满时 `POST /api/runs` 返回 503 `QUEUE_FULL` + `Retry-After`。

## 5. 备份与恢复

### 5.1 备份

- 脚本：`node scripts/cloud_backup.mjs --data-dir /var/lib/study-agent --out /var/backups/study-agent/<UTC时间> --verify`
- 内容：`cloud.sqlite`（`VACUUM INTO` 一致性快照，WAL 下安全）、`files/`（artifact/导出文件）、`manifest.json`（字节/SHA-256/完整性检查结果）。
- 定时（示例：每日 03:15 UTC；由负责人按需调整；同步异机/对象存储由负责人另行配置）：
  ```cron
  15 3 * * * studyagent APP_DIR=/opt/study-agent DATA_DIR=/var/lib/study-agent BACKUP_ROOT=/var/backups/study-agent /opt/study-agent/deploy/scripts/backup.sh >> /var/log/study-agent-backup.log 2>&1
  ```
- 备份目录属敏感数据：包含匿名会话问题、证据与导出；按服务器权限保护，不提交仓库、不公开分享。

### 5.2 恢复

1. `sudo systemctl stop study-agent-cloud`
2. 保留故障现场：将现有 `/var/lib/study-agent/cloud.sqlite*` 与 `files/` 改名备份到别处。
3. 用最近一次校验通过的备份恢复：
   ```bash
   sudo cp <backup>/cloud.sqlite /var/lib/study-agent/cloud.sqlite
   sudo rm -f /var/lib/study-agent/cloud.sqlite-wal /var/lib/study-agent/cloud.sqlite-shm
   sudo cp -a <backup>/files /var/lib/study-agent/files
   sudo chown -R studyagent:studyagent /var/lib/study-agent
   ```
4. `sudo systemctl start study-agent-cloud` → `bash deploy/scripts/healthcheck.sh` → 抽查一个已完成 run 的 `GET /api/runs/:id` 与导出。
5. 恢复后旧 run 的事件/产物应保持 append-only 语义；重启后等待人工的 run 可用持久化输入+已有人工决定重建继续。

## 6. 回滚

- 代码/前端回滚：检出上一个已验收提交/发布标签，保持同一 `DATA_DIR`（schema 只做前向兼容新增，不删列/不改语义）：
  ```bash
  cd /opt/study-agent
  git checkout <上一个已验收的 commit 或 tag>
  node scripts/build_cloud.mjs   # 如该版本需要重建云端前端；确认离线 release 指纹未变
  sudo systemctl restart study-agent-cloud
  bash deploy/scripts/healthcheck.sh
  ```
- 配置回滚：恢复上一份 `/etc/study-agent/cloud.env`（仅负责人持有），重启服务；注意不要打印/粘贴密钥。
- 数据回滚：仅当数据被破坏时按 §5.2 从备份恢复；数据库迁移不做破坏性回滚（避免丢事件/产物）。
- 若仅云端异常且需要立即止损：Nginx 可暂时只保留 `/` 离线单文件静态页并移除 `/cloud` 与 `/api/` 反代，再 reload；离线主站不依赖 Node。
- 回滚记录：在发布/运维记录中写明前后 commit、`/api/healthz` 输出、离线指纹与备份目录；真实执行结果由负责人留档。

## 7. 安全与隐私检查清单（负责人部署前）

- [ ] `/etc/study-agent/cloud.env` 权限 600，仅 root/服务用户可读；未提交仓库；`LLM_KEY`/`CLOUD_METRICS_TOKEN` 不出现在任何聊天、截图、PR、日志。
- [ ] `CLOUD_COOKIE_SECURE=1`、`CLOUD_TRUST_PROXY=1`（仅当 Nginx 覆盖 `X-Forwarded-For` 且 Node 不直接暴露公网）。
- [ ] Node 仅监听 `127.0.0.1:8787`，安全组未开放 8787；443/80 仅 Nginx。
- [ ] 加密证书路径正确，`nginx -t` 通过；HTTPS 访问 `/cloud`、`/api/healthz` 正常。
- [ ] `/api/metrics` 未带/错误 token 返回 401；未配置 token 返回 404；正确 token 200（不要把 token 写入 shell 历史/截图）。
- [ ] 备份已实际运行一次且 `--verify` 通过；恢复演练至少一次。
- [ ] 真实检索 E2E（E1–E7）与真实模型 E2E 结果已记录实际 UTC 时间、来源/DOI/URL 核对、缺口/降级；未跑的项明确标未跑。
- [ ] 离线主站指纹复核：`release/study-agent.html` 699,675 B / `39c4d3fcf0ba255b06adc3c0ba7cbb762abd5d2a24e985e5d2f312d99cc213ba`。
