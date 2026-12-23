import type { KojiOrder, OrderStatus, PaymentStatus } from '../data/kojiOpsData';

export type LiveEventName =
  | 'connected'
  | 'orders:updated'
  | 'site-config:updated'
  | 'group-orders:updated'
  | 'staff:updated'
  | 'members:updated'
  | 'backoffice:updated'
  | 'shifts:updated'
  | 'chat:message'
  | 'chat:read'
  | 'notifications:updated'
  | 'notifications:event';

export interface DailyShiftSummary {
  rangeDays: 1 | 7 | 30;
  generatedAt: number;
  generatedBy: string;
  metrics: {
    revenue: number;
    grossSubtotal: number;
    totalDiscount: number;
    orderCount: number;
    paidCount: number;
    pendingCount: number;
    cancelledCount: number;
    refundedCount?: number;
    refundedAmount?: number;
    aov: number;
  };
  paymentBreakdown: Array<{ method: string; count: number; total: number }>;
  channelBreakdown: Array<{ channel: string; count: number; total: number }>;
  topProducts: Array<{ name: string; qty: number; revenue: number }>;
  lowStockProducts: Array<{
    id: string;
    name: string;
    stock: number | null;
    available: boolean;
  }>;
}

function buildHeaders(bearerToken?: string | null, includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }
  return headers;
}

export async function fetchServerOpsOrders(bearerToken?: string | null): Promise<KojiOrder[]> {
  const resp = await fetch('/api/ops/orders', {
    credentials: 'include',
    headers: buildHeaders(bearerToken),
  });
  if (!resp.ok) {
    const data = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Gagal memuat daftar pesanan server.');
  }
  const data = (await resp.json()) as { orders?: KojiOrder[] };
  return Array.isArray(data.orders) ? data.orders : [];
}

export async function fetchTrackedOrderStatuses(
  orderIds: string[]
): Promise<Array<Partial<KojiOrder> & { id: string; status: OrderStatus; paymentStatus: PaymentStatus }>> {
  const clean = orderIds.map((id) => id.trim()).filter(Boolean).slice(0, 50);
  if (clean.length === 0) return [];
  const resp = await fetch(`/api/ops/orders?orderIds=${encodeURIComponent(clean.join(','))}`, {
    credentials: 'include',
    headers: buildHeaders(),
  });
  if (!resp.ok) return [];
  const data = (await resp.json()) as {
    orders?: Array<Partial<KojiOrder> & { id: string; status: OrderStatus; paymentStatus: PaymentStatus }>;
  };
  return Array.isArray(data.orders) ? data.orders : [];
}

export async function createServerOpsOrder(
  payload: Record<string, unknown>,
  bearerToken?: string | null
): Promise<{ order: KojiOrder; stockUpdated: boolean }> {
  const resp = await fetch('/api/ops/orders', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    order?: KojiOrder;
    stockUpdated?: boolean;
    error?: string;
  };
  if (!resp.ok || !data.order) {
    throw new Error(data.error || 'Gagal menyimpan pesanan ke server.');
  }
  return { order: data.order, stockUpdated: Boolean(data.stockUpdated) };
}

export async function patchServerOpsOrder(
  orderId: string,
  payload: Record<string, unknown>,
  bearerToken?: string | null
): Promise<KojiOrder> {
  const resp = await fetch(`/api/ops/orders/${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as { order?: KojiOrder; error?: string };
  if (!resp.ok || !data.order) {
    throw new Error(data.error || 'Gagal memperbarui status pesanan.');
  }
  return data.order;
}

export async function deleteServerOpsOrder(
  orderId: string,
  bearerToken?: string | null
): Promise<void> {
  const resp = await fetch(`/api/ops/orders/${encodeURIComponent(orderId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildHeaders(bearerToken),
  });
  if (!resp.ok) {
    const data = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Gagal menghapus pesanan.');
  }
}

export async function fetchDailyShiftSummary(
  rangeDays: 1 | 7 | 30,
  bearerToken?: string | null
): Promise<DailyShiftSummary> {
  const resp = await fetch(`/api/ops/summary?rangeDays=${rangeDays}`, {
    credentials: 'include',
    headers: buildHeaders(bearerToken),
  });
  const data = (await resp.json().catch(() => ({}))) as DailyShiftSummary & { error?: string };
  if (!resp.ok || !data.metrics) {
    throw new Error(data.error || 'Gagal memuat laporan shift.');
  }
  return data;
}

const ALL_LIVE_EVENTS: LiveEventName[] = [
  'connected',
  'orders:updated',
  'site-config:updated',
  'group-orders:updated',
  'staff:updated',
  'members:updated',
  'backoffice:updated',
  'shifts:updated',
  'chat:message',
  'chat:read',
  'notifications:updated',
  'notifications:event',
];

export function subscribeLiveEvents(
  handlers: Partial<Record<LiveEventName, (payload: Record<string, unknown>) => void>>,
  options?: { onReconnect?: () => void }
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => undefined;
  }

  let closed = false;
  let source: EventSource | null = null;
  let retryTimer: number | null = null;
  let retryAttempt = 0;
  let hasConnectedOnce = false;

  const scheduleReconnect = () => {
    if (closed || retryTimer !== null) return;
    const baseMs = Math.min(15000, 1000 * Math.pow(2, retryAttempt));
    const jitterMs = Math.floor(Math.random() * 500);
    retryAttempt = Math.min(retryAttempt + 1, 5);
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      connect();
    }, baseMs + jitterMs);
  };

  const connect = () => {
    if (closed) return;
    try {
      source = new EventSource('/api/live/events', { withCredentials: true });
    } catch {
      scheduleReconnect();
      return;
    }

    source.addEventListener('connected', (msg) => {
      const wasReconnect = hasConnectedOnce;
      hasConnectedOnce = true;
      retryAttempt = 0;
      let parsed: Record<string, unknown> = {};
      try {
        parsed = msg instanceof MessageEvent && msg.data
          ? (JSON.parse(msg.data) as Record<string, unknown>)
          : {};
      } catch {
        parsed = {};
      }
      handlers.connected?.(parsed);
      if (wasReconnect) {
        options?.onReconnect?.();
      }
    });

    for (const ev of ALL_LIVE_EVENTS) {
      if (ev === 'connected') continue;
      const cb = handlers[ev];
      if (!cb) continue;
      source.addEventListener(ev, (msg) => {
        try {
          const parsed = msg instanceof MessageEvent && msg.data
            ? (JSON.parse(msg.data) as Record<string, unknown>)
            : {};
          cb(parsed);
        } catch {
          cb({});
        }
      });
    }

    source.onerror = () => {
      if (source) {
        source.close();
        source = null;
      }
      scheduleReconnect();
    };
  };

  connect();

  return () => {
    closed = true;
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (source) {
      source.close();
      source = null;
    }
  };
}
