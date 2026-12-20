import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera as Instagram,
  CheckCircle2,
  Coffee,
  Compass,
  Download,
  ExternalLink,
  Gift,
  Layers,
  MapPin,
  MessageCircle,
  Share2,
  ShieldAlert,
  Sparkles,
  Star,
  Upload,
  UserPlus,
  Wifi,
  X,
} from 'lucide-react';
import { BranchConfig, KojiMember, KojiOrder, QrTable, StoreConfig } from '../../data/kojiOpsData';
import {
  MarketingCampaign,
  TABLE_SERVICE_OPTIONS,
  TableServiceRequest,
  TableServiceRequestType,
} from '../../data/kojiGrowthData';
import {
  ResolvedQrContext,
  createTableServiceRequest,
  trackGrowthEvent,
} from '../../utils/qrGrowthService';
import { SERVICE_NOTE_MAX, SERVICE_NOTE_PLACEHOLDER, serviceNoteHint, serviceTypeLabel } from '../../utils/tableServiceDetail';
import { KojiLogoMark } from '../shared/KojiBrand';
import { QrCodeBox } from './QrCodeBox';

interface QrDigitalWelcomeModalProps {
  open: boolean;
  onClose: () => void;
  qrContext: ResolvedQrContext;
  branch: BranchConfig;
  storeConfig: StoreConfig;
  member: KojiMember | null;
  activeCampaign: MarketingCampaign | null;
  onExploreMenu: () => void;
  onOrderNow: () => void;
  onViewBundles: () => void;
  onAskBarista: () => void;
  onAccessWifi: () => void;
  onExploreMyKoji: () => void;
  onOpenMenu3D: () => void;
  onOpenTablePicker: () => void;
}

