import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Loader2, Minus, Monitor, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { KojiSaasWordmark } from '../components/shared/KojiBrand';
import { BorderBeam } from '../components/ui/adopted/MagicUiPrimitives';
import { fetchCustomerDisplay, type CustomerDisplayState } from '../services/ecosystemService';

interface KioskProduct {
  id: string;
  name: string;
  category: string;
  priceIdr: number;
  stock?: number | null;
}

const STARTER_KIOSK_CATALOG: KioskProduct[] = [
  { id: 'k1', name: 'Single Origin Pour Over', category: 'Coffee', priceIdr: 36000 },
  { id: 'k2', name: 'Oat Milk Flat White', category: 'Coffee', priceIdr: 38000 },
  { id: 'k3', name: 'Ceremonial Matcha Cream', category: 'Specialty', priceIdr: 42000 },
  { id: 'k4', name: 'Almond Butter Croissant', category: 'Bakery', priceIdr: 32000 },
  { id: 'k5', name: 'Smoked Salmon Brioche', category: 'Kitchen', priceIdr: 58000 },
];

export default function KioskDisplayPortal({ mode }: { mode: 'kiosk' | 'display' }) {
  const tenantId = useMemo(() => {
    if (typeof window === 'undefined') return 'tenant-koji-space';
    return new URLSearchParams(window.location.search).get('tenantId')?.trim() || 'tenant-koji-space';
  }, []);

  const [catalog, setCatalog] = useState<KioskProduct[]>(STARTER_KIOSK_CATALOG);
  const [catalogSource, setCatalogSource] = useState<'live' | 'starter'>('starter');
  const [cart, setCart] = useState<{ id: string; name: string; qty: number; priceIdr: number }[]>([]);
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<{ orderNumber: string; paymentRef: string; total: number } | null>(null);
  const [displayState, setDisplayState] = useState<CustomerDisplayState | null>(null);
  const [displayError, setDisplayError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);

  // Load live published tenant menu from /api/site-config when in kiosk mode
  useEffect(() => {
    if (mode !== 'kiosk') return;
    fetch('/api/site-config')
      .then((r) => r.json())
      .then((data: { config?: { catalog?: { products?: Array<Record<string, unknown>> } } }) => {
        const products = data?.config?.catalog?.products;
        if (Array.isArray(products) && products.length > 0) {
          const liveItems: KioskProduct[] = products
            .filter((p) => p && p.available !== false && Number(p.price || 0) > 0)
            .map((p, idx) => ({
              id: String(p.id || `live-${idx}`),
              name: String(p.name || 'Menu Item'),
              category: String(p.category || 'Menu'),
              priceIdr: Math.round(Number(p.price || 0)),
              stock: typeof p.stock === 'number' ? p.stock : null,
            }));
          if (liveItems.length > 0) {
            setCatalog(liveItems);
            setCatalogSource('live');
          }
        }
      })
      .catch(() => {
        // Keep starter catalog fallback cleanly
      });
  }, [mode]);

  useEffect(() => {
    if (mode !== 'display') return;
    fetchCustomerDisplay(tenantId)
      .then((res) => {
        setDisplayState(res.display);
        setDisplayError(null);
      })
      .catch((err) => setDisplayError(err instanceof Error ? err.message : 'Unable to connect to customer display'));

    const es = new EventSource(`/api/live/events?channel=display&tenantId=${encodeURIComponent(tenantId)}`);
    es.addEventListener('connected', () => setSseConnected(true));
    es.addEventListener('customer_display_updated', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data);
        if (parsed?.display && (!parsed.tenantId || parsed.tenantId === tenantId)) {
          setDisplayState(parsed.display);
          setDisplayError(null);
        }
      } catch {
        // ignore parse errors
      }
    });
    es.onerror = () => setSseConnected(false);
    return () => es.close();
  }, [mode, tenantId]);

  if (mode === 'display') {
    return (
      <div className="min-h-screen bg-[#101214] text-[#FAFAF7] p-6 sm:p-10 flex flex-col justify-between font-sans">
        <header className="flex items-center justify-between gap-3 flex-wrap">
          <KojiSaasWordmark dark heightPx={24} />
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold">
            <span className={`w-2 h-2 rounded-full ${sseConnected ? 'bg-[#16834A]' : 'bg-[#A96500]'}`} />
            <Monitor className="w-3.5 h-3.5 text-[#F2763A]" /> Dual-Screen Customer Display · {displayState?.terminalId || 'POS-01'}
          </span>
        </header>

        <main className="max-w-3xl w-full mx-auto my-8 relative rounded-3xl bg-[#181B1D] border border-white/10 p-8 space-y-6">
          <BorderBeam active={displayState?.status === 'awaiting_payment'} />
          {displayError && (
            <div className="p-3.5 rounded-2xl bg-red-500/15 border border-red-400/30 text-xs text-red-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {displayError}
            </div>
          )}
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#F2763A] font-bold">Order Summary</p>
              <h1 className="text-3xl font-extrabold mt-1">
                {displayState?.status === 'awaiting_payment'
                  ? 'Ready for Payment'
                  : displayState?.status === 'paid'
                    ? 'Payment Confirmed'
                    : 'Welcome — Order Items Appear Live'}
              </h1>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#E85B19]/20 text-[#F2763A] text-xs font-bold uppercase">
              {displayState?.status || 'idle'}
            </span>
          </div>

          <div className="space-y-3">
            {(displayState?.items || []).map((item, idx) => (
              <div key={`${item.name}-${idx}`} className="flex items-center justify-between text-lg border-b border-white/5 pb-2.5">
                <span>{item.qty}x {item.name}</span>
                <span className="tabular-nums font-bold">Rp {(item.qty * item.priceIdr).toLocaleString('id-ID')}</span>
              </div>
            ))}
            {(!displayState || displayState.items.length === 0) && (
              <p className="text-sm text-white/60 py-10 text-center">
                Waiting for live POS terminal updates via tenant-scoped SSE stream (/api/live/events)...
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-white/15 flex items-center justify-between">
            <span className="text-sm uppercase tracking-wider text-white/70">Total Due</span>
            <span className="text-4xl font-extrabold tabular-nums text-[#F2763A]">
              Rp {(displayState?.totalIdr || 0).toLocaleString('id-ID')}
            </span>
          </div>
        </main>

        <footer className="text-center text-xs text-white/50">
          Read-only privacy-safe Customer Display · Tenant: {tenantId} · Powered by KOJI
        </footer>
      </div>
    );
  }

  // Self-Ordering Kiosk (Touch-first 48px+ targets, persisted to POST /api/ops/orders)
  const total = cart.reduce((s, i) => s + i.qty * i.priceIdr, 0);
  const addItem = (item: KioskProduct) => {
    setSubmittedOrder(null);
    setSubmitError(null);
    setCart((prev) => {
      const existing = prev.find((x) => x.id === item.id);
      if (existing) return prev.map((x) => (x.id === item.id ? { ...x, qty: x.qty + 1 } : x));
      return [...prev, { id: item.id, name: item.name, qty: 1, priceIdr: item.priceIdr }];
    });
  };
  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((x) => (x.id === id ? { ...x, qty: x.qty + delta } : x))
        .filter((x) => x.qty > 0)
    );
  };

  const handlePlaceKioskOrder = async () => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const kioskId = `KSK-${Date.now().toString(36).toUpperCase().slice(-6)}`;
      const res = await fetch('/api/ops/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          id: kioskId,
          orderNumber: kioskId,
          customerName: 'Kiosk Guest',
          orderType: 'Dine In',
          orderChannel: 'Self-Ordering Kiosk',
          tableOrAddress: 'Kiosk Counter',
          notes: orderNotes.trim(),
          paymentMethod: 'QRIS / Cashier',
          items: cart.map((c) => ({
            productId: c.id,
            name: c.name,
            price: c.priceIdr,
            qty: c.qty,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || `Failed to create kiosk order (${res.status})`);
      }
      const order = (data as { order: { orderNumber: string; paymentRef: string; total: number } }).order;
      setSubmittedOrder({
        orderNumber: order.orderNumber,
        paymentRef: order.paymentRef,
        total: order.total,
      });
      setCart([]);
      setOrderNotes('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit kiosk order. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#181B1D] p-4 sm:p-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex items-center justify-between flex-wrap gap-3 bg-white border border-[#DFE3DB] rounded-2xl px-5 py-4">
          <KojiSaasWordmark dark={false} heightPx={22} />
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-[#FFF1E8] text-[#CE480F] text-xs font-bold">
              Touch-First Self-Ordering Kiosk
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#F0F1F3] text-[#52585D] text-[11px] font-semibold">
              {catalogSource === 'live' ? 'Live Tenant Menu' : 'Starter Menu Catalog'}
            </span>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {catalog.map((item) => (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => addItem(item)}
                className="min-h-[116px] p-5 rounded-2xl bg-white border border-[#DFE3DB] hover:border-[#E85B19] text-left flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <span className="text-[11px] font-bold uppercase text-[#E85B19]">{item.category}</span>
                  <p className="text-lg font-extrabold text-[#181B1D] mt-0.5">{item.name}</p>
                </div>
                <div className="flex items-center justify-between mt-3">
                  <span className="text-sm font-bold tabular-nums">Rp {item.priceIdr.toLocaleString('id-ID')}</span>
                  <span className="w-10 h-10 rounded-xl bg-[#E85B19] text-white flex items-center justify-center"><Plus className="w-4 h-4" /></span>
                </div>
              </motion.button>
            ))}
          </div>

          <aside className="lg:col-span-4 bg-white border border-[#DFE3DB] rounded-3xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <h2 className="text-base font-extrabold flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#E85B19]" /> Your Order ({cart.reduce((s, i) => s + i.qty, 0)})
              </h2>
              {submitError && (
                <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" /> {submitError}
                </div>
              )}
              {submittedOrder ? (
                <div className="p-4 rounded-2xl bg-[#ECFDF3] border border-[#16834A]/30 text-xs text-[#16834A] space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Order Persisted: {submittedOrder.orderNumber}</p>
                  <p className="font-mono text-[11px] text-[#181B1D]">Ref: {submittedOrder.paymentRef}</p>
                  <p className="tabular-nums font-semibold">Total: Rp {submittedOrder.total.toLocaleString('id-ID')}</p>
                  <p className="text-[#16834A]/90">Sent live to POS &amp; KDS queue. Proceed to cashier counter for payment confirmation.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {cart.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl bg-[#F7F6F2] flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold truncate">{c.name}</p>
                        <p className="tabular-nums text-[#64676D]">Rp {(c.qty * c.priceIdr).toLocaleString('id-ID')}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button type="button" onClick={() => updateQty(c.id, -1)} aria-label="Decrease quantity" className="w-8 h-8 rounded-lg bg-white border border-[#DFE3DB] flex items-center justify-center cursor-pointer">
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center font-bold tabular-nums">{c.qty}</span>
                        <button type="button" onClick={() => updateQty(c.id, 1)} aria-label="Increase quantity" className="w-8 h-8 rounded-lg bg-white border border-[#DFE3DB] flex items-center justify-center cursor-pointer">
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setCart((p) => p.filter((x) => x.id !== c.id))} aria-label="Remove item" className="w-8 h-8 rounded-lg text-red-600 flex items-center justify-center cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {cart.length === 0 && <p className="text-xs text-[#64676D] py-8 text-center">Tap items on the left to build your order.</p>}
                </div>
              )}

              {cart.length > 0 && (
                <input
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Optional note (e.g., less ice, oat milk)..."
                  className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-xs"
                />
              )}
            </div>

            <div className="pt-4 border-t border-[#EDF0F4] space-y-3">
              <div className="flex justify-between text-base font-extrabold tabular-nums">
                <span>Total</span>
                <span>Rp {total.toLocaleString('id-ID')}</span>
              </div>
              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={handlePlaceKioskOrder}
                className="w-full h-12 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white font-bold text-sm disabled:opacity-40 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'Submitting Order...' : 'Place Kiosk Order'}
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
