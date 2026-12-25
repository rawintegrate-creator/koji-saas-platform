# KOJI SaaS Platform — PostgreSQL Runtime Architecture

**Owner:** RAW DIGITAL TECH  
**Product:** KOJI (F&B & Hospitality Software)  
**Branch:** `feat/koji-saas-platform-v2`  
**Status:** Hybrid runtime verified — PostgreSQL 16 pool/RLS/migration/outbox-claiming runtime implemented and tested against live `postgres:16`; **533 synchronous `node:sqlite` call sites across 12 server modules have NOT yet been ported to async `pg` queries.**

## 1. Current Provider Architecture

| Layer | File | Status |
|---|---|---|
| Provider & pool resolver | `server/pgRuntime.ts` | IMPLEMENTED & VERIFIED (`resolveDbProviderConfig`, `createPgPool`) |
| Transaction-local RLS wrapper | `server/pgRuntime.ts` | IMPLEMENTED & VERIFIED (`withTenantTx` using `set_config(..., true)`) |
| Deterministic migration runner | `server/pgRuntime.ts` | IMPLEMENTED & VERIFIED (`runPostgresMigrations` over `docs/migrations/*.sql`) |
| Readiness probe | `server/pgRuntime.ts` + `server.ts` (`GET /api/ready`) | IMPLEMENTED & VERIFIED (`checkPgReadiness`) |
| Multi-worker outbox claimer | `server/pgRuntime.ts` | IMPLEMENTED & VERIFIED (`claimPgOutboxBatch` using `FOR UPDATE SKIP LOCKED`) |
| SQLite development/single-instance store | `server/saasDb.ts` + 12 server modules | ACTIVE (533 synchronous `prepare()` call sites) |

## 2. Transaction-Local RLS Model

Every PostgreSQL query executed through `withTenantTx(pool, scope, fn)` runs inside an explicit `BEGIN ... COMMIT` (or `ROLLBACK`) transaction and sets:

- `SELECT set_config('app.current_tenant_id', $1, true)`
- `SELECT set_config('app.is_platform_operator', $1, true)`

Because `is_local = true`, PostgreSQL automatically clears both settings at transaction end. Pooled connections (`maxPoolSize = 1` tested) cannot leak tenant context across requests.

## 3. Verified Live PostgreSQL 16 Results

Tested against an ephemeral `postgres:16` Docker container with non-superuser role `koji_runtime` (`NOSUPERUSER NOBYPASSRLS`):

- **Migration Run 1:** applied `001_multi_tenant_schema`, `002_complete_rls_schema`.
- **Migration Run 2 (idempotency):** applied `[]`, skipped both files.
- **Readiness Probe:** `ok: true`, `tableCount: 59`, `rlsForcedCount: 43`.
- **Pooled Tenant Isolation:** `t_a` saw `1` branch, reused connection as `t_b` saw `0`, missing tenant context saw `0`, cross-tenant `INSERT` by `t_b` targeting `t_a` was rejected by RLS `WITH CHECK`.
- **Concurrent Outbox Claiming:** 2 parallel `claimPgOutboxBatch(pool, 3)` workers claimed `w1: 3`, `w2: 3`, `overlap: 0`.
- **Backup & Restore:** `pg_dump` (4,048 lines) restored cleanly into `koji_restore_test` with `59` tables.

## 4. Remaining Work Before Full PostgreSQL Cutover

1. Port the **533 synchronous `db.prepare()` call sites** across `saasWorkspaceRoutes.ts`, `transactionHub.ts`, `referenceAdaptations.ts`, `saasSuperAdminRoutes.ts`, `saasCommerceRoutes.ts`, `identityStore.ts`, `legacyTenantDb.ts`, `saasDb.ts`, `tenantStorage.ts`, `paymentGateway.ts`, `totpMfa.ts`, and `outboxWorker.ts` into async repository methods accepting a `PoolClient` inside `withTenantTx()`.
2. Run the full HTTP API and transaction integration suites against `DB_PROVIDER=postgres` once those call sites are async.
3. Add a separate migration for `mfa_enrollments` in `docs/migrations/003_mfa_enrollments.sql` when cutting over to PostgreSQL-only runtime.
