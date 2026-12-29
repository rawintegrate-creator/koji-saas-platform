import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  Globe2,
  Monitor,
  Plus,
  Truck,
  Tv,
  UtensilsCrossed,
} from 'lucide-react';
import { StorefrontTenantConfigSchema } from '../../../shared/schemas/kojiSchemas';
import {
  KojiTabsContent,
  KojiTabsList,
  KojiTabsRoot,
  KojiTabsTrigger,
} from '../../components/ui/KojiPrimitives';
import { SpotlightCard } from '../../components/ui/adopted/SpotlightCard';
import { AnimatedList } from '../../components/ui/adopted/AnimatedList';
import {
  createDispatch,
  fetchDigitalScreens,
  fetchDiningTables,
  fetchDispatches,
  fetchStorefrontConfig,
  saveStorefrontConfig,
  syncCustomerDisplay,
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

  const tablesQ = useQuery({ queryKey: ['ent-tables', tenantId], queryFn: () => fetchDiningTables(tenantId) });
  const dispatchQ = useQuery({ queryKey: ['ent-dispatch', tenantId], queryFn: () => fetchDispatches(tenantId) });
  const screensQ = useQuery({ queryKey: ['ent-screens', tenantId], queryFn: () => fetchDigitalScreens(tenantId) });
  const sfQ = useQuery({ queryKey: ['ent-sf', tenantId], queryFn: () => fetchStorefrontConfig(tenantId) });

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
          <KojiTabsTrigger value="storefront">Tenant Storefront &amp; Dual Display</KojiTabsTrigger>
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
      </KojiTabsRoot>
    </div>
  );
}
