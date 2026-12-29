# KOJI — Engineering Changelog

All notable verified changes on `feat/koji-platform-foundation` (branched from `main` @ `34db138`).

---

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
