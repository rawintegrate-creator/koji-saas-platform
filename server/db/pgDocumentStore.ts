import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getPgPool, withTenantTransaction } from './postgresPool';

/**
 * KOJI Authoritative Multi-Tenant PostgreSQL / Dev-JSON Repository Adapter
 *
 * Persistence Contract:
 * 1. Global platform control-plane documents (`platform-state`, `staff-accounts`,
 *    etc.) use `platform_global_documents` via `readAuthoritativeStore` /
 *    `writeAuthoritativeStore`.
 * 2. Tenant-scoped operational stores (`ops-orders`, `backoffice-state`,
 *    `erp-state`, `members`, `chat-messages`, `knowledge-state`,
 *    `notifications-config`, `site-config`, `group-orders`) MUST use
 *    `readTenantAuthoritativeStore` / `writeTenantAuthoritativeStore`:
 *    - When DATABASE_URL is configured, PostgreSQL `app_store_documents`
 *      enforces `(tenant_id, store_key)` primary key + FORCE ROW LEVEL SECURITY
 *      inside `withTenantTransaction`.
 *    - Production fails closed when REQUIRE_POSTGRES=true and DATABASE_URL is missing.
 *    - In local dev/test (without DATABASE_URL), data is strictly partitioned under
 *      `data/tenants/<tenantId>/<storeKey>.json` — non-KOJI-SPACE tenants can
 *      NEVER read or overwrite `data/<storeKey>.json`.
 */

const SAFE_TENANT_RE = /^[a-z0-9][a-z0-9-]{1,78}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const LEGACY_DEFAULT_TENANT_ID = 'tenant-koji-space';

const tenantUuidCache = new Map<string, string>();
let pgGlobalTableReady = false;

export function assertValidTenantId(tenantId: string): string {
  const cleaned = String(tenantId || '').trim().toLowerCase();
  if (!cleaned || !SAFE_TENANT_RE.test(cleaned)) {
    throw new Error(`Invalid or missing tenantId for scoped storage: "${tenantId}"`);
  }
  return cleaned;
}

function storeKeyFromPath(filePath: string): string {
  return path.basename(filePath).replace(/\.json$/i, '').toLowerCase();
}

export function tenantScopedDevPath(baseFilePath: string, tenantId: string): string {
  const safeTenant = assertValidTenantId(tenantId);
  const dir = path.dirname(baseFilePath);
  const fileName = path.basename(baseFilePath);
  return path.resolve(dir, 'tenants', safeTenant, fileName);
}

export function assertPersistencePolicy(): 'postgres' | 'dev-json' {
  const hasPg = Boolean((process.env.DATABASE_URL || '').trim());
  if (hasPg) return 'postgres';
  if (process.env.REQUIRE_POSTGRES === 'true') {
    throw new Error('REQUIRE_POSTGRES=true requires DATABASE_URL to be configured. Refusing JSON fallback.');
  }
  return 'dev-json';
}

