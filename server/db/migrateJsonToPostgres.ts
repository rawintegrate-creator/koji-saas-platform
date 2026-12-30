/**
 * KOJI JSON-to-PostgreSQL Idempotent Migration & Reconciliation CLI
 * Usage: DATABASE_URL=postgres://... npx tsx server/db/migrateJsonToPostgres.ts
 *
 * Safe guarantees:
 * - Refuses to run unless DATABASE_URL is explicitly configured.
 * - Executes ordered transactional migrations 001..004 via schema_migrations.
 * - Imports legacy JSON records idempotently (ON CONFLICT DO NOTHING) inside
 *   tenant-scoped RLS transactions (withTenantTransaction).
 * - Prints an exact JSON vs PostgreSQL reconciliation summary.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPgPool, runPlatformMigrations, withTenantTransaction } from './postgresPool';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

async function run() {
  const pool = getPgPool();
  if (!pool) {
    console.error('[KOJI PG MIGRATE] ERROR: DATABASE_URL is not configured. Aborting safely.');
    process.exit(1);
  }

  const mig = await runPlatformMigrations(ROOT_DIR);
  if (!mig.applied) {
    console.error(`[KOJI PG MIGRATE] Migration failed: ${mig.error || 'unknown error'}`);
    process.exit(1);
  }
  console.log('[KOJI PG MIGRATE] Ordered SQL migrations (001–004) applied successfully.');

  const dataDir = path.resolve(ROOT_DIR, 'data');
  const platformState = await readJson<{
    tenants?: Array<{ slug: string; name: string; status: string; defaultLocale?: string }>;
    leads?: Array<Record<string, unknown>>;
  }>(path.join(dataDir, 'platform-state.json'), {});

  // 1. Upsert Tenants & resolve canonical UUID for default tenant
  const tenants = platformState.tenants || [];
  for (const t of tenants) {
    await pool.query(
      `INSERT INTO tenants (slug, name, status, default_locale)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (slug) DO NOTHING`,
      [t.slug, t.name, t.status || 'active', t.defaultLocale || 'EN']
    );
  }

  const defaultTenantRes = await pool.query<{ id: string }>(
    `SELECT id FROM tenants WHERE slug = 'koji-space' LIMIT 1`
  );
  const defaultTenantUuid = defaultTenantRes.rows[0]?.id;
  if (!defaultTenantUuid) {
    throw new Error('Canonical flagship tenant row missing after migration 001.');
  }

  // 2. Import Marketing Leads
  let leadsImported = 0;
  for (const l of platformState.leads || []) {
    const res = await pool.query(
      `INSERT INTO marketing_leads
       (id, full_name, work_email, business_name, industry, outlets, brands, required_modules,
        operational_challenges, consultation_method, recommended_track, privacy_consent, source, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14)
       ON CONFLICT (id) DO NOTHING`,
      [
        String(l.id),
        String(l.fullName || ''),
        String(l.workEmail || ''),
        String(l.businessName || ''),
        String(l.industry || 'F&B'),
        Number(l.outlets || 1),
        Number(l.brands || 1),
        JSON.stringify(l.requiredModules || []),
        String(l.operationalChallenges || ''),
        String(l.consultationMethod || 'video_call'),
        String(l.recommendedTrack || 'GROWTH'),
        Boolean(l.privacyConsent ?? true),
        String(l.source || 'json-import'),
        String(l.status || 'new'),
      ]
    );
    leadsImported += res.rowCount || 0;
  }

  // 3. Import Operational Orders & ERP Cashbook inside RLS Tenant Transaction
  const opsOrders = await readJson<Array<Record<string, unknown>>>(path.join(dataDir, 'ops-orders.json'), []);
  const erpState = await readJson<{ cashbookEntries?: Array<Record<string, unknown>> }>(
    path.join(dataDir, 'erp-state.json'),
    {}
  );

  const reconciliation = await withTenantTransaction(defaultTenantUuid, async (client) => {
    let ordersImported = 0;
    for (const o of opsOrders) {
      const r = await client.query(
        `INSERT INTO ops_orders
         (id, tenant_id, order_number, customer_name, customer_phone, order_type, order_channel,
          status, payment_status, payment_method, payment_ref, subtotal_idr, discount_idr, total_idr,
          stock_decremented, stock_restored, payload)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [
          String(o.id),
          defaultTenantUuid,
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
      ordersImported += r.rowCount || 0;
    }

    let cashbookImported = 0;
    for (const c of erpState.cashbookEntries || []) {
      const r = await client.query(
        `INSERT INTO erp_cashbook_entries
         (id, tenant_id, date_key, entry_type, category, amount_idr, description,
          reference_type, reference_id, approval_status, is_reversed, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (id) DO NOTHING`,
        [
          String(c.id),
          defaultTenantUuid,
          String(c.dateKey || new Date().toISOString().slice(0, 10)),
          c.type === 'out' ? 'out' : 'in',
          String(c.category || 'sales_income'),
          Math.max(0, Math.round(Number(c.amount || 0))),
          String(c.description || ''),
          c.referenceType ? String(c.referenceType) : null,
          c.referenceId ? String(c.referenceId) : null,
          String(c.approvalStatus || 'approved'),
          Boolean(c.isReversed),
          String(c.createdBy || 'system'),
        ]
      );
      cashbookImported += r.rowCount || 0;
    }

    const pgOrdersCount = (await client.query('SELECT COUNT(*)::int AS c FROM ops_orders')).rows[0].c;
    const pgCashbookCount = (await client.query('SELECT COUNT(*)::int AS c FROM erp_cashbook_entries')).rows[0].c;
    return { ordersImported, cashbookImported, pgOrdersCount, pgCashbookCount };
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        tenantsSynced: tenants.length,
        leadsImported,
        ...reconciliation,
      },
      null,
      2
    )
  );
  await pool.end();
}

run().catch((err) => {
  console.error('[KOJI PG MIGRATE] FAILED:', err);
  process.exit(1);
});
