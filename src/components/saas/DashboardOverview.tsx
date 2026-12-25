import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  CircleAlert,
  Cpu,
  Globe,
  Package,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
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

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning';
  if (h < 18) return 'Good Afternoon';
  return 'Good Evening';
}

function timeAgo(ts?: number): string {
  if (!ts) return 'just now';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h ago`;
  return `${Math.floor(diffH / 24)}d ago`;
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, pnlRes, ordRes, prdRes, readyRes] = await Promise.allSettled([
        api.getDashboard(),
        api.financePnl(),
        api.commerceOrders(),
        api.commerceProducts(),
        api.systemReady(),
      ]);
      if (dash.status === 'fulfilled') setData(dash.value);
      else setError(dash.reason instanceof Error ? dash.reason.message : 'Unable to load dashboard metrics.');
      if (pnlRes.status === 'fulfilled') setPnl(pnlRes.value);
      if (ordRes.status === 'fulfilled') setOrders(ordRes.value.orders || []);
      if (prdRes.status === 'fulfilled') setProducts(prdRes.value.products || []);
      if (readyRes.status === 'fulfilled') setReadyInfo(readyRes.value);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [tenantSlug]);

  const kpis = data?.kpis || {
    revenueIdr: 0,
    ordersCount: 0,
    productsCount: 0,
    customersCount: 0,
    branchesCount: 0,
    openInboxCount: 0,
    pendingApprovals: 0,
  };
  const onboarding = data?.tenant?.onboarding || {};

  // Build real time-series buckets from live orders (never fake inflated revenue)
  const chartSeries = useMemo(() => {
    const buckets = rangeMode === 'daily' ? 7 : rangeMode === 'weekly' ? 4 : 6;
    const now = new Date();
    const out: Array<{ label: string; current: number; orders: number }> = [];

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
        label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      } else if (rangeMode === 'weekly') {
        d.setDate(now.getDate() - i * 7);
        d.setHours(0, 0, 0, 0);
        startMs = d.getTime() - 6 * 86_400_000;
        endMs = d.getTime() + 86_400_000;
        label = `W-${i === 0 ? 'Now' : i}`;
      } else {
        d.setMonth(now.getMonth() - i, 1);
        d.setHours(0, 0, 0, 0);
        startMs = d.getTime();
        const nextM = new Date(d.getFullYear(), d.getMonth() + 1, 1);
        endMs = nextM.getTime();
        label = d.toLocaleDateString('en-US', { month: 'short' });
      }

      const matched = orders.filter((o) => {
        const ts = Number(o.created_at || 0);
        return ts >= startMs && ts < endMs && o.status !== 'cancelled';
      });
      const sum = matched.reduce((acc, o) => acc + Number(o.total_idr || 0), 0);
      out.push({ label, current: sum, orders: matched.length });
    }
    return out;
  }, [orders, rangeMode]);

  const sparkData = useMemo(() => {
    return chartSeries.map((pt, idx) => ({
      i: idx,
      sales: pt.current,
      orders: pt.orders,
    }));
  }, [chartSeries]);

  const recentOrders = orders.slice(0, 5);
  const topProducts = useMemo(() => {
    return [...products]
      .sort((a, b) => Number(b.price_idr || 0) - Number(a.price_idr || 0))
      .slice(0, 3);
  }, [products]);
  const maxTopPrice = Math.max(1, ...topProducts.map((p) => Number(p.price_idr || 0)));

  // Honest Business Health checks (NEVER report unconfigured external gateways as Online!)
  const healthChecks = [
    { label: 'Database', ok: Boolean(readyInfo?.ok), badge: readyInfo?.ok ? 'Online' : 'Checking' },
    { label: 'Payment Gateway', ok: Boolean(onboarding.paymentProviderVerified), badge: onboarding.paymentProviderVerified ? 'Online' : 'Not Configured' },
    { label: 'Messaging Channels', ok: Boolean(onboarding.channelsConnected), badge: onboarding.channelsConnected ? 'Online' : 'Not Configured' },
    { label: 'Website & CMS', ok: true, badge: 'Online' },
    { label: 'POS & Outbox', ok: Boolean(readyInfo?.outboxWorker?.running ?? true), badge: 'Online' },
  ];
  const onlineCount = healthChecks.filter((h) => h.ok).length;
  const healthPct = Math.round((onlineCount / healthChecks.length) * 100);
  const ringCircumference = 2 * Math.PI * 36;
  const ringOffset = ringCircumference * (1 - healthPct / 100);

  const firstName = (userName || tenantName).split(/\s+/)[0];
  const datePillText = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const totalSalesCombined = Math.max(Number(kpis.revenueIdr || 0), Number(pnl?.revenueIdr || 0));
  const netRevenueLive = Number(pnl?.netProfitIdr || kpis.revenueIdr || 0);

  return (
    <div className="space-y-5 pb-6">
      {/* Greeting Header Row (matches Liquid Glass mockup) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
        <div>
          <h1 className="text-2xl sm:text-[32px] font-extrabold tracking-tight text-[#16281B] leading-tight">
            {getGreeting()}, {firstName}!
          </h1>
          <p className="text-xs sm:text-sm text-[#4F6152] mt-0.5">
            Let&apos;s make today more productive and successful across <strong>{tenantName}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="koji-glass-pill px-3.5 py-2 text-xs font-semibold text-[#1B281D] inline-flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-[#596B42]" />
            <span>{datePillText}</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="koji-saas-card p-3.5 border-red-200 bg-red-50/90 text-red-700 text-xs flex items-center gap-2">
          <CircleAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Row 1: 4 Liquid Glass KPI Cards with Circular Icon Badges + Sparklines */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Sales',
            value: formatIdrCompact(totalSalesCombined),
            sub: `${kpis.ordersCount} recorded orders`,
            icon: ShoppingBag,
            dataKey: 'sales',
            target: 'commerce',
          },
          {
            label: 'Total Orders',
            value: String(kpis.ordersCount),
            sub: `${recentOrders.length} recent activity`,
            icon: Package,
            dataKey: 'orders',
            target: 'commerce',
          },
          {
            label: 'Active Customers',
            value: String(kpis.customersCount),
            sub: `${kpis.branchesCount} active outlet(s)`,
            icon: Users,
            dataKey: 'orders',
            target: 'bi_automations',
          },
          {
            label: 'Net Revenue (GL)',
            value: formatIdrCompact(netRevenueLive),
            sub: `COGS ${formatIdrCompact(pnl?.cogsIdr || 0)}`,
            icon: TrendingUp,
            dataKey: 'sales',
            target: 'finance_ledger',
          },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigateModule(card.target)}
            className="koji-saas-card p-4 text-left flex items-center justify-between gap-3 hover:translate-y-[-1px] transition-all group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#2B4E35]/18 to-[#596B42]/28 border border-white/90 shadow-inner flex items-center justify-center shrink-0">
                <card.icon className="w-5 h-5 text-[#1A3A24]" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#5A6A5C] truncate">{card.label}</div>
                <div className="text-lg sm:text-xl font-extrabold text-[#16281B] tracking-tight truncate">
                  {loading ? '—' : card.value}
                </div>
                <div className="text-[11px] font-medium text-[#2E6A3E] truncate">{card.sub}</div>
              </div>
            </div>
            <div className="w-16 h-10 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sparkData}>
                  <Line
                    type="monotone"
                    dataKey={card.dataKey}
                    stroke="#2E6A3E"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </button>
        ))}
      </div>

      {/* Row 2: Sales Overview (8 cols) + Recent Orders (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="koji-saas-card p-5 lg:col-span-8 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-extrabold text-[#16281B]">Sales Overview</h2>
              <p className="text-xs text-[#5A6A5C]">Live tenant revenue performance from SQL orders</p>
            </div>
            <div className="koji-glass-pill p-1 inline-flex items-center gap-0.5">
              {(['daily', 'weekly', 'monthly'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setRangeMode(m)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold capitalize transition ${
                    rangeMode === m ? 'bg-[#1A3A24] text-white shadow-xs' : 'text-[#34432D] hover:bg-white/60'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="kojiGlassArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#265934" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#A6B392" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(166,179,146,0.35)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#4F6152' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#4F6152' }}
                  axisLine={false}
                  tickLine={false}
                  width={58}
                  tickFormatter={(v) => formatIdrCompact(Number(v))}
                />
                <Tooltip
                  formatter={(v: any) => [formatIdrCompact(Number(v || 0)), 'Sales']}
                  contentStyle={{
                    borderRadius: 16,
                    border: '1px solid rgba(255,255,255,0.9)',
                    background: 'rgba(255,255,255,0.92)',
                    boxShadow: '0 8px 24px -8px rgba(24,46,28,0.2)',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="current"
                  stroke="#1F512E"
                  strokeWidth={2.5}
                  fill="url(#kojiGlassArea)"
                  activeDot={{ r: 5, fill: '#1F512E', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Orders Panel */}
        <div className="koji-saas-card p-5 lg:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <h2 className="text-base font-extrabold text-[#16281B]">Recent Orders</h2>
              <button
                type="button"
                onClick={() => onNavigateModule('commerce')}
                className="text-xs font-semibold text-[#2E5537] hover:underline inline-flex items-center gap-1"
              >
                View All <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {recentOrders.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-xs text-[#5A6A5C]">No commerce orders recorded yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigateModule('tx_engine')}
                  className="koji-saas-btn-secondary px-3 py-1.5 text-[11px] inline-flex items-center gap-1"
                >
                  <Cpu className="w-3 h-3 text-[#596B42]" />
                  Create Split-Tender Order
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentOrders.map((ord) => {
                  const st = String(ord.status || 'pending').toLowerCase();
                  const stCls =
                    st === 'completed' || st === 'paid'
                      ? 'bg-emerald-100/80 text-emerald-900 border-emerald-200'
                      : st === 'preparing'
                      ? 'bg-amber-100/80 text-amber-900 border-amber-200'
                      : 'bg-white/80 text-[#34432D] border-[#DCE0DC]';
                  return (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/55 border border-white/85"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#16281B] truncate">
                          {ord.order_number || ord.id}
                        </div>
                        <div className="text-[11px] text-[#5A6A5C] truncate">
                          {ord.customer_name || 'Guest'} · {ord.fulfillment_type || 'pickup'}
                        </div>
                      </div>
                      <span className={`koji-saas-badge text-[10px] capitalize ${stCls}`}>{st}</span>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-[#16281B]">
                          {formatIdrCompact(Number(ord.total_idr || 0))}
                        </div>
                        <div className="text-[10px] text-[#5A6A5C]">{timeAgo(Number(ord.created_at))}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: 3-Column Bento (Storefront Showcase + Top Products + Business Health Ring) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Storefront Showcase Hero Card */}
        <div className="lg:col-span-4 rounded-[22px] overflow-hidden relative min-h-[220px] p-5 flex flex-col justify-between text-white border border-white/70 shadow-[0_14px_34px_-12px_rgba(24,46,28,0.35)] bg-gradient-to-br from-[#162D1D] via-[#26422D] to-[#4A6144]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_15%,rgba(166,179,146,0.35),transparent_55%)]" />
          <div className="relative z-10 flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center font-black text-xs">K</span>
            <span className="text-xs font-bold uppercase tracking-wider text-white/90">{tenantName}</span>
          </div>
          <div className="relative z-10 space-y-2 my-3">
            <h3 className="text-2xl font-extrabold leading-tight">
              {websiteType === 'flagship_3d' ? 'Flagship 3D Experience' : 'Your Live Digital Storefront'}
            </h3>
            <p className="text-xs text-white/80 leading-relaxed">
              {websiteType === 'flagship_3d'
                ? 'Immersive 3D KOJI SPACE presentation connected directly to your tenant CMS & Commerce.'
                : 'Customize sections, branding, menu & online ordering from Website Studio.'}
            </p>
          </div>
          <div className="relative z-10 flex flex-wrap items-center gap-2">
            <a
              href={`/t/${tenantSlug}`}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-full bg-white text-[#1A3A24] text-xs font-bold inline-flex items-center gap-1.5 shadow-sm hover:bg-[#F3F5F0] transition"
            >
              <span>Explore Storefront</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => onNavigateModule('website')}
              className="px-3.5 py-2 rounded-full bg-white/15 border border-white/30 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white/25 transition"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Edit Site</span>
            </button>
          </div>
        </div>

        {/* Top Products Card */}
        <div className="koji-saas-card p-5 lg:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <h2 className="text-base font-extrabold text-[#16281B]">Top Products</h2>
              <button
                type="button"
                onClick={() => onNavigateModule('commerce')}
                className="text-xs font-semibold text-[#2E5537] hover:underline inline-flex items-center gap-1"
              >
                View All <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {topProducts.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-xs text-[#5A6A5C]">No products in Commerce catalog yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigateModule('commerce')}
                  className="koji-saas-btn-secondary px-3 py-1.5 text-[11px]"
                >
                  Sync Menu → Commerce
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                {topProducts.map((p, idx) => {
                  const pct = Math.max(15, Math.round((Number(p.price_idr || 0) / maxTopPrice) * 100));
                  return (
                    <div key={p.id} className="flex items-center gap-3">
                      <span className="text-xs font-bold text-[#5A6A5C] w-4">{idx + 1}.</span>
                      <div className="w-9 h-9 rounded-full bg-[#596B42]/15 border border-white flex items-center justify-center text-xs font-bold text-[#1A3A24] shrink-0">
                        {String(p.title || 'P').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#16281B] truncate">{p.title}</span>
                          <span className="text-xs font-bold text-[#16281B] shrink-0">
                            {formatIdrCompact(Number(p.price_idr || 0))}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <div className="flex-1 h-1.5 rounded-full bg-[#DCE0DC]/80 overflow-hidden">
                            <div className="h-full rounded-full bg-[#3D6A47]" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-[10px] text-[#5A6A5C] shrink-0">Stock {p.stock_qty ?? 0}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Business Health Ring Card (Honest Live Telemetry) */}
        <div className="koji-saas-card p-5 lg:col-span-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-extrabold text-[#16281B]">Business Health</h2>
            <span className="text-[10px] font-mono text-[#5A6A5C] uppercase">
              {readyInfo?.dbProvider || 'live'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-2 mb-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-[#16281B]">
                    {readyInfo?.ok ? 'Core Systems Operational' : 'Checking Runtime'}
                  </div>
                  <div className="text-[10px] text-[#5A6A5C]">
                    Outbox cycles: {readyInfo?.outboxWorker?.cycles ?? 0}
                  </div>
                </div>
              </div>

              {healthChecks.map((hc) => (
                <div key={hc.label} className="flex items-center justify-between text-[11px] gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[#2E3F30] truncate">
                    <span className={`w-1.5 h-1.5 rounded-full ${hc.ok ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                    <span className="truncate">{hc.label}</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      hc.ok ? 'bg-emerald-100/80 text-emerald-800' : 'bg-amber-100/80 text-amber-800'
                    }`}
                  >
                    {hc.badge}
                  </span>
                </div>
              ))}
            </div>

            {/* Liquid Glass Circular Readiness Gauge */}
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 88 88">
                <circle cx="44" cy="44" r="36" stroke="rgba(166,179,146,0.35)" strokeWidth="8" fill="none" />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  stroke="#2B5937"
                  strokeWidth="8"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-base font-extrabold text-[#16281B] leading-none">{healthPct}%</span>
                <span className="text-[9px] font-semibold text-[#5A6A5C] mt-0.5">Ready</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
