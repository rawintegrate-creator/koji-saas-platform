import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Layers,
  Lock,
  Monitor,
  ShieldCheck,
  Store,
} from 'lucide-react';

interface MarketingHeroProps {
  onOpenSignIn: () => void;
  onJumpTo: (selector: string) => void;
}

type HeroPreviewTab = 'hq' | 'pos' | 'rnd';

const HERO_TABS: { id: HeroPreviewTab; label: string; icon: React.ReactNode }[] = [
  { id: 'hq', label: 'Multi-Outlet HQ', icon: <Monitor className="w-3.5 h-3.5" /> },
  { id: 'pos', label: 'POS & KDS Flow', icon: <Store className="w-3.5 h-3.5" /> },
  { id: 'rnd', label: 'KOJI R&D Studio', icon: <FlaskConical className="w-3.5 h-3.5" /> },
];

export function MarketingHero({ onOpenSignIn, onJumpTo }: MarketingHeroProps) {
  const [activeTab, setActiveTab] = useState<HeroPreviewTab>('hq');

  return (
    <section id="hero" className="relative pt-28 sm:pt-36 pb-16 sm:pb-24 overflow-hidden">
      {/* Subtle architectural radial glow — restrained, never garish */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[920px] h-[420px] rounded-full opacity-[0.14] blur-3xl"
        style={{
          background: 'radial-gradient(circle, #E85B19 0%, transparent 70%)',
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* LEFT: Editorial Typography & Conversion Actions */}
          <div className="lg:col-span-6 space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[var(--km-brand-soft-border)] bg-[var(--km-brand-soft)]"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#E85B19]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--km-brand)]">
                RAW DIGITAL TECH · F&B &amp; Hospitality Operating System
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.06 }}
              className="km-display text-4xl sm:text-5xl xl:text-[56px] font-extrabold text-[var(--km-ink)] leading-[1.05]"
            >
              ONE PLATFORM.{' '}
              <span className="text-[var(--km-brand)]">EVERY OPERATION.</span>{' '}
              COMPLETE BUSINESS CONTROL.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.12 }}
              className="text-base sm:text-lg text-[var(--km-ink-secondary)] leading-relaxed max-w-xl"
            >
              An integrated operating system for food and hospitality businesses — connecting
              sales, inventory, people, finance, customer experiences, research, and intelligent
              operations.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.18 }}
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <button
                type="button"
                onClick={() => onJumpTo('#request-demo')}
                className="inline-flex items-center gap-2 px-6 h-12 rounded-xl text-sm font-semibold km-btn-primary cursor-pointer"
              >
                <span>Request a Demo</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onJumpTo('#platform-overview')}
                className="inline-flex items-center gap-2 px-5 h-12 rounded-xl text-sm font-semibold km-btn-secondary cursor-pointer"
              >
                <span>Explore the Platform</span>
              </button>

              <button
                type="button"
                onClick={onOpenSignIn}
                className="inline-flex items-center gap-1.5 px-4 h-12 rounded-xl text-sm font-semibold text-[var(--km-ink-secondary)] hover:text-[var(--km-brand)] transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Sign In to Workspace</span>
              </button>
            </motion.div>

            {/* Architectural Proof Points (No Fake Statistics) */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.26 }}
              className="grid grid-cols-3 gap-4 pt-4 border-t border-[var(--km-border)] max-w-lg"
            >
              <div>
                <p className="km-display km-tabular text-xl sm:text-2xl font-bold text-[var(--km-ink)]">
                  35
                </p>
                <p className="text-xs text-[var(--km-ink-secondary)] mt-0.5">
                  Canonical module groups
                </p>
              </div>
              <div>
                <p className="km-display km-tabular text-xl sm:text-2xl font-bold text-[var(--km-ink)]">
                  5 + 1
                </p>
                <p className="text-xs text-[var(--km-ink-secondary)] mt-0.5">
                  Experiences &amp; R&amp;D Studio
                </p>
              </div>
              <div>
                <p className="km-display text-xl sm:text-2xl font-bold text-[var(--km-ink)]">
                  Modular
                </p>
                <p className="text-xs text-[var(--km-ink-secondary)] mt-0.5">
                  Start small, scale anytime
                </p>
              </div>
            </motion.div>
          </div>

          {/* RIGHT: Editorial Photography + Layered Floating Glass Interactive Product Command */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.56, delay: 0.14 }}
            className="lg:col-span-6 relative"
          >
            {/* Background Real Photography Card */}
            <div className="relative rounded-3xl overflow-hidden border border-[var(--km-border)] shadow-2xl">
              <img
                src="/assets/photography/hero-hospitality-ops.jpg"
                alt="Modern hospitality and specialty coffee counter operations"
                className="w-full h-[260px] sm:h-[310px] object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#101214]/85 via-[#101214]/25 to-transparent" />
              <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#F2763A]" />
                  Multi-Tenant Isolation · RBAC Enforced
                </span>
                <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[10px] font-medium text-white/85">
                  Illustrative Sample Data
                </span>
              </div>
              <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between text-white">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.14em] text-white/75 font-semibold">
                    RUN SMARTER. OPERATE BETTER. GROW BIGGER.
                  </p>
                  <p className="km-display text-lg font-bold mt-0.5">
                    Connected Front-of-House, Back Office &amp; R&amp;D
                  </p>
                </div>
              </div>
            </div>

            {/* Interactive Floating Enterprise Preview Panel */}
            <div className="-mt-6 mx-2 sm:mx-4 relative z-20 rounded-2xl km-glass-panel p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--km-border)]">
                <div className="flex items-center gap-1.5 bg-[var(--km-surface-subtle)] p-1 rounded-xl border border-[var(--km-border)]">
                  {HERO_TABS.map((tab) => {
                    const selected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'text-white'
                            : 'text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)]'
                        }`}
                      >
                        {selected && (
                          <motion.span
                            layoutId="hero-preview-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-lg bg-[#E85B19]"
                          />
                        )}
                        <span className="relative z-10 flex items-center gap-1.5">
                          {tab.icon}
                          <span>{tab.label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-[10px] font-medium text-[var(--km-ink-muted)]">
                  Illustrative Sample Data — Not a Live Customer Environment
                </span>
              </div>

              <AnimatePresence mode="wait">
                {activeTab === 'hq' && (
                  <motion.div
                    key="hq"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="pt-4 space-y-3"
                  >
                    <div className="grid grid-cols-3 gap-2.5">
                      {[
                        { label: 'Active Outlets', value: '6 / 6', status: 'All Synced' },
                        { label: 'Shift Handovers', value: '12 Logged', status: 'Verified' },
                        { label: 'Stock Alerts', value: '3 Items', status: 'PR Drafted' },
                      ].map((kpi) => (
                        <div
                          key={kpi.label}
                          className="rounded-xl bg-[var(--km-surface)] border border-[var(--km-border)] p-3"
                        >
                          <p className="text-[11px] text-[var(--km-ink-muted)]">{kpi.label}</p>
                          <p className="km-tabular text-sm sm:text-base font-bold text-[var(--km-ink)] mt-1">
                            {kpi.value}
                          </p>
                          <p className="text-[10px] font-semibold text-[var(--km-brand)] mt-0.5">
                            {kpi.status}
                          </p>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-xl bg-[var(--km-surface)] border border-[var(--km-border)] p-3 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 text-[var(--km-ink-secondary)]">
                        <Layers className="w-4 h-4 text-[var(--km-brand)]" />
                        <span>Sample Tenant: Meridian Hospitality Group · Role: HQ Director</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[var(--km-brand-soft)] text-[var(--km-brand)] font-semibold text-[10px]">
                        Scoped RBAC
                      </span>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'pos' && (
                  <motion.div
                    key="pos"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="pt-4 grid grid-cols-2 gap-3"
                  >
                    <div className="rounded-xl bg-[var(--km-surface)] border border-[var(--km-border)] p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[var(--km-ink)]">
                          Terminal #02 · Dine-In
                        </span>
                        <span className="text-[10px] font-semibold text-[var(--km-success)]">
                          Session Open
                        </span>
                      </div>
                      <div className="space-y-1.5 text-[11px] text-[var(--km-ink-secondary)]">
                        <div className="flex justify-between">
                          <span>1x Oat Flat White (Hot)</span>
                          <span className="km-tabular font-semibold text-[var(--km-ink)]">Bar</span>
                        </div>
                        <div className="flex justify-between">
                          <span>1x Sourdough Egg Brioche</span>
                          <span className="km-tabular font-semibold text-[var(--km-ink)]">Kitchen</span>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl bg-[var(--km-surface)] border border-[var(--km-border)] p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[var(--km-ink)]">
                          KDS Ticket #1048
                        </span>
                        <span className="km-tabular text-[10px] font-semibold text-[var(--km-brand)]">
                          03:14 Prep
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--km-ink-secondary)]">
                        Auto-routed to Espresso Station &amp; Hot Pass with allergen flags attached.
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--km-success)]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Idempotent Order State Synced</span>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'rnd' && (
                  <motion.div
                    key="rnd"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="pt-4 space-y-2.5"
                  >
                    <div className="rounded-xl bg-[var(--km-surface)] border border-[var(--km-border)] p-3 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-[var(--km-ink)]">
                          RND-204 · Smoked Yuzu Espresso Tonic (v2.4)
                        </p>
                        <p className="text-[11px] text-[var(--km-ink-secondary)] mt-0.5">
                          Stage: Sensory Review &amp; HPP Validation · Isolated from Live Stock
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-[11px] font-semibold">
                        Awaiting QA Sign-off
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <div className="rounded-lg bg-[var(--km-surface-subtle)] px-2.5 py-2">
                        <span className="text-[var(--km-ink-muted)] block">Sensory Avg</span>
                        <span className="km-tabular font-bold text-[var(--km-ink)]">4.7 / 5.0</span>
                      </div>
                      <div className="rounded-lg bg-[var(--km-surface-subtle)] px-2.5 py-2">
                        <span className="text-[var(--km-ink-muted)] block">Yield Factor</span>
                        <span className="km-tabular font-bold text-[var(--km-ink)]">94.2%</span>
                      </div>
                      <div className="rounded-lg bg-[var(--km-surface-subtle)] px-2.5 py-2">
                        <span className="text-[var(--km-ink-muted)] block">Stock Impact</span>
                        <span className="font-bold text-[var(--km-success)]">Protected (0)</span>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
