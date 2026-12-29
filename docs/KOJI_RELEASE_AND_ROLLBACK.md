# KOJI — Release, Deployment & Rollback Procedure

## 1. Branch & Git Governance

- **`main`:** Protected baseline branch. Never push experimental or unapproved work directly to `main`.
- **Feature Branches:** Active ecosystem reconstruction runs on `feat/koji-platform-foundation` with small, reviewable, verified commits.
- **Production Approval Gate:** No VPS, Dokploy, database, or live container mutation is executed without explicit user authorization.

---

## 2. Pre-Release Quality Gates

Before any staging or production deployment:
1. `npm run lint` exits `0`.
2. `npx tsx server/platform/tenantContext.test.ts` exits `0`.
3. `npx tsx server/platform/platformRoutes.test.ts` exits `0`.
4. `npm run build` exits `0` with verified route-split chunks.
5. Zero secrets committed (`git diff` checked for `.env`, tokens, private keys).

---

## 3. Target Production Environment (`usekoji.rawdigital.tech`)

- **Required Environment Variables:**
  - `NODE_ENV=production`
  - `PORT=3000`
  - `STAFF_SESSION_SECRET` (minimum 32 random chars, stored outside repo/image)
  - `DATABASE_URL` (PostgreSQL connection string once provisioned in Dokploy)
  - `KOJI_BOOTSTRAP_OWNER_EMAILS` (explicit comma-separated operator bootstrap list)
- **Persistent Mounts Required:**
  - `/app/data` (until all legacy JSON stores finish PostgreSQL migration)
  - `/app/uploads` (uploaded product images, attendance/photo reports)
- **Health Endpoint:** `GET /api/platform/health` (returns `200 OK` with `ok: true`, `storageMode`, `catalogCount: 35`).

---

## 4. Rollback Plan

1. **Application Rollback:** Tag every deployed Docker image with its Git SHA (`usekoji-app:<sha>`) in addition to `:latest`. If health checks or smoke tests fail, immediately stop the faulty container and restart the previous verified SHA tag.
2. **Database Rollback:** All SQL migrations (`001_*`, `002_*`) are strictly additive (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`). Never run destructive `DROP TABLE` / `DROP COLUMN` statements in the same release as application code changes. Always take a `pg_dump` snapshot before applying schema migrations to production.
3. **Zero-Destruction JSON Cutover:** Keep archived snapshots of `data/*.json` before switching any legacy domain store to PostgreSQL.
