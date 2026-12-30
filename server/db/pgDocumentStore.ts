import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getPgPool } from './postgresPool';

/**
 * KOJI Authoritative PostgreSQL / Dev-JSON Repository Adapter
 *
 * Persistence Contract:
 * 1. When DATABASE_URL is set, PostgreSQL (`app_store_documents`) is the SOLE
 *    authoritative persistence layer. Production fails closed on DB error
 *    (no silent fallback to local JSON).
 * 2. When DATABASE_URL is NOT set, fails closed if REQUIRE_POSTGRES=true;
 *    otherwise uses atomic temp-file + fs.rename local JSON persistence for
 *    development and isolated automated testing.
 */

let pgTableReady = false;

async function ensurePgDocTable(): Promise<void> {
  if (pgTableReady) return;
  const pool = getPgPool();
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_store_documents (
      store_key TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  pgTableReady = true;
}

function storeKeyFromPath(filePath: string): string {
  return path.basename(filePath).replace(/\.json$/i, '').toLowerCase();
}

export function assertPersistencePolicy(): 'postgres' | 'dev-json' {
  const hasPg = Boolean((process.env.DATABASE_URL || '').trim());
  if (hasPg) return 'postgres';
  if (process.env.REQUIRE_POSTGRES === 'true') {
    throw new Error('REQUIRE_POSTGRES=true requires DATABASE_URL to be configured. Refusing JSON fallback.');
  }
  return 'dev-json';
}

export async function readAuthoritativeStore<T>(filePath: string, fallback: T): Promise<T> {
  const mode = assertPersistencePolicy();
  if (mode === 'postgres') {
    const pool = getPgPool()!;
    await ensurePgDocTable();
    const key = storeKeyFromPath(filePath);
    const res = await pool.query<{ payload: T }>(
      'SELECT payload FROM app_store_documents WHERE store_key = $1 LIMIT 1',
      [key]
    );
    if (res.rows.length > 0 && res.rows[0].payload !== undefined && res.rows[0].payload !== null) {
      return res.rows[0].payload;
    }
    return fallback;
  }

  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export async function writeAuthoritativeStore(filePath: string, data: unknown): Promise<void> {
  const mode = assertPersistencePolicy();
  if (mode === 'postgres') {
    const pool = getPgPool()!;
    await ensurePgDocTable();
    const key = storeKeyFromPath(filePath);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO app_store_documents (store_key, payload, version, updated_at)
         VALUES ($1, $2::jsonb, 1, now())
         ON CONFLICT (store_key) DO UPDATE
         SET payload = EXCLUDED.payload,
             version = app_store_documents.version + 1,
             updated_at = now()`,
        [key, JSON.stringify(data)]
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    return;
  }

  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmpPath, filePath);
}
