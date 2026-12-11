#!/bin/sh
set -eu

case "${BACKUP_ENABLED:-false}" in
    true)
        if [ "${1:-}" = postgres ]; then
            for setting in PGBACKREST_REPO1_S3_BUCKET PGBACKREST_REPO1_S3_REGION \
                PGBACKREST_REPO1_S3_ENDPOINT PGBACKREST_REPO1_S3_KEY \
                PGBACKREST_REPO1_S3_KEY_SECRET PGBACKREST_REPO1_CIPHER_PASS; do
                if [ -z "$(printenv "$setting")" ]; then
                    echo "PostgreSQL backup configuration is missing $setting" >&2
                    exit 78
                fi
            done
            set -- "$@" -c unix_socket_directories=/var/run/postgresql \
                -c wal_level=replica -c archive_mode=on -c archive_timeout=60s \
                -c 'archive_command=pgbackrest --stanza=rvce-events archive-push %p'
        fi
        ;;
    false) ;;
    *) echo 'BACKUP_ENABLED must be true or false' >&2; exit 78 ;;
esac

exec docker-entrypoint.sh "$@"
