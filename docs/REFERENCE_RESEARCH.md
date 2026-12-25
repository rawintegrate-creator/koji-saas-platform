# KOJI SaaS Platform — GitHub Reference Master Research (36 Entries / 35 Unique External Repos + Flagship Repo)

This document catalogs all 36 reference entries requested for KOJI SaaS Platform (note: entries **#27** `chatwoot/chatwoot` and **#29** `Chatwoot/chatwoot` refer to the same unique repository, treated as one project = **35 unique external repositories** plus the internal flagship reference `rawintegrate-creator/koji-space-20_12_2026`).

Metadata (language, SPDX license, archived status) was queried directly from the GitHub REST API on 2026-12-25. **Zero code from GPL, AGPL, BSL, Sustainable-Use, or unlicensed repositories was copied into KOJI.** All adaptations are clean native KOJI TypeScript + SQLite/PostgreSQL implementations.

---

## Reference 0 — Internal Flagship Repository

| Field | Details |
| --- | --- |
| **Repository & URL** | `rawintegrate-creator/koji-space-20_12_2026` — https://github.com/rawintegrate-creator/koji-space-20_12_2026 |
| **Primary Function** | Flagship KOJI SPACE cafe application (3D storefront, POS, KDS, ERP, HR, CRM, Knowledge Base) |
| **Architecture & Tech Stack** | TypeScript, React 19, Vite, Express, Three.js, Firebase/Firestore + JSON stores |
| **Relevant Modules/Workflows** | Immersive 3D landing (`KojiFrontLanding.tsx` + `koji3d/*`), POS/KDS/ERP/HR/Finance/CRM/CMS business logic |
| **Adaptable Patterns for KOJI** | Preserved as flagship tenant (`tenant_koji_space`, `website_type = 'flagship_3d'`) |
| **Incompatible Parts** | Single-tenant global JSON files and flat `/uploads/` (migrated onto `saasDb`, `legacyTenantDb`, and `tenantStorage`) |
| **License & Restrictions** | Proprietary / RAW DIGITAL TECH (no external OSS license; internal owner repo) |
| **Required Dependencies** | None — already inside KOJI |
| **Decision** | **ADOPT** |
| **Rationale** | Preserves KOJI SPACE's unique 3D experience and working business logic while layering multi-tenant SaaS isolation underneath. |

---

## Group 1 — SaaS Architecture, Multi-Tenant, Authentication & Billing (#1–#9)

| # | Repository & URL | Primary Function | Stack | Relevant Modules | Adaptable Patterns | Incompatible Parts | License | Deps | Decision | Rationale |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `nestjs/example-multi-tenant-saas` — https://github.com/nestjs/example-multi-tenant-saas | Multi-tenant SaaS backend | TypeScript, NestJS | Organizations, roles, invitations, tenant scoping | Request-scoped tenant context, org/role/invitation lifecycle, plan quota checks | NestJS DI framework (KOJI uses Express) | MIT | None | **ADAPT** | Directly matches KOJI's `tenantContext.ts`, `identityStore.ts`, and `checkTenantPlanQuota()`. |
| 2 | `hammouda997/TenantForge` — https://github.com/hammouda997/TenantForge | Multi-tenant SaaS starter | TypeScript | Tenant provisioning, workspace boundary | Provisioning + isolated workspace conventions | External starter structure | MIT | None | **ADAPT** | Clean tenant boundary patterns compatible with KOJI's modular monolith. |
| 3 | `Thaelith/TenantKit-Lite` — https://github.com/Thaelith/TenantKit-Lite | Lightweight SaaS starter | TypeScript, Next.js, Prisma, SQLite | RBAC, invitations, SQLite single-instance | SQLite dev/single-node + hashed single-use invitations | Next.js/Prisma (KOJI uses Vite/Express/`node:sqlite`) | MIT | None | **ADAPT** | Validates KOJI's hashed single-use invitation and SQLite single-instance pattern. |
| 4 | `AnirudhVermaCoding/secure-multitenant-saas-starter` — https://github.com/AnirudhVermaCoding/secure-multitenant-saas-starter | Secure B2B SaaS starter | Python, FastAPI, PostgreSQL, Supabase | RLS policies, tenant guard | PostgreSQL RLS defense-in-depth alongside app-layer tenant checks | Python/FastAPI stack | MIT | None | **ADAPT** | Mirrors KOJI's `001_multi_tenant_schema.sql` RLS policies + server-side `tenantContext.ts`. |
| 5 | `SCOnyema/nestjs-saas-starter` — https://github.com/SCOnyema/nestjs-saas-starter | NestJS SaaS starter | TypeScript, NestJS, Prisma, Postgres | JWT + refresh token revocation | Session revocation timestamp concept | No license declared (All Rights Reserved); NestJS/Prisma | None / All Rights Reserved | None | **STUDY ONLY** | Cannot copy code without a license; studied session-revocation flow only. |
| 6 | `bruno-valero/nestjs-saas-rbac` — https://github.com/bruno-valero/nestjs-saas-rbac | Multi-tenant RBAC boilerplate | TypeScript, Node, Next.js, Postgres | Role & permission matrix | Fine-grained permission matrix concept | No license declared (All Rights Reserved) | None / All Rights Reserved | None | **STUDY ONLY** | Cannot copy code without a license; KOJI uses its own `TENANT_ROLE_PERMISSIONS`. |
| 7 | `friscapuff/AIERPSAAS` — https://github.com/friscapuff/AIERPSAAS | AI + ERP SaaS platform | TypeScript, NestJS, React, Postgres | AI + ERP domain separation | Separation of AI governance from transactional ERP | No license declared (All Rights Reserved) | None / All Rights Reserved | None | **STUDY ONLY** | No license declared; conceptual reference only. |
| 8 | `killbill/killbill` — https://github.com/killbill/killbill | Subscription billing & payments | Java | Invoice & subscription state machine | Explicit open/paid/void invoice states & idempotent payment events | JVM stack too heavy for KOJI monolith | Apache-2.0 | None | **STUDY ONLY** | Incompatible runtime; adapted billing state-machine concepts natively. |
| 9 | `getlago/lago` — https://github.com/getlago/lago | Metering & SaaS billing | Go, Ruby | Usage metering, plan entitlements | Per-tenant quota checks & invoice separation | AGPL-3.0 copyleft; Go/Ruby stack | AGPL-3.0 | None | **STUDY ONLY** | AGPL-3.0 restricts SaaS reuse; studied metering/entitlement model only. |

---

## Group 2 — ERP, Inventory, POS & Restaurant Operations (#10–#18)

| # | Repository & URL | Primary Function | Stack | Relevant Modules | Adaptable Patterns | Incompatible Parts | License | Deps | Decision | Rationale |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 10 | `frappe/erpnext` — https://github.com/frappe/erpnext | Full open-source ERP | Python, Frappe, MariaDB | Accounting, Stock Ledger, BOM, POs | Double-entry CoA/Journal/P&L/Trial Balance, immutable Stock Movement Ledger | GPL-3.0; Python/Frappe runtime | GPL-3.0 | None | **STUDY ONLY** | GPL-3.0 copyleft; re-implemented balanced double-entry & stock ledger natively in `server/referenceAdaptations.ts`. |
| 11 | `ahmedali5530/restaurant-pos` — https://github.com/ahmedali5530/restaurant-pos | Restaurant POS | TypeScript, React, SurrealDB | Cafe cashier & table UX | Quick order entry & table layout ideas | SurrealDB; custom/NOASSERTION license | NOASSERTION | None | **STUDY ONLY** | Incompatible DB and unclear license. |
| 12 | `snake14v/kubera` — https://github.com/snake14v/kubera | Cafe/restaurant POS | TypeScript | Order-ahead storefront + cashier | Unified online/cashier order concepts | AGPL-3.0 copyleft | AGPL-3.0 | None | **STUDY ONLY** | AGPL-3.0; concept study only. |
| 13 | `tirforge/restro` — https://github.com/tirforge/restro | Restaurant platform | TypeScript | POS, KDS, inventory, QR ordering | KDS station/status & QR table flow | AGPL-3.0 copyleft | AGPL-3.0 | None | **STUDY ONLY** | AGPL-3.0; concept study only. |
| 14 | `Raktim94/orderrestro` — https://github.com/Raktim94/orderrestro | Self-hosted restaurant POS | TypeScript | Tables, KDS, reservations, loyalty | Reservation + loyalty linkage | AGPL-3.0 copyleft | AGPL-3.0 | None | **STUDY ONLY** | AGPL-3.0; concept study only. |
| 15 | `FreeOpenSourcePOS/FloCafe` — https://github.com/FreeOpenSourcePOS/FloCafe | Offline-first cafe POS | TypeScript | Shift reconciliation, offline-first POS | Shift drawer reconciliation & resilient POS UX | Separate standalone app structure | MIT | None | **ADAPT** | MIT license; useful patterns for KOJI POS shift & offline resilience. |
| 16 | `satisfecho/pos` — https://github.com/satisfecho/pos | Multi-tenant restaurant POS | Python | Multi-tenant realtime table/menu status | Realtime status transition model | AGPL-3.0; Python stack | AGPL-3.0 | None | **STUDY ONLY** | AGPL-3.0 and non-TS stack. |
| 17 | `ishandutta2007/Awesome-Restaurant-POS` — https://github.com/ishandutta2007/Awesome-Restaurant-POS | Curated POS list | Markdown | Feature checklist reference | POS capability verification | Not executable software | MIT | None | **STUDY ONLY** | Useful benchmark list only. |
| 18 | `ishandutta2007/Awesome-Restaurant-Kitchen-Display-System` — https://github.com/ishandutta2007/Awesome-Restaurant-Kitchen-Display-System | Curated KDS list | Markdown | KDS checklist reference | Station/timer capability verification | Not executable software | MIT | None | **STUDY ONLY** | Useful benchmark list only. |

---

## Group 3 — Commerce, Website, CMS & Storefront (#19–#26)

| # | Repository & URL | Primary Function | Stack | Relevant Modules | Adaptable Patterns | Incompatible Parts | License | Deps | Decision | Rationale |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 19 | `medusajs/medusa` — https://github.com/medusajs/medusa | Headless commerce engine | TypeScript | Catalog, variants, server cart/tax, returns | Native commerce model, order timeline, returns with restocking & ledger entry | Full Medusa server would duplicate KOJI | MIT (core; verify NOASSERTION root notice) | None | **ADAPT** | Direct inspiration for KOJI's native commerce engine (`server/saasCommerceRoutes.ts` + returns in `referenceAdaptations.ts`) with zero Shopify dependency. |
| 20 | `saleor/saleor` — https://github.com/saleor/saleor | Headless commerce API | Python, GraphQL | Channel publishing, variant pricing | Multi-channel (`web`/`pos`) product publishing | Python/GraphQL stack | BSD-3-Clause | None | **STUDY ONLY** | Different backend stack; adapted channel publishing concept only. |
| 21 | `saleor/storefront` — https://github.com/saleor/storefront | Storefront UI | TypeScript, Next.js | Category filter, variant modal, cart drawer | Clean responsive storefront UX | Next.js App Router / GraphQL | BSD-3-Clause (NOASSERTION root) | None | **ADAPT** | UX patterns mirrored in `TenantPublicSite.tsx`. |
| 22 | `vendurehq/vendure` — https://github.com/vendurehq/vendure | Headless commerce | TypeScript, NestJS, GraphQL | Order state machine, refunds | Order fulfillment & return state tracking | GPL-3.0/NOASSERTION; NestJS/GraphQL | GPL-3.0 / NOASSERTION | None | **STUDY ONLY** | Study state-machine ideas only; zero code copied. |
| 23 | `payloadcms/payload` — https://github.com/payloadcms/payload | Headless CMS | TypeScript | Draft/published isolation, revisions, SEO | Draft vs published separation, rollback, dynamic `sitemap.xml` | Next.js integrated runtime | MIT | None | **ADAPT** | Directly inspired `website_configs`, `website_revisions`, and published-only `GET /api/public/sites/:slug/sitemap.xml`. |
| 24 | `payloadcms/website` — https://github.com/payloadcms/website | Block-based CMS site | TypeScript, Next.js | Modular section schema | Composable homepage section editor | Next.js runtime | MIT | None | **ADAPT** | Mirrors KOJI's section-based `WebsiteBuilderStudio.tsx`. |
| 25 | `directus/directus` — https://github.com/directus/directus | Data platform & CMS | TypeScript, Vue | Role-scoped collection access, audit logs | Granular collection permissions | BSL 1.1 / NOASSERTION; Vue admin | BSL 1.1 / NOASSERTION | None | **STUDY ONLY** | Production license restrictions; studied concepts only. |
| 26 | `strapi/strapi` — https://github.com/strapi/strapi | Headless CMS | TypeScript | Content draft/publish & media metadata | Media metadata & content toggles | Heavy Strapi runtime | MIT (core) / EE | None | **ADAPT** | Light conceptual adaptation for draft/publish & `tenant_files` metadata. |

---

## Group 4 — CRM, Chat & Customer Support (#27–#30; #27 & #29 Deduplicated)

| # | Repository & URL | Primary Function | Stack | Relevant Modules | Adaptable Patterns | Incompatible Parts | License | Deps | Decision | Rationale |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 27 & 29 | `chatwoot/chatwoot` (duplicate entry #29 `Chatwoot/chatwoot` treated as **one unique repo**) — https://github.com/chatwoot/chatwoot | Omnichannel support desk | Ruby, Vue | Conversations, internal notes, canned replies, tags, SLA | Saved replies (`inbox_saved_replies`), conversation tags, SLA breach analytics, honest channel status | Ruby/Rails + Vue stack; EE files | MIT (core) / EE (NOASSERTION root) | None | **ADAPT** | Adapted directly into KOJI Unified Inbox (`server/referenceAdaptations.ts` + `UnifiedInboxStudio.tsx`). |
| 28 | `twentyhq/twenty` — https://github.com/twentyhq/twenty | Open-source CRM | TypeScript | Customer lifecycle, activities, segments | Lifecycle stages, marketing consent, activity timeline, RFM/CLV segments | GPL-3.0/NOASSERTION | GPL-3.0 / NOASSERTION | None | **STUDY ONLY** | Re-implemented CRM segments, consent & activities natively in KOJI TypeScript. |
| 30 | `docusealco/docuseal` — https://github.com/docusealco/docuseal | Digital document signing | Ruby | Signed approvals & audit trails | Audit-trailed approval/sign-off records | AGPL-3.0; Ruby stack | AGPL-3.0 | None | **STUDY ONLY** | AGPL-3.0 & Ruby stack; concept study for HR/procurement approvals only. |

---

## Group 5 — AI, Workflow Automation & Analytics (#31–#36)

| # | Repository & URL | Primary Function | Stack | Relevant Modules | Adaptable Patterns | Incompatible Parts | License | Deps | Decision | Rationale |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 31 | `n8n-io/n8n` — https://github.com/n8n-io/n8n | Workflow automation | TypeScript | Trigger → condition → action, webhooks | Rule schema & idempotent execution keys | Sustainable Use License (fair-code, restricts SaaS hosting) | Sustainable Use (NOASSERTION) | None | **STUDY ONLY** | License forbids commercial SaaS embedding; studied rule/trigger design only. |
| 32 | `langgenius/dify` — https://github.com/langgenius/dify | LLM app & RAG platform | Python, TypeScript | Tenant-isolated RAG & token cost metering | Per-tenant knowledge isolation & cost tracking | Modified Apache-2.0 with multi-tenant SaaS restrictions | Custom / NOASSERTION | None | **STUDY ONLY** | Restrictive multi-tenant clause; studied isolation & cost patterns only. |
| 33 | `FlowiseAI/Flowise` — https://github.com/FlowiseAI/Flowise | Visual AI agent builder | TypeScript | Flow canvas | — | **Repository archived on GitHub (`archived=True`)** | Apache-2.0 / NOASSERTION | None | **REJECT** | Archived/unmaintained upstream repository; do not adopt or depend on it. |
| 34 | `langflow-ai/langflow` — https://github.com/langflow-ai/langflow | AI agent & workflow studio | Python | Prompt & assistant categorization | Assistant role scoping & explicit API key validation | Python stack | MIT | None | **STUDY ONLY** | Different runtime; studied prompt/assistant categorization concepts only. |
| 35 | `metabase/metabase` — https://github.com/metabase/metabase | BI & embedded analytics | Clojure, TypeScript | Executive KPI cards, date filters, CSV export | SQL-backed unified BI endpoint + CSV export | AGPL / Metabase license; Clojure stack | AGPL / Custom (NOASSERTION) | None | **STUDY ONLY** | Re-implemented SQL-backed BI analytics & CSV export natively in `server/referenceAdaptations.ts`. |
| 36 | `triggerdotdev/trigger.dev` — https://github.com/triggerdotdev/trigger.dev | Durable background jobs | TypeScript | Idempotency keys, run attempts, job ledger | `automation_rules` + `automation_runs` with `(tenant_id, idempotency_key)` | External worker cluster unnecessary for monolith | Apache-2.0 | None | **ADAPT** | Apache-2.0 compatible; adapted durable idempotent run-tracking natively in SQLite/PostgreSQL. |

---

## Priority Adaptation Mapping (Implemented in KOJI)

1. **Multi-Tenant SaaS (`nestjs/example-multi-tenant-saas`, `TenantKit-Lite`, `secure-multitenant-saas-starter`):** `server/tenantContext.ts`, `server/identityStore.ts` (end-to-end invited staff login, session revocation check in `resolveActor`, and `checkTenantPlanQuota` enforcing `max_branches`, `max_staff`, `max_products`).
2. **ERPNext Patterns (native TS, zero GPL):** `finance_accounts`, `finance_journal_entries`, `finance_journal_lines`, balanced journal enforcement (`UNBALANCED_JOURNAL`), real SQL P&L & Trial Balance, immutable `inventory_stock_ledger`.
3. **Medusa Patterns:** Order return & restock flow (`POST /api/commerce/orders/:id/returns`) + automatic balanced journal reversal on paid refund + auto-journal on authoritative payment settlement.
4. **Chatwoot Patterns:** `inbox_saved_replies` CRUD, conversation tags, and SLA breach analytics (`GET /api/inbox/analytics`).
5. **Twenty Patterns (native TS, zero GPL):** `crm_activities`, `marketing_consent`, `lifecycle_stage`, and SQL RFM/CLV segmentation (`GET /api/crm/segments`).
6. **Payload CMS Patterns:** Published-only dynamic `GET /api/public/sites/:slug/sitemap.xml` (excludes draft products & draft blog posts).
7. **n8n / Trigger.dev Patterns:** `automation_rules` & `automation_runs` with `(tenant_id, idempotency_key)` deduplication and real DB actions.
8. **Metabase Patterns (native TS, zero AGPL):** Unified SQL BI endpoint (`GET /api/analytics/bi`) and CSV export (`GET /api/analytics/bi/export.csv`).
