import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  MapPin,
  MessageCircle,
  RefreshCw,
  Share2,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { formatRupiah, STORE_INFO } from '../../data/kojiData';
import { getWarmOrderStatusCopy } from '../../data/kojiPersona';
import { Order } from '../../types/koji';
import { BotanicalLeavesAccent, KojiLogoMark } from '../shared/KojiBrand';

export function TrackOrdersView() {
  const { orders, setSelectedOrderId, navigate, advanceOrderStatus } = useKoji();
  const [tab, setTab] = useState<'active' | 'history'>('active');

  const activeOrders = orders.filter(
    (o) => o.status !== 'Served' && o.status !== 'Delivered' && o.status !== 'Cancelled'
  );
  const historyOrders = orders.filter(
    (o) => o.status === 'Served' || o.status === 'Delivered' || o.status === 'Cancelled'
  );
  const displayOrders = tab === 'active' ? activeOrders : historyOrders;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-24 lg:pb-12 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green lg:hidden"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="font-display font-bold text-lg sm:text-2xl text-koji-ink">
            Track Pesanan
          </h1>
        </div>
        <div className="flex gap-1 p-1 bg-white border border-koji-border rounded-full">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold ${
              tab === 'active' ? 'bg-koji-green text-white' : 'text-koji-ink/70'
            }`}
          >
            Aktif ({activeOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold ${
              tab === 'history' ? 'bg-koji-green text-white' : 'text-koji-ink/70'
            }`}
          >
            Riwayat
          </button>
        </div>
      </div>

      {displayOrders.length === 0 ? (
        <div className="koji-card p-8 sm:p-12 text-center space-y-3">
          <Clock className="w-8 h-8 text-koji-green/40 mx-auto" />
          <p className="text-xs sm:text-sm text-koji-ink/65">Belum ada pesanan pada tab ini.</p>
          <button
            type="button"
            onClick={() => navigate('catalog')}
            className="px-5 py-2.5 rounded-full bg-koji-cta text-white text-xs sm:text-sm font-bold"
          >
            Pesan Sekarang
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {displayOrders.map((order) => (
            <div key={order.id} className="koji-card p-4 sm:p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-mono text-sm sm:text-base font-bold text-koji-green">
                      {order.id}
                    </p>
                    <p className="text-[11px] sm:text-xs text-koji-ink/65">
                      {order.dateLabel} ·{' '}
                      {order.fulfillmentMethod === 'dine_in'
                        ? `Meja ${order.tableNumber}`
                        : order.fulfillmentMethod === 'takeaway'
                        ? 'Takeaway'
                        : 'Delivery'}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-koji-cta">{order.status}</span>
                </div>

                <div className="text-xs text-koji-ink/80 bg-koji-canvas rounded-xl p-3 space-y-1">
                  {order.items.map((item, idx) => (
                    <p key={idx}>
                      {item.quantity}× {item.name}
                    </p>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="font-display font-extrabold text-sm sm:text-base text-koji-green tabular-nums">
                  {formatRupiah(order.total)}
                </span>
                <div className="flex gap-2">
                  {tab === 'active' && order.paymentStatus === 'Paid' && (
                    <button
                      type="button"
                      onClick={() => advanceOrderStatus(order.id)}
                      className="px-3 py-1.5 rounded-full bg-koji-canvas border border-koji-border-strong text-[11px] font-semibold text-koji-green"
                    >
                      Update POS
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOrderId(order.id);
                      navigate('order_detail');
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-koji-green text-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    Detail
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OrderDetailView() {
  const {
    orders,
    selectedOrderId,
    navigate,
    reorderOrder,
    openSupportWithOrder,
    showToast,
    advanceOrderStatus,
    siteConfig,
  } = useKoji();
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [serviceBusy, setServiceBusy] = useState<string | null>(null);
  const [serviceCooldown, setServiceCooldown] = useState<Record<string, boolean>>({});

  const order: Order = orders.find((o) => o.id === selectedOrderId) || orders[0];

  const handleTableService = async (category: 'panggil_staf' | 'minta_bill' | 'minta_air', label: string) => {
    if (!order || order.fulfillmentMethod !== 'dine_in' || serviceBusy || serviceCooldown[category]) return;
    const tableCode = order.tableNumber ? `Meja ${order.tableNumber}` : 'Meja Dine-In';
    setServiceBusy(category);
    try {
      const resp = await fetch('/api/backoffice/service-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableCode,
          category,
          note: `${label} dari Order ${order.id}`,
          customerName: 'Tamu Meja',
        }),
      });
      if (!resp.ok) throw new Error('Gagal mengirim permintaan.');
      setServiceCooldown((p) => ({ ...p, [category]: true }));
      showToast(`${label} terkirim ke tim ${tableCode}.`);
      window.setTimeout(() => {
        setServiceCooldown((p) => ({ ...p, [category]: false }));
      }, 30000);
    } catch {
      showToast('Gagal menghubungi tim bar. Silakan panggil staf terdekat.', 'error');
    } finally {
      setServiceBusy(null);
    }
  };

  const timelineSteps =
    order.fulfillmentMethod === 'shipping'
      ? [
          { key: 'Order Confirmed', label: 'Order Confirmed', sub: 'Pesanan diterima' },
          { key: 'Preparing', label: 'Preparing', sub: 'Sedang disiapkan' },
          { key: 'Ready for Dispatch', label: 'Ready for Dispatch', sub: 'Menunggu kurir' },
          { key: 'On the Way', label: 'On the Way', sub: 'Dalam perjalanan' },
          { key: 'Delivered', label: 'Delivered', sub: 'Pesanan tiba' },
        ]
      : [
          { key: 'Pending', label: 'Pending', sub: 'Menunggu POS' },
          { key: 'Brewing', label: 'Brewing', sub: 'Sedang diracik' },
          { key: 'Ready', label: 'Ready', sub: 'Siap diambil' },
          { key: 'Served', label: 'Served', sub: 'Disajikan' },
        ];

  const currentIdx = timelineSteps.findIndex((s) => s.key === order.status);
  const isCompleted = order.status === 'Served' || order.status === 'Delivered';

  const handleShareMoment = async () => {
    const shareText = `Menikmati Coffee Break favorit dari KOJI SPACE (${order.id}). Take your Pleasure in your Leisure!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'KOJI SPACE Moment', text: shareText, url: window.location.href });
        return;
      } catch {
        // Fallback
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      showToast('Koji Moment disalin ke clipboard');
    } catch {
      showToast('Siap dibagikan!', 'info');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-12 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('track')}
            className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display font-bold text-base sm:text-xl text-koji-green font-mono">
              {order.id}
            </h1>
            <p className="text-[11px] sm:text-xs text-koji-ink/65">
              {order.status} · {order.dateLabel}
            </p>
          </div>
        </div>
        {!isCompleted && order.status !== 'Cancelled' && (
          <button
            type="button"
            onClick={() => advanceOrderStatus(order.id)}
            className="px-3.5 py-1.5 rounded-full bg-koji-sage text-koji-green text-[11px] sm:text-xs font-semibold"
          >
            Lanjut Step
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-6 space-y-3.5">
          {/* Order Progress */}
          <div className="koji-card relative overflow-hidden p-4 sm:p-5 space-y-3">
            <BotanicalLeavesAccent className="w-24 h-24 absolute -right-4 -top-4 opacity-35 pointer-events-none" />
            <h2 className="font-display font-bold text-xs sm:text-sm text-koji-green">
              Progres Pesanan
            </h2>
            <p className="text-xs text-koji-green bg-koji-sage/70 rounded-xl px-3 py-2 font-medium relative z-10">
              {getWarmOrderStatusCopy(order.status)}
            </p>
            <div className="space-y-1.5 relative z-10">
              <div className="w-full h-2 rounded-full bg-koji-muted overflow-hidden">
                <div
                  className="h-full bg-koji-cta transition-all duration-300"
                  style={{
                    width: `${
                      order.status === 'Cancelled'
                        ? 0
                        : Math.max(
                            12,
                            Math.round(
                              ((Math.max(0, currentIdx) + 1) / timelineSteps.length) * 100
                            )
                          )
                    }%`,
                  }}
                />
              </div>
              {!isCompleted && order.status !== 'Cancelled' && (
                <div className="flex items-center justify-between text-[11px] text-koji-ink/60">
                  <span>Tahap {Math.max(1, currentIdx + 1)}/{timelineSteps.length}</span>
                  <span>
                    {order.status === 'Ready'
                      ? 'Siap disajikan sekarang'
                      : order.status === 'Brewing'
                      ? 'Estimasi ±5–8 menit'
                      : 'Menunggu konfirmasi bar'}
                  </span>
                </div>
              )}
            </div>
            {timelineSteps.map((step, idx) => {
              const done = currentIdx >= idx && order.status !== 'Cancelled';
              const current = currentIdx === idx;
              return (
                <div key={step.key} className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center ${
                        done
                          ? current
                            ? 'bg-koji-cta text-white'
                            : 'bg-koji-green text-white'
                          : 'bg-koji-muted text-koji-ink/35'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                    </span>
                    <span className={done ? 'font-semibold text-koji-ink' : 'text-koji-ink/45'}>
                      {step.label}
                    </span>
                  </div>
                  <span className="text-[11px] text-koji-ink/60">{step.sub}</span>
                </div>
              );
            })}
          </div>

          {order.fulfillmentMethod === 'dine_in' && order.status !== 'Cancelled' && (
            <div className="koji-card p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-xs sm:text-sm text-koji-green">
                  Bantuan Meja {order.tableNumber}
                </h2>
                <span className="text-[11px] text-koji-ink/55">Langsung ke tim</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'panggil_staf', label: 'Panggil Staf' },
                    { id: 'minta_bill', label: 'Minta Bill' },
                    { id: 'minta_air', label: 'Air / Tisu' },
                  ] as const
                ).map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    disabled={serviceBusy === act.id || Boolean(serviceCooldown[act.id])}
                    onClick={() => void handleTableService(act.id, act.label)}
                    className="min-h-[44px] px-2.5 py-2 rounded-xl border border-koji-border-strong bg-white hover:bg-koji-canvas disabled:opacity-55 text-[11px] sm:text-xs font-semibold text-koji-green cursor-pointer transition-colors"
                  >
                    {serviceCooldown[act.id] ? 'Terkirim ✓' : act.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Fulfillment */}
          <div className="koji-card p-4 sm:p-5 space-y-1.5 text-xs sm:text-sm">
            <p className="text-[10px] font-bold uppercase text-koji-cta">Fulfillment</p>
            {order.fulfillmentMethod === 'takeaway' && (
              <p className="font-bold text-koji-green">
                Takeaway Self · {order.pickupTime || 'Ambil Sendiri di Bar'}
              </p>
            )}
            {order.fulfillmentMethod === 'dine_in' && (
              <p className="font-bold text-koji-green">
                Dine In · Meja {order.tableNumber} ({order.tableArea})
              </p>
            )}
            {order.fulfillmentMethod === 'shipping' && (
              <p className="font-bold text-koji-green inline-flex items-center gap-1">
                <Truck className="w-3.5 h-3.5 text-koji-cta" />
                {order.deliveryAddress}
              </p>
            )}
            <p className="text-koji-ink/65 inline-flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {order.paymentMethod} ({order.paymentStatus === 'Paid' ? 'Lunas' : order.paymentStatus})
            </p>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-3.5">
          {/* Products & Totals */}
          <div className="koji-card p-4 sm:p-5 space-y-2.5">
            <h2 className="font-display font-bold text-xs sm:text-sm text-koji-green">Produk</h2>
            <div className="space-y-1.5 text-xs sm:text-sm">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex justify-between">
                  <span>
                    {item.quantity}× {item.name}
                  </span>
                  <span className="font-semibold tabular-nums">{formatRupiah(item.price)}</span>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-koji-muted space-y-1 text-xs sm:text-sm">
              <div className="flex justify-between text-koji-ink/70">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatRupiah(order.subtotal)}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-koji-cta">
                  <span>Diskon / Reward</span>
                  <span className="tabular-nums">-{formatRupiah(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between font-display font-extrabold text-sm sm:text-base text-koji-green pt-1">
                <span>TOTAL</span>
                <span className="tabular-nums">{formatRupiah(order.total)}</span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setReceiptOpen(true)}
              className="koji-card py-2.5 px-2 flex flex-col items-center gap-1 text-[11px] sm:text-xs font-semibold text-koji-green"
            >
              <FileText className="w-4 h-4" />
              Lihat Struk
            </button>
            <button
              type="button"
              onClick={() => reorderOrder(order)}
              className="koji-card py-2.5 px-2 flex flex-col items-center gap-1 text-[11px] sm:text-xs font-semibold text-koji-green"
            >
              <RefreshCw className="w-4 h-4" />
              Pesan Lagi
            </button>
            <button
              type="button"
              onClick={() => openSupportWithOrder(order.id)}
              className="koji-card py-2.5 px-2 flex flex-col items-center gap-1 text-[11px] sm:text-xs font-semibold text-koji-green"
            >
              <MessageCircle className="w-4 h-4" />
              Chat Koji
            </button>
          </div>

          {/* Voluntary Review */}
          <div className="koji-card p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Star className="w-4 h-4 text-koji-cta" />
              <h2 className="font-display font-bold text-sm text-koji-green">
                Masukan & Cerita Pengalaman
              </h2>
            </div>
            <p className="text-xs text-koji-ink/70">
              Bagikan pengalaman jujur Anda di Koji Space.
            </p>
            <p className="text-[10px] text-koji-ink/60 bg-koji-canvas p-2.5 rounded-xl">
              Ulasan bersifat sukarela tanpa syarat atau imbalan. Terima kasih telah berkunjung!
            </p>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={siteConfig.storeInfo.googleReviewUrl}
                target="_blank"
                rel="noreferrer"
                className="py-2.5 rounded-full bg-koji-green text-white text-[11px] font-semibold flex items-center justify-center gap-1"
              >
                Tulis Ulasan Google
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={handleShareMoment}
                className="py-2.5 rounded-full bg-koji-canvas border border-koji-border-strong text-koji-green text-[11px] font-semibold flex items-center justify-center gap-1"
              >
                <Share2 className="w-3 h-3" />
                Share Moment
              </button>
            </div>
          </div>
        </div>
      </div>

      {receiptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-koji-forest-deep/50 backdrop-blur-xs"
            onClick={() => setReceiptOpen(false)}
          />
          <div className="relative z-10 w-full max-w-[330px] glassmorphism bg-white/92 rounded-3xl p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <KojiLogoMark
                  variant={siteConfig.branding.logoVariant}
                  customLogoUrl={siteConfig.branding.customLogoUrl}
                  className="w-5 h-5"
                />
                <span className="font-display font-bold text-xs text-koji-green">STRUK KOJI</span>
              </div>
              <button
                type="button"
                onClick={() => setReceiptOpen(false)}
                className="w-7 h-7 rounded-full bg-koji-canvas flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-[11px] text-koji-ink-strong/75 border-y border-dashed border-koji-border-muted py-2 space-y-0.5">
              <p className="font-serif italic text-koji-leaf">{siteConfig.storeInfo.tagline}</p>
              <p className="font-semibold text-koji-forest">{siteConfig.storeInfo.address}</p>
              <p>
                {order.id} · {order.dateLabel}
              </p>
            </div>
            <div className="space-y-1 text-xs">
              {order.items.map((item, i) => (
                <div key={i} className="flex justify-between">
                  <span>
                    {item.quantity}× {item.name}
                  </span>
                  <span className="tabular-nums">{formatRupiah(item.price)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-dashed border-koji-border-muted pt-2 flex justify-between font-bold text-sm text-koji-green">
              <span>TOTAL</span>
              <span className="tabular-nums">{formatRupiah(order.total)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
