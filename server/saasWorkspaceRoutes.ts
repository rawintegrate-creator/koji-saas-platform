import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { broadcastLiveEvent } from './liveHub';
import { computeServerCheckout } from './saasCommerceRoutes';
import { emitOutboxEvent } from './transactionHub';
import { nowMs, safeJsonParse, uid, type SaasDb } from './saasDb';
import {
  checkTenantPlanQuota,
  getClientIp,
  logAuditEvent,
  type createTenantContextResolver,
} from './tenantContext';
import {
  buildDefaultWebsiteConfig,
  STANDARD_WEBSITE_TEMPLATES,
  type WebsiteTemplateId,
} from '../src/data/websiteTemplates';

type TenantContextResolver = ReturnType<typeof createTenantContextResolver>;

export function registerWorkspaceRoutes(
  app: Express,
  saasDb: SaasDb,
  ctx: TenantContextResolver
): void {
  const { db } = saasDb;

  // =========================================================================
  // 1. Authenticated SaaS Context, Tenant Switcher, Branches, Team & Billing
  // =========================================================================

  app.get('/api/saas/context', async (req: Request, res: Response) => {
    const actor = await ctx.resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const requestedTenantId = String(req.headers['x-tenant-id'] || req.query.tenantId || '').trim();
    const activeMembership =
      actor.memberships.find((m) => m.tenant_id === requestedTenantId) || actor.memberships[0] || null;

    const branches = activeMembership
      ? db
          .prepare(`SELECT * FROM branches WHERE tenant_id = ? ORDER BY is_primary DESC, created_at ASC`)
          .all(activeMembership.tenant_id)
      : [];

    const subscription = activeMembership
      ? db
          .prepare(`
            SELECT s.*, p.name AS plan_name, p.code AS plan_code, p.max_branches, p.max_staff, p.max_products, p.features_json
            FROM subscriptions s JOIN plans p ON p.id = s.plan_id
            WHERE s.tenant_id = ? ORDER BY s.created_at DESC LIMIT 1
          `)
          .get(activeMembership.tenant_id)
      : null;

    res.json({
      actor: {
        email: actor.email,
        name: actor.name,
        isPlatformOperator: actor.isPlatformOperator,
        platformRole: actor.platformUser?.platform_role || null,
      },
      memberships: actor.memberships.map((m) => ({
        id: m.id,
        tenantId: m.tenant_id,
        tenantName: m.tenant_name,
        tenantSlug: m.tenant_slug,
        tenantStatus: m.tenant_status,
        websiteType: m.website_type,
        isFlagship: Boolean(m.is_flagship),
        role: m.role,
        branchScope: m.branch_scope,
      })),
      activeTenant: activeMembership
        ? {
            id: activeMembership.tenant_id,
            name: activeMembership.tenant_name,
            slug: activeMembership.tenant_slug,
            status: activeMembership.tenant_status,
            websiteType: activeMembership.website_type,
            isFlagship: Boolean(activeMembership.is_flagship),
            role: activeMembership.role,
          }
        : null,
      branches,
      subscription: subscription
        ? {
            ...(subscription as Record<string, unknown>),
            features: safeJsonParse<string[]>((subscription as Record<string, unknown>).features_json, []),
          }
        : null,
    });
  });

  app.get('/api/saas/dashboard', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'dashboard:read' });
    if (!access) return;
    const tid = access.tenantId;
    const now = nowMs();
    const thirtyDaysAgo = now - 30 * 86_400_000;
    const sixtyDaysAgo = now - 60 * 86_400_000;

    const tenant = db.prepare(`SELECT * FROM tenants WHERE id = ?`).get(tid) as Record<string, unknown>;
    const branchesCount = (db.prepare(`SELECT COUNT(*) AS cnt FROM branches WHERE tenant_id = ?`).get(tid) as { cnt: number }).cnt;
    const productsCount = (db.prepare(`SELECT COUNT(*) AS cnt FROM commerce_products WHERE tenant_id = ?`).get(tid) as { cnt: number }).cnt;
    const ordersAgg = db
      .prepare(`SELECT COUNT(*) AS cnt, COALESCE(SUM(total_idr - refund_amount_idr), 0) AS revenue_idr FROM commerce_orders WHERE tenant_id = ? AND status != 'cancelled'`)
      .get(tid) as { cnt: number; revenue_idr: number };
    const curPeriodAgg = db
      .prepare(`SELECT COUNT(*) AS cnt, COALESCE(SUM(total_idr - refund_amount_idr), 0) AS revenue_idr FROM commerce_orders WHERE tenant_id = ? AND status != 'cancelled' AND created_at >= ?`)
      .get(tid, thirtyDaysAgo) as { cnt: number; revenue_idr: number };
    const prevPeriodAgg = db
      .prepare(`SELECT COUNT(*) AS cnt, COALESCE(SUM(total_idr - refund_amount_idr), 0) AS revenue_idr FROM commerce_orders WHERE tenant_id = ? AND status != 'cancelled' AND created_at >= ? AND created_at < ?`)
      .get(tid, sixtyDaysAgo, thirtyDaysAgo) as { cnt: number; revenue_idr: number };

    const customersCount = (db.prepare(`SELECT COUNT(*) AS cnt FROM commerce_customers WHERE tenant_id = ?`).get(tid) as { cnt: number }).cnt;
    const returningCustomersCount = (db.prepare(`SELECT COUNT(*) AS cnt FROM commerce_customers WHERE tenant_id = ? AND orders_count > 1`).get(tid) as { cnt: number }).cnt;
    const newCustomersCount = Math.max(0, customersCount - returningCustomersCount);
    const repeatRatePct = customersCount > 0 ? Math.round((returningCustomersCount / customersCount) * 100) : 0;

    const openInboxCount = (db.prepare(`SELECT COUNT(*) AS cnt FROM inbox_conversations WHERE tenant_id = ? AND status IN ('open','escalated')`).get(tid) as { cnt: number }).cnt;
    const pendingApprovals = (db.prepare(`SELECT COUNT(*) AS cnt FROM ai_approval_requests WHERE tenant_id = ? AND status = 'pending'`).get(tid) as { cnt: number }).cnt;
    const recentAudit = db.prepare(`SELECT * FROM audit_events WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 8`).all(tid);

    // KDS live queue summary
    let kdsQueued = 0;
    let kdsPreparing = 0;
    let kdsReady = 0;
    try {
      const kdsRows = db
        .prepare(`SELECT status, COUNT(*) AS cnt FROM kds_tickets WHERE tenant_id = ? AND status IN ('queued','preparing','ready') GROUP BY status`)
        .all(tid) as Array<{ status: string; cnt: number }>;
      for (const r of kdsRows) {
        if (r.status === 'queued') kdsQueued = Number(r.cnt || 0);
        if (r.status === 'preparing') kdsPreparing = Number(r.cnt || 0);
        if (r.status === 'ready') kdsReady = Number(r.cnt || 0);
      }
    } catch {
      // table may not exist in older minimal test DBs
    }

    // Table occupancy (from tenant_kv_docs qrTables if present, plus active dine-in orders fallback)
    let tablesTotal = 0;
    let tablesOccupied = 0;
    try {
      const activeDineIn = (
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM commerce_orders WHERE tenant_id = ? AND status IN ('open','preparing') AND (fulfillment_type = 'dine_in' OR notes LIKE '%[DINE-IN%')`)
          .get(tid) as { cnt: number }
      ).cnt;
      const tblDoc = db
        .prepare(`SELECT data_json FROM tenant_kv_docs WHERE tenant_id = ? AND doc_key IN ('backoffice_tables','qr_tables','backoffice-state') ORDER BY updated_at DESC LIMIT 1`)
        .get(tid) as { data_json?: string } | undefined;
      const parsedRaw = safeJsonParse<any>(tblDoc?.data_json, []);
      const parsedTbls = Array.isArray(parsedRaw)
        ? parsedRaw
        : Array.isArray(parsedRaw?.tables)
        ? parsedRaw.tables
        : Array.isArray(parsedRaw?.qrTables)
        ? parsedRaw.qrTables
        : [];
      if (Array.isArray(parsedTbls) && parsedTbls.length > 0) {
        tablesTotal = parsedTbls.length;
        tablesOccupied = parsedTbls.filter((t: any) => t?.status && t.status !== 'available').length;
      }
      if (tablesOccupied === 0 && activeDineIn > 0) {
        tablesOccupied = Number(activeDineIn);
      }
    } catch {
      // ignore if kv doc missing
    }

    // Critical Inventory Alerts (ingredients + tracked products)
    const inventoryAlerts: Array<{
      id: string;
      name: string;
      sku: string;
      stockQty: number;
      threshold: number;
      unit: string;
      source: 'ingredient' | 'product';
    }> = [];
    try {
      const lowIng = db
        .prepare(`SELECT id, sku, name, stock_qty, low_stock_threshold, base_unit FROM inventory_ingredients WHERE tenant_id = ? AND stock_qty <= low_stock_threshold ORDER BY (stock_qty - low_stock_threshold) ASC LIMIT 6`)
        .all(tid) as Array<Record<string, unknown>>;
      for (const ing of lowIng) {
        inventoryAlerts.push({
          id: String(ing.id),
          name: String(ing.name),
          sku: String(ing.sku || ''),
          stockQty: Number(ing.stock_qty || 0),
          threshold: Number(ing.low_stock_threshold || 0),
          unit: String(ing.base_unit || 'pcs'),
          source: 'ingredient',
        });
      }
    } catch {
      // ignore
    }
    if (inventoryAlerts.length < 6) {
      const lowPrd = db
        .prepare(`SELECT id, sku, title, stock_qty FROM commerce_products WHERE tenant_id = ? AND track_inventory = 1 AND stock_qty <= 5 ORDER BY stock_qty ASC LIMIT ?`)
        .all(tid, 6 - inventoryAlerts.length) as Array<Record<string, unknown>>;
      for (const p of lowPrd) {
        inventoryAlerts.push({
          id: String(p.id),
          name: String(p.title),
          sku: String(p.sku || ''),
          stockQty: Number(p.stock_qty || 0),
          threshold: 5,
          unit: 'pcs',
          source: 'product',
        });
      }
    }

    // Real COGS total from BOM deductions
    let bomCogsIdr = 0;
    try {
      const cogsRow = db
        .prepare(`SELECT COALESCE(SUM(CASE WHEN direction = 'deduct' THEN cogs_idr ELSE -cogs_idr END), 0) AS cogs FROM bom_deduction_records WHERE tenant_id = ?`)
        .get(tid) as { cogs: number };
      bomCogsIdr = Math.max(0, Number(cogsRow?.cogs || 0));
    } catch {
      // ignore
    }

    // Hourly order volume (07:00 - 22:00) for HR & Shift planning
    const hourlyBuckets = Array.from({ length: 16 }, (_, idx) => {
      const h = idx + 7;
      return { hour: `${String(h).padStart(2, '0')}:00`, hourNum: h, orders: 0, revenueIdr: 0 };
    });
    const orderRowsForStats = db
      .prepare(`SELECT created_at, total_idr, refund_amount_idr, items_json FROM commerce_orders WHERE tenant_id = ? AND status != 'cancelled' AND created_at >= ?`)
      .all(tid, thirtyDaysAgo) as Array<{ created_at: number; total_idr: number; refund_amount_idr: number; items_json: string }>;
    const itemSalesMap = new Map<string, { name: string; qty: number; revenueIdr: number }>();
    for (const o of orderRowsForStats) {
      const hr = new Date(Number(o.created_at || 0)).getHours();
      const bucket = hourlyBuckets.find((b) => b.hourNum === hr);
      if (bucket) {
        bucket.orders += 1;
        bucket.revenueIdr += Math.max(0, Number(o.total_idr || 0) - Number(o.refund_amount_idr || 0));
      }
      const items = safeJsonParse<any[]>(o.items_json, []);
      if (Array.isArray(items)) {
        for (const it of items) {
          const name = String(it?.title || it?.name || '').trim();
          if (!name) continue;
          const prev = itemSalesMap.get(name) || { name, qty: 0, revenueIdr: 0 };
          const q = Number(it?.quantity || it?.qty || 1);
          const lineTotal = Number(it?.lineTotalIdr || it?.line_total_idr || Number(it?.unitPriceIdr || it?.price || 0) * q);
          prev.qty += q;
          prev.revenueIdr += lineTotal;
          itemSalesMap.set(name, prev);
        }
      }
    }
    const topSellingItems = Array.from(itemSalesMap.values())
      .sort((a, b) => b.revenueIdr - a.revenueIdr || b.qty - a.qty)
      .slice(0, 5);

    // Upcoming scheduled/draft Content Calendar items
    let upcomingContent: Array<{ id: string; title: string; channel: string; scheduledDate: string; status: string }> = [];
    try {
      const calRows = db
        .prepare(`SELECT id, title, channel, scheduled_date, status FROM marketing_content_calendar WHERE tenant_id = ? AND status IN ('draft','scheduled') ORDER BY scheduled_date ASC LIMIT 3`)
        .all(tid) as Array<Record<string, unknown>>;
      upcomingContent = calRows.map((c) => ({
        id: String(c.id),
        title: String(c.title),
        channel: String(c.channel),
        scheduledDate: String(c.scheduled_date),
        status: String(c.status),
      }));
    } catch {
      // ignore
    }

    // Real readiness state for interactive Business Health card
    const onboarding = safeJsonParse<Record<string, unknown>>(tenant.onboarding_json, {});
    const payCfg = db
      .prepare(`SELECT provider FROM commerce_payment_configs WHERE tenant_id = ?`)
      .get(tid) as { provider?: string } | undefined;
    const paymentProvider = String(payCfg?.provider || 'none');
    const paymentConfigured = Boolean(onboarding.paymentProviderVerified) || (paymentProvider !== 'none' && paymentProvider !== '');
    let connectedChannels = 0;
    let totalChannels = 0;
    try {
      const chRows = db
        .prepare(`SELECT status FROM channel_connections WHERE tenant_id = ?`)
        .all(tid) as Array<{ status: string }>;
      totalChannels = chRows.length;
      connectedChannels = chRows.filter((r) => r.status === 'active').length;
    } catch {
      // ignore
    }
    let websitePublished = false;
    try {
      const wc = db
        .prepare(`SELECT published_json, status FROM website_configs WHERE tenant_id = ?`)
        .get(tid) as { published_json?: string; status?: string } | undefined;
      websitePublished = Boolean(wc?.status === 'published' || (wc?.published_json && wc.published_json.length > 5));
    } catch {
      // ignore
    }
    let tvConfigured = false;
    try {
      tvConfigured = Boolean(db.prepare(`SELECT tenant_id FROM tenant_tv_configs WHERE tenant_id = ?`).get(tid));
    } catch {
      // ignore
    }

    const totalRevenue = Number(ordersAgg.revenue_idr || 0);
    const totalOrders = Number(ordersAgg.cnt || 0);
    const aovIdr = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
    const salesTrendPct =
      prevPeriodAgg.revenue_idr > 0
        ? Math.round(((curPeriodAgg.revenue_idr - prevPeriodAgg.revenue_idr) / prevPeriodAgg.revenue_idr) * 100)
        : curPeriodAgg.revenue_idr > 0
        ? 100
        : 0;
    const ordersTrendPct =
      prevPeriodAgg.cnt > 0
        ? Math.round(((curPeriodAgg.cnt - prevPeriodAgg.cnt) / prevPeriodAgg.cnt) * 100)
        : curPeriodAgg.cnt > 0
        ? 100
        : 0;

    res.json({
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        status: tenant.status,
        websiteType: tenant.website_type,
        isFlagship: Boolean(tenant.is_flagship),
        onboarding,
      },
      kpis: {
        revenueIdr: totalRevenue,
        bomCogsIdr,
        ordersCount: totalOrders,
        aovIdr,
        salesTrendPct,
        ordersTrendPct,
        productsCount: Number(productsCount),
        customersCount: Number(customersCount),
        newCustomersCount,
        returningCustomersCount,
        repeatRatePct,
        branchesCount: Number(branchesCount),
        openInboxCount: Number(openInboxCount),
        pendingApprovals: Number(pendingApprovals),
      },
      operations: {
        kdsQueued,
        kdsPreparing,
        kdsReady,
        kdsActiveTotal: kdsQueued + kdsPreparing + kdsReady,
        tablesTotal,
        tablesOccupied,
      },
      inventoryAlerts,
      hourlyVolume: hourlyBuckets,
      topSellingItems,
      upcomingContent,
      readiness: {
        paymentProvider,
        paymentConfigured,
        connectedChannels,
        totalChannels,
        websitePublished,
        tvConfigured,
      },
      recentAudit,
    });
  });

  app.get('/api/saas/branches', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'branches:read' });
    if (!access) return;
    const branches = db.prepare(`SELECT * FROM branches WHERE tenant_id = ? ORDER BY is_primary DESC, created_at ASC`).all(access.tenantId);
    res.json({ branches });
  });

  app.post('/api/saas/branches', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'branches:write', csrf: true });
    if (!access) return;
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
    if (!name || !code) {
      res.status(400).json({ error: 'Branch name and code are required.' });
      return;
    }
    const branchQuota = checkTenantPlanQuota(db, access.tenantId, 'branches');
    if (!branchQuota.allowed) {
      res.status(402).json({
        error: `Branch limit reached for ${branchQuota.planName} (${branchQuota.current}/${branchQuota.limit}). Upgrade plan to add more branches.`,
        code: 'PLAN_LIMIT_REACHED',
        current: branchQuota.current,
        limit: branchQuota.limit,
      });
      return;
    }
    const id = uid('br');
    const ts = nowMs();
    try {
      db.prepare(`
        INSERT INTO branches (id, tenant_id, code, name, address, phone, opening_hours, status, is_primary, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 0, ?, ?)
      `).run(
        id,
        access.tenantId,
        code,
        name,
        String(req.body?.address || ''),
        String(req.body?.phone || ''),
        String(req.body?.openingHours || '08:00 - 22:00'),
        ts,
        ts
      );
      logAuditEvent(db, {
        tenantId: access.tenantId,
        branchId: id,
        actorType: 'tenant',
        actorEmail: access.actor.email,
        action: 'branch.created',
        targetType: 'branch',
        targetId: id,
        metadata: { name, code },
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ branch: db.prepare(`SELECT * FROM branches WHERE id = ?`).get(id) });
    } catch {
      res.status(409).json({ error: `Branch code "${code}" already exists in this tenant.` });
    }
  });

  app.get('/api/saas/members', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'members:read' });
    if (!access) return;
    const members = db.prepare(`SELECT * FROM tenant_memberships WHERE tenant_id = ? ORDER BY created_at ASC`).all(access.tenantId) as Array<Record<string, unknown>>;
    const withGrants = members.map((m) => {
      const grants = db
        .prepare(`SELECT branch_id FROM branch_grants WHERE membership_id = ? AND tenant_id = ?`)
        .all(String(m.id), access.tenantId) as Array<{ branch_id: string }>;
      return { ...m, branchIds: grants.map((g) => g.branch_id) };
    });
    res.json({ members: withGrants });
  });

  app.post('/api/saas/members', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'members:write', csrf: true });
    if (!access) return;
    const email = String(req.body?.email || '').trim().toLowerCase();
    const role = String(req.body?.role || 'kasir').trim();
    const branchScope = req.body?.branchScope === 'restricted' ? 'restricted' : 'all';
    const branchIds: string[] = Array.isArray(req.body?.branchIds) ? req.body.branchIds.map(String) : [];

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Valid member email is required.' });
      return;
    }
    const staffQuota = checkTenantPlanQuota(db, access.tenantId, 'staff');
    if (!staffQuota.allowed) {
      res.status(402).json({
        error: `Staff limit reached for ${staffQuota.planName} (${staffQuota.current}/${staffQuota.limit}). Upgrade plan to add more team members.`,
        code: 'PLAN_LIMIT_REACHED',
        current: staffQuota.current,
        limit: staffQuota.limit,
      });
      return;
    }
    const id = uid('mem');
    const ts = nowMs();

    try {
      saasDb.transaction(() => {
        db.prepare(`
          INSERT INTO tenant_memberships (id, tenant_id, user_email, user_name, role, branch_scope, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
        `).run(id, access.tenantId, email, String(req.body?.name || email.split('@')[0]), role, branchScope, ts, ts);

        if (branchScope === 'restricted') {
          for (const bid of branchIds) {
            const b = db.prepare(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`).get(bid, access.tenantId);
            if (!b) {
              throw new Error(`Branch ${bid} does not belong to tenant`);
            }
            db.prepare(`INSERT INTO branch_grants (membership_id, tenant_id, branch_id, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING`).run(id, access.tenantId, bid, ts);
          }
        }
      });
      res.status(201).json({ id, email, role, branchScope });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to add member.' });
    }
  });

  app.get('/api/saas/audit-logs', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'audit:read' });
    if (!access) return;
    const logs = db.prepare(`SELECT * FROM audit_events WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100`).all(access.tenantId);
    res.json({ logs });
  });

  app.get('/api/saas/billing', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'billing:read' });
    if (!access) return;
    const subscription = db
      .prepare(`
        SELECT s.*, p.name AS plan_name, p.code AS plan_code, p.max_branches, p.max_staff, p.max_products, p.ai_monthly_budget_idr, p.features_json
        FROM subscriptions s JOIN plans p ON p.id = s.plan_id
        WHERE s.tenant_id = ? ORDER BY s.created_at DESC LIMIT 1
      `)
      .get(access.tenantId) as Record<string, unknown> | undefined;
    const invoices = db.prepare(`SELECT * FROM invoices WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50`).all(access.tenantId);
    const availablePlans = db.prepare(`SELECT * FROM plans WHERE active = 1 ORDER BY monthly_price_idr ASC`).all() as Array<Record<string, unknown>>;
    const usage = {
      branches: (db.prepare(`SELECT COUNT(*) AS cnt FROM branches WHERE tenant_id = ?`).get(access.tenantId) as { cnt: number }).cnt,
      staff: (db.prepare(`SELECT COUNT(*) AS cnt FROM tenant_memberships WHERE tenant_id = ? AND status = 'active'`).get(access.tenantId) as { cnt: number }).cnt,
      products: (db.prepare(`SELECT COUNT(*) AS cnt FROM commerce_products WHERE tenant_id = ?`).get(access.tenantId) as { cnt: number }).cnt,
      aiCostIdr: (db.prepare(`SELECT COALESCE(SUM(estimated_cost_idr), 0) AS c FROM ai_usage_logs WHERE tenant_id = ?`).get(access.tenantId) as { c: number }).c,
    };

    res.json({
      subscription: subscription ? { ...subscription, features: safeJsonParse<string[]>(subscription.features_json, []) } : null,
      invoices,
      plans: availablePlans.map((p) => ({ ...p, features: safeJsonParse<string[]>(p.features_json, []) })),
      usage,
    });
  });

  app.get('/api/saas/domains', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'website:read' });
    if (!access) return;
    const domains = db.prepare(`SELECT * FROM tenant_domains WHERE tenant_id = ? ORDER BY created_at DESC`).all(access.tenantId);
    res.json({ domains });
  });

  app.post('/api/saas/domains', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'website:write', csrf: true });
    if (!access) return;
    const hostname = String(req.body?.hostname || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    if (!hostname || !hostname.includes('.')) {
      res.status(400).json({ error: 'Valid custom domain hostname is required (e.g., order.yourbrand.com).' });
      return;
    }
    const id = uid('dom');
    const token = `koji-verify=${crypto.randomBytes(12).toString('hex')}`;
    try {
      db.prepare(`
        INSERT INTO tenant_domains (id, tenant_id, hostname, is_primary, verification_status, verification_token, created_at)
        VALUES (?, ?, ?, 0, 'pending', ?, ?)
      `).run(id, access.tenantId, hostname, token, nowMs());
      res.status(201).json({ id, hostname, verificationStatus: 'pending', verificationToken: token });
    } catch {
      res.status(409).json({ error: `Domain "${hostname}" is already registered.` });
    }
  });

  // =========================================================================
  // 2. Website Builder (Standard Non-3D Templates) + Draft/Publish/Rollback
  // =========================================================================

  app.get('/api/website/templates', async (_req: Request, res: Response) => {
    res.json({ templates: STANDARD_WEBSITE_TEMPLATES });
  });

  app.get('/api/website/config', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'website:read' });
    if (!access) return;

    let row = db.prepare(`SELECT * FROM website_configs WHERE tenant_id = ?`).get(access.tenantId) as Record<string, unknown> | undefined;
    if (!row && access.websiteType === 'standard_builder') {
      const def = buildDefaultWebsiteConfig('cafe', access.tenantName);
      const ts = nowMs();
      db.prepare(`INSERT INTO website_configs (tenant_id, template_id, draft_json, published_json, published_version, updated_by, updated_at) VALUES (?, 'cafe', ?, NULL, 0, ?, ?)`).run(
        access.tenantId,
        JSON.stringify(def),
        access.actor.email,
        ts
      );
      row = db.prepare(`SELECT * FROM website_configs WHERE tenant_id = ?`).get(access.tenantId) as Record<string, unknown>;
    }

    const revisions = db
      .prepare(`SELECT id, version, template_id, note, published_by, created_at FROM website_revisions WHERE tenant_id = ? ORDER BY version DESC LIMIT 30`)
      .all(access.tenantId);

    const blogPosts = db.prepare(`SELECT * FROM website_blog_posts WHERE tenant_id = ? ORDER BY updated_at DESC`).all(access.tenantId);
    const faqs = db.prepare(`SELECT * FROM website_faqs WHERE tenant_id = ? ORDER BY sort_order ASC, created_at ASC`).all(access.tenantId);
    const reservations = db.prepare(`SELECT * FROM website_reservations WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50`).all(access.tenantId);

    res.json({
      websiteType: access.websiteType,
      isFlagship: access.isFlagship,
      tenantSlug: access.tenantSlug,
      config: row
        ? {
            templateId: row.template_id,
            draft: safeJsonParse(row.draft_json, null),
            published: row.published_json ? safeJsonParse(row.published_json, null) : null,
            publishedVersion: Number(row.published_version || 0),
            updatedAt: row.updated_at,
            publishedAt: row.published_at,
          }
        : null,
      revisions,
      blogPosts,
      faqs,
      reservations,
      templates: STANDARD_WEBSITE_TEMPLATES,
    });
  });

  app.put('/api/website/draft', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'website:write', csrf: true });
    if (!access) return;
    if (access.websiteType === 'flagship_3d' && req.body?.allowFlagshipOverride !== true) {
      res.status(400).json({
        error: 'KOJI SPACE uses its dedicated 3D flagship experience. Use the KOJI SPACE CMS tab to manage flagship content.',
        code: 'FLAGSHIP_3D_PROTECTED',
      });
      return;
    }

    const draft = req.body?.draft;
    if (!draft || typeof draft !== 'object') {
      res.status(400).json({ error: 'Valid website draft object is required.' });
      return;
    }
    const templateId = String(draft.templateId || req.body?.templateId || 'cafe') as WebsiteTemplateId;
    const ts = nowMs();

    db.prepare(`
      INSERT INTO website_configs (tenant_id, template_id, draft_json, published_json, published_version, updated_by, updated_at)
      VALUES (?, ?, ?, NULL, 0, ?, ?)
      ON CONFLICT(tenant_id) DO UPDATE SET
        template_id = excluded.template_id,
        draft_json = excluded.draft_json,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
    `).run(access.tenantId, templateId, JSON.stringify(draft), access.actor.email, ts);

    res.json({ ok: true, updatedAt: ts });
  });

  app.post('/api/website/publish', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'website:publish', csrf: true });
    if (!access) return;
    const row = db.prepare(`SELECT * FROM website_configs WHERE tenant_id = ?`).get(access.tenantId) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'No website draft found to publish.' });
      return;
    }
    const nextVersion = Number(row.published_version || 0) + 1;
    const ts = nowMs();
    const note = String(req.body?.note || `Published version v${nextVersion}`).trim().slice(0, 160);

    saasDb.transaction(() => {
      db.prepare(`
        UPDATE website_configs SET published_json = draft_json, published_version = ?, published_at = ?, updated_at = ?
        WHERE tenant_id = ?
      `).run(nextVersion, ts, ts, access.tenantId);

      db.prepare(`
        INSERT INTO website_revisions (id, tenant_id, version, template_id, snapshot_json, note, published_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(uid('rev'), access.tenantId, nextVersion, String(row.template_id), String(row.draft_json), note, access.actor.email, ts);

      logAuditEvent(db, {
        tenantId: access.tenantId,
        actorType: 'tenant',
        actorEmail: access.actor.email,
        action: 'website.published',
        targetType: 'website_config',
        targetId: access.tenantId,
        metadata: { version: nextVersion, note },
        ipAddress: getClientIp(req),
      });
    });

    broadcastLiveEvent('saas:website_published', { tenantId: access.tenantId, slug: access.tenantSlug, version: nextVersion });
    res.json({ ok: true, publishedVersion: nextVersion, publishedAt: ts });
  });

  app.post('/api/website/rollback/:version', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'website:publish', csrf: true });
    if (!access) return;
    const version = Number(req.params.version);
    const rev = db
      .prepare(`SELECT * FROM website_revisions WHERE tenant_id = ? AND version = ?`)
      .get(access.tenantId, version) as Record<string, unknown> | undefined;
    if (!rev) {
      res.status(404).json({ error: `Revision v${version} not found.` });
      return;
    }
    const ts = nowMs();
    db.prepare(`
      UPDATE website_configs SET template_id = ?, draft_json = ?, published_json = ?, updated_by = ?, updated_at = ?, published_at = ?
      WHERE tenant_id = ?
    `).run(String(rev.template_id), String(rev.snapshot_json), String(rev.snapshot_json), access.actor.email, ts, ts, access.tenantId);

    logAuditEvent(db, {
      tenantId: access.tenantId,
      actorType: 'tenant',
      actorEmail: access.actor.email,
      action: 'website.rollback',
      targetType: 'website_revision',
      targetId: String(rev.id),
      metadata: { version },
      ipAddress: getClientIp(req),
    });
    broadcastLiveEvent('saas:website_published', { tenantId: access.tenantId, slug: access.tenantSlug, rollbackTo: version });
    res.json({ ok: true, rolledBackTo: version, config: safeJsonParse(rev.snapshot_json, null) });
  });

  // Blog posts, FAQs & Reservations inside Website Studio
  app.post('/api/website/blog', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'website:write', csrf: true });
    if (!access) return;
    const title = String(req.body?.title || '').trim().slice(0, 140);
    if (!title) {
      res.status(400).json({ error: 'Article title is required.' });
      return;
    }
    const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50)}-${crypto.randomBytes(2).toString('hex')}`;
    const status = req.body?.status === 'published' ? 'published' : 'draft';
    const ts = nowMs();
    const id = uid('blg');
    db.prepare(`
      INSERT INTO website_blog_posts (id, tenant_id, slug, title, excerpt, content, cover_image, author_name, status, published_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      access.tenantId,
      slug,
      title,
      String(req.body?.excerpt || ''),
      String(req.body?.content || ''),
      String(req.body?.coverImage || ''),
      access.actor.name,
      status,
      status === 'published' ? ts : null,
      ts,
      ts
    );
    res.status(201).json({ id, slug, status });
  });

  app.post('/api/website/faq', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'website:write', csrf: true });
    if (!access) return;
    const question = String(req.body?.question || '').trim();
    const answer = String(req.body?.answer || '').trim();
    if (!question || !answer) {
      res.status(400).json({ error: 'Question and answer are required.' });
      return;
    }
    const id = uid('faq');
    db.prepare(`INSERT INTO website_faqs (id, tenant_id, question, answer, sort_order, published, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)`).run(
      id,
      access.tenantId,
      question,
      answer,
      Number(req.body?.sortOrder || 0),
      nowMs()
    );
    res.status(201).json({ id, question, answer });
  });

  app.delete('/api/website/faq/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'website:write', csrf: true });
    if (!access) return;
    db.prepare(`DELETE FROM website_faqs WHERE id = ? AND tenant_id = ?`).run(String(req.params.id), access.tenantId);
    res.json({ ok: true });
  });

  // =========================================================================
  // 3. Public Tenant Website Resolver (PUBLISHED ONLY — NEVER LEAKS DRAFTS!)
  // =========================================================================

  app.get('/api/public/sites/:slug', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const tenant = db
      .prepare(`SELECT id, slug, name, business_type, status, is_flagship, website_type, phone, address, brand_color, logo_url, currency, tax_rate_percent FROM tenants WHERE slug = ? AND status != 'archived'`)
      .get(slug) as Record<string, unknown> | undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Storefront not found.' });
      return;
    }
    if (tenant.status === 'suspended') {
      res.status(403).json({ error: 'This storefront is temporarily unavailable.' });
      return;
    }

    const tid = String(tenant.id);
    if (tenant.website_type === 'flagship_3d') {
      res.json({
        websiteType: 'flagship_3d',
        tenant: {
          slug: tenant.slug,
          name: tenant.name,
          isFlagship: true,
          brandColor: tenant.brand_color,
        },
        message: 'KOJI SPACE uses its dedicated 3D flagship experience.',
      });
      return;
    }

    // ONLY return published_json — drafts NEVER leak publicly!
    const site = db
      .prepare(`SELECT template_id, published_json, published_version, published_at FROM website_configs WHERE tenant_id = ?`)
      .get(tid) as { template_id: string; published_json: string | null; published_version: number; published_at: number | null } | undefined;

    if (!site || !site.published_json) {
      res.status(404).json({
        error: 'This website has not been published yet.',
        code: 'WEBSITE_NOT_PUBLISHED',
      });
      return;
    }

    const products = db
      .prepare(`SELECT id, sku, title, slug, description, category, price_idr, compare_at_idr, media_json, options_json, variants_json, channels_json, stock_qty, track_inventory, tags_json FROM commerce_products WHERE tenant_id = ? AND status = 'active' ORDER BY category ASC, title ASC`)
      .all(tid) as Array<Record<string, unknown>>;

    const collections = db
      .prepare(`SELECT id, title, slug, description, image_url, product_ids_json FROM commerce_collections WHERE tenant_id = ? AND published = 1`)
      .all(tid) as Array<Record<string, unknown>>;

    const blogPosts = db
      .prepare(`SELECT id, slug, title, excerpt, content, cover_image, author_name, published_at FROM website_blog_posts WHERE tenant_id = ? AND status = 'published' ORDER BY published_at DESC LIMIT 12`)
      .all(tid);

    const faqs = db
      .prepare(`SELECT id, question, answer FROM website_faqs WHERE tenant_id = ? AND published = 1 ORDER BY sort_order ASC`)
      .all(tid);

    const branches = db
      .prepare(`SELECT id, name, address, phone, opening_hours FROM branches WHERE tenant_id = ? AND status = 'active'`)
      .all(tid);

    const payCfg = db
      .prepare(`SELECT enabled_methods_json, delivery_flat_fee_idr, free_delivery_min_idr, pickup_enabled, delivery_enabled, bank_instructions FROM commerce_payment_configs WHERE tenant_id = ?`)
      .get(tid) as Record<string, unknown> | undefined;

    res.json({
      websiteType: 'standard_builder',
      tenant: {
        slug: tenant.slug,
        name: tenant.name,
        businessType: tenant.business_type,
        currency: tenant.currency,
        taxRatePercent: tenant.tax_rate_percent,
      },
      publishedVersion: site.published_version,
      publishedAt: site.published_at,
      siteConfig: safeJsonParse(site.published_json, null),
      products: products
        .filter((p) => {
          const channels = safeJsonParse<string[]>(p.channels_json, ['web']);
          return channels.includes('web');
        })
        .map((p) => ({
          ...p,
          track_inventory: Boolean(p.track_inventory),
          media: safeJsonParse<string[]>(p.media_json, []),
          options: safeJsonParse(p.options_json, []),
          variants: safeJsonParse(p.variants_json, []),
          tags: safeJsonParse<string[]>(p.tags_json, []),
        })),
      collections: collections.map((c) => ({ ...c, productIds: safeJsonParse<string[]>(c.product_ids_json, []) })),
      blogPosts,
      faqs,
      branches,
      paymentConfig: payCfg
        ? {
            enabledMethods: safeJsonParse<string[]>(payCfg.enabled_methods_json, ['cash_on_pickup']),
            deliveryFlatFeeIdr: payCfg.delivery_flat_fee_idr,
            freeDeliveryMinIdr: payCfg.free_delivery_min_idr,
            pickupEnabled: Boolean(payCfg.pickup_enabled),
            deliveryEnabled: Boolean(payCfg.delivery_enabled),
            bankInstructions: payCfg.bank_instructions,
          }
        : null,
    });
  });

  // Public storefront checkout (server-side calculation; NEVER fakes paid status!)
  app.post('/api/public/sites/:slug/checkout', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const tenant = db
      .prepare(`SELECT id, status FROM tenants WHERE slug = ? AND status != 'archived'`)
      .get(slug) as { id: string; status: string } | undefined;
    if (!tenant || tenant.status === 'suspended') {
      res.status(404).json({ error: 'Storefront unavailable.' });
      return;
    }

    const body = req.body || {};
    const customerName = String(body.customerName || '').trim().slice(0, 80);
    const customerPhone = String(body.customerPhone || '').trim().slice(0, 32);
    if (!customerName || !customerPhone) {
      res.status(400).json({ error: 'Customer name and phone number are required.' });
      return;
    }
    const rawFulfillment = String(body.fulfillmentType || 'pickup').toLowerCase();
    const fulfillmentType: 'pickup' | 'delivery' = rawFulfillment === 'delivery' ? 'delivery' : 'pickup';
    const orderChannelMode = rawFulfillment === 'dine_in' ? 'dine_in' : fulfillmentType;
    const tableCode = String(body.tableCode || '').trim().slice(0, 24);
    if (orderChannelMode === 'dine_in' && !tableCode) {
      res.status(400).json({ error: 'Table number / code is required for Dine-In orders.' });
      return;
    }
    if (fulfillmentType === 'delivery' && !String(body.shippingAddress || '').trim()) {
      res.status(400).json({ error: 'Delivery address is required for delivery orders.' });
      return;
    }
    const mergedNotes = [
      orderChannelMode === 'dine_in' ? `[DINE-IN MEJA ${tableCode}]` : '',
      String(body.notes || '').trim(),
    ]
      .filter(Boolean)
      .join(' ');

    const computed = computeServerCheckout(db, tenant.id, {
      items: body.items,
      fulfillmentType,
      discountCode: body.discountCode,
    });
    if (!computed.ok) {
      res.status(400).json({ error: computed.error });
      return;
    }

    const ts = nowMs();
    const orderId = uid('ord');
    const orderNumber = `WEB-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    saasDb.transaction(() => {
      // Upsert customer record for tenant
      const existingCus = db
        .prepare(`SELECT id FROM commerce_customers WHERE tenant_id = ? AND phone = ?`)
        .get(tenant.id, customerPhone) as { id: string } | undefined;
      let customerId = existingCus?.id;
      if (customerId) {
        db.prepare(`UPDATE commerce_customers SET orders_count = orders_count + 1, total_spent_idr = total_spent_idr + ?, updated_at = ? WHERE id = ?`).run(computed.data.totalIdr, ts, customerId);
      } else {
        customerId = uid('cus');
        db.prepare(`
          INSERT INTO commerce_customers (id, tenant_id, name, email, phone, addresses_json, tags_json, segment, orders_count, total_spent_idr, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, '["online"]', 'new', 1, ?, ?, ?)
        `).run(customerId, tenant.id, customerName, String(body.customerEmail || ''), customerPhone, JSON.stringify(body.shippingAddress ? [String(body.shippingAddress)] : []), computed.data.totalIdr, ts, ts);
      }

      db.prepare(`
        INSERT INTO commerce_orders (
          id, tenant_id, order_number, channel, fulfillment_type, customer_id, customer_name,
          customer_phone, customer_email, shipping_address, items_json,
          subtotal_idr, discount_code, discount_idr, delivery_fee_idr, tax_idr, total_idr,
          status, payment_status, fulfillment_status, payment_method, notes, created_at, updated_at
        ) VALUES (?, ?, ?, 'web', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 'awaiting_payment', 'unfulfilled', ?, ?, ?, ?)
      `).run(
        orderId,
        tenant.id,
        orderNumber,
        fulfillmentType,
        customerId,
        customerName,
        customerPhone,
        String(body.customerEmail || ''),
        String(body.shippingAddress || ''),
        JSON.stringify(computed.data.items),
        computed.data.subtotalIdr,
        computed.data.discountCode,
        computed.data.discountIdr,
        computed.data.deliveryFeeIdr,
        computed.data.taxIdr,
        computed.data.totalIdr,
        String(body.paymentMethod || 'cash_on_pickup'),
        mergedNotes,
        ts,
        ts
      );

      for (const it of computed.data.items) {
        db.prepare(`UPDATE commerce_products SET stock_qty = MAX(0, stock_qty - ?), updated_at = ? WHERE id = ? AND tenant_id = ? AND track_inventory = 1`).run(it.quantity, ts, it.productId, tenant.id);
      }
      if (computed.discountRow) {
        db.prepare(`UPDATE commerce_discounts SET used_count = used_count + 1 WHERE id = ? AND tenant_id = ?`).run(computed.discountRow.id, tenant.id);
      }
      db.prepare(`
        INSERT INTO commerce_order_events (id, tenant_id, order_id, event_type, message, actor_email, created_at)
        VALUES (?, ?, ?, 'created', ?, 'customer', ?)
      `).run(uid('oev'), tenant.id, orderId, `Online order ${orderNumber} placed — awaiting verified payment.`, ts);
    });

    emitOutboxEvent(saasDb, {
      tenantId: tenant.id,
      aggregateId: orderId,
      eventType: 'commerce_order.created',
      idempotencyKey: `commerce_order.created:${orderId}`,
      actor: { type: 'customer', id: customerPhone },
      payload: { orderNumber, totalIdr: computed.data.totalIdr, fulfillmentType },
    });
    emitOutboxEvent(saasDb, {
      tenantId: tenant.id,
      aggregateId: orderId,
      eventType: 'payment.pending',
      idempotencyKey: `payment.pending:${orderId}`,
      actor: { type: 'customer', id: customerPhone },
      payload: { orderNumber, paymentStatus: 'awaiting_payment' },
    });

    broadcastLiveEvent('saas:commerce_updated', { tenantId: tenant.id, action: 'web_order_created', orderId });
    res.status(201).json({
      ok: true,
      orderId,
      orderNumber,
      ...computed.data,
      paymentStatus: 'awaiting_payment',
      message: 'Order received. Payment must be verified before marking paid.',
    });
  });

  app.post('/api/public/sites/:slug/reservations', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const tenant = db.prepare(`SELECT id FROM tenants WHERE slug = ? AND status != 'archived'`).get(slug) as { id: string } | undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Storefront not found.' });
      return;
    }
    const name = String(req.body?.customerName || '').trim();
    const phone = String(req.body?.customerPhone || '').trim();
    const reservedFor = String(req.body?.reservedFor || '').trim();
    if (!name || !phone || !reservedFor) {
      res.status(400).json({ error: 'Name, phone, and reservation date/time are required.' });
      return;
    }
    const id = uid('rsv');
    db.prepare(`
      INSERT INTO website_reservations (id, tenant_id, customer_name, customer_phone, customer_email, party_size, reserved_for, notes, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(id, tenant.id, name, phone, String(req.body?.customerEmail || ''), Math.max(1, Math.min(50, Number(req.body?.partySize || 2))), reservedFor, String(req.body?.notes || ''), nowMs());
    res.status(201).json({ ok: true, reservationId: id, status: 'pending' });
  });

  // Self-Hosted Native Member Auth (Zero-Firebase, scrypt password hashing, tenant-scoped)
  db.exec(`
    CREATE TABLE IF NOT EXISTS native_member_accounts (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      email TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      member_code TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 10,
      lifetime_points INTEGER NOT NULL DEFAULT 10,
      tier TEXT NOT NULL DEFAULT 'Seed',
      marketing_consent INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, email)
    );
  `);

  const hashNativePw = (pw: string): string => {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(pw, salt, 64).toString('hex');
    return `scrypt$${salt}$${derived}`;
  };
  const verifyNativePw = (pw: string, stored: string): boolean => {
    const parts = stored.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    try {
      const derived = crypto.scryptSync(pw, parts[1], 64);
      const expected = Buffer.from(parts[2], 'hex');
      return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  };

  app.post('/api/public/members/register-native', (req: Request, res: Response) => {
    const slug = String(req.body?.tenantSlug || 'koji-space').trim().toLowerCase();
    const tenant = db
      .prepare(`SELECT id, name, slug FROM tenants WHERE slug = ? AND status != 'archived'`)
      .get(slug) as { id: string; name: string; slug: string } | undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Tenant tidak ditemukan.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 120);
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const phone = String(req.body?.phone || '').trim().slice(0, 32);
    const marketingConsent = req.body?.marketingConsent ? 1 : 0;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }
    if (name.length < 2) {
      res.status(400).json({ error: 'Nama minimal 2 karakter.' });
      return;
    }

    const existing = db
      .prepare(`SELECT id FROM native_member_accounts WHERE tenant_id = ? AND email = ?`)
      .get(tenant.id, email) as { id: string } | undefined;
    if (existing) {
      res.status(409).json({ error: 'Email sudah terdaftar. Silakan pindah ke tab Masuk Member.' });
      return;
    }

    const ts = nowMs();
    const id = uid('nmb');
    const memberCode = `KJ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    db.prepare(`
      INSERT INTO native_member_accounts (
        id, tenant_id, email, name, phone, password_hash, member_code, points, lifetime_points, tier, marketing_consent, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 10, 10, 'Seed', ?, ?, ?)
    `).run(id, tenant.id, email, name, phone, hashNativePw(password), memberCode, marketingConsent, ts, ts);

    // Sync member into commerce_customers for unified CRM
    if (phone || email) {
      const existingCus = phone
        ? db.prepare(`SELECT id FROM commerce_customers WHERE tenant_id = ? AND phone = ?`).get(tenant.id, phone)
        : db.prepare(`SELECT id FROM commerce_customers WHERE tenant_id = ? AND email = ?`).get(tenant.id, email);
      if (!existingCus) {
        db.prepare(`
          INSERT INTO commerce_customers (id, tenant_id, name, email, phone, addresses_json, tags_json, segment, orders_count, total_spent_idr, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, '[]', '["member","native_auth"]', 'member', 0, 0, ?, ?)
        `).run(uid('cus'), tenant.id, name, email, phone || memberCode, ts, ts);
      }
    }

    res.status(201).json({
      ok: true,
      bonusAwarded: 10,
      member: {
        id,
        memberCode,
        name,
        phone,
        email,
        points: 10,
        lifetimePoints: 10,
        tier: 'Seed',
      },
    });
  });

  app.post('/api/public/members/login-native', (req: Request, res: Response) => {
    const slug = String(req.body?.tenantSlug || 'koji-space').trim().toLowerCase();
    const tenant = db
      .prepare(`SELECT id, name, slug FROM tenants WHERE slug = ? AND status != 'archived'`)
      .get(slug) as { id: string; name: string; slug: string } | undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Tenant tidak ditemukan.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const row = db
      .prepare(`SELECT * FROM native_member_accounts WHERE tenant_id = ? AND email = ?`)
      .get(tenant.id, email) as Record<string, unknown> | undefined;
    if (!row || !verifyNativePw(password, String(row.password_hash || ''))) {
      res.status(401).json({ error: 'Email atau password member tidak sesuai.' });
      return;
    }
    res.json({
      ok: true,
      bonusAwarded: 0,
      member: {
        id: String(row.id),
        memberCode: String(row.member_code),
        name: String(row.name),
        phone: String(row.phone || ''),
        email: String(row.email),
        points: Number(row.points || 0),
        lifetimePoints: Number(row.lifetime_points || 0),
        tier: String(row.tier || 'Seed'),
      },
    });
  });

  // Tenant-Isolated Public Member & Loyalty Portal (same member & voucher experience as KOJI SPACE, for EVERY tenant!)
  app.post('/api/public/sites/:slug/member', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const tenant = db
      .prepare(`SELECT id, name, slug FROM tenants WHERE slug = ? AND status != 'archived'`)
      .get(slug) as { id: string; name: string; slug: string } | undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Storefront not found.' });
      return;
    }
    const phone = String(req.body?.phone || '').trim().slice(0, 32);
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 120);
    if (!phone || phone.length < 7) {
      res.status(400).json({ error: 'Nomor WhatsApp / HP valid wajib diisi (min. 7 digit).' });
      return;
    }

    const ts = nowMs();
    let cus = db
      .prepare(`SELECT * FROM commerce_customers WHERE tenant_id = ? AND phone = ?`)
      .get(tenant.id, phone) as Record<string, unknown> | undefined;

    if (!cus) {
      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Nama lengkap wajib diisi untuk pendaftaran member baru.' });
        return;
      }
      const id = uid('cus');
      db.prepare(`
        INSERT INTO commerce_customers (id, tenant_id, name, email, phone, addresses_json, tags_json, segment, orders_count, total_spent_idr, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, '[]', '["member"]', 'member', 0, 0, ?, ?)
      `).run(id, tenant.id, name, email, phone, ts, ts);
      cus = db.prepare(`SELECT * FROM commerce_customers WHERE id = ?`).get(id) as Record<string, unknown>;
    }

    const totalSpent = Number(cus.total_spent_idr || 0);
    const ordersCount = Number(cus.orders_count || 0);
    const points = 10 + Math.floor(totalSpent / 10000);
    const tier = points >= 300 ? 'Gold' : points >= 100 ? 'Silver' : 'Bronze';

    const recentOrders = db
      .prepare(`
        SELECT order_number, fulfillment_type, total_idr, status, payment_status, fulfillment_status, created_at
        FROM commerce_orders
        WHERE tenant_id = ? AND customer_phone = ?
        ORDER BY created_at DESC
        LIMIT 8
      `)
      .all(tenant.id, phone);

    const activeVouchers = db
      .prepare(`
        SELECT code, title, discount_type, value, min_order_idr
        FROM commerce_discounts
        WHERE tenant_id = ? AND active = 1
        ORDER BY created_at DESC
        LIMIT 8
      `)
      .all(tenant.id);

    res.json({
      member: {
        id: String(cus.id),
        name: String(cus.name),
        phone: String(cus.phone),
        email: String(cus.email || ''),
        points,
        tier,
        ordersCount,
        totalSpentIdr: totalSpent,
        tenantName: tenant.name,
      },
      recentOrders,
      vouchers: activeVouchers,
    });
  });

  // Public Tenant-Scoped Live Order Tracker (zero PII)
  app.get('/api/public/sites/:slug/orders/:orderNumber', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const orderNumber = String(req.params.orderNumber || '').trim();
    const tenant = db
      .prepare(`SELECT id, name FROM tenants WHERE slug = ? AND status != 'archived'`)
      .get(slug) as { id: string; name: string } | undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Storefront not found.' });
      return;
    }
    const ord = db
      .prepare(`
        SELECT id, order_number, fulfillment_type, items_json, total_idr, status, payment_status, fulfillment_status, notes, created_at
        FROM commerce_orders
        WHERE tenant_id = ? AND upper(order_number) = upper(?)
      `)
      .get(tenant.id, orderNumber) as Record<string, unknown> | undefined;
    if (!ord) {
      res.status(404).json({ error: `Pesanan "${orderNumber}" tidak ditemukan di ${tenant.name}.` });
      return;
    }
    let kdsStatus: string | null = null;
    try {
      const ticket = db
        .prepare(`SELECT status FROM kds_tickets WHERE tenant_id = ? AND upper(order_number) = upper(?) ORDER BY created_at DESC LIMIT 1`)
        .get(tenant.id, orderNumber) as { status?: string } | undefined;
      kdsStatus = ticket?.status || null;
    } catch {
      // ignore if kds table empty
    }
    res.json({
      order: {
        orderNumber: String(ord.order_number),
        fulfillmentType: String(ord.fulfillment_type),
        totalIdr: Number(ord.total_idr || 0),
        status: String(ord.status),
        paymentStatus: String(ord.payment_status),
        fulfillmentStatus: String(ord.fulfillment_status),
        kdsStatus,
        items: safeJsonParse(ord.items_json, []),
        notes: String(ord.notes || ''),
        createdAt: Number(ord.created_at || 0),
      },
    });
  });

  // =========================================================================
  // 4. Unified Inbox (Honest Channel Statuses)
  // =========================================================================

  app.get('/api/inbox/overview', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inbox:read' });
    if (!access) return;
    const channels = db.prepare(`SELECT * FROM channel_connections WHERE tenant_id = ? ORDER BY channel ASC`).all(access.tenantId);
    const conversations = db.prepare(`SELECT * FROM inbox_conversations WHERE tenant_id = ? ORDER BY updated_at DESC LIMIT 100`).all(access.tenantId);
    res.json({ channels, conversations });
  });

  app.post('/api/inbox/conversations', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inbox:write', csrf: true });
    if (!access) return;
    const customerName = String(req.body?.customerName || '').trim().slice(0, 80);
    const body = String(req.body?.message || '').trim();
    if (!customerName || !body) {
      res.status(400).json({ error: 'customerName and initial message are required.' });
      return;
    }
    const id = uid('cnv');
    const ts = nowMs();
    saasDb.transaction(() => {
      db.prepare(`
        INSERT INTO inbox_conversations (
          id, tenant_id, channel, customer_name, customer_contact, order_id, subject,
          status, priority, sla_due_at, last_message_preview, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?)
      `).run(
        id,
        access.tenantId,
        String(req.body?.channel || 'website_chat'),
        customerName,
        String(req.body?.customerContact || ''),
        req.body?.orderId ? String(req.body.orderId) : null,
        String(req.body?.subject || 'Customer inquiry'),
        ['low', 'normal', 'high', 'urgent'].includes(req.body?.priority) ? req.body.priority : 'normal',
        ts + 30 * 60_000,
        body.slice(0, 140),
        ts,
        ts
      );
      db.prepare(`
        INSERT INTO inbox_messages (id, tenant_id, conversation_id, sender_type, sender_name, body, is_internal_note, created_at)
        VALUES (?, ?, ?, 'customer', ?, ?, 0, ?)
      `).run(uid('msg'), access.tenantId, id, customerName, body, ts);
    });
    broadcastLiveEvent('saas:inbox_updated', { tenantId: access.tenantId, conversationId: id });
    res.status(201).json({ id });
  });

  app.get('/api/inbox/conversations/:id/messages', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inbox:read' });
    if (!access) return;
    const id = String(req.params.id);
    const conv = db.prepare(`SELECT * FROM inbox_conversations WHERE id = ? AND tenant_id = ?`).get(id, access.tenantId);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found in active tenant.' });
      return;
    }
    const messages = db.prepare(`SELECT * FROM inbox_messages WHERE conversation_id = ? AND tenant_id = ? ORDER BY created_at ASC`).all(id, access.tenantId);
    res.json({ conversation: conv, messages });
  });

  app.post('/api/inbox/conversations/:id/messages', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inbox:write', csrf: true });
    if (!access) return;
    const id = String(req.params.id);
    const conv = db.prepare(`SELECT id FROM inbox_conversations WHERE id = ? AND tenant_id = ?`).get(id, access.tenantId);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found in active tenant.' });
      return;
    }
    const body = String(req.body?.body || '').trim();
    if (!body) {
      res.status(400).json({ error: 'Message body is required.' });
      return;
    }
    const isInternalNote = Boolean(req.body?.isInternalNote);
    const ts = nowMs();
    db.prepare(`
      INSERT INTO inbox_messages (id, tenant_id, conversation_id, sender_type, sender_name, body, is_internal_note, created_at)
      VALUES (?, ?, ?, 'staff', ?, ?, ?, ?)
    `).run(uid('msg'), access.tenantId, id, access.actor.name, body, isInternalNote ? 1 : 0, ts);
    if (!isInternalNote) {
      db.prepare(`UPDATE inbox_conversations SET last_message_preview = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(body.slice(0, 140), ts, id, access.tenantId);
    }
    broadcastLiveEvent('saas:inbox_updated', { tenantId: access.tenantId, conversationId: id });
    res.status(201).json({ ok: true });
  });

  app.patch('/api/inbox/conversations/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inbox:assign', csrf: true });
    if (!access) return;
    const id = String(req.params.id);
    const existing = db.prepare(`SELECT * FROM inbox_conversations WHERE id = ? AND tenant_id = ?`).get(id, access.tenantId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const nextStatus = String(req.body?.status && ['open', 'pending', 'resolved', 'escalated'].includes(req.body.status) ? req.body.status : existing.status ?? 'open');
    const assignedTo = req.body?.assignedTo !== undefined ? String(req.body.assignedTo) : (existing.assigned_to == null ? null : String(existing.assigned_to));
    const aiHandoff = Number(req.body?.aiHandoff !== undefined ? (req.body.aiHandoff ? 1 : 0) : existing.ai_handoff ?? 0);
    db.prepare(`UPDATE inbox_conversations SET status = ?, assigned_to = ?, ai_handoff = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(
      nextStatus,
      assignedTo,
      aiHandoff,
      nowMs(),
      id,
      access.tenantId
    );
    broadcastLiveEvent('saas:inbox_updated', { tenantId: access.tenantId, conversationId: id });
    res.json({ ok: true });
  });

  // =========================================================================
  // 5. KOJI AI Governance, Honest Provider Status & Human Approval Center
  // =========================================================================

  app.get('/api/ai/overview', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'ai:read' });
    if (!access) return;
    const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
    const approvals = db.prepare(`SELECT * FROM ai_approval_requests WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50`).all(access.tenantId);
    const usageLogs = db.prepare(`SELECT * FROM ai_usage_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50`).all(access.tenantId);
    const costAgg = db.prepare(`SELECT COUNT(*) AS calls, COALESCE(SUM(estimated_cost_idr), 0) AS total_cost_idr FROM ai_usage_logs WHERE tenant_id = ?`).get(access.tenantId) as { calls: number; total_cost_idr: number };

    res.json({
      provider: {
        id: 'gemini',
        configured: hasGemini,
        status: hasGemini ? 'configured' : 'not_configured',
        message: hasGemini
          ? 'Gemini API key detected in server environment.'
          : 'GEMINI_API_KEY is not configured. Live AI inference is disabled — never faked.',
      },
      usage: {
        calls: Number(costAgg.calls),
        totalCostIdr: Number(costAgg.total_cost_idr),
      },
      approvals,
      usageLogs,
    });
  });

  app.post('/api/ai/assist', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'ai:use', csrf: true });
    if (!access) return;
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'AI provider is not configured (missing GEMINI_API_KEY on server).',
        code: 'AI_NOT_CONFIGURED',
      });
      return;
    }
    const prompt = String(req.body?.prompt || '').trim().slice(0, 2000);
    const assistantType = String(req.body?.assistantType || 'business').trim().slice(0, 40);
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }
    res.status(501).json({
      error: 'Live external Gemini request adapter requires network verification in your runtime environment.',
      code: 'AI_ADAPTER_READY_FOR_KEY',
      assistantType,
    });
  });

  app.post('/api/ai/approvals', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'ai:use', csrf: true });
    if (!access) return;
    const actionType = String(req.body?.actionType || '').trim();
    const summary = String(req.body?.summary || '').trim().slice(0, 240);
    if (!actionType || !summary) {
      res.status(400).json({ error: 'actionType and summary are required.' });
      return;
    }
    const id = uid('apr');
    db.prepare(`
      INSERT INTO ai_approval_requests (id, tenant_id, action_type, summary, payload_json, requested_by, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(id, access.tenantId, actionType, summary, JSON.stringify(req.body?.payload || {}), access.actor.email, nowMs());
    broadcastLiveEvent('saas:ai_approval_updated', { tenantId: access.tenantId, approvalId: id });
    res.status(201).json({ id, status: 'pending' });
  });

  app.patch('/api/ai/approvals/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'ai:approve', csrf: true });
    if (!access) return;
    const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'rejected' ? 'rejected' : null;
    if (!decision) {
      res.status(400).json({ error: 'Decision must be approved or rejected.' });
      return;
    }
    const id = String(req.params.id);
    const r = db
      .prepare(`UPDATE ai_approval_requests SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ? AND tenant_id = ?`)
      .run(decision, access.actor.email, nowMs(), String(req.body?.note || ''), id, access.tenantId);
    if (Number(r.changes) === 0) {
      res.status(404).json({ error: 'Approval request not found in active tenant.' });
      return;
    }
    broadcastLiveEvent('saas:ai_approval_updated', { tenantId: access.tenantId, approvalId: id, decision });
    res.json({ ok: true, status: decision });
  });

  // =========================================================================
  // 6. Hospitality Extension (Rooms, Reservations, Housekeeping)
  // =========================================================================

  app.get('/api/hospitality/overview', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'hospitality:read' });
    if (!access) return;
    const rooms = db.prepare(`SELECT * FROM hospitality_rooms WHERE tenant_id = ? ORDER BY room_number ASC`).all(access.tenantId) as Array<Record<string, unknown>>;
    const reservations = db.prepare(`SELECT r.*, rm.room_number, rm.room_type FROM hospitality_reservations r JOIN hospitality_rooms rm ON rm.id = r.room_id WHERE r.tenant_id = ? ORDER BY r.created_at DESC LIMIT 100`).all(access.tenantId);
    res.json({
      rooms: rooms.map((r) => ({ ...r, amenities: safeJsonParse<string[]>(r.amenities_json, []) })),
      reservations,
    });
  });

  app.post('/api/hospitality/rooms', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'hospitality:write', csrf: true });
    if (!access) return;
    const roomNumber = String(req.body?.roomNumber || '').trim().slice(0, 20);
    const roomType = String(req.body?.roomType || 'Standard').trim().slice(0, 60);
    if (!roomNumber) {
      res.status(400).json({ error: 'Room number is required.' });
      return;
    }
    const id = uid('rm');
    try {
      db.prepare(`
        INSERT INTO hospitality_rooms (id, tenant_id, room_number, room_type, nightly_rate_idr, capacity, status, amenities_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'available', ?, ?)
      `).run(
        id,
        access.tenantId,
        roomNumber,
        roomType,
        Math.max(0, Math.round(Number(req.body?.nightlyRateIdr || 0))),
        Math.max(1, Math.floor(Number(req.body?.capacity || 2))),
        JSON.stringify(Array.isArray(req.body?.amenities) ? req.body.amenities : []),
        nowMs()
      );
      res.status(201).json({ id, roomNumber, roomType });
    } catch {
      res.status(409).json({ error: `Room "${roomNumber}" already exists.` });
    }
  });

  app.patch('/api/hospitality/rooms/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'hospitality:write', csrf: true });
    if (!access) return;
    const status = String(req.body?.status || '').trim();
    if (!['available', 'occupied', 'dirty', 'maintenance'].includes(status)) {
      res.status(400).json({ error: 'Invalid room status.' });
      return;
    }
    db.prepare(`UPDATE hospitality_rooms SET status = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(status, nowMs(), String(req.params.id), access.tenantId);
    res.json({ ok: true, status });
  });

  app.post('/api/hospitality/reservations', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'hospitality:write', csrf: true });
    if (!access) return;
    const roomId = String(req.body?.roomId || '').trim();
    const guestName = String(req.body?.guestName || '').trim();
    const checkIn = String(req.body?.checkIn || '').trim();
    const checkOut = String(req.body?.checkOut || '').trim();
    const room = db.prepare(`SELECT id, nightly_rate_idr FROM hospitality_rooms WHERE id = ? AND tenant_id = ?`).get(roomId, access.tenantId) as { id: string; nightly_rate_idr: number } | undefined;
    if (!room || !guestName || !checkIn || !checkOut) {
      res.status(400).json({ error: 'Valid room, guest name, check-in, and check-out dates are required.' });
      return;
    }
    const nights = Math.max(1, Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86400_000) || 1);
    const totalIdr = nights * Number(room.nightly_rate_idr);
    const id = uid('hrs');
    db.prepare(`
      INSERT INTO hospitality_reservations (id, tenant_id, room_id, guest_name, guest_phone, check_in, check_out, status, total_idr, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'reserved', ?, ?, ?)
    `).run(id, access.tenantId, roomId, guestName, String(req.body?.guestPhone || ''), checkIn, checkOut, totalIdr, String(req.body?.notes || ''), nowMs());
    res.status(201).json({ id, nights, totalIdr });
  });
}
