# KOJI SaaS — Transaction Integration Audit (Phase 1)

- **Audited Branch:** `feat/koji-saas-platform-v2`
- **Verified Baseline HEAD:** `e288e87`
- **Server Modules Verified:** `21` files in `server/*.ts`
- **SQLite Tables Verified (pre-integration):** `52` `CREATE TABLE IF NOT EXISTS` definitions across `server/*.ts` (more than the initial 45-table summary)
- **PostgreSQL Docker Images Available Locally:** `postgres:16`, `postgres:18`
- **Baseline Test Result:** `33/33` tests passing across 5 suites

## Source Files & Service Boundaries

| Domain | Source File(s) | Storage | Notes |
| --- | --- | --- | --- |
| SaaS Core & DB | `server/saasDb.ts`, `server/tenantContext.ts`, `server/saasRoutes.ts` | SQLite WAL (`node:sqlite`) | `tenants`, `branches`, `tenant_memberships`, `branch_grants`, `subscriptions`, `invoices`, `audit_events` |
| Native Commerce | `server/saasCommerceRoutes.ts` | `commerce_orders`, `commerce_products`, `commerce_order_events`, `commerce_customers`, `commerce_discounts` | Server-side checkout pricing/tax/discount; never fakes paid |
| Payment Webhooks | `server/paymentGateway.ts` | `webhook_events` | Midtrans SHA-512, Xendit callback token, Stripe HMAC; calls `recordOrderPaidJournal` |
| Legacy POS / Orders | `server/opsStore.ts` | `tenant_kv_docs` (`ops-orders`, `site-config`) | Tenant-scoped via `legacyTenantDb` ALS guard |
| Legacy BackOffice / Recipes | `server/backofficeStore.ts` | `tenant_kv_docs` (`backoffice-state`) | Warehouse items, recipes, attendance, QR tables, shift register |
| Legacy ERP | `server/erpStore.ts` | `tenant_kv_docs` (`erp-state`) | Suppliers, POs, payroll, cashbook, stock audits |
| Double-Entry Finance & Ledger | `server/referenceAdaptations.ts` | `finance_accounts`, `finance_journal_entries`, `finance_journal_lines`, `inventory_stock_ledger`, `commerce_returns` | Balanced journal posting, P&L, Trial Balance, returns & reversals |
| Realtime SSE | `server/liveHub.ts` | In-memory SSE clients scoped by `tenantId` | Best-effort push only (not durable delivery) |

## Disconnected Links Identified (Pre-Integration Gaps)

1. **No Transactional Outbox:** `liveHub.ts` broadcasts in-memory only; if a subscriber is down or a webhook retries, delivery durability and deterministic replay are not guaranteed.
2. **Commerce Orders ↔ KDS/POS Bridge Missing:** Checkout writes `commerce_orders`, while KDS (`KdsOrdersBoard.tsx`) reads `ops-orders` (`tenant_kv_docs`). Verified paid web orders did not automatically create idempotent operational tickets in a unified KDS queue.
3. **POS Orders ↔ Double-Entry Finance Missing:** `paymentGateway.ts` and `PATCH /api/commerce/orders/:id` called `recordOrderPaidJournal`, but completed POS orders (`ops-orders`) and split tenders did not automatically post balanced revenue/tax/discount/reversal journals.
4. **Recipe/BOM Ingredient Deduction Missing on Unified Order Path:** `commerce_products` only decremented finished-product `stock_qty`. There was no versioned BOM (`recipe_versions`) with unit conversion (`g↔kg`, `ml↔l`), yield/wastage %, idempotent deduction ledger (`bom_deduction_records`), COGS journal posting, or low-stock ingredient replenishment query.
5. **PostgreSQL DDL Drift:** `docs/migrations/001_multi_tenant_schema.sql` contained only the initial 19 tables and lacked the later 33+ tables (identity, storage, webhooks, accounting, stock ledger, returns, CRM, inbox, automations, hospitality, legacy KV, and new transaction outbox/KDS/BOM tables).

## Regression Risks & Mitigations
- **Duplicate Tickets / Deductions on Retry:** Prevented via DB `UNIQUE` constraints (`(tenant_id, idempotency_key)` on `domain_outbox_events` & `bom_deduction_records`, `(tenant_id, origin_type, origin_order_id)` on `kds_tickets`, and `reference_type`/`reference_id` lookup on `finance_journal_entries`).
- **Double-Counting Stock:** Products with an active `recipe_versions` record deduct BOM ingredients (and compute COGS) rather than finished-product stock unless explicitly configured.
- **Unpaid Revenue Recognition:** Outbox only routes paid/accepted orders to KDS paid state and only posts sales journals for `payment_status = 'paid'`.
- **KOJI SPACE 3D & Existing Routes:** Preserved untouched; all new hooks are additive and tenant-scoped.
