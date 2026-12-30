# KOJI — Phased Implementation Roadmap

**Execution Principle:** Dependency-aware vertical slices. Every phase preserves working features, maintains backward compatibility, adds automated tests, and passes `tsc --noEmit` + `vite build`.

---

## Critical Path Analysis

1. **Security & Boundary First:** Client-supplied `tenantId` in `/api/rnd/*` and `/api/platform/builders/*` and the lack of URL route separation (`/platform`, `/app`, `/staff`, `/rnd`, `/auth`) block safe multi-portal expansion.
2. **Code-Splitting & Shared Session Context:** Must land in Phase 1 so `/platform`, `/rnd`, `/staff`, and `/app` can grow independently without bloating the public marketing bundle.
3. **Database Durability:** PostgreSQL persistence (`DATABASE_URL` + real SQL repositories in `PlatformStore`) is required before onboarding external production tenants; local JSON remains a documented development/fallback layer only when `DATABASE_URL` is absent.

---

## Phase Breakdown

### Phase 0 — Repository Intelligence & Baseline Audit (`COMPLETED`)
- Verified actual file sizes, routes, stores, tests (`8/8`), `tsc`, and `vite build`.
- Evaluated all 16 reference repositories.
- Authored all 9 required engineering documents in `docs/`.

### Phase 1 — Architecture Foundation, Identity, Route Separation & Lead Inbox (`IN PROGRESS`)
- **Backend:**
  - Add `/api/platform/context` resolving verified actor, `platformRole`, authorized tenant memberships, branches, and active entitlements.
  - Remediate `platformRoutes.ts` so `/api/rnd/*` and `/api/platform/builders/*` resolve `tenantId` from the authenticated caller's verified membership (rejecting cross-tenant spoofing with `403`).
  - Expand `Lead Inbox` API: `GET /api/platform/leads`, `PATCH /api/platform/leads/:id` (status, owner assignment, notes, follow-up history, duplicate email flagging), tenant lifecycle `PATCH /api/platform/tenants/:tenantId/status` (suspend/reactivate/trial/active).
  - Add PostgreSQL migration `002_leads_and_platform_ops.sql` (`marketing_leads`, `lead_activities`, `tenant_navigation_configs`, `tenant_form_schemas`) and wire real SQL persistence in `PlatformStore` when `DATABASE_URL` is configured.
- **Frontend:**
  - Add `PortalSessionContext` (`src/context/PortalSessionContext.tsx`).
  - Refactor `src/App.tsx` with `React.lazy` + `Suspense` route shells for `/auth/*`, `/platform/*`, `/app/*` (with `/backoffice` alias), `/staff/*`, `/rnd/*`, and Tenant Storefront.
  - Build centralized `/auth/*` portal (`AuthPortal.tsx`: Login, Staff Registration Request, Owner Claim, Tenant/Outlet Context Switcher, Active Session Inspector).
  - Build standalone **Platform Superadmin Portal (`/platform/*`)** (`PlatformSuperadminPortal.tsx`: Command Center, Tenant Directory & Tenant 360, Feature Catalog & Entitlement Provisioning with impact preview, **Lead Inbox** wired to live `/api/platform/leads`, Audit Center).
  - Add dedicated `/rnd/*` and `/staff/*` lazy entry shells connected to real backend context.
- **Tests:** Functional, authorization, cross-tenant spoofing denial, entitlement expiry, and Lead Inbox lifecycle tests.

### Phase 2 — Platform Superadmin Deepening (`PLANNED`)
- Plans, modular add-ons, subscription lifecycle, configurable billing records (no fabricated prices), usage & quota limits, release/feature flags, controlled time-bound support access sessions.

### Phase 3 — KOJI R&D Studio Full Lifecycle (`PLANNED`)
- Ingredient Library, Formula Builder (sub-recipes, batch scaling, UOM conversions), Formula Versioning & Side-by-Side Diff, Trial Batch Records, Multi-Evaluator Sensory Scorecard, Shelf-life/Allergen/Packaging compliance, Separation-of-Duties Approval Gate → Production Release.

### Phase 4 — Dynamic Builders & Operational Intelligence (`PLANNED`)
- Kanban Shift Builder (1–4+ shifts, conflict detection, rest rules), Operational Rules Builder, Navigation Builder with role preview, Daily Report Form Builder with conditional logic & immutable submission snapshots, Outlet Activity & Photo Reports.

### Phase 5 — Dedicated Staff Experience (`PLANNED`)
- Mobile/tablet task-first `/staff/*` views: Today, My Shift, Check-in/Check-out + correction request, Checklists, Handover, Stock Opname, Photo Capture, Dedicated POS & KDS modes.

### Phase 6 — Enterprise Operations & Multi-Tenant Storefront (`PLANNED`)
- Table Management, Delivery & Dispatch, Digital Screens, HQ Command Center, Franchise Management, Investor Portal, Multi-Country, Enterprise API Keys & Signed Webhooks, True Multi-Tenant Storefront domain resolution, Kiosk, Customer Display, 3-domain Chat Separation.

### Phase 7 — Data, Security & Reliability Hardening (`PLANNED`)
- Complete migration of legacy JSON stores (`opsStore`, `backofficeStore`, `erpStore`, `memberStore`, `chatStore`) to PostgreSQL + RLS, backup/restore drills, load testing, regression suite, Dokploy production cutover.
