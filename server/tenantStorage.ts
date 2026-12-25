import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { nowMs, uid, type SaasDb } from './saasDb';
import { getClientIp, logAuditEvent, type createTenantContextResolver } from './tenantContext';

type TenantContextResolver = ReturnType<typeof createTenantContextResolver>;

/** Public kinds are world-readable by unguessable id (product photos, branding). Private kinds need tenant auth. */
export const FILE_KINDS = {
  product: { visibility: 'public', maxBytes: 10 * 1024 * 1024, permission: 'files:write' },
  branding: { visibility: 'public', maxBytes: 5 * 1024 * 1024, permission: 'files:write' },
  website: { visibility: 'public', maxBytes: 10 * 1024 * 1024, permission: 'files:write' },
  qris: { visibility: 'public', maxBytes: 8 * 1024 * 1024, permission: 'files:write' },
  attendance: { visibility: 'private', maxBytes: 8 * 1024 * 1024, permission: 'dashboard:read' },
  document: { visibility: 'private', maxBytes: 15 * 1024 * 1024, permission: 'files:write' },
} as const;
export type FileKind = keyof typeof FILE_KINDS;

const ALLOWED_MIME: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  'image/png': { ext: 'png', magic: (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/jpeg': { ext: 'jpg', magic: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/webp': { ext: 'webp', magic: (b) => b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
  'application/pdf': { ext: 'pdf', magic: (b) => b.length > 5 && b.subarray(0, 5).toString() === '%PDF-' },
};

export interface StorageAdapter {
  readonly name: 'local_fs' | 's3';
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  remove(key: string): Promise<void>;
}

/** Safe development / single-instance adapter. Keys are validated so they can never escape the root. */
export function createLocalFsAdapter(rootDir: string): StorageAdapter {
  const root = path.resolve(rootDir);
  const resolveKey = (key: string) => {
    if (!/^[a-zA-Z0-9_\-./]+$/.test(key) || key.includes('..')) throw new Error('INVALID_STORAGE_KEY');
    const full = path.resolve(root, key);
    if (!full.startsWith(root + path.sep)) throw new Error('INVALID_STORAGE_KEY');
    return full;
  };
  return {
    name: 'local_fs',
    async put(key, data) {
      const full = resolveKey(key);
      await fs.mkdir(path.dirname(full), { recursive: true });
      await fs.writeFile(full, data);
    },
    async get(key) {
      try {
        return await fs.readFile(resolveKey(key));
      } catch {
        return null;
      }
    },
    async remove(key) {
      await fs.unlink(resolveKey(key)).catch(() => undefined);
    },
  };
}

/** S3/R2 is reported honestly: never "connected" without real credentials AND a verified round trip. */
export function getObjectStorageStatus() {
  const configured = Boolean(process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY);
  return {
    activeAdapter: (configured ? 's3' : 'local_fs') as 's3' | 'local_fs',
    s3: {
      status: configured ? 'configured_unverified' : 'not_configured',
      message: configured
        ? 'S3/R2 SigV4 adapter active (credentials present; run live upload/read probe to verify connectivity).'
        : 'No S3/R2 credentials. Using local_fs (single-instance only).',
    },
  };
}

export function ensureStorageTables(saasDb: SaasDb): void {
  saasDb.db.exec(`
    CREATE TABLE IF NOT EXISTS tenant_files (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      kind TEXT NOT NULL,
      visibility TEXT NOT NULL CHECK (visibility IN ('public','private')),
      storage_key TEXT NOT NULL,
      mime TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      original_name TEXT NOT NULL DEFAULT '',
      uploaded_by TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      deleted_at INTEGER,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_tenant_files_tenant ON tenant_files(tenant_id, deleted_at);
  `);
}

function parseDataUrl(raw: string): { mime: string; buf: Buffer } | null {
  const m = raw.match(/^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  return { mime: m[1], buf: Buffer.from(m[2], 'base64') };
}

function safeName(raw: unknown): string {
  return String(raw || '').replace(/[^\w.\- ]+/g, '').slice(0, 80);
}

export function registerTenantStorageRoutes(
  app: Express,
  saasDb: SaasDb,
  ctx: TenantContextResolver,
  adapter: StorageAdapter
): void {
  ensureStorageTables(saasDb);
  const { db } = saasDb;
  const quotaBytes = Number(process.env.TENANT_STORAGE_QUOTA_BYTES || 1024 * 1024 * 1024);

  const usageOf = (tenantId: string): number =>
    Number((db.prepare(`SELECT COALESCE(SUM(size_bytes),0) AS s FROM tenant_files WHERE tenant_id = ? AND deleted_at IS NULL`).get(tenantId) as { s: number }).s);

  app.post('/api/files', async (req: Request, res: Response) => {
    const kind = String(req.body?.kind || '') as FileKind;
    const spec = FILE_KINDS[kind];
    if (!spec) {
      res.status(400).json({ error: 'Unknown file kind.', code: 'FILE_KIND_INVALID' });
      return;
    }
    const access = await ctx.resolveTenantAccess(req, res, { permission: spec.permission, csrf: true });
    if (!access) return;

    const parsed = parseDataUrl(String(req.body?.dataUrl || ''));
    if (!parsed) {
      res.status(400).json({ error: 'dataUrl must be a base64 data URL.', code: 'FILE_FORMAT_INVALID' });
      return;
    }
    const type = ALLOWED_MIME[parsed.mime];
    if (!type || (parsed.mime === 'application/pdf' && kind !== 'document')) {
      res.status(415).json({ error: 'File type not allowed for this kind.', code: 'FILE_TYPE_REJECTED' });
      return;
    }
    if (parsed.buf.byteLength > spec.maxBytes) {
      res.status(413).json({ error: 'File too large.', code: 'FILE_TOO_LARGE' });
      return;
    }
    // Declared MIME must match real content (blocks e.g. HTML/SVG/script renamed to .png)
    if (!type.magic(parsed.buf)) {
      res.status(415).json({ error: 'File content does not match its declared type.', code: 'FILE_CONTENT_MISMATCH' });
      return;
    }
    if (usageOf(access.tenantId) + parsed.buf.byteLength > quotaBytes) {
      res.status(413).json({ error: 'Tenant storage quota exceeded.', code: 'STORAGE_QUOTA_EXCEEDED' });
      return;
    }

    const id = uid('fil');
    const key = `tenants/${access.tenantId}/${kind}/${id}.${type.ext}`;
    const sha = crypto.createHash('sha256').update(parsed.buf).digest('hex');
    await adapter.put(key, parsed.buf);
    db.prepare(`
      INSERT INTO tenant_files (id, tenant_id, branch_id, kind, visibility, storage_key, mime, size_bytes, sha256, original_name, uploaded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, access.tenantId, String(req.headers['x-branch-id'] || '') || null, kind, spec.visibility, key, parsed.mime, parsed.buf.byteLength, sha, safeName(req.body?.name), access.actor.email, nowMs());
    logAuditEvent(db, {
      tenantId: access.tenantId, actorType: 'tenant', actorEmail: access.actor.email,
      action: 'file.uploaded', targetType: 'tenant_file', targetId: id,
      metadata: { kind, bytes: parsed.buf.byteLength }, ipAddress: getClientIp(req),
    });
    res.status(201).json({ id, kind, visibility: spec.visibility, url: `/files/${access.tenantId}/${id}`, sizeBytes: parsed.buf.byteLength });
  });

  app.get('/api/files', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'files:write' });
    if (!access) return;
    const files = db.prepare(`SELECT id, kind, visibility, mime, size_bytes, original_name, uploaded_by, created_at FROM tenant_files WHERE tenant_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`).all(access.tenantId);
    res.json({ files });
  });

  app.get('/api/files/usage', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'files:write' });
    if (!access) return;
    res.json({ usedBytes: usageOf(access.tenantId), quotaBytes, ...getObjectStorageStatus() });
  });

  app.delete('/api/files/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'files:write', csrf: true });
    if (!access) return;
    const row = db.prepare(`SELECT id, storage_key FROM tenant_files WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`).get(String(req.params.id), access.tenantId) as { id: string; storage_key: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'File not found in active tenant.' });
      return;
    }
    await adapter.remove(row.storage_key);
    db.prepare(`UPDATE tenant_files SET deleted_at = ? WHERE id = ?`).run(nowMs(), row.id);
    logAuditEvent(db, { tenantId: access.tenantId, actorType: 'tenant', actorEmail: access.actor.email, action: 'file.deleted', targetType: 'tenant_file', targetId: row.id, ipAddress: getClientIp(req) });
    res.json({ ok: true });
  });

  // Serving. The tenant id in the URL is NEVER trusted: the row must match it, and private files need verified membership.
  app.get('/files/:tenantId/:id', async (req: Request, res: Response) => {
    const row = db.prepare(`SELECT * FROM tenant_files WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`).get(String(req.params.id), String(req.params.tenantId)) as
      | { tenant_id: string; visibility: string; storage_key: string; mime: string; sha256: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    if (row.visibility === 'private') {
      const actor = await ctx.resolveActor(req);
      const member = actor?.memberships.some((m) => m.tenant_id === row.tenant_id);
      if (!actor || !member) {
        res.status(actor ? 403 : 401).json({ error: 'Private file requires tenant membership.', code: 'FILE_ACCESS_DENIED' });
        return;
      }
    }
    const data = await adapter.get(row.storage_key);
    if (!data) {
      res.status(404).json({ error: 'File content missing.' });
      return;
    }
    res.setHeader('Content-Type', row.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', row.visibility === 'private' ? 'private, no-store' : 'public, max-age=3600');
    res.setHeader('ETag', `"${row.sha256}"`);
    res.send(data);
  });
}
