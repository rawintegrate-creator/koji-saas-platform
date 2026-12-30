import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FlaskConical,
  KeyRound,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import { KojiSaasWordmark } from '../components/shared/KojiBrand';
import { KojiThemeSwitch } from '../components/ui/KojiThemeSwitch';
import { useMarketingTheme } from '../components/marketing/MarketingThemeContext';
import { usePortalSession } from '../context/PortalSessionContext';
import {
  claimOwnerPortalPassword,
  fetchPortalAuthStatus,
  loginWithStaffEmail,
  registerStaffRequest,
} from '../services/staffPortalAuthService';

type AuthTab = 'login' | 'register' | 'claim';

export default function AuthPortal() {
  const { context, loading, activeTenantId, setActiveTenantId, refresh, signOut, navigatePortal } =
    usePortalSession();
  const { isDark } = useMarketingTheme();
  const [tab, setTab] = useState<AuthTab>('login');
  const [hasUnclaimedOwner, setHasUnclaimedOwner] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [requestedRole, setRequestedRole] = useState<'manager' | 'admin' | 'warehouse' | 'barista' | 'kasir' | 'runner'>('manager');
  const [area, setArea] = useState('Operations');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetchPortalAuthStatus()
      .then((st) => setHasUnclaimedOwner(Boolean(st.hasUnclaimedOwner)))
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await loginWithStaffEmail(email.trim(), password);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await registerStaffRequest({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        password,
        requestedRole,
        requestedArea: area.trim() || 'Operations',
        authMethod: 'email',
      });
      setNotice('Access request submitted. An authorized Owner must approve your account before sign-in.');
      setTab('login');
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await claimOwnerPortalPassword({ email: email.trim(), password, name: name.trim() || 'Platform Owner' });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize owner credentials.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="koji-portal-shell min-h-screen bg-[#F7F6F2] text-[#181B1D] flex flex-col font-sans">
      <header className="px-6 py-4 border-b border-[#DFE3DB] bg-white/85 backdrop-blur-md flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigatePortal('/')}
          className="inline-flex items-center gap-3 cursor-pointer"
        >
          <KojiSaasWordmark dark={isDark} heightPx={22} />
        </button>
        <div className="flex items-center gap-2.5">
          <KojiThemeSwitch />
          <button
            type="button"
            onClick={() => navigatePortal('/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52585D] hover:text-[#E85B19] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to KOJI Website</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        {loading ? (
          <div className="flex items-center gap-2.5 text-sm text-[#52585D]">
            <Loader2 className="w-4 h-4 animate-spin text-[#E85B19]" />
            <span>Verifying active session...</span>
          </div>
        ) : context?.authenticated && context.actor ? (
          /* Authenticated Workspace Launcher & Tenant Selector */
          <div className="w-full max-w-3xl bg-white border border-[#DFE3DB] rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EDF0F4]">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF1E8] text-[#CE480F] text-[11px] font-bold uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Authenticated Session · {context.actor.platformRole}
                </span>
                <h1 className="text-2xl font-extrabold text-[#181B1D] mt-2">
                  Welcome, {context.actor.name}
                </h1>
                <p className="text-xs text-[#64676D] mt-0.5">
                  {context.actor.email} · Tenant Role: <strong className="uppercase">{context.actor.role}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-[#DFE3DB] hover:bg-[#F5F6F8] text-xs font-semibold text-[#181B1D] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>

            {/* Tenant Context Selector */}
            {context.memberships && context.memberships.length > 0 && (
              <div className="space-y-2">
                <label htmlFor="tenant-context-select" className="block text-xs font-bold uppercase tracking-wider text-[#64676D]">
                  Active Tenant Workspace Context
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    id="tenant-context-select"
                    value={activeTenantId || ''}
                    onChange={(e) => setActiveTenantId(e.target.value)}
                    className="flex-1 min-w-[220px] h-11 px-3.5 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm font-semibold text-[#181B1D]"
                  >
                    {context.memberships.map((m) => (
                      <option key={m.tenantId} value={m.tenantId}>
                        {m.tenantName} ({m.tenantId}) — {m.plan.toUpperCase()} · {m.tenantStatus}
                      </option>
                    ))}
                  </select>
                  <span className="px-3 py-2 rounded-xl bg-[#F5F6F8] border border-[#E3E5E8] text-xs font-semibold text-[#52585D]">
                    {context.activeFeatureKeys?.length ?? 0} Active Entitlements
                  </span>
                </div>
              </div>
            )}

            {/* Portal Launcher Cards (Strictly Capability-Gated) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              {context.capabilities?.canAccessPlatform && (
                <button
                  type="button"
                  onClick={() => navigatePortal('/platform')}
                  className="p-5 rounded-2xl border-2 border-[#E85B19] bg-[#FFF1E8]/50 hover:bg-[#FFF1E8] text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-10 h-10 rounded-xl bg-[#E85B19] text-white flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5" />
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#E85B19] group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <h2 className="text-base font-bold text-[#181B1D] mt-3">Platform Superadmin</h2>
                  <p className="text-xs text-[#52585D] mt-1">
                    RAW DIGITAL TECH control center: Tenant 360, 35-module entitlements, Lead Inbox &amp; audit logs.
                  </p>
                  <span className="inline-block mt-2 font-mono text-[11px] text-[#CE480F]">/platform</span>
                </button>
              )}

              {context.capabilities?.canAccessBackOffice && (
                <button
                  type="button"
                  onClick={() => navigatePortal('/app')}
                  className="p-5 rounded-2xl border border-[#DFE3DB] bg-white hover:border-[#E85B19] text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-10 h-10 rounded-xl bg-[#181B1D] text-white flex items-center justify-center">
                      <LayoutGrid className="w-5 h-5" />
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#64676D] group-hover:text-[#E85B19] transition-colors" />
                  </div>
                  <h2 className="text-base font-bold text-[#181B1D] mt-3">Tenant Back Office</h2>
                  <p className="text-xs text-[#52585D] mt-1">
                    POS, KDS, Menu, Inventory, Procurement, HR, Payroll, Finance, Builders &amp; Analytics.
                  </p>
                  <span className="inline-block mt-2 font-mono text-[11px] text-[#64676D]">/app</span>
                </button>
              )}

              {context.capabilities?.canAccessRnd && (
                <button
                  type="button"
                  onClick={() => navigatePortal('/rnd')}
                  className="p-5 rounded-2xl border border-[#DFE3DB] bg-white hover:border-[#E85B19] text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-10 h-10 rounded-xl bg-[#FFF1E8] text-[#E85B19] flex items-center justify-center">
                      <FlaskConical className="w-5 h-5" />
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#64676D] group-hover:text-[#E85B19] transition-colors" />
                  </div>
                  <h2 className="text-base font-bold text-[#181B1D] mt-3">KOJI R&amp;D Studio</h2>
                  <p className="text-xs text-[#52585D] mt-1">
                    Isolated product development studio for formulas, HPP simulation &amp; production releases.
                  </p>
                  <span className="inline-block mt-2 font-mono text-[11px] text-[#64676D]">/rnd</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => navigatePortal('/staff')}
                className="p-5 rounded-2xl border border-[#DFE3DB] bg-white hover:border-[#E85B19] text-left transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="w-10 h-10 rounded-xl bg-[#F0F1F3] text-[#181B1D] flex items-center justify-center">
                    <Smartphone className="w-5 h-5" />
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#64676D] group-hover:text-[#E85B19] transition-colors" />
                </div>
                <h2 className="text-base font-bold text-[#181B1D] mt-3">Staff Experience</h2>
                <p className="text-xs text-[#52585D] mt-1">
                  Mobile and tablet task-first workspace for shifts, photo inspections, POS &amp; KDS.
                </p>
                <span className="inline-block mt-2 font-mono text-[11px] text-[#64676D]">/staff</span>
              </button>

              {context.capabilities?.canAccessBackOffice && (
                <>
                  <button
                    type="button"
                    onClick={() => navigatePortal('/builders')}
                    className="p-5 rounded-2xl border border-[#DFE3DB] bg-white hover:border-[#E85B19] text-left transition-colors cursor-pointer group"
                  >
                    <h2 className="text-base font-bold text-[#181B1D]">Dynamic Builders Studio</h2>
                    <p className="text-xs text-[#52585D] mt-1">
                      Visual Operational Rules (React Flow), Shift Kanban (dnd-kit), Staff Roster (FullCalendar) &amp; Photo Reports.
                    </p>
                    <span className="inline-block mt-2 font-mono text-[11px] text-[#CE480F]">/builders</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigatePortal('/enterprise')}
                    className="p-5 rounded-2xl border border-[#DFE3DB] bg-white hover:border-[#E85B19] text-left transition-colors cursor-pointer group"
                  >
                    <h2 className="text-base font-bold text-[#181B1D]">Enterprise Ops &amp; Channels</h2>
                    <p className="text-xs text-[#52585D] mt-1">
                      Table floor plan, Delivery Dispatch, Digital Screens, Multi-Tenant Storefront, Kiosk (/kiosk) &amp; Customer Display (/display).
                    </p>
                    <span className="inline-block mt-2 font-mono text-[11px] text-[#CE480F]">/enterprise</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          /* Unauthenticated Login / Register / Owner Claim */
          <div className="w-full max-w-md bg-white border border-[#DFE3DB] rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E85B19]">
                <Building2 className="w-3.5 h-3.5" /> KOJI Centralized Identity
              </span>
              <h1 className="text-2xl font-extrabold text-[#181B1D] mt-1">
                {tab === 'login' ? 'Sign In to Workspace' : tab === 'register' ? 'Request Staff Access' : 'Initialize Owner Account'}
              </h1>
              <p className="text-xs text-[#64676D] mt-1">
                Server-verified sessions shared across Superadmin, Back Office, R&amp;D, and Staff portals.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F5F6F8] border border-[#E3E5E8] text-xs font-semibold">
              <button
                type="button"
                onClick={() => { setTab('login'); setError(null); }}
                className={`py-2 rounded-lg cursor-pointer ${tab === 'login' ? 'bg-white text-[#181B1D] shadow-xs' : 'text-[#64676D]'}`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setTab('register'); setError(null); }}
                className={`py-2 rounded-lg cursor-pointer ${tab === 'register' ? 'bg-white text-[#181B1D] shadow-xs' : 'text-[#64676D]'}`}
              >
                Request Access
              </button>
            </div>

            {hasUnclaimedOwner && tab !== 'claim' && (
              <button
                type="button"
                onClick={() => setTab('claim')}
                className="w-full py-2 px-3 rounded-xl bg-[#FFF1E8] border border-[#E85B19]/30 text-[#A9360C] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" /> Bootstrap Owner Claim Available
              </button>
            )}

            {error && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="p-3 rounded-xl bg-[#ECFDF3] border border-[#16834A]/30 text-xs text-[#16834A] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            {tab === 'login' && (
              <form onSubmit={handleLogin} className="space-y-3.5">
                <div className="space-y-1">
                  <label htmlFor="auth-email" className="text-xs font-semibold text-[#181B1D]">Work Email</label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operator@company.com"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="auth-pass" className="text-xs font-semibold text-[#181B1D]">Password</label>
                  <input
                    id="auth-pass"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-11 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  <span>Sign In</span>
                </button>
              </form>
            )}

            {tab === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3">
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm" />
                <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm" />
                <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Work email" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm" />
                <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 8 chars)" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={requestedRole} onChange={(e) => setRequestedRole(e.target.value as typeof requestedRole)} className="h-10 px-2.5 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-xs">
                    <option value="manager">Manager</option>
                    <option value="admin">Admin</option>
                    <option value="warehouse">Warehouse</option>
                    <option value="kasir">Cashier</option>
                    <option value="barista">Barista</option>
                    <option value="runner">Runner</option>
                  </select>
                  <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Division / Area" className="h-10 px-3 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-xs" />
                </div>
                <button type="submit" disabled={busy} className="w-full h-11 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60">
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  <span>Submit Approval Request</span>
                </button>
              </form>
            )}

            {tab === 'claim' && (
              <form onSubmit={handleClaimOwner} className="space-y-3">
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Owner display name" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm" />
                <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Authorized bootstrap owner email" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm" />
                <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password (min 8 chars)" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm" />
                <button type="submit" disabled={busy} className="w-full h-11 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white text-sm font-semibold cursor-pointer disabled:opacity-60">
                  Claim Owner Credentials
                </button>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
