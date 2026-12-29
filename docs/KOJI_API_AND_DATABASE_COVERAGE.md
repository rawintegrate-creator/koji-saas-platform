# KOJI SAAS PLATFORM — API & DATABASE COVERAGE AUDIT

**Branch:** `feat/koji-platform-foundation`  
**Audit Date:** 2026-12-30  
**Runtime Database Probe Result:** `DATABASE_URL` **NOT SET**; `psql` **NOT INSTALLED**; `docker` **NOT INSTALLED**. Live PostgreSQL execution is **`BLOCKED BY INFRASTRUCTURE`**.

---

## 1. PostgreSQL Migration Audit (`001` – `003`)

| Migration File | Tables & Objects | Idempotency Status | RLS & Tenant Scoping | Indexes & Constraints | Classification |
|---|---|---|---|---|---|
| `server/db/migrations/001_multi_tenant_foundation.sql` | `tenants`, `brands`, `branches`, `platform_users`, `tenant_memberships`, `branch_grants`, `feature_catalog`, `plans`, `plan_features`, `tenant_entitlements`, `audit_events`, `products`, `orders`, `rnd_projects` | **FIXED_IN_PHASE_2:** Previously failed on 2nd boot due to bare `CREATE POLICY`; now guarded by `pg_policies` check + `schema_migrations` table in `postgresPool.ts` | `ENABLE ROW LEVEL SECURITY` + `USING` & `WITH CHECK` policies on all 7 tenant-owned tables (`app.current_tenant_id`) | Unique keys (`slug`, `(tenant_id, sku)`, `(tenant_id, idempotency_key)`), FK `ON DELETE RESTRICT/CASCADE`, 8 tenant-scoped indexes added in Phase 2 | **PARTIALLY VERIFIED** (Static SQL audit passed; live PG execution `BLOCKED BY INFRASTRUCTURE`) |
| `server/db/migrations/002_leads_and_platform_ops.sql` | `marketing_leads`, `lead_activities`, `tenant_navigation_configs`, `tenant_form_schemas` | Idempotent (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `DO $$ IF NOT EXISTS` policy guard) | RLS enabled on `tenant_navigation_configs`, `tenant_form_schemas`; `marketing_leads` is platform-global | `idx_marketing_leads_email`, `idx_marketing_leads_status_created`, `idx_lead_activities_lead`; `duplicate_of` self-FK | **PARTIALLY VERIFIED** (Live PG runtime `BLOCKED BY INFRASTRUCTURE`) |
| `server/db/migrations/003_rnd_builders_staff_enterprise.sql` | `rnd_ingredients`, `rnd_formula_versions`, `rnd_trial_batches`, `rnd_sensory_evaluations`, `rnd_approvals`, `operational_rules`, `operational_rule_executions`, `outlet_photo_reports`, `staff_roster_entries`, `enterprise_tables`, `enterprise_deliveries`, `enterprise_screens`, `tenant_storefront_configs`, `customer_display_states`, `platform_support_tickets`, `platform_feature_flags`, `platform_quotas` | **FIXED_IN_PHASE_2:** Added 8 previously missing tables, 12 tenant-scoped indexes, and idempotent RLS `DO $$` block | **FIXED_IN_PHASE_2:** Header previously claimed RLS while omitting policies; now enforces `ENABLE ROW LEVEL SECURITY` + `USING`/`WITH CHECK` on all 14 tenant-owned tables | `CHECK` constraints on sensory scores (`1..5`), rollout percentage (`0..100`), table seats (`>=1`), fees (`>=0`), unique `(tenant_id, code)` | **PARTIALLY VERIFIED** (Live PG runtime `BLOCKED BY INFRASTRUCTURE`) |
| `server/db/postgresPool.ts` | `getPgPool()`, `runPlatformMigrations()`, `withTenantTransaction()` | **FIXED_IN_PHASE_2:** Added `schema_migrations` table + per-file `BEGIN/COMMIT/ROLLBACK` transaction boundary | `withTenantTransaction` executes `set_config('app.current_tenant_id', $1, true)` inside transaction | Pool max `10`, connect timeout `5000ms`, optional SSL via `PGSSLMODE=require` | **PARTIALLY VERIFIED** (Live PG runtime `BLOCKED BY INFRASTRUCTURE`) |

---

## 2. Persistence Reality Inventory — Every Backend Store Traced

> **Honesty Disclosure:** Migration SQL files exist and are ready for PostgreSQL provisioning, **but application reads and writes have NOT yet been switched from JSON files to PostgreSQL queries** (except dual-write on `PlatformStore.createLead`).

