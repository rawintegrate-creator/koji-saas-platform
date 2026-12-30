import crypto from 'node:crypto';
import path from 'node:path';
import {
  readAuthoritativeStore,
  readTenantAuthoritativeStore,
  writeAuthoritativeStore,
} from '../db/pgDocumentStore';
import type { ServerOrderRecord } from '../opsStore';
import { recordAuditEvent } from './auditLog';
import type { PlatformStore } from './platformStore';

export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'grace_period' | 'suspended' | 'cancelled';
export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'overdue' | 'void';

export interface SubscriptionRecord {
  id: string;
  tenantId: string;
  planCode: 'starter' | 'growth' | 'scale' | 'enterprise';
  status: SubscriptionStatus;
  billingCycle: 'monthly' | 'annual';
  outletCount: number;
  baseAmountIdr: number; // Configurable commercial record (0 until commercial contract set)
  currency: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  graceUntil: string | null;
  updatedBy: string;
  updatedAt: string;
}

export interface DunningLogEntry {
  stage: number;
  action: string;
  note: string;
  actor: string;
  createdAt: string;
}

export interface BillingInvoiceRecord {
  id: string;
  tenantId: string;
  subscriptionId: string;
  periodLabel: string;
  subtotalIdr: number;
  taxIdr: number;
  totalIdr: number;
  status: InvoiceStatus;
  dueDate: string;
  paidAt: string | null;
  paymentChannel: string | null;
  paymentProviderRef: string | null;
  dunningStage: number;
  dunningLog: DunningLogEntry[];
  createdAt: string;
}

export interface FranchiseAgreementRecord {
  id: string;
  tenantId: string;
  franchiseeName: string;
  outletName: string;
  brandName: string;
  status: 'active' | 'pending_review' | 'suspended' | 'terminated';
  royaltyRatePct: number;
  marketingFeePct: number;
  fixedMonthlyFeeIdr: number;
  complianceScore: number;
  version: number;
  effectiveFrom: string;
  updatedBy: string;
  updatedAt: string;
}

export interface RoyaltyStatementRecord {
  id: string;
  tenantId: string;
  agreementId: string;
  franchiseeName: string;
  outletName: string;
  periodKey: string; // YYYY-MM
  grossRevenueIdr: number;
  royaltyRatePct: number;
  marketingFeePct: number;
  royaltyFeeIdr: number;
  marketingFeeIdr: number;
  fixedFeeIdr: number;
  totalDueIdr: number;
  status: 'issued' | 'paid' | 'overdue';
  agreementVersion: number;
  calculatedBy: string;
  createdAt: string;
  paidAt: string | null;
}

export interface InvestorDocumentRecord {
  id: string;
  tenantId: string;
  title: string;
  category: 'financial_summary' | 'board_pack' | 'audit_report' | 'growth_update';
  periodLabel: string;
  summary: string;
  shareToken: string;
  expiresAt: string;
  publishedBy: string;
  publishedAt: string;
}

export interface InvestorUpdateRecord {
  id: string;
  tenantId: string;
  headline: string;
  highlights: string[];
  publishedBy: string;
  publishedAt: string;
}

export interface HqBiSnapshot {
  tenantId: string;
  rangeDays: number;
  branchFilter: string | null;
  generatedAt: string;
  dataSource: 'live-persisted-stores';
  kpis: {
    grossRevenueIdr: number;
    paidOrderCount: number;
    totalOrderCount: number;
    averageOrderValueIdr: number;
    totalExpensesIdr: number;
    netOperatingSurplusIdr: number;
    lowStockItemCount: number;
    activeStaffCount: number;
  };
  branchComparison: Array<{
    branchId: string;
    revenueIdr: number;
    orderCount: number;
    aovIdr: number;
  }>;
  topProducts: Array<{ name: string; qty: number; revenueIdr: number }>;
  paymentMix: Array<{ method: string; count: number; totalIdr: number }>;
  dailyTrend: Array<{ date: string; revenueIdr: number; orders: number }>;
}

interface EnterpriseDomainsState {
  subscriptions: SubscriptionRecord[];
  invoices: BillingInvoiceRecord[];
  franchiseAgreements: FranchiseAgreementRecord[];
  royaltyStatements: RoyaltyStatementRecord[];
  investorDocuments: InvestorDocumentRecord[];
  investorUpdates: InvestorUpdateRecord[];
}

