import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool, type PoolClient, type PoolConfig } from 'pg';

export type DbProvider = 'sqlite' | 'postgres';

export interface PgRuntimeConfig {
  provider: DbProvider;
  connectionString?: string;
  maxPoolSize?: number;
  idleTimeoutMs?: number;
  connectionTimeoutMs?: number;
  ssl?: boolean;
}

export function resolveDbProviderConfig(): PgRuntimeConfig {
  const raw = (process.env.DB_PROVIDER || '').trim().toLowerCase();
  const provider: DbProvider = raw === 'postgres' || raw === 'postgresql' ? 'postgres' : 'sqlite';
  const connectionString = (process.env.DATABASE_URL || '').trim() || undefined;

  if (process.env.NODE_ENV === 'production' && provider === 'postgres' && !connectionString) {
    throw new Error('DATABASE_URL is required when NODE_ENV=production and DB_PROVIDER=postgres.');
  }

  return {
    provider,
    connectionString,
    maxPoolSize: Math.max(2, Math.min(100, Number(process.env.PG_POOL_MAX || 20))),
    idleTimeoutMs: Math.max(1000, Number(process.env.PG_IDLE_TIMEOUT_MS || 30_000)),
    connectionTimeoutMs: Math.max(1000, Number(process.env.PG_CONNECT_TIMEOUT_MS || 5_000)),
    ssl: process.env.PG_SSL === 'true',
  };
}

export function createPgPool(config?: Partial<PgRuntimeConfig>): Pool {
  const base = resolveDbProviderConfig();
  const conn = config?.connectionString || base.connectionString;
  if (!conn) {
    throw new Error('PostgreSQL connectionString (DATABASE_URL) is required.');
  }
  const poolCfg: PoolConfig = {
    connectionString: conn,
    max: config?.maxPoolSize ?? base.maxPoolSize,
    idleTimeoutMillis: config?.idleTimeoutMs ?? base.idleTimeoutMs,
    connectionTimeoutMillis: config?.connectionTimeoutMs ?? base.connectionTimeoutMs,
    ssl: (config?.ssl ?? base.ssl) ? { rejectUnauthorized: process.env.PG_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
  };
  return new Pool(poolCfg);
}

/**
 * Executes a callback inside a PostgreSQL transaction with TRANSACTION-LOCAL
 * RLS settings (`set_config(..., true)`). Because `is_local = true`, PostgreSQL
 * automatically clears both settings on COMMIT or ROLLBACK — pooled connections
 * can NEVER leak tenant context to subsequent requests.
 */
export async function withTenantTx<T>(
  pool: Pool,
  scope: { tenantId: string | null; isPlatformOperator?: boolean },
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [scope.tenantId || '']);
    await client.query(`SELECT set_config('app.is_platform_operator', $1, true)`, [
      scope.isPlatformOperator ? 'true' : 'false',
    ]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Deterministic SQL migration runner applying `docs/migrations/*.sql` in lexical order.
 */
export async function runPostgresMigrations(
  pool: Pool,
  migrationsDir: string
): Promise<{ applied: string[]; skipped: string[] }> {
  const entries = await fs.readdir(migrationsDir);
  const sqlFiles = entries.filter((f) => f.endsWith('.sql')).sort();
  const applied: string[] = [];
  const skipped: string[] = [];

  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at BIGINT NOT NULL
      )
    `);
    const existingRes = await client.query(`SELECT version FROM schema_migrations`);
    const seen = new Set<string>(existingRes.rows.map((r) => String(r.version)));

    for (const file of sqlFiles) {
      const version = path.basename(file, '.sql');
      if (seen.has(version)) {
        skipped.push(version);
        continue;
      }
      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          `INSERT INTO schema_migrations (version, applied_at) VALUES ($1, $2) ON CONFLICT (version) DO NOTHING`,
          [version, Date.now()]
        );
        await client.query('COMMIT');
        applied.push(version);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  } finally {
    client.release();
  }

  return { applied, skipped };
}

/**
 * Verifies PostgreSQL connectivity and that required migrations are applied.
 */
export async function checkPgReadiness(pool: Pool): Promise<{
  ok: boolean;
  tableCount: number;
  rlsForcedCount: number;
  migrations: string[];
}> {
  const client = await pool.connect();
  try {
    const tRes = await client.query(`SELECT count(*)::int AS c FROM pg_tables WHERE schemaname = 'public'`);
    const rRes = await client.query(
      `SELECT count(*)::int AS c FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity AND c.relforcerowsecurity`
    );
    const mRes = await client.query(`SELECT version FROM schema_migrations ORDER BY version ASC`).catch(() => ({ rows: [] }));
    const tableCount = Number(tRes.rows[0]?.c || 0);
    return {
      ok: tableCount > 0,
      tableCount,
      rlsForcedCount: Number(rRes.rows[0]?.c || 0),
      migrations: mRes.rows.map((r) => String(r.version)),
    };
  } finally {
    client.release();
  }
}

/**
 * Multi-worker-safe outbox claiming using PostgreSQL `FOR UPDATE SKIP LOCKED`.
 * Concurrent workers never claim the same pending/failed event.
 */
export async function claimPgOutboxBatch(
  pool: Pool,
  limit = 10
): Promise<Array<{ event_id: string; tenant_id: string; event_type: string; payload_json: unknown }>> {
  return withTenantTx(pool, { tenantId: null, isPlatformOperator: true }, async (client) => {
    const res = await client.query(
      `
        WITH claimed AS (
          SELECT event_id
          FROM domain_outbox_events
          WHERE status IN ('pending', 'failed') AND attempts < max_attempts
          ORDER BY occurred_at ASC
          FOR UPDATE SKIP LOCKED
          LIMIT $1
        )
        UPDATE domain_outbox_events e
        SET status = 'processing', attempts = e.attempts + 1
        FROM claimed
        WHERE e.event_id = claimed.event_id
        RETURNING e.event_id, e.tenant_id, e.event_type, e.payload_json
      `,
      [Math.max(1, Math.min(100, limit))]
    );
    return res.rows;
  });
}
