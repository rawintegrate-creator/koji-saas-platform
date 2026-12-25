# KOJI SaaS Platform — Security Hardening

## 1. Implemented & Verified Controls

| Control | Implementation | Verification |
|---|---|---|
| Tenant & branch isolation | `server/tenantContext.ts` (never trusts client `tenantId`/`branchId` without server-side membership check) | `tests/saas-isolation.test.ts`, `tests/legacy-migration.test.ts` |
| Fail-closed legacy store isolation | `AsyncLocalStorage` context in `server/legacyTenantDb.ts` | `tests/legacy-migration.test.ts` |
| PostgreSQL RLS (43/59 tables) | `docs/migrations/002_complete_rls_schema.sql` (`ENABLE` + `FORCE ROW LEVEL SECURITY`) | Live `postgres:16` test (`koji_runtime` non-superuser) |
| Pooled PG context isolation | Transaction-local `set_config(..., true)` in `server/pgRuntime.ts` | Live `postgres:16` test (`maxPoolSize: 1`) |
| RFC 6238 TOTP MFA | `server/totpMfa.ts` (6-digit TOTP, constant-time compare, 8 SHA-256 single-use recovery codes, TOTP required to disable) | `tests/pg-runtime-mfa.test.ts` |
| Session revocation & invitations | `server/identityStore.ts` (hashed single-use invites, password reset, `revoked_sessions`) | `tests/identity-payment-webhook.test.ts` |
| Signed payment webhooks | `server/paymentGateway.ts` (Midtrans SHA-512, Xendit constant-time token, Stripe HMAC + `webhook_events` idempotency) | `tests/identity-payment-webhook.test.ts` |
| Tenant file storage isolation | `server/tenantStorage.ts` (magic-byte MIME check, quota, private auth) + `server/s3StorageAdapter.ts` (SigV4 S3/R2) | `tests/tenant-storage.test.ts`, `tests/pg-runtime-mfa.test.ts` |
| Rate limiting & security headers | `securityHeadersMiddleware`, `createRateLimiter` in `server/tenantContext.ts` | Wired in `server/saasRoutes.ts` |
| Outbox idempotency & audit logs | `domain_outbox_events` unique `(tenant_id, idempotency_key)`, `audit_logs` | `tests/transaction-integration.test.ts` |

## 2. Production Hardening Gaps (Action Required Before Go-Live)

- Rotate and supply real production `STAFF_SESSION_SECRET`, `POSTGRES_APP_PASSWORD`, and webhook secrets via secret manager (never commit `.env`).
- Enforce MFA challenge during password login for `platform_operator` accounts (enrollment/verify/disable routes are implemented and tested; login-step enforcement should be enabled before production launch).
- Complete async PostgreSQL query port so RLS protects every production query path, not just `withTenantTx()` callers.
- Add external WAF / TLS termination (e.g., Cloudflare / Traefik / Dokploy) and malware scanning for uploaded files.
- Resolve 4 moderate `npm audit` findings in dev/transitive dependencies.
