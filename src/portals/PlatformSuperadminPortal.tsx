import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Database,
  FileClock,
  Flag,
  Inbox,
  KeyRound,
  Layers,
  LifeBuoy,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { KojiSaasWordmark } from '../components/shared/KojiBrand';
import { KojiThemeSwitch } from '../components/ui/KojiThemeSwitch';
import { KojiDataGrid } from '../components/ui/KojiDataGrid';
import { SpotlightCard } from '../components/ui/adopted/SpotlightCard';
import { CountUpNumber } from '../components/ui/adopted/CountUpNumber';
import { KojiPageTransition } from '../design-system/motion';
import {
  advanceBillingDunning,
  fetchBillingOverview,
  fetchFeatureFlags,
  fetchSupportTickets,
  fetchTenantQuota,
  generateBillingInvoice,
  reconcileBillingInvoice,
  updateSupportTicket,
  updateTenantQuota,
  upsertBillingSubscription,
  upsertFeatureFlag,
  type BillingInvoiceRecord,
  type PlatformFeatureFlag,
  type PlatformSupportTicket,
  type SubscriptionRecord,
  type TenantQuotaRecord,
} from '../services/ecosystemService';
import { usePortalSession } from '../context/PortalSessionContext';
import {
  createTenant,
  fetchAuditEvents,
  fetchFeatureCatalog,
  fetchInfraStatus,
  fetchPlatformHealth,
  fetchPlatformLeads,
  fetchTenantEntitlements,
  fetchTenants,
  provisionTenantUserAccount,
  updatePlatformLead,
  updateTenantEntitlement,
  updateTenantStatus,
  type AuditEventDto,
  type InfraProviderDto,
  type LeadStatusDto,
  type PlatformFeatureDto,
  type PlatformHealthDto,
  type PlatformLeadDto,
  type PlatformTenantDto,
  type TenantEntitlementDto,
} from '../services/platformService';

type SuperadminSection = 'command' | 'tenants' | 'entitlements' | 'billing' | 'leads' | 'ops' | 'audit';

const LEAD_STATUS_OPTIONS: LeadStatusDto[] = [
  'new',
  'contacted',
  'qualified',
  'proposal_sent',
  'converted',
  'archived',
];

