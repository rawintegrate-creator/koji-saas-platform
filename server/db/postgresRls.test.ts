import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPgPool, runPlatformMigrations, withTenantTransaction } from './postgresPool';
import { readAuthoritativeStore, writeAuthoritativeStore } from './pgDocumentStore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

/**
 * Live PostgreSQL 16 Migration, Authoritative Document Store & Row-Level Security (RLS) Test Suite
 * Tests SELECT, INSERT, UPDATE, and DELETE tenant isolation using a non-superuser role (`koji_rls_tester`).
 * Run in CI (postgres:16 service) or locally whenever DATABASE_URL is configured.
 */
async function run() {
  const pool = getPgPool();
  if (!pool) {
    console.error('[PG RLS TEST] DATABASE_URL is not configured — cannot run live PostgreSQL RLS verification.');
    process.exit(1);
  }

  try {
    // 1. Run ordered migrations 001..009 twice to prove idempotency
    const first = await runPlatformMigrations(ROOT_DIR);
    assert.equal(first.applied, true, `First migration run failed: ${first.error}`);
    const second = await runPlatformMigrations(ROOT_DIR);
    assert.equal(second.applied, true, `Second idempotent migration run failed: ${second.error}`);

    const migRows = await pool.query<{ filename: string }>(
      `SELECT filename FROM schema_migrations ORDER BY filename ASC`
    );
    assert.ok(
      migRows.rows.length >= 10,
      `Expected at least 10 migrations (001..010), found ${migRows.rows.length}`
    );

    // 2. Provision two isolated tenants in PostgreSQL
    const tA = (
      await pool.query<{ id: string }>(
        `INSERT INTO tenants (slug, name, status) VALUES ('rls-qa-alpha', 'RLS Alpha', 'active')
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`
      )
    ).rows[0].id;
    const tB = (
      await pool.query<{ id: string }>(
        `INSERT INTO tenants (slug, name, status) VALUES ('rls-qa-beta', 'RLS Beta', 'active')
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`
      )
    ).rows[0].id;

    // 3. Create non-superuser role (PostgreSQL superusers bypass RLS unless FORCE or non-superuser role is used)
    await pool.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'koji_rls_tester') THEN
          CREATE ROLE koji_rls_tester NOLOGIN NOBYPASSRLS;
        END IF;
      END $$;
      GRANT USAGE ON SCHEMA public TO koji_rls_tester;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO koji_rls_tester;
    `);

    // 4. Test SELECT, INSERT, UPDATE, DELETE isolation across Tenant A vs Tenant B
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE koji_rls_tester');
      await client.query("SELECT set_config('app.current_tenant_id', $1, true)", [tA]);

      // Tenant A can INSERT its own product
      await client.query(
        `INSERT INTO products (tenant_id, sku, name, category, price_idr, hpp_idr, status)
         VALUES ($1, 'RLS-SKU-A', 'Alpha Latte', 'Coffee', 35000, 9000, 'published')
         ON CONFLICT (tenant_id, sku) DO NOTHING`,
        [tA]
      );

      // Tenant A CANNOT INSERT a product with Tenant B's tenant_id (WITH CHECK must reject!)
      let insertRejected = false;
      try {
        await client.query('SAVEPOINT sp_insert_b');
        await client.query(
          `INSERT INTO products (tenant_id, sku, name, category, price_idr, hpp_idr, status)
           VALUES ($1, 'RLS-SKU-SPOOF', 'Spoofed', 'Coffee', 1000, 500, 'draft')`,
          [tB]
        );
      } catch {
        insertRejected = true;
        await client.query('ROLLBACK TO SAVEPOINT sp_insert_b');
      }
      assert.equal(insertRejected, true, 'RLS WITH CHECK must reject cross-tenant INSERT');

      // Switch transaction context to Tenant B
      await client.query("SELECT set_config('app.current_tenant_id', $1, true)", [tB]);

      // Tenant B SELECT must see 0 rows of Tenant A's SKU
      const selB = await client.query(`SELECT * FROM products WHERE sku = 'RLS-SKU-A'`);
      assert.equal(selB.rows.length, 0, 'RLS USING must block cross-tenant SELECT');

      // Tenant B UPDATE must affect 0 rows of Tenant A's SKU
      const updB = await client.query(`UPDATE products SET price_idr = 1 WHERE sku = 'RLS-SKU-A'`);
      assert.equal(updB.rowCount, 0, 'RLS must block cross-tenant UPDATE');

      // Tenant B DELETE must affect 0 rows of Tenant A's SKU
      const delB = await client.query(`DELETE FROM products WHERE sku = 'RLS-SKU-A'`);
      assert.equal(delB.rowCount, 0, 'RLS must block cross-tenant DELETE');

      await client.query('COMMIT');
    } finally {
      client.release();
    }

    // 5. Test tenant-scoped `app_store_documents` FORCE RLS & pooled connection isolation
    const c2 = await pool.connect();
    try {
      await c2.query('BEGIN');
      await c2.query('SET LOCAL ROLE koji_rls_tester');
      await c2.query("SELECT set_config('app.current_tenant_id', $1, true)", [tA]);
      await c2.query(
        `INSERT INTO app_store_documents (tenant_id, store_key, payload)
         VALUES ($1, 'ops-orders', '[{"id":"ORD-RLS-A"}]'::jsonb)
         ON CONFLICT (tenant_id, store_key) DO UPDATE SET payload = EXCLUDED.payload`,
        [tA]
      );
      await c2.query("SELECT set_config('app.current_tenant_id', $1, true)", [tB]);
      const docCross = await c2.query(
        `SELECT payload FROM app_store_documents WHERE store_key = 'ops-orders'`
      );
      assert.equal(docCross.rows.length, 0, 'FORCE RLS must block cross-tenant app_store_documents SELECT');
      await c2.query('COMMIT');
    } finally {
      await c2.query('RESET app.current_tenant_id').catch(() => undefined);
      c2.release();
    }

    // 6. Verify withTenantTransaction helper clears session GUC across pooled reuse
    const leaked = await pool.query(`SELECT NULLIF(current_setting('app.current_tenant_id', true), '') AS guc`);
    assert.equal(leaked.rows[0].guc, null, 'Pooled connection must NOT leak app.current_tenant_id after transaction');

    const countA = await withTenantTransaction(tA, async (c) => {
      const r = await c.query(`SELECT COUNT(*)::int AS cnt FROM products WHERE tenant_id = $1`, [tA]);
      return r.rows[0].cnt;
    });
    assert.ok(countA >= 1, 'Tenant A product must persist in PostgreSQL');

    // Verify migrations 001..009 enforced FORCE ROW LEVEL SECURITY on core + commerce tables
    const rlsTables = [
      'app_store_documents',
      'commerce_carts',
      'commerce_payments',
      'commerce_vouchers',
      'commerce_voucher_redemptions',
      'tenant_commerce_entitlements',
      'commerce_loyalty_ledger',
      'commerce_order_feedback',
      'navigation_versions',
      'dynamic_form_definitions',
      'dynamic_form_versions',
      'dynamic_form_submissions',
      'shift_template_versions',
      'shift_execution_logs',
      'rnd_release_snapshots',
    ];
    for (const tbl of rlsTables) {
      const rlsRow: { rows: Array<{ relforcerowsecurity: boolean }> } = await pool.query(
        `SELECT relforcerowsecurity FROM pg_class WHERE relname = $1 LIMIT 1`,
        [tbl]
      );
      assert.equal(
        rlsRow.rows[0]?.relforcerowsecurity,
        true,
        `${tbl} must have FORCE ROW LEVEL SECURITY enabled`
      );
    }

    // 7. Non-superuser cross-tenant isolation on commerce_loyalty_ledger (migration 009)
    const c3 = await pool.connect();
    try {
      await c3.query('BEGIN');
      await c3.query('SET LOCAL ROLE koji_rls_tester');
      await c3.query("SELECT set_config('app.current_tenant_id', $1, true)", [tA]);
      await c3.query(
        `INSERT INTO commerce_loyalty_ledger (tenant_id, customer_id, points_delta, balance_after, reason)
         VALUES ($1, 'cust-alpha-1', 100, 100, 'rls-smoke-award')`,
        [tA]
      );
      await c3.query("SELECT set_config('app.current_tenant_id', $1, true)", [tB]);
      const crossLoyalty = await c3.query(
        `SELECT * FROM commerce_loyalty_ledger WHERE customer_id = 'cust-alpha-1'`
      );
      assert.equal(crossLoyalty.rows.length, 0, 'FORCE RLS must block cross-tenant commerce_loyalty_ledger SELECT');
      await c3.query('COMMIT');
    } finally {
      await c3.query('RESET app.current_tenant_id').catch(() => undefined);
      c3.release();
    }

    // 7b. Non-superuser cross-tenant isolation on Migration 010 tables (navigation_versions & rnd_release_snapshots)
    const c4 = await pool.connect();
    try {
      await c4.query('BEGIN');
      await c4.query('SET LOCAL ROLE koji_rls_tester');
      await c4.query("SELECT set_config('app.current_tenant_id', $1, true)", [tA]);
      await c4.query(
        `INSERT INTO navigation_versions (tenant_id, version_number, status, items, published_by)
         VALUES ($1, 1, 'published', '[]'::jsonb, 'owner@alpha')
         ON CONFLICT (tenant_id, version_number) DO NOTHING`,
        [tA]
      );
      await c4.query(
        `INSERT INTO rnd_release_snapshots (tenant_id, project_id, version_label, snapshot_hash, approval_ref, released_by)
         VALUES ($1, 'rnd-rls-1', 'v1.0', 'sha256-rls', 'apr-1', 'owner@alpha')
         ON CONFLICT (tenant_id, project_id, version_label) DO NOTHING`,
        [tA]
      );

      let rndSpoofRejected = false;
      try {
        await c4.query('SAVEPOINT sp_rnd_b');
        await c4.query(
          `INSERT INTO rnd_release_snapshots (tenant_id, project_id, version_label, snapshot_hash, approval_ref, released_by)
           VALUES ($1, 'rnd-rls-spoof', 'v1.0', 'sha256-spoof', 'apr-s', 'spoof@alpha')`,
          [tB]
        );
      } catch {
        rndSpoofRejected = true;
        await c4.query('ROLLBACK TO SAVEPOINT sp_rnd_b');
      }
      assert.equal(rndSpoofRejected, true, 'RLS WITH CHECK must reject cross-tenant rnd_release_snapshots INSERT');

      await c4.query("SELECT set_config('app.current_tenant_id', $1, true)", [tB]);
      const crossNav = await c4.query(`SELECT * FROM navigation_versions WHERE published_by = 'owner@alpha'`);
      assert.equal(crossNav.rows.length, 0, 'FORCE RLS must block cross-tenant navigation_versions SELECT');
      const crossRnd = await c4.query(`SELECT * FROM rnd_release_snapshots WHERE project_id = 'rnd-rls-1'`);
      assert.equal(crossRnd.rows.length, 0, 'FORCE RLS must block cross-tenant rnd_release_snapshots SELECT');
      await c4.query('COMMIT');
    } finally {
      await c4.query('RESET app.current_tenant_id').catch(() => undefined);
      c4.release();
    }

    // 8. Verify rollback scripts 010 -> 009 -> 008 -> 007 and clean forward re-apply of 007..010
    const rollbacksDir = path.resolve(ROOT_DIR, 'server', 'db', 'rollbacks');
    const migrationsDir = path.resolve(ROOT_DIR, 'server', 'db', 'migrations');
    for (const rb of [
      '010_rollback_backoffice_v3.sql',
      '009_rollback_loyalty_and_feedback.sql',
      '008_rollback_commerce_hardening.sql',
      '007_rollback_public_commerce.sql',
    ]) {
      const rbSql = await fs.readFile(path.join(rollbacksDir, rb), 'utf8');
      await pool.query(rbSql);
    }
    const afterRb = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'commerce_loyalty_ledger') AS exists`
    );
    assert.equal(afterRb.rows[0].exists, false, 'Rollback 009 must drop commerce_loyalty_ledger');
    const afterRb10 = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'rnd_release_snapshots') AS exists`
    );
    assert.equal(afterRb10.rows[0].exists, false, 'Rollback 010 must drop rnd_release_snapshots');

    for (const fwd of [
      '007_public_commerce_and_storefront.sql',
      '008_commerce_hardening_and_redemptions.sql',
      '009_loyalty_ledger_and_feedback.sql',
      '010_backoffice_v3_builders_and_rnd_hardening.sql',
    ]) {
      const fwdSql = await fs.readFile(path.join(migrationsDir, fwd), 'utf8');
      await pool.query(fwdSql);
      await pool.query('INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING', [fwd]);
    }
    const afterFwd = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'commerce_loyalty_ledger') AS exists`
    );
    assert.equal(afterFwd.rows[0].exists, true, 'Forward re-apply of 007..010 must recreate commerce_loyalty_ledger');
    const afterFwd10 = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'rnd_release_snapshots') AS exists`
    );
    assert.equal(afterFwd10.rows[0].exists, true, 'Forward re-apply of 007..010 must recreate rnd_release_snapshots');

    await writeAuthoritativeStore('pg-rls-smoke.json', { ok: true, checkedAt: 12345 });
    const roundTrip = await readAuthoritativeStore<{ ok: boolean; checkedAt: number }>('pg-rls-smoke.json', {
      ok: false,
      checkedAt: 0,
    });
    assert.equal(roundTrip.ok, true);
    assert.equal(roundTrip.checkedAt, 12345);

    console.log('ALL_POSTGRESQL_MIGRATIONS_001_TO_010_ROLLBACKS_FORCE_RLS_AND_POOL_ISOLATION_TESTS_PASSED (9/9)');
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error('POSTGRES_RLS_TEST_FAILED:', err);
  process.exit(1);
});
