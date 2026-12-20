import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Gift,
  MapPin,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { formatRupiah } from '../../data/kojiData';
import { CartItem, Product } from '../../types/koji';
import { formatSelectedOptionsSummary, resolveProductOptionGroups } from '../../utils/menuOptions';
import { BotanicalLeavesAccent, ProductVisual } from '../shared/KojiBrand';
import { ProductDetailModal } from '../shared/ProductDetailModal';

export function CartView() {
  const {
    cart,
    products,
    optionGroups,
    updateCartItem,
    updateCartQty,
    removeFromCart,
    clearCart,
    cartSubtotal,
    vouchers,
    selectedVoucherId,
    setSelectedVoucherId,
    fulfillmentMethod,
    selectedTable,
    takeawayDetails,
    selectedAddress,
    navigate,
  } = useKoji();

  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [editingCartItem, setEditingCartItem] = useState<CartItem | null>(null);

  const editingProduct: Product | null = editingCartItem
    ? products.find((p) => p.id === editingCartItem.productId) || {
        id: editingCartItem.productId,
        name: editingCartItem.name,
        category: 'Signature',
        price: editingCartItem.unitPrice,
        description: 'Menu pilihan di KOJI SPACE.',
        image: editingCartItem.image,
        cupTint: editingCartItem.cupTint,
        isBeverage: Boolean(editingCartItem.iceLevel || editingCartItem.sugarLevel),
        optionGroupIds: [],
      }
    : null;

  const claimedVouchers = vouchers.filter((v) => v.claimed && !v.used);
  const activeVoucher = claimedVouchers.find((v) => v.id === selectedVoucherId) || null;
  const discount =
    activeVoucher && cartSubtotal >= activeVoucher.minSpend ? activeVoucher.discountAmount : 0;
  const deliveryFee = fulfillmentMethod === 'shipping' ? selectedAddress.fee : 0;
  const total = Math.max(0, cartSubtotal - discount + deliveryFee);

  if (cart.length === 0) {
    return (
      <div className="max-w-md mx-auto px-4 pt-16 pb-20 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-[#14261C]/8 text-[#14261C] flex items-center justify-center mx-auto">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <div>
          <h1 className="font-display font-bold text-xl text-[#14261C]">Keranjang Masih Sepi Nih</h1>
          <p className="text-xs sm:text-sm text-[#14261C]/65 mt-1">
            Yuk pilih kopi, matcha, atau nasi katsu biar fokus nugasnya makin jalan!
          </p>
        </div>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => navigate('catalog')}
            className="px-6 py-3 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            Explore Menu
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-12 space-y-3.5 lg:space-y-5">
      {/* Header matching Reference Image 2 (Top-right screen) */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('catalog')}
            className="w-9 h-9 rounded-full bg-white border border-[#14261C]/15 flex items-center justify-center text-[#14261C] hover:border-[#14261C]/40 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="font-display font-bold text-lg sm:text-2xl text-[#14261C]">
            Keranjang Belanja
          </h1>
        </div>
        <button
          type="button"
          onClick={clearCart}
          className="text-xs font-medium text-koji-ink/70 hover:text-koji-cta inline-flex items-center gap-1"
        >
          Hapus Semua
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Mode Banner */}
      <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-koji-sage flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-koji-green shrink-0" />
          <p className="text-xs sm:text-sm font-semibold text-koji-green truncate">
            {fulfillmentMethod === 'dine_in'
              ? `Dine In · Meja ${selectedTable.number} (${selectedTable.area})`
              : fulfillmentMethod === 'takeaway'
              ? `Takeaway · ${takeawayDetails.pickupMethod}`
              : `Shipping · ${selectedAddress.street}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('order_mode')}
          className="text-[11px] sm:text-xs font-bold text-koji-cta shrink-0"
        >
          Ubah
        </button>
      </div>

      {/* Desktop 2-column split: Cart Items Left + Voucher & Summary Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
        <div className="lg:col-span-7 space-y-2.5">
          {cart.map((item) => {
            const matchedProduct = products.find((p) => p.id === item.productId);
            const hasOptionGroups = matchedProduct
              ? resolveProductOptionGroups(matchedProduct, optionGroups).length > 0
              : false;
            const summaryText = formatSelectedOptionsSummary(item);
            const showSummary =
              item.isBundle ||
              summaryText !== 'Tanpa tambahan' ||
              Boolean(item.notes?.trim());

            const handleOpenCartItem = () => {
              if (item.isBundle) {
                navigate('bundle');
              } else {
                setEditingCartItem(item);
              }
            };

            return (
              <div
                key={item.id}
                onClick={handleOpenCartItem}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenCartItem();
                  }
                }}
                className="bg-white rounded-2xl border border-koji-border hover:border-koji-green/40 p-3 sm:p-3.5 flex items-center gap-3 shadow-xs cursor-pointer transition-colors"
              >
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-koji-canvas shrink-0">
                  <ProductVisual
                    name={item.name}
                    image={item.image}
                    cupTint={item.cupTint}
                    className="w-full h-full"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <h3 className="font-display font-bold text-sm sm:text-base text-koji-ink truncate">
                    {item.name}
                  </h3>
                  {showSummary && (
                    <p className="text-[11px] sm:text-xs text-koji-ink/60 line-clamp-2 leading-snug mt-0.5">
                      {summaryText}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <p className="font-display font-bold text-xs sm:text-sm text-koji-ink tabular-nums">
                      {formatRupiah(item.unitPrice * item.quantity)}
                    </p>
                    {!item.isBundle && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingCartItem(item);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-koji-cta hover:underline"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>{hasOptionGroups ? 'Ubah Opsi' : 'Detail'}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div
                  className="flex items-center gap-1.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1.5 bg-koji-canvas border border-koji-border-strong rounded-full px-1.5 py-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateCartQty(item.id, -1);
                      }}
                      aria-label={`Kurangi ${item.name}`}
                      className="w-6 h-6 rounded-full bg-white flex items-center justify-center text-koji-ink"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-4 text-center text-xs font-bold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateCartQty(item.id, 1);
                      }}
                      aria-label={`Tambah ${item.name}`}
                      className="w-6 h-6 rounded-full bg-white flex items-center justify-center text-koji-ink"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromCart(item.id);
                    }}
                    className="p-1 text-koji-ink/40 hover:text-koji-cta"
                    aria-label="Hapus item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-5 space-y-3.5 lg:sticky lg:top-24">
          {/* Gunakan Voucher Row */}
          <button
            type="button"
            onClick={() => setVoucherModalOpen(true)}
            className="w-full bg-[#F7F6F2] hover:bg-[#ECEAE3] rounded-2xl border border-[#14261C]/12 px-4 py-3.5 flex items-center justify-between transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Gift className="w-5 h-5 text-[#14261C] shrink-0" />
              <div className="text-left min-w-0">
                <p className="font-display font-bold text-xs sm:text-sm text-[#14261C]">
                  Gunakan Voucher
                </p>
                {activeVoucher && (
                  <p className="text-[11px] sm:text-xs text-koji-cta truncate">
                    {activeVoucher.title}
                  </p>
                )}
              </div>
            </div>
            <span className="text-xs font-semibold text-koji-ink/80 inline-flex items-center gap-1 shrink-0">
              Pilih Voucher
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          {/* Price Summary */}
          <div className="bg-white rounded-2xl border border-koji-border p-4 sm:p-5 space-y-2.5 shadow-xs">
            <div className="flex justify-between text-xs sm:text-sm">
              <span className="text-koji-ink/70">Subtotal</span>
              <span className="font-semibold tabular-nums">{formatRupiah(cartSubtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-xs sm:text-sm">
                <span className="text-koji-ink/70">Diskon</span>
                <span className="font-semibold text-koji-cta tabular-nums">
                  - {formatRupiah(discount)}
                </span>
              </div>
            )}
            {fulfillmentMethod === 'shipping' && (
              <div className="flex justify-between text-xs sm:text-sm">
                <span className="text-koji-ink/70">Ongkir</span>
                <span className="font-semibold tabular-nums">{formatRupiah(deliveryFee)}</span>
              </div>
            )}
            <div className="pt-2.5 border-t border-koji-muted flex justify-between items-center">
              <span className="font-display font-bold text-sm sm:text-base text-koji-ink">
                Total
              </span>
              <span className="font-display font-extrabold text-lg sm:text-xl text-koji-ink tabular-nums">
                {formatRupiah(total)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('checkout')}
            className="w-full min-h-[50px] py-3.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-koji-cta/25 transition-colors"
          >
            Checkout Sekarang
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Voucher Sheet */}
      {voucherModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-koji-forest-deep/50 backdrop-blur-xs"
            onClick={() => setVoucherModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md bg-white rounded-t-[28px] sm:rounded-[28px] p-5 space-y-3 max-h-[75vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-koji-green">Pilih Voucher</h3>
              <button
                type="button"
                onClick={() => setVoucherModalOpen(false)}
                className="w-8 h-8 rounded-full bg-koji-canvas flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {claimedVouchers.map((v) => {
              const eligible = cartSubtotal >= v.minSpend;
              const active = selectedVoucherId === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={!eligible}
                  onClick={() => {
                    setSelectedVoucherId(active ? null : v.id);
                    setVoucherModalOpen(false);
                  }}
                  className={`w-full p-3.5 rounded-2xl border text-left ${
                    !eligible
                      ? 'bg-koji-muted opacity-55'
                      : active
                      ? 'bg-koji-sage border-koji-green'
                      : 'bg-white border-koji-border'
                  }`}
                >
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-koji-green">{v.title}</span>
                    <span className="text-koji-cta tabular-nums">
                      -{formatRupiah(v.discountAmount)}
                    </span>
                  </div>
                  <p className="text-[11px] text-koji-ink/65 mt-1">{v.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <ProductDetailModal
        open={Boolean(editingCartItem && editingProduct)}
        product={editingProduct}
        optionGroups={optionGroups}
        mode="edit"
        initialQuantity={editingCartItem?.quantity}
        initialNotes={editingCartItem?.notes}
        initialSelectedOptions={editingCartItem?.selectedOptions}
        initialIceLevel={editingCartItem?.iceLevel}
        initialSugarLevel={editingCartItem?.sugarLevel}
        onClose={() => setEditingCartItem(null)}
        onConfirm={(payload) => {
          if (!editingCartItem) return;
          updateCartItem(editingCartItem.id, payload);
          setEditingCartItem(null);
        }}
      />
    </div>
  );
}

export function CheckoutView() {
  const {
    cart,
    cartSubtotal,
    vouchers,
    selectedVoucherId,
    fulfillmentMethod,
    selectedTable,
    takeawayDetails,
    selectedAddress,
    initiateQrisCheckout,
    navigate,
  } = useKoji();

  const activeVoucher = vouchers.find((v) => v.id === selectedVoucherId && v.claimed && !v.used);
  const discount =
    activeVoucher && cartSubtotal >= activeVoucher.minSpend ? activeVoucher.discountAmount : 0;
  const deliveryFee = fulfillmentMethod === 'shipping' ? selectedAddress.fee : 0;
  const total = Math.max(0, cartSubtotal - discount + deliveryFee);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-12 space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('cart')}
          className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="font-display font-bold text-lg sm:text-2xl text-koji-ink">Checkout</h1>
      </div>

      <div className="koji-card p-4 sm:p-5 space-y-1.5">
        <div className="flex justify-between items-center">
          <span className="text-[11px] font-bold uppercase text-koji-cta">
            {fulfillmentMethod === 'dine_in'
              ? 'Dine In'
              : fulfillmentMethod === 'takeaway'
              ? 'Takeaway'
              : 'Shipping'}
          </span>
          <button
            type="button"
            onClick={() => navigate('order_mode')}
            className="text-xs font-semibold text-koji-green"
          >
            Ubah
          </button>
        </div>
        {fulfillmentMethod === 'dine_in' && (
          <p className="font-display font-bold text-sm sm:text-base text-koji-green">
            Meja {selectedTable.number} · {selectedTable.area}
          </p>
        )}
        {fulfillmentMethod === 'takeaway' && (
          <p className="font-display font-bold text-sm sm:text-base text-koji-green">
            {takeawayDetails.pickupMethod} · {takeawayDetails.pickupTime}
          </p>
        )}
        {fulfillmentMethod === 'shipping' && (
          <p className="font-display font-bold text-sm sm:text-base text-koji-green">
            {selectedAddress.street} ({selectedAddress.distanceKm} km)
          </p>
        )}
      </div>

      <div className="koji-card p-4 sm:p-5 space-y-2.5">
        <h2 className="font-display font-bold text-sm sm:text-base text-koji-green">Ringkasan</h2>
        {cart.map((item) => {
          const optSummary = formatSelectedOptionsSummary(item);
          return (
            <div key={item.id} className="flex justify-between gap-3 text-xs sm:text-sm">
              <div className="min-w-0">
                <span className="text-koji-ink font-medium">
                  {item.quantity}× {item.name}
                </span>
                {optSummary && optSummary !== 'Tanpa tambahan' && (
                  <p className="text-[11px] text-koji-ink/60 leading-snug">{optSummary}</p>
                )}
              </div>
              <span className="font-semibold tabular-nums shrink-0">
                {formatRupiah(item.unitPrice * item.quantity)}
              </span>
            </div>
          );
        })}
        <div className="pt-2.5 border-t border-koji-muted flex justify-between items-center">
          <span className="font-display font-bold text-sm sm:text-base">Total Bayar</span>
          <span className="font-display font-extrabold text-base sm:text-lg text-koji-green tabular-nums">
            {formatRupiah(total)}
          </span>
        </div>
      </div>

      <div className="koji-card p-4 sm:p-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-koji-sage text-koji-green flex items-center justify-center">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <p className="font-display font-bold text-xs sm:text-sm text-koji-green">QRIS</p>
            <p className="text-[11px] sm:text-xs text-koji-ink/65">
              Scan QRIS statis toko & kasir akan verifikasi
            </p>
          </div>
        </div>
        <CheckCircle2 className="w-5 h-5 text-koji-green" />
      </div>

      <button
        type="button"
        onClick={initiateQrisCheckout}
        className="w-full min-h-[50px] py-3.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-koji-cta/25 transition-colors"
      >
        Bayar via QRIS
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}

export function QrisPaymentView() {
  const { activeQrisPayment, confirmQrisPaid, navigate, siteConfig } = useKoji();
  const [secondsLeft, setSecondsLeft] = useState(900);

  useEffect(() => {
    if (!activeQrisPayment || activeQrisPayment.status !== 'Pending') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeQrisPayment]);

  if (!activeQrisPayment) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 text-center space-y-3">
        <p className="text-xs sm:text-sm text-koji-ink/70">Tidak ada transaksi QRIS aktif.</p>
        <button
          type="button"
          onClick={() => navigate('track')}
          className="px-5 py-2.5 rounded-full bg-koji-green text-white text-xs font-semibold"
        >
          Lihat Pesanan
        </button>
      </div>
    );
  }

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const qrisImageUrl = siteConfig.storeInfo.qrisStaticImageUrl;
  const gatewayLabel = siteConfig.storeInfo.paymentGatewayName || 'QRIS';

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 pt-4 lg:pt-8 pb-12 space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('order_detail')}
          className="text-xs sm:text-sm font-semibold text-koji-green inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali
        </button>
        <span className="font-mono text-xs sm:text-sm font-bold text-koji-green">
          {activeQrisPayment.orderId}
        </span>
      </div>

      <div className="koji-card relative overflow-hidden p-5 sm:p-7 text-center space-y-4">
        <BotanicalLeavesAccent className="w-32 h-32 absolute -right-6 -top-6 opacity-35 pointer-events-none" />
        <div className="relative z-10">
          <p className="text-[11px] font-bold uppercase text-koji-cta">Pembayaran {gatewayLabel}</p>
          <p className="font-display font-extrabold text-2xl sm:text-3xl text-koji-green tabular-nums mt-0.5">
            {formatRupiah(activeQrisPayment.amount)}
          </p>
        </div>

        {activeQrisPayment.status === 'Pending' && (
          <>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-koji-canvas border border-koji-border-strong text-xs font-semibold tabular-nums">
              <Clock className="w-3.5 h-3.5 text-koji-cta" />
              {mins}:{secs}
            </div>

            {qrisImageUrl ? (
              <div className="p-3 rounded-2xl bg-white border border-koji-border inline-block mx-auto">
                <img
                  src={qrisImageUrl}
                  alt={`QRIS ${siteConfig.storeInfo.name}`}
                  className="w-[184px] h-[184px] object-contain"
                />
              </div>
            ) : (
              <div className="p-5 rounded-2xl bg-koji-canvas border border-dashed border-koji-border-strong mx-auto max-w-xs space-y-2">
                <QrCode className="w-10 h-10 text-koji-ink/35 mx-auto" />
                <p className="text-xs font-semibold text-koji-ink/70">
                  QRIS belum dipasang oleh toko
                </p>
                <p className="text-[11px] text-koji-ink/55">
                  Silakan hubungi kasir untuk menyelesaikan pembayaran, atau minta pihak toko
                  mengunggah QRIS statis dari Back Office.
                </p>
              </div>
            )}

            <p className="text-[11px] text-koji-ink/60 leading-relaxed">
              Scan QR di atas dengan aplikasi bank / e-wallet Anda, lakukan pembayaran sesuai
              nominal, lalu tekan tombol di bawah setelah pembayaran berhasil.
            </p>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={confirmQrisPaid}
                className="w-full py-3 rounded-full bg-koji-green hover:bg-koji-forest-deep text-white text-xs sm:text-sm font-bold"
              >
                Saya Sudah Bayar
              </button>
              <button
                type="button"
                onClick={() => navigate('cart')}
                className="w-full py-2.5 rounded-full bg-koji-canvas border border-koji-border-strong text-[11px] font-semibold"
              >
                Kembali ke Keranjang
              </button>
            </div>
          </>
        )}

        {activeQrisPayment.status === 'AwaitingVerification' && (
          <div className="py-4 space-y-3">
            <Clock className="w-12 h-12 text-koji-cta mx-auto" />
            <h2 className="font-display font-bold text-lg text-koji-green">
              Menunggu Verifikasi Kasir
            </h2>
            <p className="text-xs sm:text-sm text-koji-ink/65 max-w-xs mx-auto">
              Pembayaran Anda sedang diverifikasi oleh tim kami. Setelah dikonfirmasi, pesanan
              langsung diproses.
            </p>
            <button
              type="button"
              onClick={() => navigate('order_detail')}
              className="w-full py-3 rounded-full bg-koji-cta text-white text-xs sm:text-sm font-bold"
            >
              Pantau Pesanan
            </button>
          </div>
        )}

        {activeQrisPayment.status === 'Paid' && (
          <div className="py-4 space-y-3">
            <CheckCircle2 className="w-12 h-12 text-koji-green mx-auto" />
            <h2 className="font-display font-bold text-lg text-koji-green">Pembayaran Lunas</h2>
            <button
              type="button"
              onClick={() => navigate('order_detail')}
              className="w-full py-3 rounded-full bg-koji-cta text-white text-xs sm:text-sm font-bold"
            >
              Pantau Pesanan
            </button>
          </div>
        )}

        {(activeQrisPayment.status === 'Failed' || activeQrisPayment.status === 'Expired') && (
          <div className="py-4 space-y-3">
            <AlertCircle className="w-12 h-12 text-koji-cta mx-auto" />
            <h2 className="font-display font-bold text-lg">
              {activeQrisPayment.status === 'Failed' ? 'Pembayaran Gagal' : 'QRIS Kedaluwarsa'}
            </h2>
            <p className="text-xs sm:text-sm text-koji-ink/65 max-w-xs mx-auto">
              {activeQrisPayment.status === 'Failed'
                ? 'Pembayaran tidak dapat diverifikasi. Silakan hubungi kasir atau buat pesanan baru.'
                : 'Batas waktu pembayaran telah berakhir. Silakan buat pesanan baru.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => navigate('cart')}
                className="py-2.5 rounded-full bg-koji-canvas border border-koji-border-strong text-xs font-semibold"
              >
                Keranjang
              </button>
              <button
                type="button"
                onClick={() => navigate('track')}
                className="py-2.5 rounded-full bg-koji-green text-white text-xs font-semibold"
              >
                Lihat Pesanan
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
