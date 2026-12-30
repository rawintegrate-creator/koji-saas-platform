#!/bin/sh
set -e

echo "=== [1/4] LIVE POSTGRESQL 16 MIGRATIONS (001-010), ROLLBACKS (010-007), FORCE RLS & POOL ISOLATION ==="
npx tsx server/db/postgresRls.test.ts

echo "=== [2/4] KOJI SPACE MIGRATION DRY-RUN ==="
npx tsx server/db/migrateKojiSpaceToTenant.ts --dry-run

echo "=== [3/4] KOJI SPACE MIGRATION RUN #1 ==="
npx tsx server/db/migrateKojiSpaceToTenant.ts

echo "=== [4/4] KOJI SPACE MIGRATION RUN #2 (IDEMPOTENCY) ==="
npx tsx server/db/migrateKojiSpaceToTenant.ts

echo "=== ALL LIVE POSTGRESQL 16 VERIFICATIONS PASSED — STARTING STAGING SERVER ==="
exec npx tsx server.ts
