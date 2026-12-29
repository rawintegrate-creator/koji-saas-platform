import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Building2,
  CheckCircle2,
  ChevronDown,
  Cookie,
  Cpu,
  Database,
  FlaskConical,
  Globe2,
  KeyRound,
  Layers,
  Lock,
  Network,
  Server,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
  Workflow,
} from 'lucide-react';
import '../../styles/koji-marketing.css';
import { KojiSaasWordmark } from '../shared/KojiBrand';
import { MarketingThemeProvider, useMarketingTheme } from './MarketingThemeContext';
import { MarketingHeader } from './MarketingHeader';
import { MarketingHero } from './MarketingHero';
import { DeviceShowcaseSection } from './DeviceShowcaseSection';
import { ModuleExplorerSection } from './ModuleExplorerSection';
import { DynamicBuildersSection } from './DynamicBuildersSection';
import { OperationalWorkflowsSection } from './OperationalWorkflowsSection';
import { PricingEstimatorSection, type ScopeEstimatorSummary } from './PricingEstimatorSection';
import { RequestDemoSection } from './RequestDemoSection';
import { KojiBuddyFloatingWidget } from './KojiBuddyWidget';
import {
  CookiePreferenceManager,
  LegalDocumentModal,
  WorkspaceSignInModal,
} from './MarketingOverlays';
import {
  BUSINESS_SCALES,
  FAQ_ITEMS,
  INDUSTRY_SOLUTIONS,
  INTEGRATION_ECOSYSTEM,
  type DeviceExperienceId,
  type IntegrationStatus,
  type LegalDocKey,
  type ModuleCategoryId,
} from './marketingData';

interface KojiOfficialMarketingSiteProps {
  onEnterBackOffice: () => void;
}

const BUSINESS_CHALLENGES = [
  {
    title: 'Disconnected Operating Systems',
    problem: 'POS terminals, inventory spreadsheets, HR trackers, and accounting tools operate in silos that break at every handoff.',
    solution: 'KOJI unifies 35 canonical module groups under one shared data model and event backbone.',
  },
  {
    title: 'Difficult Inventory Control',
    problem: 'Missing linkages between sold recipes, daily opname, waste logs, and supplier receiving obscure true food cost.',
    solution: 'Immutable stock ledgers connect POS sales, released recipes, transfers, and approved variance adjustments.',
  },
  {
    title: 'Inconsistent Multi-Outlet Reporting',
    problem: 'Comparing performance across branches requires manual consolidation and conflicting spreadsheet definitions.',
    solution: 'HQ Command Center aggregates real-time branch KPIs using governed metric definitions and explicit outlet scopes.',
  },
  {
    title: 'Manual Workforce Coordination',
    problem: 'Static shift schedules, unverified attendance, and informal chat handovers create operational blind spots.',
    solution: 'Dynamic 1–4+ shift builders, geofenced attendance, photo reports, and payroll workflows run on one timeline.',
  },
  {
    title: 'Limited Financial Visibility',
    problem: 'Cashier closings, supplier bills, and branch expenses reach finance teams days late with broken audit trails.',
    solution: 'Every journal summary traces cleanly back to locked POS sessions, approved purchase orders, and payroll runs.',
  },
  {
    title: 'Fragmented Customer & R&D Processes',
    problem: 'Guest ordering lives outside loyalty ledgers while new menu trials live in unmanaged personal notebooks.',
    solution: 'Tenant-branded storefronts connect to server-verified loyalty while KOJI R&D isolates experimental recipes safely.',
  },
];

const FIVE_EXPERIENCES = [
  {
    badge: 'Experience 01',
    title: 'Platform Superadmin',
    audience: 'RAW DIGITAL TECH Platform Operations',
    summary: 'Global control center governing tenant lifecycle, canonical 35-module feature catalog, entitlement provisioning, quotas, rollouts, and platform reliability.',
    highlights: ['Tenant 360 & lifecycle governance', 'Deterministic entitlement resolver', 'Time-bound audited support access'],
    icon: <ShieldCheck className="w-5 h-5" />,
    preview: 'platform_control' as DeviceExperienceId,
  },
  {
    badge: 'Experience 02',
    title: 'Tenant Back Office',
    audience: 'Owners, HQ Directors & Managers',
    summary: 'Complete operational command workspace covering menu management, inventory, procurement, finance, workforce, analytics, and dynamic business builders.',
    highlights: ['Multi-outlet & multi-brand hierarchy', 'Dynamic shift, nav & form builders', 'Role & outlet-scoped permissions'],
    icon: <Building2 className="w-5 h-5" />,
    preview: 'backoffice' as DeviceExperienceId,
  },
  {
    badge: 'Experience 03',
    title: 'Staff Experience',
    audience: 'Cashiers, Baristas, Chefs & Supervisors',
    summary: 'Task-first interfaces engineered for tablet and smartphone execution: POS checkout, KDS tickets, check-in, checklists, stock opname, and photo reports.',
    highlights: ['Touch-first 44–48px operational controls', 'Zero-delay checkout & KDS flow', 'Structured handover & photo evidence'],
    icon: <Users className="w-5 h-5" />,
    preview: 'pos' as DeviceExperienceId,
  },
  {
    badge: 'Experience 04',
    title: 'Customer Experience',
    audience: 'End Guests & Registered Members',
    summary: 'Account profiles, live order tracking, order history, saved addresses, ledger-backed loyalty wallets, vouchers, feedback, and tenant support chat.',
    highlights: ['Server-verified points & vouchers', 'Real-time order state tracking', 'Explicit privacy & consent controls'],
    icon: <Sparkles className="w-5 h-5" />,
    preview: 'customer' as DeviceExperienceId,
  },
  {
    badge: 'Experience 05',
    title: 'Public Storefront',
    audience: 'Tenant Direct-to-Consumer Ordering',
    summary: 'White-label digital storefronts bound strictly to each tenant’s own domain, branding, published menus, outlet availability rules, and SEO metadata.',
    highlights: ['Tenant-owned domain & identity', 'Channel-specific menu & pricing', 'Published transaction price snapshots'],
    icon: <Store className="w-5 h-5" />,
    preview: 'customer' as DeviceExperienceId,
  },
];

