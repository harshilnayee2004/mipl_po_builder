#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 || "$1" != "--confirm" ]]; then
  echo "Restore refused. Usage: $0 --confirm <backup-directory>" >&2
  echo 'The confirmation flag is required because this replaces database and uploads data.' >&2
  exit 2
fi

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
backup_dir="$(cd "$2" && pwd)"
dump_file="$(find "$backup_dir" -maxdepth 1 -type f -name 'database-*.dump' -print | sort | tail -n 1)"
if [[ -z "$dump_file" ]]; then
  echo 'Backup directory must contain a database-*.dump file.' >&2
  exit 2
fi
timestamp="$(basename "$dump_file" .dump | sed 's/^database-//')"
uploads_dir="${backup_dir}/uploads-${timestamp}"
if [[ ! -d "$uploads_dir" ]]; then
  echo "Matching uploads directory not found: uploads-${timestamp}" >&2
  exit 2
fi

container_dump="/tmp/po-builder-restore-${timestamp}.dump"
container_uploads="/tmp/po-builder-uploads-restore-${timestamp}"
cd "$repo_root"
docker compose cp "$dump_file" "postgres:${container_dump}"
docker compose cp "$uploads_dir" "server:${container_uploads}"
docker compose stop server
docker compose exec -T postgres sh -c "pg_restore --clean --if-exists --no-owner --no-privileges -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" ${container_dump}"
docker compose exec -T server sh -c "find /app/server/uploads -mindepth 1 -maxdepth 1 -exec rm -rf -- {} + && cp -a ${container_uploads}/. /app/server/uploads/"
docker compose exec -T postgres rm -f "$container_dump"
docker compose exec -T server rm -rf "$container_uploads"
printf 'Restore completed. Review the application, then run: docker compose up -d server\n'
