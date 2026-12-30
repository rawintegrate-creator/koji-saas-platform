# KOJI — Repository Intelligence & Baseline Audit

**Date:** 2026-12-30  
**Repository:** `https://github.com/rawintegrate-creator/koji-saas-platform`  
**Active Branch:** `feat/koji-platform-foundation` (branched from `origin/main` @ `34db138`; current HEAD `ea3a680`)  
**Product Specification:** `KOJI_MASTER_FINAL.md` (v3.0 Final Consolidated Baseline)

---

## 1. Baseline Verification Results (Executed 2026-12-30)

| Check | Command | Result | Details |
|---|---|---|---|
| Unit / Isolation Tests | `npx tsx server/platform/tenantContext.test.ts` | **PASS** | `8 / 8` tenant isolation & entitlement precedence tests passed |
| TypeScript Check | `npm run lint` (`tsc --noEmit`) | **PASS** | `0` errors |
| Production Build | `npm run build` (`vite build`) | **PASS** | Built in `3.98s`; `dist/assets/index-C0ymPlbc.js` is **3,811.98 kB** (`990.73 kB` gzip) — single monolithic chunk requiring route-level `React.lazy` splitting |

---

## 2. Actual Repository Structure & Component Inventory

### Frontend Entry & Routing (`src/`)
- `src/App.tsx` (312 lines): Host-aware switch between `KojiOfficialMarketingSite` (default/`usekoji.rawdigital.tech`), `BackOfficeView` (`/backoffice`, `/staff`, `/admin`), and tenant storefront (`kojispace` host / `?tenant_storefront=1`). Lacks dedicated URL routing for `/auth/*`, `/platform/*`, `/app/*`, `/staff/*`, `/rnd/*` and lacks `React.lazy` code-splitting.
- `src/components/marketing/` (13 files): Complete 20-section English-only tenant-neutral KOJI SaaS acquisition website (`KojiOfficialMarketingSite.tsx`, `MarketingHeader.tsx`, `MarketingHero.tsx`, `DeviceShowcaseSection.tsx`, `ModuleExplorerSection.tsx`, `DynamicBuildersSection.tsx`, `OperationalWorkflowsSection.tsx`, `PricingEstimatorSection.tsx`, `RequestDemoSection.tsx`, `KojiBuddyWidget.tsx`, `MarketingOverlays.tsx`, `MarketingThemeContext.tsx`, `marketingData.ts`).
- `src/components/backoffice/` (33 files):
  - `BackOffice.tsx` (**8,969 lines** verified) — monolithic workspace hosting legacy tabs + newly wired platform/R&D/builder tabs.
  - `PlatformControlTab.tsx` (361 lines) — talks to `/api/platform/*`, TanStack Table v8 catalog, tenant create, entitlement override, audit viewer; embedded inside Back Office rather than standalone `/platform`.
  - `DynamicBuildersTab.tsx` (385 lines) — `@dnd-kit/sortable` nav order + basic form field list on `/api/platform/builders/*`; currently hardcodes `'tenant-koji-space'`.
  - `KojiRndStudioTab.tsx` (278 lines) — Recharts HPP vs Target Price bar chart + create/release on `/api/rnd/projects`; currently hardcodes `'tenant-koji-space'`.
  - Existing domain modules: `PosConsole.tsx`, `KdsOrdersBoard.tsx`, `KdsOrderDrawer.tsx`, `AttendanceTab.tsx`, `ChecklistJobdeskTab.tsx`, `FinanceAutomationTabs.tsx`, `HrSuiteTabs.tsx`, `StockProcurementTabs.tsx`, `WarehouseRecipeTab.tsx`, `WarningLettersTab.tsx`, `StaffManagementTab.tsx`, `GrowthFlywheelTab.tsx`, `KnowledgeBaseTab.tsx`, `OrderChatPanel.tsx`, `ShiftRegisterPanel.tsx`, `ShiftReportPanel.tsx`, `StaffPortalAuthGate.tsx`, `CommandCenter.tsx`, `CommandPalette.tsx`.
