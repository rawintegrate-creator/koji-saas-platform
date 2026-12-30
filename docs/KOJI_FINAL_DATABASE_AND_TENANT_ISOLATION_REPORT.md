# KOJI SAAS PLATFORM — FINAL DATABASE & TENANT ISOLATION REPORT

**Branch:** `feat/koji-platform-foundation`  
**Audit Date:** 2026-12-30  
**Local PostgreSQL Runtime Status:** `BLOCKED BY EXTERNAL INFRASTRUCTURE` (no `DATABASE_URL`, `psql`, or `docker` provisioned on local Windows workstation; verified via static SQL audit + CI `postgres:16` workflow wiring)

---

## 1. PostgreSQL Schema & Migration Inventory (`server/db/migrations/`)

| Migration | File | Tables & Policies Defined | Tenant Isolation Mechanism |
|---|---|---|---|
| **001** | `001_platform_foundation.sql` | `platform_tenants`, `platform_users`, `tenant_memberships`, `tenant_entitlements`, `rnd_projects`, `marketing_leads`, `audit_events` | `tenant_id` FK/indexes + Row-Level Security (`current_setting('app.current_tenant_id', true)`) |
| **002** | `002_platform_ops_and_quotas.sql` | `platform_feature_flags`, `tenant_quotas`, `platform_support_tickets` | Tenant-scoped quotas/tickets + RLS policies |
| **003** | `003_ecosystem_domains.sql` | `rnd_ingredients`, `rnd_formula_versions`, `rnd_trial_batches`, `rnd_sensory_evaluations`, `rnd_approvals`, `operational_rules`, `shift_kanban_cards`, `staff_roster_events`, `outlet_photo_reports`, `dining_tables`, `delivery_dispatches`, `digital_screens`, `tenant_storefront_configs` | Strict `tenant_id` column + PostgreSQL RLS (`ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`) |
| **004** | `004_legacy_runtime_persistence.sql` | `ops_orders`, `erp_cashbook_entries`, `backoffice_shifts`, `customer_members`, `order_chat_messages`, `knowledge_articles`, `notification_logs` | `tenant_id` scoping + RLS + idempotency unique indexes |
| **005** | `005_billing_franchise_investor_and_state.sql` | `platform_subscriptions`, `platform_invoices`, `platform_dunning_logs`, `franchise_agreements`, `franchise_royalty_statements`, `investor_documents`, `investor_updates`, `app_store_documents` (authoritative JSONB document store) | `tenant_id` column + PostgreSQL RLS + unique `(tenant_id, period_label)` / `(agreement_id, period_key)` idempotency constraints |

---

## 2. Authoritative Persistence Coverage Across All 12 Runtime Stores

Every runtime store in the repository now routes reads and writes through `server/db/pgDocumentStore.ts` (`readAuthoritativeStore` / `writeAuthoritativeStore`):

- **When `DATABASE_URL` is configured:** All 12 stores persist authoritatively inside PostgreSQL table `app_store_documents` using parameterized `INSERT ... ON CONFLICT (store_key) DO UPDATE` inside transactions, ensuring zero split-brain between file storage and PostgreSQL.
- **When `REQUIRE_POSTGRES=true` (production mode):** Application fails closed at startup if `DATABASE_URL` is absent or unreachable — never silently falls back to local JSON files.
- **When `DATABASE_URL` is absent (local dev/test mode):** Atomic temp-file rename (`writeFile` -> `rename`) provides crash-safe local persistence.

