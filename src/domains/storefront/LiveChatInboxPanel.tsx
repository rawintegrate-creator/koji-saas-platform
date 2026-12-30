import React, { useCallback, useEffect, useState } from 'react';
import { MessageCircle, RefreshCw, Send } from 'lucide-react';

interface InboxThread {
  orderId: string;
  orderNumber: string;
  customerName: string;
  orderStatus: string;
  lastMessage: string;
  lastSenderRole: 'customer' | 'staff';
  lastTimestamp: number;
  unreadCount: number;
  messageCount: number;
}

export function LiveChatInboxPanel({ tenantId }: { tenantId: string }) {
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const headers = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    'X-Koji-Tenant-Id': tenantId,
  };

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/chat/inbox?tenantId=${encodeURIComponent(tenantId)}`, { headers });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || 'Failed to load chat inbox.');
      setThreads(Array.isArray(body.threads) ? body.threads : []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  const loadThread = useCallback(
    async (orderId: string) => {
      setActiveOrderId(orderId);
      const res = await fetch(
        `/api/chat/${encodeURIComponent(orderId)}/messages?tenantId=${encodeURIComponent(tenantId)}`,
        { headers }
      );
      if (res.ok) {
        const body = await res.json();
        setMessages(Array.isArray(body.messages) ? body.messages : []);
        await fetch(`/api/chat/${encodeURIComponent(orderId)}/read?tenantId=${encodeURIComponent(tenantId)}`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ readerRole: 'staff' }),
        }).catch(() => undefined);
        void loadInbox();
      }
    },
    [tenantId, loadInbox]
  );

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrderId || !reply.trim()) return;
    const res = await fetch(
      `/api/chat/${encodeURIComponent(activeOrderId)}/messages?tenantId=${encodeURIComponent(tenantId)}`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ senderRole: 'staff', text: reply.trim() }),
      }
    );
    if (res.ok) {
      setReply('');
      void loadThread(activeOrderId);
    } else {
      const b = await res.json().catch(() => null);
      setError(b?.error || 'Could not send reply.');
    }
  };

  return (
    <div className="bg-white border border-[#E3E5E8] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[420px]">
      <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#E3E5E8] flex flex-col">
        <div className="p-4 border-b border-[#E3E5E8] flex items-center justify-between">
          <h3 className="text-sm font-extrabold flex items-center gap-1.5">
            <MessageCircle className="w-4 h-4 text-[#E85B19]" /> Live Chat Inbox ({threads.length})
          </h3>
          <button
            type="button"
            onClick={() => void loadInbox()}
            className="p-1.5 rounded-lg border border-[#E3E5E8] hover:bg-[#F7F6F2] cursor-pointer"
            aria-label="Refresh Inbox"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-[#F0F1F3]">
          {loading ? (
            <p className="p-4 text-xs text-[#64676D]">Loading conversations...</p>
          ) : threads.length === 0 ? (
            <p className="p-6 text-xs text-[#64676D] text-center">No customer order chats for this tenant yet.</p>
          ) : (
            threads.map((t) => (
              <button
                key={t.orderId}
                type="button"
                onClick={() => void loadThread(t.orderId)}
                className={`w-full text-left p-3.5 hover:bg-[#F7F6F2] transition-colors cursor-pointer ${
                  activeOrderId === t.orderId ? 'bg-[#FFF1E8]/60' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold truncate">#{t.orderNumber} · {t.customerName}</span>
                  {t.unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#E85B19] text-white text-[10px] font-bold">
                      {t.unreadCount}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#64676D] truncate mt-0.5">{t.lastMessage}</p>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="md:col-span-8 flex flex-col">
        {error && <div className="px-4 py-2 bg-red-50 text-red-700 text-xs font-semibold">{error}</div>}
        {!activeOrderId ? (
          <div className="flex-1 flex items-center justify-center p-8 text-xs text-[#64676D]">
            Select an order conversation on the left to view messages and reply.
          </div>
        ) : (
          <>
            <div className="flex-1 p-4 space-y-2.5 overflow-y-auto max-h-[340px]">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-2xl text-xs max-w-[80%] ${
                    m.senderRole === 'staff'
                      ? 'bg-[#181B1D] text-white ml-auto'
                      : 'bg-[#F7F6F2] text-[#181B1D]'
                  }`}
                >
                  <p className="text-[10px] font-bold opacity-70">{m.senderName} ({m.senderRole})</p>
                  <p className="mt-0.5">{m.text}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleReply} className="p-3 border-t border-[#E3E5E8] flex gap-2">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Write a staff reply..."
                className="flex-1 h-10 px-3 rounded-xl border border-[#E3E5E8] text-xs"
              />
              <button
                type="submit"
                className="px-4 h-10 rounded-xl bg-[#E85B19] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Reply
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
