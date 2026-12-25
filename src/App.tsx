/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { KojiProvider, useKoji } from './context/KojiContext';
import {
  DesktopHeader,
  MobileBottomNav,
  SlideDrawer,
  ToastOverlay,
} from './components/layout/Navigation';
import { LandingView } from './components/public/LandingView';
import { AuthView } from './components/public/AuthView';
import { MemberOnboardingModal } from './components/public/MemberOnboardingModal';
import { HomeView } from './components/app/HomeView';
import { CatalogView } from './components/app/CatalogView';
import { BundleView } from './components/app/BundleView';
import {
  DineInView,
  OrderModeSelectionView,
  ShippingView,
  TakeawayView,
} from './components/app/OrderModeViews';
import {
  CartView,
  CheckoutView,
  QrisPaymentView,
} from './components/app/CartCheckoutView';
import { OrderDetailView, TrackOrdersView } from './components/app/TrackOrdersView';
import { MyKojiView } from './components/app/MyKojiView';
import { LoyaltyView } from './components/app/LoyaltyView';
import {
  ChatSupportView,
  MemberGuideView,
  SettingsView,
  WifiView,
} from './components/app/SupportGuideWifiSettings';
import { BackOfficeView } from './components/app/BackOfficeView';
import { OfflineIndicator } from './components/shared/PWAInstallPrompt';
import { QrScannerModal } from './components/shared/QrScannerModal';
import { LandingKnowledgeWidget } from './components/shared/LandingKnowledgeWidget';
import { KojiFrontLanding } from './components/public/KojiFrontLanding';
import { TenantPublicSite } from './components/storefront/TenantPublicSite';
import { KojiSaasLanding } from './components/saas/KojiSaasLanding';
import { TenantSignupPage } from './components/saas/TenantSignupPage';
import { TenantTvDisplay } from './components/storefront/TenantTvDisplay';
import './styles/koji-saas.css';

function resolveTenantSlugFromUrl(pathname?: string): string | null {
  if (typeof window === 'undefined') return null;
  const p = pathname ?? window.location.pathname;
  const pathMatch = p.match(/^\/t\/([a-z0-9-]+)\/?$/i);
  if (pathMatch) return pathMatch[1].toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const qSlug = params.get('tenant')?.trim().toLowerCase();
  return qSlug && /^[a-z0-9-]+$/.test(qSlug) ? qSlug : null;
}

function resolveTvSlugFromUrl(pathname?: string): string | null {
  if (typeof window === 'undefined') return null;
  const p = pathname ?? window.location.pathname;
  const m = p.match(/^\/tv\/([a-z0-9-]+)\/?$/i);
  return m ? m[1].toLowerCase() : null;
}

function resolveTenantLoginSlugFromUrl(pathname?: string): string | null {
  if (typeof window === 'undefined') return null;
  const p = pathname ?? window.location.pathname;
  const m = p.match(/^\/t\/([a-z0-9-]+)\/(login|backoffice|back-office|admin|app)\/?$/i);
  return m ? m[1].toLowerCase() : null;
}

function isInvitePath(pathname?: string): boolean {
  if (typeof window === 'undefined') return false;
  const p = pathname ?? window.location.pathname;
  return /^\/invite\/?$/i.test(p);
}

