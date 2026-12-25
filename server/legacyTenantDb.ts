import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import {
  KOJI_FLAGSHIP_TENANT_ID,
  nowMs,
  safeJsonParse,
  uid,
  type SaasDb,
} from './saasDb';
import {
  getClientIp,
  logAuditEvent,
  type createTenantContextResolver,
  type ResolvedTenantAccess,
} from './tenantContext';

type TenantContextResolver = ReturnType<typeof createTenantContextResolver>;

export const LEGACY_DOC_KEYS = [
  'ops-orders',
  'group-orders',
  'site-config',
  'backoffice-state',
  'erp-state',
  'chat-messages',
  'members',
  'member-revoked-tokens',
  'point-adjustments',
  'knowledge-articles',
  'knowledge-logs',
  'knowledge-history',
] as const;

export type LegacyDocKey = (typeof LEGACY_DOC_KEYS)[number];

export interface TenantScopedRequestContext {
  tenantId: string;
  tenantSlug: string;
  branchId: string | null;
  actorEmail: string;
  actorType: 'platform' | 'tenant' | 'customer' | 'public';
  access: ResolvedTenantAccess | null;
}

const tenantStorage = new AsyncLocalStorage<TenantScopedRequestContext>();

export function getTenantRequestContext(): TenantScopedRequestContext | null {
  return tenantStorage.getStore() ?? null;
}

export function requireActiveTenantId(): string {
  const store = tenantStorage.getStore();
  if (!store?.tenantId) {
    throw new Error('TENANT_CONTEXT_MISSING: Attempted legacy store DB access without verified tenant context.');
  }
  return store.tenantId;
}

export function getActiveTenantIdOrNull(): string | null {
  return tenantStorage.getStore()?.tenantId ?? null;
}

export function runWithTenantContext<T>(ctx: TenantScopedRequestContext, fn: () => T): T {
  return tenantStorage.run(ctx, fn);
}

/**
 * Normalizes a legacy JSON file path (e.g., `/app/data/ops-orders.json`)
 * into its canonical `tenant_kv_docs` key (`ops-orders`).
 */
export function filePathToLegacyKey(filePath: string): string {
  const base = path.basename(filePath, '.json').trim().toLowerCase();
  return base;
}

export function ensureLegacyTenantTables(saasDb: SaasDb): void {
  saasDb.db.exec(`
    CREATE TABLE IF NOT EXISTS tenant_kv_docs (
      tenant_id TEXT NOT NULL,
      doc_key TEXT NOT NULL,
      data_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      updated_by TEXT,
      PRIMARY KEY (tenant_id, doc_key),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS legacy_migration_runs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('dry_run', 'completed', 'rolled_back')),
      backup_dir TEXT NOT NULL,
      migrated_keys_json TEXT NOT NULL,
      skipped_keys_json TEXT NOT NULL,
      checksum_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      rolled_back_at INTEGER,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS legacy_migration_snapshots (
      migration_id TEXT NOT NULL,
      tenant_id TEXT NOT NULL,
      doc_key TEXT NOT NULL,
      previous_json TEXT,
      PRIMARY KEY (migration_id, doc_key),
      FOREIGN KEY (migration_id) REFERENCES legacy_migration_runs(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_tenant_kv_updated ON tenant_kv_docs(tenant_id, updated_at DESC);
  `);
}

export interface LegacyTenantDbHandle {
  readDoc: <T>(tenantId: string, docKey: string, fallback: T) => T;
  writeDoc: (tenantId: string, docKey: string, data: unknown, actorEmail?: string) => void;
  deleteDoc: (tenantId: string, docKey: string) => void;
  listKeys: (tenantId: string) => string[];
  exportTenantDocs: (tenantId: string) => Record<string, unknown>;
  /** Reads a doc strictly from the current verified ALS tenant context (fail-closed if missing). */
  readScopedDoc: <T>(docKey: string, fallback: T) => T;
  /** Writes a doc strictly to the current verified ALS tenant context (fail-closed if missing). */
  writeScopedDoc: (docKey: string, data: unknown) => void;
  deleteScopedDoc: (docKey: string) => void;
  registerTenantMiddleware: (app: Express, paths: string[]) => void;
  resolvePublicTenant: (req: Request) => { tenantId: string; tenantSlug: string } | null;
}

