import type { Express, Request, Response } from 'express';
import { createSaasDatabase, KOJI_FLAGSHIP_TENANT_ID, type SaasDb } from './saasDb';
import {
  createLegacyTenantDb,
  migrateLegacyJsonFilesToTenant,
  rollbackLegacyMigration,
  type LegacyTenantDbHandle,
} from './legacyTenantDb';
import { bindLegacyTenantDb } from './opsStore';
import { registerCommerceRoutes } from './saasCommerceRoutes';
import { registerIdentityRoutes } from './identityStore';
import { registerPaymentGatewayRoutes } from './paymentGateway';
import { registerReferenceAdaptationRoutes } from './referenceAdaptations';
import { registerTransactionHubRoutes } from './transactionHub';
import { registerTotpMfaRoutes } from './totpMfa';
import { registerTenantStudioRoutes } from './tenantStudioRoutes';
import { createS3StorageAdapter, resolveS3ConfigFromEnv } from './s3StorageAdapter';
import { createLocalFsAdapter, registerTenantStorageRoutes } from './tenantStorage';
import path from 'node:path';
import { registerSuperAdminRoutes } from './saasSuperAdminRoutes';
import { registerWorkspaceRoutes } from './saasWorkspaceRoutes';
import {
  createRateLimiter,
  createTenantContextResolver,
  securityHeadersMiddleware,
} from './tenantContext';
import type { ResolvedStaffCaller } from './staffAuth';

export interface MountedSaasPlatform {
  saasDb: SaasDb;
  legacyTenantDb: LegacyTenantDbHandle;
  storageProvider: 's3' | 'local_fs';
  resolveStreamScope: (req: Request) => Promise<{ tenantId: string | null; isPlatform: boolean }>;
}

export const LEGACY_TENANT_ROUTE_PREFIXES = [
  '/api/ops',
  '/api/backoffice',
  '/api/erp',
  '/api/chat',
  '/api/members',
  '/api/knowledge',
  '/api/site-config',
  '/api/group-orders',
];

export function mountSaasPlatform(
  app: Express,
  rootDir: string,
  resolveAuthenticatedCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyCsrf: (req: Request) => boolean,
  options?: { dbPath?: string }
): MountedSaasPlatform {
  const saasDb = createSaasDatabase(rootDir, options?.dbPath);
  const ctx = createTenantContextResolver(saasDb.db, resolveAuthenticatedCaller, verifyCsrf);
  const legacyTenantDb = createLegacyTenantDb(saasDb, ctx);

  // Bind all legacy stores (ops, backoffice, erp, chat, member, knowledge) to tenant-scoped SQLite saasDb
  bindLegacyTenantDb(legacyTenantDb);

  // Global security headers + API rate limiting for SaaS endpoints
  app.use(securityHeadersMiddleware);
  const saasLimiter = createRateLimiter({ windowMs: 60_000, max: 240, name: 'saas_api' });
  app.use('/api/super-admin', saasLimiter);
  app.use('/api/saas', saasLimiter);
  app.use('/api/commerce', saasLimiter);
  app.use('/api/website', saasLimiter);
  app.use('/api/inbox', saasLimiter);
  app.use('/api/ai', saasLimiter);
  app.use('/api/hospitality', saasLimiter);
  app.use('/api/finance', saasLimiter);
  app.use('/api/inventory', saasLimiter);
  app.use('/api/crm', saasLimiter);
  app.use('/api/automations', saasLimiter);
  app.use('/api/analytics', saasLimiter);
  app.use('/api/transactions', saasLimiter);
  app.use('/api/kds', saasLimiter);
  app.use('/api/pos', saasLimiter);
  app.use('/api/recipes', saasLimiter);
  app.use('/api/marketing', saasLimiter);
  app.use('/api/tv', saasLimiter);
  app.use('/api/music', saasLimiter);

  const publicCheckoutLimiter = createRateLimiter({ windowMs: 60_000, max: 30, name: 'public_checkout' });
  app.use('/api/public/sites/:slug/checkout', publicCheckoutLimiter);
  app.use('/api/public/sites/:slug/reservations', publicCheckoutLimiter);
  app.use('/api/public/tenants/register', createRateLimiter({ windowMs: 60_000, max: 10, name: 'public_tenant_signup' }));

  // Enforce verified tenant context across ALL legacy store route prefixes
  legacyTenantDb.registerTenantMiddleware(app, LEGACY_TENANT_ROUTE_PREFIXES);

  registerSuperAdminRoutes(app, saasDb, ctx);
  registerCommerceRoutes(app, saasDb, ctx);
  registerWorkspaceRoutes(app, saasDb, ctx);
  registerIdentityRoutes(app, saasDb, ctx);
  registerPaymentGatewayRoutes(app, saasDb, ctx);
  registerReferenceAdaptationRoutes(app, saasDb, ctx);
  registerTransactionHubRoutes(app, saasDb, ctx);
  registerTotpMfaRoutes(app, saasDb, ctx);
  registerTenantStudioRoutes(app, saasDb, ctx);
  const s3Cfg = resolveS3ConfigFromEnv();
  const storageAdapter = s3Cfg
    ? createS3StorageAdapter(s3Cfg)
    : createLocalFsAdapter(process.env.TENANT_STORAGE_DIR || path.resolve(rootDir, 'storage'));
  registerTenantStorageRoutes(app, saasDb, ctx, storageAdapter);

  // Super Admin Legacy Data Migration & Rollback APIs
  app.get('/api/super-admin/migrations', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res);
    if (!actor) return;
    const runs = await saasDb.asyncDb.query(
      `SELECT * FROM legacy_migration_runs ORDER BY created_at DESC LIMIT 50`
    );
    res.json({ runs });
  });

  app.post('/api/super-admin/migrations/run', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res, { csrf: true });
    if (!actor) return;
    const tenantId = String(req.body?.tenantId || KOJI_FLAGSHIP_TENANT_ID).trim();
    const dryRun = Boolean(req.body?.dryRun);
    const force = Boolean(req.body?.force);
    try {
      const result = await migrateLegacyJsonFilesToTenant(saasDb, rootDir, tenantId, {
        dryRun,
        force,
        actorEmail: actor.email,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Migration failed.' });
    }
  });

  app.post('/api/super-admin/migrations/:id/rollback', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res, { csrf: true });
    if (!actor) return;
    try {
      const result = rollbackLegacyMigration(saasDb, String(req.params.id), actor.email);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Rollback failed.' });
    }
  });

  const resolveStreamScope = async (req: Request) => {
    const actor = await ctx.resolveActor(req);
    if (!actor) return { tenantId: null, isPlatform: false };
    const reqTid = String(req.headers['x-tenant-id'] || req.query.tenantId || '').trim();
    const matched = reqTid
      ? actor.memberships.find((m) => m.tenant_id === reqTid)
      : actor.memberships[0];
    return {
      tenantId: matched?.tenant_id ?? null,
      isPlatform: actor.isPlatformOperator,
    };
  };

  return { saasDb, legacyTenantDb, storageProvider: storageAdapter.name, resolveStreamScope };
}
