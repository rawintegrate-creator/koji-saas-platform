# KOJI SaaS Platform — Master Architecture Specification

- **Platform Owner:** RAW DIGITAL TECH
- **Product:** KOJI — All-in-One F&B & Hospitality SaaS Ecosystem
- **Flagship Tenant:** KOJI SPACE (`tenant_koji_space`, `website_type = 'flagship_3d'`)
- **Branch:** `feat/koji-saas-platform-v2`
- **Active Runtime DB:** SQLite WAL (`node:sqlite`, single-instance) with reconciled PostgreSQL 16+ RLS DDL (`docs/migrations/001_multi_tenant_schema.sql` + `002_complete_rls_schema.sql`)

---

## 1. Platform Ownership & Deployment Topology

```mermaid
flowchart TD
  Client["Web / Mobile / POS / KDS / Public Storefront"] --> Proxy["Reverse Proxy / TLS (Traefik / Dokploy - Infra)"]
  Proxy --> App["KOJI Modular Monolith (Express + Vite React 19)"]
  App --> Auth["staffAuth + tenantContext (Fail-Closed ALS)"]
  App --> SA["Super Admin Control Plane (/api/super-admin/*)"]
  App --> WS["Tenant Back Office (/api/saas/*, /api/commerce/*, /api/finance/*, /api/kds/*, /api/pos/*)"]
  App --> Pub["Public Storefronts (/t/:slug & Flagship 3D /)"]
  WS --> Outbox["Transactional Outbox (domain_outbox_events)"]
  Outbox --> KDS["Unified KDS Tickets (kds_tickets)"]
  Outbox --> BOM["Recipe/BOM Engine (bom_deduction_records)"]
  WS --> DB[("SQLite WAL (active) / PostgreSQL 16+ RLS (migration ready)")]
  App --> Files[("tenantStorage local_fs (active) / S3-R2 (planned)")]
  App --> SSE["liveHub SSE (ALS tenant-scoped)"]
  App --> Ext["External Adapters: Midtrans / Xendit / Stripe / Meta / SMTP / Gemini"]
```

## 2. End-to-End Unified Transaction Sequence

```mermaid
sequenceDiagram
  participant C as Customer / Cashier
  participant API as KOJI Commerce / POS API
  participant WH as Payment Webhook (Signed)
  participant OB as Transactional Outbox
  participant KDS as KDS Ticket Queue
  participant BOM as Recipe / BOM Inventory
  participant FIN as Double-Entry Finance GL

  C->>API: Checkout (/api/public/sites/:slug/checkout)
  API->>API: Server-side pricing, discount, delivery & 11% tax
  API->>OB: Emit commerce_order.created + payment.pending
  Note over API: Order remains awaiting_payment (never fake paid)
  WH->>API: POST /api/webhooks/payments/:provider (verified sig + idempotent)
  API->>FIN: recordOrderPaidJournal (Dr 1000 / Cr 4000 + Cr 2100)
  API->>OB: Emit payment.succeeded (idempotency_key)
  OB->>KDS: Upsert single kds_ticket + mirror legacy ops-orders
  OB->>BOM: Deduct ingredients w/ unit conversion & wastage %
  C->>API: POS Split Tender (/api/pos/orders/complete)
  API->>BOM: Idempotent BOM deduction -> real COGS
  API->>FIN: Dr 1000 + Dr 4100 + Dr 5000 / Cr 4000 + Cr 2100 + Cr 1300
```

## 3. Core Architecture Domains (All 21 Server Modules)
- **Control Plane:** `server/saasSuperAdminRoutes.ts`, `server/saasRoutes.ts`
- **Identity & Security:** `server/staffAuth.ts`, `server/identityStore.ts`, `server/tenantContext.ts`, `server/googleTokenVerifier.ts`
- **Persistence & Migration:** `server/saasDb.ts`, `server/legacyTenantDb.ts` (all 6 legacy stores isolated in `tenant_kv_docs`)
- **Storage & Realtime:** `server/tenantStorage.ts`, `server/liveHub.ts`
- **Commerce & Website:** `server/saasCommerceRoutes.ts`, `server/saasWorkspaceRoutes.ts` (Flagship 3D protected; 9 standard non-3D templates; published-only `sitemap.xml`)
- **Transactions, KDS, BOM & Accounting:** `server/transactionHub.ts`, `server/referenceAdaptations.ts`, `server/paymentGateway.ts`
- **Legacy Operational Stores (Tenant-Scoped):** `server/opsStore.ts`, `server/backofficeStore.ts`, `server/erpStore.ts`, `server/chatStore.ts`, `server/memberStore.ts`, `server/knowledgeStore.ts`, `server/notificationsStore.ts`

## 4. Permission Matrix Summary
| Role | Scope | Key Permissions |
| --- | --- | --- |
| `platform_users` (`super_admin`) | Platform plane | `/api/super-admin/*`; requires active `support_access_grants` (read-only, reason-coded, expiring) for tenant operational data |
| `owner` | Tenant (`*`) | Full tenant access including billing, team, publish, finance, refunds |
| `manager` | Tenant | Dashboard, website publish, commerce, refunds, finance, inventory, CRM, automations, analytics, files, members |
| `admin` | Tenant | Operations, commerce, inventory, CRM, inbox, files, read-only finance/automations/analytics |
| `warehouse` | Tenant / Branch | Commerce & inventory ledger read/write |
| `kasir` | Tenant / Branch | Orders, customers, CRM, inbox |
| `barista` / `runner` | Tenant / Branch | Orders, KDS queue, inbox read |
| `support` | Tenant | Orders read, CRM, inbox write/assign, AI read/use |

## 5. Threat Model & Key Controls
- **Cross-tenant data leakage:** Mitigated by `tenantContext.ts` + ALS fail-closed `legacyTenantDb.ts` + PostgreSQL `FORCE ROW LEVEL SECURITY`.
- **Spoofed `X-Tenant-Id` / `branchId`:** Rejected with `403 TENANT_ACCESS_DENIED` / `BRANCH_TENANT_MISMATCH`.
- **Forged payment webhooks / replay:** Mitigated by cryptographic signatures (Midtrans SHA-512, Xendit constant-time token, Stripe HMAC) + `webhook_events` unique `(provider, event_id)`.
- **Duplicate KDS tickets / BOM deductions:** Prevented by DB `UNIQUE` constraints on `domain_outbox_events`, `kds_tickets`, and `bom_deduction_records`.
- **Malicious file uploads / private leak:** Mitigated by MIME + magic-byte validation, size/quota limits, `nosniff`, and auth-gated `/files/:tenantId/:id` & `/uploads/attendance`.
- **Planned / Infrastructure Dependencies:** Live PostgreSQL 16+ cutover, Redis cache/queue, S3/R2 object storage adapter, TOTP/WebAuthn MFA challenge, DNS/TLS automation, and external LLM/messaging/payment live credentials.
