import React from 'react';
import {
  ArrowRight,
  BarChart3,
  Calendar,
  ChefHat,
  Globe,
  Layers,
  Lock,
  MessageSquare,
  Music,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tv,
  Users,
} from 'lucide-react';

interface KojiSaasLandingProps {
  onOpenSignup: () => void;
  onOpenBackoffice: () => void;
  onOpenFlagship3d: () => void;
  onOpenMemberPortal: () => void;
}

const MODULES = [
  {
    icon: Store,
    title: 'Multi-Tenant Back Office',
    desc: 'Workspace independen per bisnis & cabang dengan kontrol akses RBAC, permission matrix, dan isolasi data ketat.',
  },
  {
    icon: ChefHat,
    title: 'POS, KDS & Recipe BOM',
    desc: 'Kasir cepat, split tender, tiket dapur real-time, konversi satuan bahan, kalkulasi HPP/COGS, dan pengurangan stok otomatis.',
  },
  {
    icon: ShoppingBag,
    title: 'Native Commerce Engine',
    desc: 'Katalog produk, varian, SKU, diskon, keranjang, checkout, order lifecycle, refund, dan analitik tanpa ketergantungan Shopify.',
  },
  {
    icon: Globe,
    title: 'Standard Website Builder',
    desc: '9 template siap pakai untuk kafe, restoran, bakery, cloud kitchen, & hotel — draft, preview responsif, publish, dan rollback.',
  },
  {
    icon: BarChart3,
    title: 'Double-Entry Finance & ERP',
    desc: 'Chart of accounts, jurnal berimbang, buku besar, P&L, trial balance, inventory ledger, procurement, HR, dan CRM.',
  },
  {
    icon: MessageSquare,
    title: 'Unified Inbox & KOJI AI',
    desc: 'Website chat, order chat, integrasi channel resmi (WhatsApp/IG/Email/Messenger saat kredensial siap), knowledge base & automasi.',
  },
  {
    icon: ShieldCheck,
    title: 'RAW DIGITAL TECH Super Admin',
    desc: 'Provisioning tenant, lifecycle aktivasi, paket langganan, invoice, audit trail, support access berizin, dan monitoring kesehatan.',
  },
  {
    icon: Calendar,
    title: 'Content Calendar & Campaign',
    desc: 'Jadwal konten Instagram Feed/Reels/Story, TikTok, WhatsApp Broadcast, dan campaign promo outlet dalam satu kalender visual.',
  },
  {
    icon: Tv,
    title: 'Smart TV Digital Signage',
    desc: 'Layar TV outlet 16:9 fullscreen (/tv/:slug) untuk menu board, antrean order live dari KDS, QR order, dan promo berjalan.',
  },
  {
    icon: Music,
    title: 'RAW SONIC In-Store Audio',
    desc: 'Pemutar musik bawaan Back Office tanpa langganan aplikasi musik eksternal — soundscape kafe bebas royalti & URL stream MP3/radio.',
  },
  {
    icon: Lock,
    title: 'Security, HR Payroll & MFA',
    desc: 'Manajemen staf fleksibel per cabang, absensi otomatis ke payroll, TOTP MFA anti-replay, dan isolasi data multi-tenant.',
  },
];

const PLANS = [
  {
    name: 'Starter',
    price: 'Rp 299.000',
    period: '/ bulan',
    desc: 'Untuk 1 outlet kafe, bakery, atau cloud kitchen.',
    items: ['1 cabang', '8 staf', '100 produk', 'Website Builder standar', 'POS & KDS dasar'],
    highlight: false,
  },
  {
    name: 'Growth',
    price: 'Rp 799.000',
    period: '/ bulan',
    desc: 'Untuk brand F&B berkembang dengan banyak cabang.',
    items: ['Multi-cabang', 'Native Commerce lengkap', 'Recipe BOM & Stock Ledger', 'Finance & Double-Entry Jurnal', 'CRM, Loyalty & Inbox'],
    highlight: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: 'sesuai kebutuhan',
    desc: 'Untuk jaringan restoran, franchise, & hospitality.',
    items: ['Cabang & staf tak terbatas', 'Custom domain & white-label', 'API access & webhooks', 'SLA & dedicated support', 'Opsi storefront flagship'],
    highlight: false,
  },
];