export function createLegacyTenantDb(
  saasDb: SaasDb,
  ctx: TenantContextResolver
): LegacyTenantDbHandle {
  ensureLegacyTenantTables(saasDb);
  const { db } = saasDb;

  const readDoc = <T,>(tenantId: string, docKey: string, fallback: T): T => {
    if (!tenantId) {
      throw new Error('readDoc requires a non-empty tenantId');
    }
    const row = db
      .prepare(`SELECT data_json FROM tenant_kv_docs WHERE tenant_id = ? AND doc_key = ?`)
      .get(tenantId, docKey) as { data_json: string } | undefined;
    if (!row) return fallback;
    return safeJsonParse<T>(row.data_json, fallback);
  };

  const writeDoc = (tenantId: string, docKey: string, data: unknown, actorEmail?: string): void => {
    if (!tenantId) {
      throw new Error('writeDoc requires a non-empty tenantId');
    }
    const json = JSON.stringify(data);
    db.prepare(`
      INSERT INTO tenant_kv_docs (tenant_id, doc_key, data_json, updated_at, updated_by)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(tenant_id, doc_key) DO UPDATE SET
        data_json = excluded.data_json,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by
    `).run(tenantId, docKey, json, nowMs(), actorEmail ?? null);
  };

  const deleteDoc = (tenantId: string, docKey: string): void => {
    if (!tenantId) throw new Error('deleteDoc requires a non-empty tenantId');
    db.prepare(`DELETE FROM tenant_kv_docs WHERE tenant_id = ? AND doc_key = ?`).run(tenantId, docKey);
  };

  const listKeys = (tenantId: string): string[] => {
    if (!tenantId) throw new Error('listKeys requires a non-empty tenantId');
    const rows = db
      .prepare(`SELECT doc_key FROM tenant_kv_docs WHERE tenant_id = ? ORDER BY doc_key ASC`)
      .all(tenantId) as Array<{ doc_key: string }>;
    return rows.map((r) => r.doc_key);
  };

  const exportTenantDocs = (tenantId: string): Record<string, unknown> => {
    if (!tenantId) throw new Error('exportTenantDocs requires a non-empty tenantId');
    const rows = db
      .prepare(`SELECT doc_key, data_json FROM tenant_kv_docs WHERE tenant_id = ?`)
      .all(tenantId) as Array<{ doc_key: string; data_json: string }>;
    const out: Record<string, unknown> = {};
    for (const r of rows) {
      out[r.doc_key] = safeJsonParse<unknown>(r.data_json, null);
    }
    return out;
  };

  const readScopedDoc = <T,>(docKey: string, fallback: T): T => {
    const tid = requireActiveTenantId();
    return readDoc<T>(tid, docKey, fallback);
  };

  const writeScopedDoc = (docKey: string, data: unknown): void => {
    const store = tenantStorage.getStore();
    if (!store?.tenantId) {
      throw new Error('TENANT_CONTEXT_MISSING: Attempted writeScopedDoc without verified tenant context.');
    }
    writeDoc(store.tenantId, docKey, data, store.actorEmail);
  };

  const deleteScopedDoc = (docKey: string): void => {
    const tid = requireActiveTenantId();
    deleteDoc(tid, docKey);
  };

  const resolvePublicTenant = (req: Request): { tenantId: string; tenantSlug: string } | null => {
    const slugRaw = String(req.headers['x-tenant-slug'] || req.query.tenant || req.query.slug || '')
      .trim()
      .toLowerCase();
    if (slugRaw) {
      const row = db
        .prepare(`SELECT id, slug FROM tenants WHERE slug = ? AND status != 'archived'`)
        .get(slugRaw) as { id: string; slug: string } | undefined;
      return row ? { tenantId: row.id, tenantSlug: row.slug } : null;
    }
    // Single-origin flagship fallback when no slug is supplied on public endpoints
    const flagship = db
      .prepare(`SELECT id, slug FROM tenants WHERE id = ? AND status != 'archived'`)
      .get(KOJI_FLAGSHIP_TENANT_ID) as { id: string; slug: string } | undefined;
    return flagship ? { tenantId: flagship.id, tenantSlug: flagship.slug } : null;
  };

  const middleware = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const rawRequestedTenantId = String(
      req.headers['x-tenant-id'] ||
        req.query.tenantId ||
        (req.body && typeof req.body === 'object' && typeof (req.body as Record<string, unknown>).tenantId === 'string'
          ? (req.body as Record<string, unknown>).tenantId
          : '')
    ).trim();

    const actor = await ctx.resolveActor(req);

    if (actor) {
      // Authenticated staff caller: strictly enforce tenant membership / active support grant & branch scope!
      const access = await ctx.resolveTenantAccess(req, res);
      if (!access) return; // response already sent (403)
      const branchId = String(req.headers['x-branch-id'] || req.query.branchId || '').trim() || null;
      runWithTenantContext(
        {
          tenantId: access.tenantId,
          tenantSlug: access.tenantSlug,
          branchId,
          actorEmail: actor.email,
          actorType: access.viaSupportGrantId ? 'platform' : 'tenant',
          access,
        },
        () => next()
      );
      return;
    }

    // Unauthenticated / customer request: NEVER trust client-supplied tenantId / X-Tenant-Id!
    if (rawRequestedTenantId) {
      logAuditEvent(db, {
        tenantId: rawRequestedTenantId,
        actorType: 'customer',
        actorEmail: 'unauthenticated',
        action: 'tenant.unauthenticated_tenant_id_rejected',
        targetType: 'route',
        targetId: req.path,
        ipAddress: getClientIp(req),
      });
      res.status(403).json({
        error: 'Client-supplied tenantId is not permitted without verified tenant membership.',
        code: 'TENANT_ACCESS_DENIED',
      });
      return;
    }

    const pub = resolvePublicTenant(req);
    if (!pub) {
      res.status(404).json({ error: 'Storefront tenant not found.', code: 'TENANT_NOT_FOUND' });
      return;
    }

    runWithTenantContext(
      {
        tenantId: pub.tenantId,
        tenantSlug: pub.tenantSlug,
        branchId: null,
        actorEmail: 'public',
        actorType: 'public',
        access: null,
      },
      () => next()
    );
  };

  const registerTenantMiddleware = (app: Express, paths: string[]) => {
    for (const p of paths) {
      app.use(p, (req, res, next) => {
        void middleware(req, res, next);
      });
    }
  };

  return {
    readDoc,
    writeDoc,
    deleteDoc,
    listKeys,
    exportTenantDocs,
    readScopedDoc,
    writeScopedDoc,
    deleteScopedDoc,
    registerTenantMiddleware,
    resolvePublicTenant,
  };
}