| Store Module | Actual Persistence Backing | Frontend / API Consumers | Concurrency & Atomic Write Safety | Multi-Tenant Partitioned? | Durable PostgreSQL Status |
|---|---|---|---|---|---|
| `server/platform/platformStore.ts` | Local JSON `data/platform-state.json` (+ PG dual-write on `createLead` only) | `PlatformSuperadminPortal`, `PortalSessionContext`, `KojiRndStudioWorkspace`, `DynamicBuildersTab`, `KojiOfficialMarketingSite` | In-memory cache + `fs.writeFile` (not atomic rename, single-process safe only) | **YES** (scoped by `tenantId`) | **NOT_MIGRATED** (DDL ready in `001`/`002`; repository queries not yet wired) |
| `server/platform/ecosystemStore.ts` | Local JSON `data/ecosystem-state.json` | `KojiRndStudioWorkspace`, `DynamicBuildersWorkspace`, `EnterpriseOperationsWorkspace`, `StaffPortalShell`, `KioskDisplayPortal`, `PlatformSuperadminPortal` | In-memory cache + `fs.writeFile` (single-process safe only) | **YES** (scoped by `tenantId`) | **NOT_MIGRATED** (DDL ready in `003`; repository queries not yet wired) |
| `server/staffAuth.ts` | Local JSON `data/staff-accounts.json` & `data/staff-revoked-tokens.json` | `AuthPortal`, `PortalSessionContext`, `BackOffice.tsx`, all staff-authenticated endpoints | Atomic temp-file + `fs.rename` | **NO** (defaults caller `tenantId` to `tenant-koji-space`; `platform_users`/`tenant_memberships` PG tables unused) | **NOT_MIGRATED** |
| `server/opsStore.ts` | Local JSON `data/ops-orders.json`, `data/group-orders.json`, updates `data/site-config.json` & `data/members.json` | `LegacyTenantAppShell` (Checkout, TrackOrders, POS, KDS), `KioskDisplayPortal` (wired in Phase 2), `BackOffice.tsx` | Serialized via `withOpsLock` mutex + atomic rename; duplicate order ID guarded | **NO** (single global order file, max `1,000` retained orders) | **NOT_MIGRATED** |
| `server/backofficeStore.ts` | Local JSON `data/backoffice-state.json`, reads `data/ops-orders.json`, exports/restores `data/backups/` | `BackOffice.tsx` (Warehouse, Recipes, Attendance, Checklists, Shifts, QR Tables, Issues, Backup/Restore) | Atomic temp-file + `fs.rename`; lacks cross-request lock on collection `PUT` | **NO** (single-tenant state blob) | **NOT_MIGRATED** |
| `server/erpStore.ts` | Local JSON `data/erp-state.json` | `BackOffice.tsx` (HR Employees, Shift Schedules, Payroll, Blind Stock Audits, Central Warehouse, Transfers, Suppliers, POs, Cashbook, Automation Alerts) | Atomic temp-file + `fs.rename`; reversal-based immutable cashbook | **NO** (single-tenant ERP blob) | **NOT_MIGRATED** |
| `server/memberStore.ts` | Local JSON `data/members.json` + in-memory `inMemoryRevokedHashes` (`Map`, line 85) | `LegacyTenantAppShell` (Member Auth, Loyalty, Dashboard), `BackOffice.tsx` (CRM/Members) | Serialized via `withMemberLock` + atomic rename; **member revoked tokens reset on restart** (in-memory only!) | **NO** (single-tenant member list) | **NOT_MIGRATED** |
| `server/chatStore.ts` | Local JSON `data/chat-messages.json` | `ChatSupportView`, `BackOffice.tsx` (Order Chat) | Atomic temp-file + `fs.rename`; idempotent via `clientMsgId` | **NO** (keyed by `orderId` globally) | **NOT_MIGRATED** |
| `server/knowledgeStore.ts` | Local JSON `data/knowledge-*.json` | `LandingKnowledgeWidget`, `MemberGuideView`, `BackOffice.tsx` (Knowledge Base / AI Assist) | Atomic write | **NO** | **NOT_MIGRATED** |
| `server/notificationsStore.ts` | Local JSON `data/notifications-*.json` | `BackOffice.tsx`, `chatStore.ts`, `liveHub.ts` | Atomic write | **NO** | **NOT_MIGRATED** |
| `server.ts` (`site-config`, `groupOrders`) | `data/site-config.json`, `data/group-orders.json`, disk `uploads/{products,wifi,qris,attendance}` | Public Storefront, Menu/CMS, Group Orders, Image Uploads | `groupOrders` held in process `Map` synced to JSON; uploads stored on local filesystem (ephemeral on container redeploy without volume mount) | **NO** | **NOT_MIGRATED** |

---

## 3. Database & Consistency Findings

