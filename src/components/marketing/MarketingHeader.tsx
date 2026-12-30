import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Blocks,
  BookOpen,
  Building2,
  ChefHat,
  ChevronDown,
  Coffee,
  Cpu,
  Croissant,
  FlaskConical,
  GitBranch,
  Globe2,
  Layers,
  Lock,
  Menu,
  Moon,
  Network,
  Package,
  Scale,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  Users,
  UtensilsCrossed,
  Workflow,
  X,
} from 'lucide-react';
import { KojiSaasWordmark } from '../shared/KojiBrand';
import { useMarketingTheme } from './MarketingThemeContext';
import type { ModuleCategoryId } from './marketingData';

interface MegaMenuItem {
  label: string;
  description: string;
  href: string;
  icon: React.ReactNode;
  moduleCategory?: ModuleCategoryId;
  industryId?: string;
}

interface MegaMenuGroup {
  id: 'platform' | 'modules' | 'rnd' | 'solutions' | 'architecture' | 'resources';
  label: string;
  eyebrow: string;
  headline: string;
  highlightCta: { label: string; href: string };
  items: MegaMenuItem[];
}

const MEGA_MENUS: MegaMenuGroup[] = [
  {
    id: 'platform',
    label: 'Platform',
    eyebrow: 'Unified F&B Operating Core',
    headline: 'Five coordinated experiences built on one governed platform.',
    highlightCta: { label: 'Explore Device Showcase', href: '#device-showcase' },
    items: [
      {
        label: 'Platform Overview',
        description: 'How KOJI connects outlets, HQ, staff, and customers.',
        href: '#platform-overview',
        icon: <Layers className="w-4 h-4" />,
      },
      {
        label: 'Five User Experiences',
        description: 'Superadmin, Back Office, Staff, Customer & Storefront.',
        href: '#five-experiences',
        icon: <Users className="w-4 h-4" />,
      },
      {
        label: 'Business Operations',
        description: 'Connected end-to-end operational workflows.',
        href: '#operational-workflows',
        icon: <Workflow className="w-4 h-4" />,
      },
      {
        label: 'Enterprise Management',
        description: 'Scale from single outlet to multi-brand franchise.',
        href: '#scale-journey',
        icon: <Building2 className="w-4 h-4" />,
      },
    ],
  },
  {
    id: 'modules',
    label: 'Modules',
    eyebrow: '35 Canonical Module Groups',
    headline: 'Activate only the capabilities your business needs today.',
    highlightCta: { label: 'Open 35-Module Explorer', href: '#module-explorer' },
    items: [
      {
        label: 'Front of House',
        description: 'POS, self ordering, orders, tables, storefront & screens.',
        href: '#module-explorer',
        moduleCategory: 'front_of_house',
        icon: <Store className="w-4 h-4" />,
      },
      {
        label: 'Kitchen & Supply Chain',
        description: 'KDS, menu catalog, inventory, procurement & central kitchen.',
        href: '#module-explorer',
        moduleCategory: 'kitchen_supply',
        icon: <Package className="w-4 h-4" />,
      },
      {
        label: 'Workforce & Operations',
        description: 'HR, GPS attendance, dynamic shifts, photo reports & payroll.',
        href: '#module-explorer',
        moduleCategory: 'workforce_ops',
        icon: <Users className="w-4 h-4" />,
      },
      {
        label: 'Finance & Growth',
        description: 'Accounting, general ledger, CRM, loyalty, marketing & chat.',
        href: '#module-explorer',
        moduleCategory: 'finance_growth',
        icon: <BarChart3 className="w-4 h-4" />,
      },
      {
        label: 'Enterprise & Intelligence',
        description: 'HQ, franchise, investor portal, governance, AI & KOJI R&D.',
        href: '#module-explorer',
        moduleCategory: 'enterprise_rnd',
        icon: <Cpu className="w-4 h-4" />,
      },
    ],
  },
  {
    id: 'rnd',
    label: 'KOJI R&D',
    eyebrow: 'Product Development Studio',
    headline: 'Take culinary and beverage concepts from lab bench to production release.',
    highlightCta: { label: 'Explore KOJI R&D Studio', href: '#koji-rnd' },
    items: [
      {
        label: 'Product Development Studio',
        description: 'Isolated workspace protecting proprietary tenant trade secrets.',
        href: '#koji-rnd',
        icon: <FlaskConical className="w-4 h-4" />,
      },
      {
        label: 'Recipe Experimentation',
        description: 'Versioned iterations, diffs, and planned vs actual trial batches.',
        href: '#koji-rnd',
        icon: <GitBranch className="w-4 h-4" />,
      },
      {
        label: 'Formula Management',
        description: 'Batch scaling, sub-recipes, and supplier ingredient specs.',
        href: '#koji-rnd',
        icon: <Scale className="w-4 h-4" />,
      },
      {
        label: 'Product Costing',
        description: 'Timestamped HPP & margin simulation without mutating stock.',
        href: '#koji-rnd',
        icon: <BarChart3 className="w-4 h-4" />,
      },
      {
        label: 'Production Release',
        description: 'Multi-role approval gate publishing immutable production recipes.',
        href: '#koji-rnd',
        icon: <ShieldCheck className="w-4 h-4" />,
      },
    ],
  },
  {
    id: 'solutions',
    label: 'Solutions',
    eyebrow: 'Tailored by Hospitality Format',
    headline: 'Engineered for every F&B business model and operational scale.',
    highlightCta: { label: 'Configure Your Scope', href: '#scope-estimator' },
    items: [
      { label: 'Coffee Shops', description: 'Modifier speed, bean yields & loyalty.', href: '#industry-solutions', industryId: 'coffee-shops', icon: <Coffee className="w-4 h-4" /> },
      { label: 'Restaurants', description: 'Floor plans, KDS routing & dish margins.', href: '#industry-solutions', industryId: 'restaurants', icon: <UtensilsCrossed className="w-4 h-4" /> },
      { label: 'Bakery & Pastry', description: 'Batch scaling, shelf life & waste logs.', href: '#industry-solutions', industryId: 'bakery-pastry', icon: <Croissant className="w-4 h-4" /> },
      { label: 'Cloud Kitchens', description: 'Multi-brand order & dispatch hubs.', href: '#industry-solutions', industryId: 'cloud-kitchen', icon: <ChefHat className="w-4 h-4" /> },
      { label: 'Catering', description: 'Scheduled production & bulk costing.', href: '#industry-solutions', industryId: 'catering', icon: <Package className="w-4 h-4" /> },
      { label: 'Multi-Outlet Groups', description: 'Centralized HQ & outlet delegation.', href: '#industry-solutions', industryId: 'multi-outlet', icon: <Store className="w-4 h-4" /> },
      { label: 'Franchise Networks', description: 'SOP audits, royalties & segregation.', href: '#industry-solutions', industryId: 'franchise-networks', icon: <Network className="w-4 h-4" /> },
      { label: 'Enterprise Organizations', description: 'Custom entitlements & governance.', href: '#industry-solutions', industryId: 'enterprise-hospitality', icon: <Globe2 className="w-4 h-4" /> },
    ],
  },
  {
    id: 'architecture',
    label: 'Architecture',
    eyebrow: 'Enterprise Engineering Principles',
    headline: 'Multi-tenant isolation, backend authority, and auditability by design.',
    highlightCta: { label: 'Review Security & Governance', href: '#security-governance' },
    items: [
      { label: 'Platform Architecture', description: 'Modular domain boundaries & shared services.', href: '#platform-architecture', icon: <Blocks className="w-4 h-4" /> },
      { label: 'Security', description: 'Privileged MFA, sessions & immutable audit trails.', href: '#security-governance', icon: <ShieldCheck className="w-4 h-4" /> },
      { label: 'Multi-Tenant Structure', description: 'Tenant, brand, region & outlet scoping.', href: '#platform-architecture', icon: <Building2 className="w-4 h-4" /> },
      { label: 'Feature Entitlements', description: 'Entitlement-before-permission server evaluation.', href: '#platform-architecture', icon: <Lock className="w-4 h-4" /> },
      { label: 'Automation', description: 'Dynamic shift, workflow, navigation & form builders.', href: '#dynamic-builders', icon: <Workflow className="w-4 h-4" /> },
      { label: 'Integrations', description: 'Transparent integration readiness directory.', href: '#integrations', icon: <Network className="w-4 h-4" /> },
    ],
  },
  {
    id: 'resources',
    label: 'Resources',
    eyebrow: 'Discovery & Governance',
    headline: 'Everything technical and commercial teams need to evaluate KOJI.',
    highlightCta: { label: 'Ask KOJI Buddy', href: '#koji-buddy' },
    items: [
      { label: 'KOJI Buddy Guide', description: 'Interactive capability recommender for your outlets.', href: '#koji-buddy', icon: <Sparkles className="w-4 h-4" /> },
      { label: 'Operational Workflows', description: 'Visual architecture across six connected lifecycles.', href: '#operational-workflows', icon: <Workflow className="w-4 h-4" /> },
      { label: 'Scope Estimator', description: 'Build a personalized modular configuration summary.', href: '#scope-estimator', icon: <Scale className="w-4 h-4" /> },
      { label: 'Frequently Asked Questions', description: 'Clear answers on entitlements, R&D, and pricing.', href: '#faq', icon: <BookOpen className="w-4 h-4" /> },
    ],
  },
];

