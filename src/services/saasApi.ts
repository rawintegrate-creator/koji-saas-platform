export interface SaasContextResponse {
  actor: {
    email: string;
    name: string;
    isPlatformOperator: boolean;
    platformRole: string | null;
  };
  memberships: Array<{
    id: string;
    tenantId: string;
    tenantName: string;
    tenantSlug: string;
    tenantStatus: string;
    websiteType: 'flagship_3d' | 'standard_builder';
    isFlagship: boolean;
    role: string;
    branchScope: 'all' | 'restricted';
  }>;
  activeTenant: {
    id: string;
    name: string;
    slug: string;
    status: string;
    websiteType: 'flagship_3d' | 'standard_builder';
    isFlagship: boolean;
    role: string;
  } | null;
  branches: Array<{
    id: string;
    code: string;
    name: string;
    address: string;
    phone: string;
    opening_hours: string;
    status: string;
    is_primary: number;
  }>;
  subscription: {
    id: string;
    plan_name: string;
    plan_code: string;
    status: string;
    billing_cycle: string;
    price_idr: number;
    max_branches: number;
    max_staff: number;
    max_products: number;
    features: string[];
  } | null;
}

export class SaasApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function formatIdrCompact(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

export function createSaasApiClient(opts: {
  getBearerToken: () => string | null;
  getActiveTenantId: () => string | null;
  getActiveBranchId: () => string | null;
}) {
  async function request<T = any>(
    url: string,
    init?: RequestInit & { skipTenantHeader?: boolean }
  ): Promise<T> {
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
      ...(init?.headers as Record<string, string> | undefined),
    };
    const token = opts.getBearerToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (!init?.skipTenantHeader) {
      const tid = opts.getActiveTenantId();
      if (tid) headers['X-Tenant-Id'] = tid;
      const bid = opts.getActiveBranchId();
      if (bid) headers['X-Branch-Id'] = bid;
    }
    if (init?.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, {
      ...init,
      credentials: 'include',
      headers,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      throw new SaasApiError(json?.error || `Request failed (${res.status})`, res.status, json?.code);
    }
    return json as T;
  }

  return {
    request,
    getContext: () => request<SaasContextResponse>('/api/saas/context'),
    getDashboard: () => request<any>('/api/saas/dashboard'),
    getBranches: () => request<{ branches: any[] }>('/api/saas/branches'),
    createBranch: (body: { name: string; code: string; address?: string; phone?: string; openingHours?: string }) =>
      request('/api/saas/branches', { method: 'POST', body: JSON.stringify(body) }),
    getMembers: () => request<{ members: any[] }>('/api/saas/members'),
    addMember: (body: { email: string; name?: string; role: string; branchScope: 'all' | 'restricted'; branchIds?: string[] }) =>
      request('/api/saas/members', { method: 'POST', body: JSON.stringify(body) }),
    getInvitations: () => request<{ invitations: any[] }>('/api/saas/invitations'),
    createInvitation: (body: { email: string; name?: string; role: string; branchScope: 'all' | 'restricted'; branchIds?: string[] }) =>
      request<{ id: string; email: string; role: string; expiresAt: number; inviteTokenOnce: string }>('/api/saas/invitations', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    getAuditLogs: () => request<{ logs: any[] }>('/api/saas/audit-logs'),
    getBilling: () => request<any>('/api/saas/billing'),
    getDomains: () => request<{ domains: any[] }>('/api/saas/domains'),
    addDomain: (hostname: string) => request('/api/saas/domains', { method: 'POST', body: JSON.stringify({ hostname }) }),

    // Super Admin
    saOverview: () => request<any>('/api/super-admin/overview', { skipTenantHeader: true }),
    saTenants: (q?: string) => request<{ tenants: any[] }>(`/api/super-admin/tenants${q ? `?q=${encodeURIComponent(q)}` : ''}`, { skipTenantHeader: true }),
    saTenantDetail: (id: string) => request<any>(`/api/super-admin/tenants/${id}`, { skipTenantHeader: true }),
    saCreateTenant: (body: any) => request<any>('/api/super-admin/tenants', { method: 'POST', body: JSON.stringify(body), skipTenantHeader: true }),
    saVerifyActivate: (id: string) => request<any>(`/api/super-admin/tenants/${id}/verify-and-activate`, { method: 'POST', skipTenantHeader: true }),
    saUpdateStatus: (id: string, status: string, reason?: string) => request<any>(`/api/super-admin/tenants/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, reason }), skipTenantHeader: true }),
    saPlans: () => request<{ plans: any[] }>('/api/super-admin/plans', { skipTenantHeader: true }),
    saAssignPlan: (tenantId: string, planCode: string, billingCycle: 'monthly' | 'annual') => request<any>(`/api/super-admin/subscriptions/${tenantId}/assign`, { method: 'POST', body: JSON.stringify({ planCode, billingCycle }), skipTenantHeader: true }),
    saCreateSupportGrant: (tenantId: string, reason: string, durationMinutes: number) => request<any>('/api/super-admin/support-grants', { method: 'POST', body: JSON.stringify({ tenantId, reason, durationMinutes }), skipTenantHeader: true }),
    saUsers: () => request<any>('/api/super-admin/users', { skipTenantHeader: true }),
    saAuditLogs: () => request<{ logs: any[] }>('/api/super-admin/audit-logs', { skipTenantHeader: true }),
    saBilling: () => request<any>('/api/super-admin/billing', { skipTenantHeader: true }),
    saIntegrations: () => request<any>('/api/super-admin/integrations', { skipTenantHeader: true }),
    saCreateApiKey: (name: string, tenantId?: string) => request<any>('/api/super-admin/api-keys', { method: 'POST', body: JSON.stringify({ name, tenantId }), skipTenantHeader: true }),

    // Website Builder
    getWebsiteConfig: () => request<any>('/api/website/config'),
    saveWebsiteDraft: (draft: any, templateId?: string) => request<any>('/api/website/draft', { method: 'PUT', body: JSON.stringify({ draft, templateId }) }),
    publishWebsite: (note?: string) => request<any>('/api/website/publish', { method: 'POST', body: JSON.stringify({ note }) }),
    rollbackWebsite: (version: number) => request<any>(`/api/website/rollback/${version}`, { method: 'POST' }),
    createBlogPost: (body: any) => request<any>('/api/website/blog', { method: 'POST', body: JSON.stringify(body) }),
    createFaq: (question: string, answer: string) => request<any>('/api/website/faq', { method: 'POST', body: JSON.stringify({ question, answer }) }),
    deleteFaq: (id: string) => request<any>(`/api/website/faq/${id}`, { method: 'DELETE' }),

    // Native Commerce
    commerceAnalytics: () => request<any>('/api/commerce/analytics'),
    commerceProducts: (q?: string, status?: string) => {
      const p = new URLSearchParams();
      if (q) p.set('q', q);
      if (status) p.set('status', status);
      return request<{ products: any[] }>(`/api/commerce/products${p.toString() ? `?${p}` : ''}`);
    },
    createProduct: (body: any) => request<any>('/api/commerce/products', { method: 'POST', body: JSON.stringify(body) }),
    updateProduct: (id: string, body: any) => request<any>(`/api/commerce/products/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    deleteProduct: (id: string) => request<any>(`/api/commerce/products/${id}`, { method: 'DELETE' }),
    updateProductChannels: (id: string, channels: string[]) =>
      request<{ ok: boolean; id: string; channels: string[] }>(`/api/commerce/products/${encodeURIComponent(id)}/channels`, {
        method: 'PATCH',
        body: JSON.stringify({ channels }),
      }),
    adjustProductStock: (id: string, delta: number, reason?: string) =>
      request<{ ok: boolean; id: string; stockQty: number; delta: number }>(
        `/api/commerce/products/${encodeURIComponent(id)}/adjust-stock`,
        {
          method: 'POST',
          body: JSON.stringify({ delta, reason: reason || 'Quick adjustment from Commerce Studio' }),
        }
      ),
    bulkUpdateProducts: (ids: string[], status?: string, category?: string) => request<any>('/api/commerce/products/bulk-update', { method: 'POST', body: JSON.stringify({ ids, status, category }) }),
    importProducts: (products: any[]) => request<any>('/api/commerce/products/import', { method: 'POST', body: JSON.stringify({ products }) }),
    commerceCollections: () => request<{ collections: any[] }>('/api/commerce/collections'),
    createCollection: (body: any) => request<any>('/api/commerce/collections', { method: 'POST', body: JSON.stringify(body) }),
    commerceCustomers: (q?: string) => request<{ customers: any[] }>(`/api/commerce/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`),
    createCustomer: (body: any) => request<any>('/api/commerce/customers', { method: 'POST', body: JSON.stringify(body) }),
    commerceDiscounts: () => request<{ discounts: any[] }>('/api/commerce/discounts'),
    createDiscount: (body: any) => request<any>('/api/commerce/discounts', { method: 'POST', body: JSON.stringify(body) }),
    deleteDiscount: (id: string) => request<any>(`/api/commerce/discounts/${id}`, { method: 'DELETE' }),
    commercePaymentConfig: () => request<any>('/api/commerce/payment-config'),
    updatePaymentConfig: (body: any) => request<any>('/api/commerce/payment-config', { method: 'PUT', body: JSON.stringify(body) }),
    commerceOrders: (status?: string) => request<{ orders: any[] }>(`/api/commerce/orders${status ? `?status=${encodeURIComponent(status)}` : ''}`),
    commerceOrderDetail: (id: string) => request<any>(`/api/commerce/orders/${id}`),
    createOrder: (body: any) => request<any>('/api/commerce/orders', { method: 'POST', body: JSON.stringify(body) }),
    updateOrder: (id: string, body: any) => request<any>(`/api/commerce/orders/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

    // Inbox, AI, Hospitality
    inboxOverview: () => request<any>('/api/inbox/overview'),
    createConversation: (body: any) => request<any>('/api/inbox/conversations', { method: 'POST', body: JSON.stringify(body) }),
    getConversationMessages: (id: string) => request<any>(`/api/inbox/conversations/${id}/messages`),
    sendInboxMessage: (id: string, body: string, isInternalNote = false) => request<any>(`/api/inbox/conversations/${id}/messages`, { method: 'POST', body: JSON.stringify({ body, isInternalNote }) }),
    updateConversation: (id: string, body: any) => request<any>(`/api/inbox/conversations/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

    aiOverview: () => request<any>('/api/ai/overview'),
    aiAssist: (prompt: string, assistantType: string) => request<any>('/api/ai/assist', { method: 'POST', body: JSON.stringify({ prompt, assistantType }) }),
    aiCreateApproval: (actionType: string, summary: string, payload?: any) => request<any>('/api/ai/approvals', { method: 'POST', body: JSON.stringify({ actionType, summary, payload }) }),
    aiReviewApproval: (id: string, decision: 'approved' | 'rejected', note?: string) => request<any>(`/api/ai/approvals/${id}`, { method: 'PATCH', body: JSON.stringify({ decision, note }) }),

    hospitalityOverview: () => request<any>('/api/hospitality/overview'),
    createRoom: (body: any) => request<any>('/api/hospitality/rooms', { method: 'POST', body: JSON.stringify(body) }),
    updateRoomStatus: (id: string, status: string) => request<any>(`/api/hospitality/rooms/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    createHospitalityReservation: (body: any) => request<any>('/api/hospitality/reservations', { method: 'POST', body: JSON.stringify(body) }),

    // Reference-adapted domains: Double-Entry Finance, Stock Ledger, Returns, Inbox SLA/Saved Replies, CRM, Automations, BI
    financeCoa: () => request<{ accounts: any[] }>('/api/finance/coa'),
    postJournal: (body: { memo?: string; lines: Array<{ accountCode?: string; accountId?: string; debitIdr?: number; creditIdr?: number }> }) =>
      request<any>('/api/finance/journal', { method: 'POST', body: JSON.stringify(body) }),
    financePnl: () => request<any>('/api/finance/reports/pnl'),
    financeTrialBalance: () => request<any>('/api/finance/reports/trial-balance'),
    recordStockMovement: (body: { productId: string; movementType: string; qtyDelta: number; note?: string }) =>
      request<any>('/api/inventory/movements', { method: 'POST', body: JSON.stringify(body) }),
    inventoryLedger: (productId?: string) =>
      request<{ movements: any[] }>(`/api/inventory/ledger${productId ? `?productId=${encodeURIComponent(productId)}` : ''}`),
    createOrderReturn: (orderId: string, body: any) =>
      request<any>(`/api/commerce/orders/${orderId}/returns`, { method: 'POST', body: JSON.stringify(body) }),
    inboxSavedReplies: () => request<{ replies: any[] }>('/api/inbox/saved-replies'),
    createSavedReply: (body: { shortcode: string; title: string; content: string }) =>
      request<any>('/api/inbox/saved-replies', { method: 'POST', body: JSON.stringify(body) }),
    deleteSavedReply: (id: string) => request<any>(`/api/inbox/saved-replies/${id}`, { method: 'DELETE' }),
    inboxAnalytics: () => request<any>('/api/inbox/analytics'),
    crmSegments: () => request<any>('/api/crm/segments'),
    updateCrmCustomer: (id: string, body: any) => request<any>(`/api/crm/customers/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    automationRules: () => request<{ rules: any[] }>('/api/automations/rules'),
    createAutomationRule: (body: { name: string; triggerEvent: string; actionType: string }) =>
      request<any>('/api/automations/rules', { method: 'POST', body: JSON.stringify(body) }),
    triggerAutomation: (body: { triggerEvent: string; idempotencyKey?: string; payload?: Record<string, unknown> }) =>
      request<any>('/api/automations/trigger', { method: 'POST', body: JSON.stringify(body) }),
    automationRuns: () => request<{ runs: any[] }>('/api/automations/runs'),
    biAnalytics: () => request<{ tenantId: string; metrics: any }>('/api/analytics/bi'),

    // Unified Catalog Bridge (Menu <-> Native Commerce)
    syncMenuToCommerce: (items?: any[]) =>
      request<{ ok: boolean; synced: number; updated: number; total: number; lastSyncedAt?: number }>('/api/commerce/sync-menu', {
        method: 'POST',
        body: JSON.stringify(items ? { items } : {}),
      }),
    catalogBridge: () =>
      request<{
        tenantId: string;
        commerceCount: number;
        menuCount: number;
        linkedCount: number;
        unmappedCommerceCount: number;
        priceDiffCount: number;
        unmappedMenuCount: number;
        lastSyncedAt: number | null;
        items: Array<{
          commerceProductId: string;
          menuItemId: string | null;
          title: string;
          sku: string;
          category: string;
          commercePriceIdr: number;
          menuPriceIdr: number | null;
          stockQty: number;
          status: 'synced' | 'pending_pull' | 'price_changed' | 'conflict';
        }>;
        unmappedMenuItems: Array<{ id: string; title: string; category: string; priceIdr: number; syncStatus: string }>;
      }>('/api/commerce/catalog-bridge'),
    importCommerceToMenu: (productIds?: string[]) =>
      request<{ ok: boolean; inserted: number; updated: number; total: number; lastSyncedAt: number }>('/api/commerce/import-to-menu', {
        method: 'POST',
        body: JSON.stringify(productIds && productIds.length > 0 ? { productIds } : {}),
      }),

    // Transaction Engine: Outbox (Trigger.dev), Unified KDS, POS Split-Tender, Versioned Recipe BOM
    txOutbox: (status?: string) =>
      request<{ events: any[] }>(`/api/transactions/outbox${status ? `?status=${encodeURIComponent(status)}` : ''}`),
    txReplayOutbox: (eventId: string) =>
      request<any>(`/api/transactions/outbox/replay/${encodeURIComponent(eventId)}`, { method: 'POST' }),
    kdsTickets: (status?: string) =>
      request<{ tickets: any[] }>(`/api/kds/tickets${status ? `?status=${encodeURIComponent(status)}` : ''}`),
    kdsUpdateStatus: (id: string, status: string) =>
      request<any>(`/api/kds/tickets/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    posSplitComplete: (body: any) =>
      request<any>('/api/pos/orders/complete', { method: 'POST', body: JSON.stringify(body) }),
    posVoidOrder: (id: string, reason?: string) =>
      request<any>(`/api/pos/orders/${encodeURIComponent(id)}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason || 'Voided from back office' }),
      }),
    bomIngredients: () => request<{ ingredients: any[] }>('/api/inventory/ingredients'),
    createBomIngredient: (body: any) =>
      request<any>('/api/inventory/ingredients', { method: 'POST', body: JSON.stringify(body) }),
    lowStockIngredients: () => request<{ ingredients: any[] }>('/api/inventory/low-stock-ingredients'),
    recipeVersions: (productId?: string) =>
      request<{ recipes: any[] }>(`/api/recipes/versions${productId ? `?productId=${encodeURIComponent(productId)}` : ''}`),
    createRecipeVersion: (body: any) =>
      request<any>('/api/recipes/versions', { method: 'POST', body: JSON.stringify(body) }),

    // TOTP MFA Security
    mfaStatus: () => request<{ enabled: boolean; verifiedAt: number | null; recoveryCodesRemaining: number }>('/api/saas/mfa/status'),
    mfaEnroll: () => request<{ secret: string; otpauthUri: string; recoveryCodesOnce: string[] }>('/api/saas/mfa/enroll', { method: 'POST' }),
    mfaVerify: (code: string) => request<any>('/api/saas/mfa/verify', { method: 'POST', body: JSON.stringify({ code }) }),
    mfaRotateRecovery: (code: string) =>
      request<{ ok: boolean; recoveryCodesOnce: string[] }>('/api/saas/mfa/recovery-codes/rotate', {
        method: 'POST',
        body: JSON.stringify({ code }),
      }),
    mfaDisable: (code: string) => request<any>('/api/saas/mfa/disable', { method: 'POST', body: JSON.stringify({ code }) }),

    // Runtime readiness probe
    systemReady: () => request<any>('/api/ready'),

    // Content Calendar & Campaign Planner
    marketingCalendar: (params?: { month?: string; channel?: string; status?: string }) => {
      const qs = new URLSearchParams();
      if (params?.month) qs.set('month', params.month);
      if (params?.channel) qs.set('channel', params.channel);
      if (params?.status) qs.set('status', params.status);
      const q = qs.toString();
      return request<{ items: any[] }>(`/api/marketing/calendar${q ? `?${q}` : ''}`);
    },
    createCalendarItem: (body: any) =>
      request<{ item: any }>('/api/marketing/calendar', { method: 'POST', body: JSON.stringify(body) }),
    updateCalendarItem: (id: string, body: any) =>
      request<{ item: any }>(`/api/marketing/calendar/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    deleteCalendarItem: (id: string) =>
      request<{ ok: boolean }>(`/api/marketing/calendar/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    // Smart TV Digital Signage
    tvConfig: () => request<{ config: any }>('/api/tv/config'),
    updateTvConfig: (body: any) =>
      request<any>('/api/tv/config', { method: 'PUT', body: JSON.stringify(body) }),

    // In-Store Music & Ambience Player (RAW OS Music)
    musicSearch: (q: string, kind: 'all' | 'ytmusic' | 'song' | 'radio' = 'ytmusic') =>
      request<{
        query: string;
        results: Array<{
          id: string;
          videoId?: string;
          title: string;
          artist: string;
          album: string;
          durationLabel?: string;
          artworkUrl: string;
          sourceType: 'stream_url';
          audioUrl: string;
          durationSec: number;
          kind: 'youtube_music' | 'song_preview' | 'live_radio';
        }>;
        ytCount?: number;
        songsCount: number;
        radiosCount: number;
      }>(`/api/music/search?q=${encodeURIComponent(q)}&kind=${encodeURIComponent(kind)}`),
    musicLibrary: () => request<{ playlists: any[]; tracks: any[] }>('/api/music/library'),
    createMusicPlaylist: (body: any) =>
      request<{ playlist: any }>('/api/music/playlists', { method: 'POST', body: JSON.stringify(body) }),
    deleteMusicPlaylist: (id: string) =>
      request<{ ok: boolean }>(`/api/music/playlists/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    createMusicTrack: (body: any) =>
      request<{ track: any }>('/api/music/tracks', { method: 'POST', body: JSON.stringify(body) }),
    deleteMusicTrack: (id: string) =>
      request<{ ok: boolean }>(`/api/music/tracks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  };
}

export type SaasApiClient = ReturnType<typeof createSaasApiClient>;
