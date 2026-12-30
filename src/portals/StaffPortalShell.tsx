import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  CheckSquare,
  ChefHat,
  Clock,
  Loader2,
  LogOut,
  Package,
  Smartphone,
  Store,
} from 'lucide-react';
import { KojiSaasWordmark } from '../components/shared/KojiBrand';
import { KojiThemeSwitch } from '../components/ui/KojiThemeSwitch';
import { useMarketingTheme } from '../components/marketing/MarketingThemeContext';
import {
  KojiTabsContent,
  KojiTabsList,
  KojiTabsRoot,
  KojiTabsTrigger,
} from '../components/ui/KojiPrimitives';
import { AnimatedList } from '../components/ui/adopted/AnimatedList';
import { usePortalSession } from '../context/PortalSessionContext';
import { createPhotoReport, fetchRosterEvents } from '../services/ecosystemService';

const DEFAULT_MOBILE_TASKS = [
  { templateId: 'mob-1', title: 'Sanitize espresso bar, counters & utensils', areaId: 'bar', checked: false },
  { templateId: 'mob-2', title: 'Verify chiller temperature (2–4°C) & milk stock', areaId: 'bar', checked: false },
  { templateId: 'mob-3', title: 'Test POS terminal, receipt roll & Customer Display', areaId: 'kasir', checked: false },
  { templateId: 'mob-4', title: 'Inspect dining floor, tables & restroom hygiene', areaId: 'indoor', checked: false },
];

