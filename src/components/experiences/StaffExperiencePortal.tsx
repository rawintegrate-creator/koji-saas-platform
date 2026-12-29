import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { KojiHorizontalWordmark } from '../shared/KojiBrand';
import { Badge, Button, Card, LanguageToggle, SegmentedTabs } from '../ui';

interface PosProduct {
  id: string;
  name: string;
  category: string;
  price: number;
}

const POS_CATALOG: PosProduct[] = [
  { id: 'p1', name: 'Matcha Cream Latte', category: 'Signature', price: 35000 },
  { id: 'p2', name: 'Americano Single Origin', category: 'Espresso', price: 28000 },
  { id: 'p3', name: 'Butter Croissant', category: 'Bakery', price: 28000 },
  { id: 'p4', name: 'Basque Cheesecake', category: 'Bakery', price: 42000 },
  { id: 'p5', name: 'Spicy Truffle Pasta', category: 'Kitchen', price: 58000 },
  { id: 'p6', name: 'Mango Yuzu Fizz', category: 'Signature', price: 32000 },
];

export function StaffExperiencePortal({ onSwitchPortal }: { onSwitchPortal: (p: string) => void }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'pos' | 'kds' | 'shift'>('pos');
  const [cart, setCart] = useState<{ product: PosProduct; qty: number }[]>([
    { product: POS_CATALOG[0], qty: 2 },
    { product: POS_CATALOG[2], qty: 1 },
  ]);
  const [kdsTickets, setKdsTickets] = useState([
    { id: '#1254', table: 'Dine-In · Table 07', items: ['Matcha Cream Latte ×2', 'Americano ×1'], elapsed: '05:30', status: 'Preparing' },
    { id: '#1255', table: 'Takeaway · #12', items: ['Butter Croissant ×1', 'Basque Cheesecake ×1'], elapsed: '02:10', status: 'Ready' },
    { id: '#1256', table: 'Dine-In · Table 03', items: ['Spicy Truffle Pasta ×2'], elapsed: '09:45', status: 'Delayed' },
  ]);
  const [checkedIn, setCheckedIn] = useState(false);

  const addToCart = (p: PosProduct) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === p.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { product: p, qty: 1 }];
    });
  };

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.product.id === id ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const total = cart.reduce((sum, i) => sum + i.product.price * i.qty, 0);

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#17181B] flex flex-col">
      {/* Topbar */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 koji-glass border-x-0 border-t-0 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <KojiHorizontalWordmark heightPx={22} />
          <Badge tone="orange">{t('Staff Operations · Darmo', 'Operasional Staf · Darmo')}</Badge>
        </div>

        <SegmentedTabs
          activeId={mode}
          onChange={(id) => setMode(id as 'pos' | 'kds' | 'shift')}
          items={[
            { id: 'pos', label: t('POS Terminal', 'Terminal POS') },
            { id: 'kds', label: t('Kitchen Display (KDS)', 'Layar Dapur (KDS)'), badge: kdsTickets.length },
            { id: 'shift', label: t('My Shift & Attendance', 'Shift & Absensi') },
          ]}
        />

        <div className="flex items-center gap-2">
          <LanguageToggle />
          <Button variant="secondary" size="compact" onClick={() => onSwitchPortal('backoffice')}>
            {t('Back Office', 'Back Office')}
          </Button>
        </div>
      </header>

      <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
        {mode === 'pos' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Solid White Product Grid (Touch-First 44px+ targets) */}
            <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-3.5 content-start">
              {POS_CATALOG.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => addToCart(item)}
                  className="koji-surface p-4 text-left hover:border-[#E85B19] active:scale-[0.985] transition-all cursor-pointer flex flex-col justify-between min-h-[120px]"
                >
                  <Badge tone="neutral" className="self-start">{item.category}</Badge>
                  <div className="mt-3">
                    <div className="text-sm font-semibold text-[#17181B]">{item.name}</div>
                    <div className="text-sm font-bold text-[#CE480F] tabular-nums mt-1">
                      Rp {item.price.toLocaleString('id-ID')}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Solid White Order Cart */}
            <Card className="lg:col-span-4 flex flex-col justify-between gap-4 min-h-[460px]">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-[#E3E5E8]">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <ShoppingCart className="w-4 h-4 text-[#E85B19]" />
                    {t('Current Order · Dine-In 07', 'Pesanan Aktif · Dine-In 07')}
                  </div>
                  <button type="button" onClick={() => setCart([])} className="text-xs text-[#C73535] font-semibold inline-flex items-center gap-1 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" /> {t('Clear', 'Hapus')}
                  </button>
                </div>

                <div className="divide-y divide-[#EDF0F4] mt-2">
                  {cart.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[#858992]">
                      {t('Tap menu items on the left to add.', 'Ketuk item menu di kiri untuk menambah.')}
                    </div>
                  ) : (
                    cart.map(({ product, qty }) => (
                      <div key={product.id} className="py-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#17181B] truncate">{product.name}</div>
                          <div className="text-xs text-[#64676D] tabular-nums">
                            Rp {(product.price * qty).toLocaleString('id-ID')}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateQty(product.id, -1)}
                            className="w-9 h-9 rounded-lg border border-[#E3E5E8] flex items-center justify-center hover:bg-[#F5F6F8] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center text-sm font-bold tabular-nums">{qty}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(product.id, 1)}
                            className="w-9 h-9 rounded-lg border border-[#E3E5E8] flex items-center justify-center hover:bg-[#F5F6F8] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E3E5E8] space-y-3">
                <div className="flex items-center justify-between text-base font-bold tabular-nums">
                  <span>{t('Total', 'Total')}</span>
                  <span>Rp {total.toLocaleString('id-ID')}</span>
                </div>
                <Button size="touch" className="w-full" leftIcon={<CreditCard className="w-4 h-4" />} disabled={cart.length === 0}>
                  {t('Charge & Send to KDS', 'Bayar & Kirim ke KDS')}
                </Button>
              </div>
            </Card>
          </div>
        )}

        {mode === 'kds' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {kdsTickets.map((tk) => (
              <Card key={tk.id} className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EDF0F4]">
                    <div>
                      <div className="text-base font-bold text-[#17181B]">{tk.id}</div>
                      <div className="text-xs text-[#64676D]">{tk.table}</div>
                    </div>
                    <Badge
                      tone={tk.status === 'Ready' ? 'success' : tk.status === 'Delayed' ? 'danger' : 'warning'}
                      dot
                    >
                      {tk.elapsed} · {tk.status}
                    </Badge>
                  </div>
                  <ul className="mt-3 space-y-2 text-sm font-medium text-[#17181B]">
                    {tk.items.map((it) => (
                      <li key={it} className="flex items-center gap-2">
                        <ChefHat className="w-4 h-4 text-[#E85B19] shrink-0" />
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Button
                  size="touch"
                  variant={tk.status === 'Ready' ? 'secondary' : 'primary'}
                  onClick={() =>
                    setKdsTickets((prev) =>
                      prev.map((x) => (x.id === tk.id ? { ...x, status: 'Ready' } : x))
                    )
                  }
                >
                  {tk.status === 'Ready' ? t('Completed', 'Selesai') : t('Mark Order Ready', 'Tandai Siap')}
                </Button>
              </Card>
            ))}
          </div>
        )}

        {mode === 'shift' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold">
                  <Clock className="w-4 h-4 text-[#E85B19]" />
                  {t('Morning Shift · 07:00 – 15:00', 'Shift Pagi · 07:00 – 15:00')}
                </div>
                <Badge tone={checkedIn ? 'success' : 'neutral'} dot>
                  {checkedIn ? t('Checked In', 'Sudah Masuk') : t('Not Checked In', 'Belum Masuk')}
                </Badge>
              </div>
              <p className="text-xs text-[#64676D]">
                {t('Geofence verified: KOJI SPACE Darmo (12m radius).', 'Geofence terverifikasi: KOJI SPACE Darmo (radius 12m).')}
              </p>
              <Button size="touch" onClick={() => setCheckedIn((v) => !v)} leftIcon={<CheckCircle2 className="w-4 h-4" />}>
                {checkedIn ? t('Check Out Shift', 'Absen Keluar') : t('GPS Check-In Now', 'Absen Masuk GPS')}
              </Button>
            </Card>

            <Card className="space-y-4">
              <div className="flex items-center gap-2 font-semibold">
                <Camera className="w-4 h-4 text-[#E85B19]" />
                {t('Outlet Opening Checklist & Photo Report', 'Checklist Buka Outlet & Laporan Foto')}
              </div>
              <div className="space-y-2 text-xs">
                {[
                  t('Espresso machine calibration & pressure check', 'Kalibrasi mesin espresso & cek tekanan'),
                  t('Bar & pastry display cleanliness photo', 'Foto kebersihan bar & display pastry'),
                  t('Cash drawer opening count verified', 'Hitung kas awal laci terverifikasi'),
                ].map((task) => (
                  <label key={task} className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#F5F6F8] cursor-pointer">
                    <input type="checkbox" className="accent-[#E85B19] w-4 h-4" />
                    <span>{task}</span>
                  </label>
                ))}
              </div>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
