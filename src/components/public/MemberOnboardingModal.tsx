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
  Loader2,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { auth, googleProvider } from '../../firebase';
import {
  registerMemberAccount,
  type ServerMemberProfile,
} from '../../services/memberService';
import { describeAuthFailure, isPopupDismissal, shouldFallbackToRedirect } from '../../utils/authFailure';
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
  const [firebaseUid, setFirebaseUid] = useState<string | undefined>(undefined);
  const [authMethod, setAuthMethod] = useState<'google' | 'gmail' | 'whatsapp'>('whatsapp');
  const [googleConnected, setGoogleConnected] = useState(false);
  const [showManualEmail, setShowManualEmail] = useState(false);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdMember, setCreatedMember] = useState<ServerMemberProfile | null>(null);
  const [bonusAwarded, setBonusAwarded] = useState(10);

  useEffect(() => {
    if (!onboardingOpen) return;
    setStep('benefits');
    setLegalTab('terms');
    setShowFullLegal(false);
    setAcceptedTerms(false);
    setMarketingConsent(true);
    setName(onboardingPrefill?.name || '');
    setPhone(onboardingPrefill?.phone || '');
    setEmail(onboardingPrefill?.email || '');
    setFirebaseUid(onboardingPrefill?.firebaseUid);
    setAuthMethod(onboardingPrefill?.authMethod || 'whatsapp');
    setGoogleConnected(Boolean(onboardingPrefill?.email && onboardingPrefill.authMethod === 'google'));
    setShowManualEmail(Boolean(onboardingPrefill?.email && onboardingPrefill.authMethod === 'gmail'));
    setGoogleNotice(null);
    setFormError(null);
    setCreatedMember(null);
    setBonusAwarded(10);
  }, [onboardingOpen, onboardingPrefill]);

  // Resume hubung-Google setelah fallback full-page redirect kembali ke halaman.
  useEffect(() => {
    let cancelled = false;
    getRedirectResult(auth)
      .then((cred) => {
        if (cancelled || !cred?.user) return;
        const user = cred.user;
        if (user.email) setEmail(user.email);
        if (user.displayName) setName((prev) => prev.trim() || user.displayName || prev);
        setFirebaseUid(user.uid);
        setAuthMethod('google');
        setGoogleConnected(true);
        setShowManualEmail(false);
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
      desc: '1 poin tiap kelipatan Rp 10.000 belanja lunas di semua kanal.',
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
    setGoogleBusy(true);
    setGoogleNotice(null);
    setFormError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      if (user.email) setEmail(user.email);
      if (user.displayName && !name.trim()) setName(user.displayName);
      setFirebaseUid(user.uid);
      setAuthMethod('google');
      setGoogleConnected(true);
      setShowManualEmail(false);
      showToast('Akun Google terhubung! Lengkapi nomor WhatsApp kamu.', 'success');
    } catch (err) {
      if (isPopupDismissal(err)) {
        setGoogleBusy(false);
        return;
      }
      if (shouldFallbackToRedirect(err)) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return; // halaman penuh Google — dilanjutkan oleh getRedirectResult di bawah
        } catch (redirectErr) {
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
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setFormError('Masukkan nama panggilan atau nama lengkap minimal 2 karakter.');
      return;
    }
    if (cleanPhone.replace(/\D+/g, '').length < 10) {
      setFormError('Masukkan nomor WhatsApp yang aktif (contoh: 081234567890).');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Format alamat Gmail belum tepat.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await registerMemberAccount({
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail || undefined,
        acceptedTerms: true,
        marketingConsent,
        authMethod: googleConnected ? 'google' : cleanEmail ? 'gmail' : authMethod,
        firebaseUid,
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
      setFormError(err instanceof Error ? err.message : 'Gagal mendaftarkan akun. Coba lagi.');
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
        {/* Header with step indicator */}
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
                    : 'Daftar Kilat 10 Detik'}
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

        {/* Slim progress track */}
        {step !== 'welcome_card' && (
          <div className="h-1 w-full bg-[#132217]/8 shrink-0">
            <div
              className="h-full bg-[#EA580C] transition-all duration-300"
              style={{ width: `${(stepIndex / 3) * 100}%` }}
            />
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5">
          {step === 'benefits' && (
            <div className="space-y-4">
              {/* Welcome bonus banner */}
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
                      Gratis seumur hidup. Cukup Nama &amp; Nomor WhatsApp, tanpa password ribet.
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-[#EA580C] text-white flex items-center justify-center shrink-0">
                    <Gift className="w-6 h-6" />
                  </div>
                </div>
              </div>

              {/* 4 Real Benefits */}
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
                <span>Voucher Rp 5.000 &amp; Voucher Beans Rp 15.000 menanti begitu poin terkumpul.</span>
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
                        <strong>Poin &amp; Tier Jujur:</strong> 1 {siteConfig.branding.pointsCurrencyName} per kelipatan Rp 10.000 belanja lunas. Menukar voucher tidak pernah menurunkan tier.
                      </li>
                      <li>
                        <strong>Pembayaran Transparan:</strong> Transaksi QRIS sesuai nominal akhir yang tertera sebelum bayar.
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
                        <strong>Data Minimal:</strong> Kami hanya menyimpan Nama, Nomor WhatsApp, dan Gmail (opsional) untuk kartu member &amp; riwayat poin.
                      </li>
                      <li>
                        <strong>Tidak Dijual:</strong> Data kontakmu hanya dipakai untuk operasional pesanan &amp; benefit Koji People—tidak pernah dijual ke pihak ketiga.
                      </li>
                      <li>
                        <strong>Akses Lokasi Opsional:</strong> Lokasi GPS hanya diminta saat kamu menandai alamat pengantaran sendiri.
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
              <p className="text-xs sm:text-sm text-[#4C554F] leading-relaxed">
                Cukup <strong>Nama</strong> &amp; <strong>WhatsApp</strong> saja—tanpa bikin password atau tunggu OTP.
              </p>

              {/* Google Quick Connect */}
              <div className="space-y-2">
                {googleConnected ? (
                  <div className="rounded-2xl bg-[#E7F2EB] border border-[#BFD8C7] px-4 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-5 h-5 text-[#1B5E38] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#14261C]">Akun Google Terhubung</p>
                        <p className="text-xs text-[#315540] truncate">{email}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setGoogleConnected(false);
                        setFirebaseUid(undefined);
                        setShowManualEmail(true);
                      }}
                      className="text-xs font-semibold text-[#1B5E38] hover:underline shrink-0"
                    >
                      Ubah
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleConnectGoogle}
                    disabled={googleBusy}
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-white hover:bg-[#F7F5F0] border border-[#D7D0C4] text-[#14261C] text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-65"
                  >
                    {googleBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-white border border-[#DADCE0] flex items-center justify-center text-[11px] font-extrabold text-[#DC2626] shrink-0">
                        G
                      </span>
                    )}
                    <span className="whitespace-nowrap">Hubungkan Akun Google</span>
                  </button>
                )}

                {googleNotice && (
                  <p className="text-xs text-[#9A3412] bg-[#FFF4ED] border border-[#F8D4BD] rounded-xl px-3 py-2 leading-relaxed">
                    {googleNotice}
                  </p>
                )}
              </div>

              <div className="space-y-3">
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
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-white border border-[#D7D0C4] text-sm text-[#14261C] placeholder:text-[#8E9690] focus:outline-none focus:ring-2 focus:ring-[#EA580C]/25 focus:border-[#EA580C]"
                  />
                </div>

                <div>
                  <label htmlFor="member-signup-phone" className="block text-xs font-bold text-[#14261C] mb-1.5">
                    Nomor WhatsApp <span className="text-[#C2410C]">*</span>
                  </label>
                  <input
                    id="member-signup-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    maxLength={24}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812 3456 7890"
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-white border border-[#D7D0C4] text-sm text-[#14261C] placeholder:text-[#8E9690] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#EA580C]/25 focus:border-[#EA580C]"
                  />
                </div>

                {!googleConnected && (showManualEmail ? (
                  <div>
                    <label htmlFor="member-signup-email" className="block text-xs font-bold text-[#14261C] mb-1.5">
                      Alamat Gmail (Opsional)
                    </label>
                    <input
                      id="member-signup-email"
                      type="email"
                      maxLength={120}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="namakamu@gmail.com"
                      className="w-full min-h-[48px] px-4 rounded-2xl bg-white border border-[#D7D0C4] text-sm text-[#14261C] placeholder:text-[#8E9690] focus:outline-none focus:ring-2 focus:ring-[#EA580C]/25 focus:border-[#EA580C]"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowManualEmail(true)}
                    className="text-xs font-semibold text-[#515953] hover:text-[#14261C] underline"
                  >
                    + Tambah alamat Gmail secara manual (opsional)
                  </button>
                ))}
              </div>

              {formError && (
                <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                  {formError}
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
                  {bonusAwarded > 0
                    ? `Kartu My Koji Kamu Aktif!`
                    : `Selamat Datang Kembali!`}
                </h2>
                <p className="text-xs sm:text-sm text-[#4C554F]">
                  {bonusAwarded > 0
                    ? `+${bonusAwarded} Poin Koji sudah masuk ke dompet membermu.`
                    : `Akun ${createdMember.memberCode} sudah terhubung kembali.`}
                </p>
              </div>

              {/* My Koji Pass · Seed Member Card */}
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
                  className="w-full min-h-[50px] rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#EA580C]/25 transition-colors"
                >
                  <span>Mulai Pesan Kopi</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleFinish('home')}
                  className="w-full min-h-[44px] rounded-full text-xs font-semibold text-[#4C554F] hover:text-[#14261C] transition-colors"
                >
                  Ke Beranda Dulu
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer CTA */}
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
                className="w-full h-10 rounded-full bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-[#D5CEC2] disabled:text-[#787F7A] text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Setuju &amp; Isi Data</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {step === 'form' && (
              <button
                type="submit"
                form="koji-member-signup-form"
                disabled={submitting}
                className="w-full h-10 rounded-full bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-65 text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-[#EA580C]/20 transition-colors cursor-pointer"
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
