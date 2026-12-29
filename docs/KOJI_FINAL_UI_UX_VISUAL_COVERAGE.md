# KOJI SAAS PLATFORM — FINAL UI/UX VISUAL COVERAGE & LEGACY AUDIT

**Branch:** `feat/koji-platform-foundation`  
**Audit Date:** 2026-12-30  
**Visual Inspection Method:** Automated Playwright Chromium (`161.0.8219.4`) browser execution across Desktop (`1440×900`, `1280×800`), Tablet (`768×1024`), and Mobile (`390×844`) viewports + manual image inspection of all captured PNG evidence in `docs/evidence/ui-ux/`.  
**Honesty Mandate:** Zero screens are marked visually verified unless an actual screenshot was rendered, saved, and inspected. Every screen still using legacy visual components is explicitly named below.

---

## Status Classification Legend (Strict — Never Combined)
1. `NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED`
2. `NEW DESIGN — IMPLEMENTED BUT NOT VISUALLY VERIFIED`
3. `PARTIALLY REDESIGNED`
4. `LEGACY VISUAL — STILL USING OLD DESIGN`
5. `NOT REDESIGNED`
6. `NOT IMPLEMENTED`
7. `BLOCKED`

---

## A. Screen-by-Screen Visual Inventory

### 0. Marketing & Centralized Identity (`KOJI_MASTER_FINAL.md` §84–85)
| Experience | Module | Screen Name | Route | Component / File | Design System | Responsive | Motion | Visual Evidence | Status |
|---|---|---|---|---|---|---|---|---|---|
| Marketing | Public Acquisition | KOJI Official Marketing Site (20 sections, Light/Dark, Mega Menus, Estimator, KOJI Buddy) | `/` | `src/components/marketing/KojiOfficialMarketingSite.tsx` | New KOJI Clean Orange + Modern Glass | Desktop `1440px` + Mobile `390px` (0 overflow) | `motion/react` + reduced-motion | `00-marketing-desktop-1440.png`, `00-marketing-mobile-390.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Identity | Centralized Auth | Sign In, Request Access & Portal Launcher (`/auth`) | `/auth` | `src/portals/AuthPortal.tsx` | New KOJI Clean Orange | Desktop + Mobile | `KojiMotionRoot` | `01-auth-launcher-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Identity | Legacy Gate | Back Office Embedded Staff Auth Gate | `/app` (when unauthenticated) | `src/components/backoffice/StaffPortalAuthGate.tsx` | Legacy KOJI SPACE Indonesian card layout | Responsive | Legacy CSS | Not separately screenshotted | **LEGACY VISUAL — STILL USING OLD DESIGN** |

