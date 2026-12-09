#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <backup-destination-directory>" >&2
  exit 2
fi

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
destination="$(mkdir -p "$1" && cd "$1" && pwd)"
timestamp="$(date -u +%Y%m%d-%H%M%S)"
dump_name="database-${timestamp}.dump"
container_dump="/tmp/po-builder-backup-${timestamp}.dump"

cd "$repo_root"
docker compose exec -T postgres sh -c "pg_dump -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" --format=custom > ${container_dump}"
docker compose cp "postgres:${container_dump}" "${destination}/${dump_name}"
docker compose exec -T postgres rm -f "$container_dump"
docker compose cp server:/app/server/uploads "${destination}/uploads-${timestamp}"
printf 'Backup created: %s and uploads-%s\n' "$dump_name" "$timestamp"