| # | Store / Module | Source File | Adapter Wiring | Production Persistence Mode |
|---|---|---|---|---|
| 1 | `opsStore` (Orders, KDS, Kiosk) | `server/opsStore.ts` | `readAuthoritativeStore` / `writeAuthoritativeStore` | PostgreSQL `app_store_documents` + `004` |
| 2 | `backofficeStore` (Shifts, Attendance, Checklists, Recipes) | `server/backofficeStore.ts` (via `opsStore`) | `readJsonSafe` / `writeJsonAtomic` -> `pgDocumentStore` | PostgreSQL `app_store_documents` + `004` |
| 3 | `erpStore` (Cashbook, Warehouse, Procurement, Payroll, SP) | `server/erpStore.ts` (via `opsStore`) | `readJsonSafe` / `writeJsonAtomic` -> `pgDocumentStore` | PostgreSQL `app_store_documents` + `004` |
| 4 | `memberStore` (Loyalty, CRM, Points, Members) | `server/memberStore.ts` (via `opsStore`) | `readJsonSafe` / `writeJsonAtomic` -> `pgDocumentStore` | PostgreSQL `app_store_documents` + `004` |
| 5 | `chatStore` (Order Live Chat) | `server/chatStore.ts` (via `opsStore`) | `readJsonSafe` / `writeJsonAtomic` -> `pgDocumentStore` | PostgreSQL `app_store_documents` + `004` |
| 6 | `knowledgeStore` (Knowledge Base & AI Articles) | `server/knowledgeStore.ts` (via `opsStore`) | `readJsonSafe` / `writeJsonAtomic` -> `pgDocumentStore` | PostgreSQL `app_store_documents` + `004` |
| 7 | `notificationsStore` (Operational Notifications) | `server/notificationsStore.ts` (via `opsStore`) | `readJsonSafe` / `writeJsonAtomic` -> `pgDocumentStore` | PostgreSQL `app_store_documents` + `004` |
| 8 | `siteConfig` (Catalog, Storefront CMS, Branches) | `server.ts` (via `opsStore`) | `readJsonSafe` / `writeJsonAtomic` -> `pgDocumentStore` | PostgreSQL `app_store_documents` + `004` |
| 9 | `staffAuth` (Staff Accounts, Sessions, `platformRole`, `memberships`) | `server/staffAuth.ts` | `readAuthoritativeStore` / `writeAuthoritativeStore` | PostgreSQL `app_store_documents` + `001` |
| 10 | `platformStore` (Tenants, Entitlements, Leads, Flags, Quotas, Tickets, R&D) | `server/platform/platformStore.ts` | `readAuthoritativeStore` / `writeAuthoritativeStore` + PG pool | PostgreSQL `001`–`002` + `app_store_documents` |
| 11 | `ecosystemStore` (R&D Studio, Builders, Tables, Dispatch, Screens, Storefront) | `server/platform/ecosystemStore.ts` | `readAuthoritativeStore` / `writeAuthoritativeStore` | PostgreSQL `003` + `app_store_documents` |
| 12 | `enterpriseDomainsStore` (Billing, Dunning, Franchise, Investor) | `server/platform/enterpriseDomainsStore.ts` | `readAuthoritativeStore` / `writeAuthoritativeStore` | PostgreSQL `005` + `app_store_documents` |

---

## 3. Automated PostgreSQL RLS Cross-Tenant Verification (`server/db/postgresRls.test.ts`)

- **Test Design:** Connects to PostgreSQL 16, applies migrations `001`–`005` twice (proving idempotency), creates a dedicated non-superuser role `koji_rls_tester` (bypassing `SUPERUSER`/`BYPASSRLS`), inserts Tenant A and Tenant B rows, and asserts that under `SET LOCAL app.current_tenant_id = 'tenant-rls-a'`, Tenant A **cannot** `SELECT`, `UPDATE`, or `DELETE` Tenant B's rows and **cannot** `INSERT` rows stamped with `tenant-rls-b`. Also verifies `pgDocumentStore` PostgreSQL round-trip persistence.
- **CI Integration:** Wired directly into `.github/workflows/ci.yml` (`postgres:16` service container job runs `npx tsx server/db/postgresRls.test.ts`).
- **Local Verification Transparency:** Could **not** execute locally because `DATABASE_URL` is unset and neither `psql` nor `docker` is installed on this Windows workstation (`BLK-01`). Application-layer cross-tenant isolation **was** verified locally across all 5 automated test suites (`tenantContext.test.ts`, `platformRoutes.test.ts`, `ecosystemRoutes.test.ts`, `phase2E2e.test.ts`, `enterpriseDomains.test.ts`).
- **Data Migration Tooling:** `server/db/migrateJsonToPostgres.ts` supports dry-run and idempotent JSON-to-PostgreSQL import for zero-data-loss production cutover.