### 1. Product 1 — Platform Superadmin (`KOJI_MASTER_FINAL.md` §29A.1, §86)
| Experience | Module | Screen Name | Route | Component / File | Design System | Responsive | Motion | Visual Evidence | Status |
|---|---|---|---|---|---|---|---|---|---|
| Superadmin | Command Center | Platform Command Center Dashboard | `/platform` (`command`) | `src/portals/PlatformSuperadminPortal.tsx` | New KOJI Clean Orange + Dark Charcoal Sidebar | Desktop `1440px` (0 overflow) | `KojiPageTransition`, `SpotlightCard`, `CountUpNumber` | `02-product1-superadmin-command-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Superadmin | Tenant Directory | Tenant Directory & Tenant 360 Lifecycle | `/platform` (`tenants`) | `src/portals/PlatformSuperadminPortal.tsx` | New KOJI Clean Orange | Desktop `1440px` | `KojiPageTransition` | `02-product1-superadmin-tenants-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Superadmin | Feature Catalog | 35-Module Feature Catalog & Entitlement Provisioning | `/platform` (`entitlements`) | `src/portals/PlatformSuperadminPortal.tsx`, `src/components/ui/KojiDataGrid.tsx` | New KOJI Clean Orange (`@tanstack/react-table@8`) | Desktop `1440px` | Standard transitions | Covered via `/platform` + API tests (tab screenshot not separately captured) | **NEW DESIGN — IMPLEMENTED BUT NOT VISUALLY VERIFIED** |
| Superadmin | Lead Inbox | Marketing Lead Pipeline & Follow-Up History | `/platform` (`leads`) | `src/portals/PlatformSuperadminPortal.tsx` | New KOJI Clean Orange | Desktop `1440px` | Standard transitions | Covered via `platformRoutes.test.ts` (tab screenshot not separately captured) | **NEW DESIGN — IMPLEMENTED BUT NOT VISUALLY VERIFIED** |
| Superadmin | Ops & Flags | Feature Flags, Quotas, Support Tickets, Infra Readiness & Isolated Tenant User Provisioning | `/platform` (`ops`) | `src/portals/PlatformSuperadminPortal.tsx` | New KOJI Clean Orange | Desktop `1440px` | `KojiPageTransition` | `02-product1-superadmin-ops-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Superadmin | Audit Center | Immutable Platform Audit Trail | `/platform` (`audit`) | `src/portals/PlatformSuperadminPortal.tsx` | New KOJI Clean Orange | Desktop `1440px` | Standard transitions | Verified via `platformRoutes.test.ts` (tab screenshot not separately captured) | **NEW DESIGN — IMPLEMENTED BUT NOT VISUALLY VERIFIED** |
| Superadmin | Plans & Billing | Subscription Invoice Ledger & Dunning Automation | `/platform` | N/A | N/A | N/A | N/A | Awaits payment gateway credentials (`BLK-03`) | **NOT IMPLEMENTED** (Plan catalog exists; automated billing/dunning UI not yet built) |

### 2. Product 2 — Tenant Back Office, Dynamic Builders & Enterprise Ops (`KOJI_MASTER_FINAL.md` §29A.2, §87–96)
| Experience | Module | Screen Name | Route | Component / File | Design System | Responsive | Motion | Visual Evidence | Status |
|---|---|---|---|---|---|---|---|---|---|
| Back Office | Shell & Dashboard | Back Office Command Dashboard, Sidebar, Frosted Topbar & Z-Report | `/app` | `src/components/backoffice/BackOffice.tsx`, `src/styles/backoffice-clean.css` | Transformed Clean Orange Sidebar + Glass Topbar + Solid KPIs (still mixes Indonesian copy & legacy child widgets) | Desktop `1440px` + Tablet `768px` (Note: `Dashboard` heading truncates to `Da...` at `768px`) | CSS transitions + `prefers-reduced-motion` | `03-product2-backoffice-desktop-1440.png`, `03-product2-backoffice-tablet-768.png` | **PARTIALLY REDESIGNED** |
| Back Office | POS & Cashier | POS Terminal Console & Shift Register | `/app` (`pos`) | `src/components/backoffice/PosConsole.tsx`, `ShiftRegisterPanel.tsx` | `.cc-root` Clean Orange CSS override over legacy component | Desktop & Tablet | CSS transitions | Functional via E2E; child tab not individually screenshotted | **PARTIALLY REDESIGNED** |
| Back Office | Kitchen (KDS) | KDS Orders Board & Order Drawer | `/app` (`orders`) | `src/components/backoffice/KdsOrdersBoard.tsx`, `KdsOrderDrawer.tsx` | `.cc-root` Clean Orange CSS override over legacy component | Desktop & Tablet | CSS transitions | Functional via E2E; child tab not individually screenshotted | **PARTIALLY REDESIGNED** |
| Back Office | Inventory & Warehouse | Warehouse, Recipes & Procurement Tabs | `/app` (`warehouse`, `stock`) | `src/components/backoffice/WarehouseRecipeTab.tsx`, `StockProcurementTabs.tsx` | `.cc-root` Clean Orange CSS override over legacy component | Desktop | CSS transitions | Not individually screenshotted | **PARTIALLY REDESIGNED** |
| Back Office | Workforce & HR | Attendance, Checklists, HR Suite, Payroll, Warning Letters | `/app` (`attendance`, `hr`, `payroll`) | `AttendanceTab.tsx`, `ChecklistJobdeskTab.tsx`, `HrSuiteTabs.tsx`, `WarningLettersTab.tsx`, `StaffManagementTab.tsx` | `.cc-root` Clean Orange CSS override over legacy Indonesian components | Desktop | CSS transitions | Not individually screenshotted | **PARTIALLY REDESIGNED** |
| Back Office | Finance & CRM | Cashbook, Automation, Growth Flywheel, Knowledge Base, Chat | `/app` (`finance`, `growth`, `knowledge`) | `FinanceAutomationTabs.tsx`, `GrowthFlywheelTab.tsx`, `KnowledgeBaseTab.tsx`, `OrderChatPanel.tsx` | `.cc-root` Clean Orange CSS override over legacy components | Desktop | CSS transitions | Not individually screenshotted | **PARTIALLY REDESIGNED** |
| Back Office | Storefront CMS | Legacy Storefront CMS (Branding, Photos, Home, About, Store Info) | `/app` (CMS workspace) | `src/components/app/BackOfficeView.tsx` | Old `koji-forest` / `koji-sage` rounded-full legacy CMS UI | Desktop | Legacy CSS | Not redesigned at component level | **LEGACY VISUAL — STILL USING OLD DESIGN** |
| Back Office | Dynamic Builders | Visual Operational Rules Builder (`@xyflow/react`) | `/builders` (Rules tab) | `src/domains/builders/DynamicBuildersWorkspace.tsx`, `src/portals/OperationsHubPortal.tsx` | New KOJI Clean Orange + Radix Tabs + Magic UI ShimmerButton | Desktop `1440px` (MiniMap overlap fixed post-QA) | `motion/react` + React Flow | `04-product2-builders-rules-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Back Office | Dynamic Builders | Multi-Shift Task Kanban (`@dnd-kit`) | `/builders` (Kanban tab) | `src/domains/builders/DynamicBuildersWorkspace.tsx` | New KOJI Clean Orange | Desktop `1440px` | `@dnd-kit` sortable | `04-product2-builders-kanban-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Back Office | Dynamic Builders | Interactive Staff Roster (`@fullcalendar/react`) | `/builders` (Roster tab) | `src/domains/builders/DynamicBuildersWorkspace.tsx` | New KOJI Clean Orange + Signature Orange event blocks | Desktop `1440px` | FullCalendar drag/drop | `04-product2-builders-roster-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Back Office | Dynamic Builders | Supervisor Photo Reports Review Queue | `/builders` (Photo tab) | `src/domains/builders/DynamicBuildersWorkspace.tsx` | New KOJI Clean Orange | Desktop `1440px` | `AnimatedList` | Tested via API/E2E; tab not individually screenshotted | **NEW DESIGN — IMPLEMENTED BUT NOT VISUALLY VERIFIED** |
| Back Office | Enterprise Ops | Table Management Floor Plan | `/enterprise` (Tables tab) | `src/domains/enterprise/EnterpriseOperationsWorkspace.tsx` | New KOJI Clean Orange + Semantic Table Statuses | Desktop `1440px` | `SpotlightCard` | `05-product2-enterprise-tables-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Back Office | Enterprise Ops | Delivery & Dispatch + Digital Screens | `/enterprise` (Dispatch/Screens) | `src/domains/enterprise/EnterpriseOperationsWorkspace.tsx` | New KOJI Clean Orange | Desktop `1440px` | `AnimatedList` | Tested via API; tabs not individually screenshotted | **NEW DESIGN — IMPLEMENTED BUT NOT VISUALLY VERIFIED** |
| Back Office | Enterprise Ops | Multi-Tenant Storefront Branding & Dual-Screen Push | `/enterprise` (Storefront tab) | `src/domains/enterprise/EnterpriseOperationsWorkspace.tsx` | New KOJI Clean Orange + React Hook Form + Zod | Desktop `1440px` | Standard transitions | `05-product2-enterprise-storefront-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Back Office | Enterprise Modules | HQ Multi-Outlet Comparative Analytics, Franchise Royalty Portal, Investor Portal | `/app` / `/enterprise` | N/A | N/A | N/A | N/A | Not yet built as standalone modules | **NOT IMPLEMENTED** |

