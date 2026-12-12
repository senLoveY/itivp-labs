#!/usr/bin/env bash
set -euo pipefail

release_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
deploy_root="$HOME/microblog"
compose=(docker compose --env-file "$deploy_root/production.env" -p microblog
  -f "$release_dir/docker-compose.yml" -f "$release_dir/deploy/compose.yml")

"${compose[@]}" build minio migrations backend frontend
"${compose[@]}" up -d --wait --wait-timeout 120 frontend

for attempt in {1..20}; do
  if curl -fsS --max-time 5 http://127.0.0.1:8080/ >/dev/null &&
     curl -fsS --max-time 5 'http://127.0.0.1:3000/tweets?limit=1' >/dev/null; then
    ln -sfn "$release_dir" "$deploy_root/current"
    exit 0
  fi
  sleep 2
done

"${compose[@]}" ps -a
exit 1
