import React from 'react';
import { FlaskConical, Loader2, ShieldAlert } from 'lucide-react';
import { KojiWorkspaceShell } from '../components/ui/KojiWorkspaceShell';
import { usePortalSession } from '../context/PortalSessionContext';
import { KojiRndStudioWorkspace } from '../domains/rnd/KojiRndStudioWorkspace';

export default function RndPortalShell() {
  const { context, activeTenantId, loading, signOut, navigatePortal } = usePortalSession();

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
          <button
            type="button"
            onClick={() => navigatePortal('/auth')}
            className="px-5 h-11 rounded-xl bg-[#E85B19] text-white text-sm font-semibold cursor-pointer"
          >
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
          <button
            type="button"
            onClick={() => navigatePortal('/auth')}
            className="px-5 h-10 rounded-xl border border-[#DFE3DB] text-xs font-semibold cursor-pointer"
          >
            Back to Workspace Switcher
          </button>
        </div>
      </div>
    );
  }

  return (
    <KojiWorkspaceShell
      activePortal="rnd"
      title="KOJI R&D — Product Development Studio"
      subtitle="Concept Briefs, Allergens, Formula Scaling & HPP, Trials (0 Live Stock Deduction), Sensory & Release"
      tenantName={context.activeTenant?.name || activeTenantId || 'KOJI Tenant'}
      actorEmail={context.actor?.email}
      canAccessPlatform={Boolean(context.capabilities?.canAccessPlatform)}
      canAccessRnd
      navigatePortal={navigatePortal}
      signOut={signOut}
    >
      <KojiRndStudioWorkspace
        tenantId={activeTenantId || 'tenant-koji-space'}
        effectiveRole={context.actor.role}
      />
    </KojiWorkspaceShell>
  );
}