export default function StaffPortalShell() {
  const qc = useQueryClient();
  const { context, activeTenantId, loading, signOut, navigatePortal } = usePortalSession();
  const { isDark } = useMarketingTheme();
  const [activeTab, setActiveTab] = useState('today');
  const [photoSummary, setPhotoSummary] = useState('');
  const [photoCategory, setPhotoCategory] = useState<'opening_inspection' | 'closing_inspection' | 'hygiene_audit' | 'maintenance'>('opening_inspection');
  const [photoSent, setPhotoSent] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [checklistItems, setChecklistItems] = useState(DEFAULT_MOBILE_TASKS);
  const [shiftType, setShiftType] = useState<'opening' | 'mid' | 'closing'>('opening');
  const [checklistNotes, setChecklistNotes] = useState('');
  const [checklistDone, setChecklistDone] = useState<string | null>(null);

  const rosterQ = useQuery({
    queryKey: ['staff-roster', activeTenantId],
    queryFn: () => fetchRosterEvents(activeTenantId || undefined),
    enabled: Boolean(context?.authenticated),
  });

  const photoM = useMutation({
    mutationFn: () =>
      createPhotoReport(
        {
          outlet: context?.actor?.area || 'Main Outlet',
          category: photoCategory,
          summary: photoSummary.trim(),
          checklistPassed: true,
        },
        activeTenantId || undefined
      ),
    onSuccess: () => {
      setPhotoSummary('');
      setPhotoSent(true);
      setPhotoError(null);
      qc.invalidateQueries({ queryKey: ['builders-photos'] });
    },
    onError: (err) => setPhotoError(err instanceof Error ? err.message : 'Submission failed'),
  });

  const checklistM = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/backoffice/checklists/submit', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          dateKey: new Date().toISOString().slice(0, 10),
          shiftType,
          targetRole: context?.actor?.role || 'barista',
          notes: checklistNotes.trim(),
          items: checklistItems,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error || 'Checklist submission failed');
      return data as { submission: { id: string; completionRate: number } };
    },
    onSuccess: (data) => {
      setChecklistDone(`Checklist ${data.submission.id} submitted (${data.submission.completionRate}% completed).`);
      setChecklistNotes('');
    },
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center gap-2 text-sm text-[#52585D]">
        <Loader2 className="w-4 h-4 animate-spin text-[#E85B19]" />
        <span>Loading Staff Experience...</span>
      </div>
    );
  }

  if (!context?.authenticated || !context.actor) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#DFE3DB] rounded-3xl p-8 text-center space-y-4">
          <Smartphone className="w-10 h-10 text-[#E85B19] mx-auto" />
          <h1 className="text-xl font-extrabold text-[#181B1D]">Staff Sign In Required</h1>
          <p className="text-xs text-[#64676D]">
            Sign in with your outlet staff credentials to access shifts, photo reports, checklists, POS, and KDS workflows.
          </p>
          <button type="button" onClick={() => navigatePortal('/auth')} className="px-5 h-11 rounded-xl bg-[#E85B19] text-white text-sm font-semibold cursor-pointer">
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const tasks = [
    { label: 'Dedicated POS Terminal', desc: 'Touch-optimized checkout & shift closing', icon: <Store className="w-5 h-5" />, path: '/app?tab=pos' },
    { label: 'Kitchen Display (KDS)', desc: 'Station tickets, prep timers & order-ready bumps', icon: <ChefHat className="w-5 h-5" />, path: '/app?tab=orders' },
    { label: 'Shift Attendance & GPS', desc: 'Check-in, check-out & selfie verification', icon: <Clock className="w-5 h-5" />, path: '/app?tab=attendance' },
    { label: 'Stock Opname', desc: 'Daily physical ingredient counts & variance notes', icon: <Package className="w-5 h-5" />, path: '/app?tab=warehouse' },
  ];

  const completedCount = checklistItems.filter((i) => i.checked).length;

  return (
    <div className="koji-portal-shell min-h-screen bg-[#F7F6F2] text-[#181B1D] font-sans pb-14">
      <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 bg-white/90 backdrop-blur-md border-b border-[#DFE3DB] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <KojiSaasWordmark dark={isDark} heightPx={19} />
          <span className="px-2 py-0.5 rounded-full bg-[#FFF1E8] text-[#CE480F] text-[10px] font-bold uppercase">
            Staff Mobile
          </span>
        </div>
        <div className="flex items-center gap-2">
          <KojiThemeSwitch className="w-10 h-10" />
          <button type="button" onClick={() => navigatePortal('/auth')} className="w-10 h-10 rounded-xl border border-[#DFE3DB] flex items-center justify-center cursor-pointer" aria-label="Switch workspace">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={signOut} className="w-10 h-10 rounded-xl border border-[#DFE3DB] flex items-center justify-center cursor-pointer" aria-label="Sign out">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-5 space-y-5">
        <div className="bg-white border border-[#DFE3DB] rounded-2xl p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#E85B19]">
            {context.activeTenant?.name || activeTenantId} · {context.actor.area}
          </p>
          <h1 className="text-xl font-extrabold text-[#181B1D] mt-1">Today — {context.actor.name}</h1>
          <p className="text-xs text-[#64676D] mt-0.5">
            Role: <strong className="uppercase">{context.actor.role}</strong> · Large 48px touch targets, zero admin clutter.
          </p>
        </div>

        <KojiTabsRoot value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <KojiTabsList className="w-full grid grid-cols-3">
            <KojiTabsTrigger value="today">Today &amp; Roster</KojiTabsTrigger>
            <KojiTabsTrigger value="checklist">Checklist ({completedCount}/{checklistItems.length})</KojiTabsTrigger>
            <KojiTabsTrigger value="inspection">Inspection</KojiTabsTrigger>
          </KojiTabsList>

          <KojiTabsContent value="today" className="space-y-4">
            <div className="bg-white border border-[#DFE3DB] rounded-2xl p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#64676D]">Active Outlet Roster</p>
              <AnimatedList
                items={(rosterQ.data?.events || []).slice(0, 4)}
                getKey={(e) => e.id}
                emptyState={<p className="text-xs text-[#64676D]">No shifts published yet.</p>}
                renderItem={(ev) => (
                  <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs flex justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[#181B1D] truncate">{ev.title}</p>
                      <p className="text-[11px] text-[#64676D] truncate">{ev.staffName} · {ev.outlet}</p>
                    </div>
                    <span className="text-[11px] font-semibold text-[#CE480F] tabular-nums shrink-0">
                      {ev.start.slice(11, 16)}–{ev.end.slice(11, 16)}
                    </span>
                  </div>
                )}
              />
            </div>

            <div className="space-y-2.5">
              {tasks.map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => navigatePortal(t.path)}
                  className="w-full min-h-[68px] p-4 rounded-2xl bg-white border border-[#DFE3DB] hover:border-[#E85B19] flex items-center gap-4 text-left transition-colors cursor-pointer"
                >
                  <span className="w-11 h-11 rounded-xl bg-[#FFF1E8] text-[#E85B19] flex items-center justify-center shrink-0">
                    {t.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#181B1D]">{t.label}</p>
                    <p className="text-xs text-[#64676D] mt-0.5">{t.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </KojiTabsContent>

          <KojiTabsContent value="checklist" className="space-y-3">
            <div className="bg-white border border-[#DFE3DB] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold flex items-center gap-1.5 text-[#181B1D]">
                  <CheckSquare className="w-4 h-4 text-[#E85B19]" /> Mobile Shift Checklist
                </p>
                <select
                  value={shiftType}
                  onChange={(e) => setShiftType(e.target.value as 'opening' | 'mid' | 'closing')}
                  className="h-9 px-2.5 rounded-lg border border-[#DFE3DB] bg-[#F7F6F2] text-xs font-semibold"
                >
                  <option value="opening">Opening</option>
                  <option value="mid">Mid-Shift</option>
                  <option value="closing">Closing</option>
                </select>
              </div>

              <div className="space-y-2">
                {checklistItems.map((item) => (
                  <label
                    key={item.templateId}
                    className={`min-h-[48px] p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition-colors ${
                      item.checked ? 'bg-[#ECFDF3] border-[#16834A]/35' : 'bg-[#F7F6F2] border-[#DFE3DB]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={() =>
                        setChecklistItems((prev) =>
                          prev.map((x) => (x.templateId === item.templateId ? { ...x, checked: !x.checked } : x))
                        )
                      }
                      className="w-5 h-5 accent-[#E85B19]"
                    />
                    <span className="text-xs font-semibold text-[#181B1D]">{item.title}</span>
                  </label>
                ))}
              </div>

              <input
                value={checklistNotes}
                onChange={(e) => setChecklistNotes(e.target.value)}
                placeholder="Handover note for next shift..."
                className="w-full h-11 px-3.5 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm"
              />

              <button
                type="button"
                disabled={checklistM.isPending}
                onClick={() => checklistM.mutate()}
                className="w-full h-12 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {checklistM.isPending ? 'Submitting Checklist...' : `Submit Shift Checklist (${completedCount}/${checklistItems.length})`}
              </button>

              {checklistDone && (
                <p className="text-xs font-semibold text-[#16834A] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" /> {checklistDone}
                </p>
              )}
              {checklistM.isError && (
                <p className="text-xs font-semibold text-[#C73535] flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" /> {(checklistM.error as Error).message}
                </p>
              )}
            </div>
          </KojiTabsContent>

          <KojiTabsContent value="inspection">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (photoSummary.trim().length >= 4) photoM.mutate();
              }}
              className="bg-white border border-[#DFE3DB] rounded-2xl p-4 space-y-3"
            >
              <p className="text-xs font-bold flex items-center gap-1.5 text-[#181B1D]">
                <Camera className="w-4 h-4 text-[#E85B19]" /> Quick Outlet Photo Inspection
              </p>
              <select
                value={photoCategory}
                onChange={(e) => setPhotoCategory(e.target.value as typeof photoCategory)}
                className="w-full h-11 px-3 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-xs font-semibold"
              >
                <option value="opening_inspection">Opening Inspection</option>
                <option value="closing_inspection">Closing Inspection</option>
                <option value="hygiene_audit">Hygiene Audit</option>
                <option value="maintenance">Equipment Maintenance</option>
              </select>
              <input
                value={photoSummary}
                onChange={(e) => { setPhotoSummary(e.target.value); setPhotoSent(false); }}
                placeholder="Describe station readiness or cleanliness check..."
                className="w-full h-11 px-3.5 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm"
              />
              <button
                type="submit"
                disabled={photoM.isPending || photoSummary.trim().length < 4}
                className="w-full h-12 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {photoM.isPending ? 'Submitting...' : 'Submit Inspection Report'}
              </button>
              {photoSent && (
                <p className="text-xs font-semibold text-[#16834A] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Sent to Supervisor Review Queue.
                </p>
              )}
              {photoError && (
                <p className="text-xs font-semibold text-[#C73535] flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4" /> {photoError}
                </p>
              )}
            </form>
          </KojiTabsContent>
        </KojiTabsRoot>
      </main>
    </div>
  );
}
