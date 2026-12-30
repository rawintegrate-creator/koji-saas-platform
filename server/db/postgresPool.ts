import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool, type PoolClient } from 'pg';

let pool: Pool | null = null;
let migrationApplied = false;

export function getPgPool(): Pool | null {
  const connectionString = (process.env.DATABASE_URL || '').trim();
  if (!connectionString) return null;

  if (!pool) {
    const needsSsl =
      process.env.PGSSLMODE === 'require' || connectionString.includes('sslmode=require');
    pool = new Pool({
      connectionString,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
  }
  return pool;
}

export async function runPlatformMigrations(
  rootDir: string
): Promise<{ applied: boolean; mode: 'postgres' | 'local-json-fallback'; error?: string }> {
  const pgPool = getPgPool();
  if (!pgPool) {
    return { applied: false, mode: 'local-json-fallback' };
  }
  if (migrationApplied) {
    return { applied: true, mode: 'postgres' };
  }
  try {
    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    const appliedRes = await pgPool.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations'
    );
    const alreadyApplied = new Set(appliedRes.rows.map((r) => r.filename));

    const migrationsDir = path.resolve(rootDir, 'server', 'db', 'migrations');
    const files = (await fs.readdir(migrationsDir))
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const file of files) {
      if (alreadyApplied.has(file)) continue;
      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      const client = await pgPool.connect();
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING', [file]);
        await client.query('COMMIT');
      } catch (migErr) {
        await client.query('ROLLBACK');
        throw migErr;
      } finally {
        client.release();
      }
    }
    migrationApplied = true;
    return { applied: true, mode: 'postgres' };
  } catch (err) {
    return { applied: false, mode: 'local-json-fallback', error: (err as Error).message };
  }
}

export async function withTenantTransaction<T>(
  tenantId: string,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const safeTenantId = (tenantId || '').trim();
  if (!safeTenantId) {
    throw new Error('Tenant ID is required for PostgreSQL tenant transaction.');
  }
  const pgPool = getPgPool();
  if (!pgPool) {
    throw new Error('DATABASE_URL is not configured for PostgreSQL transactions.');
  }
  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');
    // Transaction-local setting (is_local = true) guarantees context is cleared on COMMIT/ROLLBACK
    await client.query("SELECT set_config('app.current_tenant_id', $1, true)", [safeTenantId]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    // Defense-in-depth: explicitly reset session GUC before returning pooled connection
    await client.query('RESET app.current_tenant_id').catch(() => undefined);
    client.release();
  }
}
