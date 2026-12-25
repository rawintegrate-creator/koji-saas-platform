# KOJI SaaS Platform — E2E & Integration Test Report (Phase 11)

**Date:** 2026-12-25  
**Branch:** `feat/koji-saas-platform-v2`  
**Runtime:** `node:22-bookworm-slim` (Node `v22.24.0`, npm `10.9.9`) + `postgres:16` Docker container

## 1. Automated Verification Results

| Check | Result | Details |
|---|---|---|
| `npm run lint` (`tsc --noEmit`) | **PASS** | 0 errors |
| `npm test` (7 suites) | **PASS (43/43)** | 0 failed, 0 cancelled, 0 skipped (~2.54s) |
| `npm run build` (`vite build`) | **PASS** | 3,387 modules transformed, PWA SW generated |
| Live PG16 migrations `001`–`003` (2x) | **PASS** | Idempotent; `tableCount: 60`, `rlsForcedCount: 44` |
| Live PG16 `mfa_enrollments` RLS | **PASS** | Cross-user read blocked (0 rows), owner & operator allowed |
| Live PG16 multi-instance outbox (`instA` + `instB`) | **PASS** | `instA: 6`, `instB: 6`, `overlap: 0` (`FOR UPDATE SKIP LOCKED`) |
| Live PG16 async rollback | **PASS** | Aborted transaction invisible on `instB` |
| Live PG16 backup & restore | **PASS** | `pg_dump` 4,117 lines restored cleanly (`60` tables) |

## 2. Not Yet Executed (Honest Disclosure)

- **Playwright Browser E2E Suite:** **NOT EXECUTED** — Playwright/Chromium browser binaries are not installed in this container environment.
- **Live External Provider Calls:** **NOT EXECUTED** — real credentials for Midtrans/Xendit/Stripe, Meta WA/IG/Messenger, SMTP, `GEMINI_API_KEY`, and S3/R2 are not configured here.
