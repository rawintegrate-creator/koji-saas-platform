import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChefHat,
  CircleAlert,
  Clock,
  Coffee,
  CreditCard,
  Flame,
  Globe,
  Loader2,
  MessageSquare,
  Moon,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Sun,
  TrendingUp,
  Tv,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatIdrCompact, type SaasApiClient } from '../../services/saasApi';

interface DashboardOverviewProps {
  api: SaasApiClient;
  userName?: string;
  tenantName: string;
  websiteType: 'flagship_3d' | 'standard_builder';
  tenantSlug: string;
  onNavigateModule: (moduleId: string) => void;
}

type ChannelFilter = 'all' | 'dine_in' | 'web' | 'takeaway';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Selamat Pagi';
  if (h < 18) return 'Selamat Siang';
  return 'Selamat Malam';
}

function timeAgo(ts?: number): string {
  if (!ts) return 'baru saja';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return 'baru saja';
  if (diffMin < 60) return `${diffMin}m lalu`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}j lalu`;
  return `${Math.floor(diffH / 24)}h lalu`;
}

function matchChannel(ord: any, filter: ChannelFilter): boolean {
  if (filter === 'all') return true;
  const ch = String(ord.channel || '').toLowerCase();
  const ft = String(ord.fulfillment_type || '').toLowerCase();
  const notes = String(ord.notes || '').toUpperCase();
  if (filter === 'dine_in') return ft === 'dine_in' || notes.includes('[DINE-IN') || ch === 'pos';
  if (filter === 'web') return ch === 'web' || ch === 'online' || ft === 'delivery';
  if (filter === 'takeaway') return ft === 'pickup' || ft === 'takeaway';
  return true;
}

export function DashboardOverview({
  api,
  userName,
  tenantName,
  websiteType,
  tenantSlug,
  onNavigateModule,
}: DashboardOverviewProps) {
  const [data, setData] = useState<any>(null);
  const [pnl, setPnl] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [readyInfo, setReadyInfo] = useState<any>(null);
  const [rangeMode, setRangeMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [darkTheme, setDarkTheme] = useState<boolean>(() => {
    try {
      return localStorage.getItem('koji_dash_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [loading, setLoading] = useState(true);
  const [syncingMenu, setSyncingMenu] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bridge, setBridge] = useState<any>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  const toggleDark = () => {
    setDarkTheme((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('koji_dash_theme', next ? 'dark' : 'light');
      } catch {
        // ignore storage error
      }
      return next;
    });
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, pnlRes, ordRes, prdRes, readyRes, bridgeRes] = await Promise.allSettled([
        api.getDashboard(),
        api.financePnl(),
        api.commerceOrders(),
        api.commerceProducts(),
        api.systemReady(),
        api.catalogBridge(),
      ]);
      if (dash.status === 'fulfilled') setData(dash.value);
      else setError(dash.reason instanceof Error ? dash.reason.message : 'Unable to load dashboard metrics.');
      if (pnlRes.status === 'fulfilled') setPnl(pnlRes.value);
      if (ordRes.status === 'fulfilled') setOrders(ordRes.value.orders || []);
      if (prdRes.status === 'fulfilled') setProducts(prdRes.value.products || []);
      if (readyRes.status === 'fulfilled') setReadyInfo(readyRes.value);
      if (bridgeRes.status === 'fulfilled') setBridge(bridgeRes.value);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [tenantSlug]);

  const handleOneClickSync = async () => {
    setSyncingMenu(true);
    setSyncNotice(null);
    setError(null);
    try {
      const res = await api.syncMenuToCommerce();
      setSyncNotice(`Sinkronisasi selesai: ${res.synced} baru, ${res.updated} diperbarui (${res.total} total).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal sinkronisasi menu ke Commerce.');
    } finally {
      setSyncingMenu(false);
    }
  };

  const handleImportFromCommerce = async (ids?: string[]) => {
    setImporting(true);
    setSyncNotice(null);
    setError(null);
    try {
      const res = await api.importCommerceToMenu(ids);
      setSyncNotice(`Import Commerce → Menu selesai: ${res.inserted} baru ditambahkan, ${res.updated} ter-link & diperbarui.`);
      setPickerOpen(false);
      setSelectedProductIds([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengambil produk dari Commerce Studio.');
    } finally {
      setImporting(false);
    }
  };

  const kpis = data?.kpis || {
    revenueIdr: 0,
    bomCogsIdr: 0,
    ordersCount: 0,
    aovIdr: 0,
    salesTrendPct: 0,
    ordersTrendPct: 0,
    productsCount: 0,
    customersCount: 0,
    newCustomersCount: 0,
    returningCustomersCount: 0,
    repeatRatePct: 0,
    branchesCount: 0,
    openInboxCount: 0,
    pendingApprovals: 0,
  };
  const ops = data?.operations || {
    kdsQueued: 0,
    kdsPreparing: 0,
    kdsReady: 0,
    kdsActiveTotal: 0,
    tablesTotal: 0,
    tablesOccupied: 0,
  };
  const inventoryAlerts: any[] = data?.inventoryAlerts || [];
  const hourlyVolume: any[] = data?.hourlyVolume || [];
  const topSellingItems: any[] = data?.topSellingItems || [];
  const upcomingContent: any[] = data?.upcomingContent || [];
  const readiness = data?.readiness || {
    paymentProvider: 'none',
    paymentConfigured: false,
    connectedChannels: 0,
    totalChannels: 0,
    websitePublished: false,
    tvConfigured: false,
  };

  // Multi-layer Revenue vs COGS series filtered by range & channel (zero hardcoded dummy data)
  const filteredOrders = useMemo(
    () => orders.filter((o) => o.status !== 'cancelled' && matchChannel(o, channelFilter)),
    [orders, channelFilter]
  );

  const totalSalesCombined = Math.max(Number(kpis.revenueIdr || 0), Number(pnl?.revenueIdr || 0));
  const totalCogs = Math.max(Number(pnl?.cogsIdr || 0), Number(kpis.bomCogsIdr || 0));
  const netMarginIdr = Number(pnl?.netProfitIdr ?? totalSalesCombined - totalCogs);
  const netMarginPct = totalSalesCombined > 0 ? Math.round((netMarginIdr / totalSalesCombined) * 100) : 0;
  const cogsRatio = totalSalesCombined > 0 ? Math.min(0.95, Math.max(0, totalCogs / totalSalesCombined)) : 0;

  const chartSeries = useMemo(() => {
    const buckets = rangeMode === 'daily' ? 7 : rangeMode === 'weekly' ? 4 : 6;
    const now = new Date();
    const out: Array<{ label: string; revenue: number; cogs: number; orders: number }> = [];

    for (let i = buckets - 1; i >= 0; i--) {
      const d = new Date(now);
      let label = '';
      let startMs = 0;
      let endMs = 0;

      if (rangeMode === 'daily') {
        d.setDate(now.getDate() - i);
        d.setHours(0, 0, 0, 0);
        startMs = d.getTime();
        endMs = startMs + 86_400_000;
        label = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
      } else if (rangeMode === 'weekly') {
        d.setDate(now.getDate() - i * 7);
        d.setHours(0, 0, 0, 0);
        startMs = d.getTime() - 6 * 86_400_000;
        endMs = d.getTime() + 86_400_000;
        label = i === 0 ? 'Minggu Ini' : `M-${i}`;
      } else {
        d.setMonth(now.getMonth() - i, 1);
        d.setHours(0, 0, 0, 0);
        startMs = d.getTime();
        const nextM = new Date(d.getFullYear(), d.getMonth() + 1, 1);
        endMs = nextM.getTime();
        label = d.toLocaleDateString('id-ID', { month: 'short' });
      }

      const matched = filteredOrders.filter((o) => {
        const ts = Number(o.created_at || 0);
        return ts >= startMs && ts < endMs;
      });
      const rev = matched.reduce(
        (acc, o) => acc + Math.max(0, Number(o.total_idr || 0) - Number(o.refund_amount_idr || 0)),
        0
      );
      const estCogs = Math.round(rev * cogsRatio);
      out.push({ label, revenue: rev, cogs: estCogs, orders: matched.length });
    }
    return out;
  }, [filteredOrders, rangeMode, cogsRatio]);

  const sparkData = useMemo(
    () =>
      chartSeries.map((pt, idx) => ({
        i: idx,
        sales: pt.revenue,
        orders: pt.orders,
      })),
    [chartSeries]
  );

  const peakHourBucket = useMemo(() => {
    if (!hourlyVolume.length) return null;
    const best = [...hourlyVolume].sort((a, b) => b.orders - a.orders)[0];
    return best && best.orders > 0 ? best : null;
  }, [hourlyVolume]);

  const recentOrders = orders.slice(0, 5);
  const topProducts = useMemo(
    () => [...products].sort((a, b) => Number(b.price_idr || 0) - Number(a.price_idr || 0)).slice(0, 4),
    [products]
  );

  // Interactive Business Health items — EVERY row navigates directly to its setup page
  const healthChecks = [
    {
      label: 'Database & Outbox Worker',
      ok: Boolean(readyInfo?.ok),
      badge: readyInfo?.ok ? 'Online' : 'Checking',
      target: 'tx_engine',
      hint: `Provider: ${readyInfo?.dbProvider || 'sqlite'} · Cycles: ${readyInfo?.outboxWorker?.cycles ?? 0}`,
    },
    {
      label: 'Payment Gateway',
      ok: Boolean(readiness.paymentConfigured),
      badge: readiness.paymentConfigured ? 'Aktif' : 'Belum Aktif',
      target: 'commerce',
      hint: readiness.paymentConfigured
        ? `Provider: ${readiness.paymentProvider}`
        : 'Klik untuk setup Midtrans / Xendit / Bank Transfer',
    },
    {
      label: 'Messaging Channels',
      ok: Number(readiness.connectedChannels || 0) > 0,
      badge:
        Number(readiness.connectedChannels || 0) > 0
          ? `${readiness.connectedChannels} Aktif`
          : 'Not Configured',
      target: 'inbox',
      hint: 'Hubungkan WhatsApp, IG, Messenger atau Email di Inbox',
    },
    {
      label: 'Katalog Menu → Commerce',
      ok: Number(kpis.productsCount || 0) > 0,
      badge: Number(kpis.productsCount || 0) > 0 ? `${kpis.productsCount} SKU` : 'Kosong',
      target: 'ops_menu',
      isSyncAction: Number(kpis.productsCount || 0) === 0,
      hint:
        Number(kpis.productsCount || 0) > 0
          ? 'Menu sudah tersinkron ke Commerce & TV Display'
          : 'Klik tombol Sync untuk menyalin Menu → Commerce',
    },
    {
      label: 'Website & Smart TV',
      ok: Boolean(readiness.websitePublished || readiness.tvConfigured),
      badge: readiness.websitePublished ? 'Published' : 'Draft',
      target: 'website',
      hint: `Storefront /t/${tenantSlug} · TV /tv/${tenantSlug}`,
    },
  ];
  const onlineCount = healthChecks.filter((h) => h.ok).length;
  const healthPct = Math.round((onlineCount / healthChecks.length) * 100);
  const ringCircumference = 2 * Math.PI * 36;
  const ringOffset = ringCircumference * (1 - healthPct / 100);

  const firstName = (userName || tenantName).split(/\s+/)[0];
  const datePillText = new Date().toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const occupancyPct =
    ops.tablesTotal > 0 ? Math.min(100, Math.round((ops.tablesOccupied / ops.tablesTotal) * 100)) : 0;

  // Theme tokens for seamless Light Cream/Glass & Dark Forest Executive mode
  const cardCls = darkTheme
    ? 'rounded-[22px] bg-[#132419]/92 border border-[#2C4A36] text-[#EEF3EE] shadow-[0_14px_34px_-14px_rgba(0,0,0,0.5)] backdrop-blur-xl'
    : 'koji-saas-card';
  const subText = darkTheme ? 'text-[#A6B8A9]' : 'text-[#5A6A5C]';
  const headingText = darkTheme ? 'text-[#F3F7F3]' : 'text-[#16281B]';
  const innerRow = darkTheme
    ? 'bg-[#1C3324]/85 border border-[#2E4F39]'
    : 'bg-white/60 border border-white/85';
  const chartGrid = darkTheme ? 'rgba(166,179,146,0.16)' : 'rgba(166,179,146,0.35)';
  const axisColor = darkTheme ? '#9FB3A2' : '#4F6152';

  const renderTrendBadge = (pct: number) => {
    const positive = pct >= 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
          positive
            ? darkTheme
              ? 'bg-emerald-900/70 text-emerald-300'
              : 'bg-emerald-100 text-emerald-800'
            : darkTheme
            ? 'bg-rose-900/70 text-rose-300'
            : 'bg-rose-100 text-rose-800'
        }`}
      >
        {positive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
        {positive ? '+' : ''}
        {pct}%
      </span>
    );
  };

  return (
    <div
      className={`space-y-4 pb-8 transition-colors rounded-3xl ${
        darkTheme ? 'p-3 sm:p-4 bg-gradient-to-br from-[#0B1710] via-[#0F1F15] to-[#162A1D] text-[#EEF3EE]' : ''
      }`}
    >
      {/* Header Row: Greeting + Quick Actions Bar + Theme Switch */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3 pt-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="koji-saas-badge bg-[#1A3A24] text-white text-[10px]">
              EXECUTIVE COMMAND CENTER
            </span>
            <span className={`koji-saas-badge text-[10px] ${darkTheme ? 'bg-[#1D3525] text-[#B7C8B9] border-[#2E4F39]' : 'bg-white/75 text-[#2E3F30] border-white'}`}>
              Live SQLite · {tenantSlug}
            </span>
          </div>
          <h1 className={`text-2xl sm:text-[28px] font-extrabold tracking-tight leading-tight ${headingText}`}>
            {getGreeting()}, {firstName}!
          </h1>
          <p className={`text-xs sm:text-sm mt-0.5 ${subText}`}>
            Ringkasan operasional real-time lintas modul untuk <strong>{tenantName}</strong>.
          </p>
        </div>

        {/* Quick Actions Bar (Pill-First, wraps cleanly, zero horizontal scroll) */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onNavigateModule('ops_pos')}
            className="koji-saas-btn-primary px-3 py-1.5 text-[11px] sm:text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Order POS
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('ops_cashbook')}
            className={`px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
              darkTheme
                ? 'bg-[#1C3324] border-[#2F4F3A] text-[#EEF3EE] hover:bg-[#24412E]'
                : 'koji-saas-btn-secondary'
            }`}
          >
            <Wallet className="w-3.5 h-3.5 text-[#596B42]" />
            Catat Pengeluaran
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('ops_menu')}
            className={`px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
              darkTheme
                ? 'bg-[#1C3324] border-[#2F4F3A] text-[#EEF3EE] hover:bg-[#24412E]'
                : 'koji-saas-btn-secondary'
            }`}
          >
            <Coffee className="w-3.5 h-3.5 text-[#596B42]" />
            Tambah Menu
          </button>
          <a
            href={`/tv/${tenantSlug}`}
            target="_blank"
            rel="noreferrer"
            className={`px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 border transition ${
              darkTheme
                ? 'bg-[#1C3324] border-[#2F4F3A] text-[#EEF3EE] hover:bg-[#24412E]'
                : 'koji-saas-btn-secondary'
            }`}
          >
            <Tv className="w-3.5 h-3.5 text-[#596B42]" />
            TV Display
          </a>
          <div
            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 border ${
              darkTheme ? 'bg-[#132419] border-[#2C4A36] text-[#DCE6DD]' : 'koji-glass-pill text-[#1B281D]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-[#596B42]" />
            <span>{datePillText}</span>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            title="Refresh data live"
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center border transition ${
              darkTheme ? 'bg-[#1C3324] border-[#2F4F3A] text-[#EEF3EE]' : 'koji-glass-pill text-[#1A3A24]'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={toggleDark}
            title={darkTheme ? 'Mode Terang' : 'Mode Gelap'}
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center border transition ${
              darkTheme ? 'bg-[#284833] border-[#3F6B4D] text-amber-300' : 'koji-glass-pill text-[#1A3A24]'
            }`}
          >
            {darkTheme ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-2xl border border-red-200 bg-red-50 text-red-700 text-xs flex items-center gap-2">
          <CircleAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {syncNotice && (
        <div className="p-3 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{syncNotice}</span>
        </div>
      )}

      {/* ROW 1: 4 Actionable Real-Time KPI Cards with Trend %, Sparklines & Direct Module Links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {[
          {
            label: 'Total Sales & Net (GL)',
            value: formatIdrCompact(totalSalesCombined),
            trend: kpis.salesTrendPct,
            sub: `Net ${formatIdrCompact(netMarginIdr)} (${netMarginPct}%) · COGS ${formatIdrCompact(totalCogs)}`,
            icon: TrendingUp,
            dataKey: 'sales',
            target: 'finance_ledger',
          },
          {
            label: 'Total Orders & AOV',
            value: `${kpis.ordersCount} order`,
            trend: kpis.ordersTrendPct,
            sub: `Rata-rata AOV: ${formatIdrCompact(kpis.aovIdr || 0)}`,
            icon: ShoppingBag,
            dataKey: 'orders',
            target: 'ops_pos',
          },
          {
            label: 'Active Customers',
            value: `${kpis.customersCount} org`,
            trend: kpis.repeatRatePct,
            sub: `Baru ${kpis.newCustomersCount} · Repeat ${kpis.returningCustomersCount} (${kpis.repeatRatePct}%)`,
            icon: Users,
            dataKey: 'orders',
            target: 'bi_automations',
          },
          {
            label: 'Live Operations Status',
            value: `${ops.kdsActiveTotal} antrean`,
            trend: occupancyPct,
            sub: `Meja terisi: ${ops.tablesOccupied}${ops.tablesTotal > 0 ? `/${ops.tablesTotal}` : ''} · Siap: ${ops.kdsReady}`,
            icon: Utensils,
            dataKey: 'orders',
            target: 'tx_engine',
          },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigateModule(card.target)}
            className={`${cardCls} p-4 text-left flex flex-col justify-between gap-2.5 hover:-translate-y-0.5 transition-all group`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
                    darkTheme
                      ? 'bg-[#213B29] border-[#335A40] text-[#A6C9AE]'
                      : 'bg-gradient-to-br from-[#2B4E35]/15 to-[#596B42]/25 border-white/90 text-[#1A3A24]'
                  }`}
                >
                  <card.icon className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <div className={`text-[11px] font-semibold truncate ${subText}`}>{card.label}</div>
                  <div className={`text-lg sm:text-xl font-extrabold tracking-tight truncate ${headingText}`}>
                    {loading ? '—' : card.value}
                  </div>
                </div>
              </div>
              {renderTrendBadge(Number(card.trend || 0))}
            </div>

            <div className="flex items-end justify-between gap-2">
              <div className={`text-[11px] font-medium leading-snug ${subText}`}>{card.sub}</div>
              <div className="w-16 h-8 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={sparkData}>
                    <Line
                      type="monotone"
                      dataKey={card.dataKey}
                      stroke={darkTheme ? '#6EE7B7' : '#265934'}
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* ROW 2: Multi-Layer Revenue vs COGS Chart (8 cols) + Peak Hours Heatmap / Bar (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className={`${cardCls} p-5 lg:col-span-8 flex flex-col justify-between`}>
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div>
              <h2 className={`text-base font-extrabold ${headingText}`}>Sales Overview · Revenue vs COGS</h2>
              <p className={`text-xs ${subText}`}>
                Perbandingan pendapatan &amp; HPP aktual per channel dari database SQLite.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {/* Timeframe Pills */}
              <div className={`p-0.5 rounded-full inline-flex items-center gap-0.5 border ${darkTheme ? 'bg-[#0F1F15] border-[#2C4A36]' : 'bg-white/70 border-white'}`}>
                {([
                  ['daily', '7 Hari'],
                  ['weekly', '4 Minggu'],
                  ['monthly', '6 Bulan'],
                ] as const).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRangeMode(m)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                      rangeMode === m
                        ? 'bg-[#1A3A24] text-white shadow-xs'
                        : darkTheme
                        ? 'text-[#A6B8A9] hover:text-white'
                        : 'text-[#34432D] hover:bg-white/70'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Channel Filter Pills (Anti-Scroll wrap) */}
          <div className="koji-pill-tabs mb-3">
            {([
              ['all', 'Semua Channel'],
              ['dine_in', 'Dine-In / POS'],
              ['web', 'Commerce Online'],
              ['takeaway', 'Takeaway'],
            ] as const).map(([ch, label]) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                className={`koji-pill-tab text-[11px] py-1 px-3 ${channelFilter === ch ? 'is-active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>

          {totalSalesCombined === 0 && filteredOrders.length === 0 ? (
            /* Interactive Quick Launch Checklist when tenant sales are still Rp 0 */
            <div className={`p-5 rounded-2xl border ${innerRow} space-y-4`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className={`text-sm font-extrabold ${headingText}`}>Quick Launch Checklist</h3>
                  <p className={`text-xs mt-0.5 ${subText}`}>
                    Belum ada transaksi penjualan tercatat. Selesaikan 3 langkah cepat ini untuk mulai menerima order real-time:
                  </p>
                </div>
                <span className="koji-saas-badge bg-amber-100 text-amber-900">Ready to Launch</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigateModule('ops_menu')}
                  className={`p-3.5 rounded-2xl text-left border transition hover:-translate-y-0.5 ${
                    darkTheme ? 'bg-[#132419] border-[#2C4A36]' : 'bg-white border-[#DCE0DC]'
                  }`}
                >
                  <Coffee className="w-4 h-4 text-[#596B42] mb-1.5" />
                  <div className={`text-xs font-bold ${headingText}`}>1. Atur Menu &amp; Harga</div>
                  <div className={`text-[11px] mt-0.5 ${subText}`}>
                    {kpis.productsCount > 0 ? `${kpis.productsCount} produk siap` : 'Tambah menu pertama Anda'} →
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('ops_pos')}
                  className={`p-3.5 rounded-2xl text-left border transition hover:-translate-y-0.5 ${
                    darkTheme ? 'bg-[#132419] border-[#2C4A36]' : 'bg-white border-[#DCE0DC]'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4 text-[#596B42] mb-1.5" />
                  <div className={`text-xs font-bold ${headingText}`}>2. Buat Order Pertama</div>
                  <div className={`text-[11px] mt-0.5 ${subText}`}>Uji kasir POS, KDS &amp; jurnal GL →</div>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('commerce')}
                  className={`p-3.5 rounded-2xl text-left border transition hover:-translate-y-0.5 ${
                    darkTheme ? 'bg-[#132419] border-[#2C4A36]' : 'bg-white border-[#DCE0DC]'
                  }`}
                >
                  <CreditCard className="w-4 h-4 text-[#596B42] mb-1.5" />
                  <div className={`text-xs font-bold ${headingText}`}>3. Setup Payment Gateway</div>
                  <div className={`text-[11px] mt-0.5 ${subText}`}>Midtrans / Xendit / Bank Transfer →</div>
                </button>
              </div>
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="kojiExecRevArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={darkTheme ? '#34D399' : '#1F512E'} stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#A6B392" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: axisColor }}
                    axisLine={false}
                    tickLine={false}
                    width={60}
                    tickFormatter={(v) => formatIdrCompact(Number(v))}
                  />
                  <Tooltip
                    formatter={(v: any, name: any) => [
                      formatIdrCompact(Number(v || 0)),
                      name === 'revenue' ? 'Revenue' : 'COGS (HPP)',
                    ]}
                    contentStyle={{
                      borderRadius: 16,
                      border: '1px solid rgba(255,255,255,0.85)',
                      background: darkTheme ? '#132419' : 'rgba(255,255,255,0.95)',
                      color: darkTheme ? '#EEF3EE' : '#16281B',
                      fontSize: 12,
                    }}
                  />
                  <Bar
                    dataKey="cogs"
                    barSize={16}
                    radius={[6, 6, 0, 0]}
                    fill={darkTheme ? 'rgba(251,191,36,0.55)' : 'rgba(166,179,146,0.72)'}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke={darkTheme ? '#34D399' : '#1F512E'}
                    strokeWidth={2.5}
                    fill="url(#kojiExecRevArea)"
                    activeDot={{ r: 5, fill: '#1F512E', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Peak Hours / Order Volume by Hour (HR & Shifts insight) */}
        <div className={`${cardCls} p-5 lg:col-span-4 flex flex-col justify-between`}>
          <div>
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <h2 className={`text-base font-extrabold ${headingText}`}>Peak Hours</h2>
                <p className={`text-xs ${subText}`}>Volume order per jam (30 hari) untuk jadwal HR &amp; Shift.</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateModule('ops_attendance')}
                className="text-[11px] font-bold text-[#2E5537] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                Shifts <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {peakHourBucket ? (
              <div className={`mb-3 p-2.5 rounded-2xl flex items-center justify-between text-xs ${innerRow}`}>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  Jam Tersibuk: <strong>{peakHourBucket.hour}</strong>
                </span>
                <span className="font-bold">{peakHourBucket.orders} order</span>
              </div>
            ) : (
              <div className={`mb-3 p-2.5 rounded-2xl text-[11px] flex items-center gap-1.5 ${innerRow} ${subText}`}>
                <Clock className="w-3.5 h-3.5 text-[#596B42] shrink-0" />
                Grafik jam ramai otomatis terisi begitu pesanan masuk.
              </div>
            )}
          </div>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyVolume} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} vertical={false} />
                <XAxis
                  dataKey="hour"
                  tickFormatter={(h) => String(h).slice(0, 2)}
                  tick={{ fontSize: 10, fill: axisColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: axisColor }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v: any) => [`${v} order`, 'Volume']}
                  contentStyle={{
                    borderRadius: 12,
                    background: darkTheme ? '#132419' : '#fff',
                    fontSize: 11,
                  }}
                />
                <Bar dataKey="orders" radius={[4, 4, 0, 0]} fill={darkTheme ? '#4ADE80' : '#265934'} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ROW 3: Cross-Module Operational Panels (3-Column Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. Live Kitchen & Floor Pulse */}
        <div className={`${cardCls} p-5 space-y-3.5`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ChefHat className="w-4 h-4 text-[#596B42]" />
              <h2 className={`text-sm font-extrabold ${headingText}`}>Live Kitchen &amp; Floor Pulse</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('ops_floor')}
              className="text-[11px] font-bold text-[#2E5537] hover:underline"
            >
              Denah →
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className={`p-2.5 rounded-2xl ${innerRow}`}>
              <div className={`text-[10px] font-bold uppercase ${subText}`}>Antre</div>
              <div className={`text-xl font-extrabold ${headingText}`}>{ops.kdsQueued}</div>
            </div>
            <div className={`p-2.5 rounded-2xl ${innerRow}`}>
              <div className="text-[10px] font-bold uppercase text-amber-600">Dimasak</div>
              <div className="text-xl font-extrabold text-amber-600">{ops.kdsPreparing}</div>
            </div>
            <div className={`p-2.5 rounded-2xl ${innerRow}`}>
              <div className="text-[10px] font-bold uppercase text-emerald-600">Siap</div>
              <div className="text-xl font-extrabold text-emerald-600">{ops.kdsReady}</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className={subText}>Okupansi Meja</span>
              <span className={`font-bold ${headingText}`}>
                {ops.tablesOccupied}
                {ops.tablesTotal > 0 ? ` / ${ops.tablesTotal} meja (${occupancyPct}%)` : ' meja aktif'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#DCE0DC]/70 overflow-hidden">
              <div className="h-full rounded-full bg-[#265934] transition-all" style={{ width: `${occupancyPct}%` }} />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onNavigateModule('tx_engine')}
              className="koji-saas-btn-secondary flex-1 py-1.5 text-[11px]"
            >
              Buka KDS
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('ops_pos')}
              className="koji-saas-btn-primary flex-1 py-1.5 text-[11px]"
            >
              + Order Kasir
            </button>
          </div>
        </div>

        {/* 2. Critical Inventory Alerts -> Quick Action "Buat PO" */}
        <div className={`${cardCls} p-5 space-y-3 flex flex-col justify-between`}>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <h2 className={`text-sm font-extrabold ${headingText}`}>Critical Inventory Alerts</h2>
              </div>
              <span className="koji-saas-badge bg-amber-100 text-amber-900">
                {inventoryAlerts.length} item
              </span>
            </div>

            {inventoryAlerts.length === 0 ? (
              <div className={`p-4 rounded-2xl text-center text-xs ${innerRow} ${subText}`}>
                <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto mb-1" />
                Seluruh stok bahan baku &amp; produk di atas batas minimum.
              </div>
            ) : (
              <div className="space-y-2">
                {inventoryAlerts.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className={`px-3 py-2 rounded-2xl flex items-center justify-between gap-2 text-xs ${innerRow}`}
                  >
                    <div className="min-w-0">
                      <div className={`font-bold truncate ${headingText}`}>{item.name}</div>
                      <div className={`text-[10px] ${subText}`}>
                        SKU: {item.sku || '—'} · Min {item.threshold} {item.unit}
                      </div>
                    </div>
                    <span className="koji-saas-badge bg-rose-100 text-rose-800 shrink-0">
                      {item.stockQty} {item.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => onNavigateModule('ops_warehouse')}
              className="koji-saas-btn-secondary flex-1 py-1.5 text-[11px]"
            >
              Cek Gudang
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('ops_procurement')}
              className="koji-saas-btn-primary flex-1 py-1.5 text-[11px]"
            >
              Buat PO →
            </button>
          </div>
        </div>

        {/* 3. AI Insights & Automations Card */}
        <div className={`${cardCls} p-5 space-y-3 flex flex-col justify-between`}>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#596B42]" />
                <h2 className={`text-sm font-extrabold ${headingText}`}>AI Insights &amp; Automations</h2>
              </div>
              {Number(kpis.pendingApprovals || 0) > 0 && (
                <span className="koji-saas-badge bg-[#1A3A24] text-white">
                  {kpis.pendingApprovals} pending
                </span>
              )}
            </div>

            <div className={`p-3 rounded-2xl text-xs space-y-1 ${innerRow}`}>
              <div className={`font-bold ${headingText}`}>Top Menu Berkontribusi</div>
              <div className={subText}>
                {topSellingItems[0]
                  ? `${topSellingItems[0].name} — terjual ${topSellingItems[0].qty}x (${formatIdrCompact(topSellingItems[0].revenueIdr)})`
                  : 'Belum ada data penjualan untuk dihitung — buat order pertama.'}
              </div>
            </div>

            <div className={`p-3 rounded-2xl text-xs space-y-1 ${innerRow}`}>
              <div className={`font-bold ${headingText}`}>Pengingat Shift &amp; Content Calendar</div>
              <div className={subText}>
                {peakHourBucket
                  ? `Tambah fokus barista di sekitar ${peakHourBucket.hour} (jam paling ramai). `
                  : 'Pantau jadwal tim di modul Roster & Absensi. '}
                {upcomingContent.length > 0
                  ? `${upcomingContent.length} draft/jadwal konten siap tayang.`
                  : 'Belum ada jadwal konten minggu ini.'}
              </div>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onNavigateModule('content_calendar')}
              className="koji-saas-btn-secondary flex-1 py-1.5 text-[11px]"
            >
              Content Calendar
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('ai')}
              className="koji-saas-btn-primary flex-1 py-1.5 text-[11px]"
            >
              Tanya KOJI AI
            </button>
          </div>
        </div>
      </div>

      {/* COMMERCE & MENU ZERO-DRIFT SYNC BRIDGE CARD */}
      <div className={`${cardCls} p-4 sm:p-5 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="koji-saas-badge bg-[#1A3A24] text-white text-[10px] inline-flex items-center gap-1">
                <ArrowLeftRight className="w-3 h-3" />
                ZERO-DRIFT BRIDGE
              </span>
              {bridge?.lastSyncedAt && (
                <span className={`text-[10px] font-mono ${subText}`}>
                  Last sync: {new Date(bridge.lastSyncedAt).toLocaleString('id-ID')}
                </span>
              )}
            </div>
            <h2 className={`text-sm sm:text-base font-extrabold mt-1 ${headingText}`}>
              Commerce Studio ↔ Menu &amp; Harga ({tenantName})
            </h2>
            <p className={`text-xs ${subText}`}>
              Single source of truth berbasis tenant_id. Copy 1, beberapa, atau semua produk dari Commerce Studio ke Menu tanpa duplikasi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedProductIds([]);
                setPickerSearch('');
                setPickerOpen(true);
              }}
              className="koji-saas-btn-primary px-3.5 py-2 text-[11px] inline-flex items-center gap-1.5"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Ambil dari Commerce Studio
            </button>
            <button
              type="button"
              disabled={syncingMenu}
              onClick={() => void handleOneClickSync()}
              className={`px-3.5 py-2 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 border ${
                darkTheme ? 'bg-[#1C3324] border-[#2F4F3A] text-white' : 'koji-saas-btn-secondary'
              }`}
            >
              {syncingMenu ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Force 2-Way Sync
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className={`p-3 rounded-2xl ${innerRow}`}>
            <div className={`text-[10px] font-bold uppercase ${subText}`}>Commerce Studio</div>
            <div className={`text-lg font-extrabold ${headingText}`}>{bridge?.commerceCount ?? products.length} SKU</div>
          </div>
          <div className={`p-3 rounded-2xl ${innerRow}`}>
            <div className={`text-[10px] font-bold uppercase ${subText}`}>Sudah Ter-link</div>
            <div className="text-lg font-extrabold text-emerald-700">{bridge?.linkedCount ?? 0} item</div>
          </div>
          <div className={`p-3 rounded-2xl ${innerRow}`}>
            <div className={`text-[10px] font-bold uppercase ${subText}`}>Belum di Menu</div>
            <div className="text-lg font-extrabold text-amber-600">{bridge?.unmappedCommerceCount ?? 0} item</div>
          </div>
          <div className={`p-3 rounded-2xl ${innerRow}`}>
            <div className={`text-[10px] font-bold uppercase ${subText}`}>Beda Harga / Konflik</div>
            <div className="text-lg font-extrabold text-rose-600">{bridge?.priceDiffCount ?? 0} item</div>
          </div>
        </div>
      </div>

      {/* ROW 4: Interactive Business Health (Readiness) + Recent Orders + Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Interactive System Readiness Card */}
        <div className={`${cardCls} p-5 lg:col-span-5 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className={`text-base font-extrabold ${headingText}`}>Kesiapan Sistem (Business Health)</h2>
              <p className={`text-[11px] ${subText}`}>Klik baris mana pun untuk langsung membuka pengaturannya.</p>
            </div>
            <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 88 88">
                <circle cx="44" cy="44" r="36" stroke="rgba(166,179,146,0.3)" strokeWidth="9" fill="none" />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  stroke={darkTheme ? '#4ADE80' : '#265934'}
                  strokeWidth="9"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className={`absolute text-xs font-extrabold ${headingText}`}>{healthPct}%</span>
            </div>
          </div>

          <div className="space-y-2">
            {healthChecks.map((hc) => (
              <div
                key={hc.label}
                className={`p-2.5 rounded-2xl flex items-center justify-between gap-2 transition ${innerRow}`}
              >
                <button
                  type="button"
                  onClick={() => onNavigateModule(hc.target)}
                  className="text-left min-w-0 flex-1 group"
                >
                  <div className={`text-xs font-bold flex items-center gap-1.5 ${headingText} group-hover:underline`}>
                    <span className={`w-2 h-2 rounded-full shrink-0 ${hc.ok ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                    <span className="truncate">{hc.label}</span>
                  </div>
                  <div className={`text-[10px] truncate mt-0.5 ${subText}`}>{hc.hint}</div>
                </button>
                {hc.isSyncAction ? (
                  <button
                    type="button"
                    disabled={syncingMenu}
                    onClick={() => void handleOneClickSync()}
                    className="koji-saas-btn-primary px-2.5 py-1 text-[10px] inline-flex items-center gap-1 shrink-0"
                  >
                    {syncingMenu ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                    Sync Menu
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateModule(hc.target)}
                    className={`koji-saas-badge text-[10px] shrink-0 ${
                      hc.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {hc.badge} →
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Recent Orders */}
        <div className={`${cardCls} p-5 lg:col-span-4 space-y-3`}>
          <div className="flex items-center justify-between">
            <h2 className={`text-base font-extrabold ${headingText}`}>Recent Orders</h2>
            <button
              type="button"
              onClick={() => onNavigateModule('commerce')}
              className="text-xs font-semibold text-[#2E5537] hover:underline inline-flex items-center gap-1"
            >
              Semua <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {recentOrders.length === 0 ? (
            <div className={`py-8 text-center rounded-2xl ${innerRow} text-xs ${subText}`}>
              Belum ada order masuk.
            </div>
          ) : (
            <div className="space-y-2">
              {recentOrders.map((ord) => (
                <div key={ord.id} className={`p-2.5 rounded-2xl flex items-center justify-between gap-2 ${innerRow}`}>
                  <div className="min-w-0">
                    <div className={`text-xs font-bold truncate ${headingText}`}>{ord.order_number || ord.id}</div>
                    <div className={`text-[10px] truncate ${subText}`}>
                      {ord.customer_name || 'Guest'} · {ord.fulfillment_type || 'pickup'} · {timeAgo(Number(ord.created_at))}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-xs font-bold ${headingText}`}>
                      {formatIdrCompact(Number(ord.total_idr || 0))}
                    </div>
                    <span className="text-[10px] capitalize text-emerald-700 font-semibold">{ord.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Products / Storefront Link */}
        <div className={`${cardCls} p-5 lg:col-span-3 flex flex-col justify-between gap-3`}>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className={`text-base font-extrabold ${headingText}`}>Top Products</h2>
              <button
                type="button"
                onClick={() => onNavigateModule('commerce')}
                className="text-xs font-semibold text-[#2E5537] hover:underline"
              >
                Katalog
              </button>
            </div>

            {topProducts.length === 0 ? (
              <div className={`p-4 text-center rounded-2xl text-xs ${innerRow} ${subText}`}>
                Katalog Commerce kosong.
              </div>
            ) : (
              <div className="space-y-2">
                {topProducts.map((p, idx) => (
                  <div key={p.id} className={`p-2.5 rounded-2xl flex items-center justify-between gap-2 text-xs ${innerRow}`}>
                    <span className={`font-bold truncate ${headingText}`}>
                      {idx + 1}. {p.title}
                    </span>
                    <span className="font-bold text-[#265934] shrink-0">
                      {formatIdrCompact(Number(p.price_idr || 0))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <a
            href={`/t/${tenantSlug}`}
            target="_blank"
            rel="noreferrer"
            className="w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-[#1A3A24] to-[#4A6345] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{websiteType === 'flagship_3d' ? 'Buka KOJI SPACE 3D' : `Buka /t/${tenantSlug}`}</span>
          </a>
        </div>
      </div>

      {/* Commerce Studio Catalog Picker Modal (Select 1, Several, or All -> Upsert & Link to Menu) */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0E1E14]/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className={`w-full max-w-2xl rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[88vh] flex flex-col ${
              darkTheme ? 'bg-[#132419] border border-[#2C4A36] text-[#EEF3EE]' : 'bg-white border border-[#DCE0DC] text-[#16281B]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold m-0">
                  Ambil Produk dari Commerce Studio
                </h3>
                <p className={`text-xs mt-0.5 ${subText}`}>
                  Pilih satu, beberapa, atau semua SKU untuk di-upsert &amp; di-link ke Menu &amp; Harga tanpa duplikasi.
                </p>
              </div>
              <button type="button" onClick={() => setPickerOpen(false)} className="p-1.5 rounded-full hover:bg-black/10">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#5A6A5C] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  className="koji-saas-input pl-9 text-xs"
                  placeholder="Cari nama produk, SKU, atau kategori..."
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const allIds: string[] = (bridge?.items || []).map((it: any) => String(it.commerceProductId));
                  setSelectedProductIds(selectedProductIds.length === allIds.length ? [] : allIds);
                }}
                className="koji-saas-btn-secondary px-3 py-2 text-[11px] shrink-0"
              >
                {selectedProductIds.length === (bridge?.items?.length || 0) && (bridge?.items?.length || 0) > 0
                  ? 'Batal Semua'
                  : 'Pilih Semua'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {(bridge?.items || [])
                .filter((it: any) => {
                  const q = pickerSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    String(it.title).toLowerCase().includes(q) ||
                    String(it.sku).toLowerCase().includes(q) ||
                    String(it.category).toLowerCase().includes(q)
                  );
                })
                .map((it: any) => {
                  const checked = selectedProductIds.includes(it.commerceProductId);
                  const badgeCls =
                    it.status === 'synced'
                      ? 'bg-emerald-100 text-emerald-800'
                      : it.status === 'price_changed'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800';
                  return (
                    <label
                      key={it.commerceProductId}
                      className={`p-3 rounded-2xl flex items-center justify-between gap-3 cursor-pointer border transition ${
                        checked
                          ? 'bg-[#596B42]/12 border-[#596B42]/50'
                          : darkTheme
                          ? 'bg-[#1C3324]/70 border-[#2E4F39]'
                          : 'bg-[#F6F8F5] border-[#DCE0DC]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedProductIds((prev) =>
                              checked
                                ? prev.filter((x) => x !== it.commerceProductId)
                                : [...prev, it.commerceProductId]
                            )
                          }
                          className="w-4 h-4 accent-[#1A3A24] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{it.title}</div>
                          <div className={`text-[10px] truncate ${subText}`}>
                            SKU: {it.sku || '—'} · {it.category} · Stok {it.stockQty}
                            {it.menuPriceIdr !== null && it.menuPriceIdr !== it.commercePriceIdr
                              ? ` · Harga Menu lama: ${formatIdrCompact(it.menuPriceIdr)}`
                              : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold">{formatIdrCompact(it.commercePriceIdr)}</span>
                        <span className={`koji-saas-badge text-[10px] ${badgeCls}`}>
                          {it.status}
                        </span>
                      </div>
                    </label>
                  );
                })}
              {(bridge?.items || []).length === 0 && (
                <div className={`p-8 text-center text-xs ${subText}`}>
                  Belum ada produk di Commerce Studio. Tambahkan produk di tab Native Commerce terlebih dahulu.
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DCE0DC]/70">
              <span className={`text-xs ${subText}`}>
                {selectedProductIds.length} produk dipilih
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="koji-saas-btn-secondary px-4 py-2 text-xs"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={importing || selectedProductIds.length === 0}
                  onClick={() => void handleImportFromCommerce(selectedProductIds)}
                  className="koji-saas-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowLeftRight className="w-3.5 h-3.5" />}
                  Copy &amp; Link ke Menu ({selectedProductIds.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
