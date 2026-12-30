# KOJI — Target Ecosystem Architecture

**Aligned with:** `KOJI_MASTER_FINAL.md` (Sections 5, 30–32, 76–86)  
**Architecture Style:** Modular Monolith (Express + TypeScript + React 19 + Vite) with strict domain boundaries, route-level code splitting, and PostgreSQL multi-tenant isolation.

---

## 1. Six Connected Experiences & Route Topology

| Experience | Base Route | Primary Audience | Loading Strategy | Authorization Boundary |
|---|---|---|---|---|
| **Public Marketing Portal** | `/` (on `usekoji.rawdigital.tech`) | Prospective B2B buyers | Eager lightweight marketing bundle | Public (lead submission rate-limited) |
| **Centralized Identity** | `/auth/*` | All authenticated actors | `React.lazy` chunk | Public login/register/reset; session introspection authenticated |
| **Experience 1: Platform Superadmin** | `/platform/*` | RAW DIGITAL TECH operators | `React.lazy` chunk | Requires `platform_owner` / `platform_admin` / scoped platform role |
| **Experience 2: Tenant Back Office** | `/app/*` (and `/backoffice` legacy alias) | Tenant Owners, HQ, Managers | `React.lazy` chunk | Active tenant membership + branch scope + active feature entitlement |
| **Experience 3: KOJI R&D Studio** | `/rnd/*` | R&D Lead, Developers, QA, Cost Controllers | `React.lazy` chunk | Active tenant membership + `rnd.product_development` entitlement + R&D permission |
| **Experience 4: Staff Experience** | `/staff/*` | Cashiers, Baristas, Kitchen, Couriers | `React.lazy` chunk | Active tenant membership + assigned outlet scope (no admin/finance leak) |
| **Experience 5: Customer & Tenant Storefront** | Tenant host (e.g. `*.tenant` / `?tenant_storefront=1`) | End consumers of each tenant | `React.lazy` chunk | Resolved strictly from tenant domain registry; zero cross-tenant bleed |

---

## 2. Layered Runtime Request Flow

```text
Browser / Tablet / Mobile / Kiosk
        │
        ▼
Edge Reverse Proxy (Traefik / HTTPS)
        │
        ▼
Express API Gateway (server.ts)
 ├── Security Headers & Rate Limiting
 ├── Verified Session Resolver (Cookie / Bearer HMAC + Revocation List)
 ├── Authoritative Platform Context (/api/platform/context)
 │     ├── Actor Identity (userId, email, platformRole)
 │     ├── Validated Tenant Membership (NEVER raw client tenantId)
 │     ├── Validated Branch / Outlet Grants
 │     └── Deterministic Entitlement Resolver (override > addon > trial > plan)
 └── Domain Route Modules
       ├── /api/staff-auth/*      (Identity, Sessions, Invitations)
       ├── /api/platform/*        (Superadmin, Tenants, Catalog, Entitlements, Leads, Audit)
       ├── /api/rnd/*             (KOJI R&D Studio — isolated from production stock)
       ├── /api/platform/builders/* (Dynamic Navigation, Forms, Shifts, Rules)
       ├── /api/ops/*             (POS, Orders, KDS)
       ├── /api/backoffice/*      (Inventory, Attendance, Shifts, Checklists)
       ├── /api/erp/*             (HR, Payroll, Procurement, Finance)
       └── /api/chat/*            (Separated Customer / Staff / Platform Support domains)
```

---

## 3. Frontend Bundle Isolation Strategy

Previously, `src/App.tsx` imported `KojiOfficialMarketingSite`, `BackOfficeView` (which imports the 8,969-line `BackOffice.tsx`), and `KojiFrontLanding` (Three.js) statically into one `3.81 MB` chunk.

Target strategy implemented starting in **Phase 1**:
1. Introduce a lightweight URL-aware `PortalRouter` in `src/App.tsx` with `React.lazy` + `Suspense` + `ErrorBoundary` around every experience shell (`/auth/*`, `/platform/*`, `/app/*`, `/staff/*`, `/rnd/*`, and Tenant Storefront).
2. Keep `KojiOfficialMarketingSite` completely decoupled from `KojiProvider` so marketing visitors never download Three.js or Back Office code and never trigger tenant member probes.
3. Introduce a shared `PortalSessionContext` (`src/context/PortalSessionContext.tsx`) that resolves `/api/platform/context` once for `/auth`, `/platform`, `/app`, `/staff`, and `/rnd` portals, exposing active actor, tenant switcher, outlet switcher, and active entitlements.

---

## 4. Incremental `BackOffice.tsx` Domain Refactoring Plan

Rather than a risky big-bang rewrite of the 8,969-line `BackOffice.tsx`, domains will be extracted incrementally into `src/domains/`:
- `domains/platform/` — Standalone Superadmin (`/platform/*`) + Lead Inbox
- `domains/rnd/` — Standalone KOJI R&D Studio (`/rnd/*`)
- `domains/staff/` — Dedicated mobile/tablet Staff Experience (`/staff/*`)
- `domains/builders/` — Shift, Rules, Navigation & Form Builders
- `domains/pos/`, `domains/inventory/`, `domains/finance/`, `domains/hr/`, `domains/menu/`, `domains/operations/`
