# KOJI SaaS Platform — PostgreSQL Cutover Report (Phase 11)

**Date:** 2026-12-25  
**Branch:** `feat/koji-saas-platform-v2`  
**Baseline:** `0ba185a`

## 1. Completed & Verified

- **Exact SQLite audit ([SQLITE_ELIMINATION_AUDIT.md](SQLITE_ELIMINATION_AUDIT.md)):** Verified **366 `.prepare(` calls across 14 files**, 12 `.exec(` calls, 16 `INSERT OR IGNORE`, 4 `PRAGMA`, 1 `sqlite_`, and 3 `node:sqlite` imports.
- **Async DB abstraction (`server/asyncDb.ts`):**
  - Explicit `DB_PROVIDER=postgres` vs `DB_PROVIDER=sqlite` with **no silent production fallback**.
  - Automatic parameterized SQL placeholder conversion (`?` → `$1, $2, ...`) ignoring string literals.
  - Transaction-local RLS scoping (`app.current_tenant_id`, `app.is_platform_operator`, `app.current_user_email`).
  - Transaction rollback verified on both SQLite and live PostgreSQL 16.
- **Migrations `001`–`003`:** Verified idempotent on live `postgres:16` → **60 tables**, **44 `ENABLE` + `FORCE ROW LEVEL SECURITY` tables**.
- **Multi-instance test:** Two independent `pg.Pool` instances (`instA`, `instB`) concurrently claimed 12 outbox events via `FOR UPDATE SKIP LOCKED` → `instA: 6`, `instB: 6`, `overlap: 0`.
- **Backup & restore:** `pg_dump` (4,117 lines) restored cleanly into `koji_p11_restore` with **60 tables**.

## 2. Not Yet Cut Over (Honest Status)

All **366 synchronous `.prepare(` call sites across 14 server modules** remain on `node:sqlite` inside route handlers. Therefore KOJI is **NOT** yet fully cut over from SQLite to PostgreSQL for all synchronous production business paths.
