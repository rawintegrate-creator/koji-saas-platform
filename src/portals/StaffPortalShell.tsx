import React from 'react';
import {
  ArrowLeft,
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
import { usePortalSession } from '../context/PortalSessionContext';

export default function StaffPortalShell() {
  const { context, loading, signOut, navigatePortal } = usePortalSession();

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
            Sign in with your outlet staff credentials to access shift check-in, checklists, POS, and KDS workflows.
          </p>
          <button type="button" onClick={() => navigatePortal('/auth')} className="px-5 h-11 rounded-xl bg-[#E85B19] text-white text-sm font-semibold cursor-pointer">
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const tasks = [
    { label: 'POS & Cashier Terminal', desc: 'Touch-optimized order capture & shift closing', icon: <Store className="w-5 h-5" />, tab: 'pos' },
    { label: 'Kitchen Display (KDS)', desc: 'Station tickets, timers & order-ready bumps', icon: <ChefHat className="w-5 h-5" />, tab: 'orders' },
    { label: 'Shift Attendance', desc: 'Check-in, check-out & geofence verification', icon: <Clock className="w-5 h-5" />, tab: 'attendance' },
    { label: 'Daily Checklists & Handover', desc: 'Opening, overlap & closing operational tasks', icon: <CheckSquare className="w-5 h-5" />, tab: 'checklists' },
    { label: 'Stock Opname', desc: 'Daily physical ingredient counts & variance notes', icon: <Package className="w-5 h-5" />, tab: 'warehouse' },
  ];

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#181B1D] font-sans pb-10">
      <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 bg-white/90 backdrop-blur-md border-b border-[#DFE3DB] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <KojiSaasWordmark dark={false} heightPx={19} />
          <span className="px-2 py-0.5 rounded-full bg-[#FFF1E8] text-[#CE480F] text-[10px] font-bold uppercase">
            Staff
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigatePortal('/auth')} className="w-9 h-9 rounded-xl border border-[#DFE3DB] flex items-center justify-center cursor-pointer" aria-label="Switch workspace">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={signOut} className="w-9 h-9 rounded-xl border border-[#DFE3DB] flex items-center justify-center cursor-pointer" aria-label="Sign out">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-6 space-y-5">
        <div className="bg-white border border-[#DFE3DB] rounded-2xl p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#E85B19]">
            {context.activeTenant?.name || context.activeTenantId} · {context.actor.area}
          </p>
          <h1 className="text-xl font-extrabold text-[#181B1D] mt-1">Today — {context.actor.name}</h1>
          <p className="text-xs text-[#64676D] mt-0.5">
            Role: <strong className="uppercase">{context.actor.role}</strong> · Tap a workflow below to launch its operational console.
          </p>
        </div>

        <div className="space-y-3">
          {tasks.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => navigatePortal(`/app?tab=${t.tab}`)}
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
