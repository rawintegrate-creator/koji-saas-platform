import React, { useEffect, useState } from 'react';
import { Building2, CreditCard, Globe, ShieldCheck, Users } from 'lucide-react';
import { formatIdrCompact, type SaasApiClient } from '../../services/saasApi';

export function SubscriptionBillingPanel({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    void api.getBilling().then(setData).catch(() => undefined);
  }, [tenantSlug]);

  const sub = data?.subscription;
  const usage = data?.usage || {};

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900">Subscription & Billing</h1>
        <p className="text-sm text-zinc-500">Current plan, entitlements, usage limits, and verified invoice history.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="koji-saas-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2"><CreditCard className="w-4 h-4 text-[#C81E1E]" /><h2 className="text-sm font-semibold">Current Plan</h2></div>
            <span className="koji-saas-badge bg-amber-50 text-amber-700 border-amber-200">{sub?.status || 'none'}</span>
          </div>
          <div className="text-2xl font-bold text-zinc-900 mt-2">{sub?.plan_name || 'No active plan'}</div>
          <div className="text-xs text-zinc-500 mt-1">
            {sub ? `${formatIdrCompact(sub.price_idr)} / ${sub.billing_cycle} · Provider: ${sub.provider}` : 'Contact RAW DIGITAL TECH to assign a plan.'}
          </div>
          <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-zinc-100 text-xs">
            <div><div className="text-zinc-500">Branches</div><div className="font-bold text-zinc-900 text-sm">{usage.branches ?? 0} / {sub?.max_branches ?? '—'}</div></div>
            <div><div className="text-zinc-500">Active Staff</div><div className="font-bold text-zinc-900 text-sm">{usage.staff ?? 0} / {sub?.max_staff ?? '—'}</div></div>
            <div><div className="text-zinc-500">Products</div><div className="font-bold text-zinc-900 text-sm">{usage.products ?? 0} / {sub?.max_products ?? '—'}</div></div>
          </div>
        </div>
        <div className="koji-saas-card p-5 space-y-2">
          <h3 className="text-sm font-semibold text-zinc-900">AI Budget Meter</h3>
          <div className="text-xl font-bold text-zinc-900">{formatIdrCompact(usage.aiCostIdr || 0)}</div>
          <p className="text-xs text-zinc-500">Cumulative recorded AI cost for this tenant.</p>
        </div>
      </div>

      <div className="koji-saas-card overflow-x-auto">
        <div className="px-4 py-3 border-b border-zinc-200 font-semibold text-sm">Invoices</div>
        <table className="koji-saas-table">
          <thead><tr><th>Invoice #</th><th>Amount</th><th>Status</th><th>Due Date</th></tr></thead>
          <tbody>
            {(data?.invoices || []).length === 0 ? <tr><td colSpan={4} className="text-center py-8 text-zinc-400">No invoices yet.</td></tr> : (data.invoices as any[]).map((inv) => (
              <tr key={inv.id}>
                <td className="font-mono text-xs">{inv.invoice_number}</td>
                <td className="font-semibold">{formatIdrCompact(inv.amount_idr)}</td>
                <td><span className="koji-saas-badge bg-amber-50 text-amber-700">{inv.status}</span></td>
                <td className="text-xs text-zinc-500">{new Date(inv.due_date).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SettingsSecurityPanel({ api, tenantSlug }: { api: SaasApiClient; tenantSlug: string }) {
  const [branches, setBranches] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [domains, setDomains] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [branchForm, setBranchForm] = useState({ name: '', code: '', address: '' });
  const [memberForm, setMemberForm] = useState({ email: '', role: 'kasir', branchScope: 'all' as 'all' | 'restricted' });
  const [domainHost, setDomainHost] = useState('');

  const load = async () => {
    const [b, m, d, l] = await Promise.all([
      api.getBranches(),
      api.getMembers(),
      api.getDomains(),
      api.getAuditLogs(),
    ]);
    setBranches(b.branches || []);
    setMembers(m.members || []);
    setDomains(d.domains || []);
    setLogs(l.logs || []);
  };

  useEffect(() => {
    void load().catch(() => undefined);
  }, [tenantSlug]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900">Branches, Team, Domains & Security</h1>
        <p className="text-sm text-zinc-500">Multi-branch access control, custom domain verification records, and immutable audit trail.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="koji-saas-card p-4 space-y-3">
          <div className="flex items-center gap-2"><Building2 className="w-4 h-4 text-[#C81E1E]" /><h2 className="text-sm font-semibold">Branches ({branches.length})</h2></div>
          <form onSubmit={async (e) => { e.preventDefault(); await api.createBranch(branchForm); setBranchForm({ name: '', code: '', address: '' }); await load(); }} className="flex gap-2">
            <input required className="koji-saas-input text-xs" placeholder="Branch name" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} />
            <input required className="koji-saas-input text-xs w-28 uppercase" placeholder="CODE" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value.toUpperCase() })} />
            <button type="submit" className="koji-saas-btn-primary px-3 text-xs shrink-0">Add</button>
          </form>
          <div className="space-y-1.5 text-xs">
            {branches.map((b) => (
              <div key={b.id} className="p-2.5 rounded-lg border border-zinc-200 flex justify-between">
                <div><strong>{b.name}</strong> <span className="text-zinc-400">({b.code})</span></div>
                {b.is_primary ? <span className="koji-saas-badge bg-zinc-900 text-white">Primary</span> : <span className="text-zinc-500">{b.status}</span>}
              </div>
            ))}
          </div>
        </div>

        <div className="koji-saas-card p-4 space-y-3">
          <div className="flex items-center gap-2"><Users className="w-4 h-4 text-[#C81E1E]" /><h2 className="text-sm font-semibold">Team Memberships ({members.length})</h2></div>
          <form onSubmit={async (e) => { e.preventDefault(); await api.addMember(memberForm); setMemberForm({ email: '', role: 'kasir', branchScope: 'all' }); await load(); }} className="flex gap-2 flex-wrap">
            <input required type="email" className="koji-saas-input text-xs flex-1 min-w-[160px]" placeholder="staff@brand.com" value={memberForm.email} onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })} />
            <select className="koji-saas-input text-xs w-28" value={memberForm.role} onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}>
              <option value="manager">Manager</option><option value="admin">Admin</option><option value="kasir">Kasir</option><option value="barista">Barista</option><option value="support">Support</option>
            </select>
            <button type="submit" className="koji-saas-btn-primary px-3 text-xs">Invite</button>
          </form>
          <div className="space-y-1.5 text-xs">
            {members.map((m) => (
              <div key={m.id} className="p-2.5 rounded-lg border border-zinc-200 flex justify-between items-center">
                <span className="font-medium text-zinc-900">{m.user_email}</span>
                <span className="koji-saas-badge bg-zinc-100 text-zinc-700">{m.role} · {m.branch_scope}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="koji-saas-card p-4 space-y-3">
        <div className="flex items-center gap-2"><Globe className="w-4 h-4 text-[#C81E1E]" /><h2 className="text-sm font-semibold">Custom Domains</h2></div>
        <form onSubmit={async (e) => { e.preventDefault(); await api.addDomain(domainHost); setDomainHost(''); await load(); }} className="flex gap-2 max-w-lg">
          <input required className="koji-saas-input text-xs" placeholder="order.yourbrand.com" value={domainHost} onChange={(e) => setDomainHost(e.target.value)} />
          <button type="submit" className="koji-saas-btn-primary px-3 text-xs shrink-0">Register Domain</button>
        </form>
        <div className="space-y-1.5 text-xs">
          {domains.length === 0 ? <p className="text-zinc-400">No custom domains registered. Default URL is <code>/t/{tenantSlug}</code>.</p> : domains.map((d) => (
            <div key={d.id} className="p-2.5 rounded-lg border border-zinc-200 flex flex-wrap justify-between gap-2">
              <div><strong>{d.hostname}</strong> · TXT: <code>{d.verification_token}</code></div>
              <span className="koji-saas-badge bg-amber-50 text-amber-700">{d.verification_status}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="koji-saas-card overflow-x-auto">
        <div className="px-4 py-3 border-b border-zinc-200 flex items-center gap-2 font-semibold text-sm"><ShieldCheck className="w-4 h-4 text-[#C81E1E]" />Tenant Audit Log</div>
        <table className="koji-saas-table">
          <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th></tr></thead>
          <tbody>
            {logs.length === 0 ? <tr><td colSpan={4} className="text-center py-6 text-zinc-400">No audit events recorded yet.</td></tr> : logs.map((l) => (
              <tr key={l.id}>
                <td className="text-xs text-zinc-500 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                <td className="font-medium text-zinc-900">{l.actor_email}</td>
                <td><span className="koji-saas-badge bg-zinc-100 text-zinc-700">{l.action}</span></td>
                <td className="text-xs text-zinc-500">{l.target_type} {l.target_id || ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