async function ensurePgGlobalTable(): Promise<void> {
  if (pgGlobalTableReady) return;
  const pool = getPgPool();
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS platform_global_documents (
      store_key TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  pgGlobalTableReady = true;
}

/**
 * Resolves a tenant slug / app tenantId (e.g. `tenant-koji-space` or `koji-space`)
 * to its canonical PostgreSQL `tenants.id` UUID. Never falls back to another tenant!
 */
export async function resolvePgTenantUuid(tenantId: string): Promise<string> {
  const clean = assertValidTenantId(tenantId);
  if (UUID_RE.test(clean)) return clean;

  const cached = tenantUuidCache.get(clean);
  if (cached) return cached;

  const pool = getPgPool();
  if (!pool) {
    throw new Error('DATABASE_URL is not configured for tenant UUID resolution.');
  }
  const normalizedSlug = clean.replace(/^tenant-/, '');
  const res = await pool.query<{ id: string }>(
    `SELECT id FROM tenants WHERE slug = $1 OR slug = $2 LIMIT 1`,
    [clean, normalizedSlug]
  );
  const uuid = res.rows[0]?.id;
  if (!uuid) {
    throw new Error(`Tenant "${tenantId}" is not registered in PostgreSQL tenants table.`);
  }
  tenantUuidCache.set(clean, uuid);
  return uuid;
}

// ---------- Platform-Global Control Plane Store ----------

export async function readAuthoritativeStore<T>(filePath: string, fallback: T): Promise<T> {
  const mode = assertPersistencePolicy();
  if (mode === 'postgres') {
    const pool = getPgPool()!;
    await ensurePgGlobalTable();
    const key = storeKeyFromPath(filePath);
    const res = await pool.query<{ payload: T }>(
      'SELECT payload FROM platform_global_documents WHERE store_key = $1 LIMIT 1',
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
    await ensurePgGlobalTable();
    const key = storeKeyFromPath(filePath);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO platform_global_documents (store_key, payload, version, updated_at)
         VALUES ($1, $2::jsonb, 1, now())
         ON CONFLICT (store_key) DO UPDATE
         SET payload = EXCLUDED.payload,
             version = platform_global_documents.version + 1,
             updated_at = now()`,
        [key, JSON.stringify(data)]
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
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

// ---------- Strictly Tenant-Scoped Operational Store (PostgreSQL FORCE RLS) ----------

export async function readTenantAuthoritativeStore<T>(
  baseFilePath: string,
  tenantId: string,
  fallback: T
): Promise<T> {
  const safeTenant = assertValidTenantId(tenantId);
  const mode = assertPersistencePolicy();

  if (mode === 'postgres') {
    const tenantUuid = await resolvePgTenantUuid(safeTenant);
    const key = storeKeyFromPath(baseFilePath);
    return withTenantTransaction(tenantUuid, async (client) => {
      const res = await client.query<{ payload: T }>(
        `SELECT payload FROM app_store_documents
         WHERE tenant_id = $1 AND store_key = $2
         LIMIT 1`,
        [tenantUuid, key]
      );
      if (res.rows.length > 0 && res.rows[0].payload !== undefined && res.rows[0].payload !== null) {
        return res.rows[0].payload;
      }
      return fallback;
    });
  }

  const partitionedPath = tenantScopedDevPath(baseFilePath, safeTenant);
  try {
    const raw = await fs.readFile(partitionedPath, 'utf8');
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    // Migration compatibility ONLY for canonical KOJI SPACE legacy files.
    // All other tenants start strictly empty and NEVER read legacy root files.
    if (safeTenant === LEGACY_DEFAULT_TENANT_ID) {
      try {
        const legacyRaw = await fs.readFile(baseFilePath, 'utf8');
        const legacyParsed = JSON.parse(legacyRaw) as T;
        return legacyParsed ?? fallback;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

export async function writeTenantAuthoritativeStore(
  baseFilePath: string,
  tenantId: string,
  data: unknown
): Promise<void> {
  const safeTenant = assertValidTenantId(tenantId);
  const mode = assertPersistencePolicy();

  if (mode === 'postgres') {
    const tenantUuid = await resolvePgTenantUuid(safeTenant);
    const key = storeKeyFromPath(baseFilePath);
    await withTenantTransaction(tenantUuid, async (client) => {
      await client.query(
        `INSERT INTO app_store_documents (tenant_id, store_key, payload, version, updated_at)
         VALUES ($1, $2, $3::jsonb, 1, now())
         ON CONFLICT (tenant_id, store_key) DO UPDATE
         SET payload = EXCLUDED.payload,
             version = app_store_documents.version + 1,
             updated_at = now()`,
        [tenantUuid, key, JSON.stringify(data)]
      );
    });
    return;
  }

  const partitionedPath = tenantScopedDevPath(baseFilePath, safeTenant);
  const dir = path.dirname(partitionedPath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${partitionedPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmpPath, partitionedPath);
}

export async function deleteTenantAuthoritativeStore(
  baseFilePath: string,
  tenantId: string
): Promise<void> {
  const safeTenant = assertValidTenantId(tenantId);
  const mode = assertPersistencePolicy();

  if (mode === 'postgres') {
    const tenantUuid = await resolvePgTenantUuid(safeTenant);
    const key = storeKeyFromPath(baseFilePath);
    await withTenantTransaction(tenantUuid, async (client) => {
      await client.query(
        `DELETE FROM app_store_documents WHERE tenant_id = $1 AND store_key = $2`,
        [tenantUuid, key]
      );
    });
    return;
  }

  const partitionedPath = tenantScopedDevPath(baseFilePath, safeTenant);
  await fs.unlink(partitionedPath).catch(() => undefined);
}
