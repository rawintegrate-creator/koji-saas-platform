import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Layers, PlusCircle, Sliders } from 'lucide-react';
import { OPTIONAL_ADDONS, PACKAGING_TRACKS } from './marketingData';

export interface ScopeEstimatorSummary {
  industry: string;
  outlets: number;
  brands: number;
  complexity: string;
  recommendedTrack: 'STARTER' | 'GROWTH' | 'SCALE' | 'ENTERPRISE';
  recommendedModules: string[];
  additionalCapabilities: string[];
  implementationScope: string;
}

interface PricingEstimatorSectionProps {
  preselectedModules: string[];
  onApplyScopeToDemo: (summary: ScopeEstimatorSummary) => void;
}

const INDUSTRIES = [
  'Coffee Shop & Specialty Cafe',
  'Restaurant & Casual Dining',
  'Bakery & Pastry',
  'Cloud Kitchen',
  'Catering & Food Production',
  'Central Kitchen & Commissary',
  'Multi-Outlet Hospitality Group',
  'Franchise Network',
  'Enterprise Hospitality',
];

const CORE_MODULE_OPTIONS = [
  'POS & Cashier',
  'Self Ordering (QR / Kiosk)',
  'Kitchen Display System (KDS)',
  'Table Management',
  'Tenant E-Commerce Storefront',
  'Delivery & Dispatch',
  'CRM & Loyalty',
  'Digital Screens',
];

