import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Boxes,
  CalendarClock,
  CreditCard,
  FlaskConical,
  LayoutDashboard,
  MessageSquare,
  Plus,
  Settings,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
  Users,
  Wand2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '../../context/I18nContext';
import { KojiAppShell, NavItem } from '../shell/KojiAppShell';
import { Badge, Button, Card, DataTable, KpiTile, SegmentedTabs } from '../ui';
import { DynamicBuildersPanel } from './DynamicBuildersPanel';
import { UnifiedInboxAndAiPanel } from './UnifiedInboxAndAiPanel';

const SALES_SERIES = [
  { day: '1 Dec', current: 14.2, previous: 11.4 },
  { day: '7 Dec', current: 19.8, previous: 15.1 },
  { day: '14 Dec', current: 24.6, previous: 19.0 },
  { day: '21 Dec', current: 32.5, previous: 24.2 },
  { day: '28 Dec', current: 48.5, previous: 36.8 },
];

const MENU_ITEMS = [
  { sku: 'KOJ-MAT-01', name: 'Matcha Cream Latte', category: 'Signature', price: 'Rp 35.000', hpp: 'Rp 9.450', status: 'Published' },
  { sku: 'KOJ-ESP-02', name: 'Americano Single Origin', category: 'Espresso', price: 'Rp 28.000', hpp: 'Rp 6.200', status: 'Published' },
  { sku: 'KOJ-PAS-03', name: 'Butter Croissant', category: 'Bakery', price: 'Rp 28.000', hpp: 'Rp 10.100', status: 'Published' },
  { sku: 'KOJ-FOD-04', name: 'Spicy Truffle Pasta', category: 'Kitchen', price: 'Rp 58.000', hpp: 'Rp 19.800', status: 'Draft' },
];

const INVENTORY_ITEMS = [
  { sku: 'ING-MAT-01', name: 'Uji Matcha Ceremonial', stock: '1.5 kg', min: '2.0 kg', outlet: 'Darmo HQ', state: 'Low Stock' },
  { sku: 'ING-MIL-02', name: 'Oat Milk Barista', stock: '48 L', min: '20 L', outlet: 'All Outlets', state: 'Healthy' },
  { sku: 'ING-ARB-03', name: 'Gayo Arabica Beans', stock: '24.5 kg', min: '10 kg', outlet: 'Central Roastery', state: 'Healthy' },
  { sku: 'ING-TRF-04', name: 'Black Truffle Oil', stock: '0.4 L', min: '1.0 L', outlet: 'Gubeng', state: 'Critical' },
];

