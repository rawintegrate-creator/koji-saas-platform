import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Unregister any legacy precaching Service Workers and clear stale Workbox caches
// so SPA routes (/signup, /backoffice, /t/:slug, /tv/:slug) always load the live bundle.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker
    .getRegistrations()
    .then(async (registrations) => {
      let unregisteredAny = false;
      for (const reg of registrations) {
        const ok = await reg.unregister().catch(() => false);
        if (ok) unregisteredAny = true;
      }
      if ('caches' in window) {
        const keys = await caches.keys().catch(() => [] as string[]);
        await Promise.all(
          keys
            .filter((k) => k.includes('workbox') || k.includes('koji') || k.includes('precache'))
            .map((k) => caches.delete(k).catch(() => false))
        );
      }
      if ((hadController || unregisteredAny) && !sessionStorage.getItem('koji_sw_cleaned_v1')) {
        sessionStorage.setItem('koji_sw_cleaned_v1', '1');
        window.location.reload();
      }
    })
    .catch(() => undefined);
}

// Tier 1 Demo Key quota & auth failure listener for Google Maps Platform
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

createRoot(document.getElementById('root')!).render(<App />);