const RND_STAGES = [
  { step: '01', name: 'Concept', desc: 'Project brief, target customer, cost target & success criteria.' },
  { step: '02', name: 'Experiment', desc: 'Versioned formula iterations, diffs, batch scaling & supplier alternatives.' },
  { step: '03', name: 'Trial Batch', desc: 'Planned vs actual quantities, yield loss, equipment notes & photos.' },
  { step: '04', name: 'Sensory Evaluation', desc: 'Structured taste, aroma, texture & appearance evaluator scorecards.' },
  { step: '05', name: 'Costing', desc: 'Timestamped HPP & margin simulation without mutating live ledgers.' },
  { step: '06', name: 'Approval', desc: 'Shelf-life, allergen provenance, QA review & separation of duties.' },
  { step: '07', name: 'Production Release', desc: 'Immutable recipe snapshot published to selected brands & outlets.' },
];

const INTEGRATION_FILTERS: ('All' | IntegrationStatus)[] = [
  'All',
  'Available',
  'In Development',
  'Planned',
  'Custom Integration',
];

function MarketingSiteContent({ onEnterBackOffice }: KojiOfficialMarketingSiteProps) {
  const { theme, isDark } = useMarketingTheme();

  const [activeModuleCategory, setActiveModuleCategory] = useState<ModuleCategoryId>('all');
  const [selectedExperience, setSelectedExperience] = useState<DeviceExperienceId>('backoffice');
  const [selectedIndustryId, setSelectedIndustryId] = useState<string>(INDUSTRY_SOLUTIONS[0].id);
  const [integrationFilter, setIntegrationFilter] = useState<'All' | IntegrationStatus>('All');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [preselectedModules, setPreselectedModules] = useState<string[]>([]);
  const [appliedScope, setAppliedScope] = useState<ScopeEstimatorSummary | null>(null);

  const [legalDoc, setLegalDoc] = useState<LegalDocKey | null>(null);
  const [cookieModalOpen, setCookieModalOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);

  const jumpTo = (selector: string) => {
    const el = document.querySelector(selector);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeIndustry =
    INDUSTRY_SOLUTIONS.find((i) => i.id === selectedIndustryId) || INDUSTRY_SOLUTIONS[0];

  const filteredIntegrations =
    integrationFilter === 'All'
      ? INTEGRATION_ECOSYSTEM
      : INTEGRATION_ECOSYSTEM.filter((item) => item.status === integrationFilter);

  const statusBadgeStyle = (status: IntegrationStatus) => {
    switch (status) {
      case 'Available':
        return 'bg-[#16834A]/15 text-[#16834A] border-[#16834A]/30';
      case 'In Development':
        return 'bg-[var(--km-brand-soft)] text-[var(--km-brand)] border-[var(--km-brand-soft-border)]';
      case 'Planned':
        return 'bg-[#1769AA]/12 text-[#1769AA] border-[#1769AA]/30';
      case 'Custom Integration':
        return 'bg-[var(--km-surface-subtle)] text-[var(--km-ink-secondary)] border-[var(--km-border-strong)]';
    }
  };

  return (
    <div data-theme={theme} className="koji-mkt-root min-h-screen w-full overflow-x-clip">
      {/* iOS-Inspired Floating Translucent Header + Mega Menus */}
      <MarketingHeader
        onOpenSignIn={() => setSignInOpen(true)}
        onSelectModuleCategory={(cat) => setActiveModuleCategory(cat)}
        onSelectIndustry={(id) => setSelectedIndustryId(id)}
      />

      <main>
        {/* SECTION 01 — HERO */}
        <MarketingHero onOpenSignIn={() => setSignInOpen(true)} onJumpTo={jumpTo} />

        {/* SECTION 02 — BUSINESS CHALLENGES */}
        <section id="challenges" className="py-20 sm:py-24 border-t border-[var(--km-border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end mb-12">
              <div className="lg:col-span-7">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
                  Why Fragmented Software Breaks at Scale
                </p>
                <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
                  Running hospitality on disconnected tools creates operational blind spots.
                </h2>
              </div>
              <p className="lg:col-span-5 text-sm sm:text-base text-[var(--km-ink-secondary)] leading-relaxed">
                Most food and hospitality teams stitch together separate POS apps, chat threads,
                spreadsheets, and recipe documents. KOJI replaces operational fragmentation with one
                connected, backend-governed operating system.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {BUSINESS_CHALLENGES.map((item, idx) => (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.35, delay: idx * 0.04 }}
                  className="rounded-3xl km-surface p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-2.5">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--km-ink-muted)]">
                      <AlertTriangle className="w-3.5 h-3.5 text-[var(--km-brand)]" />
                      <span>Operational Gap 0{idx + 1}</span>
                    </div>
                    <h3 className="km-display text-lg font-bold text-[var(--km-ink)]">{item.title}</h3>
                    <p className="text-xs sm:text-sm text-[var(--km-ink-secondary)] leading-relaxed">
                      {item.problem}
                    </p>
                  </div>
                  <div className="pt-4 border-t border-[var(--km-border)] flex items-start gap-2 text-xs text-[var(--km-ink)]">
                    <CheckCircle2 className="w-4 h-4 text-[var(--km-brand)] shrink-0 mt-0.5" />
                    <span>{item.solution}</span>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 03 — COMPLETE PLATFORM OVERVIEW */}
        <section id="platform-overview" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-6">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
                  Complete Platform Overview
                </p>
                <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] leading-tight">
                  One governed core connecting owners, headquarters, outlet teams, and guests.
                </h2>
                <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] leading-relaxed">
                  KOJI models your real business topology — from a single independent shop to
                  multi-brand enterprises with regional areas, central kitchens, and franchise
                  partners — without maintaining separate code forks for each business.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {[
                    { title: 'Owners & HQ', desc: 'Cross-outlet analytics, menu governance, approvals, and financial consolidation.' },
                    { title: 'Outlet Managers', desc: 'Outlet-scoped inventory counts, shift rosters, photo audits, and cash closings.' },
                    { title: 'Frontline & Kitchen Staff', desc: 'Fast POS checkout, KDS station routing, check-in, and guided daily checklists.' },
                    { title: 'Customers & R&D Teams', desc: 'Tenant-branded direct ordering alongside isolated culinary R&D workspaces.' },
                  ].map((node) => (
                    <div
                      key={node.title}
                      className="p-4 rounded-2xl bg-[var(--km-surface)] border border-[var(--km-border)]"
                    >
                      <p className="text-sm font-bold text-[var(--km-ink)]">{node.title}</p>
                      <p className="text-xs text-[var(--km-ink-secondary)] mt-1 leading-relaxed">
                        {node.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                <div className="relative rounded-3xl overflow-hidden border border-[var(--km-border)] shadow-xl">
                  <img
                    src="/assets/photography/enterprise-hospitality-team.jpg"
                    alt="Hospitality operations directors reviewing multi-outlet strategy"
                    className="w-full h-[300px] sm:h-[360px] object-cover"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#101214]/80 via-transparent to-transparent" />
                  <div className="absolute bottom-5 left-5 right-5 text-white">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F2763A]">
                      Tenant Organization Hierarchy
                    </p>
                    <p className="km-display text-lg font-bold mt-0.5">
                      Tenant → Brand → Region → Outlets &amp; Central Warehouse
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 04 — FIVE UNIFIED EXPERIENCES + KOJI R&D */}
        <section id="five-experiences" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
                Ecosystem Experience Architecture
              </p>
              <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
                Five unified experiences — plus an independent Product Development Studio.
              </h2>
              <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] mt-3 leading-relaxed">
                Each audience operates within its own navigation structure, authorization boundary,
                and device ergonomics while sharing one authoritative data platform.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {FIVE_EXPERIENCES.map((exp) => (
                <div
                  key={exp.title}
                  className="rounded-3xl km-surface p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="w-10 h-10 rounded-xl bg-[var(--km-brand-soft)] text-[var(--km-brand)] flex items-center justify-center">
                        {exp.icon}
                      </span>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--km-ink-muted)]">
                        {exp.badge}
                      </span>
                    </div>
                    <div>
                      <h3 className="km-display text-xl font-bold text-[var(--km-ink)]">{exp.title}</h3>
                      <p className="text-xs font-semibold text-[var(--km-brand)] mt-0.5">{exp.audience}</p>
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--km-ink-secondary)] leading-relaxed">
                      {exp.summary}
                    </p>
                    <ul className="space-y-1.5 pt-2">
                      {exp.highlights.map((h) => (
                        <li key={h} className="flex items-center gap-2 text-xs text-[var(--km-ink)]">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--km-brand)] shrink-0" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedExperience(exp.preview);
                      jumpTo('#device-showcase');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--km-brand)] hover:underline cursor-pointer"
                  >
                    <span>Preview Interface</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {/* 6th Card: Flagship Independent Studio — KOJI R&D */}
              <div className="rounded-3xl bg-[#181B1D] text-white border border-white/10 p-6 flex flex-col justify-between gap-5 shadow-xl">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="w-10 h-10 rounded-xl bg-[#E85B19] text-white flex items-center justify-center">
                      <FlaskConical className="w-5 h-5" />
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#E85B19]/20 text-[#F2763A] text-[10px] font-bold uppercase tracking-wider">
                      Flagship Studio
                    </span>
                  </div>
                  <div>
                    <h3 className="km-display text-xl font-bold text-white">KOJI R&amp;D Studio</h3>
                    <p className="text-xs font-semibold text-[#F2763A] mt-0.5">
                      Culinary R&amp;D, QA &amp; Cost Controllers
                    </p>
                  </div>
                  <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                    A dedicated product-development studio inside the tenant ecosystem protecting
                    experimental formulas, trial batches, sensory evaluations, and controlled
                    production release.
                  </p>
                  <ul className="space-y-1.5 pt-2">
                    {[
                      'Trade-secret division & role isolation',
                      'Zero automatic live inventory deduction',
                      'Immutable version approval & release gate',
                    ].map((h) => (
                      <li key={h} className="flex items-center gap-2 text-xs text-white/90">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#F2763A] shrink-0" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => jumpTo('#koji-rnd')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F2763A] hover:underline cursor-pointer"
                >
                  <span>Explore KOJI R&amp;D Pipeline</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 05 — INTERACTIVE 35-MODULE EXPLORER */}
        <ModuleExplorerSection
          activeCategory={activeModuleCategory}
          onCategoryChange={setActiveModuleCategory}
          onInspectExperience={(exp) => {
            setSelectedExperience(exp);
            jumpTo('#device-showcase');
          }}
          onAddModuleToEstimator={(moduleName) => {
            setPreselectedModules((prev) => Array.from(new Set([...prev, moduleName])));
            jumpTo('#scope-estimator');
          }}
        />

        {/* SECTION 06 & PART 7 — FLAGSHIP PRODUCT & MULTI-DEVICE SHOWCASE (DESKTOP / TABLET / SMARTPHONE) */}
        <DeviceShowcaseSection
          selectedExperience={selectedExperience}
          onSelectExperience={setSelectedExperience}
        />

        {/* SECTION 07 — KOJI R&D DEDICATED SECTION */}
        <section id="koji-rnd" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-xs font-semibold">
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>Module 6.35 · KOJI R&amp;D — Product Development Studio</span>
                </div>
                <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] leading-tight">
                  From culinary concept to controlled production release — with zero stock leakage.
                </h2>
                <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] leading-relaxed">
                  KOJI R&amp;D gives beverage developers, executive chefs, QA teams, and cost
                  controllers a disciplined studio to build versioned formulas, run trial batches,
                  capture sensory scorecards, and simulate HPP margins before releasing approved
                  recipes to live outlets.
                </p>

                <div className="rounded-2xl bg-[var(--km-brand-soft)] border border-[var(--km-brand-soft-border)] p-4 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-[var(--km-brand)] shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm text-[var(--km-ink)] leading-relaxed">
                    <strong className="font-bold">Strict Production Isolation:</strong> Experimental
                    recipes never automatically change live production inventory. Trial stock
                    consumption occurs only through explicitly approved issue transactions, and
                    only formally released versions enter active Recipe &amp; Costing.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedExperience('rnd');
                      jumpTo('#device-showcase');
                    }}
                    className="inline-flex items-center gap-2 px-5 h-11 rounded-xl km-btn-primary text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    <span>Inspect R&amp;D Studio Interface</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpTo('#request-demo')}
                    className="inline-flex items-center gap-2 px-5 h-11 rounded-xl km-btn-secondary text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    <span>Request R&amp;D Walkthrough</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative rounded-3xl overflow-hidden border border-[var(--km-border)] shadow-2xl">
                  <img
                    src="/assets/photography/rnd-culinary-lab.jpg"
                    alt="Precision beverage extraction and formulation testing in culinary R&D"
                    className="w-full h-[320px] sm:h-[380px] object-cover"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#101214]/85 via-[#101214]/20 to-transparent" />
                  <div className="absolute bottom-5 left-5 right-5 grid grid-cols-3 gap-2.5 text-white">
                    {[
                      { k: 'Formula Diffs', v: 'Immutable Versions' },
                      { k: 'HPP Simulator', v: 'Price Snapshots' },
                      { k: 'Safety Provenance', v: 'Allergen & Shelf-Life' },
                    ].map((stat) => (
                      <div
                        key={stat.k}
                        className="rounded-xl bg-black/55 backdrop-blur-md border border-white/15 p-3"
                      >
                        <p className="text-[10px] uppercase tracking-wider text-white/70">{stat.k}</p>
                        <p className="text-xs font-bold mt-0.5">{stat.v}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 7-Stage Visual R&D Pipeline */}
            <div className="rounded-3xl km-surface p-6 sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)] mb-5">
                Structured Product Development Pipeline
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
                {RND_STAGES.map((stage) => (
                  <div
                    key={stage.step}
                    className="rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-4 flex flex-col justify-between"
                  >
                    <div>
                      <span className="km-tabular text-[11px] font-bold text-[var(--km-brand)]">
                        {stage.step}
                      </span>
                      <h3 className="text-sm font-bold text-[var(--km-ink)] mt-1">{stage.name}</h3>
                      <p className="text-[11px] text-[var(--km-ink-secondary)] mt-1.5 leading-relaxed">
                        {stage.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 08 — DYNAMIC BUSINESS BUILDERS */}
        <DynamicBuildersSection />

        {/* SECTION 09 — INDUSTRY SOLUTIONS (10 HOSPITALITY FORMATS) */}
        <section id="industry-solutions" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
                Industry Solutions · 10 Hospitality Formats
              </p>
              <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
                Engineered for every food and hospitality operating model.
              </h2>
            </div>

            {/* Industry Tabs */}
            <div className="flex flex-wrap gap-2">
              {INDUSTRY_SOLUTIONS.map((ind) => {
                const active = ind.id === activeIndustry.id;
                return (
                  <button
                    key={ind.id}
                    type="button"
                    onClick={() => setSelectedIndustryId(ind.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E85B19] border-[#E85B19] text-white'
                        : 'bg-[var(--km-surface)] border-[var(--km-border)] text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)]'
                    }`}
                  >
                    {ind.name}
                  </button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeIndustry.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="rounded-3xl km-surface overflow-hidden grid grid-cols-1 lg:grid-cols-12"
              >
                <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-[380px]">
                  <img
                    src={activeIndustry.image}
                    alt={activeIndustry.imageAlt}
                    className="w-full h-full object-cover absolute inset-0"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#101214]/70 via-transparent to-transparent lg:hidden" />
                </div>

                <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--km-brand)]">
                        {activeIndustry.name}
                      </p>
                      <h3 className="km-display text-2xl sm:text-3xl font-extrabold text-[var(--km-ink)] mt-1">
                        {activeIndustry.tagline}
                      </h3>
                    </div>
                    <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] leading-relaxed">
                      {activeIndustry.description}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      <div className="p-4 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)]">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--km-ink-muted)] mb-2">
                          Operational Focus
                        </p>
                        <ul className="space-y-1.5 text-xs text-[var(--km-ink)]">
                          {activeIndustry.operationalFocus.map((f) => (
                            <li key={f} className="flex items-start gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--km-brand)] shrink-0 mt-0.5" />
                              <span>{f}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="p-4 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)]">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--km-ink-muted)] mb-2">
                          Recommended Modules
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {activeIndustry.recommendedModules.map((m) => (
                            <span
                              key={m}
                              className="px-2.5 py-1 rounded-lg bg-[var(--km-surface)] border border-[var(--km-border)] text-[11px] font-semibold text-[var(--km-ink)]"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setPreselectedModules(activeIndustry.recommendedModules);
                        jumpTo('#scope-estimator');
                      }}
                      className="inline-flex items-center gap-2 px-5 h-11 rounded-xl km-btn-primary text-xs sm:text-sm font-semibold cursor-pointer"
                    >
                      <span>Configure {activeIndustry.name} Scope</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </section>

        {/* SECTION 10 — BUSINESS SCALE JOURNEY (MICRO -> ENTERPRISE) */}
        <section id="scale-journey" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
                Business Scale Journey
              </p>
              <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
                One architecture from your first counter to regional franchise scale.
              </h2>
              <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] mt-3 leading-relaxed">
                Never outgrow your operating software or suffer painful re-platforming. Activate new
                modules and governance layers as your outlet count expands.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              {BUSINESS_SCALES.map((s, idx) => (
                <div
                  key={s.stage}
                  className="rounded-3xl km-surface p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-[10px] font-bold tracking-wider">
                        {s.stage}
                      </span>
                      <span className="km-tabular text-xs font-bold text-[var(--km-ink-muted)]">
                        0{idx + 1}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-[var(--km-ink-muted)]">{s.outlets}</p>
                    <h3 className="km-display text-base font-bold text-[var(--km-ink)] leading-snug">
                      {s.headline}
                    </h3>
                    <p className="text-xs text-[var(--km-ink-secondary)] leading-relaxed">
                      {s.description}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[var(--km-border)] space-y-1">
                    {s.coreModules.map((m) => (
                      <p key={m} className="text-[11px] font-medium text-[var(--km-ink)]">
                        • {m}
                      </p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 11 — OPERATIONAL WORKFLOWS */}
        <OperationalWorkflowsSection />

        {/* SECTION 12 — KOJI AI & KOJI BUDDY */}
        <section id="koji-buddy" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="rounded-3xl km-surface p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-xs font-semibold">
                  <Bot className="w-3.5 h-3.5" />
                  <span>KOJI AI Intelligence &amp; KOJI Buddy</span>
                </div>
                <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] leading-tight">
                  KOJI BUDDY — Your F&amp;B Business Guide.
                </h2>
                <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] leading-relaxed">
                  Explore KOJI’s 35 modules effortlessly. Use the floating{' '}
                  <strong className="text-[var(--km-ink)]">KOJI Buddy</strong> widget at the bottom
                  right to map your outlet count, compare configurations, and prepare a tailored
                  demo scope. Inside tenant operations, Module 6.33 (KOJI AI Intelligence) provides
                  source-traceable demand and waste recommendations strictly under human approval
                  gates — never executing autonomous accounting or payroll mutations.
                </p>
                <p className="text-xs text-[var(--km-ink-muted)] italic">
                  Website assistant runs in transparent Guided Product Discovery Mode rather than a
                  fabricated third-party LLM service.
                </p>
              </div>

              <div className="lg:col-span-6 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-5 space-y-3.5">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--km-border)]">
                  <span className="text-xs font-bold text-[var(--km-ink)]">
                    Sample Guided Discovery Dialogue
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-[10px] font-semibold">
                    Guided Preview
                  </span>
                </div>
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl bg-[#E85B19] text-white px-4 py-2.5 text-xs leading-relaxed">
                    “I manage three coffee shop outlets. What do I need?”
                  </div>
                </div>
                <div className="flex justify-start">
                  <div className="max-w-[90%] rounded-2xl bg-[var(--km-surface)] border border-[var(--km-border)] px-4 py-3 text-xs text-[var(--km-ink)] space-y-2.5 leading-relaxed">
                    <p>
                      “Based on your business profile, we recommend the Growth configuration
                      covering POS, Menu Management, Inventory, Workforce Scheduling, HQ Central
                      Reporting, and CRM &amp; Loyalty.”
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {['POS & Cashier', 'Menu Management', 'Inventory', 'Shift Scheduling', 'HQ Reporting', 'CRM & Loyalty'].map(
                        (tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-md bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-[10px] font-semibold"
                          >
                            {tag}
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 13 & 14 — PLATFORM ARCHITECTURE + SECURITY & GOVERNANCE */}
        <section id="platform-architecture" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-14">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
                Platform Architecture
              </p>
              <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
                Modular monolith discipline built for multi-tenant reliability.
              </h2>
              <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] mt-3 leading-relaxed">
                Every request flows through validated tenant identity, deterministic entitlement
                evaluation, role permission checks, and explicit outlet data scoping.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { icon: <Building2 className="w-5 h-5" />, title: 'Multi-Tenant Architecture', desc: 'Shared platform services with strict tenant_id boundaries and relational row-level isolation design.' },
                { icon: <KeyRound className="w-5 h-5" />, title: 'Feature Entitlement Engine', desc: 'Deterministic server resolution: Kill Switch → Platform Policy → Plan → Add-On → Tenant Override.' },
                { icon: <Users className="w-5 h-5" />, title: 'Role-Based Access Control', desc: 'Granular <domain>.<resource>.<action> permissions separating Owner, Manager, Staff, R&D, and Auditor roles.' },
                { icon: <Layers className="w-5 h-5" />, title: 'Outlet Data Scoping', desc: 'Users never receive implicit cross-outlet access; every query validates explicit branch grants.' },
                { icon: <Server className="w-5 h-5" />, title: 'Modular Business Domains', desc: 'Clean service boundaries across commerce, inventory, workforce, finance, CRM, and R&D.' },
                { icon: <Workflow className="w-5 h-5" />, title: 'Automation & Analytics', desc: 'Versioned workflows, snapshot-preserving schemas, and source-traceable operational telemetry.' },
              ].map((card) => (
                <div key={card.title} className="rounded-3xl km-surface p-6 space-y-3">
                  <span className="w-10 h-10 rounded-xl bg-[var(--km-brand-soft)] text-[var(--km-brand)] flex items-center justify-center">
                    {card.icon}
                  </span>
                  <h3 className="km-display text-lg font-bold text-[var(--km-ink)]">{card.title}</h3>
                  <p className="text-xs sm:text-sm text-[var(--km-ink-secondary)] leading-relaxed">
                    {card.desc}
                  </p>
                </div>
              ))}
            </div>

            {/* SECTION 14 — SECURITY & GOVERNANCE */}
            <div
              id="security-governance"
              className="scroll-mt-24 rounded-3xl bg-[#181B1D] text-white border border-white/10 p-6 sm:p-10 space-y-8"
            >
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F2763A]">
                  Security &amp; Governance
                </p>
                <h3 className="km-display text-2xl sm:text-3xl font-extrabold text-white mt-2">
                  Backend-authoritative security principles — zero fabricated badges.
                </h3>
                <p className="text-sm text-white/75 mt-2 leading-relaxed">
                  We document real engineering safeguards rather than displaying unverified
                  third-party certification logos.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { icon: <Lock className="w-4 h-4" />, title: 'Strict Tenant Isolation', desc: 'Tenant context derived from verified session membership, never trusted from client request bodies.' },
                  { icon: <ShieldCheck className="w-4 h-4" />, title: 'Entitlement Enforcement', desc: 'API endpoints re-evaluate entitlements and RBAC on every call, independent of UI navigation.' },
                  { icon: <Database className="w-4 h-4" />, title: 'Immutable Audit Trails', desc: 'Every entitlement change, approval, release, and privileged session is recorded with actor and reason.' },
                  { icon: <Cpu className="w-4 h-4" />, title: 'Protected Support & DR', desc: 'Time-bound audited support access, encrypted transport, and structured backup & restore drills.' },
                ].map((sec) => (
                  <div key={sec.title} className="rounded-2xl bg-white/5 border border-white/10 p-5 space-y-2.5">
                    <span className="w-8 h-8 rounded-lg bg-[#E85B19]/20 text-[#F2763A] flex items-center justify-center">
                      {sec.icon}
                    </span>
                    <p className="text-sm font-bold text-white">{sec.title}</p>
                    <p className="text-xs text-white/70 leading-relaxed">{sec.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 15 — HONEST INTEGRATIONS EXPLORER */}
        <section id="integrations" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
                  Integrations Directory · Transparent Readiness
                </p>
                <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
                  Honest connectivity status across hardware, identity, and enterprise APIs.
                </h2>
                <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] mt-3">
                  We clearly separate verified active capabilities from in-development connectors,
                  planned roadmap adapters, and custom enterprise engineering scopes.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {INTEGRATION_FILTERS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setIntegrationFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                      integrationFilter === st
                        ? 'bg-[#E85B19] border-[#E85B19] text-white'
                        : 'bg-[var(--km-surface)] border-[var(--km-border)] text-[var(--km-ink-secondary)]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredIntegrations.map((intg) => (
                <div
                  key={intg.id}
                  className="rounded-3xl km-surface p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[var(--km-ink-muted)]">
                        {intg.category}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${statusBadgeStyle(
                          intg.status
                        )}`}
                      >
                        {intg.status}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[var(--km-ink)]">{intg.name}</h3>
                    <p className="text-xs text-[var(--km-ink-secondary)] leading-relaxed">
                      {intg.description}
                    </p>
                  </div>
                  <p className="text-[11px] text-[var(--km-ink-muted)] pt-3 border-t border-[var(--km-border)]">
                    {intg.notes}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 16 — PRICING & 10-INPUT SCOPE ESTIMATOR */}
        <PricingEstimatorSection
          preselectedModules={preselectedModules}
          onApplyScopeToDemo={(summary) => {
            setAppliedScope(summary);
            jumpTo('#request-demo');
          }}
        />

        {/* SECTION 17 — MULTI-STEP REQUEST DEMO / SALES CONVERSION */}
        <RequestDemoSection appliedScope={appliedScope} onOpenLegal={setLegalDoc} />

        {/* SECTION 18 — FREQUENTLY ASKED QUESTIONS (13 QUESTIONS) */}
        <section id="faq" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="text-center max-w-2xl mx-auto">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
                Frequently Asked Questions
              </p>
              <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
                Clear answers for operators and technical evaluators.
              </h2>
            </div>

            <div className="space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-2xl km-surface overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-bold text-[var(--km-ink)]">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[var(--km-ink-muted)] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[var(--km-brand)]' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden border-t border-[var(--km-border)]"
                        >
                          <p className="px-5 py-4 text-xs sm:text-sm text-[var(--km-ink-secondary)] leading-relaxed">
                            {item.a}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 19 — FINAL CTA */}
        <section className="py-20 sm:py-24 border-t border-[var(--km-border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="rounded-[32px] bg-[#181B1D] text-white border border-white/10 p-8 sm:p-14 text-center space-y-6 relative overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 left-1/2 -translate-x-1/2 w-[620px] h-[260px] rounded-full opacity-25 blur-3xl"
                style={{ background: 'radial-gradient(circle, #E85B19 0%, transparent 70%)' }}
              />
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F2763A] relative z-10">
                KOJI · Enterprise F&amp;B &amp; Hospitality Operating System
              </p>
              <h2 className="km-display text-3xl sm:text-5xl font-extrabold max-w-3xl mx-auto leading-tight relative z-10">
                YOUR BUSINESS DESERVES A MORE CONNECTED WAY TO OPERATE.
              </h2>
              <p className="text-sm sm:text-base text-white/75 max-w-xl mx-auto relative z-10">
                Start with essential outlet capabilities and expand seamlessly across supply chain,
                workforce, finance, and KOJI R&amp;D as your organization grows.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2 relative z-10">
                <button
                  type="button"
                  onClick={() => jumpTo('#request-demo')}
                  className="inline-flex items-center gap-2 px-7 h-12 rounded-xl km-btn-primary text-sm font-semibold cursor-pointer"
                >
                  <span>REQUEST A DEMO</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpTo('#platform-overview')}
                  className="inline-flex items-center gap-2 px-6 h-12 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span>EXPLORE THE PLATFORM</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* SECTION 20 — COMPLETE 5-COLUMN FOOTER (STRICTLY TENANT-NEUTRAL) */}
      <footer className="border-t border-[var(--km-border)] bg-[var(--km-surface)] pt-16 pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8">
            {/* Brand Column */}
            <div className="lg:col-span-4 space-y-4">
              <KojiSaasWordmark dark={isDark} heightPx={24} />
              <p className="text-xs sm:text-sm text-[var(--km-ink-secondary)] leading-relaxed max-w-xs">
                F&amp;B &amp; Hospitality Operating System engineered for single outlets,
                multi-branch groups, franchise networks, and enterprise hospitality.
              </p>
              <div className="pt-1 text-xs text-[var(--km-ink-muted)] space-y-0.5">
                <p className="font-bold text-[var(--km-ink)]">RAW DIGITAL TECH</p>
                <p>Indonesia</p>
              </div>
            </div>

            {/* Platform */}
            <div className="lg:col-span-2 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">Platform</p>
              <ul className="space-y-2 text-xs text-[var(--km-ink-secondary)]">
                {[
                  { label: 'Overview', href: '#platform-overview' },
                  { label: '35 Modules', href: '#module-explorer' },
                  { label: 'KOJI R&D', href: '#koji-rnd' },
                  { label: 'Architecture', href: '#platform-architecture' },
                  { label: 'Security', href: '#security-governance' },
                ].map((l) => (
                  <li key={l.label}>
                    <button
                      type="button"
                      onClick={() => jumpTo(l.href)}
                      className="hover:text-[var(--km-brand)] transition-colors cursor-pointer"
                    >
                      {l.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Solutions */}
            <div className="lg:col-span-2 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">Solutions</p>
              <ul className="space-y-2 text-xs text-[var(--km-ink-secondary)]">
                {[
                  { label: 'Industries', href: '#industry-solutions' },
                  { label: 'Business Scale', href: '#scale-journey' },
                  { label: 'Enterprise', href: '#pricing' },
                  { label: 'Franchise', href: '#industry-solutions' },
                  { label: 'Scope Estimator', href: '#scope-estimator' },
                ].map((l) => (
                  <li key={l.label}>
                    <button
                      type="button"
                      onClick={() => jumpTo(l.href)}
                      className="hover:text-[var(--km-brand)] transition-colors cursor-pointer"
                    >
                      {l.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Resources & Company */}
            <div className="lg:col-span-2 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">
                Resources &amp; Company
              </p>
              <ul className="space-y-2 text-xs text-[var(--km-ink-secondary)]">
                {[
                  { label: 'Operational Workflows', href: '#operational-workflows' },
                  { label: 'Integrations Directory', href: '#integrations' },
                  { label: 'KOJI Buddy Guide', href: '#koji-buddy' },
                  { label: 'FAQs', href: '#faq' },
                  { label: 'Contact Sales', href: '#request-demo' },
                ].map((l) => (
                  <li key={l.label}>
                    <button
                      type="button"
                      onClick={() => jumpTo(l.href)}
                      className="hover:text-[var(--km-brand)] transition-colors cursor-pointer"
                    >
                      {l.label}
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => setSignInOpen(true)}
                    className="hover:text-[var(--km-brand)] transition-colors cursor-pointer font-semibold"
                  >
                    Workspace Sign In
                  </button>
                </li>
              </ul>
            </div>

            {/* Legal */}
            <div className="lg:col-span-2 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--km-ink)]">Legal</p>
              <ul className="space-y-2 text-xs text-[var(--km-ink-secondary)]">
                {(
                  [
                    { label: 'Terms of Service', key: 'terms' },
                    { label: 'Privacy Policy', key: 'privacy' },
                    { label: 'Cookie Policy', key: 'cookies' },
                    { label: 'Data Processing Agreement', key: 'dpa' },
                    { label: 'Acceptable Use Policy', key: 'aup' },
                  ] as const
                ).map((l) => (
                  <li key={l.key}>
                    <button
                      type="button"
                      onClick={() => setLegalDoc(l.key)}
                      className="hover:text-[var(--km-brand)] transition-colors cursor-pointer"
                    >
                      {l.label}
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => setCookieModalOpen(true)}
                    className="inline-flex items-center gap-1.5 text-[var(--km-brand)] font-semibold hover:underline cursor-pointer"
                  >
                    <Cookie className="w-3.5 h-3.5" />
                    <span>Cookie Preferences</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-[var(--km-border)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--km-ink-muted)]">
            <p>© {new Date().getFullYear()} RAW DIGITAL TECH. All rights reserved. KOJI is a software platform by RAW DIGITAL TECH.</p>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5" />
                <span>English (Global)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Network className="w-3.5 h-3.5 text-[var(--km-brand)]" />
                <span>usekoji.rawdigital.tech</span>
              </span>
            </div>
          </div>
        </div>
      </footer>

      {/* Floating KOJI Buddy Assistant */}
      <KojiBuddyFloatingWidget
        onJumpTo={jumpTo}
        onRecommendModules={(mods) =>
          setPreselectedModules((prev) => Array.from(new Set([...prev, ...mods])))
        }
      />

      {/* Legal Document Viewer, Cookie Preferences Manager, and Neutral Workspace Sign-In */}
      <LegalDocumentModal docKey={legalDoc} onClose={() => setLegalDoc(null)} />
      <CookiePreferenceManager
        forceOpen={cookieModalOpen}
        onCloseForce={() => setCookieModalOpen(false)}
        onOpenCookiePolicy={() => setLegalDoc('cookies')}
      />
      <WorkspaceSignInModal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        onEnterBackOffice={onEnterBackOffice}
      />
    </div>
  );
}

export function KojiOfficialMarketingSite(props: KojiOfficialMarketingSiteProps) {
  return (
    <MarketingThemeProvider>
      <MarketingSiteContent {...props} />
    </MarketingThemeProvider>
  );
}
