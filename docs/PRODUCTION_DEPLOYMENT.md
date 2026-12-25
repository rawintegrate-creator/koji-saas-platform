# KOJI SaaS Platform — Production Deployment Guide

## 1. Deployment Artifacts

- `Dockerfile` — production container build for KOJI app server.
- `docker-compose.production.yml` — `postgres:16` (with healthcheck + `pgdata` volume + init migrations from `./docs/migrations`) and `app` service (healthcheck hitting `GET /api/ready`).

> **Important Honesty Note:** `DB_PROVIDER` defaults to `sqlite` because the application's 533 synchronous route call sites still execute against `node:sqlite`. Setting `DB_PROVIDER=postgres` enables the PostgreSQL pool, migrations, readiness checks, and `FOR UPDATE SKIP LOCKED` outbox claimer, but does **not** yet cut over synchronous route queries.

## 2. Required Production Environment Variables

| Variable | Purpose | Required |
|---|---|---|
| `NODE_ENV` | Set to `production` | Yes |
| `PORT` | HTTP listen port (default `3000`) | Yes |
| `STAFF_SESSION_SECRET` | CSPRNG secret (>= 32 bytes) for HMAC session signing | Yes |
| `POSTGRES_PASSWORD` | PostgreSQL admin password (used by Compose) | Yes (Compose) |
| `POSTGRES_APP_PASSWORD` | Non-superuser `koji_runtime` password | Yes (Compose) |
| `DB_PROVIDER` | `sqlite` (current full runtime) or `postgres` (pool + readiness) | Optional |
| `DATABASE_URL` | PostgreSQL connection string when `DB_PROVIDER=postgres` | When PG enabled |
| `PG_POOL_MAX` | Max pool connections (default `20`) | Optional |
| `PG_SSL` | Set `true` for TLS PostgreSQL connections | Optional |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | S3 / Cloudflare R2 object storage credentials (falls back to `local_fs` when unset) | Recommended |
| `TENANT_STORAGE_DIR` | Local fallback storage directory (default `./storage`) | Optional |
| `OUTBOX_INTERVAL_MS` | Outbox worker poll interval in ms (default `5000`) | Optional |
| `OUTBOX_WORKER_DISABLED` | Set `true` on instances that should not run the in-process worker | Optional |
| `MIDTRANS_SERVER_KEY`, `XENDIT_CALLBACK_TOKEN`, `STRIPE_WEBHOOK_SECRET` | Payment provider webhook verification keys | External |
| `GEMINI_API_KEY` | KOJI AI provider key | External |

## 3. Health & Readiness Endpoints

- `GET /api/health` — liveness probe (uptime, SSE client count).
- `GET /api/ready` — readiness probe returning `dbProvider`, `storageProvider` (`s3` or `local_fs`), `sqliteTenants`, `postgres` readiness (table count, forced RLS count, applied migrations), and `outboxWorker` metrics.

## 4. Backup & Restore Procedure (PostgreSQL 16)

```bash
# Backup
docker exec <pg-container> pg_dump -U postgres -d koji_saas > backup_$(date +%Y%m%d_%H%M%S).sql

# Restore into a clean database
docker exec <pg-container> createdb -U postgres koji_restore
docker exec -i <pg-container> psql -U postgres -d koji_restore < backup_YYYYMMDD_HHMMSS.sql
```

Verified on ephemeral `postgres:16`: 4,048-line dump restored cleanly with all 59 tables.

## 5. Rollback Procedure

1. Keep pre-deploy SQLite file (`data/koji-saas.db`) and `pg_dump` snapshot.
2. Revert container image tag to previous known-good commit.
3. For legacy JSON migration rollbacks, use `POST /api/super-admin/migrations/:id/rollback` (Platform Operator + CSRF required).
