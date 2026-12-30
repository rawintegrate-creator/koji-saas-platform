import React from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { KojiWorkspaceShell } from '../components/ui/KojiWorkspaceShell';
import { usePortalSession } from '../context/PortalSessionContext';
import { DynamicBuildersWorkspace } from '../domains/builders/DynamicBuildersWorkspace';
import { EnterpriseOperationsWorkspace } from '../domains/enterprise/EnterpriseOperationsWorkspace';

export default function OperationsHubPortal({ mode }: { mode: 'builders' | 'enterprise' }) {
  const { context, activeTenantId, loading, signOut, navigatePortal } = usePortalSession();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center gap-2 text-sm text-[#52585D]">
        <Loader2 className="w-4 h-4 animate-spin text-[#E85B19]" />
        <span>Loading workspace...</span>
      </div>
    );
  }

  if (!context?.authenticated || !context.capabilities?.canAccessBackOffice) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#DFE3DB] rounded-3xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-[#E85B19] mx-auto" />
          <h1 className="text-xl font-extrabold text-[#181B1D]">Authorized Back Office Session Required</h1>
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

  return (
    <KojiWorkspaceShell
      activePortal={mode}
      title={mode === 'builders' ? 'Dynamic Builders' : 'Enterprise Ops & Storefront'}
      subtitle={
        mode === 'builders'
          ? 'Visual Operational Rules, Shift Kanban, Roster Calendar & Photo Inspections'
          : 'Tables, Delivery Dispatch, Digital Screens, Storefront Builder, Live Chat & HQ BI'
      }
      tenantName={context.activeTenant?.name || activeTenantId || 'KOJI Tenant'}
      actorEmail={context.actor?.email}
      canAccessPlatform={Boolean(context.capabilities?.canAccessPlatform)}
      canAccessRnd={Boolean(context.capabilities?.canAccessRnd)}
      navigatePortal={navigatePortal}
      signOut={signOut}
    >
      {mode === 'builders' ? (
        <DynamicBuildersWorkspace tenantId={activeTenantId || 'tenant-koji-space'} />
      ) : (
        <EnterpriseOperationsWorkspace tenantId={activeTenantId || 'tenant-koji-space'} />
      )}
    </KojiWorkspaceShell>
  );
}
