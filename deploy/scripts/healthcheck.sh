#!/usr/bin/env bash
# Study Agent Cloud P1 健康检查（本机 Node 端口；公网可改为 https://<域名>/api/healthz）
set -euo pipefail
URL="${1:-http://127.0.0.1:8787/api/healthz}"
if command -v curl >/dev/null 2>&1; then
  curl -fsS --max-time 5 "$URL"
else
  node -e "fetch(process.argv[1]).then(async r=>{const t=await r.text(); if(!r.ok){console.error(t);process.exit(1)} console.log(t)}).catch(e=>{console.error(e.message);process.exit(1)})" "$URL"
fi
