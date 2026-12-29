import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Monitor, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { KojiSaasWordmark } from '../components/shared/KojiBrand';
import { BorderBeam } from '../components/ui/adopted/MagicUiPrimitives';
import { fetchCustomerDisplay, type CustomerDisplayState } from '../services/ecosystemService';

const KIOSK_CATALOG = [
  { id: 'k1', name: 'Single Origin Pour Over', category: 'Coffee', priceIdr: 36000 },
  { id: 'k2', name: 'Oat Milk Flat White', category: 'Coffee', priceIdr: 38000 },
  { id: 'k3', name: 'Ceremonial Matcha Cream', category: 'Specialty', priceIdr: 42000 },
  { id: 'k4', name: 'Almond Butter Croissant', category: 'Bakery', priceIdr: 32000 },
  { id: 'k5', name: 'Smoked Salmon Brioche', category: 'Kitchen', priceIdr: 58000 },
];

export default function KioskDisplayPortal({ mode }: { mode: 'kiosk' | 'display' }) {
  const [cart, setCart] = useState<{ id: string; name: string; qty: number; priceIdr: number }[]>([]);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [displayState, setDisplayState] = useState<CustomerDisplayState | null>(null);

  useEffect(() => {
    if (mode !== 'display') return;
    fetchCustomerDisplay().then((res) => setDisplayState(res.display)).catch(() => {});
    const es = new EventSource('/api/live/stream');
    es.addEventListener('customer_display_updated', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data);
        if (parsed?.display) setDisplayState(parsed.display);
      } catch {
        // ignore parse errors
      }
    });
    return () => es.close();
  }, [mode]);

  if (mode === 'display') {
    return (
      <div className="min-h-screen bg-[#101214] text-[#FAFAF7] p-6 sm:p-10 flex flex-col justify-between font-sans">
        <header className="flex items-center justify-between">
          <KojiSaasWordmark dark heightPx={24} />
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold">
            <Monitor className="w-3.5 h-3.5 text-[#F2763A]" /> Dual-Screen Customer Display · {displayState?.terminalId || 'POS-01'}
          </span>
        </header>

        <main className="max-w-3xl w-full mx-auto my-8 relative rounded-3xl bg-[#181B1D] border border-white/10 p-8 space-y-6">
          <BorderBeam active={displayState?.status === 'awaiting_payment'} />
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
                Waiting for live POS terminal updates via tenant-scoped SSE stream...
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
          Read-only privacy-safe Customer Display · Powered by KOJI
        </footer>
      </div>
    );
  }

  // Self-Ordering Kiosk (Touch-first 48px+ targets)
  const total = cart.reduce((s, i) => s + i.qty * i.priceIdr, 0);
  const addItem = (item: (typeof KIOSK_CATALOG)[number]) => {
    setSubmittedCode(null);
    setCart((prev) => {
      const existing = prev.find((x) => x.id === item.id);
      if (existing) return prev.map((x) => (x.id === item.id ? { ...x, qty: x.qty + 1 } : x));
      return [...prev, { id: item.id, name: item.name, qty: 1, priceIdr: item.priceIdr }];
    });
  };

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#181B1D] p-4 sm:p-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex items-center justify-between bg-white border border-[#DFE3DB] rounded-2xl px-5 py-4">
          <KojiSaasWordmark dark={false} heightPx={22} />
          <span className="px-3 py-1 rounded-full bg-[#FFF1E8] text-[#CE480F] text-xs font-bold">
            Touch-First Self-Ordering Kiosk
          </span>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {KIOSK_CATALOG.map((item) => (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => addItem(item)}
                className="min-h-[110px] p-5 rounded-2xl bg-white border border-[#DFE3DB] hover:border-[#E85B19] text-left flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <span className="text-[11px] font-bold uppercase text-[#E85B19]">{item.category}</span>
                  <p className="text-lg font-extrabold text-[#181B1D] mt-0.5">{item.name}</p>
                </div>
                <div className="flex items-center justify-between mt-3">
                  <span className="text-sm font-bold tabular-nums">Rp {item.priceIdr.toLocaleString('id-ID')}</span>
                  <span className="w-9 h-9 rounded-xl bg-[#E85B19] text-white flex items-center justify-center"><Plus className="w-4 h-4" /></span>
                </div>
              </motion.button>
            ))}
          </div>

          <aside className="lg:col-span-4 bg-white border border-[#DFE3DB] rounded-3xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <h2 className="text-base font-extrabold flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#E85B19]" /> Your Order ({cart.reduce((s, i) => s + i.qty, 0)})
              </h2>
              {submittedCode ? (
                <div className="p-4 rounded-2xl bg-[#ECFDF3] border border-[#16834A]/30 text-xs text-[#16834A] space-y-1">
                  <p className="font-bold flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Ticket Queued: {submittedCode}</p>
                  <p>Proceed to cashier counter for payment verification (illustrative kiosk preview when payment gateway credentials are unconfigured).</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {cart.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl bg-[#F7F6F2] flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold">{c.qty}x {c.name}</p>
                        <p className="tabular-nums text-[#64676D]">Rp {(c.qty * c.priceIdr).toLocaleString('id-ID')}</p>
                      </div>
                      <button type="button" onClick={() => setCart((p) => p.filter((x) => x.id !== c.id))} aria-label="Remove item" className="p-2 text-red-600 cursor-pointer">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  {cart.length === 0 && <p className="text-xs text-[#64676D] py-8 text-center">Tap items on the left to build your order.</p>}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#EDF0F4] space-y-3">
              <div className="flex justify-between text-base font-extrabold tabular-nums">
                <span>Total</span>
                <span>Rp {total.toLocaleString('id-ID')}</span>
              </div>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => {
                  setSubmittedCode(`KSK-${Math.floor(1000 + Math.random() * 9000)}`);
                  setCart([]);
                }}
                className="w-full h-12 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white font-bold text-sm disabled:opacity-40 cursor-pointer"
              >
                Place Kiosk Ticket
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
