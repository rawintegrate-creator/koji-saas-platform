import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  CalendarDays,
  Camera,
  ClipboardCheck,
  Coffee,
  CreditCard,
  EyeOff,
  FileWarning,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  MapPin,
  Maximize2,
  Minimize2,
  MonitorCheck,
  QrCode,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  TrendingUp,
  Truck,
  UserCog,
  Wallet,
  Warehouse,
  X,
} from 'lucide-react';
import type { KojiMember, KojiOrder, KojiProduct } from '../../data/kojiOpsData';
import { formatIDR } from '../../data/kojiOpsData';

export interface CommandPaletteAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  isOwner?: boolean;
  isManagerOrOwner: boolean;
  canAccessCms: boolean;
  isStoreOpen: boolean;
  focusMode: boolean;
  orders: KojiOrder[];
  products: KojiProduct[];
  members: KojiMember[];
  onNavigate: (target: string) => void;
  onOpenOrder: (order: KojiOrder) => void;
  onToggleStoreOpen: () => void;
  onToggleFocusMode: () => void;
  onOpenNerve: () => void;
  onBackToStorefront: () => void;
}

export function CommandPalette({
  open,
  onClose,
  isOwner = false,
  isManagerOrOwner,
  canAccessCms,
  isStoreOpen,
  focusMode,
  orders,
  products,
  members,
  onNavigate,
  onOpenOrder,
  onToggleStoreOpen,
  onToggleFocusMode,
  onOpenNerve,
  onBackToStorefront,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const baseActions = useMemo<CommandPaletteAction[]>(() => {
    const items: CommandPaletteAction[] = [
      {
        id: 'nav-pos',
        group: 'Operasional',
        label: 'Kasir / POS',
        hint: 'Input pesanan & tarik order web',
        icon: <MonitorCheck className="w-4 h-4" />,
        onSelect: () => onNavigate('pos'),
      },
      {
        id: 'nav-orders',
        group: 'Operasional',
        label: 'Dapur & Bar (KDS)',
        hint: 'Papan antrean racik',
        icon: <ShoppingBag className="w-4 h-4" />,
        onSelect: () => onNavigate('orders'),
      },
      {
        id: 'nav-floor',
        group: 'Operasional',
        label: 'Denah Meja',
        hint: 'Denah meja & status aktif',
        icon: <MapPin className="w-4 h-4" />,
        onSelect: () => onNavigate('floor'),
      },
      {
        id: 'nav-service',
        group: 'Operasional',
        label: 'Denah Meja · Permintaan Meja',
        hint: 'Service desk aktif',
        icon: <MapPin className="w-4 h-4" />,
        onSelect: () => onNavigate('service'),
      },
      {
        id: 'nav-attendance',
        group: 'Tim & HR',
        label: 'Roster & Absensi',
        hint: 'Absensi foto GPS & clock-in/out',
        icon: <Camera className="w-4 h-4" />,
        onSelect: () => onNavigate('attendance'),
      },
      {
        id: 'nav-shifts',
        group: 'Tim & HR',
        label: 'Roster & Absensi · Jadwal Shift',
        hint: 'Roster mingguan & tukar shift',
        icon: <CalendarDays className="w-4 h-4" />,
        onSelect: () => onNavigate('shifts'),
      },
      {
        id: 'nav-checklists',
        group: 'Tim & HR',
        label: 'Checklist & Disiplin',
        hint: 'Checklist jobdesk harian & laporan kendala',
        icon: <ClipboardCheck className="w-4 h-4" />,
        onSelect: () => onNavigate('checklists'),
      },
      {
        id: 'nav-stock-check',
        group: 'Inventori & Kas',
        label: 'Stok & Gudang · Timbang Harian',
        hint: 'Penimbangan opening/closing & foto bukti',
        icon: <Scale className="w-4 h-4" />,
        onSelect: () => onNavigate('stock_check'),
      },
      {
        id: 'nav-knowledge',
        group: 'Operasional',
        label: 'Knowledge Base',
        hint: 'Panduan SOP & FAQ operasional',
        icon: <BookOpen className="w-4 h-4" />,
        onSelect: () => onNavigate('knowledge'),
      },
    ];

    if (isManagerOrOwner) {
      items.push(
        {
          id: 'nav-overview',
          group: 'Ringkasan',
          label: 'Dashboard',
          hint: 'KPI hari ini & keputusan cepat',
          icon: <LayoutDashboard className="w-4 h-4" />,
          onSelect: () => onNavigate('overview'),
        },
        {
          id: 'nav-reports',
          group: 'Ringkasan',
          label: 'Reports',
          hint: 'Laporan penjualan, COGS & cashflow',
          icon: <BarChart3 className="w-4 h-4" />,
          onSelect: () => onNavigate('reports'),
        },
        {
          id: 'nav-products',
          group: 'Operasional',
          label: 'Menu & Harga',
          hint: 'Kelola produk, varian & ketersediaan',
          icon: <Coffee className="w-4 h-4" />,
          onSelect: () => onNavigate('products'),
        },
        {
          id: 'nav-discipline',
          group: 'Tim & HR',
          label: 'Checklist & Disiplin · Skor Disiplin',
          hint: 'Evaluasi keterlambatan & kepatuhan',
          icon: <Award className="w-4 h-4" />,
          onSelect: () => onNavigate('discipline'),
        },
        {
          id: 'nav-warning-letters',
          group: 'Tim & HR',
          label: 'Surat Peringatan (SP1 / SP2 / SP3)',
          hint: 'CRUD SP, template isi, kirim WA & cetak PDF',
          icon: <FileWarning className="w-4 h-4" />,
          onSelect: () => onNavigate('warning_letters'),
        },
        {
          id: 'nav-payroll',
          group: 'Tim & HR',
          label: 'Payroll',
          hint: 'Slip gaji, lembur & tunjangan',
          icon: <Wallet className="w-4 h-4" />,
          onSelect: () => onNavigate('payroll'),
        },
        {
          id: 'nav-warehouse',
          group: 'Inventori & Kas',
          label: 'Stok & Gudang · Stok & Resep',
          hint: 'Bahan baku & BOM',
          icon: <Boxes className="w-4 h-4" />,
          onSelect: () => onNavigate('warehouse'),
        },
        {
          id: 'nav-stock-audit',
          group: 'Inventori & Kas',
          label: 'Stok & Gudang · Audit Manajemen',
          hint: 'Blind audit & rekonsiliasi selisih',
          icon: <EyeOff className="w-4 h-4" />,
          onSelect: () => onNavigate('stock_audit'),
        },
        {
          id: 'nav-central-warehouse',
          group: 'Inventori & Kas',
          label: 'Stok & Gudang · Gudang Pusat',
          hint: 'Distribusi & transfer antar lokasi',
          icon: <Warehouse className="w-4 h-4" />,
          onSelect: () => onNavigate('central_warehouse'),
        },
        {
          id: 'nav-procurement',
          group: 'Inventori & Kas',
          label: 'Supplier & PO · Purchase Order',
          hint: 'Approval PO & penerimaan barang',
          icon: <ShoppingCart className="w-4 h-4" />,
          onSelect: () => onNavigate('procurement'),
        },
        {
          id: 'nav-suppliers',
          group: 'Inventori & Kas',
          label: 'Supplier & PO · Supplier',
          hint: 'Database pemasok & harga',
          icon: <Truck className="w-4 h-4" />,
          onSelect: () => onNavigate('suppliers'),
        },
        {
          id: 'nav-cashbook',
          group: 'Inventori & Kas',
          label: 'Cashbook',
          hint: 'Arus kas masuk/keluar & saldo',
          icon: <Landmark className="w-4 h-4" />,
          onSelect: () => onNavigate('cashbook'),
        },
        {
          id: 'nav-members',
          group: 'Pelanggan (CRM)',
          label: 'Koji People · Member',
          hint: 'Database & poin member',
          icon: <Award className="w-4 h-4" />,
          onSelect: () => onNavigate('members'),
        },
        {
          id: 'nav-growth',
          group: 'Pelanggan (CRM)',
          label: 'Koji People · Loyalty & Campaign',
          hint: 'Habit pass, promo & CRM',
          icon: <TrendingUp className="w-4 h-4" />,
          onSelect: () => onNavigate('growth'),
        },
        {
          id: 'nav-channels',
          group: 'Pelanggan (CRM)',
          label: 'Koji People · QR Meja & Cetak',
          hint: 'Kelola meja & QR code',
          icon: <QrCode className="w-4 h-4" />,
          onSelect: () => onNavigate('channels'),
        }
      );
    }

    if (isOwner) {
      items.push(
        {
          id: 'nav-settings',
          group: 'Pengaturan (Owner)',
          label: 'Pengaturan · Umum & Toko',
          hint: 'Identitas outlet, Wi-Fi tamu & GPS absensi',
          icon: <Settings className="w-4 h-4" />,
          onSelect: () => onNavigate('settings'),
        },
        {
          id: 'nav-users',
          group: 'Pengaturan (Owner)',
          label: 'Pengaturan · User & Role Management',
          hint: 'Akun login, RBAC, approval & reset password',
          icon: <UserCog className="w-4 h-4" />,
          onSelect: () => onNavigate('staff'),
        },
        {
          id: 'nav-payment',
          group: 'Pengaturan (Owner)',
          label: 'Pengaturan · Pembayaran & Delivery',
          hint: 'QRIS Statis, Midtrans & link delivery',
          icon: <CreditCard className="w-4 h-4" />,
          onSelect: () => onNavigate('payment'),
        },
        {
          id: 'nav-automation',
          group: 'Pengaturan (Owner)',
          label: 'Pengaturan · Notifikasi & Automation',
          hint: 'WhatsApp/Telegram alert & audit log',
          icon: <Bell className="w-4 h-4" />,
          onSelect: () => onNavigate('automation'),
        },
        {
          id: 'nav-backup',
          group: 'Pengaturan (Owner)',
          label: 'Pengaturan · Backup & Restore',
          hint: 'Export snapshot JSON SHA-256 & pemulihan',
          icon: <ShieldCheck className="w-4 h-4" />,
          onSelect: () => onNavigate('backup'),
        }
      );
      if (canAccessCms) {
        items.push({
          id: 'nav-cms',
          group: 'Pengaturan (Owner)',
          label: 'Pengaturan · CMS & Aset',
          hint: 'Edit tampilan storefront & asset library',
          icon: <LayoutGrid className="w-4 h-4" />,
          onSelect: () => onNavigate('cms'),
        });
      }
    }

    items.push(
      {
        id: 'act-nerve',
        group: 'Aksi Cepat',
        label: 'Buka Notifikasi Operasional',
        hint: 'Ringkasan kejadian live',
        icon: <Search className="w-4 h-4" />,
        onSelect: onOpenNerve,
      },
      {
        id: 'act-focus',
        group: 'Aksi Cepat',
        label: focusMode ? 'Keluar Mode Fokus' : 'Aktifkan Mode Fokus',
        hint: focusMode ? 'Tampilkan kembali sidebar & header' : 'Maksimalkan area layar tablet',
        icon: focusMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />,
        onSelect: onToggleFocusMode,
      },
      {
        id: 'act-storefront',
        group: 'Aksi Cepat',
        label: 'Lihat Storefront',
        hint: 'Kembali ke tampilan pelanggan',
        icon: <Store className="w-4 h-4" />,
        onSelect: onBackToStorefront,
      }
    );

    if (isManagerOrOwner) {
      items.push({
        id: 'act-toggle-open',
        group: 'Aksi Cepat',
        label: isStoreOpen ? 'Tutup Toko Sementara' : 'Buka Toko Sekarang',
        hint: isStoreOpen ? 'Status saat ini: BUKA' : 'Status saat ini: TUTUP',
        icon: <Store className="w-4 h-4" />,
        onSelect: onToggleStoreOpen,
      });
    }

    return items;
  }, [
    canAccessCms,
    focusMode,
    isManagerOrOwner,
    isOwner,
    isStoreOpen,
    onBackToStorefront,
    onNavigate,
    onOpenNerve,
    onToggleFocusMode,
    onToggleStoreOpen,
  ]);

  const results = useMemo<CommandPaletteAction[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return baseActions.slice(0, 12);

    const matchedActions = baseActions.filter(
      (a) => a.label.toLowerCase().includes(q) || (a.hint || '').toLowerCase().includes(q)
    );

    const matchedOrders = orders
      .filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          (o.tableOrAddress || '').toLowerCase().includes(q)
      )
      .slice(0, 4)
      .map<CommandPaletteAction>((ord) => ({
        id: `ord-${ord.id}`,
        group: 'Order',
        label: `${ord.orderNumber} · ${ord.customerName}`,
        hint: `${ord.tableOrAddress || ord.orderType} · ${formatIDR(ord.total)}`,
        icon: <ShoppingBag className="w-4 h-4" />,
        onSelect: () => onOpenOrder(ord),
      }));

    const matchedProducts = isManagerOrOwner
      ? products
          .filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
          .slice(0, 4)
          .map<CommandPaletteAction>((p) => ({
            id: `prod-${p.id}`,
            group: 'Menu',
            label: p.name,
            hint: `${formatIDR(p.price)} · Stok ${p.stock}`,
            icon: <Coffee className="w-4 h-4" />,
            onSelect: () => onNavigate('products'),
          }))
      : [];

    const matchedMembers = isManagerOrOwner
      ? members
          .filter(
            (m) =>
              m.name.toLowerCase().includes(q) ||
              (m.phone || '').toLowerCase().includes(q) ||
              (m.email || '').toLowerCase().includes(q)
          )
          .slice(0, 3)
          .map<CommandPaletteAction>((m) => ({
            id: `mem-${m.id}`,
            group: 'Member',
            label: m.name,
            hint: `${m.phone || m.email || ''} · ${m.points || 0} poin`,
            icon: <Award className="w-4 h-4" />,
            onSelect: () => onNavigate('members'),
          }))
      : [];

    return [...matchedActions, ...matchedOrders, ...matchedProducts, ...matchedMembers];
  }, [baseActions, isManagerOrOwner, members, onNavigate, onOpenOrder, orders, products, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        results[activeIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, onClose, open, results]);

  if (!open) return null;

  const grouped = results.reduce<Map<string, { item: CommandPaletteAction; idx: number }[]>>(
    (acc, item, idx) => {
      const list = acc.get(item.group) || [];
      list.push({ item, idx });
      acc.set(item.group, list);
      return acc;
    },
    new Map()
  );

  return (
    <div
      className="fixed inset-0 z-[110] flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pencarian cepat Back Office"
    >
      <button
        type="button"
        aria-label="Tutup pencarian"
        onClick={onClose}
        className="fixed inset-0 bg-[#14261C]/45 backdrop-blur-[2px] border-0 p-0 cursor-default"
      />
      <div className="relative w-full max-w-xl bg-white border border-[#14261C]/12 rounded-2xl shadow-2xl overflow-hidden text-[#14261C]">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#14261C]/10">
          <Search className="w-4 h-4 text-[#14261C]/50 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari menu, order, meja, member, atau lompat ke halaman..."
            className="flex-1 bg-transparent text-sm text-[#14261C] placeholder:text-[#14261C]/45 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#14261C]/60 hover:bg-[#F7F6F2] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-2">
          {results.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#14261C]/55">
              Tidak ditemukan hasil untuk “{query}”.
            </div>
          ) : (
            Array.from(grouped.entries()).map(([groupName, rows]) => (
              <div key={groupName} className="space-y-0.5">
                <div className="px-3 py-1 text-xs font-semibold text-[#14261C]/50">
                  {groupName}
                </div>
                {rows.map(({ item, idx }) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        item.onSelect();
                        onClose();
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#14261C] text-[#F7F6F2]'
                          : 'text-[#14261C] hover:bg-[#F7F6F2]'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-white/12 text-[#F7F6F2]'
                            : 'bg-[#F7F6F2] text-[#14261C]/75'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold truncate">{item.label}</span>
                        {item.hint && (
                          <span
                            className={`block text-xs truncate ${
                              selected ? 'text-[#F7F6F2]/70' : 'text-[#14261C]/55'
                            }`}
                          >
                            {item.hint}
                          </span>
                        )}
                      </span>
                      <ArrowRight
                        className={`w-4 h-4 shrink-0 ${
                          selected ? 'text-[#EA580C]' : 'text-[#14261C]/25'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2.5 bg-[#F7F6F2] border-t border-[#14261C]/8 flex items-center justify-between text-xs text-[#14261C]/60">
          <span>Gunakan ↑ ↓ untuk memilih, Enter untuk membuka</span>
          <span className="font-mono tabular-nums">Esc tutup</span>
        </div>
      </div>
    </div>
  );
}
