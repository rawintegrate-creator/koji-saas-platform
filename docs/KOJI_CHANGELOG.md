# KOJI — Engineering Changelog

All notable verified changes on `feat/koji-platform-foundation` (branched from `main` @ `34db138`).

---

## [2026-12-30] — Reference-Driven Full Ecosystem Implementation
- **Adopted & Installed Verified MIT Libraries:** `@xyflow/react`, `zod`, `react-hook-form`, `@hookform/resolvers`, `@tanstack/react-query`, `@radix-ui/react-dialog`, `@radix-ui/react-tabs`, `@radix-ui/react-dropdown-menu`, `@fullcalendar/core@6.1.15`, `@fullcalendar/react@6.1.15`, `@fullcalendar/daygrid@6.1.15`, `@fullcalendar/timegrid@6.1.15`, `@fullcalendar/interaction@6.1.15`, `@formkit/auto-animate`.
- **KOJI Motion System & Adopted UI Components:** Created centralized `src/design-system/motion/` calibrated to `KOJI_MASTER_FINAL.md` §28.8 (`80–350ms` + `<MotionConfig reducedMotion="user">`), `src/components/ui/KojiPrimitives.tsx` (Radix UI / shadcn pattern), `src/components/ui/adopted/` (3 React Bits + 3 Magic UI adapted components), and `src/context/QueryProvider.tsx` (`@tanstack/react-query`).
- **Full Backend Ecosystem & Migration 003:** Added `shared/schemas/kojiSchemas.ts`, `server/db/migrations/003_rnd_builders_staff_enterprise.sql`, `server/platform/ecosystemStore.ts`, `server/platform/ecosystemRoutes.ts`, and `server/platform/ecosystemRoutes.test.ts`.
- **All 6 Product Experiences Wired:** Expanded `/platform/*` (Support Tickets, Feature Flags, Quotas, Spotlight KPIs), built full `/rnd/*` (`KojiRndStudioWorkspace`: Portfolio, Ingredient DB, Formula Builder + Batch Scaling, Side-by-Side Diff, Trial Batches with zero stock deduction, Sensory RadarChart, Separation-of-Duties Approval → Controlled Release), built `/builders/*` (React Flow Visual Operational Rules with real server evaluator, dnd-kit Shift Kanban, FullCalendar Staff Roster, Supervisor Photo Reports), upgraded `/staff/*`, and added `/enterprise/*`, `/kiosk`, and `/display` (live tenant-scoped SSE Dual-Screen Customer Display).
- **Governance Ledgers:** Added `docs/KOJI_MASTER_TRACEABILITY_MATRIX.md` and `docs/KOJI_REFERENCE_ADOPTION_LEDGER.md`.
- **Verification:** `25 / 25` automated backend tests pass (`tenantContext`: 8/8, `platformRoutes`: 9/9, `ecosystemRoutes`: 8/8), `tsc --noEmit` 0 errors, `vite build` clean in 3.94s.

## [2026-12-30] — Phase 0 Audit & Phase 1 Architecture Foundation
- **Documentation:** Updated `docs/KOJI_REPOSITORY_AUDIT.md` (with verified line counts, implementation status matrix, and 16-repository evaluation table) and authored `KOJI_TARGET_ARCHITECTURE.md`, `KOJI_IMPLEMENTATION_ROADMAP.md`, `KOJI_DATABASE_AND_TENANCY.md`, `KOJI_AUTH_RBAC_ENTITLEMENTS.md`, `KOJI_API_CONTRACTS.md`, `KOJI_TESTING_STRATEGY.md`, `KOJI_RELEASE_AND_ROLLBACK.md`, and `KOJI_CHANGELOG.md`.
- **Database Migration 002:** Added `server/db/migrations/002_leads_and_platform_ops.sql` (`marketing_leads`, `lead_activities`, `tenant_navigation_configs`, `tenant_form_schemas`).
- **Backend Security & Context:** Added `GET /api/platform/context`, hardened `tenantId` authorization in `server/platform/platformRoutes.ts` (blocking cross-tenant spoofing on `/api/rnd/*` and `/api/platform/builders/*`), added tenant lifecycle status mutations (`PATCH /api/platform/tenants/:tenantId/status`), and expanded Lead Inbox lifecycle (`PATCH /api/platform/leads/:id`, duplicate email flagging, assignment & follow-up notes).
- **Frontend Route Shells & Code-Splitting:** Refactored `src/App.tsx` to use `React.lazy` + `Suspense` across `/auth/*`, `/platform/*`, `/app/*`, `/staff/*`, `/rnd/*`, and Tenant Storefront; added shared `PortalSessionContext`, centralized `/auth/*` portal, standalone `/platform/*` Superadmin Portal (with live Lead Inbox, Tenant 360, Feature Catalog & Entitlement Provisioning, Audit Center), and standalone `/rnd/*` and `/staff/*` portal shells.
- **Automated Tests:** Added `server/platform/platformRoutes.test.ts` testing live Express endpoints, auth denial, cross-tenant rejection, Lead Inbox lifecycle, and tenant suspension.

## [2026-12-29] — Official KOJI Marketing Website (`04c3682` → `ea3a680`)
- Built 20-section English-only, tenant-neutral KOJI SaaS Marketing Website on `usekoji.rawdigital.tech` with iOS-inspired floating header, mega menus, Light/Dark mode, 8 locally stored commercial-licensed hospitality photos, Desktop/Tablet/Smartphone device showcase (10 experiences), 35-module explorer, 10-parameter interactive scope estimator, multi-step Request Demo wired to `POST /api/platform/leads`, KOJI Buddy guided mode, 5 draft legal modals, and Cookie Preference Manager.
- Live-verified on `https://usekoji.rawdigital.tech` (`ea3a680`).

## [2026-12-29] — Initial Platform & Brand Foundation (`ee60e0f` → `231629e`)
- Added `001_multi_tenant_foundation.sql`, `postgresPool.ts`, 35-module `featureCatalog.ts`, `tenantContext.ts` + 8 unit tests, `PlatformControlTab`, `KojiRndStudioTab`, `DynamicBuildersTab`, `KojiDataGrid` (`@tanstack/react-table@8`), Clean Orange `#E85B19` visual tokens, and 9 `docs/brand/` specifications.
