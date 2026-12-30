import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import { KojiProvider, useKoji } from '../context/KojiContext';
import {
  DesktopHeader,
  MobileBottomNav,
  SlideDrawer,
  ToastOverlay,
} from '../components/layout/Navigation';
import { OfflineIndicator } from '../components/shared/PWAInstallPrompt';
import { QrScannerModal } from '../components/shared/QrScannerModal';
import { LandingKnowledgeWidget } from '../components/shared/LandingKnowledgeWidget';

// Modular lazy-loaded domain views so /app never bundles 3D storefront / Customer PWA assets
const BackOfficeView = lazy(() => import('../components/app/BackOfficeView').then((m) => ({ default: m.BackOfficeView })));
const KojiFrontLanding = lazy(() => import('../components/public/KojiFrontLanding').then((m) => ({ default: m.KojiFrontLanding })));
const LandingView = lazy(() => import('../components/public/LandingView').then((m) => ({ default: m.LandingView })));
const AuthView = lazy(() => import('../components/public/AuthView').then((m) => ({ default: m.AuthView })));
const MemberOnboardingModal = lazy(() => import('../components/public/MemberOnboardingModal').then((m) => ({ default: m.MemberOnboardingModal })));
const HomeView = lazy(() => import('../components/app/HomeView').then((m) => ({ default: m.HomeView })));
const CatalogView = lazy(() => import('../components/app/CatalogView').then((m) => ({ default: m.CatalogView })));
const BundleView = lazy(() => import('../components/app/BundleView').then((m) => ({ default: m.BundleView })));
const DineInView = lazy(() => import('../components/app/OrderModeViews').then((m) => ({ default: m.DineInView })));
const OrderModeSelectionView = lazy(() => import('../components/app/OrderModeViews').then((m) => ({ default: m.OrderModeSelectionView })));
const ShippingView = lazy(() => import('../components/app/OrderModeViews').then((m) => ({ default: m.ShippingView })));
const TakeawayView = lazy(() => import('../components/app/OrderModeViews').then((m) => ({ default: m.TakeawayView })));
const CartView = lazy(() => import('../components/app/CartCheckoutView').then((m) => ({ default: m.CartView })));
const CheckoutView = lazy(() => import('../components/app/CartCheckoutView').then((m) => ({ default: m.CheckoutView })));
const QrisPaymentView = lazy(() => import('../components/app/CartCheckoutView').then((m) => ({ default: m.QrisPaymentView })));
const OrderDetailView = lazy(() => import('../components/app/TrackOrdersView').then((m) => ({ default: m.OrderDetailView })));
const TrackOrdersView = lazy(() => import('../components/app/TrackOrdersView').then((m) => ({ default: m.TrackOrdersView })));
const MyKojiView = lazy(() => import('../components/app/MyKojiView').then((m) => ({ default: m.MyKojiView })));
const LoyaltyView = lazy(() => import('../components/app/LoyaltyView').then((m) => ({ default: m.LoyaltyView })));
const ChatSupportView = lazy(() => import('../components/app/SupportGuideWifiSettings').then((m) => ({ default: m.ChatSupportView })));
const MemberGuideView = lazy(() => import('../components/app/SupportGuideWifiSettings').then((m) => ({ default: m.MemberGuideView })));
const SettingsView = lazy(() => import('../components/app/SupportGuideWifiSettings').then((m) => ({ default: m.SettingsView })));
const WifiView = lazy(() => import('../components/app/SupportGuideWifiSettings').then((m) => ({ default: m.WifiView })));

function ShellFallback({ label = 'Loading experience...' }: { label?: string }) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center gap-2 text-xs font-medium text-[#64676D]">
      <Loader2 className="w-4 h-4 animate-spin text-[#E85B19]" />
      <span>{label}</span>
    </div>
  );
}