export function PricingEstimatorSection({
  preselectedModules,
  onApplyScopeToDemo,
}: PricingEstimatorSectionProps) {
  const [industry, setIndustry] = useState(INDUSTRIES[0]);
  const [outlets, setOutlets] = useState(3);
  const [brands, setBrands] = useState(1);
  const [complexity, setComplexity] = useState<'lean' | 'standard' | 'multi_division' | 'enterprise'>('standard');
  const [selectedCore, setSelectedCore] = useState<string[]>([
    'POS & Cashier',
    'Kitchen Display System (KDS)',
    'CRM & Loyalty',
  ]);
  const [workforceNeed, setWorkforceNeed] = useState<'basic' | 'shifts_gps' | 'full_payroll'>('shifts_gps');
  const [inventoryNeed, setInventoryNeed] = useState<'basic_opname' | 'procurement_costing' | 'central_kitchen'>('procurement_costing');
  const [financeNeed, setFinanceNeed] = useState<'closing_only' | 'multi_outlet_pnl' | 'full_gl_investor'>('multi_outlet_pnl');
  const [rndNeed, setRndNeed] = useState<'none' | 'studio'>('none');
  const [enterpriseNeed, setEnterpriseNeed] = useState<'standard' | 'franchise_api'>('standard');

  const toggleCore = (mod: string) => {
    setSelectedCore((prev) => (prev.includes(mod) ? prev.filter((x) => x !== mod) : [...prev, mod]));
  };

  const summary: ScopeEstimatorSummary = useMemo(() => {
    const mergedCore = Array.from(new Set([...selectedCore, ...preselectedModules]));
    const additional: string[] = [];

    if (workforceNeed === 'shifts_gps') mergedCore.push('Dynamic Shift Builder & GPS Attendance');
    if (workforceNeed === 'full_payroll') {
      mergedCore.push('Dynamic Shift Builder & GPS Attendance', 'Payroll & Compensation', 'Outlet Photo Reports');
    }

    if (inventoryNeed === 'basic_opname') mergedCore.push('Inventory & Daily Stock Opname');
    if (inventoryNeed === 'procurement_costing') {
      mergedCore.push('Inventory Management', 'Procurement', 'Recipe & Costing');
    }
    if (inventoryNeed === 'central_kitchen') {
      mergedCore.push('Inventory Management', 'Procurement', 'Recipe & Costing');
      additional.push('Warehouse & Central Kitchen');
    }

    if (financeNeed === 'multi_outlet_pnl') mergedCore.push('Finance & Cash Reconciliation');
    if (financeNeed === 'full_gl_investor') {
      mergedCore.push('Finance & General Ledger');
      additional.push('Investor Portal');
    }

    if (rndNeed === 'studio') additional.push('KOJI R&D — Product Development Studio');
    if (enterpriseNeed === 'franchise_api') {
      additional.push('Franchise Management', 'Enterprise API & Signed Webhooks', 'Custom Entitlements');
    }

    let recommendedTrack: ScopeEstimatorSummary['recommendedTrack'] = 'STARTER';
    if (
      brands > 1 ||
      outlets >= 15 ||
      complexity === 'enterprise' ||
      enterpriseNeed === 'franchise_api' ||
      industry === 'Franchise Network' ||
      industry === 'Enterprise Hospitality'
    ) {
      recommendedTrack = 'ENTERPRISE';
    } else if (
      outlets >= 6 ||
      complexity === 'multi_division' ||
      workforceNeed === 'full_payroll' ||
      inventoryNeed === 'central_kitchen' ||
      financeNeed === 'full_gl_investor' ||
      rndNeed === 'studio'
    ) {
      recommendedTrack = 'SCALE';
    } else if (
      outlets >= 2 ||
      complexity === 'standard' ||
      workforceNeed === 'shifts_gps' ||
      inventoryNeed === 'procurement_costing'
    ) {
      recommendedTrack = 'GROWTH';
    }

    const implementationScope =
      recommendedTrack === 'STARTER'
        ? 'Focused Single-Outlet Onboarding (Core POS, Menu & Opname)'
        : recommendedTrack === 'GROWTH'
          ? 'Structured Multi-Outlet Rollout (HQ Governance, Inventory & Shifts)'
          : recommendedTrack === 'SCALE'
            ? 'Multi-Division Operational Program (Finance, Workforce & Commissary/R&D)'
            : 'Enterprise Architecture & Governance Program (Custom Entitlements & Integrations)';

    return {
      industry,
      outlets,
      brands,
      complexity:
        complexity === 'lean'
          ? 'Single-Shift Lean Operations'
          : complexity === 'standard'
            ? 'Multi-Shift Standard Operations'
            : complexity === 'multi_division'
              ? 'Multi-Division & Commissary'
              : 'Franchise / Multi-Brand Enterprise',
      recommendedTrack,
      recommendedModules: Array.from(new Set(['Menu Management', 'Order Management', ...mergedCore])),
      additionalCapabilities: Array.from(new Set(additional)),
      implementationScope,
    };
  }, [
    industry,
    outlets,
    brands,
    complexity,
    selectedCore,
    preselectedModules,
    workforceNeed,
    inventoryNeed,
    financeNeed,
    rndNeed,
    enterpriseNeed,
  ]);

  return (
    <section id="pricing" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-16">
        {/* Header */}
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
            Modular Packaging &amp; Commercial Architecture
          </p>
          <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
            Start with what your business needs. Expand as your business grows.
          </h2>
          <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] mt-3 leading-relaxed">
            Small operators are never forced into enterprise suites, and enterprise groups are never
            boxed into rigid templates. Select essential modules first, scale per outlet count, and
            activate optional capabilities whenever your operations evolve.
          </p>
        </div>

        {/* 4 Packaging Tracks (Zero Invented Prices) */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {PACKAGING_TRACKS.map((track) => (
            <div
              key={track.id}
              className={`rounded-3xl p-6 flex flex-col justify-between transition-all ${
                track.highlighted
                  ? 'bg-[var(--km-surface)] border-2 border-[#E85B19] shadow-xl'
                  : 'km-surface'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="km-display text-xl font-extrabold text-[var(--km-ink)]">
                    {track.name}
                  </span>
                  {track.highlighted && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-[10px] font-bold uppercase tracking-wider">
                      Multi-Outlet Ready
                    </span>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-[var(--km-ink-secondary)] leading-relaxed">
                  {track.tagline}
                </p>

                <div className="rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3.5">
                  <p className="text-xs font-bold text-[var(--km-ink)]">
                    Tailored by Modules &amp; Outlets — Request Pricing
                  </p>
                  <p className="text-[11px] text-[var(--km-ink-muted)] mt-1">
                    {track.outletGuidance}
                  </p>
                </div>

                <p className="text-xs text-[var(--km-ink-muted)]">
                  <strong className="text-[var(--km-ink)]">Ideal for:</strong> {track.idealFor}
                </p>

                <ul className="space-y-2 pt-2 border-t border-[var(--km-border)]">
                  {track.includedCapabilities.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs text-[var(--km-ink-secondary)]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--km-brand)] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--km-ink-muted)]">
                    Optional Add-ons
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {track.optionalAddOns.map((addon) => (
                      <span
                        key={addon}
                        className="px-2 py-0.5 rounded-md bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-[10px] font-medium text-[var(--km-ink-secondary)]"
                      >
                        + {addon}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onApplyScopeToDemo({
                    ...summary,
                    recommendedTrack: track.id,
                    recommendedModules: track.includedCapabilities,
                    additionalCapabilities: track.optionalAddOns,
                  })
                }
                className={`mt-6 w-full h-11 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  track.highlighted ? 'km-btn-primary' : 'km-btn-secondary'
                }`}
              >
                <span>Request {track.name} Proposal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Optional Add-ons Strip */}
        <div className="rounded-3xl km-surface p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--km-brand)]">
                Optional Capabilities &amp; Modular Add-Ons
              </p>
              <h3 className="km-display text-xl font-bold text-[var(--km-ink)] mt-1">
                Activate specialized studios only when your operation requires them.
              </h3>
            </div>
            <span className="text-xs text-[var(--km-ink-muted)]">
              Provisioned via KOJI Feature Entitlement Engine
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {OPTIONAL_ADDONS.map((addon) => (
              <div
                key={addon.key}
                className="p-4 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--km-ink)]">
                    <PlusCircle className="w-4 h-4 text-[var(--km-brand)] shrink-0" />
                    <span>{addon.name}</span>
                  </div>
                  <p className="text-xs text-[var(--km-ink-secondary)] mt-1.5 leading-relaxed">
                    {addon.summary}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 10-Input Interactive Scope Estimator */}
        <div id="scope-estimator" className="scroll-mt-28 rounded-3xl km-surface p-6 sm:p-8 lg:p-10 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[var(--km-border)]">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-xs font-semibold mb-2">
                <Sliders className="w-3.5 h-3.5" />
                <span>Interactive Scope Estimator · 10 Operational Parameters</span>
              </div>
              <h3 className="km-display text-2xl sm:text-3xl font-extrabold text-[var(--km-ink)]">
                Configure your exact KOJI operational footprint.
              </h3>
              <p className="text-sm text-[var(--km-ink-secondary)] mt-1.5">
                Answer ten operational questions below to generate a personalized configuration
                summary and send it directly to our consultation form — with zero fabricated price
                guesses.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: 10 Configuration Controls */}
            <div className="lg:col-span-7 space-y-6">
              {/* 1. Industry */}
              <div className="space-y-2">
                <label htmlFor="est-industry" className="block text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">
                  1. Business Industry
                </label>
                <select
                  id="est-industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-sm text-[var(--km-ink)]"
                >
                  {INDUSTRIES.map((ind) => (
                    <option key={ind} value={ind}>{ind}</option>
                  ))}
                </select>
              </div>

              {/* 2 & 3. Outlets & Brands */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="est-outlets" className="text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">
                      2. Number of Outlets
                    </label>
                    <span className="km-tabular px-2.5 py-0.5 rounded-lg bg-[#E85B19] text-white text-xs font-bold">
                      {outlets}{outlets >= 50 ? '+' : ''}
                    </span>
                  </div>
                  <input
                    id="est-outlets"
                    type="range"
                    min={1}
                    max={50}
                    value={outlets}
                    onChange={(e) => setOutlets(Number(e.target.value))}
                    className="w-full accent-[#E85B19]"
                  />
                  <div className="flex justify-between text-[10px] text-[var(--km-ink-muted)]">
                    <span>1 Outlet</span>
                    <span>10 Outlets</span>
                    <span>50+ Outlets</span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="est-brands" className="text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">
                      3. Number of Brands
                    </label>
                    <span className="km-tabular px-2.5 py-0.5 rounded-lg bg-[var(--km-surface)] border border-[var(--km-border)] text-xs font-bold text-[var(--km-ink)]">
                      {brands} {brands === 1 ? 'Brand' : 'Brands'}
                    </span>
                  </div>
                  <input
                    id="est-brands"
                    type="range"
                    min={1}
                    max={15}
                    value={brands}
                    onChange={(e) => setBrands(Number(e.target.value))}
                    className="w-full accent-[#E85B19]"
                  />
                  <div className="flex justify-between text-[10px] text-[var(--km-ink-muted)]">
                    <span>Single Brand</span>
                    <span>5 Brands</span>
                    <span>15+ Brands</span>
                  </div>
                </div>
              </div>

              {/* 4. Operational Complexity */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">
                  4. Operational Complexity
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'lean', label: 'Lean Single-Shift' },
                      { id: 'standard', label: 'Multi-Shift' },
                      { id: 'multi_division', label: 'Multi-Division' },
                      { id: 'enterprise', label: 'Franchise / Regional' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setComplexity(opt.id)}
                      className={`px-3 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                        complexity === opt.id
                          ? 'bg-[var(--km-brand-soft)] border-[var(--km-brand)] text-[var(--km-brand)]'
                          : 'bg-[var(--km-surface-subtle)] border-[var(--km-border)] text-[var(--km-ink-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Required Modules */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">
                  5. Required Front-of-House &amp; Growth Modules
                </p>
                <div className="flex flex-wrap gap-2">
                  {CORE_MODULE_OPTIONS.map((mod) => {
                    const checked = selectedCore.includes(mod);
                    return (
                      <button
                        key={mod}
                        type="button"
                        onClick={() => toggleCore(mod)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#E85B19] border-[#E85B19] text-white'
                            : 'bg-[var(--km-surface-subtle)] border-[var(--km-border)] text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)]'
                        }`}
                      >
                        {checked ? '✓ ' : '+ '}
                        {mod}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 6, 7, 8: Workforce, Inventory, Finance */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="est-workforce" className="block text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">
                    6. Workforce
                  </label>
                  <select
                    id="est-workforce"
                    value={workforceNeed}
                    onChange={(e) => setWorkforceNeed(e.target.value as typeof workforceNeed)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-xs text-[var(--km-ink)]"
                  >
                    <option value="basic">Basic Staff Roles</option>
                    <option value="shifts_gps">Dynamic Shifts &amp; GPS Attendance</option>
                    <option value="full_payroll">Full Payroll, Photo Reports &amp; SP</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="est-inventory" className="block text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">
                    7. Inventory &amp; Supply
                  </label>
                  <select
                    id="est-inventory"
                    value={inventoryNeed}
                    onChange={(e) => setInventoryNeed(e.target.value as typeof inventoryNeed)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-xs text-[var(--km-ink)]"
                  >
                    <option value="basic_opname">Daily Stock Opname</option>
                    <option value="procurement_costing">Procurement &amp; Recipe Costing</option>
                    <option value="central_kitchen">Central Kitchen &amp; Warehouse</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="est-finance" className="block text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">
                    8. Finance
                  </label>
                  <select
                    id="est-finance"
                    value={financeNeed}
                    onChange={(e) => setFinanceNeed(e.target.value as typeof financeNeed)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-xs text-[var(--km-ink)]"
                  >
                    <option value="closing_only">Cashier Closing Summary</option>
                    <option value="multi_outlet_pnl">Multi-Outlet P&amp;L &amp; Reconciliation</option>
                    <option value="full_gl_investor">Full General Ledger &amp; Investor Portal</option>
                  </select>
                </div>
              </div>

              {/* 9 & 10: R&D and Enterprise Requirements */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="est-rnd" className="block text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">
                    9. Product R&amp;D Requirements
                  </label>
                  <select
                    id="est-rnd"
                    value={rndNeed}
                    onChange={(e) => setRndNeed(e.target.value as typeof rndNeed)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-xs text-[var(--km-ink)]"
                  >
                    <option value="none">Standard Recipe &amp; Costing Only</option>
                    <option value="studio">Add KOJI R&amp;D — Product Development Studio</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="est-enterprise" className="block text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">
                    10. Enterprise Governance
                  </label>
                  <select
                    id="est-enterprise"
                    value={enterpriseNeed}
                    onChange={(e) => setEnterpriseNeed(e.target.value as typeof enterpriseNeed)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-xs text-[var(--km-ink)]"
                  >
                    <option value="standard">Standard RBAC &amp; Audit Trail</option>
                    <option value="franchise_api">Franchise, Signed Webhooks &amp; Custom Entitlements</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Right: Personalized Configuration Summary */}
            <div className="lg:col-span-5 rounded-3xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-6 space-y-5 sticky top-28">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-[var(--km-border)]">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--km-brand)]">
                    Personalized Configuration Summary
                  </p>
                  <p className="km-display text-2xl font-extrabold text-[var(--km-ink)] mt-1">
                    {summary.recommendedTrack} Track
                  </p>
                </div>
                <Layers className="w-7 h-7 text-[var(--km-brand)]" />
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--km-ink-muted)]">Selected Profile</span>
                  <span className="font-semibold text-[var(--km-ink)] text-right">{summary.industry}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--km-ink-muted)]">Footprint</span>
                  <span className="km-tabular font-semibold text-[var(--km-ink)]">
                    {summary.outlets} {summary.outlets === 1 ? 'Outlet' : 'Outlets'} · {summary.brands} {summary.brands === 1 ? 'Brand' : 'Brands'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--km-ink-muted)]">Operational Model</span>
                  <span className="font-semibold text-[var(--km-ink)] text-right">{summary.complexity}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--km-border)] space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--km-ink-muted)]">
                  Recommended Modules ({summary.recommendedModules.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {summary.recommendedModules.map((mod) => (
                    <span
                      key={mod}
                      className="px-2.5 py-1 rounded-lg bg-[var(--km-surface)] border border-[var(--km-border)] text-[11px] font-medium text-[var(--km-ink)]"
                    >
                      {mod}
                    </span>
                  ))}
                </div>
              </div>

              {summary.additionalCapabilities.length > 0 && (
                <div className="pt-3 border-t border-[var(--km-border)] space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--km-brand)]">
                    Additional Capabilities / Add-ons
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {summary.additionalCapabilities.map((add) => (
                      <span
                        key={add}
                        className="px-2.5 py-1 rounded-lg bg-[var(--km-brand-soft)] border border-[var(--km-brand-soft-border)] text-[11px] font-semibold text-[var(--km-brand)]"
                      >
                        + {add}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-[var(--km-surface)] border border-[var(--km-border)] p-3.5 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--km-ink-muted)]">
                  Estimated Implementation Scope
                </p>
                <p className="text-xs font-semibold text-[var(--km-ink)]">{summary.implementationScope}</p>
                <p className="text-[11px] text-[var(--km-brand)] font-semibold pt-1">
                  Tailored by Modules &amp; Outlets — Request Pricing
                </p>
              </div>

              <button
                type="button"
                onClick={() => onApplyScopeToDemo(summary)}
                className="w-full h-12 rounded-xl km-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Request Proposal With This Scope</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
