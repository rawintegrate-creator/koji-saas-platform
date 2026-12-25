import React, { useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  CircleAlert,
  CreditCard,
  Download,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { formatIdrCompact, type SaasApiClient } from '../../services/saasApi';
import { STANDARD_WEBSITE_TEMPLATES } from '../../data/websiteTemplates';

interface SuperAdminConsoleProps {
  api: SaasApiClient;
  onTenantCreated?: () => void;
}

type SaTab = 'overview' | 'tenants' | 'billing' | 'users' | 'security' | 'integrations';

export function SuperAdminConsole({ api, onTenantCreated }: SuperAdminConsoleProps) {
  const [tab, setTab] = useState<SaTab>('overview');
  const [overview, setOverview] = useState<any>(null);
  const [tenants, setTenants] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [billing, setBilling] = useState<any>(null);
  const [users, setUsers] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [integrations, setIntegrations] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    slug: '',
    ownerEmail: '',
    businessType: 'cafe',
    planCode: 'starter',
    templateId: 'cafe',
    branchName: '',
    address: '',
    phone: '',
    brandColor: '#596B42',
  });

  const [selectedTenant, setSelectedTenant] = useState<any>(null);
  const [grantReason, setGrantReason] = useState('');
  const [grantMinutes, setGrantMinutes] = useState(30);
  const [newKeySecret, setNewKeySecret] = useState<string | null>(null);

  const loadTab = async (target: SaTab = tab) => {
    setLoading(true);
    setError(null);
    try {
      const [ov, pl] = await Promise.all([api.saOverview(), api.saPlans()]);
      setOverview(ov);
      setPlans(pl.plans || []);
      if (target === 'tenants' || target === 'overview') {
        const tn = await api.saTenants(search);
        setTenants(tn.tenants || []);
      }
      if (target === 'billing') setBilling(await api.saBilling());
      if (target === 'users') setUsers(await api.saUsers());
      if (target === 'security') setAuditLogs((await api.saAuditLogs()).logs || []);
      if (target === 'integrations') setIntegrations(await api.saIntegrations());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform control plane.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTab(tab);
  }, [tab]);

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.saCreateTenant(createForm);
      setNotice(`Tenant "${createForm.name}" created (${res.tenant?.id}). Activate after verifying DB invariants.`);
      setShowCreate(false);
      setCreateForm({
        name: '',
        slug: '',
        ownerEmail: '',
        businessType: 'cafe',
        planCode: 'starter',
        templateId: 'cafe',
        branchName: '',
        address: '',
        phone: '',
        brandColor: '#596B42',
      });
      await loadTab('tenants');
      onTenantCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create tenant.');
    }
  };

  const handleVerifyActivate = async (tenantId: string, name: string) => {
    setError(null);
    try {
      await api.saVerifyActivate(tenantId);
      setNotice(`All database invariants passed. "${name}" is now ACTIVE.`);
      await loadTab('tenants');
      if (selectedTenant?.tenant?.id === tenantId) {
        setSelectedTenant(await api.saTenantDetail(tenantId));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  const handleStatusChange = async (tenantId: string, status: string) => {
    setError(null);
    try {
      await api.saUpdateStatus(tenantId, status, `Updated via Super Admin console`);
      setNotice(`Tenant status updated to ${status}.`);
      await loadTab('tenants');
      if (selectedTenant?.tenant?.id === tenantId) {
        setSelectedTenant(await api.saTenantDetail(tenantId));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update status.');
    }
  };

  const handleCreateGrant = async (tenantId: string) => {
    setError(null);
    try {
      const res = await api.saCreateSupportGrant(tenantId, grantReason, grantMinutes);
      setNotice(`Support grant ${res.grant.id} created (expires in ${grantMinutes} min). Audited.`);
      setGrantReason('');
      setSelectedTenant(await api.saTenantDetail(tenantId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create support access grant.');
    }
  };

  const m = overview?.metrics || {};
  const health = overview?.health || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="koji-saas-badge bg-zinc-900 text-white">RAW DIGITAL TECH</span>
            <span className="koji-saas-badge bg-red-50 text-[#596B42] border-red-200">SUPER ADMIN</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 mt-1.5">
            KOJI Platform Control Center
          </h1>
          <p className="text-sm text-zinc-500">
            Platform-owner plane separated strictly from tenant workspaces. All privileged actions are audited.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTab(tab)}
            className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href="/api/super-admin/backup/export"
            className="koji-saas-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export Backup
          </a>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="koji-saas-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Provision Tenant
          </button>
        </div>
      </div>

      {error && (
        <div className="koji-saas-card p-3.5 border-red-200 bg-red-50 text-red-700 text-xs flex items-center gap-2">
          <CircleAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="koji-saas-card p-3.5 border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 border-b border-zinc-200 overflow-x-auto pb-0.5">
        {([
          ['overview', 'Overview', Activity],
          ['tenants', 'Tenants', Building2],
          ['billing', 'Plans & Billing', CreditCard],
          ['users', 'Global Users', Users],
          ['security', 'Security & Audit', Shield],
          ['integrations', 'Domains & APIs', KeyRound],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 text-xs font-medium inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
              tab === id
                ? 'border-[#596B42] text-zinc-900'
                : 'border-transparent text-zinc-500 hover:text-zinc-800'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[
              { label: 'Total Tenants', value: m.totalTenants ?? 0, sub: `${m.activeTenants ?? 0} active · ${m.pendingTenants ?? 0} pending` },
              { label: 'Verified MRR', value: formatIdrCompact(m.mrrIdr || 0), sub: `ARR: ${formatIdrCompact(m.arrIdr || 0)}` },
              { label: 'Platform GMV', value: formatIdrCompact(m.commerceGmvIdr || 0), sub: `${m.commerceOrdersCount ?? 0} commerce orders` },
              { label: 'Branches / Users', value: `${m.totalBranches ?? 0} / ${m.totalActiveMembers ?? 0}`, sub: `AI Cost: ${formatIdrCompact(m.aiCostTotalIdr || 0)}` },
            ].map((k) => (
              <div key={k.label} className="koji-saas-card p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{k.label}</div>
                <div className="text-xl sm:text-2xl font-bold text-zinc-900 mt-1.5">{k.value}</div>
                <div className="text-xs text-zinc-500 mt-1">{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="koji-saas-card p-5">
              <h2 className="text-sm font-semibold text-zinc-900 mb-3">Platform Health & Runtime Checks</h2>
              <div className="space-y-2.5 text-xs">
                {[
                  ['Database Engine', health.database || 'sqlite_wal', true],
                  ['Uptime', `${health.uptimeSec ?? 0}s · ${health.sseClients ?? 0} SSE clients`, true],
                  ['Session Secret (32+ chars)', health.sessionSecretConfigured ? 'Configured' : 'Dev ephemeral fallback', Boolean(health.sessionSecretConfigured)],
                  ['AI Provider (GEMINI_API_KEY)', health.aiProviderConfigured ? 'Configured' : 'Not configured (disabled)', Boolean(health.aiProviderConfigured)],
                  ['Google Maps Key', health.mapsKeyConfigured ? 'Configured' : 'Not configured', Boolean(health.mapsKeyConfigured)],
                ].map(([label, val, ok]) => (
                  <div key={String(label)} className="flex items-center justify-between py-1.5 border-b border-zinc-100 last:border-0">
                    <span className="text-zinc-600">{label}</span>
                    <span className={`koji-saas-badge ${ok ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                      {val}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="koji-saas-card p-5">
              <h2 className="text-sm font-semibold text-zinc-900 mb-3">Tenants Snapshot</h2>
              <div className="space-y-2">
                {tenants.slice(0, 6).map((t) => (
                  <div key={t.id} className="flex items-center justify-between p-2.5 rounded-lg border border-zinc-100">
                    <div>
                      <div className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                        {t.name}
                        {t.is_flagship && <span className="koji-saas-badge bg-zinc-900 text-white">FLAGSHIP 3D</span>}
                      </div>
                      <div className="text-[11px] text-zinc-500">{t.slug} · {t.branches_count} branch · {t.plan_name || 'No plan'}</div>
                    </div>
                    <span className={`koji-saas-badge ${t.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                      {t.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TENANTS */}
      {tab === 'tenants' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void loadTab('tenants')}
                placeholder="Search tenant name, slug, or owner email..."
                className="koji-saas-input pl-9"
              />
            </div>
            <button type="button" onClick={() => void loadTab('tenants')} className="koji-saas-btn-secondary px-3 py-2 text-xs">
              Search
            </button>
          </div>

          <div className="koji-saas-card overflow-x-auto">
            <table className="koji-saas-table">
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Website Type</th>
                  <th>Plan</th>
                  <th>Branches / Staff / Products</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="font-semibold text-zinc-900 flex items-center gap-1.5">
                        {t.name}
                        {t.is_flagship && <span className="koji-saas-badge bg-zinc-900 text-white">FLAGSHIP</span>}
                      </div>
                      <div className="text-[11px] text-zinc-500">{t.owner_email} · /t/{t.slug}</div>
                    </td>
                    <td>
                      <span className={`koji-saas-badge ${t.website_type === 'flagship_3d' ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-700'}`}>
                        {t.website_type === 'flagship_3d' ? 'Flagship 3D' : 'Standard Builder'}
                      </span>
                    </td>
                    <td className="text-xs">
                      <div className="font-medium text-zinc-900">{t.plan_name || '—'}</div>
                      <div className="text-[11px] text-zinc-500">{t.subscription_status || 'none'}</div>
                    </td>
                    <td className="text-xs">{t.branches_count} / {t.members_count} / {t.products_count}</td>
                    <td>
                      <span className={`koji-saas-badge ${
                        t.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : t.status === 'suspended'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}>
                        {t.status}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={async () => setSelectedTenant(await api.saTenantDetail(t.id))}
                          className="koji-saas-btn-secondary px-2.5 py-1 text-[11px]"
                        >
                          Manage
                        </button>
                        {t.status !== 'active' && (
                          <button
                            type="button"
                            onClick={() => void handleVerifyActivate(t.id, t.name)}
                            className="koji-saas-btn-primary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            Verify & Activate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BILLING & PLANS */}
      {tab === 'billing' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {plans.map((p) => (
              <div key={p.id} className="koji-saas-card p-4 flex flex-col justify-between">
                <div>
                  <div className="text-sm font-bold text-zinc-900">{p.name}</div>
                  <div className="text-lg font-bold text-[#596B42] mt-1">{formatIdrCompact(p.monthly_price_idr)}<span className="text-xs font-normal text-zinc-500">/mo</span></div>
                  <p className="text-xs text-zinc-500 mt-1">{p.description}</p>
                  <div className="text-[11px] text-zinc-600 mt-3 space-y-1">
                    <div>Max Branches: <strong>{p.max_branches}</strong></div>
                    <div>Max Staff: <strong>{p.max_staff}</strong></div>
                    <div>Max Products: <strong>{p.max_products}</strong></div>
                  </div>
                </div>
                <div className="mt-3 pt-2 border-t border-zinc-100 text-[10px] text-zinc-500">
                  {(p.features || []).slice(0, 5).join(' · ')}
                </div>
              </div>
            ))}
          </div>

          <div className="koji-saas-card overflow-x-auto">
            <div className="px-4 py-3 border-b border-zinc-200 font-semibold text-sm">Invoices (No fake paid statuses)</div>
            <table className="koji-saas-table">
              <thead>
                <tr><th>Invoice #</th><th>Tenant</th><th>Amount</th><th>Status</th><th>Due Date</th></tr>
              </thead>
              <tbody>
                {(billing?.invoices || []).length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-8 text-zinc-400">No invoices generated yet.</td></tr>
                ) : (billing.invoices as any[]).map((inv) => (
                  <tr key={inv.id}>
                    <td className="font-mono text-xs">{inv.invoice_number}</td>
                    <td>{inv.tenant_name}</td>
                    <td className="font-semibold">{formatIdrCompact(inv.amount_idr)}</td>
                    <td><span className="koji-saas-badge bg-amber-50 text-amber-700 border-amber-200">{inv.status}</span></td>
                    <td className="text-xs text-zinc-500">{new Date(inv.due_date).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* GLOBAL USERS */}
      {tab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="koji-saas-card overflow-x-auto">
            <div className="px-4 py-3 border-b border-zinc-200 font-semibold text-sm">RAW DIGITAL TECH Platform Operators</div>
            <table className="koji-saas-table">
              <thead><tr><th>Email</th><th>Role</th><th>Status</th></tr></thead>
              <tbody>
                {(users?.platformUsers || []).map((u: any) => (
                  <tr key={u.id}>
                    <td className="font-medium text-zinc-900">{u.email}</td>
                    <td><span className="koji-saas-badge bg-zinc-900 text-white">{u.platform_role}</span></td>
                    <td><span className="koji-saas-badge bg-emerald-50 text-emerald-700">{u.active ? 'active' : 'inactive'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="koji-saas-card overflow-x-auto">
            <div className="px-4 py-3 border-b border-zinc-200 font-semibold text-sm">Tenant Memberships</div>
            <table className="koji-saas-table">
              <thead><tr><th>User</th><th>Tenant</th><th>Role</th></tr></thead>
              <tbody>
                {(users?.tenantMembers || []).map((m: any) => (
                  <tr key={m.id}>
                    <td className="font-medium text-zinc-900">{m.user_email}</td>
                    <td className="text-xs">{m.tenant_name}</td>
                    <td><span className="koji-saas-badge bg-zinc-100 text-zinc-700">{m.role}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECURITY & AUDIT */}
      {tab === 'security' && (
        <div className="koji-saas-card overflow-x-auto">
          <div className="px-4 py-3 border-b border-zinc-200 font-semibold text-sm">Platform-Wide Immutable Audit Log</div>
          <table className="koji-saas-table">
            <thead><tr><th>Time</th><th>Actor</th><th>Type</th><th>Action</th><th>Tenant / Target</th></tr></thead>
            <tbody>
              {auditLogs.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-8 text-zinc-400">No audit events yet.</td></tr>
              ) : auditLogs.map((ev) => (
                <tr key={ev.id}>
                  <td className="text-xs text-zinc-500 whitespace-nowrap">{new Date(ev.created_at).toLocaleString()}</td>
                  <td className="font-medium text-zinc-900">{ev.actor_email}</td>
                  <td><span className="koji-saas-badge bg-zinc-100 text-zinc-700">{ev.actor_type}</span></td>
                  <td><span className="koji-saas-badge bg-red-50 text-[#596B42] border-red-100">{ev.action}</span></td>
                  <td className="text-xs text-zinc-500">{ev.tenant_id || 'platform'} · {ev.target_id || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* INTEGRATIONS / API KEYS */}
      {tab === 'integrations' && (
        <div className="space-y-4">
          <div className="koji-saas-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900">Platform API Keys (SHA-256 hashed at rest)</h2>
              <button
                type="button"
                onClick={async () => {
                  const res = await api.saCreateApiKey(`Key ${new Date().toISOString().slice(0, 10)}`);
                  setNewKeySecret(res.secretOnce);
                  await loadTab('integrations');
                }}
                className="koji-saas-btn-primary px-3 py-1.5 text-xs"
              >
                + Generate Key
              </button>
            </div>
            {newKeySecret && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs">
                <div className="font-semibold text-amber-900 mb-1">Copy this API key now — it will not be shown again:</div>
                <code className="block bg-white p-2 rounded border border-amber-200 break-all">{newKeySecret}</code>
              </div>
            )}
            <table className="koji-saas-table">
              <thead><tr><th>Name</th><th>Prefix</th><th>Created By</th><th>Date</th></tr></thead>
              <tbody>
                {(integrations?.apiKeys || []).length === 0 ? (
                  <tr><td colSpan={4} className="text-center py-6 text-zinc-400">No API keys created.</td></tr>
                ) : (integrations.apiKeys as any[]).map((k) => (
                  <tr key={k.id}>
                    <td className="font-medium text-zinc-900">{k.name}</td>
                    <td className="font-mono text-xs">{k.key_prefix}...</td>
                    <td className="text-xs">{k.created_by}</td>
                    <td className="text-xs text-zinc-500">{new Date(k.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE TENANT MODAL */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-zinc-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form onSubmit={handleCreateTenant} className="koji-saas-card w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-zinc-900">Provision New Tenant</h2>
              <button type="button" onClick={() => setShowCreate(false)}><X className="w-4 h-4 text-zinc-500" /></button>
            </div>
            <p className="text-xs text-zinc-500">
              New tenants automatically receive the lightweight <strong>Standard Website Builder</strong> (non-3D). KOJI SPACE remains the exclusive 3D flagship experience.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-medium text-zinc-700 block mb-1">Business Name *</label>
                <input required className="koji-saas-input" value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} placeholder="Senja Bakery" />
              </div>
              <div>
                <label className="font-medium text-zinc-700 block mb-1">Slug *</label>
                <input className="koji-saas-input" value={createForm.slug} onChange={(e) => setCreateForm({ ...createForm, slug: e.target.value })} placeholder="senja-bakery" />
              </div>
              <div className="sm:col-span-2">
                <label className="font-medium text-zinc-700 block mb-1">Owner Email *</label>
                <input required type="email" className="koji-saas-input" value={createForm.ownerEmail} onChange={(e) => setCreateForm({ ...createForm, ownerEmail: e.target.value })} placeholder="owner@senjabakery.com" />
              </div>
              <div>
                <label className="font-medium text-zinc-700 block mb-1">Plan</label>
                <select className="koji-saas-input" value={createForm.planCode} onChange={(e) => setCreateForm({ ...createForm, planCode: e.target.value })}>
                  {plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="font-medium text-zinc-700 block mb-1">Website Template</label>
                <select className="koji-saas-input" value={createForm.templateId} onChange={(e) => setCreateForm({ ...createForm, templateId: e.target.value })}>
                  {STANDARD_WEBSITE_TEMPLATES.map((tpl) => <option key={tpl.id} value={tpl.id}>{tpl.name}</option>)}
                </select>
              </div>
              <div>
                <label className="font-medium text-zinc-700 block mb-1">Primary Branch Name</label>
                <input className="koji-saas-input" value={createForm.branchName} onChange={(e) => setCreateForm({ ...createForm, branchName: e.target.value })} placeholder="Main Outlet" />
              </div>
              <div>
                <label className="font-medium text-zinc-700 block mb-1">Brand Accent Color</label>
                <input type="color" className="koji-saas-input h-9 p-1" value={createForm.brandColor} onChange={(e) => setCreateForm({ ...createForm, brandColor: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="koji-saas-btn-secondary px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="koji-saas-btn-primary px-4 py-2 text-xs">Create Tenant</button>
            </div>
          </form>
        </div>
      )}

      {/* TENANT DETAIL DRAWER */}
      {selectedTenant && (
        <div className="fixed inset-0 z-50 bg-zinc-900/40 backdrop-blur-[2px] flex justify-end">
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-6 shadow-xl border-l border-zinc-200 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold text-zinc-900">{selectedTenant.tenant.name}</h2>
                <p className="text-xs text-zinc-500">{selectedTenant.tenant.id} · /t/{selectedTenant.tenant.slug}</p>
              </div>
              <button type="button" onClick={() => setSelectedTenant(null)}><X className="w-5 h-5 text-zinc-500" /></button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {selectedTenant.tenant.status !== 'active' && (
                <button type="button" onClick={() => void handleVerifyActivate(selectedTenant.tenant.id, selectedTenant.tenant.name)} className="koji-saas-btn-primary px-3 py-1.5 text-xs">
                  Verify DB Invariants & Activate
                </button>
              )}
              {selectedTenant.tenant.status !== 'suspended' && (
                <button type="button" onClick={() => void handleStatusChange(selectedTenant.tenant.id, 'suspended')} className="koji-saas-btn-secondary px-3 py-1.5 text-xs text-red-700 border-red-200">
                  Suspend Tenant
                </button>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Branches ({selectedTenant.branches.length})</h3>
              {selectedTenant.branches.map((b: any) => (
                <div key={b.id} className="p-2.5 rounded-lg border border-zinc-200 text-xs flex justify-between">
                  <div><strong>{b.name}</strong> ({b.code})</div>
                  <span className="text-zinc-500">{b.status}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Audited Support Access Grant</h3>
              <p className="text-[11px] text-zinc-500">Time-limited, reason-coded read access for RAW DIGITAL TECH support engineers.</p>
              <div className="flex gap-2">
                <input
                  className="koji-saas-input text-xs"
                  placeholder="Reason (min 8 chars, e.g., Investigate order #123)"
                  value={grantReason}
                  onChange={(e) => setGrantReason(e.target.value)}
                />
                <input
                  type="number"
                  min={5}
                  max={240}
                  className="koji-saas-input w-20 text-xs"
                  value={grantMinutes}
                  onChange={(e) => setGrantMinutes(Number(e.target.value))}
                />
                <button type="button" onClick={() => void handleCreateGrant(selectedTenant.tenant.id)} className="koji-saas-btn-primary px-3 py-1.5 text-xs shrink-0">
                  Grant
                </button>
              </div>
              {selectedTenant.supportGrants?.map((g: any) => (
                <div key={g.id} className="p-2 rounded bg-zinc-50 border border-zinc-200 text-[11px] flex justify-between">
                  <span>{g.reason} ({g.platform_user_email})</span>
                  <span className="text-zinc-500">exp {new Date(g.expires_at).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
