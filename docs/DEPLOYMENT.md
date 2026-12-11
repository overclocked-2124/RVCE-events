# Self-hosted Docker deployment

## Status

This is deployment infrastructure only. No service implementation or container image exists yet, so a production deployment will work only after those images are built and published.

## Design

- Docker Compose runs the frontend/BFF, future Spring services, and PostgreSQL on one private Docker network.
- The Compose project is explicitly named `rvce-events`; its containers, private network, and PostgreSQL volume are namespaced separately from other Docker Compose applications on the same server.
- Only the frontend binds to the server loopback interface on port `3000` by default.
- A separate reverse proxy (for example, Caddy or Nginx) must terminate TLS and proxy public traffic to `127.0.0.1:3000`.
- Backend gRPC ports and PostgreSQL are not exposed to the public network.
- PostgreSQL data is persisted in the named `postgres-data` volume.
- PostgreSQL 17 uses pgBackRest for encrypted off-host base backups and continuous WAL archiving. Its S3-compatible repository is configured at runtime from `deploy/server.env`.
- Compose-only configuration lives in `deploy/server.env` on the server. It is ignored by Git and values are passed only to explicitly declared container fields.
- Private registry credentials, if needed, live in `/etc/rvce-events/registry.env`, outside the repository and outside Compose configuration.
- Deployment never runs `docker system prune`, never uses global container cleanup, and does not use Docker Compose's `--remove-orphans` option.

## Existing applications on the same server

The deployment is designed to coexist with other Docker applications:

- It does not reuse their containers, networks, volumes, or Compose project name.
- Backend services and PostgreSQL have no host port mapping, so they are inaccessible outside the private `rvce-events` Docker network.
- The frontend reserves one loopback-only port. Set `FRONTEND_PORT` in `deploy/server.env` to an unused value, such as `3100`, if another application already uses `3000`.
- Before the first deployment, run `ss -ltn` on the server and choose a free loopback port. A port conflict causes Docker to fail the new container start; it does not stop the application already using that port.
- Configure the server's existing reverse proxy with a separate hostname for RVCE Events and proxy it to `127.0.0.1:<FRONTEND_PORT>`.

## One-time server setup

1. Create a dedicated non-root deployment user with permission to run Docker.
2. Install Docker Engine and Docker Compose v2.
3. Configure the server firewall to allow only the reverse proxy's required public ports, normally `80` and `443`.
4. Provision a dedicated SSH key for GitHub Actions. Restrict the key to the deployment user and store its private half as the production environment secret `DEPLOY_SSH_PRIVATE_KEY`.
5. Add the server's SSH host key to the GitHub environment secret `DEPLOY_SSH_KNOWN_HOSTS`. Do not use `ssh-keyscan` in CI as a substitute for verifying the host fingerprint.
6. On the server, run:

   ```bash
   RVCE_EVENTS_DEPLOY_ROOT=/opt/rvce-events ./scripts/server/bootstrap.sh
   ```

7. Edit `/opt/rvce-events/deploy/server.env`, replace every placeholder, then keep it readable only by the deployment user.

## Required GitHub production environment settings

Create a GitHub Environment named `production`, require approval if appropriate, and add these secrets:

| Secret | Purpose |
| --- | --- |
| `DEPLOY_HOST` | Server hostname or IP address |
| `DEPLOY_USER` | Dedicated deployment username |
| `DEPLOY_SSH_PRIVATE_KEY` | Private key for the dedicated deployment user |
| `DEPLOY_SSH_KNOWN_HOSTS` | Verified `known_hosts` entry for the server |

Set the non-secret repository/environment variable `DEPLOY_PATH` to `/opt/rvce-events` if a different server path is required.

## Image registry

The Compose configuration uses image references in this form:

```text
${REGISTRY}/${IMAGE_NAMESPACE}/rvce-events-<service>:${IMAGE_TAG}
```

For public GHCR images, set `REGISTRY=ghcr.io` and `IMAGE_NAMESPACE` in `deploy/server.env`; no registry login is needed. For private images, create `/etc/rvce-events/registry.env` with `REGISTRY_USERNAME` and `REGISTRY_PULL_TOKEN`. The token must have read-only package access and the file should be readable only by the deployment user.

## Deployment workflow

The `Deploy` GitHub Actions workflow is deliberately manual at this stage. It requires a service name and immutable image tag, connects to the server using strict host-key verification, updates only the checked-out deployment scripts, pulls the requested image, and starts that service with Docker Compose.

Example server-side deployment:

```bash
cd /opt/rvce-events
./scripts/deploy/deploy-event-service.sh 2026.08.09-abc1234
```

The `all` option starts the full stack only after every declared image exists.

## Future CI/CD stages

1. Keep CI on every pull request: frontend lint/build and, Kotlin checks and Liquibase validation.
2. Add a per-service Dockerfile with its corresponding service implementation.
3. Add a build-and-publish job that tags images with the immutable commit SHA.
4. Deploy the chosen immutable image tag through the protected `production` environment.
5. Add service health checks and a rollback command after services expose health endpoints.

Never place production passwords, private keys, registry tokens, or SSH host trust material in this repository.

## PostgreSQL backups and point-in-time recovery

