export type ChatDeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface UnifiedChatMessage {
  id: string;
  clientMsgId?: string;
  orderId: string;
  senderUid: string;
  senderName: string;
  senderRole: 'customer' | 'staff';
  text: string;
  status: ChatDeliveryStatus;
  createdAt: number;
}

function buildHeaders(opts: {
  bearerToken?: string | null;
  orderNumber?: string;
  senderUid?: string;
  json?: boolean;
}): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (opts.json) headers['Content-Type'] = 'application/json';
  if (opts.bearerToken) headers.Authorization = `Bearer ${opts.bearerToken}`;
  if (opts.orderNumber) headers['X-Order-Number'] = opts.orderNumber;
  if (opts.senderUid) headers['X-Sender-Uid'] = opts.senderUid;
  return headers;
}

export async function fetchOrderChatMessages(
  orderId: string,
  opts: { bearerToken?: string | null; orderNumber?: string; senderUid?: string }
): Promise<UnifiedChatMessage[]> {
  const params = new URLSearchParams();
  if (opts.orderNumber) params.set('orderNumber', opts.orderNumber);
  if (opts.senderUid) params.set('senderUid', opts.senderUid);
  const qs = params.toString();
  const resp = await fetch(
    `/api/chat/${encodeURIComponent(orderId)}/messages${qs ? `?${qs}` : ''}`,
    {
      credentials: 'include',
      headers: buildHeaders(opts),
    }
  );
  if (!resp.ok) {
    const errData = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData.error || 'Gagal memuat riwayat chat.');
  }
  const data = (await resp.json()) as { messages?: UnifiedChatMessage[] };
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function sendOrderChatMessage(
  orderId: string,
  payload: {
    clientMsgId: string;
    senderUid: string;
    senderName: string;
    senderRole: 'customer' | 'staff';
    text: string;
    orderNumber?: string;
  },
  bearerToken?: string | null
): Promise<UnifiedChatMessage> {
  const resp = await fetch(`/api/chat/${encodeURIComponent(orderId)}/messages`, {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders({
      bearerToken,
      orderNumber: payload.orderNumber,
      senderUid: payload.senderUid,
      json: true,
    }),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    message?: UnifiedChatMessage;
    error?: string;
  };
  if (!resp.ok || !data.message) {
    throw new Error(data.error || 'Gagal mengirim pesan.');
  }
  return data.message;
}

export async function markOrderChatRead(
  orderId: string,
  payload: { readerRole: 'customer' | 'staff'; readerUid: string; orderNumber?: string },
  bearerToken?: string | null
): Promise<void> {
  await fetch(`/api/chat/${encodeURIComponent(orderId)}/read`, {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders({
      bearerToken,
      orderNumber: payload.orderNumber,
      senderUid: payload.readerUid,
      json: true,
    }),
    body: JSON.stringify(payload),
  }).catch(() => undefined);
}

export async function fetchChatUnreadSummary(
  bearerToken?: string | null
): Promise<{ byOrder: Record<string, number>; totalUnread: number }> {
  const resp = await fetch('/api/chat/unread-summary', {
    credentials: 'include',
    headers: buildHeaders({ bearerToken }),
  });
  if (!resp.ok) return { byOrder: {}, totalUnread: 0 };
  const data = (await resp.json().catch(() => ({}))) as {
    byOrder?: Record<string, number>;
    totalUnread?: number;
  };
  return {
    byOrder: data.byOrder || {},
    totalUnread: Number(data.totalUnread || 0),
  };
}