### 3. Product 3 — Staff Experience (`KOJI_MASTER_FINAL.md` §29A.4, §97)
| Experience | Module | Screen Name | Route | Component / File | Design System | Responsive | Motion | Visual Evidence | Status |
|---|---|---|---|---|---|---|---|---|---|
| Staff | Staff Mobile | Staff Home / Today, Active Roster, Mobile Shift Checklist & Photo Inspection | `/staff` | `src/portals/StaffPortalShell.tsx` | New KOJI Clean Orange Mobile-First (48px+ touch targets, Radix Tabs) | Mobile `390×844` (0 overflow) | `AnimatedList` | `07-product3-staff-mobile-390.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Staff | Native Check-in | Mobile Attendance Selfie/GPS & Stock Opname Direct View | `/staff` -> delegates to `/app?tab=attendance|warehouse` | `src/portals/StaffPortalShell.tsx` -> `AttendanceTab.tsx` | Delegates to Back Office tab | Mobile/Tablet | Legacy inside `/app` | Launches `/app` tab | **PARTIALLY REDESIGNED** |

### 4. Product 4 — Customer Experience, Kiosk & Dual Display (`KOJI_MASTER_FINAL.md` §29A.5, §98)
| Experience | Module | Screen Name | Route | Component / File | Design System | Responsive | Motion | Visual Evidence | Status |
|---|---|---|---|---|---|---|---|---|---|
| Customer | Self-Ordering | Touch-First Self-Ordering Kiosk (Live Catalog + Persisted Order) | `/kiosk` | `src/portals/KioskDisplayPortal.tsx` | New KOJI Clean Orange (116px touch cards, +/- controls) | Tablet `768×1024` (0 overflow) | `motion.button` whileTap | `08-product4-kiosk-tablet-768.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Customer | Customer Display | Dual-Screen Customer Display (Live Tenant-Scoped SSE) | `/display` | `src/portals/KioskDisplayPortal.tsx` | New KOJI Dark Mode (`#101214` + `#F2763A` + `BorderBeam`) | Desktop `1280×800` | `BorderBeam` | `08-product4-display-desktop-1280.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| Customer | Customer PWA | Member Home, Catalog, Cart, Checkout, QRIS, Order Tracking, Loyalty, Chat, Wi-Fi | `/?tenant_storefront=1` (internal routes) | `src/components/app/HomeView.tsx`, `CatalogView.tsx`, `BundleView.tsx`, `OrderModeViews.tsx`, `CartCheckoutView.tsx`, `TrackOrdersView.tsx`, `MyKojiView.tsx`, `LoyaltyView.tsx`, `SupportGuideWifiSettings.tsx` | Legacy tenant café PWA design (inherits remapped CSS vars from `index.css` but retains legacy component markup & Indonesian copy) | Mobile & Desktop | Legacy CSS | Not individually redesigned | **LEGACY VISUAL — STILL USING OLD DESIGN** |

### 5. Product 5 — Public Storefront (`KOJI_MASTER_FINAL.md` §29A.5, §99)
| Experience | Module | Screen Name | Route | Component / File | Design System | Responsive | Motion | Visual Evidence | Status |
|---|---|---|---|---|---|---|---|---|---|
| Storefront | 3D Entry & Landing | Interactive 3D Café Storefront & Brand Story | `/?tenant_storefront=1` or `kojispace*` host | `src/components/public/KojiFrontLanding.tsx`, `LandingView.tsx`, `AuthView.tsx`, `MemberOnboardingModal.tsx` | Legacy KOJI SPACE 3D storefront (`three.js`) with Griya Shanta café assets & old rounded-pill green/cream UI | Desktop `1440px` | Three.js 3D scene | `09-product5-storefront-desktop-1440.png` | **LEGACY VISUAL — STILL USING OLD DESIGN** |

### 6. Product 6 — KOJI R&D Studio (`KOJI_MASTER_FINAL.md` §29A.2, §92)
| Experience | Module | Screen Name | Route | Component / File | Design System | Responsive | Motion | Visual Evidence | Status |
|---|---|---|---|---|---|---|---|---|---|
| KOJI R&D | Portfolio & Economics | R&D Project Portfolio, 6-Stage Pipeline & HPP Chart | `/rnd` (Portfolio tab) | `src/domains/rnd/KojiRndStudioWorkspace.tsx`, `src/portals/RndPortalShell.tsx` | New KOJI Clean Orange + Magic UI AnimatedBeam + Recharts BarChart + SpotlightCard | Desktop `1440px` (0 overflow) | `KojiPageTransition`, `AnimatedBeamStep`, `ShimmerButton` | `06-product6-rnd-portfolio-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| KOJI R&D | Formula Builder | Formula Builder, Sub-Recipes, Live Batch Scaling & AutoAnimate Lines | `/rnd` (Formula tab) | `src/domains/rnd/KojiRndStudioWorkspace.tsx` | New KOJI Clean Orange + `@formkit/auto-animate` | Desktop `1440px` | `useAutoAnimate` | `06-product6-rnd-formula-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| KOJI R&D | Trials & Sensory | Trial Batches (`stockDeducted: false`) & Multi-Evaluator Sensory RadarChart | `/rnd` (Trials tab) | `src/domains/rnd/KojiRndStudioWorkspace.tsx` | New KOJI Clean Orange + Recharts RadarChart | Desktop `1440px` | Standard transitions | `06-product6-rnd-trials-desktop-1440.png` | **NEW DESIGN — IMPLEMENTED AND VISUALLY VERIFIED** |
| KOJI R&D | Ingredient DB, Diff & Approvals | Ingredient Table (`@tanstack/react-table`), Formula Diff & SoD Approval Queue | `/rnd` (Ingredients, Diff, Approvals tabs) | `src/domains/rnd/KojiRndStudioWorkspace.tsx` | New KOJI Clean Orange + Radix Dialog + Zod + React Hook Form | Desktop `1440px` | Standard transitions | Verified via `ecosystemRoutes.test.ts` + `phase2E2e.test.ts` (tabs not individually screenshotted) | **NEW DESIGN — IMPLEMENTED BUT NOT VISUALLY VERIFIED** |

---

## B. Explicit Legacy Visual Report (Every Screen Still Using Old Design)

| # | Product | Module | Screen | Route | Source File(s) | Old Design Characteristics | Required Redesign | Why Unfinished |
|---|---|---|---|---|---|---|---|---|
| 1 | Back Office | Auth Gate | Embedded Staff Login Gate | `/app` (unauthenticated) | `src/components/backoffice/StaffPortalAuthGate.tsx` | Legacy Indonesian copy, old KOJI SPACE photo backdrop & card styling instead of `/auth` Clean Orange gate | Replace or unify with `AuthPortal.tsx` design | Preserved for backward compatibility with existing Firebase Google Sign-In flow in `BackOfficeView.tsx` |
| 2 | Back Office | Storefront CMS | Legacy CMS Editor (Branding, Photos, Home, About, Store Info) | `/app` (CMS workspace) | `src/components/app/BackOfficeView.tsx` (`lines 945–2705`) | Old rounded-full pills, `koji-forest`/`koji-sage` class tokens, hardcoded KOJI SPACE Indonesian labels | Migrate CMS into Clean Orange `EnterpriseOperationsWorkspace` Storefront Studio | Large legacy file (`2,705` lines) tightly coupled to `KojiContext` `siteConfig` |
| 3 | Back Office | Legacy Sub-Tabs | POS, KDS, Attendance, Checklists, Warehouse, Stock/PO, HR, Payroll, Warning Letters, Finance, Growth, Knowledge Base, Chat | `/app` (tabs) | `src/components/backoffice/BackOffice.tsx` (`9,308` lines) + 20 tab files (`PosConsole.tsx`, `KdsOrdersBoard.tsx`, `AttendanceTab.tsx`, `HrSuiteTabs.tsx`, `FinanceAutomationTabs.tsx`, `GrowthFlywheelTab.tsx`, `StockProcurementTabs.tsx`, `WarehouseRecipeTab.tsx`, `WarningLettersTab.tsx`, `KnowledgeBaseTab.tsx`, etc.) | Styled via global `.cc-root` Clean Orange CSS transformation (sidebar, topbar, KPIs, and primary CTA buttons visually unified), **but** internal JSX remains legacy Indonesian component layouts & custom non-TanStack tables | Progressively refactor `BackOffice.tsx` tabs into lazy-loaded Clean Orange domain modules using `KojiDataGrid` and `KojiPrimitives` | Preserved working business logic without destructive rewrite; `BackOffice.tsx` is 414 KB and requires staged domain extraction |
| 4 | Customer Experience | Customer PWA | Member Home, Catalog, Bundles, Order Modes, Cart, Checkout, QRIS, Track Orders, My Koji, Loyalty, Chat, Wi-Fi, Settings | `/?tenant_storefront=1` | `src/components/app/HomeView.tsx`, `CatalogView.tsx`, `BundleView.tsx`, `OrderModeViews.tsx`, `CartCheckoutView.tsx`, `TrackOrdersView.tsx`, `MyKojiView.tsx`, `LoyaltyView.tsx`, `SupportGuideWifiSettings.tsx` | Legacy coffee-shop PWA layout & Indonesian copy tied to `KojiContext` | Build dynamic tenant-themed Customer PWA shell consuming `/api/enterprise/storefront-config` | Kept intact to avoid breaking existing customer checkout/QRIS/loyalty workflows |
| 5 | Public Storefront | 3D Storefront | 3D Café Front Landing, Story, Member Login | `/?tenant_storefront=1` | `src/components/public/KojiFrontLanding.tsx`, `LandingView.tsx`, `AuthView.tsx`, `MemberOnboardingModal.tsx` | Hardcoded 3D KOJI SPACE Griya Shanta café storefront | Make tenant storefront dynamically render tenant branding/theme from `tenant_storefront_configs` while offering optional 3D template | Preserved existing 3D storefront behavior per directive |

---

## C. Visual Evidence Inventory (`docs/evidence/ui-ux/`)
All 20 screenshots were generated by real Playwright Chromium runs (`npx playwright test`, `6/6` passed):
- `00-marketing-desktop-1440.png`, `00-marketing-mobile-390.png`
- `01-auth-launcher-desktop-1440.png`
- `02-product1-superadmin-command-desktop-1440.png`, `02-product1-superadmin-tenants-desktop-1440.png`, `02-product1-superadmin-ops-desktop-1440.png`
- `03-product2-backoffice-desktop-1440.png`, `03-product2-backoffice-tablet-768.png`
- `04-product2-builders-rules-desktop-1440.png`, `04-product2-builders-kanban-desktop-1440.png`, `04-product2-builders-roster-desktop-1440.png`
- `05-product2-enterprise-tables-desktop-1440.png`, `05-product2-enterprise-storefront-desktop-1440.png`
- `06-product6-rnd-portfolio-desktop-1440.png`, `06-product6-rnd-formula-desktop-1440.png`, `06-product6-rnd-trials-desktop-1440.png`
- `07-product3-staff-mobile-390.png`
- `08-product4-kiosk-tablet-768.png`, `08-product4-display-desktop-1280.png`
- `09-product5-storefront-desktop-1440.png`

---

## D. Visual Consistency Audit & Defects Found During Visual Inspection
1. **Fixed during visual QA:** On `04-product2-builders-rules-desktop-1440.png`, React Flow's default `MiniMap` partially overlapped the bottom `"Action: Log Audit Alert"` node. Fixed in `DynamicBuildersWorkspace.tsx` (`h-[380px]`, `fitViewOptions={{ padding: 0.36 }}`, compact `112×72` `MiniMap`).
2. **Remaining Minor Defect (Tablet `768px` Back Office Topbar):** In `03-product2-backoffice-tablet-768.png`, the `"Dashboard"` heading truncates to `"Da..."` at `768px` width because the right-hand EN/ID toggle, search icon, `Toko`, `Toko Buka`, notification bell, and layout buttons consume the horizontal row. Recommended fix: collapse secondary topbar pills into a compact menu at `< 900px`.
3. **Consistency Across New Portals:** `/auth`, `/platform`, `/rnd`, `/builders`, `/enterprise`, `/staff`, `/kiosk`, and `/display` share 100% consistent Signature Orange `#E85B19`, Warm Ivory `#F7F6F2`, Deep Charcoal `#181B1D`, Inter typography, `tabular-nums`, Radix Tabs/Dialogs, and `KojiSaasWordmark`.
4. **Inconsistency Between New Portals & Legacy `/app` / Storefront:** New portals are English-first with unified Clean Orange components; legacy `/app` internal tabs and `/?tenant_storefront=1` remain Indonesian-first with older Tailwind utility layouts under `.cc-root`.