const isCleanProduction = () =>
  process.env.NODE_ENV === 'production' && process.env.KOJI_ALLOW_DEMO_SEEDS !== 'true';

function defaultState(): EnterpriseDomainsState {
  const now = new Date();
  const periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString();
  const nowIso = now.toISOString();

  if (isCleanProduction()) {
    return {
      subscriptions: [
        {
          id: 'sub-koji-space',
          tenantId: 'tenant-koji-space',
          planCode: 'enterprise',
          status: 'active',
          billingCycle: 'monthly',
          outletCount: 3,
          baseAmountIdr: 0,
          currency: 'IDR',
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
          graceUntil: null,
          updatedBy: 'system',
          updatedAt: nowIso,
        },
      ],
      invoices: [],
      franchiseAgreements: [],
      royaltyStatements: [],
      investorDocuments: [],
      investorUpdates: [],
    };
  }

  return {
    subscriptions: [
      {
        id: 'sub-koji-space',
        tenantId: 'tenant-koji-space',
        planCode: 'enterprise',
        status: 'active',
        billingCycle: 'monthly',
        outletCount: 3,
        baseAmountIdr: 0, // Commercial contract price configured per agreement
        currency: 'IDR',
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        graceUntil: null,
        updatedBy: 'system',
        updatedAt: nowIso,
      },
    ],
    invoices: [],
    franchiseAgreements: [
      {
        id: 'fra-001',
        tenantId: 'tenant-koji-space',
        franchiseeName: 'PT Mitra Kuliner Nusantara',
        outletName: 'Malang Central Outlet',
        brandName: 'Primary Brand',
        status: 'active',
        royaltyRatePct: 5,
        marketingFeePct: 1.5,
        fixedMonthlyFeeIdr: 1500000,
        complianceScore: 94,
        version: 1,
        effectiveFrom: periodStart.slice(0, 10),
        updatedBy: 'system',
        updatedAt: nowIso,
      },
    ],
    royaltyStatements: [],
    investorDocuments: [
      {
        id: 'invdoc-001',
        tenantId: 'tenant-koji-space',
        title: 'Quarterly Operations & Governance Summary',
        category: 'financial_summary',
        periodLabel: `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`,
        summary: 'Curated PII-safe executive report summarizing multi-outlet revenue, AOV, and operational compliance.',
        shareToken: crypto.randomBytes(12).toString('hex'),
        expiresAt: new Date(now.getTime() + 30 * 86_400_000).toISOString(),
        publishedBy: 'system',
        publishedAt: nowIso,
      },
    ],
    investorUpdates: [
      {
        id: 'invupd-001',
        tenantId: 'tenant-koji-space',
        headline: 'Platform Controls & R&D Pipeline Operational',
        highlights: [
          'Controlled R&D production release and POS shift-to-cashbook reconciliation active.',
          'Zero customer or employee PII exposed on Investor Portal surfaces.',
        ],
        publishedBy: 'system',
        publishedAt: nowIso,
      },
    ],
  };
}

export class EnterpriseDomainsStore {
  private readonly rootDir: string;
  private readonly filePath: string;
  private state: EnterpriseDomainsState | null = null;
  private writeLock: Promise<void> = Promise.resolve();

  constructor(rootDir: string) {
    this.rootDir = rootDir;
    this.filePath = path.resolve(rootDir, 'data', 'enterprise-domains-state.json');
  }

  private async load(): Promise<EnterpriseDomainsState> {
    if (this.state) return this.state;
    const parsed = await readAuthoritativeStore<Partial<EnterpriseDomainsState> | null>(this.filePath, null);
    if (parsed) {
      this.state = { ...defaultState(), ...parsed };
    } else {
      this.state = defaultState();
      await this.save(this.state);
    }
    return this.state;
  }

