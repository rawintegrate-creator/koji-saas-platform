import React, { useEffect, useState } from 'react';
import { signOut, User } from 'firebase/auth';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CircleAlert,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  Store,
  TicketCheck,
} from 'lucide-react';
import type { StaffRole } from '../../data/kojiOpsData';
import { auth } from '../../firebase';
import type { PortalStaffAccount } from '../../services/staffPortalAuthService';
import { KojiLogoMark } from '../shared/KojiBrand';

export type PortalAuthMode = 'login' | 'register' | 'claim-owner';

interface StaffPortalAuthGateProps {
  heroPhoto?: string;
  opsUser: User | null;
  portalAuthMode: PortalAuthMode;
  setPortalAuthMode: (mode: PortalAuthMode) => void;
  hasUnclaimedOwner: boolean;
  authSubmitting: boolean;
  authError: string | null;
  setAuthError: (err: string | null) => void;
  authPendingNotice: { name?: string; role?: string; message: string } | null;
  setAuthPendingNotice: (n: { name?: string; role?: string; message: string } | null) => void;
  onBackToStorefront: () => void;
  onGoogleSignIn: () => void;
  onEmailLogin: (email: string, password: string) => Promise<void>;
  onRegisterRequest: (payload: {
    name: string;
    phone: string;
    email: string;
    password: string;
    requestedRole: Exclude<StaffRole, 'owner'>;
    requestedArea: string;
    authMethod: 'email' | 'gmail';
    firebaseUid?: string;
  }) => Promise<PortalStaffAccount | null>;
  onPrefillFromGoogle: () => Promise<{ email?: string; name?: string; uid?: string } | null>;
  onClaimOwner: (payload: { email: string; password: string; name: string }) => Promise<void>;
  prefilledLoginEmail?: string;
}

function detectTenantSlugInPath(): string | null {
  if (typeof window === 'undefined') return null;
  const m = window.location.pathname.match(/^\/t\/([a-z0-9-]+)\/(login|backoffice|back-office|admin|app)\/?$/i);
  return m ? m[1].toLowerCase() : null;
}

function detectInviteTokenInUrl(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('token')?.trim() || '';
}

