# KOJI SAAS PLATFORM — REMAINING GAPS & INFRASTRUCTURE BLOCKERS

**Branch:** `feat/koji-platform-foundation`  
**Audit Date:** 2026-12-30  
**Policy:** Zero fabricated readiness claims. Every unresolved architectural gap and external infrastructure dependency is explicitly classified below.

---

## 1. Infrastructure & Credential Blockers (`BLOCKED BY INFRASTRUCTURE`)

| ID | Severity | Area | Blocker Description | Exact Verification Gap | Action Required to Unblock |
|---|---|---|---|---|---|
| **BLK-01** | `CRITICAL` | Database / Multi-Tenancy | No `DATABASE_URL` configured; `psql` and `docker` are not installed on local workstation | Migrations `001`–`003`, `schema_migrations` tracking, PostgreSQL RLS `app.current_tenant_id` enforcement, and PG restart persistence could not be executed against a live Postgres engine | Provision PostgreSQL 16 service in Dokploy, set `DATABASE_URL` & `PGSSLMODE` in staging environment, run boot migration test & RLS integration suite |
| **BLK-02** | `HIGH` | Automated Browser E2E | Chrome remote debugging (`DevToolsActivePort`) unavailable on workstation; Playwright not installed | Live DOM rendering, drag-and-drop mouse interaction, FullCalendar click-drag, and console-error audit on authenticated portals (`/platform`, `/app`, `/rnd`, `/staff`, `/builders`, `/enterprise`, `/kiosk`, `/display`) could not run interactively | Install `@playwright/test` (headless Chromium) in CI or enable Chrome remote debugging (`chrome://inspect/#remote-debugging`) |
| **BLK-03** | `HIGH` | Billing & Payments | No payment gateway credentials (Midtrans / Xendit / Stripe) configured | Subscription invoicing, automated dunning/renewal webhooks, and live online QRIS auto-settlement remain unverified; Kiosk & Storefront rely on manual cashier payment verification | Configure sandbox merchant keys & signed webhook secrets, then implement server-side webhook verification + idempotent invoice settlement |
| **BLK-04** | `MEDIUM` | Email / MFA / Transactional Notifications | No SMTP / Resend / Postmark provider configured | Password reset emails, staff invite emails, MFA OTP delivery, and automated lead confirmation emails cannot send externally | Configure SMTP/API credentials in Dokploy Secrets and wire transactional mailer |
| **BLK-05** | `MEDIUM` | Multi-Tenant Custom Domains | Wildcard DNS (`*.usekoji.rawdigital.tech` or tenant custom domains) & Traefik TLS routing not provisioned | Host-based tenant storefront resolution (`src/App.tsx:25`) currently checks `kojispace` or `?tenant_storefront=1` instead of dynamic verified custom domain lookup | Configure wildcard TLS in Dokploy/Traefik and resolve tenant branding dynamically via verified `tenant_storefront_configs.domain` |
| **BLK-06** | `MEDIUM` | Durable File Uploads & Object Storage | Uploads (`uploads/{products,wifi,qris,attendance}`) write to local container disk (`server.ts:39`) | Uploaded menu photos, QRIS images, and attendance proofs are lost if container recreates without persistent Docker volume or S3/R2 storage | Mount persistent volume or migrate uploads to S3/Cloudflare R2 with signed URLs |

---

## 2. Remaining Engineering Gaps (`OPEN` / `PARTIALLY VERIFIED`)

### GAP-01 — Complete PostgreSQL Repository Layer Across All Backend Stores
- **Severity:** `CRITICAL`
- **Affected Experiences:** All 6 Product Experiences
- **Source Files:** `server/platform/platformStore.ts`, `server/platform/ecosystemStore.ts`, `server/staffAuth.ts`, `server/opsStore.ts`, `server/backofficeStore.ts`, `server/erpStore.ts`, `server/memberStore.ts`, `server/chatStore.ts`, `server/knowledgeStore.ts`, `server/notificationsStore.ts`
- **Reproduction Steps:** Inspect `GET /api/platform/health` -> returns `local-json-fallback`; inspect `opsStore.ts`, `backofficeStore.ts`, `erpStore.ts` -> no `pgPool` queries exist yet.
- **Business Impact:** Single-node JSON storage cannot support horizontal scaling, ACID multi-table transactions, or true multi-tenant isolation for legacy POS/Inventory/ERP data.
- **Recommended Fix:** Implement PostgreSQL repository implementations backed by `withTenantTransaction()` (starting with `platformStore`, `ecosystemStore`, `staffAuth`, then `opsStore`, `backofficeStore`, `erpStore`) and add a startup `REQUIRE_POSTGRES=true` production guard.
- **Implementation Status:** `OPEN`
- **Verification Evidence:** Complete store inventory in `docs/KOJI_API_AND_DATABASE_COVERAGE.md`.
- **Classification:** `BLOCKED BY INFRASTRUCTURE`