The PostgreSQL image is built from `deploy/postgres/Dockerfile` with pgBackRest
installed. PostgreSQL archives completed WAL segments to a pgBackRest S3
repository when `BACKUP_ENABLED=true`. PostgreSQL switches low-traffic WAL segments every 60 seconds when there is pending WAL.
Backups use AES-256-CBC repository encryption. Keep the passphrase in the
restricted server environment file and in a separate recovery secret store.
Loss of the passphrase makes the encrypted backups unusable.

### Configure the repository

1. Create a private S3-compatible bucket outside this application. Enable
   bucket versioning and, where supported, immutable retention. Use a dedicated
   access key scoped to the bucket and repository prefix.
2. Set `BACKUP_ENABLED=true`, all `BACKUP_S3_*` and `BACKUP_CIPHER_PASS` values in
   `/opt/rvce-events/deploy/server.env`; keep the file mode `0600`. Back up the
   encryption passphrase separately. The S3 bucket and endpoint must be reachable
   from the host/container. Each Compose project uses its own repository prefix named after `COMPOSE_PROJECT_NAME`. Set `BACKUP_S3_URI_STYLE=path` for an endpoint that requires path-style requests.
3. Build and start the PostgreSQL service with the normal deployment process.
   Once it is healthy, initialize the stanza and establish the first full
   recovery point:

   ```bash
   cd /opt/rvce-events
   docker compose --env-file deploy/server.env -f deploy/docker-compose.yml \
     exec -T --user postgres postgres pgbackrest --stanza=rvce-events stanza-create
   ./scripts/server/backup-postgres.sh full
   ```

   Do not schedule backups until the full backup and its check succeed. Confirm
   PostgreSQL reports `archive_mode=on` and that `pg_stat_archiver` has no
   increasing `failed_count`.

### Schedule and retain backups

Install a daily backup schedule on the deployment host. This example uses differential backups Monday through Saturday and a full backup on Sunday. Set the account and log path for the host. Give the deployment user write access to the log file.

```cron
15 2 * * 1-6 rvce-deploy cd /opt/rvce-events && ./scripts/server/backup-postgres.sh diff >> /opt/rvce-events/backup.log 2>&1
15 2 * * 0 rvce-deploy cd /opt/rvce-events && ./scripts/server/backup-postgres.sh full >> /opt/rvce-events/backup.log 2>&1
```

The commands use the configured Compose project and report errors with a
nonzero exit. Alert on failed jobs, stale latest-backup timestamps, and
increasing PostgreSQL archive failures. pgBackRest retains full backups for 14
days and the associated archive needed by retained differentials; it prunes
expired sets during a successful backup. Do not add independent bucket lifecycle
deletion rules that could remove WAL still needed by a retained backup. Check
repository status with:

```bash
docker compose --env-file deploy/server.env -f deploy/docker-compose.yml \
  exec -T --user postgres postgres pgbackrest --stanza=rvce-events info
```

### Recovery procedure

For production recovery, provision a new, empty PostgreSQL 17 data volume and
restore there. Never restore over the active `postgres-data` volume. Stop
application writes, record the intended UTC recovery target, and preserve the
current database volume for forensic recovery. Restore with the same pgBackRest
configuration and encryption passphrase, then validate the recovered database
before redirecting applications. A full host loss also requires the repository
credentials, endpoint/bucket details, and encryption passphrase from the
separate recovery store.

To rehearse point-in-time recovery locally or on the host without touching the
application database, run from the deployment checkout:

```bash
./scripts/server/restore-postgres-pitr-drill.sh '2026-12-11 10:00:00+00'
```

Choose a timestamp inside the available backup and WAL window. Pass a backup label as the second argument to select a specific set from `pgbackrest info`. The helper creates a uniquely named volume and dedicated bridge network, restores and starts PostgreSQL without publishing a port, and checks that SQL is available after recovery. It disables archive writes in the restored instance and removes the temporary resources on exit. For an actual incident, follow the new-volume recovery process above and retain the recovered volume.

### Operational limits

- Backups remain dependent on the chosen S3-compatible provider, credentials,
  bucket availability, and recovery access to the encryption passphrase.
- Weekly full backups plus daily differentials can consume significant storage;
  review repository size and workload before production scheduling.
- A newly configured repository has no recovery point until the stanza is
  created, a full backup completes, and WAL archiving is verified.
- Production recovery needs a drill using its configured repository. Perform and record
  periodic recovery drills and confirm the archive covers the desired RPO.
- PostgreSQL 17 minor versions must remain compatible between the source cluster
  and recovery image; pin and update the image deliberately.

## Unified platform images

Build `rvce-events-frontend` and `rvce-events-backend` from the repository root using `frontend/Dockerfile` and `backend/service/Dockerfile`. Tag both with the release commit. Run `scripts/deploy/deploy-all.sh <image-tag>` on the configured host. The compatibility commands for individual legacy services now redeploy the unified backend.

The registration capacity migration backfills all confirmed tickets. Replace the single backend writer together with this migration. Stop any additional backend replicas running older images before the replacement. Preserve a recovery point before deploying the migration because a pre-migration backend cannot create tickets against the new schema.

The backend accepts gRPC only on the Compose network. The console uses `PLATFORM_RPC_TOKEN` to authenticate that connection. Preserve both the PostgreSQL and asset volumes when updating containers. Set `APP_TRUST_PROXY=true` only when the site is reachable exclusively through a reverse proxy that sets the client address forwarding header. Keep `APP_LEDGER_SECRET` stable across deploys to preserve transcript verification.
