# KOJI SaaS Platform — Production Deployment, Environment & Security Runbook

## 1. Environment Variables (`docs/ENVIRONMENT_VARIABLES.md` summary)
| Variable | Required in Prod | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Yes (`production`) | Enforces `STAFF_SESSION_SECRET` fail-closed check and disables dev reset-token echo |
| `PORT` | Optional (`3000`) | HTTP server port |
| `STAFF_SESSION_SECRET` | **Yes (32+ chars)** | HMAC-SHA256 signing key for staff portal sessions |
| `PLATFORM_ADMIN_EMAILS` | Recommended | Comma-separated RAW DIGITAL TECH Super Admin emails |
| `ALLOWED_ORIGINS` / `APP_URL` | Yes | Strict CORS origin allowlist |
| `MIDTRANS_SERVER_KEY` | For Midtrans | Enables Midtrans SHA-512 webhook verification |
| `XENDIT_CALLBACK_TOKEN` | For Xendit | Enables Xendit `x-callback-token` verification |
| `STRIPE_WEBHOOK_SECRET` | For Stripe | Enables Stripe `t=...,v1=...` HMAC verification |
| `GEMINI_API_KEY` | For KOJI AI | Enables live Gemini AI inference (otherwise returns `503 AI_NOT_CONFIGURED`) |
| `GOOGLE_MAPS_API_KEY` | Optional | Server-side reverse geocoding (`/api/maps/reverse`) |
| `TENANT_STORAGE_DIR` | Optional | Local object storage root (default: `./storage`) |
| `TENANT_STORAGE_QUOTA_BYTES` | Optional | Per-tenant upload quota (default: `1073741824` = 1 GB) |
| `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | For multi-instance | Reserved for S3/R2 adapter (not yet active; `local_fs` active) |

## 2. Database & Multi-Instance Scaling
- **Single-instance / Local / Staging:** Node 22 built-in `node:sqlite` (`data/koji-saas.sqlite` in `WAL` mode, `foreign_keys = ON`).
- **Multi-instance Production:** Apply `docs/migrations/001_multi_tenant_schema.sql` to PostgreSQL 16+ (includes tenant FKs and Row-Level Security policies).

## 3. Backup & Restore
- **Platform Backup:** `GET /api/super-admin/backup/export` (RAW DIGITAL TECH Super Admin only).
- **Legacy Migration & Rollback:** `POST /api/super-admin/migrations/run` creates timestamped physical backups in `data/backups/pre-migration-<ts>/` + SHA-256 checksums + DB snapshots; `POST /api/super-admin/migrations/:id/rollback` restores atomically.

## 4. Security Verification Summary
- Cross-tenant reads/writes/deletes blocked server-side (`tenantContext.ts` + `legacyTenantDb.ts` ALS fail-closed).
- Client-supplied `tenantId`, `X-Tenant-Id`, and unauthorized `branchId` rejected (`403`).
- Private files (`/files/:tenantId/:id` for `attendance`/`document` and `/uploads/attendance`) require verified authentication & tenant membership.
- Upload magic-byte verification blocks spoofed MIME types (e.g., HTML/SVG disguised as PNG).
- Payment webhooks verify cryptographic signatures and enforce `(provider, event_id)` idempotency; invoices/orders are never faked `paid`.

## 5. Pre-Release Checklist
- [x] `npm ci` passes cleanly without `--force` or `--legacy-peer-deps`
- [x] `npm run lint` (`tsc --noEmit`) passes with 0 errors
- [x] `npm test` passes all automated security, isolation, migration, storage, identity, and webhook suites
- [x] `npm run build` passes cleanly
- [ ] Configure `STAFF_SESSION_SECRET` (32+ chars) in production environment
- [ ] Supply live provider credentials (Midtrans/Xendit/Stripe, Meta WhatsApp/IG/Messenger, SMTP, `GEMINI_API_KEY`, S3/R2)
- [ ] Provision PostgreSQL 16+ with `001_multi_tenant_schema.sql` for multi-instance horizontal scaling
- [ ] Run browser E2E suite against staging deployment
