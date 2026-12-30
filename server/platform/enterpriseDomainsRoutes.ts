import type { Express, Request, Response } from 'express';
import { z } from 'zod';
import { verifyPaymentWebhookSignature } from '../infra/providers';
import { isPlatformAdminCaller, type ResolvedStaffCaller } from '../staffAuth';
import { EnterpriseDomainsStore } from './enterpriseDomainsStore';
import type { PlatformStore } from './platformStore';

type ResolveCallerFn = (req: Request) => Promise<ResolvedStaffCaller | null>;
type VerifyCsrfFn = (req: Request) => boolean;

const SubscriptionUpsertSchema = z.object({
  tenantId: z.string().min(2).max(80),
  planCode: z.enum(['starter', 'growth', 'scale', 'enterprise']),
  status: z.enum(['trial', 'active', 'past_due', 'grace_period', 'suspended', 'cancelled']),
  billingCycle: z.enum(['monthly', 'annual']).default('monthly'),
  outletCount: z.number().int().min(1).max(10000),
  baseAmountIdr: z.number().min(0).max(10_000_000_000),
});

const InvoiceGenerateSchema = z.object({
  tenantId: z.string().min(2).max(80),
  periodLabel: z.string().min(4).max(24),
  subtotalIdr: z.number().min(0).max(10_000_000_000),
  taxRatePct: z.number().min(0).max(30).optional(),
  dueDays: z.number().int().min(1).max(90).optional(),
});

const InvoiceReconcileSchema = z.object({
  paymentChannel: z.string().min(2).max(60),
  paymentProviderRef: z.string().min(2).max(120),
});

const FranchiseAgreementSchema = z.object({
  franchiseeName: z.string().min(2).max(120),
  outletName: z.string().min(2).max(120),
  brandName: z.string().min(1).max(80).default('Primary Brand'),
  royaltyRatePct: z.number().min(0).max(50),
  marketingFeePct: z.number().min(0).max(25).default(0),
  fixedMonthlyFeeIdr: z.number().min(0).max(1_000_000_000).default(0),
  complianceScore: z.number().min(0).max(100).optional(),
});

const RoyaltyCalcSchema = z.object({
  agreementId: z.string().min(2).max(80),
  periodKey: z.string().regex(/^\d{4}-\d{2}$/, 'periodKey must be YYYY-MM'),
  grossRevenueIdr: z.number().min(0).max(100_000_000_000),
});

const InvestorDocSchema = z.object({
  title: z.string().min(3).max(140),
  category: z.enum(['financial_summary', 'board_pack', 'audit_report', 'growth_update']),
  periodLabel: z.string().min(2).max(32),
  summary: z.string().min(5).max(800),
  expiryDays: z.number().int().min(1).max(365).optional(),
});

function isPlatformOp(caller: ResolvedStaffCaller | null): boolean {
  if (!caller) return false;
  if (caller.platformRole !== undefined) return isPlatformAdminCaller(caller);
  return caller.role === 'owner' && caller.email.endsWith('@rawdigital.tech');
}

