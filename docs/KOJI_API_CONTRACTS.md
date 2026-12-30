# KOJI — API Contracts & Conventions

## 1. Standard Platform API Conventions

- **Authentication:** `HttpOnly` signed session cookie (`koji_staff_session`) or `Authorization: Bearer <token>`. Cookie-based state mutations (`POST`, `PUT`, `PATCH`, `DELETE`) enforce CSRF header/origin validation via `verifyCsrfForCookieMutation`.
- **Tenant Context Selection:** Optional `X-Koji-Tenant-Id` header or `tenantId` parameter is validated against the caller's verified memberships. Unmatched tenant requests fail closed with `403`.
- **Error Envelope:** `{ "error": "<human-readable message>", "code"?: "<MACHINE_CODE>" }`.
- **Audit Logging:** All tenant lifecycle changes, entitlement grants/revocations, lead status transitions, R&D releases, and builder saves append an immutable audit event with `actorUserId`, `actorRole`, `tenantId`, `action`, `targetType`, `targetId`, `reason`, and `createdAt`.
- **Rate Limiting:** Public lead intake (`POST /api/platform/leads`) enforces per-IP sliding-window throttling (`6 req / 60s`).

---

## 2. Platform & Foundation Endpoints (`/api/platform/*`, `/api/rnd/*`)

| Method & Path | Access | Purpose |
|---|---|---|
| `GET /api/platform/health` | Public | Returns `{ ok, storageMode, catalogCount, tenantCount, entitlementCount, rndProjectCount, leadCount }` |
| `GET /api/platform/context` | Authenticated (or returns `{ authenticated: false }`) | Authoritative session context: actor, `platformRole`, memberships, active tenant, branches, active entitlements, portal access flags |
| `GET /api/platform/catalog` | Public | Canonical 35-module feature catalog (`6.1`–`6.35`) |
| `POST /api/platform/leads` | Public (rate-limited) | Persists consultation/demo request from `usekoji.rawdigital.tech`; detects duplicate recent work email; returns `201 { ok, leadId, receivedAt, storageMode, duplicateOf? }` |
| `GET /api/platform/leads` | Platform Owner / Admin | Lists all leads with status, assignment, duplicate flags, and follow-up activity history |
| `PATCH /api/platform/leads/:id` | Platform Owner / Admin | Updates lead `status` (`new`, `contacted`, `qualified`, `proposal_sent`, `converted`, `archived`), `assignedTo`, appends follow-up note/activity, and writes audit event |
| `GET /api/platform/tenants` | Platform Owner / Admin | Lists all tenants with status, plan, outlets, domains, and summary counts |
| `POST /api/platform/tenants` | Platform Owner / Admin | Provisions a new tenant with baseline plan entitlements and audit log |
| `PATCH /api/platform/tenants/:tenantId/status` | Platform Owner / Admin | Updates tenant lifecycle (`trial`, `active`, `suspended`, `cancelled`) with mandatory audit reason |
| `GET /api/platform/tenants/:tenantId/entitlements` | Platform Admin / Tenant Owner-Manager (scoped) | Lists active & historical entitlements for a verified tenant |
| `POST /api/platform/tenants/:tenantId/entitlements` | Platform Owner / Admin | Grants, updates, or revokes a tenant entitlement with mandatory `reason`, `source`, optional `effectiveUntil`, and audit log |
| `GET /api/platform/audit` | Platform Owner / Admin | Lists immutable audit events (optionally filtered by `tenantId`) |
| `GET /api/rnd/projects` | Authenticated + `rnd.product_development` | Lists R&D projects strictly for the caller's authorized tenant |
| `POST /api/rnd/projects` | Owner / Manager + `rnd.product_development` | Creates isolated R&D project (zero stock ledger impact) |
| `POST /api/rnd/projects/:id/release` | Owner + `rnd.product_development` | Releases immutable production recipe snapshot with audit log |
| `GET/PUT /api/platform/builders/navigation` | Authenticated / Owner-Manager | Reads or persists feature-registry-validated navigation config for authorized tenant |
| `GET/PUT /api/platform/builders/forms` | Authenticated / Owner-Manager | Reads or persists daily report form schema for authorized tenant |

---

## 3. Identity Endpoints (`/api/staff-auth/*`)

Preserved in `server/staffAuth.ts`: `/status`, `/claim-owner`, `/register`, `/login`, `/logout`, `/me`, `/change-password`, `/directory`, `/requests`, `/approve`, `/reject`, `/toggle-active`, `/accounts/:id`, `/update-role`, `/admin-reset-password`.
