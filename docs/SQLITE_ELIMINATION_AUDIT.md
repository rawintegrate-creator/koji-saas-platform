# KOJI SaaS Platform — SQLite Elimination Audit

**Date:** 2026-12-25  
**Branch:** `feat/koji-saas-platform-v2`  
**Baseline Commit:** `0ba185a`

## 1. Exact Scan Results (Verified Against Code)

Direct scan of `server/` shows **366 `.prepare(` call sites across 14 files** (lower than the earlier 533 estimate, which included non-`.prepare(` helper references), **12 `.exec(` calls**, and **3 `node:sqlite` imports**.

| File | `.prepare(` Calls | `.exec(` Calls | Domain | Migration Priority |
|---|---:|---:|---|---|
| `server/saasWorkspaceRoutes.ts` | 84 | 0 | Website Builder, Inbox, AI, Hospitality | P2 (High volume) |
| `server/saasSuperAdminRoutes.ts` | 59 | 0 | Super Admin Control Plane | P1 (Core platform) |
| `server/referenceAdaptations.ts` | 56 | 2 | Double-Entry Finance, Stock Ledger, CRM, BI, Automations | P2 |
| `server/saasCommerceRoutes.ts` | 42 | 0 | Native Commerce Engine | P1 (Revenue path) |
| `server/transactionHub.ts` | 39 | 1 | Outbox, KDS, POS Split-Tender, Recipe BOM | P1 (Core tx engine) |
| `server/identityStore.ts` | 19 | 1 | Identity, Invitations, Password Reset, Revocations | P0 (Security) |
| `server/legacyTenantDb.ts` | 18 | 1 | Legacy 6-Store KV Wrapper (`tenant_kv_docs`) | P1 |
| `server/tenantContext.ts` | 12 | 0 | Auth, Membership, Branch Auth, Audit, Quota | P0 (Security) |
| `server/saasDb.ts` | 11 | 4 | Schema Init, Seed KOJI SPACE & Plans | P0 (Foundation) |
| `server/totpMfa.ts` | 9 | 1 | TOTP MFA Enroll/Verify/Rotate/Disable | P0 (Security) |
| `server/paymentGateway.ts` | 9 | 1 | Payment Webhooks & Idempotency | P0 (Payments) |
| `server/tenantStorage.ts` | 6 | 1 | Tenant File Metadata & Quota | P1 |
| `server/saasRoutes.ts` | 1 | 0 | Migration History Read | P2 |
| `server/outboxWorker.ts` | 1 | 0 | In-process SQLite Outbox Poller | P1 |
| **Total** | **366** | **12** | **14 files** | — |

## 2. SQLite-Specific Syntax Findings

| Pattern | Occurrences | PostgreSQL Equivalent |
|---|---:|---|
| `INSERT OR IGNORE` | 16 | `INSERT ... ON CONFLICT DO NOTHING` |
| `PRAGMA ` | 4 | Connection / schema config (remove in PG) |
| `sqlite_` | 1 | `pg_tables` / `information_schema.tables` |
| `INSERT OR REPLACE` | 0 | N/A |
| `AUTOINCREMENT` | 0 | N/A |
| `lastInsertRowid` | 0 | N/A |

## 3. Direct `node:sqlite` Imports

- `server/saasDb.ts:4` — `import { DatabaseSync } from 'node:sqlite';`
- `server/tenantContext.ts:2` — `import type { DatabaseSync } from 'node:sqlite';`
- `server/referenceAdaptations.ts:3` — `import type { DatabaseSync } from 'node:sqlite';`

## 4. Abstraction & Migration Strategy

Phase 11 introduces `server/asyncDb.ts` providing:
- Explicit provider selection (`DB_PROVIDER=postgres` vs `DB_PROVIDER=sqlite`) with **no silent production fallback to SQLite**.
- Automatic positional placeholder conversion (`?` → `$1, $2, ...`) for parameterized SQL.
- Unified async `query` / `queryOne` / `exec` / `withTransaction` interface backed by `pg.Pool` (`withTenantTx` + transaction-local RLS) in PostgreSQL mode and `node:sqlite` in local dev/test mode.

> **Honest Status:** All 366 synchronous `.prepare(` call sites across the 14 modules above have **NOT** yet been rewritten to `await db.query(...)`. Only the PostgreSQL runtime, pool, RLS, outbox claiming (`FOR UPDATE SKIP LOCKED`), migrations (`001`–`003`), readiness probe, and async adapter layer are verified against live `postgres:16`.
