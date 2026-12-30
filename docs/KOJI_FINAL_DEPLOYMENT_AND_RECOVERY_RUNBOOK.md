# KOJI SAAS PLATFORM — FINAL DEPLOYMENT, MIGRATION & RECOVERY RUNBOOK

**Target Branch for Review / Staging:** `feat/koji-platform-foundation`  
**Protected Production Branch:** `main` (DO NOT merge or deploy until all staging gates below pass)  
**Target Host (when authorized):** Dokploy VPS (`189.31.81.85`) -> `https://usekoji.rawdigital.tech`

---

## 1. Pre-Deployment Required Environment Variables (Staging & Production)

```bash
NODE_ENV=production
PORT=3000
DATABASE_URL=postgres://<app_user>:<strong_password>@<pg_host>:5432/koji_saas
REQUIRE_POSTGRES=true
STAFF_SESSION_SECRET=<64-hex-random-secret>
PAYMENT_PROVIDER=xendit # or midtrans
PAYMENT_WEBHOOK_SECRET=<gateway-hmac-secret>
# Optional external providers:
SMTP_HOST=
SMTP_USER=
SMTP_PASS=
S3_ENDPOINT=
S3_BUCKET=
GEMINI_API_KEY=
```

> **Security Note:** Never run the application runtime as PostgreSQL `SUPERUSER` or a role with `BYPASSRLS`; use a least-privilege application role so Row-Level Security (`FORCE ROW LEVEL SECURITY`) is enforced at the database engine layer.

---

## 2. Step-by-Step Staging Cutover & Database Migration Procedure

1. **Snapshot Existing Data:** Back up existing Dokploy volume `data/*.json` and any existing PostgreSQL dump (`pg_dump -Fc`) before starting cutover.
2. **Verify CI Green on `feat/koji-platform-foundation`:** Confirm `.github/workflows/ci.yml` passes:
   - `npm run lint` (`tsc --noEmit`)
   - `npm test` (all 5 backend/security/domain suites)
   - `npm run build` (`vite build`)
   - `postgres:16` job running `npx tsx server/db/postgresRls.test.ts` (verifies migrations `001`–`005` idempotency + non-superuser cross-tenant RLS isolation).
3. **Run Migrations & Dry-Run JSON Import on Staging PostgreSQL:**
   ```bash
   npx tsx server/db/postgresRls.test.ts
   npx tsx server/db/migrateJsonToPostgres.ts --dry-run
   npx tsx server/db/migrateJsonToPostgres.ts
   ```
4. **Verify Health & Infrastructure Status:**
   - `GET /api/health` returns `200 OK`
   - Sign in at `/auth` as `platform_owner` -> visit `/platform` -> `Flags, Quotas & Support` -> confirm `PostgreSQL` status is `CONNECTED` and `REQUIRE_POSTGRES=true`.
5. **Run Smoke Checks Across All 6 Experiences:**
   - `/` (Official Marketing Site — zero tenant leaks, English-only)
   - `/platform` (Tenant 360, 35-Module Entitlements, Billing & Dunning)
   - `/app` (Tenant Back Office Desktop + Tablet)
   - `/builders` (React Flow Rules, dnd-kit Kanban, FullCalendar Roster, Photo Reports)
   - `/enterprise` (Tables, Dispatch, Screens, Storefront, HQ BI, Franchise, PII-Safe Investor Portal)
   - `/rnd` (R&D Studio + `409` Approval Gate + Recipe Sync)
   - `/staff`, `/kiosk`, `/display`, `/?tenant_storefront=1`

---

## 3. Rollback & Disaster Recovery Procedure

1. **Application Rollback (Dokploy):** Redeploy previous known-good commit tag in Dokploy (`Deployments -> Rollback`), keeping database schema intact (all migrations `001`–`005` are strictly additive and backward-compatible).
2. **Database Recovery:** Restore pre-cutover `pg_dump -Fc` snapshot via `pg_restore --clean --if-exists -d $DATABASE_URL backup.dump`.
3. **Emergency Session Revocation:** Rotate `STAFF_SESSION_SECRET` and restart the container to invalidate all active HMAC session cookies immediately.
4. **Audit Verification:** Query `audit_events` table (or `/platform` Audit Center) to verify all privileged mutations and incident timestamps.