export function registerEnterpriseDomainRoutes(
  app: Express,
  rootDir: string,
  platformStore: PlatformStore,
  resolveAuthenticatedCaller: ResolveCallerFn,
  verifyCsrfForCookieMutation: VerifyCsrfFn
): EnterpriseDomainsStore {
  const store = new EnterpriseDomainsStore(rootDir);

  async function resolveTenant(caller: ResolvedStaffCaller, req: Request): Promise<string> {
    const activeMemberships =
      Array.isArray(caller.memberships) && caller.memberships.length > 0
        ? caller.memberships.filter((m) => m.status === 'active')
        : [{ tenantId: (caller.tenantId || 'tenant-koji-space').trim(), role: caller.role, status: 'active' as const }];
    const requested =
      (req.headers['x-koji-tenant-id'] as string | undefined) ||
      (typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined) ||
      (typeof req.body?.tenantId === 'string' ? req.body.tenantId : undefined);
    const tenantId = requested?.trim() || activeMemberships[0]?.tenantId || 'tenant-koji-space';

    if (!isPlatformOp(caller) && !activeMemberships.some((m) => m.tenantId === tenantId)) {
      throw Object.assign(new Error('Cross-tenant access denied.'), { statusCode: 403 });
    }
    const tenant = await platformStore.getTenantById(tenantId);
    if (!tenant) throw Object.assign(new Error(`Tenant not found: ${tenantId}`), { statusCode: 404 });
    if (tenant.status === 'suspended' || tenant.status === 'cancelled') {
      throw Object.assign(new Error(`Tenant workspace is ${tenant.status}.`), { statusCode: 403 });
    }
    return tenantId;
  }

  function sendErr(res: Response, err: unknown) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
      return;
    }
    const code = (err as { statusCode?: number }).statusCode || 500;
    res.status(code).json({ error: err instanceof Error ? err.message : 'Internal server error' });
  }

  // ===================== A. PLATFORM BILLING, INVOICING & DUNNING =====================
  app.get('/api/platform/billing/overview', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!isPlatformOp(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    const tenantId = typeof req.query.tenantId === 'string' && req.query.tenantId.trim()
      ? req.query.tenantId.trim()
      : undefined;
    res.json(await store.getBillingOverview(tenantId));
  });

  app.post('/api/platform/billing/subscriptions', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !isPlatformOp(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    try {
      const parsed = SubscriptionUpsertSchema.parse(req.body);
      const subscription = await store.upsertSubscription({ ...parsed, actorEmail: caller.email });
      res.status(200).json({ subscription });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/platform/billing/invoices/generate', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !isPlatformOp(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    try {
      const parsed = InvoiceGenerateSchema.parse(req.body);
      const result = await store.generateInvoice({ ...parsed, actorEmail: caller.email });
      res.status(result.duplicate ? 200 : 201).json(result);
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/platform/billing/invoices/:id/reconcile', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !isPlatformOp(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    try {
      const parsed = InvoiceReconcileSchema.parse(req.body);
      const invoice = await store.reconcileInvoicePayment({
        invoiceId: String(req.params.id),
        ...parsed,
        actorEmail: caller.email,
      });
      res.json({ invoice });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/platform/billing/invoices/:id/dunning', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !isPlatformOp(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    try {
      const result = await store.advanceDunning({
        invoiceId: String(req.params.id),
        note: String(req.body?.note || ''),
        actorEmail: caller.email,
      });
      res.json(result);
    } catch (err) { sendErr(res, err); }
  });

  // Fail-closed HMAC-SHA256 payment webhook endpoint (never simulates success without configured secret)
  app.post('/api/platform/billing/webhook', async (req, res) => {
    const signature = String(req.headers['x-koji-payment-signature'] || req.headers['x-callback-signature'] || '');
    const rawBody = JSON.stringify(req.body || {});
    if (!verifyPaymentWebhookSignature(rawBody, signature)) {
      res.status(401).json({ error: 'Invalid or unconfigured payment webhook signature.' });
      return;
    }
    try {
      const invoiceId = String(req.body?.invoiceId || '').trim();
      const providerRef = String(req.body?.providerRef || '').trim();
      const channel = String(req.body?.channel || process.env.PAYMENT_PROVIDER || 'gateway-webhook').trim();
      if (!invoiceId || !providerRef) {
        res.status(400).json({ error: 'invoiceId and providerRef are required.' });
        return;
      }
      const invoice = await store.reconcileInvoicePayment({
        invoiceId,
        paymentChannel: channel,
        paymentProviderRef: providerRef,
        actorEmail: `webhook:${channel}`,
      });
      res.json({ ok: true, invoice });
    } catch (err) { sendErr(res, err); }
  });

  // ===================== B. HQ MULTI-OUTLET BI ANALYTICS =====================
  app.get('/api/enterprise/hq-bi', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager', 'admin'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner, Manager, or Admin access required for HQ BI.' });
      return;
    }
    try {
      const tenantId = await resolveTenant(caller, req);
      const rangeDays = Number(req.query.rangeDays || 30);
      const branchId = typeof req.query.branchId === 'string' && req.query.branchId.trim()
        ? req.query.branchId.trim()
        : null;
      const bi = await store.computeHqBi(tenantId, rangeDays, branchId);
      res.json({ bi });
    } catch (err) { sendErr(res, err); }
  });

  // ===================== C. FRANCHISE ROYALTY PORTAL =====================
  app.get('/api/enterprise/franchise', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager', 'admin'].includes(caller.role)) {
      res.status(403).json({ error: 'Authorized management role required for Franchise Portal.' });
      return;
    }
    try {
      const tenantId = await resolveTenant(caller, req);
      res.json(await store.getFranchiseOverview(tenantId));
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/enterprise/franchise/agreements', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const tenantId = await resolveTenant(caller, req);
      const parsed = FranchiseAgreementSchema.parse(req.body);
      const agreement = await store.createFranchiseAgreement(tenantId, { ...parsed, actorEmail: caller.email });
      res.status(201).json({ agreement });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/enterprise/franchise/statements/calculate', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const tenantId = await resolveTenant(caller, req);
      const parsed = RoyaltyCalcSchema.parse(req.body);
      const result = await store.calculateRoyaltyStatement(tenantId, { ...parsed, actorEmail: caller.email });
      res.status(result.duplicate ? 200 : 201).json(result);
    } catch (err) { sendErr(res, err); }
  });

  app.patch('/api/enterprise/franchise/statements/:id/status', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const tenantId = await resolveTenant(caller, req);
      const status = ['issued', 'paid', 'overdue'].includes(req.body?.status) ? req.body.status : 'paid';
      const statement = await store.updateRoyaltyStatementStatus(tenantId, String(req.params.id), status, caller.email);
      res.json({ statement });
    } catch (err) { sendErr(res, err); }
  });

  // ===================== D. INVESTOR PORTAL (STRICTLY PII-SAFE) =====================
  app.get('/api/enterprise/investor/overview', async (req, res) => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || !['owner', 'manager', 'admin'].includes(caller.role)) {
      res.status(403).json({ error: 'Authorized investor or executive access required.' });
      return;
    }
    try {
      const tenantId = await resolveTenant(caller, req);
      const overview = await store.getInvestorOverview(tenantId, platformStore, caller.email);
      res.json({ overview });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/enterprise/investor/documents', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || caller.role !== 'owner') {
      res.status(403).json({ error: 'Owner role required to publish Investor Portal documents.' });
      return;
    }
    try {
      const tenantId = await resolveTenant(caller, req);
      const parsed = InvestorDocSchema.parse(req.body);
      const document = await store.publishInvestorDocument(tenantId, { ...parsed, actorEmail: caller.email });
      res.status(201).json({ document });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/enterprise/investor/updates', async (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller || caller.role !== 'owner') {
      res.status(403).json({ error: 'Owner role required to publish Investor updates.' });
      return;
    }
    try {
      const tenantId = await resolveTenant(caller, req);
      const headline = String(req.body?.headline || '').trim();
      const highlights = Array.isArray(req.body?.highlights)
        ? req.body.highlights.map((x: unknown) => String(x)).filter(Boolean)
        : [];
      if (headline.length < 4 || highlights.length === 0) {
        res.status(400).json({ error: 'Headline and at least one highlight are required.' });
        return;
      }
      const update = await store.publishInvestorUpdate(tenantId, { headline, highlights, actorEmail: caller.email });
      res.status(201).json({ update });
    } catch (err) { sendErr(res, err); }
  });

  return store;
}
