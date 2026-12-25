import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  CircleAlert,
  Cpu,
  Globe,
  Landmark,
  Layers,
  MessageSquare,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatIdrCompact, type SaasApiClient } from '../../services/saasApi';

interface DashboardOverviewProps {
  api: SaasApiClient;
  tenantName: string;
  websiteType: 'flagship_3d' | 'standard_builder';
  tenantSlug: string;
  onNavigateModule: (moduleId: string) => void;
}

export function DashboardOverview({
  api,
  tenantName,
  websiteType,
  tenantSlug,
  onNavigateModule,
}: DashboardOverviewProps) {
  const [data, setData] = useState<any>(null);
  const [pnl, setPnl] = useState<any>(null);
  const [kdsCount, setKdsCount] = useState(0);
  const [outboxCount, setOutboxCount] = useState(0);
  const [readyInfo, setReadyInfo] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, pnlRes, kdsRes, obRes, readyRes] = await Promise.allSettled([
        api.getDashboard(),
        api.financePnl(),
        api.kdsTickets(),
        api.txOutbox(),
        api.systemReady(),
      ]);
      if (dash.status === 'fulfilled') setData(dash.value);
      else setError(dash.reason instanceof Error ? dash.reason.message : 'Unable to load dashboard metrics.');
      if (pnlRes.status === 'fulfilled') setPnl(pnlRes.value);
      if (kdsRes.status === 'fulfilled') {
        const active = (kdsRes.value.tickets || []).filter((t: any) => !['fulfilled', 'cancelled'].includes(String(t.status)));
        setKdsCount(active.length);
      }
      if (obRes.status === 'fulfilled') setOutboxCount((obRes.value.events || []).length);
      if (readyRes.status === 'fulfilled') setReadyInfo(readyRes.value);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [tenantSlug]);

  const kpis = data?.kpis || {
    revenueIdr: 0,
    ordersCount: 0,
    productsCount: 0,
    customersCount: 0,
    branchesCount: 0,
    openInboxCount: 0,
    pendingApprovals: 0,
  };
  const onboarding = data?.tenant?.onboarding || {};
  const status = data?.tenant?.status || 'pending_verification';

  const statusStyle =
    status === 'active'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'suspended'
      ? 'bg-red-50 text-red-700 border-red-200'
      : 'bg-amber-50 text-amber-800 border-amber-200';

  const checklist = [
    { key: 'businessProfile', label: 'Business profile configured', ok: Boolean(onboarding.businessProfile) },
    { key: 'primaryBranch', label: 'Primary branch provisioned in database', ok: Boolean(onboarding.primaryBranch) },
    { key: 'ownerMembership', label: 'Verified owner membership active', ok: Boolean(onboarding.ownerMembership) },
    { key: 'commerceInitialized', label: 'Native KOJI Commerce schema initialized', ok: Boolean(onboarding.commerceInitialized) },
    { key: 'dbInvariantsVerified', label: 'Super Admin DB invariant check passed', ok: Boolean(onboarding.dbInvariantsVerified) },
    { key: 'paymentProviderVerified', label: 'Live payment gateway verified', ok: Boolean(onboarding.paymentProviderVerified) },
    { key: 'channelsConnected', label: 'External messaging channels connected', ok: Boolean(onboarding.channelsConnected) },
  ];
  const completedCount = checklist.filter((c) => c.ok).length;

  const financeChartData = [
    { name: 'GL Revenue', amount: Number(pnl?.revenueIdr || 0) },
    { name: 'COGS', amount: Number(pnl?.cogsIdr || 0) },
    { name: 'Gross Profit', amount: Number(pnl?.grossProfitIdr || 0) },
    { name: 'Net Profit', amount: Number(pnl?.netProfitIdr || 0) },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="koji-saas-card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#26382B]">{tenantName}</h1>
            <span className={`koji-saas-badge ${statusStyle}`}>
              {String(status).replace(/_/g, ' ').toUpperCase()}
            </span>
            <span className="koji-saas-badge bg-[#596B42]/12 text-[#26382B] border-[#596B42]/25">
              {websiteType === 'flagship_3d' ? 'Flagship 3D Tenant' : 'Standard Website Builder'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#5E685C] mt-1">
            Command Center powered by <span className="font-semibold text-[#26382B]">KOJI SaaS</span> (RAW DIGITAL TECH). All numbers below come directly from live tenant-scoped SQL tables.
          </p>
          {readyInfo && (
            <div className="flex flex-wrap items-center gap-2 mt-2.5 text-[11px] text-[#34432D]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-semibold text-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Runtime Ready
              </span>
              <span className="rounded-full bg-[#F3F5F0] border border-[#DCE0DC] px-2.5 py-0.5 font-mono">
                DB: {readyInfo.dbProvider}
              </span>
              <span className="rounded-full bg-[#F3F5F0] border border-[#DCE0DC] px-2.5 py-0.5 font-mono">
                Storage: {readyInfo.storageProvider}
              </span>
              <span className="rounded-full bg-[#F3F5F0] border border-[#DCE0DC] px-2.5 py-0.5 font-mono">
                Outbox cycles: {readyInfo.outboxWorker?.cycles ?? 0}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('tx_engine')}
            className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Cpu className="w-3.5 h-3.5 text-[#596B42]" />
            Transaction Engine
          </button>
          <a
            href={`/t/${tenantSlug}`}
            target="_blank"
            rel="noreferrer"
            className="koji-saas-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Globe className="w-3.5 h-3.5" />
            View Public Site
          </a>
        </div>
      </div>

      {error && (
        <div className="koji-saas-card p-4 border-red-200 bg-red-50 text-red-700 text-sm flex items-center gap-2">
          <CircleAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Commerce Rev', value: formatIdrCompact(kpis.revenueIdr), icon: ShoppingBag, target: 'commerce', hint: `${kpis.ordersCount} orders` },
          { label: 'GL Net Profit', value: formatIdrCompact(pnl?.netProfitIdr || 0), icon: Landmark, target: 'finance_ledger', hint: 'Double-entry SQL' },
          { label: 'Catalog SKUs', value: String(kpis.productsCount), icon: Package, target: 'commerce', hint: 'Native Commerce' },
          { label: 'Live KDS', value: String(kdsCount), icon: ChefHat, target: 'tx_engine', hint: 'Active kitchen queue' },
          { label: 'Outbox Events', value: String(outboxCount), icon: Activity, target: 'tx_engine', hint: 'Idempotent bus' },
          { label: 'Inbox & AI', value: String(kpis.openInboxCount + kpis.pendingApprovals), icon: MessageSquare, target: 'inbox', hint: `${kpis.customersCount} customers` },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigateModule(card.target)}
            className="koji-saas-card p-4 text-left hover:border-[#A6B392] transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5E685C]">{card.label}</span>
              <card.icon className="w-4 h-4 text-[#A6B392] group-hover:text-[#596B42] transition-colors" />
            </div>
            <div className="text-lg sm:text-xl font-extrabold text-[#26382B] mt-2 tracking-tight">
              {loading ? '—' : card.value}
            </div>
            <p className="text-[11px] text-[#5E685C] mt-1 truncate">{card.hint}</p>
          </button>
        ))}
      </div>

      {/* Real SQL Financial Chart + Onboarding Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="koji-saas-card p-5 lg:col-span-2 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-[#26382B]">Double-Entry Financial Overview (Live GL)</h2>
              <p className="text-xs text-[#5E685C]">
                Directly queried from balanced tenant journal entries (zero hardcoded or simulated metrics).
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('finance_ledger')}
              className="text-xs font-semibold text-[#596B42] hover:text-[#26382B] inline-flex items-center gap-1"
            >
              Open GL <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={financeChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE0DC" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#34432D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#5E685C' }} tickFormatter={(v) => formatIdrCompact(Number(v))} width={64} />
                <Tooltip
                  formatter={(value: any) => [formatIdrCompact(Number(value || 0)), 'Amount']}
                  contentStyle={{ borderRadius: 12, borderColor: '#DCE0DC', fontSize: 12 }}
                />
                <Bar dataKey="amount" fill="#596B42" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Honest Onboarding Checklist */}
        <div className="koji-saas-card p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#26382B]">Tenant Readiness</h2>
              <p className="text-xs text-[#5E685C]">
                {completedCount}/{checklist.length} verified checks
              </p>
            </div>
            <span className="koji-saas-badge bg-[#596B42]/12 text-[#26382B]">
              {Math.round((completedCount / checklist.length) * 100)}%
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#EAEDE7] overflow-hidden mb-3">
            <div
              className="h-full bg-[#596B42] transition-all"
              style={{ width: `${Math.round((completedCount / checklist.length) * 100)}%` }}
            />
          </div>
          <ul className="space-y-2 text-xs">
            {checklist.map((item) => (
              <li key={item.key} className="flex items-center gap-2 text-[#252A25]">
                {item.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <span className="w-3.5 h-3.5 rounded-full border border-[#C6CDC5] shrink-0" />
                )}
                <span className={item.ok ? 'font-medium' : 'text-[#5E685C]'}>{item.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Quick Workspaces Grid */}
      <div className="koji-saas-card p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-bold text-[#26382B]">Unified SaaS Modules</h2>
            <p className="text-xs text-[#5E685C]">Jump directly into any operational, commerce, finance, or AI workspace.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { id: 'tx_engine', title: 'Transaction Engine (KDS · BOM · Outbox)', desc: 'Live kitchen tickets, versioned recipe BOM, Trigger.dev outbox replay & split-tender POS.', icon: Layers },
            { id: 'commerce', title: 'Native KOJI Commerce', desc: 'Products, variants, collections, Menu → Commerce 1-click sync, orders, discounts & analytics.', icon: ShoppingBag },
            { id: 'ops_pos', title: 'POS Cashier & Floor', desc: 'Fast F&B cashier, dine-in table map, QR ordering, shifts & store readiness.', icon: Store },
            { id: 'finance_ledger', title: 'Double-Entry Finance & Stock Ledger', desc: 'Chart of accounts, balanced journals, P&L, Trial Balance & immutable stock movements.', icon: Landmark },
            { id: 'website', title: websiteType === 'flagship_3d' ? 'Flagship 3D Site & CMS' : 'Website Builder Studio', desc: websiteType === 'flagship_3d' ? 'Manage KOJI SPACE showcase while preserving 3D scene.' : '9 non-3D templates, visual section editor, preview, publish & rollback.', icon: Globe },
            { id: 'inbox', title: 'Unified Inbox & Channels', desc: 'Website & order chats, saved replies, SLA analytics & honest channel connection status.', icon: MessageSquare },
            { id: 'bi_automations', title: 'BI, CRM & Automations', desc: 'Customer segments, consent tracking, durable n8n-style automations & SQL BI exports.', icon: Users },
            { id: 'ai', title: 'KOJI AI & Approval Center', desc: 'Tenant-isolated AI copilot, knowledge retrieval & human approval center.', icon: Sparkles },
            { id: 'settings', title: 'Team, TOTP MFA & Security', desc: 'Multi-branch grants, RBAC, QR TOTP MFA enrollment, custom domains & audit logs.', icon: ShieldCheck },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigateModule(item.id)}
              className="p-3.5 rounded-2xl border border-[#DCE0DC] bg-white/70 hover:border-[#596B42] hover:bg-white text-left flex items-start gap-3 transition-all group"
            >
              <div className="w-9 h-9 rounded-xl bg-[#596B42]/10 group-hover:bg-[#34432D] flex items-center justify-center shrink-0 transition-colors">
                <item.icon className="w-4 h-4 text-[#34432D] group-hover:text-white transition-colors" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#26382B] flex items-center gap-1">
                  <span className="truncate">{item.title}</span>
                  <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                </div>
                <p className="text-[11px] text-[#5E685C] mt-0.5 leading-relaxed">{item.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
