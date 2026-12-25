import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import QRCode from 'qrcode';
import { formatIdrCompact } from '../../services/saasApi';

export function TenantTvDisplay({ slug }: { slug: string }) {
  const [data, setData] = useState<any>(null);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
  const [qrUrl, setQrUrl] = useState('');

  const load = async () => {
    try {
      const res = await fetch(`/api/public/tv/${encodeURIComponent(slug)}`);
      if (res.ok) {
        setData(await res.json());
        setNotFoundError(null);
      } else if (res.status === 404) {
        setNotFoundError(`Tenant TV Display "/tv/${slug}" tidak ditemukan.`);
      }
    } catch {
      // retry on next tick
    }
  };

  useEffect(() => {
    void load();
    const poll = window.setInterval(() => void load(), 10_000);
    const tick = window.setInterval(
      () => setClock(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })),
      15_000
    );
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [slug]);

  useEffect(() => {
    const slides = data?.config?.promoSlides || [];
    if (slides.length <= 1) return;
    const sec = Math.max(4, Number(data?.config?.rotationSec || 10));
    const t = window.setInterval(() => setSlideIdx((i) => (i + 1) % slides.length), sec * 1000);
    return () => window.clearInterval(t);
  }, [data?.config?.rotationSec, data?.config?.promoSlides?.length]);

  useEffect(() => {
    const target = `${window.location.origin}/t/${slug}`;
    QRCode.toDataURL(target, { width: 160, margin: 1 })
      .then(setQrUrl)
      .catch(() => undefined);
  }, [slug]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
    }
  };

  if (notFoundError) {
    return (
      <div className="min-h-screen bg-[#112217] text-white flex flex-col items-center justify-center p-6 text-center gap-4">
        <div className="text-2xl font-extrabold">Smart TV Display Tidak Ditemukan</div>
        <p className="text-sm text-white/75 max-w-md">{notFoundError}</p>
        <a href="/" className="px-5 py-2.5 rounded-full bg-white text-[#112217] text-xs font-bold">
          Kembali ke KOJI SaaS
        </a>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#112217] text-white flex items-center justify-center font-sans text-lg">
        Memuat Smart TV Display ({slug})...
      </div>
    );
  }

  const isLight = data.config?.theme === 'glass_light';
  const mode: 'menu_board' | 'order_queue' | 'split_promo' = data.config?.mode || 'split_promo';
  const menu: any[] = data.menu || [];
  const preparing: any[] = data.queue?.preparing || [];
  const ready: any[] = data.queue?.ready || [];
  const slides: any[] = data.config?.promoSlides || [];
  const activeSlide = slides[slideIdx % Math.max(1, slides.length)];

  return (
    <div
      className={`min-h-screen w-full flex flex-col justify-between p-5 lg:p-8 select-none ${
        isLight
          ? 'bg-[#EEF2EC] text-[#16281B]'
          : 'bg-gradient-to-br from-[#0E1E14] via-[#172F20] to-[#233E2B] text-white'
      }`}
    >
      {/* Top TV Header */}
      <header className={`flex items-center justify-between gap-4 border-b pb-4 ${isLight ? 'border-[#DCE0DC]' : 'border-white/15'}`}>
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#596B42] text-white flex items-center justify-center font-black text-2xl shadow-lg shrink-0">
            {String(data.tenant?.name || 'K').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-2xl lg:text-3xl font-extrabold tracking-tight truncate">{data.tenant?.name}</div>
            <div className={`text-sm truncate ${isLight ? 'text-[#5A6A5C]' : 'text-[#A6B392]'}`}>
              {data.config?.headline}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Keluar Fullscreen' : 'Mode Layar Penuh TV'}
            className={`p-2.5 rounded-xl border transition ${
              isLight
                ? 'bg-white border-[#DCE0DC] text-[#16281B] hover:bg-[#F5F8F3]'
                : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
            }`}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <div className="text-right">
            <div className="text-3xl lg:text-4xl font-mono font-extrabold tabular-nums leading-none">{clock}</div>
            <div className={`text-[11px] uppercase tracking-widest mt-1 ${isLight ? 'text-[#5A6A5C]' : 'text-white/60'}`}>
              Powered by KOJI SaaS
            </div>
          </div>
        </div>
      </header>

      {/* Main TV Body */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 py-6">
        {/* MENU BOARD COLUMN */}
        {(mode === 'menu_board' || mode === 'split_promo') && (
          <section
            className={`${
              mode === 'menu_board' ? 'lg:col-span-12' : 'lg:col-span-7'
            } rounded-3xl p-6 border ${
              isLight ? 'bg-white/85 border-white shadow-lg' : 'bg-white/6 border-white/12 backdrop-blur-xl'
            }`}
          >
            <h2 className={`text-base font-extrabold uppercase tracking-wider mb-4 ${isLight ? 'text-[#1A3A24]' : 'text-[#A6B392]'}`}>
              Live Menu &amp; Harga ({menu.length})
            </h2>
            {menu.length === 0 ? (
              <div className="py-16 text-center opacity-70 text-base">
                Tambahkan produk aktif di KOJI Commerce (atau klik Sync Menu → Commerce) untuk tampil di TV.
              </div>
            ) : (
              <div className={`grid gap-3.5 ${mode === 'menu_board' ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
                {menu.slice(0, mode === 'menu_board' ? 18 : 10).map((item) => (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 border ${
                      isLight ? 'bg-[#F5F8F3] border-[#DCE0DC]' : 'bg-black/20 border-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-base font-bold truncate">{item.title}</div>
                      <div className="text-xs opacity-70 truncate">{item.category}</div>
                    </div>
                    <div className={`text-base font-extrabold shrink-0 ${isLight ? 'text-[#1A3A24]' : 'text-[#A6B392]'}`}>
                      {formatIdrCompact(item.priceIdr)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* RIGHT / QUEUE + PROMO + QR COLUMN */}
        {(mode === 'order_queue' || mode === 'split_promo') && (
          <section
            className={`${
              mode === 'order_queue' ? 'lg:col-span-12' : 'lg:col-span-5'
            } flex flex-col gap-5`}
          >
            {/* Live Order Queue Board */}
            <div className="grid grid-cols-2 gap-4 flex-1">
              <div
                className={`rounded-3xl p-5 border ${
                  isLight ? 'bg-amber-50 border-amber-200' : 'bg-amber-500/15 border-amber-300/25'
                }`}
              >
                <div className={`text-xs font-extrabold uppercase tracking-widest mb-3 ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                  Sedang Disiapkan ({preparing.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {preparing.length === 0 ? (
                    <span className="text-sm opacity-60">Antrean kosong</span>
                  ) : (
                    preparing.map((o) => (
                      <span
                        key={o.orderNumber}
                        className={`px-3.5 py-2 rounded-2xl font-mono text-xl font-black ${
                          isLight ? 'bg-amber-200/80 text-amber-950' : 'bg-black/30 text-white'
                        }`}
                      >
                        {o.orderNumber}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div
                className={`rounded-3xl p-5 border ${
                  isLight ? 'bg-emerald-50 border-emerald-200' : 'bg-emerald-500/20 border-emerald-300/35'
                }`}
              >
                <div className={`text-xs font-extrabold uppercase tracking-widest mb-3 ${isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>
                  Siap Diambil ({ready.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {ready.length === 0 ? (
                    <span className="text-sm opacity-60">Belum ada pesanan siap</span>
                  ) : (
                    ready.map((o) => (
                      <span
                        key={o.orderNumber}
                        className="px-4 py-2.5 rounded-2xl bg-emerald-600 text-white font-mono text-2xl font-black shadow-lg"
                      >
                        {o.orderNumber}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Promo + QR Ordering Box */}
            <div
              className={`rounded-3xl p-5 border flex items-center justify-between gap-4 ${
                isLight ? 'bg-white/90 border-white shadow-md' : 'bg-white/8 border-white/15'
              }`}
            >
              <div className="space-y-1.5 min-w-0">
                {activeSlide?.badge && (
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#596B42] text-white text-[11px] font-bold uppercase tracking-wider">
                    {activeSlide.badge}
                  </span>
                )}
                <div className="text-xl font-extrabold truncate">{activeSlide?.title || data.tenant?.name}</div>
                <div className="text-sm opacity-80">{activeSlide?.subtitle || 'Scan QR untuk pesan langsung dari meja Anda.'}</div>
              </div>
              {data.config?.showQr && qrUrl && (
                <div className="bg-white p-2 rounded-2xl shrink-0 shadow-md text-center">
                  <img src={qrUrl} alt="Order QR" className="w-24 h-24" />
                  <div className="text-[10px] font-bold text-[#1A3A24] mt-0.5">SCAN TO ORDER</div>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Running Footer Ticker */}
      <footer
        className={`rounded-2xl px-5 py-3 text-sm font-semibold flex items-center justify-between gap-4 ${
          isLight ? 'bg-[#1A3A24] text-white' : 'bg-black/35 border border-white/10 text-[#DCE0DC]'
        }`}
      >
        <span className="truncate">{data.config?.tickerText}</span>
        <span className="text-xs font-mono opacity-75 shrink-0">/t/{slug}</span>
      </footer>
    </div>
  );
}
