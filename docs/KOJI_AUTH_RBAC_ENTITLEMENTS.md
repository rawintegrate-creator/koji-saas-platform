# KOJI — Authentication, RBAC & Feature Entitlements

## 1. Core Security Principles

1. **Identity ≠ Membership ≠ Permission ≠ Entitlement.**
   - *Identity* proves who the actor is (`userId`, `email`, verified session/token).
   - *Platform Role* governs `/platform/*` access (`platform_owner`, `platform_admin`, `support_agent`, `billing_admin`, `security_auditor`, `tenant_user`).
   - *Tenant Membership* binds an actor to one or more tenants with a `tenantRole` (`owner`, `hq_admin`, `manager`, `cashier`, `barista`, `kitchen`, `waiter`, `driver`, `hr`, `finance`, `rnd`, `investor`).
   - *Outlet Scope* restricts reads/writes to explicitly granted `branchIds` unless `allBranches === true`.
   - *Feature Entitlement* determines whether a tenant is commercially/operationally permitted to use a module (`35` canonical feature keys).
2. **Entitlement Before Permission.** Even a Tenant Owner cannot access `rnd.product_development` or `franchise.management` if the tenant lacks an active entitlement.
3. **Backend Is Authoritative.** Hiding links in the UI is purely ergonomic. Every sensitive API re-validates session, tenant membership, branch ownership, entitlement window, and role permission server-side.
4. **Never Trust Client-Supplied `tenantId` as Authorization.** A client may send an active-tenant selector header (`X-Koji-Tenant-Id`) or query parameter only as a *preference*; the server MUST verify the actor holds an active membership in that tenant (or holds an authorized platform role for `/platform/*` administrative APIs).

---

## 2. Deterministic Entitlement Resolution

Implemented and unit-tested in `server/platform/tenantContext.ts`:
- Active window check: `effectiveFrom <= now && (effectiveUntil === null || effectiveUntil > now)`.
- Precedence order: **`override (4) > addon (3) > trial (2) > plan (1)`**.
- Revoking or expiring an entitlement immediately blocks API execution with HTTP `403 FEATURE_NOT_ENTITLED` without silently deleting historical data.

---

## 3. Centralized Session & Context Contract (`/api/platform/context`)

All authenticated portals (`/auth/*`, `/platform/*`, `/app/*`, `/staff/*`, `/rnd/*`) bootstrap from `GET /api/platform/context`:
- Returns `{ authenticated: false }` when unauthenticated (HTTP 200 or 401 on protected routes, never leaking tenant data).
- When authenticated, returns:
  - `actor`: `{ id, name, email, role, platformRole }`
  - `memberships`: array of authorized `{ tenantId, tenantName, tenantSlug, tenantRole, allBranches, branchIds }`
  - `activeTenantId`: validated tenant ID
  - `entitlements`: active feature keys for `activeTenantId`
  - `capabilities`: `{ canAccessPlatform, canAccessBackOffice, canAccessRnd, canAccessStaff }`

---

## 4. Phase 1 Security Remediation

- **Fixed:** Removed unsafe `req.query.tenantId || 'tenant-koji-space'` trust in `server/platform/platformRoutes.ts` for `/api/rnd/*` and `/api/platform/builders/*`. Tenant context is now resolved exclusively through `resolveAuthorizedTenantForCaller()` with explicit cross-tenant denial (`403 TENANT_ACCESS_DENIED`) for non-platform actors attempting to query another tenant.
- **Preserved:** Legacy `KOJI_BOOTSTRAP_OWNER_EMAILS` env override remains intact for backward-compatible flagship owner access until full `platform_users` PostgreSQL cutover.
