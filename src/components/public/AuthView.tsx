import React, { useState } from 'react';
import { getRedirectResult, signInWithPopup, signInWithRedirect } from 'firebase/auth';
import {
  ArrowRight,
  Award,
  Coffee,
  Gift,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Sparkles,
  Star,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { auth, googleProvider } from '../../firebase';
import { loginMemberAccount, MemberApiError } from '../../services/memberService';
import { describeAuthFailure, isPopupDismissal, shouldFallbackToRedirect } from '../../utils/authFailure';
import { BotanicalLeavesAccent, KojiLogoMark } from '../shared/KojiBrand';

type LegalDocType = 'terms' | 'privacy' | null;

export function AuthView({
  lang: controlledLang,
  onToggleLang,
  onBackToLanding,
}: {
  lang?: 'ID' | 'EN';
  onToggleLang?: () => void;
  onBackToLanding?: () => void;
} = {}) {
  const { login, openOnboarding, showToast, siteConfig } = useKoji();
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [benefitsModalOpen, setBenefitsModalOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);
  const [internalLang, setInternalLang] = useState<'ID' | 'EN'>('ID');
  const lang = controlledLang ?? internalLang;
  const toggleLang = onToggleLang ?? (() => setInternalLang((prev) => (prev === 'ID' ? 'EN' : 'ID')));

  const [identifier, setIdentifier] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [notFoundPrefill, setNotFoundPrefill] = useState<{
    email?: string;
    phone?: string;
    name?: string;
    firebaseUid?: string;
    authMethod: 'google' | 'gmail' | 'whatsapp';
  } | null>(null);

  const finishGoogleSignIn = async (cred: { user: import('firebase/auth').User }) => {
    const user = cred.user;
    try {
      const member = await loginMemberAccount({
        email: user.email || undefined,
        firebaseUid: user.uid,
      });
      login({
        name: member.name,
        phone: member.phone,
        email: member.email,
        memberId: member.memberCode,
        points: member.points,
        lifetimePoints: member.lifetimePoints,
        tier: member.tier,
      });
    } catch (err) {
      if (err instanceof MemberApiError && err.status === 404) {
        setLoginModalOpen(false);
        openOnboarding({
          name: user.displayName || '',
          email: user.email || '',
          firebaseUid: user.uid,
          authMethod: 'google',
        });
        showToast(
          'Akun Google terhubung! Lengkapi nama & WhatsApp untuk klaim +10 Poin.',
          'info'
        );
        return;
      }
      throw err;
    }
  };

  // Resume login setelah fallback full-page redirect dari Google kembali.
  React.useEffect(() => {
    let cancelled = false;
    getRedirectResult(auth)
      .then(async (cred) => {
        if (!cancelled && cred?.user) await finishGoogleSignIn(cred);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoginModalOpen(true);
          setLoginError(describeAuthFailure(err));
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    setLoginError(null);
    setNotFoundPrefill(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await finishGoogleSignIn(cred);
    } catch (err) {
      if (isPopupDismissal(err)) {
        setGoogleBusy(false);
        return;
      }
      if (shouldFallbackToRedirect(err)) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return; // halaman penuh Google — state dilanjutkan oleh getRedirectResult
        } catch (redirectErr) {
          setLoginModalOpen(true);
          setLoginError(describeAuthFailure(redirectErr));
          setGoogleBusy(false);
          return;
        }
      }
      setLoginModalOpen(true);
      setLoginError(describeAuthFailure(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleLookupLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = identifier.trim();
    if (!clean) {
      setLoginError('Masukkan nomor WhatsApp atau Gmail terdaftar.');
      return;
    }
    setLoginBusy(true);
    setLoginError(null);
    setNotFoundPrefill(null);
    try {
      const member = await loginMemberAccount({ identifier: clean });
      setLoginModalOpen(false);
      login({
        name: member.name,
        phone: member.phone,
        email: member.email,
        memberId: member.memberCode,
        points: member.points,
        lifetimePoints: member.lifetimePoints,
        tier: member.tier,
      });
    } catch (err) {
      if (err instanceof MemberApiError && err.status === 404) {
        const isEmail = clean.includes('@');
        setNotFoundPrefill({
          email: isEmail ? clean : undefined,
          phone: isEmail ? undefined : clean,
          authMethod: isEmail ? 'gmail' : 'whatsapp',
        });
        setLoginError(err.message);
      } else {
        setLoginError(err instanceof Error ? err.message : 'Gagal masuk. Coba lagi.');
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const quickBenefits = [
    {
      icon: Star,
      title: lang === 'ID' ? 'Poin Otomatis' : 'Auto Points',
      desc: '1 pt / Rp 10k',
    },
    {
      icon: Award,
      title: lang === 'ID' ? 'Tier Naik' : 'Level Up',
      desc: 'Seed → Reserve',
    },
    {
      icon: Sparkles,
      title: 'Habit Pass',
      desc: '3 Daypart Stamp',
    },
    {
      icon: Coffee,
      title: lang === 'ID' ? 'Order Cepat' : 'Fast Order',
      desc: 'Dine-In · Pickup',
    },
  ];

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full max-w-full overflow-hidden overflow-x-clip lg:min-h-[100dvh] lg:h-auto lg:overflow-auto bg-[#14261C] text-[#F7F6F2] flex flex-col justify-center p-2.5 sm:p-5 lg:p-6">
      <div className="w-full max-w-4xl mx-auto h-full max-h-full lg:h-auto flex flex-col lg:grid lg:grid-cols-12 rounded-[22px] sm:rounded-[26px] overflow-hidden border border-white/12 shadow-2xl bg-[#F7F6F2] text-[#14261C]">
        {/* Top / Left Compact Brand Hero (~32% height on mobile) */}
        <div className="lg:col-span-5 relative bg-[#0F1E15] text-[#F7F6F2] px-4 py-3.5 sm:p-6 flex flex-col justify-between gap-2.5 shrink-0 lg:shrink overflow-hidden">
          <img
            src={siteConfig.photos.authBackground}
            alt="Suasana KOJI SPACE"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-38"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0F1E15]/80 via-[#14261C]/78 to-[#0B1710]/94" />

          <div className="relative z-10 space-y-2 sm:space-y-3">
            {/* Compact Header Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <KojiLogoMark
                  variant={siteConfig.branding.logoVariant}
                  customLogoUrl={siteConfig.branding.customLogoUrl}
                  darkLogoUrl={siteConfig.branding.darkLogoUrl}
                  darkMode
                  className="w-7 h-7 sm:w-8 sm:h-8 shrink-0"
                  colors={['#F7F6F2', '#EA580C', '#F7F6F2', '#FFB27A']}
                />
                <div className="min-w-0">
                  <div className="koji-cond text-lg sm:text-xl leading-none tracking-wide uppercase text-white">
                    {siteConfig.branding.brandPrefix} {siteConfig.branding.brandBold}
                  </div>
                  <div className="text-[9.5px] font-mono text-[#FFB27A] mt-0.5 truncate">
                    {siteConfig.branding.memberAppName} · Malang
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onBackToLanding && (
                  <button
                    type="button"
                    onClick={onBackToLanding}
                    className="h-7 px-2.5 rounded-full bg-white/12 hover:bg-white/22 text-[#F7F6F2] border border-white/20 text-[10px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    ← {lang === 'ID' ? 'Beranda' : 'Home'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleLang}
                  className="h-7 px-2.5 rounded-full bg-white/12 hover:bg-white/20 text-[#F7F6F2] border border-white/20 text-[10px] font-bold cursor-pointer transition-colors shrink-0"
                >
                  {lang}
                </button>
              </div>
            </div>

            {/* Compact Hero Copy */}
            <div className="space-y-1">
              <p className="text-[9.5px] font-bold uppercase tracking-widest text-[#FFB27A] m-0">
                {lang === 'ID' ? 'Gratis · Bonus +10 Poin Koji' : 'Free · +10 Welcome Points'}
              </p>
              <h1 className="font-display font-extrabold text-[19px] sm:text-2xl leading-[1.12] text-white m-0 [text-wrap:balance]">
                {siteConfig.home.guestHeroTitleTop}{' '}
                <span className="font-serif italic font-medium text-[#FDBA74]">
                  {siteConfig.home.guestHeroAccent}
                </span>{' '}
                <span className="font-serif italic font-medium text-white">
                  {siteConfig.home.guestHeroEnd}
                </span>
              </h1>
              <p className="inline-flex items-center gap-1 text-[10.5px] text-[#F7F6F2]/80 m-0">
                <MapPin className="w-3 h-3 text-[#FFB27A] shrink-0" />
                <span className="truncate">{siteConfig.storeInfo.shortAddress}</span>
              </p>
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2 pt-2 border-t border-white/12">
            <button
              type="button"
              onClick={() => login({ name: 'Tamu Koji', isGuest: true })}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/12 hover:bg-white/22 text-[#F7F6F2] border border-white/20 text-[11px] font-semibold cursor-pointer transition-colors"
            >
              <User className="w-3 h-3 shrink-0" />
              <span>{lang === 'ID' ? 'Jelajahi sebagai Tamu' : 'Explore as Guest'}</span>
            </button>
            <button
              type="button"
              onClick={() => setBenefitsModalOpen(true)}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-[#EA580C]/20 hover:bg-[#EA580C]/35 text-[#FDBA74] border border-[#FFB27A]/30 text-[11px] font-semibold cursor-pointer transition-colors"
            >
              <Gift className="w-3 h-3 shrink-0" />
              <span>{lang === 'ID' ? 'Lihat Benefit' : 'Perks'}</span>
            </button>
          </div>
        </div>

        {/* Bottom / Right Compact Workspace — fits cleanly in remaining 100dvh */}
        <div className="lg:col-span-7 flex-1 min-h-0 px-4 py-3.5 sm:p-6 bg-[#F7F6F2] flex flex-col justify-between gap-2.5 overflow-hidden">
          <div className="space-y-2.5 sm:space-y-3.5">
            {/* Compact Heading */}
            <div className="space-y-0.5">
              <h2 className="font-display font-extrabold text-[17px] sm:text-xl text-[#14261C] leading-tight m-0">
                {lang === 'ID' ? 'Selamat Datang di My Koji' : 'Welcome to My Koji'}
              </h2>
              <p className="text-[11px] sm:text-xs text-[#4A534D] leading-snug m-0">
                {lang === 'ID'
                  ? 'Masuk dengan WhatsApp / Gmail atau daftar kilat 10 detik tanpa password.'
                  : 'Sign in with WhatsApp / Gmail or join free in 10 seconds.'}
              </p>
            </div>

            {/* Compact Segmented Action Pills */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => openOnboarding()}
                className="h-9 sm:h-10 px-3 rounded-xl bg-[#EA580C] hover:bg-[#D44D06] text-white text-[11.5px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ID' ? 'Daftar Gratis' : 'Join Free'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginError(null);
                  setNotFoundPrefill(null);
                  setLoginModalOpen(true);
                }}
                className="h-9 sm:h-10 px-3 rounded-xl bg-[#14261C] hover:bg-[#1E3B2B] text-[#F7F6F2] text-[11.5px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ID' ? 'Masuk Member' : 'Member Login'}</span>
              </button>
            </div>

            {/* Mini Pass Preview + Quick Lookup Form */}
            <form onSubmit={handleLookupLogin} className="space-y-2 pt-0.5">
              <div>
                <label
                  htmlFor="customer-login-identifier"
                  className="block text-[10.5px] font-semibold text-[#14261C] mb-1"
                >
                  {lang === 'ID' ? 'Nomor WhatsApp atau Gmail' : 'WhatsApp or Gmail'}
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-[#14261C]/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="customer-login-identifier"
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="0812 3456 7890 atau nama@gmail.com"
                    className="w-full h-9 sm:h-10 pl-8.5 pr-3 rounded-xl bg-white border border-[#14261C]/15 text-xs text-[#14261C] placeholder:text-[#14261C]/40 focus:outline-none focus:border-[#14261C]"
                  />
                </div>
              </div>

              {loginError && !loginModalOpen && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-2 space-y-1.5">
                  <p className="text-[10.5px] leading-snug text-amber-950 m-0">{loginError}</p>
                  {notFoundPrefill && (
                    <button
                      type="button"
                      onClick={() => openOnboarding(notFoundPrefill)}
                      className="w-full h-8 px-3 rounded-full bg-[#EA580C] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span>Daftar Gratis (+10 Poin)</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loginBusy}
                className="w-full h-9 sm:h-10 px-4 rounded-full bg-[#14261C] hover:bg-[#233D2B] disabled:opacity-60 text-[#F7F6F2] font-bold text-xs transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                {loginBusy ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Mencari Akun...</span>
                  </>
                ) : (
                  <>
                    <span>{lang === 'ID' ? 'Masuk ke Akun Saya' : 'Sign In'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>

            {/* Divider + Google */}
            <div className="flex items-center gap-2.5">
              <div className="flex-1 h-px bg-[#14261C]/12" />
              <span className="text-[10px] font-medium text-[#14261C]/45">
                {lang === 'ID' ? 'atau' : 'or'}
              </span>
              <div className="flex-1 h-px bg-[#14261C]/12" />
            </div>

            <button
              type="button"
              disabled={googleBusy}
              onClick={handleGoogleSignIn}
              className="w-full h-9 sm:h-10 px-3 rounded-full bg-white hover:bg-neutral-50 text-[#14261C] border border-[#14261C]/18 font-semibold text-xs transition-colors cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-65"
            >
              {googleBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <span className="w-4 h-4 rounded-full bg-white border border-[#DADCE0] flex items-center justify-center text-[10px] font-extrabold text-[#DC2626] shrink-0">
                  G
                </span>
              )}
              <span>
                {lang === 'ID' ? 'Lanjutkan dengan Akun Google' : 'Continue with Google'}
              </span>
            </button>

            {/* Ultra-compact 4 Benefit Pills (hidden on tiny screens if needed) */}
            <div className="hidden sm:grid grid-cols-4 gap-1.5 pt-1">
              {quickBenefits.map((b) => {
                const Icon = b.icon;
                return (
                  <button
                    key={b.title}
                    type="button"
                    onClick={() => setBenefitsModalOpen(true)}
                    className="rounded-lg bg-white border border-[#14261C]/10 p-2 text-left hover:border-[#1C4B2C]/30 cursor-pointer transition-colors"
                  >
                    <Icon className="w-3.5 h-3.5 text-[#14261C] mb-1" />
                    <p className="font-display font-bold text-[10px] text-[#14261C] m-0 truncate">
                      {b.title}
                    </p>
                    <p className="text-[9px] text-[#5B635E] m-0 truncate">{b.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Footer (padded right to clear corner glass pill on mobile) */}
          <div className="flex items-center justify-between gap-2 pt-2 pr-36 sm:pr-0 pb-[max(4px,env(safe-area-inset-bottom))] sm:pb-0 border-t border-[#14261C]/10 text-[10px] shrink-0">
            <p className="text-[#14261C]/60 m-0 truncate">
              <button
                type="button"
                onClick={() => setLegalDoc('terms')}
                className="underline font-semibold text-[#14261C] hover:text-[#EA580C] bg-transparent border-0 p-0 cursor-pointer"
              >
                {lang === 'ID' ? 'Ketentuan' : 'Terms'}
              </button>
              {' & '}
              <button
                type="button"
                onClick={() => setLegalDoc('privacy')}
                className="underline font-semibold text-[#14261C] hover:text-[#EA580C] bg-transparent border-0 p-0 cursor-pointer"
              >
                {lang === 'ID' ? 'Privasi' : 'Privacy'}
              </button>
            </p>
            <button
              type="button"
              onClick={() => openOnboarding()}
              className="font-bold text-[#EA580C] hover:underline bg-transparent border-0 p-0 cursor-pointer whitespace-nowrap"
            >
              {lang === 'ID' ? 'Daftar →' : 'Join →'}
            </button>
          </div>
        </div>
      </div>

      {/* ================= COMPACT iOS GLASS LOGIN MODAL ================= */}
      {loginModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Masuk Member My Koji"
        >
          <div
            className="fixed inset-0 bg-[#0B1610]/45 backdrop-blur-md"
            onClick={() => setLoginModalOpen(false)}
          />
          <div
            style={{ backdropFilter: 'blur(22px) saturate(180%)', WebkitBackdropFilter: 'blur(22px) saturate(180%)' }}
            className="relative z-10 w-full max-w-sm max-h-[82dvh] rounded-[24px] bg-white/82 border border-white/80 ring-1 ring-[#132217]/10 shadow-[0_24px_60px_rgba(19,34,23,0.24)] text-[#14261C] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#132217]/8 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#C2410C] m-0">
                  My Koji Member
                </p>
                <h3 className="font-display font-extrabold text-sm text-[#14261C] m-0">
                  {lang === 'ID' ? 'Masuk Member' : 'Member Login'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLoginModalOpen(false)}
                aria-label="Tutup popup masuk"
                className="w-7 h-7 rounded-full bg-[#132217]/8 hover:bg-[#132217]/14 flex items-center justify-center text-[#14261C] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <form onSubmit={handleLookupLogin} className="p-4 space-y-3 overflow-y-auto">
              <p className="text-[11px] text-[#4A534D] leading-snug m-0">
                Masukkan nomor WhatsApp atau Gmail yang sudah terdaftar di Koji People.
              </p>

              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-[#14261C]/40 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="0812 3456 7890 atau nama@gmail.com"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-white/90 border border-[#14261C]/15 text-xs text-[#14261C] placeholder:text-[#14261C]/40 focus:outline-none focus:border-[#14261C]"
                />
              </div>

              {loginError && (
                <div className="rounded-xl bg-amber-50/90 border border-amber-200 px-3 py-2 space-y-2">
                  <p className="text-[11px] leading-snug text-amber-950 m-0">{loginError}</p>
                  {notFoundPrefill && (
                    <button
                      type="button"
                      onClick={() => {
                        setLoginModalOpen(false);
                        openOnboarding(notFoundPrefill);
                      }}
                      className="w-full h-8 px-3 rounded-full bg-[#EA580C] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Daftar Gratis &amp; Klaim +10 Poin
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loginBusy}
                className="w-full h-10 rounded-full bg-[#14261C] hover:bg-[#1E3B2B] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {loginBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>{loginBusy ? 'Mencari Akun...' : 'Masuk Sekarang'}</span>
              </button>

              <button
                type="button"
                disabled={googleBusy}
                onClick={handleGoogleSignIn}
                className="w-full h-9 rounded-full bg-white/90 border border-[#14261C]/16 text-[#14261C] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span className="w-4 h-4 rounded-full bg-white border border-[#DADCE0] flex items-center justify-center text-[10px] font-extrabold text-[#DC2626]">
                  G
                </span>
                <span>Masuk dengan Google</span>
              </button>

              <p className="text-center text-[11px] text-[#4A534D] m-0">
                Belum punya akun?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setLoginModalOpen(false);
                    openOnboarding();
                  }}
                  className="font-bold text-[#EA580C] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                >
                  Daftar Gratis
                </button>
              </p>
            </form>
          </div>
        </div>
      )}

      {/* ================= COMPACT iOS GLASS BENEFITS MODAL ================= */}
      {benefitsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Aktifkan Kartu My Koji"
        >
          <div
            className="fixed inset-0 bg-[#0B1610]/45 backdrop-blur-md"
            onClick={() => setBenefitsModalOpen(false)}
          />
          <div
            style={{ backdropFilter: 'blur(22px) saturate(180%)', WebkitBackdropFilter: 'blur(22px) saturate(180%)' }}
            className="relative z-10 w-full max-w-sm max-h-[82dvh] rounded-[24px] bg-white/82 border border-white/80 ring-1 ring-[#132217]/10 shadow-[0_24px_60px_rgba(19,34,23,0.24)] text-[#14261C] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#132217]/8 flex items-center justify-between gap-2">
              <div>
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#C2410C] m-0">
                  Koji People Perks
                </p>
                <h3 className="font-display font-extrabold text-sm text-[#14261C] m-0">
                  Aktifkan Kartu My Koji Kamu
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBenefitsModalOpen(false)}
                aria-label="Tutup popup benefit"
                className="w-7 h-7 rounded-full bg-[#132217]/8 hover:bg-[#132217]/14 flex items-center justify-center text-[#14261C] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto">
              <div className="relative overflow-hidden rounded-2xl bg-[#14261C] text-[#F7F6F2] px-3.5 py-3 flex items-center justify-between gap-3">
                <BotanicalLeavesAccent className="w-20 h-20 absolute -right-4 -bottom-5 opacity-20 pointer-events-none" />
                <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#EA580C] text-white flex items-center justify-center shrink-0">
                    <Gift className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#FDBA74] m-0">
                      My Koji Pass · Seed
                    </p>
                    <p className="font-display font-bold text-xs text-white m-0 truncate">
                      Bonus aktif saat daftar
                    </p>
                  </div>
                </div>
                <p className="relative z-10 font-display font-extrabold text-xl text-[#FDBA74] tabular-nums m-0 shrink-0">
                  +10
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {quickBenefits.map((b) => {
                  const Icon = b.icon;
                  return (
                    <div
                      key={b.title}
                      className="rounded-xl bg-white/85 border border-[#14261C]/10 p-2.5 flex items-start gap-2"
                    >
                      <div className="w-7 h-7 rounded-lg bg-[#F2ECE1] text-[#14261C] flex items-center justify-center shrink-0">
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display font-bold text-[11px] text-[#14261C] m-0 truncate">
                          {b.title}
                        </p>
                        <p className="text-[10px] text-[#5B635E] m-0 truncate">{b.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setBenefitsModalOpen(false);
                  openOnboarding();
                }}
                className="w-full h-10 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Mulai Daftar Gratis (+10 Poin)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= COMPACT iOS GLASS LEGAL MODAL ================= */}
      {legalDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#0B1710]/45 backdrop-blur-md"
            onClick={() => setLegalDoc(null)}
          />
          <div
            style={{ backdropFilter: 'blur(22px) saturate(180%)', WebkitBackdropFilter: 'blur(22px) saturate(180%)' }}
            className="relative z-10 w-full max-w-sm bg-white/85 border border-white/80 text-[#14261C] rounded-[24px] shadow-2xl max-h-[82dvh] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#132217]/8 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#C2410C] m-0">
                  Dokumen Resmi
                </p>
                <h3 className="font-display font-extrabold text-sm text-[#14261C] m-0 truncate">
                  {legalDoc === 'terms' ? siteConfig.legal.termsTitle : siteConfig.legal.privacyTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                aria-label="Tutup dokumen legal"
                className="w-7 h-7 rounded-full bg-[#132217]/8 flex items-center justify-center text-[#14261C] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto text-[11.5px] text-[#39423C] leading-relaxed">
              <p className="whitespace-pre-line m-0">
                {legalDoc === 'terms' ? siteConfig.legal.termsBody : siteConfig.legal.privacyBody}
              </p>
            </div>

            <div className="px-4 py-3 border-t border-[#132217]/8 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setLegalDoc(null);
                  openOnboarding();
                }}
                className="flex-1 h-9 rounded-full bg-[#EA580C] text-white text-xs font-bold cursor-pointer"
              >
                Gabung Gratis (+10 Poin)
              </button>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="px-4 h-9 rounded-full bg-[#132217]/8 text-[#14261C] text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
