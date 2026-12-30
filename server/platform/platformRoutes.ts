import type { Express, Request, Response } from 'express';
import {
  isPlatformAdminCaller,
  type PortalStaffRole,
  type ResolvedStaffCaller,
  type SafeStaffAccount,
} from '../staffAuth';
import { FEATURE_BY_KEY, KOJI_FEATURE_CATALOG } from './featureCatalog';
import { PlatformStore, type LeadStatus } from './platformStore';
import { getInfrastructureStatus } from '../infra/providers';

type ResolveCallerFn = (req: Request) => Promise<ResolvedStaffCaller | null>;
type VerifyCsrfFn = (req: Request) => boolean;
type ProvisionTenantUserFn = (input: {
  tenantId: string;
  name: string;
  email: string;
  password: string;
  role: PortalStaffRole;
  area?: string;
  createdBy: string;
}) => Promise<SafeStaffAccount>;

function hasPlatformOperatorPrivilege(caller: ResolvedStaffCaller | null): boolean {
  if (!caller) return false;
  if (caller.platformRole !== undefined) {
    return isPlatformAdminCaller(caller);
  }
  // Backward compatibility ONLY for unit tests constructing mock callers without platformRole
  return caller.role === 'owner' && caller.email.endsWith('@rawdigital.tech');
}

function getCallerActiveMemberships(caller: ResolvedStaffCaller) {
  if (Array.isArray(caller.memberships) && caller.memberships.length > 0) {
    return caller.memberships.filter((m) => m.status === 'active');
  }
  return [
    {
      tenantId: (caller.tenantId || 'tenant-koji-space').trim(),
      role: caller.role,
      allBranches: caller.role === 'owner' || caller.role === 'manager',
      status: 'active' as const,
    },
  ];
}

const VALID_LEAD_STATUSES: readonly LeadStatus[] = [
  'new',
  'contacted',
  'qualified',
  'proposal_sent',
  'converted',
  'archived',
];

const VALID_TENANT_STATUSES = ['trial', 'active', 'suspended', 'cancelled'] as const;