### GAP-02 — Separate `platform_role` from Tenant `owner` Role
- **Severity:** `CRITICAL` (before multi-tenant commercial launch)
- **Affected Experiences:** Product 1 (Superadmin) & Product 2 (Back Office)
- **Source File & Location:** `server/platform/platformRoutes.ts:88`, `server/staffAuth.ts:64-71`
- **Reproduction Steps:** Any user with `role === 'owner'` receives `capabilities.canAccessPlatform = true` and can list all tenants and leads.
- **Business Impact:** External tenant owners cannot be onboarded safely until `platform_owner` is separated from tenant-level `owner`.
- **Recommended Fix:** Store `platform_role` (`platform_owner` | `platform_admin` | `support_agent` | `tenant_user`) separately from `tenant_memberships` (`tenant_id`, `tenant_role`) in PostgreSQL.
- **Implementation Status:** `OPEN`
- **Verification Evidence:** `docs/KOJI_SECURITY_AUDIT.md` (`SEC-07`).
- **Classification:** `VERIFIED`

### GAP-03 — Partition & Authenticate `/api/live/events` SSE Channel
- **Severity:** `HIGH`
- **Affected Experiences:** Product 2 (Back Office), Product 4 (Customer Display), Product 5 (Storefront)
- **Source File & Location:** `server/liveHub.ts:90-124`, `server/chatStore.ts:212`
- **Reproduction Steps:** Open unauthenticated `GET /api/live/events` and send a customer/staff chat message; payload broadcasts globally to unscoped clients.
- **Business Impact:** Potential eavesdropping on order chat and operational events.
- **Recommended Fix:** Split into authenticated staff/member SSE stream vs sanitized public display/order-tracking stream, and pass `{ tenantId }` scope to every `broadcastLiveEvent` call.
- **Implementation Status:** `OPEN` (`customer_display_updated` scoped in Phase 2; legacy `opsStore`/`backofficeStore`/`chatStore` events still unscoped)
- **Verification Evidence:** `docs/KOJI_SECURITY_AUDIT.md` (`SEC-05`).
- **Classification:** `VERIFIED`

### GAP-04 — Refactor Legacy `BackOffice.tsx` Monolith (414 KB) & Unify Brand Styling
- **Severity:** `MEDIUM`
- **Affected Experiences:** Product 2 (Tenant Back Office `/app`)
- **Source File & Location:** `src/components/backoffice/BackOffice.tsx` (`414,294` bytes), `dist/assets/LegacyTenantAppShell-BSIH2G81.js` (`2,630 kB` raw / `651 kB` gzip)
- **Reproduction Steps:** Run `npm run build`; observe `LegacyTenantAppShell` chunk warning (`> 500 kB`) and mixed legacy visual styles compared to the Clean Orange portals.
- **Business Impact:** Slower initial load on `/app` and higher maintenance complexity for POS/Inventory/HR/Finance tabs.
- **Recommended Fix:** Incrementally split `BackOffice.tsx` tabs into lazy-loaded domain modules (`src/domains/pos`, `inventory`, `finance`, `hr`, `menu`) while preserving all working workflows.
- **Implementation Status:** `OPEN`
- **Verification Evidence:** `vite build` output (`LegacyTenantAppShell-BSIH2G81.js 2,630.39 kB`).
- **Classification:** `VERIFIED`

### GAP-05 — Automated POS Shift-Close Posting to ERP Cashbook & Operational R&D Recipe Sync
- **Severity:** `MEDIUM`
- **Affected Experiences:** Product 2 (Finance / Recipe) & Product 6 (KOJI R&D Studio)
- **Source File & Location:** `server/backofficeStore.ts:872` (`shifts/:id/close`), `server/platform/platformStore.ts:413` (`releaseRndProject`)
- **Reproduction Steps:** Close a POS shift or release an R&D project; shift summary and immutable `releasedSnapshot` persist accurately, but `erpStore.cashbookEntries` and `backofficeStore.recipes` are not yet automatically populated from those events.
- **Business Impact:** Requires manual journal/recipe synchronization between modules until PostgreSQL shared schema unifies these domains.
- **Recommended Fix:** Wire idempotent cross-domain writers during PostgreSQL repository migration.
- **Implementation Status:** `OPEN`
- **Verification Evidence:** `phase2E2e.test.ts` Journey 9 & Journey 12 + source inspection.
- **Classification:** `PARTIALLY VERIFIED`

### GAP-06 — Durable Member Token Revocation & Group Order Host Auth
- **Severity:** `LOW`
- **Affected Experiences:** Product 4 & 5 (Customer Membership & Group Ordering)
- **Source File & Location:** `server/memberStore.ts:85`, `server.ts:546-689`
- **Reproduction Steps:** Restart server after member logout; `inMemoryRevokedHashes` clears.
- **Business Impact:** Minor session/cart hardening gaps.
- **Recommended Fix:** Persist member revoked token hashes to disk/PostgreSQL and require an opaque `hostToken` for group order checkout.
- **Implementation Status:** `OPEN`
- **Verification Evidence:** `docs/KOJI_API_AND_DATABASE_COVERAGE.md` (`DB-F02`) & `docs/KOJI_SECURITY_AUDIT.md` (`SEC-08`).
- **Classification:** `VERIFIED`
