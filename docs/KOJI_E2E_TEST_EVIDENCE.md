# KOJI SAAS PLATFORM — END-TO-END TEST EVIDENCE

**Branch:** `feat/koji-platform-foundation`  
**Audit Date:** 2026-12-30  
**Test Environment:** Isolated temp directories (`os.tmpdir()`), ephemeral loopback ports (`127.0.0.1:0` and local QA `127.0.0.1:3099`), zero production data or production credentials touched.

---

## 1. Automated Test Suite Results (`npm test`)

Command executed: `npm test` (runs 4 suites sequentially via `tsx`)

| Suite File | Assertions | Result | Scope Covered |
|---|---|---|---|
| `server/platform/tenantContext.test.ts` | **8 / 8** | `PASS` | `resolveTenantContext`, cross-tenant denial, branch-tenant mismatch, branch scope denial, entitlement precedence (`override > addon > trial > plan`), expiration enforcement, entitlement-before-permission |
| `server/platform/platformRoutes.test.ts` | **9 / 9** | `PASS` | `/api/platform/health` (35 modules), `/api/platform/context`, Lead intake validation + duplicate email flagging, Lead Inbox RBAC + PATCH + activity logs, cross-tenant `403`, tenant suspension blocks ops (`403`), entitlement revocation blocks R&D (`403`), audit log |
| `server/platform/ecosystemRoutes.test.ts` | **8 / 8** | `PASS` | R&D Zod validation, Formula HPP calc & side-by-side diff, Trial `stockDeducted === false`, Sensory evaluation, Separation-of-duties (`403`), React Flow rule validation & execution (matched & non-matched), Shift Kanban core-card guardrail (`400`), Roster, Photo Report review, Tickets/Flags/Quotas, Tables/Display sync, cross-tenant denial (`403`) |
| `server/platform/phase2E2e.test.ts` | **14 / 14** | `PASS` | All 12 mandatory user journeys using real `staffAuth` claim/register/approve/login/logout + security negative tests (Ticket IDOR `403`, unapproved R&D release `409`, revoked session `401`, cross-tenant SSE silence) + full server restart persistence |
| **TOTAL** | **39 / 39** | **ALL PASS** | `tsc --noEmit`: **0 errors** · `vite build`: **PASS (`3.99s`, `3,669` modules)** |

---

## 2. All 12 Critical User Journeys — Traceable Verification Matrix

| # | Mandatory User Journey | Test Evidence (`phase2E2e.test.ts`) | Verified Invariants | Classification |
|---|---|---|---|---|
| **1** | Platform Superadmin creates/provisions isolated test tenant | `POST /api/platform/tenants` (`Nordic Roast Test Tenant`, slug `nordic-roast-qa`) -> `201` (`tenant-nordic-roast-qa`) | Tenant persisted & audited; isolated from default tenant | **VERIFIED** |
| **2** | Tenant owner enters Back Office | `GET /api/platform/context` (`authenticated: true`, capabilities verified) + `GET /api/backoffice/state` -> `200` | Server-authoritative capability resolution | **VERIFIED** |
| **3** | Owner configures modules & operational/storefront settings | `POST /api/platform/tenants/:id/entitlements` (grants `rnd.product_development` with mandatory reason) + `PUT /api/enterprise/storefront-config` -> `200` | Entitlement & storefront branding persisted per tenant | **VERIFIED** |
| **4** | Owner creates menu item & operational rule | `PUT /api/site-config` (`sku-latte-qa`, stock `25`, Rp 40,000) + `POST /api/builders/rules` (Trigger -> Condition `discountPct > 20` -> Action `notify_finance_audit`) + `POST /execute` -> `matched: true` | Menu saved; React Flow rule graph validated & evaluated server-side | **VERIFIED** |
| **5** | Manager schedules staff | `POST /api/builders/roster` (`Opening Espresso Bar QA` for `Barista QA`) -> `201` | Shift schedule persisted for tenant | **VERIFIED** |
| **6** | Staff views assigned tasks & submits inspection | Barista `GET /api/builders/roster` sees assigned shift; `POST /api/builders/photo-reports` -> `201`; Manager `PATCH /review` -> `approved` | Staff access isolated; supervisor review persists | **VERIFIED** |
| **7** | Customer places an order | Unauthenticated `POST /api/ops/orders` (`KSK-E2E-001`, channel `Self-Ordering Kiosk`, 2x Latte) -> `201` (`total: 80000`, `paymentStatus: waiting_payment`, `stockUpdated: true`) | Server computes totals (never trusts client total); unauthenticated customer cannot forge `paid` status | **VERIFIED** |
| **8** | POS processes the order | Manager `PATCH /api/ops/orders/KSK-E2E-001` (`preparing` + `paid` QRIS -> `completed`) -> `200` | Role-gated payment confirmation & order lifecycle | **VERIFIED** |
| **9** | Inventory & financial records update consistently | `GET /api/site-config` confirms stock decremented `25 -> 23`; `GET /api/ops/summary` reports `revenue: 80000`, `paidCount: 1`; `GET /api/backoffice/shifts` reports `qrisSales: 80000`, `totalSales: 80000` | Catalog stock, Z-Report, and Shift Register reconcile accurately (Note: ERP Cashbook auto-posting on shift close documented as gap `DB-F04`) | **PARTIALLY VERIFIED** |
| **10** | Customer display receives live order update (tenant-isolated) | Two live SSE streams (`GET /api/live/events?tenantId=tenant-koji-space` vs `tenant-nordic-roast-qa`); `PUT /api/enterprise/customer-display` pushes 2x Latte (`80000`); Tenant A receives exact SSE frame, Tenant B receives **0** frames | Real-time SSE delivery + zero cross-tenant leakage | **VERIFIED** |
| **11** | R&D creates & tests a formula | Manager creates `RND-E2E-202`, attempts unapproved release (`409 APPROVAL_REQUIRED`), adds v1.0 formula, logs trial batch (`stockDeducted: false`), verifies live catalog stock still `23`, Barista submits sensory evaluation (`4.75`) | Hard invariant proven: R&D trials never deduct live production inventory | **VERIFIED** |
| **12** | Approved formula moves through controlled production release | Manager self-approval denied (`403` Separation of Duties); Owner approves (`201`); Owner releases (`POST /api/rnd/projects/:id/release` -> `200`, `stage: 'released'`, immutable `releasedSnapshot` attached) | Full governance chain enforced end-to-end | **VERIFIED** |