  private async save(next: EnterpriseDomainsState): Promise<void> {
    this.state = next;
    const prev = this.writeLock;
    let release!: () => void;
    this.writeLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      await writeAuthoritativeStore(this.filePath, next);
    } finally {
      release();
    }
  }

  // ==================== A. SUBSCRIPTION BILLING & DUNNING ====================
  async getBillingOverview(tenantId?: string) {
    const s = await this.load();
    const subscriptions = tenantId
      ? s.subscriptions.filter((x) => x.tenantId === tenantId)
      : s.subscriptions;
    const invoices = tenantId
      ? s.invoices.filter((x) => x.tenantId === tenantId)
      : s.invoices;
    return {
      subscriptions,
      invoices,
      summary: {
        activeSubscriptions: subscriptions.filter((x) => x.status === 'active').length,
        pastDueOrGrace: subscriptions.filter((x) => x.status === 'past_due' || x.status === 'grace_period').length,
        openInvoices: invoices.filter((x) => x.status === 'issued' || x.status === 'overdue').length,
        collectedIdr: invoices.filter((x) => x.status === 'paid').reduce((sum, x) => sum + x.totalIdr, 0),
        outstandingIdr: invoices
          .filter((x) => x.status === 'issued' || x.status === 'overdue')
          .reduce((sum, x) => sum + x.totalIdr, 0),
      },
    };
  }

  async upsertSubscription(input: {
    tenantId: string;
    planCode: SubscriptionRecord['planCode'];
    status: SubscriptionStatus;
    billingCycle: 'monthly' | 'annual';
    outletCount: number;
    baseAmountIdr: number;
    actorEmail: string;
  }): Promise<SubscriptionRecord> {
    const s = await this.load();
    const now = new Date();
    const nowIso = now.toISOString();
    const periodEnd = new Date(
      now.getFullYear(),
      now.getMonth() + (input.billingCycle === 'annual' ? 12 : 1),
      now.getDate()
    ).toISOString();
    const existing = s.subscriptions.find((x) => x.tenantId === input.tenantId);

    if (existing) {
      existing.planCode = input.planCode;
      existing.status = input.status;
      existing.billingCycle = input.billingCycle;
      existing.outletCount = Math.max(1, input.outletCount);
      existing.baseAmountIdr = Math.max(0, Math.round(input.baseAmountIdr));
      existing.graceUntil =
        input.status === 'grace_period'
          ? new Date(now.getTime() + 7 * 86_400_000).toISOString()
          : null;
      existing.updatedBy = input.actorEmail;
      existing.updatedAt = nowIso;
      recordAuditEvent({
        actorUserId: input.actorEmail,
        actorRole: 'platform_owner',
        tenantId: input.tenantId,
        action: 'billing.subscription_updated',
        targetType: 'subscription',
        targetId: existing.id,
        reason: `Plan=${existing.planCode}, Status=${existing.status}, Outlets=${existing.outletCount}`,
      });
      await this.save(s);
      return existing;
    }

    const created: SubscriptionRecord = {
      id: `sub-${input.tenantId.replace(/^tenant-/, '')}-${Date.now().toString(36)}`,
      tenantId: input.tenantId,
      planCode: input.planCode,
      status: input.status,
      billingCycle: input.billingCycle,
      outletCount: Math.max(1, input.outletCount),
      baseAmountIdr: Math.max(0, Math.round(input.baseAmountIdr)),
      currency: 'IDR',
      currentPeriodStart: nowIso,
      currentPeriodEnd: periodEnd,
      graceUntil: input.status === 'grace_period' ? new Date(now.getTime() + 7 * 86_400_000).toISOString() : null,
      updatedBy: input.actorEmail,
      updatedAt: nowIso,
    };
    s.subscriptions.unshift(created);
    recordAuditEvent({
      actorUserId: input.actorEmail,
      actorRole: 'platform_owner',
      tenantId: input.tenantId,
      action: 'billing.subscription_created',
      targetType: 'subscription',
      targetId: created.id,
      reason: `Created ${created.planCode} subscription (${created.billingCycle})`,
    });
    await this.save(s);
    return created;
  }

  async generateInvoice(input: {
    tenantId: string;
    periodLabel: string;
    subtotalIdr: number;
    taxRatePct?: number;
    dueDays?: number;
    actorEmail: string;
  }): Promise<{ invoice: BillingInvoiceRecord; duplicate: boolean }> {
    const s = await this.load();
    const cleanPeriod = input.periodLabel.trim();
    // Idempotency guard: never generate duplicate non-void invoice for same tenant + period
    const existing = s.invoices.find(
      (i) => i.tenantId === input.tenantId && i.periodLabel === cleanPeriod && i.status !== 'void'
    );
    if (existing) {
      return { invoice: existing, duplicate: true };
    }
    const sub = s.subscriptions.find((x) => x.tenantId === input.tenantId);
    const subtotalIdr = Math.max(0, Math.round(input.subtotalIdr));
    const taxRate = Math.max(0, Math.min(30, Number(input.taxRatePct ?? 11)));
    const taxIdr = Math.round((subtotalIdr * taxRate) / 100);
    const totalIdr = subtotalIdr + taxIdr;
    const now = new Date();
    const due = new Date(now.getTime() + Math.max(1, input.dueDays ?? 14) * 86_400_000);
    const seq = String(s.invoices.length + 1).padStart(4, '0');
    const invoice: BillingInvoiceRecord = {
      id: `INV-${cleanPeriod.replace(/[^0-9A-Z]/gi, '')}-${seq}`,
      tenantId: input.tenantId,
      subscriptionId: sub?.id || 'manual-contract',
      periodLabel: cleanPeriod,
      subtotalIdr,
      taxIdr,
      totalIdr,
      status: 'issued',
      dueDate: due.toISOString().slice(0, 10),
      paidAt: null,
      paymentChannel: null,
      paymentProviderRef: null,
      dunningStage: 0,
      dunningLog: [],
      createdAt: now.toISOString(),
    };
    s.invoices.unshift(invoice);
    recordAuditEvent({
      actorUserId: input.actorEmail,
      actorRole: 'platform_owner',
      tenantId: input.tenantId,
      action: 'billing.invoice_generated',
      targetType: 'invoice',
      targetId: invoice.id,
      reason: `Issued ${invoice.id} for ${cleanPeriod} (Total IDR ${totalIdr})`,
    });
    await this.save(s);
    return { invoice, duplicate: false };
  }

  async reconcileInvoicePayment(input: {
    invoiceId: string;
    paymentChannel: string;
    paymentProviderRef: string;
    actorEmail: string;
  }): Promise<BillingInvoiceRecord> {
    const s = await this.load();
    const inv = s.invoices.find((i) => i.id === input.invoiceId);
    if (!inv) throw Object.assign(new Error(`Invoice not found: ${input.invoiceId}`), { statusCode: 404 });
    if (inv.status === 'void') throw Object.assign(new Error('Cannot settle a voided invoice.'), { statusCode: 409 });
    if (inv.status === 'paid') return inv; // idempotent

    inv.status = 'paid';
    inv.paidAt = new Date().toISOString();
    inv.paymentChannel = input.paymentChannel.trim();
    inv.paymentProviderRef = input.paymentProviderRef.trim();

    const sub = s.subscriptions.find((x) => x.tenantId === inv.tenantId);
    if (sub && (sub.status === 'past_due' || sub.status === 'grace_period' || sub.status === 'suspended')) {
      sub.status = 'active';
      sub.graceUntil = null;
      sub.updatedAt = new Date().toISOString();
      sub.updatedBy = input.actorEmail;
    }

    recordAuditEvent({
      actorUserId: input.actorEmail,
      actorRole: 'platform_owner',
      tenantId: inv.tenantId,
      action: 'billing.invoice_reconciled_paid',
      targetType: 'invoice',
      targetId: inv.id,
      reason: `Reconciled via ${inv.paymentChannel} (ref: ${inv.paymentProviderRef})`,
    });
    await this.save(s);
    return inv;
  }

  async advanceDunning(input: {
    invoiceId: string;
    note: string;
    actorEmail: string;
  }): Promise<{ invoice: BillingInvoiceRecord; subscriptionStatus: SubscriptionStatus | null }> {
    const s = await this.load();
    const inv = s.invoices.find((i) => i.id === input.invoiceId);
    if (!inv) throw Object.assign(new Error(`Invoice not found: ${input.invoiceId}`), { statusCode: 404 });
    if (inv.status === 'paid' || inv.status === 'void') {
      throw Object.assign(new Error(`Cannot advance dunning for ${inv.status} invoice.`), { statusCode: 409 });
    }

    inv.status = 'overdue';
    inv.dunningStage = Math.min(3, inv.dunningStage + 1);
    const stageActions: Record<number, string> = {
      1: 'Dunning Stage 1 — Payment Reminder Logged',
      2: 'Dunning Stage 2 — Grace Period Entered (7 days)',
      3: 'Dunning Stage 3 — Escalated for Tenant Suspension',
    };
    inv.dunningLog.unshift({
      stage: inv.dunningStage,
      action: stageActions[inv.dunningStage] || 'Dunning Escalation',
      note: input.note.trim() || stageActions[inv.dunningStage],
      actor: input.actorEmail,
      createdAt: new Date().toISOString(),
    });

    const sub = s.subscriptions.find((x) => x.tenantId === inv.tenantId);
    let nextSubStatus: SubscriptionStatus | null = null;
    if (sub) {
      if (inv.dunningStage === 1) sub.status = 'past_due';
      if (inv.dunningStage === 2) {
        sub.status = 'grace_period';
        sub.graceUntil = new Date(Date.now() + 7 * 86_400_000).toISOString();
      }
      if (inv.dunningStage >= 3) sub.status = 'suspended';
      sub.updatedAt = new Date().toISOString();
      sub.updatedBy = input.actorEmail;
      nextSubStatus = sub.status;
    }

    recordAuditEvent({
      actorUserId: input.actorEmail,
      actorRole: 'platform_owner',
      tenantId: inv.tenantId,
      action: `billing.dunning_stage_${inv.dunningStage}`,
      targetType: 'invoice',
      targetId: inv.id,
      reason: input.note.trim() || stageActions[inv.dunningStage],
    });
    await this.save(s);
    return { invoice: inv, subscriptionStatus: nextSubStatus };
  }

  // ==================== B. HQ MULTI-OUTLET BI (REAL AGGREGATED DATA ONLY) ====================
  async computeHqBi(tenantId: string, rangeDays = 30, branchFilter?: string | null): Promise<HqBiSnapshot> {
    const safeDays = Math.max(1, Math.min(365, Math.round(rangeDays || 30)));
    const cutoffMs = Date.now() - safeDays * 86_400_000;

    const orders = await readTenantAuthoritativeStore<ServerOrderRecord[]>(
      path.resolve(this.rootDir, 'data', 'ops-orders.json'),
      tenantId,
      []
    );
    const erp = await readTenantAuthoritativeStore<{ cashbookEntries?: Array<Record<string, unknown>> }>(
      path.resolve(this.rootDir, 'data', 'erp-state.json'),
      tenantId,
      {}
    );
    const siteConfig = await readTenantAuthoritativeStore<{ catalog?: { products?: Array<Record<string, unknown>> } } | null>(
      path.resolve(this.rootDir, 'data', 'site-config.json'),
      tenantId,
      null
    );
    const staffAccounts = await readAuthoritativeStore<Array<{ active?: boolean; status?: string; tenantId?: string; memberships?: Array<{ tenantId: string; status: string }> }>>(
      path.resolve(this.rootDir, 'data', 'staff-accounts.json'),
      []
    );

    const windowed = (Array.isArray(orders) ? orders : []).filter((o) => {
      if ((o.createdAt || 0) < cutoffMs) return false;
      if (branchFilter && (o.branchId || 'main-outlet') !== branchFilter) return false;
      return true;
    });

    const paid = windowed.filter(
      (o) => o.status !== 'cancelled' && o.paymentStatus === 'paid'
    );

    const grossRevenueIdr = paid.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const averageOrderValueIdr = paid.length > 0 ? Math.round(grossRevenueIdr / paid.length) : 0;

    const branchMap = new Map<string, { revenueIdr: number; orderCount: number }>();
    const productMap = new Map<string, { qty: number; revenueIdr: number }>();
    const payMap = new Map<string, { count: number; totalIdr: number }>();
    const dayMap = new Map<string, { revenueIdr: number; orders: number }>();

    for (const o of paid) {
      const bKey = o.branchId || 'main-outlet';
      const bCur = branchMap.get(bKey) || { revenueIdr: 0, orderCount: 0 };
      bCur.revenueIdr += Number(o.total) || 0;
      bCur.orderCount += 1;
      branchMap.set(bKey, bCur);

      const pm = o.paymentMethod || 'QRIS';
      const pCur = payMap.get(pm) || { count: 0, totalIdr: 0 };
      pCur.count += 1;
      pCur.totalIdr += Number(o.total) || 0;
      payMap.set(pm, pCur);

      const day = new Date(o.createdAt || Date.now()).toISOString().slice(0, 10);
      const dCur = dayMap.get(day) || { revenueIdr: 0, orders: 0 };
      dCur.revenueIdr += Number(o.total) || 0;
      dCur.orders += 1;
      dayMap.set(day, dCur);

      for (const it of o.items || []) {
        const cur = productMap.get(it.name) || { qty: 0, revenueIdr: 0 };
        cur.qty += Number(it.qty) || 0;
        cur.revenueIdr += (Number(it.price) || 0) * (Number(it.qty) || 0);
        productMap.set(it.name, cur);
      }
    }

    const expenses = (Array.isArray(erp.cashbookEntries) ? erp.cashbookEntries : [])
      .filter(
        (e) =>
          e &&
          e.type === 'out' &&
          !e.isReversed &&
          e.approvalStatus !== 'rejected' &&
          Number(e.createdAt || 0) >= cutoffMs
      )
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const catalogProducts = siteConfig?.catalog?.products || [];
    const lowStockItemCount = catalogProducts.filter(
      (p) => p.available === false || (typeof p.stock === 'number' && p.stock <= 10)
    ).length;

    const activeStaffCount = (Array.isArray(staffAccounts) ? staffAccounts : []).filter((a) => {
      if (!a.active || a.status !== 'approved') return false;
      if (Array.isArray(a.memberships) && a.memberships.length > 0) {
        return a.memberships.some((m) => m.tenantId === tenantId && m.status === 'active');
      }
      return a.tenantId === tenantId;
    }).length;

    return {
      tenantId,
      rangeDays: safeDays,
      branchFilter: branchFilter || null,
      generatedAt: new Date().toISOString(),
      dataSource: 'live-persisted-stores',
      kpis: {
        grossRevenueIdr,
        paidOrderCount: paid.length,
        totalOrderCount: windowed.length,
        averageOrderValueIdr,
        totalExpensesIdr: expenses,
        netOperatingSurplusIdr: grossRevenueIdr - expenses,
        lowStockItemCount,
        activeStaffCount,
      },
      branchComparison: Array.from(branchMap.entries()).map(([branchId, stats]) => ({
        branchId,
        revenueIdr: stats.revenueIdr,
        orderCount: stats.orderCount,
        aovIdr: stats.orderCount > 0 ? Math.round(stats.revenueIdr / stats.orderCount) : 0,
      })),
      topProducts: Array.from(productMap.entries())
        .map(([name, v]) => ({ name, ...v }))
        .sort((a, b) => b.revenueIdr - a.revenueIdr)
        .slice(0, 10),
      paymentMix: Array.from(payMap.entries())
        .map(([method, v]) => ({ method, ...v }))
        .sort((a, b) => b.totalIdr - a.totalIdr),
      dailyTrend: Array.from(dayMap.entries())
        .map(([date, v]) => ({ date, ...v }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  // ==================== C. FRANCHISE ROYALTY PORTAL ====================
  async getFranchiseOverview(tenantId: string) {
    const s = await this.load();
    const agreements = s.franchiseAgreements.filter((a) => a.tenantId === tenantId);
    const statements = s.royaltyStatements.filter((st) => st.tenantId === tenantId);
    return {
      agreements,
      statements,
      summary: {
        activeOutlets: agreements.filter((a) => a.status === 'active').length,
        avgComplianceScore:
          agreements.length > 0
            ? Math.round(agreements.reduce((sum, a) => sum + a.complianceScore, 0) / agreements.length)
            : 0,
        outstandingRoyaltyIdr: statements
          .filter((st) => st.status !== 'paid')
          .reduce((sum, st) => sum + st.totalDueIdr, 0),
        collectedRoyaltyIdr: statements
          .filter((st) => st.status === 'paid')
          .reduce((sum, st) => sum + st.totalDueIdr, 0),
      },
    };
  }

  async createFranchiseAgreement(
    tenantId: string,
    input: {
      franchiseeName: string;
      outletName: string;
      brandName: string;
      royaltyRatePct: number;
      marketingFeePct: number;
      fixedMonthlyFeeIdr: number;
      complianceScore?: number;
      actorEmail: string;
    }
  ): Promise<FranchiseAgreementRecord> {
    const s = await this.load();
    const nowIso = new Date().toISOString();
    const rec: FranchiseAgreementRecord = {
      id: `fra-${Date.now().toString(36)}`,
      tenantId,
      franchiseeName: input.franchiseeName.trim(),
      outletName: input.outletName.trim(),
      brandName: input.brandName.trim() || 'Primary Brand',
      status: 'active',
      royaltyRatePct: Math.max(0, Math.min(50, Number(input.royaltyRatePct))),
      marketingFeePct: Math.max(0, Math.min(25, Number(input.marketingFeePct))),
      fixedMonthlyFeeIdr: Math.max(0, Math.round(Number(input.fixedMonthlyFeeIdr) || 0)),
      complianceScore: Math.max(0, Math.min(100, Math.round(Number(input.complianceScore ?? 95)))),
      version: 1,
      effectiveFrom: nowIso.slice(0, 10),
      updatedBy: input.actorEmail,
      updatedAt: nowIso,
    };
    s.franchiseAgreements.unshift(rec);
    recordAuditEvent({
      actorUserId: input.actorEmail,
      actorRole: 'owner',
      tenantId,
      action: 'franchise.agreement_created',
      targetType: 'franchise_agreement',
      targetId: rec.id,
      reason: `${rec.franchiseeName} (${rec.outletName}) — ${rec.royaltyRatePct}% royalty + ${rec.marketingFeePct}% mkt`,
    });
    await this.save(s);
    return rec;
  }

  async calculateRoyaltyStatement(
    tenantId: string,
    input: { agreementId: string; periodKey: string; grossRevenueIdr: number; actorEmail: string }
  ): Promise<{ statement: RoyaltyStatementRecord; duplicate: boolean }> {
    const s = await this.load();
    const ag = s.franchiseAgreements.find((a) => a.id === input.agreementId && a.tenantId === tenantId);
    if (!ag) throw Object.assign(new Error('Franchise agreement not found for this tenant.'), { statusCode: 404 });

    const existing = s.royaltyStatements.find(
      (st) => st.agreementId === ag.id && st.periodKey === input.periodKey && st.tenantId === tenantId
    );
    if (existing) return { statement: existing, duplicate: true };

    const gross = Math.max(0, Math.round(input.grossRevenueIdr));
    const royaltyFeeIdr = Math.round((gross * ag.royaltyRatePct) / 100);
    const marketingFeeIdr = Math.round((gross * ag.marketingFeePct) / 100);
    const totalDueIdr = royaltyFeeIdr + marketingFeeIdr + ag.fixedMonthlyFeeIdr;

    const statement: RoyaltyStatementRecord = {
      id: `ROY-${input.periodKey.replace(/[^0-9]/g, '')}-${String(s.royaltyStatements.length + 1).padStart(3, '0')}`,
      tenantId,
      agreementId: ag.id,
      franchiseeName: ag.franchiseeName,
      outletName: ag.outletName,
      periodKey: input.periodKey,
      grossRevenueIdr: gross,
      royaltyRatePct: ag.royaltyRatePct,
      marketingFeePct: ag.marketingFeePct,
      royaltyFeeIdr,
      marketingFeeIdr,
      fixedFeeIdr: ag.fixedMonthlyFeeIdr,
      totalDueIdr,
      status: 'issued',
      agreementVersion: ag.version,
      calculatedBy: input.actorEmail,
      createdAt: new Date().toISOString(),
      paidAt: null,
    };
    s.royaltyStatements.unshift(statement);
    recordAuditEvent({
      actorUserId: input.actorEmail,
      actorRole: 'owner',
      tenantId,
      action: 'franchise.royalty_calculated',
      targetType: 'royalty_statement',
      targetId: statement.id,
      reason: `Period ${statement.periodKey}: IDR ${totalDueIdr} (${ag.royaltyRatePct}% of ${gross} + fixed ${ag.fixedMonthlyFeeIdr})`,
    });
    await this.save(s);
    return { statement, duplicate: false };
  }

  async updateRoyaltyStatementStatus(
    tenantId: string,
    statementId: string,
    status: RoyaltyStatementRecord['status'],
    actorEmail: string
  ): Promise<RoyaltyStatementRecord> {
    const s = await this.load();
    const st = s.royaltyStatements.find((x) => x.id === statementId && x.tenantId === tenantId);
    if (!st) throw Object.assign(new Error('Royalty statement not found.'), { statusCode: 404 });
    st.status = status;
    st.paidAt = status === 'paid' ? new Date().toISOString() : null;
    recordAuditEvent({
      actorUserId: actorEmail,
      actorRole: 'owner',
      tenantId,
      action: `franchise.royalty_${status}`,
      targetType: 'royalty_statement',
      targetId: st.id,
      reason: `Updated royalty statement ${st.id} to ${status}`,
    });
    await this.save(s);
    return st;
  }

  // ==================== D. INVESTOR PORTAL (STRICTLY PII-SAFE) ====================
  async getInvestorOverview(tenantId: string, platformStore: PlatformStore, actorEmail: string) {
    const s = await this.load();
    const [bi, tenant, activeFeatures] = await Promise.all([
      this.computeHqBi(tenantId, 30),
      platformStore.getTenantById(tenantId),
      platformStore.getActiveFeatureKeys(tenantId),
    ]);

    recordAuditEvent({
      actorUserId: actorEmail,
      actorRole: 'investor_viewer',
      tenantId,
      action: 'investor.portal_viewed',
      targetType: 'investor_overview',
      targetId: tenantId,
      reason: 'Curated PII-safe investor dashboard accessed',
    });

    const nowMs = Date.now();
    return {
      tenant: tenant
        ? { id: tenant.id, name: tenant.name, plan: tenant.plan, status: tenant.status, outlets: tenant.outlets }
        : null,
      piiSafeGuarantee: true,
      financialSummary: {
        periodDays: 30,
        grossRevenueIdr: bi.kpis.grossRevenueIdr,
        paidOrderCount: bi.kpis.paidOrderCount,
        averageOrderValueIdr: bi.kpis.averageOrderValueIdr,
        totalExpensesIdr: bi.kpis.totalExpensesIdr,
        netOperatingSurplusIdr: bi.kpis.netOperatingSurplusIdr,
      },
      branchPerformance: bi.branchComparison,
      dailyTrend: bi.dailyTrend,
      activeModuleCount: activeFeatures.length,
      documents: s.investorDocuments
        .filter((d) => d.tenantId === tenantId)
        .map((d) => ({ ...d, expired: Date.parse(d.expiresAt) < nowMs })),
      updates: s.investorUpdates.filter((u) => u.tenantId === tenantId),
    };
  }

  async publishInvestorDocument(
    tenantId: string,
    input: {
      title: string;
      category: InvestorDocumentRecord['category'];
      periodLabel: string;
      summary: string;
      expiryDays?: number;
      actorEmail: string;
    }
  ): Promise<InvestorDocumentRecord> {
    const s = await this.load();
    const now = new Date();
    const doc: InvestorDocumentRecord = {
      id: `invdoc-${Date.now().toString(36)}`,
      tenantId,
      title: input.title.trim(),
      category: input.category,
      periodLabel: input.periodLabel.trim(),
      summary: input.summary.trim(),
      shareToken: crypto.randomBytes(16).toString('hex'),
      expiresAt: new Date(now.getTime() + Math.max(1, Math.min(365, input.expiryDays ?? 30)) * 86_400_000).toISOString(),
      publishedBy: input.actorEmail,
      publishedAt: now.toISOString(),
    };
    s.investorDocuments.unshift(doc);
    recordAuditEvent({
      actorUserId: input.actorEmail,
      actorRole: 'owner',
      tenantId,
      action: 'investor.document_published',
      targetType: 'investor_document',
      targetId: doc.id,
      reason: `Published ${doc.title} (${doc.periodLabel})`,
    });
    await this.save(s);
    return doc;
  }

  async publishInvestorUpdate(
    tenantId: string,
    input: { headline: string; highlights: string[]; actorEmail: string }
  ): Promise<InvestorUpdateRecord> {
    const s = await this.load();
    const upd: InvestorUpdateRecord = {
      id: `invupd-${Date.now().toString(36)}`,
      tenantId,
      headline: input.headline.trim(),
      highlights: input.highlights.map((h) => h.trim()).filter(Boolean),
      publishedBy: input.actorEmail,
      publishedAt: new Date().toISOString(),
    };
    s.investorUpdates.unshift(upd);
    await this.save(s);
    return upd;
  }
}
