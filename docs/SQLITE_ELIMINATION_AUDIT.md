# KOJI SaaS Platform — SQLite Elimination Audit (Phase 12)

**Date:** 2026-12-25  
**Branch:** `feat/koji-saas-platform-v2`  
**Baseline:** `b0b3409`

## 1. Phase 12 Delta

- **`INSERT OR IGNORE` statements:** `16` → **`0`** (all replaced with standard SQL `INSERT INTO ... ON CONFLICT DO NOTHING`, valid in both PostgreSQL 16 and SQLite 3.24+).
- **`server/saasRoutes.ts`:** `1` → **`0`** `.prepare(` calls (migrated to `await saasDb.asyncDb.query(...)`).
- **`server/outboxWorker.ts`:** Added pure PostgreSQL 16 `createPgOutboxWorker(pool, handler)` using `FOR UPDATE SKIP LOCKED` with zero SQLite calls (legacy SQLite `createOutboxWorker` retains 1 `.prepare(` call).
- **`server/totpMfa.ts`:** Added pure async `createAsyncMfaService(asyncDb)` verified on live PG16 with `FORCE RLS` (legacy Express routes still retain 15 sync `.prepare(` calls).
- **`server/saasSuperAdminRoutes.ts`:** Removed hardcoded `database: 'sqlite_wal'`; now dynamically reports `postgres` when `DB_PROVIDER=postgres`.
- **`server/tenantStorage.ts`:** Fixed stale `getObjectStorageStatus()` message so it accurately reflects `server/s3StorageAdapter.ts` when S3/R2 env credentials are set.

## 2. Exact Remaining `.prepare(` Inventory

| File | Remaining `.prepare(` Calls | Status |
|---|---:|---|
| `server/saasWorkspaceRoutes.ts` | 84 | Remaining (sync SQLite) |
| `server/saasSuperAdminRoutes.ts` | 59 | Remaining (sync SQLite) |
| `server/referenceAdaptations.ts` | 56 | Remaining (sync SQLite) |
| `server/saasCommerceRoutes.ts` | 42 | Remaining (sync SQLite) |
| `server/transactionHub.ts` | 39 | Remaining (sync SQLite) |
| `server/identityStore.ts` | 19 | Remaining (sync SQLite) |
| `server/legacyTenantDb.ts` | 18 | Remaining (sync SQLite; backs 6 sync legacy stores via ALS) |
| `server/totpMfa.ts` | 15 | Sync route wrapper remaining; async PG service `createAsyncMfaService()` verified |
| `server/tenantContext.ts` | 12 | Remaining (sync SQLite) |
| `server/saasDb.ts` | 11 | Remaining (sync SQLite seed/init; `asyncDb` & `dbProvider` exposed) |
| `server/paymentGateway.ts` | 9 | Remaining (sync SQLite) |
| `server/tenantStorage.ts` | 6 | Remaining (sync SQLite) |
| `server/outboxWorker.ts` | 1 | Legacy SQLite worker remaining; PG worker `createPgOutboxWorker()` verified |
| `server/saasRoutes.ts` | **0** | **Migrated to `saasDb.asyncDb`** |
| `server/asyncDb.ts` | 3 | Explicit SQLite local dev/test adapter only |
| **Total (excl. `asyncDb.ts`)** | **371** | **Not yet zero — honest disclosure** |

## 3. Critical Schema Compatibility Finding Discovered in Phase 12

- `docs/migrations/001_multi_tenant_schema.sql` defines `created_at`/`updated_at` as **`TIMESTAMPTZ`** and boolean flags as **`BOOLEAN`**.
- `docs/migrations/002_complete_rls_schema.sql` and the JS runtime (`nowMs()`) pass **`BIGINT`** epoch-ms timestamps.
- Reconciling `001` timestamp types (or adding explicit `to_timestamp($N / 1000.0)` conversion in the async repositories) is required before rewiring the remaining 371 sync route `.prepare(` calls to PostgreSQL.