---

## 3. Restart Persistence Verification

- **JSON Persistence Across Process Restart:** **`VERIFIED`** in `phase2E2e.test.ts` (Server #1 closed cleanly, Server #2 started on identical `tmpDir`; provisioned tenant `tenant-nordic-roast-qa`, completed order `KSK-E2E-001`, and released R&D project `RND-E2E-202` all loaded intact after restart).
- **PostgreSQL Persistence Across Process Restart:** **`BLOCKED BY INFRASTRUCTURE`** (`DATABASE_URL` not provisioned on audit workstation).

---

## 4. Live Production Server HTTP & Browser Verification

### Live Local Production Server Check (`NODE_ENV=production PORT=3099`)
All 10 application routes returned `HTTP 200` serving the production Vite bundle (`dist/index.html`, `4,218` bytes, English KOJI `<title>`, zero tenant branding leaks):
- `/` -> `HTTP 200`
- `/auth` -> `HTTP 200`
- `/platform` -> `HTTP 200`
- `/app` -> `HTTP 200`
- `/rnd` -> `HTTP 200`
- `/staff` -> `HTTP 200`
- `/builders` -> `HTTP 200`
- `/enterprise` -> `HTTP 200`
- `/kiosk` -> `HTTP 200`
- `/display` -> `HTTP 200`
- `GET /api/health` -> `200 { ok: true, status: "healthy" }`
- `GET /api/platform/health` -> `200 { ok: true, storageMode: "local-json-fallback", catalogCount: 35, tenantCount: 1 }`

### Interactive Chrome Browser E2E Pass
- **Classification:** **`BLOCKED BY INFRASTRUCTURE`** for the Phase 2 live authenticated portal DOM walkthrough.
- **Exact Error Observed:** `browser` subagent could not attach to Google Chrome (`Could not find DevToolsActivePort for chrome at C:\Users\Culture Terate\AppData\Local\Google\Chrome\User Data\DevToolsActivePort (ENOENT)` — Chrome remote debugging not enabled on host).
- **Prior Visual Evidence Still Valid:** Marketing website (`https://usekoji.rawdigital.tech` / local `ea3a680`) passed Desktop (`1440×900`) and Mobile (`390×844`) responsive visual verification earlier in the session (zero horizontal overflow, theme toggle, zero console errors).
- **Action to Unblock:** Enable Chrome remote debugging (`chrome://inspect/#remote-debugging`) or add `@playwright/test` + Chromium in CI to execute headless DOM E2E specs against `/auth`, `/platform`, `/app`, `/rnd`, `/staff`, `/builders`, `/enterprise`, `/kiosk`, and `/display`.
