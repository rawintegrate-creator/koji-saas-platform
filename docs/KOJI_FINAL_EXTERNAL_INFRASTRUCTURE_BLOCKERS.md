# KOJI SAAS PLATFORM — FINAL EXTERNAL INFRASTRUCTURE BLOCKERS

**Branch:** `feat/koji-platform-foundation`  
**Audit Date:** 2026-12-30  
**Policy:** Every blocker below represents a genuine external infrastructure/credential dependency not available on the local Windows development workstation. Zero live connections or settlements were fabricated.

---

| Blocker ID | System / Dependency | Observed Workstation Evidence | Code & Adapter Readiness in Repository | Required Action Before Production Cutover |
|---|---|---|---|---|
| **BLK-01** | **PostgreSQL 16 Live Database Server** | `DATABASE_URL` env var unset; `psql` and `docker` commands unavailable locally | **100% Ready in Code:** Migrations `001`–`005` SQL + RLS policies, `server/db/pgDocumentStore.ts` wired into all 12 stores, `server/db/migrateJsonToPostgres.ts`, and non-superuser RLS test `server/db/postgresRls.test.ts` wired into `.github/workflows/ci.yml` (`postgres:16` service) | Provision PostgreSQL 16 in Dokploy/staging, set `DATABASE_URL` & `REQUIRE_POSTGRES=true`, run `npx tsx server/db/postgresRls.test.ts` and `migrateJsonToPostgres.ts` |
| **BLK-02** | **Transactional Notifications (SMTP / WhatsApp / FCM)** | `SMTP_HOST`, `WHATSAPP_API_TOKEN`, `FCM_SERVER_KEY` unset | `server/infra/providers.ts` reports accurate readiness via `/api/platform/infrastructure/status` without faking delivery | Supply verified SMTP/WhatsApp/FCM credentials in Dokploy secrets |
| **BLK-03** | **Live Payment Gateway (Xendit / Midtrans / Stripe)** | `PAYMENT_PROVIDER`, `PAYMENT_API_KEY`, `PAYMENT_WEBHOOK_SECRET` unset | Billing/Invoicing/Dunning UI & API + fail-closed HMAC-SHA256 webhook (`POST /api/platform/billing/webhook`) implemented & unit-tested (`enterpriseDomains.test.ts`) | Configure merchant credentials & webhook signing secret in Dokploy and register webhook URL with gateway |
| **BLK-04** | **Object Storage (S3 / Cloudflare R2)** | `S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID` unset | Photo inspection reports store metadata/URLs and surface readiness status via `server/infra/providers.ts` | Provision S3/R2 bucket with private signed upload URLs for outlet photo evidence & investor PDFs |
| **BLK-05** | **Live AI LLM Inference (`GEMINI_API_KEY`)** | `GEMINI_API_KEY` unset locally | KOJI Buddy & Knowledge Assistant run cleanly on deterministic product/knowledge data without throwing runtime errors | Inject `GEMINI_API_KEY` in staging/production environment if live generative responses are desired |
