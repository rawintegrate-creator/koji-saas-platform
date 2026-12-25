import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { formatIdrCompact } from '../../services/saasApi';

export function TenantTvDisplay({ slug }: { slug: string }) {
  const [data, setData] = useState<any>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
  const [qrUrl, setQrUrl] = useState('');

  const load = async () => {
    try {
      const res = await fetch(`/api/public/tv/${encodeURIComponent(slug)}`);
      if (res.ok) setData(await res.json());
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
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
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

  if (!data) {
    return (
      <div className="min-h-screen bg-[#112217] text-white flex items-center justify-center font-sans text-lg">
        Loading TV Display ({slug})...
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
      className={`min-h-screen w-full flex flex-col justify-between p-6 lg:p-8 select-none ${
        isLight
          ? 'bg-[#EEF2EC] text-[#16281B]'
          : 'bg-gradient-to-br from-[#0E1E14] via-[#172F20] to-[#233E2B] text-white'
      }`}
    >
      {/* Top TV Header */}
      <header className="flex items-center justify-between gap-4 border-b border-white/15 pb-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#596B42] text-white flex items-center justify-center font-black text-2xl shadow-lg">
            {String(data.tenant?.name || 'K').slice(0, 1).toUpperCase()}
          </div>
          <div>
            <div className="text-2xl lg:text-3xl font-extrabold tracking-tight">{data.tenant?.name}</div>
            <div className={`text-sm ${isLight ? 'text-[#5A6A5C]' : 'text-[#A6B392]'}`}>
              {data.config?.headline}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-3xl lg:text-4xl font-mono font-extrabold tabular-nums">{clock}</div>
          <div className={`text-xs uppercase tracking-widest ${isLight ? 'text-[#5A6A5C]' : 'text-white/60'}`}>
            Powered by KOJI SaaS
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
              isLight ? 'bg-white/80 border-white shadow-lg' : 'bg-white/6 border-white/12 backdrop-blur-xl'
            }`}
          >
            <h2 className="text-lg font-extrabold uppercase tracking-wider mb-4 text-[#A6B392]">
              Live Menu &amp; Prices
            </h2>
            {menu.length === 0 ? (
              <div className="py-16 text-center opacity-70 text-base">
                Add active products in KOJI Commerce (or click Sync Menu → Commerce) to display on TV.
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
                    <div className="text-base font-extrabold text-[#A6B392] shrink-0">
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
                <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300 mb-3">
                  Sedang Disiapkan ({preparing.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {preparing.length === 0 ? (
                    <span className="text-sm opacity-60">Antrean kosong</span>
                  ) : (
                    preparing.map((o) => (
                      <span
                        key={o.orderNumber}
                        className="px-3.5 py-2 rounded-2xl bg-black/30 font-mono text-xl font-black"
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
                <div className="text-xs font-extrabold uppercase tracking-widest text-emerald-300 mb-3">
                  Siap Diambil ({ready.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {ready.length === 0 ? (
                    <span className="text-sm opacity-60">Belum ada pesanan siap</span>
                  ) : (
                    ready.map((o) => (
                      <span
                        key={o.orderNumber}
                        className="px-4 py-2.5 rounded-2xl bg-emerald-500 text-white font-mono text-2xl font-black shadow-lg"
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
                isLight ? 'bg-white/85 border-white' : 'bg-white/8 border-white/15'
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