- `src/components/app/` (12 files): `BackOfficeView.tsx` (2,705 lines), `HomeView.tsx`, `CatalogView.tsx`, `BundleView.tsx`, `CartCheckoutView.tsx`, `OrderModeViews.tsx`, `TrackOrdersView.tsx`, `LoyaltyView.tsx`, `MyKojiView.tsx`, `SupportGuideWifiSettings.tsx`, `MemberAssistantPanel.tsx`, `AssetLibraryView.tsx`.
- `src/components/public/` (4 files): `KojiFrontLanding.tsx` (Three.js 3D tenant storefront), `LandingView.tsx`, `AuthView.tsx`, `MemberOnboardingModal.tsx`.

### Backend API & Persistence (`server.ts`, `server/`)
- `server.ts` (789 lines): Express 4 server registering all route modules, file upload handlers, group orders, site-config, reverse geocoding, and SPA fallback.
- `server/staffAuth.ts` (1,086 lines): Cookie + Bearer HMAC-SHA256 session auth, PBKDF2 password hashing, owner claim, registration approval queue, role updates. Persists to `data/staff-auth.json` + token revocation file. Production fails closed without 32+ char `STAFF_SESSION_SECRET`.
- `server/platform/platformRoutes.ts` (319 lines) & `server/platform/platformStore.ts` (472 lines): Exposes `/api/platform/*` and `/api/rnd/*` including `POST /api/platform/leads`. Persists to `data/platform-state.json` even when `DATABASE_URL` is checked (SQL queries not yet wired into `PlatformStore`).
- `server/db/migrations/001_multi_tenant_foundation.sql` (198 lines) & `server/db/postgresPool.ts` (68 lines): PostgreSQL DDL with RLS policies (`app.current_tenant_id`) on 7 tenant-owned tables (`brands`, `branches`, `tenant_memberships`, `tenant_entitlements`, `products`, `orders`, `rnd_projects`).
- Legacy JSON / Firestore operational stores: `opsStore.ts`, `backofficeStore.ts`, `erpStore.ts`, `memberStore.ts`, `chatStore.ts`, `knowledgeStore.ts`, `notificationsStore.ts`, `liveHub.ts` (SSE partitioned by `tenantId` & `branchId`).

---

## 3. Feature Implementation Matrix (Honest Status Classification)

States used per Section 1.3: `IMPLEMENTED` | `PARTIALLY_IMPLEMENTED` | `UI_ONLY` | `BLOCKED` | `NOT_IMPLEMENTED`.

| Experience / Capability | Status | Evidence & Verified Gaps |
|---|---|---|
| KOJI Official Marketing Website (`usekoji.rawdigital.tech`) | `IMPLEMENTED` | 20 sections, English-only, zero tenant leaks, Light/Dark, 35-module explorer, Desktop/Tablet/Smartphone showcase, 10-param scope estimator, live `POST /api/platform/leads` verified |
| Centralized Auth & Identity (`/auth/*`) | `PARTIALLY_IMPLEMENTED` | `staffAuth.ts` handles login/register/claim-owner/sessions; missing standalone `/auth/*` portal, password reset flow, MFA, active session management, tenant/outlet selection |
| Experience 1: Platform Superadmin (`/platform/*`) | `PARTIALLY_IMPLEMENTED` | `PlatformControlTab.tsx` exists inside Back Office; missing standalone `/platform` shell, Tenant 360, suspend/reactivate, Lead Inbox UI + status/notes/assignment, Billing/Plans UI, Quotas, Feature Flags |
| Experience 2: Tenant Back Office (`/app/*`) | `PARTIALLY_IMPLEMENTED` | Working POS, KDS, Attendance, Checklist, Finance, HR, Stock, Procurement, Warehouse, Recipe, SP, Loyalty, Chat; missing standalone `/app` shell, multi-tenant scoping across legacy stores, Menu & Pricing Studio versioning, Photo Reports, Table Mgmt, Delivery Dispatch, Digital Screens, HQ Command, Franchise, Investor Portal |
| Dynamic Builders (Shift, Rules, Nav, Form) | `PARTIALLY_IMPLEMENTED` | `DynamicBuildersTab.tsx` persists basic nav order & form fields; missing Kanban Shift Builder (1–4+ shifts), Operational Rules Builder, role-preview navigation, conditional form logic, historical snapshots |
| Experience 3: KOJI R&D Studio (`/rnd/*`) | `PARTIALLY_IMPLEMENTED` | `KojiRndStudioTab.tsx` creates/lists/releases basic projects; missing standalone `/rnd` portal, Ingredient Library, Formula Builder with sub-recipes/scaling, Versioning & Diff, Trial Batch Records, Sensory Scorecard, Compliance/Packaging, multi-role approval workflow |
| Experience 4: Dedicated Staff Experience (`/staff/*`) | `NOT_IMPLEMENTED` | Staff currently reuse desktop Back Office; no dedicated mobile/tablet `/staff/*` portal |
| Experience 5: Multi-Tenant Customer & Storefront | `PARTIALLY_IMPLEMENTED` | Working single-tenant storefront, cart, checkout, loyalty, QR, chat; missing multi-tenant domain resolution, Kiosk mode, dual-screen Customer Display, 3-domain chat separation |
| PostgreSQL Production Persistence + RLS | `PARTIALLY_IMPLEMENTED` | `001_multi_tenant_foundation.sql` + `postgresPool.ts` exist; `DATABASE_URL` not yet provisioned on VPS; `PlatformStore` and legacy stores still persist to JSON files |

