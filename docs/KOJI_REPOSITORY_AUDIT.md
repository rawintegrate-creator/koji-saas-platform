# KOJI Repository Audit — Initial Risk Register

Date: 2026-12-25  
Branch: `redesign/backoffice-clean-system`  
Scope: first-pass review of repository structure and selected core files. This is not a complete line-by-line security or dependency audit.

## Verified repository observations

- Frontend stack includes React 19, TypeScript, Vite, Tailwind CSS 4 and Lucide.
- Server stack includes Express and Firebase/Firestore integration.
- Back Office is concentrated in a very large `src/components/backoffice/BackOffice.tsx` file, with domain components alongside it.
- Existing domain surfaces include POS, orders, KDS, QR ordering, inventory, recipes, purchasing, suppliers, HR, attendance, payroll workflows, finance, reporting, CMS/site configuration, Knowledge Base and order chat.
- Public landing experience is separate from Back Office components. Existing site configuration is a foundation for a tenant-aware Website & Commerce Studio.
- ERP records include branch identifiers in several models. This does not prove tenant isolation.
- Server persistence includes JSON-backed stores and staff account/token-revocation files.
- Staff auth currently contains a fixed bootstrap-owner email allowlist. This is legacy KOJI SPACE-specific behavior and must be replaced with provisioned platform/tenant identity before general SaaS onboarding.
- Firestore rules contain detailed schema validation, but tenant-level authorization must be audited collection by collection.
- Existing order chat has useful order-linked behavior and should be migrated into a unified inbox without losing history.

## Priority risk register

| Priority | Area | Finding / risk | Required action |
|---|---|---|---|
| P0 | Tenant isolation | No verified end-to-end tenant context across every API, collection, file, job and realtime path | Build entity ownership matrix; implement server-side tenant context; add negative cross-tenant tests |
| P0 | Staff identity | Bootstrap owner allowlist is hard-coded to a specific first tenant | Replace with platform operator and tenant membership provisioning; preserve a controlled migration for existing owner |
| P0 | Session secret | Ephemeral fallback makes sessions unstable across restarts/instances | Production now fails closed without a configured 32+ character `STAFF_SESSION_SECRET`; provision via secret manager |
| P0 | Persistence | JSON-backed mutable business data is unsafe as shared multi-instance transactional SaaS storage | Inventory stores; plan relational migration per domain with reconciliation and rollback |
| P1 | Firestore rules | Existing validation does not by itself demonstrate tenant isolation | Review every collection rule and query; enforce tenant ownership and membership checks |
| P1 | Branch authorization | Branch IDs exist in some entities, but ownership validation is unproven | Validate branch belongs to active tenant on every read/write |
| P1 | Back Office structure | Large root component creates change and regression risk | Extract domain navigation, route boundaries and feature modules incrementally |
| P1 | Public CMS/commerce | Existing site configuration is not yet proven tenant-aware or publish-workflow complete | Define tenant-scoped content model, preview, publish and public read API |
| P1 | Chat | Existing order chat is order-centric | Preserve it; introduce unified inbox conversation model and channel adapters |
| P2 | Quality | Package scripts expose typecheck/lint and build; test coverage baseline not established | Establish baseline and add unit, integration, isolation and end-to-end suites |
| P2 | Observability | SaaS-wide tenant usage, audit, health and restore controls not verified | Add structured logs, metrics, audit, backups and restore drills |

## Immediate engineering sequence

1. Complete route/API/collection and read-write call graph inventory.
2. Establish CI baseline: install, typecheck, build, and existing tests.
3. Define canonical platform actor, tenant, membership, branch and request context.
4. Implement and test authorization helpers before migrating business routes.
5. Migrate one low-risk domain end-to-end as a reference slice.
6. Apply the same tenant-scoped repository pattern domain by domain.
7. Build Super Admin tenant lifecycle only after identity and tenant boundaries are reliable.
8. Expand public CMS and commerce with tenant-domain resolution and draft/publish isolation.

## Current patch in this branch

- Added KOJI platform blueprint and ADR-001.
- Production staff session signing now requires an externally configured `STAFF_SESSION_SECRET` of at least 32 characters. Development retains an ephemeral local fallback.
- Existing legacy bootstrap-owner identities remain temporarily intact; removing them without an identity migration could lock out the current flagship tenant.
- No claim is made that tenant isolation, Super Admin, billing, or full SaaS conversion is complete.
