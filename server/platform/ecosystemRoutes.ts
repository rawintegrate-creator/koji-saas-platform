import type { Express, Request, Response } from 'express';
import { z } from 'zod';
import {
  DeliveryDispatchSchema,
  DiningTableSchema,
  FeatureFlagUpdateSchema,
  OperationalRuleGraphSchema,
  PhotoReportCreateSchema,
  RndApprovalDecisionSchema,
  RndFormulaVersionCreateSchema,
  RndIngredientSchema,
  RndSensoryEvaluationSchema,
  RndTrialBatchSchema,
  RosterEventSchema,
  ShiftColumnSchema,
  StorefrontTenantConfigSchema,
  SupportTicketCreateSchema,
} from '../../shared/schemas/kojiSchemas';
import { broadcastLiveEvent } from '../liveHub';
import { isPlatformAdminCaller, type ResolvedStaffCaller } from '../staffAuth';
import { EcosystemStore } from './ecosystemStore';
import type { PlatformStore } from './platformStore';

type ResolveCallerFn = (req: Request) => Promise<ResolvedStaffCaller | null>;
type VerifyCsrfFn = (req: Request) => boolean;

function isPlatformOp(caller: ResolvedStaffCaller | null): boolean {
  if (!caller) return false;
  if (caller.platformRole !== undefined) return isPlatformAdminCaller(caller);
  return caller.role === 'owner' && caller.email.endsWith('@rawdigital.tech');
}

