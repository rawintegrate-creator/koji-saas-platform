import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  BarChart3,
  Briefcase,
  CheckCircle2,
  Download,
  FileText,
  Globe2,
  Landmark,
  Monitor,
  Plus,
  ShieldCheck,
  Truck,
  Tv,
  UtensilsCrossed,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StorefrontTenantConfigSchema } from '../../../shared/schemas/kojiSchemas';
import {
  KojiTabsContent,
  KojiTabsList,
  KojiTabsRoot,
  KojiTabsTrigger,
} from '../../components/ui/KojiPrimitives';
import { SpotlightCard } from '../../components/ui/adopted/SpotlightCard';
import { AnimatedList } from '../../components/ui/adopted/AnimatedList';
import { StorefrontBuilderPanel } from '../storefront/StorefrontBuilderPanel';
import { LiveChatInboxPanel } from '../storefront/LiveChatInboxPanel';
import {
  calculateRoyaltyStatement,
  createDispatch,
  createFranchiseAgreement,
  fetchDigitalScreens,
  fetchDiningTables,
  fetchDispatches,
  fetchFranchiseOverview,
  fetchHqBi,
  fetchInvestorOverview,
  fetchStorefrontConfig,
  publishInvestorDocument,
  saveStorefrontConfig,
  syncCustomerDisplay,
  updateRoyaltyStatus,
  upsertDiningTable,
  type DiningTableRecord,
} from '../../services/ecosystemService';

