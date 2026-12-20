import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { BackOffice } from './components/BackOffice.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installGlobalErrorNotice } from './utils/globalErrorNotice.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from './firebase.ts';
import {
  DEFAULT_QR_TABLES,
  DEFAULT_STORE_CONFIG,
  INITIAL_KOJI_PRODUCTS,
  type KojiProduct,
  type QrTable,
  type StaffRole,
  type StoreConfig,
} from './data/kojiData.ts';
import { DEFAULT_QR_ENTRIES, type QrEntry } from './data/kojiGrowthData.ts';
import './index.css';

installGlobalErrorNotice();

/**
 * Koji Back Office — standalone entry.
 * Replaces the App.tsx data layer with only what the back office consumes:
 * role resolution (admins doc / bootstrap owner) plus products, qrTables,
 * qrEntries and storeConfig. All operational listeners live in BackOffice.tsx.
 */
function BackOfficeRoot() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [products, setProducts] = useState<KojiProduct[]>(INITIAL_KOJI_PRODUCTS);
  const [qrTables, setQrTables] = useState<QrTable[]>(DEFAULT_QR_TABLES);
  const [qrEntries, setQrEntries] = useState<QrEntry[]>(DEFAULT_QR_ENTRIES);
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(DEFAULT_STORE_CONFIG);
  const [hasFirestoreProducts, setHasFirestoreProducts] = useState(false);
  const [hasFirestoreQrTables, setHasFirestoreQrTables] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setIsAdmin(false);
        setStaffRole(null);
        setAuthReady(true);
        return;
      }
      if (u.email === BOOTSTRAP_ADMIN_EMAIL && u.emailVerified) {
        setIsAdmin(true);
        setStaffRole('owner');
        setAuthReady(true);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'admins', u.uid));
        if (snap.exists() && snap.data().active === true) {
          setIsAdmin(true);
          setStaffRole((snap.data().role as StaffRole) || 'barista');
        } else {
          setIsAdmin(false);
          setStaffRole(null);
        }
      } catch {
        setIsAdmin(false);
        setStaffRole(null);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !user || !isAdmin) return undefined;
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'products'), orderBy('sortOrder', 'asc')),
        (snap) => {
          if (!snap.empty) {
            setHasFirestoreProducts(true);
            setProducts(snap.docs.map((d) => ({ ...(d.data() as KojiProduct), id: d.id })));
          } else {
            setHasFirestoreProducts(false);
            setProducts(INITIAL_KOJI_PRODUCTS);
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'products')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'qrTables'), orderBy('tableCode', 'asc')),
        (snap) => {
          if (!snap.empty) {
            setHasFirestoreQrTables(true);
            setQrTables(snap.docs.map((d) => ({ ...(d.data() as QrTable), id: d.id })));
          } else {
            setHasFirestoreQrTables(false);
            setQrTables(DEFAULT_QR_TABLES);
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'qrTables')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'qrEntries'),
        (snap) => {
          if (!snap.empty) {
            setQrEntries(snap.docs.map((d) => ({ ...(d.data() as Omit<QrEntry, 'id'>), id: d.id })));
          } else {
            setQrEntries(DEFAULT_QR_ENTRIES);
          }
        },
        () => setQrEntries(DEFAULT_QR_ENTRIES)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'storeConfig', 'main'),
        (snap) => {
          if (snap.exists()) {
            setStoreConfig({ ...DEFAULT_STORE_CONFIG, ...(snap.data() as Partial<StoreConfig>) });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'storeConfig/main')
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [authReady, user, isAdmin]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#14261C] text-[#F7F6F2] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-mono opacity-70">
          <Loader2 className="w-5 h-5 animate-spin" /> Memuat Koji Back Office...
        </div>
      </div>
    );
  }

  return (
    <BackOffice
      user={user}
      isAdmin={isAdmin}
      staffRole={staffRole}
      products={products}
      qrTables={qrTables}
      qrEntries={qrEntries}
      storeConfig={storeConfig}
      hasFirestoreProducts={hasFirestoreProducts}
      hasFirestoreQrTables={hasFirestoreQrTables}
      onBackToStorefront={() => {
        window.location.href = 'https://koji-space.app';
      }}
    />
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <BackOfficeRoot />
  </ErrorBoundary>
);