interface MarketingHeaderProps {
  onOpenSignIn: () => void;
  onSelectModuleCategory?: (cat: ModuleCategoryId) => void;
  onSelectIndustry?: (id: string) => void;
}

export function MarketingHeader({
  onOpenSignIn,
  onSelectModuleCategory,
  onSelectIndustry,
}: MarketingHeaderProps) {
  const { isDark, toggleTheme } = useMarketingTheme();
  const [scrolled, setScrolled] = useState(false);
  const [openMenu, setOpenMenu] = useState<MegaMenuGroup['id'] | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<string | null>('platform');
  const closeTimerRef = useRef<number | null>(null);
  const hoverOpenedAtRef = useRef<number>(0);
  const headerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const scheduleClose = () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => setOpenMenu(null), 160);
  };

  const cancelClose = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const navigateToItem = (item: MegaMenuItem) => {
    if (item.moduleCategory && onSelectModuleCategory) {
      onSelectModuleCategory(item.moduleCategory);
    }
    if (item.industryId && onSelectIndustry) {
      onSelectIndustry(item.industryId);
    }
    setOpenMenu(null);
    setMobileOpen(false);
    const el = document.querySelector(item.href);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const scrollToSection = (href: string) => {
    setOpenMenu(null);
    setMobileOpen(false);
    const el = document.querySelector(href);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const activeGroup = MEGA_MENUS.find((m) => m.id === openMenu) || null;

  return (
    <header
      ref={headerRef}
      className="fixed top-0 inset-x-0 z-50 px-3 sm:px-6 pt-3 sm:pt-4 pointer-events-none"
    >
      <div className="max-w-7xl mx-auto pointer-events-auto relative">
        <nav
          aria-label="Primary navigation"
          className={`flex items-center justify-between gap-3 rounded-2xl px-4 sm:px-5 transition-all duration-300 ${
            scrolled ? 'km-glass-header-scrolled py-2.5' : 'km-glass-header py-3'
          }`}
        >
          {/* LEFT: KOJI Symbol & Wordmark */}
          <a
            href="#hero"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('#hero');
            }}
            className="flex items-center gap-2.5 shrink-0 rounded-lg focus-visible:outline-none"
            aria-label="KOJI Home"
          >
            <KojiSaasWordmark dark={isDark} heightPx={22} />
          </a>

          {/* CENTER: Desktop Mega-Menu Triggers */}
          <div className="hidden lg:flex items-center gap-0.5">
            {(['platform', 'modules', 'rnd', 'solutions', 'architecture'] as const).map((id) => {
              const group = MEGA_MENUS.find((m) => m.id === id)!;
              const isActive = openMenu === id;
              return (
                <button
                  key={id}
                  type="button"
                  onMouseEnter={() => {
                    cancelClose();
                    if (openMenu !== id) {
                      hoverOpenedAtRef.current = Date.now();
                      setOpenMenu(id);
                    }
                  }}
                  onMouseLeave={scheduleClose}
                  onClick={() => {
                    cancelClose();
                    if (openMenu === id && Date.now() - hoverOpenedAtRef.current < 320) {
                      return;
                    }
                    setOpenMenu((prev) => (prev === id ? null : id));
                  }}
                  aria-expanded={isActive}
                  aria-haspopup="true"
                  className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--km-brand-soft)] text-[var(--km-brand)]'
                      : 'text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)] hover:bg-[var(--km-surface-subtle)]'
                  }`}
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      isActive ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => scrollToSection('#pricing')}
              onMouseEnter={() => setOpenMenu(null)}
              className="px-2.5 py-2 rounded-xl text-[13px] font-medium whitespace-nowrap shrink-0 text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)] hover:bg-[var(--km-surface-subtle)] transition-colors cursor-pointer"
            >
              Pricing
            </button>

            <a
              href="/discover"
              onMouseEnter={() => setOpenMenu(null)}
              className="px-2.5 py-2 rounded-xl text-[13px] font-medium whitespace-nowrap shrink-0 text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)] hover:bg-[var(--km-surface-subtle)] transition-colors"
            >
              Explore Stores
            </a>

            <button
              type="button"
              onMouseEnter={() => {
                cancelClose();
                if (openMenu !== 'resources') {
                  hoverOpenedAtRef.current = Date.now();
                  setOpenMenu('resources');
                }
              }}
              onMouseLeave={scheduleClose}
              onClick={() => {
                cancelClose();
                if (openMenu === 'resources' && Date.now() - hoverOpenedAtRef.current < 320) {
                  return;
                }
                setOpenMenu((prev) => (prev === 'resources' ? null : 'resources'));
              }}
              aria-expanded={openMenu === 'resources'}
              aria-haspopup="true"
              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                openMenu === 'resources'
                  ? 'bg-[var(--km-brand-soft)] text-[var(--km-brand)]'
                  : 'text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)] hover:bg-[var(--km-surface-subtle)]'
              }`}
            >
              <span>Resources</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  openMenu === 'resources' ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* RIGHT: Theme Switcher + Sign In + Request Demo */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="w-9 h-9 rounded-xl border border-[var(--km-border)] bg-[var(--km-surface)] hover:bg-[var(--km-surface-subtle)] text-[var(--km-ink)] flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-[#F2763A]" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenSignIn}
              className="hidden sm:inline-flex items-center px-3.5 h-9 rounded-xl text-[13px] font-semibold text-[var(--km-ink)] hover:bg-[var(--km-surface-subtle)] border border-transparent hover:border-[var(--km-border)] transition-colors cursor-pointer"
            >
              Sign In
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('#request-demo')}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 h-9 rounded-xl text-[13px] font-semibold km-btn-primary cursor-pointer"
            >
              <span>Request Demo</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded-xl border border-[var(--km-border)] bg-[var(--km-surface)] text-[var(--km-ink)] flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </nav>

        {/* Desktop Mega Menu Panel */}
        <AnimatePresence>
          {activeGroup && (
            <motion.div
              key={activeGroup.id}
              initial={{ opacity: 0, y: 8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.99 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              onMouseEnter={cancelClose}
              onMouseLeave={scheduleClose}
              className="hidden lg:block absolute left-0 right-0 mt-2.5 rounded-2xl km-glass-panel p-6 overflow-hidden"
            >
              <div className="grid grid-cols-12 gap-6">
                <div className="col-span-4 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-5 flex flex-col justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--km-brand)]">
                      {activeGroup.eyebrow}
                    </p>
                    <h3 className="km-display text-lg font-bold text-[var(--km-ink)] mt-2 leading-snug">
                      {activeGroup.headline}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => scrollToSection(activeGroup.highlightCta.href)}
                    className="mt-6 inline-flex items-center gap-2 text-xs font-semibold text-[var(--km-brand)] hover:underline cursor-pointer"
                  >
                    <span>{activeGroup.highlightCta.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div
                  className={`col-span-8 grid gap-2 ${
                    activeGroup.items.length > 6 ? 'grid-cols-2' : 'grid-cols-2'
                  }`}
                >
                  {activeGroup.items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => navigateToItem(item)}
                      className="group flex items-start gap-3 p-3 rounded-xl text-left hover:bg-[var(--km-surface-subtle)] border border-transparent hover:border-[var(--km-border)] transition-all cursor-pointer"
                    >
                      <span className="w-8 h-8 rounded-lg bg-[var(--km-brand-soft)] text-[var(--km-brand)] flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                        {item.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[var(--km-ink)] group-hover:text-[var(--km-brand)] transition-colors">
                          {item.label}
                        </p>
                        <p className="text-[12px] text-[var(--km-ink-secondary)] mt-0.5 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Smartphone Full-Screen Nested Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 lg:hidden pointer-events-auto bg-[var(--km-canvas)] flex flex-col"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--km-border)]">
              <KojiSaasWordmark dark={isDark} heightPx={22} />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label="Toggle color theme"
                  className="w-10 h-10 rounded-xl border border-[var(--km-border)] bg-[var(--km-surface)] flex items-center justify-center"
                >
                  {isDark ? <Sun className="w-4 h-4 text-[#F2763A]" /> : <Moon className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="w-10 h-10 rounded-xl border border-[var(--km-border)] bg-[var(--km-surface)] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2">
              {MEGA_MENUS.map((group) => {
                const expanded = mobileExpanded === group.id;
                return (
                  <div
                    key={group.id}
                    className="rounded-2xl border border-[var(--km-border)] bg-[var(--km-surface)] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setMobileExpanded(expanded ? null : group.id)}
                      className="w-full flex items-center justify-between px-4 py-3.5 text-left font-semibold text-sm text-[var(--km-ink)]"
                    >
                      <span>{group.label}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[var(--km-ink-muted)] transition-transform ${
                          expanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden border-t border-[var(--km-border)]"
                        >
                          <div className="p-2 space-y-1">
                            {group.items.map((item) => (
                              <button
                                key={item.label}
                                type="button"
                                onClick={() => navigateToItem(item)}
                                className="w-full flex items-center gap-3 p-3 rounded-xl text-left hover:bg-[var(--km-surface-subtle)]"
                              >
                                <span className="w-8 h-8 rounded-lg bg-[var(--km-brand-soft)] text-[var(--km-brand)] flex items-center justify-center shrink-0">
                                  {item.icon}
                                </span>
                                <div>
                                  <p className="text-sm font-semibold text-[var(--km-ink)]">{item.label}</p>
                                  <p className="text-xs text-[var(--km-ink-secondary)]">{item.description}</p>
                                </div>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => scrollToSection('#pricing')}
                className="w-full text-left px-4 py-3.5 rounded-2xl border border-[var(--km-border)] bg-[var(--km-surface)] font-semibold text-sm text-[var(--km-ink)]"
              >
                Pricing & Scope Estimator
              </button>
            </div>

            <div className="p-5 border-t border-[var(--km-border)] bg-[var(--km-surface)] grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenSignIn();
                }}
                className="h-12 rounded-xl km-btn-secondary font-semibold text-sm"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('#request-demo')}
                className="h-12 rounded-xl km-btn-primary font-semibold text-sm"
              >
                Request Demo
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
