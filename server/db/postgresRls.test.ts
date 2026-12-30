import assert from 'node:assert/strict';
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
    // 1. Run ordered migrations 001..005 twice to prove idempotency
    const first = await runPlatformMigrations(ROOT_DIR);
    assert.equal(first.applied, true, `First migration run failed: ${first.error}`);
    const second = await runPlatformMigrations(ROOT_DIR);
    assert.equal(second.applied, true, `Second idempotent migration run failed: ${second.error}`);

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

    // 5. Verify withTenantTransaction helper + authoritative PG document store persistence
    const countA = await withTenantTransaction(tA, async (c) => {
      const r = await c.query(`SELECT COUNT(*)::int AS cnt FROM products WHERE tenant_id = $1`, [tA]);
      return r.rows[0].cnt;
    });
    assert.ok(countA >= 1, 'Tenant A product must persist in PostgreSQL');

    await writeAuthoritativeStore('pg-rls-smoke.json', { ok: true, checkedAt: 12345 });
    const roundTrip = await readAuthoritativeStore<{ ok: boolean; checkedAt: number }>('pg-rls-smoke.json', {
      ok: false,
      checkedAt: 0,
    });
    assert.equal(roundTrip.ok, true);
    assert.equal(roundTrip.checkedAt, 12345);

    console.log('ALL_POSTGRESQL_MIGRATIONS_AND_RLS_ISOLATION_TESTS_PASSED (5/5)');
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error('POSTGRES_RLS_TEST_FAILED:', err);
  process.exit(1);
});
