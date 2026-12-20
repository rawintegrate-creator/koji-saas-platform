import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  Check,
  Clock,
  Coffee,
  Copy,
  Flame,
  Gift,
  Info,
  Moon,
  QrCode,
  RotateCw,
  Share2,
  Star,
  Sun,
  Users,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { formatRupiah, OFFICIAL_ASSETS } from '../../data/kojiData';
import { STREAK_DAY_LABELS } from '../../data/kojiPersona';
import { BotanicalLeavesAccent, KojiLogoMark } from '../shared/KojiBrand';

type LoyaltyTab = 'daypart' | 'streak' | 'full_circle' | 'voucher' | 'referral' | 'history';

export function LoyaltyView() {
  const {
    customer,
    habitPasses,
    vouchers,
    redeemPointsForVoucher,
    setSelectedVoucherId,
    pointTransactions,
    linkReferralCode,
    checkInWeeklyStreak,
    claimWeeklyStreakReward,
    navigate,
    showToast,
    siteConfig,
  } = useKoji();

  const [activeTab, setActiveTab] = useState<LoyaltyTab>('streak');
  const [historyFilter, setHistoryFilter] = useState<'Semua' | 'Masuk' | 'Tukar'>('Semua');
  const [referralInput, setReferralInput] = useState('');
  const [flippedPassIds, setFlippedPassIds] = useState<Record<string, boolean>>({});
  const [fullCircleFlipped, setFullCircleFlipped] = useState(false);

  const togglePassFlip = (id: string) => {
    setFlippedPassIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const completedPassesCount = habitPasses.filter((hp) => hp.visits >= hp.targetVisits).length;
  const ws = customer.weeklyStreak;
  const streakActiveDays = ws.daysActiveThisWeek.filter(Boolean).length;
  const todayIdx = (new Date().getDay() + 6) % 7;
  const checkedInToday = ws.daysActiveThisWeek[todayIdx];

  const filteredPoints = pointTransactions.filter((pt) => {
    if (historyFilter === 'Masuk') return pt.type === 'earned';
    if (historyFilter === 'Tukar') return pt.type === 'redeemed';
    return true;
  });

  const tabs: { id: LoyaltyTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'streak', label: 'Streak', icon: Flame },
    { id: 'daypart', label: 'Daypart Pass', icon: Award },
    { id: 'full_circle', label: 'Full Circle', icon: Star },
    { id: 'voucher', label: 'Voucher', icon: Gift },
    { id: 'referral', label: 'Referral', icon: Users },
    { id: 'history', label: 'Riwayat', icon: BarChart3 },
  ];

  const referralUrl = `https://kojispace.id/join?ref=${customer.referralCode}`;

  const handleCopyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      showToast('Link referral disalin');
    } catch {
      showToast(customer.referralCode, 'info');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-32 lg:pb-12 space-y-4 relative overflow-hidden">
      <BotanicalLeavesAccent className="w-40 h-40 absolute -right-8 top-0 opacity-30 pointer-events-none" />

      {/* Mobile Top Bar */}
      <div className="relative z-10 flex lg:hidden items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-ink"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2">
          <KojiLogoMark
            variant={siteConfig.branding.logoVariant}
            customLogoUrl={siteConfig.branding.customLogoUrl}
            darkLogoUrl={siteConfig.branding.darkLogoUrl}
            heightPx={26}
            className="w-6 h-6"
          />
          <span className="font-display font-bold text-sm tracking-tight text-koji-green whitespace-nowrap">
            {siteConfig.branding.brandPrefix} {siteConfig.branding.brandBold}
          </span>
        </div>
        <button
          type="button"
          onClick={() => navigate('my_koji')}
          className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green"
        >
          <QrCode className="w-4 h-4" />
        </button>
      </div>

      {/* Title & Points Card */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-koji-ink leading-tight">
            Misi & Voucher
          </h1>
          <p className="text-[11px] sm:text-xs text-koji-ink/70 tabular-nums">
            {customer.availablePoints.toLocaleString('id-ID')} pts siap pakai ·{' '}
            {customer.lifetimePoints} pt lifetime
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('my_koji')}
          className="bg-white/95 rounded-2xl border border-koji-border px-3 sm:px-4 py-2 text-right shadow-xs shrink-0"
        >
          <p className="text-[10px] sm:text-xs text-koji-ink/65 flex items-center justify-end gap-1">
            <span className="text-koji-gold">★</span>
            Poin Anda
          </p>
          <p className="font-display font-extrabold text-base sm:text-lg text-koji-ink tabular-nums">
            {customer.availablePoints.toLocaleString('id-ID')} &gt;
          </p>
        </button>
      </div>

      {/* 6 Segmented Tabs — Clean zero-overflow grid on mobile, inline pill bar on desktop */}
      <div className="relative z-10 p-1 rounded-2xl bg-koji-surface-warm border border-koji-cream-border grid grid-cols-3 sm:grid-cols-6 gap-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-2 py-2 rounded-xl text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all ${
                active
                  ? 'bg-koji-green text-white shadow-xs'
                  : 'text-koji-ink/75 hover:text-koji-green hover:bg-white/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 0: Streak Mingguan */}
      {activeTab === 'streak' && (
        <div className="relative z-10 space-y-4">
          <div className="rounded-[22px] p-5 sm:p-6 bg-koji-green border border-koji-leaf text-white shadow-sm relative overflow-hidden space-y-4">
            <BotanicalLeavesAccent className="w-36 h-36 absolute -right-4 -bottom-6 opacity-20 pointer-events-none" />
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-koji-cta text-white text-[11px] font-bold">
                  <Flame className="w-3.5 h-3.5 fill-white" />
                  Streak Mingguan Aktif
                </span>
                <h2 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">
                  {ws.currentWeeks} Minggu Berturut-turut!
                </h2>
                <p className="text-xs sm:text-sm text-white/80 max-w-lg">
                  Biar dompet anak kuliah tetap aman, ngopi atau check-in minimal{' '}
                  <strong>{ws.targetDaysPerWeek} hari seminggu</strong> untuk menjaga streak dan klaim +{ws.rewardPoints} Poin Koji!
                </p>
              </div>
              <div className="bg-white/10 border border-white/15 rounded-2xl px-4 py-3 text-center shrink-0">
                <p className="text-[10px] uppercase tracking-wider text-white/75">Rekor Terbaik</p>
                <p className="font-display font-extrabold text-xl tabular-nums">
                  {ws.bestWeeks} Minggu
                </p>
              </div>
            </div>

            <div className="relative z-10 grid grid-cols-7 gap-2 pt-1">
              {STREAK_DAY_LABELS.map((day, idx) => {
                const done = ws.daysActiveThisWeek[idx];
                const isToday = idx === todayIdx;
                return (
                  <div
                    key={day}
                    className={`rounded-2xl py-2.5 px-1 flex flex-col items-center justify-center gap-1.5 border ${
                      done
                        ? 'bg-white text-koji-green border-white'
                        : isToday
                        ? 'bg-koji-forest-deep text-white border-koji-cta'
                        : 'bg-white/10 text-white/70 border-white/15'
                    }`}
                  >
                    <span className="text-[10px] font-bold">{day}</span>
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center ${
                        done
                          ? 'bg-koji-green text-white'
                          : isToday
                          ? 'bg-koji-cta text-white'
                          : 'bg-white/15 text-white/50'
                      }`}
                    >
                      {done ? <Check className="w-3.5 h-3.5" /> : <Flame className="w-3.5 h-3.5" />}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
              <p className="text-xs text-white/85 tabular-nums">
                Progres minggu ini:{' '}
                <strong className="text-white">
                  {streakActiveDays}/{ws.targetDaysPerWeek} hari aktif
                </strong>
                {streakActiveDays < ws.targetDaysPerWeek &&
                  ` · Kurang ${ws.targetDaysPerWeek - streakActiveDays} hari lagi`}
              </p>

              <div className="flex flex-wrap gap-2">
                {!checkedInToday && (
                  <button
                    type="button"
                    onClick={checkInWeeklyStreak}
                    className="px-4 py-2 rounded-full bg-white text-koji-green text-xs font-bold hover:bg-koji-sage transition-colors"
                  >
                    Check-in Nugas Hari Ini
                  </button>
                )}
                <button
                  type="button"
                  onClick={claimWeeklyStreakReward}
                  disabled={ws.bonusClaimedThisWeek || streakActiveDays < ws.targetDaysPerWeek}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition-colors ${
                    ws.bonusClaimedThisWeek
                      ? 'bg-white/20 text-white/80 cursor-default'
                      : streakActiveDays >= ws.targetDaysPerWeek
                      ? 'bg-koji-cta hover:bg-koji-cta-hover text-white'
                      : 'bg-white/15 text-white/60 cursor-not-allowed'
                  }`}
                >
                  {ws.bonusClaimedThisWeek
                    ? 'Bonus Pekan Ini Sudah Diklaim'
                    : `Klaim Bonus +${ws.rewardPoints} Poin`}
                </button>
              </div>
            </div>
          </div>

          <div className="koji-card p-4 flex items-center justify-between gap-3">
            <div>
              <p className="font-display font-bold text-sm text-koji-green">
                Order via aplikasi otomatis nyalain streak hari ini!
              </p>
              <p className="text-xs text-koji-ink/70 mt-0.5">
                Setiap pembayaran QRIS lunas langsung mencatat hari aktif & nambah cap 3 Daypart Pass.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('catalog')}
              className="px-4 py-2 rounded-full bg-koji-green text-white text-xs font-bold shrink-0"
            >
              Pesan Menu →
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: 3 Daypart Pass */}
      {activeTab === 'daypart' && (
        <div className="relative z-10 space-y-3.5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            {habitPasses.map((hp) => {
              const PassIcon = hp.theme === 'dark' ? Moon : hp.theme === 'daylight' ? Sun : Coffee;
              const isStampSide = Boolean(flippedPassIds[hp.id]);
              const activeArt = isStampSide
                ? hp.stampCardImage || hp.image
                : hp.coverImage || hp.image;
              return (
                <div
                  key={hp.id}
                  className="bg-white rounded-[20px] border border-koji-border p-3 sm:p-4 flex flex-col gap-3 shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => togglePassFlip(hp.id)}
                    className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden shrink-0 bg-black group text-left"
                  >
                    <img
                      src={activeArt}
                      alt={`${hp.name} ${isStampSide ? 'Kartu Stamp' : 'Cover'}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25 pointer-events-none" />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 text-white">
                      <PassIcon className="w-3.5 h-3.5 text-koji-amber" />
                      <span className="font-serif italic text-xs leading-none">{hp.shortName}</span>
                    </div>
                    <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/70 border border-white/25 backdrop-blur-xs text-[10px] font-semibold text-white inline-flex items-center gap-1">
                      <RotateCw className="w-3 h-3 text-koji-amber" />
                      {isStampSide ? 'Lihat Cover' : 'Lihat Kartu Stamp'}
                    </span>
                  </button>

                  <div className="flex-1 flex flex-col justify-between min-w-0">
                    <div className="flex items-start justify-between gap-1">
                      <h2 className="font-display font-bold text-sm sm:text-base text-koji-ink truncate">
                        {hp.name}
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-koji-sage text-koji-green text-[9px] font-semibold inline-flex items-center gap-0.5 shrink-0 tabular-nums">
                        <Clock className="w-2.5 h-2.5" />
                        {hp.window}
                      </span>
                    </div>

                    <p className="text-[11px] font-semibold tabular-nums mt-0.5">
                      <span className="text-koji-cta">
                        {hp.visits}/{hp.targetVisits} visits
                      </span>{' '}
                      · Min. {formatRupiah(hp.minSpend)}
                    </p>

                    <div className="flex items-center gap-1 my-2">
                      {Array.from({ length: hp.targetVisits }).map((_, idx) => {
                        const filled = idx < hp.visits;
                        return (
                          <React.Fragment key={idx}>
                            <div
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                filled ? 'bg-koji-green text-white' : 'bg-koji-border-strong'
                              }`}
                            >
                              {filled && <Check className="w-2.5 h-2.5" />}
                            </div>
                            {idx < hp.targetVisits - 1 && (
                              <div
                                className={`flex-1 h-0.5 ${
                                  idx < hp.visits - 1 ? 'bg-koji-green' : 'bg-koji-border-strong'
                                }`}
                              />
                            )}
                          </React.Fragment>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => navigate('catalog')}
                        className="ml-1 w-6 h-6 rounded-full bg-koji-canvas border border-koji-border flex items-center justify-center shrink-0"
                        aria-label={`Pesan untuk ${hp.name}`}
                      >
                        <ArrowRight className="w-3 h-3 text-koji-ink" />
                      </button>
                    </div>

                    <p className="text-[10px] sm:text-[11px] text-koji-ink/65 flex items-start gap-1 leading-tight">
                      <Info className="w-3 h-3 text-koji-green shrink-0 mt-0.5" />
                      <span>{hp.rewardText}</span>
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl bg-koji-green text-white p-3.5 sm:p-4 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Gift className="w-6 h-6 text-white shrink-0" />
              <div className="min-w-0">
                <p className="font-display font-bold text-xs sm:text-sm">Klaim Voucher Spesial</p>
                <p className="text-[10px] sm:text-xs text-white/75 truncate">
                  Tukarkan poinmu dengan berbagai voucher menarik!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('voucher')}
              className="px-3.5 sm:px-4 py-2 rounded-full bg-white text-koji-green text-[11px] sm:text-xs font-bold shrink-0"
            >
              Lihat Voucher →
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: Full Circle */}
      {activeTab === 'full_circle' && (
        <div className="relative z-10 koji-card p-4 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display font-extrabold text-lg sm:text-xl text-koji-green">
                Koji Full Circle ({completedPassesCount}/3)
              </h2>
              <p className="text-xs sm:text-sm text-koji-ink/70 mt-1">
                Lengkapi 3 Habit Pass (Kopag, Daylight, After Dark) untuk membuka kartu spesial KOJI Full Circle!
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-koji-sage text-koji-green text-[11px] font-bold shrink-0 tabular-nums">
              Stok 25
            </span>
          </div>

          {/* Interactive Front/Back Official Full Circle Card */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-6 space-y-2">
              <button
                type="button"
                onClick={() => setFullCircleFlipped((prev) => !prev)}
                className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden bg-black border border-koji-forest/20 shadow-md group"
              >
                <img
                  src={fullCircleFlipped ? OFFICIAL_ASSETS.fullCircleBack : OFFICIAL_ASSETS.fullCircleFront}
                  alt={fullCircleFlipped ? 'KOJI Full Circle Back' : 'KOJI Full Circle Front'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <span className="absolute bottom-2.5 right-2.5 px-3 py-1 rounded-full bg-black/75 border border-white/25 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-xs">
                  <RotateCw className="w-3.5 h-3.5 text-koji-amber" />
                  {fullCircleFlipped ? 'Sisi Belakang · Lihat Depan' : 'Sisi Depan · Balik Kartu'}
                </span>
              </button>
            </div>

            <div className="md:col-span-6 space-y-3">
              <p className="text-xs bg-koji-canvas p-3.5 rounded-xl text-koji-ink/75 border border-koji-border leading-relaxed">
                Selesaikan seluruh 5 stempel di masing-masing Kopag, Daylight, dan After Dark Pass untuk membuka kartu Member Full Circle beserta Free Signature Menu & Merchandise Edition.
              </p>
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-3.5 rounded-xl bg-koji-sage">
                  <p className="font-display font-extrabold text-base sm:text-lg text-koji-green tabular-nums">
                    {completedPassesCount >= 3 ? 1 : 0}
                  </p>
                  <p className="text-[10px] sm:text-xs text-koji-green">Siap Pakai</p>
                </div>
                <div className="p-3.5 rounded-xl bg-koji-canvas border border-koji-border">
                  <p className="font-display font-extrabold text-base sm:text-lg tabular-nums">
                    {3 - completedPassesCount}
                  </p>
                  <p className="text-[10px] sm:text-xs text-koji-ink/65">Pass Tersisa</p>
                </div>
                <div className="p-3.5 rounded-xl bg-koji-canvas border border-koji-border">
                  <p className="font-display font-extrabold text-base sm:text-lg tabular-nums">0</p>
                  <p className="text-[10px] sm:text-xs text-koji-ink/65">Reserved</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Klaim Voucher */}
      {activeTab === 'voucher' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {vouchers.map((v) => (
            <div key={v.id} className="koji-card p-3.5 sm:p-4 space-y-2 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-sm text-koji-green">{v.title}</h3>
                  <p className="text-[11px] sm:text-xs text-koji-ink/65 mt-0.5">{v.description}</p>
                </div>
                <span className="text-[11px] font-bold text-koji-cta shrink-0 tabular-nums">
                  {v.pointsCost === 0 ? 'Gratis' : `${v.pointsCost} pts`}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] sm:text-[11px] text-koji-ink/60 tabular-nums">
                  Min. {formatRupiah(v.minSpend)}
                </span>
                {v.used ? (
                  <span className="text-[11px] text-koji-ink/45 font-semibold">Sudah Dipakai</span>
                ) : v.claimed ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVoucherId(v.id);
                      navigate('cart');
                    }}
                    className="px-4 py-1.5 rounded-full bg-koji-cta text-white text-xs font-bold"
                  >
                    Pakai di Keranjang
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => redeemPointsForVoucher(v.id)}
                    className="px-4 py-1.5 rounded-full bg-koji-green text-white text-xs font-bold tabular-nums"
                  >
                    Tukar {v.pointsCost} pts
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: Referral */}
      {activeTab === 'referral' && (
        <div className="koji-card p-4 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display font-bold text-base sm:text-lg text-koji-green">
              Referral Koji People
            </h2>
            <p className="text-xs sm:text-sm text-koji-ink/65 mt-0.5">
              Bagikan kode Anda dan pantau referral terkualifikasi.
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-koji-canvas border border-koji-border flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-xs text-koji-ink/60">Kode Referral</p>
              <p className="font-mono font-bold text-sm sm:text-base text-koji-green">
                {customer.referralCode}
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleCopyReferral}
                className="p-2 rounded-xl bg-white border border-koji-border-strong text-koji-green"
                aria-label="Salin Kode"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleCopyReferral}
                className="px-3.5 py-2 rounded-xl bg-koji-cta text-white text-xs font-bold inline-flex items-center gap-1"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              linkReferralCode(referralInput);
              setReferralInput('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={referralInput}
              onChange={(e) => setReferralInput(e.target.value)}
              placeholder="Masukkan kode referral teman..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm font-mono uppercase"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-koji-green text-white text-xs font-semibold"
            >
              Tautkan
            </button>
          </form>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-koji-sage">
              <p className="text-[10px] sm:text-xs text-koji-green/75">Referral Terkualifikasi</p>
              <p className="font-display font-extrabold text-base sm:text-lg text-koji-green tabular-nums">
                {customer.qualifiedReferrals}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-koji-canvas border border-koji-border">
              <p className="text-[10px] sm:text-xs text-koji-ink/60">Notifikasi CRM</p>
              <p className="font-display font-bold text-xs sm:text-sm text-koji-green mt-0.5">
                {customer.crmNotificationActive ? 'Aktif' : 'Nonaktif'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Riwayat Poin */}
      {activeTab === 'history' && (
        <div className="space-y-3">
          <div className="flex gap-1.5">
            {(['Semua', 'Masuk', 'Tukar'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setHistoryFilter(f)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                  historyFilter === f
                    ? 'bg-koji-green text-white'
                    : 'bg-white border border-koji-border text-koji-ink/70'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="koji-card divide-y divide-koji-muted">
            {filteredPoints.map((pt) => (
              <div key={pt.id} className="p-3.5 sm:p-4 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-koji-ink">{pt.title}</p>
                  <p className="text-[10px] sm:text-xs text-koji-ink/60 mt-0.5">{pt.dateLabel}</p>
                </div>
                <span
                  className={`font-display font-bold text-xs sm:text-sm tabular-nums ${
                    pt.points > 0 ? 'text-koji-green' : 'text-koji-cta'
                  }`}
                >
                  {pt.points > 0 ? `+${pt.points} pt` : `${pt.points} pt`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