function GuestGateModal() {
  const { guestGateFeature, closeGuestGate, openOnboarding, logout } = useKoji();
  if (!guestGateFeature) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="fixed inset-0 bg-koji-forest-deep/55 backdrop-blur-xs"
        onClick={closeGuestGate}
      />
      <div className="relative z-10 w-full max-w-md glassmorphism bg-koji-canvas/95 rounded-t-[28px] sm:rounded-[28px] p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="w-11 h-11 rounded-2xl bg-koji-green text-white flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <button
            type="button"
            onClick={closeGuestGate}
            aria-label="Tutup"
            className="w-10 h-10 rounded-full bg-koji-card border border-koji-border flex items-center justify-center text-koji-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-koji-cta">
            Bonus +10 Poin Koji
          </p>
          <h2 className="font-display font-extrabold text-xl text-koji-green">
            Gabung My Koji untuk Membuka {guestGateFeature}
          </h2>
          <p className="text-xs sm:text-sm text-koji-ink/75 leading-relaxed">
            Securely access your KOJI SPACE membership using your Google Account to earn +10 Koji Points, place orders, and claim vouchers.
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={() => openOnboarding()}
            className="w-full min-h-[48px] px-5 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white font-display font-bold text-sm transition-colors"
          >
            CONTINUE WITH GOOGLE
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => logout()}
              className="min-h-[44px] px-4 rounded-full bg-koji-card border border-koji-border-strong text-koji-green font-semibold text-xs sm:text-sm"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={closeGuestGate}
              className="min-h-[44px] px-4 rounded-full text-koji-ink/70 hover:text-koji-ink font-semibold text-xs sm:text-sm"
            >
              Lanjut Tamu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function KojiRouter() {
  const { route, customer, siteConfig, navigate } = useKoji();
  const isGuestRestricted = customer.isGuest || !customer.isAuthenticated;
  const [showFrontLanding, setShowFrontLanding] = useState(true);
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [showTenantSignup, setShowTenantSignup] = useState(() =>
    typeof window !== 'undefined' ? /^\/(signup|register)\/?$/i.test(window.location.pathname) : false
  );
  const [lang, setLang] = useState<'ID' | 'EN'>('ID');
  const [forceFlagship3d, setForceFlagship3d] = useState(false);
  const toggleLang = () => setLang((prev) => (prev === 'ID' ? 'EN' : 'ID'));

  useEffect(() => {
    const onPopState = () => {
      const p = window.location.pathname;
      setPathname(p);
      setShowTenantSignup(/^\/(signup|register)\/?$/i.test(p));
      if (/^\/(backoffice|back-office|super-admin|admin|login|app)\/?$/i.test(p)) {
        navigate('back_office');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [navigate]);

  // Smart TV fullscreen digital signage mode: /tv/:slug
  const tvSlug = resolveTvSlugFromUrl(pathname);
  if (tvSlug) {
    return <TenantTvDisplay slug={tvSlug} />;
  }

  // Dedicated per-tenant login/backoffice URL (/t/:slug/login or /t/:slug/backoffice) or /invite?token=...
  const tenantLoginSlug = resolveTenantLoginSlugFromUrl(pathname);
  const onInvitePage = isInvitePath(pathname);

  useEffect(() => {
    if (tenantLoginSlug && typeof window !== 'undefined') {
      sessionStorage.setItem('koji_preferred_tenant_slug', tenantLoginSlug);
    }
  }, [tenantLoginSlug]);

  // Multi-tenant public storefront route: /t/:slug or /?tenant=:slug
  // KOJI SPACE ('koji-space') keeps its dedicated 3D flagship experience at /t/koji-space.
  // Root '/' now renders the RAW DIGITAL TECH — KOJI SaaS Platform Landing Page.
  const urlTenantSlug = resolveTenantSlugFromUrl(pathname);
  const isFlagshipPath = urlTenantSlug === 'koji-space' || forceFlagship3d;
  const pathnameLower = pathname.toLowerCase();
  const isBackofficePath =
    Boolean(tenantLoginSlug) ||
    onInvitePage ||
    /^\/(backoffice|back-office|super-admin|admin|login|app)\/?$/.test(pathnameLower);

  useEffect(() => {
    if (isBackofficePath && route !== 'back_office') {
      navigate('back_office');
    }
  }, [isBackofficePath, route, navigate]);

  if (urlTenantSlug && urlTenantSlug !== 'koji-space' && !forceFlagship3d) {
    return (
      <TenantPublicSite
        slug={urlTenantSlug}
        onFlagshipDetected={() => setForceFlagship3d(true)}
      />
    );
  }

  if (showTenantSignup) {
    return (
      <TenantSignupPage
        onBackToLanding={() => {
          if (typeof window !== 'undefined') window.history.pushState({}, '', '/');
          setPathname('/');
          setShowTenantSignup(false);
        }}
        onGoToLogin={() => {
          if (typeof window !== 'undefined') window.history.pushState({}, '', '/backoffice');
          setPathname('/backoffice');
          setShowTenantSignup(false);
          navigate('back_office');
        }}
        onRegisteredAndLoggedIn={() => {
          if (typeof window !== 'undefined') window.location.href = '/backoffice';
        }}
      />
    );
  }

  // Dedicated 100% full-page Internal Staff & Back Office Portal (strictly RBAC-gated inside BackOfficeView)
  if (route === 'back_office' || isBackofficePath) {
    return (
      <div className="min-h-[100dvh] w-full max-w-full overflow-x-clip bg-[#EEF2EC] text-[#1B281D] flex flex-col">
        <main className="flex-1 w-full">
          <BackOfficeView />
        </main>
        <ToastOverlay />
      </div>
    );
  }

  // Non-destructive Front Entry Page shown ONLY when user has not signed in yet and hasn't clicked EXPLORE KOJI
  const showingFrontEntry = isGuestRestricted && showFrontLanding && (route === 'auth' || !route);

  const renderView = () => {
    // Hard runtime boundary: Guest/unauthenticated users can ONLY render public discovery routes
    if (isGuestRestricted) {
      if (showingFrontEntry) {
        if (isFlagshipPath) {
          return (
            <KojiFrontLanding
              lang={lang}
              onToggleLang={toggleLang}
              onExplore={() => {
                setShowFrontLanding(false);
                navigate('auth');
              }}
              customLogoUrl={siteConfig.branding.customLogoUrl}
            />
          );
        }
        return (
          <KojiSaasLanding
            onOpenSignup={() => {
              if (typeof window !== 'undefined') window.history.pushState({}, '', '/signup');
              setPathname('/signup');
              setShowTenantSignup(true);
            }}
            onOpenBackoffice={() => {
              if (typeof window !== 'undefined') window.history.pushState({}, '', '/backoffice');
              setPathname('/backoffice');
              navigate('back_office');
            }}
            onOpenFlagship3d={() => {
              if (typeof window !== 'undefined') window.history.pushState({}, '', '/t/koji-space');
              setPathname('/t/koji-space');
              setForceFlagship3d(true);
            }}
            onOpenMemberPortal={() => {
              if (typeof window !== 'undefined') window.history.pushState({}, '', '/t/koji-space');
              setPathname('/t/koji-space');
              setShowFrontLanding(false);
              navigate('auth');
            }}
          />
        );
      }
      switch (route) {
        case 'landing':
          return <LandingView />;
        case 'wifi':
          return <WifiView />;
        case 'home':
          return <HomeView />;
        case 'auth':
        default:
          return (
            <AuthView
              lang={lang}
              onToggleLang={toggleLang}
              onBackToLanding={() => setShowFrontLanding(true)}
            />
          );
      }
    }

    switch (route) {
      case 'landing':
        return <LandingView />;
      case 'auth':
        return <AuthView />;
      case 'home':
        return <HomeView />;
      case 'catalog':
        return <CatalogView />;
      case 'bundle':
        return <BundleView />;
      case 'order_mode':
        return <OrderModeSelectionView />;
      case 'dine_in':
        return <DineInView />;
      case 'takeaway':
        return <TakeawayView />;
      case 'shipping':
        return <ShippingView />;
      case 'cart':
        return <CartView />;
      case 'checkout':
        return <CheckoutView />;
      case 'qris_payment':
        return <QrisPaymentView />;
      case 'track':
        return <TrackOrdersView />;
      case 'order_detail':
        return <OrderDetailView />;
      case 'my_koji':
        return <MyKojiView />;
      case 'loyalty':
        return <LoyaltyView />;
      case 'member_guide':
        return <MemberGuideView />;
      case 'chat':
        return <ChatSupportView />;
      case 'wifi':
        return <WifiView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <HomeView />;
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-koji-canvas text-koji-ink flex flex-col">
      {!showingFrontEntry && <OfflineIndicator />}
      {!showingFrontEntry && <DesktopHeader />}
      <main className="flex-1 w-full max-w-full overflow-x-clip">{renderView()}</main>
      {!showingFrontEntry && <MobileBottomNav />}
      <SlideDrawer />
      <QrScannerModal />
      {!(showingFrontEntry && !isFlagshipPath) && <GuestGateModal />}
      {!(showingFrontEntry && !isFlagshipPath) && <MemberOnboardingModal />}
      {route !== 'chat' && !(showingFrontEntry && !isFlagshipPath) && (
        <LandingKnowledgeWidget
          csPhone={siteConfig.storeInfo.phone}
          area={isGuestRestricted ? 'landing' : 'member'}
          isMember={!isGuestRestricted}
          customLogoUrl={siteConfig.branding.customLogoUrl}
          onContactTeam={!isGuestRestricted ? () => navigate('chat') : undefined}
          hasBottomNav={
            ![
              'auth',
              'back_office',
              'qris_payment',
              'chat',
              'cart',
              'checkout',
              'order_mode',
              'dine_in',
              'takeaway',
              'shipping',
              'order_detail',
            ].includes(route)
          }
        />
      )}
      <ToastOverlay />
    </div>
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  return (
    <KojiProvider>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <KojiRouter />
    </KojiProvider>
  );
}
