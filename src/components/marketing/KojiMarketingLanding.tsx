import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  FlaskConical,
  Layers,
  MonitorSmartphone,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { KojiHorizontalWordmark, KojiLogoMark } from '../shared/KojiBrand';
import { Badge, Button, LanguageToggle } from '../ui';

export interface KojiMarketingLandingProps {
  onSignIn: () => void;
  onOpenPortal: (portal: 'superadmin' | 'backoffice' | 'staff' | 'rnd' | 'storefront') => void;
}

export function KojiMarketingLanding({ onSignIn, onOpenPortal }: KojiMarketingLandingProps) {
  const { t } = useI18n();
  const [activeExp, setActiveExp] = useState<'backoffice' | 'superadmin' | 'staff' | 'rnd' | 'storefront'>('backoffice');

  const experiences = [
    {
      id: 'superadmin' as const,
      title: t('Platform Superadmin', 'Platform Superadmin'),
      sub: t('Control plane for RAW DIGITAL TECH', 'Pusat kontrol RAW DIGITAL TECH'),
      icon: <ShieldCheck className="w-4 h-4" />,
      metricLabel: t('Active Tenants', 'Tenant Aktif'),
      metricVal: '120',
      note: t('Feature catalog, entitlement engine, billing & quotas', 'Katalog fitur, entitlement engine, billing & kuota'),
    },
    {
      id: 'backoffice' as const,
      title: t('Tenant Back Office', 'Back Office Tenant'),
      sub: t('Owner, HQ & Manager command center', 'Pusat komando Owner, HQ & Manager'),
      icon: <BarChart3 className="w-4 h-4" />,
      metricLabel: t('Consolidated Sales', 'Penjualan Terkonsolidasi'),
      metricVal: 'Rp 48.5M',
      note: t('35 operational modules, inventory, HR, payroll & finance', '35 modul operasional, stok, HR, payroll & keuangan'),
    },
    {
      id: 'staff' as const,
      title: t('Staff Experience', 'Pengalaman Staf'),
      sub: t('POS, KDS, shifts & GPS attendance', 'POS, KDS, shift & absensi GPS'),
      icon: <MonitorSmartphone className="w-4 h-4" />,
      metricLabel: t('Avg Prep Time', 'Rata-rata Siap'),
      metricVal: '04:15',
      note: t('Touch-first tablet & mobile execution without friction', 'Eksekusi tablet & mobile cepat tanpa hambatan'),
    },
    {
      id: 'rnd' as const,
      title: t('KOJI R&D Studio', 'Studio R&D KOJI'),
      sub: t('Product development & HPP simulator', 'Pengembangan produk & simulator HPP'),
      icon: <FlaskConical className="w-4 h-4" />,
      metricLabel: t('Active Formulas', 'Formula Aktif'),
      metricVal: '18',
      note: t('Trial batches, sensory scorecards & controlled release gate', 'Trial batch, uji sensori & rilis produksi terkontrol'),
    },
    {
      id: 'storefront' as const,
      title: t('Public Storefront', 'Storefront Publik'),
      sub: t('Tenant-branded web & QR ordering', 'Website & QR order bermerek tenant'),
      icon: <Store className="w-4 h-4" />,
      metricLabel: t('Flagship Demo', 'Demo Tenant'),
      metricVal: 'KOJI SPACE',
      note: t('Preserves tenant brand identity, domain & loyalty', 'Menjaga identitas merek, domain & loyalitas tenant'),
    },
  ];

  const currentExp = experiences.find((e) => e.id === activeExp) || experiences[1];

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#17181B]">
      {/* Floating Apple-Inspired Modern Glass Header */}
      <header className="sticky top-3 z-40 max-w-7xl mx-auto px-4 sm:px-6">
        <div className="koji-glass rounded-2xl px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <KojiHorizontalWordmark heightPx={26} />
            <nav className="hidden md:flex items-center gap-1 text-xs font-semibold text-[#64676D]">
              <a href="#ecosystem" className="px-3 py-1.5 rounded-lg hover:text-[#17181B] hover:bg-white/70 transition-colors">
                {t('Ecosystem', 'Ekosistem')}
              </a>
              <a href="#modules" className="px-3 py-1.5 rounded-lg hover:text-[#17181B] hover:bg-white/70 transition-colors">
                {t('35 Modules', '35 Modul')}
              </a>
              <a href="#pricing" className="px-3 py-1.5 rounded-lg hover:text-[#17181B] hover:bg-white/70 transition-colors">
                {t('Pricing', 'Harga')}
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <LanguageToggle />
            <Button variant="tertiary" size="compact" onClick={onSignIn}>
              {t('Sign In', 'Masuk')}
            </Button>
            <Button size="compact" onClick={() => onOpenPortal('backoffice')} rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
              {t('Launch Workspace', 'Buka Workspace')}
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-14 pb-20 px-4 sm:px-6 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-24 h-[460px] bg-[radial-gradient(ellipse_at_top,rgba(232,91,25,0.12),transparent_68%)]"
        />
        <div className="max-w-7xl mx-auto relative">
          <div className="max-w-3xl mx-auto text-center">
            <Badge tone="orange" dot className="mb-5 px-3.5 py-1">
              RAW DIGITAL TECH · F&amp;B &amp; HOSPITALITY OPERATING SYSTEM
            </Badge>
            <h1 className="text-4xl sm:text-6xl font-bold tracking-[-0.03em] leading-[1.08] text-[#17181B]">
              {t('Run Smarter.', 'Kelola Lebih Cerdas.')}{' '}
              <span className="text-[#E85B19]">{t('Grow Bigger.', 'Tumbuh Lebih Besar.')}</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[#64676D] leading-relaxed max-w-2xl mx-auto">
              {t(
                'One enterprise operating system connecting POS, KDS, Inventory, Procurement, Workforce, Finance, Customer Loyalty, Storefront, and KOJI R&D Studio.',
                'Satu sistem operasi bisnis terpadu yang menghubungkan POS, KDS, Inventori, Pengadaan, SDM, Keuangan, Loyalitas Pelanggan, Storefront, dan KOJI R&D Studio.'
              )}
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button size="touch" onClick={() => onOpenPortal('backoffice')} rightIcon={<ArrowRight className="w-4 h-4" />}>
                {t('Open Tenant Back Office', 'Buka Back Office Tenant')}
              </Button>
              <Button variant="secondary" size="touch" onClick={() => onOpenPortal('superadmin')}>
                {t('Platform Superadmin', 'Platform Superadmin')}
              </Button>
              <Button variant="glass" size="touch" onClick={() => onOpenPortal('storefront')}>
                {t('Preview KOJI SPACE Storefront', 'Lihat Storefront KOJI SPACE')}
              </Button>
            </div>
          </div>

          {/* Interactive Clean Orange + Modern Glass Workspace Preview */}
          <div className="mt-14 koji-surface p-3 sm:p-5 bg-[#F7F6F2]">
            <div className="koji-glass rounded-xl px-4 py-2.5 mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <KojiHorizontalWordmark heightPx={20} />
                <span className="text-xs font-semibold text-[#64676D] border-l border-[#E3E5E8] pl-3">
                  {currentExp.title}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="success" dot>
                  {t('All Systems Operational', 'Semua Sistem Normal')}
                </Badge>
                <Button size="compact" onClick={() => onOpenPortal(activeExp)}>
                  {t('Enter Experience', 'Masuk Experience')}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Experience Switcher Rail */}
              <div className="lg:col-span-4 flex flex-col gap-2">
                {experiences.map((exp) => {
                  const active = exp.id === activeExp;
                  return (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => setActiveExp(exp.id)}
                      className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                        active
                          ? 'bg-white border-[#E85B19] shadow-xs'
                          : 'bg-white/60 border-[#E3E5E8] hover:bg-white'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          active ? 'bg-[#FFF1E8] text-[#E85B19]' : 'bg-[#F0F1F3] text-[#64676D]'
                        }`}
                      >
                        {exp.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#17181B]">{exp.title}</div>
                        <div className="text-xs text-[#64676D] truncate">{exp.sub}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Live Preview Canvas */}
              <div className="lg:col-span-8 koji-surface p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <Badge tone="orange">{currentExp.title}</Badge>
                    <h3 className="text-xl font-semibold text-[#17181B] mt-2">{currentExp.sub}</h3>
                    <p className="text-sm text-[#64676D] mt-1">{currentExp.note}</p>
                  </div>
                  <div className="bg-[#FFF1E8] border border-[#FFDCC8] rounded-xl px-4 py-2.5 text-right">
                    <div className="text-[11px] font-semibold text-[#A9360C]">{currentExp.metricLabel}</div>
                    <div className="text-2xl font-bold text-[#CE480F] tabular-nums">{currentExp.metricVal}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { k: t('Gross Revenue', 'Pendapatan Kotor'), v: 'Rp 48.5M', d: '+12.5%' },
                    { k: t('Total Orders', 'Total Pesanan'), v: '2,843', d: '+8.3%' },
                    { k: t('Active Outlets', 'Outlet Aktif'), v: '12', d: '100%' },
                    { k: t('Profit Margin', 'Margin Laba'), v: '72.4%', d: '+2.1%' },
                  ].map((m) => (
                    <div key={m.k} className="rounded-xl border border-[#E3E5E8] bg-[#F5F6F8] p-3">
                      <div className="text-[11px] text-[#64676D] font-medium">{m.k}</div>
                      <div className="text-lg font-bold text-[#17181B] tabular-nums mt-0.5">{m.v}</div>
                      <div className="text-[11px] font-semibold text-[#16834A] tabular-nums">{m.d}</div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EDF0F4] text-xs text-[#64676D]">
                  <span>{t('Strict tenant isolation · Role-based access · Audit trail', 'Isolasi tenant ketat · Akses berbasis role · Jejak audit')}</span>
                  <button
                    type="button"
                    onClick={() => onOpenPortal(activeExp)}
                    className="font-semibold text-[#CE480F] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    {t('Open live workspace', 'Buka workspace langsung')} <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Ecosystem Pillars */}
      <section id="ecosystem" className="py-16 px-4 sm:px-6 bg-white border-y border-[#E3E5E8]">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-2xl mb-10">
            <Badge tone="orange">{t('Complete Architecture', 'Arsitektur Lengkap')}</Badge>
            <h2 className="text-3xl font-bold tracking-[-0.02em] mt-3">
              {t('One Platform. Every Operation. Complete Business Control.', 'Satu Platform. Setiap Operasional. Kendali Bisnis Penuh.')}
            </h2>
          </div>

          <div id="modules" className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                icon: <TrendingUp className="w-5 h-5" />,
                title: t('POS, Self-Ordering & KDS', 'POS, Self-Ordering & KDS'),
                desc: t('Fast touch checkout, QR table ordering, split bills, station-routed kitchen display, and cashier shift closing.', 'Kasir sentuh cepat, QR meja, split bill, layar dapur per stasiun, dan tutup shift kasir.'),
              },
              {
                icon: <Layers className="w-5 h-5" />,
                title: t('Inventory, Warehouse & Procurement', 'Inventori, Gudang & Pengadaan'),
                desc: t('Real-time stock ledger, daily opname, central kitchen batches, supplier POs, and recipe HPP costing.', 'Buku besar stok real-time, opname harian, batch dapur pusat, PO pemasok, dan HPP resep.'),
              },
              {
                icon: <FlaskConical className="w-5 h-5" />,
                title: t('KOJI R&D Product Studio', 'KOJI R&D Product Studio'),
                desc: t('Dedicated culinary lab for formula versioning, trial batches, sensory scorecards, and controlled production release.', 'Lab kuliner khusus untuk versi formula, trial batch, uji sensori, dan rilis produksi terkontrol.'),
              },
              {
                icon: <Users className="w-5 h-5" />,
                title: t('Workforce, Dynamic Shifts & Payroll', 'SDM, Shift Dinamis & Payroll'),
                desc: t('1–4+ shift builder, GPS attendance, photo outlet reports, SP1–3 discipline, and automated payroll runs.', 'Builder 1–4+ shift, absensi GPS, laporan foto outlet, disiplin SP1–3, dan proses payroll.'),
              },
              {
                icon: <Sparkles className="w-5 h-5" />,
                title: t('Dynamic Navigation, Forms & AI', 'Navigasi Dinamis, Form & AI'),
                desc: t('Tenant-configurable navigation & form schemas guarded by entitlements, plus KOJI AI forecasting.', 'Navigasi & skema form yang dapat diatur tenant dengan penjagaan entitlement, serta prediksi AI KOJI.'),
              },
              {
                icon: <ShieldCheck className="w-5 h-5" />,
                title: t('Enterprise Governance & Multi-Brand', 'Tata Kelola Enterprise & Multi-Brand'),
                desc: t('Multi-outlet HQ, franchise royalties, investor portal, financial ledgers, and platform-level Superadmin.', 'HQ multi-outlet, royalti waralaba, portal investor, buku besar keuangan, dan Superadmin.'),
              },
            ].map((item) => (
              <div key={item.title} className="koji-surface p-6 flex flex-col gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FFF1E8] text-[#E85B19] flex items-center justify-center">
                  {item.icon}
                </div>
                <h3 className="text-base font-semibold text-[#17181B]">{item.title}</h3>
                <p className="text-sm text-[#64676D] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-16 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <Badge tone="orange">{t('Modular Licensing', 'Lisensi Modular')}</Badge>
            <h2 className="text-3xl font-bold tracking-[-0.02em] mt-3">
              {t('Built to Scale From 1 Outlet to Global Groups', 'Dirancang Tumbuh dari 1 Outlet ke Grup Global')}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                name: 'Starter',
                desc: t('For independent cafes & single-outlet kitchens', 'Untuk kafe independen & dapur satu outlet'),
                featured: false,
                features: ['POS & Cashier Closing', 'Menu & Modifiers', 'Daily Stock Opname', 'Basic Sales Reports'],
              },
              {
                name: 'Professional',
                desc: t('For growing multi-outlet F&B brands', 'Untuk brand F&B multi-outlet yang berkembang'),
                featured: true,
                features: ['Everything in Starter', 'KDS & QR Self-Ordering', 'Procurement & Recipe Costing', 'Workforce Shifts & Payroll', 'CRM & Loyalty Wallet'],
              },
              {
                name: 'Enterprise',
                desc: t('For multi-brand groups, franchises & R&D labs', 'Untuk grup multi-brand, waralaba & lab R&D'),
                featured: false,
                features: ['Everything in Professional', 'KOJI R&D Product Studio', 'HQ & Franchise Governance', 'Dynamic Nav & Form Builders', 'API, Webhooks & Dedicated SLA'],
              },
            ].map((plan) => (
              <div
                key={plan.name}
                className={`rounded-2xl p-6 flex flex-col justify-between gap-6 ${
                  plan.featured
                    ? 'bg-white border-2 border-[#E85B19] shadow-[0_12px_32px_rgba(232,91,25,0.12)]'
                    : 'koji-surface'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-[#17181B]">{plan.name}</h3>
                    {plan.featured && <Badge tone="orange">{t('Most Popular', 'Terpopuler')}</Badge>}
                  </div>
                  <p className="text-sm text-[#64676D] mt-1.5">{plan.desc}</p>
                  <ul className="mt-5 space-y-2.5 text-sm text-[#17181B]">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2.5">
                        <Check className="w-4 h-4 text-[#16834A] shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Button
                  variant={plan.featured ? 'primary' : 'secondary'}
                  className="w-full"
                  onClick={() => onOpenPortal('backoffice')}
                >
                  {t('Explore Workspace', 'Jelajahi Workspace')}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Corporate Footer */}
      <footer className="bg-[#181B1D] text-[#B8BFBC] py-12 px-4 sm:px-6 border-t border-[#25292B]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <KojiHorizontalWordmark dark heightPx={24} />
            <p className="text-xs text-[#858D90]">
              ONE PLATFORM. EVERY OPERATION. COMPLETE BUSINESS CONTROL.
            </p>
          </div>
          <div className="text-xs text-[#858D90] sm:text-right space-y-1">
            <div className="font-semibold text-white">RAW DIGITAL TECH</div>
            <div>Blk. K Jl. Griyashanta No.360, Mojolangu, Kec. Lowokwaru, Malang kota, Jawa Timur 65142</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
