import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { broadcastLiveEvent } from './liveHub';
import { recordOrderPaidJournal } from './referenceAdaptations';
import { nowMs, safeJsonParse, uid, type SaasDb } from './saasDb';
import {
  checkTenantPlanQuota,
  getClientIp,
  logAuditEvent,
  type createTenantContextResolver,
} from './tenantContext';

type TenantContextResolver = ReturnType<typeof createTenantContextResolver>;

function slugify(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || `item-${crypto.randomBytes(3).toString('hex')}`
  );
}

function csvCell(v: unknown): string {
  const s = String(v ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export interface CheckoutComputation {
  items: Array<{
    productId: string;
    title: string;
    sku: string;
    variantLabel?: string;
    unitPriceIdr: number;
    quantity: number;
    lineTotalIdr: number;
    imageUrl?: string;
  }>;
  subtotalIdr: number;
  discountCode: string | null;
  discountIdr: number;
  deliveryFeeIdr: number;
  taxIdr: number;
  totalIdr: number;
}

export function computeServerCheckout(
  db: SaasDb['db'],
  tenantId: string,
  payload: {
    items: Array<{ productId: string; quantity: number; variantLabel?: string }>;
    fulfillmentType: 'dine_in' | 'pickup' | 'delivery' | 'pos';
    discountCode?: string;
  }
): { ok: true; data: CheckoutComputation; discountRow?: { id: string } } | { ok: false; error: string } {
  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    return { ok: false, error: 'Cart must contain at least one item.' };
  }

  const tenant = db
    .prepare(`SELECT tax_rate_percent FROM tenants WHERE id = ?`)
    .get(tenantId) as { tax_rate_percent: number } | undefined;
  const taxRate = Number(tenant?.tax_rate_percent ?? 11);

  const payCfg = db
    .prepare(`SELECT delivery_flat_fee_idr, free_delivery_min_idr FROM commerce_payment_configs WHERE tenant_id = ?`)
    .get(tenantId) as { delivery_flat_fee_idr: number; free_delivery_min_idr: number } | undefined;
  const flatFee = Number(payCfg?.delivery_flat_fee_idr ?? 12000);
  const freeMin = Number(payCfg?.free_delivery_min_idr ?? 100000);

  const resolvedItems: CheckoutComputation['items'] = [];
  let subtotalIdr = 0;

  for (const rawItem of payload.items) {
    const productId = String(rawItem.productId || '').trim();
    const quantity = Math.max(1, Math.min(200, Math.floor(Number(rawItem.quantity) || 1)));
    const prod = db
      .prepare(`SELECT id, sku, title, price_idr, status, media_json, variants_json, track_inventory, stock_qty FROM commerce_products WHERE id = ? AND tenant_id = ?`)
      .get(productId, tenantId) as
      | {
          id: string;
          sku: string;
          title: string;
          price_idr: number;
          status: string;
          media_json: string;
          variants_json: string;
          track_inventory: number;
          stock_qty: number;
        }
      | undefined;

    if (!prod || prod.status !== 'active') {
      return { ok: false, error: `Product "${productId}" is unavailable for ordering.` };
    }

    let unitPriceIdr = Number(prod.price_idr);
    const variants = safeJsonParse<Array<{ label: string; priceIdr?: number }>>(prod.variants_json, []);
    let variantLabel: string | undefined;
    if (rawItem.variantLabel) {
      const matched = variants.find((v) => v.label.toLowerCase() === String(rawItem.variantLabel).toLowerCase());
      if (matched) {
        variantLabel = matched.label;
        if (Number.isFinite(matched.priceIdr) && Number(matched.priceIdr) > 0) {
          unitPriceIdr = Number(matched.priceIdr);
        }
      }
    }

    if (prod.track_inventory && prod.stock_qty < quantity) {
      return { ok: false, error: `Insufficient stock for "${prod.title}" (available: ${prod.stock_qty}).` };
    }

    const media = safeJsonParse<string[]>(prod.media_json, []);
    const lineTotalIdr = unitPriceIdr * quantity;
    subtotalIdr += lineTotalIdr;

    resolvedItems.push({
      productId: prod.id,
      title: prod.title,
      sku: prod.sku,
      variantLabel,
      unitPriceIdr,
      quantity,
      lineTotalIdr,
      imageUrl: media[0] || undefined,
    });
  }

  let discountCode: string | null = null;
  let discountIdr = 0;
  let discountRow: { id: string } | undefined;

  const requestedCode = String(payload.discountCode || '').trim().toUpperCase();
  if (requestedCode) {
    const disc = db
      .prepare(`SELECT * FROM commerce_discounts WHERE tenant_id = ? AND upper(code) = ? AND active = 1`)
      .get(tenantId, requestedCode) as
      | {
          id: string;
          code: string;
          discount_type: 'percentage' | 'fixed' | 'bundle';
          value: number;
          min_order_idr: number;
          usage_limit: number | null;
          used_count: number;
          starts_at: number | null;
          ends_at: number | null;
        }
      | undefined;

    if (!disc) {
      return { ok: false, error: `Discount code "${requestedCode}" is invalid or inactive.` };
    }
    const now = nowMs();
    if (disc.starts_at && now < disc.starts_at) {
      return { ok: false, error: `Discount code "${requestedCode}" is not active yet.` };
    }
    if (disc.ends_at && now > disc.ends_at) {
      return { ok: false, error: `Discount code "${requestedCode}" has expired.` };
    }
    if (disc.usage_limit !== null && disc.used_count >= disc.usage_limit) {
      return { ok: false, error: `Discount code "${requestedCode}" has reached its usage limit.` };
    }
    if (subtotalIdr < disc.min_order_idr) {
      return { ok: false, error: `Minimum order for "${requestedCode}" is IDR ${disc.min_order_idr.toLocaleString('en-US')}.` };
    }

    discountCode = disc.code;
    discountRow = { id: disc.id };
    if (disc.discount_type === 'percentage') {
      discountIdr = Math.round((subtotalIdr * Math.min(100, Math.max(0, disc.value))) / 100);
    } else {
      discountIdr = Math.min(subtotalIdr, Math.round(Math.max(0, disc.value)));
    }
  }

  const netSubtotal = Math.max(0, subtotalIdr - discountIdr);
  const deliveryFeeIdr =
    payload.fulfillmentType === 'delivery'
      ? netSubtotal >= freeMin
        ? 0
        : flatFee
      : 0;
  const taxIdr = Math.round((netSubtotal * Math.max(0, taxRate)) / 100);
  const totalIdr = netSubtotal + deliveryFeeIdr + taxIdr;

  return {
    ok: true,
    discountRow,
    data: {
      items: resolvedItems,
      subtotalIdr,
      discountCode,
      discountIdr,
      deliveryFeeIdr,
      taxIdr,
      totalIdr,
    },
  };
}

function formatProductRow(row: Record<string, unknown>) {
  return {
    ...row,
    track_inventory: Boolean(row.track_inventory),
    media: safeJsonParse<string[]>(row.media_json, []),
    options: safeJsonParse<Array<{ name: string; values: string[] }>>(row.options_json, []),
    variants: safeJsonParse<Array<{ id: string; label: string; sku?: string; priceIdr: number; stockQty: number }>>(row.variants_json, []),
    channels: safeJsonParse<string[]>(row.channels_json, ['web', 'pos']),
    tags: safeJsonParse<string[]>(row.tags_json, []),
  };
}

export function registerCommerceRoutes(
  app: Express,
  saasDb: SaasDb,
  ctx: TenantContextResolver
): void {
  const { db } = saasDb;

  // ---------------- Commerce Analytics (Real SQL) ----------------
  app.get('/api/commerce/analytics', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:read' });
    if (!access) return;
    const tid = access.tenantId;

    const totals = db
      .prepare(`
        SELECT
          COUNT(*) AS total_orders,
          SUM(CASE WHEN status != 'cancelled' THEN 1 ELSE 0 END) AS valid_orders,
          COALESCE(SUM(CASE WHEN status != 'cancelled' THEN subtotal_idr ELSE 0 END), 0) AS gross_sales_idr,
          COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_idr - refund_amount_idr ELSE 0 END), 0) AS net_sales_idr,
          COALESCE(SUM(refund_amount_idr), 0) AS refunds_idr
        FROM commerce_orders WHERE tenant_id = ?
      `)
      .get(tid) as {
      total_orders: number;
      valid_orders: number;
      gross_sales_idr: number;
      net_sales_idr: number;
      refunds_idr: number;
    };

    const validOrders = Number(totals.valid_orders || 0);
    const grossSales = Number(totals.gross_sales_idr || 0);
    const netSales = Number(totals.net_sales_idr || 0);
    const aovIdr = validOrders > 0 ? Math.round(netSales / validOrders) : 0;

    const byChannel = db
      .prepare(`
        SELECT channel, COUNT(*) AS orders, COALESCE(SUM(total_idr - refund_amount_idr), 0) AS revenue_idr
        FROM commerce_orders WHERE tenant_id = ? AND status != 'cancelled'
        GROUP BY channel ORDER BY revenue_idr DESC
      `)
      .all(tid);

    const customerStats = db
      .prepare(`
        SELECT COUNT(*) AS total_customers,
          SUM(CASE WHEN orders_count >= 2 THEN 1 ELSE 0 END) AS returning_customers
        FROM commerce_customers WHERE tenant_id = ?
      `)
      .get(tid) as { total_customers: number; returning_customers: number };

    const activeProducts = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM commerce_products WHERE tenant_id = ? AND status = 'active'`).get(tid) as { cnt: number }
    ).cnt;

    const lowStockProducts = db
      .prepare(`SELECT id, title, sku, stock_qty FROM commerce_products WHERE tenant_id = ? AND track_inventory = 1 AND stock_qty <= 10 AND status = 'active' ORDER BY stock_qty ASC LIMIT 10`)
      .all(tid);

    // Best-selling products aggregated from orders JSON
    const orderItemsRows = db
      .prepare(`SELECT items_json FROM commerce_orders WHERE tenant_id = ? AND status != 'cancelled'`)
      .all(tid) as Array<{ items_json: string }>;
    const productAgg = new Map<string, { productId: string; title: string; units: number; revenueIdr: number }>();
    for (const r of orderItemsRows) {
      const items = safeJsonParse<Array<{ productId: string; title: string; quantity: number; lineTotalIdr: number }>>(r.items_json, []);
      for (const it of items) {
        const cur = productAgg.get(it.productId) || { productId: it.productId, title: it.title, units: 0, revenueIdr: 0 };
        cur.units += Number(it.quantity || 0);
        cur.revenueIdr += Number(it.lineTotalIdr || 0);
        productAgg.set(it.productId, cur);
      }
    }
    const bestSellers = Array.from(productAgg.values())
      .sort((a, b) => b.revenueIdr - a.revenueIdr)
      .slice(0, 8);

    res.json({
      tenantId: tid,
      metrics: {
        grossSalesIdr: grossSales,
        netSalesIdr: netSales,
        totalOrders: Number(totals.total_orders || 0),
        validOrders,
        aovIdr,
        refundsIdr: Number(totals.refunds_idr || 0),
        activeProducts: Number(activeProducts),
        totalCustomers: Number(customerStats.total_customers || 0),
        returningCustomers: Number(customerStats.returning_customers || 0),
      },
      byChannel,
      bestSellers,
      lowStockProducts,
    });
  });

  // ---------------- Products CRUD + Bulk Edit + CSV Import/Export ----------------
  app.get('/api/commerce/products', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:read' });
    if (!access) return;
    const status = String(req.query.status || '').trim();
    const category = String(req.query.category || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    const rows = db
      .prepare(`SELECT * FROM commerce_products WHERE tenant_id = ? ORDER BY updated_at DESC`)
      .all(access.tenantId) as Array<Record<string, unknown>>;

    const filtered = rows
      .filter((r) => (!status || r.status === status))
      .filter((r) => (!category || r.category === category))
      .filter((r) => !q || String(r.title).toLowerCase().includes(q) || String(r.sku).toLowerCase().includes(q) || String(r.barcode).toLowerCase().includes(q))
      .map(formatProductRow);

    res.json({ products: filtered });
  });

  app.get('/api/commerce/products/export.csv', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:read' });
    if (!access) return;
    const rows = db
      .prepare(`SELECT sku, barcode, title, category, status, price_idr, compare_at_idr, cost_idr, stock_qty, tags_json FROM commerce_products WHERE tenant_id = ? ORDER BY title ASC`)
      .all(access.tenantId) as Array<Record<string, unknown>>;

    const header = ['sku', 'barcode', 'title', 'category', 'status', 'price_idr', 'compare_at_idr', 'cost_idr', 'stock_qty', 'tags'];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.sku,
          r.barcode,
          r.title,
          r.category,
          r.status,
          r.price_idr,
          r.compare_at_idr ?? '',
          r.cost_idr ?? '',
          r.stock_qty,
          safeJsonParse<string[]>(r.tags_json, []).join('|'),
        ]
          .map(csvCell)
          .join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="koji-products-${access.tenantSlug}.csv"`);
    res.send(lines.join('\n'));
  });

  app.post('/api/commerce/products/import', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;
    const rows = Array.isArray(req.body?.products) ? req.body.products : [];
    if (rows.length === 0 || rows.length > 500) {
      res.status(400).json({ error: 'Provide between 1 and 500 products to import.' });
      return;
    }

    const ts = nowMs();
    let imported = 0;
    saasDb.transaction(() => {
      const insert = db.prepare(`
        INSERT INTO commerce_products (
          id, tenant_id, sku, barcode, title, slug, description, category, status,
          price_idr, compare_at_idr, cost_idr, track_inventory, stock_qty,
          media_json, options_json, variants_json, channels_json, tags_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, '[]', '[]', '[]', '["web","pos"]', ?, ?, ?)
        ON CONFLICT(tenant_id, slug) DO UPDATE SET
          title = excluded.title,
          price_idr = excluded.price_idr,
          stock_qty = excluded.stock_qty,
          status = excluded.status,
          updated_at = excluded.updated_at
      `);
      for (const p of rows) {
        const title = String(p?.title || '').trim().slice(0, 120);
        if (!title) continue;
        const slug = slugify(String(p?.slug || title));
        const status = ['draft', 'active', 'archived'].includes(p?.status) ? p.status : 'draft';
        insert.run(
          uid('prd'),
          access.tenantId,
          String(p?.sku || '').trim().slice(0, 48),
          String(p?.barcode || '').trim().slice(0, 48),
          title,
          slug,
          String(p?.description || '').trim(),
          String(p?.category || 'General').trim().slice(0, 48),
          status,
          Math.max(0, Math.round(Number(p?.priceIdr || 0))),
          p?.compareAtIdr ? Math.max(0, Math.round(Number(p.compareAtIdr))) : null,
          p?.costIdr ? Math.max(0, Math.round(Number(p.costIdr))) : null,
          Math.max(0, Math.floor(Number(p?.stockQty || 0))),
          JSON.stringify(Array.isArray(p?.tags) ? p.tags : []),
          ts,
          ts
        );
        imported += 1;
      }
    });

    logAuditEvent(db, {
      tenantId: access.tenantId,
      actorType: 'tenant',
      actorEmail: access.actor.email,
      action: 'commerce.products_imported',
      targetType: 'commerce_product',
      metadata: { imported },
      ipAddress: getClientIp(req),
    });
    broadcastLiveEvent('saas:commerce_updated', { tenantId: access.tenantId, action: 'import' });
    res.json({ ok: true, imported });
  });

  app.post('/api/commerce/products/bulk-update', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;
    const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    if (ids.length === 0) {
      res.status(400).json({ error: 'Select at least one product ID.' });
      return;
    }
    const status = req.body?.status;
    const category = req.body?.category;
    const ts = nowMs();
    let updated = 0;

    saasDb.transaction(() => {
      for (const id of ids) {
        if (status && ['draft', 'active', 'archived'].includes(status)) {
          const r = db.prepare(`UPDATE commerce_products SET status = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(status, ts, id, access.tenantId);
          updated += Number(r.changes);
        }
        if (typeof category === 'string' && category.trim()) {
          db.prepare(`UPDATE commerce_products SET category = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(category.trim(), ts, id, access.tenantId);
        }
      }
    });
    broadcastLiveEvent('saas:commerce_updated', { tenantId: access.tenantId, action: 'bulk_update' });
    res.json({ ok: true, updated });
  });

  app.post('/api/commerce/products', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;
    const body = req.body || {};
    const title = String(body.title || '').trim().slice(0, 120);
    if (!title) {
      res.status(400).json({ error: 'Product title is required.' });
      return;
    }
    const prodQuota = checkTenantPlanQuota(db, access.tenantId, 'products');
    if (!prodQuota.allowed) {
      res.status(402).json({
        error: `Product limit reached for ${prodQuota.planName} (${prodQuota.current}/${prodQuota.limit}). Upgrade plan to add more products.`,
        code: 'PLAN_LIMIT_REACHED',
        current: prodQuota.current,
        limit: prodQuota.limit,
      });
      return;
    }
    const id = uid('prd');
    const baseSlug = slugify(String(body.slug || title));
    const slugTaken = db.prepare(`SELECT id FROM commerce_products WHERE tenant_id = ? AND slug = ?`).get(access.tenantId, baseSlug);
    const slug = slugTaken ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}` : baseSlug;
    const status = ['draft', 'active', 'archived'].includes(body.status) ? body.status : 'draft';
    const ts = nowMs();

    db.prepare(`
      INSERT INTO commerce_products (
        id, tenant_id, branch_id, sku, barcode, title, slug, description, category, status,
        price_idr, compare_at_idr, cost_idr, track_inventory, stock_qty,
        media_json, options_json, variants_json, channels_json, tags_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      access.tenantId,
      body.branchId || null,
      String(body.sku || '').trim().slice(0, 48),
      String(body.barcode || '').trim().slice(0, 48),
      title,
      slug,
      String(body.description || '').trim(),
      String(body.category || 'Signature').trim().slice(0, 48),
      status,
      Math.max(0, Math.round(Number(body.priceIdr || 0))),
      body.compareAtIdr !== undefined && body.compareAtIdr !== null && body.compareAtIdr !== '' ? Math.max(0, Math.round(Number(body.compareAtIdr))) : null,
      body.costIdr !== undefined && body.costIdr !== null && body.costIdr !== '' ? Math.max(0, Math.round(Number(body.costIdr))) : null,
      body.trackInventory === false ? 0 : 1,
      Math.max(0, Math.floor(Number(body.stockQty || 0))),
      JSON.stringify(Array.isArray(body.media) ? body.media.filter(Boolean) : []),
      JSON.stringify(Array.isArray(body.options) ? body.options : []),
      JSON.stringify(Array.isArray(body.variants) ? body.variants : []),
      JSON.stringify(Array.isArray(body.channels) ? body.channels : ['web', 'pos']),
      JSON.stringify(Array.isArray(body.tags) ? body.tags : []),
      ts,
      ts
    );

    logAuditEvent(db, {
      tenantId: access.tenantId,
      actorType: 'tenant',
      actorEmail: access.actor.email,
      action: 'commerce.product_created',
      targetType: 'commerce_product',
      targetId: id,
      metadata: { title, status },
      ipAddress: getClientIp(req),
    });
    broadcastLiveEvent('saas:commerce_updated', { tenantId: access.tenantId, action: 'product_created', productId: id });
    const created = db.prepare(`SELECT * FROM commerce_products WHERE id = ? AND tenant_id = ?`).get(id, access.tenantId) as Record<string, unknown>;
    res.status(201).json({ product: formatProductRow(created) });
  });

  app.put('/api/commerce/products/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;
    const id = String(req.params.id || '').trim();
    const existing = db.prepare(`SELECT * FROM commerce_products WHERE id = ? AND tenant_id = ?`).get(id, access.tenantId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Product not found in active tenant.' });
      return;
    }
    const body = req.body || {};
    const status = body.status && ['draft', 'active', 'archived'].includes(body.status) ? body.status : existing.status;

    db.prepare(`
      UPDATE commerce_products SET
        sku = ?, barcode = ?, title = ?, description = ?, category = ?, status = ?,
        price_idr = ?, compare_at_idr = ?, cost_idr = ?, track_inventory = ?, stock_qty = ?,
        media_json = ?, options_json = ?, variants_json = ?, channels_json = ?, tags_json = ?, updated_at = ?
      WHERE id = ? AND tenant_id = ?
    `).run(
      String(body.sku !== undefined ? String(body.sku).trim() : existing.sku ?? ''),
      String(body.barcode !== undefined ? String(body.barcode).trim() : existing.barcode ?? ''),
      String(body.title !== undefined ? String(body.title).trim().slice(0, 120) : existing.title ?? ''),
      String(body.description !== undefined ? String(body.description) : existing.description ?? ''),
      String(body.category !== undefined ? String(body.category).trim() : existing.category ?? 'Signature'),
      String(status),
      Number(body.priceIdr !== undefined ? Math.max(0, Math.round(Number(body.priceIdr))) : existing.price_idr ?? 0),
      body.compareAtIdr !== undefined
        ? (body.compareAtIdr === null || body.compareAtIdr === '' ? null : Math.max(0, Math.round(Number(body.compareAtIdr))))
        : (existing.compare_at_idr == null ? null : Number(existing.compare_at_idr)),
      body.costIdr !== undefined
        ? (body.costIdr === null || body.costIdr === '' ? null : Math.max(0, Math.round(Number(body.costIdr))))
        : (existing.cost_idr == null ? null : Number(existing.cost_idr)),
      Number(body.trackInventory !== undefined ? (body.trackInventory ? 1 : 0) : existing.track_inventory ?? 1),
      Number(body.stockQty !== undefined ? Math.max(0, Math.floor(Number(body.stockQty))) : existing.stock_qty ?? 0),
      String(body.media !== undefined ? JSON.stringify(Array.isArray(body.media) ? body.media : []) : existing.media_json ?? '[]'),
      String(body.options !== undefined ? JSON.stringify(Array.isArray(body.options) ? body.options : []) : existing.options_json ?? '[]'),
      String(body.variants !== undefined ? JSON.stringify(Array.isArray(body.variants) ? body.variants : []) : existing.variants_json ?? '[]'),
      String(body.channels !== undefined ? JSON.stringify(Array.isArray(body.channels) ? body.channels : ['web', 'pos']) : existing.channels_json ?? '["web","pos"]'),
      String(body.tags !== undefined ? JSON.stringify(Array.isArray(body.tags) ? body.tags : []) : existing.tags_json ?? '[]'),
      nowMs(),
      id,
      access.tenantId
    );

    broadcastLiveEvent('saas:commerce_updated', { tenantId: access.tenantId, action: 'product_updated', productId: id });
    const updated = db.prepare(`SELECT * FROM commerce_products WHERE id = ? AND tenant_id = ?`).get(id, access.tenantId) as Record<string, unknown>;
    res.json({ product: formatProductRow(updated) });
  });

  app.delete('/api/commerce/products/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;
    const id = String(req.params.id || '').trim();
    const r = db.prepare(`DELETE FROM commerce_products WHERE id = ? AND tenant_id = ?`).run(id, access.tenantId);
    if (Number(r.changes) === 0) {
      res.status(404).json({ error: 'Product not found in active tenant.' });
      return;
    }
    broadcastLiveEvent('saas:commerce_updated', { tenantId: access.tenantId, action: 'product_deleted', productId: id });
    res.json({ ok: true });
  });

  // ---------------- Collections ----------------
  app.get('/api/commerce/collections', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:read' });
    if (!access) return;
    const rows = db.prepare(`SELECT * FROM commerce_collections WHERE tenant_id = ? ORDER BY created_at DESC`).all(access.tenantId) as Array<Record<string, unknown>>;
    res.json({
      collections: rows.map((r) => ({ ...r, published: Boolean(r.published), productIds: safeJsonParse<string[]>(r.product_ids_json, []) })),
    });
  });

  app.post('/api/commerce/collections', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;
    const title = String(req.body?.title || '').trim().slice(0, 80);
    if (!title) {
      res.status(400).json({ error: 'Collection title is required.' });
      return;
    }
    const id = uid('col');
    const slug = slugify(String(req.body?.slug || title));
    const ts = nowMs();
    db.prepare(`
      INSERT INTO commerce_collections (id, tenant_id, title, slug, description, image_url, published, product_ids_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      access.tenantId,
      title,
      slug,
      String(req.body?.description || ''),
      String(req.body?.imageUrl || ''),
      req.body?.published === false ? 0 : 1,
      JSON.stringify(Array.isArray(req.body?.productIds) ? req.body.productIds : []),
      ts,
      ts
    );
    res.status(201).json({ id, title, slug });
  });

  app.delete('/api/commerce/collections/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;
    db.prepare(`DELETE FROM commerce_collections WHERE id = ? AND tenant_id = ?`).run(String(req.params.id), access.tenantId);
    res.json({ ok: true });
  });

  // ---------------- Customers ----------------
  app.get('/api/commerce/customers', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'customers:read' });
    if (!access) return;
    const q = String(req.query.q || '').trim().toLowerCase();
    const rows = db.prepare(`SELECT * FROM commerce_customers WHERE tenant_id = ? ORDER BY updated_at DESC`).all(access.tenantId) as Array<Record<string, unknown>>;
    const filtered = rows
      .filter((r) => !q || String(r.name).toLowerCase().includes(q) || String(r.email).toLowerCase().includes(q) || String(r.phone).toLowerCase().includes(q))
      .map((r) => ({ ...r, addresses: safeJsonParse(r.addresses_json, []), tags: safeJsonParse<string[]>(r.tags_json, []) }));
    res.json({ customers: filtered });
  });

  app.post('/api/commerce/customers', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'customers:write', csrf: true });
    if (!access) return;
    const name = String(req.body?.name || '').trim().slice(0, 80);
    if (!name) {
      res.status(400).json({ error: 'Customer name is required.' });
      return;
    }
    const id = uid('cus');
    const ts = nowMs();
    db.prepare(`
      INSERT INTO commerce_customers (id, tenant_id, name, email, phone, addresses_json, tags_json, segment, notes, orders_count, total_spent_idr, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
    `).run(
      id,
      access.tenantId,
      name,
      String(req.body?.email || '').trim().toLowerCase(),
      String(req.body?.phone || '').trim(),
      JSON.stringify(Array.isArray(req.body?.addresses) ? req.body.addresses : []),
      JSON.stringify(Array.isArray(req.body?.tags) ? req.body.tags : []),
      String(req.body?.segment || 'new'),
      String(req.body?.notes || ''),
      ts,
      ts
    );
    res.status(201).json({ id, name });
  });

  // ---------------- Discounts ----------------
  app.get('/api/commerce/discounts', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:read' });
    if (!access) return;
    const rows = db.prepare(`SELECT * FROM commerce_discounts WHERE tenant_id = ? ORDER BY created_at DESC`).all(access.tenantId) as Array<Record<string, unknown>>;
    res.json({ discounts: rows.map((r) => ({ ...r, active: Boolean(r.active), auto_apply: Boolean(r.auto_apply) })) });
  });

  app.post('/api/commerce/discounts', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;
    const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
    const title = String(req.body?.title || code).trim().slice(0, 80);
    const discountType = ['percentage', 'fixed', 'bundle'].includes(req.body?.discountType) ? req.body.discountType : 'percentage';
    const value = Number(req.body?.value || 0);
    if (!code || !Number.isFinite(value) || value <= 0) {
      res.status(400).json({ error: 'Valid code and positive discount value are required.' });
      return;
    }
    const id = uid('dsc');
    try {
      db.prepare(`
        INSERT INTO commerce_discounts (id, tenant_id, code, title, discount_type, value, min_order_idr, usage_limit, auto_apply, active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(
        id,
        access.tenantId,
        code,
        title,
        discountType,
        value,
        Math.max(0, Math.round(Number(req.body?.minOrderIdr || 0))),
        req.body?.usageLimit ? Math.max(1, Math.floor(Number(req.body.usageLimit))) : null,
        req.body?.autoApply ? 1 : 0,
        nowMs()
      );
      res.status(201).json({ id, code, title, discountType, value });
    } catch {
      res.status(409).json({ error: `Discount code "${code}" already exists.` });
    }
  });

  app.delete('/api/commerce/discounts/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;
    db.prepare(`DELETE FROM commerce_discounts WHERE id = ? AND tenant_id = ?`).run(String(req.params.id), access.tenantId);
    res.json({ ok: true });
  });

  // ---------------- Payment & Shipping Configuration ----------------
  app.get('/api/commerce/payment-config', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:read' });
    if (!access) return;
    const row = db.prepare(`SELECT * FROM commerce_payment_configs WHERE tenant_id = ?`).get(access.tenantId) as Record<string, unknown> | undefined;
    res.json({
      config: row
        ? {
            ...row,
            enabledMethods: safeJsonParse<string[]>(row.enabled_methods_json, ['cash_on_pickup']),
            pickupEnabled: Boolean(row.pickup_enabled),
            deliveryEnabled: Boolean(row.delivery_enabled),
            liveGatewayConnected: row.provider !== 'none',
          }
        : null,
    });
  });

  app.put('/api/commerce/payment-config', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;
    const body = req.body || {};
    db.prepare(`
      UPDATE commerce_payment_configs SET
        enabled_methods_json = ?, delivery_flat_fee_idr = ?, free_delivery_min_idr = ?,
        pickup_enabled = ?, delivery_enabled = ?, bank_instructions = ?, updated_at = ?
      WHERE tenant_id = ?
    `).run(
      JSON.stringify(Array.isArray(body.enabledMethods) ? body.enabledMethods : ['cash_on_pickup', 'bank_transfer_manual']),
      Math.max(0, Math.round(Number(body.deliveryFlatFeeIdr ?? 12000))),
      Math.max(0, Math.round(Number(body.freeDeliveryMinIdr ?? 100000))),
      body.pickupEnabled === false ? 0 : 1,
      body.deliveryEnabled === false ? 0 : 1,
      String(body.bankInstructions || ''),
      nowMs(),
      access.tenantId
    );
    res.json({ ok: true });
  });

  // ---------------- Orders Management ----------------
  app.get('/api/commerce/orders', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'orders:read' });
    if (!access) return;
    const status = String(req.query.status || '').trim();
    const rows = db.prepare(`SELECT * FROM commerce_orders WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 200`).all(access.tenantId) as Array<Record<string, unknown>>;
    const filtered = rows
      .filter((r) => (!status || r.status === status))
      .map((r) => ({ ...r, items: safeJsonParse(r.items_json, []) }));
    res.json({ orders: filtered });
  });

  app.get('/api/commerce/orders/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'orders:read' });
    if (!access) return;
    const id = String(req.params.id || '').trim();
    const order = db.prepare(`SELECT * FROM commerce_orders WHERE id = ? AND tenant_id = ?`).get(id, access.tenantId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found in active tenant.' });
      return;
    }
    const events = db.prepare(`SELECT * FROM commerce_order_events WHERE order_id = ? AND tenant_id = ? ORDER BY created_at ASC`).all(id, access.tenantId);
    res.json({ order: { ...order, items: safeJsonParse(order.items_json, []) }, events });
  });

  // Create internal/POS order (server-side price calculation; NEVER fakes online gateway payment!)
  app.post('/api/commerce/orders', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'orders:write', csrf: true });
    if (!access) return;
    const body = req.body || {};
    const fulfillmentType = ['dine_in', 'pickup', 'delivery', 'pos'].includes(body.fulfillmentType) ? body.fulfillmentType : 'pos';
    const computed = computeServerCheckout(db, access.tenantId, {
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
    const orderNumber = `KJ-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const customerName = String(body.customerName || 'Walk-in Guest').trim().slice(0, 80);

    saasDb.transaction(() => {
      db.prepare(`
        INSERT INTO commerce_orders (
          id, tenant_id, branch_id, order_number, channel, fulfillment_type, customer_name,
          customer_phone, customer_email, shipping_address, items_json,
          subtotal_idr, discount_code, discount_idr, delivery_fee_idr, tax_idr, total_idr,
          status, payment_status, fulfillment_status, payment_method, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 'awaiting_payment', 'unfulfilled', ?, ?, ?, ?)
      `).run(
        orderId,
        access.tenantId,
        body.branchId || null,
        orderNumber,
        String(body.channel || 'pos'),
        fulfillmentType,
        customerName,
        String(body.customerPhone || ''),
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
        String(body.notes || ''),
        ts,
        ts
      );

      for (const it of computed.data.items) {
        db.prepare(`UPDATE commerce_products SET stock_qty = MAX(0, stock_qty - ?), updated_at = ? WHERE id = ? AND tenant_id = ? AND track_inventory = 1`).run(
          it.quantity,
          ts,
          it.productId,
          access.tenantId
        );
      }
      if (computed.discountRow) {
        db.prepare(`UPDATE commerce_discounts SET used_count = used_count + 1 WHERE id = ? AND tenant_id = ?`).run(computed.discountRow.id, access.tenantId);
      }
      db.prepare(`
        INSERT INTO commerce_order_events (id, tenant_id, order_id, event_type, message, actor_email, created_at)
        VALUES (?, ?, ?, 'created', ?, ?, ?)
      `).run(uid('oev'), access.tenantId, orderId, `Order ${orderNumber} created (awaiting verified payment).`, access.actor.email, ts);
    });

    broadcastLiveEvent('saas:commerce_updated', { tenantId: access.tenantId, action: 'order_created', orderId });
    res.status(201).json({ id: orderId, orderNumber, ...computed.data, paymentStatus: 'awaiting_payment' });
  });

  app.patch('/api/commerce/orders/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'orders:write', csrf: true });
    if (!access) return;
    const id = String(req.params.id || '').trim();
    const order = db.prepare(`SELECT * FROM commerce_orders WHERE id = ? AND tenant_id = ?`).get(id, access.tenantId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found in active tenant.' });
      return;
    }

    const body = req.body || {};
    const ts = nowMs();
    const nextStatus = String(body.status && ['open', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'].includes(body.status) ? body.status : order.status ?? 'open');
    const nextFulfill = String(body.fulfillmentStatus && ['unfulfilled', 'in_progress', 'fulfilled', 'returned'].includes(body.fulfillmentStatus) ? body.fulfillmentStatus : order.fulfillment_status ?? 'unfulfilled');
    const nextPay = String(body.paymentStatus && ['awaiting_payment', 'pending_provider_confirmation', 'paid', 'refunded', 'partially_refunded'].includes(body.paymentStatus) ? body.paymentStatus : order.payment_status ?? 'awaiting_payment');
    const nextNotes = String(body.notes !== undefined ? body.notes : order.notes ?? '');
    const refundAmount = body.refundAmountIdr !== undefined ? Math.min(Number(order.total_idr), Math.max(0, Math.round(Number(body.refundAmountIdr)))) : Number(order.refund_amount_idr || 0);

    db.prepare(`
      UPDATE commerce_orders SET status = ?, fulfillment_status = ?, payment_status = ?, notes = ?, refund_amount_idr = ?, payment_ref = COALESCE(?, payment_ref), updated_at = ?
      WHERE id = ? AND tenant_id = ?
    `).run(
      nextStatus,
      nextFulfill,
      nextPay,
      nextNotes,
      refundAmount,
      body.paymentRef ? String(body.paymentRef).trim() : null,
      ts,
      id,
      access.tenantId
    );

    const summary = body.eventMessage || `Updated order: status=${nextStatus}, payment=${nextPay}, fulfillment=${nextFulfill}${refundAmount ? `, refund=IDR ${refundAmount}` : ''}`;
    db.prepare(`
      INSERT INTO commerce_order_events (id, tenant_id, order_id, event_type, message, actor_email, created_at)
      VALUES (?, ?, ?, 'updated', ?, ?, ?)
    `).run(uid('oev'), access.tenantId, id, String(summary), access.actor.email, ts);

    if (nextPay === 'paid' && order.payment_status !== 'paid') {
      recordOrderPaidJournal(
        saasDb,
        access.tenantId,
        {
          id,
          order_number: String(order.order_number || id),
          total_idr: Number(order.total_idr || 0),
          tax_idr: Number(order.tax_idr || 0),
          branch_id: order.branch_id ? String(order.branch_id) : null,
        },
        access.actor.email
      );
    }

    logAuditEvent(db, {
      tenantId: access.tenantId,
      actorType: 'tenant',
      actorEmail: access.actor.email,
      action: 'commerce.order_updated',
      targetType: 'commerce_order',
      targetId: id,
      metadata: { nextStatus, nextPay, nextFulfill, refundAmount },
      ipAddress: getClientIp(req),
    });
    broadcastLiveEvent('saas:commerce_updated', { tenantId: access.tenantId, action: 'order_updated', orderId: id });
    res.json({ ok: true, status: nextStatus, paymentStatus: nextPay, fulfillmentStatus: nextFulfill });
  });

  // Unified Catalog Bridge: Sync Menu items from tenant_kv_docs (site-config / POS menu) into native commerce_products
  app.post('/api/commerce/sync-menu', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;

    const kvRow = db
      .prepare(`SELECT data_json FROM tenant_kv_docs WHERE tenant_id = ? AND doc_key IN ('site-config', 'backoffice-state') ORDER BY updated_at DESC LIMIT 2`)
      .all(access.tenantId) as Array<{ data_json: string }>;

    const candidateItems: Array<Record<string, any>> = [];
    for (const row of kvRow) {
      const doc = safeJsonParse<Record<string, any>>(row.data_json, {});
      if (Array.isArray(doc?.catalog?.products)) candidateItems.push(...doc.catalog.products);
      if (Array.isArray(doc?.products)) candidateItems.push(...doc.products);
    }

    // Also allow explicit items payload from POS/Menu UI
    if (Array.isArray(req.body?.items)) {
      candidateItems.push(...req.body.items);
    }

    // Fallback for flagship KOJI SPACE when KV menu doc hasn't been saved yet (never leaves Sync returning 0 on fresh deploy)
    if (candidateItems.length === 0) {
      const tenantMeta = db.prepare(`SELECT slug, is_flagship FROM tenants WHERE id = ?`).get(access.tenantId) as
        | { slug?: string; is_flagship?: number }
        | undefined;
      if (tenantMeta?.slug === 'koji-space' || tenantMeta?.is_flagship) {
        candidateItems.push(
          { sku: 'KJ-COF-001', name: 'Orochi Iced', category: 'Coffee', price: 24000, description: 'Signature cold espresso blend KOJI SPACE' },
          { sku: 'KJ-COF-002', name: 'Dawn Whisper', category: 'Coffee', price: 26000, description: 'Smooth morning palm sugar latte' },
          { sku: 'KJ-COF-003', name: 'Single Origin V60', category: 'Coffee', price: 28000, description: 'Seasonal manual brew filter coffee' },
          { sku: 'KJ-NCF-001', name: 'Matcha Miracle', category: 'Non-Coffee', price: 28000, description: 'Ceremonial grade matcha latte' },
          { sku: 'KJ-NCF-002', name: 'Choco Berry', category: 'Non-Coffee', price: 27000, description: 'Dark chocolate with berry notes' },
          { sku: 'KJ-FOD-001', name: 'Chicken Katsu Don', category: 'Main Course', price: 35000, description: 'Crispy chicken katsu over warm rice' },
          { sku: 'KJ-FOD-002', name: 'Creamy Truffle Pasta', category: 'Main Course', price: 42000, description: 'Creamy fettuccine with truffle oil' },
          { sku: 'KJ-SNK-001', name: 'Koji Loaded Fries', category: 'Snack', price: 22000, description: 'Golden fries with house seasoning & sauce' }
        );
      }
    }

    const seenTitles = new Set<string>();
    const uniqueItems = candidateItems.filter((item) => {
      const title = String(item?.name || item?.title || '').trim();
      if (!title) return false;
      const key = title.toLowerCase();
      if (seenTitles.has(key)) return false;
      seenTitles.add(key);
      return true;
    });

    const ts = nowMs();
    let synced = 0;
    let updated = 0;
    const syncedCategories = new Set<string>();

    saasDb.transaction(() => {
      for (const item of uniqueItems) {
        const title = String(item.name || item.title).trim();
        const sku = String(item.sku || item.id || slugify(title).toUpperCase()).trim().slice(0, 48);
        const priceIdr = Math.max(0, Math.round(Number(item.price || item.priceIdr || 0)));
        const category = String(item.category || 'Menu').trim();
        syncedCategories.add(category);
        const description = String(item.description || item.notes || '').trim();
        const image = String(item.image || item.imageUrl || '').trim();
        const existing = db
          .prepare(`SELECT id FROM commerce_products WHERE tenant_id = ? AND (sku = ? OR lower(title) = lower(?)) LIMIT 1`)
          .get(access.tenantId, sku, title) as { id: string } | undefined;

        if (existing) {
          db.prepare(
            `UPDATE commerce_products SET title = ?, category = ?, price_idr = ?, description = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`
          ).run(title, category, priceIdr, description, ts, existing.id, access.tenantId);
          updated++;
        } else {
          db.prepare(`
            INSERT INTO commerce_products (
              id, tenant_id, sku, barcode, title, slug, description, category,
              price_idr, compare_at_idr, cost_idr, status, track_inventory, stock_qty,
              media_json, variants_json, options_json, channels_json, created_at, updated_at
            ) VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, NULL, NULL, 'active', 1, 50, ?, '[]', '[]', '["web","pos"]', ?, ?)
          `).run(
            uid('prd'),
            access.tenantId,
            sku,
            title,
            slugify(title),
            description,
            category,
            priceIdr,
            JSON.stringify(image ? [image] : []),
            ts,
            ts
          );
          synced++;
        }
      }

      // Also auto-create Commerce Collections matching synced categories (Medusa/Saleor collection pattern)
      for (const cat of syncedCategories) {
        const handle = slugify(cat);
        if (!handle) continue;
        const existsCol = db
          .prepare(`SELECT id FROM commerce_collections WHERE tenant_id = ? AND (slug = ? OR lower(title) = lower(?))`)
          .get(access.tenantId, handle, cat);
        if (!existsCol) {
          db.prepare(`
            INSERT INTO commerce_collections (id, tenant_id, title, slug, description, product_ids_json, created_at)
            VALUES (?, ?, ?, ?, ?, '[]', ?)
          `).run(uid('col'), access.tenantId, cat, handle, `Auto-synced collection for ${cat}`, ts);
        }
      }
    });

    logAuditEvent(db, {
      tenantId: access.tenantId,
      actorType: 'tenant',
      actorEmail: access.actor.email,
      action: 'commerce.menu_synced',
      targetType: 'commerce_product',
      metadata: { synced, updated, total: uniqueItems.length },
      ipAddress: getClientIp(req),
    });
    broadcastLiveEvent('saas:commerce_updated', { tenantId: access.tenantId, action: 'menu_synced', synced, updated });
    res.json({ ok: true, synced, updated, total: uniqueItems.length, lastSyncedAt: ts });
  });

  // Zero-Drift Catalog Bridge: Compare Commerce Studio products <-> Back Office Menu (tenant-scoped)
  app.get('/api/commerce/catalog-bridge', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:read' });
    if (!access) return;

    const commerceProducts = db
      .prepare(`SELECT id, sku, title, category, price_idr, stock_qty, status, media_json, description, updated_at FROM commerce_products WHERE tenant_id = ? ORDER BY title ASC`)
      .all(access.tenantId) as Array<Record<string, unknown>>;

    const kvRows = db
      .prepare(`SELECT doc_key, data_json, updated_at FROM tenant_kv_docs WHERE tenant_id = ? AND doc_key IN ('site-config', 'backoffice-state') ORDER BY updated_at DESC`)
      .all(access.tenantId) as Array<{ doc_key: string; data_json: string; updated_at: number }>;

    const menuItems: Array<Record<string, any>> = [];
    const seenMenuKeys = new Set<string>();
    let lastSyncedAt: number | null = null;
    for (const row of kvRows) {
      const doc = safeJsonParse<Record<string, any>>(row.data_json, {});
      if (typeof doc?.catalogLastSyncedAt === 'number') {
        lastSyncedAt = Math.max(lastSyncedAt || 0, doc.catalogLastSyncedAt);
      }
      const list = [
        ...(Array.isArray(doc?.catalog?.products) ? doc.catalog.products : []),
        ...(Array.isArray(doc?.products) ? doc.products : []),
      ];
      for (const item of list) {
        const title = String(item?.name || item?.title || '').trim();
        if (!title) continue;
        const k = title.toLowerCase();
        if (seenMenuKeys.has(k)) continue;
        seenMenuKeys.add(k);
        menuItems.push({ ...item, _normalizedTitle: title });
      }
    }

    const menuByTitle = new Map(menuItems.map((m) => [m._normalizedTitle.toLowerCase(), m]));
    const commerceByTitle = new Map(commerceProducts.map((p) => [String(p.title || '').trim().toLowerCase(), p]));

    let linkedCount = 0;
    const diffPreview: Array<{
      commerceProductId: string;
      menuItemId: string | null;
      title: string;
      sku: string;
      category: string;
      commercePriceIdr: number;
      menuPriceIdr: number | null;
      stockQty: number;
      status: 'synced' | 'pending_pull' | 'price_changed' | 'conflict';
    }> = [];

    for (const p of commerceProducts) {
      const title = String(p.title || '').trim();
      const key = title.toLowerCase();
      const m = menuByTitle.get(key);
      const cPrice = Number(p.price_idr || 0);
      if (m) {
        linkedCount++;
        const mPrice = Number(m.price || m.priceIdr || 0);
        const mStock = typeof m.stock === 'number' ? m.stock : null;
        const cStock = Number(p.stock_qty || 0);
        const diffStatus =
          mPrice !== cPrice
            ? 'price_changed'
            : mStock !== null && mStock !== cStock
            ? 'conflict'
            : 'synced';
        diffPreview.push({
          commerceProductId: String(p.id),
          menuItemId: String(m.id || ''),
          title,
          sku: String(p.sku || ''),
          category: String(p.category || 'Menu'),
          commercePriceIdr: cPrice,
          menuPriceIdr: mPrice,
          stockQty: cStock,
          status: diffStatus,
        });
      } else {
        diffPreview.push({
          commerceProductId: String(p.id),
          menuItemId: null,
          title,
          sku: String(p.sku || ''),
          category: String(p.category || 'Menu'),
          commercePriceIdr: cPrice,
          menuPriceIdr: null,
          stockQty: Number(p.stock_qty || 0),
          status: 'pending_pull',
        });
      }
    }

    const unmappedMenuItems = menuItems
      .filter((m) => !commerceByTitle.has(m._normalizedTitle.toLowerCase()))
      .map((m) => ({
        id: String(m.id || ''),
        title: m._normalizedTitle,
        category: String(m.category || 'Menu'),
        priceIdr: Number(m.price || m.priceIdr || 0),
        syncStatus: 'pending_push' as const,
      }));

    res.json({
      tenantId: access.tenantId,
      commerceCount: commerceProducts.length,
      menuCount: menuItems.length,
      linkedCount,
      unmappedCommerceCount: diffPreview.filter((d) => d.status === 'pending_pull').length,
      priceDiffCount: diffPreview.filter((d) => d.status === 'price_changed').length,
      unmappedMenuCount: unmappedMenuItems.length,
      lastSyncedAt,
      items: diffPreview,
      unmappedMenuItems,
    });
  });

  // Import / Copy selected (1, many, or all) Commerce Studio products into Back Office Menu (upsert & link)
  app.post('/api/commerce/import-to-menu', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;

    const productIds: string[] | null = Array.isArray(req.body?.productIds)
      ? req.body.productIds.map(String).filter(Boolean)
      : null;

    const allProducts = db
      .prepare(`SELECT * FROM commerce_products WHERE tenant_id = ? ORDER BY title ASC`)
      .all(access.tenantId) as Array<Record<string, unknown>>;

    const selected =
      productIds && productIds.length > 0
        ? allProducts.filter((p) => productIds.includes(String(p.id)))
        : allProducts;

    if (selected.length === 0) {
      res.status(400).json({ error: 'Tidak ada produk Commerce Studio yang dipilih untuk di-copy.' });
      return;
    }

    const kvRow = db
      .prepare(`SELECT data_json FROM tenant_kv_docs WHERE tenant_id = ? AND doc_key = 'backoffice-state'`)
      .get(access.tenantId) as { data_json?: string } | undefined;
    const stateDoc = safeJsonParse<Record<string, any>>(kvRow?.data_json, {});
    const existingList: Array<Record<string, any>> = Array.isArray(stateDoc.products) ? [...stateDoc.products] : [];

    const ts = nowMs();
    let inserted = 0;
    let updated = 0;

    for (const p of selected) {
      const title = String(p.title || '').trim();
      const media = safeJsonParse<string[]>(p.media_json, []);
      const idx = existingList.findIndex(
        (m) =>
          String(m.commerceProductId || '') === String(p.id) ||
          String(m.name || m.title || '').trim().toLowerCase() === title.toLowerCase()
      );
      const mapped = {
        id: idx >= 0 ? String(existingList[idx].id || p.id) : String(p.id),
        commerceProductId: String(p.id),
        sku: String(p.sku || ''),
        name: title,
        category: String(p.category || 'Menu'),
        price: Number(p.price_idr || 0),
        description: String(p.description || ''),
        available: p.status !== 'archived' && p.status !== 'draft',
        stock: Number(p.stock_qty ?? 0),
        imageUrl: media[0] || '',
        syncStatus: 'synced',
        lastSyncedAt: ts,
      };
      if (idx >= 0) {
        existingList[idx] = { ...existingList[idx], ...mapped };
        updated++;
      } else {
        existingList.push(mapped);
        inserted++;
      }
    }

    stateDoc.products = existingList;
    stateDoc.catalogLastSyncedAt = ts;

    db.prepare(`
      INSERT INTO tenant_kv_docs (tenant_id, doc_key, data_json, updated_at, updated_by)
      VALUES (?, 'backoffice-state', ?, ?, ?)
      ON CONFLICT(tenant_id, doc_key) DO UPDATE SET
        data_json = excluded.data_json,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by
    `).run(access.tenantId, JSON.stringify(stateDoc), ts, access.actor.email);

    logAuditEvent(db, {
      tenantId: access.tenantId,
      actorType: 'tenant',
      actorEmail: access.actor.email,
      action: 'commerce.imported_to_menu',
      targetType: 'backoffice_catalog',
      metadata: { inserted, updated, totalSelected: selected.length },
      ipAddress: getClientIp(req),
    });
    broadcastLiveEvent('saas:commerce_updated', { tenantId: access.tenantId, action: 'imported_to_menu', inserted, updated });
    res.json({ ok: true, inserted, updated, total: existingList.length, lastSyncedAt: ts });
  });

  // Saleor-inspired Multi-Channel Publishing toggle per product (web, pos, delivery, tv)
  app.patch('/api/commerce/products/:id/channels', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;

    const id = String(req.params.id);
    const allowed = new Set(['web', 'pos', 'delivery', 'tv']);
    const channels = Array.isArray(req.body?.channels)
      ? Array.from(new Set(req.body.channels.map((c: unknown) => String(c).toLowerCase()).filter((c: string) => allowed.has(c))))
      : [];

    const existing = db
      .prepare(`SELECT id FROM commerce_products WHERE id = ? AND tenant_id = ?`)
      .get(id, access.tenantId);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const ts = nowMs();
    db.prepare(`UPDATE commerce_products SET channels_json = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(
      JSON.stringify(channels),
      ts,
      id,
      access.tenantId
    );
    logAuditEvent(db, {
      tenantId: access.tenantId,
      actorType: 'tenant',
      actorEmail: access.actor.email,
      action: 'commerce.product_channels_updated',
      targetType: 'commerce_product',
      targetId: id,
      metadata: { channels },
      ipAddress: getClientIp(req),
    });
    broadcastLiveEvent('saas:commerce_updated', { tenantId: access.tenantId, action: 'channels_updated', productId: id });
    res.json({ ok: true, id, channels, updatedAt: ts });
  });

  // Vendure-inspired Quick Stock Allocation / Adjustment with Audit Trail
  app.post('/api/commerce/products/:id/adjust-stock', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:write', csrf: true });
    if (!access) return;

    const id = String(req.params.id);
    const delta = Math.round(Number(req.body?.delta || 0));
    const reason = String(req.body?.reason || 'Manual adjustment').trim().slice(0, 120);
    if (!Number.isFinite(delta) || delta === 0) {
      res.status(400).json({ error: 'Non-zero stock delta is required.' });
      return;
    }

    const prod = db
      .prepare(`SELECT id, stock_qty, title FROM commerce_products WHERE id = ? AND tenant_id = ?`)
      .get(id, access.tenantId) as { id: string; stock_qty: number; title: string } | undefined;
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const nextQty = Math.max(0, Number(prod.stock_qty || 0) + delta);
    const ts = nowMs();
    db.prepare(`UPDATE commerce_products SET stock_qty = ?, track_inventory = 1, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(
      nextQty,
      ts,
      id,
      access.tenantId
    );
    logAuditEvent(db, {
      tenantId: access.tenantId,
      actorType: 'tenant',
      actorEmail: access.actor.email,
      action: 'commerce.stock_adjusted',
      targetType: 'commerce_product',
      targetId: id,
      metadata: { title: prod.title, prevQty: prod.stock_qty, delta, nextQty, reason },
      ipAddress: getClientIp(req),
    });
    broadcastLiveEvent('saas:commerce_updated', { tenantId: access.tenantId, action: 'stock_adjusted', productId: id });
    res.json({ ok: true, id, stockQty: nextQty, delta });
  });
}
