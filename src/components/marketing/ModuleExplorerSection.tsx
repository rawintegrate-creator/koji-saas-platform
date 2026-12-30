import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, CheckCircle2, GitBranch, Search } from 'lucide-react';
import {
  CANONICAL_MODULES,
  MODULE_CATEGORIES,
  type CanonicalModuleItem,
  type DeviceExperienceId,
  type ModuleCategoryId,
} from './marketingData';

interface ModuleExplorerSectionProps {
  activeCategory: ModuleCategoryId;
  onCategoryChange: (cat: ModuleCategoryId) => void;
  onInspectExperience: (exp: DeviceExperienceId) => void;
  onAddModuleToEstimator: (moduleName: string) => void;
}

export function ModuleExplorerSection({
  activeCategory,
  onCategoryChange,
  onInspectExperience,
  onAddModuleToEstimator,
}: ModuleExplorerSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string>(CANONICAL_MODULES[0].key);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CANONICAL_MODULES.filter((m) => {
      const catMatch = activeCategory === 'all' || m.category === activeCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.number.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        m.key.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, searchQuery]);

  const activeModule: CanonicalModuleItem =
    filteredModules.find((m) => m.key === selectedKey) ||
    filteredModules[0] ||
    CANONICAL_MODULES[0];

  return (
    <section id="module-explorer" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
              Canonical Product Taxonomy · {CANONICAL_MODULES.length} Module Groups
            </p>
            <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
              Every operational capability, modularly structured.
            </h2>
            <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] mt-3 leading-relaxed">
              Explore all {CANONICAL_MODULES.length} canonical module groups defined in the KOJI
              platform architecture. Filter by operational domain, inspect relationships, or add
              capabilities directly to your scope configuration.
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-[var(--km-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search 35 modules (e.g. POS, Payroll, R&D)..."
              aria-label="Search KOJI modules"
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[var(--km-surface)] border border-[var(--km-border)] text-sm text-[var(--km-ink)] placeholder:text-[var(--km-ink-muted)] focus:border-[#E85B19] focus:outline-none"
            />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-2 mb-8">
          {MODULE_CATEGORIES.map((cat) => {
            const count =
              cat.id === 'all'
                ? CANONICAL_MODULES.length
                : CANONICAL_MODULES.filter((m) => m.category === cat.id).length;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onCategoryChange(cat.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E85B19] border-[#E85B19] text-white'
                    : 'bg-[var(--km-surface)] border-[var(--km-border)] text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)]'
                }`}
              >
                <span>{cat.label}</span>
                <span
                  className={`km-tabular px-1.5 py-0.5 rounded-md text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-[var(--km-surface-subtle)] text-[var(--km-ink-muted)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Master-Detail Explorer (Clean, No Endless Wall of Identical Cards) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Module Index */}
          <div className="lg:col-span-5 rounded-2xl km-surface overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--km-border)] bg-[var(--km-surface-subtle)] flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--km-ink)]">
                Showing {filteredModules.length} of {CANONICAL_MODULES.length} module groups
              </span>
              <span className="text-[var(--km-ink-muted)]">Select to inspect</span>
            </div>
            <div className="max-h-[520px] overflow-y-auto divide-y divide-[var(--km-border)]">
              {filteredModules.length === 0 ? (
                <div className="p-8 text-center text-sm text-[var(--km-ink-secondary)]">
                  No modules match “{searchQuery}”. Clear the search filter to browse all 35 groups.
                </div>
              ) : (
                filteredModules.map((mod) => {
                  const selected = mod.key === activeModule.key;
                  return (
                    <button
                      key={mod.key}
                      type="button"
                      onClick={() => setSelectedKey(mod.key)}
                      className={`w-full flex items-center gap-3.5 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--km-brand-soft)]'
                          : 'hover:bg-[var(--km-surface-subtle)]'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-xl bg-[var(--km-surface)] border border-[var(--km-border)] flex items-center justify-center shrink-0 p-1.5">
                        <img src={mod.iconAsset} alt="" className="w-5 h-5 object-contain" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="km-tabular text-[11px] font-bold text-[var(--km-brand)]">
                            {mod.number}
                          </span>
                          <span className="text-sm font-semibold text-[var(--km-ink)] truncate">
                            {mod.name}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--km-ink-secondary)] truncate mt-0.5">
                          {mod.summary}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Module Detail Inspector */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeModule.key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="rounded-3xl km-surface p-6 sm:p-8 space-y-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[var(--km-border)]">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-[var(--km-brand-soft)] border border-[var(--km-brand-soft-border)] flex items-center justify-center p-2.5 shrink-0">
                      <img
                        src={activeModule.iconAsset}
                        alt={`${activeModule.name} icon`}
                        className="w-8 h-8 object-contain"
                      />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="km-tabular px-2 py-0.5 rounded-md bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-xs font-bold">
                          Module {activeModule.number}
                        </span>
                        <span className="font-mono text-xs text-[var(--km-ink-muted)]">
                          {activeModule.key}
                        </span>
                      </div>
                      <h3 className="km-display text-2xl font-extrabold text-[var(--km-ink)] mt-1">
                        {activeModule.name}
                      </h3>
                    </div>
                  </div>
                </div>

                <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] leading-relaxed">
                  {activeModule.summary}
                </p>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--km-ink-muted)] mb-3">
                    Core Capabilities
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeModule.capabilities.map((cap) => (
                      <div
                        key={cap}
                        className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-xs sm:text-sm text-[var(--km-ink)]"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[var(--km-brand)] shrink-0 mt-0.5" />
                        <span>{cap}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--km-ink-muted)] flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-[var(--km-brand)]" />
                      Connected Modules
                    </h4>
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {activeModule.relationships.map((rel) => (
                        <span
                          key={rel}
                          className="px-2.5 py-1 rounded-lg bg-[var(--km-surface)] border border-[var(--km-border)] text-xs font-medium text-[var(--km-ink)]"
                        >
                          {rel}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--km-ink-muted)]">
                      Operational Use Case
                    </h4>
                    <p className="text-xs sm:text-sm text-[var(--km-ink-secondary)] mt-2 leading-relaxed">
                      {activeModule.useCase}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onInspectExperience(activeModule.previewExperience)}
                    className="inline-flex items-center gap-2 px-5 h-11 rounded-xl text-xs sm:text-sm font-semibold km-btn-primary cursor-pointer"
                  >
                    <span>Inspect Module Interface</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddModuleToEstimator(activeModule.name)}
                    className="inline-flex items-center gap-2 px-4 h-11 rounded-xl text-xs sm:text-sm font-semibold km-btn-secondary cursor-pointer"
                  >
                    <span>Include in Scope Estimator</span>
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
