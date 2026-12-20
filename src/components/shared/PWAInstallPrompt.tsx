import React, { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export function OfflineIndicator() {
  const { isOnline } = usePWAInstall();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-koji-ink text-koji-canvas px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 sticky top-0 z-50 border-b border-koji-cta/40"
    >
      <WifiOff className="w-3.5 h-3.5 text-koji-cta shrink-0" />
      <span>Kamu lagi offline nih. Mode baca tetap jalan, sambungkan internet untuk kirim pesanan.</span>
    </div>
  );
}

export function PWAInstallButton({
  variant = 'pill',
  showFallbackHint = false,
}: {
  variant?: 'pill' | 'card' | 'drawer';
  showFallbackHint?: boolean;
}) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isIOSModalOpen,
    openIOSModal,
    closeIOSModal,
    promptInstall,
  } = usePWAInstall();

  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;
  if (!isInstallable && !isIOS && !showFallbackHint) return null;

  const handleClick = async () => {
    const res = await promptInstall();
    if (res === 'unavailable') {
      if (isIOS) {
        openIOSModal();
      } else {
        setGuideOpen(true);
      }
    }
  };

  return (
    <>
      {variant === 'pill' && (
        <button
          type="button"
          onClick={handleClick}
          className="px-3.5 py-2 rounded-full bg-koji-sage hover:bg-koji-sage-border text-koji-green text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install App</span>
        </button>
      )}

      {variant === 'drawer' && (
        <button
          type="button"
          onClick={handleClick}
          className="w-full py-2.5 px-3.5 rounded-xl bg-koji-sage hover:bg-koji-sage-border text-koji-green text-xs font-bold flex items-center justify-between transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-koji-green" />
            Pasang My Koji di HP
          </span>
          <span className="px-2 py-0.5 rounded-full bg-koji-green text-white text-[10px]">
            PWA
          </span>
        </button>
      )}

      {variant === 'card' && (
        <div className="koji-card p-4 sm:p-5 space-y-3 border border-koji-sage-border bg-koji-sage-light">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-koji-green text-white flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-sm text-koji-green">
                  Install Aplikasi My Koji
                </h2>
                <p className="text-[11px] text-koji-ink/70">
                  Akses cepat Menu, Metode Order, Streak Mingguan & Wi-Fi langsung dari Home Screen.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[10px] text-koji-green">
            <div className="px-2.5 py-1.5 rounded-xl bg-white border border-koji-border font-semibold">
              Shortcut: Menu Koji
            </div>
            <div className="px-2.5 py-1.5 rounded-xl bg-white border border-koji-border font-semibold">
              Shortcut: Metode Order
            </div>
            <div className="px-2.5 py-1.5 rounded-xl bg-white border border-koji-border font-semibold">
              Shortcut: Streak & Voucher
            </div>
            <div className="px-2.5 py-1.5 rounded-xl bg-white border border-koji-border font-semibold">
              Shortcut: Wi-Fi Griya Shanta
            </div>
          </div>

          <button
            type="button"
            onClick={handleClick}
            className="w-full py-2.5 rounded-full bg-koji-green hover:bg-koji-forest-deep text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            {isIOS ? 'Lihat Cara Install di iPhone/iPad' : 'Pasang My Koji Sekarang'}
          </button>
        </div>
      )}

      {(isIOSModalOpen || guideOpen) && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-koji-forest-deep/55 backdrop-blur-xs"
            onClick={() => {
              closeIOSModal();
              setGuideOpen(false);
            }}
          />
          <div className="relative z-10 w-full max-w-md bg-koji-canvas rounded-t-[28px] sm:rounded-[28px] border border-white/80 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-koji-green text-white flex items-center justify-center">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-koji-cta">
                    App My Koji (PWA)
                  </p>
                  <h3 className="font-display font-extrabold text-base text-koji-green">
                    Pasang ke Layar Utama HP
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  closeIOSModal();
                  setGuideOpen(false);
                }}
                aria-label="Tutup"
                className="w-8 h-8 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5 text-xs text-koji-ink/80 bg-white rounded-2xl p-4 border border-koji-border">
                <p className="font-bold text-koji-green">Langkah cepat di Safari iOS:</p>
                <p className="flex items-center gap-2">
                  <Share className="w-4 h-4 text-koji-cta shrink-0" />
                  <span>
                    1. Ketuk tombol <strong>Bagikan (Share)</strong> di bar bawah Safari.
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <PlusSquare className="w-4 h-4 text-koji-green shrink-0" />
                  <span>
                    2. Pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong> lalu ketuk{' '}
                    <strong>Tambah</strong>.
                  </span>
                </p>
              </div>
            ) : (
              <div className="space-y-2 text-xs text-koji-ink/80 bg-white rounded-2xl p-4 border border-koji-border">
                <p className="font-bold text-koji-green">Cara pasang dari Browser Android / Desktop:</p>
                <p>1. Buka menu browser (ikon titik tiga ⋮ di pojok kanan atas).</p>
                <p>
                  2. Pilih <strong>Tambahkan ke Layar Utama / Install App</strong> agar ikon{' '}
                  <strong>My Koji</strong> & App Shortcuts muncul di HP kamu.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                closeIOSModal();
                setGuideOpen(false);
              }}
              className="w-full py-2.5 rounded-full bg-koji-green text-white text-xs font-bold"
            >
              Oke, Mengerti!
            </button>
          </div>
        </div>
      )}
    </>
  );
}
