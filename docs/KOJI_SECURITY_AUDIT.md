# KOJI SAAS PLATFORM — SECURITY AUDIT REPORT

**Branch:** `feat/koji-platform-foundation`  
**Audit Date:** 2026-12-30  
**Scope:** Authentication, Server-Side RBAC, Tenant Isolation, Entitlement Enforcement, Session Revocation, CSRF, Rate Limiting, Input Validation, File Upload Security, IDOR, SSE Leakage, Sensitive Data Exposure.

---

## 1. Security Controls Verified Operational

| Control Area | Implementation Evidence | Verification Method | Classification |
|---|---|---|---|
| **Password Hashing & Timing-Safe Verify** | `server/staffAuth.ts:138-159` (`scryptSync` with 16-byte random salt + `crypto.timingSafeEqual`) | Code audit + `phase2E2e.test.ts` real login | **VERIFIED** |
| **HMAC Session Signing & Production Secret Guard** | `server/staffAuth.ts:90-104` (throws on boot in `NODE_ENV=production` if `STAFF_SESSION_SECRET` missing or `<32` chars; `HttpOnly`, `SameSite=Lax`, conditional `Secure`) | Code audit + local production boot test (`PORT=3099`) | **VERIFIED** |
| **Staff Session Revocation on Logout** | `server/staffAuth.ts:218-235, 560` (SHA-256 token hash persisted in `data/staff-revoked-tokens.json`; rejected immediately in `resolveAuthenticatedCaller`) | Automated test (`phase2E2e.test.ts`: logout -> `GET /api/staff-auth/me` returns `401`) | **VERIFIED** |
| **Entitlement-Before-Permission Engine** | `server/platform/tenantContext.ts:144-181`, `platformRoutes.ts`, `ecosystemRoutes.ts` (`override > addon > trial > plan`, expiration timestamps enforced server-side) | `tenantContext.test.ts` (8/8) + `platformRoutes.test.ts` (9/9) | **VERIFIED** |
| **Cross-Tenant Spoofing Denial (Platform/R&D/Builders/Enterprise)** | `resolveAuthorizedTenantId` (`platformRoutes.ts:32`) & `requireTenantScope` (`ecosystemRoutes.ts:38`): non-owner actors attempting `?tenantId=`, `X-Koji-Tenant-Id`, or body `tenantId` of another tenant receive `403` | `platformRoutes.test.ts` (#6), `ecosystemRoutes.test.ts` (#8), `phase2E2e.test.ts` | **VERIFIED** |
| **Separation of Duties (KOJI R&D)** | `ecosystemStore.ts:624-633` blocks non-owner author self-approval (`403`); Phase 2 fix blocks releasing unapproved R&D project (`409 APPROVAL_REQUIRED`) | `ecosystemRoutes.test.ts` (#4) + `phase2E2e.test.ts` (Journey 11–12) | **VERIFIED** |
| **File Upload Validation & Path Traversal Protection** | `server.ts:282-486` (`process-png`, `wifi-qr`, `attendance-photo`, `qris-static`): strict base64 image MIME allowlist (`png/jpeg/jpg/webp`), byte-size caps (`8–10 MB`), `sharp` re-encoding (strips polyglots/EXIF), `path.resolve` prefix check (`startsWith(UPLOADS_DIR + path.sep)`) | Code audit of all 4 upload routes | **VERIFIED** |
| **Strict Google ID Token Verification (Customer Members)** | `server/memberStore.ts:568-606`, `server/googleTokenVerifier.ts` (RS256 Firebase/Google JWT verification; rejects phone/email impersonation without verified token; never auto-links legacy accounts) | Code audit | **VERIFIED** |
| **SSRF Protection on n8n Webhook Test** | `server/knowledgeStore.ts:2298-2320` (`isSafeExternalWebhookUrl` + Owner/Manager RBAC + CSRF + 7s AbortController timeout) | Code audit | **VERIFIED** |
| **Secret Stripping on Public/Client Responses** | `backofficeStore.ts:190` (`stripSensitiveStoreConfig`), `erpStore.ts:675` (`sanitizeAutomationConfigForClient`), `staffAuth.ts:116` (`sanitizeAccount` strips `passwordHash`) | Code audit | **VERIFIED** |

---

## 2. Detailed Security Findings (Fixed & Open)

### SEC-01 — Cross-Tenant Support Ticket Injection (IDOR)
- **Severity:** `HIGH`
- **Affected Product Experience:** Product 1 (Platform Superadmin) / Product 2 (Back Office)
- **Source File & Location:** `server/platform/ecosystemRoutes.ts:359-368`
- **Reproduction Steps:** Authenticate as a `manager` belonging to `tenant-koji-space` and send `POST /api/platform/tickets` with `{ "tenantId": "tenant-nordic-roast-qa", "subject": "Injected", "priority": "high", "category": "security" }`. Previously returned `201 Created` under the victim tenant's ID.
- **Business Impact:** Any authenticated tenant user could pollute or spoof support tickets belonging to another tenant.
- **Recommended Fix:** Enforce `const authorizedTenantId = await requireTenantScope(caller, req)` and overwrite `tenantId` server-side.
- **Implementation Status:** **FIXED_IN_PHASE_2**
- **Verification Evidence:** `phase2E2e.test.ts` asserts `POST /api/platform/tickets` by `manager` targeting `isolatedTenantId` returns `403`.
- **Classification:** `VERIFIED`

### SEC-02 — Cross-Tenant Customer Display SSE Broadcast Leakage
- **Severity:** `HIGH`
- **Affected Product Experience:** Product 4 (Dual-Screen Customer Display `/display`)
- **Source File & Location:** `server/platform/ecosystemRoutes.ts:515`
- **Reproduction Steps:** Connect two SSE clients to `GET /api/live/events?tenantId=tenant-A` and `GET /api/live/events?tenantId=tenant-B`. Send `PUT /api/enterprise/customer-display` as Tenant A. Previously `broadcastLiveEvent('customer_display_updated', { tenantId, display })` omitted the 3rd `scope` parameter, causing Tenant B's SSE stream to receive Tenant A's live cart contents.
- **Business Impact:** Cross-tenant information disclosure of live customer cart items and totals.
- **Recommended Fix:** Pass `{ tenantId }` as the 3rd `scope` argument to `broadcastLiveEvent`.
- **Implementation Status:** **FIXED_IN_PHASE_2**
- **Verification Evidence:** `phase2E2e.test.ts` Journey 10 opens simultaneous SSE listeners for Tenant A and Tenant B and proves Tenant A receives the event while Tenant B receives zero frames.
- **Classification:** `VERIFIED`

### SEC-03 — R&D Production Release Bypassed Approval Gate
- **Severity:** `HIGH`
- **Affected Product Experience:** Product 6 (KOJI R&D Studio)
- **Source File & Location:** `server/platform/platformStore.ts:413-444`, `server/platform/platformRoutes.ts:452-475`
- **Reproduction Steps:** Create a brand-new R&D project (`stage: 'concept'`) and immediately invoke `POST /api/rnd/projects/:id/release` as Owner without any formula version, trial, or approval record. Previously transitioned straight to `released`.
- **Business Impact:** Violated `KOJI_MASTER_FINAL.md` controlled-release governance invariant.
- **Recommended Fix:** Wire `platformStore.setRndApprovalChecker()` to verify at least one `decision === 'approved'` record in `ecosystemStore.rndApprovals` (or legacy `approval` stage) before allowing release, otherwise reject with `409 APPROVAL_REQUIRED`.
- **Implementation Status:** **FIXED_IN_PHASE_2**
- **Verification Evidence:** `phase2E2e.test.ts` Journey 11–12 proves `POST /release` on an unapproved `'concept'` project returns `409`, and succeeds (`200`) only after independent Owner approval.
- **Classification:** `VERIFIED`

### SEC-04 — Missing Brute-Force Rate Limiting on Staff Auth Login & Registration
- **Severity:** `HIGH`
- **Affected Product Experience:** Centralized Identity (`/auth/*`)
- **Source File & Location:** `server/staffAuth.ts:386, 471`
- **Reproduction Steps:** Send repeated `POST /api/staff-auth/login` or `POST /api/staff-auth/register` requests rapidly; previously no throttling existed.
- **Business Impact:** Susceptible to online password brute-force attacks and pending-account queue flooding.
- **Recommended Fix:** Add sliding-window rate limiting returning `429` (`20` login attempts per IP+email per 5 min; `15` registrations per IP per 10 min), and back with Redis in multi-replica production.
- **Implementation Status:** **FIXED_IN_PHASE_2** (in-memory sliding-window limiter added; Redis-backed limiter recommended for multi-node scale)
- **Verification Evidence:** Code inspection of `server/staffAuth.ts:242-259, 391-398, 491-498` + `phase2E2e.test.ts` login flow.
- **Classification:** `VERIFIED`

### SEC-05 — Unauthenticated SSE Stream `/api/live/events` Subscribes to Legacy Operational Broadcasts
- **Severity:** `HIGH`
- **Affected Product Experience:** Product 2 (Back Office) / Product 4 (Customer Display) / Product 5 (Storefront)
- **Source File & Location:** `server/liveHub.ts:90-124`, `server/opsStore.ts`, `server/backofficeStore.ts`, `server/chatStore.ts`
- **Reproduction Steps:** Connect anonymously to `GET /api/live/events` without cookies or Bearer token. When staff/customer events fire without a `scope` parameter (`orders:updated`, `backoffice:updated`, `chat:message`, `staff:updated`), unauthenticated SSE listeners receive event payloads (including chat message text in `chatStore.ts:212`!).
- **Business Impact:** An anonymous attacker listening to `/api/live/events` can eavesdrop on order IDs, chat message contents, and staff updates on the default tenant channel.
- **Recommended Fix:** Split `/api/live/events` into (a) an authenticated staff/member SSE stream that requires verified session cookies/tokens and checks `tenantId` ownership, and (b) a strictly filtered public display/order-tracking stream that ONLY delivers `customer_display_updated` (for display token/tenant) and sanitized status ticks (never `chat:message`, `staff:updated`, or `backoffice:updated`).
- **Implementation Status:** `OPEN` (Requires coordinated refactor across legacy `KojiContext.tsx` SSE consumers without breaking storefront live tracking)
- **Verification Evidence:** Direct source inspection of `server/liveHub.ts:75-124` and `server/chatStore.ts:212-216`.
- **Classification:** `VERIFIED`

### SEC-06 — `verifyCsrfForCookieMutation` Permits Missing `Origin` Header
- **Severity:** `MEDIUM`
- **Affected Product Experience:** All Cookie-Authenticated Endpoints
- **Source File & Location:** `server/staffAuth.ts:264-281`
- **Reproduction Steps:** Send a cookie-authenticated `POST`/`PUT`/`PATCH` request omitting both `X-Requested-With` and `Origin` headers; line 273 returns `true` (`if (!origin) return true;`). Mitigated on modern browsers by `SameSite=Lax`, but weakens defense-in-depth.
- **Business Impact:** Reduced CSRF defense if a client/proxy strips `Origin` on a non-GET request.
- **Recommended Fix:** Require `X-Requested-With` or valid same-origin `Origin`/`Referer` on all cookie-based state-changing requests once all legacy `fetch()` callers in `src/services/*` send `X-Requested-With: XMLHttpRequest` (already added to `platformService.ts` and `ecosystemService.ts` in Phase 2).
- **Implementation Status:** `PARTIALLY FIXED` (Client headers added in Phase 2; strict server rejection deferred until all legacy `BackOffice.tsx` callers are audited for header inclusion)
- **Verification Evidence:** Source inspection of `server/staffAuth.ts:264-281`, `src/services/platformService.ts:148`, `src/services/ecosystemService.ts:50`.
- **Classification:** `VERIFIED`

### SEC-07 — Legacy Operational APIs Lack Multi-Tenant Isolation & `owner` == `platform_owner` Conflation
- **Severity:** `CRITICAL` (for multi-tenant production)
- **Affected Product Experience:** Product 1 (Superadmin) & Product 2 (Legacy Back Office)
- **Source File & Location:** `server/platform/platformRoutes.ts:88` (`const isPlatformOperator = caller.role === 'owner'`), `server/opsStore.ts`, `server/backofficeStore.ts`, `server/erpStore.ts`
- **Reproduction Steps:** Any `staffAuth` user assigned `role: 'owner'` is treated as `platform_owner` with access to `/api/platform/tenants`, `/api/platform/leads`, and cross-tenant switching. Meanwhile, `/api/ops/orders`, `/api/backoffice/state`, and `/api/erp/state` do not filter rows by `tenantId`.
- **Business Impact:** Before onboarding external tenant organizations with their own `owner` accounts, tenant owners would gain Platform Superadmin privileges unless `platform_role` (`platform_owner` vs `tenant_user`) is persisted separately in PostgreSQL `platform_users` + `tenant_memberships`.
- **Recommended Fix:** Migrate identity to Migration 001's `platform_users` (`platform_role`) + `tenant_memberships` (`tenant_id`, `tenant_role`) tables and scope every legacy operational query by `validatedContext.tenantId`.
- **Implementation Status:** `OPEN` (Schema designed in `001_multi_tenant_foundation.sql`; blocked on PostgreSQL provisioning)
- **Verification Evidence:** Source inspection of `server/platform/platformRoutes.ts:88` and `server/staffAuth.ts:64-71`.
- **Classification:** `VERIFIED`

### SEC-08 — Unauthenticated Group Order Mutation & Public `site-config` Leakage
- **Severity:** `LOW`
- **Affected Product Experience:** Product 5 (Public Storefront)
- **Source File & Location:** `server.ts:546-689` (`/api/group-orders/*`), `server/opsStore.ts:360` (`GET /api/ops/orders?orderIds=...`), `server/chatStore.ts:61-65`
- **Reproduction Steps:** Anyone knowing or guessing a 4-char group order code (`KJ-XXXX`) can add/delete items or trigger checkout without a host token. In `chatStore.ts:63`, if an order ID is not found in `ops-orders.json`, providing any non-empty `senderUid` grants read/write chat access to that room ID.
- **Business Impact:** Low-to-moderate tampering risk on collaborative group carts and synthetic chat rooms.
- **Recommended Fix:** Issue an opaque `hostToken` on group order creation (`POST /api/group-orders`) required for `/checkout`, lengthen room codes to 6+ random characters, and reject chat access when an `orderId` does not correspond to a verified order.
- **Implementation Status:** `OPEN`
- **Verification Evidence:** Direct source inspection of `server.ts:546-689` and `server/chatStore.ts:61-65`.
- **Classification:** `VERIFIED`
