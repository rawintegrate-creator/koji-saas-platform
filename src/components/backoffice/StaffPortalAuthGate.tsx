import React, { useEffect, useState } from 'react';
import { signOut, User } from 'firebase/auth';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Phone,
  ShieldAlert,
  Store,
  UserPlus,
} from 'lucide-react';
import { IMAGES } from '../../data/kojiData';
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

export function StaffPortalAuthGate({
  heroPhoto,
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
  onRegisterRequest,
  onPrefillFromGoogle,
  onClaimOwner,
  prefilledLoginEmail = '',
}: StaffPortalAuthGateProps) {
  const [loginEmail, setLoginEmail] = useState(prefilledLoginEmail);
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regRole, setRegRole] = useState<Exclude<StaffRole, 'owner'>>('barista');
  const [regArea, setRegArea] = useState('Bar Espresso');
  const [regAuthMethod, setRegAuthMethod] = useState<'email' | 'gmail'>('email');
  const [regFirebaseUid, setRegFirebaseUid] = useState<string | undefined>(undefined);
  const [regSuccessStaff, setRegSuccessStaff] = useState<PortalStaffAccount | null>(null);

  const [claimEmail, setClaimEmail] = useState(prefilledLoginEmail);
  const [claimName, setClaimName] = useState('Tenant Owner');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirmPassword, setClaimConfirmPassword] = useState('');
  const [showClaimPassword, setShowClaimPassword] = useState(false);

  useEffect(() => {
    if (prefilledLoginEmail) {
      setClaimEmail(prefilledLoginEmail);
      setLoginEmail(prefilledLoginEmail);
    }
  }, [prefilledLoginEmail]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = loginEmail.trim();
    if (targetEmail) {
      setClaimEmail(targetEmail.toLowerCase());
    }
    await onEmailLogin(targetEmail, loginPassword);
    setLoginPassword('');
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthPendingNotice(null);
    if (regPassword.length < 8) {
      setAuthError('Password minimal 8 karakter agar akun tim aman.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setAuthError('Konfirmasi password belum cocok.');
      return;
    }
    const staff = await onRegisterRequest({
      name: regName.trim(),
      phone: regPhone.trim(),
      email: regEmail.trim(),
      password: regPassword,
      requestedRole: regRole,
      requestedArea: regArea.trim() || 'Bar Espresso',
      authMethod:
        regAuthMethod === 'gmail' || regEmail.trim().toLowerCase().endsWith('@gmail.com')
          ? 'gmail'
          : 'email',
      firebaseUid: regFirebaseUid,
    });
    if (staff) {
      setRegSuccessStaff(staff);
      setRegPassword('');
      setRegConfirmPassword('');
    }
  };

  const handleGooglePrefill = async () => {
    const info = await onPrefillFromGoogle();
    if (info) {
      if (info.email) {
        setRegEmail(info.email);
        setRegAuthMethod('gmail');
      }
      if (info.name && !regName.trim()) {
        setRegName(info.name);
      }
      if (info.uid) {
        setRegFirebaseUid(info.uid);
      }
    } else {
      setRegAuthMethod('gmail');
    }
  };

  const handleOwnerClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (claimPassword.length < 8) {
      setAuthError('Password Owner minimal 8 karakter.');
      return;
    }
    if (claimPassword !== claimConfirmPassword) {
      setAuthError('Konfirmasi password Owner tidak cocok.');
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

  const resolvedHero = heroPhoto || IMAGES.gardenOutdoor;

  return (
    <div className="koji-saas-root min-h-[100dvh] w-full overflow-x-hidden text-[#1B281D] flex flex-col justify-center p-3 sm:p-6 lg:p-10">
      <div className="koji-saas-card w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 overflow-hidden text-[#1B281D]">
        {/* Left / Top Brand Hero */}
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
                  <div className="text-lg sm:text-xl font-extrabold leading-none tracking-tight">
                    KOJI SaaS Workspace
                  </div>
                  <div className="text-[11px] font-medium text-[#DCE0DC] mt-1">
                    RAW DIGITAL TECH · Super Admin &amp; Tenant Back Office
                  </div>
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
                Multi-Tenant Operating System
              </p>
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight text-white m-0">
                Satu Workspace untuk Seluruh Operasional F&amp;B Anda.
              </h1>
              <p className="text-xs sm:text-sm text-white/80 leading-relaxed m-0">
                Masuk sebagai Platform Super Admin, Tenant Owner, Manager, atau Staf Outlet untuk mengelola POS, KDS, Inventory, Finance, Website, TV Display &amp; RAW SONIC.
              </p>
            </div>
          </div>

          <div className="relative z-10 space-y-4 pt-4 border-t border-white/12">
            <div className="space-y-2.5 text-xs text-white/85">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#A6B392] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white">POS, KDS, Inventory &amp; Finance</span>
                  <span className="text-white/70"> · Isolasi data per tenant &amp; cabang</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#A6B392] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white">HR Shifts, Payroll &amp; Role Matrix</span>
                  <span className="text-white/70"> · Absensi otomatis ke penggajian tim</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#A6B392] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-white">Sesi Aman &amp; TOTP MFA</span>
                  <span className="text-white/70"> · Cookie HttpOnly &amp; audit trail</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/signup"
                className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2.5 rounded-full bg-white text-[#1A3A24] hover:bg-[#F3F5F0] transition-colors"
              >
                Daftar Bisnis Baru →
              </a>
              <button
                type="button"
                onClick={onBackToStorefront}
                className="hidden lg:inline-flex items-center gap-2 text-xs font-semibold px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F7F6F2] border border-white/15 cursor-pointer transition-colors"
              >
                <Store className="w-3.5 h-3.5" />
                Beranda KOJI SaaS
              </button>
            </div>
          </div>
        </div>

        {/* Right Auth & Team Request Workspace */}
        <div className="lg:col-span-7 p-5 sm:p-8 lg:p-10 space-y-5 bg-white/70 backdrop-blur-xl">
          {!opsUser && (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#14261C]/8 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setPortalAuthMode('login');
                  setAuthError(null);
                  setAuthPendingNotice(null);
                }}
                className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 ${
                  portalAuthMode === 'login' || portalAuthMode === 'claim-owner'
                    ? 'bg-[#14261C] text-[#F7F6F2] shadow-sm'
                    : 'text-[#14261C]/75 hover:text-[#14261C]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                Masuk Tim
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalAuthMode('register');
                  setAuthError(null);
                  setAuthPendingNotice(null);
                  setRegSuccessStaff(null);
                }}
                className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 ${
                  portalAuthMode === 'register'
                    ? 'bg-[#1A3A24] text-white shadow-sm'
                    : 'text-[#14261C]/75 hover:text-[#14261C]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Daftar Tim Baru
              </button>
            </div>
          )}

          {opsUser ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-2">
                <div className="font-bold flex items-center gap-1.5 text-sm">
                  <ShieldAlert className="w-4 h-4 text-[#596B42]" />
                  Akun Google Belum Aktif di Tim Internal
                </div>
                <p className="m-0 leading-relaxed">
                  Akun <span className="font-mono font-semibold">{opsUser.email}</span> (UID:{' '}
                  <span className="font-mono">{opsUser.uid}</span>) belum aktif di direktori tim tenant ini.
                </p>
                <p className="m-0 opacity-85">
                  Ajukan akses sebagai tim baru di bawah ini agar dapat disetujui (approve) oleh Owner / Manager.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setRegEmail(opsUser.email || '');
                    setRegName(opsUser.displayName || '');
                    setRegAuthMethod('gmail');
                    setRegFirebaseUid(opsUser.uid);
                    setPortalAuthMode('register');
                    void signOut(auth);
                  }}
                  className="flex-1 py-3 px-4 rounded-full bg-[#1A3A24] hover:bg-[#274C32] text-white font-semibold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Ajukan Akses dengan Gmail Ini
                </button>
                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="py-3 px-4 rounded-full border border-[#14261C]/25 bg-white font-semibold text-xs hover:bg-[#14261C]/5 cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar Akun Google
                </button>
              </div>
            </div>
          ) : portalAuthMode === 'register' ? (
            regSuccessStaff ? (
              <div className="p-5 sm:p-6 rounded-2xl bg-white border border-[#14261C]/12 space-y-4">
                <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-display font-bold text-lg text-[#14261C] m-0">
                    Permintaan Gabung Tim Terkirim!
                  </h2>
                  <p className="text-xs sm:text-sm text-[#14261C]/75 m-0 leading-relaxed">
                    Data kamu sudah masuk ke antrean <strong>Approval Owner / Manager</strong>. Setelah disetujui, kamu bisa langsung login memakai email dan password yang baru didaftarkan.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#14261C]/10 text-xs space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#14261C]/60">Nama</span>
                    <span className="font-semibold text-[#14261C]">{regSuccessStaff.name}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#14261C]/60">Email / Gmail</span>
                    <span className="font-mono text-[#14261C]">{regSuccessStaff.email}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#14261C]/60">Nomor HP</span>
                    <span className="font-mono text-[#14261C]">{regSuccessStaff.phone}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#14261C]/60">Role &amp; Area</span>
                    <span className="font-semibold text-[#14261C] capitalize">
                      {regSuccessStaff.requestedRole} · {regSuccessStaff.area}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#14261C]/60">Status</span>
                    <span className="font-semibold text-[#596B42]">Menunggu Approval</span>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginEmail(regSuccessStaff.email);
                      setRegSuccessStaff(null);
                      setPortalAuthMode('login');
                    }}
                    className="flex-1 py-3 px-4 rounded-full bg-[#14261C] hover:bg-[#233D2B] text-[#F7F6F2] font-semibold text-xs sm:text-sm cursor-pointer"
                  >
                    Ke Halaman Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRegName('');
                      setRegPhone('');
                      setRegEmail('');
                      setRegSuccessStaff(null);
                    }}
                    className="py-3 px-4 rounded-full border border-[#14261C]/20 bg-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Daftarkan Anggota Lain
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#14261C] m-0">
                      Form Pengajuan Tim Baru
                    </h2>
                    <p className="text-xs text-[#14261C]/65 m-0 mt-0.5">
                      Isi data diri dan Gmail/email aktif untuk diajukan ke Owner.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleGooglePrefill()}
                    className="px-3 py-1.5 rounded-full bg-white border border-[#14261C]/20 hover:border-[#14261C]/40 text-xs font-semibold text-[#14261C] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#596B42]" />
                    Pakai Gmail Google
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#14261C] mb-1">
                      Nama Lengkap *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Contoh: Bima Pratama"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14261C]/15 focus:outline-none focus:border-[#14261C] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#14261C] mb-1">
                      Nomor HP / WhatsApp *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#14261C]/40 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="081234567890"
                        className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-[#14261C]/15 focus:outline-none focus:border-[#14261C] text-sm font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#14261C] mb-1">
                      Posisi / Role Diajukan *
                    </label>
                    <div className="relative">
                      <Briefcase className="w-4 h-4 text-[#14261C]/40 absolute left-3 top-1/2 -translate-y-1/2" />
                      <select
                        value={regRole}
                        onChange={(e) => setRegRole(e.target.value as Exclude<StaffRole, 'owner'>)}
                        className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-[#14261C]/15 focus:outline-none focus:border-[#14261C] text-sm font-medium"
                      >
                        <option value="barista">Barista Lapangan</option>
                        <option value="kasir">Kasir / Frontliner</option>
                        <option value="runner">Runner / Kitchen</option>
                        <option value="warehouse">Warehouse / Gudang</option>
                        <option value="admin">Admin / Finance</option>
                        <option value="manager">Store Manager</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#14261C] mb-1">
                      Area Kerja
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={regArea}
                      onChange={(e) => setRegArea(e.target.value)}
                      placeholder="Bar Espresso / Kasir Depan"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14261C]/15 focus:outline-none focus:border-[#14261C] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#14261C] mb-1">
                    Alamat Gmail / Email *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#14261C]/40 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      maxLength={120}
                      value={regEmail}
                      onChange={(e) => {
                        setRegEmail(e.target.value);
                        if (e.target.value.toLowerCase().endsWith('@gmail.com')) {
                          setRegAuthMethod('gmail');
                        }
                      }}
                      placeholder="nama@gmail.com"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-[#14261C]/15 focus:outline-none focus:border-[#14261C] text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#14261C] mb-1">
                      Password (min. 8 karakter) *
                    </label>
                    <div className="relative">
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimal 8 karakter"
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-white border border-[#14261C]/15 focus:outline-none focus:border-[#14261C] text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((v) => !v)}
                        aria-label={showRegPassword ? 'Sembunyikan password' : 'Lihat password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#14261C]/50 hover:text-[#14261C] cursor-pointer"
                      >
                        {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#14261C] mb-1">
                      Ulangi Password *
                    </label>
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang password"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14261C]/15 focus:outline-none focus:border-[#14261C] text-sm"
                    />
                  </div>
                </div>

                {authError && (
                  <p className="text-xs leading-relaxed text-red-800 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 m-0">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-3 px-4 rounded-full bg-[#1A3A24] hover:bg-[#274C32] disabled:opacity-60 text-white font-bold text-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shadow-md shadow-[#1A3A24]/20"
                >
                  {authSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  {authSubmitting ? 'Mengirim Pengajuan...' : 'Kirim Request Gabung Tim'}
                </button>
              </form>
            )
          ) : portalAuthMode === 'claim-owner' ? (
            <form onSubmit={handleOwnerClaimSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#14261C] m-0">
                    Aktivasi Password Owner Pertama Kali
                  </h2>
                  <p className="text-xs text-[#14261C]/65 m-0 mt-0.5">
                    Atur password portal untuk email Owner resmi agar bisa login cepat tanpa popup Google.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPortalAuthMode('login');
                    setAuthError(null);
                  }}
                  className="text-xs font-semibold text-[#14261C]/70 hover:text-[#14261C] underline cursor-pointer shrink-0"
                >
                  Kembali
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#14261C] mb-1">
                  Email Owner Terdaftar *
                </label>
                <input type="email" name="email" autoComplete="email" inputMode="email" required maxLength={120} value={claimEmail} onChange={(e)=>setClaimEmail(e.target.value)} placeholder="rawintegrate@gmail.com" className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14261C]/15 focus:outline-none focus:border-[#14261C] text-sm font-mono" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#14261C] mb-1">
                  Nama Tampilan Owner
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={claimName}
                  onChange={(e) => setClaimName(e.target.value)}
                  placeholder="Owner Koji Space"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14261C]/15 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#14261C] mb-1">
                    Password Baru (min. 8 karakter) *
                  </label>
                  <div className="relative">
                    <input
                      type={showClaimPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      value={claimPassword}
                      onChange={(e) => setClaimPassword(e.target.value)}
                      placeholder="Buat password Owner"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-white border border-[#14261C]/15 focus:outline-none focus:border-[#14261C] text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowClaimPassword((v) => !v)}
                      aria-label={showClaimPassword ? 'Sembunyikan password' : 'Lihat password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#14261C]/50 hover:text-[#14261C] cursor-pointer"
                    >
                      {showClaimPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#14261C] mb-1">
                    Ulangi Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showClaimPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      value={claimConfirmPassword}
                      onChange={(e) => setClaimConfirmPassword(e.target.value)}
                      placeholder="Konfirmasi password"
                      className={`w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-white border focus:outline-none text-sm ${
                        claimConfirmPassword && claimConfirmPassword !== claimPassword
                          ? 'border-red-400 focus:border-red-500'
                          : 'border-[#14261C]/15 focus:border-[#14261C]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowClaimPassword((v) => !v)}
                      aria-label={showClaimPassword ? 'Sembunyikan password' : 'Lihat password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#14261C]/50 hover:text-[#14261C] cursor-pointer"
                    >
                      {showClaimPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
              {claimConfirmPassword && claimConfirmPassword !== claimPassword && (
                <p className="text-[11px] font-medium text-red-700 m-0 -mt-2">
                  Password belum sama ({claimPassword.length} vs {claimConfirmPassword.length} karakter).
                </p>
              )}

              {authError && (
                <p className="text-xs leading-relaxed text-red-800 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 m-0">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 px-4 rounded-full bg-[#14261C] hover:bg-[#233D2B] disabled:opacity-60 text-[#F7F6F2] font-bold text-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <KeyRound className="w-4 h-4" />
                {authSubmitting ? 'Mengaktivasi...' : 'Simpan Password Owner & Masuk'}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div>
                <h2 className="font-display font-bold text-lg sm:text-xl text-[#14261C] m-0">
                  Masuk ke Ruang Kerja Tim
                </h2>
                <p className="text-xs text-[#14261C]/65 m-0 mt-0.5">
                  Gunakan email / Gmail &amp; password akun staf yang sudah disetujui Owner.
                </p>
              </div>

              <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#14261C] mb-1">
                    Email / Gmail
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#14261C]/40 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="tim@gmail.com"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-[#14261C]/15 focus:outline-none focus:border-[#14261C] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#14261C] mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#14261C]/40 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Masukkan password Anda"
                      className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-white border border-[#14261C]/15 focus:outline-none focus:border-[#14261C] text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((v) => !v)}
                      aria-label={showLoginPassword ? 'Sembunyikan password' : 'Lihat password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#14261C]/50 hover:text-[#14261C] cursor-pointer"
                    >
                      {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {authPendingNotice && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#596B42]" />
                      Menunggu Persetujuan Owner / Manager
                    </div>
                    <p className="m-0 leading-relaxed">{authPendingNotice.message}</p>
                  </div>
                )}

                {authError && (
                  <p className="text-xs leading-relaxed text-red-800 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 m-0">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-3 px-4 rounded-full bg-[#14261C] hover:bg-[#233D2B] disabled:opacity-60 text-[#F7F6F2] font-bold text-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  {authSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {authSubmitting ? 'Memverifikasi...' : 'Masuk ke Portal Tim'}
                </button>
              </form>

              <div className="relative py-1 flex items-center gap-3">
                <div className="flex-1 h-px bg-[#14261C]/12" />
                <span className="text-[11px] font-medium text-[#14261C]/50">atau</span>
                <div className="flex-1 h-px bg-[#14261C]/12" />
              </div>

              <button
                type="button"
                onClick={onGoogleSignIn}
                className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-neutral-50 text-[#14261C] border border-[#14261C]/20 font-semibold text-xs sm:text-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Mail className="w-4 h-4 text-[#596B42]" />
                Masuk Cepat dengan Google (Staff / Owner)
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#14261C]/10 text-xs">
                {hasUnclaimedOwner ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPortalAuthMode('claim-owner');
                      setAuthError(null);
                    }}
                    className="font-semibold text-[#14261C] hover:text-[#596B42] underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Aktivasi Password Owner Pertama Kali
                  </button>
                ) : (
                  <span className="text-[#14261C]/60">Anggota tim baru?</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPortalAuthMode('register');
                    setAuthError(null);
                    setAuthPendingNotice(null);
                  }}
                  className="font-bold text-[#596B42] hover:underline cursor-pointer"
                >
                  Ajukan Akses Tim &rarr;
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