export function registerEcosystemRoutes(
  app: Express,
  rootDir: string,
  platformStore: PlatformStore,
  resolveAuthenticatedCaller: ResolveCallerFn,
  verifyCsrfForCookieMutation: VerifyCsrfFn
): EcosystemStore {
  const eco = new EcosystemStore(rootDir);

  // Wire R&D approval gate into PlatformStore.releaseRndProject
  platformStore.setRndApprovalChecker(async (tenantId, projectId) => {
    const approvals = await eco.listApprovals(tenantId, projectId);
    return approvals.some((a) => a.decision === 'approved');
  });

  async function requireTenantScope(
    caller: ResolvedStaffCaller,
    req: Request,
    requiredFeatureKey?: string
  ): Promise<string> {
    const activeMemberships =
      Array.isArray(caller.memberships) && caller.memberships.length > 0
        ? caller.memberships.filter((m) => m.status === 'active')
        : [{ tenantId: (caller.tenantId || 'tenant-koji-space').trim(), role: caller.role, status: 'active' as const }];
    const defaultTenantId = activeMemberships[0]?.tenantId || (caller.tenantId || 'tenant-koji-space').trim();
    const requested =
      (req.headers['x-koji-tenant-id'] as string | undefined) ||
      (typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined) ||
      (typeof req.body?.tenantId === 'string' ? req.body.tenantId : undefined);
    const tenantId = requested?.trim() || defaultTenantId;

    const platformOp = isPlatformOp(caller);
    const hasActiveMembership = activeMemberships.some((m) => m.tenantId === tenantId);

    if (!platformOp && !hasActiveMembership) {
      throw Object.assign(new Error('Cross-tenant access denied.'), { statusCode: 403 });
    }
    const tenant = await platformStore.getTenantById(tenantId);
    if (!tenant) {
      throw Object.assign(new Error(`Tenant not found: ${tenantId}`), { statusCode: 404 });
    }
    if (tenant.status === 'suspended' || tenant.status === 'cancelled') {
      throw Object.assign(new Error(`Tenant is ${tenant.status}.`), { statusCode: 403 });
    }
    if (requiredFeatureKey) {
      const activeKeys = await platformStore.getActiveFeatureKeys(tenantId);
      if (!activeKeys.includes(requiredFeatureKey)) {
        throw Object.assign(
          new Error(`Tenant lacks active entitlement: ${requiredFeatureKey}`),
          { statusCode: 403 }
        );
      }
    }
    return tenantId;
  }

  function handleError(res: Response, err: unknown) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
      return;
    }
    const code = (err as { statusCode?: number }).statusCode || 500;
    res.status(code).json({ error: err instanceof Error ? err.message : 'Internal server error' });
  }

  /**
   * R&D Trade-Secret Isolation (§48.1):
   * Platform support / non-member superadmin roles do NOT have default read/write
   * access to tenant R&D formulas, trials, or sensory evidence.
   */
  async function requireRndTenantScope(
    caller: ResolvedStaffCaller,
    req: Request
  ): Promise<string> {
    const activeMemberships =
      Array.isArray(caller.memberships) && caller.memberships.length > 0
        ? caller.memberships.filter((m) => m.status === 'active')
        : [{ tenantId: (caller.tenantId || 'tenant-koji-space').trim(), role: caller.role, status: 'active' as const }];
    const defaultTenantId = activeMemberships[0]?.tenantId || (caller.tenantId || 'tenant-koji-space').trim();
    const requested =
      (req.headers['x-koji-tenant-id'] as string | undefined) ||
      (typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined) ||
      (typeof req.body?.tenantId === 'string' ? req.body.tenantId : undefined);
    const tenantId = requested?.trim() || defaultTenantId;

    const hasActiveMembership = activeMemberships.some((m) => m.tenantId === tenantId);
    if (!hasActiveMembership || String(caller.platformRole || '') === 'platform_support') {
      throw Object.assign(
        new Error('Superadmin/platform support does not have default read access to tenant R&D formulas or trials.'),
        { statusCode: 403, code: 'RND_TRADE_SECRET_DENIED' }
      );
    }

    return requireTenantScope(caller, req, 'rnd.product_development');
  }

  // ===================== KOJI R&D STUDIO FULL LIFECYCLE =====================
  app.get('/api/rnd/ingredients', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireRndTenantScope(caller, req);
      res.json({ ingredients: await eco.listIngredients(tenantId) });
    } catch (err) { handleError(res, err); }
  });

  app.post('/api/rnd/ingredients', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager', 'admin'].includes(caller.role)) {
      res.status(403).json({ error: 'R&D / Manager authorization required.' }); return;
    }
    try {
      const tenantId = await requireRndTenantScope(caller, req);
      const parsed = RndIngredientSchema.parse(req.body);
      const ingredient = await eco.createIngredient(tenantId, parsed);
      res.status(201).json({ ingredient });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/rnd/projects/:projectId/versions', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireRndTenantScope(caller, req);
      res.json({ versions: await eco.listFormulaVersions(tenantId, String(req.params.projectId)) });
    } catch (err) { handleError(res, err); }
  });

  app.post('/api/rnd/projects/:projectId/versions', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager', 'admin'].includes(caller.role)) {
      res.status(403).json({ error: 'R&D author role required.' }); return;
    }
    try {
      const tenantId = await requireRndTenantScope(caller, req);
      const parsed = RndFormulaVersionCreateSchema.parse(req.body);
      const version = await eco.createFormulaVersion({
        tenantId,
        projectId: String(req.params.projectId),
        ...parsed,
        authorEmail: caller.email,
      });
      res.status(201).json({ version });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/rnd/projects/:projectId/diff', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireRndTenantScope(caller, req);
      const fromId = String(req.query.from || '');
      const toId = String(req.query.to || '');
      const diff = await eco.diffFormulaVersions(tenantId, String(req.params.projectId), fromId, toId);
      res.json({ diff });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/rnd/projects/:projectId/trials', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireRndTenantScope(caller, req);
      res.json({ trials: await eco.listTrials(tenantId, String(req.params.projectId)) });
    } catch (err) { handleError(res, err); }
  });

  app.post('/api/rnd/projects/:projectId/trials', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager', 'admin'].includes(caller.role)) {
      res.status(403).json({ error: 'Authorized R&D role required.' }); return;
    }
    try {
      const tenantId = await requireRndTenantScope(caller, req);
      const parsed = RndTrialBatchSchema.parse(req.body);
      const trial = await eco.createTrial({
        tenantId,
        projectId: String(req.params.projectId),
        ...parsed,
        operatorEmail: caller.email,
      });
      res.status(201).json({ trial });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/rnd/projects/:projectId/evaluations', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireRndTenantScope(caller, req);
      res.json({ evaluations: await eco.listEvaluations(tenantId, String(req.params.projectId)) });
    } catch (err) { handleError(res, err); }
  });

  app.post('/api/rnd/projects/:projectId/evaluations', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireRndTenantScope(caller, req);
      const parsed = RndSensoryEvaluationSchema.parse(req.body);
      const evaluation = await eco.createEvaluation({
        tenantId,
        projectId: String(req.params.projectId),
        ...parsed,
        evaluatorEmail: caller.email,
      });
      res.status(201).json({ evaluation });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/rnd/projects/:projectId/approvals', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireRndTenantScope(caller, req);
      res.json({ approvals: await eco.listApprovals(tenantId, String(req.params.projectId)) });
    } catch (err) { handleError(res, err); }
  });

  app.post('/api/rnd/projects/:projectId/approvals', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Approver role required.' }); return;
    }
    try {
      const tenantId = await requireTenantScope(caller, req, 'rnd.product_development');
      const parsed = RndApprovalDecisionSchema.parse(req.body);
      const approval = await eco.recordApproval({
        tenantId,
        projectId: String(req.params.projectId),
        ...parsed,
        reviewerEmail: caller.email,
        reviewerRole: caller.role,
      });
      res.status(201).json({ approval });
    } catch (err) { handleError(res, err); }
  });

  // ===================== DYNAMIC BUILDERS (KANBAN, ROSTER, XYFLOW RULES, PHOTO REPORTS) =====================
  app.get('/api/builders/shifts', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req, 'workforce.scheduling');
      res.json({ columns: await eco.getShiftBoard(tenantId) });
    } catch (err) { handleError(res, err); }
  });

  app.put('/api/builders/shifts', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' }); return;
    }
    try {
      const tenantId = await requireTenantScope(caller, req, 'workforce.scheduling');
      const columns = z.array(ShiftColumnSchema).min(1).parse(req.body?.columns);
      res.json({ columns: await eco.saveShiftBoard(tenantId, columns, caller.email) });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/builders/roster', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req, 'workforce.scheduling');
      res.json({ events: await eco.listRosterEvents(tenantId) });
    } catch (err) { handleError(res, err); }
  });

  app.post('/api/builders/roster', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' }); return;
    }
    try {
      const tenantId = await requireTenantScope(caller, req, 'workforce.scheduling');
      const parsed = RosterEventSchema.parse(req.body);
      res.status(201).json({ event: await eco.upsertRosterEvent(tenantId, parsed) });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/builders/rules', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req);
      const [rules, executions] = await Promise.all([
        eco.listRules(tenantId),
        eco.listRuleExecutions(tenantId),
      ]);
      res.json({ rules, executions });
    } catch (err) { handleError(res, err); }
  });

  app.post('/api/builders/rules', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' }); return;
    }
    try {
      const tenantId = await requireTenantScope(caller, req);
      const parsed = OperationalRuleGraphSchema.parse(req.body);
      const rule = await eco.saveRule(tenantId, { ...parsed, actorEmail: caller.email });
      res.status(201).json({ rule });
    } catch (err) { handleError(res, err); }
  });

  app.post('/api/builders/rules/:id/execute', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Authorized operator required to execute rules.' }); return;
    }
    try {
      const tenantId = await requireTenantScope(caller, req);
      const payload = req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {};
      const execution = await eco.executeRule(tenantId, String(req.params.id), payload, caller.email);
      res.json({ execution });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/builders/photo-reports', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req);
      res.json({ reports: await eco.listPhotoReports(tenantId) });
    } catch (err) { handleError(res, err); }
  });

  app.post('/api/builders/photo-reports', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req);
      const parsed = PhotoReportCreateSchema.parse(req.body);
      const report = await eco.createPhotoReport(tenantId, { ...parsed, submittedBy: caller.email });
      res.status(201).json({ report });
    } catch (err) { handleError(res, err); }
  });

  app.patch('/api/builders/photo-reports/:id/review', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Supervisor role required to review photo reports.' }); return;
    }
    try {
      const tenantId = await requireTenantScope(caller, req);
      const reviewStatus = req.body?.reviewStatus === 'action_required' ? 'action_required' : 'approved';
      const reviewNote = String(req.body?.reviewNote || '').trim();
      const report = await eco.reviewPhotoReport(tenantId, String(req.params.id), {
        reviewStatus,
        reviewNote,
        reviewerEmail: caller.email,
      });
      res.json({ report });
    } catch (err) { handleError(res, err); }
  });

  // ===================== SUPERADMIN EXPANSION (TICKETS, FLAGS, QUOTAS) =====================
  app.get('/api/platform/tickets', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!isPlatformOp(caller)) { res.status(403).json({ error: 'Platform Owner/Admin privilege required.' }); return; }
    res.json({ tickets: await eco.listSupportTickets() });
  });

  app.post('/api/platform/tickets', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const authorizedTenantId = await requireTenantScope(caller, req);
      const parsed = SupportTicketCreateSchema.parse({ ...req.body, tenantId: authorizedTenantId });
      const ticket = await eco.createSupportTicket({ ...parsed, tenantId: authorizedTenantId, createdBy: caller.email });
      res.status(201).json({ ticket });
    } catch (err) { handleError(res, err); }
  });

  app.patch('/api/platform/tickets/:id', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!isPlatformOp(caller)) { res.status(403).json({ error: 'Platform Owner/Admin privilege required.' }); return; }
    try {
      const status = ['open', 'in_progress', 'resolved', 'closed'].includes(req.body?.status)
        ? req.body.status
        : 'in_progress';
      res.json({ ticket: await eco.updateSupportTicketStatus(String(req.params.id), status) });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/platform/flags', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!isPlatformOp(caller)) { res.status(403).json({ error: 'Platform Owner/Admin privilege required.' }); return; }
    res.json({ flags: await eco.listFeatureFlags() });
  });

  app.put('/api/platform/flags', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!isPlatformOp(caller)) { res.status(403).json({ error: 'Platform Owner/Admin privilege required.' }); return; }
    try {
      const parsed = FeatureFlagUpdateSchema.parse(req.body);
      res.json({ flag: await eco.upsertFeatureFlag(parsed) });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/platform/quotas/:tenantId', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!isPlatformOp(caller)) { res.status(403).json({ error: 'Platform Owner/Admin privilege required.' }); return; }
    res.json({ quota: await eco.getQuota(String(req.params.tenantId)) });
  });

  app.put('/api/platform/quotas/:tenantId', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!isPlatformOp(caller)) { res.status(403).json({ error: 'Platform Owner/Admin privilege required.' }); return; }
    const tenantId = String(req.params.tenantId);
    const quota = await eco.updateQuota({
      tenantId,
      maxOutlets: Math.max(1, Number(req.body?.maxOutlets) || 3),
      maxUsers: Math.max(1, Number(req.body?.maxUsers) || 25),
      maxStorageMb: Math.max(128, Number(req.body?.maxStorageMb) || 2048),
      maxAiCallsMonthly: Math.max(0, Number(req.body?.maxAiCallsMonthly) || 500),
    });
    res.json({ quota });
  });

  // ===================== ENTERPRISE OPS & MULTI-TENANT STOREFRONT / KIOSK / DISPLAY =====================
  app.get('/api/enterprise/tables', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req);
      res.json({ tables: await eco.listTables(tenantId) });
    } catch (err) { handleError(res, err); }
  });

  app.post('/api/enterprise/tables', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req);
      const parsed = DiningTableSchema.parse(req.body);
      res.status(201).json({ table: await eco.upsertTable(tenantId, parsed) });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/enterprise/dispatch', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req);
      res.json({ dispatches: await eco.listDispatches(tenantId) });
    } catch (err) { handleError(res, err); }
  });

  app.post('/api/enterprise/dispatch', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req);
      const parsed = DeliveryDispatchSchema.parse(req.body);
      res.status(201).json({ dispatch: await eco.createDispatch(tenantId, parsed) });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/enterprise/screens', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req);
      res.json({ screens: await eco.listScreens(tenantId) });
    } catch (err) { handleError(res, err); }
  });

  app.get('/api/enterprise/storefront-config', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req);
      res.json({ config: await eco.getStorefrontConfig(tenantId) });
    } catch (err) { handleError(res, err); }
  });

  app.put('/api/enterprise/storefront-config', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' }); return;
    }
    try {
      const tenantId = await requireTenantScope(caller, req);
      const parsed = StorefrontTenantConfigSchema.parse(req.body);
      res.json({ config: await eco.saveStorefrontConfig(tenantId, parsed) });
    } catch (err) { handleError(res, err); }
  });

  // Dual-Screen Customer Display sync (POS -> Customer Display via tenant-scoped SSE)
  app.get('/api/enterprise/customer-display', async (req, res) => {
    const tenantId = String(req.headers['x-koji-tenant-id'] || req.query.tenantId || 'tenant-koji-space').trim();
    const tenant = await platformStore.getTenantById(tenantId);
    if (!tenant) {
      res.status(404).json({ error: `Tenant not found: ${tenantId}` });
      return;
    }
    if (tenant.status === 'suspended' || tenant.status === 'cancelled') {
      res.status(403).json({ error: `Tenant workspace is ${tenant.status}.` });
      return;
    }
    const sfConfig = await eco.getStorefrontConfig(tenantId);
    if (!sfConfig.customerDisplayEnabled) {
      res.status(403).json({ error: 'Customer display is disabled for this tenant.' });
      return;
    }
    res.json({ display: await eco.getCustomerDisplay(tenantId) });
  });

  app.put('/api/enterprise/customer-display', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) { res.status(401).json({ error: 'Authentication required.' }); return; }
    try {
      const tenantId = await requireTenantScope(caller, req);
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      const totalIdr = items.reduce(
        (sum: number, i: { qty?: number; priceIdr?: number }) => sum + (Number(i.qty) || 0) * (Number(i.priceIdr) || 0),
        0
      );
      const status = ['idle', 'ringing', 'awaiting_payment', 'paid'].includes(req.body?.status)
        ? req.body.status
        : 'ringing';
      const display = await eco.updateCustomerDisplay(tenantId, {
        terminalId: String(req.body?.terminalId || 'POS-01'),
        items,
        totalIdr,
        status,
      });
      broadcastLiveEvent('customer_display_updated', { tenantId, display }, { tenantId });
      res.json({ display });
    } catch (err) { handleError(res, err); }
  });

  return eco;
}
