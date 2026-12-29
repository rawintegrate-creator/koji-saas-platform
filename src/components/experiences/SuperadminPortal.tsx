import React, { useState } from 'react';
import {
  Activity,
  Building2,
  CreditCard,
  Database,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  Plus,
  Rocket,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { KojiAppShell, NavItem } from '../shell/KojiAppShell';
import {
  Badge,
  Button,
  Card,
  ColumnDef,
  DataTable,
  Drawer,
  Input,
  KpiTile,
  Modal,
} from '../ui';

interface TenantRecord {
  id: string;
  name: string;
  owner: string;
  plan: 'Starter' | 'Professional' | 'Enterprise';
  outlets: number;
  status: 'Active' | 'Trial' | 'Suspended';
  mrr: string;
  entitlements: string[];
}

const INITIAL_TENANTS: TenantRecord[] = [
  {
    id: 'TN-001',
    name: 'KOJI SPACE',
    owner: 'Adhib Bagus',
    plan: 'Enterprise',
    outlets: 12,
    status: 'Active',
    mrr: 'Rp 18.500.000',
    entitlements: ['POS & Cashier', 'KDS', 'Inventory', 'KOJI R&D Studio', 'Dynamic Builders', 'AI Copilot'],
  },
  {
    id: 'TN-002',
    name: 'KOJI BREW',
    owner: 'Raka Pratama',
    plan: 'Professional',
    outlets: 8,
    status: 'Active',
    mrr: 'Rp 9.200.000',
    entitlements: ['POS & Cashier', 'KDS', 'Inventory', 'CRM & Loyalty'],
  },
  {
    id: 'TN-003',
    name: 'KOJI EATERY',
    owner: 'Sinta Wijaya',
    plan: 'Starter',
    outlets: 3,
    status: 'Trial',
    mrr: 'Rp 2.400.000',
    entitlements: ['POS & Cashier', 'Menu Management', 'Daily Stock'],
  },
  {
    id: 'TN-004',
    name: 'KOJI CLOUD KITCHEN',
    owner: 'Dimas Putra',
    plan: 'Enterprise',
    outlets: 6,
    status: 'Active',
    mrr: 'Rp 14.800.000',
    entitlements: ['POS & Cashier', 'KDS', 'Delivery & Dispatch', 'KOJI R&D Studio'],
  },
];

export function SuperadminPortal({ onSwitchPortal }: { onSwitchPortal: (p: string) => void }) {
  const { t } = useI18n();
  const [activeNav, setActiveNav] = useState('dashboard');
  const [tenants, setTenants] = useState<TenantRecord[]>(INITIAL_TENANTS);
  const [selectedTenant, setSelectedTenant] = useState<TenantRecord | null>(null);
  const [grantModalOpen, setGrantModalOpen] = useState(false);
  const [grantFeature, setGrantFeature] = useState('KOJI R&D Studio');
  const [grantReason, setGrantReason] = useState('');

  const navItems: NavItem[] = [
    { id: 'dashboard', label: t('Platform Overview', 'Ringkasan Platform'), group: t('Command', 'Komando'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'tenants', label: t('Tenant Directory', 'Direktori Tenant'), group: t('Command', 'Komando'), icon: <Building2 className="w-4 h-4" />, badge: tenants.length },
    { id: 'catalog', label: t('Feature Catalog', 'Katalog Fitur'), group: t('Entitlements', 'Hak Fitur'), icon: <Layers className="w-4 h-4" />, badge: 35 },
    { id: 'billing', label: t('Plans & Billing', 'Paket & Tagihan'), group: t('Entitlements', 'Hak Fitur'), icon: <CreditCard className="w-4 h-4" /> },
    { id: 'security', label: t('Security & Audit', 'Keamanan & Audit'), group: t('Governance', 'Tata Kelola'), icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'infra', label: t('Release & DR Health', 'Rilis & Kesehatan DR'), group: t('Governance', 'Tata Kelola'), icon: <Database className="w-4 h-4" /> },
  ];

  const columns: ColumnDef<TenantRecord>[] = [
    {
      key: 'name',
      header: t('Tenant', 'Tenant'),
      sortable: true,
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <div className="font-semibold text-[#17181B]">{r.name}</div>
          <div className="text-[11px] text-[#64676D] font-mono">{r.id} · {r.owner}</div>
        </div>
      ),
    },
    {
      key: 'plan',
      header: t('Plan', 'Paket'),
      render: (r) => <Badge tone={r.plan === 'Enterprise' ? 'orange' : 'neutral'}>{r.plan}</Badge>,
    },
    {
      key: 'outlets',
      header: t('Outlets', 'Outlet'),
      align: 'right',
      sortable: true,
      sortValue: (r) => r.outlets,
      render: (r) => <span className="font-semibold">{r.outlets}</span>,
    },
    {
      key: 'mrr',
      header: 'MRR',
      align: 'right',
      render: (r) => <span className="font-semibold">{r.mrr}</span>,
    },
    {
      key: 'status',
      header: t('Status', 'Status'),
      render: (r) => (
        <Badge tone={r.status === 'Active' ? 'success' : r.status === 'Trial' ? 'info' : 'danger'} dot>
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <Button variant="secondary" size="compact" onClick={() => setSelectedTenant(r)}>
          {t('Tenant 360', 'Detail 360')}
        </Button>
      ),
    },
  ];

  const handleGrantEntitlement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant || !grantReason.trim()) return;
    setTenants((prev) =>
      prev.map((item) =>
        item.id === selectedTenant.id && !item.entitlements.includes(grantFeature)
          ? { ...item, entitlements: [...item.entitlements, grantFeature] }
          : item
      )
    );
    setSelectedTenant((prev) =>
      prev && !prev.entitlements.includes(grantFeature)
        ? { ...prev, entitlements: [...prev.entitlements, grantFeature] }
        : prev
    );
    setGrantReason('');
    setGrantModalOpen(false);
  };

  return (
    <KojiAppShell
      portalLabel={t('PLATFORM SUPERADMIN · RAW DIGITAL TECH', 'PLATFORM SUPERADMIN · RAW DIGITAL TECH')}
      navItems={navItems}
      activeNavId={activeNav}
      onSelectNav={setActiveNav}
      userName="Platform Admin"
      userRole="RAW DIGITAL TECH"
      headerActions={
        <Button variant="secondary" size="compact" onClick={() => onSwitchPortal('marketing')}>
          {t('Exit to Portal', 'Keluar ke Portal')}
        </Button>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#17181B]">
              {t('Platform Control Center', 'Pusat Kontrol Platform')}
            </h1>
            <p className="text-sm text-[#64676D] mt-0.5">
              {t(
                'Manage multi-tenant lifecycle, feature catalog, entitlements, billing & platform health.',
                'Kelola siklus hidup multi-tenant, katalog fitur, hak akses, tagihan & kesehatan platform.'
              )}
            </p>
          </div>
          <Button leftIcon={<Plus className="w-4 h-4" />} onClick={() => setActiveNav('tenants')}>
            {t('Provision Tenant', 'Buat Tenant Baru')}
          </Button>
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiTile label={t('Active Tenants', 'Tenant Aktif')} value="120" delta="+10 this month" icon={<Building2 className="w-4 h-4" />} />
          <KpiTile label={t('Active Outlets', 'Outlet Aktif')} value="1,250" delta="+112 this month" icon={<Sliders className="w-4 h-4" />} />
          <KpiTile label={t('Platform MRR', 'MRR Platform')} value="Rp 2.45B" delta="+14.2%" icon={<CreditCard className="w-4 h-4" />} />
          <KpiTile label={t('System Health', 'Kesehatan Sistem')} value="99.97%" delta="All services healthy" icon={<Activity className="w-4 h-4" />} />
        </div>

        {activeNav === 'catalog' ? (
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">{t('Master Feature Catalog (35 Module Groups)', 'Katalog Fitur Master (35 Kelompok Modul)')}</h2>
                <p className="text-xs text-[#64676D]">{t('Entitlement-before-permission enforcement across all tenants.', 'Penegakan hak fitur sebelum permission di seluruh tenant.')}</p>
              </div>
              <Badge tone="orange">v3.0 Registry</Badge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                ['pos.cashier', 'POS & Cashier', 'Core'],
                ['kds.kitchen', 'Kitchen & Production (KDS)', 'Core'],
                ['inventory.ledger', 'Inventory Management', 'Core'],
                ['rnd.product_development', 'KOJI R&D Studio', 'Add-on / Enterprise'],
                ['builders.dynamic_nav', 'Dynamic Navigation Builder', 'Enterprise'],
                ['ai.intelligence', 'KOJI AI Intelligence', 'Add-on'],
              ].map(([key, title, tier]) => (
                <div key={key} className="p-3.5 rounded-xl border border-[#E3E5E8] bg-[#F5F6F8] flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#17181B]">{title}</div>
                    <div className="text-[11px] font-mono text-[#64676D]">{key}</div>
                  </div>
                  <Badge tone={tier.includes('Enterprise') ? 'orange' : 'info'}>{tier}</Badge>
                </div>
              ))}
            </div>
          </Card>
        ) : activeNav === 'security' || activeNav === 'infra' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Lock className="w-4 h-4 text-[#E85B19]" />
                {t('Tenant Isolation & Audit Monitor', 'Monitor Isolasi Tenant & Audit')}
              </div>
              <p className="text-xs text-[#64676D]">
                {t('All tenant queries require validated server context and scoped branch IDs. No raw client tenant overrides.', 'Semua kueri tenant wajib konteks server tervalidasi. Tidak ada override tenant dari klien.')}
              </p>
              <Badge tone="success" dot>{t('Zero Cross-Tenant Leaks Detected', 'Nol Kebocoran Lintas Tenant')}</Badge>
            </Card>
            <Card className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Rocket className="w-4 h-4 text-[#E85B19]" />
                {t('Release & Backup Drill Status', 'Status Rilis & Uji Backup')}
              </div>
              <p className="text-xs text-[#64676D]">
                {t('Automated snapshots & staged rollout gates active.', 'Snapshot otomatis & gerbang rilis bertahap aktif.')}
              </p>
              <Badge tone="info" dot>{t('Last Restore Drill: Verified', 'Uji Pemulihan Terakhir: Terverifikasi')}</Badge>
            </Card>
          </div>
        ) : (
          <DataTable
            data={tenants}
            columns={columns}
            rowKey={(r) => r.id}
            searchPlaceholder={t('Search tenant name, owner, or ID…', 'Cari nama tenant, pemilik, atau ID…')}
            searchFilter={(r, q) =>
              r.name.toLowerCase().includes(q) ||
              r.owner.toLowerCase().includes(q) ||
              r.id.toLowerCase().includes(q)
            }
          />
        )}
      </div>

      {/* Tenant 360 Drawer Inspector */}
      <Drawer
        open={!!selectedTenant}
        onClose={() => setSelectedTenant(null)}
        title={selectedTenant ? `${selectedTenant.name} — Tenant 360` : ''}
        subtitle={selectedTenant ? `${selectedTenant.id} · Owner: ${selectedTenant.owner}` : ''}
        footer={
          selectedTenant && (
            <Button size="compact" leftIcon={<KeyRound className="w-3.5 h-3.5" />} onClick={() => setGrantModalOpen(true)}>
              {t('Grant Entitlement', 'Berikan Hak Fitur')}
            </Button>
          )
        }
      >
        {selectedTenant && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-[#F5F6F8] border border-[#E3E5E8]">
                <div className="text-[11px] text-[#64676D]">{t('Plan', 'Paket')}</div>
                <div className="text-sm font-bold mt-0.5">{selectedTenant.plan}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F6F8] border border-[#E3E5E8]">
                <div className="text-[11px] text-[#64676D]">MRR</div>
                <div className="text-sm font-bold mt-0.5 tabular-nums">{selectedTenant.mrr}</div>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-[#17181B] mb-2">
                {t('Active Entitlements', 'Hak Fitur Aktif')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedTenant.entitlements.map((ent) => (
                  <Badge key={ent} tone="orange">{ent}</Badge>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FFF8EB] border border-[#F5D799] text-xs text-[#A96500]">
              {t(
                'Privacy boundary: Superadmin cannot inspect confidential tenant R&D formulas or raw customer PII without time-bound audited support approval.',
                'Batas privasi: Superadmin tidak dapat melihat formula R&D rahasia atau data PII pelanggan tanpa izin dukungan beraudit.'
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Grant Entitlement Modal */}
      <Modal
        open={grantModalOpen}
        onClose={() => setGrantModalOpen(false)}
        title={t('Grant Feature Entitlement', 'Berikan Hak Fitur')}
        subtitle={selectedTenant ? `Target: ${selectedTenant.name}` : undefined}
      >
        <form onSubmit={handleGrantEntitlement} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#17181B] mb-1.5">
              {t('Feature Module', 'Modul Fitur')}
            </label>
            <select
              value={grantFeature}
              onChange={(e) => setGrantFeature(e.target.value)}
              className="w-full h-10 px-3 rounded-[10px] border border-[#E3E5E8] text-sm"
            >
              <option>KOJI R&amp;D Studio</option>
              <option>Dynamic Navigation Builder</option>
              <option>Dynamic Form Builder</option>
              <option>Franchise Management</option>
              <option>KOJI AI Intelligence</option>
            </select>
          </div>
          <Input
            label={t('Audit Reason (Mandatory)', 'Alasan Audit (Wajib)')}
            placeholder={t('e.g., Enterprise add-on approved by sales', 'mis. Add-on Enterprise disetujui sales')}
            value={grantReason}
            onChange={(e) => setGrantReason(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setGrantModalOpen(false)}>
              {t('Cancel', 'Batal')}
            </Button>
            <Button type="submit">{t('Confirm Grant', 'Konfirmasi Pemberian')}</Button>
          </div>
        </form>
      </Modal>
    </KojiAppShell>
  );
}
