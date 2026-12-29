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
    const migrationsDir = path.resolve(rootDir, 'server', 'db', 'migrations');
    const files = (await fs.readdir(migrationsDir))
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const file of files) {
      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      await pgPool.query(sql);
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
  const pgPool = getPgPool();
  if (!pgPool) {
    throw new Error('DATABASE_URL is not configured for PostgreSQL transactions.');
  }
  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.current_tenant_id', $1, true)", [tenantId]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
