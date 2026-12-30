/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { KojiOfficialMarketingSite } from './components/marketing/KojiOfficialMarketingSite';
import { ErrorBoundary } from './components/backoffice/ErrorBoundary';
import { PortalSessionProvider } from './context/PortalSessionContext';
import { KojiQueryProvider } from './context/QueryProvider';
import { KojiMotionRoot } from './design-system/motion';

// Route-level code splitting across all 6 KOJI product experiences
const AuthPortal = lazy(() => import('./portals/AuthPortal'));
const PlatformSuperadminPortal = lazy(() => import('./portals/PlatformSuperadminPortal'));
const RndPortalShell = lazy(() => import('./portals/RndPortalShell'));
const StaffPortalShell = lazy(() => import('./portals/StaffPortalShell'));
const OperationsHubPortal = lazy(() => import('./portals/OperationsHubPortal'));
const KioskDisplayPortal = lazy(() => import('./portals/KioskDisplayPortal'));
const LegacyTenantAppShell = lazy(() => import('./portals/LegacyTenantAppShell'));

function isExplicitTenantStorefrontPath(pathname: string): boolean {
  if (typeof window === 'undefined') return false;
  if (pathname.toLowerCase().startsWith('/s/')) return true;
  const params = new URLSearchParams(window.location.search);
  return params.get('tenant_storefront') === '1' || params.has('slug');
}

type PortalRoute =
  | 'marketing'
  | 'auth'
  | 'platform'
  | 'app'
  | 'rnd'
  | 'staff'
  | 'builders'
  | 'enterprise'
  | 'kiosk'
  | 'display'
  | 'tenant_storefront';

function resolvePortalRoute(pathname: string): PortalRoute {
  const p = pathname.toLowerCase();
  if (p === '/auth' || p.startsWith('/auth/')) return 'auth';
  if (p === '/platform' || p.startsWith('/platform/')) return 'platform';
  if (p === '/rnd' || p.startsWith('/rnd/')) return 'rnd';
  if (p === '/staff' || p.startsWith('/staff/')) return 'staff';
  if (p === '/builders' || p.startsWith('/builders/')) return 'builders';
  if (
    p === '/enterprise' ||
    p.startsWith('/enterprise/') ||
    p === '/investor' ||
    p.startsWith('/investor/') ||
    p === '/franchise' ||
    p.startsWith('/franchise/') ||
    p === '/bi' ||
    p.startsWith('/bi/')
  ) {
    return 'enterprise';
  }
  if (p === '/kiosk' || p.startsWith('/kiosk/')) return 'kiosk';
  if (p === '/display' || p.startsWith('/display/')) return 'display';
  if (
    p === '/app' ||
    p.startsWith('/app/') ||
    p === '/backoffice' ||
    p.startsWith('/backoffice/') ||
    p === '/back-office' ||
    p.startsWith('/back-office/') ||
    p === '/admin' ||
    p.startsWith('/admin/')
  ) {
    return 'app';
  }
  if (isExplicitTenantStorefrontPath(p)) return 'tenant_storefront';
  return 'marketing';
}

function PortalLoadingFallback({ label }: { label: string }) {
  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#181B1D] flex items-center justify-center gap-2.5 text-sm font-medium">
      <Loader2 className="w-4 h-4 animate-spin text-[#E85B19]" />
      <span>Loading {label}...</span>
    </div>
  );
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigatePortal = useCallback((nextPath: string) => {
    try {
      window.history.pushState({}, '', nextPath);
    } catch {
      // ignore history errors
    }
    const cleanPath = nextPath.split('?')[0] || '/';
    setPathname(cleanPath);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const portal = resolvePortalRoute(pathname);

  return (
    <KojiMotionRoot>
      <KojiQueryProvider>
        <ErrorBoundary>
          {portal === 'marketing' ? (
            <KojiOfficialMarketingSite onEnterBackOffice={() => navigatePortal('/auth')} />
          ) : portal === 'kiosk' ? (
            <Suspense fallback={<PortalLoadingFallback label="Self-Ordering Kiosk" />}>
              <KioskDisplayPortal mode="kiosk" />
            </Suspense>
          ) : portal === 'display' ? (
            <Suspense fallback={<PortalLoadingFallback label="Customer Display" />}>
              <KioskDisplayPortal mode="display" />
            </Suspense>
          ) : portal === 'tenant_storefront' ? (
            <Suspense fallback={<PortalLoadingFallback label="Tenant Storefront" />}>
              <LegacyTenantAppShell forceBackOffice={false} />
            </Suspense>
          ) : portal === 'app' ? (
            <Suspense fallback={<PortalLoadingFallback label="Tenant Back Office" />}>
              <LegacyTenantAppShell forceBackOffice={true} />
            </Suspense>
          ) : (
            <PortalSessionProvider onNavigate={navigatePortal}>
              <Suspense fallback={<PortalLoadingFallback label="KOJI Portal" />}>
                {portal === 'auth' && <AuthPortal />}
                {portal === 'platform' && <PlatformSuperadminPortal />}
                {portal === 'rnd' && <RndPortalShell />}
                {portal === 'staff' && <StaffPortalShell />}
                {portal === 'builders' && <OperationsHubPortal mode="builders" />}
                {portal === 'enterprise' && <OperationsHubPortal mode="enterprise" />}
              </Suspense>
            </PortalSessionProvider>
          )}
        </ErrorBoundary>
      </KojiQueryProvider>
    </KojiMotionRoot>
  );
}
