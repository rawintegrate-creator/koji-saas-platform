import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  GripVertical,
  Lock,
  Navigation,
  ShieldCheck,
  Utensils,
  Workflow,
} from 'lucide-react';

type BuilderTabId = 'shift' | 'navigation' | 'form' | 'menu' | 'approval';

const BUILDER_TABS: { id: BuilderTabId; label: string; icon: React.ReactNode }[] = [
  { id: 'shift', label: 'Shift & Workflow Builder', icon: <Clock className="w-3.5 h-3.5" /> },
  { id: 'navigation', label: 'Navigation Builder', icon: <Navigation className="w-3.5 h-3.5" /> },
  { id: 'form', label: 'Dynamic Form Builder', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
  { id: 'menu', label: 'Dynamic Menu Builder', icon: <Utensils className="w-3.5 h-3.5" /> },
  { id: 'approval', label: 'Checklist & Approvals', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
];

export function DynamicBuildersSection() {
  const [tab, setTab] = useState<BuilderTabId>('shift');
  const [published, setPublished] = useState(false);

  const [shiftTasks, setShiftTasks] = useState([
    { id: 't1', title: 'Espresso Grinder & Calibration Check', shift: 'Shift 1 · Opening', core: false },
    { id: 't2', title: 'Cashier Opening Float Verification', shift: 'Shift 1 · Opening', core: true },
    { id: 't3', title: 'Mid-Shift Prep & Ice Bin Handover', shift: 'Shift 2 · Overlap', core: false },
    { id: 't4', title: 'Daily Stock Opname & Closing Reconciliation', shift: 'Shift 3 · Closing', core: true },
  ]);

  const [navItems, setNavItems] = useState([
    { id: 'n1', label: 'Executive Overview', routeKey: 'portal.owner', role: 'Owner / HQ' },
    { id: 'n2', label: 'POS & Order Queue', routeKey: 'pos.cashier', role: 'Outlet Staff' },
    { id: 'n3', label: 'Inventory & Warehouse', routeKey: 'inventory.management', role: 'Supply Team' },
    { id: 'n4', label: 'KOJI R&D Studio', routeKey: 'rnd.product_development', role: 'R&D Division' },
  ]);

  const moveItem = <T,>(list: T[], idx: number, dir: -1 | 1, setter: React.Dispatch<React.SetStateAction<T[]>>) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= list.length) return;
    const copy = [...list];
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    setter(copy);
    setPublished(false);
  };

  return (
    <section id="dynamic-builders" className="scroll-mt-24 py-20 sm:py-28 border-t border-[var(--km-border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="max-w-3xl mb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--km-brand)]">
            Configuration Without Code Forks
          </p>
          <h2 className="km-display text-3xl sm:text-4xl font-extrabold text-[var(--km-ink)] mt-2">
            Dynamic Business Builders governed by strict platform guardrails.
          </h2>
          <p className="text-sm sm:text-base text-[var(--km-ink-secondary)] mt-3 leading-relaxed">
            Adapt shifts, operational checklists, navigation trees, daily report forms, F&amp;B
            menus, and approval chains to your organization — with draft previews, versioned
            publishing, and backend entitlement enforcement.
          </p>
        </div>

        {/* Builder Mode Tabs */}
        <div className="flex flex-wrap gap-2 mb-8">
          {BUILDER_TABS.map((b) => {
            const active = tab === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setTab(b.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E85B19] border-[#E85B19] text-white'
                    : 'bg-[var(--km-surface)] border-[var(--km-border)] text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)]'
                }`}
              >
                {b.icon}
                <span>{b.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Configuration Stage */}
          <div className="lg:col-span-8 rounded-3xl km-surface p-6 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--km-border)]">
              <div>
                <p className="text-sm font-bold text-[var(--km-ink)]">
                  {BUILDER_TABS.find((b) => b.id === tab)?.label} — Interactive Configuration Preview
                </p>
                <p className="text-xs text-[var(--km-ink-muted)] mt-0.5">
                  Reorder items using accessible controls, review draft state, and preview versioned publication.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPublished(true)}
                className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl text-xs font-semibold km-btn-primary cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{published ? 'Draft Validated (v5 Ready)' : 'Validate & Preview Publish'}</span>
              </button>
            </div>

            {tab === 'shift' && (
              <div className="space-y-2.5">
                {shiftTasks.map((item, idx) => (
                  <motion.div
                    layout
                    key={item.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GripVertical className="w-4 h-4 text-[var(--km-ink-muted)] shrink-0" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--km-ink)]">
                            {item.title}
                          </span>
                          {item.core && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-[10px] font-semibold">
                              <Lock className="w-2.5 h-2.5" /> System-Core Protected
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--km-ink-muted)] mt-0.5">{item.shift}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveItem(shiftTasks, idx, -1, setShiftTasks)}
                        disabled={idx === 0}
                        aria-label={`Move ${item.title} up`}
                        className="w-8 h-8 rounded-lg border border-[var(--km-border)] bg-[var(--km-surface)] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(shiftTasks, idx, 1, setShiftTasks)}
                        disabled={idx === shiftTasks.length - 1}
                        aria-label={`Move ${item.title} down`}
                        className="w-8 h-8 rounded-lg border border-[var(--km-border)] bg-[var(--km-surface)] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}

            {tab === 'navigation' && (
              <div className="space-y-2.5">
                {navItems.map((item, idx) => (
                  <motion.div
                    layout
                    key={item.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GripVertical className="w-4 h-4 text-[var(--km-ink-muted)] shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-[var(--km-ink)]">{item.label}</p>
                        <p className="text-xs text-[var(--km-ink-muted)] font-mono">
                          Registry Key: {item.routeKey} · Visibility: {item.role}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveItem(navItems, idx, -1, setNavItems)}
                        disabled={idx === 0}
                        aria-label={`Move ${item.label} up`}
                        className="w-8 h-8 rounded-lg border border-[var(--km-border)] bg-[var(--km-surface)] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(navItems, idx, 1, setNavItems)}
                        disabled={idx === navItems.length - 1}
                        aria-label={`Move ${item.label} down`}
                        className="w-8 h-8 rounded-lg border border-[var(--km-border)] bg-[var(--km-surface)] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}

            {tab === 'form' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { label: 'Opening Cash Drawer Balance', type: 'Currency', rule: 'Required · Auditable' },
                  { label: 'Kitchen Hygiene Evidence', type: 'Photo Upload', rule: 'Private Signed Object Storage' },
                  { label: 'Wasted / Non-Sales Qty', type: 'Number + Reason', rule: 'Allow "None" · Links to Loss Log' },
                  { label: 'Shift Supervisor Handover', type: 'Signature + Timestamp', rule: 'Immutable Version Snapshot' },
                ].map((f) => (
                  <div key={f.label} className="p-4 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)]">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--km-brand)]">
                      {f.type}
                    </span>
                    <p className="text-sm font-semibold text-[var(--km-ink)] mt-1">{f.label}</p>
                    <p className="text-xs text-[var(--km-ink-secondary)] mt-1">{f.rule}</p>
                  </div>
                ))}
              </div>
            )}

            {tab === 'menu' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { title: 'Categories, Variants & Modifiers', desc: 'Min/max modifier groups, temperatures, sizes, add-ons, and combo substitutions.' },
                  { title: 'Outlet & Channel Price Rules', desc: 'Configure distinct dine-in, takeaway, storefront, and regional branch pricing.' },
                  { title: 'Time-Window Availability', desc: 'Automate breakfast, lunch, seasonal drops, and instant outlet sold-out flags.' },
                  { title: 'Strict Separation from App Nav', desc: 'F&B customer menus maintain separate models, permissions, and snapshots from Back Office navigation.' },
                ].map((m) => (
                  <div key={m.title} className="p-4 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)]">
                    <p className="text-sm font-semibold text-[var(--km-ink)]">{m.title}</p>
                    <p className="text-xs text-[var(--km-ink-secondary)] mt-1 leading-relaxed">{m.desc}</p>
                  </div>
                ))}
              </div>
            )}

            {tab === 'approval' && (
              <div className="space-y-3">
                {[
                  { step: '01 · Staff Submission', detail: 'Stock opname variance, purchase request, or R&D formula submitted with mandatory reason and evidence.' },
                  { step: '02 · Outlet / Division Review', detail: 'Manager or QA reviewer inspects structured diff, photos, or sensory scores within assigned scope.' },
                  { step: '03 · Segregation of Duties Gate', detail: 'Sensitive approvals (payroll runs, high-value POs, R&D production release) require authorized distinct approvers.' },
                ].map((a) => (
                  <div key={a.step} className="p-4 rounded-2xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] flex items-start gap-3">
                    <Workflow className="w-4 h-4 text-[var(--km-brand)] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-[var(--km-ink)]">{a.step}</p>
                      <p className="text-xs text-[var(--km-ink-secondary)] mt-1 leading-relaxed">{a.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Guardrails Card */}
          <div className="lg:col-span-4 rounded-3xl km-surface p-6 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>Entitlement &amp; Safety Boundaries</span>
            </div>
            <h3 className="km-display text-xl font-bold text-[var(--km-ink)]">
              Flexible for operators. Safe for auditors.
            </h3>
            <ul className="space-y-3 text-xs sm:text-sm text-[var(--km-ink-secondary)]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--km-brand)] shrink-0 mt-0.5" />
                <span><strong className="text-[var(--km-ink)]">Registered Route Registry:</strong> Tenants cannot inject arbitrary URLs, scripts, or unentitled modules.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--km-brand)] shrink-0 mt-0.5" />
                <span><strong className="text-[var(--km-ink)]">Historical Snapshot Integrity:</strong> Updating a shift or form template never alters past submitted reports.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--km-brand)] shrink-0 mt-0.5" />
                <span><strong className="text-[var(--km-ink)]">System-Core Protection:</strong> Mandatory closing and stock opname checkpoints require safe migration before removal.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[var(--km-brand)] shrink-0 mt-0.5" />
                <span><strong className="text-[var(--km-ink)]">Backend Authority:</strong> Hiding a sidebar item never substitutes for server-side RBAC checks.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