function GuestGateModal() {
  const { guestGateFeature, closeGuestGate, openOnboarding, logout } = useKoji();
  if (!guestGateFeature) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="fixed inset-0 bg-[#181B1D]/55 backdrop-blur-xs"
        onClick={closeGuestGate}
      />
      <div className="relative z-10 w-full max-w-md bg-white border border-[#E3E5E8] rounded-t-[24px] sm:rounded-2xl p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#FFF1E8] text-[#E85B19] flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <button
            type="button"
            onClick={closeGuestGate}
            aria-label="Close"
            className="w-9 h-9 rounded-xl bg-[#F7F6F2] border border-[#E3E5E8] flex items-center justify-center text-[#181B1D] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#E85B19]">
            Member Access Required
          </p>
          <h2 className="font-display font-extrabold text-xl text-[#181B1D]">
            Sign in to unlock {guestGateFeature}
          </h2>
          <p className="text-xs sm:text-sm text-[#64676D] leading-relaxed">
            Access your membership securely to earn loyalty points, place orders, and claim vouchers.
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={() => openOnboarding()}
            className="w-full min-h-[44px] px-5 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] text-white font-bold text-sm transition-colors cursor-pointer"
          >
            Continue with Google
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => logout()}
              className="min-h-[42px] px-4 rounded-xl bg-[#F7F6F2] border border-[#E3E5E8] text-[#181B1D] font-semibold text-xs sm:text-sm cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={closeGuestGate}
              className="min-h-[42px] px-4 rounded-xl text-[#64676D] hover:text-[#181B1D] font-semibold text-xs sm:text-sm cursor-pointer"
            >
              Continue as Guest
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function LegacyKojiRouter({ forceBackOffice }: { forceBackOffice: boolean }) {
  const { route, customer, siteConfig, navigate } = useKoji();
  const isGuestRestricted = customer.isGuest || !customer.isAuthenticated;
  const [showFrontLanding, setShowFrontLanding] = useState(true);
  const [lang, setLang] = useState<'ID' | 'EN'>('EN');
  const toggleLang = () => setLang((prev) => (prev === 'ID' ? 'EN' : 'ID'));
  const [storefrontBrand, setStorefrontBrand] = useState<{
    brandName?: string;
    tagline?: string;
    primaryColor?: string;
    tenantId?: string;
  }>({});
  const [storefrontError, setStorefrontError] = useState<string | null>(null);

  useEffect(() => {
    if (forceBackOffice) return;
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const pathMatch = window.location.pathname.toLowerCase().match(/^\/s\/([a-z0-9-]+)/);
    const explicitSlug = pathMatch?.[1] || params.get('slug') || '';
    const explicitTenant = params.get('tenant') || params.get('tenantId') || '';

    const resolveUrl = explicitSlug
      ? `/api/public/resolve-tenant?slug=${encodeURIComponent(explicitSlug)}`
      : explicitTenant
        ? `/api/public/resolve-tenant?tenantId=${encodeURIComponent(explicitTenant)}`
        : `/api/public/resolve-tenant?host=${encodeURIComponent(window.location.hostname)}`;

    fetch(resolveUrl)
      .then(async (res) => ({ ok: res.ok, status: res.status, data: await res.json().catch(() => null) }))
      .then(({ ok, status, data }) => {
        if (!active) return;
        if (!ok || !data?.resolved) {
          // Only show unresolved error when user explicitly navigated to /s/:slug or a non-localhost domain
          const host = window.location.hostname.toLowerCase();
          const isLocal = host === 'localhost' || host === '127.0.0.1';
          if (explicitSlug || explicitTenant || !isLocal || status === 403) {
            setStorefrontError(data?.error || 'Storefront could not be resolved for this domain or tenant slug.');
          }
          return;
        }
        setStorefrontError(null);
        setStorefrontBrand({
          tenantId: data.tenantId,
          brandName: data.storefront?.brandName,
          tagline: data.storefront?.tagline,
          primaryColor: data.storefront?.primaryColor,
        });
      })
      .catch(() => {
        // Leave default shell error-free during offline preview
      });
    return () => {
      active = false;
    };
  }, [forceBackOffice]);

  if (!forceBackOffice && storefrontError) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] text-[#181B1D] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E3E5E8] rounded-2xl p-8 text-center space-y-3 shadow-sm">
          <h1 className="text-xl font-extrabold text-[#181B1D]">Storefront Unavailable</h1>
          <p className="text-sm text-[#64676D]">{storefrontError}</p>
          <a
            href="/"
            className="inline-flex items-center justify-center px-5 h-10 rounded-xl bg-[#E85B19] text-white text-xs font-bold hover:bg-[#CE480F]"
          >
            Back to USEKOJI
          </a>
        </div>
      </div>
    );
  }

  if (forceBackOffice || route === 'back_office') {
    return (
      <div className="min-h-[100dvh] w-full max-w-full overflow-x-clip bg-[#F7F6F2] text-[#181B1D] flex flex-col">
        <main className="flex-1 w-full">
          <Suspense fallback={<ShellFallback label="Loading Tenant Back Office..." />}>
            <BackOfficeView />
          </Suspense>
        </main>
        <ToastOverlay />
      </div>
    );
  }

  const showingFrontEntry = isGuestRestricted && showFrontLanding && (route === 'auth' || !route);

  const isPlatformHost =
    typeof window !== 'undefined' &&
    window.location.hostname.toLowerCase() === 'usekoji.rawdigital.tech';

  const renderView = () => {
    if (isGuestRestricted) {
      if (showingFrontEntry) {
        if (isPlatformHost) {
          window.location.replace('/');
          return <ShellFallback label="Redirecting to KOJI..." />;
        }
        return (
          <KojiFrontLanding
            lang={lang}
            onToggleLang={toggleLang}
            onExplore={() => {
              setShowFrontLanding(false);
              navigate('auth');
            }}
            customLogoUrl={siteConfig.branding.customLogoUrl}
            brandName={storefrontBrand.brandName || siteConfig.storeInfo.name || 'KOJI Storefront'}
            tagline={storefrontBrand.tagline || siteConfig.storeInfo.address}
            primaryColor={storefrontBrand.primaryColor || '#E85B19'}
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
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F7F6F2] text-[#181B1D] flex flex-col">
      {!showingFrontEntry && <OfflineIndicator />}
      {!showingFrontEntry && <DesktopHeader />}
      <main className="flex-1 w-full max-w-full overflow-x-clip">
        <Suspense fallback={<ShellFallback label="Loading Storefront..." />}>
          {renderView()}
        </Suspense>
      </main>
      {!showingFrontEntry && <MobileBottomNav />}
      <SlideDrawer />
      <QrScannerModal />
      <GuestGateModal />
      <Suspense fallback={null}>
        <MemberOnboardingModal />
      </Suspense>
      {route !== 'chat' && (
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

export default function LegacyTenantAppShell({ forceBackOffice = false }: { forceBackOffice?: boolean }) {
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
            Google Maps Platform quota reached. Visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for account instructions.
          </span>
        </div>
      )}
      <LegacyKojiRouter forceBackOffice={forceBackOffice} />
    </KojiProvider>
  );
}
