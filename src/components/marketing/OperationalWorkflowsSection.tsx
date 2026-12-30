import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { OPERATIONAL_WORKFLOWS } from './marketingData';

export function OperationalWorkflowsSection() {
  const [selectedId, setSelectedId] = useState(OPERATIONAL_WORKFLOWS[0].id);
  const active = OPERATIONAL_WORKFLOWS.find((w) => w.id === selectedId) || OPERATIONAL_WORKFLOWS[0];

  return (
    <section id="operational-workflows" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="max-w-3xl mb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
            Connected Operational Lifecycles
          </p>
          <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
            Six end-to-end workflows moving seamlessly across domains.
          </h2>
          <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] mt-3 leading-relaxed">
            In disconnected software stacks, data stops at every handoff. In KOJI, every operational
            event flows through typed contracts and auditable state transitions.
          </p>
        </div>

        {/* Workflow Selector Pills */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-8">
          {OPERATIONAL_WORKFLOWS.map((wf) => {
            const isSelected = wf.id === active.id;
            return (
              <button
                key={wf.id}
                type="button"
                onClick={() => setSelectedId(wf.id)}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--km-brand-soft)] border-[var(--km-brand)] shadow-xs'
                    : 'bg-[var(--km-surface)] border-[var(--km-border)] hover:border-[var(--km-border-strong)]'
                }`}
              >
                <p className={`text-sm font-bold ${isSelected ? 'text-[var(--km-brand)]' : 'text-[var(--km-ink)]'}`}>
                  {wf.title}
                </p>
                <p className="text-xs text-[var(--km-ink-secondary)] mt-1 line-clamp-2">
                  {wf.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* Animated Architecture Flow Diagram */}
        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="rounded-3xl km-surface p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--km-border)]">
              <div>
                <h3 className="km-display text-xl sm:text-2xl font-bold text-[var(--km-ink)]">
                  {active.title}
                </h3>
                <p className="text-sm text-[var(--km-ink-secondary)] mt-1">{active.subtitle}</p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-xs font-semibold text-[var(--km-ink-secondary)]">
                4 Connected Stages
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 relative">
              {active.steps.map((step, i) => (
                <motion.div
                  key={step.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: i * 0.06 }}
                  className="relative rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="km-tabular w-7 h-7 rounded-lg bg-[#E85B19] text-white text-xs font-bold flex items-center justify-center">
                        0{i + 1}
                      </span>
                      {i < active.steps.length - 1 && (
                        <ArrowRight className="hidden md:block w-4 h-4 text-[var(--km-brand)]" />
                      )}
                    </div>
                    <p className="text-sm font-bold text-[var(--km-ink)]">{step.label}</p>
                    <p className="text-xs text-[var(--km-ink-secondary)] mt-1.5 leading-relaxed">
                      {step.detail}
                    </p>
                  </div>
                  <p className="mt-4 pt-2.5 border-t border-[var(--km-border)] text-[11px] font-semibold text-[var(--km-brand)]">
                    {step.module}
                  </p>
                </motion.div>
              ))}
            </div>

            <div className="rounded-2xl bg-[var(--km-brand-soft)] border border-[var(--km-brand-soft-border)] px-4 py-3.5 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[var(--km-brand)] shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm text-[var(--km-ink)]">
                <strong className="font-semibold">Architectural Safeguard:</strong> {active.safeguard}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
