# KOJI — Database Architecture & Multi-Tenancy

## 1. Current Persistence Audit (Honest State)

| Store / Domain | Current Persistence | Multi-Tenant Ready? | Risk |
|---|---|---|---|
| `server/platform/platformStore.ts` | `data/platform-state.json` (plus `001_multi_tenant_foundation.sql` DDL) | Schema ready; SQL queries being wired in Phase 1 | Container rebuild resets ephemeral JSON if unmounted |
| `server/staffAuth.ts` | `data/staff-auth.json` + revocation JSON | Partial (`tenantId` defaulted via env) | Single-instance file lock; needs PostgreSQL `platform_users` + `tenant_memberships` |
| `server/opsStore.ts` | JSON files (`data/ops-*.json`) | No (`tenant_id` not enforced on queries) | Cross-tenant bleed if reused directly across tenants |
| `server/backofficeStore.ts` | JSON files (`data/backoffice-*.json`) | No | Shared mutable file state |
| `server/erpStore.ts` | JSON files (`data/erp-*.json`) | Partial (`branchId` exists, not validated against `tenantId`) | Unverified branch ownership |
| `server/memberStore.ts` | JSON / Firebase Auth | No | Single-tenant member namespace |
| `server/chatStore.ts` | JSON | No | Customer & internal chat domains not yet separated |
| Firestore (`firestore.rules`) | Cloud Firestore | Needs collection-by-collection tenant audit | Schema validation != tenant authorization |

---

## 2. Relational PostgreSQL Architecture

### Migrations
- `server/db/migrations/001_multi_tenant_foundation.sql`: Creates `tenants`, `brands`, `branches`, `platform_users`, `tenant_memberships`, `branch_grants`, `feature_catalog`, `plans`, `plan_features`, `tenant_entitlements`, `audit_events`, `products`, `orders`, `rnd_projects` with Row-Level Security (`app.current_tenant_id`).
- `server/db/migrations/002_leads_and_platform_ops.sql`: Adds `marketing_leads`, `lead_activities`, `tenant_navigation_configs`, `tenant_form_schemas` with indexes and foreign keys.

### Defense-in-Depth Isolation Rules
RLS alone is **never** relied upon as the sole tenant boundary:
1. Application layer resolves `ValidatedTenantContext` from verified server session (`resolveTenantContext()`).
2. Every tenant-owned query explicitly filters `WHERE tenant_id = $1`.
3. `withTenantTransaction(tenantId, fn)` sets transaction-local `SELECT set_config('app.current_tenant_id', $1, true)` so connection pooling (`pg.Pool`) never leaks tenant context across requests.
4. Non-superuser DB role should be used in production so PostgreSQL enforces RLS policies strictly (`FORCE ROW LEVEL SECURITY` in hardening phase).

---

## 3. Staged Migration & Rollback Strategy

1. **Stage A (Phase 1):** Wire `PlatformStore` (tenants, entitlements, leads, R&D projects, builders, audit) to PostgreSQL whenever `DATABASE_URL` is set, with idempotent startup migrations and transparent `storageMode` reporting (`postgres-connected` vs `local-json-fallback`).
2. **Stage B (Phase 2–3):** Provision PostgreSQL database on Dokploy, mount persistent `/app/uploads`, verify backup & restore drill.
3. **Stage C (Phase 7):** Migrate operational domains one-by-one (`staffAuth` → `opsStore` → `backofficeStore` → `erpStore` → `memberStore` → `chatStore`) with record-count + checksum reconciliation before retiring each JSON file. Never drop source files without a verified snapshot backup.
