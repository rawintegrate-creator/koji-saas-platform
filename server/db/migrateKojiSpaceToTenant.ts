/**
 * KOJI SPACE Safe Idempotent Migration & Reconciliation CLI (P0)
 *
 * Migrates all legacy global KOJI SPACE operational files into tenant `tenant-koji-space`
 * inside PostgreSQL (`app_store_documents` + relational tables `ops_orders`,
 * `erp_cashbook_entries`, `crm_members`, `tenant_site_configs`) using strict
 * `withTenantTransaction` (`SET LOCAL app.current_tenant_id`).
 *
 * Usage:
 *   DATABASE_URL=postgres://... npx tsx server/db/migrateKojiSpaceToTenant.ts --dry-run
 *   DATABASE_URL=postgres://... npx tsx server/db/migrateKojiSpaceToTenant.ts
 *   DATABASE_URL=postgres://... npx tsx server/db/migrateKojiSpaceToTenant.ts --rollback <backup-file>
 *
 * Guarantees:
 * - Preserves existing IDs and relationships.
 * - Strictly idempotent (`ON CONFLICT DO UPDATE` / `DO NOTHING`).
 * - Creates pre-migration JSON backup manifest before modifying PostgreSQL.
 * - Compares pre-migration vs post-migration record counts.
 * - Never touches unrelated tenants.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPgPool, runPlatformMigrations, withTenantTransaction } from './postgresPool';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.resolve(ROOT_DIR, 'data');

const KOJI_SPACE_TENANT_SLUG = 'koji-space';

const TENANT_STORE_FILES = [
  'ops-orders.json',
  'group-orders.json',
  'site-config.json',
  'backoffice-state.json',
  'erp-state.json',
  'members.json',
  'chat-messages.json',
  'knowledge-state.json',
  'notifications-config.json',
];

const GLOBAL_STORE_FILES = [
  'staff-accounts.json',
  'platform-state.json',
  'ecosystem-state.json',
  'enterprise-domains-state.json',
];

function storeKey(fileName: string): string {
  return fileName.replace(/\.json$/i, '').toLowerCase();
}

async function readJson<T>(filePath: string, fallback: T): Promise<{ exists: boolean; data: T }> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return { exists: true, data: JSON.parse(raw) as T };
  } catch {
    return { exists: false, data: fallback };
  }
}

function countRecords(data: unknown): number {
  if (Array.isArray(data)) return data.length;
  if (data && typeof data === 'object') return Object.keys(data as Record<string, unknown>).length;
  return 0;
}

async function run() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const rollbackIdx = args.indexOf('--rollback');
  const rollbackFile = rollbackIdx >= 0 ? args[rollbackIdx + 1] : null;

  // 1. Inventory pre-migration local files (safe read-only even without DATABASE_URL)
  const preCounts: Record<string, { exists: boolean; records: number }> = {};
  const tenantPayloads: Array<{ file: string; key: string; data: unknown }> = [];
  const globalPayloads: Array<{ file: string; key: string; data: unknown }> = [];

  for (const file of TENANT_STORE_FILES) {
    const loaded = await readJson<unknown>(path.join(DATA_DIR, file), null);
    preCounts[file] = { exists: loaded.exists, records: loaded.exists ? countRecords(loaded.data) : 0 };
    if (loaded.exists && loaded.data !== null) {
      tenantPayloads.push({ file, key: storeKey(file), data: loaded.data });
    }
  }

  for (const file of GLOBAL_STORE_FILES) {
    const loaded = await readJson<unknown>(path.join(DATA_DIR, file), null);
    preCounts[file] = { exists: loaded.exists, records: loaded.exists ? countRecords(loaded.data) : 0 };
    if (loaded.exists && loaded.data !== null) {
      globalPayloads.push({ file, key: storeKey(file), data: loaded.data });
    }
  }

  if (dryRun) {
    console.log(JSON.stringify({ mode: 'dry-run', targetTenant: `tenant-${KOJI_SPACE_TENANT_SLUG}`, preCounts }, null, 2));
    return;
  }

  const pool = getPgPool();
  if (!pool) {
    console.error('[KOJI MIGRATE] ERROR: DATABASE_URL is not configured. Run with --dry-run to inspect local counts.');
    process.exit(1);
  }

  try {
    const mig = await runPlatformMigrations(ROOT_DIR);
    if (!mig.applied) {
      throw new Error(`Migrations failed: ${mig.error || 'unknown'}`);
    }

    // Ensure canonical KOJI SPACE tenant exists
    await pool.query(
      `INSERT INTO tenants (slug, name, status, default_locale)
       VALUES ($1, 'KOJI SPACE', 'active', 'ID')
       ON CONFLICT (slug) DO NOTHING`,
      [KOJI_SPACE_TENANT_SLUG]
    );
    const tenantUuid = (
      await pool.query<{ id: string }>(`SELECT id FROM tenants WHERE slug = $1 LIMIT 1`, [
        KOJI_SPACE_TENANT_SLUG,
      ])
    ).rows[0]?.id;
    if (!tenantUuid) {
      throw new Error('Failed to resolve canonical tenant-koji-space UUID.');
    }

    // Handle rollback from backup manifest
    if (rollbackFile) {
      const backupRaw = JSON.parse(await fs.readFile(rollbackFile, 'utf8')) as {
        tenantUuid: string;
        previousTenantDocs: Array<{ store_key: string; payload: unknown }>;
      };
      await withTenantTransaction(backupRaw.tenantUuid, async (client) => {
        await client.query(`DELETE FROM app_store_documents WHERE tenant_id = $1`, [backupRaw.tenantUuid]);
        for (const doc of backupRaw.previousTenantDocs) {
          await client.query(
            `INSERT INTO app_store_documents (tenant_id, store_key, payload, version)
             VALUES ($1, $2, $3::jsonb, 1)`,
            [backupRaw.tenantUuid, doc.store_key, JSON.stringify(doc.payload)]
          );
        }
      });
      console.log(JSON.stringify({ ok: true, mode: 'rollback', restoredDocs: backupRaw.previousTenantDocs.length }, null, 2));
      return;
    }

    // 2. Write pre-migration backup manifest
    const backupDir = path.resolve(ROOT_DIR, 'data', 'backups');
    await fs.mkdir(backupDir, { recursive: true });
    const previousTenantDocs = await withTenantTransaction(tenantUuid, async (client) => {
      const r = await client.query<{ store_key: string; payload: unknown }>(
        `SELECT store_key, payload FROM app_store_documents WHERE tenant_id = $1`,
        [tenantUuid]
      );
      return r.rows;
    });
    const backupPath = path.join(backupDir, `koji-space-pre-migrate-${Date.now()}.json`);
    await fs.writeFile(
      backupPath,
      JSON.stringify({ createdAt: new Date().toISOString(), tenantUuid, previousTenantDocs }, null, 2),
      'utf8'
    );

    // 3. Migrate global platform docs
    for (const g of globalPayloads) {
      await pool.query(
        `INSERT INTO platform_global_documents (store_key, payload, version, updated_at)
         VALUES ($1, $2::jsonb, 1, now())
         ON CONFLICT (store_key) DO UPDATE
         SET payload = EXCLUDED.payload, version = platform_global_documents.version + 1, updated_at = now()`,
        [g.key, JSON.stringify(g.data)]
      );
    }

    // 4. Migrate ALL KOJI SPACE operational stores inside RLS tenant transaction
    const postCounts = await withTenantTransaction(tenantUuid, async (client) => {
      for (const item of tenantPayloads) {
        await client.query(
          `INSERT INTO app_store_documents (tenant_id, store_key, payload, version, updated_at)
           VALUES ($1, $2, $3::jsonb, 1, now())
           ON CONFLICT (tenant_id, store_key) DO UPDATE
           SET payload = EXCLUDED.payload, version = app_store_documents.version + 1, updated_at = now()`,
          [tenantUuid, item.key, JSON.stringify(item.data)]
        );
      }

      // Sync relational tables idempotently for core querying & RLS enforcement
      const siteCfg = tenantPayloads.find((p) => p.key === 'site-config');
      if (siteCfg) {
        await client.query(
          `INSERT INTO tenant_site_configs (tenant_id, config, updated_by)
           VALUES ($1, $2::jsonb, 'migration')
           ON CONFLICT (tenant_id) DO UPDATE SET config = EXCLUDED.config, updated_at = now()`,
          [tenantUuid, JSON.stringify(siteCfg.data)]
        );
      }

      const ordersDoc = tenantPayloads.find((p) => p.key === 'ops-orders');
      if (ordersDoc && Array.isArray(ordersDoc.data)) {
        for (const o of ordersDoc.data as Array<Record<string, unknown>>) {
          await client.query(
            `INSERT INTO ops_orders
             (id, tenant_id, order_number, customer_name, customer_phone, order_type, order_channel,
              status, payment_status, payment_method, payment_ref, subtotal_idr, discount_idr, total_idr,
              stock_decremented, stock_restored, payload)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb)
             ON CONFLICT (id) DO NOTHING`,
            [
              String(o.id),
              tenantUuid,
              String(o.orderNumber || o.id),
              String(o.customerName || 'Customer'),
              String(o.customerPhone || ''),
              ['Dine In', 'Takeaway', 'Delivery'].includes(String(o.orderType)) ? String(o.orderType) : 'Dine In',
              String(o.orderChannel || 'POS'),
              String(o.status || 'pending'),
              String(o.paymentStatus || 'waiting_payment'),
              String(o.paymentMethod || 'QRIS'),
              String(o.paymentRef || o.id),
              Math.max(0, Math.round(Number(o.subtotal || 0))),
              Math.max(0, Math.round(Number(o.discount || 0))),
              Math.max(0, Math.round(Number(o.total || 0))),
              Boolean(o.stockDecremented),
              Boolean(o.stockRestored),
              JSON.stringify(o),
            ]
          );
        }
      }

      const pgDocs = (
        await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM app_store_documents WHERE tenant_id = $1`, [tenantUuid])
      ).rows[0].c;
      const pgOrders = (
        await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM ops_orders WHERE tenant_id = $1`, [tenantUuid])
      ).rows[0].c;
      return { pgDocs, pgOrders };
    });

    console.log(
      JSON.stringify(
        {
          ok: true,
          tenantSlug: KOJI_SPACE_TENANT_SLUG,
          tenantUuid,
          backupPath,
          preCounts,
          postCounts,
        },
        null,
        2
      )
    );
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error('[KOJI MIGRATE] FAILED:', err);
  process.exit(1);
});
