import React, { useState } from 'react';
import { KojiMarketingLanding } from './components/marketing/KojiMarketingLanding';
import { KojiAuthScreen } from './components/auth/KojiAuthScreen';
import { SuperadminPortal } from './components/experiences/SuperadminPortal';
import { TenantBackOfficePortal } from './components/experiences/TenantBackOfficePortal';
import { StaffExperiencePortal } from './components/experiences/StaffExperiencePortal';
import { KojiRndStudioPortal } from './components/experiences/KojiRndStudioPortal';
import { PublicStorefrontPortal } from './components/experiences/PublicStorefrontPortal';

export type KojiPortalRoute =
  | 'marketing'
  | 'auth'
  | 'superadmin'
  | 'backoffice'
  | 'staff'
  | 'rnd'
  | 'storefront';

export default function App() {
  const [portal, setPortal] = useState<KojiPortalRoute>('marketing');

  const switchPortal = (next: string) => {
    setPortal(next as KojiPortalRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  switch (portal) {
    case 'auth':
      return (
        <KojiAuthScreen
          onBack={() => switchPortal('marketing')}
          onContinueWorkspace={(role) => switchPortal(role)}
        />
      );
    case 'superadmin':
      return <SuperadminPortal onSwitchPortal={switchPortal} />;
    case 'backoffice':
      return <TenantBackOfficePortal onSwitchPortal={switchPortal} />;
    case 'staff':
      return <StaffExperiencePortal onSwitchPortal={switchPortal} />;
    case 'rnd':
      return <KojiRndStudioPortal onSwitchPortal={switchPortal} />;
    case 'storefront':
      return <PublicStorefrontPortal onBackToSaas={() => switchPortal('marketing')} />;
    case 'marketing':
    default:
      return (
        <KojiMarketingLanding
          onSignIn={() => switchPortal('auth')}
          onOpenPortal={(target) => switchPortal(target)}
        />
      );
  }
}
