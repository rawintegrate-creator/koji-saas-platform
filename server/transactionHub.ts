import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { broadcastLiveEvent } from './liveHub';
import { postBalancedJournalEntry, type JournalLineInput } from './referenceAdaptations';
import { nowMs, safeJsonParse, uid, type SaasDb } from './saasDb';
import { getClientIp, logAuditEvent, type createTenantContextResolver } from './tenantContext';

type TenantContextResolver = ReturnType<typeof createTenantContextResolver>;

export const UNIFIED_ORDER_EVENT_TYPES = [
  'commerce_order.created',
  'commerce_order.confirmed',
  'payment.pending',
  'payment.succeeded',
  'payment.failed',
  'order.accepted',
  'order.preparing',
  'order.ready',
  'order.completed',
  'order.cancelled',
  'order.refunded',
  'pos_order.created',
  'pos_order.completed',
] as const;

export type UnifiedOrderEventType = (typeof UNIFIED_ORDER_EVENT_TYPES)[number];

export interface OutboxEventRecord {
  event_id: string;
  tenant_id: string;
  branch_id: string | null;
  aggregate_id: string;
  event_type: UnifiedOrderEventType;
  occurred_at: number;
  correlation_id: string;
  idempotency_key: string;
  schema_version: string;
  actor_json: string;
  payload_json: string;
  status: 'pending' | 'processing' | 'delivered' | 'failed' | 'dead_letter';
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  processed_at: number | null;
}

export interface OutboxEmitInput {
  tenantId: string;
  branchId?: string | null;
  aggregateId: string;
  eventType: UnifiedOrderEventType;
  correlationId?: string;
  idempotencyKey: string;
  actor?: { type: 'system' | 'tenant' | 'customer' | 'platform' | 'webhook'; id: string };
  payload: Record<string, unknown>;
  schemaVersion?: string;
  maxAttempts?: number;
}

export function ensureTransactionHubTables(saasDb: SaasDb): void {
  saasDb.db.exec(`
    -- Phase 2: Transactional Outbox & Delivery Tracking
    CREATE TABLE IF NOT EXISTS domain_outbox_events (
      event_id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      aggregate_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      occurred_at INTEGER NOT NULL,
      correlation_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      schema_version TEXT NOT NULL DEFAULT '1.0',
      actor_json TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending','processing','delivered','failed','dead_letter')) DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      last_error TEXT,
      processed_at INTEGER,
      UNIQUE (tenant_id, idempotency_key),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS domain_event_deliveries (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      tenant_id TEXT NOT NULL,
      subscriber_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('delivered','skipped','failed')),
      error_message TEXT,
      attempts INTEGER NOT NULL DEFAULT 1,
      delivered_at INTEGER NOT NULL,
      UNIQUE (event_id, subscriber_name),
      FOREIGN KEY (event_id) REFERENCES domain_outbox_events(event_id) ON DELETE CASCADE
    );

    -- Phase 3: Unified Operational KDS Tickets (Commerce Web + POS)
    CREATE TABLE IF NOT EXISTS kds_tickets (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      origin_type TEXT NOT NULL CHECK (origin_type IN ('commerce_web','pos')),
      origin_order_id TEXT NOT NULL,
      order_number TEXT NOT NULL,
      fulfillment_type TEXT NOT NULL DEFAULT 'pickup',
      station TEXT NOT NULL DEFAULT 'main',
      status TEXT NOT NULL CHECK (status IN ('queued','preparing','ready','fulfilled','cancelled')) DEFAULT 'queued',
      payment_status TEXT NOT NULL DEFAULT 'awaiting_payment',
      customer_name TEXT NOT NULL DEFAULT 'Guest',
      items_json TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL CHECK (priority IN ('normal','high','rush')) DEFAULT 'normal',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, origin_type, origin_order_id),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    -- Phase 4: POS Split / Partial Tenders
    CREATE TABLE IF NOT EXISTS pos_order_tenders (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      order_id TEXT NOT NULL,
      order_number TEXT NOT NULL,
      tender_method TEXT NOT NULL CHECK (tender_method IN ('cash','card','transfer','qris','wallet','other')),
      amount_idr INTEGER NOT NULL,
      reference TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    -- Phase 5: Ingredients, Versioned Recipes/BOM & Idempotent Deduction Ledger
    CREATE TABLE IF NOT EXISTS inventory_ingredients (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      sku TEXT NOT NULL,
      name TEXT NOT NULL,
      base_unit TEXT NOT NULL CHECK (base_unit IN ('g','kg','ml','l','pcs')),
      stock_qty REAL NOT NULL DEFAULT 0,
      unit_cost_idr INTEGER NOT NULL DEFAULT 0,
      low_stock_threshold REAL NOT NULL DEFAULT 10,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, sku),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS recipe_versions (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      variant_label TEXT NOT NULL DEFAULT '',
      version INTEGER NOT NULL,
      yield_qty REAL NOT NULL DEFAULT 1,
      wastage_pct REAL NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      components_json TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE (tenant_id, product_id, variant_label, version),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bom_deduction_records (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      order_id TEXT NOT NULL,
      origin_type TEXT NOT NULL,
      recipe_version_id TEXT NOT NULL,
      ingredient_id TEXT NOT NULL,
      qty_deducted REAL NOT NULL,
      unit_cost_idr INTEGER NOT NULL DEFAULT 0,
      cogs_idr INTEGER NOT NULL DEFAULT 0,
      direction TEXT NOT NULL CHECK (direction IN ('deduct','reverse')),
      idempotency_key TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE (tenant_id, idempotency_key),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_outbox_tenant_status ON domain_outbox_events(tenant_id, status, occurred_at ASC);
    CREATE INDEX IF NOT EXISTS idx_kds_tenant_status ON kds_tickets(tenant_id, status, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_pos_tenders_order ON pos_order_tenders(tenant_id, order_id);
    CREATE INDEX IF NOT EXISTS idx_ingredients_tenant ON inventory_ingredients(tenant_id, stock_qty);
    CREATE INDEX IF NOT EXISTS idx_recipes_product ON recipe_versions(tenant_id, product_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_bom_order ON bom_deduction_records(tenant_id, order_id);
  `);
}

