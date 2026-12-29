import React, { useState } from 'react';
import { ArrowLeft, Award, MapPin, Plus, ShoppingBag } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { Badge, Button, Card, LanguageToggle } from '../ui';

const STORE_MENU = [
  { id: 'm1', name: 'Matcha Cream Latte', desc: 'Ceremonial Uji matcha with silky oat milk foam', price: 35000, tag: 'Best Seller' },
  { id: 'm2', name: 'Gayo Single Origin', desc: 'Washed Aceh Gayo espresso over crystal ice', price: 28000, tag: 'Signature' },
  { id: 'm3', name: 'Butter Croissant', desc: '27-layer French cultured butter lamination', price: 28000, tag: 'Freshly Baked' },
  { id: 'm4', name: 'Mango Yuzu Fizz', desc: 'Bright yuzu citrus & Alphonso mango sparkle', price: 32000, tag: 'Seasonal' },
];

export function PublicStorefrontPortal({ onBackToSaas }: { onBackToSaas: () => void }) {
  const { t } = useI18n();
  const [cartCount, setCartCount] = useState(1);

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#17181B]">
      {/* Tenant-Branded Header (KOJI SPACE identity preserved) */}
      <header className="sticky top-3 z-30 max-w-6xl mx-auto px-4">
        <div className="koji-glass rounded-2xl px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#181B1D] text-white font-bold text-xs flex items-center justify-center">
              KS
            </div>
            <div>
              <div className="text-sm font-bold text-[#17181B]">KOJI SPACE</div>
              <div className="text-[10px] text-[#64676D] flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#E85B19]" /> Griya Shanta · Malang
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LanguageToggle />
            <Button variant="secondary" size="compact" leftIcon={<ShoppingBag className="w-3.5 h-3.5" />}>
              {t('Cart', 'Keranjang')} ({cartCount})
            </Button>
            <Button variant="tertiary" size="compact" leftIcon={<ArrowLeft className="w-3.5 h-3.5" />} onClick={onBackToSaas}>
              KOJI SaaS
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-10 space-y-10">
        {/* Tenant Hero + Customer Loyalty Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-8 p-7 sm:p-9 flex flex-col justify-between bg-white">
            <div>
              <Badge tone="orange">{t('Dine-In · Takeaway · Delivery', 'Dine-In · Takeaway · Delivery')}</Badge>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] mt-4">
                {t('Good Food. Good Mood. Crafted at KOJI SPACE.', 'Kopi Spesialti & Kuliner Hangat di KOJI SPACE.')}
              </h1>
              <p className="text-sm text-[#64676D] mt-3 max-w-xl">
                {t(
                  'Order directly from your table or schedule pickup. Your membership points and order tracking update live.',
                  'Pesan langsung dari meja Anda atau jadwalkan ambil sendiri. Poin member & status pesanan terpantau langsung.'
                )}
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button size="touch" onClick={() => setCartCount((c) => c + 1)}>
                {t('Order Signature Menu', 'Pesan Menu Favorit')}
              </Button>
            </div>
          </Card>

          <div className="lg:col-span-4 rounded-2xl bg-[#181B1D] text-white p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F99560] flex items-center gap-1.5">
                <Award className="w-4 h-4" /> {t('MEMBER WALLET', 'DOMPET MEMBER')}
              </span>
              <span className="font-mono text-xs text-[#858D90]">#1254</span>
            </div>
            <div className="my-5">
              <div className="text-3xl font-bold tabular-nums">120 pts</div>
              <div className="text-xs text-[#B8BFBC] mt-1">{t('Order #1254 · Preparing at Bar', 'Pesanan #1254 · Sedang Disiapkan')}</div>
              <div className="h-1.5 rounded-full bg-[#343A3D] mt-3 overflow-hidden">
                <div className="h-full w-2/3 bg-[#E85B19] rounded-full" />
              </div>
            </div>
            <div className="text-[11px] text-[#858D90] flex justify-between pt-3 border-t border-[#343A3D]">
              <span>KOJI SPACE Loyalty</span>
              <span>Powered by KOJI</span>
            </div>
          </div>
        </div>

        {/* Menu Showcase */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STORE_MENU.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between gap-4">
              <div>
                <Badge tone="neutral">{item.tag}</Badge>
                <h3 className="text-base font-bold text-[#17181B] mt-3">{item.name}</h3>
                <p className="text-xs text-[#64676D] mt-1 leading-relaxed">{item.desc}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[#EDF0F4]">
                <span className="text-sm font-bold text-[#CE480F] tabular-nums">
                  Rp {item.price.toLocaleString('id-ID')}
                </span>
                <Button size="compact" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setCartCount((c) => c + 1)}>
                  {t('Add', 'Tambah')}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