export function StaffPortalAuthGate({
  opsUser,
  portalAuthMode,
  setPortalAuthMode,
  hasUnclaimedOwner,
  authSubmitting,
  authError,
  setAuthError,
  authPendingNotice,
  setAuthPendingNotice,
  onBackToStorefront,
  onGoogleSignIn,
  onEmailLogin,
  onClaimOwner,
  prefilledLoginEmail = '',
}: StaffPortalAuthGateProps) {
  const tenantSlugFromUrl = detectTenantSlugInPath();
  const initialInviteToken = detectInviteTokenInUrl();

  const [tenantBrand, setTenantBrand] = useState<{ name: string; slug: string; brandColor: string } | null>(null);
  const [loginEmail, setLoginEmail] = useState(prefilledLoginEmail);
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Tenant-Scoped Staff Invitation Accept state
  const [inviteToken, setInviteToken] = useState(initialInviteToken);
  const [inviteName, setInviteName] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteConfirm, setInviteConfirm] = useState('');
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState<{ email: string; tenantName: string; role: string } | null>(null);

  // Owner first-run activation state
  const [claimEmail, setClaimEmail] = useState(prefilledLoginEmail);
  const [claimName, setClaimName] = useState('Platform / Tenant Owner');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirmPassword, setClaimConfirmPassword] = useState('');
  const [showClaimPassword, setShowClaimPassword] = useState(false);

  useEffect(() => {
    if (initialInviteToken || (typeof window !== 'undefined' && /^\/invite\/?$/i.test(window.location.pathname))) {
      setPortalAuthMode('register');
    }
  }, [initialInviteToken]);

  useEffect(() => {
    if (prefilledLoginEmail) {
      setClaimEmail(prefilledLoginEmail);
      setLoginEmail(prefilledLoginEmail);
    }
  }, [prefilledLoginEmail]);

  useEffect(() => {
    if (!tenantSlugFromUrl) {
      setTenantBrand(null);
      return;
    }
    fetch(`/api/public/tenant-auth/${encodeURIComponent(tenantSlugFromUrl)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.tenant) setTenantBrand(j.tenant);
      })
      .catch(() => undefined);
  }, [tenantSlugFromUrl]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = loginEmail.trim();
    if (targetEmail) setClaimEmail(targetEmail.toLowerCase());
    await onEmailLogin(targetEmail, loginPassword);
    setLoginPassword('');
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!inviteToken.trim()) {
      setAuthError('Masukkan token undangan dari Owner / HR tenant Anda.');
      return;
    }
    if (invitePassword.length < 8) {
      setAuthError('Password minimal 8 karakter.');
      return;
    }
    if (invitePassword !== inviteConfirm) {
      setAuthError('Konfirmasi password tidak cocok.');
      return;
    }
    setInviteSubmitting(true);
    try {
      const res = await fetch('/api/saas/invitations/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: inviteToken.trim(),
          name: inviteName.trim(),
          password: invitePassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.error || 'Token undangan tidak valid atau sudah kadaluarsa.');
        return;
      }
      setInviteSuccess({
        email: data.email || '',
        tenantName: data.tenantName || 'Workspace Tenant',
        role: data.role || 'staff',
      });
      if (data.tenantSlug && typeof window !== 'undefined') {
        sessionStorage.setItem('koji_preferred_tenant_slug', data.tenantSlug);
      }
      // Immediately sign in the newly activated staff member into their assigned tenant
      if (data.email) {
        await onEmailLogin(String(data.email), invitePassword);
      }
    } catch {
      setAuthError('Gagal memproses undangan staf.');
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleOwnerClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (claimPassword.length < 8) {
      setAuthError('Password minimal 8 karakter.');
      return;
    }
    if (claimPassword !== claimConfirmPassword) {
      setAuthError('Konfirmasi password tidak cocok.');
      return;
    }
    await onClaimOwner({
      email: claimEmail.trim().toLowerCase(),
      password: claimPassword,
      name: claimName.trim(),
    });
    setClaimPassword('');
    setClaimConfirmPassword('');
  };

  const brandTitle = tenantBrand ? `${tenantBrand.name} — Workspace` : 'KOJI SaaS ERP';
  const brandSub = tenantBrand
    ? `Portal Login Khusus Tenant /t/${tenantBrand.slug} · Powered by KOJI SaaS`
    : 'RAW DIGITAL TECH · Multi-Tenant F&B & Hospitality Operating System';

  return (
    <div className="koji-saas-root min-h-[100dvh] w-full overflow-x-hidden text-[#1B281D] flex flex-col justify-center p-3 sm:p-6 lg:p-10">
      <div className="koji-saas-card w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 overflow-hidden text-[#1B281D]">
        {/* Left Brand & Multi-Tenant Architecture Panel */}
        <div className="lg:col-span-5 relative bg-gradient-to-br from-[#162C1E] via-[#243E2C] to-[#596B42] text-white p-6 sm:p-8 flex flex-col justify-between gap-6 overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(166,179,146,0.28),transparent_48%)]" />

          <div className="relative z-10 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <KojiLogoMark
                  className="w-10 h-10 shrink-0"
                  colors={['#FFFFFF', '#A6B392', '#F3F5F0', '#DCE0DC']}
                />
                <div className="min-w-0">
                  <div className="text-lg sm:text-xl font-extrabold leading-none tracking-tight truncate">
                    {brandTitle}
                  </div>
                  <div className="text-[11px] font-medium text-[#DCE0DC] mt-1">{brandSub}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onBackToStorefront}
                className="lg:hidden text-xs font-semibold px-3 py-2 rounded-full bg-white/12 hover:bg-white/20 text-[#F7F6F2] border border-white/20 cursor-pointer inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <Store className="w-3.5 h-3.5" />
                Beranda
              </button>
            </div>

            <div className="space-y-2.5 pt-1">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#A6B392] m-0">
                {tenantBrand ? `Tenant Workspace · ${tenantBrand.slug}` : 'Multi-Tenant SaaS Routing'}
              </p>
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight text-white m-0">
                {tenantBrand
                  ? `Masuk ke Back Office ${tenantBrand.name}.`
                  : 'Satu Login Aman, Langsung Masuk ke Bisnis Anda.'}
              </h1>
              <p className="text-xs sm:text-sm text-white/80 leading-relaxed m-0">
                {tenantBrand
                  ? `Gunakan akun Owner, Manager, atau Staf yang terdaftar di ${tenantBrand.name}. Semua data transaksi, stok, dan keuangan terisolasi penuh.`
                  : 'Server otomatis mengenali akun Anda — Super Admin masuk ke Platform Control Plane, Owner & Staf masuk ke workspace tenant dan cabang masing-masing.'}
              </p>
            </div>
          </div>

          <div className="relative z-10 space-y-4 pt-4 border-t border-white/12">
            <div className="space-y-2.5 text-xs text-white/85">
              <div className="flex items-start gap-2.5">
                <Building2 className="w-4 h-4 text-[#A6B392] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white">URL Login Per Tenant</span>
                  <span className="text-white/70"> · Setiap bisnis punya `/t/:slug/login` sendiri</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#A6B392] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white">Undangan Staf Terisolasi</span>
                  <span className="text-white/70"> · Karyawan hanya bisa masuk lewat Invite Token dari Owner/HR bisnisnya</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#A6B392] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white">POS, KDS, ERP, Payroll, TV &amp; RAW SONIC</span>
                  <span className="text-white/70"> · Multi-cabang &amp; role permissions</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/signup"
                className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2.5 rounded-full bg-white text-[#1A3A24] hover:bg-[#F3F5F0] transition-colors"
              >
                Daftar Bisnis Baru (Tenant)
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={onBackToStorefront}
                className="hidden lg:inline-flex items-center gap-2 text-xs font-semibold px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F7F6F2] border border-white/15 cursor-pointer transition-colors"
              >
                <Store className="w-3.5 h-3.5" />
                Beranda
              </button>
            </div>
          </div>
        </div>

        {/* Right Auth Panel */}
        <div className="lg:col-span-7 p-5 sm:p-8 lg:p-10 space-y-5 bg-white/75 backdrop-blur-xl">
          {!opsUser && (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#1A3A24]/8 rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setPortalAuthMode('login');
                  setAuthError(null);
                  setAuthPendingNotice(null);
                }}
                className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 ${
                  portalAuthMode === 'login' || portalAuthMode === 'claim-owner'
                    ? 'bg-[#1A3A24] text-white shadow-sm'
                    : 'text-[#2E3F30] hover:text-[#1A3A24]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                Masuk Workspace
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalAuthMode('register');
                  setAuthError(null);
                  setAuthPendingNotice(null);
                  setInviteSuccess(null);
                }}
                className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 ${
                  portalAuthMode === 'register'
                    ? 'bg-[#1A3A24] text-white shadow-sm'
                    : 'text-[#2E3F30] hover:text-[#1A3A24]'
                }`}
              >
                <TicketCheck className="w-3.5 h-3.5" />
                Terima Undangan Staf
              </button>
            </div>
          )}

          {opsUser ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-2">
                <div className="font-bold flex items-center gap-1.5 text-sm">
                  <CircleAlert className="w-4 h-4 text-amber-700" />
                  Akun Google Belum Terhubung ke Tenant Mana Pun
                </div>
                <p className="m-0 leading-relaxed">
                  Akun <span className="font-mono font-semibold">{opsUser.email}</span> belum terdaftar di workspace bisnis mana pun.
                  Minta link undangan dari Owner / HR bisnis Anda, atau daftarkan bisnis baru Anda sendiri.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <a
                  href="/signup"
                  className="koji-saas-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-1.5"
                >
                  Daftar Bisnis Baru →
                </a>
                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="koji-saas-btn-secondary px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar Akun Google
                </button>
              </div>
            </div>
          ) : portalAuthMode === 'register' ? (
            /* TAB 2: TENANT-SCOPED STAFF INVITATION ACCEPT */
            <div className="space-y-4">
              <div>
                <h2 className="font-display font-extrabold text-xl text-[#16281B] m-0">
                  Aktivasi Undangan Staf Tenant
                </h2>
                <p className="text-xs text-[#5A6A5C] m-0 mt-1 leading-relaxed">
                  Karyawan / kasir / manager bergabung secara aman menggunakan <strong>Invite Token</strong> dari menu <em>Team &amp; Settings</em> milik Owner bisnis masing-masing.
                </p>
              </div>

              {inviteSuccess ? (
                <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                    Akun Staf Aktif di {inviteSuccess.tenantName}!
                  </div>
                  <p className="text-xs m-0">
                    Email <strong>{inviteSuccess.email}</strong> (role: <strong>{inviteSuccess.role}</strong>) sedang dialihkan ke Back Office...
                  </p>
                </div>
              ) : (
                <form onSubmit={handleAcceptInvite} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-[#16281B] mb-1">
                      Token Undangan (dari Owner / HR) *
                    </label>
                    <input
                      required
                      className="koji-saas-input font-mono text-xs"
                      placeholder="inv_xxxxxxxxxxxxxxxxxxxxxxxx"
                      value={inviteToken}
                      onChange={(e) => setInviteToken(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#16281B] mb-1">
                      Nama Lengkap Anda
                    </label>
                    <input
                      className="koji-saas-input text-xs"
                      placeholder="Contoh: Bima Pratama"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#16281B] mb-1">
                        Buat Password (min. 8 karakter) *
                      </label>
                      <input
                        required
                        type="password"
                        minLength={8}
                        className="koji-saas-input text-xs"
                        placeholder="••••••••"
                        value={invitePassword}
                        onChange={(e) => setInvitePassword(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#16281B] mb-1">
                        Ulangi Password *
                      </label>
                      <input
                        required
                        type="password"
                        minLength={8}
                        className="koji-saas-input text-xs"
                        placeholder="••••••••"
                        value={inviteConfirm}
                        onChange={(e) => setInviteConfirm(e.target.value)}
                      />
                    </div>
                  </div>

                  {authError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                      <CircleAlert className="w-4 h-4 shrink-0" />
                      <span>{authError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={inviteSubmitting || authSubmitting}
                    className="koji-saas-btn-primary w-full py-3 text-sm inline-flex items-center justify-center gap-2"
                  >
                    {inviteSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <TicketCheck className="w-4 h-4" />}
                    Aktifkan Akun &amp; Masuk ke Tenant
                  </button>
                </form>
              )}

              <div className="p-3.5 rounded-2xl bg-[#EEF2EC]/80 border border-[#DCE0DC] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="text-[#2E3F30]">
                  <strong>Pemilik bisnis baru?</strong> Daftarkan restoran, kafe, atau hotel Anda sendiri:
                </span>
                <a
                  href="/signup"
                  className="font-bold text-[#1A3A24] underline hover:text-[#596B42] shrink-0"
                >
                  Buat Tenant Baru →
                </a>
              </div>
            </div>
          ) : portalAuthMode === 'claim-owner' ? (
            /* FIRST-RUN PLATFORM / OWNER PASSWORD ACTIVATION */
            <form onSubmit={handleOwnerClaimSubmit} className="space-y-4">
              <div>
                <h2 className="font-display font-extrabold text-xl text-[#16281B] m-0">
                  Aktivasi Password Owner / Super Admin
                </h2>
                <p className="text-xs text-[#5A6A5C] m-0 mt-1">
                  Hanya untuk instalasi awal bila <code className="font-mono">OWNER_PORTAL_PASSWORD</code> belum diset di server.
                </p>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-[#16281B] mb-1">Email Terdaftar *</label>
                  <input
                    required
                    type="email"
                    className="koji-saas-input text-sm"
                    value={claimEmail}
                    onChange={(e) => setClaimEmail(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#16281B] mb-1">Nama Tampilan</label>
                  <input
                    required
                    className="koji-saas-input text-sm"
                    value={claimName}
                    onChange={(e) => setClaimName(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#16281B] mb-1">Password Baru *</label>
                    <div className="relative">
                      <input
                        required
                        type={showClaimPassword ? 'text' : 'password'}
                        minLength={8}
                        className="koji-saas-input pr-10 text-sm"
                        value={claimPassword}
                        onChange={(e) => setClaimPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowClaimPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5A6A5C]"
                      >
                        {showClaimPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#16281B] mb-1">Konfirmasi Password *</label>
                    <input
                      required
                      type={showClaimPassword ? 'text' : 'password'}
                      minLength={8}
                      className="koji-saas-input text-sm"
                      value={claimConfirmPassword}
                      onChange={(e) => setClaimConfirmPassword(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">{authError}</div>
              )}

              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={authSubmitting} className="koji-saas-btn-primary flex-1 py-3 text-sm">
                  {authSubmitting ? 'Menyimpan...' : 'Simpan Password & Masuk'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPortalAuthMode('login');
                    setAuthError(null);
                  }}
                  className="koji-saas-btn-secondary px-4 py-3 text-xs"
                >
                  Kembali
                </button>
              </div>
            </form>
          ) : (
            /* TAB 1: UNIVERSAL / PER-TENANT WORKSPACE LOGIN */
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <h2 className="font-display font-extrabold text-xl text-[#16281B] m-0">
                  {tenantBrand ? `Masuk ke ${tenantBrand.name}` : 'Masuk ke Workspace KOJI SaaS'}
                </h2>
                <p className="text-xs text-[#5A6A5C] m-0 mt-1">
                  Gunakan email &amp; password Super Admin, Tenant Owner, atau Staf yang telah diundang.
                </p>
              </div>

              {authPendingNotice && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Menunggu Aktivasi</div>
                    <p className="m-0 mt-0.5">{authPendingNotice.message}</p>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-[#16281B] mb-1">Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#5A6A5C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      className="koji-saas-input pl-10 text-sm"
                      placeholder="owner@bisnisanda.com"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#16281B] mb-1">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#5A6A5C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      type={showLoginPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      className="koji-saas-input pl-10 pr-10 text-sm"
                      placeholder="Masukkan password Anda"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((v) => !v)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5A6A5C]"
                      aria-label="Toggle password visibility"
                    >
                      {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <CircleAlert className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="koji-saas-btn-primary w-full py-3 text-sm inline-flex items-center justify-center gap-2"
              >
                {authSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                {tenantBrand ? `Masuk ke ${tenantBrand.name}` : 'Masuk ke Back Office'}
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#DCE0DC]" />
                <span className="px-3 text-[11px] font-medium text-[#5A6A5C]">atau</span>
                <div className="flex-grow border-t border-[#DCE0DC]" />
              </div>

              <button
                type="button"
                onClick={onGoogleSignIn}
                className="koji-saas-btn-secondary w-full py-2.5 text-xs inline-flex items-center justify-center gap-2"
              >
                <Mail className="w-4 h-4 text-[#596B42]" />
                Masuk dengan Google (SSO)
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
                {hasUnclaimedOwner ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPortalAuthMode('claim-owner');
                      setAuthError(null);
                    }}
                    className="font-semibold text-[#1A3A24] hover:text-[#596B42] underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Aktivasi Password Owner Pertama Kali
                  </button>
                ) : (
                  <span className="text-[#5A6A5C]">Belum punya workspace?</span>
                )}
                <a href="/signup" className="font-bold text-[#1A3A24] hover:underline">
                  Daftar Bisnis Baru →
                </a>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