export function EnterpriseOperationsWorkspace({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState('tables');
  const [msg, setMsg] = useState<string | null>(null);

  const [newTableCode, setNewTableCode] = useState('');
  const [newTableZone, setNewTableZone] = useState('Indoor Main');
  const [newTableSeats, setNewTableSeats] = useState(4);

  const [dispOrder, setDispOrder] = useState('');
  const [dispZone, setDispZone] = useState('Zone A (0–3 km)');
  const [dispCourier, setDispCourier] = useState('');
  const [dispFee, setDispFee] = useState(12000);

  // HQ BI, Franchise & Investor state
  const [biRangeDays, setBiRangeDays] = useState(30);
  const [fraName, setFraName] = useState('');
  const [fraOutlet, setFraOutlet] = useState('');
  const [fraRate, setFraRate] = useState(5);
  const [fraFixed, setFraFixed] = useState(1500000);
  const [royPeriod, setRoyPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [royGross, setRoyGross] = useState(45000000);
  const [docTitle, setDocTitle] = useState('');
  const [docPeriod, setDocPeriod] = useState('2026-Q4');
  const [docSummary, setDocSummary] = useState('');

  const tablesQ = useQuery({ queryKey: ['ent-tables', tenantId], queryFn: () => fetchDiningTables(tenantId) });
  const dispatchQ = useQuery({ queryKey: ['ent-dispatch', tenantId], queryFn: () => fetchDispatches(tenantId) });
  const screensQ = useQuery({ queryKey: ['ent-screens', tenantId], queryFn: () => fetchDigitalScreens(tenantId) });
  const sfQ = useQuery({ queryKey: ['ent-sf', tenantId], queryFn: () => fetchStorefrontConfig(tenantId) });
  const biQ = useQuery({ queryKey: ['ent-hq-bi', tenantId, biRangeDays], queryFn: () => fetchHqBi(tenantId, biRangeDays) });
  const fraQ = useQuery({ queryKey: ['ent-franchise', tenantId], queryFn: () => fetchFranchiseOverview(tenantId) });
  const invQ = useQuery({ queryKey: ['ent-investor', tenantId], queryFn: () => fetchInvestorOverview(tenantId) });

  const sfForm = useForm({
    resolver: zodResolver(StorefrontTenantConfigSchema),
    defaultValues: {
      domain: '',
      brandName: '',
      primaryColor: '#E85B19',
      tagline: '',
      kioskEnabled: true,
      customerDisplayEnabled: true,
    },
  });

  useEffect(() => {
    if (sfQ.data?.config) {
      sfForm.reset({
        domain: sfQ.data.config.domain,
        brandName: sfQ.data.config.brandName,
        primaryColor: sfQ.data.config.primaryColor,
        tagline: sfQ.data.config.tagline,
        kioskEnabled: sfQ.data.config.kioskEnabled,
        customerDisplayEnabled: sfQ.data.config.customerDisplayEnabled,
      });
    }
  }, [sfQ.data, sfForm]);

  const upsertTableM = useMutation({
    mutationFn: (payload: Record<string, unknown>) => upsertDiningTable(payload, tenantId),
    onSuccess: () => {
      setNewTableCode('');
      setMsg('Table floor plan state updated.');
      qc.invalidateQueries({ queryKey: ['ent-tables', tenantId] });
    },
  });

  const createDispatchM = useMutation({
    mutationFn: () =>
      createDispatch({ orderRef: dispOrder, zone: dispZone, courierName: dispCourier, feeIdr: dispFee, status: 'assigned' }, tenantId),
    onSuccess: () => {
      setDispOrder('');
      setDispCourier('');
      setMsg('Delivery courier dispatched.');
      qc.invalidateQueries({ queryKey: ['ent-dispatch', tenantId] });
    },
  });

  const saveSfM = useMutation({
    mutationFn: (vals: Record<string, unknown>) => saveStorefrontConfig(vals, tenantId),
    onSuccess: () => {
      setMsg('Multi-tenant storefront identity & domain saved.');
      qc.invalidateQueries({ queryKey: ['ent-sf', tenantId] });
    },
  });

  const pushDisplayM = useMutation({
    mutationFn: () =>
      syncCustomerDisplay(
        {
          terminalId: 'POS-01',
          items: [
            { name: 'Single Origin Pour Over', qty: 1, priceIdr: 36000 },
            { name: 'Butter Croissant', qty: 2, priceIdr: 28000 },
          ],
          status: 'awaiting_payment',
        },
        tenantId
      ),
    onSuccess: () => setMsg('Broadcasted live cart state to Dual-Screen Customer Display (/display).'),
  });

  const addFranchiseM = useMutation({
    mutationFn: () =>
      createFranchiseAgreement(
        { franchiseeName: fraName, outletName: fraOutlet, brandName: 'Primary Brand', royaltyRatePct: fraRate, marketingFeePct: 1.5, fixedMonthlyFeeIdr: fraFixed },
        tenantId
      ),
    onSuccess: () => {
      setFraName('');
      setFraOutlet('');
      setMsg('Franchise agreement registered and versioned.');
      qc.invalidateQueries({ queryKey: ['ent-franchise', tenantId] });
    },
  });

  const calcRoyaltyM = useMutation({
    mutationFn: (agreementId: string) =>
      calculateRoyaltyStatement({ agreementId, periodKey: royPeriod, grossRevenueIdr: royGross }, tenantId),
    onSuccess: (r) => {
      setMsg(r.duplicate ? `Statement ${r.statement.id} already issued for ${royPeriod}.` : `Calculated royalty statement ${r.statement.id} (Rp ${r.statement.totalDueIdr.toLocaleString('id-ID')}).`);
      qc.invalidateQueries({ queryKey: ['ent-franchise', tenantId] });
    },
  });

  const payRoyaltyM = useMutation({
    mutationFn: (id: string) => updateRoyaltyStatus(id, 'paid', tenantId),
    onSuccess: () => {
      setMsg('Royalty statement marked paid and audited.');
      qc.invalidateQueries({ queryKey: ['ent-franchise', tenantId] });
    },
  });

  const publishDocM = useMutation({
    mutationFn: () =>
      publishInvestorDocument(
        { title: docTitle, category: 'financial_summary', periodLabel: docPeriod, summary: docSummary, expiryDays: 30 },
        tenantId
      ),
    onSuccess: () => {
      setDocTitle('');
      setDocSummary('');
      setMsg('Curated PII-safe investor document published with 30-day expiring share token.');
      qc.invalidateQueries({ queryKey: ['ent-investor', tenantId] });
    },
  });

  const exportBiCsv = () => {
    const bi = biQ.data?.bi;
    if (!bi) return;
    const rows = [
      ['Branch', 'Revenue_IDR', 'Paid_Orders', 'AOV_IDR'],
      ...bi.branchComparison.map((b) => [b.branchId, String(b.revenueIdr), String(b.orderCount), String(b.aovIdr)]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `koji-hq-bi-${tenantId}-${biRangeDays}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cycleStatus = (t: DiningTableRecord) => {
    const order: DiningTableRecord['status'][] = ['available', 'occupied', 'reserved', 'cleaning'];
    const next = order[(order.indexOf(t.status) + 1) % order.length];
    upsertTableM.mutate({ id: t.id, code: t.code, zone: t.zone, seats: t.seats, status: next });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-[#181B1D]">Enterprise Operations &amp; Multi-Tenant Channels</h2>
        <p className="text-xs text-[#52585D] mt-0.5">
          Table floor plan, delivery dispatch, digital screens, multi-tenant storefront branding &amp; dual-screen display sync.
        </p>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-[#ECFDF3] border border-[#16834A]/30 text-xs text-[#16834A] font-semibold flex items-center justify-between">
          <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="underline text-[11px] cursor-pointer">Dismiss</button>
        </div>
      )}

      <KojiTabsRoot value={tab} onValueChange={setTab} className="space-y-4">
        <KojiTabsList>
          <KojiTabsTrigger value="tables">Table Management</KojiTabsTrigger>
          <KojiTabsTrigger value="dispatch">Delivery &amp; Dispatch</KojiTabsTrigger>
          <KojiTabsTrigger value="screens">Digital Screens</KojiTabsTrigger>
          <KojiTabsTrigger value="storefront">Storefront &amp; Display</KojiTabsTrigger>
          <KojiTabsTrigger value="builder">Storefront Builder</KojiTabsTrigger>
          <KojiTabsTrigger value="chat-inbox">Live Chat Inbox</KojiTabsTrigger>
          <KojiTabsTrigger value="hq-bi">HQ Multi-Outlet BI</KojiTabsTrigger>
          <KojiTabsTrigger value="franchise">Franchise Royalty</KojiTabsTrigger>
          <KojiTabsTrigger value="investor">Investor Portal</KojiTabsTrigger>
        </KojiTabsList>

        <KojiTabsContent value="tables" className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newTableCode.trim()) upsertTableM.mutate({ code: newTableCode.trim(), zone: newTableZone, seats: newTableSeats, status: 'available' });
            }}
            className="bg-white border border-[#DFE3DB] rounded-2xl p-4 flex flex-wrap gap-2 items-center"
          >
            <input value={newTableCode} onChange={(e) => setNewTableCode(e.target.value)} placeholder="Table code (e.g. T-05)" className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
            <input value={newTableZone} onChange={(e) => setNewTableZone(e.target.value)} placeholder="Zone" className="h-9 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
            <input type="number" min={1} value={newTableSeats} onChange={(e) => setNewTableSeats(Number(e.target.value))} className="w-20 h-9 px-2.5 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
            <button type="submit" className="px-4 h-9 rounded-xl bg-[#E85B19] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Add Table
            </button>
          </form>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            {(tablesQ.data?.tables || []).map((t) => (
              <SpotlightCard key={t.id} className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-base font-extrabold text-[#181B1D] flex items-center gap-1.5">
                    <UtensilsCrossed className="w-4 h-4 text-[#E85B19]" /> {t.code}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    t.status === 'available' ? 'bg-[#ECFDF3] text-[#16834A]' :
                    t.status === 'occupied' ? 'bg-[#FFF1E8] text-[#CE480F]' :
                    t.status === 'reserved' ? 'bg-[#EEF5FF] text-[#1769AA]' : 'bg-[#F0F1F3] text-[#64676D]'
                  }`}>{t.status}</span>
                </div>
                <p className="text-xs text-[#64676D] mt-1">{t.zone} · {t.seats} seats</p>
                <button type="button" onClick={() => cycleStatus(t)} className="mt-3 w-full h-8 rounded-lg border border-[#DFE3DB] hover:border-[#E85B19] text-[11px] font-semibold cursor-pointer">
                  Cycle Status
                </button>
              </SpotlightCard>
            ))}
          </div>
        </KojiTabsContent>

        <KojiTabsContent value="dispatch" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (dispOrder.trim() && dispCourier.trim()) createDispatchM.mutate();
            }}
            className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3"
          >
            <h3 className="text-sm font-bold flex items-center gap-2"><Truck className="w-4 h-4 text-[#E85B19]" /> Assign Courier Dispatch</h3>
            <input required value={dispOrder} onChange={(e) => setDispOrder(e.target.value)} placeholder="Order Ref (e.g. ORD-9041)" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
            <input required value={dispZone} onChange={(e) => setDispZone(e.target.value)} placeholder="Delivery Zone" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
            <input required value={dispCourier} onChange={(e) => setDispCourier(e.target.value)} placeholder="Courier Name" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
            <input type="number" value={dispFee} onChange={(e) => setDispFee(Number(e.target.value))} placeholder="Delivery Fee (IDR)" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
            <button type="submit" className="w-full h-10 rounded-xl bg-[#E85B19] text-white text-xs font-semibold cursor-pointer">Dispatch Order</button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold">Active Dispatch Board</h3>
            <AnimatedList
              items={dispatchQ.data?.dispatches || []}
              getKey={(d) => d.id}
              renderItem={(d) => (
                <div className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-[#181B1D]">{d.orderRef} · {d.courierName}</p>
                    <p className="text-[11px] text-[#64676D]">{d.zone} · Rp {d.feeIdr.toLocaleString('id-ID')}</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF1E8] text-[#CE480F] text-[10px] font-bold uppercase">{d.status.replace('_', ' ')}</span>
                </div>
              )}
            />
          </div>
        </KojiTabsContent>

        <KojiTabsContent value="screens" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(screensQ.data?.screens || []).map((sc) => (
            <SpotlightCard key={sc.id} className="p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[#181B1D] flex items-center gap-2"><Tv className="w-4 h-4 text-[#E85B19]" /> {sc.name}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sc.online ? 'bg-[#ECFDF3] text-[#16834A]' : 'bg-red-50 text-red-700'}`}>
                  {sc.online ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>
              <p className="text-xs text-[#52585D]">Outlet: {sc.outlet} · Type: {sc.type.replace('_', ' ')}</p>
              <p className="text-xs text-[#64676D]">Active Playlist: <strong>{sc.playlistName}</strong></p>
            </SpotlightCard>
          ))}
        </KojiTabsContent>

        <KojiTabsContent value="storefront" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={sfForm.handleSubmit((vals) => saveSfM.mutate(vals))} className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2"><Globe2 className="w-4 h-4 text-[#E85B19]" /> Multi-Tenant Storefront &amp; Domain Configuration</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold">Custom Domain / Subdomain</label>
                <input {...sfForm.register('domain')} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs mt-1" />
              </div>
              <div>
                <label className="text-[11px] font-bold">Tenant Brand Name</label>
                <input {...sfForm.register('brandName')} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold">Primary Accent Hex</label>
                <input {...sfForm.register('primaryColor')} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs font-mono mt-1" />
              </div>
              <div>
                <label className="text-[11px] font-bold">Tagline</label>
                <input {...sfForm.register('tagline')} className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs mt-1" />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-xs pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" {...sfForm.register('kioskEnabled')} className="accent-[#E85B19]" /> Enable Self-Ordering Kiosk (/kiosk)</label>
              <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" {...sfForm.register('customerDisplayEnabled')} className="accent-[#E85B19]" /> Enable Dual-Screen Display (/display)</label>
            </div>
            <button type="submit" disabled={saveSfM.isPending} className="px-5 h-10 rounded-xl bg-[#E85B19] text-white text-xs font-semibold cursor-pointer">
              Save Storefront Configuration
            </button>
          </form>

          <div className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold flex items-center gap-2"><Monitor className="w-4 h-4 text-[#E85B19]" /> Dual-Screen POS → Customer Display Sync</h3>
            <p className="text-xs text-[#52585D]">
              Push live cart items over KOJI’s tenant-scoped SSE stream to any mounted Customer Display screen at <code>/display</code>.
            </p>
            <button type="button" onClick={() => pushDisplayM.mutate()} className="w-full h-10 rounded-xl bg-[#181B1D] text-white text-xs font-semibold cursor-pointer">
              Broadcast Sample Cart to /display
            </button>
          </div>
        </KojiTabsContent>

        {/* 2D MULTI-SECTION STOREFRONT BUILDER & PUBLIC COMMERCE */}
        <KojiTabsContent value="builder" className="space-y-4">
          <StorefrontBuilderPanel tenantId={tenantId} />
        </KojiTabsContent>

        <KojiTabsContent value="chat-inbox" className="space-y-4">
          <LiveChatInboxPanel tenantId={tenantId} />
        </KojiTabsContent>

        {/* HQ MULTI-OUTLET COMPARATIVE BI (REAL AGGREGATED DATA ONLY) */}
        <KojiTabsContent value="hq-bi" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#181B1D] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#E85B19]" /> HQ Multi-Outlet Business Intelligence
              </h3>
              <p className="text-xs text-[#64676D]">
                Aggregated directly from persisted orders, cashbook, catalog stock, and staff records (zero invented metrics).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select value={biRangeDays} onChange={(e) => setBiRangeDays(Number(e.target.value))} className="h-9 px-3 rounded-xl border border-[#DFE3DB] bg-white text-xs font-semibold">
                <option value={7}>Last 7 Days</option>
                <option value={30}>Last 30 Days</option>
                <option value={90}>Last 90 Days</option>
              </select>
              <button type="button" onClick={exportBiCsv} className="px-3.5 h-9 rounded-xl border border-[#DFE3DB] bg-white hover:border-[#E85B19] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">Gross Revenue ({biRangeDays}d)</p>
              <p className="text-xl font-extrabold tabular-nums mt-1">Rp {(biQ.data?.bi.kpis.grossRevenueIdr ?? 0).toLocaleString('id-ID')}</p>
              <p className="text-[11px] text-[#64676D] mt-0.5">{biQ.data?.bi.kpis.paidOrderCount ?? 0} paid / {biQ.data?.bi.kpis.totalOrderCount ?? 0} total orders</p>
            </SpotlightCard>
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">Average Order Value</p>
              <p className="text-xl font-extrabold tabular-nums mt-1">Rp {(biQ.data?.bi.kpis.averageOrderValueIdr ?? 0).toLocaleString('id-ID')}</p>
            </SpotlightCard>
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">Net Operating Surplus</p>
              <p className="text-xl font-extrabold tabular-nums mt-1 text-[#16834A]">Rp {(biQ.data?.bi.kpis.netOperatingSurplusIdr ?? 0).toLocaleString('id-ID')}</p>
              <p className="text-[11px] text-[#64676D] mt-0.5">Expenses: Rp {(biQ.data?.bi.kpis.totalExpensesIdr ?? 0).toLocaleString('id-ID')}</p>
            </SpotlightCard>
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">Inventory &amp; Workforce</p>
              <p className="text-xl font-extrabold tabular-nums mt-1">{biQ.data?.bi.kpis.activeStaffCount ?? 0} active staff</p>
              <p className="text-[11px] text-[#A96500] mt-0.5">{biQ.data?.bi.kpis.lowStockItemCount ?? 0} low-stock SKU alerts</p>
            </SpotlightCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
              <h4 className="text-xs font-bold uppercase text-[#64676D]">Branch Revenue Comparison (IDR)</h4>
              <div className="h-[230px] w-full">
                {(biQ.data?.bi.branchComparison.length ?? 0) > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={biQ.data?.bi.branchComparison || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EDF0F4" />
                      <XAxis dataKey="branchId" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="revenueIdr" fill="#E85B19" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-[#64676D]">
                    No paid branch transactions recorded in the last {biRangeDays} days.
                  </div>
                )}
              </div>
            </div>
            <div className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-2.5">
              <h4 className="text-xs font-bold uppercase text-[#64676D]">Top Performing Products</h4>
              {(biQ.data?.bi.topProducts || []).map((p) => (
                <div key={p.name} className="p-2.5 rounded-xl bg-[#F7F6F2] flex items-center justify-between text-xs">
                  <span className="font-semibold truncate">{p.name} ({p.qty}x)</span>
                  <span className="tabular-nums font-bold">Rp {p.revenueIdr.toLocaleString('id-ID')}</span>
                </div>
              ))}
              {(biQ.data?.bi.topProducts.length ?? 0) === 0 && (
                <p className="text-xs text-[#64676D] py-8 text-center">Paid POS/Kiosk sales will appear here automatically.</p>
              )}
            </div>
          </div>
        </KojiTabsContent>

        {/* FRANCHISE ROYALTY PORTAL */}
        <KojiTabsContent value="franchise" className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">Active Franchise Outlets</p>
              <p className="text-2xl font-extrabold tabular-nums mt-1">{fraQ.data?.summary.activeOutlets ?? 0}</p>
            </SpotlightCard>
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">Avg SOP Compliance</p>
              <p className="text-2xl font-extrabold tabular-nums mt-1 text-[#16834A]">{fraQ.data?.summary.avgComplianceScore ?? 0}%</p>
            </SpotlightCard>
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">Outstanding Royalty</p>
              <p className="text-xl font-extrabold tabular-nums mt-1 text-[#E85B19]">Rp {(fraQ.data?.summary.outstandingRoyaltyIdr ?? 0).toLocaleString('id-ID')}</p>
            </SpotlightCard>
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">Collected Royalty</p>
              <p className="text-xl font-extrabold tabular-nums mt-1 text-[#16834A]">Rp {(fraQ.data?.summary.collectedRoyaltyIdr ?? 0).toLocaleString('id-ID')}</p>
            </SpotlightCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (fraName.trim() && fraOutlet.trim()) addFranchiseM.mutate();
              }}
              className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3"
            >
              <h3 className="text-sm font-bold flex items-center gap-2"><Landmark className="w-4 h-4 text-[#E85B19]" /> Register Franchise Agreement</h3>
              <input required value={fraName} onChange={(e) => setFraName(e.target.value)} placeholder="Franchisee Legal Entity" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
              <input required value={fraOutlet} onChange={(e) => setFraOutlet(e.target.value)} placeholder="Franchise Outlet Name" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
              <div className="grid grid-cols-2 gap-2.5">
                <input type="number" step="0.5" min={0} max={50} value={fraRate} onChange={(e) => setFraRate(Number(e.target.value))} placeholder="Royalty %" className="h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
                <input type="number" min={0} value={fraFixed} onChange={(e) => setFraFixed(Number(e.target.value))} placeholder="Fixed Fee IDR" className="h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs tabular-nums" />
              </div>
              <button type="submit" className="w-full h-10 rounded-xl bg-[#E85B19] text-white text-xs font-semibold cursor-pointer">Save Agreement</button>

              <div className="pt-4 border-t border-[#EDF0F4] space-y-2 text-xs">
                <p className="font-bold text-[#64676D] uppercase text-[11px]">Deterministic Royalty Calculator</p>
                <div className="grid grid-cols-2 gap-2">
                  <input value={royPeriod} onChange={(e) => setRoyPeriod(e.target.value)} placeholder="YYYY-MM" className="h-9 px-3 rounded-xl border border-[#DFE3DB]" />
                  <input type="number" min={0} value={royGross} onChange={(e) => setRoyGross(Number(e.target.value))} placeholder="Period Gross Rev IDR" className="h-9 px-3 rounded-xl border border-[#DFE3DB] tabular-nums" />
                </div>
                {(fraQ.data?.agreements || []).map((ag) => (
                  <div key={ag.id} className="p-3 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">{ag.franchiseeName}</p>
                      <p className="text-[11px] text-[#64676D]">{ag.outletName} · {ag.royaltyRatePct}% + {ag.marketingFeePct}% mkt · Compliance {ag.complianceScore}%</p>
                    </div>
                    <button type="button" onClick={() => calcRoyaltyM.mutate(ag.id)} className="px-2.5 h-8 rounded-lg bg-[#181B1D] text-white text-[11px] font-semibold shrink-0 cursor-pointer">
                      Calculate
                    </button>
                  </div>
                ))}
              </div>
            </form>

            <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold">Royalty Statements ({fraQ.data?.statements.length ?? 0})</h3>
              <div className="space-y-2.5">
                {(fraQ.data?.statements || []).map((st) => (
                  <div key={st.id} className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold">{st.id} · {st.franchiseeName} ({st.periodKey})</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${st.status === 'paid' ? 'bg-[#ECFDF3] text-[#16834A]' : 'bg-[#FFF1E8] text-[#CE480F]'}`}>{st.status}</span>
                    </div>
                    <p className="text-[11px] text-[#52585D] tabular-nums">
                      Gross: Rp {st.grossRevenueIdr.toLocaleString('id-ID')} → Royalty ({st.royaltyRatePct}%): Rp {st.royaltyFeeIdr.toLocaleString('id-ID')} + Mkt: Rp {st.marketingFeeIdr.toLocaleString('id-ID')} + Fixed: Rp {st.fixedFeeIdr.toLocaleString('id-ID')} = <strong>Rp {st.totalDueIdr.toLocaleString('id-ID')}</strong>
                    </p>
                    {st.status !== 'paid' && (
                      <button type="button" onClick={() => payRoyaltyM.mutate(st.id)} className="px-3 h-7 rounded-lg bg-[#16834A] text-white text-[11px] font-semibold cursor-pointer">
                        Mark Paid
                      </button>
                    )}
                  </div>
                ))}
                {(fraQ.data?.statements.length ?? 0) === 0 && (
                  <p className="text-xs text-[#64676D] py-10 text-center">Click "Calculate" on a franchise agreement to issue a versioned period royalty statement.</p>
                )}
              </div>
            </div>
          </div>
        </KojiTabsContent>

        {/* INVESTOR PORTAL (STRICTLY PII-SAFE) */}
        <KojiTabsContent value="investor" className="space-y-5">
          <div className="p-4 rounded-2xl bg-[#ECFDF3] border border-[#16834A]/30 text-xs text-[#16834A] font-semibold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            PII-Safe Investor Governance Active — Zero customer contact details or employee payroll PII are exposed on this surface. Access is audited.
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">30-Day Revenue</p>
              <p className="text-xl font-extrabold tabular-nums mt-1">Rp {(invQ.data?.overview.financialSummary.grossRevenueIdr ?? 0).toLocaleString('id-ID')}</p>
            </SpotlightCard>
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">Operating Surplus</p>
              <p className="text-xl font-extrabold tabular-nums mt-1 text-[#16834A]">Rp {(invQ.data?.overview.financialSummary.netOperatingSurplusIdr ?? 0).toLocaleString('id-ID')}</p>
            </SpotlightCard>
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">Active Outlets</p>
              <p className="text-2xl font-extrabold tabular-nums mt-1">{invQ.data?.overview.tenant?.outlets ?? 1}</p>
            </SpotlightCard>
            <SpotlightCard className="p-4">
              <p className="text-[11px] font-bold uppercase text-[#64676D]">Active Modules</p>
              <p className="text-2xl font-extrabold tabular-nums mt-1">{invQ.data?.overview.activeModuleCount ?? 0}</p>
            </SpotlightCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-2"><FileText className="w-4 h-4 text-[#E85B19]" /> Curated Document Repository (Expiring Share Links)</h3>
              <div className="space-y-2.5">
                {(invQ.data?.overview.documents || []).map((doc) => (
                  <div key={doc.id} className="p-3.5 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#181B1D]">{doc.title}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#DFE3DB] text-[10px] font-bold">{doc.periodLabel}</span>
                    </div>
                    <p className="text-[11px] text-[#52585D]">{doc.summary}</p>
                    <p className="font-mono text-[10px] text-[#64676D]">
                      Token: {doc.shareToken.slice(0, 12)}… · Expires: {doc.expiresAt.slice(0, 10)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (docTitle.trim() && docSummary.trim()) publishDocM.mutate();
              }}
              className="lg:col-span-5 bg-white border border-[#DFE3DB] rounded-2xl p-5 space-y-3"
            >
              <h3 className="text-sm font-bold flex items-center gap-2"><Briefcase className="w-4 h-4 text-[#E85B19]" /> Publish Investor Pack</h3>
              <input required value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Document Title (e.g. Q4 Board Pack)" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
              <input required value={docPeriod} onChange={(e) => setDocPeriod(e.target.value)} placeholder="Period (e.g. 2026-Q4)" className="w-full h-10 px-3 rounded-xl border border-[#DFE3DB] text-xs" />
              <textarea required rows={3} value={docSummary} onChange={(e) => setDocSummary(e.target.value)} placeholder="Curated executive summary (no PII)..." className="w-full p-3 rounded-xl border border-[#DFE3DB] text-xs" />
              <button type="submit" disabled={publishDocM.isPending} className="w-full h-10 rounded-xl bg-[#E85B19] text-white text-xs font-semibold cursor-pointer">
                Publish with 30-Day Expiring Link
              </button>
            </form>
          </div>
        </KojiTabsContent>
      </KojiTabsRoot>
    </div>
  );
}
