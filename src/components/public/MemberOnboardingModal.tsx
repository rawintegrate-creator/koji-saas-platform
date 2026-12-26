import React, { useEffect, useState } from 'react';
import { getRedirectResult, signInWithPopup, signInWithRedirect } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  Coffee,
  Gift,
  Link2,
  Loader2,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { auth, googleProvider } from '../../firebase';
import {
  MemberApiError,
  registerMemberAccount,
  requestLegacyAccountLink,
  type ServerMemberProfile,
} from '../../services/memberService';
import {
  describeAuthFailure,
  getCurrentAuthDomain,
  isPopupDismissal,
  isUnauthorizedDomainError,
  shouldFallbackToRedirect,
  validateFirebaseRuntimeConfig,
} from '../../utils/authFailure';
import firebaseConfig from '../../firebase-applet-config.json';
import { BotanicalLeavesAccent, KojiLogoMark, QrCodeMatrix } from '../shared/KojiBrand';

type OnboardingStep = 'benefits' | 'legal' | 'form' | 'welcome_card';
type LegalTab = 'terms' | 'privacy';

export function MemberOnboardingModal() {
  const {
    onboardingOpen,
    onboardingPrefill,
    closeOnboarding,
    siteConfig,
    login,
    navigate,
    showToast,
  } = useKoji();

  const [step, setStep] = useState<OnboardingStep>('benefits');
  const [legalTab, setLegalTab] = useState<LegalTab>('terms');
  const [showFullLegal, setShowFullLegal] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(true);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [googleIdToken, setGoogleIdToken] = useState<string | null>(null);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [domainCopied, setDomainCopied] = useState(false);
  const [authMethod, setAuthMethod] = useState<'native' | 'google'>('native');
  const [nativeMode, setNativeMode] = useState<'register' | 'login'>('register');
  const [nativePassword, setNativePassword] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [legacyMemberCode, setLegacyMemberCode] = useState<string | null>(null);
  const [linkSubmitted, setLinkSubmitted] = useState(false);
  const [createdMember, setCreatedMember] = useState<ServerMemberProfile | null>(null);
  const [bonusAwarded, setBonusAwarded] = useState(10);

  useEffect(() => {
    if (!onboardingOpen) return;
    const hasVerifiedGoogle = Boolean(onboardingPrefill?.googleVerified && onboardingPrefill?.googleIdToken);
    setStep(hasVerifiedGoogle ? 'legal' : 'benefits');
    setLegalTab('terms');
    setShowFullLegal(false);
    setAcceptedTerms(false);
    setMarketingConsent(true);
    setName(onboardingPrefill?.name || '');
    setPhone(onboardingPrefill?.phone || '');
    setEmail(onboardingPrefill?.email || '');
    setGoogleIdToken(hasVerifiedGoogle ? onboardingPrefill?.googleIdToken || null : null);
    setGoogleConnected(hasVerifiedGoogle);
    setGoogleNotice(null);
    setFormError(null);
    setLegacyMemberCode(onboardingPrefill?.legacyMemberCode || null);
    setLinkSubmitted(false);
    setCreatedMember(null);
    setBonusAwarded(10);
  }, [onboardingOpen, onboardingPrefill]);

  // Resume Google connection after full-page redirect fallback.
  useEffect(() => {
    let cancelled = false;
    getRedirectResult(auth)
      .then(async (cred) => {
        if (cancelled || !cred?.user) return;
        const user = cred.user;
        const token = await user.getIdToken(true);
        if (cancelled) return;
        if (user.email) setEmail(user.email);
        if (user.displayName) setName((prev) => prev.trim() || user.displayName || prev);
        setGoogleIdToken(token);
        setGoogleConnected(true);
      })
      .catch((err) => {
        if (!cancelled) setGoogleNotice(describeAuthFailure(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!onboardingOpen) return null;

  const benefits = [
    {
      icon: Star,
      title: 'Poin Koji Otomatis',
      desc: '1 poin tiap kelipatan Rp 5.000 belanja bersih lunas di semua kanal.',
    },
    {
      icon: Award,
      title: 'Tier Naik Terus',
      desc: 'Seed → Brew → Roast → Reserve. Tukar poin tak pernah menurunkan tier.',
    },
    {
      icon: Sparkles,
      title: '3 Daypart Habit Pass',
      desc: 'Cap rutin Kopag, Daylight & After Dark buat reward minuman.',
    },
    {
      icon: Coffee,
      title: 'Order Cepat & Group Order',
      desc: 'Pesan Dine-In, Takeaway, atau Shipping plus patungan satu meja.',
    },
  ];

  const handleConnectGoogle = async () => {
    setGoogleNotice(null);
    setUnauthorizedHost(null);
    setDomainCopied(false);
    setFormError(null);
    setLegacyMemberCode(null);
    setLinkSubmitted(false);
    const cfgCheck = validateFirebaseRuntimeConfig(firebaseConfig);
    if (!cfgCheck.ok) {
      setGoogleNotice(`Konfigurasi Firebase belum lengkap (${cfgCheck.missing.join(', ')}). Hubungi admin platform.`);
      return;
    }
    setGoogleBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      const token = await user.getIdToken(true);
      if (user.email) setEmail(user.email);
      if (user.displayName && !name.trim()) setName(user.displayName);
      setGoogleIdToken(token);
      setGoogleConnected(true);
      showToast('Akun Google terverifikasi! Lengkapi profil untuk mengaktifkan kartu.', 'success');
    } catch (err) {
      if (isPopupDismissal(err)) {
        setGoogleBusy(false);
        return;
      }
      if (isUnauthorizedDomainError(err)) {
        setUnauthorizedHost(getCurrentAuthDomain() || 'localhost');
        setGoogleNotice(describeAuthFailure(err));
        setGoogleBusy(false);
        return;
      }
      if (shouldFallbackToRedirect(err)) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          if (isUnauthorizedDomainError(redirectErr)) {
            setUnauthorizedHost(getCurrentAuthDomain() || 'localhost');
          }
          setGoogleNotice(describeAuthFailure(redirectErr));
          setGoogleBusy(false);
          return;
        }
      }
      setGoogleNotice(describeAuthFailure(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setLegacyMemberCode(null);
    setLinkSubmitted(false);

    // Self-Hosted Native KOJI Auth (Zero Firebase dependency — works on ANY domain!)
    if (authMethod === 'native') {
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = name.trim();
      const cleanPhone = phone.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setFormError('Masukkan alamat email yang valid.');
        return;
      }
      if (nativePassword.length < 6) {
        setFormError('Password minimal 6 karakter.');
        return;
      }
      if (nativeMode === 'register' && cleanName.length < 2) {
        setFormError('Masukkan nama lengkap minimal 2 karakter.');
        return;
      }
      setSubmitting(true);
      try {
        const endpoint =
          nativeMode === 'register'
            ? '/api/public/members/register-native'
            : '/api/public/members/login-native';
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenantSlug: 'koji-space',
            email: cleanEmail,
            password: nativePassword,
            name: cleanName,
            phone: cleanPhone,
            marketingConsent,
          }),
        });
        const json = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          setFormError(json.error || 'Gagal memproses akun member.');
          return;
        }
        setCreatedMember(json.member);
        setBonusAwarded(Number(json.bonusAwarded || 0));
        login({
          name: json.member.name,
          phone: json.member.phone || '',
          email: json.member.email,
          memberId: json.member.memberCode,
          points: Number(json.member.points || 0),
          lifetimePoints: Number(json.member.lifetimePoints || 0),
          tier: json.member.tier || 'Seed',
          skipNavigate: true,
          silentToast: true,
        });
        setStep('welcome_card');
      } catch {
        setFormError('Gagal menghubungi server autentikasi.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!googleConnected || !googleIdToken) {
      setFormError('Autentikasi Akun Google wajib diselesaikan terlebih dahulu.');
      return;
    }

    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    if (cleanName.length < 2) {
      setFormError('Masukkan nama panggilan atau nama lengkap minimal 2 karakter.');
      return;
    }
    if (cleanPhone && cleanPhone.replace(/\D+/g, '').length < 10) {
      setFormError('Masukkan nomor WhatsApp yang valid (contoh: 081234567890).');
      return;
    }

    setSubmitting(true);
    try {
      const freshToken = auth.currentUser ? await auth.currentUser.getIdToken(true) : googleIdToken;
      const result = await registerMemberAccount({
        idToken: freshToken,
        name: cleanName,
        phone: cleanPhone || undefined,
        acceptedTerms: true,
        marketingConsent,
      });
      setCreatedMember(result.member);
      setBonusAwarded(result.bonusAwarded);
      login({
        name: result.member.name,
        phone: result.member.phone,
        email: result.member.email,
        memberId: result.member.memberCode,
        points: result.member.points,
        lifetimePoints: result.member.lifetimePoints,
        tier: result.member.tier,
        skipNavigate: true,
        silentToast: true,
      });
      setStep('welcome_card');
    } catch (err) {
      if (err instanceof MemberApiError && err.status === 409 && err.code === 'ACCOUNT_LINK_REQUIRED') {
        setLegacyMemberCode(err.memberCode || null);
      }
      setFormError(err instanceof Error ? err.message : 'Gagal mendaftarkan akun. Coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestLegacyLink = async () => {
    if (!legacyMemberCode || !googleIdToken) return;
    setSubmitting(true);
    try {
      const freshToken = auth.currentUser ? await auth.currentUser.getIdToken(true) : googleIdToken;
      const res = await requestLegacyAccountLink(legacyMemberCode, freshToken);
      setLinkSubmitted(true);
      setFormError(res.message);
      showToast('Permintaan penautan Akun Google berhasil dikirim.', 'success');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengajukan penautan akun.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinish = (destination: 'home' | 'catalog') => {
    closeOnboarding();
    if (createdMember) {
      showToast(
        bonusAwarded > 0
          ? `Selamat datang, ${createdMember.name.split(' ')[0]}! +${bonusAwarded} Poin Koji aktif di kartumu.`
          : `Selamat datang kembali, ${createdMember.name.split(' ')[0]}!`
      );
    }
    navigate(destination);
  };

  const stepIndex = step === 'benefits' ? 1 : step === 'legal' ? 2 : step === 'form' ? 3 : 3;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Daftar Member Koji People"
    >
      <div
        className="fixed inset-0 bg-[#0B1610]/45 backdrop-blur-md"
        onClick={step === 'welcome_card' ? () => handleFinish('home') : closeOnboarding}
      />

      <div
        style={{
          backdropFilter: 'blur(22px) saturate(180%)',
          WebkitBackdropFilter: 'blur(22px) saturate(180%)',
        }}
        className="relative z-10 w-full max-w-sm max-h-[82dvh] bg-white/82 text-[#14261C] rounded-[24px] shadow-[0_24px_60px_rgba(19,34,23,0.24)] border border-white/80 ring-1 ring-[#132217]/10 flex flex-col overflow-hidden"
      >
        {step !== 'welcome_card' && (
          <div className="px-4 py-3 border-b border-[#132217]/8 bg-white/45 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {step !== 'benefits' && (
                <button
                  type="button"
                  onClick={() => setStep(step === 'form' ? 'legal' : 'benefits')}
                  aria-label="Langkah sebelumnya"
                  className="w-7 h-7 rounded-full hover:bg-[#132217]/8 flex items-center justify-center text-[#14261C] transition-colors shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              )}
              <div className="min-w-0">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#C2410C] tabular-nums m-0">
                  Langkah {stepIndex} dari 3
                </p>
                <h2 className="font-display font-extrabold text-sm text-[#14261C] leading-tight truncate m-0">
                  {step === 'benefits'
                    ? 'Kenapa Gabung Koji People?'
                    : step === 'legal'
                    ? 'Ketentuan & Privasi'
                    : 'Aktifkan dengan Google'}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={closeOnboarding}
              aria-label="Tutup pendaftaran"
              className="w-7 h-7 rounded-full bg-[#132217]/8 hover:bg-[#132217]/14 flex items-center justify-center text-[#14261C] transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {step !== 'welcome_card' && (
          <div className="h-1 w-full bg-[#132217]/8 shrink-0">
            <div
              className="h-full bg-[#EA580C] transition-all duration-300"
              style={{ width: `${(stepIndex / 3) * 100}%` }}
            />
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5">
          {step === 'benefits' && (
            <div className="space-y-4">
              <div className="relative overflow-hidden rounded-2xl bg-[#14261C] text-[#FAF8F4] p-4 sm:p-5">
                <BotanicalLeavesAccent className="w-28 h-28 absolute -right-6 -bottom-6 opacity-20 pointer-events-none" />
                <div className="relative z-10 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FDBA74]">
                      Bonus Member Baru
                    </p>
                    <p className="font-display font-extrabold text-xl sm:text-2xl leading-tight text-white tabular-nums">
                      +10 Poin Koji Langsung
                    </p>
                    <p className="text-xs text-[#E7E3D8] leading-relaxed">
                      Securely access your KOJI SPACE membership using your Google Account.
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-[#EA580C] text-white flex items-center justify-center shrink-0">
                    <Gift className="w-6 h-6" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {benefits.map((b) => {
                  const Icon = b.icon;
                  return (
                    <div
                      key={b.title}
                      className="rounded-2xl bg-white border border-[#E6E0D6] p-3.5 flex items-start gap-3"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#F2ECE1] text-[#14261C] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display font-bold text-sm text-[#14261C] leading-snug">
                          {b.title}
                        </p>
                        <p className="text-xs text-[#4C554F] mt-0.5 leading-relaxed">
                          {b.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-[#EFEBE3] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#3A433D]">
                <ShieldCheck className="w-4 h-4 text-[#14261C] shrink-0" />
                <span>Setiap akun dilindungi verifikasi Google Account agar poin tetap aman.</span>
              </div>
            </div>
          )}

          {step === 'legal' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 p-1 rounded-xl bg-[#EAE4DA]">
                <button
                  type="button"
                  onClick={() => setLegalTab('terms')}
                  className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    legalTab === 'terms'
                      ? 'bg-white text-[#14261C] shadow-xs'
                      : 'text-[#515953] hover:text-[#14261C]'
                  }`}
                >
                  Ketentuan Layanan
                </button>
                <button
                  type="button"
                  onClick={() => setLegalTab('privacy')}
                  className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    legalTab === 'privacy'
                      ? 'bg-white text-[#14261C] shadow-xs'
                      : 'text-[#515953] hover:text-[#14261C]'
                  }`}
                >
                  Kebijakan Privasi
                </button>
              </div>

              <div className="rounded-2xl bg-white border border-[#E6E0D6] p-4 space-y-3 text-xs sm:text-[13px] text-[#353E38] leading-relaxed">
                {legalTab === 'terms' ? (
                  <>
                    <p className="font-display font-bold text-sm text-[#14261C]">
                      Ringkasan Singkat Ketentuan {siteConfig.storeInfo.name}
                    </p>
                    <ul className="space-y-2 list-disc pl-4">
                      <li>
                        <strong>Gratis &amp; Permanen:</strong> Akun {siteConfig.branding.memberAppName} tidak dipungut biaya keanggotaan apa pun.
                      </li>
                      <li>
                        <strong>Akun Terverifikasi Google:</strong> Identitas member wajib terhubung ke Akun Google agar saldo poin dan voucher aman.
                      </li>
                      <li>
                        <strong>Poin &amp; Tier Jujur:</strong> 1 {siteConfig.branding.pointsCurrencyName} per kelipatan Rp 5.000 belanja bersih lunas.
                      </li>
                    </ul>
                  </>
                ) : (
                  <>
                    <p className="font-display font-bold text-sm text-[#14261C]">
                      Cara Kami Menjaga Data Kamu
                    </p>
                    <ul className="space-y-2 list-disc pl-4">
                      <li>
                        <strong>Data Minimal:</strong> Kami menyimpan identitas Google terverifikasi, Nama, dan Nomor WhatsApp (opsional untuk info pesanan).
                      </li>
                      <li>
                        <strong>Tidak Dijual:</strong> Data kontakmu hanya dipakai untuk operasional pesanan &amp; benefit Koji People.
                      </li>
                      <li>
                        <strong>Akses Lokasi Opsional:</strong> Lokasi GPS hanya diminta saat menandai alamat pengantaran.
                      </li>
                    </ul>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowFullLegal((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#14261C] hover:text-[#C2410C] pt-1"
                >
                  <span>{showFullLegal ? 'Sembunyikan teks lengkap' : 'Baca teks lengkap resmi'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showFullLegal ? 'rotate-180' : ''}`}
                  />
                </button>
                {showFullLegal && (
                  <p className="pt-2 border-t border-[#ECE6DC] text-xs text-[#545D57] whitespace-pre-line leading-relaxed">
                    {legalTab === 'terms' ? siteConfig.legal.termsBody : siteConfig.legal.privacyBody}
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <label className="min-h-[48px] px-3.5 py-3 rounded-2xl bg-white border border-[#DCD5C9] flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#EA580C] shrink-0"
                  />
                  <span className="text-xs sm:text-[13px] font-medium text-[#14261C] leading-snug">
                    Saya sudah membaca &amp; menyetujui <strong>Ketentuan Layanan</strong> serta{' '}
                    <strong>Kebijakan Privasi</strong> {siteConfig.storeInfo.name}. <span className="text-[#C2410C]">*</span>
                  </span>
                </label>

                <label className="min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-[#F3EFE8] flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={marketingConsent}
                    onChange={(e) => setMarketingConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#14261C] shrink-0"
                  />
                  <span className="text-xs text-[#4C554F] leading-snug">
                    Kirimkan info promo &amp; voucher eksklusif member lewat WhatsApp (opsional).
                  </span>
                </label>
              </div>
            </div>
          )}

          {step === 'form' && (
            <form id="koji-member-signup-form" onSubmit={handleSubmit} className="space-y-4">
              {/* Primary Switch: Native Self-Hosted Auth (No Firebase Required) vs Google OAuth */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#132217]/8">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('native');
                    setFormError(null);
                  }}
                  className={`py-2 px-3 rounded-full text-xs font-bold transition cursor-pointer ${
                    authMethod === 'native' ? 'bg-[#1A3A24] text-white shadow-xs' : 'text-[#2E3F30]'
                  }`}
                >
                  Email &amp; Password (Langsung)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('google');
                    setFormError(null);
                  }}
                  className={`py-2 px-3 rounded-full text-xs font-bold transition cursor-pointer ${
                    authMethod === 'google' ? 'bg-[#1A3A24] text-white shadow-xs' : 'text-[#2E3F30]'
                  }`}
                >
                  Google (Opsional)
                </button>
              </div>

              {authMethod === 'native' ? (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#14261C]">
                      {nativeMode === 'register' ? 'Daftar Member Baru (Tanpa Firebase)' : 'Masuk Akun Member'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNativeMode((m) => (m === 'register' ? 'login' : 'register'));
                        setFormError(null);
                      }}
                      className="font-bold text-[#1A3A24] underline cursor-pointer"
                    >
                      {nativeMode === 'register' ? 'Sudah punya akun? Masuk' : 'Daftar baru'}
                    </button>
                  </div>
                  {nativeMode === 'register' && (
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama Lengkap *"
                      className="w-full min-h-[44px] px-4 rounded-2xl bg-white border border-[#D7D0C4] text-sm text-[#14261C] placeholder:text-[#8E9690] focus:outline-none focus:ring-2 focus:ring-[#1A3A24]/25 focus:border-[#1A3A24]"
                    />
                  )}
                  <input
                    type="email"
                    required
                    maxLength={120}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Alamat Email *"
                    className="w-full min-h-[44px] px-4 rounded-2xl bg-white border border-[#D7D0C4] text-sm text-[#14261C] placeholder:text-[#8E9690] focus:outline-none focus:ring-2 focus:ring-[#1A3A24]/25 focus:border-[#1A3A24]"
                  />
                  {nativeMode === 'register' && (
                    <input
                      type="tel"
                      inputMode="tel"
                      maxLength={24}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Nomor WhatsApp (opsional)"
                      className="w-full min-h-[44px] px-4 rounded-2xl bg-white border border-[#D7D0C4] text-sm text-[#14261C] placeholder:text-[#8E9690] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1A3A24]/25 focus:border-[#1A3A24]"
                    />
                  )}
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={nativePassword}
                    onChange={(e) => setNativePassword(e.target.value)}
                    placeholder="Password (min. 6 karakter) *"
                    className="w-full min-h-[44px] px-4 rounded-2xl bg-white border border-[#D7D0C4] text-sm text-[#14261C] placeholder:text-[#8E9690] focus:outline-none focus:ring-2 focus:ring-[#1A3A24]/25 focus:border-[#1A3A24]"
                  />
                  <p className="text-[11px] text-[#5A6A5C] m-0">
                    Autentikasi berjalan 100% di server sendiri (scrypt hash + SQLite) — tanpa ketergantungan Firebase Console.
                  </p>
                </div>
              ) : (
                <>
              {/* Step 1 inside form: Optional Google Authentication */}
              <div className="space-y-2">
                {googleConnected && googleIdToken ? (
                  <div className="rounded-2xl bg-[#E7F2EB] border border-[#BFD8C7] px-4 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-5 h-5 text-[#1B5E38] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#14261C] m-0">Akun Google Terverifikasi</p>
                        <p className="text-xs text-[#315540] truncate m-0">{email}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleConnectGoogle}
                      disabled={googleBusy}
                      className="text-xs font-semibold text-[#1B5E38] hover:underline shrink-0 cursor-pointer"
                    >
                      Ganti
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleConnectGoogle}
                    disabled={googleBusy}
                    className="w-full min-h-[48px] px-4 rounded-full bg-[#14261C] hover:bg-[#1E3B2B] text-[#F7F6F2] text-xs font-display font-bold tracking-wide flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-65"
                  >
                    {googleBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center text-[11px] font-extrabold text-[#DC2626] shrink-0">
                        G
                      </span>
                    )}
                    <span className="whitespace-nowrap">CONTINUE WITH GOOGLE</span>
                  </button>
                )}

                {googleNotice && (
                  <div className="text-xs text-[#9A3412] bg-[#FFF4ED] border border-[#F8D4BD] rounded-xl px-3.5 py-2.5 space-y-2">
                    <p className="leading-relaxed m-0">{googleNotice}</p>
                    {unauthorizedHost && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <code className="px-2 py-1 rounded-lg bg-white border border-[#F8D4BD] font-mono text-[11px] text-[#7C2D12]">
                          {unauthorizedHost}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(unauthorizedHost);
                            setDomainCopied(true);
                            setTimeout(() => setDomainCopied(false), 2000);
                          }}
                          className="px-3 py-1 rounded-full bg-[#1A3A24] text-white text-[11px] font-bold cursor-pointer"
                        >
                          {domainCopied ? 'Domain Disalin ✓' : 'Salin Domain'}
                        </button>
                      </div>
                    )}
                    <p className="text-[11px] text-[#7C2D12]/80 m-0">
                      Anda tetap dapat menjelajahi menu sebagai tamu. Verifikasi akun Google wajib sebelum mengaktifkan poin &amp; transaksi member.
                    </p>
                  </div>
                )}
              </div>

              {/* Step 2 inside form: Profile & Phone collection ONLY AFTER Google auth */}
              {googleConnected && googleIdToken && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label htmlFor="member-signup-name" className="block text-xs font-bold text-[#14261C] mb-1.5">
                      Nama Panggilan / Lengkap <span className="text-[#C2410C]">*</span>
                    </label>
                    <input
                      id="member-signup-name"
                      type="text"
                      required
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Raka Pratama"
                      className="w-full min-h-[46px] px-4 rounded-2xl bg-white border border-[#D7D0C4] text-sm text-[#14261C] placeholder:text-[#8E9690] focus:outline-none focus:ring-2 focus:ring-[#EA580C]/25 focus:border-[#EA580C]"
                    />
                  </div>

                  <div>
                    <label htmlFor="member-signup-phone" className="block text-xs font-bold text-[#14261C] mb-1.5">
                      Nomor WhatsApp <span className="text-[#787F7A] font-normal">(opsional, untuk info pesanan)</span>
                    </label>
                    <input
                      id="member-signup-phone"
                      type="tel"
                      inputMode="tel"
                      maxLength={24}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0812 3456 7890"
                      className="w-full min-h-[46px] px-4 rounded-2xl bg-white border border-[#D7D0C4] text-sm text-[#14261C] placeholder:text-[#8E9690] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#EA580C]/25 focus:border-[#EA580C]"
                    />
                  </div>
                </div>
              )}
                </>
              )}

              {formError && (
                <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 space-y-2">
                  <p className="text-xs font-medium text-[#B91C1C] m-0">{formError}</p>
                  {legacyMemberCode && !linkSubmitted && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleRequestLegacyLink}
                      className="w-full h-9 rounded-full bg-[#14261C] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Ajukan Penautan Akun {legacyMemberCode}</span>
                    </button>
                  )}
                </div>
              )}
            </form>
          )}

          {step === 'welcome_card' && createdMember && (
            <div className="py-2 space-y-5 text-center">
              <div className="space-y-1">
                <div className="w-12 h-12 rounded-full bg-[#E7F2EB] text-[#1B5E38] flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6" />
                </div>
                <h2 className="font-display font-extrabold text-2xl text-[#14261C] [text-wrap:balance]">
                  {bonusAwarded > 0 ? `Kartu My Koji Kamu Aktif!` : `Selamat Datang Kembali!`}
                </h2>
                <p className="text-xs sm:text-sm text-[#4C554F]">
                  {bonusAwarded > 0
                    ? `+${bonusAwarded} Poin Koji sudah masuk ke dompet membermu.`
                    : `Akun ${createdMember.memberCode} sudah terhubung kembali.`}
                </p>
              </div>

              <div className="relative overflow-hidden rounded-[24px] bg-[#14261C] text-[#FAF8F4] p-5 text-left shadow-xl">
                <BotanicalLeavesAccent className="w-36 h-36 absolute -right-8 -bottom-10 opacity-20 pointer-events-none" />
                <div className="relative z-10 flex items-center justify-between gap-2 pb-4 border-b border-white/15">
                  <div className="flex items-center gap-2">
                    <KojiLogoMark
                      variant={siteConfig.branding.logoVariant}
                      customLogoUrl={siteConfig.branding.customLogoUrl}
                      darkLogoUrl={siteConfig.branding.darkLogoUrl}
                      darkMode
                      className="w-6 h-6"
                    />
                    <span className="font-display font-bold text-sm tracking-tight text-white">
                      My Koji Pass
                    </span>
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#FDBA74]">
                    {createdMember.tier} Member
                  </span>
                </div>

                <div className="relative z-10 pt-4 flex items-end justify-between gap-4">
                  <div className="space-y-3 min-w-0">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#C7C2B6]">Nama Member</p>
                      <p className="font-display font-extrabold text-lg text-white truncate">
                        {createdMember.name}
                      </p>
                      <p className="font-mono text-xs text-[#E7E3D8] mt-0.5">
                        {createdMember.memberCode}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#C7C2B6]">Saldo Poin</p>
                      <p className="font-display font-extrabold text-2xl text-[#FDBA74] tabular-nums leading-none mt-0.5">
                        {createdMember.points}{' '}
                        <span className="text-xs font-semibold text-white/80">
                          {siteConfig.branding.pointsCurrencyName}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-white shrink-0">
                    <QrCodeMatrix value={`KOJI:${createdMember.memberCode}`} size={68} />
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleFinish('catalog')}
                  className="w-full min-h-[50px] rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#EA580C]/25 transition-colors cursor-pointer"
                >
                  <span>Mulai Pesan Kopi</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleFinish('home')}
                  className="w-full min-h-[44px] rounded-full text-xs font-semibold text-[#4C554F] hover:text-[#14261C] transition-colors cursor-pointer"
                >
                  Ke Beranda Dulu
                </button>
              </div>
            </div>
          )}
        </div>

        {step !== 'welcome_card' && (
          <div className="px-4 py-3 border-t border-[#132217]/8 bg-white/55 shrink-0">
            {step === 'benefits' && (
              <button
                type="button"
                onClick={() => setStep('legal')}
                className="w-full h-10 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-[#EA580C]/20 transition-colors cursor-pointer"
              >
                <span>Lanjut, Mau Gabung</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {step === 'legal' && (
              <button
                type="button"
                disabled={!acceptedTerms}
                onClick={() => setStep('form')}
                className="w-full h-10 rounded-full bg-[#1A3A24] hover:bg-[#274C32] disabled:bg-[#D5CEC2] disabled:text-[#787F7A] text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Setuju &amp; Lanjutkan</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {step === 'form' && (
              <button
                type="submit"
                form="koji-member-signup-form"
                disabled={submitting || (authMethod === 'google' && (!googleConnected || !googleIdToken))}
                className="w-full h-10 rounded-full bg-[#1A3A24] hover:bg-[#274C32] disabled:bg-[#D5CEC2] disabled:text-[#787F7A] text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-[#1A3A24]/20 transition-colors cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Mengaktifkan Kartu...</span>
                  </>
                ) : (
                  <>
                    <span>Aktifkan Kartu My Koji Saya</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