export function TenantBackOfficePortal({ onSwitchPortal }: { onSwitchPortal: (p: string) => void }) {
  const { t } = useI18n();
  const [activeNav, setActiveNav] = useState('dashboard');
  const [outlet, setOutlet] = useState('All Outlets · KOJI SPACE');
  const [range, setRange] = useState('30D');

  const navItems: NavItem[] = [
    { id: 'dashboard', label: t('Dashboard', 'Dasbor'), group: t('Overview', 'Ringkasan'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'analytics', label: t('Analytics & Reports', 'Analitik & Laporan'), group: t('Overview', 'Ringkasan'), icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'menu', label: t('Menu & Products', 'Menu & Produk'), group: t('Operations', 'Operasional'), icon: <BookOpen className="w-4 h-4" /> },
    { id: 'inventory', label: t('Inventory & Stock', 'Inventori & Stok'), group: t('Operations', 'Operasional'), icon: <Boxes className="w-4 h-4" />, badge: 2 },
    { id: 'procurement', label: t('Procurement & Warehouse', 'Pengadaan & Gudang'), group: t('Operations', 'Operasional'), icon: <Truck className="w-4 h-4" /> },
    { id: 'workforce', label: t('Workforce & Payroll', 'SDM & Penggajian'), group: t('People & Finance', 'SDM & Keuangan'), icon: <Users className="w-4 h-4" /> },
    { id: 'finance', label: t('Finance & Accounting', 'Keuangan & Akuntansi'), group: t('People & Finance', 'SDM & Keuangan'), icon: <CreditCard className="w-4 h-4" /> },
    { id: 'builders', label: t('Dynamic Builders', 'Dynamic Builders'), group: t('Platform Tools', 'Alat Platform'), icon: <Wand2 className="w-4 h-4" /> },
    { id: 'inbox_ai', label: t('Unified Inbox & AI', 'Inbox Terpadu & AI'), group: t('Platform Tools', 'Alat Platform'), icon: <Sparkles className="w-4 h-4" /> },
    { id: 'settings', label: t('Tenant Settings', 'Pengaturan Tenant'), group: t('Platform Tools', 'Alat Platform'), icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <KojiAppShell
      portalLabel={t('TENANT BACK OFFICE · KOJI SPACE', 'BACK OFFICE TENANT · KOJI SPACE')}
      navItems={navItems}
      activeNavId={activeNav}
      onSelectNav={setActiveNav}
      contextLabel={t('Scope', 'Cakupan')}
      contextOptions={[
        'All Outlets · KOJI SPACE',
        'KOJI SPACE Darmo',
        'KOJI SPACE Gubeng',
        'KOJI SPACE Tunjungan',
      ]}
      activeContext={outlet}
      onChangeContext={setOutlet}
      userName="Adhib Bagus"
      userRole="Tenant Owner"
      headerActions={
        <div className="hidden md:flex items-center gap-2">
          <Button variant="secondary" size="compact" leftIcon={<ShoppingBag className="w-3.5 h-3.5" />} onClick={() => onSwitchPortal('staff')}>
            {t('POS / KDS', 'POS / KDS')}
          </Button>
          <Button variant="secondary" size="compact" leftIcon={<FlaskConical className="w-3.5 h-3.5" />} onClick={() => onSwitchPortal('rnd')}>
            {t('R&D Studio', 'Studio R&D')}
          </Button>
          <Button variant="tertiary" size="compact" leftIcon={<Store className="w-3.5 h-3.5" />} onClick={() => onSwitchPortal('storefront')}>
            {t('Storefront', 'Storefront')}
          </Button>
        </div>
      }
    >
      {activeNav === 'builders' ? (
        <DynamicBuildersPanel />
      ) : activeNav === 'inbox_ai' ? (
        <UnifiedInboxAndAiPanel />
      ) : activeNav === 'menu' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[#17181B]">{t('Menu & Product Studio', 'Studio Menu & Produk')}</h1>
              <p className="text-sm text-[#64676D]">{t('F&B catalog, variants, modifiers, channel prices & versioned publish.', 'Katalog F&B, varian, modifier, harga kanal & publikasi berversi.')}</p>
            </div>
            <Button leftIcon={<Plus className="w-4 h-4" />}>{t('New Product', 'Produk Baru')}</Button>
          </div>
          <DataTable
            data={MENU_ITEMS}
            rowKey={(r) => r.sku}
            searchFilter={(r, q) => r.name.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q)}
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono text-xs text-[#64676D]">{r.sku}</span> },
              { key: 'name', header: t('Product', 'Produk'), sortable: true, sortValue: (r) => r.name, render: (r) => <span className="font-semibold">{r.name}</span> },
              { key: 'category', header: t('Category', 'Kategori'), render: (r) => <Badge>{r.category}</Badge> },
              { key: 'price', header: t('Price', 'Harga'), align: 'right', render: (r) => <span className="font-semibold">{r.price}</span> },
              { key: 'hpp', header: 'HPP', align: 'right', render: (r) => <span className="text-[#64676D]">{r.hpp}</span> },
              { key: 'status', header: 'Status', render: (r) => <Badge tone={r.status === 'Published' ? 'success' : 'info'} dot>{r.status}</Badge> },
            ]}
          />
        </div>
      ) : activeNav === 'inventory' || activeNav === 'procurement' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[#17181B]">{t('Inventory & Stock Ledger', 'Inventori & Buku Besar Stok')}</h1>
              <p className="text-sm text-[#64676D]">{t('Real-time ingredient balances, reorder thresholds & central warehouse transfers.', 'Saldo bahan real-time, batas pesan ulang & transfer gudang pusat.')}</p>
            </div>
            <Button leftIcon={<Plus className="w-4 h-4" />}>{t('Create Purchase Order', 'Buat Purchase Order')}</Button>
          </div>
          <DataTable
            data={INVENTORY_ITEMS}
            rowKey={(r) => r.sku}
            searchFilter={(r, q) => r.name.toLowerCase().includes(q)}
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono text-xs text-[#64676D]">{r.sku}</span> },
              { key: 'name', header: t('Ingredient', 'Bahan Baku'), render: (r) => <span className="font-semibold">{r.name}</span> },
              { key: 'outlet', header: t('Location', 'Lokasi'), render: (r) => r.outlet },
              { key: 'stock', header: t('On Hand', 'Stok Tersedia'), align: 'right', render: (r) => <span className="font-semibold">{r.stock}</span> },
              { key: 'min', header: t('Min Threshold', 'Batas Min'), align: 'right', render: (r) => <span className="text-[#64676D]">{r.min}</span> },
              {
                key: 'state',
                header: 'Status',
                render: (r) => (
                  <Badge tone={r.state === 'Healthy' ? 'success' : r.state === 'Low Stock' ? 'warning' : 'danger'} dot>
                    {r.state}
                  </Badge>
                ),
              },
            ]}
          />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#17181B]">
                {t('Good morning, Adhib', 'Selamat pagi, Adhib')}
              </h1>
              <p className="text-sm text-[#64676D] mt-0.5">
                {t("Here's your multi-outlet performance across", 'Ringkasan performa multi-outlet pada')}{' '}
                <strong className="text-[#17181B]">{outlet}</strong>
              </p>
            </div>
            <SegmentedTabs
              activeId={range}
              onChange={setRange}
              items={[
                { id: '7D', label: '7D' },
                { id: '30D', label: '30D' },
                { id: '90D', label: '90D' },
                { id: '1Y', label: '1Y' },
              ]}
            />
          </div>

          {/* KPI Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiTile label={t('Total Sales', 'Total Penjualan')} value="Rp 48.500.000" delta="+12.5%" hint={t('vs last period', 'vs periode lalu')} icon={<TrendingUp className="w-4 h-4" />} />
            <KpiTile label={t('Total Orders', 'Total Pesanan')} value="2,843" delta="+8.3%" hint={t('completed', 'selesai')} icon={<ShoppingBag className="w-4 h-4" />} />
            <KpiTile label={t('Active Customers', 'Pelanggan Aktif')} value="1,248" delta="+15.7%" hint={t('members', 'member')} icon={<Users className="w-4 h-4" />} />
            <KpiTile label={t('Profit Margin', 'Margin Laba')} value="72.4%" delta="+2.1%" hint={t('gross margin', 'margin kotor')} icon={<BarChart3 className="w-4 h-4" />} />
          </div>

          {/* Chart + Outlet Share */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-8 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#17181B]">{t('Sales Performance', 'Performa Penjualan')}</h2>
                  <p className="text-xs text-[#64676D]">{t('Daily net revenue in millions (IDR)', 'Pendapatan bersih harian dalam juta (IDR)')}</p>
                </div>
                <Badge tone="orange">{range}</Badge>
              </div>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={SALES_SERIES}>
                    <defs>
                      <linearGradient id="kojiOrangeFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#E85B19" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#E85B19" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EDF0F4" />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64676D' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64676D' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Area type="monotone" dataKey="current" stroke="#E85B19" strokeWidth={2.5} fillOpacity={1} fill="url(#kojiOrangeFill)" />
                    <Area type="monotone" dataKey="previous" stroke="#858992" strokeWidth={1.75} strokeDasharray="4 4" fillOpacity={0} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-4 flex flex-col justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#17181B]">{t('Outlet Performance', 'Performa Outlet')}</h2>
                <p className="text-xs text-[#64676D]">{t('Revenue contribution by branch', 'Kontribusi pendapatan per cabang')}</p>
              </div>
              <div className="space-y-4">
                {[
                  { name: 'KOJI SPACE Darmo', sales: 'Rp 18.500.000', share: 38, delta: '+14.2%' },
                  { name: 'KOJI SPACE Gubeng', sales: 'Rp 15.800.000', share: 33, delta: '+11.1%' },
                  { name: 'KOJI SPACE Tunjungan', sales: 'Rp 14.200.000', share: 29, delta: '+9.7%' },
                ].map((o) => (
                  <div key={o.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#17181B]">{o.name}</span>
                      <span className="font-semibold tabular-nums">{o.share}%</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#64676D] tabular-nums">
                      <span>{o.sales}</span>
                      <span className="text-[#16834A] font-semibold">{o.delta}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#FFF1E8] overflow-hidden">
                      <div className="h-full rounded-full bg-[#E85B19]" style={{ width: `${o.share}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-[#EDF0F4] grid grid-cols-2 gap-2">
                <Button variant="secondary" size="compact" onClick={() => setActiveNav('builders')}>
                  {t('Dynamic Builders', 'Dynamic Builders')}
                </Button>
                <Button variant="secondary" size="compact" onClick={() => onSwitchPortal('rnd')}>
                  {t('Open R&D Studio', 'Buka Studio R&D')}
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}
    </KojiAppShell>
  );
}