---

## E. UI/UX NOT YET COMPLETED (Exhaustive List)

| Category | Exact Route | Exact Source File(s) | Exact Gap |
|---|---|---|---|
| **Legacy Visual — Not Redesigned** | `/app` (unauthenticated) | `src/components/backoffice/StaffPortalAuthGate.tsx` | Old KOJI SPACE Indonesian auth screen |
| **Legacy Visual — Not Redesigned** | `/app` (CMS workspace) | `src/components/app/BackOfficeView.tsx` | Old `koji-forest` / `koji-sage` rounded-pill CMS |
| **Legacy Visual — Not Redesigned** | `/?tenant_storefront=1` | `src/components/public/KojiFrontLanding.tsx`, `LandingView.tsx`, `AuthView.tsx`, `MemberOnboardingModal.tsx` | Hardcoded KOJI SPACE 3D storefront visuals |
| **Legacy Visual — Not Redesigned** | `/?tenant_storefront=1` (Customer PWA) | `src/components/app/HomeView.tsx`, `CatalogView.tsx`, `BundleView.tsx`, `OrderModeViews.tsx`, `CartCheckoutView.tsx`, `TrackOrdersView.tsx`, `MyKojiView.tsx`, `LoyaltyView.tsx`, `SupportGuideWifiSettings.tsx` | Legacy coffee-shop PWA screens |
| **Partially Redesigned** | `/app` (20 internal Back Office tabs) | `src/components/backoffice/BackOffice.tsx` + `PosConsole.tsx`, `KdsOrdersBoard.tsx`, `AttendanceTab.tsx`, `ChecklistJobdeskTab.tsx`, `HrSuiteTabs.tsx`, `FinanceAutomationTabs.tsx`, `GrowthFlywheelTab.tsx`, `StockProcurementTabs.tsx`, `WarehouseRecipeTab.tsx`, `WarningLettersTab.tsx`, `KnowledgeBaseTab.tsx`, `StaffManagementTab.tsx` | Shell/sidebar/topbar/buttons unified via `.cc-root`, but internal JSX & tables not yet refactored into modular domain components; `Dashboard` title truncates at `768px` |
| **Not Visually Verified (Screenshot Pending)** | `/platform` (`entitlements`, `leads`, `audit`), `/builders` (`photo`), `/enterprise` (`dispatch`, `screens`), `/rnd` (`ingredients`, `diff`, `approvals`) | `PlatformSuperadminPortal.tsx`, `DynamicBuildersWorkspace.tsx`, `EnterpriseOperationsWorkspace.tsx`, `KojiRndStudioWorkspace.tsx` | Built in new design & API-tested, but individual sub-tab screenshots were not separately inspected |
| **Not Implemented** | `/platform` (Billing/Invoicing), `/enterprise` (HQ Comparative BI, Franchise Royalty, Investor Portal) | N/A | Dedicated screens for Billing Ledger, HQ Multi-Outlet BI, Franchise Royalty Portal, and Investor Portal are not yet built |
