import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Cookie,
  FileText,
  Loader2,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { loginWithStaffEmail } from '../../services/staffPortalAuthService';
import { KojiSaasWordmark } from '../shared/KojiBrand';
import { LEGAL_DOCUMENTS, type LegalDocKey } from './marketingData';
import { useMarketingTheme } from './MarketingThemeContext';

const COOKIE_STORAGE_KEY = 'koji-cookie-consent-v1';

export interface CookiePreferences {
  necessary: true;
  functional: boolean;
  analytics: boolean;
  savedAt: string;
}

export function LegalDocumentModal({
  docKey,
  onClose,
}: {
  docKey: LegalDocKey | null;
  onClose: () => void;
}) {
  const doc = docKey ? LEGAL_DOCUMENTS[docKey] : null;
  return (
    <AnimatePresence>
      {doc && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] rounded-3xl bg-[var(--km-surface)] border border-[var(--km-border)] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--km-border)] flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--km-brand)]">
                  <FileText className="w-3.5 h-3.5" />
                  <span>{doc.status}</span>
                </div>
                <h3 className="km-display text-xl font-extrabold text-[var(--km-ink)] mt-0.5">
                  {doc.title}
                </h3>
                <p className="text-xs text-[var(--km-ink-muted)] mt-0.5">
                  RAW DIGITAL TECH · Last Updated: {doc.updated}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close legal document"
                className="w-9 h-9 rounded-xl border border-[var(--km-border)] flex items-center justify-center text-[var(--km-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {doc.sections.map((s) => (
                <div key={s.heading} className="space-y-1.5">
                  <h4 className="text-sm font-bold text-[var(--km-ink)]">{s.heading}</h4>
                  <p className="text-xs sm:text-sm text-[var(--km-ink-secondary)] leading-relaxed">
                    {s.body}
                  </p>
                </div>
              ))}
            </div>
            <div className="px-6 py-3.5 border-t border-[var(--km-border)] bg-[var(--km-surface-subtle)] flex items-center justify-between text-xs">
              <span className="text-[var(--km-ink-muted)]">
                For official commercial agreements, request consultation via Contact Sales.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 h-9 rounded-xl km-btn-primary text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function CookiePreferenceManager({
  forceOpen,
  onCloseForce,
  onOpenCookiePolicy,
}: {
  forceOpen: boolean;
  onCloseForce: () => void;
  onOpenCookiePolicy: () => void;
}) {
  const [bannerVisible, setBannerVisible] = useState(false);
  const [functional, setFunctional] = useState(true);
  const [analytics, setAnalytics] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(COOKIE_STORAGE_KEY);
      if (!raw) {
        setBannerVisible(true);
      } else {
        const parsed = JSON.parse(raw) as Partial<CookiePreferences>;
        setFunctional(Boolean(parsed.functional));
        setAnalytics(Boolean(parsed.analytics));
      }
    } catch {
      setBannerVisible(true);
    }
  }, []);

  const persist = (nextFunctional: boolean, nextAnalytics: boolean) => {
    const payload: CookiePreferences = {
      necessary: true,
      functional: nextFunctional,
      analytics: nextAnalytics,
      savedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(COOKIE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
    setFunctional(nextFunctional);
    setAnalytics(nextAnalytics);
    setBannerVisible(false);
    onCloseForce();
  };

  return (
    <>
      {/* Subtle Bottom-Left Consent Banner on First Visit */}
      <AnimatePresence>
        {bannerVisible && !forceOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-20 left-4 right-4 sm:bottom-5 sm:left-5 sm:right-auto sm:max-w-sm z-40 rounded-2xl km-glass-panel p-4 space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <Cookie className="w-4 h-4 text-[var(--km-brand)] shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-bold text-[var(--km-ink)]">Cookie &amp; Storage Preferences</p>
                <p className="text-[var(--km-ink-secondary)] mt-1 leading-relaxed">
                  We use essential storage for theme and session preferences. Optional analytics
                  stay disabled unless you opt in.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => persist(true, true)}
                className="px-3.5 h-8 rounded-lg km-btn-primary text-[11px] font-semibold cursor-pointer"
              >
                Accept All
              </button>
              <button
                type="button"
                onClick={() => persist(false, false)}
                className="px-3.5 h-8 rounded-lg km-btn-secondary text-[11px] font-semibold cursor-pointer"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={onOpenCookiePolicy}
                className="px-2 h-8 text-[11px] font-semibold text-[var(--km-brand)] hover:underline cursor-pointer"
              >
                Cookie Policy
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full Cookie Preference Modal */}
      <AnimatePresence>
        {forceOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={onCloseForce}
          >
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-3xl bg-[var(--km-surface)] border border-[var(--km-border)] shadow-2xl p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="km-display text-lg font-extrabold text-[var(--km-ink)]">
                    Manage Cookie Preferences
                  </h3>
                  <p className="text-xs text-[var(--km-ink-secondary)] mt-1">
                    Control how browser storage is used on usekoji.rawdigital.tech.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCloseForce}
                  aria-label="Close cookie preferences"
                  className="w-8 h-8 rounded-lg border border-[var(--km-border)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[var(--km-ink)]">Strictly Necessary Storage</p>
                    <p className="text-[11px] text-[var(--km-ink-secondary)] mt-0.5">
                      Required for Light/Dark theme persistence, consent state, and secure workspace sign-in.
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-[10px] font-bold shrink-0">
                    Always Active
                  </span>
                </div>

                <label className="p-3.5 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] flex items-start justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-[var(--km-ink)]">Functional Preferences</p>
                    <p className="text-[11px] text-[var(--km-ink-secondary)] mt-0.5">
                      Remembers scope estimator selections and module explorer state between visits.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={functional}
                    onChange={(e) => setFunctional(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-[#E85B19]"
                  />
                </label>

                <label className="p-3.5 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] flex items-start justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-[var(--km-ink)]">Optional Analytics</p>
                    <p className="text-[11px] text-[var(--km-ink-secondary)] mt-0.5">
                      Disabled by default. Allows aggregated page performance evaluation when opted in.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={analytics}
                    onChange={(e) => setAnalytics(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-[#E85B19]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => persist(false, false)}
                  className="px-4 h-10 rounded-xl km-btn-secondary text-xs font-semibold cursor-pointer"
                >
                  Essential Only
                </button>
                <button
                  type="button"
                  onClick={() => persist(functional, analytics)}
                  className="px-5 h-10 rounded-xl km-btn-primary text-xs font-semibold cursor-pointer"
                >
                  Save Preferences
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function WorkspaceSignInModal({
  open,
  onClose,
  onEnterBackOffice,
}: {
  open: boolean;
  onClose: () => void;
  onEnterBackOffice: () => void;
}) {
  const { isDark } = useMarketingTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your authorized workspace email and password.');
      return;
    }
    setBusy(true);
    try {
      await loginWithStaffEmail(email.trim(), password);
      onClose();
      onEnterBackOffice();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to verify credentials. Confirm your workspace email and password.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[var(--km-surface)] border border-[var(--km-border)] shadow-2xl p-6 sm:p-7 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <KojiSaasWordmark dark={isDark} heightPx={20} />
                <h3 className="km-display text-xl font-extrabold text-[var(--km-ink)]">
                  Sign In to KOJI Workspace
                </h3>
                <p className="text-xs text-[var(--km-ink-secondary)]">
                  Authorized platform and tenant personnel only. Tenant scope and RBAC are enforced server-side.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close sign in dialog"
                className="w-8 h-8 rounded-lg border border-[var(--km-border)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[#C73535]/40 bg-[#C73535]/10 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#C73535]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSignIn} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="koji-signin-email" className="block text-xs font-semibold text-[var(--km-ink)]">
                  Workspace Email
                </label>
                <input
                  id="koji-signin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@company.com"
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-sm text-[var(--km-ink)]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="koji-signin-pass" className="block text-xs font-semibold text-[var(--km-ink)]">
                  Password
                </label>
                <input
                  id="koji-signin-pass"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 px-3.5 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-sm text-[var(--km-ink)]"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl km-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                <span>{busy ? 'Authenticating...' : 'Sign In'}</span>
              </button>
            </form>

            <div className="pt-3 border-t border-[var(--km-border)] flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-[var(--km-ink-muted)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--km-brand)]" />
                <span>Backend-Authoritative Auth</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEnterBackOffice();
                }}
                className="font-semibold text-[var(--km-brand)] hover:underline cursor-pointer"
              >
                Open Full Portal Gate →
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
