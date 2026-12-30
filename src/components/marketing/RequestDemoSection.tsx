import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { submitMarketingLead, type MarketingLeadResponse } from '../../services/platformService';
import type { ScopeEstimatorSummary } from './PricingEstimatorSection';
import type { LegalDocKey } from './marketingData';

interface RequestDemoSectionProps {
  appliedScope: ScopeEstimatorSummary | null;
  onOpenLegal: (doc: LegalDocKey) => void;
}

const INDUSTRY_CHOICES = [
  'Coffee Shop & Specialty Cafe',
  'Restaurant & Casual Dining',
  'Bakery & Pastry',
  'Cloud Kitchen',
  'Catering & Food Production',
  'Central Kitchen & Commissary',
  'Multi-Outlet Hospitality Group',
  'Multi-Brand Organization',
  'Franchise Network',
  'Enterprise Hospitality',
];

const MODULE_CHOICES = [
  'POS & Cashier',
  'Self Ordering',
  'Kitchen Display System (KDS)',
  'Menu Management',
  'Inventory & Procurement',
  'Central Kitchen & Warehouse',
  'Dynamic Shift Builder & Attendance',
  'Payroll & HR Discipline',
  'Finance & Accounting',
  'CRM, Loyalty & Storefront',
  'KOJI R&D Studio',
  'Franchise & Enterprise API',
];

