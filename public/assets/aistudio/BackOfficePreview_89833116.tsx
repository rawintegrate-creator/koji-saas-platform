import { useState } from 'react';
import { BackOffice } from './BackOffice';
import { DEFAULT_QR_TABLES, DEFAULT_STORE_CONFIG, INITIAL_KOJI_PRODUCTS } from '../data/kojiData';
import { DEFAULT_QR_ENTRIES } from '../data/kojiGrowthData';
import type { User } from 'firebase/auth';

// DEV-ONLY visual harness for the Back Office shell (sidebar / header).
// Not imported by the app; open with VITE__SB_PREVIEW=1 to render this instead.
const fakeUser = {
  uid: 'preview-uid',
  email: 'adhibbagusnf009@gmail.com',
  displayName: 'Adhib Bagus',
  photoURL: 'https://i.pravatar.cc/160?img=12',
  emailVerified: true,
} as unknown as User;

export function BackOfficePreview() {
  const [open, setOpen] = useState(true);
  return (
    <BackOffice
      user={fakeUser}
      isAdmin
      staffRole="owner"
      products={INITIAL_KOJI_PRODUCTS}
      qrTables={DEFAULT_QR_TABLES}
      qrEntries={DEFAULT_QR_ENTRIES}
      storeConfig={DEFAULT_STORE_CONFIG}
      hasFirestoreProducts={false}
      hasFirestoreQrTables={false}
      onBackToStorefront={() => setOpen(false)}
    />
  );
}
