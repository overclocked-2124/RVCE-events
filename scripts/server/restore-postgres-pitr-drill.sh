#!/usr/bin/env bash

set -euo pipefail

readonly DEPLOY_ROOT="${RVCE_EVENTS_DEPLOY_ROOT:-/opt/rvce-events}"
readonly TARGET_TIME="${1:-}"
readonly BACKUP_LABEL="${2:-}"
if [[ ! "$TARGET_TIME" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}[[:space:]][0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?([+-][0-9]{2}(:?[0-9]{2})?|Z)$ ]]; then
  echo "Usage: $0 'YYYY-MM-DD HH:MM:SS+00' [backup-label]" >&2
  exit 64
fi

cd "$DEPLOY_ROOT"
[[ -f deploy/server.env ]] || { echo "Missing deploy/server.env" >&2; exit 78; }
# The deployment wrapper uses the same trusted server environment file.
source deploy/server.env
for value in BACKUP_S3_BUCKET BACKUP_S3_REGION BACKUP_S3_ENDPOINT BACKUP_S3_ACCESS_KEY \
  BACKUP_S3_SECRET_KEY BACKUP_CIPHER_PASS POSTGRES_USER POSTGRES_DB; do
  if [[ -z "${!value:-}" ]]; then
    echo "Missing $value in deploy/server.env" >&2
    exit 78
  fi
done

export PGBACKREST_REPO1_PATH="/${COMPOSE_PROJECT_NAME:-rvce-events}"
export PGBACKREST_REPO1_S3_BUCKET="$BACKUP_S3_BUCKET"
export PGBACKREST_REPO1_S3_REGION="$BACKUP_S3_REGION"
export PGBACKREST_REPO1_S3_ENDPOINT="$BACKUP_S3_ENDPOINT"
export PGBACKREST_REPO1_S3_URI_STYLE="${BACKUP_S3_URI_STYLE:-host}"
export PGBACKREST_REPO1_S3_KEY="$BACKUP_S3_ACCESS_KEY"
export PGBACKREST_REPO1_S3_KEY_SECRET="$BACKUP_S3_SECRET_KEY"
export PGBACKREST_REPO1_CIPHER_PASS="$BACKUP_CIPHER_PASS"

readonly drill="rvce-events-pitr-drill-$(date -u +%Y%m%dT%H%M%SZ)-$$"
cleanup() {
  docker rm -f "$drill" >/dev/null 2>&1 || true
  docker volume rm "$drill" >/dev/null 2>&1 || true
  docker network rm "$drill" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker compose --env-file deploy/server.env -f deploy/docker-compose.yml build postgres
docker volume create "$drill" >/dev/null
docker network create "$drill" >/dev/null

# Use a fresh volume and publish no database port. Archive reads stay enabled
# during recovery while archive writes are disabled for the disposable clone.
docker run -d --name "$drill" --network "$drill" \
  --env PGBACKREST_REPO1_PATH --env PGBACKREST_REPO1_S3_BUCKET \
  --env PGBACKREST_REPO1_S3_REGION --env PGBACKREST_REPO1_S3_ENDPOINT \
  --env PGBACKREST_REPO1_S3_URI_STYLE \
  --env PGBACKREST_REPO1_S3_KEY --env PGBACKREST_REPO1_S3_KEY_SECRET \
  --env PGBACKREST_REPO1_CIPHER_PASS \
  -v "$drill:/var/lib/postgresql/data" \
  -v "$PWD/deploy/pgbackrest/pgbackrest.conf:/etc/pgbackrest/pgbackrest.conf:ro" \
  --entrypoint /bin/sh rvce-events-postgres:17 -ec '
    chown postgres:postgres "$PGDATA"
    chmod 700 "$PGDATA"
    target="$1"
    label="$2"
    set -- --stanza=rvce-events --type=time --target="$target" --target-action=promote
    if [ -n "$label" ]; then set -- "$@" --set="$label"; fi
    su-exec postgres pgbackrest "$@" restore
    exec docker-entrypoint.sh postgres -c archive_mode=off -c listen_addresses="" \
      -c unix_socket_directories=/var/run/postgresql
  ' restore "$TARGET_TIME" "$BACKUP_LABEL" >/dev/null

for ((attempt = 0; attempt < 300; attempt++)); do
  if [[ "$(docker inspect -f '{{.State.Running}}' "$drill")" != true ]]; then
    break
  fi
  if [[ "$(docker exec --user postgres "$drill" psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atqc \
      'SELECT NOT pg_is_in_recovery()' 2>/dev/null)" == t ]]; then
    echo "PITR drill reached $TARGET_TIME and accepted SQL in the isolated database."
    exit 0
  fi
  sleep 1
done

docker logs "$drill" >&2
echo "The disposable database did not reach the recovery target." >&2
exit 1
