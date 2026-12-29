# KOJI — TENANT OWNERSHIP MATRIX & ROUTE INVENTORY

**Branch:** `feat/koji-platform-foundation` (from `origin/main` @ `34db138`)  
**Database Direction:** Staged migration from JSON files + Firestore → **PostgreSQL with Row-Level Security (RLS)**  
**Status:** Verified inventory from static repository scan (29 Dec 2026).

---

## 1. Current Server Persistence Inventory (10 Files in `server/`)

| Module | File Size | Current Storage | Tenant Isolation | Action |
|---|---:|---|---|---|
| `server.ts` | ~25 KB | `data/site-config.json`, `/uploads/*` | None (global config) | Scope config & uploads by `tenant_id` |
| `server/staffAuth.ts` | 38 KB | `data/staff-accounts.json`, `staff-revoked-tokens.json` | Hard-coded `OWNER_BOOTSTRAP_EMAILS` (`:66`) | Migrate to `platform_users` + `tenant_memberships` |
| `server/opsStore.ts` | 33 KB | `data/ops-orders.json`, `group-orders.json` | None | Migrate to `orders` / `order_items` (RLS) |
| `server/memberStore.ts` | 41 KB | `data/members.json`, `member-revoked-tokens.json`, `point-adjustments.json` | None | Migrate to `customers` + `loyalty_ledger` (RLS) |
| `server/backofficeStore.ts` | 44 KB | `data/backoffice-state.json` | `branchId` without tenant check | Migrate to `attendance`, `checklists`, `shift_registers` (RLS) |
| `server/erpStore.ts` | 118 KB | `data/*.json` (employees, shifts, payroll, stock, PO, cashbook, SP) | `branchId` defaults | Migrate domain-by-domain to Postgres (RLS) |
| `server/chatStore.ts` | 10 KB | `data/chat-messages.json` | None | Migrate to `conversations` / `messages` (RLS) |
| `server/knowledgeStore.ts` | 100 KB | `data/knowledge-*.json` | None | Scope knowledge articles & AI logs by `tenant_id` |
| `server/notificationsStore.ts` | 16 KB | `data/notification-*.json` | None | Scope configs & history by `tenant_id` |
| `server/liveHub.ts` | 3 KB | In-memory SSE hub | Broadcasts globally | Partition SSE channels by `tenantId:branchId` |

---

## 2. Hard-Coded Owner Allowlist Finding

- **File:** `server/staffAuth.ts:66`
- **Finding:** `OWNER_BOOTSTRAP_EMAILS` contains 3 literal emails (`kojispace@gmail.com`, `adhibbagusnf009@gmail.com`, `cultureterate@gmail.com`) checked in 13+ places for owner privileges.
- **Safe Migration Plan:** Keep temporarily intact until `tenant_memberships` is seeded in Postgres with the `KOJI SPACE` owner membership row; then switch checks to `resolveRequestContext()` and remove the hard-coded set.

---

## 3. Target Entity Ownership Matrix (PostgreSQL)

Every tenant-owned table enforces `tenant_id UUID NOT NULL REFERENCES tenants(id)` plus PostgreSQL Row-Level Security (`app.current_tenant_id`).

| Entity / Domain | Postgres Table(s) | Scope | Required Entitlement Key |
|---|---|---|---|
| Platform / Tenant Lifecycle | `tenants`, `brands`, `branches`, `platform_users` | Platform | `platform.superadmin` |
| Identity & Access | `tenant_memberships`, `branch_grants` | Tenant / Branch | `core.identity` |
| Feature Catalog & Entitlements | `feature_catalog`, `plans`, `plan_features`, `tenant_entitlements` | Platform → Tenant | `platform.superadmin` |
| Audit Trail | `audit_events` | Platform / Tenant | Append-only |
| Menu & Storefront | `products`, `categories`, `site_configs` | Tenant / Branch | `menu.management`, `storefront.ecommerce` |
| POS & Orders | `orders`, `order_items`, `cashier_shifts` | Tenant / Branch | `pos.cashier`, `orders.management` |
| Inventory & Warehouse | `inventory_items`, `stock_movements`, `purchase_orders` | Tenant / Branch | `inventory.management`, `procurement` |
| Recipe & KOJI R&D | `recipes`, `rnd_projects`, `rnd_formula_versions` | Tenant | `recipe.costing`, `rnd.product_development` |
| Workforce & Payroll | `employees`, `shifts`, `attendance_records`, `payroll_runs` | Tenant / Branch | `hr.employee`, `workforce.scheduling`, `payroll.compensation` |
| Finance & Accounting | `accounts`, `journal_entries`, `cashbook_entries` | Tenant / Branch | `finance.accounting` |
| CRM & Unified Inbox | `customers`, `loyalty_ledger`, `conversations`, `messages` | Tenant | `crm.loyalty`, `support.live_chat` |

---

## 4. Staged Migration Sequence (Zero Big-Bang Cutover)

1. **Foundation (Current Commit):** SQL migration `001_multi_tenant_foundation.sql`, `featureCatalog.ts`, `tenantContext.ts`, `auditLog.ts`, automated negative isolation tests.
2. **Auth & Membership:** Wire `tenantContext` middleware into `server.ts` alongside existing `staffAuth.ts`; seed `KOJI SPACE` tenant + owner membership.
3. **Reference Vertical Slice:** Migrate `products` + `orders` to Postgres with RLS + dual-read verification.
4. **Domain-by-Domain Cutover:** `inventory` → `workforce/payroll` → `finance` → `crm/chat` → `knowledge/AI` → `rnd`.
5. **Retire JSON Stores:** Only after reconciliation checks pass and backup/restore drill is verified.