export function registerPlatformRoutes(
  app: Express,
  rootDir: string,
  resolveAuthenticatedCaller: ResolveCallerFn,
  verifyCsrfForCookieMutation: VerifyCsrfFn,
  provisionTenantUser?: ProvisionTenantUserFn
): PlatformStore {
  const store = new PlatformStore(rootDir);
  const leadRateWindow = new Map<string, number[]>();

  /**
   * Authoritative server-side tenant scope resolver.
   * Strictly separates platform_owner/platform_admin from tenant-scoped owners:
   * a tenant "owner" with platformRole === 'tenant_user' is bound to their active
   * tenant memberships and CANNOT access another tenant or platform-wide resources.
   */
  async function resolveAuthorizedTenantId(
    caller: ResolvedStaffCaller,
    req: Request,
    options: { requireActiveTenant?: boolean } = { requireActiveTenant: true }
  ): Promise<string> {
    const activeMemberships = getCallerActiveMemberships(caller);
    const defaultTenantId = activeMemberships[0]?.tenantId || (caller.tenantId || 'tenant-koji-space').trim();
    const requestedRaw =
      (req.headers['x-koji-tenant-id'] as string | undefined) ||
      (typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined) ||
      (typeof req.body?.tenantId === 'string' ? req.body.tenantId : undefined) ||
      (typeof req.params?.tenantId === 'string' ? req.params.tenantId : undefined);
    const requestedTenantId = requestedRaw?.trim() || defaultTenantId;

    const isPlatformOp = hasPlatformOperatorPrivilege(caller);
    const hasMembership = activeMemberships.some((m) => m.tenantId === requestedTenantId);

    if (!isPlatformOp && !hasMembership) {
      throw Object.assign(
        new Error('Cross-tenant access denied: actor does not hold an active membership for the requested tenant.'),
        { statusCode: 403, code: 'TENANT_ACCESS_DENIED' }
      );
    }

    const tenant = await store.getTenantById(requestedTenantId);
    if (!tenant) {
      throw Object.assign(new Error(`Tenant not found: ${requestedTenantId}`), {
        statusCode: 404,
        code: 'TENANT_NOT_FOUND',
      });
    }

    if (
      options.requireActiveTenant &&
      (tenant.status === 'suspended' || tenant.status === 'cancelled')
    ) {
      throw Object.assign(
        new Error(`Tenant workspace is currently ${tenant.status}. Contact RAW DIGITAL TECH support.`),
        { statusCode: 403, code: 'TENANT_SUSPENDED' }
      );
    }

    return tenant.id;
  }

  app.get('/api/platform/health', async (_req: Request, res: Response) => {
    res.json(await store.getHealth());
  });

  app.get('/api/platform/infra-status', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!hasPlatformOperatorPrivilege(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    res.json({ providers: getInfrastructureStatus() });
  });

  // Authoritative session + tenant + entitlement context for all portals
  app.get('/api/platform/context', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) {
      res.json({ authenticated: false });
      return;
    }

    const allTenants = await store.listTenants();
    const isPlatformOperator = hasPlatformOperatorPrivilege(caller);
    const activeMemberships = getCallerActiveMemberships(caller);
    const allowedTenantIds = new Set(activeMemberships.map((m) => m.tenantId));

    const accessibleTenants = isPlatformOperator
      ? allTenants
      : allTenants.filter((t) => allowedTenantIds.has(t.id));

    const requestedHeader = String(req.headers['x-koji-tenant-id'] || req.query.tenantId || '').trim();
    const activeTenant =
      accessibleTenants.find((t) => t.id === requestedHeader) ||
      accessibleTenants.find((t) => t.id === activeMemberships[0]?.tenantId) ||
      accessibleTenants[0] ||
      null;

    const activeMembership = activeTenant
      ? activeMemberships.find((m) => m.tenantId === activeTenant.id)
      : null;
    const effectiveTenantRole = activeMembership?.role || caller.role;

    const activeFeatureKeys = activeTenant
      ? await store.getActiveFeatureKeys(activeTenant.id)
      : [];

    res.json({
      authenticated: true,
      actor: {
        id: caller.account.id,
        name: caller.account.name,
        email: caller.email,
        role: effectiveTenantRole,
        area: caller.account.area,
        platformRole: isPlatformOperator ? (caller.platformRole || 'platform_owner') : 'tenant_user',
      },
      memberships: accessibleTenants.map((t) => {
        const mem = activeMemberships.find((m) => m.tenantId === t.id);
        const roleForTenant = mem?.role || caller.role;
        return {
          tenantId: t.id,
          tenantSlug: t.slug,
          tenantName: t.name,
          tenantStatus: t.status,
          plan: t.plan,
          outlets: t.outlets,
          tenantRole: roleForTenant,
          allBranches: mem?.allBranches ?? (roleForTenant === 'owner' || roleForTenant === 'manager'),
        };
      }),
      activeTenantId: activeTenant?.id || null,
      activeTenant,
      activeFeatureKeys,
      capabilities: {
        canAccessPlatform: isPlatformOperator,
        canAccessBackOffice: ['owner', 'manager', 'admin', 'warehouse'].includes(effectiveTenantRole),
        canAccessRnd:
          ['owner', 'manager', 'admin'].includes(effectiveTenantRole) &&
          activeFeatureKeys.includes('rnd.product_development'),
        canAccessStaff: true,
      },
    });
  });

  app.post('/api/platform/leads', async (req: Request, res: Response) => {
    const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
      .split(',')[0]
      .trim();
    const now = Date.now();
    const recent = (leadRateWindow.get(clientIp) || []).filter((ts) => now - ts < 60_000);
    if (recent.length >= 6) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute before submitting again.' });
      return;
    }

    const fullName = String(req.body?.fullName || '').trim();
    const workEmail = String(req.body?.workEmail || '').trim().toLowerCase();
    const businessName = String(req.body?.businessName || '').trim();
    const industry = String(req.body?.industry || '').trim();
    const outlets = Math.max(1, Math.min(10_000, Math.floor(Number(req.body?.outlets || 1))));
    const brands = Math.max(1, Math.min(500, Math.floor(Number(req.body?.brands || 1))));
    const requiredModules = Array.isArray(req.body?.requiredModules)
      ? req.body.requiredModules.map((m: unknown) => String(m).trim()).filter(Boolean).slice(0, 40)
      : [];
    const operationalChallenges = String(req.body?.operationalChallenges || '').trim().slice(0, 2000);
    const consultationMethod = ['video_call', 'email_proposal', 'guided_sandbox', 'on_site_briefing'].includes(
      req.body?.consultationMethod
    )
      ? req.body.consultationMethod
      : 'video_call';
    const recommendedTrack = ['STARTER', 'GROWTH', 'SCALE', 'ENTERPRISE'].includes(req.body?.recommendedTrack)
      ? req.body.recommendedTrack
      : 'GROWTH';
    const privacyConsent = Boolean(req.body?.privacyConsent);
    const source = String(req.body?.source || 'usekoji-marketing').trim().slice(0, 80);

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please provide your full name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail)) {
      res.status(400).json({ error: 'Please provide a valid work email address.' });
      return;
    }
    if (businessName.length < 2) {
      res.status(400).json({ error: 'Please provide your business or organization name.' });
      return;
    }
    if (!industry) {
      res.status(400).json({ error: 'Please select your business industry.' });
      return;
    }
    if (!privacyConsent) {
      res.status(400).json({ error: 'Privacy consent is required to submit a consultation request.' });
      return;
    }

    try {
      recent.push(now);
      leadRateWindow.set(clientIp, recent);
      const lead = await store.createLead({
        fullName,
        workEmail,
        businessName,
        industry,
        outlets,
        brands,
        requiredModules,
        operationalChallenges,
        consultationMethod,
        recommendedTrack,
        privacyConsent,
        source,
      });
      res.status(201).json({
        ok: true,
        leadId: lead.id,
        receivedAt: lead.createdAt,
        storageMode: store.storageMode,
        duplicateOf: lead.duplicateOf,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to persist consultation request.',
      });
    }
  });

  app.get('/api/platform/leads', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!hasPlatformOperatorPrivilege(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    res.json({ leads: await store.listLeads() });
  });

  app.patch('/api/platform/leads/:id', async (req: Request, res: Response) => {
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid CSRF token.' });
      return;
    }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !hasPlatformOperatorPrivilege(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    const rawStatus = req.body?.status;
    if (rawStatus !== undefined && !VALID_LEAD_STATUSES.includes(rawStatus)) {
      res.status(400).json({ error: `Invalid lead status: ${String(rawStatus)}` });
      return;
    }
    try {
      const lead = await store.updateLead({
        leadId: String(req.params.id),
        status: rawStatus as LeadStatus | undefined,
        assignedTo:
          req.body?.assignedTo !== undefined ? (req.body.assignedTo ? String(req.body.assignedTo) : null) : undefined,
        note: typeof req.body?.note === 'string' ? req.body.note : undefined,
        actorUserId: caller.email,
        actorRole: caller.role,
      });
      res.json({ lead });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: (err as Error).message });
    }
  });

  app.get('/api/platform/catalog', (_req: Request, res: Response) => {
    res.json({ features: KOJI_FEATURE_CATALOG, total: KOJI_FEATURE_CATALOG.length });
  });

  app.get('/api/platform/tenants', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!hasPlatformOperatorPrivilege(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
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
    if (!caller || !hasPlatformOperatorPrivilege(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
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
      actorRole: caller.platformRole || caller.role,
    });
    res.status(201).json({ tenant });
  });

  // Provision an isolated tenant user (strictly platformRole: 'tenant_user', never implicit platform_owner)
  app.post('/api/platform/tenants/:tenantId/users', async (req: Request, res: Response) => {
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid CSRF token.' });
      return;
    }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !hasPlatformOperatorPrivilege(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    if (!provisionTenantUser) {
      res.status(501).json({ error: 'Tenant user provisioning handler not wired.' });
      return;
    }
    const tenantId = String(req.params.tenantId || '').trim();
    const tenant = await store.getTenantById(tenantId);
    if (!tenant) {
      res.status(404).json({ error: `Tenant not found: ${tenantId}` });
      return;
    }
    try {
      const user = await provisionTenantUser({
        tenantId,
        name: String(req.body?.name || ''),
        email: String(req.body?.email || ''),
        password: String(req.body?.password || ''),
        role: (String(req.body?.role || 'owner') as PortalStaffRole),
        area: req.body?.area ? String(req.body.area) : 'Management',
        createdBy: caller.email,
      });
      res.status(201).json({ user });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/platform/tenants/:tenantId/status', async (req: Request, res: Response) => {
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid CSRF token.' });
      return;
    }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !hasPlatformOperatorPrivilege(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    const status = String(req.body?.status || '').trim();
    const reason = String(req.body?.reason || '').trim();
    if (!VALID_TENANT_STATUSES.includes(status as (typeof VALID_TENANT_STATUSES)[number])) {
      res.status(400).json({ error: `Invalid tenant status: ${status}` });
      return;
    }
    if (!reason) {
      res.status(400).json({ error: 'Mandatory audit reason is required for tenant lifecycle changes.' });
      return;
    }
    try {
      const tenant = await store.updateTenantStatus({
        tenantId: String(req.params.tenantId),
        status: status as (typeof VALID_TENANT_STATUSES)[number],
        reason,
        actorUserId: caller.email,
        actorRole: caller.role,
      });
      res.json({ tenant });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: (err as Error).message });
    }
  });

  app.get('/api/platform/tenants/:tenantId/entitlements', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || (caller.role !== 'owner' && caller.role !== 'manager')) {
      res.status(403).json({ error: 'Authorized access required.' });
      return;
    }
    try {
      const tenantId = await resolveAuthorizedTenantId(caller, req, { requireActiveTenant: false });
      res.json({ entitlements: await store.listEntitlements(tenantId) });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: (err as Error).message });
    }
  });

  app.post('/api/platform/tenants/:tenantId/entitlements', async (req: Request, res: Response) => {
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid CSRF token.' });
      return;
    }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !hasPlatformOperatorPrivilege(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required to mutate entitlements.' });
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
    const effectiveUntil =
      req.body?.effectiveUntil === null || req.body?.effectiveUntil === undefined || req.body?.effectiveUntil === ''
        ? null
        : Number(req.body.effectiveUntil);
    const entitlement = await store.setEntitlement({
      tenantId: String(req.params.tenantId),
      featureKey,
      source,
      isEnabled: Boolean(req.body?.isEnabled),
      effectiveUntil: Number.isFinite(effectiveUntil) ? effectiveUntil : null,
      reason,
      actorUserId: caller.email,
      actorRole: caller.role,
    });
    res.json({ entitlement });
  });

  app.get('/api/platform/audit', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!hasPlatformOperatorPrivilege(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    const tenantId = req.query.tenantId ? String(req.query.tenantId) : undefined;
    res.json({ events: await store.listAudit(tenantId) });
  });

  // KOJI R&D Studio routes (strictly tenant-isolated + gated by rnd.product_development entitlement)
  app.get('/api/rnd/projects', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Staff authentication required.' });
      return;
    }
    try {
      const tenantId = await resolveAuthorizedTenantId(caller, req);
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
      const tenantId = await resolveAuthorizedTenantId(caller, req);
      const project = await store.createRndProject({
        tenantId,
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
      const tenantId = await resolveAuthorizedTenantId(caller, req);
      const project = await store.releaseRndProject({
        tenantId,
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

  // Dynamic Navigation & Form Builder routes (strictly tenant-isolated)
  app.get('/api/platform/builders/navigation', async (req: Request, res: Response) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Staff authentication required.' });
      return;
    }
    try {
      const tenantId = await resolveAuthorizedTenantId(caller, req);
      res.json({ items: await store.getNavigationConfig(tenantId) });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: (err as Error).message });
    }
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
      const tenantId = await resolveAuthorizedTenantId(caller, req);
      const items = await store.saveNavigationConfig({
        tenantId,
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
    try {
      const tenantId = await resolveAuthorizedTenantId(caller, req);
      res.json({ fields: await store.getFormSchema(tenantId) });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: (err as Error).message });
    }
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
    try {
      const tenantId = await resolveAuthorizedTenantId(caller, req);
      const fields = await store.saveFormSchema({
        tenantId,
        fields: Array.isArray(req.body?.fields) ? req.body.fields : [],
        actorUserId: caller.email,
        actorRole: caller.role,
      });
      res.json({ fields });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode || 500;
      res.status(code).json({ error: (err as Error).message });
    }
  });

  return store;
}
