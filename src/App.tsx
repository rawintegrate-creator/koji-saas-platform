/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { KojiOfficialMarketingSite } from './components/marketing/KojiOfficialMarketingSite';
import { MarketingThemeProvider } from './components/marketing/MarketingThemeContext';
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
const PublicDiscoveryPage = lazy(() => import('./components/commerce/PublicDiscoveryPage'));
const TenantStorefrontApp = lazy(() => import('./components/commerce/TenantStorefrontApp'));

function isExplicitTenantStorefrontPath(pathname: string): boolean {
  if (typeof window === 'undefined') return false;
  if (pathname.toLowerCase().startsWith('/s/')) return true;
  const params = new URLSearchParams(window.location.search);
  return params.get('tenant_storefront') === '1' || params.has('slug');
}

type PortalRoute =
  | 'marketing'
  | 'discover'
  | 'storefront_2d'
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
  if (p === '/discover' || p.startsWith('/discover/') || p === '/stores' || p.startsWith('/stores/')) return 'discover';
  if (p.startsWith('/s/')) return 'storefront_2d';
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

function isLocalOrPlatformHost(): boolean {
  if (typeof window === 'undefined') return true;
  const host = window.location.hostname.toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]' ||
    host === 'usekoji.rawdigital.tech'
  );
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [hostResolution, setHostResolution] = useState<
    | { state: 'idle' }
    | { state: 'loading' }
    | { state: 'platform' }
    | { state: 'tenant'; slug: string; isKojiSpace: boolean }
    | { state: 'error'; message: string }
  >(() => (isLocalOrPlatformHost() ? { state: 'platform' } : { state: 'loading' }));

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Host-based auto-routing for production subdomains (`{slug}.rawdigital.tech`) & verified custom domains
  useEffect(() => {
    if (isLocalOrPlatformHost()) return;
    let active = true;
    fetch('/api/public/resolve-tenant')
      .then(async (res) => ({ ok: res.ok, body: await res.json().catch(() => null) }))
      .then(({ ok, body }) => {
        if (!active) return;
        if (!ok || !body?.resolved) {
          setHostResolution({
            state: 'error',
            message: body?.error || 'This storefront domain is not registered or is unavailable.',
          });
          return;
        }
        if (body.kind === 'platform') {
          setHostResolution({ state: 'platform' });
          return;
        }
        const slug = String(body.tenantSlug || '').toLowerCase();
        setHostResolution({
          state: 'tenant',
          slug,
          isKojiSpace: slug === 'koji-space',
        });
      })
      .catch(() => {
        if (active) setHostResolution({ state: 'error', message: 'Unable to verify storefront host.' });
      });
    return () => {
      active = false;
    };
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
  const slugMatch = pathname.match(/^\/s\/([a-zA-Z0-9-]+)/);
  const storefrontSlug =
    slugMatch?.[1]?.toLowerCase() ||
    (hostResolution.state === 'tenant' ? hostResolution.slug : '');

  // On custom domains / tenant subdomains, `/` serves that tenant's storefront directly (never marketing!)
  const effectivePortal: PortalRoute =
    portal === 'marketing' && hostResolution.state === 'tenant'
      ? hostResolution.isKojiSpace
        ? 'tenant_storefront'
        : 'storefront_2d'
      : portal;

  if (portal === 'marketing' && hostResolution.state === 'loading') {
    return <PortalLoadingFallback label="Storefront" />;
  }

  if (portal === 'marketing' && hostResolution.state === 'error') {
    return (
      <div className="min-h-screen bg-[#F7F6F2] text-[#181B1D] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E3E5E8] rounded-3xl p-8 text-center space-y-3 shadow-xs">
          <h1 className="text-xl font-extrabold">Storefront Unavailable</h1>
          <p className="text-sm text-[#64676D]">{hostResolution.message}</p>
        </div>
      </div>
    );
  }

  return (
    <MarketingThemeProvider>
      <KojiMotionRoot>
        <KojiQueryProvider>
          <ErrorBoundary>
          {effectivePortal === 'marketing' ? (
            <KojiOfficialMarketingSite onEnterBackOffice={() => navigatePortal('/auth')} />
          ) : effectivePortal === 'discover' ? (
            <Suspense fallback={<PortalLoadingFallback label="Store Discovery" />}>
              <PublicDiscoveryPage onNavigate={navigatePortal} />
            </Suspense>
          ) : effectivePortal === 'storefront_2d' && storefrontSlug ? (
            <Suspense fallback={<PortalLoadingFallback label="Tenant Storefront" />}>
              <TenantStorefrontApp slug={storefrontSlug} onNavigate={navigatePortal} />
            </Suspense>
          ) : effectivePortal === 'kiosk' ? (
            <Suspense fallback={<PortalLoadingFallback label="Self-Ordering Kiosk" />}>
              <KioskDisplayPortal mode="kiosk" />
            </Suspense>
          ) : effectivePortal === 'display' ? (
            <Suspense fallback={<PortalLoadingFallback label="Customer Display" />}>
              <KioskDisplayPortal mode="display" />
            </Suspense>
          ) : effectivePortal === 'tenant_storefront' ? (
            <Suspense fallback={<PortalLoadingFallback label="Tenant Storefront" />}>
              <LegacyTenantAppShell forceBackOffice={false} />
            </Suspense>
          ) : effectivePortal === 'app' ? (
            <Suspense fallback={<PortalLoadingFallback label="Tenant Back Office" />}>
              <LegacyTenantAppShell forceBackOffice={true} />
            </Suspense>
          ) : (
            <PortalSessionProvider onNavigate={navigatePortal}>
              <Suspense fallback={<PortalLoadingFallback label="KOJI Portal" />}>
                {effectivePortal === 'auth' && <AuthPortal />}
                {effectivePortal === 'platform' && <PlatformSuperadminPortal />}
                {effectivePortal === 'rnd' && <RndPortalShell />}
                {effectivePortal === 'staff' && <StaffPortalShell />}
                {effectivePortal === 'builders' && <OperationsHubPortal mode="builders" />}
                {effectivePortal === 'enterprise' && <OperationsHubPortal mode="enterprise" />}
              </Suspense>
            </PortalSessionProvider>
          )}
          </ErrorBoundary>
        </KojiQueryProvider>
      </KojiMotionRoot>
    </MarketingThemeProvider>
  );
}
