import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  fetchPlatformContext,
  type PlatformContextDto,
} from '../services/platformService';
import { logoutStaffPortal } from '../services/staffPortalAuthService';

interface PortalSessionValue {
  context: PlatformContextDto | null;
  loading: boolean;
  error: string | null;
  activeTenantId: string | null;
  setActiveTenantId: (tenantId: string) => void;
  refresh: (overrideTenantId?: string) => Promise<void>;
  signOut: () => Promise<void>;
  navigatePortal: (path: string) => void;
}

const TENANT_STORAGE_KEY = 'koji-active-tenant-id';

const PortalSessionContext = createContext<PortalSessionValue>({
  context: null,
  loading: true,
  error: null,
  activeTenantId: null,
  setActiveTenantId: () => {},
  refresh: async () => {},
  signOut: async () => {},
  navigatePortal: () => {},
});

export function PortalSessionProvider({
  children,
  onNavigate,
}: {
  children: React.ReactNode;
  onNavigate: (path: string) => void;
}) {
  const [context, setContext] = useState<PlatformContextDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preferredTenantId, setPreferredTenantId] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(TENANT_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const refresh = useCallback(
    async (overrideTenantId?: string) => {
      setLoading(true);
      setError(null);
      try {
        const target = overrideTenantId ?? preferredTenantId ?? undefined;
        const data = await fetchPlatformContext(target);
        setContext(data);
        if (data.activeTenantId) {
          setPreferredTenantId(data.activeTenantId);
          try {
            window.sessionStorage.setItem(TENANT_STORAGE_KEY, data.activeTenantId);
          } catch {
            // ignore storage errors
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load workspace session.');
      } finally {
        setLoading(false);
      }
    },
    [preferredTenantId]
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  const setActiveTenantId = useCallback(
    (tenantId: string) => {
      setPreferredTenantId(tenantId);
      try {
        window.sessionStorage.setItem(TENANT_STORAGE_KEY, tenantId);
      } catch {
        // ignore
      }
      refresh(tenantId);
    },
    [refresh]
  );

  const signOut = useCallback(async () => {
    try {
      await logoutStaffPortal();
    } catch {
      // clear local state even if network fails
    }
    try {
      window.sessionStorage.removeItem(TENANT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setContext({ authenticated: false });
    onNavigate('/auth');
  }, [onNavigate]);

  return (
    <PortalSessionContext.Provider
      value={{
        context,
        loading,
        error,
        activeTenantId: context?.activeTenantId ?? preferredTenantId,
        setActiveTenantId,
        refresh,
        signOut,
        navigatePortal: onNavigate,
      }}
    >
      {children}
    </PortalSessionContext.Provider>
  );
}

export function usePortalSession() {
  return useContext(PortalSessionContext);
}
