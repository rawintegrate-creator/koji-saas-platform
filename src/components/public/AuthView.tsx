import React, { useState } from 'react';
import { getRedirectResult, signInWithPopup, signInWithRedirect } from 'firebase/auth';
import {
  Award,
  Coffee,
  Gift,
  Link2,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  User,
  X,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { auth, googleProvider } from '../../firebase';
import {
  loginMemberWithGoogleToken,
  MemberApiError,
  requestLegacyAccountLink,
} from '../../services/memberService';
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
  const [benefitsModalOpen, setBenefitsModalOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);
  const [internalLang, setInternalLang] = useState<'ID' | 'EN'>('ID');
  const lang = controlledLang ?? internalLang;
  const toggleLang = onToggleLang ?? (() => setInternalLang((prev) => (prev === 'ID' ? 'EN' : 'ID')));

  const [googleBusy, setGoogleBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [legacyLinkState, setLegacyLinkState] = useState<{
    memberCode: string;
    idToken: string;
    submitted: boolean;
    message: string;
  } | null>(null);
  const [linkingBusy, setLinkingBusy] = useState(false);

  const finishGoogleSignIn = async (cred: { user: import('firebase/auth').User }) => {
    const user = cred.user;
    const idToken = await user.getIdToken(true);
    try {
      const member = await loginMemberWithGoogleToken(idToken);
      setLegacyLinkState(null);
      setAuthError(null);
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
        setAuthError(null);
        setLegacyLinkState(null);
        openOnboarding({
          name: err.googleProfile?.name || user.displayName || '',
          email: err.googleProfile?.email || user.email || '',
          googleIdToken: idToken,
          googleVerified: true,
        });
        showToast(
          'Akun Google terverifikasi! Lengkapi profil untuk mengaktifkan kartu & klaim +10 Poin.',
          'info'
        );
        return;
      }
      if (err instanceof MemberApiError && err.status === 409 && err.code === 'ACCOUNT_LINK_REQUIRED') {
        setAuthError(err.message);
        setLegacyLinkState({
          memberCode: err.memberCode || '',
          idToken,
          submitted: false,
          message: err.message,
        });
        return;
      }
      setAuthError(err instanceof Error ? err.message : 'Gagal masuk dengan Akun Google.');
    }
  };

  // Resume login after full-page Google redirect fallback.
  React.useEffect(() => {
    let cancelled = false;
    getRedirectResult(auth)
      .then(async (cred) => {
        if (!cancelled && cred?.user) await finishGoogleSignIn(cred);
      })
      .catch((err) => {
        if (!cancelled) {
          setAuthError(describeAuthFailure(err));
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    setAuthError(null);
    setLegacyLinkState(null);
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
          return;
        } catch (redirectErr) {
          setAuthError(describeAuthFailure(redirectErr));
          setGoogleBusy(false);
          return;
        }
      }
      setAuthError(describeAuthFailure(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmitLegacyLink = async () => {
    if (!legacyLinkState?.memberCode || !legacyLinkState.idToken) return;
    setLinkingBusy(true);
    try {
      const res = await requestLegacyAccountLink(legacyLinkState.memberCode, legacyLinkState.idToken);
      setLegacyLinkState((prev) =>
        prev ? { ...prev, submitted: true, message: res.message } : null
      );
      showToast('Permintaan penautan Akun Google terkirim ke tim KOJI SPACE.', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal mengajukan penautan akun.');
    } finally {
      setLinkingBusy(false);
    }
  };

  const quickBenefits = [
    {
      icon: Star,
      title: lang === 'ID' ? 'Poin Otomatis' : 'Auto Points',
      desc: '1 pt / Rp 5k',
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
        {/* Left Brand Hero */}
        <div className="lg:col-span-5 relative bg-[#0F1E15] text-[#F7F6F2] px-4 py-3.5 sm:p-6 flex flex-col justify-between gap-2.5 shrink-0 lg:shrink overflow-hidden">
          <img
            src={siteConfig.photos.authBackground}
            alt="Suasana KOJI SPACE"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-38"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0F1E15]/80 via-[#14261C]/78 to-[#0B1710]/94" />

          <div className="relative z-10 space-y-2 sm:space-y-3">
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

        {/* Right Google-Only Authentication Panel */}
        <div className="lg:col-span-7 flex-1 min-h-0 px-4 py-5 sm:p-8 bg-[#F7F6F2] flex flex-col justify-between gap-4 overflow-y-auto">
          <div className="space-y-4 sm:space-y-5 my-auto">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#1B5E38]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Verified Google Identity</span>
              </div>
              <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#14261C] leading-tight m-0">
                {lang === 'ID' ? 'Selamat Datang di My Koji' : 'Welcome to My Koji'}
              </h2>
              <p className="text-xs sm:text-sm text-[#4A534D] leading-relaxed m-0">
                Securely access your KOJI SPACE membership using your Google Account.
              </p>
            </div>

            {authError && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 space-y-2.5">
                <p className="text-xs leading-relaxed text-amber-950 m-0">{authError}</p>
                {legacyLinkState && !legacyLinkState.submitted && legacyLinkState.memberCode && (
                  <button
                    type="button"
                    disabled={linkingBusy}
                    onClick={handleSubmitLegacyLink}
                    className="w-full h-9 px-4 rounded-full bg-[#14261C] hover:bg-[#1E3B2B] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {linkingBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" />
                    )}
                    <span>Ajukan Penautan Akun {legacyLinkState.memberCode}</span>
                  </button>
                )}
                {legacyLinkState?.submitted && (
                  <p className="text-[11px] font-semibold text-[#1B5E38] m-0">
                    {legacyLinkState.message}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={googleBusy}
                onClick={handleGoogleSignIn}
                className="w-full min-h-[52px] px-5 rounded-full bg-[#14261C] hover:bg-[#1E3B2B] text-[#F7F6F2] font-display font-bold text-sm tracking-wide transition-colors cursor-pointer inline-flex items-center justify-center gap-3 shadow-lg shadow-[#14261C]/15 disabled:opacity-65"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center text-xs font-extrabold text-[#DC2626] shrink-0">
                    G
                  </span>
                )}
                <span>{googleBusy ? 'VERIFYING GOOGLE ACCOUNT...' : 'CONTINUE WITH GOOGLE'}</span>
              </button>

              <p className="text-[11px] text-[#5B635E] text-center leading-snug m-0">
                {lang === 'ID'
                  ? 'Demi keamanan poin & transaksi, login hanya didukung melalui Akun Google terverifikasi.'
                  : 'For your points and order security, member sign-in requires a verified Google Account.'}
              </p>
            </div>

            <div className="hidden sm:grid grid-cols-4 gap-2 pt-2">
              {quickBenefits.map((b) => {
                const Icon = b.icon;
                return (
                  <button
                    key={b.title}
                    type="button"
                    onClick={() => setBenefitsModalOpen(true)}
                    className="rounded-xl bg-white border border-[#14261C]/10 p-2.5 text-left hover:border-[#1C4B2C]/30 cursor-pointer transition-colors"
                  >
                    <Icon className="w-3.5 h-3.5 text-[#14261C] mb-1" />
                    <p className="font-display font-bold text-[10.5px] text-[#14261C] m-0 truncate">
                      {b.title}
                    </p>
                    <p className="text-[9.5px] text-[#5B635E] m-0 truncate">{b.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 pr-36 sm:pr-0 pb-[max(4px,env(safe-area-inset-bottom))] sm:pb-0 border-t border-[#14261C]/10 text-[10.5px] shrink-0">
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
              {lang === 'ID' ? 'Tentang Member →' : 'About Membership →'}
            </button>
          </div>
        </div>
      </div>

      {/* Benefits Modal */}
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
                      Bonus aktif saat daftar dengan Google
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
                disabled={googleBusy}
                onClick={() => {
                  setBenefitsModalOpen(false);
                  void handleGoogleSignIn();
                }}
                className="w-full h-10 rounded-full bg-[#14261C] hover:bg-[#1E3B2B] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span className="w-4 h-4 rounded-full bg-white flex items-center justify-center text-[10px] font-extrabold text-[#DC2626] shrink-0">
                  G
                </span>
                <span>CONTINUE WITH GOOGLE</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Legal Modal */}
      {legalDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#0B1610]/45 backdrop-blur-md"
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
                  void handleGoogleSignIn();
                }}
                className="flex-1 h-9 rounded-full bg-[#14261C] text-white text-xs font-bold cursor-pointer"
              >
                CONTINUE WITH GOOGLE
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
