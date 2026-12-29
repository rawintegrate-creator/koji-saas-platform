import type { Express, Request, Response } from 'express';
import type { ResolvedStaffCaller } from '../staffAuth';
import { FEATURE_BY_KEY, KOJI_FEATURE_CATALOG } from './featureCatalog';
import { PlatformStore } from './platformStore';

type ResolveCallerFn = (req: Request) => Promise<ResolvedStaffCaller | null>;
type VerifyCsrfFn = (req: Request) => boolean;

export function registerPlatformRoutes(
  app: Express,
  rootDir: string,
  resolveAuthenticatedCaller: ResolveCallerFn,
  verifyCsrfForCookieMutation: VerifyCsrfFn
): PlatformStore {
  const store = new PlatformStore(rootDir);

  app.get('/api/platform/health', async (_req: Request, res: Response) => {
    res.json(await store.getHealth());
  });

  app.get('/api/platform/catalog', (_req: Request, res: Response) => {
    res.json({ features: KOJI_FEATURE_CATALOG, total: KOJI_FEATURE_CATALOG.length });
  });

  app.get('/api/platform/tenants', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || caller.role !== 'owner') {
      res.status(403).json({ error: 'Platform Owner access required.' });
      return;
    }
    res.json({ tenants: await store.listTenants() });
  });

  app.post('/api/platform/tenants', async (req: Request, res: Response) => {
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid CSRF token.' });
      return;
    }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || caller.role !== 'owner') {
      res.status(403).json({ error: 'Platform Owner access required.' });
      return;
    }
    const name = String(req.body?.name || '').trim();
    const slug = String(req.body?.slug || name).trim();
    const plan = ['starter', 'professional', 'enterprise'].includes(req.body?.plan)
      ? req.body.plan
      : 'starter';
    if (!name || !slug) {
      res.status(400).json({ error: 'Tenant name and slug are required.' });
      return;
    }
    const tenant = await store.createTenant({
      name,
      slug,
      plan,
      actorUserId: caller.email,
      actorRole: caller.role,
    });
    res.status(201).json({ tenant });
  });

  app.get('/api/platform/tenants/:tenantId/entitlements', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || (caller.role !== 'owner' && caller.role !== 'manager')) {
      res.status(403).json({ error: 'Authorized access required.' });
      return;
    }
    res.json({ entitlements: await store.listEntitlements(String(req.params.tenantId)) });
  });

  app.post('/api/platform/tenants/:tenantId/entitlements', async (req: Request, res: Response) => {
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid CSRF token.' });
      return;
    }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || caller.role !== 'owner') {
      res.status(403).json({ error: 'Platform Owner access required to mutate entitlements.' });
      return;
    }
    const featureKey = String(req.body?.featureKey || '').trim();
    const reason = String(req.body?.reason || '').trim();
    if (!FEATURE_BY_KEY.has(featureKey)) {
      res.status(400).json({ error: `Unknown feature key: ${featureKey}` });
      return;
    }
    if (!reason) {
      res.status(400).json({ error: 'Mandatory audit reason is required.' });
      return;
    }
    const source = ['plan', 'addon', 'override', 'trial'].includes(req.body?.source)
      ? req.body.source
      : 'override';
    const entitlement = await store.setEntitlement({
      tenantId: String(req.params.tenantId),
      featureKey,
      source,
      isEnabled: Boolean(req.body?.isEnabled),
      reason,
      actorUserId: caller.email,
      actorRole: caller.role,
    });
    res.json({ entitlement });
  });

  app.get('/api/platform/audit', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || caller.role !== 'owner') {
      res.status(403).json({ error: 'Platform Owner access required.' });
      return;
    }
    const tenantId = req.query.tenantId ? String(req.query.tenantId) : undefined;
    res.json({ events: await store.listAudit(tenantId) });
  });

  // KOJI R&D Studio routes (gated by rnd.product_development entitlement)
  app.get('/api/rnd/projects', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Staff authentication required.' });
      return;
    }
    const tenantId = String(req.query.tenantId || 'tenant-koji-space');
    try {
      res.json({ projects: await store.listRndProjects(tenantId) });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rnd/projects', async (req: Request, res: Response) => {
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid CSRF token.' });
      return;
    }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || (caller.role !== 'owner' && caller.role !== 'manager')) {
      res.status(403).json({ error: 'Owner or Manager role required.' });
      return;
    }
    try {
      const project = await store.createRndProject({
        tenantId: String(req.body?.tenantId || 'tenant-koji-space'),
        code: String(req.body?.code || ''),
        name: String(req.body?.name || ''),
        targetPriceIdr: Number(req.body?.targetPriceIdr || 0),
        estimatedHppIdr: Number(req.body?.estimatedHppIdr || 0),
        allergens: Array.isArray(req.body?.allergens) ? req.body.allergens : [],
        actorUserId: caller.email,
        actorRole: caller.role,
      });
      res.status(201).json({ project });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rnd/projects/:id/release', async (req: Request, res: Response) => {
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid CSRF token.' });
      return;
    }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || caller.role !== 'owner') {
      res.status(403).json({ error: 'Owner approval required for production release.' });
      return;
    }
    try {
      const project = await store.releaseRndProject({
        tenantId: String(req.body?.tenantId || 'tenant-koji-space'),
        projectId: String(req.params.id),
        actorUserId: caller.email,
        actorRole: caller.role,
      });
      res.json({ project });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: (err as Error).message });
    }
  });

  // Dynamic Navigation & Form Builder routes
  app.get('/api/platform/builders/navigation', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Staff authentication required.' });
      return;
    }
    const tenantId = String(req.query.tenantId || 'tenant-koji-space');
    res.json({ items: await store.getNavigationConfig(tenantId) });
  });

  app.put('/api/platform/builders/navigation', async (req: Request, res: Response) => {
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid CSRF token.' });
      return;
    }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || (caller.role !== 'owner' && caller.role !== 'manager')) {
      res.status(403).json({ error: 'Owner or Manager role required.' });
      return;
    }
    try {
      const items = await store.saveNavigationConfig({
        tenantId: String(req.body?.tenantId || 'tenant-koji-space'),
        items: Array.isArray(req.body?.items) ? req.body.items : [],
        actorUserId: caller.email,
        actorRole: caller.role,
      });
      res.json({ items });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: (err as Error).message });
    }
  });

  app.get('/api/platform/builders/forms', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Staff authentication required.' });
      return;
    }
    const tenantId = String(req.query.tenantId || 'tenant-koji-space');
    res.json({ fields: await store.getFormSchema(tenantId) });
  });

  app.put('/api/platform/builders/forms', async (req: Request, res: Response) => {
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid CSRF token.' });
      return;
    }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || (caller.role !== 'owner' && caller.role !== 'manager')) {
      res.status(403).json({ error: 'Owner or Manager role required.' });
      return;
    }
    const fields = await store.saveFormSchema({
      tenantId: String(req.body?.tenantId || 'tenant-koji-space'),
      fields: Array.isArray(req.body?.fields) ? req.body.fields : [],
      actorUserId: caller.email,
      actorRole: caller.role,
    });
    res.json({ fields });
  });

  return store;
}
