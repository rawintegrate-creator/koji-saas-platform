import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  CheckCircle2,
  ChefHat,
  Clock,
  FlaskConical,
  Layers,
  LayoutGrid,
  Monitor,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  Smartphone,
  Store,
  Tablet,
  Users,
} from 'lucide-react';
import type { DeviceExperienceId } from './marketingData';

type DeviceFormFactor = 'desktop' | 'tablet' | 'smartphone';

interface ExperienceTab {
  id: DeviceExperienceId;
  label: string;
  shortLabel: string;
  role: string;
  routeHint: string;
  icon: React.ReactNode;
}

const EXPERIENCE_TABS: ExperienceTab[] = [
  { id: 'backoffice', label: 'Tenant Back Office', shortLabel: 'Back Office', role: 'Tenant Owner / HQ', routeHint: '/workspace/overview', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  { id: 'pos', label: 'POS & Cashier', shortLabel: 'POS', role: 'Cashier Terminal', routeHint: '/pos/terminal-01', icon: <Store className="w-3.5 h-3.5" /> },
  { id: 'kds', label: 'Kitchen Display System', shortLabel: 'KDS', role: 'Kitchen & Bar Station', routeHint: '/kds/hot-pass', icon: <ChefHat className="w-3.5 h-3.5" /> },
  { id: 'rnd', label: 'KOJI R&D Studio', shortLabel: 'KOJI R&D', role: 'R&D Lead & QA', routeHint: '/rnd/studio', icon: <FlaskConical className="w-3.5 h-3.5" /> },
  { id: 'shift_builder', label: 'Dynamic Shift Builder', shortLabel: 'Shift Builder', role: 'Operations Manager', routeHint: '/workforce/shifts', icon: <Clock className="w-3.5 h-3.5" /> },
  { id: 'nav_form_builder', label: 'Navigation & Form Builder', shortLabel: 'Builders', role: 'Tenant Admin', routeHint: '/settings/builders', icon: <Sliders className="w-3.5 h-3.5" /> },
  { id: 'platform_control', label: 'Platform Control Center', shortLabel: 'Superadmin', role: 'RAW DIGITAL TECH Ops', routeHint: '/platform/control', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
  { id: 'inventory', label: 'Inventory Management', shortLabel: 'Inventory', role: 'Supply & Commissary', routeHint: '/inventory/ledger', icon: <Package className="w-3.5 h-3.5" /> },
  { id: 'analytics', label: 'Analytics & BI', shortLabel: 'Analytics', role: 'Owner & Finance', routeHint: '/analytics/executive', icon: <BarChart3 className="w-3.5 h-3.5" /> },
  { id: 'customer', label: 'Customer Experience', shortLabel: 'Customer', role: 'Guest Member', routeHint: '/storefront/member', icon: <ShoppingBag className="w-3.5 h-3.5" /> },
];

interface DeviceShowcaseSectionProps {
  selectedExperience: DeviceExperienceId;
  onSelectExperience: (exp: DeviceExperienceId) => void;
}

export function DeviceShowcaseSection({
  selectedExperience,
  onSelectExperience,
}: DeviceShowcaseSectionProps) {
  const [device, setDevice] = useState<DeviceFormFactor>('desktop');
  const [posItems, setPosItems] = useState<number>(3);
  const [kdsDone, setKdsDone] = useState<Record<string, boolean>>({});
  const [rndVersion, setRndVersion] = useState<'v2.3' | 'v2.4'>('v2.4');

  const activeMeta = EXPERIENCE_TABS.find((t) => t.id === selectedExperience) || EXPERIENCE_TABS[0];

  const renderScreenBody = () => {
    const isCompact = device === 'smartphone';
    const isTablet = device === 'tablet';

    switch (selectedExperience) {
      case 'pos':
        return (
          <div className={`grid gap-3 ${isCompact ? 'grid-cols-1' : 'grid-cols-12'}`}>
            <div className={isCompact ? 'space-y-2' : 'col-span-7 space-y-2.5'}>
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--km-ink-secondary)]">
                <span>Published Menu · Outlet 01</span>
                <span className="text-[var(--km-brand)]">Shift 1 Active</span>
              </div>
              <div className={`grid gap-2 ${isCompact ? 'grid-cols-2' : 'grid-cols-2'}`}>
                {[
                  { name: 'Single Origin Pour Over', tag: 'Bar', stock: 'Available' },
                  { name: 'Oat Milk Flat White', tag: 'Bar', stock: 'Available' },
                  { name: 'Smoked Salmon Tartine', tag: 'Kitchen', stock: 'Available' },
                  { name: 'Almond Croissant Batch', tag: 'Pastry', stock: '4 Left' },
                ].map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setPosItems((c) => c + 1)}
                    className="p-2.5 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] hover:border-[#E85B19] text-left transition-colors cursor-pointer"
                  >
                    <p className="text-[11px] font-semibold text-[var(--km-ink)] leading-snug">{item.name}</p>
                    <div className="flex items-center justify-between mt-1.5 text-[10px]">
                      <span className="text-[var(--km-ink-muted)]">{item.tag}</span>
                      <span className="text-[var(--km-brand)] font-semibold inline-flex items-center gap-0.5">
                        <Plus className="w-2.5 h-2.5" /> Add
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
            <div className={`${isCompact ? '' : 'col-span-5'} rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3 flex flex-col justify-between`}>
              <div>
                <div className="flex items-center justify-between pb-2 border-b border-[var(--km-border)]">
                  <span className="text-[11px] font-bold text-[var(--km-ink)]">Active Ticket · Table 07</span>
                  <span className="km-tabular text-[10px] px-2 py-0.5 rounded-full bg-[var(--km-brand-soft)] text-[var(--km-brand)] font-semibold">
                    {posItems} items
                  </span>
                </div>
                <div className="py-2.5 space-y-1.5 text-[11px] text-[var(--km-ink-secondary)]">
                  <div className="flex justify-between"><span>Modifier: Less Ice / Oat</span><span>Synced</span></div>
                  <div className="flex justify-between"><span>Split Bill Ready</span><span>2 Seats</span></div>
                  <div className="flex justify-between"><span>Idempotency Key</span><span className="font-mono text-[10px]">ORD-94A2</span></div>
                </div>
              </div>
              <div className="pt-2 border-t border-[var(--km-border)] flex items-center justify-between">
                <span className="text-[10px] text-[var(--km-ink-muted)]">Click items to test cart</span>
                <span className="px-2.5 py-1 rounded-lg bg-[#E85B19] text-white text-[10px] font-semibold">
                  Send to KDS
                </span>
              </div>
            </div>
          </div>
        );

      case 'kds':
        return (
          <div className={`grid gap-2.5 ${isCompact ? 'grid-cols-1' : isTablet ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {[
              { id: 'T-401', station: 'Espresso Bar', time: '02:18', items: ['2x Iced Oat Latte', '1x Cold Brew Citrus'] },
              { id: 'T-402', station: 'Hot Kitchen', time: '04:42', items: ['1x Truffle Scrambled Brioche', '1x Herb Chicken Bowl'] },
              { id: 'T-403', station: 'Expo Pass', time: '01:05', items: ['1x Sourdough Country Loaf', '2x Butter Croissant'] },
            ].map((ticket) => {
              const bumped = Boolean(kdsDone[ticket.id]);
              return (
                <div
                  key={ticket.id}
                  className={`rounded-xl border p-3 transition-all ${
                    bumped
                      ? 'bg-[var(--km-surface-subtle)] border-[var(--km-success)] opacity-75'
                      : 'bg-[var(--km-surface-subtle)] border-[var(--km-border)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--km-ink)]">{ticket.id}</span>
                    <span className="km-tabular text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--km-brand-soft)] text-[var(--km-brand)]">
                      {ticket.time}
                    </span>
                  </div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--km-ink-muted)] mt-1">
                    {ticket.station}
                  </p>
                  <ul className="mt-2 space-y-1 text-[11px] text-[var(--km-ink-secondary)]">
                    {ticket.items.map((line) => (
                      <li key={line}>• {line}</li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => setKdsDone((prev) => ({ ...prev, [ticket.id]: !prev[ticket.id] }))}
                    className="mt-3 w-full py-1.5 rounded-lg text-[10px] font-semibold border border-[var(--km-border-strong)] bg-[var(--km-surface)] hover:border-[#E85B19] text-[var(--km-ink)] cursor-pointer"
                  >
                    {bumped ? 'Marked Ready (Undo)' : 'Bump to Ready'}
                  </button>
                </div>
              );
            })}
          </div>
        );

      case 'rnd':
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--km-border)]">
              <div>
                <p className="text-xs font-bold text-[var(--km-ink)]">
                  Project RND-204 · Citrus Botanical Cold Foam
                </p>
                <p className="text-[10px] text-[var(--km-ink-muted)]">
                  Trade-Secret Workspace · Live Production Inventory Untouched
                </p>
              </div>
              <div className="flex items-center gap-1 bg-[var(--km-surface-subtle)] p-0.5 rounded-lg border border-[var(--km-border)]">
                {(['v2.3', 'v2.4'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setRndVersion(v)}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                      rndVersion === v ? 'bg-[#E85B19] text-white' : 'text-[var(--km-ink-secondary)]'
                    }`}
                  >
                    Formula {v}
                  </button>
                ))}
              </div>
            </div>
            <div className={`grid gap-2.5 ${isCompact ? 'grid-cols-1' : 'grid-cols-3'}`}>
              <div className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3">
                <p className="text-[10px] text-[var(--km-ink-muted)]">Sensory Scorecard</p>
                <p className="km-tabular text-base font-bold text-[var(--km-ink)] mt-0.5">
                  {rndVersion === 'v2.4' ? '4.8 / 5.0' : '4.2 / 5.0'}
                </p>
                <p className="text-[10px] text-[var(--km-ink-secondary)] mt-1">
                  Taste, aroma &amp; foam stability verified by 4 evaluators
                </p>
              </div>
              <div className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3">
                <p className="text-[10px] text-[var(--km-ink-muted)]">Simulated COGS Margin</p>
                <p className="km-tabular text-base font-bold text-[var(--km-brand)] mt-0.5">
                  {rndVersion === 'v2.4' ? '71.4% Target' : '66.8% Target'}
                </p>
                <p className="text-[10px] text-[var(--km-ink-secondary)] mt-1">
                  Timestamped supplier price snapshot (non-ledger)
                </p>
              </div>
              <div className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3">
                <p className="text-[10px] text-[var(--km-ink-muted)]">Release Gate Status</p>
                <p className="text-xs font-bold text-[var(--km-success)] mt-1 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {rndVersion === 'v2.4' ? 'QA & Cost Approved' : 'Superseded Draft'}
                </p>
                <p className="text-[10px] text-[var(--km-ink-secondary)] mt-1">
                  Allergen provenance: Citrus, Dairy (Reviewed)
                </p>
              </div>
            </div>
          </div>
        );

      case 'shift_builder':
        return (
          <div className={`grid gap-2.5 ${isCompact ? 'grid-cols-1' : 'grid-cols-3'}`}>
            {[
              { shift: 'Shift 1 · Opening', hours: '06:30–14:00', tasks: ['Espresso Dial-In', 'Opening Cash Verification', 'Sanitation Photo Check'] },
              { shift: 'Shift 2 · Peak Midday', hours: '12:00–19:30', tasks: ['Prep Restock Handover', 'Mid-Shift Stock Check', 'Queue SLA Monitoring'] },
              { shift: 'Shift 3 · Closing', hours: '16:30–23:00', tasks: ['Daily Stock Opname', 'Cashier Closing Audit', 'Deep Clean & Lock'] },
            ].map((col) => (
              <div key={col.shift} className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3 space-y-2">
                <div>
                  <p className="text-xs font-bold text-[var(--km-ink)]">{col.shift}</p>
                  <p className="km-tabular text-[10px] text-[var(--km-brand)] font-semibold">{col.hours}</p>
                </div>
                <div className="space-y-1.5">
                  {col.tasks.map((t) => (
                    <div key={t} className="px-2.5 py-1.5 rounded-lg bg-[var(--km-surface)] border border-[var(--km-border)] text-[11px] text-[var(--km-ink-secondary)]">
                      {t}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        );

      case 'nav_form_builder':
        return (
          <div className={`grid gap-3 ${isCompact ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <div className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3 space-y-2">
              <p className="text-xs font-bold text-[var(--km-ink)]">Registered Navigation Tree (v4)</p>
              {['Executive Overview (portal.owner)', 'Menu Catalog (menu.management)', 'Inventory Ledger (inventory.management)', 'KOJI R&D Studio (rnd.product_development)'].map((row) => (
                <div key={row} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--km-surface)] border border-[var(--km-border)] text-[11px]">
                  <span className="text-[var(--km-ink)] font-medium">{row}</span>
                  <span className="text-[10px] text-[var(--km-success)] font-semibold">Verified</span>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3 space-y-2">
              <p className="text-xs font-bold text-[var(--km-ink)]">Daily Report Form Schema (Snapshot)</p>
              {[
                { field: 'Opening Register Cash', type: 'Currency · Required' },
                { field: 'Bar Cleanliness Evidence', type: 'Photo · Private Storage' },
                { field: 'Equipment Maintenance Flag', type: 'Single Select · Optional' },
              ].map((f) => (
                <div key={f.field} className="px-2.5 py-1.5 rounded-lg bg-[var(--km-surface)] border border-[var(--km-border)]">
                  <p className="text-[11px] font-semibold text-[var(--km-ink)]">{f.field}</p>
                  <p className="text-[10px] text-[var(--km-ink-muted)]">{f.type}</p>
                </div>
              ))}
            </div>
          </div>
        );

      case 'platform_control':
        return (
          <div className="space-y-3">
            <div className={`grid gap-2.5 ${isCompact ? 'grid-cols-2' : 'grid-cols-4'}`}>
              {[
                { label: 'Canonical Catalog', val: '35 Modules' },
                { label: 'Isolation Model', val: 'Tenant RLS' },
                { label: 'Entitlement Order', val: 'Deterministic' },
                { label: 'Audit Pipeline', val: 'Append-Only' },
              ].map((m) => (
                <div key={m.label} className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-2.5">
                  <p className="text-[10px] text-[var(--km-ink-muted)]">{m.label}</p>
                  <p className="text-xs font-bold text-[var(--km-ink)] mt-0.5">{m.val}</p>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between font-semibold text-[var(--km-ink)]">
                <span>Provisioning Queue · Sample Tenant Entitlements</span>
                <span className="text-[10px] text-[var(--km-brand)]">Reason Required</span>
              </div>
              <p className="text-[var(--km-ink-secondary)]">
                Tenant A (Single Outlet): POS + Menu + Inventory granted via Starter track.
              </p>
              <p className="text-[var(--km-ink-secondary)]">
                Tenant B (Multi-Brand Group): + HQ Command + Payroll + KOJI R&amp;D Studio granted via Enterprise override.
              </p>
            </div>
          </div>
        );

      case 'inventory':
        return (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--km-ink)]">
              <span>Multi-Outlet Stock Ledger · Central &amp; Branch View</span>
              <span className="text-[10px] text-[var(--km-brand)]">Immutable Movements</span>
            </div>
            <div className="space-y-1.5">
              {[
                { item: 'Roasted Espresso Blend (kg)', branch: 'Central Warehouse', stock: '142.5 kg', state: 'Optimal' },
                { item: 'Barista Oat Milk (L)', branch: 'Downtown Outlet', stock: '18.0 L', state: 'Reorder Suggested' },
                { item: 'Cultured Butter Sheet (kg)', branch: 'Bakery Commissary', stock: '34.0 kg', state: 'Lot #B-291 · 12d' },
              ].map((row) => (
                <div key={row.item} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-[11px]">
                  <div>
                    <p className="font-semibold text-[var(--km-ink)]">{row.item}</p>
                    <p className="text-[10px] text-[var(--km-ink-muted)]">{row.branch}</p>
                  </div>
                  <div className="text-right">
                    <p className="km-tabular font-bold text-[var(--km-ink)]">{row.stock}</p>
                    <p className="text-[10px] font-semibold text-[var(--km-brand)]">{row.state}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'analytics':
        return (
          <div className="space-y-3">
            <div className={`grid gap-2.5 ${isCompact ? 'grid-cols-1' : 'grid-cols-3'}`}>
              {[
                { label: 'Channel Mix (Sample)', value: '62% Dine-In / 38% Direct', note: 'Cross-outlet consolidated' },
                { label: 'Theoretical vs Actual COGS', value: '1.1% Variance', note: 'Linked to released recipes' },
                { label: 'Labor Schedule Alignment', value: '96.4% On-Shift', note: 'Verified via attendance' },
              ].map((item) => (
                <div key={item.label} className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3">
                  <p className="text-[10px] text-[var(--km-ink-muted)]">{item.label}</p>
                  <p className="km-tabular text-sm font-bold text-[var(--km-ink)] mt-1">{item.value}</p>
                  <p className="text-[10px] text-[var(--km-ink-secondary)] mt-0.5">{item.note}</p>
                </div>
              ))}
            </div>
            {/* Clean SVG bar comparison chart */}
            <div className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--km-ink)] mb-2.5">
                <span>Outlet Performance Index (Illustrative Sample)</span>
                <span className="text-[10px] text-[var(--km-ink-muted)]">Freshness: Real-Time</span>
              </div>
              <div className="grid grid-cols-5 gap-2 items-end h-20 pt-2">
                {[
                  { label: 'North', h: '76%', active: true },
                  { label: 'Central', h: '92%', active: true },
                  { label: 'Harbor', h: '64%', active: false },
                  { label: 'East', h: '81%', active: false },
                  { label: 'Studio', h: '58%', active: false },
                ].map((bar) => (
                  <div key={bar.label} className="flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      className={`w-full max-w-[36px] rounded-t-md ${
                        bar.active ? 'bg-[#E85B19]' : 'bg-[#3478C6]/75'
                      }`}
                      style={{ height: bar.h }}
                    />
                    <span className="text-[10px] text-[var(--km-ink-muted)]">{bar.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 'customer':
        return (
          <div className={`grid gap-3 ${isCompact ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <div className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3 space-y-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--km-brand)]">
                White-Label Tenant Storefront
              </span>
              <p className="text-xs font-bold text-[var(--km-ink)]">Order Tracking · #ORD-4821</p>
              <div className="space-y-1.5 text-[11px] text-[var(--km-ink-secondary)]">
                <p className="text-[var(--km-success)] font-semibold">✓ Confirmed &amp; Sent to Bar Station</p>
                <p className="text-[var(--km-brand)] font-semibold">● Preparing Now (Live Status)</p>
                <p>○ Ready for Pickup Notification</p>
              </div>
            </div>
            <div className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3 space-y-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--km-ink-muted)]">
                Server-Verified Loyalty Wallet
              </span>
              <p className="km-tabular text-lg font-extrabold text-[var(--km-ink)]">1,240 Points</p>
              <p className="text-[11px] text-[var(--km-ink-secondary)]">
                Ledger-backed balance, active reward vouchers, saved delivery addresses, and explicit consent settings.
              </p>
            </div>
          </div>
        );

      case 'backoffice':
      default:
        return (
          <div className="space-y-3">
            <div className={`grid gap-2.5 ${isCompact ? 'grid-cols-2' : 'grid-cols-4'}`}>
              {[
                { label: 'Active Outlets', value: '8 Branches', delta: 'Multi-Brand' },
                { label: 'Open Approvals', value: '5 Pending', delta: 'PO & R&D' },
                { label: 'Shift Compliance', value: '98.2%', delta: 'Photo Audited' },
                { label: 'Active Modules', value: '24 Entitled', delta: 'Scale Track' },
              ].map((k) => (
                <div key={k.label} className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3">
                  <p className="text-[10px] text-[var(--km-ink-muted)]">{k.label}</p>
                  <p className="km-tabular text-sm font-bold text-[var(--km-ink)] mt-1">{k.value}</p>
                  <p className="text-[10px] font-semibold text-[var(--km-brand)] mt-0.5">{k.delta}</p>
                </div>
              ))}
            </div>
            <div className={`grid gap-2.5 ${isCompact ? 'grid-cols-1' : 'grid-cols-2'}`}>
              <div className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3 space-y-1.5">
                <p className="text-xs font-bold text-[var(--km-ink)]">HQ Governance Queue</p>
                <p className="text-[11px] text-[var(--km-ink-secondary)]">• Seasonal Beverage Menu v14 awaiting publication approval</p>
                <p className="text-[11px] text-[var(--km-ink-secondary)]">• Central Kitchen transfer #TR-088 verified by East Outlet</p>
              </div>
              <div className="rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-3 space-y-1.5">
                <p className="text-xs font-bold text-[var(--km-ink)]">Context &amp; Scope Guardrail</p>
                <p className="text-[11px] text-[var(--km-ink-secondary)]">
                  Tenant: Meridian Hospitality Group · Scope: All 8 Outlets · Backend RBAC Active
                </p>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <section id="device-showcase" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
              Multi-Device Operating Environment
            </p>
            <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
              Purpose-built interfaces across Desktop, Tablet, and Smartphone.
            </h2>
            <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] mt-3 leading-relaxed">
              KOJI never shrinks a desktop table onto a phone. Switch devices and modules below to
              inspect how every role works in its real operational context.
            </p>
          </div>

          {/* Mandatory Desktop / Tablet / Smartphone Selector */}
          <div
            role="tablist"
            aria-label="Select device form factor"
            className="inline-flex items-center p-1.5 rounded-2xl bg-[var(--km-surface)] border border-[var(--km-border)] shadow-sm self-start lg:self-auto"
          >
            {(
              [
                { id: 'desktop', label: 'Desktop', icon: <Monitor className="w-4 h-4" /> },
                { id: 'tablet', label: 'Tablet', icon: <Tablet className="w-4 h-4" /> },
                { id: 'smartphone', label: 'Smartphone', icon: <Smartphone className="w-4 h-4" /> },
              ] as const
            ).map((d) => {
              const active = device === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDevice(d.id)}
                  className={`relative inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="device-selector-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-[#E85B19]"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2">
                    {d.icon}
                    <span>{d.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 10 Product Experience Tabs */}
        <div className="flex flex-wrap gap-2 mb-8">
          {EXPERIENCE_TABS.map((tab) => {
            const active = tab.id === selectedExperience;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectExperience(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--km-brand-soft)] border-[var(--km-brand)] text-[var(--km-brand)] shadow-xs'
                    : 'bg-[var(--km-surface)] border-[var(--km-border)] text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)] hover:border-[var(--km-border-strong)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Animated Device Frame Stage */}
        <div className="rounded-3xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] p-4 sm:p-8 lg:p-10 flex flex-col items-center justify-center min-h-[460px] km-dot-grid relative overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${device}-${selectedExperience}`}
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className={`w-full transition-all ${
                device === 'desktop'
                  ? 'max-w-5xl'
                  : device === 'tablet'
                    ? 'max-w-2xl'
                    : 'max-w-[360px]'
              }`}
            >
              {/* Realistic Hardware Frame */}
              <div
                className={`bg-[var(--km-surface)] border-[var(--km-border-strong)] shadow-2xl overflow-hidden ${
                  device === 'smartphone'
                    ? 'rounded-[36px] border-[6px] border-[#181B1D]'
                    : device === 'tablet'
                      ? 'rounded-[28px] border-[5px] border-[#25292B]'
                      : 'rounded-2xl border'
                }`}
              >
                {/* Frame Top Bar */}
                {device === 'desktop' && (
                  <div className="flex items-center justify-between px-4 py-2.5 bg-[var(--km-surface-subtle)] border-b border-[var(--km-border)]">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#E85B19]/70" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--km-border-strong)]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--km-border-strong)]" />
                    </div>
                    <div className="px-3 py-1 rounded-lg bg-[var(--km-surface)] border border-[var(--km-border)] text-[11px] font-mono text-[var(--km-ink-muted)]">
                      workspace.koji.app{activeMeta.routeHint}
                    </div>
                    <span className="text-[11px] font-semibold text-[var(--km-ink-secondary)]">
                      {activeMeta.role}
                    </span>
                  </div>
                )}

                {device === 'tablet' && (
                  <div className="flex items-center justify-between px-5 py-2.5 bg-[var(--km-surface-subtle)] border-b border-[var(--km-border)]">
                    <span className="text-[11px] font-bold text-[var(--km-ink)]">
                      KOJI Tablet Workspace · {activeMeta.shortLabel}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--km-brand-soft)] text-[var(--km-brand)]">
                      Touch-Optimized 48px Targets
                    </span>
                  </div>
                )}

                {device === 'smartphone' && (
                  <div className="pt-2.5 pb-2 px-5 bg-[var(--km-surface-subtle)] border-b border-[var(--km-border)] flex flex-col items-center">
                    <div className="w-20 h-1.5 rounded-full bg-[#181B1D]/25 dark:bg-white/20 mb-2" />
                    <div className="w-full flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[var(--km-ink)]">{activeMeta.shortLabel}</span>
                      <span className="text-[10px] text-[var(--km-brand)] font-semibold">Mobile App View</span>
                    </div>
                  </div>
                )}

                {/* App Workspace Content */}
                <div className={`flex ${device === 'desktop' ? 'min-h-[320px]' : ''}`}>
                  {device === 'desktop' && (
                    <aside className="hidden md:flex w-48 shrink-0 flex-col justify-between p-3 bg-[var(--km-surface-subtle)]/70 border-r border-[var(--km-border)]">
                      <div className="space-y-1">
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--km-ink-muted)]">
                          Workspace Modules
                        </p>
                        {EXPERIENCE_TABS.slice(0, 6).map((nav) => (
                          <button
                            key={nav.id}
                            type="button"
                            onClick={() => onSelectExperience(nav.id)}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-left cursor-pointer ${
                              nav.id === selectedExperience
                                ? 'bg-[var(--km-brand-soft)] text-[var(--km-brand)] font-semibold'
                                : 'text-[var(--km-ink-secondary)] hover:bg-[var(--km-surface)]'
                            }`}
                          >
                            {nav.icon}
                            <span className="truncate">{nav.shortLabel}</span>
                          </button>
                        ))}
                      </div>
                      <div className="p-2 rounded-lg bg-[var(--km-surface)] border border-[var(--km-border)] text-[10px] text-[var(--km-ink-muted)]">
                        <Layers className="w-3.5 h-3.5 text-[var(--km-brand)] mb-1" />
                        Context: Sample Group
                      </div>
                    </aside>
                  )}

                  <div className="flex-1 p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[var(--km-ink)]">{activeMeta.label}</p>
                        <p className="text-[11px] text-[var(--km-ink-muted)]">
                          Persona: {activeMeta.role}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-[10px] font-semibold text-[var(--km-ink-secondary)]">
                        {device === 'desktop' ? 'Desktop Layout' : device === 'tablet' ? 'Tablet Split / Touch' : 'Mobile Task-First'}
                      </span>
                    </div>

                    {renderScreenBody()}
                  </div>
                </div>

                {/* Smartphone Bottom Navigation */}
                {device === 'smartphone' && (
                  <div className="grid grid-cols-4 border-t border-[var(--km-border)] bg-[var(--km-surface)] py-2 px-2 text-[10px] text-center">
                    {[
                      { id: 'backoffice' as const, label: 'Home', icon: <LayoutGrid className="w-3.5 h-3.5 mx-auto mb-0.5" /> },
                      { id: 'pos' as const, label: 'POS', icon: <Store className="w-3.5 h-3.5 mx-auto mb-0.5" /> },
                      { id: 'shift_builder' as const, label: 'Shifts', icon: <Users className="w-3.5 h-3.5 mx-auto mb-0.5" /> },
                      { id: 'rnd' as const, label: 'R&D', icon: <FlaskConical className="w-3.5 h-3.5 mx-auto mb-0.5" /> },
                    ].map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onSelectExperience(b.id)}
                        className={`py-1 rounded-lg cursor-pointer ${
                          selectedExperience === b.id ? 'text-[var(--km-brand)] font-bold' : 'text-[var(--km-ink-muted)]'
                        }`}
                      >
                        {b.icon}
                        {b.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>

          <p className="mt-5 text-xs font-medium text-[var(--km-ink-muted)] text-center">
            Illustrative Sample Data — Not a Live Customer Environment.
          </p>
        </div>
      </div>
    </section>
  );
}
