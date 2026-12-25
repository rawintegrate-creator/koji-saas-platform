# KOJI SaaS Platform — PostgreSQL Cutover Report (Phase 12)

**Date:** 2026-12-25  
**Branch:** `feat/koji-saas-platform-v2`

## 1. Verified PostgreSQL 16 Components

- **`server/pgRuntime.ts`**: Connection pool, transaction-local RLS `withTenantTx()`, idempotent migration runner `runPostgresMigrations()`, readiness probe `checkPgReadiness()`, and `FOR UPDATE SKIP LOCKED` outbox claimer `claimPgOutboxBatch()`.
- **`server/asyncDb.ts`**: Explicit `DB_PROVIDER=postgres` vs `DB_PROVIDER=sqlite` with **no silent production fallback**, `?` → `$N` placeholder conversion, transaction rollback verified on both SQLite and PG16.
- **`server/totpMfa.ts` (`createAsyncMfaService`)**: Verified end-to-end on live PG16 with `FORCE RLS` (`mfa_enrollments`).
- **`server/outboxWorker.ts` (`createPgOutboxWorker`)**: Verified across 2 concurrent worker instances on live PG16 (`10` healthy delivered once, `1` poison dead-lettered, `0` duplicates).
- **`server/saasRoutes.ts`**: Migrated `/api/super-admin/migrations` off `.prepare()` to `saasDb.asyncDb.query(...)`.
- **`INSERT OR IGNORE` elimination**: All 16 replaced with `INSERT INTO ... ON CONFLICT DO NOTHING`.

## 2. Cutover Gate Status (Honest Assessment)

**Full PostgreSQL cutover is NOT yet complete.** While PG16 infrastructure, async MFA service, multi-instance outbox worker, RLS, and backup/restore are verified live, **371 synchronous `.prepare(` call sites across 13 remaining server modules** (excluding `asyncDb.ts`) still execute on `node:sqlite`, and `001_multi_tenant_schema.sql` uses `TIMESTAMPTZ` while the JS runtime passes epoch-ms `BIGINT`.
