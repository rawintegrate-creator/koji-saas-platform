import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Database, KeyRound, Layers, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  createTenant,
  fetchAuditEvents,
  fetchFeatureCatalog,
  fetchPlatformHealth,
  fetchTenantEntitlements,
  fetchTenants,
  updateTenantEntitlement,
  type AuditEventDto,
  type PlatformFeatureDto,
  type PlatformHealthDto,
  type PlatformTenantDto,
  type TenantEntitlementDto,
} from '../../services/platformService';

export function PlatformControlTab({
  effectiveRole,
  resolveBearer,
  onToast,
}: {
  effectiveRole: string;
  resolveBearer: () => Promise<string | null>;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [health, setHealth] = useState<PlatformHealthDto | null>(null);
  const [catalog, setCatalog] = useState<PlatformFeatureDto[]>([]);
  const [tenants, setTenants] = useState<PlatformTenantDto[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState('tenant-koji-space');
  const [entitlements, setEntitlements] = useState<TenantEntitlementDto[]>([]);
  const [audit, setAudit] = useState<AuditEventDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newTenantName, setNewTenantName] = useState('');
  const [newTenantPlan, setNewTenantPlan] = useState<PlatformTenantDto['plan']>('starter');
  const [grantKey, setGrantKey] = useState('rnd.product_development');
  const [grantEnabled, setGrantEnabled] = useState(true);
  const [grantReason, setGrantReason] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, c] = await Promise.all([fetchPlatformHealth(), fetchFeatureCatalog()]);
      setHealth(h);
      setCatalog(c.features);
      if (effectiveRole === 'owner') {
        const [tRes, eRes, aRes] = await Promise.all([
          fetchTenants(resolveBearer),
          fetchTenantEntitlements(selectedTenantId, resolveBearer),
          fetchAuditEvents(undefined, resolveBearer),
        ]);
        setTenants(tRes.tenants);
        setEntitlements(eRes.entitlements);
        setAudit(aRes.events);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [effectiveRole, resolveBearer, selectedTenantId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTenantName.trim()) return;
    try {
      const slug = newTenantName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await createTenant({ name: newTenantName.trim(), slug, plan: newTenantPlan }, resolveBearer);
      setNewTenantName('');
      onToast('Tenant provisioned.', 'success');
      await loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleEntitlementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantReason.trim()) {
      onToast('Audit reason is mandatory.', 'error');
      return;
    }
    try {
      await updateTenantEntitlement(
        selectedTenantId,
        { featureKey: grantKey, source: 'override', isEnabled: grantEnabled, reason: grantReason.trim() },
        resolveBearer
      );
      setGrantReason('');
      onToast('Entitlement updated & audited.', 'success');
      await loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#17181B]">Platform Superadmin · Control Center</h2>
          <p className="text-xs text-[#64676D]">
            Connected directly to <code>/api/platform/*</code> — 35-module feature catalog, tenant entitlements &amp; audit trail.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 font-medium">
          {error}
        </div>
      )}

      {/* Health Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-neutral-500">
            <Database className="w-3.5 h-3.5" /> Storage Mode
          </div>
          <div className="mt-1.5 text-sm font-bold text-neutral-900">
            {health?.storageMode === 'postgres-connected'
              ? 'PostgreSQL (Connected)'
              : health?.storageMode === 'postgres-error-fallback'
              ? 'PostgreSQL Error (Fallback)'
              : 'Local JSON Fallback'}
          </div>
          <div className="text-[11px] text-neutral-500 mt-0.5">
            {health?.storageMode === 'postgres-connected'
              ? 'DATABASE_URL active & migrated'
              : health?.storageMode === 'postgres-error-fallback'
              ? 'Check DATABASE_URL connectivity'
              : 'Set DATABASE_URL for Postgres'}
          </div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-neutral-500">
            <Layers className="w-3.5 h-3.5" /> Feature Catalog
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums">{health?.catalogCount ?? catalog.length}</div>
          <div className="text-[11px] text-neutral-500">Master blueprint modules</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-neutral-500">
            <Building2 className="w-3.5 h-3.5" /> Tenants
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums">{health?.tenantCount ?? tenants.length}</div>
          <div className="text-[11px] text-neutral-500">Isolated boundaries</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-neutral-500">
            <KeyRound className="w-3.5 h-3.5" /> Active Entitlements
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums">{health?.entitlementCount ?? entitlements.length}</div>
          <div className="text-[11px] text-neutral-500">Server-enforced grants</div>
        </div>
      </div>

      {effectiveRole === 'owner' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Tenants + Provision Form */}
          <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-4">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Building2 className="w-4 h-4" /> Tenants &amp; Provisioning
            </h3>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {tenants.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTenantId(t.id)}
                  className={`w-full text-left p-3 rounded-lg border flex items-center justify-between text-xs cursor-pointer ${
                    selectedTenantId === t.id ? 'border-orange-500 bg-orange-50' : 'border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  <div>
                    <div className="font-bold text-neutral-900">{t.name}</div>
                    <div className="font-mono text-[11px] text-neutral-500">{t.id} · {t.outlets} outlet(s)</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 font-semibold uppercase text-[10px]">
                    {t.plan}
                  </span>
                </button>
              ))}
            </div>

            <form onSubmit={handleCreateTenant} className="pt-3 border-t border-neutral-200 flex flex-wrap gap-2">
              <input
                value={newTenantName}
                onChange={(e) => setNewTenantName(e.target.value)}
                placeholder="New tenant name…"
                className="flex-1 min-w-[160px] h-9 px-3 rounded-lg border border-neutral-200 text-xs"
              />
              <select
                value={newTenantPlan}
                onChange={(e) => setNewTenantPlan(e.target.value as PlatformTenantDto['plan'])}
                className="h-9 px-2.5 rounded-lg border border-neutral-200 text-xs"
              >
                <option value="starter">Starter</option>
                <option value="professional">Professional</option>
                <option value="enterprise">Enterprise</option>
              </select>
              <button
                type="submit"
                className="h-9 px-3 rounded-lg bg-[#E85B19] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>
          </div>

          {/* Entitlement Override Form */}
          <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-4">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" /> Entitlement Override ({selectedTenantId})
            </h3>
            <form onSubmit={handleEntitlementSubmit} className="space-y-3">
              <select
                value={grantKey}
                onChange={(e) => setGrantKey(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-neutral-200 text-xs"
              >
                {catalog.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.moduleNumber} · {f.name} ({f.key})
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" checked={grantEnabled} onChange={() => setGrantEnabled(true)} /> Enable (Grant)
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" checked={!grantEnabled} onChange={() => setGrantEnabled(false)} /> Disable (Revoke)
                </label>
              </div>
              <input
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                placeholder="Mandatory audit reason…"
                className="w-full h-9 px-3 rounded-lg border border-neutral-200 text-xs"
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#E85B19] text-white text-xs font-semibold cursor-pointer"
              >
                Apply Override &amp; Record Audit
              </button>
            </form>

            <div className="pt-2 border-t border-neutral-200">
              <div className="text-[11px] font-bold text-neutral-500 uppercase mb-1.5">Recent Audit Events ({audit.length})</div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto text-[11px]">
                {audit.slice(0, 8).map((ev) => (
                  <div key={ev.id} className="p-2 rounded bg-neutral-50 border border-neutral-100 flex justify-between gap-2">
                    <span className="font-mono text-neutral-800">{ev.action} · {ev.targetId}</span>
                    <span className="text-neutral-500 truncate">{ev.reason}</span>
                  </div>
                ))}
                {audit.length === 0 && <div className="text-neutral-400">No audit mutations yet.</div>}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
          Tenant provisioning, entitlement overrides, and global audit require Owner role.
        </div>
      )}

      {/* 35-Module Feature Catalog Table */}
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 text-xs font-bold text-neutral-700">
          Master Feature Catalog — {catalog.length} Module Groups (6.1 – 6.35)
        </div>
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-xs">
            <thead className="bg-neutral-50 text-left">
              <tr>
                <th className="px-4 py-2 font-semibold">#</th>
                <th className="px-4 py-2 font-semibold">Module Name</th>
                <th className="px-4 py-2 font-semibold">Machine Key</th>
                <th className="px-4 py-2 font-semibold">Category</th>
                <th className="px-4 py-2 font-semibold">Status ({selectedTenantId})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {catalog.map((f) => {
                const ent = entitlements.find((e) => e.featureKey === f.key);
                return (
                  <tr key={f.key} className="hover:bg-neutral-50">
                    <td className="px-4 py-2 font-mono text-neutral-500">{f.moduleNumber}</td>
                    <td className="px-4 py-2 font-semibold text-neutral-900">{f.name}</td>
                    <td className="px-4 py-2 font-mono text-neutral-600">{f.key}</td>
                    <td className="px-4 py-2 uppercase text-[10px] font-semibold text-neutral-500">{f.category}</td>
                    <td className="px-4 py-2">
                      {ent?.isEnabled ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-[10px]">
                          Enabled ({ent.source})
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-500 font-semibold text-[10px]">
                          Not granted
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
