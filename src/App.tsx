/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { KojiOfficialMarketingSite } from './components/marketing/KojiOfficialMarketingSite';
import { ErrorBoundary } from './components/backoffice/ErrorBoundary';
import { PortalSessionProvider } from './context/PortalSessionContext';

// Route-level code splitting: keeps public marketing bundle fast & isolates heavy portals
const AuthPortal = lazy(() => import('./portals/AuthPortal'));
const PlatformSuperadminPortal = lazy(() => import('./portals/PlatformSuperadminPortal'));
const RndPortalShell = lazy(() => import('./portals/RndPortalShell'));
const StaffPortalShell = lazy(() => import('./portals/StaffPortalShell'));
const LegacyTenantAppShell = lazy(() => import('./portals/LegacyTenantAppShell'));

function isTenantStorefrontHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  if (host.includes('kojispace')) return true;
  const params = new URLSearchParams(window.location.search);
  return params.get('tenant_storefront') === '1';
}

type PortalRoute =
  | 'marketing'
  | 'auth'
  | 'platform'
  | 'app'
  | 'rnd'
  | 'staff'
  | 'tenant_storefront';

function resolvePortalRoute(pathname: string): PortalRoute {
  const p = pathname.toLowerCase();
  if (p === '/auth' || p.startsWith('/auth/')) return 'auth';
  if (p === '/platform' || p.startsWith('/platform/')) return 'platform';
  if (p === '/rnd' || p.startsWith('/rnd/')) return 'rnd';
  if (p === '/staff' || p.startsWith('/staff/')) return 'staff';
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
  if (isTenantStorefrontHost()) return 'tenant_storefront';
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
      // ignore history errors in sandboxed iframes
    }
    const cleanPath = nextPath.split('?')[0] || '/';
    setPathname(cleanPath);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const portal = resolvePortalRoute(pathname);

  if (portal === 'marketing') {
    return (
      <ErrorBoundary>
        <KojiOfficialMarketingSite onEnterBackOffice={() => navigatePortal('/auth')} />
      </ErrorBoundary>
    );
  }

  if (portal === 'tenant_storefront') {
    return (
      <ErrorBoundary>
        <Suspense fallback={<PortalLoadingFallback label="Tenant Storefront" />}>
          <LegacyTenantAppShell forceBackOffice={false} />
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (portal === 'app') {
    return (
      <ErrorBoundary>
        <Suspense fallback={<PortalLoadingFallback label="Tenant Back Office" />}>
          <LegacyTenantAppShell forceBackOffice={true} />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <PortalSessionProvider onNavigate={navigatePortal}>
        <Suspense fallback={<PortalLoadingFallback label="KOJI Portal" />}>
          {portal === 'auth' && <AuthPortal />}
          {portal === 'platform' && <PlatformSuperadminPortal />}
          {portal === 'rnd' && <RndPortalShell />}
          {portal === 'staff' && <StaffPortalShell />}
        </Suspense>
      </PortalSessionProvider>
    </ErrorBoundary>
  );
}