export function RequestDemoSection({ appliedScope, onOpenLegal }: RequestDemoSectionProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fullName, setFullName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [industry, setIndustry] = useState(INDUSTRY_CHOICES[0]);
  const [outlets, setOutlets] = useState(1);
  const [brands, setBrands] = useState(1);
  const [requiredModules, setRequiredModules] = useState<string[]>([
    'POS & Cashier',
    'Menu Management',
    'Inventory & Procurement',
  ]);
  const [operationalChallenges, setOperationalChallenges] = useState('');
  const [consultationMethod, setConsultationMethod] = useState<
    'video_call' | 'email_proposal' | 'guided_sandbox' | 'on_site_briefing'
  >('video_call');
  const [recommendedTrack, setRecommendedTrack] = useState<'STARTER' | 'GROWTH' | 'SCALE' | 'ENTERPRISE'>('GROWTH');
  const [privacyConsent, setPrivacyConsent] = useState(false);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<MarketingLeadResponse | null>(null);

  useEffect(() => {
    if (!appliedScope) return;
    setIndustry(appliedScope.industry);
    setOutlets(appliedScope.outlets);
    setBrands(appliedScope.brands);
    setRecommendedTrack(appliedScope.recommendedTrack);
    setRequiredModules(
      Array.from(new Set([...appliedScope.recommendedModules, ...appliedScope.additionalCapabilities]))
    );
    setConfirmation(null);
  }, [appliedScope]);

  const toggleModule = (mod: string) => {
    setRequiredModules((prev) => (prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]));
  };

  const goNext = () => {
    setValidationError(null);
    if (step === 1) {
      if (fullName.trim().length < 2) {
        setValidationError('Please enter your full name.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail.trim())) {
        setValidationError('Please enter a valid work email address.');
        return;
      }
      if (businessName.trim().length < 2) {
        setValidationError('Please enter your business or organization name.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (requiredModules.length === 0) {
        setValidationError('Select at least one operational module of interest.');
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      goNext();
      return;
    }
    setValidationError(null);
    if (!privacyConsent) {
      setValidationError('Please confirm your privacy consent before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      const response = await submitMarketingLead({
        fullName: fullName.trim(),
        workEmail: workEmail.trim(),
        businessName: businessName.trim(),
        industry,
        outlets,
        brands,
        requiredModules,
        operationalChallenges: operationalChallenges.trim(),
        consultationMethod,
        recommendedTrack,
        privacyConsent,
        source: appliedScope ? 'scope-estimator-workflow' : 'marketing-demo-form',
      });
      setConfirmation(response);
    } catch (err) {
      setValidationError(
        err instanceof Error
          ? err.message
          : 'Unable to submit your request to the platform backend. Please verify your connection and retry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="request-demo" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
            Consultation &amp; Tailored Proposal
          </p>
          <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
            Request a tailored KOJI demonstration.
          </h2>
          <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] mt-3">
            Share your operational structure and required capabilities. Every submission is recorded
            directly by the KOJI platform backend so RAW DIGITAL TECH can prepare an accurate
            walkthrough and modular proposal.
          </p>
        </div>

        <div className="rounded-3xl km-surface p-6 sm:p-8 lg:p-10">
          {confirmation ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="py-6 text-center space-y-5 max-w-lg mx-auto"
            >
              <div className="w-14 h-14 rounded-2xl bg-[var(--km-brand-soft)] text-[var(--km-brand)] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-success)]">
                  Consultation Request Confirmed
                </p>
                <h3 className="km-display text-2xl font-extrabold text-[var(--km-ink)] mt-1">
                  Thank you, {fullName}.
                </h3>
                <p className="text-sm text-[var(--km-ink-secondary)] mt-2 leading-relaxed">
                  Your inquiry for <strong className="text-[var(--km-ink)]">{businessName}</strong>{' '}
                  ({outlets} {outlets === 1 ? 'outlet' : 'outlets'}, {recommendedTrack} track) has
                  been stored securely for follow-up by RAW DIGITAL TECH.
                </p>
              </div>
              <div className="rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-4 text-xs space-y-1.5 text-left">
                <div className="flex justify-between">
                  <span className="text-[var(--km-ink-muted)]">Reference ID</span>
                  <span className="font-mono font-bold text-[var(--km-ink)]">{confirmation.leadId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--km-ink-muted)]">Recorded Timestamp</span>
                  <span className="km-tabular text-[var(--km-ink)]">
                    {new Date(confirmation.receivedAt).toLocaleString('en-US', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--km-ink-muted)]">Selected Modules</span>
                  <span className="km-tabular font-semibold text-[var(--km-brand)]">
                    {requiredModules.length} capabilities
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmation(null);
                  setStep(1);
                }}
                className="px-5 h-11 rounded-xl km-btn-secondary text-xs font-semibold cursor-pointer"
              >
                Submit Another Inquiry
              </button>
            </motion.div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
              {/* Step Progression Header */}
              <div className="grid grid-cols-3 gap-2 pb-6 border-b border-[var(--km-border)]">
                {[
                  { n: 1 as const, label: 'Business Profile' },
                  { n: 2 as const, label: 'Modules & Challenges' },
                  { n: 3 as const, label: 'Review & Submit' },
                ].map((s) => (
                  <button
                    key={s.n}
                    type="button"
                    onClick={() => {
                      if (s.n < step) setStep(s.n);
                    }}
                    className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-colors ${
                      step === s.n
                        ? 'bg-[var(--km-brand-soft)] border-[var(--km-brand)] text-[var(--km-brand)]'
                        : step > s.n
                          ? 'bg-[var(--km-surface-subtle)] border-[var(--km-border)] text-[var(--km-ink)] cursor-pointer'
                          : 'bg-[var(--km-surface-subtle)]/50 border-[var(--km-border)] text-[var(--km-ink-muted)]'
                    }`}
                  >
                    <span
                      className={`km-tabular w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                        step >= s.n ? 'bg-[#E85B19] text-white' : 'bg-[var(--km-border)] text-[var(--km-ink-muted)]'
                      }`}
                    >
                      {s.n}
                    </span>
                    <span className="text-xs font-semibold truncate">{s.label}</span>
                  </button>
                ))}
              </div>

              {validationError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-[#C73535]/40 bg-[#C73535]/10 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-[#C73535]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{validationError}</span>
                </div>
              )}

              <AnimatePresence mode="wait">
                {step === 1 && (
                  <motion.div
                    key="step-1"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.18 }}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                  >
                    <div className="space-y-1.5">
                      <label htmlFor="demo-name" className="block text-xs font-semibold text-[var(--km-ink)]">
                        Full Name *
                      </label>
                      <input
                        id="demo-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Jordan Pratama"
                        className="w-full h-11 px-3.5 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-sm text-[var(--km-ink)]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="demo-email" className="block text-xs font-semibold text-[var(--km-ink)]">
                        Work Email *
                      </label>
                      <input
                        id="demo-email"
                        type="email"
                        required
                        value={workEmail}
                        onChange={(e) => setWorkEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full h-11 px-3.5 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-sm text-[var(--km-ink)]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="demo-biz" className="block text-xs font-semibold text-[var(--km-ink)]">
                        Business / Organization Name *
                      </label>
                      <input
                        id="demo-biz"
                        type="text"
                        required
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="e.g. Meridian Hospitality Group"
                        className="w-full h-11 px-3.5 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-sm text-[var(--km-ink)]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="demo-ind" className="block text-xs font-semibold text-[var(--km-ink)]">
                        Business Industry *
                      </label>
                      <select
                        id="demo-ind"
                        value={industry}
                        onChange={(e) => setIndustry(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-sm text-[var(--km-ink)]"
                      >
                        {INDUSTRY_CHOICES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="demo-outlets" className="block text-xs font-semibold text-[var(--km-ink)]">
                        Number of Outlets *
                      </label>
                      <input
                        id="demo-outlets"
                        type="number"
                        min={1}
                        max={10000}
                        value={outlets}
                        onChange={(e) => setOutlets(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full h-11 px-3.5 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-sm text-[var(--km-ink)] km-tabular"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="demo-brands" className="block text-xs font-semibold text-[var(--km-ink)]">
                        Number of Brands *
                      </label>
                      <input
                        id="demo-brands"
                        type="number"
                        min={1}
                        max={500}
                        value={brands}
                        onChange={(e) => setBrands(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full h-11 px-3.5 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-sm text-[var(--km-ink)] km-tabular"
                      />
                    </div>
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="step-2"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-5"
                  >
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[var(--km-ink)]">
                        Required Modules &amp; Capabilities *
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {Array.from(new Set([...MODULE_CHOICES, ...requiredModules])).map((mod) => {
                          const active = requiredModules.includes(mod);
                          return (
                            <button
                              key={mod}
                              type="button"
                              onClick={() => toggleModule(mod)}
                              className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#E85B19] border-[#E85B19] text-white'
                                  : 'bg-[var(--km-surface-subtle)] border-[var(--km-border)] text-[var(--km-ink-secondary)]'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {mod}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="demo-challenges" className="block text-xs font-semibold text-[var(--km-ink)]">
                        Operational Challenges &amp; Goals
                      </label>
                      <textarea
                        id="demo-challenges"
                        rows={3}
                        value={operationalChallenges}
                        onChange={(e) => setOperationalChallenges(e.target.value)}
                        placeholder="Tell us about multi-outlet inventory visibility, shift consistency, R&D recipe standardization, or finance workflows..."
                        className="w-full p-3.5 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-sm text-[var(--km-ink)]"
                      />
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[var(--km-ink)]">
                        Preferred Consultation Method
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(
                          [
                            { id: 'video_call', label: 'Live Video Demo' },
                            { id: 'email_proposal', label: 'Written Proposal' },
                            { id: 'guided_sandbox', label: 'Guided Sandbox' },
                            { id: 'on_site_briefing', label: 'Executive Briefing' },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setConsultationMethod(m.id)}
                            className={`px-3 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                              consultationMethod === m.id
                                ? 'bg-[var(--km-brand-soft)] border-[var(--km-brand)] text-[var(--km-brand)]'
                                : 'bg-[var(--km-surface-subtle)] border-[var(--km-border)] text-[var(--km-ink-secondary)]'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}

                {step === 3 && (
                  <motion.div
                    key="step-3"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-5"
                  >
                    <div className="rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-5 space-y-3 text-xs sm:text-sm">
                      <p className="text-xs font-bold uppercase tracking-wider text-[var(--km-brand)]">
                        Submission Summary Review
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <span className="text-[var(--km-ink-muted)] block text-xs">Contact</span>
                          <span className="font-semibold text-[var(--km-ink)]">
                            {fullName} ({workEmail})
                          </span>
                        </div>
                        <div>
                          <span className="text-[var(--km-ink-muted)] block text-xs">Organization</span>
                          <span className="font-semibold text-[var(--km-ink)]">
                            {businessName} · {industry}
                          </span>
                        </div>
                        <div>
                          <span className="text-[var(--km-ink-muted)] block text-xs">Footprint &amp; Proposed Track</span>
                          <span className="font-semibold text-[var(--km-ink)]">
                            {outlets} Outlet(s) · {brands} Brand(s) · {recommendedTrack}
                          </span>
                        </div>
                        <div>
                          <span className="text-[var(--km-ink-muted)] block text-xs">Consultation Format</span>
                          <span className="font-semibold text-[var(--km-ink)]">
                            {consultationMethod.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-[var(--km-border)]">
                        <span className="text-[var(--km-ink-muted)] block text-xs mb-1.5">
                          Selected Capabilities ({requiredModules.length})
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {requiredModules.map((m) => (
                            <span
                              key={m}
                              className="px-2 py-0.5 rounded-md bg-[var(--km-surface)] border border-[var(--km-border)] text-[11px] font-medium text-[var(--km-ink)]"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <label className="flex items-start gap-3 p-4 rounded-2xl border border-[var(--km-border)] bg-[var(--km-surface-subtle)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={privacyConsent}
                        onChange={(e) => setPrivacyConsent(e.target.checked)}
                        className="mt-1 w-4 h-4 accent-[#E85B19]"
                      />
                      <span className="text-xs text-[var(--km-ink-secondary)] leading-relaxed">
                        I consent to RAW DIGITAL TECH storing these business consultation details to
                        respond to this request in accordance with the{' '}
                        <button
                          type="button"
                          onClick={() => onOpenLegal('privacy')}
                          className="text-[var(--km-brand)] underline font-semibold cursor-pointer"
                        >
                          Privacy Policy
                        </button>
                        .
                      </span>
                    </label>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Action Footer */}
              <div className="flex items-center justify-between pt-4 border-t border-[var(--km-border)]">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                    className="inline-flex items-center gap-1.5 px-4 h-11 rounded-xl km-btn-secondary text-xs font-semibold cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Previous Step</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--km-ink-muted)]">
                    <ShieldCheck className="w-4 h-4 text-[var(--km-brand)]" />
                    <span>Verified backend persistence</span>
                  </span>
                )}

                {step < 3 ? (
                  <button
                    type="button"
                    onClick={goNext}
                    className="inline-flex items-center gap-1.5 px-6 h-11 rounded-xl km-btn-primary text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-6 h-11 rounded-xl km-btn-primary text-xs sm:text-sm font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Recording Request...</span>
                      </>
                    ) : (
                      <>
                        <span>Submit Consultation Request</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