### Finding DB-F01 — Legacy Stores Remain Single-Tenant JSON Files
- **Severity:** `CRITICAL`
- **Affected Product Experiences:** Product 2 (Back Office), Product 4 (Kiosk), Product 5 (Public Storefront)
- **Source File & Location:** `server/opsStore.ts:172-175`, `server/backofficeStore.ts:288-289`, `server/erpStore.ts:555`, `server/memberStore.ts`, `server/chatStore.ts:44-45`
- **Reproduction Steps:** Provision a second tenant via `POST /api/platform/tenants`, then place an order via `POST /api/ops/orders` or read `GET /api/backoffice/state`. Both tenants see the same `ops-orders.json` and `backoffice-state.json`.
- **Business Impact:** Prevents onboarding multiple independent paying F&B tenants onto a single shared production instance until legacy stores migrate to PostgreSQL with `tenant_id` + RLS.
- **Recommended Fix:** Provision PostgreSQL on Dokploy, implement PG repository adapters using `withTenantTransaction(tenantId, ...)` for `platformStore`, `ecosystemStore`, `staffAuth`, `opsStore`, `backofficeStore`, and `erpStore` before multi-tenant commercial go-live.
- **Implementation Status:** `OPEN` (Migrations `001`–`003` hardened in Phase 2; runtime PG adapter migration pending provisioned `DATABASE_URL`)
- **Verification Evidence:** Code inspection of all 10 store modules + `GET /api/platform/health` returning `"storageMode": "local-json-fallback"`.
- **Classification:** `BLOCKED BY INFRASTRUCTURE`

### Finding DB-F02 — Member Session Revocation Uses In-Memory Map Only
- **Severity:** `MEDIUM`
- **Affected Product Experiences:** Product 4 & 5 (Customer Membership)
- **Source File & Location:** `server/memberStore.ts:85` (`const inMemoryRevokedHashes = new Map<string, number>()`)
- **Reproduction Steps:** Customer logs out via `POST /api/members/logout`, then server process restarts; previously revoked member cookie token would pass signature check if replayed before 7-day expiry.
- **Business Impact:** Logout revocation for customer sessions is lost across server restarts (unlike `staffAuth.ts`, which persists revoked tokens to `data/staff-revoked-tokens.json`).
- **Recommended Fix:** Persist revoked member token hashes to PostgreSQL (`revoked_sessions` table) or atomic JSON file matching `staffAuth.ts`.
- **Implementation Status:** `OPEN`
- **Verification Evidence:** Direct source inspection of `server/memberStore.ts:85`.
- **Classification:** `VERIFIED`

### Finding DB-F03 — `PlatformStore` & `EcosystemStore` Writes Not Atomic Rename
- **Severity:** `MEDIUM`
- **Affected Product Experiences:** Product 1 (Superadmin), Product 2 (Builders/Enterprise), Product 6 (R&D Studio)
- **Source File & Location:** `server/platform/platformStore.ts:226-229`, `server/platform/ecosystemStore.ts:436-440`
- **Reproduction Steps:** Concurrent writes to `platform-state.json` or `ecosystem-state.json` or sudden process crash mid-write can truncate JSON without temp-file atomic rename.
- **Business Impact:** Risk of state file corruption under concurrent load while running in JSON fallback mode.
- **Recommended Fix:** Replace JSON fallback with PostgreSQL transactions (preferred), or reuse `writeJsonAtomic()` + async write mutex until PG is active.
- **Implementation Status:** `OPEN`
- **Verification Evidence:** Source inspection (`fs.writeFile` directly on target file path).
- **Classification:** `VERIFIED`

### Finding DB-F04 — Order-to-Finance Cashbook Auto-Sync Gap
- **Severity:** `MEDIUM`
- **Affected Product Experiences:** Product 2 (Tenant Back Office — POS & Finance)
- **Source File & Location:** `server/opsStore.ts:575-695`, `server/backofficeStore.ts:228-280`, `server/erpStore.ts:1628`
- **Reproduction Steps:** Complete & mark an order `paid` via `PATCH /api/ops/orders/:id`. Observe `GET /api/ops/summary` (Z-Report) and `GET /api/backoffice/shifts` (`activeShiftStats.qrisSales` / `totalSales`) update immediately and accurately, AND `site-config.json` product stock decrements accurately (`25 -> 23`), **but** `erpStore`'s `cashbookEntries` (`GET /api/erp/state`) does NOT automatically append a `sales_income` entry upon individual POS order payment (requires manual cashbook entry or shift reconciliation posting).
- **Business Impact:** Z-Report and Shift Register reconcile accurately in real time, while ERP Cashbook reflects manual/payroll/PO postings rather than automated per-order sales sync.
- **Recommended Fix:** Emit an idempotent `sales_income` ledger posting to `erpStore` / PostgreSQL `cashbook_entries` upon shift close (`POST /api/backoffice/shifts/:id/close`) referencing the closed `shiftId`.
- **Implementation Status:** `OPEN`
- **Verification Evidence:** Verified in `phase2E2e.test.ts` Journey 9 (stock `25 -> 23`, Z-Report revenue `80000`, Shift `qrisSales: 80000`) + direct source inspection of `erpStore.ts`.
- **Classification:** `PARTIALLY VERIFIED`