export interface MigrationResult {
  migrationId: string;
  tenantId: string;
  status: 'dry_run' | 'completed';
  backupDir: string;
  migratedKeys: string[];
  skippedKeys: string[];
  checksums: Record<string, string>;
}

/**
 * Safely migrates legacy JSON files from `data/*.json` into `saasDb` (`tenant_kv_docs`)
 * strictly scoped to `tenantId`.
 * - Creates a timestamped backup folder before modifying DB.
 * - Computes SHA-256 checksums for every migrated file.
 * - Captures previous DB state in `legacy_migration_snapshots` for atomic rollback.
 * - Idempotent: skips keys already in `tenant_kv_docs` unless `force: true`.
 */
export async function migrateLegacyJsonFilesToTenant(
  saasDb: SaasDb,
  rootDir: string,
  tenantId: string,
  options?: { dryRun?: boolean; force?: boolean; actorEmail?: string }
): Promise<MigrationResult> {
  ensureLegacyTenantTables(saasDb);
  const { db } = saasDb;
  const dataDir = path.resolve(rootDir, 'data');
  const dryRun = Boolean(options?.dryRun);
  const force = Boolean(options?.force);
  const migrationId = uid('mig');
  const ts = nowMs();
  const backupDir = path.resolve(dataDir, 'backups', `pre-migration-${ts}`);

  const migratedKeys: string[] = [];
  const skippedKeys: string[] = [];
  const checksums: Record<string, string> = {};
  const loadedDocs: Array<{ key: string; raw: string }> = [];

  for (const key of LEGACY_DOC_KEYS) {
    const filePath = path.join(dataDir, `${key}.json`);
    let raw: string;
    try {
      raw = await fs.readFile(filePath, 'utf8');
    } catch {
      continue;
    }

    // Validate JSON before migrating
    try {
      JSON.parse(raw);
    } catch {
      skippedKeys.push(`${key} (invalid_json)`);
      continue;
    }

    checksums[key] = crypto.createHash('sha256').update(raw).digest('hex');

    const existing = db
      .prepare(`SELECT 1 AS ok FROM tenant_kv_docs WHERE tenant_id = ? AND doc_key = ?`)
      .get(tenantId, key) as { ok: number } | undefined;

    if (existing && !force) {
      skippedKeys.push(key);
      continue;
    }

    loadedDocs.push({ key, raw });
    migratedKeys.push(key);
  }

  if (dryRun) {
    db.prepare(`
      INSERT INTO legacy_migration_runs (
        id, tenant_id, status, backup_dir, migrated_keys_json, skipped_keys_json, checksum_json, created_at
      ) VALUES (?, ?, 'dry_run', '', ?, ?, ?, ?)
    `).run(migrationId, tenantId, JSON.stringify(migratedKeys), JSON.stringify(skippedKeys), JSON.stringify(checksums), ts);

    return {
      migrationId,
      tenantId,
      status: 'dry_run',
      backupDir: '',
      migratedKeys,
      skippedKeys,
      checksums,
    };
  }

  // Create physical backup of every source JSON file before transaction
  if (loadedDocs.length > 0) {
    await fs.mkdir(backupDir, { recursive: true });
    for (const d of loadedDocs) {
      await fs.writeFile(path.join(backupDir, `${d.key}.json`), d.raw, 'utf8');
    }
  }

  saasDb.transaction(() => {
    db.prepare(`
      INSERT INTO legacy_migration_runs (
        id, tenant_id, status, backup_dir, migrated_keys_json, skipped_keys_json, checksum_json, created_at
      ) VALUES (?, ?, 'completed', ?, ?, ?, ?, ?)
    `).run(
      migrationId,
      tenantId,
      loadedDocs.length > 0 ? backupDir : '',
      JSON.stringify(migratedKeys),
      JSON.stringify(skippedKeys),
      JSON.stringify(checksums),
      ts
    );

    for (const d of loadedDocs) {
      const prev = db
        .prepare(`SELECT data_json FROM tenant_kv_docs WHERE tenant_id = ? AND doc_key = ?`)
        .get(tenantId, d.key) as { data_json: string } | undefined;

      db.prepare(`
        INSERT INTO legacy_migration_snapshots (migration_id, tenant_id, doc_key, previous_json)
        VALUES (?, ?, ?, ?)
      `).run(migrationId, tenantId, d.key, prev?.data_json ?? null);

      db.prepare(`
        INSERT INTO tenant_kv_docs (tenant_id, doc_key, data_json, updated_at, updated_by)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(tenant_id, doc_key) DO UPDATE SET
          data_json = excluded.data_json,
          updated_at = excluded.updated_at,
          updated_by = excluded.updated_by
      `).run(tenantId, d.key, d.raw, ts, options?.actorEmail || 'system_migration');
    }

    logAuditEvent(db, {
      tenantId,
      actorType: 'system',
      actorEmail: options?.actorEmail || 'system_migration',
      action: 'legacy_data.migrated_to_saas_db',
      targetType: 'legacy_migration_run',
      targetId: migrationId,
      metadata: { migratedKeys, skippedKeys, backupDir: loadedDocs.length > 0 ? backupDir : null },
    });
  });

  return {
    migrationId,
    tenantId,
    status: 'completed',
    backupDir: loadedDocs.length > 0 ? backupDir : '',
    migratedKeys,
    skippedKeys,
    checksums,
  };
}