---

## 4. Technical Debt & Risk Register

| Severity | Area | Verified Finding | Remediation Phase |
|---|---|---|---|
| **P0** | Cross-Tenant Context Bug | `platformRoutes.ts` reads `req.query.tenantId` / `req.body.tenantId` on `/api/rnd/*` and `/api/platform/builders/*` instead of resolving caller-verified tenant context | **Phase 1 (Immediate)** |
| **P0** | Ephemeral Container JSON Storage | Live `usekoji-app` stores `data/platform-state.json` inside container without PostgreSQL or persistent volume | **Phase 1 / Phase 7** |
| **P0** | Legacy Stores Single-Tenant | `opsStore`, `backofficeStore`, `erpStore`, `memberStore`, `chatStore` lack server-side `tenantId` + `branchId` enforcement | **Phase 1 → Phase 7** |
| **P1** | Monolithic Initial Bundle | `dist/assets/index-*.js` is 3.81 MB because marketing, Back Office (8,969 lines), and Three.js load eagerly together | **Phase 1 (Immediate)** |
| **P1** | Monolithic `BackOffice.tsx` | 8,969-line component creates high regression risk during feature development | **Phase 1 → Phase 4** |
| **P1** | Hardcoded `'tenant-koji-space'` in Tabs | `KojiRndStudioTab`, `DynamicBuildersTab`, `PlatformControlTab` default to `'tenant-koji-space'` instead of active workspace context | **Phase 1 (Immediate)** |
| **P2** | Dual Lockfiles (`package-lock.json` + `bun.lock`) | Risk of dependency drift between package managers | Standardize on `npm` / `package-lock.json` |

---

## 5. Mandatory Reference Repository Evaluation Table

