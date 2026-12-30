import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { ColumnDef } from '@tanstack/react-table';
import { Building2, Database, KeyRound, Layers, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { KojiDataGrid } from '../ui/KojiDataGrid';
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
  const { t } = useI18n();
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
      onToast(t('Tenant provisioned.', 'Tenant berhasil dibuat.'), 'success');
      await loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const handleEntitlementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantReason.trim()) {
      onToast(t('Audit reason is mandatory.', 'Alasan audit wajib diisi.'), 'error');
      return;
    }
    try {
      await updateTenantEntitlement(
        selectedTenantId,
        { featureKey: grantKey, source: 'override', isEnabled: grantEnabled, reason: grantReason.trim() },
        resolveBearer
      );
      setGrantReason('');
      onToast(t('Entitlement updated & audited.', 'Hak fitur diperbarui & diaudit.'), 'success');
      await loadAll();
    } catch (err) {
      onToast((err as Error).message, 'error');
    }
  };

  const catalogColumns = useMemo<ColumnDef<PlatformFeatureDto, unknown>[]>(
    () => [
      {
        accessorKey: 'moduleNumber',
        header: '#',
        cell: (info) => <span className="font-mono text-[#64676D]">{String(info.getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: t('Module Name', 'Nama Modul'),
        cell: (info) => <span className="font-semibold text-[#17181B]">{String(info.getValue())}</span>,
      },
      {
        accessorKey: 'key',
        header: t('Machine Key', 'Kunci Mesin'),
        cell: (info) => <span className="font-mono text-[#64676D]">{String(info.getValue())}</span>,
      },
      {
        accessorKey: 'category',
        header: t('Category', 'Kategori'),
        cell: (info) => (
          <span className="uppercase text-[10px] font-semibold text-[#64676D]">
            {String(info.getValue())}
          </span>
        ),
      },
      {
        id: 'status',
        header: `${t('Status', 'Status')} (${selectedTenantId})`,
        cell: ({ row }) => {
          const ent = entitlements.find((e) => e.featureKey === row.original.key);
          return ent?.isEnabled ? (
            <span className="px-2 py-0.5 rounded-full bg-[#ECFDF3] text-[#16834A] font-semibold text-[10px]">
              {t('Enabled', 'Aktif')} ({ent.source})
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-[#F0F1F3] text-[#64676D] font-semibold text-[10px]">
              {t('Not granted', 'Belum diberikan')}
            </span>
          );
        },
      },
    ],
    [entitlements, selectedTenantId, t]
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#17181B]">
            {t('Platform Superadmin · Control Center', 'Platform Superadmin · Pusat Kontrol')}
          </h2>
          <p className="text-xs text-[#64676D]">
            {t(
              'Connected to /api/platform/* — 35-module feature catalog (TanStack Table), tenant entitlements & audit trail.',
              'Terhubung ke /api/platform/* — katalog 35 modul (TanStack Table), hak fitur tenant & jejak audit.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E5E8] bg-white text-xs font-semibold hover:bg-[#F5F6F8] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('Refresh', 'Muat Ulang')}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700 font-medium">
          {error}
        </div>
      )}

      {/* Health Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E3E5E8] rounded-xl p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-[#64676D]">
            <Database className="w-3.5 h-3.5 text-[#E85B19]" /> {t('Storage Mode', 'Mode Penyimpanan')}
          </div>
          <div className="mt-1.5 text-sm font-bold text-[#17181B]">
            {health?.storageMode === 'postgres-connected'
              ? 'PostgreSQL (Connected)'
              : health?.storageMode === 'postgres-error-fallback'
              ? 'PostgreSQL Error (Fallback)'
              : 'Local JSON Fallback'}
          </div>
          <div className="text-[11px] text-[#64676D] mt-0.5">
            {health?.storageMode === 'postgres-connected'
              ? 'DATABASE_URL active & migrated'
              : health?.storageMode === 'postgres-error-fallback'
              ? 'Check DATABASE_URL connectivity'
              : 'Set DATABASE_URL for Postgres'}
          </div>
        </div>
        <div className="bg-white border border-[#E3E5E8] rounded-xl p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-[#64676D]">
            <Layers className="w-3.5 h-3.5 text-[#E85B19]" /> {t('Feature Catalog', 'Katalog Fitur')}
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums">{health?.catalogCount ?? catalog.length}</div>
          <div className="text-[11px] text-[#64676D]">{t('Master blueprint modules', 'Modul blueprint master')}</div>
        </div>
        <div className="bg-white border border-[#E3E5E8] rounded-xl p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-[#64676D]">
            <Building2 className="w-3.5 h-3.5 text-[#E85B19]" /> {t('Tenants', 'Tenant')}
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums">{health?.tenantCount ?? tenants.length}</div>
          <div className="text-[11px] text-[#64676D]">{t('Isolated boundaries', 'Batas isolasi data')}</div>
        </div>
        <div className="bg-white border border-[#E3E5E8] rounded-xl p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-[#64676D]">
            <KeyRound className="w-3.5 h-3.5 text-[#E85B19]" /> {t('Active Entitlements', 'Hak Fitur Aktif')}
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums">{health?.entitlementCount ?? entitlements.length}</div>
          <div className="text-[11px] text-[#64676D]">{t('Server-enforced grants', 'Ditegakkan server')}</div>
        </div>
      </div>

      {effectiveRole === 'owner' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Tenants + Provision Form */}
          <div className="bg-white border border-[#E3E5E8] rounded-xl p-4 space-y-4">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#E85B19]" /> {t('Tenants & Provisioning', 'Tenant & Penyediaan')}
            </h3>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {tenants.map((tn) => (
                <button
                  key={tn.id}
                  type="button"
                  onClick={() => setSelectedTenantId(tn.id)}
                  className={`w-full text-left p-3 rounded-lg border flex items-center justify-between text-xs cursor-pointer ${
                    selectedTenantId === tn.id ? 'border-[#E85B19] bg-[#FFF1E8]' : 'border-[#E3E5E8] hover:bg-[#F5F6F8]'
                  }`}
                >
                  <div>
                    <div className="font-bold text-[#17181B]">{tn.name}</div>
                    <div className="font-mono text-[11px] text-[#64676D]">{tn.id} · {tn.outlets} outlet(s)</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#F0F1F3] text-[#17181B] font-semibold uppercase text-[10px]">
                    {tn.plan}
                  </span>
                </button>
              ))}
            </div>

            <form onSubmit={handleCreateTenant} className="pt-3 border-t border-[#E3E5E8] flex flex-wrap gap-2">
              <input
                value={newTenantName}
                onChange={(e) => setNewTenantName(e.target.value)}
                placeholder={t('New tenant name…', 'Nama tenant baru…')}
                className="flex-1 min-w-[160px] h-9 px-3 rounded-lg border border-[#E3E5E8] text-xs"
              />
              <select
                value={newTenantPlan}
                onChange={(e) => setNewTenantPlan(e.target.value as PlatformTenantDto['plan'])}
                className="h-9 px-2.5 rounded-lg border border-[#E3E5E8] text-xs"
              >
                <option value="starter">Starter</option>
                <option value="professional">Professional</option>
                <option value="enterprise">Enterprise</option>
              </select>
              <button
                type="submit"
                className="h-9 px-3 rounded-lg bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> {t('Add', 'Tambah')}
              </button>
            </form>
          </div>

          {/* Entitlement Override Form */}
          <div className="bg-white border border-[#E3E5E8] rounded-xl p-4 space-y-4">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#E85B19]" /> {t('Entitlement Override', 'Override Hak Fitur')} ({selectedTenantId})
            </h3>
            <form onSubmit={handleEntitlementSubmit} className="space-y-3">
              <select
                value={grantKey}
                onChange={(e) => setGrantKey(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#E3E5E8] text-xs"
              >
                {catalog.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.moduleNumber} · {f.name} ({f.key})
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" checked={grantEnabled} onChange={() => setGrantEnabled(true)} className="accent-[#E85B19]" />
                  {t('Enable (Grant)', 'Aktifkan (Berikan)')}
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" checked={!grantEnabled} onChange={() => setGrantEnabled(false)} className="accent-[#E85B19]" />
                  {t('Disable (Revoke)', 'Nonaktifkan (Cabut)')}
                </label>
              </div>
              <input
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                placeholder={t('Mandatory audit reason…', 'Alasan audit wajib…')}
                className="w-full h-9 px-3 rounded-lg border border-[#E3E5E8] text-xs"
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-semibold cursor-pointer"
              >
                {t('Apply Override & Record Audit', 'Terapkan Override & Catat Audit')}
              </button>
            </form>

            <div className="pt-2 border-t border-[#E3E5E8]">
              <div className="text-[11px] font-bold text-[#64676D] uppercase mb-1.5">
                {t('Recent Audit Events', 'Event Audit Terbaru')} ({audit.length})
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto text-[11px]">
                {audit.slice(0, 8).map((ev) => (
                  <div key={ev.id} className="p-2 rounded bg-[#F5F6F8] border border-[#EDF0F4] flex justify-between gap-2">
                    <span className="font-mono text-[#17181B]">{ev.action} · {ev.targetId}</span>
                    <span className="text-[#64676D] truncate">{ev.reason}</span>
                  </div>
                ))}
                {audit.length === 0 && <div className="text-[#858992]">{t('No audit mutations yet.', 'Belum ada mutasi audit.')}</div>}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-[#FFF8EB] border border-[#F5D799] text-xs text-[#A96500]">
          {t('Tenant provisioning, entitlement overrides, and global audit require Owner role.', 'Penyediaan tenant, override hak fitur, dan audit global memerlukan role Owner.')}
        </div>
      )}

      {/* 35-Module Feature Catalog powered by @tanstack/react-table */}
      <KojiDataGrid
        title={`${t('Master Feature Catalog', 'Katalog Fitur Master')} — ${catalog.length} ${t('Module Groups (6.1 – 6.35)', 'Kelompok Modul (6.1 – 6.35)')}`}
        data={catalog}
        columns={catalogColumns}
        searchPlaceholder={t('Filter modules by name, key, or category…', 'Filter modul berdasarkan nama, kunci, atau kategori…')}
        pageSize={12}
      />
    </motion.div>
  );
}
