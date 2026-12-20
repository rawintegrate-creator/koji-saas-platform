import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Coffee,
  Copy,
  MapPin,
  QrCode,
  Sparkles,
  Utensils,
  Wifi,
  X,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { QrCodeMatrix } from './KojiBrand';

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

export function QrScannerModal() {
  const {
    route,
    qrScannerOpen,
    setQrScannerOpen,
    tables,
    selectTable,
    setFulfillmentMethod,
    navigate,
    showToast,
    checkInWeeklyStreak,
    siteConfig,
  } = useKoji();

  const [activeTab, setActiveTab] = useState<'scan' | 'wifi'>('scan');
  const [manualCode, setManualCode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!qrScannerOpen) {
      stopCamera();
      setCameraMessage(null);
      setActiveTab('scan');
      setManualCode('');
    }
    return () => stopCamera();
  }, [qrScannerOpen]);

  const handleDecodedPayload = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const upper = clean.toUpperCase();

    if (upper.includes('WIFI')) {
      stopCamera();
      setActiveTab('wifi');
      showToast('QR Wi-Fi KOJI SPACE terdeteksi', 'info');
      return;
    }

    const mejaMatchParam = clean.match(/meja=([^&\s]+)/i)?.[1];
    const tableToken = (mejaMatchParam || upper.replace(/^KOJI-TABLE:/i, '').replace(/^MEJA\s+/i, '')).trim().toUpperCase();
    const matched = tables.find(
      (t) => t.number.toUpperCase() === tableToken || t.id.toUpperCase() === tableToken
    );

    if (!matched) {
      showToast(`Kode meja "${clean}" tidak ditemukan`, 'error');
      return;
    }
    if (!matched.available) {
      showToast(`Meja ${matched.number} sedang tidak tersedia`, 'error');
      return;
    }

    stopCamera();
    selectTable(matched);
    setFulfillmentMethod('dine_in');
    setQrScannerOpen(false);
    showToast(`Meja ${matched.number} (${matched.area}) terhubung via QR`);
    if (route !== 'order_mode') {
      navigate('catalog');
    }
  };

  const startCameraScan = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage('Perangkat belum mendukung akses kamera langsung. Pilih meja atau masukkan kode QR di bawah.');
      return;
    }
    setCameraMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }

      const DetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
      }).BarcodeDetector;

      if (DetectorCtor && videoRef.current) {
        const detector = new DetectorCtor({ formats: ['qr_code'] });
        const scanTick = async () => {
          if (!streamRef.current || !videoRef.current) return;
          try {
            const results = await detector.detect(videoRef.current);
            const found = results.find((r) => Boolean(r.rawValue))?.rawValue;
            if (found) {
              handleDecodedPayload(found);
              return;
            }
          } catch {
            // ignore transient frame errors
          }
          if (streamRef.current) {
            window.setTimeout(() => void scanTick(), 450);
          }
        };
        window.setTimeout(() => void scanTick(), 450);
      } else {
        setCameraMessage('Kamera aktif. Jika browser belum mendukung auto-deteksi QR, pilih nomor meja di bawah.');
      }
    } catch {
      setCameraActive(false);
      setCameraMessage('Izin kamera belum aktif. Pilih nomor meja atau QR Wi-Fi di bawah secara langsung.');
    }
  };

  const handleCopyWifiSsid = async () => {
    try {
      await navigator.clipboard.writeText(siteConfig.storeInfo.wifiSsid);
      showToast(`SSID ${siteConfig.storeInfo.wifiSsid} disalin`);
    } catch {
      showToast(siteConfig.storeInfo.wifiSsid, 'info');
    }
  };

  if (!qrScannerOpen) return null;

  const wifiPayload = `WIFI:T:WPA;S:${siteConfig.storeInfo.wifiSsid};;`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="fixed inset-0 bg-koji-forest-deep/55 backdrop-blur-sm"
        onClick={() => setQrScannerOpen(false)}
      />
      <div className="relative z-10 w-full max-w-md rounded-t-[28px] sm:rounded-[28px] bg-gradient-to-b from-white/95 to-[#F4F6F4]/95 backdrop-blur-2xl border border-white/60 shadow-[0_24px_60px_rgba(11,40,29,0.28)] p-5 space-y-4 max-h-[90dvh] overflow-y-auto">
        <div className="w-10 h-1 rounded-full bg-koji-border-muted mx-auto sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-koji-green text-white flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base text-koji-forest leading-tight">
                Pemindai QR & Check-in
              </h2>
              <p className="text-xs text-koji-ink/65">
                Scan QR Meja, akses Wi-Fi, atau check-in venue
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setQrScannerOpen(false)}
            aria-label="Tutup Pemindai QR"
            className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-ink shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-koji-surface-warm border border-koji-border">
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'scan'
                ? 'bg-white text-koji-forest shadow-xs'
                : 'text-koji-ink/65 hover:text-koji-forest'
            }`}
          >
            <Utensils className="w-3.5 h-3.5" />
            QR Meja & Check-in
          </button>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setActiveTab('wifi');
            }}
            className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'wifi'
                ? 'bg-white text-koji-forest shadow-xs'
                : 'text-koji-ink/65 hover:text-koji-forest'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            QR Wi-Fi Space
          </button>
        </div>

        {activeTab === 'scan' ? (
          <div className="space-y-3.5">
            {/* Camera Viewfinder */}
            <div className="relative rounded-2xl overflow-hidden bg-koji-forest text-white p-4 flex flex-col items-center justify-center min-h-[172px] text-center">
              {cameraActive ? (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="relative z-10 w-36 h-36 rounded-2xl border-2 border-white/80 shadow-[0_0_0_999px_rgba(11,40,29,0.45)] flex items-center justify-center">
                    <span className="text-[11px] font-medium bg-black/55 px-2.5 py-1 rounded-full">
                      Arahkan ke QR Meja
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="relative z-10 mt-3 px-3.5 py-1.5 rounded-full bg-white/20 backdrop-blur-md text-xs font-semibold"
                  >
                    Matikan Kamera
                  </button>
                </>
              ) : (
                <div className="space-y-2.5">
                  <div className="w-12 h-12 rounded-2xl bg-white/12 flex items-center justify-center mx-auto">
                    <Camera className="w-6 h-6 text-koji-amber" />
                  </div>
                  <div>
                    <p className="font-display font-semibold text-sm">
                      Pindai QR di Meja {siteConfig.storeInfo.name}
                    </p>
                    <p className="text-xs text-koji-cream/80 mt-0.5">
                      Otomatis hubungkan nomor meja ke pesanan Dine-in kamu
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void startCameraScan()}
                    className="px-4 py-2 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Aktifkan Kamera Scanner
                  </button>
                </div>
              )}
            </div>

            {cameraMessage && (
              <p className="text-xs text-koji-ink/75 bg-koji-surface-warm border border-koji-border rounded-xl px-3 py-2">
                {cameraMessage}
              </p>
            )}

            {/* Quick Table Picks */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-koji-forest">
                Atau pilih cepat nomor meja di lokasi:
              </p>
              <div className="grid grid-cols-4 gap-2">
                {tables
                  .filter((t) => t.available)
                  .slice(0, 4)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleDecodedPayload(t.number)}
                      className="py-2 px-2 rounded-xl bg-white border border-koji-border hover:border-koji-green text-xs font-semibold text-koji-forest transition-colors"
                    >
                      Meja {t.number}
                    </button>
                  ))}
              </div>
            </div>

            {/* Manual Code Entry */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleDecodedPayload(manualCode);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Ketik nomor meja (contoh: 01, VIP-01)..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-koji-border-strong text-xs focus:outline-none focus:border-koji-green"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-koji-forest text-white text-xs font-semibold shrink-0"
              >
                Hubungkan
              </button>
            </form>

            {/* Venue Check-in Strip */}
            <div className="rounded-2xl bg-koji-sage/75 border border-koji-sage-border p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-koji-green shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-koji-forest truncate">
                    Check-in di {siteConfig.storeInfo.shortAddress}
                  </p>
                  <p className="text-[11px] text-koji-ink/70 truncate">
                    Catat kunjungan & nyalakan Streak Mingguan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  checkInWeeklyStreak();
                  setQrScannerOpen(false);
                }}
                className="px-3 py-1.5 rounded-full bg-koji-green text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <Sparkles className="w-3 h-3" />
                Check-in
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5 text-center">
            <div className="rounded-2xl bg-white border border-koji-border p-4 space-y-3">
              <div className="flex items-center justify-center gap-2 text-koji-green">
                <Coffee className="w-4 h-4" />
                <span className="font-display font-bold text-sm">
                  {siteConfig.storeInfo.wifiSsid}
                </span>
              </div>
              <div className="p-2.5 rounded-2xl bg-koji-canvas border border-koji-border inline-block mx-auto">
                <QrCodeMatrix value={wifiPayload} size={152} />
              </div>
              <p className="text-xs text-koji-ink/70 leading-relaxed">
                Arahkan kamera HP untuk menyambung otomatis ke Wi-Fi {siteConfig.storeInfo.name}.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopyWifiSsid()}
                className="py-2.5 px-3 rounded-full bg-white border border-koji-border text-xs font-semibold text-koji-forest inline-flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                Salin Nama Wi-Fi
              </button>
              <button
                type="button"
                onClick={() => {
                  setQrScannerOpen(false);
                  navigate('wifi');
                }}
                className="py-2.5 px-3 rounded-full bg-koji-green text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Buka Halaman Wi-Fi
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
