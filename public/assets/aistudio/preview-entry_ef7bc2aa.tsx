import { createRoot } from 'react-dom/client';
import type { ComponentType } from 'react';
import './index.css';

// DEV-ONLY preview router. Not part of the shipping bundle.
// open /preview.html?mode=backoffice
const params = new URLSearchParams(window.location.search);
const mode = params.get('mode') || 'backoffice';

const loader =
  mode === 'backoffice' ? () => import('./components/BackOfficePreview') : () => import('./components/BackOfficePreview');

type PreviewModule = {
  BackOfficePreview?: ComponentType;
};

void loader().then((mod: PreviewModule) => {
  const Comp = mod.BackOfficePreview;
  if (!Comp) {
    document.getElementById('root')!.textContent = 'Preview module not found for mode: ' + mode;
    return;
  }
  createRoot(document.getElementById('root')!).render(<Comp />);
});