/**
 * Unit conversion between compatible metric units (g <-> kg, ml <-> l, pcs <-> pcs).
 */
export function convertIngredientUnit(qty: number, fromUnit: string, toUnit: string): number {
  const f = fromUnit.toLowerCase();
  const t = toUnit.toLowerCase();
  if (f === t) return qty;
  if (f === 'g' && t === 'kg') return qty / 1000;
  if (f === 'kg' && t === 'g') return qty * 1000;
  if (f === 'ml' && t === 'l') return qty / 1000;
  if (f === 'l' && t === 'ml') return qty * 1000;
  throw new Error(`Incompatible ingredient unit conversion: ${fromUnit} -> ${toUnit}`);
}

/**
 * Inserts a durable event into `domain_outbox_events` inside the caller's transaction boundary.
 * Duplicate `(tenant_id, idempotency_key)` is ignored deterministically.
 */
export function emitOutboxEvent(
  saasDb: SaasDb,
  input: OutboxEmitInput
): { eventId: string; duplicate: boolean } {
  ensureTransactionHubTables(saasDb);
  const { db } = saasDb;

  const existing = db
    .prepare(`SELECT event_id FROM domain_outbox_events WHERE tenant_id = ? AND idempotency_key = ?`)
    .get(input.tenantId, input.idempotencyKey) as { event_id: string } | undefined;

  if (existing) {
    return { eventId: existing.event_id, duplicate: true };
  }

  const eventId = uid('evt');
  const ts = nowMs();
  const correlationId = input.correlationId || uid('cor');
  db.prepare(`
    INSERT INTO domain_outbox_events (
      event_id, tenant_id, branch_id, aggregate_id, event_type, occurred_at,
      correlation_id, idempotency_key, schema_version, actor_json, payload_json, status, attempts, max_attempts
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?)
  `).run(
    eventId,
    input.tenantId,
    input.branchId ?? null,
    input.aggregateId,
    input.eventType,
    ts,
    correlationId,
    input.idempotencyKey,
    input.schemaVersion || '1.0',
    JSON.stringify(input.actor || { type: 'system', id: 'koji' }),
    JSON.stringify(input.payload || {}),
    Math.max(1, input.maxAttempts ?? 5)
  );

  return { eventId, duplicate: false };
}

/**
 * Deducts (or reverses) recipe/BOM ingredients idempotently for an order.
 * Returns total COGS computed from ingredient unit costs.
 */
