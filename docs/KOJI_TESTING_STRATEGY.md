# KOJI — Testing & Verification Strategy

## 1. Non-Negotiable Testing Rules

- Never report a test as passed unless it was actually executed against the current code.
- Every phase adds or updates automated tests covering functional workflows, authorization boundaries, and regressions.
- Every commit must pass: `npm run lint` (`tsc --noEmit`), automated test suite, and `npm run build` (`vite build`).

---

## 2. Test Suite Layers

| Layer | File / Command | Coverage |
|---|---|---|
| **Unit: Tenant Isolation & Entitlement Engine** | `npx tsx server/platform/tenantContext.test.ts` | Cross-tenant denial, branch-tenant mismatch denial, branch grant denial, entitlement precedence (`override > addon > trial > plan`), expired entitlement denial, entitlement-before-permission enforcement |
| **Integration: Platform API, Lead Inbox & Auth Boundaries** | `npx tsx server/platform/platformRoutes.test.ts` | Live Express HTTP tests covering `/api/platform/health`, `/api/platform/context`, `POST /api/platform/leads` (validation `400`, creation `201`, duplicate detection), `GET/PATCH /api/platform/leads` (unauthenticated `403`, authorized status/note update), tenant lifecycle (`suspend`/`reactivate`), cross-tenant spoofing denial (`403`) on `/api/rnd/projects` and `/api/platform/builders/*`, entitlement revocation enforcement |
| **Type Safety** | `npm run lint` (`tsc --noEmit`) | Zero TypeScript errors across frontend & backend |
| **Bundle & Code-Splitting Verification** | `npm run build` (`vite build`) | Confirms clean production build and verifies `React.lazy` portal chunks are separated from initial marketing bundle |
| **Browser Responsive & Visual QA** | Local production server (`127.0.0.1`) via Chrome DevTools | Desktop (`1440×900`), Tablet (`768×1024`), Smartphone (`390×844`), zero console errors, zero broken local assets, keyboard accessibility, Light/Dark theme contrast |

---

## 3. Regression Protection Checklist

After every phase refactor:
1. Public `usekoji.rawdigital.tech` renders English-only, zero tenant leaks, zero `/api/members/me` calls.
2. `/platform`, `/app`, `/staff`, `/rnd`, `/auth` resolve cleanly via SPA fallback and load their respective lazy chunks.
3. Existing `BackOfficeView` (`/app` & `/backoffice`) retains all legacy operational tabs without breaking imports from `KojiBrand.tsx`.
4. Tenant storefront (`kojispace` host / `?tenant_storefront=1`) remains intact.
