import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { nowMs, safeJsonParse, uid, type SaasDb } from './saasDb';
import { getClientIp, logAuditEvent, type createTenantContextResolver } from './tenantContext';

type TenantContextResolver = ReturnType<typeof createTenantContextResolver>;

const DEFAULT_COA: Array<{ code: string; name: string; type: 'asset' | 'liability' | 'equity' | 'revenue' | 'cogs' | 'expense' }> = [
  { code: '1000', name: 'Cash & Bank', type: 'asset' },
  { code: '1200', name: 'Accounts Receivable', type: 'asset' },
  { code: '1300', name: 'Inventory Asset', type: 'asset' },
  { code: '2000', name: 'Accounts Payable', type: 'liability' },
  { code: '2100', name: 'Tax Payable', type: 'liability' },
  { code: '3000', name: 'Owner Equity', type: 'equity' },
  { code: '4000', name: 'F&B Sales Revenue', type: 'revenue' },
  { code: '4100', name: 'Sales Returns & Discounts', type: 'revenue' },
  { code: '5000', name: 'Cost of Goods Sold', type: 'cogs' },
  { code: '6000', name: 'Operating Expenses', type: 'expense' },
];

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function ensureReferenceAdaptationTables(saasDb: SaasDb): void {
  const { db } = saasDb;
  db.exec(`
    -- 1. Double-entry accounting (ERPNext workflow concept, native TS)
    CREATE TABLE IF NOT EXISTS finance_accounts (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      account_type TEXT NOT NULL CHECK (account_type IN ('asset','liability','equity','revenue','cogs','expense')),
      created_at INTEGER NOT NULL,
      UNIQUE (tenant_id, code),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS finance_journal_entries (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      entry_number TEXT NOT NULL,
      reference_type TEXT NOT NULL DEFAULT 'manual',
      reference_id TEXT,
      memo TEXT NOT NULL DEFAULT '',
      posted_by TEXT NOT NULL,
      posted_at INTEGER NOT NULL,
      UNIQUE (tenant_id, entry_number),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS finance_journal_lines (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      entry_id TEXT NOT NULL,
      account_id TEXT NOT NULL,
      debit_idr INTEGER NOT NULL DEFAULT 0,
      credit_idr INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (entry_id) REFERENCES finance_journal_entries(id) ON DELETE CASCADE,
      FOREIGN KEY (account_id) REFERENCES finance_accounts(id)
    );

    -- 2. Immutable inventory stock ledger & Medusa-inspired order returns
    CREATE TABLE IF NOT EXISTS inventory_stock_ledger (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      branch_id TEXT,
      product_id TEXT NOT NULL,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('in','out','sale','return','adjustment','waste','transfer')),
      qty_delta INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      unit_cost_idr INTEGER NOT NULL DEFAULT 0,
      reference_id TEXT,
      note TEXT NOT NULL DEFAULT '',
      actor_email TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS commerce_returns (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      return_type TEXT NOT NULL CHECK (return_type IN ('return','exchange')),
      items_json TEXT NOT NULL,
      refund_idr INTEGER NOT NULL DEFAULT 0,
      restocked INTEGER NOT NULL DEFAULT 1,
      reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('requested','approved','completed','rejected')) DEFAULT 'completed',
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    -- 3. Chatwoot-inspired saved replies
    CREATE TABLE IF NOT EXISTS inbox_saved_replies (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      shortcode TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE (tenant_id, shortcode),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    -- 4. Twenty-inspired CRM activities
    CREATE TABLE IF NOT EXISTS crm_activities (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      activity_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    -- 5. Trigger.dev / n8n-inspired durable tenant automations
    CREATE TABLE IF NOT EXISTS automation_rules (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      trigger_event TEXT NOT NULL,
      condition_json TEXT NOT NULL DEFAULT '{}',
      action_type TEXT NOT NULL CHECK (action_type IN ('create_inbox_thread','create_ai_approval','tag_high_value_customer')),
      action_config_json TEXT NOT NULL DEFAULT '{}',
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS automation_runs (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      rule_id TEXT NOT NULL,
      trigger_event TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('succeeded','skipped','failed')),
      result_json TEXT NOT NULL DEFAULT '{}',
      attempts INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      UNIQUE (tenant_id, idempotency_key),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_journal_entries_tenant ON finance_journal_entries(tenant_id, posted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_journal_lines_tenant ON finance_journal_lines(tenant_id, account_id);
    CREATE INDEX IF NOT EXISTS idx_stock_ledger_tenant ON inventory_stock_ledger(tenant_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_crm_activities_tenant ON crm_activities(tenant_id, customer_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_automation_runs_tenant ON automation_runs(tenant_id, created_at DESC);
  `);

  // Safe additive column migrations for existing tables
  ensureColumn(db, 'inbox_conversations', 'tags_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'commerce_customers', 'marketing_consent', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'commerce_customers', 'lifecycle_stage', "TEXT NOT NULL DEFAULT 'active'");
}

export function ensureDefaultChartOfAccounts(db: DatabaseSync, tenantId: string): void {
  const ts = nowMs();
  const ins = db.prepare(`
    INSERT INTO finance_accounts (id, tenant_id, code, name, account_type, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT DO NOTHING
  `);
  for (const a of DEFAULT_COA) {
    ins.run(`acc_${tenantId}_${a.code}`, tenantId, a.code, a.name, a.type, ts);
  }
}

export interface JournalLineInput {
  accountId?: string;
  accountCode?: string;
  debitIdr?: number;
  creditIdr?: number;
}

export function postBalancedJournalEntry(
  saasDb: SaasDb,
  params: {
    tenantId: string;
    branchId?: string | null;
    referenceType?: string;
    referenceId?: string | null;
    memo?: string;
    postedBy: string;
    lines: JournalLineInput[];
  }
): { entryId: string; entryNumber: string; totalDebit: number; totalCredit: number } {
  ensureDefaultChartOfAccounts(saasDb.db, params.tenantId);
  const { db } = saasDb;

  if (!Array.isArray(params.lines) || params.lines.length < 2) {
    throw Object.assign(new Error('Journal entry requires at least 2 lines.'), { code: 'UNBALANCED_JOURNAL' });
  }

  let totalDebit = 0;
  let totalCredit = 0;
  const resolvedLines: Array<{ accountId: string; debitIdr: number; creditIdr: number }> = [];

  for (const line of params.lines) {
    const debitIdr = Math.max(0, Math.round(Number(line.debitIdr || 0)));
    const creditIdr = Math.max(0, Math.round(Number(line.creditIdr || 0)));
    if (debitIdr === 0 && creditIdr === 0) continue;

    let acc: { id: string } | undefined;
    if (line.accountId) {
      acc = db
        .prepare(`SELECT id FROM finance_accounts WHERE id = ? AND tenant_id = ?`)
        .get(String(line.accountId), params.tenantId) as { id: string } | undefined;
    } else if (line.accountCode) {
      acc = db
        .prepare(`SELECT id FROM finance_accounts WHERE code = ? AND tenant_id = ?`)
        .get(String(line.accountCode), params.tenantId) as { id: string } | undefined;
    }
    if (!acc) {
      throw Object.assign(new Error(`Account not found in active tenant (${line.accountId || line.accountCode || ''}).`), {
        code: 'ACCOUNT_NOT_FOUND',
      });
    }
    totalDebit += debitIdr;
    totalCredit += creditIdr;
    resolvedLines.push({ accountId: acc.id, debitIdr, creditIdr });
  }

  if (resolvedLines.length < 2 || totalDebit <= 0 || totalDebit !== totalCredit) {
    throw Object.assign(
      new Error(`Journal entry must balance (debit=${totalDebit}, credit=${totalCredit}).`),
      { code: 'UNBALANCED_JOURNAL' }
    );
  }

  const entryId = uid('je');
  const entryNumber = `JE-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const ts = nowMs();

  saasDb.transaction(() => {
    db.prepare(`
      INSERT INTO finance_journal_entries (id, tenant_id, branch_id, entry_number, reference_type, reference_id, memo, posted_by, posted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      entryId,
      params.tenantId,
      params.branchId ?? null,
      entryNumber,
      String(params.referenceType || 'manual'),
      params.referenceId ?? null,
      String(params.memo || ''),
      params.postedBy,
      ts
    );

    const insLine = db.prepare(`
      INSERT INTO finance_journal_lines (id, tenant_id, entry_id, account_id, debit_idr, credit_idr)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const l of resolvedLines) {
      insLine.run(uid('jl'), params.tenantId, entryId, l.accountId, l.debitIdr, l.creditIdr);
    }
  });

  return { entryId, entryNumber, totalDebit, totalCredit };
}

/**
 * Idempotently posts a balanced double-entry journal for an authoritatively paid commerce order.
 */
export function recordOrderPaidJournal(
  saasDb: SaasDb,
  tenantId: string,
  order: { id: string; order_number?: string; total_idr: number; tax_idr?: number; branch_id?: string | null },
  actorEmail = 'system:commerce'
): void {
  ensureReferenceAdaptationTables(saasDb);
  const existing = saasDb.db
    .prepare(`SELECT id FROM finance_journal_entries WHERE tenant_id = ? AND reference_type = 'commerce_order_paid' AND reference_id = ?`)
    .get(tenantId, order.id);
  if (existing) return;

  const totalIdr = Math.max(0, Math.round(Number(order.total_idr || 0)));
  if (totalIdr <= 0) return;
  const taxIdr = Math.min(totalIdr, Math.max(0, Math.round(Number(order.tax_idr || 0))));
  const revenueIdr = totalIdr - taxIdr;

  const lines: JournalLineInput[] = [
    { accountCode: '1000', debitIdr: totalIdr, creditIdr: 0 },
    { accountCode: '4000', debitIdr: 0, creditIdr: revenueIdr },
  ];
  if (taxIdr > 0) {
    lines.push({ accountCode: '2100', debitIdr: 0, creditIdr: taxIdr });
  }

  postBalancedJournalEntry(saasDb, {
    tenantId,
    branchId: order.branch_id ?? null,
    referenceType: 'commerce_order_paid',
    referenceId: order.id,
    memo: `Verified payment for order ${order.order_number || order.id}`,
    postedBy: actorEmail,
    lines,
  });
}

function csvEscape(v: unknown): string {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function registerReferenceAdaptationRoutes(
  app: Express,
  saasDb: SaasDb,
  ctx: TenantContextResolver
): void {
  ensureReferenceAdaptationTables(saasDb);
  const { db } = saasDb;

  // =========================================================================
  // 1. Double-Entry Accounting (ERPNext-inspired native TS)
  // =========================================================================
  app.get('/api/finance/coa', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'finance:read' });
    if (!access) return;
    ensureDefaultChartOfAccounts(db, access.tenantId);

    const accounts = db
      .prepare(`
        SELECT a.id, a.code, a.name, a.account_type,
               COALESCE(SUM(l.debit_idr), 0) AS total_debit_idr,
               COALESCE(SUM(l.credit_idr), 0) AS total_credit_idr
        FROM finance_accounts a
        LEFT JOIN finance_journal_lines l ON l.account_id = a.id AND l.tenant_id = a.tenant_id
        WHERE a.tenant_id = ?
        GROUP BY a.id
        ORDER BY a.code ASC
      `)
      .all(access.tenantId);
    res.json({ accounts });
  });

  app.post('/api/finance/journal', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'finance:write', csrf: true });
    if (!access) return;
    try {
      const result = postBalancedJournalEntry(saasDb, {
        tenantId: access.tenantId,
        branchId: req.body?.branchId || null,
        referenceType: String(req.body?.referenceType || 'manual'),
        referenceId: req.body?.referenceId ? String(req.body.referenceId) : null,
        memo: String(req.body?.memo || ''),
        postedBy: access.actor.email,
        lines: Array.isArray(req.body?.lines) ? req.body.lines : [],
      });
      logAuditEvent(db, {
        tenantId: access.tenantId,
        actorType: 'tenant',
        actorEmail: access.actor.email,
        action: 'finance.journal_posted',
        targetType: 'finance_journal_entry',
        targetId: result.entryId,
        metadata: { entryNumber: result.entryNumber, totalDebit: result.totalDebit },
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ ok: true, ...result });
    } catch (err) {
      const code = (err as { code?: string }).code || 'JOURNAL_ERROR';
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to post journal.', code });
    }
  });

  app.get('/api/finance/reports/pnl', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'finance:read' });
    if (!access) return;
    ensureDefaultChartOfAccounts(db, access.tenantId);

    const from = req.query.from ? Number(req.query.from) : null;
    const to = req.query.to ? Number(req.query.to) : null;
    const where: string[] = ['e.tenant_id = ?'];
    const args: Array<string | number> = [access.tenantId];
    if (from !== null && Number.isFinite(from)) {
      where.push('e.posted_at >= ?');
      args.push(from);
    }
    if (to !== null && Number.isFinite(to)) {
      where.push('e.posted_at <= ?');
      args.push(to);
    }

    const rows = db
      .prepare(`
        SELECT a.code, a.name, a.account_type,
               COALESCE(SUM(l.debit_idr), 0) AS debit_idr,
               COALESCE(SUM(l.credit_idr), 0) AS credit_idr
        FROM finance_journal_lines l
        JOIN finance_journal_entries e ON e.id = l.entry_id
        JOIN finance_accounts a ON a.id = l.account_id
        WHERE ${where.join(' AND ')} AND a.account_type IN ('revenue','cogs','expense')
        GROUP BY a.id
        ORDER BY a.code ASC
      `)
      .all(...args) as Array<{ code: string; name: string; account_type: string; debit_idr: number; credit_idr: number }>;

    let revenueIdr = 0;
    let cogsIdr = 0;
    let expensesIdr = 0;
    for (const r of rows) {
      if (r.account_type === 'revenue') revenueIdr += Number(r.credit_idr) - Number(r.debit_idr);
      if (r.account_type === 'cogs') cogsIdr += Number(r.debit_idr) - Number(r.credit_idr);
      if (r.account_type === 'expense') expensesIdr += Number(r.debit_idr) - Number(r.credit_idr);
    }
    const grossProfitIdr = revenueIdr - cogsIdr;
    const netProfitIdr = grossProfitIdr - expensesIdr;

    res.json({
      revenueIdr,
      cogsIdr,
      grossProfitIdr,
      expensesIdr,
      netProfitIdr,
      breakdown: rows,
    });
  });

  app.get('/api/finance/reports/trial-balance', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'finance:read' });
    if (!access) return;
    ensureDefaultChartOfAccounts(db, access.tenantId);

    const rows = db
      .prepare(`
        SELECT a.code, a.name, a.account_type,
               COALESCE(SUM(l.debit_idr), 0) AS debit_idr,
               COALESCE(SUM(l.credit_idr), 0) AS credit_idr
        FROM finance_accounts a
        LEFT JOIN finance_journal_lines l ON l.account_id = a.id AND l.tenant_id = a.tenant_id
        WHERE a.tenant_id = ?
        GROUP BY a.id
        ORDER BY a.code ASC
      `)
      .all(access.tenantId) as Array<{ code: string; name: string; account_type: string; debit_idr: number; credit_idr: number }>;

    const totalDebitIdr = rows.reduce((s, r) => s + Number(r.debit_idr || 0), 0);
    const totalCreditIdr = rows.reduce((s, r) => s + Number(r.credit_idr || 0), 0);

    res.json({
      rows,
      totalDebitIdr,
      totalCreditIdr,
      balanced: totalDebitIdr === totalCreditIdr,
    });
  });

  // =========================================================================
  // 2. Immutable Inventory Stock Ledger & Medusa-Inspired Order Returns
  // =========================================================================
  app.post('/api/inventory/movements', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inventory:write', csrf: true });
    if (!access) return;
    const productId = String(req.body?.productId || '').trim();
    const movementType = String(req.body?.movementType || 'adjustment').trim();
    const qtyDelta = Math.trunc(Number(req.body?.qtyDelta || 0));
    if (!['in', 'out', 'sale', 'return', 'adjustment', 'waste', 'transfer'].includes(movementType)) {
      res.status(400).json({ error: 'Invalid movementType.' });
      return;
    }
    if (!productId || !Number.isFinite(qtyDelta) || qtyDelta === 0) {
      res.status(400).json({ error: 'productId and non-zero qtyDelta are required.' });
      return;
    }

    const prod = db
      .prepare(`SELECT id, stock_qty, cost_idr FROM commerce_products WHERE id = ? AND tenant_id = ?`)
      .get(productId, access.tenantId) as { id: string; stock_qty: number; cost_idr: number | null } | undefined;
    if (!prod) {
      res.status(404).json({ error: 'Product not found in active tenant.' });
      return;
    }

    const balanceAfter = Math.max(0, Number(prod.stock_qty) + qtyDelta);
    const ts = nowMs();
    const movementId = uid('stk');

    saasDb.transaction(() => {
      db.prepare(`UPDATE commerce_products SET stock_qty = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(
        balanceAfter,
        ts,
        productId,
        access.tenantId
      );
      db.prepare(`
        INSERT INTO inventory_stock_ledger (
          id, tenant_id, branch_id, product_id, movement_type, qty_delta, balance_after, unit_cost_idr, reference_id, note, actor_email, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        movementId,
        access.tenantId,
        req.body?.branchId ? String(req.body.branchId) : null,
        productId,
        movementType,
        qtyDelta,
        balanceAfter,
        Math.max(0, Math.round(Number(req.body?.unitCostIdr ?? prod.cost_idr ?? 0))),
        req.body?.referenceId ? String(req.body.referenceId) : null,
        String(req.body?.note || ''),
        access.actor.email,
        ts
      );
    });

    res.status(201).json({ ok: true, id: movementId, productId, balanceAfter });
  });

  app.get('/api/inventory/ledger', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inventory:read' });
    if (!access) return;
    const productId = String(req.query.productId || '').trim();
    const rows = productId
      ? db.prepare(`SELECT l.*, p.title AS product_title FROM inventory_stock_ledger l LEFT JOIN commerce_products p ON p.id = l.product_id WHERE l.tenant_id = ? AND l.product_id = ? ORDER BY l.created_at DESC LIMIT 200`).all(access.tenantId, productId)
      : db.prepare(`SELECT l.*, p.title AS product_title FROM inventory_stock_ledger l LEFT JOIN commerce_products p ON p.id = l.product_id WHERE l.tenant_id = ? ORDER BY l.created_at DESC LIMIT 200`).all(access.tenantId);
    res.json({ movements: rows });
  });

  app.post('/api/commerce/orders/:id/returns', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'commerce:refund', csrf: true });
    if (!access) return;
    const orderId = String(req.params.id || '').trim();
    const order = db
      .prepare(`SELECT * FROM commerce_orders WHERE id = ? AND tenant_id = ?`)
      .get(orderId, access.tenantId) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found in active tenant.' });
      return;
    }

    const orderItems = safeJsonParse<Array<{ productId: string; quantity: number; lineTotalIdr?: number }>>(order.items_json, []);
    const reqItems = Array.isArray(req.body?.items) && req.body.items.length > 0 ? req.body.items : orderItems;
    const restock = req.body?.restock !== false;
    const returnType = req.body?.returnType === 'exchange' ? 'exchange' : 'return';
    const refundIdr = Math.min(
      Number(order.total_idr || 0),
      Math.max(0, Math.round(Number(req.body?.refundIdr ?? order.total_idr ?? 0)))
    );
    const reason = String(req.body?.reason || '').trim().slice(0, 240);
    const returnId = uid('ret');
    const ts = nowMs();

    saasDb.transaction(() => {
      db.prepare(`
        INSERT INTO commerce_returns (id, tenant_id, order_id, return_type, items_json, refund_idr, restocked, reason, status, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)
      `).run(returnId, access.tenantId, orderId, returnType, JSON.stringify(reqItems), refundIdr, restock ? 1 : 0, reason, access.actor.email, ts);

      if (restock) {
        for (const it of reqItems) {
          const pid = String(it?.productId || '').trim();
          const qty = Math.max(1, Math.floor(Number(it?.quantity || 0)));
          if (!pid) continue;
          const prod = db
            .prepare(`SELECT stock_qty, cost_idr FROM commerce_products WHERE id = ? AND tenant_id = ?`)
            .get(pid, access.tenantId) as { stock_qty: number; cost_idr: number | null } | undefined;
          if (!prod) continue;
          const nextQty = Number(prod.stock_qty) + qty;
          db.prepare(`UPDATE commerce_products SET stock_qty = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(nextQty, ts, pid, access.tenantId);
          db.prepare(`
            INSERT INTO inventory_stock_ledger (
              id, tenant_id, product_id, movement_type, qty_delta, balance_after, unit_cost_idr, reference_id, note, actor_email, created_at
            ) VALUES (?, ?, ?, 'return', ?, ?, ?, ?, ?, ?, ?)
          `).run(uid('stk'), access.tenantId, pid, qty, nextQty, Number(prod.cost_idr || 0), returnId, `Return for order ${order.order_number}`, access.actor.email, ts);
        }
      }

      db.prepare(`
        UPDATE commerce_orders SET fulfillment_status = 'returned', refund_amount_idr = ?, payment_status = CASE WHEN ? > 0 AND payment_status = 'paid' THEN 'refunded' ELSE payment_status END, updated_at = ?
        WHERE id = ? AND tenant_id = ?
      `).run(refundIdr, refundIdr, ts, orderId, access.tenantId);

      db.prepare(`
        INSERT INTO commerce_order_events (id, tenant_id, order_id, event_type, message, actor_email, created_at)
        VALUES (?, ?, ?, 'return_processed', ?, ?, ?)
      `).run(uid('oev'), access.tenantId, orderId, `${returnType} processed (refund=IDR ${refundIdr}, restock=${restock}).`, access.actor.email, ts);
    });

    // If order was previously paid and refund > 0, post balanced reversal journal
    if (String(order.payment_status) === 'paid' && refundIdr > 0) {
      postBalancedJournalEntry(saasDb, {
        tenantId: access.tenantId,
        referenceType: 'commerce_order_refund',
        referenceId: returnId,
        memo: `Refund reversal for order ${order.order_number}`,
        postedBy: access.actor.email,
        lines: [
          { accountCode: '4100', debitIdr: refundIdr, creditIdr: 0 },
          { accountCode: '1000', debitIdr: 0, creditIdr: refundIdr },
        ],
      });
    }

    res.status(201).json({ ok: true, returnId, refundIdr, restocked: restock });
  });

  // =========================================================================
  // 3. Chatwoot-Inspired Unified Inbox: Saved Replies, Tags & SLA Analytics
  // =========================================================================
  app.get('/api/inbox/saved-replies', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inbox:read' });
    if (!access) return;
    const replies = db
      .prepare(`SELECT * FROM inbox_saved_replies WHERE tenant_id = ? ORDER BY shortcode ASC`)
      .all(access.tenantId);
    res.json({ replies });
  });

  app.post('/api/inbox/saved-replies', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inbox:write', csrf: true });
    if (!access) return;
    const shortcode = String(req.body?.shortcode || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
    const title = String(req.body?.title || shortcode).trim().slice(0, 80);
    const content = String(req.body?.content || '').trim();
    if (!shortcode || !content) {
      res.status(400).json({ error: 'shortcode and content are required.' });
      return;
    }
    const id = uid('srp');
    try {
      db.prepare(`INSERT INTO inbox_saved_replies (id, tenant_id, shortcode, title, content, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
        id,
        access.tenantId,
        shortcode,
        title,
        content,
        nowMs()
      );
      res.status(201).json({ id, shortcode, title, content });
    } catch {
      res.status(409).json({ error: `Shortcode "${shortcode}" already exists.` });
    }
  });

  app.delete('/api/inbox/saved-replies/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inbox:write', csrf: true });
    if (!access) return;
    const r = db.prepare(`DELETE FROM inbox_saved_replies WHERE id = ? AND tenant_id = ?`).run(String(req.params.id), access.tenantId);
    if (Number(r.changes) === 0) {
      res.status(404).json({ error: 'Saved reply not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/inbox/conversations/:id/tags', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inbox:write', csrf: true });
    if (!access) return;
    const tags = Array.isArray(req.body?.tags) ? req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 12) : [];
    const r = db
      .prepare(`UPDATE inbox_conversations SET tags_json = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`)
      .run(JSON.stringify(tags), nowMs(), String(req.params.id), access.tenantId);
    if (Number(r.changes) === 0) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ ok: true, tags });
  });

  app.get('/api/inbox/analytics', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'inbox:read' });
    if (!access) return;
    const rows = db
      .prepare(`SELECT status, COUNT(*) AS cnt FROM inbox_conversations WHERE tenant_id = ? GROUP BY status`)
      .all(access.tenantId) as Array<{ status: string; cnt: number }>;
    const map = Object.fromEntries(rows.map((r) => [r.status, Number(r.cnt)]));
    const slaBreached = Number(
      (
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM inbox_conversations WHERE tenant_id = ? AND status != 'resolved' AND sla_due_at IS NOT NULL AND sla_due_at < ?`)
          .get(access.tenantId, nowMs()) as { cnt: number }
      ).cnt
    );
    res.json({
      open: map.open || 0,
      pending: map.pending || 0,
      resolved: map.resolved || 0,
      escalated: map.escalated || 0,
      slaBreached,
    });
  });

  // =========================================================================
  // 4. Twenty-Inspired CRM Lifecycle, Consent & RFM/CLV Segments
  // =========================================================================
  app.get('/api/crm/segments', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'crm:read' });
    if (!access) return;
    const row = db
      .prepare(`
        SELECT
          COUNT(*) AS total_customers,
          SUM(CASE WHEN total_spent_idr >= 500000 OR orders_count >= 5 THEN 1 ELSE 0 END) AS vip_count,
          SUM(CASE WHEN orders_count >= 2 THEN 1 ELSE 0 END) AS repeat_count,
          SUM(CASE WHEN orders_count = 1 THEN 1 ELSE 0 END) AS one_time_count,
          SUM(CASE WHEN orders_count = 0 THEN 1 ELSE 0 END) AS prospect_count,
          SUM(CASE WHEN marketing_consent = 1 THEN 1 ELSE 0 END) AS consented_count,
          COALESCE(SUM(total_spent_idr), 0) AS total_clv_idr
        FROM commerce_customers WHERE tenant_id = ?
      `)
      .get(access.tenantId) as Record<string, number>;

    res.json({
      totalCustomers: Number(row.total_customers || 0),
      vipCount: Number(row.vip_count || 0),
      repeatCount: Number(row.repeat_count || 0),
      oneTimeCount: Number(row.one_time_count || 0),
      prospectCount: Number(row.prospect_count || 0),
      consentedCount: Number(row.consented_count || 0),
      totalClvIdr: Number(row.total_clv_idr || 0),
    });
  });

  app.patch('/api/crm/customers/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'crm:write', csrf: true });
    if (!access) return;
    const id = String(req.params.id);
    const existing = db
      .prepare(`SELECT * FROM commerce_customers WHERE id = ? AND tenant_id = ?`)
      .get(id, access.tenantId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Customer not found in active tenant.' });
      return;
    }
    const consent = req.body?.marketingConsent !== undefined ? (req.body.marketingConsent ? 1 : 0) : Number(existing.marketing_consent || 0);
    const stage = String(req.body?.lifecycleStage || existing.lifecycle_stage || 'active');
    const segment = String(req.body?.segment || existing.segment || 'new');
    const notes = req.body?.notes !== undefined ? String(req.body.notes) : String(existing.notes || '');
    const ts = nowMs();

    db.prepare(`UPDATE commerce_customers SET marketing_consent = ?, lifecycle_stage = ?, segment = ?, notes = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`).run(
      consent,
      stage,
      segment,
      notes,
      ts,
      id,
      access.tenantId
    );
    db.prepare(`INSERT INTO crm_activities (id, tenant_id, customer_id, activity_type, summary, actor_email, created_at) VALUES (?, ?, ?, 'profile_updated', ?, ?, ?)`).run(
      uid('act'),
      access.tenantId,
      id,
      `Updated lifecycle=${stage}, segment=${segment}, consent=${consent ? 'yes' : 'no'}`,
      access.actor.email,
      ts
    );
    res.json({ ok: true });
  });

  app.get('/api/crm/customers/:id/activities', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'crm:read' });
    if (!access) return;
    const activities = db
      .prepare(`SELECT * FROM crm_activities WHERE tenant_id = ? AND customer_id = ? ORDER BY created_at DESC LIMIT 50`)
      .all(access.tenantId, String(req.params.id));
    res.json({ activities });
  });

  app.post('/api/crm/customers/:id/activities', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'crm:write', csrf: true });
    if (!access) return;
    const customerId = String(req.params.id);
    const cus = db.prepare(`SELECT id FROM commerce_customers WHERE id = ? AND tenant_id = ?`).get(customerId, access.tenantId);
    if (!cus) {
      res.status(404).json({ error: 'Customer not found in active tenant.' });
      return;
    }
    const summary = String(req.body?.summary || '').trim().slice(0, 280);
    if (!summary) {
      res.status(400).json({ error: 'summary is required.' });
      return;
    }
    const id = uid('act');
    db.prepare(`INSERT INTO crm_activities (id, tenant_id, customer_id, activity_type, summary, actor_email, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      id,
      access.tenantId,
      customerId,
      String(req.body?.activityType || 'note'),
      summary,
      access.actor.email,
      nowMs()
    );
    res.status(201).json({ id });
  });

  // =========================================================================
  // 5. Payload CMS-Inspired Dynamic Public sitemap.xml (Published Only)
  // =========================================================================
  app.get('/api/public/sites/:slug/sitemap.xml', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const tenant = db
      .prepare(`SELECT id, slug, website_type, status FROM tenants WHERE slug = ? AND status != 'archived'`)
      .get(slug) as { id: string; slug: string; website_type: string; status: string } | undefined;
    if (!tenant || tenant.status === 'suspended') {
      res.status(404).send('Not found');
      return;
    }
    if (tenant.website_type !== 'flagship_3d') {
      const site = db
        .prepare(`SELECT published_json FROM website_configs WHERE tenant_id = ?`)
        .get(tenant.id) as { published_json: string | null } | undefined;
      if (!site?.published_json) {
        res.status(404).send('Website not published');
        return;
      }
    }

    const base = `${req.protocol}://${req.get('host')}`;
    const urls: string[] = [`${base}/t/${tenant.slug}`];

    const products = db
      .prepare(`SELECT slug, channels_json FROM commerce_products WHERE tenant_id = ? AND status = 'active'`)
      .all(tenant.id) as Array<{ slug: string; channels_json: string }>;
    for (const p of products) {
      const ch = safeJsonParse<string[]>(p.channels_json, ['web']);
      if (ch.includes('web')) urls.push(`${base}/t/${tenant.slug}#product-${encodeURIComponent(p.slug)}`);
    }

    const posts = db
      .prepare(`SELECT slug FROM website_blog_posts WHERE tenant_id = ? AND status = 'published'`)
      .all(tenant.id) as Array<{ slug: string }>;
    for (const b of posts) {
      urls.push(`${base}/t/${tenant.slug}#blog-${encodeURIComponent(b.slug)}`);
    }

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map((u) => `  <url><loc>${u.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</loc></url>`),
      '</urlset>',
    ].join('\n');

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  });

  // =========================================================================
  // 6. Trigger.dev / n8n-Inspired Durable Tenant Automations
  // =========================================================================
  app.get('/api/automations/rules', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'automations:read' });
    if (!access) return;
    const rules = db.prepare(`SELECT * FROM automation_rules WHERE tenant_id = ? ORDER BY created_at DESC`).all(access.tenantId);
    res.json({ rules });
  });

  app.post('/api/automations/rules', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'automations:write', csrf: true });
    if (!access) return;
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const triggerEvent = String(req.body?.triggerEvent || '').trim().slice(0, 64);
    const actionType = String(req.body?.actionType || '').trim();
    if (!name || !triggerEvent || !['create_inbox_thread', 'create_ai_approval', 'tag_high_value_customer'].includes(actionType)) {
      res.status(400).json({ error: 'Valid name, triggerEvent, and actionType are required.' });
      return;
    }
    const id = uid('aut');
    db.prepare(`
      INSERT INTO automation_rules (id, tenant_id, name, trigger_event, condition_json, action_type, action_config_json, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(id, access.tenantId, name, triggerEvent, JSON.stringify(req.body?.condition || {}), actionType, JSON.stringify(req.body?.actionConfig || {}), nowMs());
    res.status(201).json({ id, name, triggerEvent, actionType });
  });

  app.patch('/api/automations/rules/:id', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'automations:write', csrf: true });
    if (!access) return;
    const active = req.body?.active ? 1 : 0;
    db.prepare(`UPDATE automation_rules SET active = ? WHERE id = ? AND tenant_id = ?`).run(active, String(req.params.id), access.tenantId);
    res.json({ ok: true, active: Boolean(active) });
  });

  app.get('/api/automations/runs', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'automations:read' });
    if (!access) return;
    const runs = db.prepare(`SELECT * FROM automation_runs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100`).all(access.tenantId);
    res.json({ runs });
  });

  app.post('/api/automations/trigger', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'automations:write', csrf: true });
    if (!access) return;
    const triggerEvent = String(req.body?.triggerEvent || '').trim();
    const baseKey = String(req.body?.idempotencyKey || '').trim() || uid('ikey');
    const payload = (req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {}) as Record<string, unknown>;
    if (!triggerEvent) {
      res.status(400).json({ error: 'triggerEvent is required.' });
      return;
    }

    const rules = db
      .prepare(`SELECT * FROM automation_rules WHERE tenant_id = ? AND trigger_event = ? AND active = 1`)
      .all(access.tenantId, triggerEvent) as Array<Record<string, unknown>>;

    const outcomes: Array<Record<string, unknown>> = [];
    const ts = nowMs();

    for (const rule of rules) {
      const ruleId = String(rule.id);
      const key = `${ruleId}:${baseKey}`;
      const existing = db
        .prepare(`SELECT id, status FROM automation_runs WHERE tenant_id = ? AND idempotency_key = ?`)
        .get(access.tenantId, key) as { id: string; status: string } | undefined;
      if (existing) {
        outcomes.push({ ruleId, runId: existing.id, duplicate: true, status: existing.status });
        continue;
      }

      const actionType = String(rule.action_type);
      let result: Record<string, unknown> = {};
      saasDb.transaction(() => {
        if (actionType === 'create_inbox_thread') {
          const cid = uid('cnv');
          db.prepare(`
            INSERT INTO inbox_conversations (id, tenant_id, channel, customer_name, subject, status, priority, sla_due_at, last_message_preview, created_at, updated_at)
            VALUES (?, ?, 'website_chat', ?, ?, 'open', 'normal', ?, ?, ?, ?)
          `).run(
            cid,
            access.tenantId,
            String(payload.customerName || 'Automated Lead'),
            String(rule.name),
            ts + 30 * 60_000,
            String(payload.message || `Triggered by ${triggerEvent}`),
            ts,
            ts
          );
          result = { conversationId: cid };
        } else if (actionType === 'create_ai_approval') {
          const aid = uid('apr');
          db.prepare(`
            INSERT INTO ai_approval_requests (id, tenant_id, action_type, summary, payload_json, requested_by, status, created_at)
            VALUES (?, ?, 'automation_action', ?, ?, 'automation', 'pending', ?)
          `).run(aid, access.tenantId, String(payload.summary || rule.name), JSON.stringify(payload), ts);
          result = { approvalId: aid };
        } else if (actionType === 'tag_high_value_customer' && payload.customerId) {
          db.prepare(`UPDATE commerce_customers SET segment = 'vip', updated_at = ? WHERE id = ? AND tenant_id = ?`).run(
            ts,
            String(payload.customerId),
            access.tenantId
          );
          result = { taggedCustomerId: String(payload.customerId) };
        }

        const runId = uid('run');
        db.prepare(`
          INSERT INTO automation_runs (id, tenant_id, rule_id, trigger_event, idempotency_key, status, result_json, attempts, created_at)
          VALUES (?, ?, ?, ?, ?, 'succeeded', ?, 1, ?)
        `).run(runId, access.tenantId, ruleId, triggerEvent, key, JSON.stringify(result), ts);
        outcomes.push({ ruleId, runId, duplicate: false, status: 'succeeded', result });
      });
    }

    res.json({ ok: true, triggerEvent, executed: outcomes.length, outcomes });
  });

  // =========================================================================
  // 7. Metabase-Inspired Unified BI Analytics & CSV Export
  // =========================================================================
  const computeBi = (tenantId: string) => {
    const commerce = db
      .prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(total_idr - refund_amount_idr), 0) AS net_sales_idr, COALESCE(SUM(refund_amount_idr), 0) AS refunds_idr FROM commerce_orders WHERE tenant_id = ? AND status != 'cancelled'`)
      .get(tenantId) as { orders: number; net_sales_idr: number; refunds_idr: number };
    const pnlRows = db
      .prepare(`
        SELECT a.account_type, COALESCE(SUM(l.debit_idr), 0) AS d, COALESCE(SUM(l.credit_idr), 0) AS c
        FROM finance_journal_lines l JOIN finance_accounts a ON a.id = l.account_id
        WHERE l.tenant_id = ? AND a.account_type IN ('revenue','cogs','expense')
        GROUP BY a.account_type
      `)
      .all(tenantId) as Array<{ account_type: string; d: number; c: number }>;
    let glRevenue = 0; let glCogs = 0; let glExpense = 0;
    for (const r of pnlRows) {
      if (r.account_type === 'revenue') glRevenue += Number(r.c) - Number(r.d);
      if (r.account_type === 'cogs') glCogs += Number(r.d) - Number(r.c);
      if (r.account_type === 'expense') glExpense += Number(r.d) - Number(r.c);
    }
    const lowStock = Number((db.prepare(`SELECT COUNT(*) AS cnt FROM commerce_products WHERE tenant_id = ? AND track_inventory = 1 AND stock_qty <= 10 AND status = 'active'`).get(tenantId) as { cnt: number }).cnt);
    const movements = Number((db.prepare(`SELECT COUNT(*) AS cnt FROM inventory_stock_ledger WHERE tenant_id = ?`).get(tenantId) as { cnt: number }).cnt);
    const customers = db
      .prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN marketing_consent = 1 THEN 1 ELSE 0 END) AS consented, SUM(CASE WHEN orders_count >= 2 THEN 1 ELSE 0 END) AS repeat_c FROM commerce_customers WHERE tenant_id = ?`)
      .get(tenantId) as { total: number; consented: number; repeat_c: number };
    const slaBreached = Number((db.prepare(`SELECT COUNT(*) AS cnt FROM inbox_conversations WHERE tenant_id = ? AND status != 'resolved' AND sla_due_at IS NOT NULL AND sla_due_at < ?`).get(tenantId, nowMs()) as { cnt: number }).cnt);
    const automationRuns = Number((db.prepare(`SELECT COUNT(*) AS cnt FROM automation_runs WHERE tenant_id = ?`).get(tenantId) as { cnt: number }).cnt);

    return {
      commerceOrders: Number(commerce.orders || 0),
      commerceNetSalesIdr: Number(commerce.net_sales_idr || 0),
      commerceRefundsIdr: Number(commerce.refunds_idr || 0),
      glRevenueIdr: glRevenue,
      glCogsIdr: glCogs,
      glExpensesIdr: glExpense,
      glNetProfitIdr: glRevenue - glCogs - glExpense,
      lowStockCount: lowStock,
      stockMovementsCount: movements,
      totalCustomers: Number(customers.total || 0),
      consentedCustomers: Number(customers.consented || 0),
      repeatCustomers: Number(customers.repeat_c || 0),
      inboxSlaBreached: slaBreached,
      automationRunsCount: automationRuns,
    };
  };

  app.get('/api/analytics/bi', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'analytics:read' });
    if (!access) return;
    res.json({ tenantId: access.tenantId, metrics: computeBi(access.tenantId) });
  });

  app.get('/api/analytics/bi/export.csv', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'analytics:read' });
    if (!access) return;
    const m = computeBi(access.tenantId);
    const lines = ['metric,value', ...Object.entries(m).map(([k, v]) => `${csvEscape(k)},${csvEscape(v)}`)];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="koji-bi-${access.tenantSlug}.csv"`);
    res.send(lines.join('\n'));
  });
}