export function applyOrderBomDeduction(
  saasDb: SaasDb,
  params: {
    tenantId: string;
    branchId?: string | null;
    orderId: string;
    originType: 'commerce_web' | 'pos';
    direction: 'deduct' | 'reverse';
    items: Array<{ productId: string; quantity: number; variantLabel?: string }>;
    actorEmail: string;
  }
): { totalCogsIdr: number; deductedLines: number; skippedLines: number } {
  ensureTransactionHubTables(saasDb);
  const { db } = saasDb;
  let totalCogsIdr = 0;
  let deductedLines = 0;
  let skippedLines = 0;
  const ts = nowMs();
  const sign = params.direction === 'deduct' ? -1 : 1;

  for (let i = 0; i < params.items.length; i++) {
    const it = params.items[i];
    const orderQty = Math.max(1, Number(it.quantity || 1));
    const variant = String(it.variantLabel || '').trim();

    // Find active recipe matching variant first, else default product recipe
    let recipe = variant
      ? (db
          .prepare(`SELECT * FROM recipe_versions WHERE tenant_id = ? AND product_id = ? AND variant_label = ? AND is_active = 1 ORDER BY version DESC LIMIT 1`)
          .get(params.tenantId, it.productId, variant) as Record<string, unknown> | undefined)
      : undefined;
    if (!recipe) {
      recipe = db
        .prepare(`SELECT * FROM recipe_versions WHERE tenant_id = ? AND product_id = ? AND variant_label = '' AND is_active = 1 ORDER BY version DESC LIMIT 1`)
        .get(params.tenantId, it.productId) as Record<string, unknown> | undefined;
    }
    if (!recipe) {
      skippedLines++;
      continue;
    }

    const yieldQty = Math.max(0.0001, Number(recipe.yield_qty || 1));
    const wastagePct = Math.max(0, Number(recipe.wastage_pct || 0));
    const components = safeJsonParse<Array<{ ingredientId: string; qty: number; unit: string }>>(recipe.components_json, []);

    for (const comp of components) {
      const idemKey = `${params.originType}:${params.orderId}:${i}:${comp.ingredientId}:${params.direction}`;
      const exists = db
        .prepare(`SELECT id FROM bom_deduction_records WHERE tenant_id = ? AND idempotency_key = ?`)
        .get(params.tenantId, idemKey);
      if (exists) {
        skippedLines++;
        continue;
      }

      const ing = db
        .prepare(`SELECT id, base_unit, stock_qty, unit_cost_idr FROM inventory_ingredients WHERE id = ? AND tenant_id = ?`)
        .get(comp.ingredientId, params.tenantId) as
        | { id: string; base_unit: string; stock_qty: number; unit_cost_idr: number }
        | undefined;
      if (!ing) {
        skippedLines++;
        continue;
      }

      const rawNeeded = (Number(comp.qty || 0) / yieldQty) * orderQty * (1 + wastagePct / 100);
      const qtyInBase = convertIngredientUnit(rawNeeded, comp.unit || ing.base_unit, ing.base_unit);
      const nextStock = Math.round((Number(ing.stock_qty) + sign * qtyInBase) * 10000) / 10000;
      const cogsIdr = Math.round(qtyInBase * Number(ing.unit_cost_idr || 0));

      db.prepare(`UPDATE inventory_ingredients SET stock_qty = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(
        nextStock,
        ts,
        ing.id,
        params.tenantId
      );
      db.prepare(`
        INSERT INTO bom_deduction_records (
          id, tenant_id, branch_id, order_id, origin_type, recipe_version_id, ingredient_id,
          qty_deducted, unit_cost_idr, cogs_idr, direction, idempotency_key, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uid('bom'),
        params.tenantId,
        params.branchId ?? null,
        params.orderId,
        params.originType,
        String(recipe.id),
        ing.id,
        qtyInBase,
        Number(ing.unit_cost_idr || 0),
        cogsIdr,
        params.direction,
        idemKey,
        ts
      );

      totalCogsIdr += cogsIdr;
      deductedLines++;
    }
  }

  return { totalCogsIdr, deductedLines, skippedLines };
}

/**
 * Ensures an idempotent KDS ticket exists for a commerce or POS order.
 */
export function upsertKdsTicket(
  saasDb: SaasDb,
  params: {
    tenantId: string;
    branchId?: string | null;
    originType: 'commerce_web' | 'pos';
    originOrderId: string;
    orderNumber: string;
    fulfillmentType?: string;
    station?: string;
    paymentStatus: string;
    customerName?: string;
    items: unknown[];
    notes?: string;
    priority?: 'normal' | 'high' | 'rush';
    status?: 'queued' | 'preparing' | 'ready' | 'fulfilled' | 'cancelled';
  }
): { ticketId: string; created: boolean } {
  ensureTransactionHubTables(saasDb);
  const { db } = saasDb;
  const ts = nowMs();

  const existing = db
    .prepare(`SELECT id, status FROM kds_tickets WHERE tenant_id = ? AND origin_type = ? AND origin_order_id = ?`)
    .get(params.tenantId, params.originType, params.originOrderId) as { id: string; status: string } | undefined;

  if (existing) {
    db.prepare(`UPDATE kds_tickets SET payment_status = ?, status = COALESCE(?, status), updated_at = ? WHERE id = ? AND tenant_id = ?`).run(
      params.paymentStatus,
      params.status ?? null,
      ts,
      existing.id,
      params.tenantId
    );
    return { ticketId: existing.id, created: false };
  }

  const ticketId = uid('kds');
  db.prepare(`
    INSERT INTO kds_tickets (
      id, tenant_id, branch_id, origin_type, origin_order_id, order_number,
      fulfillment_type, station, status, payment_status, customer_name,
      items_json, notes, priority, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    ticketId,
    params.tenantId,
    params.branchId ?? null,
    params.originType,
    params.originOrderId,
    params.orderNumber,
    params.fulfillmentType || 'pickup',
    params.station || 'main',
    params.status || 'queued',
    params.paymentStatus,
    params.customerName || 'Guest',
    JSON.stringify(params.items || []),
    params.notes || '',
    params.priority || 'normal',
    ts,
    ts
  );

  // Also mirror into legacy ops-orders doc so existing KOJI SPACE KDS board sees the ticket!
  try {
    const kv = db
      .prepare(`SELECT data_json FROM tenant_kv_docs WHERE tenant_id = ? AND doc_key = 'ops-orders'`)
      .get(params.tenantId) as { data_json: string } | undefined;
    const opsList = kv ? safeJsonParse<Array<Record<string, unknown>>>(kv.data_json, []) : [];
    const alreadyMirrored = opsList.some((o) => o.id === params.originOrderId || o.orderNumber === params.orderNumber);
    if (!alreadyMirrored && params.originType === 'commerce_web') {
      opsList.unshift({
        id: params.originOrderId,
        orderNumber: params.orderNumber,
        userId: 'commerce-web',
        customerName: params.customerName || 'Online Guest',
        customerPhone: '',
        orderType: params.fulfillmentType === 'delivery' ? 'Delivery' : 'Takeaway',
        orderChannel: 'Commerce Web',
        tableOrAddress: params.fulfillmentType || 'pickup',
        notes: params.notes || '',
        items: (params.items || []).map((it: any) => ({
          productId: it.productId,
          name: it.title || it.name,
          price: it.unitPriceIdr || it.price || 0,
          qty: it.quantity || it.qty || 1,
          variant: it.variantLabel,
        })),
        total: (params.items || []).reduce((s: number, it: any) => s + Number(it.lineTotalIdr || 0), 0),
        paymentStatus: params.paymentStatus,
        status: 'pending',
        posConfirmed: params.paymentStatus === 'paid',
        branchId: params.branchId || undefined,
        createdAt: ts,
        updatedAt: ts,
      });
      db.prepare(`
        INSERT INTO tenant_kv_docs (tenant_id, doc_key, data_json, updated_at, updated_by)
        VALUES (?, 'ops-orders', ?, ?, 'transaction_hub')
        ON CONFLICT(tenant_id, doc_key) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at
      `).run(params.tenantId, JSON.stringify(opsList), ts);
    }
  } catch {
    // Non-fatal mirror when legacy KV table isn't populated
  }

  return { ticketId, created: true };
}

/**
 * Posts a balanced double-entry journal for a completed POS order (supports split tenders, tax, discount, and COGS).
 * Never recognizes revenue for unpaid orders.
 */
export function postPosOrderCompletedJournal(
  saasDb: SaasDb,
  params: {
    tenantId: string;
    branchId?: string | null;
    orderId: string;
    orderNumber: string;
    subtotalIdr: number;
    discountIdr?: number;
    taxIdr?: number;
    totalIdr: number;
    cogsIdr?: number;
    tenders?: Array<{ method: string; amountIdr: number; reference?: string }>;
    actorEmail: string;
  }
): { entryId: string; duplicate: boolean } {
  const { db } = saasDb;
  const existing = db
    .prepare(`SELECT id FROM finance_journal_entries WHERE tenant_id = ? AND reference_type = 'pos_order_completed' AND reference_id = ?`)
    .get(params.tenantId, params.orderId) as { id: string } | undefined;
  if (existing) {
    return { entryId: existing.id, duplicate: true };
  }

  const totalIdr = Math.max(0, Math.round(params.totalIdr));
  const discountIdr = Math.max(0, Math.round(params.discountIdr || 0));
  const taxIdr = Math.max(0, Math.round(params.taxIdr || 0));
  const cogsIdr = Math.max(0, Math.round(params.cogsIdr || 0));

  if (Array.isArray(params.tenders) && params.tenders.length > 0) {
    const tenderSum = params.tenders.reduce((s, t) => s + Math.round(Number(t.amountIdr || 0)), 0);
    if (tenderSum !== totalIdr) {
      throw Object.assign(
        new Error(`Split tenders (${tenderSum}) must equal order total (${totalIdr}).`),
        { code: 'TENDER_TOTAL_MISMATCH' }
      );
    }
    const ts = nowMs();
    const insTender = db.prepare(`
      INSERT INTO pos_order_tenders (id, tenant_id, branch_id, order_id, order_number, tender_method, amount_idr, reference, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const t of params.tenders) {
      insTender.run(uid('tnd'), params.tenantId, params.branchId ?? null, params.orderId, params.orderNumber, t.method, Math.round(t.amountIdr), t.reference || '', ts);
    }
  }

  // Revenue before tax & before discount = totalIdr + discountIdr - taxIdr
  const grossRevenueIdr = Math.max(0, totalIdr + discountIdr - taxIdr);
  const lines: JournalLineInput[] = [
    { accountCode: '1000', debitIdr: totalIdr, creditIdr: 0 },
    { accountCode: '4000', debitIdr: 0, creditIdr: grossRevenueIdr },
  ];
  if (discountIdr > 0) {
    lines.push({ accountCode: '4100', debitIdr: discountIdr, creditIdr: 0 });
  }
  if (taxIdr > 0) {
    lines.push({ accountCode: '2100', debitIdr: 0, creditIdr: taxIdr });
  }
  if (cogsIdr > 0) {
    lines.push({ accountCode: '5000', debitIdr: cogsIdr, creditIdr: 0 });
    lines.push({ accountCode: '1300', debitIdr: 0, creditIdr: cogsIdr });
  }

  const posted = postBalancedJournalEntry(saasDb, {
    tenantId: params.tenantId,
    branchId: params.branchId ?? null,
    referenceType: 'pos_order_completed',
    referenceId: params.orderId,
    memo: `POS completed order ${params.orderNumber}`,
    postedBy: params.actorEmail,
    lines,
  });

  return { entryId: posted.entryId, duplicate: false };
}

/**
 * Reverses a previously posted POS journal entry on void/refund (idempotent).
 */
export function postPosOrderReversalJournal(
  saasDb: SaasDb,
  tenantId: string,
  orderId: string,
  reason: string,
  actorEmail: string
): { entryId: string | null; duplicate: boolean } {
  const { db } = saasDb;
  const existingRev = db
    .prepare(`SELECT id FROM finance_journal_entries WHERE tenant_id = ? AND reference_type = 'pos_order_reversal' AND reference_id = ?`)
    .get(tenantId, orderId) as { id: string } | undefined;
  if (existingRev) return { entryId: existingRev.id, duplicate: true };

  const orig = db
    .prepare(`SELECT id, branch_id, entry_number FROM finance_journal_entries WHERE tenant_id = ? AND reference_type = 'pos_order_completed' AND reference_id = ?`)
    .get(tenantId, orderId) as { id: string; branch_id: string | null; entry_number: string } | undefined;
  if (!orig) return { entryId: null, duplicate: false };

  const origLines = db
    .prepare(`SELECT account_id, debit_idr, credit_idr FROM finance_journal_lines WHERE tenant_id = ? AND entry_id = ?`)
    .all(tenantId, orig.id) as Array<{ account_id: string; debit_idr: number; credit_idr: number }>;

  const reversedLines: JournalLineInput[] = origLines.map((l) => ({
    accountId: l.account_id,
    debitIdr: Number(l.credit_idr || 0),
    creditIdr: Number(l.debit_idr || 0),
  }));

  const posted = postBalancedJournalEntry(saasDb, {
    tenantId,
    branchId: orig.branch_id,
    referenceType: 'pos_order_reversal',
    referenceId: orderId,
    memo: `Reversal of ${orig.entry_number}: ${reason || 'POS void/refund'}`,
    postedBy: actorEmail,
    lines: reversedLines,
  });

  return { entryId: posted.entryId, duplicate: false };
}

/**
 * Processes a single outbox event through tenant-isolated subscribers with retry/dead-letter handling.
 */
export function processOutboxEvent(
  saasDb: SaasDb,
  eventId: string,
  options?: { simulateFailure?: boolean }
): { status: string; deliveries: Array<{ subscriber: string; status: string }> } {
  const { db } = saasDb;
  const evt = db
    .prepare(`SELECT * FROM domain_outbox_events WHERE event_id = ?`)
    .get(eventId) as OutboxEventRecord | undefined;
  if (!evt) throw new Error(`Outbox event "${eventId}" not found.`);

  const payload = safeJsonParse<Record<string, unknown>>(evt.payload_json, {});
  const nextAttempts = Number(evt.attempts || 0) + 1;
  db.prepare(`UPDATE domain_outbox_events SET status = 'processing', attempts = ? WHERE event_id = ?`).run(nextAttempts, eventId);

  const runSubscriber = (name: string, fn: () => void): { subscriber: string; status: string } => {
    const prev = db
      .prepare(`SELECT status FROM domain_event_deliveries WHERE event_id = ? AND subscriber_name = ?`)
      .get(eventId, name) as { status: string } | undefined;
    if (prev?.status === 'delivered') {
      return { subscriber: name, status: 'skipped_already_delivered' };
    }
    try {
      if (options?.simulateFailure) {
        throw new Error('Simulated transient subscriber failure');
      }
      fn();
      db.prepare(`
        INSERT INTO domain_event_deliveries (id, event_id, tenant_id, subscriber_name, status, attempts, delivered_at)
        VALUES (?, ?, ?, ?, 'delivered', 1, ?)
        ON CONFLICT(event_id, subscriber_name) DO UPDATE SET status = 'delivered', attempts = attempts + 1, error_message = NULL, delivered_at = excluded.delivered_at
      `).run(uid('del'), eventId, evt.tenant_id, name, nowMs());
      return { subscriber: name, status: 'delivered' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      db.prepare(`
        INSERT INTO domain_event_deliveries (id, event_id, tenant_id, subscriber_name, status, error_message, attempts, delivered_at)
        VALUES (?, ?, ?, ?, 'failed', ?, 1, ?)
        ON CONFLICT(event_id, subscriber_name) DO UPDATE SET status = 'failed', error_message = excluded.error_message, attempts = attempts + 1, delivered_at = excluded.delivered_at
      `).run(uid('del'), eventId, evt.tenant_id, name, msg, nowMs());
      throw err;
    }
  };

  const deliveries: Array<{ subscriber: string; status: string }> = [];
  try {
    if (evt.event_type === 'payment.succeeded' || evt.event_type === 'order.accepted') {
      deliveries.push(
        runSubscriber('commerce_to_kds', () => {
          upsertKdsTicket(saasDb, {
            tenantId: evt.tenant_id,
            branchId: evt.branch_id,
            originType: payload.originType === 'pos' ? 'pos' : 'commerce_web',
            originOrderId: evt.aggregate_id,
            orderNumber: String(payload.orderNumber || evt.aggregate_id),
            fulfillmentType: String(payload.fulfillmentType || 'pickup'),
            paymentStatus: 'paid',
            customerName: String(payload.customerName || 'Guest'),
            items: Array.isArray(payload.items) ? payload.items : [],
            notes: String(payload.notes || ''),
          });
        })
      );
      if (Array.isArray(payload.items) && payload.items.length > 0) {
        deliveries.push(
          runSubscriber('bom_deduction', () => {
            applyOrderBomDeduction(saasDb, {
              tenantId: evt.tenant_id,
              branchId: evt.branch_id,
              orderId: evt.aggregate_id,
              originType: payload.originType === 'pos' ? 'pos' : 'commerce_web',
              direction: 'deduct',
              items: payload.items as Array<{ productId: string; quantity: number; variantLabel?: string }>,
              actorEmail: 'outbox:bom',
            });
          })
        );
      }
    } else if (evt.event_type === 'order.cancelled' || evt.event_type === 'order.refunded') {
      deliveries.push(
        runSubscriber('kds_cancel', () => {
          db.prepare(`UPDATE kds_tickets SET status = 'cancelled', updated_at = ? WHERE tenant_id = ? AND origin_order_id = ?`).run(
            nowMs(),
            evt.tenant_id,
            evt.aggregate_id
          );
        })
      );
    }

    db.prepare(`UPDATE domain_outbox_events SET status = 'delivered', last_error = NULL, processed_at = ? WHERE event_id = ?`).run(
      nowMs(),
      eventId
    );
    broadcastLiveEvent('orders:updated', { tenantId: evt.tenant_id, eventType: evt.event_type, aggregateId: evt.aggregate_id });
    return { status: 'delivered', deliveries };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const nextStatus = nextAttempts >= Number(evt.max_attempts || 5) ? 'dead_letter' : 'failed';
    db.prepare(`UPDATE domain_outbox_events SET status = ?, last_error = ? WHERE event_id = ?`).run(nextStatus, msg, eventId);
    return { status: nextStatus, deliveries };
  }
}

export function registerTransactionHubRoutes(
  app: Express,
  saasDb: SaasDb,
  ctx: TenantContextResolver
): void {
  ensureTransactionHubTables(saasDb);
  const { db } = saasDb;

  // Outbox observability & replay
  app.get('/api/transactions/outbox', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'audit:read' });
    if (!access) return;
    const statusFilter = String(req.query.status || '').trim();
    const events = statusFilter
      ? db.prepare(`SELECT * FROM domain_outbox_events WHERE tenant_id = ? AND status = ? ORDER BY occurred_at DESC LIMIT 100`).all(access.tenantId, statusFilter)
      : db.prepare(`SELECT * FROM domain_outbox_events WHERE tenant_id = ? ORDER BY occurred_at DESC LIMIT 100`).all(access.tenantId);
    res.json({ events });
  });

  app.post('/api/transactions/outbox/replay/:eventId', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'orders:write', csrf: true });
    if (!access) return;
    const eventId = String(req.params.eventId || '');
    const row = db
      .prepare(`SELECT event_id FROM domain_outbox_events WHERE event_id = ? AND tenant_id = ?`)
      .get(eventId, access.tenantId);
    if (!row) {
      res.status(404).json({ error: 'Outbox event not found in active tenant.' });
      return;
    }
    const result = processOutboxEvent(saasDb, eventId);
    res.json({ ok: true, eventId, ...result });
  });

  // KDS unified ticket queue
  app.get('/api/kds/tickets', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'orders:read' });
    if (!access) return;
    const statusFilter = String(req.query.status || '').trim();
    const branchFilter = String(req.query.branchId || req.headers['x-branch-id'] || '').trim();
    const rows = db
      .prepare(`SELECT * FROM kds_tickets WHERE tenant_id = ? ${statusFilter ? 'AND status = ?' : ''} ${branchFilter ? 'AND branch_id = ?' : ''} ORDER BY created_at DESC LIMIT 100`)
      .all(...[access.tenantId, ...(statusFilter ? [statusFilter] : []), ...(branchFilter ? [branchFilter] : [])]) as Array<Record<string, unknown>>;
    res.json({ tickets: rows.map((r) => ({ ...r, items: safeJsonParse(r.items_json, []) })) });
  });

  app.patch('/api/kds/tickets/:id/status', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'orders:write', csrf: true });
    if (!access) return;
    const id = String(req.params.id);
    const nextStatus = String(req.body?.status || '').trim();
    if (!['queued', 'preparing', 'ready', 'fulfilled', 'cancelled'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid KDS ticket status.' });
      return;
    }
    const ticket = db
      .prepare(`SELECT * FROM kds_tickets WHERE id = ? AND tenant_id = ?`)
      .get(id, access.tenantId) as Record<string, unknown> | undefined;
    if (!ticket) {
      res.status(404).json({ error: 'KDS ticket not found in active tenant.' });
      return;
    }
    db.prepare(`UPDATE kds_tickets SET status = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(nextStatus, nowMs(), id, access.tenantId);

    const eventMap: Record<string, UnifiedOrderEventType> = {
      preparing: 'order.preparing',
      ready: 'order.ready',
      fulfilled: 'order.completed',
      cancelled: 'order.cancelled',
    };
    if (eventMap[nextStatus]) {
      const evt = emitOutboxEvent(saasDb, {
        tenantId: access.tenantId,
        branchId: ticket.branch_id ? String(ticket.branch_id) : null,
        aggregateId: String(ticket.origin_order_id),
        eventType: eventMap[nextStatus],
        idempotencyKey: `kds:${id}:${nextStatus}`,
        actor: { type: 'tenant', id: access.actor.email },
        payload: { ticketId: id, orderNumber: ticket.order_number, status: nextStatus },
      });
      processOutboxEvent(saasDb, evt.eventId);
    }

    res.json({ ok: true, id, status: nextStatus });
  });

  // POS complete with split tenders + auto double-entry journal + BOM deduction
  app.post('/api/pos/orders/complete', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'orders:write', csrf: true });
    if (!access) return;
    const body = req.body || {};
    const orderId = String(body.orderId || uid('pos'));
    const orderNumber = String(body.orderNumber || orderId);
    const totalIdr = Math.max(0, Math.round(Number(body.totalIdr || 0)));
    const subtotalIdr = Math.max(0, Math.round(Number(body.subtotalIdr ?? totalIdr)));
    const discountIdr = Math.max(0, Math.round(Number(body.discountIdr || 0)));
    const taxIdr = Math.max(0, Math.round(Number(body.taxIdr || 0)));
    const tenders = Array.isArray(body.tenders) ? body.tenders : [];
    const items = Array.isArray(body.items) ? body.items : [];
    const branchId = body.branchId ? String(body.branchId) : null;

    if (totalIdr <= 0) {
      res.status(400).json({ error: 'Order total must be positive to complete POS sale.' });
      return;
    }

    try {
      const bom = applyOrderBomDeduction(saasDb, {
        tenantId: access.tenantId,
        branchId,
        orderId,
        originType: 'pos',
        direction: 'deduct',
        items,
        actorEmail: access.actor.email,
      });

      const journal = postPosOrderCompletedJournal(saasDb, {
        tenantId: access.tenantId,
        branchId,
        orderId,
        orderNumber,
        subtotalIdr,
        discountIdr,
        taxIdr,
        totalIdr,
        cogsIdr: bom.totalCogsIdr,
        tenders,
        actorEmail: access.actor.email,
      });

      const evt = emitOutboxEvent(saasDb, {
        tenantId: access.tenantId,
        branchId,
        aggregateId: orderId,
        eventType: 'pos_order.completed',
        idempotencyKey: `pos_order.completed:${orderId}`,
        actor: { type: 'tenant', id: access.actor.email },
        payload: { orderNumber, totalIdr, cogsIdr: bom.totalCogsIdr, tenders },
      });
      processOutboxEvent(saasDb, evt.eventId);

      logAuditEvent(db, {
        tenantId: access.tenantId,
        branchId,
        actorType: 'tenant',
        actorEmail: access.actor.email,
        action: 'pos.order_completed',
        targetType: 'pos_order',
        targetId: orderId,
        metadata: { orderNumber, totalIdr, cogsIdr: bom.totalCogsIdr, journalEntryId: journal.entryId },
        ipAddress: getClientIp(req),
      });

      res.status(201).json({ ok: true, orderId, orderNumber, journal, bom });
    } catch (err) {
      const code = (err as { code?: string }).code || 'POS_COMPLETE_ERROR';
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to complete POS order.', code });
    }
  });

  app.post('/api/pos/orders/:id/void', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:refund', csrf: true });
    if (!access) return;
    const orderId = String(req.params.id);
    const reason = String(req.body?.reason || 'POS void').slice(0, 200);
    const rev = postPosOrderReversalJournal(saasDb, access.tenantId, orderId, reason, access.actor.email);

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const bomRev = items.length > 0
      ? applyOrderBomDeduction(saasDb, {
          tenantId: access.tenantId,
          orderId,
          originType: 'pos',
          direction: 'reverse',
          items,
          actorEmail: access.actor.email,
        })
      : { totalCogsIdr: 0, deductedLines: 0, skippedLines: 0 };

    const evt = emitOutboxEvent(saasDb, {
      tenantId: access.tenantId,
      aggregateId: orderId,
      eventType: 'order.cancelled',
      idempotencyKey: `pos_order.void:${orderId}`,
      actor: { type: 'tenant', id: access.actor.email },
      payload: { reason },
    });
    processOutboxEvent(saasDb, evt.eventId);

    res.json({ ok: true, orderId, reversal: rev, bomReversed: bomRev });
  });

  // Ingredients & Versioned Recipes / BOM APIs
  app.get('/api/inventory/ingredients', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inventory:read' });
    if (!access) return;
    const ingredients = db
      .prepare(`SELECT * FROM inventory_ingredients WHERE tenant_id = ? ORDER BY name ASC`)
      .all(access.tenantId);
    res.json({ ingredients });
  });

  app.post('/api/inventory/ingredients', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inventory:write', csrf: true });
    if (!access) return;
    const sku = String(req.body?.sku || '').trim().toUpperCase().slice(0, 32);
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const baseUnit = String(req.body?.baseUnit || 'kg').trim().toLowerCase();
    if (!sku || !name || !['g', 'kg', 'ml', 'l', 'pcs'].includes(baseUnit)) {
      res.status(400).json({ error: 'Valid sku, name, and baseUnit (g|kg|ml|l|pcs) are required.' });
      return;
    }
    const id = uid('ing');
    try {
      db.prepare(`
        INSERT INTO inventory_ingredients (id, tenant_id, branch_id, sku, name, base_unit, stock_qty, unit_cost_idr, low_stock_threshold, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        access.tenantId,
        req.body?.branchId ? String(req.body.branchId) : null,
        sku,
        name,
        baseUnit,
        Number(req.body?.stockQty || 0),
        Math.max(0, Math.round(Number(req.body?.unitCostIdr || 0))),
        Number(req.body?.lowStockThreshold ?? 10),
        nowMs()
      );
      res.status(201).json({ id, sku, name, baseUnit });
    } catch {
      res.status(409).json({ error: `Ingredient SKU "${sku}" already exists.` });
    }
  });

  app.get('/api/inventory/low-stock-ingredients', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inventory:read' });
    if (!access) return;
    const rows = db
      .prepare(`SELECT * FROM inventory_ingredients WHERE tenant_id = ? AND stock_qty <= low_stock_threshold ORDER BY stock_qty ASC`)
      .all(access.tenantId);
    res.json({ lowStock: rows });
  });

  app.post('/api/recipes/versions', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inventory:write', csrf: true });
    if (!access) return;
    const productId = String(req.body?.productId || '').trim();
    const variantLabel = String(req.body?.variantLabel || '').trim();
    const components = Array.isArray(req.body?.components) ? req.body.components : [];
    if (!productId || components.length === 0) {
      res.status(400).json({ error: 'productId and non-empty components array are required.' });
      return;
    }

    const latest = db
      .prepare(`SELECT MAX(version) AS v FROM recipe_versions WHERE tenant_id = ? AND product_id = ? AND variant_label = ?`)
      .get(access.tenantId, productId, variantLabel) as { v: number | null };
    const nextVer = Number(latest?.v || 0) + 1;
    const id = uid('rcp');
    const ts = nowMs();

    saasDb.transaction(() => {
      db.prepare(`UPDATE recipe_versions SET is_active = 0 WHERE tenant_id = ? AND product_id = ? AND variant_label = ?`).run(
        access.tenantId,
        productId,
        variantLabel
      );
      db.prepare(`
        INSERT INTO recipe_versions (id, tenant_id, product_id, variant_label, version, yield_qty, wastage_pct, is_active, components_json, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
      `).run(
        id,
        access.tenantId,
        productId,
        variantLabel,
        nextVer,
        Math.max(0.0001, Number(req.body?.yieldQty || 1)),
        Math.max(0, Number(req.body?.wastagePct || 0)),
        JSON.stringify(components),
        access.actor.email,
        ts
      );
    });

    res.status(201).json({ id, productId, variantLabel, version: nextVer, active: true });
  });

  app.get('/api/recipes/versions', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inventory:read' });
    if (!access) return;
    const rows = db
      .prepare(`SELECT * FROM recipe_versions WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100`)
      .all(access.tenantId) as Array<Record<string, unknown>>;
    res.json({ recipes: rows.map((r) => ({ ...r, is_active: Boolean(r.is_active), components: safeJsonParse(r.components_json, []) })) });
  });
}