| # | Repository | Relevant Capabilities | Why Relevant to KOJI | Existing KOJI Equivalent | Recommended Adoption | Integration Risks | Decision |
|---|---|---|---|---|---|---|---|
| 1 | `shadcn-ui/ui` | Accessible copy-owned UI primitives & patterns | Enterprise forms, dialogs, tabs, sheets, tables across 6 portals | Custom Tailwind components + `KojiDataGrid` | Adopt component patterns & shared `src/components/ui/` primitives selectively | Style drift if mixed with legacy CSS | **ADOPT PATTERNS** |
| 2 | `radix-ui/primitives` | Accessible focus traps, popovers, dialogs, dropdowns | Complex enterprise overlays (Tenant 360 drawers, mega menus, modals) | Custom modal/overlay handlers | Add selectively when building complex menus/dialogs in Phases 2–4 | Bundle overhead if installed wholesale | **DEFER / SELECTIVE** |
| 3 | `TanStack/table` | Headless sorting, filtering, pagination, column visibility | Tenant Directory, Lead Inbox, Feature Catalog, Audit Logs, Inventory Grids | **Already installed (`@tanstack/react-table@8.21.3`)** via `KojiDataGrid.tsx` | Expand `KojiDataGrid` across Superadmin, R&D & Back Office tables | v9 breaking changes (keep pinned at v8) | **ADOPTED (EXPAND)** |
| 4 | `TanStack/query` | Server-state caching, invalidation, optimistic updates, retries | Multi-portal API state (`/platform`, `/app`, `/rnd`, `/staff`) | Manual `useEffect` + `useState` fetches | Evaluate/adopt in Phase 2 when portals grow multi-view data dependencies | Boilerplate if mixed half-way with `KojiContext` | **DEFER TO PHASE 2** |
| 5 | `react-hook-form/react-hook-form` | Performant uncontrolled form state & field arrays | Formula Builder, Dynamic Form Builder, Tenant Onboarding, Menu Studio | Controlled `useState` forms | Adopt for complex multi-field forms (R&D Formula Builder & Menu Studio) | React 19 peer check required before install | **DEFER TO PHASE 3** |
| 6 | `colinhacks/zod` | Runtime TypeScript schema validation (frontend + backend) | Shared API request/response contracts, dynamic form validation, safe env parsing | Manual `String(req.body?.x)` checks | Install `zod` in Phase 1/2 for shared backend/frontend API contracts | Minimal risk; tiny footprint | **RECOMMEND ADOPTION** |
| 7 | `motiondivision/motion` | Layout animations, springs, AnimatePresence, reduced-motion | Floating glass header, device showcase, drawer transitions | **Already installed (`motion@12.23.24`)** | Keep as single animation engine; enforce restrained enterprise timing | Heavy animation on POS/KDS forbidden | **ADOPTED** |
| 8 | `DavidHDev/react-bits` | Interactive UI micro-patterns & visual storytelling | Marketing polish & subtle enterprise micro-interactions | Custom CSS + `motion` | Extract isolated patterns only where UX benefits; never install blindly | Decorative bloat hurts enterprise density | **PATTERN REFERENCE ONLY** |
| 9 | `magicuidesign/magicui` | SaaS marketing sections, animated flow beams, bento grids | Architecture flow diagrams & marketing visuals | Custom `OperationalWorkflowsSection` + `motion` | Reference for animated workflow connections only | Risk of generic startup look if overused | **PATTERN REFERENCE ONLY** |
| 10 | `recharts/recharts` | Declarative responsive SVG charts | Executive analytics, R&D HPP vs Margin charts, quota consumption | **Already installed (`recharts@3.11.3`)** | Standardize all charts on Recharts with KOJI analytics palette | Needs accessible text/table fallback | **ADOPTED** |
| 11 | `lucide-icons/lucide` | Consistent geometric stroke icon system | Unified iconography across all 6 portals | **Already installed (`lucide-react@1.87.0`)** + 35 custom module SVGs | Keep as sole UI icon library | None | **ADOPTED** |
| 12 | `prisma/prisma` | Schema-first ORM & migration tooling | Relational PostgreSQL modeling | `pg@8.23.1` + raw SQL `001_multi_tenant_foundation.sql` | Do **not** adopt alongside raw `pg`/Drizzle; Prisma binary overhead + RLS transaction friction | Heavy client engine, slower cold starts in Alpine Docker | **REJECT (USE PG / DRIZZLE)** |
| 13 | `drizzle-team/drizzle-orm` | Lightweight SQL-first typed TypeScript ORM | Clean typed PostgreSQL queries with full `withTenantTransaction` RLS control | `pg@8.23.1` pool + SQL migrations | Adopt when wiring PostgreSQL repositories in Phase 1/7 (works natively over existing `pg` Pool) | Requires disciplined migration generation | **RECOMMEND FOR PG LAYER** |
| 14 | `postgres/postgres` | ACID relational DB + Row-Level Security (RLS) | System of record for multi-tenant SaaS transactions, inventory, R&D, billing | `pg@8.23.1` + `001_multi_tenant_foundation.sql` | Primary production database; deploy via Dokploy & wire `DATABASE_URL` | Requires zero-downtime migration from JSON | **ADOPTED (TARGET DB)** |
| 15 | `taskforcesh/bullmq` | Redis-backed reliable job queues, retries, DLQ | Webhooks, scheduled menu publishing, payroll/export jobs, dunning | None (synchronous Express handlers) | Adopt in Phase 6/7 once Redis is provisioned | Adds Redis infrastructure dependency | **DEFER TO PHASE 6** |
| 16 | `triggerdotdev/trigger.dev` | Managed background workflow orchestration | Long-running AI/report/integration jobs | None | Optional alternative to BullMQ only if managed cloud orchestration preferred | External service lock-in vs self-hosted VPS | **DEFER / OPTIONAL** |
