#!/usr/bin/env bash
# Study Agent Cloud P1 备份：SQLite VACUUM INTO + files/ 复制 + manifest + 校验
# 建议由 root/studyagent cron 每日执行，并把备份目录同步到异机/对象存储（由负责人配置）
set -euo pipefail
APP_DIR="${APP_DIR:-/opt/study-agent}"
DATA_DIR="${DATA_DIR:-/var/lib/study-agent}"
OUT_ROOT="${BACKUP_ROOT:-/var/backups/study-agent}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="${OUT_ROOT}/${STAMP}"
mkdir -p "$OUT"
exec node "${APP_DIR}/scripts/cloud_backup.mjs" --data-dir "$DATA_DIR" --out "$OUT" --verify
