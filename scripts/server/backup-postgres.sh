#!/usr/bin/env bash

set -euo pipefail

readonly DEPLOY_ROOT="${RVCE_EVENTS_DEPLOY_ROOT:-/opt/rvce-events}"
readonly BACKUP_TYPE="${1:-diff}"

case "$BACKUP_TYPE" in
  full|diff|incr) ;;
  *) echo "Usage: $0 [full|diff|incr]" >&2; exit 64 ;;
esac

cd "$DEPLOY_ROOT"
[[ -f deploy/server.env ]] || { echo "Missing deploy/server.env" >&2; exit 78; }

compose=(docker compose --env-file deploy/server.env -f deploy/docker-compose.yml)
if [[ "$("${compose[@]}" exec -T --user postgres postgres printenv BACKUP_ENABLED)" != true ]]; then
  echo "PostgreSQL backup is disabled. Configure the backup repository first." >&2
  exit 78
fi

"${compose[@]}" exec -T --user postgres postgres pgbackrest --stanza=rvce-events check
"${compose[@]}" exec -T --user postgres postgres pgbackrest --stanza=rvce-events --type="$BACKUP_TYPE" backup
