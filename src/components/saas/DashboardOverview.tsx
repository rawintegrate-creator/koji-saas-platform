import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CircleAlert,
  Globe,
  MessageSquare,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard metrics.');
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
      : 'bg-amber-50 text-amber-700 border-amber-200';

  const checklist = [
    { key: 'businessProfile', label: 'Business profile configured', ok: Boolean(onboarding.businessProfile) },
    { key: 'primaryBranch', label: 'Primary branch provisioned in database', ok: Boolean(onboarding.primaryBranch) },
    { key: 'ownerMembership', label: 'Verified owner membership active', ok: Boolean(onboarding.ownerMembership) },
    { key: 'commerceInitialized', label: 'Native KOJI Commerce schema initialized', ok: Boolean(onboarding.commerceInitialized) },
    { key: 'dbInvariantsVerified', label: 'Super Admin DB invariant check passed', ok: Boolean(onboarding.dbInvariantsVerified) },
    { key: 'paymentProviderVerified', label: 'Live payment gateway verified', ok: Boolean(onboarding.paymentProviderVerified) },
    { key: 'channelsConnected', label: 'External messaging channels connected', ok: Boolean(onboarding.channelsConnected) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900">{tenantName}</h1>
            <span className={`koji-saas-badge ${statusStyle}`}>
              {String(status).replace(/_/g, ' ').toUpperCase()}
            </span>
            <span className="koji-saas-badge bg-zinc-100 text-zinc-700 border-zinc-200">
              {websiteType === 'flagship_3d' ? 'Flagship 3D Experience' : 'Standard Website Builder'}
            </span>
          </div>
          <p className="text-sm text-zinc-500 mt-1">
            Tenant workspace powered by <span className="font-semibold text-zinc-800">KOJI</span> (RAW DIGITAL TECH). All metrics come directly from live tenant-scoped records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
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

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Commerce Revenue', value: formatIdrCompact(kpis.revenueIdr), icon: ShoppingBag, target: 'commerce', hint: `${kpis.ordersCount} active orders` },
          { label: 'Catalog Products', value: String(kpis.productsCount), icon: Package, target: 'commerce', hint: 'Native KOJI Commerce' },
          { label: 'Customers', value: String(kpis.customersCount), icon: Users, target: 'commerce', hint: `${kpis.branchesCount} active branches` },
          { label: 'Inbox & Approvals', value: String(kpis.openInboxCount + kpis.pendingApprovals), icon: MessageSquare, target: 'inbox', hint: `${kpis.openInboxCount} open · ${kpis.pendingApprovals} AI pending` },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigateModule(card.target)}
            className="koji-saas-card p-4 text-left hover:border-zinc-300 transition-colors group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{card.label}</span>
              <card.icon className="w-4 h-4 text-zinc-400 group-hover:text-[#596B42] transition-colors" />
            </div>
            <div className="text-xl sm:text-2xl font-bold text-zinc-900 mt-2 tracking-tight">
              {loading ? '—' : card.value}
            </div>
            <p className="text-xs text-zinc-500 mt-1">{card.hint}</p>
          </button>
        ))}
      </div>

      {/* Onboarding & Quick Workspaces */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="koji-saas-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">Quick Workspaces</h2>
              <p className="text-xs text-zinc-500">Jump directly into any KOJI SaaS module.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { id: 'website', title: websiteType === 'flagship_3d' ? 'Flagship 3D Site & CMS' : 'Website Builder Studio', desc: websiteType === 'flagship_3d' ? 'Manage KOJI SPACE showcase while preserving 3D scene.' : 'Customize 9 templates, drag sections, preview, publish & rollback.', icon: Globe },
              { id: 'commerce', title: 'KOJI Commerce Engine', desc: 'Products, variants, collections, orders, discounts, checkout & analytics.', icon: ShoppingBag },
              { id: 'operations', title: 'F&B Operations (POS / KDS / ERP)', desc: 'Full existing cashier, kitchen queue, inventory, procurement, HR & finance.', icon: Store },
              { id: 'inbox', title: 'Unified Inbox & Channels', desc: 'Website & order chats, assignment, SLA & honest channel status.', icon: MessageSquare },
              { id: 'ai', title: 'KOJI AI & Approval Center', desc: 'Governance, human approvals for refunds/discounts & cost monitoring.', icon: Sparkles },
              { id: 'settings', title: 'Branches, Team & Security', desc: 'Multi-branch grants, RBAC roles, domains & tenant audit logs.', icon: ShieldCheck },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigateModule(item.id)}
                className="p-3.5 rounded-xl border border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/70 text-left flex items-start gap-3 transition-colors group"
              >
                <div className="w-9 h-9 rounded-lg bg-zinc-100 group-hover:bg-[#596B42]/10 flex items-center justify-center shrink-0 transition-colors">
                  <item.icon className="w-4 h-4 text-zinc-700 group-hover:text-[#596B42]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-900 truncate">{item.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#596B42] shrink-0" />
                  </div>
                  <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">{item.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="koji-saas-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <Building2 className="w-4 h-4 text-[#596B42]" />
            <h2 className="text-sm font-semibold text-zinc-900">Tenant Readiness Checklist</h2>
          </div>
          <p className="text-xs text-zinc-500 mb-3">
            ACTIVE status is only granted server-side after real database invariant checks pass.
          </p>
          <ul className="space-y-2.5">
            {checklist.map((item) => (
              <li key={item.key} className="flex items-center gap-2.5 text-xs">
                {item.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <CircleAlert className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <span className={item.ok ? 'text-zinc-800' : 'text-zinc-500'}>{item.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Recent Audit Activity */}
      <div className="koji-saas-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">Recent Tenant Audit Activity</h2>
            <p className="text-xs text-zinc-500">Immutable server-recorded events scoped strictly to {tenantName}.</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateModule('settings')}
            className="text-xs font-medium text-[#596B42] hover:underline"
          >
            View all
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="koji-saas-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {(data?.recentAudit || []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center text-zinc-400 py-8">
                    No audit events recorded yet for this tenant.
                  </td>
                </tr>
              ) : (
                (data.recentAudit as any[]).map((ev) => (
                  <tr key={ev.id}>
                    <td className="whitespace-nowrap text-xs text-zinc-500">
                      {new Date(ev.created_at).toLocaleString()}
                    </td>
                    <td className="font-medium text-zinc-900">{ev.actor_email}</td>
                    <td>
                      <span className="koji-saas-badge bg-zinc-100 text-zinc-700 border-zinc-200">
                        {ev.action}
                      </span>
                    </td>
                    <td className="text-xs text-zinc-500">
                      {ev.target_type} {ev.target_id ? `· ${ev.target_id}` : ''}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