/**
 * Atomically rolls back a completed legacy migration using stored snapshots.
 */
export function rollbackLegacyMigration(
  saasDb: SaasDb,
  migrationId: string,
  actorEmail = 'platform_admin'
): { ok: true; restoredKeys: string[]; deletedKeys: string[] } {
  const { db } = saasDb;
  const run = db
    .prepare(`SELECT id, tenant_id, status FROM legacy_migration_runs WHERE id = ?`)
    .get(migrationId) as { id: string; tenant_id: string; status: string } | undefined;

  if (!run) {
    throw new Error(`Migration run "${migrationId}" not found.`);
  }
  if (run.status !== 'completed') {
    throw new Error(`Migration run "${migrationId}" cannot be rolled back (status: ${run.status}).`);
  }

  const snaps = db
    .prepare(`SELECT doc_key, previous_json FROM legacy_migration_snapshots WHERE migration_id = ?`)
    .all(migrationId) as Array<{ doc_key: string; previous_json: string | null }>;

  const restoredKeys: string[] = [];
  const deletedKeys: string[] = [];
  const ts = nowMs();

  saasDb.transaction(() => {
    for (const s of snaps) {
      if (s.previous_json === null) {
        db.prepare(`DELETE FROM tenant_kv_docs WHERE tenant_id = ? AND doc_key = ?`).run(run.tenant_id, s.doc_key);
        deletedKeys.push(s.doc_key);
      } else {
        db.prepare(`
          INSERT INTO tenant_kv_docs (tenant_id, doc_key, data_json, updated_at, updated_by)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(tenant_id, doc_key) DO UPDATE SET
            data_json = excluded.data_json,
            updated_at = excluded.updated_at,
            updated_by = excluded.updated_by
        `).run(run.tenant_id, s.doc_key, s.previous_json, ts, actorEmail);
        restoredKeys.push(s.doc_key);
      }
    }

    db.prepare(`UPDATE legacy_migration_runs SET status = 'rolled_back', rolled_back_at = ? WHERE id = ?`).run(ts, migrationId);

    logAuditEvent(db, {
      tenantId: run.tenant_id,
      actorType: 'platform',
      actorEmail,
      action: 'legacy_data.migration_rolled_back',
      targetType: 'legacy_migration_run',
      targetId: migrationId,
      metadata: { restoredKeys, deletedKeys },
    });
  });

  return { ok: true, restoredKeys, deletedKeys };
}
