import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { Pool, PoolClient } from 'pg';
import { createPgPool, resolveDbProviderConfig, withTenantTx, type DbProvider } from './pgRuntime';

export type SqlParam = string | number | bigint | boolean | null | Uint8Array;

export interface AsyncDbScope {
  tenantId: string | null;
  isPlatformOperator?: boolean;
  userEmail?: string | null;
}

export interface AsyncDbExecutor {
  readonly provider: DbProvider;
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | null>;
  execute(sql: string, params?: SqlParam[]): Promise<{ rowCount: number }>;
}

export interface AsyncDatabase extends AsyncDbExecutor {
  withTransaction<T>(scope: AsyncDbScope, fn: (tx: AsyncDbExecutor) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/**
 * Converts SQLite-style `?` positional placeholders into PostgreSQL `$1, $2, ...`
 * placeholders while ignoring `?` inside single-quoted string literals.
 */
export function toPostgresPlaceholders(sql: string): string {
  let idx = 0;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += sql[i + 1];
        i++;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }
    if (!inSingleQuote && ch === '?') {
      idx++;
      out += `$${idx}`;
      continue;
    }
    out += ch;
  }
  return out;
}

function toSqliteParam(val: SqlParam): SQLInputValue {
  if (typeof val === 'boolean') return val ? 1 : 0;
  return val;
}

function wrapPgClient(client: PoolClient): AsyncDbExecutor {
  return {
    provider: 'postgres',
    async query<T>(sql: string, params: SqlParam[] = []) {
      const res = await client.query(toPostgresPlaceholders(sql), params);
      return res.rows as T[];
    },
    async queryOne<T>(sql: string, params: SqlParam[] = []) {
      const res = await client.query(toPostgresPlaceholders(sql), params);
      return (res.rows[0] as T | undefined) ?? null;
    },
    async execute(sql: string, params: SqlParam[] = []) {
      const res = await client.query(toPostgresPlaceholders(sql), params);
      return { rowCount: res.rowCount ?? 0 };
    },
  };
}

export function createAsyncPostgresDb(pool: Pool): AsyncDatabase {
  return {
    provider: 'postgres',
    async query<T>(sql: string, params: SqlParam[] = []) {
      const res = await pool.query(toPostgresPlaceholders(sql), params);
      return res.rows as T[];
    },
    async queryOne<T>(sql: string, params: SqlParam[] = []) {
      const res = await pool.query(toPostgresPlaceholders(sql), params);
      return (res.rows[0] as T | undefined) ?? null;
    },
    async execute(sql: string, params: SqlParam[] = []) {
      const res = await pool.query(toPostgresPlaceholders(sql), params);
      return { rowCount: res.rowCount ?? 0 };
    },
    async withTransaction<T>(scope: AsyncDbScope, fn: (tx: AsyncDbExecutor) => Promise<T>) {
      return withTenantTx(pool, { tenantId: scope.tenantId, isPlatformOperator: scope.isPlatformOperator }, async (client) => {
        if (scope.userEmail) {
          await client.query(`SELECT set_config('app.current_user_email', $1, true)`, [scope.userEmail]);
        }
        return fn(wrapPgClient(client));
      });
    },
    async close() {
      await pool.end();
    },
  };
}

export function createAsyncSqliteDb(db: DatabaseSync): AsyncDatabase {
  const execImpl: AsyncDbExecutor = {
    provider: 'sqlite',
    async query<T>(sql: string, params: SqlParam[] = []) {
      return db.prepare(sql).all(...params.map(toSqliteParam)) as T[];
    },
    async queryOne<T>(sql: string, params: SqlParam[] = []) {
      const row = db.prepare(sql).get(...params.map(toSqliteParam)) as T | undefined;
      return row ?? null;
    },
    async execute(sql: string, params: SqlParam[] = []) {
      const info = db.prepare(sql).run(...params.map(toSqliteParam));
      return { rowCount: Number(info.changes ?? 0) };
    },
  };

  return {
    ...execImpl,
    async withTransaction<T>(_scope: AsyncDbScope, fn: (tx: AsyncDbExecutor) => Promise<T>) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(execImpl);
        db.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    },
    async close() {
      db.close();
    },
  };
}

/**
 * Resolves the configured database provider with NO silent production fallback.
 * When `NODE_ENV=production` and `DB_PROVIDER=postgres`, missing `DATABASE_URL` throws immediately.
 */
export function resolveAsyncDatabase(sqliteFallback?: DatabaseSync): AsyncDatabase {
  const cfg = resolveDbProviderConfig();
  if (cfg.provider === 'postgres') {
    const pool = createPgPool(cfg);
    return createAsyncPostgresDb(pool);
  }
  if (!sqliteFallback) {
    throw new Error('SQLite database instance required when DB_PROVIDER=sqlite.');
  }
  return createAsyncSqliteDb(sqliteFallback);
}
