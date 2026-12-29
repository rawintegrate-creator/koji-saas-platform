import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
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
import { AnimatedList } from '../components/ui/adopted/AnimatedList';
import { usePortalSession } from '../context/PortalSessionContext';
import { createPhotoReport, fetchRosterEvents } from '../services/ecosystemService';

export default function StaffPortalShell() {
  const qc = useQueryClient();
  const { context, activeTenantId, loading, signOut, navigatePortal } = usePortalSession();
  const [photoSummary, setPhotoSummary] = useState('');
  const [photoSent, setPhotoSent] = useState(false);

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
          category: 'opening_inspection',
          summary: photoSummary.trim(),
          checklistPassed: true,
        },
        activeTenantId || undefined
      ),
    onSuccess: () => {
      setPhotoSummary('');
      setPhotoSent(true);
      qc.invalidateQueries({ queryKey: ['builders-photos'] });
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
    { label: 'Shift Attendance', desc: 'Check-in, check-out & geofence verification', icon: <Clock className="w-5 h-5" />, path: '/app?tab=attendance' },
    { label: 'Daily Checklists & Handover', desc: 'Opening, overlap & closing operational tasks', icon: <CheckSquare className="w-5 h-5" />, path: '/app?tab=checklists' },
    { label: 'Stock Opname', desc: 'Daily physical ingredient counts & variance notes', icon: <Package className="w-5 h-5" />, path: '/app?tab=warehouse' },
  ];

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#181B1D] font-sans pb-12">
      <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 bg-white/90 backdrop-blur-md border-b border-[#DFE3DB] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <KojiSaasWordmark dark={false} heightPx={19} />
          <span className="px-2 py-0.5 rounded-full bg-[#FFF1E8] text-[#CE480F] text-[10px] font-bold uppercase">
            Staff Mobile
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigatePortal('/auth')} className="w-10 h-10 rounded-xl border border-[#DFE3DB] flex items-center justify-center cursor-pointer" aria-label="Switch workspace">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={signOut} className="w-10 h-10 rounded-xl border border-[#DFE3DB] flex items-center justify-center cursor-pointer" aria-label="Sign out">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-6 space-y-5">
        <div className="bg-white border border-[#DFE3DB] rounded-2xl p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#E85B19]">
            {context.activeTenant?.name || activeTenantId} · {context.actor.area}
          </p>
          <h1 className="text-xl font-extrabold text-[#181B1D] mt-1">Today — {context.actor.name}</h1>
          <p className="text-xs text-[#64676D] mt-0.5">
            Role: <strong className="uppercase">{context.actor.role}</strong> · Large touch targets, zero admin clutter.
          </p>
        </div>

        {/* Live Assigned Shifts from /api/builders/roster */}
        <div className="bg-white border border-[#DFE3DB] rounded-2xl p-4 space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#64676D]">Active Outlet Roster</p>
          <AnimatedList
            items={(rosterQ.data?.events || []).slice(0, 3)}
            getKey={(e) => e.id}
            emptyState={<p className="text-xs text-[#64676D]">No shifts published yet.</p>}
            renderItem={(ev) => (
              <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#DFE3DB] text-xs flex justify-between gap-2">
                <div>
                  <p className="font-bold text-[#181B1D]">{ev.title}</p>
                  <p className="text-[11px] text-[#64676D]">{ev.staffName} · {ev.outlet}</p>
                </div>
                <span className="text-[11px] font-semibold text-[#CE480F] tabular-nums shrink-0">
                  {ev.start.slice(11, 16)}–{ev.end.slice(11, 16)}
                </span>
              </div>
            )}
          />
        </div>

        {/* Quick Mobile Photo Inspection Capture */}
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
          <input
            value={photoSummary}
            onChange={(e) => { setPhotoSummary(e.target.value); setPhotoSent(false); }}
            placeholder="Describe station readiness or cleanliness check..."
            className="w-full h-11 px-3.5 rounded-xl border border-[#DFE3DB] bg-[#F7F6F2] text-sm"
          />
          <button
            type="submit"
            disabled={photoM.isPending || photoSummary.trim().length < 4}
            className="w-full h-11 rounded-xl bg-[#E85B19] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {photoM.isPending ? 'Submitting...' : 'Submit Inspection Report'}
          </button>
          {photoSent && (
            <p className="text-xs font-semibold text-[#16834A] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Sent to Supervisor Review Queue.
            </p>
          )}
        </form>

        {/* Task-First Operational Launchers */}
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
      </main>
    </div>
  );
}
