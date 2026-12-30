import React from 'react';
import { ArrowLeft, FlaskConical, Loader2, LogOut, ShieldAlert } from 'lucide-react';
import { KojiSaasWordmark } from '../components/shared/KojiBrand';
import { KojiThemeSwitch } from '../components/ui/KojiThemeSwitch';
import { useMarketingTheme } from '../components/marketing/MarketingThemeContext';
import { usePortalSession } from '../context/PortalSessionContext';
import { KojiRndStudioWorkspace } from '../domains/rnd/KojiRndStudioWorkspace';

export default function RndPortalShell() {
  const { context, activeTenantId, loading, signOut, navigatePortal } = usePortalSession();
  const { isDark } = useMarketingTheme();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center gap-2 text-sm text-[#52585D]">
        <Loader2 className="w-4 h-4 animate-spin text-[#E85B19]" />
        <span>Verifying KOJI R&amp;D entitlement...</span>
      </div>
    );
  }

  if (!context?.authenticated || !context.actor) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#DFE3DB] rounded-3xl p-8 text-center space-y-4">
          <FlaskConical className="w-10 h-10 text-[#E85B19] mx-auto" />
          <h1 className="text-xl font-extrabold text-[#181B1D]">Sign In Required for KOJI R&amp;D</h1>
          <p className="text-xs text-[#64676D]">
            KOJI R&amp;D — Product Development Studio requires an authenticated tenant membership and active `rnd.product_development` entitlement.
          </p>
          <button type="button" onClick={() => navigatePortal('/auth')} className="px-5 h-11 rounded-xl bg-[#E85B19] text-white text-sm font-semibold cursor-pointer">
            Sign In
          </button>
        </div>
      </div>
    );
  }

  if (!context.capabilities?.canAccessRnd) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#DFE3DB] rounded-3xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-xl font-extrabold text-[#181B1D]">KOJI R&amp;D Not Entitled or Unauthorized</h1>
          <p className="text-xs text-[#64676D]">
            Tenant <strong>{context.activeTenant?.name || activeTenantId}</strong> lacks active `rnd.product_development` entitlement or R&amp;D role permissions.
          </p>
          <button type="button" onClick={() => navigatePortal('/auth')} className="px-5 h-10 rounded-xl border border-[#DFE3DB] text-xs font-semibold cursor-pointer">
            Back to Workspace Switcher
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="koji-portal-shell min-h-screen bg-[#F7F6F2] text-[#181B1D] font-sans">
      <header className="sticky top-0 z-20 px-6 py-3.5 bg-white/85 backdrop-blur-md border-b border-[#DFE3DB] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <KojiSaasWordmark dark={isDark} heightPx={20} />
          <span className="px-2.5 py-0.5 rounded-full bg-[#FFF1E8] text-[#CE480F] text-[10px] font-bold uppercase">
            R&amp;D Studio · {context.activeTenant?.name}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <KojiThemeSwitch />
          <button type="button" onClick={() => navigatePortal('/auth')} className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border border-[#DFE3DB] text-xs font-semibold cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /> Switch Portal
          </button>
          <button type="button" onClick={signOut} className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border border-[#DFE3DB] text-xs font-semibold cursor-pointer">
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-5 sm:p-8">
        <KojiRndStudioWorkspace
          tenantId={activeTenantId || 'tenant-koji-space'}
          effectiveRole={context.actor.role}
        />
      </main>
    </div>
  );
}
