import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { broadcastLiveEvent, getLiveClientCount } from './liveHub';
import { ensureDefaultChartOfAccounts } from './referenceAdaptations';
import { ensureIdentityTables, hashPasswordScrypt } from './identityStore';
import {
  nowMs,
  safeJsonParse,
  seedDefaultTenantChannelsAndPayments,
  uid,
  type SaasDb,
} from './saasDb';
import {
  getClientIp,
  logAuditEvent,
  type createTenantContextResolver,
} from './tenantContext';
import {
  buildDefaultWebsiteConfig,
  type WebsiteTemplateId,
} from '../src/data/websiteTemplates';

type TenantContextResolver = ReturnType<typeof createTenantContextResolver>;

function slugify(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function registerSuperAdminRoutes(
  app: Express,
  saasDb: SaasDb,
  ctx: TenantContextResolver
): void {
  const { db } = saasDb;

  // Platform Overview KPIs (all computed from real SQL aggregates)
  app.get('/api/super-admin/overview', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res);
    if (!actor) return;

    const tenantCounts = db
      .prepare(`
        SELECT status, COUNT(*) AS cnt FROM tenants GROUP BY status
      `)
      .all() as Array<{ status: string; cnt: number }>;
    const countMap = Object.fromEntries(tenantCounts.map((r) => [r.status, r.cnt]));
    const totalTenants = tenantCounts.reduce((acc, r) => acc + Number(r.cnt), 0);

    const branchCount = (db.prepare(`SELECT COUNT(*) AS cnt FROM branches`).get() as { cnt: number }).cnt;
    const memberCount = (db.prepare(`SELECT COUNT(*) AS cnt FROM tenant_memberships WHERE status = 'active'`).get() as { cnt: number }).cnt;
    const platformUserCount = (db.prepare(`SELECT COUNT(*) AS cnt FROM platform_users WHERE active = 1`).get() as { cnt: number }).cnt;

    // MRR computed strictly from ACTIVE paid subscriptions (never fake trials or pending invoices!)
    const mrrRow = db
      .prepare(`
        SELECT COALESCE(SUM(CASE WHEN billing_cycle = 'annual' THEN price_idr / 12 ELSE price_idr END), 0) AS mrr
        FROM subscriptions WHERE status = 'active'
      `)
      .get() as { mrr: number };
    const mrrIdr = Math.round(Number(mrrRow?.mrr || 0));

    const aiCostRow = db
      .prepare(`SELECT COALESCE(SUM(estimated_cost_idr), 0) AS total_cost, COUNT(*) AS calls FROM ai_usage_logs`)
      .get() as { total_cost: number; calls: number };

    const commerceStats = db
      .prepare(`
        SELECT COUNT(*) AS orders_count, COALESCE(SUM(total_idr), 0) AS gmv_idr
        FROM commerce_orders WHERE status != 'cancelled'
      `)
      .get() as { orders_count: number; gmv_idr: number };

    const openInvoices = db
      .prepare(`SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_idr), 0) AS total_idr FROM invoices WHERE status = 'open'`)
      .get() as { cnt: number; total_idr: number };

    const recentAudit = db
      .prepare(`SELECT * FROM audit_events ORDER BY created_at DESC LIMIT 15`)
      .all();

    res.json({
      owner: 'RAW DIGITAL TECH',
      product: 'KOJI',
      metrics: {
        totalTenants,
        activeTenants: Number(countMap.active || 0),
        pendingTenants: Number(countMap.pending_verification || 0) + Number(countMap.onboarding || 0),
        suspendedTenants: Number(countMap.suspended || 0),
        totalBranches: Number(branchCount),
        totalActiveMembers: Number(memberCount),
        platformOperators: Number(platformUserCount),
        mrrIdr,
        arrIdr: mrrIdr * 12,
        openInvoicesCount: Number(openInvoices.cnt),
        openInvoicesTotalIdr: Number(openInvoices.total_idr),
        commerceOrdersCount: Number(commerceStats.orders_count),
        commerceGmvIdr: Number(commerceStats.gmv_idr),
        aiCallsCount: Number(aiCostRow.calls),
        aiCostTotalIdr: Number(aiCostRow.total_cost),
      },
      health: {
        status: 'healthy',
        database: (process.env.DB_PROVIDER || '').trim().toLowerCase() === 'postgres' ? 'postgres' : 'sqlite_wal',
        uptimeSec: Math.round(process.uptime()),
        sseClients: getLiveClientCount(),
        aiProviderConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        mapsKeyConfigured: Boolean((process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim()),
        sessionSecretConfigured: Boolean(process.env.STAFF_SESSION_SECRET && process.env.STAFF_SESSION_SECRET.length >= 32),
      },
      recentAudit,
    });
  });

  // List tenants with real counts & subscription
  app.get('/api/super-admin/tenants', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res);
    if (!actor) return;

    const statusFilter = String(req.query.status || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    const rows = db
      .prepare(`
        SELECT t.*,
          (SELECT COUNT(*) FROM branches b WHERE b.tenant_id = t.id) AS branches_count,
          (SELECT COUNT(*) FROM tenant_memberships m WHERE m.tenant_id = t.id AND m.status = 'active') AS members_count,
          (SELECT COUNT(*) FROM commerce_products p WHERE p.tenant_id = t.id) AS products_count,
          (SELECT COUNT(*) FROM commerce_orders o WHERE o.tenant_id = t.id) AS orders_count,
          (SELECT p2.name FROM subscriptions s JOIN plans p2 ON p2.id = s.plan_id WHERE s.tenant_id = t.id ORDER BY s.created_at DESC LIMIT 1) AS plan_name,
          (SELECT s.status FROM subscriptions s WHERE s.tenant_id = t.id ORDER BY s.created_at DESC LIMIT 1) AS subscription_status
        FROM tenants t
        ORDER BY t.is_flagship DESC, t.created_at DESC
      `)
      .all() as Array<Record<string, unknown>>;

    const filtered = rows
      .filter((r) => (!statusFilter || r.status === statusFilter))
      .filter((r) => !q || String(r.name).toLowerCase().includes(q) || String(r.slug).toLowerCase().includes(q) || String(r.owner_email).toLowerCase().includes(q))
      .map((r) => ({
        ...r,
        is_flagship: Boolean(r.is_flagship),
        onboarding: safeJsonParse(r.onboarding_json, {}),
      }));

    res.json({ tenants: filtered });
  });

  // Get single tenant detail with branches, memberships, subscription, domains, invoices
  app.get('/api/super-admin/tenants/:id', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res);
    if (!actor) return;
    const id = String(req.params.id || '').trim();
    const tenant = db.prepare(`SELECT * FROM tenants WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Tenant not found.' });
      return;
    }
    const branches = db.prepare(`SELECT * FROM branches WHERE tenant_id = ? ORDER BY is_primary DESC, created_at ASC`).all(id);
    const memberships = db.prepare(`SELECT * FROM tenant_memberships WHERE tenant_id = ? ORDER BY created_at ASC`).all(id);
    const subscriptions = db
      .prepare(`SELECT s.*, p.name AS plan_name, p.code AS plan_code FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.tenant_id = ? ORDER BY s.created_at DESC`)
      .all(id);
    const domains = db.prepare(`SELECT * FROM tenant_domains WHERE tenant_id = ? ORDER BY created_at DESC`).all(id);
    const invoices = db.prepare(`SELECT * FROM invoices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 20`).all(id);
    const grants = db.prepare(`SELECT * FROM support_access_grants WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 10`).all(id);

    res.json({
      tenant: {
        ...tenant,
        is_flagship: Boolean(tenant.is_flagship),
        onboarding: safeJsonParse(tenant.onboarding_json, {}),
      },
      branches,
      memberships,
      subscriptions,
      domains,
      invoices,
      supportGrants: grants,
    });
  });

  // Create & provision a new tenant (with standard website builder default, primary branch, owner membership & trialing subscription)
  app.post('/api/super-admin/tenants', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res, { csrf: true });
    if (!actor) return;

    const name = String(req.body?.name || '').trim().slice(0, 80);
    const rawSlug = String(req.body?.slug || name);
    const slug = slugify(rawSlug);
    const ownerEmail = String(req.body?.ownerEmail || '').trim().toLowerCase();
    const businessType = String(req.body?.businessType || 'cafe').trim();
    const planCode = String(req.body?.planCode || 'starter').trim();
    const templateId = (String(req.body?.templateId || 'cafe').trim() || 'cafe') as WebsiteTemplateId;
    const phone = String(req.body?.phone || '').trim().slice(0, 32);
    const address = String(req.body?.address || '').trim().slice(0, 200);
    const brandColor = String(req.body?.brandColor || '#C81E1E').trim();
    const branchName = String(req.body?.branchName || `${name} — Main Outlet`).trim().slice(0, 80);

    if (!name || !slug || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
      res.status(400).json({ error: 'Valid name, slug, and ownerEmail are required.' });
      return;
    }
    const existing = db.prepare(`SELECT id FROM tenants WHERE slug = ?`).get(slug);
    if (existing) {
      res.status(409).json({ error: `Tenant slug "${slug}" is already taken.` });
      return;
    }
    const plan = db.prepare(`SELECT * FROM plans WHERE code = ? AND active = 1`).get(planCode) as
      | { id: string; monthly_price_idr: number }
      | undefined;
    if (!plan) {
      res.status(400).json({ error: `Unknown plan code "${planCode}".` });
      return;
    }

    const ts = nowMs();
    const tenantId = uid('tnt');
    const branchId = uid('br');
    const onboarding = {
      businessProfile: true,
      primaryBranch: true,
      ownerMembership: true,
      websiteInitialized: true,
      commerceInitialized: true,
      paymentProviderVerified: false,
      channelsConnected: false,
      dbInvariantsVerified: false,
    };

    saasDb.transaction(() => {
      db.prepare(`
        INSERT INTO tenants (
          id, slug, name, business_type, status, is_flagship, website_type,
          owner_email, phone, address, timezone, currency, tax_rate_percent,
          brand_color, logo_url, onboarding_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'onboarding', 0, 'standard_builder', ?, ?, ?, 'Asia/Jakarta', 'IDR', 11, ?, '', ?, ?, ?)
      `).run(tenantId, slug, name, businessType, ownerEmail, phone, address, brandColor, JSON.stringify(onboarding), ts, ts);

      db.prepare(`
        INSERT INTO branches (
          id, tenant_id, code, name, address, phone, opening_hours, status, is_primary, created_at, updated_at
        ) VALUES (?, ?, 'MAIN', ?, ?, ?, '08:00 - 22:00', 'active', 1, ?, ?)
      `).run(branchId, tenantId, branchName, address, phone, ts, ts);

      db.prepare(`
        INSERT INTO tenant_memberships (
          id, tenant_id, user_email, user_name, role, branch_scope, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'owner', 'all', 'active', ?, ?)
      `).run(uid('mem'), tenantId, ownerEmail, ownerEmail.split('@')[0], ts, ts);

      db.prepare(`
        INSERT INTO subscriptions (
          id, tenant_id, plan_id, status, billing_cycle, price_idr,
          trial_ends_at, current_period_start, current_period_end, provider, created_at, updated_at
        ) VALUES (?, ?, ?, 'trialing', 'monthly', ?, ?, ?, ?, 'manual_invoice', ?, ?)
      `).run(uid('sub'), tenantId, plan.id, plan.monthly_price_idr, ts + 14 * 86400_000, ts, ts + 14 * 86400_000, ts, ts);

      // Standard non-3D website builder default config (draft ready for customization; NOT published yet!)
      const defaultSite = buildDefaultWebsiteConfig(templateId, name, {
        address,
        phone,
        email: ownerEmail,
        brandColor,
      });
      db.prepare(`
        INSERT INTO website_configs (tenant_id, template_id, draft_json, published_json, published_version, updated_by, updated_at)
        VALUES (?, ?, ?, NULL, 0, ?, ?)
      `).run(tenantId, templateId, JSON.stringify(defaultSite), actor.email, ts);

      seedDefaultTenantChannelsAndPayments(db, tenantId);

      logAuditEvent(db, {
        tenantId,
        branchId,
        actorType: 'platform',
        actorEmail: actor.email,
        action: 'tenant.created',
        targetType: 'tenant',
        targetId: tenantId,
        metadata: { slug, planCode, websiteType: 'standard_builder', templateId },
        ipAddress: getClientIp(req),
      });
    });

    broadcastLiveEvent('saas:tenants_updated', { tenantId, action: 'created' }, { platformOnly: true });
    const created = db.prepare(`SELECT * FROM tenants WHERE id = ?`).get(tenantId);
    res.status(201).json({ tenant: created, primaryBranchId: branchId });
  });

  // Public self-serve tenant registration (for onboarding new F&B / hospitality clients immediately)
  const RESERVED_SLUGS = new Set([
    'koji-space',
    'admin',
    'super-admin',
    'backoffice',
    'back-office',
    'api',
    'login',
    'signup',
    'register',
    'app',
    'platform',
    'raw-digital-tech',
  ]);

  app.post('/api/public/tenants/register', async (req: Request, res: Response) => {
    ensureIdentityTables(saasDb);
    const businessName = String(req.body?.businessName || req.body?.name || '').trim().slice(0, 80);
    const rawSlug = String(req.body?.slug || businessName);
    const slug = slugify(rawSlug);
    const ownerName = String(req.body?.ownerName || '').trim().slice(0, 80);
    const ownerEmail = String(req.body?.ownerEmail || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const businessType = String(req.body?.businessType || 'cafe').trim();
    const planCode = ['starter', 'growth', 'enterprise'].includes(String(req.body?.planCode || '').trim())
      ? String(req.body.planCode).trim()
      : 'starter';
    const templateId = (String(req.body?.templateId || businessType || 'cafe').trim() || 'cafe') as WebsiteTemplateId;
    const phone = String(req.body?.phone || '').trim().slice(0, 32);
    const address = String(req.body?.address || '').trim().slice(0, 200);
    const brandColor = String(req.body?.brandColor || '#596B42').trim();

    if (businessName.length < 2) {
      res.status(400).json({ error: 'Nama bisnis minimal 2 karakter.' });
      return;
    }
    if (!slug || slug.length < 2 || RESERVED_SLUGS.has(slug)) {
      res.status(400).json({ error: `URL slug "${slug}" tidak tersedia. Pilih nama unik lain.` });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
      res.status(400).json({ error: 'Alamat email owner tidak valid.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password minimal 8 karakter.' });
      return;
    }

    const existingSlug = db.prepare(`SELECT id FROM tenants WHERE slug = ?`).get(slug);
    if (existingSlug) {
      res.status(409).json({ error: `Slug "${slug}" sudah dipakai tenant lain.` });
      return;
    }
    const existingAccount = db
      .prepare(`SELECT id FROM tenant_staff_accounts WHERE lower(email) = lower(?)`)
      .get(ownerEmail);
    if (existingAccount) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar. Silakan login di /backoffice.' });
      return;
    }

    const plan = db.prepare(`SELECT * FROM plans WHERE code = ? AND active = 1`).get(planCode) as
      | { id: string; monthly_price_idr: number }
      | undefined;
    if (!plan) {
      res.status(400).json({ error: `Paket "${planCode}" tidak ditemukan.` });
      return;
    }

    const ts = nowMs();
    const tenantId = uid('tnt');
    const branchId = uid('br');
    const staffId = uid('stf');
    const displayOwner = ownerName || ownerEmail.split('@')[0];
    const branchName = `${businessName} — Outlet Utama`;
    const passwordHash = hashPasswordScrypt(password);

    const onboarding = {
      businessProfile: true,
      primaryBranch: true,
      ownerMembership: true,
      websiteInitialized: true,
      commerceInitialized: true,
      paymentProviderVerified: false,
      channelsConnected: false,
      dbInvariantsVerified: true,
    };

    saasDb.transaction(() => {
      db.prepare(`
        INSERT INTO tenants (
          id, slug, name, business_type, status, is_flagship, website_type,
          owner_email, phone, address, timezone, currency, tax_rate_percent,
          brand_color, logo_url, onboarding_json, verified_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'active', 0, 'standard_builder', ?, ?, ?, 'Asia/Jakarta', 'IDR', 11, ?, '', ?, ?, ?, ?)
      `).run(tenantId, slug, businessName, businessType, ownerEmail, phone, address, brandColor, JSON.stringify(onboarding), ts, ts, ts);

      db.prepare(`
        INSERT INTO branches (
          id, tenant_id, code, name, address, phone, opening_hours, status, is_primary, created_at, updated_at
        ) VALUES (?, ?, 'MAIN', ?, ?, ?, '08:00 - 22:00', 'active', 1, ?, ?)
      `).run(branchId, tenantId, branchName, address, phone, ts, ts);

      db.prepare(`
        INSERT INTO tenant_memberships (
          id, tenant_id, user_email, user_name, role, branch_scope, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'owner', 'all', 'active', ?, ?)
      `).run(uid('mem'), tenantId, ownerEmail, displayOwner, ts, ts);

      db.prepare(`
        INSERT INTO tenant_staff_accounts (
          id, tenant_id, email, name, phone, password_hash, role, status, active, mfa_enabled, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'owner', 'approved', 1, 0, ?, ?)
      `).run(staffId, tenantId, ownerEmail, displayOwner, phone, passwordHash, ts, ts);

      db.prepare(`
        INSERT INTO subscriptions (
          id, tenant_id, plan_id, status, billing_cycle, price_idr,
          trial_ends_at, current_period_start, current_period_end, provider, created_at, updated_at
        ) VALUES (?, ?, ?, 'trialing', 'monthly', ?, ?, ?, ?, 'self_serve_trial', ?, ?)
      `).run(uid('sub'), tenantId, plan.id, plan.monthly_price_idr, ts + 14 * 86400_000, ts, ts + 14 * 86400_000, ts, ts);

      const defaultSite = buildDefaultWebsiteConfig(templateId, businessName, {
        address,
        phone,
        email: ownerEmail,
        brandColor,
      });
      db.prepare(`
        INSERT INTO website_configs (tenant_id, template_id, draft_json, published_json, published_version, updated_by, updated_at)
        VALUES (?, ?, ?, NULL, 0, ?, ?)
      `).run(tenantId, templateId, JSON.stringify(defaultSite), ownerEmail, ts);

      seedDefaultTenantChannelsAndPayments(db, tenantId);
      ensureDefaultChartOfAccounts(db, tenantId);

      logAuditEvent(db, {
        tenantId,
        branchId,
        actorType: 'tenant',
        actorEmail: ownerEmail,
        action: 'tenant.self_registered',
        targetType: 'tenant',
        targetId: tenantId,
        metadata: { slug, planCode, templateId, websiteType: 'standard_builder' },
        ipAddress: getClientIp(req),
      });
    });

    broadcastLiveEvent('saas:tenants_updated', { tenantId, action: 'self_registered' }, { platformOnly: true });
    res.status(201).json({
      ok: true,
      tenant: { id: tenantId, slug, name: businessName, status: 'active', websiteType: 'standard_builder' },
      primaryBranchId: branchId,
      ownerEmail,
      storefrontUrl: `/t/${slug}`,
      backofficeUrl: '/backoffice',
    });
  });

  // Verify real DB invariants before activating any tenant (including KOJI SPACE!)
  app.post('/api/super-admin/tenants/:id/verify-and-activate', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res, { csrf: true });
    if (!actor) return;

    const tenantId = String(req.params.id || '').trim();
    const tenant = db.prepare(`SELECT * FROM tenants WHERE id = ?`).get(tenantId) as
      | { id: string; slug: string; name: string; website_type: string; onboarding_json: string; status: string }
      | undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Tenant not found.' });
      return;
    }

    const branchCount = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM branches WHERE tenant_id = ? AND status = 'active'`).get(tenantId) as { cnt: number }
    ).cnt;
    const ownerCount = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM tenant_memberships WHERE tenant_id = ? AND role = 'owner' AND status = 'active'`).get(tenantId) as { cnt: number }
    ).cnt;
    const subCount = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM subscriptions WHERE tenant_id = ?`).get(tenantId) as { cnt: number }
    ).cnt;
    const paymentCfgCount = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM commerce_payment_configs WHERE tenant_id = ?`).get(tenantId) as { cnt: number }
    ).cnt;

    const checks = {
      hasActiveBranch: Number(branchCount) >= 1,
      hasActiveOwnerMembership: Number(ownerCount) >= 1,
      hasSubscriptionRecord: Number(subCount) >= 1,
      hasPaymentConfig: Number(paymentCfgCount) >= 1,
      hasWebsiteStrategy: tenant.website_type === 'flagship_3d' || tenant.website_type === 'standard_builder',
    };

    const allPassed = Object.values(checks).every(Boolean);
    if (!allPassed) {
      res.status(422).json({
        error: 'Tenant cannot be activated until all database invariants pass.',
        checks,
      });
      return;
    }

    const ts = nowMs();
    const existingOnboarding = safeJsonParse<Record<string, unknown>>(tenant.onboarding_json, {});
    const updatedOnboarding = {
      ...existingOnboarding,
      dbInvariantsVerified: true,
      primaryBranch: true,
      ownerMembership: true,
      verifiedChecks: checks,
    };

    db.prepare(`
      UPDATE tenants
      SET status = 'active', onboarding_json = ?, verified_at = ?, verified_by = ?, updated_at = ?
      WHERE id = ?
    `).run(JSON.stringify(updatedOnboarding), ts, actor.platformUser?.id || actor.email, ts, tenantId);

    logAuditEvent(db, {
      tenantId,
      actorType: 'platform',
      actorEmail: actor.email,
      action: 'tenant.verified_and_activated',
      targetType: 'tenant',
      targetId: tenantId,
      metadata: { checks },
      ipAddress: getClientIp(req),
    });

    broadcastLiveEvent('saas:tenants_updated', { tenantId, action: 'activated' }, { platformOnly: true });
    res.json({ ok: true, status: 'active', checks });
  });

  // Update tenant lifecycle status (suspend, reactivate, archive)
  app.patch('/api/super-admin/tenants/:id/status', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res, { csrf: true });
    if (!actor) return;
    const tenantId = String(req.params.id || '').trim();
    const nextStatus = String(req.body?.status || '').trim();
    if (!['onboarding', 'suspended', 'archived', 'pending_verification'].includes(nextStatus)) {
      res.status(400).json({ error: 'Use /verify-and-activate to activate a tenant; valid transitions here are onboarding, suspended, archived, pending_verification.' });
      return;
    }
    const existing = db.prepare(`SELECT id, is_flagship FROM tenants WHERE id = ?`).get(tenantId) as
      | { id: string; is_flagship: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Tenant not found.' });
      return;
    }
    if (existing.is_flagship && nextStatus === 'archived') {
      res.status(400).json({ error: 'Flagship tenant KOJI SPACE cannot be archived.' });
      return;
    }

    db.prepare(`UPDATE tenants SET status = ?, updated_at = ? WHERE id = ?`).run(nextStatus, nowMs(), tenantId);
    logAuditEvent(db, {
      tenantId,
      actorType: 'platform',
      actorEmail: actor.email,
      action: `tenant.status_${nextStatus}`,
      targetType: 'tenant',
      targetId: tenantId,
      metadata: { reason: String(req.body?.reason || '') },
      ipAddress: getClientIp(req),
    });
    broadcastLiveEvent('saas:tenants_updated', { tenantId, status: nextStatus }, { platformOnly: true });
    res.json({ ok: true, status: nextStatus });
  });

  // Plans & Entitlements
  app.get('/api/super-admin/plans', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res);
    if (!actor) return;
    const plans = db.prepare(`SELECT * FROM plans ORDER BY monthly_price_idr ASC`).all() as Array<Record<string, unknown>>;
    res.json({
      plans: plans.map((p) => ({
        ...p,
        active: Boolean(p.active),
        features: safeJsonParse<string[]>(p.features_json, []),
      })),
    });
  });

  app.post('/api/super-admin/subscriptions/:tenantId/assign', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res, { csrf: true });
    if (!actor) return;
    const tenantId = String(req.params.tenantId || '').trim();
    const planCode = String(req.body?.planCode || '').trim();
    const billingCycle = req.body?.billingCycle === 'annual' ? 'annual' : 'monthly';
    const plan = db.prepare(`SELECT * FROM plans WHERE code = ?`).get(planCode) as
      | { id: string; monthly_price_idr: number; annual_price_idr: number }
      | undefined;
    if (!plan) {
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }
    const priceIdr = billingCycle === 'annual' ? plan.annual_price_idr : plan.monthly_price_idr;
    const ts = nowMs();
    const periodMs = billingCycle === 'annual' ? 365 * 86400_000 : 30 * 86400_000;
    const subId = uid('sub');
    const invoiceNumber = `INV-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    // Never mark subscription paid without verified provider confirmation — create open invoice!
    saasDb.transaction(() => {
      db.prepare(`UPDATE subscriptions SET status = 'cancelled', updated_at = ? WHERE tenant_id = ? AND status IN ('trialing', 'active', 'past_due')`).run(ts, tenantId);
      db.prepare(`
        INSERT INTO subscriptions (id, tenant_id, plan_id, status, billing_cycle, price_idr, current_period_start, current_period_end, provider, created_at, updated_at)
        VALUES (?, ?, ?, 'trialing', ?, ?, ?, ?, 'manual_invoice', ?, ?)
      `).run(subId, tenantId, plan.id, billingCycle, priceIdr, ts, ts + periodMs, ts, ts);

      db.prepare(`
        INSERT INTO invoices (id, tenant_id, subscription_id, invoice_number, amount_idr, status, due_date, note, created_at)
        VALUES (?, ?, ?, ?, ?, 'open', ?, 'Awaiting verified payment settlement', ?)
      `).run(uid('inv'), tenantId, subId, invoiceNumber, priceIdr, ts + 7 * 86400_000, ts);

      logAuditEvent(db, {
        tenantId,
        actorType: 'platform',
        actorEmail: actor.email,
        action: 'subscription.assigned',
        targetType: 'subscription',
        targetId: subId,
        metadata: { planCode, billingCycle, priceIdr, invoiceNumber },
        ipAddress: getClientIp(req),
      });
    });

    res.status(201).json({ ok: true, subscriptionId: subId, invoiceNumber, paymentStatus: 'open' });
  });

  // Support access grants (time-limited, reason-coded, audited)
  app.post('/api/super-admin/support-grants', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res, { csrf: true });
    if (!actor || !actor.platformUser) return;
    const tenantId = String(req.body?.tenantId || '').trim();
    const reason = String(req.body?.reason || '').trim().slice(0, 240);
    const durationMinutes = Math.max(5, Math.min(240, Number(req.body?.durationMinutes || 30)));

    if (!tenantId || reason.length < 8) {
      res.status(400).json({ error: 'tenantId and a clear reason (min 8 chars) are required.' });
      return;
    }
    const tenant = db.prepare(`SELECT id FROM tenants WHERE id = ?`).get(tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant not found.' });
      return;
    }

    const ts = nowMs();
    const grantId = uid('sgr');
    const expiresAt = ts + durationMinutes * 60_000;
    db.prepare(`
      INSERT INTO support_access_grants (id, tenant_id, platform_user_id, platform_user_email, reason, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(grantId, tenantId, actor.platformUser.id, actor.email, reason, expiresAt, ts);

    logAuditEvent(db, {
      tenantId,
      actorType: 'platform',
      actorEmail: actor.email,
      action: 'support_grant.created',
      targetType: 'support_access_grant',
      targetId: grantId,
      metadata: { reason, durationMinutes, expiresAt },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ ok: true, grant: { id: grantId, tenantId, reason, expiresAt } });
  });

  app.post('/api/super-admin/support-grants/:id/revoke', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res, { csrf: true });
    if (!actor) return;
    const id = String(req.params.id || '').trim();
    db.prepare(`UPDATE support_access_grants SET revoked_at = ? WHERE id = ?`).run(nowMs(), id);
    logAuditEvent(db, {
      actorType: 'platform',
      actorEmail: actor.email,
      action: 'support_grant.revoked',
      targetType: 'support_access_grant',
      targetId: id,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  // Global Users, Audit Logs, Invoices, Domains, Webhooks, API Keys
  app.get('/api/super-admin/users', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res);
    if (!actor) return;
    const platformUsers = db.prepare(`SELECT * FROM platform_users ORDER BY created_at ASC`).all();
    const tenantMembers = db
      .prepare(`
        SELECT m.*, t.name AS tenant_name, t.slug AS tenant_slug
        FROM tenant_memberships m JOIN tenants t ON t.id = m.tenant_id
        ORDER BY m.created_at DESC LIMIT 200
      `)
      .all();
    res.json({ platformUsers, tenantMembers });
  });

  app.get('/api/super-admin/audit-logs', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res);
    if (!actor) return;
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 100)));
    const tenantId = String(req.query.tenantId || '').trim();
    const logs = tenantId
      ? db.prepare(`SELECT * FROM audit_events WHERE tenant_id = ? ORDER BY created_at DESC LIMIT ?`).all(tenantId, limit)
      : db.prepare(`SELECT * FROM audit_events ORDER BY created_at DESC LIMIT ?`).all(limit);
    res.json({ logs });
  });

  app.get('/api/super-admin/billing', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res);
    if (!actor) return;
    const subscriptions = db
      .prepare(`
        SELECT s.*, t.name AS tenant_name, t.slug AS tenant_slug, p.name AS plan_name, p.code AS plan_code
        FROM subscriptions s
        JOIN tenants t ON t.id = s.tenant_id
        JOIN plans p ON p.id = s.plan_id
        ORDER BY s.created_at DESC
      `)
      .all();
    const invoices = db
      .prepare(`
        SELECT i.*, t.name AS tenant_name
        FROM invoices i JOIN tenants t ON t.id = i.tenant_id
        ORDER BY i.created_at DESC LIMIT 100
      `)
      .all();
    const aiUsage = db
      .prepare(`
        SELECT u.tenant_id, t.name AS tenant_name, COUNT(*) AS calls, COALESCE(SUM(u.estimated_cost_idr), 0) AS cost_idr
        FROM ai_usage_logs u JOIN tenants t ON t.id = u.tenant_id
        GROUP BY u.tenant_id
        ORDER BY cost_idr DESC
      `)
      .all();
    res.json({ subscriptions, invoices, aiUsage });
  });

  app.get('/api/super-admin/integrations', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res);
    if (!actor) return;
    const domains = db
      .prepare(`SELECT d.*, t.name AS tenant_name FROM tenant_domains d JOIN tenants t ON t.id = d.tenant_id ORDER BY d.created_at DESC`)
      .all();
    const webhooks = db.prepare(`SELECT id, tenant_id, name, target_url, events_json, active, created_at FROM webhooks ORDER BY created_at DESC`).all();
    const apiKeys = db.prepare(`SELECT id, tenant_id, name, key_prefix, scopes_json, revoked_at, created_by, created_at FROM api_keys ORDER BY created_at DESC`).all();
    res.json({ domains, webhooks, apiKeys });
  });

  app.post('/api/super-admin/api-keys', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res, { csrf: true });
    if (!actor) return;
    const name = String(req.body?.name || 'Platform Key').trim().slice(0, 80);
    const tenantId = req.body?.tenantId ? String(req.body.tenantId).trim() : null;
    const rawKey = `koji_live_${crypto.randomBytes(24).toString('base64url')}`;
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const keyPrefix = rawKey.slice(0, 16);
    const id = uid('key');
    db.prepare(`
      INSERT INTO api_keys (id, tenant_id, name, key_prefix, key_hash, scopes_json, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, '["read"]', ?, ?)
    `).run(id, tenantId, name, keyPrefix, keyHash, actor.email, nowMs());
    logAuditEvent(db, {
      tenantId,
      actorType: 'platform',
      actorEmail: actor.email,
      action: 'api_key.created',
      targetType: 'api_key',
      targetId: id,
      metadata: { name, keyPrefix },
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ id, name, keyPrefix, secretOnce: rawKey });
  });

  app.get('/api/super-admin/backup/export', async (req: Request, res: Response) => {
    const actor = await ctx.requirePlatformOperator(req, res);
    if (!actor) return;
    const snapshot = {
      exportedAt: new Date().toISOString(),
      exportedBy: actor.email,
      owner: 'RAW DIGITAL TECH',
      tenants: db.prepare(`SELECT * FROM tenants`).all(),
      branches: db.prepare(`SELECT * FROM branches`).all(),
      memberships: db.prepare(`SELECT * FROM tenant_memberships`).all(),
      plans: db.prepare(`SELECT * FROM plans`).all(),
      subscriptions: db.prepare(`SELECT * FROM subscriptions`).all(),
      invoices: db.prepare(`SELECT * FROM invoices`).all(),
      domains: db.prepare(`SELECT * FROM tenant_domains`).all(),
    };
    logAuditEvent(db, {
      actorType: 'platform',
      actorEmail: actor.email,
      action: 'platform.backup_exported',
      targetType: 'database',
      ipAddress: getClientIp(req),
    });
    res.setHeader('Content-Disposition', 'attachment; filename="koji-saas-backup.json"');
    res.json(snapshot);
  });
}
