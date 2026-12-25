import type { Express, Request } from 'express';
import { createSaasDatabase, type SaasDb } from './saasDb';
import { registerCommerceRoutes } from './saasCommerceRoutes';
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
  resolveStreamScope: (req: Request) => Promise<{ tenantId: string | null; isPlatform: boolean }>;
}

export function mountSaasPlatform(
  app: Express,
  rootDir: string,
  resolveAuthenticatedCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyCsrf: (req: Request) => boolean,
  options?: { dbPath?: string }
): MountedSaasPlatform {
  const saasDb = createSaasDatabase(rootDir, options?.dbPath);
  const ctx = createTenantContextResolver(saasDb.db, resolveAuthenticatedCaller, verifyCsrf);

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

  const publicCheckoutLimiter = createRateLimiter({ windowMs: 60_000, max: 30, name: 'public_checkout' });
  app.use('/api/public/sites/:slug/checkout', publicCheckoutLimiter);
  app.use('/api/public/sites/:slug/reservations', publicCheckoutLimiter);

  registerSuperAdminRoutes(app, saasDb, ctx);
  registerCommerceRoutes(app, saasDb, ctx);
  registerWorkspaceRoutes(app, saasDb, ctx);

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

  return { saasDb, resolveStreamScope };
}