export function KojiSaasLanding({
  onOpenSignup,
  onOpenBackoffice,
  onOpenFlagship3d,
  onOpenMemberPortal,
}: KojiSaasLandingProps) {
  return (
    <div className="koji-saas-root min-h-screen w-full text-[#1B281D] antialiased">
      {/* Liquid Glass Chrome Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/70 bg-white/55 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#596B42] to-[#1A3A24] text-white shadow-sm">
              <Layers className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold tracking-tight text-[#1A3A24]">KOJI SaaS</span>
                <span className="rounded-full border border-white bg-white/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#34432D]">
                  Platform
                </span>
              </div>
              <p className="text-[11px] font-medium text-[#596B42]">by RAW DIGITAL TECH</p>
            </div>
          </div>

          <nav className="hidden items-center gap-6 text-xs font-semibold text-[#2E3F30] md:flex">
            <a href="#modules" className="transition hover:text-[#1A3A24]">
              Modul
            </a>
            <a href="#tenants" className="transition hover:text-[#1A3A24]">
              Flagship Tenant
            </a>
            <a href="#pricing" className="transition hover:text-[#1A3A24]">
              Paket
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenBackoffice}
              className="koji-saas-btn-secondary px-4 py-2 text-xs"
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={onOpenSignup}
              className="koji-saas-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
            >
              <span>Daftar Gratis</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        <section className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="koji-glass-pill inline-flex items-center gap-2 px-3.5 py-1.5 text-[11px] font-bold text-[#1A3A24]">
              <Sparkles className="h-3.5 w-3.5 text-[#596B42]" />
              <span>F&amp;B &amp; Hospitality Multi-Tenant Operating System</span>
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-[#16281B] sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Satu platform SaaS untuk mengelola seluruh bisnis F&amp;B Anda.
            </h1>

            <p className="max-w-2xl text-[15px] leading-relaxed text-[#2E3F30] sm:text-base">
              <strong className="text-[#16281B]">RAW DIGITAL TECH</strong> membangun <strong className="text-[#16281B]">KOJI</strong> sebagai sistem operasi bisnis multi-tenant:
              Super Admin, Back Office Liquid Glass, POS, KDS, Inventory &amp; Recipe BOM, Native Commerce, Website Builder,
              Finance double-entry, HR Payroll, Content Calendar, Smart TV Display, dan <strong className="text-[#16281B]">RAW SONIC</strong> In-Store Music.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenSignup}
                className="koji-saas-btn-primary inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold"
              >
                <span>Daftar Bisnis Sekarang (Trial 14 Hari)</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenBackoffice}
                className="koji-saas-btn-secondary inline-flex items-center gap-2 px-5 py-3.5 text-sm font-semibold"
              >
                <span>Masuk Back Office</span>
              </button>
              <a
                href="/t/koji-space"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenFlagship3d();
                }}
                className="koji-glass-pill inline-flex items-center gap-2 px-4 py-3 text-xs font-bold text-[#1A3A24] transition hover:bg-white"
              >
                <Store className="h-4 w-4 text-[#596B42]" />
                <span>Demo: KOJI SPACE 3D</span>
              </a>
            </div>

            <div className="grid max-w-xl grid-cols-3 gap-3 pt-2">
              <div className="koji-saas-card p-3.5">
                <p className="text-base sm:text-lg font-extrabold text-[#16281B]">Multi-Tenant</p>
                <p className="text-[11px] font-medium text-[#5A6A5C] mt-0.5">Isolasi bisnis &amp; cabang</p>
              </div>
              <div className="koji-saas-card p-3.5">
                <p className="text-base sm:text-lg font-extrabold text-[#16281B]">9 Template</p>
                <p className="text-[11px] font-medium text-[#5A6A5C] mt-0.5">Website Builder &amp; TV</p>
              </div>
              <div className="koji-saas-card p-3.5">
                <p className="text-base sm:text-lg font-extrabold text-[#16281B]">All-in-One</p>
                <p className="text-[11px] font-medium text-[#5A6A5C] mt-0.5">POS, GL &amp; RAW SONIC</p>
              </div>
            </div>
          </div>

          {/* Hierarchy Architecture Card */}
          <div className="lg:col-span-5">
            <div className="koji-saas-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#596B42]">
                  Arsitektur Platform
                </span>
                <span className="rounded-full bg-[#596B42]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#34432D]">
                  Live
                </span>
              </div>

              <div className="space-y-3">
                <div className="rounded-2xl border border-[#34432D]/20 bg-[#26382B] p-4 text-white">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-[#A6B392]">Platform Owner</p>
                  <p className="mt-0.5 text-base font-extrabold">RAW DIGITAL TECH</p>
                  <p className="mt-1 text-xs text-white/75">
                    Mengelola tenant, paket langganan, billing, audit keamanan &amp; kontrol platform.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#A6B392]/60 bg-[#F3F5F0]/90 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-[#596B42]">SaaS Product</p>
                  <p className="mt-0.5 text-base font-extrabold text-[#26382B]">KOJI SaaS Operating System</p>
                  <p className="mt-1 text-xs text-[#252A25]/75">
                    Back Office, POS, KDS, Commerce, ERP, Inbox, AI &amp; Website Builder.
                  </p>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={onOpenFlagship3d}
                    className="rounded-2xl border border-[#DCE0DC] bg-white p-3.5 text-left transition hover:border-[#596B42]"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#596B42]">Flagship Tenant</p>
                    <p className="mt-0.5 text-sm font-extrabold text-[#26382B]">KOJI SPACE</p>
                    <p className="mt-0.5 text-[11px] text-[#252A25]/70">Website 3D khusus →</p>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenBackoffice}
                    className="rounded-2xl border border-[#DCE0DC] bg-white p-3.5 text-left transition hover:border-[#596B42]"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#596B42]">Standard Tenants</p>
                    <p className="mt-0.5 text-sm font-extrabold text-[#26382B]">Resto, Cafe, Hotel</p>
                    <p className="mt-0.5 text-[11px] text-[#252A25]/70">URL /t/:slug →</p>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Modules Grid */}
        <section id="modules" className="mt-20 space-y-6">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-[#596B42]">Ekosistem Terpadu</p>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#26382B] sm:text-3xl">
              Semua modul bisnis saling terhubung dalam satu database tenant-scoped.
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {MODULES.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="koji-saas-card p-5 transition hover:-translate-y-0.5"
              >
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#596B42]/15 text-[#1A3A24]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-[#16281B]">{title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#2E3F30]">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Flagship Tenant Separation Callout */}
        <section
          id="tenants"
          className="mt-20 rounded-3xl border border-[#A6B392]/60 bg-gradient-to-br from-[#26382B] via-[#34432D] to-[#596B42] p-8 text-white shadow-lg sm:p-10"
        >
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-[#F3F5F0]">
                <Users className="h-3.5 w-3.5" />
                <span>Tenant #1 Showcase</span>
              </div>
              <h2 className="text-2xl font-extrabold sm:text-3xl">
                KOJI SPACE tetap berjalan sebagai tenant flagship independen.
              </h2>
              <p className="text-sm leading-relaxed text-white/80">
                Pengalaman website 3D interaktif KOJI SPACE tidak dihapus — dipisahkan secara rapi di route{' '}
                <code className="rounded bg-black/25 px-1.5 py-0.5 text-xs">/t/koji-space</code> sementara tenant lain
                mendapatkan Website Builder cepat tanpa 3D di <code className="rounded bg-black/25 px-1.5 py-0.5 text-xs">/t/:slug</code>.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onOpenFlagship3d}
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-[#26382B] transition hover:bg-[#F3F5F0]"
              >
                <span>Buka KOJI SPACE 3D</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onOpenMemberPortal}
                className="inline-flex items-center gap-2 rounded-2xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                <span>Portal Member KOJI SPACE</span>
              </button>
            </div>
          </div>
        </section>

        {/* Pricing Plans */}
        <section id="pricing" className="mt-20 space-y-6">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-[#596B42]">Paket Langganan</p>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#26382B] sm:text-3xl">
              Skema transparan untuk setiap skala bisnis F&amp;B.
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`koji-saas-card flex flex-col justify-between p-6 ${
                  plan.highlight ? 'ring-2 ring-[#1A3A24]/30' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-[#26382B]">{plan.name}</h3>
                    {plan.highlight && (
                      <span className="rounded-full bg-[#34432D] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                        Populer
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-[#26382B]">{plan.price}</span>
                    <span className="text-xs font-medium text-[#596B42]">{plan.period}</span>
                  </div>
                  <p className="mt-2 text-xs text-[#252A25]/75">{plan.desc}</p>
                  <ul className="mt-4 space-y-2 text-xs font-medium text-[#34432D]">
                    {plan.items.map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#596B42]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={onOpenSignup}
                  className={`mt-6 w-full px-4 py-2.5 text-xs font-bold ${
                    plan.highlight ? 'koji-saas-btn-primary' : 'koji-saas-btn-secondary'
                  }`}
                >
                  Daftar Trial 14 Hari
                </button>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DCE0DC] bg-white/60 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-[#596B42] sm:flex-row sm:px-6 lg:px-8">
          <span>
            © {new Date().getFullYear()} <strong>RAW DIGITAL TECH</strong> — KOJI SaaS Platform.
          </span>
          <span>
            KOJI SPACE adalah tenant flagship independen (<a href="/t/koji-space" className="underline hover:text-[#26382B]">/t/koji-space</a>).
          </span>
        </div>
      </footer>
    </div>
  );
}