export default function PlatformSuperadminPortal() {
  const { context, loading: sessionLoading, signOut, navigatePortal, setActiveTenantId } = usePortalSession();
  const [section, setSection] = useState<SuperadminSection>('command');

  const [health, setHealth] = useState<PlatformHealthDto | null>(null);
  const [catalog, setCatalog] = useState<PlatformFeatureDto[]>([]);
  const [tenants, setTenants] = useState<PlatformTenantDto[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('');
  const [entitlements, setEntitlements] = useState<TenantEntitlementDto[]>([]);
  const [commerceEnt, setCommerceEnt] = useState<Record<string, boolean> | null>(null);
  const [leads, setLeads] = useState<PlatformLeadDto[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [audit, setAudit] = useState<AuditEventDto[]>([]);
  const [tickets, setTickets] = useState<PlatformSupportTicket[]>([]);
  const [flags, setFlags] = useState<PlatformFeatureFlag[]>([]);
  const [quota, setQuota] = useState<TenantQuotaRecord | null>(null);
  const [infraProviders, setInfraProviders] = useState<InfraProviderDto[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [invoices, setInvoices] = useState<BillingInvoiceRecord[]>([]);
  const [billingSummary, setBillingSummary] = useState<{ activeSubscriptions: number; pastDueOrGrace: number; openInvoices: number; collectedIdr: number; outstandingIdr: number } | null>(null);
  const [invPeriod, setInvPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [invSubtotal, setInvSubtotal] = useState(2500000);
  const [subPlan, setSubPlan] = useState<SubscriptionRecord['planCode']>('enterprise');
  const [subStatus, setSubStatus] = useState<SubscriptionRecord['status']>('active');
  const [flagKey, setFlagKey] = useState('');
  const [flagRollout, setFlagRollout] = useState(50);
  const [provEmail, setProvEmail] = useState('');
  const [provName, setProvName] = useState('');
  const [provPassword, setProvPassword] = useState('');
  const [provRole, setProvRole] = useState('owner');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  // Forms
  const [newTenantName, setNewTenantName] = useState('');
  const [newTenantPlan, setNewTenantPlan] = useState<PlatformTenantDto['plan']>('starter');
  const [statusReason, setStatusReason] = useState('');

  const [grantKey, setGrantKey] = useState('rnd.product_development');
  const [grantSource, setGrantSource] = useState<TenantEntitlementDto['source']>('override');
  const [grantEnabled, setGrantEnabled] = useState(true);
  const [grantExpiryDays, setGrantExpiryDays] = useState('');
  const [grantReason, setGrantReason] = useState('');

  const [leadFilterStatus, setLeadFilterStatus] = useState<'all' | LeadStatusDto>('all');
  const [leadNote, setLeadNote] = useState('');
  const [leadAssignee, setLeadAssignee] = useState('');
  const [leadNextStatus, setLeadNextStatus] = useState<LeadStatusDto>('contacted');

  const canAccess = Boolean(context?.authenticated && context.capabilities?.canAccessPlatform);

  const loadAll = useCallback(async () => {
    if (!canAccess) return;
    setBusy(true);
    try {
      const [h, c, tRes, lRes, aRes, tktRes, flgRes, infRes, billRes] = await Promise.all([
        fetchPlatformHealth(),
        fetchFeatureCatalog(),
        fetchTenants(),
        fetchPlatformLeads(),
        fetchAuditEvents(),
        fetchSupportTickets(),
        fetchFeatureFlags(),
        fetchInfraStatus().catch(() => ({ providers: [] })),
        fetchBillingOverview().catch(() => ({ subscriptions: [], invoices: [], summary: { activeSubscriptions: 0, pastDueOrGrace: 0, openInvoices: 0, collectedIdr: 0, outstandingIdr: 0 } })),
      ]);
      setHealth(h);
      setCatalog(c.features);
      setTenants(tRes.tenants);
      setLeads(lRes.leads);
      setAudit(aRes.events);
      setTickets(tktRes.tickets);
      setFlags(flgRes.flags);
      setInfraProviders(infRes.providers);
      setSubscriptions(billRes.subscriptions);
      setInvoices(billRes.invoices);
      setBillingSummary(billRes.summary);

      const targetTenant = selectedTenantId || tRes.tenants[0]?.id || '';
      if (targetTenant) {
        setSelectedTenantId(targetTenant);
        const [eRes, qRes, ceRes] = await Promise.all([
          fetchTenantEntitlements(targetTenant),
          fetchTenantQuota(targetTenant),
          fetch(`/api/platform/commerce-entitlements/${encodeURIComponent(targetTenant)}`)
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);
        setEntitlements(eRes.entitlements);
        setQuota(qRes.quota);
        if (ceRes?.entitlements) setCommerceEnt(ceRes.entitlements);
      }
      if (!selectedLeadId && lRes.leads[0]) {
        setSelectedLeadId(lRes.leads[0].id);
        setLeadNextStatus(lRes.leads[0].status);
        setLeadAssignee(lRes.leads[0].assignedTo || '');
      }
    } catch (err) {
      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Failed to load platform data.' });
    } finally {
      setBusy(false);
    }
  }, [canAccess, selectedLeadId, selectedTenantId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSelectTenant = async (tenantId: string) => {
    setSelectedTenantId(tenantId);
    try {
      const [eRes, ceRes] = await Promise.all([
        fetchTenantEntitlements(tenantId),
        fetch(`/api/platform/commerce-entitlements/${encodeURIComponent(tenantId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      setEntitlements(eRes.entitlements);
      if (ceRes?.entitlements) setCommerceEnt(ceRes.entitlements);
    } catch (err) {
      setFeedback({ tone: 'error', msg: (err as Error).message });
    }
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTenantName.trim()) return;
    setFeedback(null);
    try {
      const slug = newTenantName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const res = await createTenant({ name: newTenantName.trim(), slug, plan: newTenantPlan });
      setNewTenantName('');
      setSelectedTenantId(res.tenant.id);
      setFeedback({ tone: 'success', msg: `Provisioned tenant ${res.tenant.name} (${res.tenant.id}).` });
      await loadAll();
    } catch (err) {
      setFeedback({ tone: 'error', msg: (err as Error).message });
    }
  };

  const handleTenantLifecycle = async (nextStatus: PlatformTenantDto['status']) => {
    if (!selectedTenantId) return;
    if (!statusReason.trim()) {
      setFeedback({ tone: 'error', msg: 'Provide a mandatory audit reason before changing tenant status.' });
      return;
    }
    try {
      await updateTenantStatus(selectedTenantId, { status: nextStatus, reason: statusReason.trim() });
      setStatusReason('');
      setFeedback({ tone: 'success', msg: `Tenant ${selectedTenantId} updated to ${nextStatus}.` });
      await loadAll();
    } catch (err) {
      setFeedback({ tone: 'error', msg: (err as Error).message });
    }
  };

  const handleApplyEntitlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenantId || !grantReason.trim()) {
      setFeedback({ tone: 'error', msg: 'Tenant and mandatory audit reason are required.' });
      return;
    }
    const daysNum = Number(grantExpiryDays);
    const effectiveUntil =
      grantExpiryDays.trim() && Number.isFinite(daysNum) && daysNum > 0
        ? Date.now() + daysNum * 24 * 60 * 60 * 1000
        : null;
    try {
      await updateTenantEntitlement(selectedTenantId, {
        featureKey: grantKey,
        source: grantSource,
        isEnabled: grantEnabled,
        effectiveUntil,
        reason: grantReason.trim(),
      });
      setGrantReason('');
      setGrantExpiryDays('');
      setFeedback({ tone: 'success', msg: `Entitlement ${grantKey} updated & audited.` });
      await loadAll();
    } catch (err) {
      setFeedback({ tone: 'error', msg: (err as Error).message });
    }
  };

  const handleUpdateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeadId) return;
    try {
      await updatePlatformLead(selectedLeadId, {
        status: leadNextStatus,
        assignedTo: leadAssignee.trim() || null,
        note: leadNote.trim() || undefined,
      });
      setLeadNote('');
      setFeedback({ tone: 'success', msg: `Lead ${selectedLeadId} updated.` });
      await loadAll();
    } catch (err) {
      setFeedback({ tone: 'error', msg: (err as Error).message });
    }
  };

  const selectedTenant = tenants.find((t) => t.id === selectedTenantId) || null;
  const filteredLeads =
    leadFilterStatus === 'all' ? leads : leads.filter((l) => l.status === leadFilterStatus);
  const selectedLead = leads.find((l) => l.id === selectedLeadId) || filteredLeads[0] || null;

  const catalogColumns = useMemo<ColumnDef<PlatformFeatureDto, unknown>[]>(
    () => [
      { accessorKey: 'moduleNumber', header: '#', cell: (i) => <span className="font-mono text-[#64676D]">{String(i.getValue())}</span> },
      { accessorKey: 'name', header: 'Module', cell: (i) => <span className="font-semibold text-[#181B1D]">{String(i.getValue())}</span> },
      { accessorKey: 'key', header: 'Feature Key', cell: (i) => <span className="font-mono text-xs text-[#64676D]">{String(i.getValue())}</span> },
      { accessorKey: 'category', header: 'Category', cell: (i) => <span className="uppercase text-[10px] font-bold text-[#64676D]">{String(i.getValue())}</span> },
      {
        id: 'tenantState',
        header: `State (${selectedTenantId || 'Tenant'})`,
        cell: ({ row }) => {
          const ent = entitlements.find((e) => e.featureKey === row.original.key);
          if (!ent) return <span className="px-2 py-0.5 rounded-full bg-[#F0F1F3] text-[#64676D] text-[10px] font-semibold">Not Granted</span>;
          const expired = ent.effectiveUntil != null && ent.effectiveUntil <= Date.now();
          if (expired) return <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold">Expired</span>;
          return ent.isEnabled ? (
            <span className="px-2 py-0.5 rounded-full bg-[#ECFDF3] text-[#16834A] text-[10px] font-semibold">Active ({ent.source})</span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-semibold">Revoked</span>
          );
        },
      },
    ],
    [entitlements, selectedTenantId]
  );

  if (sessionLoading) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center gap-2 text-sm text-[#52585D]">
        <Loader2 className="w-4 h-4 animate-spin text-[#E85B19]" />
        <span>Loading Platform Superadmin...</span>
      </div>
    );
  }

  if (!context?.authenticated) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#DFE3DB] rounded-3xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-[#E85B19] mx-auto" />
          <h1 className="text-xl font-extrabold text-[#181B1D]">Platform Authentication Required</h1>
          <p className="text-xs text-[#64676D]">
            `/platform` is restricted exclusively to authorized RAW DIGITAL TECH platform administrators.
          </p>
          <button
            type="button"
            onClick={() => navigatePortal('/auth')}
            className="px-5 h-11 rounded-xl bg-[#E85B19] text-white text-sm font-semibold cursor-pointer"
          >
            Go to Centralized Sign In
          </button>
        </div>
      </div>
    );
  }

  if (!canAccess) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#DFE3DB] rounded-3xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="text-xl font-extrabold text-[#181B1D]">Access Denied (403)</h1>
          <p className="text-xs text-[#64676D]">
            Your account ({context.actor?.email}) holds role <strong>{context.actor?.role}</strong> and does not have Platform Operator clearance.
          </p>
          <button
            type="button"
            onClick={() => navigatePortal('/auth')}
            className="px-5 h-10 rounded-xl border border-[#DFE3DB] text-xs font-semibold cursor-pointer"
          >
            Return to Workspace Switcher
          </button>
        </div>
      </div>
    );
  }

  const navItems: { id: SuperadminSection; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'command', label: 'Command Center', icon: <Activity className="w-4 h-4" /> },
    { id: 'tenants', label: 'Tenant 360', icon: <Building2 className="w-4 h-4" />, badge: tenants.length },
    { id: 'entitlements', label: 'Catalog & Entitlements', icon: <KeyRound className="w-4 h-4" />, badge: catalog.length },
    { id: 'billing', label: 'Billing & Dunning', icon: <Layers className="w-4 h-4" />, badge: billingSummary?.openInvoices || 0 },
    { id: 'leads', label: 'Lead Inbox', icon: <Inbox className="w-4 h-4" />, badge: leads.filter((l) => l.status === 'new').length },
    { id: 'ops', label: 'Flags, Quotas & Support', icon: <LifeBuoy className="w-4 h-4" />, badge: tickets.filter((t) => t.status === 'open').length },
    { id: 'audit', label: 'Audit Center', icon: <FileClock className="w-4 h-4" />, badge: audit.length },
  ];

  return (
    <div className="koji-portal-shell min-h-screen bg-[#F7F6F2] text-[#181B1D] flex flex-col lg:flex-row font-sans">
      {/* Standalone Superadmin Sidebar (Completely separated from Tenant BackOffice) */}
      <aside className="lg:w-64 shrink-0 bg-[#181B1D] text-white flex flex-col justify-between p-4">
        <div className="space-y-6">
          <div className="px-2 pt-1 space-y-1.5">
            <KojiSaasWordmark dark heightPx={20} />
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F2763A]">
              Platform Superadmin · RAW DIGITAL TECH
            </p>
          </div>

          <nav aria-label="Platform Superadmin navigation" className="space-y-1">
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#E85B19] text-white'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] tabular-nums ${active ? 'bg-white/20 text-white' : 'bg-white/10 text-white/80'}`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-6 border-t border-white/10 space-y-2 text-xs">
          <button
            type="button"
            onClick={() => navigatePortal('/auth')}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-white/75 hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Switch Workspace
          </button>
          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-white/75 hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Superadmin Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 px-6 py-3.5 bg-white/85 backdrop-blur-md border-b border-[#DFE3DB] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-extrabold text-[#181B1D]">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
            <p className="text-[11px] text-[#64676D]">
              Operator: {context.actor?.email} · Storage: <strong>{health?.storageMode || 'loading'}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <KojiThemeSwitch />
            <button
              type="button"
              onClick={loadAll}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-[#DFE3DB] bg-white hover:bg-[#F5F6F8] text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>Sync Platform State</span>
            </button>
          </div>
        </header>

        <main className="p-5 sm:p-7 space-y-6 max-w-7xl w-full mx-auto">
          {feedback && (
            <div
              className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                feedback.tone === 'success'
                  ? 'bg-[#ECFDF3] border-[#16834A]/30 text-[#16834A]'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              <span className="flex items-center gap-2">
                {feedback.tone === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                {feedback.msg}
              </span>
              <button type="button" onClick={() => setFeedback(null)} className="underline text-[11px] cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {/* COMMAND CENTER */}
          <KojiPageTransition transitionKey={section}>
          {section === 'command' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Storage Engine', num: null as number | null, text: health?.storageMode === 'postgres-connected' ? 'PostgreSQL' : 'Local JSON', icon: <Database className="w-4 h-4 text-[#E85B19]" /> },
                  { label: 'Canonical Modules', num: health?.catalogCount ?? 35, text: null, icon: <Layers className="w-4 h-4 text-[#E85B19]" /> },
                  { label: 'Provisioned Tenants', num: tenants.length, text: null, icon: <Building2 className="w-4 h-4 text-[#E85B19]" /> },
                  { label: 'Incoming Leads', num: leads.length, text: null, icon: <Inbox className="w-4 h-4 text-[#E85B19]" /> },
                  { label: 'Audit Events', num: audit.length, text: null, icon: <ShieldCheck className="w-4 h-4 text-[#E85B19]" /> },
                ].map((card) => (
                  <SpotlightCard key={card.label} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#64676D]">
                      <span>{card.label}</span>
                      {card.icon}
                    </div>
                    <p className="text-xl font-extrabold tabular-nums text-[#181B1D]">
                      {card.num !== null ? <CountUpNumber value={card.num} /> : card.text}
                    </p>
                  </SpotlightCard>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold">Latest Consultation Leads</h2>
                    <button type="button" onClick={() => setSection('leads')} className="text-xs font-semibold text-[#E85B19] hover:underline cursor-pointer">
                      Open Lead Inbox →
                    </button>
                  </div>
                  {leads.length === 0 ? (
                    <p className="text-xs text-[#64676D] py-6 text-center">No leads submitted yet via usekoji.rawdigital.tech.</p>
                  ) : (
                    <div className="space-y-2">
                      {leads.slice(0, 5).map((l) => (
                        <div key={l.id} className="p-3 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] flex items-center justify-between text-xs">
                          <div>
                            <p className="font-bold text-[#181B1D]">{l.businessName} · {l.outlets} outlet(s)</p>
                            <p className="text-[11px] text-[#64676D]">{l.fullName} ({l.workEmail})</p>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-[#FFF1E8] text-[#CE480F] text-[10px] font-bold uppercase">{l.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold">Recent Platform Audit Trail</h2>
                    <button type="button" onClick={() => setSection('audit')} className="text-xs font-semibold text-[#E85B19] hover:underline cursor-pointer">
                      Full Audit Log →
                    </button>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {audit.slice(0, 6).map((ev) => (
                      <div key={ev.id} className="p-2.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs">
                        <div className="flex justify-between gap-2 font-mono text-[11px]">
                          <span className="font-bold text-[#181B1D]">{ev.action}</span>
                          <span className="text-[#64676D]">{new Date(ev.createdAt).toLocaleTimeString()}</span>
                        </div>
                        <p className="text-[11px] text-[#52585D] mt-0.5">{ev.reason || ev.targetId}</p>
                      </div>
                    ))}
                    {audit.length === 0 && <p className="text-xs text-[#64676D] py-6 text-center">No audit events recorded yet.</p>}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TENANT DIRECTORY & TENANT 360 */}
          {section === 'tenants' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-4">
                <h2 className="text-sm font-bold">Tenant Directory ({tenants.length})</h2>
                <div className="space-y-2">
                  {tenants.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectTenant(t.id)}
                      className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between text-xs cursor-pointer ${
                        selectedTenantId === t.id ? 'border-[#E85B19] bg-[#FFF1E8]' : 'border-[#DFE3DB] hover:bg-[#F7F6F2]'
                      }`}
                    >
                      <div>
                        <p className="font-bold text-[#181B1D]">{t.name}</p>
                        <p className="font-mono text-[11px] text-[#64676D]">{t.id} · {t.outlets} outlet(s)</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${t.status === 'active' ? 'bg-[#ECFDF3] text-[#16834A]' : 'bg-amber-100 text-amber-800'}`}>
                        {t.status}
                      </span>
                    </button>
                  ))}
                </div>

                <form onSubmit={handleCreateTenant} className="pt-4 border-t border-[#EDF0F4] space-y-2.5">
                  <p className="text-xs font-bold text-[#181B1D]">Provision New Tenant</p>
                  <input
                    value={newTenantName}
                    onChange={(e) => setNewTenantName(e.target.value)}
                    placeholder="Organization / Brand name"
                    className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs"
                  />
                  <div className="flex gap-2">
                    <select
                      value={newTenantPlan}
                      onChange={(e) => setNewTenantPlan(e.target.value as PlatformTenantDto['plan'])}
                      className="flex-1 h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs"
                    >
                      <option value="starter">Starter</option>
                      <option value="professional">Professional</option>
                      <option value="enterprise">Enterprise</option>
                    </select>
                    <button type="submit" className="px-4 h-10 rounded-xl bg-[#E85B19] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
                      <Plus className="w-3.5 h-3.5" /> Provision
                    </button>
                  </div>
                </form>
              </div>

              <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-6 space-y-5">
                {selectedTenant ? (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EDF0F4]">
                      <div>
                        <p className="font-mono text-xs text-[#64676D]">{selectedTenant.id}</p>
                        <h2 className="text-xl font-extrabold text-[#181B1D]">{selectedTenant.name}</h2>
                        <p className="text-xs text-[#52585D] mt-0.5">
                          Plan: <strong className="uppercase">{selectedTenant.plan}</strong> · Outlets: {selectedTenant.outlets} · Locale: {selectedTenant.defaultLocale}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[#FFF1E8] text-[#CE480F] text-xs font-bold uppercase">
                        {selectedTenant.status}
                      </span>
                    </div>

                    <div className="rounded-2xl bg-[#FFF7F2] border border-[#E85B19]/25 p-4 space-y-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#A9360C]">
                        Quick Launch Workspaces &amp; Public Storefront
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTenantId(selectedTenant.id);
                            navigatePortal('/app');
                          }}
                          className="px-3.5 h-9 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-bold cursor-pointer"
                        >
                          Open Back Office (/app)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTenantId(selectedTenant.id);
                            navigatePortal('/enterprise');
                          }}
                          className="px-3 h-9 rounded-xl bg-white border border-[#DFE3DB] hover:border-[#E85B19] text-[#181B1D] text-xs font-semibold cursor-pointer"
                        >
                          Storefront Builder (/enterprise)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTenantId(selectedTenant.id);
                            navigatePortal('/builders');
                          }}
                          className="px-3 h-9 rounded-xl bg-white border border-[#DFE3DB] hover:border-[#E85B19] text-[#181B1D] text-xs font-semibold cursor-pointer"
                        >
                          Dynamic Builders (/builders)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTenantId(selectedTenant.id);
                            navigatePortal('/rnd');
                          }}
                          className="px-3 h-9 rounded-xl bg-white border border-[#DFE3DB] hover:border-[#E85B19] text-[#181B1D] text-xs font-semibold cursor-pointer"
                        >
                          KOJI R&amp;D Studio (/rnd)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTenantId(selectedTenant.id);
                            navigatePortal('/staff');
                          }}
                          className="px-3 h-9 rounded-xl bg-white border border-[#DFE3DB] hover:border-[#E85B19] text-[#181B1D] text-xs font-semibold cursor-pointer"
                        >
                          Staff Hub (/staff)
                        </button>
                        <a
                          href={`/s/${selectedTenant.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center px-3 h-9 rounded-xl bg-[#181B1D] hover:bg-[#25292B] text-white text-xs font-semibold"
                        >
                          Open Public Storefront (/s/{selectedTenant.slug}) ↗
                        </a>
                      </div>
                      <p className="text-[11px] text-[#64676D]">
                        Tip: Publish the storefront inside Storefront Builder (/enterprise) before opening /s/{selectedTenant.slug}.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#64676D]">
                        Tenant Lifecycle Controls (Audited)
                      </p>
                      <input
                        value={statusReason}
                        onChange={(e) => setStatusReason(e.target.value)}
                        placeholder="Mandatory audit reason (e.g. billing grace expired / reactivated after settlement)"
                        className="w-full h-10 px-3.5 rounded-xl border border-[#DFE3DB] text-xs"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {['Initial activation', 'Trial onboarding', 'Billing hold'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setStatusReason(preset)}
                            className="px-2.5 h-7 rounded-lg bg-[#F5F6F8] hover:bg-[#E85B19]/10 border border-[#DFE3DB] text-[11px] font-medium text-[#52585D] cursor-pointer"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => handleTenantLifecycle('active')} className="px-3.5 h-9 rounded-xl bg-[#16834A] text-white text-xs font-semibold cursor-pointer">
                          Activate
                        </button>
                        <button type="button" onClick={() => handleTenantLifecycle('trial')} className="px-3.5 h-9 rounded-xl border border-[#DFE3DB] text-xs font-semibold cursor-pointer">
                          Set Trial
                        </button>
                        <button type="button" onClick={() => handleTenantLifecycle('suspended')} className="px-3.5 h-9 rounded-xl bg-amber-600 text-white text-xs font-semibold cursor-pointer">
                          Suspend Workspace
                        </button>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#EDF0F4] space-y-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#64676D]">Public Store Discovery Controls</p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const r = await fetch(`/api/platform/discovery/${selectedTenant.id}`, {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                                body: JSON.stringify({ isListedInDiscovery: true }),
                              });
                              if (!r.ok) throw new Error('Failed updating discovery listing');
                              setFeedback({ tone: 'success', msg: `${selectedTenant.name} listed in Public Store Discovery.` });
                            } catch (e) { setFeedback({ tone: 'error', msg: (e as Error).message }); }
                          }}
                          className="px-3 h-8 rounded-lg border border-[#DFE3DB] text-xs font-semibold hover:bg-[#F7F6F2] cursor-pointer"
                        >
                          List in Discovery
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const r = await fetch(`/api/platform/discovery/${selectedTenant.id}`, {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                                body: JSON.stringify({ isListedInDiscovery: true, isFeatured: true }),
                              });
                              if (!r.ok) throw new Error('Failed featuring store');
                              setFeedback({ tone: 'success', msg: `${selectedTenant.name} marked Featured on /discover.` });
                            } catch (e) { setFeedback({ tone: 'error', msg: (e as Error).message }); }
                          }}
                          className="px-3 h-8 rounded-lg bg-[#FFF1E8] text-[#CE480F] text-xs font-semibold cursor-pointer"
                        >
                          Feature Store
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const r = await fetch(`/api/platform/discovery/${selectedTenant.id}`, {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                                body: JSON.stringify({ isListedInDiscovery: false, isFeatured: false }),
                              });
                              if (!r.ok) throw new Error('Failed hiding store');
                              setFeedback({ tone: 'success', msg: `${selectedTenant.name} hidden from /discover.` });
                            } catch (e) { setFeedback({ tone: 'error', msg: (e as Error).message }); }
                          }}
                          className="px-3 h-8 rounded-lg border border-[#DFE3DB] text-[#64676D] text-xs font-semibold cursor-pointer"
                        >
                          Hide from Discovery
                        </button>
                      </div>

                      {commerceEnt && (
                        <div className="pt-3 space-y-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#64676D]">
                            Backend-Enforced Commerce Entitlements
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {(
                              [
                                ['storefront', 'Storefront'],
                                ['discovery', 'Discovery'],
                                ['guestCheckout', 'Guest Checkout'],
                                ['delivery', 'Delivery'],
                                ['pickup', 'Pickup'],
                                ['scheduledOrder', 'Scheduled'],
                                ['liveChat', 'Live Chat'],
                                ['loyalty', 'Loyalty'],
                              ] as const
                            ).map(([key, label]) => {
                              const enabled = commerceEnt[key] !== false;
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={async () => {
                                    const nextVal = !enabled;
                                    const r = await fetch(`/api/platform/commerce-entitlements/${selectedTenant.id}`, {
                                      method: 'PUT',
                                      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                                      body: JSON.stringify({ [key]: nextVal }),
                                    });
                                    if (r.ok) {
                                      const b = await r.json();
                                      setCommerceEnt(b.entitlements);
                                      setFeedback({ tone: 'success', msg: `${label} ${nextVal ? 'enabled' : 'disabled'} for ${selectedTenant.name}.` });
                                    }
                                  }}
                                  className={`px-2.5 h-8 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                                    enabled
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      : 'bg-neutral-100 border-neutral-200 text-neutral-500'
                                  }`}
                                >
                                  {label}: {enabled ? 'ON' : 'OFF'}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-4 border-t border-[#EDF0F4] flex items-center justify-between text-xs">
                      <span className="text-[#52585D]">Active entitlements provisioned: <strong>{entitlements.filter((e) => e.isEnabled).length}</strong></span>
                      <button type="button" onClick={() => setSection('entitlements')} className="font-semibold text-[#E85B19] hover:underline cursor-pointer">
                        Manage Entitlements →
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[#64676D]">Select a tenant to inspect Tenant 360.</p>
                )}
              </div>
            </div>
          )}

          {/* FEATURE CATALOG & ENTITLEMENTS */}
          {section === 'entitlements' && (
            <div className="space-y-5">
              <form onSubmit={handleApplyEntitlement} className="bg-white border border-[#DFE3DB] rounded-2xl p-5 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
                <div className="md:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold text-[#64676D]">Target Tenant</label>
                  <select value={selectedTenantId} onChange={(e) => handleSelectTenant(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs">
                    {tenants.map((t) => (
                      <option key={t.id} value={t.id}>{t.name} ({t.id})</option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold text-[#64676D]">Feature Module</label>
                  <select value={grantKey} onChange={(e) => setGrantKey(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs">
                    {catalog.map((f) => (
                      <option key={f.key} value={f.key}>{f.moduleNumber} · {f.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#64676D]">Source</label>
                  <select value={grantSource} onChange={(e) => setGrantSource(e.target.value as TenantEntitlementDto['source'])} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs">
                    <option value="override">Override</option>
                    <option value="addon">Add-on</option>
                    <option value="trial">Trial</option>
                    <option value="plan">Plan</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#64676D]">Expiry (Days, opt)</label>
                  <input type="number" min={1} value={grantExpiryDays} onChange={(e) => setGrantExpiryDays(e.target.value)} placeholder="No expiry" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
                </div>
                <div className="md:col-span-4 space-y-1">
                  <label className="text-[11px] font-bold text-[#64676D]">Mandatory Audit Reason</label>
                  <input value={grantReason} onChange={(e) => setGrantReason(e.target.value)} placeholder="Reason for grant or revocation..." className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
                </div>
                <div className="flex items-center gap-3 h-10 text-xs">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input type="radio" checked={grantEnabled} onChange={() => setGrantEnabled(true)} className="accent-[#E85B19]" /> Grant
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input type="radio" checked={!grantEnabled} onChange={() => setGrantEnabled(false)} className="accent-[#E85B19]" /> Revoke
                  </label>
                </div>
                <button type="submit" className="h-10 px-4 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-semibold cursor-pointer">
                  Apply &amp; Audit
                </button>
              </form>

              <KojiDataGrid
                title={`Canonical 35-Module Feature Catalog (${selectedTenantId})`}
                data={catalog}
                columns={catalogColumns}
                searchPlaceholder="Filter 35 modules by name, key, or category..."
                pageSize={12}
              />
            </div>
          )}

          {/* LEAD INBOX (WIRED TO usekoji.rawdigital.tech) */}
          {section === 'leads' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold">Lead Inbox ({filteredLeads.length})</h2>
                  <select
                    value={leadFilterStatus}
                    onChange={(e) => setLeadFilterStatus(e.target.value as 'all' | LeadStatusDto)}
                    className="h-8 px-2.5 rounded-lg border border-[#DFE3DB] text-xs"
                  >
                    <option value="all">All Statuses</option>
                    {LEAD_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2 max-h-[540px] overflow-y-auto">
                  {filteredLeads.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        setSelectedLeadId(l.id);
                        setLeadNextStatus(l.status);
                        setLeadAssignee(l.assignedTo || '');
                      }}
                      className={`w-full text-left p-3.5 rounded-xl border text-xs space-y-1 cursor-pointer ${
                        selectedLead?.id === l.id ? 'border-[#E85B19] bg-[#FFF1E8]' : 'border-[#DFE3DB] hover:bg-[#F7F6F2]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#181B1D]">{l.businessName}</span>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#DFE3DB] text-[10px] font-bold uppercase">
                          {l.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#52585D]">{l.fullName} · {l.workEmail}</p>
                      <div className="flex items-center justify-between text-[10px] text-[#64676D]">
                        <span>{l.outlets} outlet(s) · {l.recommendedTrack}</span>
                        {l.duplicateOf && <span className="text-amber-700 font-bold">Duplicate of {l.duplicateOf}</span>}
                      </div>
                    </button>
                  ))}
                  {filteredLeads.length === 0 && (
                    <p className="py-8 text-center text-xs text-[#64676D]">No consultation leads in this filter.</p>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-6 space-y-5">
                {selectedLead ? (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EDF0F4]">
                      <div>
                        <p className="font-mono text-xs text-[#E85B19] font-bold">{selectedLead.id}</p>
                        <h2 className="text-xl font-extrabold text-[#181B1D]">{selectedLead.businessName}</h2>
                        <p className="text-xs text-[#52585D] mt-0.5">
                          {selectedLead.fullName} ({selectedLead.workEmail}) · {selectedLead.industry}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[#FFF1E8] text-[#CE480F] text-xs font-bold uppercase">
                        {selectedLead.recommendedTrack}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-[#F7F6F2] p-4 rounded-2xl border border-[#DFE3DB]">
                      <div><span className="text-[#64676D] block text-[10px]">Footprint</span><strong>{selectedLead.outlets} outlet(s), {selectedLead.brands} brand(s)</strong></div>
                      <div><span className="text-[#64676D] block text-[10px]">Consultation</span><strong>{selectedLead.consultationMethod.replace(/_/g, ' ')}</strong></div>
                      <div><span className="text-[#64676D] block text-[10px]">Source</span><strong>{selectedLead.source}</strong></div>
                    </div>

                    {selectedLead.requiredModules.length > 0 && (
                      <div>
                        <p className="text-[11px] font-bold uppercase text-[#64676D] mb-1.5">Requested Modules</p>
                        <div className="flex flex-wrap gap-1.5">
                          {selectedLead.requiredModules.map((m) => (
                            <span key={m} className="px-2.5 py-1 rounded-lg bg-[#F5F6F8] border border-[#E3E5E8] text-[11px] font-semibold">
                              {m}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedLead.operationalChallenges && (
                      <div className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs text-[#52585D]">
                        <strong className="text-[#181B1D] block mb-1">Operational Challenges</strong>
                        {selectedLead.operationalChallenges}
                      </div>
                    )}

                    <form onSubmit={handleUpdateLead} className="pt-4 border-t border-[#EDF0F4] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-[#64676D]">Pipeline Status</label>
                          <select value={leadNextStatus} onChange={(e) => setLeadNextStatus(e.target.value as LeadStatusDto)} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs">
                            {LEAD_STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-[#64676D]">Assigned Sales / Solutions Lead</label>
                          <input value={leadAssignee} onChange={(e) => setLeadAssignee(e.target.value)} placeholder="owner@rawdigital.tech" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        value={leadNote}
                        onChange={(e) => setLeadNote(e.target.value)}
                        placeholder="Add follow-up note or meeting summary..."
                        className="w-full p-3 rounded-xl border border-[#DFE3DB] text-xs"
                      />
                      <button type="submit" className="px-4 h-10 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                        <UserCheck className="w-3.5 h-3.5" /> Save Lead Update
                      </button>
                    </form>

                    <div className="pt-4 border-t border-[#EDF0F4] space-y-2">
                      <p className="text-[11px] font-bold uppercase text-[#64676D]">Follow-Up Activity History</p>
                      {(selectedLead.activities || []).map((a) => (
                        <div key={a.id} className="p-2.5 rounded-xl bg-[#F7F6F2] text-xs flex justify-between gap-3">
                          <div>
                            <span className="font-semibold text-[#181B1D]">{a.note}</span>
                            <span className="block text-[10px] text-[#64676D]">{a.actorEmail} · {a.action}</span>
                          </div>
                          <span className="text-[10px] text-[#64676D] shrink-0">{new Date(a.createdAt).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[#64676D]">Select an incoming lead to review details and log follow-up.</p>
                )}
              </div>
            </div>
          )}

          {/* PLATFORM OPS: FEATURE FLAGS, QUOTAS & SUPPORT TICKETS */}
          {section === 'ops' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-4">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Flag className="w-4 h-4 text-[#E85B19]" /> Release Feature Flags ({flags.length})
                </h2>
                <div className="space-y-2">
                  {flags.map((f) => (
                    <div key={f.key} className="p-3 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] flex items-center justify-between text-xs">
                      <div>
                        <p className="font-mono font-bold text-[#181B1D]">{f.key}</p>
                        <p className="text-[11px] text-[#64676D]">{f.notes} · Rollout {f.rolloutPercentage}%</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await upsertFeatureFlag({ key: f.key, enabled: !f.enabled, rolloutPercentage: f.rolloutPercentage, notes: f.notes });
                          await loadAll();
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${f.enabled ? 'bg-[#ECFDF3] text-[#16834A]' : 'bg-[#F0F1F3] text-[#64676D]'}`}
                      >
                        {f.enabled ? 'ENABLED' : 'DISABLED'}
                      </button>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!flagKey.trim()) return;
                    await upsertFeatureFlag({ key: flagKey.trim(), enabled: true, rolloutPercentage: flagRollout, notes: 'Managed via Platform Superadmin' });
                    setFlagKey('');
                    await loadAll();
                  }}
                  className="pt-3 border-t border-[#EDF0F4] flex gap-2"
                >
                  <input value={flagKey} onChange={(e) => setFlagKey(e.target.value)} placeholder="flag.key" className="flex-1 h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs font-mono" />
                  <input type="number" min={0} max={100} value={flagRollout} onChange={(e) => setFlagRollout(Number(e.target.value))} className="w-20 h-9 px-2 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
                  <button type="submit" className="px-3 h-9 rounded-xl bg-[#E85B19] text-white text-xs font-semibold cursor-pointer">Save</button>
                </form>

                {quota && (
                  <div className="pt-4 border-t border-[#EDF0F4] space-y-2">
                    <h3 className="text-xs font-bold uppercase text-[#64676D]">Quotas ({quota.tenantId})</h3>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB]">Max Outlets: <strong>{quota.maxOutlets}</strong></div>
                      <div className="p-2.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB]">Max Users: <strong>{quota.maxUsers}</strong></div>
                      <div className="p-2.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB]">Storage: <strong>{quota.maxStorageMb} MB</strong></div>
                      <div className="p-2.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB]">AI Quota: <strong>{quota.maxAiCallsMonthly}/mo</strong></div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateTenantQuota(quota.tenantId, { maxOutlets: quota.maxOutlets + 5, maxUsers: quota.maxUsers + 25 });
                        setFeedback({ tone: 'success', msg: `Expanded quotas for ${quota.tenantId}.` });
                        await loadAll();
                      }}
                      className="px-3.5 h-8 rounded-lg border border-[#DFE3DB] hover:border-[#E85B19] text-[11px] font-semibold cursor-pointer"
                    >
                      +5 Outlets / +25 Users Quota Bump
                    </button>
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <LifeBuoy className="w-4 h-4 text-[#E85B19]" /> Platform Support Tickets — Domain 3 ({tickets.length})
                </h2>
                <p className="text-[11px] text-[#64676D]">
                  Strictly isolated from Tenant Customer Live Chat and Internal Staff Chat.
                </p>
                <div className="space-y-2">
                  {tickets.map((t) => (
                    <div key={t.id} className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#E85B19]">{t.id} · {t.tenantId}</span>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#DFE3DB] text-[10px] font-bold uppercase">{t.status}</span>
                      </div>
                      <p className="font-bold text-[#181B1D]">{t.subject}</p>
                      <div className="flex items-center justify-between text-[10px] text-[#64676D]">
                        <span>{t.category} · Priority: {t.priority}</span>
                        {t.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateSupportTicket(t.id, 'resolved');
                              await loadAll();
                            }}
                            className="text-[#16834A] font-bold hover:underline cursor-pointer"
                          >
                            Mark Resolved
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Infrastructure & Provider Readiness + Tenant Owner Provisioning */}
              <div className="lg:col-span-6 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#E85B19]" /> Infrastructure &amp; Provider Readiness
                </h2>
                <div className="space-y-2">
                  {infraProviders.map((p) => (
                    <div key={p.provider} className="p-3 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#181B1D]">{p.provider}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${p.configured ? 'bg-[#ECFDF3] text-[#16834A]' : 'bg-[#FFF1E8] text-[#A9360C]'}`}>
                          {p.configured ? p.mode : 'Not Configured'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64676D]">{p.notes}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#E85B19]" /> Provision Isolated Tenant User ({selectedTenantId || 'select tenant'})
                </h2>
                <p className="text-[11px] text-[#64676D]">
                  Creates a tenant-scoped account (<code>platformRole: tenant_user</code>) strictly isolated from Platform Superadmin.
                </p>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!selectedTenantId || !provEmail.trim() || provPassword.length < 8) return;
                    try {
                      const r = await provisionTenantUserAccount(selectedTenantId, {
                        name: provName.trim() || provEmail.split('@')[0],
                        email: provEmail.trim(),
                        password: provPassword,
                        role: provRole,
                      });
                      setProvEmail('');
                      setProvName('');
                      setProvPassword('');
                      setFeedback({ tone: 'success', msg: `Provisioned ${r.user.email} (${r.user.role}, platformRole=${r.user.platformRole}) in ${selectedTenantId}.` });
                    } catch (err) {
                      setFeedback({ tone: 'error', msg: err instanceof Error ? err.message : 'Provisioning failed.' });
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                >
                  <input value={provName} onChange={(e) => setProvName(e.target.value)} placeholder="Full name" className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" required />
                  <input type="email" value={provEmail} onChange={(e) => setProvEmail(e.target.value)} placeholder="owner@tenant.com" className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" required />
                  <input type="password" value={provPassword} onChange={(e) => setProvPassword(e.target.value)} placeholder="Password (min 8 chars)" className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" minLength={8} required />
                  <select value={provRole} onChange={(e) => setProvRole(e.target.value)} className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs">
                    <option value="owner">Tenant Owner (Isolated)</option>
                    <option value="manager">Outlet Manager</option>
                    <option value="barista">Barista</option>
                    <option value="kasir">Cashier</option>
                  </select>
                  <button type="submit" disabled={!selectedTenantId} className="sm:col-span-2 h-9 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                    Provision Tenant Account
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* BILLING, INVOICING & DUNNING LEDGER */}
          {section === 'billing' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <SpotlightCard className="p-4">
                  <p className="text-[11px] font-bold uppercase text-[#64676D]">Active Subscriptions</p>
                  <p className="text-2xl font-extrabold tabular-nums mt-1">{billingSummary?.activeSubscriptions ?? 0}</p>
                </SpotlightCard>
                <SpotlightCard className="p-4">
                  <p className="text-[11px] font-bold uppercase text-[#64676D]">Past Due / Grace</p>
                  <p className="text-2xl font-extrabold tabular-nums mt-1 text-[#A96500]">{billingSummary?.pastDueOrGrace ?? 0}</p>
                </SpotlightCard>
                <SpotlightCard className="p-4">
                  <p className="text-[11px] font-bold uppercase text-[#64676D]">Collected Ledger</p>
                  <p className="text-xl font-extrabold tabular-nums mt-1 text-[#16834A]">Rp {(billingSummary?.collectedIdr ?? 0).toLocaleString('id-ID')}</p>
                </SpotlightCard>
                <SpotlightCard className="p-4">
                  <p className="text-[11px] font-bold uppercase text-[#64676D]">Outstanding Invoices</p>
                  <p className="text-xl font-extrabold tabular-nums mt-1 text-[#E85B19]">Rp {(billingSummary?.outstandingIdr ?? 0).toLocaleString('id-ID')}</p>
                </SpotlightCard>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-4">
                  <h2 className="text-sm font-bold">Subscription Lifecycle ({selectedTenantId || 'Select Tenant'})</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!selectedTenantId) return;
                      await upsertBillingSubscription({
                        tenantId: selectedTenantId,
                        planCode: subPlan,
                        status: subStatus,
                        billingCycle: 'monthly',
                        outletCount: selectedTenant?.outlets || 1,
                        baseAmountIdr: invSubtotal,
                      });
                      setFeedback({ tone: 'success', msg: `Updated subscription for ${selectedTenantId} (${subPlan} / ${subStatus}).` });
                      await loadAll();
                    }}
                    className="grid grid-cols-2 gap-2.5 text-xs"
                  >
                    <select value={subPlan} onChange={(e) => setSubPlan(e.target.value as SubscriptionRecord['planCode'])} className="h-9 px-2.5 rounded-xl border border-[#DFE3DB]">
                      <option value="starter">STARTER</option>
                      <option value="growth">GROWTH</option>
                      <option value="scale">SCALE</option>
                      <option value="enterprise">ENTERPRISE</option>
                    </select>
                    <select value={subStatus} onChange={(e) => setSubStatus(e.target.value as SubscriptionRecord['status'])} className="h-9 px-2.5 rounded-xl border border-[#DFE3DB]">
                      <option value="trial">Trial</option>
                      <option value="active">Active</option>
                      <option value="past_due">Past Due</option>
                      <option value="grace_period">Grace Period</option>
                      <option value="suspended">Suspended</option>
                    </select>
                    <button type="submit" disabled={!selectedTenantId} className="col-span-2 h-9 rounded-xl bg-[#181B1D] text-white font-semibold cursor-pointer disabled:opacity-50">
                      Save Subscription Contract
                    </button>
                  </form>

                  <div className="pt-4 border-t border-[#EDF0F4] space-y-2.5">
                    <h3 className="text-xs font-bold uppercase text-[#64676D]">Generate Idempotent Period Invoice</h3>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!selectedTenantId) return;
                        const r = await generateBillingInvoice({
                          tenantId: selectedTenantId,
                          periodLabel: invPeriod,
                          subtotalIdr: invSubtotal,
                          taxRatePct: 11,
                        });
                        setFeedback({
                          tone: 'success',
                          msg: r.duplicate
                            ? `Idempotent check: invoice ${r.invoice.id} already exists for ${invPeriod}.`
                            : `Issued invoice ${r.invoice.id} (Total Rp ${r.invoice.totalIdr.toLocaleString('id-ID')}).`,
                        });
                        await loadAll();
                      }}
                      className="grid grid-cols-2 gap-2.5 text-xs"
                    >
                      <input value={invPeriod} onChange={(e) => setInvPeriod(e.target.value)} placeholder="YYYY-MM" className="h-9 px-3 rounded-xl border border-[#DFE3DB]" required />
                      <input type="number" min={0} value={invSubtotal} onChange={(e) => setInvSubtotal(Number(e.target.value))} placeholder="Contract Subtotal IDR" className="h-9 px-3 rounded-xl border border-[#DFE3DB] tabular-nums" required />
                      <button type="submit" disabled={!selectedTenantId} className="col-span-2 h-9 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white font-semibold cursor-pointer disabled:opacity-50">
                        Issue Invoice (+11% VAT)
                      </button>
                    </form>
                  </div>

                  <div className="pt-3 border-t border-[#EDF0F4] space-y-1.5 text-xs">
                    {subscriptions.map((sub) => (
                      <div key={sub.id} className="p-2.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] flex items-center justify-between">
                        <div>
                          <p className="font-bold">{sub.tenantId} · {sub.planCode.toUpperCase()}</p>
                          <p className="text-[11px] text-[#64676D]">{sub.outletCount} outlets · {sub.billingCycle}</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#DFE3DB] text-[10px] font-bold uppercase">{sub.status}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-bold">Invoice &amp; Dunning Ledger ({invoices.length})</h2>
                  <p className="text-[11px] text-[#64676D]">
                    Automated payment collection requires configured gateway webhooks (<code>POST /api/platform/billing/webhook</code>); manual audited settlement logs the bank/provider reference.
                  </p>
                  <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
                    {invoices.map((inv) => (
                      <div key={inv.id} className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#181B1D]">{inv.id} · {inv.tenantId} ({inv.periodLabel})</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            inv.status === 'paid' ? 'bg-[#ECFDF3] text-[#16834A]' :
                            inv.status === 'overdue' ? 'bg-red-50 text-red-700' : 'bg-[#FFF1E8] text-[#CE480F]'
                          }`}>{inv.status} · Dunning {inv.dunningStage}/3</span>
                        </div>
                        <div className="flex flex-wrap justify-between text-[11px] text-[#52585D] tabular-nums">
                          <span>Total: <strong>Rp {inv.totalIdr.toLocaleString('id-ID')}</strong> (incl. tax Rp {inv.taxIdr.toLocaleString('id-ID')})</span>
                          <span>Due: {inv.dueDate}</span>
                        </div>
                        {inv.paymentProviderRef && (
                          <p className="text-[11px] font-mono text-[#16834A]">Settled via {inv.paymentChannel} · Ref: {inv.paymentProviderRef}</p>
                        )}
                        {inv.status !== 'paid' && inv.status !== 'void' && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await reconcileBillingInvoice(inv.id, {
                                  paymentChannel: 'bank_transfer_verified',
                                  paymentProviderRef: `TRF-${Date.now().toString(36).toUpperCase()}`,
                                });
                                setFeedback({ tone: 'success', msg: `Reconciled invoice ${inv.id} as PAID.` });
                                await loadAll();
                              }}
                              className="px-3 h-8 rounded-lg bg-[#16834A] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Reconcile Verified Payment
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await advanceBillingDunning(inv.id, `Manual dunning escalation stage ${inv.dunningStage + 1}`);
                                setFeedback({ tone: 'success', msg: `Invoice ${inv.id} moved to Dunning Stage ${r.invoice.dunningStage}/3.` });
                                await loadAll();
                              }}
                              className="px-3 h-8 rounded-lg border border-red-200 bg-red-50 text-red-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Advance Dunning Stage
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                    {invoices.length === 0 && (
                      <p className="text-xs text-[#64676D] py-10 text-center">No invoices generated yet. Select a tenant and issue a period invoice on the left.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* AUDIT CENTER */}
          {section === 'audit' && (
            <div className="bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold">Immutable Platform Audit Log ({audit.length})</h2>
              <div className="divide-y divide-[#EDF0F4] max-h-[600px] overflow-y-auto text-xs">
                {audit.map((ev) => (
                  <div key={ev.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-[#181B1D]">{ev.action}</span>
                      <span className="mx-2 text-[#C9CECA]">|</span>
                      <span className="text-[#52585D]">{ev.actorUserId} ({ev.actorRole})</span>
                      <p className="text-[11px] text-[#64676D] mt-0.5">{ev.reason || ev.targetId}</p>
                    </div>
                    <span className="font-mono text-[11px] text-[#64676D]">{new Date(ev.createdAt).toLocaleString()}</span>
                  </div>
                ))}
                {audit.length === 0 && <p className="py-8 text-center text-[#64676D]">No audit events recorded yet.</p>}
              </div>
            </div>
          )}
          </KojiPageTransition>
        </main>
      </div>
    </div>
  );
}