export function QrDigitalWelcomeModal({
  open,
  onClose,
  qrContext,
  branch,
  storeConfig,
  member,
  activeCampaign,
  onExploreMenu,
  onOrderNow,
  onViewBundles,
  onAskBarista,
  onAccessWifi,
  onExploreMyKoji,
  onOpenMenu3D,
  onOpenTablePicker,
}: QrDigitalWelcomeModalProps) {
  const [showFacilities, setShowFacilities] = useState(false);

  if (!open) return null;

  const isTable = qrContext.qrType === 'table' && qrContext.verifiedTable && Boolean(qrContext.tableCode);

  return (
    <div className="fixed inset-0 z-[105] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-xs" onClick={onClose} />
      <div
        className="relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-3xl bg-[#F7F6F2] text-[#14261C] shadow-2xl border border-[#14261C]/15"
        role="dialog"
        aria-label="Sambutan Meja Koji Space"
      >
        {/* Top Hospitality Header */}
        <div className="bg-[#14261C] text-[#F7F6F2] px-5 pt-6 pb-5 rounded-t-3xl relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup sambutan"
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 text-[#F7F6F2] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3 pr-12">
            <KojiLogoMark
              className="w-10 h-10 shrink-0"
              colors={['#F7F6F2', '#EA580C', '#F7F6F2', '#FFB27A']}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#FFB27A] font-semibold">
                {branch.name}
              </div>
              <h2 className="koji-cond text-3xl sm:text-4xl leading-none mt-1 m-0">
                {isTable
                  ? `YOU'RE AT TABLE ${qrContext.tableCode}`
                  : activeCampaign
                  ? activeCampaign.name.toUpperCase()
                  : 'WELCOME TO KOJI SPACE'}
              </h2>
            </div>
          </div>

          <p className="text-xs text-[#F7F6F2]/80 mt-3 mb-0 leading-relaxed">
            {isTable
              ? `Selamat datang di ${qrContext.tableLabel || `Meja ${qrContext.tableCode}`} (${qrContext.tableArea || 'Koji Space'}). Pesan langsung tanpa antre, panggil barista, atau nikmati Wi-Fi outlet.`
              : activeCampaign
              ? activeCampaign.headline
              : storeConfig.tagline || 'Take your pleasure in your leisure. Jelajahi menu, Wi-Fi tamu, promo aktif, dan My Koji.'}
          </p>

          {member && (
            <div className="mt-3 rounded-xl bg-white/10 border border-white/15 px-3 py-2 flex items-center justify-between text-xs">
              <span>
                Member aktif: <strong>{member.name}</strong> ({member.tier})
              </span>
              <span className="font-mono font-bold text-[#FFB27A] tabular-nums">
                {member.spendablePoints ?? member.points} pts
              </span>
            </div>
          )}
        </div>

        <div className="p-5 space-y-4">
          {qrContext.warning && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-950">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <div className="flex-1">
                <div className="font-bold">Verifikasi QR</div>
                <p className="m-0 mt-0.5 leading-snug">{qrContext.warning}</p>
              </div>
            </div>
          )}

          {activeCampaign && (
            <div className="rounded-2xl bg-[#14261C]/6 border border-[#14261C]/15 p-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#EA580C]">
                  {activeCampaign.badge}
                </span>
                <span className="text-[11px] font-mono text-[#14261C]/65">
                  Campaign Aktif
                </span>
              </div>
              <div className="text-sm font-bold text-[#14261C]">{activeCampaign.offerText}</div>
              <div className="text-xs text-[#14261C]/70">{activeCampaign.subheadline}</div>
            </div>
          )}

          {/* 6 Core Quick Actions for Table & Public Experience */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOrderNow();
              }}
              className="min-h-[52px] px-4 py-3 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs flex items-center justify-between gap-2 cursor-pointer col-span-2"
            >
              <span className="inline-flex items-center gap-2 text-sm">
                <Coffee className="w-4 h-4" />
                {isTable ? `Order Now · Meja ${qrContext.tableCode}` : 'Order Now · Pesan via QRIS'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onExploreMenu();
              }}
              className="min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-white border border-[#14261C]/15 hover:border-[#14261C]/35 text-[#14261C] font-semibold text-xs flex items-center gap-2 cursor-pointer text-left"
            >
              <Compass className="w-4 h-4 text-[#EA580C] shrink-0" />
              <span>Explore Menu</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onViewBundles();
              }}
              className="min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-white border border-[#14261C]/15 hover:border-[#14261C]/35 text-[#14261C] font-semibold text-xs flex items-center gap-2 cursor-pointer text-left"
            >
              <Layers className="w-4 h-4 text-[#EA580C] shrink-0" />
              <span>View Bundles</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onAskBarista();
              }}
              className="min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-white border border-[#14261C]/15 hover:border-[#14261C]/35 text-[#14261C] font-semibold text-xs flex items-center gap-2 cursor-pointer text-left"
            >
              <MessageCircle className="w-4 h-4 text-[#14261C] shrink-0" />
              <span>Ask Barista</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onAccessWifi();
              }}
              className="min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-white border border-[#14261C]/15 hover:border-[#14261C]/35 text-[#14261C] font-semibold text-xs flex items-center gap-2 cursor-pointer text-left"
            >
              <Wifi className="w-4 h-4 text-[#14261C] shrink-0" />
              <span>Access Wi-Fi</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onExploreMyKoji();
              }}
              className="min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-[#14261C] text-[#F7F6F2] font-semibold text-xs flex items-center gap-2 cursor-pointer text-left"
            >
              <Gift className="w-4 h-4 text-[#FFB27A] shrink-0" />
              <span>{member ? 'Explore My Koji' : 'Join My Koji'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMenu3D();
              }}
              className="min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-white border border-[#14261C]/15 hover:border-[#14261C]/35 text-[#14261C] font-semibold text-xs flex items-center gap-2 cursor-pointer text-left"
            >
              <Sparkles className="w-4 h-4 text-[#EA580C] shrink-0" />
              <span>Menu 3D Showcase</span>
            </button>
          </div>

          {/* Progressive Disclosure: Branch Info & Facilities */}
          <div className="rounded-2xl bg-white border border-[#14261C]/12 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#14261C]">
                <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                <span className="truncate">{branch.openHours}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowFacilities((s) => !s)}
                className="text-[11px] font-bold text-[#EA580C] cursor-pointer shrink-0 py-1 px-2"
              >
                {showFacilities ? 'Tutup Info' : 'Fasilitas & Lokasi'}
              </button>
            </div>
            {showFacilities && (
              <div className="pt-2 border-t border-[#14261C]/10 space-y-2 text-xs text-[#14261C]/80">
                <p className="m-0">{branch.address}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(branch.facilities || []).map((fac) => (
                    <span
                      key={fac}
                      className="px-2.5 py-1 rounded-lg bg-[#F7F6F2] border border-[#14261C]/10 text-[11px] font-medium"
                    >
                      {fac}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenTablePicker();
                  }}
                  className="text-[11px] font-semibold text-[#14261C] underline cursor-pointer"
                >
                  {isTable ? 'Ganti nomor meja lain' : 'Sudah duduk? Pilih nomor meja Anda'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface WifiAccessSheetProps {
  open: boolean;
  onClose: () => void;
  branch: BranchConfig;
  qrContext?: ResolvedQrContext | null;
  onContinueAsGuest: () => void;
}

export function WifiAccessSheet({
  open,
  onClose,
  branch,
  qrContext,
  onContinueAsGuest,
}: WifiAccessSheetProps) {
  const [copied, setCopied] = useState<'password' | 'ssid' | null>(null);

  if (!open) return null;

  const isOpenNetwork = branch.wifiSecurity === 'Open';
  const isCaptivePortal = branch.wifiSecurity === 'Captive Portal';
  // WIFI: payload alphabet is t/nopass. WPA2 and Captive Portal both present a
  // password prompt, so both map to WPA; only a truly open SSID omits the key.
  const qrPayload = isOpenNetwork
    ? `WIFI:T:nopass;S:${branch.wifiSsid};;`
    : `WIFI:T:WPA;S:${branch.wifiSsid};P:${branch.wifiPassword};;`;

  const copyValue = async (kind: 'password' | 'ssid') => {
    const val = kind === 'password' ? branch.wifiPassword : branch.wifiSsid;
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopied(kind);
      window.setTimeout(() => setCopied((cur) => (cur === kind ? null : cur)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className="relative w-full max-w-[320px] max-h-[86dvh] overflow-y-auto rounded-[24px] bg-[#F2F1ED] text-[#14261C] shadow-[0_24px_64px_-12px_rgba(0,0,0,0.45)]"
        role="dialog"
        aria-modal="true"
        aria-label="Akses Wi-Fi Tamu Koji Space"
      >
        {/* Header */}
        <div className="px-4 pt-4 pb-2.5 flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EA580C]">
              Wi-Fi Tamu
            </div>
            <h3 className="text-[20px] leading-tight font-bold tracking-[-0.02em] mt-0.5 m-0">
              Bergabung ke Wi-Fi
            </h3>
            <p className="text-[11px] text-[#14261C]/55 mt-0.5 mb-0 truncate">{branch.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Wi-Fi"
            className="w-9 h-9 shrink-0 rounded-full bg-[#14261C]/8 hover:bg-[#14261C]/14 flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="px-4 pb-3.5 space-y-2.5">
          {/* QR card */}
          <div className="rounded-[16px] bg-white p-3 shadow-[0_1px_2px_rgba(20,38,28,0.08)]">
            <div className="flex flex-col items-center text-center gap-2">
              <div className="w-[132px] h-[132px] rounded-xl bg-white flex items-center justify-center overflow-hidden">
                {branch.wifiQrImageUrl ? (
                  <img
                    src={branch.wifiQrImageUrl}
                    alt={`QR Wi-Fi ${branch.wifiSsid}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <QrCodeBox
                    value={qrPayload}
                    size={132}
                    alt={`QR Wi-Fi ${branch.wifiSsid}`}
                    className="border-0 rounded-xl"
                  />
                )}
              </div>
              <p className="text-[11px] leading-snug text-[#14261C]/55 m-0 max-w-[220px]">
                Arahkan kamera ponsel ke QR ini untuk langsung tersambung ke{' '}
                <span className="font-semibold text-[#14261C]">{branch.wifiSsid}</span>.
              </p>
              {isCaptivePortal && (
                <p className="text-[11px] leading-snug text-[#EA580C] m-0 max-w-[220px]">
                  Jaringan ini memakai captive portal: setelah tersambung, buka halaman login portal
                  untuk menyelesaikan autentikasi.
                </p>
              )}
            </div>
          </div>

          {/* iOS grouped inset list */}
          <div className="rounded-[12px] bg-white overflow-hidden shadow-[0_1px_2px_rgba(20,38,28,0.06)]">
            <div className="px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-[#14261C]/50">Nama Jaringan</div>
                <div className="text-[13px] font-semibold mt-0.5 truncate">{branch.wifiSsid}</div>
              </div>
              <button
                type="button"
                onClick={() => void copyValue('ssid')}
                className="min-h-[44px] px-1 text-[12px] font-semibold text-[#EA580C] cursor-pointer shrink-0"
              >
                {copied === 'ssid' ? 'Tersalin' : 'Salin'}
              </button>
            </div>

            {!isOpenNetwork && (
              <div className="px-3 py-2 flex items-center justify-between gap-2 border-t border-[#14261C]/8">
                <div className="min-w-0">
                  <div className="text-[11px] text-[#14261C]/50">Kata Sandi</div>
                  <div className="text-[13px] font-semibold font-mono mt-0.5 truncate">
                    {branch.wifiPassword || 'Tidak memerlukan sandi'}
                  </div>
                </div>
                {branch.wifiPassword && (
                  <button
                    type="button"
                    onClick={() => void copyValue('password')}
                    className="min-h-[44px] px-1 text-[12px] font-semibold text-[#EA580C] cursor-pointer shrink-0"
                  >
                    {copied === 'password' ? 'Tersalin' : 'Salin'}
                  </button>
                )}
              </div>
            )}

            <div className="px-3 py-2 flex items-center justify-between gap-2 border-t border-[#14261C]/8">
              <div className="text-[11px] text-[#14261C]/50">Keamanan</div>
              <span className="text-[12px] font-semibold">{branch.wifiSecurity}</span>
            </div>
          </div>

          <p className="text-[10.5px] leading-snug text-[#14261C]/55 m-0 px-1">
            {branch.wifiNote ||
              'Sambungkan perangkat Anda melalui menu Pengaturan Wi-Fi ke SSID di atas. Anda dapat langsung menjelajahi menu & memesan sebagai tamu tanpa wajib mendaftar.'}
          </p>

          <button
            type="button"
            onClick={() => {
              void trackGrowthEvent({ eventType: 'wifi_access', qrContext });
              onClose();
              onContinueAsGuest();
            }}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[#EA580C] hover:bg-[#C2410C] active:scale-[0.99] text-white font-semibold text-[13px] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <span>Lanjutkan sebagai Guest</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[40px] text-[12px] font-semibold text-[#14261C]/60 cursor-pointer"
          >
            Nanti saja
          </button>
        </div>
      </div>
    </div>
  );
}

interface TableServiceSheetProps {
  open: boolean;
  onClose: () => void;
  tableCode: string | null;
  qrTables: QrTable[];
  onSelectTableCode: (code: string) => void;
  branchId: string;
  customerName: string;
  activeOrder?: KojiOrder | null;
  recentRequests: TableServiceRequest[];
  qrContext?: ResolvedQrContext | null;
}

export function TableServiceSheet({
  open,
  onClose,
  tableCode,
  qrTables,
  onSelectTableCode,
  branchId,
  customerName,
  activeOrder,
  recentRequests,
  qrContext,
}: TableServiceSheetProps) {
  const [selectedType, setSelectedType] = useState<TableServiceRequestType>('tissue');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tableCode) {
      setStatusMsg({ type: 'err', text: 'Pilih nomor meja Anda terlebih dahulu.' });
      return;
    }
    // A "Panggil Barista" or "Minta Tagihan" ticket with an empty note gives the
    // team nothing to act on, so those types require one short sentence.
    if (serviceNoteHint(selectedType) && !note.trim()) {
      setStatusMsg({
        type: 'err',
        text: 'Tulis dulu detail permintaannya, supaya tim Koji bisa langsung menyiapkan tanpa bertanya lagi.',
      });
      return;
    }
    setSubmitting(true);
    setStatusMsg(null);
    try {
      await createTableServiceRequest({
        requestType: selectedType,
        tableCode,
        branchId,
        customerName,
        orderId: activeOrder?.id,
        orderNumber: activeOrder?.orderNumber,
        note,
        qrContext,
      });
      setNote('');
      setStatusMsg({
        type: 'ok',
        text: `Permintaan dikirim ke tim Koji untuk Meja ${tableCode}.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim permintaan layanan meja.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-xs" onClick={onClose} />
      <div
        className="relative w-full sm:max-w-lg max-h-[90vh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-3xl bg-[#F7F6F2] text-[#14261C] shadow-2xl border border-[#14261C]/15"
        role="dialog"
        aria-label="Layanan Meja & Panggil Barista"
      >
        <div className="bg-[#14261C] text-[#F7F6F2] px-5 py-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#FFB27A]">
              Hospitality Table Service
            </div>
            <h3 className="koji-cond text-2xl leading-none mt-0.5 m-0">
              {tableCode ? `BANTUAN MEJA ${tableCode}` : 'LAYANAN MEJA & BARISTA'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup layanan meja"
            className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {!tableCode && (
            <div className="rounded-2xl bg-white border border-[#14261C]/12 p-3 space-y-2">
              <div className="text-xs font-bold text-[#14261C]">Pilih Nomor Meja Anda</div>
              <div className="flex flex-wrap gap-1.5">
                {qrTables
                  .filter((t) => t.active)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectTableCode(t.tableCode)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#14261C]/20 bg-[#F7F6F2] text-xs font-bold cursor-pointer hover:bg-[#14261C] hover:text-[#F7F6F2]"
                    >
                      Meja {t.tableCode}
                    </button>
                  ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {TABLE_SERVICE_OPTIONS.map((opt) => {
              const active = selectedType === opt.type;
              return (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => {
                    setSelectedType(opt.type);
                    // Switching types cleared the previous reason for an error;
                    // a stale "Tulis dulu detailnya" under a tissue request
                    // looked like the form was still refusing to send.
                    setStatusMsg(null);
                  }}
                  className={`min-h-[56px] p-3 rounded-2xl border text-left cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                      : 'bg-white text-[#14261C] border-[#14261C]/12 hover:border-[#14261C]/35'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className={`text-[11px] mt-0.5 ${active ? 'text-[#F7F6F2]/75' : 'text-[#14261C]/65'}`}>
                    {opt.description}
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Catatan Tambahan (Opsional)</label>
            <input
              type="text"
              maxLength={SERVICE_NOTE_MAX}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (statusMsg) setStatusMsg(null);
              }}
              placeholder={SERVICE_NOTE_PLACEHOLDER[selectedType]}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#14261C]/15 text-xs focus:outline-none focus:border-[#14261C]"
            />
            {serviceNoteHint(selectedType) ? (
              <p className="text-[11px] mt-1 text-[#14261C]/65">{serviceNoteHint(selectedType)}</p>
            ) : null}
          </div>

          {statusMsg && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 ${
                statusMsg.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                  : 'bg-red-50 text-red-900 border border-red-200'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMsg.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !tableCode}
            className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs cursor-pointer disabled:opacity-45"
          >
            {submitting ? 'Mengirim Permintaan...' : `Kirim Permintaan ke Tim Koji${tableCode ? ` (Meja ${tableCode})` : ''}`}
          </button>

          {recentRequests.length > 0 && (
            <div className="pt-3 border-t border-[#14261C]/12 space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#14261C]/65">
                Status Permintaan Anda
              </div>
              <div className="space-y-1.5">
                {recentRequests.slice(0, 4).map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl bg-white border border-[#14261C]/10 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold truncate">
                          {serviceTypeLabel(req)} · Meja {req.tableCode}
                        </div>
                        {req.note && <div className="text-[11px] text-[#14261C]/65 truncate">{req.note}</div>}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold uppercase shrink-0 ${
                          req.status === 'completed'
                            ? 'bg-emerald-600 text-white'
                            : req.status === 'in_progress'
                            ? 'bg-[#14261C] text-[#F7F6F2]'
                            : req.status === 'acknowledged'
                            ? 'bg-[#EA580C] text-white'
                            : req.status === 'cancelled'
                            ? 'bg-neutral-200 text-neutral-700'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {req.status === 'completed'
                          ? 'Selesai'
                          : req.status === 'in_progress'
                          ? 'Staf menuju meja'
                          : req.status === 'acknowledged'
                          ? 'Diterima bar'
                          : req.status === 'cancelled'
                          ? 'Dibatalkan'
                          : 'Antri'}
                      </span>
                    </div>
                    {/* Staged tracker: the guest sees how far the ticket has moved,
                        not just a one-shot "berhasil dikirim" that disappears. */}
                    {req.status !== 'cancelled' && (
                      <div className="mt-2 grid grid-cols-3 gap-1" aria-hidden="true">
                        {['Diterima', 'Diproses', 'Selesai'].map((step, i) => {
                          const reached =
                            req.status === 'completed'
                              ? true
                              : req.status === 'in_progress'
                              ? i <= 1
                              : i === 0;
                          return (
                            <span
                              key={step}
                              className={`h-1 rounded-full ${reached ? 'bg-[#EA580C]' : 'bg-[#14261C]/12'}`}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

interface ShareMomentModalProps {
  open: boolean;
  onClose: () => void;
  order?: KojiOrder | null;
  branch: BranchConfig;
  qrContext?: ResolvedQrContext | null;
}

const STORY_TEMPLATES = [
  { id: 'forest', label: 'Forest Ritual', bg: '#14261C', fg: '#F7F6F2', accent: '#EA580C' },
  { id: 'cream', label: 'Warm Cream', bg: '#F7F6F2', fg: '#14261C', accent: '#EA580C' },
  { id: 'sunset', label: 'After Dark', bg: '#122117', fg: '#F7F6F2', accent: '#EA580C' },
] as const;

export function ShareMomentModal({
  open,
  onClose,
  order,
  branch,
  qrContext,
}: ShareMomentModalProps) {
  const [templateIdx, setTemplateIdx] = useState(0);
  const [caption, setCaption] = useState('Coffee Break on Koji Space · Griya Shanta Malang');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const tpl = STORY_TEMPLATES[templateIdx] || STORY_TEMPLATES[0];
  const headlineOrder = useMemo(() => {
    if (!order || order.items.length === 0) return 'Matcha Miracle & Signature Pour';
    return order.items.map((it) => `${it.qty}x ${it.name}`).slice(0, 2).join(' · ');
  }, [order]);

  if (!open) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const renderStoryPngBlob = async (): Promise<Blob | null> => {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 1280;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = tpl.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Frame border
    ctx.strokeStyle = tpl.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

    ctx.fillStyle = tpl.accent;
    ctx.font = 'bold 28px monospace';
    ctx.fillText('KOJI SPACE · COFFEE BREAK', 70, 120);

    ctx.fillStyle = tpl.fg;
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText(headlineOrder.slice(0, 24), 70, 200);

    if (photoDataUrl) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const boxX = 70;
          const boxY = 260;
          const boxW = 580;
          const boxH = 620;
          const scale = Math.max(boxW / img.width, boxH / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxW, boxH, 28);
          ctx.clip();
          ctx.drawImage(img, boxX + (boxW - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
          ctx.restore();
          resolve();
        };
        img.onerror = () => resolve();
        img.src = photoDataUrl;
      });
    } else {
      ctx.fillStyle = tpl.fg === '#F7F6F2' ? 'rgba(247,246,242,0.08)' : 'rgba(20,38,28,0.06)';
      ctx.beginPath();
      ctx.roundRect(70, 260, 580, 620, 28);
      ctx.fill();
      ctx.fillStyle = tpl.fg;
      ctx.font = 'italic 36px serif';
      ctx.fillText('Take your pleasure in your leisure.', 120, 560);
    }

    ctx.fillStyle = tpl.fg;
    ctx.font = '600 30px sans-serif';
    ctx.fillText(caption.slice(0, 42), 70, 960);

    ctx.fillStyle = tpl.accent;
    ctx.font = 'bold 26px monospace';
    ctx.fillText(`${branch.instagramHandle || '@kojispace.id'} · #KojiSpaceMalang`, 70, 1180);

    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  };

  const handleDownloadStory = async () => {
    const blob = await renderStoryPngBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `koji-moment-${Date.now().toString(36)}.png`;
    a.click();
    URL.revokeObjectURL(url);
    void trackGrowthEvent({ eventType: 'share_ugc', qrContext, orderId: order?.id });
  };

  const handleNativeShare = async () => {
    void trackGrowthEvent({ eventType: 'share_ugc', qrContext, orderId: order?.id });
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Koji Space Moment',
          text: `${caption} — ${headlineOrder} ${branch.instagramHandle}`,
          url: window.location.origin,
        });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(`${caption} · ${branch.instagramHandle}`);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-[115] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
      <div
        className="relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-3xl bg-[#F7F6F2] text-[#14261C] shadow-2xl border border-[#14261C]/15"
        role="dialog"
        aria-label="Share Your Koji Moment"
      >
        <div className="px-5 py-4 border-b border-[#14261C]/12 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#EA580C] font-bold">
              Share Your Koji Moment
            </div>
            <h3 className="koji-cond text-2xl leading-none mt-0.5 m-0">KOJI STORY CARD STUDIO</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup studio story"
            className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-[#14261C]/12 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Interactive Story Card Preview */}
          <div
            className="mx-auto w-full max-w-[280px] aspect-[9/14] rounded-3xl p-4 flex flex-col justify-between border-2 shadow-xl overflow-hidden"
            style={{ backgroundColor: tpl.bg, color: tpl.fg, borderColor: tpl.accent }}
          >
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest font-bold" style={{ color: tpl.accent }}>
                KOJI SPACE · COFFEE BREAK
              </div>
              <div className="koji-cond text-2xl leading-tight mt-1">{headlineOrder}</div>
            </div>

            <div className="my-3 flex-1 rounded-2xl overflow-hidden border border-current/15 flex items-center justify-center bg-current/5">
              {photoDataUrl ? (
                <img src={photoDataUrl} alt="Momen Koji" className="w-full h-full object-cover" />
              ) : (
                <div className="p-4 text-center space-y-1.5">
                  <Sparkles className="w-6 h-6 mx-auto" style={{ color: tpl.accent }} />
                  <div className="koji-serif italic text-sm">Take your pleasure in your leisure.</div>
                  <div className="text-[11px] opacity-65">Opsional: tambah foto kopi Anda</div>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-xs font-semibold leading-snug">{caption}</div>
              <div className="text-[11px] font-mono font-bold" style={{ color: tpl.accent }}>
                {branch.instagramHandle} · #KojiSpaceMalang
              </div>
            </div>
          </div>

          {/* Template & Caption Controls */}
          <div className="flex gap-2">
            {STORY_TEMPLATES.map((t, idx) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTemplateIdx(idx)}
                className={`flex-1 min-h-[40px] px-2.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  templateIdx === idx
                    ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                    : 'bg-white text-[#14261C] border-[#14261C]/15'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              maxLength={80}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Tulis caption momen Koji Anda..."
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#14261C]/15 text-xs"
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#14261C]/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Upload className="w-3.5 h-3.5" /> Foto
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadStory}
              className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Unduh Story PNG
            </button>
            <button
              type="button"
              onClick={handleNativeShare}
              className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#EA580C] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-4 h-4" /> {copiedCaption ? 'Caption Tersalin' : 'Bagikan Sekarang'}
            </button>
          </div>

          <a
            href={branch.instagramUrl || 'https://www.instagram.com/kojispace.id/'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void trackGrowthEvent({ eventType: 'share_ugc', qrContext, orderId: order?.id })}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#14261C]/15 text-xs font-semibold text-[#14261C] flex items-center justify-center gap-2 no-underline hover:bg-neutral-50"
          >
            <Instagram className="w-4 h-4 text-[#EA580C]" />
            <span>Tag {branch.instagramHandle || '@kojispace.id'} di Instagram</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-60" />
          </a>
        </div>
      </div>
    </div>
  );
}

export function VoluntaryGoogleReviewCard({
  branch,
  order,
  qrContext,
  onOpenShareMoment,
}: {
  branch: BranchConfig;
  order?: KojiOrder | null;
  qrContext?: ResolvedQrContext | null;
  onOpenShareMoment?: () => void;
}) {
  return (
    <div className="rounded-2xl bg-[#F7F6F2] border border-[#14261C]/15 p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#EA580C] font-bold">
            Masukan &amp; Cerita Pengalaman
          </div>
          <div className="text-xs font-bold text-[#14261C] mt-0.5">
            Bagikan pengalaman jujur Anda di Koji Space
          </div>
          <p className="text-[11px] text-[#14261C]/70 m-0 mt-0.5 leading-snug">
            Ulasan bersifat sukarela tanpa syarat atau imbalan. Terima kasih telah berkunjung!
          </p>
        </div>
        <Star className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
      </div>

      <div className="flex flex-wrap gap-2">
        <a
          href={branch.googleReviewUrl || 'https://www.google.com/maps'}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            void trackGrowthEvent({
              eventType: 'review_click',
              qrContext,
              orderId: order?.id,
            })
          }
          className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold inline-flex items-center justify-center gap-1.5 no-underline"
        >
          <span>Tulis Ulasan Google</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>

        {onOpenShareMoment && (
          <button
            type="button"
            onClick={onOpenShareMoment}
            className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share Koji Moment</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function GuestToMemberBanner({
  onUpgrade,
  upgrading,
  hasGuestOrders = false,
}: {
  onUpgrade: () => Promise<void>;
  upgrading: boolean;
  hasGuestOrders?: boolean;
}) {
  return (
    <div className="rounded-2xl bg-[#14261C] text-[#F7F6F2] border border-[#14261C]/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-1">
        <div className="text-[11px] font-mono uppercase tracking-wider text-[#FFB27A] font-bold">
          Mode Tamu Aktif · Eksplorasi Bebas
        </div>
        <div className="text-sm font-bold leading-snug">
          {hasGuestOrders
            ? 'Pesanan tamu Anda tetap tersimpan! Gabung My Koji untuk Habit Pass & Poin.'
            : 'Gabung My Koji (1-Tap Google) untuk kumpulkan Poin, Habit Pass & Voucher.'}
        </div>
        <p className="text-[11px] text-[#F7F6F2]/75 m-0">
          Opsional — Anda tetap bisa memesan via QRIS dan memakai Wi-Fi tanpa daftar.
        </p>
      </div>
      <button
        type="button"
        disabled={upgrading}
        onClick={() => void onUpgrade()}
        className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-50"
      >
        <UserPlus className="w-4 h-4" />
        <span>{upgrading ? 'Menghubungkan...' : 'Gabung My Koji'}</span>
      </button>
    </div>
  );
}
